/* dm.js — Private Direct Messages */

var CONV = null;   /* { user_id, username, avatar } */
var dmCh = null;   /* realtime channel */
var dmPendingImg = null;
var dmSentIds = {};

/* ═══════════ OPEN CONVERSATION ═══════════ */
window.openConv = async function(userId, username, avatar) {
  CONV = { user_id: userId, username: username, avatar: avatar || '👤' };

  /* Show conv panel */
  document.getElementById('dmEmpty').style.display = 'none';
  var conv = document.getElementById('dmConv');
  conv.style.display = 'flex';

  /* Header */
  var hav   = document.getElementById('dmHAv');
  var hname = document.getElementById('dmHName');
  if (hname) hname.textContent = username;
  if (hav) {
    var sav = localStorage.getItem('nx_av_' + userId);
    if (sav) { hav.style.backgroundImage='url('+sav+')'; hav.style.backgroundSize='cover'; hav.style.backgroundPosition='center'; hav.textContent=''; }
    else hav.textContent = avatar || '👤';
  }

  /* Highlight friend in list */
  document.querySelectorAll('.fr-item').forEach(function(el){
    el.classList.toggle('active', el.getAttribute('onclick') && el.getAttribute('onclick').includes(userId));
  });

  /* Load messages */
  await loadDMs(userId);

  /* Subscribe realtime */
  subscribeDMs(userId);

  /* Mark as read */
  try {
    await sb.from('private_messages').update({read:true}).eq('from_id',userId).eq('to_id',ME.id).eq('read',false);
  } catch(e) {}

  /* Focus input */
  var inp = document.getElementById('dmInp');
  if (inp) inp.focus();
};

window.closeConv = function() {
  CONV = null;
  document.getElementById('dmEmpty').style.display = 'flex';
  document.getElementById('dmConv').style.display  = 'none';
  if (dmCh) { try { sb.removeChannel(dmCh); } catch(e){} dmCh = null; }
  document.querySelectorAll('.fr-item').forEach(function(el){ el.classList.remove('active'); });
};

/* ═══════════ LOAD DMs ═══════════ */
async function loadDMs(withUserId) {
  var el = document.getElementById('dmMessages');
  el.innerHTML = '<div style="text-align:center;padding:20px;font-size:.68rem;color:rgba(124,58,237,.35)">loading…</div>';
  try {
    var res = await sb.from('private_messages')
      .select('*')
      .or('and(from_id.eq.'+ME.id+',to_id.eq.'+withUserId+'),and(from_id.eq.'+withUserId+',to_id.eq.'+ME.id+')')
      .order('created_at',{ascending:true})
      .limit(60);
    if (res.error) { el.innerHTML='<div style="text-align:center;padding:20px;font-size:.68rem;color:rgba(124,58,237,.35)">error loading~</div>'; return; }
    var msgs = res.data || [];
    if (msgs.length === 0) {
      el.innerHTML = '<div style="text-align:center;padding:30px;font-size:.7rem;color:rgba(124,58,237,.3);line-height:2">no messages yet~<br>say hi! 💜</div>';
      return;
    }
    el.innerHTML = msgs.map(function(m){ return buildDmHTML(m); }).join('');
    el.scrollTop = el.scrollHeight;
  } catch(e) {
    el.innerHTML = '<div style="text-align:center;padding:20px;font-size:.68rem;color:rgba(124,58,237,.35)">no messages yet~</div>';
  }
}

/* ═══════════ BUILD DM HTML ═══════════ */
function buildDmHTML(m) {
  var fromUser = m.from_user || 'unknown';
  var fromAv   = m.from_avatar || '👤';
  var text     = m.message || '';
  var imgUrl   = m.img_url || null;
  var ts       = m.created_at ? new Date(m.created_at).getTime() : Date.now();
  var isOwn    = MY_PROFILE && fromUser === MY_PROFILE.username;

  var sav = m.from_id && localStorage.getItem('nx_av_' + m.from_id);
  var avStyle   = sav ? 'style="background-image:url('+sav+');background-size:cover;background-position:center;"' : '';
  var avContent = sav ? '' : esc(fromAv);

  var imgHTML = imgUrl ? '<div class="dm-mimg" onclick="openDmImg(\''+imgUrl+'\')"><img src="'+imgUrl+'" alt=""/></div>' : '';
  var txtHTML  = text  ? '<div class="dm-mbubble">'+esc(text)+'</div>' : '';
  var timeStr  = fmtTime(ts);

  return '<div class="dm-msg'+(isOwn?' own':'')+'">' +
    '<div class="dm-mav" '+avStyle+'>'+avContent+'</div>' +
    '<div class="dm-mcontent">' +
      '<div class="dm-mname">'+esc(fromUser)+'</div>' +
      imgHTML + txtHTML +
      '<div class="dm-mtime">'+timeStr+'</div>' +
    '</div>' +
  '</div>';
}

