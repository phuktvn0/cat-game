/**
 * Auth & Cloud Save Client (V5.3)
 * - Login / Register / Guest play (opened from in-game Settings; no outside-frame pill)
 * - Auto-syncs localStorage("logistics_empire_save_v1") with /api/save every 20s & on tab hide
 * - Displays server clock status
 */
(function () {
  var SAVE_KEY = 'logistics_empire_save_v1';
  var TOKEN_KEY = 'cat_wh_jwt_token';
  var state = {
    user: null,
    mode: 'login',
    lastSyncedAt: null,
    lastUploadedHash: '',
    syncing: false
  };

  var listeners = [];
  // Keep each open tab on its own base revision until a successful push or pull.
  var linkKey = SAVE_KEY + '.cloud';
  var revision = null;
  var conflict = false;
  var pulling = false;
  var busy = false;
  var sessionExpired = false;
  var sessionToken = getToken();
  var syncBlockedUntil = 0;
  // True while the comparison screen was opened by choice, not by a real conflict.
  var peeking = false;
  var beforeKey = SAVE_KEY + '.beforePull';
  // A sign-out that never reached the server: its session cookie is still alive.
  var logoutKey = 'cat_wh_logout_pending';
  var syncFailures = 0;
  var syncError = '';
  // What an upload with no answer contained, so a later 409 can be recognised as our own write.
  var unconfirmed = null;

  function L(vi, en) {
    return window.__V46_BRIDGE__?.language?.() === 'en' ? en : vi;
  }

  function esc(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Notify registered UI listeners (e.g. in-game Settings modal) when auth state changes.
  function notifyChange() {
    var status = getStatus();
    listeners.forEach(function (fn) {
      try { fn(status); } catch (_) {}
    });
  }

  // Return current Cloud Auth snapshot for HUD/Settings rendering.
  function getStatus() {
    return {
      user: state.user,
      conflict: conflict,
      sessionExpired: sessionExpired,
      syncError: syncError,
      lastSyncedAt: state.lastSyncedAt
    };
  }

  function remember(value) {
    localStorage.setItem(linkKey, JSON.stringify({ userId: state.user.id, revision: value }));
    revision = value;
    conflict = false;
  }

  function markConflict() {
    conflict = true;
    notifyChange();
    refreshConflict();
  }

  function refreshConflict() {
    if (state.user && conflict && !state.syncing && !busy && !pulling &&
        backdrop.classList.contains('open') && !el('choices')) renderModal();
  }

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; }
  }
  function setToken(t) {
    sessionToken = t;
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function apiFetch(url, opts, timeoutMs) {
    opts = opts || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    var tok = getToken();
    if (tok) headers['Authorization'] = 'Bearer ' + tok;
    // A dead connection must not leave the dialog locked: give up after 15 seconds.
    // Uploading a save on a slow network gets longer, so a stored save is not reported as lost.
    var signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs || 15000) : undefined;
    return fetch(url, Object.assign({ credentials: 'include', signal: signal }, opts, { headers: headers }))
      .catch(function (error) {
        throw new Error(error && (error.name === 'TimeoutError' || error.name === 'AbortError')
          ? L('Máy chủ không phản hồi. Hãy thử lại sau.', 'The server did not respond. Try again later.')
          : L('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 'Cannot reach the server. Check your connection and try again.'));
      })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw Object.assign(new Error(data.error || (L('Lỗi HTTP ', 'HTTP error ') + res.status)), { status: res.status });
          return data;
        });
      });
  }

  function readLocalSave(key) {
    try {
      var raw = localStorage.getItem(key || SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function quickHash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) {
      h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    }
    return str.length + ':' + h;
  }

  // Nothing delivered and only the starting cash: a device with no progress to ask about.
  function isFresh(save) {
    return !save || ((save.totalDelivered || 0) <= 0 && (save.totalEarned || 0) <= 20 && !(save.prestigeCount > 0));
  }

  function signature(save) {
    return [save.simTimeSec, save.totalEarned, save.totalDelivered, save.cash].join('|');
  }

  function tooLong(password) {
    return typeof TextEncoder !== 'undefined' && new TextEncoder().encode(password).length > 72;
  }

  function fmtTime(ms) {
    if (!ms) return L('Chưa đồng bộ', 'Never synced');
    var d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  }

  // Modal DOM only — no floating pill outside the game play frame (RULES.md)
  var backdrop = document.createElement('div');
  backdrop.id = 'cat-auth-backdrop';
  backdrop.innerHTML = '<div class="cat-auth-card" id="cat-auth-card"></div>';
  // Prevent pointer/touch/wheel events on the auth modal from leaking through to the Phaser canvas.
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click', 'wheel'].forEach(function (type) {
    backdrop.addEventListener(type, function (e) { e.stopPropagation(); }, { passive: true });
  });
  document.body.appendChild(backdrop);

  function openModal() {
    if (busy || pulling) return;
    renderModal();
    backdrop.classList.add('open');
  }

  function closeModal() {
    backdrop.classList.remove('open');
    el('auth-card').innerHTML = '';
    if (peeking) {
      peeking = false;
      // Nothing was out of sync: the player only looked at the two saves.
      if (state.user && conflict && revision !== null) {
        conflict = false;
        notifyChange();
      }
    }
    window.__V46_BRIDGE__ && window.__V46_BRIDGE__.protectJournalTap && window.__V46_BRIDGE__.protectJournalTap();
  }

  function setMsg(text, isErr) {
    var el = document.getElementById('cat-auth-msg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'cat-auth-msg ' + (text ? (isErr ? 'err' : 'ok') : '');
  }

  function syncUp(force, internal) {
    if (Date.now() < syncBlockedUntil || conflict || (busy && !internal)) return Promise.resolve(false);
    if (!state.user || state.syncing || pulling || revision === null) return Promise.resolve(false);
    if (!window.__V46_BRIDGE__) {
      setMsg(localError().message, true);
      return Promise.resolve(false);
    }
    if (sessionToken !== getToken()) {
      markConflict();
      return Promise.resolve(false);
    }
    if (force && !window.__V46_BRIDGE__.saveLocal()) {
      markConflict();
      return Promise.resolve(false);
    }
    var raw = '';
    try { raw = localStorage.getItem(SAVE_KEY) || ''; } catch (_) {}
    if (!raw) {
      setMsg(localError().message, true);
      return Promise.resolve(false);
    }
    var h = quickHash(raw);
    if (!force && h === state.lastUploadedHash) return Promise.resolve(false);

    state.syncing = true;
    var parsed;
    try { parsed = JSON.parse(raw); } catch (_) { state.syncing = false; return Promise.resolve(false); }

    return apiFetch('/api/save', {
      method: 'PUT',
      keepalive: document.hidden && raw.length < 30000,
      body: JSON.stringify({ save: parsed, userId: state.user.id, baseRevision: revision })
    }, 45000)
      .then(function (data) {
        if (conflict || sessionToken !== getToken()) throw sessionChanged();
        remember(data.updatedAt);
        state.lastUploadedHash = h;
        state.lastSyncedAt = data.updatedAt || Date.now();
        unconfirmed = null;
        syncFailures = 0;
        syncError = '';
        notifyChange();
        if (el('time')) el('time').textContent = fmtTime(state.lastSyncedAt);
        return true;
      })
      .catch(function (error) {
        if (error.status === 401) handleSessionExpired();
        else if (error.status === 409) {
          return adoptOwnWrite().then(function (mine) {
            if (!mine) markConflict();
            return false;
          });
        } else {
          if (!error.status) unconfirmed = signature(parsed);
          syncFailures += 1;
          // One dropped request is normal on mobile. Speak up once it keeps failing or the save is refused.
          if (syncFailures >= 3 || (error.status >= 400 && error.status !== 429)) syncError = error.message;
          setMsg(error.message, true);
          notifyChange();
        }
        return false;
      })
      .finally(function () { state.syncing = false; refreshConflict(); });
  }

  // An upload that timed out may still have been stored. Adopt its revision instead of
  // showing the comparison screen for two copies of the same save.
  function adoptOwnWrite() {
    var sent = unconfirmed;
    unconfirmed = null;
    if (!sent || !state.user) return Promise.resolve(false);
    return getCloud().then(function (cloud) {
      if (!cloud.save || signature(cloud.save) !== sent) return false;
      remember(cloud.updatedAt);
      state.lastSyncedAt = cloud.updatedAt;
      notifyChange();
      return true;
    }).catch(function () { return false; });
  }

  function handleSessionExpired() {
    sessionExpired = true;
    clearSession();
    if (backdrop.classList.contains('open')) renderModal();
  }

  function clearSession(deleted) {
    setToken('');
    state.user = null;
    state.mode = 'login';
    revision = null;
    conflict = false;
    state.lastSyncedAt = null;
    state.lastUploadedHash = '';
    unconfirmed = null;
    syncFailures = 0;
    syncError = '';
    if (deleted) localStorage.removeItem(linkKey);
    notifyChange();
  }

  function sessionChanged() {
    return new Error(L('Tài khoản đã thay đổi. Hãy tải lại trang.', 'Account changed. Reload the page.'));
  }

  // DELETE has no userId parameter. Never send it with another tab's token.
  async function deleteSave() {
    if (sessionToken !== getToken()) throw sessionChanged();
    await apiFetch('/api/save', { method: 'DELETE' });
    if (sessionToken !== getToken()) throw sessionChanged();
  }

  async function resetCloudSave() {
    if (!state.user) return true;
    var user = state.user;
    var deadline = Date.now() + 3000;
    while (state.syncing || pulling || busy) {
      if (Date.now() >= deadline) return false;
      await new Promise(function (resolve) { setTimeout(resolve, 50); });
    }
    if (state.user !== user) return false;
    pulling = true;
    try {
      await deleteSave();
      remember(0);
      state.lastUploadedHash = '';
      syncBlockedUntil = Date.now() + 10000;
      if (backdrop.classList.contains('open')) closeModal();
      notifyChange();
      return true;
    } catch (error) {
      if (error.status === 401) handleSessionExpired();
      return false;
    } finally { pulling = false; }
  }

  // The engine must reload after replacing both copies of its save.
  // The save being replaced always moves to the "before" slot, so a restore is a swap
  // and no progress is ever dropped from this device.
  function replaceLocal(save, updatedAt) {
    var raw = JSON.stringify(save);
    var previous = localStorage.getItem(SAVE_KEY);
    if (previous !== null) localStorage.setItem(beforeKey, previous);
    localStorage.removeItem(SAVE_KEY + '.staged');
    localStorage.setItem(SAVE_KEY, raw);
    localStorage.setItem(SAVE_KEY + '.backup', raw);
    remember(updatedAt);
    revision = null;
    location.reload();
  }

  async function getCloud() {
    var res = await apiFetch('/api/save', { method: 'GET' });
    if (res.userId !== state.user?.id || sessionToken !== getToken()) throw sessionChanged();
    return res;
  }

  function pullCloudAndReload(res) {
    if (!window.__V46_BRIDGE__?.validSave(res.save)) {
      throw new Error(L('Bản Cloud không tương thích, đã giữ tiến độ trên máy.', 'Incompatible cloud save. Device progress kept.'));
    }
    replaceLocal(res.save, res.updatedAt);
  }

  function el(id) { return document.getElementById('cat-' + id); }

  function button(id, style, label) {
    return '<button type="button" class="cat-auth-btn ' + style + '" id="cat-' + id + '">' + label + '</button>';
  }

  function note(text) { return '<div class="cat-auth-note">' + text + '</div>'; }

  function passwordField(id, label, isNew) {
    return '<div class="cat-auth-field"><label for="cat-' + id + '">' + label + '</label>' +
      '<input id="cat-' + id + '" type="password" autocomplete="' + (isNew ? 'new' : 'current') + '-password" required></div>';
  }

  function summary(save, short) {
    if (!save) return L('Chưa có bản lưu', 'No save yet');
    var lang = L('vi', 'en');
    var amount = new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 });
    return L('Hạng ', 'Tier ') + esc(save.tier ?? '—') +
      '<br>' + L('Tổng thu ', 'Earned ') + '$' + esc(amount.format(save.totalEarned || 0)) +
      (short ? '' : '<br>' + L('Đã giao ', 'Delivered ') + esc(save.totalDelivered || 0) +
        (save.prestigeCount > 0 ? '<br>' + L('Tái khởi ', 'Prestiges ') + esc(save.prestigeCount) : '')) +
      '<br>' + L('Lưu lúc ', 'Saved ') + esc(save.lastSavedAt ? new Date(save.lastSavedAt).toLocaleString(lang) : '—');
  }

  // Keep the second tap tied to this button and a five-second window.
  function secondTap(btn, label) {
    if (btn.until > Date.now()) {
      btn.restore();
      return true;
    }
    if (btn.restore) btn.restore();
    var original = btn.textContent;
    btn.textContent = label;
    btn.until = Date.now() + 5000;
    btn.restore = function () {
      clearTimeout(timer);
      btn.textContent = original;
      btn.until = 0;
      btn.restore = null;
    };
    var timer = setTimeout(btn.restore, 5000);
    return false;
  }

  function lockButtons(value) {
    el('auth-card').querySelectorAll('button').forEach(function (btn) {
      // Closing and "decide later" stay available while a request is in flight.
      if (btn.id !== 'cat-auth-close' && btn.id !== 'cat-later') btn.disabled = value;
    });
  }

  // Serialize modal actions with background uploads.
  async function run(action, credentials) {
    if (busy || pulling || state.syncing) {
      setMsg(L('Đang đồng bộ, vui lòng thử lại.', 'Sync in progress. Try again.'), true);
      return;
    }
    busy = true;
    lockButtons(true);
    try {
      if (state.user && sessionToken !== getToken()) throw sessionChanged();
      await action();
    } catch (error) {
      if (!credentials && error.status === 401) handleSessionExpired();
      else setMsg(error.message, true);
    } finally {
      busy = false;
      lockButtons(false);
      refreshConflict();
    }
  }

  async function uploadDevice() {
    remember(0);
    state.lastUploadedHash = '';
    if (await syncUp(true, true)) {
      setMsg(L('Đã lưu lên Cloud.', 'Saved to the cloud.'));
      closeModal();
      return;
    }
    if (!state.user) return;
    // A 409 has already raised the conflict flag. Any other failure (offline, rate limit)
    // keeps base revision 0, which can only create a cloud save and never replace one,
    // so the 20-second auto-sync retries without asking the player again.
    var box = el('auth-msg');
    var message = box ? box.textContent : '';
    await renderModal();
    if (state.user && message) setMsg(message, true);
  }

  async function showChoice() {
    conflict = true;
    notifyChange();
    var area = el('choices');
    var cloud;
    try { cloud = await getCloud(); }
    catch (error) {
      if (error.status === 401) return handleSessionExpired();
      throw error;
    }
    if (area !== el('choices')) return;
    area.innerHTML = '<div class="cat-auth-saves">' +
      '<div><b>' + L('Trên máy này', 'On this device') + '</b><br>' + summary(readLocalSave()) + '</div>' +
      '<div><b>' + L('Trên Cloud', 'In the cloud') + '</b><br>' + summary(cloud.save) + '</div></div>' +
      (cloud.save ? button('use-cloud', 'primary', L('Dùng bản Cloud', 'Use cloud save')) +
        note(L('Bản trên máy được sao lưu, có thể khôi phục sau.', 'The save on this device is backed up and can be restored later.')) : '') +
      button('keep-device', 'secondary', L('Giữ bản trên máy', 'Keep this device')) +
      note(L('Bản trên Cloud sẽ bị thay bằng bản trên máy này.', 'The cloud save will be replaced by this device.'));
    setMsg('');
    if (cloud.save) el('use-cloud').onclick = function () {
      peeking = false;
      return run(function () { pullCloudAndReload(cloud); });
    };
    var local = readLocalSave();
    var ahead = cloud.save && local && (cloud.save.totalEarned || 0) > (local.totalEarned || 0) &&
      (cloud.save.totalDelivered || 0) >= (local.totalDelivered || 0);
    el('keep-device').onclick = function () {
      if (!secondTap(this, ahead
        ? L('Bản Cloud tiến xa hơn! Bấm lần nữa để vẫn thay', 'The cloud save is further ahead! Tap again to replace it anyway')
        : L('Bấm lần nữa để thay bản Cloud', 'Tap again to replace the cloud save'))) return;
      peeking = false;
      return run(async function () {
        if (Date.now() < syncBlockedUntil) throw new Error(L('Vui lòng tải lại trang.', 'Please reload the page.'));
        if (!window.__V46_BRIDGE__?.saveLocal() || !readLocalSave()) throw localError();
        await deleteSave();
        await uploadDevice();
      });
    };
  }

  function localError() {
    return new Error(L('Chưa thể lưu tiến độ trên máy. Hãy tải lại.', 'Cannot save on this device. Reload the page.'));
  }

  // Only the server can clear the session cookie. If the request is lost, remember to repeat it
  // before this device asks who is signed in again.
  function signOut(all) {
    var request = apiFetch('/api/auth/logout', { method: 'POST', body: JSON.stringify({ all: !!all }) });
    if (all) return request;
    return request.catch(function () {
      try { localStorage.setItem(logoutKey, '1'); } catch (_) {}
    });
  }

  function finishPendingLogout() {
    var pending = false;
    try { pending = localStorage.getItem(logoutKey) === '1'; } catch (_) {}
    if (!pending) return Promise.resolve();
    return apiFetch('/api/auth/logout', { method: 'POST', body: '{}' }).then(function () {
      try { localStorage.removeItem(logoutKey); } catch (_) {}
    });
  }

  function logout(all) {
    var btn = el('logout-btn');
    return run(async function () {
      if (!all && !(btn.until > Date.now()) && !await syncUp(true, true)) {
        if (state.user && !conflict) secondTap(btn, L('Chưa lưu được. Bấm lần nữa để đăng xuất', 'Save failed. Tap again to sign out'));
        return;
      }
      await signOut(all);
      clearSession();
      closeModal();
    });
  }

  function bindManagement(backup) {
    if (backup) el('restore').onclick = function () {
      if (!secondTap(this, L('Bấm lần nữa: đổi sang bản này và thay bản Cloud', 'Tap again: switch to this save and replace the cloud'))) return;
      return run(async function () {
        if (!window.__V46_BRIDGE__?.validSave(backup) ||
            JSON.stringify(backup) !== JSON.stringify(readLocalSave(beforeKey))) {
          throw new Error(L('Bản sao lưu đã đổi hoặc không hợp lệ.', 'Backup changed or invalid.'));
        }
        await deleteSave();
        replaceLocal(backup, 0);
      });
    };
    el('logout-btn').onclick = function () { return logout(false); };
    el('logout-all').onclick = function () { return logout(true); };
    el('change-password').onclick = function () {
      return run(async function () {
        var current = el('current');
        var next = el('new');
        if (!current.value || next.value.length < 6 || next.value.length > 72 || tooLong(next.value)) {
          throw new Error(L('Nhập mật khẩu hiện tại và mật khẩu mới từ 6 ký tự, tối đa 72 byte (chữ có dấu tính 2–3 byte).',
            'Enter your current password and a new password of at least 6 characters and at most 72 bytes.'));
        }
        var res = await apiFetch('/api/auth/password', { method: 'POST',
          body: JSON.stringify({ currentPassword: current.value, newPassword: next.value }) });
        setToken(res.token);
        current.value = next.value = '';
        setMsg(L('Đã đổi mật khẩu. Các thiết bị khác phải đăng nhập lại.', 'Password changed. Other devices must sign in again.'));
      }, true);
    };
    el('delete-account').onclick = function () {
      var password = el('delete-pass').value;
      if (!password) return setMsg(L('Hãy nhập mật khẩu.', 'Enter your password.'), true);
      if (!secondTap(this, L('Bấm lần nữa để xoá vĩnh viễn', 'Tap again to permanently delete'))) return;
      return run(async function () {
        await apiFetch('/api/auth/account', { method: 'DELETE', body: JSON.stringify({ password: password }) });
        clearSession(true);
        renderModal();
        setMsg(L('Đã xoá tài khoản và dữ liệu trên máy chủ. Tiến độ trên máy này vẫn còn.', 'Account and server data deleted. Progress on this device is kept.'));
      }, true);
    };
  }

  function renderModal() {
    var card = el('auth-card');
    var clockBadge = window.CatServerClock?.isSynced()
      ? L('⏱ Giờ đồng bộ với máy chủ', '⏱ Clock synced with server')
      : L('⏱ Giờ của máy (chưa kết nối máy chủ)', '⏱ Device clock (server not reached)');
    var header = '<img class="cat-auth-mascot" src="cat-cards-art/cat-rank-S.webp" alt="' + L('Mèo Kho Vận', 'Warehouse cat') + '">' +
      '<div class="cat-auth-ribbon"><div class="cat-auth-title">' +
      (state.user ? L('☁ TÀI KHOẢN & LƯU CLOUD', '☁ ACCOUNT & CLOUD SAVE') : L('🐱 ĐĂNG NHẬP KHO MÈO', '🐱 CAT WAREHOUSE LOGIN')) +
      '</div></div><button class="cat-auth-close" id="cat-auth-close" aria-label="' + L('Đóng', 'Close') + '">✕</button>';
    var msg = '<div class="cat-auth-msg" role="status" id="cat-auth-msg"></div>';
    var eventBtn = button('open-login-event', 'event', L('🎁 Sự Kiện Đăng Nhập 7 Ngày', '🎁 7-Day Login Event'));
    card.scrollTop = 0;
    if (state.user && conflict) {
      card.innerHTML = header + msg + '<div id="cat-choices"></div>' +
        button('later', 'link', L('Để sau', 'Decide later')) +
        button('logout-btn', 'link', L('Đăng xuất (không đổi bản lưu nào)', 'Sign out (changes no save)'));
      el('auth-close').onclick = el('later').onclick = closeModal;
      el('logout-btn').onclick = function () {
        peeking = false;
        return run(async function () {
          await signOut(false);
          clearSession();
          closeModal();
        });
      };
      setMsg(L('Đang tải bản Cloud…', 'Loading cloud save…'));
      if (busy) lockButtons(true);
      return busy ? showChoice() : run(showChoice);
    }

    if (state.user) {
      var backup = readLocalSave(beforeKey);
      card.innerHTML = header + '<div class="cat-auth-status-box">' +
        '<div><b>' + L('Người chơi', 'Player') + '</b> ' + esc(state.user.displayName || state.user.username) +
        ' (<code>@' + esc(state.user.username) + '</code>)</div>' +
        '<div><b>' + L('Đồng bộ gần nhất', 'Last sync') + '</b> <span id="cat-time">' + esc(fmtTime(state.lastSyncedAt)) + '</span></div>' +
        '<div>' + clockBadge + '</div></div>' + msg +
        button('sync-now', 'primary', L('☁ Lưu Lên Server Ngay', '☁ Save to server now')) + eventBtn +
        button('pull-now', 'secondary', L('⬇ Tải Bản Lưu Mới Nhất Từ Server', '⬇ Download latest server save')) +
        (backup ? button('restore', 'secondary', L('↩ Đổi lại bản lưu trước đó trên máy này', '↩ Switch back to this device\'s previous save')) +
          note(summary(backup, true)) : '') +
        button('logout-btn', 'danger', L('Đăng Xuất', 'Sign out')) +
        '<details><summary>' + L('Quản lý tài khoản', 'Manage account') + '</summary>' +
        passwordField('current', L('Mật khẩu hiện tại', 'Current password')) +
        passwordField('new', L('Mật khẩu mới (6–72 ký tự)', 'New password (6–72 characters)'), true) +
        button('change-password', 'primary', L('Đổi mật khẩu', 'Change password')) +
        button('logout-all', 'secondary', L('Đăng xuất mọi thiết bị', 'Sign out on all devices')) +
        passwordField('delete-pass', L('Mật khẩu để xoá tài khoản', 'Password to delete account')) +
        button('delete-account', 'danger', L('Xoá tài khoản', 'Delete account')) + '</details>';
      bindManagement(backup);
      el('sync-now').onclick = function () {
        return run(async function () {
          setMsg(L('Đang lưu lên máy chủ…', 'Saving to server…'));
          if (await syncUp(true, true)) setMsg(L('✅ Đã lưu tiến độ lên máy chủ!', '✅ Progress saved to server!'));
        });
      };
      el('pull-now').onclick = function () {
        peeking = true;
        markConflict();
      };
      if (syncError) setMsg(L('Chưa đồng bộ được: ', 'Sync is failing: ') + syncError, true);
    } else {
      var isReg = state.mode === 'register';
      card.innerHTML = header + '<div class="cat-auth-tabs">' +
        '<button class="cat-auth-tab ' + (!isReg ? 'active' : '') + '" id="cat-tab-login">' + L('Đăng Nhập', 'Sign in') + '</button>' +
        '<button class="cat-auth-tab ' + (isReg ? 'active' : '') + '" id="cat-tab-reg">' + L('Đăng Ký', 'Register') + '</button></div>' +
        '<form id="cat-auth-form"><div class="cat-auth-field"><label>' + L('Tên đăng nhập (3–24 ký tự)', 'Username (3–24 characters)') +
        '</label><input id="cat-in-user" type="text" autocomplete="username" required></div>' +
        (isReg ? '<div class="cat-auth-field"><label>' + L('Tên hiển thị', 'Display name') + '</label><input id="cat-in-name" type="text"></div>' : '') +
        passwordField('in-pass', L('Mật khẩu (tối thiểu 6 ký tự)', 'Password (at least 6 characters)'), isReg) + msg +
        '<button type="submit" class="cat-auth-btn primary">' + (isReg ? L('Tạo Tài Khoản & Lưu Tiến Độ', 'Create account & save progress') : L('Đăng Nhập', 'Sign in')) + '</button>' +
        (isReg ? note(L('Chỉ lưu tên đăng nhập, mật khẩu đã băm và tiến độ game.', 'Only your username, hashed password and game progress are stored.') +
          ' <a href="/privacy.html" target="_blank" rel="noopener">' + L('Chính sách riêng tư', 'Privacy policy') + '</a>') : '') +
        eventBtn + button('guest-btn', 'secondary', L('Chơi Ngay (Khách)', 'Play as guest')) + '</form>' + note(clockBadge);
      el('guest-btn').onclick = closeModal;
      el('tab-login').onclick = function () { state.mode = 'login'; renderModal(); };
      el('tab-reg').onclick = function () { state.mode = 'register'; renderModal(); };
      if (sessionExpired) setMsg(L('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại; tiến độ trên máy vẫn còn.', 'Your session expired. Sign in again; progress on this device is kept.'), true);
      el('auth-form').onsubmit = function (ev) {
        ev.preventDefault();
        return run(function () { return authenticate(isReg); }, true);
      };
    }
    el('auth-close').onclick = closeModal;
    el('open-login-event').onclick = function () {
      closeModal();
      window.WarehouseJournal?.openLoginEvent?.();
    };
  }

  async function authenticate(isReg) {
    var payload = { username: el('in-user').value.trim(), password: el('in-pass').value };
    if (isReg) {
      if (!window.__V46_BRIDGE__?.saveLocal()) throw localError();
      payload.displayName = el('in-name').value.trim();
      payload.initialSave = readLocalSave();
    }
    setMsg(isReg ? L('Đang tạo tài khoản…', 'Creating account…') : L('Đang đăng nhập…', 'Signing in…'));
    var res = await apiFetch(isReg ? '/api/auth/register' : '/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
    setToken(res.token);
    try { localStorage.removeItem(logoutKey); } catch (_) {}
    state.user = res.user;
    sessionExpired = conflict = false;
    revision = null;
    state.lastSyncedAt = isReg ? res.serverNow : res.saveUpdatedAt;
    var link = readLocalSave(linkKey);
    if (isReg) remember(res.revision);
    else if (!res.hasSave) {
      renderModal();
      lockButtons(true);
      notifyChange();
      return uploadDevice();
    } else if (link?.userId === state.user.id && link.revision === res.saveUpdatedAt) {
      revision = link.revision;
    } else {
      var save = readLocalSave();
      conflict = true;
      if (isFresh(save)) {
        notifyChange();
        try {
          var cloud = await getCloud();
          var latest = readLocalSave();
          if (isFresh(latest) && cloud.save) return pullCloudAndReload(cloud);
        } catch (error) {
          if (error.status === 401) return handleSessionExpired();
          await renderModal();
          throw error;
        }
      }
      return renderModal();
    }
    notifyChange();
    setMsg(isReg ? L('✅ Đã đăng ký và lưu lên Cloud.', '✅ Registered and saved to cloud.') : L('✅ Đã đăng nhập.', '✅ Signed in.'));
    closeModal();
  }

  backdrop.onclick = function (e) {
    if (!busy && e.target === backdrop) closeModal();
  };

  // Ignore a startup response that predates a manual login.
  if (/^https?:$/i.test(location.protocol)) {
    var startupToken = getToken();
    finishPendingLogout()
      .then(function () { return apiFetch('/api/auth/me', { method: 'GET' }); })
      .then(function (res) {
        if (state.user || busy || getToken() !== startupToken) return;
        var link = readLocalSave(linkKey);
        if (res.authenticated && res.user) {
          state.user = res.user;
          state.lastSyncedAt = res.saveUpdatedAt || null;
          if (link && link.userId === state.user.id && link.revision === (res.saveUpdatedAt || 0)) {
            revision = link.revision;
          } else if (!res.hasSave && !link) remember(0);
          else conflict = true;
          if (backdrop.classList.contains('open')) renderModal();
        } else if (res.authenticated === false && startupToken && link?.userId != null) {
          return handleSessionExpired();
        }
        notifyChange();
      })
      .catch(function () { notifyChange(); });
  }

  window.addEventListener('storage', function (event) {
    if (state.user && event.key === linkKey) markConflict();
  });
  window.addEventListener('online', function () {
    if (!state.user) finishPendingLogout().catch(function () {});
  });

  // Auto-sync every 20 seconds when logged in
  setInterval(function () {
    if (state.user && !document.hidden) syncUp(false);
  }, 20000);

  // Sync on tab hide / page close
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && state.user) {
      syncUp(true);
    }
  });

  window.CatCloudAuth = {
    openModal: openModal,
    resetCloudSave: resetCloudSave,
    syncNow: function () { return syncUp(true); },
    getUser: function () { return state.user; },
    getStatus: getStatus,
    onChange: function (fn) {
      if (typeof fn === 'function') listeners.push(fn);
    }
  };
})();
