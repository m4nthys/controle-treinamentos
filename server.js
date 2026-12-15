// Servidor do protótipo — Node puro (http + node:sqlite), sem dependências.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb, resetAdmin } from './db.js';
import { sessions, hashPassword, verifyPassword, loginGuard, DUMMY_HASH } from './auth.js';
import { summarizeProgress, resolveImportRows, dupKey } from './public/shared.js';
import { isManager, passwordProblem, provisionalPassword, checkPerson, roleProblem, deactivateProblem, resetPasswordProblem, resolvePeopleImport, importCommitProblem } from './public/people.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPLOADS = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'treinamentos.db');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3333);
const MAX_FILE = 10 * 1024 * 1024;

if (process.argv.includes('--reset') || process.argv.includes('--reset-only')) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  console.log(process.argv.includes('--empty') ? 'Base de dados criada sem dados de exemplo.' : 'Base de dados reiniciada com os dados de exemplo.');
}
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = await openDb(DB_FILE, UPLOADS, { empty: process.argv.includes('--empty') });
if (process.argv.includes('--reset-admin') || process.argv.includes('--empty')) {
  const a = await resetAdmin(db);
  console.log(`Admin geral: ${a.email}\nSenha provisória (trocada no 1º acesso): ${a.password}`);
}
if (process.argv.includes('--reset-only') || process.argv.includes('--reset-admin')) process.exit(0);
const session = sessions(db);

// ---------- helpers ----------
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const now = () => new Date().toISOString().slice(0, 19);
const plain = (o) => (o ? { ...o } : o);
const all = (sql, ...p) => db.prepare(sql).all(...p).map(plain);
const get = (sql, ...p) => plain(db.prepare(sql).get(...p));
const tx = (fn) => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_FILE * 1.5) throw new HttpError(413, 'Arquivo muito grande (máx. 10 MB).'); chunks.push(c); }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'JSON inválido'); }
}

function currentUser(req, { allowMustChange = false } = {}) {
  const id = session.userId(req);
  const u = id ? get('SELECT * FROM users WHERE id=? AND active=1', id) : null;
  if (!u) throw new HttpError(401, 'Sua sessão terminou. Entre novamente.');
  if (u.must_change && !allowMustChange) throw new HttpError(403, 'Troque a senha provisória para continuar.');
  return u;
}
const requireHr = (u) => { if (!isManager(u)) throw new HttpError(403, 'Acesso restrito aos gestores do RH'); };
const check = (problem) => { if (problem) throw new HttpError(400, problem); };
const allUsers = () => all('SELECT * FROM users ORDER BY name');

function parseHours(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0 || n > 1000) throw new HttpError(400, 'Quantidade de horas inválida.');
  return Math.round(n * 100) / 100;
}

const ALLOWED = { 'application/pdf': '.pdf', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };
function saveFile(f) {
  if (!f || !f.data) return null;
  const ext = ALLOWED[f.type];
  if (!ext) throw new HttpError(400, 'Formato de arquivo não aceito. Envie PDF, JPG ou PNG.');
  const buf = Buffer.from(f.data, 'base64');
  if (buf.length > MAX_FILE) throw new HttpError(413, 'Arquivo muito grande (máx. 10 MB).');
  const file = crypto.randomUUID() + ext;
  fs.writeFileSync(path.join(UPLOADS, file), buf);
  return { file, name: String(f.name || 'certificado' + ext).slice(0, 200), type: f.type };
}

function validateTraining(b, { needInstitution }) {
  const categoryId = Number(b.categoryId);
  if (!get('SELECT id FROM categories WHERE id=?', categoryId)) throw new HttpError(400, 'Selecione a classificação.');
  const name = String(b.name || '').trim();
  if (!name) throw new HttpError(400, 'Informe o nome do curso/certificação.');
  const institution = String(b.institution || '').trim();
  if (needInstitution && !institution) throw new HttpError(400, 'Informe a instituição ou plataforma.');
  const date = b.completionDate ? String(b.completionDate) : null;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Data de conclusão inválida.');
  return { categoryId, name, institution: institution || null, description: String(b.description || '').trim() || null, hours: parseHours(b.hours), date };
}

