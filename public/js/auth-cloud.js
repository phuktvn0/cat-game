/**
 * Auth & Cloud Save Client (V5.3)
 * - Login / Register / Guest play
 * - Auto-syncs localStorage("logistics_empire_save_v1") with /api/save every 20s & on tab hide
 * - Displays server-time anti-cheat status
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

  // Keep each open tab on its own base revision until a successful push or pull.
  var linkKey = SAVE_KEY + '.cloud';
  var revision = null;
  var conflict = false;
  var pulling = false;
  var authenticating = false;
  function remember(value) {
    revision = value;
    conflict = false;
    localStorage.setItem(linkKey, JSON.stringify({ userId: state.user.id, revision: value }));
  }
  function markConflict() {
    conflict = true;
    updatePill();
    setMsg('Bản Cloud đã thay đổi. Hãy tải bản mới nhất.', true);
  }

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; }
  }
  function setToken(t) {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function apiFetch(url, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    var tok = getToken();
    if (tok) headers['Authorization'] = 'Bearer ' + tok;
    return fetch(url, Object.assign({ credentials: 'include' }, opts, { headers: headers }))
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw Object.assign(new Error(data.error || ('HTTP ' + res.status)), { status: res.status });
          return data;
        });
      });
  }

  function readLocalSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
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

  function fmtTime(ms) {
    if (!ms) return 'Chưa đồng bộ';
    var d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  }

  // Build floating pill & modal DOM
  var pill = document.createElement('button');
  pill.id = 'cat-auth-pill';
  pill.type = 'button';
  pill.innerHTML = '<span class="dot"></span><span class="lbl">Đăng nhập · Lưu Cloud</span>';
  document.body.appendChild(pill);

  var backdrop = document.createElement('div');
  backdrop.id = 'cat-auth-backdrop';
  backdrop.innerHTML = '<div class="cat-auth-card" id="cat-auth-card"></div>';
  document.body.appendChild(backdrop);

  function updatePill() {
    if (state.user) {
      pill.classList.add('logged-in');
      pill.querySelector('.lbl').textContent = conflict ? '⚠ Tải lại Cloud' : '☁ ' + (state.user.displayName || state.user.username);
    } else {
      pill.classList.remove('logged-in');
      pill.querySelector('.lbl').textContent = '☁ Đăng nhập';
    }
  }

  function openModal() {
    renderModal();
    backdrop.classList.add('open');
  }

  function closeModal() {
    backdrop.classList.remove('open');
  }

  function setMsg(text, isErr) {
    var el = document.getElementById('cat-auth-msg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'cat-auth-msg ' + (text ? (isErr ? 'err' : 'ok') : '');
  }

  function syncUp(force) {
    if (conflict) {
      markConflict();
      return Promise.resolve(false);
    }
    if (!state.user || state.syncing || pulling || revision === null) return Promise.resolve(false);
    if (!window.__V46_BRIDGE__) return Promise.resolve(false);
    if (force && !window.__V46_BRIDGE__.saveLocal()) {
      markConflict();
      return Promise.resolve(false);
    }
    var raw = '';
    try { raw = localStorage.getItem(SAVE_KEY) || ''; } catch (_) {}
    if (!raw) return Promise.resolve(false);
    var h = quickHash(raw);
    if (!force && h === state.lastUploadedHash) return Promise.resolve(false);

    state.syncing = true;
    var parsed;
    try { parsed = JSON.parse(raw); } catch (_) { state.syncing = false; return Promise.resolve(false); }

    return apiFetch('/api/save', {
      method: 'PUT',
      keepalive: document.hidden && raw.length < 30000,
      body: JSON.stringify({ save: parsed, userId: state.user.id, baseRevision: revision })
    })
      .then(function (data) {
        remember(data.updatedAt);
        state.lastUploadedHash = h;
        state.lastSyncedAt = data.updatedAt || Date.now();
        updatePill();
        if (backdrop.classList.contains('open')) renderModal();
        return true;
      })
      .catch(function (error) {
        if (error.status === 409 || error.status === 401) markConflict();
        else setMsg(error.message, true);
        return false;
      })
      .finally(function () { state.syncing = false; });
  }

  function pullCloudAndReload() {
    if (state.syncing || pulling) return Promise.reject(new Error('Đang đồng bộ, vui lòng thử lại.'));
    pulling = true;
    revision = null;
    return apiFetch('/api/save', { method: 'GET' }).then(function (res) {
      if (res.userId !== state.user.id) throw new Error('Tài khoản đã thay đổi. Hãy tải lại trang.');
      if (res && res.save) {
        if (!window.__V46_BRIDGE__?.validSave(res.save)) throw new Error('Bản Cloud không tương thích, đã giữ tiến độ trên máy.');
        var previous = localStorage.getItem(SAVE_KEY);
        if (previous) localStorage.setItem(SAVE_KEY + '.beforePull', previous);
        localStorage.removeItem(SAVE_KEY + '.staged');
        localStorage.setItem(SAVE_KEY, JSON.stringify(res.save));
        localStorage.setItem(SAVE_KEY + '.backup', JSON.stringify(res.save));
        remember(res.updatedAt);
        revision = null;
        location.reload();
      } else {
        pulling = false;
        remember(0);
        // Brand-new cloud account: upload current guest progress immediately
        return syncUp(true).then(function () {
          closeModal();
        });
      }
    }).catch(function (error) {
      markConflict();
      throw error;
    }).finally(function () { pulling = false; });
  }

  function renderModal() {
    var card = document.getElementById('cat-auth-card');
    var clockSynced = window.CatServerClock && window.CatServerClock.isSynced();
    var clockBadge = clockSynced
      ? '🛡 Giờ chuẩn máy chủ: Đang bật (chống hack giờ)'
      : '⏱ Giờ cục bộ (offline)';

    if (state.user) {
      card.innerHTML =
        '<div class="cat-auth-head">' +
          '<div class="cat-auth-title">☁ Tài Khoản & Lưu Trữ</div>' +
          '<button class="cat-auth-close" id="cat-auth-close">✕</button>' +
        '</div>' +
        '<div class="cat-auth-status-box">' +
          '<div><b>Người chơi:</b> ' + String(state.user.displayName || state.user.username).replace(/</g, '&lt;') + ' (<code>@' + String(state.user.username).replace(/</g, '&lt;') + '</code>)</div>' +
          '<div><b>Đồng bộ gần nhất:</b> ' + fmtTime(state.lastSyncedAt) + '</div>' +
          '<div>' + clockBadge + '</div>' +
        '</div>' +
        '<div class="cat-auth-msg" id="cat-auth-msg"></div>' +
        '<button class="cat-auth-btn primary" id="cat-sync-now">☁ Lưu Lên Server Ngay</button>' +
        '<button class="cat-auth-btn secondary" id="cat-pull-now">⬇ Tải Bản Lưu Mới Nhất Từ Server</button>' +
        '<button class="cat-auth-btn danger" id="cat-logout-btn">Đăng Xuất</button>';

      document.getElementById('cat-auth-close').onclick = closeModal;
      document.getElementById('cat-sync-now').onclick = function () {
        setMsg('Đang lưu lên server...', false);
        syncUp(true).then(function (ok) {
          if (ok) setMsg('✅ Đã lưu tiến độ lên máy chủ!', false);
        });
      };
      document.getElementById('cat-pull-now').onclick = function () {
        if (!confirm('Thay tiến độ trên máy bằng bản Cloud? Bản cũ sẽ được sao lưu trên máy.')) return;
        setMsg('Đang tải tiến độ từ server...', false);
        pullCloudAndReload().catch(function (e) { setMsg(e.message, true); });
      };
      document.getElementById('cat-logout-btn').onclick = function () {
        if (state.syncing || pulling) return;
        syncUp(true).then(function (ok) {
          if (!ok && !confirm('Chưa lưu được lên Cloud. Vẫn đăng xuất?')) return;
          revision = null;
          apiFetch('/api/auth/logout', { method: 'POST' }).catch(function () {}).finally(function () {
            setToken('');
            state.user = null;
            updatePill();
            closeModal();
          });
        });
      };
      return;
    }

    var isReg = state.mode === 'register';
    card.innerHTML =
      '<div class="cat-auth-head">' +
        '<div class="cat-auth-title">🐱 Đế Chế Kho Vận · Cloud Save</div>' +
        '<button class="cat-auth-close" id="cat-auth-close">✕</button>' +
      '</div>' +
      '<div class="cat-auth-tabs">' +
        '<button class="cat-auth-tab ' + (!isReg ? 'active' : '') + '" id="cat-tab-login">Đăng Nhập</button>' +
        '<button class="cat-auth-tab ' + (isReg ? 'active' : '') + '" id="cat-tab-reg">Đăng Ký</button>' +
      '</div>' +
      '<form id="cat-auth-form">' +
        '<div class="cat-auth-field">' +
          '<label>Tên đăng nhập (3–24 ký tự)</label>' +
          '<input id="cat-in-user" type="text" autocomplete="username" placeholder="vd: meotrum99" required />' +
        '</div>' +
        (isReg ? (
          '<div class="cat-auth-field">' +
            '<label>Tên hiển thị</label>' +
            '<input id="cat-in-name" type="text" placeholder="vd: Ông Trùm Mèo" />' +
          '</div>'
        ) : '') +
        '<div class="cat-auth-field">' +
          '<label>Mật khẩu (tối thiểu 6 ký tự)</label>' +
          '<input id="cat-in-pass" type="password" autocomplete="' + (isReg ? 'new-password' : 'current-password') + '" placeholder="••••••" required />' +
        '</div>' +
        '<div class="cat-auth-msg" id="cat-auth-msg"></div>' +
        '<button type="submit" class="cat-auth-btn primary">' + (isReg ? 'Tạo Tài Khoản & Lưu Tiến Độ' : 'Đăng Nhập & Tải Tiến Độ') + '</button>' +
        '<button type="button" class="cat-auth-btn secondary" id="cat-guest-btn">Chơi Ngay (Khách)</button>' +
      '</form>' +
      '<div style="font-size:11px;color:#785a46;text-align:center;margin-top:10px;">' + clockBadge + '</div>';

    document.getElementById('cat-auth-close').onclick = closeModal;
    document.getElementById('cat-guest-btn').onclick = closeModal;
    document.getElementById('cat-tab-login').onclick = function () { state.mode = 'login'; renderModal(); };
    document.getElementById('cat-tab-reg').onclick = function () { state.mode = 'register'; renderModal(); };

    document.getElementById('cat-auth-form').onsubmit = function (ev) {
      ev.preventDefault();
      if (authenticating) return;
      var username = document.getElementById('cat-in-user').value.trim();
      var password = document.getElementById('cat-in-pass').value;
      var displayNameEl = document.getElementById('cat-in-name');
      var displayName = displayNameEl ? displayNameEl.value.trim() : username;

      setMsg(isReg ? 'Đang tạo tài khoản...' : 'Đang đăng nhập...', false);

      if (isReg && !window.__V46_BRIDGE__?.saveLocal()) {
        setMsg('Chưa thể lưu tiến độ trên máy. Hãy tải lại.', true);
        return;
      }
      var endpoint = isReg ? '/api/auth/register' : '/api/auth/login';
      var payload = isReg
        ? { username: username, password: password, displayName: displayName, initialSave: readLocalSave() }
        : { username: username, password: password };

      authenticating = true;
      apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) })
        .then(function (res) {
          if (res.token) setToken(res.token);
          state.user = res.user;
          conflict = false;
          revision = null;
          state.lastUploadedHash = null;
          if (isReg) remember(res.revision);
          updatePill();
          if (isReg) {
            state.lastSyncedAt = res.serverNow || Date.now();
            setMsg('✅ Đăng ký thành công! Đã lưu tiến độ lên Cloud.', false);
            setTimeout(closeModal, 700);
          } else {
            setMsg('✅ Đăng nhập thành công! Đang tải kho hàng...', false);
            return pullCloudAndReload();
          }
        })
        .catch(function (err) {
          setMsg(err.message || 'Thao tác thất bại.', true);
        }).finally(function () { authenticating = false; });
    };
  }

  pill.onclick = openModal;
  backdrop.onclick = function (e) {
    if (e.target === backdrop) closeModal();
  };

  // Check session on startup
  if (/^https?:$/i.test(location.protocol)) {
    apiFetch('/api/auth/me', { method: 'GET' })
      .then(function (res) {
        if (res && res.authenticated && res.user) {
          if (state.user || authenticating) return;
          state.user = res.user;
          state.lastSyncedAt = res.saveUpdatedAt || null;
          var link = JSON.parse(localStorage.getItem(linkKey) || 'null');
          if (link && link.userId === state.user.id && link.revision === (res.saveUpdatedAt || 0)) {
            revision = link.revision;
          } else if (!res.hasSave && !link) remember(0);
          else markConflict();
          updatePill();
        } else {
          updatePill();
        }
      })
      .catch(function () { updatePill(); });
  }

  window.addEventListener('storage', function (event) {
    if (state.user && event.key === linkKey) markConflict();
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
    syncNow: function () { return syncUp(true); },
    getUser: function () { return state.user; }
  };
})();
