(() => {
  const stages = ['inbound', 'sorting', 'dispatch'];
  const bridge = () => window.__V46_BRIDGE__;
  const tr = (vi, en) => bridge()?.language() === 'en' ? en : vi;
  const num = n => Math.floor(n).toLocaleString('en-US');
  const dayMs = 86400000;
  const dayNumber = () => Math.floor((Date.now() + 7 * 3600000) / dayMs);
  const names = () => ({
    inbound: tr('Nhập hàng', 'Receiving'), sorting: tr('Phân loại', 'Sorting'),
    dispatch: tr('Xuất hàng', 'Dispatch'), fleet_garage: tr('Nhà xe', 'Garage'),
    cold_chain: tr('Kho lạnh', 'Cold chain'), cat_lounge: tr('Phòng mèo', 'Lounge')
  });

  // Round up to a tidy 2-significant-digit number (1234 -> 1300, 87 -> 87, 15230 -> 16000).
  const nice = n => {
    if (!Number.isFinite(n) || n <= 0) return 0;
    const whole = Math.ceil(n);
    const step = Math.pow(10, Math.max(0, String(whole).length - 2));
    return Math.ceil(whole / step) * step;
  };
  // Sustainable parcels per second, used to scale mission goals to the warehouse.
  function sustainableRate() {
    try {
      const g = bridge()?.getMetrics();
      if (!g) return 0;
      const rate = Math.min(g.effectiveThroughput, g.truckCount * g.truckCapacity / g.tripTime);
      return Number.isFinite(rate) && rate > 0 ? rate : 0;
    } catch { return 0; }
  }
  // Goals are fixed when a period starts so they never move mid-period.
  function periodTargets(s, kind) {
    const rate = sustainableRate();
    if (kind === 'day') return {
      delivered: Math.max(12, nice(rate * 600)), upgrades: 2 + 2 * (Math.max(1, Number(s.tier) || 1) - 1)
    };
    if (kind === 'week') return { delivered: Math.max(250, nice(rate * 7200)), skills: 10 };
    return { delivered: Math.max(80, nice(rate * 1800)) };
  }

  // Baselines travel with the save. Reset at midnight in Vietnam and on Monday.
  let nextUpdate = 0;
  function update(s, force = false) {
    if (!force && performance.now() < nextUpdate) return;
    nextUpdate = performance.now() + 1000;
    const day = dayNumber();
    const monday = day - (day + 3) % 7;
    if (!s.journal || typeof s.journal !== 'object' || Array.isArray(s.journal)) s.journal = {};
    const j = s.journal;
    const snapshot = kind => ({
      delivered: s.totalDelivered, upgrades: s.stats.upgradesBought,
      skills: s.stats.skillsUsed, seconds: s.simTimeSec, claims: [], targets: periodTargets(s, kind)
    });
    if (!Array.isArray(j.today?.claims) || j.day == null || j.day < day) {
      j.day = day;
      j.today = snapshot('day');
    }
    if (!Array.isArray(j.weekly?.claims) || j.week == null || j.week < monday) {
      j.week = monday;
      j.weekly = snapshot('week');
      j.event = null;
    }
    if (day >= monday + 5 && !Array.isArray(j.event?.claims)) j.event = snapshot('event');
  }
  const pausedShops=new WeakSet();
  const drainingShops=new WeakSet(), drainedShops=new WeakSet();
  const intakePaused=s=>pausedShops.has(s)||drainingShops.has(s);
  function drainWork(s) {
    const waiting=s.customerQueue?.length || 0;
    const road=s.trucks.filter(t=>t.phase==="outbound" || t.phase==="returning").length;
    const waitingCargo=s.trucks.filter(t=>t.phase==="loading").map(t=>t.cargo || 0);
    const buffer=(s.bufferIn||0)+(s.bufferOut||0)+waitingCargo.reduce((a,b)=>a+b,0);
    const pending=s.bufferIn>=.5 || (s.bufferOut||0)+Math.max(0,...waitingCargo)>=.999 ||
      !!s.freightDesk?.hold || waiting>0 || road>0;
    return {waiting,road,buffer,pending};
  }
  function updateDrain(s) {
    if(drainingShops.has(s)&&!drainWork(s).pending) {
      drainingShops.delete(s);
      drainedShops.add(s);
    }
  }
  const stagePauses=new WeakMap();
  const managerPaused=(s,id)=>stagePauses.get(s)?.has(id)===true;

  function tasks(s) {
    const j = s.journal;
    const daily = tr('Hôm nay', 'Today'), weekly = tr('Tuần này', 'This week');
    const parcels = tr('Giao kiện hàng', 'Deliver parcels');
    // Older saves have no targets: fall back to the original fixed goals.
    const goal = (period, key, fallback) => {
      const value = period?.targets?.[key];
      return Number.isFinite(value) && value > 0 ? value : fallback;
    };
    const list = [
      [daily, j.today, 'delivered', parcels, goal(j.today, 'delivered', 12), 30],
      [daily, j.today, 'upgrades', tr('Nâng cấp dây chuyền', 'Upgrade stages'), goal(j.today, 'upgrades', 2), 30],
      [weekly, j.weekly, 'delivered', parcels, goal(j.weekly, 'delivered', 250), 180],
      [weekly, j.weekly, 'skills', tr('Dùng kỹ năng mèo', 'Use cat skills'), goal(j.weekly, 'skills', 10), 120]
    ];
    if (Array.isArray(j.event?.claims)) list.push([tr('Chuyến tốc hành cuối tuần', 'Weekend express'), j.event, 'delivered', parcels, goal(j.event, 'delivered', 80), 150]);
    const totals = { delivered: s.totalDelivered, upgrades: s.stats.upgradesBought, skills: s.stats.skillsUsed };
    return list.map(([group, period, key, label, target, seconds]) => ({
      id: (period === j.today ? 'day' : period === j.weekly ? 'week' : 'event') + '-' + key,
      group, period, key, label, target, cash: bridge().reward(seconds),
      count: Math.max(0, Math.floor(totals[key] - period[key])),
      claimed: period.claims.includes(key)
    }));
  }

  // Check whether daily login reward or any mission reward is ready to claim.
  function hasReady() {
    const b = bridge();
    if (!b) return false;
    const s = b.getState();
    update(s, true);
    return b.daily().claimable || tasks(s).some(t => !t.claimed && t.count >= t.target);
  }

  // Check whether today's 7-day check-in reward can be claimed.
  function isDailyClaimable() {
    const b = bridge();
    return Boolean(b && b.daily().claimable);
  }

  // No floating DOM button outside the play frame (RULES.md).
  // Triggered from the native Phaser "Sổ tay" icon below "Thẻ Mèo" inside the frame.
  const dialog = document.createElement('dialog');
  dialog.id = 'journal';
  dialog.setAttribute('aria-labelledby', 'journal-title');
  dialog.innerHTML = '<header><div class="line"><h2 id="journal-title"></h2><button data-close aria-label="Close">✕</button></div><nav></nav><output></output></header><main></main>';

  const loginEventDialog = document.createElement('dialog');
  loginEventDialog.id = 'login-event-dialog';
  loginEventDialog.setAttribute('aria-label', 'Sự kiện đăng nhập 7 ngày');

  // Prevent pointer/touch/wheel events on modal dialogs from leaking through to the Phaser canvas.
  for (const control of [dialog, loginEventDialog]) for (const type of ["pointerdown","pointermove","pointerup",
    "pointercancel","touchstart","touchmove","touchend","touchcancel","mousedown","mouseup","click","wheel"])
    control.addEventListener(type,e=>e.stopPropagation(),{passive:true});
  document.body.append(dialog, loginEventDialog);
  const main = dialog.querySelector('main');
  const message = dialog.querySelector('output');
  let tab = 0, lastContent = '', dispatchExpanded = false, fleetSort = 'number', pinnedOrder = null, receiptTruck = null, receiptLoad = "all", manualLot = null;
  const card = (title, content, focus = false) =>
    '<article class="' + (focus ? 'focus' : '') + '"><h3>' + title + '</h3>' + content + '</article>';
  const line = (label, value) => '<div class="line"><span>' + label + '</span><strong>' + value + '</strong></div>';
  const action = (key, text, disabled = false) =>
    '<button class="action" data-action="' + key + '"' + (disabled ? ' disabled' : '') + '>' + text + '</button>';
  const chestText = n => n > 0 ? ' · +' + n + '🎁' : '';
  const cloneValue = v => v === undefined ? undefined :
    typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
  // Everything a daily claim can change, so a failed save can be undone.
  const claimBackup = s => ({
    core: [s.cash, s.totalEarned, s.reputation, s.dailyStreak, s.lastDailyClaimDate],
    managerChests: cloneValue(s.managerChests), chestCashBatches: cloneValue(s.chestCashBatches)
  });
  function restoreClaim(s, backup) {
    [s.cash, s.totalEarned, s.reputation, s.dailyStreak, s.lastDailyClaimDate] = backup.core;
    for (const key of ['managerChests', 'chestCashBatches'])
      if (backup[key] === undefined) delete s[key]; else s[key] = backup[key];
  }
  const shownDayKey = 'cat_le_shown_day';
  const readShownDay = () => { try { return localStorage.getItem(shownDayKey); } catch { return null; } };
  const writeShownDay = day => { try { localStorage.setItem(shownDayKey, String(day)); } catch {} };

  // Render the 7-day login event frame using the hand-drawn mockup artwork with interactive overlays.
  function renderLoginEvent(statusMsg = '') {
    const b = bridge();
    if (!b) return;
    const s = b.getState();
    update(s, true);
    loginEventDialog.setAttribute('aria-label', tr('Sự kiện đăng nhập 7 ngày', '7-Day Login Event'));
    const daily = b.daily();
    const done = daily.claimable ? daily.day - 1 : ((s.dailyStreak - 1) % 7 + 1);
    const schedule = typeof b.dailySchedule === 'function'
      ? b.dailySchedule()
      : Array.from({ length: 7 }, (_, i) => ({
          day: i + 1,
          label: tr('Ngày ', 'Day ') + (i + 1),
          cash: i + 1 === daily.day ? daily.cash : Math.round(daily.cash * (i + 1) / Math.max(1, daily.day)),
          reputation: [1, 1, 2, 2, 3, 4, 6][i]
        }));

    // Coordinates (%) matching each day card on assets/login-event-frame-mockup.webp (1752x2336).
    const daySlots = [
      { left: 19.2, top: 35.3 }, { left: 40.5, top: 35.3 }, { left: 61.7, top: 35.3 },
      { left: 19.2, top: 50.7 }, { left: 40.5, top: 50.7 }, { left: 61.7, top: 50.7 }
    ];

    const firstSix = schedule.slice(0, 6).map((item, i) => {
      const isDone = i < done;
      const isToday = daily.claimable && (i + 1 === daily.day);
      const cls = 'le-art-slot' + (isDone ? ' is-done' : '') + (isToday ? ' is-today' : '');
      const pos = daySlots[i];
      return '<div class="' + cls + '" style="left:' + pos.left + '%;top:' + pos.top + '%;">' +
        '<span class="le-art-val">+$' + num(item.cash) + '<br>+' + item.reputation + '★' + chestText(item.chests) + '</span>' +
      '</div>';
    }).join('');

    const day7 = schedule[6] || { day: 7, label: tr('Rương Tiếp Tế Lớn', 'Grand Supply'), cash: daily.cash, reputation: 6, chests: daily.chests };
    const day7Done = 6 < done;
    const day7Today = daily.claimable && daily.day === 7;
    const day7Cls = 'le-art-slot le-art-day7' + (day7Done ? ' is-done' : '') + (day7Today ? ' is-today' : '');

    loginEventDialog.innerHTML =
      '<div class="le-art-wrap">' +
        '<img class="le-art-bg" src="assets/login-event-frame-mockup.webp" width="1752" height="2336" decoding="async" alt="' + tr('Sự kiện đăng nhập 7 ngày', '7-Day Login Event') + '">' +
        '<button class="le-art-close" data-le-close aria-label="' + tr('Đóng', 'Close') + '"></button>' +
        firstSix +
        '<div class="' + day7Cls + '">' +
          '<span class="le-art-val le-art-val7">+$' + num(day7.cash) + ' · +' + day7.reputation + ' ★' + chestText(day7.chests) + '</span>' +
        '</div>' +
        '<button class="le-art-claim' + (daily.claimable ? ' is-ready' : ' is-claimed') + '" data-le-claim' + (daily.claimable ? '' : ' disabled') + '>' +
          (daily.claimable
            ? '<span class="le-art-claim-sub">+$' + num(daily.cash) + chestText(daily.chests) + '</span>'
            : '<span class="le-art-claimed-lbl">' + tr('ĐÃ NHẬN', 'CLAIMED') + '</span>') +
        '</button>' +
        '<div class="le-art-msg">' + (statusMsg || (!daily.claimable ? tr('Chuỗi ', 'Streak ') + (s.dailyStreak || 0) + tr(' ngày · Quay lại ngày mai!', ' days · See you tomorrow!') : '')) + '</div>' +
      '</div>';
  }

  // Open the 7-day login event modal cleanly.
  function openLoginEvent() {
    if (!bridge()) return;
    renderLoginEvent('');
    if (!loginEventDialog.open) loginEventDialog.showModal();
  }

  loginEventDialog.addEventListener('keydown', event => event.stopPropagation());
  loginEventDialog.onclick = e => {
    if (e.target === loginEventDialog) {
      bridge()?.protectJournalTap?.();
      return loginEventDialog.close();
    }
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.leClose != null) {
      bridge()?.protectJournalTap?.();
      return loginEventDialog.close();
    }
    if (btn.dataset.leClaim != null) {
      const b = bridge(), s = b.getState();
      const backup = claimBackup(s);
      const reward = b.claimDaily();
      if (!reward) return renderLoginEvent('');
      if (!b.saveAndRefresh()) {
        restoreClaim(s, backup);
        renderLoginEvent(tr('Chưa thể lưu. Hãy tải lại.', 'Save failed. Reload.'));
      } else {
        renderLoginEvent(tr('🎉 Đã nhận +$', '🎉 Claimed +$') + num(reward.cash) + ' & +' + reward.reputation + ' ★' +
          (reward.chests > 0 ? tr(' & +' + reward.chests + ' Rương', ' & +' + reward.chests + ' Chests') : ''));
      }
    }
  };

  function fleetComparison(s, board) {
    const title = tr('So sánh xe', 'Compare trucks');
    const modes = [['number',tr('Số xe','Truck number')], ['cash',tr('Tiền thu','Gross receipts')],
      ['cargo',tr('Kiện đã giao','Parcels delivered')]];
    const rows = board.compareFleet(s,fleetSort).map(r =>
      '<li data-fleet-number="'+r.number+'">' + line(tr('Xe ','Truck ')+r.number,
        r.trips ? '$'+num(r.cash)+' · '+num(r.cargo)+tr(' kiện',' parcels') : tr('Chưa có chuyến','No recorded trips')) +
      (r.trips ? '<small>'+r.trips+tr(' chuyến',' trips')+'</small>' : '')+'</li>').join('');
    return '<section class="fleet-comparison"><div class="forecast-title">' +
      '<img src="art/operations/fleet-medals.png" width="62" height="54" alt="">' +
      '<div><h4>'+title+'</h4><label>'+tr('Xếp theo ', 'Sort by ')+
      '<select id="cat-fleet-sort">'+modes.map(([key,label])=>'<option value="'+key+'"'+
      (key===fleetSort?' selected':'')+'>'+label+'</option>').join('')+'</select></label></div></div>'+
      '<ol>'+rows+'</ol></section>';
  }

  function stockReserve(s,board) {
    const mode=board.reserveMode(s), metrics=bridge().getMetrics();
    const target=board.reserveParcels(s,metrics);
    const labels={off:tr('Tắt','Off'),half:tr('Nửa xe','Half load'),full:tr('Một xe','One load')};
    return '<section class="stock-reserve"><img src="art/operations/stock-reserve.png" alt=""><div>'+
      action('stock-reserve',tr('Dự trữ: ','Reserve: ')+labels[mode],!s.stages.dispatch.hasManager)+
      '<small data-reserve-status>'+ (s.stages.dispatch.hasManager ?
        tr('Giữ lại ','Keep ')+target+tr(' kiện cho xuất tay. Quản lý chỉ lấy phần dư.',' parcels. Auto-load uses the surplus.') :
        tr('Cần quản lý Bãi Xe để tự động giữ hàng.','Hire the Dispatch manager to reserve stock.'))+
      '</small>'+action('stock-ship',tr('Xuất tay','Dispatch now'),
        target===0 || !!s.freightDesk?.hold || !s.trucks.some(t=>board.canDepart(t) && t.cargo+s.bufferOut>=1))+
      '</div></section>';
  }
  function roadQuota(s,board) {
    const limit=board.roadLimit(s), road=board.onRoad(s), bulk=!!s.stages.dispatch.hasManager && s.trucks.length>=2;
    return '<section class="road-quota"><img src="art/operations/road-quota.png" alt=""><div>'+
      action('road-limit',tr('Tự xuất: ','Auto departures: ')+(limit || tr('Không giới hạn','Unlimited')),!bulk)+
      '<small data-road-status>'+ (bulk ? tr('Đang trên đường: ','On road: ')+road+
      (limit&&road>=limit?tr(' · Tạm hết chỗ',' · Waiting for a slot'):'') :
      tr('Cần quản lý và ít nhất hai xe.','Requires a manager and two trucks.'))+'</small></div></section>';
  }
  function receiptFilters(s,board,rows) {
    const trucks=[...new Set([...s.trucks.map(t=>t.id),...board.history(s).map(r=>r.truckId),receiptTruck])]
      .filter(n=>Number.isSafeInteger(n)&&n>0).sort((a,b)=>a-b);
    const option=(v,t,current)=>'<option value="'+v+'"'+(v===current?' selected':'')+'>'+t+'</option>';
    const loads=[['all',tr('Mọi loại','All loads')],['full',tr('Đầy xe','Full loads')],['partial',tr('Chuyến lẻ','Partial loads')]];
    const count=rows.reduce((sum,r)=>sum+r.cargo,0), cash=rows.reduce((sum,r)=>sum+r.cash,0);
    return '<div class="receipt-filter"><img src="art/operations/receipt-sieve.png" alt=""><div>'+
      '<label>'+tr('Xe ','Truck ')+'<select id="cat-receipt-truck">'+
      option('',tr('Tất cả','All'),receiptTruck===null?'':String(receiptTruck))+
      trucks.map(n=>option(String(n),String(n),String(receiptTruck))).join('')+'</select></label> '+
      '<label>'+tr('Tải ','Load ')+'<select id="cat-receipt-load">'+
      loads.map(([v,t])=>option(v,t,receiptLoad)).join('')+'</select></label>'+
      '<small data-filter-total>'+rows.length+tr(' chuyến · ',' trips · ')+count+tr(' kiện · $',' parcels · $')+num(cash)+'</small></div></div>';
  }
  function lotPicker() {
    const opt=(n,label)=>'<option value="'+(n??'')+'"'+(manualLot===n?' selected':'')+'>'+label+'</option>';
    return '<div class="lot-picker"><img src="art/operations/load-split.png" alt=""><div><label>'+
      tr('Lô xuất theo xe: ','Per-truck load: ')+'<select id="cat-manual-lot">'+
      opt(null,tr('Tối đa sức chứa','Up to capacity'))+opt(1,tr('Tối đa 1 kiện','Up to 1 parcel'))+
      opt(2,tr('Tối đa 2 kiện','Up to 2 parcels'))+'</select></label><small>'+
      tr('Chỉ áp dụng cho nút Xuất xe n. Không dỡ kiện đã lên xe.',
         'Only affects Send truck n. Existing cargo is never unloaded.')+'</small></div></div>';
  }
  function dispatchBoard(s) {
    const board = window.CatDispatchBoard;
    if (!board) return '';
    const stateNames = {outbound:tr('Đang giao', 'Outbound'), returning:tr('Về bãi', 'Returning'),
      loading:tr('Đang chờ hàng', 'Loading')};
    const quotes=bridge().journalTruckQuotes(manualLot);
    const reports = board.fleet(s).map(r => '<section class="forecast-row" data-truck-phase="' + r.phase +
      '">' + line(tr('Xe ', 'Truck ') + r.number, r.held && r.phase==='loading' ? tr('Đang giữ tại bãi','Held at depot') : stateNames[r.phase]) +
      line(r.phase === 'returning' ? tr('Không chở hàng', 'Empty') :
        Math.min(r.cap, Math.floor(r.cargo)) + '/' + r.cap + tr(' kiện', ' parcels'),
        r.eta !== null ? tr('Còn ', 'ETA ') + r.eta + tr(' giây', ' sec') :
          r.batchingEta !== null ? tr('Chờ gom · ', 'Batching · ') + r.batchingEta + tr(' giây', ' sec') : '') +
      '<div class="depot-controls"><img alt="" src="art/operations/depot-hold.png">'+
      action('depot-'+r.number,r.held ? tr('Thả xe','Release truck') : tr('Giữ xe tại bãi','Hold at depot'))+
      (r.held && r.phase!=='loading' ? '<small>'+tr('Giữ khi về bãi','Hold on return')+'</small>' : '')+
      '</div><div class="depot-controls truck-key"><img alt="" src="art/operations/truck-key.png">'+
      action('truck-go-'+r.number,tr('Xuất xe ','Send truck ')+r.number,!quotes[r.number-1])+
      (quotes[r.number-1] ? '<small data-truck-quote>'+Math.round(quotes[r.number-1].cargo)+
        tr(' kiện · $',' parcels · $')+num(quotes[r.number-1].cash)+'</small>' : '')+
      '</div></section>').join('');
    const receipts=board.filterHistory(s,receiptTruck,receiptLoad);
    const entries = receipts.map(r => '<section class="forecast-row" data-receipt>' +
      line(tr('Xe ', 'Truck ') + r.truckId + ' · ' + num(r.cargo) + tr(' kiện', ' parcels'), '+$' + num(r.cash)) +
      '<small>' + (r.full ? tr('Đầy xe', 'Full load') : tr('Chuyến lẻ', 'Partial load')) + '</small></section>').join('');
    return '<article class="dispatch-board" aria-labelledby="cat-dispatch-board"><div class="forecast-title">' +
      '<img src="art/operations/dispatch-clipboard.png" width="80" height="64" alt="" />' +
      '<div><h3 id="cat-dispatch-board">' + tr('Bảng điều phối', 'Dispatch board') +
      '</h3><small>' + tr('Thời gian mô phỏng đến điểm giao hoặc về bãi.', 'Simulated time to destination or depot.') +
      '</small></div></div>' + lotPicker() + reports + '<section class="dispatch-policy">' +
      '<img src="art/operations/shift-timer.png" width="48" height="42" alt="" /><div>' +
      action('dispatch-batch', s.dispatchBatching === true ?
        tr('Chờ gom hàng: Bật', 'Batch shipments: On') :
        tr('Chờ gom hàng: Tắt', 'Batch shipments: Off'), !s.stages.dispatch.hasManager) +
      '<small>' + (s.stages.dispatch.hasManager ?
        tr('Lô lẻ chờ tối đa 8 giây; đầy xe đi ngay. Chỉ khi đang chơi.',
          'Wait up to 8 seconds on partial loads. Full trucks leave immediately. Active play only.') :
        tr('Cần thuê quản lý Bãi Xe.', 'Hire the Dispatch manager first.')) + '</small></div></section>' +
      stockReserve(s,board)+roadQuota(s,board)+ '<details' + (dispatchExpanded ? ' open' : '') +
      '><summary>' + tr('Biên nhận chuyến xe', 'Road trip receipts') + '</summary>' +
      fleetComparison(s,board) + receiptFilters(s,board,receipts) + '<div class="receipt-export"><img src="art/operations/csv-stack.png" alt="">'+
      action('receipt-csv',tr('Tải biên nhận CSV','Download receipts CSV'),!entries)+'</div>'+
      '<div class="trip-receipts">' +
      (entries || '<p data-empty-receipts>' + (receiptTruck===null && receiptLoad==='all' ?
        tr('Chưa ghi nhận chuyến xe nào.', 'No road trips recorded yet.') :
        tr('Không có chuyến khớp bộ lọc.','No trips match the filters.')) + '</p>') + '</div>' +
      '<small>' + tr('Tối đa 10 chuyến xe gần nhất; không gồm thu nhập offline.', 'Latest 10 road trips. Excludes offline earnings.') +
      '</small></details></article>';
  }

  function bufferBeacon(s, g) {
    const capacity = [
      ['sort', tr('Chờ phân loại', 'Waiting to sort'), s.bufferIn, g.bufferInCap],
      ['ship', tr('Chờ xuất xe', 'Waiting to ship'), s.bufferOut, g.bufferOutCap]
    ].map(([id, name, actual, cap]) => {
      const ratio = Math.max(0, actual / Math.max(1, cap));
      const level = ratio >= 1 ? 'full' : ratio >= .8 ? 'near' : 'normal';
      return {id, name, actual, cap, ratio, level};
    });
    const labels = {full:tr('Đầy', 'Full'), near:tr('Gần đầy', 'Nearly full'), normal:tr('Còn chỗ', 'Space available')};
    const detail = new Intl.NumberFormat(bridge().language()==='en' ? 'en-US' : 'vi-VN', {maximumFractionDigits:2});
    const rows = capacity.map(({id,name,actual,cap,ratio,level}) =>
      '<section data-buffer="'+id+'" data-level="'+level+'">' +
      line(name, labels[level] + ' · ' + detail.format(actual) + '/' + detail.format(cap) + tr(' kiện', ' parcels')) +
      '<progress aria-label="'+name+'" max="1" value="'+Math.min(1,ratio)+'"></progress></section>');
    const focus = capacity[1].level === 'full' ? 1 : capacity[0].level === 'full' ? 0 :
      capacity[1].level === 'near' ? 1 : capacity[0].level === 'near' ? 0 : -1;
    return '<article class="buffer-beacon" aria-labelledby="buffer-beacon-title"><div class="forecast-title">' +
      '<img src="art/operations/buffer-beacon.png" width="70" height="60" alt="">' +
      '<h3 id="buffer-beacon-title">'+tr('Đèn báo ùn kiện','Buffer beacon')+'</h3></div>'+rows.join('')+
      '<small>'+ (focus === 1 ? tr('Ưu tiên chất hàng và xuất xe.', 'Load and dispatch a truck first.') :
        focus === 0 ? tr('Ưu tiên phân loại để giải phóng kho nhận.', 'Sort parcels to free up receiving space.') :
          tr('Hai kho đệm còn chỗ.', 'Both buffers have space.'))+'</small></article>';
  }

  function hallShortcuts(b, preferred) {
    const canJump=b.canJournalJump();
    const labels={inbound:tr('Cửa Hàng','Shop'),sorting:tr('Kho Hàng','Warehouse'),dispatch:tr('Bãi Xe','Dispatch')};
    return '<section class="hall-shortcuts" aria-label="'+tr('Đi tới công đoạn','Jump to station')+'">'+
      '<img src="art/operations/hall-sign.png" alt=""><div>'+
      '<small>'+ (canJump ? tr('Đi tới công đoạn','Jump to station') :
        tr('Lối tắt mở sau khi kết thúc hướng dẫn hoặc đóng bảng đang mở.',
          'Shortcuts unlock after the guide or open panel is closed.'))+'</small>'+
      '<div class="hall-shortcut-buttons">'+stages.map(stage =>
        action('hall-'+stage,labels[stage]+(stage===preferred ? tr(' · Ưu tiên',' · Priority') : ''),!canJump)).join('')+
      '</div></div></section>';
  }
  function shopSign(s,b) {
    const paused=intakePaused(s), available=b.canJournalJump()&&!drainingShops.has(s);
    return '<article class="shop-sign" data-shop-paused="'+paused+'"><div class="forecast-title">'+
      '<img src="art/operations/shop-sign.png" alt=""><div><h3>'+tr('Đón khách','Customer intake')+'</h3>'+
      '<small>'+ (paused ? tr('Không đón thêm. Khách đang đợi vẫn được phục vụ.',
        'No new arrivals. Waiting customers still get served.') :
        tr('Cửa hàng đang đón khách mới.','The shop is accepting new arrivals.'))+'</small></div></div>'+
      action('intake-pause',paused?tr('Đón khách lại','Resume intake'):tr('Ngưng đón khách mới','Pause new arrivals'),!available)+
      '</article>';
  }
  function stageSwitcher(s,b) {
    const available=b.canJournalJump();
    return '<article class="stage-switcher"><div class="forecast-title"><img src="art/operations/stage-switch.png" alt=""><div>'+
      '<h3>'+tr('Công tắc tự động','Automation switches')+'</h3><small>'+
      tr('Dừng từng khâu trong phiên, vẫn dùng tay được.','Pause individual stages in this session. Manual control stays available.')+
      '</small></div></div>'+stages.map(id=>{
        const hired=s.stages[id].hasManager, paused=managerPaused(s,id);
        return '<section data-switch="'+id+'" data-paused="'+paused+'">'+line(names()[id],
          !hired ? tr('Chưa thuê','Not hired') : paused ? tr('Đang dừng','Paused') : tr('Đang tự động','Running'))+
          action('manager-stage-'+id,paused?tr('Bật lại','Resume'):tr('Tạm dừng','Pause'),!available||!hired)+
          '</section>';
      }).join('')+'</article>';
  }
  function cleanupShift(s,b) {
    const running=drainingShops.has(s), done=drainedShops.has(s), cut=drainWork(s);
    const paused=stages.filter(id=>managerPaused(s,id)).map(id=>names()[id]);
    const onHold=s.trucks.some(t=>window.CatDispatchBoard.held(t)&&t.cargo>=1);
    const retained=window.CatDispatchBoard.reserveParcels(s,b.getMetrics());
    const hint=running&&cut.pending ? (onHold?tr('Xe có hàng đang bị giữ.','A loaded truck is held.') :
      retained>0 && s.bufferOut>0 && s.bufferOut<=retained+.001 ?
        tr('Đang còn hàng dự trữ. Xuất tay hoặc tắt dự trữ.','Reserve stock remains. Send it manually or clear the reserve.') :
      paused.length ? tr('Đang dừng: ','Paused: ')+paused.join(', ') : '') : '';
    const state=running?'running':done?'done':'ready';
    return '<article class="cleanup-shift" data-cleanup="'+state+'"><div class="forecast-title">'+
      '<img src="art/operations/shift-cleanup.png" alt=""><div><h3>'+tr('Ca dọn kho','Clear-out shift')+'</h3>'+
      '<small data-cleanup-state>'+ (running?tr('Đang dọn · tạm không đón thêm khách.','Clearing current work · no new customers.') :
        done?tr('Đã dọn xong và tự mở cửa.','Cleared the backlog and reopened.') :
        tr('Xử lý phần đang có rồi tự đón khách lại.','Finish the backlog and reopen automatically.'))+'</small></div></div>'+
      line(tr('Còn lại','Remaining'),cut.waiting+tr(' khách · ',' customers · ')+num(cut.buffer)+tr(' kiện · ',' parcels · ')+cut.road+tr(' xe',' trucks'))+
      (hint?'<p data-cleanup-hint>'+hint+'</p>':'')+
      action('cleanup-shift',running?tr('Hủy ca, mở cửa ngay','Cancel and reopen'):tr('Bắt đầu ca dọn','Start clear-out'),
        !running&&(!cut.pending||pausedShops.has(s)||!b.canJournalJump()))+'</article>';
  }
  const advancedKey = 'cat_journal_advanced_v1';
  const readAdvanced = () => { try { return localStorage.getItem(advancedKey) === '1'; } catch { return false; } };
  const writeAdvanced = on => { try { localStorage.setItem(advancedKey, on ? '1' : '0'); } catch {} };
  // Advanced tools stay visible while any of their settings is active, so nothing is hidden and stuck.
  function advancedForced(s) {
    if (intakePaused(s) || drainingShops.has(s) || stages.some(id => managerPaused(s, id))) return true;
    const board = window.CatDispatchBoard;
    if (!board) return false;
    try {
      return (Array.isArray(s.trucks) && s.trucks.some(t => board.held(t))) ||
        board.reserveMode(s) !== 'off' || board.roadLimit(s) > 0 || s.dispatchBatching === true;
    } catch { return false; }
  }
  function operations(s, b) {
    const g = b.getMetrics();
    const fleet = g.truckCount * g.truckCapacity / g.tripTime;
    const rates = [g.inboundRate, g.sortRate, Math.min(g.dispatchRate, fleet)];
    const firstTrip = !s.totalDelivered && s.simTimeSec < 600;
    const slow = firstTrip ? (s.bufferOut || s.trucks.some(t => t.cargo) ? 'dispatch' : s.bufferIn ? 'sorting' : 'inbound')
      : fleet < g.effectiveThroughput ? 'dispatch' : g.bottleneck;
    const hints = {
      inbound: !firstTrip && g.shopIdle ? tr('Tăng sức hút để có thêm khách.', 'Increase attraction to bring in customers.') : tr('Nhận thêm hàng tại cửa hàng.', 'Receive more parcels at the shop.'),
      sorting: tr('Lên kho phân loại để giải phóng hàng chờ.', 'Sort queued parcels upstairs.'),
      dispatch: fleet < g.effectiveThroughput ? tr('Tăng sức chở hoặc rút ngắn chuyến xe.', 'Increase truck capacity or shorten trips.') : tr('Chất hàng và cho xe xuất bến.', 'Load parcels and dispatch trucks.')
    };
    const managers = stages.filter(id => s.stages[id].hasManager).length;
    let html = card(tr('Ưu tiên · ', 'Priority · ') + names()[slow], hints[slow] + hallShortcuts(b,slow) +
      (s.simTimeSec < 600 ? '<p>' + tr('Nhập → Phân loại → Xuất xe. Thuê quản lý để tiếp tục kiếm tiền khi rời game.', 'Receive → Sort → Dispatch. Hire managers for offline income.') + '</p>' : ''), true);
    if (s.simTimeSec < 600 && managers < 3) {
      const next = stages.find(id => !s.stages[id].hasManager);
      const cost = b.hireCost(next);
      html += card(tr('Tự động hóa · ', 'Automate · ') + names()[next],
        '<progress max="' + cost + '" value="' + Math.min(cost, s.cash) + '"></progress>' +
        (s.cash >= cost ? tr('Đủ vốn! Mở Nâng cấp để thuê quản lý.', 'Ready! Hire a manager in Upgrades.') :
          tr('Cần thêm ', 'Still needed ') + '$' + num(cost - s.cash)));
    }
    const forced = advancedForced(s), advanced = forced || readAdvanced();
    if (advanced) html += shopSign(s,b) + cleanupShift(s,b) + stageSwitcher(s,b) + bufferBeacon(s,g) + dispatchBoard(s);
    html += card(tr('Năng suất dự kiến', 'Estimated throughput'), stages.map((id, i) =>
      line(names()[id], rates[i].toFixed(2) + tr(' kiện/s', ' parcels/s')) +
      '<progress max="' + Math.max(...rates, 0.01) + '" value="' + rates[i] + '"></progress>' +
      '<small>' + (s.stages[id].hasManager ? tr('Tự động', 'Automated') : tr('Thuê quản lý', 'Hire manager') + ' $' + num(b.hireCost(id))) + '</small>'
    ).join('') +
      line(tr('Doanh thu dự kiến', 'Estimated revenue'), '$' + num(Math.min(g.effectiveThroughput, fleet) * g.parcelValue) + '/s'));
    const info = typeof b.offlineInfo === 'function' ? b.offlineInfo() :
      { shares: [0, 0.2, 0.35, 0.5], boostSec: 300, boostMult: 1.5, capSec: g.offlineCapSec };
    const capSec = Number.isFinite(info.capSec) ? info.capSec : (g.offlineCapSec || 0);
    const boostMin = Math.round((info.boostSec || 0) / 60);
    html += card(tr('Khi rời kho', 'Offline income'),
      line(tr('Quản lý', 'Managers'), managers + '/3 · ' + Math.round((info.shares?.[managers] || 0) * 100) + '%') +
      '<small>' + tr('của doanh thu bền vững', 'of sustainable revenue') + '</small>' +
      line(tr(boostMin + ' phút đầu', 'First ' + boostMin + ' minutes'), '×' + info.boostMult) +
      line(tr('Giới hạn', 'Limit'), Math.round(capSec / 360) / 10 + 'h') +
      (managers === 0 ? '<p>' + tr('Thuê ít nhất một quản lý để có thu nhập khi vắng mặt.', 'Hire at least one manager to earn while away.') + '</p>' :
        line(tr('Ước tính 1 giờ từ đầu', 'Fresh 1h estimate'), '$' + num(b.offlineEstimate(3600))) +
        line(tr('Ước tính khi vắng đủ giới hạn', 'Estimate at the cap'), '$' + num(b.offlineEstimate(capSec))) +
        '<small>' + tr('Giới hạn và hệ số ' + boostMin + ' phút đầu tính lại sau khi bạn chơi 5 phút và giao được hàng.',
          'The limit and the ' + boostMin + '-minute boost start over after you play 5 minutes and deliver.') + '</small>'));
    html += '<article class="advanced-tools"><h3>' + tr('Công cụ nâng cao', 'Advanced tools') + '</h3><p>' +
      tr('Ngưng đón khách, ca dọn kho, công tắc từng khâu và bảng điều phối xe.', 'Pause intake, clear-out shift, per-stage switches and the dispatch board.') +
      (forced ? ' ' + tr('Đang hiện vì có thiết lập nâng cao đang bật.', 'Shown because an advanced setting is active.') : '') + '</p>' +
      action('advanced-toggle', advanced ? tr('Ẩn công cụ nâng cao', 'Hide advanced tools') : tr('Hiện công cụ nâng cao', 'Show advanced tools'), forced) +
      '</article>';
    return html;
  }

  function orderTime(seconds) {
    const n=Math.max(0,Math.ceil(seconds));
    if (n>=86400) return (n/86400).toFixed(1)+tr(' ngày','d');
    if (n>=3600) return Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m';
    return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  }
  function orderTicket(s) {
    const order=s.activeOrder;
    const title=tr('Phiếu đơn khách','Customer ticket');
    const valid=order && Number.isFinite(order.targetParcels) && order.targetParcels>0 &&
      Number.isFinite(order.progress) && order.progress>=0;
    const ratio=valid ? Math.min(1,order.progress/order.targetParcels) : 0;
    const text=valid ? (order.completed ? tr('Đã xong · nhận thưởng trong Hợp Đồng.','Complete · claim in Contracts.') :
      tr('Còn ','Remaining ')+ orderTime(order.targetParcels-order.progress)+tr(' chơi mô phỏng.',' simulated play.')) :
      tr('Chưa có đơn khách đang làm.','No active customer order.');
    return '<article class="order-ticket"><div class="forecast-title">'+
      '<img src="art/operations/order-ticket.png" alt=""><div><h3>'+title+'</h3>'+
      '<span data-ticket-status>'+text+'</span></div></div>'+
      (valid ? '<progress max="1" value="'+ratio+'" aria-label="'+title+'"></progress>' : '')+
      action('pin-order',pinnedOrder===order&&valid?tr('Bỏ ghim','Unpin'):tr('Ghim lên màn chơi','Pin in game'),!valid)+
      '</article>';
  }
  // Return short pinned order countdown text for the in-frame Phaser Journal button.
  function getPinnedLabel(s) {
    if (!s) {
      const b = bridge();
      if (!b) return null;
      s = b.getState();
    }
    if (pinnedOrder && s.activeOrder !== pinnedOrder) pinnedOrder = null;
    if (!pinnedOrder) return null;
    return pinnedOrder.completed ? tr('Xong', 'Done') : orderTime(pinnedOrder.targetParcels - pinnedOrder.progress);
  }
  function missions(s, b) {
    const daily = b.daily();
    const done = daily.claimable ? daily.day - 1 : (s.dailyStreak - 1) % 7 + 1;
    let html = orderTicket(s) + card(tr('Điểm danh 7 ngày', '7-day check-in'),
      '<div class="days">' + Array.from({length: 7}, (_, i) => i < done ? '<b class="done">✓</b>' : '<b>' + (i + 1) + '</b>').join('') + '</div>' +
      action('daily', daily.claimable ? tr('Nhận ', 'Claim ') + '$' + num(daily.cash) + ' · +' + daily.reputation + ' ★' + chestText(daily.chests) : tr('Đã nhận hôm nay', 'Claimed today'), !daily.claimable) +
      '<button class="event-cta" data-action="open-login-event">🎁 ' + tr('Mở Khung Sự Kiện Đăng Nhập 7 Ngày', 'Open 7-Day Login Event Frame') + '</button>' +
      '<p><small>' + tr('Đổi ngày lúc 0h, tuần mới từ thứ Hai (GMT+7).', 'Resets at midnight and on Mondays (GMT+7).') + '</small></p>', true);
    for (const task of tasks(s)) {
      const ready = task.count >= task.target;
      html += card(task.group + ' · ' + task.label,
        '<progress value="' + task.count + '" max="' + task.target + '"></progress>' +
        line(num(Math.min(task.count, task.target)) + '/' + num(task.target),
          action(task.id,
            task.claimed ? '✓' : (ready ? tr('Nhận ', 'Claim ') : '') + '$' + num(task.cash), task.claimed || !ready)));
    }
    if (!s.journal.event) html += card(tr('Chuyến tốc hành cuối tuần', 'Weekend express'), tr('Thứ Bảy và Chủ nhật · Giao hàng để nhận thưởng.', 'Saturday and Sunday · Deliver parcels for a bonus.'));
    return html;
  }

  function cats(s, b) {
    const deck = b.getDeck();
    let html = card(tr('Đội hình · ', 'Team · ') + deck.length + '/3',
      tr('Kích hoạt khi một kỹ năng khác đang chạy để cộng 5 giây. Đổi đội trong thẻ quản lý.', 'Chain skills for 5 extra seconds. Change your team in manager cards.') +
      deck.map(id => {
        const skill = s.v46Skills?.[id];
        const seconds = Math.ceil(Math.max(skill?.cooldownRemaining || 0, skill?.activeRemaining || 0));
        return line(names()[id], action('skill-' + id, seconds ? seconds + 's' : tr('Dùng', 'Use'), seconds > 0));
      }).join(''), true);
    const tiers = b.collection();
    html += card(tr('Bộ sưu tập', 'Collection') + ' · ' + tiers.filter(t => s.gachaCats?.[t.rank]?.level).length + '/7',
      tr('Bảo hiểm lượt tiếp theo · ', 'Guaranteed within · ') + 'A+ ≤ ' + (10 - (s.gachaPityA || 0)) + ' · S+ ≤ ' + (30 - (s.gachaPityS || 0)));
    for (const t of tiers) {
      const cat = s.gachaCats?.[t.rank];
      html += '<article class="cat"><img alt="' + t.rank + '" src="cat-cards-art/cat-rank-' + t.rank + '.webp"><div><b>' + t.rank + ' · ' + tr(t.nameVi, t.nameEn) + '</b><br>' +
        (cat?.level ? 'Lv. ' + num(cat.level) + ' · ' + num(cat.shards) + '/' + num(cat.level * 2) + tr(' mảnh', ' shards') : tr('Chưa nhận', 'Locked')) +
        '<br><small>' + (t.rate * 100).toFixed(1) + '% · +' + Math.round(t.spdPerLv * 100) + '% ⚡ · +' + Math.round(t.valPerLv * 100) + '% $</small></div></article>';
    }
    return html;
  }

  function forecast(b) {
    const rate = n => new Intl.NumberFormat(b.language() === 'en' ? 'en-US' : 'vi-VN',
      { maximumFractionDigits: 2 }).format(n);
    const throughput = tr('kiện/s', 'parcels/s'), cash = tr('$/giây', '$/sec');
    const cards = stages.map(id => {
      const q = b.forecastStage(id);
      if (!q) return '';
      const { before, after } = q;
      const delta = Math.abs(after.throughput - before.throughput);
      const short = q.affordable ? tr('Đủ tiền', 'Affordable') :
        tr('Còn thiếu $', 'Need $') + num(q.gap);
      return '<section class="forecast-row" data-forecast="' + id + '">' +
        line(names()[id] + ' · ' + q.current + ' → ' + q.next, '$' + num(q.cost)) +
        line(tr('Qua cả kho', 'Across warehouse'), rate(before.throughput) + ' → ' +
          rate(after.throughput) + ' ' + throughput) +
        line(tr('Doanh thu', 'Revenue'), rate(before.revenue) + ' → ' + rate(after.revenue) + ' ' + cash) +
        '<small>' + short + ' · ' + (delta < .005 ? tr('Lưu lượng gần như không đổi.', 'Throughput barely changes.') :
          tr('Ưu tiên sau nâng: ', 'Priority after upgrading: ') + names()[after.bottleneck]) + '</small></section>';
    }).join('');
    return '<article class="forecast" aria-labelledby="cat-forecast-title"><div class="forecast-title">' +
      '<img src="art/operations/forecast-gauge.png" width="80" height="64" alt="" />' +
      '<div><h3 id="cat-forecast-title">' + tr('Nâng cấp thử +1', 'Preview a +1 upgrade') +
      '</h3><small>' + tr('Chỉ xem trước, không tiêu tiền. Ước tính theo điều kiện hiện tại.',
        'Preview only, no spending. Estimates assume current conditions.') + '</small></div></div>' + cards + '</article>';
  }

  // Use the engine's actual prices and full-load quote, including active bonuses.
  function economy(s, b) {
    const g = b.getMetrics();
    const payout = b.fullTruckQuote();
    const next = stages.find(id => !s.stages[id].hasManager);
    const money = value => '$' + num(value);
    const prices = stages.map(id => line(names()[id], s.stages[id].hasManager
      ? tr('Đã tự động', 'Automated') : money(b.hireCost(id)))).join('');
    const waiting = s.bufferOut >= g.truckCapacity ? 'dispatch' :
      s.bufferIn >= 1 && s.bufferOut < 1 ? 'sorting' : g.bottleneck;
    const action = {
      inbound: tr('Hàng vào chậm. Nhận thêm khách trước khi tăng sức chở.', 'Intake is slow. Receive more customers before adding trucks.'),
      sorting: tr('Kiện chờ soạn đang tích lại. Tăng cấp Kho Hàng để xe có hàng chạy.', 'Sort faster so trucks have parcels to carry.'),
      dispatch: tr('Ưu tiên xuất xe. Nếu hàng đã soạn thường xuyên bị tồn, tăng cấp Bãi Xe.', 'Dispatch first. Upgrade the loading bay if packed parcels keep piling up.')
    };
    let html = card(tr('Tiền về khi nào?', 'When do you earn?'),
      line(tr('Số dư', 'Balance'), money(s.cash)) +
      line(tr('Một xe đầy', 'Full truck'), num(g.truckCapacity) + tr(' kiện', ' parcels') + ' → ' + money(payout)) +
      '<p>' + tr('Nhập và Soạn chuẩn bị hàng. Khi giao xong, bạn nhận tiền theo số kiện × giá mỗi kiện, cộng thưởng đầy xe.',
        'Receive and sort first. On delivery, earn parcel count × parcel value, plus a full-load bonus.') + '</p>' +
      '<small>' + tr('Ước tính theo giá hiện tại, chưa tính thưởng nhiệm vụ.', 'Current estimate, excluding quest rewards.') + '</small>', true);
    html += forecast(b);
    if (next) {
      const gap = Math.max(0, b.hireCost(next) - s.cash);
      html += card(tr('Mục tiêu · Tự động ', 'Goal · Automate ') + names()[next],
        gap ? tr(`Còn thiếu ${money(gap)}. Khoảng ${num(Math.ceil(gap / payout))} chuyến đầy xe nếu giá giữ nguyên và bạn không chi thêm.`,
          `Short by ${money(gap)}. About ${num(Math.ceil(gap / payout))} full loads at current prices without spending.`)
          : tr('Đủ tiền! Mở Nâng Cấp → Dây chuyền chính → Tự động ở dòng tương ứng.', 'Ready! Open Upgrades → Core Chain → Auto on the matching row.'));
    }
    html += card(tr('Tăng cấp hay thuê mèo?', 'Upgrade or automate?'),
      '<p>' + tr('Nút + Cấp tăng năng suất. Nút Tự động thuê mèo làm thay bạn ở đúng một khâu. Mỗi khâu chỉ cần thuê một lần.',
        'Level up for productivity. Auto hires a manager for one stage. Pay once per stage.') + '</p>' + prices);
    html += card(tr('Nên đầu tư vào đâu?', 'Where to invest?'), '<p>' + action[waiting] + '</p>' +
      line(tr('Giá tăng 1 cấp · ', 'One level · ') + names()[waiting], money(b.upgradeCost(waiting))));
    return html + card(tr('Nguồn thu khác', 'Other income'),
      tr('Nhận thưởng nhiệm vụ, hoàn thành đơn khách và hợp đồng. Có ít nhất một quản lý thì kho có thu nhập khi vắng mặt. Xem mức và giới hạn ở tab Vận hành.',
        'Claim quests, orders and contracts. Hire a manager to unlock offline earnings. See rates and caps under Operations.'));
  }

  function throughputChart(s) {
    const bins=window.CatDispatchBoard?.recentFlow(s) || [0,0,0,0,0,0];
    const total=bins.reduce((a,b)=>a+b,0), max=Math.max(1,...bins);
    return '<article class="throughput-chart" aria-labelledby="throughput-chart-title"><div class="forecast-title">'+
      '<img src="art/operations/throughput-meter.png" width="80" height="64" alt=""><div>'+
      '<h3 id="throughput-chart-title">'+tr('Nhịp giao hàng · 60 giây','Delivery pace · 60 seconds')+'</h3>'+
      '<strong data-flow-total="'+total+'">'+num(total)+tr(' kiện đã giao',' parcels delivered')+'</strong></div></div>'+
      '<ol>'+bins.map((cargo,i)=>{
        const start=(5-i)*10, range=start+'–'+(start+9);
        return '<li data-flow-count="'+cargo+'"><strong>'+num(cargo)+'</strong>'+
          '<div class="flow-bar" aria-hidden="true" style="--fill:'+Math.round(100*cargo/max)+'%"></div><span>'+range+'</span></li>';
      }).join('')+'</ol><small>'+tr('Giây mô phỏng trước hiện tại. Chỉ chuyến xe trực tiếp trong phiên này.',
        'Simulated seconds ago. Live road trips this session only.')+'</small>'+
      (total ? '' : '<p data-flow-empty>'+tr('Chưa có chuyến đã giao trong khoảng này.',
        'No deliveries in this window.')+'</p>')+'</article>';
  }

  function parcelGoal(s) {
    const goal=window.CatDispatchBoard?.goal(s);
    const done=goal?.done||0, target=goal?.target||0;
    return '<article class="parcel-goal" data-goal-target="'+target+'" data-goal-done="'+done+'">'+
      '<div class="forecast-title"><img src="art/operations/parcel-goal.png" alt=""><div>'+
      '<h3>'+tr('Mốc giao hàng tự chọn','Personal delivery goal')+'</h3>'+
      '<small>'+tr('Chỉ tính chuyến trực tiếp sau khi đặt mốc. Không thưởng.',
        'Counts live road deliveries after setting a goal. No rewards.')+'</small></div></div>'+
      '<p data-goal-status>'+(!goal ? tr('Chưa đặt mốc.','No goal selected.') :
        done===target ? tr('Đạt mốc ', 'Goal met: ')+target+tr(' kiện.',' parcels.') :
          done+'/'+target+tr(' kiện đã giao.',' parcels delivered.'))+'</p>'+
      (goal?'<progress max="'+target+'" value="'+done+'" aria-label="'+tr('Tiến độ giao hàng','Delivery progress')+'"></progress>':'')+
      '<div class="goal-actions">'+[4,12,24].map(n=>action('goal-'+n,n+tr(' kiện',' parcels'),target===n)).join('')+
      (goal?action('goal-0',tr('Xóa mốc','Clear')):'')+'</div></article>';
  }
  function loadStreak(s) {
    const stat=window.CatDispatchBoard.streak(s);
    return '<article class="load-streak" data-streak-current="'+(stat?.now??'off')+'" data-streak-best="'+(stat?.best??'off')+'">'+
      '<div class="forecast-title"><img src="art/operations/load-streak.png" alt=""><div><h3>'+
      tr('Ba xe đầy liên tiếp','Three full loads in a row')+'</h3><small>'+
      tr('Chuyến lẻ cắt chuỗi. Không có thưởng.','A partial load breaks the streak. No bonus.')+'</small></div></div>'+
      '<p data-streak-status>'+ (stat ? tr('Chuỗi ','Streak ')+stat.now+tr(' · Tốt nhất ',' · Best ')+stat.best+
      (stat.best>=3?tr(' · Đạt',' · Complete'):'') : tr('Chưa bắt đầu.','Not started.'))+'</p>'+
      action('toggle-streak',stat?tr('Kết thúc thử thách','End challenge'):tr('Bắt đầu thử thách','Start challenge'))+
      '</article>';
  }
  function analytics(s) {
    const today = s.journal.today;
    return parcelGoal(s) + loadStreak(s) + throughputChart(s) + card(tr('Hoạt động hôm nay', 'Today'), line(tr('Phút chơi', 'Minutes played'), num((s.simTimeSec - today.seconds) / 60)) +
      line(tr('Giao hàng', 'Deliveries'), num(s.totalDelivered - today.delivered)) +
      line(tr('Nâng cấp', 'Upgrades'), num(s.stats.upgradesBought - today.upgrades)) +
      line(tr('Dùng kỹ năng', 'Skill uses'), num(s.stats.skillsUsed - today.skills)), true) +
      card(tr('Từ khi mở kho', 'Lifetime'), line(tr('Đã giao', 'Delivered'), num(s.totalDelivered)) +
        line(tr('Tổng thu', 'Revenue'), '$' + num(s.totalEarned)) +
        line(tr('Đơn khách', 'Customer orders'), num(s.stats.ordersCompleted)) +
        line(tr('Hợp đồng', 'Contracts'), num(s.stats.contractsClaimed)) +
        line(tr('Mở rương', 'Chests'), num(s.stats.chestsOpened)) +
        line(tr('Ngày điểm danh', 'Check-ins'), num(s.dailyStreak)));
  }

  function render() {
    const b = bridge(), s = b.getState();
    update(s, true);
    getPinnedLabel(s);
    dialog.querySelector('h2').textContent = tr('Sổ tay kho', 'Warehouse journal');
    const titles = [tr('Vận hành', 'Operations'), tr('Kinh tế', 'Economy'), tr('Thưởng', 'Rewards'), tr('Mèo', 'Cats'), tr('Thống kê', 'Stats')];
    dialog.querySelector('nav').innerHTML = titles.map((title, i) =>
      '<button aria-pressed="' + (i === tab) + '" data-tab="' + i + '">' + title + '</button>').join('');
    lastContent = [operations, economy, missions, cats, analytics][tab](s, b);
    main.innerHTML = lastContent;
  }

  // Open the Warehouse Journal dialog (jump to Rewards tab if an order is pinned).
  function openJournal() {
    const b = bridge();
    if (!b) return;
    if (pinnedOrder && b.getState().activeOrder === pinnedOrder) tab = 2;
    render();
    message.textContent = '';
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  window.WarehouseJournal = {
    update: (s, ...args) => { updateDrain(s); update(s, ...args); },
    intakePaused,
    managerPaused,
    open: openJournal,
    openLoginEvent,
    hasReady,
    isDailyClaimable,
    getPinnedLabel
  };

  dialog.addEventListener('keydown', event => event.stopPropagation());
  main.addEventListener('toggle', event => {
    if (event.target.matches('.dispatch-board details')) dispatchExpanded = event.target.open;
  }, true);

  main.addEventListener('change', e => {
    if(e.target.id==='cat-manual-lot') {
      const selected=e.target.value;
      manualLot=selected==='1'||selected==='2'?Number(selected):null;
      render();
      main.querySelector('#cat-manual-lot')?.focus({preventScroll:true});
      return;
    }
    if (e.target.id==='cat-receipt-truck' || e.target.id==='cat-receipt-load') {
      const v=e.target.value;
      if(e.target.id==='cat-receipt-truck') receiptTruck=/^[1-9]\d*$/.test(v)&&Number.isSafeInteger(+v)?+v:null;
      else if(['all','full','partial'].includes(v)) receiptLoad=v;
      render();
      main.querySelector('#'+e.target.id)?.focus({preventScroll:true});
      return;
    }
    if (e.target.id !== 'cat-fleet-sort'  || !['number','cash','cargo'].includes(e.target.value)) return;
    fleetSort = e.target.value;
    const source = document.createElement('template');
    source.innerHTML = fleetComparison(bridge().getState(), window.CatDispatchBoard);
    main.querySelector('.fleet-comparison ol').replaceWith(source.content.querySelector('ol'));
  });

  dialog.onclick = e => {
    if (e.target === dialog) {
      bridge()?.protectJournalTap?.();
      dialog.close();
      return;
    }
    const button = e.target.closest('button');
    if (!button) return;
    const { close, tab: index, action: id } = button.dataset;
    if (close != null) {
      bridge()?.protectJournalTap?.();
      dialog.close();
      return;
    }
    message.textContent = '';
    if (index != null) {
      tab = Number(index);
      render();
      dialog.scrollTop = 0;
      return;
    }
    if (id === 'open-login-event') {
      dialog.close();
      return openLoginEvent();
    }
    const b = bridge(), s = b.getState();
    update(s, true);
    if (id === 'advanced-toggle') {
      if (!advancedForced(s)) writeAdvanced(!readAdvanced());
      return render();
    }
    if (/^truck-go-[1-9]\d*$/.test(id || '')) {
      const number=Number(id.slice(9));
      const result=b.journalDispatchTruck(number,manualLot);
      message.textContent=result.dispatched ?
        tr('Đã xuất xe ','Dispatched truck ')+number+'.' :
        tr('Xe đã chọn chưa sẵn sàng.','Selected truck is unavailable.');
      render();
      return;
    }
    if (/^depot-[1-9]\d*$/.test(id || '')) {
      window.CatDispatchBoard?.toggleHold(s,Number(id.slice(6)));
      render();
      main.querySelector('[data-action="'+id+'"]')?.focus({preventScroll:true});
      return;
    }
    if (/^hall-(inbound|sorting|dispatch)$/.test(id || '')) {
      if (b.journalJump(id.slice(5))) dialog.close();
      else {
        render();
        message.textContent=tr('Lối tắt hiện chưa mở.','Shortcut not available yet.');
      }
      return;
    }
    if (id === 'receipt-csv') {
      const csv=window.CatDispatchBoard?.receiptCSV(s,receiptTruck,receiptLoad);
      if (!csv) return;
      const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
      const download=document.createElement("a");
      download.download="Cat-Logistics-road-receipts.csv";
      download.href=url;
      download.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      message.textContent=tr("Đã tạo CSV của các chuyến gần nhất.","CSV prepared for recent trips.");
      return;
    }
    if (/^manager-stage-(inbound|sorting|dispatch)$/.test(id || '')) {
      const stage=id.slice(14);
      if(b.canJournalJump() && s.stages[stage].hasManager) {
        let state=stagePauses.get(s);
        if(!state) stagePauses.set(s,state=new Set());
        if(state.has(stage)) state.delete(stage); else state.add(stage);
        b.refreshManagerControls();
      }
      return render();
    }
    if (id === 'cleanup-shift') {
      if(drainingShops.delete(s)) drainedShops.delete(s);
      else if(!pausedShops.has(s) && drainWork(s).pending && b.canJournalJump()) {
        drainedShops.delete(s);
        drainingShops.add(s);
      }
      return render();
    }
    if (id === 'intake-pause') {
      if (b.canJournalJump() && !drainingShops.has(s)) {
        if (intakePaused(s)) pausedShops.delete(s); else pausedShops.add(s);
      }
      return render();
    }
    if (id==='toggle-streak') {
      window.CatDispatchBoard.toggleStreak(s);
      render();
      dialog.querySelector('[data-tab="4"]')?.focus({preventScroll:true});
      return;
    }
    if (/^goal-(0|4|12|24)$/.test(id || '')) {
      window.CatDispatchBoard?.chooseGoal(s,Number(id.slice(5)));
      render();
      dialog.querySelector('[data-tab="4"]')?.focus({preventScroll:true});
      return;
    }
    if (id === 'pin-order') {
      if (s.activeOrder && s.activeOrder.targetParcels>0) pinnedOrder=pinnedOrder===s.activeOrder?null:s.activeOrder;
      render();
      dialog.querySelector('[data-tab="2"]')?.focus({preventScroll:true});
      return;
    }
    if (id === 'road-limit') {
      const old=s.roadLimit;
      if(window.CatDispatchBoard?.cycleRoadLimit(s) && !b.saveAndRefresh()) {
        if (old===undefined) delete s.roadLimit; else s.roadLimit=old;
        message.textContent=tr('Chưa thể lưu. Hãy tải lại.','Save failed. Reload.');
      }
      render();
      main.querySelector('[data-action="road-limit"]')?.focus({preventScroll:true});
      return;
    }
    if (id === 'stock-ship') {
      const result=b.dispatchReserveNow();
      message.textContent=result.dispatched ? tr('Xe đã xuất bến.','Truck dispatched.') :
        tr('Không có xe hoặc kiện sẵn sàng.','No available truck or parcels.');
      return render();
    }
    if (id === 'stock-reserve') {
      const old = s.dispatchReserve;
      if (window.CatDispatchBoard?.cycleReserve(s) && !b.saveAndRefresh()) {
        if (old === undefined) delete s.dispatchReserve; else s.dispatchReserve=old;
        message.textContent=tr('Chưa thể lưu. Hãy tải lại.','Save failed. Reload.');
      }
      render();
      main.querySelector('[data-action="stock-reserve"]')?.focus({preventScroll:true});
      return;
    }
    if (id === 'dispatch-batch') {
      const old = s.dispatchBatching, timers = s.trucks.map(t => t.timer);
      if (window.CatDispatchBoard?.setBatch(s, old !== true) && !b.saveAndRefresh()) {
        if (old === undefined) delete s.dispatchBatching; else s.dispatchBatching = old;
        s.trucks.forEach((t, i) => {t.timer = timers[i];});
        message.textContent = tr('Chưa thể lưu. Hãy tải lại.', 'Save failed. Reload.');
      }
      render();
      main.querySelector('[data-action="dispatch-batch"]')?.focus({preventScroll:true});
      return;
    }
    if (!id) return;
    if (id.startsWith('skill-')) {
      const result = b.activateSkill(id.slice(6));
      if (result.combo) message.textContent = tr('Phối hợp +5 giây', 'Combo +5 seconds');
      return render();
    }
    const backup = claimBackup(s);
    let task, cash;
    if (id === 'daily') {
      const reward = b.claimDaily();
      if (!reward) return render();
      cash = reward.cash;
    } else {
      task = tasks(s).find(t => id === t.id);
      if (!task || task.claimed || task.count < task.target) return render();
      task.period.claims.push(task.key);
      cash = task.cash;
      s.cash += cash;
      s.totalEarned += cash;
    }
    if (!b.saveAndRefresh()) {
      restoreClaim(s, backup);
      if (task) task.period.claims.pop();
      message.textContent = tr('Chưa thể lưu. Hãy tải lại.', 'Save failed. Reload.');
    } else message.textContent = '+$' + num(cash);
    render();
  };

  setInterval(() => {
    const b = bridge();
    if (!b) return;
    const s = b.getState();
    update(s, true);
    getPinnedLabel(s);
    // Auto-open the 7-day login event once per day on this device, only after the guide is done
    // and no other panel is open. Not marked as shown until it actually opens.
    if (s.totalDelivered > 0 && s.simTimeSec >= 300 && b.canJournalJump() && !document.querySelector('dialog[open]') &&
        readShownDay() !== String(dayNumber()) && b.daily().claimable) {
      writeShownDay(dayNumber());
      openLoginEvent();
    }
    const focused = document.activeElement;
    const depotFocus = focused?.matches('.depot-controls button') ? focused.dataset.action : null;
    const summaryFocused = depotFocus || focused?.matches('.dispatch-board summary, .dispatch-policy button, .stock-reserve button, .road-quota button, .receipt-export button, #cat-fleet-sort, #cat-receipt-truck, #cat-receipt-load, #cat-manual-lot');
    if (dialog.open && !dialog.matches(':active') &&
        (!main.contains(document.activeElement) || summaryFocused)) {
      const content = [operations, economy, missions, cats, analytics][tab](s, bridge());
      if (content !== lastContent) {
        if (!summaryFocused) main.innerHTML = content;
        else {
          // Keep the focused disclosure and its open state while updating status and receipts.
          const template = document.createElement('template');
          template.innerHTML = content;
          const current = main.querySelector('.dispatch-board');
          const incoming = template.content.querySelector('.dispatch-board');
          const beacon = main.querySelector('.buffer-beacon'), nextBeacon = template.content.querySelector('.buffer-beacon');
          if (!current || !incoming || !beacon || !nextBeacon) main.innerHTML = content;
          else {
          beacon.replaceWith(nextBeacon);
          if (!focused.matches(".dispatch-policy button"))
            current.querySelector(".dispatch-policy").replaceWith(incoming.querySelector(".dispatch-policy"));
          if (focused.matches(".stock-reserve button")) {
            current.querySelector("[data-reserve-status]").replaceWith(incoming.querySelector("[data-reserve-status]"));
            current.querySelector('[data-action="stock-ship"]').disabled=incoming.querySelector('[data-action="stock-ship"]').disabled;
          } else current.querySelector(".stock-reserve").replaceWith(incoming.querySelector(".stock-reserve"));
          if(focused.matches(".road-quota button"))
            current.querySelector("[data-road-status]").replaceWith(incoming.querySelector("[data-road-status]"));
          else current.querySelector(".road-quota").replaceWith(incoming.querySelector(".road-quota"));
          const details = current.querySelector('details');
          current.querySelectorAll(':scope > .forecast-row').forEach(row => row.remove());
          incoming.querySelectorAll(':scope > .forecast-row').forEach(row => current.querySelector('.dispatch-policy').before(row));
          details.querySelector('.fleet-comparison ol').replaceWith(incoming.querySelector('.fleet-comparison ol'));
          details.querySelector('.trip-receipts').replaceWith(incoming.querySelector('.trip-receipts'));
          if(focused.matches("#cat-receipt-truck,#cat-receipt-load")) {
            const active=focused.id;
            details.querySelector("[data-filter-total]").replaceWith(incoming.querySelector("[data-filter-total]"));
            const other=active==="cat-receipt-truck"?"cat-receipt-load":"cat-receipt-truck";
            details.querySelector('#'+other).replaceWith(incoming.querySelector('#'+other));
          } else details.querySelector(".receipt-filter").replaceWith(incoming.querySelector(".receipt-filter"));
          const exportCSV=details.querySelector('[data-action="receipt-csv"]');
          exportCSV.disabled=incoming.querySelector('[data-action="receipt-csv"]').disabled;
          if (depotFocus) current.querySelector('[data-action="'+depotFocus+'"]')?.focus({preventScroll:true});
          }
        }
        lastContent = content;
      }
    }
  }, 1000);
})();
