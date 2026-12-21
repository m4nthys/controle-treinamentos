import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Me } from '../api/types';
import { ROLE_LABEL } from '../lib/format';
import { Button } from './actions';
import { Icon, type IconName } from './icons';
import { ThemeButton } from './theme';

export interface NavGroup {
  title: string;
  items: { to: string; label: string; icon: IconName; badge?: number }[];
}

/** Estrutura das telas internas: menu lateral e conteúdo. */
export function Shell({
  groups,
  active,
  me,
  onChangePassword,
  onLogout,
  children,
}: {
  groups: NavGroup[];
  active: string;
  me: Me;
  onChangePassword: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    // no celular o menu rola na horizontal: mantém o item atual à vista
    const current = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (nav.current && current) nav.current.scrollLeft = current.offsetLeft - 60;
  }, [active]);

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <img className="brand-logo brand-claro" src="/brand/simbolo.png" alt="Marlabs" width={22} height={32} />
          <img className="brand-logo brand-escuro" src="/brand/simbolo-escuro.png" alt="" width={22} height={32} />
          Mars Skill Hub
        </div>
        <nav className="nav" ref={nav}>
          {groups.map((group) => (
            <Fragment key={group.title}>
              {groups.length > 1 && <div className="nav-title">{group.title}</div>}
              {group.items.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="nav-link"
                  aria-current={item.to === active ? 'page' : undefined}
                >
                  <Icon name={item.icon} />
                  {item.label}
                  {!!item.badge && <span className="nav-badge">{item.badge}</span>}
                </Link>
              ))}
            </Fragment>
          ))}
        </nav>
        <div className="who">
          <div>
            <span className="who-role">{ROLE_LABEL[me.role]}</span>
            <b>{me.name}</b>
            <span className="who-email">{me.email}</span>
          </div>
          <div className="who-actions">
            <Button small icon="chave" onClick={onChangePassword}>
              Senha
            </Button>
            <Button small icon="sair" onClick={onLogout}>
              Sair
            </Button>
            <ThemeButton />
          </div>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
