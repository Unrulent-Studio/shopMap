// Drawing and rearranging a store that is laid out on tiles (see core/tiles.js).
import { sectionsBySlot, slotLabel, trust, walk } from './core/layout.js';
import { MAX_SIDE, MIN_SIDE, addElement, changeElement, removeElement, resizeStore, tileSpots } from './core/tiles.js';
import { sectionById } from './core/sections.js';

const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, v);
  el.append(...children);
  return el;
}
const NAME = { s: 'Shelf', a: 'Area', i: 'Entrance', o: 'Checkout' };
const shelves = (tiles) => tiles.els.filter((e) => e.t === 's').map((e) => s('rect', { class: 'shelf', x: e.x + 0.03, y: e.y + 0.03, width: e.w - 0.06, height: e.h - 0.06, rx: 0.1 }));
// A spot is drawn as a band on the floor: half a tile deep along a shelf side, the whole block for an area.
const band = (cells, el, side) => {
  const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
  const b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
  if (!side) return b;
  if (el.h >= el.w) return { ...b, x: side === 'a' ? b.x + 0.4 : b.x, w: 0.6 };
  return { ...b, y: side === 'a' ? b.y + 0.4 : b.y, h: 0.6 };
};
const frame = (tiles, cls, label) => s('svg', { viewBox: `-0.5 -0.5 ${tiles.w + 1} ${tiles.h + 1}`, class: cls, role: 'group', 'aria-label': label },
  s('rect', { class: 'floor', x: -0.5, y: -0.5, width: tiles.w + 1, height: tiles.h + 1, rx: 0.4 }));
const doors = (tiles) => tiles.els.filter((e) => e.t === 'i' || e.t === 'o').map((e) => s('g', {},
  s('rect', { class: `door-tile ${e.t}`, x: e.x + 0.06, y: e.y + 0.06, width: e.w - 0.12, height: e.h - 0.12, rx: 0.15 }),
  s('text', { class: 'door', x: e.x + e.w / 2, y: e.y + e.h / 2 + 0.14 }, e.t === 'i' ? 'In' : 'Out')));

export function drawTileMap(layout, { plan = null, onSlot = null, icons = true } = {}) {
  const { tiles } = layout;
  const svg = frame(tiles, 'map tiles', `Map of ${layout.name}`);
  svg.append(...doors(tiles), ...shelves(tiles));
  const content = icons ? sectionsBySlot(layout) : {};
  const numbered = new Set();
  for (const [slot, { el, cells, side }] of tileSpots(tiles)) {
    const b = band(cells, el, side), ids = content[slot] || [];
    const g = s('g', { class: `spot block ${el.t}${onSlot ? ' tappable' : ''}` });
    g.append(s('rect', { x: b.x + 0.04, y: b.y + 0.04, width: b.w - 0.08, height: b.h - 0.08, rx: 0.12 }));
    // Icons sit on the band, one per tile along it.
    const places = side ? cells.map(([x, y]) => (el.h >= el.w ? [b.x + 0.3, y + 0.5] : [x + 0.5, b.y + 0.3])) : cells.map(([x, y]) => [x + 0.5, y + 0.5]);
    ids.slice(0, places.length).forEach((id, i) => {
      const more = i === places.length - 1 && ids.length > places.length;
      g.append(s('text', { class: `icon${trust(layout, id) ? '' : ' guess'}`, x: places[i][0], y: places[i][1] + 0.2 }, more ? '…' : sectionById[id].icon));
    });
    if (onSlot) {
      g.setAttribute('role', 'button');
      g.setAttribute('tabindex', '0');
      g.setAttribute('aria-label', `${slotLabel(slot, layout)}${ids.length ? `: ${ids.map((id) => sectionById[id].label).join(', ')}` : ''}`);
      g.addEventListener('click', () => onSlot(slot));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSlot(slot); } });
    }
    svg.append(g);
    if (!side && !numbered.has(el)) { numbered.add(el); svg.append(s('text', { class: 'aisle-no', x: el.x + 0.2, y: el.y + 0.36 }, String(el.n))); }
  }
  if (plan) {
    const at = (p) => `${p.x + 0.5},${p.y + 0.5}`;
    const points = [plan.begin, ...plan.stops.map((p) => p.point), plan.checkout];
    for (let i = points.length - 1; i > 0; i--) {
      svg.append(s('polyline', { class: i === 1 ? 'leg next' : 'leg', points: walk(layout, points[i - 1], points[i]).map(at).join(' ') }));
    }
    svg.append(s('circle', { class: 'you', cx: plan.begin.x + 0.5, cy: plan.begin.y + 0.5, r: 0.28 }));
    plan.stops.map((stop, i) => [stop, i]).reverse().forEach(([stop, i]) => {
      const { x, y } = stop.point.pin;
      svg.append(s('g', { class: `pin${i === 0 ? ' next' : ''}${stop.cold === 1 ? ' frozen' : ''}` },
        s('circle', { cx: x + 0.5, cy: y + 0.5, r: 0.44 }), s('text', { x: x + 0.5, y: y + 0.68 }, String(i + 1))));
    });
  }
  return svg;
}

