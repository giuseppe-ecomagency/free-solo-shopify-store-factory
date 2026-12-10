/**
 * Live probe of the configured AI providers (real network calls, zero cost on acknowledged free tiers).
 * Sends a generated test image with known content (a red circle on a white background next to a blue
 * square) and checks the model really "sees" it, then a copy request. Prints a report; exit code 1 if
 * no provider passed. Usage: npx tsx scripts/ai-probe.ts [providerId]
 */
import sharp from "sharp";
import { useMemoryRepo as memoryRepo } from "../src/lib/db";
import { analyzeBrandImages, availableProviders, candidates, freeTierStatus, refineCopy } from "../src/lib/ai/router";

async function main() {
  memoryRepo(); // quota counters in memory: the probe never touches the real database
  const only = process.argv[2];
  console.log("Fornitori configurati:", availableProviders().map((p) => `${p.id} (${freeTierStatus(p).reason})`).join("; ") || "nessuno");
  const { list, skipped } = await candidates("vision");
  if (skipped.length) console.log("Saltati:", skipped.join("; "));
  if (!list.length) {
    console.log("Nessun fornitore di visione utilizzabile a costo zero.");
    process.exit(1);
  }
  if (only) process.env.AI_PROBE_ONLY = only;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#ffffff"/><circle cx="160" cy="256" r="110" fill="#e00000"/><rect x="300" y="160" width="180" height="180" fill="#0033cc"/></svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const t0 = Date.now();
  const v = await analyzeBrandImages({ brand: "Prova tecnica", locale: "it", images: [{ mime: "image/png", bytes: png, kind: "immagine di prova: forme geometriche" }] });
  const ms = Date.now() - t0;
  console.log("Visione:", v.ok ? "ok" : "fallita", `(${ms} ms)`, "tentativi:", JSON.stringify(v.attempts));
  let sees = false;
  if (v.ok) {
    const txt = JSON.stringify(v.value).toLowerCase();
    sees = /(ross|red)/.test(txt) && /(blu|blue)/.test(txt);
    console.log("Risposta:", JSON.stringify(v.value));
    console.log(sees ? "✔ il modello riconosce i colori reali dell'immagine (rosso e blu)" : "✘ la risposta non descrive l'immagine: visione non verificata");
  }
  const c = await refineCopy({ brand: "Prova tecnica", industry: "food", locale: "it", tone: ["caldo", "diretto"], sourceText: "Bottega di prova: pasta e olio. Testo di prova tecnica.", base: { headline: "Base", sub: "Base sub", story: "Storia di base del brand di prova." } });
  console.log("Copy:", c.provider, JSON.stringify(c.copy).slice(0, 300), c.issues.join("; ").slice(0, 300));
  process.exit(v.ok && sees ? 0 : 1);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
