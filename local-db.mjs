// Cloudflare D1's interface on top of Node's built-in SQLite, for local dev and tests.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function localDb(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    run: async () => db.prepare(sql).run(...args),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
  });
  return { prepare: (sql) => wrap(sql) };
}