const TRAINING_SELECT = `
  SELECT t.id, t.user_id, t.category_id, t.name, t.institution, t.description, t.hours, t.completion_date,
         t.status, t.rejection_reason, t.source, t.batch_id, t.cert_name, t.cert_type,
         (t.cert_file IS NOT NULL) AS has_cert, t.created_at, t.reviewed_at,
         u.name AS user_name, u.email AS user_email, u.active AS user_active,
         c.name AS category_name, c.short AS category_short, c.color AS category_color,
         r.name AS reviewer_name, cr.name AS creator_name
  FROM trainings t
  JOIN users u ON u.id = t.user_id
  JOIN categories c ON c.id = t.category_id
  LEFT JOIN users r ON r.id = t.reviewed_by
  LEFT JOIN users cr ON cr.id = t.created_by`;
const YEAR_EXPR = `substr(COALESCE(t.completion_date, t.created_at),1,4)`;

function listTrainings(me, q) {
  // padrão: os próprios treinamentos. scope=all (todos) e userId (outra pessoa) são da gestão.
  const where = []; const p = [];
  const everyone = q.get('scope') === 'all';
  const uid = Number(q.get('userId')) || null;
  if (everyone || (uid && uid !== me.id)) requireHr(me);
  if (uid || !everyone) { where.push('t.user_id=?'); p.push(uid || me.id); }
  if (q.get('activeOnly')) where.push('u.active=1');
  if (q.get('categoryId')) { where.push('t.category_id=?'); p.push(Number(q.get('categoryId'))); }
  if (q.get('status')) { where.push('t.status=?'); p.push(q.get('status')); }
  if (q.get('year')) { where.push(`${YEAR_EXPR}=?`); p.push(q.get('year')); }
  if (q.get('q')) { where.push('t.name LIKE ?'); p.push(`%${q.get('q')}%`); }
  if (q.get('employee')) { where.push('(u.name LIKE ? OR u.email LIKE ?)'); p.push(`%${q.get('employee')}%`, `%${q.get('employee')}%`); }
  const order = q.get('status') === 'pending' ? 't.created_at ASC' : 'COALESCE(t.completion_date, t.created_at) DESC, t.id DESC';
  return all(`${TRAINING_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT 2000`, ...p);
}

const annualGoal = () => Number(get(`SELECT value FROM settings WHERE key='annual_goal'`)?.value || 100);

function progressFor(userIds, year) {
  const cats = all('SELECT * FROM categories ORDER BY sort');
  const goal = annualGoal();
  const rows = all(`SELECT t.user_id, t.category_id, t.status, SUM(t.hours) AS h FROM trainings t
    WHERE t.status IN ('approved','pending') AND ${YEAR_EXPR}=? AND t.user_id IN (${userIds.map(() => '?').join(',') || 'NULL'})
    GROUP BY t.user_id, t.category_id, t.status`, String(year), ...userIds);
  const map = new Map();
  for (const r of rows) map.set(`${r.user_id}:${r.category_id}:${r.status}`, r.h);
  const result = {};
  for (const uid of userIds) {
    result[uid] = summarizeProgress(cats, (cid) => ({
      approved: map.get(`${uid}:${cid}:approved`) || 0,
      pending: map.get(`${uid}:${cid}:pending`) || 0,
    }), goal);
  }
  return result;
}

function yearsFor(userId) {
  const p = []; let w = '';
  if (userId) { w = 'WHERE t.user_id=?'; p.push(userId); }
  const ys = all(`SELECT DISTINCT ${YEAR_EXPR} AS y FROM trainings t ${w}`, ...p).map((r) => r.y);
  ys.push(String(new Date().getFullYear()));
  return [...new Set(ys)].sort().reverse();
}

// ---------- rotas ----------
// Toda rota exige sessão, exceto as marcadas com { open: true }.
const routes = [];
const route = (method, pattern, handler, opts = {}) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler, opts });

const companyPending = () => get(`SELECT COUNT(*) n FROM trainings t JOIN users u ON u.id=t.user_id WHERE t.status='pending' AND u.active=1`).n;
const meView = (me) => ({
  id: me.id, name: me.name, email: me.email, team: me.team, role: me.role, must_change: me.must_change,
  myPending: get(`SELECT COUNT(*) n FROM trainings WHERE status='pending' AND user_id=?`, me.id).n,
  approvals: isManager(me) ? companyPending() : 0,
});

// ---- login ----
route('GET', '/api/auth/info', () => ({ demo: !!get(`SELECT 1 FROM settings WHERE key='demo'`) }), { open: true });

