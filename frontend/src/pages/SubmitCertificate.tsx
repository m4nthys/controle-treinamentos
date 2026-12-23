import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api, toFormData } from '../api/client';
import { useAction, useCategories, useMe, useSettings } from '../api/hooks';
import type { Training } from '../api/types';
import { currentYear, formatDate, formatHours, ruleText } from '../lib/format';
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  CategoryGem,
  Form,
  Grow,
  Label,
  Muted,
  Page,
  Row,
  Split,
  Stack,
  Steps,
  TextField,
  Two,
  useFeedback,
} from '../ui';
import { draftFrom, emptyDraft, TrainingFields } from './shared/trainingForm';

export function SubmitCertificate() {
  const me = useMe();
  const resend = (useLocation().state as { resend?: Training } | null)?.resend;
  const [draft, setDraft] = useState(() => (resend ? draftFrom(resend) : emptyDraft));
  const { busy, error, run } = useAction();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();

  const submit = async () => {
    const year = Number(draft.completion_date.slice(0, 4));
    // ano incompleto ou inválido (como 0002): a API recusa a data
    if (year >= 1990 && year !== currentYear()) {
      const message = `Pela data de conclusão (${formatDate(draft.completion_date)}), as horas deste certificado contam no ciclo de ${year}, e não no de ${currentYear()}. Deseja continuar?`;
      if (!(await confirm({ title: `Certificado de ${year}`, message, action: 'Continuar' }))) return;
    }
    await run(async () => {
      await api('/trainings', { method: 'POST', form: toFormData({ ...draft }) });
      toast('Certificado enviado! Aguarde a análise do RH.');
      navigate('/treinamentos');
    });
  };
  return (
    <Page
      title="Enviar certificado"
      subtitle="Cadastro de certificação técnica, horas/aula de inglês (cursos externos) ou certificado de conclusão de curso."
    >
      <Split>
        <Card>
          <Form onSubmit={submit}>
            <Alert tone="warn">
              <b>Atenção:</b> cadastrar somente um certificado/comprovante por vez.
            </Alert>
            {resend && (
              <Alert tone="bad">
                <b>Reenvio de item recusado.</b> Motivo: {resend.rejection_reason}
              </Alert>
            )}
            <Two>
              <TextField label="Nome completo" value={me.name} readOnly />
              <TextField label="E-mail Marlabs" value={me.email} readOnly />
            </Two>
            <TrainingFields draft={draft} onChange={setDraft} />
            {error && <Alert tone="bad">{error}</Alert>}
            <Row>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? 'Enviando…' : 'Enviar para aprovação'}
              </Button>
              <ButtonLink to="/dashboard">Cancelar</ButtonLink>
            </Row>
          </Form>
        </Card>
        <HowItWorks />
      </Split>
    </Page>
  );
}

function HowItWorks() {
  const categories = useCategories().data ?? [];
  const goal = useSettings().data?.annual_goal;
  return (
    <Card title="Como funciona">
      <Stack size="lg">
        <Steps
          ordered
          items={[
            'Você envia o certificado com a quantidade de horas.',
            'O RH analisa e aprova ou recusa (com justificativa).',
            'Após aprovado, as horas entram no seu progresso (1 hora = 1 MDU).',
            'Horas acima do máximo da categoria não são contabilizadas.',
            <>
              A meta anual é de <b>{goal === undefined ? '…' : formatHours(goal)} MDUs</b>, respeitando o mínimo de cada
              categoria. A contagem zera todo 1º de janeiro.
            </>,
          ]}
        />
        <Label>Regras por categoria</Label>
        {categories.map((c) => (
          <Row key={c.id} nowrap>
            <CategoryGem category={c.key} />
            <Grow>{c.name}</Grow>
            <Muted small>{ruleText(c)}</Muted>
          </Row>
        ))}
      </Stack>
    </Card>
  );
}
