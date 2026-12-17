// Run with: /opt/homebrew/bin/node tools/test-hub.cjs
// Kiểm phần logic thuần của bảng Thẻ Mèo (public/js/game-v46-hub.js) trong sandbox DOM giả, không cần trình duyệt.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const HUB = path.join(__dirname, "../public/js/game-v46-hub.js");
const source = fs.readFileSync(HUB, "utf8");

// Phần tử DOM giả tối thiểu: đủ để hub chạy tới hết và vẽ lại mà không ném lỗi.
function makeEl(id) {
  const classes = new Set();
  const selectors = new Map();
  let html = "";
  const el = {
    id,
    children: [],
    style: {},
    dataset: {},
    listeners: {},
    textContent: "",
    title: "",
    value: "",
    disabled: false,
    onclick: null,
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle: (c, force) => {
        const on = force === undefined ? !classes.has(c) : !!force;
        on ? classes.add(c) : classes.delete(c);
        return on;
      },
    },
    addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
    appendChild(child) { el.children.push(child); return child; },
    querySelector(sel) {
      if (!selectors.has(sel)) selectors.set(sel, makeEl(sel));
      return selectors.get(sel);
    },
    querySelectorAll() { return []; },
    getAttribute() { return null; },
    setAttribute() {},
    getBoundingClientRect() { return { width: 0, height: 0, left: 0, top: 0 }; },
    parentNode: { replaceChild() {} },
    cloneNode() { return makeEl(id); },
  };
  Object.defineProperty(el, "innerHTML", {
    get: () => html,
    set: v => { html = String(v); el.children.length = 0; },
  });
  return el;
}

