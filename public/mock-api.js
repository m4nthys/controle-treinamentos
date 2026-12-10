// Modo demonstração: API simulada no navegador, usada quando não há servidor
// (ex.: GitHub Pages). Mesmas rotas e regras do server.js; dados salvos no
// localStorage de quem está acessando.
import { buildSeed, summarizeProgress, certificatePdf, resolveImportRows, dupKey, CATEGORIES, CATEGORY_MERGES, DEFAULT_ANNUAL_GOAL } from './shared.js';

const KEY = 'treinamentos-demo-v1';
const FILE_KEY = (id) => `treinamentos-demo-file-${id}`;
const memFiles = new Map(); // fallback se o localStorage estiver cheio/bloqueado
const blobUrls = new Map();
let db = null;

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

function load() {
  if (db) return db;
  try { db = JSON.parse(ls.get(KEY)); } catch { db = null; }
  if (!db || !db.trainings) db = buildSeed();
  migrate();
  return db;
}
// Dados salvos antes da união de categorias (mesma regra do db.js)
function migrate() {
  for (const t of db.trainings) t.category_id = CATEGORY_MERGES[t.category_id] ?? t.category_id;
  db.categories = db.categories.filter((c) => !CATEGORY_MERGES[c.id]);
  for (const c of db.categories) { const n = CATEGORIES.find((x) => x.id === c.id); if (n) Object.assign(c, { name: n.name, short: n.short, color: n.color, sort: n.sort }); }
  db.settings ||= { annual_goal: DEFAULT_ANNUAL_GOAL };
}
const goal = () => Number(db.settings?.annual_goal || DEFAULT_ANNUAL_GOAL);
const save = () => ls.set(KEY, JSON.stringify(db));

export function resetDemo() {
  const d = load();
  d.trainings.forEach((t) => ls.del(FILE_KEY(t.id)));
  ls.del(KEY);
  db = null;
  memFiles.clear();
  blobUrls.forEach((u) => URL.revokeObjectURL(u));
  blobUrls.clear();
}

class ApiError extends Error {}
const fail = (msg) => { throw new ApiError(msg); };
const now = () => new Date().toISOString().slice(0, 19);
const thisYear = () => String(new Date().getFullYear());
const yearOf = (t) => (t.completion_date || t.created_at).slice(0, 4);
const userById = (id) => db.users.find((u) => u.id === Number(id));
const catById = (id) => db.categories.find((c) => c.id === Number(id));
const sortedCats = () => [...db.categories].sort((a, b) => a.sort - b.sort);
const requireHr = (me) => { if (me.role !== 'hr') fail('Acesso restrito ao RH'); };

function parseHours(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0 || n > 1000) fail('Quantidade de horas inválida.');
  return Math.round(n * 100) / 100;
}
function validateTraining(b, { needInstitution }) {
  const categoryId = Number(b.categoryId);
  if (!catById(categoryId)) fail('Selecione a classificação.');
  const name = String(b.name || '').trim();
  if (!name) fail('Informe o nome do curso/certificação.');
  const institution = String(b.institution || '').trim();
  if (needInstitution && !institution) fail('Informe a instituição ou plataforma.');
  const date = b.completionDate ? String(b.completionDate) : null;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('Data de conclusão inválida.');
  return { categoryId, name, institution: institution || null, description: String(b.description || '').trim() || null, hours: parseHours(b.hours), date };
}
const ALLOWED = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
function checkFile(f) {
  if (!ALLOWED.includes(f.type)) fail('Formato de arquivo não aceito. Envie PDF, JPG ou PNG.');
  if (f.data.length * 0.75 > 10 * 1024 * 1024) fail('Arquivo muito grande (máx. 10 MB).');
}
function storeFile(id, f) {
  if (!ls.set(FILE_KEY(id), f.data)) memFiles.set(id, f.data);
}

