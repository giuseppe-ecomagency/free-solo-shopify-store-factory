// Free scheduler: Cloudflare Workers cron trigger -> public, throttled worker tick of the Store Factory.
// No secrets: the tick only processes jobs already queued and runs at most once every 5 minutes.
const TICK_URL = "https://free-solo-store-factory.vercel.app/api/worker/tick";

export default {
  async scheduled(_event, _env, ctx) {
    ctx.waitUntil(fetch(TICK_URL, { method: "POST", headers: { "user-agent": "free-solo-cron/1" } }));
  },
  async fetch() {
    return new Response("free-solo cron: ok", { headers: { "content-type": "text/plain" } });
  },
};
