/**
 * Zirve Finansman raporlarını okuma (içe aktarma).
 *
 * Desteklenen raporlar (PDF olarak alınır; satırlar `apps/web/src/lib/pdfMetin.ts` ile çıkarılır):
 *  - "Detaylı Cari Durum Raporu" (Cari Hesap Ekstresi): her carinin açılış fişi (önceki yıldan devir),
 *    faturaları (stok satırlarıyla), tahsilat/ödeme fişleri, havaleler, dekontlar ve çekleri.
 *  - "Cari Hesap Listesi": cari kart bilgileri (kod, ad, vergi dairesi/no, telefon).
 *
 * Bu dosya yalnızca okur; depoya yazma `apps/web/src/data/zirveAktarim.ts` içindedir.
 * Tutarlar kuruş, tarihler ISO `YYYY-MM-DD`.
 */

/** PDF'ten çıkarılan tek satır: birleşik metin ve (sütunlu raporlar için) parçaların x konumları. */
export interface ZirveSatir {
  metin: string;
  parcalar?: { x: number; w: number; s: string }[];
}

/** Zirve'deki evrak türleri (ekstrede görünen adlarıyla). */
export const ZIRVE_EVRAK_TURLERI = [
  'Açılış Fişi',
  'Satış Faturası',
  'Alış Faturası',
  'Satış İade Faturası',
  'Alış İade Faturası',
  'Perakende Satış Faturası',
  'Müstahsil Makbuzu',
  'Tahsilat Fişi',
  'Ödeme Fişi',
  'Gelen Havale',
  'Gönderilen Havale',
  'Borç Dekontu',
  'Alacak Dekontu',
  'Çek-Senet Girişi',
  'Çek-Senet Çıkışı',
  'Virman Fişi',
  'Kur Farkı Fişi',
] as const;

export interface ZirveKalem {
  stokKodu: string;
  stokAdi: string;
  miktar: number;
  birim: string;
  /** Kuruş (KDV hariç). */
  birimFiyat: number;
  /** Kuruş (tutar olarak indirim). */
  indirim: number;
  /** Kuruş (tutar olarak KDV). */
  kdv: number;
  /** Kuruş: satır tutarı (Zirve'nin yazdığı). */
  tutar: number;
}

export interface ZirveHareket {
  tarih: string;
  evrakNo: string;
  /** Zirve'deki evrak türü (bilinmeyen türler de olduğu gibi gelir). */
  evrakTuru: string;
  aciklama: string;
  /** Kuruş; bakiye farkından bulunur (biri sıfırdır). */
  borc: number;
  alacak: number;
  /** Bu satırdan sonraki bakiye (kuruş, + borçlu / − alacaklı). */
  bakiye: number;
  vadeTarihi?: string;
  kalemler: ZirveKalem[];
  /** Çek-senet giriş/çıkışında evrakın altındaki çek satırları. */
  cekler: ZirveCek[];
}

export interface ZirveCek {
  portfoyNo: string;
  vadeTarihi: string;
  /** Zirve'deki tür: "Müş.Çeki", "Çekimiz", "Müş.Senedi"… */
  tur: string;
  /** Kuruş. */
  tutar: number;
  /** Borçlu (keşideci) adı. */
  borclu: string;
}

export interface ZirveCariEkstre {
  kod: string;
  ad: string;
  hareketler: ZirveHareket[];
  /** Raporun "Toplam Tutarlar" satırındaki sayılar (kuruş); doğrulama için. */
  toplamlar?: number[];
}

export interface ZirveEkstreSonuc {
  firma?: string;
  cariler: ZirveCariEkstre[];
  /** Okunamayan ya da tutarsız satırlar (kullanıcıya gösterilir). */
  uyarilar: string[];
}

export interface ZirveCariBilgi {
  kod: string;
  ad: string;
  vergiDairesi?: string;
  vergiNo?: string;
  telefon?: string;
  ozelKod1?: string;
  ozelKod2?: string;
}

/* ------------------------------------------------------------------ */
/* Sayı / tarih                                                         */
/* ------------------------------------------------------------------ */

