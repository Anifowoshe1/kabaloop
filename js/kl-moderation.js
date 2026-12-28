(function () {
  if (!window.kl) return;

  var styleId = 'kl-moderation-modal-style';
  if (!document.getElementById(styleId)) {
    var st = document.createElement('style');
    st.id = styleId;
    st.textContent = [
      '.kl-mod-backdrop{position:fixed;inset:0;z-index:1200;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(15,10,28,.58);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}',
      '.kl-mod-backdrop.open{display:flex}',
      '.kl-mod-dialog{width:min(440px,100%);background:var(--surface,#fff);color:var(--text,#21172f);border:1px solid var(--line,rgba(43,25,70,.12));border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.28);padding:20px;font-family:Manrope,sans-serif}',
      '.kl-mod-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}',
      '.kl-mod-head h3{margin:0;font:800 16px "Plus Jakarta Sans",sans-serif;display:flex;align-items:center;gap:8px}',
      '.kl-mod-close{width:34px;height:34px;border-radius:10px;border:1px solid var(--line,rgba(43,25,70,.12));background:var(--surface2,#f5f1fb);color:var(--muted,#766d86);display:grid;place-items:center;cursor:pointer}',
      '.kl-mod-desc{margin:0 0 14px;font-size:12px;line-height:1.55;color:var(--muted,#766d86)}',
      '.kl-mod-field{display:grid;gap:6px;margin-bottom:12px;font-size:11px;font-weight:700;color:var(--muted,#766d86)}',
      '.kl-mod-field select,.kl-mod-field textarea{width:100%;box-sizing:border-box;border:1px solid var(--line,rgba(43,25,70,.14));background:var(--surface2,#f5f1fb);color:var(--text,#21172f);border-radius:11px;padding:10px 12px;font:600 12px Manrope,sans-serif;outline:none}',
      '.kl-mod-field textarea{min-height:84px;resize:vertical}',
      '.kl-mod-field select:focus,.kl-mod-field textarea:focus{border-color:var(--purple,#7c3aed);box-shadow:0 0 0 3px rgba(124,58,237,.16)}',
      '.kl-mod-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}',
      '.kl-mod-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:10px;padding:10px 14px;font:800 11px Manrope,sans-serif;cursor:pointer;border:1px solid var(--line,rgba(43,25,70,.14));background:var(--surface2,#f5f1fb);color:var(--text,#21172f)}',
      '.kl-mod-btn.primary{background:linear-gradient(100deg,var(--purple,#7c3aed),#bd4fe5);color:#fff;border:0}',
      '.kl-mod-btn.danger{background:#dc2626;color:#fff;border:0}',
      '.kl-mod-btn:disabled{opacity:.55;cursor:not-allowed}',
      '.kl-mod-note{font-size:10px;color:var(--muted,#766d86);margin:10px 0 0;line-height:1.5}',
      '.kl-mod-error{font-size:11px;color:#dc2626;font-weight:700;margin:6px 0 0;min-height:16px}',
      '.kl-post-mod-menu{display:inline-flex;align-items:center;gap:4px;margin-left:auto}',
      '.kl-mini-mod-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line,rgba(43,25,70,.11));background:transparent;color:var(--muted,#766d86);border-radius:8px;padding:5px 8px;font:700 10px Manrope,sans-serif;cursor:pointer}',
      '.kl-mini-mod-btn:hover{color:var(--purple,#7c3aed);border-color:rgba(124,58,237,.35);background:rgba(124,58,237,.06)}',
      '.kl-mini-mod-btn.danger:hover{color:#dc2626;border-color:rgba(220,38,38,.35);background:rgba(220,38,38,.06)}',
      '.kl-mini-mod-btn svg{width:13px;height:13px}'
    ].join('');
    document.head.appendChild(st);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ensureModal() {
    var existing = document.getElementById('klReportModal');
    if (existing) return existing;
    var wrap = document.createElement('div');
    wrap.id = 'klReportModal';
    wrap.className = 'kl-mod-backdrop';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'klReportTitle');
    var options = (kl.REPORT_REASONS || []).map(function (r) {
      return '<option value="' + esc(r.value) + '">' + esc(r.label) + '</option>';
    }).join('');
    wrap.innerHTML =
      '<div class="kl-mod-dialog">' +
        '<div class="kl-mod-head">' +
          '<h3 id="klReportTitle"><i data-lucide="flag" style="width:17px;height:17px;color:var(--purple,#7c3aed)"></i> Report content</h3>' +
          '<button type="button" class="kl-mod-close" id="klReportClose" aria-label="Close"><i data-lucide="x" style="width:16px;height:16px"></i></button>' +
        '</div>' +
        '<p class="kl-mod-desc" id="klReportDesc">Your report is private and visible only to authorised KabaLoop administrators.</p>' +
        '<form id="klReportForm">' +
          '<label class="kl-mod-field">Reason<select id="klReportReason" required>' + options + '</select></label>' +
          '<label class="kl-mod-field">Additional details (optional)<textarea id="klReportDetails" maxlength="1000" placeholder="Add context to help moderators review this accurately..."></textarea></label>' +
          '<div class="kl-mod-error" id="klReportErr" role="alert"></div>' +
          '<div class="kl-mod-actions">' +
            '<button type="button" class="kl-mod-btn" id="klReportCancel">Cancel</button>' +
            '<button type="submit" class="kl-mod-btn primary" id="klReportSubmit"><i data-lucide="send" style="width:13px;height:13px"></i> Submit report</button>' +
          '</div>' +
          '<p class="kl-mod-note">Reporting does not automatically suspend an account. A moderator reviews every report.</p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(wrap);
    if (window.lucide) window.lucide.createIcons();

    function close() { wrap.classList.remove('open'); }
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    wrap.querySelector('#klReportClose').addEventListener('click', close);
    wrap.querySelector('#klReportCancel').addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && wrap.classList.contains('open')) close(); });
    return wrap;
  }

  kl.openReportModal = async function (opts) {
    var u = await kl.user();
    if (!u) {
      if (opts && typeof opts.onNeedLogin === 'function') opts.onNeedLogin();
      else location.href = 'auth.html?next=' + encodeURIComponent(location.pathname.split('/').pop() || 'index.html');
      return;
    }
    var modal = ensureModal();
    var titleEl = modal.querySelector('#klReportTitle');
    var descEl = modal.querySelector('#klReportDesc');
    var errEl = modal.querySelector('#klReportErr');
    var detailsEl = modal.querySelector('#klReportDetails');
    var submitBtn = modal.querySelector('#klReportSubmit');
    var form = modal.querySelector('#klReportForm');

    var labelMap = { post: 'post', comment: 'comment', profile: 'profile' };
    var kind = labelMap[opts.targetType] || 'content';
    titleEl.innerHTML = '<i data-lucide="flag" style="width:17px;height:17px;color:var(--purple,#7c3aed)"></i> Report ' + esc(kind);
    descEl.textContent = (opts.label ? 'Reporting: ' + opts.label + '. ' : '') +
      'Your identity is never shown to other users or the reported person.';
    errEl.textContent = '';
    detailsEl.value = '';
    submitBtn.disabled = false;
    modal.classList.add('open');
    if (window.lucide) window.lucide.createIcons();

    form.onsubmit = async function (e) {
      e.preventDefault();
      errEl.textContent = '';
      submitBtn.disabled = true;
      try {
        await kl.submitReport({
          targetType: opts.targetType,
          targetId: opts.targetId,
          reason: modal.querySelector('#klReportReason').value,
          details: detailsEl.value
        });
        modal.classList.remove('open');
        if (typeof opts.onSuccess === 'function') opts.onSuccess();
      } catch (err) {
        errEl.textContent = err.message || 'Could not submit report. Please try again.';
      } finally {
        submitBtn.disabled = false;
      }
    };
  };

  kl.confirmBlock = async function (targetId, displayName, opts) {
    opts = opts || {};
    var u = await kl.user();
    if (!u) {
      if (typeof opts.onNeedLogin === 'function') opts.onNeedLogin();
      else location.href = 'auth.html?next=' + encodeURIComponent(location.pathname.split('/').pop() || 'index.html');
      return false;
    }
    var who = displayName || 'this user';
    if (!confirm('Block ' + who + '? Their posts and comments will be hidden from you, and neither of you can send new messages to each other. You can unblock them later from the Safety Centre.')) {
      return false;
    }
    await kl.blockUser(targetId);
    if (typeof opts.onSuccess === 'function') opts.onSuccess();
    return true;
  };

  // --- Image lightbox with download (V48) ---
  var lbStyle = document.createElement('style');
  lbStyle.id = 'kl-lightbox-style';
  lbStyle.textContent = [
    '.kl-lb{position:fixed;inset:0;z-index:1300;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;background:rgba(8,6,18,.92);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}',
    '.kl-lb.open{display:flex}',
    '.kl-lb img{max-width:min(92vw,960px);max-height:78vh;border-radius:14px;object-fit:contain;box-shadow:0 20px 60px rgba(0,0,0,.55)}',
    '.kl-lb-bar{display:flex;gap:10px;align-items:center}',
    '.kl-lb-btn{display:inline-flex;align-items:center;gap:7px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.12);color:#fff;border-radius:999px;padding:10px 16px;font:800 12px Manrope,sans-serif;cursor:pointer;text-decoration:none}',
    '.kl-lb-btn:hover{background:rgba(255,255,255,.22)}',
    '.kl-lb-btn.primary{background:linear-gradient(100deg,#7c3aed,#bd4fe5);border:0}',
    '.kl-crop-stage{position:relative;width:240px;height:240px;margin:10px auto 14px;border-radius:50%;overflow:hidden;border:4px solid var(--purple,#7c3aed);background:#140e24;cursor:grab;touch-action:none;user-select:none}',
    '.kl-crop-stage:active{cursor:grabbing}',
    '.kl-crop-stage canvas{width:100%;height:100%;display:block}',
    '.kl-crop-range{width:100%;accent-color:var(--purple,#7c3aed)}'
  ].join('');
  document.head.appendChild(lbStyle);

  kl.openImageLightbox = function (url) {
    if (!url) return;
    var safe = /^blob:/.test(url) ? url : (typeof kl.safeUrl === 'function' ? kl.safeUrl(url, true) : url);
    if (!safe) return;
    var lb = document.getElementById('klLightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'klLightbox';
      lb.className = 'kl-lb';
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.innerHTML =
        '<img id="klLbImg" alt="Full size image">' +
        '<div class="kl-lb-bar">' +
          '<button type="button" class="kl-lb-btn primary" id="klLbDownload"><i data-lucide="download" style="width:15px;height:15px"></i> Download</button>' +
          '<button type="button" class="kl-lb-btn" id="klLbClose"><i data-lucide="x" style="width:15px;height:15px"></i> Close</button>' +
        '</div>';
      document.body.appendChild(lb);
      lb.addEventListener('click', function (e) { if (e.target === lb) lb.classList.remove('open'); });
      lb.querySelector('#klLbClose').addEventListener('click', function () { lb.classList.remove('open'); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && lb.classList.contains('open')) lb.classList.remove('open'); });
    }
    var imgEl = lb.querySelector('#klLbImg');
    imgEl.src = safe;
    lb.classList.add('open');
    if (window.lucide) window.lucide.createIcons();

    var dlBtn = lb.querySelector('#klLbDownload');
    dlBtn.onclick = async function () {
      dlBtn.disabled = true;
      try {
        var resp = await fetch(safe);
        var blob = await resp.blob();
        var ext = ((blob.type || 'image/jpeg').split('/')[1] || 'jpg').replace('jpeg', 'jpg');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'kabaloop-photo.' + ext;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      } catch (err) {
        window.open(safe, '_blank', 'noopener,noreferrer');
      } finally {
        dlBtn.disabled = false;
      }
    };
  };

  // --- Circular avatar crop/adjust modal (V48) ---
  kl.openAvatarCropper = function (file, onDone) {
    if (!file || !file.type || !file.type.startsWith('image/')) { alert('Please choose an image file.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var wrap = document.getElementById('klCropModal');
        if (wrap) wrap.remove();
        wrap = document.createElement('div');
        wrap.id = 'klCropModal';
        wrap.className = 'kl-mod-backdrop open';
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-modal', 'true');
        wrap.innerHTML =
          '<div class="kl-mod-dialog">' +
            '<div class="kl-mod-head">' +
              '<h3><i data-lucide="crop" style="width:17px;height:17px;color:var(--purple,#7c3aed)"></i> Adjust profile photo</h3>' +
              '<button type="button" class="kl-mod-close" id="klCropClose" aria-label="Close"><i data-lucide="x" style="width:16px;height:16px"></i></button>' +
            '</div>' +
            '<p class="kl-mod-desc" style="margin-bottom:6px">Drag the photo to center it, and use the slider to zoom.</p>' +
            '<div class="kl-crop-stage" id="klCropStage"><canvas id="klCropCanvas" width="480" height="480"></canvas></div>' +
            '<label class="kl-mod-field">Zoom<input type="range" id="klCropZoom" class="kl-crop-range" min="1" max="2.5" step="0.02" value="1"></label>' +
            '<div class="kl-mod-actions">' +
              '<button type="button" class="kl-mod-btn" id="klCropCancel">Cancel</button>' +
              '<button type="button" class="kl-mod-btn primary" id="klCropSave"><i data-lucide="check" style="width:14px;height:14px"></i> Save photo</button>' +
            '</div>' +
          '</div>';
        document.body.appendChild(wrap);
        if (window.lucide) window.lucide.createIcons();

        var canvas = wrap.querySelector('#klCropCanvas');
        var ctx = canvas.getContext('2d');
        var zoomEl = wrap.querySelector('#klCropZoom');
        var stage = wrap.querySelector('#klCropStage');
        var state = { zoom: 1, ox: 0, oy: 0, dragging: false, lx: 0, ly: 0 };

        function draw() {
          var s = canvas.width;
          ctx.clearRect(0, 0, s, s);
          var base = Math.max(s / img.width, s / img.height);
          var scale = base * state.zoom;
          var dw = img.width * scale, dh = img.height * scale;
          var maxX = Math.max(0, (dw - s) / 2);
          var maxY = Math.max(0, (dh - s) / 2);
          state.ox = Math.max(-maxX, Math.min(maxX, state.ox));
          state.oy = Math.max(-maxY, Math.min(maxY, state.oy));
          ctx.drawImage(img, (s - dw) / 2 + state.ox, (s - dh) / 2 + state.oy, dw, dh);
        }
        draw();

        zoomEl.addEventListener('input', function () { state.zoom = parseFloat(zoomEl.value) || 1; draw(); });
        stage.addEventListener('pointerdown', function (e) { state.dragging = true; state.lx = e.clientX; state.ly = e.clientY; stage.setPointerCapture(e.pointerId); });
        stage.addEventListener('pointermove', function (e) {
          if (!state.dragging) return;
          state.ox += (e.clientX - state.lx) * 2;
          state.oy += (e.clientY - state.ly) * 2;
          state.lx = e.clientX; state.ly = e.clientY;
          draw();
        });
        stage.addEventListener('pointerup', function () { state.dragging = false; });
        stage.addEventListener('pointercancel', function () { state.dragging = false; });

        function close() { wrap.remove(); }
        wrap.querySelector('#klCropClose').addEventListener('click', close);
        wrap.querySelector('#klCropCancel').addEventListener('click', close);
        wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });

        wrap.querySelector('#klCropSave').addEventListener('click', function () {
          var saveBtn = wrap.querySelector('#klCropSave');
          saveBtn.disabled = true;
          canvas.toBlob(function (blob) {
            close();
            if (typeof onDone === 'function') onDone(blob, canvas.toDataURL('image/jpeg', 0.9));
          }, 'image/jpeg', 0.9);
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
})();