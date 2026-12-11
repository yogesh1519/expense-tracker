const { Pool } = require("pg");

// DATABASE_URL is used in CI; the POSTGRES_* variables are used in Docker Compose.
const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST || "db",
        user: process.env.POSTGRES_USER,
        password: process.env.POSTGRES_PASSWORD,
        database: process.env.POSTGRES_DB,
      }
);
pool.on("error", (err) => console.error("Idle database client error:", err.message));

module.exports = { pool };
