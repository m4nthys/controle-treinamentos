import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { queryClient } from './api/hooks';
import { App } from './App';
import { ErrorBoundary, FeedbackProvider } from './ui';

// Endereços com # (ex.: /#/painel): o S3 entrega sempre o mesmo index.html, sem regra de redirecionamento.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <HashRouter>
          <FeedbackProvider>
            <App />
          </FeedbackProvider>
        </HashRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
