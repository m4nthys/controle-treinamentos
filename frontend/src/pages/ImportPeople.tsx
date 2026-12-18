import { useState } from 'react';
import { api } from '../api/client';
import { useAction, useUsers } from '../api/hooks';
import type { PeopleImportResult, PersonImportRow } from '../api/types';
import { downloadCsv, toCsv } from '../lib/csv';
import { plural } from '../lib/format';
import { PEOPLE_FIELDS, type SheetRecord } from '../lib/sheet';
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  DangerCheckbox,
  ErrorText,
  Label,
  Loading,
  Muted,
  Page,
  Person,
  Pill,
  Row,
  Small,
  Soft,
  Split,
  Stack,
  StatFilter,
  Steps,
  Table,
  type Tone,
} from '../ui';
import { DownloadPasswords, PasswordList } from './shared/passwords';
import { SheetFileCard, useSheetImport } from './shared/sheetImport';

type Status = PersonImportRow['status'];
const MAX_SHOWN = 500;
const STATUS: Record<Status, [tone: Tone, label: string]> = {
  error: ['bad', 'Erro'],
  new: ['good', 'Novo'],
  reactivated: ['good', 'Reativado'],
  updated: ['info', 'Atualizado'],
  unchanged: ['neutral', 'Sem alteração'],
  deactivate: ['bad', 'Desativar'],
};
const ORDER = Object.keys(STATUS); // o que muda vem antes

const send = (json: { rows: SheetRecord[]; commit: boolean; expect_deactivate?: number }) =>
  api<PeopleImportResult>('/users/import', { method: 'POST', json });

export function ImportPeople() {
  const users = useUsers().data;
  const [saved, setSaved] = useState<PeopleImportResult | null>(null);
  const source = useSheetImport({
    fields: PEOPLE_FIELDS,
    minColumns: 2,
    headerHelp: 'A primeira linha precisa ter as colunas Funcionário, E-mail, Cargo e Departamento.',
    check: (rows) => send({ rows, commit: false }),
  });
  const choose = (file: File | null) => {
    setSaved(null);
    source.choose(file);
  };
  const finish = (result: PeopleImportResult) => {
    source.choose(null);
    setSaved(result);
  };
  const downloadCurrent = () =>
    downloadCsv(
      'funcionarios.csv',
      toCsv(
        ['FUNCIONARIO', 'CODSITUACAO', 'CARGOOATUAL', 'EMAIL', 'LIDER', 'GESTOR', 'DEPARTAMENTO'],
        (users ?? []).filter((u) => u.active).map((u) => [u.name, '', u.job_title, u.email, u.manager, u.manager, u.team]),
      ),
    );
  return (
    <Page
      back={{ to: '/cadastro', label: 'Funcionários e acesso' }}
      title="Importar planilha de funcionários"
      subtitle="Atualiza o cadastro inteiro de uma vez a partir da lista completa de funcionários."
      actions={
        <Button icon="baixar" disabled={!users} onClick={downloadCurrent}>
          Baixar planilha atual
        </Button>
      }
    >
      <Split>
        <SheetFileCard
          source={{ ...source, choose }}
          missingText={(field) => (field.required ? 'não encontrada' : 'não encontrada, não será alterada')}
        />
        <Card title="Como funciona">
          <Steps
            items={[
              <>
                Colunas: <b>Funcionário, E-mail, Cargo e Departamento</b>, em .xlsx (primeira aba) ou .csv. Outras
                colunas (situação, líder, gestor) são ignoradas.
              </>,
              'Quem já está cadastrado é encontrado pelo e-mail e atualizado com os dados da planilha.',
              'Quem é novo recebe uma senha provisória.',
              <>
                Quem <b>não está na planilha é desativado</b> (desligamento). Por isso, envie sempre a lista completa.
              </>,
              'Nada é gravado antes de você conferir e confirmar.',
            ]}
          />
        </Card>
      </Split>
      {source.status === 'reading' && <Loading>Lendo planilha…</Loading>}
      {source.status === 'problem' && <Alert tone="bad">{source.problem}</Alert>}
      {source.status === 'ready' && <Preview result={source.result!} records={source.records!} onDone={finish} />}
      {saved && <Saved result={saved} />}
    </Page>
  );
}

