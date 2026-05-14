import type { CardDef } from "../data/types";
import { renderCard } from "./card-view";

export function renderReward(
  root: HTMLElement,
  picks: CardDef[],
  onPick: (def: CardDef | null) => void,
): void {
  root.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "reward-screen";
  wrap.innerHTML = `
    <h1>Recompensa</h1>
    <p class="lead">Elegí una carta para sumar a tu mazo.</p>
  `;
  const row = document.createElement("div");
  row.className = "card-row reward-row";
  for (const def of picks) {
    row.appendChild(renderCard(def, { playable: true, onClick: () => onPick(def) }));
  }
  wrap.appendChild(row);

  const skip = document.createElement("button");
  skip.className = "secondary";
  skip.textContent = "Saltar (sin carta)";
  skip.addEventListener("click", () => onPick(null));
  wrap.appendChild(skip);

  root.appendChild(wrap);
}
