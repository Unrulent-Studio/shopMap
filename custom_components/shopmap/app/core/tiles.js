// A store drawn on a grid of tiles, for stores that are not a plain row of aisles.
//
// layout.tiles = { w, h, els: [{ t, x, y, w, h, ... }] }. Kinds of element (t):
//   's' shelf  - you walk around it. Its two long sides are numbered (a, b), and
//                the floor along each side is where its products are picked: the
//                spots a{number}-f|m|b for the front, middle and back of that side.
//                gap: a passage through its middle.
//   'a' area   - numbered n; one spot, w{n} (a counter, the bakery, the produce
//                corner). You can walk through it.
//   'i' entrance, 'o' checkout.
// Aisles are not drawn: they are simply the floor left between the shelves.
// Spots keep the names of the simple aisle map, so everything learned about a
// store stays valid when its map is rearranged.
export const TILE = 1.4;          // metres
export const MIN_SIDE = 5, MAX_SIDE = 48, MAX_ELEMENTS = 100, MAX_NUMBER = 99;
const KINDS = new Set(['s', 'a', 'i', 'o']);
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Check a tile map from outside; returns a clean copy, or null if it is not one. */
export function cleanTiles(raw) {
  if (!raw || typeof raw !== 'object' || !int(raw.w, MIN_SIDE, MAX_SIDE) || !int(raw.h, MIN_SIDE, MAX_SIDE)) return null;
  if (!Array.isArray(raw.els) || raw.els.length > MAX_ELEMENTS) return null;
  const els = [], seen = new Set();
  const fresh = (key, n) => int(n, 1, MAX_NUMBER) && !seen.has(key + n) && !!seen.add(key + n);
  for (const e of raw.els) {
    if (!e || !KINDS.has(e.t) || !int(e.x, 0, raw.w - 1) || !int(e.y, 0, raw.h - 1) || !int(e.w, 1, raw.w - e.x) || !int(e.h, 1, raw.h - e.y)) return null;
    const el = { t: e.t, x: e.x, y: e.y, w: e.w, h: e.h };
    if (e.t === 'a') { if (!fresh('a', e.n)) return null; el.n = e.n; }
    if (e.t === 's') {
      if (!fresh('s', e.a) || !fresh('s', e.b)) return null;   // also refuses maps from the first editor versions
      Object.assign(el, { a: e.a, b: e.b }, e.gap === true && { gap: true });
    }
    els.push(el);
  }
  return { w: raw.w, h: raw.h, els };
}

/**
 * The simple aisle map as tiles: shelves one tile thick, two tiles of floor between them.
 * What was "aisle k" becomes the side of the shelf on its left, which keeps the number k.
 */
export function fromAisles({ aisles: n, entrance, checkout, gap }) {
  const els = [], at = (k) => 3 * (k - 1) + 1;
  for (let j = 0; j <= n; j++) {
    els.push({ t: 's', a: j ? n + j : 2 * n + 1, b: j < n ? j + 1 : 2 * n + 2, x: 3 * j, y: 3, w: 1, h: 9, ...(gap && j > 0 && j < n && { gap: true }) });
  }
  for (let k = 1; k <= n; k++) els.push({ t: 'a', n: k, x: at(k), y: 0, w: 2, h: 1 });
  const left = entrance === 'left';
  els.push({ t: 'i', x: at(left ? 1 : n), y: 13, w: 2, h: 1 });
  els.push({ t: 'o', x: at(checkout === 'same' ? (left ? 2 : n - 1) : left ? n : 1), y: 13, w: 2, h: 1 });
  return { w: 3 * n + 1, h: 14, els };
}

const ZONES = { 1: ['m'], 2: ['f', 'b'] };
const zonesOf = (el) => ZONES[Math.max(el.w, el.h)] || ['f', 'm', 'b'];
const upright = (el) => el.h >= el.w;
const gapIndex = (el) => (el.gap && Math.max(el.w, el.h) >= 3 ? Math.floor(Math.max(el.w, el.h) / 2) : -1);
const along = (el, x, y) => (upright(el) ? el.y + el.h - 1 - y : x - el.x);

/** The floor tiles along one side of a shelf, per zone. Side a is the left (or upper) one. */
function sideTiles(el, side, zone) {
  const len = Math.max(el.w, el.h), zones = zonesOf(el), part = zones.indexOf(zone), out = [];
  for (let i = 0; i < len; i++) {
    if (Math.min(zones.length - 1, Math.floor((i * zones.length) / len)) !== part) continue;
    out.push(upright(el) ? [side === 'a' ? el.x - 1 : el.x + el.w, el.y + el.h - 1 - i] : [el.x + i, side === 'a' ? el.y - 1 : el.y + el.h]);
  }
  return out;
}

