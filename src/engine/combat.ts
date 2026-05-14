import type {
  CardDef,
  CardInstance,
  Effect,
  EnemyState,
  GameState,
  PactModifier,
  TriggeredEffect,
} from "../data/types";
import {
  effectivePower,
  effectiveToughness,
  makeInstance,
  makeTokenInstance,
  resolveDynamicAmount,
} from "./cards";
import { clearAllHandlers, emit, subscribe } from "./triggers";

const STARTING_HAND = 5;
const BASE_ENERGY = 3;
const MAX_ENERGY_CAP = 9;

export interface NewCombatOpts {
  playerHp: number;
  playerMaxHp: number;
  deck: CardDef[];
  enemy: EnemyState;
  pact: PactModifier | null;
}

export function newCombat(opts: NewCombatOpts): GameState {
  clearAllHandlers();

  const library = shuffle(opts.deck.map((d) => makeInstance(d)));
  const baseEnergy =
    BASE_ENERGY +
    (opts.pact?.hook.kind === "start_with_extra_energy" ? opts.pact.hook.amount : 0);

  const state: GameState = {
    turn: 1,
    whoseTurn: "player",
    player: {
      hp: opts.playerHp,
      maxHp: opts.playerMaxHp,
      energy: baseEnergy,
      maxEnergy: baseEnergy,
      baseMaxEnergy: baseEnergy,
      hand: [],
      library,
      graveyard: [],
      exile: [],
      battlefield: [],
    },
    enemy: { ...opts.enemy },
    log: [],
    pact: opts.pact,
    milledThisTurn: 0,
    cardsPlayedThisTurn: 0,
    outcome: "ongoing",
  };

  installPactHooks(state);

  // Initial draw
  drawCards(state, STARTING_HAND);
  log(state, `Enfrentás a ${state.enemy.name}.`);
  if (state.pact) log(state, `Pacto activo: ${state.pact.name}.`);
  return state;
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function log(state: GameState, msg: string): void {
  state.log.push(msg);
  if (state.log.length > 200) state.log.shift();
}

// ---- Card draw / mill ----

export function drawCards(state: GameState, n: number): void {
  for (let i = 0; i < n; i++) {
    const c = state.player.library.shift();
    if (!c) {
      // Out of cards: small fatigue tick
      state.player.hp -= 1;
      log(state, "Library vacía: perdés 1 vida por fatiga.");
      continue;
    }
    state.player.hand.push(c);
    if (state.pact?.hook.kind === "lose_life_per_card_drawn") {
      state.player.hp -= state.pact.hook.amount;
      log(state, `Pacto: perdés ${state.pact.hook.amount} vida al robar.`);
    }
  }
}

export function mill(state: GameState, n: number): void {
  let actually = 0;
  for (let i = 0; i < n; i++) {
    const c = state.player.library.shift();
    if (!c) break;
    state.player.graveyard.push(c);
    actually++;
  }
  if (actually > 0) {
    state.milledThisTurn += actually;
    log(state, `Milleás ${actually} carta${actually === 1 ? "" : "s"}.`);
    emit(state, { kind: "mill", amount: actually });
  }
}

// ---- Energy / lords ----

export function lordBonus(state: GameState): number {
  // Number of lords currently on the battlefield. We grant +1/+1 per lord to
  // other allied zombies. (Symmetric to the printed "other Zombies" wording.)
  return state.player.battlefield.filter((c) => c.def.isLord).length;
}

// ---- Play card ----

export interface PlayContext {
  target?: CardInstance | null; // for removal / reanimate from grave
}

export function canPlay(state: GameState, card: CardInstance): boolean {
  if (state.whoseTurn !== "player") return false;
  if (state.outcome !== "ongoing") return false;
  return state.player.energy >= card.def.cmc;
}

export function playCard(state: GameState, card: CardInstance, ctx: PlayContext = {}): boolean {
  if (!canPlay(state, card)) return false;
  const idx = state.player.hand.indexOf(card);
  if (idx < 0) return false;

  state.player.hand.splice(idx, 1);
  state.player.energy -= card.def.cmc;
  state.cardsPlayedThisTurn++;
  log(state, `Jugás ${card.def.name}.`);

  // Apply pact "first card cheaper" refund: doesn't change cost, but refunds.
  if (
    state.pact?.hook.kind === "first_card_each_turn_cheaper" &&
    state.cardsPlayedThisTurn === 1
  ) {
    state.player.energy = Math.min(
      state.player.maxEnergy,
      state.player.energy + state.pact.hook.amount,
    );
  }

  // Non-permanents (sorcery/instant/artifact/enchantment) resolve and go to graveyard.
  const isPermanent = card.def.role === "creature" || card.def.role === "planeswalker";

  // Fire ON_PLAY triggers (own + others).
  emit(state, { kind: "play", card });
  resolveOwnTriggers(state, card, "on_play", ctx);

  if (isPermanent) {
    card.summoningSick = true;
    state.player.battlefield.push(card);
    emit(state, { kind: "etb", card });
  } else {
    state.player.graveyard.push(card);
  }

  checkOutcome(state);
  return true;
}

function resolveOwnTriggers(
  state: GameState,
  card: CardInstance,
  when: TriggeredEffect["when"],
  ctx: PlayContext,
): void {
  for (const t of card.def.triggers) {
    if (t.when !== when) continue;
    applyEffect(state, card, t.effect, ctx);
  }
}

// ---- Effects ----

export function applyEffect(
  state: GameState,
  source: CardInstance,
  effect: Effect,
  ctx: PlayContext,
): void {
  const amount = resolveDynamicAmount(effect, {
    graveyardSize: state.player.graveyard.length,
    alliesOnBoard: state.player.battlefield.length,
  });

  switch (effect.kind) {
    case "mill":
      mill(state, amount);
      break;
    case "make_token": {
      for (let i = 0; i < amount; i++) {
        const tok = makeTokenInstance(effect.tokenPower ?? 2, effect.tokenToughness ?? 2);
        tok.summoningSick = true;
        state.player.battlefield.push(tok);
        emit(state, { kind: "etb", card: tok });
      }
      log(state, `Crea ${amount} token${amount === 1 ? "" : "s"} ${effect.tokenPower ?? 2}/${effect.tokenToughness ?? 2}.`);
      break;
    }
    case "drain":
      damageEnemy(state, amount);
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + amount);
      log(state, `${source.def.name}: drena ${amount}.`);
      break;
    case "draw":
      drawCards(state, amount);
      log(state, `Robás ${amount}.`);
      break;
    case "destroy_enemy_creature":
      // No enemy creatures in MVP (single enemy). Convert to direct damage.
      damageEnemy(state, 3);
      log(state, `${source.def.name}: 3 de daño (removal → daño en MVP).`);
      break;
    case "deal_damage_to_enemy":
      damageEnemy(state, amount);
      log(state, `${source.def.name}: ${amount} de daño al enemigo.`);
      break;
    case "ramp":
      state.player.maxEnergy = Math.min(MAX_ENERGY_CAP, state.player.maxEnergy + amount);
      state.player.energy = Math.min(state.player.maxEnergy, state.player.energy + amount);
      log(state, `+${amount} energía máxima.`);
      break;
    case "gain_life":
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + amount);
      log(state, `Ganás ${amount} vida.`);
      break;
    case "reanimate": {
      const target =
        ctx.target ??
        firstCreatureInGraveyard(state); // fallback: top creature
      if (target) {
        const gIdx = state.player.graveyard.indexOf(target);
        if (gIdx >= 0) {
          state.player.graveyard.splice(gIdx, 1);
          target.damage = 0;
          target.summoningSick = false; // reanimated creatures are battle-ready
          state.player.battlefield.push(target);
          emit(state, { kind: "etb", card: target });
          resolveOwnTriggers(state, target, "on_play", {});
          log(state, `Reanimás a ${target.def.name}.`);
        }
      } else {
        log(state, "Sin criaturas en el cementerio para reanimar.");
      }
      break;
    }
    case "mass_reanimate": {
      const creatures = state.player.graveyard.filter(
        (c) => c.def.role === "creature",
      );
      for (const c of creatures) {
        const gIdx = state.player.graveyard.indexOf(c);
        if (gIdx >= 0) state.player.graveyard.splice(gIdx, 1);
        c.damage = 0;
        c.summoningSick = false;
        state.player.battlefield.push(c);
        emit(state, { kind: "etb", card: c });
        resolveOwnTriggers(state, c, "on_play", {});
      }
      log(state, `Mass reanimate: ${creatures.length} criaturas vuelven.`);
      break;
    }
  }
}

