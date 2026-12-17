// Run with: node tools/test-room-grid.cjs (no server or account required).
"use strict";
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const grid = require("../public/js/room-grid.js");
const { layout, slot, cells, project, tile, templates, blocked, placement, validRoom } = grid;
const coords = list => list.map(({ id, x, y, r }) => ({ id, x, y, r }));
const art = new Set();
let tested=0, accepted=0, hires=0;

function verify(layout, room) {
  assert(validRoom(room,layout));
  const occupied = new Set();
  for (const item of layout) {
    const area = cells(item);
    assert.equal(area.length, item.w*item.h + (item.station ? 2 : 0));
    for (const { x, y } of area) {
      const key = x + ":" + y;
      assert(!occupied.has(key),room + " duplicated tile " + key);
      assert(!blocked(room,x,y),room + " blocked tile " + key);
      occupied.add(key);
    }
  }
}
function keepsExisting(original,later) {
  for (const obj of original) assert.deepEqual(obj,later.find(v=>v.id===obj.id));
}
assert.equal(Object.keys(templates).length,10);
// Each tier draws n cells over the same floor diamond: 9, 12 and 15.
for (const n of grid.SIZES) for (let x=0;x<n;x++) for (let y=0;y<n;y++) {
  const point = grid.projectN(n,x,y);
  assert.deepEqual(grid.tileN(n,point.x,point.y),{x,y});
}
for (let x=0;x<9;x++) for (let y=0;y<9;y++) assert.deepEqual(project(x,y),grid.projectN(9,x,y));
for (const room of Object.keys(templates)) for (const t of [2,3]) {
  const rows=grid.GRID[room][t], n=grid.SIZES[t-1];
  assert.equal(rows.length,n,room+" tier "+t);
  for (const row of rows) assert.match(row,new RegExp("^[#.]{"+n+"}$"));
}
// Every room tier offers its own item list (items with unlockAt join at tier 2 or 3), and the
// shop counters / warehouse benches stop at the tier's cap: 2, 3, then 5.
for (const tier of [1,2,3]) for (const room of Object.keys(templates)) {
  for (const r of Object.keys(templates)) { grid.setTier(r,tier); grid.setStock(r,0,null); }
  const n=grid.sizeOf(room), cap=grid.stationCap(room);
  assert.equal(n,[9,12,15][tier-1]);
  const defs = grid.available(room);
  const props = defs.filter(([id])=>!/^(counter|bench)\d$/.test(id)).length;
  const hasStaff = room === "inbound" || room === "sorting";
  if (hasStaff) assert.equal(defs.length-props,[2,3,5][tier-1],room+" stations at tier "+tier);
  const staffs = hasStaff ? (tier===1 ? [1,2] : [1,cap]) : [1];
  for (const staff of staffs) {
    const original = layout(room,staff);
    verify(original,room);
    assert.equal(original.length, hasStaff ? props+Math.min(staff+1,cap) : defs.length);
    for (const broken of [null, {}, [null, {}, "bad"], [{id: "__proto__"}],
      [{id: original[0].id, x:-1, y:0, r:-1}], [original[0],original[0]], original.map(o=>({...o,x:5,y:5}))]) {
      const restored=layout(room,staff,broken);
      assert.equal(restored.length,original.length);
      verify(restored,room);
    }
    const foreign = room==="airport" ? "counter0" : "airport_cart";
    assert.equal(placement(room,slot(foreign,4,4),original),"room");
    for (const it of original) {
      for (let r=0;r<4;r++) {
        const rotated = slot(it.id,it.x,it.y,r);
        if (it.w*it.h===2) {
          assert.equal(rotated.w,r%2 ? 1 : 2);
          assert.equal(rotated.h,r%2 ? 2 : 1);
        }
        if (it.kind==="airport_cart") art.add(it.id+"-"+r);
        else for (let t=1;t<=3;t++)
          art.add((it.station ? "st-" : "item-")+it.kind+"-"+t+"-"+r);
        let alternatives = 0;
        for (let x=-1;x<=n;x++) for (let y=-1;y<=n;y++) {
          tested++;
          const move = slot(it.id,x,y,r);
          if (placement(room,move,original)) continue;
          alternatives++;
          accepted++;
          const revised = original.map(v=>v===it ? move : v);
          if (tier>1 && (x+y)%3) continue;
          verify(revised,room);
          const stored=coords(revised);
          assert.deepEqual(layout(room,staff,stored),revised);
          if (hasStaff && staff<cap-1 && (tier===1 || (x+y)%2===0)) {
            hires++;
            let prev = revised;
            for (let k=staff+1;k<=cap;k++) {
              const next=layout(room,k,coords(prev));
              keepsExisting(prev,next);
              verify(next,room);
              prev=next;
            }
          }
        }
        assert(alternatives>0,room+" "+it.id+" cannot turn to "+r);
      }
    }
  }
}
// A locally free placement can still block the last hire; it must not save. (Five staff on the
// 9-cell floor, as an old save that hired them all before the tier caps.)
for (const r of Object.keys(templates)) { grid.setTier(r,1); grid.setStock(r,0,null); }
grid.setStock("inbound",5,null);
const constrained = [
  ["counter0",5,5,3], ["in_gate",2,2,3], ["in_rack",2,4,0],
  ["in_scale",7,7,2], ["counter1",6,2,3]
].map(args=>slot(...args));
const impossible = slot("counter0",4,6,0);
verify(constrained,"inbound");
assert.equal(grid.reason("inbound",impossible,constrained),"");
assert.equal(placement("inbound",impossible,constrained),"capacity");
assert(!validRoom("inbound",[impossible,...constrained.slice(1)]));
const packed=layout("inbound",5,coords(constrained));
keepsExisting(constrained,packed);
verify(packed,"inbound");
grid.setStock("inbound",0,null);
assert.equal(art.size,292+Object.keys(grid.unlockAt).length*12);
for (const name of art) {
  const bytes=readFileSync(path.join(__dirname,"..","public","art","blender-props",name+".webp"));
  assert.equal(bytes.toString("ascii",8,12),"WEBP",name);
}
console.log("PASS:",Object.keys(templates).length,"rooms;",art.size,"assets;",tested,
  "candidates;",accepted,"legal layouts;",hires,"retained through all future hires.");

