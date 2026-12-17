// Run with: npm run sim -- [số ngày] [--compare <đường dẫn game-engine.js khác>]
// Bot mô phỏng một người chơi chăm chỉ (không xem quảng cáo, không mở chi nhánh), chạy thẳng trên
// logic của engine, không cần trình duyệt. Dùng để so nhịp tiến độ và cơ cấu thu nhập trước khi đổi
// một con số cân bằng: sửa engine, chạy lại, so với bản cũ bằng --compare.
// Ví dụ lấy bản cũ:  git show HEAD:public/js/game-engine.js > /tmp/engine-cu.js
"use strict";
const path = require("node:path");
const { loadEngine, ENGINE } = require("./lib/engine-logic.cjs");

const EXPORTS = ['ar', '_u', 'Gt', '$e', 'to', 'oa', 'fs', 'ps', 'Iu', 'managerPrice', 'Du', 'To', 'Wu', 'ua', 'Bu', 'Ou', 'Nu',
  'Ts', 'Qu', 'la', 'bu', 'wu', 'fu', 'ir', 'au', 'ao', 'hu', 'Ws', 'gu', 'ds', 'mu', 'uu', 'er', 'Pr', 'cu', 'uo', 'du', 'pu', 'co',
  'Uu', 'or', 'Ir', 'Hu', 'fo', 'Ru', 'vu', 'Pu', 'xh', 'oe', 'Ye', 'Ri', 'me', 'se', 'ae', 'ne', 'Va', 'wi', 'vs', 'qn', 'De', 'yi', 'ge'];
const BIG = 2 ** 52; // số nguyên lớn nhất còn trừ chính xác từng đồng
const STAGES = ['inbound', 'sorting', 'dispatch'];

// Lịch chơi mặc định: ngày đầu 70 phút chia 3 lần, các ngày sau 40 phút chia 3 lần.
function defaultPlan(days) {
  const m = 60, h = 3600;
  const plan = [{ active: 40 * m }, { away: 2 * h }, { active: 15 * m }, { away: 4 * h }, { active: 15 * m }, { away: 9 * h }];
  for (let d = 1; d < days; d++) {
    plan.push({ active: 15 * m }, { away: 5 * h }, { active: 10 * m }, { away: 6 * h }, { active: 15 * m }, { away: 12 * h + 20 * m });
  }
  return plan;
}

