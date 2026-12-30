/**
 * Base de datos local con la misma interfaz que Cloudflare D1, sobre el SQLite que trae Node.
 * Sirve para las pruebas (en memoria) y para jugar en local (en un archivo).
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function openLocalD1(file = ':memory:') {
  const sqlite = new DatabaseSync(file);
  sqlite.exec('PRAGMA foreign_keys = ON'); // igual que D1
  sqlite.exec(readFileSync(new URL('../server/schema.sql', import.meta.url), 'utf8'));
  const statement = (sql, args = []) => ({
    bind: (...values) => statement(sql, values),
    run() { return { success: true, results: sqlite.prepare(sql).all(...args) }; },
    async all() { return this.run(); },
    async first() { return sqlite.prepare(sql).get(...args) || null; },
  });
  return {
    prepare: (sql) => statement(sql),
    /** Todas o ninguna, como en D1. */
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const out = statements.map((s) => s.run());
        sqlite.exec('COMMIT');
        return out;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    },
    exec: (sql) => sqlite.exec(sql),
    close: () => sqlite.close(),
  };
}
