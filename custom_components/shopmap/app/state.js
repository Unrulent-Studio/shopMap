// Everything lives in localStorage so the app works without reception.
// Changes meant for the server wait in `pending` until it can be reached.
import { applyPatch, mergePatches, newLayout } from './core/layout.js';
import { classify, normalize, sectionById } from './core/sections.js';
import { DATA_URLS, RELAY_URL, contribution, fromCommunity, isShareable } from './core/community.js';

const KEY = 'shopmap';
const defaults = {
  items: [],          // { id, name, qty, section, done, uid? } - uid set for Home Assistant items
  corrections: {},    // normalized item name -> section, from the user's own fixes
  stores: {},         // id -> layout
  storeId: null,
  trip: null,         // { from, load, slots: [visited] }
  cold: 'normal',
  autoShare: false,   // send confirmed spots to the community after each trip
  device: '',         // random id so that one device counts once per store
  community: true,    // look up maps other shoppers shared
  shared: {},         // store id -> { sections, products } from the community
  custom: {},         // store id -> true once the user set aisles or entrance themselves
  token: '',
  pending: { stores: {}, ticks: {} },
};

function read() {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return structuredClone(defaults); }
}
export const state = read();
// A map drawn with an older version of the tile editor goes back to the simple aisle map.
for (const [id, layout] of Object.entries(state.stores)) if (layout.tiles) state.stores[id] = applyPatch(layout, {});
export const save = () => localStorage.setItem(KEY, JSON.stringify(state));
export const online = { server: false, homeAssistant: false, inbox: false, needsToken: false };

// Opened from Home Assistant's sidebar, the app uses that signed-in session instead of a token.
function homeAssistant() {
  try { return window.parent !== window ? window.parent.document.querySelector('home-assistant')?.hass?.auth ?? null : null; } catch { return null; }
}
const API = homeAssistant() ? '/api/shopmap/' : 'api/';
async function accessToken() {
  const auth = homeAssistant();
  if (!auth) return state.token;
  if (auth.expired) await auth.refreshAccessToken();
  return auth.accessToken;
}

export function store() {
  const s = state.stores[state.storeId];
  return s ? { ...s, shared: state.community ? state.shared[s.id] : undefined } : null;
}
export const openItems = () => state.items.filter((i) => !i.done);

export function addItems(entries) {
  let added = 0;
  for (const { name, qty = '', uid } of entries) {
    const key = normalize(name);
    if (!key || state.items.some((i) => !i.done && (uid ? i.uid === uid : normalize(i.name) === key))) continue;
    // A Home Assistant item the user ticked but that is still syncing must not come back.
    if (uid && uid in state.pending.ticks) continue;
    const known = state.corrections[key];
    state.items.push({ id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, name, qty, uid, done: false, section: sectionById[known] ? known : classify(name) });
    added++;
  }
  save();
  return added;
}

export function setSection(item, section) {
  state.corrections[normalize(item.name)] = section;
  item.section = section;
  save();
}

export function setDone(item, done) {
  item.done = done;
  if (item.uid) { state.pending.ticks[item.uid] = done; sync(); }
  save();
}

export function chooseStore(place) {
  if (!state.stores[place.id]) {
    const { id, name, lat, lon } = place;
    state.stores[id] = newLayout(id, name, { lat, lon });
    state.pending.stores[id] = mergePatches({ name, lat, lon, aisles: state.stores[id].aisles }, state.pending.stores[id]);
  }
  state.storeId = place.id;
  state.trip = null;
  save();
}

/** Turn a store that was added by name into the real one, keeping everything learned. */
export function linkStore(place) {
  const { shared, ...old } = store();
  const { id, name, lat, lon } = place;
  const { aisles, entrance, checkout, gap } = old;
  const sections = { ...state.stores[id]?.sections, ...old.sections }, products = { ...state.stores[id]?.products, ...old.products };
  state.stores[id] = { ...old, id, name, lat, lon, sections, products };
  state.pending.stores[id] = mergePatches(state.pending.stores[id], { name, lat, lon, aisles, entrance, checkout, gap, sections, products });
  state.custom[id] = true;
  for (const key of ['stores', 'custom', 'shared']) delete state[key][old.id];
  delete state.pending.stores[old.id];
  state.storeId = id;
  save();
  sync();
}

