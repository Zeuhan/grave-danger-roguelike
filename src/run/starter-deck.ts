import type { CardDef, DeckFile } from "../data/types";
import { buildCardDef } from "../engine/cards";

// The 12 cards the player starts a run with. Hand-picked for a decent curve
// and a taste of every cluster: 2 lords (anthem), 2 self_mill, 2 drain, 2
// removal, 1 ramp, 1 reanimate, 2 vanilla zombies. If a name isn't in the
// deck file, we silently skip it — the loader is tolerant.

const STARTER_NAMES = [
  "Champion of the Perished", // {B} 1/1 scaling zombie
  "Mire Triton", // {UB} self_mill + lifegain
  "Undead Augur", // {BB} death_trigger card_draw
  "Diregraf Captain", // {UB} lord + death drain
  "Cemetery Reaper", // {1BB} lord + token maker
  "Gray Merchant of Asphodel", // {2BB} on-play drain wincon
  "Fleshbag Marauder", // {2B} edict ~ removal
  "Murder", // {1BB} removal
  "Wayfarer's Bauble", // ramp
  "Sol Ring", // ramp
  "Liliana's Devotee", // token maker
  "Lazotep Reaver", // amass token
];

export function buildStarterDeck(deck: DeckFile): CardDef[] {
  const defs: CardDef[] = [];
  for (const name of STARTER_NAMES) {
    const raw = deck.cards.find((c) => c.name === name);
    if (!raw) continue;
    defs.push(buildCardDef(raw));
  }
  // If anything was missing, top up with any creature so the deck has 12 cards.
  if (defs.length < 12) {
    const used = new Set(defs.map((d) => d.id));
    for (const raw of deck.cards) {
      if (defs.length >= 12) break;
      if (used.has(raw.scryfall_id)) continue;
      if (raw.role !== "creature") continue;
      if (raw.cmc > 4) continue;
      defs.push(buildCardDef(raw));
    }
  }
  return defs;
}
