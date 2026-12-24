(async function () {
  if (!window.kl) return;
  var KEY = 'kabaloop-profile-v21';
  var u = await kl.user();
  if (!u) return;
  var read = function () { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  var write = function (d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} };
  var roles = { student: 'Student', lecturer: 'Lecturer / staff', business: 'Campus business', general: 'Community member' };
  var res = await kl.from('profiles').select('*').eq('id', u.id).single();
  var p = res.data;
  if (!p) return;
  var local = read();
  // First login on a device that already has local photos: move them to the account.
  try {
    var patch = {};
    if (!p.avatar_url && /^data:image\//.test(local.avatar || '')) patch.avatar_url = await kl.uploadImage('avatars', local.avatar);
    if (!p.cover_url && /^data:image\//.test(local.cover || '')) patch.cover_url = await kl.uploadImage('covers', local.cover);
    if (Object.keys(patch).length && !(await kl.from('profiles').update(patch).eq('id', u.id)).error) Object.assign(p, patch);
  } catch (e) {}
  var next = Object.assign({}, local, {
    displayName: kl.displayName(p), username: p.username || '', location: p.location, bio: p.bio,
    department: p.department, level: p.level, interests: p.interests, website: p.website,
    role: local.role || roles[p.role] || 'Community member'
  });
  if (p.avatar_url) next.avatar = p.avatar_url; else delete next.avatar;
  if (p.cover_url) next.cover = p.cover_url; else delete next.cover;
  var flag = 'kl-synced-' + location.pathname;
  if (JSON.stringify(next) !== JSON.stringify(local)) {
    write(next);
    if (!sessionStorage.getItem(flag)) { sessionStorage.setItem(flag, '1'); location.reload(); return; }
  }
  sessionStorage.removeItem(flag);
  window.klProfile = { user: u, profile: p, read: read, write: write };
  document.dispatchEvent(new CustomEvent('kl-profile-ready'));
})();