/**
 * The editor: drag an element to move it, drag the round handle to stretch it.
 * Returns { node, value() }. Everything snaps to tiles and nothing may overlap.
 */
export function tileEditor(start) {
  let tiles = start, selected = -1, drag = null;
  let zoom = 1, centre = null;          // centre: the tile in the middle of the view, null = the whole store
  const fingers = new Map();            // pointers on the map, for pinching
  const node = document.createElement('div');
  node.className = 'editor';
  const button = (label, onclick, disabled = false) => {
    const b = document.createElement('button');
    Object.assign(b, { type: 'button', className: 'secondary', textContent: label, onclick, disabled });
    return b;
  };
  const note = document.createElement('p');
  note.className = 'sub';
  note.setAttribute('aria-live', 'polite');
  const say = (text) => { note.textContent = text; };
  // Apply a change if it fits; otherwise say why nothing happened.
  const attempt = (next, problem) => { if (next) { tiles = next; say(''); } else say(problem); render(); };
  const has = (t) => tiles.els.some((e) => e.t === t);

  let svg;
  function draw() {
    const fresh = frame(tiles, 'map tiles editing', 'Store map, being rearranged');
    for (let x = 0; x <= tiles.w; x++) fresh.append(s('line', { class: 'grid', x1: x, y1: 0, x2: x, y2: tiles.h }));
    for (let y = 0; y <= tiles.h; y++) fresh.append(s('line', { class: 'grid', x1: 0, y1: y, x2: tiles.w, y2: y }));
    tiles.els.forEach((e, i) => {
      fresh.append(s('rect', { class: `piece ${e.t}${i === selected ? ' selected' : ''}`, x: e.x + 0.06, y: e.y + 0.06, width: e.w - 0.12, height: e.h - 0.12, rx: 0.15 }),
        s('text', { class: 'piece-name', x: e.x + e.w / 2, y: e.y + e.h / 2 + 0.16 }, e.t === 'a' ? String(e.n) : e.t === 'i' ? 'In' : e.t === 'o' ? 'Out' : ''));
    });
    const sel = tiles.els[selected];
    if (sel) fresh.append(s('circle', { class: 'handle', cx: sel.x + sel.w, cy: sel.y + sel.h, r: 0.42 }));
    if (svg) svg.replaceChildren(...fresh.childNodes); else { svg = fresh; listen(); }
    look();
  }
  // Show the part of the store that the zoom and centre ask for, never beyond its edges.
  function look() {
    const W = tiles.w + 1, H = tiles.h + 1, w = W / zoom, h = H / zoom;
    const c = zoom === 1 || !centre ? { x: tiles.w / 2, y: tiles.h / 2 } : centre;
    const x = Math.min(W - 0.5 - w, Math.max(-0.5, c.x - w / 2)), y = Math.min(H - 0.5 - h, Math.max(-0.5, c.y - h / 2));
    centre = { x: x + w / 2, y: y + h / 2 };
    svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  }
  const zoomTo = (next, around = centre) => {
    const z = Math.min(4, Math.max(1, next));
    // Keep the tile under the fingers where it is.
    centre = { x: around.x + (centre.x - around.x) * (zoom / z), y: around.y + (centre.y - around.y) * (zoom / z) };
    zoom = z;
    look();
  };
  const tileAt = (e) => {
    const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const scale = Math.max(vb.width / r.width, vb.height / r.height);   // the drawing is fitted and centred
    return { x: vb.x + vb.width / 2 + (e.clientX - r.left - r.width / 2) * scale, y: vb.y + vb.height / 2 + (e.clientY - r.top - r.height / 2) * scale };
  };
  function listen() {
    svg.addEventListener('pointerdown', (e) => {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {          // a second finger: this is a pinch, not a drag
        if (drag?.was) tiles = changeElement(tiles, selected, drag.was) || tiles;
        const [a, b] = [...fingers.values()];
        drag = { pinch: Math.hypot(a.x - b.x, a.y - b.y), zoom };
        return draw();
      }
      const p = tileAt(e), sel = tiles.els[selected];
      const onHandle = sel && Math.hypot(p.x - sel.x - sel.w, p.y - sel.y - sel.h) < 0.9;
      const hit = onHandle ? selected : tiles.els.findIndex((el) => p.x >= el.x && p.x < el.x + el.w && p.y >= el.y && p.y < el.y + el.h);
      selected = hit;
      // On empty floor a finger moves the view, when zoomed in.
      drag = hit < 0 ? { pan: { x: e.clientX, y: e.clientY }, centre: { ...centre } } : { from: p, was: { ...tiles.els[hit] }, stretch: onHandle };
      svg.setPointerCapture(e.pointerId);
      say('');
      render();
      // Redrawing can shift the page a little; measure the starting point again afterwards.
      if (drag.was) drag.from = tileAt(e);
    });
    svg.addEventListener('pointermove', (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!drag) return;
      if (drag.pinch) {
        if (fingers.size < 2) return;
        const [a, b] = [...fingers.values()];
        return zoomTo(drag.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / drag.pinch), tileAt({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }));
      }
      if (drag.pan) {
        const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, scale = Math.max(vb.width / r.width, vb.height / r.height);
        centre = { x: drag.centre.x - (e.clientX - drag.pan.x) * scale, y: drag.centre.y - (e.clientY - drag.pan.y) * scale };
        return look();
      }
      const p = tileAt(e), dx = Math.round(p.x - drag.from.x), dy = Math.round(p.y - drag.from.y), { was } = drag;
      const tries = drag.stretch
        ? [{ w: Math.max(1, was.w + dx), h: Math.max(1, was.h + dy) }, { w: Math.max(1, was.w + dx) }, { h: Math.max(1, was.h + dy) }]
        : [{ x: was.x + dx, y: was.y + dy }, { x: was.x + dx }, { y: was.y + dy }];
      for (const change of tries) {
        const next = changeElement(tiles, selected, { ...was, ...change });
        if (next) { tiles = next; draw(); break; }
      }
    });
    const stop = (e) => { fingers.delete(e.pointerId); if (drag && !(drag.pinch && fingers.size > 1)) { drag = null; render(); } };
    svg.addEventListener('pointerup', stop);
    svg.addEventListener('pointercancel', stop);
  }

  const bar = document.createElement('div'), zoomBar = document.createElement('div');
  bar.className = 'tools';
  zoomBar.className = 'tools zoom';
  function render() {
    draw();
    const sel = tiles.els[selected];
    const size = (dw, dh) => attempt(resizeStore(tiles, tiles.w + dw, tiles.h + dh), 'Move the shelves away from that edge first.');
    const title = document.createElement('p');
    title.textContent = sel ? `${NAME[sel.t]}${sel.t === 'a' ? ` ${sel.n}` : ''} selected. Drag it to move it; drag the round handle to stretch it.` : 'Tap a shelf, an area, the entrance or the checkout. Pinch to zoom.';
    bar.replaceChildren(title,
      // Always the same buttons, so the map does not jump when something is selected.
      button('Turn', () => attempt(changeElement(tiles, selected, { w: sel.h, h: sel.w }), 'There is no room to turn it here. Move it first.'), !sel),
      button('Remove', () => { tiles = removeElement(tiles, selected); selected = -1; render(); }, !sel),
      ...[['s', 'Add a shelf'], ['a', 'Add an area']].map(([t, label]) => button(label, () => {
        const next = addElement(tiles, t);
        if (next) selected = next.els.length - 1;
        attempt(next, 'There is no free place left. Make the store bigger first.');
      })),
      ...['i', 'o'].filter((t) => !has(t)).map((t) => button(`Add the ${NAME[t].toLowerCase()}`, () => attempt(addElement(tiles, t), 'There is no free place left.'))),
      button('Wider', () => size(1, 0), tiles.w >= MAX_SIDE), button('Narrower', () => size(-1, 0), tiles.w <= MIN_SIDE),
      button('Deeper', () => size(0, 1), tiles.h >= MAX_SIDE), button('Shallower', () => size(0, -1), tiles.h <= MIN_SIDE));
    // Zoom sits above the map so it stays in reach; pinching does the same.
    zoomBar.replaceChildren(
      button('Zoom in', () => { zoomTo(zoom * 1.6, sel ? { x: sel.x + sel.w / 2, y: sel.y + sel.h / 2 } : centre); render(); }, zoom >= 4),
      button('Zoom out', () => { zoomTo(zoom / 1.6); render(); }, zoom <= 1));
    if (!node.contains(svg)) node.replaceChildren(zoomBar, svg, note, bar);
  }
  render();
  return { node, value: () => tiles };
}
