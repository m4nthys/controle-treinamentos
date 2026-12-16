import type { Progress, Totals } from '../../api/types';
import { cycleText, formatHours } from '../../lib/format';
import { CategoryCard, CategoryGrid, Meter, Pill, ProgressLegend, Row, Section, Tile, Tiles } from '../../ui';

/** Meta anual e progresso por categoria de uma pessoa. */
export function ProgressView({ progress: { year, totals: t, categories } }: { progress: Progress }) {
  return (
    <>
      <Tiles>
        <Tile
          wide
          label={`Meta anual ${year}`}
          value={formatHours(t.counted)}
          unit={`/ ${formatHours(t.goal)} MDUs`}
          aside={`${t.goal_pct}%`}
          meter={<Meter size="big" value={t.goal_pct} done={t.met_goal} />}
        >
          <GoalStatus totals={t} />
          <div>{cycleText(year)}</div>
          {t.approved > t.counted && (
            <div>
              {formatHours(t.approved)} MDUs aprovados, mas {formatHours(t.approved - t.counted)} ficaram acima do
              máximo das categorias e não contam para a meta.
            </div>
          )}
        </Tile>
        <Tile label="Em análise pelo RH" value={formatHours(t.pending)} unit="MDUs">
          Contam após aprovação
        </Tile>
      </Tiles>
      <Section title="Progresso por categoria" aside={<ProgressLegend />}>
        <CategoryGrid>
          {categories.map((c) => (
            <CategoryCard key={c.id} category={c} />
          ))}
        </CategoryGrid>
      </Section>
    </>
  );
}

function GoalStatus({ totals: t }: { totals: Totals }) {
  const pending = t.mins_missing.join(', ');
  if (t.met_goal) {
    return (
      <Row>
        <Pill tone="good">✓ Meta anual cumprida</Pill>
      </Row>
    );
  }
  return (
    <Row>
      {t.counted >= t.goal ? (
        <Pill tone="warn">
          {formatHours(t.goal)} MDUs atingidos, mas falta o mínimo de: {pending}
        </Pill>
      ) : (
        <>
          <Pill>Faltam {formatHours(t.missing_to_goal)} MDUs</Pill>
          {pending && <Pill tone="warn">Mínimo pendente: {pending}</Pill>}
        </>
      )}
    </Row>
  );
}
