// Chamadas à API. VITE_API_URL só é preciso quando a API está em outro domínio
// (ex.: https://api.empresa.com); vazio = mesmo domínio do site.
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type Params = Record<string, string | number | boolean | null | undefined>;

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  params?: Params;
  json?: unknown;
  form?: FormData;
}

let onUnauthorized = () => {};
/** Avisa quando a sessão termina (expirou ou a pessoa foi desativada) durante o uso. */
export function setOnUnauthorized(handler: () => void) {
  onUnauthorized = handler;
}

function query(params: Params = {}) {
  const used = Object.entries(params).filter(([, v]) => v !== '' && v != null && v !== false);
  return used.length ? `?${new URLSearchParams(used.map(([k, v]) => [k, String(v)]))}` : '';
}

export async function api<T>(path: string, { method = 'GET', params, json, form }: Options = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/api${path}${query(params)}`, {
      method,
      credentials: 'include',
      headers: json === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: json === undefined ? form : JSON.stringify(json),
    });
  } catch {
    throw new ApiError('Sem conexão com o servidor. Verifique a internet e tente de novo.', 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    if (response.status === 401 && path !== '/auth/login') onUnauthorized();
    throw new ApiError(data?.detail ?? `O servidor não respondeu como esperado (${response.status}).`, response.status);
  }
  return data as T;
}

export const certificateUrl = (trainingId: number) => `${BASE}/api/trainings/${trainingId}/certificate`;

export function toFormData(fields: Record<string, string | number | File | null | (string | number)[]>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value === null) continue;
    if (Array.isArray(value)) value.forEach((v) => form.append(name, String(v)));
    else form.append(name, value instanceof File ? value : String(value));
  }
  return form;
}
