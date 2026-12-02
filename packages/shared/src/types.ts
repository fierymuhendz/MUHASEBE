/** API ile frontend arasında paylaşılan temel tipler. */
export interface HealthResponse {
  status: 'ok';
  service: string;
  version: string;
  time: string;
}

export interface ApiError {
  error: { code: string; message: string; details?: unknown };
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
