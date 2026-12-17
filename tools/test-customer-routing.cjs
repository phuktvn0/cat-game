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
// No reachable desk: the shop keeps serving at the waiting cell by the door instead of locking up.
// RoomGrid is browser-only (the module returns its model under node), so load the source in a
// sandbox with just enough of a window to build the class, then drive it with a fake scene.
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const sandbox = {
  document: { documentElement: { lang: "vi" } }, location: { search: "" },
  localStorage: { getItem: () => null }, URLSearchParams, performance, console
};
sandbox.window = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","public","js","room-grid.js"),"utf8"),sandbox);
const { RoomGrid } = sandbox.CatRoomGrid;
assert.equal(typeof RoomGrid,"function");
function makeGrid(queue) {
  const floating=[], scene={
    state:{customerQueue:queue}, currentHall:0, customerRigs:[], hallImgs:{inbound:{y:100}},
    tutorial:false, isTutorialRunning(){return this.tutorial;},
    spawnFloatingText:(...args)=>floating.push(args)
  };
  const grid=Object.create(RoomGrid.prototype);
  Object.assign(grid,{scene,config:{halls:["inbound"]},editing:false,doorNoticeAt:0});
  return {grid,scene,floating};
}
function standAt(grid,scene,id,cell) {
  const p=grid.customerPoint(cell);
  scene.customerRigs=[{id,container:{x:p.x,y:p.y}}];
}
g.setTier("inbound",1);
const sealedNav=g.customerNav(active(g.layout("inbound",1,[blockedDesk]),1));
assert.equal(sealedNav.desks.length,0);
{
  const {grid,scene,floating}=makeGrid([{id:"a"},{id:"b"},{id:"c"}]);
  grid.nav=sealedNav;
  assert.equal(grid.hasReachableDesk(),false);
  assert.equal(grid.doorService,true);
  const plans=grid.planCustomerQueue(scene.state.customerQueue);
  ["a","b","c"].forEach((id,i)=>{
    assert.equal(plans.get(id).desk,null);
    assert.deepEqual({...plans.get(id).cell},{...sealedNav.destination(i)});
  });
  assert.notDeepEqual(sealedNav.destination(0),sealedNav.destination(1));
  // Head customer still walking: not blocked, just arriving; once on the waiting cell: served.
  assert.equal(grid.receiveStatus(),"arriving");
  scene.customerRigs=[{id:"a",container:{x:-500,y:-500}}];
  assert.equal(grid.receiveStatus(),"arriving");
  scene.customerRigs=[{id:"a",leaving:true,container:grid.customerPoint(sealedNav.destination(0))}];
  assert.equal(grid.receiveStatus(),"arriving");
  standAt(grid,scene,"a",sealedNav.destination(0));
  assert.equal(grid.receiveStatus(),"");
  // Not in the tutorial; nobody waiting means nothing to serve.
  scene.tutorial=true;
  assert.equal(grid.doorService,false);
  assert.equal(grid.receiveStatus(),"");
  scene.tutorial=false;
  scene.state.customerQueue=[];
  assert.equal(grid.doorService,false);
  assert.equal(grid.receiveStatus(),"");
  scene.state.customerQueue=[{id:"a"}];
  // Reminder over the door: about every 12 s, never while editing, only in the shop, in the player's language.
  assert.equal(grid.announceDoorService(1000),true);
  assert.equal(floating.length,1);
  const door=grid.customerPoint(sealedNav.door);
  assert.deepEqual([...floating[0]],[door.x,door.y-44,
    "Chưa có bàn nào tới được · đang nhận tạm tại cửa. Mở Bố trí để sửa.","#c54c40"]);
  assert.equal(grid.announceDoorService(12999),false);
  assert.equal(grid.announceDoorService(13000),true);
  assert.equal(floating.length,2);
  grid.editing=true;
  assert.equal(grid.announceDoorService(99000),false);
  grid.editing=false;
  scene.currentHall=0; grid.config.halls=["sorting"];
  assert.equal(grid.announceDoorService(99000),false);
  grid.config.halls=["inbound"];
  const spawn=scene.spawnFloatingText; scene.spawnFloatingText=undefined;
  assert.equal(grid.announceDoorService(99000),false);
  scene.spawnFloatingText=spawn;
  sandbox.document.documentElement.lang="en";
  assert.equal(grid.announceDoorService(99000),true);
  assert.equal(floating.at(-1)[2],"No desk is reachable · serving at the door. Open Layout to fix.");
  sandbox.document.documentElement.lang="vi";
  // The same grid with a reachable desk goes back to the old behaviour: no door service, no reminder.
  const reachable=g.customerNav(active(g.layout("inbound",1),1));
  assert(reachable.desks.length>0);
  grid.nav=reachable;
  assert.equal(grid.doorService,false);
  assert.equal(grid.announceDoorService(200000),false);
  const own=grid.planCustomerQueue([{id:"a"},{id:"b"}]);
  assert.equal(own.get("a").desk.id,"counter0");
  assert.deepEqual({...own.get("a").cell},{...reachable.desks[0].face});
  assert.equal(own.get("b").desk,null);
  assert.deepEqual({...own.get("b").cell},{...reachable.destination(1)});
  scene.state.customerQueue=[{id:"a"},{id:"b"}];
  scene.customerRigs=[];
  assert.equal(grid.receiveStatus(),"arriving");
  standAt(grid,scene,"a",reachable.desks[0].face);
  assert.equal(grid.receiveStatus(),"");
  scene.customerRigs=[{id:"a",container:grid.customerPoint(reachable.destination(1))}];
  assert.equal(grid.receiveStatus(),"arriving");
  // Layout not built yet: behave like an empty shop instead of throwing.
  grid.nav=null;
  assert.equal(grid.doorService,false);
  assert.equal(grid.receiveStatus(),"");
  assert.equal(grid.planCustomerQueue([{id:"a"}]).size,0);
}
{
  // The default shop (a desk everyone can reach) keeps serving at the desk and never reports "blocked".
  const {grid,scene}=makeGrid([{id:"a"}]);
  grid.nav=g.customerNav(active(g.layout("inbound",2),2));
  for (const x of [-500,0,500]) {
    scene.customerRigs=[{id:"a",container:{x,y:x}}];
    assert.notEqual(grid.receiveStatus(),"blocked");
  }
  assert.equal(grid.doorService,false);
}
console.log("PASS: no reachable desk serves at the door ('arriving' then ''), reminder every 12 s, reachable desk unchanged.");
console.log("PASS: default desks on 9/12/15-cell floors up to the 2/3/5 cap, 4 orientations, exit path, sealed desk, fallback desk, separate waiting cell, per-desk access and installed furniture.");
