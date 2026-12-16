import { useState } from 'react';
import { api } from '../api/client';
import { endSession, startSession, useAction, useSampleAccess } from '../api/hooks';
import type { Me } from '../api/types';
import {
  AccountButton,
  Alert,
  Button,
  Divider,
  EntryPage,
  Form,
  Label,
  Modal,
  Muted,
  Row,
  Stack,
  TextField,
  useFeedback,
} from '../ui';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const sample = useSampleAccess().data;

  const enter = (credentials: { email: string; password: string }) =>
    run(async () => startSession(await api<Me>('/auth/login', { method: 'POST', json: credentials })));

  return (
    <EntryPage title="Controle de Treinamentos" subtitle="Entre com o seu e-mail corporativo.">
      <Form onSubmit={() => enter({ email, password })}>
        <TextField label="E-mail" type="email" maxLength={160} autoComplete="username" autoFocus value={email} onChange={setEmail} />
        <TextField
          label="Senha"
          type="password"
          autoComplete="current-password"
          maxLength={200}
          value={password}
          onChange={setPassword}
        />
        {error && <Alert tone="bad">{error}</Alert>}
        <Button type="submit" variant="primary" block disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </Button>
      </Form>
      <Muted small>Primeiro acesso ou esqueceu a senha? Peça uma senha provisória a um gestor do RH.</Muted>
      {sample && (
        <Stack>
          <Divider />
          <Label>Contas de exemplo</Label>
          {sample.accounts.map((account) => (
            <AccountButton
              key={account.email}
              account={account}
              onClick={() => enter({ email: account.email, password: sample.password })}
            />
          ))}
          <Muted small>
            Clique para entrar, ou use a senha <b>{sample.password}</b> com o e-mail de qualquer funcionário do exemplo.
            Os dados são fictícios.
          </Muted>
        </Stack>
      )}
    </EntryPage>
  );
}

// ---------- Troca de senha ----------
function usePasswordForm(currentLabel: string) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeated, setRepeated] = useState('');
  const action = useAction();

  const save = () =>
    action.run(async () => {
      if (next !== repeated) throw new Error('As senhas não são iguais.');
      startSession(await api<Me>('/auth/password', { method: 'POST', json: { current, new: next } }));
    });
  const fields = (
    <>
      <TextField
        label={currentLabel}
        type="password"
        autoComplete="current-password"
        autoFocus
        maxLength={200}
        value={current}
        onChange={setCurrent}
      />
      <TextField
        label="Nova senha"
        hint="mínimo de 8 caracteres, com letras e números"
        type="password"
        maxLength={200}
        autoComplete="new-password"
        value={next}
        onChange={setNext}
      />
      <TextField
        label="Repita a nova senha"
        type="password"
        maxLength={200}
        autoComplete="new-password"
        value={repeated}
        onChange={setRepeated}
      />
      {action.error && <Alert tone="bad">{action.error}</Alert>}
    </>
  );
  return { fields, save, busy: action.busy };
}

export function FirstAccess({ me }: { me: Me }) {
  const { fields, save, busy } = usePasswordForm('Senha provisória');
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    endSession();
  };
  return (
    <EntryPage
      title="Crie a sua senha"
      subtitle={`Olá, ${me.name.split(' ')[0]}. A senha que você recebeu é provisória: escolha uma nova para continuar.`}
    >
      <Form onSubmit={save}>
        {fields}
        <Row>
          <Button type="submit" variant="primary" disabled={busy}>
            Salvar e entrar
          </Button>
          <Button onClick={logout}>Sair</Button>
        </Row>
      </Form>
    </EntryPage>
  );
}

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const { toast } = useFeedback();
  const { fields, save, busy } = usePasswordForm('Senha atual');
  const submit = async () => {
    if (!(await save())) return;
    toast('Senha alterada. Os outros aparelhos foram desconectados.');
    onClose();
  };
  return (
    <Modal
      title="Alterar senha"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="alterar-senha" variant="primary" disabled={busy}>
            Salvar
          </Button>
        </>
      }
    >
      <Form id="alterar-senha" onSubmit={submit}>
        {fields}
      </Form>
    </Modal>
  );
}
