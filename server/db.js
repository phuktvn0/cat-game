const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

let db;

function initDb(filePath) {
  const filename = path.resolve(filePath || './data/cat_warehouse.sqlite');
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  db = new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_login_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saves (
      user_id INTEGER PRIMARY KEY,
      save_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      last_server_sync_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity (
      day TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      seconds INTEGER NOT NULL, delivered INTEGER NOT NULL, upgrades INTEGER NOT NULL,
      skills INTEGER NOT NULL, claims INTEGER NOT NULL,
      PRIMARY KEY (day, user_id)
    ) WITHOUT ROWID;
  `);

  return db;
}

function getOne(sql, params = []) {
  return db.prepare(sql).get(...params);
}

function runWrite(sql, params = []) {
  return db.prepare(sql).run(...params).lastInsertRowid;
}

function findUserByUsername(username) {
  return getOne(
    'SELECT id, username, display_name, password_hash, created_at, last_login_at FROM users WHERE username = ?',
    [username]
  );
}

function findUserById(id) {
  return getOne(
    'SELECT id, username, display_name, created_at, last_login_at FROM users WHERE id = ?',
    [id]
  );
}

function createUser(username, displayName, passwordHash, nowMs) {
  const id = runWrite(
    'INSERT INTO users (username, display_name, password_hash, created_at, last_login_at) VALUES (?, ?, ?, ?, ?)',
    [username, displayName, passwordHash, nowMs, nowMs]
  );
  return findUserById(id);
}

function updateUserLastLogin(id, nowMs) {
  runWrite('UPDATE users SET last_login_at = ? WHERE id = ?', [nowMs, id]);
}

function getSaveByUserId(userId) {
  return getOne(
    'SELECT user_id, save_json, updated_at, last_server_sync_at FROM saves WHERE user_id = ?',
    [userId]
  );
}

// Compare and write in one statement, including first saves on two devices.
function upsertSave(userId, saveJson, now, base = 0) {
  const revision = Math.max(base + 1, now);
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = base === 0
      ? db.prepare('INSERT INTO saves VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING')
        .run(userId, saveJson, revision, now)
      : db.prepare(`UPDATE saves SET save_json=?, updated_at=?, last_server_sync_at=?
                    WHERE user_id=? AND updated_at=?`).run(saveJson, revision, now, userId, base);
    if (result.changes) {
      // Daily counters only. Never expose individual saves in the reporting command.
      const save = JSON.parse(saveJson);
      const start = save.journal?.today;
      if (start && save.journal.day === Math.floor((now + 25200000) / 86400000)) {
        const day = new Date(now + 25200000).toISOString().slice(0, 10);
        const delta = (value, baseline) => Math.max(0, Math.floor((value || 0) - baseline));
        db.prepare('INSERT OR REPLACE INTO activity VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(day, userId, delta(save.simTimeSec, start.seconds), delta(save.totalDelivered, start.delivered),
            delta(save.stats?.upgradesBought, start.upgrades), delta(save.stats?.skillsUsed, start.skills),
            start.claims.length + Number(save.lastDailyClaimDate === day));
      }
    }
    db.exec('COMMIT');
    return result.changes ? revision : null;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

module.exports = {
  initDb,
  findUserByUsername,
  findUserById,
  createUser,
  updateUserLastLogin,
  getSaveByUserId,
  upsertSave
};
