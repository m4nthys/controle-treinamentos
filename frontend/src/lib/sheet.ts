// Leitura de planilhas no navegador, sem bibliotecas: .xlsx (primeira aba) e .csv.
import { normalize } from './format';

export type Cell = string | number;
/** Todas as linhas, inclusive as vazias: a posição é o número da linha no Excel. */
export type Sheet = Cell[][];
export type SheetRecord = { line: number } & Record<string, Cell>;

export async function readSheet(file: File): Promise<Sheet> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readXlsx(bytes);
  if (/\.xls$/i.test(file.name)) {
    throw new Error(
      'Formato .xls antigo não suportado. No Excel, use "Salvar como" → Pasta de Trabalho do Excel (.xlsx) ou CSV.',
    );
  }
  return readCsv(decodeText(bytes));
}

// ---------- CSV ----------
function decodeText(bytes: Uint8Array<ArrayBuffer>) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes); // CSV "ANSI" do Excel
  }
}

export function readCsv(content: string): Sheet {
  const text = content.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/).find((line) => line.trim()) ?? '';
  const delimiter = [';', ',', '\t']
    .map((d) => ({ d, columns: firstLine.split(d).length }))
    .sort((a, b) => b.columns - a.columns)[0].d;
  const rows: Sheet = [];
  let row: Cell[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) endCell();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else cell += ch;
  }
  if (cell || row.length) endRow();
  return rows;
}

