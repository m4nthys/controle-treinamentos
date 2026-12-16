import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api/client';
import { useAction, useTrainings, useYears, type TrainingFilters } from '../api/hooks';
import type { Training } from '../api/types';
import { Async, Button, ButtonLink, Filters, Page, SearchInput, useFeedback } from '../ui';
import { CategoryFilter, StatusFilter, TrainingsTable, YearFilter } from './shared/trainings';

export function MyTrainings() {
  const [filters, setFilters] = useState<TrainingFilters>({});
  const set = (change: object) => setFilters((f) => ({ ...f, ...change }));
  const trainings = useTrainings(filters);
  const years = useYears().data;
  const { toast, confirm } = useFeedback();
  const { run } = useAction();
  const navigate = useNavigate();

  const cancel = async (t: Training) => {
    const message = `O envio de "${t.name}" será apagado e o RH não vai mais analisá-lo.`;
    if (!(await confirm({ title: 'Cancelar este envio?', message, action: 'Cancelar envio', danger: true }))) return;
    await run(async () => {
      try {
        await api(`/trainings/${t.id}`, { method: 'DELETE' });
        toast('Envio cancelado.');
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    });
  };
  const actions = (t: Training) => {
    if (t.status === 'pending') {
      return (
        <Button small variant="bad" onClick={() => cancel(t)}>
          Cancelar envio
        </Button>
      );
    }
    if (t.status === 'rejected') {
      return (
        <Button small onClick={() => navigate('/enviar', { state: { resend: t } })}>
          Corrigir e reenviar
        </Button>
      );
    }
    return null;
  };
  return (
    <Page
      title="Meus treinamentos"
      subtitle="Todos os treinamentos lançados para você, enviados por você ou pelo RH."
      actions={
        <ButtonLink to="/enviar" variant="primary" icon="enviar">
          Enviar certificado
        </ButtonLink>
      }
    >
      <Filters>
        <SearchInput placeholder="Nome do treinamento…" onSearch={(q) => set({ q })} />
        <CategoryFilter value={filters.category_id ?? ''} onChange={(category_id) => set({ category_id })} />
        <StatusFilter value={filters.status ?? ''} onChange={(status) => set({ status })} />
        <YearFilter years={years} value={String(filters.year ?? '')} onChange={(year) => set({ year })} />
      </Filters>
      <Async query={trainings}>{(rows) => <TrainingsTable rows={rows} actions={actions} />}</Async>
    </Page>
  );
}
