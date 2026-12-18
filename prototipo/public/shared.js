// Código compartilhado entre o servidor (Node) e o modo demonstração (navegador):
// regras de pontuação, gerador de PDF de exemplo e dados de exemplo.
// (regras de pessoas, perfis e senhas ficam em people.js)
import { ADMIN_EMAIL, countsForCompany } from './people.js';

// ---------- Regras ----------
// Horas aprovadas contam até o máximo da categoria; o mínimo indica a meta.
export function categoryStatus(c, approved) {
  const min = c.min_hours, max = c.max_hours;
  const counted = max != null ? Math.min(approved, max) : approved;
  let status = 'none';
  if (max != null && approved >= max) status = 'max';
  else if (min != null && approved < min) status = 'below';
  else if (min != null || max != null) status = 'ok';
  return { counted, status, excess: max != null ? Math.max(0, approved - max) : 0, missing: min != null ? Math.max(0, min - approved) : 0 };
}

export const DEFAULT_ANNUAL_GOAL = 100;

// ---------- Categorias ----------
// 4 categorias. As antigas "Comportamentais" (6) e "Processos da Marlabs" (5)
// foram unidas a "Técnicos" (1) e "Eventos" (4).
export const CATEGORIES = [
  { id: 1, name: 'Treinamentos Técnicos e Comportamentais', short: 'Técnicos e Comportamentais', color: '#EF7D22', min_hours: 10, max_hours: 80, sort: 0 },
  { id: 2, name: 'Aulas de Inglês', short: 'Inglês', color: '#22A9C4', min_hours: 10, max_hours: 80, sort: 1 },
  { id: 3, name: 'Treinamentos das regras de negócio', short: 'Regra de negócio', color: '#7E57C2', min_hours: null, max_hours: 15, sort: 2 },
  { id: 4, name: 'Eventos Corporativos e Processos Marlabs', short: 'Eventos e Processos', color: '#6DAA2C', min_hours: 5, max_hours: 15, sort: 3 },
];
export const CATEGORY_MERGES = { 6: 1, 5: 4 }; // id antigo -> id novo

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Converte o texto da classificação (ex.: do Pipefy) para uma categoria atual.
// adjusted=true quando o texto era de uma categoria que deixou de existir.
export function mapCategory(text, cats) {
  const t = norm(text);
  if (!t) return null;
  const exact = cats.find((c) => norm(c.name) === t || norm(c.short) === t);
  if (exact) return { id: exact.id, adjusted: false };
  if (t.includes('ingles') || t.includes('english')) return { id: 2, adjusted: false };
  if (t.includes('regra')) return { id: 3, adjusted: false };
  if (t.includes('tecnic')) return { id: 1, adjusted: false };
  if (t.includes('comportament')) return { id: 1, adjusted: true };
  if (t.includes('evento')) return { id: 4, adjusted: false };
  if (t.includes('processo')) return { id: 4, adjusted: true };
  return null;
}

// ---------- Importação de planilha ----------
// Aceita: número serial do Excel, dd/mm/aaaa, dd/mm/aa, aaaa-mm-dd. Vazio -> null.
export function parseDateValue(v) {
  if (v == null || v === '') return { date: null };
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(String(v).trim())) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(v)) * 86400000);
    return { date: d.toISOString().slice(0, 10) };
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let y, mo, d;
  if (m) [, y, mo, d] = m;
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) { [, d, mo, y] = m; if (y.length === 2) y = '20' + y; }
  else return { error: `Data inválida: "${s}"` };
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dt = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso) return { error: `Data inválida: "${s}"` };
  return { date: iso };
}
export function parseHoursValue(v) {
  // Igual ao backend: com vírgula, o ponto é separador de milhar ("1.234,5"); sem vírgula, o ponto é decimal ("1.5").
  let text = typeof v === 'number' ? '' : String(v ?? '').replace(/[^\d,.-]/g, '');
  if (text.includes(',')) text = text.replaceAll('.', '').replace(',', '.');
  const n = typeof v === 'number' ? v : parseFloat(text);
  return Number.isFinite(n) && n > 0 && n <= 1000 ? Math.round(n * 100) / 100 : null;
}
export const dupKey = (userId, name, date) => `${userId}|${norm(name)}|${date || ''}`;

// rows: [{ line, email, employee, category, course, institution, hours, date }]
// existing: Set de dupKey() dos treinamentos já cadastrados (não recusados).
export function resolveImportRows(rows, { users, cats, existing }) {
  const emps = users.filter(countsForCompany);
  const inactive = users.filter((u) => !u.active);
  const byEmail = new Map(emps.map((u) => [norm(u.email), u]));
  const byName = new Map(emps.map((u) => [norm(u.name), u]));
  const seen = new Set();
  return rows.map((r) => {
    const out = { line: r.line, course: String(r.course ?? '').trim(), institution: String(r.institution ?? '').trim() || null, raw: r };
    const errors = [];
    const u = (r.email && byEmail.get(norm(r.email))) || (r.employee && byName.get(norm(r.employee)));
    const gone = !u && inactive.find((x) => (r.email ? norm(x.email) === norm(r.email) : norm(x.name) === norm(r.employee)));
    if (u) { out.userId = u.id; out.userName = u.name; } else if (gone) errors.push(`Funcionário desativado: ${gone.name}`);
    else errors.push(r.email || r.employee ? `Funcionário não encontrado: ${r.email || r.employee}` : 'Funcionário não informado');
    const cat = mapCategory(r.category, cats);
    if (cat) {
      const c = cats.find((x) => x.id === cat.id);
      out.categoryId = c.id; out.categoryName = c.name; out.categoryColor = c.color;
      if (cat.adjusted) out.adjustedFrom = String(r.category).trim();
    } else errors.push(r.category ? `Classificação desconhecida: ${r.category}` : 'Classificação não informada');
    if (!out.course) errors.push('Nome do treinamento não informado');
    out.hours = parseHoursValue(r.hours);
    if (out.hours == null) errors.push(String(r.hours ?? '').trim() ? `Horas inválidas: ${r.hours}` : 'Quantidade de horas não informada');
    const d = parseDateValue(r.date);
    if (d.error) errors.push(d.error); else out.date = d.date;
    if (errors.length) return { ...out, status: 'error', message: errors.join(' · ') };
    const key = dupKey(out.userId, out.course, out.date);
    if (existing.has(key)) return { ...out, status: 'duplicate', message: 'Já cadastrado para este funcionário (mesmo nome e data)' };
    if (seen.has(key)) return { ...out, status: 'duplicate', message: 'Linha repetida na planilha' };
    seen.add(key);
    return { ...out, status: out.adjustedFrom ? 'adjusted' : 'ok', message: out.adjustedFrom ? `Categoria ajustada: "${out.adjustedFrom}" → "${out.categoryName}"` : '' };
  });
}

// cats: categorias ordenadas; sums(catId) => { approved, pending }
export function summarizeProgress(cats, sums, goal = DEFAULT_ANNUAL_GOAL) {
  const categories = cats.map((c) => {
    const { approved = 0, pending = 0 } = sums(c.id) || {};
    return { id: c.id, name: c.name, short: c.short, color: c.color, min: c.min_hours, max: c.max_hours, approved, pending, ...categoryStatus(c, approved) };
  });
  const withMin = categories.filter((c) => c.min != null && c.min > 0);
  const counted = categories.reduce((s, c) => s + c.counted, 0);
  const below = withMin.filter((c) => c.approved < c.min);
  return {
    categories,
    totals: {
      approved: categories.reduce((s, c) => s + c.approved, 0),
      counted,
      pending: categories.reduce((s, c) => s + c.pending, 0),
      goal,
      goalPct: goal ? Math.min(100, Math.round((counted / goal) * 100)) : 100,
      missingToGoal: Math.max(0, goal - counted),
      minsMissing: below.map((c) => c.short),
      // meta cumprida = atingiu a meta anual de MDUs E todos os mínimos por categoria
      metGoal: counted >= goal && below.length === 0,
    },
  };
}

// ---------- PDF mínimo (certificados de exemplo) ----------
function latin1(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); out[i] = c < 256 ? c : 63; }
  return out;
}
export function makePdf(lines) {
  const escPdf = (s) => s.replace(/[\\()]/g, '\\$&');
  const body = lines.map((l, i) => `${i ? '0 -30 Td ' : ''}/F1 ${i === 0 ? 22 : 14} Tf (${escPdf(l)}) Tj`).join(' ');
  const content = `BT 60 700 Td ${body} ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  out += offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return latin1(out); // 1 caractere = 1 byte (latin1), então os offsets batem
}
export function certificatePdf({ userName, course, hours, date }) {
  return makePdf([
    'CERTIFICADO DE CONCLUSÃO',
    '',
    `Certificamos que ${userName}`,
    `concluiu o curso "${course}"`,
    `com carga horária de ${String(hours).replace('.', ',')} hora(s)${date ? ' em ' + date.split('-').reverse().join('/') : ''}.`,
    '',
    '(documento de exemplo gerado para o protótipo)',
  ]);
}

// ---------- Dados de exemplo ----------
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Retorna { categories, users, trainings }. Treinamentos com `seedCert` têm um
// certificado PDF de exemplo (gerado por certificatePdf).
export function buildSeed() {
  const rand = rng(42);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const uuid = () => globalThis.crypto.randomUUID();

  const categories = CATEGORIES.map((c) => ({ ...c }));

  const person = (id, name, email, job_title, manager, team, extra = {}) => ({ id, name, email, job_title, manager, team, role: 'employee', active: 1, deactivated_at: null, must_change: 0, ...extra });
  const HR = 'Recursos Humanos', DIRECTOR = 'Marcelo Duarte';
  const users = [
    // RH: 3 gestores do sistema + 2 pessoas sem acesso de gestão. Todos têm meta de treinamentos.
    person(1, 'Carla Mendes', 'carla.mendes@marlabs.com', 'Coordenação de RH', DIRECTOR, HR, { role: 'manager' }),
    person(2, 'Paulo Henrique', 'paulo.henrique@marlabs.com', 'Analista de RH Sênior', 'Carla Mendes', HR, { role: 'manager' }),
    person(3, 'Renata Dias', 'renata.dias@marlabs.com', 'Analista de RH Pleno', 'Carla Mendes', HR, { role: 'manager' }),
    person(4, 'Igor Castro', 'igor.castro@marlabs.com', 'Assistente de RH', 'Carla Mendes', HR),
    person(5, 'Beatriz Farias', 'beatriz.farias@marlabs.com', 'Analista de Recrutamento', 'Carla Mendes', HR, { must_change: 1 }),
    person(9, 'Admin geral', ADMIN_EMAIL, null, null, null, { role: 'admin' }),
  ];
  const emps = [
    'Ana Souza', 'Bruno Lima', 'Camila Rocha', 'Daniel Alves', 'Eduarda Martins', 'Felipe Costa',
    'Gabriela Nunes', 'Henrique Barros', 'Isabela Ferreira', 'João Pedro Ribeiro', 'Larissa Gomes',
    'Marcos Teixeira', 'Natália Cardoso', 'Rafael Monteiro', 'Sofia Andrade', 'Thiago Moreira',
    'Vanessa Pires', 'Lucas Carvalho',
  ];
  const areas = ['Engenharia', 'QA', 'Dados', 'Produto', 'Infraestrutura'];
  const leads = {}; // a primeira pessoa de cada time é a gestora dele
  const slug = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(' ').filter((p) => p.length > 2 || p === 'joao').slice(0, 2).join('.');
  const empIds = emps.map((n, i) => {
    const id = 10 + i;
    const team = pick(areas), lead = leads[team];
    if (!lead) leads[team] = n;
    users.push(person(id, n, `${slug(n)}@marlabs.com`, lead ? `Analista de ${team} ${['Júnior', 'Pleno', 'Sênior'][i % 3]}` : `Coordenação de ${team}`, lead || DIRECTOR, team));
    return id;
  });
  // exemplo de desligamento: o histórico fica guardado, mas não conta nos resultados
  const GONE = 28;
  users.push(person(GONE, 'Otávio Reis', 'otavio.reis@marlabs.com', 'Analista de Dados Pleno', leads.Dados, 'Dados', { active: 0, deactivated_at: '2026-10-30T18:00:00' }));
  const nameOf = (id) => users.find((u) => u.id === id).name;

  const trainings = [];
  // os dados de exemplo ainda usam os ids antigos (5 e 6); aqui são unidos às categorias atuais
  const push = (t) => trainings.push({
    id: trainings.length + 1, description: null, rejection_reason: null, batch_id: null,
    seedCert: null, cert_name: null, cert_type: null, reviewed_by: null, reviewed_at: null, ...t,
    category_id: CATEGORY_MERGES[t.category_id] ?? t.category_id,
  });

  const addEmp = (uid, cat, name, inst, hours, date, status, extra = {}) => {
    let reviewer = status === 'pending' ? null : pick([1, 2]);
    if (reviewer === uid) reviewer = 3;
    push({
      user_id: uid, category_id: cat, name, institution: inst, description: extra.desc || null, hours, completion_date: date,
      status, rejection_reason: extra.reason || null, source: 'employee',
      seedCert: { userName: nameOf(uid), course: name, hours, date },
      cert_name: `certificado-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.pdf`, cert_type: 'application/pdf',
      created_by: uid, created_at: extra.created || `${date}T10:00:00`,
      reviewed_by: reviewer, reviewed_at: reviewer ? `${date}T16:00:00` : null,
    });
  };
  const addHr = (uid, cat, name, inst, hours, date, batch, by = 1) => push({
    user_id: uid, category_id: cat, name, institution: inst, hours, completion_date: date, status: 'approved', source: 'hr',
    batch_id: batch, created_by: by, created_at: `${date}T18:00:00`, reviewed_by: by, reviewed_at: `${date}T18:00:00`,
  });

  // Eventos corporativos lançados pelo RH em lote
  const anaEvents = ['Merit Hugs Fev 2026', 'Merit Hugs Abril 2026', 'Merit Hugs Agosto 26', 'Strategy Road- Outubro 26', 'Merit Hugs Outubro 2026'];
  for (const [n, h, d] of [
    ['Merit Hugs Fev 2026', 1.5, '2026-02-20'],
    ['Merit Hugs Abril 2026', 1, '2026-04-17'],
    ['Merit Hugs Agosto 26', 1, '2026-08-21'],
    ['Strategy Road- Outubro 26', 1, '2026-10-08'],
    ['Merit Hugs Outubro 2026', 1, '2026-10-23'],
    ['Merit Hugs', 1, '2025-11-14'],
    ['Strategy Road 2025', 2, '2025-09-12'],
  ]) {
    const batch = uuid();
    for (const uid of empIds) {
      if (uid === 10 && !anaEvents.includes(n)) continue;
      if (uid !== 10 && rand() < 0.2) continue;
      addHr(uid, 4, n, 'Marlabs', h, d, batch, pick([1, 2]));
    }
  }
  // Treinamentos lançados em lote pelo RH
  for (const [cat, n, h, d] of [
    [1, 'Marlabs Talks- QA', 1, '2026-05-14'],
    [1, 'Marlabs Talks- Competência do Futuro com IA', 1.5, '2026-07-09'],
    [5, 'Código de Ética e Conduta Marlabs', 1, '2026-03-03'],
    [6, 'Workshop de Comunicação Não Violenta', 3, '2026-06-18'],
  ]) {
    const batch = uuid();
    for (const uid of empIds) {
      if (rand() < 0.3 && uid !== 10) continue;
      if (uid === 10 && cat > 1) continue;
      addHr(uid, cat, n, 'Marlabs', h, d, batch);
    }
  }

  // Ana Souza — reproduz a lista atual do Pipefy
  addEmp(10, 1, 'Trilha Treinamentos IA Microsoft', 'Microsoft Learn', 9, '2026-03-28', 'approved');
  addEmp(10, 2, 'Certificado Internacional Inglês', 'EF SET', 1.5, '2026-06-02', 'approved');
  addEmp(10, 1, 'iFood Camp', 'iFood', 2, '2026-08-05', 'approved');
  addEmp(10, 1, 'Trilha Treinamentos IA Anthropic', 'Anthropic Academy', 6, '2026-11-12', 'approved');
  addEmp(10, 2, 'Inglês para Negócios - Módulo 1', 'Open English', 6, '2026-11-30', 'pending', { created: '2026-12-02T09:12:00', desc: 'Curso online de inglês para negócios, módulo 1.' });
  addEmp(10, 3, 'Regras de faturamento - Cliente Seguros', 'Marlabs', 3, '2026-09-10', 'rejected', { reason: 'Certificado ilegível. Por favor, reenvie o arquivo em PDF com a carga horária visível.' });

  // Demais funcionários
  const pool = {
    1: [['AWS Cloud Practitioner', 'AWS Skill Builder', 12], ['Docker e Kubernetes na prática', 'Alura', 16], ['Scrum Fundamentals', 'Scrum.org', 8],
      ['Azure Fundamentals AZ-900', 'Microsoft Learn', 10], ['Clean Code em Java', 'Udemy', 6], ['Power BI Avançado', 'DIO', 14],
      ['Trilha Treinamentos IA Microsoft', 'Microsoft Learn', 9], ['Testes automatizados com Cypress', 'Alura', 8], ['Python para Dados', 'Coursera', 20]],
    2: [['Aulas de Inglês - módulo intermediário', 'Wizard', 20], ['Inglês para Negócios', 'Open English', 15], ['Conversação em Inglês', 'EF English Live', 10], ['Certificado Internacional Inglês', 'EF SET', 1.5]],
    3: [['Regras de negócio - Faturamento', 'Marlabs', 3], ['Onboarding de domínio - Seguros', 'Marlabs', 5], ['Regras de negócio - Cliente Varejo', 'Marlabs', 4]],
    5: [['Processos internos - Onboarding', 'Marlabs', 2], ['LGPD na prática', 'Marlabs', 2]],
    6: [['Inteligência Emocional', 'Sebrae', 3], ['Feedback e Liderança', 'FGV Online', 6]],
  };
  const dates2026 = () => `2026-${String(1 + Math.floor(rand() * 11)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 27)).padStart(2, '0')}`;
  for (const uid of empIds.slice(1)) {
    const n = 2 + Math.floor(rand() * 6);
    for (let i = 0; i < n; i++) {
      const cat = pick([1, 1, 1, 2, 2, 3, 5, 6]);
      const [name, inst, h] = pick(pool[cat]);
      const d = rand() < 0.15 ? `2025-${String(3 + Math.floor(rand() * 9)).padStart(2, '0')}-15` : dates2026();
      addEmp(uid, cat, name, inst, h, d, 'approved');
    }
  }
  // Pendentes de aprovação (fila do RH)
  [
    [11, 1, 'AWS Solutions Architect Associate', 'AWS Skill Builder', 24, '2026-11-28'],
    [12, 2, 'Aulas de Inglês - módulo avançado', 'Wizard', 18, '2026-12-01'],
    [13, 1, 'Fundamentos de Terraform', 'HashiCorp Learn', 7, '2026-11-20'],
    [14, 6, 'Gestão do Tempo', 'Sebrae', 2, '2026-11-25'],
    [15, 1, 'Docker e Kubernetes na prática', 'Alura', 16, '2026-12-03'],
    [16, 4, 'Meetup interno de Arquitetura', 'Marlabs', 2, '2026-11-27'],
    [17, 2, 'Conversação em Inglês', 'EF English Live', 10, '2026-12-05'],
    [19, 3, 'Regras de negócio - Cliente Varejo', 'Marlabs', 4, '2026-12-04'],
    [21, 1, 'Python para Dados', 'Coursera', 20, '2026-12-08'],
  ].forEach(([u, c, n, i, h, d], k) => addEmp(u, c, n, i, h, d, 'pending', { created: `2026-12-0${(k % 9) + 1}T1${k % 10}:30:00` }));
  addEmp(18, 1, 'Curso de Excel básico', 'YouTube', 40, '2026-10-02', 'rejected', { reason: 'O comprovante não informa a carga horária nem o nome do participante.' });

  // alguns funcionários mais adiantados, para o painel mostrar quem já cumpriu a meta
  [[11, '2026-05-22'], [14, '2026-06-12'], [17, '2026-04-03'], [20, '2026-07-17'], [23, '2026-09-04'], [26, '2026-03-27']].forEach(([uid, d], k) => {
    addEmp(uid, 1, k % 2 ? 'Formação Full Stack' : 'Formação em Engenharia de Dados', k % 2 ? 'Rocketseat' : 'DSA', 36 + k * 4, d, 'approved');
    addEmp(uid, 2, 'Inglês intensivo - semestre', 'Wizard', 28 + k * 3, d.replace(/-(\d\d)-/, (m, mm) => `-${String(Math.min(11, Number(mm) + 2)).padStart(2, '0')}-`), 'approved');
    addEmp(uid, 4, 'Integração e processos Marlabs', 'Marlabs', 3, d, 'approved');
  });

  // Equipe do RH: mesmo processo dos demais (envio, aprovação e meta anual)
  for (const uid of [1, 2, 3, 4, 5, GONE]) {
    addHr(uid, 4, 'Merit Hugs Agosto 26', 'Marlabs', 1, '2026-08-21', 'rh-merit-hugs-ago-26');
    addHr(uid, 4, 'Código de Ética e Conduta Marlabs', 'Marlabs', 1, '2026-03-03', 'rh-codigo-etica-26');
  }
  addEmp(1, 1, 'Gestão de Pessoas', 'FGV Online', 40, '2026-05-15', 'approved');
  addEmp(1, 2, 'Inglês para Negócios', 'Open English', 30, '2026-09-18', 'approved');
  addEmp(1, 1, 'People Analytics', 'Coursera', 12, '2026-12-02', 'pending');
  addEmp(2, 1, 'Legislação Trabalhista', 'Sebrae', 16, '2026-04-10', 'approved');
  addEmp(2, 2, 'Conversação em Inglês', 'EF English Live', 10, '2026-07-22', 'approved');
  addEmp(3, 1, 'Feedback e Liderança', 'FGV Online', 6, '2026-06-09', 'approved');
  addEmp(4, 1, 'Power BI Avançado', 'DIO', 14, '2026-08-14', 'approved');
  addEmp(4, 2, 'Aulas de Inglês - módulo intermediário', 'Wizard', 20, '2026-10-20', 'pending');
  addEmp(GONE, 1, 'Python para Dados', 'Coursera', 60, '2026-06-25', 'approved');
  addEmp(GONE, 2, 'Inglês intensivo - semestre', 'Wizard', 35, '2026-07-30', 'approved');

  // Histórico importado do Pipefy: entram aprovados e sem o arquivo do certificado (1ª fase da migração)
  const importBatch = 'import-' + uuid();
  for (const [u, c, n, i, h, d] of [[10,1,"Fundamentos de Power Automate","Microsoft Learn",6,"2025-04-10"],[10,2,"Inglês Conversação - Turma 2025","Wizard",12,"2025-08-22"],[10,3,"Regras de negócio - Cliente Atacado","Marlabs",3,"2025-06-05"],[11,1,"Git e GitHub Essencial","Alura",8,"2025-03-18"],[12,2,"Inglês para Reuniões","Open English",10,"2025-09-09"],[14,1,"Introdução a Cloud Computing","Coursera",12,"2025-05-27"]]) addHr(u, c, n, i, h, d, importBatch, 9);

  return { categories, users, trainings, settings: { annual_goal: DEFAULT_ANNUAL_GOAL } };
}
