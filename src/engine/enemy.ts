import type { EnemyIntent, GameState } from "../data/types";
import type { Rng } from "../util/rng";
import { damagePlayer, log } from "./combat";

// Pick the next intent for an enemy, biased by its archetype. The intent is
// what the player sees before the enemy's turn.
export function pickIntent(state: GameState, rng: Rng): EnemyIntent {
  const e = state.enemy;
  const turn = state.turn;

  switch (e.archetype) {
    case "inquisitor_exile": {
      // Every 2nd turn exiles the top of your graveyard, else attacks.
      if (turn % 2 === 0 && state.player.graveyard.length > 0) {
        return {
          kind: "exile_top_graveyard",
          amount: 1,
          label: "Exilia 1 carta de tu cementerio",
        };
      }
      return { kind: "attack", amount: e.power, label: `Ataca por ${e.power}` };
    }
    case "village_mob": {
      // Snowballs: power grows each turn it gets to attack.
      return { kind: "attack", amount: e.power, label: `Ataca por ${e.power}` };
    }
    case "anti_mill_geist": {
      // Punishes mill: alternates attack and "mill yourself if you can".
      if (rng.next() < 0.4 && state.player.library.length > 0) {
        return { kind: "mill_player", amount: 2, label: "Te obliga a millear 2" };
      }
      return { kind: "attack", amount: e.power, label: `Ataca por ${e.power}` };
    }
    case "buff_cultist": {
      // Every 3rd turn buffs itself, else attacks.
      if (turn % 3 === 0) {
        return { kind: "buff_self", amount: 2, label: "Se fortalece (+2 poder)" };
      }
      return { kind: "attack", amount: e.power, label: `Ataca por ${e.power}` };
    }
    default:
      return { kind: "attack", amount: e.power, label: `Ataca por ${e.power}` };
  }
}

export function executeIntent(state: GameState): void {
  const intent = state.enemy.intent;
  switch (intent.kind) {
    case "attack": {
      let dmg = intent.amount;
      // Anti-mill geist scales damage by how many cards were milled this turn.
      if (state.enemy.archetype === "anti_mill_geist" && state.milledThisTurn > 0) {
        dmg += state.milledThisTurn;
        log(state, `Geist escala +${state.milledThisTurn} por mill.`);
      }
      // Village mob escalates over time
      if (state.enemy.archetype === "village_mob") {
        state.enemy.power += 1;
      }
      damagePlayer(state, dmg);
      log(state, `${state.enemy.name} pega por ${dmg}.`);
      break;
    }
    case "buff_self": {
      state.enemy.power += intent.amount;
      log(state, `${state.enemy.name} +${intent.amount} de poder.`);
      break;
    }
    case "exile_top_graveyard": {
      for (let i = 0; i < intent.amount; i++) {
        const c = state.player.graveyard.pop();
        if (!c) break;
        state.player.exile.push(c);
        log(state, `Enemigo exilia ${c.def.name} de tu cementerio.`);
      }
      break;
    }
    case "mill_player": {
      for (let i = 0; i < intent.amount; i++) {
        const c = state.player.library.shift();
        if (!c) break;
        state.player.graveyard.push(c);
      }
      log(state, `Enemigo te millea ${intent.amount}.`);
      break;
    }
    case "gain_life": {
      state.enemy.hp = Math.min(state.enemy.maxHp, state.enemy.hp + intent.amount);
      log(state, `${state.enemy.name} cura ${intent.amount}.`);
      break;
    }
  }
}
