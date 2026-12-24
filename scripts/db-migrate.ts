/** Creates or updates the Postgres schema (idempotent). Usage: npx tsx scripts/db-migrate.ts [--print]  (reads DATABASE_URL) */
import { neon } from "@neondatabase/serverless";
import { postgresDdl } from "../src/lib/db/schema";

async function main() {
  const ddl = postgresDdl();
  if (process.argv.includes("--print") || !process.env.DATABASE_URL) {
    console.log(ddl);
    if (!process.env.DATABASE_URL) console.error("DATABASE_URL mancante: schema solo stampato");
    return;
  }
  const sql = neon(process.env.DATABASE_URL);
  for (const stmt of ddl.split(";").map((x) => x.trim()).filter(Boolean)) await sql.query(stmt);
  console.log("schema Postgres aggiornato");
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
