/* Cat Logistics: records and displays real settled road trips, not offline aggregates. */
(function (root) {
  'use strict';
  const max = 10;
  const liveWindows = new WeakMap();
  const parcelGoals = new WeakMap();
  const streakSessions=new WeakMap();
  function streak(state) {
    const value=streakSessions.get(state);
    return value ? {...value} : null;
  }
  function toggleStreak(state) {
    if(streakSessions.delete(state)) return false;
    streakSessions.set(state,{now:0,best:0});
    return true;
  }
  const goalTargets = [4,12,24];
  function goal(state) {
    const active=parcelGoals.get(state);
    return active ? {...active} : null;
  }
  function chooseGoal(state,target) {
    if (target===0) return parcelGoals.delete(state);
    if (!goalTargets.includes(target) || goal(state)?.target===target) return false;
    parcelGoals.set(state,{target,done:0});
    return true;
  }
  const depotHolds = new WeakSet();
  const held = t => depotHolds.has(t);
  const canDepart = t => t.phase === 'loading' && !held(t);
  function toggleHold(state, number) {
    if (!Number.isSafeInteger(number) || number<1) return false;
    const t=state.trucks[number-1];
    if (!t) return false;
    if (held(t)) depotHolds.delete(t);
    else depotHolds.add(t);
    if (t.phase==='loading') t.timer=0;
    return true;
  }
  function receipt(trip) {
    if (!trip || !Number.isSafeInteger(trip.truckId) || trip.truckId < 1 ||
        !Number.isSafeInteger(trip.cargo) || trip.cargo < 1 ||
        !Number.isFinite(trip.cash) || trip.cash < 0 ||
        !Number.isFinite(trip.at) || trip.at < 0) return null;
    return { truckId:trip.truckId, cargo:trip.cargo, cash:trip.cash, at:trip.at, full:trip.full === true };
  }
  function history(state) {
    const ledger = state.roadReceipts;
    return Array.isArray(ledger) ? ledger.slice(0, max).map(receipt).filter(Boolean) : [];
  }
  function filterHistory(state,truck=null,load='all') {
    return history(state).filter(r=>(truck===null || r.truckId===truck) &&
      (load==='all' || (load==='full' && r.full) || (load==='partial' && !r.full)));
  }
  function receiptCSV(state,truck=null,load='all') {
    const rows=filterHistory(state,truck,load);
    if (!rows.length) return null;
    return ["truck_id,parcels,cash,simulation_seconds,load",
      ...rows.map(r=>[r.truckId,r.cargo,r.cash,r.at.toFixed(2),r.full?'full':'partial'].join(","))].join("\r\n")+"\r\n";
  }
  function recentFlow(state) {
    const now = Math.floor(state.simTimeSec), window = liveWindows.get(state);
    const buckets = [0,0,0,0,0,0];
    if (window && Number.isFinite(now) && now >= window.last)
      for (const [when, cargo] of window.seconds) {
        const age = now-when;
        if (age >= 0 && age < 60) buckets[5-Math.floor(age/10)] += cargo;
      }
    return buckets;
  }
  function addFlow(state, trips) {
    const now = Math.floor(state.simTimeSec);
    if (!Number.isSafeInteger(now) || now<0) return;
    let window=liveWindows.get(state);
    if (!window || now<window.last) {
      window={last:now,seconds:new Map()};
      liveWindows.set(state,window);
    }
    window.last=now;
    for (const second of window.seconds.keys()) if (now-second>=60) window.seconds.delete(second);
    let cargo=0;
    for (const t of trips) {
      const r=t && receipt({truckId:t.truckId,cargo:t.cargo,cash:t.cash,at:now});
      if (r) cargo+=r.cargo;
    }
    if (cargo) {
      window.seconds.set(now,(window.seconds.get(now) || 0)+cargo);
      const active=parcelGoals.get(state);
      if (active) active.done=Math.min(active.target,active.done+cargo);
    }
  }
  function record(state, trips) {
    if (!trips?.length) return;
    addFlow(state,trips);
    const challenge=streakSessions.get(state);
    if(challenge) for(const t of trips) {
      if(!t || !receipt({truckId:t.truckId,cargo:t.cargo,cash:t.cash,at:state.simTimeSec})) continue;
      challenge.now=t.ftl===true ? challenge.now+1 : 0;
      challenge.best=Math.max(challenge.best,challenge.now);
    }
    const batch = trips.slice(-max).reverse().map(t => t && receipt({
      truckId:t.truckId, cargo:t.cargo, cash:t.cash, full:t.ftl, at:state.simTimeSec
    })).filter(Boolean);
    if (batch.length) state.roadReceipts = batch.concat(history(state)).slice(0, max);
  }
  function fleet(state) {
    return state.trucks.map((t, i) => {
      const phase = ['outbound','returning'].includes(t.phase) ? t.phase : 'loading';
      const half = Number.isFinite(t.tripTime) ? Math.max(0,t.tripTime * .5) : 0;
      const timer = Number.isFinite(t.timer) ? Math.max(0,t.timer) : 0;
      return { number:i+1, phase, held:held(t), cargo:Number.isFinite(t.cargo) ? Math.max(0,t.cargo) : 0,
        cap:Number.isFinite(t.capacity) ? Math.max(0,t.capacity) : 0,
        batchingEta: canDepart(t) && state.dispatchBatching === true && t.cargo >= 1
          ? Math.ceil(Math.max(0, batchSeconds - timer)) : null,
        eta:phase === 'loading' ? null : Math.ceil(Math.max(0, half - timer)) };
    });
  }
  function compareFleet(state, sort) {
    const rows = state.trucks.map((t,i)=>({id:t.id, number:i+1,trips:0,cargo:0,cash:0}));
    const byId = new Map(rows.map(row=>[row.id,row]));
    for (const r of history(state)) {
      const row=byId.get(r.truckId);
      if (row) { row.trips++; row.cargo+=r.cargo; row.cash+=r.cash; }
    }
    if (sort==='cargo' || sort==='cash')
      rows.sort((a,b)=> b[sort]-a[sort] || a.number-b.number);
    return rows;
  }
  const roadLimit=s=>[1,2].includes(s.roadLimit)?s.roadLimit:0;
  const onRoad=s=>s.trucks.filter(t=>t.phase==='outbound'||t.phase==='returning').length;
  const autoRoadHasSlot=s=>!roadLimit(s)||onRoad(s)<roadLimit(s);
  function cycleRoadLimit(s) {
    if (!s.stages?.dispatch?.hasManager || s.trucks.length<2) return false;
    s.roadLimit=(roadLimit(s)+1)%3;
    return true;
  }
  const reserveModes = ['off','half','full'];
  function reserveMode(state) {
    return reserveModes.includes(state.dispatchReserve) ? state.dispatchReserve : 'off';
  }
  function reserveParcels(state, metrics) {
    if (!state.stages?.dispatch?.hasManager) return 0;
    const mode = reserveMode(state);
    const factor = mode==='full' ? 1 : mode==='half' ? .5 : 0;
    const cap=Math.max(0,Math.floor(metrics.bufferOutCap)-1);
    return Math.max(0, Math.min(cap,Math.floor(metrics.truckCapacity*factor))) || 0;
  }
  function cycleReserve(state) {
    if (!state.stages?.dispatch?.hasManager) return false;
    state.dispatchReserve = reserveModes[(reserveModes.indexOf(reserveMode(state))+1)%reserveModes.length];
    return true;
  }
  const batchSeconds = 8;
  function setBatch(state, enabled) {
    if (!state.stages?.dispatch?.hasManager) return false;
    const next = enabled === true;
    if ((state.dispatchBatching === true) === next) return false;
    state.dispatchBatching = next;
    if (next) for (const t of state.trucks) if (t.phase === 'loading') t.timer = 0;
    return true;
  }
  const api = { streak, toggleStreak, filterHistory, roadLimit, onRoad, autoRoadHasSlot, cycleRoadLimit, goal, chooseGoal, receiptCSV, held, canDepart, toggleHold, record, history, fleet, compareFleet, recentFlow, reserveMode, reserveParcels, cycleReserve, setBatch, batchSeconds };
  if (typeof module !== 'undefined') module.exports = api;
  else root.CatDispatchBoard = api;
})(globalThis);
