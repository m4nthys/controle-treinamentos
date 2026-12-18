import { useState } from 'react';
import { api } from '../api/client';
import { useAction, useMe, useSettings, useUsers } from '../api/hooks';
import type { ProvisionalPassword, User } from '../api/types';
import { formatDay, matches, plural, ROLE_LABEL } from '../lib/format';
import {
  Alert,
  Async,
  Button,
  ButtonLink,
  Divider,
  Filters,
  Form,
  Grow,
  Label,
  Modal,
  Muted,
  Page,
  Person,
  Pill,
  Row,
  SearchInput,
  Select,
  SelectField,
  Stack,
  StatFilter,
  Table,
  TextField,
  Two,
  useFeedback,
  usePages,
} from '../ui';
import { PasswordsModal } from './shared/passwords';

type View = 'active' | 'pending' | 'manager' | 'inactive';
const VIEWS: Record<View, [label: string, test: (u: User) => boolean]> = {
  active: ['Ativos', (u) => u.active],
  pending: ['Acesso pendente', (u) => u.active && u.must_change],
  manager: ['Gestores do RH', (u) => u.role === 'manager'],
  inactive: ['Desativados', (u) => !u.active],
};

const distinct = (values: (string | null)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));

const requestPasswords = (users: User[]) =>
  api<{ passwords: ProvisionalPassword[] }>('/users/passwords', {
    method: 'POST',
    json: { ids: users.map((u) => u.id) },
  }).then((r) => r.passwords);

export function People() {
  const users = useUsers();
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [passwords, setPasswords] = useState<ProvisionalPassword[] | null>(null);
  return (
    <Page
      title="Funcionários e acesso"
      subtitle="Cadastro, senhas e desligamentos. Só quem está ativo consegue entrar e conta nos resultados da empresa."
      actions={
        <>
          <ButtonLink to="/cadastro/importar" icon="planilha">
            Importar planilha
          </ButtonLink>
          <Button variant="primary" icon="adicionar" onClick={() => setEditing('new')}>
            Novo funcionário
          </Button>
        </>
      }
    >
      <Async query={users}>{(list) => <PeopleList users={list} onEdit={setEditing} onPasswords={setPasswords} />}</Async>
      {editing && (
        <PersonModal
          user={editing === 'new' ? null : editing}
          users={users.data ?? []}
          onPasswords={setPasswords}
          onClose={() => setEditing(null)}
        />
      )}
      {passwords && <PasswordsModal passwords={passwords} onClose={() => setPasswords(null)} />}
    </Page>
  );
}

