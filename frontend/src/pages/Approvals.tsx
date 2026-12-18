import { useState } from 'react';
import { useTrainings, type TrainingFilters } from '../api/hooks';
import { Async, BulkBar, Filters, Page, Row, SearchInput } from '../ui';
import { useEdit } from './shared/editTraining';
import { CategoryFilter, TrainingsTable, useReview } from './shared/trainings';

export function Approvals() {
  const [filters, setFilters] = useState<TrainingFilters>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  // muda o filtro → a seleção recomeça, para ninguém aprovar o que não está vendo
  const set = (change: TrainingFilters) => {
    setFilters((f) => ({ ...f, ...change }));
    setSelected(new Set());
  };
  const pending = useTrainings({ ...filters, scope: 'all', status: 'pending', active_only: true });
  const { buttons, dialog } = useReview(() => setSelected(new Set()));
  const { editButton, editDialog } = useEdit();
  return (
    <Page title="Aprovações" subtitle="Certificados enviados pelos funcionários aguardando análise.">
      <Filters>
        <SearchInput placeholder="Funcionário (nome ou e-mail)…" onSearch={(employee) => set({ employee })} />
        <SearchInput placeholder="Nome do treinamento…" onSearch={(q) => set({ q })} />
        <CategoryFilter value={filters.category_id ?? ''} onChange={(category_id) => set({ category_id })} />
      </Filters>
      {selected.size > 0 && (
        <BulkBar label={`${selected.size} selecionado(s)`}>{buttons([...selected], ' selecionados')}</BulkBar>
      )}
      <Async query={pending}>
        {(rows) => (
          <TrainingsTable
            rows={rows}
            showUser
            showSentDate
            selection={{ ids: selected, onChange: setSelected }}
            actions={(t) => (
              <Row align="end">
                {editButton(t)}
                {buttons([t.id])}
              </Row>
            )}
            empty="Nenhum envio aguardando aprovação. 🎉"
          />
        )}
      </Async>
      {dialog}
      {editDialog}
    </Page>
  );
}
