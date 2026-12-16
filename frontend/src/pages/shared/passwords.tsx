// Senhas provisórias só existem em texto nestas telas; depois, só gerando outras.
import type { ProvisionalPassword } from '../../api/types';
import { downloadCsv, toCsv } from '../../lib/csv';
import { Alert, Button, Modal, PasswordText, Person, Stack, Table } from '../../ui';

export function PasswordList({ passwords }: { passwords: ProvisionalPassword[] }) {
  return (
    <Stack>
      <Alert tone="warn">
        Estas senhas aparecem <b>só agora</b>. Repasse cada uma à própria pessoa, que cria a senha definitiva no primeiro
        acesso.
      </Alert>
      <Table
        limitHeight
        rows={passwords}
        rowKey={(p) => p.email}
        columns={[
          { header: 'Funcionário', cell: (p) => <Person name={p.name} detail={p.email} /> },
          { header: 'Senha provisória', cell: (p) => <PasswordText>{p.password}</PasswordText> },
        ]}
      />
    </Stack>
  );
}

export const DownloadPasswords = ({ passwords }: { passwords: ProvisionalPassword[] }) => (
  <Button
    icon="baixar"
    onClick={() =>
      downloadCsv(
        'senhas-provisorias.csv',
        toCsv(
          ['Nome', 'E-mail', 'Senha provisória'],
          passwords.map((p) => [p.name, p.email, p.password]),
        ),
      )
    }
  >
    Baixar lista (.csv)
  </Button>
);

export function PasswordsModal({ passwords, onClose }: { passwords: ProvisionalPassword[]; onClose: () => void }) {
  return (
    <Modal
      title={passwords.length > 1 ? `${passwords.length} senhas provisórias` : 'Senha provisória'}
      sticky
      onClose={onClose}
      footer={
        <>
          <DownloadPasswords passwords={passwords} />
          <Button variant="primary" onClick={onClose}>
            Já anotei
          </Button>
        </>
      }
    >
      <PasswordList passwords={passwords} />
    </Modal>
  );
}