const transferItems=grid.layout('inbound',1);
const payload={v:1,room:'inbound',slots:transferItems.map(({id,x,y,r})=>({id,x,y,r}))};
const read=(data)=>grid.parseLayoutCode(typeof data==='string'?data:JSON.stringify(data),'inbound',transferItems);
assert.deepEqual(read(payload),transferItems);
assert.equal(read({...payload,room:'sorting'}),null);
assert.equal(read({...payload,v:2}),null);
assert.equal(read({...payload,slots:payload.slots.map(s=>({...s,x:0,y:0}))}),null);
assert.equal(read({...payload,slots:payload.slots.map(s=>({...s,id:payload.slots[0].id}))}),null);
assert.equal(read(' '.repeat(8192)+JSON.stringify(payload)),null);
console.log('PASS: layout code validation, round-trip, room, version, overlap and oversized text');

// Room tiers grow the floor: every tier adds real cells, a layout drawn on a bigger floor is re-fitted
// when the room is shown smaller again, and unbought items take no floor at all.
const count=room=>{const n=grid.sizeOf(room);let c=0;for(let x=0;x<n;x++)for(let y=0;y<n;y++)if(!blocked(room,x,y))c++;return c;};
const floors={};
for (const room of Object.keys(templates)) {
  const free=[1,2,3].map(t=>{grid.setTier(room,t);return count(room);});
  floors[room]=free;
  assert(free[1]>=free[0]*1.4 && free[2]>=free[1]*1.3,room+" floor "+free.join("/"));
  const hasStaff = room === "inbound" || room === "sorting";
  grid.setTier(room,3);
  const big=coords(layout(room,hasStaff ? 5 : 1));
  for (const t of [2,1]) {
    grid.setTier(room,t);
    const staff=hasStaff ? grid.stationCap(room) : 1;
    const refit=layout(room,staff,big.filter(it=>grid.available(room).some(a=>a[0]===it.id)));
    assert.equal(refit.length,layout(room,staff).length);
    assert(refit.every(it=>(grid.unlockAt[it.id]||1)<=t),room+" kept a later item at tier "+t);
    verify(refit,room);
  }
  // Bought items only: an unbought item is neither offered nor drawn.
  grid.setTier(room,2);
  grid.setStock(room,0,[]);
  const bare=layout(room,1);
  assert(bare.every(it=>it.station || it.kind==="airport_cart"),room+" shows an unbought item");
  const someItem=templates[room].map(a=>a[0]).find(id=>!/^(counter|bench)\d$/.test(id) && id!=="airport_cart");
  if (someItem) {
    assert.equal(grid.reason(room,slot(someItem,4,4),bare),"room");
    grid.setStock(room,0,[someItem]);
    const bought=layout(room,1,coords(bare));
    assert(bought.some(it=>it.id===someItem),room+" bought item missing");
    verify(bought,room);
  }
  grid.setStock(room,0,null);
  grid.setTier(room,1);
}
// Staff hired before the caps keep their desks: the cap never drops below the staff count.
grid.setTier("sorting",1); grid.setStock("sorting",4,null);
assert.equal(grid.stationCap("sorting"),4);
verify(layout("sorting",4),"sorting");
grid.setStock("sorting",0,null);
console.log("PASS: floors grow 9/12/15 cells, free cells",JSON.stringify(floors),"; caps 2/3/5; layouts re-fit; unbought items take no floor");

