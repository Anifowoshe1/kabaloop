(function () {
  var SUPABASE_URL = 'https://bzeirednjrrfocgrjhpq.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_4Fetu1F9qPtrUDXvV4D9QA_ejKyls7-';
  if (!window.supabase || !window.supabase.createClient) { console.warn('KabaLoop: Supabase library failed to load'); return; }
  var kl = window.kl = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  kl.siteBase = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');

  kl.user = function () { return kl.auth.getSession().then(function (r) { return r.data.session && r.data.session.user; }); };
  kl.displayName = function (p) { return (p && ((p.display_name || '').trim() || ((p.first_name || '') + ' ' + (p.last_name || '')).trim())) || 'KabaLoop member'; };
  kl.initials = function (n) { return (n || 'K').trim().split(/\s+/).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase() || 'K'; };
  kl.safeUrl = function (url, allowDataImage) {
    if (!url || typeof url !== 'string') return '';
    var v = url.trim();
    if (allowDataImage && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(v)) return v;
    if (/^https?:\/\//i.test(v)) return v;
    return '';
  };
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

  // --- Moderation & safety helpers (V45) ---
  kl.REPORT_REASONS = [
    { value: 'harassment', label: 'Harassment or bullying' },
    { value: 'threats', label: 'Threats or intimidation' },
    { value: 'spam_scam', label: 'Spam or scam' },
    { value: 'impersonation', label: 'Impersonation' },
    { value: 'inappropriate_content', label: 'Inappropriate content' },
    { value: 'privacy_violation', label: 'Privacy violation' },
    { value: 'other', label: 'Other safety concern' }
  ];

  kl.getMyProfile = async function () {
    var u = await kl.user();
    if (!u) return null;
    var res = await kl.from('profiles').select('*').eq('id', u.id).single();
    return res.error ? null : res.data;
  };

  kl.isAdmin = async function () {
    var u = await kl.user();
    if (!u) return false;
    var res = await kl.rpc('is_admin');
    if (res.error) return false;
    return !!res.data;
  };

  kl.getBlocks = async function () {
    var u = await kl.user();
    if (!u) return [];
    var res = await kl.from('user_blocks')
      .select('blocked_id,created_at,blocked:profiles!user_blocks_blocked_id_fkey(id,display_name,first_name,last_name,username,avatar_url)')
      .eq('blocker_id', u.id)
      .order('created_at', { ascending: false });
    if (res.error) throw res.error;
    return res.data || [];
  };

  kl.blockUser = async function (targetId) {
    var u = await kl.user();
    if (!u) throw new Error('Please log in first.');
    if (!targetId || targetId === u.id) throw new Error('Invalid user.');
    var res = await kl.from('user_blocks').insert({ blocked_id: targetId });
    if (res.error && res.error.code !== '23505') throw res.error;
    return true;
  };

  kl.unblockUser = async function (targetId) {
    var u = await kl.user();
    if (!u) throw new Error('Please log in first.');
    var res = await kl.from('user_blocks').delete().eq('blocker_id', u.id).eq('blocked_id', targetId);
    if (res.error) throw res.error;
    return true;
  };

  kl.submitReport = async function (payload) {
    var u = await kl.user();
    if (!u) throw new Error('Please log in first.');
    var targetType = payload && payload.targetType;
    var targetId = payload && payload.targetId;
    var reason = payload && payload.reason;
    var details = ((payload && payload.details) || '').trim().slice(0, 1000);
    if (!targetType || !targetId || !reason) throw new Error('Please select a reason.');
    var res = await kl.from('reports').insert({
      target_type: targetType,
      target_id: targetId,
      reason: reason,
      details: details
    });
    if (res.error) {
      if (res.error.code === '23505') throw new Error('You already have an open report for this item.');
      throw res.error;
    }
    return true;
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

  var badgeUser = null;
  function setBadge(link, count) {
    var b = link.querySelector('.kl-badge');
    if (!count) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('span');
      b.className = 'kl-badge';
      b.setAttribute('aria-hidden', 'true');
      b.style.cssText = 'position:absolute;top:2px;right:4px;min-width:16px;height:16px;padding:0 4px;border-radius:9px;background:#ff4fa3;color:#fff;font-size:10px;font-weight:800;line-height:16px;text-align:center;pointer-events:none;box-sizing:border-box';
      if (getComputedStyle(link).position === 'static') link.style.position = 'relative';
      link.appendChild(b);
    }
    b.textContent = count > 9 ? '9+' : count;
  }
  kl.refreshBadges = async function () {
    if (!badgeUser) return;
    var q = function (type) { return kl.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', badgeUser.id).eq('read', false).eq('type', type); };
    var r = await Promise.all([q('like'), q('comment'), q('message')]);
    var bell = (r[0].count || 0) + (r[1].count || 0), chats = r[2].count || 0;
    document.querySelectorAll('a[href="notifications.html"] .dot, a[href="notifications.html"] .nav-notice-dot').forEach(function (d) { d.style.display = bell ? '' : 'none'; });
    document.querySelectorAll('.kl-mobile-item[href="messages.html"], .icon-btn[href="messages.html"], .iconbtn[href="messages.html"]').forEach(function (a) { setBadge(a, chats); });
  };
  kl.auth.getSession().then(function (r) {
    var s = r.data.session;
    if (!s) return;
    badgeUser = s.user;
    kl.refreshBadges();
    kl.channel('kl-badges-' + s.user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + s.user.id }, function () { kl.refreshBadges(); })
      .subscribe();
  });

  // Show an Admin Console sidebar link ONLY for verified administrators.
  // Real access control is strictly enforced by Supabase RLS and RPCs.
  function injectAdminLink() {
    if (document.getElementById('kl-admin-nav-link')) return;
    var sidebox = document.querySelector('.kl-sidebox, .sidebar .sidebox');
    if (!sidebox) return;
    var a = document.createElement('a');
    a.id = 'kl-admin-nav-link';
    a.className = 'nav-link';
    a.href = 'admin.html';
    if (/admin\.html$/i.test(location.pathname)) a.classList.add('active');
    a.innerHTML = '<i data-lucide="shield-alert"></i>Admin console';
    var legal = sidebox.querySelector('a[href="legal.html"]');
    if (legal && legal.parentNode) legal.parentNode.insertBefore(a, legal.nextSibling);
    else sidebox.appendChild(a);
    if (window.lucide) window.lucide.createIcons();
  }
  kl.auth.getSession().then(function (r) {
    if (!r.data.session) return;
    kl.isAdmin().then(function (ok) { if (ok) injectAdminLink(); }).catch(function () {});
  });

  window.klSignOut = function () {
    return kl.auth.signOut().then(function () { location.href = 'auth.html'; });
  };
})();
