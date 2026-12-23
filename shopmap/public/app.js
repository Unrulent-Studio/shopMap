import { SECTIONS, sectionById } from './core/sections.js';
import { parseList } from './core/parse.js';
import { MAX_AISLES, MIN_AISLES, isConfirmed, learnFound, learnMoved, sectionSlot, slotLabel, trust } from './core/layout.js';
import { RELAY_URL, contribution, isShareable, shareUrl } from './core/community.js';
import { chainOf } from './core/chains.js';
import { planRoute } from './core/route.js';
import { geocode, nearbyStores } from './core/places.js';
import { addItems, chooseStore, connect, online, openItems, patchStore, pullCommunity, pullLists, pullStore, save, shareStore, setDone, setSection, state, store, sync } from './state.js';
import { drawMap } from './map.js';

const $ = (id) => document.getElementById(id);
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

let tab = state.trip ? 'go' : 'list';
let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  $('toast').replaceChildren(text, undo ? h('button', { onclick: () => { undo(); $('toast').classList.remove('show'); } }, 'Undo') : '');
  $('toast').classList.add('show');
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 5000);
}

function openSheet(title, ...content) {
  $('sheet').replaceChildren(
    h('header', {}, h('h2', { id: 'sheet-title' }, title), h('button', { class: 'close', 'aria-label': 'Close', onclick: closeSheet }, '✕')),
    ...content.flat().filter(Boolean),
  );
  if (!$('sheet').open) $('sheet').showModal();
}
function closeSheet() { $('sheet').close(); }
$('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) closeSheet(); });

function render() {
  $('view').replaceChildren(...{ list: listView, store: storeView, go: goView }[tab]().flat().filter(Boolean));
  $('tabs').replaceChildren(...[['list', 'List'], ['go', 'Route'], ['store', 'Store']].map(([id, label]) =>
    h('button', { 'aria-current': tab === id ? 'page' : null, onclick: () => (id === 'go' ? startRoute() : show(id)) }, label)));
}
function show(id) { tab = id; render(); window.scrollTo(0, 0); }

// ---------- List ----------

function listView() {
  const input = h('input', { id: 'add', placeholder: 'Add items, e.g. 2 milk, bread', 'aria-label': 'Add items', enterkeyhint: 'done', autocomplete: 'off' });
  const form = h('form', { class: 'add', onsubmit: (e) => {
    e.preventDefault();
    if (!addItems(parseList(input.value)) && input.value.trim()) toast('Already on your list');
    render();
    $('add').focus();
  } }, input, h('button', {}, 'Add'));
  const open = openItems(), done = state.items.filter((i) => i.done);
  return [
    h('header', { class: 'top' }, h('h1', {}, 'Shopping list'), h('button', { class: 'quiet', onclick: importSheet }, 'Import')),
    form,
    open.length ? h('ul', { class: 'items' }, open.map(listRow))
      : h('p', { class: 'empty' }, 'Nothing on the list yet. Type items above, or import them from Notes or Home Assistant.'),
    done.length > 0 && [
      h('div', { class: 'row-head' }, h('h2', {}, 'In the cart'), h('button', { class: 'quiet', onclick: () => {
        const before = state.items;
        state.items = open;
        save(); render();
        toast(`Cleared ${plural(done.length, 'item')}`, () => { state.items = before; save(); render(); });
      } }, 'Clear')),
      h('ul', { class: 'items done' }, done.map(listRow)),
    ],
    open.length > 0 && h('div', { class: 'dock' }, h('button', { class: 'primary', onclick: startRoute }, 'Calculate route')),
  ];
}

function listRow(item) {
  const section = sectionById[item.section];
  return h('li', {},
    h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: item.done, onchange: (e) => { setDone(item, e.target.checked); render(); } }),
      h('span', { class: 'name' }, item.name), item.qty && h('span', { class: 'qty' }, item.qty)),
    h('button', { class: `section${section ? '' : ' unknown'}`, 'aria-label': `Section of ${item.name}: ${section?.label || 'unknown'}. Change`, onclick: () => sectionSheet(item) },
      section ? `${section.icon} ${section.label}` : 'Choose section'),
    h('button', { class: 'remove', 'aria-label': `Remove ${item.name}`, onclick: () => {
      const before = state.items;
      state.items = state.items.filter((i) => i !== item);
      save(); render();
      toast(`Removed ${item.name}`, () => { state.items = before; save(); render(); });
    } }, '✕'));
}