function view(t) {
  const u = userById(t.user_id), c = catById(t.category_id);
  return {
    id: t.id, user_id: t.user_id, category_id: t.category_id, name: t.name, institution: t.institution, description: t.description,
    hours: t.hours, completion_date: t.completion_date, status: t.status, rejection_reason: t.rejection_reason, source: t.source,
    batch_id: t.batch_id, cert_name: t.cert_name, cert_type: t.cert_type, has_cert: t.seedCert || t.hasFile ? 1 : 0,
    created_at: t.created_at, reviewed_at: t.reviewed_at,
    user_name: u.name, user_email: u.email, user_area: u.area,
    category_name: c.name, category_short: c.short, category_color: c.color,
    reviewer_name: userById(t.reviewed_by)?.name ?? null, creator_name: userById(t.created_by)?.name ?? null,
  };
}

function listTrainings(me, q) {
  let rows = db.trainings;
  if (me.role !== 'hr') rows = rows.filter((t) => t.user_id === me.id);
  else if (q.get('userId')) rows = rows.filter((t) => t.user_id === Number(q.get('userId')));
  if (q.get('categoryId')) rows = rows.filter((t) => t.category_id === Number(q.get('categoryId')));
  if (q.get('status')) rows = rows.filter((t) => t.status === q.get('status'));
  if (q.get('year')) rows = rows.filter((t) => yearOf(t) === q.get('year'));
  const like = (s, needle) => String(s || '').toLowerCase().includes(needle.toLowerCase());
  if (q.get('q')) rows = rows.filter((t) => like(t.name, q.get('q')));
  if (q.get('employee') && me.role === 'hr') rows = rows.filter((t) => { const u = userById(t.user_id); return like(u.name, q.get('employee')) || like(u.email, q.get('employee')); });
  const key = (t) => t.completion_date || t.created_at;
  rows = q.get('status') === 'pending'
    ? [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))
    : [...rows].sort((a, b) => key(b).localeCompare(key(a)) || b.id - a.id);
  return rows.slice(0, 2000).map(view);
}

function progressFor(uid, year) {
  const sums = {};
  for (const t of db.trainings) {
    if (t.user_id !== uid || yearOf(t) !== String(year) || t.status === 'rejected') continue;
    const s = (sums[t.category_id] ||= { approved: 0, pending: 0 });
    s[t.status] += t.hours;
  }
  return summarizeProgress(sortedCats(), (cid) => sums[cid], goal());
}
function yearsFor(uid) {
  const ys = new Set(db.trainings.filter((t) => !uid || t.user_id === uid).map(yearOf));
  ys.add(thisYear());
  return [...ys].sort().reverse();
}
const nextId = () => db.trainings.reduce((m, t) => Math.max(m, t.id), 0) + 1;

const routes = [];
const route = (method, pattern, auth, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), auth, fn });

