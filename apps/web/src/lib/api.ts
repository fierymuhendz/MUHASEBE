import type { ApiError } from '@muhasebe/shared';

/** Basit fetch sarmalayıcı. Tüm istekler /api altına gider (Vite proxy). */
export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public body: ApiError | undefined,
  ) {
    super(body?.error.message ?? `İstek başarısız (${status})`);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new ApiRequestError(res.status, data as ApiError | undefined);
  return data as T;
}
