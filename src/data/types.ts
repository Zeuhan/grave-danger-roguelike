// Raw shapes coming straight out of grave_danger.json.

export type Color = "W" | "U" | "B" | "R" | "G";

export type CardRole =
  | "commander"
  | "creature"
  | "planeswalker"
  | "instant"
  | "sorcery"
  | "artifact"
  | "enchantment"
  | "land";

export interface RawImageUris {
  small: string;
  normal: string;
  large: string;
  png: string;
  art_crop: string;
  border_crop: string;
}

export interface RawCard {
  name: string;
  qty: number;
  mana_cost: string | null;
  cmc: number;
  type_line: string;
  pt: string | null;
  color_identity: Color[];
  oracle: string;
  role: CardRole;
  tags: string[];
  set_code: string;
  set_name: string;
  scryfall_id: string;
  scryfall_uri: string;
  image_uris?: RawImageUris;
}

export interface DeckMeta {
  name: string;
  product: string;
  release_year: number;
  format: string;
  commander: string;
  color_identity: Color[];
  theme: string;
  strategy_summary: string;
  total_cards: number;
  composition: Record<string, number>;
  tribal_tags_legend: Record<string, string>;
}

export interface SynergyClusters {
  [clusterName: string]: string[];
}

export interface DeckFile {
  deck_meta: DeckMeta;
  cards: RawCard[];
  synergy_clusters: SynergyClusters;
  notes: string[];
}

// Engine-side card definition derived from the raw card.

export type EffectKind =
  | "mill"
  | "make_token"
  | "drain"
  | "draw"
  | "destroy_enemy_creature"
  | "ramp"
  | "reanimate"
  | "mass_reanimate"
  | "gain_life"
  | "deal_damage_to_enemy";

export interface Effect {
  kind: EffectKind;
  amount: number; // mill N, drain N, draw N, token count, etc.
  tokenPower?: number;
  tokenToughness?: number;
}

export type TriggerWhen = "on_play" | "on_ally_zombie_dies" | "on_turn_start";

export interface TriggeredEffect {
  when: TriggerWhen;
  effect: Effect;
}

export interface CardDef {
  id: string; // scryfall_id
  name: string;
  role: CardRole;
  cmc: number;
  manaCost: string | null;
  oracle: string;
  typeLine: string;
  image: string | null;
  tags: string[];
  // For creatures: base power/toughness from the printed pt
  power: number;
  toughness: number;
  // Mechanics derived from tags + oracle
  isZombie: boolean;
  isLord: boolean; // +1/+1 to other allied creatures while in play
  hasEvasion: boolean; // flying/menace/intimidate (cosmetic in MVP)
  triggers: TriggeredEffect[];
  // Whether the card is "vanilla creature" — useful for diagnostics
  vanilla: boolean;
}

// Runtime instances of a card. Distinct from CardDef so we can track counters,
// damage, etc. without mutating the definition.

export interface CardInstance {
  uid: number; // unique within a game
  def: CardDef;
  // Battlefield state
  damage: number;
  plusOneCounters: number;
  summoningSick: boolean;
  // Generated tokens reference the same CardInstance shape but with a synthetic def
  isToken: boolean;
}

// Combat state.

export interface PlayerState {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  baseMaxEnergy: number;
  hand: CardInstance[];
  library: CardInstance[]; // top of library is index 0
  graveyard: CardInstance[];
  exile: CardInstance[];
  battlefield: CardInstance[];
}

export type EnemyIntentKind =
  | "attack"
  | "buff_self"
  | "exile_top_graveyard"
  | "mill_player"
  | "gain_life";

export interface EnemyIntent {
  kind: EnemyIntentKind;
  amount: number;
  label: string;
}

export interface EnemyState {
  name: string;
  flavor: string;
  hp: number;
  maxHp: number;
  power: number;
  intent: EnemyIntent;
  // Tags that modify behavior, e.g. "anti_mill" enemies gain power when player mills
  archetype: string;
}

export interface PactModifier {
  id: string;
  name: string;
  description: string;
  // Lightweight effect descriptor consumed by combat.ts hooks
  hook:
    | { kind: "on_mill_threshold"; threshold: number; drawAmount: number; lifeCost: number }
    | { kind: "lord_bonus"; extraPower: number; dieAtEot: boolean }
    | { kind: "on_zombie_dies_drain"; amount: number }
    | { kind: "start_with_extra_energy"; amount: number }
    | { kind: "first_card_each_turn_cheaper"; amount: number }
    | { kind: "lose_life_per_card_drawn"; amount: number };
}

export interface GameState {
  turn: number;
  whoseTurn: "player" | "enemy";
  player: PlayerState;
  enemy: EnemyState;
  log: string[];
  pact: PactModifier | null;
  // Counters for pact hooks
  milledThisTurn: number;
  cardsPlayedThisTurn: number;
  // Status flags
  outcome: "ongoing" | "victory" | "defeat";
}
