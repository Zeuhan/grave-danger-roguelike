import type { CardDef, DeckFile, PactModifier } from "../data/types";
import type { Rng } from "../util/rng";
import { buildLinearMap, type RunNode } from "./map";
import { buildStarterDeck } from "./starter-deck";
import { generatePact } from "./pact";
import type { BossSpec } from "./boss";
import { generateBoss } from "./boss";

export interface RunState {
  seed: number;
  rng: Rng;
  deckFile: DeckFile;
  playerDeck: CardDef[];
  playerHp: number;
  playerMaxHp: number;
  pact: PactModifier | null;
  map: RunNode[];
  currentNode: number;
  boss: BossSpec | null;
  phase: "pact" | "map" | "combat" | "reward" | "boss" | "victory" | "defeat";
}

export interface NewRunOpts {
  deck: DeckFile;
  rng: Rng;
  seed: number;
}

export async function newRun(opts: NewRunOpts): Promise<RunState> {
  const playerDeck = buildStarterDeck(opts.deck);
  const summary = summarizeDeck(playerDeck);
  const pact = await generatePact(opts.rng, summary);
  return {
    seed: opts.seed,
    rng: opts.rng,
    deckFile: opts.deck,
    playerDeck,
    playerHp: 30,
    playerMaxHp: 30,
    pact,
    map: buildLinearMap(opts.rng, 4),
    currentNode: 0,
    boss: null,
    phase: "pact",
  };
}

export async function ensureBoss(state: RunState): Promise<BossSpec> {
  if (state.boss) return state.boss;
  state.boss = await generateBoss(state.rng, state.playerDeck);
  return state.boss;
}

export function summarizeDeck(deck: CardDef[]): { clusterCounts: Record<string, number> } {
  const counts: Record<string, number> = {};
  for (const d of deck) {
    for (const t of d.tags) counts[t] = (counts[t] ?? 0) + 1;
  }
  return { clusterCounts: counts };
}

export function dominantCluster(state: RunState): string | null {
  const interesting = [
    "self_mill",
    "drain",
    "lord",
    "token_maker",
    "reanimate",
    "death_trigger",
    "removal",
  ];
  const summary = summarizeDeck(state.playerDeck);
  let best: string | null = null;
  let bestCount = 0;
  for (const tag of interesting) {
    const c = summary.clusterCounts[tag] ?? 0;
    if (c > bestCount) {
      bestCount = c;
      best = tag;
    }
  }
  return best;
}