const SAYI = /^-?\d{1,3}(?:\.\d{3})*(?:,\d+)?$|^-?\d+(?:,\d+)?$/;

/** "1.234,56" → 123456 kuruş (kayan nokta kullanmadan). */
export function zirveKurus(s: string): number {
  const t = s.trim();
  const neg = t.startsWith('-');
  const [tam = '0', kesir = ''] = t.replace(/^-/, '').replace(/\./g, '').split(',');
  const k = Number(tam) * 100 + Number((kesir + '00').slice(0, 2)) + (Number(kesir[2] ?? '0') >= 5 ? 1 : 0);
  return neg ? -k : k;
}

/** "16,24" → 16.24 (miktar). */
export function zirveSayi(s: string): number {
  return Number(s.trim().replace(/\./g, '').replace(',', '.'));
}

/** "05.01.2026" → "2026-01-05". */
export function zirveTarih(s: string): string {
  const [g, a, y] = s.split('.');
  return `${y}-${a}-${g}`;
}

const sayiMi = (s: string) => SAYI.test(s);
const TARIH = String.raw`\d{2}\.\d{2}\.\d{4}`;

/* ------------------------------------------------------------------ */
/* Detaylı cari durum raporu                                            */
/* ------------------------------------------------------------------ */

const ATLA = /^(Firma\s*:|Rapor Tarihi|Cari Hesap Ekstresi$|basla$|Tarih Evrak No|Stok Kodu Stok Adı|Sayfa No)/i;
const CARI_BASLIK = /^Cari Kodu\s*:\s*(\S+)\s*(?:Cari Adı\s*:\s*(.*))?$/;
const NAKLI = new RegExp(String.raw`^${TARIH} Nakli Yekün`);
const HAREKET_BASI = new RegExp(String.raw`^(${TARIH}) (.+)$`);
const TOPLAM = /^Toplam Tutarlar\s*:\s*(.*)$/;
const CEK_BASLIK = /^Portföy No Vade/;
const CEK = new RegExp(String.raw`^(\S+) (${TARIH}) (\S+) TL TL ([\d.,]+)(?: (.*))?$`);

/**
 * Satır sonundaki "TL … tutar bakiye B/A [vade]" kısmını ayırır. Döviz sütunları dolu olabilir
 * ("TL 384.539,40 A 30.392,00 414.931,40 A"); TL tutar ve bakiye her zaman son B/A'dan öncedir.
 * Bakiye sıfırken yazılmaz (tek sayı = tutar).
 */
function kuyrukAyir(metin: string): { govde: string; sayilar: number[]; ba?: 'B' | 'A'; vade?: string } | null {
  const t = metin.split(' ');
  let son = t.length;
  let vade: string | undefined;
  if (son && new RegExp(`^${TARIH}$`).test(t[son - 1]!)) vade = t[--son];
  let i = son;
  while (i > 0 && (/^[\d.,]+$/.test(t[i - 1]!) || t[i - 1] === 'B' || t[i - 1] === 'A')) i--;
  if (i === 0 || t[i - 1] !== 'TL' || i === son) return null;
  const kuyruk = t.slice(i, son);
  let ba: 'B' | 'A' | undefined;
  if (kuyruk[kuyruk.length - 1] === 'B' || kuyruk[kuyruk.length - 1] === 'A') ba = kuyruk.pop() as 'B' | 'A';
  const sayilar: number[] = [];
  for (let j = kuyruk.length - 1; j >= 0 && sayiMi(kuyruk[j]!); j--) sayilar.unshift(zirveKurus(kuyruk[j]!));
  return { govde: t.slice(0, i - 1).join(' '), sayilar, ba, vade };
}
const KALEM = /^(\S+) (.+) (\S+) (\S+) TL((?: [\d.,]+)+)$/;

