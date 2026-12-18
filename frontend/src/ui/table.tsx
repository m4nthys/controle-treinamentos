import type { ReactNode } from 'react';
import { cx } from './layout';

export interface Column<T> {
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'right' | 'center';
  nowrap?: boolean;
}

/** Tabela padrão do sistema. */
export function Table<T>({
  columns,
  rows,
  rowKey,
  empty = 'Nenhum registro encontrado.',
  footer,
  pagination,
  limitHeight,
  onRowClick,
  isSelected,
  isDimmed,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string | number;
  empty?: ReactNode;
  footer?: ReactNode;
  pagination?: ReactNode;
  limitHeight?: boolean;
  onRowClick?: (row: T) => void;
  isSelected?: (row: T) => boolean;
  isDimmed?: (row: T) => boolean;
}) {
  const cellClass = (c: Column<T>) => cx(c.align && `align-${c.align}`, c.nowrap && 'nowrap') || undefined;
  return (
    <div>
      <div className={cx('table-wrap', limitHeight && 'limited')}>
        <table>
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={i} className={cellClass(c)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={rowKey(row, i)}
                className={
                  cx(onRowClick && 'clickable', isSelected?.(row) && 'selected', isDimmed?.(row) && 'dimmed') || undefined
                }
                onClick={onRowClick && (() => onRowClick(row))}
              >
                {columns.map((c, j) => (
                  <td key={j} className={cellClass(c)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={columns.length} className="empty">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {footer && <div className="table-foot">{footer}</div>}
      {pagination}
    </div>
  );
}

/** Barra que aparece quando há itens selecionados. */
export const BulkBar = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="bulkbar">
    <b>{label}</b>
    <span className="grow" />
    {children}
  </div>
);
