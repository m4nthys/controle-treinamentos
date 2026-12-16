import { useMe, useProgress, useTrainings } from '../api/hooks';
import { Async, ButtonLink, Page, Section, TextLink } from '../ui';
import { ProgressView } from './shared/ProgressView';
import { TrainingsTable } from './shared/trainings';
import { useYear, YearSelect } from './shared/year';

export function MyProgress() {
  const me = useMe();
  const [year] = useYear();
  const progress = useProgress(year);
  const trainings = useTrainings({ year });
  return (
    <Page
      title={`Olá, ${me.name.split(' ')[0]}`}
      subtitle="Acompanhe seu progresso de treinamentos (1 hora = 1 MDU)."
      actions={
        <>
          <YearSelect years={progress.data?.years} />
          <ButtonLink to="/enviar" variant="primary" icon="enviar">
            Enviar certificado
          </ButtonLink>
        </>
      }
    >
      <Async query={progress}>{(p) => <ProgressView progress={p} />}</Async>
      <Section title="Treinamentos recentes" aside={<TextLink to="/treinamentos">Ver todos →</TextLink>}>
        <Async query={trainings}>
          {(rows) => <TrainingsTable rows={rows.slice(0, 6)} empty="Nenhum treinamento neste ano." />}
        </Async>
      </Section>
    </Page>
  );
}
