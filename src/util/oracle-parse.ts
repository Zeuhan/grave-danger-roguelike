// Tiny regex helpers to pull numbers out of oracle text. Conservative on
// purpose: when we don't match, callers fall back to sensible defaults.

const numWords: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function parseNum(s: string): number | null {
  const n = Number(s);
  if (Number.isFinite(n)) return n;
  const w = numWords[s.toLowerCase()];
  return w ?? null;
}

export function parseMill(oracle: string): number | null {
  // "mill four cards", "mills two cards", "mill 3"
  const m = oracle.match(/mill(?:s)?\s+([a-z0-9]+)(?:\s+cards?)?/i);
  if (!m) return null;
  return parseNum(m[1]);
}

export function parseDraw(oracle: string): number | null {
  // "draw a card", "draw X cards", "draws two cards"
  const m = oracle.match(/draw(?:s)?\s+([a-z0-9X]+)\s+cards?/i);
  if (!m) return null;
  if (m[1] === "X") return 1; // variable — treat as 1 in MVP
  return parseNum(m[1]);
}

export function parseLifeLoss(oracle: string): number | null {
  // "loses 1 life", "lose 2 life", "you lose X life" — we want the OPPONENT's loss
  const m = oracle.match(/(?:target opponent|opponent|each opponent)\s+loses?\s+([a-z0-9X]+)\s+life/i);
  if (m) {
    const n = parseNum(m[1]);
    if (n != null) return n;
  }
  // Fallback: generic "loses N life" (Gray Merchant says "each opponent loses life equal to…", many drains)
  const generic = oracle.match(/loses?\s+(\d+)\s+life/i);
  if (generic) return Number(generic[1]);
  return null;
}

export function parseLifeGain(oracle: string): number | null {
  const m = oracle.match(/(?:you )?gains?\s+(\d+)\s+life/i);
  if (m) return Number(m[1]);
  return null;
}

export interface TokenSpec {
  count: number;
  power: number;
  toughness: number;
}

export function parseToken(oracle: string): TokenSpec | null {
  // "create a 2/2 black Zombie creature token"
  // "create two 2/2 black Zombie creature tokens"
  // "create N tapped 2/2 Zombie creature tokens"
  const m = oracle.match(
    /create\s+([a-z0-9]+)\s+(?:tapped\s+)?(\d+)\/(\d+)\s+[^.]*?token/i
  );
  if (!m) return null;
  const count = parseNum(m[1]);
  if (count == null) return null;
  return {
    count,
    power: Number(m[2]),
    toughness: Number(m[3]),
  };
}

export function parsePT(pt: string | null): { power: number; toughness: number } {
  if (!pt) return { power: 0, toughness: 0 };
  const m = pt.match(/^(\d+)\/(\d+)$/);
  if (!m) return { power: 0, toughness: 0 };
  return { power: Number(m[1]), toughness: Number(m[2]) };
}

export function isZombieTypeLine(typeLine: string): boolean {
  return /zombie/i.test(typeLine);
}

export function hasEvasionKeywords(oracle: string): boolean {
  return /\b(flying|menace|intimidate|unblockable|shadow)\b/i.test(oracle);
}
