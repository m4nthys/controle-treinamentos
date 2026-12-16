import type { Category, TrainingSource } from '../api/types';

export const formatHours = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** Deixa só números e uma vírgula com até 2 casas, para campos como "1,5". O ponto vira vírgula. */
export function decimalText(text: string) {
  const digits = text.replace(/[^\d.,]/g, '');
  const [whole, ...decimals] = (digits.includes(',') ? digits.replaceAll('.', '') : digits).split(/[.,]/);
  return decimals.length ? `${whole},${decimals.join('').slice(0, 2)}` : whole;
}

/** "2026-05-10" (data sem hora) → "10/05/2026" */
export const formatDate = (date: string | null) => (date ? date.slice(0, 10).split('-').reverse().join('/') : '—');

/** Data e hora da API (com fuso) no horário de quem está vendo. */
export const formatDateTime = (timestamp: string | null) =>
  timestamp ? new Date(timestamp).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
export const formatDay = (timestamp: string | null) =>
  timestamp ? new Date(timestamp).toLocaleDateString('pt-BR') : '—';

/** Hoje no formato dos campos de data (aaaa-mm-dd), no fuso de quem está usando. */
export function todayInput(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

export const currentYear = () => new Date().getFullYear();

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

/** Texto para busca: sem acento e em minúsculas. */
export const normalize = (text: string | null | undefined) =>
  (text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const matches = (search: string, ...values: (string | null | undefined)[]) => {
  const wanted = normalize(search);
  return !wanted || values.some((v) => normalize(v).includes(wanted));
};

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;

export function ruleText({ min_hours: min, max_hours: max }: Pick<Category, 'min_hours' | 'max_hours'>) {
  if (!min && max == null) return 'Sem limite de pontuação';
  if (!min) return `Sem mínimo · máx. ${formatHours(max!)} MDUs`;
  if (max == null) return `Mín. ${formatHours(min)} MDUs · sem máximo`;
  return `Mín. ${formatHours(min)} · máx. ${formatHours(max)} MDUs`;
}

export function cycleText(year: number, now = currentYear()) {
  if (year < now) return `Ciclo ${year} encerrado em 31/12/${year}.`;
  if (year > now) return `Ciclo ${year} ainda não iniciado.`;
  return `Ciclo ${year}: de 01/01 a 31/12. A contagem zera em 01/01/${year + 1}.`;
}

export const SOURCE_LABEL: Record<TrainingSource, string> = {
  employee: 'Enviado pelo funcionário',
  hr: 'Lançado pelo RH',
  import: 'Importado por planilha',
};

export const ROLE_LABEL = { employee: 'Funcionário', manager: 'Gestor do RH', admin: 'Admin geral' } as const;
