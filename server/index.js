require('dotenv').config();

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { staticCompression, setHeaders, safeFile } = require('./static');

const PORT = Number(process.env.PORT) || 3000;
const DB_PATH = process.env.DB_PATH || './data/cat_warehouse.sqlite';
const COOKIE_NAME = 'cat_wh_token';
const TOKEN_TTL = '30d';

// Only development may persist a generated signing key.
function loadJwtSecret() {
  const weak = value => !value || value.trim().length < 32 ||
    value.trim() === 'dev-cat-warehouse-secret-change-in-production' || value.trim().startsWith('doi-chuoi-');
  if (!weak(process.env.JWT_SECRET)) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cần cấu hình JWT_SECRET riêng, ít nhất 32 ký tự.');
  }

  const dir = path.dirname(path.resolve(DB_PATH));
  const file = path.join(dir, '.jwt-secret');
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(file)) {
    const secret = crypto.randomBytes(48).toString('hex');
    try {
      fs.writeFileSync(file, secret, { mode: 0o600, flag: 'wx' });
      console.warn('Đã tự sinh JWT secret cho môi trường phát triển và lưu vào .jwt-secret.');
      return secret;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  const secret = fs.readFileSync(file, 'utf8').trim();
  if (weak(secret)) throw new Error('Khóa trong .jwt-secret không đủ mạnh.');
  return secret;
}

// Validate release settings once, before serving requests.
const production = process.env.NODE_ENV === 'production';
const publisher = process.env.ADSENSE_PUBLISHER_ID || '';
const adsPublisherId = /^(ca-)?pub-\d{10,}$/.test(publisher) ? publisher.replace(/^pub-/, 'ca-pub-') : '';
const adsTestMode = ['1', 'true'].includes(process.env.ADS_TEST_MODE);
const email = process.env.CONTACT_EMAIL || '';
const contactEmail = /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(email) ? email : '';
if (publisher && !adsPublisherId) console.warn('ADSENSE_PUBLISHER_ID không hợp lệ.');
if (email && !contactEmail) console.warn('CONTACT_EMAIL không hợp lệ.');
if (production) {
  if (!adsPublisherId) console.warn('Thiếu ADSENSE_PUBLISHER_ID.');
  if (!contactEmail) console.warn('Thiếu CONTACT_EMAIL.');
  if (adsTestMode) console.warn('ADS_TEST_MODE đang bật.');
}
const runtimeConfig = JSON.stringify({
  adsPublisherId, adsTestMode, contactEmail, env: production ? 'production' : 'development'
}).replaceAll('<', '\\u003c');

const JWT_SECRET = loadJwtSecret();
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 10);
const app = express();
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Only a proxy on this machine may name the client address, so a direct connection cannot
// forge X-Forwarded-For to dodge the rate limits. TRUST_PROXY overrides this (hop count or addresses).
const trustProxy = (process.env.TRUST_PROXY || '').trim();
app.set('trust proxy', !trustProxy ? 'loopback' : /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);

if (process.env.CORS_ORIGIN) {
  app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }));

}

app.use(cookieParser());
// Small bodies everywhere. The two routes that carry a save parse it after their own rate limit.
const smallBody = express.json({ limit: '16kb' });
const saveBody = express.json({ limit: '512kb' });
const saveRoutes = new Set(['PUT /api/save', 'POST /api/auth/register']);
app.use((req, res, next) => {
  if (saveRoutes.has(req.method + ' ' + req.path.toLowerCase().replace(/\/+$/, ''))) return next();
  smallBody(req, res, next);
});

// Each limiter owns its counters and expires idle keys. A null key is not counted.
function createRateLimit({ windowMs, max, keyOf, message }) {
  const attempts = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of attempts) {
      if (entry.resetAt <= now) attempts.delete(key);
    }
  }, windowMs).unref();

  const limiter = (req, res, next) => {
    const key = keyOf(req);
    if (key === null) return next();
    const now = Date.now();
    let entry = attempts.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      attempts.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ error: message || 'Quá nhiều yêu cầu, vui lòng thử lại sau 1 phút.' });
    }
    next();
  };
  limiter.forget = req => attempts.delete(keyOf(req));
  return limiter;
}

