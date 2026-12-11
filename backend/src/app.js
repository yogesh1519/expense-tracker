const express = require("express");
const { validateExpense, isMonth, CATEGORIES } = require("./validate");

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const str = (v) => (typeof v === "string" ? v : "");
const COLUMNS = "id, title, amount, category, note, to_char(spent_on, 'YYYY-MM-DD') AS date";
const toExpense = (r) => ({
  id: r.id, title: r.title, amount: Number(r.amount), category: r.category, note: r.note, date: r.date,
});

function monthRange(month) {
  const [y, m] = month.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return [`${month}-01`, `${ny}-${String(nm).padStart(2, "0")}-01`];
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, "Invalid id");
  return id;
}

function buildFilters(query) {
  const where = [];
  const params = [];
  const month = str(query.month);
  const category = str(query.category);
  const q = str(query.q).trim();

  if (month) {
    if (!isMonth(month)) throw new HttpError(400, "Invalid month (use YYYY-MM)");
    params.push(...monthRange(month));
    where.push(`spent_on >= $${params.length - 1} AND spent_on < $${params.length}`);
  }
  if (category) {
    if (!CATEGORIES.includes(category)) throw new HttpError(400, "Invalid category");
    params.push(category);
    where.push(`category = $${params.length}`);
  }
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
    where.push(`(title ILIKE $${params.length} OR note ILIKE $${params.length})`);
  }
  return { clause: where.length ? "WHERE " + where.join(" AND ") : "", params };
}

// Stops spreadsheet formula injection and handles quotes/commas.
function csvCell(value) {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function createApp(pool) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "10kb" }));

  app.get("/api/health", wrap(async (req, res) => {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  }));

  app.get("/api/categories", (req, res) => res.json(CATEGORIES));

  app.get("/api/expenses", wrap(async (req, res) => {
    const { clause, params } = buildFilters(req.query);
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM expenses ${clause} ORDER BY spent_on DESC, id DESC LIMIT 500`, params);
    res.json(rows.map(toExpense));
  }));

  app.post("/api/expenses", wrap(async (req, res) => {
    const { errors, value } = validateExpense(req.body);
    if (errors.length) throw new HttpError(400, errors.join("; "));
    const { rows } = await pool.query(
      `INSERT INTO expenses (title, amount, category, spent_on, note)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
      [value.title, value.amount, value.category, value.date, value.note]);
    res.status(201).json(toExpense(rows[0]));
  }));

  app.put("/api/expenses/:id", wrap(async (req, res) => {
    const id = parseId(req.params.id);
    const { errors, value } = validateExpense(req.body);
    if (errors.length) throw new HttpError(400, errors.join("; "));
    const { rows } = await pool.query(
      `UPDATE expenses SET title = $1, amount = $2, category = $3, spent_on = $4, note = $5
       WHERE id = $6 RETURNING ${COLUMNS}`,
      [value.title, value.amount, value.category, value.date, value.note, id]);
    if (!rows.length) throw new HttpError(404, "Expense not found");
    res.json(toExpense(rows[0]));
  }));

  app.delete("/api/expenses/:id", wrap(async (req, res) => {
    const result = await pool.query("DELETE FROM expenses WHERE id = $1", [parseId(req.params.id)]);
    if (!result.rowCount) throw new HttpError(404, "Expense not found");
    res.status(204).end();
  }));

  app.get("/api/summary", wrap(async (req, res) => {
    const month = str(req.query.month);
    let where = "";
    const params = [];
    if (month) {
      if (!isMonth(month)) throw new HttpError(400, "Invalid month (use YYYY-MM)");
      params.push(...monthRange(month));
      where = "WHERE spent_on >= $1 AND spent_on < $2";
    }
    const { rows } = await pool.query(
      `SELECT category, SUM(amount) AS total, COUNT(*)::int AS count
       FROM expenses ${where} GROUP BY category ORDER BY SUM(amount) DESC`, params);
    const categories = rows.map((r) => ({ category: r.category, total: Number(r.total), count: r.count }));
    res.json({
      total: Math.round(categories.reduce((s, c) => s + c.total, 0) * 100) / 100,
      count: categories.reduce((s, c) => s + c.count, 0),
      categories,
    });
  }));

  app.get("/api/summary/monthly", wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT to_char(date_trunc('month', spent_on), 'YYYY-MM') AS month, SUM(amount) AS total
       FROM expenses
       WHERE spent_on >= date_trunc('month', CURRENT_DATE) - INTERVAL '5 months'
       GROUP BY 1 ORDER BY 1`);
    res.json(rows.map((r) => ({ month: r.month, total: Number(r.total) })));
  }));

  app.get("/api/export.csv", wrap(async (req, res) => {
    const { clause, params } = buildFilters(req.query);
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM expenses ${clause} ORDER BY spent_on DESC, id DESC`, params);
    const lines = [["Date", "Title", "Category", "Amount", "Note"].join(",")];
    for (const r of rows) {
      lines.push([r.date, r.title, r.category, Number(r.amount).toFixed(2), r.note].map(csvCell).join(","));
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="expenses.csv"');
    res.send(lines.join("\r\n") + "\r\n");
  }));

  app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON" });
    console.error(err);
    res.status(500).json({ error: "Server error" });
  });

  return app;
}

module.exports = { createApp };