/* ═══════════ REALTIME DMs ═══════════ */
function subscribeDMs(withUserId) {
  if (dmCh) { try { sb.removeChannel(dmCh); } catch(e){} }
  dmCh = sb.channel('dm-'+[ME.id,withUserId].sort().join('-'))
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'private_messages'},function(payload) {
      var m = payload.new;
      if (!m) return;
      var forThis = (m.from_id===ME.id&&m.to_id===withUserId) || (m.from_id===withUserId&&m.to_id===ME.id);
      if (!forThis) return;
      if (m.from_id === ME.id) return; /* own message already appended */
      appendDmMsg(m);
      /* Mark read */
      sb.from('private_messages').update({read:true}).eq('id',m.id).then(function(){});
    })
    .subscribe();
}

function appendDmMsg(m) {
  var el = document.getElementById('dmMessages');
  if (!el) return;
  /* Remove "no messages" placeholder */
  if (el.children.length === 1 && el.children[0].style && el.children[0].style.textAlign === 'center') el.innerHTML = '';
  el.insertAdjacentHTML('beforeend', buildDmHTML(m));
  el.scrollTop = el.scrollHeight;
}

/* ═══════════ SEND DM ═══════════ */
window.sendDm = async function() {
  if (!CONV || !ME || !MY_PROFILE) return;
  var inp  = document.getElementById('dmInp');
  var text = (inp && inp.value || '').trim();
  if (!text && !dmPendingImg) { if (inp) inp.focus(); return; }

  var tempObj = {
    from_id:     ME.id,
    to_id:       CONV.user_id,
    from_user:   MY_PROFILE.username,
    from_avatar: MY_PROFILE.avatar || '🌙',
    message:     text,
    img_url:     dmPendingImg || null,
    created_at:  new Date().toISOString(),
  };

  if (inp) inp.value = '';
  clearDmImg();
  if (inp) inp.focus();

  /* Optimistic append */
  appendDmMsg(tempObj);

  /* Save to Supabase */
  try {
    await sb.from('private_messages').insert({
      from_id:     ME.id,
      to_id:       CONV.user_id,
      from_user:   MY_PROFILE.username,
      from_avatar: MY_PROFILE.avatar || '🌙',
      message:     text,
      img_url:     dmPendingImg || null,
    });
  } catch(e) { console.warn('DM send error:', e); }
};

/* ═══════════ DM IMAGE ═══════════ */
window.handleDmImg = function(e) {
  var f = e.target.files[0];
  if (!f) return;
  if (f.size > 5*1024*1024) { showToast('⚠','max 5MB~'); return; }
  var reader = new FileReader();
  reader.onload = function(ev) {
    dmPendingImg = ev.target.result;
    var bar   = document.getElementById('dmImgBar');
    var thumb = document.getElementById('dmImgThumb');
    if (thumb) thumb.src = dmPendingImg;
    if (bar)   bar.classList.add('show');
    var inp = document.getElementById('dmInp');
    if (inp) inp.focus();
  };
  reader.readAsDataURL(f);
  e.target.value = '';
};

window.clearDmImg = function() {
  dmPendingImg = null;
  var bar = document.getElementById('dmImgBar');
  if (bar) bar.classList.remove('show');
  var fi = document.getElementById('dmImgFile');
  if (fi) fi.value = '';
};

function openDmImg(src) {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(4,1,10,.95);display:flex;align-items:center;justify-content:center;cursor:pointer;backdrop-filter:blur(14px);';
  ov.innerHTML = '<img src="'+src+'" style="max-width:90vw;max-height:88vh;object-fit:contain;border-radius:4px;border:1px solid rgba(139,47,201,.4);"/>';
  ov.onclick = function(){ ov.remove(); };
  document.body.appendChild(ov);
}

/* ═══════════ ENTER KEY ═══════════ */
document.addEventListener('DOMContentLoaded', function() {
  var inp = document.getElementById('dmInp');
  if (inp) inp.addEventListener('keydown', function(e){
    if (e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendDm(); }
  });
});

/* ═══════════ HELPERS ═══════════ */
function fmtTime(ts) {
  var d = Date.now() - ts;
  if (d < 60000)   return 'just now';
  if (d < 3600000) return Math.floor(d/60000)+'m ago';
  return new Date(ts).toLocaleTimeString('en',{hour:'2-digit',minute:'2-digit'});
}
function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }