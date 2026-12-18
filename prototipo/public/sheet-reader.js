// Leitura de planilhas no navegador, sem bibliotecas: .xlsx (primeira aba) e .csv.
// Retorna uma matriz de linhas (array de arrays de células: string | number).

export async function readSheet(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  if (isZip) return readXlsx(buf);
  if (/\.xls$/i.test(file.name)) throw new Error('Formato .xls antigo não suportado. No Excel, use "Salvar como" → Pasta de Trabalho do Excel (.xlsx) ou CSV.');
  return readCsv(buf);
}

// ---------- CSV ----------
function decodeText(buf) {
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf); // CSV "ANSI" do Excel
  return text.replace(/^﻿/, '');
}
export function readCsv(buf) {
  const text = typeof buf === 'string' ? buf : decodeText(buf);
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delim = [';', ',', '\t'].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim()));
}

// ---------- XLSX (zip + XML) ----------
async function unzip(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Arquivo .xlsx inválido.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map();
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen));
    files.set(name, { method, csize, local });
    p += 46 + nlen + elen + clen;
  }
  return async (name) => {
    const f = files.get(name);
    if (!f) return null;
    const start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
    const data = buf.subarray(start, start + f.csize);
    if (f.method === 0) return dec.decode(data);
    if (f.method !== 8) throw new Error('Compressão do .xlsx não suportada.');
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  };
}

const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const tags = (el, name) => [...el.getElementsByTagNameNS('*', name)];
const colIndex = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

async function readXlsx(buf) {
  const read = await unzip(buf);
  // primeira aba, conforme a ordem do workbook
  let sheetPath = 'xl/worksheets/sheet1.xml';
  const wb = await read('xl/workbook.xml');
  const rels = await read('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const first = tags(xml(wb), 'sheet')[0];
    const rid = first?.getAttribute('r:id') || first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const rel = tags(xml(rels), 'Relationship').find((r) => r.getAttribute('Id') === rid);
    if (rel) { const t = rel.getAttribute('Target'); sheetPath = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); }
  }
  const sst = await read('xl/sharedStrings.xml');
  const strings = sst ? tags(xml(sst), 'si').map((si) => tags(si, 't').map((t) => t.textContent).join('')) : [];
  const sheet = await read(sheetPath);
  if (!sheet) throw new Error('Não foi possível ler a primeira aba da planilha.');
  const rows = [];
  for (const r of tags(xml(sheet), 'row')) {
    const row = [];
    for (const c of tags(r, 'c')) {
      const ref = c.getAttribute('r');
      const i = ref ? colIndex(ref) : row.length;
      const type = c.getAttribute('t');
      const v = tags(c, 'v')[0]?.textContent;
      let val;
      if (type === 's') val = strings[Number(v)] ?? '';
      else if (type === 'inlineStr') val = tags(c, 't').map((t) => t.textContent).join('');
      else if (type === 'str' || type === 'e') val = v ?? '';
      else if (type === 'b') val = v === '1' ? 'VERDADEIRO' : 'FALSO';
      else val = v == null || v === '' ? '' : Number(v);
      row[i] = val;
    }
    for (let k = 0; k < row.length; k++) if (row[k] === undefined) row[k] = '';
    if (row.some((x) => String(x).trim())) rows.push(row);
  }
  return rows;
}

// ---------- Cabeçalhos ----------
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const TRAINING_FIELDS = [
  ['email', (h) => h.includes('mail')],
  ['category', (h) => h.includes('classific') || h.includes('categoria')],
  // Instituição antes do curso: o cabeçalho "Qual nome da instituição ... que você realizou o curso?" também cita "curso".
  ['institution', (h) => h.includes('institui') || h.includes('plataforma')],
  ['course', (h) => h.includes('curso') || h.includes('certifica') || h.includes('treinamento') || h.includes('evento')],
  ['hours', (h) => h.includes('hora') || h.includes('mdu') || h.includes('carga')],
  ['date', (h) => h.includes('data') || h.includes('conclus')],
  ['employee', (h) => h.includes('nome') || h.includes('funcion') || h.includes('colaborador')],
];
// Planilha do RH: FUNCIONARIO, CODSITUACAO, CARGOOATUAL, EMAIL, LIDER, GESTOR, DEPARTAMENTO.
// CODSITUACAO, LIDER e GESTOR não são lidos: nenhuma regra os reconhece, e o gestor cadastrado não muda.
export const PEOPLE_FIELDS = [
  ['email', (h) => h.includes('mail') && !/gestor|lider/.test(h)],
  ['team', (h) => /\btime\b|equipe|\barea\b|departamento|squad/.test(h)],
  ['job_title', (h) => /cargo|funcao/.test(h)],
  ['name', (h) => /nome|funcionario|colaborador/.test(h) && !/gestor|lider/.test(h)],
];
export const FIELD_LABELS = { email: 'E-mail', employee: 'Nome do funcionário', category: 'Classificação', course: 'Nome do curso', institution: 'Instituição', hours: 'Horas', date: 'Data de conclusão' };

// Encontra a linha de cabeçalho (nas 10 primeiras) e mapeia colunas -> campos.
export function mapColumns(rows, fields = TRAINING_FIELDS, minColumns = 3) {
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const map = {};
    rows[i].forEach((h, col) => {
      const n = norm(h);
      if (!n) return;
      const f = fields.find(([key, test]) => map[key] == null && test(n));
      if (f) map[f[0]] = col;
    });
    if (Object.keys(map).length >= minColumns) return { headerRow: i, map };
  }
  return null;
}

export function toRecords(rows, { headerRow, map }) {
  return rows.slice(headerRow + 1).map((r, k) => {
    const rec = { line: headerRow + k + 2 };
    for (const [field, col] of Object.entries(map)) rec[field] = r[col] ?? '';
    return rec;
  });
}

export const TEMPLATE_CSV = '﻿' + [
  'Nome Completo;Email Marlabs;Classificação;Nome do curso/ certificação;Quantidade de horas;Data de conclusão;Qual nome da instituição de ensino ou plataforma que você realizou o curso?',
  'Ana Souza;ana.souza@marlabs.com;Treinamentos Técnicos;Trilha Treinamentos IA Microsoft;9;28/03/2026;Microsoft Learn',
  'Bruno Lima;bruno.lima@marlabs.com;Aulas de Inglês;Inglês para Negócios;15;10/05/2026;Open English',
  'Camila Rocha;camila.rocha@marlabs.com;Treinamentos Comportamentais;Inteligência Emocional;3,5;02/06/2026;Sebrae',
  'Daniel Alves;daniel.alves@marlabs.com;Treinamentos dos processos da Marlabs;LGPD na prática;2;15/07/2026;Marlabs',
].join('\r\n');
