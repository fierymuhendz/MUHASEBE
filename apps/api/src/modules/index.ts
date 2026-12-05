import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { authRouter } from './auth/auth.routes.js';
import { healthRouter } from './health.routes.js';
import { placeholderRouter } from './placeholder.js';

/** Uygulamanın iş modülleri. Her biri /api/<yol> altında yayınlanır ve oturum gerektirir. */
export const MODULES = [
  { path: 'cari', name: 'Cari hesaplar' },
  { path: 'faturalar', name: 'Faturalar' },
  { path: 'kasa-banka', name: 'Kasa ve banka' },
  { path: 'cek', name: 'Çekler' },
  { path: 'stok', name: 'Stok' },
  /** İşlem belgeleri (fatura/irsaliye görüntüsü, dekont…). Uç tanımları: packages/shared/src/belge.ts */
  { path: 'belgeler', name: 'Belgeler' },
  { path: 'hesap-plani', name: 'Hesap planı' },
  { path: 'yevmiye', name: 'Yevmiye fişleri' },
  { path: 'raporlar', name: 'Raporlar' },
  { path: 'ayarlar', name: 'Ayarlar' },
] as const;

export function apiRouter(): Router {
  const router = Router();
  // Herkese açık uçlar
  router.use('/health', healthRouter);
  router.use('/auth', authRouter);
  // İş modülleri: geçerli token olmadan erişilemez
  for (const m of MODULES) {
    router.use(`/${m.path}`, requireAuth, placeholderRouter(m.name));
  }
  return router;
}
