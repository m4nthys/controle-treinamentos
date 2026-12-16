import type { ReactNode } from 'react';
import type { PersonSummary, SampleAccess } from '../api/types';
import { initials } from '../lib/format';

const Avatar = ({ name }: { name: string }) => (
  <span className="avatar" aria-hidden="true">
    {initials(name)}
  </span>
);

/** Pessoa em uma lista: iniciais, nome e uma linha de apoio (e-mail, time…). */
export function Person({ name, title, detail }: { name: string; title?: ReactNode; detail?: ReactNode }) {
  return (
    <div className="person">
      <Avatar name={name} />
      <div>
        {title ?? <b>{name}</b>}
        {detail && <div className="text-small text-muted">{detail}</div>}
      </div>
    </div>
  );
}

export const PasswordText = ({ children }: { children: string }) => <code className="password">{children}</code>;

/** Lista para marcar participantes, com busca no topo e total no rodapé. */
export function PeoplePicker({
  people,
  selected,
  onToggle,
  header,
  footer,
}: {
  people: PersonSummary[];
  selected: ReadonlySet<number>;
  onToggle: (id: number) => void;
  header: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="picker">
      <div className="picker-head">{header}</div>
      <div className="picker-list">
        {people.map((p) => (
          <label key={p.id} className="picker-item">
            <input type="checkbox" checked={selected.has(p.id)} onChange={() => onToggle(p.id)} />
            <div className="grow">
              <Person name={p.name} detail={p.email} />
            </div>
            <span className="text-small text-muted">{p.team}</span>
          </label>
        ))}
        {!people.length && <div className="empty">Nenhum funcionário encontrado.</div>}
      </div>
      <div className="picker-foot">{footer}</div>
    </div>
  );
}

/** Conta de exemplo na tela de entrada. */
export const AccountButton = ({
  account,
  onClick,
}: {
  account: SampleAccess['accounts'][number];
  onClick: () => void;
}) => (
  <button type="button" className="account" onClick={onClick}>
    <Person name={account.name} detail={account.hint} />
  </button>
);
