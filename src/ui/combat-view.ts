import type { CardInstance, GameState } from "../data/types";
import {
  boardSummary,
  canPlay,
  endPlayerTurn,
  playCard,
  reapDead,
  runEnemyTurn,
} from "../engine/combat";
import { executeIntent, pickIntent } from "../engine/enemy";
import { renderCard } from "./card-view";
import type { Rng } from "../util/rng";

export interface CombatViewOpts {
  state: GameState;
  rng: Rng;
  pickNextIntent?: (state: GameState) => GameState["enemy"]["intent"];
  onWin: () => void;
  onLose: () => void;
}

export function renderCombat(root: HTMLElement, opts: CombatViewOpts): void {
  // Track UI state for two-step actions like reanimate / removal targeting.
  let awaitingGraveyardTarget: { card: CardInstance } | null = null;

  function rerender(): void {
    root.innerHTML = "";

    const wrap = document.createElement("div");
    wrap.className = "combat";

    wrap.appendChild(renderEnemyPanel(opts.state));
    wrap.appendChild(renderBoardPanel(opts.state));
    wrap.appendChild(renderPlayerPanel(opts.state));
    wrap.appendChild(renderHandPanel(opts.state, onCardClick, awaitingGraveyardTarget));
    wrap.appendChild(renderGraveyardPanel(opts.state, awaitingGraveyardTarget, onGraveyardPick));
    wrap.appendChild(renderControls());
    wrap.appendChild(renderLog(opts.state));

    root.appendChild(wrap);
  }

  function onCardClick(card: CardInstance): void {
    if (opts.state.outcome !== "ongoing") return;
    if (opts.state.whoseTurn !== "player") return;
    if (!canPlay(opts.state, card)) return;

    // If the card needs a graveyard target (single-target reanimate), enter
    // selection mode and let the player pick from the graveyard.
    const needsGraveTarget =
      card.def.triggers.some((t) => t.effect.kind === "reanimate") &&
      opts.state.player.graveyard.some((c) => c.def.role === "creature");
    if (needsGraveTarget) {
      awaitingGraveyardTarget = { card };
      rerender();
      return;
    }

    playCard(opts.state, card);
    reapDead(opts.state);
    afterAction();
  }

  function onGraveyardPick(target: CardInstance): void {
    if (!awaitingGraveyardTarget) return;
    const card = awaitingGraveyardTarget.card;
    awaitingGraveyardTarget = null;
    playCard(opts.state, card, { target });
    reapDead(opts.state);
    afterAction();
  }

  function afterAction(): void {
    if (opts.state.outcome === "victory") {
      rerender();
      setTimeout(opts.onWin, 350);
      return;
    }
    if (opts.state.outcome === "defeat") {
      rerender();
      setTimeout(opts.onLose, 350);
      return;
    }
    rerender();
  }

  function renderControls(): HTMLElement {
    const el = document.createElement("div");
    el.className = "controls";
    const btn = document.createElement("button");
    btn.className = "end-turn";
    btn.textContent = "Pasar turno";
    btn.disabled = opts.state.whoseTurn !== "player" || opts.state.outcome !== "ongoing";
    btn.addEventListener("click", () => {
      if (awaitingGraveyardTarget) {
        awaitingGraveyardTarget = null;
        rerender();
        return;
      }
      endPlayerTurn(opts.state);
      reapDead(opts.state);
      rerender();
      if (currentOutcome(opts.state) === "victory") {
        setTimeout(opts.onWin, 350);
        return;
      }
      // Animate enemy turn after a beat
      setTimeout(() => {
        if (currentOutcome(opts.state) !== "ongoing") return;
        runEnemyTurn(opts.state, executeIntent, (s) =>
          opts.pickNextIntent ? opts.pickNextIntent(s) : pickIntent(s, opts.rng),
        );
        reapDead(opts.state);
        rerender();
        const o = currentOutcome(opts.state);
        if (o === "defeat") setTimeout(opts.onLose, 350);
        else if (o === "victory") setTimeout(opts.onWin, 350);
      }, 500);
    });
    el.appendChild(btn);

    if (awaitingGraveyardTarget) {
      const hint = document.createElement("span");
      hint.className = "hint";
      hint.textContent = "Elegí una criatura del cementerio (o pasá turno para cancelar)";
      el.appendChild(hint);
    }
    return el;
  }

  rerender();
}

function currentOutcome(state: GameState): string {
  return state.outcome;
}

