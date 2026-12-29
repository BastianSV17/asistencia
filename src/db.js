import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
if (existsSync('.env')) process.loadEnvFile('.env');
const path = process.env.DB_PATH || './database/attendance.sqlite';
mkdirSync(dirname(path) + '/backups', { recursive: true });
export const db = new DatabaseSync(path);
db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT UNIQUE NOT NULL, hash TEXT NOT NULL, role TEXT CHECK(role IN('admin','user')), active INTEGER DEFAULT 1, device TEXT, device_at INTEGER, created INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER REFERENCES users, expires INTEGER);
CREATE TABLE IF NOT EXISTS locations(id INTEGER PRIMARY KEY, name TEXT, lat REAL, lng REAL, radius REAL CHECK(radius>0));
CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY, name TEXT, start INTEGER, location_id INTEGER NOT NULL REFERENCES locations);
CREATE TABLE IF NOT EXISTS assignments(id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users, service_id INTEGER REFERENCES services, UNIQUE(user_id,service_id));
CREATE TABLE IF NOT EXISTS attendance(id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users, service_id INTEGER REFERENCES services, at INTEGER, status TEXT, note TEXT, admin_id INTEGER, UNIQUE(user_id,service_id));
CREATE TABLE IF NOT EXISTS fines(id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users, service_id INTEGER REFERENCES services, amount REAL, reason TEXT, at INTEGER);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, data TEXT, prev TEXT, hash TEXT);`);
db.exec(`CREATE TABLE IF NOT EXISTS groups(id INTEGER PRIMARY KEY, name TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS members(group_id INTEGER REFERENCES groups, user_id INTEGER REFERENCES users, UNIQUE(group_id,user_id));
CREATE TABLE IF NOT EXISTS kinds(id INTEGER PRIMARY KEY, name TEXT UNIQUE, time TEXT, location_id INTEGER REFERENCES locations, tiers TEXT, absent REAL);`);
if (!db.prepare('PRAGMA table_info(services)').all().some(c => c.name === 'kind_id')) db.exec('ALTER TABLE services ADD COLUMN kind_id INTEGER REFERENCES kinds');
db.exec('CREATE TABLE IF NOT EXISTS payments(user_id INTEGER REFERENCES users, service_id INTEGER REFERENCES services, amount REAL, paid_at INTEGER, note TEXT, admin_id INTEGER, UNIQUE(user_id,service_id))');
for (const [t, c] of [['services','series TEXT'],['services','deleted INTEGER DEFAULT 0'],['locations','deleted INTEGER DEFAULT 0'],['kinds','deleted INTEGER DEFAULT 0'],['services','block INTEGER'],['services','rate REAL'],['services','absent REAL']])
  if (!db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === c.split(' ')[0])) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c}`);
for (const t of ['audit', 'fines']) for (const op of ['UPDATE', 'DELETE'])
  db.exec(`CREATE TRIGGER IF NOT EXISTS ${t}_${op} BEFORE ${op} ON ${t} BEGIN SELECT RAISE(ABORT,'registro inalterable'); END`);

export const all = (q, ...p) => db.prepare(q).all(...p);
export const get = (q, ...p) => db.prepare(q).get(...p);
export const run = (q, ...p) => db.prepare(q).run(...p);
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}
const sha = s => createHash('sha256').update(s).digest('hex');
export function audit(admin, action, detail, ip) {
  const prev = get('SELECT hash FROM audit ORDER BY id DESC LIMIT 1')?.hash ?? '';
  const data = JSON.stringify({ admin, action, detail, ip, at: new Date().toISOString() });
  run('INSERT INTO audit(data,prev,hash) VALUES(?,?,?)', data, prev, sha(prev + data));
}
export function verifyAudit() {
  let prev = '';
  return all('SELECT * FROM audit ORDER BY id').every(r => {
    const ok = r.prev === prev && r.hash === sha(prev + r.data); prev = r.hash; return ok;
  });
}
if (process.argv[2] === 'backup') {
  const f = `${dirname(path)}/backups/${Date.now()}.sqlite`;
  run('VACUUM INTO ?', f); console.log('Copia creada:', f);
}
