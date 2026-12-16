import { useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { cx } from './layout';

export const percent = (part: number, whole: number) => `${Math.min(100, Math.max(0, whole ? (part / whole) * 100 : 0))}%`;

// ---------- Dica ao passar o mouse (ou focar pelo teclado) ----------
function useTooltip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const bind = (text: string) => ({
    tabIndex: 0,
    'aria-label': text.replaceAll('\n', '. '),
    onPointerMove: (e: PointerEvent) => setTip({ text, x: e.clientX, y: e.clientY }),
    onPointerLeave: () => setTip(null),
    onFocus: (e: FocusEvent) => {
      const box = e.currentTarget.getBoundingClientRect();
      setTip({ text, x: box.left + box.width / 2, y: box.top });
    },
    onBlur: () => setTip(null),
  });
  const toLeft = tip && tip.x > window.innerWidth - 300;
  const toTop = tip && tip.y > window.innerHeight - 140;
  const tooltip = tip && (
    <div
      className="tooltip"
      style={{
        left: tip.x + (toLeft ? -14 : 14),
        top: tip.y + (toTop ? -10 : 14),
        transform: `translate(${toLeft ? '-100%' : '0'}, ${toTop ? '-100%' : '0'})`,
      }}
    >
      {tip.text}
    </div>
  );
  return { bind, tooltip };
}

// ---------- Indicadores ----------
export function Tile({
  label,
  value,
  unit,
  aside,
  wide,
  meter,
  children,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  aside?: string;
  wide?: boolean;
  meter?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={cx('card tile', wide && 'wide')}>
      <div className="tile-label">{label}</div>
      <div className="tile-value">
        <span>{value}</span>
        {unit && <small>{unit}</small>}
        {aside && <span className="tile-aside">{aside}</span>}
      </div>
      {meter}
      {children && <div className="tile-notes">{children}</div>}
    </div>
  );
}

export function Meter({ value, done, size }: { value: number; done?: boolean; size?: 'big' | 'mini' }) {
  return (
    <div className={cx('meter', done && 'done', size)}>
      <span style={{ width: percent(value, 100) }} />
    </div>
  );
}

/** Filtros com contagem: cada opção mostra quantos itens tem. */
export function StatFilter<K extends string>({
  value,
  onChange,
  options,
}: {
  value: K;
  onChange: (value: K) => void;
  options: { value: K; label: string; count: number; suffix?: string; danger?: boolean }[];
}) {
  return (
    <div className="stats">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={cx('stat', o.danger && 'danger')}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          <b>
            {o.count}
            {o.suffix && <small> {o.suffix}</small>}
          </b>
        </button>
      ))}
    </div>
  );
}

// ---------- Gráficos ----------
export interface BarItem {
  key: string;
  label: ReactNode;
  value: number;
  text: string;
  /** Valor que ocupa a barra inteira. */
  max: number;
  color: string;
  /** Posição da marca do mínimo. */
  mark?: number | null;
  tooltip: string;
}
export function BarList({ items }: { items: BarItem[] }) {
  const { bind, tooltip } = useTooltip();
  return (
    <div className="hbars">
      {items.map((item) => (
        <div key={item.key} className="hbar" role="img" {...bind(item.tooltip)}>
          {item.label}
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: percent(item.value, item.max), background: item.color }} />
            {item.mark != null && <div className="hbar-mark" style={{ left: percent(item.mark, item.max) }} />}
          </div>
          <span className="hbar-value">{item.text}</span>
        </div>
      ))}
      {tooltip}
    </div>
  );
}

/** Cor da faixa de progresso (0 a 4), do claro ao escuro. */
export const scaleColor = (step: number) => `var(--color-scale-${step + 1})`;

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export function MonthChart({
  values,
  format,
  describe,
  highlight,
}: {
  values: number[];
  format: (value: number) => string;
  describe: (month: string, value: string) => string;
  /** Mês (0 a 11) com o valor escrito, além do maior. */
  highlight: number;
}) {
  const { bind, tooltip } = useTooltip();
  const max = Math.max(...values, 1);
  return (
    <div>
      <div className="vbars">
        {values.map((value, i) => (
          <div key={MONTHS[i]} className="vbar" role="img" {...bind(describe(MONTHS[i], format(value)))}>
            {value > 0 && (value === max || i === highlight) && <span className="vbar-value">{format(value)}</span>}
            <div className="vbar-fill" style={{ height: percent(value, max) }} />
          </div>
        ))}
      </div>
      <div className="vbars-axis" aria-hidden="true">
        {MONTHS.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
      {tooltip}
    </div>
  );
}

