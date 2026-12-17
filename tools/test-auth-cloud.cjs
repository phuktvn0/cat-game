const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { loadEngine } = require('./lib/engine-logic.cjs');
const source = fs.readFileSync(__dirname + '/../public/js/auth-cloud.js', 'utf8');
const key = 'logistics_empire_save_v1';
const link = key + '.cloud';
const token = 'cat_wh_jwt_token';
const user = { id: 1, username: 'cat' };
const device = { tier: 2, totalEarned: 45 };
const cloud = { tier: 3, totalEarned: 90 };
const linked = JSON.stringify({ userId: 1, revision: 12 });

async function setup({ guest = false, save = device, put = 200, offline = false, cloudSave = cloud, putOffline = false, extra = [] } = {}) {
  const net = { putOffline, put, cloudSave, cloudRevision: 12, logoutOffline: false };
  const data = new Map([[key, JSON.stringify(save)], ...extra]);
  if (!guest) {
    data.set(link, linked);
    data.set(token, 'session');
  }
  const calls = [];
  const elements = new Map();
  const get = id => elements.get(id) || null;
  // Recreate the controls whenever the modal switches screens.
  function element(id) {
    const classes = new Set();
    return {
      id, value: '', textContent: '',
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
      addEventListener() {},
      querySelectorAll: () => [...elements.values()],
      set innerHTML(html) {
        if (id === 'cat-auth-card') {
          elements.clear();
          elements.set(id, this);
        }
        for (const [, name] of html.matchAll(/id="([^"]+)"/g)) elements.set(name, element(name));
      }
    };
  }
  const location = { protocol: 'https:', count: 0, reload() { this.count++; } };
  const window = { addEventListener() {}, __V46_BRIDGE__: {
    saveLocal: () => true, validSave: Boolean, language: () => 'en'
  } };
  async function fetch(url, options) {
    const method = options.method;
    calls.push({ method, url, body: options.body && JSON.parse(options.body) });
    let status = 200;
    let result = { ok: true };
    if (url === '/api/auth/me') result = { authenticated: !guest, user, hasSave: true, saveUpdatedAt: 12 };
    else if (url === '/api/auth/login') result = { token: 'session', user, hasSave: !!cloudSave, saveUpdatedAt: cloudSave ? 12 : null };
    else if (url === '/api/save' && method === 'GET') result = { userId: 1, save: net.cloudSave, updatedAt: net.cloudSave ? net.cloudRevision : null };
    else if (method === 'PUT') {
      if (net.putOffline) throw new TypeError('Failed to fetch');
      status = net.put;
      result = status === 200 ? { updatedAt: 13 } : { error: 'refused' };
    } else if (method === 'DELETE' && offline) throw new Error('offline');
    else if (url === '/api/auth/logout' && net.logoutOffline) throw new TypeError('Failed to fetch');
    return { status, ok: status === 200, json: async () => result };
  }
  vm.runInNewContext(source, {
    window, location, fetch, setInterval() {}, setTimeout, clearTimeout,
    document: { createElement: element, getElementById: get, body: { appendChild() {} }, addEventListener() {} },
    localStorage: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) }
  });
  await new Promise(resolve => setImmediate(resolve));
  const auth = window.CatCloudAuth;
  async function login() {
    auth.openModal();
    get('cat-in-user').value = 'cat';
    get('cat-in-pass').value = 'password';
    await get('cat-auth-form').onsubmit({ preventDefault() {} });
  }
  return { auth, data, calls, location, get, login, net };
}

