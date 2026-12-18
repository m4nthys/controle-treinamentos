import { keepPreviousData, QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError, setOnUnauthorized } from './client';
import type {
  Category,
  Me,
  Overview,
  PersonSummary,
  Progress,
  Settings,
  Training,
  TrainingChange,
  TrainingPage,
  TrainingSource,
  TrainingStatus,
  User,
} from './types';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      placeholderData: keepPreviousData, // ao trocar um filtro, a tela mantém os dados até os novos chegarem
      retry: (count, error) => error instanceof ApiError && (error.status === 0 || error.status >= 500) && count < 2,
    },
  },
});
setOnUnauthorized(() => endSession());

// Troca quem está logado e esquece tudo o que foi carregado. A consulta 'me' é mantida:
// removê-la desligaria a tela dela.
function setSession(me: Me | null) {
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  queryClient.setQueryData(['me'], me);
}
export const startSession = (me: Me) => setSession(me);
export const endSession = () => setSession(null);

export const useSession = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: () =>
      api<Me>('/me').catch((e) => {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }),
  });

/** Quem está logado. Só use em telas internas, onde sempre há alguém. */
export function useMe(): Me {
  const me = useSession().data;
  if (!me) throw new Error('useMe fora de uma tela que exige login');
  return me;
}

export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') });
export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') });
export const useUsers = () => useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users') });
export const useEmployees = () =>
  useQuery({ queryKey: ['employees'], queryFn: () => api<PersonSummary[]>('/employees') });
export const useYears = (scope?: 'all') =>
  useQuery({ queryKey: ['years', scope], queryFn: () => api<number[]>('/years', { params: { scope } }) });
export const useOverview = (year: number) =>
  useQuery({ queryKey: ['overview', year], queryFn: () => api<Overview>('/overview', { params: { year } }) });
export const useProgress = (year: number, userId?: number) =>
  useQuery({
    queryKey: ['progress', userId, year],
    queryFn: () => api<Progress>('/progress', { params: { year, user_id: userId } }),
  });

export interface TrainingFilters {
  scope?: 'all';
  user_id?: number;
  active_only?: boolean;
  category_id?: string;
  status?: TrainingStatus | '';
  source?: TrainingSource | '';
  year?: number | string;
  q?: string;
  employee?: string;
}
export const useTrainings = (filters: TrainingFilters) =>
  useQuery({
    queryKey: ['trainings', filters],
    queryFn: () => api<Training[]>('/trainings', { params: { ...filters } }),
  });

export const useTrainingPage = (filters: TrainingFilters, page: number) =>
  useQuery({
    queryKey: ['trainings', 'page', filters, page],
    queryFn: () => api<TrainingPage>('/trainings/page', { params: { ...filters, page } }),
  });

export const useTrainingChanges = (trainingId: number) =>
  useQuery({
    queryKey: ['training-changes', trainingId],
    queryFn: () => api<TrainingChange[]>(`/trainings/${trainingId}/changes`),
  });

/**
 * Executa uma ação que grava dados: controla o "enviando", guarda a mensagem de erro e, no fim,
 * atualiza tudo o que está na tela (listas, progresso e contadores do menu).
 */
export function useAction() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await client.invalidateQueries();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}
