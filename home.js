/* home.js */

var ME = null;
var MY_PROFILE = null;

/* ── Auth guard ── */
(async function() {
  var res = await sb.auth.getSession();
  if (!res.data || !res.data.session) {
    window.location.href = 'login.html';
    return;
  }
  ME = res.data.session.user;
  await loadProfile();
  renderFeed();
})();

/* ── Load profile from Supabase ── */
async function loadProfile() {
  var res = await sb.from('profiles')
    .select('*')
    .eq('id', ME.id)
    .single();

  if (res.data) {
    MY_PROFILE = res.data;
  } else {
    /* Fallback to user_metadata */
    MY_PROFILE = {
      username: ME.user_metadata.username || ME.email.split('@')[0],
      avatar:   '🌙',
      bio:      '',
      role:     'dreamer',
    };
  }

  /* Update UI */
  var ini = MY_PROFILE.username.charAt(0).toUpperCase();
  setEl('userAv',   MY_PROFILE.avatar || ini);
  setEl('userName', MY_PROFILE.username);
  setEl('cpAv',     MY_PROFILE.avatar || ini);
  setEl('sideAv',   MY_PROFILE.avatar || ini);
  setEl('sideName', MY_PROFILE.username);
  setEl('sideRole', MY_PROFILE.role || 'dreamer');

  /* Post count */
  var posts = getPosts();
  var mine  = posts.filter(function(p) { return p.user_id === ME.id; });
  setEl('statPosts', mine.length);
}

function setEl(id, val) {
  var el = document.getElementById(id);
  if (el) el.textContent = val;
}

/* ── Logout ── */
function logout() {
  sb.auth.signOut().then(function() {
    window.location.href = 'login.html';
  });
}

/* ══════════════════════════
   POSTS — localStorage
══════════════════════════ */
var POSTS_KEY = 'nx_posts';

function getPosts() {
  try { return JSON.parse(localStorage.getItem(POSTS_KEY) || '[]'); }
  catch(e) { return []; }
}
function savePosts(posts) {
  localStorage.setItem(POSTS_KEY, JSON.stringify(posts));
}
function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2,5);
}
function timeAgo(ts) {
  var d = Date.now() - ts;
  if (d < 60000)    return 'just now';
  if (d < 3600000)  return Math.floor(d/60000)  + 'm ago';
  if (d < 86400000) return Math.floor(d/3600000) + 'h ago';
  return new Date(ts).toLocaleDateString('en',{month:'short',day:'numeric'});
}

/* ── Create post ── */
function createPost() {
  if (!ME || !MY_PROFILE) return;
  var title = (document.getElementById('postTitle').value || '').trim();
  var body  = (document.getElementById('postBody').value  || '').trim();
  var cat   = document.getElementById('postCategory').value;

  if (!title) { alert('please add a title'); return; }
  if (!body)  { alert('please add content'); return; }

  var post = {
    id:       makeId(),
    user_id:  ME.id,
    username: MY_PROFILE.username,
    avatar:   MY_PROFILE.avatar || '🌙',
    category: cat,
    title:    title,
    body:     body,
    likes:    [],
    comments: [],
    time:     Date.now(),
  };

  var posts = getPosts();
  posts.unshift(post);
  savePosts(posts);

  document.getElementById('postTitle').value = '';
  document.getElementById('postBody').value  = '';

  renderFeed();
  setEl('statPosts', posts.filter(function(p){ return p.user_id === ME.id; }).length);
}

/* ── Render feed ── */
function renderFeed() {
  var el    = document.getElementById('feedList');
  var posts = getPosts();

  if (posts.length === 0) {
    el.innerHTML = '<div class="feed-empty">no posts yet~ be the first ✦</div>';
    return;
  }

  el.innerHTML = posts.map(function(p) {
    var liked  = ME && p.likes.indexOf(ME.id) > -1;
    var isOwn  = ME && p.user_id === ME.id;
    return (
      '<div class="post-card card">' +
        '<div class="pc-head">' +
          '<div class="user-av sm">' + esc(p.avatar || '👤') + '</div>' +
          '<span class="pc-user">' + esc(p.username) + '</span>' +
          '<span class="pc-cat">' + esc(p.category) + '</span>' +
          '<span class="pc-time">' + timeAgo(p.time) + '</span>' +
        '</div>' +
        '<div class="pc-title">' + esc(p.title) + '</div>' +
        '<div class="pc-body">'  + esc(p.body)  + '</div>' +
        '<div class="pc-foot">' +
          '<button class="pc-action' + (liked ? ' liked' : '') + '" onclick="likePost(\'' + p.id + '\')">💜 ' + p.likes.length + '</button>' +
          '<button class="pc-action" onclick="alert(\'comments coming soon~\')">💬 ' + p.comments.length + '</button>' +
          (isOwn ? '<button class="pc-del" onclick="deletePost(\'' + p.id + '\')">✕</button>' : '') +
        '</div>' +
      '</div>'
    );
  }).join('');
}

/* ── Like ── */
function likePost(id) {
  if (!ME) return;
  var posts = getPosts();
  var p = posts.find(function(x) { return x.id === id; });
  if (!p) return;
  var idx = p.likes.indexOf(ME.id);
  if (idx > -1) p.likes.splice(idx, 1);
  else p.likes.push(ME.id);
  savePosts(posts);
  renderFeed();
}

/* ── Delete ── */
function deletePost(id) {
  var posts = getPosts().filter(function(p) {
    return !(p.id === id && p.user_id === ME.id);
  });
  savePosts(posts);
  renderFeed();
  setEl('statPosts', posts.filter(function(p){ return p.user_id === ME.id; }).length);
}

function esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}