function firstCreatureInGraveyard(state: GameState): CardInstance | null {
  for (let i = state.player.graveyard.length - 1; i >= 0; i--) {
    const c = state.player.graveyard[i];
    if (c.def.role === "creature") return c;
  }
  return null;
}

// ---- Damage / death ----

export function damageEnemy(state: GameState, n: number): void {
  state.enemy.hp = Math.max(0, state.enemy.hp - n);
  if (state.enemy.hp === 0) {
    state.outcome = "victory";
  }
}

export function damagePlayer(state: GameState, n: number): void {
  state.player.hp = Math.max(0, state.player.hp - n);
  if (state.player.hp === 0) state.outcome = "defeat";
}

export function killCreature(state: GameState, c: CardInstance): void {
  const idx = state.player.battlefield.indexOf(c);
  if (idx < 0) return;
  state.player.battlefield.splice(idx, 1);
  // Tokens cease to exist; non-tokens go to graveyard
  if (!c.isToken) state.player.graveyard.push(c);
  const wasZombie = c.def.isZombie;
  log(state, `${c.def.name} muere.`);
  emit(state, { kind: "die", card: c, wasZombie });

  // Fire death triggers across all friendly permanents (e.g. Vengeful Dead drains, Undead Augur draws)
  for (const ally of state.player.battlefield) {
    if (ally === c) continue;
    for (const t of ally.def.triggers) {
      if (t.when !== "on_ally_zombie_dies") continue;
      if (!wasZombie) continue;
      applyEffect(state, ally, t.effect, {});
    }
  }
}

