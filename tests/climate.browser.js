window.addEventListener('error',e=>fetch('/result',{method:'POST',body:'ERROR '+e.message}));
window.addEventListener('load',async()=>{try{
const {D,Game,GFX,UI,Climate:C,AI}=RW;let checks=0;const check=(v,msg)=>{if(!v)throw Error(msg);checks++};
const g=RW.G=Game.blankState({seed:91,size:D.worldSizes[0].id,biome:'temperate'});g.tick=20*D.DAY+12*D.HOUR;g.daylight=1;
const m=g.map=new RW.GameMap(40,40);m.terrain.fill(4);m.cost.fill(1);g.home={x:10,y:10};g.tradeSpot={x:10,y:10};g.outTemp=0;
GFX.initTerrain('temperate');GFX.initSeason(1);RW.Auto.clear=false;RW.Auto.roof=false;
const room=(x0,y0,x1,y1)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){m.floor[y*40+x]=2;if((x===x0||x===x1||y===y0||y===y1)&&!m.bld[y*40+x])m.addBuilding('wall_stone',x,y,0)}};
room(5,5,13,13);room(18,5,24,13);m.rebuildRooms(0);check(m.rooms.length===2,'rooms enclosed');
const p=RW.Pawn.generate({faction:'colony',age:30});p.x=4.5;p.y=9.5;g.pawns=[p];
check(!m.canPlace('heater',5,9,0),'heater can replace wall');const wall=m.bld[9*40+5];const plan=m.addBlueprint('heater',5,9,0);check(plan.fake&&wall.decon,'wall removal queued');
check(!!m.canPlace('cooler',5,9,0),'duplicate replacement rejected');
// Finish the existing colonist deconstruction job, then let the normal pending-plan tick run.
wall.dprog=1e8;AI.RUN.decon(p,{type:'decon',b:wall,stage:1,t:10000});check(wall.dead,'colonist removes wall');
g.tick=Math.ceil(g.tick/20)*20;RW.Life.tick(g);let bp=m.bp[9*40+5];check(bp?.def==='heater','replacement blueprint appears');
bp.have={...bp.need};bp.work=bp.total;AI.RUN.build(p,{type:'build',bp,stage:4});const heater=m.bld[9*40+5];check(heater?.key==='heater','colonist installs heater');
m.rebuildRooms(0);check(m.rooms.length===2,'heater seals room');check(m.cost[9*40+5]===0&&m.isBlockLos(9*40+5),'heater blocks passage and line of sight');
const heatRoom=C.room(m,heater).room,other=m.rooms.find(r=>r!==heatRoom);check(heatRoom.size===49,'whole correct room chosen');
g.sel={b:heater};check(C.target(heater)===22,'default setpoint');UI.actions.climateTemp({dataset:{delta:'1'}});check(C.target(heater)===23,'plus');UI.actions.climateTemp({dataset:{delta:'-1'}});check(C.target(heater)===22,'minus');
heatRoom.temp=21;const low=C.demand(m,heater,0);heater.targetTemp=26;const high=C.demand(m,heater,0);check(high>low,'higher heat setpoint uses more power');heater.targetTemp=22;
for(let x=2;x<=4;x++)m.addBuilding('conduit',x,9,0);for(const [x,y] of [[1,8],[2,10],[3,7]])m.addBuilding('wood_gen',x,y,0,{fuel:10});
heatRoom.temp=0;other.temp=0;
for(let k=0;k<250;k++){m.updatePower(20,1);m.updateTemps(20,0)}
check(Math.abs(heatRoom.temp-22)<.2,'heater reaches 22 C');check(other.temp===0,'other room unaffected');check(m.tempAt(6*40+6,0)===m.tempAt(12*40+12,0),'temperature throughout room');
check(heater.climateWatts>5&&heater.climateWatts<600,'maintenance demand');
const previous=heatRoom.temp;m.flare=true;m.updatePower(20,1);m.updateTemps(20,0);check(heatRoom.temp<previous,'no heating during outage');m.flare=false;
heatRoom.temp=28;check(C.demand(m,heater,0)===5,'heater standby above setpoint');
const w2=m.bld[9*40+13];m.removeBuilding(w2);const cooler=m.addBuilding('cooler',13,9,0);m.rebuildRooms(35);const cr=C.room(m,cooler).room;
// Disconnect the heater and power the cooler from its own generators.
m.removeBuilding(m.bld[9*40+4]);for(let x=14;x<=17;x++)m.addBuilding('conduit',x,9,0);m.addBuilding('wood_gen',16,7,0,{fuel:10});m.addBuilding('wood_gen',17,10,0,{fuel:10});
g.outTemp=35;cr.temp=35;cooler.targetTemp=18;
for(let k=0;k<300;k++){m.updatePower(20,1);m.updateTemps(20,35)}
check(Math.abs(cr.temp-18)<.2,'cooler reaches 18 C');const warm=C.demand(m,cooler,35);cooler.targetTemp=10;check(C.demand(m,cooler,35)>warm,'lower cooling setpoint uses more power');
g.sel={b:cooler};cooler.targetTemp=-20;UI.actions.climateTemp({dataset:{delta:'-1'}});check(C.target(cooler)===-20,'lower limit');cooler.targetTemp=30;UI.actions.climateTemp({dataset:{delta:'1'}});check(C.target(cooler)===30,'upper limit');
// A shared wall: side selection must affect only one of the two rooms.
room(5,18,10,24);room(10,18,15,24);m.removeBuilding(m.bld[21*40+10]);const shared=m.addBuilding('heater',10,21,0);m.rebuildRooms(20);const choices=C.rooms(m,shared);check(choices.length===2,'two rooms available');g.sel={b:shared};const first=C.room(m,shared).id;UI.actions.climateRoom();check(C.room(m,shared).id!==first,'switch serviced room');
shared.targetTemp=27;const savedSide=shared.climateSide;
const choice=C.room(m,shared),boundary=m.bld[18*40+(choice.side===3?7:13)];m.removeBuilding(boundary);m.rebuildRooms(20);check(!C.room(m,shared)&&C.rooms(m,shared).length===1,'chosen room opened');check(C.panel(m,shared).includes('data-act="climateRoom"'),'can select remaining room after opening wall');UI.actions.climateRoom();check(!!C.room(m,shared),'remaining room selected');m.addBuilding('wall_stone',boundary.x,boundary.y,0);m.rebuildRooms(20);shared.climateSide=savedSide;
// A cancelled wall replacement must leave the original wall intact.
const cancelWall=m.bld[7*40+18];m.addBlueprint('cooler',18,7,0);cancelWall.decon=false;g.tick+=20;RW.Life.tick(g);check(!g.ext.doorPlan.some(q=>q.x===18&&q.y===7)&&!cancelWall.dead,'cancel replacement');
check(C.demand(m,heater,-40)<=600,'power cap');const outside=m.addBuilding('heater',30,30,0);check(C.demand(m,outside,-40)===5,'no heating outdoors');
const pendingWall=m.bld[11*40+18];m.addBlueprint('cooler',18,11,0);
check(RW.Save.write('climate-test'),'save');const saved=JSON.parse(localStorage.getItem('rw_save_climate-test'));RW.Save.remove('climate-test');const run=Game.run;Game.run=()=>{};RW.Save.restore(saved);Game.run=run;const mm=RW.G.map,restored=mm.bld[21*40+10];check(restored.targetTemp===27&&restored.climateSide===savedSide,'saved thermostat and side');
check(RW.G.ext.doorPlan.some(q=>q.x===18&&q.y===11&&q.def==='cooler')&&mm.bld[11*40+18].decon,'saved pending wall replacement');
RW.G.sel={b:restored};UI.dirty=true;UI.update();let plus=document.querySelector('#inspect [data-act="climateTemp"][data-delta="1"]');check(!!plus,'thermostat buttons in building panel');plus.click();check(restored.targetTemp===28,'real UI plus click');UI.dirty=true;UI.update();document.querySelector('#inspect [data-act="climateTemp"][data-delta="-1"]').click();check(restored.targetTemp===27,'real UI minus click');
check(C.target({key:'heater'})===22&&C.target({key:'cooler'})===18,'old-save defaults');
await fetch('/result',{method:'POST',body:'PASS '+checks+' room '+cr.temp.toFixed(2)+' C'});
}catch(e){await fetch('/result',{method:'POST',body:'FAIL '+e.stack})}});