function PeopleList({
  users,
  onEdit,
  onPasswords,
}: {
  users: User[];
  onEdit: (user: User) => void;
  onPasswords: (passwords: ProvisionalPassword[]) => void;
}) {
  const me = useMe();
  const maxManagers = useSettings().data?.max_managers;
  const [view, setView] = useState<View>('active');
  const [search, setSearch] = useState('');
  const [team, setTeam] = useState('');
  const { toast, confirm } = useFeedback();
  const { run } = useAction();

  const rows = users.filter(
    (u) => VIEWS[view][1](u) && (!team || u.team === team) && matches(search, u.name, u.email, u.job_title, u.manager),
  );
  const { items, range, pagination } = usePages(rows, [view, search, team]);
  const resettable = view === 'pending' ? rows.filter((u) => !u.reset_password_problem) : [];

  const attempt = (action: () => Promise<void>) =>
    run(() => action().catch((e: Error) => toast(e.message, 'error')));

  const setActive = async (u: User, active: boolean) => {
    const message = active
      ? 'A pessoa volta a poder entrar com a senha que já tinha e a contar nos resultados da empresa.'
      : `O acesso é cortado na hora${u.role === 'manager' ? ', o perfil de gestor do RH é retirado' : ''} e os MDUs deixam de contar nos resultados da empresa. O histórico fica guardado.`;
    const action = active ? 'Reativar' : 'Desativar';
    if (!(await confirm({ title: `${action} ${u.name}?`, message, action, danger: !active }))) return;
    await attempt(async () => {
      await api(`/users/${u.id}/active`, { method: 'PUT', json: { active } });
      toast(active ? 'Funcionário reativado.' : 'Funcionário desativado.');
    });
  };
  const resetAll = async () => {
    const people = plural(resettable.length, 'funcionário', 'funcionários');
    const message = `Novas senhas provisórias para ${people}. As anteriores deixam de valer.`;
    if (!(await confirm({ title: 'Gerar novas senhas?', message, action: 'Gerar senhas' }))) return;
    await attempt(async () => onPasswords(await requestPasswords(resettable)));
  };
  return (
    <>
      <StatFilter
        value={view}
        onChange={setView}
        options={(Object.keys(VIEWS) as View[]).map((value) => ({
          value,
          label: VIEWS[value][0],
          count: users.filter(VIEWS[value][1]).length,
          suffix: value === 'manager' && maxManagers ? `de ${maxManagers}` : undefined,
        }))}
      />
      <Filters>
        <SearchInput placeholder="Nome, e-mail, cargo ou gestor…" onSearch={setSearch} delay={0} />
        <Select
          aria-label="Time"
          value={team}
          onChange={setTeam}
          options={[
            { value: '', label: 'Todos os times' },
            ...distinct(users.map((u) => u.team)).map((t) => ({ value: t, label: t })),
          ]}
        />
      </Filters>
      {resettable.length > 0 && (
        <Alert>
          <Row>
            <Grow>
              Estas pessoas ainda não trocaram a senha provisória. Se a lista de senhas se perdeu, gere novas: as
              anteriores deixam de valer.
            </Grow>
            <Button small onClick={resetAll}>
              Gerar senhas para {resettable.length}
            </Button>
          </Row>
        </Alert>
      )}
      <Table
        rows={items}
        rowKey={(u) => u.id}
        isDimmed={(u) => !u.active}
        empty="Nenhum funcionário encontrado."
        footer={range + plural(rows.length, 'funcionário', 'funcionários')}
        pagination={pagination}
        columns={[
          {
            header: 'Funcionário',
            cell: (u) => (
              <Person
                name={u.name}
                title={
                  <>
                    <b>{u.name}</b> {u.role !== 'employee' && <Pill tone="info">{ROLE_LABEL[u.role]}</Pill>}
                  </>
                }
                detail={u.email}
              />
            ),
          },
          { header: 'Cargo', cell: (u) => u.job_title ?? '—' },
          { header: 'Gestor', cell: (u) => u.manager ?? '—' },
          { header: 'Time', cell: (u) => u.team ?? '—' },
          { header: 'Acesso', cell: (u) => <Access user={u} /> },
          {
            header: '',
            align: 'right',
            cell: (u) =>
              // a conta do admin geral só é alterada por ele mesmo; para o RH a linha é só consulta
              u.role === 'admin' && me.role !== 'admin' ? null : (
                <Row nowrap align="end">
                  <Button small onClick={() => onEdit(u)}>
                    Editar
                  </Button>
                  {!u.active && (
                    <Button small onClick={() => setActive(u, true)}>
                      Reativar
                    </Button>
                  )}
                  {u.active && u.id !== me.id && u.role !== 'admin' && (
                    <Button small variant="bad" onClick={() => setActive(u, false)}>
                      Desativar
                    </Button>
                  )}
                </Row>
              ),
          },
        ]}
      />
    </>
  );
}

function Access({ user: u }: { user: User }) {
  if (!u.active) {
    return (
      <Stack size="sm">
        <div>
          <Pill>Desativado</Pill>
        </div>
        <Muted small>em {formatDay(u.deactivated_at)}</Muted>
      </Stack>
    );
  }
  return u.must_change ? <Pill tone="warn">Acesso pendente</Pill> : <Pill tone="good">Ativo</Pill>;
}

