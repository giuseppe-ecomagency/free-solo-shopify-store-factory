/** Compiles fixture specs and runs Shopify Theme Check on the output. Usage: npx tsx scripts/theme-check.ts */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { check } from "@shopify/theme-check-node";
import { parseHtml } from "../src/lib/input/website";
import { buildBrandDNA } from "../src/lib/brand/dna";
import { composeStore } from "../src/lib/compose/build";
import { compileTheme } from "../src/lib/shopify/compile";
import { fashionHtml } from "../tests/fixtures/brands";

async function main() {
  const signals = parseHtml(fashionHtml, "https://atelier-nebbia.example.test/");
  const dna = buildBrandDNA({ input: { kind: "website", url: "https://atelier-nebbia.example.test/", assetPolicy: "placeholders-only" }, signals });
  const spec = composeStore(dna, { kind: "website", assetPolicy: "placeholders-only", extraLocales: ["en"] }, signals, { projectId: "tc" });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fs-theme-"));
  for (const [p, c] of Object.entries(compileTheme(spec))) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), c);
  }
  const offenses = await check(dir);
  for (const o of offenses) console.log(`${["ERROR", "WARN", "INFO"][o.severity] ?? o.severity} ${o.check} ${o.uri.replace(/.*fs-theme-[^/]+\//, "")}: ${o.message}`);
  console.log(`dir=${dir} offenses=${offenses.length} errors=${offenses.filter((o) => o.severity === 0).length}`);
  if (offenses.length) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exit(1); });
