/**
 * Generation benchmark: 1, 10 and 100 previews through the real queue + pipeline + Shopify theme
 * compile, on a throw-away SQLite database (never the production one). Inputs are FICTITIOUS brands,
 * generated here and declared as such: the benchmark measures speed and stability, not quality.
 * QA with browser and sales assets are excluded (they are measured by the QA worker on GitHub).
 *
 * Usage: npx tsx scripts/bench.ts [sizes=1,10,100] [concurrency=4]
 * Writes artifacts/bench.json.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const sizes = (process.argv[2] ?? "1,10,100").split(",").map(Number).filter((n) => n > 0);
const concurrency = Number(process.argv[3] ?? 4);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fs-bench-"));
process.env.FACTORY_DB_PATH = path.join(dir, "bench.db");
delete process.env.DATABASE_URL;
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

const INDUSTRIES = ["fashion", "food", "beauty", "jewelry", "furniture", "skincare"];
const WORDS = ["Atelier", "Bottega", "Casa", "Studio", "Officina", "Laboratorio", "Maison", "Orto", "Forno", "Sartoria"];
const PLACES = ["Biella", "Lecce", "Matera", "Trieste", "Bergamo", "Cagliari", "Arezzo", "Ragusa", "Cuneo", "Ancona"];
const DESC: Record<string, string> = {
  fashion: "Capispalla e maglieria in lana, cuciti in un piccolo laboratorio a {place}.",
  food: "Pasta, conserve e olio da una bottega di famiglia a {place}.",
  beauty: "Cosmetici per viso e corpo formulati a {place}, con profumazioni leggere.",
  jewelry: "Gioielli in argento lavorati a mano in un laboratorio di {place}.",
  furniture: "Tavoli, sedie e complementi in legno massello costruiti a {place}.",
  skincare: "Routine essenziale per la pelle: detergenti e sieri sviluppati a {place}.",
};

function brand(i: number) {
  const ind = INDUSTRIES[i % INDUSTRIES.length];
  const place = PLACES[(i * 7) % PLACES.length];
  const name = `${WORDS[(i * 3) % WORDS.length]} ${place} ${i} (benchmark)`;
  return { manual: { name, description: DESC[ind].replace("{place}", place), industry: ind }, extraLocales: [] };
}

async function main() {
  const { repo, TENANT } = await import("../src/lib/db");
  const { createBatch, processQueue, setSetting } = await import("../src/lib/queue/engine");
  const { latestSpec } = await import("../src/lib/pipeline");
  const { compileTheme } = await import("../src/lib/shopify/compile");
  await setSetting("max_generations_per_day", 100000);
  const results: Record<string, unknown>[] = [];
  let offset = 0;
  for (const n of sizes) {
    const inputs = Array.from({ length: n }, (_, k) => brand(offset + k));
    offset += n;
    const mem0 = process.memoryUsage().rss;
    const t0 = performance.now();
    const b = await createBatch(`bench-${n}`, inputs, { mode: "express" });
    const tEnq = performance.now();
    let done = 0, failed = 0;
    for (;;) {
      const r = await processQueue({ maxJobs: 50, concurrency });
      done += r.done;
      failed += r.failed;
      if (!r.claimed) break;
    }
    const tGen = performance.now();
    // Shopify export for every generated project
    const jobs = await repo().list("jobs", { where: { tenant_id: TENANT(), batch_id: b.batchId, type: "generate" } });
    let compiled = 0, files = 0;
    for (const j of jobs) {
      const spec = j.project_id ? await latestSpec(String(j.project_id)) : undefined;
      if (!spec) continue;
      const theme = await compileTheme(spec);
      files += Object.keys((theme as { files?: Record<string, unknown> }).files ?? theme).length;
      compiled++;
    }
    const tExp = performance.now();
    const row = {
      previews: n,
      created: b.created,
      generateDone: jobs.filter((j) => j.status === "done").length,
      failed: jobs.filter((j) => j.status === "failed").length,
      enqueueMs: Math.round(tEnq - t0),
      generateMs: Math.round(tGen - tEnq),
      perPreviewMs: Math.round((tGen - tEnq) / Math.max(1, n)),
      themeExportMs: Math.round(tExp - tGen),
      themesCompiled: compiled,
      themeFiles: files,
      totalMs: Math.round(tExp - t0),
      rssMB: Math.round((process.memoryUsage().rss - mem0) / 1e6),
      concurrency,
    };
    results.push(row);
    console.log(JSON.stringify(row));
  }
  const out = { at: new Date().toISOString(), node: process.version, cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model, note: "brand fittizi generati dallo script; QA browser e materiali di vendita esclusi", results };
  fs.mkdirSync("artifacts", { recursive: true });
  fs.writeFileSync("artifacts/bench.json", JSON.stringify(out, null, 2));
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
