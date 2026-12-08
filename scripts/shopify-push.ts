/**
 * Upload the approved theme to a Client Transfer Store as an UNPUBLISHED theme.
 *   npm run shopify:push -- --project <id> --store <name>.myshopify.com [--dry-run]
 * Requires: production approval in the dashboard for the latest version, Shopify CLI authenticated by the operator.
 */
import { pushThemeToTransferStore } from "../src/lib/shopify/deploy";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const project = arg("--project"), store = arg("--store");
if (!project || !store) { console.error("Uso: --project <id> --store <nome>.myshopify.com [--dry-run]"); process.exit(2); }
pushThemeToTransferStore(project, { store, dryRun: process.argv.includes("--dry-run") })
  .then((r) => console.log(JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
