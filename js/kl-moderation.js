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
})();
