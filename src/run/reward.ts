import type { CardDef, DeckFile, RawCard } from "../data/types";
import { buildCardDef } from "../engine/cards";
import { playablePool } from "../data/loader";
import type { Rng } from "../util/rng";

export function rollReward(
  rng: Rng,
  deck: DeckFile,
  playerDeck: CardDef[],
): CardDef[] {
  // Bias toward cards not already in the player's deck and slightly toward
  // cards in clusters the player is leaning into. Cluster bias is a placeholder
  // in the MVP — uniform weighting with a soft preference for variety.
  const have = new Set(playerDeck.map((d) => d.name));
  const pool: RawCard[] = playablePool(deck).filter(
    (c) => !have.has(c.name) || c.cmc <= 3, // duplicates allowed for cheap cards
  );
  const picks: RawCard[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = rng.int(pool.length);
    picks.push(pool.splice(idx, 1)[0]);
  }
  return picks.map(buildCardDef);
}
