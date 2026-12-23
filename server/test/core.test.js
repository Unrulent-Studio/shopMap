import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../../custom_components/shopmap/app/core/sections.js';
import { parseList } from '../../custom_components/shopmap/app/core/parse.js';
import { applyPatch, distance, learnFound, learnMoved, locate, mergePatches, newLayout, slotPoint } from '../../custom_components/shopmap/app/core/layout.js';
import { COLD_LEVELS, planRoute, solve } from '../../custom_components/shopmap/app/core/route.js';
import { nearbyStores, parseCoordinates } from '../../custom_components/shopmap/app/core/places.js';

test('classifies German, English and Dutch items', () => {
  const cases = {
    Milch: 'dairy', Vollkornbrot: 'bread', Basmatireis: 'pasta', Reis: 'pasta', Eis: 'frozen', Vanilleeis: 'frozen', Eier: 'eggs', 'Bio Eier': 'eggs',
    Tomaten: 'produce', Tomatenmark: 'canned', 'Passierte Tomaten': 'canned', Milchschokolade: 'sweets', 'Joghurt Erdbeere': 'dairy',
    'Orange juice': 'drinks', Apfelsaft: 'drinks', 'TK Spinat': 'frozen', 'Frozen peas': 'frozen', 'Peanut butter': 'breakfast',
    'Coconut milk': 'world', Hafermilch: 'drinks', Zahnpasta: 'hygiene', Toilettenpapier: 'household', Katzenfutter: 'pet',
    Rinderhackfleisch: 'meat', Hähnchenbrustfilet: 'meat', Frischkäse: 'cheese', Pindakaas: 'breakfast', Kipfilet: 'meat', 'Hagelslag': 'breakfast',
    Olivenöl: 'sauces', 'Sour cream': 'dairy', Bananen: 'produce', Fischstäbchen: 'frozen', Apples: 'produce', Kaffeefilter: 'coffee',
    'Chicken breast': 'meat', Kartoffelchips: 'snacks', Mineralwasser: 'drinks', Sonnencreme: 'hygiene', Schlagsahne: 'dairy', Butterkäse: 'cheese',
    Blorptang: null,
  };
  const got = Object.fromEntries(Object.keys(cases).map((k) => [k, classify(k)]));
  assert.deepEqual(got, cases);
});

test('parses pasted lists', () => {
  assert.deepEqual(parseList('- [ ] 2x Milch\n- [x] Brot\n500 g Hackfleisch\n1,5 l Wasser\nEier (10)\n• Butter\n\nBananen x3\n2 Avocados'), [
    { name: 'Milch', qty: '2' }, { name: 'Hackfleisch', qty: '500 g' }, { name: 'Wasser', qty: '1,5 l' }, { name: 'Eier', qty: '10' },
    { name: 'Butter', qty: '' }, { name: 'Bananen', qty: '3' }, { name: 'Avocados', qty: '2' },
  ]);
  assert.deepEqual(parseList('Milch, 1,5 l Wasser, Brot').map((i) => i.name), ['Milch', 'Wasser', 'Brot']);
});

test('walking distance goes through corridors, not shelves', () => {
  const l = newLayout('x-1', 'X');
  assert.equal(distance(l, slotPoint('a1-m'), slotPoint('a2-m')), 28);
  assert.equal(distance({ ...l, gap: true }, slotPoint('a1-m'), slotPoint('a2-m')), 4);
  assert.equal(distance(l, slotPoint('a1-f'), slotPoint('a1-b')), 16);
});

function random(seed) { return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); }
function problem(n, rnd, cold) {
  const p = Array.from({ length: n + 2 }, () => [rnd() * 50, rnd() * 50]);
  const d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  const s = p.slice(2);
  return { legs: s.map((a) => s.map((b) => d(a, b))), start: s.map((a) => d(p[0], a)), end: s.map((a) => d(a, p[1])), weight: s.map(() => [0, 0, 0.3, 1][Math.floor(rnd() * 4)]), cold };
}
function cost({ legs, start, end, weight, cold }, order) {
  let w = 0, c = start[order[0]];
  order.forEach((i, k) => { w += weight[i]; c += (k + 1 < order.length ? legs[i][order[k + 1]] : end[i]) * (1 + cold * w); });
  return c;
}
const permutations = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));

test('small routes are truly optimal (checked against brute force)', () => {
  const rnd = random(7);
  for (let k = 0; k < 20; k++) {
    const p = problem(6, rnd, k % 3);
    const best = Math.min(...permutations([0, 1, 2, 3, 4, 5]).map((o) => cost(p, o)));
    assert.ok(Math.abs(cost(p, solve(p)) - best) < 1e-9);
  }
});

