import type {
  CardDef,
  CardInstance,
  Effect,
  RawCard,
  TriggeredEffect,
} from "../data/types";
import {
  hasEvasionKeywords,
  isZombieTypeLine,
  parseDraw,
  parseLifeLoss,
  parseMill,
  parsePT,
  parseToken,
} from "../util/oracle-parse";

let nextUid = 1;
export function freshUid(): number {
  return nextUid++;
}

// Build a CardDef from the raw deck entry. Effects are derived from tags and
// the oracle text. Anything we can't parse is treated as a vanilla creature
// with whatever printed P/T it has (sorceries/instants we can't parse become
// no-op cards, which is fine — they're rare and we log them for follow-up).

export function buildCardDef(raw: RawCard): CardDef {
  const { power, toughness } = parsePT(raw.pt);
  const triggers: TriggeredEffect[] = [];
  const tags = new Set(raw.tags);

  // self_mill: on play, mill N
  if (tags.has("self_mill")) {
    const n = parseMill(raw.oracle) ?? 2;
    triggers.push({ when: "on_play", effect: { kind: "mill", amount: n } });
  }

  // token_maker: on play, create tokens
  if (tags.has("token_maker") || tags.has("amass")) {
    const spec = parseToken(raw.oracle);
    triggers.push({
      when: "on_play",
      effect: {
        kind: "make_token",
        amount: spec?.count ?? 1,
        tokenPower: spec?.power ?? 2,
        tokenToughness: spec?.toughness ?? 2,
      },
    });
  }

  // drain: usually on play OR on ally death. We split by oracle hints.
  if (tags.has("drain")) {
    const n = parseLifeLoss(raw.oracle) ?? 2;
    // If the oracle mentions a death trigger (e.g. Vengeful Dead, Diregraf Captain),
    // attach drain to ally-zombie-dies. Otherwise treat as on-play drain (Gray Merchant-style).
    if (/whenever .* dies/i.test(raw.oracle) || tags.has("death_trigger")) {
      triggers.push({ when: "on_ally_zombie_dies", effect: { kind: "drain", amount: n } });
    } else {
      triggers.push({ when: "on_play", effect: { kind: "drain", amount: n } });
    }
  }

  // card_draw: on play or on ally death (Undead Augur, Midnight Reaper)
  if (tags.has("card_draw")) {
    const n = parseDraw(raw.oracle) ?? 1;
    if (/whenever .* dies/i.test(raw.oracle) || tags.has("death_trigger")) {
      triggers.push({ when: "on_ally_zombie_dies", effect: { kind: "draw", amount: n } });
    } else {
      triggers.push({ when: "on_play", effect: { kind: "draw", amount: n } });
    }
  }

  // removal: on play, destroy 1 enemy creature
  if (tags.has("removal") && !tags.has("board_wipe")) {
    triggers.push({
      when: "on_play",
      effect: { kind: "destroy_enemy_creature", amount: 1 },
    });
  }

  // board_wipe: deal big damage to enemy (we have no multi-target enemies in MVP)
  if (tags.has("board_wipe")) {
    triggers.push({
      when: "on_play",
      effect: { kind: "deal_damage_to_enemy", amount: 4 },
    });
  }

  // ramp: on play, +1 max energy for this combat
  if (tags.has("ramp")) {
    triggers.push({ when: "on_play", effect: { kind: "ramp", amount: 1 } });
  }

  // reanimate / mass_reanimate
  if (tags.has("mass_reanimate")) {
    triggers.push({ when: "on_play", effect: { kind: "mass_reanimate", amount: 1 } });
  } else if (tags.has("reanimate") || tags.has("recursion")) {
    triggers.push({ when: "on_play", effect: { kind: "reanimate", amount: 1 } });
  }

  // lifegain (Mire Triton gains 2 life on ETB)
  // Only add an explicit gain_life trigger when oracle mentions life gain numerically.
  if (tags.has("lifegain") && !tags.has("drain")) {
    const m = raw.oracle.match(/gain\s+(\d+)\s+life/i);
    if (m) {
      triggers.push({
        when: "on_play",
        effect: { kind: "gain_life", amount: Number(m[1]) },
      });
    }
  }

  // graveyard_payoff cards typically scale with graveyard size — for MVP we
  // approximate Lotleth Giant / Gravespawn Sovereign etc. as on-play damage equal
  // to graveyard size / 2.
  if (tags.has("graveyard_payoff") && /whenever|enters/i.test(raw.oracle)) {
    triggers.push({
      when: "on_play",
      effect: { kind: "deal_damage_to_enemy", amount: 0 }, // resolved dynamically; see effects.ts
    });
  }

  const isLord = tags.has("lord") || tags.has("anthem");
  const isZombie = isZombieTypeLine(raw.type_line);
  const hasEvasion = hasEvasionKeywords(raw.oracle) || tags.has("evasion");

  // A card counts as vanilla if it's a creature with no derived triggers and
  // no lord effect — useful for diagnostics.
  const vanilla = raw.role === "creature" && triggers.length === 0 && !isLord;

  return {
    id: raw.scryfall_id,
    name: raw.name,
    role: raw.role,
    cmc: raw.cmc,
    manaCost: raw.mana_cost,
    oracle: raw.oracle,
    typeLine: raw.type_line,
    image: raw.image_uris?.normal ?? null,
    tags: raw.tags.slice(),
    power,
    toughness,
    isZombie,
    isLord,
    hasEvasion,
    triggers,
    vanilla,
  };
}

