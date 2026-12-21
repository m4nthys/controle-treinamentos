import { Fragment, useEffect, useState, type ReactNode } from 'react';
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
  // no celular o menu fica recolhido atrás do botão hambúrguer
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="shell">
      <aside className={`side${open ? ' open' : ''}`}>
        <div className="brand">
          <img className="brand-logo brand-claro" src="/brand/simbolo.png" alt="Marlabs" width={22} height={32} />
          <img className="brand-logo brand-escuro" src="/brand/simbolo-escuro.png" alt="" width={22} height={32} />
          Mars Skill Hub
          <button
            type="button"
            className="btn small icon-only side-toggle"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={open}
            aria-controls="side-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? 'fechar' : 'menu'} />
          </button>
        </div>
        <button type="button" className="side-scrim" tabIndex={-1} aria-label="Fechar menu" onClick={() => setOpen(false)} />
        <div className="side-menu" id="side-menu">
        <nav className="nav">
          {groups.map((group) => (
            <Fragment key={group.title}>
              {groups.length > 1 && <div className="nav-title">{group.title}</div>}
              {group.items.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="nav-link"
                  onClick={() => setOpen(false)}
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
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
