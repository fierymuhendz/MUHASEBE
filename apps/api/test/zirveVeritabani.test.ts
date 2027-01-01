import { describe, expect, it } from 'vitest';
import type { ZirveDokum } from '@muhasebe/shared';
// Web uygulamasının Zirve veritabanı dökümü çevirisi (saf fonksiyon).
import { zirveDokumPaketi } from '../../web/src/data/zirveVeritabani';
import { zirvePaketiUygula } from '../../web/src/data/zirveAktarim';
import { elleGirilenIslemSayisi, zirveSenkronDurumu } from '../../web/src/data/zirveSenkron';
import { degisikliktenSatir, farkHesapla, satirlariUygula } from '../../web/src/data/satirlar';
import { durumTamamla } from '../../web/src/data/kalicilik';
import { BOS_DURUM } from '../../web/src/data/bosDurum';

const bos = () =>
  ({ cariler: [], hareketler: [], cekler: [], kasalar: [], kasaHareketleri: [], bankaHesaplari: [], bankaHareketleri: [], stoklar: [], stokHareketleri: [], faturalar: [], silinenler: [], belgeler: [], faturaOdemeleri: [], devredenFaturalar: [], devirler: [] }) as never;

// Uydurma kayıtlar; tablo ve sütun yapısı Zirve'deki gibi.
const DOKUM: ZirveDokum = {
  tur: 'zirve-veritabani',
  surum: 1,
  yil: 2025,
  cariler: [
    { REF: 1, CRK: '0001', STA: 'ÖRNEK MÜŞTERİ' },
    { REF: 2, CRK: 'Y.0200', STA: 'PERAKENDE CARİ' },
    { REF: 3, CRK: 'F.001', STA: 'ÖRNEK TEDARİKÇİ' },
  ],
  stoklar: [{ REF: 10, STK: '1001', STA: 'BESİ YEMİ', STB: 'TORBA', KDV: 1 }],
  kasalar: [{ KASAREFNO: 1, KASAKODU: '01', KASAADI: 'MERKEZ KASA' }],
  bankalar: [
    { BANKAREFNO: 3, BANKAKODU: '001', BANKAADI: 'ZİRAAT' },
    { BANKAREFNO: 4, BANKAKODU: '002', BANKAADI: 'VAKIF' },
  ],
  islemler: [
    { REF: 1, TARIH: '2025-01-01', ISLEMTURU: 30, ISLEMAC: 'Açılış Fişi', CARIREF: 1, TUTARB: 500 },
    { REF: 2, TARIH: '2025-01-01', ISLEMTURU: 40, ISLEMAC: 'Açılış Fişi', KASAREF: 1, TUTARB: 1000 },
    { REF: 3, TARIH: '2025-01-01', ISLEMTURU: 50, ISLEMAC: 'Açılış Fişi', BANKAREF: 3, TUTARB: 2000 },
    { REF: 4, TARIH: '2025-01-05', ISLEMTURU: 34, ISLEMAC: 'Tahsilat Fişi', CARIREF: 1, KASAREF: 1, TUTARA: 300 },
    { REF: 5, TARIH: '2025-01-06', ISLEMTURU: 37, ISLEMAC: 'Gönderilen Havale', CARIREF: 3, BANKAREF: 3, TUTARB: 400 },
    { REF: 6, TARIH: '2025-01-07', ISLEMTURU: 51, ISLEMAC: 'Bankaya Yatırılan', KASAREF: 1, BANKAREF: 3, TUTARA: 200 },
    { REF: 7, TARIH: '2025-01-08', ISLEMTURU: 53, ISLEMAC: 'Banka Virman Fişi', BANKAREF: 4, BANKAREF2: 3, TUTARB: 100 },
    // Perakende faturanın kendi tahsilat dekontu: faturayla birlikte yazılır.
    { REF: 8, TARIH: '2025-01-09', ISLEMTURU: 34, ISLEMAC: 'Tahsilat Fişi', CARIREF: 2, KASAREF: 1, TUTARA: 1340, EVRAKP_ID: 'p2' },
  ],
  faturalar: [
    { SIRANO: 1, P_ID: 'p1', TUR: 60, AORS: 'S', EVRAKNO: '0000000001', EVRAKTAR: '2025-01-03', CARIREF: 1, GENELTOPLAM: 1010 },
    { SIRANO: 2, P_ID: 'p2', TUR: 67, AORS: 'S', EVRAKNO: '0000000002', EVRAKTAR: '2025-01-09', CARIREF: 2, KASAKODU: 1, GENELTOPLAM: 1340 },
  ],
  faturaSatirlari: [
    { P_ID: 'p1', STOKREF: 10, STK: '1001', MIKTAR: 2, BRFTL: 500, TUTARTL: 1000, KDVY: 1, KDVTL: 10 },
    { P_ID: 'p2', STOKREF: 10, STK: '1001', MIKTAR: 2, BRFTL: 670, TUTARTL: 1340 },
  ],
  stokFisleri: [{ TUR: 1, TURAC: 'Açılış Fişi', TARIH: '2025-01-01', STOKREF: 10, MIKTAR: 10, BRFTL: 400, TUTARTL: 4000 }],
  cekBordrolari: [
    { BRDNO: 1, BRDTUR: 100, BRDTAR: '2025-01-10', CARIREF: 1, TUTAR: 700 },
    // Önceki yılın bordrosu: açılış bakiyesinde, yeniden yazılmaz.
    { BRDNO: 9, BRDTUR: 100, BRDTAR: '2024-12-20', CARIREF: 1, TUTAR: 999 },
  ],
  cekHareketleri: [
    { REF: 1, PRTFYNO: 50, TUR: 3, DURUM: 1, BORDRONO: 1, BRDTUR: 100, TUTAR: 700, VADE: '2025-03-01', DEVIR: 'H', DDTARIHI: '2025-01-10', CARIREF: 1 },
    { REF: 2, PRTFYNO: 50, TUR: 3, DURUM: 3, BORDRONO: 0, BRDTUR: 106, TUTAR: 700, VADE: '2025-03-01', DEVIR: 'H', DDTARIHI: '2025-03-01', BRDKASAREFNO: 1 },
  ],
};

