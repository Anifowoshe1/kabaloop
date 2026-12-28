/* KabaLoop v57: lighter media. Load this after js/kl-supabase.js. */
(function () {
  var kl = window.kl;
  if (!kl) return;
  var YEAR = '31536000';
  var esc = function (s) { return String(s || '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------- Resize new images before upload ---------- */
  var LIMITS = { avatars: 400, covers: 1280, 'post-images': 1280, market: 1080, 'chat-media': 1600 };

  async function isAnimated(file) {
    if (file.type === 'image/gif') return true;
    if (file.type !== 'image/webp' && file.type !== 'image/png') return false;
    var head = await file.slice(0, 4096).text();
    return head.indexOf('ANIM') > -1 || head.indexOf('acTL') > -1;
  }
  function toBlob(canvas, type) { return new Promise(function (r) { canvas.toBlob(r, type, 0.82); }); }

  // Returns a smaller copy, or the original file if it cannot (or need not) be shrunk.
  kl.shrinkImage = async function (file, bucket) {
    var url;
    try {
      if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type) || await isAnimated(file)) return file;
      url = URL.createObjectURL(file);
      var img = new Image();
      img.src = url;
      await img.decode();
      var max = LIMITS[bucket] || 1280;
      var k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      var out = await toBlob(c, 'image/webp');
      if (!out || out.type !== 'image/webp') { // older iPhones cannot write WebP
        if (file.type === 'image/png') out = await toBlob(c, 'image/png');
        else { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); out = await toBlob(c, 'image/jpeg'); }
      }
      return out && out.size < file.size ? out : file;
    } catch (e) {
      return file;
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  };

  /* ---------- Videos and voice notes download only after a tap ---------- */
  kl.mediaButtonHTML = function (kind, url, style, isPrivate) {
    var label = kind === 'audio' ? 'Play voice note' : 'Play video';
    return '<button type="button" class="kl-play kl-play-' + kind + '" data-kl-play="' + kind + '" data-src="' + esc(url) + '"' +
      (isPrivate ? ' data-private="1"' : '') + (style ? ' style="' + esc(style) + '"' : '') + ' aria-label="' + label + '">' +
      '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>' +
      '<span>' + label + '</span></button>';
  };
  kl.mediaButton = function (kind, url) {
    var t = document.createElement('template');
    t.innerHTML = kl.mediaButtonHTML(kind, url);
    return t.content.firstChild;
  };
  document.addEventListener('click', async function (e) {
    var btn = e.target.closest && e.target.closest('[data-kl-play]');
    if (!btn || btn.disabled) return;
    e.preventDefault();
    var kind = btn.dataset.klPlay, src = btn.dataset.src;
    btn.disabled = true;
    try {
      if (btn.dataset.private) src = await kl.privateUrl(src);
      var el = document.createElement(kind);
      el.controls = true; el.playsInline = true; el.src = src;
      el.className = kind === 'audio' ? 'bubble-media-audio' : (btn.closest('.bubble') ? 'bubble-media-vid' : 'post-media');
      if (kind === 'video') el.style.cssText = 'width:100%;max-height:460px;background:#000;border-radius:14px';
      btn.replaceWith(el);
      var p = el.play(); if (p) p.catch(function () {});
    } catch (err) {
      btn.disabled = false;
      btn.querySelector('span').textContent = 'Could not load. Tap to retry';
    }
  });

  /* ---------- Private chat files: fetched as the signed-in user, kept on the device ---------- */
  var memory = new Map(); // path -> Promise of a local blob: URL
  function parts(ref, bucket) {
    if (bucket) return { bucket: bucket, path: ref };
    var m = String(ref).split('?')[0].match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/(chat-media)\/(.+)$/);
    return m ? { bucket: m[1], path: decodeURIComponent(m[2]) } : null;
  }
  async function deviceCache() {
    var u = await kl.user();
    if (!u) throw new Error('Please log in first.');
    try { return window.caches ? await caches.open('kl-private-' + u.id) : null; } catch (e) { return null; }
  }
  function cacheKey(p) { return location.origin + '/__kl-private/' + p.bucket + '/' + encodeURIComponent(p.path); }

  kl.privateUrl = function (ref, bucket) {
    var p = parts(ref, bucket);
    if (!p) return Promise.resolve(ref); // not one of our private files
    var id = p.bucket + '/' + p.path;
    if (!memory.has(id)) {
      memory.set(id, (async function () {
        var cache = await deviceCache();
        var hit = cache && await cache.match(cacheKey(p));
        var blob;
        if (hit) blob = await hit.blob();
        else {
          var res = await kl.storage.from(p.bucket).download(p.path);
          if (res.error) throw res.error;
          blob = res.data;
          if (cache) cache.put(cacheKey(p), new Response(blob, { headers: { 'Content-Type': blob.type } })).catch(function () {});
        }
        return URL.createObjectURL(blob);
      })().catch(function (err) { memory.delete(id); throw err; }));
    }
    return memory.get(id);
  };
  // The sender already has the file, so do not download it again.
  kl.rememberPrivate = async function (bucket, path, blob) {
    try {
      memory.set(bucket + '/' + path, Promise.resolve(URL.createObjectURL(blob)));
      var cache = await deviceCache();
      if (cache) await cache.put(cacheKey({ bucket: bucket, path: path }), new Response(blob, { headers: { 'Content-Type': blob.type } }));
    } catch (e) {}
  };
  kl.clearPrivateCache = async function () {
    memory.clear();
    try {
      var keys = await caches.keys();
      await Promise.all(keys.filter(function (k) { return k.indexOf('kl-private-') === 0; }).map(function (k) { return caches.delete(k); }));
    } catch (e) {}
  };
  kl.auth.onAuthStateChange(function (event) { if (event === 'SIGNED_OUT') kl.clearPrivateCache(); });
  var signOut = window.klSignOut;
  if (signOut) window.klSignOut = function () { return kl.clearPrivateCache().then(signOut); };

  // Chat photos: fetch only when they are about to appear on screen.
  async function show(img) {
    try { img.src = await kl.privateUrl(img.dataset.klPrivate); }
    catch (e) { img.alt = 'Attachment unavailable'; }
  }
  kl.loadPrivateImages = function (root, onLoad) {
    var seen = window.IntersectionObserver && new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { seen.unobserve(en.target); show(en.target); } });
    }, { rootMargin: '200px' });
    root.querySelectorAll('img[data-kl-private]').forEach(function (img) {
      if (onLoad) img.addEventListener('load', onLoad, { once: true });
      if (seen) seen.observe(img); else show(img);
    });
  };
  kl.downloadPrivate = async function (ref, name) {
    var a = document.createElement('a');
    a.href = await kl.privateUrl(ref);
    a.download = name || 'kabaloop-file';
    document.body.appendChild(a); a.click(); a.remove();
  };

  kl.CACHE_SECONDS = YEAR;
  document.head.insertAdjacentHTML('beforeend', '<style>' +
    '.kl-play{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;min-height:180px;margin-top:8px;border:0;border-radius:14px;background:#151022;color:#fff;font:inherit;font-size:13px;font-weight:700;cursor:pointer}' +
    '.kl-play-audio{min-height:44px;min-width:200px;background:rgba(124,58,237,.16);color:inherit;border-radius:22px}' +
    '.bubble .kl-play-video{min-width:220px;min-height:150px}' +
    'img[data-kl-private]:not([src]){min-width:200px;min-height:150px;background:rgba(128,128,128,.18)}' +
    '</style>');
})();