route('GET', '/api/users', false, () => [...db.users].sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'hr' ? -1 : 1)));
route('GET', '/api/categories', false, () => sortedCats());
route('GET', '/api/me', true, ({ me }) => ({
  ...me,
  pendingCount: db.trainings.filter((t) => t.status === 'pending' && (me.role === 'hr' || t.user_id === me.id)).length,
}));
route('GET', '/api/employees', true, ({ me }) => { requireHr(me); return db.users.filter((u) => u.role === 'employee').sort((a, b) => a.name.localeCompare(b.name)); });
route('PUT', '/api/categories/:id', true, ({ me, params, body }) => {
  requireHr(me);
  const num = (v) => (v === '' || v == null ? null : parseFloat(String(v).replace(',', '.')));
  const min = num(body.min), max = num(body.max);
  if ((min != null && (!Number.isFinite(min) || min < 0)) || (max != null && (!Number.isFinite(max) || max <= 0))) fail('Valores inválidos.');
  if (min != null && max != null && min > max) fail('O mínimo não pode ser maior que o máximo.');
  const c = catById(params.id);
  c.min_hours = min; c.max_hours = max;
  save();
  return c;
});
route('GET', '/api/settings', false, () => ({ annualGoal: goal() }));
route('PUT', '/api/settings', true, ({ me, body }) => {
  requireHr(me);
  const g = parseFloat(String(body.annualGoal ?? '').replace(',', '.'));
  if (!Number.isFinite(g) || g <= 0 || g > 10000) fail('Meta anual inválida.');
  db.settings.annual_goal = g;
  save();
  return { annualGoal: g };
});
route('POST', '/api/import', true, ({ me, body }) => {
  requireHr(me);
  if (!Array.isArray(body.rows) || !body.rows.length) fail('A planilha não tem linhas.');
  if (body.rows.length > 20000) fail('Planilha muito grande (máx. 20.000 linhas).');
  const existing = new Set(db.trainings.filter((t) => t.status !== 'rejected').map((t) => dupKey(t.user_id, t.name, t.completion_date)));
  const result = resolveImportRows(body.rows, { users: db.users, cats: db.categories, existing });
  const valid = result.filter((r) => r.status === 'ok' || r.status === 'adjusted');
  let created = 0;
  if (body.commit && valid.length) {
    const batch = 'import-' + crypto.randomUUID(), ts = now();
    let id = nextId();
    for (const r of valid) {
      db.trainings.push({
        id: id++, user_id: r.userId, category_id: r.categoryId, name: r.course, institution: r.institution,
        description: r.adjustedFrom ? `Classificação original: ${r.adjustedFrom}` : null, hours: r.hours, completion_date: r.date,
        status: 'approved', rejection_reason: null, source: 'hr', batch_id: batch, seedCert: null, hasFile: false, cert_name: null, cert_type: null,
        created_by: me.id, created_at: ts, reviewed_by: me.id, reviewed_at: ts,
      });
      created++;
    }
    save();
  }
  return { created, rows: result.map(({ raw, ...r }) => r) };
});
route('GET', '/api/trainings', true, ({ me, q }) => listTrainings(me, q));
route('POST', '/api/trainings', true, ({ me, body }) => {
  const v = validateTraining(body, { needInstitution: true });
  if (!body.file?.data) fail('Anexe o certificado (campo obrigatório).');
  checkFile(body.file);
  const id = nextId();
  db.trainings.push({
    id, user_id: me.id, category_id: v.categoryId, name: v.name, institution: v.institution, description: v.description, hours: v.hours,
    completion_date: v.date, status: 'pending', rejection_reason: null, source: 'employee', batch_id: null, seedCert: null, hasFile: true,
    cert_name: String(body.file.name || 'certificado').slice(0, 200), cert_type: body.file.type, created_by: me.id, created_at: now(), reviewed_by: null, reviewed_at: null,
  });
  storeFile(id, body.file);
  save();
  return { id };
});
route('POST', '/api/trainings/batch', true, ({ me, body }) => {
  requireHr(me);
  const v = validateTraining(body, { needInstitution: false });
  const ids = [...new Set((body.userIds || []).map(Number))].filter((id) => userById(id)?.role === 'employee');
  if (!ids.length) fail('Selecione ao menos um funcionário.');
  const f = body.file?.data ? body.file : null;
  if (f) checkFile(f);
  const batch = crypto.randomUUID(), ts = now();
  for (const uid of ids) {
    const id = nextId();
    db.trainings.push({
      id, user_id: uid, category_id: v.categoryId, name: v.name, institution: v.institution, description: v.description, hours: v.hours,
      completion_date: v.date, status: 'approved', rejection_reason: null, source: 'hr', batch_id: batch, seedCert: null, hasFile: !!f,
      cert_name: f ? String(f.name).slice(0, 200) : null, cert_type: f ? f.type : null, created_by: me.id, created_at: ts, reviewed_by: me.id, reviewed_at: ts,
    });
    if (f) storeFile(id, f);
  }
  save();
  return { created: ids.length, batchId: batch };
});
route('POST', '/api/trainings/approve', true, ({ me, body }) => {
  requireHr(me);
  const ids = (body.ids || []).map(Number);
  if (!ids.length) fail('Nenhum item selecionado.');
  const ts = now(); let n = 0;
  for (const t of db.trainings) if (ids.includes(t.id) && t.status === 'pending') { Object.assign(t, { status: 'approved', rejection_reason: null, reviewed_by: me.id, reviewed_at: ts }); n++; }
  save();
  return { approved: n };
});
route('POST', '/api/trainings/reject', true, ({ me, body }) => {
  requireHr(me);
  const why = String(body.reason || '').trim();
  if (why.length < 5) fail('A justificativa é obrigatória (mín. 5 caracteres).');
  const ids = (body.ids || []).map(Number);
  if (!ids.length) fail('Nenhum item selecionado.');
  const ts = now(); let n = 0;
  for (const t of db.trainings) if (ids.includes(t.id) && t.status === 'pending') { Object.assign(t, { status: 'rejected', rejection_reason: why, reviewed_by: me.id, reviewed_at: ts }); n++; }
  save();
  return { rejected: n };
});
route('DELETE', '/api/trainings/:id', true, ({ me, params }) => {
  const t = db.trainings.find((x) => x.id === Number(params.id));
  if (!t) fail('Não encontrado');
  if (me.role !== 'hr' && !(t.user_id === me.id && t.status === 'pending')) fail('Você só pode cancelar envios pendentes.');
  db.trainings = db.trainings.filter((x) => x !== t);
  ls.del(FILE_KEY(t.id)); memFiles.delete(t.id);
  if (blobUrls.has(t.id)) { URL.revokeObjectURL(blobUrls.get(t.id)); blobUrls.delete(t.id); }
  save();
  return { ok: true };
});
route('GET', '/api/progress', true, ({ me, q }) => {
  const uid = me.role === 'hr' && q.get('userId') ? Number(q.get('userId')) : me.id;
  const u = userById(uid);
  if (!u) fail('Funcionário não encontrado');
  const year = q.get('year') || thisYear();
  return { user: { id: u.id, name: u.name, email: u.email, area: u.area, role: u.role }, year, years: yearsFor(uid), ...progressFor(uid, year) };
});
route('GET', '/api/overview', true, ({ me, q }) => {
  requireHr(me);
  const year = q.get('year') || thisYear();
  const emps = db.users.filter((u) => u.role === 'employee').sort((a, b) => a.name.localeCompare(b.name));
  const monthly = Array(12).fill(0);
  for (const t of db.trainings) if (t.status === 'approved' && yearOf(t) === String(year)) monthly[Number((t.completion_date || t.created_at).slice(5, 7)) - 1] += t.hours;
  return {
    year, years: yearsFor(null), goal: goal(), monthly,
    pendingCount: db.trainings.filter((t) => t.status === 'pending').length,
    categories: sortedCats(), employees: emps.map((e) => ({ ...e, ...progressFor(e.id, year) })),
  };
});

export async function mockApi(url, { method = 'GET', body } = {}, uid) {
  load();
  const u = new URL(url, location.href);
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = u.pathname.match(r.re);
    if (!m) continue;
    let me = null;
    if (r.auth) { me = userById(uid); if (!me) fail('Usuário não identificado'); }
    // cópia profunda: a interface nunca altera o "banco" por referência
    return JSON.parse(JSON.stringify(r.fn({ me, params: m.groups || {}, q: u.searchParams, body: body || {} })));
  }
  fail('Rota não encontrada');
}

// URL para abrir o certificado (blob gerado no navegador)
export function mockFileUrl(id) {
  id = Number(id);
  if (blobUrls.has(id)) return blobUrls.get(id);
  load();
  const t = db.trainings.find((x) => x.id === Number(id));
  if (!t) return '#';
  let blob;
  if (t.seedCert) blob = new Blob([certificatePdf(t.seedCert)], { type: 'application/pdf' });
  else {
    const b64 = ls.get(FILE_KEY(t.id)) || memFiles.get(t.id);
    if (!b64) return '#';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blob = new Blob([bytes], { type: t.cert_type });
  }
  const url = URL.createObjectURL(blob);
  blobUrls.set(id, url);
  return url;
}
