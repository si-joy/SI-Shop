// ADMIN: DOWNLOAD A FULL COPY OF THE DATABASE (one JSON file)
// For a quick copy before a big change. The nightly encrypted backup runs
// on GitHub (see BACKUP.md).
const SKIP_TABLES = new Set(["session", "sessions", "user_sessions"]);

export function registerBackupRoutes(app, pool, requireAdmin) {
  app.get("/api/admin/backup", requireAdmin, async (req, res) => {
    let client;
    try {
      client = await pool.connect();
      // one consistent snapshot of every table
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");

      const tables = (
        await client.query(`
          SELECT table_name
          FROM information_schema.tables
          WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
          ORDER BY table_name
        `)
      ).rows
        .map((row) => row.table_name)
        .filter((name) => !SKIP_TABLES.has(name));

      const stamp = new Date()
        .toLocaleString("sv-SE", { timeZone: "Asia/Dhaka" })
        .replace(" ", "_")
        .replace(/:/g, "")
        .slice(0, 15);

      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="si-shop-backup-${stamp}.json"`);
      res.setHeader("Cache-Control", "no-store");

      res.write(`{"createdAt":${JSON.stringify(new Date().toISOString())},"tables":{`);
      for (const [index, table] of tables.entries()) {
        const rows = (await client.query(`SELECT * FROM public."${table.replace(/"/g, '""')}"`)).rows;
        res.write(`${index ? "," : ""}${JSON.stringify(table)}:${JSON.stringify(rows)}`);
      }
      res.write("}}");

      await client.query("COMMIT");
      res.end();
    } catch (error) {
      console.error("Backup download error:", error);
      if (client) await client.query("ROLLBACK").catch(() => {});
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: "Could not make the backup." });
      } else {
        res.end();
      }
    } finally {
      client?.release();
    }
  });
}
