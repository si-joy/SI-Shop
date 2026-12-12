// SI SHOP DATABASE BACKUP
// Run: npm run backup
// Saves every business table to backups/si-shop-backup-YYYY-MM-DD_HH-MM.json
// Keep this file safe (Google Drive etc.). It contains customer data.
import dotenv from "dotenv";
import pg from "pg";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

dotenv.config({ path: ".env.server", quiet: true });

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing in .env.server");
  process.exit(1);
}

// Sessions and login accounts are not backed up on purpose
const TABLES = [
  "products",
  "orders",
  "order_items",
  "order_status_history",
  "si_shop_customers",
  "si_shop_customer_orders",
  "customer_profiles",
  "suppliers",
  "purchases",
  "purchase_items",
  "stock_movements",
  "expenses",
  "si_shop_settings",
];

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });

async function main() {
  const backup = {
    createdAt: new Date().toISOString(),
    tables: {},
  };

  for (const table of TABLES) {
    try {
      const result = await pool.query(`SELECT * FROM public.${table}`);
      backup.tables[table] = result.rows;
      console.log(`${table}: ${result.rows.length} rows`);
    } catch (error) {
      if (error.code === "42P01") {
        console.log(`${table}: not found (skipped)`);
        continue;
      }
      throw error;
    }
  }

  const stamp = new Date()
    .toLocaleString("sv-SE", { timeZone: "Asia/Dhaka" })
    .slice(0, 16)
    .replace(" ", "_")
    .replace(":", "-");

  const folder = path.resolve("backups");
  await mkdir(folder, { recursive: true });

  const file = path.join(folder, `si-shop-backup-${stamp}.json`);
  await writeFile(file, JSON.stringify(backup, null, 2), "utf8");

  console.log(`\nBACKUP SAVED: ${file}`);
}

main()
  .catch((error) => {
    console.error("Backup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
