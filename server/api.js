/**
 * API DE PARTIDAS Y ACTIVIDAD
 * Funciona igual en Cloudflare (base de datos D1 en env.DB) y en local (scripts/dev-server.js).
 * El jugador se identifica con un código secreto que crea el servidor, sin correo ni contraseña.
 *
 *   GET    /api/health         ¿está lista la base de datos?
 *   POST   /api/player         crea un jugador y devuelve su código (única vez que se ve)
 *   GET    /api/me             datos del jugador y resumen de su partida guardada
 *   DELETE /api/me             borra al jugador y todo lo suyo
 *   GET    /api/save           descarga la partida
 *   POST   /api/sync           sube partida y actividad
 *   GET    /api/admin/players  lista de jugadores (solo administradores)
 *   GET    /api/admin/player   detalle de uno (?id=…)
 */

const MAX_BODY = 1_000_000;
const MAX_NEW_PLAYERS_PER_DAY = 500; // freno a quien intente llenar la base de datos
const MAX = { cities: 5, days: 200, events: 200 };
const LEVELS = ['easy', 'normal', 'hard'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 letras sin las que se confunden (I, O, 0, 1)
const DAY_MS = 86400000;

class ApiError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    this.status = status;
    this.extra = extra;
  }
}

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

// ---------------------------------------------------------------------------
// Validación: nada de lo que llega se guarda sin acotar
// ---------------------------------------------------------------------------

const int = (v, min = -1e12, max = 1e12) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : Math.max(0, min);
};
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const level = (v) => (LEVELS.includes(v) ? v : 'normal');
const cityId = (v) => {
  if (typeof v !== 'string' || !/^[\w-]{8,40}$/.test(v)) throw new ApiError(400, 'ciudad_invalida');
  return v;
};
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === 'object') : []);

/** Contadores de la ciudad: solo números y textos cortos, con un máximo de campos. */
function cleanStats(stats) {
  const out = {};
  for (const [k, v] of Object.entries(stats && typeof stats === 'object' ? stats : {}).slice(0, 40)) {
    if (!/^\w{1,24}$/.test(k)) continue;
    if (typeof v === 'number') out[k] = int(v);
    else if (typeof v === 'string') out[k] = text(v, 24);
  }
  return JSON.stringify(out);
}

async function readJson(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY) throw new ApiError(413, 'demasiado_grande');
  try {
    const body = JSON.parse(raw || '{}');
    if (body && typeof body === 'object') return body;
  } catch (e) { /* se responde abajo */ }
  throw new ApiError(400, 'json_invalido');
}

// ---------------------------------------------------------------------------
// Jugadores
// ---------------------------------------------------------------------------

