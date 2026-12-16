// Đồng bộ giờ phía máy khách để giữ bộ đếm ổn định khi đồng hồ máy lệch.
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
    var pNow = perfNow();
    serverBaseMs = serverNowMs - pNow;
    synced = true;
    lastDriftMs = nativeNow() - serverNowMs;
    if (Math.abs(lastDriftMs) > 120000) {
      tamperDetected = true;
      console.warn('[Clock] Đồng hồ máy lệch ' + Math.round(lastDriftMs / 1000) + ' giây so với máy chủ, đang dùng giờ máy chủ.');
    } else {
      tamperDetected = false;
    }
  }

  function clampSave() {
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
  }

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

  // Chỉ nhận kết quả của lần đồng bộ mới nhất.
  var requestId = 0;
  async function syncAsync() {
    if (!/^https?:$/.test(location.protocol)) return false;
    var id = ++requestId;
    try {
      var response = await fetch('/api/time?_=' + nativeNow(), { cache: 'no-store' });
      var data = response.ok && await response.json();
      if (id !== requestId || !Number.isFinite(data.serverNow) || data.serverNow < 1700000000000) return false;
      applyServerTime(data.serverNow);
      return true;
    } catch (_) { return false; }
  }

  var ready = new Promise(function(resolve) {
    if (!/^https?:$/.test(location.protocol)) return resolve();
    var waiting = true;
    var timer = setTimeout(function() {
      waiting = false;
      resolve();
    }, 1500);
    syncAsync().then(function(ok) {
      clearTimeout(timer);
      // Trả lời đến muộn vẫn chỉnh giờ, nhưng không sửa bản lưu nữa vì game đã đọc nó.
      if (ok && waiting) clampSave();
      resolve();
    });
  });

  setInterval(syncAsync, 60000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') syncAsync();
  });

  window.CatServerClock = {
    ready: ready,
    now: trustedNow,
    isSynced: function () { return synced; },
    isTamperDetected: function () { return tamperDetected; },
    getDriftSec: function () { return Math.round(lastDriftMs / 1000); },
    sync: syncAsync
  };
})();
