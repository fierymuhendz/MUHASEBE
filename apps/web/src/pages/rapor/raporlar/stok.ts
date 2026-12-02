/* Stok raporları: envanter, miktar özeti, hareket dökümü, kârlılık, kritik stok. */
import { STOK_HAREKET_ETIKET, STOK_HAREKET_YON, STOK_TDHP, STOK_TUR_ETIKET, type StokKart } from '@muhasebe/shared';
import { araliktaMi, cariEtiket, stokDonemKar, stokTarihte, yuzde, yuzdeMetin, type Veri } from '../raporHesap';
import type { RaporFiltre, RaporSonuc, Satir } from '../raporModel';

const kodSirasi = (a: StokKart, b: StokKart) => a.kod.localeCompare(b.kod, 'tr-TR', { numeric: true });

export function filtreliStoklar(v: Veri, f: RaporFiltre, hizmetDahil = false) {
  return v.stoklar
    .filter((s) => (hizmetDahil || s.tur !== 'hizmet') && (!f.stokTur || s.tur === f.stokTur) && (!f.stokId || s.id === f.stokId))
    .sort(kodSirasi);
}

export function stokEnvanterRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const satirlar: Satir[] = [];
  const turT = new Map<string, { deger: number; satisDeger: number; adet: number }>();
  let tDeger = 0;
  let tSatis = 0;
  let eksi = 0;
  for (const s of filtreliStoklar(v, f)) {
    const o = stokTarihte(v, s.id, f.bit).ozet;
    if (f.sadeceBakiyeli && !o.kalan) continue;
    const satisDeger = Math.round(Math.max(o.kalan, 0) * s.satisFiyati);
    tDeger += o.deger;
    tSatis += satisDeger;
    if (o.kalan < 0) eksi++;
    const k = `${STOK_TDHP[s.tur]} ${STOK_TUR_ETIKET[s.tur]}`;
    const t = turT.get(k) ?? { deger: 0, satisDeger: 0, adet: 0 };
    t.deger += o.deger;
    t.satisDeger += satisDeger;
    t.adet++;
    turT.set(k, t);
    satirlar.push({
      hucreler: [s.kod, s.ad, s.grup ?? '', s.birim, o.kalan, o.ortalamaMaliyet, o.deger, s.satisFiyati, satisDeger],
      link: `/stok/${s.id}`,
      stil: o.kalan < 0 ? 'uyari' : undefined,
    });
  }
  return {
    kpiler: [
      { etiket: 'Stok değeri (maliyet)', deger: tDeger },
      { etiket: 'Satış fiyatıyla değer', deger: tSatis, ipucu: 'Liste satış fiyatı, KDV hariç' },
      { etiket: 'Potansiyel brüt kâr', deger: tSatis - tDeger, ton: 'pozitif' },
      { etiket: 'Eksi stoktaki kart', deger: `${eksi} kart`, ton: eksi ? 'negatif' : 'notr' },
    ],
    bolumler: [
      {
        baslik: 'Envanter listesi',
        aciklama: 'Bitiş tarihi itibarıyla kalan miktar ve hareketli ağırlıklı ortalama maliyetle stok değeri (hizmetler hariç).',
        kolonlar: [
          { baslik: 'Kod' },
          { baslik: 'Stok' },
          { baslik: 'Grup', ikincil: true },
          { baslik: 'Birim', ikincil: true },
          { baslik: 'Kalan', tip: 'miktar' },
          { baslik: 'Ort. maliyet', tip: 'para', ikincil: true },
          { baslik: 'Stok değeri', tip: 'para' },
          { baslik: 'Satış fiyatı', tip: 'para', ikincil: true },
          { baslik: 'Satış değeri', tip: 'para', ikincil: true },
        ],
        satirlar,
        toplam: ['Toplam', `${satirlar.length} kart`, '', '', null, null, tDeger, null, tSatis],
      },
      {
        baslik: 'Stok hesabına göre (TDHP)',
        kolonlar: [{ baslik: 'Hesap' }, { baslik: 'Kart', tip: 'sayi' }, { baslik: 'Maliyet değeri', tip: 'para' }, { baslik: 'Satış değeri', tip: 'para' }],
        satirlar: [...turT.entries()].map(([k, t]) => ({ hucreler: [k, t.adet, t.deger, t.satisDeger] })),
        toplam: ['Toplam', satirlar.length, tDeger, tSatis],
      },
    ],
  };
}

