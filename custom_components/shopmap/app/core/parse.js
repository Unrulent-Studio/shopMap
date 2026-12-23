const UNIT = 'kg|g|gr|mg|l|ml|cl|dl|liter|litre|stk|stück|pcs|pack|packs|packung|packungen|pck|pkg|dose|dosen|flasche|flaschen|bottle|bottles|cans?|bund|becher|glas|gläser|kiste|kisten|beutel|tüte|tüten|zak|stuks';
const LEADING = new RegExp(`^(\\d+(?:[.,/]\\d+)?)\\s*(?:(x|×)\\s*|(${UNIT})\\.?\\s+|\\s)(?:of\\s+)?(.+)$`, 'iu');
const TRAILING = new RegExp(`^(.+?)[\\s,:]+\\(?(?:(?:x|×)\\s*(\\d+)|(\\d+)\\s*(?:x|×)|(\\d+(?:[.,]\\d+)?\\s*(?:${UNIT})?))\\)?$`, 'iu');

/** One line of a list -> { name, qty } or null for blanks and ticked-off lines. */
export function parseLine(line) {
  let text = line.trim();
  if (/^(?:[-*•]\s*)?\[x\]/i.test(text) || /^[☑✓✔✅]/u.test(text)) return null;
  text = text.replace(/^(?:[-*•–◦]\s*)?(?:\[\s?\]\s*)?[☐○]?\s*/u, '').replace(/\s+/g, ' ').trim();
  if (!/\p{L}/u.test(text)) return null;
  let m = text.match(LEADING);
  if (m) return { name: m[4].trim(), qty: m[3] ? `${m[1]} ${m[3]}` : m[1] };
  m = text.match(TRAILING);
  if (m) return { name: m[1].trim(), qty: (m[2] || m[3] || m[4]).trim() };
  return { name: text, qty: '' };
}

/** Free text (Notes, chat message, Shortcut) -> items. A single line may use commas. */
export function parseList(text) {
  let lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 1) lines = lines[0].split(/[;,](?!\d)/);
  return lines.map(parseLine).filter(Boolean);
}
