/* friends.js — Friends system */

var ME = null, MY_PROFILE = null;
var activeTab = 'friends';
var frChannel = null;

/* ═══════════ INIT ═══════════ */
(async function init() {
  var r = await sb.auth.getSession();
  if (!r.data || !r.data.session) { window.location.href = 'login.html'; return; }
  ME = r.data.session.user;

  var pr = await sb.from('profiles').select('username,avatar').eq('id', ME.id).single();
  MY_PROFILE = pr.data || { username: ME.email.split('@')[0], avatar: '🌙' };

  /* Topbar */
  setEl('topName', MY_PROFILE.username);
  var topAv = document.getElementById('topAv');
  if (topAv) {
    var sav = localStorage.getItem('nx_av_' + ME.id);
    if (sav) { topAv.style.backgroundImage='url('+sav+')'; topAv.style.backgroundSize='cover'; topAv.style.backgroundPosition='center'; topAv.textContent=''; }
    else topAv.textContent = MY_PROFILE.avatar || MY_PROFILE.username.charAt(0).toUpperCase();
  }

  /* Load initial tab */
  renderFriendsList();
  loadPendingCount();
  subscribeToRequests();

  /* Check URL params for auto-open DM */
  try {
    var params = new URLSearchParams(window.location.search);
    var dmId   = params.get('dm');
    var dmName = params.get('username');
    var dmAv   = params.get('avatar');
    if (dmId && dmName) {
      setTimeout(function() { openConv(dmId, dmName, dmAv || '👤'); }, 400);
    }
  } catch(e) {}
})();

