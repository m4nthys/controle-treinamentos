// Lista de treinamentos, detalhe e ações de aprovar/recusar, usados em várias telas.
import { useState, type ReactNode } from 'react';
import { api, certificateUrl } from '../../api/client';
import { useAction, useCategories } from '../../api/hooks';
import type { Training } from '../../api/types';
import { formatDate, formatDateTime, formatHours, plural, SOURCE_LABEL } from '../../lib/format';
import {
  Alert,
  Button,
  CategoryTag,
  Checkbox,
  Details,
  ErrorText,
  FileLink,
  LinkButton,
  Form,
  Modal,
  Person,
  Pill,
  Row,
  Select,
  Small,
  Soft,
  Stack,
  Table,
  TextAreaField,
  TextLink,
  useFeedback,
  type Column,
} from '../../ui';

export function StatusPill({ status }: { status: Training['status'] }) {
  if (status === 'pending') return <Pill tone="warn">Em análise</Pill>;
  if (status === 'approved') return <Pill tone="good">Aprovado</Pill>;
  return <Pill tone="bad">Recusado</Pill>;
}

/** Treinamento trazido do Pipefy: os dados vieram, o arquivo do certificado não. */
const notMigrated = (t: Training) => !t.has_cert && t.source === 'import';

function CertificateLink({ training: t, children }: { training: Training; children: ReactNode }) {
  const [explaining, setExplaining] = useState(false);
  if (t.has_cert) return <FileLink href={certificateUrl(t.id)}>{children}</FileLink>;
  if (!notMigrated(t)) return <Soft>—</Soft>;
  return (
    <>
      <LinkButton onClick={() => setExplaining(true)}>{children ?? 'Ver arquivo'}</LinkButton>
      {explaining && (
        <Modal
          title="Certificado não disponível"
          onClose={() => setExplaining(false)}
          footer={<Button onClick={() => setExplaining(false)}>Entendi</Button>}
        >
          <Stack size="sm">
            <p>
              Este treinamento veio do Pipefy na migração para o Mars Skill Hub. Nesta primeira fase foram trazidos os
              dados (curso, horas e data), mas não os arquivos dos certificados.
            </p>
            <p>O treinamento continua valendo normalmente na meta anual. Para obter o documento, fale com o RH.</p>
          </Stack>
        </Modal>
      )}
    </>
  );
}

