/* chat.js — NEXORA Realtime Global Chat */

/* ═══════════════════════════════════
   STATE
═══════════════════════════════════ */
var ME          = null;
var MY_PROFILE  = null;
var currentRoom = 'general';
var pendingImg  = null;
var realtimeCh  = null;  /* postgres_changes channel */
var broadcastCh = null;  /* broadcast + presence channel */
var sentIds     = {};    /* track our own sent messages */
var autoTO      = null;

var ROOMS = {
  general: { name:'# general',    desc:'talk about anything · global' },
  anime:   { name:'# anime-talk', desc:'anime & manga · all welcome' },
  gaming:  { name:'# gaming',     desc:'gaming news & clips' },
  music:   { name:'# music-recs', desc:'share what you\'re listening to' },
  horror:  { name:'# horror',     desc:'things that go bump in the void' },
  art:     { name:'# art-corner', desc:'share your creations' },
  '3am':   { name:'# 3am-talks',  desc:'late night souls only 🌙' },
};

var EMOJIS = ['😊','💜','🌙','⭐','🦋','😭','👾','🎵','🎨','🌸','💀','✦','🔮','☁️','🌀','🖤','😅','🥹','💤','👀','✨','🎮','💻','🔥','💯','🥺','💝'];

/* ═══════════════════════════════════
   INIT
═══════════════════════════════════ */
(async function init() {
  /* Auth */
  var res = await sb.auth.getSession();
  if (!res.data || !res.data.session) { window.location.href = 'login.html'; return; }
  ME = res.data.session.user;

  /* Profile */
  var pr = await sb.from('profiles').select('username,avatar').eq('id', ME.id).single();
  MY_PROFILE = pr.data || {
    username: ME.user_metadata && ME.user_metadata.username || ME.email.split('@')[0],
    avatar:   '🌙',
  };

  /* Topbar */
  setEl('topName', MY_PROFILE.username);
  var topAv = document.getElementById('topAv');
  if (topAv) {
    var savedAv = localStorage.getItem('nx_av_' + ME.id);
    if (savedAv) { topAv.style.backgroundImage='url('+savedAv+')'; topAv.style.backgroundSize='cover'; topAv.style.backgroundPosition='center'; topAv.textContent=''; }
    else topAv.textContent = MY_PROFILE.avatar || MY_PROFILE.username.charAt(0).toUpperCase();
  }

  /* Setup */
  setupEmojis();
  wireInputs();
  await loadMessages(currentRoom);
  subscribeRealtime(currentRoom);
  subscribePresence();
})();

/* ═══════════════════════════════════
   LOAD MESSAGES
═══════════════════════════════════ */
async function loadMessages(room) {
  var feed = document.getElementById('chatMessages');
  feed.innerHTML = '<div class="day-divider">— ' + room + ' —</div>';

  /* Try Supabase first */
  if (window.sb) {
    try {
      var res = await sb.from('messages')
        .select('*')
        .eq('room', room)
        .order('created_at', { ascending: true })
        .limit(60);
      if (!res.error && res.data && res.data.length > 0) {
        res.data.forEach(function(m) { appendMsg(m, false); });
        scrollBottom();
        return;
      }
    } catch(e) {}
  }

  /* Fallback: localStorage */
  var local = getLocalMsgs(room);
  if (local.length > 0) {
    local.forEach(function(m) { appendMsg(m, false); });
  } else {
    /* Seed messages for empty room */
    getSeedMsgs(room).forEach(function(m) { appendMsg(m, false); });
  }
  scrollBottom();
}

