'use strict';
(function () {
  const D = RW.D, U = RW.U, UI = RW.UI;
  const C = RW.Climate = {}, dirs = [[0,-1],[1,0],[0,1],[-1,0]];
  for (const key of ['heater','cooler']) {
    const d = D.bld[key];
    d.climate = true; d.wallSeal = true; d.heat = 0;
    d.desc = (key === 'heater' ? 'Обігріває' : 'Охолоджує') + ' всю вибрану кімнату до заданої температури. Можна поставити замість стіни — колоністи розберуть її самі. Споживання 5–600 Вт залежно від навантаження.';
    const draw = d.drawX;
    d.drawX = function(c,b,px,py,t,g) {
      if(draw) draw(c,b,px,py,t,g);
      const state = C.state(g.map,b);
      c.save(); c.beginPath(); c.arc(px+25,py+6,3,0,Math.PI*2);
      c.fillStyle=state.color; c.fill(); c.strokeStyle='#152027'; c.lineWidth=1; c.stroke(); c.restore();
      const room = C.room(g.map,b);
      if(g.sel?.b !== b || !room)return;
      const [dx,dy]=dirs[room.side];
      c.save();c.translate(px+16+dx*13,py+16+dy*13);c.rotate(Math.atan2(dy,dx));
      c.fillStyle=key==='heater'?'#ffbd70':'#8edcf3';c.beginPath();c.moveTo(4,0);c.lineTo(-2,-3);c.lineTo(-2,3);c.closePath();c.fill();c.restore();
    };
  }
  C.target = b => U.clamp(Number.isFinite(b.targetTemp) ? b.targetTemp : b.key === 'heater' ? 22 : 18, b.key === 'heater' ? 5 : -20, b.key === 'heater' ? 40 : 30);
  C.rooms = function(map,b) {
    const result=[],seen=new Set();
    dirs.forEach(([dx,dy],side)=>{
      const x=b.x+dx,y=b.y+dy;if(!map.inb(x,y))return;
      const id=map.room[y*map.w+x],room=map.rooms[id];
      if(room&&!seen.has(id)){seen.add(id);result.push({room,side,id});}
    });
    return result;
  };
  C.room = function(map,b) {
    // Persist the physical side, not the room index: room IDs change when walls are rebuilt.
    if(Number.isInteger(b.climateSide)&&dirs[b.climateSide]){
      const [dx,dy]=dirs[b.climateSide],x=b.x+dx,y=b.y+dy;
      if(!map.inb(x,y))return null;
      const id=map.room[y*map.w+x];return map.rooms[id]?{room:map.rooms[id],side:b.climateSide,id}:null;
    }
    return C.rooms(map,b).sort((a,z)=>z.room.size-a.room.size)[0]||null;
  };
  C.demand = function(map,b,outT) {
    const entry=C.room(map,b);if(!entry)return 5;
    const r=entry.room,target=C.target(b),sign=b.key==='heater'?1:-1,error=(target-r.temp)*sign;
    if(error<-.05)return 5;
    const leak=.0009*(1+r.doors*.3);
    // Compensate normal room heat loss, then approach the target gradually. Large rooms need more power.
    const heat=Math.max(0,error*r.size*.012+(target-outT)*sign*leak*r.size);
    return Math.min(600,5+heat*100);
  };
  C.heat = function(map,b) {
    const entry=C.room(map,b);if(!entry||!map.isActive(b)||!b.net||map.flare)return;
    const sign=b.key==='heater'?1:-1;
    if((C.target(b)-entry.room.temp)*sign<-.05)return;
    entry.room.heat+=sign*Math.max(0,(b.climateWatts||5)-5)/100*U.clamp(b.net.sat,0,1);
  };
  C.state = function(map,b) {
    const needed=C.demand(map,b,RW.G.outTemp),sat=b.net?U.clamp(b.net.sat,0,1):0;
    const powered=!!b.net&&!map.flare&&map.isActive(b)&&sat>0;
    const actual=powered?needed*sat:0;
    let label,color='#ef7770';
    if(!C.room(map,b)) label='Не працює — немає замкненої кімнати';
    else if(!b.net) label='Не працює — не підключено до мережі';
    else if(map.flare) label='Не працює — сонячний спалах';
    else if(!powered) label=b.net.cap===0 && b.net.prod===0?'Не працює — у мережі немає джерела живлення':'Не працює — немає достатнього живлення';
    else if(needed<=5.1) { label='Очікування — задану температуру досягнуто'; color='#e4c86c'; }
    else { label=b.key==='heater'?'Працює — обігріває':'Працює — охолоджує'; color=b.key==='heater'?'#ffad59':'#72dfff'; if(sat<.99)label+=' (обмежене живлення)'; }
    return {label,color,actual,needed};
  };
  C.panel = function(map,b) {
    const entry=C.room(map,b),rooms=C.rooms(map,b),target=C.target(b),needed=C.demand(map,b,RW.G.outTemp);
    const state=C.state(map,b),actual=state.actual;
    const status=state.label;
    return `<div class="btnrow"><b>Температура:</b><button class="btn" data-act="climateTemp" data-delta="-1" aria-label="Зменшити температуру">−</button><b>${target} °C</b><button class="btn" data-act="climateTemp" data-delta="1" aria-label="Збільшити температуру">+</button></div><p>${entry?'Кімната: '+entry.room.size+' клітин · зараз '+entry.room.temp.toFixed(1)+' °C':'Прилад працює лише для замкненої кімнати.'} ${rooms.length&&(!entry||rooms.length>1)?'<button class="btn xs" data-act="climateRoom">Інша кімната</button>':''}</p><p class="sub"><b style="color:${state.color}">● ${status}</b> · споживання ${Math.round(actual)} / ${Math.round(needed)} Вт (отримано / потрібно). Максимум 600 Вт.<br>Вища температура обігрівача або нижча температура охолоджувача потребує більше енергії. Велика кімната прогрівається чи охолоджується повільніше.</p>`;
  };
  UI.actions.climateTemp = el => {
    const b=UI.selBld();if(!b?.def.climate)return;
    const delta=+el.dataset.delta;if(delta!==1&&delta!==-1)return;
    b.targetTemp=C.target({...b,targetTemp:C.target(b)+delta});
    const entry=C.room(RW.G.map,b);if(entry)b.climateSide=entry.side;
    UI.dirty=true;
  };
  UI.actions.climateRoom = () => {
    const b=UI.selBld();if(!b?.def.climate)return;
    const list=C.rooms(RW.G.map,b),current=C.room(RW.G.map,b);if(!list.length)return;
    b.climateSide=list[(list.findIndex(e=>e.id===current?.id)+1)%list.length].side;UI.dirty=true;
  };
})();
