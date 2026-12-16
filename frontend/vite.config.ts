import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Em desenvolvimento o Vite repassa /api para o backend, como o CloudFront faz em produção.
const api = process.env.API_PROXY ?? 'http://localhost:8000';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: { '/api': api } },
  preview: { port: 4173, proxy: { '/api': api } },
  test: { environment: 'jsdom' },
});
