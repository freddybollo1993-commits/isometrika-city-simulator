/**
 * Servidor local: sirve el juego y la API de partidas con una base de datos en un archivo, para
 * probar la nube sin tocar la de verdad. Uso: npm run dev   (PORT y DB_FILE son opcionales)
 *   npm run dev -- admin 1    da acceso al panel al jugador número 1 de la base de datos local
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, normalize, sep } from 'node:path';
import { openLocalD1 } from './local-d1.js';
import { handle } from '../server/api.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const db = openLocalD1(process.env.DB_FILE || `${root}.dev.sqlite`);
const [cmd, id] = process.argv.slice(2);
if (cmd === 'admin') {
  await db.prepare('UPDATE players SET admin = 1 WHERE id = ?').bind(Number(id)).all();
  console.log(`El jugador ${id} ya puede abrir el panel local.`);
  process.exit(0);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.aac': 'audio/aac' };
const port = Number(process.env.PORT) || 5180;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname.startsWith('/api/')) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
    const r = await handle(new Request(url, { method: req.method, headers: req.headers, body }), { DB: db });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  let file = normalize(root + decodeURIComponent(url.pathname));
  if (file.endsWith(sep)) file += 'index.html';
  else if (!extname(file)) file += '.html';
  const hidden = file.slice(root.length).startsWith('.'); // ni la base de datos ni .git
  try {
    if (!file.startsWith(root) || hidden) throw new Error('fuera');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': `${TYPES[extname(file)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(data);
  } catch (e) {
    res.writeHead(404);
    res.end('No existe');
  }
}).listen(port, '127.0.0.1', () => console.log(`Juego y API en http://localhost:${port}`));
