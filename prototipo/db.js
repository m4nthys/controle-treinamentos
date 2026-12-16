// Banco SQLite embutido no Node (node:sqlite) — sem dependências externas.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildSeed, certificatePdf, CATEGORIES, CATEGORY_MERGES, DEFAULT_ANNUAL_GOAL } from './public/shared.js';
import { ADMIN_EMAIL, DEMO_PASSWORD, provisionalPassword } from './public/people.js';
import { hashPassword } from './auth.js';

// role: employee | manager (gestor do RH) | admin — ver public/people.js.
// manager é o gestor direto da pessoa, como texto (coluna "Gestor" da planilha).
const USERS_TABLE = `(
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  job_title TEXT,
  manager TEXT,
  team TEXT,
  role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('employee','manager','admin')),
  active INTEGER NOT NULL DEFAULT 1,
  deactivated_at TEXT,
  password_hash TEXT,
  must_change INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT
)`;

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users ${USERS_TABLE};
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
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

// empty: começa sem dados de exemplo, só com categorias e o admin geral.
export async function openDb(file, uploadsDir, { empty = false } = {}) {
  const fresh = !fs.existsSync(file);
  fs.mkdirSync(uploadsDir, { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  if (fresh && empty) {
    insertCategories(db, CATEGORIES);
    db.prepare(`INSERT INTO users (name,email,role) VALUES ('Admin geral',?,'admin')`).run(ADMIN_EMAIL);
  } else if (fresh) await seed(db, uploadsDir);
  else await migrateUsers(db, file, uploadsDir);
  migrate(db);
  return db;
}

// Gera uma nova senha provisória para o admin geral (1º acesso ou senha perdida).
export async function resetAdmin(db) {
  const password = provisionalPassword();
  const admin = db.prepare(`SELECT id, email FROM users WHERE role='admin'`).get();
  db.prepare('UPDATE users SET password_hash=?, must_change=1 WHERE id=?').run(await hashPassword(password, { random: true }), admin.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(admin.id);
  return { email: admin.email, password };
}

// Bases criadas antes do login com senha. Só existiam os usuários de exemplo, então eles
// recebem cargo/gestor/time e a senha de demonstração; a equipe do RH, que antes não
// tinha treinamentos, e o admin são completados a partir dos dados de exemplo.
async function migrateUsers(db, file, uploadsDir) {
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (cols.includes('active')) return;
  fs.copyFileSync(file, file.replace(/\.db$/, '') + '.antes-do-login.db');
  const { users, trainings } = buildSeed();
  const hash = await hashPassword(DEMO_PASSWORD);
  db.exec('PRAGMA foreign_keys=OFF; BEGIN');
  try {
    db.exec(`CREATE TABLE users_new ${USERS_TABLE};
      INSERT INTO users_new (id,name,email,team,role,must_change) SELECT id,name,email,area,CASE role WHEN 'hr' THEN 'manager' ELSE 'employee' END,0 FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;`);
    db.prepare('UPDATE users SET password_hash=?').run(hash);
    const has = db.prepare('SELECT id FROM users WHERE email=?');
    for (const u of users) {
      if (has.get(u.email)) db.prepare('UPDATE users SET job_title=?, manager=? WHERE email=?').run(u.job_title, u.manager, u.email);
      else insertUser(db, u, hash);
    }
    const withData = new Set(db.prepare('SELECT DISTINCT user_id FROM trainings').all().map((r) => r.user_id));
    for (const t of trainings) if (!withData.has(t.user_id)) insertTraining(db, { ...t, id: null }, uploadsDir);
    db.exec(`INSERT OR REPLACE INTO settings (key,value) VALUES ('demo','1'); COMMIT`);
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  db.exec('PRAGMA foreign_keys=ON');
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

function insertCategories(db, categories) {
  const st = db.prepare('INSERT INTO categories (id,name,short,color,min_hours,max_hours,sort) VALUES (?,?,?,?,?,?,?)');
  categories.forEach((c) => st.run(c.id, c.name, c.short, c.color, c.min_hours, c.max_hours, c.sort));
}
function insertUser(db, u, hash) {
  db.prepare('INSERT INTO users (id,name,email,job_title,manager,team,role,active,deactivated_at,password_hash,must_change) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(u.id, u.name, u.email, u.job_title, u.manager, u.team, u.role, u.active, u.deactivated_at, hash, u.must_change);
}
function insertTraining(db, t, uploadsDir) {
  let file = null;
  if (t.seedCert) {
    file = crypto.randomUUID() + '.pdf';
    fs.writeFileSync(path.join(uploadsDir, file), certificatePdf(t.seedCert));
  }
  db.prepare(`INSERT INTO trainings
    (id,user_id,category_id,name,institution,description,hours,completion_date,status,rejection_reason,source,batch_id,cert_file,cert_name,cert_type,created_by,created_at,reviewed_by,reviewed_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(t.id, t.user_id, t.category_id, t.name, t.institution, t.description, t.hours, t.completion_date, t.status, t.rejection_reason,
      t.source, t.batch_id, file, t.cert_name, t.cert_type, t.created_by, t.created_at, t.reviewed_by, t.reviewed_at);
}

async function seed(db, uploadsDir) {
  const { categories, users, trainings } = buildSeed();
  const hash = await hashPassword(DEMO_PASSWORD);
  insertCategories(db, categories);
  users.forEach((u) => insertUser(db, u, hash));
  trainings.forEach((t) => insertTraining(db, t, uploadsDir));
  db.exec(`INSERT INTO settings (key,value) VALUES ('demo','1')`);
}
