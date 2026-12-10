// Banco SQLite embutido no Node (node:sqlite) — sem dependências externas.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildSeed, certificatePdf, CATEGORIES, CATEGORY_MERGES, DEFAULT_ANNUAL_GOAL } from './public/shared.js';

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('employee','hr')),
  area TEXT
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  short TEXT NOT NULL,
  color TEXT NOT NULL,
  min_hours REAL,
  max_hours REAL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS trainings (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL,
  institution TEXT,
  description TEXT,
  hours REAL NOT NULL,
  completion_date TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected')),
  rejection_reason TEXT,
  source TEXT NOT NULL CHECK (source IN ('employee','hr')),
  batch_id TEXT,
  cert_file TEXT,
  cert_name TEXT,
  cert_type TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL,
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_tr_user ON trainings(user_id);
CREATE INDEX IF NOT EXISTS ix_tr_status ON trainings(status);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export function openDb(file, uploadsDir) {
  const fresh = !fs.existsSync(file);
  fs.mkdirSync(uploadsDir, { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  if (fresh) seed(db, uploadsDir);
  migrate(db);
  return db;
}

// Bases criadas antes da união de categorias: move os treinamentos das categorias
// removidas para as novas e atualiza nomes/cores.
function migrate(db) {
  db.exec('BEGIN');
  try {
    for (const [from, to] of Object.entries(CATEGORY_MERGES)) {
      db.prepare('UPDATE trainings SET category_id=? WHERE category_id=?').run(to, Number(from));
      db.prepare('DELETE FROM categories WHERE id=?').run(Number(from));
    }
    for (const c of CATEGORIES) db.prepare('UPDATE categories SET name=?, short=?, color=?, sort=? WHERE id=?').run(c.name, c.short, c.color, c.sort, c.id);
    db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('annual_goal', ?)`).run(String(DEFAULT_ANNUAL_GOAL));
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

function seed(db, uploadsDir) {
  const { categories, users, trainings } = buildSeed();
  const insCat = db.prepare('INSERT INTO categories (id,name,short,color,min_hours,max_hours,sort) VALUES (?,?,?,?,?,?,?)');
  categories.forEach((c) => insCat.run(c.id, c.name, c.short, c.color, c.min_hours, c.max_hours, c.sort));
  const insUser = db.prepare('INSERT INTO users (id,name,email,role,area) VALUES (?,?,?,?,?)');
  users.forEach((u) => insUser.run(u.id, u.name, u.email, u.role, u.area));
  const ins = db.prepare(`INSERT INTO trainings
    (id,user_id,category_id,name,institution,description,hours,completion_date,status,rejection_reason,source,batch_id,cert_file,cert_name,cert_type,created_by,created_at,reviewed_by,reviewed_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const t of trainings) {
    let file = null;
    if (t.seedCert) {
      file = crypto.randomUUID() + '.pdf';
      fs.writeFileSync(path.join(uploadsDir, file), certificatePdf(t.seedCert));
    }
    ins.run(t.id, t.user_id, t.category_id, t.name, t.institution, t.description, t.hours, t.completion_date, t.status, t.rejection_reason,
      t.source, t.batch_id, file, t.cert_name, t.cert_type, t.created_by, t.created_at, t.reviewed_by, t.reviewed_at);
  }
}
