import type { DeckFile, EnemyState, GameState } from "../data/types";
import { makeEnemy } from "../data/enemies";
import { newCombat } from "../engine/combat";
import { renderCombat } from "./combat-view";
import { renderEnd } from "./end-view";
import { renderMap } from "./map-view";
import { renderPact } from "./pact-view";
import { renderReward } from "./reward-view";
import { ensureBoss, newRun, type RunState } from "../run/run";
import { bossNextIntent, bossToEnemy, type BossSpec } from "../run/boss";
import { rollReward } from "../run/reward";
import { makeRng, timeSeed, type Rng } from "../util/rng";

export interface AppOpts {
  root: HTMLElement;
  deck: DeckFile;
}

export class App {
  private root: HTMLElement;
  private deck: DeckFile;
  private run: RunState | null = null;
  private combat: GameState | null = null;
  private bossEnemy: ReturnType<typeof bossToEnemy> | null = null;
  private rng: Rng = makeRng(timeSeed());

  constructor(opts: AppOpts) {
    this.root = opts.root;
    this.deck = opts.deck;
  }

  async start(): Promise<void> {
    const seed = timeSeed();
    this.rng = makeRng(seed);
    this.run = await newRun({ deck: this.deck, rng: this.rng, seed });
    (window as unknown as { __game: unknown }).__game = {
      app: this,
      run: this.run,
    };
    this.renderPactPhase();
  }

  private renderPactPhase(): void {
    if (!this.run || !this.run.pact) return;
    renderPact(this.root, this.run.pact, () => {
      if (!this.run) return;
      this.run.phase = "map";
      this.renderMapPhase();
    });
  }

  private renderMapPhase(): void {
    if (!this.run) return;
    renderMap(this.root, this.run, (idx) => {
      if (!this.run) return;
      if (idx !== this.run.currentNode) return;
      const node = this.run.map[idx];
      if (node.kind === "boss") {
        void this.startBossCombat();
      } else if (node.enemyProfile) {
        this.startCombat(makeEnemy(node.enemyProfile));
      }
    });
  }

  private startCombat(enemy: EnemyState): void {
    if (!this.run) return;
    this.run.phase = "combat";
    this.bossEnemy = null;
    this.combat = newCombat({
      playerHp: this.run.playerHp,
      playerMaxHp: this.run.playerMaxHp,
      deck: this.run.playerDeck,
      enemy,
      pact: this.run.pact,
    });
    (window as unknown as { __game: { combat: GameState } }).__game.combat =
      this.combat;
    renderCombat(this.root, {
      state: this.combat,
      rng: this.rng,
      onWin: () => this.onCombatWin(),
      onLose: () => this.onCombatLose(),
    });
  }

  private async startBossCombat(): Promise<void> {
    if (!this.run) return;
    const spec: BossSpec = await ensureBoss(this.run);
    const bossEnemy = bossToEnemy(spec);
    this.bossEnemy = bossEnemy;
    this.run.phase = "boss";
    this.combat = newCombat({
      playerHp: this.run.playerHp,
      playerMaxHp: this.run.playerMaxHp,
      deck: this.run.playerDeck,
      enemy: bossEnemy,
      pact: this.run.pact,
    });
    (window as unknown as { __game: { combat: GameState } }).__game.combat =
      this.combat;
    renderCombat(this.root, {
      state: this.combat,
      rng: this.rng,
      pickNextIntent: (s) => {
        if (!this.bossEnemy) return s.enemy.intent;
        return bossNextIntent(this.bossEnemy, s.turn);
      },
      onWin: () => this.onBossWin(),
      onLose: () => this.onCombatLose(),
    });
  }

  private onCombatWin(): void {
    if (!this.run || !this.combat) return;
    // Persist HP & some state across nodes
    this.run.playerHp = this.combat.player.hp;
    this.run.map[this.run.currentNode].cleared = true;

    // Roll reward
    const picks = rollReward(this.rng, this.deck, this.run.playerDeck);
    this.run.phase = "reward";
    renderReward(this.root, picks, (def) => {
      if (!this.run) return;
      if (def) {
        this.run.playerDeck = [...this.run.playerDeck, def];
      }
      this.run.currentNode += 1;
      this.run.phase = "map";
      this.renderMapPhase();
    });
  }

  private onBossWin(): void {
    if (!this.run || !this.combat) return;
    this.run.playerHp = this.combat.player.hp;
    this.run.map[this.run.currentNode].cleared = true;
    this.run.phase = "victory";
    renderEnd(this.root, "victory", () => void this.start());
  }

  private onCombatLose(): void {
    if (!this.run) return;
    this.run.phase = "defeat";
    renderEnd(this.root, "defeat", () => void this.start());
  }
}
