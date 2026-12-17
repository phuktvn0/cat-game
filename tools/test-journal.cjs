const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const journalSource = fs.readFileSync(path.join(__dirname, '../public/js/journal.js'), 'utf8');
const boardSource = fs.readFileSync(path.join(__dirname, '../public/js/dispatch-board.js'), 'utf8');

const dayMs = 86400000;
const dayNumber = () => Math.floor((Date.now() + 7 * 3600000) / dayMs);
const mondayOf = day => day - (day + 3) % 7;

// Minimal fake DOM element: enough for journal.js, which only builds strings and wires handlers.
function makeEl(tag) {
  return {
    tagName: String(tag).toUpperCase(), dataset: {}, open: false, innerHTML: '', textContent: '',
    _attrs: {}, _listeners: {}, _children: {},
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    setAttribute(key, value) { this._attrs[key] = String(value); },
    querySelector(selector) { return this._children[selector] ||= makeEl('div'); },
    querySelectorAll() { return []; },
    append() {}, focus() {}, replaceWith() {},
    showModal() { this.open = true; },
    close() { this.open = false; },
    matches() { return false; },
    closest() { return null; },
    contains() { return false; }
  };
}

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: key => map.has(key) ? map.get(key) : null,
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
    _map: map
  };
}

function makeState(extra = {}) {
  return {
    cash: 1000, totalEarned: 5000, reputation: 3, dailyStreak: 2, lastDailyClaimDate: 'x',
    totalDelivered: 40, simTimeSec: 900, tier: 1, bufferIn: 0, bufferOut: 0,
    stages: { inbound: { hasManager: true }, sorting: { hasManager: true }, dispatch: { hasManager: true } },
    trucks: [{ id: 1, phase: 'loading', cargo: 0, capacity: 4, tripTime: 6, timer: 0 }],
    customerQueue: [], stats: { upgradesBought: 0, skillsUsed: 0, ordersCompleted: 0, contractsClaimed: 0, chestsOpened: 0 },
    activeOrder: null, journal: {}, ...extra
  };
}

function makeMetrics(extra = {}) {
  return {
    inboundRate: 3, sortRate: 3, dispatchRate: 3, truckCount: 1, truckCapacity: 4, tripTime: 6,
    effectiveThroughput: 3, bottleneck: 'dispatch', shopIdle: false, parcelValue: 2,
    offlineCapSec: 4 * 3600, bufferInCap: 10, bufferOutCap: 10, ...extra
  };
}

// Load journal.js in a fresh sandbox and hand back the pieces a test needs.
function load(options = {}) {
  const state = options.state || makeState();
  const metrics = options.metrics || makeMetrics();
  const calls = { claim: 0 };
  const dialogs = [];
  const intervals = [];
  const localStorage = makeStorage(options.localStorage);
  const sessionStorage = makeStorage();
  const bridge = {
    language: () => 'en',
    getState: () => state,
    getMetrics: () => metrics,
    daily: () => options.daily || { claimable: false, day: 1, cash: 100, reputation: 1, chests: 0 },
    dailySchedule: () => options.schedule || Array.from({ length: 7 }, (_, i) =>
      ({ day: i + 1, label: 'Day ' + (i + 1), cash: 100 * (i + 1), reputation: i + 1, chests: i === 6 ? 2 : 0 })),
    claimDaily: () => {
      calls.claim++;
      if (options.claimDaily) return options.claimDaily(state);
      return null;
    },
    reward: seconds => seconds * 10,
    offlineEstimate: seconds => seconds * 2,
    canJournalJump: () => options.canJump !== false,
    saveAndRefresh: () => options.saveOk !== false,
    hireCost: () => 100,
    forecastStage: () => null,
    fullTruckQuote: () => 50,
    upgradeCost: () => 100,
    journalTruckQuotes: () => [],
    refreshManagerControls() {},
    getDeck: () => [],
    collection: () => [],
    ...(options.offlineInfo ? { offlineInfo: options.offlineInfo } : {})
  };
  const document = {
    body: makeEl('body'),
    activeElement: null,
    createElement: tag => {
      const el = makeEl(tag);
      if (tag === 'dialog') dialogs.push(el);
      return el;
    },
    querySelector: selector => selector === 'dialog[open]' ? dialogs.find(d => d.open) || null : null
  };
  const sandbox = {
    document, localStorage, sessionStorage, console, structuredClone,
    performance: { now: () => 1e9 },
    setInterval: fn => { intervals.push(fn); return intervals.length; },
    setTimeout: () => 0,
    clearTimeout() {}
  };
  sandbox.window = sandbox;
  sandbox.window.__V46_BRIDGE__ = bridge;
  vm.createContext(sandbox);
  if (options.board !== false) vm.runInContext(boardSource, sandbox, { filename: 'dispatch-board.js' });
  vm.runInContext(journalSource, sandbox, { filename: 'journal.js' });
  const [journal, loginEvent] = dialogs;
  return {
    state, metrics, bridge, calls, localStorage, sessionStorage, journal, loginEvent, sandbox,
    main: journal.querySelector('main'),
    tick: () => intervals.forEach(fn => fn()),
    open() { sandbox.WarehouseJournal.open(); return this.main.innerHTML; },
    clickJournal(dataset) {
      const button = { dataset };
      journal.onclick({ target: { closest: () => button } });
      return this.main.innerHTML;
    },
    clickLoginEvent(dataset) {
      const button = { dataset };
      loginEvent.onclick({ target: { closest: () => button } });
    }
  };
}

