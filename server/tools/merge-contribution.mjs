// Run by the "Community layout" workflow for each contribution issue.
// Reads the issue from the environment (never from the command line, so issue
// text cannot become a command), validates it and updates the store's file.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mergeContribution, parseContribution } from '../../custom_components/shopmap/app/core/community.js';

const { ISSUE_BODY = '', ISSUE_USER_ID = '', RELAY_USER_ID = '', DATA_DIR = 'community/stores', GITHUB_OUTPUT } = process.env;
const output = (key, value) => (GITHUB_OUTPUT ? appendFileSync(GITHUB_OUTPUT, `${key}=${value}\n`) : console.log(`${key}=${value}`));

try {
  if (!/^\d+$/.test(ISSUE_USER_ID)) throw new Error('Missing contributor.');
  const c = parseContribution(ISSUE_BODY);
  // Contributors are counted by a short fingerprint so that nobody votes twice.
  // Issues filed by the relay speak for an anonymous device; everyone else speaks for themselves.
  const relayed = RELAY_USER_ID.trim() && ISSUE_USER_ID === RELAY_USER_ID.trim() && c.who;
  const who = relayed ? `d${c.who}` : createHash('sha256').update(`shopmap:${ISSUE_USER_ID}`).digest('hex').slice(0, 12);
  delete c.who;
  const path = `${DATA_DIR}/${c.id}.json`;
  const file = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(path, `${JSON.stringify(mergeContribution(file, c, who, new Date().toISOString().slice(0, 10)), null, 1)}\n`);
  output('ok', 'true');
  output('store', c.id);
  output('message', `Thank you! Your map of this store is now part of the community data (${Object.keys(c.sections).length} sections, ${Object.keys(c.products).length} products).`);
} catch (e) {
  output('ok', 'false');
  output('message', String(e.message).replace(/[\r\n]+/g, ' ').slice(0, 300));
}
