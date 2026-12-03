/* Kasa ve banka raporları: hareket dökümleri, bakiyeler, nakit akışı. */
import {
  BANKA_ISLEM_ETIKET,
  BANKA_MASRAF_ETIKET,
  BANKA_MASRAF_HESAP,
  KASA_ISLEM_ETIKET,
  type BankaHareket,
  type BankaIslemTuru,
  type KasaHareket,
  type KasaIslemTuru,
} from '@muhasebe/shared';
import { acikMi } from '../../cek/cekUi';
import { araliktaMi, ayEtiket, aylar, bankaDonem, bosAylariAt, cariEtiket, kasaDonem, type Veri } from '../raporHesap';
import type { Bolum, Deger, Kolon, RaporFiltre, RaporSonuc, Satir } from '../raporModel';

const hareketKolonlari: Kolon[] = [
  { baslik: 'Tarih', tip: 'tarih' },
  { baslik: 'Belge no', ikincil: true },
  { baslik: 'İşlem' },
  { baslik: 'Açıklama / karşı taraf', ikincil: true },
  { baslik: 'Giriş', tip: 'para' },
  { baslik: 'Çıkış', tip: 'para' },
  { baslik: 'Bakiye', tip: 'para' },
];

function sirala<T extends { tarih: string }>(list: T[]) {
  return list
    .map((h, i) => ({ h, i }))
    .sort((a, b) => a.h.tarih.localeCompare(b.h.tarih) || a.i - b.i)
    .map(({ h }) => h);
}

export function kasaHareketRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const kasalar = v.kasalar.filter((k) => !f.kasaId || k.id === f.kasaId);
  const turOzet = new Map<KasaIslemTuru, { giris: number; cikis: number; adet: number }>();
  const bolumler: Bolum[] = kasalar.map((k) => {
    const d = kasaDonem(v, k.id, f);
    let bakiye = d.devir;
    const hs = sirala(v.kasaHareketleri.filter((h) => h.kasaId === k.id && araliktaMi(h.tarih, f)));
    const satirlar: Satir[] = [{ hucreler: ['', '', 'Devreden', '', null, null, d.devir], stil: 'ara' }];
    for (const h of hs) {
      bakiye += h.giris - h.cikis;
      const o = turOzet.get(h.islemTuru) ?? { giris: 0, cikis: 0, adet: 0 };
      o.giris += h.giris;
      o.cikis += h.cikis;
      o.adet++;
      turOzet.set(h.islemTuru, o);
      satirlar.push({ hucreler: [h.tarih, h.belgeNo, KASA_ISLEM_ETIKET[h.islemTuru], kasaKarsi(v, h), h.giris, h.cikis, bakiye], link: h.faturaId ? `/faturalar/${h.faturaId}` : h.cariId ? `/cari/${h.cariId}` : undefined });
    }
    return { baslik: `${k.kod} · ${k.ad}`, kolonlar: hareketKolonlari, satirlar, toplam: ['Dönem toplamı', '', `${hs.length} hareket`, '', d.giris, d.cikis, d.bakiye] };
  });
  const tG = [...turOzet.values()].reduce((t, o) => t + o.giris, 0);
  const tC = [...turOzet.values()].reduce((t, o) => t + o.cikis, 0);
  bolumler.push({
    baslik: 'İşlem türüne göre özet',
    kolonlar: [{ baslik: 'İşlem türü' }, { baslik: 'Adet', tip: 'sayi' }, { baslik: 'Giriş', tip: 'para' }, { baslik: 'Çıkış', tip: 'para' }],
    satirlar: [...turOzet.entries()].map(([t, o]) => ({ hucreler: [KASA_ISLEM_ETIKET[t], o.adet, o.giris, o.cikis] })),
    toplam: ['Toplam', null, tG, tC],
  });
  return { bolumler };
}

function kasaKarsi(v: Veri, h: KasaHareket) {
  if (h.cariId) return `${cariEtiket(v.cariById(h.cariId))}${h.aciklama ? ` · ${h.aciklama}` : ''}`;
  if (h.bankaHesapId) return v.bankaById(h.bankaHesapId)?.ad ?? h.aciklama;
  return h.aciklama;
}

function bankaKarsi(v: Veri, h: BankaHareket) {
  if (h.cariId) return cariEtiket(v.cariById(h.cariId));
  if (h.kasaId) return v.kasaById(h.kasaId)?.ad ?? h.aciklama;
  if (h.karsiBankaHesapId) return v.bankaById(h.karsiBankaHesapId)?.ad ?? h.aciklama;
  if (h.masrafTuru) return `${BANKA_MASRAF_ETIKET[h.masrafTuru]} · ${h.aciklama}`;
  return h.aciklama;
}

