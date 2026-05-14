export function renderEnd(
  root: HTMLElement,
  kind: "victory" | "defeat",
  onRestart: () => void,
): void {
  root.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = `end-screen end-${kind}`;
  if (kind === "victory") {
    wrap.innerHTML = `
      <h1>Victoria</h1>
      <p>El cementerio respira contigo. Por ahora.</p>
    `;
  } else {
    wrap.innerHTML = `
      <h1>Derrota</h1>
      <p>Te van a enterrar en el mismo lugar que cavaste.</p>
    `;
  }
  const btn = document.createElement("button");
  btn.className = "primary";
  btn.textContent = "Nueva Run";
  btn.addEventListener("click", onRestart);
  wrap.appendChild(btn);
  root.appendChild(wrap);
}
