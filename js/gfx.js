'use strict';
// ============================================================
//  gfx.js — процедурна графіка: текстури, спрайти, колоністи, тварини
// ============================================================
(function () {
  const D = RW.D, U = RW.U;
  const GFX = RW.GFX = {};
  const TS = 32;
  GFX.TS = TS;

  function mk(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (fn) fn(x, w, h); return c; }
  GFX.mk = mk;

  // Texture resolution is independent of the world and sprite coordinates.
  const TEXTURE_SCALE = GFX.textureScale = 2;
  function texture(w, h, draw) {
    const c = mk(w * TEXTURE_SCALE, h * TEXTURE_SCALE, x => {
      x.save();
      x.scale(TEXTURE_SCALE, TEXTURE_SCALE);
      draw(x, w, h);
      x.restore();
    });
    c.logicalWidth = w;
    c.logicalHeight = h;
    return c;
  }
  GFX.texture = texture;
  GFX.drawSprite = (x, sprite, px, py) => {
    x.drawImage(sprite, px, py, sprite.logicalWidth ?? sprite.width, sprite.logicalHeight ?? sprite.height);
  };
  const R = U.rng(1337);

  // ---------------------------------------------------------------
  //  Текстури ґрунту
  // ---------------------------------------------------------------
  GFX.terr = {}; GFX.terrAvg = {};
  // ---------- допоміжне: тайлові шуми, фінішна обробка ----------
  function tnoise(seed, size, cells, oct) {
    const out = new Float32Array(size * size); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const f = cells << o; const rnd = U.rng(seed * 131 + o * 977 + 5); const lat = new Float32Array(f * f); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
      for (let y = 0; y < size; y++) {
        const fy = y / size * f; const y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty); const ya = y0 % f, yb = (y0 + 1) % f;
        for (let x = 0; x < size; x++) {
          const fx = x / size * f; const x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx); const xa = x0 % f, xb = (x0 + 1) % f;
          out[y * size + x] += (lat[ya * f + xa] * (1 - sx) * (1 - sy) + lat[ya * f + xb] * sx * (1 - sy) + lat[yb * f + xa] * (1 - sx) * sy + lat[yb * f + xb] * sx * sy) * amp;
        }
      }
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
  }
  GFX.tnoise = tnoise;
  // тайл із багатошаровим шумом; opt: low/mid/fine/warm амплітуди, contour {thr,amt}
  function groundTile(base, opt, seed) {
    const size = TS * TEXTURE_SCALE;
    const c = mk(size, size), x = c.getContext('2d'); const img = x.createImageData(size, size); const [r, g, b] = U.hexToRgb(base);
    const n1 = tnoise(seed, size, 2, 3), n2 = tnoise(seed + 11, size, 8, 2), n3 = tnoise(seed + 23, size, 4, 2); const rnd = U.rng(seed * 7 + 1);
    for (let i = 0; i < size * size; i++) {
      let a = (n1[i] - 0.5) * opt.low + (n2[i] - 0.5) * opt.mid + (rnd() - 0.5) * opt.fine; const wm = (n3[i] - 0.5) * (opt.warm || 0);
      if (opt.contour) { const d = Math.abs(n1[i] - 0.5); if (d < opt.contour.thr) a += opt.contour.amt * (1 - d / opt.contour.thr); }
      img.data[i * 4] = r + a + wm; img.data[i * 4 + 1] = g + a - wm * 0.3; img.data[i * 4 + 2] = b + a - wm; img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0); x.scale(TEXTURE_SCALE, TEXTURE_SCALE); return c;
  }
  GFX.groundTile = groundTile;
  // малює елемент із «загортанням» через краї тайла
  function wrapDraw(px, py, m, fn) { const xs = [0], ys = [0]; if (px < m) xs.push(TS); if (px > TS - m) xs.push(-TS); if (py < m) ys.push(TS); if (py > TS - m) ys.push(-TS); for (const ox of xs) for (const oy of ys) fn(px + ox, py + oy); }
  function pebble(x, px, py, r, base, rnd) {
    wrapDraw(px, py, r + 2, (X, Y) => {
      x.fillStyle = 'rgba(0,0,0,0.28)'; x.beginPath(); x.ellipse(X + 0.8, Y + 1, r * 1.1, r * 0.8, 0, 0, 6.3); x.fill();
      x.fillStyle = U.shade(base, (rnd() - 0.5) * 0.3); x.beginPath(); x.ellipse(X, Y, r, r * 0.78, rnd() * 3, 0, 6.3); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.28)'; x.beginPath(); x.ellipse(X - r * 0.3, Y - r * 0.3, r * 0.45, r * 0.3, 0, 0, 6.3); x.fill();
    });
  }
  // фінішна обробка спрайта: освітлення, зерно, обведення
  let grainPat = null;
  function finish(c, o) {
    o = o || {}; const w = c.width, h = c.height, x = c.getContext('2d');
    if (!grainPat) { const gc = mk(64, 64); const gx = gc.getContext('2d'); const n = tnoise(91, 64, 8, 3); const im = gx.createImageData(64, 64); const rr = U.rng(5); for (let i = 0; i < 4096; i++) { const v = (n[i] - 0.5) * 70 + (rr() - 0.5) * 30; const l = v > 0; im.data[i * 4] = l ? 255 : 0; im.data[i * 4 + 1] = l ? 255 : 0; im.data[i * 4 + 2] = l ? 235 : 10; im.data[i * 4 + 3] = Math.min(255, Math.abs(v) * 2.2); } gx.putImageData(im, 0, 0); grainPat = gc; }
    x.globalCompositeOperation = 'source-atop';
    if (!o.noGrain) { x.globalAlpha = o.grain || 0.3; const pat = x.createPattern(grainPat, 'repeat'); x.fillStyle = pat; x.fillRect(0, 0, w, h); x.globalAlpha = 1; }
    const g = x.createLinearGradient(0, 0, w * 0.55, h); g.addColorStop(0, 'rgba(255,250,225,' + (o.light == null ? 0.16 : o.light) + ')'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,30,' + (o.dark == null ? 0.22 : o.dark) + ')');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (!o.noOutline) {
      const t = mk(w, h); const tx = t.getContext('2d'); tx.drawImage(c, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = 'rgba(14,10,8,0.85)'; tx.fillRect(0, 0, w, h);
      x.globalCompositeOperation = 'destination-over'; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) x.drawImage(t, dx, dy);
    }
    x.globalCompositeOperation = 'source-over'; return c;
  }
  GFX.finish = finish;

  GFX.initTerrain = function (biomeKey) {
    const bio = D.biomes[biomeKey]; const P = bio.ground; const rnd = U.rng(U.hashStr(biomeKey));
    GFX.terr = {}; GFX.terrAvg = {}; const seedBase = U.hashStr(biomeKey) % 1000;
    const make = (id, arr, opt, deco) => {
      GFX.terr[id] = [];
      for (let v = 0; v < 4; v++) {
        const base = (id >= 2 && id <= 6) ? arr[0] : arr[v % arr.length]; const c = groundTile(base, opt, seedBase + id * 53 + v * 17); const x = c.getContext('2d');
        deco && deco(x, base, rnd, v); GFX.terr[id].push(c);
      }
      GFX.terrAvg[id] = arr[0];
    };
    const flowerCols = biomeKey === 'tropical' ? ['#f06a8a', '#f5d24a', '#ffffff', '#c06af0'] : ['#f1e46a', '#f5f5f5', '#e8879b', '#a9b8f0'];
    const grass = (x, base, rnd, v) => {
      // дрібний ґрунт між травою
      for (let k = 0; k < 10; k++) { x.fillStyle = 'rgba(40,28,14,0.12)'; wrapDraw(rnd() * TS, rnd() * TS, 3, (X, Y) => { x.beginPath(); x.ellipse(X, Y, 1 + rnd() * 2, 0.8 + rnd(), 0, 0, 6.3); x.fill(); }); }
      // плями світлішої й темнішої трави (м'яка варіація кольору)
      for (let k = 0; k < 7; k++) { const dark = rnd() < 0.5; x.fillStyle = dark ? 'rgba(10,30,6,0.13)' : 'rgba(210,240,130,0.10)'; wrapDraw(rnd() * TS, rnd() * TS, 9, (X, Y) => { x.beginPath(); x.ellipse(X, Y, 3 + rnd() * 5, 2 + rnd() * 3.5, rnd() * 3, 0, 6.3); x.fill(); }); }
      // нижній ярус: короткі темні стебла (глибина)
      for (let k = 0; k < 24; k++) { const px = rnd() * TS, py = rnd() * TS, l = 1.8 + rnd() * 2.4; wrapDraw(px, py, 4, (X, Y) => { x.strokeStyle = U.shade(base, -0.38); x.globalAlpha = 0.55; x.lineWidth = 1; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + (rnd() - 0.5) * 1.6, Y - l); x.stroke(); }); }
      // основні жмути: стебла з градієнтом від темного кореня до світлого кінчика
      for (let k = 0; k < 23; k++) {
        const px = rnd() * TS, py = rnd() * TS, n = 3 + ((rnd() * 4) | 0), tone = rnd(), tall = rnd() < 0.18 ? 1.7 : 1;
        for (let b = 0; b < n; b++) {
          const l = (3 + rnd() * 5) * tall, lean = (rnd() - 0.5) * 3.4 + (b - n / 2) * 0.55, ox0 = px + (b - n / 2) * 1.05;
          wrapDraw(ox0, py, 7, (X, Y) => {
            const mid = tone < 0.3 ? U.shade(base, -0.12) : tone < 0.7 ? U.shade(base, 0.12) : U.shade(base, 0.26), tip = tone < 0.3 ? U.shade(base, 0.08) : tone < 0.7 ? U.shade(base, 0.32) : U.shade(base, 0.5);
            x.globalAlpha = 0.92; x.lineWidth = 1.1; x.strokeStyle = U.shade(base, -0.34); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + lean * 0.12, Y - l * 0.35); x.stroke();
            x.strokeStyle = mid; x.beginPath(); x.moveTo(X + lean * 0.12, Y - l * 0.35); x.quadraticCurveTo(X + lean * 0.35, Y - l * 0.7, X + lean * 0.7, Y - l * 0.82); x.stroke();
            x.lineWidth = 0.9; x.strokeStyle = tip; x.beginPath(); x.moveTo(X + lean * 0.7, Y - l * 0.82); x.lineTo(X + lean, Y - l); x.stroke();
          });
        }
        if (rnd() < 0.06 && biomeKey !== 'tundra') wrapDraw(px, py - 6, 3, (X, Y) => { x.globalAlpha = 0.9; x.fillStyle = '#d8c98a'; x.beginPath(); x.ellipse(X, Y, 1, 1.9, 0, 0, 6.3); x.fill(); }); // колоски
      }
      // ---- v0.9.10: додатковий ярус деталей ----
      const dry = biomeKey === 'arid' || biomeKey === 'tundra';
      // тіні під жмутами
      for (let k = 0; k < 18; k++) { x.globalAlpha = 0.16; x.fillStyle = '#0a1a06'; wrapDraw(rnd() * TS, rnd() * TS, 5, (X, Y) => { x.beginPath(); x.ellipse(X + 0.8, Y + 0.6, 2.6 + rnd() * 2, 1.1 + rnd() * 0.9, 0, 0, 6.3); x.fill(); }); }
      // широкі загострені листки різних відтінків
      const blade = (X, Y, l, lean, w, c0, c1) => {
        const gr = x.createLinearGradient(X, Y, X + lean, Y - l); gr.addColorStop(0, c0); gr.addColorStop(1, c1); x.fillStyle = gr;
        x.beginPath(); x.moveTo(X - w / 2, Y); x.quadraticCurveTo(X - w / 2 + lean * 0.25, Y - l * 0.6, X + lean, Y - l); x.quadraticCurveTo(X + w / 2 + lean * 0.35, Y - l * 0.55, X + w / 2, Y); x.closePath(); x.fill();
      };
      for (let k = 0; k < 28; k++) {
        const kind = rnd(); const l = 3.5 + rnd() * 5.8, lean = (rnd() - 0.5) * 6, w = 0.6 + rnd() * 1.1;
        let c0 = U.shade(base, -0.4), c1;
        if (kind < 0.12) c1 = dry ? '#c8b46a' : '#c9c96a';            // суха/жовта трава
        else if (kind < 0.30) c1 = dry ? '#8c8a58' : '#5fae86';        // синюватий відтінок
        else if (kind < 0.7) c1 = U.shade(base, 0.38); else c1 = U.shade(base, 0.6);
        wrapDraw(rnd() * TS, rnd() * TS, 8, (X, Y) => { x.globalAlpha = 0.9; blade(X, Y, l, lean, w, c0, c1); if (rnd() < 0.5) { x.globalAlpha = 0.5; x.strokeStyle = 'rgba(255,255,220,0.8)'; x.lineWidth = 0.4; x.beginPath(); x.moveTo(X, Y - l * 0.2); x.lineTo(X + lean * 0.8, Y - l * 0.92); x.stroke(); } });
      }
      // розетки широкого листя (подорожник)
      for (let k = 0; k < 3; k++) if (rnd() < 0.8) {
        const px = 4 + rnd() * 24, py = 6 + rnd() * 22, nl = 5 + ((rnd() * 3) | 0), ph = rnd() * 6;
        wrapDraw(px, py, 8, (X, Y) => { for (let q = 0; q < nl; q++) { const an = ph + q * 6.283 / nl, L = 3.6 + rnd() * 1.6; x.globalAlpha = 0.9; x.fillStyle = U.shade(base, 0.02 + (q % 2) * 0.12); x.beginPath(); x.ellipse(X + Math.cos(an) * L * 0.55, Y + Math.sin(an) * L * 0.38, L * 0.62, 1.15, an, 0, 6.3); x.fill(); x.strokeStyle = 'rgba(210,235,150,0.55)'; x.lineWidth = 0.35; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(an) * L * 1.05, Y + Math.sin(an) * L * 0.72); x.stroke(); } x.fillStyle = U.shade(base, -0.3); x.beginPath(); x.arc(X, Y, 0.9, 0, 6.3); x.fill(); });
      }
      // опале листя, мох, дрібна галька
      for (let k = 0; k < 4; k++) if (rnd() < 0.6) wrapDraw(rnd() * TS, rnd() * TS, 3, (X, Y) => { x.globalAlpha = 0.65; x.fillStyle = rnd() < 0.5 ? '#8a6a34' : '#a88a48'; x.beginPath(); x.ellipse(X, Y, 1.5, 0.8, rnd() * 3, 0, 6.3); x.fill(); });
      for (let k = 0; k < 5; k++) { x.globalAlpha = 0.28; x.fillStyle = '#4a7a2a'; wrapDraw(rnd() * TS, rnd() * TS, 3, (X, Y) => { x.beginPath(); x.arc(X, Y, 1 + rnd() * 1.3, 0, 6.3); x.fill(); }); }
      // високі стебла з насінням / квіточки
      if (!dry) for (let k = 0; k < 4; k++) if (rnd() < 0.4) {
        const px = rnd() * TS, py = 8 + rnd() * 22, hh = 5 + rnd() * 4, c = rnd();
        wrapDraw(px, py, 4, (X, Y) => { x.globalAlpha = 0.95; x.strokeStyle = '#3f7a2c'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + 0.8, Y - hh * 0.5, X + 0.4, Y - hh); x.stroke();
          if (c < 0.45) { x.fillStyle = '#e8dca0'; for (let q = 0; q < 3; q++) { x.beginPath(); x.ellipse(X + 0.4 + (q - 1) * 0.5, Y - hh + q * 1.1, 0.7, 1.2, 0, 0, 6.3); x.fill(); } }
          else { x.fillStyle = c < 0.75 ? '#ffffff' : U.pick(flowerCols); for (let q = 0; q < 5; q++) { x.beginPath(); x.arc(X + 0.4 + Math.cos(q * 1.257) * 1.3, Y - hh + Math.sin(q * 1.257) * 1.3, 0.85, 0, 6.3); x.fill(); } x.fillStyle = '#f2c63a'; x.beginPath(); x.arc(X + 0.4, Y - hh, 0.7, 0, 6.3); x.fill(); } });
      }
      // роса
      for (let k = 0; k < 10; k++) { x.globalAlpha = 0.5; x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillRect(rnd() * TS, rnd() * TS, 1, 1); }
      x.globalAlpha = 1;
      // світлі відблиски на кінчиках
      for (let k = 0; k < 26; k++) { x.globalAlpha = 0.55; x.fillStyle = 'rgba(235,255,170,0.9)'; x.fillRect(rnd() * TS, rnd() * TS, 1, 1); }
      x.globalAlpha = 1;
      if (biomeKey !== 'arid' && biomeKey !== 'tundra') {
        for (let k = 0; k < 2; k++) if (rnd() < 0.5) { // конюшина
          const px = rnd() * TS, py = rnd() * TS; wrapDraw(px, py, 5, (X, Y) => { x.fillStyle = U.shade(base, 0.22); for (let q = 0; q < 3; q++) { x.beginPath(); x.arc(X + Math.cos(q * 2.1) * 1.8, Y + Math.sin(q * 2.1) * 1.8, 1.5, 0, 6.3); x.fill(); } });
        }
        if (rnd() < 0.3) { const fx = rnd() * 28 + 2, fy = rnd() * 28 + 2, fc = U.pick(flowerCols); x.fillStyle = '#3a6a2a'; x.fillRect(fx + 0.5, fy + 1, 1, 3); x.fillStyle = fc; x.beginPath(); x.arc(fx + 1, fy, 1.7, 0, 6.3); x.fill(); x.fillStyle = '#f6e27a'; x.fillRect(fx + 0.5, fy - 0.5, 1, 1); }
      }
      if (rnd() < 0.35) pebble(x, rnd() * TS, rnd() * TS, 1.4 + rnd(), '#8a8780', rnd);
    };
    make(2, P.sand, { low: 9, mid: 9, fine: 9, warm: 4, contour: { thr: 0.03, amt: -13 } }, (x, base, rnd) => {
      for (let k = 0; k < 40; k++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,230,0.25)' : 'rgba(90,60,20,0.22)'; x.fillRect(rnd() * TS, rnd() * TS, 1, 1); }
      for (let k = 0; k < 3; k++) if (rnd() < 0.6) pebble(x, rnd() * TS, rnd() * TS, 1 + rnd() * 1.4, U.shade(base, -0.18), rnd);
      if (rnd() < 0.15) { const px = rnd() * 26 + 3, py = rnd() * 26 + 3; x.fillStyle = '#efe0cc'; x.beginPath(); x.arc(px, py, 2, 0, 6.3); x.fill(); x.strokeStyle = '#b99a78'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(px, py + 2); x.lineTo(px, py - 2); x.moveTo(px - 1.4, py + 1.5); x.lineTo(px - 1.4, py - 1); x.moveTo(px + 1.4, py + 1.5); x.lineTo(px + 1.4, py - 1); x.stroke(); }
    });
    make(3, P.gravel, { low: 9, mid: 12, fine: 14, warm: 3 }, (x, base, rnd) => {
      for (let k = 0; k < 24; k++) pebble(x, rnd() * TS, rnd() * TS, 1 + rnd() * 2.4, base, rnd);
      for (let k = 0; k < 20; k++) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(rnd() * TS, rnd() * TS, 1, 1); }
      if (rnd() < 0.5) { x.strokeStyle = 'rgba(60,110,40,0.5)'; x.lineWidth = 1; const px = rnd() * TS, py = rnd() * TS; for (let b = 0; b < 3; b++) { x.beginPath(); x.moveTo(px + b, py); x.lineTo(px + b + (b - 1) * 1.5, py - 3); x.stroke(); } }
    });
    make(4, P.soil, { low: 9, mid: 13, fine: 11, warm: 4 }, grass);
    make(5, P.rich, { low: 9, mid: 13, fine: 10, warm: 4 }, (x, base, rnd, v) => { grass(x, base, rnd, v); x.fillStyle = 'rgba(20,12,4,0.22)'; for (let k = 0; k < 14; k++) x.fillRect(rnd() * TS, rnd() * TS, 1.5, 1); });
    make(6, P.snow, { low: 12, mid: 9, fine: 4, warm: 8 }, (x, base, rnd) => {
      for (let k = 0; k < 6; k++) { const px = rnd() * TS, py = rnd() * TS; wrapDraw(px, py, 8, (X, Y) => { x.fillStyle = 'rgba(140,168,205,0.22)'; x.beginPath(); x.ellipse(X, Y, 3 + rnd() * 5, 1.4 + rnd() * 2, rnd() * 3, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.ellipse(X - 1, Y - 1.5, 2 + rnd() * 3, 0.8 + rnd(), rnd() * 3, 0, 6.3); x.fill(); }); }
      for (let k = 0; k < 16; k++) { x.fillStyle = 'rgba(255,255,255,0.95)'; x.fillRect(rnd() * TS, rnd() * TS, 1, 1); }
      for (let k = 0; k < 5; k++) { x.fillStyle = 'rgba(120,150,190,0.35)'; x.fillRect(rnd() * TS, rnd() * TS, 1, 1); }
    });
    make(7, P.rock.map(c => U.shade(c, -0.22)), { low: 24, mid: 16, fine: 9, warm: 4 }, (x, base, rnd) => {
      x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 1; x.strokeRect(0.5, 0.5, TS - 1, TS - 1); x.strokeStyle = 'rgba(255,255,255,0.1)'; x.strokeRect(1.5, 1.5, TS - 3, TS - 3);
      for (let k = 0; k < 2; k++) { x.strokeStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); let px = rnd() * TS, py = rnd() * TS; x.moveTo(px, py); for (let s = 0; s < 3; s++) { px += (rnd() - 0.5) * 10; py += (rnd() - 0.5) * 10; x.lineTo(px, py); } x.stroke(); }
    });
    // вода: контури каустики
    GFX.terr[0] = [0, 1].map(v => groundTile('#1b3d5d', { low: 16, mid: 10, fine: 3, warm: 6, contour: { thr: 0.045, amt: 16 } }, seedBase + 900 + v));
    GFX.terr[1] = [0, 1].map(v => groundTile('#3f8aa4', { low: 20, mid: 12, fine: 4, warm: 10, contour: { thr: 0.05, amt: 24 } }, seedBase + 950 + v));
    for (const k of [0, 1]) for (const c of GFX.terr[k]) { const x = c.getContext('2d'); if (k === 1) { for (let q = 0; q < 12; q++) { x.fillStyle = 'rgba(214,194,140,0.22)'; x.beginPath(); x.arc(rnd() * TS, rnd() * TS, 1 + rnd() * 2, 0, 6.3); x.fill(); } } for (let q = 0; q < 6; q++) { x.fillStyle = 'rgba(255,255,255,0.1)'; x.fillRect(rnd() * TS, rnd() * TS, 3 + rnd() * 4, 1); } }
    // вода: хвилі-брижі (безшовно, з обгортанням), блики і глибинні плями
    [0, 1].forEach(k => GFX.terr[k].forEach((c, vi) => {
      const x = c.getContext('2d'), wr = U.rng(seedBase + 7000 + k * 31 + vi * 13);
      const deep = k === 0;
      for (let q = 0; q < (deep ? 4 : 5); q++) {
        const bx = wr() * TS, by = wr() * TS, len = 7 + wr() * 9, amp = 1 + wr() * 1.4, ph = wr() * 6.3, hi = wr() < 0.6;
        x.lineCap = 'round'; x.lineWidth = hi ? 1.1 : 1.6;
        x.strokeStyle = hi ? (deep ? 'rgba(150,200,240,0.28)' : 'rgba(225,246,255,0.42)') : (deep ? 'rgba(4,14,34,0.30)' : 'rgba(18,70,100,0.26)');
        for (const ox of [-TS, 0, TS]) for (const oy of [-TS, 0, TS]) {
          x.beginPath();
          for (let t = 0; t <= 1.001; t += 0.1) { const px = bx + ox + (t - 0.5) * len * 2, py = by + oy + Math.sin(t * 6.3 + ph) * amp; if (t === 0) x.moveTo(px, py); else x.lineTo(px, py); }
          x.stroke();
        }
      }
      // сонячні іскри
      for (let q = 0; q < (deep ? 3 : 6); q++) { const px = wr() * TS, py = wr() * TS; x.fillStyle = 'rgba(255,255,255,' + (deep ? 0.3 : 0.55) + ')'; x.fillRect(Math.floor(px), Math.floor(py), 1.4, 1.4); x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(Math.floor(px) - 1, Math.floor(py), 3.4, 1); }
    }));
    GFX.terrAvg[0] = '#1b3d5d'; GFX.terrAvg[1] = '#3f8aa4';
    // скеля: шари, тріщини, вкраплення
    GFX.rockTex = [];
    for (let v = 0; v < 4; v++) {
      const base = P.rock[0]; const c = groundTile(base, { low: 34, mid: 26, fine: 14, warm: 6 }, seedBase + 300 + v * 13); const x = c.getContext('2d');
      for (let k = 0; k < 6; k++) { const y0 = rnd() * TS * 1.4 - 6, sl = 0.25 + rnd() * 0.3, th = 1.5 + rnd() * 3.5; const dark = rnd() < 0.5; x.fillStyle = dark ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)'; wrapDraw(0, 0, 0, () => { }); x.beginPath(); x.moveTo(0, y0); x.lineTo(TS, y0 + TS * sl); x.lineTo(TS, y0 + TS * sl + th); x.lineTo(0, y0 + th); x.closePath(); x.fill(); }
      for (let k = 0; k < 3; k++) {
        let px = rnd() * TS, py = rnd() * TS; const pts = [[px, py]]; for (let s = 0; s < 4; s++) { px += (rnd() - 0.5) * 13; py += (rnd() - 0.5) * 13; pts.push([px, py]); }
        x.strokeStyle = 'rgba(0,0,0,0.42)'; x.lineWidth = 1; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (const p of pts) x.lineTo(p[0], p[1]); x.stroke();
        x.strokeStyle = 'rgba(255,255,255,0.16)'; x.beginPath(); x.moveTo(pts[0][0] + 1, pts[0][1] + 1); for (const p of pts) x.lineTo(p[0] + 1, p[1] + 1); x.stroke();
      }
      for (let k = 0; k < 7; k++) { const px = rnd() * TS, py = rnd() * TS; wrapDraw(px, py, 3, (X, Y) => { x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.ellipse(X, Y, 1.4, 1, 0, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(X - 1, Y + 0.6, 2, 0.8); }); }
      for (let k = 0; k < 16; k++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.3)'; x.fillRect(rnd() * TS, rnd() * TS, 1, 1); }
      if (rnd() < 0.6) { x.fillStyle = U.pick(['rgba(70,90,50,0.4)', 'rgba(150,140,60,0.35)']); const px = rnd() * 26, py = rnd() * 26; for (let q = 0; q < 5; q++) { x.beginPath(); x.arc(px + rnd() * 6, py + rnd() * 6, 1 + rnd() * 1.4, 0, 6.3); x.fill(); } } // лишайник
      GFX.rockTex.push(c);
    }
    GFX.rockColor = P.rock[0];
    GFX.floorTex = {};
    // дерев'яна підлога: дошки з прожилками, цвяхи
    GFX.floorTex[1] = [0, 1, 2, 3].map(v => texture(TS, TS, (x) => {
      const size = TS * TEXTURE_SCALE;
      const n = tnoise(400 + v, size, 2, 3);
      const img = x.createImageData(size, size);
      for (let yy = 0; yy < size; yy++) { const plank = Math.floor(yy / (8 * TEXTURE_SCALE)); const pj = (U.hash2(plank, v, 3) - 0.5) * 34; for (let xx = 0; xx < size; xx++) { const i = yy * size + xx; const grain = Math.sin(xx / TEXTURE_SCALE * 0.55 + n[i] * 9 + plank * 2) * 7; const val = (n[i] - 0.5) * 40 + pj + grain + (U.hash2(xx, yy, v) - 0.5) * 10; img.data[i * 4] = 170 + val; img.data[i * 4 + 1] = 120 + val * 0.85; img.data[i * 4 + 2] = 72 + val * 0.6; img.data[i * 4 + 3] = 255; } }
      x.putImageData(img, 0, 0);
      for (let k = 0; k < 4; k++) { x.fillStyle = 'rgba(40,22,8,0.6)'; x.fillRect(0, k * 8, TS, 1); x.fillStyle = 'rgba(255,230,180,0.18)'; x.fillRect(0, k * 8 + 1, TS, 1); const sx = ((k * 11 + v * 7) % 26) + 3; x.fillStyle = 'rgba(40,22,8,0.55)'; x.fillRect(sx, k * 8 + 1, 1, 7); x.fillStyle = 'rgba(30,20,10,0.7)'; x.fillRect(sx + 2, k * 8 + 3, 1, 1); x.fillRect(sx - 3, k * 8 + 5, 1, 1); }
      if (v % 2) { x.fillStyle = 'rgba(70,40,15,0.55)'; x.beginPath(); x.ellipse(9 + v * 4, 12, 2.2, 1.4, 0, 0, 6.3); x.fill(); x.strokeStyle = 'rgba(70,40,15,0.4)'; x.beginPath(); x.ellipse(9 + v * 4, 12, 3.6, 2.4, 0, 0, 6.3); x.stroke(); }
    }));
    // кам'яна плитка з фасками
    GFX.floorTex[2] = [0, 1, 2, 3].map(v => texture(TS, TS, (x) => {
      const c0 = groundTile('#8d8e92', { low: 20, mid: 14, fine: 10, warm: 4 }, 500 + v); x.drawImage(c0, 0, 0, TS, TS);
      x.fillStyle = 'rgba(20,20,24,0.65)'; x.fillRect(0, 0, TS, 1.5); x.fillRect(0, 15, TS, 1.5); x.fillRect(0, 0, 1.5, TS); x.fillRect(15, 0, 1.5, TS);
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const X = a * 16 + 1.5, Y = b * 16 + 1.5; const sh = (U.hash2(a + v, b, 8) - 0.5) * 0.14; x.fillStyle = U.rgba(sh > 0 ? '#ffffff' : '#000000', Math.abs(sh)); x.fillRect(X, Y, 14, 14); x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(X, Y, 14, 1); x.fillRect(X, Y, 1, 14); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(X, Y + 13, 14, 1); x.fillRect(X + 13, Y, 1, 14); }
      x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 0.7; const r2 = U.rng(500 + v); x.beginPath(); const px = r2() * 24 + 2, py = r2() * 24 + 2; x.moveTo(px, py); x.lineTo(px + 4, py + 3); x.lineTo(px + 6, py + 2); x.stroke();
    }));
    // сталева підлога: щітка, заклепки, подряпини
    GFX.floorTex[3] = [0, 1, 2, 3].map(v => texture(TS, TS, (x) => {
      const c0 = groundTile('#6f7c88', { low: 12, mid: 8, fine: 12, warm: 0 }, 600 + v); x.drawImage(c0, 0, 0, TS, TS);
      const r2 = U.rng(600 + v); for (let k = 0; k < 22; k++) { x.fillStyle = r2() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'; x.fillRect(r2() * TS, 0, 1, TS); }
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1; x.strokeRect(0.5, 0.5, TS - 1, TS - 1); x.strokeStyle = 'rgba(255,255,255,0.22)'; x.strokeRect(1.5, 1.5, TS - 3, TS - 3);
      for (const [px, py] of [[4, 4], [27, 4], [4, 27], [27, 27]]) { x.fillStyle = '#39424b'; x.beginPath(); x.arc(px, py, 1.8, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(px - 1, py - 1, 1, 1); }
      x.strokeStyle = 'rgba(255,255,255,0.14)'; x.lineWidth = 1; x.beginPath(); x.moveTo(5, 14); x.lineTo(27, 14); x.moveTo(5, 18); x.lineTo(27, 18); x.stroke();
      for (let k = 0; k < 3; k++) { x.strokeStyle = 'rgba(255,255,255,0.18)'; x.beginPath(); const px = r2() * 22 + 4, py = r2() * 22 + 4; x.moveTo(px, py); x.lineTo(px + 5 + r2() * 4, py + (r2() - 0.5) * 4); x.stroke(); }
    }));
    GFX.initSeason(0);
  };

  // ---------------------------------------------------------------
  //  Дерева та рослини (по сезонах)
  // ---------------------------------------------------------------
  GFX.treeSprites = {}; GFX.plantSprites = {};
  const SEASON_LEAF = [['#4f8c3a', '#5fa044', '#3f7a30'], ['#3f7d34', '#4c8f3c', '#336a2a'], ['#c0782a', '#d09a32', '#a85a26'], ['#6a7f5a', '#7d9070', '#58694c']];
  GFX.initSeason = function (s) {
    GFX.season = s; GFX.treeSprites = {};
    for (const k of Object.keys(D.plants)) if (D.plants[k].tree) {
      GFX.treeSprites[k] = [0, 1, 2].map(v => treeSprite(k, s, v));
    }
  };
  function circ(x, px, py, r) { x.beginPath(); x.arc(px, py, r, 0, 6.3); x.fill(); }
  function leaf(x, px, py, ang, len, col) { x.fillStyle = col; x.beginPath(); x.ellipse(px, py, len, len * 0.42, ang, 0, 6.3); x.fill(); }
  function crown(x, cx, cy, rx, ry, L, n, rnd, dens) {
    // м'яка тінь крони на землі
    x.fillStyle = U.shade(L[2], -0.5); x.globalAlpha = 0.55; x.beginPath(); x.ellipse(cx + 1.5, cy + 4, rx + 1.5, ry * 0.92, 0, 0, 6.3); x.fill(); x.globalAlpha = 1;
    const blobs = [];
    for (let k = 0; k < n; k++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()); blobs.push({ bx: cx + Math.cos(a) * d * rx * 0.84, by: cy + Math.sin(a) * d * ry * 0.84, r: 3.4 + rnd() * 3.8 }); }
    blobs.sort((a, b) => a.by - b.by);
    for (const b of blobs) {
      const h = 1 - (b.by - (cy - ry)) / (2 * ry);
      x.fillStyle = U.shade(L[2], -0.42); circle(x, b.bx + 0.8, b.by + 1.6, b.r);
      x.fillStyle = h > 0.62 ? L[1] : h > 0.3 ? L[0] : L[2]; circle(x, b.bx, b.by, b.r);
      const gg = x.createRadialGradient(b.bx - b.r * 0.35, b.by - b.r * 0.4, 0.5, b.bx, b.by, b.r); gg.addColorStop(0, 'rgba(255,255,200,' + (0.12 + h * 0.28).toFixed(2) + ')'); gg.addColorStop(1, 'rgba(0,20,0,0.18)'); x.fillStyle = gg; circle(x, b.bx, b.by, b.r);
    }
    // окремі листки: темні всередині, світлі зверху
    const cnt = (dens || n * 3) * 2;
    for (let k = 0; k < cnt; k++) {
      const a = rnd() * 6.28, d = Math.sqrt(rnd()); const px = cx + Math.cos(a) * d * rx * 0.97, py = cy + Math.sin(a) * d * ry * 0.97; const h = 1 - (py - (cy - ry)) / (2 * ry); const t = rnd();
      const col = t < 0.28 ? U.shade(L[2], -0.2) : t < 0.6 ? U.shade(L[0], h * 0.12) : U.shade(L[1], 0.1 + h * 0.2);
      leaf(x, px, py, rnd() * 3.1, 0.9 + rnd() * 1.5, col);
      if (t > 0.69) {
        x.strokeStyle = U.shade(col, 0.28);
        x.lineWidth = 0.32;
        x.beginPath();
        x.moveTo(px - 0.6, py + 0.25);
        x.quadraticCurveTo(px, py - 0.55, px + 0.75, py - 0.35);
        x.stroke();
      }
      if (t > 0.9) { x.fillStyle = 'rgba(255,255,170,0.55)'; x.fillRect(px - 0.5, py - 0.5, 0.65, 0.65); }
    }
    // сонячні плями й нижня тінь
    x.save(); x.globalCompositeOperation = 'source-atop'; const og = x.createLinearGradient(0, cy - ry, 0, cy + ry); og.addColorStop(0, 'rgba(255,255,190,0.12)'); og.addColorStop(0.5, 'rgba(0,0,0,0)'); og.addColorStop(1, 'rgba(0,12,10,0.32)'); x.fillStyle = og; x.fillRect(cx - rx - 4, cy - ry - 4, rx * 2 + 8, ry * 2 + 8); x.restore();
    // просвіти між листям
    for (let k = 0; k < n * 0.4; k++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 0.8; x.fillStyle = 'rgba(8,24,10,0.45)'; circle(x, cx + Math.cos(a) * d * rx, cy + 3 + Math.sin(a) * d * ry * 0.8, 0.9 + rnd() * 0.9); }
  }
  function circle(x, px, py, r) { x.beginPath(); x.arc(px, py, r, 0, 6.3); x.fill(); }
  function bark(x, X, Y, w, h, base, rnd) {
    const g = x.createLinearGradient(X, 0, X + w, 0); g.addColorStop(0, U.shade(base, 0.22)); g.addColorStop(0.5, base); g.addColorStop(1, U.shade(base, -0.38)); x.fillStyle = g; x.fillRect(X, Y, w, h);
    for (let k = 0; k < h / 2.5; k++) { x.fillStyle = 'rgba(0,0,0,' + (0.12 + rnd() * 0.18).toFixed(2) + ')'; x.fillRect(X + rnd() * (w - 1), Y + k * 2.5 + rnd() * 2, 1, 2 + rnd() * 3); }
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(X + 1, Y, 1, h);
    x.fillStyle = 'rgba(70,100,40,0.35)'; for (let k = 0; k < h / 5; k++) x.fillRect(X + (rnd() < 0.5 ? 0 : w - 2), Y + h - 3 - rnd() * h * 0.5, 2, 2 + rnd() * 2);
    if (w > 4) { x.fillStyle = 'rgba(20,10,4,0.55)'; x.beginPath(); x.ellipse(X + w * 0.5, Y + h * 0.45, 1.2, 1.7, 0, 0, 6.3); x.fill(); }
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(X, Y + h - 2, w, 2);
  }
  function treeSprite(kind, season, v) {
    const rnd = U.rng(kind.length * 31 + v * 17 + season * 5 + 3);
    return finish(texture(64, 72, (x) => {
      const cx = 32;
      const L = SEASON_LEAF[season].map(color => U.shade(color, (v - 1) * 0.07)); const winter = season === 3; const bare = winter && kind !== 'tree_pine';
      x.fillStyle = 'rgba(0,0,0,0.28)'; x.beginPath(); x.ellipse(cx + 5, 60, 18, 6, 0, 0, 6.3); x.fill();
      if (kind === 'tree_pine') {
        bark(x, cx - 2, 44, 5, 17, '#4e3524', rnd);
        const g = winter ? ['#2f4a3a', '#3a5a46', '#4a7660'] : ['#1f4a28', '#2c6334', '#3d7d44'];
        for (let t = 0; t < 5; t++) {
          const w = 21 - t * 3.7, y = 50 - t * 8.5, top = y - 13;
          x.fillStyle = U.shade(g[0], -0.2); x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + w + 1, y + 5); x.lineTo(cx - w - 1, y + 5); x.closePath(); x.fill();
          x.fillStyle = g[t % 3]; x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + w, y + 3); x.lineTo(cx - w, y + 3); x.closePath(); x.fill();
          // голки
          for (let k = 0; k < 32; k++) { const yy = top + 3 + rnd() * (y - top), half = (yy - top) / (y + 3 - top) * w; const xx = cx + (rnd() * 2 - 1) * half; x.strokeStyle = rnd() < 0.5 ? g[2] : U.shade(g[0], -0.1); x.lineWidth = 0.65; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + (xx > cx ? 2.4 : -2.4), yy + 2.4); x.stroke(); }
          x.fillStyle = 'rgba(0,0,0,0.22)'; x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + w, y + 3); x.lineTo(cx + w * 0.15, y + 3); x.closePath(); x.fill();
          x.fillStyle = 'rgba(210,255,200,0.12)'; x.beginPath(); x.moveTo(cx, top); x.lineTo(cx - w * 0.9, y + 2); x.lineTo(cx - w * 0.3, y + 3); x.closePath(); x.fill();
          if (winter) { x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + w * 0.6, y - 2); x.quadraticCurveTo(cx, y - 5, cx - w * 0.6, y - 2); x.closePath(); x.fill(); }
        }
        x.fillStyle = '#7a4a28'; for (let k = 0; k < 3; k++) { x.beginPath(); x.ellipse(cx - 6 + k * 6, 40 + k * 3, 1.5, 2.4, 0, 0, 6.3); x.fill(); }
      } else if (kind === 'tree_palm') {
        const sway = 5 + v * 2;
        // стовбур з кільцями
        x.strokeStyle = '#7a5a30'; x.lineWidth = 5; x.beginPath(); x.moveTo(cx, 58); x.quadraticCurveTo(cx + sway, 40, cx + 2, 24); x.stroke();
        x.strokeStyle = '#a07a44'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(cx - 1, 58); x.quadraticCurveTo(cx + sway - 1, 40, cx + 1, 24); x.stroke();
        for (let k = 0; k < 9; k++) { const t = k / 9; const px = (1 - t) * (1 - t) * cx + 2 * (1 - t) * t * (cx + sway) + t * t * (cx + 2), py = (1 - t) * (1 - t) * 58 + 2 * (1 - t) * t * 40 + t * t * 24; x.strokeStyle = 'rgba(40,24,8,0.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px - 2.5, py); x.lineTo(px + 2.5, py + 0.5); x.stroke(); }
        for (let k = 0; k < 9; k++) {
          const a = k / 9 * 6.28 + v * 0.7, ex = cx + 2 + Math.cos(a) * 24, ey = 25 + Math.sin(a) * 11 + 6; const mx = cx + 2 + Math.cos(a) * 12, my = 12 + Math.sin(a) * 5;
          x.strokeStyle = '#3a7a34'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(cx + 2, 24); x.quadraticCurveTo(mx, my, ex, ey); x.stroke();
          for (let s = 1; s < 8; s++) { const t = s / 8; const px = (1 - t) * (1 - t) * (cx + 2) + 2 * (1 - t) * t * mx + t * t * ex, py = (1 - t) * (1 - t) * 24 + 2 * (1 - t) * t * my + t * t * ey; const nx = -(ey - 24) , ny = (ex - cx - 2); const nl = Math.hypot(nx, ny) || 1; const ll = 5 * (1 - t * 0.5); x.strokeStyle = s % 2 ? '#4fa046' : '#3f8a3c'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + nx / nl * ll, py + ny / nl * ll + 2); x.moveTo(px, py); x.lineTo(px - nx / nl * ll, py - ny / nl * ll + 2); x.stroke(); }
        }
        x.fillStyle = '#5a3a18'; for (let k = 0; k < 3; k++) circle(x, cx - 1 + k * 3, 27 + (k % 2), 2.3); x.fillStyle = 'rgba(255,255,255,0.3)'; for (let k = 0; k < 3; k++) x.fillRect(cx - 2 + k * 3, 26 + (k % 2), 1, 1);
      } else {
        const birch = kind === 'tree_birch';
        if (birch) {
          bark(x, cx - 2, 38, 5, 23, '#e2ded2', rnd); x.fillStyle = '#242220'; for (let k = 0; k < 7; k++) x.fillRect(cx - 2 + (k % 2), 40 + k * 3, 2 + (k % 3), 1);
          x.fillStyle = '#d4d0c4'; x.fillRect(cx - 3, 58, 7, 3);
          if (bare) { x.strokeStyle = '#cfcabd'; x.lineWidth = 1.6; for (let k = 0; k < 7; k++) { const a = -2.9 + k * 0.45; x.beginPath(); x.moveTo(cx, 42); x.quadraticCurveTo(cx + Math.cos(a) * 7, 32, cx + Math.cos(a) * 13, 17 + Math.abs(Math.sin(a)) * 7); x.stroke(); } }
          else crown(x, cx, 28, 15, 16, L.map(c => U.shade(c, 0.1)), 26, rnd);
        } else {
          // дуб: коріння, стовбур, гілки
          bark(x, cx - 4, 38, 8, 22, '#5a3d28', rnd);
          x.fillStyle = '#4a3220'; x.beginPath(); x.moveTo(cx - 4, 58); x.lineTo(cx - 9, 62); x.lineTo(cx - 2, 60); x.closePath(); x.fill(); x.beginPath(); x.moveTo(cx + 4, 58); x.lineTo(cx + 9, 62); x.lineTo(cx + 2, 60); x.closePath(); x.fill();
          x.strokeStyle = '#4e3524'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 2, 42); x.lineTo(cx - 10, 32); x.moveTo(cx + 2, 42); x.lineTo(cx + 10, 33); x.stroke();
          if (bare) { x.strokeStyle = '#4a3626'; x.lineWidth = 2.4; for (let k = 0; k < 7; k++) { const a = -2.8 + k * 0.45; x.beginPath(); x.moveTo(cx, 40); x.quadraticCurveTo(cx + Math.cos(a) * 9, 30, cx + Math.cos(a) * 18, 16 + Math.abs(Math.sin(a)) * 8); x.stroke(); } x.fillStyle = 'rgba(255,255,255,0.75)'; x.fillRect(cx - 5, 38, 10, 2); }
          else crown(x, cx, 27, 22, 17, L, 40, rnd);
        }
      }
    }), { grain: 0.18, light: 0.1, dark: 0.18 });
  }
  GFX.plantSprite = function (def, growth, hp) {
    const stage = growth >= 1 ? 3 : growth > 0.66 ? 2 : growth > 0.25 ? 1 : 0;
    const key = def + stage; if (GFX.plantSprites[key]) return GFX.plantSprites[key];
    const pd = D.plants[def]; const rnd = U.rng(U.hashStr(key));
    const c = texture(TS, TS, (x) => {
      const blade = (px, py, h, lean, col, w) => { x.strokeStyle = col; x.lineWidth = w || 1.4; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + lean * 0.3, py - h * 0.6, px + lean, py - h); x.stroke(); };
      if (def === 'bush_berry') {
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.ellipse(17, 26, 12, 4, 0, 0, 6.3); x.fill();
        const s = stage === 0 ? 0.55 : stage === 1 ? 0.8 : 1; const L = ['#2f6a28', '#3f7c34', '#559046'];
        crown(x, 16, 19, 11 * s, 8 * s, L, 14, rnd, 24);
        if (stage === 3) for (let k = 0; k < 11; k++) { const bx = 8 + rnd() * 16, by = 11 + rnd() * 11; x.fillStyle = '#7a1230'; circle(x, bx + 0.4, by + 0.5, 2); x.fillStyle = '#d23a68'; circle(x, bx, by, 1.8); x.fillStyle = 'rgba(255,255,255,0.7)'; x.fillRect(bx - 0.8, by - 0.8, 0.9, 0.9); }
      } else if (def === 'wild_healroot' || def === 'healroot') {
        x.fillStyle = 'rgba(0,0,0,0.18)'; x.beginPath(); x.ellipse(16, 25, 7, 2.5, 0, 0, 6.3); x.fill();
        for (let k = 0; k < 4 + stage * 2; k++) {
          const a = -1.9 + k * 0.34, h = 4 + stage * 3 + rnd() * 2, lean = Math.cos(a) * (3 + stage);
          const lx = 16 + lean, ly = 25 - h;
          blade(16, 25, h, lean, ['#3a8a36', '#4fa046', '#62b856'][k % 3], 1 + stage * 0.35);
          x.fillStyle = ['#3a8a36', '#4fa046', '#62b856'][k % 3]; x.beginPath(); x.ellipse(lx, ly, 1 + stage * 0.5, 0.6 + stage * 0.25, a, 0, 6.3); x.fill();
          x.strokeStyle = '#a0bf73'; x.lineWidth = 0.4; x.beginPath(); x.moveTo(16,25); x.quadraticCurveTo(16+lean*0.3,25-h*0.6,lx,ly); x.stroke();
        }
        if (stage === 3) { for (let k = 0; k < 3; k++) { x.fillStyle = '#f2a2bc'; circle(x, 12 + k * 4, 14 + (k % 2) * 2, 2.1); x.fillStyle = '#fff2a0'; circle(x, 12 + k * 4, 14 + (k % 2) * 2, 0.8); } }
      } else {
        // борозни ґрунту
        for (let k = 0; k < 3; k++) { const fy = 7 + k * 9; x.fillStyle = 'rgba(40,24,10,0.38)'; x.fillRect(0, fy + 3, TS, 3); x.fillStyle = 'rgba(255,230,180,0.12)'; x.fillRect(0, fy + 2, TS, 1); }
        for (let k = 0; k < 22; k++) {
          x.fillStyle = k % 2 ? 'rgba(195,153,100,.18)' : 'rgba(36,24,17,.25)';
          x.beginPath(); x.ellipse(1 + rnd() * 30, 3 + rnd() * 28, 0.35 + rnd() * 0.65, 0.25 + rnd() * 0.35, rnd(), 0, 6.3); x.fill();
        }
        const cols = def === 'potato' ? ['#3d7a34', '#4f9040', '#2f6a2c'] : def === 'corn' ? ['#4f9a3c', '#62ae4a', '#3c8434'] : def === 'cotton' ? ['#4a8a3a', '#5c9c48', '#3c7a30'] : ['#6aa84a', '#5a9a40', '#82bc58'];
        const sz = [3, 5, 8, 10][stage];
        for (let rx = 0; rx < 3; rx++) for (let ry = 0; ry < (def === 'corn' ? 2 : 3); ry++) {
          const px = 6 + rx * 10 + (rnd() - 0.5) * 2, py = (def === 'corn' ? 18 + ry * 12 : 12 + ry * 9) + (rnd() - 0.5);
          x.fillStyle = 'rgba(0,0,0,0.18)'; x.beginPath(); x.ellipse(px + 1, py + 1, 3.5, 1.4, 0, 0, 6.3); x.fill();
          if (def === 'corn') {
            const h = sz + stage * 2; blade(px, py, h, (rnd() - 0.5) * 2, cols[0], 1.8);
            for (let b = 0; b < 2 + stage; b++) blade(px, py - h * (0.3 + b * 0.18), 4 + stage, (b % 2 ? 1 : -1) * (3 + stage), cols[1 + b % 2], 1.3);
            if (stage === 3) { x.fillStyle = '#e8c23a'; x.beginPath(); x.ellipse(px + 2, py - h * 0.55, 1.6, 3.2, 0.2, 0, 6.3); x.fill(); x.fillStyle = '#fff0a0'; x.fillRect(px + 1.5, py - h * 0.55 - 2, 1, 2); x.fillStyle = '#d8b030'; x.fillRect(px - 0.5, py - h, 3, 1.5); }
            if (stage >= 2) {
              x.strokeStyle = '#a1ba68'; x.lineWidth = 0.45;
              x.beginPath(); x.moveTo(px, py - 2); x.lineTo(px, py - h + 1); x.stroke();
              if (stage === 3) for (let k = 0; k < 4; k++) { x.fillStyle = k % 2 ? '#b99a35' : '#f4dc77'; circle(x, px + 2.2, py - h * 0.55 - 2 + k * 1.2, 0.45); }
            }
          } else if (def === 'cotton') {
            for (let b = 0; b < 4; b++) blade(px, py, sz * 0.7, (b - 1.5) * 2.2, cols[b % 3], 1.3);
            if (stage >= 2) for (let b = 0; b < 3; b++) { x.fillStyle = stage === 3 ? '#fcfcfc' : '#a8c890'; circle(x, px + (b - 1) * 2.8, py - sz * 0.55 - (b % 2) * 2, stage === 3 ? 2.3 : 1.2); if (stage === 3) { x.fillStyle = 'rgba(180,190,200,0.6)'; circle(x, px + (b - 1) * 2.8 + 0.6, py - sz * 0.55 - (b % 2) * 2 + 0.7, 1); } }
            if (stage === 3) for (let b = 0; b < 3; b++) {
              const bx = px + (b - 1) * 2.8, by = py - sz * 0.55 - (b % 2) * 2;
              x.fillStyle = '#fff8e9'; circle(x, bx - 0.8, by - 0.6, 1.2); circle(x, bx + 0.9, by - 0.8, 1.1);
              x.strokeStyle = '#89754f'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(bx - 1, by + 2); x.lineTo(bx, by + 1); x.lineTo(bx + 1.5, by + 2); x.stroke();
            }
          } else if (def === 'potato') {
            blade(px, py, sz * 0.8, 0.4, '#597d39', 1);
            for (let b = 0; b < 3 + stage; b++) {
              const a = -2.6 + b * 0.55, lx = px + Math.cos(a) * sz * 0.4, ly = py - 1 - sz * 0.4 + Math.sin(a) * sz * 0.25;
              x.fillStyle = cols[b % 3]; x.beginPath(); x.ellipse(lx, ly, 0.8 + stage * 0.65, 0.5 + stage * 0.35, a * 0.5, 0, 6.3); x.fill();
              x.strokeStyle = '#91ae68'; x.lineWidth = 0.4; x.beginPath(); x.moveTo(lx - 0.7, ly + 0.3); x.lineTo(lx + 1, ly - 0.4); x.stroke();
            }
            if (stage === 3) { x.fillStyle = '#f6f2f8'; circle(x, px, py - sz * 0.7, 1.4); circle(x, px + 3, py - sz * 0.5, 1.2); x.fillStyle = '#b48c50'; circle(x, px - 3, py + 1.5, 1.8); }
          } else {
            for (let b = 0; b < 5; b++) blade(px, py, sz + rnd() * 2, (b - 2) * (1 + stage * 0.6), cols[b % 3], 1.2);
            if (stage === 3) { for (let b = 0; b < 3; b++) { const hx = px + (b - 1) * 2.4; x.strokeStyle = '#d8c868'; x.lineWidth = 1; x.beginPath(); x.moveTo(hx, py - sz); x.quadraticCurveTo(hx + 2, py - sz - 3, hx + 3, py - sz + 1); x.stroke(); x.fillStyle = '#efe08a'; for (let q = 0; q < 3; q++) x.fillRect(hx + q * 0.8, py - sz - 2 + q, 1, 1.4); } }
            if (stage >= 2) for (let b = 0; b < 3; b++) {
              const hx = px + (b - 1) * 2.4, hy = py - sz - 1;
              x.strokeStyle = stage === 3 ? '#d2b867' : '#9ebb68'; x.lineWidth = 0.55;
              x.beginPath(); x.moveTo(hx, hy); x.quadraticCurveTo(hx + 4, hy - 3, hx + 4.5, hy + 2); x.stroke();
              for (let q = 0; q < 5; q++) { x.fillStyle = stage === 3 ? ['#ead69c', '#c7a85c'][q % 2] : '#adc17a'; x.beginPath(); x.ellipse(hx + 0.7 + q * 0.8, hy - 0.5 + q * q * 0.12, 0.45, 0.8, -0.5, 0, 6.3); x.fill(); }
            }
          }
        }
      }
    });
    GFX.plantSprites[key] = finish(c, { noOutline: true, grain: 0.12, light: 0.08, dark: 0.1 }); return GFX.plantSprites[key];
  };

  // ---------------------------------------------------------------
  //  Стіни, двері
  // ---------------------------------------------------------------
  GFX.wallCache = {};
  GFX.wallSprite = function (defKey, mask) {
    const key = defKey + mask; if (GFX.wallCache[key]) return GFX.wallCache[key];
    const d = D.bld[defKey]; const base = d.color; const rnd = U.rng(U.hashStr(defKey));
    const c = texture(TS, TS, (x) => {
      const t0 = groundTile(base, { low: 22, mid: 16, fine: 12, warm: 4 }, U.hashStr(defKey) % 997); x.drawImage(t0, 0, 0, TS, TS);
      if (defKey === 'wall_wood') {
        for (let k = 0; k < 4; k++) {
          x.fillStyle = U.rgba((rnd() < 0.5 ? '#ffffff' : '#000000'), 0.07); x.fillRect(0, k * 8, TS, 7);
          x.strokeStyle = 'rgba(30,16,6,0.28)'; x.lineWidth = 0.8; for (let g = 0; g < 3; g++) { const gy = k * 8 + 1.5 + g * 2; x.beginPath(); x.moveTo(0, gy); x.bezierCurveTo(10, gy + (rnd() - 0.5) * 2, 22, gy + (rnd() - 0.5) * 2, TS, gy); x.stroke(); }
          x.fillStyle = 'rgba(25,12,4,0.65)'; x.fillRect(0, k * 8 + 7, TS, 1); x.fillStyle = 'rgba(255,230,180,0.18)'; x.fillRect(0, k * 8, TS, 1);
          const kx = 4 + rnd() * 24; if (rnd() < 0.5) { x.fillStyle = 'rgba(40,20,6,0.6)'; x.beginPath(); x.ellipse(kx, k * 8 + 3.5, 1.8, 1.2, 0, 0, 6.3); x.fill(); }
          x.fillStyle = 'rgba(20,12,6,0.7)'; x.fillRect(3, k * 8 + 3, 1, 1); x.fillRect(28, k * 8 + 3, 1, 1);
        }
      } else if (defKey === 'wall_stone') {
        for (let r = 0; r < 4; r++) { const off = r % 2 ? 8 : 0; for (let q = -1; q < 3; q++) { const X = q * 16 - off + 1, Y = r * 8 + 1, w = 15, h = 7; const sh = (rnd() - 0.5) * 0.28; x.fillStyle = U.rgba(sh > 0 ? '#ffffff' : '#000000', Math.abs(sh)); x.fillRect(X, Y, w, h); x.fillStyle = 'rgba(255,255,255,0.28)'; x.fillRect(X, Y, w, 1); x.fillRect(X, Y, 1, h); x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(X, Y + h - 1, w, 1); x.fillRect(X + w - 1, Y, 1, h); for (let k = 0; k < 4; k++) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(X + 1 + rnd() * (w - 3), Y + 1 + rnd() * (h - 3), 1, 1); } } }
        x.fillStyle = 'rgba(30,26,22,0.55)'; for (let r = 0; r < 4; r++) x.fillRect(0, r * 8, TS, 1);
      } else {
        x.fillStyle = U.shade(base, 0.1); x.fillRect(2, 2, TS - 4, TS - 4);
        const r2 = U.rng(3); for (let k = 0; k < 26; k++) { x.fillStyle = r2() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'; x.fillRect(r2() * TS, 2, 1, TS - 4); }
        x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1; x.strokeRect(2.5, 2.5, TS - 5, TS - 5); x.strokeStyle = 'rgba(255,255,255,0.22)'; x.strokeRect(3.5, 3.5, TS - 7, TS - 7);
        for (const [px, py] of [[6, 6], [25, 6], [6, 25], [25, 25]]) { x.fillStyle = '#2a3036'; circle(x, px + 0.5, py + 0.5, 2); x.fillStyle = '#9aa6b0'; circle(x, px, py, 1.6); x.fillStyle = 'rgba(255,255,255,0.8)'; x.fillRect(px - 1, py - 1, 1, 1); }
        x.strokeStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.moveTo(5, 16); x.lineTo(27, 16); x.stroke(); x.strokeStyle = 'rgba(255,255,255,0.2)'; x.beginPath(); x.moveTo(5, 17); x.lineTo(27, 17); x.stroke();
      }
      if (!(mask & 1)) { x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(0, 0, TS, 3); x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(0, 3, TS, 1); }
      if (!(mask & 2)) { x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(TS - 3, 0, 3, TS); }
      if (!(mask & 4)) { const g = x.createLinearGradient(0, TS - 8, 0, TS); g.addColorStop(0, 'rgba(0,0,0,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0.62)'); x.fillStyle = g; x.fillRect(0, TS - 8, TS, 8); }
      if (!(mask & 8)) { x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(0, 0, 3, TS); }
    });
    GFX.wallCache[key] = c; return c;
  };

  // ---------------------------------------------------------------
  //  Спрайти будівель
  // ---------------------------------------------------------------
  GFX.bldCache = {};
  GFX.bldSprite = function (defKey, w, h) {
    const key = defKey + w + 'x' + h; if (GFX.bldCache[key]) return GFX.bldCache[key];
    const d = D.bld[defKey]; const W = w * TS, H = h * TS;
    const c = finish(texture(W, H, (x) => drawBld(x, d, defKey, W, H, w, h)), { grain: 0.10, light: 0.07, dark: 0.12, noOutline: true });
    GFX.bldCache[key] = c; return c;
  };
  function rg0(x, cx, cy, r0, r1, stops) { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); stops.forEach(s => g.addColorStop(s[0], s[1])); return g; }
  function drawBld(x, d, key, W, H, w, h) {
    const col = d.color; const rr = (X, Y, ww, hh, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + ww, Y, X + ww, Y + hh, r); x.arcTo(X + ww, Y + hh, X, Y + hh, r); x.arcTo(X, Y + hh, X, Y, r); x.arcTo(X, Y, X + ww, Y, r); x.closePath(); };
    const shadow = (px, py, pw, ph) => { x.fillStyle = 'rgba(0,0,0,0.22)'; rr(px + 2, py + 3, pw, ph, 3); x.fill(); };
    switch (key) {
      case 'bed': case 'hospital_bed': case 'sleeping_spot': {
        const medical = key === 'hospital_bed', ground = key === 'sleeping_spot', horizontal = W > H;
        // Зберігаємо габарити клітинки, лишаючи чистий простір навколо меблів.
        x.save(); if (horizontal) { x.translate(W, 0); x.rotate(Math.PI / 2); }
        const bw = horizontal ? H : W, bh = horizontal ? W : H;
        const left = bw * .19, top = bh * .08, width = bw * .62, height = bh * .83;
        x.fillStyle = 'rgba(20,16,12,.25)'; rr(left+1,top+2,width,height,1.6); x.fill();
        x.fillStyle = ground ? '#75684c' : medical ? '#48575a' : '#503722'; rr(left,top,width,height,1.5); x.fill();
        x.fillStyle = ground ? '#aa9a70' : medical ? '#a8b7b5' : '#a27345'; rr(left+1,top+1,width-2,height-2,1.2); x.fill();
        x.fillStyle = medical ? '#d9e0d8' : '#ddd2b2'; rr(left+2,top+2,width-4,height-4,1.2); x.fill();
        x.fillStyle = ground ? '#9d8d69' : medical ? '#718c88' : '#78906d'; rr(left+2,top+height*.36,width-4,height*.57,1); x.fill();
        x.fillStyle = 'rgba(255,250,220,.18)'; x.fillRect(left+3,top+height*.39,width-6,1);
        x.fillStyle = 'rgba(31,39,29,.16)'; x.fillRect(left+3,top+height*.79,width-6,1);
        x.fillStyle = '#efe9d7'; rr(left+3,top+3,width-6,Math.max(4,height*.23),1.5); x.fill();
        if (!ground) { x.fillStyle = medical ? '#6c7977' : '#6e472b'; x.fillRect(left,top-1,width,2); x.fillRect(left,top+height-1,width,2); }
        x.restore(); break;
      }
      case 'table': {
        shadow(4, 5, W-8, H-10);
        x.fillStyle = '#49301d'; rr(3, 4, W-6, H-8, 1.4); x.fill();
        x.fillStyle = '#95643a'; rr(4, 4, W-8, H-10, 1.1); x.fill();
        x.fillStyle = '#ac7949'; rr(5, 5, W-10, H-12, 1); x.fill();
        x.strokeStyle = 'rgba(75,43,23,.5)'; x.lineWidth = .55;
        for (let py=10; py<H-8; py+=5) { x.beginPath();x.moveTo(6,py);x.lineTo(W-6,py);x.stroke(); }
        x.strokeStyle = 'rgba(244,211,157,.25)'; x.beginPath();x.moveTo(6,6);x.lineTo(W-6,6);x.stroke();
        x.fillStyle = '#5a3923';for (const px of [7,W-8]) for (const py of [7,H-9]) {x.beginPath();x.arc(px,py,.55,0,6.3);x.fill();} break;
      }
      case 'chair': {
        shadow(9, 9, 14, 14); x.fillStyle='#49301d';rr(8,7,16,17,1.5);x.fill();
        x.fillStyle='#a37041';rr(9,9,14,13,1.2);x.fill();x.fillStyle='#bc8a55';x.fillRect(10,10,12,1);
        x.strokeStyle='rgba(73,42,23,.35)';x.lineWidth=.6;x.beginPath();x.moveTo(10,15);x.lineTo(22,15);x.moveTo(10,19);x.lineTo(22,19);x.stroke();
        x.fillStyle='#6d482b';rr(8,6,16,3,1);x.fill();break;
      }
      case 'workbench': case 'crafting_spot': {
        shadow(4,5,W-8,H-10); x.fillStyle='#48301d';rr(3,4,W-6,H-8,1.5);x.fill();
        x.fillStyle='#967047';rr(4,5,W-8,H-11,1.2);x.fill();x.strokeStyle='rgba(65,42,25,.4)';x.lineWidth=.6;
        for(let py=10;py<H-8;py+=5){x.beginPath();x.moveTo(6,py);x.lineTo(W-6,py);x.stroke();}
        x.fillStyle='#665039';x.fillRect(W*.18,H*.33,W*.22,2);x.fillStyle='#b3b9ad';x.fillRect(W*.18,H*.33,W*.09,2);
        x.fillStyle='#6d5940';x.fillRect(W*.67,H*.27,3,H*.31);x.fillStyle='#999e91';x.fillRect(W*.63,H*.27,8,2);break;
      }
      case 'salt_site': {
        shadow(4, 7, 24, 20); x.fillStyle = '#514238'; rr(3, 6, 26, 21, 2); x.fill();
        x.fillStyle = '#a38c6c'; rr(5, 8, 22, 16, 1); x.fill(); x.fillStyle = '#d4c5a4'; x.beginPath(); x.ellipse(17, 17, 8, 5, -.15, 0, 6.3); x.fill();
        x.fillStyle = '#f0e8d6'; for (let q = 0; q < 9; q++) x.fillRect(11 + (q * 7 % 12), 13 + (q * 3 % 8), 1.1, 1.1);
        x.strokeStyle = '#543a29'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(7, 25); x.lineTo(20, 9); x.stroke(); x.strokeStyle = '#b6c1bd'; x.lineWidth = 1.7; x.beginPath(); x.moveTo(16, 8); x.quadraticCurveTo(20, 4, 25, 8); x.stroke(); break;
      }
      case 'salvage_bench': {
        shadow(3, 5, W - 6, H - 10); x.fillStyle='#3b2c22'; rr(2, 4, W-4, H-8, 2); x.fill(); x.fillStyle='#8a694c'; rr(4, 6, W-8, H-12, 1); x.fill();
        x.strokeStyle='rgba(45,27,18,.4)'; x.lineWidth=.7; for(let y=11;y<H-6;y+=5){x.beginPath();x.moveTo(6,y);x.lineTo(W-6,y);x.stroke();}
        x.strokeStyle='#c4c9c2';x.lineWidth=2;x.beginPath();x.moveTo(10,10);x.lineTo(22,21);x.moveTo(22,10);x.lineTo(10,21);x.stroke();
        x.fillStyle='#525a5a';rr(W-20,9,12,11,2);x.fill();x.fillStyle='#a8b7ac';x.fillRect(W-18,11,8,2);break;
      }
      case 'salting_table': {
        shadow(3, 5, W - 6, H - 10); x.fillStyle = '#4b3424'; rr(2, 4, W - 4, H - 8, 2); x.fill();
        x.fillStyle = '#a3754f'; rr(4, 5, W - 8, H - 12, 1); x.fill(); x.strokeStyle = 'rgba(65,35,20,.45)'; x.lineWidth = 1;
        for (let py = 10; py < H - 7; py += 5) { x.beginPath(); x.moveTo(5, py); x.lineTo(W - 5, py); x.stroke(); }
        x.fillStyle = '#604329'; x.beginPath(); x.ellipse(W * .3, H * .46, 8, 7, 0, 0, 6.3); x.fill(); x.fillStyle = '#e3d9bf'; x.beginPath(); x.ellipse(W * .3, H * .43, 6, 4.5, 0, 0, 6.3); x.fill();
        x.fillStyle = '#7c3d35'; rr(W * .61, H * .25, 14, 12, 3); x.fill(); x.strokeStyle = '#e8d8b0'; x.lineWidth = 1; x.beginPath(); x.moveTo(W * .62, H * .39); x.lineTo(W * .8, H * .39); x.stroke(); break;
      }
      case 'stove': {
        shadow(2, 4, W - 4, H - 6); x.fillStyle = '#4a4a4e'; rr(2, 3, W - 4, H - 6, 3); x.fill(); x.fillStyle = '#2e2e32'; rr(4, 5, W - 8, H - 12, 2); x.fill();
        for (const bx of [W * 0.27, W * 0.73]) { x.strokeStyle = '#777'; x.lineWidth = 2; x.beginPath(); x.arc(bx, H * 0.42, 6, 0, 6.3); x.stroke(); x.beginPath(); x.arc(bx, H * 0.42, 3, 0, 6.3); x.stroke(); }
        x.fillStyle = '#9a9a9e'; x.fillRect(4, H - 10, W - 8, 3); break;
      }
      case 'brewery': { shadow(2, 4, W - 4, H - 6); x.fillStyle = '#4a3418'; rr(2, 3, W - 4, H - 6, 3); x.fill(); x.fillStyle = '#9a6a30'; rr(4, 5, W - 8, H - 12, 2); x.fill(); for (const bx of [W * 0.3, W * 0.7]) { x.fillStyle = '#6a4220'; x.beginPath(); x.ellipse(bx, H * 0.45, 9, 10, 0, 0, 6.3); x.fill(); x.strokeStyle = '#c8a050'; x.lineWidth = 1.6; for (const yy of [-5, 0, 5]) { x.beginPath(); x.ellipse(bx, H * 0.45 + yy, 9, 2, 0, 0, 6.3); x.stroke(); } x.fillStyle = '#e8b030'; x.fillRect(bx - 1.5, H * 0.45 + 6, 3, 4); } break; }
      case 'stonecutter': { shadow(2, 4, W - 4, H - 6); x.fillStyle = '#6a6a6a'; rr(2, 3, W - 4, H - 6, 2); x.fill(); x.fillStyle = '#9a9a98'; rr(4, 5, W - 8, H - 12, 2); x.fill(); x.fillStyle = '#c8c8c8'; x.beginPath(); x.arc(W * 0.35, H * 0.45, 8, 0, 6.3); x.fill(); x.strokeStyle = '#555'; x.lineWidth = 1; x.stroke(); x.fillStyle = '#7a7a7a'; x.fillRect(W * 0.55, H * 0.3, 14, 10); break; }
      case 'tailor_bench': { shadow(2, 4, W - 4, H - 6); x.fillStyle = '#6a3a4a'; rr(2, 3, W - 4, H - 6, 2); x.fill(); x.fillStyle = '#c8a8b4'; rr(4, 5, W - 8, H - 12, 2); x.fill(); x.fillStyle = '#e6e6e6'; x.fillRect(10, 10, 14, 9); x.fillStyle = '#d44'; x.beginPath(); x.arc(44, 14, 5, 0, 6.3); x.fill(); x.fillStyle = '#4a8'; x.fillRect(34, 18, 12, 4); break; }
      case 'machining': { shadow(2, 4, W - 4, H - 6); x.fillStyle = '#3e4a56'; rr(2, 3, W - 4, H - 6, 3); x.fill(); x.fillStyle = '#6a7a88'; rr(4, 5, W - 8, H - 12, 2); x.fill(); x.fillStyle = '#c80'; x.fillRect(8, 8, 18, 6); x.strokeStyle = '#222'; x.lineWidth = 2; x.beginPath(); x.arc(44, 15, 7, 0, 6.3); x.stroke(); for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(44, 15); x.lineTo(44 + Math.cos(k) * 10, 15 + Math.sin(k) * 10); x.stroke(); } x.fillStyle = '#3df'; x.fillRect(30, H - 12, 6, 3); break; }
      case 'research_bench': { shadow(2, 4, W - 4, H - 6); x.fillStyle = '#34485c'; rr(2, 3, W - 4, H - 6, 3); x.fill(); x.fillStyle = '#5a7a96'; rr(4, 5, W - 8, H - 12, 2); x.fill(); x.fillStyle = '#0c2236'; x.fillRect(8, 8, 26, 14); x.fillStyle = '#4ff'; for (let k = 0; k < 4; k++) x.fillRect(10, 10 + k * 3, 6 + (k * 7) % 14, 1); x.fillStyle = '#ddd'; x.fillRect(40, 10, 16, 10); x.strokeStyle = '#444'; x.strokeRect(40.5, 10.5, 15, 9); break; }
      case 'heater': { shadow(4, 4, 24, 24); x.fillStyle = '#4a4a4e'; rr(4, 4, 24, 24, 3); x.fill(); x.fillStyle = '#c3422a'; for (let k = 0; k < 4; k++) x.fillRect(7, 8 + k * 5, 18, 2.5); break; }
      case 'cooler': { shadow(4, 4, 24, 24); x.fillStyle = '#4a5560'; rr(4, 4, 24, 24, 3); x.fill(); x.fillStyle = '#8ac'; x.beginPath(); x.arc(16, 16, 8, 0, 6.3); x.fill(); x.strokeStyle = '#246'; x.lineWidth = 2; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(16, 16); x.lineTo(16 + Math.cos(k * 2.1) * 8, 16 + Math.sin(k * 2.1) * 8); x.stroke(); } break; }
      case 'lamp': { x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.ellipse(18, 24, 6, 3, 0, 0, 6.3); x.fill(); x.fillStyle = '#555'; x.beginPath(); x.arc(16, 16, 4, 0, 6.3); x.fill(); x.fillStyle = '#f4e4a8'; x.beginPath(); x.arc(16, 14, 6, 0, 6.3); x.fill(); x.fillStyle = '#fff6d0'; x.beginPath(); x.arc(15, 12, 2.5, 0, 6.3); x.fill(); break; }
      case 'torch': { x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.ellipse(18, 26, 5, 2.5, 0, 0, 6.3); x.fill(); x.fillStyle = '#6a4a2a'; x.fillRect(14, 12, 4, 14); x.fillStyle = '#2a2a2a'; x.fillRect(12, 8, 8, 6); break; }
      case 'campfire': { x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.ellipse(17, 24, 11, 4, 0, 0, 6.3); x.fill(); x.fillStyle = '#777'; for (let k = 0; k < 9; k++) { x.beginPath(); x.arc(16 + Math.cos(k * 0.7) * 11, 19 + Math.sin(k * 0.7) * 6, 2.4, 0, 6.3); x.fill(); } x.strokeStyle = '#4a3020'; x.lineWidth = 3; x.beginPath(); x.moveTo(9, 22); x.lineTo(23, 17); x.moveTo(9, 17); x.lineTo(23, 22); x.stroke(); break; }
      case 'conduit': { x.fillStyle = '#7a4a1a'; x.fillRect(13, 13, 6, 6); break; }
      case 'solar': { shadow(2, 2, W - 4, H - 4); x.fillStyle = '#2a2e38'; rr(2, 2, W - 4, H - 4, 3); x.fill(); for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const g = x.createLinearGradient(0, 0, W, H); x.fillStyle = (a + b) % 2 ? '#2c5da8' : '#3a70c0'; x.fillRect(4 + a * (W - 8) / 4 + 1, 4 + b * (H - 8) / 4 + 1, (W - 8) / 4 - 2, (H - 8) / 4 - 2); } x.fillStyle = 'rgba(255,255,255,0.18)'; x.beginPath(); x.moveTo(4, 4); x.lineTo(W * 0.7, 4); x.lineTo(4, H * 0.7); x.fill(); break; }
      case 'wood_gen': { shadow(2, 2, W - 4, H - 4); x.fillStyle = '#4a4e54'; rr(2, 2, W - 4, H - 4, 4); x.fill(); x.fillStyle = '#6a7078'; rr(5, 5, W - 10, 24, 3); x.fill(); x.fillStyle = '#222'; x.fillRect(W / 2 - 6, H - 22, 12, 12); x.fillStyle = '#8a8'; x.beginPath(); x.arc(W / 2, 17, 6, 0, 6.3); x.fill(); x.fillStyle = '#3a3a3a'; x.fillRect(W - 12, 6, 6, 16); break; }
      case 'battery': { shadow(4, 4, 24, 24); x.fillStyle = '#334'; rr(4, 4, 24, 24, 3); x.fill(); x.fillStyle = '#4c4'; x.fillRect(8, 8, 16, 5); x.fillStyle = '#4c4'; x.fillRect(8, 15, 16, 5); x.fillStyle = '#ccc'; x.fillRect(13, 2, 6, 3); break; }
      case 'sandbag': { for (let r = 0; r < 2; r++) for (let q = 0; q < 3; q++) { x.fillStyle = r ? '#a89060' : '#b8a070'; rr(3 + q * 9 + r * 4, 6 + r * 9, 11, 10, 4); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 1; x.stroke(); } break; }
      case 'turret': { shadow(3, 3, 26, 26); x.fillStyle = '#3d4650'; x.beginPath(); x.arc(16, 16, 12, 0, 6.3); x.fill(); x.fillStyle = '#5a6672'; x.beginPath(); x.arc(16, 16, 9, 0, 6.3); x.fill(); x.fillStyle = '#2a3036'; x.beginPath(); x.arc(16, 16, 4, 0, 6.3); x.fill(); break; }
      case 'horseshoes': { x.fillStyle = '#5a4a38'; x.fillRect(4, 6, 24, 20); x.fillStyle = '#8a7a5a'; x.fillRect(5, 7, 22, 18); x.fillStyle = '#888'; x.fillRect(9, 15, 2, 6); x.fillRect(21, 11, 2, 6); x.strokeStyle = '#aaa'; x.lineWidth = 1.5; x.beginPath(); x.arc(15, 12, 3, 0.4, 5.6); x.stroke(); break; }
      case 'chess': { shadow(3, 3, 26, 26); x.fillStyle = '#3a2a1a'; rr(3, 3, 26, 26, 2); x.fill(); for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { x.fillStyle = (a + b) % 2 ? '#c8b080' : '#5a4028'; x.fillRect(5 + a * 3.7, 5 + b * 3.7, 3.7, 3.7); } x.fillStyle = '#eee'; x.beginPath(); x.arc(12, 12, 2, 0, 6.3); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.arc(21, 20, 2, 0, 6.3); x.fill(); break; }
      case 'tv': { shadow(2, 4, W - 4, H - 8); x.fillStyle = '#16191d'; rr(2, 4, W - 4, H - 12, 3); x.fill(); x.fillStyle = '#2a4a6a'; rr(5, 7, W - 10, H - 18, 2); x.fill(); x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(7, 9, 14, 3); break; }
      case 'grave': { x.fillStyle = '#5a4630'; rr(5, 3, W - 10, H - 6, 6); x.fill(); x.fillStyle = '#6a5a40'; rr(7, 6, W - 14, H - 14, 5); x.fill(); x.fillStyle = '#9a9a98'; rr(10, H - 22, 12, 14, 4); x.fill(); x.fillStyle = '#6a6a68'; x.fillRect(15, H - 20, 2, 10); x.fillRect(12, H - 17, 8, 2); break; }
      case 'ship_wreck': {
        const rnd = U.rng(77);
        // випалена земля
        x.save(); x.translate(80, 52); x.scale(1, 0.62); x.fillStyle = rg0(x, 0, 0, 6, 78, [[0, 'rgba(14,10,8,0.8)'], [0.6, 'rgba(24,18,12,0.4)'], [1, 'rgba(24,18,12,0)']]); x.fillRect(-80, -80, 160, 160); x.restore();
        // відвали ґрунту
        for (let k = 0; k < 9; k++) { x.fillStyle = k % 2 ? '#5a4630' : '#6a5238'; x.beginPath(); x.ellipse(8 + k * 4, 40 + (k % 3) * 9, 9 - k * 0.4, 6, 0.3, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,230,190,0.15)'; x.fillRect(4 + k * 4, 34 + (k % 3) * 9, 5, 1); }
        // тінь корпусу
        x.fillStyle = 'rgba(0,0,0,0.38)'; x.beginPath(); x.ellipse(86, 66, 70, 10, 0, 0, 6.3); x.fill();
        const hull = (x0, x1, y0, y1, noseR) => {
          const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#d8dee6'); g.addColorStop(0.25, '#aab4c0'); g.addColorStop(0.6, '#7a8794'); g.addColorStop(1, '#3a4450'); x.fillStyle = g;
          x.beginPath(); x.moveTo(x0, y0 + 6); x.quadraticCurveTo(x0, y0, x0 + 6, y0); x.lineTo(x1 - (noseR || 0), y0); if (noseR) { x.quadraticCurveTo(x1 + 4, y0 + 2, x1 + 6, (y0 + y1) / 2); x.quadraticCurveTo(x1 + 4, y1 - 2, x1 - noseR, y1); } else { x.lineTo(x1, y0 + 2); x.lineTo(x1 - 3, (y0 + y1) / 2); x.lineTo(x1, y1 - 3); } x.lineTo(x0 + 6, y1); x.quadraticCurveTo(x0, y1, x0, y1 - 6); x.closePath(); x.fill();
          x.save();
          x.clip();
          // Fine scratches follow the length of the hull, with a polished shoulder.
          for (let i = 0; i < 45; i++) {
            const px = x0 + rnd() * (x1 - x0);
            const py = y0 + 2 + rnd() * (y1 - y0 - 4);
            x.fillStyle = i % 3 ? 'rgba(232,244,255,0.16)' : 'rgba(30,39,44,0.32)';
            x.fillRect(px, py, 1.4 + rnd() * 7, 0.35 + rnd() * 0.4);
          }
          x.fillStyle = 'rgba(218,236,246,0.38)';
          x.fillRect(x0 + 2, y0 + 2, x1 - x0 - 3, 0.8);
          x.restore();
        };
        // задня частина
        hull(22, 78, 18, 68, 0);
        // носова частина (нахилена)
        x.save(); x.translate(104, 46); x.rotate(0.07); x.translate(-104, -46); hull(96, 150, 20, 70, 26); x.restore();
        // червона смуга і панелі
        x.fillStyle = '#b03a2a'; x.fillRect(30, 32, 48, 6); x.save(); x.translate(104, 46); x.rotate(0.07); x.translate(-104, -46); x.fillRect(96, 34, 44, 6); x.restore();
        x.strokeStyle = 'rgba(20,26,34,0.65)'; x.lineWidth = 1; for (const px of [38, 52, 66]) { x.beginPath(); x.moveTo(px, 19); x.lineTo(px, 67); x.stroke(); x.strokeStyle = 'rgba(255,255,255,0.25)'; x.beginPath(); x.moveTo(px + 1, 19); x.lineTo(px + 1, 67); x.stroke(); x.strokeStyle = 'rgba(20,26,34,0.65)'; }
        for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(26 + k * 3.6, 21, 1.4, 1.4); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(26 + k * 3.6, 65, 1.4, 1.4); }
        // ілюмінатори
        for (const [px, py, cr] of [[44, 26, 0], [58, 26, 1], [114, 28, 0], [130, 30, 1]]) { x.fillStyle = '#20303c'; x.beginPath(); x.arc(px, py, 5, 0, 6.3); x.fill(); x.fillStyle = cr ? '#1a2630' : '#5fb0d8'; x.beginPath(); x.arc(px, py, 3.6, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.7)'; x.fillRect(px - 2, py - 2, 1.5, 1.5); if (cr) { x.strokeStyle = 'rgba(220,240,255,0.8)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(px - 3, py - 3); x.lineTo(px + 3, py + 3); x.moveTo(px + 1, py - 3); x.lineTo(px - 2, py + 3); x.stroke(); } }
        // напис
        x.fillStyle = 'rgba(30,40,56,0.85)'; x.font = 'bold 8px sans-serif'; x.fillText('ЗОРЯ-7', 30, 54);
        // розрив: інтер'єр
        x.fillStyle = '#10080a'; x.beginPath(); x.moveTo(76, 16); x.lineTo(84, 24); x.lineTo(80, 32); x.lineTo(88, 40); x.lineTo(82, 50); x.lineTo(90, 60); x.lineTo(84, 72); x.lineTo(104, 74); x.lineTo(100, 62); x.lineTo(108, 50); x.lineTo(100, 38); x.lineTo(106, 26); x.lineTo(98, 18); x.closePath(); x.fill();
        x.fillStyle = rg0(x, 92, 54, 2, 22, [[0, 'rgba(255,170,60,0.65)'], [1, 'rgba(255,100,20,0)']]); x.fillRect(70, 20, 40, 56);
        x.strokeStyle = '#d6a020'; x.lineWidth = 1.2; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(80 + k * 6, 24 + k * 4); x.quadraticCurveTo(90, 40 + k * 5, 86 + k * 4, 62); x.stroke(); } x.strokeStyle = '#c03a2a'; x.beginPath(); x.moveTo(84, 30); x.quadraticCurveTo(94, 44, 88, 58); x.stroke();
        // зламаний трап
        x.fillStyle = '#7a8490'; x.beginPath(); x.moveTo(82, 66); x.lineTo(104, 66); x.lineTo(112, 92); x.lineTo(74, 94); x.closePath(); x.fill(); x.fillStyle = 'rgba(255,255,255,0.22)'; x.beginPath(); x.moveTo(82, 66); x.lineTo(104, 66); x.lineTo(104, 70); x.lineTo(82, 70); x.closePath(); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1; for (let k = 0; k < 5; k++) { x.beginPath(); x.moveTo(81 - k * 1.5, 72 + k * 4.5); x.lineTo(105 + k * 1.5, 72 + k * 4.5); x.stroke(); }
        x.fillStyle = 'rgba(40,30,20,0.5)'; x.beginPath(); x.moveTo(74, 94); x.lineTo(112, 92); x.lineTo(114, 96); x.lineTo(72, 96); x.closePath(); x.fill();
        // двигуни
        for (const py of [26, 40, 54]) { x.fillStyle = '#20252b'; x.beginPath(); x.moveTo(22, py - 6); x.lineTo(10, py - 9); x.lineTo(10, py + 9); x.lineTo(22, py + 6); x.closePath(); x.fill(); x.fillStyle = '#4a3a30'; x.beginPath(); x.ellipse(10, py, 2.5, 9, 0, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,120,30,0.5)'; x.beginPath(); x.ellipse(11, py, 1.5, 5, 0, 0, 6.3); x.fill(); }
        // зім'ятий стабілізатор
        x.fillStyle = '#8a2a22'; x.beginPath(); x.moveTo(40, 18); x.lineTo(30, 6); x.lineTo(34, 3); x.lineTo(54, 16); x.closePath(); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.5)'; x.stroke(); x.fillStyle = '#5a1a14'; x.beginPath(); x.moveTo(120, 70); x.lineTo(136, 82); x.lineTo(130, 86); x.lineTo(112, 72); x.closePath(); x.fill();
        // сажа
        x.fillStyle = rg0(x, 90, 46, 4, 42, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); x.fillRect(0, 0, W, H); x.fillStyle = rg0(x, 134, 46, 3, 22, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); x.fillRect(0, 0, W, H);
        // уламки та жарини
        for (let k = 0; k < 14; k++) { const px = 8 + rnd() * 144, py = 6 + rnd() * 84; if (px > 22 && px < 150 && py > 18 && py < 68) continue; x.fillStyle = k % 3 ? '#6a7480' : '#9aa4ae'; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 2 + rnd() * 5, py + rnd() * 3); x.lineTo(px + rnd() * 4, py + 3 + rnd() * 3); x.closePath(); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 0.6; x.stroke(); }
        for (let k = 0; k < 18; k++) { x.fillStyle = k % 2 ? 'rgba(255,140,40,0.9)' : 'rgba(255,200,80,0.9)'; x.fillRect(rnd() * 150 + 4, rnd() * 90 + 3, 1.4, 1.4); }
        break;
      }
      case 'pod_wreck': { x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.ellipse(17, 20, 14, 10, 0, 0, 6.3); x.fill(); x.fillStyle = '#4a4a50'; x.beginPath(); x.arc(16, 15, 12, 0, 6.3); x.fill(); x.fillStyle = '#6a6a72'; x.beginPath(); x.arc(14, 13, 8, 0, 6.3); x.fill(); x.fillStyle = '#222'; x.beginPath(); x.ellipse(18, 18, 6, 4, 0.5, 0, 6.3); x.fill(); x.strokeStyle = '#1a1a1a'; x.lineWidth = 1; x.beginPath(); x.moveTo(5, 12); x.lineTo(14, 16); x.lineTo(24, 8); x.stroke(); break; }
      case 'ship_engine': { shadow(2, 2, W - 4, H - 4); x.fillStyle = '#4a5460'; rr(2, 2, W - 4, H - 4, 6); x.fill(); x.fillStyle = '#7a8a9a'; rr(6, 6, W - 12, H - 12, 5); x.fill(); x.fillStyle = '#1a2a3a'; x.beginPath(); x.arc(W / 2, H / 2, 18, 0, 6.3); x.fill(); x.fillStyle = '#3df'; x.beginPath(); x.arc(W / 2, H / 2, 10, 0, 6.3); x.fill(); x.fillStyle = '#cff'; x.beginPath(); x.arc(W / 2, H / 2, 4, 0, 6.3); x.fill(); break; }
      default: { shadow(3, 3, W - 6, H - 6); x.fillStyle = col; rr(3, 3, W - 6, H - 6, 3); x.fill(); }
    }
  }
  GFX.doorSprite = function (defKey, horiz) {
    const key = 'door' + defKey + horiz; if (GFX.bldCache[key]) return GFX.bldCache[key];
    const base = D.bld[defKey].color;
    const c = texture(TS, TS, (x) => {
      x.fillStyle = U.shade(base, -0.35); x.fillRect(0, 0, TS, TS);
      x.fillStyle = base; if (horiz) x.fillRect(2, 8, TS - 4, 16); else x.fillRect(8, 2, 16, TS - 4);
      x.fillStyle = 'rgba(255,255,255,0.15)'; if (horiz) x.fillRect(2, 8, TS - 4, 2); else x.fillRect(8, 2, 2, TS - 4);
      x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 1; if (horiz) x.strokeRect(2.5, 8.5, TS - 5, 15); else x.strokeRect(8.5, 2.5, 15, TS - 5);
      x.fillStyle = '#d4c060'; x.beginPath(); x.arc(horiz ? 24 : 16, horiz ? 16 : 24, 1.8, 0, 6.3); x.fill();
    });
    finish(c, { noOutline: true, grain: 0.3 }); GFX.bldCache[key] = c; return c;
  };

  // ---------------------------------------------------------------
  //  Іконки предметів
  // ---------------------------------------------------------------
  GFX.itemIcons = {};
  // Рукописні атласи з прозорістю: кожна клітинка 512×512.
  const itemAtlas = [new Image(), new Image()];
  const itemAtlasCells = {
    wood:[0,0,0], steel:[0,1,0], silver:[0,2,0], components:[0,0,1], cloth:[0,1,1],
    stone_chunk:[1,0,0], stone_block:[1,1,0], gold:[1,2,0], medicine:[1,0,1],
    meal_simple:[1,1,1], berries:[1,2,1]
  };
  GFX.hasDetailedItem = def => { const cell = itemAtlasCells[def]; return !!(cell && itemAtlas[cell[0]].complete && itemAtlas[cell[0]].naturalWidth); };
  itemAtlas.forEach((img, index) => {
    img.onload = () => { for (const key in itemAtlasCells) if (itemAtlasCells[key][0] === index) delete GFX.itemIcons[key]; };
  });
  itemAtlas[0].src = 'assets/items-resources.png'; itemAtlas[1].src = 'assets/items-supplies.png';
  // деталізація іконок: фаски по краях, зерно матеріалу, товстіший контур
  function detailPass(c, seed) {
    const W = c.width, H = c.height, x = c.getContext('2d'); const im = x.getImageData(0, 0, W, H), d = im.data;
    // тверда маска предмета (без м'якої тіні)
    const mk2 = () => { const m = document.createElement('canvas'); m.width = W; m.height = H; return m; };
    const mask = mk2(), mx = mask.getContext('2d'); const mi = mx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { const solid = d[i * 4 + 3] > 150; mi.data[i * 4 + 3] = solid ? 255 : 0; mi.data[i * 4] = mi.data[i * 4 + 1] = mi.data[i * 4 + 2] = 255; }
    mx.putImageData(mi, 0, 0);
    // зерно матеріалу (двооктавний шум)
    const hs = (a, b) => { let h = (a * 374761393 + b * 668265263 + seed) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) { const i = (yy * W + xx) * 4; if (mi.data[i + 3] === 0) continue; const n = (hs(xx >> 2, yy >> 2) - 0.5) * 16 + (hs(xx >> 1, yy >> 1) - 0.5) * 12 + (hs(xx, yy) - 0.5) * 6; d[i] = Math.max(0, Math.min(255, d[i] + n)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n)); }
    x.putImageData(im, 0, 0);
    const edge = (dx, dy, col) => { const e = mk2(), ex = e.getContext('2d'); ex.drawImage(mask, 0, 0); ex.globalCompositeOperation = 'destination-out'; ex.drawImage(mask, dx, dy); ex.globalCompositeOperation = 'source-in'; ex.fillStyle = col; ex.fillRect(0, 0, W, H); return e; };
    x.globalCompositeOperation = 'source-atop';
    x.drawImage(edge(0, 3, 'rgba(255,255,255,0.42)'), 0, 0); x.drawImage(edge(3, 0, 'rgba(255,255,255,0.22)'), 0, 0);
    x.drawImage(edge(0, -4, 'rgba(0,0,10,0.42)'), 0, 0); x.drawImage(edge(-3, 0, 'rgba(0,0,10,0.28)'), 0, 0);
    // внутрішня тінь: ще раз тонкий темний край навколо
    x.drawImage(edge(2, 2, 'rgba(255,255,255,0.12)'), 0, 0); x.drawImage(edge(-2, -2, 'rgba(0,0,0,0.18)'), 0, 0);
    x.globalCompositeOperation = 'destination-over';
    const ol = mk2(), ox = ol.getContext('2d'); ox.drawImage(mask, 0, 0); ox.globalCompositeOperation = 'source-in'; ox.fillStyle = 'rgba(14,10,8,0.92)'; ox.fillRect(0, 0, W, H);
    for (const [ddx, ddy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]]) x.drawImage(ol, ddx, ddy);
    x.globalCompositeOperation = 'source-over';
  }
  GFX.itemIcon = function (def) {
    if (GFX.itemIcons[def]) return GFX.itemIcons[def];
    const cell = itemAtlasCells[def];
    if (GFX.hasDetailedItem(def)) {
      const icon = mk(128, 128), x = icon.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(itemAtlas[cell[0]], cell[1] * 512, cell[2] * 512, 512, 512, 0, 0, 128, 128);
      GFX.itemIcons[def] = icon; return icon;
    }
    const d = D.items[def]; const col = d.color; const rnd = U.rng(U.hashStr(def));
    const c = mk(128, 128, (x) => {
      x.scale(4, 4);
      const sg = x.createRadialGradient(16, 22, 1, 16, 22, 11); sg.addColorStop(0, 'rgba(0,0,0,0.42)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sg; x.beginPath(); x.ellipse(16, 22.5, 11, 4.6, 0, 0, 6.3); x.fill();
      const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
      switch (def) {
        case 'wood': for (let k = 0; k < 3; k++) { x.fillStyle = '#7a5226'; rr(6, 8 + k * 5, 20, 5, 2); x.fill(); x.fillStyle = '#b88850'; x.beginPath(); x.ellipse(24, 10.5 + k * 5, 2, 2.4, 0, 0, 6.3); x.fill(); } break;
        case 'stone_chunk': x.fillStyle = '#8e8e8e'; x.beginPath(); x.moveTo(7, 20); x.lineTo(10, 10); x.lineTo(19, 8); x.lineTo(25, 15); x.lineTo(22, 22); x.closePath(); x.fill(); x.fillStyle = 'rgba(255,255,255,0.25)'; x.beginPath(); x.moveTo(10, 10); x.lineTo(19, 8); x.lineTo(16, 15); x.fill(); break;
        case 'stone_block': for (const [a, b] of [[6, 14], [15, 14], [10, 7]]) { x.fillStyle = '#a2a2a2'; rr(a, b, 11, 8, 1); x.fill(); x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(a, b, 11, 2); } break;
        case 'steel': for (let k = 0; k < 3; k++) { x.fillStyle = '#a5b8cc'; x.fillRect(6 + k * 2, 9 + k * 4, 18, 4); x.fillStyle = '#d4e2f0'; x.fillRect(6 + k * 2, 9 + k * 4, 18, 1); } break;
        case 'silver': for (let k = 0; k < 6; k++) { x.fillStyle = '#d6d6e0'; x.beginPath(); x.arc(10 + (k % 3) * 6, 12 + Math.floor(k / 3) * 6, 3.4, 0, 6.3); x.fill(); x.strokeStyle = '#8a8a96'; x.lineWidth = 1; x.stroke(); } break;
        case 'gold': for (let k = 0; k < 4; k++) { x.fillStyle = '#f0c43a'; x.beginPath(); x.arc(10 + (k % 2) * 8, 12 + Math.floor(k / 2) * 7, 4, 0, 6.3); x.fill(); x.fillStyle = '#fff2a0'; x.fillRect(8 + (k % 2) * 8, 10 + Math.floor(k / 2) * 7, 2, 2); } break;
        case 'components': x.fillStyle = '#2a5a3a'; rr(6, 8, 20, 15, 2); x.fill(); x.fillStyle = '#c9923a'; for (let k = 0; k < 5; k++) x.fillRect(8 + k * 4, 10, 2, 4); x.fillStyle = '#222'; x.fillRect(12, 16, 8, 5); break;
        case 'cloth': x.fillStyle = '#d9d2c0'; rr(6, 9, 20, 12, 3); x.fill(); x.fillStyle = '#b8b09a'; x.fillRect(8, 12, 16, 1); x.fillRect(8, 16, 16, 1); break;
        case 'leather': x.fillStyle = '#a86f3f'; x.beginPath(); x.moveTo(6, 10); x.quadraticCurveTo(16, 6, 26, 10); x.lineTo(24, 22); x.quadraticCurveTo(16, 25, 8, 22); x.closePath(); x.fill(); x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(10, 14, 12, 2); break;
        case 'cotton': for (let k = 0; k < 4; k++) { x.fillStyle = '#f8f8f8'; x.beginPath(); x.arc(11 + (k % 2) * 9, 13 + Math.floor(k / 2) * 6, 5, 0, 6.3); x.fill(); } break;
        case 'berries': for (let k = 0; k < 9; k++) { x.fillStyle = '#c2305a'; x.beginPath(); x.arc(8 + rnd() * 16, 10 + rnd() * 10, 2.8, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(8 + rnd() * 14, 10 + rnd() * 9, 1, 1); } break;
        case 'rice': for (let k = 0; k < 16; k++) { x.fillStyle = '#efe6bc'; x.fillRect(7 + rnd() * 17, 9 + rnd() * 11, 3, 1.5); } break;
        case 'potato': for (let k = 0; k < 3; k++) { x.fillStyle = '#b48c50'; x.beginPath(); x.ellipse(10 + k * 6, 14 + (k % 2) * 4, 5, 4, 0.3, 0, 6.3); x.fill(); x.fillStyle = '#8a6a38'; x.fillRect(9 + k * 6, 14 + (k % 2) * 4, 1.5, 1.5); } break;
        case 'corn': for (let k = 0; k < 2; k++) { x.fillStyle = '#e8c23a'; x.beginPath(); x.ellipse(12 + k * 8, 15, 3.4, 8, 0.25, 0, 6.3); x.fill(); x.fillStyle = '#5a9a3a'; x.beginPath(); x.moveTo(12 + k * 8, 22); x.lineTo(9 + k * 8, 14); x.lineTo(15 + k * 8, 14); x.fill(); } break;
        case 'meat': x.fillStyle = '#b33a3a'; rr(7, 9, 18, 12, 5); x.fill(); x.fillStyle = '#e8c8b8'; x.fillRect(11, 11, 8, 3); x.fillStyle = 'rgba(255,255,255,0.2)'; x.fillRect(9, 10, 6, 2); break;
        case 'meal_simple': case 'meal_fine': x.fillStyle = '#e9e9e9'; x.beginPath(); x.arc(16, 16, 9, 0, 6.3); x.fill(); x.strokeStyle = '#9a9a9a'; x.lineWidth = 1; x.stroke(); x.fillStyle = col; x.beginPath(); x.arc(16, 16, 6, 0, 6.3); x.fill(); if (def === 'meal_fine') { x.fillStyle = '#5ab04a'; x.fillRect(13, 13, 3, 3); x.fillStyle = '#e8d26a'; x.fillRect(17, 17, 3, 3); } break;
        case 'healroot': x.strokeStyle = '#6ab45a'; x.lineWidth = 2; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(16, 22); x.quadraticCurveTo(16 + (k - 1.5) * 3, 14, 16 + (k - 1.5) * 5, 8); x.stroke(); } x.fillStyle = '#e48aa0'; x.beginPath(); x.arc(16, 22, 3, 0, 6.3); x.fill(); break;
        case 'prost_leg': x.fillStyle = '#7a4a22'; x.fillRect(13, 6, 6, 5); x.fillStyle = '#a06a34'; x.fillRect(14, 11, 4, 14); x.fillStyle = '#4a2a10'; x.fillRect(12, 25, 8, 3); x.fillStyle = '#c28a50'; x.fillRect(14, 11, 1.5, 14); break;
        case 'prost_arm': x.fillStyle = '#a06a34'; x.fillRect(9, 9, 5, 15); x.strokeStyle = '#6a6a72'; x.lineWidth = 2.5; x.beginPath(); x.arc(16, 23, 6, 3.3, 5.6); x.stroke(); x.fillStyle = '#4a2a10'; x.fillRect(8, 7, 7, 3); break;
        case 'bionic_leg': x.fillStyle = '#9fb4c0'; rr(11, 5, 10, 8, 3); x.fill(); x.fillStyle = '#7a8e9a'; x.fillRect(13, 13, 6, 12); x.fillStyle = '#6ad0e8'; x.fillRect(15.5, 8, 1.5, 15); x.fillStyle = '#4a5a64'; rr(10, 24, 12, 4, 1); x.fill(); break;
        case 'bionic_arm': x.fillStyle = '#9fb4c0'; rr(9, 6, 7, 18, 3); x.fill(); x.fillStyle = '#6ad0e8'; x.fillRect(12, 8, 1.5, 14); x.fillStyle = '#4a5a64'; rr(8, 22, 10, 6, 2); x.fill(); x.fillStyle = '#c8d6de'; x.fillRect(19, 12, 3, 8); break;
        case 'pemmican': x.fillStyle = '#6a3018'; rr(7, 12, 18, 9, 3); x.fill(); x.fillStyle = '#a05a30'; rr(8, 12, 16, 5, 2); x.fill(); x.strokeStyle = '#d8b878'; x.lineWidth = 1.2; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(11 + k * 5, 12); x.lineTo(11 + k * 5, 21); x.stroke(); } break;
        case 'meal_sausage': x.fillStyle = '#d8c8a0'; x.beginPath(); x.ellipse(16, 20, 12, 4, 0, 0, 6.3); x.fill(); x.strokeStyle = '#7a2a1a'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(8, 18); x.quadraticCurveTo(16, 11, 24, 17); x.stroke(); x.strokeStyle = '#c0583a'; x.lineWidth = 3; x.beginPath(); x.moveTo(8, 18); x.quadraticCurveTo(16, 11, 24, 17); x.stroke(); break;
        case 'meal_soup': x.fillStyle = '#e8dcc0'; x.beginPath(); x.ellipse(16, 20, 12, 5, 0, 0, 6.3); x.fill(); x.fillStyle = '#8a5a2a'; x.beginPath(); x.ellipse(16, 18, 9, 4, 0, 0, 6.3); x.fill(); x.fillStyle = '#d8a838'; x.beginPath(); x.ellipse(16, 17.5, 8, 3, 0, 0, 6.3); x.fill(); x.fillStyle = '#7ab050'; x.fillRect(12, 16, 2, 2); x.fillStyle = '#d0603a'; x.fillRect(18, 17, 2, 2); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(13, 11); x.quadraticCurveTo(15, 8, 13, 5); x.moveTo(19, 11); x.quadraticCurveTo(21, 8, 19, 5); x.stroke(); break;
        case 'meal_roast': x.fillStyle = '#e8dcc0'; x.beginPath(); x.ellipse(16, 20, 13, 6, 0, 0, 6.3); x.fill(); x.fillStyle = '#8a4a1a'; x.beginPath(); x.ellipse(15, 17, 7, 5, 0, 0, 6.3); x.fill(); x.fillStyle = '#b06a30'; x.beginPath(); x.ellipse(14, 16, 5, 3, 0, 0, 6.3); x.fill(); x.fillStyle = '#6aa050'; x.beginPath(); x.arc(24, 18, 2.5, 0, 6.3); x.fill(); x.fillStyle = '#e08a30'; x.beginPath(); x.arc(8, 19, 2.2, 0, 6.3); x.fill(); break;
        case 'beer': x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(16, 26, 8, 2.5, 0, 0, 6.3); x.fill(); x.fillStyle = '#e8b030'; rr(9, 9, 12, 16, 2); x.fill(); x.fillStyle = '#fff6d8'; rr(9, 7, 12, 5, 2); x.fill(); x.strokeStyle = '#d8d8d8'; x.lineWidth = 2; x.beginPath(); x.moveTo(21, 12); x.quadraticCurveTo(26, 12, 26, 17); x.quadraticCurveTo(26, 22, 21, 22); x.stroke(); x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(11, 13, 2, 9); break;
        case 'herbal': x.fillStyle = '#c9a77a'; rr(9, 11, 14, 12, 3); x.fill(); x.fillStyle = '#6fc060'; x.fillRect(12, 8, 8, 4); x.fillStyle = '#3a8a38'; x.fillRect(14, 14, 4, 6); break;
        case 'medicine': x.fillStyle = '#f2f2f2'; rr(8, 10, 16, 12, 2); x.fill(); x.fillStyle = '#d33'; x.fillRect(15, 12, 2, 8); x.fillRect(12, 15, 8, 2); break;
        case 'bow': {
          x.lineCap='round'; x.strokeStyle='#3e291c';x.lineWidth=3.8;x.beginPath();x.moveTo(10,4);x.quadraticCurveTo(25,15,10,28);x.stroke();x.strokeStyle='#ae7948';x.lineWidth=2;x.beginPath();x.moveTo(10,4);x.quadraticCurveTo(25,15,10,28);x.stroke();x.strokeStyle='#e1d5b8';x.lineWidth=.8;x.beginPath();x.moveTo(10,4);x.lineTo(10,28);x.stroke();x.strokeStyle='#d4b882';x.lineWidth=2.5;x.beginPath();x.moveTo(20,13);x.lineTo(20,19);x.stroke();break;
        }
        case 'revolver': {
          x.fillStyle='#25282c';rr(6,11,19,6,1);x.fill();x.fillRect(8,16,5,9);x.fillStyle='#59616a';rr(12,11,6,6,1);x.fill();x.fillStyle='#84929c';x.fillRect(18,11,7,1.3);x.fillStyle='#755039';rr(8,17,4,7,1);x.fill();x.strokeStyle='#c3a47e';x.lineWidth=.7;x.beginPath();x.moveTo(9,19);x.lineTo(11,18);x.moveTo(9,22);x.lineTo(11,21);x.stroke();x.strokeStyle='#bac3c4';x.beginPath();x.arc(16,14,1.2,0,6.3);x.stroke();break;
        }
        case 'rifle': case 'shotgun': case 'sniper': {
          const wood=def==='shotgun', scoped=def==='sniper';x.fillStyle='#252a2b';x.beginPath();x.moveTo(3,13);x.lineTo(27,13);x.lineTo(29,14);x.lineTo(29,16);x.lineTo(17,17);x.lineTo(16,22);x.lineTo(13,22);x.lineTo(13,17);x.lineTo(8,17);x.lineTo(5,20);x.lineTo(2,20);x.lineTo(4,16);x.closePath();x.fill();
          x.fillStyle=wood?'#98643e':'#59615b';x.fillRect(4,14,7,2.5);x.fillRect(19,14,5,2);x.fillStyle='#a6aaa0';x.fillRect(19,12.7,8,1);x.fillStyle='#161b1d';x.fillRect(14,17,3,5);
          if(scoped){x.fillStyle='#333c40';rr(13,9,8,3,1);x.fill();x.fillStyle='#a8b2b1';x.fillRect(14,9,6,0.8);}if(wood){x.fillStyle='#c28c59';x.fillRect(4,14,5,1);}break;
        }
        case 'knife': case 'stone_knife': case 'sword': {
          const stone=def==='stone_knife',sword=def==='sword';x.save();x.translate(16,16);x.rotate(.7);x.fillStyle='#3a2c22';rr(-2,5,4,9,1);x.fill();x.fillStyle='#8b6644';x.fillRect(-1.3,6,1.2,7);x.fillStyle='#aaa69b';x.fillRect(-4,4,8,1.5);x.fillStyle=stone?'#979a8b':'#bcc9cc';x.beginPath();x.moveTo(-3,4);x.lineTo(-2,sword?-11:-8);x.lineTo(0,sword?-14:-11);x.lineTo(3,4);x.closePath();x.fill();x.fillStyle='rgba(255,255,255,.6)';x.beginPath();x.moveTo(0,sword?-13:-10);x.lineTo(2,3);x.lineTo(0,3);x.closePath();x.fill();if(stone){x.strokeStyle='#64685f';x.lineWidth=.6;x.beginPath();x.moveTo(-2,-5);x.lineTo(1,-2);x.lineTo(-1,1);x.stroke();}x.restore();break;
        }
        case 'spear': {
          x.lineCap='round';x.strokeStyle='#3d2b20';x.lineWidth=3.4;x.beginPath();x.moveTo(6,27);x.lineTo(23,8);x.stroke();x.strokeStyle='#b48b56';x.lineWidth=1.7;x.stroke();x.fillStyle='#b9c4bf';x.beginPath();x.moveTo(26,4);x.lineTo(25,12);x.lineTo(20,10);x.closePath();x.fill();x.fillStyle='#edf1df';x.beginPath();x.moveTo(26,4);x.lineTo(23,10);x.lineTo(21,10);x.closePath();x.fill();x.strokeStyle='#e4d3a6';x.lineWidth=.8;x.beginPath();x.moveTo(19,11);x.lineTo(23,14);x.moveTo(17.5,13);x.lineTo(21.5,16);x.stroke();break;
        }
        case 'mace': {
          x.lineCap='round';x.strokeStyle='#403024';x.lineWidth=3.4;x.beginPath();x.moveTo(7,26);x.lineTo(21,11);x.stroke();x.strokeStyle='#a8865d';x.lineWidth=1.3;x.stroke();x.fillStyle='#454d50';x.beginPath();x.arc(23,9,5,0,6.3);x.fill();x.fillStyle='#a7b0ae';x.beginPath();x.moveTo(21,4);x.lineTo(23,3);x.lineTo(25,9);x.lineTo(22,13);x.lineTo(20,10);x.closePath();x.fill();break;
        }
        case 'crystal': x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(16, 25, 9, 2.5, 0, 0, 6.3); x.fill(); x.fillStyle = '#7a56e8'; x.beginPath(); x.moveTo(16, 4); x.lineTo(23, 13); x.lineTo(19, 25); x.lineTo(11, 25); x.lineTo(8, 13); x.closePath(); x.fill(); x.fillStyle = '#b79cff'; x.beginPath(); x.moveTo(16, 4); x.lineTo(8, 13); x.lineTo(11, 25); x.lineTo(16, 20); x.closePath(); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(14, 8, 2, 5); break;
        case 'club': x.save();x.translate(16,16);x.rotate(.7);x.fillStyle='#493120';x.beginPath();x.moveTo(-2,13);x.lineTo(-4,-9);x.quadraticCurveTo(0,-14,4,-9);x.lineTo(2,13);x.closePath();x.fill();x.fillStyle='#a6794a';x.beginPath();x.moveTo(-2,-9);x.quadraticCurveTo(0,-12,2,-9);x.lineTo(1,5);x.lineTo(-1,5);x.closePath();x.fill();x.strokeStyle='#dbc69c';x.lineWidth=.7;for(let q=7;q<12;q+=2){x.beginPath();x.moveTo(-2,q);x.lineTo(2,q-1);x.stroke();}x.restore();break;
        case 'parka': x.fillStyle = '#4a6aa8'; rr(8, 7, 16, 16, 3); x.fill(); x.fillStyle = '#3a5088'; x.fillRect(4, 8, 5, 11); x.fillRect(23, 8, 5, 11); x.fillStyle = '#d8d8d8'; x.fillRect(12, 6, 8, 3); x.fillStyle = '#2a3a5a'; x.fillRect(15, 9, 2, 13); break;
        case 'flak_vest': x.fillStyle = '#5a6a4a'; rr(8, 7, 16, 16, 2); x.fill(); x.fillStyle = '#3e4a34'; x.fillRect(10, 11, 12, 3); x.fillRect(10, 16, 12, 3); x.fillStyle = '#222'; x.fillRect(15, 7, 2, 16); break;
        case 'tribal_wear': x.fillStyle = '#8a6a3a'; rr(8, 7, 16, 16, 3); x.fill(); x.fillStyle = '#6a4a22'; x.fillRect(8, 15, 16, 2); x.fillRect(12, 19, 8, 2); break;
        case 'corpse': x.fillStyle = '#7a5a4a'; rr(5, 12, 22, 9, 4); x.fill(); x.fillStyle = '#dcb497'; x.beginPath(); x.arc(24, 16.5, 4.2, 0, 6.3); x.fill(); x.fillStyle = '#a02a2a'; x.beginPath(); x.ellipse(12, 17, 5, 3, 0, 0, 6.3); x.fill(); break;
        case 'corpse_animal': x.fillStyle = '#7a5a3a'; x.beginPath(); x.ellipse(15, 17, 10, 5, 0, 0, 6.3); x.fill(); x.fillStyle = '#6a4a2a'; x.beginPath(); x.ellipse(25, 16, 4, 3, 0, 0, 6.3); x.fill(); x.fillStyle = '#a02a2a'; x.beginPath(); x.ellipse(12, 18, 4, 2, 0, 0, 6.3); x.fill(); break;
        case 'fish': {
          x.fillStyle='#425e68'; x.beginPath(); x.moveTo(23,12); x.lineTo(29,8); x.lineTo(28,20); x.lineTo(22,17); x.closePath(); x.fill();
          x.fillStyle='#87a8b0'; x.beginPath(); x.ellipse(15,15,10,5.5,-.2,0,6.3); x.fill();
          x.strokeStyle='#c1d4cf'; x.lineWidth=.5; for(let k=0;k<5;k++){x.beginPath();x.arc(12+k*2,15,2,-1,1);x.stroke();} x.fillStyle='#1f3033'; x.beginPath();x.arc(8,13,1,0,6.3);x.fill(); break;
        }
        case 'egg': for(let k=0;k<3;k++){const px=10+k*6,py=16+(k%2)*3; x.fillStyle='#c7b99e';x.beginPath();x.ellipse(px,py,3.6,5,0,0,6.3);x.fill();x.fillStyle='#f2e8d2';x.beginPath();x.ellipse(px-.6,py-1,2.6,3.8,0,0,6.3);x.fill();} break;
        case 'milk': x.fillStyle='#98a5a1';rr(9,8,14,17,2);x.fill();x.fillStyle='#e9eee0';rr(10,10,12,14,2);x.fill();x.fillStyle='#668783';x.fillRect(11,15,10,4);x.fillStyle='#d9d9ca';x.fillRect(12,6,8,4);break;
        case 'mushroom': for(let k=0;k<3;k++){const px=9+k*7,py=15+(k%2)*3;x.fillStyle='#d9cbb0';rr(px-1,py,3,7,1);x.fill();x.fillStyle=k===1?'#96775c':'#ae8767';x.beginPath();x.ellipse(px,py,4.5,3.2,0,Math.PI,6.3);x.fill();x.fillStyle='rgba(255,239,200,.35)';x.fillRect(px-2,py-2,2,1);}break;
        case 'wool': for(let k=0;k<8;k++){x.fillStyle=k%2?'#e9e4d6':'#c3c0b4';x.beginPath();x.arc(8+rnd()*16,11+rnd()*9,3.2,0,6.3);x.fill();}break;
        case 'hay': x.fillStyle='#9b823f';rr(6,11,20,12,2);x.fill();x.strokeStyle='#d5bd6f';x.lineWidth=.7;for(let k=0;k<12;k++){x.beginPath();x.moveTo(7+rnd()*18,12+rnd()*10);x.lineTo(11+rnd()*14,11+rnd()*11);x.stroke();}x.strokeStyle='#6f5834';x.lineWidth=1.4;x.beginPath();x.moveTo(12,10);x.lineTo(12,24);x.moveTo(21,10);x.lineTo(21,24);x.stroke();break;
        case 'nightshade': for(let k=0;k<7;k++){x.fillStyle=k%2?'#503e69':'#322640';x.beginPath();x.arc(9+rnd()*14,11+rnd()*10,2.8,0,6.3);x.fill();}x.strokeStyle='#70885d';x.lineWidth=1;x.beginPath();x.moveTo(16,14);x.lineTo(14,7);x.lineTo(19,5);x.stroke();break;
        case 'relic': case 'trophy': x.fillStyle='#6d562b';x.fillRect(10,23,12,3);x.fillStyle='#d0ad59';x.beginPath();x.moveTo(9,7);x.lineTo(23,7);x.lineTo(21,16);x.lineTo(17,19);x.lineTo(18,23);x.lineTo(14,23);x.lineTo(15,19);x.lineTo(11,16);x.closePath();x.fill();x.strokeStyle='#e6cf8d';x.lineWidth=1;x.stroke();x.beginPath();x.arc(16,12,2,0,6.3);x.stroke();break;
        case 'old_tech': x.fillStyle='#41575c';rr(7,9,18,14,2);x.fill();x.fillStyle='#9eb8b5';x.fillRect(9,11,14,9);x.fillStyle='#344c50';x.fillRect(11,12,10,6);x.strokeStyle='#85d5ce';x.lineWidth=.7;x.beginPath();x.moveTo(12,16);x.lineTo(14,14);x.lineTo(16,16);x.lineTo(20,13);x.stroke();break;
        case 'salt': x.fillStyle='#ac9271';x.beginPath();x.moveTo(10,8);x.lineTo(22,8);x.lineTo(25,24);x.lineTo(7,24);x.closePath();x.fill();x.fillStyle='#ebe2cf';x.beginPath();x.ellipse(16,10,6,3,0,0,6.3);x.fill();x.fillStyle='#faf5e8';for(let q=0;q<8;q++)x.fillRect(10+rnd()*12,13+rnd()*8,1.2,1.2);break;
        case 'salted_sausage_meal': case 'salted_soup_meal': case 'salted_roast_meal': case 'salted_milk_meal': case 'salted_pemmican_meal': case 'salted_simple_meal': case 'salted_fine_meal': case 'salted_rice_meal': case 'salted_potato_meal': case 'meal_rice': case 'meal_potato': case 'salted_meat': case 'salted_veg': x.fillStyle='#51483c';x.beginPath();x.ellipse(16,19,10,6,0,0,6.3);x.fill();x.fillStyle=col;x.beginPath();x.ellipse(16,17,8,4,0,0,6.3);x.fill();x.fillStyle='rgba(255,245,210,.6)';for(let q=0;q<7;q++)x.fillRect(10+rnd()*12,15+rnd()*5,1.3,1.3);break;
        case 'fertilizer': x.fillStyle='#6e5840';x.beginPath();x.moveTo(10,9);x.lineTo(22,9);x.lineTo(25,23);x.lineTo(7,23);x.closePath();x.fill();x.fillStyle='#a4895d';x.fillRect(10,8,12,3);x.strokeStyle='#c3b184';x.lineWidth=.8;x.beginPath();x.moveTo(12,17);x.quadraticCurveTo(16,11,20,17);x.moveTo(16,14);x.lineTo(16,21);x.stroke();break;
        default:
          // Резервний малюнок відповідає категорії, включно з предметами модулів.
          if (d.cat === 'weapon') { x.strokeStyle='#4c514e';x.lineWidth=3;x.beginPath();x.moveTo(7,23);x.lineTo(24,8);x.stroke();x.strokeStyle='#bac6c3';x.lineWidth=1;x.beginPath();x.moveTo(12,18);x.lineTo(24,7);x.stroke(); }
          else if (d.cat === 'apparel') { x.fillStyle=col; x.beginPath();x.moveTo(11,7);x.lineTo(21,7);x.lineTo(27,12);x.lineTo(24,17);x.lineTo(22,15);x.lineTo(23,25);x.lineTo(9,25);x.lineTo(10,15);x.lineTo(8,17);x.lineTo(5,12);x.closePath();x.fill();x.strokeStyle='rgba(30,25,22,.5)';x.lineWidth=.8;x.stroke();x.beginPath();x.moveTo(12,8);x.quadraticCurveTo(16,12,20,8);x.stroke(); }
          else { x.fillStyle=col;rr(8,8,16,14,3);x.fill();x.strokeStyle='rgba(30,25,20,.42)';x.lineWidth=.7;x.stroke();x.fillStyle='rgba(255,240,210,.25)';x.fillRect(10,10,12,2); }

      }
    });
    // загальна об'ємність: верхній відблиск і нижня тінь, дрібні блиски
    { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; const lg = x.createLinearGradient(0, 16, 0, 104); lg.addColorStop(0, 'rgba(255,255,240,0.22)'); lg.addColorStop(0.5, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,20,0.28)'); x.fillStyle = lg; x.fillRect(0, 0, 128, 128);
      x.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 4; k++) x.fillRect(28 + rnd() * 68, 28 + rnd() * 52, 3, 2); x.globalCompositeOperation = 'source-over'; }
    const x = c.getContext('2d');
    x.save();
    x.globalCompositeOperation = 'source-atop';
    x.lineWidth = 0.65;
    x.strokeStyle = 'rgba(255,244,211,0.22)';
    x.beginPath();
    for (let k = 0; k < 22; k++) {
      const px = 29 + rnd() * 70, py = 27 + rnd() * 67;
      const length = 1.2 + rnd() * 4;
      x.moveTo(px, py);
      x.lineTo(px + length, py + length * 0.18);
    }
    x.stroke();
    x.restore();
    detailPass(c, U.hashStr(def));
    GFX.itemIcons[def] = c; return c;
  };

  // ---------------------------------------------------------------
  //  Колоністи
  // ---------------------------------------------------------------
  function shape(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }

  function hair(x, style, color, face) {
    if (!style) return;
    x.save();
    if (face === 3) x.scale(-1, 1);
    const side = face === 1 || face === 3;
    const fringe = face === 2 ? [-1,-3, -4,-4] :
      side ? [4,-9.6, 1.5,-9, -0.7,-6.5, -3.6,-5.4] :
      [3.3,-9.4, 1,-9, -1.6,-7.6, -1,-9, -3.7,-7.4];
    const silhouette = [-4.8,-6.3, -5.3,-9.1, -4.1,-11.7, -2,-13, 1.2,-13.3, 4,-12.1, 5,-10.3, 4.7,-8.8,...fringe];
    shape(x, U.shade(color,-0.25), silhouette);
    shape(x, color, [-4.8,-8.6,-3.9,-11.4,-1.8,-12.8,1.1,-13,3.8,-11.9,1,-11.2,-2.5,-9.1]);
    shape(x, U.shade(color,0.25), [-3.8,-10.4,-2.1,-12,0.6,-12.5,2.1,-12.3,-0.5,-11.8]);
    if (style === 2) shape(x,color,[-4.8,-10,-3.2,-9,-3.8,-5.5,-3.1,-2.4,-5.6,-3.7,-5.7,-7]);
    if (style === 3) shape(x,color,[-2.7,-11.6,-2.2,-14,-1.3,-13.4,0,-15.1,1.1,-13.8,2.2,-14.5,3.4,-12.2,1,-11.4]);
    if (style === 4 || style === 5) {
      const bun = style === 5;
      x.fillStyle=U.shade(color,-0.13); x.beginPath();
      x.ellipse(-3.4,bun?-12.5:-5.5,bun?2.8:1.8,bun?2.5:4,0.25,0,Math.PI*2); x.fill();
      shape(x,'#aa7950',[-4.6,-10.9,-3,-11.9,-2.4,-11.2,-4,-10.2]);
    }
    x.restore();
  }
  // волосся «за спиною»: малюється до тулуба
  function backHair(x, style, color, face) {
    if (style !== 2 && style !== 4) return; if (face === 2) return;
    x.save(); x.fillStyle = color; x.strokeStyle = 'rgba(14,9,6,0.7)'; x.lineWidth = 0.6;
    if (style === 2) { x.beginPath(); if (face === 0) { x.moveTo(-5.8, -9); x.lineTo(-5.6, -0.5); x.quadraticCurveTo(0, 2.2, 5.6, -0.5); x.lineTo(5.8, -9); x.closePath(); } else { const d = face === 1 ? -1 : 1; x.ellipse(d * 2.6, -4.6, 3.4, 6, 0, 0, 6.3); } x.fill(); x.stroke(); }
    else { const d = face === 1 ? -1 : face === 3 ? 1 : 0; x.beginPath(); x.ellipse(d * 4.2, -5.4, 1.8, 4.2, d * 0.25, 0, 6.3); if (d) { x.fill(); x.stroke(); } }
    x.restore();
  }
  // Малює пішака у координатах 32px з центром у (0,0); s — масштаб
  GFX.drawPawn = function (ctx, p, px, py, s, o) {
    o = o || {}; const look = p.look; const t = o.time || 0;
    ctx.save(); ctx.translate(px, py); ctx.scale(s, s);
    const face = p.face || 0; const moving = p.moving && !p.downed && !p.sleeping; const ph = p.phase || 0;
    const bw = (D.bodyTypes.find(b => b.id === look.body) || D.bodyTypes[1]).w * (p.gender === 'f' ? 0.84 : p.gender === 'm' ? 1.1 : 1);
    const lying = p.downed || p.sleeping || p.inBed || p.dead;
    // тінь
    { const sx = lying ? 11 : 8.5 * bw, sy = lying ? 5 : 3.8; ctx.save(); ctx.translate(1.5, 6.5); ctx.scale(1, sy / sx); const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, sx); sg.addColorStop(0, 'rgba(0,0,0,0.42)'); sg.addColorStop(0.65, 'rgba(0,0,0,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, sx, 0, 6.3); ctx.fill(); ctx.restore(); }
    if (lying) {
      const onBed = !p.dead && !!p.bedDef && (p.sleeping || p.inBed);
      ctx.rotate(p.bedRot != null && p.sleeping ? p.bedRot : onBed ? -Math.PI / 2 : Math.PI / 2 * (p.id % 2 ? 1 : -1));
      ctx.translate(0, onBed ? 1.5 : -2);
      if (!p.dead && (p.sleeping || p.inBed)) ctx.translate(0, Math.sin((o.time || 0) * 0.06 + p.id) * 0.32);
    }
    const bob = moving ? Math.sin(ph * 2) * 0.9 : 0;
    const swing = moving ? Math.sin(ph * 2) * 3.6 : 0;
    const side = face === 1 || face === 3; const dir = face === 3 ? -1 : 1;
    ctx.scale(0.91, 1.08);
    const OL = 'rgba(28,22,29,0.73)';
    const oval = (cx, cy, rx, ry, fill, lw) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 6.3); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = lw || 0.75; ctx.stroke(); };
    const box = (x0, y0, w0, h0, fill, lw) => { ctx.fillStyle = fill; ctx.fillRect(x0, y0, w0, h0); ctx.strokeStyle = OL; ctx.lineWidth = lw || 0.7; ctx.strokeRect(x0, y0, w0, h0); };
    const rrp = (x0, y0, w0, h0, r) => { ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w0, y0, x0 + w0, y0 + h0, r); ctx.arcTo(x0 + w0, y0 + h0, x0, y0 + h0, r); ctx.arcTo(x0, y0 + h0, x0, y0, r); ctx.arcTo(x0, y0, x0 + w0, y0, r); ctx.closePath(); };
    const rbox = (cx, cy, hw, hh, fill, lw) => { ctx.beginPath(); rrp(cx - hw, cy - hh, hw * 2, hh * 2, Math.min(hw, hh) * 0.85); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = lw || 0.75; ctx.stroke(); };
    const torsoPath = tw => { ctx.moveTo(-tw * 0.78, -5.6); ctx.quadraticCurveTo(-tw, -5.6, -tw, -3.8); ctx.lineTo(-tw * 0.86, 3.2); ctx.quadraticCurveTo(-tw * 0.84, 4.4, -tw * 0.6, 4.4); ctx.lineTo(tw * 0.6, 4.4); ctx.quadraticCurveTo(tw * 0.84, 4.4, tw * 0.86, 3.2); ctx.lineTo(tw, -3.8); ctx.quadraticCurveTo(tw, -5.6, tw * 0.78, -5.6); ctx.closePath(); };
    const headPath = () => { ctx.moveTo(-4.7, -8.4); ctx.bezierCurveTo(-4.7, -12.9, 4.7, -12.9, 4.7, -8.4); ctx.bezierCurveTo(4.8, -5.8, 3, -2.9, 0, -2.5); ctx.bezierCurveTo(-3, -2.9, -4.8, -5.8, -4.7, -8.4); ctx.closePath(); };
    const lin = (x0, y0, x1, y1, c0, c1) => { const gr = ctx.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; };
    // ноги та взуття
    const pants = look.pants, boot = '#2a211c';
    const leg = (lx, ly, lw, lh) => { box(lx, ly, lw, lh, lin(lx, ly, lx + lw, ly, U.shade(pants, 0.14), U.shade(pants, -0.22))); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(lx, ly + lh * 0.45, lw, 0.7); ctx.strokeStyle = 'rgba(0,0,0,0.17)'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(lx + lw * 0.52, ly); ctx.lineTo(lx + lw * 0.52, ly + lh); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.09)'; ctx.fillRect(lx + 0.3, ly + lh * 0.3, lw - 0.6, 1.1); ctx.fillStyle = U.shade(pants, -0.3); ctx.fillRect(lx, ly + lh - 1, lw, 1); };
    const shoe = (sx, sy, sw) => { box(sx, sy, sw, 2, boot, 0.6); ctx.fillStyle = '#6a5a4c'; ctx.fillRect(sx, sy + 1.5, sw, 0.5); ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(sx + 0.4, sy + 0.2, sw * 0.4, 0.5); ctx.fillStyle = '#120d0a'; ctx.fillRect(sx, sy + 1.65, sw, 0.4); ctx.fillStyle = 'rgba(230,220,200,0.7)'; ctx.fillRect(sx + sw * 0.3, sy + 0.35, 0.5, 0.45); ctx.fillRect(sx + sw * 0.6, sy + 0.35, 0.5, 0.45); };
    if (side) { const l1 = -2.4 + swing * dir, l2 = 0.2 - swing * dir; leg(l2, 1, 2.6, 5.4); shoe(l2 - (dir > 0 ? 0 : 0.6), 6.1, 3.2); leg(l1, 1, 2.6, 5.4); shoe(l1 - (dir > 0 ? 0 : 0.6), 6.1, 3.2); }
    else { const f = face === 0 ? 1 : -1; const y1 = 1 + swing * 0.5 * f, y2 = 1 - swing * 0.5 * f; leg(-3.6, y1, 3, 5.4); shoe(-3.9, y1 + 5.1, 3.6); leg(0.6, y2, 3, 5.4); shoe(0.3, y2 + 5.1, 3.6); }
    ctx.translate(0, bob);
    { const hx0 = face === 1 ? 1.2 : face === 3 ? -1.2 : 0; ctx.save(); ctx.translate(hx0, 0); backHair(ctx, look.hairStyle, look.hair, face); ctx.restore(); }
    // тулуб
    const ap = p.equip && p.equip.apparel;
    let shirt = look.shirt;
    if (ap === 'parka') shirt = '#4a6aa8'; else if (ap === 'tribal_wear') shirt = '#8a6a3a';
    if (p.faction === 'enemy' && !ap) shirt = look.shirt;
    const trx = (side ? 4.0 : 5.65) * bw;
    // руки-рукави (ззаду тулуба при фронтальному вигляді)
    const w = p.equip && p.equip.weapon ? D.items[p.equip.weapon] : null;
    const aiming = (p.aim > 0 || p.drafted && p.target || p.combatTarget || p.faction === 'enemy') && w && w.w.kind === 'ranged';
    if (!side) {
      for (const sg of [-1, 1]) { const ax = sg * 5.85 * bw, ay = -2.4 + swing * 0.35 * -sg; rbox(ax, ay, 2, 3.2, lin(ax - 2, ay, ax + 2, ay, U.shade(shirt, sg < 0 ? 0.12 : -0.12), U.shade(shirt, sg < 0 ? -0.15 : 0.1))); ctx.fillStyle = U.shade(shirt, -0.32); ctx.fillRect(ax - 1.9, ay + 1.9, 3.8, 0.9); ctx.strokeStyle = U.shade(shirt, -0.3); ctx.globalAlpha = 0.4; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(ax - sg * 0.3, ay - 2.6); ctx.lineTo(ax - sg * 0.6, ay + 1.8); ctx.stroke(); ctx.globalAlpha = 1; rbox(sg * 6.2 * bw, ay + 3.4, 1.45, 1.5, look.skin, 0.6); ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(sg * 6.9 * bw - 0.7, ay + 3.9); ctx.lineTo(sg * 6.9 * bw + 0.7, ay + 3.9); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(sg * 6.9 * bw - 0.9, ay + 2.4, 0.9, 0.7); }
    }
    ctx.beginPath(); torsoPath(trx); ctx.fillStyle = lin(-trx, -6, trx, 4, U.shade(shirt, 0.2), U.shade(shirt, -0.26)); ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.ellipse(-trx * 0.35, -3, trx * 0.3, 1.8, -0.3, 0, 6.3); ctx.fill();
    { // складки тканини, шви, тінь від голови, нижній край
      ctx.save(); ctx.beginPath(); torsoPath(trx); ctx.clip();
      ctx.strokeStyle = U.shade(shirt, 0.35);
      ctx.lineWidth = 0.28;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      for (let row = 0; row < 6; row++) {
        const py = -4 + row * 1.15;
        for (let col = -2; col <= 2; col++) {
          const px = col * trx * 0.34 + (row % 2) * 0.38;
          ctx.moveTo(px, py);
          ctx.lineTo(px + 0.52, py + 0.28);
        }
      }
      ctx.stroke();
      ctx.strokeStyle = U.shade(shirt, -0.3); ctx.globalAlpha = 0.4; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(-trx * 0.6, -2.6); ctx.quadraticCurveTo(-trx * 0.2, -0.6, -trx * 0.5, 2.4); ctx.moveTo(trx * 0.55, -3); ctx.quadraticCurveTo(trx * 0.25, -0.4, trx * 0.5, 2.6); ctx.moveTo(-trx * 0.1, 0.6); ctx.quadraticCurveTo(trx * 0.15, 1.6, trx * 0.4, 1.2); ctx.stroke();
      ctx.globalAlpha = 0.28; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, -5.4, trx * 0.7, 2, 0, 0, 6.3); ctx.fill();
      ctx.globalAlpha = 0.22; ctx.fillStyle = '#000'; ctx.fillRect(-trx, 3, trx * 2, 2.4);
      ctx.restore();
      if (!side && face === 0) { ctx.strokeStyle = U.shade(shirt, -0.25); ctx.globalAlpha = 0.55; ctx.lineWidth = 0.4; ctx.strokeRect(1.4 * bw, -2.6, 2.4 * bw, 2.2); ctx.beginPath(); ctx.moveTo(1.4 * bw, -1.6); ctx.lineTo(3.8 * bw, -1.6); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    if (!side) { ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.lineTo(0, 3.6); ctx.stroke(); ctx.fillStyle = 'rgba(0,0,0,0.3)'; if (face === 0) { ctx.fillRect(-0.3, -1.6, 0.7, 0.7); ctx.fillRect(-0.3, 0.6, 0.7, 0.7); } }
    // Field jacket yoke, sling and stitched collar, aligned to each view.
    if (!ap) {
      ctx.save();
      ctx.beginPath(); torsoPath(trx); ctx.clip();
      shape(ctx,U.shade(shirt,-0.34),[-trx,-5.7,trx,-5.7,trx,-2.5,trx*0.4,-1.8,-trx,-3.2]);
      const lean = face === 3 || face === 2 ? -1 : 1;
      ctx.scale(lean,1);
      shape(ctx,'#4b342b',[-trx+0.8,-5.6,-trx+2.5,-5.6,trx*0.73,3.9,trx*0.42,4.1]);
      shape(ctx,'#c6a77a',[-0.9,-1.2,0.3,-2,1,-1, -0.2,-0.2]);
      ctx.restore();
    }
    // пояс
    ctx.fillStyle = '#3a2a1c'; ctx.fillRect(-trx * 0.78, 2.2, trx * 1.56, 1.3); if (!side && face === 0) { ctx.fillStyle = '#d6b050'; ctx.fillRect(-0.8, 2.2, 1.6, 1.3); }
    if (ap === 'flak_vest') { ctx.fillStyle = '#5a6a4a'; ctx.fillRect(-4 * bw, -5, 8 * bw, 8); ctx.strokeStyle = OL; ctx.lineWidth = 0.6; ctx.strokeRect(-4 * bw, -5, 8 * bw, 8); ctx.fillStyle = '#3e4a34'; ctx.fillRect(-3 * bw, -2, 6 * bw, 1.5); ctx.fillRect(-3 * bw, 0.4, 6 * bw, 1.5); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(-1.6 * bw, -5); ctx.lineTo(-1.6 * bw, 3); ctx.moveTo(1.6 * bw, -5); ctx.lineTo(1.6 * bw, 3); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(-3.6 * bw, -4.6, 2 * bw, 0.7); }
    if (ap === 'parka') { ctx.fillStyle = '#e8e8e8'; ctx.fillRect(-4.5, -5.6, 9, 1.6); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-0.3, -4, 0.7, 7); }
    if (ap === 'tribal_wear') { ctx.fillStyle = '#5a3e1a'; for (let k = 0; k < 3; k++) ctx.fillRect(-3 + k * 2.6, 1, 1.2, 2.6); }
    // комір
    if (face === 0) { ctx.fillStyle = look.skin; ctx.beginPath(); ctx.moveTo(-1.9, -5.3); ctx.lineTo(0, -2.9); ctx.lineTo(1.9, -5.3); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.5; ctx.stroke(); ctx.strokeStyle = U.shade(shirt, 0.25); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-2.3, -5.4); ctx.lineTo(0, -2.7); ctx.lineTo(2.3, -5.4); ctx.stroke(); ctx.strokeStyle = U.shade(shirt, -0.35); ctx.lineWidth = 0.4; ctx.stroke(); }
    // руки збоку
    ctx.fillStyle = look.skin;
    if (side) { const hx2 = 1.5 * dir - swing * 0.4 * dir; rbox(hx2 * 0.8, -1.4, 1.6, 3, lin(hx2 - 1, -3, hx2 + 1, 1, U.shade(shirt, 0.1), U.shade(shirt, -0.2)), 0.7); rbox(hx2, 1.3, 1.4, 1.5, look.skin, 0.6); }
    // голова
    const hx = face === 1 ? 1.2 : face === 3 ? -1.2 : 0;
    ctx.save(); ctx.translate(hx, -0.65); ctx.scale(0.93, 1.04);
    ctx.fillStyle = U.shade(look.skin, -0.22); ctx.fillRect(-1.7, -4.4, 3.4, 2.2);
    if (face !== 2) { oval(-4.7, -7, 1, 1.6, U.shade(look.skin, -0.06), 0.6); oval(4.7, -7, 1, 1.6, U.shade(look.skin, -0.1), 0.6); }
    ctx.beginPath(); headPath(); const hg = ctx.createRadialGradient(-1.8, -9.6, 0.6, 0, -7.4, 6); hg.addColorStop(0, U.shade(look.skin, 0.2)); hg.addColorStop(0.6, look.skin); hg.addColorStop(1, U.shade(look.skin, -0.2)); ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = 0.8; ctx.stroke();
    hair(ctx, look.hairStyle, look.hair, face);
    if (face !== 2) {
      const skin = look.skin;
      const jaw = (p.id || 0) % 3;
      const far = side ? dir : 1;
      ctx.save(); ctx.scale(far, 1);
      shape(ctx,U.shade(skin,-0.12),[-4.3,-7.8,-2.9,-7.5,-2.4,-5.8,-0.4,-3.2,-2.7,-4.1,-4.1,-5.6]);
      shape(ctx,U.shade(skin,0.14),[1.3,-6.8,3.8,-7.1,3.1,-5.6,1.7,-5.2]);
      const eyes = side ? [2.3] : [-1.95,2.05];
      for (const ex of eyes) {
        const y = -7.3;
        shape(ctx,U.shade(look.hair,-0.21),[ex-1.1,y-1,ex+0.15,y-1.35,ex+1.1,y-1.08,ex+0.8,y-0.8,ex-1,y-0.63]);
        shape(ctx,'#493437',[ex-1.05,y,ex-0.2,y-0.42,ex+1.05,y-0.04,ex+0.5,y+0.27,ex-0.65,y+0.24]);
        if (!p.sleeping && !p.dead) {
          ctx.fillStyle=look.eye || '#453729'; ctx.fillRect(ex-0.24,y-0.25,0.68,0.68);
          ctx.fillStyle='#ffedd6'; ctx.fillRect(ex-0.67,y,0.39,0.2);
        }
      }
      const nose = side ? 3.55 : 0.1;
      shape(ctx,U.shade(skin,-0.25),[nose,-7.4,nose+0.86,-5.6,nose+0.24,-5.19,nose-0.57,-5.55]);
      const lip = side ? 2.45 : 0;
      shape(ctx,U.shade(skin,-0.43),[lip-1.15,-4.34,lip+0.15,-4.53,lip+1.04,-4.43,lip+0.37,-4.05,lip-0.72,-4.09]);
      if (jaw === 1 && !side) {
        ctx.fillStyle=U.shade(skin,-0.25);
        for (const x of [-3.2,-2.6,2.5,3.1]) ctx.fillRect(x,-5.85+Math.abs(x)%0.5,0.29,0.25);
      }
      ctx.restore();
    }
    if (ap === 'parka' && face !== 2) { ctx.fillStyle = '#e0e0e0'; ctx.beginPath(); ctx.arc(0, -7.6, 5.7, Math.PI * 0.95, Math.PI * 2.05); ctx.lineWidth = 1.6; ctx.strokeStyle = '#e0e0e0'; ctx.stroke(); }
    ctx.restore();
    // зброя
    if (w && !lying && !(o.hideWeapon)) {
      const ang = o.aimAngle != null ? o.aimAngle : (face === 0 ? Math.PI / 2 : face === 1 ? 0 : face === 2 ? -Math.PI / 2 : Math.PI);
      ctx.save(); ctx.translate(side ? 2.5 * dir : 5.5 * bw, 1.5);
      ctx.rotate(aiming ? ang : (face === 3 ? Math.PI * 0.85 : Math.PI * 0.15));
      const id = p.equip.weapon;
      if (id === 'bow') { ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(2, 0, 6.5, -1.2, 1.2); ctx.stroke(); ctx.strokeStyle = '#eee'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(4.2, -5.6); ctx.lineTo(4.2, 5.6); ctx.stroke(); }
      else if (id === 'revolver') { ctx.fillStyle = '#3a3e44'; ctx.fillRect(0, -1, 6, 2); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-1, 0, 2.5, 3); }
      else if (id === 'rifle' || id === 'shotgun' || id === 'sniper') { ctx.fillStyle = '#242a2c'; ctx.fillRect(-3, -1.3, id === 'sniper' ? 14 : 12, 2.6); ctx.fillStyle = id === 'shotgun' ? '#a67548' : '#65716d'; ctx.fillRect(-3, -1, 4, 2); ctx.fillStyle = '#aeb6b0'; ctx.fillRect(4, -1.3, 5, 0.6); ctx.fillStyle = '#242728'; ctx.fillRect(1, 1, 2, 3); if (id === 'sniper') { ctx.fillStyle = '#647576'; ctx.fillRect(1, -2.8, 4, 1.2); } }
      else if (id === 'knife') { ctx.fillStyle = '#cdd6de'; ctx.fillRect(0, -0.6, 5, 1.2); ctx.fillStyle = '#4a2a10'; ctx.fillRect(-2, -0.8, 2.4, 1.6); }
      else if (id === 'spear') { ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(10, 0); ctx.stroke(); ctx.fillStyle = '#d6dce0'; ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(9, -1.6); ctx.lineTo(9, 1.6); ctx.closePath(); ctx.fill(); }
      else if (id === 'stone_knife') { ctx.fillStyle = '#9a9a90'; ctx.fillRect(0, -0.8, 4.5, 1.6); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-2, -0.8, 2.4, 1.6); }
      else if (id === 'club') { ctx.fillStyle = '#7a5230'; ctx.fillRect(0, -1.2, 7, 2.4); ctx.beginPath(); ctx.arc(7.5, 0, 2.3, 0, 6.3); ctx.fill(); }
      else if (id === 'sword') { ctx.fillStyle='#b6c5c7';ctx.beginPath();ctx.moveTo(0,-1);ctx.lineTo(9,-1);ctx.lineTo(12,0);ctx.lineTo(9,1);ctx.lineTo(0,1);ctx.closePath();ctx.fill();ctx.fillStyle='#edf1e4';ctx.fillRect(0,-1,8,.5);ctx.fillStyle='#745239';ctx.fillRect(-3,-.8,3,1.6);ctx.fillStyle='#a7a7a1';ctx.fillRect(-.5,-2,1,4); }
      else if (id === 'mace') { ctx.fillStyle='#805e3d';ctx.fillRect(-3,-.7,10,1.4);ctx.fillStyle='#798889';ctx.beginPath();ctx.arc(8,0,2.5,0,6.3);ctx.fill();ctx.fillStyle='#d2d9cf';ctx.fillRect(7,-2,1,3); }
      ctx.restore();
    }
    if (p.carry && !lying) { const ic = GFX.itemIcon(p.carry.def), eating = p.job && p.job.type === 'eat' && p.job.stage === 2; if (eating) { const bite = (1 + Math.sin((o.time || 0) * 0.23)) * 0.5; ctx.drawImage(ic, -4.5 + bite * 1.5, -5.5 - bite * 2.5, 8, 8); ctx.fillStyle = look.skin; ctx.beginPath(); ctx.arc(2 + bite, -1.5 - bite * 2, 1.1, 0, 6.3); ctx.fill(); } else ctx.drawImage(ic, -7, -3, 15, 15); }
    ctx.restore();
  };

  GFX.drawBubble = function (ctx, px, py, s, icon, color) {
    ctx.save(); ctx.translate(px, py - 24 * s); ctx.fillStyle = 'rgba(15,18,22,0.85)'; ctx.strokeStyle = color; ctx.lineWidth = 1.2;
    const r = 8 * s; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.font = (9 * s) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(icon, 0, 0.5); ctx.restore();
  };

  // ---------------------------------------------------------------
  //  Тварини
  // ---------------------------------------------------------------
  GFX.drawAnimal = function (ctx, a, px, py, s) {
    const d = a.def; const sz = d.size; const face = a.face; const dir = face === 3 ? -1 : 1; const side = face === 1 || face === 3;
    const ph = a.phase || 0; const moving = a.moving; const leg = moving ? Math.sin(ph * 1.8) * 3 : 0;
    ctx.save(); ctx.translate(px, py); ctx.scale(s * sz, s * sz);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(1, 6, 10, 4, 0, 0, 6.3); ctx.fill();
    if (a.dead) { ctx.rotate(1.5); }
    const body = d.color, dark = U.shade(d.color, -0.28), light = U.shade(d.color, 0.25);
    const sp = a.species;
    const vertical = !side;
    ctx.fillStyle = dark;
    if (vertical) { for (const lx of [-4, 4]) { ctx.fillRect(lx - 1, -4 + (lx > 0 ? leg : -leg) * 0.5, 2.4, 9); } }
    else { for (const lx of [-6, -2, 3, 7]) ctx.fillRect(lx * dir - 1.2, 2 + ((lx + 2) % 3 === 0 ? leg : -leg) * 0.6, 2.4, 6); }
    ctx.fillStyle = body;
    if (vertical) {
      ctx.beginPath(); ctx.ellipse(0, 0, 6.8, 9, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(1.5, 1, 4, 6, 0, 0, 6.3); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
      // голова
      const hy = face === 0 ? 9 : -9; ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, hy, 4.4, 4.6, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(0, hy + (face === 0 ? 2 : -2), 2.4, 2.6, 0, 0, 6.3); ctx.fill();
      if (face === 0) { ctx.fillStyle = '#111'; ctx.fillRect(-2.6, hy - 1, 1.3, 1.3); ctx.fillRect(1.3, hy - 1, 1.3, 1.3); }
      if (sp === 'deer') { ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 1.2; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 2.4, hy - 2); ctx.lineTo(sx * 5, hy - 7); ctx.moveTo(sx * 3.6, hy - 5); ctx.lineTo(sx * 6, hy - 5.6); ctx.stroke(); } }
      if (sp === 'rabbit') { ctx.fillStyle = body; ctx.fillRect(-2.8, hy - 8, 1.8, 6); ctx.fillRect(1, hy - 8, 1.8, 6); }
      if (sp === 'boar') { ctx.fillStyle = '#eee'; ctx.fillRect(-3.4, hy + 1, 1.2, 2.6); ctx.fillRect(2.2, hy + 1, 1.2, 2.6); }
      if (sp === 'wolf' || sp === 'dog' || sp === 'cat') { ctx.fillStyle = dark; ctx.fillRect(-4, hy - 4, 2.4, 3.4); ctx.fillRect(1.6, hy - 4, 2.4, 3.4); }
    } else {
      ctx.beginPath(); ctx.ellipse(0, 0, 10, 6, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(-1 * dir, 2.5, 7, 2.6, 0, 0, 6.3); ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(10 * dir, -2, 4.6, 3.8, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(13 * dir, -1, 2.6, 2, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(10.5 * dir, -4, 1.4, 1.4);
      ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(8.5 * dir, -5); ctx.lineTo(10 * dir, -8); ctx.lineTo(11.4 * dir, -5); ctx.fill();
      // хвіст
      ctx.strokeStyle = sp === 'deer' ? '#f0f0f0' : dark; ctx.lineWidth = sp === 'wolf' || sp === 'dog' ? 2.4 : 2; ctx.beginPath(); ctx.moveTo(-9 * dir, -1); ctx.quadraticCurveTo(-13 * dir, -3 + (moving ? Math.sin(ph * 3) * 2 : 0), -14 * dir, -7); ctx.stroke();
      if (sp === 'deer') { ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(9.5 * dir, -5); ctx.lineTo(8 * dir, -11); ctx.moveTo(9 * dir, -8); ctx.lineTo(12 * dir, -10); ctx.stroke(); }
      if (sp === 'boar') { ctx.fillStyle = '#eee'; ctx.fillRect(13.4 * dir, 0.4, 2, 1); }
      if (sp === 'rabbit') { ctx.fillStyle = body; ctx.fillRect(8.4 * dir, -9, 1.6, 5); }
    }
    ctx.restore();
  };

  // Портрет для UI
  GFX.portrait = function (p, size) {
    size = size || 48;
    return mk(size, size, (x) => {
      const g = x.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#2c3a46'); g.addColorStop(1, '#161c22'); x.fillStyle = g; x.fillRect(0, 0, size, size);
      const fake = { look: p.look, gender: p.gender, face: 0, phase: 0, moving: false, equip: { apparel: p.equip && p.equip.apparel, weapon: null }, downed: false, sleeping: false, id: p.id };
      const sc = size / 20; x.save(); x.beginPath(); x.rect(0, 0, size, size); x.clip();
      // збільшений бюст
      GFX.drawPawn(x, fake, size / 2, size * 0.84, sc * 1.13, { hideWeapon: true }); x.restore();
    });
  };
})();
