import type { ReactNode } from 'react';
import { Link } from 'react-router';

type Children = { children: ReactNode };

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/** Tela interna: título, texto de apoio, ações à direita e o conteúdo em blocos espaçados. */
export function Page({
  title,
  subtitle,
  back,
  actions,
  children,
}: Children & { title: ReactNode; subtitle?: ReactNode; back?: { to: string; label: string }; actions?: ReactNode }) {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          {back && (
            <Link to={back.to} className="text-small">
              ← {back.label}
            </Link>
          )}
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions && <Row>{actions}</Row>}
      </header>
      {children}
    </div>
  );
}

/** Telas sem menu: entrada e primeiro acesso. Sempre no tema claro. */
export function EntryPage({ title, subtitle, children }: Children & { title?: string; subtitle: string }) {
  return (
    <main className="entry light">
      <Card>
        <Stack size="lg">
          <img className="entry-logo" src="/brand/mars-claro.png" alt="Mars Skill Hub" width={220} height={78} />
          <Stack size="sm">
            {title && <h1>{title}</h1>}
            <Muted>{subtitle}</Muted>
          </Stack>
          {children}
        </Stack>
      </Card>
    </main>
  );
}

export function Card({ title, aside, children }: Children & { title?: string; aside?: ReactNode }) {
  return (
    <section className="card">
      {title && <CardHead title={title} aside={aside} />}
      {children}
    </section>
  );
}

export function Section({ id, title, aside, children }: Children & { id?: string; title: string; aside?: ReactNode }) {
  return (
    <section id={id}>
      <CardHead title={title} aside={aside} />
      {children}
    </section>
  );
}

function CardHead({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="card-head">
      <h2>{title}</h2>
      {aside}
    </div>
  );
}

export function Row({ align, nowrap, children }: Children & { align?: 'between' | 'end'; nowrap?: boolean }) {
  return <div className={cx('row', align, nowrap && 'nowrap')}>{children}</div>;
}
export function Stack({ size, children }: Children & { size?: 'sm' | 'lg' }) {
  return <div className={cx('stack', size)}>{children}</div>;
}
export const Grow = ({ children }: { children?: ReactNode }) => <div className="grow">{children}</div>;
/** Duas colunas, que viram uma em telas menores. */
export const Split = ({ children }: Children) => <div className="split">{children}</div>;
/** Dois campos lado a lado no formulário. */
export const Two = ({ children }: Children) => <div className="two">{children}</div>;
export const Tiles = ({ children }: Children) => <div className="tiles">{children}</div>;
export const CategoryGrid = ({ children }: Children) => <div className="cats">{children}</div>;
export const Divider = () => <hr className="divider" />;

export const Muted = ({ small, children }: Children & { small?: boolean }) => (
  <div className={cx('text-muted', small && 'text-small')}>{children}</div>
);
export const Small = ({ children }: Children) => <div className="text-small">{children}</div>;
export const ErrorText = ({ children }: Children) => <div className="text-small text-bad">{children}</div>;
export const Label = ({ children }: Children) => <div className="text-label">{children}</div>;
/** Trecho com cor de apoio dentro de um texto. */
export const Soft = ({ children }: Children) => <span className="text-muted">{children}</span>;

export function Steps({ ordered, items }: { ordered?: boolean; items: ReactNode[] }) {
  const List = ordered ? 'ol' : 'ul';
  return (
    <List className="steps">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </List>
  );
}

export function Details({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="details">
      {items.map(([label, value]) => [<dt key={label}>{label}</dt>, <dd key={`${label}-valor`}>{value}</dd>])}
    </dl>
  );
}
