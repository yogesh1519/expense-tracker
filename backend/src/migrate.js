const fs = require("fs");
const path = require("path");

// Applies every .sql file in /migrations once, in name order.
// Applied files are remembered in the schema_migrations table, so it is safe to run on every start.
// To change the database later, ADD a new file (002_..., 003_...). Never edit an applied one.
async function migrate(pool, dir = path.join(__dirname, "..", "migrations")) {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(727274)"); // one migrator at a time
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      const done = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [file]);
      if (done.rowCount) continue;
      const sql = fs.readFileSync(path.join(dir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log("Applied migration", file);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${file} failed: ${err.message}`);
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(727274)").catch(() => {});
    client.release();
  }
}

module.exports = { migrate };
