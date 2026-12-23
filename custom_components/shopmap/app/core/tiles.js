// A store drawn on a grid of tiles, for stores that are not a plain row of aisles.
//
// layout.tiles = { w, h, els: [{ t, n, x, y, w, h, gap }] }. Kinds of element (t):
//   's' shelf  - only an obstacle: you walk around it. gap: a passage through its middle.
//   'l' aisle  - the walkway where you stand. Numbered n; its front, middle and
//                back are the spots a{n}-f|m|b, exactly as on the simple aisle map.
//   'a' area   - numbered n; one spot, w{n} (a counter, the bakery, the produce
//                corner). You can walk through it.
//   'i' entrance, 'o' checkout.
// Spots keep the names of the simple aisle map, so everything learned about a
// store stays valid when its map is rearranged.
export const TILE = 1.4;          // metres
export const MIN_SIDE = 5, MAX_SIDE = 48, MAX_ELEMENTS = 100, MAX_NUMBER = 60;
const KINDS = new Set(['s', 'l', 'a', 'i', 'o']);
const NUMBERED = new Set(['l', 'a']);
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Check a tile map from outside; returns a clean copy, or null if it is not one. */
export function cleanTiles(raw) {
  if (!raw || typeof raw !== 'object' || !int(raw.w, MIN_SIDE, MAX_SIDE) || !int(raw.h, MIN_SIDE, MAX_SIDE)) return null;
  if (!Array.isArray(raw.els) || raw.els.length > MAX_ELEMENTS) return null;
  const els = [], seen = new Set();
  for (const e of raw.els) {
    if (!e || !KINDS.has(e.t) || !int(e.x, 0, raw.w - 1) || !int(e.y, 0, raw.h - 1) || !int(e.w, 1, raw.w - e.x) || !int(e.h, 1, raw.h - e.y)) return null;
    const el = { t: e.t, x: e.x, y: e.y, w: e.w, h: e.h };
    if (NUMBERED.has(e.t)) {
      if (!int(e.n, 1, MAX_NUMBER) || seen.has(e.t + e.n)) return null;
      seen.add(e.t + e.n);
      el.n = e.n;
    } else if (e.n !== undefined) return null;   // a map from before aisles carried the spots
    if (e.t === 's' && e.gap === true) el.gap = true;
    els.push(el);
  }
  return { w: raw.w, h: raw.h, els };
}

/** The simple aisle map as tiles: shelves one tile thick, aisles two tiles wide. */
export function fromAisles({ aisles, entrance, checkout, gap }) {
  const els = [], at = (k) => 3 * (k - 1) + 1;
  for (let k = 0; k <= aisles; k++) els.push({ t: 's', x: 3 * k, y: 3, w: 1, h: 9, ...(gap && k > 0 && k < aisles && { gap: true }) });
  for (let k = 1; k <= aisles; k++) els.push({ t: 'l', n: k, x: at(k), y: 3, w: 2, h: 9 }, { t: 'a', n: k, x: at(k), y: 0, w: 2, h: 1 });
  const left = entrance === 'left';
  els.push({ t: 'i', x: at(left ? 1 : aisles), y: 13, w: 2, h: 1 });
  els.push({ t: 'o', x: at(checkout === 'same' ? (left ? 2 : aisles - 1) : left ? aisles : 1), y: 13, w: 2, h: 1 });
  return { w: 3 * aisles + 1, h: 14, els };
}

const ZONES = { 1: ['m'], 2: ['f', 'b'] };
const zonesOf = (el) => ZONES[Math.max(el.w, el.h)] || ['f', 'm', 'b'];
const upright = (el) => el.h >= el.w;
const gapIndex = (el) => (el.gap && Math.max(el.w, el.h) >= 3 ? Math.floor(Math.max(el.w, el.h) / 2) : -1);
const along = (el, x, y) => (upright(el) ? el.y + el.h - 1 - y : x - el.x);

/** The tiles of one spot, as [x, y] pairs. The front of an upright aisle is its lower end. */
function spotTiles(el, zone) {
  const all = [];
  for (let y = el.y; y < el.y + el.h; y++) for (let x = el.x; x < el.x + el.w; x++) all.push([x, y]);
  if (el.t === 'a') return all;
  const len = Math.max(el.w, el.h), zones = zonesOf(el), part = zones.indexOf(zone);
  return all.filter(([x, y]) => Math.min(zones.length - 1, Math.floor((along(el, x, y) * zones.length) / len)) === part);
}

const cache = new WeakMap();
/** Everything derived from a tile map, worked out once per map. */
function facts(tiles) {
  if (cache.has(tiles)) return cache.get(tiles);
  const { w, h, els } = tiles;
  const blocked = new Uint8Array(w * h);
  for (const el of els) {
    if (el.t !== 's') continue;
    for (let y = el.y; y < el.y + el.h; y++) for (let x = el.x; x < el.x + el.w; x++) if (along(el, x, y) !== gapIndex(el)) blocked[y * w + x] = 1;
  }
  const free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !blocked[y * w + x];
  const spots = new Map();
  for (const el of els) {
    if (!NUMBERED.has(el.t)) continue;
    for (const zone of el.t === 'a' ? ['w'] : zonesOf(el)) {
      const cells = spotTiles(el, zone);
      const cx = cells.reduce((s, c) => s + c[0], 0) / cells.length, cy = cells.reduce((s, c) => s + c[1], 0) / cells.length;
      // You stand in the spot itself, on the tile nearest its middle.
      const [x, y] = cells.reduce((best, c) => (Math.hypot(c[0] - cx, c[1] - cy) < Math.hypot(best[0] - cx, best[1] - cy) ? c : best));
      spots.set(el.t === 'a' ? `w${el.n}` : `a${el.n}-${zone}`, { el, cells, stand: { x, y }, pin: { x: cx, y: cy } });
    }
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

/** Add an element on the first free place; aisles and areas get the lowest unused number. */
export function addElement(tiles, t) {
  if (tiles.els.length >= MAX_ELEMENTS) return null;
  const used = new Set(tiles.els.filter((e) => e.t === t).map((e) => e.n));
  let n = 1;
  while (used.has(n)) n++;
  if (NUMBERED.has(t) && n > MAX_NUMBER) return null;
  const size = { s: { w: 1, h: 3 }, l: { w: 2, h: 3 }, a: { w: 2, h: 2 }, i: { w: 2, h: 1 }, o: { w: 2, h: 1 } }[t];
  for (let y = 0; y < tiles.h; y++) {
    for (let x = 0; x < tiles.w; x++) {
      const el = { t, ...(NUMBERED.has(t) ? { n } : {}), x, y, ...size };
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
