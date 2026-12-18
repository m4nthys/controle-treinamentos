import { useState } from 'react';
import { api } from '../api/client';
import { useAction } from '../api/hooks';
import type { TrainingImportResult, TrainingImportRow } from '../api/types';
import { downloadCsv, toCsv } from '../lib/csv';
import { currentYear, formatDate, formatHours, plural } from '../lib/format';
import { TRAINING_FIELDS, type SheetRecord } from '../lib/sheet';
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  CategoryTag,
  ErrorText,
  Grow,
  Loading,
  Muted,
  Page,
  Pill,
  Row,
  Split,
  Stack,
  StatFilter,
  Steps,
  Table,
  useFeedback,
  type Tone,
} from '../ui';
import { SheetFileCard, useSheetImport } from './shared/sheetImport';

const MAX_SHOWN = 500;
const STATUS: Record<TrainingImportRow['status'], [tone: Tone, label: string]> = {
  ok: ['good', 'OK'],
  adjusted: ['info', 'Categoria ajustada'],
  duplicate: ['neutral', 'Já cadastrado'],
  error: ['bad', 'Erro'],
};

const send = (rows: SheetRecord[], commit: boolean) =>
  api<TrainingImportResult>('/trainings/import', { method: 'POST', json: { rows, commit } });

function downloadTemplate() {
  const year = currentYear();
  const header = [
    'Nome Completo',
    'Email Marlabs',
    'Classificação',
    'Nome do curso/ certificação',
    'Quantidade de horas',
    'Data de conclusão',
    'Qual nome da instituição de ensino ou plataforma que você realizou o curso?',
  ];
  const example = (email: string, name: string, category: string, course: string, place: string, hours: string, day: string) => [
    name,
    `${email}@marlabs.com`,
    category,
    course,
    hours,
    `${day}/${year}`,
    place,
  ];
  downloadCsv(
    'modelo-importacao-treinamentos.csv',
    toCsv(header, [
      example('ana.souza', 'Ana Souza', 'Treinamentos Técnicos', 'Trilha IA Microsoft', 'Microsoft Learn', '9', '28/03'),
      example('bruno.lima', 'Bruno Lima', 'Aulas de Inglês', 'Inglês para Negócios', 'Open English', '15', '10/05'),
      example('camila.rocha', 'Camila Rocha', 'Eventos Corporativos', 'LGPD na prática', 'Marlabs', '1,5', '02/06'),
    ]),
  );
}

export function ImportTrainings() {
  const [imported, setImported] = useState<number | null>(null);
  const source = useSheetImport({
    fields: TRAINING_FIELDS,
    minColumns: 3,
    headerHelp:
      'A planilha precisa ter colunas como "E-mail", "Classificação", "Nome do curso" e "Quantidade de horas".',
    alsoMissing: (map) => (map.email === undefined && map.employee === undefined ? ['E-mail'] : []),
    check: (rows) => send(rows, false),
  });
  const choose = (file: File | null) => {
    setImported(null);
    source.choose(file);
  };
  const finish = (created: number) => {
    source.choose(null);
    setImported(created);
  };
  return (
    <Page
      back={{ to: '/todos', label: 'Todos os treinamentos' }}
      title="Importar treinamentos"
      subtitle="Carga em massa de treinamentos já realizados (ex.: o histórico exportado do Pipefy). Os itens importados entram como aprovados."
      actions={
        <Button icon="baixar" onClick={downloadTemplate}>
          Baixar modelo
        </Button>
      }
    >
      <Split>
        <SheetFileCard source={{ ...source, choose }} missingText={() => 'não encontrada'} />
        <Card title="Como funciona">
          <Steps
            items={[
              <>
                Formatos: <b>.xlsx</b> (primeira aba) ou <b>.csv</b>. A primeira linha deve ter os nomes das colunas.
              </>,
              'Colunas reconhecidas: E-mail ou Nome do funcionário, Classificação, Nome do curso, Instituição, Quantidade de horas e Data de conclusão.',
              'Classificações antigas são ajustadas sozinhas: Comportamentais → Técnicos e Comportamentais; Processos da Marlabs → Eventos e Processos.',
              'Linhas já cadastradas (mesmo funcionário, nome e data) são ignoradas, então reimportar a mesma planilha não duplica nada.',
              'Você confere tudo antes de confirmar.',
            ]}
          />
        </Card>
      </Split>
      {source.status === 'reading' && <Loading>Lendo planilha…</Loading>}
      {source.status === 'problem' && <Alert tone="bad">{source.problem}</Alert>}
      {source.status === 'ready' && <Preview rows={source.result!.rows} records={source.records!} onDone={finish} />}
      {imported !== null && (
        <Card>
          <Stack>
            <Alert tone="good">
              <b>{plural(imported, 'treinamento importado', 'treinamentos importados')} com sucesso.</b> O progresso dos
              funcionários e o painel já estão atualizados.
            </Alert>
            <Row>
              <ButtonLink to="/painel" variant="primary">
                Ver painel geral
              </ButtonLink>
              <ButtonLink to="/todos">Ver todos os treinamentos</ButtonLink>
            </Row>
          </Stack>
        </Card>
      )}
    </Page>
  );
}