/** El código sin guiones ni espacios, en mayúsculas. */
export const normalizeCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function hashCode(code) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`isometrica:${normalizeCode(code)}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16)); // 32 letras: 5 bits cada una, 80 en total
  return [...bytes].map((b) => ALPHABET[b % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
}

async function requirePlayer(request, db) {
  const m = /^Bearer\s+(.+)$/i.exec(request.headers.get('Authorization') || '');
  if (!m || normalizeCode(m[1]).length !== 16) throw new ApiError(401, 'sin_codigo');
  const player = await db.prepare('SELECT * FROM players WHERE key_hash = ?').bind(await hashCode(m[1])).first();
  if (!player) throw new ApiError(401, 'codigo_desconocido');
  return player;
}

async function createPlayer(request, db, now) {
  const body = await readJson(request);
  const today = await db.prepare('SELECT COUNT(*) AS n FROM players WHERE created_at > ?').bind(now - DAY_MS).first();
  if (today.n >= MAX_NEW_PLAYERS_PER_DAY) throw new ApiError(429, 'demasiados_jugadores');
  const code = newCode();
  const row = await db.prepare('INSERT INTO players (key_hash, name, device, created_at, last_seen) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .bind(await hashCode(code), text(body.name, 20) || null, body.device === 'movil' ? 'movil' : 'ordenador', now, now).first();
  return json({ code, number: row.id }, 201);
}

const saveMeta = (db, id) => db.prepare('SELECT rev, city_id AS cityId, difficulty, day, population, stamp, saved_at AS savedAt FROM saves WHERE player_id = ?').bind(id).first();

async function removePlayer(db, id) {
  await db.batch([
    db.prepare('DELETE FROM events WHERE city_id IN (SELECT id FROM cities WHERE player_id = ?)').bind(id),
    db.prepare('DELETE FROM city_days WHERE city_id IN (SELECT id FROM cities WHERE player_id = ?)').bind(id),
    db.prepare('DELETE FROM cities WHERE player_id = ?').bind(id),
    db.prepare('DELETE FROM saves WHERE player_id = ?').bind(id),
    db.prepare('DELETE FROM players WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
}

// ---------------------------------------------------------------------------
// Sincronización
// ---------------------------------------------------------------------------

/** Guarda la partida si nadie la cambió desde otro dispositivo. Devuelve { rev } o { conflict }. */
async function storeSave(db, player, save, base, force, now) {
  if (typeof save.data !== 'string' || save.data.length < 10) throw new ApiError(400, 'partida_invalida');
  const values = [cityId(save.cityId), level(save.difficulty), int(save.day, 1), int(save.population, 0), text(save.stamp, 24), save.data, now];
  const known = int(base, 0);
  // Cada orden comprueba la revisión al escribir: dos dispositivos a la vez no se pisan
  let row;
  if (force) {
    row = await db.prepare(`INSERT INTO saves (player_id, rev, city_id, difficulty, day, population, stamp, data, saved_at) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (player_id) DO UPDATE SET rev = rev + 1, city_id = excluded.city_id, difficulty = excluded.difficulty, day = excluded.day,
      population = excluded.population, stamp = excluded.stamp, data = excluded.data, saved_at = excluded.saved_at RETURNING rev`).bind(player.id, ...values).first();
  } else if (known) {
    row = await db.prepare(`UPDATE saves SET rev = rev + 1, city_id = ?, difficulty = ?, day = ?, population = ?, stamp = ?, data = ?, saved_at = ?
      WHERE player_id = ? AND rev = ? RETURNING rev`).bind(...values, player.id, known).first();
  } else {
    row = await db.prepare(`INSERT INTO saves (player_id, rev, city_id, difficulty, day, population, stamp, data, saved_at) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (player_id) DO NOTHING RETURNING rev`).bind(player.id, ...values).first();
  }
  return row ? { rev: row.rev } : { conflict: await saveMeta(db, player.id) };
}

async function sync(request, db, now) {
  const player = await requirePlayer(request, db);
  const body = await readJson(request);
  const cities = list(body.cities, MAX.cities).map((c) => ({ ...c, id: cityId(c.id) }));

  // Nadie puede escribir en la ciudad de otro jugador
  const own = new Set();
  for (const c of cities) {
    const row = await db.prepare(`INSERT INTO cities (id, player_id, difficulty, started_at, last_at, day, population, happiness, state_funds, corp_funds, stats)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET last_at = excluded.last_at, day = excluded.day, population = excluded.population, happiness = excluded.happiness,
      state_funds = excluded.state_funds, corp_funds = excluded.corp_funds, stats = excluded.stats WHERE player_id = excluded.player_id RETURNING id`)
      .bind(c.id, player.id, level(c.difficulty), int(c.startedAt, 0, now), now, int(c.day, 1), int(c.population, 0), int(c.happiness, 0, 100),
        int(c.stateFunds), int(c.corpFunds), cleanStats(c.stats)).first();
    if (row) own.add(c.id);
  }

  const name = text(body.name, 20);
  const batch = [db.prepare('UPDATE players SET last_seen = ?, name = COALESCE(?, name) WHERE id = ?').bind(now, name || null, player.id)];
  for (const d of list(body.days, MAX.days)) {
    if (!own.has(d.cityId)) continue;
    batch.push(db.prepare('INSERT OR REPLACE INTO city_days (city_id, day, population, happiness, state_funds, corp_funds, unemployment) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(d.cityId, int(d.day, 1), int(d.population, 0), int(d.happiness, 0, 100), int(d.stateFunds), int(d.corpFunds), int(d.unemployment, 0, 100)));
  }
  for (const e of list(body.events, MAX.events)) {
    if (!own.has(e.cityId) || !/^\w{2,20}$/.test(e.type)) continue;
    batch.push(db.prepare('INSERT OR REPLACE INTO events (city_id, at, type, day, detail) VALUES (?, ?, ?, ?, ?)')
      .bind(e.cityId, int(e.at, 0, now), e.type, int(e.day, 1), text(e.detail, e.type === 'informe' ? 700 : 80) || null));
  }
  await db.batch(batch);

  const saved = body.save ? await storeSave(db, player, body.save, body.base, body.force === true, now) : {};
  // La actividad ya quedó guardada aunque la partida choque con la de otro dispositivo
  return json({ ok: !saved.conflict, admin: !!player.admin, ...saved }, saved.conflict ? 409 : 200);
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

const cityRow = (c) => {
  let stats = {};
  try { stats = JSON.parse(c.stats); } catch (e) { /* sin contadores */ }
  return { id: c.id, difficulty: c.difficulty, startedAt: c.started_at, lastAt: c.last_at, day: c.day, population: c.population, happiness: c.happiness, stateFunds: c.state_funds, corpFunds: c.corp_funds, stats };
};

async function requireAdmin(request, db) {
  const player = await requirePlayer(request, db);
  if (!player.admin) throw new ApiError(403, 'solo_administrador', { number: player.id });
  return player;
}

async function adminPlayers(request, db) {
  await requireAdmin(request, db);
  const total = await db.prepare('SELECT COUNT(*) AS n FROM players').first();
  const { results: players } = await db.prepare('SELECT id, name, device, created_at, last_seen FROM players ORDER BY last_seen DESC LIMIT 500').all();
  const { results: cities } = await db.prepare(`SELECT * FROM cities WHERE player_id IN
    (SELECT id FROM players ORDER BY last_seen DESC LIMIT 500) ORDER BY last_at DESC LIMIT 3000`).all();
  const byPlayer = new Map();
  for (const c of cities) byPlayer.set(c.player_id, [...(byPlayer.get(c.player_id) || []), cityRow(c)]);
  return json({
    total: total.n,
    players: players.map((p) => ({ number: p.id, name: p.name, device: p.device, createdAt: p.created_at, lastSeen: p.last_seen, cities: byPlayer.get(p.id) || [] })),
  });
}

async function adminPlayer(request, db, url) {
  await requireAdmin(request, db);
  const id = int(url.searchParams.get('id'), 0);
  const { results: cities } = await db.prepare('SELECT * FROM cities WHERE player_id = ? ORDER BY last_at DESC LIMIT 20').bind(id).all();
  const out = [];
  for (const c of cities.slice(0, 5)) {
    const [days, events] = await db.batch([
      db.prepare('SELECT day, population, happiness, state_funds AS stateFunds, corp_funds AS corpFunds, unemployment FROM city_days WHERE city_id = ? ORDER BY day LIMIT 1000').bind(c.id),
      db.prepare('SELECT at, type, day, detail FROM events WHERE city_id = ? ORDER BY at DESC LIMIT 60').bind(c.id),
    ]);
    out.push({ ...cityRow(c), days: days.results, events: events.results });
  }
  return json({ number: id, cities: out });
}

// ---------------------------------------------------------------------------

async function route(request, env) {
  const url = new URL(request.url);
  const db = env.DB;
  if (!db) throw new ApiError(503, 'sin_base_de_datos');
  const now = Date.now();
  const key = `${request.method} ${url.pathname.replace(/\/+$/, '')}`;
  switch (key) {
    case 'GET /api/health':
      await db.prepare('SELECT id FROM players LIMIT 1').first();
      return json({ ok: true });
    case 'POST /api/player': return createPlayer(request, db, now);
    case 'GET /api/me': {
      const p = await requirePlayer(request, db);
      return json({ number: p.id, name: p.name, admin: !!p.admin, save: await saveMeta(db, p.id) });
    }
    case 'DELETE /api/me': return removePlayer(db, (await requirePlayer(request, db)).id);
    case 'GET /api/save': {
      const p = await requirePlayer(request, db);
      const row = await db.prepare('SELECT rev, data FROM saves WHERE player_id = ?').bind(p.id).first();
      if (!row) throw new ApiError(404, 'sin_partida');
      return json(row);
    }
    case 'POST /api/sync': return sync(request, db, now);
    case 'GET /api/admin/players': return adminPlayers(request, db);
    case 'GET /api/admin/player': return adminPlayer(request, db, url);
    default: throw new ApiError(404, 'no_existe');
  }
}

export async function handle(request, env) {
  try {
    return await route(request, env);
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message, ...e.extra }, e.status);
    console.error('API:', e);
    return json({ error: 'fallo_interno' }, 500);
  }
}
