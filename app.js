/* app.js — NEXORA frontend interactions */

/* ══════════════════════════════
   CURSOR
══════════════════════════════ */
(function() {
  var dot  = document.getElementById('nx-dot');
  var ring = document.getElementById('nx-ring');
  if (!dot || !ring) return;

  var mx = -100, my = -100;
  var rx = -100, ry = -100;

  document.addEventListener('mousemove', function(e) {
    mx = e.clientX;
    my = e.clientY;
    dot.style.left = mx + 'px';
    dot.style.top  = my + 'px';
  });

  /* Smooth ring follow */
  function loop() {
    rx += (mx - rx) * 0.15;
    ry += (my - ry) * 0.15;
    ring.style.left = rx + 'px';
    ring.style.top  = ry + 'px';
    requestAnimationFrame(loop);
  }
  loop();

  document.addEventListener('mousedown', function() {
    dot.style.transform = 'translate(-50%,-50%) scale(2.2)';
    ring.style.transform = 'translate(-50%,-50%) scale(0.6)';
  });
  document.addEventListener('mouseup', function() {
    dot.style.transform  = 'translate(-50%,-50%) scale(1)';
    ring.style.transform = 'translate(-50%,-50%) scale(1)';
  });
})();

/* ══════════════════════════════
   CANVAS STARS
══════════════════════════════ */
(function() {
  var c = document.getElementById('bgCanvas');
  var ctx = c.getContext('2d');
  var W, H, stars = [], particles = [];

  function resize() {
    W = c.width  = window.innerWidth;
    H = c.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  for (var i = 0; i < 90; i++) {
    stars.push({
      x: Math.random() * 100,
      y: Math.random() * 100,
      r: Math.random() * 1.2 + 0.3,
      p: Math.random() * Math.PI * 2,
      s: Math.random() * 0.6 + 0.3
    });
  }

  /* Floating particles */
  function spawnParticle() {
    particles.push({
      x: Math.random() * W,
      y: H + 10,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -(Math.random() * 0.5 + 0.2),
      a: Math.random() * 0.5 + 0.1,
      r: Math.random() * 1.5 + 0.5,
      life: 1
    });
  }
  setInterval(spawnParticle, 400);

  function draw() {
    ctx.clearRect(0, 0, W, H);

    /* Deep space background */
    var grad = ctx.createRadialGradient(W*0.5, H*0.3, 0, W*0.5, H*0.3, W*0.7);
    grad.addColorStop(0, 'rgba(22,8,48,1)');
    grad.addColorStop(0.5, 'rgba(11,4,23,1)');
    grad.addColorStop(1, 'rgba(4,1,10,1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    /* Nebula glow */
    var neb1 = ctx.createRadialGradient(W*0.8, H*0.2, 0, W*0.8, H*0.2, W*0.35);
    neb1.addColorStop(0, 'rgba(139,47,201,0.07)');
    neb1.addColorStop(1, 'rgba(139,47,201,0)');
    ctx.fillStyle = neb1; ctx.fillRect(0, 0, W, H);

    var neb2 = ctx.createRadialGradient(W*0.15, H*0.7, 0, W*0.15, H*0.7, W*0.3);
    neb2.addColorStop(0, 'rgba(217,70,239,0.05)');
    neb2.addColorStop(1, 'rgba(217,70,239,0)');
    ctx.fillStyle = neb2; ctx.fillRect(0, 0, W, H);

    /* Stars */
    stars.forEach(function(s) {
      s.p += 0.012 * s.s;
      var a = 0.1 + Math.abs(Math.sin(s.p)) * 0.7;
      ctx.beginPath();
      ctx.arc(s.x / 100 * W, s.y / 100 * H, s.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + a + ')';
      ctx.fill();
    });

    /* Floating particles */
    particles = particles.filter(function(p) { return p.life > 0; });
    particles.forEach(function(p) {
      p.x += p.vx; p.y += p.vy; p.life -= 0.004;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(168,85,247,' + (p.a * p.life) + ')';
      ctx.fill();
    });

    requestAnimationFrame(draw);
  }
  draw();
})();

/* ══════════════════════════════
   POSTS SYSTEM
══════════════════════════════ */
var POSTS_KEY = 'nx_posts_v2';
var currentFilter = 'all';
var currentSort   = 'new';
var ME = { id: 'local_user', username: 'you', avatar: '🌙' };

function getPosts() {
  try { return JSON.parse(localStorage.getItem(POSTS_KEY) || '[]'); }
  catch(e) { return []; }
}
function savePosts(p) { localStorage.setItem(POSTS_KEY, JSON.stringify(p)); }
function makeId() { return Date.now().toString(36) + Math.random().toString(36).slice(2,4); }
function timeAgo(ts) {
  var d = Date.now() - ts;
  if (d < 60000)    return 'just now';
  if (d < 3600000)  return Math.floor(d/60000)  + 'm ago';
  if (d < 86400000) return Math.floor(d/3600000) + 'h ago';
  return new Date(ts).toLocaleDateString('en',{month:'short',day:'numeric'});
}
function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

/* Seed posts if empty */
(function seedPosts() {
  if (getPosts().length > 0) return;
  var seeds = [
    { id:makeId(), user_id:'seed1', username:'yuki',       avatar:'⭐', category:'Anime & Manga', title:'jjk s2 — ep 18 REACTION 😭',       body:"ok i was NOT prepared. gojo's past arc destroyed me completely 💜", likes:['seed2','seed3'], time:Date.now()-7200000 },
    { id:makeId(), user_id:'seed2', username:'cloudie',    avatar:'☁️', category:'Art & Design',  title:'my new cyber angel piece ✦',        body:"finished at 4am. floating in the void, neon wings, dark atmosphere ☁️", likes:['seed1'], time:Date.now()-14400000 },
    { id:makeId(), user_id:'seed3', username:'sleepyluna', avatar:'💤', category:'Midnight Talks', title:"it's 4am and i can't stop thinking", body:"nexora is the only place that feels real right now 🌙 anyone else awake?", likes:['seed1','seed2','seed4'], time:Date.now()-21600000 },
    { id:makeId(), user_id:'seed4', username:'pixelghost', avatar:'👾', category:'Gaming',         title:'hades 2 first impressions',          body:"6hrs straight. supergiant cooked. the combat feels so fluid omg", likes:[], time:Date.now()-32400000 },
  ];
  savePosts(seeds);
})();

function createPost() {
  var title = (document.getElementById('postTitle').value || '').trim();
  var body  = (document.getElementById('postBody').value  || '').trim();
  var cat   = document.getElementById('postCat').value;
  if (!title) { showToast('⚠', 'please add a title~'); return; }
  if (!body)  { showToast('⚠', 'please write something~'); return; }
  var post = {
    id: makeId(), user_id: ME.id, username: ME.username, avatar: ME.avatar,
    category: cat, title: title, body: body, likes: [], time: Date.now()
  };
  var posts = getPosts();
  posts.unshift(post);
  savePosts(posts);
  document.getElementById('postTitle').value = '';
  document.getElementById('postBody').value  = '';
  renderFeed();
  updateStatPosts();
  showToast('✦', 'post published~ 💜');
}

function renderFeed() {
  var el    = document.getElementById('feedList');
  var posts = getPosts();
  if (currentFilter !== 'all') posts = posts.filter(function(p) { return p.category === currentFilter; });
  if (currentSort === 'mine')  posts = posts.filter(function(p) { return p.user_id === ME.id; });
  if (currentSort === 'top')   posts.sort(function(a,b) { return b.likes.length - a.likes.length; });

  if (posts.length === 0) {
    el.innerHTML = '<div class="feed-empty"><span class="feed-empty-icon">🌙</span>no posts here yet~ be the first ✦</div>';
    return;
  }
  el.innerHTML = posts.map(function(p) {
    var liked = p.likes.indexOf(ME.id) > -1;
    var isOwn = p.user_id === ME.id;
    return (
      '<div class="post-card">' +
        '<div class="pc-head">' +
          '<div class="pc-av">' + esc(p.avatar||'👤') + '</div>' +
          '<span class="pc-user">' + esc(p.username) + '</span>' +
          '<span class="pc-cat">' + esc(p.category) + '</span>' +
          '<span class="pc-time">' + timeAgo(p.time) + '</span>' +
        '</div>' +
        '<div class="pc-title">' + esc(p.title) + '</div>' +
        '<div class="pc-body">'  + esc(p.body)  + '</div>' +
        '<div class="pc-foot">' +
          '<button class="pc-action' + (liked?' liked':'') + '" onclick="likePost(\'' + p.id + '\')">💜 ' + p.likes.length + '</button>' +
          '<button class="pc-action">💬 ' + (p.comments||[]).length + '</button>' +
          '<button class="pc-action">🔖 save</button>' +
          (isOwn ? '<button class="pc-action" style="margin-left:auto;border-color:rgba(239,68,68,.25);color:rgba(239,68,68,.5)" onclick="deletePost(\'' + p.id + '\')">✕ delete</button>' : '') +
        '</div>' +
      '</div>'
    );
  }).join('');
}

function likePost(id) {
  var posts = getPosts();
  var p = posts.find(function(x) { return x.id === id; });
  if (!p) return;
  var idx = p.likes.indexOf(ME.id);
  if (idx > -1) p.likes.splice(idx,1); else p.likes.push(ME.id);
  savePosts(posts);
  renderFeed();
}

function deletePost(id) {
  savePosts(getPosts().filter(function(p) { return !(p.id === id && p.user_id === ME.id); }));
  renderFeed();
  updateStatPosts();
}

function filterCat(cat) {
  currentFilter = cat;
  currentSort   = 'new';
  document.querySelectorAll('.sh-filter').forEach(function(b) { b.classList.remove('active'); });
  var first = document.querySelector('.sh-filter');
  if (first) first.classList.add('active');
  renderFeed();
}

function sortFeed(type, btn) {
  currentSort = type;
  document.querySelectorAll('.sh-filter').forEach(function(b) { b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  renderFeed();
}

function updateStatPosts() {
  var mine = getPosts().filter(function(p) { return p.user_id === ME.id; }).length;
  var el   = document.getElementById('statPosts');
  if (el)  el.textContent = mine;
}

/* ══════════════════════════════
   MINI CHAT
══════════════════════════════ */
var chatReplies = ['omg same 😭','that\'s so real 💜','heyy!!','wait tell me more','lol 😭','no way!!','i feel that 🌙','YES exactly','💜💜💜','ok iconic'];
var chatNames   = [{n:'yuki',e:'⭐'},{n:'cloudie',e:'☁️'},{n:'sleepyluna',e:'💤'},{n:'kiro',e:'🔮'},{n:'voidz',e:'🌀'}];

function sendMiniChat() {
  var inp  = document.getElementById('miniChatInput');
  var text = (inp.value || '').trim();
  if (!text) return;
  addMiniMsg(ME.username, ME.avatar, text);
  inp.value = '';
  /* Auto reply */
  setTimeout(function() {
    var r = chatReplies[Math.floor(Math.random() * chatReplies.length)];
    var u = chatNames[Math.floor(Math.random() * chatNames.length)];
    addMiniMsg(u.n, u.e, r);
  }, 900 + Math.random() * 1000);
}

function addMiniMsg(name, avatar, text) {
  var mc = document.getElementById('miniChat');
  if (!mc) return;
  var div = document.createElement('div');
  div.className = 'mc-msg';
  div.innerHTML = '<div class="mc-av">' + esc(avatar) + '</div><div><div class="mc-name">' + esc(name) + '</div><div class="mc-text">' + esc(text) + '</div></div>';
  mc.appendChild(div);
  mc.scrollTop = mc.scrollHeight;
  /* Keep last 20 messages */
  while (mc.children.length > 20) mc.removeChild(mc.firstChild);
}

/* Enter on mini chat */
document.getElementById('miniChatInput').addEventListener('keydown', function(e) {
  if (e.key === 'Enter') sendMiniChat();
});

/* Enter on post title/body */
document.addEventListener('keydown', function(e) {
  if (e.key === 'Enter' && e.ctrlKey) {
    if (document.activeElement.id === 'postTitle' || document.activeElement.id === 'postBody') createPost();
  }
});

/* ══════════════════════════════
   MUSIC PLAYER (UI only)
══════════════════════════════ */
var playing = false;
function togglePlay() {
  playing = !playing;
  var btn = document.getElementById('mpPlay');
  if (btn) btn.textContent = playing ? '⏸' : '▶';
}

/* ══════════════════════════════
   TOAST
══════════════════════════════ */
var _toastTO = null;
function showToast(icon, msg) {
  clearTimeout(_toastTO);
  document.getElementById('toastIcon').textContent = icon;
  document.getElementById('toastMsg').textContent  = msg;
  var t = document.getElementById('toast');
  t.classList.add('show');
  _toastTO = setTimeout(function() { t.classList.remove('show'); }, 3000);
}

/* ══════════════════════════════
   INIT
══════════════════════════════ */
renderFeed();
updateStatPosts();