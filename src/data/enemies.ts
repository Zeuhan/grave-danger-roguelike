import type { EnemyState } from "./types";

export interface EnemyProfile {
  name: string;
  flavor: string;
  hp: number;
  power: number;
  archetype:
    | "inquisitor_exile"
    | "village_mob"
    | "anti_mill_geist"
    | "buff_cultist";
}

export const ENEMY_PROFILES: EnemyProfile[] = [
  {
    name: "Inquisidor del Velo",
    flavor: "Quema cementerios. Aborrece a los muertos que recuerdan.",
    hp: 22,
    power: 4,
    archetype: "inquisitor_exile",
  },
  {
    name: "Turba del Villorrio",
    flavor: "Antorchas, horquillas, números.",
    hp: 28,
    power: 5,
    archetype: "village_mob",
  },
  {
    name: "Geist Indignado",
    flavor: "Se alimenta del polvo de tus librerías.",
    hp: 24,
    power: 3,
    archetype: "anti_mill_geist",
  },
  {
    name: "Cultista de la Mortaja",
    flavor: "Se fortalece cantando.",
    hp: 26,
    power: 3,
    archetype: "buff_cultist",
  },
];

export function makeEnemy(profile: EnemyProfile): EnemyState {
  return {
    name: profile.name,
    flavor: profile.flavor,
    hp: profile.hp,
    maxHp: profile.hp,
    power: profile.power,
    archetype: profile.archetype,
    intent: { kind: "attack", amount: profile.power, label: `Ataca por ${profile.power}` },
  };
}
