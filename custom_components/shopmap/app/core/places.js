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

export async function geocode(text, fetcher = fetch) {
  const direct = parseCoordinates(text);
  if (direct) return direct;
  const res = await fetcher(`${NOMINATIM}?format=jsonv2&limit=1&q=${encodeURIComponent(text)}`);
  if (!res.ok) throw new Error(`Address search failed (${res.status})`);
  const [hit] = await res.json();
  return hit ? { lat: Number(hit.lat), lon: Number(hit.lon) } : null;
}

// "REWE" + "Müller oHG" -> "REWE Müller oHG": the chain decides the starting layout.
function storeName({ name, brand }) {
  if (!name || !brand) return name || brand || 'Store';
  return name.toLowerCase().includes(brand.toLowerCase()) ? name : `${brand} ${name}`;
}

export async function nearbyStores(pos, radius = 2000, fetcher = fetch) {
  const query = `[out:json][timeout:15];nwr(around:${radius},${pos.lat},${pos.lon})["shop"~"^(supermarket|chemist)$"];out center tags;`;
  const res = await fetcher(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: query }) });
  if (!res.ok) throw new Error(`Store search failed (${res.status})`);
  const { elements = [] } = await res.json();
  return elements.map(({ type, id, tags = {}, lat, lon, center }) => {
    const at = center || { lat, lon };
    return {
      id: `${type}-${id}`,
      name: storeName(tags),
      address: [[tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' '), tags['addr:city']].filter(Boolean).join(', '),
      lat: at.lat, lon: at.lon, metres: Math.round(metresBetween(pos, at)),
    };
  }).sort((a, b) => a.metres - b.metres).slice(0, 12);
}
