import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('API iskeleti', () => {
  const app = createApp();

  it('GET /api/health çalışıyor', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('geliştirilmemiş modüller 501 döner', async () => {
    const res = await request(app).get('/api/faturalar');
    expect(res.status).toBe(501);
    expect(res.body.error.code).toBe('NOT_IMPLEMENTED');
  });

  it('bilinmeyen yollar 404 döner', async () => {
    const res = await request(app).get('/api/yok-boyle-bir-sey');
    expect(res.status).toBe(404);
  });
});
