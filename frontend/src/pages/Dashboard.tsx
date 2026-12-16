import { useNavigate } from 'react-router';
import { useOverview } from '../api/hooks';
import type { EmployeeProgress, Overview } from '../api/types';
import { currentYear, cycleText, formatHours, plural } from '../lib/format';
import {
  Async,
  BarList,
  Card,
  categoryColor,
  CategoryTag,
  Meter,
  MonthChart,
  Muted,
  Page,
  Person,
  Pill,
  Row,
  scaleColor,
  Soft,
  Split,
  Stack,
  Table,
  TextLink,
  Tile,
  Tiles,
} from '../ui';
import { GoalProgress } from './CompanyProgress';
import { useYear, YearSelect } from './shared/year';

export function Dashboard() {
  const [year] = useYear();
  const overview = useOverview(year);
  return (
    <Page
      title="Painel geral"
      subtitle={`Progresso da empresa no ${cycleText(year).replace('Ciclo', 'ciclo')}`}
      actions={<YearSelect years={overview.data?.years} />}
    >
      <Async query={overview}>
        {(data) => (
          <>
            <Summary data={data} />
            <Split>
              <ProgressRanges data={data} />
              <CategoryAverages data={data} />
            </Split>
            <Monthly data={data} />
            <FarFromGoal data={data} />
          </>
        )}
      </Async>
    </Page>
  );
}

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
const average = (values: number[]) => (values.length ? sum(values) / values.length : 0);

function Summary({ data: { employees, goal, pending_count } }: { data: Overview }) {
  const counted = employees.map((e) => e.totals.counted);
  const met = employees.filter((e) => e.totals.met_goal).length;
  const metPct = employees.length ? Math.round((met / employees.length) * 100) : 0;
  const averagePct = Math.min(100, Math.round((average(counted) / goal) * 100));
  return (
    <Tiles>
      <Tile
        label="Meta anual cumprida"
        value={met}
        unit={`de ${plural(employees.length, 'funcionário', 'funcionários')}`}
        meter={<Meter value={metPct} done />}
      >
        {metPct}% da empresa
      </Tile>
      <Tile
        label="Média por funcionário"
        value={formatHours(average(counted))}
        unit={`/ ${formatHours(goal)} MDUs`}
        meter={<Meter value={averagePct} />}
      >
        {averagePct}% da meta individual
      </Tile>
      <Tile label="MDUs válidos na empresa" value={formatHours(sum(counted))}>
        de {formatHours(goal * employees.length)} para todos cumprirem a meta
      </Tile>
      <Tile label="Aguardando aprovação" value={pending_count} unit={pending_count === 1 ? 'envio' : 'envios'}>
        {pending_count ? <TextLink to="/aprovacoes">Ir para aprovações →</TextLink> : 'Nenhum pendente'}
      </Tile>
    </Tiles>
  );
}

const RANGES: [label: string, from: number, to: number][] = [
  ['0 a 24%', 0, 25],
  ['25 a 49%', 25, 50],
  ['50 a 74%', 50, 75],
  ['75 a 99%', 75, 100],
  ['100% ou mais', 100, Infinity],
];

function ProgressRanges({ data: { employees, goal } }: { data: Overview }) {
  const ranges = RANGES.map(([label, from, to]) => ({
    label,
    names: employees
      .filter(({ totals }) => {
        const pct = (totals.counted / goal) * 100;
        return pct >= from && pct < to;
      })
      .map((e) => e.name),
  }));
  const max = Math.max(1, ...ranges.map((r) => r.names.length));
  return (
    <Card title="Funcionários por faixa de progresso" aside={<Muted small>% da meta de {formatHours(goal)} MDUs</Muted>}>
      <Stack>
        <BarList
          items={ranges.map(({ label, names }, i) => ({
            key: label,
            label: <span>{label}</span>,
            value: names.length,
            text: String(names.length),
            max,
            color: scaleColor(i),
            tooltip: [
              `${label}: ${plural(names.length, 'funcionário', 'funcionários')}`,
              names.slice(0, 12).join(', ') + (names.length > 12 ? '…' : ''),
            ]
              .filter(Boolean)
              .join('\n'),
          }))}
        />
        <Muted small>Passe o mouse sobre as barras para ver os nomes.</Muted>
      </Stack>
    </Card>
  );
}

