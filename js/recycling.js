'use strict';
// Ручні завдання з розбирання спорядження на частину матеріалів.
(function () {
  const D = RW.D;
  D.bld.salvage_bench = { id: 'salvage_bench', cat: 'production', name: 'Стіл розбирання', desc: 'Розбирає одяг і зброю на частину матеріалів за окремими завданнями.', w: 2, h: 1, cost: { wood: 40, steel: 15 }, work: 210, hp: 90, pass: 2, bench: true, flam: 0.4, color: '#866a50', beauty: 0 };
  const materials = new Set(['wood', 'steel', 'cloth', 'leather', 'stone_chunk', 'stone_block']);
  const originals = Object.values(D.recipes);
  for (const [id, item] of Object.entries(D.items)) {
    if (item.cat !== 'weapon' && item.cat !== 'apparel') continue;
    const source = originals.find(r => r.out === id && (r.n || 1) === 1 && r.ing && r.ing.some(s => s.item && materials.has(s.item)));
    let ingredient = source && source.ing.filter(s => s.item && materials.has(s.item)).sort((a, b) => b.n - a.n)[0];
    if (!ingredient) ingredient = { item: item.cat === 'apparel' ? 'cloth' : 'steel', n: 8 };
    const amount = Math.max(1, Math.floor(ingredient.n * 0.3));
    D.recipes['salvage_' + id] = { name: 'Розібрати: ' + item.name, bench: ['salvage_bench'], skill: 'crafting', work: 180, ing: [{ item: id, n: 1 }], out: ingredient.item, n: amount, salvage: true };
  }
})();