function Preview({
  result,
  records,
  onDone,
}: {
  result: PeopleImportResult;
  records: SheetRecord[];
  onDone: (result: PeopleImportResult) => void;
}) {
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [confirmed, setConfirmed] = useState(false);
  const { busy, error, run } = useAction();

  const gone = result.deactivate;
  const rows: PersonImportRow[] = [
    ...result.rows,
    ...gone.map((u) => ({ ...u, status: 'deactivate' as const, changes: [] })),
  ];
  const count = (status: Status) => rows.filter((r) => r.status === status).length;
  const changes = count('new') + count('updated') + count('reactivated') + gone.length;
  const shown = rows
    .filter((r) => (filter === 'all' ? r.status !== 'deactivate' : r.status === filter))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const managers = gone.filter((u) => u.role === 'manager').map((u) => u.name);

  const save = () =>
    run(async () => onDone(await send({ rows: records, commit: true, expect_deactivate: gone.length })));
  return (
    <Card title="2. Confira antes de gravar">
      <Stack size="lg">
        <StatFilter
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Linhas lidas', count: result.rows.length },
            { value: 'new', label: 'Novos', count: count('new') },
            { value: 'updated', label: 'Atualizados', count: count('updated') },
            { value: 'reactivated', label: 'Reativados', count: count('reactivated') },
            { value: 'unchanged', label: 'Sem alteração', count: count('unchanged') },
            { value: 'deactivate', label: 'Serão desativados', count: gone.length, danger: gone.length > 0 },
            { value: 'error', label: 'Com erro (ignoradas)', count: count('error') },
          ]}
        />
        {result.self_missing && (
          <Alert tone="warn">
            <b>Você não está na planilha.</b> O seu usuário continua ativo, mas confira se o arquivo tem mesmo todos os
            funcionários.
          </Alert>
        )}
        {count('error') > 0 && (
          <Alert tone="warn">
            Linhas com erro não são gravadas. Corrija a planilha e envie de novo para incluir essas pessoas.
          </Alert>
        )}
        <Table
          rows={shown.slice(0, MAX_SHOWN)}
          rowKey={(r, i) => r.line ?? `fora-${i}`}
          empty="Ninguém nesta situação."
          footer={shown.length > MAX_SHOWN && `Mostrando ${MAX_SHOWN} de ${shown.length}`}
          columns={[
            { header: 'Linha', align: 'right', cell: (r) => r.line ?? '—' },
            { header: 'Situação', cell: (r) => <Pill tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</Pill> },
            { header: 'Funcionário', cell: (r) => <Person name={r.name || '—'} detail={r.email || '—'} /> },
            { header: 'O que muda', cell: (r) => <Change row={r} /> },
          ]}
        />
        {gone.length > 0 && (
          <DangerCheckbox checked={confirmed} onChange={setConfirmed}>
            <b>
              Confirmo a desativação de {plural(gone.length, 'funcionário que não está', 'funcionários que não estão')} na
              planilha.
            </b>
            <Small>
              {gone
                .slice(0, 8)
                .map((u) => u.name)
                .join(', ')}
              {gone.length > 8 && ` e mais ${gone.length - 8}`}. O acesso é cortado na hora e os MDUs deixam de contar nos
              resultados da empresa; o histórico fica guardado.
              {managers.length > 0 && <b> Gestores do RH nesta lista: {managers.join(', ')}.</b>}
            </Small>
          </DangerCheckbox>
        )}
        {error && <Alert tone="bad">{error}</Alert>}
        <Row>
          <Button variant="primary" disabled={busy || !changes || (gone.length > 0 && !confirmed)} onClick={save}>
            {busy ? 'Gravando…' : changes ? `Gravar ${plural(changes, 'alteração', 'alterações')}` : 'Nada para alterar'}
          </Button>
        </Row>
      </Stack>
    </Card>
  );
}

function Change({ row: r }: { row: PersonImportRow }) {
  const info = [r.job_title, r.team, r.manager && `Gestor: ${r.manager}`].filter(Boolean).join(' · ');
  if (r.status === 'error') return <ErrorText>{r.message}</ErrorText>;
  if (r.status === 'new') return <Small>{info || 'Sem cargo, gestor e time'}</Small>;
  if (r.status === 'unchanged') return <Soft>—</Soft>;
  if (r.status === 'deactivate') {
    return (
      <>
        Não está na planilha: perde o acesso{r.role === 'manager' && ' e o perfil de gestor do RH'}
        <Muted small>{info}</Muted>
      </>
    );
  }
  return (
    <>
      {r.status === 'reactivated' && <Small>Volta a ter acesso</Small>}
      {r.changes.map((c) => (
        <Small key={c.field}>
          {c.label}: <Soft>{c.from || '(vazio)'}</Soft> → <b>{c.to || '(vazio)'}</b>
        </Small>
      ))}
    </>
  );
}

function Saved({ result }: { result: PeopleImportResult }) {
  const count = (status: Status) => result.rows.filter((r) => r.status === status).length;
  const passwords = result.passwords ?? [];
  return (
    <Card>
      <Stack size="lg">
        <Alert tone="good">
          <b>Cadastro atualizado.</b> {count('new')} novo(s), {count('updated')} atualizado(s), {count('reactivated')}{' '}
          reativado(s) e {result.deactivate.length} desativado(s).
        </Alert>
        {passwords.length > 0 && (
          <>
            <Label>Senhas provisórias dos novos funcionários</Label>
            <PasswordList passwords={passwords} />
          </>
        )}
        <Row>
          {passwords.length > 0 && <DownloadPasswords passwords={passwords} />}
          <ButtonLink to="/cadastro">Ver funcionários</ButtonLink>
        </Row>
      </Stack>
    </Card>
  );
}
