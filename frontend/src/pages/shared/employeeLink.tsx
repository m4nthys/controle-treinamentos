// Abrir a tela de um funcionário guardando de onde se veio, para o "voltar" levar à tela certa.
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { TextLink } from '../../ui';

const ORIGINS: Record<string, string> = {
  '/painel': 'Painel geral',
  '/funcionarios': 'Progresso individual',
  '/aprovacoes': 'Aprovações',
  '/todos': 'Todos os treinamentos',
  '/cadastro': 'Todos os funcionários',
};

/** Destino do "voltar". Sem origem conhecida (endereço digitado, favorito), vai para o progresso individual. */
export function useBackFromEmployee() {
  const from = (useLocation().state as { from?: string } | null)?.from;
  const to = from && from in ORIGINS ? from : '/funcionarios';
  return { to, label: ORIGINS[to] };
}

export function useOpenEmployee() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (id: number) => navigate(`/funcionario/${id}`, { state: { from: pathname } });
}

export function EmployeeLink({ id, children }: { id: number; children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <TextLink to={`/funcionario/${id}`} state={{ from: pathname }}>
      {children}
    </TextLink>
  );
}