/* ═══════════ TABS ═══════════ */
function showTab(tab, btn) {
  activeTab = tab;
  document.querySelectorAll('.lp-tab').forEach(function(b){ b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  var sb2 = document.getElementById('searchBar');
  if (sb2) sb2.style.display = tab === 'find' ? 'flex' : 'none';
  if (tab === 'friends') renderFriendsList();
  else if (tab === 'pending') renderPending();
  else renderFindPanel();
}

/* ═══════════ FRIENDS LIST ═══════════ */
async function renderFriendsList() {
  var el = document.getElementById('lpList');
  el.innerHTML = '<div class="lp-empty">loading…</div>';
  try {
    var res = await sb.from('friends').select('friend_id,friend_user').eq('user_id', ME.id).order('created_at', {ascending:false});
    if (res.error || !res.data || res.data.length === 0) {
      el.innerHTML = '<div class="lp-empty">no friends yet~<br>use Find to search users ✦</div>';
      return;
    }
    /* Load profiles */
    var ids = res.data.map(function(f){ return f.friend_id; });
    var prRes = await sb.from('profiles').select('id,username,avatar').in('id', ids);
    var prMap = {};
    (prRes.data||[]).forEach(function(p){ prMap[p.id]=p; });

    el.innerHTML = res.data.map(function(f) {
      var p = prMap[f.friend_id] || { username: f.friend_user, avatar: '👤' };
      var sav = localStorage.getItem('nx_av_' + f.friend_id);
      var avStyle = sav ? 'style="background-image:url('+sav+');background-size:cover;background-position:center;"' : '';
      var avContent = sav ? '' : esc(p.avatar || '👤');
      return '<div class="fr-item" onclick="openConv(\''+f.friend_id+'\',\''+esc(p.username)+'\',\''+esc(p.avatar||'👤')+'\')">' +
        '<div class="fr-av" '+avStyle+'>'+avContent+'<div class="fr-online"></div></div>' +
        '<div>' +
          '<div class="fr-name">'+esc(p.username)+'</div>' +
          '<div class="fr-sub">click to chat~</div>' +
        '</div>' +
        '<button class="fr-btn remove" onclick="event.stopPropagation();removeFriend(\''+f.friend_id+'\',\''+esc(p.username)+'\')">remove</button>' +
      '</div>';
    }).join('');
  } catch(e) {
    el.innerHTML = '<div class="lp-empty">error loading friends~</div>';
  }
}

/* ═══════════ PENDING ═══════════ */
async function renderPending() {
  var el = document.getElementById('lpList');
  el.innerHTML = '<div class="lp-empty">loading…</div>';
  try {
    var res = await sb.from('friend_requests')
      .select('*')
      .or('from_id.eq.'+ME.id+',to_id.eq.'+ME.id)
      .eq('status','pending');

    if (res.error || !res.data || res.data.length === 0) {
      el.innerHTML = '<div class="lp-empty">no pending requests~</div>';
      return;
    }

    var incoming = res.data.filter(function(r){ return r.to_id === ME.id; });
    var outgoing  = res.data.filter(function(r){ return r.from_id === ME.id; });
    var html = '';

    if (incoming.length > 0) {
      html += '<div style="font-family:var(--fd);font-size:.52rem;color:rgba(124,58,237,.45);letter-spacing:.2em;padding:8px 10px 4px">INCOMING</div>';
      html += incoming.map(function(r) {
        return '<div class="fr-item">' +
          '<div class="fr-av">👤</div>' +
          '<div><div class="fr-name">'+esc(r.from_user)+'</div><div class="fr-sub">wants to be friends~</div></div>' +
          '<div class="fr-actions">' +
            '<button class="fr-btn accept" onclick="acceptRequest(\''+r.id+'\',\''+r.from_id+'\',\''+esc(r.from_user)+'\')">✓</button>' +
            '<button class="fr-btn reject" onclick="rejectRequest(\''+r.id+'\')">✕</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    if (outgoing.length > 0) {
      html += '<div style="font-family:var(--fd);font-size:.52rem;color:rgba(124,58,237,.45);letter-spacing:.2em;padding:8px 10px 4px">SENT</div>';
      html += outgoing.map(function(r) {
        return '<div class="fr-item">' +
          '<div class="fr-av">👤</div>' +
          '<div><div class="fr-name">'+esc(r.to_user)+'</div><div class="fr-sub" style="color:rgba(124,58,237,.4)">waiting for response…</div></div>' +
          '<button class="fr-btn reject" onclick="cancelRequest(\''+r.id+'\')">cancel</button>' +
        '</div>';
      }).join('');
    }

    el.innerHTML = html;
  } catch(e) {
    el.innerHTML = '<div class="lp-empty">error~</div>';
  }
}

/* ═══════════ FIND / SEARCH ═══════════ */
function renderFindPanel() {
  document.getElementById('lpList').innerHTML = '<div class="lp-empty">⌕ type a username above~</div>';
}

async function searchUsers() {
  var q = (document.getElementById('searchInp').value || '').trim().toLowerCase();
  if (!q) return;
  var el = document.getElementById('lpList');
  el.innerHTML = '<div class="lp-empty">searching…</div>';

  try {
    var res = await sb.from('profiles').select('id,username,avatar,role').ilike('username','%'+q+'%').limit(12);
    if (res.error || !res.data || res.data.length === 0) {
      el.innerHTML = '<div class="lp-empty">no users found~</div>';
      return;
    }

    /* Check friend status */
    var frRes = await sb.from('friends').select('friend_id').eq('user_id', ME.id);
    var friendIds = (frRes.data||[]).map(function(f){ return f.friend_id; });
    var pendRes = await sb.from('friend_requests').select('to_id,from_id').or('from_id.eq.'+ME.id+',to_id.eq.'+ME.id).eq('status','pending');
    var pendIds = (pendRes.data||[]).map(function(r){ return r.from_id===ME.id ? r.to_id : r.from_id; });

    el.innerHTML = res.data.map(function(u) {
      if (u.id === ME.id) return '';
      var isFriend = friendIds.indexOf(u.id) > -1;
      var isPending = pendIds.indexOf(u.id) > -1;
      var sav = localStorage.getItem('nx_av_' + u.id);
      var avStyle = sav ? 'style="background-image:url('+sav+');background-size:cover;background-position:center;"' : '';
      var avContent = sav ? '' : esc(u.avatar || '👤');
      var actionBtn = isFriend
        ? '<span style="font-size:.6rem;color:var(--green)">✓ friends</span>'
        : isPending
          ? '<span style="font-size:.6rem;color:rgba(124,58,237,.5)">pending…</span>'
          : '<button class="fr-btn add" onclick="sendRequest(\''+u.id+'\',\''+esc(u.username)+'\',this)">+ add</button>';
      return '<div class="fr-item" onclick="showUserCard(\''+u.id+'\',\''+esc(u.username)+'\',\''+esc(u.avatar||'👤')+'\',\''+esc(u.role||'dreamer')+'\')">' +
        '<div class="fr-av" '+avStyle+'>'+avContent+'</div>' +
        '<div><div class="fr-name">'+esc(u.username)+'</div><div class="fr-sub">'+esc(u.role||'dreamer')+'</div></div>' +
        actionBtn +
      '</div>';
    }).join('');
  } catch(e) {
    el.innerHTML = '<div class="lp-empty">search error~</div>';
  }
}

/* ═══════════ FRIEND REQUEST ACTIONS ═══════════ */
async function sendRequest(toId, toUsername, btn) {
  if (!ME || !MY_PROFILE) return;
  try {
    var r = await sb.from('friend_requests').insert({
      from_id: ME.id, to_id: toId,
      from_user: MY_PROFILE.username, to_user: toUsername, status: 'pending'
    });
    if (r.error) { showToast('⚠', r.error.code==='23505'?'already sent~':r.error.message); return; }
    if (btn) { btn.textContent='pending…'; btn.disabled=true; btn.style.opacity='.5'; }
    showToast('♡', 'request sent to '+toUsername+'~');
  } catch(e) { showToast('⚠','error~'); }
}

async function acceptRequest(reqId, fromId, fromUsername) {
  try {
    await sb.from('friend_requests').update({status:'accepted'}).eq('id',reqId);
    await sb.from('friends').insert([
      {user_id:ME.id, friend_id:fromId, friend_user:fromUsername},
      {user_id:fromId, friend_id:ME.id, friend_user:MY_PROFILE.username},
    ]);
    showToast('✦', fromUsername+' is now your friend~ 💜');
    loadPendingCount();
    renderPending();
  } catch(e) { showToast('⚠','error~'); }
}

async function rejectRequest(reqId) {
  await sb.from('friend_requests').update({status:'rejected'}).eq('id',reqId);
  showToast('◇','request declined~');
  loadPendingCount();
  renderPending();
}

async function cancelRequest(reqId) {
  await sb.from('friend_requests').delete().eq('id',reqId);
  showToast('◇','request cancelled~');
  renderPending();
}

async function removeFriend(friendId, friendUsername) {
  if (!confirm('Remove '+friendUsername+'?')) return;
  await sb.from('friends').delete().or('and(user_id.eq.'+ME.id+',friend_id.eq.'+friendId+'),and(user_id.eq.'+friendId+',friend_id.eq.'+ME.id+')');
  showToast('◇','friend removed~');
  renderFriendsList();
}

/* ═══════════ PENDING COUNT ═══════════ */
async function loadPendingCount() {
  try {
    var r = await sb.from('friend_requests').select('id',{count:'exact'}).eq('to_id',ME.id).eq('status','pending');
    var n = r.count || 0;
    var b = document.getElementById('pendBadge');
    var fb = document.getElementById('frBadge');
    if (b) { b.textContent=n; b.style.display=n>0?'inline':'none'; }
    if (fb) { fb.textContent=n; fb.style.display=n>0?'flex':'none'; }
  } catch(e) {}
}

/* ═══════════ REALTIME — incoming requests ═══════════ */
function subscribeToRequests() {
  frChannel = sb.channel('fr-all-'+ME.id)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'friend_requests'},function(payload) {
      var r = payload.new;
      if (!r) return;
      /* Only handle requests sent TO me */
      if (r.to_id !== ME.id) return;
      showFRNotification(r);
      loadPendingCount();
      if (activeTab === 'pending') renderPending();
    })
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'friend_requests'},function(payload) {
      var r = payload.new;
      if (!r) return;
      /* My sent request was accepted */
      if (r.from_id === ME.id && r.status === 'accepted') {
        showToast('♡', r.to_user+' accepted your request~ 💜');
        renderFriendsList();
      }
      if (r.to_id === ME.id) loadPendingCount();
    })
    .subscribe(function(status){
      console.log('[friends] realtime:', status);
    });
}

