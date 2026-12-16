import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { api } from './api/client';
import { endSession, useSession } from './api/hooks';
import type { Me } from './api/types';
import { AllTrainings } from './pages/AllTrainings';
import { Approvals } from './pages/Approvals';
import { CompanyProgress } from './pages/CompanyProgress';
import { Dashboard } from './pages/Dashboard';
import { Employee } from './pages/Employee';
import { ImportPeople } from './pages/ImportPeople';
import { ImportTrainings } from './pages/ImportTrainings';
import { LaunchTraining } from './pages/LaunchTraining';
import { ChangePasswordModal, FirstAccess, Login } from './pages/Login';
import { MyProgress } from './pages/MyProgress';
import { MyTrainings } from './pages/MyTrainings';
import { People } from './pages/People';
import { Rules } from './pages/Rules';
import { YearProvider } from './pages/shared/year';
import { SubmitCertificate } from './pages/SubmitCertificate';
import { Button, EntryPage, Loading, Shell, type NavGroup } from './ui';

export function App() {
  const session = useSession();
  if (session.isPending) return <Loading />;
  if (session.data === undefined) {
    return (
      <EntryPage title="Controle de Treinamentos" subtitle={session.error?.message ?? ''}>
        <Button variant="primary" block onClick={() => session.refetch()}>
          Tentar de novo
        </Button>
      </EntryPage>
    );
  }
  const me = session.data;
  if (!me) return <Login />;
  if (me.must_change) return <FirstAccess me={me} />;
  return (
    <YearProvider>
      <Inside me={me} />
    </YearProvider>
  );
}

// O menu segue o perfil: gestores do RH veem a própria área e a gestão; o admin geral, só a gestão.
function navGroups(me: Me): NavGroup[] {
  const mine: NavGroup = {
    title: 'Minha área',
    items: [
      { to: '/dashboard', label: 'Meu progresso', icon: 'progresso' },
      { to: '/treinamentos', label: 'Meus treinamentos', icon: 'livro', badge: me.my_pending },
      { to: '/enviar', label: 'Enviar certificado', icon: 'enviar' },
    ],
  };
  const management: NavGroup = {
    title: 'Gestão do RH',
    items: [
      { to: '/painel', label: 'Painel geral', icon: 'painel' },
      { to: '/aprovacoes', label: 'Aprovações', icon: 'aprovar', badge: me.approvals },
      { to: '/lancar', label: 'Lançar treinamento', icon: 'adicionar' },
      { to: '/importar', label: 'Importar treinamentos', icon: 'planilha' },
      { to: '/todos', label: 'Todos os treinamentos', icon: 'lista' },
      { to: '/funcionarios', label: 'Progresso da empresa', icon: 'grafico' },
      { to: '/cadastro', label: 'Funcionários e acesso', icon: 'pessoas' },
      { to: '/categorias', label: 'Categorias e regras', icon: 'ajustes' },
    ],
  };
  return { admin: [management], manager: [mine, management], employee: [mine] }[me.role];
}

function Inside({ me }: { me: Me }) {
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const [changingPassword, setChangingPassword] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const section = `/${pathname.split('/')[1]}`;
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {}); // a sessão pode já ter terminado
    navigate('/');
    endSession();
  };
  // Conveniência da interface: quem decide o acesso é sempre a API.
  return (
    <Shell
      groups={navGroups(me)}
      active={section === '/funcionario' ? '/funcionarios' : section}
      me={me}
      onChangePassword={() => setChangingPassword(true)}
      onLogout={logout}
    >
      <Routes>
        {me.role !== 'admin' && (
          <>
            <Route path="/dashboard" element={<MyProgress />} />
            <Route path="/treinamentos" element={<MyTrainings />} />
            <Route path="/enviar" element={<SubmitCertificate key={key} /* a cada visita, formulário novo */ />} />
          </>
        )}
        {me.role !== 'employee' && (
          <>
            <Route path="/painel" element={<Dashboard />} />
            <Route path="/aprovacoes" element={<Approvals />} />
            <Route path="/lancar" element={<LaunchTraining />} />
            <Route path="/importar" element={<ImportTrainings />} />
            <Route path="/todos" element={<AllTrainings />} />
            <Route path="/funcionarios" element={<CompanyProgress />} />
            <Route path="/funcionario/:id" element={<Employee />} />
            <Route path="/cadastro" element={<People />} />
            <Route path="/cadastro/importar" element={<ImportPeople />} />
            <Route path="/categorias" element={<Rules />} />
          </>
        )}
        <Route path="*" element={<Navigate to={me.role === 'employee' ? '/dashboard' : '/painel'} replace />} />
      </Routes>
      {changingPassword && <ChangePasswordModal onClose={() => setChangingPassword(false)} />}
    </Shell>
  );
}
