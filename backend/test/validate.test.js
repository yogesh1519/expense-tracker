const { test } = require("node:test");
const assert = require("node:assert");
const { validateExpense, isMonth } = require("../src/validate");

const good = { title: "Lunch", amount: "250.50", category: "Food", date: "2026-12-01" };

test("accepts a valid expense and keeps the amount in rupees", () => {
  const { errors, value } = validateExpense(good);
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(value.amount, 250.5);
  assert.strictEqual(value.note, "");
});

test("trims title and note", () => {
  const { value } = validateExpense({ ...good, title: "  Tea  ", note: "  hi " });
  assert.strictEqual(value.title, "Tea");
  assert.strictEqual(value.note, "hi");
});

test("rejects bad titles", () => {
  assert.ok(validateExpense({ ...good, title: "  " }).errors.length);
  assert.ok(validateExpense({ ...good, title: "x".repeat(101) }).errors.length);
});

test("rejects bad amounts", () => {
  for (const amount of [0, -5, "abc", "", null, 0.001, 99999999]) {
    assert.ok(validateExpense({ ...good, amount }).errors.length, `amount ${amount}`);
  }
});

test("rejects unknown category, bad date, long note, missing body", () => {
  assert.ok(validateExpense({ ...good, category: "Gambling" }).errors.length);
  for (const date of ["01-12-2026", "2026-13-45", "", undefined]) {
    assert.ok(validateExpense({ ...good, date }).errors.length, `date ${date}`);
  }
  assert.ok(validateExpense({ ...good, note: "x".repeat(201) }).errors.length);
  assert.ok(validateExpense(undefined).errors.length);
});

test("rounds to 2 decimals without floating point errors", () => {
  assert.strictEqual(validateExpense({ ...good, amount: 0.1 + 0.2 }).value.amount, 0.3);
  assert.strictEqual(validateExpense({ ...good, amount: "10.456" }).value.amount, 10.46);
});

test("isMonth", () => {
  assert.ok(isMonth("2026-12"));
  for (const m of ["2026-13", "2026-1", "26-12", "", undefined]) assert.ok(!isMonth(m), String(m));
});