function sectionSheet(item) {
  openSheet(`Where does “${item.name}” belong?`, h('div', { class: 'choices' }, SECTIONS.map((s) =>
    h('button', { 'aria-pressed': String(item.section === s.id), onclick: () => { setSection(item, s.id); closeSheet(); render(); } }, `${s.icon} ${s.label}`))));
}

function importSheet() {
  const area = h('textarea', { rows: 7, placeholder: 'Milk\n2x bread\n500 g pasta', 'aria-label': 'List to import' });
  const token = h('input', { type: 'password', value: state.token, 'aria-label': 'Access token', autocomplete: 'off' });
  openSheet('Import a list',
    h('p', {}, 'Paste from Notes, a chat or anywhere else, one item per line. Ticked lines are skipped.'),
    area,
    h('button', { class: 'primary', onclick: () => {
      const n = addItems(parseList(area.value));
      closeSheet(); render(); toast(`Added ${plural(n, 'item')}`);
    } }, 'Add to list'),
    online.server && h('button', { class: 'secondary', onclick: async () => {
      try { const n = await pullLists(parseList); closeSheet(); render(); toast(n ? `Added ${plural(n, 'item')}` : 'No new items'); }
      catch (e) { toast(e.message); }
    } }, online.homeAssistant ? 'Sync with Home Assistant' : 'Check for received lists'),
    (online.needsToken || state.token) && h('form', { class: 'add', onsubmit: async (e) => {
      e.preventDefault();
      state.token = token.value.trim(); save();
      const ok = await connect();
      if (ok) refresh();
      toast(ok ? 'Connected to your server' : 'The server did not accept this token');
      closeSheet();
    } }, token, h('button', {}, 'Save token')));
}

// ---------- Finding the store ----------

function startRoute() {
  if (!store() || (openItems().length && !state.trip)) return findSheet(beginTrip);
  show('go');
}
function beginTrip() {
  state.trip = openItems().length ? { from: null, load: 0, slots: [] } : null;
  save(); show('go');
  Promise.allSettled([pullStore(), pullCommunity()]).then(() => tab === 'go' && !$('sheet').open && render());
}

