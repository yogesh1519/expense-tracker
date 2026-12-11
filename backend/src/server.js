const { pool } = require("./db");
const { migrate } = require("./migrate");
const { createApp } = require("./app");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function start() {
  // The database container may still be starting: retry for about a minute.
  for (let attempt = 1; ; attempt++) {
    try {
      await migrate(pool);
      break;
    } catch (err) {
      if (attempt >= 30) throw err;
      console.log(`Database not ready (attempt ${attempt}): ${err.message}`);
      await sleep(2000);
    }
  }
  const server = createApp(pool).listen(3000, () => console.log("API listening on port 3000"));

  const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((err) => {
  console.error("Startup failed:", err.message);
  process.exit(1);
});
