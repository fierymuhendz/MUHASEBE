import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { placeholderRouter } from './placeholder.js';

/** Uygulamanın iş modülleri. Her biri /api/<yol> altında yayınlanır. */
export const MODULES = [
  { path: 'auth', name: 'Kimlik doğrulama' },
  { path: 'cari', name: 'Cari hesaplar' },
  { path: 'faturalar', name: 'Faturalar' },
  { path: 'kasa-banka', name: 'Kasa ve banka' },
  { path: 'cek', name: 'Çekler' },
  { path: 'stok', name: 'Stok' },
  { path: 'hesap-plani', name: 'Hesap planı' },
  { path: 'yevmiye', name: 'Yevmiye fişleri' },
  { path: 'raporlar', name: 'Raporlar' },
  { path: 'ayarlar', name: 'Ayarlar' },
] as const;

export function apiRouter(): Router {
  const router = Router();
  router.use('/health', healthRouter);
  for (const m of MODULES) {
    router.use(`/${m.path}`, placeholderRouter(m.name));
  }
  return router;
}