const advancedClasses = ['class="shop-sign"', 'cleanup-shift', 'stage-switcher', 'dispatch-board'];
const groups = [];
const group = (name, fn) => groups.push([name, fn]);

group('default operations tab hides advanced tools', () => {
  const t = load();
  const html = t.open();
  for (const marker of advancedClasses) assert.ok(!html.includes(marker), 'default should not contain ' + marker);
  assert.ok(html.includes('data-action="advanced-toggle"'));
  assert.ok(html.includes('Show advanced tools'));
  assert.ok(html.includes('Estimated throughput') && html.includes('Offline income'));
  assert.ok(t.journal.querySelector('nav').innerHTML.includes('Operations'));
});

group('advanced mode shows the tools and persists per device', () => {
  const stored = load({ localStorage: { cat_journal_advanced_v1: '1' } });
  const html = stored.open();
  for (const marker of advancedClasses) assert.ok(html.includes(marker), 'advanced should contain ' + marker);
  assert.ok(html.includes('Hide advanced tools'));

  const t = load();
  t.open();
  const on = t.clickJournal({ action: 'advanced-toggle' });
  assert.equal(t.localStorage.getItem('cat_journal_advanced_v1'), '1');
  assert.ok(on.includes('class="dispatch-board"'));
  const off = t.clickJournal({ action: 'advanced-toggle' });
  assert.equal(t.localStorage.getItem('cat_journal_advanced_v1'), '0');
  assert.ok(!off.includes('class="dispatch-board"'));

  // A setting that is active forces the tools into view and locks the hide button.
  t.clickJournal({ action: 'advanced-toggle' });
  t.clickJournal({ action: 'intake-pause' });
  t.localStorage.setItem('cat_journal_advanced_v1', '0');
  const forced = t.open();
  assert.ok(forced.includes('class="shop-sign"'));
  assert.ok(forced.includes('Shown because an advanced setting is active.'));
  assert.ok(/data-action="advanced-toggle" disabled/.test(forced));
  t.clickJournal({ action: 'advanced-toggle' });
  assert.equal(t.localStorage.getItem('cat_journal_advanced_v1'), '0');

  const road = load();
  road.state.roadLimit = 1;
  assert.ok(road.open().includes('class="dispatch-board"'));
});

group('offline card reads engine numbers and survives a missing offlineInfo', () => {
  const t = load({ offlineInfo: () => ({ shares: [0, 0.1, 0.2, 0.3], boostSec: 300, boostMult: 2, capSec: 18000 }) });
  const html = t.open();
  assert.ok(html.includes('3/3 · 30%'), 'expected 30%');
  assert.ok(html.includes('First 5 minutes') && html.includes('×2'));
  assert.ok(html.includes('5h'));
  assert.ok(html.includes('Estimate at the cap') && html.includes('$36,000'));

  const old = load().open();
  assert.ok(old.includes('3/3 · 50%'));
  assert.ok(old.includes('×1.5') && old.includes('4h'));
  assert.ok(old.includes('$28,800'));

  const none = load({ state: makeState({ stages: { inbound: { hasManager: false }, sorting: { hasManager: false }, dispatch: { hasManager: false } } }) }).open();
  assert.ok(none.includes('Hire at least one manager to earn while away.'));
  assert.ok(!none.includes('Estimate at the cap'));
});

