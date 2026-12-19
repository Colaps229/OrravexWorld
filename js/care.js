'use strict';
(function () {
  const D = RW.D, AI = RW.AI, GFX = RW.GFX, U = RW.U;
  const G = () => RW.G;
  D.workTypes.push({ id: 'clean', name: 'Прибирання', skill: null });
  const generate = RW.Pawn.generate;
  RW.Pawn.generate = function () { const p = generate.apply(this, arguments); p.work.clean = 2; return p; };
  const deserialize = RW.Pawn.deserialize;
  RW.Pawn.deserialize = function (data) {
    const p = deserialize(data); if (p.work.clean == null) p.work.clean = 2; return p;
  };
  AI.GIVERS.clean = function (p) {
    const g = G(), map = g.map; let best = null, distance = Infinity;
    for (const decal of map.decals) {
      if (decal.t !== 'blood' || decal.a < 0.02) continue;
      const x = Math.floor(decal.x), y = Math.floor(decal.y), i = y * map.w + x;
      if (!map.inb(x, y) || !map.isRoofed(i) || (!map.floor[i] && map.room[i] < 0)) continue;
      const owner = g.tileRes.get(i); if (owner != null && owner !== p.id) continue;
      if (p._hailSheltered && map.roof && map.roof[i] === 3) continue;
      const d = Math.abs(p.tx - x) + Math.abs(p.ty - y);
      if (d >= distance || !map.reachable(p.tx, p.ty, x, y, map.cost[i] <= 0)) continue;
      distance = d; best = { type: 'clean', decal, i, x, y, t: 0 };
    }
    if (best) { g.tileRes.set(best.i, p.id); (p.resTiles || (p.resTiles = [])).push(best.i); }
    return best;
  };
  AI.RUN.clean = function (p, j) {
    const map = G().map;
    if (!map.decals.includes(j.decal) || j.decal.a < 0.02 || !map.isRoofed(j.i)) return 'done';
    const r = AI.moveTo(p, j.x, j.y, map.cost[j.i] > 0 ? undefined : { adj: true });
    if (r === 'fail') return 'fail'; if (r !== 'arrived') return;
    p.moving = false; AI.faceTo(p, j.x + 0.5, j.y + 0.5); j.t += Math.max(0.25, p.cap.manip);
    if (Math.floor(j.t) % 30 === 0 && RW.R) RW.R.fx.steam(j.x + 0.5, j.y + 0.5);
    if (j.t >= 100) { map.decals = map.decals.filter(d => !(d.t === 'blood' && Math.floor(d.x) === j.x && Math.floor(d.y) === j.y)); return 'done'; }
  };
  const label = AI.jobLabel;
  AI.jobLabel = p => p.job && p.job.type === 'clean' ? 'Прибирає кров з підлоги' : label(p);

  // Деталі поверх матеріалу кешуються один раз для кожної споруди.
  const sprite = GFX.bldSprite, cache = new Map(), shaded = new WeakSet();
  const initTerrain = GFX.initTerrain;
  GFX.initTerrain = function () {
    initTerrain.apply(this, arguments);
    const index = D.FLOORS.indexOf('floor_hydro');
    for (const image of this.floorTex[index] || []) {
      const c = image.getContext('2d'); c.save(); c.scale(image.width / 32, image.height / 32);
      c.strokeStyle = 'rgba(179,222,204,.3)'; c.lineWidth = 0.5;
      for (let y=7; y<28; y+=5) { c.beginPath(); c.moveTo(5,y); c.lineTo(27,y); c.stroke(); }
      c.fillStyle = '#b6c7bd'; for (const x of [2,29]) for (const y of [8,23]) { c.beginPath(); c.arc(x,y,0.7,0,Math.PI*2); c.fill(); }
      c.restore();
    }
  };
  GFX.bldSprite = function (id, w, h) {
    const def = D.bld[id];
    if (!def || def.floor || def.cat !== 'production') {
      const image = sprite.apply(this, arguments);
      if (!shaded.has(image)) { GFX.relief(image); shaded.add(image); }
      return image;
    }
    const key = id + ':' + w + ':' + h; if (cache.has(key)) return cache.get(key);
    const source = sprite.apply(this, arguments), width = w * 32, height = h * 32;
    const image = GFX.texture(width, height, c => {
      c.save(); c.translate(width * 0.05, height * 0.05); c.scale(0.9, 0.9);
      c.drawImage(source, 0, 0, width, height);
      c.globalCompositeOperation = 'source-atop';
      const rnd = U.rng(U.hashStr(id + '-detail'));
      const wood = !!(def.cost && def.cost.wood) && id !== 'stove' && id !== 'veterinary_table';
      c.lineWidth = 0.4;
      for (let y = 6; y < height - 4; y += wood ? 3 : 6) {
        c.strokeStyle = wood ? 'rgba(54,31,19,.20)' : 'rgba(215,233,232,.20)';
        c.beginPath(); c.moveTo(5, y); c.bezierCurveTo(width * 0.3, y + rnd(), width * 0.7, y - rnd(), width - 5, y); c.stroke();
      }
      for (const x of [7, width - 8]) for (const y of [7, height - 8]) {
        c.fillStyle = '#3d4343'; c.beginPath(); c.arc(x + 0.4, y + 0.4, 0.9, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#b9c4b9'; c.beginPath(); c.arc(x, y, 0.55, 0, Math.PI * 2); c.fill();
      }
      const sheen = c.createLinearGradient(0, 0, width, height);
      sheen.addColorStop(0, 'rgba(247,226,185,.09)'); sheen.addColorStop(1, 'rgba(10,22,28,.10)');
      c.fillStyle = sheen; c.fillRect(0, 0, width, height);
      c.globalCompositeOperation = 'source-over';
      if (['workbench', 'crafting_spot', 'salvage_bench'].includes(id)) {
        c.strokeStyle = '#c7cdbe'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(width * 0.25, 10); c.lineTo(width * 0.4, 20); c.stroke();
        c.fillStyle = '#505b59'; c.fillRect(width * 0.23, 8, 7, 3); c.fillStyle = '#d7c799'; c.fillRect(width * 0.67, 11, 6, 9);
      } else if (id === 'tailor_bench') {
        c.fillStyle = '#d9b8a0'; c.fillRect(width * 0.56, 10, 13, 10); c.strokeStyle = '#976d74'; c.lineWidth = 0.6;
        for (let y=12; y<20; y+=3) { c.beginPath(); c.moveTo(width*.56,y); c.lineTo(width*.56+13,y); c.stroke(); }
        c.fillStyle = '#e9d8a0'; c.beginPath(); c.ellipse(width * 0.24, 13, 3, 5, 0, 0, Math.PI*2); c.fill();
      } else if (id === 'machining' || id === 'research_bench') {
        c.fillStyle = '#273f48'; c.fillRect(width * 0.61, 9, 12, 10); c.strokeStyle = '#b0c4bb'; c.lineWidth = 0.7; c.strokeRect(width * 0.61, 9, 12, 10);
        c.strokeStyle = '#89bca6'; c.beginPath(); c.moveTo(width*.61+2,16); c.lineTo(width*.61+5,12); c.lineTo(width*.61+9,15); c.stroke();
        for (let x=0; x<4; x++) { c.fillStyle = x%2 ? '#c7ac70' : '#7ca68b'; c.fillRect(width*.28+x*3,21,1.5,1.5); }
      } else if (id === 'stove' || id === 'salting_table' || id === 'stonecutter') {
        c.strokeStyle = '#d1d2c3'; c.lineWidth = 1; c.beginPath(); c.moveTo(width*.73,10); c.lineTo(width*.73+4,19); c.stroke();
        c.fillStyle = id === 'stonecutter' ? '#c0beb1' : '#e0d1b0'; c.beginPath(); c.ellipse(width*.28,16,5,3,0,0,Math.PI*2); c.fill();
        c.fillStyle = '#97876c'; c.beginPath(); c.ellipse(width*.28,16,3,1.5,0,0,Math.PI*2); c.fill();
      } else if (id === 'crystal_array') {
        c.fillStyle = '#35434e'; c.beginPath(); c.ellipse(width/2,height*.7,width*.32,height*.16,0,0,Math.PI*2); c.fill();
        for (const [cx,cy,size] of [[width*.35,height*.58,7],[width*.57,height*.63,11],[width*.72,height*.65,5]]) {
          c.fillStyle = '#9e89db'; c.beginPath(); c.moveTo(cx,cy-size); c.lineTo(cx+size*.28,cy-size*.65); c.lineTo(cx+size*.25,cy); c.lineTo(cx-size*.22,cy+1); c.lineTo(cx-size*.3,cy-size*.55); c.closePath(); c.fill();
          c.fillStyle = '#d2c8ff'; c.beginPath(); c.moveTo(cx,cy-size); c.lineTo(cx+size*.06,cy); c.lineTo(cx-size*.22,cy+1); c.lineTo(cx-size*.3,cy-size*.55); c.fill();
          c.strokeStyle = '#6b5c9a'; c.lineWidth = .5; c.beginPath(); c.moveTo(cx,cy-size); c.lineTo(cx,cy); c.stroke();
        }
      } else if (id === 'trough') {
        c.fillStyle = '#493b29'; c.fillRect(8,9,width-16,height-17); c.strokeStyle = '#c5b16f'; c.lineWidth=.6;
        for (let k=0;k<35;k++) { const x=10+rnd()*(width-20), y=11+rnd()*(height-22); c.beginPath(); c.moveTo(x,y); c.lineTo(x+3,y+1); c.stroke(); }
        c.strokeStyle='#b9b7a1';c.lineWidth=1;for(const x of[12,width-13]){c.beginPath();c.moveTo(x,6);c.lineTo(x,height-6);c.stroke();}
      } else if (id === 'brewery') {
        c.strokeStyle='#b7b1a2';c.lineWidth=1.2;for(const x of[width*.27,width*.7]){c.beginPath();c.ellipse(x,13,7,3,0,0,Math.PI*2);c.stroke();c.beginPath();c.ellipse(x,21,7,3,0,0,Math.PI*2);c.stroke();}
        c.fillStyle='#bab8a7';c.fillRect(width*.46,12,3,9);c.fillStyle='#567e72';c.beginPath();c.arc(width*.48,12,2,0,Math.PI*2);c.fill();
      } else if (id === 'boat_dock') {
        c.fillStyle='#513b28';c.beginPath();c.moveTo(width*.27,7);c.quadraticCurveTo(width*.64,-1,width*.85,10);c.quadraticCurveTo(width*.7,23,width*.27,7);c.fill();
        c.strokeStyle='#c09b64';c.lineWidth=1;c.beginPath();c.moveTo(width*.3,8);c.quadraticCurveTo(width*.62,3,width*.81,10);c.stroke();c.strokeStyle='#b3a386';c.beginPath();c.moveTo(width*.48,6);c.lineTo(width*.64,16);c.stroke();
      } else if (id === 'fish_trap') {
        c.strokeStyle='rgba(205,191,145,.65)';c.lineWidth=.5;for(let x=10;x<25;x+=3){c.beginPath();c.moveTo(x,11);c.lineTo(x-4,22);c.stroke();}for(let y=12;y<24;y+=3){c.beginPath();c.moveTo(8,y);c.lineTo(24,y);c.stroke();}
      }
      c.restore();
    });
    cache.set(key, GFX.relief(image)); return image;
  };
})();
