// DELETE ALL TEST DATA (orders, customers, expenses, purchases, products ...)
// Run: npm run reset-data -- --yes
//
// 1. A full backup is saved first (backups/ folder).
// 2. Then every business table is emptied.
// Kept: admin login, settings (courier charges, card text), database structure.
import dotenv from "dotenv";
import pg from "pg";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: ".env.server", quiet: true });

if (!process.argv.includes("--yes")) {
  console.log(`
This deletes ALL orders, customers, expenses, purchases, suppliers,
stock history and products. A backup is saved first.

To continue run:  npm run reset-data -- --yes
`);
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing in .env.server");
  process.exit(1);
}

// Order matters only for readability; TRUNCATE ... CASCADE handles links.
const TABLES = [
  "order_status_history",
  "order_items",
  "si_shop_customer_orders",
  "orders",
  "si_shop_customers",
  "customer_profiles",
  "purchase_items",
  "purchases",
  "suppliers",
  "stock_movements",
  "expenses",
  "steadfast_webhook_events",
  "products",
];

async function main() {
  // 1. BACKUP FIRST
  console.log("Saving backup before deleting...\n");
  execFileSync(
    process.execPath,
    [path.join(path.dirname(fileURLToPath(import.meta.url)), "backup.js")],
    { stdio: "inherit" }
  );

  // 2. DELETE
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const client = await pool.connect();

  try {
    const existing = await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1::text[])",
      [TABLES]
    );

    const names = TABLES.filter((table) =>
      existing.rows.some((row) => row.tablename === table)
    );

    await client.query("BEGIN");
    await client.query(
      `TRUNCATE ${names.map((name) => `public.${name}`).join(", ")} RESTART IDENTITY CASCADE`
    );
    await client.query("COMMIT");

    console.log(`\nDELETED: ${names.join(", ")}`);
    console.log("TEST DATA REMOVED. Admin login and settings are kept.");
    console.log("Next: npm run import-products");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Reset failed (nothing was deleted):", error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Reset failed:", error.message);
  process.exit(1);
});
