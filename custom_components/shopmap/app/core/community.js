// Community store maps live as plain files in the public repository. Reading
// them needs no server. Writing goes through a GitHub issue that a workflow
// validates and merges (see tools/merge-contribution.mjs).
import { applyPatch, isConfirmed, newLayout, parseSlot, sectionSlot } from './layout.js';
import { classify, normalize, sectionById } from './sections.js';

export const REPO = 'Unrulent-Studio/shopMap';
// jsDelivr is a free CDN made for files on GitHub; GitHub's own raw host is the fallback
// because it limits how often one address may ask.
export const DATA_URLS = [
  `https://cdn.jsdelivr.net/gh/${REPO}@main/community/stores/`,
  `https://raw.githubusercontent.com/${REPO}/main/community/stores/`,
];
export const TITLE = 'Store map: ';
// One-tap sharing without a GitHub account goes through a small relay (see relay/).
// Empty means: not set up, share with a GitHub account instead.
export const RELAY_URL = 'https://shopmap-relay.unrulent.com/';
const FRESH_DAYS = 180;
// Product names in these sections can say something about a person, so they are never shared.
const PRIVATE_SECTIONS = new Set(['hygiene', 'health', 'cosmetics', 'baby']);

/** Only stores with an OpenStreetMap id can be shared: the id is how others find the map. */
export const isShareable = (id) => /^(node|way|relation)-\d{1,15}$/.test(id || '');

/** Exactly what leaves the device when someone shares a store. */
export function contribution(layout) {
  const sections = {}, products = {};
  // One spot per section is shared: the first one the shopper confirmed.
  for (const id of Object.keys(layout.sections)) if (isConfirmed(layout, id)) sections[id] = sectionSlot(layout, id);
  for (const [key, slot] of Object.entries(layout.products)) {
    // Only words from the built-in dictionary: free text never leaves the device.
    const section = classify(key);
    if (section && !PRIVATE_SECTIONS.has(section) && key.length <= 40 && parseSlot(slot)) products[key] = slot;
  }
  const out = { v: 1, id: layout.id, name: layout.name, aisles: layout.aisles, entrance: layout.entrance, gap: layout.gap, sections, products };
  if (layout.checkout === 'same') out.checkout = 'same';
  if (Number.isFinite(layout.lat) && Number.isFinite(layout.lon)) Object.assign(out, { lat: +layout.lat.toFixed(5), lon: +layout.lon.toFixed(5) });
  return out;
}

export function shareUrl(layout) {
  const body = `Shared from the shopMap app. Please leave the block below unchanged.\n\n\`\`\`json\n${JSON.stringify(contribution(layout))}\n\`\`\`\n`;
  return `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(TITLE + layout.name)}&body=${encodeURIComponent(body)}`;
}

/** Issue text -> validated contribution. Throws an Error with a message fit for the contributor. */
export function parseContribution(text) {
  const m = /```json\s*([\s\S]{1,20000}?)```/.exec(text || '');
  if (!m) throw new Error('No map data found. Please use the Share button in the app.');
  let c;
  try { c = JSON.parse(m[1]); } catch { throw new Error('The map data is damaged. Please share again from the app.'); }
  if (!c || typeof c !== 'object' || c.v !== 1 || !isShareable(c.id)) throw new Error('This map has no valid store id.');
  // applyPatch drops everything that is not a known section, a normalized product name or a real spot.
  const clean = applyPatch(newLayout(c.id, 'Supermarket'), c);
  for (const key of Object.keys(clean.products)) {
    const section = classify(key);
    if (!section || PRIVATE_SECTIONS.has(section) || key.length > 40) delete clean.products[key];
  }
  for (const field of ['sections', 'products']) {
    for (const [key, slot] of Object.entries(clean[field])) if (!(parseSlot(slot)?.aisle <= clean.aisles)) delete clean[field][key];
  }
  if (!Object.keys(clean.sections).length && !Object.keys(clean.products).length) throw new Error('This map has no confirmed places yet.');
  // Set by the relay for people who share without a GitHub account.
  if (/^[0-9a-f]{12}$/.test(c.who)) clean.who = c.who;
  clean.name = clean.name.replace(/[^\p{L}\p{N} .,&'()+/-]/gu, '').trim().slice(0, 60) || 'Supermarket';
  return clean;
}

const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

/**
 * Add one person's map to a store file. Each person has one vote per section
 * and product; the place most people reported recently wins, so a store that
 * rearranges its shelves is corrected by the next few visitors.
 */
export function mergeContribution(file, c, who, today) {
  const out = file ? structuredClone(file) : { id: c.id, votes: { sections: {}, products: {} } };
  Object.assign(out, { name: file?.name || c.name, aisles: c.aisles, entrance: c.entrance, gap: c.gap, checkout: c.checkout === 'same' ? 'same' : undefined, updated: today });
  if (c.lat !== undefined && out.lat === undefined) Object.assign(out, { lat: c.lat, lon: c.lon });
  for (const field of ['sections', 'products']) {
    const votes = out.votes[field] ??= {};
    for (const [key, slot] of Object.entries(c[field])) {
      const slots = votes[key] ??= {};
      for (const [s, v] of Object.entries(slots)) {
        v.u = v.u.filter((u) => u !== who);
        if (!v.u.length) delete slots[s];
      }
      (slots[slot] ??= { u: [], t: today }).u.push(who);
      slots[slot].t = today;
    }
    out[field] = {};
    for (const [key, slots] of Object.entries(votes)) {
      const valid = Object.entries(slots).filter(([s]) => parseSlot(s).aisle <= out.aisles);
      const fresh = valid.filter(([, v]) => daysBetween(v.t, today) <= FRESH_DAYS);
      const [best] = (fresh.length ? fresh : valid).sort(([, a], [, b]) => b.u.length - a.u.length || b.t.localeCompare(a.t));
      if (best) out[field][key] = best[0];
    }
  }
  return out;
}

/** A downloaded store file -> the part the app uses, with anything unexpected dropped. */
export function fromCommunity(file) {
  const { aisles, entrance, gap, checkout = 'opposite', sections, products } = applyPatch(newLayout('x', 'x'), file || {});
  for (const key of Object.keys(sections)) if (!sectionById[key] || !parseSlot(sections[key])) delete sections[key];
  for (const key of Object.keys(products)) if (key !== normalize(key)) delete products[key];
  return { aisles, entrance, gap, checkout, sections, products };
}
