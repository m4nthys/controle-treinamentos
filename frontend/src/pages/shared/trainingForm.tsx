// Campos de um treinamento, usados no envio do certificado, no lançamento e na edição pelo RH.
import { useState } from 'react';
import { useCategories } from '../../api/hooks';
import type { Training } from '../../api/types';
import { decimalText, ruleText, todayInput } from '../../lib/format';
import { CategoryTag, Choices, FieldGroup, FileDrop, TextAreaField, TextField, Two, useFeedback } from '../../ui';

const MAX_FILE = 10 * 1024 * 1024;

export interface TrainingDraft {
  category_id: string;
  name: string;
  institution: string;
  description: string;
  hours: string;
  completion_date: string;
  file: File | null;
}

export const emptyDraft: TrainingDraft = {
  category_id: '',
  name: '',
  institution: '',
  description: '',
  hours: '',
  completion_date: '',
  file: null,
};

export const draftFrom = (t: Training): TrainingDraft => ({
  category_id: String(t.category_id),
  name: t.name,
  institution: t.institution ?? '',
  description: t.description ?? '',
  hours: decimalText(String(t.hours)),
  completion_date: t.completion_date ?? '',
  file: null,
});

export function TrainingFields({
  draft,
  onChange,
  byHr,
  withoutFile,
}: {
  draft: TrainingDraft;
  onChange: (draft: TrainingDraft) => void;
  /** Lançamento pelo RH: instituição e arquivo são opcionais. */
  byHr?: boolean;
  /** Edição: o certificado não muda. */
  withoutFile?: boolean;
}) {
  const categories = useCategories().data ?? [];
  const { toast } = useFeedback();
  const [today] = useState(todayInput);
  const set = (field: keyof TrainingDraft) => (value: string) => onChange({ ...draft, [field]: value });

  const setFile = (file: File | null) => {
    if (file && file.size > MAX_FILE) return toast('Arquivo muito grande (máx. 10 MB).', 'error');
    if (file && !/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) return toast('Envie um PDF, JPG ou PNG.', 'error');
    onChange({ ...draft, file });
  };
  return (
    <>
      <Choices
        label="Classificação"
        required
        name="categoria"
        value={draft.category_id}
        onChange={set('category_id')}
        options={categories.map((c) => ({
          value: String(c.id),
          label: <CategoryTag category={c.key}>{c.name}</CategoryTag>,
          detail: ruleText(c),
        }))}
      />
      <TextField
        label={byHr ? 'Nome do treinamento / evento' : 'Nome do curso / certificação'}
        required
        maxLength={200}
        placeholder={byHr ? 'Ex.: Merit Hugs' : undefined}
        value={draft.name}
        onChange={set('name')}
      />
      <TextField
        label={
          byHr
            ? 'Instituição / plataforma'
            : 'Qual o nome da instituição de ensino ou plataforma em que você realizou o curso?'
        }
        required={!byHr}
        maxLength={200}
        value={draft.institution}
        onChange={set('institution')}
      />
      <TextAreaField label="Descrição" maxLength={2000} value={draft.description} onChange={set('description')} />
      <Two>
        <TextField
          label="Quantidade de horas"
          required
          inputMode="decimal"
          placeholder="Ex.: 1,5"
          maxLength={7}
          value={draft.hours}
          onChange={(hours) => set('hours')(decimalText(hours))}
        />
        <TextField
          label={byHr ? 'Data de realização' : 'Data de conclusão'}
          required
          type="date"
          max={byHr ? undefined : today}
          value={draft.completion_date}
          onChange={set('completion_date')}
        />
      </Two>
      {!withoutFile && (
        <FieldGroup
          label={byHr ? 'Lista de presença / comprovante' : 'Certificado'}
          hint={byHr ? 'opcional' : undefined}
          required={!byHr}
        >
          <FileDrop
            file={draft.file}
            onFile={setFile}
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            action="Clique para anexar"
            hint="PDF, JPG ou PNG · até 10 MB · somente UM documento"
          />
        </FieldGroup>
      )}
    </>
  );
}