async function main() {
  let t = await setup();
  assert.equal(await t.auth.syncNow(), true);
  assert.deepEqual(t.calls.at(-1), { method: 'PUT', url: '/api/save', body: { save: device, userId: 1, baseRevision: 12 } });
  console.log('PASS: linked revision');

  t = await setup({ put: 401 });
  assert.equal(await t.auth.syncNow(), false);
  assert.equal(t.auth.getUser(), null);
  assert.equal(t.auth.getStatus().sessionExpired, true);
  assert.equal(t.auth.getStatus().conflict, false);
  assert.equal(t.data.has(token), false);
  assert.equal(t.data.get(link), linked);
  assert.equal(t.data.get(key), JSON.stringify(device));
  console.log('PASS: expired session preserves progress');

  t = await setup({ put: 409 });
  await t.auth.syncNow();
  assert.equal(t.auth.getStatus().conflict, true);
  assert.equal(t.auth.getUser().id, 1);
  console.log('PASS: revision conflict');

  t = await setup();
  assert.equal(await t.auth.resetCloudSave(), true);
  assert.equal(await t.auth.syncNow(), false);
  assert.deepEqual(t.calls.slice(1).map(c => c.method + ' ' + c.url), ['DELETE /api/save']);
  console.log('PASS: reset blocks stale upload');

  t = await setup({ offline: true });
  assert.equal(await t.auth.resetCloudSave(), false);
  assert.equal(t.data.get(link), linked);
  t = await setup({ guest: true });
  const count = t.calls.length;
  assert.equal(await t.auth.resetCloudSave(), true);
  assert.equal(t.calls.length, count);
  console.log('PASS: offline and guest reset');

  t = await setup({ guest: true });
  await t.login();
  assert.equal(t.auth.getStatus().conflict, true);
  assert.equal(t.location.count, 0);
  assert.equal(t.data.get(key), JSON.stringify(device));
  const keep = t.get('cat-keep-device');
  await keep.onclick();
  assert.deepEqual(t.calls.map(c => c.method), ['GET', 'POST', 'GET']);
  await keep.onclick();
  assert.deepEqual(t.calls.slice(3).map(c => c.method + ' ' + c.url), ['DELETE /api/save', 'PUT /api/save']);
  assert.equal(t.calls.at(-1).body.baseRevision, 0);
  assert.deepEqual(t.calls.at(-1).body.save, device);
  assert.equal(t.location.count, 0);
  console.log('PASS: keep device after two taps');

  t = await setup({ guest: true, save: {} });
  await t.login();
  assert.equal(t.data.get(key + '.beforePull'), '{}');
  assert.equal(t.data.get(key), JSON.stringify(cloud));
  assert.equal(t.data.get(key + '.backup'), JSON.stringify(cloud));
  assert.equal(t.location.count, 1);
  console.log('PASS: empty device downloads once');

  // A dropped connection while uploading to an empty cloud is not a conflict:
  // the base revision stays 0 and the next sync creates the save.
  t = await setup({ guest: true, cloudSave: null, putOffline: true });
  await t.login();
  assert.equal(t.auth.getUser().id, 1);
  assert.equal(t.auth.getStatus().conflict, false);
  assert.equal(t.data.get(link), JSON.stringify({ userId: 1, revision: 0 }));
  assert.equal(t.data.get(key), JSON.stringify(device));
  t.net.putOffline = false;
  assert.equal(await t.auth.syncNow(), true);
  assert.equal(t.calls.at(-1).body.baseRevision, 0);
  console.log('PASS: offline first upload retries without a conflict');

  // Looking at the comparison screen and closing it must not block syncing.
  t = await setup();
  t.auth.openModal();
  t.get('cat-pull-now').onclick();
  assert.equal(t.auth.getStatus().conflict, true);
  for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  assert.ok(t.get('cat-keep-device'));
  t.get('cat-later').onclick();
  assert.equal(t.auth.getStatus().conflict, false);
  assert.equal(await t.auth.syncNow(), true);
  assert.equal(t.calls.at(-1).body.baseRevision, 12);
  console.log('PASS: peeking at the cloud save keeps sync running');

  // Restoring swaps the two saves on the device and never drops one.
  t = await setup();
  const older = { tier: 1, totalEarned: 7 };
  t.data.set(key + '.beforePull', JSON.stringify(older));
  t.auth.openModal();
  const restore = t.get('cat-restore');
  await restore.onclick();
  assert.equal(t.location.count, 0);
  await restore.onclick();
  assert.deepEqual(t.calls.slice(1).map(c => c.method + ' ' + c.url), ['DELETE /api/save']);
  assert.equal(t.data.get(key), JSON.stringify(older));
  assert.equal(t.data.get(key + '.backup'), JSON.stringify(older));
  assert.equal(t.data.get(key + '.beforePull'), JSON.stringify(device));
  assert.equal(t.data.get(link), JSON.stringify({ userId: 1, revision: 0 }));
  assert.equal(t.location.count, 1);
  console.log('PASS: restore swaps the two device saves');

  // The comparison screen offers a way out that touches no save.
  t = await setup({ guest: true });
  await t.login();
  const before = t.calls.length;
  await t.get('cat-logout-btn').onclick();
  assert.equal(t.auth.getUser(), null);
  assert.deepEqual(t.calls.slice(before).map(c => c.method + ' ' + c.url), ['POST /api/auth/logout']);
  assert.equal(t.data.get(key), JSON.stringify(device));
  assert.equal(t.location.count, 0);
  console.log('PASS: sign out from the comparison screen');

  // A brand-new game already holds the starting cash. Signing in there must fetch the cloud save
  // without asking, exactly as on an empty device.
  const fresh = JSON.parse(JSON.stringify(loadEngine(['ar']).ar(1797400000000)));
  assert.equal(fresh.totalDelivered, 0);
  assert.ok(fresh.totalEarned > 0, 'the engine starts with some cash');
  t = await setup({ guest: true, save: fresh });
  await t.login();
  assert.equal(t.data.get(key), JSON.stringify(cloud));
  assert.equal(t.data.get(key + '.beforePull'), JSON.stringify(fresh));
  assert.equal(t.location.count, 1);
  t = await setup({ guest: true, save: { ...fresh, totalDelivered: 3 } });
  await t.login();
  assert.equal(t.location.count, 0);
  assert.equal(t.auth.getStatus().conflict, true);
  console.log('PASS: a new game on a new device downloads the cloud save');

  // Signing out without a connection leaves the session cookie alive on the server side.
  // The next start must finish the sign-out before asking who is signed in.
  t = await setup();
  t.auth.openModal();
  t.net.logoutOffline = true;
  await t.get('cat-logout-btn').onclick();
  assert.equal(t.auth.getUser(), null);
  assert.equal(t.data.get('cat_wh_logout_pending'), '1');
  t = await setup({ guest: true, extra: [['cat_wh_logout_pending', '1']] });
  assert.deepEqual(t.calls.map(c => c.method + ' ' + c.url), ['POST /api/auth/logout', 'GET /api/auth/me']);
  assert.equal(t.data.has('cat_wh_logout_pending'), false);
  t = await setup({ guest: true, extra: [['cat_wh_logout_pending', '1']] });
  await t.login();
  assert.equal(t.data.has('cat_wh_logout_pending'), false);
  console.log('PASS: an offline sign-out is finished on the next start');

  // An upload whose answer was lost may have been stored. The 409 that follows is our own
  // write, not another device: adopt its revision and keep syncing.
  t = await setup({ putOffline: true });
  assert.equal(await t.auth.syncNow(), false);
  assert.equal(t.auth.getStatus().conflict, false);
  Object.assign(t.net, { putOffline: false, put: 409, cloudSave: device, cloudRevision: 30 });
  assert.equal(await t.auth.syncNow(), false);
  assert.equal(t.auth.getStatus().conflict, false);
  assert.equal(t.data.get(link), JSON.stringify({ userId: 1, revision: 30 }));
  t.net.put = 200;
  assert.equal(await t.auth.syncNow(), true);
  assert.equal(t.calls.at(-1).body.baseRevision, 30);
  t = await setup({ putOffline: true });
  await t.auth.syncNow();
  Object.assign(t.net, { putOffline: false, put: 409 });
  await t.auth.syncNow();
  assert.equal(t.auth.getStatus().conflict, true);
  console.log('PASS: a lost upload answer is not reported as a conflict');

  // A save the server refuses, or three failures in a row, must be visible to the player.
  t = await setup({ put: 400 });
  assert.equal(await t.auth.syncNow(), false);
  assert.equal(t.auth.getStatus().syncError, 'refused');
  t.net.put = 200;
  assert.equal(await t.auth.syncNow(), true);
  assert.equal(t.auth.getStatus().syncError, '');
  t = await setup({ putOffline: true });
  await t.auth.syncNow();
  await t.auth.syncNow();
  assert.equal(t.auth.getStatus().syncError, '');
  await t.auth.syncNow();
  assert.notEqual(t.auth.getStatus().syncError, '');
  console.log('PASS: a standing sync failure is reported');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