/* ═══════════════════════════════════
   SUPABASE REALTIME
═══════════════════════════════════ */
function subscribeRealtime(room) {
  /* Remove old channels */
  if (realtimeCh)  { try { sb.removeChannel(realtimeCh);  } catch(e) {} }
  if (broadcastCh) { try { sb.removeChannel(broadcastCh); } catch(e) {} }

  /* 1. postgres_changes — reliable backup */
  realtimeCh = sb.channel('chat-db-' + room)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' },
      function(payload) {
        var m = payload.new;
        if (!m || m.room !== currentRoom) return;
        if (sentIds[m.id]) { delete sentIds[m.id]; return; } /* skip own */
        if (MY_PROFILE && m.username === MY_PROFILE.username) {
          if (Date.now() - new Date(m.created_at).getTime() < 4000) return;
        }
        appendMsg(m, true);
      })
    .subscribe(function(status) {
      console.log('[chat] db-realtime:', status);
    });

  /* 2. Broadcast channel — instant sync between all users */
  broadcastCh = sb.channel('chat-broadcast-' + room, {
    config: { broadcast: { self: false } }
  })
    .on('broadcast', { event: 'msg' }, function(payload) {
      var m = payload.payload;
      if (!m || m.room !== currentRoom) return;
      if (sentIds[m.tempId]) return;
      appendMsg(m, true);
    })
    .subscribe(function(status) {
      console.log('[chat] broadcast:', status);
    });
}

/* ═══════════════════════════════════
   PRESENCE (online users)
═══════════════════════════════════ */
var presenceCh = null;

function subscribePresence() {
  if (!MY_PROFILE) return;

  presenceCh = sb.channel('nexora-presence', {
    config: { presence: { key: MY_PROFILE.username } }
  });

  presenceCh
    .on('presence', { event: 'sync' }, function() {
      renderOnlineUsers(presenceCh.presenceState());
    })
    .on('presence', { event: 'join' }, function() {
      renderOnlineUsers(presenceCh.presenceState());
    })
    .on('presence', { event: 'leave' }, function() {
      renderOnlineUsers(presenceCh.presenceState());
    })
    .subscribe(async function(status) {
      if (status === 'SUBSCRIBED') {
        await presenceCh.track({
          username:  MY_PROFILE.username,
          avatar:    MY_PROFILE.avatar || '🌙',
          user_id:   ME.id,
          online_at: new Date().toISOString(),
        });
      }
    });
}

function renderOnlineUsers(state) {
  var users = [];
  Object.keys(state).forEach(function(key) {
    var arr = state[key];
    if (arr && arr[0]) users.push(arr[0]);
  });

  setEl('onlineCount', users.length);
  setEl('onlinePill',  users.length + ' online');

  var el = document.getElementById('onlineList');
  if (!el) return;

  el.innerHTML = users.map(function(u) {
    var isMe = MY_PROFILE && u.username === MY_PROFILE.username;
    var savedAv = u.user_id && localStorage.getItem('nx_av_' + u.user_id);
    var avStyle = savedAv ? 'style="background-image:url('+savedAv+');background-size:cover;background-position:center;"' : '';
    var avContent = savedAv ? '' : esc(u.avatar || '👤');
    return '<div class="ol-item">' +
      '<div class="ol-av" '+avStyle+'>'+avContent+'<div class="ol-dot"></div></div>' +
      '<div>' +
        '<div class="ol-name">'+esc(u.username)+(isMe?' <span style="font-size:.5rem;color:rgba(124,58,237,.4)">(you)</span>':'')+
        '</div><div class="ol-status">online</div>' +
      '</div></div>';
  }).join('');
}

/* ═══════════════════════════════════
   SEND MESSAGE
═══════════════════════════════════ */
async function sendMessage() {
  var inp  = document.getElementById('chatInput');
  var text = (inp && inp.value || '').trim();
  if (!text && !pendingImg) { if (inp) inp.focus(); return; }
  if (!MY_PROFILE) return;

  var tempId = 'tmp_' + Date.now() + '_' + Math.random().toString(36).slice(2,5);

  var msgObj = {
    tempId:     tempId,
    room:       currentRoom,
    user_id:    ME.id,
    username:   MY_PROFILE.username,
    avatar:     MY_PROFILE.avatar || '🌙',
    message:    text,
    img_url:    pendingImg || null,
    created_at: new Date().toISOString(),
  };

  /* Clear inputs */
  if (inp) inp.value = '';
  clearPendingImg();
  if (inp) inp.focus();

  /* Mark as ours to prevent double-render */
  sentIds[tempId] = true;

  /* Show immediately */
  appendMsg(msgObj, true);

  /* Insert to Supabase */
  try {
    var res = await sb.from('messages').insert({
      room:       currentRoom,
      user_id:    ME.id,
      username:   MY_PROFILE.username,
      avatar:     MY_PROFILE.avatar || '🌙',
      message:    text,
      img_url:    pendingImg || null,
    }).select('id').single();

    if (!res.error && res.data) {
      sentIds[res.data.id] = true;
    }
  } catch(e) {
    /* Fallback: save locally */
    saveLocalMsg(currentRoom, Object.assign({ id: tempId, ts: Date.now() }, msgObj));
  }

  /* Broadcast to all connected users */
  if (broadcastCh) {
    broadcastCh.send({ type: 'broadcast', event: 'msg', payload: msgObj });
  }

  /* Clean sentIds after 8s */
  setTimeout(function() { delete sentIds[tempId]; }, 8000);
}

