// To-do list app v2: plain Node http + PostgreSQL (pg).
// All DB settings come from environment variables: nothing secret lives in the image.
const http = require("http");
const os = require("os");
const { Pool } = require("pg");

const TITLE = "My to-do list"; // version 2.1: change this title
const PORT = process.env.PORT || 3000;

const pool = new Pool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: 5432,
});

async function ensureTable() {
  await pool.query(
    "CREATE TABLE IF NOT EXISTS todos (id SERIAL PRIMARY KEY, title TEXT NOT NULL, done BOOLEAN DEFAULT false)"
  );
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1e5) req.destroy();
    });
    req.on("end", () => resolve(new URLSearchParams(data)));
    req.on("error", reject);
  });
}

function page(todos) {
  const items = todos
    .map(
      (t) => `
      <li class="flex items-center gap-3 py-2 border-b">
        <form method="POST" action="/toggle"><input type="hidden" name="id" value="${t.id}">
          <button class="w-6 h-6 rounded border ${t.done ? "bg-green-500 text-white" : ""}">${t.done ? "✓" : ""}</button></form>
        <span class="flex-1 ${t.done ? "line-through text-gray-400" : ""}">${esc(t.title)}</span>
        <form method="POST" action="/delete"><input type="hidden" name="id" value="${t.id}">
          <button class="text-red-500 text-sm">delete</button></form>
      </li>`
    )
    .join("");
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(TITLE)}</title>
<script src="https://cdn.tailwindcss.com"></script></head>
<body class="bg-gray-100 min-h-screen flex justify-center p-8">
  <main class="bg-white rounded-xl shadow p-6 w-full max-w-md">
    <h1 class="text-2xl font-bold mb-1">${esc(TITLE)}</h1>
    <p class="text-sm text-gray-500 mb-4">${todos.length} task(s) · served by container ${esc(os.hostname())}</p>
    <form method="POST" action="/add" class="flex gap-2 mb-4">
      <input name="title" required placeholder="New task" class="flex-1 border rounded px-3 py-2">
      <button class="bg-blue-600 text-white rounded px-4">Add</button>
    </form>
    <ul>${items}</ul>
  </main>
</body></html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    await ensureTable();
    if (req.method === "POST") {
      const form = await readBody(req);
      if (req.url === "/add" && form.get("title")) {
        await pool.query("INSERT INTO todos (title) VALUES ($1)", [form.get("title").trim()]);
      } else if (req.url === "/toggle") {
        await pool.query("UPDATE todos SET done = NOT done WHERE id = $1", [form.get("id")]);
      } else if (req.url === "/delete") {
        await pool.query("DELETE FROM todos WHERE id = $1", [form.get("id")]);
      }
      res.writeHead(303, { Location: "/" });
      return res.end();
    }
    const { rows } = await pool.query("SELECT id, title, done FROM todos ORDER BY id");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(page(rows));
  } catch (err) {
    console.error(err.message);
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Database error: " + err.message);
  }
});

server.listen(PORT, () => console.log(`todo-web listening on port ${PORT}`));

// Stop cleanly on docker stop (SIGTERM)
process.on("SIGTERM", () => server.close(() => pool.end().then(() => process.exit(0))));