/** Evrak türünü açıklamadan ayırır (bilinen türler önce; yoksa ilk iki kelime). */
function turAyir(s: string): { tur: string; aciklama: string } {
  const bilinen = [...ZIRVE_EVRAK_TURLERI].sort((a, b) => b.length - a.length).find((t) => s === t || s.startsWith(`${t} `));
  if (bilinen) return { tur: bilinen, aciklama: s.slice(bilinen.length).trim() };
  const k = s.split(' ');
  return { tur: k.slice(0, 2).join(' '), aciklama: k.slice(2).join(' ') };
}

function kalemOku(satir: string): ZirveKalem | null {
  const m = KALEM.exec(satir);
  if (!m) return null;
  const [, kod, ad, miktar, birim, sayilarHam] = m as unknown as [string, string, string, string, string, string];
  if (!sayiMi(miktar)) return null;
  const sayilar = sayilarHam.trim().split(' ');
  if (sayilar.length < 2 || !sayilar.every(sayiMi)) return null;
  const mk = zirveSayi(miktar);
  const birimFiyat = zirveKurus(sayilar[0]!);
  const tutar = zirveKurus(sayilar[sayilar.length - 1]!);
  const ara = sayilar.slice(1, -1).map(zirveKurus);
  let indirim = 0;
  let kdv = 0;
  if (ara.length >= 2) [indirim, kdv] = [ara[0]!, ara[1]!];
  else if (ara.length === 1) {
    // Tek ara sayı: brüt − x = tutar ise indirim, değilse KDV (Zirve tutarı KDV hariç yazar).
    const brut = Math.round(mk * birimFiyat);
    if (Math.abs(brut - ara[0]! - tutar) <= Math.max(2, Math.abs(brut - tutar) / 1000) && brut !== tutar) indirim = ara[0]!;
    else kdv = ara[0]!;
  }
  return { stokKodu: kod, stokAdi: ad.trim(), miktar: mk, birim, birimFiyat, indirim, kdv, tutar };
}

/**
 * "Detaylı Cari Durum Raporu" satırlarını carilere ve hareketlere ayırır.
 * Borç/alacak yönü bakiyenin değişiminden bulunur (sütun hizasına bağlı kalmaz).
 * Sayfa sonunda bölünen hareket yeni sayfada tekrar yazılır; tekrar eden satır birleştirilir.
 */
