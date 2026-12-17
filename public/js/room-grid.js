/* Cat Game • Parcel & Paw. The same footprint, transform and occupied cells drive
   the live Phaser sprites, the editor, the customer queue and saved layouts. */
(function (global) {
  "use strict";
  // DX, DY: half a cell on the 9-cell plate. A room tier draws 9, 12 or 15 cells across the very same
  // floor diamond (art/blender/depot.py grows the hall and backs the camera off), so cells, props and
  // cats all shrink by 9/n while the room gains floor.
  const DX = 36.76, DY = 22.3, N = 9, SIZES = [9, 12, 15];
  // Layout editor zoom: target magnification and margins (plate units) kept around
  // the usable cells; the top margin leaves room for sprites on the back row.
  const ZOOM = 1.4, ZOOM_PAD = 14, ZOOM_TOP = 40;
  const front = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const roomNames = {
    inbound: ["Cửa Hàng", "Shop"], sorting: ["Kho Hàng", "Warehouse"],
    dispatch: ["Bãi Xe", "Dispatch"], power_plant: ["Trạm Điện", "Power Plant"],
    cat_lounge: ["Quán Cà Phê", "Cat Café"], fleet_garage: ["Gara", "Garage"],
    cold_chain: ["Kho Lạnh", "Cold Storage"], customs_hq: ["Hải Quan", "Customs"],
    airport: ["Sân Bay", "Airport"], drone_hub: ["Trạm Drone", "Drone Hub"]
  };
  // Each tuple is [slot ID, col, row, quarter turns]. A station's two service
  // tiles remain clear on opposite sides for its clerk and first customer.
  const templates = {
    inbound: [["counter0",3,4],["in_gate",8,6,1],["in_rack",4,2],["in_scale",4,8,1],
      ["counter1",6,3,3],["counter2",5,6,3],["counter3",3,7,2],["counter4",7,5,3],
      ["in_display",8,2],["in_kiosk",0,0]],
    sorting: [["bench0",3,4],["sort_table",1,3,1],["sort_scanner",6,8],["sort_ac",1,7],
      ["bench1",5,4],["bench2",7,7,1],["bench3",7,3,1],["bench4",7,5,1],
      ["sort_belt",2,3,1],["sort_robot",0,0]],
    dispatch: [["disp_ramp",6,5],["disp_board",3,6,1],["disp_dock",5,7],["disp_label",6,4],["disp_bike",4,6]],
    power_plant: [["pwr_gen",3,5],["pwr_battery",7,5],["pwr_panel",5,3],["pwr_solar",2,3],["pwr_coil",1,1]],
    cat_lounge: [["lounge_bar",5,3],["lounge_sofa",5,7,2],["lounge_game",2,3],["lounge_tank",3,3]],
    fleet_garage: [["garage_lift",3,6],["garage_tools",7,5],["garage_wash",3,2],["garage_bot",1,1]],
    cold_chain: [["cold_cryo",2,4,1],["cold_pack",6,4],["cold_ice",2,2],["cold_chiller",1,1]],
    customs_hq: [["cust_desk",3,6],["cust_vault",6,4],["cust_xray",2,4],["cust_forklift",2,5,1]],
    airport: [["airport_cart",3,6]],
    drone_hub: [["drone_pad",3,5],["drone_radar",6,4,1],["drone_charger",1,3],["drone_launcher",3,2]]
  };
  // Room items that only appear once the room itself reaches a tier (hall upgrade).
  // Missing ids are starter items, open from tier 1. Tier 2 keeps the tier-1 floor, so
  // its item must fit beside the starters; tier-3 items use the wider tier-3 floor.
  const unlockAt = Object.freeze({
    in_display:2, in_kiosk:3, sort_belt:2, sort_robot:3, disp_label:2, disp_bike:3,
    pwr_solar:2, pwr_coil:3, lounge_game:2, lounge_tank:3, garage_wash:2, garage_bot:3,
    cold_ice:2, cold_chiller:3, cust_xray:2, cust_forklift:3, drone_charger:2, drone_launcher:3
  });
  const long = new Set("counter bench in_gate in_rack sort_table disp_ramp disp_dock lounge_bar lounge_sofa garage_lift cold_cryo cust_desk pwr_gen drone_pad airport_cart sort_belt disp_bike pwr_solar garage_wash cust_xray drone_launcher".split(" "));
  const projectN = (n, x, y) => { const k=9/n; return {x:380 + (x-y)*DX*k, y:482 + (x+y-(n-1))*DY*k}; };
  function tileN(n, px, py) {
    const k=9/n, a=(px-380)/(DX*k), b=(py-482)/(DY*k), m=(n-1)/2;
    return {x:Math.round(m+(b+a)/2)+0, y:Math.round(m+(b-a)/2)+0};
  }
  // The 9-cell plate: fixed lanes in the engine are drawn in these units on every tier.
  const project = (x, y) => projectN(9, x, y);
  const tile = (px, py) => tileN(9, px, py);
  // The cells of a room at its current tier.
  const sizeOf = room => SIZES[(tierOf[room]||1)-1];
  const scaleOf = room => 9/sizeOf(room);
  const at = (room, x, y) => projectN(sizeOf(room), x, y);
  function size(kind, r) {
    const n = long.has(kind) ? 2 : 1;
    return r%2 ? {w:1,h:n} : {w:n,h:1};
  }
  function slot(id, x, y, r=0) {
    const kind = id.replace(/\d+$/, ""), station = kind === "bench" || kind === "counter";
    return {id,kind,station,x,y,r,...size(kind,r)};
  }
  function center(it, room) { return at(room, it.x + (it.w-1)*.5, it.y + (it.h-1)*.5); }
  function cells(it) {
    const result = [];
    for (let u=0;u<it.w;u++) for (let v=0;v<it.h;v++) result.push({x:it.x+u,y:it.y+v});
    if (it.station) {
      const [dx,dy] = front[it.r];
      result.push({x:it.x+dx,y:it.y+dy,role:"service"},{x:it.x-dx,y:it.y-dy,role:"staff"});
    }
    return result;
  }
  // Safe intersection across all three floor meshes. In addition to scenery,
  // leave the intake mat, staging pallets, belts, vehicles and paths free.
  // Room tier (1..3) follows the hall art on screen. Tiers only rise during play; a layout saved
  // on a bigger floor is re-fitted by layout() if a room is ever shown at a lower tier again.
  const tierOf = Object.create(null);
  // Floors of the grown halls (# = wall row, a prop of the rendered art, or a lane the 9-cell rules
  // keep clear, mapped onto the finer cells), measured from the Blender set dressing.
  const GRID = {
    inbound: {
      2: ["############", "############", "############", "#...........", "#..........#", "#........###", "#........###", "####........", "##.#........", "##.#........", "##.#........", "##.#.......#"],
      3: ["###############", "#..............", "#.#############", "#..............", "#..............", "#............##", "#............##", "#...........###", "#####..........", "#####..........", "##.##..........", "#..##..........", "#..##..........", "#..##..........", "#..##.........."]},
    sorting: {
      2: ["############", "############", "############", "############", "#...........", "#...........", "#...........", "####........", "####........", "#...........", "#...........", "#..........#"],
      3: ["###############", "#..............", "#.#############", "#.#############", "#.#############", "#..............", "#..............", "#..............", "#.###..........", "#.###..........", "#.###..........", "#.###..........", "#..............", "#..............", "#.............."]},
    dispatch: {
      2: ["############", "###########.", "##..#######.", "##.#########", "############", "########...#", "########...#", "########....", "####........", "####........", "####........", "####.......#"],
      3: ["###############", "#####........#.", "#....########..", "##.############", "#..############", "#.#############", "#.#############", "##########...##", "#.########.....", "#.########.....", "#####..........", "#.###..........", "#####..........", "#####..........", "#.###.........."]},
    power_plant: {
      2: ["############", "####..##.###", "####....#..#", "############", "#...........", "##..........", "##..........", "##..........", "##..........", "##..........", "##..........", "#..........#"],
      3: ["###############", "#...#.....#....", "#.#..........##", "#.#############", "#.#############", "#..............", "##.............", "##.............", "##.............", "##.............", "##.............", "#..............", "##.............", "##.............", "#.............."]},
    cat_lounge: {
      2: ["############", "############", "#..#########", "############", "###.........", "#...####....", "##..####....", "##..####....", "##..####....", "##..........", "##..........", "#..#.......#"],
      3: ["###############", "##.############", "#..############", "#.#############", "#.#############", "#.#............", "#.#............", "###..#####.....", "###..#####.....", "###..#####.....", "###..#####.....", "###............", "###............", "#####..........", "#..##.........."]},
    fleet_garage: {
      2: ["############", "##.######.##", "#..######...", "####....#...", "#..######...", "#########...", "#########...", "##.######...", "##.#....#...", "#..#....#...", "##.#....#...", "##.........#"],
      3: ["###############", "##...........##", "#..#########...", "#.#............", "#.#............", "##...#####.....", "##.#.#####.#...", "####.#####.#...", "##.#.#####.#...", "##.#.#####.#...", "##.#.......#...", "##.............", "##.##.....##...", "##.............", "##............."]},
    cold_chain: {
      2: ["############", "#..#####.##.", "##.#####....", "##..........", "##..........", "##..........", "##..........", "##..........", "###.........", "###.........", "###.........", "###........#"],
      3: ["###############", "#..#######.....", "#..#######.....", "#..............", "#..............", "#..............", "#..............", "#..............", "#..............", "#..............", "#.#............", "#.#............", "#.#............", "#.#............", "#.#............"]},
    customs_hq: {
      2: ["############", "############", "##########.#", "##########.#", "#.##########", "#...........", "##..........", "##..........", "#...........", "###.........", "###.........", "#..........."],
      3: ["###############", "###############", "###############", "####....#......", "###....#...#..#", "###############", "###############", "##.............", "##.............", "#..............", "#..............", "#..............", "###............", "##.............", "##............."]},
    airport: {
      2: ["############", "##......#.#.", "#.#.....###.", "###......###", "###......###", "##......#.#.", "##......#...", "##.......###", "#........###", "###......##.", "##.......##.", "#.#......##."],
      3: ["###############", "##.............", "#.........#####", "#.#..........#.", "#.#.........###", "##.#.......####", "##...........#.", "##.#......##...", "##..........###", "#..........####", "#..........####", "#..........###.", "##.#........#..", "##.........###.", "##.#.......##.."]},
    drone_hub: {
      2: ["############", "###..#####.#", "###........#", "####........", "#...........", "#...........", "#...........", "#...........", "#...........", "###.........", "###.........", "###........."],
      3: ["###############", "####...#####...", "####.........##", "#####..........", "#.###..........", "#..............", "#..............", "#..............", "#..............", "#..............", "#..............", "#..............", "#.#............", "###............", "#.#............"]}
  };
  // A 9-cell position moved to the same spot of an n-cell floor (the art grows away from the front
  // corner, cell edge 8.5 -> n-0.5, by n/9).
  const grow = (n, g) => (n-.5)-(8.5-g)*n/9;
  // Grown-floor defaults that could not stay on their mapped spot (moved to the nearest valid one, with
  // every station of the tier placed and, in the shop, every desk reachable from the door).
  const GROWN = {
    inbound: {3: {in_kiosk:[1,1,0]}},
    sorting: {3: {sort_robot:[1,1,0]}},
    power_plant: {3: {pwr_coil:[2,1,0]}}
  };
  function templatesFor(room) {
    const t=tierNow(room), n=sizeOf(room);
    if (t===1) return templates[room]||[];
    return (templates[room]||[]).map(([id,x,y,r=0])=>{
      const fixed=GROWN[room]?.[t]?.[id];
      if (fixed) return [id,...fixed];
      const it=slot(id,x,y,r);
      return [id,Math.round(grow(n,x+(it.w-1)/2)-(it.w-1)/2),Math.round(grow(n,y+(it.h-1)/2)-(it.h-1)/2),r];
    });
  }
  // Counters (shop) and benches (warehouse) a room holds at its tier; hired staff above that keep theirs.
  const CAPS = [2, 3, 5];
  const staffOf = Object.create(null), ownedOf = Object.create(null);
  function setStock(room, staff, owned) {
    staffOf[room]=Math.max(0,Math.floor(+staff)||0);
    ownedOf[room]=owned ? new Set(owned) : null;
  }
  const stationCap = room => Math.max(CAPS[tierNow(room)-1], staffOf[room]||0);
  function setTier(room,tier) {
    const t=Math.min(3,Math.max(1,Math.floor(+tier)||1));
    if (tierOf[room]===t) return false;
    tierOf[room]=t;
    return true;
  }
  const tierKey = room => room+":"+tierNow(room)+":"+stationCap(room);
  const tierNow = room => tierOf[room]||1;
  // The items a room offers now: its tier's items, stations up to the cap, and (in the game) only
  // the items already bought; an unbought item takes no floor until it is bought and placed.
  const available = room => templatesFor(room).filter(([id])=>{
    if ((unlockAt[id]||1)>tierNow(room)) return false;
    const kind=id.replace(/\d+$/, "");
    if (kind==="counter" || kind==="bench") return +id.at(-1)<stationCap(room);
    return kind==="airport_cart" || !ownedOf[room] || ownedOf[room].has(id);
  });
  function blocked(room,x,y) {
    const n=sizeOf(room);
    if (x<0 || y<0 || x>=n || y>=n) return true;
    if (n>9) return !GRID[room] || GRID[room][tierNow(room)][y][x]==="#" || (room==="inbound" && mat(x,y));
    if (x<1 || y<1) return true;
    switch(room) {
      case "inbound": return y===1 || (x<=2 && y>=5) || (x>=7 && y===4) || (x===8 && y===3);
      case "sorting": return y<=2 || (x<=2 && y>=5 && y<=6);
      case "dispatch": return y<=3 || x<=2 || (x<=5 && y<=5) || (x===8 && y===4);
      case "power_plant": return y<=2 || x<=1;
      case "cat_lounge": return y<=2 || x<=1 || (x===2 && y>=4);
      case "fleet_garage": return x<=1 || y<=1 || ((x===2 || x===6) && y<=7)
        || (x>=3 && x<=5 && y>=3 && y<=5);
      case "cold_chain": return x<=1 || y<=1;
      case "customs_hq": return x<=1 || y<=3;
      case "airport": return x<=1 || x>=6;
      case "drone_hub": return y<=1 || (x<=2 && y<=2) || (x<=1 && y>=7);
      default: return true;
    }
  }
  const cellKey = c => c.y*32+c.x;
  function reason(room, it, others) {
    if (![it.x,it.y,it.r].every(Number.isInteger) || it.r<0 || it.r>3) return "wall";
    if (!available(room).some(([id])=>id===it.id)) return "room";
    const used = new Set(others.filter(e=>e.id!==it.id).flatMap(e=>cells(e).map(cellKey)));
    for (const c of cells(slot(it.id,it.x,it.y,it.r))) {
      if (blocked(room,c.x,c.y)) return c.role ? "access" : "wall";
      if (used.has(cellKey(c))) return c.role ? "access" : "taken";
    }
    return "";
  }
  // Fit even the last two or three future hires before accepting a change.
  // Their workstations don't occupy visible tiles yet. A deterministic search
  // keeps existing coordinates fixed and backtracks over *new* stations only.
  // Orientations 2/3 occupy the same cells as 0/1, including both access tiles.
  const stationOptions={};
  function completeTeam(room, placed) {
    if (room!=="inbound" && room!=="sorting") return placed;
    const missing=available(room).map(args=>slot(...args))
      .filter(it=>it.station && !placed.some(p=>p.id===it.id));
    if (!missing.length) return placed;
    const optionKey=tierKey(room);
    if (!stationOptions[optionKey]) {
      const options=stationOptions[optionKey]=[], n=sizeOf(room);
      for (let r=0;r<2;r++) for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
        const candidate=slot(missing[0].id,x,y,r);
        if (!reason(room,candidate,[])) options.push({x,y,r,keys:cells(candidate).map(cellKey)});
      }
    }
    const used=new Set(placed.flatMap(it=>cells(it).map(cellKey)));
    const team=[...placed];
    function fill(i) {
      if (i===missing.length) return true;
      const wanted=missing[i];
      const candidates=[{...wanted,keys:cells(wanted).map(cellKey)},...stationOptions[optionKey]];
      for (const {x,y,r,keys} of candidates) {
        if (keys.some(k=>used.has(k))) continue;
        for (const k of keys) used.add(k);
        team.push(slot(wanted.id,x,y,r));
        if (fill(i+1)) return true;
        team.pop();
        for (const k of keys) used.delete(k);
      }
      return false;
    }
    return fill(0) ? team : null;
  }
  function placement(room,candidate,items) {
    const error=reason(room,candidate,items);
    if (error) return error;
    const trial=items.map(it=>it.id===candidate.id ? slot(it.id,candidate.x,candidate.y,candidate.r) : it);
    return completeTeam(room,trial) ? "" : "capacity";
  }
  function validRoom(room,list) {
    return list.length>0 && new Set(list.map(it=>it.id)).size===list.length &&
      list.every(it=>!reason(room,it,list)) && !!completeTeam(room,list);
  }
  function parseLayoutCode(text,room,items) {
    if (typeof text!=="string" || !text.trim() || text.length>8192) return null;
    try {
      const data=JSON.parse(text);
      if (!data || data.v!==1 || data.room!==room || !Array.isArray(data.slots) ||
          data.slots.length!==items.length) return null;
      const input=new Map();
      for (const e of data.slots) {
        if (!e || typeof e.id!=="string" || input.has(e.id) ||
            ![e.x,e.y,e.r].every(Number.isInteger)) return null;
        input.set(e.id,slot(e.id,e.x,e.y,e.r));
      }
      const draft=items.map(it=>input.get(it.id));
      return draft.every(Boolean) && validRoom(room,draft) ? draft : null;
    } catch {return null;}
  }
  const stockTags=["","priority","spare","move"];
  const tagName=tag=>({
    priority:tr("Ưu tiên","Priority"),spare:tr("Dự phòng","Spare"),move:tr("Cần dời","Move")
  }[tag]||tr("Không nhãn","No tag"));
  const stampKey = room => "cat-grid-stamp-v1:"+room;
  const keyFor = room => "cat-grid-v1:"+room;
  // Persist only visible items. Reconstruct the same full team before filtering
  // it by staff count: each subsequent hire reveals the next planned position.
  function layout(room,staff=1,raw=null) {
    const all=available(room).map(args=>slot(...args));
    const visible=all.filter(it=>!it.station || +it.id.at(-1)<=staff);
    if (!Array.isArray(raw) || !raw.length) return visible;
    const fixed=[];
    for (const item of all) {
      const e=raw.find(a=>a && a.id===item.id);
      if (!e || ![e.x,e.y,e.r].every(Number.isInteger)) continue;
      const candidate=slot(e.id,e.x,e.y,e.r);
      if (!reason(room,candidate,fixed)) fixed.push(candidate);
    }
    // A partial or old save can lack a prop. Try its default, then a free
    // footprint. Only ignore a damaged entry when no complete room can fit.
    while (fixed.length) {
      const placed=[...fixed];
      for (const it of all) {
        if (it.station || placed.some(v=>v.id===it.id)) continue;
        if (!reason(room,it,placed)) {placed.push(it);continue;}
        let free;
        const n=sizeOf(room);
        for (let r=0;r<2 && !free;r++) for (let y=0;y<n && !free;y++) for (let x=0;x<n && !free;x++) {
          const p=slot(it.id,x,y,r);
          if (!reason(room,p,placed)) free=p;
        }
        if (free) placed.push(free);
      }
      const full=completeTeam(room,placed);
      if (full?.length===all.length) return visible.map(item=>full.find(v=>v.id===item.id));
      fixed.pop();
    }
    return visible;
  }
  // The mat is reserved against furniture, but open to foot traffic.
  // The 9-cell plate cell under cell g of an n-cell floor.
  const plateCell = (n, g) => Math.round(8.5-((n-.5)-g)*9/n);
  // The shop door slides along its wall with the grown hall: row 7 of 9, row 9 of 12, row 12 of 15.
  // Its mat covers the cells over the 9-cell mat (columns 1-2, rows 6-7).
  const doorAt = () => { const n=sizeOf("inbound"); return {x:1,y:Math.round(grow(n,7)-.01)}; };
  const mat = (x,y) => { const n=sizeOf("inbound"), a=plateCell(n,x), b=plateCell(n,y); return x>=1 && a<=2 && b>=6 && b<=7; };
  const steps = [[1,0],[0,-1],[0,1],[-1,0]];
  function customerNav(items) {
    const occupied = new Set(items.flatMap(it=>cells(it).filter(c=>c.role!=="service").map(cellKey)));
    const open = (x,y) => (!blocked("inbound",x,y) || mat(x,y)) && !occupied.has(cellKey({x,y}));
    const trees = new Map(), door = doorAt();
    function tree(start) {
      const key=cellKey(start);
      if (trees.has(key)) return trees.get(key);
      const map=new Map();
      if (open(start.x,start.y)) {
        const work=[start];
        map.set(key,{tile:start,prev:null,d:0});
        for (let i=0;i<work.length;i++) {
          const node=work[i], id=cellKey(node), d=map.get(id).d+1;
          for (const [dx,dy] of steps) {
            const next={x:node.x+dx,y:node.y+dy}, nk=cellKey(next);
            if (!open(next.x,next.y) || map.has(nk)) continue;
            map.set(nk,{tile:next,prev:id,d});
            work.push(next);
          }
        }
      }
      trees.set(key,map);
      return map;
    }
    const connected=tree(door);
    function path(start,goal) {
      if (!open(start.x,start.y) || !open(goal.x,goal.y)) return null;
      const map=tree(start), end=cellKey(goal), result=[];
      if (!map.has(end)) return null;
      for (let id=end;id!==null;id=map.get(id).prev) result.push(map.get(id).tile);
      return result.reverse();
    }
    const allDesks=items.filter(it=>it.station).map(it=>{
      const [dx,dy]=front[it.r], face={x:it.x+dx,y:it.y+dy};
      return {id:it.id,face,dist:connected.get(cellKey(face))?.d ?? Infinity};
    });
    const desks=allDesks.filter(d=>Number.isFinite(d.dist)).sort((a,b)=>a.dist-b.dist || a.id.localeCompare(b.id));
    const inaccessible=allDesks.filter(d=>!Number.isFinite(d.dist));
    // Unstaffed silhouettes are not in items. Occupied staff tiles may not be
    // used as shortcuts. A split island is rejected even if its face is empty.
    const frontKeys=new Set(desks.map(d=>cellKey(d.face)));
    const waiting=[...connected.values()].filter(n=>n.d>0 && !frontKeys.has(cellKey(n.tile)))
      .sort((a,b)=>a.d-b.d).map(n=>n.tile);
    function destination(index) {
      if (desks[index]) return desks[index].face;
      return waiting[index-desks.length] || door;
    }
    return {door,open,path,desks,inaccessible,destination};
  }
  function suggestDesk(items,activeId,installedIds) {
    const index=items.findIndex(it=>it.id===activeId);
    const active=items[index];
    if (!active?.station || !installedIds.includes(activeId)) return null;
    const installed=new Set(installedIds);
    const filtered=group=>group.filter(it=>installed.has(it.id));
    const distance=nav=>{
      const desk=nav.desks.find(d=>d.id===activeId);
      return desk ? (nav.path(nav.door,desk.face)?.length ?? Infinity)-1 : Infinity;
    };
    const current=customerNav(filtered(items));
    const threshold=current.inaccessible.length ? Infinity : distance(current);
    let result=null;
    const n=sizeOf("inbound");
    for (let r=0;r<4;r++) for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      if (x===active.x && y===active.y && r===active.r) continue;
      const candidate=slot(activeId,x,y,r);
      if (placement("inbound",candidate,items)) continue;
      const draft=[...items];draft[index]=candidate;
      const nav=customerNav(filtered(draft));
      if (nav.inaccessible.length) continue;
      const steps=distance(nav);
      const effort=Math.abs(active.x-x)+Math.abs(active.y-y)+Math.min((r-active.r+4)%4,(active.r-r+4)%4)*.25;
      if (steps<threshold && (!result || steps<result.steps || steps===result.steps && effort<result.effort))
        result={candidate,steps,effort,oldSteps:threshold};
    }
    return result;
  }
  const model = {N,DX,DY,SIZES,CAPS,GRID,templates,unlockAt,available,project,projectN,tile,tileN,at,sizeOf,scaleOf,
    slot,cells,blocked,setTier,setStock,stationCap,templatesFor,reason,placement,validRoom,center,layout,keyFor,customerNav,parseLayoutCode,suggestDesk};
  if (typeof module!=="undefined" && module.exports) {module.exports=model;return;}
  if (new URLSearchParams(location.search).get("art")==="classic") return;
  const svgNS="http://www.w3.org/2000/svg";
  const pathFor = name => "art/blender-props/"+name+".webp";
  const texFor = name => "room-grid:"+name;
  const tr = (a,b) => document.documentElement.lang==="en" ? b : a;
  const byId = (id) => document.getElementById("cat-layout-"+id);
  const rooms = Object.keys(templates);
  function read(room) {
    try { return JSON.parse(localStorage.getItem(keyFor(room))); } catch { return null; }
  }
  function node(tag,attrs) {
    const el=document.createElementNS(svgNS,tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v));
    return el;
  }
  function diamond(room,x,y,pad=2) {
    const k=scaleOf(room),p=at(room,x,y),w=DX*k-pad*k,h=DY*k-pad*.6*k;
    return [[0,-h],[w,0],[0,h],[-w,0]].map(([dx,dy])=>(p.x+dx)+","+(p.y+dy)).join(" ");
  }
  function localName(it, entries) {
    if (it.kind==="airport_cart") return tr("Xe hành lý", "Luggage cart");
    if (!it.station) return entries[it.id].name;
    return (it.kind==="counter" ? tr("Bàn nhận đơn","Receiving desk") : tr("Bàn soạn hàng","Sorting bench"))+" "+(Number(it.id.at(-1))+1);
  }
  class RoomGrid {
    constructor(scene, config) {
      this.scene=scene;
      this.config=config;
      this.live={};
      this.saved=Object.fromEntries(rooms.map(room=>[room,read(room)]));
      this.pending=new Set();
      this.editing=false;
      this.showCustomerPaths=false;
      this.showNextDesk=false;
      this.moreOpen=false;
      this.doorNoticeAt=0;
      this.photoEpoch=0;
      this.photoBusy=false;
      this.undoSteps=[]; this.redoSteps=[];
      this.items=[];
      this.room="";
      this.destroyed=false;
      this.shadows={};
      const dressing=scene.dressing;
      for (const room of rooms) {
        const g=scene.add.graphics();
        dressing.layers[room].addAt(g,0);
        this.shadows[room]=g;
      }
      this.airportCart=scene.add.image(0,0,"__DEFAULT").setVisible(false);
      dressing.layers.airport.add(this.airportCart);
      // A grown hall draws everything standing in it (props, desks, cats, carriers, customers) at
      // 9/n of its size. Scale only for the frame being drawn, so game code keeps plain scales.
      this.drawn=[];
      this.onPreRender=()=>{
        for (const room of rooms) {
          const k=scaleOf(room);
          if (k===1) continue;
          const list=[...dressing.layers[room].list];
          if (room==="inbound") for (const rig of scene.customerRigs||[]) list.push(rig.container);
          for (const o of list) {
            if (!o.visible || !(o.type==="Image" || o.type==="Sprite" || o.type==="Container")) continue;
            this.drawn.push(o,o.scaleX,o.scaleY);
            o.scaleX*=k; o.scaleY*=k;
          }
        }
      };
      this.onPostRender=()=>{
        const d=this.drawn;
        for (let i=0;i<d.length;i+=3) { d[i].scaleX=d[i+1]; d[i].scaleY=d[i+2]; }
        d.length=0;
      };
      scene.game.events.on("prerender",this.onPreRender);
      scene.game.events.on("postrender",this.onPostRender);
      this.buildEditor();
      this.apply();
      this.tick();
    }
    hall() {return this.config.halls[this.scene.currentHall];}
    unlocked(room) {
      const s=this.scene;
      return !!s.hallImgs[room] && s.hallImgs[room].texture.key!=="hall-construction" &&
        (["inbound","sorting","dispatch","power_plant"].includes(room) || !!s.state.facilities?.[room]?.unlocked);
    }
    count(room) {return this.scene.dressing.staff[room]||1;}
    isPlanned(it,room) {
      if (it.station) return Number(it.id.at(-1))>=this.count(room);
      return it.kind!=="airport_cart" && !this.scene.state.roomSlots?.[it.id];
    }
    art(it,room) {
      if (it.kind==="airport_cart") return it.kind+"-"+it.r;
      const tier=it.station ? this.scene.dressing.tier[room] : this.scene.state.roomSlots?.[it.id];
      return (it.station ? "st-"+it.kind : "item-"+it.kind)+"-"+Math.min(3,Math.max(1,tier||1))+"-"+it.r;
    }
    // Only decode the variants actually displayed in the live game. Editor previews
    // use the very same WebPs, so selecting an orientation also warms the cache.
    request(name) {
      const key=texFor(name), s=this.scene;
      if (s.textures.exists(key)) return key;
      if (this.pending.has(name)) return null;
      this.pending.add(name);
      const image=new Image();
      image.onload=()=>{
        if (this.destroyed) return;
        this.pending.delete(name);
        if (!s.textures.exists(key)) s.textures.addImage(key,image);
        s.dressingHash=-1;
        if (this.editing) this.paint();
      };
      image.onerror=()=>{
        if (this.destroyed) return;
        this.failed ??= new Set();
        this.failed.add(name);
        if (this.editing) this.paint();
      };
      image.src=pathFor(name);
      return null;
    }
    fitArt(key) {
      if (!/^(item-|st-counter-|st-bench-)/.test(key)) return key;
      return this.request(key+"-0") || key;
    }
    place(img,it,room,p) {
      const texture=this.request(this.art(it,room));
      img.setPosition(p.x,p.y).setOrigin(.5,.75).setFlipX(false).setScale(.5);
      if (texture) img.setTexture(texture);
      else if (img.texture.key==="__DEFAULT") img.setVisible(false);
    }
    world(room,it) {
      const p=center(it,room);
      return {x:p.x,y:p.y+this.scene.hallImgs[room].y};
    }
    floorPoint(room,id) {
      const it=this.live[room]?.find(t=>t.id===id);
      return it ? this.world(room,it) : null;
    }
    // Read each room's tier from the hall art actually drawn (hall-<room>-<tier>).
    syncTiers() {
      let changed=false;
      for (const room of rooms) {
        const key=this.scene.hallImgs[room]?.texture?.key||"";
        const m=/-(\d)$/.exec(key);
        if (m && setTier(room,+m[1])) changed=true;
      }
      return changed;
    }
    // Bought room items (level > 0) are the only non-station items on the floor.
    owned(room) {
      const slots=this.scene.state.roomSlots||{};
      return (templates[room]||[]).map(t=>t[0]).filter(id=>slots[id]>0);
    }
    apply() {
      const s=this.scene,d=s.dressing;
      this.syncTiers();
      for (const room of rooms) {
        const count=this.count(room), active=this.unlocked(room), k=scaleOf(room);
        setStock(room,room==="inbound" || room==="sorting" ? count : 0,this.owned(room));
        const list=layout(room,count,this.saved[room]);
        this.live[room]=list;
        const shadow=this.shadows[room];
        shadow.clear();
        if (room==="airport") this.airportCart.setVisible(active);
        for (const it of list) {
          const p=this.world(room,it);
          if (it.station) {
            const idx=+it.id.at(-1);
            if (idx<count) {
              const a=d.stations[room][idx];
              this.place(a.stand,it,room,p);
              const [dx,dy]=front[it.r], behind=at(room,it.x-dx*.88,it.y-dy*.88);
              a.cat.setPosition(behind.x,s.hallImgs[room].y+behind.y).setFlipX(it.r===1 || it.r===2);
            } else {
              const ghost=d.ghosts.find(g=>g.key===room);
              this.place(ghost.img,it,room,p);
              ghost.label.setPosition(p.x,p.y-36);
              ghost.hit.setPosition(p.x,p.y-16).setSize(92,65);
            }
          } else if (it.kind==="airport_cart") {
            if (active) this.place(this.airportCart,it,room,p);
          } else {
            const entry=d.items.find(v=>v.id===it.id);
            if (!entry) continue;
            entry.baseX=p.x; entry.baseY=p.y; entry.baseScale=.5;
            entry.plus.setPosition(p.x,p.y-40*k);
            entry.hit.setPosition(p.x,p.y-18*k).setSize((long.has(it.kind) ? 90 : 66)*k,68*k);
            entry.hit.input?.hitArea?.setSize?.(entry.hit.width,entry.hit.height);
            if (active) this.place(entry.img,it,room,p);
          }
          if (active && !this.isPlanned(it,room)) {
            for (const c of cells(it)) if (!c.role) {
              const q=at(room,c.x,c.y);
              shadow.fillStyle(0x554136,.17).fillEllipse(q.x,s.hallImgs[room].y+q.y+4*k,61*k,29*k);
            }
          }
        }
      }
      this.rebuildQueues();
    }
    rebuildQueues() {
      const active=(this.live.inbound||[]).filter(it=>!this.isPlanned(it,"inbound"));
      const key=active.map(it=>`${it.id}:${it.x},${it.y},${it.r}`).join(";");
      if (this.nav && this.navKey===key) return;
      this.navKey=key;
      this.nav=customerNav(active);
    }
    hasReachableDesk() { return !!this.nav?.desks.length; }
    // No desk can be reached from the door: serve the head customer at their waiting cell by the
    // door, so a bad layout slows the shop down instead of locking it.
    get doorService() {
      return !!this.nav && !!this.scene.state.customerQueue?.length && !this.hasReachableDesk() &&
        !this.scene.isTutorialRunning();
    }
    planCustomerQueue(entries) {
      if (!this.nav) return new Map();
      const key=entries.map(e=>e.id).join(";");
      if (key===this.planKey && this.plannedNav===this.nav) return this.customerPlans;
      this.planKey=key;
      this.plannedNav=this.nav;
      const nav=this.nav, plans=new Map(), used=new Set();
      const heads=entries.slice(0,nav.desks.length);
      for (const e of heads) {
        const id=this.customerPlans?.get(e.id)?.desk?.id;
        const desk=nav.desks.find(d=>d.id===id);
        if (desk && !used.has(id)) { plans.set(e.id,{desk,cell:desk.face}); used.add(id); }
      }
      heads.forEach(e=>{
        if (plans.has(e.id)) return;
        const desk=nav.desks.find(d=>!used.has(d.id));
        plans.set(e.id,{desk,cell:desk.face}); used.add(desk.id);
      });
      entries.slice(heads.length).forEach((e,i)=>plans.set(e.id,{desk:null,cell:nav.destination(nav.desks.length+i)}));
      this.customerPlans=plans;
      return plans;
    }
    receiveStatus() {
      const entry=this.scene.state.customerQueue?.[0];
      if (!entry || !this.nav) return "";
      if (this.scene.isTutorialRunning()) return "";
      const plan=this.planCustomerQueue(this.scene.state.customerQueue).get(entry.id);
      if (!plan) return "";
      const p=this.customerPoint(plan.cell);
      const rig=this.scene.customerRigs.find(r=>r.id===entry.id && !r.leaving && !r.served);
      return rig && Math.hypot(rig.container.x-p.x,rig.container.y-p.y)<1 ? "" : "arriving";
    }
    customerPoint(cell) {
      const p=at("inbound",cell.x,cell.y);
      p.y+=this.scene.hallImgs.inbound.y;
      return p;
    }
    queueSpot(index,total,out) {
      const p=this.customerPoint(this.nav?.destination(index) || doorAt());
      out.x=p.x; out.y=p.y;
      return out;
    }
    customerWalk(rig,goal,dt,leg) {
      const nav=this.nav, door=nav.door;
      const entrance=this.customerPoint(door);
      const pos=rig.container;
      if (!rig.navOrigin) rig.navOrigin=door;
      if (rig.navGraph!==nav && !nav.open(rig.navOrigin.x,rig.navOrigin.y)) {
        // A layout can be edited with a customer standing on a newly occupied
        // tile. Restart at the entrance rather than walking out through it.
        rig.navOrigin=door;
        pos.setPosition(entrance.x,entrance.y).setAlpha(0);
      }
      const key=`${leg}:${goal.x},${goal.y}`;
      if (rig.navGraph!==nav || rig.navTarget!==key) {
        rig.navGraph=nav;
        rig.navTarget=key;
        rig.navPath=nav.path(rig.navOrigin,goal);
        if (!rig.navPath && leg!=="out" && nav.path(door,goal)) {
          rig.navOrigin=door;
          pos.setPosition(entrance.x,entrance.y).setAlpha(0);
          rig.navPath=nav.path(door,goal);
        }
        rig.navStep=0;
      }
      if (!rig.navPath) {
        if (leg==="out") { pos.setAlpha(0); return true; }
        // Keep the visual and the queued order till the next layout or timeout.
        return false;
      }
      const next=rig.navPath[rig.navStep];
      const p=this.customerPoint(next);
      const done=this.scene.walkCustomer(rig,p.x,p.y,dt,null);
      const alpha=Math.min(1,Math.hypot(pos.x-entrance.x,pos.y-entrance.y)/42);
      pos.setAlpha(leg==="out" ? alpha : Math.max(.35,alpha));
      if (!done) return false;
      rig.navOrigin=next;
      if (rig.navStep===rig.navPath.length-1) return true;
      rig.navStep++;
      return false;
    }
    // Plate points keep their place on every tier: a grown hall spreads its art over the same floor.
    artPoint(room,p) { return p; }
    stops(room,original) {
      const list=this.live[room];
      if (!list) return original;
      const busy=new Set(list.flatMap(it=>cells(it).map(cellKey)));
      const choices=[], n=sizeOf(room);
      for(let x=0;x<n;x++) for(let y=0;y<n;y++)
        if (!blocked(room,x,y) && !busy.has(cellKey({x,y}))) choices.push(at(room,x,y));
      return original.map(stop=>{
        const item=list.find(v=>v.id===stop.slot);
        const target=item ? center(item,room) : stop;
        const dist=p=>(target.x-p.x)**2+(target.y-p.y)**2;
        const free=choices.reduce((a,b)=>dist(a)<dist(b)?a:b);
        return {...stop,...free};
      });
    }
    buildEditor() {
      const canvas=this.scene.game.canvas;
      const wrapper=document.createElement("div");
      wrapper.id="cat-layout";
      wrapper.innerHTML=`
        <button type="button" id="cat-layout-open" hidden>
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2 22 8 12 14 2 8z M7 5l10 6M17 5 7 11M2 12l10 6 10-6M2 16l10 6 10-6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>
          </svg>
        </button>
        <dialog id="cat-layout-edit" aria-labelledby="cat-layout-room">
          <header>
            <div id="cat-layout-room"></div>
            <div class="grid-choice">
              <select id="cat-layout-list"></select>
              <button id="cat-layout-next" type="button">›</button>
            </div>
            <small id="cat-layout-future-status" role="status" hidden></small>
            <p id="cat-layout-tip" role="status" hidden></p>
          </header>
          <svg id="cat-layout-map" xmlns="${svgNS}" viewBox="0 0 760 744">
            <image id="cat-layout-hall" width="760" height="744"/>
            <g id="cat-layout-tiles"></g><g id="cat-layout-paths" aria-hidden="true"></g>
            <g id="cat-layout-art"></g><g id="cat-layout-path-labels" aria-hidden="true"></g>
          </svg>
          <footer>
            <span id="cat-layout-status" role="status"></span>
            <div class="grid-history">
              <button type="button" id="cat-layout-undo"><img src="art/operations/layout-undo.png" alt="" /><span></span></button>
              <button type="button" id="cat-layout-redo"><img src="art/operations/layout-undo.png" alt="" /><span></span></button>
            </div>
            <details id="cat-layout-more">
              <summary><span></span></summary>
              <div class="grid-more-tools">
                <button id="cat-layout-code-open" type="button"><img src="art/operations/layout-code.png" alt=""><span></span></button>
                <button id="cat-layout-photo" type="button"><img src="art/operations/layout-camera.png" alt="" width="33" height="29" /></button>
                <button id="cat-layout-path-toggle" type="button" aria-pressed="false" hidden></button>
                <button id="cat-layout-future-toggle" type="button" aria-pressed="false" hidden>
                  <img src="art/operations/future-counter.png" alt=""><span></span>
                </button>
                <button id="cat-layout-suggest" type="button" hidden><img src="art/operations/route-ruler.png" alt=""><span></span></button>
                <button id="cat-layout-compare" type="button" aria-pressed="false"><img src="art/operations/layout-compare.png" alt=""><span></span></button>
                <button type="button" id="cat-layout-tag"><img src="art/operations/stock-tags.png" alt="" /><span></span></button>
                <button type="button" id="cat-layout-stamp-save"><img src="art/operations/room-stamp.png" alt="" /><span></span></button>
                <button type="button" id="cat-layout-stamp-load"></button>
                <button type="button" id="cat-layout-restore-default"><img src="art/operations/default-grid.png" alt="" /><span></span></button>
              </div>
            </details>
            <div class="grid-actions">
              <button type="button" id="cat-layout-cancel"></button>
              <button type="button" id="cat-layout-rotate"></button>
              <button type="button" id="cat-layout-save"></button>
            </div>
          </footer>
          <section id="cat-layout-code-pane" aria-labelledby="cat-layout-code-title" hidden>
            <h3 id="cat-layout-code-title"></h3>
            <textarea id="cat-layout-code-text" rows="7" maxlength="8192" spellcheck="false"></textarea>
            <small id="cat-layout-code-status" role="status"></small>
            <div class="grid-actions">
              <button type="button" id="cat-layout-code-select"></button>
              <button type="button" id="cat-layout-code-import"></button>
              <button type="button" id="cat-layout-code-close"></button>
            </div>
          </section>
        </dialog>`;
      // Phaser also listens for up/down on window outside its canvas. Keep a
      // click on this DOM layer from activating a floor, upgrade or ad below.
      for (const type of ["pointerdown","pointermove","pointerup","pointercancel",
        "touchstart","touchmove","touchend","touchcancel","mousedown","mouseup","click","wheel"])
        wrapper.addEventListener(type,e=>e.stopPropagation(),{passive:true});
      document.body.append(wrapper);
      this.root=wrapper;
      this.button=byId("open"); this.panel=byId("edit"); this.map=byId("map");
      this.list=byId("list");
      this.resize=()=>{
        const b=canvas.getBoundingClientRect();
        for(const el of [wrapper,this.panel]) Object.assign(el.style,{
          left:b.left+"px",top:b.top+"px",width:b.width+"px",height:b.height+"px"
        });
      };
      this.observer=new ResizeObserver(this.resize);
      this.observer.observe(canvas);
      this.observer.observe(canvas.parentNode);
      window.addEventListener("resize",this.resize);
      this.resize();
      const label=tr("Bố trí phòng","Arrange room");
      this.button.setAttribute("aria-label",label);
      this.button.title=label;
      // Refit the zoomed map whenever the editor's map area changes size.
      this.mapObserver=new ResizeObserver(()=>this.fit());
      this.mapObserver.observe(this.map);
      this.button.onclick=()=>this.open();
      byId("cancel").onclick=()=>this.close();
      byId("rotate").onclick=()=>this.rotate();
      byId("path-toggle").onclick=()=>{
        this.showCustomerPaths=!this.showCustomerPaths;
        this.paint();
      };
      byId("future-toggle").onclick=()=>{
        if (this.room!=="inbound" || !this.nextDesk()) return;
        this.showNextDesk=!this.showNextDesk;
        this.paint();
      };
      byId("suggest").onclick=()=>this.applySuggestion();
      byId("code-open").onclick=()=>this.openTransfer();
      byId("code-close").onclick=()=>this.closeTransfer();
      byId("code-select").onclick=()=>{const t=byId("code-text");t.focus();t.select();};
      byId("code-import").onclick=()=>this.importTransfer();
      byId("compare").onclick=()=>{
        if (!this.editing || this.drag || this.photoBusy) return;
        this.comparing=!this.comparing;
        this.paint();
      };
      byId("save").onclick=()=>this.save();
      byId("photo").onclick=()=>this.takeLayoutPhoto();
      byId("undo").onclick=()=>this.stepHistory(false);
      byId("redo").onclick=()=>this.stepHistory(true);
      byId("stamp-save").onclick=()=>this.saveStamp();
      byId("stamp-load").onclick=()=>this.loadStamp();
      byId("restore-default").onclick=()=>this.restoreDefault();
      byId("tag").onclick=()=>this.cycleTag();
      byId("next").onclick=()=>this.choose((this.selected+1)%this.items.length);
      this.more=byId("more");
      this.more.addEventListener("toggle",()=>{this.moreOpen=this.more.open;});
      this.list.onchange=()=>this.choose(this.list.selectedIndex);
      this.panel.oncancel=e=>{e.preventDefault();if(this.transferOpen)this.closeTransfer();else this.close();};
      this.panel.addEventListener("keydown",e=>{
        if (e.target===this.list || this.comparing || this.transferOpen) return;
        if (e.ctrlKey || e.metaKey) {
          const k=e.key.toLowerCase();
          if (k==="z" || k==="y") {
            e.preventDefault(); e.stopPropagation();
            this.stepHistory(k==="y" || e.shiftKey);
          }
          return;
        }
        const delta={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,1],ArrowRight:[0,-1]}[e.key];
        if (delta) {
          e.preventDefault();
          const it=this.items[this.selected];
          this.preview(it.x+delta[0],it.y+delta[1],it.r);
        }
        if (e.key==="r"||e.key==="R") { e.preventDefault();this.rotate(); }
      });
      this.map.onpointerdown=e=>{
        if (!e.isPrimary || e.button!==0 || this.comparing || this.transferOpen) return;
        e.preventDefault();
        const p=this.eventTile(e);
        const index=this.items.findIndex(it=>cells(it).some(c=>!c.role && c.x===p.x && c.y===p.y));
        if (index!==-1 && index!==this.selected) {
          this.choose(index);
        }
        const it=this.items[this.selected];
        this.drag={id:e.pointerId,origin:p,pressed:index!==-1,dx:index!==-1?p.x-it.x:0,dy:index!==-1?p.y-it.y:0,before:this.editSnapshot()};
        this.map.setPointerCapture(e.pointerId);
      };
      this.map.onpointermove=e=>{
        if (this.drag?.id!==e.pointerId) return;
        const p=this.eventTile(e), a=this.drag;
        if (a.origin.x!==p.x || a.origin.y!==p.y) a.moved=true;
        if (a.moved) this.preview(p.x-a.dx,p.y-a.dy,this.items[this.selected].r,false);
      };
      this.map.onpointerup=e=>{
        if (this.drag?.id!==e.pointerId) return;
        const p=this.eventTile(e), a=this.drag;
        this.drag=null;
        if (!a.pressed || a.moved) {
          this.preview(p.x-a.dx,p.y-a.dy,this.items[this.selected].r,false);
          this.pushHistory(a.before);
          this.paintHistory();
        }
      };
      this.map.onpointercancel=e=>{
        if (this.drag?.id!==e.pointerId) return;
        const original=this.drag.before;
        this.drag=null;
        this.restoreDraft(original);
      };
    }
    contextReady() {
      const s=this.scene;
      return this.unlocked(this.hall()) && s.state.tutorial.welcomed && !s.isTutorialRunning() &&
        !s.isGuideBlocking() && s.activeModal==="none" && !s.juice?.isChestRevealOpen;
    }
    // After a room item is bought: show its room and open the editor on it for its first placement.
    // tip: one line of coaching shown in the editor until it closes (first placement, guided tours).
    openFor(room,id,tip) {
      this.wanted={room,id,tip:tip||"",until:performance.now()+4000};
    }
    setTip(text) {
      const el=byId("tip");
      if (!el) return;
      el.textContent=text||"";
      el.hidden=!text;
    }
    // Door service is silent otherwise: remind the player now and then, never while the editor is open.
    announceDoorService(now) {
      if (this.editing || now<this.doorNoticeAt || !this.doorService || this.hall()!=="inbound") return false;
      if (typeof this.scene.spawnFloatingText!=="function") return false;
      this.doorNoticeAt=now+12000;
      const p=this.customerPoint(this.nav.door);
      this.scene.spawnFloatingText(p.x,p.y-44,tr(
        "Chưa có bàn nào tới được · đang nhận tạm tại cửa. Mở Bố trí để sửa.",
        "No desk is reachable · serving at the door. Open Layout to fix."),"#c54c40");
      return true;
    }
    tick() {
      if (!this.editing && this.syncTiers()) this.apply();
      const ready=this.contextReady();
      const want=this.wanted;
      if (want && !this.editing) {
        if (performance.now()>want.until) this.wanted=null;
        else if (ready && this.hall()===want.room) {
          this.wanted=null;
          this.apply();
          if (this.open()) {
            const index=this.items.findIndex(it=>it.id===want.id);
            if (index>=0) { this.choose(index); this.fit(); }
            this.setTip(want.tip);
          }
        }
      }
      if (this.editing && (!ready || this.hall()!==this.room)) this.close();
      this.announceDoorService(performance.now());
      const hidden=this.editing || !ready;
      if (this.button.hidden!==hidden) this.button.hidden=hidden;
    }
    open() {
      if (this.editing || !this.contextReady()) return false;
      this.room=this.hall();
      this.invalid="";
      this.undoSteps=[]; this.redoSteps=[];
      this.items=this.live[this.room].map(it=>({...it}));
      if (!this.items.length) return false;
      this.editing=true;
      this.showNextDesk=false;
      this.comparing=false;
      this.tags=Object.create(null);
      for(const it of (Array.isArray(this.saved[this.room]) ? this.saved[this.room] : [])) {
        if (it && stockTags.slice(1).includes(it.tag) && this.items.some(slot=>slot.id===it.id)) this.tags[it.id]=it.tag;
      }
      this.transferOpen=false;
      byId("code-open").querySelector("span").textContent=tr("Mã bố trí","Layout code");
      this.stamp = this.readStamp();
      byId("stamp-load").textContent=tr("Nạp mẫu vào nháp","Load into draft");
      byId("restore-default").querySelector("span").textContent=tr("Mặc định","Default");
      byId("restore-default").title=tr("Nạp bố trí mặc định vào bản nháp","Load original layout into draft");
      this.button.hidden=true;
      this.scene.isDraggingMap=false;
      this.scene.isPinching=false;
      const plate=this.scene.hallImgs[this.room].texture.key;
      byId("hall").setAttribute("href","assets/blender-redesign/halls/"+plate+".webp");
      byId("room").textContent=tr("Bố trí · ","Layout · ")+tr(...roomNames[this.room]);
      byId("next").setAttribute("aria-label",tr("Vật phẩm kế tiếp","Next item"));
      byId("next").disabled=this.items.length===1;
      this.list.setAttribute("aria-label",tr("Chọn vật phẩm","Select item"));
      this.list.replaceChildren(...this.items.map(it=>{
        const label=localName(it,this.config.slots)+(this.isPlanned(it,this.room) ? tr(" · Dự kiến"," · Planned") : "");
        return new Option(label,it.id);
      }));
      this.more.open=this.moreOpen;
      this.more.querySelector("summary > span").textContent=tr("Thêm công cụ","More tools");
      byId("cancel").textContent=tr("Hủy","Cancel");
      byId("rotate").textContent=tr("↻ Xoay 90°","↻ Turn 90°");
      byId("save").textContent=tr("Đặt","Apply");
      const noun=tr("Tải ảnh bố trí","Download layout photo");
      byId("photo").setAttribute("aria-label",noun);
      byId("photo").title=noun;
      byId("undo").querySelector("span").textContent=tr("Hoàn tác","Undo");
      byId("redo").querySelector("span").textContent=tr("Làm lại","Redo");
      this.resize();
      this.panel.showModal();
      this.choose(0);
      this.fit();
      return true;
    }
    // Zoom the editor map onto this room's floor: up to ZOOM times the whole-plate
    // view, but never so far that a usable cell (plus room for the sprites standing
    // on the back row) falls outside the map area.
    fit() {
      if (!this.editing) return;
      const W=this.map.clientWidth, H=this.map.clientHeight;
      if (!W || !H) return;
      const used=new Set(this.items.flatMap(it=>cells(it).map(cellKey)));
      let x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity;
      const n=sizeOf(this.room), dx=DX*scaleOf(this.room), dy=DY*scaleOf(this.room);
      for (let x=0;x<n;x++) for (let y=0;y<n;y++) {
        if (blocked(this.room,x,y) && !used.has(cellKey({x,y}))) continue;
        const p=at(this.room,x,y);
        x0=Math.min(x0,p.x-dx); x1=Math.max(x1,p.x+dx);
        y0=Math.min(y0,p.y-dy); y1=Math.max(y1,p.y+dy);
      }
      if (x0===Infinity) return;
      y0-=ZOOM_TOP; y1+=ZOOM_PAD; x0-=ZOOM_PAD; x1+=ZOOM_PAD;
      const whole=Math.min(W/760,H/744);
      const scale=Math.max(whole,Math.min(whole*ZOOM,W/(x1-x0),H/(y1-y0)));
      const vw=W/scale, vh=H/scale;
      const place=(mid,size,max)=>size>=max ? (max-size)/2 : Math.min(Math.max(mid-size/2,0),max-size);
      const vx=place((x0+x1)/2,vw,760), vy=place((y0+y1)/2,vh,744);
      this.map.setAttribute("viewBox",[vx,vy,vw,vh].map(v=>+v.toFixed(2)).join(" "));
    }
    close() {
      if (!this.editing) return;
      this.drag=null;
      if (this.transferOpen) this.closeTransfer(false);
      this.photoEpoch++;
      this.photoBusy=false;
      this.editing=false;
      this.setTip("");
      this.panel.close();
      this.button.hidden=!this.contextReady();
      this.scene.suppressTapUntil=this.scene.time.now+100;
    }
    canSuggest() {
      const item=this.items[this.selected];
      return this.room==="inbound" && item?.station && !this.isPlanned(item,this.room);
    }
    applySuggestion() {
      if (!this.editing || this.comparing || this.transferOpen || this.drag || !this.canSuggest()) return false;
      const active=this.items[this.selected];
      const placed=this.items.filter(it=>!this.isPlanned(it,this.room)).map(it=>it.id);
      const proposal=suggestDesk(this.items,active.id,placed);
      const status=byId("status");
      if(!proposal) {
        status.textContent=tr("Không tìm được lối ngắn hơn mà vẫn giữ lối các bàn khác.",
          "No shorter route found without blocking other desks.");
        return false;
      }
      const {candidate,steps}=proposal;
      this.preview(candidate.x,candidate.y,candidate.r);
      status.textContent=tr(`Đã gợi ý lối ${steps} bước trong bản nháp. Chưa áp dụng.`,
        `Suggested a ${steps}-step route in the draft. Not applied.`);
      return true;
    }
    openTransfer() {
      if (!this.editing || this.comparing || this.drag || this.transferOpen) return false;
      this.transferOpen=true;
      const pane=byId("code-pane"), text=byId("code-text");
      byId("code-title").textContent=tr("Mã bố trí phòng","Room layout code");
      text.setAttribute("aria-label",tr("Mã bố trí","Layout code"));
      byId("code-select").textContent=tr("Chọn hết","Select all");
      byId("code-import").textContent=tr("Nạp vào nháp","Load into draft");
      byId("code-close").textContent=tr("Đóng","Close");
      const valid=validRoom(this.room,this.items);
      text.value=valid ? JSON.stringify({v:1,room:this.room,slots:this.items.map(({id,x,y,r})=>({id,x,y,r}))}) : "";
      byId("code-status").classList.remove("error");
      byId("code-status").textContent=tr("Sao chép mã hoặc dán mã cùng phòng. Không tự lưu.",
        "Copy this code or paste one for the same room. Nothing is applied automatically.");
      pane.hidden=false;
      for (const el of this.panel.querySelectorAll(":scope > header,:scope > footer,:scope > svg")) el.inert=true;
      text.focus();
      return true;
    }
    closeTransfer(focus=true) {
      this.transferOpen=false;
      byId("code-pane").hidden=true;
      for (const el of this.panel.querySelectorAll(":scope > header,:scope > footer,:scope > svg")) el.inert=false;
      if(focus) byId("code-open").focus({preventScroll:true});
    }
    importTransfer() {
      if(!this.editing || !this.transferOpen || this.comparing || !this.contextReady()) return false;
      const draft=parseLayoutCode(byId("code-text").value,this.room,this.items);
      if (!draft) {
        byId("code-status").textContent=tr("Mã không hợp lệ hoặc không khớp phòng. Bản nháp chưa đổi.",
          "Invalid code or wrong room. The draft is unchanged.");
        byId("code-status").classList.add("error");
        return false;
      }
      byId("code-status").classList.remove("error");
      const before=this.editSnapshot();
      this.items=draft;
      this.lastGood={...this.items[this.selected]};
      this.pushHistory(before);
      this.closeTransfer();
      this.paint();
      return true;
    }
    defaultDraft() {
      const entries=templatesFor(this.room);
      if (!entries?.length) return null;
      const defaults=new Map(entries.map(args=>[args[0],slot(...args)]));
      const layout=this.items.map(it=>defaults.get(it.id));
      return layout.every(Boolean) ? layout : null;
    }
    isDefault(layout) {
      return layout?.every((d,i)=>{
        const a=this.items[i];
        return a.id===d.id && a.x===d.x && a.y===d.y && a.r===d.r;
      });
    }
    restoreDefault() {
      if (!this.editing || this.drag || this.room!==this.hall() || !this.contextReady()) return false;
      const layout=this.defaultDraft();
      if (!layout || this.isDefault(layout) || !validRoom(this.room,layout)) return false;
      const before=this.editSnapshot();
      this.items=layout;
      this.lastGood={...this.items[this.selected]};
      this.pushHistory(before);
      this.paint();
      if (!byId("save").disabled) byId("status").textContent=tr(
        "Đã nạp bố trí gốc vào bản nháp. Bấm Đặt để áp dụng.",
        "Original layout is loaded into draft. Apply to confirm.");
      return true;
    }
    readStamp() {
      try {
        const raw=JSON.parse(localStorage.getItem(stampKey(this.room)));
        if (!Array.isArray(raw) || raw.length!==this.items.length) return null;
        const packed=this.items.map(it=>{
          const e=raw.find(a=>a?.id===it.id);
          return e && [e.x,e.y,e.r].every(Number.isInteger) ? slot(e.id,e.x,e.y,e.r) : null;
        });
        return packed.every(Boolean) && validRoom(this.room,packed) ? packed : null;
      } catch { return null; }
    }
    saveStamp() {
      if (!this.editing || this.drag || !this.contextReady() || this.room!==this.hall() ||
          this.deskAccessIssues().length || !validRoom(this.room,this.items)) return false;
      const packed=this.items.map(({id,x,y,r})=>({id,x,y,r}));
      try { localStorage.setItem(stampKey(this.room),JSON.stringify(packed)); }
      catch {
        byId("status").textContent=tr("Không lưu được mẫu vào trình duyệt.","Could not save the local stamp.");
        return false;
      }
      this.stamp=this.readStamp();
      this.paint();
      byId("status").textContent=tr("Đã lưu mẫu trên trình duyệt này.","Template saved in this browser.");
      return true;
    }
    loadStamp() {
      if (!this.editing || this.drag || !this.contextReady() || this.room!==this.hall() || !this.stamp) return false;
      const before=this.editSnapshot();
      this.items=this.stamp.map(it=>({...it}));
      this.lastGood={...this.items[this.selected]};
      this.pushHistory(before);
      this.paint();
      if (!byId("save").disabled)
        byId("status").textContent=tr("Mẫu đã vào bản nháp. Bấm Đặt để áp dụng.","Template loaded into draft. Apply to confirm.");
      return true;
    }
    nextDesk() {
      if (this.room!=="inbound") return null;
      return this.items.find(it=>it.id==="counter"+this.count("inbound")) || null;
    }
    futureNav() {
      const next=this.nextDesk();
      return next && customerNav(this.items.filter(it=>it.id===next.id || !this.isPlanned(it,"inbound")));
    }
    paintFuture() {
      const button=byId("future-toggle"), text=byId("future-status"), next=this.nextDesk();
      button.hidden=!next;
      button.setAttribute("aria-pressed",String(!!next && this.showNextDesk));
      button.querySelector("span").textContent=this.showNextDesk ? tr("Ẩn bàn kế tiếp","Hide next desk") :
        tr("Xem bàn kế tiếp","Preview next desk");
      text.hidden=!next || !this.showNextDesk;
      if (text.hidden) return;
      const nav=this.invalid ? null : this.futureNav();
      if (!nav) {
        text.textContent=tr("Sửa ô đang chồng trước khi xem lối bàn mới.","Fix the overlap before previewing the next desk.");
        return;
      }
      const desk=nav.desks.find(d=>d.id===next.id);
      const route=desk && nav.path(nav.door,desk.face);
      if (route) {
        const points=route.map(t=>{const p=at("inbound",t.x,t.y);return p.x+","+p.y;}).join(" ");
        const group=node("g",{class:"cat-future-route","data-desk":next.id});
        group.append(node("polyline",{points,class:"future-track"}));
        byId("paths").append(group);
      }
      const blocked=nav.inaccessible.map(d=>Number(d.id.at(-1))+1).join(", ");
      const nextNumber=Number(next.id.at(-1))+1;
      text.textContent=blocked ?
        tr(`Khi thêm bàn ${nextNumber}: bàn ${blocked} sẽ mất lối.`,`With desk ${nextNumber}: desk ${blocked} loses access.`) :
        tr(`Bàn ${nextNumber} dự kiến có lối. Chưa thuê mèo.`,`Desk ${nextNumber} would have a route. No hire made.`);
      text.dataset.blocked=String(!!blocked);
    }
    draftNav() {
      if (this.room!=="inbound") return null;
      // Validate the entire draft, not just the selected item. Only installed
      // objects and staffed desks participate, exactly as during live play.
      return customerNav(this.items.filter(it=>!this.isPlanned(it,this.room)));
    }
    deskAccessIssues() {
      return this.draftNav()?.inaccessible || [];
    }
    save() {
      if (!this.editing || this.comparing || this.transferOpen || this.room!==this.hall() || !this.contextReady() ||
          !this.isValid(this.items[this.selected]) || !this.readyArt() ||
          this.items.length!==this.live[this.room].length ||
          !validRoom(this.room,this.items)) return false;
      if (this.deskAccessIssues().length) {
        this.paint();
        return false;
      }
      const packed=this.items.map(({id,x,y,r})=>({id,x,y,r,...(this.tags[id]?{tag:this.tags[id]}:{})}));
      try { localStorage.setItem(keyFor(this.room),JSON.stringify(packed)); }
      catch {
        byId("status").textContent=tr("Không lưu được. Kiểm tra dung lượng trình duyệt.","Could not save. Check your browser storage.");
        return false;
      }
      this.saved[this.room]=packed;
      this.apply();
      if (this.scene.roomLife?.stopCache) this.scene.roomLife.stopCache[this.room]=null;
      this.close();
      return true;
    }
    toScreen(x,y) {
      const p=at(this.room,x,y);
      const screen=new DOMPoint(p.x,p.y).matrixTransform(this.map.getScreenCTM());
      return {x:screen.x,y:screen.y};
    }
    eventTile(event) {
      const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(this.map.getScreenCTM().inverse());
      return tileN(sizeOf(this.room),p.x,p.y);
    }
    isValid(item) { return !!item && !placement(this.room,item,this.items); }
    choose(index) {
      if (this.invalid && this.items[this.selected] && this.lastGood)
        this.items[this.selected]=this.lastGood;
      this.selected=index;
      this.list.selectedIndex=index;
      this.lastGood={...this.items[index]};
      this.paint();
    }
    cycleTag() {
      if (!this.editing || this.comparing || this.transferOpen || this.drag) return false;
      const before=this.editSnapshot(), id=this.items[this.selected].id;
      const next=stockTags[(stockTags.indexOf(this.tags[id]||"")+1)%stockTags.length];
      if(next) this.tags[id]=next; else delete this.tags[id];
      this.pushHistory(before);
      this.paint();
      return true;
    }
    editSnapshot() {
      return {items:[...this.items],index:this.selected,lastGood:this.lastGood,tags:{...this.tags}};
    }
    pushHistory(before) {
      if (before.items.every((a,i)=> {
        const b=this.items[i]; return b && a.id===b.id && a.x===b.x && a.y===b.y && a.r===b.r;
      }) && Object.keys({...this.tags,...before.tags}).every(k=>this.tags[k]===before.tags[k])) return;
      this.undoSteps.push(before);
      if (this.undoSteps.length>32) this.undoSteps.shift();
      this.redoSteps=[];
    }
    restoreDraft(entry) {
      this.items=[...entry.items];
      this.tags=Object.assign(Object.create(null),entry.tags);
      this.selected=entry.index;
      this.lastGood=entry.lastGood;
      this.list.selectedIndex=entry.index;
      this.paint();
    }
    stepHistory(redo) {
      if (!this.editing || this.drag) return;
      const from=redo ? this.redoSteps : this.undoSteps, to=redo ? this.undoSteps : this.redoSteps;
      const entry=from.pop();
      if (!entry) return;
      to.push(this.editSnapshot());
      this.restoreDraft(entry);
    }
    paintHistory() {
      byId("undo").disabled=!this.undoSteps.length || !!this.drag;
      byId("redo").disabled=!this.redoSteps.length || !!this.drag;
      const tag=byId("tag"), key=this.tags[this.items[this.selected]?.id];
      tag.disabled=!!this.drag;
      tag.querySelector("span").textContent=tagName(key);
      tag.title=tr("Đổi nhãn cho vật phẩm đang chọn","Cycle tag for the selected item");
    }
    preview(x,y,r,track=true) {
      const before=track ? this.editSnapshot() : null;
      const it=this.items[this.selected];
      const n=sizeOf(this.room);
      this.items[this.selected]=slot(it.id,Math.max(-1,Math.min(n,x)),Math.max(-1,Math.min(n,y)),r);
      if (this.isValid(this.items[this.selected])) this.lastGood={...this.items[this.selected]};
      if (before) this.pushHistory(before);
      this.paint();
    }
    rotate() {
      if (!this.editing) return;
      const it=this.items[this.selected];
      this.preview(it.x,it.y,(it.r+1)%4);
    }
    readyArt() {
      return this.items.every(it=>!!this.request(this.art(it,this.room)));
    }
    async takeLayoutPhoto() {
      if (!this.editing || this.photoBusy || byId("photo").disabled) return;
      const token=++this.photoEpoch, room=this.room;
      this.photoBusy=true;
      byId("photo").disabled=true;
      const status=byId("status");
      status.textContent=tr("Đang dựng ảnh PNG…","Rendering PNG…");
      const load=async src=>{
        const img=new Image();
        img.src=src;
        await img.decode();
        return img;
      };
      try {
        const background=byId("hall").getAttribute("href");
        const k=scaleOf(room);
        const props=this.items.filter(it=>!this.isPlanned(it,room))
          .sort((a,b)=>center(a,room).y-center(b,room).y)
          .map(it=>({point:center(it,room),src:pathFor(this.art(it,room))}));
        const [plate,...images]=await Promise.all([load(background),...props.map(it=>load(it.src))]);
        if (token!==this.photoEpoch) return;
        const photo=document.createElement("canvas");
        photo.width=760; photo.height=744;
        const ctx=photo.getContext("2d");
        ctx.drawImage(plate,0,0,760,744);
        props.forEach(({point},i)=>ctx.drawImage(images[i],point.x-64*k,point.y-96*k,128*k,128*k));
        const blob=await new Promise(resolve=>photo.toBlob(resolve,"image/png"));
        if (!blob) throw new Error("No PNG available");
        if (token!==this.photoEpoch) return;
        const url=URL.createObjectURL(blob);
        const link=document.createElement("a");
        link.download="Cat-Logistics-"+room+".png";
        link.href=url;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
        status.textContent=tr("Ảnh PNG đã sẵn sàng. Bố trí chưa được lưu.","PNG ready. Layout was not saved.");
      } catch {
        if (token===this.photoEpoch) status.textContent=tr("Không tạo được ảnh. Hãy thử lại.","Could not create image. Try again.");
      } finally {
        if (token===this.photoEpoch) {
          this.photoBusy=false;
          byId("photo").disabled=byId("save").disabled;
        }
      }
    }
    paintCustomerPaths(nav) {
      const button=byId("path-toggle"), paths=byId("paths"), labels=byId("path-labels");
      button.hidden=this.room!=="inbound";
      button.setAttribute("aria-pressed",String(this.showCustomerPaths));
      button.textContent=this.showCustomerPaths ? tr("Ẩn lối khách","Hide customer paths") :
        tr("Xem lối khách","Show customer paths");
      button.title=tr("Số ở cuối đường là số bàn; dấu × chỉ bàn không tới được.",
        "Route numbers identify desks; × marks unreachable desks.");
      paths.replaceChildren();
      labels.replaceChildren();
      if (!nav || !this.showCustomerPaths) return;
      for (const desk of nav.desks) {
        const walk=nav.path(nav.door,desk.face);
        if (!walk) continue;
        const points=walk.map(t=>{const p=at("inbound",t.x,t.y);return p.x+","+p.y;}).join(" ");
        const group=node("g",{class:"cat-actual-route","data-desk":desk.id,"data-steps":walk.length-1});
        group.append(node("polyline",{points,class:"route-outline"}));
        group.append(node("polyline",{points,class:"route-track"}));
        paths.append(group);
      }
      const doorPoint=at("inbound",nav.door.x,nav.door.y);
      labels.append(node("image",{class:"cat-route-entrance",href:"art/operations/customer-gate.png",
        x:doorPoint.x-31,y:doorPoint.y-47,width:62,height:52}));
      for (const desk of [...nav.desks,...nav.inaccessible]) {
        const reach=Number.isFinite(desk.dist), p=at("inbound",desk.face.x,desk.face.y);
        const mark=node("g",{class:"route-stop "+(reach?"allowed":"blocked-route"),"data-desk":desk.id});
        const label=node("text",{x:p.x,y:p.y+5,"text-anchor":"middle"});
        label.textContent=reach ? String(Number(desk.id.at(-1))+1) : "×"+(Number(desk.id.at(-1))+1);
        mark.append(node("circle",{cx:p.x,cy:p.y,r:reach?13:17}),label);
        labels.append(mark);
      }
    }
    // Dot on the closed "More tools" summary while any tool inside is switched on.
    paintMore() {
      const on=!!this.more.querySelector('button:not([hidden])[aria-pressed="true"]');
      this.more.querySelector("summary").classList.toggle("has-active",on);
    }
    paintComparison() {
      for (const id of ["tiles","paths","path-labels"]) byId(id).replaceChildren();
      const k=scaleOf(this.room);
      const arts=(this.live[this.room] || []).filter(it=>!this.isPlanned(it,this.room))
        .sort((a,b)=>center(a,this.room).y-center(b,this.room).y).map(it=>{
          const p=center(it,this.room),tex=this.art(it,this.room);
          this.request(tex);
          return node("image",{href:pathFor(tex),x:p.x-64*k,y:p.y-96*k,width:128*k,height:128*k,"data-live-item":it.id});
        });
      byId("art").replaceChildren(...arts);
      for (const id of ["save","photo","undo","redo","rotate","stamp-save","stamp-load","restore-default","code-open",
        "next","list","path-toggle","future-toggle","tag"]) byId(id).disabled=true;
      byId("future-status").hidden=true;
      byId("suggest").disabled=true;
      byId("status").classList.remove("error");
      byId("status").textContent=tr("Đang xem bố trí đang dùng. Bản nháp được giữ nguyên.",
        "Viewing the applied layout. The draft is unchanged.");
      this.paintMore();
    }
    paint() {
      const compare=byId("compare");
      compare.setAttribute("aria-pressed",String(!!this.comparing));
      compare.querySelector("span").textContent=this.comparing ? tr("Quay về bản nháp","Return to draft") :
        tr("Xem bố trí đang dùng","View applied layout");
      const suggestion=byId("suggest");
      suggestion.hidden=!this.canSuggest();
      suggestion.querySelector("span").textContent=tr("Lối ngắn hơn","Shorter route");
      if (this.comparing) return this.paintComparison();
      suggestion.disabled=!!this.drag;
      for (const id of ["rotate","list","path-toggle","future-toggle","code-open"]) byId(id).disabled=false;
      byId("next").disabled=this.items.length===1;
      const active=this.items[this.selected], grid=byId("tiles"), sprites=byId("art");
      const busy=new Map(), keyOf=(x,y)=>x+":"+y;
      this.invalid=placement(this.room,active,this.items);
      // A disconnected draft stays editable so multiple moves can repair it.
      const nav=this.invalid ? null : this.draftNav();
      const accessIssues=nav?.inaccessible || [];
      this.paintCustomerPaths(nav);
      this.paintFuture();
      const cutFaces=new Set(accessIssues.map(d=>keyOf(d.face.x,d.face.y)));
      for (const item of this.items) for (const c of cells(item)) {
        const key=keyOf(c.x,c.y);
        if (item===active || !busy.has(key)) busy.set(key,{it:item,...c});
      }
      const tiles=document.createDocumentFragment(), art=document.createDocumentFragment();
      const n=sizeOf(this.room), k=scaleOf(this.room);
      for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
        const cell=busy.get(keyOf(x,y));
        if (blocked(this.room,x,y) && !cell) continue;
        const state=cutFaces.has(keyOf(x,y)) ? "bad"
          : cell?.it===active ? (this.invalid?"bad":cell.role?"access":"target")
          : cell ? (cell.role?"lane":"occupied") : "free";
        tiles.append(node("polygon",{points:diamond(this.room,x,y),class:"cell "+state}));
      }
      if (this.invalid) for (const c of cells(active)) {
        if (c.x<0 || c.x>=n || c.y<0 || c.y>=n)
          tiles.append(node("polygon",{points:diamond(this.room,c.x,c.y),class:"cell bad"}));
      }
      for (const it of [...this.items].sort((a,b)=>center(a,this.room).y-center(b,this.room).y)) {
        const p=center(it,this.room),tex=this.art(it,this.room);
        this.request(tex);
        const opacity=it===active ? 1 : this.isPlanned(it,this.room) ? .58 : .92;
        const image=node("image",{href:pathFor(tex),x:p.x-64*k,y:p.y-96*k,width:128*k,height:128*k,opacity});
        if (it===active) image.setAttribute("class","active-piece");
        art.append(image);
        const tag=this.tags[it.id];
        if (tag) {
          const label=node("g",{"class":"stock-tag stock-tag-"+tag,"data-stock-tag":it.id});
          const tx=p.x+30*k,ty=p.y+7;
          label.append(node("rect",{x:tx-25,y:ty-11,width:50,height:19,rx:7}));
          const caption=node("text",{x:tx,y:ty+2,"text-anchor":"middle"});
          caption.textContent=({priority:tr("Ưu tiên","Priority"),spare:tr("Dự phòng","Spare"),move:tr("Cần dời","Move")})[tag];
          label.append(caption);art.append(label);
        }
      }
      const [a,b]=front[active.r], x=active.x+(active.w-1)/2, y=active.y+(active.h-1)/2;
      const p=at(this.room,x+a*.9,y+b*.9);
      art.append(node("path",{d:"M-13 -7 1 0 -13 7 12 0Z",fill:this.invalid?"#bd3530":"#006955",
        stroke:"#fffde9","stroke-width":2.8,"stroke-linejoin":"round",
        transform:"translate("+p.x+" "+p.y+") rotate("+[149,31,-31,-149][active.r]+") scale("+Math.max(.7,k)+")"}));
      grid.replaceChildren(tiles);sprites.replaceChildren(art);
      const missing=this.items.some(it=>this.failed?.has(this.art(it,this.room)));
      const loading=!this.readyArt();
      byId("save").disabled=!!this.invalid || accessIssues.length>0 || loading;
      byId("photo").disabled=this.photoBusy || byId("save").disabled;
      this.paintHistory();
      byId("stamp-save").disabled=!!this.drag || byId("save").disabled;
      byId("stamp-save").querySelector("span").textContent=this.stamp ?
        tr("Thay mẫu cũ","Replace template") : tr("Lưu mẫu phòng","Save room template");
      byId("stamp-load").disabled=!!this.drag || !this.stamp;
      byId("restore-default").disabled=!!this.drag || this.isDefault(this.defaultDraft())===true;
      byId("status").classList.toggle("error",!!this.invalid || accessIssues.length>0 || missing);
      this.paintMore();
      const notices={
        wall:tr("Vướng tường hoặc lối đi. Chọn ô khác.","Wall or pathway blocked. Pick another tile."),
        taken:tr("Ô này đã có đồ. Chọn ô trống.","Already occupied. Choose a free tile."),
        capacity:tr("Cần chừa chỗ cho các bàn sau.","Leave space for future desks."),
        access:tr("Cần chừa chỗ cho mèo và khách.","Leave space for staff and customers.")
      };
      const deskNos=accessIssues.map(d=>Number(d.id.at(-1))+1).join(", ");
      byId("status").textContent=notices[this.invalid] ||
        (accessIssues.length?tr(`Bàn ${deskNos}: khách không tới được. Hãy chừa lối đi.`,
          `No customer path to desk ${deskNos}. Leave an open route.`):
        missing?tr("Thiếu hình vật phẩm. Hãy tải lại trò chơi.","Missing artwork. Reload the game."):
        loading?tr("Đang tải vật phẩm…","Loading item…"):
        active.w+" × "+active.h+"  ·  "+active.r*90+"°  ·  "+tr("Chạm ô trống hoặc kéo thả","Tap an empty tile or drag"));
    }
    destroy() {
      this.destroyed=true;
      this.scene.game.events.off("prerender",this.onPreRender);
      this.scene.game.events.off("postrender",this.onPostRender);
      this.close();
      this.observer.disconnect();
      window.removeEventListener("resize",this.resize);
      this.root.remove();
    }
  }
  global.CatRoomGrid={...model,RoomGrid};
})(typeof window==="undefined" ? globalThis : window);
