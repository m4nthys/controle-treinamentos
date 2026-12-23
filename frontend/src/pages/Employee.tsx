import { useState } from 'react';
import { useParams } from 'react-router';
import { useProgress } from '../api/hooks';
import { formatDay } from '../lib/format';
import { Alert, Async, ButtonLink, Checkbox, Filters, Page, Row, SearchInput, Section } from '../ui';
import { useEdit } from './shared/editTraining';
import { useBackFromEmployee } from './shared/employeeLink';
import { ProgressView } from './shared/ProgressView';
import { CategoryFilter, StatusFilter, TrainingsTable, useReview, useTrainingList } from './shared/trainings';
import { useYear, YearSelect } from './shared/year';

export function Employee() {
  const id = Number(useParams().id);
  const back = useBackFromEmployee();
  const [year] = useYear();
  const [allYears, setAllYears] = useState(false);
  const progress = useProgress(year, id);
  const { filters, setFilter: set, query, paging } = useTrainingList(
    { user_id: id, year: allYears ? '' : year },
    { section: 'treinamentos' },
  );
  const { buttons, dialog } = useReview();
  const { editButton, editDialog } = useEdit();

  const user = progress.data?.user;
  const details = user && [user.email, user.job_title, user.team, user.manager && `Gestor: ${user.manager}`];
  return (
    <Page
      back={back}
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
      <Section id="treinamentos" title="Treinamentos">
        <Filters>
          <SearchInput placeholder="Nome do treinamento…" onSearch={(q) => set({ q })} />
          <CategoryFilter value={filters.category_id ?? ''} onChange={(category_id) => set({ category_id })} />
          <StatusFilter value={filters.status ?? ''} onChange={(status) => set({ status })} />
          <Checkbox label="todos os anos" checked={allYears} onChange={setAllYears} />
        </Filters>
      </Section>
      <Async query={query}>
        {(data) => (
          <TrainingsTable
            rows={data.items}
            paging={paging(data)}
            actions={(t) => (
              <Row nowrap align="end">
                {editButton(t)}
                {t.status === 'pending' && buttons([t.id])}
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