/* ═══════════ FR NOTIFICATION POPUP ═══════════ */
function showFRNotification(req) {
  var notif = document.createElement('div');
  notif.className = 'fr-notif';
  notif.innerHTML =
    '<div class="frn-title">♡ FRIEND REQUEST</div>' +
    '<div class="frn-text"><strong style="color:var(--mag)">'+esc(req.from_user)+'</strong> sent you a friend request~</div>' +
    '<div class="frn-btns">' +
      '<button class="frn-accept" onclick="acceptFromNotif(\''+req.id+'\',\''+req.from_id+'\',\''+esc(req.from_user)+'\',this.closest(\'.fr-notif\'))">✓ accept</button>' +
      '<button class="frn-reject" onclick="rejectFromNotif(\''+req.id+'\',this.closest(\'.fr-notif\'))">✕ decline</button>' +
    '</div>';
  document.body.appendChild(notif);
  setTimeout(function(){ if(notif.parentNode) notif.remove(); }, 12000);
}

function acceptFromNotif(id, fromId, fromUser, el) {
  if (el) el.remove();
  acceptRequest(id, fromId, fromUser);
}
function rejectFromNotif(id, el) {
  if (el) el.remove();
  rejectRequest(id);
}

/* ═══════════ USER CARD ═══════════ */
async function showUserCard(userId, username, avatar, role) {
  /* Load bio */
  var bio = 'a soul in the void 🌙';
  try {
    var r = await sb.from('profiles').select('bio,avatar').eq('id',userId).single();
    if (!r.error && r.data) bio = r.data.bio || bio;
  } catch(e) {}

  var ov = document.createElement('div');
  ov.className = 'user-card-overlay';
  var sav = localStorage.getItem('nx_av_' + userId);
  var avStyle = sav ? 'style="background-image:url('+sav+');background-size:cover;background-position:center;"' : '';
  var avContent = sav ? '' : esc(avatar || '👤');

  ov.innerHTML =
    '<div class="user-card">' +
      '<button class="uc-close" onclick="this.closest(\'.user-card-overlay\').remove()">✕</button>' +
      '<div class="uc-av" '+avStyle+'>'+avContent+'</div>' +
      '<div class="uc-name">'+esc(username)+'</div>' +
      '<div class="uc-role">✦ '+esc(role||'dreamer')+' ✦</div>' +
      '<div class="uc-bio">'+esc(bio)+'</div>' +
      '<div class="uc-btns">' +
        '<button class="uc-btn primary" onclick="sendRequestFromCard(\''+userId+'\',\''+esc(username)+'\',this)">♡ add friend</button>' +
        '<button class="uc-btn secondary" onclick="this.closest(\'.user-card-overlay\').remove();openConv(\''+userId+'\',\''+esc(username)+'\',\''+esc(avatar||'👤')+'\')">💬 send message</button>' +
        '<button class="uc-btn ghost" onclick="this.closest(\'.user-card-overlay\').remove()">◇ close</button>' +
      '</div>' +
    '</div>';

  ov.addEventListener('click', function(e){ if(e.target===ov) ov.remove(); });
  document.body.appendChild(ov);
}

async function sendRequestFromCard(toId, toUsername, btn) {
  await sendRequest(toId, toUsername, null);
  if (btn) { btn.textContent='✓ request sent~'; btn.disabled=true; btn.style.opacity='.6'; }
}

/* ═══════════ HELPERS ═══════════ */
function setEl(id,v){ var e=document.getElementById(id); if(e) e.textContent=v; }
function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
var _tTO=null;
function showToast(icon,msg){
  clearTimeout(_tTO);
  setEl('toastIcon',icon); setEl('toastMsg',msg);
  var t=document.getElementById('toast'); t.classList.add('show');
  _tTO=setTimeout(function(){ t.classList.remove('show'); },3200);
}