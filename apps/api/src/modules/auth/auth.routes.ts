import { Router } from 'express';
import type { Paginated, Kullanici } from '@muhasebe/shared';
import { aktifKullanici, requireAdmin, requireAuth } from '../../middleware/auth.js';
import { GirisSchema, KullaniciOlusturSchema, SifreDegistirSchema } from './auth.schema.js';
import { authService } from './auth.service.js';

/**
 * /api/auth
 *  POST /giris            { eposta, sifre } → GirisYanit
 *  GET  /ben              → Kullanici (oturum gerekli)
 *  POST /cikis            → 204 (token istemcide silinir)
 *  POST /sifre-degistir   { mevcutSifre, yeniSifre } → GirisYanit (yeni token)
 *  GET  /kullanicilar     → Paginated<Kullanici> (yönetici)
 *  POST /kullanicilar     KullaniciOlusturIstek → Kullanici (yönetici)
 *  DELETE /kullanicilar/:id → 204 (yönetici)
 */
export const authRouter = Router();

authRouter.post('/giris', async (req, res) => {
  const { eposta, sifre } = GirisSchema.parse(req.body);
  res.json(await authService.giris(eposta, sifre));
});

authRouter.get('/ben', requireAuth, (_req, res) => {
  res.json(aktifKullanici(res));
});

authRouter.post('/cikis', (_req, res) => {
  res.status(204).end();
});

authRouter.post('/sifre-degistir', requireAuth, async (req, res) => {
  const { mevcutSifre, yeniSifre } = SifreDegistirSchema.parse(req.body);
  res.json(await authService.sifreDegistir(aktifKullanici(res).id, mevcutSifre, yeniSifre));
});

authRouter.get('/kullanicilar', requireAuth, requireAdmin, async (_req, res) => {
  const items = await authService.listele();
  const body: Paginated<Kullanici> = { items, total: items.length, page: 1, pageSize: items.length };
  res.json(body);
});

authRouter.post('/kullanicilar', requireAuth, requireAdmin, async (req, res) => {
  const istek = KullaniciOlusturSchema.parse(req.body);
  res.status(201).json(await authService.olustur(istek));
});

authRouter.delete('/kullanicilar/:id', requireAuth, requireAdmin, async (req, res) => {
  await authService.sil(String(req.params.id), aktifKullanici(res).id);
  res.status(204).end();
});