// Behind a proxy that hides the client address every player would share one counter.
let warnedSharedAddress = false;
function clientAddress(req) {
  const ip = req.ip || 'unknown';
  if (production && !warnedSharedAddress && /^(::1$|::ffff:127\.|127\.)/.test(ip)) {
    warnedSharedAddress = true;
    console.warn('Yêu cầu đến từ 127.0.0.1: reverse proxy chưa gửi X-Forwarded-For, nên giới hạn tần suất đang dùng chung cho mọi người chơi.');
  }
  return ip;
}

const authRateLimit = createRateLimit({ windowMs: 60_000, max: 30, keyOf: clientAddress });
const saveRateLimit = createRateLimit({ windowMs: 60_000, max: 30, keyOf: req => req.user.id });
// Slows password guessing against one account from many addresses. A correct login clears it.
const loginNameLimit = createRateLimit({
  windowMs: 15 * 60_000,
  max: 20,
  keyOf: req => {
    const name = String(req.body?.username || '').trim().toLowerCase();
    return /^[a-z0-9_.-]{3,24}$/.test(name) ? name : null;
  },
  message: 'Tài khoản này bị thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 15 phút.'
});

// Bcrypt reads only the first 72 bytes, and accented letters take two or three bytes each.
function passwordProblem(password) {
  if (password.length < 6) return 'Mật khẩu phải có ít nhất 6 ký tự.';
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'Mật khẩu quá dài: tối đa 72 byte (chữ có dấu tính 2–3 byte mỗi chữ).';
  }
  return '';
}

// Raised for a save the player sent that fails validation. Anything else is a server fault.
class SaveError extends Error {}

function signToken(user) {
  return jwt.sign(
    { uid: user.id, username: user.username, tv: user.token_version },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: TOKEN_TTL }
  );
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
}

function getTokenFromRequest(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

// Legacy tokens belong to version zero.
function tokenUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  } catch (_) {
    return null;
  }
  const user = db.findUserById(payload.uid);
  if (!user) return undefined;
  return (payload.tv ?? 0) === user.token_version ? user : null;
}