const cache = new WeakMap();
/** Everything derived from a tile map, worked out once per map. */
function facts(tiles) {
  if (cache.has(tiles)) return cache.get(tiles);
  const { w, h, els } = tiles;
  const blocked = new Uint8Array(w * h);
  for (const el of els) if (el.t === 's') for (const [x, y] of shelfTiles(el)) blocked[y * w + x] = 1;
  const free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !blocked[y * w + x];
  const spots = new Map();
  const add = (name, el, cells, side) => {
    if (!cells.length) return;   // a side against a wall or another shelf has no spots
    const cx = cells.reduce((s, c) => s + c[0], 0) / cells.length, cy = cells.reduce((s, c) => s + c[1], 0) / cells.length;
    // You stand in the spot itself, on the tile nearest its middle.
    const [x, y] = cells.reduce((best, c) => (Math.hypot(c[0] - cx, c[1] - cy) < Math.hypot(best[0] - cx, best[1] - cy) ? c : best));
    spots.set(name, { el, cells, side, stand: { x, y }, pin: { x: cx, y: cy } });
  };
  for (const el of els) {
    if (el.t === 'a') {
      const cells = [];
      for (let y = el.y; y < el.y + el.h; y++) for (let x = el.x; x < el.x + el.w; x++) cells.push([x, y]);
      add(`w${el.n}`, el, cells);
    }
    if (el.t === 's') for (const side of ['a', 'b']) for (const zone of zonesOf(el)) add(`a${el[side]}-${zone}`, el, sideTiles(el, side, zone).filter(([x, y]) => free(x, y)), side);
  }
  const out = { blocked, free, spots, from: new Map() };
  cache.set(tiles, out);
  return out;
}

/** The tiles of a shelf that are really shelf (not its passage), as [x, y] pairs. */
export function shelfTiles(el) {
  const out = [];
  for (let y = el.y; y < el.y + el.h; y++) for (let x = el.x; x < el.x + el.w; x++) if (along(el, x, y) !== gapIndex(el)) out.push([x, y]);
  return out;
}

export const tileSpots = (tiles) => facts(tiles).spots;

const middle = (el) => ({ x: el.x + Math.floor((el.w - 1) / 2), y: el.y + Math.floor((el.h - 1) / 2) });
export function tileEndpoints(tiles) {
  const find = (t) => tiles.els.find((e) => e.t === t);
  const i = find('i'), o = find('o');
  const entrance = i ? middle(i) : { x: 0, y: tiles.h - 1 };
  return { entrance, checkout: o ? middle(o) : entrance };
}

/** Steps from one tile to every other, walking around shelves. Unreachable tiles stay at -1. */
function flood(tiles, a) {
  const f = facts(tiles), key = a.y * tiles.w + a.x;
  if (f.from.has(key)) return f.from.get(key);
  const { w, h } = tiles, steps = new Int16Array(w * h).fill(-1), prev = new Int16Array(w * h).fill(-1);
  const queue = [key];
  steps[key] = 0;
  for (let q = 0; q < queue.length; q++) {
    const at = queue[q], x = at % w, y = (at - x) / w;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const to = (y + dy) * w + x + dx;
      if (f.free(x + dx, y + dy) && steps[to] < 0) { steps[to] = steps[at] + 1; prev[to] = at; queue.push(to); }
    }
  }
  const out = { steps, prev };
  f.from.set(key, out);
  return out;
}

/** Metres on foot between two tiles. A spot that is walled in counts as a long way, not as impossible. */
export function tileDistance(tiles, a, b) {
  const d = flood(tiles, a).steps[b.y * tiles.w + b.x];
  return (d < 0 ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + tiles.w + tiles.h : d) * TILE;
}

/** The tiles walked from a to b, both included. */
export function tilePath(tiles, a, b) {
  const { steps, prev } = flood(tiles, a), w = tiles.w;
  let at = b.y * w + b.x;
  if (steps[at] < 0) return [a, b];
  const path = [];
  for (; at >= 0; at = prev[at]) path.unshift({ x: at % w, y: (at - (at % w)) / w });
  return path;
}

// ---------- Rearranging ----------

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Does the element fit: inside the store and not on top of another one? */
export function fits(tiles, el, index) {
  if (el.w < 1 || el.h < 1 || el.x < 0 || el.y < 0 || el.x + el.w > tiles.w || el.y + el.h > tiles.h) return false;
  return tiles.els.every((other, i) => i === index || !overlaps(el, other));
}

/** Change one element; returns the new map, or null when the change does not fit. */
export function changeElement(tiles, index, change) {
  const el = { ...tiles.els[index], ...change };
  if (!fits(tiles, el, index)) return null;
  return { ...tiles, els: tiles.els.map((e, i) => (i === index ? el : e)) };
}

/** Add an element on the first free place, with the lowest unused numbers. */
export function addElement(tiles, t) {
  if (tiles.els.length >= MAX_ELEMENTS) return null;
  const used = new Set(tiles.els.flatMap((e) => (e.t !== t ? [] : t === 's' ? [e.a, e.b] : [e.n])));
  const next = () => { let n = 1; while (used.has(n)) n++; used.add(n); return n; };
  const more = t === 's' ? { a: next(), b: next() } : t === 'a' ? { n: next() } : {};
  if (Object.values(more).some((n) => n > MAX_NUMBER)) return null;
  const size = { s: { w: 1, h: 3 }, a: { w: 2, h: 2 }, i: { w: 2, h: 1 }, o: { w: 2, h: 1 } }[t];
  for (let y = 0; y < tiles.h; y++) {
    for (let x = 0; x < tiles.w; x++) {
      const el = { t, ...more, x, y, ...size };
      if (fits(tiles, el, -1)) return { ...tiles, els: [...tiles.els, el] };
    }
  }
  return null;
}

export const removeElement = (tiles, index) => ({ ...tiles, els: tiles.els.filter((_, i) => i !== index) });

/** Make the store wider or deeper. Refuses to cut off an element. */
export function resizeStore(tiles, w, h) {
  if (!int(w, MIN_SIDE, MAX_SIDE) || !int(h, MIN_SIDE, MAX_SIDE)) return null;
  return tiles.els.every((e) => e.x + e.w <= w && e.y + e.h <= h) ? { ...tiles, w, h } : null;
}