export function stokMiktarOzetiRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const satirlar: Satir[] = [];
  let tGirisTutar = 0;
  let tCikisTutar = 0;
  let tDeger = 0;
  for (const s of filtreliStoklar(v, f)) {
    const { satirlar: rs, ozet } = stokTarihte(v, s.id, f.bit);
    const once = rs.filter((r) => r.tarih < f.bas);
    const devir = once.length ? once[once.length - 1]!.kalan : 0;
    let giris = 0;
    let cikis = 0;
    let girisTutar = 0;
    let cikisTutar = 0;
    for (const r of rs) {
      if (r.tarih < f.bas) continue;
      giris += r.giris;
      cikis += r.cikis;
      if (r.maliyetEtkisi > 0) girisTutar += r.maliyetEtkisi;
      else cikisTutar -= r.maliyetEtkisi;
    }
    if (f.sadeceBakiyeli && !devir && !giris && !cikis) continue;
    tGirisTutar += girisTutar;
    tCikisTutar += cikisTutar;
    tDeger += ozet.deger;
    satirlar.push({ hucreler: [s.kod, s.ad, s.birim, devir, giris, cikis, ozet.kalan, girisTutar, cikisTutar, ozet.deger], link: `/stok/${s.id}` });
  }
  return {
    bolumler: [
      {
        baslik: 'Stok giriş-çıkış (miktar ve maliyet) özeti',
        aciklama: 'Devir: başlangıç tarihindeki kalan. Giriş/çıkış tutarları maliyet etkisidir (satışlar ortalama maliyetle).',
        kolonlar: [
          { baslik: 'Kod' },
          { baslik: 'Stok' },
          { baslik: 'Birim', ikincil: true },
          { baslik: 'Devir', tip: 'miktar' },
          { baslik: 'Giriş', tip: 'miktar' },
          { baslik: 'Çıkış', tip: 'miktar' },
          { baslik: 'Kalan', tip: 'miktar' },
          { baslik: 'Giriş maliyeti', tip: 'para', ikincil: true },
          { baslik: 'Çıkış maliyeti', tip: 'para', ikincil: true },
          { baslik: 'Kalan değer', tip: 'para' },
        ],
        satirlar,
        toplam: ['Toplam', `${satirlar.length} kart`, '', null, null, null, null, tGirisTutar, tCikisTutar, tDeger],
      },
    ],
  };
}

export function stokHareketRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const stokIds = new Set(filtreliStoklar(v, f).map((s) => s.id));
  const hs = v.stokHareketleri
    .filter((h) => stokIds.has(h.stokId) && araliktaMi(h.tarih, f) && (!f.cariId || h.cariId === f.cariId))
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || a.belgeNo.localeCompare(b.belgeNo, 'tr-TR', { numeric: true }));
  const turOzet = new Map<string, { adet: number; tutar: number }>();
  let tGiris = 0;
  let tCikis = 0;
  const satirlar: Satir[] = hs.map((h) => {
    const s = v.stokById(h.stokId);
    const giris = STOK_HAREKET_YON[h.hareketTuru] === 'giris';
    if (giris) tGiris += h.tutar;
    else tCikis += h.tutar;
    const o = turOzet.get(h.hareketTuru) ?? { adet: 0, tutar: 0 };
    o.adet++;
    o.tutar += h.tutar;
    turOzet.set(h.hareketTuru, o);
    const fatura = v.faturaOfIslem(h.islemId);
    return {
      hucreler: [h.tarih, h.belgeNo, s ? `${s.kod} · ${s.ad}` : '—', STOK_HAREKET_ETIKET[h.hareketTuru], h.cariId ? cariEtiket(v.cariById(h.cariId)) : '', giris ? h.miktar : null, giris ? null : h.miktar, h.birimFiyat, h.tutar],
      link: fatura ? `/faturalar/${fatura.id}` : s ? `/stok/${s.id}` : undefined,
    };
  });
  return {
    kpiler: [
      { etiket: 'Hareket sayısı', deger: `${hs.length}` },
      { etiket: 'Giriş belge tutarı', deger: tGiris, ipucu: 'KDV hariç' },
      { etiket: 'Çıkış belge tutarı', deger: tCikis, ipucu: 'KDV hariç' },
    ],
    bolumler: [
      {
        baslik: 'Stok hareket dökümü',
        kolonlar: [
          { baslik: 'Tarih', tip: 'tarih' },
          { baslik: 'Belge no', ikincil: true },
          { baslik: 'Stok' },
          { baslik: 'Hareket' },
          { baslik: 'Cari', ikincil: true },
          { baslik: 'Giriş', tip: 'miktar' },
          { baslik: 'Çıkış', tip: 'miktar' },
          { baslik: 'Birim fiyat', tip: 'para', ikincil: true },
          { baslik: 'Tutar', tip: 'para' },
        ],
        satirlar,
        bos: 'Dönemde stok hareketi yok.',
      },
      {
        baslik: 'Hareket türüne göre özet',
        kolonlar: [{ baslik: 'Hareket türü' }, { baslik: 'Adet', tip: 'sayi' }, { baslik: 'Belge tutarı', tip: 'para' }],
        satirlar: [...turOzet.entries()].map(([t, o]) => ({ hucreler: [STOK_HAREKET_ETIKET[t as keyof typeof STOK_HAREKET_ETIKET], o.adet, o.tutar] })),
      },
    ],
  };
}

