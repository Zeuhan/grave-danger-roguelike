import type { RunState } from "../run/run";
import { dominantCluster } from "../run/run";

export function renderMap(
  root: HTMLElement,
  state: RunState,
  onPickNode: (idx: number) => void,
): void {
  root.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "map-screen";

  const head = document.createElement("header");
  head.className = "map-head";
  const cluster = dominantCluster(state);
  head.innerHTML = `
    <div>
      <h1>Camino del Cementerio</h1>
      <p class="muted">HP ${state.playerHp}/${state.playerMaxHp} · Pacto: ${state.pact?.name ?? "—"} · Cluster dominante: <strong>${cluster ?? "sin definir"}</strong></p>
    </div>
  `;
  wrap.appendChild(head);

  const row = document.createElement("div");
  row.className = "map-row";
  state.map.forEach((node, idx) => {
    const n = document.createElement("button");
    n.className = "map-node";
    if (node.cleared) n.classList.add("cleared");
    if (idx === state.currentNode) n.classList.add("current");
    if (idx > state.currentNode) n.classList.add("locked");

    const label = node.kind === "boss" ? "JEFE" : node.enemyProfile?.name ?? "Combate";
    const sub = node.kind === "boss" ? "Necroquimera" : node.enemyProfile?.flavor ?? "";
    n.innerHTML = `<strong>${idx + 1}. ${label}</strong><span class="muted">${escapeHtml(sub)}</span>`;
    n.disabled = idx !== state.currentNode || node.cleared;
    n.addEventListener("click", () => onPickNode(idx));
    row.appendChild(n);
  });
  wrap.appendChild(row);

  // Deck sidebar
  const deck = document.createElement("div");
  deck.className = "deck-sidebar";
  deck.innerHTML = `<h3>Tu mazo (${state.playerDeck.length})</h3>`;
  const list = document.createElement("ul");
  for (const d of state.playerDeck) {
    const li = document.createElement("li");
    li.textContent = `${d.name} · ${d.cmc}`;
    li.title = `${d.typeLine}\n${d.oracle}`;
    list.appendChild(li);
  }
  deck.appendChild(list);
  wrap.appendChild(deck);

  root.appendChild(wrap);
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}