route('POST', '/api/auth/login', async ({ req, res }) => {
  const b = await readJson(req);
  const email = String(b.email || '').trim().toLowerCase().slice(0, 200);
  if (loginGuard.blocked(email)) throw new HttpError(429, 'Muitas tentativas. Aguarde 15 minutos ou peça uma nova senha a um gestor do RH.');
  const u = get('SELECT * FROM users WHERE email=?', email);
  const ok = await verifyPassword(String(b.password || ''), u?.password_hash || DUMMY_HASH);
  if (!u || !ok) { loginGuard.fail(email); throw new HttpError(401, 'E-mail ou senha incorretos.'); }
  // só quem acertou a senha fica sabendo que o usuário existe e está desativado
  if (!u.active) throw new HttpError(403, 'Usuário desativado. Em caso de dúvida, procure o RH.');
  loginGuard.clear(email);
  session.start(req, res, u.id);
  db.prepare('UPDATE users SET last_login_at=? WHERE id=?').run(now(), u.id);
  return meView(u);
}, { open: true });

route('POST', '/api/auth/logout', ({ req, res }) => { session.end(req, res); return { ok: true }; }, { open: true });

route('POST', '/api/auth/password', async ({ me, req, res }) => {
  const b = await readJson(req);
  if (loginGuard.blocked(me.email)) throw new HttpError(429, 'Muitas tentativas. Aguarde 15 minutos.');
  if (!(await verifyPassword(String(b.current || ''), me.password_hash))) { loginGuard.fail(me.email); throw new HttpError(400, 'Senha atual incorreta.'); }
  check(passwordProblem(b.next));
  if (b.next === b.current) throw new HttpError(400, 'A nova senha precisa ser diferente da atual.');
  db.prepare('UPDATE users SET password_hash=?, must_change=0 WHERE id=?').run(await hashPassword(b.next), me.id);
  session.endAll(me.id); // derruba outros aparelhos e renova este
  session.start(req, res, me.id);
  return meView({ ...me, must_change: 0 });
}, { allowMustChange: true });

route('GET', '/api/me', ({ me }) => meView(me), { allowMustChange: true });

// ---- gestão de funcionários ----
const personView = ({ password_hash, ...u }) => u;
const target = (id) => { const u = get('SELECT * FROM users WHERE id=?', Number(id)); if (!u || u.role === 'admin') throw new HttpError(404, 'Funcionário não encontrado'); return u; };

// Desligamento: encerra as sessões e retira o acesso de gestor. O histórico é mantido.
function deactivate(id) {
  db.prepare(`UPDATE users SET active=0, deactivated_at=?, role='employee' WHERE id=?`).run(now(), id);
  session.endAll(id);
}
async function withPasswords(people) {
  return Promise.all(people.map(async (p) => { const password = provisionalPassword(); return { ...p, password, hash: await hashPassword(password, { random: true }) }; }));
}
const insertPerson = (v, role = 'employee') => Number(db.prepare('INSERT INTO users (name,email,job_title,manager,team,role,password_hash,must_change) VALUES (?,?,?,?,?,?,?,1)')
  .run(v.name, v.email, v.job_title ?? null, v.manager ?? null, v.team ?? null, role, v.hash).lastInsertRowid);

route('GET', '/api/users', ({ me }) => { requireHr(me); return allUsers().filter((u) => u.role !== 'admin').map(personView); });

route('POST', '/api/users', async ({ me, req }) => {
  requireHr(me);
  const b = await readJson(req), users = allUsers();
  const { error, value } = checkPerson(b, users);
  const role = b.role || 'employee';
  check(error || roleProblem(me, null, role, users));
  const [p] = await withPasswords([value]);
  return { id: insertPerson(p, role), name: p.name, email: p.email, password: p.password };
});

route('PUT', '/api/users/:id', async ({ me, params, req }) => {
  requireHr(me);
  const b = await readJson(req), users = allUsers(), u = target(params.id);
  const { error, value: v } = checkPerson(b, users, u.id);
  const role = b.role || u.role;
  check(error || roleProblem(me, u, role, users));
  db.prepare('UPDATE users SET name=?, email=?, job_title=?, manager=?, team=?, role=? WHERE id=?').run(v.name, v.email, v.job_title, v.manager, v.team, role, u.id);
  return personView(target(u.id));
});

route('PUT', '/api/users/:id/active', async ({ me, params, req }) => {
  requireHr(me);
  const { active } = await readJson(req), u = target(params.id);
  if (active) db.prepare('UPDATE users SET active=1, deactivated_at=NULL WHERE id=?').run(u.id);
  else { check(deactivateProblem(me, u)); deactivate(u.id); }
  return personView(target(u.id));
});