/* ═══════════════════════════════════
   APPEND MESSAGE
═══════════════════════════════════ */
function appendMsg(m, animate) {
  var feed = document.getElementById('chatMessages');
  if (!feed) return;

  var username = m.username || 'unknown';
  var avatar   = m.avatar   || '👤';
  var text     = m.message  || m.text || '';
  var imgUrl   = m.img_url  || m.img  || null;
  var ts       = m.created_at ? new Date(m.created_at).getTime() : (m.ts || Date.now());
  var isOwn    = MY_PROFILE && username === MY_PROFILE.username;

  /* Avatar: check for saved image */
  var savedAv = m.user_id && localStorage.getItem('nx_av_' + m.user_id);
  var avStyle  = savedAv ? 'style="background-image:url('+savedAv+');background-size:cover;background-position:center;"' : '';
  var avContent = savedAv ? '' : esc(avatar);

  var timeStr = fmtTime(ts);

  var imgHTML = imgUrl
    ? '<div class="msg-img" onclick="openImg(\''+imgUrl+'\')"><img src="'+imgUrl+'" alt="image"/></div>'
    : '';

  var txtHTML = text
    ? '<div class="msg-bubble">'+esc(text)+'</div>'
    : '';

  var div = document.createElement('div');
  div.className = 'msg-row' + (isOwn ? ' own' : '') + (animate ? '' : '');
  div.style.animation = animate ? '' : 'none';
  div.innerHTML =
    '<div class="msg-av" '+avStyle+'>'+avContent+'</div>' +
    '<div class="msg-content">' +
      '<div class="msg-name">'+esc(username)+'</div>' +
      imgHTML + txtHTML +
      '<div class="msg-time">'+timeStr+'</div>' +
    '</div>';

  feed.appendChild(div);
  scrollBottom();
}

