import { useState } from 'react';
import { api } from '../api/client';
import { useAction, useTrainings, useYears, type TrainingFilters } from '../api/hooks';
import type { Training } from '../api/types';
import { SOURCE_LABEL } from '../lib/format';
import { Async, Button, ButtonLink, Filters, Page, Row, SearchInput, Select, useFeedback } from '../ui';
import { useEdit } from './shared/editTraining';
import { CategoryFilter, StatusFilter, TrainingsTable, useReview, YearFilter } from './shared/trainings';

export function AllTrainings() {
  const [filters, setFilters] = useState<TrainingFilters>({});
  const set = (change: object) => setFilters((f) => ({ ...f, ...change }));
  const trainings = useTrainings({ ...filters, scope: 'all' });
  const years = useYears('all').data;
  const { buttons, dialog } = useReview();
  const { editButton, editDialog } = useEdit();
  const { toast, confirm } = useFeedback();
  const { run } = useAction();

  const remove = async (t: Training) => {
    const message = `"${t.name}", de ${t.user_name}, deixa de contar no progresso. Esta ação não pode ser desfeita.`;
    if (!(await confirm({ title: 'Excluir este lançamento?', message, action: 'Excluir', danger: true }))) return;
    await run(async () => {
      try {
        await api(`/trainings/${t.id}`, { method: 'DELETE' });
        toast('Lançamento excluído.');
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    });
  };
  return (
    <Page
      title="Todos os treinamentos"
      subtitle="Consulta de todos os lançamentos (enviados por funcionários e lançados pelo RH)."
      actions={
        <ButtonLink to="/lancar" variant="primary" icon="adicionar">
          Lançar treinamento
        </ButtonLink>
      }
    >
      <Filters>
        <YearFilter years={years} value={String(filters.year ?? '')} onChange={(year) => set({ year })} />
        <SearchInput placeholder="Funcionário (nome ou e-mail)…" onSearch={(employee) => set({ employee })} />
        <SearchInput placeholder="Nome do treinamento…" onSearch={(q) => set({ q })} />
        <CategoryFilter value={filters.category_id ?? ''} onChange={(category_id) => set({ category_id })} />
        <StatusFilter value={filters.status ?? ''} onChange={(status) => set({ status })} />
        <Select
          aria-label="Origem"
          value={filters.source ?? ''}
          onChange={(source) => set({ source })}
          options={[
            { value: '', label: 'Qualquer origem' },
            ...Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label })),
          ]}
        />
      </Filters>
      <Async query={trainings}>
        {(rows) => (
          <TrainingsTable
            rows={rows}
            showUser
            actions={(t) => (
              <Row align="end">
                {editButton(t)}
                {t.status === 'pending' ? (
                  buttons([t.id])
                ) : (
                  <Button small onClick={() => remove(t)}>
                    Excluir
                  </Button>
                )}
              </Row>
            )}
          />
        )}
      </Async>
      {dialog}
      {editDialog}
    </Page>
  );
}