export function bankaHareketRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const hesaplar = v.bankaHesaplari.filter((b) => !f.bankaId || b.id === f.bankaId);
  const turOzet = new Map<BankaIslemTuru, { giris: number; cikis: number; adet: number }>();
  const masraf = new Map<string, number>();
  const bolumler: Bolum[] = hesaplar.map((b) => {
    const d = bankaDonem(v, b.id, f);
    let bakiye = d.devir;
    const hs = sirala(v.bankaHareketleri.filter((h) => h.bankaHesapId === b.id && araliktaMi(h.tarih, f)));
    const satirlar: Satir[] = [{ hucreler: ['', '', 'Devreden', '', null, null, d.devir], stil: 'ara' }];
    for (const h of hs) {
      bakiye += h.giris - h.cikis;
      const o = turOzet.get(h.islemTuru) ?? { giris: 0, cikis: 0, adet: 0 };
      o.giris += h.giris;
      o.cikis += h.cikis;
      o.adet++;
      turOzet.set(h.islemTuru, o);
      if (h.masrafTuru) masraf.set(h.masrafTuru, (masraf.get(h.masrafTuru) ?? 0) + h.cikis);
      satirlar.push({ hucreler: [h.tarih, h.belgeNo, BANKA_ISLEM_ETIKET[h.islemTuru], bankaKarsi(v, h), h.giris, h.cikis, bakiye], link: h.cariId ? `/cari/${h.cariId}` : undefined });
    }
    return {
      baslik: `${b.kod} · ${b.ad}`,
      aciklama: b.iban || (b.hesapNo ? `Hesap no ${b.hesapNo}` : undefined),
      kolonlar: hareketKolonlari,
      satirlar,
      toplam: ['Dönem toplamı', '', `${hs.length} hareket`, '', d.giris, d.cikis, d.bakiye],
    };
  });
  const tG = [...turOzet.values()].reduce((t, o) => t + o.giris, 0);
  const tC = [...turOzet.values()].reduce((t, o) => t + o.cikis, 0);
  bolumler.push({
    baslik: 'İşlem türüne göre özet',
    kolonlar: [{ baslik: 'İşlem türü' }, { baslik: 'Adet', tip: 'sayi' }, { baslik: 'Giriş', tip: 'para' }, { baslik: 'Çıkış', tip: 'para' }],
    satirlar: [...turOzet.entries()].map(([t, o]) => ({ hucreler: [BANKA_ISLEM_ETIKET[t], o.adet, o.giris, o.cikis] })),
    toplam: ['Toplam', null, tG, tC],
  });
  const tM = [...masraf.values()].reduce((t, x) => t + x, 0);
  bolumler.push({
    baslik: 'Banka masrafları ve komisyonlar',
    kolonlar: [{ baslik: 'Masraf türü' }, { baslik: 'Gider hesabı', ikincil: true }, { baslik: 'Tutar', tip: 'para' }],
    satirlar: [...masraf.entries()].map(([t, x]) => ({ hucreler: [BANKA_MASRAF_ETIKET[t as keyof typeof BANKA_MASRAF_ETIKET], BANKA_MASRAF_HESAP[t as keyof typeof BANKA_MASRAF_HESAP], x] })),
    toplam: ['Toplam', '', tM],
    bos: 'Dönemde banka masrafı yok.',
  });
  return { bolumler };
}