export function makeInstance(def: CardDef): CardInstance {
  return {
    uid: freshUid(),
    def,
    damage: 0,
    plusOneCounters: 0,
    summoningSick: true,
    isToken: false,
  };
}

export function makeTokenInstance(power: number, toughness: number): CardInstance {
  const def: CardDef = {
    id: `token-${freshUid()}`,
    name: "Zombie Token",
    role: "creature",
    cmc: 0,
    manaCost: null,
    oracle: "Token Zombi 2/2 negro.",
    typeLine: "Token Creature — Zombie",
    image: null,
    tags: ["token"],
    power,
    toughness,
    isZombie: true,
    isLord: false,
    hasEvasion: false,
    triggers: [],
    vanilla: true,
  };
  return {
    uid: freshUid(),
    def,
    damage: 0,
    plusOneCounters: 0,
    summoningSick: true,
    isToken: true,
  };
}

// Useful for boss generation: take a CardDef and clone it with a name override.
export function cloneDefAs(def: CardDef, name: string): CardDef {
  return { ...def, id: `${def.id}-as-${name}`, name };
}

// Diagnostics: count how many defs ended up vanilla. Helps validate the parser.
export function summarizeParsing(defs: CardDef[]): {
  total: number;
  withTriggers: number;
  lords: number;
  vanilla: number;
  unparseable: string[];
} {
  const vanilla = defs.filter((d) => d.vanilla);
  return {
    total: defs.length,
    withTriggers: defs.filter((d) => d.triggers.length > 0).length,
    lords: defs.filter((d) => d.isLord).length,
    vanilla: vanilla.length,
    unparseable: vanilla.map((d) => d.name),
  };
}

// Picks the current power of a card instance on the battlefield, accounting for
// counters and any lords in play (caller passes the lord count).
export function effectivePower(inst: CardInstance, lordBonus: number): number {
  if (inst.def.isLord) return inst.def.power + inst.plusOneCounters + Math.max(0, lordBonus - 1);
  return inst.def.power + inst.plusOneCounters + lordBonus;
}

export function effectiveToughness(inst: CardInstance, lordBonus: number): number {
  if (inst.def.isLord) {
    return inst.def.toughness + inst.plusOneCounters + Math.max(0, lordBonus - 1);
  }
  return inst.def.toughness + inst.plusOneCounters + lordBonus;
}

// Allows a triggered Effect carried by a CardDef to be evaluated dynamically.
// Used by graveyard_payoff and similar scaling cards.
export function resolveDynamicAmount(
  effect: Effect,
  context: { graveyardSize: number; alliesOnBoard: number },
): number {
  if (effect.kind === "deal_damage_to_enemy" && effect.amount === 0) {
    return Math.max(1, Math.floor(context.graveyardSize / 2));
  }
  return effect.amount;
}
