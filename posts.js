/* posts.js — NEXORA Forums + Posts system */

/* ═══════════════════════════════════
   STATE
═══════════════════════════════════ */
var ME       = null;
var PROFILE  = null;
var curCat   = 'all';
var curSort  = 'new';
var pendingImg = null;
var openComments = {}; /* track which posts have comments open */

/* Canvas bg colors — changed per theme */
var CANVAS_BG = ['rgba(22,8,48,1)', 'rgba(11,4,23,1)'];

/* ═══════════════════════════════════
   CATEGORY THEMES
═══════════════════════════════════ */
var THEMES = {
  'all': {
    icon:'💬', name:'ALL POSTS', desc:'browse everything in the void ~ all voices, all stories',
    accent:'#8b2fc9', accent2:'#d946ef', border:'rgba(139,47,201,.42)',
    bg:'rgba(11,4,23,.85)', layer:'rgba(139,47,201,.04)',
    canvas:['rgba(22,8,48,1)','rgba(11,4,23,1)'],
  },
  'General': {
    icon:'💜', name:'GENERAL', desc:'talk about anything ~ the main void of nexora',
    accent:'#8b2fc9', accent2:'#d946ef', border:'rgba(139,47,201,.42)',
    bg:'rgba(11,4,23,.85)', layer:'rgba(139,47,201,.05)',
    canvas:['rgba(22,8,48,1)','rgba(11,4,23,1)'],
  },
  'Anime & Manga': {
    icon:'🌸', name:'ANIME & MANGA', desc:'kawaii desu ne ~ anime and manga obsession lives here',
    accent:'#f472b6', accent2:'#e879f9', border:'rgba(244,114,182,.42)',
    bg:'rgba(20,5,20,.88)', layer:'rgba(244,114,182,.06)',
    canvas:['rgba(30,5,30,1)','rgba(10,2,15,1)'],
  },
  'Gaming': {
    icon:'🎮', name:'GAMING', desc:'insert coin to continue ~ level up your feed',
    accent:'#22c55e', accent2:'#86efac', border:'rgba(34,197,94,.38)',
    bg:'rgba(2,12,6,.88)', layer:'rgba(34,197,94,.05)',
    canvas:['rgba(2,15,8,1)','rgba(1,8,3,1)'],
  },
  'Music': {
    icon:'🎵', name:'MUSIC', desc:'frequencies of the void ~ what are you listening to',
    accent:'#a78bfa', accent2:'#c4b5fd', border:'rgba(167,139,250,.42)',
    bg:'rgba(8,4,22,.88)', layer:'rgba(167,139,250,.05)',
    canvas:['rgba(8,4,24,1)','rgba(4,2,14,1)'],
  },
  'Horror & Mystery': {
    icon:'💀', name:'HORROR & MYSTERY', desc:'enter if you dare ~ the darkness is watching',
    accent:'#ef4444', accent2:'#fca5a5', border:'rgba(239,68,68,.38)',
    bg:'rgba(12,2,2,.92)', layer:'rgba(239,68,68,.07)',
    canvas:['rgba(18,3,3,1)','rgba(8,1,1,1)'],
  },
  'Art & Design': {
    icon:'🎨', name:'ART & DESIGN', desc:'create, destroy, inspire ~ the canvas is yours',
    accent:'#fb923c', accent2:'#fbbf24', border:'rgba(251,146,60,.38)',
    bg:'rgba(14,6,2,.88)', layer:'rgba(251,146,60,.05)',
    canvas:['rgba(18,7,2,1)','rgba(10,4,1,1)'],
  },
  'Midnight Talks': {
    icon:'🌙', name:'MIDNIGHT TALKS', desc:"3:47am ~ you're not alone in the void",
    accent:'#818cf8', accent2:'#a5b4fc', border:'rgba(129,140,248,.38)',
    bg:'rgba(4,4,14,.92)', layer:'rgba(129,140,248,.05)',
    canvas:['rgba(4,4,18,1)','rgba(2,2,10,1)'],
  },
  'Programming': {
    icon:'💻', name:'PROGRAMMING', desc:'> console.log("welcome to the machine") _',
    accent:'#38bdf8', accent2:'#7dd3fc', border:'rgba(56,189,248,.38)',
    bg:'rgba(2,8,16,.9)', layer:'rgba(56,189,248,.05)',
    canvas:['rgba(2,8,20,1)','rgba(1,4,12,1)'],
  },
};

