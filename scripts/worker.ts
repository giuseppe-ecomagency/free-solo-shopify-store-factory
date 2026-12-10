/**
 * Local/VM worker: processes the queue in a loop. Usage:
 *   npx tsx scripts/worker.ts            (one pass)
 *   npx tsx scripts/worker.ts --loop     (keeps running, pause between passes)
 */
import { processQueue, queueStats } from "../src/lib/queue/engine";
import { TENANT, repo } from "../src/lib/db";
import { browserAvailable } from "../src/lib/runtime";

async function main() {
  const loop = process.argv.includes("--loop");
  do {
    const res = await processQueue({ maxJobs: 20 });
    console.log(new Date().toISOString(), JSON.stringify(res), JSON.stringify(await queueStats()));
    // heartbeat shown in the dashboard (Produzione in serie): proves the worker really runs against this DB
    await repo().upsert("settings", { tenant_id: TENANT(), key: "worker_heartbeat", value: { v: { at: new Date().toISOString(), host: process.env.GITHUB_ACTIONS ? "github-actions" : "locale/vm", browser: browserAvailable(), claimed: res.claimed, done: res.done, failed: res.failed } } }, ["tenant_id", "key"]);
    if (loop) await new Promise((r) => setTimeout(r, res.claimed ? 1000 : 15000));
  } while (loop);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
