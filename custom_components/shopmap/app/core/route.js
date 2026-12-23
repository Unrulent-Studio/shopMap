// Ordering the stops.
//
// Cost of a route = metres walked + cold * (metres each cold stop's goods spend
// in the cart). A step of d metres therefore costs d * (1 + cold * load), where
// load is the summed coldness of what has been picked so far. That depends only
// on WHICH stops were visited, not their order, so the Held-Karp dynamic
// programme still finds the true optimum. Big lists fall back to local search.
import { distance, endpoints, isValidSlot, locate, slotPoint } from './layout.js';
import { sectionById } from './sections.js';

export const COLD_LEVELS = { off: 0, normal: 1, strict: 25 };
const EXACT_LIMIT = 13;

/** legs[i][j]: metres between stops; start[i]; end[i]; weight[i]: coldness. */
export function solve({ legs, start, end, weight, cold = 1, load = 0 }) {
  const n = start.length;
  if (n === 0) return [];
  return n <= EXACT_LIMIT ? exact() : search();

  function exact() {
    const full = 1 << n;
    const cost = new Float64Array(full * n).fill(Infinity);
    const prev = new Int8Array(full * n).fill(-1);
    const factor = new Float64Array(full);
    for (let set = 0; set < full; set++) {
      let w = load;
      for (let i = 0; i < n; i++) if (set & (1 << i)) w += weight[i];
      factor[set] = 1 + cold * w;
    }
    for (let i = 0; i < n; i++) cost[(1 << i) * n + i] = start[i] * factor[0];
    for (let set = 1; set < full; set++) {
      for (let i = 0; i < n; i++) {
        const here = cost[set * n + i];
        if (here === Infinity) continue;
        for (let j = 0; j < n; j++) {
          if (set & (1 << j)) continue;
          const at = (set | (1 << j)) * n + j;
          const c = here + legs[i][j] * factor[set];
          if (c < cost[at]) { cost[at] = c; prev[at] = i; }
        }
      }
    }
    let set = full - 1, last = 0, best = Infinity;
    for (let i = 0; i < n; i++) {
      const c = cost[set * n + i] + end[i] * factor[set];
      if (c < best) { best = c; last = i; }
    }
    const order = [];
    while (last >= 0) {
      order.unshift(last);
      const before = prev[set * n + last];
      set &= ~(1 << last);
      last = before;
    }
    return order;
  }

  function costOf(order) {
    let w = load, c = start[order[0]] * (1 + cold * w);
    for (let k = 0; k < n; k++) {
      w += weight[order[k]];
      c += (k + 1 < n ? legs[order[k]][order[k + 1]] : end[order[k]]) * (1 + cold * w);
    }
    return c;
  }

  // Nearest neighbour from every possible first stop, with and without holding
  // back cold goods, each improved by moving and reversing runs of stops.
  function search() {
    let best = null, bestCost = Infinity;
    for (let first = 0; first < n; first++) {
      for (const holdCold of [false, true]) {
        const order = improve(greedy(first, holdCold));
        const c = costOf(order);
        if (c < bestCost) { best = order; bestCost = c; }
      }
    }
    return best;
  }

  function greedy(first, holdCold) {
    const order = [first], left = new Set(start.keys());
    left.delete(first);
    while (left.size) {
      const at = order[order.length - 1];
      let pick = -1, score = Infinity;
      for (const j of left) {
        const s = legs[at][j] + (holdCold ? weight[j] * 1000 : 0);
        if (s < score) { score = s; pick = j; }
      }
      order.push(pick);
      left.delete(pick);
    }
    return order;
  }

  function improve(order) {
    let c = costOf(order), better = true;
    while (better) {
      better = false;
      for (let i = 0; i < n; i++) {
        for (let len = 1; i + len <= n; len++) {
          const run = order.slice(i, i + len);
          const rest = [...order.slice(0, i), ...order.slice(i + len)];
          const flipped = run.slice().reverse();
          const tries = [[...order.slice(0, i), ...flipped, ...order.slice(i + len)]];
          if (len <= 3) {
            for (let p = 0; p <= rest.length; p++) {
              tries.push([...rest.slice(0, p), ...run, ...rest.slice(p)], [...rest.slice(0, p), ...flipped, ...rest.slice(p)]);
            }
          }
          for (const t of tries) {
            const tc = costOf(t);
            if (tc < c - 1e-9) { order = t; c = tc; better = true; }
          }
        }
      }
    }
    return order;
  }
}

const itemCold = (item) => (item.section ? sectionById[item.section].cold : 0);

/**
 * Plan the walk for the open items.
 * from: spot of the last pick (defaults to the entrance); load: coldness already in the cart.
 * Returns { stops: [{ slot, items, also (other spots worth a look), sure, point }], unknown: [items], metres }.
 */
export function planRoute(layout, items, { cold = 'normal', from = null, load = 0 } = {}) {
  const bySlot = new Map(), unknown = [];
  for (const item of items) {
    const { slot, sure, trust, also = [] } = locate(layout, item);
    if (!slot) { unknown.push(item); continue; }
    if (!bySlot.has(slot)) bySlot.set(slot, { slot, items: [], also: [], sure: true, trust: 2, cold: 0, point: slotPoint(slot, layout) });
    const stop = bySlot.get(slot);
    stop.items.push(item);
    for (const s of also) if (!stop.also.includes(s)) stop.also.push(s);
    stop.sure &&= sure;
    stop.trust = Math.min(stop.trust, trust);
    stop.cold = Math.max(stop.cold, itemCold(item));
  }
  for (const stop of bySlot.values()) stop.items.sort((a, b) => itemCold(a) - itemCold(b));
  const ends = endpoints(layout);
  const begin = from && isValidSlot(layout, from) ? slotPoint(from, layout) : ends.entrance;
  // Still standing at a spot with open items: finish it before walking on.
  const here = from && bySlot.get(from);
  if (here) bySlot.delete(from);

  const stops = [...bySlot.values()];
  const d = (a, b) => distance(layout, a, b);
  const order = solve({
    legs: stops.map((a) => stops.map((b) => d(a.point, b.point))),
    start: stops.map((s) => d(begin, s.point)),
    end: stops.map((s) => d(s.point, ends.checkout)),
    weight: stops.map((s) => s.cold),
    cold: COLD_LEVELS[cold], load,
  });
  const sorted = [...(here ? [here] : []), ...order.map((i) => stops[i])];
  let metres = 0, at = begin;
  for (const s of [...sorted.map((s) => s.point), ends.checkout]) { metres += d(at, s); at = s; }
  return { stops: sorted, unknown, metres: Math.round(metres), begin, checkout: ends.checkout };
}
