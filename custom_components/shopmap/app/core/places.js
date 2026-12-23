// Finding the supermarket, using OpenStreetMap (free, no key).
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';

export function metresBetween(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6371000;
}

/** Coordinates typed directly or found in a full Google Maps link; else null. */
export function parseCoordinates(text) {
  const m = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)
    || text.match(/[@=](-?\d+\.\d+),(-?\d+\.\d+)/)
    || text.match(/^\s*(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

// "REWE" + "Müller oHG" -> "REWE Müller oHG": the chain decides the starting layout.
function storeName({ name, brand }) {
  if (!name || !brand) return name || brand || 'Store';
  return name.toLowerCase().includes(brand.toLowerCase()) ? name : `${brand} ${name}`;
}

const KINDS = ['supermarket', 'chemist'];
const UNREACHABLE = 'The store search is not answering right now. Please try again in a moment.';

// Every request gives up after a few seconds, so the app never waits forever.
async function getJson(fetcher, url, options = {}, ms = 8000) {
  const res = await fetcher(url, { ...options, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  return res.json();
}

const withDistance = (stores, pos) => stores.map((s) => ({ ...s, metres: Math.round(metresBetween(pos, s)) })).sort((a, b) => a.metres - b.metres);

function fromNominatim(hit) {
  const a = hit.address || {};
  return {
    id: `${hit.osm_type}-${hit.osm_id}`,
    name: hit.name || 'Store',
    address: [[a.road, a.house_number].filter(Boolean).join(' '), a.city || a.town || a.village || a.suburb].filter(Boolean).join(', '),
    lat: Number(hit.lat), lon: Number(hit.lon),
  };
}
const isStore = (hit) => hit.category === 'shop' && KINDS.includes(hit.type) && /^(node|way|relation)$/.test(hit.osm_type);
const nominatim = (fetcher, params) => getJson(fetcher, `${NOMINATIM}?format=jsonv2&addressdetails=1&${new URLSearchParams(params)}`);

async function overpass(pos, radius, fetcher) {
  const query = `[out:json][timeout:8];nwr(around:${radius},${pos.lat},${pos.lon})["shop"~"^(${KINDS.join('|')})$"];out center tags;`;
  const { elements = [] } = await getJson(fetcher, OVERPASS, { method: 'POST', body: new URLSearchParams({ data: query }) });
  return elements.map(({ type, id, tags = {}, lat, lon, center }) => ({
    id: `${type}-${id}`,
    name: storeName(tags),
    address: [[tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' '), tags['addr:city']].filter(Boolean).join(', '),
    lat: (center || { lat }).lat, lon: (center || { lon }).lon,
  }));
}

// Second source for the same data, used when the first one is busy.
async function nominatimNearby(pos, radius, fetcher) {
  const dLat = radius / 111320, dLon = dLat / Math.cos((pos.lat * Math.PI) / 180);
  const viewbox = [pos.lon - dLon, pos.lat + dLat, pos.lon + dLon, pos.lat - dLat].join(',');
  const out = [];
  for (const kind of KINDS) out.push(...(await nominatim(fetcher, { q: kind, viewbox, bounded: 1, limit: 30 })).filter(isStore).map(fromNominatim));
  return out;
}

/** Stores around a position, nearest first. */
export async function nearbyStores(pos, radius = 2000, fetcher = fetch) {
  let found;
  try { found = await overpass(pos, radius, fetcher); } catch {
    try { found = await nominatimNearby(pos, radius, fetcher); } catch { throw new Error(UNREACHABLE); }
  }
  return withDistance(found, pos).slice(0, 12);
}

/** Stores for typed text: a store name with a town, an address, coordinates or a Google Maps link. */
export async function searchStores(text, fetcher = fetch) {
  let query = text.trim();
  const direct = parseCoordinates(query);
  if (direct) return nearbyStores(direct, 1500, fetcher);
  if (/^https?:\/\//i.test(query)) {
    // A link without coordinates may still carry the place's name.
    const m = /\/maps\/place\/([^/@?]+)/.exec(query) || /[?&]q=([^&]+)/.exec(query);
    if (!m) throw new Error('This link does not say where the store is. Short Google Maps links cannot be read: type the store name and town instead.');
    query = decodeURIComponent(m[1].replace(/\+/g, ' '));
  }
  let hits;
  try { hits = await nominatim(fetcher, { q: query, limit: 15 }); } catch { throw new Error(UNREACHABLE); }
  const stores = hits.filter(isStore).map(fromNominatim);
  if (stores.length) return stores;
  if (!hits.length) throw new Error('Nothing found for that. Try the store name with the town, like "Albert Heijn Almere".');
  return nearbyStores({ lat: Number(hits[0].lat), lon: Number(hits[0].lon) }, 1500, fetcher);
}
