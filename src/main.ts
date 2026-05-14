import { loadDeck, playablePool } from "./data/loader";
import { buildCardDef, summarizeParsing } from "./engine/cards";
import { App } from "./ui/app";

async function boot(): Promise<void> {
  const root = document.getElementById("app");
  if (!root) {
    document.body.innerHTML =
      "<div style='color:red;padding:24px'>No se encontró #app.</div>";
    return;
  }

  try {
    const deck = await loadDeck();
    // Diagnostics: log parsing summary once at startup
    const defs = playablePool(deck).map(buildCardDef);
    const sum = summarizeParsing(defs);
    console.info(
      "[grave-danger] Card defs:",
      sum,
      "vanilla:",
      sum.unparseable.join(", "),
    );

    const app = new App({ root, deck });
    await app.start();
  } catch (err) {
    console.error(err);
    root.innerHTML = `<div style="color:#f88;padding:24px;font-family:monospace">Error al cargar:<br>${String(err)}</div>`;
  }
}

void boot();
