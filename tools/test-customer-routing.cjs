"use strict";
const assert = require("node:assert/strict");
const g = require("../public/js/room-grid.js");
const active = (list,staff) => list.filter(it=>!it.station || +it.id.at(-1)<staff);
const blockedDesk={id:"counter0",x:2,y:3,r:2};
function route(nav,from,to) {
  const path=nav.path(from,to);
  assert.deepEqual(path[0],from);
  assert.deepEqual(path.at(-1),to);
  for (let i=0;i<path.length;i++) {
    const {x,y}=path[i]; assert(nav.open(x,y),JSON.stringify(path[i]));
    if(i) assert.equal(Math.abs(path[i-1].x-x)+Math.abs(path[i-1].y-y),1);
  }
  return path;
}
// Default desks on every floor (9, 12 and 15 cells; the door slides along its wall), up to the
// tier's desk cap.
for (const tier of [1,2,3]) for(let count=1;count<=[2,3,5][tier-1];count++) {
  g.setTier("inbound",tier);
  const list=active(g.layout("inbound",count),count), nav=g.customerNav(list);
  assert.deepEqual(nav.door,[{x:1,y:7},{x:1,y:9},{x:1,y:12}][tier-1]);
  assert(g.validRoom("inbound",list));
  assert.equal(nav.desks.length,count);
  for (const d of nav.desks) {
    const desk=list.find(i=>i.id===d.id);
    assert.deepEqual(d.face,g.cells(desk).filter(i=>i.role==="service").map(({x,y})=>({x,y}))[0]);
    route(nav,nav.door,d.face);
    route(nav,d.face,nav.door);
    assert(!nav.open(desk.x,desk.y));
  }
}
// The hand-made cases below are drawn on the 9-cell (tier-1) shop floor.
g.setTier("inbound",1);
const sealed=g.customerNav(active(g.layout("inbound",1,[blockedDesk]),1));
assert(sealed.open(2,2));                 // Empty floor space can still be cut off.
assert.equal(sealed.path(sealed.door,{x:2,y:2}),null);
assert.equal(sealed.desks.length,0);
const mixedList=active(g.layout("inbound",2,[blockedDesk]),2), mixed=g.customerNav(mixedList);
assert.deepEqual(mixed.desks.map(d=>d.id),["counter1"]);
route(mixed,mixed.door,mixed.desks[0].face);
assert.notDeepEqual(mixed.destination(1),mixed.desks[0].face);
const faces=new Map();
const all=g.layout("inbound",1);
for(let r=0;r<4;r++) {
  for(let y=2;y<9;y++) for(let x=1;x<9;x++) {
    const candidate=g.slot("counter0",x,y,r);
    if(g.reason("inbound",candidate,all)) continue;
    const nav=g.customerNav(active(all.map(i=>i.id==="counter0"?candidate:i),1));
    if(!nav.desks.length) continue;
    route(nav,nav.door,nav.desks[0].face);
    faces.set(r,nav.desks[0].face);
  }
}
assert.equal(faces.size,4);
const draft=g.layout("inbound",2);
const scale=g.slot("in_scale",5,4,0);
assert.equal(g.placement("inbound",scale,draft),"");
const obstructed=g.customerNav(active(draft.map(it=>it.id===scale.id?scale:it),2));
assert.deepEqual(obstructed.inaccessible.map(d=>d.id),["counter1"]);
assert.deepEqual(obstructed.desks.map(d=>d.id),["counter0"]);
assert.deepEqual(g.customerNav(active(draft,2)).inaccessible,[]);
assert.deepEqual(mixed.inaccessible.map(d=>d.id),["counter0"]);
console.log("PASS: default desks on 9/12/15-cell floors up to the 2/3/5 cap, 4 orientations, exit path, sealed desk, fallback desk, separate waiting cell, per-desk access and installed furniture.");
