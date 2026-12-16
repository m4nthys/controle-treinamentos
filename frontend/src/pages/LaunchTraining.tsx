import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, toFormData } from '../api/client';
import { useAction, useEmployees } from '../api/hooks';
import type { PersonSummary } from '../api/types';
import { matches, normalize, plural, todayInput } from '../lib/format';
import {
  Alert,
  Button,
  Card,
  Form,
  Modal,
  Muted,
  Page,
  PeoplePicker,
  SearchInput,
  Split,
  Stack,
  TextAreaField,
  useFeedback,
} from '../ui';
import { emptyDraft, TrainingFields } from './shared/trainingForm';

const newDraft = () => ({ ...emptyDraft, institution: 'Marlabs', completion_date: todayInput() });

export function LaunchTraining() {
  const employees = useEmployees().data ?? [];
  const [params] = useSearchParams();
  const [draft, setDraft] = useState(newDraft);
  const [selected, setSelected] = useState(() => new Set(params.getAll('funcionario').map(Number)));
  const [search, setSearch] = useState('');
  const [pasting, setPasting] = useState(false);
  const { busy, error, run } = useAction();
  const { toast } = useFeedback();

  const participants = employees.filter((e) => selected.has(e.id));
  const visible = employees.filter((e) => matches(search, e.name, e.email, e.team));
  const add = (ids: number[]) => setSelected((s) => new Set([...s, ...ids]));
  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const submit = () =>
    run(async () => {
      const form = toFormData({ ...draft, user_ids: participants.map((p) => p.id) });
      const { created } = await api<{ created: number }>('/trainings/batch', { method: 'POST', form });
      toast(`Treinamento lançado para ${plural(created, 'funcionário', 'funcionários')}.`);
      setSelected(new Set());
      setDraft((d) => ({ ...d, name: '', description: '', hours: '', file: null }));
    });
  return (
    <Page
      title="Lançar treinamento"
      subtitle="Registre um treinamento para um ou vários funcionários de uma vez. Lançamentos do RH entram já aprovados."
    >
      <Split>
        <Card title="Dados do treinamento">
          <Form id="lancar" onSubmit={submit}>
            <TrainingFields draft={draft} onChange={setDraft} byHr />
          </Form>
        </Card>
        <Card title="Participantes">
          <Stack size="lg">
            <PeoplePicker
              people={visible}
              selected={selected}
              onToggle={toggle}
              header={
                <>
                  <SearchInput placeholder="Buscar funcionário…" onSearch={setSearch} delay={0} />
                  <Button small onClick={() => add(visible.map((e) => e.id))}>
                    Selecionar todos
                  </Button>
                  <Button small onClick={() => setSelected(new Set())}>
                    Limpar
                  </Button>
                </>
              }
              footer={
                <>
                  <span>
                    <b>{participants.length}</b> selecionado(s)
                  </span>
                  <Button variant="link" onClick={() => setPasting(true)}>
                    Colar lista de e-mails
                  </Button>
                </>
              }
            />
            {error && <Alert tone="bad">{error}</Alert>}
            <Button type="submit" form="lancar" variant="primary" disabled={busy || !participants.length}>
              Lançar para {plural(participants.length, 'funcionário', 'funcionários')}
            </Button>
          </Stack>
        </Card>
      </Split>
      {pasting && <PasteModal employees={employees} onAdd={add} onClose={() => setPasting(false)} />}
    </Page>
  );
}

function PasteModal({
  employees,
  onAdd,
  onClose,
}: {
  employees: PersonSummary[];
  onAdd: (ids: number[]) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const { toast } = useFeedback();

  const submit = () => {
    const found: number[] = [];
    const missing: string[] = [];
    for (const item of text.split(/[\n,;\t]+/).map((t) => t.trim())) {
      if (!item) continue;
      const person = employees.find((e) => [e.email, e.name].some((v) => normalize(v) === normalize(item)));
      if (person) found.push(person.id);
      else missing.push(item);
    }
    onAdd(found);
    onClose();
    const count = new Set(found).size;
    toast(`${plural(count, 'funcionário encontrado', 'funcionários encontrados')} na lista.`);
    if (missing.length) {
      const names = missing.slice(0, 5).join(', ') + (missing.length > 5 ? ` e mais ${missing.length - 5}` : '');
      toast(`Não encontrados: ${names}`, 'error');
    }
  };
  return (
    <Modal
      title="Colar lista de participantes"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="colar" variant="primary">
            Adicionar
          </Button>
        </>
      }
    >
      <Form id="colar" onSubmit={submit}>
        <Muted>
          Cole e-mails ou nomes (um por linha, ou separados por vírgula/ponto e vírgula), por exemplo a lista de
          presença exportada do Teams.
        </Muted>
        <TextAreaField
          label="Participantes"
          tall
          placeholder={'ana.souza@marlabs.com\nbruno.lima@marlabs.com'}
          value={text}
          onChange={setText}
        />
      </Form>
    </Modal>
  );
}