export function patchStore(patch) {
  const id = state.storeId;
  state.stores[id] = applyPatch(state.stores[id], patch);
  state.pending.stores[id] = mergePatches(state.pending.stores[id], patch);
  save();
  sync();
}

export async function api(method, path, body) {
  const token = await accessToken();
  const res = await fetch(API + path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw Object.assign(new Error(data?.error || `Server answered ${res.status}`), { status: res.status });
  return data;
}

export async function connect() {
  try {
    const status = await api('GET', 'status');
    Object.assign(online, { server: true, needsToken: false, homeAssistant: status.homeAssistant, inbox: status.inbox !== false });
  } catch (e) {
    Object.assign(online, { server: false, needsToken: e.status === 401, homeAssistant: false, inbox: false });
  }
  return online.server;
}

let syncing = null, again = false;
/** Push waiting changes. Safe to call any time; calls during a run trigger one more. */
export function sync() {
  if (!online.server) return Promise.resolve();
  if (syncing) { again = true; return syncing; }
  syncing = push().catch(() => {}).finally(() => { syncing = null; if (again) { again = false; sync(); } });
  return syncing;
}

async function push() {
  for (const [id, patch] of Object.entries(state.pending.stores)) {
    delete state.pending.stores[id];
    try {
      const merged = await api('PATCH', `stores/${id}`, patch);
      // Edits made while we were waiting go on top of what the server sent.
      state.stores[id] = applyPatch(merged, state.pending.stores[id] || {});
    } catch (e) {
      state.pending.stores[id] = mergePatches(patch, state.pending.stores[id]);
      save();
      throw e;
    }
    save();
  }
  if (!online.homeAssistant) return;
  for (const [uid, done] of Object.entries(state.pending.ticks)) {
    await api('POST', 'ha/complete', { uid, done });
    if (state.pending.ticks[uid] === done) delete state.pending.ticks[uid];
    save();
  }
}

/** Fetch what others learned about the current store. */
export async function pullStore() {
  const id = state.storeId;
  if (!online.server || !id) return;
  try {
    const remote = await api('GET', `stores/${id}`);
    state.stores[id] = applyPatch(remote, state.pending.stores[id] || {});
    save();
  } catch (e) { if (e.status !== 404) throw e; }
}

/** Look up what other shoppers shared about the current store. Returns true if a map was found. */
export async function pullCommunity() {
  const id = state.storeId;
  if (!state.community || !isShareable(id)) return false;
  let res = null;
  for (const base of DATA_URLS) {
    res = await fetch(`${base}${id}.json`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (res && (res.ok || res.status === 404)) break;
  }
  if (!res?.ok) return false;
  const { sections, products, ...shape } = fromCommunity(await res.json());
  if (!state.stores[id]) return false;
  state.shared[id] = { sections, products };
  save();
  const mine = state.stores[id];
  const differs = Object.keys(shape).some((k) => mine[k] !== shape[k]);
  if (!state.custom[id] && !mine.tiles && differs && state.storeId === id) patchStore(shape);
  return true;
}

/** Send this store's confirmed spots to the community through the relay. No account needed. */
export async function shareStore(layout) {
  state.device ||= [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  save();
  const res = await fetch(RELAY_URL, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ device: state.device, map: contribution(layout) }), signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'Sharing did not work. Please try again later.');
}

/** Collect lists sent by Shortcuts, webhooks and Home Assistant. Returns how many items are new. */
export async function pullLists(parseList) {
  if (!online.server) return 0;
  let added = 0;
  for (const entry of online.inbox ? await api('GET', 'inbox') : []) {
    added += addItems(parseList(entry.text));
    await api('DELETE', `inbox/${entry.id}`);
  }
  if (online.homeAssistant) {
    await sync();
    const remote = await api('GET', 'ha/items');
    const uids = new Set(remote.map((r) => r.uid));
    state.items = state.items.filter((i) => !i.uid || i.done || uids.has(i.uid));
    added += addItems(remote.map((r) => {
      const [parsed] = parseList(r.name.replace(/[,;]/g, ' '));
      return { uid: r.uid, name: parsed?.name || r.name, qty: r.note || parsed?.qty || '' };
    }));
  }
  save();
  return added;
}