function simulate({ file = ENGINE, patches = [], plan = defaultPlan(3), label = '', tapEvery = 0.7 } = {}) {
  const e = loadEngine(EXPORTS, { file, patches });
  const s = e.ar(0);
  s.tutorial.welcomed = true;
  const income = { delivery: 0, quest: 0, contract: 0, order: 0, offline: 0, other: 0 };
  const marks = {};
  let wall = 0;            // giây đồng hồ thật kể từ lúc bắt đầu
  let activeSec = 0;
  const mark = (key) => { if (!(key in marks)) marks[key] = { wall, active: activeSec }; };
  const earn = (kind, fn) => { const before = s.totalEarned; const out = fn(); income[kind] += s.totalEarned - before; return out; };
  const rate = () => e.to(e.$e(s));
  const minLevel = () => Math.min(...STAGES.map(k => s.stages[k].level));
  const unlocked = (need) => s.tier >= 2 || (s.prestigeCount ?? 0) > 0 || s.quest.currentIndex >= need;

  // Tăng thu nhập khi áp một hành động lên bản sao có tiền vô hạn; null nếu hành động không thực hiện được.
  function gain(apply) {
    const copy = structuredClone(s);
    copy.cash = BIG;
    const before = copy.cash;
    let ok;
    try { ok = apply(copy); } catch (_) { return null; }
    if (!ok) return null;
    const cost = before - copy.cash;
    return { cost, delta: e.to(e.$e(copy)) - baseRate };
  }
  let baseRate = 0;

  function candidates() {
    const list = [];
    const add = (name, apply) => {
      const g = gain(apply);
      if (g && g.cost > 0) list.push({ name, apply, cost: g.cost, delta: g.delta });
    };
    for (const k of STAGES) {
      add('up:' + k, c => e.oa(c, k, 'x1').upgraded > 0);
      add('eq:' + k, c => !!e.au(c, k));
      if (!s.stages[k].hasManager) add('mgr:' + k, c => e.Iu(c, k));
    }
    for (const k of [...STAGES, 'bays']) add('staff:' + k, c => e.xh(c, k));
    for (const id of e.me) add('slot:' + id, c => e.hu(c, id).ok);
    for (const id of e.ae) add('fac:' + id, c => e.gu(c, id).ok);
    for (const lux of Object.values(e.wi)) add('lux:' + lux.id, c => e.pu(c, lux.id).ok);
    if (unlocked(e.yi.contracts)) {
      for (const k of STAGES) for (const p of Object.values(e.Va)) add('partner:' + k + ':' + p.id, c => e.cu(c, k, p.id));
    }
    if (e.Pr(s).overload || e.Pr(s).used >= e.Pr(s).cap - 2) add('power', c => e.uu(c).ok);
    return list;
  }

  // Việc nhiệm vụ đang đòi mà ROI không tự dẫn tới.
  function questDirective() {
    const q = e.Ts(s);
    if (!q || q.completed) return;
    const id = q.id;
    if (id === 'q3-auto-inbound') e.Iu(s, 'inbound');
    else if (id === 'q7-auto-sorting') e.Iu(s, 'sorting');
    else if (id === 'q5-first-furniture') { for (const item of ['in_gate', 'in_rack', 'in_scale']) if (e.hu(s, item).ok) break; }
    else if (id === 'q6-sign-partner') { for (const p of Object.values(e.Va)) if (e.cu(s, 'inbound', p.id)) break; }
    else if (id === 'q8-build-coffee') e.gu(s, 'cat_lounge');
    else if (id === 'q10-upgrade-power') e.uu(s);
    else if (id === 'q12-buy-scooter') e.pu(s, 'lux_scooter');
    else if (id === 'q16-first-tech') { for (const t of Object.keys(e.vs)) if (e.Uu(s, t)) break; }
    else if (id === 'q17-build-coldchain') e.gu(s, 'cold_chain');
    else if (id === 'q19-garage-lv3') e.gu(s, 'fleet_garage');
    else if (id === 'q23-build-customs') e.gu(s, 'customs_hq');
    else if (id === 'q26-build-dronehub') e.gu(s, 'drone_hub');
    else if (id === 'q27-coffee-boost-master') { for (const f of e.ae) if (e.gu(s, f).ok) break; }
    else if (id === 'q14-ready-tier2' || id === 'q20-lv25-milestone') {
      const low = STAGES.slice().sort((a, b) => s.stages[a].level - s.stages[b].level)[0];
      if (s.stages[low].level < q.target) e.oa(s, low, 'x1');
    }
  }

  let nextInvest = 0, nextTap = 0, plannedBuy = null;
  function decide() {
    // Việc miễn phí
    let q = e.Ts(s);
    while (q && q.completed) { earn('quest', () => e.Qu(s)); mark('quest_' + s.quest.currentIndex); q = e.Ts(s); }
    if (unlocked(e.yi.contracts)) {
      for (const c of [...s.contracts]) if (c && c.completed) earn('contract', () => e.la(s, c.id));
      if (s.activeOrder?.completed) earn('order', () => e.wu(s));
      if (!s.activeOrder && s.orderBoard) {
        // Khi đang chơi nhận đơn ngắn nhất có lãi/giây tốt; trước khi rời máy sẽ đổi sang đơn dài (xem beforeAway).
        let best = -1, bestScore = -1;
        s.orderBoard.forEach((o, i) => { if (o && o.durationSec <= 1200 && o.tierMult > bestScore) { best = i; bestScore = o.tierMult; } });
        if (best < 0) s.orderBoard.forEach((o, i) => { if (o && (best < 0 || o.durationSec < s.orderBoard[best].durationSec)) best = i; });
        if (best >= 0) e.bu(s, best);
      }
    }
    e.mu(s);
    for (const k of STAGES) e.Hu(s, k);
    for (const k of STAGES) e.du(s, k);
    earn('other', () => e.vu(s));
    while ((s.managerChests ?? 0) > 0) { if (!e.fo(s)) break; }
    for (const id of e.De) { let guard = 0; while (guard++ < 5 && e.Ru(s, id)) { /* nâng thẻ khi đủ */ } }
    // Công nghệ: chỉ tiêu phần Uy Tín dư so với yêu cầu của hạng kế.
    if (unlocked(e.yi.tech)) {
      const need = s.tier < 5 ? e.oe[s.tier + 1].minReputation : 0;
      for (const t of ['contract_negotiator', 'express_routes', 'cross_dock_ai', 'ftl_mastery', 'cold_chain_sku', 'offline_vault']) {
        if (e.vs[t] && e.or(s, t) && s.reputation - e.Ir(s, t) >= need) e.Uu(s, t);
      }
    }
    questDirective();
    for (const k of STAGES) if (!s.stages[k].hasManager) { if (e.Iu(s, k)) mark('manager_' + STAGES.filter(x => s.stages[x].hasManager).length); break; }
    if (e.To(s).ready) { e.Du(s); mark('tier_' + s.tier); }
    for (const idx of [1, 2]) {
      const a = e.ir(s, idx);
      if (a.allowed && !a.unlocked) { e.fu(s, idx); mark('area_' + (idx + 1)); }
      else if (a.unlocked && idx > (s.areaIndex ?? 0)) e.fu(s, idx);
    }
    // Chuẩn bị lên hạng: kéo phòng thấp nhất lên đủ cấp khi đã gom được 30% tiền mở hạng.
    const tier = e.To(s);
    if (tier.nextTier && !tier.hasLevels && s.cash >= tier.def.unlockCost * 0.3) {
      const low = STAGES.slice().sort((a, b) => s.stages[a].level - s.stages[b].level)[0];
      const quote = e.fs(s, low, 'x1');
      if (quote.canAfford && quote.cost <= s.cash * 0.2) e.oa(s, low, 'x1');
    }
    // Đầu tư theo thời gian hoàn vốn
    if (s.simTimeSec >= nextInvest) {
      nextInvest = s.simTimeSec + 3;
      baseRate = rate();
      const list = candidates().filter(c => c.delta > 1e-9).map(c => ({ ...c, payback: c.cost / c.delta })).sort((a, b) => a.payback - b.payback);
      plannedBuy = null;
      const reserve = tier.nextTier && tier.hasLevels && tier.hasRep ? tier.def.unlockCost : Infinity;
      for (let n = 0; n < 12 && list.length; n++) {
        const best = list[0];
        // Đã đủ điều kiện lên hạng thì để dành, chỉ mua thứ hoàn vốn rất nhanh.
        if (reserve < Infinity && best.payback > 600) break;
        const pick = list.find(c => c.cost <= s.cash && c.payback <= best.payback * 3);
        if (!pick) { plannedBuy = best.name; break; }
        pick.apply(s);
        if (pick.name.startsWith('mgr:')) mark('manager_' + STAGES.filter(k => s.stages[k].hasManager).length);
        baseRate = rate();
        list.length = 0;
        for (const c of candidates()) if (c.delta > 1e-9) list.push({ ...c, payback: c.cost / c.delta });
        list.sort((a, b) => a.payback - b.payback);
      }
    }
    for (const lvl of [10, 25, 50, 100, 150, 200, 250, 300, 400, 500]) if (minLevel() >= lvl) mark('level_' + lvl);
  }

  function manualWork() {
    const st = s.stages;
    if (st.inbound.hasManager && st.sorting.hasManager && st.dispatch.hasManager) return;
    const m = e.Gt(s);
    if (!st.dispatch.hasManager && s.bufferOut + 1e-6 >= Math.min(m.truckCapacity, m.bufferOutCap) && e.Nu(s).dispatched) return;
    if (!st.sorting.hasManager && s.bufferIn >= 0.5 && s.bufferOut < m.bufferOutCap - 0.5 && e.Ou(s).moved > 0) return;
    if (!st.inbound.hasManager && e.Bu(s).moved > 0) return;
    if (!st.dispatch.hasManager && s.bufferOut >= 1) e.Nu(s);
  }

  // Trước khi rời máy: đổi sang đơn dài nhất có lãi tốt (người chơi thật cũng làm vậy).
  function beforeAway(seconds) {
    if (!unlocked(e.yi.contracts) || s.activeOrder || !s.orderBoard) return;
    let best = -1, bestCash = -1;
    s.orderBoard.forEach((o, i) => { if (o && o.durationSec <= seconds * 1.2 && o.rewardCash > bestCash) { best = i; bestCash = o.rewardCash; } });
    if (best >= 0) e.bu(s, best);
  }

  const days = [];
  let lastDay = 0;
  for (const step of plan) {
    if (step.active) {
      const end = s.simTimeSec + step.active;
      let nextDecision = s.simTimeSec;
      while (s.simTimeSec < end) {
        const before = s.totalEarned;
        e._u(s, 0.1, true, true);
        income.delivery += s.totalEarned - before;
        wall += 0.1; activeSec += 0.1;
        if (s.simTimeSec >= nextTap) { nextTap = s.simTimeSec + tapEvery; manualWork(); }
        if (s.simTimeSec >= nextDecision) { nextDecision = s.simTimeSec + 1; decide(); }
      }
    } else {
      beforeAway(step.away);
      earn('offline', () => { e.Wu(s, step.away); e.ua(s, false); });
      wall += step.away;
      s.offlineMeter = null;
      decide();
    }
    const day = Math.floor(wall / 86400);
    while (lastDay < day) {
      lastDay++;
      earn('other', () => { try { e.Pu(s, lastDay * 86400000 + 43200000); } catch (_) {} });
      days.push({ day: lastDay, totalEarned: s.totalEarned, rate: rate(), tier: s.tier, area: (s.areaIndex ?? 0) + 1, quest: s.quest.currentIndex,
        levels: STAGES.map(k => s.stages[k].level).join('/'), boss: s.bossLevel, rep: Math.round(s.reputation) });
    }
  }
  return { label, marks, income, days, state: s, rate: rate(), plannedBuy };
}

