import type { CardDef, EnemyState } from "../data/types";
import type { Rng } from "../util/rng";

export interface BossAbility {
  source: string; // name of the card whose theme was "stolen"
  description: string;
  intentKind:
    | "attack"
    | "buff_self"
    | "exile_top_graveyard"
    | "mill_player";
  amount: number;
}

export interface BossSpec {
  name: string;
  flavor: string;
  hp: number;
  basePower: number;
  abilities: BossAbility[];
}

// STUB. Generates a boss by sampling 3 abilities thematically inspired by the
// player's own deck. The shape is what an LLM call will return later —
// signature is async so the swap is a one-liner.

export async function generateBoss(
  rng: Rng,
  playerDeck: CardDef[],
): Promise<BossSpec> {
  const sample = rng.sample(playerDeck, 3);
  const abilities: BossAbility[] = sample.map((d) => abilityFromCard(d, rng));

  // Always include at least one direct attack so the boss has a baseline threat.
  if (!abilities.some((a) => a.intentKind === "attack")) {
    abilities[0] = {
      source: sample[0]?.name ?? "Crypt Echo",
      description: "Ataque pesado.",
      intentKind: "attack",
      amount: 6,
    };
  }

  return {
    name: pickBossName(rng),
    flavor:
      "Una amalgama de los hábitos de tu mazo, atada con tendones podridos.",
    hp: 48,
    basePower: 5,
    abilities,
  };
}

function abilityFromCard(d: CardDef, rng: Rng): BossAbility {
  if (d.isLord || d.tags.includes("anthem")) {
    return {
      source: d.name,
      description: "Se buffea a sí mismo +2 poder.",
      intentKind: "buff_self",
      amount: 2,
    };
  }
  if (d.tags.includes("drain") || d.tags.includes("removal")) {
    return {
      source: d.name,
      description: "Ataque que drena 5.",
      intentKind: "attack",
      amount: 5,
    };
  }
  if (d.tags.includes("self_mill") || d.tags.includes("graveyard_payoff")) {
    return {
      source: d.name,
      description: "Te obliga a millear 3 — luego pega más fuerte.",
      intentKind: "mill_player",
      amount: 3,
    };
  }
  if (d.tags.includes("token_maker")) {
    return {
      source: d.name,
      description: "Exilia 1 carta de tu cementerio.",
      intentKind: "exile_top_graveyard",
      amount: 1,
    };
  }
  // default
  return {
    source: d.name,
    description: "Ataque base.",
    intentKind: "attack",
    amount: 4 + rng.int(3),
  };
}

const BOSS_NAMES = [
  "Necroquimera del Hermano Velado",
  "Lich-Concierge del Acueducto",
  "Gisa Apócrifa, la Repetida",
  "Geralf, Memoria Anegada",
  "El Tercero entre los Hermanos",
];

function pickBossName(rng: Rng): string {
  return rng.pick(BOSS_NAMES);
}

// Convert a BossSpec into the EnemyState shape the combat engine consumes.
// We rotate abilities deterministically; the runner-side AI picks intent from
// boss.abilities[turn % abilities.length].
export function bossToEnemy(spec: BossSpec): EnemyState & { abilities: BossAbility[] } {
  return {
    name: spec.name,
    flavor: spec.flavor,
    hp: spec.hp,
    maxHp: spec.hp,
    power: spec.basePower,
    archetype: "buff_cultist", // archetype just provides default attack behavior
    intent: {
      kind: spec.abilities[0].intentKind,
      amount: spec.abilities[0].amount,
      label: spec.abilities[0].description,
    },
    abilities: spec.abilities,
  };
}

export function bossNextIntent(
  enemy: ReturnType<typeof bossToEnemy>,
  turn: number,
): EnemyState["intent"] {
  const a = enemy.abilities[turn % enemy.abilities.length];
  return { kind: a.intentKind, amount: a.amount, label: a.description };
}