function requireAuth(req, res, next) {
  const token = getTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ error: 'Chưa đăng nhập.' });
  }
  try {
    const user = tokenUser(token);
    if (user === null) {
      return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.' });
    }
    if (!user) {
      return res.status(401).json({ error: 'Tài khoản không tồn tại.' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.' });
  }
}

/**
 * Sanitize & anchor save payload to authoritative server UTC time.
 * Prevents clock-forward cheating on orders, contracts, and offline earnings.
 */
function sanitizeSaveWithServerTime(rawSave, existingSaveRow, serverNow) {
  let obj = rawSave;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch (_) {
      obj = null;
    }
  }
  if (!obj || typeof obj !== 'object') {
    throw new SaveError('Dữ liệu lưu không hợp lệ.');
  }

  // Always overwrite savedAt / lastSavedAt with authoritative server UTC time
  const valid = value => Number.isFinite(value) && value >= 0;
  if (!Number.isInteger(obj.version) || obj.version < 1 || obj.version > 7 ||
      !Number.isInteger(obj.tier) || obj.tier < 1 || obj.tier > 5 ||
      ![obj.cash, obj.totalEarned, obj.totalDelivered, obj.reputation].every(valid) ||
      !['inbound', 'sorting', 'dispatch'].every(key => {
        const stage = obj.stages?.[key];
        return Number.isSafeInteger(stage?.level) && stage.level > 0 && typeof stage.hasManager === 'boolean';
      }) || !Array.isArray(obj.contracts) || obj.contracts.length > 16 ||
      !Array.isArray(obj.trucks) || obj.trucks.length > 64 ||
      !Number.isSafeInteger(obj.lastSavedAt) || obj.lastSavedAt <= 0 ||
      obj.lastSavedAt > serverNow + 60000) {
    throw new SaveError('Tiến độ hoặc thời gian lưu không hợp lệ.');
  }
  if (obj.cash > obj.totalEarned || !Number.isSafeInteger(obj.dailyStreak ?? 0) || (obj.dailyStreak ?? 0) < 0 ||
      (obj.lastDailyClaimDate && (!/^\d{4}-\d{2}-\d{2}$/.test(obj.lastDailyClaimDate) ||
        obj.lastDailyClaimDate > new Date(serverNow + 25200000).toISOString().slice(0, 10))) ||
      !Number.isSafeInteger(obj.prestigeCount ?? 0) || (obj.prestigeCount ?? 0) < 0) {
    throw new SaveError('Số dư hoặc thống kê không hợp lệ.');
  }
  if (obj.version === 7 && (!obj.quest || !obj.tutorial || !obj.stats ||
      ![obj.stats.upgradesBought, obj.stats.skillsUsed, obj.simTimeSec].every(valid))) {
    throw new SaveError('Thiếu dữ liệu nhiệm vụ hoặc thống kê.');
  }
  if (obj.equippedCards && (!Array.isArray(obj.equippedCards) ||
      obj.equippedCards.length > 3 || new Set(obj.equippedCards).size !== obj.equippedCards.length ||
      obj.equippedCards.some(id => !['inbound', 'sorting', 'dispatch', 'cold_chain', 'cat_lounge', 'fleet_garage'].includes(id)))) {
    throw new SaveError('Đội hình không hợp lệ.');
  }
  if (obj.journal) {
    const today = Math.floor((serverNow + 25200000) / 86400000);
    if (!Number.isSafeInteger(obj.journal.day) || obj.journal.day > today ||
        obj.journal.week !== obj.journal.day - (obj.journal.day + 3) % 7 ||
        !obj.journal.today || !obj.journal.weekly) {
      throw new SaveError('Ngày của sổ tay không hợp lệ.');
    }
    for (const period of [obj.journal.today, obj.journal.weekly, obj.journal.event].filter(Boolean)) {
      if (![period.delivered, period.upgrades, period.seconds, period.skills].every(valid) ||
          !Array.isArray(period.claims) || period.claims.length > 3 ||
          period.claims.some(key => !['delivered', 'upgrades', 'skills'].includes(key))) {
        throw new SaveError('Sổ tay kho không hợp lệ.');
      }
    }
  }
  for (const job of [obj.activeOrder, obj.bonusContract, ...obj.contracts]) {
    if (!job) continue;
    if (!Number.isSafeInteger(job.rewardedHours ?? 0) || (job.rewardedHours ?? 0) < 0 ||
        !valid(job.rewardCash ?? 0) || !valid(job.progress) || !valid(job.targetParcels) || job.targetParcels === 0) {
      throw new SaveError('Dữ liệu đơn hàng không hợp lệ.');
    }
    delete job._adSpeedupTrusted;
  }
  obj.lastSavedAt = obj.savedAt = serverNow;
  if (typeof obj.lastTickAt === 'number') {
    obj.lastTickAt = Math.min(obj.lastTickAt, serverNow);
  }

  // Compare like-for-like jobs. Rewarded hours are bounded, not proof of ad viewing.
  if (existingSaveRow) {
    const prev = JSON.parse(existingSaveRow.save_json);
    const elapsed = Math.max(0, (serverNow - existingSaveRow.last_server_sync_at) / 1000);
    const jobs = new Map();
    for (const job of [prev.activeOrder, prev.bonusContract, ...(prev.contracts || [])]) {
      if (job && !jobs.has(job.id)) jobs.set(job.id, job);
    }
    for (const cur of [obj.activeOrder, obj.bonusContract, ...obj.contracts]) {
      if (!cur || (cur !== obj.activeOrder && !cur.isTimed)) continue;
      const old = jobs.get(cur.id);
      if (!old) continue;
      const hours = (cur.rewardedHours ?? 0) - (old.rewardedHours ?? 0);
      const speed = cur === obj.activeOrder ? 1.5 : 1;
      if (!Number.isInteger(hours) || hours < 0 || hours > Math.ceil(cur.targetParcels / 3600) ||
          cur.targetParcels !== old.targetParcels || cur.progress > cur.targetParcels ||
          cur.progress - old.progress > elapsed * speed + 3600 * hours + 5 ||
          (cur.completed && cur.progress < cur.targetParcels)) {
        throw new SaveError('Thời gian đơn hàng không hợp lệ.');
      }
    }
  }

  return obj;
}

// ============================================================
// API ROUTES
// ============================================================

// 1. Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    version: '5.3.0',
    serverNow: Date.now()
  });
});

// 2. Authoritative Server Real-Time Clock (anti-time-cheat)
app.get('/api/time', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    serverNow: Date.now(),
    iso: new Date().toISOString()
  });
});

