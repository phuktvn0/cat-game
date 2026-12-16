const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '../public');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pass = name => console.log('PASS: ' + name);

// Isolate Date overrides, storage and timers for each page load.
function load(file, overrides = {}) {
  const storage = new Map();
  const page = {
    location: { protocol: 'https:', hostname: 'example.com' },
    navigator: {}, addEventListener() {},
    document: { addEventListener() {} },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    setTimeout, clearTimeout, performance,
    setInterval(fn) { page.scan = fn; },
    ...overrides
  };
  page.window = page;
  vm.runInNewContext(read('js/' + file + '.js'), page, { filename: file });
  return page;
}

async function main() {
  const off = load('ads-config').CatWarehouseAds;
  assert.equal(off.isSupported(), false);
  assert.equal(off.mode(), 'off');
  assert.equal(await off.showRewarded(), false);
  pass('ads off by default');

  const local = load('ads-config', { location: { protocol: 'http:', hostname: 'localhost' } }).CatWarehouseAds;
  assert.equal(local.mode(), 'simulated');
  assert.equal(local.isSupported(), true);
  pass('localhost simulation');

  const test = load('ads-config', { CAT_RUNTIME_CONFIG: { adsTestMode: true } });
  assert.equal(test.CatWarehouseAds.mode(), 'simulated');
  pass('explicit simulation');

  let script;
  const events = [];
  const options = {
    CAT_RUNTIME_CONFIG: { adsPublisherId: 'ca-pub-1234567890123456' },
    CatFunnel: { track: name => events.push(name) },
    document: {
      createElement: () => ({ setAttribute(key, value) { this[key] = value; } }),
      head: { appendChild(node) { script = node; } }
    }
  };
  const page = load('ads-config', options);
  const ads = page.CatWarehouseAds;
  assert.equal(ads.mode(), 'live');
  assert.equal(script['data-adbreak-test'], undefined);
  assert.equal(ads.isSupported(), false);
  assert.equal(await ads.showRewarded(), false);
  script.onload();
  assert.equal(ads.isSupported(), true);
  page.adBreak = callbacks => callbacks.adViewed();
  assert.equal(await ads.showRewarded(), true);
  assert.deepEqual(events, ['ad_request', 'ad_cancel', 'ad_request', 'ad_complete']);
  script.onerror();
  assert.equal(ads.isSupported(), false);
  options.CAT_RUNTIME_CONFIG.adsTestMode = true;
  assert.equal(load('ads-config', options).CatWarehouseAds.mode(), 'google-test');
  assert.equal(script['data-adbreak-test'], 'on');
  pass('Google ads readiness and rewards');

  const withPub = () => ({ ...options, CAT_RUNTIME_CONFIG: { adsPublisherId: 'ca-pub-1234567890123456' } });
  assert.equal(load('ads-config', { ...withPub(), location: { protocol: 'http:', hostname: 'localhost' } })
    .CatWarehouseAds.mode(), 'google-test');
  assert.equal(load('ads-config', { ...withPub(), CAT_ADS_CONFIG: { testMode: true } }).CatWarehouseAds.mode(), 'google-test');
  assert.equal(load('ads-config', { ...withPub(), location: { protocol: 'file:', hostname: '' } })
    .CatWarehouseAds.mode(), 'simulated');
  assert.equal(load('ads-config', { CAT_ADS_CONFIG: { testMode: true } }).CatWarehouseAds.mode(), 'simulated');
  pass('publisher id never serves live ads on a development host');

  const serverNow = Date.now() - 3600000;
  const key = 'logistics_empire_save_v1';
  const clock = load('server-clock', {
    fetch: async () => ({ ok: true, json: async () => ({ serverNow }) })
  });
  clock.localStorage.setItem(key, JSON.stringify({ lastSavedAt: Date.now() }));
  await clock.CatServerClock.ready;
  assert.equal(clock.CatServerClock.isSynced(), true);
  assert.ok(Math.abs(clock.CatServerClock.now() - serverNow) < 1000);
  const save = JSON.parse(clock.localStorage.getItem(key));
  assert.ok(Math.abs(save.lastSavedAt - serverNow) < 1000);
  assert.equal(save.savedAt, save.lastSavedAt);
  const start = performance.now();
  const stalled = load('server-clock', { fetch: () => new Promise(() => {}) });
  const deadline = setTimeout(() => assert.fail('clock timeout'), 2000);
  await stalled.CatServerClock.ready;
  clearTimeout(deadline);
  assert.ok(performance.now() - start >= 1490 && performance.now() - start < 2000);
  assert.equal(stalled.CatServerClock.isSynced(), false);
  pass('clock sync, save clamp and timeout');

  const late = load('server-clock', {
    fetch: () => new Promise(resolve => setTimeout(() => resolve({ ok: true, json: async () => ({ serverNow }) }), 1700))
  });
  const untouched = JSON.stringify({ lastSavedAt: Date.now() + 86400000 });
  late.localStorage.setItem(key, untouched);
  await late.CatServerClock.ready;
  assert.equal(late.CatServerClock.isSynced(), false);
  await new Promise(resolve => setTimeout(resolve, 400));
  assert.equal(late.CatServerClock.isSynced(), true);
  assert.equal(late.localStorage.getItem(key), untouched);
  pass('late clock answer syncs without rewriting the save');

  const calls = [];
  const funnel = {
    fetch: (url, init) => calls.push({ url, ...init }),
    __V46_BRIDGE__: { getState: () => ({ tier: 2, quest: { currentIndex: 10 } }) }
  };
  const client = load('funnel', funnel);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/event');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].credentials, 'omit');
  assert.equal(calls[0].body, '{"name":"session_start"}');
  client.scan();
  assert.equal(calls.filter(c => c.body.includes('quest_')).length, 5);
  client.scan();
  assert.equal(calls.filter(c => c.body.includes('tier_2')).length, 1);
  calls.length = 0;
  for (const navigator of [{ doNotTrack: '1' }, { globalPrivacyControl: true }]) {
    await load('funnel', { ...funnel, navigator }).CatFunnel.track('session_start');
  }
  assert.equal(calls.length, 0);
  pass('anonymous funnel and privacy controls');

  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(manifest.icons.map(icon => icon.src), ['/icon-192.png', '/icon-512.png']);
  for (const icon of manifest.icons) assert.ok(fs.existsSync(path.join(root, icon.src)));
  for (const file of ['sw.js', 'js/pwa.js', 'js/funnel.js']) {
    execFileSync(process.execPath, ['--check', path.join(root, file)]);
  }
  pass('manifest, icons and syntax');

  const html = read('index.html');
  assert.match(html, /js\/runtime-config\.js[\s\S]*js\/ads-config\.js/);
  assert.doesNotMatch(html, /third-party-notices/);
  assert.match(html, /rel="manifest"/);
  for (const file of ['privacy.html', 'about.html', 'licenses.html']) {
    const body = read(file);
    if (file !== 'licenses.html') assert.ok(body.includes('{{CONTACT_EMAIL}}'));
    assert.doesNotMatch(body, /chống gian lận/i);
    assert.match(body, /<section lang="vi">[\s\S]*<section lang="en">/);
  }
  pass('index and legal pages');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
