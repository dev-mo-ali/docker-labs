// To-do list app: Node.js + PostgreSQL (no framework, one dependency: pg)
const http = require('http');
const os = require('os');
const { Pool } = require('pg');

const TITLE = 'My to-do list'; // change this text for the next version (2.1)
const PORT = process.env.PORT || 3000;

// The connection comes from environment variables: no password in the image
const pool = new Pool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function page() {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS todos (id serial PRIMARY KEY, title text NOT NULL, done boolean NOT NULL DEFAULT false)'
  );
  const { rows } = await pool.query('SELECT id, title, done FROM todos ORDER BY id');
  const items = rows
    .map(
      (t) => `
      <li class="flex items-center gap-2 py-2 border-b">
        <form method="post" action="/toggle"><input type="hidden" name="id" value="${t.id}">
          <button class="w-6">${t.done ? '&#9745;' : '&#9744;'}</button></form>
        <span class="flex-1 ${t.done ? 'line-through text-gray-400' : ''}">${esc(t.title)}</span>
        <form method="post" action="/delete"><input type="hidden" name="id" value="${t.id}">
          <button class="text-red-500">&times;</button></form>
      </li>`
    )
    .join('');
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(TITLE)}</title>
<script src="https://cdn.tailwindcss.com"></script></head>
<body class="bg-gray-100">
  <main class="max-w-md mx-auto mt-10 bg-white p-6 rounded shadow">
    <h1 class="text-2xl font-bold mb-4">${esc(TITLE)}</h1>
    <form method="post" action="/add" class="flex gap-2 mb-4">
      <input name="title" required class="flex-1 border rounded px-2 py-1" placeholder="New task">
      <button class="bg-blue-600 text-white px-3 rounded">Add</button>
    </form>
    <ul>${items}</ul>
    <p class="text-xs text-gray-400 mt-4">Served by container ${esc(os.hostname())}</p>
  </main>
</body></html>`;
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(new URLSearchParams(data)));
  });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (req.url === '/add' && body.get('title')) {
        await pool.query('INSERT INTO todos (title) VALUES ($1)', [body.get('title')]);
      } else if (req.url === '/toggle') {
        await pool.query('UPDATE todos SET done = NOT done WHERE id = $1', [body.get('id')]);
      } else if (req.url === '/delete') {
        await pool.query('DELETE FROM todos WHERE id = $1', [body.get('id')]);
      }
      res.writeHead(303, { Location: '/' });
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(await page());
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No answer from the database: ' + err.message);
  }
});

server.listen(PORT, () => console.log(`The to-do app listens on port ${PORT}`));
process.on('SIGTERM', () => process.exit(0));
