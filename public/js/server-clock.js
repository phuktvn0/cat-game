/**
 * Server-Authoritative Real-Time Clock & Anti-Clock-Cheat Guard (V5.3)
 * Anchors Date.now() & new Date() to the server's UTC clock via monotonic performance.now()
 * so advancing the device's system clock has ZERO effect on orders, contracts, or offline earnings.
 */
(function () {
  var NativeDate = window.Date;
  var nativeNow = NativeDate.now.bind(NativeDate);
  var perfNow = function () {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : nativeNow();
  };

  var serverBaseMs = nativeNow() - perfNow();
  var synced = false;
  var lastDriftMs = 0;
  var tamperDetected = false;

  function trustedNow() {
    return Math.round(serverBaseMs + perfNow());
  }

  function applyServerTime(serverNowMs) {
    if (typeof serverNowMs !== 'number' || !isFinite(serverNowMs) || serverNowMs < 1700000000000) {
      return;
    }
    var pNow = perfNow();
    serverBaseMs = serverNowMs - pNow;
    synced = true;
    lastDriftMs = nativeNow() - serverNowMs;
    if (Math.abs(lastDriftMs) > 120000) {
      tamperDetected = true;
      console.warn('[Anti-Cheat] Phát hiện lệch đồng hồ hệ thống:', Math.round(lastDriftMs / 1000), 'giây. Đang dùng giờ chuẩn từ máy chủ.');
    } else {
      tamperDetected = false;
    }
  }

  // Initial synchronous bootstrap fetch (runs before game-engine boots so offline calculation uses server time!)
  try {
    if (typeof XMLHttpRequest !== 'undefined' && /^https?:$/i.test(location.protocol)) {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', '/api/time?_=' + nativeNow(), false);
      xhr.send(null);
      if (xhr.status >= 200 && xhr.status < 300) {
        var parsed = JSON.parse(xhr.responseText);
        if (parsed && typeof parsed.serverNow === 'number') {
          applyServerTime(parsed.serverNow);
        }
      }
    }
  } catch (e) {
    // Offline fallback: still uses monotonic performance.now() from initial boot time
  }

  // Clamp localStorage savedAt if device clock was pushed forward earlier
  try {
    var saveKey = 'logistics_empire_save_v1';
    var raw = localStorage.getItem(saveKey);
    if (raw) {
      var st = JSON.parse(raw);
      var now = trustedNow();
      if (synced && st && (st.lastSavedAt > now + 5000 || st.savedAt > now + 5000)) {
        st.lastSavedAt = now;
        st.savedAt = now;
        localStorage.setItem(saveKey, JSON.stringify(st));
      }
    }
  } catch (_) {}

  // Override Date so all game timers & offline calculations use server-anchored monotonic time
  function GuardedDate() {
    if (!(this instanceof GuardedDate)) {
      return new NativeDate(trustedNow()).toString();
    }
    if (arguments.length === 0) {
      return new NativeDate(trustedNow());
    }
    if (arguments.length === 1) {
      return new NativeDate(arguments[0]);
    }
    return new (Function.prototype.bind.apply(NativeDate, [null].concat(Array.prototype.slice.call(arguments))))();
  }
  GuardedDate.prototype = NativeDate.prototype;
  GuardedDate.now = trustedNow;
  GuardedDate.UTC = NativeDate.UTC;
  GuardedDate.parse = NativeDate.parse;
  window.Date = GuardedDate;

  // Periodic async re-sync every 60s and whenever tab regains focus
  function syncAsync() {
    if (!/^https?:$/i.test(location.protocol)) return Promise.resolve(false);
    return fetch('/api/time?_=' + nativeNow(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && typeof d.serverNow === 'number') {
          applyServerTime(d.serverNow);
          return true;
        }
        return false;
      })
      .catch(function () { return false; });
  }

  setInterval(syncAsync, 60000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') syncAsync();
  });

  window.CatServerClock = {
    now: trustedNow,
    isSynced: function () { return synced; },
    isTamperDetected: function () { return tamperDetected; },
    getDriftSec: function () { return Math.round(lastDriftMs / 1000); },
    sync: syncAsync
  };
})();
