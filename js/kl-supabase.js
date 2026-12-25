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
    kl.isVideoUrl = function (url) {
    if (!url || typeof url !== 'string') return false;
    var clean = url.split('?')[0].split('#')[0].toLowerCase();
    return /\.(mp4|webm|mov|m4v)$/.test(clean);
  };
  kl.uploadMedia = async function (bucket, file) {
    var u = await kl.user();
    if (!u) throw new Error('Please log in first.');
    if (!file) throw new Error('No file selected.');
    var type = (file.type || '').toLowerCase();
    var extMap = {
      'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
      'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov'
    };
    var ext = extMap[type];
    if (!ext) {
      var nameExt = (file.name || '').split('.').pop().toLowerCase();
      if (['jpg','jpeg','png','webp','gif','mp4','webm','mov'].indexOf(nameExt) !== -1) ext = nameExt.replace('jpeg','jpg');
      else throw new Error('Unsupported file type. Use JPG, PNG, WebP, GIF, MP4, WebM, or MOV.');
    }
    var path = u.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    var up = await kl.storage.from(bucket).upload(path, file, { contentType: type || (ext === 'mp4' ? 'video/mp4' : undefined), upsert: false });
    if (up.error) throw up.error;
    return kl.storage.from(bucket).getPublicUrl(path).data.publicUrl;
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
    var signedIn = !!session;
    document.documentElement.classList.toggle('kl-signed-in', signedIn);
    if (document.body) document.body.classList.toggle('kl-signed-in', signedIn);

    // 1. Top-bar "Join KabaLoop" button: hide completely when signed in
    document.querySelectorAll('[data-kl-join="1"], .topbar a[href="auth.html"], header a[href="auth.html"]').forEach(function (a) {
      if (signedIn) a.style.setProperty('display', 'none', 'important');
      else a.style.removeProperty('display');
    });

    // 2. Hero "Create account" button: swap cleanly to "My profile" when signed in
    document.querySelectorAll('[data-kl-hero-cta="1"], .hero a[href="auth.html"]').forEach(function (a) {
      a.setAttribute('data-kl-hero-cta', '1');
      if (signedIn) {
        a.href = 'profile.html';
        a.textContent = 'My profile';
      } else {
        a.href = 'auth.html';
        a.textContent = 'Create account';
      }
    });

    // 3. Any other stray "Join KabaLoop" / "Create account" links outside auth/back/hero
    document.querySelectorAll('a[href="auth.html"]').forEach(function (a) {
      if (a.closest('.back') || a.closest('.hero') || a.closest('.topbar') || a.closest('header')) return;
      if (/join\s+kabaloop|create\s+account/i.test(a.textContent || '')) {
        if (signedIn) a.style.setProperty('display', 'none', 'important');
        else a.style.removeProperty('display');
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
    kl.isAdmin().then(function (ok) { if (ok) { injectAdminLink(); injectDrawerAdminLink(); } }).catch(function () {});
  });


  /* === KabaLoop V51: Mobile Top Bar Cleanup, Slide-Out Drawer & Hide Join When Signed In === */
  function applyJoinVisibility(session) { applySession(session); }
  function hideJoinIfSignedIn() {
    kl.auth.getSession().then(function (r) {
      applyJoinVisibility(r && r.data ? r.data.session : null);
    }).catch(function () {});
    if (kl.auth && kl.auth.onAuthStateChange) {
      kl.auth.onAuthStateChange(function (_evt, session) { applyJoinVisibility(session); });
    }
  }

  function setupMobileDrawer() {
    if (document.getElementById('kl-mobile-menu-btn')) return;
    var topbar = document.querySelector('.topbar, header .bar, header');
    if (!topbar) return;

    var style = document.createElement('style');
    style.id = 'kl-mobile-drawer-style';
    style.textContent = [
      '.topbar a[href="messages.html"],.topbar a[href="settings.html"],header a[href="messages.html"],header a[href="settings.html"]{display:none!important}',
      '#kl-mobile-menu-btn{display:none;align-items:center;justify-content:center;width:38px;height:38px;border-radius:11px;border:1px solid var(--line,rgba(30,20,50,.14));background:var(--surface,#fff);color:var(--text,#18181b);cursor:pointer;flex:none;padding:0}',
      '#kl-mobile-menu-btn svg{width:20px;height:20px}',
      '#kl-mobile-top-logo{display:none;width:34px;height:34px;border-radius:10px;overflow:hidden;flex:none;text-decoration:none}',
      '#kl-mobile-top-logo img{width:100%;height:100%;object-fit:cover;display:block}',
      '#kl-drawer-backdrop{position:fixed;inset:0;z-index:1200;background:rgba(10,8,20,.52);backdrop-filter:blur(3px);opacity:0;pointer-events:none;transition:opacity .2s ease}',
      '#kl-drawer-backdrop.open{opacity:1;pointer-events:auto}',
      '#kl-mobile-drawer{position:fixed;top:0;left:0;bottom:0;z-index:1201;width:min(82vw,300px);background:var(--surface,#fff);color:var(--text,#18181b);border-right:1px solid var(--line,rgba(30,20,50,.12));transform:translateX(-104%);transition:transform .24s cubic-bezier(.2,.8,.2,1);display:flex;flex-direction:column;box-shadow:0 18px 48px rgba(0,0,0,.22)}',
      '#kl-mobile-drawer.open{transform:translateX(0)}',
      '#kl-mobile-drawer .kl-dw-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--line,rgba(30,20,50,.1));flex:none}',
      '#kl-mobile-drawer .kl-dw-brand{display:flex;align-items:center;gap:9px;font-weight:900;font-size:17px;letter-spacing:.2px;text-decoration:none;color:inherit}',
      '#kl-mobile-drawer .kl-dw-brand img{width:30px;height:30px;border-radius:8px;display:block}',
      '#kl-mobile-drawer .kl-dw-close{width:34px;height:34px;border-radius:10px;border:1px solid var(--line,rgba(30,20,50,.14));background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer}',
      '#kl-mobile-drawer .kl-dw-close svg{width:18px;height:18px}',
      '#kl-mobile-drawer .kl-dw-scroll{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 10px 28px;flex:1}',
      '#kl-mobile-drawer .kl-dw-label{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#6b7280);padding:12px 10px 6px}',
      '#kl-mobile-drawer a.kl-dw-link,#kl-mobile-drawer button.kl-dw-link{width:100%;box-sizing:border-box;display:flex;align-items:center;gap:11px;padding:10px 12px;border-radius:11px;text-decoration:none;color:inherit;background:transparent;border:0;font:inherit;font-size:14.5px;font-weight:600;margin-bottom:2px;cursor:pointer;text-align:left}',
      '#kl-mobile-drawer a.kl-dw-link svg,#kl-mobile-drawer button.kl-dw-link svg{width:18px;height:18px;opacity:.85;flex:none}',
      '#kl-mobile-drawer a.kl-dw-link.active{background:rgba(124,58,237,.12);color:var(--purple,#7c3aed);font-weight:750}',
      '#kl-mobile-drawer a.kl-dw-link:active,#kl-mobile-drawer button.kl-dw-link:active{background:rgba(124,58,237,.16)}',
      'body[data-theme="dark"] #kl-mobile-menu-btn,body[data-theme="dark"] #kl-mobile-drawer{background:#121120;color:#f5f3ff;border-color:rgba(255,255,255,.11)}',
      '@media(max-width:760px){',
      '  #kl-mobile-menu-btn{display:inline-flex!important}',
      '  #kl-mobile-top-logo{display:inline-flex!important}',
      '  .topbar .brand,header .brand{display:none!important}',
      '  .topbar .top-actions,header .top-actions,header .actions{display:flex!important;align-items:center!important;gap:8px!important;margin-left:auto!important}',
      '  .topbar .top-actions a[href="messages.html"],header a[href="messages.html"].icon-btn,header .top-actions a[href="messages.html"]{display:none!important}',
      '  .topbar .top-actions a[href="settings.html"],header a[href="settings.html"].icon-btn,header .top-actions a[href="settings.html"]{display:none!important}',
      '  .topbar .top-actions #themeToggle,header #themeToggle,.topbar .top-actions .theme-toggle,header .theme-toggle,.topbar .top-actions [aria-label*="theme" i],header [aria-label*="theme" i],.topbar .top-actions [aria-label*="mode" i],header [aria-label*="mode" i]{display:none!important}',
      '  .topbar .top-actions a[href="auth.html"],header .top-actions a[href="auth.html"]{display:none!important}',
      '  .topbar .top-actions a[href="notifications.html"],header .top-actions a[href="notifications.html"]{order:1!important}',
      '  #kl-mobile-top-logo{order:2!important}',
      '  .topbar,header .bar{display:flex!important;align-items:center!important;justify-content:space-between!important}',
      '}',
      'html.kl-signed-in [data-kl-join="1"],body.kl-signed-in [data-kl-join="1"],html.kl-signed-in .topbar a[href="auth.html"],html.kl-signed-in header a[href="auth.html"]{display:none!important}',
      '@media(max-width:760px){.topbar a.primary-btn[href="auth.html"],header a.primary-btn[href="auth.html"]{display:none!important}.hero-actions{display:flex!important;flex-wrap:nowrap!important;gap:10px!important;align-items:center!important}.hero-actions a,.hero-actions button{white-space:nowrap!important;display:inline-flex!important;align-items:center!important;gap:6px!important}}',
      '@media(min-width:761px){#kl-mobile-menu-btn,#kl-mobile-top-logo,#kl-drawer-backdrop,#kl-mobile-drawer{display:none!important}}'
    ].join('\n');
    document.head.appendChild(style);

    var btn = document.createElement('button');
    btn.id = 'kl-mobile-menu-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open menu');
    btn.innerHTML = '<i data-lucide="menu"></i>';

    // Put menu button on the far left of the topbar
    topbar.insertBefore(btn, topbar.firstChild);

    // Put KabaLoop Loop K logo on the far right of .top-actions (right after Notifications bell)
    var actions = topbar.querySelector('.top-actions, .actions');
    var topLogo = document.createElement('a');
    topLogo.id = 'kl-mobile-top-logo';
    topLogo.href = 'index.html';
    topLogo.setAttribute('aria-label', 'KabaLoop Home');
    topLogo.innerHTML = '<img src="assets/kabaloop-logo.png" alt="KabaLoop">';
    if (actions) actions.appendChild(topLogo);
    else topbar.appendChild(topLogo);

    var backdrop = document.createElement('div');
    backdrop.id = 'kl-drawer-backdrop';

    var drawer = document.createElement('nav');
    drawer.id = 'kl-mobile-drawer';
    drawer.setAttribute('aria-label', 'Mobile menu');

    var cur = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    var sections = [
      { label: 'Your space', items: [
        ['index.html', 'house', 'Home feed'],
        ['explore.html', 'compass', 'Explore'],
        ['communities.html', 'users', 'Communities'],
        ['people.html', 'user-search', 'People'],
        ['polls.html', 'bar-chart-3', 'Campus polls'],
        ['confessions.html', 'message-square-text', 'Cruise & confessions'],
        ['events.html', 'calendar-days', 'Campus events'],
        ['marketplace.html', 'store', 'Campus market'],
        ['questions.html', 'help-circle', 'Campus Q&A'],
        ['study-hub.html', 'graduation-cap', 'Study hub'],
        ['opportunities.html', 'briefcase', 'Opportunities'],
        ['lost-found.html', 'search', 'Lost & found']
      ]},
      { label: 'Your account', items: [
        ['profile.html', 'user-round', 'My profile'],
        ['messages.html', 'mail', 'Messages'],
        ['notifications.html', 'bell', 'Notifications'],
        ['saved.html', 'bookmark', 'Saved posts'],
        ['verification.html', 'badge-check', 'Verification'],
        ['settings.html', 'settings', 'Settings']
      ]},
      { label: 'More', items: [
        ['safety.html', 'shield', 'Safety centre'],
        ['legal.html', 'file-text', 'Guidelines & legal'],
        ['help-desk.html', 'life-buoy', 'Help desk']
      ]}
    ];

    var html = '<div class="kl-dw-head">' +
      '<a class="kl-dw-brand" href="index.html"><img src="assets/kabaloop-logo.png" alt="KabaLoop"><span>KABALOOP</span></a>' +
      '<button type="button" class="kl-dw-close" aria-label="Close menu"><i data-lucide="x"></i></button>' +
      '</div><div class="kl-dw-scroll" id="kl-dw-scroll">';
    sections.forEach(function (sec) {
      html += '<div class="kl-dw-label">' + sec.label + '</div>';
      sec.items.forEach(function (it) {
        var active = (cur === it[0].toLowerCase()) ? ' active' : '';
        html += '<a class="kl-dw-link' + active + '" href="' + it[0] + '"><i data-lucide="' + it[1] + '"></i><span>' + it[2] + '</span></a>';
      });
    });
    html += '<button type="button" class="kl-dw-link" id="kl-dw-theme-btn"><i data-lucide="moon"></i><span>Switch Light / Dark mode</span></button>';
    html += '</div>';
    drawer.innerHTML = html;

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    function openDrawer() {
      backdrop.classList.add('open');
      drawer.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
    function closeDrawer() {
      backdrop.classList.remove('open');
      drawer.classList.remove('open');
      document.body.style.overflow = '';
    }
    btn.addEventListener('click', openDrawer);
    backdrop.addEventListener('click', closeDrawer);
    drawer.querySelector('.kl-dw-close').addEventListener('click', closeDrawer);
    var tBtn = drawer.querySelector('#kl-dw-theme-btn');
    if (tBtn) {
      tBtn.addEventListener('click', function () {
        var realToggle = document.getElementById('themeToggle');
        if (realToggle) { realToggle.click(); }
        else {
          var next = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
          document.body.dataset.theme = next;
          try { localStorage.setItem('kabaloop-theme', next); } catch (e) {}
        }
      });
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });
    if (window.lucide) window.lucide.createIcons();
  }

  function injectDrawerAdminLink() {
    var scroll = document.getElementById('kl-dw-scroll');
    if (!scroll || document.getElementById('kl-dw-admin-link')) return;
    var a = document.createElement('a');
    a.id = 'kl-dw-admin-link';
    a.className = 'kl-dw-link' + (/admin\.html$/i.test(location.pathname) ? ' active' : '');
    a.href = 'admin.html';
    a.innerHTML = '<i data-lucide="shield-alert"></i><span>Admin console</span>';
    scroll.appendChild(a);
    if (window.lucide) window.lucide.createIcons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setupMobileDrawer(); hideJoinIfSignedIn(); });
  } else {
    setupMobileDrawer();
    hideJoinIfSignedIn();
  }


  /* === KabaLoop V55: Live Browser Pop-up Notifications === */
  kl.enablePushAlerts = async function () {
    if (!('Notification' in window)) {
      alert('Pop-up notifications are not supported in this browser.');
      return false;
    }
    var perm = await Notification.requestPermission();
    return perm === 'granted';
  };
  function startLiveNotificationPopups() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    kl.user().then(function (u) {
      if (!u) return;
      kl.channel('kl-popup-' + u.id).on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + u.id
      }, function (payload) {
        var n = payload.new || {};
        if (!document.hidden && /messages\.html/i.test(location.pathname) && n.type === 'message') return;
        var title = 'KabaLoop';
        var body = n.body || 'You have a new notification on KabaLoop.';
        if (n.type === 'message') title = 'New message on KabaLoop';
        else if (n.type === 'comment') title = 'New comment on your post';
        else if (n.type === 'like') title = 'Someone liked your post';
        else if (n.type === 'follow') title = 'New follower on KabaLoop';
        else if (n.type === 'verification') title = 'KabaLoop verification update';
        try {
          var popup = new Notification(title, { body: body, icon: 'assets/kabaloop-logo.png' });
          popup.onclick = function () {
            window.focus();
            if (n.type === 'message') location.href = 'messages.html';
            else location.href = 'notifications.html';
          };
        } catch (e) {}
      }).subscribe();
    }).catch(function () {});
  }
  function wireDrawerNotifBtn() {
    var scroll = document.getElementById('kl-dw-scroll');
    if (!scroll || document.getElementById('kl-dw-alerts-btn')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'kl-dw-alerts-btn';
    b.className = 'kl-dw-link';
    var on = ('Notification' in window) && Notification.permission === 'granted';
    b.innerHTML = '<i data-lucide="bell-ring"></i><span>' + (on ? 'Pop-up alerts: ON' : 'Enable pop-up alerts') + '</span>';
    b.addEventListener('click', function () {
      kl.enablePushAlerts().then(function (ok) {
        b.querySelector('span').textContent = ok ? 'Pop-up alerts: ON' : 'Enable pop-up alerts';
        if (ok) startLiveNotificationPopups();
      });
    });
    scroll.appendChild(b);
    if (window.lucide) window.lucide.createIcons();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { wireDrawerNotifBtn(); startLiveNotificationPopups(); });
  } else {
    wireDrawerNotifBtn();
    startLiveNotificationPopups();
  }

  
  /* === KabaLoop V56: Global Avatar Circle Lock, Live Pop-Up Banners & User Sticker Creator === */
  (function injectV56GlobalPolish() {
    if (document.getElementById('kl-v56-global-css')) return;
    var st = document.createElement('style');
    st.id = 'kl-v56-global-css';
    st.textContent = [
      '.avatar,.conversation .avatar,.chat-head .avatar,.kl-avatar{width:46px!important;height:46px!important;min-width:46px!important;min-height:46px!important;max-width:46px!important;max-height:46px!important;aspect-ratio:1/1!important;border-radius:50%!important;overflow:hidden!important;flex:none!important;display:grid!important;place-items:center!important}',
      '.chat-head .avatar{width:40px!important;height:40px!important;min-width:40px!important;min-height:40px!important;max-width:40px!important;max-height:40px!important}',
      '.avatar img,.conversation .avatar img,.chat-head .avatar img,.profile-avatar img{width:100%!important;height:100%!important;object-fit:cover!important;object-position:center top!important;border-radius:50%!important;display:block!important}',
      '#kl-live-toast-stack{position:fixed;top:14px;left:50%;transform:translateX(-50%);width:min(94vw,420px);z-index:99999;display:flex;flex-direction:column;gap:8px;pointer-events:none}',
      '.kl-live-toast-card{pointer-events:auto;display:flex;align-items:center;gap:11px;background:#1f2c34;color:#e9edef;border:1px solid rgba(255,255,255,.12);border-left:4px solid #00a884;border-radius:14px;padding:11px 14px;box-shadow:0 14px 32px rgba(0,0,0,.42);cursor:pointer;animation:klToastDrop .24s ease-out}',
      '.kl-live-toast-card .kl-t-av{width:40px;height:40px;min-width:40px;border-radius:50%;background:#00a884;color:#fff;font-weight:800;font-size:14px;display:grid;place-items:center;overflow:hidden}',
      '.kl-live-toast-card .kl-t-av img{width:100%;height:100%;object-fit:cover}',
      '.kl-live-toast-card .kl-t-body{flex:1;min-width:0}',
      '.kl-live-toast-card .kl-t-title{font-size:13px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.kl-live-toast-card .kl-t-msg{font-size:12px;color:#aebac1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}',
      '@keyframes klToastDrop{from{opacity:0;transform:translateY(-14px)}to{opacity:1;transform:translateY(0)}}'
    ].join('\n');
    document.head.appendChild(st);
  })();

  kl.createUserSticker = async function (file) {
    var u = await kl.user();
    if (!u) throw new Error('Please log in first.');
    if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('Choose an image file.');
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var objUrl = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(objUrl);
        var size = 512;
        var canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        var ctx = canvas.getContext('2d');
        var side = Math.min(img.width, img.height);
        var sx = (img.width - side) / 2;
        var sy = (img.height - side) / 2;
        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(0, 0, size, size, 64);
        else ctx.rect(0, 0, size, size);
        ctx.clip();
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        ctx.restore();
        canvas.toBlob(async function (blob) {
          if (!blob) return reject(new Error('Could not process sticker.'));
          var path = u.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + '.webp';
          var up = await kl.storage.from('user-stickers').upload(path, blob, { contentType: 'image/webp', upsert: false });
          if (up.error) return reject(up.error);
          resolve(kl.storage.from('user-stickers').getPublicUrl(path).data.publicUrl);
        }, 'image/webp', 0.9);
      };
      img.onerror = function () { URL.revokeObjectURL(objUrl); reject(new Error('Could not read image.')); };
      img.src = objUrl;
    });
  };

  function playV56Chime() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.07, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch (_) {}
  }

  function showInAppBanner(title, text, avatarUrl, href) {
    var stack = document.getElementById('kl-live-toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'kl-live-toast-stack';
      document.body.appendChild(stack);
    }
    var card = document.createElement('div');
    card.className = 'kl-live-toast-card';
    var av = avatarUrl
      ? '<img src="' + avatarUrl.replace(/"/g, '&quot;') + '" alt="">'
      : (title || 'K').charAt(0).toUpperCase();
    card.innerHTML = '<div class="kl-t-av">' + av + '</div><div class="kl-t-body"><div class="kl-t-title"></div><div class="kl-t-msg"></div></div>';
    card.querySelector('.kl-t-title').textContent = title || 'KabaLoop';
    card.querySelector('.kl-t-msg').textContent = text || 'New activity';
    card.onclick = function () { location.href = href || 'notifications.html'; };
    stack.appendChild(card);
    setTimeout(function () { if (card.parentNode) card.remove(); }, 5000);
  }

  // Upgrade startLiveNotificationPopups so it ALWAYS shows an in-app WhatsApp-style pop-up banner
  // AND triggers native OS Notification when granted
  kl.auth.getSession().then(function (r) {
    var s = r && r.data && r.data.session;
    if (!s || !s.user) return;
    var uid = s.user.id;
    kl.channel('kl-v56-live-popups-' + uid)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + uid }, async function (payload) {
        var n = payload.new || {};
        // Skip if currently looking at this exact conversation in messages.html
        if (!document.hidden && /messages\.html/i.test(location.pathname) && n.type === 'message' && window.__KL_ACTIVE_CHAT_ID__ === n.conversation_id) {
          return;
        }
        var actor = null;
        if (n.actor_id) {
          var pr = await kl.from('profiles').select('display_name,first_name,last_name,avatar_url').eq('id', n.actor_id).maybeSingle();
          actor = pr && pr.data;
        }
        var actorName = actor ? kl.displayName(actor) : 'KabaLoop';
        var title = actorName;
        var body = n.detail || 'New notification on KabaLoop';
        var href = 'notifications.html';
        if (n.type === 'message') {
          title = actorName;
          body = n.detail || 'Sent you a message';
          href = n.conversation_id ? ('messages.html?chat=' + encodeURIComponent(n.conversation_id)) : 'messages.html';
        } else if (n.type === 'comment') {
          title = actorName + ' commented';
          href = 'index.html';
        } else if (n.type === 'like') {
          title = actorName + ' liked your post';
          href = 'index.html';
        } else if (n.type === 'follow') {
          title = actorName + ' followed you';
          href = n.actor_id ? ('profile.html?id=' + encodeURIComponent(n.actor_id)) : 'people.html';
        }
        playV56Chime();
        showInAppBanner(title, body, actor && actor.avatar_url, href);
        if (('Notification' in window) && Notification.permission === 'granted') {
          try {
            var sys = new Notification(title, { body: body, icon: (actor && actor.avatar_url) || 'assets/kabaloop-logo.png' });
            sys.onclick = function () { window.focus(); location.href = href; };
          } catch (_) {}
        }
      })
      .subscribe();
  }).catch(function () {});

  window.klSignOut = function () {
    return kl.auth.signOut().then(function () { location.href = 'auth.html'; });
  };
})();