// 3. Register
app.post('/api/auth/register', authRateLimit, saveBody, async (req, res) => {
  try {
    const rawUser = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const displayName = String(req.body.displayName || rawUser).trim().slice(0, 32);

    if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(rawUser)) {
      return res.status(400).json({
        error: 'Tên đăng nhập phải dài 3–24 ký tự (chữ cái, số, _, ., -).'
      });
    }
    if (passwordProblem(password)) {
      return res.status(400).json({ error: passwordProblem(password) });
    }

    const existing = db.findUserByUsername(rawUser);
    if (existing) {
      return res.status(409).json({ error: 'Tên đăng nhập này đã có người sử dụng.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const now = Date.now();
    let initial;
    if (req.body.initialSave) {
      try {
        initial = sanitizeSaveWithServerTime(req.body.initialSave, null, now);
      } catch (error) {
        if (!(error instanceof SaveError)) throw error;
        return res.status(400).json({ error: error.message });
      }
    }
    const user = db.createUser(rawUser, displayName || rawUser, passwordHash, now);
    const revision = initial ? db.upsertSave(user.id, JSON.stringify(initial), now) : 0;

    const token = signToken(user);
    setAuthCookie(res, token);

    res.status(201).json({
      revision,
      ok: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name
      },
      serverNow: now
    });
  } catch (err) {
    if (err.errcode === 2067) return res.status(409).json({ error: 'Tên đăng nhập đã được sử dụng.' });
    console.error('[register]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi đăng ký.' });
  }
});

// 4. Login
app.post('/api/auth/login', authRateLimit, loginNameLimit, async (req, res) => {
  try {
    const rawUser = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (!rawUser || !password) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
    }

    const user = db.findUserByUsername(rawUser);
    const valid = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !valid || db.findUserById(user.id)?.token_version !== user.token_version) {
      return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }

    loginNameLimit.forget(req);
    const now = Date.now();
    db.updateUserLastLogin(user.id, now);
    const token = signToken(user);
    setAuthCookie(res, token);

    const saveRow = db.getSaveByUserId(user.id);
    res.json({
      ok: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name
      },
      hasSave: Boolean(saveRow),
      saveUpdatedAt: saveRow ? saveRow.updated_at : null,
      serverNow: now
    });
  } catch (err) {
    console.error('[login]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi đăng nhập.' });
  }
});

// Change password and issue a replacement session.
app.post('/api/auth/password', requireAuth, authRateLimit, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || passwordProblem(newPassword)) {
      return res.status(400).json({ error: typeof newPassword === 'string' ? passwordProblem(newPassword) : 'Thiếu mật khẩu mới.' });
    }
    const user = req.user;
    if (typeof currentPassword !== 'string' || !await bcrypt.compare(currentPassword, db.getPasswordHash(user.id))) {
      return res.status(401).json({ error: 'Mật khẩu hiện tại không đúng.' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    const version = db.changePassword(user.id, hash, user.token_version);
    if (version === null) return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.' });
    const token = signToken({ ...user, token_version: version });
    setAuthCookie(res, token);
    res.json({ ok: true, token, serverNow: Date.now() });
  } catch (err) {
    console.error('[password]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi đổi mật khẩu.' });
  }
});

// Delete the account only if its session is still current.
app.delete('/api/auth/account', requireAuth, authRateLimit, async (req, res) => {
  try {
    const password = req.body?.password;
    const user = req.user;
    if (typeof password !== 'string' || !await bcrypt.compare(password, db.getPasswordHash(user.id))) {
      return res.status(401).json({ error: 'Mật khẩu không đúng.' });
    }
    if (!db.deleteUser(user.id, user.token_version)) {
      return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.' });
    }
    res.clearCookie(COOKIE_NAME);
    res.json({ ok: true, serverNow: Date.now() });
  } catch (err) {
    console.error('[account]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi xoá tài khoản.' });
  }
});

// 5. Logout
app.post('/api/auth/logout', (req, res) => {
  if (req.body?.all === true) {
    const token = getTokenFromRequest(req);
    const user = token && tokenUser(token);
    if (user) db.bumpTokenVersion(user.id);
  }
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true, serverNow: Date.now() });
});

