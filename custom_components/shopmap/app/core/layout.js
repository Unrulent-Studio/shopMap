// A store is described by things a shopper can see and count: the number of
// aisles, which side the entrance is on, whether the aisles have a gap halfway.
// Spots are named by aisle and depth: "a3-f|m|b" (front/middle/back of aisle 3,
// front being the checkout side) or "w3" (back wall at the end of aisle 3).
//
// layout.sections holds only CONFIRMED positions; everything else falls back to
// the typical-store template, so an unmapped store still gives a usable route.
import { SECTIONS, sectionById, normalize } from './sections.js';
import { chainOf } from './chains.js';
import { cleanTiles, tileDistance, tileEndpoints, tilePath, tileSpots } from './tiles.js';

export const PITCH = 4;   // metres between aisle centres
export const DEPTH = 24;  // metres from front to back corridor
export const MIN_AISLES = 2, MAX_AISLES = 14;
const ZONE_Y = { f: DEPTH / 6, m: DEPTH / 2, b: (DEPTH * 5) / 6 };
const ZONE_LABEL = { f: 'front', m: 'middle', b: 'back' };

export const newLayout = (id, name, extra = {}) => ({
  id, name, aisles: chainOf(name)?.aisles ?? 6, entrance: 'right', checkout: 'opposite', gap: false, sections: {}, products: {}, ...extra,
});

export function parseSlot(slot) {
  const m = /^(?:a(\d+)-([fmb])|w(\d+))$/.exec(slot || '');
  return m && { aisle: Number(m[1] || m[3]), zone: m[2] || 'w' };
}

export function isValidSlot(layout, slot) {
  if (layout.tiles) return tileSpots(layout.tiles).has(slot);
  const p = parseSlot(slot);
  return !!p && p.aisle >= 1 && p.aisle <= layout.aisles;
}

export function allSlots(layout) {
  if (layout.tiles) return [...tileSpots(layout.tiles).keys()];
  const out = [];
  for (let k = 1; k <= layout.aisles; k++) out.push(`a${k}-f`, `a${k}-m`, `a${k}-b`, `w${k}`);
  return out;
}

export function slotLabel(slot, layout) {
  const { aisle, zone } = parseSlot(slot);
  if (layout?.tiles) {
    // A very short shelf is a single spot and needs no "middle".
    const whole = zone === 'm' && !tileSpots(layout.tiles).has(`a${aisle}-f`);
    return zone === 'w' ? `Area ${aisle}` : `Shelf side ${aisle}${whole ? '' : `, ${ZONE_LABEL[zone]}`}`;
  }
  return zone === 'w' ? `Back wall, end of aisle ${aisle}` : `Aisle ${aisle}, ${ZONE_LABEL[zone]}`;
}

/** Where you stand for a spot. On a tile map the point also carries pin: the middle of the spot itself. */
export function slotPoint(slot, layout) {
  if (layout?.tiles) {
    const { stand, pin } = tileSpots(layout.tiles).get(slot);
    return { ...stand, pin };
  }
  const { aisle, zone } = parseSlot(slot);
  return { x: aisle * PITCH, y: zone === 'w' ? DEPTH : ZONE_Y[zone] };
}

export function endpoints(layout) {
  if (layout.tiles) return tileEndpoints(layout.tiles);
  const door = (k) => ({ x: k * PITCH, y: 0 });
  const n = layout.aisles, left = layout.entrance === 'left';
  // Some stores have the checkouts right beside the entrance instead of across the store.
  if (layout.checkout === 'same') return { entrance: door(left ? 1 : n), checkout: door(left ? 2 : n - 1) };
  return { entrance: door(left ? 1 : n), checkout: door(left ? n : 1) };
}

/** A section's value -> its spots. One to three spots, or UNKNOWN ("not where the guess put it"). */
export const UNKNOWN = '?';
export const MAX_SPOTS = 3;
export function parseSlots(value) {
  if (value === UNKNOWN) return [];
  if (typeof value !== 'string') return null;
  const slots = [...new Set(value.split(','))];
  return slots.length <= MAX_SPOTS && slots.every(parseSlot) ? slots : null;
}
const ownSlots = (layout, sectionId) => (parseSlots(layout.sections[sectionId]) || []).filter((s) => isValidSlot(layout, s));

function templateSlot(layout, sectionId) {
  const at = chainOf(layout.name)?.at[sectionId] || sectionById[sectionId].at;
  if (!at) return null;   // no usual place: wait until someone finds it
  const [u, zone] = at;
  const fromLeft = layout.entrance === 'left' ? u : 1 - u;
  const aisle = 1 + Math.round(fromLeft * (layout.aisles - 1));
  return zone === 'w' ? `w${aisle}` : `a${aisle}-${zone}`;
}

export function isConfirmed(layout, sectionId) {
  return ownSlots(layout, sectionId).length > 0;
}

/** How much we know about a section: 2 = confirmed here, 1 = reported by other shoppers, 0 = guess. */
export function trust(layout, sectionId) {
  if (isConfirmed(layout, sectionId) || layout.sections[sectionId] === UNKNOWN) return 2;
  return isValidSlot(layout, layout.shared?.sections?.[sectionId]) ? 1 : 0;
}

