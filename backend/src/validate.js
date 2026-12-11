const CATEGORIES = ["Food", "Travel", "Bills", "Shopping", "Health", "Other"];

const isMonth = (s) => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const isDate = (s) =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

// Validates the body of POST/PUT. The amount is in rupees, rounded to 2 decimals.
function validateExpense(body) {
  const b = body || {};
  const errors = [];

  const title = typeof b.title === "string" ? b.title.trim() : "";
  if (!title || title.length > 100) errors.push("Title is required (max 100 characters)");

  const amount = Number(b.amount);
  if (!Number.isFinite(amount) || amount < 0.01 || amount > 10000000) {
    errors.push("Amount must be between 0.01 and 10,000,000");
  }

  if (!CATEGORIES.includes(b.category)) errors.push("Invalid category");
  if (!isDate(b.date)) errors.push("Date must be in YYYY-MM-DD format");

  const note = typeof b.note === "string" ? b.note.trim() : "";
  if (note.length > 200) errors.push("Note must be 200 characters or less");

  return {
    errors,
    value: { title, amount: Math.round(amount * 100) / 100, category: b.category, date: b.date, note },
  };
}

module.exports = { validateExpense, isMonth, CATEGORIES };
