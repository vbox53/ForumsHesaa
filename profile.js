/* profile.js */

var ME = null, PROFILE = null, interests = [];

/* ── Init ── */
(async function(){
  var res = await sb.auth.getSession();
  if(!res.data||!res.data.session){ window.location.href='login.html'; return; }
  ME = res.data.session.user;
  await loadProfile();
  loadMyPosts();
  /* load saved avatar/banner */
  var av = localStorage.getItem('nx_av_'+ME.id);
  if(av){ var el=document.getElementById('profAv'); if(el) el.innerHTML='<img src="'+av+'"/>'; var t=document.getElementById('topAv'); if(t){t.textContent='';t.style.backgroundImage='url('+av+')';t.style.backgroundSize='cover';t.style.backgroundPosition='center';} }
  var bn = localStorage.getItem('nx_bn_'+ME.id);
  if(bn){ var b=document.getElementById('profBanner'); if(b) b.style.backgroundImage='url('+bn+')';}
})();

async function loadProfile(){
  var r = await sb.from('profiles').select('*').eq('id',ME.id).single();
  if(r.data){ PROFILE=r.data; }
  else {
    PROFILE={ id:ME.id, username:ME.user_metadata&&ME.user_metadata.username||ME.email.split('@')[0], avatar:'🌙', bio:'', role:'dreamer', music:'', interests:[] };
    await sb.from('profiles').insert(PROFILE);
  }
  /* Clean corrupt §§ data */
  if (PROFILE.bio   === '§§') PROFILE.bio   = '';
  if (PROFILE.music === '§§') PROFILE.music = '';
  if (PROFILE.role  === '§§') PROFILE.role  = 'dreamer';

  /* Load interests safely */
  try {
    if (Array.isArray(PROFILE.interests)) {
      interests = PROFILE.interests;
    } else if (typeof PROFILE.interests === 'string' && PROFILE.interests) {
      interests = JSON.parse(PROFILE.interests);
    } else {
      interests = [];
    }
  } catch(e) { interests = []; }
  renderDisplay();
  /* populate edit form */
  setVal('editUsername', PROFILE.username);
  setVal('editRole',     PROFILE.role||'');
  setVal('editBio',      PROFILE.bio||'');
  setVal('editMusic',    PROFILE.music||'');
  renderIntTags();
}

function renderDisplay(){
  setEl('topAv',   PROFILE.avatar||(PROFILE.username&&PROFILE.username.charAt(0).toUpperCase())||'?');
  setEl('topName', PROFILE.username);
  setEl('profName',    PROFILE.username);
  setEl('profRole',    '✦ '+(PROFILE.role||'dreamer')+' ✦');
  setEl('profBioTxt',  PROFILE.bio||'lost soul navigating the void 🌙');
  /* stats */
  var posts = getMyPosts();
  var likes = posts.reduce(function(t,p){return t+(p.likes||[]).length;},0);
  setEl('stPts',     PROFILE.points||0);
  setEl('stPosts',   posts.length);
  setEl('stFriends', 0);
  setEl('stLikes',   likes);
  setEl('chipPosts', '📝 '+posts.length+' post'+(posts.length!==1?'s':''));
  /* music */
  if(PROFILE.music){
    setEl('mwTitle',  PROFILE.music);
    setEl('mwArtist', 'favorite music ✦');
  }
  /* interests display */
  renderIntDisplay();
}

/* ── Edit toggle ── */
function toggleEdit(){
  var p = document.getElementById('editPanel');
  p.style.display = p.style.display==='none'?'block':'none';
}

/* ── Interests ── */
function addInterest(){
  var s=document.getElementById('intSelect'); var v=s.value;
  if(!v) return;
  if(interests.indexOf(v)>-1){showToast('⚠','already added~');return;}
  if(interests.length>=10){showToast('⚠','max 10~');return;}
  interests.push(v); s.value='';
  renderIntTags();
}
function removeInterest(v){ interests=interests.filter(function(i){return i!==v;}); renderIntTags(); }
function renderIntTags(){
  var el=document.getElementById('intTags'); if(!el) return;
  el.innerHTML=interests.map(function(i){
    return '<div class="int-tag">'+esc(i)+'<button onclick="removeInterest(\''+esc(i)+'\')">✕</button></div>';
  }).join('');
}
function renderIntDisplay(){
  var el=document.getElementById('intDisplay'); if(!el) return;
  if(!interests.length){ el.innerHTML='<span style="font-size:.65rem;color:rgba(124,58,237,.35)">no interests added yet~</span>'; return; }
  el.innerHTML=interests.map(function(i){ return '<span class="int-chip">'+esc(i)+'</span>'; }).join('');
}

