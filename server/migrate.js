// LUMISO DATABASE MIGRATIONS
// Run: npm run migrate
// Applies every new .sql file in server/migrations once, in name order.
import dotenv from "dotenv";
import pg from "pg";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: ".env.server", quiet: true });

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing in .env.server");
  process.exit(1);
}

const dir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "migrations"
);

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
});

async function main() {
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.lumiso_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT NOW()
      )
    `);

    const done = new Set(
      (
        await client.query(
          "SELECT name FROM public.lumiso_migrations"
        )
      ).rows.map((row) => row.name)
    );

    const files = (await readdir(dir))
      .filter((file) => file.endsWith(".sql"))
      .sort();

    let applied = 0;

    for (const file of files) {
      if (done.has(file)) continue;

      const sqlText = await readFile(
        path.join(dir, file),
        "utf8"
      );

      try {
        await client.query("BEGIN");
        await client.query(sqlText);
        await client.query(
          "INSERT INTO public.lumiso_migrations (name) VALUES ($1)",
          [file]
        );
        await client.query("COMMIT");
        applied += 1;
        console.log(`APPLIED: ${file}`);
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        console.error(`FAILED: ${file}`);
        console.error(error.message);
        process.exitCode = 1;
        return;
      }
    }

    console.log(
      applied
        ? `MIGRATION SUCCESSFUL (${applied} new)`
        : "DATABASE ALREADY UP TO DATE"
    );
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Migration error:", error.message);
  process.exit(1);
});
