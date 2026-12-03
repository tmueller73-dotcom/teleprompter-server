import type {
  AppSettings,
  NetworkInfo,
  PublicAppSettings,
  Rundown,
  ScriptDocument,
  ScriptSummary,
} from '../../../shared/types';

const PIN_STORAGE_KEY = 'studio_teleprompter_pin';

export function getStoredPin(): string {
  return localStorage.getItem(PIN_STORAGE_KEY) || '';
}

export function setStoredPin(pin: string): void {
  if (pin) localStorage.setItem(PIN_STORAGE_KEY, pin);
  else localStorage.removeItem(PIN_STORAGE_KEY);
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const pin = getStoredPin();
  if (pin) headers.set('x-studio-pin', pin);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getNetworkInfo: () => request<NetworkInfo>('/api/network-info'),
  verifyPin: (pin: string) =>
    request<{ valid: boolean }>('/api/auth/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  listScripts: () => request<ScriptSummary[]>('/api/scripts'),
  getScript: (id: string) => request<ScriptDocument>(`/api/scripts/${id}`),
  createScript: (title: string, contentHtml = '<p></p>') =>
    request<ScriptDocument>('/api/scripts', {
      method: 'POST',
      body: JSON.stringify({ title, contentHtml }),
    }),
  updateScript: (id: string, patch: { title?: string; contentHtml?: string }) =>
    request<ScriptDocument>(`/api/scripts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteScript: (id: string) =>
    request<{ ok: boolean }>(`/api/scripts/${id}`, { method: 'DELETE' }),
  importScript: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<ScriptDocument>('/api/scripts/import', {
      method: 'POST',
      body: form,
    });
  },
  getExportUrl: (id: string, format: 'txt' | 'docx') =>
    `/api/scripts/${id}/export?format=${format}`,

  listRundowns: () => request<Rundown[]>('/api/rundowns'),
  createRundown: (title: string, scriptIds: string[] = []) =>
    request<Rundown>('/api/rundowns', {
      method: 'POST',
      body: JSON.stringify({ title, scriptIds }),
    }),
  updateRundown: (id: string, patch: { title?: string; scriptIds?: string[] }) =>
    request<Rundown>(`/api/rundowns/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteRundown: (id: string) =>
    request<{ ok: boolean }>(`/api/rundowns/${id}`, { method: 'DELETE' }),

  getSettings: () => request<PublicAppSettings>('/api/settings'),
  updateSettings: (patch: Partial<AppSettings>) =>
    request<PublicAppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
};
