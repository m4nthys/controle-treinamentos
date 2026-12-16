import { Component, type ReactNode } from 'react';
import { Button } from './actions';
import { EntryPage } from './layout';

/** Se uma tela quebrar, mostra um aviso no lugar de uma página em branco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <EntryPage title="Algo deu errado" subtitle="A tela não pôde ser aberta. O que já foi salvo continua salvo.">
        <Button variant="primary" block onClick={() => window.location.assign(window.location.pathname)}>
          Voltar ao início
        </Button>
      </EntryPage>
    );
  }
}
