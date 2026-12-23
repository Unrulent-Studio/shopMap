import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';

async function start(t, options = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'shopmap-'));
  const server = createApp({ dataDir, ...options });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(async () => { server.close(); server.closeAllConnections(); await rm(dataDir, { recursive: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  return (method, path, body, headers = {}) => fetch(base + path, {
    method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body),
  });
}

test('token protects the API but not the app shell', async (t) => {
  const call = await start(t, { token: 'secret' });
  assert.equal((await call('GET', '/api/status')).status, 401);
  assert.equal((await call('GET', '/api/status', null, { authorization: 'Bearer secret' })).status, 200);
  assert.equal((await call('GET', '/')).status, 200);
});

test('no path traversal, no non-JSON writes', async (t) => {
  const call = await start(t);
  assert.equal((await call('GET', '/%2e%2e%2fserver.js')).status, 404);
  assert.equal((await call('GET', '/%')).status, 400);
  assert.equal((await call('POST', '/api/inbox')).status, 415);
});

test('inbox round trip', async (t) => {
  const call = await start(t);
  await call('POST', '/api/inbox', { items: ['Milch', 'Brot'] });
  const [entry] = await (await call('GET', '/api/inbox')).json();
  assert.equal(entry.text, 'Milch\nBrot');
  await call('DELETE', `/api/inbox/${entry.id}`);
  assert.deepEqual(await (await call('GET', '/api/inbox')).json(), []);
});

test('two phones editing one store at once lose nothing', async (t) => {
  const call = await start(t);
  assert.equal((await call('GET', '/api/stores/node-1')).status, 404);
  await Promise.all([
    call('PATCH', '/api/stores/node-1', { name: 'Shop', sections: { dairy: 'w1' } }),
    call('PATCH', '/api/stores/node-1', { sections: { bread: 'a2-b' } }),
  ]);
  const store = await (await call('GET', '/api/stores/node-1')).json();
  assert.deepEqual(store.sections, { dairy: 'w1', bread: 'a2-b' });
  assert.equal(store.name, 'Shop');
});

test('Home Assistant read and tick-off', async (t) => {
  const seen = [];
  const fetcher = async (url, init) => {
    seen.push([url, JSON.parse(init.body), init.headers.authorization]);
    return Response.json({ service_response: { 'todo.x': { items: [{ uid: 'u1', summary: 'Milch', description: '2' }] } } });
  };
  const call = await start(t, { ha: { url: 'http://ha', token: 'T', entity: 'todo.x' }, fetcher });
  assert.deepEqual(await (await call('GET', '/api/ha/items')).json(), [{ uid: 'u1', name: 'Milch', note: '2' }]);
  await call('POST', '/api/ha/complete', { uid: 'u1' });
  assert.deepEqual(seen[0], ['http://ha/api/services/todo/get_items?return_response', { entity_id: 'todo.x', status: ['needs_action'] }, 'Bearer T']);
  assert.deepEqual(seen[1].slice(0, 2), ['http://ha/api/services/todo/update_item', { entity_id: 'todo.x', item: 'u1', status: 'completed' }]);
});

test('as an add-on, only the Home Assistant gateway may connect', async (t) => {
  assert.equal((await (await start(t, { allowFrom: '172.30.32.2' }))('GET', '/')).status, 403);
  assert.equal((await (await start(t, { allowFrom: '127.0.0.1' }))('GET', '/')).status, 200);
});