// Nạp tệp hub trong sandbox mới. `bridge` (tuỳ chọn) là đối tượng giả cho window.__V46_BRIDGE__.
function loadHub(bridge) {
  const els = new Map();
  const getEl = id => {
    if (!els.has(id)) els.set(id, makeEl(id));
    return els.get(id);
  };
  const selectorEls = new Map();
  const document = {
    getElementById: getEl,
    querySelector(sel) {
      if (!selectorEls.has(sel)) selectorEls.set(sel, makeEl(sel));
      return selectorEls.get(sel);
    },
    querySelectorAll: () => [],
    createElement: tag => makeEl(tag),
  };
  const sandbox = {
    console, Math, JSON, Object, Array, Number, String, Boolean, Date, Map, Set, parseInt, parseFloat, isFinite, isNaN,
    document,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  if (bridge) sandbox.__V46_BRIDGE__ = bridge;
  vm.runInNewContext(source, sandbox, { filename: "game-v46-hub.js" });
  return { sandbox, logic: sandbox.__V46_HUB_LOGIC__, els, selectorEls };
}

let failed = 0;
const group = (name, fn) => {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n  ${error.message}`);
  }
};

const sample = [
  { rank: "D", rate: 0.42, nameVi: "Tên D", nameEn: "Name D", valPerLv: 0, spdPerLv: 0.02 },
  { rank: "B", rate: 0.16, nameVi: "Tên B", nameEn: "Name B", valPerLv: 0.04, spdPerLv: 0.05 },
];

const noBridge = loadHub(null);
const { logic } = noBridge;

group("gachaList lấy tên, tỉ lệ và hiệu ứng từ dữ liệu engine", () => {
  const vi = logic.gachaList(sample, "vi");
  const en = logic.gachaList(sample, "en");
  assert.equal(vi.length, 2);
  assert.equal(en.length, 2);
  assert.equal(vi[0].rank, "D");
  assert.equal(vi[0].name, "Tên D");
  assert.equal(en[0].name, "Name D");
  assert.equal(vi[1].name, "Tên B");
  assert.equal(en[1].name, "Name B");
  assert.equal(vi[0].rate, "42.0%");
  assert.equal(vi[1].rate, "16.0%");
  assert.equal(en[0].rate, "42.0%");
  // Chỉ tốc độ.
  assert.equal(vi[0].effect, "+2% tốc độ / cấp");
  assert.equal(en[0].effect, "+2% speed / level");
  // Cả hai: tốc độ trước, giá trị sau, nối bằng " · ".
  assert.equal(vi[1].effect, "+5% tốc độ / cấp · +4% giá trị / cấp");
  assert.equal(en[1].effect, "+5% speed / level · +4% value / level");
  // Nhãn độ hiếm và màu theo bậc nằm trong hub.
  assert.equal(vi[0].rarity, "Phổ thông");
  assert.equal(en[0].rarity, "Common");
  assert.equal(vi[1].rarity, "Hiếm");
  assert.equal(en[1].rarity, "Rare");
  assert.match(vi[0].color, /^#[0-9a-f]{6}$/i);
  // Tổng đang cộng = cấp × mỗi cấp.
  assert.equal(logic.gachaTotalText(vi[1], 3, "vi"), "+15% tốc độ · +12% giá trị");
  assert.equal(logic.gachaTotalText(en[0], 5, "en"), "+10% speed");
});

group("gachaUpgradeNeed = max(2, cấp × 2)", () => {
  assert.equal(logic.gachaUpgradeNeed(1), 2);
  assert.equal(logic.gachaUpgradeNeed(2), 4);
  assert.equal(logic.gachaUpgradeNeed(5), 10);
});

group("applyGachaUpgrade trừ mảnh, tăng cấp và hoàn tác được", () => {
  const rec = { level: 2, shards: 5, totalPulled: 9 };
  const result = logic.applyGachaUpgrade(rec);
  assert.equal(result.ok, true);
  assert.equal(rec.level, 3);
  assert.equal(rec.shards, 1);
  assert.equal(rec.totalPulled, 9);
  result.undo();
  assert.equal(rec.level, 2);
  assert.equal(rec.shards, 5);
  // Đúng bằng số mảnh cần thì vẫn nâng được.
  const exact = { level: 1, shards: 2 };
  assert.equal(logic.applyGachaUpgrade(exact).ok, true);
  assert.equal(exact.level, 2);
  assert.equal(exact.shards, 0);
  // Thiếu mảnh: không đổi gì.
  const poor = { level: 2, shards: 3 };
  const noShards = logic.applyGachaUpgrade(poor);
  assert.equal(noShards.ok, false);
  assert.equal(poor.level, 2);
  assert.equal(poor.shards, 3);
  noShards.undo();
  assert.equal(poor.level, 2);
  assert.equal(poor.shards, 3);
  // Cấp 0 (chưa sở hữu) dù có mảnh cũng không nâng được.
  const unowned = { level: 0, shards: 10 };
  assert.equal(logic.applyGachaUpgrade(unowned).ok, false);
  assert.equal(unowned.level, 0);
  assert.equal(unowned.shards, 10);
  assert.equal(logic.applyGachaUpgrade(undefined).ok, false);
});

group("bản dự phòng khi không có bridge đủ 7 bậc và khớp engine", () => {
  const list = logic.gachaList(undefined, "vi");
  assert.equal(list.length, 7);
  assert.equal(list.map(t => t.rank).join(","), "D,C,B,A,S,SS,SSS");
  assert.equal(list[0].name, "Mèo Tân Binh Bông");
  assert.equal(logic.gachaList(null, "en")[0].name, "Rookie Parcel Cat");
  // Đối chiếu từng số với bảng v43GachaTiers thật của engine.
  const { loadEngine } = require("./lib/engine-logic.cjs");
  const engine = loadEngine(["v43GachaTiers"]).v43GachaTiers;
  assert.equal(engine.length, 7);
  engine.forEach((t, i) => {
    const f = logic.gachaFallback[i];
    assert.equal(f.rank, t.rank);
    assert.equal(f.rate, t.rate);
    assert.equal(f.nameVi, t.nameVi);
    assert.equal(f.nameEn, t.nameEn);
    assert.equal(f.valPerLv, t.valPerLv);
    assert.equal(f.spdPerLv, t.spdPerLv);
  });
});

group("mở hub, vẽ thẻ gacha và nâng cấp qua bridge giả (smoke)", () => {
  const state = { bizPoints: 0, managerChests: 0, gachaCats: { D: { level: 2, shards: 5, totalPulled: 5 } } };
  let language = "en";
  let saveResult = false;
  const bridge = {
    getState: () => state,
    getDeck: () => ["inbound", "sorting", "dispatch"],
    language: () => language,
    collection: () => sample,
    saveAndRefresh: () => saveResult,
  };
  const hub = loadHub(bridge);
  hub.sandbox.__V46_OPEN_HUB__("cards", "gacha");
  // Chữ tĩnh của khung hub được đặt lại theo ngôn ngữ.
  assert.equal(hub.selectorEls.get("#v46-hub .v46-title").textContent, "SKILLS & MANAGER CARDS");
  assert.equal(hub.selectorEls.get("#v46-tab-skills").textContent, "⚡ ACTIVE SKILLS");
  // Lưới gacha dựng từ collection(): 2 thẻ mẫu.
  const grid = hub.els.get("v46-card-grid");
  assert.equal(grid.children.length, 2);
  assert.match(grid.children[0].innerHTML, /Name D/);
  assert.match(grid.children[0].innerHTML, /Lv\.2/);
  assert.match(grid.children[0].innerHTML, /\+4% speed/);
  assert.match(grid.children[1].innerHTML, /Not owned/);
  // Màn phóng to thẻ D: đủ 5/4 mảnh thì nâng cấp được.
  grid.children[0].onclick();
  const box = hub.els.get("v46-zoom-card");
  assert.match(box.innerHTML, /Upgrade \(5\/4 shards\)/);
  const upg = hub.els.get("v46-zoom-gupg");
  // Lưu thất bại: hoàn tác và báo lỗi.
  upg.onclick();
  assert.equal(state.gachaCats.D.level, 2);
  assert.equal(state.gachaCats.D.shards, 5);
  assert.equal(hub.els.get("v46-zoom-msg").textContent, "Could not save. Please reload the game.");
  // Lưu thành công: trừ mảnh, tăng cấp, vẽ lại.
  saveResult = true;
  upg.onclick();
  assert.equal(state.gachaCats.D.level, 3);
  assert.equal(state.gachaCats.D.shards, 1);
  assert.match(box.innerHTML, /Upgrade \(1\/6 shards\)/);
  assert.match(box.innerHTML, /Need 5 more shards to upgrade|Upgraded tier D card/);
  // Đổi sang tiếng Việt: nhãn đổi theo, thông báo lỗi lưu bằng tiếng Việt.
  language = "vi";
  saveResult = false;
  hub.sandbox.__V46_OPEN_HUB__("cards", "gacha");
  assert.equal(hub.selectorEls.get("#v46-hub .v46-title").textContent, "KỸ NĂNG & THẺ QUẢN LÝ");
  assert.match(grid.children[0].innerHTML, /Tên D/);
  assert.match(grid.children[0].innerHTML, /Cấp 3/);
  // Tab quản lý và kỹ năng vẽ được ở cả hai ngôn ngữ.
  for (const lang of ["vi", "en"]) {
    language = lang;
    hub.els.get("v46-sub-managers").listeners.click[0]();
    assert.equal(grid.children.length, 6);
    grid.children[3].onclick();
    assert.match(box.innerHTML, lang === "en" ? /Barista Butter/ : /Mèo Pha Chế Bơ/);
    hub.els.get("v46-tab-skills").listeners.click[0]();
    assert.equal(hub.els.get("v46-skills-list").children.length, 3);
    hub.els.get("v46-tab-cards").listeners.click[0]();
  }
});

if (failed) {
  console.error(`${failed} nhóm FAIL`);
  process.exit(1);
}
