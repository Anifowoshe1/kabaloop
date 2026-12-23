(function () {
  var SUPABASE_URL = 'https://bzeirednjrrfocgrjhpq.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_4Fetu1F9qPtrUDXvV4D9QA_ejKyls7-';
  if (!window.supabase || !window.supabase.createClient) { console.warn('KabaLoop: Supabase library failed to load'); return; }
  var kl = window.kl = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  kl.siteBase = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');

  function applySession(session) {
    document.documentElement.classList.toggle('kl-signed-in', !!session);
    if (!session) return;
    document.querySelectorAll('a[href="auth.html"]').forEach(function (a) {
      if (a.closest('.back')) return;
      a.href = 'profile.html';
      if (/join kabaloop|create account/i.test(a.textContent)) {
        var icon = a.querySelector('i,svg');
        a.textContent = 'My profile';
        if (icon) a.appendChild(icon);
      }
    });
  }
  kl.auth.getSession().then(function (r) { applySession(r.data.session); });
  kl.auth.onAuthStateChange(function (_e, session) { applySession(session); });

  window.klSignOut = function () {
    return kl.auth.signOut().then(function () { location.href = 'auth.html'; });
  };
})();