describe('Zirve veritabanı dökümü', () => {
  const o = zirveDokumPaketi(bos(), DOKUM, '2025-12-31T00:00:00.000Z');
  const s = zirvePaketiUygula(bos(), o.paket);
  const bakiye = (ad: string) => o.bakiyeler.find((b) => b.ad.startsWith(ad))!.tutar;

  it('kasa, banka ve cari bakiyelerini Zirve fişlerinden kurar', () => {
    // Kasa: 1000 açılış + 300 tahsilat − 200 bankaya + 1340 perakende + 700 çek tahsili.
    expect(bakiye('Kasa')).toBe(314000);
    // Ziraat: 2000 açılış − 400 havale + 200 yatırılan − 100 virman; Vakıf: +100.
    expect(bakiye('Banka: ZİRAAT')).toBe(170000);
    expect(bakiye('Banka: VAKIF')).toBe(10000);
    // Cari: 500 + 1010 fatura − 300 tahsilat + 400 gönderilen havale (cari borçlanır) − 700 çek; perakende fatura ve tahsilatı kapanır.
    expect(bakiye('Cari')).toBe(91000);
    expect(o.uyarilar).toEqual([]);
  });

  it('perakende peşin faturayı kasaya tek işlem olarak bağlar, dekontu ayrıca yazmaz', () => {
    const f = s.faturalar.find((x) => x.tur === 'perakende-satis-faturasi')!;
    expect(f.kasaId).toBe('zk_01');
    expect(s.kasaHareketleri.filter((k) => k.islemId === f.islemId).map((k) => [k.islemTuru, k.giris])).toEqual([['perakende-satis', 134000]]);
    expect(s.hareketler.filter((h) => h.islemId === f.islemId).map((h) => h.islemTuru)).toEqual(['perakende-satis-faturasi', 'tahsilat']);
  });

  it('çeki bordrosuna ve kasadaki tahsiline bağlar', () => {
    const c = s.cekler.find((x) => x.id === 'zcek_m_50')!;
    expect(c.durum).toBe('tahsil');
    expect(s.hareketler.find((h) => h.islemId === c.girisIslemId)?.alacak).toBe(70000);
    expect(s.kasaHareketleri.find((k) => k.cekId === c.id)?.islemTuru).toBe('cek-tahsilat');
  });

  it('fatura satırlarını, KDV ve stok hareketlerini yazar', () => {
    const f = s.faturalar.find((x) => x.tur === 'satis-faturasi')!;
    expect(f.toplam.genelToplam).toBe(101000);
    expect(f.toplam.kdvToplam).toBe(1000);
    expect(s.stokHareketleri.map((h) => [h.hareketTuru, h.miktar])).toEqual([
      ['satis', 2],
      ['satis', 2],
      ['devir', 10],
    ]);
  });
});

