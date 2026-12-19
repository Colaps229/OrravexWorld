'use strict';
// Поселення: навчання, догляд, особисті кімнати та торгові походи.
(function () {
  const D = RW.D, AI = RW.AI, UI = RW.UI, U = RW.U, W = RW.World, DAY = D.DAY;
  const G = () => RW.G;
  const state = g => {
    g.ext = g.ext || {};
    return g.ext.settlement || (g.ext.settlement = { pupils: {}, promises: {}, trust: {}, trips: [] });
  };
  const living = p => p.faction === 'colony' && !p.dead && !p.downed;
  const ready = p => living(p) && !p.isChild && !p.drafted && !p.mental && !p.hire;
  const packAnimal = a => a.faction === 'colony' && !a.dead && !a.res && !a.young && ['cow', 'deer', 'boar'].includes(a.species) && a.hp > a.maxhp * 0.8 && !(a.feverUntil > G().tick);
  const stock = def => {
    const map = G().map;
    return Array.from(map.byDef.get(def) || []).filter(it => !it.dead && !it.forbid && !it.res && map.zoneAt[it.i] && map.zoneAt[it.i].type === 'stock');
  };
  const count = def => stock(def).reduce((n, it) => n + it.n, 0);
  function take(def, n) {
    if (count(def) < n) return false;
    for (const it of stock(def)) { const amount = Math.min(n, it.n); G().map.takeItem(it, amount); n -= amount; if (!n) break; }
    return true;
  }
  const effect = (p, kind, color) => { if (RW.FX2) RW.FX2.emit(kind, p.x, p.y - 0.4, { c: color }); };
  const name = p => UI.esc(p.name || p.def && p.def.name || U.shortName(p));
  function building(id, title, desc, cost, color) {
    D.bld[id] = { id, name: title, desc, cat: 'production', w: 2, h: 1, cost, work: 320, hp: 110, pass: 2, color, beauty: 1, flam: 0.4 };
  }
  building('school_desk', 'Навчальна парта', 'Діти щодня навчаються під час вільного часу. Досвідчений дорослий поруч прискорює навчання.', { wood: 50, cloth: 10 }, '#8b694b');
  building('veterinary_table', 'Ветеринарний стіл', 'Лікар лікує домашню тварину за 1 трав’яні ліки. Для операції на травмованій лапі потрібен протез, виготовлений на верстаку.', { wood: 45, steel: 30, cloth: 15 }, '#6d9c92');
  for (const [id, title, color] of [['room_planter', 'Кімнатний вазон', '#71955d'], ['room_painting', 'Пейзаж у рамі', '#648da3'], ['room_carpet', 'Тканий килим', '#ac6d66']]) {
    D.bld[id] = { id, name: title, desc: 'Прикраса особистої кімнати. Власник отримує додатковий настрій від улюбленої прикраси.', cat: 'furniture', w: 1, h: 1, cost: { wood: 12, cloth: 8 }, work: 140, hp: 45, pass: 1, beauty: 2, color, flam: 0.6 };
  }
  D.thoughts.private_room = { l: 'Затишна особиста кімната', v: 3, dur: DAY * 1.2, stack: 1 };
  D.thoughts.favorite_room = { l: 'Улюблена прикраса в кімнаті', v: 2, dur: DAY * 1.2, stack: 1 };
  D.thoughts.learned_today = { l: 'Дізнався(лась) щось нове', v: 3, dur: DAY, stack: 1 };
  D.thoughts.friendly_visit = { l: 'Гостювання у друзів', v: 4, dur: DAY * 2, stack: 1 };
  D.illnesses.animal_fever = { l: 'Зоонозна гарячка', sev: 0.000025, imm: 0.00007, lethal: false, cons: 0.15, move: 0.12, pain: 0.08 };
  D.items.energy_cell = { id: 'energy_cell', name: 'Енергоблок зброї', cat: 'resource', stack: 20, value: 50, color: '#8fcdb9' };
  D.recipes.energy_cell = { name: 'Енергоблок зброї', bench: ['machining'], skill: 'crafting', work: 1200, ing: [{ item: 'steel', n: 15 }, { item: 'components', n: 3 }], out: 'energy_cell', n: 1, research: 'rifles' };
  D.items.animal_prosthesis = { id: 'animal_prosthesis', name: 'Протез лапи тварини', cat: 'medicine', stack: 10, value: 65, color: '#bbc7bf' };
  D.recipes.animal_prosthesis = { name: 'Протез лапи тварини', bench: ['workbench'], skill: 'crafting', work: 1000, ing: [{ item: 'steel', n: 20 }, { item: 'components', n: 1 }], out: 'animal_prosthesis', n: 1, research: 'medicine' };

  // Окремі предмети зберігають модифікацію під час передачі та завантаження.
  for (const base of ['revolver', 'rifle', 'shotgun', 'sniper']) {
    const source = D.items[base]; if (!source || !source.w) continue;
    for (const [mod, title, acc, damage, cooldown] of [['scope', 'з прицілом', 0.05, 1, 1.08], ['reinforced', 'посилена', -0.02, 1.1, 1.1], ['silenced', 'з глушником', 0, 0.92, 1], ['piercing', 'бронебійна', -0.03, 0.95, 1.1], ['powered', 'з енергоблоком', -0.02, 1.15, 1.2]]) {
      const id = base + '_' + mod;
      D.items[id] = Object.assign({}, source, { id, name: source.name + ' ' + title, value: Math.round(source.value * 1.25), w: Object.assign({}, source.w, { acc: Math.min(0.96, source.w.acc + acc), dmg: source.w.dmg * damage, cd: Math.round(source.w.cd * cooldown) }) });
      if (mod === 'silenced') D.items[id].w.sound = 'suppressed';
      if (mod === 'piercing') D.items[id].w.pen = Math.min(0.35, (source.w.pen || 0) + 0.12);
      D.recipes[id] = { name: 'Модифікувати: ' + D.items[id].name, bench: ['machining'], skill: 'crafting', work: 1000, ing: [{ item: base, n: 1 }, { item: 'steel', n: 15 }, { item: 'components', n: 2 }], out: id, n: 1, research: base === 'rifle' || base === 'sniper' ? 'rifles' : 'gunsmithing' };
      if (mod === 'powered') { D.recipes[id].ing.push({ item: 'energy_cell', n: 1 }); D.recipes[id].research = 'rifles'; }
      D.recipes['salvage_' + id] = { name: 'Розібрати: ' + D.items[id].name, bench: ['salvage_bench'], skill: 'crafting', work: 220, ing: [{ item: id, n: 1 }], out: 'steel', n: 12, salvage: true };
    }
  }

  const serializeAnimal = RW.Animal.prototype.serialize;
  RW.Animal.prototype.serialize = function () { const o = serializeAnimal.call(this); o.feverUntil = this.feverUntil || 0; o.mutationUntil = this.mutationUntil || 0; o.limbDamage = this.limbDamage || 0; o.prosthetic = !!this.prosthetic; return o; };
  const animalDamage = RW.Animal.prototype.takeDamage;
  RW.Animal.prototype.takeDamage = function (damage, type, source) {
    const result = animalDamage.apply(this, arguments);
    if (!this.dead && this.faction === 'colony' && this.hp < this.maxhp * 0.35 && damage >= this.maxhp * 0.1 && Math.random() < 0.08) this.limbDamage = 1;
    return result;
  };
  const takeDamage = RW.Pawn.prototype.takeDamage;
  RW.Pawn.prototype.takeDamage = function (damage, type, source, part) {
    if (source && source.mutationUntil > G().tick && type === 'bite') damage *= 1.1;
    const result = takeDamage.call(this, damage, type, source, part);
    if (!this.dead && source && source.feverUntil > G().tick && type === 'bite' && Math.random() < 0.15) this.addIllness('animal_fever', 0.05);
    return result;
  };
  const animalSpeed = RW.Animal.prototype.moveSpeed;
  RW.Animal.prototype.moveSpeed = function () { return animalSpeed.call(this) * (this.feverUntil > G().tick ? 0.9 : 1) * (this.limbDamage ? 0.75 : this.prosthetic ? 0.95 : 1); };
  const animalThink = RW.Combat.animalThink;
  RW.Combat.animalThink = function (a) {
    if (a.vetHold > G().tick && !a.hostile && !a.manhunt) { a.moving = false; return; }
    animalThink(a);
  };
  const animalExtra = RW.Husbandry.animalExtra;
  RW.Husbandry.animalExtra = function (a) {
    return animalExtra(a) + (a.feverUntil > G().tick ? '<p class="sub neg">Зоонозна гарячка. Укус може заразити людину. Домашню тварину лікують на ветеринарному столі.</p>' : '') + (a.limbDamage ? '<p class="sub neg">Травма лапи. Для операції потрібні ветеринарний стіл, лікар і протез лапи зі складу.</p>' : a.prosthetic ? '<p class="sub">Встановлено протез лапи. Рухливість — 95%.</p>' : '');
  };
  const doctor = AI.GIVERS.doctor;
  AI.GIVERS.doctor = function (p) {
    const urgent = doctor(p); if (urgent) return urgent;
    const map = G().map;
    const herbal = stock('herbal')[0], prosthesis = stock('animal_prosthesis')[0]; if (!herbal && !prosthesis) return null;
    for (const b of map.buildings) {
      if (b.key !== 'veterinary_table' || b.dead || b.decon || b.res) continue;
      const spot = AI.workSpot(p, b.x, b.y, b.w, b.h); if (!spot) continue;
      const a = G().animals.find(a => !a.dead && a.faction === 'colony' && !a.res && !a.hostile && !a.manhunt && ((herbal && (a.hp < a.maxhp * 0.85 || a.feverUntil > G().tick)) || (a.limbDamage && prosthesis)) && map.reachable(a.tx, a.ty, spot[0], spot[1], false));
      if (!a) continue;
      const medicine = a.limbDamage && prosthesis ? prosthesis : herbal;
      AI.reserve(p, a); AI.reserve(p, b); AI.reserve(p, medicine);
      return { type: 'veterinary', animal: a, b, item: medicine, surgery: medicine.def === 'animal_prosthesis', spot, stage: 0, t: 0 };
    }
    return null;
  };
  AI.RUN.veterinary = function (p, j) {
    const a = j.animal, map = G().map;
    if (!a || a.dead || a.faction !== 'colony' || !j.b || j.b.dead || j.b.decon || a.hostile || a.manhunt) return 'fail';
    a.vetHold = G().tick + 2;
    if (j.stage === 0) {
      if (!j.item || j.item.dead || j.item.forbid) return 'fail';
      const r = AI.moveTo(p, j.item.i % map.w, Math.floor(j.item.i / map.w)); if (r === 'fail') return 'fail';
      if (r === 'arrived') { const def = j.item.def; map.takeItem(j.item, 1); p.carry = { def, n: 1 }; j.stage = 1; AI.resetMove(p); }
      return;
    }
    if (j.stage === 1) {
      const ar = AI.moveTo(a, j.spot[0], j.spot[1]);
      const pr = AI.moveTo(p, j.spot[0], j.spot[1]);
      if (ar === 'fail' || pr === 'fail') return 'fail';
      if (ar === 'arrived' && pr === 'arrived') { j.stage = 2; AI.resetMove(p); AI.resetMove(a); }
      return;
    }
    p.moving = false; AI.faceTo(p, j.b.x + 1, j.b.y + 0.5);
    if (++j.t % 35 === 0) effect(p, 'sparkle', '#8ce1be');
    if (j.t >= (j.surgery ? 900 : 360) / Math.max(0.5, p.workSpeed('medicine'))) {
      p.carry = null; a.hp = Math.min(a.maxhp, a.hp + a.maxhp * 0.4); a.bleed = 0; a.vetHold = 0;
      if (j.surgery) { a.limbDamage = 0; a.prosthetic = true; }
      else { a.feverUntil = 0; a.mutationUntil = 0; }
      p.gainXp('medicine', 35); effect(a, 'heart', '#a9e8c2'); return 'done';
    }
  };

  AI.RUN.lesson = function (p, j) {
    if (!p.isChild || !j.b || j.b.dead || j.b.decon) return 'done';
    const r = AI.moveTo(p, j.spot[0], j.spot[1]); if (r === 'fail') return 'fail'; if (r !== 'arrived') return;
    p.moving = false; AI.faceTo(p, j.b.x + 1, j.b.y + 0.5);
    if (++j.t % 45 === 0) effect(p, 'sparkle', '#f5d79b');
    if (j.t >= 600) {
      const teachers = G().pawns.filter(q => ready(q) && Math.hypot(q.x - p.x, q.y - p.y) < 6);
      const bonus = teachers.some(q => q.skillLvl(j.skill) >= 8) ? 1.4 : 1;
      p.gainXp(j.skill, 180 * bonus); p.needs.joy = Math.min(1, p.needs.joy + 0.15); p.addThought('learned_today');
      state(G()).pupils[p.id] = G().tick; return 'done';
    }
  };
  const think = AI.think;
  AI.think = function (p) {
    think(p);
    if (!p.isChild || !living(p) || p.mental || p.needs.food < 0.4 || p.needs.rest < 0.4 || p._hailActive || p._toxicSheltering || G().threat > 0 || p.sched[D.hour(G().tick)] === 'sleep') return;
    if (!p.job || !['wander', 'joy', 'chat'].includes(p.job.type)) return;
    if (G().tick - (state(G()).pupils[p.id] == null ? -DAY : state(G()).pupils[p.id]) < DAY) return;
    for (const b of G().map.buildings) {
      if (b.key !== 'school_desk' || b.dead || b.decon || b.res) continue;
      const spot = AI.workSpot(p, b.x, b.y, b.w, b.h); if (!spot) continue;
      AI.endJob(p); AI.reserve(p, b);
      AI.setJob(p, { type: 'lesson', b, spot, t: 0, skill: ['plants', 'crafting', 'research', 'medicine', 'social'][(p.id + Math.floor(G().tick / DAY)) % 5] }); break;
    }
  };
  const jobLabel = AI.jobLabel;
  AI.jobLabel = p => p.job && p.job.type === 'lesson' ? 'Навчається за партою' : p.job && p.job.type === 'veterinary' ? 'Лікує тварину' : jobLabel(p);

  function daily(g) {
    const s = state(g), map = g.map;
    const decorations = ['room_planter', 'room_painting', 'room_carpet'];
    for (const p of g.pawns.filter(living)) {
      if (!p.bed || p.bed.dead || p.bed.owner !== p.id) continue;
      const room = map.room[p.bed.y * map.w + p.bed.x]; if (room < 0) continue;
      const beds = map.buildings.filter(b => b.def.bed && !b.dead && map.room[b.y * map.w + b.x] === room);
      if (beds.length !== 1) continue;
      if (map.rooms[room] && map.rooms[room].beautyAvg > 0.5) p.addThought('private_room');
      if (map.buildings.some(b => !b.dead && b.key === decorations[p.id % 3] && map.room[b.y * map.w + b.x] === room)) p.addThought('favorite_room');
    }
    if (g.tick > DAY * 10 && Math.random() < 0.06 && !g.animals.some(a => a.feverUntil > g.tick)) {
      const candidates = g.animals.filter(a => !a.dead && a.faction !== 'colony' && !a.hostile);
      if (candidates.length) {
        const a = U.pick(candidates); a.feverUntil = g.tick + DAY * 3;
        if (Math.random() < 0.2) { a.mutationUntil = a.feverUntil; a.manhunt = Math.max(a.manhunt, D.HOUR * 2); }
        UI.letter('Заражена тварина', 'Помічено хвору тварину. Уникайте укусів. Домашніх тварин можна лікувати на ветеринарному столі.', 'warn', null, { x: a.tx, y: a.ty });
      }
    }
    const orders = g.ext.eco && g.ext.eco.orders || [];
    for (const [id, promise] of Object.entries(s.promises)) {
      if (promise.resolved) continue;
      const o = orders.find(o => String(o.id) === id);
      if (o && o.st === 'paid') { s.trust[promise.fac] = Math.min(100, (s.trust[promise.fac] || 0) + 8); promise.resolved = true; }
      else if (g.tick > promise.until && (!o || !['sent', 'paid'].includes(o.st))) { s.trust[promise.fac] = Math.max(-50, (s.trust[promise.fac] || 0) - 12); W.change(promise.fac, -3); promise.resolved = true; }
    }
  }
  const lifeTick = RW.Life.tick;
  RW.Life.tick = function (g) { lifeTick(g); if (g.tick % DAY === 1301) daily(g); };

  // Великий караван перевозить вантаж, людей і тварин як серіалізовані дані.
  const draft = { pawns: [], animals: [], cargo: 'cloth', n: 50, destination: '', mode: 'trade' };
  const resetUI = UI.reset;
  UI.reset = function () {
    draft.pawns = []; draft.animals = []; draft.cargo = 'cloth'; draft.n = 50; draft.destination = ''; draft.mode = 'trade';
    return resetUI.apply(this, arguments);
  };
  function launch() {
    const g = G(), s = state(g), world = W.ensure(g);
    const visiting = draft.mode === 'visit';
    const target = world.settlements.find(t => t.id === draft.destination && W.FAC[t.fac] && W.get(t.fac).gw >= (visiting ? 10 : 0));
    const people = g.pawns.filter(p => draft.pawns.includes(p.id) && ready(p));
    const beasts = g.animals.filter(a => draft.animals.includes(a.id) && packAnimal(a));
    const cargo = D.items[draft.cargo], n = Math.floor(Number(draft.n));
    if (!target || !people.length || people.length !== draft.pawns.length || beasts.length !== draft.animals.length || g.pawns.filter(ready).length <= people.length || g.threat > 0) return UI.toast('Оберіть доступних дорослих і мирне поселення. На базі має залишитись дорослий. Під час нападу караван не вирушає.', 'bad');
    if (visiting && people.some(p => AI.bedWanted(p) || p.sleeping || p.carriedBy)) return UI.toast('Для візиту оберіть дорослих, які не сплять і не потребують постільного лікування.', 'bad');
    const faction = W.get(target.fac);
    if (visiting && (faction.visitUntil || 0) > g.tick) return UI.toast('Наступний візит до цієї фракції через ' + ((faction.visitUntil - g.tick) / DAY).toFixed(1) + ' д.', 'info');
    const capacity = people.length * 75 + beasts.length * 100;
    if (!visiting && (!cargo || cargo.cat !== 'resource' || !Number.isFinite(n) || n < 1 || n > capacity || count(draft.cargo) < n)) return UI.toast('Перевірте вантаж і місткість каравану.', 'bad');
    const home = world.settlements.find(t => t.id === 'me');
    const duration = DAY * (0.7 + Math.hypot(home.x - target.x, home.y - target.y) * 3);
    const meals = Math.ceil((duration / DAY * 2 + (visiting ? 1 : 0)) * people.length * 2);
    if (count('pemmican') < meals) return UI.toast('Для походу потрібно ' + meals + ' пемікану на складі.', 'bad');
    if (visiting && count('silver') < people.length * 20) return UI.toast('На гостювання потрібно по 20 срібла на людину зі складу.', 'bad');
    const cargoValue = visiting ? 0 : n * RW.Events.sellPrice(draft.cargo);
    if (visiting) { take('silver', people.length * 20); faction.visitUntil = g.tick + duration * 2 + DAY * 6; }
    else take(draft.cargo, n);
    take('pemmican', meals);
    for (const p of people) AI.endJob(p);
    const trip = { id: U.nextId(), sid: target.id, fac: target.fac, people: people.map(p => p.serialize()), animals: beasts.map(a => a.serialize()), value: Math.round(cargoValue * 1.15), depart: g.tick, duration, cargo: draft.cargo, n: visiting ? 0 : n, phase: 'out', visiting, phaseAt: g.tick };
    s.trips.push(trip);
    g.pawns = g.pawns.filter(p => !people.includes(p)); g.animals = g.animals.filter(a => !beasts.includes(a));
    g.sel = null; if (RW.Group && RW.Group.clear) RW.Group.clear();
    W.sendCaravan(g, 'me', target.id, 'settlement_out', duration, { tripId: trip.id, ico: '🐂' });
    draft.pawns = []; draft.animals = []; UI.toast('Великий караван вирушив. Його шлях видно на карті світу.', 'good');
  }
  const arrive = W.arrive;
  W.arrive = function (g, c) {
    if (!['settlement_out', 'settlement_back', 'settlement_stay'].includes(c.kind)) return arrive(g, c);
    const s = state(g), trip = s.trips.find(t => t.id === c.tripId); if (!trip) return;
    const reachedAt = c.start + c.dur;
    if (trip.visiting && c.kind === 'settlement_out' && trip.phase === 'out') {
      if (W.get(trip.fac).gw < 10) { trip.phase = 'back'; trip.phaseAt = reachedAt; trip.cancelled = true; W.sendCaravan(g, trip.sid, 'me', 'settlement_back', trip.duration, { start: reachedAt, tripId: trip.id, ico: '🚶' }); }
      else { trip.phase = 'stay'; trip.phaseAt = reachedAt; W.sendCaravan(g, trip.sid, trip.sid, 'settlement_stay', DAY, { start: reachedAt, tripId: trip.id, ico: '🏠' }); }
      return;
    }
    if (trip.visiting && c.kind === 'settlement_stay' && trip.phase === 'stay') {
      trip.phase = 'back'; trip.phaseAt = reachedAt; trip.cancelled = W.get(trip.fac).gw < 10;
      if (!trip.cancelled) W.change(trip.fac, Math.max(0, Math.min(2, 50 - W.get(trip.fac).gw)));
      W.sendCaravan(g, trip.sid, 'me', 'settlement_back', trip.duration, { start: reachedAt, tripId: trip.id, ico: '🚶' }); return;
    }
    if (c.kind === 'settlement_out' && trip.phase === 'out') {
      const armed = trip.people.filter(p => p.equip && p.equip.weapon).length;
      const risk = Math.max(0.02, 0.16 - armed * 0.035 - Math.max(0, s.trust[trip.fac] || 0) * 0.0005);
      trip.loss = Math.random() < risk ? 0.2 : 0; trip.phase = 'back'; trip.phaseAt = reachedAt;
      W.sendCaravan(g, trip.sid, 'me', 'settlement_back', trip.duration, { start: reachedAt, tripId: trip.id, ico: '🐂' });
      return;
    }
    if (c.kind !== 'settlement_back' || trip.phase !== 'back') return;
    // Prepare everyone before mutating the colony, so a failed arrival can be retried safely.
    const preferred = g.tradeSpot || g.home || { x: g.map.w / 2, y: g.map.h / 2 };
    let spot = null, distance = Infinity;
    for (let i = 0; i < g.map.n; i++) {
      if (!g.map.cost[i]) continue;
      const x = i % g.map.w, y = Math.floor(i / g.map.w), d = Math.abs(x - preferred.x) + Math.abs(y - preferred.y);
      if (d < distance) { spot = {x,y}; distance = d; }
    }
    if (!spot) return; // Keep the trip until the map has an accessible arrival tile.
    const people = trip.people.filter(data => !g.pawns.some(p => p.id === data.id)).map(data => {
      const p = RW.Pawn.deserialize(data); p.x = spot.x + 0.5; p.y = spot.y + 0.5;
      p.needs.food = 0.75; p.needs.rest = 0.65; p.drafted = false;
      p.bed = g.map.buildings.find(b => b.owner === p.id) || null;
      if (trip.visiting && !trip.cancelled) { p.gainXp('social', 40); p.addThought('friendly_visit'); }
      return p;
    });
    const animals = trip.animals.filter(data => !g.animals.some(a => a.id === data.id)).map(data => {
      const a = RW.Animal.deserialize(data); a.x = spot.x + 0.5; a.y = spot.y + 0.5; return a;
    });
    g.pawns.push(...people); g.animals.push(...animals);
    if (trip.visiting) W.get(trip.fac).visitUntil = g.tick + DAY * 5;
    const reward = trip.visiting ? 0 : Math.round(trip.value * (1 - trip.loss)); if (reward) g.map.addItem('silver', reward, spot.x, spot.y);
    trip.phase = 'done'; s.trips = s.trips.filter(t => t !== trip);
    UI.letter(trip.visiting ? 'Делегація повернулася' : 'Караван повернувся', trip.visiting ? (trip.cancelled ? 'Візит завершився достроково. Учасники повернулися додому.' : 'Учасники повернулися з гостин. Візит дав досвід спілкування та добрий настрій, а дружба зміцнилася до межі +50.') : 'Люди й тварини повернулися. Отримано ' + reward + ' срібла.' + (trip.loss ? ' Засідка коштувала 20% виручки.' : ' Дорога минула спокійно.'), 'good');
  };

  // Repair a missing map caravan from the persisted trip, including older saves.
  function segmentStart(t) {
    return Number.isFinite(t.phaseAt) ? t.phaseAt : t.depart + (t.phase === 'out' ? 0 : t.duration) + (t.phase === 'back' && t.visiting && !t.cancelled ? DAY : 0);
  }
  function recoverTrips(g) {
    const world = W.ensure(g);
    for (const t of state(g).trips) {
      if (t.phase === 'done' || world.caravans.some(c => c.tripId === t.id)) continue;
      W.sendCaravan(g, t.phase === 'out' ? 'me' : t.sid, t.phase === 'back' ? 'me' : t.sid, 'settlement_' + t.phase,
        t.phase === 'stay' ? DAY : t.returnDuration || t.duration, { start: segmentStart(t), tripId: t.id, ico: t.phase === 'stay' ? '🏠' : '🚶' });
    }
  }
  const worldTick = W.tick;
  W.tick = function(g) { if (g.tick % 60 === 0) recoverTrips(g); return worldTick(g); };
  function remaining(g, t) {
    const c = W.ensure(g).caravans.find(c => c.tripId === t.id);
    const segment = Math.max(0, (c ? c.start + c.dur : segmentStart(t) + (t.phase === 'stay' ? DAY : t.returnDuration || t.duration)) - g.tick);
    return segment + (t.phase === 'out' ? t.duration + (t.visiting ? DAY : 0) : t.phase === 'stay' ? t.duration : 0);
  }
  UI.actions.settlementRecall = el => {
    const g = G(), t = state(g).trips.find(t => t.id === +el.dataset.id);
    if (!t || !t.visiting || !['out','stay'].includes(t.phase)) return;
    const world = W.ensure(g), elapsed = Math.max(1, g.tick - segmentStart(t));
    t.returnDuration = t.phase === 'out' ? Math.min(t.duration, elapsed) : t.duration;
    t.phase = 'back'; t.phaseAt = g.tick; t.cancelled = true;
    world.caravans = world.caravans.filter(c => c.tripId !== t.id);
    W.sendCaravan(g, t.sid, 'me', 'settlement_back', t.returnDuration, { tripId: t.id, ico: '🚶' });
    UI.toast('Делегація повертається додому. Час дороги показано в списку.', 'info');
  };
  UI.actions.settlementOpen = () => UI.openWin('settlement');
  RW.SettlementVisit = true;
  UI.actions.wmVisit = el => { const town = W.ensure(G()).settlements.find(t => t.id === el.dataset.id); if (!town || !W.FAC[town.fac] || W.get(town.fac).gw < 10) return; draft.mode = 'visit'; draft.destination = town.id; draft.animals = []; UI.openWin('settlement'); };
  UI.actions.settlementMode = el => { draft.mode = el.dataset.mode === 'visit' ? 'visit' : 'trade'; draft.animals = []; };
  UI.actions.settlementPick = el => { const list = draft[el.dataset.kind]; const id = +el.dataset.id; const i = list.indexOf(id); if (i < 0) list.push(id); else list.splice(i, 1); };
  UI.actions.settlementField = el => { draft[el.dataset.field] = el.value; };
  UI.actions.settlementLaunch = launch;
  UI.actions.settlementPromise = el => {
    const g = G(), o = (g.ext.eco && g.ext.eco.orders || []).find(o => o.id === +el.dataset.id && o.st === 'open');
    if (!o || g.tick > o.until || state(g).promises[o.id]) return;
    const town = W.ensure(g).settlements.find(t => t.id === o.sid); if (!town) return;
    state(g).promises[o.id] = { fac: town.fac, until: o.until, resolved: false };
  };
  function html() {
    const g = G(), s = state(g), world = W.ensure(g);
    const decorations = ['Кімнатний вазон', 'Пейзаж у рамі', 'Тканий килим'], visiting = draft.mode === 'visit';
    let h = '<div class="settlement-grid"><section><div class="btnrow"><button class="btn xs" data-act="settlementMode" data-mode="trade">Торгівля</button><button class="btn xs" data-act="settlementMode" data-mode="visit">Дружній візит</button></div><h3>' + (visiting ? 'Дружній візит' : 'Великий караван') + '</h3><p class="sub">' + (visiting ? 'Ставлення +10 відкриває гостювання. У поселенні делегація проводить добу. Витрати — 20 срібла на людину та пемікан на весь шлях. Винагорода — до +2 ставлення (межа +50), 40 досвіду спілкування та +4 настрою на 2 доби. Пауза між поверненням і новим візитом — 5 діб на всю фракцію.' : '75 одиниць вантажу на дорослого та 100 на тварину. Харчування — пемікан на весь шлях. Озброєна охорона знижує ризик засідки.') + ' На базі залишається щонайменше один дорослий.</p>';
    h += '<div class="settlement-roster">' + g.pawns.filter(ready).map(p => `<button class="settlement-person ${draft.pawns.includes(p.id) ? 'on' : ''}" data-act="settlementPick" data-kind="pawns" data-id="${p.id}"><img src="${UI.portrait(p)}"><span>${UI.esc(U.shortName(p))}<small>${p.equip.weapon ? UI.esc(D.items[p.equip.weapon].name) : 'Без зброї'}</small></span></button>`).join('') + '</div>';
    if (!visiting) h += '<p class="sub">Вантажні тварини — здорові дорослі корови, олені та кабани.</p><div class="btnrow">' + g.animals.filter(packAnimal).map(a => `<button class="btn xs ${draft.animals.includes(a.id) ? 'on' : ''}" data-act="settlementPick" data-kind="animals" data-id="${a.id}">${name(a)}</button>`).join('') + '</div>';
    const options = world.settlements.filter(t => W.FAC[t.fac] && W.get(t.fac).gw >= (visiting ? 10 : 0));
    if (!options.some(t => t.id === draft.destination)) draft.destination = options.length ? options[0].id : '';
    h += '<label>Поселення <select data-chg="settlementField" data-field="destination">' + options.map(t => `<option value="${t.id}" ${t.id === draft.destination ? 'selected' : ''}>${UI.esc(t.name)}</option>`).join('') + '</select></label>';
    const cargoOptions = Object.keys(D.items).filter(k => D.items[k].cat === 'resource' && count(k) > 0);
    if (!cargoOptions.includes(draft.cargo)) draft.cargo = cargoOptions[0] || '';
    if (!visiting) h += '<label>Вантаж <select data-chg="settlementField" data-field="cargo">' + cargoOptions.map(k => `<option value="${k}" ${k === draft.cargo ? 'selected' : ''}>${UI.esc(D.items[k].name)} · ${count(k)}</option>`).join('') + '</select></label>';
    if (!visiting) h += `<label>Кількість <input type="number" min="1" max="9999" value="${Number(draft.n) || 1}" data-chg="settlementField" data-field="n"></label>`;
    h += `<button class="btn" data-act="settlementLaunch">${visiting ? 'Вирушити в гості' : 'Відправити караван'}</button>`;
    const destination = options.find(t => t.id === draft.destination), home = world.settlements.find(t => t.id === 'me');
    if (destination && home) {
      const duration = 0.7 + Math.hypot(home.x - destination.x, home.y - destination.y) * 3;
      const members = g.pawns.filter(p => draft.pawns.includes(p.id) && ready(p));
      const capacity = members.length * 75 + g.animals.filter(a => draft.animals.includes(a.id) && packAnimal(a)).length * 100;
      h += `<p class="sub">Тривалість — ${(duration * 2 + (visiting ? 1 : 0)).toFixed(1)} д. · пемікану потрібно ${Math.ceil((duration * 4 + (visiting ? 2 : 0)) * members.length)} / на складі ${count('pemmican')} · ${visiting ? 'гостювання ' + members.length * 20 + ' срібла' : 'місткість ' + capacity + ' шт.'}</p>`;
      if (visiting && W.get(destination.fac).visitUntil > g.tick) h += '<p class="sub">Наступний візит до цієї фракції через ' + ((W.get(destination.fac).visitUntil - g.tick) / DAY).toFixed(1) + ' д.</p>';
    }
    h += s.trips.map(t => `<div class="settlement-trip"><b>${t.visiting ? 'Дружній візит' : UI.esc(D.items[t.cargo]?.name || t.cargo) + ' ×' + t.n}</b> · ${t.phase === 'out' ? 'До поселення' : t.phase === 'stay' ? 'Гостювання' : 'Повертається'}<br>${t.people.map(p => UI.esc(U.shortName(p))).join(', ')}<br>До повернення: ${Math.ceil(remaining(g,t) / D.HOUR)} ігр. год. (${(remaining(g,t)/DAY).toFixed(1)} д.)${t.visiting && t.phase !== 'back' ? `<button class="btn xs" data-act="settlementRecall" data-id="${t.id}">Повернути додому</button>` : ''}</div>`).join('') + '</section><section><h3>Життя колонії</h3>';
    h += g.pawns.filter(living).map(p => `<div class="settlement-life"><img src="${UI.portrait(p)}"><span><b>${UI.esc(U.shortName(p))}</b><small>${p.isChild ? 'Навчання за партою раз на добу' : 'Особиста кімната'} · улюблена прикраса — ${decorations[p.id % 3]}</small></span></div>`).join('');
    h += '<p class="sub">Для особистої кімнати призначте колоністу єдине ліжко в кімнаті. Гарний інтер’єр дає +3 настрою, улюблена прикраса додає ще +2. Діти навчаються у вільний час. Дорослий із навичкою 8+ поруч дає +40% досвіду.</p><h3>Обіцянки та довіра</h3>';
    h += Object.keys(W.FAC).map(f => `<p>${UI.esc(W.FAC[f].name)} <b>${s.trust[f] || 0}</b></p>`).join('');
    h += '<p class="sub">Виконана обіцянка дає +8 довіри. Прострочена обіцянка забирає 12 довіри та 3 ставлення. Довіра знижує ризик для ваших караванів. Надіслати замовлення можна у вікні «Економіка».</p>';
    h += (g.ext.eco && g.ext.eco.orders || []).filter(o => o.st === 'open').map(o => `<div class="settlement-promise">${o.n} × ${UI.esc(D.items[o.def].name)} · до терміну ${Math.max(0, (o.until - g.tick) / DAY).toFixed(1)} д.<button class="btn xs" data-act="settlementPromise" data-id="${o.id}" ${s.promises[o.id] ? 'disabled' : ''}>${s.promises[o.id] ? 'Обіцяно' : 'Пообіцяти доставку'}</button></div>`).join('');
    return h + '</section></div>';
  }
  UI.addWin('settlement', { title: 'Поселення та каравани', fn: html, cls: 'win-wide' });
  UI.TABS.splice(UI.TABS.length - 1, 0, { id: 'settlement', label: 'Поселення', key: '' });

  const spriteCache = new Map(), buildingSprite = RW.GFX.bldSprite, itemIcon = RW.GFX.itemIcon;
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  RW.GFX.bldSprite = function (id, w, h) {
    if (id === 'room_planter' && RW.GFX.materials) return buildingSprite.apply(this, arguments);
    if (!['school_desk', 'veterinary_table', 'room_planter', 'room_painting', 'room_carpet'].includes(id)) return buildingSprite.apply(this, arguments);
    const key = id + ':' + w + ':' + h; if (spriteCache.has(key)) return spriteCache.get(key);
    const cv = canvas(w * 32, h * 32), c = cv.getContext('2d');
    c.scale(w * 32 / (id.startsWith('room_') ? 32 : 64), h * 32 / 32);
    const width = id.startsWith('room_') ? 32 : 64;
    c.fillStyle = 'rgba(8,12,18,.3)'; c.beginPath(); c.ellipse(width / 2 + 1, 25, width / 2 - 3, 5, 0, 0, Math.PI * 2); c.fill();
    if (id === 'school_desk' || id === 'veterinary_table') {
      c.fillStyle = '#3c322d'; c.fillRect(5, 6, 54, 23);
      const gradient = c.createLinearGradient(0, 5, 0, 27);
      gradient.addColorStop(0, id === 'school_desk' ? '#c49a6c' : '#d0e4df'); gradient.addColorStop(1, id === 'school_desk' ? '#886040' : '#65988e');
      c.fillStyle = gradient; c.fillRect(4, 5, 56, 20);
      c.strokeStyle = id === 'school_desk' ? '#6b4934' : '#4b7470'; c.lineWidth = 1; c.strokeRect(4.5, 5.5, 55, 19);
      c.fillStyle = '#d9c399'; for (const x of [7, 56]) for (const y of [8, 22]) { c.beginPath(); c.arc(x, y, 0.8, 0, Math.PI * 2); c.fill(); }
      if (id === 'school_desk') {
        c.strokeStyle = 'rgba(79,45,29,.25)'; for (let y = 10; y < 23; y += 4) { c.beginPath(); c.moveTo(7,y); c.lineTo(56,y); c.stroke(); }
        c.fillStyle = '#496b79'; c.fillRect(19, 8, 25, 14); c.fillStyle = '#f0e4c7'; c.fillRect(20, 8, 10, 12); c.fillRect(32, 8, 10, 12);
        c.strokeStyle = '#c3b894'; c.beginPath(); c.moveTo(31,8); c.lineTo(31,21); c.stroke();
        c.strokeStyle = '#9b9581'; for (let y=11;y<19;y+=3) { c.beginPath(); c.moveTo(22,y); c.lineTo(28,y); c.moveTo(34,y); c.lineTo(40,y); c.stroke(); }
        c.fillStyle = '#d8a859'; c.save(); c.translate(49,15); c.rotate(-0.5); c.fillRect(-1,-6,2,13); c.restore();
      } else {
        c.fillStyle = '#e6ece1'; c.fillRect(16, 8, 31, 14); c.strokeStyle = '#b1c7bf'; c.strokeRect(16.5,8.5,30,13);
        c.fillStyle = '#568b79'; c.fillRect(29,11,4,8); c.fillRect(27,13,8,4);
        c.fillStyle = '#a9c4c4'; c.fillRect(51,9,5,12); c.fillStyle = '#e8eedf'; c.fillRect(52,10,3,4);
        c.strokeStyle = '#eef4ea'; c.beginPath(); c.moveTo(8,10); c.lineTo(10,19); c.moveTo(11,10); c.lineTo(8,19); c.stroke();
      }
    } else if (id === 'room_planter') {
      c.fillStyle = '#a8694c'; c.beginPath(); c.moveTo(8,16); c.lineTo(24,16); c.lineTo(21,28); c.lineTo(11,28); c.closePath(); c.fill();
      c.fillStyle = '#d6a178'; c.fillRect(7,15,18,3); c.fillStyle = '#4c3527'; c.beginPath(); c.ellipse(16,15,8,3,0,0,Math.PI*2); c.fill();
      for (let i=0;i<7;i++) { c.save(); c.translate(16,15); c.rotate(i*0.95); c.fillStyle=i%2 ? '#84ad68' : '#4e8250'; c.beginPath(); c.ellipse(0,-6,3,8,0.25,0,Math.PI*2); c.fill(); c.restore(); }
    } else if (id === 'room_painting') {
      c.fillStyle='#604632'; c.fillRect(3,3,26,25); c.fillStyle='#d3ad72'; c.fillRect(4,4,24,23); c.fillStyle='#87b9c2'; c.fillRect(6,6,20,19);
      c.fillStyle='#efe2ab'; c.beginPath(); c.arc(21,10,3,0,Math.PI*2); c.fill();
      c.fillStyle='#557f80'; c.beginPath(); c.moveTo(6,20); c.lineTo(14,11); c.lineTo(26,23); c.lineTo(26,25); c.lineTo(6,25); c.fill();
      c.fillStyle='#779766'; c.beginPath(); c.moveTo(6,24); c.quadraticCurveTo(17,13,26,23); c.lineTo(26,25); c.lineTo(6,25); c.fill();
    } else {
      c.fillStyle='#623e40'; c.fillRect(3,5,26,23); c.fillStyle='#b4776a'; c.fillRect(4,5,24,21); c.strokeStyle='#e4c392'; c.strokeRect(6.5,7.5,19,16);
      c.beginPath(); c.moveTo(16,9); c.lineTo(23,16); c.lineTo(16,23); c.lineTo(9,16); c.closePath(); c.stroke();
      c.fillStyle='#dbc4a3'; for(let x=5;x<29;x+=3) { c.fillRect(x,3,1,3); c.fillRect(x,26,1,3); }
    }
    spriteCache.set(key, cv); return cv;
  };
  RW.GFX.itemIcon = function (id) {
    if (id === 'energy_cell') {
      const key = 'energy_cell'; if (spriteCache.has(key)) return spriteCache.get(key);
      const cv = canvas(32,32), c = cv.getContext('2d'); c.fillStyle='#334d53'; c.fillRect(9,6,14,22); c.fillStyle='#8bbaa8'; c.fillRect(11,9,10,16); c.fillStyle='#dfdfbd'; c.fillRect(13,4,6,3); c.fillStyle='#c5f2cb'; c.fillRect(14,11,4,12); spriteCache.set(key,cv); return cv;
    }
    const match = /^(revolver|rifle|shotgun|sniper)_(scope|reinforced|silenced|piercing|powered)$/.exec(id);
    if (!match) return itemIcon.apply(this, arguments);
    const key = 'weapon:' + id; if (spriteCache.has(key)) return spriteCache.get(key);
    const cv = canvas(32,32), c = cv.getContext('2d'); c.drawImage(itemIcon(match[1]),0,0,32,32);
    c.fillStyle = match[2] === 'scope' ? '#416875' : match[2] === 'silenced' ? '#57636b' : '#b69a65';
    if (match[2] === 'silenced') c.fillRect(23,13,8,4); else { c.fillRect(12,10,9,3); c.fillStyle='#c4dce1'; c.fillRect(20,10,2,3); }
    spriteCache.set(key,cv); return cv;
  };
  const drawAnimal = RW.GFX.drawAnimal;
  RW.GFX.drawAnimal = function (c,a,px,py,scale) {
    drawAnimal.apply(this,arguments); if (!G() || !(a.feverUntil > G().tick)) return;
    c.save(); c.translate(px,py); c.scale(scale,scale); c.strokeStyle='#a6ba64'; c.lineWidth=1.2; c.globalAlpha=0.5+0.2*Math.sin(G().tick*0.05+a.id);
    c.beginPath(); c.ellipse(0,5,11,4,0,0,Math.PI*2); c.stroke(); c.fillStyle=a.mutationUntil>G().tick?'#e5b065':'#b9d87c';
    c.beginPath(); c.arc(0,-18,2,0,Math.PI*2); c.fill(); c.restore();
  };
  for (const id of ['school_desk','veterinary_table']) D.bld[id].drawX = function (c,b,px,py,t,g) {
    const worker = g.pawns.find(p => p.job && p.job.b === b && (p.job.type === 'lesson' || p.job.type === 'veterinary'));
    if (!worker) return;
    c.save(); c.globalAlpha=0.45+0.25*Math.sin(t*0.12); c.fillStyle=id==='school_desk'?'#ffdf9d':'#9ce5d1';
    c.beginPath(); c.arc(px+32,py+12,2+Math.sin(t*0.1),0,Math.PI*2); c.fill();
    if (id === 'school_desk') {
      c.globalAlpha = 0.85; c.fillStyle = '#fff0cf';
      const page = Math.sin(t * 0.04); c.beginPath(); c.moveTo(px+31,py+8); c.lineTo(px+31+page*10,py+7); c.lineTo(px+31+page*10,py+19); c.lineTo(px+31,py+20); c.fill();
    } else {
      c.strokeStyle = '#f3fff3'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(px+52,py+12); c.lineTo(px+55+Math.sin(t*0.15)*2,py+18); c.stroke();
    }
    c.restore();
  };
})();