test('large lists give a complete route, quickly', () => {
  const p = problem(26, random(3), 1);
  const t = performance.now();
  const order = solve(p);
  assert.deepEqual([...order].sort((a, b) => a - b), [...Array(26).keys()]);
  assert.ok(performance.now() - t < 2000);
});

const items = (...names) => names.map((name) => ({ id: name, name, section: classify(name) }));

test('frozen goods are picked last, and the setting matters', () => {
  // Freezer right at the entrance: shortest walk takes it first.
  const layout = applyPatch(newLayout('x-1', 'X', { entrance: 'left' }), { sections: { frozen: 'a1-f' } });
  const list = items('Eis', 'Milch', 'Nudeln', 'Bier', 'Bananen');
  const order = (cold) => planRoute(layout, list, { cold }).stops.map((s) => s.items.map((i) => i.name)).flat();
  assert.notEqual(order('off').at(-1), 'Eis');
  assert.equal(order('strict').at(-1), 'Eis');
  assert.ok(planRoute(layout, list, { cold: 'off' }).metres <= planRoute(layout, list, { cold: 'strict' }).metres);
  assert.ok(COLD_LEVELS.normal > 0);
});

test('re-planning finishes the current spot first and lists unknown items', () => {
  const layout = newLayout('x-1', 'X');
  const plan = planRoute(layout, items('Eis', 'Milch', 'Blorptang'), { from: locate(layout, items('Eis')[0]).slot });
  assert.equal(plan.stops[0].items[0].name, 'Eis');
  assert.deepEqual(plan.unknown.map((i) => i.name), ['Blorptang']);
});

test('learns from shopping', () => {
  let l = newLayout('x-1', 'X');
  const [feta, gouda] = items('Feta', 'Gouda');
  l = applyPatch(l, learnMoved(l, gouda, 'a2-m'));          // guess was wrong: section moves
  assert.deepEqual(locate(l, feta), { slot: 'a2-m', sure: true, trust: 2 });
  l = applyPatch(l, learnMoved(l, feta, 'a5-f'));           // section known: only feta is special
  assert.equal(locate(l, feta).slot, 'a5-f');
  assert.equal(locate(l, gouda).slot, 'a2-m');
  assert.equal(learnFound(l, gouda), null);
  const [milk] = items('Milch');
  l = applyPatch(l, learnFound(l, milk));
  assert.equal(locate(l, milk).sure, true);
});

test('patches are validated and merge per key', () => {
  const l = applyPatch(newLayout('x-1', 'X'), { aisles: 999, sections: { dairy: 'nope', bogus: 'a1-f', __proto__: 'a1-f', bread: 'w2' }, products: { 'NOT normal': 'a1-f' } });
  assert.equal(l.aisles, 14);
  assert.deepEqual(l.sections, { bread: 'w2' });
  assert.deepEqual(l.products, {});
  assert.deepEqual(mergePatches({ sections: { a: 1 } }, { aisles: 3, sections: { b: 2 } }), { aisles: 3, sections: { a: 1, b: 2 }, products: {} });
  // A spot that no longer exists after shrinking the store falls back to the template.
  const small = applyPatch(applyPatch(newLayout('x-1', 'X'), { sections: { dairy: 'w6' } }), { aisles: 3 });
  assert.equal(locate(small, items('Milch')[0]).sure, false);
});

test('reads coordinates and Google Maps links', () => {
  assert.deepEqual(parseCoordinates('52.37, 4.89'), { lat: 52.37, lon: 4.89 });
  assert.deepEqual(parseCoordinates('https://www.google.com/maps/place/X/@52.1,4.1,17z/data=!3d52.3702!4d4.8952'), { lat: 52.3702, lon: 4.8952 });
  assert.equal(parseCoordinates('Main Street 5'), null);
});

test('nearby stores are sorted by distance', async () => {
  const fake = async () => Response.json({ elements: [
    { type: 'way', id: 2, center: { lat: 52.01, lon: 4 }, tags: { name: 'Far' } },
    { type: 'node', id: 1, lat: 52.001, lon: 4, tags: { brand: 'Near' } },
  ] });
  const out = await nearbyStores({ lat: 52, lon: 4 }, 2000, fake);
  assert.deepEqual(out.map((s) => [s.id, s.name, s.metres]), [['node-1', 'Near', 111], ['way-2', 'Far', 1112]]);
});
