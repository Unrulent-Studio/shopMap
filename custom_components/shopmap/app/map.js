// Draws the store: shelves between aisles, tappable spots, and the route.
import { DEPTH, PITCH, allSlots, endpoints, parseSlot, trust, sectionsBySlot, slotLabel, slotPoint, walk } from './core/layout.js';
import { sectionById } from './core/sections.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, v);
  el.append(...children);
  return el;
}
const WALL = 3.4, BOTTOM = 3;

export function drawMap(layout, { plan = null, onSlot = null, icons = true } = {}) {
  const width = (layout.aisles + 1) * PITCH;
  const height = DEPTH + WALL + BOTTOM;
  const Y = (y) => WALL + DEPTH - y;
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, class: 'map', role: 'group', 'aria-label': `Map of ${layout.name}` });
  svg.append(s('rect', { class: 'floor', width, height, rx: 0.8 }));

  const breaks = layout.gap ? [[2, DEPTH / 2 - 1], [DEPTH / 2 + 1, DEPTH - 2]] : [[2, DEPTH - 2]];
  for (let k = 0; k <= layout.aisles; k++) {
    const edge = k === 0 || k === layout.aisles;
    for (const [a, b] of edge ? [[2, DEPTH + WALL - 0.4]] : breaks) {
      svg.append(s('rect', { class: 'shelf', x: (k + 0.5) * PITCH - (edge ? 0.3 : 0.45), y: Y(b), width: edge ? 0.6 : 0.9, height: b - a, rx: 0.2 }));
    }
  }
  svg.append(s('rect', { class: 'shelf', x: PITCH / 2, y: 0.4, width: layout.aisles * PITCH, height: 0.6, rx: 0.2 }));
  for (let k = 1; k <= layout.aisles; k++) svg.append(s('text', { class: 'aisle-no', x: k * PITCH, y: Y(0.45) }, String(k)));

  const content = icons ? sectionsBySlot(layout) : {};
  for (const slot of allSlots(layout)) {
    const { zone } = parseSlot(slot), { x, y } = slotPoint(slot);
    const h = zone === 'w' ? 2.8 : 5;
    const top = zone === 'w' ? 1.1 : Y(y) - h / 2;
    const ids = content[slot] || [];
    const g = s('g', { class: `spot${onSlot ? ' tappable' : ''}` });
    g.append(s('rect', { x: x - 1.45, y: top, width: 2.9, height: h, rx: 0.4 }));
    const shown = ids.length > 3 && zone !== 'w' ? ids.slice(0, 3) : ids;
    shown.forEach((id, i) => {
      const at = zone === 'w'
        ? { x: x + (i - (shown.length - 1) / 2) * 1.3, y: top + 2 }
        : { x, y: top + h / 2 + (i - (shown.length - 1) / 2) * 1.8 + 0.5 };
      g.append(s('text', { class: `icon${trust(layout, id) ? '' : ' guess'}`, x: at.x, y: at.y }, sectionById[id].icon));
    });
    if (onSlot) {
      const label = `${slotLabel(slot)}${ids.length ? `: ${ids.map((id) => sectionById[id].label).join(', ')}` : ''}`;
      g.setAttribute('role', 'button');
      g.setAttribute('tabindex', '0');
      g.setAttribute('aria-label', label);
      g.addEventListener('click', () => onSlot(slot));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSlot(slot); } });
    }
    svg.append(g);
  }

  const { entrance, checkout } = endpoints(layout);
  if (layout.checkout === 'same') {
    // Side by side there is no room for two labels.
    svg.append(s('text', { class: 'door', x: (entrance.x + checkout.x) / 2, y: height - 0.9 }, entrance.x < checkout.x ? 'Entrance · Checkout' : 'Checkout · Entrance'));
  } else {
    svg.append(
      s('text', { class: 'door', x: entrance.x, y: height - 0.9 }, 'Entrance'),
      s('text', { class: 'door', x: checkout.x, y: height - 0.9 }, 'Checkout'),
    );
  }

  if (plan) {
    const points = [plan.begin, ...plan.stops.map((p) => p.point), plan.checkout];
    const legPath = (a, b) => walk(layout, a, b).map((p) => `${p.x},${Y(p.y)}`).join(' ');
    for (let i = points.length - 1; i > 0; i--) {
      svg.append(s('polyline', { class: i === 1 ? 'leg next' : 'leg', points: legPath(points[i - 1], points[i]) }));
    }
    svg.append(s('circle', { class: 'you', cx: plan.begin.x, cy: Y(plan.begin.y), r: 0.7 }));
    plan.stops.map((stop, i) => [stop, i]).reverse().forEach(([stop, i]) => {
      const { x, y } = stop.point;
      svg.append(s('g', { class: `pin${i === 0 ? ' next' : ''}${stop.cold === 1 ? ' frozen' : ''}` },
        s('circle', { cx: x, cy: Y(y), r: 1.15 }), s('text', { x, y: Y(y) + 0.48 }, String(i + 1))));
    });
  }
  return svg;
}
