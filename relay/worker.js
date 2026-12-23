// Optional relay for one-tap sharing (Cloudflare Worker, free plan).
// It stores nothing. It checks a shared map and files it as an issue in the
// repository, where the same workflow that handles GitHub contributions merges
// it. So there is one community dataset, whichever way a map arrives.
//
// Secrets: GITHUB_TOKEN - fine-grained token with "Issues: read and write" on the repository only.
import { REPO, TITLE, parseContribution } from '../custom_components/shopmap/app/core/community.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...CORS } });
const fence = (value) => `\`\`\`json\n${JSON.stringify(value)}\n\`\`\``;

export async function handle(request, env, fetcher = fetch) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return reply(405, { error: 'Send a POST request.' });
  // A few shares per minute per address is plenty for a person and stops floods (see wrangler.toml).
  const address = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LIMITER && !(await env.LIMITER.limit({ key: address })).success) return reply(429, { error: 'Too many maps at once. Please try again in a minute.' });
  let input;
  try {
    const text = await request.text();
    if (text.length > 20000) return reply(413, { error: 'Too large.' });
    input = JSON.parse(text);
  } catch { return reply(400, { error: 'Invalid request.' }); }
  if (!/^[0-9a-f]{32}$/.test(input?.device)) return reply(400, { error: 'Invalid request.' });

  let map;
  try { map = parseContribution(fence(input.map)); } catch (e) { return reply(422, { error: e.message }); }
  // The device id never leaves the relay; only a fingerprint of it does, so one device counts once per store.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`shopmap:${input.device}`));
  const who = [...new Uint8Array(digest)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
  const { votes, shared, ...clean } = map;

  const res = await fetcher(`https://api.github.com/repos/${REPO}/issues`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'shopmap-relay' },
    body: JSON.stringify({ title: TITLE + clean.name, body: `Shared from the shopMap app.\n\n${fence({ v: 1, ...clean, who })}\n` }),
  });
  if (!res.ok) return reply(502, { error: 'The community data is not reachable right now. Please try again later.' });
  return reply(200, { ok: true });
}

export default { fetch: (request, env) => handle(request, env) };
