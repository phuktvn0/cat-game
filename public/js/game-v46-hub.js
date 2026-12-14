
(function(){
  var MANAGER_META = [
    { id: 'inbound',      tier: 'C',   color: '#4ea8de', rate: '44.0%', name: 'Mèo Mũ Vàng',     role: 'Quản lý Cửa Hàng',  statLabel: 'Tốc độ Nhập',      perLv: 35, unit: '%', sign: '+' },
    { id: 'sorting',      tier: 'B',   color: '#2eb872', rate: '28.0%', name: 'Mèo Kính Cận',    role: 'Quản lý Kho Hàng',  statLabel: 'Tốc độ Soạn',      perLv: 35, unit: '%', sign: '+' },
    { id: 'dispatch',     tier: 'A',   color: '#9b5de5', rate: '16.0%', name: 'Mèo Mũ Bạc Hà',   role: 'Quản lý Bãi Xe',    statLabel: 'Tốc độ Xuất',      perLv: 35, unit: '%', sign: '+' },
    { id: 'cat_lounge',   tier: 'S',   color: '#f59e0b', rate: '8.0%',  name: 'Mèo Pha Chế Bơ',  role: 'Trưởng Quán Cà Phê',statLabel: 'Tốc độ toàn kho',  perLv: 15, unit: '%', sign: '+' },
    { id: 'fleet_garage', tier: 'SS',  color: '#f97316', rate: '3.2%',  name: 'Mèo Thợ Máy Mỡ',  role: 'Kỹ sư Gara Xe',     statLabel: 'Giảm giờ xe chạy', perLv: 8,  unit: '%', sign: '-' },
    { id: 'cold_chain',   tier: 'SSS', color: '#e11d48', rate: '0.8%',  name: 'Mèo Tuyết Bông',  role: 'Giám sát Kho Lạnh', statLabel: 'Giá trị kiện hàng',perLv: 25, unit: '%', sign: '+' }
  ];
  var GACHA_META = [
    { tier: 'D',   color: '#8d99ae', rate: '42.0%', name: 'Mèo Thực Tập',     role: 'Cấp D · Phổ thông',     buff: '+1% tốc độ toàn kho / mảnh' },
    { tier: 'C',   color: '#4ea8de', rate: '26.0%', name: 'Mèo Giao Nhận',    role: 'Cấp C · Quen thuộc',    buff: '+2% giá trị kiện / mảnh' },
    { tier: 'B',   color: '#2eb872', rate: '16.0%', name: 'Mèo Điều Phối',    role: 'Cấp B · Hiếm',          buff: '+3% tốc độ & giá trị / mảnh' },
    { tier: 'A',   color: '#9b5de5', rate: '9.5%',  name: 'Mèo Trưởng Ca',    role: 'Cấp A · Rất hiếm',      buff: '+5% doanh thu toàn kho / mảnh' },
    { tier: 'S',   color: '#f59e0b', rate: '4.2%',  name: 'Mèo Tổng Quản',    role: 'Cấp S · Siêu hiếm',     buff: '+8% doanh thu & tốc độ / mảnh' },
    { tier: 'SS',  color: '#f97316', rate: '1.8%',  name: 'Mèo Tài Phiệt',    role: 'Cấp SS · Huyền thoại',  buff: '+14% doanh thu toàn kho / mảnh' },
    { tier: 'SSS', color: '#e11d48', rate: '0.5%',  name: 'Hoàng Đế Kho Vận', role: 'Cấp SSS · Thần thoại',  buff: '+25% toàn bộ chỉ số kho / mảnh' }
  ];

  var activeMainTab = 'cards';
  var activeSub = 'managers';
  var zoomedIdx = -1;

  function getArt(tier){ return (window.__V43_CAT_ART__ && window.__V43_CAT_ART__[tier]) || ''; }
  function getState(){
    if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.getState) return window.__V46_BRIDGE__.getState();
    try { return JSON.parse(localStorage.getItem('logistics_empire_save_v1') || '{}'); } catch(e){ return {}; }
  }
  function getDeck(){
    if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.getDeck) return window.__V46_BRIDGE__.getDeck();
    var st = getState();
    return Array.isArray(st.equippedCards) ? st.equippedCards : ['inbound', 'sorting', 'dispatch'];
  }
  function getSkillSpec(id, lv){
    if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.skillSpec) return window.__V46_BRIDGE__.skillSpec(id, lv);
    var l = Math.max(1, lv || 1);
    if (id === 'inbound') return { name: 'Giờ Cao Điểm', ico: '⚡', mult: +(2 + 0.2*(l-1)).toFixed(2), dur: 20 + 2*(l-1), cd: 55, kind: 'stage_speed' };
    if (id === 'sorting') return { name: 'Phân Loại Siêu Tốc', ico: '📦', mult: +(2 + 0.2*(l-1)).toFixed(2), dur: 20 + 2*(l-1), cd: 55, kind: 'stage_speed' };
    if (id === 'dispatch') return { name: 'Xe Tăng Tốc Turbo', ico: '🚚', mult: +(2 + 0.2*(l-1)).toFixed(2), dur: 20 + 2*(l-1), cd: 55, kind: 'dispatch_turbo' };
    if (id === 'cat_lounge') return { name: 'Cà Phê Đậm Đặc', ico: '☕', allSpeed: +(0.30 + 0.06*(l-1)).toFixed(2), dur: 25 + 2*(l-1), cd: 65, kind: 'all_speed' };
    if (id === 'fleet_garage') return { name: 'Bảo Dưỡng Thần Tốc', ico: '🔧', cashSec: 15 + 5*(l-1), allSpeed: +(0.25 + 0.04*(l-1)).toFixed(2), dur: 15 + 2*(l-1), cd: 70, kind: 'cash_speed' };
    return { name: 'Đóng Gói Kim Cương', ico: '❄️', valMult: +(1.6 + 0.15*(l-1)).toFixed(2), dur: 22 + 2*(l-1), cd: 75, kind: 'val_mult' };
  }
  function skillDesc(id, lv){
    var sp = getSkillSpec(id, lv);
    if (id === 'inbound') return '×' + sp.mult + ' tốc độ Cửa Hàng trong ' + sp.dur + 's';
    if (id === 'sorting') return '×' + sp.mult + ' tốc độ Kho Hàng trong ' + sp.dur + 's';
    if (id === 'dispatch') return '×' + sp.mult + ' tốc độ Bãi Xe & -40% giờ xe trong ' + sp.dur + 's';
    if (id === 'cat_lounge') return '+' + Math.round(sp.allSpeed*100) + '% tốc độ toàn kho trong ' + sp.dur + 's';
    if (id === 'fleet_garage') return 'Nhận ngay ' + sp.cashSec + 's doanh thu & +' + Math.round(sp.allSpeed*100) + '% tốc độ (' + sp.dur + 's)';
    return '×' + sp.valMult + ' giá trị mọi kiện hàng trong ' + sp.dur + 's';
  }
  function getChestRate(){
    try {
      if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.getMetrics) {
        var m = window.__V46_BRIDGE__.getMetrics();
        if (m && typeof m.chestDropChance === 'number') return (m.chestDropChance * 100).toFixed(1) + '%';
      }
    } catch(e){}
    return '3.0%';
  }

  function syncCanvasLayout(){
    var dock = document.getElementById('v43-dock');
    var hub = document.getElementById('v46-hub');
    var launching = !!document.getElementById('launch-status');
    var canvas = document.querySelector('canvas');
    if (!canvas || launching) {
      if (dock) dock.style.display = 'none';
      return;
    }
    var r = canvas.getBoundingClientRect();
    if (!r || r.width < 120 || r.height < 200) {
      if (dock) dock.style.display = 'none';
      return;
    }
    var scale = r.width / 540;
    if (dock) {
      dock.style.display = 'none';
    }
    if (hub) {
      var padX = Math.max(8, Math.round(12 * scale));
      var hubW = Math.min(r.width - padX * 2, 504);
      var hubH = Math.min(r.height * 0.82, 750);
      hub.style.width = Math.round(hubW) + 'px';
      hub.style.height = Math.round(hubH) + 'px';
      hub.style.left = Math.round(r.left + (r.width - hubW) / 2) + 'px';
      hub.style.top = Math.round(r.top + (r.height - hubH) / 2) + 'px';
    }
  }

  function renderSkillsPane(){
    var list = document.getElementById('v46-skills-list');
    if (!list) return;
    var st = getState() || {};
    var deck = getDeck();
    var mCards = st.managerCards || {};
    var skMap = st.v46Skills || {};
    list.innerHTML = '';

    if (!deck.length) {
      list.innerHTML = '<div class="v46-zoom-box" style="text-align:center;">Bạn chưa đưa thẻ nào ra trận! Hãy bấm nút bên dưới để chọn tối đa 3 thẻ.</div>';
      return;
    }
    deck.forEach(function(id){
      var idx = MANAGER_META.findIndex(function(x){ return x.id === id; });
      if (idx < 0) return;
      var meta = MANAGER_META[idx];
      var lv = (mCards[id] && mCards[id].level) || 1;
      var sp = getSkillSpec(id, lv);
      var runtime = skMap[id] || { activeRemaining: 0, cooldownRemaining: 0 };
      var isAct = runtime.activeRemaining > 0;
      var isCd = !isAct && runtime.cooldownRemaining > 0;

      var card = document.createElement('div');
      card.className = 'v46-skill-card' + (isAct ? ' active-now' : '');
      card.innerHTML =
        '<div class="v46-skill-ava" style="border-color:' + meta.color + ';">' +
          (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + meta.name + '">' : '🐱') +
        '</div>' +
        '<div class="v46-skill-body">' +
          '<div class="v46-skill-title">' + sp.ico + ' ' + sp.name + ' <span class="v46-lv-pill">Cấp ' + lv + '</span></div>' +
          '<div class="v46-skill-sub">' + skillDesc(id, lv) + '</div>' +
          '<div class="v46-skill-meta">' + meta.name + ' · Bị động: ' + meta.sign + (meta.perLv * lv) + meta.unit + ' ' + meta.statLabel + ' · Hồi ' + sp.cd + 's</div>' +
        '</div>' +
        '<div class="v46-skill-act">' +
          '<button class="v46-btn ' + (isAct ? 'v46-btn-amber' : (isCd ? 'v46-btn-cream' : 'v46-btn-green')) + '" ' + ((isAct || isCd) ? 'disabled' : '') + ' type="button">' +
            (isAct ? ('ĐANG BẬT ' + Math.ceil(runtime.activeRemaining) + 's') : (isCd ? ('HỒI ' + Math.ceil(runtime.cooldownRemaining) + 's') : 'KÍCH HOẠT')) +
          '</button>' +
        '</div>';

      var btn = card.querySelector('button');
      btn.onclick = function(){
        if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.activateSkill) {
          var r = window.__V46_BRIDGE__.activateSkill(id);
          if (r && r.ok) renderHub();
        }
      };
      list.appendChild(card);
    });
  }

  function renderDeckBar(){
    var slotsEl = document.getElementById('v46-deck-slots');
    var cntEl = document.getElementById('v46-deck-count');
    if (!slotsEl) return;
    var st = getState() || {};
    var mCards = st.managerCards || {};
    var deck = getDeck();
    if (cntEl) cntEl.textContent = String(deck.length);
    slotsEl.innerHTML = '';

    for (var i = 0; i < 3; i++) {
      var id = deck[i];
      var slot = document.createElement('div');
      if (id) {
        var idx = MANAGER_META.findIndex(function(x){ return x.id === id; });
        var meta = MANAGER_META[idx];
        var lv = (mCards[id] && mCards[id].level) || 1;
        slot.className = 'v46-slot';
        slot.style.borderColor = meta.color;
        slot.innerHTML =
          (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + meta.name + '">' : '🐱') +
          '<div class="v46-slot-name">' + meta.name + ' · C' + lv + '</div>';
        (function(cIdx){ slot.onclick = function(){ activeSub = 'managers'; openZoom(cIdx); }; })(idx);
      } else {
        slot.className = 'v46-slot empty';
        slot.innerHTML = '+ Ô trống<br>(Chạm thẻ dưới)';
      }
      slotsEl.appendChild(slot);
    }
  }

  function renderHub(){
    document.getElementById('v46-tab-skills').classList.toggle('active', activeMainTab === 'skills');
    document.getElementById('v46-tab-cards').classList.toggle('active', activeMainTab === 'cards');
    document.getElementById('v46-pane-skills').style.display = activeMainTab === 'skills' ? 'flex' : 'none';
    document.getElementById('v46-pane-cards').style.display = activeMainTab === 'cards' ? 'flex' : 'none';

    if (activeMainTab === 'skills') {
      renderSkillsPane();
      return;
    }

    var st = getState() || {};
    var bp = Math.floor(st.bizPoints || 0);
    var chests = Math.floor(st.managerChests || 0);
    var deck = getDeck();
    document.getElementById('v46-chest-summary').innerHTML = 'Điểm KD: <b>' + bp + ' ĐK</b> · Rương: <b>' + chests + '</b>';
    document.getElementById('v46-chest-rate').textContent = 'Tỷ lệ rơi rương: ' + getChestRate() + ' (tối đa 11.5%)';

    var b1 = document.getElementById('v46-open-1');
    var bAll = document.getElementById('v46-open-all');
    b1.textContent = 'MỞ 1 (' + chests + ')';
    b1.disabled = chests <= 0;
    bAll.disabled = chests <= 0;

    renderDeckBar();
    document.getElementById('v46-deck-bar').style.display = activeSub === 'managers' ? 'block' : 'none';
    document.getElementById('v46-sub-managers').classList.toggle('active', activeSub === 'managers');
    document.getElementById('v46-sub-gacha').classList.toggle('active', activeSub === 'gacha');

    var grid = document.getElementById('v46-card-grid');
    grid.innerHTML = '';

    if (activeSub === 'managers') {
      var mCards = st.managerCards || {};
      MANAGER_META.forEach(function(meta, idx){
        var cur = mCards[meta.id] || { level: 1, cards: 0 };
        var lv = cur.level || 1;
        var owned = cur.cards || 0;
        var need = lv * 2;
        var cost = lv * 10;
        var isMax = lv >= 10;
        var isEq = deck.includes(meta.id);
        var enoughCards = !isMax && owned >= need;
        var canUpgrade = enoughCards && bp >= cost;
        var pct = isMax ? 100 : Math.min(100, Math.round((owned / Math.max(1, need)) * 100));

        var el = document.createElement('div');
        el.className = 'v46-mcard' + (isEq ? ' equipped' : '') + (canUpgrade ? ' ready' : '');
        el.style.borderColor = canUpgrade ? '#2eb872' : (isEq ? '#f59e0b' : '#5c3d2e');
        el.innerHTML =
          '<div class="v46-mcard-top">' +
            '<span class="v46-tier-pill" style="background:' + meta.color + ';">' + meta.tier + '</span>' +
            '<span class="v46-lv-pill">Cấp ' + lv + '/10</span>' +
          '</div>' +
          (isEq ? '<span class="v46-eq-badge">⚔️ DÙNG</span>' : '') +
          '<div class="v46-art-wrap" style="border-color:' + meta.color + ';">' +
            (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + meta.name + '">' : '🐱') +
          '</div>' +
          '<div class="v46-mcard-name">' + meta.name + '</div>' +
          '<div class="v46-mcard-role">' + meta.sign + (meta.perLv * lv) + meta.unit + ' ' + meta.statLabel + '</div>' +
          '<div class="v46-prog-wrap">' +
            '<div class="v46-prog-fill" style="width:' + pct + '%;background:' + (enoughCards || isMax ? '#2eb872' : '#4ea8de') + ';"></div>' +
            '<div class="v46-prog-txt">' + (isMax ? 'TỐI ĐA' : (owned + ' / ' + need + ' thẻ')) + '</div>' +
          '</div>' +
          (isMax
            ? '<div class="v46-need-tag">★ Đã đạt cấp tối đa</div>'
            : (canUpgrade
                ? '<div class="v46-ready-tag">▲ NÂNG CẤP · ' + cost + ' ĐK</div>'
                : (enoughCards
                    ? '<div class="v46-need-tag">Đủ thẻ · Cần ' + cost + ' ĐK</div>'
                    : '<div class="v46-need-tag">Cần thêm ' + (need - owned) + ' thẻ</div>')));
        el.onclick = function(){ openZoom(idx); };
        grid.appendChild(el);
      });
    } else {
      var gCards = st.gachaCats || st.gachaCards || {};
      GACHA_META.forEach(function(meta, idx){
        var gRec = gCards[meta.tier];
        var owned = (gRec && typeof gRec === 'object') ? (gRec.shards || gRec.totalPulled || 0) : (gRec || 0);
        var el = document.createElement('div');
        el.className = 'v46-mcard';
        el.style.borderColor = owned > 0 ? meta.color : '#b89f82';
        el.style.opacity = owned > 0 ? '1' : '0.78';
        el.innerHTML =
          '<div class="v46-mcard-top">' +
            '<span class="v46-tier-pill" style="background:' + meta.color + ';">Bậc ' + meta.tier + '</span>' +
            '<span class="v46-lv-pill">' + meta.rate + '</span>' +
          '</div>' +
          '<div class="v46-art-wrap" style="border-color:' + meta.color + ';">' +
            (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + meta.name + '">' : '🐱') +
          '</div>' +
          '<div class="v46-mcard-name">' + meta.name + '</div>' +
          '<div class="v46-mcard-role">' + meta.buff + '</div>' +
          '<div class="v46-prog-wrap">' +
            '<div class="v46-prog-fill" style="width:' + (owned > 0 ? 100 : 0) + '%;background:' + meta.color + ';"></div>' +
            '<div class="v46-prog-txt">Đang có: ' + owned + ' thẻ</div>' +
          '</div>';
        el.onclick = function(){ openZoom(idx); };
        grid.appendChild(el);
      });
    }
  }

  function openZoom(idx){
    zoomedIdx = idx;
    var bg = document.getElementById('v46-zoom-bg');
    var box = document.getElementById('v46-zoom-card');
    var st = getState() || {};
    var bp = Math.floor(st.bizPoints || 0);
    var deck = getDeck();

    if (activeSub === 'managers') {
      var meta = MANAGER_META[idx];
      var cur = (st.managerCards && st.managerCards[meta.id]) || { level: 1, cards: 0 };
      var lv = cur.level || 1;
      var owned = cur.cards || 0;
      var need = lv * 2;
      var cost = lv * 10;
      var isMax = lv >= 10;
      var isEq = deck.includes(meta.id);
      var enoughCards = !isMax && owned >= need;
      var canUpgrade = enoughCards && bp >= cost;
      var pct = isMax ? 100 : Math.min(100, Math.round((owned / Math.max(1, need)) * 100));
      var curVal = meta.sign + (meta.perLv * lv) + meta.unit;
      var nextVal = meta.sign + (meta.perLv * (lv + 1)) + meta.unit;
      var spCur = getSkillSpec(meta.id, lv);

      box.innerHTML =
        '<div class="v46-zoom-head">' +
          '<span class="v46-tier-pill" style="background:' + meta.color + ';font-size:11px;padding:3px 9px;">THẺ BẬC ' + meta.tier + '</span>' +
          '<span class="v46-lv-pill" style="font-size:11px;padding:3px 9px;">Cấp ' + lv + ' / 10</span>' +
          '<button id="v46-zoom-x" class="v46-close" type="button">✕</button>' +
        '</div>' +
        '<div class="v46-zoom-art" style="border-color:' + meta.color + ';">' +
          (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + meta.name + '">' : '🐱') +
        '</div>' +
        '<div class="v46-zoom-name">' + meta.name + '</div>' +
        '<div class="v46-zoom-role">' + meta.role + ' · Tỷ lệ rơi: <b>' + (meta.rate || '') + '</b><br>' + (isEq ? '<b style="color:#d97706;">⚔️ Đang ra trận</b>' : '<span style="color:#9a7b64;">Chưa ra trận (không tính chỉ số)</span>') + '</div>' +
        '<div class="v46-zoom-box">' +
          '<div class="v46-stat-row"><span>Bị động (' + meta.statLabel + '):</span><b>' + curVal + (isMax ? '' : ' → <span class="v46-stat-next">' + nextVal + '</span>') + '</b></div>' +
          '<div style="margin-top:5px;padding-top:5px;border-top:1px dashed #d5bca4;">' +
            '<div style="font-weight:800;color:#4e3121;">' + spCur.ico + ' Kỹ năng: ' + spCur.name + ' (Hồi ' + spCur.cd + 's)</div>' +
            '<div style="color:#15803d;font-weight:700;">Hiện tại: ' + skillDesc(meta.id, lv) + '</div>' +
            (isMax ? '' : '<div style="font-size:11px;color:#7a5846;">Lên Cấp ' + (lv + 1) + ': ' + skillDesc(meta.id, lv + 1) + '</div>') +
          '</div>' +
        '</div>' +
        '<div class="v46-zoom-box">' +
          '<div style="display:flex;justify-content:space-between;margin-bottom:4px;font-weight:700;">' +
            '<span>Số thẻ đang có:</span><span>' + owned + ' / ' + need + ' thẻ</span>' +
          '</div>' +
          '<div class="v46-prog-wrap" style="height:17px;">' +
            '<div class="v46-prog-fill" style="width:' + pct + '%;background:' + (enoughCards || isMax ? '#2eb872' : '#4ea8de') + ';"></div>' +
            '<div class="v46-prog-txt" style="font-size:10.5px;">' + (isMax ? 'MAX' : (owned + ' / ' + need)) + '</div>' +
          '</div>' +
          '<div style="margin-top:5px;font-size:11px;color:#6e4b36;">' +
            (isMax ? 'Thẻ đã đạt sức mạnh tối đa!' : (enoughCards ? '✅ Đủ thẻ nâng cấp! Chi phí: <b>' + cost + ' ĐK</b> (Có: <b>' + bp + ' ĐK</b>)' : '📦 Cần thêm <b>' + (need - owned) + ' thẻ</b> để lên Cấp ' + (lv + 1) + ' (Phí: ' + cost + ' ĐK)')) +
          '</div>' +
        '</div>' +
        '<div class="v46-zoom-actions">' +
          '<button id="v46-zoom-eq" class="v46-btn ' + (isEq ? 'v46-btn-red' : 'v46-btn-amber') + '" style="flex:1;padding:9px 6px;font-size:11.5px;" type="button">' +
            (isEq ? '✕ GỠ RA KHỎI ĐỘI' : ('⚔️ ĐƯA RA DÙNG (' + deck.length + '/3)')) +
          '</button>' +
          '<button id="v46-zoom-upg" class="v46-btn ' + (canUpgrade ? 'v46-btn-green' : 'v46-btn-cream') + '" style="flex:1;padding:9px 6px;font-size:11.5px;" ' + (canUpgrade ? '' : 'disabled') + ' type="button">' +
            (isMax ? '★ TỐI ĐA' : (canUpgrade ? ('▲ NÂNG C' + (lv + 1) + ' · ' + cost + ' ĐK') : (enoughCards ? ('THIẾU ĐK (' + cost + ')') : ('THIẾU ' + (need - owned) + ' THẺ')))) +
          '</button>' +
        '</div>' +
        '<div id="v46-zoom-msg" style="text-align:center;font-size:11px;font-weight:700;color:#c2410c;min-height:15px;"></div>' +
        '<div class="v46-zoom-nav">' +
          '<button id="v46-prev" class="v46-btn v46-btn-cream" type="button">‹ Thẻ trước</button>' +
          '<span style="font-size:11px;font-weight:700;color:#8c6348;">' + (idx + 1) + ' / ' + MANAGER_META.length + '</span>' +
          '<button id="v46-next" class="v46-btn v46-btn-cream" type="button">Thẻ sau ›</button>' +
        '</div>';

      document.getElementById('v46-zoom-eq').onclick = function(){
        if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.toggleEquip) {
          var r = window.__V46_BRIDGE__.toggleEquip(meta.id);
          if (r && !r.ok && r.reason === 'full') {
            document.getElementById('v46-zoom-msg').textContent = 'Đội hình đã đủ 3/3 thẻ! Hãy gỡ 1 thẻ đang dùng trước.';
            return;
          }
          renderHub();
          openZoom(idx);
        }
      };
      document.getElementById('v46-zoom-upg').onclick = function(){
        if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.upgradeManager) {
          var r = window.__V46_BRIDGE__.upgradeManager(meta.id);
          if (r && r.ok) { renderHub(); openZoom(idx); }
        }
      };
    } else {
      var gm = GACHA_META[idx];
      var gRecZ = (st.gachaCats && st.gachaCats[gm.tier]) || (st.gachaCards && st.gachaCards[gm.tier]);
      var gOwned = (gRecZ && typeof gRecZ === 'object') ? (gRecZ.shards || gRecZ.totalPulled || 0) : (gRecZ || 0);
      box.innerHTML =
        '<div class="v46-zoom-head">' +
          '<span class="v46-tier-pill" style="background:' + gm.color + ';font-size:11px;padding:3px 9px;">GACHA BẬC ' + gm.tier + '</span>' +
          '<span class="v46-lv-pill" style="font-size:11px;padding:3px 9px;">Tỷ lệ: ' + gm.rate + '</span>' +
          '<button id="v46-zoom-x" class="v46-close" type="button">✕</button>' +
        '</div>' +
        '<div class="v46-zoom-art" style="border-color:' + gm.color + ';">' +
          (getArt(gm.tier) ? '<img src="' + getArt(gm.tier) + '" alt="' + gm.name + '">' : '🐱') +
        '</div>' +
        '<div class="v46-zoom-name">' + gm.name + '</div>' +
        '<div class="v46-zoom-role">' + gm.role + '</div>' +
        '<div class="v46-zoom-box">' +
          '<div class="v46-stat-row"><span>Số mảnh đang sở hữu:</span><b>' + gOwned + ' mảnh</b></div>' +
          '<div class="v46-stat-row"><span>Hiệu ứng cộng dồn:</span><span class="v46-stat-next">' + gm.buff + '</span></div>' +
          '<div style="margin-top:6px;font-size:11px;color:#7a5846;">Bảo hiểm Pity: chắc chắn ra bậc A+ mỗi 10 rương, bậc S+ mỗi 30 rương.</div>' +
        '</div>' +
        '<div class="v46-zoom-nav">' +
          '<button id="v46-prev" class="v46-btn v46-btn-cream" type="button">‹ Thẻ trước</button>' +
          '<span style="font-size:11px;font-weight:700;color:#8c6348;">' + (idx + 1) + ' / ' + GACHA_META.length + '</span>' +
          '<button id="v46-next" class="v46-btn v46-btn-cream" type="button">Thẻ sau ›</button>' +
        '</div>';
    }

    document.getElementById('v46-zoom-x').onclick = closeZoom;
    document.getElementById('v46-prev').onclick = function(){
      var len = activeSub === 'managers' ? MANAGER_META.length : GACHA_META.length;
      openZoom((idx - 1 + len) % len);
    };
    document.getElementById('v46-next').onclick = function(){
      var len = activeSub === 'managers' ? MANAGER_META.length : GACHA_META.length;
      openZoom((idx + 1) % len);
    };
    bg.classList.add('open');
  }

  function closeZoom(){
    var bg = document.getElementById('v46-zoom-bg');
    if (bg) bg.classList.remove('open');
    zoomedIdx = -1;
  }
  function showLootToast(msg){
    var t = document.getElementById('v46-loot-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t.__tm);
    t.__tm = setTimeout(function(){ t.classList.remove('show'); }, 4500);
  }

  window.__V46_OPEN_HUB__ = function(mainTab, sub){
    activeMainTab = mainTab || 'cards';
    if (sub) activeSub = sub;
    syncCanvasLayout();
    renderHub();
    document.getElementById('v46-hub-bg').classList.add('open');
  };
  function closeHub(){
    closeZoom();
    document.getElementById('v46-hub-bg').classList.remove('open');
  }

  var gBtn = document.getElementById('v43-gacha-btn');
  if (gBtn) {
    var clone = gBtn.cloneNode(true);
    gBtn.parentNode.replaceChild(clone, gBtn);
    clone.addEventListener('click', function(){ window.__V46_OPEN_HUB__('cards', 'gacha'); });
  }
  document.getElementById('v46-hub-close').addEventListener('click', closeHub);
  document.getElementById('v46-hub-bg').addEventListener('click', function(e){ if (e.target.id === 'v46-hub-bg') closeHub(); });
  document.getElementById('v46-zoom-bg').addEventListener('click', function(e){ if (e.target.id === 'v46-zoom-bg') closeZoom(); });

  document.getElementById('v46-tab-skills').addEventListener('click', function(){ activeMainTab = 'skills'; renderHub(); });
  document.getElementById('v46-tab-cards').addEventListener('click', function(){ activeMainTab = 'cards'; renderHub(); });
  document.getElementById('v46-swap-deck-btn').addEventListener('click', function(){ activeMainTab = 'cards'; activeSub = 'managers'; renderHub(); });
  document.getElementById('v46-sub-managers').addEventListener('click', function(){ activeSub = 'managers'; renderHub(); });
  document.getElementById('v46-sub-gacha').addEventListener('click', function(){ activeSub = 'gacha'; renderHub(); });

  function resolveDropMeta(d){
    if (d && d.id && String(d.id).indexOf('gacha_') === 0) {
      var rk = d.rank || String(d.id).slice(6);
      var gm = GACHA_META.find(function(x){ return x.tier === rk; }) || GACHA_META[0];
      return { tier: gm.tier, color: gm.color, name: gm.name, kind: 'Gacha' };
    }
    var mm = MANAGER_META.find(function(x){ return x.id === d.id; });
    if (mm) return { tier: mm.tier, color: mm.color, name: mm.name, kind: 'Quản lý' };
    return { tier: 'C', color: '#4ea8de', name: (d && d.name) || 'Thẻ Mèo', kind: 'Thẻ' };
  }

  var chestRevealTimer = null;
  function closeChestAnim(){
    clearTimeout(chestRevealTimer);
    var bg = document.getElementById('v46-chest-bg');
    if (bg) bg.classList.remove('open');
  }
  function playChestAnimation(result, openedCount){
    var bg = document.getElementById('v46-chest-bg');
    var card = document.getElementById('v46-chest-card');
    if (!bg || !card || !result) return;
    clearTimeout(chestRevealTimer);

    var chestSvg =
      '<svg class="v46-chest-svg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="16" y="46" width="88" height="56" rx="12" fill="#b45309" stroke="#451a03" stroke-width="4.5"/>' +
        '<path d="M16 54 C16 32, 30 22, 60 22 C90 22, 104 32, 104 54 Z" fill="#d97706" stroke="#451a03" stroke-width="4.5"/>' +
        '<rect x="14" y="48" width="92" height="12" rx="4" fill="#fbbf24" stroke="#451a03" stroke-width="3.5"/>' +
        '<rect x="30" y="25" width="10" height="75" fill="#fbbf24" stroke="#451a03" stroke-width="3"/>' +
        '<rect x="80" y="25" width="10" height="75" fill="#fbbf24" stroke="#451a03" stroke-width="3"/>' +
        '<rect x="49" y="44" width="22" height="26" rx="6" fill="#fef08a" stroke="#451a03" stroke-width="3.5"/>' +
        '<circle cx="60" cy="56" r="4" fill="#451a03"/>' +
        '<path d="M58 58 L62 58 L63 65 L57 65 Z" fill="#451a03"/>' +
      '</svg>';

    var skipped = false;
    function showReveal(){
      if (skipped) return;
      skipped = true;
      clearTimeout(chestRevealTimer);
      var drops = (result.cardDrops || []).slice();
      var tilesHtml = drops.map(function(d, idx){
        var m = resolveDropMeta(d);
        var art = getArt(m.tier);
        return (
          '<div class="v46-loot-tile" style="border-color:' + m.color + ';animation-delay:' + (idx * 55) + 'ms;">' +
            '<div class="v46-loot-ava" style="border-color:' + m.color + ';">' +
              (art ? '<img src="' + art + '" alt="' + m.name + '">' : '🐱') +
              '<span class="v46-loot-tier" style="background:' + m.color + ';">' + m.tier + '</span>' +
              '<span class="v46-loot-qty">×' + (d.count || 1) + '</span>' +
            '</div>' +
            '<div class="v46-loot-name">' + m.name + '</div>' +
            '<div class="v46-loot-sub">' + m.kind + '</div>' +
          '</div>'
        );
      }).join('');

      var resHtml = '';
      if (result.bizPoints) resHtml += '<span class="v46-res-pill">⭐ +' + Math.floor(result.bizPoints) + ' ĐK</span>';
      if (result.cash) resHtml += '<span class="v46-res-pill">💰 +$' + Math.floor(result.cash) + '</span>';

      card.innerHTML =
        '<div class="v46-chest-title">🎉 MỞ ' + openedCount + ' RƯƠNG THÀNH CÔNG!</div>' +
        '<div class="v46-loot-grid">' + tilesHtml + '</div>' +
        (resHtml ? '<div class="v46-loot-res">' + resHtml + '</div>' : '') +
        '<button id="v46-chest-ok" class="v46-btn v46-btn-green" style="width:100%;padding:10px;font-size:13px;" type="button">NHẬN QUÀ</button>';
      var okBtn = document.getElementById('v46-chest-ok');
      if (okBtn) okBtn.onclick = closeChestAnim;
    }

    card.innerHTML =
      '<div class="v46-chest-stage" id="v46-chest-tap">' +
        '<div class="v46-chest-glow"></div>' +
        chestSvg +
        '<div style="margin-top:12px;font-size:14px;font-weight:900;color:#78350f;position:relative;z-index:2;">✨ Đang mở ' + openedCount + ' rương...</div>' +
      '</div>';
    bg.classList.add('open');
    var tapEl = document.getElementById('v46-chest-tap');
    if (tapEl) tapEl.onclick = showReveal;
    chestRevealTimer = setTimeout(showReveal, 560);
  }

  document.getElementById('v46-chest-bg').addEventListener('click', function(e){
    if (e.target.id === 'v46-chest-bg') closeChestAnim();
  });

  document.getElementById('v46-open-1').addEventListener('click', function(){
    if (!window.__V46_BRIDGE__) return;
    var r = window.__V46_BRIDGE__.openOne();
    if (r) {
      renderHub();
      playChestAnimation(r, 1);
    }
  });
  document.getElementById('v46-open-all').addEventListener('click', function(){
    if (!window.__V46_BRIDGE__) return;
    var r = window.__V46_BRIDGE__.openAll();
    if (r) {
      renderHub();
      playChestAnimation(r, r.opened || 1);
    }
  });
  document.getElementById('v46-open-ad').addEventListener('click', function(){
    if (!window.__V46_BRIDGE__) return;
    window.__V46_BRIDGE__.watchAdChest();
    setTimeout(renderHub, 1200);
  });

  setInterval(function(){
    if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.tickSkills) {
      window.__V46_BRIDGE__.tickSkills(0.5);
    }
    var bg = document.getElementById('v46-hub-bg');
    if (bg && bg.classList.contains('open') && activeMainTab === 'skills') {
      renderSkillsPane();
    }
  }, 500);

  window.addEventListener('resize', syncCanvasLayout);
  window.addEventListener('orientationchange', function(){ setTimeout(syncCanvasLayout, 150); });
  var iv = setInterval(function(){
    syncCanvasLayout();
    var c = document.querySelector('canvas');
    if (c && !c.__v46Obs && typeof ResizeObserver !== 'undefined') {
      c.__v46Obs = new ResizeObserver(syncCanvasLayout);
      c.__v46Obs.observe(c);
      if (c.parentElement) c.__v46Obs.observe(c.parentElement);
    }
  }, 350);
  setTimeout(function(){ clearInterval(iv); setInterval(syncCanvasLayout, 1200); }, 8000);
})();
