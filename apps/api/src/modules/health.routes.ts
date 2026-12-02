import { Router } from 'express';
import type { HealthResponse } from '@muhasebe/shared';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const body: HealthResponse = {
    status: 'ok',
    service: 'muhasebe-api',
    version: '0.1.0',
    time: new Date().toISOString(),
  };
  res.json(body);
});
