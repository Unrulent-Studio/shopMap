// Serves the app and the few things a browser cannot do alone: talk to Home
// Assistant without exposing its token, receive lists from Shortcuts/webhooks,
// and share store layouts between phones.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPatch, newLayout } from './public/core/layout.js';

const PUBLIC = fileURLToPath(new URL('./public', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const MAX_BODY = 256 * 1024, MAX_INBOX = 200;

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

export function createApp({ dataDir, token = '', ha = null, fetcher = fetch, allowFrom = null }) {
  // One writer at a time, and write-then-rename so a crash never leaves half a file.
  let queue = Promise.resolve();
  const locked = (fn) => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };
  const load = async (file, fallback) => {
    try { return JSON.parse(await readFile(join(dataDir, file), 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  };
  const save = async (file, value) => {
    await mkdir(dataDir, { recursive: true });
    const path = join(dataDir, file);
    await writeFile(`${path}.tmp`, JSON.stringify(value, null, 1));
    await rename(`${path}.tmp`, path);
  };

  const digest = (s) => createHash('sha256').update(s).digest();
  const allowed = (req) => !token || timingSafeEqual(digest(req.headers.authorization || ''), digest(`Bearer ${token}`));

  async function body(req) {
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      if ((size += c.length) > MAX_BODY) throw new HttpError(413, 'Too large');
      chunks.push(c);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
  async function json(req) {
    // Requiring JSON makes browsers preflight cross-site requests, which we never allow.
    if (!(req.headers['content-type'] || '').includes('application/json')) throw new HttpError(415, 'Send application/json');
    try {
      const value = JSON.parse(await body(req));
      if (value && typeof value === 'object') return value;
    } catch (e) { if (e instanceof HttpError) throw e; }
    throw new HttpError(400, 'Invalid JSON');
  }

  async function haCall(service, data, wantResponse) {
    if (!ha) throw new HttpError(404, 'Home Assistant is not configured');
    let res;
    try {
      res = await fetcher(`${ha.url}/api/services/todo/${service}${wantResponse ? '?return_response' : ''}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${ha.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ entity_id: ha.entity, ...data }),
        signal: AbortSignal.timeout(10000),
      });
    } catch { throw new HttpError(502, 'Home Assistant is not reachable'); }
    if (!res.ok) throw new HttpError(502, `Home Assistant answered ${res.status}`);
    return res.json();
  }

  async function api(req, path) {
    const route = `${req.method} ${path}`;
    if (route === 'GET /api/status') return { homeAssistant: !!ha };

    if (route === 'GET /api/inbox') return load('inbox.json', []);
    if (route === 'POST /api/inbox') {
      const { text, items } = await json(req);
      const joined = Array.isArray(items) ? items.filter((i) => typeof i === 'string').join('\n') : text;
      if (typeof joined !== 'string' || !joined.trim()) throw new HttpError(400, 'Send {"text": "..."} or {"items": ["..."]}');
      return locked(async () => {
        const inbox = await load('inbox.json', []);
        if (inbox.length >= MAX_INBOX) throw new HttpError(429, 'Inbox is full, open the app to collect it');
        inbox.push({ id: randomUUID(), text: joined });
        await save('inbox.json', inbox);
        return { ok: true };
      });
    }
    let m = path.match(/^\/api\/inbox\/([\w-]+)$/);
    if (m && req.method === 'DELETE') {
      return locked(async () => {
        await save('inbox.json', (await load('inbox.json', [])).filter((e) => e.id !== m[1]));
        return { ok: true };
      });
    }

    if (route === 'GET /api/ha/items') {
      const out = await haCall('get_items', { status: ['needs_action'] }, true);
      const list = out.service_response?.[ha.entity]?.items || [];
      return list.map((i) => ({ uid: i.uid || i.summary, name: i.summary, note: i.description || '' }));
    }
    if (route === 'POST /api/ha/complete') {
      const { uid, done = true } = await json(req);
      if (typeof uid !== 'string' || !uid) throw new HttpError(400, 'uid missing');
      await haCall('update_item', { item: uid, status: done ? 'completed' : 'needs_action' }, false);
      return { ok: true };
    }

    m = path.match(/^\/api\/stores\/([a-z]+-[a-z0-9]{1,40})$/);
    if (m) {
      const file = `store-${m[1]}.json`;
      if (req.method === 'GET') {
        const store = await load(file, null);
        if (!store) throw new HttpError(404, 'Nobody has mapped this store yet');
        return store;
      }
      if (req.method === 'PATCH') {
        const patch = await json(req);
        return locked(async () => {
          const store = applyPatch(await load(file, newLayout(m[1], 'Supermarket')), patch);
          await save(file, store);
          return store;
        });
      }
    }
    throw new HttpError(404, 'Not found');
  }

  async function asset(path) {
    const file = resolve(PUBLIC, `.${path === '/' ? '/index.html' : path}`);
    if (!file.startsWith(PUBLIC + sep)) throw new HttpError(404, 'Not found');
    try { return { data: await readFile(file), type: TYPES[extname(file)] || 'application/octet-stream' }; }
    catch { throw new HttpError(404, 'Not found'); }
  }

  return createServer(async (req, res) => {
    const send = (status, type, data) => {
      res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      res.end(data);
    };
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      // Behind Home Assistant, only its own gateway may connect; it has already signed the user in.
      if (allowFrom && req.socket.remoteAddress?.replace(/^::ffff:/, '') !== allowFrom) throw new HttpError(403, 'Open shopMap through Home Assistant');
      if (path.startsWith('/api/')) {
        if (!allowed(req)) throw new HttpError(401, 'Wrong or missing access token');
        send(200, 'application/json', JSON.stringify(await api(req, path)));
      } else if (req.method === 'GET' || req.method === 'HEAD') {
        const { data, type } = await asset(path);
        send(200, type, req.method === 'HEAD' ? undefined : data);
      } else throw new HttpError(405, 'Method not allowed');
    } catch (e) {
      const status = e instanceof HttpError ? e.status : e instanceof URIError || e.code === 'ERR_INVALID_URL' ? 400 : 500;
      if (status === 500) console.error(e);
      send(status, 'application/json', JSON.stringify({ error: status === 500 ? 'Server error' : e.message }));
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { SUPERVISOR_TOKEN } = process.env;
  if (SUPERVISOR_TOKEN) {
    // Running as a Home Assistant add-on: settings come from the add-on's options.
    let options = {};
    try { options = JSON.parse(readFileSync('/data/options.json', 'utf8')); } catch { /* defaults */ }
    const entity = options.todo_entity || 'todo.shopping_list';
    const ha = { url: 'http://supervisor/core', token: SUPERVISOR_TOKEN, entity };
    createApp({ dataDir: '/data', ha, allowFrom: '172.30.32.2' }).listen(8099, '0.0.0.0', () => console.log(`shopMap add-on started (${entity})`));
  } else standalone();
}

function standalone() {
  const { PORT = '8080', HOST = '127.0.0.1', APP_TOKEN = '', DATA_DIR = './data', HA_URL, HA_TOKEN, HA_ENTITY = 'todo.shopping_list' } = process.env;
  if (!['127.0.0.1', 'localhost', '::1'].includes(HOST) && !APP_TOKEN) {
    console.error('Set APP_TOKEN before listening on the network: anyone who can reach the server could edit your list.');
    process.exit(1);
  }
  const ha = HA_URL && HA_TOKEN ? { url: HA_URL.replace(/\/+$/, ''), token: HA_TOKEN, entity: HA_ENTITY } : null;
  createApp({ dataDir: resolve(DATA_DIR), token: APP_TOKEN, ha }).listen(Number(PORT), HOST, () => {
    console.log(`shopMap on http://${HOST}:${PORT} (Home Assistant: ${ha ? HA_ENTITY : 'off'})`);
  });
}
