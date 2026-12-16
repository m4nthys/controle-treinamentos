// Como cada categoria de treinamento aparece. A cor vem de design/tokens.css (--color-category-<key>).
import type { ReactNode } from 'react';
import type { CategoryKey, CategoryProgress } from '../api/types';
import { formatHours, ruleText } from '../lib/format';
import { percent } from './charts';
import { Pill } from './feedback';

export const categoryColor = (key: CategoryKey) => `var(--color-category-${key})`;

export function CategoryTag({ category, children }: { category: CategoryKey; children: ReactNode }) {
  return (
    <span className="tag">
      <span className="dot" style={{ background: categoryColor(category) }} />
      {children}
    </span>
  );
}

export const CategoryGem = ({ category }: { category: CategoryKey }) => (
  <svg className="gem" viewBox="0 0 32 32" aria-hidden="true">
    <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" style={{ fill: categoryColor(category) }} />
    <polygon points="16,2 28,9 16,14 4,9" fill="white" opacity=".35" />
    <polygon points="16,14 28,9 28,23 16,30" fill="black" opacity=".12" />
    <polygon points="10,11 16,8 22,11 16,14" fill="white" opacity=".45" />
  </svg>
);

export function CategoryStatusPill({ category: c }: { category: CategoryProgress }) {
  if (c.status === 'below') return <Pill tone="warn">Faltam {formatHours(c.missing)} MDUs para o mínimo</Pill>;
  if (c.status === 'max') {
    return (
      <Pill tone="info">
        Máximo atingido{c.excess > 0 && ` · ${formatHours(c.excess)} a mais não contam`}
      </Pill>
    );
  }
  if (c.status === 'ok') return <Pill tone="good">{c.min_hours ? 'Mínimo atingido' : 'Dentro do limite'}</Pill>;
  return <Pill>Sem regra de pontuação</Pill>;
}

/** Cartão com a barra de progresso da categoria, a marca do mínimo e o que falta. */
export function CategoryCard({ category: c }: { category: CategoryProgress }) {
  const scale = c.max_hours ?? Math.max(c.min_hours ?? 0, c.approved + c.pending, 10) * 1.25;
  const color = categoryColor(c.key);
  const approved = Math.min(c.approved, scale);
  const pending = Math.min(c.pending, scale - approved);
  return (
    <div className="card cat">
      <div className="cat-head">
        <CategoryGem category={c.key} />
        <div>
          <div className="cat-name">{c.name}</div>
          <div className="text-small text-muted">{ruleText(c)}</div>
        </div>
        <div className="cat-hours">
          {formatHours(c.approved)}
          <small>{c.max_hours != null ? ` / ${formatHours(c.max_hours)}` : ' MDUs'}</small>
        </div>
      </div>
      <div>
        <div
          className="bar"
          role="img"
          aria-label={`${formatHours(c.approved)} MDUs aprovados, ${formatHours(c.pending)} em análise`}
        >
          <div className="bar-fill" style={{ width: percent(approved, scale), background: color }} />
          {pending > 0 && (
            <div
              className="bar-pending"
              style={{ left: percent(approved, scale), width: percent(pending, scale), background: color }}
            />
          )}
          {!!c.min_hours && <div className="bar-mark" style={{ left: percent(c.min_hours, scale) }} />}
        </div>
        <div className="bar-scale">
          <span>0</span>
          {!!c.min_hours && (
            <span className="bar-scale-min" style={{ left: percent(c.min_hours, scale) }}>
              mín. {formatHours(c.min_hours)}
            </span>
          )}
          <span>{c.max_hours != null && `máx. ${formatHours(c.max_hours)}`}</span>
        </div>
      </div>
      <div className="row">
        <CategoryStatusPill category={c} />
        {c.pending > 0 && <Pill>+{formatHours(c.pending)} em análise</Pill>}
      </div>
    </div>
  );
}

export const ProgressLegend = () => (
  <div className="legend">
    <span>
      <i className="legend-min" /> mínimo
    </span>
    <span>
      <i className="legend-pending" /> em análise
    </span>
  </div>
);

/** Horas de uma categoria na matriz da empresa, com a cor da situação. */
export const ScoreCell = ({ category: c }: { category: CategoryProgress }) => (
  <span className={`cell ${c.status}`} title={`${c.name}: ${formatHours(c.approved)} MDUs aprovados`}>
    {formatHours(c.approved)}
  </span>
);
export const ScoreLegend = () => (
  <div className="legend">
    <span className="cell below">abaixo do mín.</span>
    <span className="cell ok">mín. atingido</span>
    <span className="cell max">máx. atingido</span>
  </div>
);
