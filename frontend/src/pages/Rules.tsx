import { useState } from 'react';
import { api } from '../api/client';
import { useAction, useCategories, useSettings } from '../api/hooks';
import type { Category } from '../api/types';
import { ruleText } from '../lib/format';
import {
  Alert,
  Async,
  Button,
  Card,
  CategoryGem,
  Muted,
  NumberInput,
  Page,
  Row,
  Soft,
  Stack,
  Table,
  useFeedback,
} from '../ui';

const toText = (n: number | null) => (n == null ? '' : String(n).replace('.', ','));

export function Rules() {
  return (
    <Page
      title="Categorias e regras"
      subtitle="Meta anual e mínimo/máximo de MDUs (horas) por categoria. Horas acima do máximo não são contabilizadas."
    >
      <Async query={useSettings()}>{(settings) => <AnnualGoal goal={settings.annual_goal} />}</Async>
      <Async query={useCategories()}>{(categories) => <CategoryRules categories={categories} />}</Async>
      <Alert>
        Deixe em branco para “sem mínimo” ou “sem máximo”. As alterações valem imediatamente para o progresso de todos os
        funcionários.
      </Alert>
    </Page>
  );
}

function AnnualGoal({ goal }: { goal: number }) {
  const [value, setValue] = useState(toText(goal));
  const { busy, error, run } = useAction();
  const { toast } = useFeedback();
  const save = () =>
    run(async () => {
      await api('/settings', { method: 'PUT', json: { annual_goal: value } });
      toast('Meta anual atualizada.');
    });
  return (
    <Card title="Meta anual por funcionário">
      <Stack>
        <Row>
          <NumberInput label="Meta anual em MDUs" maxLength={8} value={value} onChange={setValue} />
          <Soft>MDUs por ano</Soft>
          <Button small variant="primary" disabled={busy} onClick={save}>
            Salvar
          </Button>
        </Row>
        {error && <Alert tone="bad">{error}</Alert>}
        <Muted small>
          A meta é anual: a contagem de cada funcionário zera em 1º de janeiro (vale a data de conclusão do
          treinamento). Para cumprir a meta é preciso atingir os MDUs do ano <b>e</b> o mínimo de cada categoria.
        </Muted>
      </Stack>
    </Card>
  );
}

function CategoryRules({ categories }: { categories: Category[] }) {
  const [drafts, setDrafts] = useState<Record<number, { min: string; max: string }>>({});
  const { busy, error, run } = useAction();
  const { toast } = useFeedback();

  const draft = (c: Category) => drafts[c.id] ?? { min: toText(c.min_hours), max: toText(c.max_hours) };
  const edit = (c: Category, change: { min?: string; max?: string }) =>
    setDrafts((d) => ({ ...d, [c.id]: { ...draft(c), ...change } }));
  const save = (c: Category) =>
    run(async () => {
      const { min, max } = draft(c);
      await api(`/categories/${c.id}`, { method: 'PUT', json: { min_hours: min, max_hours: max } });
      toast(`Regra de "${c.short}" atualizada.`);
    });
  return (
    <Stack>
      <Table
        rows={categories}
        rowKey={(c) => c.id}
        columns={[
          {
            header: 'Categoria',
            cell: (c) => (
              <Row nowrap>
                <CategoryGem category={c.key} />
                <b>{c.name}</b>
              </Row>
            ),
          },
          {
            header: 'Mínimo (MDUs)',
            cell: (c) => (
              <NumberInput
                label={`Mínimo de ${c.name}`}
                placeholder="sem mínimo"
                maxLength={8}
                value={draft(c).min}
                onChange={(min) => edit(c, { min })}
              />
            ),
          },
          {
            header: 'Máximo (MDUs)',
            cell: (c) => (
              <NumberInput
                label={`Máximo de ${c.name}`}
                placeholder="sem máximo"
                maxLength={8}
                value={draft(c).max}
                onChange={(max) => edit(c, { max })}
              />
            ),
          },
          { header: 'Regra atual', cell: (c) => <Soft>{ruleText(c)}</Soft> },
          {
            header: '',
            align: 'right',
            cell: (c) => (
              <Button small variant="primary" disabled={busy} onClick={() => save(c)}>
                Salvar
              </Button>
            ),
          },
        ]}
      />
      {error && <Alert tone="bad">{error}</Alert>}
    </Stack>
  );
}