// 6. Current User
app.get('/api/auth/me', (req, res) => {
  const token = getTokenFromRequest(req);
  const now = Date.now();
  if (!token) {
    return res.json({ authenticated: false, user: null, serverNow: now });
  }
  try {
    const user = tokenUser(token);
    if (!user) {
      return res.json({ authenticated: false, user: null, serverNow: now });
    }
    const saveRow = db.getSaveByUserId(user.id);
    res.json({
      authenticated: true,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name
      },
      hasSave: Boolean(saveRow),
      saveUpdatedAt: saveRow ? saveRow.updated_at : null,
      serverNow: now
    });
  } catch (_) {
    res.json({ authenticated: false, user: null, serverNow: now });
  }
});

// 7. Load Cloud Save
app.get('/api/save', requireAuth, (req, res) => {
  const now = Date.now();
  const row = db.getSaveByUserId(req.user.id);
  if (!row) {
    return res.json({ ok: true, userId: req.user.id, save: null, serverNow: now, realOfflineSec: 0 });
  }
  try {
    const parsed = JSON.parse(row.save_json);
    // Guarantee savedAt matches authoritative server sync timestamp
    parsed.lastSavedAt = parsed.savedAt = row.last_server_sync_at;
    const realOfflineSec = Math.max(0, Math.floor((now - row.last_server_sync_at) / 1000));
    res.json({
      ok: true,
      userId: req.user.id,
      save: parsed,
      updatedAt: row.updated_at,
      serverNow: now,
      realOfflineSec
    });
  } catch (err) {
    res.status(500).json({ error: 'Dữ liệu lưu trên máy chủ bị lỗi.' });
  }
});

// 8. Save Cloud Progress (with server-time anti-cheat validation)
app.put('/api/save', requireAuth, saveRateLimit, saveBody, (req, res) => {
  try {
    const rawSave = req.body && req.body.save;
    if (!rawSave) {
      return res.status(400).json({ error: 'Thiếu dữ liệu save.' });
    }
    const now = Date.now();
    const existing = db.getSaveByUserId(req.user.id);
    const { baseRevision, userId } = req.body;
    const conflict = () => res.status(409).json({ error: 'Bản Cloud đã thay đổi. Hãy tải lại trước khi lưu.' });
    if (userId !== req.user.id || baseRevision !== (existing?.updated_at ?? 0)) return conflict();
    const cleanSave = sanitizeSaveWithServerTime(rawSave, existing, now);
    if (existing) {
      const previous = JSON.parse(existing.save_json);
      if (['totalEarned', 'totalDelivered', 'dailyStreak', 'prestigeCount'].some(key =>
        (cleanSave[key] ?? 0) < (previous[key] ?? 0))) return conflict();
      const elapsedDays = Math.floor((now + 25200000) / 86400000) -
        Math.floor((existing.last_server_sync_at + 25200000) / 86400000);
      const claimedToday = previous.lastDailyClaimDate === new Date(existing.last_server_sync_at + 25200000).toISOString().slice(0, 10);
      if ((cleanSave.dailyStreak ?? 0) - (previous.dailyStreak ?? 0) > elapsedDays + Number(!claimedToday) ||
          (cleanSave.lastDailyClaimDate || '') < (previous.lastDailyClaimDate || '')) return conflict();
      const delta = cleanSave.totalEarned - previous.totalEarned;
      if (cleanSave.prestigeCount === previous.prestigeCount &&
          cleanSave.cash - previous.cash > delta + Math.max(1, cleanSave.totalEarned * Number.EPSILON * 16)) {
        return res.status(400).json({ error: 'Số dư không khớp doanh thu.' });
      }
      for (const [period, key] of [['today', 'day'], ['weekly', 'week'], ['event', 'week']]) {
        const old = previous.journal;
        const next = cleanSave.journal;
        if (!old?.[period]) continue;
        if (!next || next[key] < old[key] || (old[key] === next[key] &&
            old[period].claims.some(claim => !next[period]?.claims.includes(claim)))) return conflict();
      }
    }
    const revision = db.upsertSave(req.user.id, JSON.stringify(cleanSave), now, baseRevision);
    if (!revision) return conflict();
    res.json({
      ok: true,
      updatedAt: revision,
      serverNow: now
    });
  } catch (err) {
    if (err instanceof SaveError) return res.status(400).json({ error: err.message });
    console.error('[save]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi lưu tiến độ.' });
  }
});