/* ═══════════════════════════════════
   APPLY THEME
═══════════════════════════════════ */
function applyTheme(cat) {
  var t = THEMES[cat] || THEMES['all'];

  /* CSS variables */
  var root = document.documentElement;
  root.style.setProperty('--theme-accent',  t.accent);
  root.style.setProperty('--theme-accent2', t.accent2);
  root.style.setProperty('--theme-border',  t.border);
  root.style.setProperty('--theme-bg',      t.bg);

  /* Theme overlay layer */
  var layer = document.getElementById('themeLayer');
  if (layer) {
    layer.style.background = t.layer;
    layer.classList.add('show');
  }

  /* Banner */
  setEl('cbIcon', t.icon);
  setEl('cbName', t.name);
  setEl('cbDesc', t.desc);
  var banner = document.getElementById('catBanner');
  if (banner) {
    banner.style.borderColor  = t.border;
    banner.style.background   = t.bg;
  }
  var glow = document.getElementById('catGlow');
  if (glow) glow.style.background = t.accent;

  /* Feed title */
  setEl('feedTitle', '✦ ' + t.name);

  /* Canvas bg */
  CANVAS_BG = t.canvas;

  /* Save last category */
  try { localStorage.setItem('nx_last_cat', cat); } catch(e) {}
}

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
  PROFILE = pr.data || { username: ME.email.split('@')[0], avatar: '🌙' };

  /* Topbar */
  setEl('topAv',   PROFILE.avatar || PROFILE.username.charAt(0).toUpperCase());
  setEl('topName', PROFILE.username);

  /* Create post avatar */
  var cpAv = document.getElementById('cpAv');
  if (cpAv) {
    var savedAv = localStorage.getItem('nx_av_' + ME.id);
    if (savedAv) { cpAv.style.backgroundImage = 'url('+savedAv+')'; cpAv.style.backgroundSize='cover'; cpAv.style.backgroundPosition='center'; cpAv.textContent=''; }
    else cpAv.textContent = PROFILE.avatar || '🌙';
    var topAv = document.getElementById('topAv');
    if (topAv && savedAv) { topAv.style.backgroundImage='url('+savedAv+')'; topAv.style.backgroundSize='cover'; topAv.style.backgroundPosition='center'; topAv.textContent=''; }
  }

  /* Restore last category */
  try {
    var lastCat = localStorage.getItem('nx_last_cat') || 'all';
    var btn = document.querySelector('.cat-btn.active');
    if (btn) btn.classList.remove('active');
    curCat = lastCat;
  } catch(e) {}

  applyTheme(curCat);
  updateCounts();
  renderFeed();

  /* Set select to current category */
  if (curCat !== 'all') {
    var sel = document.getElementById('postCat');
    if (sel) sel.value = curCat;
  }
})();

/* ═══════════════════════════════════
   STORAGE
═══════════════════════════════════ */
var POSTS_KEY = 'nx_posts';

function getPosts() {
  try { return JSON.parse(localStorage.getItem(POSTS_KEY) || '[]'); }
  catch(e) { return []; }
}
function savePosts(p) { localStorage.setItem(POSTS_KEY, JSON.stringify(p)); }
function makeId() { return Date.now().toString(36) + Math.random().toString(36).slice(2,5); }
function timeAgo(ts) {
  var d = Date.now() - ts;
  if (d < 60000)    return 'just now';
  if (d < 3600000)  return Math.floor(d/60000)  + 'm ago';
  if (d < 86400000) return Math.floor(d/3600000) + 'h ago';
  return new Date(ts).toLocaleDateString('en',{month:'short',day:'numeric'});
}
function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

