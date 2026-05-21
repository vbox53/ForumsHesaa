/* login.js */

/* If already logged in → go to home */
sb.auth.getSession().then(function(res) {
  if (res.data && res.data.session) {
    window.location.href = 'home.html';
  }
});

/* ── Tab switching ── */
function showTab(tab) {
  var isLogin = tab === 'login';
  document.getElementById('loginForm').style.display  = isLogin ? 'block' : 'none';
  document.getElementById('signupForm').style.display = isLogin ? 'none'  : 'block';
  document.getElementById('tabLogin').classList.toggle('active',  isLogin);
  document.getElementById('tabSignup').classList.toggle('active', !isLogin);
  showMsg('', '');
}

/* ── Message helper ── */
function showMsg(type, text) {
  var el = document.getElementById('authMsg');
  el.textContent  = text;
  el.className    = 'auth-msg ' + (type || '');
  el.style.display = text ? 'block' : 'none';
}

function setLoading(btnId, loading) {
  var btn = document.getElementById(btnId);
  if (btn) btn.disabled = loading;
}

/* ── Login ── */
document.getElementById('loginBtn').addEventListener('click', async function() {
  var email    = document.getElementById('loginEmail').value.trim();
  var password = document.getElementById('loginPassword').value;

  if (!email || !password) { showMsg('error', 'please fill all fields'); return; }

  setLoading('loginBtn', true);
  var res = await sb.auth.signInWithPassword({ email: email, password: password });
  setLoading('loginBtn', false);

  if (res.error) {
    showMsg('error', res.error.message);
    return;
  }
  window.location.href = 'home.html';
});

/* ── Signup ── */
document.getElementById('signupBtn').addEventListener('click', async function() {
  var username = document.getElementById('signupUsername').value.trim();
  var email    = document.getElementById('signupEmail').value.trim();
  var password = document.getElementById('signupPassword').value;

  if (!username || !email || !password) { showMsg('error', 'please fill all fields'); return; }
  if (username.length < 2)              { showMsg('error', 'username too short');      return; }
  if (password.length < 6)             { showMsg('error', 'password min 6 chars');     return; }

  setLoading('signupBtn', true);

  /* Check username taken */
  var check = await sb.from('profiles').select('id').eq('username', username).maybeSingle();
  if (check.data) {
    setLoading('signupBtn', false);
    showMsg('error', 'username already taken');
    return;
  }

  /* Create auth user */
  var res = await sb.auth.signUp({
    email:    email,
    password: password,
    options:  { data: { username: username } }
  });

  setLoading('signupBtn', false);

  if (res.error) { showMsg('error', res.error.message); return; }

  /* Create profile row */
  if (res.data && res.data.user) {
    await sb.from('profiles').insert({
      id:       res.data.user.id,
      username: username,
      avatar:   '🌙',
      bio:      '',
    });
  }

  if (res.data && res.data.session) {
    /* Email confirm OFF → go straight to home */
    window.location.href = 'home.html';
  } else {
    showMsg('success', 'check your email to confirm your account');
  }
});

/* Enter key support */
document.addEventListener('keydown', function(e) {
  if (e.key !== 'Enter') return;
  var loginVisible  = document.getElementById('loginForm').style.display  !== 'none';
  var signupVisible = document.getElementById('signupForm').style.display !== 'none';
  if (loginVisible)  document.getElementById('loginBtn').click();
  if (signupVisible) document.getElementById('signupBtn').click();
});