// Reset cloud progress without deleting activity.
app.delete('/api/save', requireAuth, saveRateLimit, (req, res) => {
  db.deleteSave(req.user.id);
  res.json({ ok: true, serverNow: Date.now() });
});

// Anonymous daily funnel counters.
const funnelEvents = new Set([
  'session_start', 'prologue_done', 'tutorial_done', 'first_manager', 'first_prestige',
  ...Array.from({ length: 5 }, (_, i) => 'tutorial_step_' + (i + 1)),
  ...Array.from({ length: 30 }, (_, i) => 'quest_' + (i + 1)),
  'tier_2', 'tier_3', 'tier_4', 'tier_5', 'ad_request', 'ad_complete', 'ad_cancel',
  'return_d1', 'return_d3', 'return_d7', 'return_d30', 'pwa_install'
]);
const eventRateLimit = createRateLimit({ windowMs: 60_000, max: 120, keyOf: clientAddress });
app.post('/api/event', eventRateLimit, (req, res) => {
  const name = req.body?.name;
  if (!funnelEvents.has(name)) return res.status(400).json({ error: 'Sự kiện không hợp lệ.' });
  db.countEvent(new Date(Date.now() + 25200000).toISOString().slice(0, 10), name);
  res.status(204).end();
});

// Serve release configuration before static files.
const publicDir = path.join(__dirname, '..', 'public');
app.get('/js/runtime-config.js', (req, res) => {
  res.set('Cache-Control', 'no-cache').type('application/javascript');
  res.send(`window.CAT_RUNTIME_CONFIG = Object.freeze(${runtimeConfig});`);
});

app.get('/ads.txt', (req, res) => {
  res.set('Cache-Control', 'no-cache').type('text/plain');
  if (!adsPublisherId) return res.status(404).send('ads.txt chưa được cấu hình');
  res.send(`google.com, ${adsPublisherId.slice(3)}, DIRECT, f08c47fec0942fa0\n`);
});

const contactHtml = contactEmail
  ? contactEmail.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
  : 'chưa cấu hình (đặt CONTACT_EMAIL trong .env)';
for (const page of ['privacy.html', 'about.html', 'licenses.html']) {
  app.get('/' + page, async (req, res, next) => {
    const file = path.join(publicDir, page);
    try {
      if (!await safeFile(publicDir, file)) return next();
      const html = await fs.promises.readFile(file, 'utf8');
      res.set('Cache-Control', 'no-cache').type('text/html');
      res.send(html.replaceAll('{{CONTACT_EMAIL}}', () => contactHtml));
    } catch (error) {
      next(error.code === 'ENOENT' ? undefined : error);
    }
  });
}

app.use(staticCompression(publicDir));
app.use(express.static(publicDir, {
  etag: true,
  setHeaders
}));

// Fallback to index.html
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint không tồn tại.' });
  }
  // A missing asset must fail loudly instead of answering 200 with the game page.
  if (path.extname(req.path)) return res.sendStatus(404);
  res.set('Cache-Control', 'no-cache');
  const file = path.join(publicDir, 'index.html');
  safeFile(publicDir, file).then(safe => {
    if (!safe) return res.sendStatus(404);
    res.sendFile(file);
  }).catch(next);
});

// Body parser and file errors answer in the API's own shape, without a stack trace.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('[server]', err);
  if (!req.path.startsWith('/api/')) return res.sendStatus(status);
  res.status(status).json({
    error: status === 413 ? 'Dữ liệu gửi lên quá lớn.' : status < 500 ? 'Yêu cầu không hợp lệ.' : 'Lỗi máy chủ.'
  });
});

async function start() {
  await db.initDb(DB_PATH);
  // HOST=127.0.0.1 keeps the port private when a reverse proxy runs on the same machine.
  const host = (process.env.HOST || '').trim();
  app.listen(...(host ? [PORT, host] : [PORT]), () => {
    console.log(`\n🐱 Đế Chế Kho Vận V5.3 Server đang chạy tại: http://localhost:${PORT}`);
    console.log(`   - API giờ máy chủ: http://localhost:${PORT}/api/time`);
    console.log(`   - API Tài khoản & Cloud Save:          http://localhost:${PORT}/api/auth/me\n`);
  });
}

start().catch((err) => {
  console.error('Không thể khởi động server:', err);
  process.exit(1);
});
