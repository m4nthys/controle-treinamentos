// Regras de pessoas e acesso, compartilhadas entre o servidor (Node) e o modo
// demonstração (navegador): perfis, senhas e importação da planilha de funcionários.

// ---------- Perfis ----------
// O perfil fica no cadastro da pessoa; não há escolha de perfil ao entrar.
//   employee: só a própria área
//   manager:  a própria área + telas de gestão do RH
//   admin:    conta técnica; tudo da gestão + define quem é gestor. Não tem meta de treinamentos.
export const ROLES = { employee: 'Funcionário', manager: 'Gestor do RH', admin: 'Admin geral' };
export const MAX_MANAGERS = 3;
export const isManager = (u) => u?.role === 'manager' || u?.role === 'admin';
// Quem entra nos resultados da empresa: funcionários ativos (inclusive os gestores do RH).
export const countsForCompany = (u) => !!u.active && u.role !== 'admin';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// (o apóstrofo inicial é o que toCsv põe antes de =, +, - e @)
const clean = (s, max = 160) => String(s ?? '').replace(/\s+/g, ' ').trim().replace(/^'(?=[=+\-@])/, '').slice(0, max);
const cleanEmail = (s) => clean(s).toLowerCase();
const validEmail = (s) => /^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]+$/.test(s);

