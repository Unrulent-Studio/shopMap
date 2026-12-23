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

// Drugstores are small and built around toiletries, household and baby goods.
const DRUG = {
  hygiene: [0.25, 'm'], household: [0.75, 'm'], baby: [0.5, 'b'], pet: [1, 'b'], sweets: [1, 'f'],
  breakfast: [0.5, 'f'], snacks: [0.75, 'f'], drinks: [1, 'm'], coffee: [0.5, 'm'],
};

// First match wins, so big-store formats come before their parent brand.
export const CHAINS = [
  // Germany
  chain('Kaufland', 'kaufland', 12),
  chain('Globus', 'globus', 12),
  chain('Marktkauf', 'marktkauf', 12),
  chain('E center', 'e center|edeka center|e neukauf', 10),
  chain('REWE Center', 'rewe center', 10),
  chain('famila', 'famila', 10),
  chain('HIT', 'hit', 9),
  chain('V-Markt', 'v markt', 9),
  chain('ALDI', 'aldi', 4, DISCOUNT),
  chain('Lidl', 'lidl', 4, DISCOUNT),
  chain('PENNY', 'penny', 4, DISCOUNT),
  chain('Netto', 'netto', 4, DISCOUNT),
  chain('NORMA', 'norma', 4, DISCOUNT),
  chain('REWE City', 'rewe city|rewe to go', 4),
  chain('REWE', 'rewe', 6),
  chain('EDEKA', 'edeka|e aktiv markt|nah und gut|nah gut', 6),
  chain('tegut', 'tegut', 6),
  chain('Combi', 'combi', 6),
  // Austria
  chain('HOFER', 'hofer', 4, DISCOUNT),
  chain('INTERSPAR', 'interspar', 12),
  chain('Maximarkt', 'maximarkt', 12),
  chain('EUROSPAR', 'eurospar', 7),
  chain('BILLA PLUS', 'billa plus|merkur', 9),
  chain('BILLA', 'billa', 5),
  chain('MPREIS', 'mpreis', 5),
  chain('Unimarkt', 'unimarkt', 5),
  chain('ADEG', 'adeg', 4),
  chain('Nah&Frisch', 'nah frisch', 4),
  chain('Sutterlüty', 'sutterluty', 6),
  // Netherlands
  chain('Albert Heijn XL', 'albert heijn xl|ah xl', 10),
  chain('Albert Heijn to go', 'albert heijn to go|ah to go', 2),
  chain('Albert Heijn', 'albert heijn|ah', 6),
  chain('Jumbo', 'jumbo', 7),
  chain('Dirk', 'dirk', 5, DISCOUNT),
  chain('Nettorama', 'nettorama', 5, DISCOUNT),
  chain('Vomar', 'vomar', 7),
  chain('Hoogvliet', 'hoogvliet', 7),
  chain('DekaMarkt', 'dekamarkt', 6),
  chain('Poiesz', 'poiesz', 6),
  chain('Jan Linders', 'jan linders', 6),
  chain('Boni', 'boni', 5),
  chain("Boon's Markt", 'boon s markt|boons markt|mcd', 5),
  chain('PLUS', 'plus', 5),
  // Several countries
  chain('SPAR', 'spar', 5),
  chain('Migros', 'migros', 6),
  chain('Coop', 'coop', 6),
  // Drugstores
  chain('dm', 'dm', 5, DRUG),
  chain('Rossmann', 'rossmann', 5, DRUG),
  chain('Müller', 'muller', 6, DRUG),
  chain('Budni', 'budni|budnikowsky', 4, DRUG),
  chain('BIPA', 'bipa', 4, DRUG),
  chain('Kruidvat', 'kruidvat', 4, DRUG),
  chain('Etos', 'etos', 4, DRUG),
  chain('Trekpleister', 'trekpleister', 4, DRUG),
];

/** The chain a store belongs to, judged by its name; null for independents. */
export function chainOf(name) {
  const text = normalize(name || '');
  return CHAINS.find((c) => c.pattern.test(text)) || null;
}
