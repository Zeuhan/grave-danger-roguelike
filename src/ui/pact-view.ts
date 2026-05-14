import type { PactModifier } from "../data/types";

export function renderPact(
  root: HTMLElement,
  pact: PactModifier,
  onAccept: () => void,
): void {
  root.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "pact-screen";
  wrap.innerHTML = `
    <h1>Pacto de Run</h1>
    <p class="lead">Algo se susurra desde el cementerio. Aceptás los términos:</p>
    <div class="pact-card">
      <h2>${escapeHtml(pact.name)}</h2>
      <p>${escapeHtml(pact.description)}</p>
    </div>
  `;
  const btn = document.createElement("button");
  btn.className = "primary";
  btn.textContent = "Aceptar y empezar";
  btn.addEventListener("click", onAccept);
  wrap.appendChild(btn);
  root.appendChild(wrap);
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}
