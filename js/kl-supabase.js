(function () {
  var SUPABASE_URL = 'https://bzeirednjrrfocgrjhpq.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_4Fetu1F9qPtrUDXvV4D9QA_ejKyls7-';
  if (!window.supabase || !window.supabase.createClient) { console.warn('KabaLoop: Supabase library failed to load'); return; }
  var kl = window.kl = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  kl.siteBase = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');

  kl.user = function () { return kl.auth.getSession().then(function (r) { return r.data.session && r.data.session.user; }); };
  kl.displayName = function (p) { return (p && ((p.display_name || '').trim() || ((p.first_name || '') + ' ' + (p.last_name || '')).trim())) || 'KabaLoop member'; };
  kl.initials = function (n) { return (n || 'K').trim().split(/\s+/).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase() || 'K'; };
  kl.uploadImage = async function (bucket, fileOrDataUrl) {
    var u = await kl.user();
    if (!u) throw new Error('Please log in first.');
    var blob = fileOrDataUrl;
    if (typeof blob === 'string') blob = await (await fetch(blob)).blob();
    var type = blob.type || 'image/jpeg';
    var ext = (type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    var path = u.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    var res = await kl.storage.from(bucket).upload(path, blob, { contentType: type, upsert: false });
    if (res.error) throw res.error;
    return kl.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  };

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
