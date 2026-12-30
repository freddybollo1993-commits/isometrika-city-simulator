-- BASE DE DATOS DE ISOMETRICA (Cloudflare D1, SQLite)
-- Partidas en la nube y registro de actividad. No guarda correos, direcciones IP ni datos personales:
-- cada jugador es un número y un alias opcional; su código secreto solo se guarda resumido (SHA-256).

CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key_hash TEXT NOT NULL UNIQUE,
  name TEXT,
  device TEXT,
  admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS players_created ON players (created_at);

-- La partida actual de cada jugador (texto comprimido). rev sube en cada guardado: evita que un
-- dispositivo pise sin querer lo guardado por otro.
CREATE TABLE IF NOT EXISTS saves (
  player_id INTEGER PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
  rev INTEGER NOT NULL,
  city_id TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  day INTEGER NOT NULL,
  population INTEGER NOT NULL,
  stamp TEXT, -- marca del envío, para que un dispositivo reconozca su propia partida
  data TEXT NOT NULL,
  saved_at INTEGER NOT NULL
);

-- Cada ciudad fundada, con el nivel elegido y los contadores que miden cómo le va (stats, en JSON).
CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  difficulty TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  day INTEGER NOT NULL,
  population INTEGER NOT NULL,
  happiness INTEGER NOT NULL,
  state_funds INTEGER NOT NULL,
  corp_funds INTEGER NOT NULL,
  stats TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cities_player ON cities (player_id, last_at);

-- Foto de la ciudad cada pocos días, para dibujar su evolución.
CREATE TABLE IF NOT EXISTS city_days (
  city_id TEXT NOT NULL REFERENCES cities (id) ON DELETE CASCADE,
  day INTEGER NOT NULL,
  population INTEGER NOT NULL,
  happiness INTEGER NOT NULL,
  state_funds INTEGER NOT NULL,
  corp_funds INTEGER NOT NULL,
  unemployment INTEGER NOT NULL,
  PRIMARY KEY (city_id, day)
) WITHOUT ROWID;

-- Momentos destacados: quiebras, misiones, criaturas, multas, crisis…
CREATE TABLE IF NOT EXISTS events (
  city_id TEXT NOT NULL REFERENCES cities (id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  type TEXT NOT NULL,
  day INTEGER NOT NULL,
  detail TEXT,
  PRIMARY KEY (city_id, at, type)
) WITHOUT ROWID;