function findSheet(then) {
  const results = h('div', { class: 'results', 'aria-live': 'polite' });
  const pick = (place) => { if (place.id !== state.storeId || !store()) chooseStore(place); closeSheet(); then(); };
  const row = (p, note) => h('button', { onclick: () => pick(p) }, h('strong', {}, p.name), h('span', {}, note));
  const known = Object.values(state.stores).sort((a, b) => (b.id === state.storeId) - (a.id === state.storeId));

  async function search(getPosition, radius) {
    results.replaceChildren(h('p', {}, 'Looking for supermarkets…'));
    try {
      const pos = await getPosition();
      if (!pos) throw new Error('That address was not found. Try adding the city.');
      const found = await nearbyStores(pos, radius);
      if (!found.length) throw new Error('No supermarket found nearby. You can add it by name below.');
      results.replaceChildren(...found.map((p) => row(p, [p.address, p.metres < 1000 ? `${p.metres} m` : `${(p.metres / 1000).toFixed(1)} km`].filter(Boolean).join(' · '))));
    } catch (e) {
      results.replaceChildren(h('p', { class: 'error' }, e instanceof TypeError ? 'The map service could not be reached. Pick a known store or add one by name.' : e.message));
    }
  }
  const locateMe = () => new Promise((ok, fail) => {
    if (!navigator.geolocation) return fail(new Error('This browser has no location. Enter an address instead.'));
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => fail(new Error('Your location is not available. Enter an address instead.')), { timeout: 10000, maximumAge: 60000, enableHighAccuracy: true });
  });
  const address = h('input', { placeholder: 'Address, or a Google Maps link', 'aria-label': 'Address or Google Maps link' });
  const name = h('input', { placeholder: 'Store name', 'aria-label': 'Store name' });

  openSheet('Which supermarket?',
    known.length > 0 && h('div', { class: 'results' }, known.map((s) => row(s, s.id === state.storeId ? 'Last used' : 'Known store'))),
    h('button', { class: 'secondary', onclick: () => search(locateMe, 1000) }, 'Use my location'),
    h('form', { class: 'add', onsubmit: (e) => { e.preventDefault(); if (address.value.trim()) search(() => geocode(address.value), 1500); } }, address, h('button', {}, 'Search')),
    results,
    h('details', {}, h('summary', {}, 'My store is not listed'),
      h('form', { class: 'add', onsubmit: (e) => {
        e.preventDefault();
        if (name.value.trim()) pick({ id: `own-${Math.random().toString(36).slice(2, 12)}`, name: name.value.trim() });
      } }, name, h('button', {}, 'Add store'))));
}

// ---------- Route ----------

const plan = () => planRoute(store(), openItems(), { cold: state.cold, from: state.trip?.from, load: state.trip?.load || 0 });

function goView() {
  const layout = store();
  if (!layout) return [h('p', { class: 'empty' }, 'Choose a supermarket first.'), h('button', { class: 'primary', onclick: startRoute }, 'Choose supermarket')];
  const p = plan();
  const head = h('header', { class: 'top' }, h('div', {}, h('h1', {}, layout.name),
    h('p', { class: 'sub' }, `${plural(openItems().length, 'item')} left, about ${p.metres} m to the checkout`)),
    h('button', { class: 'quiet', onclick: () => findSheet(beginTrip) }, 'Change'));
  if (!p.stops.length && !p.unknown.length) {
    return [head, h('p', { class: 'empty' }, state.trip?.slots.length ? 'Everything is in the cart. Off to the checkout.' : 'Your list is empty.'),
      h('button', { class: 'primary', onclick: endTrip }, 'Finish')];
  }
  const [next, ...later] = p.stops;
  return [
    head,
    next && h('section', { class: `tag${next.cold === 1 ? ' frozen' : ''}` },
      h('p', { class: 'where' }, slotLabel(next.slot), !next.sure && h('span', { class: 'guess' }, next.trust ? 'from other shoppers' : 'best guess')),
      h('ul', {}, next.items.map((i) => stopItem(i, next)))),
    drawMap(layout, { plan: p, icons: false }),
    p.unknown.length > 0 && h('section', { class: 'unknowns' }, h('h2', {}, 'Location unknown'),
      h('ul', {}, p.unknown.map((i) => stopItem(i, null)))),
    later.length > 0 && h('section', {}, h('h2', {}, 'After that'), h('ol', { class: 'later', start: 2 }, later.map((stop) =>
      h('li', {}, h('span', { class: 'spot-name' }, slotLabel(stop.slot)), h('ul', {}, stop.items.map((i) => stopItem(i, stop))))))),
    h('fieldset', { class: 'cold' }, h('legend', {}, 'Keep cold items for the end'),
      [['off', 'Ignore'], ['normal', 'Balanced'], ['strict', 'Always last']].map(([id, label]) => h('label', {},
        h('input', { type: 'radio', name: 'cold', value: id, checked: state.cold === id, onchange: () => { state.cold = id; save(); render(); } }), h('span', {}, label)))),
    h('button', { class: 'quiet end', onclick: endTrip }, 'End trip'),
  ];
}