/** Every spot a section is at. Empty when the shopper said the guess was wrong and the real place is not known yet. */
export function sectionSlots(layout, sectionId) {
  const t = trust(layout, sectionId);
  if (t === 2) return ownSlots(layout, sectionId);
  // On a rearranged map a guess can point at a shelf that is no longer there.
  return [t === 1 ? layout.shared.sections[sectionId] : templateSlot(layout, sectionId)].filter((s) => isValidSlot(layout, s));
}
export const sectionSlot = (layout, sectionId) => sectionSlots(layout, sectionId)[0] ?? null;

/** Where to find an item: { slot, sure, trust }. slot is null for unknown items. */
export function locate(layout, item) {
  const key = normalize(item.name);
  const own = layout.products[key];
  if (isValidSlot(layout, own)) return { slot: own, sure: true, trust: 2 };
  const known = item.section ? trust(layout, item.section) : 0;
  const shared = layout.shared?.products?.[key];
  if (known < 2 && isValidSlot(layout, shared)) return { slot: shared, sure: false, trust: 1 };
  if (!item.section) return { slot: null, sure: false, trust: 0 };
  const [slot = null, ...also] = sectionSlots(layout, item.section);
  return { slot, sure: known === 2 && !!slot, trust: slot ? known : 0, ...(also.length && { also }) };
}

export function sectionsBySlot(layout) {
  const out = {};
  for (const s of SECTIONS) for (const slot of sectionSlots(layout, s.id)) (out[slot] ??= []).push(s.id);
  return out;
}

/** Walkable polyline between two points: along aisles, across via a corridor. */
export function walk(layout, a, b) {
  if (layout.tiles) return tilePath(layout.tiles, a, b);
  if (a.x === b.x) return [a, b];
  const corridors = layout.gap ? [0, DEPTH / 2, DEPTH] : [0, DEPTH];
  const detour = (y) => Math.abs(a.y - y) + Math.abs(b.y - y);
  const y = corridors.reduce((best, c) => (detour(c) < detour(best) ? c : best));
  return [a, { x: a.x, y }, { x: b.x, y }, b];
}

export function distance(layout, a, b) {
  if (layout.tiles) return tileDistance(layout.tiles, a, b);
  const p = walk(layout, a, b);
  let d = 0;
  for (let i = 1; i < p.length; i++) d += Math.abs(p[i].x - p[i - 1].x) + Math.abs(p[i].y - p[i - 1].y);
  return d;
}

/**
 * What a shopper's "it was actually here" teaches us, as a patch.
 * If the section was only a guess, the whole section moves. If the section is
 * already confirmed, just this product is an exception (feta next to the olives).
 */
export function learnMoved(layout, item, slot) {
  const patch = { products: { [normalize(item.name)]: slot } };
  if (item.section && !isConfirmed(layout, item.section)) patch.sections = { [item.section]: slot };
  return patch;
}

/** Finding an item where the app sent you confirms that section. Null if nothing new. */
export function learnFound(layout, item) {
  const { slot, sure } = locate(layout, item);
  return slot && !sure ? { sections: { [item.section]: slot } } : null;
}

/** Merge a patch; per key the latest write wins. Unknown or malformed data is dropped. */
export function applyPatch(layout, patch) {
  const next = { ...layout, sections: { ...layout.sections }, products: { ...layout.products } };
  if (typeof patch.name === 'string' && patch.name.trim()) next.name = patch.name.trim().slice(0, 120);
  if (Number.isInteger(patch.aisles)) next.aisles = Math.min(MAX_AISLES, Math.max(MIN_AISLES, patch.aisles));
  if (patch.entrance === 'left' || patch.entrance === 'right') next.entrance = patch.entrance;
  if (typeof patch.gap === 'boolean') next.gap = patch.gap;
  if (patch.checkout === 'same' || patch.checkout === 'opposite') next.checkout = patch.checkout;
  if (patch.tiles === null) delete next.tiles;
  else if (patch.tiles !== undefined && cleanTiles(patch.tiles)) next.tiles = cleanTiles(patch.tiles);
  // A map drawn with an older version of the editor is brought up to date, or dropped if it cannot be.
  if (next.tiles?.els?.some?.((e) => e.t !== 'a' && e.t !== 'i' && e.t !== 'o' && e.z === undefined)) next.tiles = cleanTiles(next.tiles);
  if ('tiles' in next && !cleanTiles(next.tiles)) delete next.tiles;
  if (Number.isFinite(patch.lat) && Number.isFinite(patch.lon)) { next.lat = patch.lat; next.lon = patch.lon; }
  for (const field of ['sections', 'products']) {
    for (const [key, slot] of Object.entries(patch[field] || {})) {
      if (field === 'sections' ? !Object.hasOwn(sectionById, key) : key !== normalize(key) || !key || key.length > 100) continue;
      if (slot === null) delete next[field][key];
      else if (field === 'sections' ? parseSlots(slot) : parseSlot(slot)) next[field][key] = slot;
    }
  }
  return next;
}

/** Combine two patches so they can wait offline as one. */
export function mergePatches(a = {}, b = {}) {
  return { ...a, ...b, sections: { ...a.sections, ...b.sections }, products: { ...a.products, ...b.products } };
}
