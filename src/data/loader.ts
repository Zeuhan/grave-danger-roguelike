import type { DeckFile, RawCard } from "./types";

let cache: DeckFile | null = null;

export async function loadDeck(): Promise<DeckFile> {
  if (cache) return cache;
  const res = await fetch("/grave_danger.json");
  if (!res.ok) throw new Error(`Failed to load deck: ${res.status}`);
  const data = (await res.json()) as DeckFile;
  validate(data);
  cache = data;
  return data;
}

function validate(d: DeckFile): void {
  if (!Array.isArray(d.cards) || d.cards.length === 0) {
    throw new Error("Deck file has no cards");
  }
  if (!d.synergy_clusters) {
    throw new Error("Deck file missing synergy_clusters");
  }
}

// Cards usable in the roguelike pool. Lands and the commander itself are filtered
// out — we have no manabase in the MVP and the commander gets handled specially.
export function playablePool(deck: DeckFile): RawCard[] {
  return deck.cards.filter((c) => c.role !== "land" && c.role !== "commander");
}

export function findByName(deck: DeckFile, name: string): RawCard | undefined {
  return deck.cards.find((c) => c.name === name);
}
