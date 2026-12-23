import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPatch, locate, newLayout } from '../../custom_components/shopmap/app/core/layout.js';
import { contribution, fromCommunity, mergeContribution, parseContribution, shareUrl } from '../../custom_components/shopmap/app/core/community.js';
import { planRoute } from '../../custom_components/shopmap/app/core/route.js';

const mine = () => applyPatch(newLayout('node-42', 'Markt <b>Süd</b>', { lat: 50.123456789, lon: 8.5 }), {
  aisles: 5, sections: { dairy: 'w2', bread: 'a1-b' },
  products: { feta: 'a4-f', 'my secret medicine': 'a1-f', tampons: 'a2-m', kondome: 'a2-m' },
});

test('only dictionary words and non-personal sections leave the device', () => {
  const c = contribution(mine());
  assert.deepEqual(c.products, { feta: 'a4-f' });
  assert.deepEqual(c.sections, { dairy: 'w2', bread: 'a1-b' });
  assert.equal(c.lat, 50.12346);
});

test('a shared map survives the trip through a GitHub issue', () => {
  const body = new URL(shareUrl(mine())).searchParams.get('body');
  const c = parseContribution(body);
  assert.equal(c.id, 'node-42');
  assert.equal(c.name, 'Markt bSüd/b');
  assert.deepEqual(c.sections, { dairy: 'w2', bread: 'a1-b' });
});

test('bad contributions are refused', () => {
  const wrap = (o) => `\`\`\`json\n${JSON.stringify(o)}\n\`\`\``;
  assert.throws(() => parseContribution('hello'), /Share button/);
  assert.throws(() => parseContribution(wrap({ v: 1, id: '../../etc/passwd', sections: { dairy: 'w1' } })), /store id/);
  assert.throws(() => parseContribution(wrap({ v: 1, id: 'own-abc', sections: { dairy: 'w1' } })), /store id/);
  assert.throws(() => parseContribution(wrap({ v: 1, id: 'node-1', sections: { bogus: 'w1', dairy: 'w99' } })), /no confirmed/);
  const c = parseContribution(wrap({ v: 1, id: 'node-1', sections: { dairy: 'w1' }, products: { 'free text': 'a1-f', tampons: 'a1-f' }, evil: 1 }));
  assert.deepEqual(c.products, {});
  assert.equal(c.evil, undefined);
});

test('majority wins, one vote per person, and recent reports beat old ones', () => {
  const c = (slot) => ({ id: 'node-1', name: 'X', aisles: 6, entrance: 'left', gap: false, sections: { dairy: slot }, products: {} });
  let f = mergeContribution(null, c('w1'), 'a', '2026-01-01');
  f = mergeContribution(f, c('w1'), 'b', '2026-01-02');
  f = mergeContribution(f, c('w3'), 'c', '2026-01-03');
  assert.equal(f.sections.dairy, 'w1');
  f = mergeContribution(f, c('w3'), 'c', '2026-01-04');          // voting twice does not count twice
  assert.equal(f.sections.dairy, 'w1');
  f = mergeContribution(f, c('w3'), 'a', '2026-01-05');          // changing your mind moves your vote
  assert.equal(f.sections.dairy, 'w3');
  assert.deepEqual(f.votes.sections.dairy.w1.u, ['b']);
  f = mergeContribution(f, c('w5'), 'd', '2027-06-01');          // store was rearranged long after
  assert.equal(f.sections.dairy, 'w5');
});

test('community data ranks between your own knowledge and the guess', () => {
  const milk = { name: 'Milch', section: 'dairy' };
  const layout = { ...newLayout('node-1', 'X'), shared: fromCommunity({ sections: { dairy: 'w1', junk: 'w1' }, products: { milch: 'a2-f' } }) };
  assert.deepEqual(locate(layout, milk), { slot: 'a2-f', sure: false, trust: 1 });
  assert.equal(planRoute(layout, [milk]).stops[0].trust, 1);
  const confirmed = applyPatch(layout, { sections: { dairy: 'w4' } });
  assert.deepEqual(locate(confirmed, milk), { slot: 'w4', sure: true, trust: 2 });
  assert.equal(locate(newLayout('node-1', 'X'), milk).trust, 0);
});

