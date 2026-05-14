import type { EnemyProfile } from "../data/enemies";
import { ENEMY_PROFILES } from "../data/enemies";
import type { Rng } from "../util/rng";

export type NodeKind = "combat" | "boss";

export interface RunNode {
  index: number; // 0-based
  kind: NodeKind;
  enemyProfile?: EnemyProfile;
  cleared: boolean;
}

export function buildLinearMap(rng: Rng, combats: number): RunNode[] {
  const shuffled = rng.shuffle(ENEMY_PROFILES);
  const nodes: RunNode[] = [];
  for (let i = 0; i < combats; i++) {
    nodes.push({
      index: i,
      kind: "combat",
      enemyProfile: shuffled[i % shuffled.length],
      cleared: false,
    });
  }
  nodes.push({ index: combats, kind: "boss", cleared: false });
  return nodes;
}
