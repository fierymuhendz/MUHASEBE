import { Router } from 'express';
import { HttpError } from '../middleware/error.js';

/**
 * Henüz geliştirilmemiş modüller için yer tutucu router.
 * Backend aşamasında her modül kendi `*.routes.ts`, `*.service.ts` ve
 * `*.schema.ts` dosyalarıyla bu yer tutucunun yerini alacak.
 */
export function placeholderRouter(moduleName: string): Router {
  const router = Router();
  router.all('/{*rest}', () => {
    throw new HttpError(501, 'NOT_IMPLEMENTED', `"${moduleName}" modülü henüz geliştirilmedi`);
  });
  return router;
}
