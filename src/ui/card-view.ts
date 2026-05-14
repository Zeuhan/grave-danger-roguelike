import type { CardDef, CardInstance, GameState } from "../data/types";
import { effectivePower, effectiveToughness } from "../engine/cards";
import { lordBonus } from "../engine/combat";

export interface CardViewOpts {
  playable?: boolean;
  selected?: boolean;
  onClick?: () => void;
  state?: GameState; // for live P/T on board cards
  instance?: CardInstance | null;
}

export function renderCard(def: CardDef, opts: CardViewOpts = {}): HTMLElement {
  const el = document.createElement("div");
  el.className = "card";
  if (opts.playable) el.classList.add("playable");
  if (opts.selected) el.classList.add("selected");
  if (def.role !== "creature" && def.role !== "planeswalker") el.classList.add("spell");

  if (def.image) {
    const img = document.createElement("img");
    img.src = def.image;
    img.alt = def.name;
    img.loading = "lazy";
    el.appendChild(img);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "card-placeholder";
    placeholder.textContent = def.name;
    el.appendChild(placeholder);
  }

  // Cost badge
  const cost = document.createElement("div");
  cost.className = "card-cost";
  cost.textContent = String(def.cmc);
  el.appendChild(cost);

  // P/T badge for creatures, accounting for counters / lord bonus
  if (def.role === "creature") {
    const pt = document.createElement("div");
    pt.className = "card-pt";
    if (opts.instance && opts.state) {
      const lb = lordBonus(opts.state);
      const p = effectivePower(opts.instance, lb);
      const t = effectiveToughness(opts.instance, lb);
      pt.textContent = `${p}/${t}`;
      if (p > def.power || t > def.toughness) pt.classList.add("buffed");
    } else {
      pt.textContent = `${def.power}/${def.toughness}`;
    }
    el.appendChild(pt);
  }

  // Tag chips (compact)
  if (def.tags.length > 0) {
    const tags = document.createElement("div");
    tags.className = "card-tags";
    for (const t of def.tags.slice(0, 3)) {
      const chip = document.createElement("span");
      chip.className = `chip chip-${t}`;
      chip.textContent = t;
      tags.appendChild(chip);
    }
    el.appendChild(tags);
  }

  // Oracle tooltip on hover (title attr is good enough for MVP)
  el.title = `${def.name}\n${def.typeLine}\n\n${def.oracle}`;

  // Summoning sick / sick visual
  if (opts.instance?.summoningSick) el.classList.add("sick");

  if (opts.onClick) {
    el.addEventListener("click", opts.onClick);
  }

  return el;
}