/* ── Save ── */
async function saveProfile(){
  console.log('[profile] saveProfile called, ME=', ME);
  if(!ME){ showSaveMsg('not logged in~','err'); return; }

  var username = (document.getElementById('editUsername').value||'').trim();
  var role     = (document.getElementById('editRole').value    ||'').trim();
  var bio      = (document.getElementById('editBio').value     ||'').trim();
  var music    = (document.getElementById('editMusic').value   ||'').trim();

  if(!username){ showSaveMsg('username cannot be empty~','err'); return; }

  /* Ensure interests is a plain array of strings */
  var safeInterests = Array.isArray(interests) ? interests : [];

  var updates = {
    username: username,
    role:     role || 'dreamer',
    bio:      bio,
    music:    music,
    interests: safeInterests,
  };

  console.log('[profile] saving updates:', updates);
  console.log('[profile] user id:', ME.id);

  var r = await sb.from('profiles').update(updates).eq('id', ME.id);

  console.log('[profile] save result:', r);

  if (r.error) {
    console.error('[profile] save error:', r.error);
    /* Try without interests if that column is missing */
    if (r.error.message && r.error.message.includes('interests')) {
      delete updates.interests;
      var r2 = await sb.from('profiles').update(updates).eq('id', ME.id);
      if (r2.error) { showSaveMsg('error: '+r2.error.message,'err'); return; }
    } else {
      showSaveMsg('error: '+r.error.message,'err');
      return;
    }
  }

  /* Update local cache */
  Object.assign(PROFILE, updates, { interests: safeInterests });

  /* Update navbar name and avatar */
  setEl('topName', username);
  var topAv = document.getElementById('topAv');
  if (topAv) {
    var savedAv = localStorage.getItem('nx_av_' + ME.id);
    if (!savedAv) topAv.textContent = PROFILE.avatar || username.charAt(0).toUpperCase();
  }

  renderDisplay();
  showSaveMsg('✦ saved successfully~', 'ok');
  showToast('✦', 'profile saved 💜');
}

/* ── Avatar / Banner ── */
function uploadAvatar(e){
  var f=e.target.files[0]; if(!f||f.size>3*1024*1024){showToast('⚠','max 3MB~');return;}
  var r=new FileReader();
  r.onload=function(ev){
    var d=ev.target.result;
    localStorage.setItem('nx_av_'+ME.id,d);
    var av=document.getElementById('profAv'); if(av) av.innerHTML='<img src="'+d+'"/>';
    var t=document.getElementById('topAv'); if(t){t.textContent='';t.style.backgroundImage='url('+d+')';t.style.backgroundSize='cover';t.style.backgroundPosition='center';}
    showToast('✦','avatar updated~');
  };
  r.readAsDataURL(f); e.target.value='';
}
function uploadBanner(e){
  var f=e.target.files[0]; if(!f||f.size>4*1024*1024){showToast('⚠','max 4MB~');return;}
  var r=new FileReader();
  r.onload=function(ev){
    var d=ev.target.result;
    localStorage.setItem('nx_bn_'+ME.id,d);
    var b=document.getElementById('profBanner'); if(b) b.style.backgroundImage='url('+d+')';
    showToast('✦','banner updated~');
  };
  r.readAsDataURL(f); e.target.value='';
}

/* ── My Posts ── */
function getMyPosts(){
  try{ var a=JSON.parse(localStorage.getItem('nx_posts')||'[]'); return a.filter(function(p){return p.user_id===ME.id;}); }catch(e){return [];}
}
function loadMyPosts(){
  var el=document.getElementById('myPosts');
  var posts=getMyPosts();
  if(!posts.length){ el.innerHTML='<div class="posts-empty">no posts yet~ create your first post ✦<br><a href="home.html" style="color:#a855f7">go to home →</a></div>'; return; }
  el.innerHTML=posts.map(function(p){
    return '<div class="post-card">'+
      '<div class="pc-head"><div class="pc-av">'+(PROFILE&&PROFILE.avatar||'🌙')+'</div>'+
      '<span class="pc-user">'+esc(p.username)+'</span>'+
      '<span class="pc-cat">'+esc(p.category)+'</span>'+
      '<span class="pc-time">'+timeAgo(p.time)+'</span></div>'+
      '<div class="pc-title">'+esc(p.title)+'</div>'+
      '<div class="pc-body">'+esc(p.body)+'</div>'+
      '<div class="pc-foot">'+
        '<span class="pc-action">💜 '+(p.likes||[]).length+'</span>'+
        '<span class="pc-action">💬 '+(p.comments||[]).length+'</span>'+
        '<button class="pc-action" style="margin-left:auto;border-color:rgba(239,68,68,.25);color:rgba(239,68,68,.5)" onclick="delPost(\''+p.id+'\')">✕ delete</button>'+
      '</div></div>';
  }).join('');
}
function delPost(id){
  var posts=JSON.parse(localStorage.getItem('nx_posts')||'[]').filter(function(p){return p.id!==id;});
  localStorage.setItem('nx_posts',JSON.stringify(posts));
  loadMyPosts(); renderDisplay(); showToast('◇','post deleted~');
}

/* ── Logout ── */
function logout(){ sb.auth.signOut().then(function(){ window.location.href='login.html'; }); }

/* ── Helpers ── */
function setEl(id,v){ var e=document.getElementById(id); if(e) e.textContent=v; }
function setVal(id,v){ var e=document.getElementById(id); if(e) e.value=v; }
function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function timeAgo(ts){ var d=Date.now()-ts; if(d<60000)return'just now'; if(d<3600000)return Math.floor(d/60000)+'m ago'; if(d<86400000)return Math.floor(d/3600000)+'h ago'; return new Date(ts).toLocaleDateString('en',{month:'short',day:'numeric'}); }
function showSaveMsg(m,t){ var e=document.getElementById('saveMsg'); if(!e)return; e.textContent=m; e.style.color=t==='ok'?'#22c55e':'#fca5a5'; setTimeout(function(){e.textContent='';},3000); }
var _tTO=null;
function showToast(icon,msg){ clearTimeout(_tTO); setEl('toastIcon',icon); setEl('toastMsg',msg); var t=document.getElementById('toast'); t.classList.add('show'); _tTO=setTimeout(function(){t.classList.remove('show');},3000); }