describe('Zirve veritabanı dökümü: diğer fiş türleri', () => {
  const d: ZirveDokum = {
    ...DOKUM,
    islemler: [
      { REF: 1, TARIH: '2025-01-01', ISLEMTURU: 40, ISLEMAC: 'Açılış Fişi', KASAREF: 1, TUTARB: 1000 },
      { REF: 2, TARIH: '2025-01-02', ISLEMTURU: 41, ISLEMAC: 'Kasa Tahsil Fişi', KASAREF: 1, TUTARB: 50 },
      { REF: 3, TARIH: '2025-01-02', ISLEMTURU: 42, ISLEMAC: 'Kasa Ödeme Fişi', KASAREF: 1, TUTARA: 300 },
      { REF: 4, TARIH: '2025-01-03', ISLEMTURU: 33, ISLEMAC: 'Cari Virman Fişi', CARIREF: 1, CARIREF2: 3, TUTARA: 250 },
      { REF: 5, TARIH: '2025-01-04', ISLEMTURU: 38, ISLEMAC: 'Tahsilat Makbuzu', CARIREF: 1, TUTARA: 100 },
      { REF: 6, TARIH: '2025-01-05', ISLEMTURU: 54, ISLEMAC: 'Banka Döviz Fişi', BANKAREF: 3, BANKAREF2: 4, TUTARA: 700 },
      // Zirve'de boş kalmış kayıt: uyarı vermeden atlanır.
      { REF: 7, TUTARB: 0, TUTARA: 0 } as ZirveDokum['islemler'][number],
    ],
    faturalar: [],
    faturaSatirlari: [],
    cekBordrolari: [],
    cekHareketleri: [],
  };
  const o = zirveDokumPaketi(bos(), d, '2025-12-31T00:00:00.000Z');
  const s = zirvePaketiUygula(bos(), o.paket);
  const cari = (kod: string) => s.hareketler.filter((h) => h.cariId === `zc_${kod}`).reduce((t, h) => t + h.borc - h.alacak, 0);

  it('kasa tahsil/ödeme, cari virman, tahsilat makbuzu ve döviz fişini tanır', () => {
    expect(o.uyarilar).toEqual([]);
    expect(s.kasaHareketleri.reduce((t, k) => t + k.giris - k.cikis, 0)).toBe(75000);
    // Virman: 0001 alacaklanır, F.001 borçlanır; makbuz 0001'i alacaklandırır.
    expect(cari('0001')).toBe(-35000);
    expect(cari('F.001')).toBe(25000);
    const banka = (ad: string) => o.bakiyeler.find((b) => b.ad.startsWith(ad))!.tutar;
    expect(banka('Banka: ZİRAAT')).toBe(-70000);
    expect(banka('Banka: VAKIF')).toBe(70000);
  });
});

