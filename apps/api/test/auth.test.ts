import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { girisEpostasi, KULLANICI_ALAN_ADI, kullaniciAdiGoster } from '@muhasebe/shared';
import { createApp } from '../src/app.js';
import { authService } from '../src/modules/auth/auth.service.js';
import { tokenCoz, tokenUret } from '../src/modules/auth/sifre.js';

const app = createApp();
const ADMIN = { eposta: 'admin@muhasebe.local', sifre: '123456' };

async function girisYap(eposta = ADMIN.eposta, sifre = ADMIN.sifre) {
  const res = await request(app).post('/api/auth/giris').send({ eposta, sifre });
  return res;
}

describe('kimlik doğrulama', () => {
  beforeEach(() => authService._sifirla());

  it('varsayılan admin 123456 ile giriş yapar, şifre özeti dönmez', async () => {
    const res = await girisYap('  ADMIN@muhasebe.local ');
    expect(res.status).toBe(200);
    expect(res.body.token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(res.body.kullanici).toMatchObject({ eposta: ADMIN.eposta, rol: 'admin', sifreDegistirilmeli: true });
    expect(JSON.stringify(res.body)).not.toContain('scrypt');
  });

  it('e-postanın @ öncesi kısmıyla (mobil kısa yol) giriş yapılabilir', async () => {
    expect((await girisYap(' Admin ')).status).toBe(200);
    expect((await girisYap('admin@')).status).toBe(401);
  });

  it('e-postasız, kullanıcı adıyla açılan hesap kullanıcı adıyla giriş yapar', async () => {
    const auth = { Authorization: `Bearer ${(await girisYap()).body.token}` };
    const eposta = girisEpostasi('Ayşe');
    expect(eposta).toBe(`ayse@${KULLANICI_ALAN_ADI}`);
    const ekle = await request(app)
      .post('/api/auth/kullanicilar')
      .set(auth)
      .send({ eposta, adSoyad: 'Ayşe Yılmaz', sifre: 'gecici12', rol: 'kullanici' });
    expect(ekle.status).toBe(201);
    expect(kullaniciAdiGoster(ekle.body.eposta)).toBe('ayse');
    expect((await girisYap('ayse', 'gecici12')).status).toBe(200);
    expect((await girisYap('AYŞE', 'gecici12')).status).toBe(200);
    expect((await girisYap('ayse', 'yanlis1')).status).toBe(401);
  });

  it('hatalı şifre ve bilinmeyen kullanıcı 401 döner', async () => {
    expect((await girisYap(ADMIN.eposta, 'yanlis1')).status).toBe(401);
    const res = await girisYap('yok@muhasebe.local', '123456');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('GECERSIZ_GIRIS');
  });

  it('5 hatalı denemeden sonra geçici kilit uygular', async () => {
    for (let i = 0; i < 5; i++) await girisYap(ADMIN.eposta, 'yanlis1');
    const res = await girisYap();
    expect(res.status).toBe(429);
  });

  it('korumalı uçlar token olmadan 401, tokenla erişilir', async () => {
    expect((await request(app).get('/api/auth/ben')).status).toBe(401);
    expect((await request(app).get('/api/cari')).status).toBe(401);
    const { body } = await girisYap();
    const ben = await request(app).get('/api/auth/ben').set('Authorization', `Bearer ${body.token}`);
    expect(ben.status).toBe(200);
    expect(ben.body.eposta).toBe(ADMIN.eposta);
    // Oturumla birlikte henüz yazılmamış modül 501 döner
    const cari = await request(app).get('/api/cari').set('Authorization', `Bearer ${body.token}`);
    expect(cari.status).toBe(501);
  });

  it('bozuk veya süresi dolmuş token reddedilir', async () => {
    const { body } = await girisYap();
    const bozuk = `${body.token.slice(0, -2)}xx`;
    expect((await request(app).get('/api/auth/ben').set('Authorization', `Bearer ${bozuk}`)).status).toBe(401);
    const { token } = tokenUret({ sub: body.kullanici.id, rol: 'admin', ver: 1 }, 'gizli', -10);
    expect(tokenCoz(token, 'gizli')).toBeNull();
  });

  it('şifre değişince eski token geçersiz olur ve yeni şifre çalışır', async () => {
    const { body } = await girisYap();
    const auth = { Authorization: `Bearer ${body.token}` };
    const hatali = await request(app)
      .post('/api/auth/sifre-degistir')
      .set(auth)
      .send({ mevcutSifre: 'yanlis1', yeniSifre: 'YeniSifre!2026' });
    expect(hatali.status).toBe(400);

    const res = await request(app)
      .post('/api/auth/sifre-degistir')
      .set(auth)
      .send({ mevcutSifre: '123456', yeniSifre: 'YeniSifre!2026' });
    expect(res.status).toBe(200);
    expect(res.body.kullanici.sifreDegistirilmeli).toBe(false);
    expect((await request(app).get('/api/auth/ben').set(auth)).status).toBe(401);
    expect((await girisYap(ADMIN.eposta, '123456')).status).toBe(401);
    expect((await girisYap(ADMIN.eposta, 'YeniSifre!2026')).status).toBe(200);
  });

  it('yalnızca admin kullanıcı ekler; eklenen kullanıcı giriş yapabilir ama yönetemez', async () => {
    const { body } = await girisYap();
    const auth = { Authorization: `Bearer ${body.token}` };
    const yeni = { eposta: 'muhasebeci@firma.com', adSoyad: 'Ayşe Yılmaz', sifre: 'gecici12', rol: 'kullanici' };

    const ekle = await request(app).post('/api/auth/kullanicilar').set(auth).send(yeni);
    expect(ekle.status).toBe(201);
    expect(ekle.body.sifreDegistirilmeli).toBe(true);
    expect((await request(app).post('/api/auth/kullanicilar').set(auth).send(yeni)).status).toBe(409);

    const liste = await request(app).get('/api/auth/kullanicilar').set(auth);
    expect(liste.body.total).toBe(2);

    const kullanici = await girisYap(yeni.eposta, yeni.sifre);
    expect(kullanici.status).toBe(200);
    const kAuth = { Authorization: `Bearer ${kullanici.body.token}` };
    expect((await request(app).get('/api/auth/kullanicilar').set(kAuth)).status).toBe(403);

    expect((await request(app).delete(`/api/auth/kullanicilar/${body.kullanici.id}`).set(auth)).status).toBe(400);
    expect((await request(app).delete(`/api/auth/kullanicilar/${ekle.body.id}`).set(auth)).status).toBe(204);
  });

  it('kısa şifreyle kullanıcı eklenemez', async () => {
    const { body } = await girisYap();
    const res = await request(app)
      .post('/api/auth/kullanicilar')
      .set('Authorization', `Bearer ${body.token}`)
      .send({ eposta: 'a@b.com', adSoyad: 'Test Kişi', sifre: '123', rol: 'kullanici' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