/* ═══════════════════════════════════
   CATEGORY SELECT
═══════════════════════════════════ */
function selectCat(cat, btn) {
  document.querySelectorAll('.cat-btn').forEach(function(b){ b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  curCat = cat;
  applyTheme(cat);
  /* Update post category select */
  var sel = document.getElementById('postCat');
  if (sel && cat !== 'all') sel.value = cat;
  renderFeed();
}

/* ═══════════════════════════════════
   SORT
═══════════════════════════════════ */
function setSort(type, btn) {
  curSort = type;
  document.querySelectorAll('.filter-btn').forEach(function(b){ b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  renderFeed();
}

/* ═══════════════════════════════════
   IMAGE HANDLING
═══════════════════════════════════ */
function handleImg(e) {
  var f = e.target.files[0];
  if (!f) return;
  if (f.size > 5 * 1024 * 1024) { showToast('⚠','max 5MB~'); return; }
  var reader = new FileReader();
  reader.onload = function(ev) {
    pendingImg = ev.target.result;
    var prev = document.getElementById('imgPreview');
    var img  = document.getElementById('imgPreviewImg');
    if (img)  img.src = pendingImg;
    if (prev) prev.style.display = 'block';
  };
  reader.readAsDataURL(f);
  e.target.value = '';
}

function clearImg() {
  pendingImg = null;
  var prev = document.getElementById('imgPreview');
  if (prev) prev.style.display = 'none';
}

/* ═══════════════════════════════════
   CREATE POST
═══════════════════════════════════ */
function createPost() {
  if (!ME || !PROFILE) return;
  var title = (document.getElementById('postTitle').value || '').trim();
  var body  = (document.getElementById('postBody').value  || '').trim();
  var cat   = document.getElementById('postCat').value;
  if (!title) { showToast('⚠','please add a title~'); return; }
  if (!body && !pendingImg) { showToast('⚠','please write something or add an image~'); return; }

  var post = {
    id:       makeId(),
    user_id:  ME.id,
    username: PROFILE.username,
    avatar:   PROFILE.avatar || '🌙',
    category: cat,
    title:    title,
    body:     body,
    img:      pendingImg || null,
    likes:    [],
    comments: [],
    time:     Date.now(),
  };

  var posts = getPosts();
  posts.unshift(post);
  savePosts(posts);

  /* Clear form */
  document.getElementById('postTitle').value = '';
  document.getElementById('postBody').value  = '';
  clearImg();

  updateCounts();
  renderFeed();
  showToast('✦','post published~ 💜');
}

/* ═══════════════════════════════════
   RENDER FEED
═══════════════════════════════════ */
function renderFeed() {
  var el    = document.getElementById('feedList');
  var posts = getPosts();

  /* Filter */
  if (curCat !== 'all') posts = posts.filter(function(p){ return p.category === curCat; });
  if (curSort === 'mine') posts = posts.filter(function(p){ return ME && p.user_id === ME.id; });
  if (curSort === 'top')  posts.sort(function(a,b){ return b.likes.length - a.likes.length; });

  if (posts.length === 0) {
    el.innerHTML = '<div class="feed-empty"><span class="feed-empty-icon">🌙</span>no posts here yet~<br>be the first to post ✦</div>';
    return;
  }

  el.innerHTML = posts.map(function(p) { return buildPostHTML(p); }).join('');
}

function buildPostHTML(p) {
  var liked  = ME && p.likes.indexOf(ME.id) > -1;
  var isOwn  = ME && p.user_id === ME.id;
  var commOpen = openComments[p.id];

  /* Avatar for post */
  var savedAv = p.user_id && localStorage.getItem('nx_av_' + p.user_id);
  var avStyle = savedAv
    ? 'style="background-image:url('+savedAv+');background-size:cover;background-position:center;"'
    : '';
  var avContent = savedAv ? '' : esc(p.avatar || '👤');

  return (
    '<div class="post-card" id="post-'+p.id+'">' +
      '<div class="pc-head">' +
        '<div class="pc-av" '+avStyle+'>'+avContent+'</div>' +
        '<span class="pc-user">'+esc(p.username)+'</span>' +
        '<span class="pc-cat">'+esc(p.category)+'</span>' +
        '<span class="pc-time">'+timeAgo(p.time)+'</span>' +
        (isOwn ? '<button class="pc-del" onclick="deletePost(\''+p.id+'\')">✕</button>' : '') +
      '</div>' +
      '<div class="pc-title">'+esc(p.title)+'</div>' +
      (p.body ? '<div class="pc-body">'+esc(p.body)+'</div>' : '') +
      (p.img  ? '<div class="pc-img"><img src="'+p.img+'" onclick="openImg(this.src)" alt="post image"/></div>' : '') +
      '<div class="pc-foot">' +
        '<button class="pc-action'+(liked?' liked':'')+'" onclick="likePost(\''+p.id+'\')">💜 '+p.likes.length+'</button>' +
        '<button class="pc-action" onclick="toggleComments(\''+p.id+'\')">💬 '+p.comments.length+'</button>' +
        '<button class="pc-action" onclick="showToast(\'🔖\',\'saved~\')">🔖 save</button>' +
      '</div>' +
      (commOpen ? buildCommentsHTML(p) : '') +
    '</div>'
  );
}

/* ═══════════════════════════════════
   LIKE
═══════════════════════════════════ */
function likePost(id) {
  if (!ME) return;
  var posts = getPosts();
  var p = posts.find(function(x){ return x.id===id; });
  if (!p) return;
  var idx = p.likes.indexOf(ME.id);
  if (idx > -1) p.likes.splice(idx,1); else p.likes.push(ME.id);
  savePosts(posts);
  renderFeed();
}

/* ═══════════════════════════════════
   DELETE
═══════════════════════════════════ */
function deletePost(id) {
  savePosts(getPosts().filter(function(p){ return !(p.id===id && p.user_id===ME.id); }));
  updateCounts();
  renderFeed();
  showToast('◇','post deleted~');
}

/* ═══════════════════════════════════
   COMMENTS
═══════════════════════════════════ */
function toggleComments(id) {
  openComments[id] = !openComments[id];
  renderFeed();
}

function buildCommentsHTML(p) {
  var html = '<div class="comments-section">';
  if (p.comments.length > 0) {
    html += p.comments.map(function(c) {
      var cAv = c.user_id && localStorage.getItem('nx_av_' + c.user_id);
      return '<div class="comment-item">' +
        '<div class="cm-av" '+(cAv?'style="background-image:url('+cAv+');background-size:cover;background-position:center;"':'')+'>'+
          (cAv ? '' : esc(c.avatar||'👤')) +
        '</div>' +
        '<div><div class="cm-user">'+esc(c.username)+'</div><div class="cm-text">'+esc(c.text)+'</div></div>' +
      '</div>';
    }).join('');
  } else {
    html += '<div style="font-size:.65rem;color:rgba(124,58,237,.35);padding:4px 0 8px">no comments yet~ be the first ✦</div>';
  }
  html += '<div class="cm-input-row">' +
    '<input type="text" class="cm-inp" id="cm-'+p.id+'" placeholder="write a comment…" onkeydown="if(event.key===\'Enter\')submitComment(\''+p.id+'\')" />' +
    '<button class="cm-send" onclick="submitComment(\''+p.id+'\')">send</button>' +
  '</div></div>';
  return html;
}

function submitComment(postId) {
  if (!ME || !PROFILE) return;
  var inp  = document.getElementById('cm-' + postId);
  var text = (inp && inp.value || '').trim();
  if (!text) return;

  var posts = getPosts();
  var p = posts.find(function(x){ return x.id===postId; });
  if (!p) return;

  p.comments.push({
    user_id:  ME.id,
    username: PROFILE.username,
    avatar:   PROFILE.avatar || '🌙',
    text:     text,
    time:     Date.now(),
  });
  savePosts(posts);
  renderFeed();
}

/* ═══════════════════════════════════
   IMAGE FULLSCREEN
═══════════════════════════════════ */
function openImg(src) {
  var ov = document.createElement('div');
  ov.className = 'img-overlay';
  ov.innerHTML = '<img src="'+src+'"/><button class="img-overlay-close" onclick="this.parentElement.remove()">✕</button>';
  ov.addEventListener('click', function(e){ if(e.target===ov) ov.remove(); });
  document.body.appendChild(ov);
}

/* ═══════════════════════════════════
   COUNT BADGES IN SIDEBAR
═══════════════════════════════════ */
function updateCounts() {
  var posts = getPosts();
  var counts = {};
  posts.forEach(function(p){ counts[p.category] = (counts[p.category]||0) + 1; });
  setEl('cnt-all',         posts.length);
  setEl('cnt-General',     counts['General']        || 0);
  setEl('cnt-Anime',       counts['Anime & Manga']  || 0);
  setEl('cnt-Gaming',      counts['Gaming']         || 0);
  setEl('cnt-Music',       counts['Music']          || 0);
  setEl('cnt-Horror',      counts['Horror & Mystery']|| 0);
  setEl('cnt-Art',         counts['Art & Design']   || 0);
  setEl('cnt-Midnight',    counts['Midnight Talks']  || 0);
  setEl('cnt-Programming', counts['Programming']     || 0);
}

/* ═══════════════════════════════════
   HELPERS
═══════════════════════════════════ */
function setEl(id, v) { var e=document.getElementById(id); if(e) e.textContent=v; }

var _tTO = null;
function showToast(icon, msg) {
  clearTimeout(_tTO);
  setEl('toastIcon', icon); setEl('toastMsg', msg);
  var t = document.getElementById('toast');
  t.classList.add('show');
  _tTO = setTimeout(function(){ t.classList.remove('show'); }, 3000);
}