// ---------- Senhas ----------
export const MIN_PASSWORD = 8;
export function passwordProblem(pw) {
  const s = String(pw ?? '');
  if (s.length < MIN_PASSWORD) return `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (s.length > 200) return 'Senha muito longa.';
  if (!/\p{L}/u.test(s) || !/\d/.test(s)) return 'A senha precisa ter letras e números.';
  return null;
}
// Senha provisória aleatória (~50 bits), sem caracteres que se confundem (0/o, 1/l/i).
export function provisionalPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  while (out.length < 10) {
    for (const b of globalThis.crypto.getRandomValues(new Uint8Array(16))) {
      if (b < abc.length * 8 && out.length < 10) out += abc[b % abc.length]; // descarta o resto para não enviesar
    }
  }
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

// ---------- Permissões ----------
// Gerar senha nova equivale a poder entrar como a pessoa: gestor só faz isso para
// funcionários; para outro gestor, só o admin.
export function resetPasswordProblem(me, target) {
  if (target.role === 'admin') return 'A senha do admin geral não é redefinida por esta tela.';
  if (target.role === 'manager' && me.role !== 'admin') return 'Somente o admin geral pode gerar nova senha para um gestor do RH.';
  if (!target.active) return 'Reative o funcionário antes de gerar uma nova senha.';
  return null;
}
export function roleProblem(me, target, role, users) {
  if (role === (target?.role ?? 'employee')) return null;
  if (role !== 'employee' && role !== 'manager') return 'Perfil de acesso inválido.';
  if (me.role !== 'admin') return 'Somente o admin geral pode alterar o perfil de acesso.';
  if (role === 'manager' && target && !target.active) return 'Reative o funcionário antes de torná-lo gestor do RH.';
  if (role === 'manager' && users.filter((u) => u.role === 'manager' && u.active).length >= MAX_MANAGERS) {
    return `Já existem ${MAX_MANAGERS} gestores do RH. Volte um deles para "Funcionário" antes de definir outro.`;
  }
  return null;
}
export function deactivateProblem(me, target) {
  if (target.role === 'admin') return 'A conta de admin geral não pode ser desativada.';
  if (target.id === me.id) return 'Você não pode desativar o seu próprio usuário.';
  return null;
}

// ---------- Cadastro manual ----------
// Retorna { error } ou { value } com os campos já limpos.
export function checkPerson(body, users, id = null) {
  const value = { name: clean(body.name), email: cleanEmail(body.email), job_title: clean(body.job_title) || null, manager: clean(body.manager) || null, team: clean(body.team) || null };
  if (!value.name) return { error: 'Informe o nome do funcionário.' };
  if (!validEmail(value.email)) return { error: 'Informe um e-mail válido.' };
  const other = users.find((u) => u.id !== id && u.email.toLowerCase() === value.email);
  if (other) return { error: `E-mail já cadastrado para ${other.name}${other.active ? '' : ' (desativado)'}.` };
  return { value };
}

// ---------- Importação da planilha de funcionários ----------
export const PERSON_FIELDS = { name: 'Nome', email: 'E-mail', job_title: 'Cargo', manager: 'Gestor', team: 'Time' };

// A planilha é a lista completa de funcionários: quem está nela fica ativo e com os
// dados dela; quem está ativo no sistema e não aparece nela foi desligado.
//
// rows: [{ line, name, email, job_title?, manager?, team? }]. Uma coluna que não existe
// na planilha vem undefined e não altera o cadastro; célula vazia limpa o campo.
export function resolvePeopleImport(rows, { users, me }) {
  const byEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
  const sheetEmails = new Set(rows.map((r) => cleanEmail(r.email)));
  const nameCount = new Map();
  for (const r of rows) { const n = norm(r.name); nameCount.set(n, (nameCount.get(n) || 0) + 1); }
  // Troca de e-mail: mesmo nome, sem ambiguidade, e o e-mail antigo sumiu da planilha.
  const findByName = (name) => {
    const n = norm(name);
    if (!n || nameCount.get(n) !== 1) return null;
    const c = users.filter((u) => countsForCompany(u) && norm(u.name) === n && !sheetEmails.has(u.email.toLowerCase()));
    return c.length === 1 ? c[0] : null;
  };

  const present = new Set(); // ids que aparecem na planilha, mesmo em linha com erro
  const lineOf = new Map();
  const out = rows.map((r) => {
    const p = { line: r.line, name: clean(r.name), email: cleanEmail(r.email) };
    for (const f of ['job_title', 'manager', 'team']) if (r[f] !== undefined) p[f] = clean(r[f]) || null;
    const u = byEmail.get(p.email) || findByName(p.name);
    if (u) present.add(u.id);

    const errors = [];
    if (!p.name) errors.push('Nome não informado');
    if (!p.email) errors.push('E-mail não informado');
    else if (!validEmail(p.email)) errors.push(`E-mail inválido: ${p.email}`);
    else if (lineOf.has(p.email)) errors.push(`E-mail repetido (já está na linha ${lineOf.get(p.email)})`);
    else if (u?.role === 'admin') errors.push('E-mail reservado para a conta de admin geral');
    if (errors.length) return { ...p, status: 'error', message: errors.join(' · '), changes: [] };
    lineOf.set(p.email, r.line);

    if (!u) return { ...p, status: 'new', changes: [] };
    const changes = Object.keys(PERSON_FIELDS).filter((f) => p[f] !== undefined && (p[f] ?? '') !== (u[f] ?? ''))
      .map((f) => ({ field: f, label: PERSON_FIELDS[f], from: u[f] ?? '', to: p[f] ?? '' }));
    const status = !u.active ? 'reactivated' : changes.length ? 'updated' : 'unchanged';
    return { ...p, userId: u.id, status, changes };
  });

  const missing = users.filter((u) => countsForCompany(u) && !present.has(u.id));
  return {
    rows: out,
    deactivate: missing.filter((u) => u.id !== me.id).map(({ id, name, email, job_title, team, role }) => ({ id, name, email, job_title, team, role })),
    selfMissing: missing.some((u) => u.id === me.id), // quem importa nunca se desativa
  };
}

// Conferência final antes de gravar: a quantidade de desligamentos tem de ser a que a pessoa viu.
export function importCommitProblem(result, expectDeactivate) {
  if (!result.rows.some((r) => r.status !== 'error')) return 'Nenhuma linha válida na planilha. Nada foi alterado.';
  if (Number(expectDeactivate) !== result.deactivate.length) return 'O cadastro mudou desde a conferência. Envie a planilha novamente para revisar.';
  return null;
}

// ---------- CSV ----------
export function toCsv(header, rows) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // evita que o Excel interprete como fórmula
    return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}

// ---------- Contas de demonstração ----------
// Só existem na base de exemplo (nunca na base criada com `npm run reset:vazio`).
export const DEMO_PASSWORD = 'treinamentos2026';
export const ADMIN_EMAIL = 'admin@marlabs.com';
export const DEMO_ACCOUNTS = [
  { email: ADMIN_EMAIL, name: 'Admin geral', hint: 'Gestão completa e definição dos gestores' },
  { email: 'carla.mendes@marlabs.com', name: 'Carla Mendes', hint: 'Gestor do RH: a própria meta + telas de gestão' },
  { email: 'igor.castro@marlabs.com', name: 'Igor Castro', hint: 'Funcionário do RH sem acesso de gestão' },
  { email: 'ana.souza@marlabs.com', name: 'Ana Souza', hint: 'Funcionário' },
];