describe('Zirve otomatik aktarımı (zirveSenkronDurumu)', () => {
  // Sunucudaki hali taklit eder: yazılan değişiklikler satır olarak okunup depo kurulur.
  const sunucudan = (s: never) => {
    const { degisiklikler } = farkHesapla(undefined, undefined, s);
    const taban = satirlariUygula(undefined, undefined, degisiklikler.map(degisikliktenSatir));
    return { taban, ekran: durumTamamla(BOS_DURUM, taban.veri as never) };
  };

  it('aynı döküm tekrar uygulanınca hiçbir kayıt değişmez (zaman damgası dahil)', () => {
    const ilk = zirveSenkronDurumu(bos(), DOKUM, '2025-03-01T08:00:00Z').veri;
    const { taban, ekran } = sunucudan(ilk as never);
    const ikinci = zirveSenkronDurumu(ekran, DOKUM, '2025-03-02T09:00:00Z').veri;
    expect(farkHesapla(taban.veri, taban.siralar, ikinci).degisiklikler).toEqual([]);
  });

  it('Zirve\'de silinen fiş yalnızca kendi kayıtlarını değiştirir; diğer kimlikler ve sıralar korunur', () => {
    const ilk = zirveSenkronDurumu(bos(), DOKUM, '2025-03-01T08:00:00Z').veri;
    const { taban, ekran } = sunucudan(ilk as never);
    const yeni = { ...DOKUM, islemler: DOKUM.islemler.filter((i) => i.REF !== 4) };
    const sonra = zirveSenkronDurumu(ekran, yeni, '2025-03-02T09:00:00Z').veri;
    const { degisiklikler } = farkHesapla(taban.veri, taban.siralar, sonra);
    // Tahsilat fişi: cari satırı + kasa satırı silinir; başka kayıt yeniden yazılmaz.
    expect(degisiklikler.filter((d) => d.v === null).map((d) => d.t).sort()).toEqual(['cari_hareketleri', 'kasa_hareketleri']);
    expect(degisiklikler.filter((d) => d.v !== null && !d.id.startsWith('zo_'))).toEqual([]);
  });

  it('sitede elle girilen kayıtlara dokunmaz', () => {
    const ilk = zirveSenkronDurumu(bos(), DOKUM, '2025-03-01T08:00:00Z').veri;
    const elle = { id: 'elle-1', islemId: 'elle-1', cariId: 'zc_0001', tarih: '2025-02-01', belgeNo: 'X', islemTuru: 'dekont-borc', aciklama: 'elle', borc: 5, alacak: 0 };
    const sonra = zirveSenkronDurumu({ ...ilk, hareketler: [...ilk.hareketler, elle] } as never, DOKUM).veri;
    expect(sonra.hareketler.some((h) => h.id === 'elle-1')).toBe(true);
  });

  it('Zirve\'de tek fişi ya da kartı silinen carinin kayıtları sitede kalmaz', () => {
    const ilk = zirveSenkronDurumu(bos(), DOKUM, '2025-03-01T08:00:00Z').veri;
    expect(ilk.hareketler.some((h) => h.cariId === 'zc_F.001')).toBe(true);
    // F.001'in tek fişi (REF 5) silindi, kartı duruyor.
    const fisSiz = { ...DOKUM, islemler: DOKUM.islemler.filter((i) => i.REF !== 5) };
    const a = zirveSenkronDurumu(ilk, fisSiz).veri;
    expect(a.hareketler.some((h) => h.cariId === 'zc_F.001')).toBe(false);
    expect(a.cariler.some((c) => c.id === 'zc_F.001')).toBe(true);
    // Kart da silindi.
    const kartSiz = { ...fisSiz, cariler: DOKUM.cariler.filter((c) => c.CRK !== 'F.001') };
    expect(zirveSenkronDurumu(ilk, kartSiz).veri.cariler.some((c) => c.id === 'zc_F.001')).toBe(false);
    // Elle girilen kayıt karta bağlıysa kart kalır.
    const elle = { id: 'e1', islemId: 'e1', cariId: 'zc_F.001', tarih: '2025-02-01', belgeNo: 'X', islemTuru: 'dekont-borc', aciklama: '', borc: 5, alacak: 0 };
    const b = zirveSenkronDurumu({ ...ilk, hareketler: [...ilk.hareketler, elle] } as never, kartSiz).veri;
    expect(b.cariler.some((c) => c.id === 'zc_F.001')).toBe(true);
    expect(elleGirilenIslemSayisi(b)).toBe(1);
    expect(elleGirilenIslemSayisi(ilk)).toBe(0);
  });
});