group('mission targets scale with throughput and keep old saves', () => {
  const metrics = makeMetrics({ effectiveThroughput: 120, truckCount: 10, truckCapacity: 10, tripTime: 1 });
  const t = load({ metrics, state: makeState({ tier: 3 }) });
  t.sandbox.WarehouseJournal.update(t.state, true);
  const j = t.state.journal;
  assert.equal(j.today.targets.delivered, 60000);
  assert.equal(j.today.targets.upgrades, 6);
  assert.equal(j.weekly.targets.delivered, 720000);
  assert.equal(j.weekly.targets.skills, 10);
  metrics.effectiveThroughput = 5;
  t.sandbox.WarehouseJournal.update(t.state, true);
  assert.equal(j.today.targets.delivered, 60000, 'targets must not move mid-period');
  t.clickJournal({ tab: '2' });
  assert.ok(t.main.innerHTML.includes('max="60000"'));

  const day = dayNumber(), monday = mondayOf(day);
  const period = () => ({ delivered: 0, upgrades: 0, skills: 0, seconds: 0, claims: [] });
  const legacy = load({ metrics, state: makeState({ journal: { day, today: period(), week: monday, weekly: period() } }) });
  legacy.open();
  const html = legacy.clickJournal({ tab: '2' });
  assert.ok(html.includes('max="12"') && html.includes('max="250"') && html.includes('max="10"'));
  assert.ok(!html.includes('max="60000"'));

  const slow = load({ metrics: makeMetrics({ effectiveThroughput: 0.01 }) });
  slow.sandbox.WarehouseJournal.update(slow.state, true);
  assert.equal(slow.state.journal.today.targets.delivered, 12);
  assert.equal(slow.state.journal.weekly.targets.delivered, 250);
  const rounded = load({ metrics: makeMetrics({ effectiveThroughput: 1234 / 600, truckCount: 100 }) });
  rounded.sandbox.WarehouseJournal.update(rounded.state, true);
  assert.equal(rounded.state.journal.today.targets.delivered, 1300);
});

group('daily login event auto-opens once per day, only when safe', () => {
  const daily = { claimable: true, day: 3, cash: 300, reputation: 2, chests: 1 };
  const t = load({ daily, canJump: false });
  t.tick();
  assert.equal(t.loginEvent.open, false);
  assert.equal(t.localStorage.getItem('cat_le_shown_day'), null);

  t.bridge.canJournalJump = () => true;
  t.state.simTimeSec = 200;
  t.tick();
  assert.equal(t.loginEvent.open, false, 'too early in the session');
  t.state.simTimeSec = 900;
  t.journal.open = true;
  t.tick();
  assert.equal(t.loginEvent.open, false, 'another dialog is open');
  assert.equal(t.localStorage.getItem('cat_le_shown_day'), null);
  t.journal.open = false;
  t.tick();
  assert.equal(t.loginEvent.open, true);
  assert.equal(t.localStorage.getItem('cat_le_shown_day'), String(dayNumber()));
  assert.ok(t.loginEvent.innerHTML.includes('login-event-frame-mockup.webp'));
  assert.ok(t.loginEvent.innerHTML.includes('🎁'));
  assert.equal(t.loginEvent._attrs['aria-label'], '7-Day Login Event');

  t.loginEvent.close();
  t.tick();
  assert.equal(t.loginEvent.open, false, 'not again the same day');
  assert.equal(t.sessionStorage._map.size, 0, 'sessionStorage is no longer used');
});

group('failed daily claim restores chests as well as cash', () => {
  const claimDaily = state => {
    state.cash += 300; state.totalEarned += 300; state.reputation += 2; state.dailyStreak += 1;
    state.lastDailyClaimDate = 'today';
    state.managerChests.push({ id: 'new' });
    state.chestCashBatches[0].cash += 7;
    state.chestCashBatches.push({ cash: 99 });
    return { cash: 300, reputation: 2, chests: 1 };
  };
  const daily = { claimable: true, day: 3, cash: 300, reputation: 2, chests: 1 };
  for (const via of ['login-event', 'journal']) {
    const state = makeState({ managerChests: [{ id: 'a' }], chestCashBatches: [{ cash: 5 }] });
    const t = load({ state, daily, claimDaily, saveOk: false });
    const snap = () => { const copy = JSON.parse(JSON.stringify(state)); delete copy.journal; return copy; };
    const before = snap();
    if (via === 'login-event') t.clickLoginEvent({ leClaim: '' });
    else { t.open(); t.clickJournal({ action: 'daily' }); }
    assert.equal(t.calls.claim, 1, via);
    assert.deepEqual(snap(), before, via + ' should restore the whole claim');
  }

  const state = makeState({ managerChests: [{ id: 'a' }], chestCashBatches: [{ cash: 5 }] });
  const t = load({ state, daily, claimDaily, saveOk: true });
  t.clickLoginEvent({ leClaim: '' });
  assert.equal(state.managerChests.length, 2);
  assert.ok(t.loginEvent.innerHTML.includes('& +1 Chests'));
});

let failed = 0;
for (const [name, fn] of groups) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (error) {
    failed++;
    console.log('FAIL ' + name);
    console.log(error && error.stack || error);
  }
}
process.exit(failed ? 1 : 0);
