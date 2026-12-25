(function () {
  var PREFIX = 'gimerra:';
  var LEGACY_PREFIX = 'gimme:';
  var RELOAD_FLAG = 'gimerra:assetReloadAttempted';
  var DRAFT_KEY = 'gimerra:draftData';
  var LEGACY_DRAFT_KEY = 'gimme:draftData';
  var RECOVERY_KEY = 'gimerra:recoveryBackup';
  var LEGACY_RECOVERY_KEY = 'gimme:recoveryBackup';
  var THEME_KEY = 'gimerra:theme';
  var LEGACY_THEME_KEY = 'gimme:theme';
  var BOOT_TIMEOUT_MS = 8000;

  var mounted = false;
  var fallbackShown = false;
  var canSafeReloadFn = function () {
    return true;
  };

  function safeGet(storageGetter, key) {
    try {
      var s = storageGetter();
      return s ? s.getItem(key) : null;
    } catch (_err) {
      return null;
    }
  }

  function safeSet(storageGetter, key, value) {
    try {
      var s = storageGetter();
      if (!s) return false;
      s.setItem(key, value);
      return true;
    } catch (_err) {
      return false;
    }
  }

  function getLocal() {
    try {
      return window.localStorage;
    } catch (_err) {
      return null;
    }
  }

  function getSession() {
    try {
      return window.sessionStorage;
    } catch (_err) {
      return null;
    }
  }

  // Hydrate validated theme before React mounts (CSP-safe external script).
  var savedTheme = safeGet(getLocal, THEME_KEY) || safeGet(getLocal, LEGACY_THEME_KEY);
  if (savedTheme === 'dark') {
    document.documentElement.classList.add('dark');
  } else if (savedTheme === 'light') {
    document.documentElement.classList.remove('dark');
  }

  function isAssetFailure(target, message) {
    if (target && target !== window && target.tagName) {
      var tag = String(target.tagName).toUpperCase();
      var url = tag === 'SCRIPT' ? target.src : tag === 'LINK' ? target.href : '';
      if ((tag === 'SCRIPT' || tag === 'LINK') && url) {
        if (/\/assets\//i.test(url) || /\.(js|mjs|css)(\?|#|$)/i.test(url)) {
          return true;
        }
      }
    }
    if (message && /failed to fetch dynamically imported module|importing a module script failed|loading chunk|unable to preload css/i.test(message)) {
      return true;
    }
    return false;
  }

  function tryReloadOnce() {
    if (safeGet(getSession, RELOAD_FLAG) === '1') {
      return false;
    }
    var safe = true;
    try {
      safe = Boolean(canSafeReloadFn());
    } catch (_err) {
      safe = false;
    }
    if (!safe) {
      return false;
    }
    if (!safeSet(getSession, RELOAD_FLAG, '1')) {
      return false;
    }
    window.location.reload();
    return true;
  }

  function downloadLocalDraft() {
    var raw =
      safeGet(getLocal, RECOVERY_KEY) ||
      safeGet(getLocal, DRAFT_KEY) ||
      safeGet(getLocal, LEGACY_RECOVERY_KEY) ||
      safeGet(getLocal, LEGACY_DRAFT_KEY);
    if (!raw) return;
    try {
      var blob = new Blob([raw], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'gimerra-recovery-draft.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (_err) {
      // Ignore download errors in restricted environments.
    }
  }

  function resetGimerraKeysOnly() {
    try {
      var s = getLocal();
      if (s) {
        var toRemove = [];
        for (var i = 0; i < s.length; i += 1) {
          var key = s.key(i);
          if (key && (key.indexOf(PREFIX) === 0 || key.indexOf(LEGACY_PREFIX) === 0)) {
            toRemove.push(key);
          }
        }
        for (var j = 0; j < toRemove.length; j += 1) {
          s.removeItem(toRemove[j]);
        }
      }
    } catch (_err) {
      // Ignore storage errors.
    }
    try {
      var sess = getSession();
      if (sess) {
        sess.removeItem(RELOAD_FLAG);
        sess.removeItem('gimme:assetReloadAttempted');
      }
    } catch (_err) {
      // Ignore sessionStorage errors.
    }
    window.location.reload();
  }

  function renderFallback(reason) {
    if (mounted || fallbackShown) return;

    var root = document.getElementById('root');
    if (!root) {
      document.addEventListener(
        'DOMContentLoaded',
        function () {
          renderFallback(reason);
        },
        { once: true }
      );
      return;
    }

    fallbackShown = true;

    var isDark = document.documentElement.classList.contains('dark');
    var bgCanvas = isDark ? '#0F1115' : '#F6F7F9';
    var bgSurface = isDark ? '#171A21' : '#FFFFFF';
    var border = isDark ? '#2A303C' : '#E6E8EC';
    var ink = isDark ? '#F3F4F6' : '#111111';
    var muted = isDark ? '#9CA3AF' : '#6B7280';
    var subtle = isDark ? '#222731' : '#EEF0F3';

    var hasDraft = Boolean(
      safeGet(getLocal, RECOVERY_KEY) ||
        safeGet(getLocal, DRAFT_KEY) ||
        safeGet(getLocal, LEGACY_RECOVERY_KEY) ||
        safeGet(getLocal, LEGACY_DRAFT_KEY)
    );

    while (root.firstChild) {
      root.removeChild(root.firstChild);
    }

    var wrap = document.createElement('div');
    wrap.setAttribute('role', 'alert');
    wrap.setAttribute('aria-live', 'assertive');
    wrap.style.cssText =
      'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:' +
      bgCanvas +
      ';color:' +
      ink +
      ';font-family:"Plus Jakarta Sans",system-ui,-apple-system,sans-serif;';

    var card = document.createElement('div');
    card.style.cssText =
      'max-width:480px;width:100%;border-radius:24px;border:1px solid ' +
      border +
      ';background:' +
      bgSurface +
      ';padding:28px;box-sizing:border-box;';

    var title = document.createElement('h1');
    title.textContent = 'Gimerra could not start';
    title.style.cssText = 'margin:0;font-size:20px;font-weight:700;letter-spacing:-0.01em;';
    card.appendChild(title);

    var desc = document.createElement('p');
    desc.textContent =
      reason ||
      'A required application file failed to load or took too long to start. Your local data has not been cleared.';
    desc.style.cssText = 'margin:10px 0 0;font-size:14px;line-height:1.5;color:' + muted + ';';
    card.appendChild(desc);

    var actions = document.createElement('div');
    actions.style.cssText = 'margin-top:20px;display:flex;flex-direction:column;gap:10px;';

    var reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.textContent = 'Reload page';
    reloadBtn.style.cssText =
      'width:100%;padding:12px 18px;border-radius:9999px;border:none;background:#FF8A4C;color:#111111;font-size:14px;font-weight:600;cursor:pointer;';
    reloadBtn.addEventListener('click', function () {
      window.location.reload();
    });
    actions.appendChild(reloadBtn);

    if (hasDraft) {
      var dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.textContent = 'Download local Gimerra draft';
      dlBtn.style.cssText =
        'width:100%;padding:11px 18px;border-radius:9999px;border:1px solid ' +
        border +
        ';background:' +
        subtle +
        ';color:' +
        ink +
        ';font-size:14px;font-weight:500;cursor:pointer;';
      dlBtn.addEventListener('click', downloadLocalDraft);
      actions.appendChild(dlBtn);
    }

    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = 'Reset Gimerra local data only';
    resetBtn.style.cssText =
      'width:100%;padding:11px 18px;border-radius:9999px;border:1px solid ' +
      border +
      ';background:transparent;color:' +
      muted +
      ';font-size:13px;font-weight:500;cursor:pointer;';
    resetBtn.addEventListener('click', function () {
      var confirmed = window.confirm(
        'This deletes only Gimerra browser data (gimerra:* and legacy gimme:*). Other apps on this site such as FINANS will not be affected. Continue?'
      );
      if (confirmed) {
        resetGimerraKeysOnly();
      }
    });
    actions.appendChild(resetBtn);

    card.appendChild(actions);

    var note = document.createElement('p');
    note.textContent = 'Tip: If this persists after an update, try a hard refresh (Ctrl/Cmd+Shift+R).';
    note.style.cssText = 'margin:16px 0 0;font-size:12px;color:' + muted + ';';
    card.appendChild(note);

    wrap.appendChild(card);
    root.appendChild(wrap);
  }

  var bootTimer = window.setTimeout(function () {
    if (!mounted) {
      renderFallback(
        'Gimerra took too long to initialize. A stale deployment cache or browser extension may be blocking startup.'
      );
    }
  }, BOOT_TIMEOUT_MS);

  window.addEventListener(
    'error',
    function (event) {
      if (mounted) return;
      var target = event.target;
      var message = event.message || '';
      if (isAssetFailure(target, message)) {
        if (!tryReloadOnce()) {
          renderFallback(
            'A deployment asset failed to load after retrying once. Please reload or download your saved local draft.'
          );
        }
      }
    },
    true
  );

  window.addEventListener('vite:preloadError', function (event) {
    if (mounted) return;
    if (event && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    if (!tryReloadOnce()) {
      renderFallback('A newer version of Gimerra could not be loaded automatically.');
    }
  });

  window.__GIMERRA_BOOT__ = {
    markMounted: function () {
      mounted = true;
      window.clearTimeout(bootTimer);
    },
    setCanSafeReload: function (fn) {
      if (typeof fn === 'function') {
        canSafeReloadFn = fn;
      }
    },
    resetGimerraKeysOnly: resetGimerraKeysOnly,
    renderFallback: renderFallback,
  };
})();
