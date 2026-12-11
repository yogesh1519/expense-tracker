// Integration tests: they run against a REAL PostgreSQL database (DATABASE_URL).
// In GitHub Actions a Postgres service provides it. Locally they are skipped if it is not set.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { Pool } = require("pg");
const { migrate } = require("../src/migrate");
const { createApp } = require("../src/app");

const url = process.env.DATABASE_URL;
const skip = url ? false : "DATABASE_URL not set";
let pool, server, base;

before(async () => {
  if (skip) return;
  pool = new Pool({ connectionString: url });
  await pool.query("DROP TABLE IF EXISTS expenses, schema_migrations");
  await migrate(pool);
  await new Promise((resolve) => { server = createApp(pool).listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (skip) return;
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

const send = (method, path, body) =>
  fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const make = (o = {}) => ({ title: "Lunch", amount: "100", category: "Food", date: "2026-12-05", ...o });

test("health check reaches the database", { skip }, async () => {
  const res = await send("GET", "/api/health");
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(await res.json(), { status: "ok" });
});

test("migrations are safe to run twice", { skip }, async () => {
  await migrate(pool);
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM schema_migrations");
  assert.strictEqual(rows[0].n, 1);
});

test("creates an expense and returns the amount in rupees", { skip }, async () => {
  const res = await send("POST", "/api/expenses", make({ amount: "250.50", note: "with friends" }));
  assert.strictEqual(res.status, 201);
  const e = await res.json();
  assert.strictEqual(e.amount, 250.5);
  assert.strictEqual(e.date, "2026-12-05");
  assert.strictEqual(e.note, "with friends");
});

test("rejects invalid input with a clear message", { skip }, async () => {
  const res = await send("POST", "/api/expenses", make({ amount: "-1", category: "Nope" }));
  assert.strictEqual(res.status, 400);
  assert.match((await res.json()).error, /Amount/);
  assert.strictEqual((await send("PUT", "/api/expenses/abc", make())).status, 400);
});

test("filters by month, category and search text", { skip }, async () => {
  await send("POST", "/api/expenses", make({ title: "Bus ticket", category: "Travel", date: "2026-11-20", amount: "50" }));
  await send("POST", "/api/expenses", make({ title: "50% off sale", category: "Shopping", date: "2026-12-07", amount: "75" }));
  const get = async (qs) => (await send("GET", "/api/expenses" + qs)).json();

  assert.ok((await get("?month=2026-11")).every((e) => e.date.startsWith("2026-11")));
  assert.ok((await get("?category=Travel")).every((e) => e.category === "Travel"));
  const found = await get("?q=bus");
  assert.strictEqual(found.length, 1);
  assert.strictEqual((await get("?q=50%25")).length, 1); // % is searched literally
  assert.strictEqual((await send("GET", "/api/expenses?month=bad")).status, 400);
});

test("updates and deletes an expense", { skip }, async () => {
  const created = await (await send("POST", "/api/expenses", make({ title: "Old" }))).json();
  const updated = await (await send("PUT", `/api/expenses/${created.id}`, make({ title: "New", amount: "12.34" }))).json();
  assert.strictEqual(updated.title, "New");
  assert.strictEqual(updated.amount, 12.34);
  assert.strictEqual((await send("DELETE", `/api/expenses/${created.id}`)).status, 204);
  assert.strictEqual((await send("DELETE", `/api/expenses/${created.id}`)).status, 404);
  assert.strictEqual((await send("PUT", `/api/expenses/${created.id}`, make())).status, 404);
});

test("summary adds decimals exactly", { skip }, async () => {
  await pool.query("DELETE FROM expenses");
  await send("POST", "/api/expenses", make({ amount: "10.10", category: "Bills" }));
  await send("POST", "/api/expenses", make({ amount: "20.20", category: "Bills" }));
  await send("POST", "/api/expenses", make({ amount: "5", category: "Food" }));
  const s = await (await send("GET", "/api/summary?month=2026-12")).json();
  assert.strictEqual(s.total, 35.3);
  assert.strictEqual(s.count, 3);
  assert.deepStrictEqual(s.categories[0], { category: "Bills", total: 30.3, count: 2 });
  assert.strictEqual((await send("GET", "/api/summary/monthly")).status, 200);
});

test("CSV export escapes formulas and quotes", { skip }, async () => {
  await pool.query("DELETE FROM expenses");
  await send("POST", "/api/expenses", make({ title: '=HYPERLINK("x")', note: "a,b" }));
  const res = await send("GET", "/api/export.csv");
  assert.match(res.headers.get("content-type"), /text\/csv/);
  const text = await res.text();
  assert.ok(text.startsWith("Date,Title,Category,Amount,Note"));
  assert.ok(text.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(text.includes('"a,b"'));
});

test("unknown API route returns JSON 404", { skip }, async () => {
  const res = await send("GET", "/api/nothing");
  assert.strictEqual(res.status, 404);
  assert.deepStrictEqual(await res.json(), { error: "Not found" });
});