function fmtTime(sec) {
  if (sec == null) return '—';
  if (sec < 3600) return (sec / 60).toFixed(1) + 'p';
  if (sec < 86400) return (sec / 3600).toFixed(1) + 'g';
  return (sec / 86400).toFixed(2) + 'ng';
}
function fmtNum(n) {
  const units = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let i = 0;
  while (Math.abs(n) >= 1000 && i < units.length - 1) { n /= 1000; i++; }
  return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)) + units[i];
}

function report(result) {
  const total = Object.values(result.income).reduce((a, b) => a + b, 0) || 1;
  const names = { delivery: 'giao hàng', quest: 'nhiệm vụ', contract: 'hợp đồng', order: 'đơn khách', offline: 'vắng mặt', other: 'khác' };
  console.log('\n== ' + result.label + ' ==');
  console.log('Mốc đạt được (thời gian thật | thời gian chơi):');
  for (const [key, value] of Object.entries(result.marks))
    console.log('  ' + key.padEnd(12), fmtTime(value.wall).padStart(8), '|', fmtTime(value.active).padStart(7));
  console.log('Cơ cấu thu nhập: ' + Object.entries(result.income).map(([key, value]) => names[key] + ' ' + (100 * value / total).toFixed(1) + '%').join(' · '));
  for (const d of result.days)
    console.log(`  ngày ${d.day}: tổng thu ${fmtNum(d.totalEarned)} · ${fmtNum(d.rate)}/s · hạng ${d.tier} · khu ${d.area} · nhiệm vụ ${d.quest} · cấp ${d.levels} · sếp ${d.boss} · ★${d.rep}`);
  console.log('Món đang để dành mua:', result.plannedBuy ?? '(không)');
}

module.exports = { simulate, defaultPlan, fmtTime, fmtNum };

if (require.main === module) {
  const args = process.argv.slice(2);
  const compareAt = args.indexOf('--compare');
  const other = compareAt >= 0 ? args[compareAt + 1] : null;
  if (compareAt >= 0 && !other) { console.error('Thiếu đường dẫn sau --compare.'); process.exit(1); }
  const days = Number(args.find((arg, index) => /^\d+$/.test(arg) && index !== compareAt + 1) || 3);
  const plan = defaultPlan(days);
  console.log(`Mô phỏng ${days} ngày: ngày đầu chơi 70 phút chia 3 lần, các ngày sau 40 phút chia 3 lần.`);
  if (other) report(simulate({ file: path.resolve(other), plan, label: 'bản so sánh: ' + other }));
  report(simulate({ plan, label: 'engine hiện tại' }));
}
