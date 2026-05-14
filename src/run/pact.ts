import type { PactModifier } from "../data/types";
import type { Rng } from "../util/rng";

// Hardcoded pacts. The signature is intentionally async so we can swap in an
// LLM-backed generator without touching callers. Pacts reference engine hooks
// installed by combat.ts.

export interface DeckSummary {
  clusterCounts: Record<string, number>;
}

const HARDCODED_PACTS: PactModifier[] = [
  {
    id: "mill_thirst",
    name: "Sed de Tumba",
    description:
      "Cada vez que milleás 4+ en un turno, robás 1 carta pero perdés 2 vidas.",
    hook: { kind: "on_mill_threshold", threshold: 4, drawAmount: 1, lifeCost: 2 },
  },
  {
    id: "fleeting_lords",
    name: "Lores Efímeros",
    description: "Los lores buffean +2 poder pero pierden vida más rápido.",
    hook: { kind: "lord_bonus", extraPower: 2, dieAtEot: false },
  },
  {
    id: "death_echo",
    name: "Eco Funerario",
    description: "Cada vez que muere un zombi tuyo, el enemigo pierde 1 vida.",
    hook: { kind: "on_zombie_dies_drain", amount: 1 },
  },
  {
    id: "wakeful_dead",
    name: "Muertos Despiertos",
    description: "Empezás cada combate con +1 energía máxima.",
    hook: { kind: "start_with_extra_energy", amount: 1 },
  },
  {
    id: "embalmed_ritual",
    name: "Rito Embalsamado",
    description: "La primera carta que jugás cada turno reembolsa 1 energía.",
    hook: { kind: "first_card_each_turn_cheaper", amount: 1 },
  },
  {
    id: "soul_tax",
    name: "Diezmo del Alma",
    description: "Cada carta que robás te cuesta 1 vida.",
    hook: { kind: "lose_life_per_card_drawn", amount: 1 },
  },
];

export async function generatePact(
  rng: Rng,
  _deckSummary: DeckSummary,
): Promise<PactModifier> {
  // STUB. Replace with LLM call later — same signature.
  return rng.pick(HARDCODED_PACTS);
}

export function allHardcodedPacts(): PactModifier[] {
  return HARDCODED_PACTS.slice();
}
