import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { toCsv } from './csv';
import { cycleText, decimalText, formatDate, formatHours, matches, ruleText, todayInput } from './format';
import { mapColumns, PEOPLE_FIELDS, readCsv, readSheet, toRecords, TRAINING_FIELDS, type SheetField } from './sheet';

async function example(name: string, fields: SheetField[]) {
  const rows = await readSheet(new File([readFileSync(`../exemplos/${name}`)], name));
  return toRecords(rows, mapColumns(rows, fields, 2)!);
}

test('lê a planilha .xlsx de treinamentos', async () => {
  const records = await example('planilha-exemplo-importacao.xlsx', TRAINING_FIELDS);
  expect(records.length).toBeGreaterThan(5);
  expect(records[0].line).toBe(2);
  expect(records[0]).toHaveProperty('course');
  expect(String(records[0].email)).toContain('@');
});

test('lê a planilha .xlsx de funcionários', async () => {
  const records = await example('planilha-exemplo-funcionarios.xlsx', PEOPLE_FIELDS);
  expect(Object.keys(records[0]).sort()).toEqual(['email', 'job_title', 'line', 'name', 'team']);
});

test('colunas da planilha do RH: líder, gestor e situação são ignorados', () => {
  const header = [['FUNCIONARIO', 'CODSITUACAO', 'CARGOOATUAL', 'EMAIL', 'LIDER', 'GESTOR', 'DEPARTAMENTO']];
  expect(mapColumns(header, PEOPLE_FIELDS, 2)?.map).toEqual({
    name: 0,
    job_title: 2,
    email: 3,
    team: 6,
  });
});

test('CSV: separador, aspas e número da linha com linhas em branco', () => {
  const rows = readCsv('﻿Nome;E-mail\r\n"Souza; Ana";ana@x.com\r\n\r\n"Bia ""B""";bia@x.com\r\n');
  const records = toRecords(rows, mapColumns(rows, PEOPLE_FIELDS, 2)!);
  expect(records).toEqual([
    { line: 2, name: 'Souza; Ana', email: 'ana@x.com' },
    { line: 4, name: 'Bia "B"', email: 'bia@x.com' },
  ]);
});

test('colunas: "Nome do gestor" não é confundida com "Nome"', () => {
  const header = [['Nome do gestor', 'E-mail do gestor', 'Nome', 'E-mail', 'Função', 'Equipe']];
  expect(mapColumns(header, PEOPLE_FIELDS, 2)?.map).toEqual({ name: 2, email: 3, job_title: 4, team: 5 });
  expect(mapColumns([['qualquer', 'coisa']], PEOPLE_FIELDS, 2)).toBeNull();
});

test('CSV gerado volta igual e não executa fórmulas no Excel', () => {
  const csv = toCsv(['Nome', 'Obs'], [['Ana "A"; Souza', '=1+1'], ['Bia', null]]);
  expect(csv).toBe('﻿Nome;Obs\r\n"Ana ""A""; Souza";\'=1+1\r\nBia;');
  expect(readCsv(csv)[1]).toEqual(['Ana "A"; Souza', "'=1+1"]);
});

test.each([
  ['1,5', '1,5'],
  ['1.5', '1,5'],
  ['1,', '1,'],
  ['40', '40'],
  ['abc', ''],
  ['8 horas', '8'],
  ['-2', '2'],
  ['1e3', '13'],
  ['1,5,5', '1,55'],
  ['1,255', '1,25'],
  ['1.234,5', '1234,5'],
])('campo de horas: "%s" vira "%s"', (typed, shown) => {
  expect(decimalText(typed)).toBe(shown);
});

test('formatos em português', () => {
  expect(formatHours(1234.5)).toBe('1.234,5');
  expect(formatDate('2026-05-10')).toBe('10/05/2026');
  expect(formatDate(null)).toBe('—');
  expect(todayInput(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  expect(matches('JOAO', 'João Silva')).toBe(true);
  expect(matches('maria', 'João Silva', null)).toBe(false);
  expect(ruleText({ min_hours: null, max_hours: 40 })).toBe('Sem mínimo · máx. 40 MDUs');
  expect(cycleText(2025, 2026)).toBe('Ciclo 2025 encerrado em 31/12/2025.');
});

test('colunas da planilha de treinamentos do RH', () => {
  const header = [
    [
      'Nome Completo',
      'Email Marlabs',
      'Classificação',
      'Nome do curso/ certificação',
      'Quantidade de horas',
      'Data de conclusão',
      'Qual nome da instituição de ensino ou plataforma que você realizou o curso?',
    ],
  ];
  expect(mapColumns(header, TRAINING_FIELDS, 2)?.map).toEqual({
    employee: 0,
    email: 1,
    category: 2,
    course: 3,
    hours: 4,
    date: 5,
    institution: 6,
  });
});

test('horas decimais chegam como vieram: número, "1,5" e "1.5"', async () => {
  const records = await example('planilha-exemplo-importacao.xlsx', TRAINING_FIELDS);
  expect(records.map((r) => r.hours)).toEqual(expect.arrayContaining([1.5, '12,5']));
  const csv = readCsv('Quantidade de horas;Nome do curso\r\n1,5;A\r\n"2,25";B\r\n3.5;C\r\n');
  expect(toRecords(csv, mapColumns(csv, TRAINING_FIELDS, 2)!).map((r) => r.hours)).toEqual(['1,5', '2,25', '3.5']);
});