function CategoryAverages({ data: { employees, categories } }: { data: Overview }) {
  const items = categories.map((c, i) => {
    const progress = employees.map((e) => e.categories[i]);
    const avg = average(progress.map((p) => p.approved));
    const below = progress.filter((p) => p.status === 'below').length;
    const limits = [
      `Média: ${formatHours(avg)} MDUs`,
      c.min_hours && `mínimo ${formatHours(c.min_hours)}`,
      c.max_hours && `máximo ${formatHours(c.max_hours)}`,
    ];
    return {
      category: c,
      below,
      bar: {
        key: c.key,
        label: <CategoryTag category={c.key}>{c.short}</CategoryTag>,
        value: avg,
        text: formatHours(avg),
        max: c.max_hours ?? Math.max(avg, c.min_hours ?? 0, 1) * 1.25,
        color: categoryColor(c.key),
        mark: c.min_hours || null,
        tooltip: [
          c.name,
          limits.filter(Boolean).join(' · '),
          `Abaixo do mínimo: ${below} · No máximo: ${progress.filter((p) => p.status === 'max').length}`,
        ].join('\n'),
      },
    };
  });
  return (
    <Card title="Média por categoria" aside={<Muted small>MDUs aprovados por funcionário · traço = mínimo</Muted>}>
      <Stack>
        <BarList items={items.map((i) => i.bar)} />
        <Muted small>
          {items
            .filter((i) => i.category.min_hours)
            .map((i) => `${i.below} abaixo do mínimo em ${i.category.short}`)
            .join(' · ')}
        </Muted>
      </Stack>
    </Card>
  );
}

function Monthly({ data: { year, monthly } }: { data: Overview }) {
  return (
    <Card title="MDUs aprovados por mês" aside={<Muted small>pela data de conclusão · {year}</Muted>}>
      <MonthChart
        values={monthly}
        format={formatHours}
        describe={(month, value) => `${month}/${year}: ${value} MDUs aprovados`}
        highlight={year === currentYear() ? new Date().getMonth() : 11}
      />
    </Card>
  );
}

function FarFromGoal({ data: { employees } }: { data: Overview }) {
  const navigate = useNavigate();
  const rows = employees
    .filter((e) => !e.totals.met_goal)
    .sort((a, b) => a.totals.counted - b.totals.counted)
    .slice(0, 8);
  return (
    <Card title="Mais distantes da meta" aside={<TextLink to="/funcionarios">Ver todos →</TextLink>}>
      <Table<EmployeeProgress>
        rows={rows}
        rowKey={(e) => e.id}
        onRowClick={(e) => navigate(`/funcionario/${e.id}`)}
        empty="Todos cumpriram a meta 🎉"
        columns={[
          {
            header: 'Funcionário',
            cell: (e) => (
              <Person name={e.name} title={<TextLink to={`/funcionario/${e.id}`}>{e.name}</TextLink>} detail={e.team} />
            ),
          },
          { header: 'Meta anual', cell: (e) => <GoalProgress totals={e.totals} /> },
          {
            header: 'Mínimos pendentes',
            cell: (e) =>
              e.totals.mins_missing.length ? (
                <Row>
                  {e.totals.mins_missing.map((name) => (
                    <Pill key={name} tone="warn">
                      {name}
                    </Pill>
                  ))}
                </Row>
              ) : (
                <Soft>—</Soft>
              ),
          },
          {
            header: 'Em análise',
            align: 'right',
            cell: (e) => (e.totals.pending ? formatHours(e.totals.pending) : <Soft>—</Soft>),
          },
        ]}
      />
    </Card>
  );
}