test('the merge tool writes a store file and never fails the workflow', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shopmap-c-'));
  const tool = fileURLToPath(new URL('../tools/merge-contribution.mjs', import.meta.url));
  const run = (body, user = '987654321') => execFileSync('node', [tool], { env: { PATH: process.env.PATH, ISSUE_BODY: body, ISSUE_USER_ID: user, DATA_DIR: dir }, encoding: 'utf8' });
  try {
    const body = new URL(shareUrl(mine())).searchParams.get('body');
    assert.match(run(body), /ok=true\nstore=node-42\n/);
    run(body, '456');
    const file = JSON.parse(readFileSync(join(dir, 'node-42.json'), 'utf8'));
    assert.equal(file.sections.dairy, 'w2');
    assert.equal(file.votes.sections.dairy.w2.u.length, 2);
    assert.ok(!JSON.stringify(file).includes('987654321'));
    assert.match(run('$(rm -rf /) `x`'), /ok=false\nmessage=No map data/);
  } finally { rmSync(dir, { recursive: true }); }
});

test('chains set the size and known traits of an unmapped store', async () => {
  const { chainOf } = await import('../../custom_components/shopmap/app/core/chains.js');
  const label = (n) => chainOf(n)?.label ?? null;
  assert.deepEqual(['ALDI SÜD', 'Lidl', 'REWE Center', 'REWE Müller oHG', 'E center Schmidt', 'EDEKA Meier', 'nah & gut', 'Kaufland', 'Albert Heijn XL', 'AH to go', 'Hofladen Bauer', 'Ahorn Markt', 'Netto Marken-Discount'].map(label),
    ['ALDI', 'Lidl', 'REWE Center', 'REWE', 'E center', 'EDEKA', 'EDEKA', 'Kaufland', 'Albert Heijn XL', 'Albert Heijn to go', null, null, 'Netto']);
  assert.equal(newLayout('node-1', 'Lidl').aisles, 4);
  assert.equal(newLayout('node-1', 'Kaufland').aisles, 12);
  assert.equal(newLayout('node-1', 'Dorfladen').aisles, 6);
  // Discounters start with the bakery station; a typical supermarket has bread at the back of the first aisle.
  const bread = { name: 'Brot', section: 'bread' };
  assert.equal(locate(newLayout('node-1', 'Lidl', { entrance: 'left' }), bread).slot, 'a1-f');
  assert.equal(locate(newLayout('node-1', 'Dorfladen', { entrance: 'left' }), bread).slot, 'a1-b');
});

test('the relay checks a map and files it for the same merge step', async () => {
  const { handle } = await import('../../relay/worker.js');
  const sent = [];
  const github = async (url, init) => { sent.push([url, init]); return new Response('{}', { status: 201 }); };
  const post = (body) => handle(new Request('https://relay.example/', { method: 'POST', body: JSON.stringify(body) }), { GITHUB_TOKEN: 'T' }, github);
  const device = 'ab'.repeat(16);

  assert.equal((await handle(new Request('https://relay.example/', { method: 'OPTIONS' }), {})).headers.get('access-control-allow-origin'), '*');
  assert.equal((await post({ device: 'nope', map: contribution(mine()) })).status, 400);
  assert.equal((await post({ device, map: { v: 1, id: 'node-1', sections: { bogus: 'w1' } } })).status, 422);
  const full = { GITHUB_TOKEN: 'T', LIMITER: { limit: async ({ key }) => ({ success: key !== '9.9.9.9' }) } };
  const from = (ip) => handle(new Request('https://relay.example/', { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: '{}' }), full, github);
  assert.equal((await from('9.9.9.9')).status, 429);
  assert.equal((await from('1.1.1.1')).status, 400);
  assert.equal(sent.length, 0);

  assert.equal((await post({ device, map: { ...contribution(mine()), evil: '<script>' } })).status, 200);
  const [url, init] = sent[0];
  assert.equal(url, 'https://api.github.com/repos/Unrulent-Studio/shopMap/issues');
  assert.equal(init.headers.authorization, 'Bearer T');
  const issue = JSON.parse(init.body);
  assert.ok(issue.title.startsWith('Store map: '));
  assert.ok(!issue.body.includes(device) && !issue.body.includes('evil'));

  // The merge step trusts the device fingerprint only when the relay's account filed the issue.
  const dir = mkdtempSync(join(tmpdir(), 'shopmap-r-'));
  const tool = fileURLToPath(new URL('../tools/merge-contribution.mjs', import.meta.url));
  const run = (user) => execFileSync('node', [tool], { env: { PATH: process.env.PATH, ISSUE_BODY: issue.body, ISSUE_USER_ID: user, RELAY_USER_ID: '777', DATA_DIR: dir }, encoding: 'utf8' });
  try {
    run('777'); run('555');
    const voters = JSON.parse(readFileSync(join(dir, 'node-42.json'), 'utf8')).votes.sections.dairy.w2.u;
    assert.equal(voters.length, 2);
    assert.match(voters[0], /^d[0-9a-f]{12}$/);
    assert.match(voters[1], /^[0-9a-f]{12}$/);
  } finally { rmSync(dir, { recursive: true }); }
});

