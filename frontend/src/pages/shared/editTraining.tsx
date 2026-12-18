// Correção de um treinamento pelo RH e o histórico das correções.
import { useState } from 'react';
import { api } from '../../api/client';
import { useAction, useTrainingChanges } from '../../api/hooks';
import type { Training, TrainingChange } from '../../api/types';
import { decimalText, formatDate, formatDateTime, todayInput } from '../../lib/format';
import { Alert, Button, Form, Modal, Muted, Small, Soft, Stack, useFeedback } from '../../ui';
import { draftFrom, TrainingFields, type TrainingDraft } from './trainingForm';

/** Botão de editar para as listas do RH. Renderize `dialog` na tela. */
export function useEdit() {
  const [editing, setEditing] = useState<Training | null>(null);
  // o recusado é corrigido e reenviado pelo próprio funcionário
  const editButton = (t: Training) =>
    t.status !== 'rejected' && (
      <Button small aria-label={`Editar ${t.name}, de ${t.user_name}`} onClick={() => setEditing(t)}>
        Editar
      </Button>
    );
  const editDialog = editing && <EditModal training={editing} onClose={() => setEditing(null)} />;
  return { editButton, editDialog };
}

/** Ano em que as horas vão contar com a data digitada (a mesma regra da API). */
export function cycleYearAfter(t: Training, completionDate: string) {
  if (completionDate === (t.completion_date ?? '')) return Number(t.cycle_date.slice(0, 4));
  return Number((completionDate || todayInput(new Date(t.created_at))).slice(0, 4));
}

function EditModal({ training: t, onClose }: { training: Training; onClose: () => void }) {
  const [draft, setDraft] = useState<TrainingDraft>(() => draftFrom(t));
  const { busy, error, run } = useAction();
  const { toast } = useFeedback();
  const before = Number(t.cycle_date.slice(0, 4));
  const after = cycleYearAfter(t, draft.completion_date);

  const submit = () =>
    run(async () => {
      const json = { ...draft, file: undefined };
      const { changed } = await api<{ changed: boolean }>(`/trainings/${t.id}`, { method: 'PUT', json });
      toast(changed ? 'Treinamento atualizado.' : 'Nenhum dado foi alterado.');
      onClose();
    });
  return (
    <Modal
      title="Editar treinamento"
      wide
      sticky
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="editar" variant="primary" disabled={busy}>
            Salvar
          </Button>
        </>
      }
    >
      <Form id="editar" onSubmit={submit}>
        <Muted>
          Treinamento de <b>{t.user_name}</b>. A alteração fica registrada no histórico. O funcionário vê o que
          mudou, mas não quem alterou.
        </Muted>
        <TrainingFields draft={draft} onChange={setDraft} byHr={t.source !== 'employee'} withoutFile />
        {/* enquanto o ano é digitado, o campo passa por valores como 0002 */}
        {after !== before && after >= 1990 && (
          <Alert tone="warn">
            Com esta data, as horas deixam de contar em {before} e passam a contar em {after}.
          </Alert>
        )}
        {error && <Alert tone="bad">{error}</Alert>}
      </Form>
    </Modal>
  );
}

// ---------- Histórico ----------
type Change = TrainingChange['fields'][number];

const FIELD_LABEL: Record<Change['field'], string> = {
  category_id: 'Classificação',
  name: 'Nome',
  institution: 'Instituição',
  description: 'Descrição',
  hours: 'Horas',
  completion_date: 'Data de conclusão',
};

function changeText(field: Change['field'], value: Change['from']) {
  if (value === null) return '(vazio)';
  if (field === 'completion_date') return formatDate(String(value));
  return field === 'hours' ? decimalText(String(value)) : String(value);
}

export function TrainingHistory({ trainingId }: { trainingId: number }) {
  const { data, error } = useTrainingChanges(trainingId);
  if (error) return <Soft>{error.message}</Soft>;
  if (!data) return <Soft>Carregando…</Soft>;
  if (!data.length) return <Soft>Nenhuma alteração</Soft>;
  return (
    <Stack>
      {data.map((c) => (
        <Stack key={c.id} size="sm">
          <Small>
            <Soft>
              {formatDateTime(c.changed_at)}
              {c.author_name && ` por ${c.author_name}`}
            </Soft>
          </Small>
          {c.fields.map((f) => (
            <div key={f.field}>
              {FIELD_LABEL[f.field]}: {changeText(f.field, f.from)} → <b>{changeText(f.field, f.to)}</b>
            </div>
          ))}
        </Stack>
      ))}
    </Stack>
  );
}