// ---- Turn flow ----

export function endPlayerTurn(state: GameState): void {
  if (state.whoseTurn !== "player" || state.outcome !== "ongoing") return;

  // Player creatures attack
  const lb = lordBonus(state);
  let total = 0;
  for (const c of state.player.battlefield) {
    if (c.def.role !== "creature") continue;
    if (c.summoningSick) continue;
    total += effectivePower(c, lb);
  }
  if (total > 0) {
    damageEnemy(state, total);
    log(state, `Tus criaturas pegan por ${total}.`);
  }
  if (state.outcome !== "ongoing") return;

  state.whoseTurn = "enemy";

  // Enemy turn handled externally by runEnemyTurn — UI calls it after a beat
  // so the player sees their attack land before the enemy moves.
}

export function runEnemyTurn(
  state: GameState,
  executeIntent: (state: GameState) => void,
  pickNextIntent: (state: GameState) => EnemyState["intent"],
): void {
  if (state.whoseTurn !== "enemy" || state.outcome !== "ongoing") return;
  executeIntent(state);
  if (state.outcome !== "ongoing") return;

  // Untap / new turn
  state.whoseTurn = "player";
  state.turn += 1;
  state.milledThisTurn = 0;
  state.cardsPlayedThisTurn = 0;
  state.player.maxEnergy = Math.min(
    MAX_ENERGY_CAP,
    state.player.baseMaxEnergy + countRampPlayed(state),
  );
  state.player.energy = state.player.maxEnergy;
  for (const c of state.player.battlefield) {
    c.summoningSick = false;
  }
  drawCards(state, 1);
  state.enemy.intent = pickNextIntent(state);
  emit(state, { kind: "turn_start", who: "player" });
  log(state, `--- Turno ${state.turn} ---`);
}

function countRampPlayed(state: GameState): number {
  // Recover ramp delta by looking at graveyard + battlefield for ramp-tagged
  // permanents that have already resolved. Each gives +1.
  let n = 0;
  for (const c of state.player.battlefield)
    if (c.def.tags.includes("ramp")) n++;
  for (const c of state.player.graveyard)
    if (c.def.tags.includes("ramp")) n++;
  return n;
}

function checkOutcome(state: GameState): void {
  if (state.enemy.hp <= 0) state.outcome = "victory";
  if (state.player.hp <= 0) state.outcome = "defeat";
}

// ---- Battlefield queries ----

export function boardSummary(state: GameState): { power: number; toughness: number; lordBonus: number } {
  const lb = lordBonus(state);
  let p = 0;
  let t = 0;
  for (const c of state.player.battlefield) {
    if (c.def.role !== "creature") continue;
    p += effectivePower(c, lb);
    t += effectiveToughness(c, lb);
  }
  return { power: p, toughness: t, lordBonus: lb };
}

// ---- Pact hook installation ----

function installPactHooks(state: GameState): void {
  if (!state.pact) return;
  const pact = state.pact;
  subscribe((s, ev) => {
    if (s !== state) return; // sanity
    if (pact.hook.kind === "on_mill_threshold" && ev.kind === "mill") {
      if (s.milledThisTurn >= pact.hook.threshold) {
        // Trigger once per turn — clamp by checking before/after threshold
        const before = s.milledThisTurn - ev.amount;
        if (before < pact.hook.threshold) {
          drawCards(s, pact.hook.drawAmount);
          damagePlayer(s, pact.hook.lifeCost);
          log(s, `Pacto: milleaste ${pact.hook.threshold}+, robás ${pact.hook.drawAmount} y perdés ${pact.hook.lifeCost}.`);
        }
      }
    }
    if (pact.hook.kind === "on_zombie_dies_drain" && ev.kind === "die" && ev.wasZombie) {
      damageEnemy(s, pact.hook.amount);
      log(s, `Pacto: enemigo pierde ${pact.hook.amount} cuando muere un zombi.`);
    }
  });
}

// Resolve any deferred deaths from the battlefield (combat damage > toughness).
// Called at end of damage steps.
export function reapDead(state: GameState): void {
  const lb = lordBonus(state);
  const dead: CardInstance[] = [];
  for (const c of state.player.battlefield) {
    if (c.def.role !== "creature") continue;
    if (c.damage >= effectiveToughness(c, lb)) dead.push(c);
  }
  for (const c of dead) killCreature(state, c);
}