function renderEnemyPanel(state: GameState): HTMLElement {
  const el = document.createElement("div");
  el.className = "enemy-panel";
  const head = document.createElement("h2");
  head.textContent = state.enemy.name;
  el.appendChild(head);
  const flavor = document.createElement("p");
  flavor.className = "flavor";
  flavor.textContent = state.enemy.flavor;
  el.appendChild(flavor);
  const hp = document.createElement("div");
  hp.className = "hp-bar enemy-hp";
  hp.innerHTML = `<span>HP ${state.enemy.hp}/${state.enemy.maxHp}</span>`;
  const fill = document.createElement("div");
  fill.className = "hp-fill";
  fill.style.width = `${Math.max(0, (state.enemy.hp / state.enemy.maxHp) * 100)}%`;
  hp.appendChild(fill);
  el.appendChild(hp);

  const intent = document.createElement("div");
  intent.className = "intent";
  intent.textContent = `Próxima acción: ${state.enemy.intent.label}`;
  el.appendChild(intent);
  return el;
}

function renderBoardPanel(state: GameState): HTMLElement {
  const el = document.createElement("div");
  el.className = "board-panel";
  const title = document.createElement("h3");
  const summary = boardSummary(state);
  title.textContent = `Tablero (suma ${summary.power}/${summary.toughness}${summary.lordBonus > 0 ? `, lords +${summary.lordBonus}` : ""})`;
  el.appendChild(title);
  const row = document.createElement("div");
  row.className = "card-row";
  if (state.player.battlefield.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Sin criaturas en juego.";
    row.appendChild(empty);
  }
  for (const inst of state.player.battlefield) {
    row.appendChild(renderCard(inst.def, { state, instance: inst }));
  }
  el.appendChild(row);
  return el;
}

function renderPlayerPanel(state: GameState): HTMLElement {
  const el = document.createElement("div");
  el.className = "player-panel";
  el.innerHTML = `
    <div class="stats">
      <span class="hp">HP ${state.player.hp}/${state.player.maxHp}</span>
      <span class="energy">⚡ ${state.player.energy}/${state.player.maxEnergy}</span>
      <span class="library">📚 ${state.player.library.length}</span>
      <span class="graveyard">⚰️ ${state.player.graveyard.length}</span>
      <span class="exile">🗝️ ${state.player.exile.length}</span>
      ${state.pact ? `<span class="pact-chip" title="${state.pact.description}">Pacto: ${state.pact.name}</span>` : ""}
    </div>
  `;
  return el;
}

function renderHandPanel(
  state: GameState,
  onCardClick: (c: CardInstance) => void,
  awaiting: { card: CardInstance } | null,
): HTMLElement {
  const el = document.createElement("div");
  el.className = "hand-panel";
  const title = document.createElement("h3");
  title.textContent = `Mano (${state.player.hand.length})`;
  el.appendChild(title);
  const row = document.createElement("div");
  row.className = "card-row hand";
  for (const c of state.player.hand) {
    row.appendChild(
      renderCard(c.def, {
        instance: c,
        state,
        playable: canPlay(state, c),
        selected: awaiting?.card === c,
        onClick: () => onCardClick(c),
      }),
    );
  }
  el.appendChild(row);
  return el;
}

function renderGraveyardPanel(
  state: GameState,
  awaiting: { card: CardInstance } | null,
  onPick: (c: CardInstance) => void,
): HTMLElement {
  const el = document.createElement("div");
  el.className = "graveyard-panel";
  if (state.player.graveyard.length === 0 && !awaiting) {
    el.style.display = "none";
    return el;
  }
  const title = document.createElement("h3");
  title.textContent = `Cementerio (${state.player.graveyard.length})`;
  el.appendChild(title);
  const row = document.createElement("div");
  row.className = "card-row graveyard";
  for (const c of state.player.graveyard) {
    const isCreature = c.def.role === "creature";
    const targetable = !!awaiting && isCreature;
    row.appendChild(
      renderCard(c.def, {
        instance: c,
        state,
        playable: targetable,
        onClick: targetable ? () => onPick(c) : undefined,
      }),
    );
  }
  el.appendChild(row);
  return el;
}

function renderLog(state: GameState): HTMLElement {
  const el = document.createElement("div");
  el.className = "log-panel";
  const title = document.createElement("h3");
  title.textContent = "Registro";
  el.appendChild(title);
  const list = document.createElement("ul");
  const recent = state.log.slice(-12);
  for (const line of recent) {
    const li = document.createElement("li");
    li.textContent = line;
    list.appendChild(li);
  }
  el.appendChild(list);
  return el;
}
