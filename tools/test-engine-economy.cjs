// Run with: /opt/homebrew/bin/node tools/test-engine-economy.cjs (hoặc npm test).
// Kiểm các con số kinh tế của engine bằng phần logic thuần, không cần trình duyệt.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadEngine, ENGINE } = require("./lib/engine-logic.cjs");

const e = loadEngine(["ar", "Gt", "$e", "to", "Qi", "ia", "Wu", "Ki", "pi", "qr", "_i", "Lr", "Zr", "vo", "Pu", "mt", "oe", "wi", "Vi"]);
const source = fs.readFileSync(ENGINE, "utf8");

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
const fresh = () => e.ar(0);
const withManagers = count => {
  const s = fresh();
  ["inbound", "sorting", "dispatch"].slice(0, count).forEach(id => { s.stages[id].hasManager = true; });
  return s;
};
const offlineCash = (s, seconds) => {
  const result = e.Wu(s, seconds);
  return result.directCash || result.pending?.cash || 0;
};

group("contracts are priced on what the fleet can really deliver", () => {
  const m = { skuMult: 1, effectiveRevenuePerSec: 1000, effectiveThroughput: 10, truckCount: 1, truckCapacity: 10, tripTime: 10, parcelValue: 5 };
  assert.equal(e.to(m), 5);
  assert.equal(e.Qi(0, m, false).rewardCash, 6075); // 900 giây × 5 × 1.35
  assert.equal(e.Qi(0, m, true).rewardCash, 79200); // 7200 giây × 5 × 2.2
});

group("offline curve: first 5 minutes boosted, then linear", () => {
  assert.equal(e.ia(0), 0);
  assert.equal(e.ia(300), 450);
  assert.equal(e.ia(14400), 14550);
  let last = -1;
  for (let t = 0; t <= 20000; t += 137) {
    assert.ok(e.ia(t) >= last, `ia giảm tại ${t}`);
    last = e.ia(t);
  }
});

group("offline income follows the manager shares and the cap", () => {
  for (const [managers, share] of [[3, 0.5], [2, 0.35], [1, 0.2]]) {
    const s = withManagers(managers);
    const metrics = e.$e(s);
    const seconds = Math.min(14400, metrics.offlineCapSec);
    const expected = e.to(metrics) * e.ia(seconds) * share;
    assert.ok(Math.abs(offlineCash(s, seconds) - expected) <= 1, `${managers} quản lý: lệch quá 1`);
  }
  assert.equal(offlineCash(withManagers(0), 14400), 0);
  // Vắng lâu hơn trần thì không nhận thêm.
  const capped = withManagers(3), cap = e.$e(capped).offlineCapSec;
  const atCap = offlineCash(withManagers(3), cap);
  assert.equal(offlineCash(capped, cap * 3), atCap);
});

group("level milestones continue to 500", () => {
  assert.equal(e.pi.length, e.qr.length);
  assert.equal(e.Ki(10).totalMult, 1.75);
  assert.equal(e.Ki(200).nextMilestone, 250);
  assert.equal(e.Ki(250).totalMult, e.Ki(249).totalMult * 2);
  assert.equal(e.Ki(499).nextMilestone, 500);
  assert.ok(!e.Ki(500).nextMilestone, "sau cấp 500 không còn mốc");
  assert.equal(e.Ki(500).totalMult, e.Ki(200).totalMult * 64);
});

group("fame raises maximum attraction", () => {
  const s = fresh();
  const before = e._i(s);
  assert.equal(before.fame, 0);
  s.ownedLuxuries = ["lux_scooter"];
  const scooter = e.wi.find(item => item.id === "lux_scooter");
  const after = e._i(s);
  assert.equal(after.fame, Math.floor(scooter.fame / 10));
  assert.equal(after.maximum - before.maximum, after.fame);
  s.ownedLuxuries = e.wi.map(item => item.id);
  assert.equal(e._i(s).fame, Math.floor(e.Lr(s).fame / 10));
});

group("daily login grants chests on days 3, 5 and 7", () => {
  assert.equal(Array.from(e.Zr, day => day.chests ?? 0).join(","), "0,0,1,0,1,0,3");
  const now = Date.UTC(2026, 0, 15, 5);
  const seventh = fresh();
  seventh.dailyStreak = 6;
  const chestsBefore = seventh.managerChests;
  assert.equal(e.vo(seventh, now).chests, 3);
  const reward = e.Pu(seventh, now);
  assert.equal(reward.chests, 3);
  assert.equal(seventh.managerChests, chestsBefore + 3);
  assert.equal(seventh.chestCashBatches.reduce((sum, batch) => sum + batch.count, 0), seventh.managerChests);
  assert.equal(e.Pu(seventh, now), null, "không nhận hai lần trong một ngày");
  const first = fresh(), firstChests = first.managerChests;
  e.Pu(first, now);
  assert.equal(first.managerChests, firstChests);
});

group("quest text shows the real price and requirements", () => {
  const quest = id => {
    const found = e.Vi.find(q => q.id === id);
    assert.ok(found, `thiếu nhiệm vụ ${id}`);
    return String(found.description);
  };
  assert.ok(quest("q12-buy-scooter").includes(e.mt(e.wi.find(item => item.id === "lux_scooter").cost)));
  for (const [id, tier] of [["q15-unlock-tier2", 2], ["q21-unlock-tier3", 3], ["q25-unlock-tier4", 4], ["q29-unlock-tier5", 5]]) {
    const text = quest(id);
    assert.ok(text.includes(`${e.oe[tier].minStageLevel}`), `${id}: thiếu cấp ${e.oe[tier].minStageLevel}`);
    assert.ok(text.includes(`★${e.oe[tier].minReputation}`), `${id}: thiếu ★${e.oe[tier].minReputation}`);
    assert.ok(text.includes(e.mt(e.oe[tier].unlockCost)), `${id}: thiếu giá mở hạng`);
  }
});

group("story cards and HUD read the right data (source checks)", () => {
  assert.ok(source.includes('guide_first_branch: {'));
  assert.ok(source.includes('"guide_first_branch",'));
  assert.ok(source.includes('this.tryShowFeatureGuide("guide_first_branch")'));
  assert.ok(source.includes("mt(to(u))"), "ô doanh thu trên HUD phải dùng to(u)");
  // Chỉ còn các chỗ được phép dùng con số lý thuyết: trường trong Gt, tiền boa khách, chuyển đổi rương.
  const game = source.slice(source.indexOf("var Bl = Object.defineProperty,"));
  const uses = game.split("effectiveRevenuePerSec").length - 1;
  assert.equal(uses, 5, `effectiveRevenuePerSec còn ${uses} chỗ`);
});

if (failed) {
  console.error(`\n${failed} nhóm lỗi.`);
  process.exit(1);
}
