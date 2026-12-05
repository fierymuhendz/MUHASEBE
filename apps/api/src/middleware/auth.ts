import type { RequestHandler, Response } from 'express';
import type { Kullanici } from '@muhasebe/shared';
import { authService } from '../modules/auth/auth.service.js';
import { HttpError } from './error.js';

/** `Authorization: Bearer <token>` başlığını doğrular, kullanıcıyı `res.locals.kullanici`ya yazar. */
export const requireAuth: RequestHandler = async (req, res, next) => {
  const baslik = req.get('authorization') ?? '';
  const token = baslik.startsWith('Bearer ') ? baslik.slice(7).trim() : '';
  const kullanici = token ? await authService.tokenKullanici(token) : null;
  if (!kullanici) {
    next(new HttpError(401, 'OTURUM_GEREKLI', 'Bu işlem için giriş yapmalısınız'));
    return;
  }
  res.locals.kullanici = kullanici;
  next();
};

export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (aktifKullanici(res).rol !== 'admin') {
    next(new HttpError(403, 'YETKI_YOK', 'Bu işlem için yönetici yetkisi gerekli'));
    return;
  }
  next();
};

export function aktifKullanici(res: Response): Kullanici {
  return res.locals.kullanici as Kullanici;
}
