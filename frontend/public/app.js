const $ = (s) => document.querySelector(s);
const money = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(n);
const CAT = {
  Food: ["🍔", "#ffedd5"], Travel: ["✈️", "#e0f2fe"], Bills: ["🧾", "#ede9fe"],
  Shopping: ["🛍️", "#fce7f3"], Health: ["💊", "#dcfce7"], Other: ["📦", "#e2e8f0"], Other: ["📦", "#e2e8f0"],
};
const iconEl = (cat) => {
  const [emoji, bg] = CAT[cat] || CAT.Other;
  return el("span", { class: "ico", style: `background:${bg}` }, emoji);
};

// Builds DOM nodes safely: text is never parsed as HTML.
function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...kids);
  return node;
}

async function api(path, options) {
  let res;
  try {
    res = await fetch("/api" + path, options);
  } catch {
    throw new Error("Cannot reach the server. Check your connection.");
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}

let editingId = null;
const showBanner = (msg) => { $("#banner").textContent = msg; $("#banner").hidden = !msg; };

function filterQuery() {
  const p = new URLSearchParams();
  if ($("#month").value) p.set("month", $("#month").value);
  if ($("#fcategory").value) p.set("category", $("#fcategory").value);
  if ($("#search").value.trim()) p.set("q", $("#search").value.trim());
  return p.toString();
}

function renderList(items) {
  const list = $("#list");
  list.replaceChildren();
  $("#empty").hidden = items.length > 0;
  for (const e of items) {
    list.append(
      el("li", {},
        iconEl(e.category),
        el("div", { class: "info" },
          el("div", {}, e.title),
          el("div", { class: "meta" }, `${e.category} · ${e.date}${e.note ? " · " + e.note : ""}`)),
        el("span", { class: "money" }, money(e.amount)),
        el("button", { class: "small edit", onclick: () => startEdit(e) }, "Edit"),
        el("button", { class: "small del", onclick: () => remove(e) }, "Delete"))
    );
  }
}

function renderSummary(s) {
  $("#total").textContent = money(s.total);
  $("#count").textContent = String(s.count);
  $("#top").textContent = s.categories.length ? s.categories[0].category : "-";
  const box = $("#bycat");
  box.replaceChildren();
  if (!s.categories.length) box.append(el("p", { class: "muted" }, "No data for this month."));
  const max = Math.max(...s.categories.map((c) => c.total), 1);
  for (const c of s.categories) {
    box.append(el("div", { class: "bar-row" },
      el("span", {}, (CAT[c.category] || CAT.Other)[0] + " " + c.category),
      el("div", { class: "bar" }, el("span", { style: `width:${(c.total / max) * 100}%` })),
      el("span", { class: "amt" }, money(c.total))));
  }
}

function renderMonthly(rows) {
  const byMonth = new Map(rows.map((r) => [r.month, r.total]));
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const max = Math.max(...months.map((m) => byMonth.get(m) || 0), 1);
  const box = $("#bymonth");
  box.replaceChildren();
  for (const m of months) {
    const v = byMonth.get(m) || 0;
    box.append(el("div", { class: "mcol", title: `${m}: ${money(v)}` },
      el("div", { class: "col", style: `height:${(v / max) * 85}%` }),
      el("span", {}, m.slice(5))));
  }
}

async function refresh() {
  const q = filterQuery();
  const month = $("#month").value ? "?month=" + $("#month").value : "";
  $("#export").href = "/api/export.csv" + (q ? "?" + q : "");
  try {
    const [items, summary, monthly] = await Promise.all([
      api("/expenses" + (q ? "?" + q : "")), api("/summary" + month), api("/summary/monthly"),
    ]);
    renderList(items);
    renderSummary(summary);
    renderMonthly(monthly);
    showBanner("");
  } catch (err) {
    showBanner(err.message);
  }
}

function startEdit(e) {
  editingId = e.id;
  $("#title").value = e.title;
  $("#amount").value = e.amount;
  $("#category").value = e.category;
  $("#date").value = e.date;
  $("#note").value = e.note;
  $("#formTitle").textContent = "Edit expense";
  $("#save").textContent = "Save changes";
  $("#cancel").hidden = false;
  $("#form").scrollIntoView({ behavior: "smooth" });
}

function resetForm() {
  editingId = null;
  $("#form").reset();
  $("#date").value = new Date().toLocaleDateString("en-CA");
  $("#formTitle").textContent = "Add expense";
  $("#save").textContent = "Add expense";
  $("#cancel").hidden = true;
}

async function remove(e) {
  if (!confirm(`Delete "${e.title}"?`)) return;
  try { await api("/expenses/" + e.id, { method: "DELETE" }); } catch (err) { showBanner(err.message); }
  refresh();
}

$("#form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const err = $("#error");
  err.hidden = true;
  const body = JSON.stringify({
    title: $("#title").value, amount: $("#amount").value, category: $("#category").value,
    date: $("#date").value, note: $("#note").value,
  });
  try {
    await api(editingId ? "/expenses/" + editingId : "/expenses", {
      method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body,
    });
    resetForm();
    refresh();
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
});

$("#cancel").addEventListener("click", resetForm);
let timer;
$("#search").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(refresh, 250); });
$("#month").addEventListener("change", refresh);
$("#fcategory").addEventListener("change", refresh);

(async function init() {
  $("#month").value = new Date().toLocaleDateString("en-CA").slice(0, 7);
  resetForm();
  try {
    const cats = await api("/categories");
    for (const c of cats) {
      $("#category").append(el("option", { value: c }, c));
      $("#fcategory").append(el("option", { value: c }, c));
    }
  } catch (err) {
    showBanner(err.message);
  }
  refresh();
})();