// Gera senhas provisórias (uma ou várias pessoas). Elas só aparecem nesta resposta.
route('POST', '/api/users/passwords', async ({ me, req }) => {
  requireHr(me);
  const { ids = [] } = await readJson(req);
  const people = [...new Set(ids)].map(target);
  if (!people.length) throw new HttpError(400, 'Nenhum funcionário selecionado.');
  people.forEach((u) => check(resetPasswordProblem(me, u)));
  const list = await withPasswords(people.map(({ id, name, email }) => ({ id, name, email })));
  tx(() => list.forEach((p) => { db.prepare('UPDATE users SET password_hash=?, must_change=1 WHERE id=?').run(p.hash, p.id); session.endAll(p.id); loginGuard.clear(p.email); }));
  return { passwords: list.map(({ name, email, password }) => ({ name, email, password })) };
});

// Importação da planilha de funcionários: commit=false só confere; commit=true grava.
route('POST', '/api/users/import', async ({ me, req }) => {
  requireHr(me);
  const b = await readJson(req);
  if (!Array.isArray(b.rows) || !b.rows.length) throw new HttpError(400, 'A planilha não tem linhas.');
  if (b.rows.length > 20000) throw new HttpError(400, 'Planilha muito grande (máx. 20.000 linhas).');
  const resolve = () => resolvePeopleImport(b.rows, { users: allUsers(), me });
  let result = resolve();
  if (!b.commit) return result;
  const hashed = await withPasswords(result.rows.filter((r) => r.status === 'new'));
  result = resolve(); // o cadastro pode ter mudado enquanto as senhas eram geradas
  check(importCommitProblem(result, b.expectDeactivate));
  const ready = new Map(hashed.map((p) => [p.email, p]));
  const fresh = result.rows.filter((r) => r.status === 'new').map((r) => ready.get(r.email));
  if (fresh.some((p) => !p)) throw new HttpError(409, 'O cadastro mudou durante a importação. Envie a planilha novamente.');
  tx(() => {
    for (const r of result.rows) {
      if (r.status !== 'updated' && r.status !== 'reactivated') continue;
      // os nomes das colunas vêm de PERSON_FIELDS, nunca da planilha
      for (const c of r.changes) db.prepare(`UPDATE users SET ${c.field}=? WHERE id=?`).run(c.to || null, r.userId);
      if (r.status === 'reactivated') db.prepare('UPDATE users SET active=1, deactivated_at=NULL WHERE id=?').run(r.userId);
    }
    fresh.forEach((p) => insertPerson(p));
    result.deactivate.forEach((u) => deactivate(u.id));
  });
  return { ...result, passwords: fresh.map(({ name, email, password }) => ({ name, email, password })) };
});

// ---- treinamentos ----
route('GET', '/api/employees', ({ me }) => { requireHr(me); return all(`SELECT id,name,email,team FROM users WHERE active=1 AND role<>'admin' ORDER BY name`); });

route('GET', '/api/categories', () => all('SELECT * FROM categories ORDER BY sort'));

route('PUT', '/api/categories/:id', async ({ me, params, req }) => {
  requireHr(me);
  const b = await readJson(req);
  const num = (v) => (v === '' || v == null ? null : parseFloat(String(v).replace(',', '.')));
  const min = num(b.min), max = num(b.max);
  if ((min != null && (!Number.isFinite(min) || min < 0)) || (max != null && (!Number.isFinite(max) || max <= 0))) throw new HttpError(400, 'Valores inválidos.');
  if (min != null && max != null && min > max) throw new HttpError(400, 'O mínimo não pode ser maior que o máximo.');
  db.prepare('UPDATE categories SET min_hours=?, max_hours=? WHERE id=?').run(min, max, Number(params.id));
  return get('SELECT * FROM categories WHERE id=?', Number(params.id));
});

route('GET', '/api/settings', () => ({ annualGoal: annualGoal() }));

