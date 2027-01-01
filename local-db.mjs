// Cloudflare D1's interface on top of Node's built-in SQLite, for local dev and tests.
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';

// Runs each file in migrations/ once, in order, like `wrangler d1 migrations apply` does for the live database.
function migrate(db) {
  const dir = new URL('./migrations/', import.meta.url);
  db.exec('CREATE TABLE IF NOT EXISTS d1_migrations (name TEXT PRIMARY KEY)');
  const done = new Set(db.prepare('SELECT name FROM d1_migrations').all().map((r) => r.name));
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql') && !done.has(f)).sort()) {
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(new URL(name, dir), 'utf8'));
      db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').run(name);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error(`Migration ${name} failed: ${e.message}`);
    }
  }
}

export function localDb(file = ':memory:') {
  const db = new DatabaseSync(file);
  migrate(db);
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    run: async () => db.prepare(sql).run(...args),
    runNow: () => db.prepare(sql).run(...args), // only for batch below; D1 doesn't have it
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
  });
  // All or nothing, like D1's. Nothing in it waits, so no other query can slip into the transaction.
  const batch = async (statements) => {
    db.exec('BEGIN');
    try {
      const results = statements.map((s) => s.runNow());
      db.exec('COMMIT');
      return results;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };
  return { prepare: (sql) => wrap(sql), batch };
}