export function stokKarlilikRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const satirlar: Satir[] = [];
  let tSatis = 0;
  let tSmm = 0;
  for (const s of filtreliStoklar(v, f, true)) {
    const k = stokDonemKar(v, s, f);
    if (!k.satisMiktar && !k.netSatis) continue;
    tSatis += k.netSatis;
    tSmm += k.smm;
    satirlar.push({
      hucreler: [s.kod, s.ad, STOK_TUR_ETIKET[s.tur], k.satisMiktar, k.netSatis, k.smm, k.kar, yuzde(k.kar, k.netSatis)],
      link: `/stok/${s.id}`,
    });
  }
  satirlar.sort((a, b) => (b.hucreler[6] as number) - (a.hucreler[6] as number));
  return {
    kpiler: [
      { etiket: 'Net satış (KDV hariç)', deger: tSatis },
      { etiket: 'Satılan malın maliyeti', deger: tSmm },
      { etiket: 'Brüt kâr', deger: tSatis - tSmm, ton: tSatis >= tSmm ? 'pozitif' : 'negatif' },
      { etiket: 'Brüt kâr marjı', deger: yuzdeMetin(yuzde(tSatis - tSmm, tSatis)) },
    ],
    bolumler: [
      {
        baslik: 'Ürün bazında kârlılık',
        aciklama: 'Net satış: satış − satış iadesi (belge tutarı). Maliyet: hareketli ağırlıklı ortalama. Hizmetlerin maliyeti takip edilmez.',
        kolonlar: [
          { baslik: 'Kod', ikincil: true },
          { baslik: 'Stok / hizmet' },
          { baslik: 'Tür', ikincil: true },
          { baslik: 'Net satılan', tip: 'miktar' },
          { baslik: 'Net satış', tip: 'para' },
          { baslik: 'Maliyet', tip: 'para' },
          { baslik: 'Brüt kâr', tip: 'para' },
          { baslik: 'Marj', tip: 'yuzde' },
        ],
        satirlar,
        toplam: ['Toplam', `${satirlar.length} kalem`, '', null, tSatis, tSmm, tSatis - tSmm, yuzde(tSatis - tSmm, tSatis)],
        bos: 'Dönemde satış yok.',
      },
    ],
  };
}

export function kritikStokRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const satirlar: Satir[] = [];
  let tTutar = 0;
  for (const s of filtreliStoklar(v, f)) {
    if (s.kritikSeviye == null) continue;
    const kalan = stokTarihte(v, s.id, f.bit).ozet.kalan;
    if (kalan >= s.kritikSeviye) continue;
    // Öneri: kritik seviyenin iki katına tamamla.
    const oneri = Math.max(s.kritikSeviye * 2 - kalan, 0);
    const tutar = Math.round(oneri * s.alisFiyati);
    tTutar += tutar;
    satirlar.push({ hucreler: [s.kod, s.ad, s.birim, kalan, s.kritikSeviye, s.kritikSeviye - kalan, oneri, tutar], link: `/stok/${s.id}`, stil: kalan <= 0 ? 'uyari' : undefined });
  }
  return {
    kpiler: [
      { etiket: 'Kritik seviyenin altında', deger: `${satirlar.length} kart`, ton: satirlar.length ? 'uyari' : 'pozitif' },
      { etiket: 'Tahmini sipariş tutarı', deger: tTutar, ipucu: 'Liste alış fiyatıyla, KDV hariç' },
    ],
    bolumler: [
      {
        baslik: 'Kritik stok listesi',
        aciklama: 'Önerilen sipariş, stoğu kritik seviyenin iki katına tamamlayacak miktardır.',
        kolonlar: [
          { baslik: 'Kod', ikincil: true },
          { baslik: 'Stok' },
          { baslik: 'Birim', ikincil: true },
          { baslik: 'Kalan', tip: 'miktar' },
          { baslik: 'Kritik seviye', tip: 'miktar' },
          { baslik: 'Eksik', tip: 'miktar' },
          { baslik: 'Önerilen sipariş', tip: 'miktar', ikincil: true },
          { baslik: 'Tahmini tutar', tip: 'para' },
        ],
        satirlar,
        toplam: ['Toplam', `${satirlar.length} kart`, '', null, null, null, null, tTutar],
        bos: 'Kritik seviyenin altında stok yok.',
      },
    ],
  };
}