test('new countries and drugstores are recognised', async () => {
  const { chainOf } = await import('../../custom_components/shopmap/app/core/chains.js');
  const label = (n) => chainOf(n)?.label ?? null;
  assert.deepEqual(['dm drogerie markt', 'Rossmann', 'Müller', 'REWE Müller oHG', 'BILLA PLUS', 'BILLA', 'INTERSPAR', 'EUROSPAR', 'SPAR', 'HOFER', 'MPREIS', 'Nah&Frisch', 'Dirk van den Broek', 'Hoogvliet', 'PLUS Jansen', 'Kruidvat', 'Etos', 'BIPA', 'Jumbo Foodmarkt'].map(label),
    ['dm', 'Rossmann', 'Müller', 'REWE', 'BILLA PLUS', 'BILLA', 'INTERSPAR', 'EUROSPAR', 'SPAR', 'HOFER', 'MPREIS', 'Nah&Frisch', 'Dirk', 'Hoogvliet', 'PLUS', 'Kruidvat', 'Etos', 'BIPA', 'Jumbo']);
  // In a drugstore, toiletries are in the aisles, not tucked at the back.
  assert.equal(locate(newLayout('node-1', 'dm', { entrance: 'left' }), { name: 'Shampoo', section: 'hygiene' }).slot, 'a2-m');
});

test('the Home Assistant integration knows the same sections and files as the app', async () => {
  const { SECTIONS } = await import('../../custom_components/shopmap/app/core/sections.js');
  const root = fileURLToPath(new URL('../../custom_components/shopmap/', import.meta.url));
  const py = readFileSync(join(root, 'const.py'), 'utf8');
  const ids = py.slice(py.indexOf('SECTION_IDS')).match(/"([a-z]+)"/g).map((s) => s.slice(1, -1));
  assert.deepEqual(ids.sort(), SECTIONS.map((s) => s.id).sort());
  // Every file the service worker caches must exist, or the app cannot install.
  const sw = readFileSync(join(root, 'app/sw.js'), 'utf8');
  for (const [, file] of sw.slice(sw.indexOf('SHELL'), sw.indexOf('];')).matchAll(/'([^']+)'/g)) readFileSync(join(root, 'app', file));
});

test('only one spot per section is shared, and odd values cannot break the merge', () => {
  const mine = applyPatch(newLayout('node-1', 'Jumbo'), { checkout: 'same', sections: { dairy: 'w2,a5-m', bread: '?' } });
  const c = contribution(mine);
  assert.deepEqual(c.sections, { dairy: 'w2' });
  assert.equal(c.checkout, 'same');
  const text = (map) => '```json\n' + JSON.stringify(map) + '\n```';
  const parsed = parseContribution(text({ ...c, sections: { dairy: 'w2', bread: '?', meat: 'w1,w2' } }));
  assert.deepEqual(parsed.sections, { dairy: 'w2' });
  const file = mergeContribution(null, parsed, 'u1', '2026-01-01');
  assert.equal(file.checkout, 'same');
  assert.equal(fromCommunity({ ...file, sections: { dairy: 'w2', meat: 'w1,w2', bread: '?' } }).checkout, 'same');
  assert.deepEqual(fromCommunity({ ...file, sections: { dairy: 'w2', meat: 'w1,w2', bread: '?' } }).sections, { dairy: 'w2' });
});
