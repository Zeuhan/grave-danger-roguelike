import type { CardInstance, GameState } from "../data/types";

// Lightweight event bus. Combat resolution calls emit() at the right moments
// and the handlers iterate over board state to find subscribers. We do FIFO
// resolution — no nested stack. Good enough for the MVP.

export type CombatEvent =
  | { kind: "play"; card: CardInstance }
  | { kind: "etb"; card: CardInstance }
  | { kind: "die"; card: CardInstance; wasZombie: boolean }
  | { kind: "turn_start"; who: "player" | "enemy" }
  | { kind: "mill"; amount: number };

export type EventHandler = (state: GameState, ev: CombatEvent) => void;

const handlers: EventHandler[] = [];

export function subscribe(h: EventHandler): () => void {
  handlers.push(h);
  return () => {
    const idx = handlers.indexOf(h);
    if (idx >= 0) handlers.splice(idx, 1);
  };
}

export function clearAllHandlers(): void {
  handlers.length = 0;
}

export function emit(state: GameState, ev: CombatEvent): void {
  // Snapshot so handlers added during dispatch don't fire on this event.
  const snapshot = handlers.slice();
  for (const h of snapshot) {
    h(state, ev);
  }
}