function Preview({
  rows,
  records,
  onDone,
}: {
  rows: TrainingImportRow[];
  records: SheetRecord[];
  onDone: (created: number) => void;
}) {
  const [filter, setFilter] = useState<'all' | TrainingImportRow['status']>('all');
  const { busy, error, run } = useAction();
  const { confirm } = useFeedback();

  const count = (status: TrainingImportRow['status']) => rows.filter((r) => r.status === status).length;
  const valid = rows.filter((r) => r.status === 'ok' || r.status === 'adjusted');
  const otherYears = valid.filter((r) => r.date && !r.date.startsWith(String(currentYear()))).length;
  const shown = rows.filter((r) => filter === 'all' || r.status === filter);
  const total = plural(valid.length, 'treinamento', 'treinamentos');

  const importAll = async () => {
    const message = 'Eles entram como aprovados e passam a contar no progresso dos funcionários.';
    if (!(await confirm({ title: `Importar ${total}?`, message, action: 'Importar' }))) return;
    await run(async () => onDone((await send(records, true)).created));
  };
  return (
    <Card title="2. Confira antes de importar">
      <Stack size="lg">
        <StatFilter
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Linhas lidas', count: rows.length },
            { value: 'ok', label: 'Prontas', count: count('ok') },
            { value: 'adjusted', label: 'Categoria ajustada', count: count('adjusted') },
            { value: 'duplicate', label: 'Já cadastradas (ignoradas)', count: count('duplicate') },
            { value: 'error', label: 'Com erro (ignoradas)', count: count('error'), danger: count('error') > 0 },
          ]}
        />
        {otherYears > 0 && (
          <Alert tone="warn">
            {plural(otherYears, 'linha', 'linhas')} com data de conclusão fora de {currentYear()}:{' '}
            {otherYears === 1 ? 'conta' : 'contam'} para o ciclo do respectivo ano.
          </Alert>
        )}
        <Table
          rows={shown.slice(0, MAX_SHOWN)}
          rowKey={(r) => r.line}
          empty="Nenhuma linha nesta situação."
          footer={shown.length > MAX_SHOWN && `Mostrando ${MAX_SHOWN} de ${shown.length} linhas`}
          columns={[
            { header: 'Linha', align: 'right', cell: (r) => r.line },
            {
              header: 'Situação',
              cell: (r) => (
                <Stack size="sm">
                  <div>
                    <Pill tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</Pill>
                  </div>
                  {r.status === 'error' ? <ErrorText>{r.message}</ErrorText> : <Muted small>{r.message}</Muted>}
                </Stack>
              ),
            },
            { header: 'Funcionário', cell: (r) => r.user_name ?? '—' },
            {
              header: 'Classificação',
              cell: (r) => (r.category_key ? <CategoryTag category={r.category_key}>{r.category_name}</CategoryTag> : '—'),
            },
            {
              header: 'Treinamento',
              cell: (r) => (
                <>
                  {r.course || '—'}
                  <Muted small>{r.institution}</Muted>
                </>
              ),
            },
            { header: 'Horas', align: 'right', cell: (r) => (r.hours == null ? '—' : formatHours(r.hours)) },
            { header: 'Conclusão', nowrap: true, cell: (r) => formatDate(r.date) },
          ]}
        />
        {error && <Alert tone="bad">{error}</Alert>}
        <Row>
          <Button variant="primary" disabled={busy || !valid.length} onClick={importAll}>
            {busy ? 'Importando…' : `Importar ${total}`}
          </Button>
          <Grow>
            <Muted small>
              Linhas com erro ou já cadastradas não são importadas. Corrija a planilha e importe de novo, se precisar.
            </Muted>
          </Grow>
        </Row>
      </Stack>
    </Card>
  );
}
