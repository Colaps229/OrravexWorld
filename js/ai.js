'use strict';
// ============================================================
//  ai.js — поведінка колоністів: рух, роботи, потреби, лікування
// ============================================================
(function () {
  const D = RW.D, U = RW.U;
  const AI = RW.AI = {};
  const G = () => RW.G;

  // ------------------------------------------------------------
  //  Резервування та допоміжні функції
  // ------------------------------------------------------------
  function reserve(p, thing) { thing.res = p.id; (p.resList || (p.resList = [])).push(thing); }
  function reserveTile(p, i) { const g = G(); g.tileRes.set(i, p.id); (p.resTiles || (p.resTiles = [])).push(i); }
  function tileFree(p, i) { const r = G().tileRes.get(i); return r == null || r === p.id; }
  AI.release = function (p) {
    if (p.job && p.job.type === 'feed' && p.job.who && p.job.who.feedRes === p.id) p.job.who.feedRes = null;
    if (p.resList) { for (const t of p.resList) if (t.res === p.id) t.res = null; p.resList.length = 0; }
    if (p.resTiles) { const g = G(); for (const i of p.resTiles) if (g.tileRes.get(i) === p.id) g.tileRes.delete(i); p.resTiles.length = 0; }
    if (p.carry) {
      const g = G(), loads = p.carry.loads || [{ def: p.carry.def, n: p.carry.n, age: p.job && p.job.age || 0, data: p.job && p.job.data || null }];
      if (g && g.map) for (const load of loads) g.map.addItem(load.def, load.n, p.tx, p.ty, { age: load.age || 0, data: load.data || null });
      p.carry = null;
    }
    if (p.carrying) { const o = p.carrying; o.carriedBy = null; o.x = p.x; o.y = p.y; p.carrying = null; }
    p.destKey = null; p.arrived = false; p.path = null;
    if (p.sleeping) { p.sleeping = false; p.updateCap && p.updateCap(); }
    if (p.workBench) { p.workBench.working = false; p.workBench = null; }
  };
  function endJob(p) { AI.release(p); p.job = null; p.idleT = 0; }
  function setJob(p, job) { if (p.job) AI.release(p); job.stage = job.stage || 0; job.t = 0; p.job = job; p.idleT = 0; return job; }
  const tc = (i, w) => ({ x: (i % w) + 0.5, y: ((i / w) | 0) + 0.5 });
  const manh = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
  AI.manh = manh;

  function stepPath(p) {
    const map = G().map, w = map.w;
    if (!p.path || p.pi >= p.path.length) return true;
    const ni = p.path[p.pi];
    if (RW.Animal && p instanceof RW.Animal && p.faction !== 'colony' && map.bld[ni] && map.bld[ni].def.door) { p.path = null; p.destKey = null; return false; }
    if (map.cost[ni] === 0) { if (p.breach && map.bld[ni]) { p.blockedBy = map.bld[ni]; return false; } p.path = null; p.destKey = null; return false; }
    const tx = (ni % w) + 0.5, ty = ((ni / w) | 0) + 0.5;
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    let sp = p.moveSpeed();
    const c = map.cost[ni] || 1; if (c > 1.3) sp /= Math.max(1, c * 0.62);
    if (d <= sp) { p.x = tx; p.y = ty; p.pi++; p.phase += d * 3.2; p.moving = true; if (p.pi >= p.path.length) return true; return false; }
    p.x += dx / d * sp; p.y += dy / d * sp;
    if (Math.abs(dx) > Math.abs(dy)) p.face = dx > 0 ? 1 : 3; else p.face = dy > 0 ? 0 : 2;
    p.phase += sp * 3.2; p.moving = true;
    const bl = map.bld[Math.floor(p.y) * w + Math.floor(p.x)]; if (bl && bl.door) bl.door.open = 14;
    return false;
  }
  function hailRoof(map, i) { return map.isRoofed(i) && !(map.roof && map.roof[i] === 3); }

  // 'arrived' | 'moving' | 'fail'
  function moveTo(p, tx, ty, opt) {
    const map = G().map; opt = opt || {};
    if (RW.Animal && p instanceof RW.Animal && p.faction !== 'colony') opt = Object.assign({}, opt, { noDoors: true });
    const key = tx + ',' + ty + (opt.adj ? 'a' : '') + (opt.range ? 'r' + opt.range : '') + (opt.los ? 'l' : '') + (opt.breach ? 'b' : '');
    if (p.destKey !== key) {
      p.destKey = key; p.arrived = false;
      const path = map.path(p.x, p.y, tx, ty, opt);
      if (!path || (p._hailSheltered && path.some(i => !hailRoof(map, i)))) { p.destKey = null; return 'fail'; }
      p.path = path; p.pi = 0;
      if (path.length === 0) { p.arrived = true; return 'arrived'; }
    }
    if (p.arrived) return 'arrived';
    if (p._hailSheltered && p.path && p.pi < p.path.length && !hailRoof(map, p.path[p.pi])) { resetMove(p); return 'fail'; }
    if (!p.path) { p.destKey = null; return 'moving'; }
    if (stepPath(p)) { p.arrived = true; p.moving = false; return 'arrived'; }
    return 'moving';
  }
  AI.moveTo = moveTo; AI.stepPath = stepPath;
  function resetMove(p) { p.destKey = null; p.arrived = false; p.path = null; }
  function faceTo(p, x, y) { const dx = x - p.x, dy = y - p.y; if (Math.abs(dx) > Math.abs(dy)) p.face = dx > 0 ? 1 : 3; else p.face = dy > 0 ? 0 : 2; }
  AI.faceTo = faceTo;
  function nearDist(p, x, y) { return Math.hypot(p.x - x, p.y - y); }

  // Місце, з якого пішак працює біля об'єкта (прямокутник)
  function workSpot(p, x, y, w, h) {
    const map = G().map; const tiles = map.adjTiles(x, y, w, h);
    let best = null, bd = 1e9;
    for (const t of tiles) { if (p._hailSheltered && !hailRoof(map, t[1] * map.w + t[0])) continue; const d = Math.abs(t[0] + 0.5 - p.x) + Math.abs(t[1] + 0.5 - p.y); if (d < bd && map.regionOf(t[1] * map.w + t[0]) === map.regionOf(p.ty * map.w + p.tx)) { bd = d; best = t; } }
    return best;
  }
  function canReachRect(p, x, y, w, h) { return !!workSpot(p, x, y, w, h); }
  function reachTile(p, i) { const map = G().map; return map.regionOf(p.ty * map.w + p.tx) && map.regionOf(i) === map.regionOf(p.ty * map.w + p.tx); }

  // Речі на землі не перешкоджають руху; до предмета під спорудою можна підійти збоку.
  function itemReachable(p, i) {
    const map = G().map;
    if (p._hailSheltered && !hailRoof(map, i)) return false;
    if (map.cost[i] > 0) return !!reachTile(p, i);
    return map.reachable(p.tx, p.ty, i % map.w, (i / map.w) | 0, true);
  }
  function moveToItem(p, it) {
    const map = G().map, x = it.i % map.w, y = (it.i / map.w) | 0;
    return moveTo(p, x, y, map.cost[it.i] > 0 ? undefined : { adj: true });
  }

  // Предмет, який можна підібрати і донести
  function pickItem(p, defs, pred, maxD) {
    const map = G().map; const w = map.w;
    return map.findItem(defs, p.tx, p.ty, it => { if (!reachTile(p, it.i) || (p._hailSheltered && !hailRoof(map, it.i))) return false; return pred ? pred(it) : true; }, maxD);
  }
  function giveCarry(p, def, n) { p.carry = { def, n }; }
  function dropCarry(p, x, y) { if (!p.carry) return; const g = G(); g.map.addItem(p.carry.def, p.carry.n, x == null ? p.tx : x, y == null ? p.ty : y); p.carry = null; }

  // ------------------------------------------------------------
  //  Пошук ліжка
  // ------------------------------------------------------------
  function isBedBuilding(b) { return b && b.def.bed && !b.dead && !(G().map.items.get(b.y * G().map.w + b.x) || []).some(it => !it.dead && D.items[it.def] && D.items[it.def].cat === 'corpse'); }
  function findBed(p, patient) {
    const g = G(), map = g.map;
    if (!patient && p.bed && !p.bed.dead && (p.bed.res == null || p.bed.res === p.id) && isBedBuilding(p.bed) && !p.bed.prison && !p.bed.def.bed.med && reachTile(p, p.bed.y * map.w + p.bed.x)) return p.bed;
    let best = null, bs = -1e9;
    for (const b of map.buildings) {
      if (!isBedBuilding(b) || b.prison) continue;
      const partner = b.def.bed.double && b.owner != null && ['lover','spouse','fiance'].includes(p.rel[b.owner]);
      if (b.res != null && b.res !== p.id && !partner) continue;
      if (b.owner != null && b.owner !== p.id && !partner) continue;
      if (b.def.bed.med && !patient) continue;
      if (!reachTile(p, b.y * map.w + b.x)) continue;
      let sc = -manh(p.tx, p.ty, b.x, b.y) * 0.5 + b.def.bed.q * 10;
      if (patient && b.def.bed.med) sc += 30;
      if (b.owner === p.id || partner) sc += 100;
      if (b.def.bed.double && Object.values(p.rel).some(v => ['lover','spouse','fiance'].includes(v))) sc += 25;
      if (sc > bs) { bs = sc; best = b; }
    }
    return best;
  }
  function bedWanted(p) { return p.ill.some(i => D.illnesses[i.id] && !D.illnesses[i.id].env && i.sev > 0.03) || p.pain > 0.1 || p.blood < 0.9 || p.injuries.some(i => i.amt > 0.75 && i.type !== 'missing' && !i.perm); }

  // ------------------------------------------------------------
  //  Їжа
  // ------------------------------------------------------------
  const MEAL_ORDER = ['meal_fine', 'meal_simple'];
  function isPreparedFood(def) {
    return Object.values(D.recipes).some(r => r.out === def && r.bench && r.bench.includes('stove') && D.items[def] && D.items[def].cat === 'meal');
  }
  function edibleFood(def) {
    const d=D.items[def]; return !!d && d.nutr>0 && d.cat==='meal';
  }
  function findFood(p) {
    const g=G(),map=g.map,defs=Object.keys(D.items).filter(edibleFood);
    // Food under an impassable object can be collected from an adjacent tile.
    return map.findItem(defs,p.tx,p.ty,it=>it.n>0 && (it.bad||0)<=g.tick && itemReachable(p,it.i));
  }

  function eatSpot(p) {
    const map = G().map; let best = null, bestScore = Infinity;
    const region = map.regionOf(p.ty * map.w + p.tx); if (!region) return null;
    for (const b of map.buildings) {
      if (!b.def.table || b.dead || b.decon) continue;
      for (const t of map.adjTiles(b.x, b.y, b.w, b.h)) {
        const i = t[1] * map.w + t[0];
        if (map.regionOf(i) !== region) continue;
        const chair = map.bld[i];
        const score = manh(p.tx, p.ty, t[0], t[1]) - (chair && chair.def.chair ? 4 : 0);
        if (score < bestScore) { bestScore = score; best = t; }
      }
    }
    return best;
  }

  // ------------------------------------------------------------
  //  Работи (WorkGivers)
  // ------------------------------------------------------------
  const GIVERS = {};

  GIVERS.firefight = function (p) {
    const g = G(); let best = null, bd = 18;
    for (const f of g.map.fires.values()) {
      if (f.res && f.res !== p.id) continue;
      const d = manh(p.tx, p.ty, f.x, f.y); if (d < bd && g.map.reachable(p.tx, p.ty, f.x, f.y, true)) { bd = d; best = f; }
    }
    if (!best) return null; reserve(p, best);
    return { type: 'fire', fire: best };
  };

  function patientNeeds(pt) {
    if (pt.dead) return null;
    let sev = 0;
    for (const i of pt.injuries) { if (i.type === 'missing' || i.perm) continue; if (!i.tended && (i.bleed > 0.00004 || i.amt > 0.75)) sev = Math.max(sev, 0.5 + Math.min(0.5, i.bleed * 4000)); }
    for (const il of pt.ill) { const d = D.illnesses[il.id]; if (!d || d.env) continue; if ((il.tendLeft || 0) <= 0 && il.sev > 0.03) sev = Math.max(sev, 0.4 + il.sev * 0.6); }
    return sev > 0 ? sev : null;
  }
  GIVERS.doctor = function (p) {
    const g = G(); let best = null, bs = -1;
    for (const pt of g.pawns) {
      if (pt === p || (pt.faction !== 'colony' && pt.faction !== 'prisoner') || pt.res && pt.res !== p.id || pt.carriedBy) continue;
      const sev = patientNeeds(pt); if (sev == null) continue;
      if (!reachTile(p, pt.ty * g.map.w + pt.tx) && !g.map.reachable(p.tx, p.ty, pt.tx, pt.ty, true)) continue;
      const sc = sev * 20 - manh(p.tx, p.ty, pt.tx, pt.ty) * 0.2; if (sc > bs) { bs = sc; best = pt; }
    }
    if (best) {
      // Якщо без свідомості і не в ліжку — спершу відносимо
      if (best.faction === 'colony' && best.downed && !best.inBed && !best.carriedBy) {
        const bed = findBed(best, true);
        if (bed) { reserve(p, best); reserve(p, bed); return { type: 'rescue', who: best, bed }; }
      }
      reserve(p, best);
      return { type: 'tend', who: best };
    }
    // Відносимо поранених, що лежать без ліжка
    for (const pt of g.pawns) {
      if (pt === p || pt.faction !== 'colony' || !pt.downed || pt.inBed || pt.carriedBy || pt.res) continue;
      const bed = findBed(pt, true); if (!bed) continue;
      reserve(p, pt); reserve(p, bed); return { type: 'rescue', who: pt, bed };
    }
    return null;
  };

  GIVERS.hunt = function (p) {
    const g = G();
    const w = p.equip.weapon && D.items[p.equip.weapon].w;
    if (!w || w.kind !== 'ranged') return null;
    let best = null, bd = 60;
    for (const a of g.animals) {
      if (!a.hunt || a.dead || (a.res && a.res !== p.id)) continue;
      const d = manh(p.tx, p.ty, a.tx, a.ty); if (d < bd) { bd = d; best = a; }
    }
    if (!best) return null; reserve(p, best);
    return { type: 'hunt', target: best };
  };

  GIVERS.construct = function (p) {
    const g = G(), map = g.map;
    // розбирання
    for (const b of map.buildings) {
      if (!b.decon || (b.res && b.res !== p.id)) continue;
      if (!canReachRect(p, b.x, b.y, b.w, b.h)) continue;
      reserve(p, b); return { type: 'decon', b };
    }
    let best = null, bd = 1e9, clearI = -1;
    for (const bp of map.blueprints) {
      if (bp.res && bp.res !== p.id) continue;
      // перешкоди (дерево, скеля) в межах креслення: будівельник спершу прибирає їх
      let bi = -1; for (let yy = bp.y; yy < bp.y + bp.h && bi < 0; yy++) for (let xx = bp.x; xx < bp.x + bp.w; xx++) { const ii = yy * map.w + xx; const pl = map.plant[ii]; if (map.blk[ii] > 0 || (pl && D.plants[pl.def].tree)) { bi = ii; break; } }
      if (bi >= 0) {
        if (!tileFree(p, bi)) continue; const bx = bi % map.w, by = (bi / map.w) | 0;
        if (!map.reachable(p.tx, p.ty, bx, by, true)) continue;
        const d = manh(p.tx, p.ty, bx, by) - 1000; if (d < bd) { bd = d; best = bp; clearI = bi; } continue;
      }
      if (!canReachRect(p, bp.x, bp.y, bp.w, bp.h) && !map.reachable(p.tx, p.ty, bp.x, bp.y, true)) continue;
      // чи вистачає матеріалів
      let ok = true;
      for (const k in bp.need) { const miss = bp.need[k] - (bp.have[k] || 0); if (miss > 0 && map.count(k) < Math.min(miss, 1)) { ok = false; bp.missing = k; break; } }
      if (!ok) continue; bp.missing = null;
      const d = manh(p.tx, p.ty, bp.x, bp.y); if (d < bd) { bd = d; best = bp; }
    }
    if (!best) return null;
    if (clearI >= 0) { reserveTile(p, clearI); if (map.blk[clearI] > 0) { map.desig.set(clearI, 'mine'); return { type: 'mine', i: clearI }; } map.desig.set(clearI, 'chop'); return { type: 'chop', i: clearI }; }
    reserve(p, best);
    return { type: 'build', bp: best };
  };

  GIVERS.mine = function (p) {
    const g = G(), map = g.map; let best = null, bd = 1e9;
    for (const [i, t] of map.desig) {
      if (t !== 'mine' || !map.blk[i] || !tileFree(p, i)) continue;
      const x = i % map.w, y = (i / map.w) | 0;
      const d = manh(p.tx, p.ty, x, y); if (d >= bd) continue;
      if (!map.reachable(p.tx, p.ty, x, y, true)) continue;
      bd = d; best = i;
    }
    if (best == null) return billJob(p, 'mining'); reserveTile(p, best);
    return { type: 'mine', i: best };
  };

  function canSowAt(p, i, crop) {
    const g = G(), map = g.map, z = map.zoneAt[i], pd = D.plants[crop];
    if (!z || z.type !== 'grow' || !z.sow || z.crop !== crop || !pd || !pd.crop) return false;
    if (pd.research && !g.research.done.has(pd.research)) return false;
    return !map.plant[i] && !map.bld[i] && map.cost[i] > 0 && tileFree(p, i) && RW.Farming.canGrow(map, i) && map.tempAt(i, g.outTemp) + (RW.Farming.hydro(map, i) ? 3 : 0) >= pd.minT + 1;
  }

  GIVERS.grow = function (p) {
    const g = G(), map = g.map; let best = null, bd = 1e9, kind = null;
    // збір врожаю
    for (const z of map.zones) {
      if (z.type !== 'grow') continue;
      for (const i of z.cells) {
        const pl = map.plant[i]; if (!pl || pl.growth < 1 || !tileFree(p, i)) continue;
        const pd = D.plants[pl.def]; if (!pd.crop) continue;
        const x = i % map.w, y = (i / map.w) | 0; const d = manh(p.tx, p.ty, x, y);
        if (d < bd && reachTile(p, i)) { bd = d; best = i; kind = 'harvest'; }
      }
    }
    if (best == null) {
      for (const [i, t] of map.desig) {
        if ((t !== 'chop' && t !== 'harvest') || !tileFree(p, i)) continue;
        const pl = map.plant[i]; if (!pl) { map.desig.delete(i); continue; }
        const pd = D.plants[pl.def];
        if (t === 'harvest' && pl.growth < 1) continue;
        const x = i % map.w, y = (i / map.w) | 0; const d = manh(p.tx, p.ty, x, y);
        if (d < bd && map.reachable(p.tx, p.ty, x, y, true)) { bd = d; best = i; kind = t; }
      }
    }
    if (best == null) {
      for (const z of map.zones) {
        if (z.type !== 'grow' || !z.sow) continue;
        const crop = D.plants[z.crop]; if (!crop) continue;
        if (crop.research && !g.research.done.has(crop.research)) continue;
        for (const i of z.cells) {
          if (!canSowAt(p, i, z.crop)) continue;
          const x = i % map.w, y = (i / map.w) | 0; const d = manh(p.tx, p.ty, x, y);
          if (d < bd && reachTile(p, i)) { bd = d; best = i; kind = 'sow'; job = z; }
        }
      }
    }
    if (best == null) return null; reserveTile(p, best);
    if (kind === 'sow') { const z = map.zoneAt[best]; return { type: 'sow', i: best, crop: z ? z.crop : 'rice' }; }
    return { type: kind === 'chop' ? 'chop' : 'harvest', i: best };
  };
  let job; // (затичка для змінної в GIVERS.grow)

  GIVERS.cook = function (p) {
    const g = G(), map = g.map;
    // розбір туш
    const it = pickItem(p, ['corpse_animal'], i => true);
    if (it) { reserve(p, it); return { type: 'butcher', item: it }; }
    return billJob(p, 'cooking');
  };
  GIVERS.craft = function (p) { return billJob(p, 'crafting'); };

  function matchesGroup(def, group) {
    const d = D.items[def]; if (!d) return false;
    if (group === 'rawfood') return d.cat === 'rawfood';
    if (group === 'meat') return d.kind === 'meat';
    if (group === 'veg') return d.kind === 'veg';
    return false;
  }
  function bufCount(b, spec) {
    if (spec.item) return b.buf[spec.item] || 0;
    let c = 0; for (const k in b.buf) if (matchesGroup(k, spec.group)) c += b.buf[k]; return c;
  }
  function availableCount(b, spec, map, p) {
    let c = bufCount(b, spec);
    const defs = spec.item ? [spec.item] : Object.keys(D.items).filter(k => matchesGroup(k, spec.group));
    for (const k of defs) { const stacks = map.byDef.get(k); if (!stacks) continue; for (const it of stacks) if (!it.dead && !it.forbid && !it.res && (it.bad || 0) <= G().tick && itemReachable(p, it.i)) c += it.n; }
    return c;
  }
  function billActive(b, bill, g) {
    const r = D.recipes[bill.recipe]; if (!r || bill.paused) return false;
    if (r.research && !g.research.done.has(r.research)) return false;
    if (bill.mode === 'count') return bill.left > 0;
    if (bill.mode === 'until') return g.map.count(r.out) < bill.n;
    return true;
  }
  function billJob(p, skill, benchKey) {
    const g = G(), map = g.map;
    let best = null, bd = 1e9;
    for (const b of map.buildings) {
      if (benchKey && b.key !== benchKey) continue;
      if (!b.def.bench || !b.bills.length || (b.res && b.res !== p.id)) continue;
      if (b.def.salt_site && !map.nearRock(b.x, b.y)) continue;
      if (b.def.power < 0 && !b.on) continue;
      for (const bill of b.bills) {
        const r = D.recipes[bill.recipe]; if (!r || r.skill !== skill) continue;
        if (!billActive(b, bill, g)) continue;
        if (!r.ing.every(s => availableCount(b, s, map, p) >= s.n)) continue;
        if (!canReachRect(p, b.x, b.y, b.w, b.h)) continue;
        const d = manh(p.tx, p.ty, b.x, b.y); if (d < bd) { bd = d; best = { b, bill }; }
        break;
      }
    }
    if (!best) return null; reserve(p, best.b);
    return { type: 'bill', b: best.b, bill: best.bill };
  }

  GIVERS.research = function (p) {
    const g = G(), map = g.map;
    if (!g.research.current) return null;
    let best = null, bd = 1e9;
    for (const b of map.buildings) {
      if (!b.def.research_bench || (b.res && b.res !== p.id)) continue;
      if (!canReachRect(p, b.x, b.y, b.w, b.h)) continue;
      const d = manh(p.tx, p.ty, b.x, b.y); if (d < bd) { bd = d; best = b; }
    }
    if (!best) return null; reserve(p, best);
    return { type: 'research', b: best };
  };

  GIVERS.haul = function (p) {
    const g = G(), map = g.map;
    // годування лежачих
    for (const pt of g.pawns) {
      if (pt === p || pt.faction !== 'colony' || !(pt.downed || pt.inBed) || pt.needs.food > 0.33 || (pt.feedRes && pt.feedRes !== p.id)) continue;
      const food = findFood(p, true); if (!food) break;
      if (!g.map.reachable(p.tx, p.ty, pt.tx, pt.ty, true)) continue;
      reserve(p, food); pt.feedRes = p.id; return { type: 'feed', who: pt, item: food };
    }
    // перенесення в склад
    const zones = map.zones.filter(z => z.type === 'stock' && z.cells.size);
    let best = null, bd = 1e9, dest = null;
    if (zones.length) {
      for (const [i, arr] of map.items) {
        if (!arr || !arr.length) continue;
        for (const it of arr) {
          if (it.forbid || it.res || it.dead) continue;
          const d0 = D.items[it.def];
          if (d0.cat === 'corpse' || d0.cat === 'waste') continue;
          const z0 = map.zoneAt[i]; if (z0 && z0.type === 'dump' && it.def !== 'meat') continue; if ((it.bad || 0) > g.tick) continue;
          let pz = zones; if (z0 && z0.type === 'stock' && z0.accepts(it.def)) { pz = zones.filter(z => (z.priority || 0) >= (z0.priority || 0)); if (!pz.length) continue; }
          if (map.bp[i] && false) continue;
          const x = i % map.w, y = (i / map.w) | 0; const d0m = manh(p.tx, p.ty, x, y);
          // терміновість: їжа, що псується, переноситься першою; ще швидше — якщо лежить просто неба
          const urg = (d0.rot ? (map.isRoofed(i) ? 28 : 46) : 0);
          if (d0m > 400 || !itemReachable(p, i)) continue;
          const dc = findStockCell(p, it, pz, z0 && z0.type === 'stock' && z0.accepts(it.def) ? (z0.priority || 0) : null); if (dc == null) continue;
          const zp = map.zoneAt[dc] ? (map.zoneAt[dc].priority == null ? 2 : map.zoneAt[dc].priority) : 2;
          const outside = !z0 || z0.type !== 'stock';
          const d = d0m - urg - zp * 6 - (outside ? 1000 : 0); // спершу речі поза складом
          if (d >= bd) continue;
          bd = d; best = it; dest = dc;
        }
      }
    }
    if (best) { reserve(p, best); reserveTile(p, dest); return { type: 'haul', item: best, dest }; }
    // дозаправка
    for (const b of map.buildings) {
      if (!b.def.fuel || (b.res && b.res !== p.id)) continue;
      if (b.fuel > b.def.fuel.cap * 0.45) continue;
      if (b.def.power > 0 && !g.map.networks.length) { /* генератор все одно заправляємо */ }
      if (!canReachRect(p, b.x, b.y, b.w, b.h)) continue;
      const wd = pickItem(p, [b.def.fuel.item], it => (it.bad || 0) <= g.tick && itemReachable(p, it.i)); if (!wd) continue;
      reserve(p, b); return { type: 'refuel', b };
    }
    // трупи → могили
    for (const [i, arr] of map.items) {
      for (const it of arr) {
        if (it.def !== 'corpse' || it.res || it.dead || it.data && it.data.buried) continue;
        const grave = findGrave(p);
        if (!grave) break;
        if (!reachTile(p, i)) continue;
        reserve(p, it); reserve(p, grave); return { type: 'bury', item: it, grave };
      }
    }
    return null;
  };
  function findGrave(p) {
    const map = G().map;
    for (const b of map.buildings) {
      if (!b.def.grave || b.res || b.occupant) continue;
      if (canReachRect(p, b.x, b.y, b.w, b.h)) return b;
    }
    return null;
  }
  function findStockCell(p, it, zones, sourcePriority, cargo) {
    const map = G().map; const stack = D.items[it.def].stack; let best = null, bd = 1e9;
    for (const z of zones) {
      if (!z.accepts(it.def)) continue;
      for (const c of z.cells) {
        const r = G().tileRes.get(c); if (r != null && r !== p.id) continue;
        const planned = (cargo || []).filter(load => load.dest === c);
        if (planned.some(load => load.def !== it.def)) continue;
        const incoming = planned.reduce((n, load) => n + load.n, 0);
        if (map.cost[c] === 0 || map.terrain[c] <= 1 || c === it.i || (p._hailSheltered && !hailRoof(map, c))) continue;
        const arr = map.items.get(c);
        if (arr && arr.length) { if (!(arr[0].def === it.def && arr[0].n < stack && arr[0] !== it && !arr[0].forbid)) continue; }
        if ((arr && arr.length ? arr[0].n : 0) + incoming >= stack) continue;
        if (sourcePriority != null && (z.priority || 0) === sourcePriority) { if (!arr || !arr.length || arr[0].n < it.n || (arr[0].n === it.n && c > it.i)) continue; }
        const x = c % map.w, y = (c / map.w) | 0; const d = manh(p.tx, p.ty, x, y) - (arr && arr.length ? 6 : 0) - (z.priority == null ? 2 : z.priority) * 9;
        if (d < bd && reachTile(p, c)) { bd = d; best = c; }
      }
    }
    return best;
  }

  AI.orderWeapon = function (p, it, action) {
    const g = G(), map = g && g.map;
    if (!map || !p || p.dead || p.downed || p.drafted || !it || it.dead || !D.items[it.def] || D.items[it.def].cat !== 'weapon') return 'Оберіть здорового колоніста поза бойовим режимом';
    if (it.res && it.res !== p.id) return 'Предмет зайнятий';
    if (!reachTile(p, it.i)) return 'До зброї немає шляху';
    if (action === 'equip' && p.noViolence) return 'Цей колоніст не може воювати';
    let dest = null;
    if (action === 'haul') {
      const zone = map.zoneAt[it.i];
      if (zone && zone.type === 'stock') return 'Зброя вже на складі';
      dest = findStockCell(p, it, map.zones.filter(z => z.type === 'stock' && z.cells.size));
      if (dest == null) return 'Немає доступного місця на складі для цієї зброї';
    } else if (action !== 'equip') return 'Невідомий наказ';
    endJob(p); it.forbid = false; reserve(p, it);
    if (action === 'haul') { reserveTile(p, dest); setJob(p, { type: 'haul', item: it, dest }); }
    else setJob(p, { type: 'equip', item: it, manual: true });
    return null;
  };

  // Пояснюємо, чому доступні припаси неможливо перенести.
  AI.haulStatus = function (p) {
    const g = G(), map = g.map;
    if (!p || p.faction !== 'colony' || !p.work || p.work.haul !== 1) return '';
    if (p._haulStatusUntil && g.tick < p._haulStatusUntil) return p._haulStatus || '';
    const zones = map.zones.filter(z => z.type === 'stock' && z.cells.size);
    let loose = false, allowed = false, reachable = false, destination = false;
    for (const [i, items] of map.items) {
      const z = map.zoneAt[i]; if (z && (z.type === 'stock' || z.type === 'dump')) continue;
      for (const it of items) {
        const d = D.items[it.def]; if (!d || d.cat === 'corpse' || d.cat === 'waste' || it.dead) continue;
        loose = true; if (it.forbid) continue; allowed = true;
        if (!itemReachable(p, i)) continue; reachable = true;
        if (findStockCell(p, it, zones) != null) { destination = true; break; }
      }
      if (destination) break;
    }
    let result = '';
    if (loose && !allowed) result = 'Речі заборонені — дозвольте їх';
    else if (allowed && !zones.length) result = 'Немає зони складу';
    else if (allowed && !reachable) result = 'Речі поза складом недоступні';
    else if (reachable && !destination) result = 'Склад заповнений, недоступний або не приймає ці речі';
    p._haulStatus = result; p._haulStatusUntil = g.tick + 120; return result;
  };

  AI.GIVERS = GIVERS;

  function pendingExtraction(p) {
    const map = G().map;
    if (p.work.construct > 0 && p.canDo('construct') && !(p.wcool && p.wcool.construct > G().tick)) {
      const b = map.buildings.find(b => b.decon && (!b.res || b.res === p.id) && canReachRect(p, b.x, b.y, b.w, b.h));
      if (b) return { type: 'decon', b, wt: 'construct' };
    }
    if (p.work.mine > 0 && p.canDo('mine') && !(p.wcool && p.wcool.mine > G().tick)) {
      for (const [i, kind] of map.desig) if (kind === 'mine' && map.blk[i] && tileFree(p, i) && map.reachable(p.tx, p.ty, i % map.w, Math.floor(i / map.w), true)) return { type: 'mine', i, wt: 'mine' };
    }
    return pendingTree(p);
  }
  function pendingTree(p) {
    const g = G(), map = g.map;
    if (!(p.work.grow > 0) || !p.canDo('grow') || (p.wcool && p.wcool.grow > g.tick)) return null;
    let best = null, distance = Infinity;
    for (const [i, kind] of map.desig) {
      const plant = map.plant[i];
      if (kind !== 'chop' || !plant || !D.plants[plant.def].tree || !tileFree(p, i)) continue;
      const x = i % map.w, y = Math.floor(i / map.w), d = manh(p.tx, p.ty, x, y);
      if (d < distance && map.reachable(p.tx, p.ty, x, y, true)) { best = i; distance = d; }
    }
    return best == null ? null : { type: 'chop', i: best, wt: 'grow' };
  }
  function emptyGeneratorJob(p) {
    const g=G(),map=g.map;
    if (!(p.work.haul>0) || !p.canDo('haul') || (p.wcool && p.wcool.haul>g.tick)) return null;
    for (const b of map.buildings) {
      if (b.key!=='wood_gen' || b.dead || b.decon || b.fuel>0 || (b.res && b.res!==p.id) || !canReachRect(p,b.x,b.y,b.w,b.h)) continue;
      const item=pickItem(p,['wood'],it=>(it.bad||0)<=g.tick && itemReachable(p,it.i));
      if (item) return {type:'refuel',b,item,wt:'haul'};
    }
    return null;
  }
  function findWork(p) {
    const order = D.workTypes.map((w, idx) => ({ w, idx, pr: p.work[w.id] || 0 })).filter(o => o.pr > 0 && p.canDo(o.w.id));
    order.sort((a, b) => a.pr - b.pr || ((a.w.id === 'haul' ? 1 : a.w.id === 'firefight' || a.w.id === 'doctor' ? 0 : 2) - (b.w.id === 'haul' ? 1 : b.w.id === 'firefight' || b.w.id === 'doctor' ? 0 : 2)) || a.idx - b.idx);
    const tk = G().tick;
    // Невідкладна допомога, потім їжа й переробка предметів.
    for (const wt of ['firefight', 'doctor', 'fuel', 'cook', 'craft']) {
      if (wt === 'fuel') { const j=emptyGeneratorJob(p); if(j) { reserve(p,j.b); reserve(p,j.item); return j; } continue; }
      if (!(p.work[wt] > 0) || !p.canDo(wt) || (p.wcool && p.wcool[wt] > tk)) continue;
      const j = wt === 'cook' ? billJob(p, 'cooking') : wt === 'craft' ? billJob(p, 'crafting', 'salvage_bench') : GIVERS[wt](p);
      if (j) { j.wt = wt; return j; }
    }
    const tree = p.work.haul > 0 ? pendingExtraction(p) : null;
    // захист від «голодування» перенесення: якщо давно не носили, а є що — носимо навіть при низькому пріоритеті
    if (tree == null && p.work.haul > 0 && p.canDo('haul') && tk - (p.lastHaul || 0) > 450 && !(p.wcool && p.wcool.haul > tk)) {
      const hj = GIVERS.haul(p); p.lastHaul = hj ? tk : tk - 300;
      if (hj) { hj.wt = 'haul'; return hj; }
    }
    for (const o of order) {
      if (p.wcool && p.wcool[o.w.id] > tk) continue;
      if (o.w.id === 'haul' && tree != null) { if (tree.b) reserve(p, tree.b); else reserveTile(p, tree.i); return tree; }
      const gv = GIVERS[o.w.id]; if (!gv) continue;
      const j = gv(p); if (j) { j.wt = o.w.id; if (o.w.id === 'haul') p.lastHaul = tk; return j; }
    }
    return null;
  }

  // ------------------------------------------------------------
  //  Вибір завдання
  // ------------------------------------------------------------
  function chooseJob(p) {
    const g = G(), map = g.map; const hr = D.hour(g.tick); const sched = p.sched[hr];
    // 1. постільний режим
    if (bedWanted(p)) { const bed = findBed(p, true); if (bed) { reserve(p, bed); return { type: 'rest', bed, patient: true }; } }
    // 2. їжа
    if (p.needs.food < 0.3) { const f = findFood(p); if (f) { reserve(p, f); return { type: 'eat', item: f }; } }
    // 3. сон
    if (p.needs.rest < 0.18 || (sched === 'sleep' && p.needs.rest < 0.85)) { return sleepJob(p); }
    // Не відкладати екіпірування нескінченно, коли роботи багато.
    if (g.tick >= (p.nextEquipCheck || 0)) { p.nextEquipCheck = g.tick + 900 + (p.id % 90); const eq = equipJob(p); if (eq) return eq; }
    // Коротка розмова під час відпочинку перед поверненням до роботи.
    if (sched==='joy' && !p.isChild) { const chat=socialJob(p); if(chat) return chat; }
    // 4. виробничі роботи
    if (sched !== 'joy' || p.needs.joy > 0.9) {
      const j = (sched === 'sleep' && p.needs.rest >= 0.85 && false) ? null : findWork(p);
      if (j) return j;
    }
    // 5. їжа (необов'язкова)
    if (p.needs.food < 0.4) { const f = findFood(p); if (f) { reserve(p, f); return { type: 'eat', item: f }; } }
    // 7. розваги
    if (p.needs.joy < 0.55 || sched === 'joy') { const j = joyJob(p); if (j) return j; }
    // 8. спілкування/блукання
    return idleJob(p);
  }
  function sleepJob(p) {
    const bed = findBed(p, false);
    if (bed) { if (!bed.def.bed.double) reserve(p, bed); return { type: 'sleep', bed }; }
    return { type: 'sleep', ground: true };
  }
  function equipJob(p) {
    if (p.noViolence && p.equip.weapon) return null;
    const g = G(), map = g.map;
    const want = (it) => {
      const d = D.items[it.def];
      if (d.cat === 'weapon') return false;
      if (d.cat === 'apparel') {
        const cur = p.equip.apparel && D.items[p.equip.apparel].ap; const a = d.ap;
        if (RW.Quality) { const cd = p.equip.apparel ? D.items[p.equip.apparel] : null; const cs = cd ? RW.Quality.score({ data: { q: p.equip.aq } }, cd) : 0; return RW.Quality.score(it, d) > cs + 3; }
        const score = x => x ? x.insul * 0.5 + (x.sharp + x.blunt) * 40 : 0;
        return score(a) > score(cur) + 3;
      }
      return false;
    };
    const it = pickItem(p, ['rifle', 'revolver', 'bow', 'club', 'knife', 'flak_vest', 'parka', 'tribal_wear', 'spear', 'sword', 'mace', 'shotgun', 'sniper', 'leather_jacket', 'plate_armor', 'duster'], i => want(i), 60);
    if (!it) return null; reserve(p, it);
    return { type: 'equip', item: it };
  }
  function joyJob(p) {
    const g = G(), map = g.map; let best = null, bs = -1e9;
    for (const b of map.buildings) {
      const jd = b.def.joy; if (!jd && !b.def.social) continue;
      if (b.res && b.res !== p.id) continue;
      if (b.def.power < 0 && !b.on) continue;
      if (b.def.fuel && !(b.fuel > 0)) continue;
      if (!canReachRect(p, b.x, b.y, b.w, b.h)) continue;
      const kind = jd ? jd.kind : 'fire';
      let sc = -manh(p.tx, p.ty, b.x, b.y) * 0.3 + (1 - (p.tol[kind] || 0)) * 15;
      if (sc > bs) { bs = sc; best = b; }
    }
    // тварини
    let pet = null, pd = 14;
    for (const a of g.animals) { if (a.faction !== 'colony' || a.dead || !map.reachable(p.tx, p.ty, a.tx, a.ty, true)) continue; const d = manh(p.tx, p.ty, a.tx, a.ty); if (d < pd) { pd = d; pet = a; } }
    if (pet && (!best || Math.random() < 0.3)) return { type: 'pet', pet };
    if (best) { reserve(p, best); return { type: 'joy', b: best }; }
    return { type: 'stargaze' };
  }
  function socialJob(p) {
    const g=G(), map=g.map;
    if (g.tick-(p.lastSocial || 0)<=350) return null;
    let best=null, score=Infinity;
    for (const o of g.pawns) {
      if (o===p || o.dead || o.faction!=='colony' || o.downed || o.sleeping || o.mental || o.drafted || o.isChild || g.tick-(o.lastSocial || 0)<=350) continue;
      if (o.job && !['wander','chat','stargaze','joy','pet'].includes(o.job.type)) continue;
      const d=Math.hypot(o.x-p.x,o.y-p.y);
      if (d<18 && d<score && map.reachable(p.tx,p.ty,o.tx,o.ty,true)) { best=o; score=d; }
    }
    return best ? {type:'chat',who:best} : null;
  }
  function idleJob(p) {
    const g = G(), map = g.map;
    const chat=socialJob(p); if (chat) return chat;
    // блукання біля дому
    const cx = g.home.x, cy = g.home.y;
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 7;
      const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (!map.inb(x, y) || map.cost[y * map.w + x] === 0) continue;
      if (!map.reachable(p.tx, p.ty, x, y, false)) continue;
      return { type: 'wander', x, y, wait: U.ri(40, 200) };
    }
    return { type: 'wander', x: p.tx, y: p.ty, wait: 60 };
  }

  // ------------------------------------------------------------
  //  Виконання завдань
  // ------------------------------------------------------------
  const RUN = {};
  const FAIL = 'fail', DONE = 'done';

  RUN.wander = function (p, j) {
    if (j.stage === 0) { const r = moveTo(p, j.x, j.y); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 1; j.t = j.wait; p.moving = false; } return; }
    p.moving = false; if (--j.t <= 0) return DONE;
  };
  RUN.stargaze = function (p, j) { p.moving = false; p.needs.joy = Math.min(1, p.needs.joy + 0.0009); if (++j.t > 400 + U.hashStr(p.id) % 200) return DONE; };
  RUN.chat = function (p, j) {
    const o = j.who; if (!o || o.dead || o.downed || o.sleeping || o.mental || o.drafted) return FAIL;
    if (j.stage === 0) {
      if (Math.hypot(o.x - p.x, o.y - p.y) < 1.7) { j.stage = 1; j.t = 0; resetMove(p); p.moving = false; faceTo(p, o.x, o.y); return; }
      const r = moveTo(p, o.tx, o.ty, { adj: true }); if (r === 'fail') return FAIL; if (r === 'arrived') { if (Math.hypot(o.x - p.x, o.y - p.y) > 2.2) { resetMove(p); } else j.stage = 1; }
      if (++j.t > 600) return FAIL; return;
    }
    p.moving = false; faceTo(p, o.x, o.y);
    if (++j.t === 80) { RW.Social.interact(p, o); p.lastSocial = G().tick; o.lastSocial = G().tick; }
    if (j.t > 130) return DONE;
  };
  RUN.pet = function (p, j) {
    const a = j.pet; if (!a || a.dead) return FAIL;
    if (j.stage === 0) { const r = moveTo(p, a.tx, a.ty, { adj: true }); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 1; j.t = 0; p.moving = false; } if (++j.t > 500) return FAIL; return; }
    p.moving = false; faceTo(p, a.x, a.y); p.needs.joy = Math.min(1, p.needs.joy + 0.0022); a.fear = 0; a.pettedT = 20;
    if (++j.t === 120) p.addThought('petted');
    if (j.t > 260) return DONE;
  };
  RUN.joy = function (p, j) {
    const b = j.b; if (!b || b.dead) return FAIL;
    if (j.stage === 0) {
      const spot = workSpot(p, b.x, b.y, b.w, b.h); if (!spot) return FAIL;
      const r = moveTo(p, spot[0], spot[1]); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 1; j.t = 0; p.moving = false; faceTo(p, b.x + b.w / 2, b.y + b.h / 2); } return;
    }
    p.moving = false; faceTo(p, b.x + b.w / 2, b.y + b.h / 2);
    const jd = b.def.joy; const kind = jd ? jd.kind : 'fire'; const tol = p.tol[kind] || 0;
    const rate = (jd ? jd.rate : 0.0024) * (1 - 0.75 * Math.min(1, tol));
    p.needs.joy = Math.min(1, p.needs.joy + rate); p.tol[kind] = Math.min(1, tol + 0.00012);
    if (b.def.power < 0 && !b.on) return DONE;
    if (b.def.fuel && !(b.fuel > 0)) return DONE;
    if (++j.t > 900 || p.needs.joy > 0.97) { p.addThought('played'); return DONE; }
  };
  RUN.rest = function (p, j) {
    const bed = j.bed; if (!bed || bed.dead) return FAIL;
    if (j.stage === 0) {
      const r = moveTo(p, bed.x, bed.y); if (r === 'fail') return FAIL;
      if (r === 'arrived') { j.stage = 1; p.sleeping = false; p.inBed = true; p.bed = p.bed || bed; p.bedDef = bed.def.bed; p.moving = false; if (bed.owner == null && !bed.def.bed.med) { bed.owner = p.id; p.bed = bed; } }
      return;
    }
    p.x = bed.x + 0.5; p.y = bed.y + 0.5; p.moving = false;
    p.needs.rest = Math.min(1, p.needs.rest + 0.0002);
    if (!bedWanted(p) || ++j.t > 20000) { p.inBed = false; p.bedDef = null; return DONE; }
  };
  RUN.sleep = function (p, j) {
    const g = G();
    if (j.stage === 0) {
      if (j.ground) { j.stage = 1; j.t = 0; j.q = 0.65; return; }
      const bed = j.bed; if (!bed || bed.dead) return FAIL;
      const r = moveTo(p, bed.x, bed.y); if (r === 'fail') return FAIL;
      if (r === 'arrived') { j.stage = 1; j.t = 0; j.q = bed.def.bed.rest; p.bedDef = bed.def.bed; if (bed.def.bed.double) p.bed = bed; if (bed.owner == null && !bed.def.bed.med) { bed.owner = p.id; p.bed = bed; } }
      return;
    }
    if (!p.sleeping) { p.sleeping = true; p.updateCap(); p.moving = false; }
    if (j.bed) { p.x = j.bed.x + (j.bed.def.bed.double ? (j.bed.owner === p.id ? .3 : .7) : .5); p.y = j.bed.y + .5; }
    p.needs.rest = Math.min(1, p.needs.rest + 0.0003 * j.q);
    j.t++;
    const hr = D.hour(g.tick);
    const wake = p.needs.rest >= 0.98 || (p.sched[hr] !== 'sleep' && p.needs.rest > 0.6 && j.t > 600) || p.needs.food < 0.04;
    if (wake || g.threat > 0 && j.t > 30) {
      p.sleeping = false; p.updateCap();
      const t = p.env ? p.env.temp : 15;
      if (j.ground) p.addThought(t < 0 ? 'slept_cold' : 'slept_ground');
      else if (j.bed.def.bed.med) p.addThought('slept_hosp'); else if (j.bed.key === 'sleeping_spot') p.addThought('slept_spot'); else p.addThought('slept_bed');
      p.bedDef = null;
      return DONE;
    }
  };
  RUN.stunned = function (p, j) { p.moving = false; if (++j.t > j.dur) return DONE; };

  RUN.eat = function (p, j) {
    const g = G(), map = g.map; const it = j.item;
    if (j.stage === 0) {
      if (!it || it.dead || it.forbid || it.n <= 0 || !D.items[it.def] || !edibleFood(it.def)) return FAIL;
      const x = it.i % map.w, y = (it.i / map.w) | 0;
      const r = moveToItem(p, it); if (r === 'fail') return FAIL;
      if (r === 'arrived') {
        const d = D.items[it.def]; let n = 1;
        n = (1 - p.needs.food > 0.9 && it.n > 1 && p.has('gourmand')) ? 2 : 1;
        const def = it.def; j.age = it.age || 0; const got = map.takeItem(it, n); giveCarry(p, def, got); j.def = def; j.n = got; j.stage = 1; resetMove(p);
        j.spot = j.toxicShelter ? null : eatSpot(p);
      }
      return;
    }
    if (j.stage === 1) {
      if (j.spot) { const r = moveTo(p, j.spot[0], j.spot[1]); if (r === 'arrived' || r === 'fail') { j.stage = 2; j.t = 0; p.moving = false; } }
      else { j.stage = 2; j.t = 0; }
      return;
    }
    p.moving = false; j.t++;
    if (j.t === 1) { const b = map.bld[p.ty * map.w + p.tx]; }
    const need = 50 + j.n * 9;
    if (j.t >= need) {
      const d = D.items[j.def]; p.carry = null;
      p.needs.food = Math.min(1, p.needs.food + d.nutr * j.n);
      if (d.cat === 'meal') p.addThought(j.def === 'meal_fine' ? 'ate_fine' : 'ate_simple', (j.def === 'meal_fine' && p.has('gourmand')) ? 1.8 : 1);
      else p.addThought('ate_raw', j.def === 'berries' ? 0.3 : 1);
      if (j.def === 'meat' && Math.random() < 0.05) p.addIllness('food_poison', 0.1);
      if (RW.Cooking) RW.Cooking.onEat(p, j.def, j.age || 0, j.n);
      const nearTable = map.buildings.some(b => b.def.table && Math.abs(b.x + b.w / 2 - p.x) < 2.6 && Math.abs(b.y + b.h / 2 - p.y) < 2.6);
      if (d.cat === 'meal') p.addThought(nearTable ? 'ate_table' : 'ate_nodesk');
      return DONE;
    }
  };
  RUN.feed = function (p, j) {
    const g = G(), map = g.map; const it = j.item, pt = j.who;
    if (!pt || pt.dead || (j.stage === 0 && (!it || it.dead || it.forbid))) { if (pt) pt.feedRes = null; return FAIL; }
    if (j.stage === 0) {
      const r = moveTo(p, it.i % map.w, (it.i / map.w) | 0); if (r === 'fail') { pt.feedRes = null; return FAIL; }
      if (r === 'arrived') { const def = it.def; const n = D.items[def].cat === 'meal' ? 1 : Math.min(it.n, 6); const got = map.takeItem(it, n); giveCarry(p, def, got); j.stage = 1; resetMove(p); }
      return;
    }
    if (j.stage === 1) {
      const r = moveTo(p, pt.tx, pt.ty, { adj: true }); if (r === 'fail') { pt.feedRes = null; return FAIL; }
      if (r === 'arrived') { j.stage = 2; j.t = 0; p.moving = false; faceTo(p, pt.x, pt.y); } return;
    }
    p.moving = false; if (++j.t > 60) {
      const d = D.items[p.carry.def]; pt.needs.food = Math.min(1, pt.needs.food + d.nutr * p.carry.n); p.carry = null; pt.feedRes = null;
      return DONE;
    }
  };
  RUN.equip = function (p, j) {
    const g = G(), map = g.map; const it = j.item; if (!it || it.dead) return FAIL;
    const r = moveTo(p, it.i % map.w, (it.i / map.w) | 0); if (r === 'fail') return FAIL;
    if (r === 'arrived') {
      const d = D.items[it.def]; const def = it.def; map.takeItem(it, 1);
      if (d.cat === 'weapon') { if (p.equip.weapon) map.addItem(p.equip.weapon, 1, p.tx, p.ty); p.equip.weapon = def; }
      else { if (p.equip.apparel) map.addItem(p.equip.apparel, 1, p.tx, p.ty); p.equip.apparel = def; }
      p.addLog('Екіпірувався: ' + d.name); return DONE;
    }
  };

  function haulRoom(p, def, dest, cargo) {
    const map = G().map, zone = map.zoneAt[dest], res = G().tileRes.get(dest);
    if (!zone || zone.type !== 'stock' || !zone.accepts(def) || map.cost[dest] <= 0 || (res != null && res !== p.id)) return 0;
    if (p._hailSheltered && !hailRoof(map, dest)) return 0;
    const arr = map.items.get(dest) || [], planned = cargo.filter(load => load.dest === dest);
    if (arr.some(it => it.def !== def || it.forbid) || planned.some(load => load.def !== def)) return 0;
    return Math.max(0, D.items[def].stack - arr.reduce((n, it) => n + it.n, 0) - planned.reduce((n, load) => n + load.n, 0));
  }
  function pickHaulLoad(p, it, dest) {
    const map = G().map, loads = p.carry && p.carry.loads || [];
    const total = loads.reduce((n, load) => n + load.n, 0);
    const n = Math.min(it.n, 150 - total, haulRoom(p, it.def, dest, loads));
    if (n <= 0) return false;
    const load = { def: it.def, n: map.takeItem(it, n), dest, age: it.age || 0, data: it.data || null };
    loads.push(load); p.carry = { def: loads[0].def, n: total + load.n, loads };
    reserveTile(p, dest); if (it.res === p.id) it.res = null;
    return true;
  }
  RUN.haul = function (p, j) {
    const g = G(), map = g.map, zones = map.zones.filter(z => z.type === 'stock' && z.cells.size);
    if (j.stage === 0 || j.stage === 2) {
      const it = j.stage === 0 ? j.item : j.extra;
      if (!it || it.dead || it.forbid || (it.res && it.res !== p.id)) { if (j.stage === 0) return FAIL; j.stage = 1; resetMove(p); return; }
      const r = moveToItem(p, it);
      if (r === 'fail') { it.bad = g.tick + 300; if (it.res === p.id) it.res = null; if (j.stage === 0) return FAIL; j.stage = 1; resetMove(p); return; }
      if (r === 'arrived') {
        const loads = p.carry && p.carry.loads || [];
        let dest = j.stage === 0 ? j.dest : j.extraDest;
        if (!haulRoom(p, it.def, dest, loads)) dest = findStockCell(p, it, zones, null, loads);
        if (dest != null) pickHaulLoad(p, it, dest);
        j.origin = j.origin || { x: p.tx, y: p.ty }; j.stage = 1; resetMove(p);
      }
      return;
    }
    if (!p.carry || !p.carry.loads || !p.carry.loads.length) return FAIL;
    const loads = p.carry.loads;
    if (j.stage === 1 && p.carry.n < 150) {
      let best = null, destination = null, distance = 9;
      for (let y = Math.max(0, p.ty - 8); y <= Math.min(map.h - 1, p.ty + 8); y++) for (let x = Math.max(0, p.tx - 8); x <= Math.min(map.w - 1, p.tx + 8); x++) {
        const i = y * map.w + x, arr = map.items.get(i); if (!arr) continue;
        const zone = map.zoneAt[i];
        if (zone && (zone.type === 'stock' || zone.type === 'dump')) continue;
        if (j.origin && manh(j.origin.x, j.origin.y, x, y) > 8) continue;
        const d = manh(p.tx, p.ty, x, y); if (d >= distance || !itemReachable(p, i)) continue;
        for (const it of arr) {
          if (it.dead || it.forbid || it.res || (it.bad || 0) > g.tick || !D.items[it.def] || ['corpse', 'waste'].includes(D.items[it.def].cat)) continue;
          const dest = findStockCell(p, it, zones, null, loads); if (dest == null) continue;
          best = it; destination = dest; distance = d; break;
        }
      }
      if (best) { reserve(p, best); reserveTile(p, destination); j.extra = best; j.extraDest = destination; j.stage = 2; resetMove(p); return; }
    }
    j.stage = 3;
    const load = loads[0];
    let room = haulRoom(p, load.def, load.dest, []);
    if (!room) {
      const dest = findStockCell(p, { def: load.def, n: load.n, i: -1 }, zones, null, loads.slice(1));
      if (dest == null) return FAIL;
      load.dest = dest; reserveTile(p, dest); resetMove(p); room = haulRoom(p, load.def, dest, []);
    }
    if (g.tileRes.get(load.dest) !== p.id) reserveTile(p, load.dest);
    const x = load.dest % map.w, y = Math.floor(load.dest / map.w);
    const r = moveTo(p, x, y); if (r === 'fail') return FAIL;
    if (r === 'arrived') {
      const n = Math.min(room, load.n);
      map.addItem(load.def, n, x, y, { age: load.age, data: load.data });
      load.n -= n; p.carry.n -= n; g.stats.hauled = (g.stats.hauled || 0) + n;
      if (RW.R) RW.R.fx.text(x + 0.5, y, '+' + n, '#cfe8ff');
      if (load.n <= 0) loads.shift();
      resetMove(p);
      if (!loads.length) { p.carry = null; return DONE; }
      p.carry.def = loads[0].def;
    }
  };
  RUN.bury = function (p, j) {
    const g = G(), map = g.map; const it = j.item, gr = j.grave;
    if (!it || it.dead || !gr || gr.dead) return FAIL;
    if (j.stage === 0) {
      const r = moveTo(p, it.i % map.w, (it.i / map.w) | 0); if (r === 'fail') return FAIL;
      if (r === 'arrived') { j.data = it.data; map.takeItem(it, 1); giveCarry(p, 'corpse', 1); j.stage = 1; resetMove(p); }
      return;
    }
    if (j.stage === 1) {
      const spot = workSpot(p, gr.x, gr.y, gr.w, gr.h); if (!spot) return FAIL;
      const r = moveTo(p, spot[0], spot[1]); if (r === 'fail') return FAIL;
      if (r === 'arrived') { j.stage = 2; j.t = 0; p.moving = false; p.carry = null; }
      return;
    }
    p.moving = false;
    if (++j.t > 90) { gr.occupant = j.data ? j.data.name : 'невідомий'; gr.buried = true; return DONE; }
  };
  RUN.refuel = function (p, j) {
    const g = G(), map = g.map; const b = j.b; if (!b || b.dead) return FAIL;
    if (j.stage === 0) {
      let it = j.item;
      if (!it) { it = pickItem(p, [b.def.fuel.item], item => (item.bad || 0) <= g.tick && itemReachable(p, item.i)); if (!it) return FAIL; reserve(p, it); j.item = it; }
      if (it.dead || it.forbid) return FAIL;
      const r = moveToItem(p, it); if (r === 'fail') { it.bad = g.tick + 900; return FAIL; }
      if (r === 'arrived') { const need = Math.ceil(b.def.fuel.cap - b.fuel); const def = it.def; const got = map.takeItem(it, Math.min(need, it.n)); giveCarry(p, def, got); j.stage = 1; resetMove(p); }
      return;
    }
    if (j.stage === 1) {
      const spot = workSpot(p, b.x, b.y, b.w, b.h); if (!spot) return FAIL;
      const r = moveTo(p, spot[0], spot[1]); if (r === 'fail') return FAIL;
      if (r === 'arrived') { j.stage = 2; j.t = 0; p.moving = false; } return;
    }
    p.moving = false; if (++j.t > 25) { b.fuel = Math.min(b.def.fuel.cap, b.fuel + p.carry.n); p.carry = null; return DONE; }
  };

  // --- Будівництво ---
  function impact(j) {
    j.stroke = ((j.stroke || 0) + 1) % 32;
    return j.stroke === 26;
  }
  RUN.build = function (p, j) {
    const g = G(), map = g.map; const bp = j.bp; if (!bp || bp.dead) return FAIL;
    const d = D.bld[bp.def];
    if (j.stage === 0) { // планування матеріалів
      let miss = null;
      for (const k in bp.need) { const m = bp.need[k] - (bp.have[k] || 0); if (m > 0) { miss = { def: k, n: m }; break; } }
      if (!miss) { j.stage = 3; resetMove(p); return; }
      const it = pickItem(p, [miss.def], null); if (!it) { bp.missing = miss.def; return FAIL; }
      reserve(p, it); j.item = it; j.miss = miss; j.stage = 1; resetMove(p); return;
    }
    if (j.stage === 1) {
      const it = j.item; if (!it || it.dead) { j.stage = 0; return; }
      const r = moveTo(p, it.i % map.w, (it.i / map.w) | 0); if (r === 'fail') return FAIL;
      if (r === 'arrived') { const def = it.def; let tot = j.miss.n; for (const o of map.blueprints) { if (o === bp || o.dead || (o.res && o.res !== p.id)) continue; const mm = (o.need[j.miss.def] || 0) - (o.have[j.miss.def] || 0); if (mm > 0 && Math.abs(o.x - bp.x) + Math.abs(o.y - bp.y) < 14) tot += mm; } const cap = Math.min(tot, 150, it.n); const got = map.takeItem(it, cap); giveCarry(p, def, got); j.stage = 2; resetMove(p); }
      return;
    }
    if (j.stage === 2) {
      if (!p.carry) { j.dst = null; j.stage = 0; return; }
      let tg = j.dst && !j.dst.dead && ((j.dst.need[p.carry.def] || 0) - (j.dst.have[p.carry.def] || 0) > 0) ? j.dst : null;
      if (!tg) { const dm = p.carry.def; const lack = o => (o.need[dm] || 0) - (o.have[dm] || 0) > 0; if (lack(bp)) tg = bp; else { let bd = 1e9; for (const o of map.blueprints) { if (o.dead || (o.res && o.res !== p.id) || !lack(o)) continue; const dd = Math.abs(o.x - p.tx) + Math.abs(o.y - p.ty); if (dd < bd) { bd = dd; tg = o; } } } j.dst = tg; resetMove(p); }
      if (!tg) { map.addItem(p.carry.def, p.carry.n, p.tx, p.ty); p.carry = null; j.stage = 0; return; }
      const spot = workSpot(p, tg.x, tg.y, tg.w, tg.h); if (!spot) { j.dst = null; if (tg === bp) return FAIL; return; }
      const r = moveTo(p, spot[0], spot[1]); if (r === 'fail') { j.dst = null; if (tg === bp) return FAIL; return; }
      if (r === 'arrived') { const dm = p.carry.def; const give = Math.min(p.carry.n, (tg.need[dm] || 0) - (tg.have[dm] || 0)); tg.have[dm] = (tg.have[dm] || 0) + give; p.carry.n -= give; if (p.carry.n <= 0) { p.carry = null; j.stage = 0; } j.dst = null; resetMove(p); }
      return;
    }
    // робота
    const spot = workSpot(p, bp.x, bp.y, bp.w, bp.h); if (!spot) return FAIL;
    if (j.stage === 3) { const r = moveTo(p, spot[0], spot[1]); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 4; p.moving = false; } return; }
    p.moving = false; faceTo(p, bp.x + bp.w / 2, bp.y + bp.h / 2);
    const rate = p.workSpeed('construction') * (RW.D.BUILD_MUL || 1);
    bp.work += rate; p.gainXp('construction', 0.09);
    if (impact(j)) {
      RW.R?.fx.spark(U.clamp(p.x,bp.x,bp.x+bp.w), U.clamp(p.y,bp.y,bp.y+bp.h));
      RW.A?.buildSound(d);
    }
    if (bp.work >= bp.total) {
      map.removeBlueprint(bp);
      const b = map.addBuilding(bp.def, bp.x, bp.y, bp.rot); if (b) b.own = 1;
      if (b.def.fuel) b.fuel = 0;
      if (b.def.battery) b.charge = 0;
      g.stats.built++; g.stats.bld = g.stats.bld || {}; g.stats.bld[bp.def] = (g.stats.bld[bp.def] || 0) + 1;
      if (RW.R) RW.R.fx.dust(bp.x + bp.w / 2, bp.y + bp.h / 2, 6);
      return DONE;
    }
  };
  RUN.decon = function (p, j) {
    const g = G(), map = g.map; const b = j.b; if (!b || b.dead || !b.decon) return FAIL;
    const spot = workSpot(p, b.x, b.y, b.w, b.h); if (!spot) return FAIL;
    if (j.stage === 0) { const r = moveTo(p, spot[0], spot[1]); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 1; p.moving = false; } return; }
    p.moving = false; faceTo(p, b.x + b.w / 2, b.y + b.h / 2);
    b.dprog = (b.dprog || 0) + p.workSpeed('construction') * (RW.D.BUILD_MUL || 1); p.gainXp('construction', 0.05);
    if (impact(j)) { RW.A?.buildSound(b.def); RW.R?.fx.dust(b.x + b.w / 2, b.y + b.h / 2, 2); }
    if (b.dprog >= Math.max(40, b.def.work * 0.5)) {
      const refund = b.def.refund || b.def.cost;
      for (const k in refund) { const n = Math.floor(refund[k] * 0.5); if (n > 0) map.addItem(k, n, b.x, b.y); }
      map.removeBuilding(b); return DONE;
    }
  };

  // --- Видобуток / рослини ---
  RUN.mine = function (p, j) {
    const g = G(), map = g.map; const i = j.i;
    if (!map.blk[i] || map.desig.get(i) !== 'mine') return DONE;
    const x = i % map.w, y = (i / map.w) | 0;
    if (j.stage === 0) { const r = moveTo(p, x, y, { adj: true }); if (r === 'fail') { map.desig.delete(i); return FAIL; } if (r === 'arrived') { j.stage = 1; p.moving = false; } return; }
    p.moving = false; faceTo(p, x + 0.5, y + 0.5);
    const blkId = map.blk[i]; const bd = D.blocks[blkId];
    const prog = (g.mineProg.get(i) || 0) + 2 * p.workSpeed('mining'); g.mineProg.set(i, prog); p.gainXp('mining', 0.1);
    if (impact(j)) {
      RW.R?.fx.dust(U.clamp(p.x,x+.05,x+.95), U.clamp(p.y,y+.05,y+.95), 3);
      RW.A?.sfx(blkId === 1 ? 'mine_stone' : 'mine_ore');
    }
    if (prog >= bd.hp) {
      g.mineProg.delete(i); const fogB = RW.Fog ? RW.Fog.before(map, i) : null; map.blk[i] = 0; map.desig.delete(i);
      if (bd.drop) map.addItem(bd.drop, Math.round(bd.n * (0.85 + Math.random() * 0.3)), x, y);
      if (Math.random() < 0.75 || !bd.drop) map.addItem('stone_chunk', 1, x, y);
      map.touch(i); if (RW.Fog) RW.Fog.after(map, i, fogB);
      // сусідні тайли — оновлення країв
      for (const nb of [i - 1, i + 1, i - map.w, i + map.w]) if (nb >= 0 && nb < map.n) map.markDirty(nb);
      RW.R && RW.R.fx.dust(x + 0.5, y + 0.5, 10);
      return DONE;
    }
  };
  RUN.chop = function (p, j) {
    const g = G(), map = g.map; const i = j.i; const pl = map.plant[i];
    if (!pl) { map.desig.delete(i); return DONE; }
    const x = i % map.w, y = (i / map.w) | 0; const pd = D.plants[pl.def];
    if (j.stage === 0) { const r = moveTo(p, x, y, { adj: true }); if (r === 'fail') { map.desig.delete(i); return FAIL; } if (r === 'arrived') { j.stage = 1; j.t = 0; p.moving = false; } return; }
    p.moving = false; faceTo(p, x + 0.5, y + 0.5);
    j.t += p.workSpeed('plants'); p.gainXp('plants', 0.07);
    if (impact(j)) { RW.A?.sfx('chop'); RW.R?.fx.dust(x + .5, y + .7, 2); }
    if (j.t >= (pd.work || 150)) {
      map.desig.delete(i); map.removePlant(i);
      if (pd.wood) map.addItem('wood', Math.round(pd.wood * (0.9 + Math.random() * 0.2)), x, y);
      RW.R && RW.R.fx.dust(x + 0.5, y + 0.5, 6); return DONE;
    }
  };
  RUN.harvest = function (p, j) {
    const g = G(), map = g.map; const i = j.i; const pl = map.plant[i];
    if (!pl || pl.growth < 1) { map.desig.delete(i); return DONE; }
    const x = i % map.w, y = (i / map.w) | 0; const pd = D.plants[pl.def];
    if (j.stage === 0) { const r = moveTo(p, x, y, { adj: true }); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 1; j.t = 0; p.moving = false; } return; }
    p.moving = false; faceTo(p, x + 0.5, y + 0.5);
    j.t += p.workSpeed('plants'); p.gainXp('plants', 0.08);
    if (j.t >= (pd.work || 100)) {
      const n = Math.max(1, Math.round(pd.n * (0.55 + 0.03 * p.skillLvl('plants')) * (pl.hp / (pd.hp || 1) > 0.5 ? 1 : 0.7) * (pl.fz ? 1.25 : 1) * (RW.Farming.hydro(map, i) ? 1.15 : 1)));
      if (pl.fz && Math.random() < 0.15) p.addThought('green_thumb'); if (RW.FX2) RW.FX2.burst('sparkle', x + 0.5, y + 0.4, 5, { c: '#ffe27a' });
      map.addItem(pd.item, n, x, y); map.desig.delete(i);
      if (pd.wild) pl.growth = 0; else map.removePlant(i);
      g.stats.harvested += n;
      const zone = map.zoneAt[i];
      if (zone && canSowAt(p, i, zone.crop)) {
        j.type = 'sow'; j.crop = zone.crop; j.stage = 0; j.t = 0;
        resetMove(p); return;
      }
      return DONE;
    }
  };
  RUN.sow = function (p, j) {
    const g = G(), map = g.map; const i = j.i;
    if (map.plant[i]) return DONE;
    if (!canSowAt(p, i, j.crop)) return FAIL;
    const x = i % map.w, y = (i / map.w) | 0;
    if (j.stage === 0) { const r = moveTo(p, x, y); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 1; j.t = 0; p.moving = false; } return; }
    p.moving = false; j.t += p.workSpeed('plants'); p.gainXp('plants', 0.06);
    if (j.t >= 80) { map.addPlant(j.crop, x, y, 0); return DONE; }
  };
  RUN.butcher = function (p, j) {
    const g = G(), map = g.map; const it = j.item; if (!it || it.dead || it.forbid) return FAIL;
    const x = it.i % map.w, y = (it.i / map.w) | 0;
    if (j.stage === 0) { const r = moveTo(p, x, y); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 1; j.t = 0; p.moving = false; } return; }
    p.moving = false; j.t += p.workSpeed('cooking'); p.gainXp('cooking', 0.08);
    if (j.t >= 170) {
      const sp = D.animals[it.data && it.data.species] || D.animals.deer;
      map.takeItem(it, 1);
      map.addItem('meat', Math.round(sp.meat * (0.7 + 0.015 * p.skillLvl('cooking'))), x, y);
      map.addItem('leather', Math.round(sp.leather * (0.7 + 0.015 * p.skillLvl('cooking'))), x, y);
      return DONE;
    }
  };

  // --- Верстаки ---
  RUN.bill = function (p, j) {
    const g = G(), map = g.map; const b = j.b, bill = j.bill; if (!b || b.dead || !bill) return FAIL;
    const r = D.recipes[bill.recipe];
    if (!r || !b.bills.includes(bill) || !billActive(b, bill, g)) return DONE;
    if (bill.paused || (b.def.power < 0 && !b.on) || (b.def.salt_site && !map.nearRock(b.x, b.y))) return FAIL;
    if (j.stage === 0) {
      if (!j.batchLeft) {
        let count = 10;
        if (bill.mode === 'count') count = Math.min(count, bill.left);
        if (bill.mode === 'until') count = Math.min(count, Math.ceil((bill.n - map.count(r.out)) / r.n));
        for (const spec of r.ing) count = Math.min(count, Math.floor(availableCount(b, spec, map, p) / spec.n), Math.max(1, Math.floor(150 / spec.n)));
        j.batchLeft = Math.max(1, count);
      }
      // Запас інгредієнтів на партію.
      let miss = null;
      for (const s of r.ing) { const have = bufCount(b, s); if (have < s.n * j.batchLeft) { miss = { s, n: s.n * j.batchLeft - have }; break; } }
      if (!miss) { j.stage = 3; resetMove(p); return; }
      let defs;
      if (miss.s.item) defs = [miss.s.item]; else defs = Object.keys(D.items).filter(k => matchesGroup(k, miss.s.group));
      const it = map.findItem(defs, p.tx, p.ty, item => (item.bad || 0) <= g.tick && itemReachable(p, item.i)); if (!it) { if (j.batchLeft > 1) { j.batchLeft = 1; return; } return FAIL; }
      reserve(p, it); j.item = it; j.need = Math.min(150, miss.n); j.stage = 1; resetMove(p); return;
    }
    if (j.stage === 1) {
      const it = j.item; if (!it || it.dead || it.forbid) { j.stage = 0; return; }
      const rr = moveToItem(p, it); if (rr === 'fail') { it.bad = g.tick + 900; return FAIL; }
      if (rr === 'arrived') { const def = it.def; const got = map.takeItem(it, Math.min(j.need, it.n)); giveCarry(p, def, got); j.stage = 2; resetMove(p); }
      return;
    }
    if (j.stage === 2) {
      const spot = workSpot(p, b.x, b.y, b.w, b.h); if (!spot) return FAIL;
      const rr = moveTo(p, spot[0], spot[1]); if (rr === 'fail') return FAIL;
      if (rr === 'arrived') { b.buf[p.carry.def] = (b.buf[p.carry.def] || 0) + p.carry.n; p.carry = null; j.stage = 0; resetMove(p); }
      return;
    }
    const spot = workSpot(p, b.x, b.y, b.w, b.h); if (!spot) return FAIL;
    if (j.stage === 3) { const rr = moveTo(p, spot[0], spot[1]); if (rr === 'fail') return FAIL; if (rr === 'arrived') { j.stage = 4; j.prog = 0; p.moving = false; } return; }
    p.moving = false; faceTo(p, b.x + b.w / 2, b.y + b.h / 2);
    b.working = true; p.workBench = b;
    j.prog += p.workSpeed(r.skill); p.gainXp(r.skill, 0.08);
    if (impact(j) && RW.A) { if (r.skill === 'crafting') RW.A.sfx('craft'); else if (b.def.salt_site) RW.A.sfx('mine_stone'); }
    if (j.prog >= r.work) {
      // споживання
      for (const s of r.ing) {
        let left = s.n;
        if (s.item) { b.buf[s.item] -= left; }
        else for (const k in b.buf) { if (left <= 0) break; if (!matchesGroup(k, s.group)) continue; const take = Math.min(left, b.buf[k]); b.buf[k] -= take; left -= take; }
      }
      for (const k in b.buf) if (b.buf[k] <= 0) delete b.buf[k];
      const spotOut = workSpot(p, b.x, b.y, b.w, b.h) || [p.tx, p.ty];
      const out = r.out; let n = r.n;
      map.addItem(out, n, spotOut[0], spotOut[1]);
      if (bill.mode === 'count') {
        bill.left--;
        if (bill.left <= 0) { const index = b.bills.indexOf(bill); if (index >= 0) b.bills.splice(index, 1); }
      }
      bill.done = (bill.done || 0) + 1; g.stats.crafted++;
      if (--j.batchLeft > 0 && billActive(b, bill, g)) { j.stage = 0; j.prog = 0; resetMove(p); return; }
      b.working = false; p.workBench = null;
      return DONE;
    }
  };

  RUN.research = function (p, j) {
    const g = G(), map = g.map; const b = j.b; const rs = g.research;
    if (!b || b.dead || b.decon || !b.def.research_bench || !rs.current) return DONE;
    if (b.def.power < 0 && !b.on) return FAIL;
    if (j.stage !== 0 && !map.adjTiles(b.x, b.y, b.w, b.h).some(t => t[0] === p.tx && t[1] === p.ty)) { j.stage = 0; resetMove(p); }
    const spot = workSpot(p, b.x, b.y, b.w, b.h); if (!spot) return FAIL;
    if (j.stage === 0) { const r = moveTo(p, spot[0], spot[1]); if (r === 'fail') return FAIL; if (r === 'arrived') { j.stage = 1; p.moving = false; } return; }
    p.moving = false; faceTo(p, b.x + b.w / 2, b.y + b.h / 2);
    const rate = 0.03 * (RW.Extras ? RW.Extras.researchMul() : 1) * p.workSpeed('research') * (b.def.power < 0 && !b.on ? 0 : 1);
    rs.progress[rs.current] = (rs.progress[rs.current] || 0) + rate; p.gainXp('research', 0.1);
    if (RW.R && (g.tick & 63) === 0) RW.R.fx.text(b.x + 1, b.y - 0.3, '✦', '#7bd');
    if (rs.progress[rs.current] >= D.research[rs.current].cost) { RW.Events.finishResearch(); return DONE; }
    if (++j.t > 3000) return DONE;
  };

  // --- Медицина ---
  RUN.rescue = function (p, j) {
    const g = G(), map = g.map; const pt = j.who, bed = j.bed;
    if (!pt || pt.dead || !bed || bed.dead) return FAIL;
    if (j.stage === 0) {
      const r = moveTo(p, pt.tx, pt.ty, { adj: true }); if (r === 'fail') return FAIL;
      if (r === 'arrived') { p.carrying = pt; pt.carriedBy = p; j.stage = 1; resetMove(p); p.moving = false; }
      return;
    }
    const r = moveTo(p, bed.x, bed.y); if (r === 'fail') return FAIL;
    if (pt.carriedBy === p) { pt.x = p.x; pt.y = p.y; }
    if (r === 'arrived') {
      pt.carriedBy = null; p.carrying = null; pt.x = bed.x + 0.5; pt.y = bed.y + 0.5; pt.inBed = true; pt.bedDef = bed.def.bed; pt.bedRef = bed;
      return DONE;
    }
  };
  RUN.tend = function (p, j) {
    const g = G(), map = g.map; const pt = j.who; if (!pt || pt.dead) return FAIL;
    const sev = patientNeeds(pt); if (sev == null && j.stage < 2) return DONE;
    if (j.stage === 0) {
      // шукаємо ліки
      if (sev > 0) { const m = pickItem(p, ['medicine', 'herbal'], null, 40); if (m) { reserve(p, m); j.item = m; j.stage = 1; resetMove(p); return; } }
      j.stage = 2; return;
    }
    if (j.stage === 1) {
      const m = j.item; if (!m || m.dead) { j.stage = 2; return; }
      const r = moveTo(p, m.i % map.w, (m.i / map.w) | 0); if (r === 'fail') { j.stage = 2; return; }
      if (r === 'arrived') { const def = m.def; map.takeItem(m, 1); giveCarry(p, def, 1); j.stage = 2; resetMove(p); }
      return;
    }
    if (j.stage === 2) {
      const r = moveTo(p, pt.tx, pt.ty, { adj: true }); if (r === 'fail') return FAIL;
      if (r === 'arrived') { j.stage = 3; j.t = 0; p.moving = false; faceTo(p, pt.x, pt.y); } return;
    }
    p.moving = false; faceTo(p, pt.x, pt.y);
    j.t += p.workSpeed('medicine'); p.gainXp('medicine', 0.12);
    if (j.t >= 140) {
      const pot = p.carry ? D.items[p.carry.def].potency : 0.35; p.carry = null;
      const q = U.clamp((0.25 + 0.065 * p.skillLvl('medicine')) * (0.4 + pot * 0.8) + (pt.bedDef && pt.bedDef.med ? 0.1 : 0), 0.05, 1);
      for (const i of pt.injuries) { if (i.type === 'missing' || i.tended > 0) continue; i.tended = q; i.bleed *= (1 - 0.88 * q); }
      for (const il of pt.ill) { const d = D.illnesses[il.id]; if (d.env) continue; il.tend = q; il.tendLeft = 7000; }
      if (pt.faction === 'prisoner' && pt.prisoner) pt.prisoner.care = U.clamp((pt.prisoner.care || 0) + 0.12 + q * 0.18, 0, 1);
      pt.updateCap(); pt.addLog('Отримав лікування від ' + U.shortName(p) + ' (якість ' + Math.round(q * 100) + '%)');
      if (RW.R) RW.R.fx.text(pt.x, pt.y - 0.9, '✚', '#7f7');
      return DONE;
    }
  };

  RUN.fire = function (p, j) {
    const g = G(), map = g.map; const f = j.fire; if (!f || !map.fires.has(f.i)) return DONE;
    const r = moveTo(p, f.x, f.y, { adj: true }); if (r === 'fail') return FAIL;
    if (r === 'arrived') {
      p.moving = false; faceTo(p, f.x + 0.5, f.y + 0.5);
      f.int -= 0.012 * p.cap.manip * (1 + p.skillLvl('construction') * 0.02);
      if (RW.R && (g.tick & 7) === 0) RW.R.fx.steam(f.x + 0.5, f.y + 0.5);
      if (f.int <= 0) { map.fires.delete(f.i); return DONE; }
    }
  };

  RUN.flee = function (p, j) {
    const g = G(), map = g.map;
    if (j.stage === 0) {
      let best = null, bs = -1;
      for (let k = 0; k < 14; k++) {
        const a = Math.random() * 6.283, r = 8 + Math.random() * 10; const x = Math.round(p.x + Math.cos(a) * r), y = Math.round(p.y + Math.sin(a) * r);
        if (!map.inb(x, y) || map.cost[y * map.w + x] === 0) continue;
        let md = 1e9; for (const t of g.threats) md = Math.min(md, Math.hypot(t.x - x, t.y - y));
        if (md > bs && map.reachable(p.tx, p.ty, x, y, false)) { bs = md; best = [x, y]; }
      }
      if (!best) return DONE; j.dest = best; j.stage = 1; return;
    }
    const r = moveTo(p, j.dest[0], j.dest[1]); if (r === 'fail' || r === 'arrived') return DONE;
    if (++j.t > 400 || g.threats.length === 0) return DONE;
  };

  function hailShelter(p) {
    const g = G(), map = g.map, storm = g.ext && g.ext.dis;
    if (!storm || storm.kind !== 'hail' || g.tick >= storm.until) {
      p._hailActive = false; p._hailSheltered = false; p._hailDest = null; p._hailRetry = 0;
      return false;
    }
    if (!p._hailActive) { endJob(p); p._hailActive = true; p._hailDest = null; p._hailRetry = 0; }
    const here = p.ty * map.w + p.tx;
    if (hailRoof(map, here)) { p._hailSheltered = true; p._hailDest = null; return false; }
    if (p._hailSheltered) { endJob(p); p._hailSheltered = false; p._hailDest = null; p._hailRetry = 0; }
    let dest = p._hailDest;
    if (dest != null && (!hailRoof(map, dest) || map.cost[dest] <= 0)) { dest = null; p._hailDest = null; resetMove(p); }
    if (dest == null && g.tick >= (p._hailRetry || 0)) {
      p._hailRetry = g.tick + 180;
      const region = map.regionOf(here), candidates = [];
      for (let i = 0; i < map.n; i++) {
        if (map.cost[i] <= 0 || !hailRoof(map, i) || !region || map.regionOf(i) !== region) continue;
        candidates.push({ i, score: manh(p.tx, p.ty, i % map.w, (i / map.w) | 0) + (map.room[i] >= 0 ? 0 : 30) });
      }
      candidates.sort((a, b) => a.score - b.score);
      for (const c of candidates.slice(0, 16)) {
        if (map.path(p.x, p.y, c.i % map.w, (c.i / map.w) | 0, { maxIter: 5000 })) { dest = c.i; break; }
      }
      p._hailDest = dest == null ? null : dest;
    }
    if (dest != null) { if (moveTo(p, dest % map.w, (dest / map.w) | 0) === 'fail') { p._hailDest = null; resetMove(p); } }
    else p.moving = false;
    return true;
  }

  // Під час токсичного дощу колоністи залишаються під дахом і можуть їсти запаси всередині.
  function toxicShelter(p) {
    const g = G(), map = g.map, active = !!(g.ext && g.ext.dis && g.ext.dis.kind === 'toxic' && g.tick < g.ext.dis.until);
    if (!active) { p._toxicSheltering = false; p._toxicDest = null; p._toxicRetry = 0; return false; }
    if (!p._toxicSheltering) { endJob(p); p._toxicSheltering = true; p._toxicDest = null; p._toxicRetry = 0; }
    const here = p.ty * map.w + p.tx;
    if (map.isRoofed(here)) {
      p._toxicDest = null;
      if (p.job && p.job.toxicShelter) { AI.runJob(p); return true; }
      if (p.job) endJob(p);
      p.moving = false;
      p.needs.rest = Math.min(1, p.needs.rest + 0.0003);
      if (p.needs.food < 0.5 && (!p._toxicFoodRetry || g.tick >= p._toxicFoodRetry)) {
        p._toxicFoodRetry = g.tick + 120;
        let best = null, bd = Infinity;
        for (const [i, items] of map.items) {
          if (!map.isRoofed(i) || !reachTile(p, i)) continue;
          const dist = manh(p.tx, p.ty, i % map.w, (i / map.w) | 0); if (dist >= bd) continue;
          const it = items.find(o => { const d = D.items[o.def]; return !o.dead && !o.forbid && !o.res && d && d.nutr > 0 && isPreparedFood(o.def); });
          if (!it) continue;
          const path = map.path(p.x, p.y, i % map.w, (i / map.w) | 0, { maxIter: 3000 });
          if (path && path.every(cell => map.isRoofed(cell))) { best = it; bd = dist; }
        }
        if (best) { reserve(p, best); setJob(p, { type: 'eat', item: best, toxicShelter: true }); }
      }
      return true;
    }
    let dest = p._toxicDest;
    if (dest != null && (!map.isRoofed(dest) || map.cost[dest] <= 0)) { dest = null; p._toxicDest = null; resetMove(p); }
    if (dest == null && g.tick >= (p._toxicRetry || 0)) {
      p._toxicRetry = g.tick + 180;
      const region = map.regionOf(here), candidates = [];
      for (let i = 0; i < map.n; i++) {
        if (map.cost[i] <= 0 || !map.isRoofed(i) || map.regionOf(i) !== region) continue;
        const score = manh(p.tx, p.ty, i % map.w, (i / map.w) | 0) + (map.room[i] >= 0 ? 0 : 30);
        candidates.push({ i, score });
      }
      candidates.sort((a, b) => a.score - b.score);
      for (const c of candidates.slice(0, 16)) { if (map.path(p.x, p.y, c.i % map.w, (c.i / map.w) | 0, { maxIter: 5000 })) { dest = c.i; break; } }
      p._toxicDest = dest == null ? null : dest;
    }
    if (dest != null) { const r = moveTo(p, dest % map.w, (dest / map.w) | 0); if (r === 'fail') { p._toxicDest = null; resetMove(p); } }
    else p.moving = false;
    return true;
  }

  // ------------------------------------------------------------
  //  Головна функція мислення колоніста
  // ------------------------------------------------------------
  AI.runJob = function (p) {
    const j = p.job; if (!j) return;
    const fn = RUN[j.type]; if (!fn) { endJob(p); return; }
    const r = fn(p, j);
    if (r === DONE) { endJob(p); }
    else if (r === FAIL) {
      // Забороняємо повторення негайно
      p.failT = G().tick; if (j.wt && j.wt !== 'haul') (p.wcool || (p.wcool = {}))[j.wt] = G().tick + 120; endJob(p);
    }
  };

  AI.jobLabel = function (p) {
    if (p.dead) return 'Мертвий';
    if (p.mental) return ({ wander: 'Блукає в розпачі', binge: 'Обжирається', hide: 'Ховається', insult: 'Ображає всіх', fight: 'Б\'ється', berserk: 'Берсерк!', fire: 'Підпалює', duel: p.mental.friendly ? 'Дружня бійка' : 'Дуель' })[p.mental.type] || 'Зрив';
    if (p.downed) return p.inBed ? 'Лежить у ліжку' : 'Без свідомості';
    if (p.drafted) return 'Призваний до бою';
    if (p._hailActive && !p._hailSheltered) return p._hailDest == null ? 'Шукає укриття від граду' : 'Ховається від граду';
    if (p._toxicSheltering) return G().map.isRoofed(p.ty * G().map.w + p.tx) ? 'Ховається від токсичного дощу' : (p._toxicDest == null ? 'Шукає укриття від токсичного дощу' : 'Іде в укриття');
    if (p.combatTarget) return 'Б\'ється';
    const j = p.job; if (!j) return AI.haulStatus(p) || 'Нічого не робить';
    if (j.type === 'haul' && p.carry && p.carry.loads) return 'Переносить ' + p.carry.n + '/150 шт. · видів: ' + new Set(p.carry.loads.map(load => load.def)).size;
    const L = {
      wander: 'Прогулюється', stargaze: 'Дивиться на зірки', chat: 'Спілкується', pet: 'Гладить тварину', joy: 'Розважається', rest: 'Лікується в ліжку', sleep: 'Спить',
      eat: 'Їсть', feed: 'Годує пацієнта', equip: 'Екіпірується', haul: 'Переносить ' + (p.carry ? D.items[p.carry.def].name : ''), bury: 'Ховає тіло', refuel: 'Заправляє',
      build: j.bp ? 'Будує: ' + D.bld[j.bp.def].name : 'Будує', decon: 'Розбирає', mine: 'Видобуває', chop: 'Рубає дерево', harvest: 'Збирає врожай', sow: 'Сіє', butcher: 'Розбирає тушу',
      bill: j.b && j.b.def.salt_site ? 'Добуває сіль' : j.bill ? 'Виготовляє: ' + D.recipes[j.bill.recipe].name : 'Працює', research: 'Досліджує', rescue: 'Рятує', tend: 'Лікує', fire: 'Гасить пожежу', flee: 'Тікає', hunt: 'Полює', stunned: 'Оговтується'
    };
    return L[j.type] || j.type;
  };

  AI.think = function (p) {
    const g = G(); const map = g.map;
    p.moving = false;
    if (p.inBed && !p.downed && !(p.job && p.job.type === 'rest')) { p.inBed = false; p.bedDef = null; }
    if (p.carriedBy) { p.x = p.carriedBy.x; p.y = p.carriedBy.y; return; }
    if (p.faction === 'colony' && !p.job && p.carry) {
      if (p.carry.loads && p.carry.loads.length) setJob(p, { type: 'haul', stage: 3, wt: 'haul' });
      else AI.release(p);
    }
    if (p.downed) { return; }
    if (p.stun > 0) { p.stun--; return; }
    // таймер оновлення
    p.moodTimer++;
    if (p.moodTimer >= 30) { p.moodTimer = 0; AI.slowUpdate(p); }
    if (p.faction === 'enemy') return RW.Combat.raiderThink(p);
    if (p.faction !== 'colony') return RW.Combat.visitorThink(p);
    // психічний зрив
    if (p.mental) return RW.Combat.mentalThink(p);
    if (hailShelter(p)) return;
    if (p.drafted) return RW.Combat.draftThink(p);
    if (toxicShelter(p)) return;
    // Голод перериває поточну роботу, щойно доступна їжа.
    if (p.needs.food < 0.3 && p.job?.type !== 'eat' && p.job?.type !== 'feed') {
      const food = findFood(p);
      if (food) { endJob(p); reserve(p, food); setJob(p, { type: 'eat', item: food }); }
    }
    // загроза
    if (p.combatTarget && !p.combatTarget.dead) {
      if (p.noViolence) { if (!p.job || p.job.type !== 'flee') { setJob(p, { type: 'flee' }); } }
      else return RW.Combat.autoFight(p);
    } else p.combatTarget = null;
    // Порожній генератор терміново поповнюємо, не перериваючи допомогу та основні потреби.
    if (!g.threat && !p.combatTarget && !p.dead && !p.carry && !p.carrying && !p.sleeping && !p.inBed && p.needs.food>0.3 && p.needs.rest>0.2 && (g.tick+p.id)%30===0 && p.job && !['eat','feed','feedp','capture','tend','rescue','sleep','rest','dump','refuel','veterinary'].includes(p.job.type) && !['doctor','firefight','warden'].includes(p.job.wt)) {
      const urgent=emptyGeneratorJob(p);
      if(urgent) { endJob(p); reserve(p,urgent.b); reserve(p,urgent.item); setJob(p,urgent); }
    }
    // Перенесення з пріоритетом 1 перериває дозвілля або менш пріоритетну роботу.
    if (p.job && p.work.haul === 1 && p.canDo('haul') && !p.carry && !p.carrying && !p.sleeping && !p.inBed && (g.tick + p.id) % 90 === 0 && !(p.wcool && p.wcool.haul > g.tick)) {
      const j = p.job, leisure = ['wander', 'stargaze', 'chat', 'pet', 'joy'].includes(j.type);
      const lower = j.wt && !['chop', 'mine', 'decon', 'bill'].includes(j.type) && !['haul', 'doctor', 'firefight'].includes(j.wt) && !(j.type === 'bill' && j.b && j.b.key === 'salvage_bench') && (p.work[j.wt] || 0) > 1;
      const hr = D.hour(g.tick);
      if ((leisure || lower) && p.sched[hr] !== 'sleep' && p.sched[hr] !== 'joy' && map.zones.some(z => z.type === 'stock' && z.cells.size)) {
        let pending = false;
        const zones = map.zones.filter(z => z.type === 'stock' && z.cells.size);
        for (const [i, items] of map.items) { const z = map.zoneAt[i]; if (z && (z.type === 'stock' || z.type === 'dump')) continue; if (!itemReachable(p, i)) continue; if (items.some(it => !it.forbid && !it.res && !it.dead && (it.bad || 0) <= g.tick && D.items[it.def] && !['corpse','waste'].includes(D.items[it.def].cat) && findStockCell(p, it, zones) != null)) { pending = true; break; } }
        if (pending) { endJob(p); const haul = GIVERS.haul(p); if (haul) { haul.wt = 'haul'; p.lastHaul = g.tick; setJob(p, haul); } }
      }
    }
    // виконання завдання
    if (p.job) {
      if (p.job.type === 'rest' && p.needs.food < 0.12 && (g.tick + p.id) % 60 === 0) { const f = findFood(p, true); if (f) { endJob(p); reserve(p, f); setJob(p, { type: 'eat', item: f }); } }
      if (p.job.type === 'sleep' || p.job.type === 'rest' || p.job.type === 'stunned') { /* не переривати */ }
      else if ((g.tick + p.id) % 60 === 0) {
        // термінові потреби
        if (p.needs.food < 0.3 && p.job.type !== 'eat' && p.job.type !== 'feed') { const f = findFood(p, true); if (f) { endJob(p); reserve(p, f); setJob(p, { type: 'eat', item: f }); } }
        else if (p.needs.rest < 0.06 && p.job.type !== 'sleep') { endJob(p); const sj = sleepJob(p); setJob(p, sj); }
        else if (p.job.type === 'wander' || p.job.type === 'stargaze' || p.job.type === 'chat') {
          const hr = D.hour(g.tick);
          if (p.needs.food < 0.3 || (p.sched[hr] === 'sleep' && p.needs.rest < 0.85) || bedWanted(p)) { endJob(p); }
        }
      }
      if (p.job) AI.runJob(p);
      return;
    }
    // нове завдання
    p.idleT++;
    if (p.idleT < (p.failT && g.tick - p.failT < 40 ? 40 : 6)) return;
    const j = chooseJob(p);
    if (j) { setJob(p, j); }
    else p.idleT = 0;
  };

  // Повільне оновлення (раз на 30 тіків)
  AI.slowUpdate = function (p) {
    const g = G(), map = g.map; const i = p.ty * map.w + p.tx;
    // думки
    for (let k = p.thoughts.length - 1; k >= 0; k--) { p.thoughts[k].left -= 30; if (p.thoughts[k].left <= 0) p.thoughts.splice(k, 1); }
    // середовище
    let t = map.tempAt(i, g.outTemp) + map.warmAt(p.x, p.y);
    p.tickEnvironment(t); if (p.dead) return;
    const env = p.env;
    if (!env.beauty && env.beauty !== 0) env.beauty = 0;
    // краса навколо
    let bsum = 0, bc = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = p.tx + dx, y = p.ty + dy; if (!map.inb(x, y)) continue; const ii = y * map.w + x; bsum += map.cellBeauty(ii) + (map.terrain[ii] === 1 ? 0.4 : 0); bc++; }
    // трупи поблизу
    let corpse = false;
    for (let dy = -4; dy <= 4 && !corpse; dy++) for (let dx = -4; dx <= 4; dx++) { const x = p.tx + dx, y = p.ty + dy; if (!map.inb(x, y)) continue; const arr = map.items.get(y * map.w + x); if (arr && arr.some(it => it.def === 'corpse')) { corpse = true; break; } }
    if (corpse && !p.has('psychopath')) p.addThought('saw_corpse');
    env.beauty = bsum / bc * 1.0 + (map.room[i] >= 0 ? (map.rooms[map.room[i]].beautyAvg || 0) * 0.5 : 0);
    env.wet = g.weather.type === 'rain' && !map.isRoofed(i);
    if (g.fires && map.fires.size && !p.job) { /* нічого */ }
    p.computeMood();
    // зриви
    if (!p.mental && p.faction === 'colony' && g.tick % D.HOUR < 30) RW.Combat.checkBreak(p);
    p.tickHealthSlow && p.tickHealthSlow();
  };

  RUN.hunt = function (p, j) { const r = RW.Combat.huntJob(p, j); return r === 'done' ? DONE : (r === 'fail' ? FAIL : undefined); };
  AI.RUN = RUN;
  AI.pickItem = pickItem; AI.findWork = findWork; AI.findBed = findBed; AI.setJob = setJob; AI.endJob = endJob; AI.moveTo = moveTo; AI.workSpot = workSpot; AI.reserve = reserve; AI.findFood = findFood; AI.bedWanted = bedWanted; AI.resetMove = resetMove; AI.patientNeeds = patientNeeds;
})();