export function nakitBakiyeRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const satirlar: Satir[] = [];
  const t = { devir: 0, giris: 0, cikis: 0, bakiye: 0 };
  const ekle = (d: typeof t) => {
    t.devir += d.devir;
    t.giris += d.giris;
    t.cikis += d.cikis;
    t.bakiye += d.bakiye;
  };
  let kasaT = 0;
  let bankaT = 0;
  satirlar.push({ hucreler: ['100 Kasa', '', null, null, null, null], stil: 'baslik' });
  for (const k of v.kasalar) {
    const d = kasaDonem(v, k.id, f, true);
    ekle(d);
    kasaT += d.bakiye;
    satirlar.push({ hucreler: [k.kod, k.ad, d.devir, d.giris, d.cikis, d.bakiye], link: '/kasa' });
  }
  satirlar.push({ hucreler: ['102 Bankalar', '', null, null, null, null], stil: 'baslik' });
  for (const b of v.bankaHesaplari) {
    const d = bankaDonem(v, b.id, f, true);
    ekle(d);
    bankaT += d.bakiye;
    satirlar.push({ hucreler: [b.kod, b.ad, d.devir, d.giris, d.cikis, d.bakiye], link: '/banka' });
  }
  return {
    kpiler: [
      { etiket: 'Kasa toplamı', deger: kasaT },
      { etiket: 'Banka toplamı', deger: bankaT },
      { etiket: 'Hazır değerler', deger: kasaT + bankaT, ton: 'pozitif' },
    ],
    bolumler: [
      {
        baslik: 'Kasa ve banka bakiyeleri',
        aciklama: 'Devreden: başlangıç tarihinden önceki bakiye ve dönem içi açılış fişleri. Kasa ↔ banka transferleri ve virmanlar her iki hesapta da görünür; toplam bakiyeyi etkilemez.',
        kolonlar: [{ baslik: 'Kod' }, { baslik: 'Hesap' }, { baslik: 'Devreden', tip: 'para' }, { baslik: 'Giriş', tip: 'para' }, { baslik: 'Çıkış', tip: 'para' }, { baslik: 'Bakiye', tip: 'para' }],
        satirlar,
        toplam: ['Toplam', '', t.devir, t.giris, t.cikis, t.bakiye],
      },
    ],
  };
}

/* ---------------------------- Nakit akışı ---------------------------- */

type Kalem = 'cariTahsilat' | 'perakende' | 'cekTahsilat' | 'cariOdeme' | 'cekOdeme' | 'perakendeIade' | 'masraf';
const GIRIS_KALEM: [Kalem, string][] = [
  ['cariTahsilat', 'Cari tahsilatlar (nakit + havale/EFT)'],
  ['perakende', 'Peşin perakende satışlar'],
  ['cekTahsilat', 'Çek tahsilatları'],
];
const CIKIS_KALEM: [Kalem, string][] = [
  ['cariOdeme', 'Cari ödemeler (nakit + havale/EFT)'],
  ['cekOdeme', 'Çek ödemeleri'],
  ['perakendeIade', 'Perakende satış iadeleri'],
  ['masraf', 'Banka masraf ve komisyonları'],
];

const KASA_KALEM: Partial<Record<KasaIslemTuru, Kalem>> = {
  'cari-tahsilat': 'cariTahsilat',
  'cari-odeme': 'cariOdeme',
  'cek-tahsilat': 'cekTahsilat',
  'cek-odeme': 'cekOdeme',
  'perakende-satis': 'perakende',
  'perakende-iade': 'perakendeIade',
};
const BANKA_KALEM: Partial<Record<BankaIslemTuru, Kalem>> = {
  'gelen-havale': 'cariTahsilat',
  'giden-havale': 'cariOdeme',
  masraf: 'masraf',
};

