'use strict';
// ============================================================
//  render.js — камера, чанки, динамічний шар, освітлення, погода, частинки
// ============================================================
(function () {
  const D = RW.D, U = RW.U, GFX = RW.GFX;
  const TS = 32;
  const R = RW.R = {};
  const G = () => R.viewG || RW.G; // під час перегляду колонії друга — «примарна» гра

  R.cam = { x: 50, y: 50, zoom: 1.2, tx: null };
  R.shake = 0; R.time = 0; R.drawMs = 0;
  const chunks = new Map(); let chunkSeq = 0;
  // Кеш землі для віддаленого масштабу: усі чанки зводяться в один кадр-полотно і далі копіюються 1:1
  let gc = null;
  const parts = [], texts = [], pods = [], rings = [];
  const corpseCache = new WeakMap();
  function corpseSprite(it) {
    const data = it.data || {}; if (corpseCache.has(it)) return corpseCache.get(it);
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
    c.fillStyle = 'rgba(35,13,11,.28)'; c.beginPath(); c.ellipse(32, 38, 23, 9, 0, 0, Math.PI * 2); c.fill();
    if (it.def === 'corpse' && data.look && data.look.skin && data.look.shirt && data.look.pants && data.look.hair) {
      const p = { id: data.who || 1, look: data.look, gender: data.gender, faction: data.faction, face: 0, dead: true, equip: {} };
      GFX.drawPawn(c, p, 32, 33, 1.8, { hideWeapon: true });
    } else if (it.def === 'corpse_animal' && D.animals[data.species]) {
      const a = { species: data.species, def: D.animals[data.species], face: 1, phase: 0, moving: false, state: 'idle', id: 3, faction: 'wild', dead: true, wool: 1 };
      GFX.drawAnimal(c, a, 32, 32, 1.35);
    } else return null;
    corpseCache.set(it, cv); return cv;
  }
  let canvas, ctx, lc, lctx, W = 0, H = 0, dpr = 1;
  R.stats = { fps: 0, frames: 0, last: 0 };

  R.init = function (cv) {
    canvas = cv; ctx = cv.getContext('2d', { alpha: false });
    lc = document.createElement('canvas'); lctx = lc.getContext('2d');
    R.canvas = cv; R.ctx = ctx;
    R.resize();
    window.addEventListener('resize', R.resize);
  };
  R.resize = function () {
    const S = RW.S ? RW.S.gfx : { res: 1 };
    dpr = Math.min(window.devicePixelRatio || 1, 2) * (S.res || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
    R.W = W; R.H = H;
  };
  R.reset = function () { gc = null; chunks.clear(); parts.length = 0; texts.length = 0; pods.length = 0; rings.length = 0; };

  R.toScreen = function (tx, ty) { const z = R.cam.zoom * TS; return [W / 2 + (tx - R.cam.x) * z, H / 2 + (ty - R.cam.y) * z]; };
  R.toTile = function (sx, sy) { const z = R.cam.zoom * TS; return [R.cam.x + (sx - W / 2) / z, R.cam.y + (sy - H / 2) / z]; };
  R.clampCam = function () {
    const g = G(); if (!g || !g.map) return; const c = R.cam;
    // не показуємо порожнечу за краєм карти: мінімальний масштаб — коли карта якраз заповнює екран
    const zmin = Math.min(3.2, Math.max(0.45, W / (g.map.w * TS), H / (g.map.h * TS)));
    c.zoom = U.clamp(c.zoom, zmin, 3.2);
    const hx = Math.min(g.map.w / 2, W / (2 * c.zoom * TS)), hy = Math.min(g.map.h / 2, H / (2 * c.zoom * TS));
    c.x = U.clamp(c.x, hx, g.map.w - hx); c.y = U.clamp(c.y, hy, g.map.h - hy);
  };

  // ---------------------------------------------------------------
  //  Чанки (статичний шар землі)
  // ---------------------------------------------------------------
  const RANK = { 0: 0, 1: 1, 2: 2, 3: 3, 7: 3.5, 6: 4, 4: 5, 5: 6 };
  function buildChunk(map, cx, cy) {
    const key = cy * 64 + cx; const S = 16;
    const scale = GFX.textureScale;
    let ch = chunks.get(key);
    if (!ch) { ch = { c: GFX.mk(S * TS * scale, S * TS * scale) }; chunks.set(key, ch); }
    ch.stale = false; ch.v = ++chunkSeq;
    const x = ch.c.getContext('2d'); x.setTransform(scale, 0, 0, scale, 0, 0); x.clearRect(0, 0, S * TS, S * TS);
    const w = map.w, h = map.h;
    for (let ty = 0; ty < S; ty++) for (let tx = 0; tx < S; tx++) {
      const mx = cx * S + tx, my = cy * S + ty; if (mx >= w || my >= h) continue;
      const i = my * w + mx; const px = tx * TS, py = ty * TS; const v = map.groundVar[i] & 3;
      const t = map.terrain[i]; const blk = map.blk[i];
      if (blk > 0) { drawRock(x, map, mx, my, i, px, py, v, blk); continue; }
      const tex = GFX.terr[t]; x.drawImage(tex[map.groundVar[i] % tex.length], px, py, TS, TS);
      // плавні межі
      const rk = RANK[t];
      const nbs = [[0, -1, 0], [1, 0, 1], [0, 1, 2], [-1, 0, 3]];
      for (const [dx, dy, side] of nbs) {
        const nx = mx + dx, ny = my + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx; if (map.blk[ni] > 0) continue; const nt = map.terrain[ni]; if (nt === t) continue;
        if (t <= 1 && nt <= 1) { edgeBlend(x, px, py, side, GFX.terrAvg[nt], 12, 0.5); continue; }
        if (RANK[nt] > rk && !(t <= 1)) { blobEdge(x, mx, my, px, py, side, nt, v); edgeBlend(x, px, py, side, GFX.terrAvg[nt], 5, 0.3); }
        else if (t <= 1 && nt > 1) { // піна біля берега
          x.fillStyle = t === 0 ? 'rgba(120,170,200,0.32)' : 'rgba(255,255,255,0.28)';
          if (side === 0) x.fillRect(px, py, TS, 3); else if (side === 1) x.fillRect(px + TS - 3, py, 3, TS); else if (side === 2) x.fillRect(px, py + TS - 3, TS, 3); else x.fillRect(px, py, 3, TS);
          edgeBlend(x, px, py, side, GFX.terrAvg[nt], 5, 0.55);
        } else if (t > 1 && nt <= 1) { // мокрий край
          edgeBlend(x, px, py, side, '#3a3a2a', 4, 0.35);
        }
      }
      // підлога
      const f = map.floor[i];
      if (f) { const ft = GFX.floorTex[f]; x.drawImage(ft[v], px, py, TS, TS); x.strokeStyle = 'rgba(0,0,0,0.18)'; x.lineWidth = 1; x.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1); }
      // тіні від скель та стін
      shadowFrom(x, map, mx, my, px, py);
      // ландшафтний декор
      if (!map.floor[i] && !map.bld[i]) decorTile(x, map, mx, my, px, py, t);
    }
    macroPass(x, map, cx, cy);
    ch.dirty = false;
  }
  function macroPass(x, map, cx, cy) {
    const S = 16, w = map.w, seed = map.seed | 0; const bio = (G() && G().biome) || 'temperate'; const arid = bio === 'arid';
    for (let gy = -1; gy <= S * 2; gy++) for (let gx = -1; gx <= S * 2; gx++) {
      const px = gx * 16 + 8, py = gy * 16 + 8; const mx = cx * S + Math.floor(gx / 2), my = cy * S + Math.floor(gy / 2); if (mx >= w || my >= map.h || mx < 0 || my < 0) continue;
      const i = my * w + mx; if (map.blk[i] > 0 || map.floor[i]) continue; const t = map.terrain[i]; if (t < 2 || t === 7) continue;
      const wx = cx * S * 2 + gx, wy = cy * S * 2 + gy;
      const n = U.fbm(wx * 0.045 + 3, wy * 0.045 + 9, seed + 303, 4) - 0.5; const m2 = U.fbm(wx * 0.13, wy * 0.13, seed + 707, 2) - 0.5;
      let col = null, a = 0;
      if (t === 4 || t === 5) { if (n > 0.04) { col = arid ? '110,90,40' : '8,60,18'; a = (n - 0.04) * 1.5; } else if (n < -0.05) { col = arid ? '215,185,115' : '205,195,95'; a = (-0.05 - n) * 1.3; } if (m2 > 0.1) { const sun = x.createRadialGradient(px, py, 0, px, py, 14); sun.addColorStop(0, 'rgba(255,255,200,' + ((m2 - 0.1) * 0.35).toFixed(3) + ')'); sun.addColorStop(1, 'rgba(255,255,200,0)'); x.fillStyle = sun; x.fillRect(px - 14, py - 14, 28, 28); } }
      else if (t === 2) { if (n > 0) { col = '255,240,200'; a = n * 0.9; } else { col = '150,100,40'; a = -n * 0.7; } }
      else if (t === 6) { if (n > 0) { col = '255,255,255'; a = n * 0.7; } else { col = '140,170,215'; a = -n * 0.7; } }
      else if (t === 3) { col = n > 0 ? '255,255,255' : '0,0,0'; a = Math.abs(n) * 0.35; }
      if (col && a > 0.01) { a = Math.min(a, 0.26); const gr = x.createRadialGradient(px, py, 0, px, py, 19); gr.addColorStop(0, 'rgba(' + col + ',' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)'); x.fillStyle = gr; x.fillRect(px - 19, py - 19, 38, 38); }
    }
  }
  function decorTile(x, map, mx, my, px, py, t) {
    const seed = map.seed | 0; const r = U.rng((((mx * 73856093) ^ (my * 19349663) ^ (seed * 83492791)) >>> 0) || 1); const bio = (G() && G().biome) || 'temperate';
    const base = GFX.terrAvg[t] || '#4a7a3a'; const arid = bio === 'arid', tund = bio === 'tundra', trop = bio === 'tropical';
    const n1 = U.fbm(mx * 0.06 + 11, my * 0.06 + 5, seed + 303, 3), n2 = U.fbm(mx * 0.17, my * 0.17, seed + 505, 2);
    if (t === 4 || t === 5) {
      // пучки трави
      const tufts = 1 + ((r() * (n2 > 0.5 ? 3.4 : 2.2)) | 0);
      for (let k = 0; k < tufts; k++) {
        const bx = px + 4 + r() * 24, by = py + 12 + r() * 17, nb = 4 + ((r() * 4) | 0), tone = r();
        x.fillStyle = 'rgba(0,0,0,0.13)'; x.beginPath(); x.ellipse(bx + 1, by + 0.5, 3.2, 1.1, 0, 0, 6.3); x.fill();
        if (GFX.grassTuft) {
          const size = 6 + tone * 6;
          x.drawImage(GFX.grassTuft, bx - size / 2, by - size * .78, size, size);
          continue;
        }
        for (let b = 0; b < nb; b++) {
          const hh = 4 + r() * 6, lean = (b - nb / 2) * 0.8 + (r() - 0.5) * 1.6, ox = bx + (b - nb / 2) * 0.9;
          const c1 = U.shade(base, -0.28 + tone * 0.1), c2 = U.shade(base, 0.22 + r() * 0.2 + (arid ? 0.1 : 0));
          const gr = x.createLinearGradient(0, by, 0, by - hh); gr.addColorStop(0, c1); gr.addColorStop(1, c2); x.strokeStyle = gr; x.lineWidth = 1.05;
          x.beginPath(); x.moveTo(ox, by); x.quadraticCurveTo(ox + lean * 0.3, by - hh * 0.6, ox + lean, by - hh); x.stroke();
        }
      }
      // квіти
      if (!arid && !tund && GFX.season < 2 && r() < (GFX.season === 0 ? .14 : trop ? 0.1 : 0.075)) {
        const fc = U.pick ? ['#f4e04a', '#ffffff', '#e8798f', '#9fb4f4', '#c88af0', '#ff9a4a'][(r() * 6) | 0] : '#fff'; const fx0 = px + 5 + r() * 20, fy0 = py + 9 + r() * 17;
        for (let k = 0; k < 3 + ((r() * 3) | 0); k++) { const fx = fx0 + (r() - 0.5) * 8, fy = fy0 + (r() - 0.5) * 6; x.strokeStyle = '#2f6a2a'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(fx, fy + 3); x.lineTo(fx, fy); x.stroke(); x.fillStyle = fc; for (let q = 0; q < 5; q++) { const a = q * 1.256; x.beginPath(); x.arc(fx + Math.cos(a) * 1.3, fy + Math.sin(a) * 1.3, 0.9, 0, 6.3); x.fill(); } x.fillStyle = '#e8a020'; x.fillRect(fx - 0.5, fy - 0.5, 1.2, 1.2); }
      }
      // камінці, гриби, опале листя
      if (r() < 0.06) { const sx = px + 4 + r() * 24, sy = py + 8 + r() * 20, sr = 1.4 + r() * 1.8; x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.ellipse(sx + 1, sy + sr * 0.6, sr * 1.2, sr * 0.6, 0, 0, 6.3); x.fill(); x.fillStyle = '#8c8a84'; x.beginPath(); x.ellipse(sx, sy, sr, sr * 0.75, 0, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(sx - sr * 0.5, sy - sr * 0.5, sr * 0.8, 1); }
      if (!arid && r() < 0.012) { const sx = px + 6 + r() * 20, sy = py + 12 + r() * 14; x.fillStyle = '#e8e0d0'; x.fillRect(sx, sy, 1.2, 2.4); x.fillStyle = '#c0392b'; x.beginPath(); x.ellipse(sx + 0.6, sy, 2.4, 1.5, 0, Math.PI, 0); x.fill(); x.fillStyle = '#fff'; x.fillRect(sx - 0.6, sy - 1, 0.8, 0.8); x.fillRect(sx + 1.4, sy - 0.6, 0.8, 0.8); }
      if (r() < 0.05) { x.fillStyle = r() < 0.5 ? 'rgba(190,120,40,0.55)' : 'rgba(150,70,30,0.5)'; x.beginPath(); x.ellipse(px + 4 + r() * 24, py + 4 + r() * 24, 1.8, 0.9, r() * 3, 0, 6.3); x.fill(); }
    } else if (t === 2) { // пісок: хвилі та тіні
      if (r() < 0.55) { const yy = py + 6 + r() * 20; x.strokeStyle = 'rgba(120,80,30,0.2)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px + 2, yy); x.quadraticCurveTo(px + 16, yy - 3 - r() * 3, px + 30, yy + r() * 2); x.stroke(); x.strokeStyle = 'rgba(255,250,220,0.25)'; x.beginPath(); x.moveTo(px + 2, yy + 1.5); x.quadraticCurveTo(px + 16, yy - 1.5, px + 30, yy + 2); x.stroke(); }
      if (r() < 0.05) { const sx = px + 6 + r() * 20, sy = py + 8 + r() * 18; x.fillStyle = '#f3e8d8'; x.beginPath(); x.arc(sx, sy, 1.8, 0, 6.3); x.fill(); x.strokeStyle = '#b89a78'; x.lineWidth = 0.6; x.beginPath(); x.arc(sx, sy, 1.1, 0, 6.3); x.stroke(); }
      if (arid && r() < 0.05) { const sx = px + 8 + r() * 16, sy = py + 12 + r() * 14; x.strokeStyle = '#7a6a38'; x.lineWidth = 1; for (let b = 0; b < 6; b++) { x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (b - 2.5) * 1.8, sy - 4 - r() * 3); x.stroke(); } }
    } else if (t === 3) { // гравій
      x.fillStyle = n2 > 0.5 ? 'rgba(255,255,255,' + ((n2 - 0.5) * 0.14).toFixed(3) + ')' : 'rgba(0,0,0,' + ((0.5 - n2) * 0.2).toFixed(3) + ')'; x.fillRect(px, py, TS, TS);
      if (r() < 0.4) { const sx = px + 4 + r() * 24, sy = py + 8 + r() * 20, sr = 1.3 + r() * 1.7; x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.ellipse(sx + 1, sy + 1, sr, sr * 0.7, 0, 0, 6.3); x.fill(); x.fillStyle = r() < 0.5 ? '#7a7872' : '#9a948a'; x.beginPath(); x.ellipse(sx, sy, sr, sr * 0.75, 0, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(sx - sr * 0.4, sy - sr * 0.5, sr * 0.7, 0.9); }
      if (r() < 0.18) { const sx = px + 5 + r() * 22, sy = py + 12 + r() * 16; x.strokeStyle = '#5a8a3a'; x.lineWidth = 1; for (let b = 0; b < 3; b++) { x.beginPath(); x.moveTo(sx + b, sy); x.lineTo(sx + b + (b - 1) * 1.2, sy - 3 - r() * 2.5); x.stroke(); } }
    } else if (t === 6) { // сніг: замети
      if (r() < 0.5) { x.fillStyle = 'rgba(150,180,220,0.22)'; x.beginPath(); x.ellipse(px + 8 + r() * 16, py + 10 + r() * 14, 6 + r() * 6, 2 + r() * 2, 0, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.75)'; x.beginPath(); x.ellipse(px + 8 + r() * 14, py + 8 + r() * 14, 4 + r() * 4, 1.2 + r(), 0, 0, 6.3); x.fill(); }
      if (r() < 0.04) { const sx = px + 8 + r() * 16, sy = py + 10 + r() * 14; x.strokeStyle = '#6a5a48'; x.lineWidth = 1; for (let b = 0; b < 4; b++) { x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (b - 1.5) * 1.8, sy - 4 - r() * 2); x.stroke(); } }
    }
  }
  // органічний перехід: плями текстури сусіда вздовж краю
  function blobEdge(x, mx, my, px, py, side, nt, v) {
    const rr = U.rng((((mx * 92821) ^ (my * 68917) ^ (side * 4099) ^ (nt * 131)) >>> 0) || 7); const tex = GFX.terr[nt]; const img = tex[(v + side) % tex.length];
    x.save(); x.beginPath(); x.rect(px, py, TS, TS); x.clip(); x.beginPath();
    const n = 8; for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n * TS + (rr() - 0.5) * 5, depth = 1 + rr() * 8, rad = 6 + rr() * 8; let cx, cy;
      if (side === 0) { cx = px + u; cy = py - 2 + depth; } else if (side === 2) { cx = px + u; cy = py + TS + 2 - depth; } else if (side === 1) { cx = px + TS + 2 - depth; cy = py + u; } else { cx = px - 2 + depth; cy = py + u; }
      x.moveTo(cx + rad, cy); x.arc(cx, cy, rad, 0, 6.3);
    }
    x.clip(); x.drawImage(img, px, py, TS, TS); x.restore();
  }
  function edgeBlend(x, px, py, side, color, size, alpha) {
    let g;
    if (side === 0) g = x.createLinearGradient(0, py, 0, py + size); else if (side === 1) g = x.createLinearGradient(px + TS, 0, px + TS - size, 0);
    else if (side === 2) g = x.createLinearGradient(0, py + TS, 0, py + TS - size); else g = x.createLinearGradient(px, 0, px + size, 0);
    g.addColorStop(0, U.rgba(color, alpha)); g.addColorStop(1, U.rgba(color, 0)); x.fillStyle = g;
    if (side === 0) x.fillRect(px, py, TS, size); else if (side === 1) x.fillRect(px + TS - size, py, size, TS); else if (side === 2) x.fillRect(px, py + TS - size, TS, size); else x.fillRect(px, py, size, TS);
  }
  function shadowFrom(x, map, mx, my, px, py) {
    const w = map.w;
    const solid = (a, b) => { if (a < 0 || b < 0 || a >= map.w || b >= map.h) return false; return map.blk[b * w + a] > 0; };
    // тінь зверху і зліва (світло з пн-зх)
    if (solid(mx, my - 1)) { const g = x.createLinearGradient(0, py, 0, py + 9); g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px, py, TS, 9); }
    if (solid(mx - 1, my)) { const g = x.createLinearGradient(px, 0, px + 7, 0); g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px, py, 7, TS); }
  }
  function drawRock(x, map, mx, my, i, px, py, v, blk) {
    const w = map.w;
    // Кам'яний масив зливається в єдину скелю; рельєф помітніший біля відкритих країв.
    x.drawImage(GFX.rockTex[v], px, py, TS, TS);
    if (GFX.rubble && (blk === 1 || blk === 6) && U.hash2(mx, my, 17) < 0.42) {
      const size = 12 + 18 * U.hash2(mx, my, 83);
      x.save();
      x.globalAlpha = 0.47;
      x.drawImage(GFX.rubble, px + (TS - size) * U.hash2(mx, my, 7), py + (TS - size) * 0.6, size, size);
      x.restore();
    }
    if (blk > 1 && blk !== 6 && (!RW.Fog || RW.Fog.seen(map, i))) {
      const col = D.blocks[blk].color; const rnd = U.rng(i * 7 + 3);
      for (let k = 0; k < 4; k++) {
        const ox = px + 5 + rnd() * 22, oy = py + 5 + rnd() * 22, r = 3 + rnd() * 3.5;
        x.fillStyle = col; x.beginPath(); x.moveTo(ox - r, oy); x.lineTo(ox - r * 0.2, oy - r); x.lineTo(ox + r, oy - r * 0.3); x.lineTo(ox + r * 0.6, oy + r); x.lineTo(ox - r * 0.5, oy + r * 0.8); x.closePath(); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(ox - r * 0.3, oy - r * 0.7, 2, 2);
        x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 0.8; x.stroke();
      }
    }
    const open = (a, b) => { if (a < 0 || b < 0 || a >= map.w || b >= map.h) return false; return map.blk[b * w + a] === 0; };
    if (open(mx, my - 1)) { x.fillStyle = 'rgba(224,211,185,0.20)'; x.fillRect(px, py, TS, 2); }
    if (open(mx - 1, my)) { x.fillStyle = 'rgba(232,220,197,0.12)'; x.fillRect(px, py, 2, TS); }
    if (open(mx + 1, my)) { x.fillStyle = 'rgba(0,0,0,0.23)'; x.fillRect(px + TS - 3, py, 3, TS); }
    if (open(mx, my + 1)) { x.fillStyle = 'rgba(0,0,0,0.42)'; x.fillRect(px, py + TS - 5, TS, 5); x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(px, py + TS - 8, TS, 3); }
  }
  // Повна інвалідація (зміна сезону, дахи): видимі чанки лишаються на екрані й оновлюються порціями за кадр, решта видаляється
  R.invalidateAll = function () {
    const v = R.view;
    for (const [key, ch] of Array.from(chunks.entries())) {
      const cy = (key / 64) | 0, cx = key % 64;
      if (v && cx >= v[0] && cx <= v[2] && cy >= v[1] && cy <= v[3]) ch.stale = true; else chunks.delete(key);
    }
  };
  function prefetchChunk(map, cx0, cy0, cx1, cy1) {
    const mx = (map.w - 1) >> 4, my = (map.h - 1) >> 4;
    for (let cy = Math.max(0, cy0 - 1); cy <= Math.min(my, cy1 + 1); cy++) for (let cx = Math.max(0, cx0 - 1); cx <= Math.min(mx, cx1 + 1); cx++) {
      if (cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1) continue;
      const key = cy * 64 + cx; if (chunks.has(key)) continue;
      buildChunk(map, cx, cy); map.dirtyChunks.delete(key); return;
    }
  }
  // Далекі від камери чанки (по 1 МБ відеопам'яті кожен) вивантажуються — при поверненні перебудовуються
  function evictChunks(cx0, cy0, cx1, cy1) {
    for (const key of Array.from(chunks.keys())) {
      const cy = (key / 64) | 0, cx = key % 64;
      if (cx < cx0 - 2 || cx > cx1 + 2 || cy < cy0 - 2 || cy > cy1 + 2) chunks.delete(key);
    }
  }

  // ---------------------------------------------------------------
  //  Ефекти
  // ---------------------------------------------------------------
  R.worldOver = []; R.screenOver = []; // хуки модулів: малювання у світі / на екрані
  const fx = R.fx = {};
  fx.text = (x, y, txt, color) => { if (texts.length > 80) texts.shift(); texts.push({ x: x + (Math.random() - 0.5) * 0.3, y, txt, color: color || '#fff', t: 0 }); };
  fx.blood = (x, y, dmg) => {
    const g = G(); if (!g) return; const n = Math.min(10, 2 + dmg * 0.3) | 0;
    for (let k = 0; k < n; k++) parts.push({ t: 'blood', x, y, vx: (Math.random() - 0.5) * 0.12, vy: (Math.random() - 0.5) * 0.12, life: 18 + Math.random() * 14, max: 30, s: 1.4 + Math.random() * 1.6, c: '#a01818' });
    if (g.map.decals.length > 260) g.map.decals.shift();
    g.map.decals.push({ x: x + (Math.random() - 0.5) * 0.6, y: y + (Math.random() - 0.5) * 0.6, r: 0.12 + Math.random() * 0.2 + dmg * 0.006, t: 'blood', a: 0.55 });
  };
  fx.spark = (x, y) => { for (let k = 0; k < 4; k++) parts.push({ t: 'spark', x, y, vx: (Math.random() - 0.5) * 0.18, vy: (Math.random() - 0.5) * 0.18 - 0.03, life: 10 + Math.random() * 8, max: 18, s: 1.5, c: '#ffd070' }); };
  fx.dust = (x, y, n) => { n = n || 4; for (let k = 0; k < n; k++) parts.push({ t: 'dust', x: x + (Math.random() - 0.5) * 0.6, y: y + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 0.04, vy: -Math.random() * 0.03, life: 30 + Math.random() * 20, max: 50, s: 4 + Math.random() * 6, c: '#b8a98a' }); };
  fx.steam = (x, y) => { parts.push({ t: 'dust', x, y, vx: 0, vy: -0.03, life: 24, max: 24, s: 5, c: '#dde8ee' }); };
  fx.smoke = (x, y, c) => { parts.push({ t: 'smoke', x: x + (Math.random() - 0.5) * 0.3, y, vx: (Math.random() - 0.3) * 0.02, vy: -0.035 - Math.random() * 0.02, life: 50 + Math.random() * 30, max: 80, s: 6 + Math.random() * 5, c: c || '#444' }); };
  fx.muzzle = (x, y, dx, dy, type) => { parts.push({ t: 'flash', x: x + dx * 0.5, y: y + dy * 0.5, vx: 0, vy: 0, life: 4, max: 4, s: type === 'arrow' ? 0 : 10, c: '#ffe9a0' }); if (type !== 'arrow') { G().flashLights = G().flashLights || []; G().flashLights.push({ x, y, t: 5 }); } };
  fx.swing = (x1, y1, x2, y2) => { parts.push({ t: 'swing', x: (x1 + x2) / 2, y: (y1 + y2) / 2, ang: Math.atan2(y2 - y1, x2 - x1), vx: 0, vy: 0, life: 7, max: 7, s: 1, c: '#fff' }); };
  fx.bolt = (x, y) => { parts.push({ t: 'bolt', x, y, vx: 0, vy: 0, life: 10, max: 10, s: 1, c: '#fff' }); R.shake = Math.max(R.shake, 6); };
  fx.ring = (x, y, r, c) => { rings.push({ x, y, r: 0.3, max: r, t: 0, c: c || '#ffd9a0' }); };
  fx.pod = (x, y) => { pods.push({ x, y, t: 0, dur: 90, cargo: true, wait: 0 }); };
  fx.podFall = (x, y, delay, cb, dur) => { pods.push({ x, y, t: -delay, dur: dur || 110, cb, big: true }); };

  function updateFx() {
    if (RW.FX2) RW.FX2.update();
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life--; p.x += p.vx; p.y += p.vy;
      if (p.t === 'dust' || p.t === 'smoke') { p.s += 0.1; }
      if (p.t === 'spark') p.vy += 0.004;
      if (p.life <= 0) parts.splice(i, 1);
    }
    for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.t++; t.y -= 0.014; if (t.t > 55) texts.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t++; r.r += (r.max - r.r) * 0.12; if (r.t > 28) rings.splice(i, 1); }
    for (let i = pods.length - 1; i >= 0; i--) {
      const p = pods[i]; p.t++;
      if (p.t === p.dur) {
        fx.dust(p.x, p.y, p.big ? 22 : 8); fx.ring(p.x, p.y, p.big ? 4.2 : 2); R.shake = Math.max(R.shake, p.big ? 14 : 6);
        if (RW.A) RW.A.sfx('crash');
        const g = G(); if (g && g.map && p.big) { g.map.decals.push({ x: p.x, y: p.y, r: 0.9, t: 'scorch', a: 0.42 }); for (let k = 0; k < 10; k++) parts.push({ t: 'spark', x: p.x, y: p.y, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, life: 20, max: 20, s: 2, c: '#ffb050' }); }
        if (p.cb) p.cb();
      }
      if (p.t > p.dur + (p.big ? 140 : 40)) pods.splice(i, 1);
    }
    if (R.shake > 0) R.shake = Math.max(0, R.shake - 0.6);
  }
  R.podsActive = () => pods.some(p => p.t < p.dur);

  // ---------------------------------------------------------------
  //  Основне малювання
  // ---------------------------------------------------------------
  const WSTY = [[], []]; for (let q = 0; q < 8; q++) { const a = (q + 0.5) / 8; WSTY[0].push('rgba(140,200,240,' + (0.05 + a * 0.1).toFixed(3) + ')'); WSTY[1].push('rgba(255,255,255,' + (0.04 + a * 0.08).toFixed(3) + ')'); }
  const ZONE_COL = { stock: '#d8a040', grow: '#4aa84a', pen: '#c88a5a', dump: '#9a8a7a' };
  const ENTS = [], SEEN = new Set();
  R.dbgInfo = function () { return { chunksCached: chunks.size, particles: parts.length, floatTexts: texts.length, rings: rings.length, lite: !!R.lite, groundCache: !!gc, canvasPx: canvas ? canvas.width + 'x' + canvas.height : '', zoom: +R.cam.zoom.toFixed(2) }; };
  R.draw = function () { const t0 = performance.now(); drawFrame(); R.drawMs += (performance.now() - t0 - R.drawMs) * 0.25; };
  // Малює всі вже побудовані чанки навколо екрана (з запасом M) в окреме полотно, початок координат — ціле число пікселів пристрою
  function buildGroundCache(map, cam, cz, ox, oy) {
    const cw0 = canvas.width, ch0 = canvas.height, M = Math.round(Math.max(160, 450 * dpr));
    if (!gc) { gc = { cv: document.createElement('canvas') }; gc.cx = gc.cv.getContext('2d', { alpha: false }); gc.inc = new Map(); }
    if (gc.cv.width !== cw0 + 2 * M || gc.cv.height !== ch0 + 2 * M) { gc.cv.width = cw0 + 2 * M; gc.cv.height = ch0 + 2 * M; }
    const x = gc.cx, zs = cz * dpr, ox0 = Math.round(ox * dpr), oy0 = Math.round(oy * dpr);
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#0c1014'; x.fillRect(0, 0, gc.cv.width, gc.cv.height);
    x.setTransform(zs, 0, 0, zs, ox0 + M, oy0 + M); x.imageSmoothingEnabled = true;
    const CS = 16 * TS, wx0 = (-ox0 - M) / zs, wy0 = (-oy0 - M) / zs, wx1 = (gc.cv.width - ox0 - M) / zs, wy1 = (gc.cv.height - oy0 - M) / zs;
    const cx0 = Math.max(0, Math.floor(wx0 / CS)), cy0 = Math.max(0, Math.floor(wy0 / CS)), cx1 = Math.min((map.w - 1) >> 4, Math.floor(wx1 / CS)), cy1 = Math.min((map.h - 1) >> 4, Math.floor(wy1 / CS));
    gc.inc.clear();
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const ch = chunks.get(cy * 64 + cx); if (!ch) continue;
      x.drawImage(ch.c, cx * CS, cy * CS, CS, CS); gc.inc.set(cy * 64 + cx, ch.v);
    }
    gc.zoom = cz; gc.dpr = dpr; gc.cw = cw0; gc.ch = ch0; gc.M = M; gc.ox0 = ox0; gc.oy0 = oy0;
  }
  function drawFrame() {
    const g = G(); if (!ctx) return;
    R.time++;
    const now = performance.now(); R.stats.frames++; if (now - R.stats.last > 1000) { R.stats.fps = R.stats.frames; R.stats.frames = 0; R.stats.last = now; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!g || !g.map) { ctx.fillStyle = '#05080c'; ctx.fillRect(0, 0, W, H); return; }
    const PF = RW.Perf, OFF = PF.off; PF.m('draw:підготовка'); updateFx(); PF.m('draw:частинки (оновлення)');
    const map = g.map, cam = R.cam, z = cam.zoom * TS; const S = RW.S.gfx;
    ctx.fillStyle = '#0c1014'; ctx.fillRect(0, 0, W, H);
    // тремтіння
    let shx = 0, shy = 0; if (R.shake > 0) { shx = (Math.random() - 0.5) * R.shake * 1.6; shy = (Math.random() - 0.5) * R.shake * 1.6; }
    const ox = W / 2 - cam.x * z + shx, oy = H / 2 - cam.y * z + shy;
    ctx.save(); ctx.translate(ox, oy); ctx.scale(cam.zoom, cam.zoom);
    const x0 = Math.max(0, Math.floor((-ox / z))), y0 = Math.max(0, Math.floor((-oy / z)));
    const x1 = Math.min(map.w - 1, Math.ceil((W - ox) / z)), y1 = Math.min(map.h - 1, Math.ceil((H - oy) / z));
    ctx.imageSmoothingEnabled = true;
    // чанки
    const tChunks = performance.now(); let staleBuilt = 0, newBuilt = 0;
    R.view = [x0 >> 4, y0 >> 4, x1 >> 4, y1 >> 4];
    // кеш землі: лише коли віддалено (чанки стискаються) і масштаб стабільний
    const cz = cam.zoom; R.zStable = cz === R.zLast ? (R.zStable || 0) + 1 : 0; R.zLast = cz;
    const useGc = cz < 0.95 && R.zStable > 6 && !R.noGroundCache;
    let gcOk = useGc && gc && gc.zoom === cz && gc.dpr === dpr && gc.cw === canvas.width && gc.ch === canvas.height;
    const ddx = gcOk ? Math.round(ox * dpr - gc.ox0) : 0, ddy = gcOk ? Math.round(oy * dpr - gc.oy0) : 0;
    if (gcOk && (Math.abs(ddx) > gc.M || Math.abs(ddy) > gc.M)) gcOk = false;
    for (let cy = y0 >> 4; cy <= y1 >> 4; cy++) for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) {
      const key = cy * 64 + cx; let ch = chunks.get(key);
      if (!ch || map.dirtyChunks.has(key)) {
        if (newBuilt >= 4 && !ch) { gcOk = false; continue; } // не будуємо багато чанків за один кадр — без фризів при віддаленні
        buildChunk(map, cx, cy); newBuilt++; map.dirtyChunks.delete(key); ch = chunks.get(key);
      }
      else if (ch.stale && (staleBuilt === 0 || performance.now() - tChunks < 5)) { buildChunk(map, cx, cy); staleBuilt++; }
      if (gcOk && gc.inc.get(key) !== ch.v) gcOk = false;
      if (!useGc) ctx.drawImage(ch.c, cx * 16 * TS, cy * 16 * TS, 16 * TS, 16 * TS);
    }
    if (useGc) {
      if (!gcOk) buildGroundCache(map, cam, cz, ox, oy);
      const g2 = gc; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(g2.cv, (gcOk ? ddx : 0) - g2.M, (gcOk ? ddy : 0) - g2.M); ctx.restore();
    }
    if (map.allDirty) map.allDirty = false;
    // попередня побудова сусідніх чанків (по одному за кадр, лише коли кадр легкий) — прокрутка без підвисань
    if (!staleBuilt && R.drawMs < 9 && (R.time % 3) === 0 && performance.now() - tChunks < 4) prefetchChunk(map, x0 >> 4, y0 >> 4, x1 >> 4, y1 >> 4);
    if (chunks.size > 30 && (R.time & 127) === 0) evictChunks(x0 >> 4, y0 >> 4, x1 >> 4, y1 >> 4);
    ctx.imageSmoothingEnabled = true; PF.m(useGc ? 'draw:земля (кеш)' : 'draw:земля (чанки)');
    // вода анімація
    const tm = R.time * 0.04;
    ctx.lineWidth = 1;
    if (!R.lite) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * map.w + x; const t = map.terrain[i];
      if (t <= 1 && map.blk[i] === 0) {
        const a = (Math.sin(tm + x * 1.3 + y * 0.7) + 1) * 0.5; const q = (a * 7.99) | 0;
        const rx = x * TS + 13 + Math.sin(tm * .6 + y) * 5;
        const ry = y * TS + 8 + a * 8;
        ctx.strokeStyle = WSTY[t][q];
        ctx.beginPath();
        ctx.moveTo(rx - 8, ry);
        ctx.bezierCurveTo(rx - 2, ry - a * 4, rx + 3, ry + 3, rx + 10, ry - 1);
        if (map.groundVar[i] & 1) {
          ctx.moveTo(rx - 1, ry + 6);
          ctx.quadraticCurveTo(rx + 5, ry + 4, rx + 9, ry + 5);
        }
        ctx.stroke();
      }
    }
    PF.m('draw:вода');
    // сніг
    if (g.snow > 0.02) {
      ctx.fillStyle = 'rgba(240,246,252,' + (g.snow * 0.62).toFixed(3) + ')';
      for (let y = y0; y <= y1; y++) { let rs = -1; for (let x = x0; x <= x1 + 1; x++) {
        let ok = false; if (x <= x1) { const i = y * map.w + x; ok = !(map.blk[i] || map.terrain[i] <= 1 || map.isRoofed(i) || map.floor[i]); }
        if (ok) { if (rs < 0) rs = x; } else if (rs >= 0) { ctx.fillRect(rs * TS, y * TS, (x - rs) * TS, TS); rs = -1; }
      } }
    }
    PF.m('draw:сніг');
    // декалі
    for (const d of map.decals) {
      if (d.x < x0 - 2 || d.x > x1 + 2 || d.y < y0 - 2 || d.y > y1 + 2) continue;
      if (d.t === 'blood') { ctx.fillStyle = 'rgba(120,16,16,' + d.a.toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(d.x * TS, d.y * TS, d.r * TS, d.r * TS * 0.75, 0, 0, 6.3); ctx.fill(); d.a -= 0.00004; }
      else { const gr = ctx.createRadialGradient(d.x * TS, d.y * TS, 2, d.x * TS, d.y * TS, d.r * TS); gr.addColorStop(0, 'rgba(20,14,10,' + d.a + ')'); gr.addColorStop(1, 'rgba(20,14,10,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(d.x * TS, d.y * TS, d.r * TS, 0, 6.3); ctx.fill(); }
    }
    if (map.decals.length && map.decals[0].a < 0.02) map.decals.shift();
    PF.m('draw:декалі');
    // зони
    if (RW.Storage) RW.Storage.draw(ctx, TS, map, x0, y0, x1, y1, ZONE_COL, R.time); else for (const zn of map.zones) {
      const col = ZONE_COL[zn.type]; ctx.fillStyle = U.rgba(col, 0.2); ctx.strokeStyle = U.rgba(col, 0.55); ctx.lineWidth = 1;
      for (const i of zn.cells) { const x = i % map.w, y = (i / map.w) | 0; if (x < x0 || x > x1 || y < y0 || y > y1) continue; ctx.fillRect(x * TS, y * TS, TS, TS); ctx.strokeRect(x * TS + 0.5, y * TS + 0.5, TS - 1, TS - 1); }
    }
    PF.m('draw:зони');
    // предмети
    if (!OFF.items) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const arr = map.items.get(y * map.w + x); if (!arr) continue;
      for (const it of arr) {
        if (it.def === 'corpse' && it.data && it.data.look && map.bld[it.i] && map.bld[it.i].def.bed) continue;
        const corpse = (it.def === 'corpse' || it.def === 'corpse_animal') ? corpseSprite(it) : null;
        const ic = corpse || GFX.itemIcon(it.def); const n = it.n; const st = D.items[it.def].stack;
        const layers = st > 1 ? Math.min(3, 1 + (n > st * 0.33 ? 1 : 0) + (n > st * 0.7 ? 1 : 0)) : 1;
        const hh = U.hash2(x, y, 41), hh2 = U.hash2(y, x, 42);
        if (corpse) { ctx.drawImage(corpse, x * TS + 1, y * TS + 1, 30, 30); }
        else if (GFX.hasDetailedItem(it.def)) { const size = 21; ctx.drawImage(ic, x * TS + 5.5 + (hh - 0.5) * 2, y * TS + 5.5 + (hh2 - 0.5) * 2, size, size); }
        else { const IS = 21; for (let l = 0; l < layers; l++) ctx.drawImage(ic, x * TS + 5.5 + (hh - 0.5) * 5 - l * 1.2, y * TS + 5 + (hh2 - 0.5) * 4 - l * 2.2, IS, IS); }
        if (it.forbid) { const bx = x * TS + 7, by = y * TS + 7; ctx.fillStyle = 'rgba(20,10,10,.75)'; ctx.beginPath(); ctx.arc(bx, by, 5.2, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx - 2.4, by - 2.4); ctx.lineTo(bx + 2.4, by + 2.4); ctx.moveTo(bx + 2.4, by - 2.4); ctx.lineTo(bx - 2.4, by + 2.4); ctx.stroke(); }
      }
    }
    PF.m('draw:предмети');
    // будівлі та рослини
    const ents = ENTS; ents.length = 0;
    const seen = SEEN; seen.clear();
    if (!OFF.bld) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * map.w + x;
      const pl = map.plant[i];
      if (pl) {
        const pd = D.plants[pl.def];
        if (pd.tree) ents.push({ y: y + 0.9, k: 't', pl, x, yy: y });
        else { const sp = GFX.plantSprite(pl.def, pl.growth, pl.hp); ctx.drawImage(sp, x * TS, y * TS, TS, TS); if (pl.blight) { ctx.fillStyle = 'rgba(60,40,20,0.45)'; ctx.fillRect(x * TS, y * TS, TS, TS); } if (map.desig.get(i) === 'harvest') drawDesig(x, y, 'harvest'); }
      }
      const b = map.bld[i];
      if (b && !seen.has(b)) { seen.add(b); if (b.def.wallSeal) drawWall(map, { ...b, key: 'wall_steel' }); if (b.def.wall) drawWall(map, b); else if (b.def.door) drawDoor(map, b); else if (b.def.pass === 0 && b.def.turret || b.def.solar || b.def.wood_gen || b.def.id === 'ship_engine' || b.def.wreck) ents.push({ y: b.y + b.h - 0.2, k: 'b', b }); else drawBuilding(b, g); }
      if (map.wires[i] && RW.Wiring) RW.Wiring.draw(ctx, map.wires[i], g);
      const bp = map.bp[i];
      if (bp && !seen.has(bp)) { seen.add(bp); drawBlueprint(bp, map); }
    }
    for (const [i, t] of map.desig) { const x = i % map.w, y = (i / map.w) | 0; if (x < x0 || x > x1 || y < y0 || y > y1) continue; if (t === 'chop' && map.plant[i]) { if (!D.plants[map.plant[i].def].tree) drawDesig(x, y, 'chop'); } else if (t === 'mine') drawDesig(x, y, 'mine'); }
    for (const b of map.buildings) { if (b.decon && b.x >= x0 - 2 && b.x <= x1 + 2 && b.y >= y0 - 2 && b.y <= y1 + 2) drawDesig(b.x, b.y, 'decon'); }
    PF.m('draw:збір будівель/рослин');
    if (!OFF.items) for (const [i, arr] of map.items) {
      const bed = map.bld[i]; if (!bed || !bed.def.bed || bed.x < x0 || bed.x > x1 || bed.y < y0 || bed.y > y1) continue;
      for (const it of arr) if (it.def === 'corpse' && it.data && it.data.look) ents.push({ y: bed.y + 0.6, k: 'c', it, bed });
    }
    // істоти
    if (!OFF.pawns) for (const p of g.pawns) { if (p.hidden || p.x < x0 - 2 || p.x > x1 + 2 || p.y < y0 - 2 || p.y > y1 + 2) continue; ents.push({ y: p.y, k: 'p', p }); }
    if (!OFF.animals) for (const a of g.animals) { if (a.x < x0 - 2 || a.x > x1 + 2 || a.y < y0 - 2 || a.y > y1 + 2) continue; ents.push({ y: a.y, k: 'a', a }); }
    ents.sort((a, b) => a.y - b.y); PF.m('draw:сортування');
    for (const e of ents) {
      if (PF.on) { const t0 = performance.now(); drawEnt(e); PF.mm('  ↳ малювання: '+({t:'дерева',b:'будівлі',p:'люди',a:'тварини'}[e.k]||e.k), performance.now() - t0); continue; }
      drawEnt(e);
    }
    function drawEnt(e) {
      if (e.k === 't') { const pl = e.pl; const spr = GFX.treeSprites[pl.def][pl.v % 3]; const sz = D.plants[pl.def].size; const wv = Math.sin(tm * 0.7 + pl.x * 0.5 + pl.y) * 0.6; ctx.drawImage(spr, e.x * TS + 16 - 32 * sz + wv * 0.35, e.yy * TS + 30 - 52 * sz, 64 * sz, 72 * sz); if (map.desig.get(pl.y * map.w + pl.x) === 'chop') drawDesig(e.x, e.yy, 'chop'); }
      else if (e.k === 'b') drawBuilding(e.b, g);
      else if (e.k === 'p') drawPawnEnt(e.p, g, ctx);
      else if (e.k === 'c') {
        const data = e.it.data, bed = e.bed;
        GFX.drawPawn(ctx, { id: data.who || 1, look: data.look, gender: data.gender, faction: data.faction, face: 0, dead: true, inBed: true, bedDef: bed.def.bed, bedRot: bed.w > bed.h ? Math.PI / 2 : 0, equip: {} }, (bed.x + bed.w / 2) * TS, (bed.y + bed.h / 2) * TS, 0.85, { hideWeapon: true });
      }
      else if (e.k === 'a') drawAnimalEnt(e.a, g);
    }
    PF.m('draw:істоти+дерева+будівлі (всього)');
    // позначки «рубати» — маленька сокирка над деревом (малюється поверх крон)
    for (const [i, t] of map.desig) { if (t !== 'chop' || !map.plant[i]) continue; const x = i % map.w, y = (i / map.w) | 0; if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue; drawAxe(x * TS + 16, y * TS + 2 + Math.sin(R.time * 0.08 + x * 1.7 + y) * 1.3); }
    PF.m('draw:позначки');
    // вогонь
    for (const f of map.fires.values()) {
      if (f.x < x0 - 1 || f.x > x1 + 1 || f.y < y0 - 1 || f.y > y1 + 1) continue;
      drawFire(f);
      if (Math.random() < 0.18 * f.int) fx.smoke(f.x + 0.5, f.y + 0.3);
    }
    PF.m('draw:вогонь');
    // снаряди
    for (const b of g.projectiles) {
      ctx.save(); ctx.translate(b.x * TS, b.y * TS); ctx.rotate(Math.atan2(b.vy, b.vx));
      if (b.type === 'arrow') { ctx.fillStyle = '#7a5a2a'; ctx.fillRect(-7, -0.7, 12, 1.4); ctx.fillStyle = '#ddd'; ctx.fillRect(5, -1.2, 3, 2.4); ctx.fillStyle = '#c33'; ctx.fillRect(-7, -1.6, 3, 3.2); }
      else { ctx.fillStyle = 'rgba(255,230,140,0.5)'; ctx.fillRect(-12, -0.9, 12, 1.8); ctx.fillStyle = '#fff3b0'; ctx.fillRect(-4, -1.2, 7, 2.4); }
      ctx.restore();
    }
    PF.m('draw:снаряди');
    // частинки
    if (!R.viewG && !OFF.fx) for (const p of parts) {
      const a = p.life / p.max;
      if (p.t === 'swing') { ctx.save(); ctx.translate(p.x * TS, p.y * TS); ctx.rotate(p.ang); ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 9, -0.9 + (1 - a) * 1.8, -0.2 + (1 - a) * 1.8); ctx.stroke(); ctx.restore(); continue; }
      if (p.t === 'bolt') { ctx.strokeStyle = 'rgba(220,235,255,' + a.toFixed(2) + ')'; ctx.lineWidth = 3; ctx.beginPath(); let bx = p.x * TS + 10, by = p.y * TS - 400; ctx.moveTo(bx, by); while (by < p.y * TS) { by += 30; bx += (Math.random() - 0.5) * 36; ctx.lineTo(bx, by); } ctx.stroke(); continue; }
      ctx.globalAlpha = Math.min(1, a * (p.t === 'smoke' ? 0.55 : p.t === 'dust' ? 0.5 : 1));
      ctx.fillStyle = p.c;
      if (p.t === 'flash') { ctx.beginPath(); ctx.arc(p.x * TS, p.y * TS, p.s * a, 0, 6.3); ctx.fill(); }
      else if (p.t === 'dust' || p.t === 'smoke') { ctx.beginPath(); ctx.arc(p.x * TS, p.y * TS, p.s, 0, 6.3); ctx.fill(); }
      else ctx.fillRect(p.x * TS, p.y * TS, p.s, p.s);
      ctx.globalAlpha = 1;
    }
    if (!R.viewG) for (const r of rings) { ctx.strokeStyle = U.rgba(r.c, 1 - r.t / 28); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(r.x * TS, r.y * TS, r.r * TS, 0, 6.3); ctx.stroke(); }
    PF.m('draw:частинки');
    if (RW.Farming) RW.Farming.draw(ctx, TS, map, x0, y0, x1, y1, R.time);
    if (RW.Cooking) RW.Cooking.drawItems(ctx, TS, map, x0, y0, x1, y1, R.time);
    if (RW.Quality) { RW.Quality.drawItems(ctx, TS, map, x0, y0, x1, y1, R.time); RW.Quality.drawBuildings(ctx, TS, map, R.time); }
    if (RW.Disasters && !R.viewG) RW.Disasters.drawMeteors(ctx, TS, R.time);
    if (RW.Husbandry && !R.viewG) RW.Husbandry.drawOverlay(ctx, TS, R.time);
    if (RW.Prisoners && !R.viewG) RW.Prisoners.drawOverlay(ctx, TS, R.time);
    PF.m('draw:модулі (ферми/кухня/якість…)');
    if (RW.Layers) RW.Layers.draw(ctx, TS, map, x0, y0, x1, y1, R.time); PF.m('draw:Layers');
    if (!R.viewG && !OFF.hooks) for (let hi = 0; hi < R.worldOver.length; hi++) { const f = R.worldOver[hi]; try { f(ctx, TS, map, x0, y0, x1, y1, R.time); } catch (e) { console.error(e); } PF.m('draw:ефект #' + hi + ' ' + (f.pfName || f.name || '')); }
    if (RW.Traders && !R.viewG) RW.Traders.draw(ctx, TS, R.time);
    if (RW.Rel && !R.viewG) RW.Rel.drawParty(ctx, TS, R.time);
    if (RW.FX2 && !R.viewG) RW.FX2.draw(ctx, TS);
    PF.m('draw:Traders/FX2/свято');
    // капсули
    if (!R.viewG) for (const p of pods) drawPod(p);
    if (R.cutDraw && !R.viewG) R.cutDraw(ctx, TS);
    ctx.restore();

    PF.m('draw:капсули/ctx.restore');
    // освітлення
    if (S.lighting && !OFF.lighting) drawLighting(g, map, x0, y0, x1, y1, ox, oy, z);
    PF.m('draw:освітлення');
    // погода
    if (!OFF.weather) drawWeather(g); PF.m('draw:погода');
    if (RW.Disasters && !R.viewG) RW.Disasters.drawScreen(ctx, W, H);
    if (!R.viewG && !OFF.hooks) for (let hi = 0; hi < R.screenOver.length; hi++) { const f = R.screenOver[hi]; try { f(ctx, W, H, R.time); } catch (e) { console.error(e); } PF.m('draw:екранний ефект #' + hi + ' ' + (f.pfName || f.name || '')); }
    // оверлей UI у світових координатах
    ctx.save(); ctx.translate(ox, oy); ctx.scale(cam.zoom, cam.zoom);
    if (RW.UI && RW.UI.drawWorldOverlay && !R.viewG) RW.UI.drawWorldOverlay(ctx);
    // плаваючий текст
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 11px sans-serif';
    if (!R.viewG) for (const t of texts) { const a = 1 - t.t / 55; ctx.globalAlpha = Math.min(1, a * 1.6); ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(t.txt, t.x * TS + 1, t.y * TS + 1); ctx.fillStyle = t.color; ctx.fillText(t.txt, t.x * TS, t.y * TS); }
    ctx.globalAlpha = 1;
    ctx.restore();
    PF.m('draw:UI-оверлей/текст');
    // спалах блискавки
    if (g.flash > 0) { ctx.fillStyle = 'rgba(230,240,255,' + (g.flash / 12 * 0.5).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); g.flash--; }
  }

  // ---------------------------------------------------------------
  //  Окремі елементи
  // ---------------------------------------------------------------
  function drawAxe(cx, cy) {
    ctx.fillStyle = 'rgba(18,14,9,0.82)'; ctx.strokeStyle = '#ffc46a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, 8.5, 0, 6.3); ctx.fill(); ctx.stroke();
    ctx.lineCap = 'round'; ctx.strokeStyle = '#d9a066'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 4.2, cy + 4.6); ctx.lineTo(cx + 2.4, cy - 3.2); ctx.stroke();
    ctx.fillStyle = '#e4eaf1'; ctx.strokeStyle = '#6f7c8b'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(cx + 0.6, cy - 6); ctx.lineTo(cx + 6, cy - 3.6); ctx.lineTo(cx + 4.6, cy + 1.4); ctx.lineTo(cx + 2, cy - 1.2); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  function drawDesig(x, y, t) {
    const px = x * TS, py = y * TS;
    if (t === 'mine') {
      const g=G(), i=y*g.map.w+x, work=g.mineProg?.get(i);
      if (work && g.map.blk[i]) {
        const progress=Math.min(1,work/D.blocks[g.map.blk[i]].hp);
        ctx.save(); ctx.translate(px+16,py+16);
        ctx.rotate(U.hash2(x,y,29)*Math.PI);
        const cracks=new Path2D();
        for(let k=0;k<2+Math.floor(progress*5);k++){
          const a=k*2.4, dx=Math.cos(a), dy=Math.sin(a);
          cracks.moveTo(0,0);cracks.lineTo(dx*4-dy,dy*4+dx);cracks.lineTo(dx*6+dy,dy*6-dx);
          cracks.lineTo(dx*(6+progress*9),dy*(6+progress*9));
        }
        ctx.lineWidth=1.5;ctx.strokeStyle='#181923';ctx.stroke(cracks);
        ctx.translate(.7,.7);ctx.lineWidth=.5;ctx.strokeStyle='#ecd8aa';ctx.stroke(cracks);
        ctx.restore();
      }
    }
    if (t === 'mine') { ctx.fillStyle = 'rgba(80,200,255,0.28)'; ctx.fillRect(px, py, TS, TS); ctx.strokeStyle = '#6fd4ff'; ctx.lineWidth = 1.5; ctx.strokeRect(px + 2, py + 2, TS - 4, TS - 4); ctx.beginPath(); ctx.moveTo(px + 8, py + 24); ctx.lineTo(px + 24, py + 8); ctx.moveTo(px + 20, py + 6); ctx.lineTo(px + 26, py + 12); ctx.stroke(); }
    else if (t === 'chop') { ctx.strokeStyle = '#ffc46a'; ctx.lineWidth = 1.6; ctx.strokeRect(px + 3, py + 3, TS - 6, TS - 6); ctx.fillStyle = 'rgba(255,196,106,0.15)'; ctx.fillRect(px, py, TS, TS); ctx.beginPath(); ctx.moveTo(px + 9, py + 23); ctx.lineTo(px + 23, py + 9); ctx.moveTo(px + 23, py + 23); ctx.lineTo(px + 9, py + 9); ctx.stroke(); }
    else if (t === 'harvest') { ctx.strokeStyle = '#9aff7a'; ctx.lineWidth = 1.4; ctx.strokeRect(px + 3, py + 3, TS - 6, TS - 6); ctx.beginPath(); ctx.moveTo(px + 10, py + 16); ctx.lineTo(px + 15, py + 22); ctx.lineTo(px + 24, py + 9); ctx.stroke(); }
    else if (t === 'decon') { ctx.strokeStyle = '#ff6a5a'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(px + 8, py + 8); ctx.lineTo(px + 24, py + 24); ctx.moveTo(px + 24, py + 8); ctx.lineTo(px + 8, py + 24); ctx.stroke(); }
  }
  function wallLike(map, x, y) {
    if (!map.inb(x, y)) return true; const i = y * map.w + x; if (map.blk[i] > 0) return true;
    const b = map.bld[i]; return !!(b && (b.def.wall || b.def.wallSeal || b.def.door));
  }
  // Тонка стіна займає середину клітини: підводимо сусідню підлогу до її краю.
  function floorUnderWall(map, b) {
    const x = b.x, y = b.y, px = x * TS, py = y * TS;
    const sides = [[0,-1,0,0,TS,8],[1,0,24,0,8,TS],[0,1,0,24,TS,8],[-1,0,0,0,8,TS]];
    for (const [dx,dy,rx,ry,rw,rh] of sides) {
      const nx = x + dx, ny = y + dy; if (!map.inb(nx, ny)) continue;
      const i = ny * map.w + nx, bp = map.bp[i];
      const f = map.floor[i], planned = !f && bp && D.bld[bp.def] && D.bld[bp.def].floor ? D.FLOORS.indexOf(bp.def) : 0;
      const type = f || planned; if (!type || !GFX.floorTex[type]) continue;
      const v = map.groundVar[i] & 3;
      ctx.save(); ctx.beginPath(); ctx.rect(px + rx, py + ry, rw, rh); ctx.clip();
      ctx.globalAlpha = planned ? 0.5 : 1; ctx.drawImage(GFX.floorTex[type][v], px, py, TS, TS);
      if (planned) { ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(70,150,255,0.22)'; ctx.fillRect(px + rx, py + ry, rw, rh); }
      ctx.restore();
    }
    for (const [dx,dy,rx,ry] of [[-1,-1,0,0],[1,-1,24,0],[-1,1,0,24],[1,1,24,24]]) {
      const nx = x + dx, ny = y + dy; if (!map.inb(nx, ny) || !wallLike(map, x + dx, y) || !wallLike(map, x, y + dy)) continue;
      const i = ny * map.w + nx, bp = map.bp[i], f = map.floor[i], planned = !f && bp && D.bld[bp.def] && D.bld[bp.def].floor ? D.FLOORS.indexOf(bp.def) : 0, type = f || planned;
      if (!type || !GFX.floorTex[type]) continue;
      ctx.save(); ctx.beginPath(); ctx.rect(px + rx, py + ry, 8, 8); ctx.clip(); ctx.globalAlpha = planned ? 0.5 : 1; ctx.drawImage(GFX.floorTex[type][map.groundVar[i] & 3], px, py, TS, TS); ctx.restore();
    }
  }
  function drawWall(map, b) {
    const x = b.x, y = b.y; let m = 0;
    if (wallLike(map, x, y - 1)) m |= 1; if (wallLike(map, x + 1, y)) m |= 2; if (wallLike(map, x, y + 1)) m |= 4; if (wallLike(map, x - 1, y)) m |= 8;
    floorUnderWall(map, b);
    // Стіни не відкидають окремі тіні для кожної клітинки.
    ctx.drawImage(GFX.wallSprite(b.key, m), x * TS, y * TS, TS, TS);
    if (b.def.conduit && RW.Wiring) RW.Wiring.draw(ctx, b, RW.G);
    if (b.hp < b.maxhp * 0.6) { ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x * TS + 12, y * TS + 9); ctx.lineTo(x * TS + 16, y * TS + 15); ctx.lineTo(x * TS + 14, y * TS + 22); ctx.stroke(); }
  }
  function drawDoor(map, b) {
    const x = b.x, y = b.y; const horiz = wallLike(map, x - 1, y) && wallLike(map, x + 1, y) || !(wallLike(map, x, y - 1) && wallLike(map, x, y + 1));
    const dr = b.door || (b.door = { open: 0 }); const tgt = dr.open > 0 ? 1 : 0; dr.f = (dr.f || 0) + (tgt - (dr.f || 0)) * (tgt ? 0.3 : 0.14); if (Math.abs(dr.f - tgt) < 0.01) dr.f = tgt; const op = dr.f;
    const wk = b.key === 'door_steel' ? 'wall_steel' : 'wall_wood', m = horiz ? 10 : 5;
    floorUnderWall(map, b);
    // Стіни не відкидають окремі тіні для кожної клітинки.
    ctx.drawImage(GFX.wallSprite(wk, m), x * TS, y * TS, TS, TS);
    // отвір: підлога в тіні
    ctx.fillStyle = 'rgba(24,18,12,0.6)'; if (horiz) ctx.fillRect(x * TS + 3, y * TS + 8, TS - 6, 16); else ctx.fillRect(x * TS + 8, y * TS + 3, 16, TS - 6);
    const spr = GFX.doorSprite(b.key, horiz); const sl = op * 21;
    ctx.save(); ctx.beginPath(); ctx.rect(x * TS, y * TS, TS, TS); ctx.clip();
    if (op < 0.98) { ctx.fillStyle = 'rgba(0,0,0,' + (0.28 * (1 - op)).toFixed(2) + ')'; if (horiz) ctx.fillRect(x * TS + 1 - sl + 1, y * TS + 12, TS, 14); else ctx.fillRect(x * TS + 12, y * TS + 1 - sl + 1, 14, TS); }
    if (horiz) ctx.drawImage(spr, x * TS - sl, y * TS, TS, TS); else ctx.drawImage(spr, x * TS, y * TS - sl, TS, TS);
    ctx.restore();
    // стійки рами
    ctx.fillStyle = b.key === 'door_steel' ? '#4a525a' : '#4a3420'; if (horiz) { ctx.fillRect(x * TS, y * TS + 7, 3, 18); ctx.fillRect(x * TS + TS - 3, y * TS + 7, 3, 18); } else { ctx.fillRect(x * TS + 7, y * TS, 18, 3); ctx.fillRect(x * TS + 7, y * TS + TS - 3, 18, 3); }
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; if (horiz) { ctx.fillRect(x * TS, y * TS + 7, 3, 1); ctx.fillRect(x * TS + TS - 3, y * TS + 7, 3, 1); } else { ctx.fillRect(x * TS + 7, y * TS, 1, 3); ctx.fillRect(x * TS + 7, y * TS + TS - 3, 1, 3); }
  }
  function drawBuilding(b, g) {
    if (b.def.conduit && RW.Wiring) { RW.Wiring.draw(ctx, b, g); return; }
    const spr = GFX.bldSprite(b.key, b.w, b.h); const px = b.x * TS, py = b.y * TS; const d = b.def; const t = R.time;
    GFX.drawSprite(ctx, spr, px, py);
    const cx = px + b.w * TS / 2, cy = py + b.h * TS / 2; const active = g.map.isActive(b) && (!d.climate || b.climateWatts > 5.1);
    if (d.drawX) d.drawX(ctx, b, px, py, t, g);
    if (d.id === 'campfire' || d.id === 'torch') {
      if (b.fuel > 0) { const fl = 1 + Math.sin(t * 0.4 + b.x) * 0.15; flame(cx, cy + (d.id === 'torch' ? -8 : 0), d.id === 'torch' ? 0.55 : 1, fl, b.x * 7); if (Math.random() < 0.05) fx.smoke(cx / TS, cy / TS - 0.3, '#555'); }
      else if (d.id === 'campfire') { ctx.fillStyle = 'rgba(30,20,10,0.5)'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 8, 4, 0, 0, 6.3); ctx.fill(); }
    } else if (d.id === 'heater' && active) { ctx.fillStyle = 'rgba(255,90,40,' + (0.35 + Math.sin(t * 0.2) * 0.1).toFixed(2) + ')'; ctx.fillRect(px + 7, py + 8, 18, 16); }
    else if (d.id === 'cooler' && active) { ctx.fillStyle = 'rgba(120,200,255,0.25)'; ctx.fillRect(px + 7, py + 8, 18, 16); }
    else if (d.id === 'tv' && active) { ctx.fillStyle = 'rgba(' + (80 + (t % 30) * 3) + ',140,255,0.35)'; ctx.fillRect(px + 5, py + 7, b.w * TS - 10, b.h * TS - 18); }
    else if (d.id === 'lamp' && active) { ctx.fillStyle = 'rgba(255,240,180,0.35)'; ctx.beginPath(); ctx.arc(px + 16, py + 14, 8, 0, 6.3); ctx.fill(); }
    else if (d.id === 'wood_gen' && b.fuel > 0) { ctx.fillStyle = 'rgba(255,140,40,0.55)'; ctx.fillRect(px + 12, py + b.h * TS - 18, 8, 6); if (Math.random() < 0.08) fx.smoke(px / TS + 0.9, py / TS + 0.2, '#666'); }
    else if (d.id === 'stove' && b.working) { ctx.fillStyle = 'rgba(255,120,30,0.5)'; ctx.beginPath(); ctx.arc(px + 17, py + 13, 5, 0, 6.3); ctx.arc(px + 47, py + 13, 5, 0, 6.3); ctx.fill(); }
    else if (d.id === 'turret') { ctx.save(); ctx.translate(cx, cy); ctx.rotate(b.aimAt || 0); ctx.fillStyle = '#20262c'; ctx.fillRect(-2, -3, 18, 6); ctx.fillStyle = '#4a5560'; ctx.fillRect(-2, -3, 8, 6); if (b.flash > 0) { b.flash--; ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(19, 0, 6, 0, 6.3); ctx.fill(); } ctx.restore(); if (!b.on) { ctx.fillStyle = 'rgba(200,40,40,0.7)'; ctx.fillRect(cx - 3, cy - 3, 6, 6); } }
    else if (d.id === 'wind' && RW.Energy) RW.Energy.drawWind(ctx, b, px, py, t, g);
    else if (d.id === 'grow_stove' && RW.Energy) RW.Energy.drawStove(ctx, b, px, py, t, flame);
    else if (d.id === 'research_bench' && g.research.current && b.res) { ctx.fillStyle = 'rgba(80,255,255,0.3)'; ctx.fillRect(px + 8, py + 8, 26, 14); }
    else if (d.id === 'large_battery') { const fr = Math.max(0, Math.min(1, b.charge / d.battery)); ctx.fillStyle = '#172c34'; ctx.fillRect(px + 20, py + 46, 24, 2); ctx.fillStyle = '#68d4ae'; ctx.fillRect(px + 20, py + 46, 24 * fr, 2); }
    else if (d.id === 'battery') { const fr = d.battery ? b.charge / d.battery : 0; ctx.fillStyle = '#6f6'; ctx.fillRect(px + 8, py + 24, 16 * fr, 2); }
    if (d.bed && b.owner != null) { /* власник показується в UI */ }
    if (b.decon) { /* намальовано окремо */ }
    if (b.hp < b.maxhp * 0.85 && !d.wall) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(px + 2, py + b.h * TS - 5, b.w * TS - 4, 3); ctx.fillStyle = '#e44'; ctx.fillRect(px + 2, py + b.h * TS - 5, (b.w * TS - 4) * b.hp / b.maxhp, 3); }
    if (g.sel && g.sel.b === b) { /* ui */ }
  }
  function flame(cx, cy, s, fl, seed) {
    const t = R.time;
    for (let k = 0; k < 3; k++) {
      const ph = t * 0.35 + seed + k * 2.1; const h = (9 + Math.sin(ph) * 3 + k * 0) * s * fl; const w = (6 - k * 1.6) * s;
      ctx.fillStyle = ['rgba(255,110,20,0.9)', 'rgba(255,170,40,0.9)', 'rgba(255,240,150,0.95)'][k];
      ctx.beginPath(); ctx.moveTo(cx - w, cy + 3); ctx.quadraticCurveTo(cx - w * 0.6 + Math.sin(ph) * 2, cy - h * 0.5, cx + Math.sin(ph * 1.3), cy - h); ctx.quadraticCurveTo(cx + w * 0.6 + Math.sin(ph) * 2, cy - h * 0.5, cx + w, cy + 3); ctx.closePath(); ctx.fill();
    }
  }
  function drawFire(f) {
    const cx = f.x * TS + 16, cy = f.y * TS + 22; const s = 0.7 + f.int * 1.0;
    const gl = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24 * s); gl.addColorStop(0, 'rgba(255,150,40,0.35)'); gl.addColorStop(1, 'rgba(255,150,40,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, 24 * s, 0, 6.3); ctx.fill();
    for (let k = -1; k <= 1; k++) flame(cx + k * 6 * s, cy + Math.abs(k) * 2, s * (k === 0 ? 1.15 : 0.8), 1, f.x * 3 + k + f.y);
  }
  function drawBlueprint(bp, map) {
    const d = D.bld[bp.def]; const px = bp.x * TS, py = bp.y * TS; const prog = bp.total ? bp.work / bp.total : 0;
    ctx.globalAlpha = 0.5;
    if (d.floor) { const ft = GFX.floorTex[D.FLOORS.indexOf(bp.def)]; ctx.drawImage(ft[0], px, py, TS, TS); }
    else if (d.wall) ctx.drawImage(GFX.wallSprite(bp.def, 0), px, py, TS, TS);
    else if (d.door) ctx.drawImage(GFX.doorSprite(bp.def, true), px, py, TS, TS);
    else GFX.drawSprite(ctx, GFX.bldSprite(bp.def, bp.w, bp.h), px, py);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(70,150,255,0.22)'; ctx.fillRect(px, py, bp.w * TS, bp.h * TS);
    ctx.strokeStyle = bp.missing ? '#ff7050' : '#6ab0ff'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.strokeRect(px + 1, py + 1, bp.w * TS - 2, bp.h * TS - 2); ctx.setLineDash([]);
    if (prog > 0) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(px + 2, py + bp.h * TS - 6, bp.w * TS - 4, 4); ctx.fillStyle = '#8cf'; ctx.fillRect(px + 2, py + bp.h * TS - 6, (bp.w * TS - 4) * prog, 4); }
    if (bp.missing) { ctx.fillStyle = '#ff9a80'; ctx.font = '9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('нема: ' + D.items[bp.missing].name, px + bp.w * TS / 2, py + 10); }
  }
  function drawPawnEnt(p, g, c) {
    const px = p.x * TS, py = p.y * TS; const sel = g.sel && g.sel.p === p;
    // положення при сні — лежить у ліжку
    if (p.carriedBy?.carrying === p) return;
    if (p.hurtT > 0) p.hurtT--;
    let aim = null;
    const tgt = p.target || p.combatTarget || (p.job?.type === 'hunt' && p.job.target);
    if (tgt && !tgt.dead && (p.aim > 0 || p.cool > 0 || p.drafted || p.burstLeft > 0)) aim = Math.atan2(tgt.y - p.y, tgt.x - p.x);
    if (p.drafted && p.isColonist) { c.strokeStyle = 'rgba(255,90,70,0.8)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(px, py + 6, 11, 5, 0, 0, 6.3); c.stroke(); }
    if (p.faction === 'enemy') { c.strokeStyle = 'rgba(255,40,40,0.55)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(px, py + 6, 10, 4.5, 0, 0, 6.3); c.stroke(); }
    if (p.hurtT > 0) { c.save(); c.globalAlpha = 0.25; c.fillStyle = '#f33'; c.beginPath(); c.arc(px, py - 2, 11, 0, 6.3); c.fill(); c.restore(); }
    if (RW.Life && p.isColonist) RW.Life.auraUnder(c, p, px, py, R.time);
    const ks = (p.faction === 'colony' && p.age < 13) ? 0.76 : 1; // діти менші
    const bed = (p.inBed || p.sleeping) && g.map.bld[p.ty * g.map.w + p.tx];
    if (bed && bed.def.bed) p.bedRot = bed.w > bed.h ? Math.PI / 2 : 0;
    GFX.drawPawn(c, p, px, py + (1 - ks) * 9, bed && bed.def.bed ? ks * 0.85 : ks, { time: R.time, aimAngle: aim });
    if ((p.sleeping || p.inBed) && !p.dead && !p.carriedBy) { const bb = g.map.bld[Math.floor(p.y) * g.map.w + Math.floor(p.x)]; if (bb && bb.def.bed && bb.key !== 'sleeping_spot') { const breath = Math.sin(R.time * 0.06 + p.id) * 0.4; c.save(); c.fillStyle = bb.key === 'bed' ? '#78906d' : '#718c88'; c.beginPath(); c.roundRect ? c.roundRect(px - 4, py - 7 + breath, 13, 15, 2) : c.rect(px - 4, py - 7 + breath, 13, 15); c.fill(); c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(px - 3, py - 6 + breath, 2, 13); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.8; c.stroke(); c.restore(); } }
    if (p.drafted && p.aim > 0 && RW.Combat && R.cam.zoom > 0.65) {
      const w = RW.Combat.weaponOf(p);
      if (w.kind === 'ranged' && w.warmup) { const f = Math.min(1, p.aim / (w.warmup * p.tmul('warmup'))); c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(px - 10, py - 23, 20, 3); c.fillStyle = '#edc56b'; c.fillRect(px - 10, py - 23, 20 * f, 3); }
    }
    if (RW.Health && p.isColonist) RW.Health.bodyOverlay(c, p, px, py);
    if (RW.Life && p.isColonist) RW.Life.bubbleOver(c, p, px, py, R.time, R.cam.zoom);
    // мітки
    const zoom = R.cam.zoom;
    if (p.faction === 'colony' || p.isTrader) {
      if (zoom > 0.65) {
        const nm = p.name.nick; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; const tw = c.measureText(nm).width + 8;
        c.fillStyle = 'rgba(8,10,14,0.65)'; c.beginPath(); c.roundRect ? c.roundRect(px - tw / 2, py + 11, tw, 12, 5) : c.rect(px - tw / 2, py + 11, tw, 12); c.fill();
        c.fillStyle = p.faction === 'colony' ? (p.drafted ? '#ff9a80' : '#e8eef2') : '#e8c870'; c.textBaseline = 'middle'; c.fillText(nm, px, py + 17.5);
      }
    }
    if (p.downed && !p.dead) { c.fillStyle = '#e44'; c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; c.fillText('✚', px, py - 14); }
    if (p.sleeping) { c.fillStyle = '#9cf'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText('z' + (R.time % 90 < 45 ? 'Z' : 'z'), px + 8, py - 12 - (R.time % 45) * 0.12); }
    if (p.mental) { c.fillStyle = '#f66'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.fillText('!', px, py - 18 - Math.sin(R.time * 0.2) * 2); }
    if ((p.injuries.length || p.blood < 1) && p.faction === 'colony' && (zoom > 0.7)) { const f = Math.max(0, 1 - (p.pain || 0) - (1 - p.blood)); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(px - 9, py - 18, 18, 3); c.fillStyle = f > 0.55 ? '#6c4' : f > 0.3 ? '#ec4' : '#e44'; c.fillRect(px - 9, py - 18, 18 * f, 3); }
    if (p.faction === 'enemy' && (p.blood < 0.95 || p.injuries.length)) { c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(px - 9, py - 18, 18, 3); c.fillStyle = '#e44'; c.fillRect(px - 9, py - 18, 18 * Math.max(0, p.blood), 3); }
  }
  function drawAnimalEnt(a, g) {
    const px = a.x * TS, py = a.y * TS;
    GFX.drawAnimal(ctx, a, px, py, 1);
    if (a.hunt) { ctx.strokeStyle = '#ff9a40'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, 14, 0, 6.3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(px - 18, py); ctx.lineTo(px - 10, py); ctx.moveTo(px + 10, py); ctx.lineTo(px + 18, py); ctx.stroke(); }
    if (a.hostile || a.manhunt > 0) { ctx.fillStyle = '#f55'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', px, py - 14); }
    if (a.faction === 'colony' && R.cam.zoom > 0.7) { const nm = a.name || ''; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(8,10,14,0.6)'; const tw = ctx.measureText(nm).width + 6; ctx.fillRect(px - tw / 2, py + 9, tw, 10); ctx.fillStyle = '#cfe'; ctx.fillText(nm, px, py + 16); }
    if (a.hp < a.maxhp * 0.98 && !a.dead) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(px - 8, py - 14, 16, 2.5); ctx.fillStyle = '#e66'; ctx.fillRect(px - 8, py - 14, 16 * a.hp / a.maxhp, 2.5); }
  }
  function drawPod(p) {
    if (p.t < 0) return; const px = p.x * TS, py = p.y * TS; const k = U.clamp(p.t / p.dur, 0, 1);
    if (p.t >= p.dur) { // залишок диму
      if (p.t < p.dur + 90 && p.big && Math.random() < 0.3) fx.smoke(p.x, p.y - 0.3, '#333');
      return;
    }
    const e = k * k; const h = (1 - e) * 520;
    const sc = 0.6 + (1 - k) * 0.9;
    ctx.fillStyle = 'rgba(0,0,0,' + (0.15 + k * 0.25).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(px, py + 6, 18 * k + 4, 8 * k + 2, 0, 0, 6.3); ctx.fill();
    // полум'яний хвіст
    const gy = py - h; const gr = ctx.createLinearGradient(px, gy - 160, px, gy);
    gr.addColorStop(0, 'rgba(255,200,80,0)'); gr.addColorStop(0.6, 'rgba(255,140,40,0.7)'); gr.addColorStop(1, 'rgba(255,255,220,0.95)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(px - 12 * sc, gy); ctx.lineTo(px - 3, gy - 170 * sc); ctx.lineTo(px + 3, gy - 170 * sc); ctx.lineTo(px + 12 * sc, gy); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(px, gy); ctx.scale(sc, sc);
    if (p.cargo) { ctx.fillStyle = '#6a6a72'; ctx.fillRect(-9, -9, 18, 18); ctx.fillStyle = '#c8a040'; ctx.fillRect(-9, -2, 18, 4); }
    else {
      ctx.fillStyle = '#4a4a52'; ctx.beginPath(); ctx.ellipse(0, 0, 14, 17, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#8a8a94'; ctx.beginPath(); ctx.ellipse(-2, -3, 10, 12, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ff9a40'; ctx.beginPath(); ctx.ellipse(0, 7, 10, 6, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#222'; ctx.beginPath(); ctx.ellipse(2, -5, 5, 4, 0.4, 0, 6.3); ctx.fill();
    }
    ctx.restore();
    // іскри
    if (p.t % 2 === 0) parts.push({ t: 'spark', x: p.x + (Math.random() - 0.5) * 0.6, y: p.y - h / TS - 0.5, vx: 0, vy: 0.2, life: 14, max: 14, s: 2, c: '#ffcf70' });
  }

  // ---------------------------------------------------------------
  //  Освітлення
  // ---------------------------------------------------------------
  function drawLighting(g, map, x0, y0, x1, y1, ox, oy, z) {
    const sc = R.lite ? 0.16 : 0.25; const lw = Math.ceil(W * sc), lh = Math.ceil(H * sc);
    if (lc.width !== lw || lc.height !== lh) { lc.width = lw; lc.height = lh; }
    const dl = g.daylight;
    const wt = g.weather.type; const cloud = wt === 'storm' ? 0.14 : (wt === 'rain' ? 0.08 : (wt === 'cloudy' || wt === 'snow' || wt === 'fog' ? 0.04 : 0));
    const nightA = (1 - dl) * 0.7 + cloud * dl;
    // колір сутінок
    const dusk = Math.max(0, 1 - Math.abs(dl - 0.5) * 2) * (dl > 0.02 && dl < 0.98 ? 1 : 0);
    const r = Math.round(10 + dusk * 70), gg = Math.round(14 + dusk * 24), bb = Math.round(40 - dusk * 12);
    lctx.globalCompositeOperation = 'source-over'; lctx.clearRect(0, 0, lw, lh);
    const baseA = Math.min(0.8, nightA).toFixed(3); const baseCol = 'rgba(' + r + ',' + gg + ',' + bb + ',' + baseA + ')';
    lctx.fillStyle = baseCol; lctx.fillRect(0, 0, lw, lh);
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9; // межі «цікавої» області: поза нею шар однорідний
    const grow = (a0, b0, a1, b1) => { if (a0 < bx0) bx0 = a0; if (b0 < by0) by0 = b0; if (a1 > bx1) bx1 = a1; if (b1 > by1) by1 = b1; };
    // приміщення темніші вдень
    const tsz = z * sc;
    lctx.fillStyle = 'rgba(8,10,22,' + (0.26 * dl + 0.0).toFixed(3) + ')';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * map.w + x; if (map.isRoofed(i) && map.blk[i] === 0 && !(map.bld[i] && map.bld[i].def.wall)) { const rx = (x * z + ox) * sc, ry = (y * z + oy) * sc; lctx.fillRect(rx, ry, tsz + 0.6, tsz + 0.6); grow(rx, ry, rx + tsz + 0.6, ry + tsz + 0.6); } }
    // джерела світла
    lctx.globalCompositeOperation = 'destination-out';
    const clipRoom = (c, room, cx, cy, rr, scale) => {
      if (room < 0) return;
      c.beginPath();
      for (let y = Math.max(0, Math.floor(cy - rr)); y <= Math.min(map.h - 1, Math.ceil(cy + rr)); y++) for (let x = Math.max(0, Math.floor(cx - rr)); x <= Math.min(map.w - 1, Math.ceil(cx + rr)); x++) if (map.room[y * map.w + x] === room) c.rect((x * z + ox) * scale, (y * z + oy) * scale, z * scale + 0.1, z * scale + 0.1);
      c.clip();
    };
    const light = (cx, cy, rr, a, room = -1) => {
      const sx = (cx * z + ox) * sc, sy = (cy * z + oy) * sc, rad = rr * z * sc;
      if (sx + rad < 0 || sy + rad < 0 || sx - rad > lw || sy - rad > lh) return;
      grow(sx - rad, sy - rad, sx + rad, sy + rad);
      const gr = lctx.createRadialGradient(sx, sy, rad * 0.08, sx, sy, rad); gr.addColorStop(0, 'rgba(0,0,0,' + a.toFixed(2) + ')'); gr.addColorStop(0.55, 'rgba(0,0,0,' + (a * 0.55).toFixed(2) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.save(); clipRoom(lctx, room, cx, cy, rr, sc); lctx.fillStyle = gr; lctx.beginPath(); lctx.arc(sx, sy, rad, 0, 6.3); lctx.fill(); lctx.restore();
    };
    const glow = [];
    for (const L of map.lights) { if (!map.isActive(L.b)) continue; const fl = L.b.def.fuel ? 1 + Math.sin(R.time * 0.3 + L.x) * 0.06 : 1; const room = map.room[Math.floor(L.y) * map.w + Math.floor(L.x)]; light(L.x, L.y, L.r * fl, L.a, room); glow.push([L.x, L.y, L.r, L.c, L.a, room]); }
    for (const f of map.fires.values()) { light(f.x + 0.5, f.y + 0.5, 3 + f.int * 3, 0.8); glow.push([f.x + 0.5, f.y + 0.5, 4, '#ff8030', 0.6]); }
    if (g.flashLights) { for (let k = g.flashLights.length - 1; k >= 0; k--) { const fl = g.flashLights[k]; light(fl.x, fl.y, 5, 0.6); fl.t--; if (fl.t <= 0) g.flashLights.splice(k, 1); } }
    for (const p of pods) if (p.t >= 0 && p.t < p.dur + 25) { const h = (1 - Math.pow(U.clamp(p.t / p.dur, 0, 1), 2)) * 520 / TS; light(p.x, p.y - h, 8, 0.9); glow.push([p.x, p.y - h, 9, '#ff9a40', 0.8]); }
    // колоністи мають мінімальне світло
    for (const p of g.pawns) if (p.faction === 'colony' && !p.dead) light(p.x, p.y, 2.2, 0.28);
    lctx.globalCompositeOperation = 'source-over';
    // Накладання: поза межами «цікавої» області шар однорідний, тому лише її масштабуємо з lc, решту — заливаємо суцільним кольором
    ctx.save(); ctx.imageSmoothingEnabled = true;
    const covered = bx1 > bx0 ? (Math.min(lw, bx1 + 3) - Math.max(0, bx0 - 3)) * (Math.min(lh, by1 + 3) - Math.max(0, by0 - 3)) / (lw * lh) : 0;
    R.lightCover = covered;
    if (covered > 0.8) ctx.drawImage(lc, 0, 0, lw, lh, 0, 0, W, H);
    else {
      ctx.setTransform(1, 0, 0, 1, 0, 0); const cw = canvas.width, ch = canvas.height, dW = W * dpr, dH = H * dpr;
      let X0 = 0, Y0 = 0, X1 = 0, Y1 = 0;
      if (covered > 0) { X0 = Math.max(0, Math.floor((bx0 - 3) / lw * dW)); Y0 = Math.max(0, Math.floor((by0 - 3) / lh * dH)); X1 = Math.min(cw, Math.ceil((bx1 + 3) / lw * dW)); Y1 = Math.min(ch, Math.ceil((by1 + 3) / lh * dH)); }
      if (Math.min(0.8, nightA) > 0.001) {
        ctx.fillStyle = baseCol;
        if (covered > 0) { ctx.fillRect(0, 0, cw, Y0); ctx.fillRect(0, Y1, cw, ch - Y1); ctx.fillRect(0, Y0, X0, Y1 - Y0); ctx.fillRect(X1, Y0, cw - X1, Y1 - Y0); }
        else ctx.fillRect(0, 0, cw, ch);
      }
      if (covered > 0) ctx.drawImage(lc, X0 / dW * lw, Y0 / dH * lh, (X1 - X0) / dW * lw, (Y1 - Y0) / dH * lh, X0, Y0, X1 - X0, Y1 - Y0);
    }
    ctx.restore();
    // теплий відтінок біля вогнів
    if (nightA > 0.12) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [cx, cy, rr, c, a, room = -1] of glow) {
        const sx = cx * z + ox, sy = cy * z + oy, rad = rr * z; if (sx + rad < 0 || sy + rad < 0 || sx - rad > W || sy - rad > H) continue;
        const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad); gr.addColorStop(0, U.rgba(c, 0.26 * a * nightA * 1.4)); gr.addColorStop(1, U.rgba(c, 0));
        ctx.save(); clipRoom(ctx, room, cx, cy, rr, 1); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sx, sy, rad, 0, 6.3); ctx.fill(); ctx.restore();
      }
      ctx.restore();
    }
    // сезонний відтінок
    const s = D.seasonOf(g.tick); const tint = [null, 'rgba(255,225,150,0.05)', 'rgba(255,150,60,0.07)', 'rgba(170,200,255,0.08)'][s];
    if (tint && dl > 0.2) { ctx.fillStyle = tint; ctx.fillRect(0, 0, W, H); }
  }

  // ---------------------------------------------------------------
  //  Погода
  // ---------------------------------------------------------------
  const drops = [];
  function drawWeather(g) {
    const wt = g.weather.type;
    if (wt === 'rain' || wt === 'storm') {
      const n = wt === 'storm' ? 220 : 130;
      while (drops.length < n) drops.push({ x: Math.random() * W, y: Math.random() * H, v: 14 + Math.random() * 10 });
      ctx.strokeStyle = 'rgba(170,200,235,0.45)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const d of drops) { d.y += d.v; d.x -= d.v * 0.18; if (d.y > H) { d.y = -10; d.x = Math.random() * W + 40; } ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 3, d.y - 12); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(20,30,50,' + (wt === 'storm' ? 0.22 : 0.12) + ')'; ctx.fillRect(0, 0, W, H);
    } else if (wt === 'snow') {
      while (drops.length < 150) drops.push({ x: Math.random() * W, y: Math.random() * H, v: 1.2 + Math.random() * 1.6, p: Math.random() * 6 });
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (const d of drops) { d.y += d.v; d.p += 0.03; d.x += Math.sin(d.p) * 0.6 - 0.2; if (d.y > H) { d.y = -5; d.x = Math.random() * W; } ctx.fillRect(d.x, d.y, 2, 2); }
      ctx.fillStyle = 'rgba(220,230,245,0.08)'; ctx.fillRect(0, 0, W, H);
    } else { drops.length = 0; if (wt === 'fog') { ctx.fillStyle = 'rgba(210,220,230,0.07)'; ctx.fillRect(0, 0, W, H); } }
  }

  // Фокус камери
  R.focus = function (x, y, zoom) { R.cam.x = x; R.cam.y = y; if (zoom) R.cam.zoom = zoom; };
})();
