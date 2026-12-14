require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-cat-warehouse-secret-change-in-production';
const DB_PATH = process.env.DB_PATH || './data/cat_warehouse.sqlite';
const COOKIE_NAME = 'cat_wh_token';
const TOKEN_TTL = '30d';

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET.startsWith('doi-chuoi-'))) {
  throw new Error('Cần cấu hình JWT_SECRET riêng, ít nhất 32 ký tự.');
}
const app = express();
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Trust reverse proxy (Nginx / Cloudflare) for secure cookies
app.set('trust proxy', 1);

if (process.env.CORS_ORIGIN) {
  app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }));

}

app.use(cookieParser());
app.use(express.json({ limit: '4mb' }));

// Simple in-memory rate limiter for auth routes
const authAttempts = new Map();
function authRateLimit(req, res, next) {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const entry = authAttempts.get(ip) || { count: 0, resetAt: now + 60_000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60_000;
  }
  entry.count += 1;
  authAttempts.set(ip, entry);
  if (entry.count > 30) {
    return res.status(429).json({ error: 'Quá nhiều yêu cầu, vui lòng thử lại sau 1 phút.' });
  }
  next();
}

function signToken(user) {
  return jwt.sign(
    { uid: user.id, username: user.username },
    JWT_SECRET,
    { expiresIn: TOKEN_TTL }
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

function requireAuth(req, res, next) {
  const token = getTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ error: 'Chưa đăng nhập.' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.findUserById(payload.uid);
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
    obj = JSON.parse(obj);
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('Dữ liệu lưu không hợp lệ.');
  }

  // Always overwrite savedAt / lastSavedAt with authoritative server UTC time
  const valid = value => Number.isFinite(value) && value >= 0;
  if (!Number.isInteger(obj.version) || obj.version < 1 || obj.version > 7 ||
      !Number.isInteger(obj.tier) || obj.tier < 1 || obj.tier > 5 ||
      ![obj.cash, obj.totalEarned, obj.totalDelivered, obj.reputation].every(valid) ||
      !['inbound', 'sorting', 'dispatch'].every(key => {
        const stage = obj.stages?.[key];
        return Number.isSafeInteger(stage?.level) && stage.level > 0 && typeof stage.hasManager === 'boolean';
      }) || !Array.isArray(obj.contracts) || !Array.isArray(obj.trucks) ||
      !Number.isSafeInteger(obj.lastSavedAt) || obj.lastSavedAt <= 0 ||
      obj.lastSavedAt > serverNow + 60000) {
    throw new Error('Tiến độ hoặc thời gian lưu không hợp lệ.');
  }
  if (obj.cash > obj.totalEarned || !Number.isSafeInteger(obj.dailyStreak ?? 0) || (obj.dailyStreak ?? 0) < 0 ||
      (obj.lastDailyClaimDate && (!/^\d{4}-\d{2}-\d{2}$/.test(obj.lastDailyClaimDate) ||
        obj.lastDailyClaimDate > new Date(serverNow + 25200000).toISOString().slice(0, 10))) ||
      !Number.isSafeInteger(obj.prestigeCount ?? 0) || (obj.prestigeCount ?? 0) < 0) {
    throw new Error('Số dư hoặc thống kê không hợp lệ.');
  }
  if (obj.version === 7 && (!obj.quest || !obj.tutorial || !obj.stats ||
      ![obj.stats.upgradesBought, obj.stats.skillsUsed, obj.simTimeSec].every(valid))) {
    throw new Error('Thiếu dữ liệu nhiệm vụ hoặc thống kê.');
  }
  if (obj.equippedCards && (!Array.isArray(obj.equippedCards) ||
      obj.equippedCards.length > 3 || new Set(obj.equippedCards).size !== obj.equippedCards.length ||
      obj.equippedCards.some(id => !['inbound', 'sorting', 'dispatch', 'cold_chain', 'cat_lounge', 'fleet_garage'].includes(id)))) {
    throw new Error('Đội hình không hợp lệ.');
  }
  if (obj.journal) {
    const today = Math.floor((serverNow + 25200000) / 86400000);
    if (!Number.isSafeInteger(obj.journal.day) || obj.journal.day > today ||
        obj.journal.week !== obj.journal.day - (obj.journal.day + 3) % 7 ||
        !obj.journal.today || !obj.journal.weekly) {
      throw new Error('Ngày của sổ tay không hợp lệ.');
    }
    for (const period of [obj.journal.today, obj.journal.weekly, obj.journal.event].filter(Boolean)) {
      if (![period.delivered, period.upgrades, period.seconds, period.skills].every(valid) ||
          !Array.isArray(period.claims) || period.claims.length > 3 ||
          period.claims.some(key => !['delivered', 'upgrades', 'skills'].includes(key))) {
        throw new Error('Sổ tay kho không hợp lệ.');
      }
    }
  }
  for (const job of [obj.activeOrder, obj.bonusContract, ...obj.contracts]) {
    if (!job) continue;
    if (!Number.isSafeInteger(job.rewardedHours ?? 0) || (job.rewardedHours ?? 0) < 0 ||
        !valid(job.rewardCash ?? 0) || !valid(job.progress) || !valid(job.targetParcels) || job.targetParcels === 0) {
      throw new Error('Dữ liệu đơn hàng không hợp lệ.');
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
    const jobs = [prev.activeOrder, prev.bonusContract, ...(prev.contracts || [])].filter(Boolean);
    for (const cur of [obj.activeOrder, obj.bonusContract, ...obj.contracts]) {
      if (!cur || (cur !== obj.activeOrder && !cur.isTimed)) continue;
      const old = jobs.find(job => job.id === cur.id);
      if (!old) continue;
      const hours = (cur.rewardedHours ?? 0) - (old.rewardedHours ?? 0);
      const speed = cur === obj.activeOrder ? 1.5 : 1;
      if (!Number.isInteger(hours) || hours < 0 || hours > Math.ceil(cur.targetParcels / 3600) ||
          cur.targetParcels !== old.targetParcels || cur.progress > cur.targetParcels ||
          cur.progress - old.progress > elapsed * speed + 3600 * hours + 5 ||
          (cur.completed && cur.progress < cur.targetParcels)) {
        throw new Error('Thời gian đơn hàng không hợp lệ.');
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
app.post('/api/auth/register', authRateLimit, async (req, res) => {
  try {
    const rawUser = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const displayName = String(req.body.displayName || rawUser).trim().slice(0, 32);

    if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(rawUser)) {
      return res.status(400).json({
        error: 'Tên đăng nhập phải dài 3–24 ký tự (chữ cái, số, _, ., -).'
      });
    }
    if (password.length < 6 || password.length > 72) {
      return res.status(400).json({
        error: 'Mật khẩu phải từ 6 đến 72 ký tự.'
      });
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
app.post('/api/auth/login', authRateLimit, async (req, res) => {
  try {
    const rawUser = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (!rawUser || !password) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
    }

    const user = db.findUserByUsername(rawUser);
    if (!user) {
      return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }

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

// 5. Logout
app.post('/api/auth/logout', (req, res) => {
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
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.findUserById(payload.uid);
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
app.put('/api/save', requireAuth, (req, res) => {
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
    console.error('[save]', err);
    res.status(400).json({ error: err.message || 'Không thể lưu tiến độ.' });
  }
});

// Serve static unbuilt frontend files
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir, {
  etag: true,
  maxAge: 0
}));

// Fallback to index.html
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint không tồn tại.' });
  }
  res.sendFile(path.join(publicDir, 'index.html'));
});

async function start() {
  await db.initDb(DB_PATH);
  app.listen(PORT, () => {
    console.log(`\n🐱 Đế Chế Kho Vận V5.3 Server đang chạy tại: http://localhost:${PORT}`);
    console.log(`   - API Thời gian thực (chống hack giờ): http://localhost:${PORT}/api/time`);
    console.log(`   - API Tài khoản & Cloud Save:          http://localhost:${PORT}/api/auth/me\n`);
  });
}

start().catch((err) => {
  console.error('Không thể khởi động server:', err);
  process.exit(1);
});
