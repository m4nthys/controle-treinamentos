import { useState } from 'react';
import { useParams } from 'react-router';
import { useProgress, useTrainings, type TrainingFilters } from '../api/hooks';
import { formatDay } from '../lib/format';
import { Alert, Async, ButtonLink, Checkbox, Filters, Page, SearchInput, Section } from '../ui';
import { ProgressView } from './shared/ProgressView';
import { CategoryFilter, StatusFilter, TrainingsTable, useReview } from './shared/trainings';
import { useYear, YearSelect } from './shared/year';

export function Employee() {
  const id = Number(useParams().id);
  const [year] = useYear();
  const [allYears, setAllYears] = useState(false);
  const [filters, setFilters] = useState<TrainingFilters>({});
  const set = (change: object) => setFilters((f) => ({ ...f, ...change }));
  const progress = useProgress(year, id);
  const trainings = useTrainings({ ...filters, user_id: id, year: allYears ? '' : year });
  const { buttons, dialog } = useReview();

  const user = progress.data?.user;
  const details = user && [user.email, user.job_title, user.team, user.manager && `Gestor: ${user.manager}`];
  return (
    <Page
      back={{ to: '/funcionarios', label: 'Progresso da empresa' }}
      title={user?.name ?? '…'}
      subtitle={details?.filter(Boolean).join(' · ')}
      actions={
        <>
          <YearSelect years={progress.data?.years} />
          {user?.active && (
            <ButtonLink to={`/lancar?funcionario=${id}`} variant="primary" icon="adicionar">
              Lançar treinamento
            </ButtonLink>
          )}
        </>
      }
    >
      {user && !user.active && (
        <Alert tone="warn">
          Funcionário desativado em {formatDay(user.deactivated_at)}. O histórico fica guardado, mas não conta nos
          resultados da empresa.
        </Alert>
      )}
      <Async query={progress}>{(p) => <ProgressView progress={p} />}</Async>
      <Section title="Treinamentos">
        <Filters>
          <SearchInput placeholder="Nome do treinamento…" onSearch={(q) => set({ q })} />
          <CategoryFilter value={filters.category_id ?? ''} onChange={(category_id) => set({ category_id })} />
          <StatusFilter value={filters.status ?? ''} onChange={(status) => set({ status })} />
          <Checkbox label="todos os anos" checked={allYears} onChange={setAllYears} />
        </Filters>
      </Section>
      <Async query={trainings}>
        {(rows) => <TrainingsTable rows={rows} actions={(t) => t.status === 'pending' && buttons([t.id])} />}
      </Async>
      {dialog}
    </Page>
  );
}
