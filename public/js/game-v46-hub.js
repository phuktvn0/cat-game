
(function(){
  function L(vi, en){
    var lang = 'vi';
    try {
      if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.language) lang = window.__V46_BRIDGE__.language();
    } catch(e){}
    return (lang === 'en' && en != null) ? en : vi;
  }
  function curLang(){ return L('vi', 'en'); }

  // Đối chiếu với engine (Gt / v46EqLv / v46SkillSpec): +35% tốc độ Nhập/Soạn/Xuất mỗi cấp (1 + cấp*0.35),
  // +15% tốc độ toàn kho (1 + cấp*0.15), -8% giờ xe chạy (max(0.35, 1 - 0.08*cấp) nên tối đa -65%), +25% giá trị kiện (1 + cấp*0.25).
  var MANAGER_META = [
    { id: 'inbound',      tier: 'C',   color: '#4ea8de', rate: '44.0%', name: 'Mèo Mũ Vàng',     role: 'Quản lý Cửa Hàng',  statLabel: 'Tốc độ Nhập',      nameEn: 'Gold-Cap Cat',     roleEn: 'Shop Manager',      statLabelEn: 'Shop speed',     perLv: 35, unit: '%', sign: '+' },
    { id: 'sorting',      tier: 'B',   color: '#2eb872', rate: '28.0%', name: 'Mèo Kính Cận',    role: 'Quản lý Kho Hàng',  statLabel: 'Tốc độ Soạn',      nameEn: 'Spectacles Cat',   roleEn: 'Warehouse Manager', statLabelEn: 'Sort speed',     perLv: 35, unit: '%', sign: '+' },
    { id: 'dispatch',     tier: 'A',   color: '#9b5de5', rate: '16.0%', name: 'Mèo Mũ Bạc Hà',   role: 'Quản lý Bãi Xe',    statLabel: 'Tốc độ Xuất',      nameEn: 'Mint-Cap Cat',     roleEn: 'Bay Manager',       statLabelEn: 'Dispatch speed', perLv: 35, unit: '%', sign: '+' },
    { id: 'cat_lounge',   tier: 'S',   color: '#f59e0b', rate: '8.0%',  name: 'Mèo Pha Chế Bơ',  role: 'Trưởng Quán Cà Phê',statLabel: 'Tốc độ toàn kho',  nameEn: 'Barista Butter',   roleEn: 'Café Lead',         statLabelEn: 'All-room speed', perLv: 15, unit: '%', sign: '+' },
    { id: 'fleet_garage', tier: 'SS',  color: '#f97316', rate: '3.2%',  name: 'Mèo Thợ Máy Mỡ',  role: 'Kỹ sư Gara Xe',     statLabel: 'Giảm giờ xe chạy', nameEn: 'Mechanic Grease',  roleEn: 'Garage Engineer',   statLabelEn: 'Trip time',      perLv: 8,  unit: '%', sign: '-', cap: 65 },
    { id: 'cold_chain',   tier: 'SSS', color: '#e11d48', rate: '0.8%',  name: 'Mèo Tuyết Bông',  role: 'Giám sát Kho Lạnh', statLabel: 'Giá trị kiện hàng',nameEn: 'Snowflake Cat',    roleEn: 'Cold Storage Lead', statLabelEn: 'Parcel value',   perLv: 25, unit: '%', sign: '+' }
  ];
  function mName(m){ return L(m.name, m.nameEn); }
  function mRole(m){ return L(m.role, m.roleEn); }
  function mStat(m){ return L(m.statLabel, m.statLabelEn); }
  function mVal(m, lv){
    var v = m.perLv * lv;
    if (m.cap) v = Math.min(m.cap, v);
    return m.sign + v + m.unit;
  }

  // Bản dự phòng khi không có bridge: chép từ bảng v43GachaTiers của engine.
  var GACHA_FALLBACK = [
    { rank: 'D',   rate: 0.42,  nameVi: 'Mèo Tân Binh Bông',      nameEn: 'Rookie Parcel Cat',     bonusDesc: '+2% tốc độ/cấp',                    valPerLv: 0,    spdPerLv: 0.02 },
    { rank: 'C',   rate: 0.26,  nameVi: 'Mèo Băng Keo Mướp',      nameEn: 'Tape & Packing Cat',    bonusDesc: '+3% giá trị/cấp',                   valPerLv: 0.03, spdPerLv: 0 },
    { rank: 'B',   rate: 0.16,  nameVi: 'Mèo Cận Quét Mã',        nameEn: 'Barcode Scanner Cat',   bonusDesc: '+5% tốc độ & +4% giá trị/cấp',      valPerLv: 0.04, spdPerLv: 0.05 },
    { rank: 'A',   rate: 0.095, nameVi: 'Mèo Đội Trưởng Xe Tải',  nameEn: 'Fleet Captain Cat',     bonusDesc: '+6% giá trị & +5% tốc độ/cấp',      valPerLv: 0.06, spdPerLv: 0.05 },
    { rank: 'S',   rate: 0.042, nameVi: 'Mèo Thanh Tra Hải Quan', nameEn: 'Customs Inspector Cat', bonusDesc: '+12% giá trị/cấp',                  valPerLv: 0.12, spdPerLv: 0.04 },
    { rank: 'SS',  rate: 0.018, nameVi: 'Mèo Cơ Trưởng Hàng Không', nameEn: 'Sky Cargo Captain Cat', bonusDesc: '+18% doanh thu & +8% tốc độ/cấp', valPerLv: 0.18, spdPerLv: 0.08 },
    { rank: 'SSS', rate: 0.005, nameVi: 'Mèo Đế Vương Kho Vận',   nameEn: 'Logistics Emperor Cat', bonusDesc: '+35% doanh thu & +15% tốc độ/cấp',  valPerLv: 0.35, spdPerLv: 0.15 }
  ];
  // Màu và nhãn độ hiếm theo bậc nằm trong hub; tên, tỉ lệ, hiệu ứng lấy từ engine.
  var GACHA_STYLE = {
    D:   { color: '#8d99ae', rarity: ['Phổ thông', 'Common'] },
    C:   { color: '#4ea8de', rarity: ['Quen thuộc', 'Uncommon'] },
    B:   { color: '#2eb872', rarity: ['Hiếm', 'Rare'] },
    A:   { color: '#9b5de5', rarity: ['Rất hiếm', 'Epic'] },
    S:   { color: '#f59e0b', rarity: ['Siêu hiếm', 'Super rare'] },
    SS:  { color: '#f97316', rarity: ['Huyền thoại', 'Legendary'] },
    SSS: { color: '#e11d48', rarity: ['Thần thoại', 'Mythic'] }
  };

  // ---- Logic thuần (không đụng DOM), cũng được test trong tools/test-hub.cjs ----
  function pctText(x){ return String(+(x * 100).toFixed(2)); }
  function gachaEffectText(spd, val, lang){
    var en = lang === 'en', parts = [];
    if (spd > 0) parts.push('+' + pctText(spd) + (en ? '% speed / level' : '% tốc độ / cấp'));
    if (val > 0) parts.push('+' + pctText(val) + (en ? '% value / level' : '% giá trị / cấp'));
    return parts.join(' · ');
  }
  function gachaList(collection, lang){
    var en = lang === 'en';
    var src = (Array.isArray(collection) && collection.length) ? collection : GACHA_FALLBACK;
    return src.map(function(t){
      var style = GACHA_STYLE[t.rank] || { color: '#8d99ae', rarity: ['', ''] };
      var spd = +t.spdPerLv || 0, val = +t.valPerLv || 0;
      return {
        rank: t.rank,
        color: style.color,
        rarity: en ? style.rarity[1] : style.rarity[0],
        rate: ((+t.rate || 0) * 100).toFixed(1) + '%',
        name: en ? (t.nameEn || t.nameVi) : (t.nameVi || t.nameEn),
        effect: gachaEffectText(spd, val, lang),
        spdPerLv: spd,
        valPerLv: val
      };
    });
  }
  // Tổng đang cộng của một thẻ ở cấp `level` (cấp × mỗi cấp), vd. "+4% tốc độ · +6% giá trị".
  function gachaTotalText(item, level, lang){
    var en = lang === 'en', lv = Math.max(0, level || 0), parts = [];
    if (item.spdPerLv > 0) parts.push('+' + pctText(item.spdPerLv * lv) + (en ? '% speed' : '% tốc độ'));
    if (item.valPerLv > 0) parts.push('+' + pctText(item.valPerLv * lv) + (en ? '% value' : '% giá trị'));
    return parts.join(' · ');
  }
  function shardText(n) {
    return n + L(' mảnh', n === 1 ? ' shard' : ' shards');
  }
  function gachaUpgradeNeed(level){ return Math.max(2, (level || 0) * 2); }
  function applyGachaUpgrade(rec){
    var none = { ok: false, undo: function(){} };
    if (!rec || !(rec.level > 0)) return none;
    var need = gachaUpgradeNeed(rec.level);
    if (!(rec.shards >= need)) return none;
    rec.shards -= need;
    rec.level += 1;
    return { ok: true, undo: function(){ rec.shards += need; rec.level -= 1; } };
  }
  window.__V46_HUB_LOGIC__ = {
    gachaList: gachaList,
    gachaTotalText: gachaTotalText,
    gachaUpgradeNeed: gachaUpgradeNeed,
    applyGachaUpgrade: applyGachaUpgrade,
    gachaFallback: GACHA_FALLBACK
  };

  function gachaItems(){
    var col = null;
    try {
      if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.collection) col = window.__V46_BRIDGE__.collection();
    } catch(e){}
    return gachaList(col, curLang());
  }
  function gachaRecOf(st, rank){
    var rec = st && st.gachaCats && st.gachaCats[rank];
    if (!rec || typeof rec !== 'object') return { level: 0, shards: 0 };
    return { level: rec.level || 0, shards: rec.shards || 0 };
  }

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
    if (id === 'inbound') return { name: L('Giờ Cao Điểm', 'Rush Hour'), ico: '⚡', mult: +(2 + 0.2*(l-1)).toFixed(2), dur: 20 + 2*(l-1), cd: 55, kind: 'stage_speed' };
    if (id === 'sorting') return { name: L('Phân Loại Siêu Tốc', 'Turbo Sorting'), ico: '📦', mult: +(2 + 0.2*(l-1)).toFixed(2), dur: 20 + 2*(l-1), cd: 55, kind: 'stage_speed' };
    if (id === 'dispatch') return { name: L('Xe Tăng Tốc Turbo', 'Turbo Trucks'), ico: '🚚', mult: +(2 + 0.2*(l-1)).toFixed(2), dur: 20 + 2*(l-1), cd: 55, kind: 'dispatch_turbo' };
    if (id === 'cat_lounge') return { name: L('Cà Phê Đậm Đặc', 'Double Espresso'), ico: '☕', allSpeed: +(0.30 + 0.06*(l-1)).toFixed(2), dur: 25 + 2*(l-1), cd: 65, kind: 'all_speed' };
    if (id === 'fleet_garage') return { name: L('Bảo Dưỡng Thần Tốc', 'Express Service'), ico: '🔧', cashSec: 15 + 5*(l-1), allSpeed: +(0.25 + 0.04*(l-1)).toFixed(2), dur: 15 + 2*(l-1), cd: 70, kind: 'cash_speed' };
    return { name: L('Đóng Gói Kim Cương', 'Diamond Packing'), ico: '❄️', valMult: +(1.6 + 0.15*(l-1)).toFixed(2), dur: 22 + 2*(l-1), cd: 75, kind: 'val_mult' };
  }
  function skillDesc(id, lv){
    var sp = getSkillSpec(id, lv);
    if (id === 'inbound') return L('×' + sp.mult + ' tốc độ Cửa Hàng trong ' + sp.dur + 's', '×' + sp.mult + ' Shop speed for ' + sp.dur + 's');
    if (id === 'sorting') return L('×' + sp.mult + ' tốc độ Kho Hàng trong ' + sp.dur + 's', '×' + sp.mult + ' Sort speed for ' + sp.dur + 's');
    if (id === 'dispatch') return L('×' + sp.mult + ' tốc độ Bãi Xe & -40% giờ xe trong ' + sp.dur + 's', '×' + sp.mult + ' Dispatch speed & -40% trip time for ' + sp.dur + 's');
    if (id === 'cat_lounge') return L('+' + Math.round(sp.allSpeed*100) + '% tốc độ toàn kho trong ' + sp.dur + 's', '+' + Math.round(sp.allSpeed*100) + '% all-room speed for ' + sp.dur + 's');
    if (id === 'fleet_garage') return L('Nhận ngay ' + sp.cashSec + 's doanh thu & +' + Math.round(sp.allSpeed*100) + '% tốc độ (' + sp.dur + 's)', 'Instantly get ' + sp.cashSec + 's of revenue & +' + Math.round(sp.allSpeed*100) + '% speed (' + sp.dur + 's)');
    return L('×' + sp.valMult + ' giá trị mọi kiện hàng trong ' + sp.dur + 's', '×' + sp.valMult + ' value of every parcel for ' + sp.dur + 's');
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
      list.innerHTML = '<div class="v46-zoom-box" style="text-align:center;">' + L('Bạn chưa đưa thẻ nào ra trận! Hãy bấm nút bên dưới để chọn tối đa 3 thẻ.', 'You have no cards on the team yet! Tap the button below to pick up to 3 cards.') + '</div>';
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
          (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + mName(meta) + '">' : '🐱') +
        '</div>' +
        '<div class="v46-skill-body">' +
          '<div class="v46-skill-title">' + sp.ico + ' ' + sp.name + ' <span class="v46-lv-pill">' + L('Cấp ', 'Lv.') + lv + '</span></div>' +
          '<div class="v46-skill-sub">' + skillDesc(id, lv) + '</div>' +
          '<div class="v46-skill-meta">' + mName(meta) + L(' · Bị động: ', ' · Passive: ') + mVal(meta, lv) + ' ' + mStat(meta) + L(' · Hồi ', ' · Cooldown ') + sp.cd + 's</div>' +
        '</div>' +
        '<div class="v46-skill-act">' +
          '<button class="v46-btn ' + (isAct ? 'v46-btn-amber' : (isCd ? 'v46-btn-cream' : 'v46-btn-green')) + '" ' + ((isAct || isCd) ? 'disabled' : '') + ' type="button">' +
            (isAct ? (L('ĐANG BẬT ', 'ACTIVE ') + Math.ceil(runtime.activeRemaining) + 's') : (isCd ? (L('HỒI ', 'COOLDOWN ') + Math.ceil(runtime.cooldownRemaining) + 's') : L('KÍCH HOẠT', 'ACTIVATE'))) +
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
          (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + mName(meta) + '">' : '🐱') +
          '<div class="v46-slot-name">' + mName(meta) + L(' · C', ' · Lv.') + lv + '</div>';
        (function(cIdx){ slot.onclick = function(){ activeSub = 'managers'; openZoom(cIdx); }; })(idx);
      } else {
        slot.className = 'v46-slot empty';
        slot.innerHTML = L('+ Ô trống<br>(Chạm thẻ dưới)', '+ Empty slot<br>(Tap a card below)');
      }
      slotsEl.appendChild(slot);
    }
  }

  // Chữ tĩnh của khung hub nằm trong index.html (chỉ có tiếng Việt): đặt lại bằng JS để đổi ngôn ngữ có hiệu lực.
  function setText(sel, text){
    var el = document.querySelector(sel);
    if (el) el.textContent = text;
  }
  function setHtml(sel, html){
    var el = document.querySelector(sel);
    if (el) el.innerHTML = html;
  }
  function applyStaticText(){
    setText('#v46-hub .v46-title', L('KỸ NĂNG & THẺ QUẢN LÝ', 'SKILLS & MANAGER CARDS'));
    setText('#v46-tab-skills', L('⚡ KỸ NĂNG CHỦ ĐỘNG', '⚡ ACTIVE SKILLS'));
    setText('#v46-tab-cards', L('🃏 THẺ & RƯƠNG', '🃏 CARDS & CHESTS'));
    setHtml('#v46-pane-skills .v46-tap-hint', L('Chỉ <b>3 thẻ đang ra trận</b> mới kích hoạt được kỹ năng & cộng chỉ số bị động. Nâng cấp thẻ sẽ tăng mạnh cả kỹ năng!', 'Only the <b>3 cards on the team</b> can use skills & give passive stats. Upgrading a card boosts its skill a lot!'));
    setText('#v46-swap-deck-btn', L('⚔️ Đổi đội hình 3 thẻ ra trận →', '⚔️ Change the 3-card team →'));
    setText('#v46-open-all', L('Mở hết', 'Open all'));
    setText('#v46-open-ad', L('+1 QC', '+1 Ad'));
    setHtml('#v46-deck-bar .v46-deck-hdr', '<span>' + L('⚔️ ĐỘI HÌNH RA TRẬN (', '⚔️ ACTIVE TEAM (') + '<span id="v46-deck-count">3</span>/3)</span>' +
      '<span style="font-weight:600;color:#8c6348;">' + L('Chỉ thẻ trong đội mới tính chỉ số', 'Only cards on the team count for stats') + '</span>');
    setText('#v46-sub-managers', L('⭐ Thẻ Quản Lý (6)', '⭐ Manager Cards (6)'));
    setText('#v46-sub-gacha', L('🐱 Gacha D → SSS (7)', '🐱 Gacha D → SSS (7)'));
    setText('#v46-pane-cards .v46-tap-hint', L('👆 Chạm vào từng thẻ để phóng to, chọn ra trận & nâng cấp', '👆 Tap a card to enlarge it, put it on the team & upgrade it'));
    var gb = document.getElementById('v43-gacha-btn');
    if (gb) {
      gb.title = L('Thẻ Quản Lý & Bộ sưu tập Thẻ Mèo Gacha', 'Manager Cards & Gacha Cat Collection');
      var lbl = gb.querySelector && gb.querySelector('.v43-lbl');
      if (lbl) lbl.textContent = L('Thẻ Mèo', 'Cat Cards');
    }
  }

  function renderHub(){
    applyStaticText();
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
    document.getElementById('v46-chest-summary').innerHTML = L('Điểm KD: <b>' + bp + ' ĐK</b> · Rương: <b>' + chests + '</b>', 'Biz points: <b>' + bp + ' BP</b> · Chests: <b>' + chests + '</b>');
    document.getElementById('v46-chest-rate').textContent = L('Tỷ lệ rơi rương: ', 'Chest drop rate: ') + getChestRate() + L(' (tối đa 11.5%)', ' (max 11.5%)');

    var b1 = document.getElementById('v46-open-1');
    var bAll = document.getElementById('v46-open-all');
    b1.textContent = L('MỞ 1 (', 'OPEN 1 (') + chests + ')';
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
            '<span class="v46-lv-pill">' + L('Cấp ', 'Lv.') + lv + '/10</span>' +
          '</div>' +
          (isEq ? '<span class="v46-eq-badge">' + L('⚔️ DÙNG', '⚔️ IN USE') + '</span>' : '') +
          '<div class="v46-art-wrap" style="border-color:' + meta.color + ';">' +
            (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + mName(meta) + '">' : '🐱') +
          '</div>' +
          '<div class="v46-mcard-name">' + mName(meta) + '</div>' +
          '<div class="v46-mcard-role">' + mVal(meta, lv) + ' ' + mStat(meta) + '</div>' +
          '<div class="v46-prog-wrap">' +
            '<div class="v46-prog-fill" style="width:' + pct + '%;background:' + (enoughCards || isMax ? '#2eb872' : '#4ea8de') + ';"></div>' +
            '<div class="v46-prog-txt">' + (isMax ? L('TỐI ĐA', 'MAX') : (owned + ' / ' + need + L(' thẻ', ' cards'))) + '</div>' +
          '</div>' +
          (isMax
            ? '<div class="v46-need-tag">' + L('★ Đã đạt cấp tối đa', '★ Max level reached') + '</div>'
            : (canUpgrade
                ? '<div class="v46-ready-tag">' + L('▲ NÂNG CẤP · ' + cost + ' ĐK', '▲ UPGRADE · ' + cost + ' BP') + '</div>'
                : (enoughCards
                    ? '<div class="v46-need-tag">' + L('Đủ thẻ · Cần ' + cost + ' ĐK', 'Enough cards · Needs ' + cost + ' BP') + '</div>'
                    : '<div class="v46-need-tag">' + L('Cần thêm ' + (need - owned) + ' thẻ', 'Need ' + (need - owned) + ' more cards') + '</div>')));
        el.onclick = function(){ openZoom(idx); };
        grid.appendChild(el);
      });
    } else {
      gachaItems().forEach(function(g, idx){
        var gr = gachaRecOf(st, g.rank);
        var owned = gr.level > 0;
        var el = document.createElement('div');
        el.className = 'v46-mcard';
        el.style.borderColor = owned ? g.color : '#b89f82';
        el.style.opacity = owned ? '1' : '0.78';
        el.innerHTML =
          '<div class="v46-mcard-top">' +
            '<span class="v46-tier-pill" style="background:' + g.color + ';">' + L('Bậc ', 'Tier ') + g.rank + '</span>' +
            '<span class="v46-lv-pill">' + g.rate + '</span>' +
          '</div>' +
          '<div class="v46-art-wrap" style="border-color:' + g.color + ';">' +
            (getArt(g.rank) ? '<img src="' + getArt(g.rank) + '" alt="' + g.name + '">' : '🐱') +
          '</div>' +
          '<div class="v46-mcard-name">' + g.name + '</div>' +
          '<div class="v46-mcard-role">' + g.effect + '</div>' +
          '<div class="v46-prog-wrap">' +
            '<div class="v46-prog-fill" style="width:' + (owned ? 100 : 0) + '%;background:' + g.color + ';"></div>' +
            '<div class="v46-prog-txt">' + (owned ? (L('Cấp ', 'Lv.') + gr.level + ' · ' + shardText(gr.shards)) : L('Chưa sở hữu', 'Not owned')) + '</div>' +
          '</div>' +
          '<div class="v46-need-tag">' + (owned ? (gachaTotalText(g, gr.level, curLang()) || '—') : shardText(gr.shards)) + '</div>';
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
      var curVal = mVal(meta, lv);
      var nextVal = mVal(meta, lv + 1);
      var spCur = getSkillSpec(meta.id, lv);

      box.innerHTML =
        '<div class="v46-zoom-head">' +
          '<span class="v46-tier-pill" style="background:' + meta.color + ';font-size:11px;padding:3px 9px;">' + L('THẺ BẬC ', 'CARD TIER ') + meta.tier + '</span>' +
          '<span class="v46-lv-pill" style="font-size:11px;padding:3px 9px;">' + L('Cấp ', 'Lv.') + lv + ' / 10</span>' +
          '<button id="v46-zoom-x" class="v46-close" type="button">✕</button>' +
        '</div>' +
        '<div class="v46-zoom-art" style="border-color:' + meta.color + ';">' +
          (getArt(meta.tier) ? '<img src="' + getArt(meta.tier) + '" alt="' + mName(meta) + '">' : '🐱') +
        '</div>' +
        '<div class="v46-zoom-name">' + mName(meta) + '</div>' +
        '<div class="v46-zoom-role">' + mRole(meta) + L(' · Tỷ lệ rơi: <b>', ' · Drop rate: <b>') + (meta.rate || '') + '</b><br>' + (isEq ? '<b style="color:#d97706;">' + L('⚔️ Đang ra trận', '⚔️ On the team') + '</b>' : '<span style="color:#9a7b64;">' + L('Chưa ra trận (không tính chỉ số)', 'Not on the team (stats not counted)') + '</span>') + '</div>' +
        '<div class="v46-zoom-box">' +
          '<div class="v46-stat-row"><span>' + L('Bị động (', 'Passive (') + mStat(meta) + '):</span><b>' + curVal + (isMax ? '' : ' → <span class="v46-stat-next">' + nextVal + '</span>') + '</b></div>' +
          '<div style="margin-top:5px;padding-top:5px;border-top:1px dashed #d5bca4;">' +
            '<div style="font-weight:800;color:#4e3121;">' + spCur.ico + L(' Kỹ năng: ', ' Skill: ') + spCur.name + L(' (Hồi ', ' (Cooldown ') + spCur.cd + 's)</div>' +
            '<div style="color:#15803d;font-weight:700;">' + L('Hiện tại: ', 'Current: ') + skillDesc(meta.id, lv) + '</div>' +
            (isMax ? '' : '<div style="font-size:11px;color:#7a5846;">' + L('Lên Cấp ', 'At Lv.') + (lv + 1) + ': ' + skillDesc(meta.id, lv + 1) + '</div>') +
          '</div>' +
        '</div>' +
        '<div class="v46-zoom-box">' +
          '<div style="display:flex;justify-content:space-between;margin-bottom:4px;font-weight:700;">' +
            '<span>' + L('Số thẻ đang có:', 'Cards owned:') + '</span><span>' + owned + ' / ' + need + L(' thẻ', ' cards') + '</span>' +
          '</div>' +
          '<div class="v46-prog-wrap" style="height:17px;">' +
            '<div class="v46-prog-fill" style="width:' + pct + '%;background:' + (enoughCards || isMax ? '#2eb872' : '#4ea8de') + ';"></div>' +
            '<div class="v46-prog-txt" style="font-size:10.5px;">' + (isMax ? 'MAX' : (owned + ' / ' + need)) + '</div>' +
          '</div>' +
          '<div style="margin-top:5px;font-size:11px;color:#6e4b36;">' +
            (isMax ? L('Thẻ đã đạt sức mạnh tối đa!', 'This card is at maximum power!') : (enoughCards ? L('✅ Đủ thẻ nâng cấp! Chi phí: <b>' + cost + ' ĐK</b> (Có: <b>' + bp + ' ĐK</b>)', '✅ Enough cards to upgrade! Cost: <b>' + cost + ' BP</b> (You have: <b>' + bp + ' BP</b>)') : L('📦 Cần thêm <b>' + (need - owned) + ' thẻ</b> để lên Cấp ' + (lv + 1) + ' (Phí: ' + cost + ' ĐK)', '📦 Need <b>' + (need - owned) + ' more cards</b> to reach Lv.' + (lv + 1) + ' (Cost: ' + cost + ' BP)'))) +
          '</div>' +
        '</div>' +
        '<div class="v46-zoom-actions">' +
          '<button id="v46-zoom-eq" class="v46-btn ' + (isEq ? 'v46-btn-red' : 'v46-btn-amber') + '" style="flex:1;padding:9px 6px;font-size:11.5px;" type="button">' +
            (isEq ? L('✕ GỠ RA KHỎI ĐỘI', '✕ REMOVE FROM TEAM') : (L('⚔️ ĐƯA RA DÙNG (', '⚔️ PUT ON TEAM (') + deck.length + '/3)')) +
          '</button>' +
          '<button id="v46-zoom-upg" class="v46-btn ' + (canUpgrade ? 'v46-btn-green' : 'v46-btn-cream') + '" style="flex:1;padding:9px 6px;font-size:11.5px;" ' + (canUpgrade ? '' : 'disabled') + ' type="button">' +
            (isMax ? L('★ TỐI ĐA', '★ MAX') : (canUpgrade ? (L('▲ NÂNG C', '▲ UPGRADE TO Lv.') + (lv + 1) + ' · ' + cost + L(' ĐK', ' BP')) : (enoughCards ? (L('THIẾU ĐK (', 'NEED BP (') + cost + ')') : (L('THIẾU ', 'NEED ') + (need - owned) + L(' THẺ', ' MORE CARDS'))))) +
          '</button>' +
        '</div>' +
        '<div id="v46-zoom-msg" style="text-align:center;font-size:11px;font-weight:700;color:#c2410c;min-height:15px;"></div>' +
        '<div class="v46-zoom-nav">' +
          '<button id="v46-prev" class="v46-btn v46-btn-cream" type="button">' + L('‹ Thẻ trước', '‹ Previous card') + '</button>' +
          '<span style="font-size:11px;font-weight:700;color:#8c6348;">' + (idx + 1) + ' / ' + MANAGER_META.length + '</span>' +
          '<button id="v46-next" class="v46-btn v46-btn-cream" type="button">' + L('Thẻ sau ›', 'Next card ›') + '</button>' +
        '</div>';

      document.getElementById('v46-zoom-eq').onclick = function(){
        if (window.__V46_BRIDGE__ && window.__V46_BRIDGE__.toggleEquip) {
          var r = window.__V46_BRIDGE__.toggleEquip(meta.id);
          if (r && !r.ok && r.reason === 'full') {
            document.getElementById('v46-zoom-msg').textContent = L('Đội hình đã đủ 3/3 thẻ! Hãy gỡ 1 thẻ đang dùng trước.', 'The team is full (3/3)! Remove a card first.');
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
      var items = gachaItems();
      var gm = items[idx];
      var gRecZ = gachaRecOf(st, gm.rank);
      var gNeed = gachaUpgradeNeed(gRecZ.level);
      var gOwned = gRecZ.level > 0;
      var gCan = gOwned && gRecZ.shards >= gNeed;
      var gTotal = gachaTotalText(gm, gRecZ.level, curLang());
      box.innerHTML =
        '<div class="v46-zoom-head">' +
          '<span class="v46-tier-pill" style="background:' + gm.color + ';font-size:11px;padding:3px 9px;">' + L('GACHA BẬC ', 'GACHA TIER ') + gm.rank + '</span>' +
          '<span class="v46-lv-pill" style="font-size:11px;padding:3px 9px;">' + L('Tỷ lệ: ', 'Rate: ') + gm.rate + '</span>' +
          '<button id="v46-zoom-x" class="v46-close" type="button">✕</button>' +
        '</div>' +
        '<div class="v46-zoom-art" style="border-color:' + gm.color + ';">' +
          (getArt(gm.rank) ? '<img src="' + getArt(gm.rank) + '" alt="' + gm.name + '">' : '🐱') +
        '</div>' +
        '<div class="v46-zoom-name">' + gm.name + '</div>' +
        '<div class="v46-zoom-role">' + L('Bậc ', 'Tier ') + gm.rank + ' · ' + gm.rarity + '</div>' +
        '<div class="v46-zoom-box">' +
          '<div class="v46-stat-row"><span>' + L('Cấp hiện tại:', 'Current level:') + '</span><b>' + (gOwned ? (L('Cấp ', 'Lv.') + gRecZ.level) : L('Chưa sở hữu', 'Not owned')) + '</b></div>' +
          '<div class="v46-stat-row"><span>' + L('Số mảnh đang có:', 'Shards owned:') + '</span><b>' + shardText(gRecZ.shards) + '</b></div>' +
          '<div class="v46-stat-row"><span>' + L('Mỗi cấp:', 'Per level:') + '</span><span class="v46-stat-next">' + gm.effect + '</span></div>' +
          '<div class="v46-stat-row"><span>' + L('Đang cộng:', 'Currently giving:') + '</span><b>' + (gTotal || '—') + '</b></div>' +
          '<div style="margin-top:6px;font-size:11px;color:#7a5846;">' + L('Bảo hiểm Pity: chắc chắn ra bậc A+ mỗi 10 rương, bậc S+ mỗi 30 rương.', 'Pity guarantee: a tier A+ card every 10 chests, a tier S+ card every 30 chests.') + '</div>' +
        '</div>' +
        '<div class="v46-zoom-actions">' +
          '<button id="v46-zoom-gupg" class="v46-btn ' + (gCan ? 'v46-btn-green' : 'v46-btn-cream') + '" style="flex:1;padding:9px 6px;font-size:11.5px;" ' + (gCan ? '' : 'disabled') + ' type="button">' +
            L('Nâng cấp (', 'Upgrade (') + gRecZ.shards + '/' + gNeed + L(' mảnh)', ' shards)') +
          '</button>' +
        '</div>' +
        '<div id="v46-zoom-msg" style="text-align:center;font-size:11px;font-weight:700;color:#c2410c;min-height:15px;">' +
          (!gOwned ? L('Mở Rương để nhận thẻ này.', 'Open chests to get this card.') : (gCan ? '' : L('Còn thiếu ' + (gNeed - gRecZ.shards) + ' mảnh để nâng cấp.', 'Need ' + (gNeed - gRecZ.shards) + ' more shards to upgrade.'))) +
        '</div>' +
        '<div class="v46-zoom-nav">' +
          '<button id="v46-prev" class="v46-btn v46-btn-cream" type="button">' + L('‹ Thẻ trước', '‹ Previous card') + '</button>' +
          '<span style="font-size:11px;font-weight:700;color:#8c6348;">' + (idx + 1) + ' / ' + items.length + '</span>' +
          '<button id="v46-next" class="v46-btn v46-btn-cream" type="button">' + L('Thẻ sau ›', 'Next card ›') + '</button>' +
        '</div>';

      document.getElementById('v46-zoom-gupg').onclick = function(){
        var live = getState() || {};
        var rec = live.gachaCats && live.gachaCats[gm.rank];
        var res = applyGachaUpgrade(rec);
        if (!res.ok) return;
        var saved = false;
        try { saved = !!(window.__V46_BRIDGE__ && window.__V46_BRIDGE__.saveAndRefresh && window.__V46_BRIDGE__.saveAndRefresh()); } catch(e){}
        if (!saved) {
          res.undo();
          document.getElementById('v46-zoom-msg').textContent = L('Chưa thể lưu. Hãy tải lại trò chơi.', 'Could not save. Please reload the game.');
          return;
        }
        renderHub();
        openZoom(idx);
        var msgEl = document.getElementById('v46-zoom-msg');
        if (msgEl) msgEl.textContent = L('Đã nâng cấp thẻ bậc ' + gm.rank + ' lên Cấp ' + rec.level + '!', 'Upgraded tier ' + gm.rank + ' card to Lv.' + rec.level + '!');
      };
    }

    document.getElementById('v46-zoom-x').onclick = closeZoom;
    document.getElementById('v46-prev').onclick = function(){
      var len = activeSub === 'managers' ? MANAGER_META.length : gachaItems().length;
      openZoom((idx - 1 + len) % len);
    };
    document.getElementById('v46-next').onclick = function(){
      var len = activeSub === 'managers' ? MANAGER_META.length : gachaItems().length;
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
      var items = gachaItems();
      var gm = items.find(function(x){ return x.rank === rk; }) || items[0];
      return { tier: gm.rank, color: gm.color, name: gm.name, kind: 'Gacha' };
    }
    var mm = MANAGER_META.find(function(x){ return x.id === d.id; });
    if (mm) return { tier: mm.tier, color: mm.color, name: mName(mm), kind: L('Quản lý', 'Manager') };
    return { tier: 'C', color: '#4ea8de', name: (d && d.name) || L('Thẻ Mèo', 'Cat Card'), kind: L('Thẻ', 'Card') };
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
      if (result.bizPoints) resHtml += '<span class="v46-res-pill">⭐ +' + Math.floor(result.bizPoints) + L(' ĐK', ' BP') + '</span>';
      if (result.cash) resHtml += '<span class="v46-res-pill">💰 +$' + Math.floor(result.cash) + '</span>';

      card.innerHTML =
        '<div class="v46-chest-title">' + L('🎉 MỞ ' + openedCount + ' RƯƠNG THÀNH CÔNG!', '🎉 OPENED ' + openedCount + (openedCount === 1 ? ' CHEST!' : ' CHESTS!')) + '</div>' +
        '<div class="v46-loot-grid">' + tilesHtml + '</div>' +
        (resHtml ? '<div class="v46-loot-res">' + resHtml + '</div>' : '') +
        '<button id="v46-chest-ok" class="v46-btn v46-btn-green" style="width:100%;padding:10px;font-size:13px;" type="button">' + L('NHẬN QUÀ', 'CLAIM') + '</button>';
      var okBtn = document.getElementById('v46-chest-ok');
      if (okBtn) okBtn.onclick = closeChestAnim;
    }

    card.innerHTML =
      '<div class="v46-chest-stage" id="v46-chest-tap">' +
        '<div class="v46-chest-glow"></div>' +
        chestSvg +
        '<div style="margin-top:12px;font-size:14px;font-weight:900;color:#78350f;position:relative;z-index:2;">' + L('✨ Đang mở ' + openedCount + ' rương...', '✨ Opening ' + openedCount + (openedCount === 1 ? ' chest...' : ' chests...')) + '</div>' +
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
