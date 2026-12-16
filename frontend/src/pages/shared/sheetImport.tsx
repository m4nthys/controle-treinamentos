// Primeira etapa das importações: escolher a planilha, reconhecer as colunas e pedir a conferência à API.
import { useRef, useState } from 'react';
import { mapColumns, readSheet, toRecords, type SheetField, type SheetRecord } from '../../lib/sheet';
import { Card, Chip, Chips, FileDrop, Label, Stack } from '../../ui';

interface Options<R> {
  fields: SheetField[];
  minColumns: number;
  headerHelp: string;
  /** Colunas que faltam para importar, além das marcadas como obrigatórias. */
  alsoMissing?: (map: Record<string, number>) => string[];
  check: (rows: SheetRecord[]) => Promise<R>;
}

interface Loaded<R> {
  file: File | null;
  status: 'empty' | 'reading' | 'ready' | 'problem';
  problem?: string;
  /** Campo → nome da coluna na planilha (null = não encontrada). */
  columns?: { field: SheetField; header: string | null }[];
  records?: SheetRecord[];
  result?: R;
}

export function useSheetImport<R>({ fields, minColumns, headerHelp, alsoMissing, check }: Options<R>) {
  const [state, setState] = useState<Loaded<R>>({ file: null, status: 'empty' });
  const latest = useRef(0);

  const choose = async (file: File | null) => {
    const turn = ++latest.current; // se a pessoa trocar de arquivo no meio, só o último vale
    const update = (next: Partial<Loaded<R>>) => turn === latest.current && setState((s) => ({ ...s, ...next }));
    setState({ file, status: file ? 'reading' : 'empty' });
    if (!file) return;
    try {
      const rows = await readSheet(file);
      const found = mapColumns(rows, fields, minColumns);
      if (!found) throw new Error(`Não encontrei a linha de cabeçalho. ${headerHelp}`);
      const header = rows[found.headerRow];
      const columns = fields.map((field) => {
        const column = found.map[field.key];
        return { field, header: column === undefined ? null : String(header[column]) };
      });
      update({ columns });
      const missing = [
        ...(alsoMissing?.(found.map) ?? []),
        ...columns.filter((c) => c.field.required && c.header === null).map((c) => c.field.label),
      ];
      if (missing.length) throw new Error(`Coluna obrigatória não encontrada: ${missing.join(', ')}.`);
      const records = toRecords(rows, found);
      if (!records.length) throw new Error('A planilha não tem linhas de dados.');
      update({ records, result: await check(records), status: 'ready' });
    } catch (e) {
      update({ status: 'problem', problem: e instanceof Error ? e.message : 'Não foi possível ler a planilha.' });
    }
  };
  return { ...state, choose };
}

export function SheetFileCard({
  source: { file, columns, choose },
  missingText,
}: {
  source: Pick<Loaded<unknown>, 'file' | 'columns'> & { choose: (file: File | null) => void };
  missingText: (field: SheetField) => string;
}) {
  return (
    <Card title="1. Escolha o arquivo">
      <Stack>
        <FileDrop
          file={file}
          onFile={choose}
          accept=".xlsx,.csv"
          action="Clique para escolher"
          hint=".xlsx ou .csv"
          removeLabel="Trocar arquivo"
        />
        {columns && (
          <Stack size="sm">
            <Label>Colunas reconhecidas</Label>
            <Chips>
              {columns.map(({ field, header }) =>
                header === null ? (
                  <Chip key={field.key} tone={field.required ? 'bad' : 'warn'}>
                    {field.label}: {missingText(field)}
                  </Chip>
                ) : (
                  <Chip key={field.key}>
                    ✓ {field.label}: <b>{header}</b>
                  </Chip>
                ),
              )}
            </Chips>
          </Stack>
        )}
      </Stack>
    </Card>
  );
}