export function zirveEkstreOku(satirlar: ZirveSatir[]): ZirveEkstreSonuc {
  const cariler: ZirveCariEkstre[] = [];
  const uyarilar: string[] = [];
  let firma: string | undefined;
  let cari = null as ZirveCariEkstre | null;
  let son = null as ZirveHareket | null;
  let kalemBekleniyor = false;
  let sayfaBasi = false;
  let sonYazili = 0;

  for (const { metin } of satirlar) {
    const s = metin.replace(/\s+/g, ' ').trim();
    if (!s) continue;
    const f = /^Firma\s*:\s*(.+?)\s+Sayfa No/.exec(s);
    if (f) {
      firma ??= f[1];
      sayfaBasi = true;
      continue;
    }
    if (/^Stok Kodu Stok Adı/.test(s)) {
      kalemBekleniyor = true;
      continue;
    }
    if (ATLA.test(s)) continue;

    const cb = CARI_BASLIK.exec(s);
    if (cb) {
      const kod = cb[1]!;
      const ad = (cb[2] ?? '').trim();
      if (cari?.kod === kod) {
        // Aynı carinin devam sayfası.
        if (!cari.ad && ad) cari.ad = ad;
      } else {
        cari = cariler.find((c) => c.kod === kod) ?? null;
        if (!cari) {
          cari = { kod, ad, hareketler: [] };
          cariler.push(cari);
        }
        son = null;
      }
      kalemBekleniyor = false;
      continue;
    }
    if (NAKLI.test(s)) continue;

    const t = TOPLAM.exec(s);
    if (t) {
      const k = kuyrukAyir(`TL ${t[1]!.replace(/^[BA] /, '')}`);
      if (cari && k) cari.toplamlar = k.sayilar;
      kalemBekleniyor = false;
      continue;
    }

    if (CEK_BASLIK.test(s)) continue;
    const ck = CEK.exec(s);
    if (ck && son) {
      son.cekler.push({ portfoyNo: ck[1]!, vadeTarihi: zirveTarih(ck[2]!), tur: ck[3]!, tutar: zirveKurus(ck[4]!), borclu: (ck[5] ?? '').trim() });
      continue;
    }

    const hb = HAREKET_BASI.exec(s);
    const ky = hb && !/^Nakli Yekün/.test(hb[2]!) ? kuyrukAyir(hb[2]!) : null;
    if (hb && ky) {
      if (!cari) {
        uyarilar.push(`Cari başlığı olmayan satır atlandı: ${s}`);
        continue;
      }
      const tarih = hb[1]!;
      // Evrak no çoğunlukla 10 haneli sayıdır; bazen boş ya da "," olabilir.
      const ilk = ky.govde.split(' ')[0] ?? '';
      const evrakVar = ilk !== '' && !ZIRVE_EVRAK_TURLERI.some((x) => ky.govde.startsWith(x));
      const evrak = evrakVar ? ilk.replace(/^0+(?=\d)/, '').replace(/^[^\w]+$/, '') : '';
      const { tur, aciklama } = turAyir(evrakVar ? ky.govde.slice(ilk.length).trim() : ky.govde);
      const tutar = ky.sayilar.length >= 2 ? ky.sayilar[ky.sayilar.length - 2]! : (ky.sayilar[0] ?? 0);
      const bakiyeMutlak = ky.sayilar.length >= 2 ? ky.sayilar[ky.sayilar.length - 1]! : 0;
      const bakiye = ky.ba === 'A' ? -bakiyeMutlak : bakiyeMutlak;
      const vade = ky.vade;
      // Sayfa başında önceki sayfanın son satırı tekrar edilir.
      if (sayfaBasi && son && son.tarih === zirveTarih(tarih) && son.evrakNo === evrak && son.evrakTuru === tur && sonYazili === bakiye) {
        sayfaBasi = false;
        kalemBekleniyor = false;
        continue;
      }
      sayfaBasi = false;
      // Yön, yazılı bakiyenin değişiminden; tutar, tutar sütunundan (kuruş yuvarlama farkları birikmez).
      const fark: number = bakiye - (cari.hareketler.length ? sonYazili : 0);
      const onceki = cari.hareketler.length ? cari.hareketler[cari.hareketler.length - 1]!.bakiye : 0;
      const borc = fark >= 0 ? tutar : 0;
      const alacak = fark < 0 ? tutar : 0;
      if (Math.abs(Math.abs(fark) - tutar) > 20) {
        uyarilar.push(`${cari.kod} ${cari.ad}: ${tarih} ${evrak} ${tur} tutarı (${tutar / 100}) bakiye farkıyla (${fark / 100}) uyuşmuyor.`);
      }
      sonYazili = bakiye;
      son = {
        tarih: zirveTarih(tarih),
        evrakNo: evrak,
        evrakTuru: tur,
        aciklama,
        borc,
        alacak,
        bakiye: onceki + borc - alacak,
        vadeTarihi: vade ? zirveTarih(vade) : undefined,
        kalemler: [],
        cekler: [],
      };
      cari.hareketler.push(son);
      kalemBekleniyor = false;
      continue;
    }

    if (kalemBekleniyor && son) {
      const k = kalemOku(s);
      if (k) {
        son.kalemler.push(k);
        continue;
      }
    }
    // Uzun açıklamanın alt satıra taşan kısmı ya da bilinmeyen satır: yalnızca bildir.
    if (/\d/.test(s) && cari) uyarilar.push(`${cari.kod}: okunamayan satır: ${s}`);
  }
  return { firma, cariler, uyarilar };
}

