import type { ApiError } from '@muhasebe/shared';
import { tokenOku } from './oturum';

/** Basit fetch sarmalayıcı. Tüm istekler /api altına gider (Vite proxy). Oturum tokenı varsa eklenir. */
export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public body: ApiError | undefined,
  ) {
    super(body?.error.message ?? `İstek başarısız (${status})`);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const token = tokenOku();
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiRequestError(0, {
      error: { code: 'BAGLANTI_YOK', message: 'Sunucuya ulaşılamadı. API çalışıyor mu?' },
    });
  }
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (!res.ok) throw new ApiRequestError(res.status, data as ApiError | undefined);
  return data as T;
}
