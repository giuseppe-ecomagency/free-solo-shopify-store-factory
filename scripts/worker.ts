/**
 * Local/VM worker: processes the queue in a loop. Usage:
 *   npx tsx scripts/worker.ts            (one pass)
 *   npx tsx scripts/worker.ts --loop     (keeps running, pause between passes)
 */
import { processQueue, queueStats } from "../src/lib/queue/engine";

async function main() {
  const loop = process.argv.includes("--loop");
  do {
    const res = await processQueue({ maxJobs: 20 });
    console.log(new Date().toISOString(), JSON.stringify(res), JSON.stringify(await queueStats()));
    if (loop) await new Promise((r) => setTimeout(r, res.claimed ? 1000 : 15000));
  } while (loop);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
