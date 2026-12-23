// What we know about a chain before anyone has mapped the individual store:
// roughly how big its stores are, and a few traits the chain is known for.
// This is a starting point, never shown as fact: the app marks it "best guess"
// until shoppers confirm or correct it.
//
// at: overrides of the typical-store positions in sections.js.
import { normalize } from './sections.js';

// Discounters open with the bakery station and produce side by side.
const DISCOUNT = { bread: [0, 'f'], produce: [0, 'm'] };

const chain = (label, pattern, aisles, at = {}) => ({ label, pattern: new RegExp(`(^| )(${pattern})( |$)`), aisles, at });

// First match wins, so big-store formats come before their parent brand.
export const CHAINS = [
  chain('Kaufland', 'kaufland', 12),
  chain('Globus', 'globus', 12),
  chain('Marktkauf', 'marktkauf', 12),
  chain('E center', 'e center|edeka center|e neukauf', 10),
  chain('REWE Center', 'rewe center', 10),
  chain('famila', 'famila', 10),
  chain('HIT', 'hit', 9),
  chain('V-Markt', 'v markt', 9),
  chain('Albert Heijn XL', 'albert heijn xl|ah xl', 10),
  chain('ALDI', 'aldi|hofer', 4, DISCOUNT),
  chain('Lidl', 'lidl', 4, DISCOUNT),
  chain('PENNY', 'penny', 4, DISCOUNT),
  chain('Netto', 'netto', 4, DISCOUNT),
  chain('NORMA', 'norma', 4, DISCOUNT),
  chain('REWE City', 'rewe city|rewe to go', 4),
  chain('REWE', 'rewe', 6),
  chain('EDEKA', 'edeka|e aktiv markt|nah und gut|nah gut', 6),
  chain('tegut', 'tegut', 6),
  chain('Combi', 'combi', 6),
  chain('Albert Heijn', 'albert heijn|ah', 6),
  chain('Jumbo', 'jumbo', 7),
  chain('PLUS', 'plus', 5),
  chain('SPAR', 'spar|eurospar|interspar', 5),
  chain('BILLA', 'billa', 5),
  chain('Migros', 'migros', 6),
  chain('Coop', 'coop', 6),
];

/** The chain a store belongs to, judged by its name; null for independents. */
export function chainOf(name) {
  const text = normalize(name || '');
  return CHAINS.find((c) => c.pattern.test(text)) || null;
}
