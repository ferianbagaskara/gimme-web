(function () {
  var PREFIX = 'gimerra:';
  var LEGACY_PREFIX = 'gimme:';
  var DB_NAME = 'gimerra-working-copy';
  var STORE_NAME = 'records';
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
    if (
      message &&
      /failed to fetch dynamically imported module|importing a module script failed|loading chunk|unable to preload css/i.test(
        message
      )
    ) {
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

  function triggerJsonDownload(raw) {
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

  function readLocalFallbackRaw() {
    return (
      safeGet(getLocal, RECOVERY_KEY) ||
      safeGet(getLocal, DRAFT_KEY) ||
      safeGet(getLocal, LEGACY_RECOVERY_KEY) ||
      safeGet(getLocal, LEGACY_DRAFT_KEY)
    );
  }

  function readIdbDraftRaw(callback) {
    try {
      if (!window.indexedDB) {
        callback(null);
        return;
      }
      var req = window.indexedDB.open(DB_NAME, 1);
      req.onerror = function () {
        callback(null);
      };
      req.onupgradeneeded = function () {
        // Do not create schema unnecessarily during fallback inspection.
      };
      req.onsuccess = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.close();
          callback(null);
          return;
        }
        try {
          var tx = db.transaction(STORE_NAME, 'readonly');
          var store = tx.objectStore(STORE_NAME);
          var recoveryReq = store.get('recovery');
          var activeReq = store.get('active');
          var recoveryRaw = null;
          var activeRaw = null;
          recoveryReq.onsuccess = function () {
            if (recoveryReq.result && recoveryReq.result.doc && recoveryReq.result.doc.rawText) {
              recoveryRaw = recoveryReq.result.doc.rawText;
            }
          };
          activeReq.onsuccess = function () {
            if (activeReq.result && activeReq.result.data) {
              activeRaw = JSON.stringify(activeReq.result.data, null, 2) + '\n';
            }
          };
          tx.oncomplete = function () {
            db.close();
            callback(recoveryRaw || activeRaw);
          };
          tx.onerror = function () {
            db.close();
            callback(null);
          };
        } catch (_txErr) {
          db.close();
          callback(null);
        }
      };
    } catch (_err) {
      callback(null);
    }
  }

  function downloadLocalDraft() {
    readIdbDraftRaw(function (idbRaw) {
      var raw = idbRaw || readLocalFallbackRaw();
      if (raw) {
        triggerJsonDownload(raw);
      }
    });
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
    try {
      if (window.indexedDB && typeof window.indexedDB.deleteDatabase === 'function') {
        var delReq = window.indexedDB.deleteDatabase(DB_NAME);
        delReq.onsuccess = function () {
          window.location.reload();
        };
        delReq.onerror = function () {
          window.location.reload();
        };
        delReq.onblocked = function () {
          window.location.reload();
        };
        return;
      }
    } catch (_err) {
      // Fall through to reload.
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

    while (root.firstChild) {
      root.removeChild(root.firstChild);
    }

    var wrap = document.createElement('div');
    wrap.setAttribute('role', 'alert');
    wrap.setAttribute('aria-live', 'assertive');
    wrap.className = 'gimerra-boot-fallback';

    var card = document.createElement('div');
    card.className = 'gimerra-boot-card';

    var title = document.createElement('h1');
    title.textContent = 'Gimerra could not start';
    title.className = 'gimerra-boot-title';
    card.appendChild(title);

    var desc = document.createElement('p');
    desc.textContent =
      reason ||
      'A required application file failed to load or took too long to start. Your local data has not been cleared.';
    desc.className = 'gimerra-boot-desc';
    card.appendChild(desc);

    var actions = document.createElement('div');
    actions.className = 'gimerra-boot-actions';

    var reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.textContent = 'Reload page';
    reloadBtn.className = 'gimerra-boot-btn gimerra-boot-btn-primary';
    reloadBtn.addEventListener('click', function () {
      window.location.reload();
    });
    actions.appendChild(reloadBtn);

    var dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.textContent = 'Download local Gimerra draft';
    dlBtn.className = 'gimerra-boot-btn gimerra-boot-btn-secondary';
    dlBtn.addEventListener('click', downloadLocalDraft);
    actions.appendChild(dlBtn);

    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = 'Reset Gimerra local data only';
    resetBtn.className = 'gimerra-boot-btn gimerra-boot-btn-ghost';
    resetBtn.addEventListener('click', function () {
      var confirmed = window.confirm(
        'This deletes only Gimerra browser data (gimerra-working-copy IndexedDB, gimerra:* and legacy gimme:*). Other apps on this site will not be affected. Continue?'
      );
      if (confirmed) {
        resetGimerraKeysOnly();
      }
    });
    actions.appendChild(resetBtn);

    card.appendChild(actions);

    var note = document.createElement('p');
    note.textContent = 'Tip: If this persists after an update, try a hard refresh (Ctrl/Cmd+Shift+R).';
    note.className = 'gimerra-boot-note';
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
