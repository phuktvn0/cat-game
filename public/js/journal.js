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

  // Baselines travel with the save. Reset at midnight in Vietnam and on Monday.
  let nextUpdate = 0;
  function update(s, force = false) {
    if (!force && performance.now() < nextUpdate) return;
    nextUpdate = performance.now() + 1000;
    const day = dayNumber();
    const monday = day - (day + 3) % 7;
    if (!s.journal || typeof s.journal !== 'object' || Array.isArray(s.journal)) s.journal = {};
    const j = s.journal;
    const snapshot = () => ({
      delivered: s.totalDelivered, upgrades: s.stats.upgradesBought,
      skills: s.stats.skillsUsed, seconds: s.simTimeSec, claims: []
    });
    if (!Array.isArray(j.today?.claims) || j.day == null || j.day < day) {
      j.day = day;
      j.today = snapshot();
    }
    if (!Array.isArray(j.weekly?.claims) || j.week == null || j.week < monday) {
      j.week = monday;
      j.weekly = snapshot();
      j.event = null;
    }
    if (day >= monday + 5 && !Array.isArray(j.event?.claims)) j.event = snapshot();
  }
  window.WarehouseJournal = { update };

  function tasks(s) {
    const j = s.journal;
    const daily = tr('Hôm nay', 'Today'), weekly = tr('Tuần này', 'This week');
    const parcels = tr('Giao kiện hàng', 'Deliver parcels');
    const list = [
      [daily, j.today, 'delivered', parcels, 12, 30],
      [daily, j.today, 'upgrades', tr('Nâng cấp dây chuyền', 'Upgrade stages'), 2, 30],
      [weekly, j.weekly, 'delivered', parcels, 250, 180],
      [weekly, j.weekly, 'skills', tr('Dùng kỹ năng mèo', 'Use cat skills'), 10, 120]
    ];
    if (Array.isArray(j.event?.claims)) list.push([tr('Chuyến tốc hành cuối tuần', 'Weekend express'), j.event, 'delivered', parcels, 80, 150]);
    const totals = { delivered: s.totalDelivered, upgrades: s.stats.upgradesBought, skills: s.stats.skillsUsed };
    return list.map(([group, period, key, label, target, seconds]) => ({
      id: (period === j.today ? 'day' : period === j.weekly ? 'week' : 'event') + '-' + key,
      group, period, key, label, target, cash: bridge().reward(seconds),
      count: Math.max(0, Math.floor(totals[key] - period[key])),
      claimed: period.claims.includes(key)
    }));
  }

  const open = document.createElement('button');
  open.id = 'journal-open';
  open.textContent = 'Sổ tay kho';
  open.disabled = true;
  const dialog = document.createElement('dialog');
  dialog.id = 'journal';
  dialog.setAttribute('aria-labelledby', 'journal-title');
  dialog.innerHTML = '<header><div class="line"><h2 id="journal-title"></h2><button data-close aria-label="Close">✕</button></div><nav></nav><output></output></header><main></main>';
  document.body.append(open, dialog);
  const main = dialog.querySelector('main');
  const message = dialog.querySelector('output');
  let tab = 0, lastContent = '';
  const card = (title, content, focus = false) =>
    '<article class="' + (focus ? 'focus' : '') + '"><h3>' + title + '</h3>' + content + '</article>';
  const line = (label, value) => '<div class="line"><span>' + label + '</span><strong>' + value + '</strong></div>';
  const action = (key, text, disabled = false) =>
    '<button class="action" data-action="' + key + '"' + (disabled ? ' disabled' : '') + '>' + text + '</button>';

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
    let html = card(tr('Ưu tiên · ', 'Priority · ') + names()[slow], hints[slow] +
      (s.simTimeSec < 600 ? '<p>' + tr('Nhập → Phân loại → Xuất xe. Thuê quản lý để tiếp tục kiếm tiền khi rời game.', 'Receive → Sort → Dispatch. Hire managers for offline income.') + '</p>' : ''), true);
    if (s.simTimeSec < 600 && managers < 3) {
      const next = stages.find(id => !s.stages[id].hasManager);
      const cost = b.hireCost(next);
      html += card(tr('Tự động hóa · ', 'Automate · ') + names()[next],
        '<progress max="' + cost + '" value="' + Math.min(cost, s.cash) + '"></progress>' +
        (s.cash >= cost ? tr('Đủ vốn! Mở Nâng cấp để thuê quản lý.', 'Ready! Hire a manager in Upgrades.') :
          tr('Cần thêm ', 'Still needed ') + '$' + num(cost - s.cash)));
    }
    html += card(tr('Năng suất dự kiến', 'Estimated throughput'), stages.map((id, i) =>
      line(names()[id], rates[i].toFixed(2) + tr(' kiện/s', ' parcels/s')) +
      '<progress max="' + Math.max(...rates, 0.01) + '" value="' + rates[i] + '"></progress>' +
      '<small>' + (s.stages[id].hasManager ? tr('Tự động', 'Automated') : tr('Thuê quản lý', 'Hire manager') + ' $' + num(b.hireCost(id))) + '</small>'
    ).join('') + line(tr('Chờ phân loại / xuất', 'Waiting to sort / ship'), num(s.bufferIn) + ' / ' + num(s.bufferOut)) +
      line(tr('Doanh thu dự kiến', 'Estimated revenue'), '$' + num(Math.min(g.effectiveThroughput, fleet) * g.parcelValue) + '/s'));
    html += card(tr('Khi rời kho', 'Offline income'), line(tr('Quản lý', 'Managers'), managers + '/3 · ' + [0,18,45,75][managers] + '%') +
      line(tr('Giới hạn', 'Limit'), g.offlineCapSec / 3600 + 'h') +
      line(tr('Ước tính 1 giờ từ đầu', 'Fresh 1h estimate'), '$' + num(b.offlineEstimate(3600))));
    return html;
  }

  function missions(s, b) {
    const daily = b.daily();
    const done = daily.claimable ? daily.day - 1 : (s.dailyStreak - 1) % 7 + 1;
    let html = card(tr('Điểm danh 7 ngày', '7-day check-in'),
      '<div class="days">' + Array.from({length: 7}, (_, i) => i < done ? '<b class="done">✓</b>' : '<b>' + (i + 1) + '</b>').join('') + '</div>' +
      action('daily', daily.claimable ? tr('Nhận ', 'Claim ') + '$' + num(daily.cash) + ' · +' + daily.reputation + ' ★' : tr('Đã nhận hôm nay', 'Claimed today'), !daily.claimable) +
      '<p><small>' + tr('Đổi ngày lúc 0h, tuần mới từ thứ Hai (GMT+7).', 'Resets at midnight and on Mondays (GMT+7).') + '</small></p>', true);
    for (const task of tasks(s)) {
      const ready = task.count >= task.target;
      html += card(task.group + ' · ' + task.label,
        '<progress value="' + task.count + '" max="' + task.target + '"></progress>' +
        line(Math.min(task.count, task.target) + '/' + task.target,
          action(task.id,
            task.claimed ? '✓' : (ready ? tr('Nhận ', 'Claim ') : '') + '$' + num(task.cash), task.claimed || !ready)));
    }
    if (!s.journal.event) html += card(tr('Chuyến tốc hành cuối tuần', 'Weekend express'), tr('Thứ Bảy và Chủ nhật · Giao 80 kiện để nhận thưởng.', 'Saturday and Sunday · Deliver 80 parcels for a bonus.'));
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
      tr('Nhận thưởng nhiệm vụ, hoàn thành đơn khách và hợp đồng. Có ít nhất một quản lý thì kho có thu nhập khi vắng mặt. Xem mức và giới hạn ở tab Kho.',
        'Claim quests, orders and contracts. Hire a manager to unlock offline earnings. See rates and caps under Floor.'));
  }

  function analytics(s) {
    const today = s.journal.today;
    return card(tr('Hoạt động hôm nay', 'Today'), line(tr('Phút chơi', 'Minutes played'), num((s.simTimeSec - today.seconds) / 60)) +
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
    dialog.querySelector('h2').textContent = tr('Sổ tay kho', 'Warehouse journal');
    const titles = [tr('Kho', 'Floor'), tr('Kinh tế', 'Economy'), tr('Thưởng', 'Rewards'), tr('Mèo', 'Cats'), tr('Thống kê', 'Stats')];
    dialog.querySelector('nav').innerHTML = titles.map((title, i) =>
      '<button aria-pressed="' + (i === tab) + '" data-tab="' + i + '">' + title + '</button>').join('');
    lastContent = [operations, economy, missions, cats, analytics][tab](s, b);
    main.innerHTML = lastContent;
  }

  open.onclick = () => {
    render();
    message.textContent = '';
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    const { close, tab: index, action: id } = button.dataset;
    if (close != null) return dialog.close();
    message.textContent = '';
    if (index != null) {
      tab = Number(index);
      render();
      dialog.scrollTop = 0;
      return;
    }
    const b = bridge(), s = b.getState();
    update(s, true);
    if (id.startsWith('skill-')) {
      const result = b.activateSkill(id.slice(6));
      if (result.combo) message.textContent = tr('Phối hợp +5 giây', 'Combo +5 seconds');
      return render();
    }
    const backup = [s.cash, s.totalEarned, s.reputation, s.dailyStreak, s.lastDailyClaimDate];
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
      [s.cash, s.totalEarned, s.reputation, s.dailyStreak, s.lastDailyClaimDate] = backup;
      if (task) task.period.claims.pop();
      message.textContent = tr('Chưa thể lưu. Hãy tải lại.', 'Save failed. Reload.');
    } else message.textContent = '+$' + num(cash);
    render();
  };

  setInterval(() => {
    if (!bridge()) return;
    const s = bridge().getState();
    update(s, true);
    open.disabled = false;
    const ready = bridge().daily().claimable || tasks(s).some(t => !t.claimed && t.count >= t.target);
    open.textContent = tr('Sổ tay kho', 'Journal') + (ready ? ' •' : '');
    if (dialog.open && !dialog.matches(':active') && !main.contains(document.activeElement)) {
      const content = [operations, economy, missions, cats, analytics][tab](s, bridge());
      if (content !== lastContent) {
        main.innerHTML = content;
        lastContent = content;
      }
    }
  }, 1000);
})();
