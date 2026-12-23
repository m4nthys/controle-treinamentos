import { useState } from 'react';
import { useOverview } from '../api/hooks';
import type { EmployeeProgress, Overview } from '../api/types';
import { cycleText, formatHours, matches, plural } from '../lib/format';
import {
  Async,
  CategoryTag,
  Filters,
  Meter,
  Page,
  Person,
  Pill,
  Row,
  ScoreCell,
  ScoreLegend,
  SearchInput,
  Select,
  Soft,
  Table,
  usePages,
  type Column,
} from '../ui';
import { useYear, YearSelect } from './shared/year';
import { EmployeeLink, useOpenEmployee } from './shared/employeeLink';

type Situation = '' | 'met' | 'notmet' | 'below';
const SITUATIONS: Record<Situation, [label: string, test: (e: EmployeeProgress) => boolean]> = {
  '': ['Todas as situações', () => true],
  met: ['Meta cumprida', (e) => e.totals.met_goal],
  notmet: ['Meta não cumprida', (e) => !e.totals.met_goal],
  below: ['Com mínimo pendente', (e) => e.totals.mins_missing.length > 0],
};

export function CompanyProgress() {
  const [year] = useYear();
  const overview = useOverview(year);
  const [search, setSearch] = useState('');
  const [situation, setSituation] = useState<Situation>('');
  return (
    <Page
      title="Progresso individual"
      subtitle="Situação de cada funcionário ativo na meta anual e no mínimo/máximo de cada categoria."
      actions={<YearSelect years={overview.data?.years} />}
    >
      <Filters>
        <SearchInput placeholder="Buscar funcionário…" onSearch={setSearch} delay={0} />
        <Select
          aria-label="Situação"
          value={situation}
          onChange={(v) => setSituation(v as Situation)}
          options={Object.entries(SITUATIONS).map(([value, [label]]) => ({ value, label }))}
        />
        <ScoreLegend />
      </Filters>
      <Async query={overview}>
        {(data) => (
          <Matrix
            data={data}
            filters={[year, search, situation]}
            rows={data.employees.filter((e) => matches(search, e.name, e.email) && SITUATIONS[situation][1](e))}
          />
        )}
      </Async>
    </Page>
  );
}

function Matrix({ data, rows, filters }: { data: Overview; rows: EmployeeProgress[]; filters: unknown[] }) {
  const openEmployee = useOpenEmployee();
  const { items, range, pagination } = usePages(rows, filters);
  const columns: Column<EmployeeProgress>[] = [
    {
      header: 'Funcionário',
      cell: (e) => <Person name={e.name} title={<EmployeeLink id={e.id}>{e.name}</EmployeeLink>} detail={e.team} />,
    },
    ...data.categories.map(
      (c, i): Column<EmployeeProgress> => ({
        header: (
          <>
            <CategoryTag category={c.key}>{c.short}</CategoryTag>
            <small>
              {c.min_hours != null ? `mín. ${formatHours(c.min_hours)}` : '—'} /{' '}
              {c.max_hours != null ? `máx. ${formatHours(c.max_hours)}` : '—'}
            </small>
          </>
        ),
        align: 'center',
        cell: (e) => <ScoreCell category={e.categories[i]} />,
      }),
    ),
    {
      header: `Meta anual (${formatHours(data.goal)} MDUs)`,
      cell: ({ totals: t }) => (
        <Row nowrap>
          <GoalProgress totals={t} />
          {t.met_goal ? <Pill tone="good">✓ Cumprida</Pill> : <Pill>{t.goal_pct}%</Pill>}
        </Row>
      ),
    },
    {
      header: 'Em análise',
      align: 'right',
      cell: ({ totals: t }) => (t.pending ? formatHours(t.pending) : <Soft>—</Soft>),
    },
  ];
  const met = rows.filter((e) => e.totals.met_goal).length;
  return (
    <Table
      columns={columns}
      rows={items}
      rowKey={(e) => e.id}
      onRowClick={(e) => openEmployee(e.id)}
      empty="Nenhum funcionário encontrado."
      footer={
        <>
          <span>
            {range}
            {plural(rows.length, 'funcionário', 'funcionários')} · {met} com a meta anual cumprida · {cycleText(data.year)}
          </span>
          <span>Clique em um funcionário para ver o detalhe</span>
        </>
      }
      pagination={pagination}
    />
  );
}

export const GoalProgress = ({ totals: t }: { totals: EmployeeProgress['totals'] }) => (
  <div>
    <b>{formatHours(t.counted)}</b>
    <Soft> / {formatHours(t.goal)}</Soft>
    <Meter size="mini" value={t.goal_pct} done={t.met_goal} />
  </div>
);
