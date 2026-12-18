import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { queryClient } from './api/hooks';
import type { Me, Training, User } from './api/types';
import { App } from './App';
import { cycleYearAfter } from './pages/shared/editTraining';
import { FeedbackProvider } from './ui';
import { pageItems } from './ui/pagination';

const person: Me = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@x.com',
  role: 'employee',
  must_change: false,
  my_pending: 0,
  approvals: 0,
} as Me;

/** Responde a API com valores fixos; o que não estiver na lista fica carregando. */
function open(answers: Record<string, [status: number, body: unknown]>) {
  vi.stubGlobal('fetch', (url: string) => {
    const path = url.replace(/^.*\/api/, '').split('?')[0];
    const answer = answers[path];
    if (!answer) return new Promise(() => {});
    const [status, body] = answer;
    return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <FeedbackProvider>
          <App />
        </FeedbackProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  queryClient.clear();
  vi.stubGlobal('scrollTo', () => Promise.resolve()); // como nas versões novas do Chrome
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('sem sessão, mostra o login e o erro que a API devolver', async () => {
  open({
    '/me': [401, { detail: 'Faça login.' }],
    '/auth/login': [401, { detail: 'E-mail ou senha incorretos.' }],
  });
  fireEvent.change(await screen.findByLabelText(/E-mail/), { target: { value: 'ana@x.com' } });
  fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'errada' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(await screen.findByText('E-mail ou senha incorretos.')).toBeTruthy();
});

test('senha provisória obriga a criar a própria senha', async () => {
  open({ '/me': [200, { ...person, must_change: true }] });
  expect(await screen.findByText('Crie a sua senha')).toBeTruthy();
  expect(screen.queryByText('Meu progresso')).toBeNull();
});

test.each([
  ['employee', true, false],
  ['manager', true, true],
  ['admin', true, true],
] as const)('menu do perfil %s', async (role, ownArea, management) => {
  open({ '/me': [200, { ...person, role }] });
  await screen.findByRole('navigation');
  expect(!!screen.queryByRole('link', { name: /Meus treinamentos/ })).toBe(ownArea);
  expect(!!screen.queryByRole('link', { name: /Painel geral/ })).toBe(management);
  // o admin geral tem as mesmas telas de gestão do gestor do RH, inclusive as de aprovar e lançar
  for (const name of [/Aprovações/, /Lançar treinamento/, /Importar treinamentos/]) {
    expect(!!screen.queryByRole('link', { name })).toBe(management);
  }
});

test('ano em que as horas contam depois de editar a data', () => {
  const t = { completion_date: '2025-12-30', cycle_date: '2025-12-30', created_at: '2026-01-15T15:00:00Z' } as Training;
  expect(cycleYearAfter(t, '2025-12-30')).toBe(2025);
  expect(cycleYearAfter(t, '2024-03-01')).toBe(2024);
  expect(cycleYearAfter(t, '')).toBe(2026); // sem data, vale a de envio
  expect(cycleYearAfter({ ...t, completion_date: null }, '')).toBe(2025);
});

test('páginas à mostra na paginação', () => {
  expect(pageItems(1, 3)).toEqual([1, 2, 3]);
  expect(pageItems(1, 15)).toEqual([1, 2, 3, 4, 5, null, 15]);
  expect(pageItems(4, 15)).toEqual([1, null, 3, 4, 5, null, 15]);
  expect(pageItems(8, 15)).toEqual([1, null, 7, 8, 9, null, 15]);
  expect(pageItems(15, 15)).toEqual([1, null, 11, 12, 13, 14, 15]);
});

test('funcionários: páginas de 20, e mudar o filtro volta para a primeira', async () => {
  const users = Array.from({ length: 45 }, (_, i) => ({
    id: i + 1,
    name: `Pessoa ${String(i + 1).padStart(2, '0')}`,
    email: `p${i + 1}@x.com`,
    role: 'employee',
    team: i < 25 ? 'Dados' : 'Nuvem',
    active: true,
  })) as User[];
  open({ '/me': [200, { ...person, role: 'manager' }], '/users': [200, users] });
  fireEvent.click(await screen.findByRole('link', { name: /Funcionários e acesso/ }));
  await screen.findByText('1–20 de 45 funcionários');
  const team = (value: string) => fireEvent.change(screen.getByLabelText('Time'), { target: { value } });

  fireEvent.click(screen.getByRole('button', { name: 'Página 3' }));
  expect(screen.getByText('41–45 de 45 funcionários')).toBeTruthy();
  expect(screen.getByText('Pessoa 45')).toBeTruthy();
  expect(screen.queryByText('Pessoa 01')).toBeNull();

  team('Dados');
  expect(screen.getByText('1–20 de 25 funcionários')).toBeTruthy();
  team('');
  expect(screen.getByText('1–20 de 45 funcionários')).toBeTruthy(); // não volta para a página 3

  fireEvent.change(screen.getByLabelText(/^Nome, e-mail/), { target: { value: 'pessoa 4' } });
  expect(await screen.findByText('6 funcionários')).toBeTruthy();
  expect(screen.queryByRole('navigation', { name: 'Paginação' })).toBeNull();
});

test('o botão de tema alterna entre claro e escuro e guarda a escolha', async () => {
  open({ '/me': [200, person] });
  fireEvent.click(await screen.findByRole('button', { name: 'Usar tema escuro' }));
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect(localStorage.getItem('tema')).toBe('dark');
  fireEvent.click(screen.getByRole('button', { name: 'Usar tema claro' }));
  expect(document.documentElement.classList.contains('dark')).toBe(false);
  expect(localStorage.getItem('tema')).toBe('light');
});
