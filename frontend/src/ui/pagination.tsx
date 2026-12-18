import { useState } from 'react';
import { Icon } from './icons';

const PAGE_SIZE = 20;

/** Páginas à mostra: a primeira, a última e as vizinhas da atual. null = reticências. */
export function pageItems(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const start = Math.max(2, Math.min(page - 1, pages - 4));
  const end = Math.min(pages - 1, Math.max(page + 1, 5));
  const middle = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  return [1, ...(start > 2 ? [null] : []), ...middle, ...(end < pages - 1 ? [null] : []), pages];
}

/**
 * Pagina uma lista que já está inteira na tela. filters: os filtros em uso; quando um muda, volta à
 * primeira página.
 */
export function usePages<T>(rows: T[], filters: unknown[]) {
  const key = JSON.stringify(filters);
  const [state, setState] = useState({ key, page: 1 });
  if (state.key !== key) setState({ key, page: 1 });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = state.key === key ? Math.min(state.page, pages) : 1;
  const start = (page - 1) * PAGE_SIZE;
  const items = rows.slice(start, start + PAGE_SIZE);
  return {
    items,
    /** "21–40 de ", para vir antes do total no rodapé. Vazio quando tudo cabe em uma página. */
    range: pages > 1 ? `${start + 1}–${start + items.length} de ` : '',
    pagination: (
      <Pagination
        page={page}
        pages={pages}
        onChange={(next) => {
          setState({ key, page: next });
          window.scrollTo(0, 0);
        }}
      />
    ),
  };
}

/**
 * Paginação do shadcn/ui, base do design system: botões ghost, com a página atual em outline.
 * No celular, os números dão lugar a "Página X de Y".
 */
export function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Paginação">
      <button type="button" className="btn ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <Icon name="anterior" size={16} />
        Anterior
      </button>
      <span className="pagination-short">
        Página {page} de {pages}
      </span>
      <ul className="pagination-pages">
        {pageItems(page, pages).map((n, i) => (
          <li key={n ?? `reticencias-${i}`}>
            {n === null ? (
              <span className="pagination-gap" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                type="button"
                className="btn ghost"
                aria-label={`Página ${n}`}
                aria-current={n === page ? 'page' : undefined}
                onClick={() => n !== page && onChange(n)}
              >
                {n}
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="btn ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Próxima
        <Icon name="proximo" size={16} />
      </button>
    </nav>
  );
}