/* ═══════════════════════════════════
   SWITCH ROOM
═══════════════════════════════════ */
async function switchRoom(room, btn) {
  document.querySelectorAll('.room-btn').forEach(function(b){ b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  currentRoom = room;

  var meta = ROOMS[room] || { name:'# '+room, desc:'chat room' };
  setEl('roomName', meta.name);
  setEl('roomDesc', meta.desc);
  var inp = document.getElementById('chatInput');
  if (inp) inp.placeholder = 'type a message in ' + meta.name + '…';

  clearPendingImg();
  await loadMessages(room);
  subscribeRealtime(room);
  if (inp) inp.focus();
}

/* ═══════════════════════════════════
   IMAGE
═══════════════════════════════════ */
function handleImgFile(e) {
  var f = e.target.files[0];
  if (!f) return;
  if (f.size > 5*1024*1024) { showToast('⚠','max 5MB~'); return; }
  var reader = new FileReader();
  reader.onload = function(ev) {
    pendingImg = ev.target.result;
    var bar   = document.getElementById('imgBar');
    var thumb = document.getElementById('imgBarThumb');
    if (thumb) thumb.src = pendingImg;
    if (bar)   bar.classList.add('show');
    var inp = document.getElementById('chatInput');
    if (inp) inp.focus();
  };
  reader.readAsDataURL(f);
  e.target.value = '';
}

function clearPendingImg() {
  pendingImg = null;
  var bar = document.getElementById('imgBar');
  if (bar) bar.classList.remove('show');
  var fi = document.getElementById('imgFile');
  if (fi) fi.value = '';
}

function openImg(src) {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(4,1,10,.95);display:flex;align-items:center;justify-content:center;cursor:pointer;backdrop-filter:blur(14px);';
  ov.innerHTML = '<img src="'+src+'" style="max-width:90vw;max-height:88vh;object-fit:contain;border-radius:4px;border:1px solid rgba(139,47,201,.4);"/>';
  ov.onclick = function() { ov.remove(); };
  document.body.appendChild(ov);
}

/* ═══════════════════════════════════
   EMOJI
═══════════════════════════════════ */
function setupEmojis() {
  var panel = document.getElementById('emojiPanel');
  if (!panel) return;
  panel.innerHTML = EMOJIS.map(function(e) {
    return '<span class="ep-em" onclick="insertEmoji(\''+e+'\')" >'+e+'</span>';
  }).join('');
}

function toggleEmoji(e) {
  e.stopPropagation();
  document.getElementById('emojiPanel').classList.toggle('open');
}

function insertEmoji(em) {
  var inp = document.getElementById('chatInput');
  if (inp) { inp.value += em; inp.focus(); }
  document.getElementById('emojiPanel').classList.remove('open');
}

document.addEventListener('click', function(e) {
  if (!e.target.closest('.emoji-btn') && !e.target.closest('.emoji-panel')) {
    var p = document.getElementById('emojiPanel');
    if (p) p.classList.remove('open');
  }
});

/* ═══════════════════════════════════
   WIRE INPUTS
═══════════════════════════════════ */
function wireInputs() {
  var sendBtn = document.getElementById('sendBtn');
  if (sendBtn) sendBtn.onclick = function(e) { e.preventDefault(); sendMessage(); };

  var inp = document.getElementById('chatInput');
  if (inp) {
    inp.onkeydown = function(e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    };
    inp.focus();
  }
}

/* ═══════════════════════════════════
   LOCAL FALLBACK
═══════════════════════════════════ */
function getLocalMsgs(room) {
  try { var all=JSON.parse(localStorage.getItem('nx_chat')||'{}'); return all[room]||[]; }
  catch(e){ return []; }
}
function saveLocalMsg(room, msg) {
  try {
    var all=JSON.parse(localStorage.getItem('nx_chat')||'{}');
    if(!all[room]) all[room]=[];
    all[room].push(msg);
    if(all[room].length>100) all[room]=all[room].slice(-100);
    localStorage.setItem('nx_chat',JSON.stringify(all));
  } catch(e){}
}
function getSeedMsgs(room) {
  var seeds = {
    general:[
      {username:'yuki',      avatar:'⭐',message:'hii everyone <3',            created_at:new Date(Date.now()-3600000).toISOString()},
      {username:'cloudie',   avatar:'☁️',message:'this place is everything 💜', created_at:new Date(Date.now()-3500000).toISOString()},
      {username:'sleepyluna',avatar:'💤',message:"can't sleep again 🌙",        created_at:new Date(Date.now()-3400000).toISOString()},
    ],
    '3am':[{username:'sleepyluna',avatar:'💤',message:'4am again :)',created_at:new Date(Date.now()-1800000).toISOString()}],
    anime:[{username:'yuki',avatar:'⭐',message:'jjk s2 was everything 😭',created_at:new Date(Date.now()-7200000).toISOString()}],
    gaming:[{username:'pixelghost',avatar:'👾',message:'anyone playing hades 2?',created_at:new Date(Date.now()-5400000).toISOString()}],
    music:[{username:'beats',avatar:'🎵',message:'deftones new tour !!',created_at:new Date(Date.now()-14400000).toISOString()}],
  };
  return seeds[room] || [];
}

/* ═══════════════════════════════════
   HELPERS
═══════════════════════════════════ */
function scrollBottom() {
  var f = document.getElementById('chatMessages');
  if (f) f.scrollTop = f.scrollHeight;
}
function setEl(id, v) { var e=document.getElementById(id); if(e) e.textContent=v; }
function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function fmtTime(ts) {
  var d = Date.now() - ts;
  if (d < 60000)   return 'just now';
  if (d < 3600000) return Math.floor(d/60000) + 'm ago';
  return new Date(ts).toLocaleTimeString('en',{hour:'2-digit',minute:'2-digit'});
}
var _tTO = null;
function showToast(icon, msg) {
  clearTimeout(_tTO);
  setEl('toastIcon', icon); setEl('toastMsg', msg);
  var t=document.getElementById('toast'); t.classList.add('show');
  _tTO=setTimeout(function(){ t.classList.remove('show'); }, 3000);
}