route('PUT', '/api/settings', async ({ me, req }) => {
  requireHr(me);
  const b = await readJson(req);
  const goal = parseFloat(String(b.annualGoal ?? '').replace(',', '.'));
  if (!Number.isFinite(goal) || goal <= 0 || goal > 10000) throw new HttpError(400, 'Meta anual inválida.');
  db.prepare(`INSERT INTO settings (key,value) VALUES ('annual_goal',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run(String(goal));
  return { annualGoal: goal };
});

// Importação de planilha: commit=false só valida (pré-visualização); commit=true grava
// as linhas válidas como treinamentos aprovados.
route('POST', '/api/import', async ({ me, req }) => {
  requireHr(me);
  const b = await readJson(req);
  if (!Array.isArray(b.rows) || !b.rows.length) throw new HttpError(400, 'A planilha não tem linhas.');
  if (b.rows.length > 20000) throw new HttpError(400, 'Planilha muito grande (máx. 20.000 linhas).');
  const existing = new Set(all(`SELECT user_id, name, completion_date FROM trainings WHERE status<>'rejected'`).map((t) => dupKey(t.user_id, t.name, t.completion_date)));
  const result = resolveImportRows(b.rows, { users: all('SELECT * FROM users'), cats: all('SELECT * FROM categories'), existing });
  const valid = result.filter((r) => r.status === 'ok' || r.status === 'adjusted');
  let created = 0;
  if (b.commit && valid.length) {
    const batch = 'import-' + crypto.randomUUID(); const ts = now();
    const ins = db.prepare(`INSERT INTO trainings (user_id,category_id,name,institution,description,hours,completion_date,status,source,batch_id,created_by,created_at,reviewed_by,reviewed_at)
      VALUES (?,?,?,?,?,?,?,'approved','hr',?,?,?,?,?)`);
    tx(() => valid.forEach((r) => { ins.run(r.userId, r.categoryId, r.course, r.institution, r.adjustedFrom ? `Classificação original: ${r.adjustedFrom}` : null, r.hours, r.date, batch, me.id, ts, me.id, ts); created++; }));
  }
  return { created, rows: result.map(({ raw, ...r }) => r) };
});

route('GET', '/api/trainings', ({ me, url }) => listTrainings(me, url.searchParams));

// Funcionário envia um certificado (vai para aprovação do RH)
route('POST', '/api/trainings', async ({ me, req }) => {
  if (me.role === 'admin') throw new HttpError(403, 'O admin geral é uma conta técnica e não tem meta de treinamentos.');
  const b = await readJson(req);
  const v = validateTraining(b, { needInstitution: true });
  if (!b.file?.data) throw new HttpError(400, 'Anexe o certificado (campo obrigatório).');
  const f = saveFile(b.file);
  const r = db.prepare(`INSERT INTO trainings (user_id,category_id,name,institution,description,hours,completion_date,status,source,cert_file,cert_name,cert_type,created_by,created_at)
    VALUES (?,?,?,?,?,?,?,'pending','employee',?,?,?,?,?)`).run(me.id, v.categoryId, v.name, v.institution, v.description, v.hours, v.date, f.file, f.name, f.type, me.id, now());
  return { id: Number(r.lastInsertRowid) };
});

// RH lança treinamento para um ou vários funcionários (já aprovado)
route('POST', '/api/trainings/batch', async ({ me, req }) => {
  requireHr(me);
  const b = await readJson(req);
  const v = validateTraining(b, { needInstitution: false });
  const ids = [...new Set((b.userIds || []).map(Number))].filter((id) => get(`SELECT id FROM users WHERE id=? AND active=1 AND role<>'admin'`, id));
  if (!ids.length) throw new HttpError(400, 'Selecione ao menos um funcionário.');
  const f = b.file?.data ? saveFile(b.file) : null;
  const batch = crypto.randomUUID(); const ts = now();
  const ins = db.prepare(`INSERT INTO trainings (user_id,category_id,name,institution,description,hours,completion_date,status,source,batch_id,cert_file,cert_name,cert_type,created_by,created_at,reviewed_by,reviewed_at)
    VALUES (?,?,?,?,?,?,?,'approved','hr',?,?,?,?,?,?,?,?)`);
  tx(() => ids.forEach((uid) => ins.run(uid, v.categoryId, v.name, v.institution, v.description, v.hours, v.date, batch, f?.file ?? null, f?.name ?? null, f?.type ?? null, me.id, ts, me.id, ts)));
  return { created: ids.length, batchId: batch };
});

route('POST', '/api/trainings/approve', async ({ me, req }) => {
  requireHr(me);
  const { ids = [] } = await readJson(req);
  if (!ids.length) throw new HttpError(400, 'Nenhum item selecionado.');
  const st = db.prepare(`UPDATE trainings SET status='approved', rejection_reason=NULL, reviewed_by=?, reviewed_at=? WHERE id=? AND status='pending'`);
  const ts = now();
  const n = tx(() => ids.reduce((s, id) => s + Number(st.run(me.id, ts, Number(id)).changes), 0));
  return { approved: n };
});

route('POST', '/api/trainings/reject', async ({ me, req }) => {
  requireHr(me);
  const { ids = [], reason } = await readJson(req);
  const why = String(reason || '').trim();
  if (why.length < 5) throw new HttpError(400, 'A justificativa é obrigatória (mín. 5 caracteres).');
  if (!ids.length) throw new HttpError(400, 'Nenhum item selecionado.');
  const st = db.prepare(`UPDATE trainings SET status='rejected', rejection_reason=?, reviewed_by=?, reviewed_at=? WHERE id=? AND status='pending'`);
  const ts = now();
  const n = tx(() => ids.reduce((s, id) => s + Number(st.run(why, me.id, ts, Number(id)).changes), 0));
  return { rejected: n };
});

route('DELETE', '/api/trainings/:id', ({ me, params }) => {
  const t = get('SELECT * FROM trainings WHERE id=?', Number(params.id));
  if (!t) throw new HttpError(404, 'Não encontrado');
  if (!isManager(me) && !(t.user_id === me.id && t.status === 'pending')) throw new HttpError(403, 'Você só pode cancelar envios pendentes.');
  db.prepare('DELETE FROM trainings WHERE id=?').run(t.id);
  if (t.cert_file && !get('SELECT id FROM trainings WHERE cert_file=?', t.cert_file)) fs.rmSync(path.join(UPLOADS, t.cert_file), { force: true });
  return { ok: true };
});

route('GET', '/api/progress', ({ me, url }) => {
  const uid = Number(url.searchParams.get('userId')) || me.id;
  if (uid !== me.id) requireHr(me);
  const user = get('SELECT id,name,email,job_title,manager,team,role,active,deactivated_at FROM users WHERE id=?', uid);
  if (!user) throw new HttpError(404, 'Funcionário não encontrado');
  const year = url.searchParams.get('year') || String(new Date().getFullYear());
  return { user, year, years: yearsFor(uid), ...progressFor([uid], year)[uid] };
});

route('GET', '/api/overview', ({ me, url }) => {
  requireHr(me);
  const year = url.searchParams.get('year') || String(new Date().getFullYear());
  // resultados da empresa: só funcionários ativos (desativados e o admin ficam de fora)
  const emps = all(`SELECT id,name,email,team FROM users WHERE active=1 AND role<>'admin' ORDER BY name`);
  const prog = progressFor(emps.map((e) => e.id), year);
  const monthly = Array(12).fill(0);
  for (const r of all(`SELECT substr(COALESCE(t.completion_date, t.created_at),6,2) AS m, SUM(t.hours) AS h FROM trainings t
    JOIN users u ON u.id=t.user_id AND u.active=1
    WHERE t.status='approved' AND ${YEAR_EXPR}=? GROUP BY m`, year)) monthly[Number(r.m) - 1] = r.h;
  return {
    year, years: yearsFor(null), goal: annualGoal(), monthly,
    pendingCount: companyPending(),
    categories: all('SELECT * FROM categories ORDER BY sort'),
    employees: emps.map((e) => ({ ...e, ...prog[e.id] })),
  };
});

route('GET', '/api/files/:id', ({ me, params, res }) => {
  const t = get('SELECT user_id, cert_file, cert_name, cert_type FROM trainings WHERE id=?', Number(params.id));
  if (!t || !t.cert_file) throw new HttpError(404, 'Arquivo não encontrado');
  if (!isManager(me) && t.user_id !== me.id) throw new HttpError(403, 'Sem permissão');
  const fp = path.join(UPLOADS, t.cert_file);
  if (!fs.existsSync(fp)) throw new HttpError(404, 'Arquivo não encontrado');
  res.writeHead(200, { 'Content-Type': t.cert_type, 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(t.cert_name)}` });
  fs.createReadStream(fp).pipe(res);
  return undefined;
});

// ---------- estáticos ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
function serveStatic(url, res) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUBLIC, p));
  if (!fp.startsWith(PUBLIC) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end('Não encontrado'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(fp).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (!url.pathname.startsWith('/api/')) return serveStatic(url, res);
  try {
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.re);
      if (!m) continue;
      const me = r.opts.open ? null : currentUser(req, r.opts);
      const out = await r.handler({ req, res, url, me, params: m.groups || {} });
      if (out !== undefined) send(res, 200, out);
      return;
    }
    send(res, 404, { error: 'Rota não encontrada' });
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Erro interno' });
  }
});

server.listen(PORT, () => console.log(`Controle de Treinamentos rodando em http://localhost:${PORT}`));