function PersonModal({
  user,
  users,
  onPasswords,
  onClose,
}: {
  user: User | null;
  users: User[];
  onPasswords: (passwords: ProvisionalPassword[]) => void;
  onClose: () => void;
}) {
  const isAdmin = useMe().role === 'admin';
  const maxManagers = useSettings().data?.max_managers;
  const { toast, confirm } = useFeedback();
  const { busy, error, run } = useAction();
  const [person, setPerson] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    job_title: user?.job_title ?? '',
    manager: user?.manager ?? '',
    team: user?.team ?? '',
    role: user?.role ?? 'employee',
  });
  const set = (field: keyof typeof person) => (value: string) => setPerson((p) => ({ ...p, [field]: value }));

  const save = () =>
    run(async () => {
      if (user) {
        await api(`/users/${user.id}`, { method: 'PUT', json: person });
        toast('Cadastro atualizado.');
      } else {
        onPasswords([await api<ProvisionalPassword>('/users', { method: 'POST', json: person })]);
        toast('Funcionário cadastrado.');
      }
      onClose();
    });
  const resetPassword = async (u: User) => {
    const message = `A senha atual de ${u.name} deixa de valer.`;
    if (!(await confirm({ title: 'Gerar nova senha provisória?', message, action: 'Gerar senha' }))) return;
    await run(async () => {
      onPasswords(await requestPasswords([u]));
      onClose();
    });
  };
  return (
    <Modal
      title={user ? `Editar ${user.name}` : 'Novo funcionário'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="funcionario" variant="primary" disabled={busy}>
            {user ? 'Salvar' : 'Cadastrar'}
          </Button>
        </>
      }
    >
      <Form id="funcionario" onSubmit={save}>
        <TextField label="Nome" required maxLength={160} value={person.name} onChange={set('name')} />
        <TextField
          label="E-mail"
          hint="usado para entrar no sistema"
          required
          type="email"
          maxLength={160}
          value={person.email}
          onChange={set('email')}
        />
        <Two>
          <TextField label="Cargo" maxLength={160} value={person.job_title} onChange={set('job_title')} />
          <TextField
            label="Time"
            maxLength={160}
            value={person.team}
            onChange={set('team')}
            options={distinct(users.map((u) => u.team))}
          />
        </Two>
        <TextField
          label="Gestor"
          maxLength={160}
          value={person.manager}
          onChange={set('manager')}
          options={distinct([...users.map((u) => u.manager), ...users.filter((u) => u.active).map((u) => u.name)])}
        />
        <SelectField
          label="Perfil de acesso"
          value={person.role}
          onChange={set('role')}
          disabled={!isAdmin || user?.active === false || user?.role === 'admin'}
          options={[
            { value: 'employee', label: ROLE_LABEL.employee },
            { value: 'manager', label: ROLE_LABEL.manager },
            ...(user?.role === 'admin' ? [{ value: 'admin', label: ROLE_LABEL.admin }] : []),
          ]}
          note={
            user?.role === 'admin'
              ? 'O perfil do admin geral não muda por aqui.'
              : isAdmin
              ? `Gestores do RH veem as telas de gestão além da própria área. Máximo de ${maxManagers ?? '…'} pessoas.`
              : 'Somente o admin geral altera o perfil de acesso.'
          }
        />
        {error && <Alert tone="bad">{error}</Alert>}
        {user ? (
          <>
            <Divider />
            <Row nowrap>
              <Grow>
                <Label>Senha</Label>
                <Muted small>
                  {user.reset_password_problem ?? 'Para quem esqueceu a senha ou ainda não entrou.'}
                </Muted>
              </Grow>
              <Button
                small
                icon="chave"
                disabled={busy || !!user.reset_password_problem}
                onClick={() => resetPassword(user)}
              >
                Gerar senha provisória
              </Button>
            </Row>
          </>
        ) : (
          <Muted small>
            Ao salvar, o sistema gera uma senha provisória para você repassar. Ela é trocada no primeiro acesso.
          </Muted>
        )}
      </Form>
    </Modal>
  );
}