export function TrainingsTable({
  rows,
  showUser,
  showSentDate,
  selection,
  actions,
  empty = 'Nenhum treinamento encontrado.',
}: {
  rows: Training[];
  /** Visões do RH: mostra de quem é, e a categoria fica junto do nome do curso. */
  showUser?: boolean;
  /** Troca a coluna Status pela data de envio (quando todos estão em análise). */
  showSentDate?: boolean;
  selection?: { ids: ReadonlySet<number>; onChange: (ids: Set<number>) => void };
  actions?: (training: Training) => ReactNode;
  empty?: string;
}) {
  const [open, setOpen] = useState<Training | null>(null);
  const columns: Column<Training>[] = [];

  if (selection) {
    const { ids, onChange } = selection;
    columns.push({
      header: (
        <Checkbox
          label="Selecionar todos"
          hideLabel
          checked={rows.length > 0 && ids.size === rows.length}
          indeterminate={ids.size > 0 && ids.size < rows.length}
          onChange={(all) => onChange(new Set(all ? rows.map((r) => r.id) : []))}
        />
      ),
      cell: (t) => (
        <Checkbox
          label={`Selecionar ${t.name}, de ${t.user_name}`}
          hideLabel
          checked={ids.has(t.id)}
          onChange={(checked) => {
            const next = new Set(ids);
            if (checked) next.add(t.id);
            else next.delete(t.id);
            onChange(next);
          }}
        />
      ),
    });
  }
  if (showUser) {
    columns.push({
      header: 'Funcionário',
      cell: (t) => (
        <Person
          name={t.user_name}
          title={
            <>
              <TextLink to={`/funcionario/${t.user_id}`}>{t.user_name}</TextLink> {!t.user_active && <Pill>Desativado</Pill>}
            </>
          }
          detail={t.user_email}
        />
      ),
    });
  } else {
    columns.push({
      header: 'Classificação',
      cell: (t) => <CategoryTag category={t.category_key}>{t.category_name}</CategoryTag>,
    });
  }
  columns.push(
    {
      header: showUser ? 'Treinamento' : 'Nome do curso / certificação',
      cell: (t) => (
        <Stack size="sm">
          {showUser && (
            <Small>
              <CategoryTag category={t.category_key}>{t.category_name}</CategoryTag>
            </Small>
          )}
          <Button variant="link" onClick={() => setOpen(t)}>
            {t.name}
          </Button>
          <Small>
            <Soft>{[t.institution, t.source !== 'employee' && SOURCE_LABEL[t.source]].filter(Boolean).join(' · ')}</Soft>
          </Small>
          {t.status === 'rejected' && t.rejection_reason && <ErrorText>Motivo: {t.rejection_reason}</ErrorText>}
        </Stack>
      ),
    },
    { header: 'Horas', align: 'right', cell: (t) => <b>{formatHours(t.hours)}</b> },
    { header: 'Conclusão', nowrap: true, cell: (t) => formatDate(t.completion_date) },
    showSentDate
      ? { header: 'Enviado em', nowrap: true, cell: (t) => formatDateTime(t.created_at) }
      : { header: 'Status', cell: (t) => <StatusPill status={t.status} /> },
    { header: 'Certificado', nowrap: true, cell: (t) => <CertificateLink training={t}>Ver arquivo</CertificateLink> },
  );
  if (actions) columns.push({ header: '', align: 'right', cell: actions });

  const allPending = rows.every((r) => r.status === 'pending');
  const total = rows.filter((r) => allPending || r.status === 'approved').reduce((sum, r) => sum + r.hours, 0);
  return (
    <>
      <Table
        columns={columns}
        rows={rows}
        rowKey={(t) => t.id}
        empty={empty}
        isSelected={(t) => !!selection?.ids.has(t.id)}
        footer={
          rows.length > 0 && (
            <>
              <span>{plural(rows.length, 'registro', 'registros')}</span>
              <span>
                {allPending ? 'Total em análise' : 'Total aprovado na lista'}: <b>{formatHours(total)} horas</b>
              </span>
            </>
          )
        }
      />
      {open && <TrainingDetail training={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function TrainingDetail({ training: t, onClose }: { training: Training; onClose: () => void }) {
  return (
    <Modal title={t.name} wide onClose={onClose}>
      <Details
        items={[
          [
            'Funcionário',
            <>
              {t.user_name} <Soft>({t.user_email})</Soft>
            </>,
          ],
          ['Classificação', <CategoryTag category={t.category_key}>{t.category_name}</CategoryTag>],
          ['Instituição', t.institution ?? '—'],
          ['Descrição', t.description ?? '—'],
          ['Quantidade de horas', <b>{formatHours(t.hours)}</b>],
          ['Data de conclusão', formatDate(t.completion_date)],
          [
            'Origem',
            `${SOURCE_LABEL[t.source]}${t.source !== 'employee' && t.creator_name ? ` (${t.creator_name})` : ''} em ${formatDateTime(t.created_at)}`,
          ],
          [
            'Status',
            <Row>
              <StatusPill status={t.status} />
              {t.reviewer_name && t.source === 'employee' && (
                <Small>
                  <Soft>
                    por {t.reviewer_name} em {formatDateTime(t.reviewed_at)}
                  </Soft>
                </Small>
              )}
            </Row>,
          ],
          ...(t.rejection_reason ? [['Justificativa', t.rejection_reason] as [string, ReactNode]] : []),
          ['Certificado', <CertificateLink training={t}>{t.cert_name}</CertificateLink>],
        ]}
      />
    </Modal>
  );
}

// ---------- Aprovar e recusar ----------
/** Aprova ou recusa um ou vários envios. Renderize `dialog` na tela. */
export function useReview(onDone?: () => void) {
  const { toast } = useFeedback();
  const { busy, run } = useAction();
  const [rejecting, setRejecting] = useState<number[] | null>(null);

  const approve = async (ids: number[]) => {
    await run(async () => {
      try {
        const { approved } = await api<{ approved: number }>('/trainings/approve', { method: 'POST', json: { ids } });
        toast(`${plural(approved, 'envio aprovado', 'envios aprovados')}.`);
        onDone?.();
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    });
  };
  const buttons = (ids: number[], suffix = '') => (
    <Row nowrap>
      <Button small variant="good" disabled={busy} onClick={() => approve(ids)}>
        Aprovar{suffix}
      </Button>
      <Button small variant="bad" disabled={busy} onClick={() => setRejecting(ids)}>
        Recusar{suffix}
      </Button>
    </Row>
  );
  const dialog = rejecting && <RejectModal ids={rejecting} onDone={onDone} onClose={() => setRejecting(null)} />;
  return { buttons, dialog };
}

const REASONS = [
  'Certificado ilegível',
  'Carga horária não informada',
  'Categoria incorreta',
  'Certificado duplicado',
  'Treinamento fora do período',
];

function RejectModal({ ids, onDone, onClose }: { ids: number[]; onDone?: () => void; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const { toast } = useFeedback();
  const { busy, error, run } = useAction();

  const submit = () =>
    run(async () => {
      const json = { ids, reason };
      const { rejected } = await api<{ rejected: number }>('/trainings/reject', { method: 'POST', json });
      toast(`${plural(rejected, 'envio recusado', 'envios recusados')}.`);
      onDone?.();
      onClose();
    });
  return (
    <Modal
      title={ids.length > 1 ? `Recusar ${ids.length} envios` : 'Recusar envio'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="recusar" variant="bad" disabled={busy}>
            Recusar
          </Button>
        </>
      }
    >
      <Form id="recusar" onSubmit={submit}>
        <TextAreaField
          label="Justificativa"
          hint="será exibida ao funcionário"
          required
          maxLength={2000}
          placeholder="Ex.: Certificado sem carga horária. Reenvie um comprovante com as horas."
          value={reason}
          onChange={setReason}
        />
        <Row>
          {REASONS.map((r) => (
            <Button key={r} small onClick={() => setReason((text) => `${text} ${r}.`.trim().slice(0, 2000))}>
              {r}
            </Button>
          ))}
        </Row>
        {error && <Alert tone="bad">{error}</Alert>}
      </Form>
    </Modal>
  );
}

// ---------- Filtros ----------
type FilterProps = { value: string; onChange: (value: string) => void };

export function CategoryFilter(props: FilterProps) {
  const categories = useCategories().data ?? [];
  return (
    <Select
      aria-label="Categoria"
      {...props}
      options={[
        { value: '', label: 'Todas as categorias' },
        ...categories.map((c) => ({ value: String(c.id), label: c.name })),
      ]}
    />
  );
}

export const StatusFilter = (props: FilterProps) => (
  <Select
    aria-label="Status"
    {...props}
    options={[
      { value: '', label: 'Todos os status' },
      { value: 'approved', label: 'Aprovado' },
      { value: 'pending', label: 'Em análise' },
      { value: 'rejected', label: 'Recusado' },
    ]}
  />
);

export const YearFilter = ({ years, ...props }: FilterProps & { years: number[] | undefined }) => (
  <Select
    aria-label="Ano"
    {...props}
    options={[{ value: '', label: 'Todos os anos' }, ...(years ?? []).map((y) => ({ value: String(y), label: String(y) }))]}
  />
);
