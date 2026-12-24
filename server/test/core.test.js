import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../../custom_components/shopmap/app/core/sections.js';
import { parseList } from '../../custom_components/shopmap/app/core/parse.js';
import { applyPatch, distance, endpoints, learnFound, learnMoved, locate, mergePatches, newLayout, sectionsBySlot, slotPoint } from '../../custom_components/shopmap/app/core/layout.js';
import { COLD_LEVELS, planRoute, solve } from '../../custom_components/shopmap/app/core/route.js';
import { nearbyStores, parseCoordinates, searchStores } from '../../custom_components/shopmap/app/core/places.js';

test('classifies German, English and Dutch items', () => {
  const cases = {
    Milch: 'dairy', Vollkornbrot: 'bread', Basmatireis: 'pasta', Reis: 'pasta', Eis: 'icecream', Vanilleeis: 'icecream', Eier: 'eggs', 'Bio Eier': 'eggs',
    Tomaten: 'produce', Tomatenmark: 'canned', 'Passierte Tomaten': 'canned', Milchschokolade: 'sweets', 'Joghurt Erdbeere': 'yogurt',
    'Orange juice': 'juice', Apfelsaft: 'juice', 'TK Spinat': 'frozen', 'Frozen peas': 'frozen', 'Peanut butter': 'breakfast',
    'Coconut milk': 'world', Hafermilch: 'juice', Zahnpasta: 'hygiene', Toilettenpapier: 'paper', Katzenfutter: 'pet',
    Rinderhackfleisch: 'meat', Hähnchenbrustfilet: 'meat', Frischkäse: 'cheese', Pindakaas: 'breakfast', Kipfilet: 'meat', 'Hagelslag': 'breakfast',
    Olivenöl: 'oil', 'Sour cream': 'dairy', Bananen: 'produce', Fischstäbchen: 'frozen', Apples: 'produce', Kaffeefilter: 'coffee',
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
  const layout = applyPatch(newLayout('x-1', 'X', { entrance: 'left' }), { sections: { icecream: 'a1-f' } });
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

test('a section can be in several spots, or in none when the guess was wrong', () => {
  const base = newLayout('x-1', 'X', { entrance: 'left' });
  const milk = { name: 'Milch', section: 'dairy' };
  const two = applyPatch(base, { sections: { dairy: 'w2,a5-m' } });
  assert.deepEqual(locate(two, milk), { slot: 'w2', sure: true, trust: 2, also: ['a5-m'] });
  assert.ok(sectionsBySlot(two)['w2'].includes('dairy') && sectionsBySlot(two)['a5-m'].includes('dairy'));
  assert.deepEqual(planRoute(two, [milk]).stops[0].also, ['a5-m']);
  assert.equal(learnFound(two, milk), null);

  const none = applyPatch(base, { sections: { dairy: '?' } });
  assert.equal(locate(none, milk).slot, null);
  assert.ok(!Object.values(sectionsBySlot(none)).flat().includes('dairy'));
  assert.equal(planRoute(none, [milk]).unknown.length, 1);
  // Finding it later places the whole section again.
  assert.deepEqual(learnMoved(none, milk, 'a3-b').sections, { dairy: 'a3-b' });

  for (const bad of ['w2,nope', 'w1,w2,w3,w4', '', 5]) assert.equal(applyPatch(base, { sections: { dairy: bad } }).sections.dairy, undefined);
  assert.equal(applyPatch(base, { products: { milch: 'w1,w2' } }).products.milch, undefined);
  // A spot beyond the last aisle is ignored, the others still count.
  assert.equal(locate(applyPatch(base, { aisles: 3, sections: { dairy: 'w9,a2-m' } }), milk).slot, 'a2-m');
});

test('the checkout can be next to the entrance', () => {
  const across = newLayout('x-1', 'X', { entrance: 'left', aisles: 8 });
  const beside = applyPatch(across, { checkout: 'same' });
  assert.deepEqual([endpoints(across).entrance.x, endpoints(across).checkout.x], [4, 32]);
  assert.deepEqual([endpoints(beside).entrance.x, endpoints(beside).checkout.x], [4, 8]);
  assert.deepEqual(endpoints(applyPatch(beside, { entrance: 'right' })).checkout.x, 28);
  assert.equal(applyPatch(across, { checkout: 'roof' }).checkout, 'opposite');
  const item = [{ name: 'Milch', section: 'dairy' }];
  assert.ok(planRoute(beside, item).metres !== planRoute(across, item).metres);
});

test('store search: names, links, and a second source when the first is busy', async () => {
  const shop = (id, name, lat, type = 'supermarket') => ({ osm_type: 'node', osm_id: id, category: 'shop', type, name, lat: String(lat), lon: '5.2', address: { road: 'Plein', house_number: '3', city: 'Almere' } });
  const calls = [];
  const net = (routes) => async (url, options) => {
    const u = String(url); calls.push(u);
    assert.ok(options?.signal, 'every request has a time limit');
    for (const [part, answer] of routes) if (u.includes(part)) return typeof answer === 'number' ? new Response('', { status: answer }) : Response.json(answer);
    throw new TypeError('offline');
  };
  // A store name with a town gives the stores directly.
  let out = await searchStores('Albert Heijn Almere', net([['q=Albert', [shop(1, 'Albert Heijn', 52.37), { category: 'office', type: 'company', osm_type: 'node', osm_id: 9, name: 'Albert Heijn HQ' }]]]));
  assert.deepEqual(out.map((s) => [s.id, s.name, s.address]), [['node-1', 'Albert Heijn', 'Plein 3, Almere']]);

  // An address: stores around it. The first source answers 502, the second takes over.
  calls.length = 0;
  out = await searchStores('Stationsplein 1 Almere', net([['overpass', 502], ['q=Stationsplein', [{ category: 'place', type: 'house', lat: '52.37', lon: '5.2' }]],
    ['q=supermarket', [shop(2, 'Far', 52.38), shop(3, 'Near', 52.371)]], ['q=chemist', [shop(4, 'Etos', 52.372, 'chemist')]]]));
  assert.deepEqual(out.map((s) => s.name), ['Near', 'Etos', 'Far']);
  assert.ok(out[0].metres > 100 && out[0].metres < 120);

  // Links: coordinates, a place name, or a clear message.
  out = await searchStores('https://www.google.com/maps/place/X/@52.1,4.1,17z/data=!3d52.3702!4d5.2', net([['overpass', { elements: [{ type: 'node', id: 7, lat: 52.3702, lon: 5.2, tags: { brand: 'Jumbo' } }] }]]));
  assert.deepEqual(out.map((s) => [s.id, s.metres]), [['node-7', 0]]);
  out = await searchStores('https://www.google.com/maps/place/Albert+Heijn/data=xyz', net([['q=Albert+Heijn', [shop(1, 'Albert Heijn', 52.37)]]]));
  assert.equal(out[0].id, 'node-1');
  await assert.rejects(searchStores('https://maps.app.goo.gl/AbCd123', net([])), /Short Google Maps links/);
  await assert.rejects(searchStores('qqqq', net([['q=qqqq', []]])), /Nothing found/);
  // Everything down: one clear message instead of waiting forever.
  await assert.rejects(searchStores('Almere', net([])), /not answering/);
  await assert.rejects(nearbyStores({ lat: 52, lon: 5 }, 1000, net([])), /not answering/);
});

test('a store rearranged on tiles: each side of a shelf is one spot on the floor', async () => {
  const { fromAisles, cleanTiles, changeElement, addElement, removeElement, resizeStore, tileSpots } = await import('../../custom_components/shopmap/app/core/tiles.js');
  const { allSlots, isValidSlot, slotPoint: point, endpoints: ends, walk } = await import('../../custom_components/shopmap/app/core/layout.js');
  const simple = applyPatch(newLayout('x-1', 'X', { entrance: 'left', aisles: 4 }), { sections: { dairy: 'w2', frozen: 'a4-m,a2-f' } });
  const tiles = fromAisles(simple);
  // Shelf one tile, two tiles of floor. A row of shelving is three shelves: back, middle, front.
  assert.deepEqual([tiles.w, tiles.h], [13, 14]);
  assert.deepEqual(tiles.els.filter((e) => e.t === 's' && e.z === 'm').map((e) => [e.x, e.y, e.h, e.a, e.b]), [[0, 6, 3, 9, 1], [3, 6, 3, 5, 2], [6, 6, 3, 6, 3], [9, 6, 3, 7, 4], [12, 6, 3, 8, 10]]);
  assert.deepEqual([...new Set(tiles.els.map((e) => e.t))].sort(), ['a', 'i', 'o', 's']);
  assert.deepEqual(cleanTiles(tiles), tiles);
  const store = applyPatch(simple, { tiles });
  const shelf = (x, z = 'm', t = tiles) => t.els.findIndex((e) => e.t === 's' && e.x === x && e.z === z);

  // Every spot of the aisle map still exists; the other side of each aisle is new.
  for (const slot of allSlots(simple)) assert.ok(isValidSlot(store, slot), slot);
  assert.equal(allSlots(store).length, 4 * 3 * 2 + 4);
  // The outer sides of the two wall rows have no floor, so no spots.
  assert.ok(!isValidSlot(store, 'a9-m') && !isValidSlot(store, 'a10-m'));
  // Aisle 4 is the floor at x 10 and 11: side 4 is its left tile, side 8 (the next row) its right tile.
  assert.deepEqual([point('a4-m', store).x, point('a4-m', store).y], [10, 7]);
  assert.deepEqual([point('a8-m', store).x, point('a8-m', store).y], [11, 7]);
  assert.deepEqual([point('a4-f', store).y, point('a4-b', store).y], [10, 4]);
  const onShelf = (p, t = tiles) => t.els.some((e) => e.t === 's' && p.x >= e.x && p.x < e.x + e.w && p.y >= e.y && p.y < e.y + e.h);
  for (const slot of allSlots(store)) assert.ok(!onShelf(point(slot, store)), slot);
  // One spot per side: its tiles run the whole length of the shelf and nowhere else.
  assert.deepEqual(tileSpots(tiles).get('a4-m').cells, [[10, 6], [10, 7], [10, 8]]);

  const items = [{ name: 'Milch', section: 'dairy' }, { name: 'Erbsen', section: 'frozen' }];
  const plan = planRoute(store, items);
  assert.deepEqual(plan.stops.map((s) => s.slot).sort(), ['a4-m', 'w2']);
  assert.ok(plan.metres > 20 && plan.metres < 120);
  const path = walk(store, ends(store).entrance, plan.stops[0].point);
  assert.ok(path.length > 3 && !path.some((p) => onShelf(p)));
  for (let i = 1; i < path.length; i++) assert.equal(Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y), 1);

  // Around a row of shelving, or through a passage: a passage is simply floor between two shelves.
  const far = (t) => Math.round(distance({ tiles: t }, { x: 2, y: 7 }, { x: 4, y: 7 }) / distance({ tiles: t }, { x: 1, y: 7 }, { x: 2, y: 7 }));
  assert.equal(far(tiles), 5 + 2 + 5);
  const open = changeElement(tiles, shelf(3), { h: 2 });
  assert.equal(far(open), 1 + 2 + 1);
  // The spots beside a passage end where their shelf ends.
  assert.deepEqual(tileSpots(open).get('a2-m').cells, [[4, 6], [4, 7]]);
  const cross = fromAisles({ ...simple, gap: true });
  assert.ok(far(cross) < far(tiles));
  for (const slot of allSlots(simple)) assert.ok(tileSpots(cross).has(slot), slot);
  // An area can be walked through, however big it is.
  const area1 = tiles.els.findIndex((e) => e.t === 'a' && e.n === 1);
  const big = changeElement(tiles, area1, { w: 2, h: 3 });
  assert.equal(distance({ tiles: big }, { x: 1, y: 0 }, { x: 1, y: 2 }), distance({ tiles }, { x: 1, y: 0 }, { x: 1, y: 2 }));
  assert.deepEqual([point('w1', { tiles: big }).x, point('w1', { tiles: big }).y], [1, 1]);

  // A shelf takes its sides along when it is moved or turned; pushed against its neighbour, that side has no floor left.
  const moved = changeElement(tiles, shelf(6), { x: 7 });
  assert.deepEqual([point('a3-m', { tiles: moved }).x, point('a6-m', { tiles: moved }).x], [8, 6]);
  const close = { tiles: changeElement(tiles, shelf(6), { x: 4 }) };
  assert.ok(!isValidSlot(close, 'a6-m') && isValidSlot(close, 'a3-m') && isValidSlot(close, 'a5-m'));
  const turned = { tiles: changeElement(tiles, shelf(6, 'f'), { x: 4, y: 12, w: 5, h: 1 }) };
  assert.deepEqual([point('a6-f', turned).y, point('a3-f', turned).y, point('a3-f', turned).x], [11, 13, 6]);

  // Moving and stretching the checkout changes where the route ends.
  const out = tiles.els.findIndex((e) => e.t === 'o');
  assert.deepEqual(ends({ tiles: changeElement(tiles, out, { x: 4, w: 5 }) }).checkout, { x: 6, y: 13 });
  // Nothing may overlap or leave the store.
  assert.equal(changeElement(tiles, out, { x: 2 }), null);
  assert.equal(changeElement(tiles, shelf(3), { w: 4 }), null);
  assert.equal(changeElement(tiles, shelf(3), { h: 4 }), null);
  assert.equal(resizeStore(tiles, 12, 14), null);
  assert.equal(resizeStore(tiles, 16, 15).w, 16);

  // A removed shelf takes its spots with it; what pointed there no longer routes.
  const without = applyPatch(store, { tiles: removeElement(tiles, shelf(9)) });
  assert.equal(locate(without, items[1]).slot, 'a2-f');
  for (const item of [{ name: 'Brot', section: 'bread' }, { name: 'Bier', section: 'alcohol' }, { name: 'Zeitung', section: 'magazines' }]) assert.doesNotThrow(() => planRoute(without, [item]));
  const more = addElement(resizeStore(tiles, 16, 14), 's');
  assert.deepEqual([more.els.at(-1).a, more.els.at(-1).b, more.els.at(-1).z], [11, 12, 'm']);
  assert.ok(tileSpots(more).has('a12-m') && !tileSpots(more).has('a12-f'));
  assert.equal(addElement(tiles, 'a').els.at(-1).n, 5);

  // Bad maps from outside are refused as a whole; null goes back to the aisle map.
  const el = { t: 's', a: 1, b: 2, z: 'm', x: 0, y: 0, w: 1, h: 3 };
  for (const bad of [{ w: 4, h: 9, els: [] }, { w: 9, h: 9, els: [{ ...el, x: 9 }] }, { w: 9, h: 9, els: [{ ...el, h: 10 }] }, { w: 9, h: 9, els: [el, { ...el, x: 3, a: 3 }] },
    { w: 9, h: 9, els: [{ ...el, t: 'z' }] }, { w: 9, h: 9, els: [{ ...el, a: 0 }] }, { w: 9, h: 9, els: [{ ...el, b: 1 }] }, { w: 9, h: 9, els: [{ ...el, z: 'q' }] }, { w: 9.5, h: 9, els: [] }, 'x', [],
    { w: 9, h: 9, els: [{ t: 's', n: 1, x: 0, y: 0, w: 1, h: 3 }] }, { w: 9, h: 9, els: [{ t: 'l', n: 1, x: 0, y: 0, w: 2, h: 3 }] }]) {
    assert.equal(cleanTiles(bad), null);
    assert.deepEqual(applyPatch(store, { tiles: bad }).tiles, tiles);
    assert.equal(applyPatch({ ...store, tiles: bad }, {}).tiles, undefined);
  }
  assert.equal(applyPatch(store, { tiles: null }).tiles, undefined);
  assert.deepEqual(mergePatches({ tiles }, { tiles: null }).tiles, null);

  // A map from the previous editor (one long shelf with three spots per side) is cut into three shelves, keeping every spot.
  const old = { w: 9, h: 12, els: [{ t: 's', a: 1, b: 2, x: 3, y: 1, w: 1, h: 9, gap: true }, { t: 's', a: 3, b: 4, x: 5, y: 11, w: 2, h: 1 }, { t: 'a', n: 1, x: 0, y: 0, w: 2, h: 1 }] };
  const kept = applyPatch({ ...store, tiles: old }, {}).tiles;
  assert.deepEqual(kept.els.filter((e) => e.t === 's').map((e) => [e.z, e.x, e.y, e.w, e.h]), [['f', 3, 7, 1, 3], ['m', 3, 4, 1, 3], ['b', 3, 1, 1, 3], ['f', 5, 11, 1, 1], ['b', 6, 11, 1, 1]]);
  assert.deepEqual([...tileSpots(kept).keys()].filter((k) => /^a[12]-/.test(k)).sort(), ['a1-b', 'a1-f', 'a1-m', 'a2-b', 'a2-f', 'a2-m']);
  assert.deepEqual(cleanTiles(kept), kept);
});

test('more sections: split ones classify apart, niche ones are not guessed, private ones are not shared', async () => {
  const { SECTIONS, sectionById } = await import('../../custom_components/shopmap/app/core/sections.js');
  const { sectionSlots } = await import('../../custom_components/shopmap/app/core/layout.js');
  const { contribution } = await import('../../custom_components/shopmap/app/core/community.js');
  const cases = { Olijfolie: 'oil', Balsamico: 'oil', Paprikapulver: 'spices', Zout: 'spices', Ketchup: 'sauces', Tulpen: 'flowers', Bloemen: 'flowers', Zeitung: 'magazines', Tijdschrift: 'magazines',
    Rotwein: 'wine', Bier: 'alcohol', Cashew: 'nuts', Chips: 'snacks', Croissant: 'bakery', Brot: 'bread', Batterien: 'kitchen', Spülmittel: 'household', Küchenrolle: 'paper',
    Pflaster: 'health', Mascara: 'cosmetics', Pfand: 'bottles', Kwark: 'yogurt', Butter: 'dairy', 'Tiefkühl Spinat': 'frozen', Magnum: 'icecream', Sokken: 'clothing' };
  assert.deepEqual(Object.fromEntries(Object.keys(cases).map((k) => [k, classify(k)])), cases);
  assert.ok(SECTIONS.length >= 45 && new Set(SECTIONS.map((s) => s.icon)).size >= 44);
  const fresh = newLayout('node-1', 'X');
  assert.deepEqual(sectionSlots(fresh, 'magazines').length, 1);
  assert.deepEqual(sectionSlots(fresh, 'clothing'), []);
  assert.equal(locate(fresh, { name: 'Sokken', section: 'clothing' }).slot, null);
  assert.equal(sectionById.icecream.cold, 1);
  const mine = applyPatch(fresh, { sections: { flowers: 'a1-f' }, products: { pflaster: 'a2-m', mascara: 'a2-m', tulpen: 'a1-f' } });
  assert.deepEqual(contribution(mine).products, { tulpen: 'a1-f' });
});