// Items open with the room tier: absent below it, offered (planned) from it, refused if early.
let opened=0;
for (const [id,need] of Object.entries(grid.unlockAt)) {
  const room=Object.keys(templates).find(r=>templates[r].some(a=>a[0]===id));
  assert(room && (need===2 || need===3),id);
  for (const tier of [1,2,3]) {
    grid.setTier(room,tier);
    const list=layout(room,1);
    assert.equal(list.some(it=>it.id===id),tier>=need,id+" at tier "+tier);
    if (tier<need) assert.equal(grid.reason(room,slot(id,4,4),list),"room");
    else opened++;
  }
  grid.setTier(room,1);
}
assert.equal(opened,Object.values(grid.unlockAt).reduce((n,t)=>n+4-t,0));
console.log("PASS:",Object.keys(grid.unlockAt).length,"tier items stay out of lower tiers and fit their default cells at their tier");

// Editor frame (read from the source: the DOM class only exists in the browser). The 10 secondary
// buttons live in one closed <details id="cat-layout-more"> inside the footer, above Cancel / Turn / Apply;
// the 7 main controls stay outside it.
const editorSource = readFileSync(path.join(__dirname,"..","public","js","room-grid.js"),"utf8");
const frame = /wrapper\.innerHTML=`([\s\S]*?)`;/.exec(editorSource)?.[1];
assert(frame,"editor markup not found");
assert.equal((frame.match(/<dialog /g)||[]).length,1);
assert.equal((frame.match(/<details /g)||[]).length,1);
const detailsStart = frame.indexOf('<details id="cat-layout-more"'), detailsEnd = frame.indexOf("</details>");
assert(detailsStart>0 && detailsEnd>detailsStart);
assert(!/<details[^>]*\bopen\b/.test(frame),"tools block must start closed");
assert(/<summary>\s*<span><\/span>\s*<\/summary>/.test(frame.slice(detailsStart,detailsEnd)));
const idsIn = html => [...html.matchAll(/<button\b[^>]*\bid="cat-layout-([\w-]+)"/g)].map(m=>m[1]);
const more = idsIn(frame.slice(detailsStart,detailsEnd));
const outside = idsIn(frame.slice(0,detailsStart)+frame.slice(detailsEnd)).concat(
  /<select\b[^>]*\bid="cat-layout-list"/.test(frame) ? ["list"] : []);
const secondary = ["code-open","photo","path-toggle","future-toggle","suggest","compare","tag","stamp-save","stamp-load","restore-default"];
const primary = ["list","next","undo","redo","cancel","rotate","save"];
assert.deepEqual([...more].sort(),[...secondary].sort());
for (const id of primary) assert(outside.includes(id),id+" must stay outside the tools block");
for (const id of secondary) assert(!outside.includes(id),id+" leaked outside the tools block");
for (const id of ["code-select","code-import","code-close","open"]) assert(outside.includes(id),id);
// Hidden / pressed state of each moved button is unchanged, and the block sits in the footer above the action row.
for (const id of ["path-toggle","future-toggle","suggest"])
  assert(new RegExp('<button[^>]*id="cat-layout-'+id+'"[^>]*\\bhidden').test(frame),id+" must stay hidden by default");
for (const id of ["path-toggle","future-toggle","compare"])
  assert(new RegExp('<button[^>]*id="cat-layout-'+id+'"[^>]*aria-pressed="false"').test(frame),id);
const footer = frame.slice(frame.indexOf("<footer>"),frame.indexOf("</footer>"));
assert(footer.includes('id="cat-layout-more"'));
assert(footer.indexOf('id="cat-layout-more"')<footer.indexOf('id="cat-layout-cancel"'));
assert(footer.indexOf('id="cat-layout-undo"')<footer.indexOf('id="cat-layout-more"'));
assert(frame.indexOf('id="cat-layout-future-status"')<frame.indexOf("</header>") && frame.indexOf('id="cat-layout-tip"')<frame.indexOf("</header>"));
console.log("PASS: editor frame keeps the 7 main controls outside and the 10 secondary tools inside one closed #cat-layout-more");