export function nakitAkisRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const ay = aylar(f.bas, f.bit);
  const tablo = new Map<Kalem, number[]>();
  const yaz = (k: Kalem | undefined, tarih: string, tutar: number) => {
    if (!k) return;
    const i = ay.indexOf(tarih.slice(0, 7));
    if (i < 0) return;
    const r = tablo.get(k) ?? ay.map(() => 0);
    r[i]! += tutar;
    tablo.set(k, r);
  };
  // İç transferler (kasa ↔ banka, virman) ve açılış devirleri nakit akışı değildir.
  for (const h of v.kasaHareketleri) if (araliktaMi(h.tarih, f)) yaz(KASA_KALEM[h.islemTuru], h.tarih, h.giris + h.cikis);
  for (const h of v.bankaHareketleri) if (araliktaMi(h.tarih, f)) yaz(BANKA_KALEM[h.islemTuru], h.tarih, h.giris + h.cikis);

  const sifir = () => ay.map(() => 0);
  const topla = (kalemler: [Kalem, string][]) => {
    const t = sifir();
    for (const [k] of kalemler) (tablo.get(k) ?? sifir()).forEach((x, i) => (t[i]! += x));
    return t;
  };
  const giris = topla(GIRIS_KALEM);
  const cikis = topla(CIKIS_KALEM);
  const net = giris.map((g, i) => g - cikis[i]!);
  // Dönem başı / sonu nakit (kasa + banka) — her ayın başı.
  const acilis = ay.map((a) => {
    let t = 0;
    // Ay içindeki açılış devirleri de dönem başı nakde sayılır.
    const once = (h: { tarih: string; islemTuru: string }) => h.tarih < `${a}-01` || (h.islemTuru === 'devir' && h.tarih.startsWith(a));
    for (const h of v.kasaHareketleri) if (once(h)) t += h.giris - h.cikis;
    for (const h of v.bankaHareketleri) if (once(h)) t += h.giris - h.cikis;
    return t;
  });
  const kapanis = acilis.map((a, i) => a + net[i]!);
  const sum = (r: number[]) => r.reduce((t, x) => t + x, 0);
  const satir = (ad: string, r: number[], stil?: Satir['stil'], toplamDeger: Deger = sum(r)): Satir => ({ hucreler: [ad, ...r, toplamDeger], stil });

  const tumSatirlar: Satir[] = [
    satir('Dönem başı nakit (kasa + banka)', acilis, 'ara', acilis[0] ?? 0),
    { hucreler: ['Nakit girişleri', ...ay.map(() => null), null], stil: 'baslik' },
    ...GIRIS_KALEM.map(([k, ad]) => satir(ad, tablo.get(k) ?? sifir())),
    satir('Toplam giriş', giris, 'ara'),
    { hucreler: ['Nakit çıkışları', ...ay.map(() => null), null], stil: 'baslik' },
    ...CIKIS_KALEM.map(([k, ad]) => satir(ad, tablo.get(k) ?? sifir())),
    satir('Toplam çıkış', cikis, 'ara'),
    satir('Net nakit akışı', net, 'vurgu'),
    satir('Dönem sonu nakit', kapanis, 'ara', kapanis[kapanis.length - 1] ?? 0),
  ];
  const tablo2 = bosAylariAt(ay, ay.map((_, i) => !!(giris[i] || cikis[i])), tumSatirlar);

  // Beklenen akış: açık çeklerin vadelerine göre önümüzdeki aylar.
  const beklenen = new Map<string, { alinan: number; verilen: number }>();
  for (const c of v.cekler) {
    if (!acikMi(c) || c.vadeTarihi <= f.bit) continue;
    const k = c.vadeTarihi.slice(0, 7);
    const o = beklenen.get(k) ?? { alinan: 0, verilen: 0 };
    if (c.durum === 'portfoy') o.alinan += c.tutar;
    else o.verilen += c.tutar;
    beklenen.set(k, o);
  }
  const vadesiGecen = v.cekler.filter((c) => acikMi(c) && c.vadeTarihi <= f.bit);
  const bekSatir: Satir[] = [...beklenen.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, o]) => ({ hucreler: [ayEtiket(k), o.alinan, o.verilen, o.alinan - o.verilen] }));
  const bekT = [...beklenen.values()].reduce((t, o) => ({ alinan: t.alinan + o.alinan, verilen: t.verilen + o.verilen }), { alinan: 0, verilen: 0 });

  return {
    kpiler: [
      { etiket: 'Toplam nakit girişi', deger: sum(giris), ton: 'pozitif' },
      { etiket: 'Toplam nakit çıkışı', deger: sum(cikis), ton: 'negatif' },
      { etiket: 'Net nakit akışı', deger: sum(net), ton: sum(net) >= 0 ? 'pozitif' : 'negatif' },
      { etiket: 'Dönem sonu nakit', deger: kapanis[kapanis.length - 1] ?? 0 },
    ],
    bolumler: [
      {
        baslik: 'Aylık nakit akışı (gerçekleşen)',
        aciklama: 'Kasa ve banka hareketlerinden; kasa ↔ banka transferleri, virmanlar ve açılış devirleri hariç. Hareketsiz aylar gösterilmez.',
        kolonlar: [{ baslik: 'Kalem' }, ...tablo2.aylar.map((a) => ({ baslik: ayEtiket(a), tip: 'para' as const })), { baslik: 'Toplam', tip: 'para' }],
        satirlar: tablo2.satirlar,
      },
      {
        baslik: 'Beklenen çek akışı (vadeye göre)',
        aciklama: `Bitiş tarihinden sonra vadesi gelecek açık çekler. Vadesi gelmiş ama kapanmamış ${vadesiGecen.length} çek bu tabloya dahil değil.`,
        kolonlar: [{ baslik: 'Vade ayı' }, { baslik: 'Tahsil edilecek (alınan)', tip: 'para' }, { baslik: 'Ödenecek (verilen)', tip: 'para' }, { baslik: 'Net', tip: 'para' }],
        satirlar: bekSatir,
        toplam: ['Toplam', bekT.alinan, bekT.verilen, bekT.alinan - bekT.verilen],
        bos: 'İleri vadeli açık çek yok.',
      },
    ],
  };
}