/** Carinin hesaplanan toplamları raporun "Toplam Tutarlar" satırıyla uyuşuyor mu. */
export function zirveCariDogrula(c: ZirveCariEkstre): boolean {
  if (!c.toplamlar) return true;
  let borc = 0;
  let alacak = 0;
  for (const h of c.hareketler) {
    borc += h.borc;
    alacak += h.alacak;
  }
  const beklenen = [borc, alacak, Math.abs(borc - alacak)].filter((x) => x > 0);
  const okunan = c.toplamlar.filter((x) => x > 0);
  if (beklenen.join() === okunan.join()) return true;
  // Toplam satırında sıfırlar yazılmaz; iki sayıda hangi sütun olduğu belirsizdir.
  return okunan.length > 0 && okunan[okunan.length - 1] === Math.abs(borc - alacak);
}

/* ------------------------------------------------------------------ */
/* Cari hesap listesi                                                   */
/* ------------------------------------------------------------------ */

const LISTE_SUTUNLARI: Record<string, keyof ZirveCariBilgi | 'no'> = {
  No: 'no',
  'Cari Kodu': 'kod',
  'Cari Adı': 'ad',
  'Vergi Dairesi': 'vergiDairesi',
  'Vergi No': 'vergiNo',
  'Özel Kod 1': 'ozelKod1',
  'Özel Kod 2': 'ozelKod2',
  Telefon: 'telefon',
};

/**
 * "Cari Hesap Listesi" satırlarını okur. Sütunlar başlık satırındaki konumlardan bulunur
 * (boş hücreler metinde kaybolduğu için parça konumları gerekir).
 */
export function zirveCariListesiOku(satirlar: ZirveSatir[]): ZirveCariBilgi[] {
  const sonuc = new Map<string, ZirveCariBilgi>();
  let sutunlar: { alan: keyof ZirveCariBilgi | 'no'; orta: number; sol: number }[] | null = null;
  for (const satir of satirlar) {
    const p = [...(satir.parcalar ?? [])].sort((a, b) => a.x - b.x);
    if (!p.length) continue;
    const metin = satir.metin.replace(/\s+/g, ' ').trim();
    if (/^No Cari Kodu Cari Adı/.test(metin)) {
      // Yakın parçaları birleştirerek başlık etiketlerini bul ("Vergi" + "Dairesi").
      const etiketler: { s: string; x: number; son: number }[] = [];
      for (const x of p) {
        const e = etiketler[etiketler.length - 1];
        if (e && x.x - e.son < 9 && !LISTE_SUTUNLARI[e.s]) {
          e.s = `${e.s} ${x.s.trim()}`;
          e.son = x.x + x.w;
        } else etiketler.push({ s: x.s.trim(), x: x.x, son: x.x + x.w });
      }
      sutunlar = etiketler.filter((e) => LISTE_SUTUNLARI[e.s]).map((e) => ({ alan: LISTE_SUTUNLARI[e.s]!, orta: (e.x + e.son) / 2, sol: e.x }));
      continue;
    }
    if (!sutunlar || sutunlar.length < 3) continue;
    const kayit: Partial<Record<keyof ZirveCariBilgi | 'no', string>> = {};
    for (const x of p) {
      const s = x.s.trim();
      if (!s) continue;
      const orta = x.x + x.w / 2;
      // Sol hizalı geniş hücreler (ad) için başlangıç, diğerleri için orta noktaya en yakın sütun.
      let en = sutunlar[0]!;
      for (const c of sutunlar) if (Math.abs(c.orta - orta) < Math.abs(en.orta - orta)) en = c;
      const adSutunu = sutunlar.find((c) => c.alan === 'ad');
      if (adSutunu && Math.abs(x.x - adSutunu.sol) < 4) en = adSutunu;
      kayit[en.alan] = kayit[en.alan] ? `${kayit[en.alan]} ${s}` : s;
    }
    if (!kayit.no || !/^\d+$/.test(kayit.no) || !kayit.kod || !kayit.ad) continue;
    sonuc.set(kayit.kod, {
      kod: kayit.kod,
      ad: kayit.ad,
      vergiDairesi: kayit.vergiDairesi,
      vergiNo: kayit.vergiNo,
      telefon: kayit.telefon,
      ozelKod1: kayit.ozelKod1,
      ozelKod2: kayit.ozelKod2,
    });
  }
  return [...sonuc.values()];
}