// ---------- XLSX (zip + XML) ----------
function unzip(bytes: Uint8Array<ArrayBuffer>) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Arquivo .xlsx inválido.');
  const files = new Map<string, { method: number; size: number; offset: number }>();
  const decoder = new TextDecoder();
  let p = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0 && view.getUint32(p, true) === 0x02014b50; n--) {
    const nameLength = view.getUint16(p + 28, true);
    files.set(decoder.decode(bytes.subarray(p + 46, p + 46 + nameLength)), {
      method: view.getUint16(p + 10, true),
      size: view.getUint32(p + 20, true),
      offset: view.getUint32(p + 42, true),
    });
    p += 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }
  return async (name: string) => {
    const file = files.get(name);
    if (!file) return null;
    const start = file.offset + 30 + view.getUint16(file.offset + 26, true) + view.getUint16(file.offset + 28, true);
    const data = bytes.subarray(start, start + file.size);
    if (file.method === 0) return decoder.decode(data);
    if (file.method !== 8) throw new Error('Compressão do .xlsx não suportada.');
    return new Response(new Response(data).body!.pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}

const parseXml = (text: string) => new DOMParser().parseFromString(text, 'application/xml');
const tags = (parent: Document | Element, name: string) => [...parent.getElementsByTagNameNS('*', name)];
const columnIndex = (ref: string) =>
  [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

async function readXlsx(bytes: Uint8Array<ArrayBuffer>): Promise<Sheet> {
  const read = unzip(bytes);
  const sheet = await read(await firstSheetPath(read));
  if (!sheet) throw new Error('Não foi possível ler a primeira aba da planilha.');
  const shared = await read('xl/sharedStrings.xml');
  const textOf = (el: Element) =>
    tags(el, 't')
      .map((t) => t.textContent)
      .join('');
  const strings = shared ? tags(parseXml(shared), 'si').map(textOf) : [];

  const value = (cell: Element): Cell => {
    const raw = tags(cell, 'v')[0]?.textContent ?? '';
    switch (cell.getAttribute('t')) {
      case 's':
        return strings[Number(raw)] ?? '';
      case 'inlineStr':
        return textOf(cell);
      case 'str':
      case 'e':
        return raw;
      case 'b':
        return raw === '1' ? 'VERDADEIRO' : 'FALSO';
      default:
        return raw === '' ? '' : Number(raw);
    }
  };
  // Linhas e células vazias não vêm no arquivo: cada uma volta para a sua posição.
  const rows: Sheet = [];
  for (const row of tags(parseXml(sheet), 'row')) {
    const cells: Cell[] = [];
    for (const cell of tags(row, 'c')) {
      const ref = cell.getAttribute('r');
      cells[ref ? columnIndex(ref) : cells.length] = value(cell);
    }
    const number = Number(row.getAttribute('r')) || rows.length + 1;
    rows[number - 1] = Array.from(cells, (c) => c ?? '');
  }
  return Array.from(rows, (row) => row ?? []);
}

async function firstSheetPath(read: ReturnType<typeof unzip>) {
  const workbook = await read('xl/workbook.xml');
  const relations = await read('xl/_rels/workbook.xml.rels');
  if (workbook && relations) {
    const id = tags(parseXml(workbook), 'sheet')[0]?.getAttribute('r:id');
    const target = tags(parseXml(relations), 'Relationship')
      .find((r) => r.getAttribute('Id') === id)
      ?.getAttribute('Target');
    if (target) return target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
  }
  return 'xl/worksheets/sheet1.xml';
}

// ---------- Cabeçalhos ----------
export interface SheetField {
  key: string;
  label: string;
  required?: boolean;
  /** Reconhece a coluna pelo nome, já sem acento e em minúsculas. */
  test: (header: string) => boolean;
}

// A ordem importa: a primeira regra que reconhecer o cabeçalho fica com a coluna.
export const TRAINING_FIELDS: SheetField[] = [
  { key: 'email', label: 'E-mail', test: (h) => h.includes('mail') },
  { key: 'category', label: 'Classificação', required: true, test: (h) => /classific|categoria/.test(h) },
  // Antes do curso: o cabeçalho "Qual nome da instituição ... que você realizou o curso?" também cita "curso".
  { key: 'institution', label: 'Instituição', test: (h) => /institui|plataforma/.test(h) },
  { key: 'course', label: 'Nome do curso', required: true, test: (h) => /curso|certifica|treinamento|evento/.test(h) },
  { key: 'hours', label: 'Horas', required: true, test: (h) => /hora|mdu|carga/.test(h) },
  { key: 'date', label: 'Data de conclusão', required: true, test: (h) => /data|conclus/.test(h) },
  { key: 'employee', label: 'Nome do funcionário', test: (h) => /nome|funcion|colaborador/.test(h) },
];
// Planilha do RH: FUNCIONARIO, CODSITUACAO, CARGOOATUAL, EMAIL, LIDER, GESTOR, DEPARTAMENTO.
// CODSITUACAO, LIDER e GESTOR não são lidos: nenhuma regra os reconhece, e o gestor cadastrado não muda.
export const PEOPLE_FIELDS: SheetField[] = [
  { key: 'email', label: 'E-mail', required: true, test: (h) => h.includes('mail') && !/gestor|lider/.test(h) },
  { key: 'team', label: 'Time', test: (h) => /\btime\b|equipe|\barea\b|departamento|squad/.test(h) },
  { key: 'job_title', label: 'Cargo', test: (h) => /cargo|funcao/.test(h) },
  { key: 'name', label: 'Nome', required: true, test: (h) => /nome|funcionario|colaborador/.test(h) && !/gestor|lider/.test(h) },
];

export interface Columns {
  headerRow: number;
  /** campo → índice da coluna */
  map: Record<string, number>;
}

/** Encontra a linha de cabeçalho (nas 10 primeiras) e relaciona as colunas aos campos. */
export function mapColumns(rows: Sheet, fields: SheetField[], minColumns: number): Columns | null {
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const map: Record<string, number> = {};
    rows[i].forEach((cell, column) => {
      const header = normalize(String(cell));
      const field = header && fields.find((f) => map[f.key] === undefined && f.test(header));
      if (field) map[field.key] = column;
    });
    if (Object.keys(map).length >= minColumns) return { headerRow: i, map };
  }
  return null;
}

export function toRecords(rows: Sheet, { headerRow, map }: Columns): SheetRecord[] {
  const columns = Object.entries(map);
  return rows
    .slice(headerRow + 1)
    .map((row, i) => ({
      line: headerRow + i + 2,
      ...Object.fromEntries(columns.map(([field, column]) => [field, row[column] ?? ''])),
    }))
    .filter((record: SheetRecord) => columns.some(([field]) => String(record[field]).trim()));
}
