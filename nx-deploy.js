/* nx-deploy.js
   Load this SECOND on every page (after supabase.js).
   Handles GitHub Pages path detection and safe navigation.
   Does NOT modify any other system. */

/* ── Detect base path ── */
window.NX_BASE = (function() {
  var host = window.location.hostname;
  /* GitHub Pages: username.github.io/reponame/ */
  if (host.includes('github.io')) {
    var parts = window.location.pathname.split('/').filter(Boolean);
    /* First part is the repo name */
    return parts.length > 0 ? '/' + parts[0] + '/' : '/';
  }
  /* Localhost — no subfolder needed */
  return '/';
})();

/* ── Safe navigation ── */
window.NXGo = function(page) {
  window.location.href = window.NX_BASE + page;
};

/* ── Patch all redirects to use NX_BASE ── */
(function patchRedirects() {
  /* Only patch on GitHub Pages */
  if (!window.location.hostname.includes('github.io')) return;

  /* Override location.href setter for bare filenames */
  var _orig = Object.getOwnPropertyDescriptor(window.location, 'href');
  /* Can't override location.href directly — instead we patch after load */
  /* All pages already use window.location.href = 'page.html'
     On GitHub Pages, relative paths work correctly IF the base is right.
     The fix: add a <base> tag pointing to the repo subfolder. */
  var base = document.createElement('base');
  base.href = window.location.origin + window.NX_BASE;
  /* Insert as first child of head */
  var head = document.head || document.getElementsByTagName('head')[0];
  if (head && !document.querySelector('base')) {
    head.insertBefore(base, head.firstChild);
  }
})();

/* ── Auth session persistence fix ── */
/* Supabase stores session in localStorage by default.
   On GitHub Pages, make sure we're reading the session correctly. */
(function fixAuthCallback() {
  /* Handle OAuth/magic link callbacks with hash tokens */
  var hash = window.location.hash || '';
  if (hash.includes('access_token') || hash.includes('error_description')) {
    /* Let Supabase process the hash, then redirect to home */
    if (window.sb) {
      sb.auth.getSession().then(function(res) {
        if (res.data && res.data.session) {
          /* Clean URL hash */
          history.replaceState(null, '', window.location.pathname);
          window.location.href = window.NX_BASE + 'home.html';
        }
      });
    }
  }
})();

console.log('[NEXORA] base path:', window.NX_BASE);