function stopItem(item, stop) {
  return h('li', {},
    h('label', { class: 'tick' }, h('input', { type: 'checkbox', onchange: () => pickItem(item, stop) }),
      h('span', { class: 'name' }, item.name), item.qty && h('span', { class: 'qty' }, item.qty)),
    h('button', { class: 'quiet', 'aria-label': `${item.name} is somewhere else`, onclick: () => movedSheet(item) }, stop ? 'Not here' : 'Found it'));
}

function pickItem(item, stop) {
  const before = structuredClone(state.trip);
  state.trip ??= { from: null, load: 0, slots: [] };
  let learned = null;
  if (stop) {
    learned = learnFound(store(), item);
    if (learned) patchStore(learned);
    arriveAt(stop.slot, item);
  }
  setDone(item, true);
  render();
  toast(`${item.name} is in the cart`, () => {
    state.trip = before;
    if (learned) patchStore({ sections: { [item.section]: null } });
    setDone(item, false);
    render();
  });
}

function arriveAt(slot, item) {
  const { trip } = state;
  trip.from = slot;
  if (!trip.slots.includes(slot)) {
    trip.slots.push(slot);
    trip.load += item.section ? sectionById[item.section].cold : 0;
  }
}

function movedSheet(item) {
  const guessed = item.section && !isConfirmed(store(), item.section);
  openSheet(`Where did you find “${item.name}”?`,
    h('p', {}, guessed ? `Tap the spot. All of ${sectionById[item.section].label.toLowerCase()} moves there too, because its place was only a guess.` : 'Tap the spot. shopMap remembers it for this item.'),
    drawMap(store(), { onSlot: (slot) => {
      patchStore(learnMoved(store(), item, slot));
      closeSheet();
      pickItem(item, { slot });
    } }));
}

function endTrip() {
  const layout = store();
  const learned = state.trip?.slots.length && layout && isShareable(layout.id) && Object.keys(contribution(layout).sections).length;
  state.trip = null; save(); show('list');
  if (RELAY_URL && state.autoShare && state.community && learned) shareStore(layout).catch(() => {});
}

// ---------- Store ----------

function storeView() {
  const layout = store();
  if (!layout) {
    return [h('header', { class: 'top' }, h('h1', {}, 'Store')), h('p', { class: 'empty' }, 'Choose a supermarket to see and correct its map.'),
      h('button', { class: 'primary', onclick: () => findSheet(() => show('store')) }, 'Choose supermarket')];
  }
  const sure = SECTIONS.filter((s) => isConfirmed(layout, s.id)).length;
  const others = SECTIONS.filter((s) => trust(layout, s.id) === 1).length;
  const edit = (patch) => { state.custom[layout.id] = true; patchStore(patch); render(); };
  return [
    h('header', { class: 'top' }, h('div', {}, h('h1', {}, layout.name), h('p', { class: 'sub' }, `${sure} of ${SECTIONS.length} sections confirmed by you${others ? `, ${others} more by other shoppers` : ''}`)),
      h('button', { class: 'quiet', onclick: () => findSheet(() => show('store')) }, 'Change')),
    h('p', {}, `Faded symbols are guesses from a typical ${chainOf(layout.name)?.label || 'supermarket'}. Tap a spot to say what is really there. Shopping confirms the rest.`),
    drawMap(layout, { onSlot: slotSheet }),
    h('div', { class: 'settings' },
      h('div', {}, h('span', {}, 'Aisles'), h('div', { class: 'stepper' },
        h('button', { 'aria-label': 'Fewer aisles', disabled: layout.aisles <= MIN_AISLES, onclick: () => edit({ aisles: layout.aisles - 1 }) }, '−'),
        h('output', {}, String(layout.aisles)),
        h('button', { 'aria-label': 'More aisles', disabled: layout.aisles >= MAX_AISLES, onclick: () => edit({ aisles: layout.aisles + 1 }) }, '+'))),
      h('div', {}, h('span', {}, 'Entrance'), h('button', { class: 'secondary', onclick: () => edit({ entrance: layout.entrance === 'left' ? 'right' : 'left' }) }, layout.entrance === 'left' ? 'Left side' : 'Right side')),
      h('label', {}, h('span', {}, 'Cross-aisle halfway'), h('input', { type: 'checkbox', checked: layout.gap, onchange: (e) => edit({ gap: e.target.checked }) })),
      h('label', {}, h('span', {}, 'Use maps from other shoppers'), h('input', { type: 'checkbox', checked: state.community, onchange: (e) => {
        state.community = e.target.checked; save(); render();
        if (state.community) pullCommunity().then(render, () => {});
      } }))),
    isShareable(layout.id) && sure > 0 && h('button', { class: 'secondary wide', onclick: shareSheet }, 'Share this map'),
  ];
}

