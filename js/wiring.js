'use strict';
(function () {
  const D = RW.D, GFX = RW.GFX;
  const wire = D.bld.conduit;
  wire.desc = 'Тонкий ізольований кабель. Не заважає ходити. Приєднується до сусіднього обладнання та кабелів.';
  D.bld.conduit_buried = { ...wire, id: 'conduit_buried', name: 'Підземний кабель', desc: 'Під землею та підлогою, зокрема під меблями. Видимий і доступний для демонтажу в шарі ⚡ Енергомережа.', cost: { steel: 3 }, work: 65, hp: 80, cableLayer: true, buried: true, flam: 0 };
  D.bld.conduit_wall = { ...wire, id: 'conduit_wall', name: 'Настінний кабель', desc: 'Акуратно кріпиться до готової стіни. Вибір і демонтаж кабелю — у шарі ⚡. Якщо знести стіну, кабель теж буде знято.', cost: { steel: 2 }, work: 35, cableLayer: true, wallCable: true };
  D.bld.wall_cable = { ...D.bld.wall_stone, id: 'wall_cable', cat: 'power', name: 'Стіна з кабельним вводом', desc: 'Міцна стіна з ізольованим отвором і вбудованим кабелем. Знесіть стару стіну, поставте цю й підведіть дріт з обох боків. Зберігає тепло кімнати.', cost: { stone_block: 5, steel: 3 }, work: 205, conduit: true, research: 'electricity' };
  const E = RW.Wiring = {};
  E.visible = b => !b.def.buried || RW.Layers?.mode === 'power' || RW.UI.tool?.type === 'build' && D.bld[RW.UI.tool.def]?.conduit;
  E.draw = function (c, b, g, overlay) {
    if (!overlay && !E.visible(b)) return;
    const map = g.map, px = b.x * 32, py = b.y * 32;
    const ends = [];
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      if (!map.inb(b.x+dx,b.y+dy)) continue;
      const i = (b.y+dy)*map.w+b.x+dx;
      if ([map.bld[i],map.wires[i]].some(o => o && (o.def.conduit || o.def.power || o.def.battery))) ends.push([16+dx*16,16+dy*16]);
    }
    if (!ends.length) ends.push([23,16],[9,16]);
    const powered = !b.net || b.net.sat >= .99 || b.net.prod >= b.net.cons;
    c.save(); c.translate(px,py); c.lineCap='round'; c.lineJoin='round';
    if (b.def.buried) c.setLineDash([3,3]);
    for (const [width,color,offset] of [[3.2,'#18242c',.65],[2.1,overlay?(powered?'#65d9ba':'#eb785c'):b.def.buried?'#75abc5':'#716850',0],[.65,overlay?(powered?'#d4fff0':'#ffd5b5'):'#d3bea0',-.5]]) {
      c.strokeStyle=color; c.lineWidth=width; c.beginPath();
      for (const [x,y] of ends) { c.moveTo(16,16+offset); c.lineTo(x,y+offset); } c.stroke();
    }
    c.setLineDash([]);
    if (b.def.wall) {
      c.fillStyle='#b6bdba'; c.beginPath(); c.roundRect(11,11,10,10,2); c.fill();
      c.fillStyle='#202b2d'; c.beginPath(); c.arc(16,16,3.4,0,Math.PI*2); c.fill();
      c.fillStyle='#bd9062'; c.fillRect(14.7,14.7,2.6,2.6);
      c.fillStyle='#5b6565'; c.fillRect(12,12,1,1); c.fillRect(19,19,1,1);
    } else if (b.def.wallCable) {
      c.strokeStyle='#c6c9c1'; c.lineWidth=1.1;
      for(const [x,y] of ends){ const xx=(x+16)/2, yy=(y+16)/2; c.beginPath(); if(x===16){c.moveTo(xx-2,yy);c.lineTo(xx+2,yy)}else{c.moveTo(xx,yy-2);c.lineTo(xx,yy+2)} c.stroke(); }
    } else if (ends.length>2) { c.fillStyle='#b6a37c'; c.fillRect(14.5,14.5,3,3); }
    if(customReady){
      const ci=b.def.buried?6:b.def.wallCable?7:0;
      const size=b.def.buried?26:12;
      c.drawImage(custom,(ci%3)*256,Math.floor(ci/3)*256,256,256,16-size/2,16-size/2,size,size);
    }
    c.restore();
  };
  const wallSprite=GFX.wallSprite, wallCache=new Map();
  GFX.wallSprite=function(key,mask){
    if(key!=='wall_cable')return wallSprite.apply(this,arguments);
    if(!wallCache.has(mask))wallCache.set(mask,GFX.texture(32,32,c=>{
      c.drawImage(wallSprite.call(this,'wall_stone',mask),0,0,32,32);
      if(customReady){c.drawImage(custom,512,512,256,256,3,2,26,28);return;}
      c.fillStyle='#b6bdba';c.beginPath();c.roundRect(11,11,10,10,2);c.fill();
      c.fillStyle='#202b2d';c.beginPath();c.arc(16,16,3.4,0,Math.PI*2);c.fill();
    }));return wallCache.get(mask);
  };
  const sprites=new Map(), previous=GFX.bldSprite;
  const amenities=new Image(); let amenitiesReady=false;
  const amenityKeys=['sandbag','horseshoes','chess','tv','campfire','torch','lamp','heater','cooler'];
  amenities.onload=()=>{amenitiesReady=true;sprites.clear()}; amenities.src='assets/amenities.png';
  const civic=new Image(); let civicReady=false; const civicKeys=['moat','drawbridge','alarm_bell','alarm_lantern']; civic.onload=()=>{civicReady=true;sprites.clear()}; civic.src='assets/civic.png';
  const custom=new Image(); let customReady=false; const customKeys=['conduit','solar','wood_gen','battery','large_battery','wind','conduit_buried','conduit_wall','wall_cable']; custom.onload=()=>{customReady=true;sprites.clear();wallCache.clear()}; custom.src='assets/energy-custom.png';
  const atlas=new Image(); let ready=false;
  const models=['solar','wood_gen','battery','wind','heater','cooler','lamp','turret','tv','machining','grow_lamp'];
  atlas.onload=()=>{ready=true;sprites.clear()}; atlas.src='assets/electrical.png';
  GFX.bldSprite=function(key,w,h){
    const d=D.bld[key];
    if (d?.conduit && !d.wall) {
      if(!sprites.has(key))sprites.set(key,GFX.texture(32,32,c=>{
        c.strokeStyle=d.buried?'#79b8d2':'#d0b998';c.lineWidth=2;c.setLineDash(d.buried?[4,3]:[]);c.beginPath();c.moveTo(3,16);c.lineTo(29,16);c.stroke();
        if(d.wallCable){c.fillStyle='#afb5b4';c.fillRect(8,13,2,6);c.fillRect(22,13,2,6)}
      }));return sprites.get(key);
    }
    const customIndex=customKeys.indexOf(key);
    if(customReady && customIndex>=0 && !d?.conduit){
      const ck='custom:'+key+':'+w+':'+h;
      if(!sprites.has(ck)) sprites.set(ck,GFX.texture(w*32,h*32,c=>{
        const W=w*32,H=h*32, side=Math.min(W,H); const size=key==='solar'?side*.88:side;
        c.drawImage(custom,(customIndex%3)*256,Math.floor(customIndex/3)*256,256,256,(W-size)/2,(H-size)/2,size,size);
      }));return sprites.get(ck);
    }
    if(key==='large_battery') {
      if(!sprites.has(key)) sprites.set(key,GFX.texture(64,64,c=>{
        c.save(); c.translate(12,12); c.scale(.625,.625);
        const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
        box(4,9,56,51,'#202b31');box(6,7,52,48,'#627b80');box(8,9,48,42,'#324b53');
        const metal=c.createLinearGradient(0,0,50,50);metal.addColorStop(0,'#a6b6b4');metal.addColorStop(.4,'#587276');metal.addColorStop(1,'#344950');
        box(9,10,46,8,metal);box(9,47,46,7,metal);
        for(let i=0;i<4;i++){const x=10+i*11;box(x,20,9,25,'#182e36');box(x+1,21,7,22,'#42656a');box(x+2,23,2,18,'#72999a');box(x+1,39,7,3,'#55bca4');}
        box(12,12,10,4,'#d18a43');box(42,12,10,4,'#7ac8d3');
        for(const x of [8,54])for(const y of [9,49]){box(x,y,3,3,'#1c3038');box(x,y,2,1,'#b2c0be');}
        for(let i=0;i<8;i++)box(13+i*5,56,3,2,i%2?'#384c51':'#d3a658');
        c.restore();
      }));return sprites.get(key);
    }
    const ci=civicKeys.indexOf(key);
    if(ci>=0 && civicReady){
      const ck='civic:'+key+':'+w+':'+h;
      if(!sprites.has(ck)) sprites.set(ck,GFX.texture(w*32,h*32,c=>c.drawImage(civic,(ci%2)*384,Math.floor(ci/2)*384,384,384,0,0,w*32,h*32)));
      return sprites.get(ck);
    }
    const ai=amenityKeys.indexOf(key);
    if(ai>=0 && amenitiesReady) {
      const cache='amenity:'+key+':'+w+':'+h;
      if(!sprites.has(cache)) sprites.set(cache,GFX.texture(w*32,h*32,c=>{
        const size=Math.min(w*32,h*32)*.94;
        c.drawImage(amenities,(ai%3)*256,Math.floor(ai/3)*256,256,256,(w*32-size)/2,(h*32-size)/2,size,size);
      }));
      return sprites.get(cache);
    }
    const detailKeys=new Set(['bed','double_bed','hospital_bed','sleeping_spot','table','chair','room_planter','sandbag','horseshoes','chess','tv','campfire','torch','lamp','heater','cooler']);
    if (detailKeys.has(key)) {
      const cache='detail:'+key+':'+w+':'+h;
      if(!sprites.has(cache)) {
        const index=models.indexOf(key), source=index>=0 && ready ? null : previous.apply(this,arguments);
        sprites.set(cache,GFX.texture(w*32,h*32,c=>{
          const W=w*32,H=h*32,pad=2;
          c.save();c.translate(pad,pad);c.scale((W-2*pad)/W,(H-2*pad)/H);
          if(source)c.drawImage(source,0,0,W,H);
          else c.drawImage(atlas,(index%4)*300,Math.floor(index/4)*300,300,300,0,0,W,H);
          c.globalCompositeOperation='source-atop';
          const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'rgba(255,235,190,.24)');g.addColorStop(.48,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(20,27,33,.25)');c.fillStyle=g;c.fillRect(0,0,W,H);
          let seed=0;for(const ch of key)seed=(seed*31+ch.charCodeAt(0))>>>0;
          for(let i=0;i<W*H/13;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed%W;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const y=seed%H;c.fillStyle=i%2?'rgba(255,231,192,.15)':'rgba(27,25,25,.16)';c.fillRect(x,y,1,.6);}
          c.restore();
        }));
      }
      return sprites.get(cache);
    }
    const index=models.indexOf(key);
    if(!ready || index<0)return previous.apply(this,arguments);
    const cache=key+':'+w+':'+h;
    if(!sprites.has(cache))sprites.set(cache,GFX.texture(w*32,h*32,c=>{const pad=key==='solar'?8:1;c.drawImage(atlas,(index%4)*300,Math.floor(index/4)*300,300,300,pad,pad,w*32-2*pad,h*32-2*pad)}));
    return sprites.get(cache);
  };
})();