function slotSheet(slot) {
  const layout = store();
  const choice = new Map();
  openSheet(slotLabel(slot), h('p', {}, 'What is here?'),
    h('div', { class: 'choices' }, SECTIONS.map((s) => {
      const here = isConfirmed(layout, s.id) && sectionSlot(layout, s.id) === slot;
      const b = h('button', { 'aria-pressed': String(here), onclick: () => {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on));
        if (on === here) choice.delete(s.id); else choice.set(s.id, on ? slot : null);
      } }, `${s.icon} ${s.label}`);
      return b;
    })),
    h('button', { class: 'primary', onclick: () => { patchStore({ sections: Object.fromEntries(choice) }); closeSheet(); render(); } }, 'Save'));
}

function shareSheet() {
  const layout = store();
  const data = contribution(layout);
  openSheet('Share this map',
    h('p', {}, `Help the next shopper at ${layout.name}. ${RELAY_URL ? 'The map is added to the public community data. No account is needed.' : 'Sharing opens a prepared post on GitHub, which you send with your GitHub account. The post is public.'}`),
    h('p', {}, 'Only the data below is shared: the store, its shape and where things are. Your shopping list is never part of it.'),
    h('pre', {}, JSON.stringify(data, null, 1)),
    RELAY_URL && h('button', { class: 'primary', onclick: async () => {
      try { await shareStore(layout); closeSheet(); toast('Thank you! Your map is on its way.'); } catch (e) { toast(e.message); }
    } }, 'Share now'),
    RELAY_URL && h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.autoShare, onchange: (e) => { state.autoShare = e.target.checked; save(); } }),
      h('span', {}, 'Share my confirmed spots automatically after each trip')),
    h('a', { class: RELAY_URL ? 'quiet link' : 'primary link', href: shareUrl(layout), target: '_blank', rel: 'noopener', onclick: closeSheet }, RELAY_URL ? 'Share with my GitHub account instead' : 'Continue on GitHub'));
}

// ---------- Start ----------

async function refresh() {
  sync();
  try {
    const n = await pullLists(parseList);
    await pullStore();
    await pullCommunity().catch(() => {});
    if (n) toast(`Added ${plural(n, 'item')}`);
  } catch (e) { toast(e.message); }
  // Do not redraw under someone's fingers.
  if (!$('sheet').open && !$('add')?.value) render();
}

// Lists can arrive in the address: ?items=milk%0Abread (Shortcuts, Android share).
const params = new URLSearchParams(location.search);
const shared = params.get('items') || params.get('title');
if (shared) {
  history.replaceState(null, '', location.pathname);
  const n = addItems(parseList(shared));
  toast(`Added ${plural(n, 'item')}`);
}
render();
const reconnect = () => connect().then((ok) => ok && refresh());
reconnect();
addEventListener('online', reconnect);
document.addEventListener('visibilitychange', () => { if (!document.hidden) reconnect(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
