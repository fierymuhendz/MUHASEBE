/**
 * Zirve Finansman'ın kasa, banka, stok ve çek raporlarını okuma (tam aktarım).
 *
 * Desteklenen raporlar (PDF ya da PDF'ten çıkarılmış düz metin; satır satır okunur):
 *  - "Kasa Defteri": gün gün tahsilat (sol sütun) ve ödeme (sağ sütun) kalemleri, devreden bakiyeler.
 *  - "Banka Hesap Ekstresi": her banka hesabının hareketleri ve yürüyen bakiyesi.
 *  - "Stok Ekstresi": her stok kartının giriş/çıkış hareketleri, birim fiyat ve tutarları.
 *  - "Çek ve Senet Listesi": çeklerin portföy no, vade, çek no, durum, cari ve banka bilgileri.
 *
 * Kurallar: tutarlar kuruş, tarihler ISO. Yön (giriş/çıkış) mümkün olan her yerde raporun yürüyen
 * bakiyesinden bulunur; böylece metin çıkarılırken sütun hizası kaybolsa da sonuç değişmez.
 * Bu dosya yalnızca okur; depoya yazma `apps/web/src/data/zirveAktarim.ts` içindedir.
 */
import { zirveKurus, zirveSayi, zirveTarih, type ZirveSatir } from './zirve.js';

const TARIH = String.raw`\d{2}\.\d{2}\.\d{4}`;
/** Para biçimi: 1.234,56 (eksi olabilir). */
const PARA = /-?\d{1,3}(?:\.\d{3})*,\d{2}/g;
const PARA_TAM = /^-?\d{1,3}(?:\.\d{3})*,\d{2}$/;
const SAYI_TAM = /^-?\d{1,3}(?:\.\d{3})*(?:,\d+)?$|^-?\d+(?:,\d+)?$/;
const bosluk = (s: string) => s.replace(/\s+/g, ' ').trim();

/* ------------------------------------------------------------------ */
/* Rapor türü                                                           */
/* ------------------------------------------------------------------ */

export type ZirveRaporTuru = 'cari-ekstre' | 'cari-liste' | 'kasa' | 'banka' | 'stok' | 'cek-listesi';

/** Zirve'deki rapor adları (aktarım ekranında bu adlarla istenir). */
export const ZIRVE_RAPOR_ETIKET: Record<ZirveRaporTuru, string> = {
  'cari-ekstre': 'Detaylı Cari Durum Raporu',
  'cari-liste': 'Cari Hesap Listesi',
  kasa: 'Kasa Defteri',
  banka: 'Banka Hesap Ekstresi',
  stok: 'Stok Ekstresi',
  'cek-listesi': 'Carilere Göre Çek/Senet Kayıtları',
};

/** Raporun ilk satırlarından türünü bulur. */
export function zirveRaporTuru(satirlar: ZirveSatir[]): ZirveRaporTuru | null {
  const m = satirlar
    .slice(0, 20)
    .map((s) => s.metin)
    .join('\n');
  if (/Cari Hesap Listesi/i.test(m)) return 'cari-liste';
  if (/Kasa Defteri|Kasa Kodu\s*:/i.test(m)) return 'kasa';
  if (/Banka Hesap Ekstresi|Banka Kodu\s*:/i.test(m)) return 'banka';
  if (/Stok Ekstresi|Stok Kodu\s*:/i.test(m)) return 'stok';
  if (/Carilere Göre Çek|Çek ve Senet Listesi|Portföy No\s+Vade/i.test(m)) return 'cek-listesi';
  if (/Cari Hesap Ekstresi|Cari Kodu\s*:/i.test(m)) return 'cari-ekstre';
  return null;
}

/* ------------------------------------------------------------------ */
/* Kasa defteri                                                         */
/* ------------------------------------------------------------------ */

export interface ZirveKasaKalem {
  tarih: string;
  yon: 'giris' | 'cikis';
  /** Kalemin metni (örn. "NAKİT ÖDENEN (UĞUR YİĞİT)", "0000000001 Nolu Fatura Tahsilatı (PERAKENDE CARİ)"). */
  metin: string;
  /** Kuruş. */
  tutar: number;
  /** Gün içindeki sırası (kimlik için). */
  sira: number;
}

export interface ZirveKasaGun {
  tarih: string;
  devreden: number;
  tahsilat: number;
  odeme: number;
  sonraki: number;
}

export interface ZirveKasa {
  kod: string;
  ad: string;
  kalemler: ZirveKasaKalem[];
  gunler: ZirveKasaGun[];
}

export interface ZirveKasaSonuc {
  kasalar: ZirveKasa[];
  uyarilar: string[];
}

interface HamGun {
  kasa: ZirveKasa;
  tarih: string;
  devreden?: number;
  satirlar: ZirveSatir[];
  toplamSayilari: number[];
}

type HamKalem = { metin: string; tutar: number; i: number };

/** Satırın sol (tahsilat) ve sağ (ödeme) sütun metinleri: PDF parça konumlarından (x), sütun sınırına göre. */
function sutunlaraAyir(s: ZirveSatir, sinir: number): [string, string] {
  const sol: string[] = [];
  const sag: string[] = [];
  for (const p of s.parcalar ?? []) (p.x + p.w / 2 < sinir ? sol : sag).push(p.s.trim());
  return [bosluk(sol.join(' ')), bosluk(sag.join(' '))];
}

/** Satırdaki tutarları ve konumlarını bulur. */
function tutarlar(s: string) {
  return [...s.matchAll(PARA)].filter((m) => {
    // Tutarın iki yanı boşluk ya da satır sonu olmalı (açıklamadaki "TEL:0555…" gibi parçaları alma).
    const once = m.index === 0 ? ' ' : s[m.index - 1];
    const sonra = s[m.index + m[0].length] ?? ' ';
    return once === ' ' && sonra === ' ';
  });
}

/**
 * Bir günün satırlarını tahsilat ve ödeme kalemlerine ayırır. İki tutarlı satırda ilk tutar sol (tahsilat),
 * son tutar sağ (ödeme) sütunudur. Tek tutarlı satırların hangi sütunda olduğu, günün toplamlarını tutturan
 * dağılımla bulunur (çoğunlukla kısa kalan sütunun bittiği yerden sonra hep aynı sütundur).
 */
function gunuAyir(g: HamGun, uyarilar: string[], sinir?: number): { kalemler: ZirveKasaKalem[]; gun: ZirveKasaGun } | null {
  // PDF'ten okunduysa sütunlar parça konumundan kesin bilinir; tutmazsa metin sırasıyla yeniden denenir.
  if (sinir !== undefined && g.satirlar.some((s) => s.parcalar?.length)) {
    const r = gunuAyirKonumla(g, sinir);
    if (r) return r;
  }
  return gunuAyirMetinle(g, uyarilar);
}

/** Sütunları parça konumuyla ayırır: her kalemin sütunu (tahsilat/ödeme) bellidir. */
function gunuAyirKonumla(g: HamGun, sinir: number): { kalemler: ZirveKasaKalem[]; gun: ZirveKasaGun } | null {
  const sol: HamKalem[] = [];
  const sag: HamKalem[] = [];
  g.satirlar.forEach((s, i) => {
    const yanlar = s.parcalar?.length ? sutunlaraAyir(s, sinir) : null;
    if (!yanlar) return;
    yanlar.forEach((metin, yan) => {
      const t = tutarlar(metin);
      if (!t.length) return;
      const son = t[t.length - 1]!;
      (yan === 0 ? sol : sag).push({ metin: bosluk(metin.slice(0, son.index)), tutar: zirveKurus(son[0]), i });
    });
  });
  const tah = sol.reduce((a, x) => a + x.tutar, 0);
  const ode = sag.reduce((a, x) => a + x.tutar, 0);
  const devreden = g.devreden ?? 0;
  const son = devreden + tah - ode;
  // Toplam satırı sayıları (sıraları değişebilir) bu toplamlarla tutmalı.
  const n = [...g.toplamSayilari].sort((a, b) => a - b);
  const beklenen = [tah, ode, son].filter((x) => x !== 0).sort((a, b) => a - b);
  const uyar = beklenen.every((x) => n.includes(x)) && (n.length ? n.includes(son) || son === 0 : true);
  if (!uyar) return null;
  const kalemler = [...sol.map((x) => ({ ...x, yon: 'giris' as const })), ...sag.map((x) => ({ ...x, yon: 'cikis' as const }))];
  return {
    kalemler: kalemler.map((x, sira) => ({ tarih: g.tarih, yon: x.yon, metin: x.metin, tutar: x.tutar, sira })),
    gun: { tarih: g.tarih, devreden, tahsilat: tah, odeme: ode, sonraki: son },
  };
}

/** Sütunları yalnızca metinden ayırır (düz metin raporu): iki tutarlı satırda ilk tutar sol, son tutar sağdır. */
function gunuAyirMetinle(g: HamGun, uyarilar: string[]): { kalemler: ZirveKasaKalem[]; gun: ZirveKasaGun } | null {
  const sol: HamKalem[] = [];
  const sag: HamKalem[] = [];
  const tek: HamKalem[] = [];
  g.satirlar.forEach(({ metin: s }, i) => {
    const t = tutarlar(s);
    if (!t.length) return;
    const ilk = t[0]!;
    if (t.length >= 2) {
      const son = t[t.length - 1]!;
      sol.push({ metin: bosluk(s.slice(0, ilk.index)), tutar: zirveKurus(ilk[0]), i });
      sag.push({ metin: bosluk(s.slice(ilk.index + ilk[0].length, son.index)), tutar: zirveKurus(son[0]), i });
    } else tek.push({ metin: bosluk(s.slice(0, ilk.index)), tutar: zirveKurus(ilk[0]), i });
  });
  const sl = sol.reduce((a, x) => a + x.tutar, 0);
  const sr = sag.reduce((a, x) => a + x.tutar, 0);
  const st = tek.reduce((a, x) => a + x.tutar, 0);
  const devreden = g.devreden ?? 0;

  // Toplam satırındaki sayıların sırası metin çıkarımında değişebilir: denklemi tutan atamayı ara.
  const n = g.toplamSayilari;
  const adaylar: { tah: number; ode: number; son: number }[] = [];
  const perm = (a: number[]): number[][] => (a.length <= 1 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
  for (const p of perm(n.slice(0, 3))) {
    const [a = 0, b = 0, c = 0] = p;
    // (son, tah, öde), (son, tah), (son) biçimleri; eksik olan sıfırdır.
    for (const [son, tah, ode] of [
      [a, b, c],
      [a, b, 0],
      [a, 0, b],
      [a, 0, 0],
    ] as const)
      if (devreden + tah - ode === son) adaylar.push({ tah, ode, son });
  }
  if (!n.length) adaylar.push({ tah: sl + st, ode: sr, son: devreden + sl + st - sr });

  // Tek tutarlı satırları dağıt: önce bütün sol / bütün sağ, sonra ardışık bölünmeler, küçükse tüm alt kümeler.
  const dene = (tah: number, ode: number): boolean[] | null => {
    const k = tek.length;
    const uyar = (m: boolean[]) => {
      let a = 0;
      m.forEach((x, j) => (a += x ? tek[j]!.tutar : 0));
      return sl + a === tah && sr + st - a === ode;
    };
    const tumu = (v: boolean) => tek.map(() => v);
    if (uyar(tumu(true))) return tumu(true);
    if (uyar(tumu(false))) return tumu(false);
    for (let b = 1; b < k; b++) {
      const m1 = tek.map((_, j) => j < b);
      if (uyar(m1)) return m1;
      const m2 = tek.map((_, j) => j >= b);
      if (uyar(m2)) return m2;
    }
    if (k <= 16)
      for (let m = 0; m < 1 << k; m++) {
        const mm = tek.map((_, j) => ((m >> j) & 1) === 1);
        if (uyar(mm)) return mm;
      }
    return null;
  };
  for (const a of adaylar) {
    const m = dene(a.tah, a.ode);
    if (!m) continue;
    const kalemler: { metin: string; tutar: number; i: number; yon: 'giris' | 'cikis' }[] = [
      ...sol.map((x) => ({ ...x, yon: 'giris' as const })),
      ...sag.map((x) => ({ ...x, yon: 'cikis' as const })),
      ...tek.map((x, j) => ({ ...x, yon: m[j] ? ('giris' as const) : ('cikis' as const) })),
    ];
    // Sol sütun satır sırasıyla, sonra sağ sütun.
    kalemler.sort((x, y) => (x.yon === y.yon ? x.i - y.i : x.yon === 'giris' ? -1 : 1));
    return {
      kalemler: kalemler.map((x, sira) => ({ tarih: g.tarih, yon: x.yon, metin: x.metin, tutar: x.tutar, sira })),
      gun: { tarih: g.tarih, devreden, tahsilat: a.tah, odeme: a.ode, sonraki: a.son },
    };
  }
  uyarilar.push(`${g.kasa.kod} ${g.tarih}: kasa kalemleri günün toplamlarıyla eşleştirilemedi (bu gün aktarılmadı).`);
  return null;
}

/** "Kasa Defteri" raporunu okur. */
export function zirveKasaOku(satirlar: ZirveSatir[]): ZirveKasaSonuc {
  const kasalar = new Map<string, ZirveKasa>();
  const uyarilar: string[] = [];
  const gunler: HamGun[] = [];
  let gun: HamGun | null = null;
  let toplamda = false;
  // PDF'ten okunduysa sütun sınırı: sayfadaki en sol ve en sağ parçanın ortası (rapor iki eşit sütunlu).
  let enSol = Infinity;
  let enSag = -Infinity;
  for (const st of satirlar)
    for (const p of st.parcalar ?? []) {
      enSol = Math.min(enSol, p.x);
      enSag = Math.max(enSag, p.x + p.w);
    }
  const sinir = Number.isFinite(enSol) && enSag > enSol ? (enSol + enSag) / 2 : undefined;
  for (const satir of satirlar) {
    const s = bosluk(satir.metin);
    if (!s) continue;
    const b = new RegExp(String.raw`Tarih\s*:\s*(${TARIH})\s+Kasa Kodu\s*:\s*(\S+)\s+Kasa Adı\s*:\s*(.*)$`).exec(s);
    if (b) {
      const tarih = zirveTarih(b[1]!);
      const kod = b[2]!;
      let kasa = kasalar.get(kod);
      if (!kasa) kasalar.set(kod, (kasa = { kod, ad: b[3]!.trim(), kalemler: [], gunler: [] }));
      if (!gun || gun.tarih !== tarih || gun.kasa !== kasa) {
        gun = { kasa, tarih, satirlar: [], toplamSayilari: [] };
        gunler.push(gun);
      }
      toplamda = false;
      continue;
    }
    if (!gun) continue;
    if (/^(Firma\s*:|Rapor Tarihi|Kasa Defteri$|Sayfa No)/i.test(s)) continue;
    if (/Önceki Günden Devreden/.test(s) && !toplamda) {
      const t = [...s.matchAll(PARA)];
      if (gun.devreden === undefined) gun.devreden = t.length ? zirveKurus(t[0]![0]) : 0;
      continue;
    }
    // Toplam bölümü: etiket satırın ortasında olabilir ve tutarı aynı satırda gelebilir (PDF'te aynı hizada).
    const tIdx = s.indexOf('Günlük Tahsilat Toplamı');
    if (tIdx >= 0) {
      const once = s.slice(0, tIdx).trim();
      if (once && tutarlar(once).length) {
        // Etiketten önceki parçalar (sağ sütunun son kalemi bu hizada olabilir).
        const k = satir.parcalar?.findIndex((p) => p.s.includes('Günlük')) ?? -1;
        gun.satirlar.push({ metin: once, parcalar: k > 0 ? satir.parcalar!.slice(0, k) : undefined });
      }
      for (const m of s.slice(tIdx).matchAll(PARA)) gun.toplamSayilari.push(zirveKurus(m[0]));
      toplamda = true;
      continue;
    }
    if (toplamda) {
      for (const m of s.matchAll(PARA)) gun.toplamSayilari.push(zirveKurus(m[0]));
      continue;
    }
    gun.satirlar.push({ metin: s, parcalar: satir.parcalar });
  }

  // Devreden yazılmamışsa önceki günün sonrakisi.
  const sonBakiye = new Map<ZirveKasa, number>();
  for (const g of gunler) {
    if (g.devreden === undefined) g.devreden = sonBakiye.get(g.kasa) ?? 0;
    const onceki = sonBakiye.get(g.kasa);
    if (onceki !== undefined && onceki !== g.devreden) {
      uyarilar.push(`${g.kasa.kod} ${g.tarih}: devreden bakiye (${g.devreden / 100}) önceki günün kapanışıyla (${onceki / 100}) aynı değil.`);
    }
    const r = gunuAyir(g, uyarilar, sinir);
    if (!r) {
      sonBakiye.set(g.kasa, g.devreden);
      continue;
    }
    g.kasa.kalemler.push(...r.kalemler);
    g.kasa.gunler.push(r.gun);
    sonBakiye.set(g.kasa, r.gun.sonraki);
  }
  return { kasalar: [...kasalar.values()], uyarilar };
}

/** Kasa kalemi metninden bilgi: perakende fatura no, çek portföy no / türü / no, parantez içindeki ad. */
export function zirveKasaKalemCoz(metin: string): {
  perakendeEvrakNo?: string;
  cek?: { portfoyNo: string; tur: string; cekNo: string };
  devir: boolean;
  ad?: string;
  /** Parantezden önceki açıklama. */
  aciklama: string;
} {
  const p = /^(\d+) Nolu Fatura Tahsilatı/.exec(metin);
  const c = /^Portföy no\s*:\s*(\d+)\s*-\s*(\S+)\s+No\s*:\s*(\S*)/.exec(metin);
  const adlar = [...metin.matchAll(/\(([^()]*)\)/g)].map((m) => m[1]!.trim()).filter(Boolean);
  return {
    perakendeEvrakNo: p ? p[1]!.replace(/^0+(?=\d)/, '') : undefined,
    cek: c ? { portfoyNo: c[1]!, tur: c[2]!, cekNo: c[3]!.replace(/[()]/g, '') } : undefined,
    devir: /Yılından Devir/i.test(metin),
    ad: adlar[adlar.length - 1],
    aciklama: bosluk(metin.replace(/\([^()]*\)/g, ' ')),
  };
}

/* ------------------------------------------------------------------ */
/* Banka ekstresi                                                       */
/* ------------------------------------------------------------------ */

export const ZIRVE_BANKA_FIS_TURLERI = [
  'Açılış Fişi',
  'Gelen Havale',
  'Gönderilen Havale',
  'Bankaya Yatırılan',
  'Bankadan Çekilen',
  'Banka Virman Fişi',
  'Banka Gelir Fişi',
  'Banka Gider Fişi',
  'Çek Ödemesi',
  'Çek Tahsilatı',
  'Senet Ödemesi',
  'Senet Tahsilatı',
] as const;

export interface ZirveBankaHareket {
  tarih: string;
  evrakNo: string;
  fisTuru: string;
  /** Raporun açıklaması (örn. "ZAFER KOCABEYOĞLU--ZİRAAT HAVALE"). */
  aciklama: string;
  /** "--" öncesindeki ad (cari, kasa ya da gider adı). */
  ad: string;
  /** "--" sonrası. */
  not: string;
  giris: number;
  cikis: number;
  bakiye: number;
}

export interface ZirveBankaHesap {
  kod: string;
  ad: string;
  sube?: string;
  hesapNo?: string;
  hareketler: ZirveBankaHareket[];
  /** "Toplam Tutarlar" satırının sayıları (kuruş). */
  toplamlar?: number[];
}

export interface ZirveBankaSonuc {
  hesaplar: ZirveBankaHesap[];
  uyarilar: string[];
}

/** "Banka Hesap Ekstresi" raporunu okur. */
export function zirveBankaOku(satirlar: ZirveSatir[]): ZirveBankaSonuc {
  const hesaplar = new Map<string, ZirveBankaHesap>();
  const uyarilar: string[] = [];
  let h: ZirveBankaHesap | null = null;
  const turler = [...ZIRVE_BANKA_FIS_TURLERI].sort((a, b) => b.length - a.length);
  for (const { metin } of satirlar) {
    const s = bosluk(metin);
    if (!s) continue;
    const b = /^Banka Kodu\s*:\s*(\S+)\s+Banka Adı\s*:\s*(.+?)(?:\s+Şube\s*:\s*(.*))?$/.exec(s);
    if (b) {
      const kod = b[1]!;
      h = hesaplar.get(kod) ?? null;
      if (!h) hesaplar.set(kod, (h = { kod, ad: b[2]!.trim(), sube: b[3]?.trim() || undefined, hareketler: [] }));
      continue;
    }
    if (!h) continue;
    const hn = /^Hesap No\s*:\s*(\S*)\s*Para Birimi/.exec(s);
    if (hn) {
      if (hn[1] && !/Para/.test(hn[1])) h.hesapNo = hn[1];
      continue;
    }
    const t = /^Toplam Tutarlar\s*:\s*(.*)$/.exec(s);
    if (t) {
      h.toplamlar = [...t[1]!.matchAll(PARA)].map((m) => zirveKurus(m[0]));
      continue;
    }
    const m = new RegExp(String.raw`^(${TARIH})\s+(?:(\d+)\s+)?(.*)$`).exec(s);
    if (!m) continue;
    const govde = m[3]!;
    const tur = turler.find((x) => govde === x || govde.startsWith(`${x} `));
    // Sondaki tutarlar: "tutar bakiye" ya da yalnızca "tutar" (bakiye sıfırken yazılmaz). Tutar açıklamaya yapışık olabilir.
    const son = /(-?\d{1,3}(?:\.\d{3})*,\d{2})(?:\s+(-?\d{1,3}(?:\.\d{3})*,\d{2}))?$/.exec(govde);
    if (!son) {
      uyarilar.push(`${h.kod}: okunamayan satır: ${s}`);
      continue;
    }
    const onceki = h.hareketler.length ? h.hareketler[h.hareketler.length - 1]!.bakiye : 0;
    // İki okuma: [tutar, bakiye] ya da [açıklamadaki sayı, tutar] + sıfır bakiye; bakiye zincirini tutan seçilir.
    let tutar = son[2] ? Math.abs(zirveKurus(son[1]!)) : Math.abs(zirveKurus(son[1]!));
    let bakiye = son[2] ? zirveKurus(son[2]) : 0;
    let kesim = son.index;
    if (son[2] && Math.abs(bakiye - onceki) !== tutar && Math.abs(onceki) === Math.abs(zirveKurus(son[2]))) {
      tutar = Math.abs(zirveKurus(son[2]));
      bakiye = 0;
      kesim = son.index + son[0].lastIndexOf(son[2]);
    }
    let fark = bakiye - onceki;
    if (Math.abs(fark) !== tutar) {
      // Açıklama tutara yapışmış olabilir ("TEL:0555 011 14 709.000,00"): bakiye farkı esastır.
      uyarilar.push(`${h.kod} ${m[1]} ${m[2] ?? ''}: tutar (${tutar / 100}) bakiye farkıyla (${fark / 100}) uyuşmuyor; bakiye farkı alındı.`);
    }
    if (fark === 0) fark = tutar; // Sıfır tutarlı satır olmaz; güvenli varsayım giriş.
    const fisTuru = tur ?? govde.slice(0, kesim).split(' ').slice(0, 2).join(' ');
    const aciklama = bosluk(govde.slice(fisTuru.length, kesim));
    const [ad = '', ...not] = aciklama.split('--');
    h.hareketler.push({
      tarih: zirveTarih(m[1]!),
      evrakNo: (m[2] ?? '').replace(/^0+(?=\d)/, ''),
      fisTuru,
      aciklama,
      ad: ad.replace(/^-+|-+$/g, '').trim(),
      not: not.join('--').trim(),
      giris: fark > 0 ? fark : 0,
      cikis: fark < 0 ? -fark : 0,
      bakiye,
    });
  }
  return { hesaplar: [...hesaplar.values()], uyarilar };
}

/* ------------------------------------------------------------------ */
/* Stok ekstresi                                                        */
/* ------------------------------------------------------------------ */

export const ZIRVE_STOK_FIS_TURLERI = [
  'Açılış Fişi',
  'Satış Faturası',
  'Alış Faturası',
  'Satış İade Faturası',
  'Alış İade Faturası',
  'Perakende Satış Faturası',
  'Perakende Satış İade F.',
  'Perakende Satış İade Faturası',
  'Müstahsil Makbuzu',
  'Depo Sayım Eksiği',
  'Depo Sayım Fazlası',
  'Sayım Fişi',
  'Fire Fişi',
  'Sarf Fişi',
  'Üretim Fişi',
  'Ambar Giriş Fişi',
  'Ambar Çıkış Fişi',
] as const;

export interface ZirveStokHareket {
  tarih: string;
  evrakNo: string;
  fisTuru: string;
  yon: 'giris' | 'cikis';
  miktar: number;
  /** Net birim fiyat (kuruş, iskonto sonrası). */
  birimFiyat: number;
  iskonto: number;
  /** Kuruş. */
  tutar: number;
  /** Cari adı ya da açıklama (rapor kısaltabilir). */
  cariAdi: string;
  bakiye: number;
}

export interface ZirveStokKart {
  kod: string;
  ad: string;
  hareketler: ZirveStokHareket[];
  /** "Toplam Tutar" satırı: giriş mik., çıkış mik., bakiye, giriş tutarı, çıkış tutarı. */
  toplam?: { giris: number; cikis: number; bakiye: number; girisTutari: number; cikisTutari: number };
}

export interface ZirveStokSonuc {
  kartlar: ZirveStokKart[];
  uyarilar: string[];
}

const STOK_GIRIS_TURU = /Alış Faturası$|Açılış|Fazlası|Müstahsil|Satış İade|Ambar Giriş|Üretim/;

/** "Stok Ekstresi" raporunu okur. */
export function zirveStokOku(satirlar: ZirveSatir[]): ZirveStokSonuc {
  const kartlar = new Map<string, ZirveStokKart>();
  const uyarilar: string[] = [];
  let k: ZirveStokKart | null = null;
  const turler = [...ZIRVE_STOK_FIS_TURLERI].sort((a, b) => b.length - a.length);
  // Bakiyesi miktarla uyuşmayan satırlar (Zirve aynı gün içinde bakiyeyi farklı sırayla yürütebiliyor).
  const sirasiz = new Set<number>();
  const kartNo = new Map<ZirveStokKart, number>();
  const kartSira = (x: ZirveStokKart) => kartNo.get(x) ?? kartNo.set(x, kartNo.size).get(x)!;
  for (const { metin } of satirlar) {
    const s = bosluk(metin);
    if (!s) continue;
    const b = /^Stok Kodu\s*:\s*(\S+)\s+Stok Adı\s*:\s*(.*)$/.exec(s);
    if (b) {
      const kod = b[1]!;
      k = kartlar.get(kod) ?? null;
      if (!k) kartlar.set(kod, (k = { kod, ad: b[2]!.trim(), hareketler: [] }));
      continue;
    }
    if (!k) continue;
    const t = /^Toplam Tutar\s*:\s*(.*)$/.exec(s);
    if (t) {
      const x = t[1]!.split(' ').filter((y) => SAYI_TAM.test(y));
      if (x.length >= 5)
        k.toplam = { giris: zirveSayi(x[0]!), cikis: zirveSayi(x[1]!), bakiye: zirveSayi(x[2]!), girisTutari: zirveKurus(x[3]!), cikisTutari: zirveKurus(x[4]!) };
      continue;
    }
    const m = new RegExp(String.raw`^(${TARIH})\s+(?:(\d+)\s+)?(.*)$`).exec(s);
    if (!m) continue;
    const govde = m[3]!;
    if (/^Nakli Yekün/.test(govde)) continue;
    let tur: string | undefined = turler.find((x) => govde.startsWith(`${x} `));
    if (!tur) {
      const i = govde.search(/ -?\d/);
      tur = i > 0 ? govde.slice(0, i) : govde;
      uyarilar.push(`Stok ${k.kod}: bilinmeyen fiş türü "${tur}".`);
    }
    const [sol = '', sag = ''] = govde.slice(tur.length).trim().split(/ TL(?: |$)/);
    const miktarlar = sol.trim().split(' ').filter((x) => SAYI_TAM.test(x));
    if (!miktarlar.length) {
      uyarilar.push(`Stok ${k.kod}: okunamayan satır: ${s}`);
      continue;
    }
    const miktar = Math.abs(zirveSayi(miktarlar[0]!));
    const bakiye = miktarlar.length > 1 ? zirveSayi(miktarlar[1]!) : 0;
    // Sağ taraf: dövizli fiyat, net fiyat, [iskonto], tutar; sonra cari adı (adı rakamla başlayabilir: tutar virgüllüdür).
    const p = sag.trim().split(' ').filter(Boolean);
    let i = 0;
    while (i < p.length && i < 4 && SAYI_TAM.test(p[i]!)) i++;
    // Tutar: dövizli ve net fiyattan sonraki son kuruşlu sayı; ondan sonrakiler cari adına aittir ("3 OK GIDA").
    let j = i - 1;
    while (j >= 2 && !PARA_TAM.test(p[j]!)) j--;
    if (j < 2) j = Math.min(i - 1, 2);
    i = j + 1;
    const sayilar = p.slice(0, i);
    const tutar = sayilar.length >= 3 ? zirveKurus(sayilar[sayilar.length - 1]!) : 0;
    const birimFiyat = sayilar.length >= 2 ? zirveKurus(sayilar[1]!) : 0;
    const iskonto = sayilar.length === 4 ? zirveKurus(sayilar[2]!) : 0;
    const onceki = k.hareketler.length ? k.hareketler[k.hareketler.length - 1]!.bakiye : 0;
    const fark = Math.round((bakiye - onceki) * 1000) / 1000;
    const tutarli = Math.abs(Math.abs(fark) - miktar) < 0.0005 && fark !== 0;
    const yon: 'giris' | 'cikis' = tutarli ? (fark > 0 ? 'giris' : 'cikis') : STOK_GIRIS_TURU.test(tur) ? 'giris' : 'cikis';
    if (!tutarli) sirasiz.add(k.hareketler.length + 1e6 * kartSira(k));
    k.hareketler.push({
      tarih: zirveTarih(m[1]!),
      evrakNo: (m[2] ?? '').replace(/^0+(?=\d)/, ''),
      fisTuru: tur,
      yon,
      miktar,
      birimFiyat,
      iskonto,
      tutar,
      cariAdi: p.slice(i).join(' '),
      bakiye,
    });
  }
  // Bakiyesi uyuşmayan satırlar fiş türüne göre yön alır; kartın "Toplam Tutar" satırındaki giriş miktarını
  // tutturmak gerekirse bu satırlardan en az sayıda olanların yönü çevrilir.
  const binde = (n: number) => Math.round(n * 1000);
  for (const x of kartlar.values()) {
    const no = kartSira(x);
    const supheli = x.hareketler.filter((_, n) => sirasiz.has(n + 1e6 * no));
    if (!supheli.length || !x.toplam) continue;
    const giris = x.hareketler.reduce((a, r) => a + (r.yon === 'giris' ? binde(r.miktar) : 0), 0);
    const fark = binde(x.toplam.giris) - giris;
    if (fark === 0) continue;
    const etki = supheli.map((r) => (r.yon === 'giris' ? -1 : 1) * binde(r.miktar));
    // En az çevirmeyle (en çok 4 satır) farkı kapatan seçim.
    const ara = (bas: number, kalan: number, derinlik: number, secim: number[]): number[] | null => {
      if (kalan === 0) return secim;
      if (!derinlik) return null;
      for (let n = bas; n < etki.length; n++) {
        const r = ara(n + 1, kalan - etki[n]!, derinlik - 1, [...secim, n]);
        if (r) return r;
      }
      return null;
    };
    let secim: number[] | null = null;
    for (let d = 1; d <= 4 && !secim; d++) secim = ara(0, fark, d, []);
    if (secim) for (const n of secim) supheli[n]!.yon = supheli[n]!.yon === 'giris' ? 'cikis' : 'giris';
    if (!secim) uyarilar.push(`Stok ${x.kod} ${x.ad}: ${supheli.length} satırın yönü Zirve toplamlarıyla tutturulamadı.`);
  }
  return { kartlar: [...kartlar.values()], uyarilar };
}

/* ------------------------------------------------------------------ */
/* Çek ve senet listesi                                                 */
/* ------------------------------------------------------------------ */

export interface ZirveCekKaydi {
  portfoyNo: string;
  vadeTarihi: string;
  /** "Çekimiz", "Müş.Çeki", "Müş.Senedi"… */
  tur: string;
  cekNo: string;
  /** "Ödendi", "Çekimiz", "İade Alınan", "Portföyde", "Tahsil Edildi"… */
  durum: string;
  tutar: number;
  cariAdi: string;
  banka: string;
  borclu: string;
  /** Carilere göre raporda bölümden bilinir: true = verilen (kendi) çek, false = alınan (müşteri) çeki. */
  kendi?: boolean;
  /** Carilere göre raporda carinin Zirve kodu. */
  cariKodu?: string;
  /** Giriş tarihi (bordro tarihi). */
  girisTarihi?: string;
  bordroNo?: string;
}

export interface ZirveCekListesiSonuc {
  cekler: ZirveCekKaydi[];
  toplam?: number;
  uyarilar: string[];
}

const BANKA_ADI = /(ZİRAAT|HALK|VAKIF|GARANTİ|İŞ BANK|İŞBANK|AKBANK|QNB|FİNANS|KUVEYT|YAPI KREDİ|DENİZ|TEB|ING|ŞEKER|ALBARAKA|TÜRKİYE FİNANS|EMLAK|ODEA|FİBA|ANADOLU)/;

/**
 * Çek raporunu okur: "Carilere Göre Çek/Senet Kayıtları" (önerilen; alınan ve verilen çekler cari koduyla)
 * ya da eski "Çek ve Senet Listesi". Aynı çek birden çok durum satırıyla gelebilir; hepsi döner.
 */
export function zirveCekListesiOku(satirlar: ZirveSatir[]): ZirveCekListesiSonuc {
  if (satirlar.slice(0, 20).some((s) => /Carilere Göre Çek/i.test(s.metin))) return zirveCarilereGoreCekOku(satirlar);
  const cekler: ZirveCekKaydi[] = [];
  const uyarilar: string[] = [];
  let toplam: number | undefined;
  let sutun: { cari: number; banka: number; borclu: number; kefil: number } | null = null;
  const SATIR = new RegExp(String.raw`^\d+\s+(\S+)\s+(${TARIH})\s+(\S+)\s+(\S*)\s+(.+?)\s+TL\s+TL\s+(?:([\d.,]+)\s+)?(\d{1,3}(?:\.\d{3})*,\d{2})(?:\s+(.*))?$`);
  for (const satir of satirlar) {
    const s = bosluk(satir.metin);
    if (/^Sıra\s+Portföy No/.test(s) && satir.parcalar?.length) {
      const x = (e: string) => satir.parcalar!.find((p) => p.s.trim().startsWith(e))?.x ?? NaN;
      const c = { cari: x('Cari'), banka: x('Banka'), borclu: x('Borçlu'), kefil: x('Kefil') };
      sutun = Number.isFinite(c.cari) && Number.isFinite(c.banka) ? c : null;
      continue;
    }
    const t = /^Toplam Tutarlar\s*:\s*([\d.,]+)/.exec(s);
    if (t) {
      toplam = (toplam ?? 0) + zirveKurus(t[1]!);
      continue;
    }
    const m = SATIR.exec(s);
    if (!m) continue;
    const kayit: ZirveCekKaydi = {
      portfoyNo: m[1]!,
      vadeTarihi: zirveTarih(m[2]!),
      tur: m[3]!,
      cekNo: m[4]!,
      durum: m[5]!.trim(),
      tutar: zirveKurus(m[7]!),
      cariAdi: '',
      banka: '',
      borclu: '',
    };
    const kalan = (m[8] ?? '').trim();
    if (sutun && satir.parcalar?.length) {
      // Sütunlar başlık konumlarından: tutardan sonraki parçalar x konumuna göre dağıtılır.
      const tutarParca = satir.parcalar.findIndex((p) => p.s.trim() === m[7]);
      const alanlar: Record<'cari' | 'banka' | 'borclu', string[]> = { cari: [], banka: [], borclu: [] };
      for (const p of satir.parcalar.slice(tutarParca + 1)) {
        const x = p.x + 1;
        const alan = x >= sutun.kefil ? null : x >= sutun.borclu ? 'borclu' : x >= sutun.banka ? 'banka' : x >= sutun.cari - 2 ? 'cari' : null;
        if (alan) alanlar[alan].push(p.s.trim());
      }
      kayit.cariAdi = alanlar.cari.join(' ');
      kayit.banka = alanlar.banka.join(' ');
      kayit.borclu = alanlar.borclu.join(' ');
    } else {
      // Düz metin: banka adı bilinen banka kelimesiyle başlar.
      const b = BANKA_ADI.exec(kalan);
      kayit.cariAdi = b ? kalan.slice(0, b.index).trim() : kalan;
      kayit.banka = b ? kalan.slice(b.index).trim() : '';
    }
    cekler.push(kayit);
  }
  if (!cekler.length) uyarilar.push('Çek listesinde çek satırı bulunamadı.');
  return { cekler, toplam, uyarilar };
}

const CEK_DURUMLARI = ['Tahsil Edildi', 'İade Edilen', 'İade Alınan', 'Ciro Edildi', 'Portföyde', 'Ödendi', 'Çekimiz', 'Karşılıksız', 'Bankada', 'Teminatta', 'Protestolu'];

/**
 * "Carilere Göre Çek/Senet Kayıtları": "Alınan Çek/Senetler" ve "Verilen Çek/Senetler" bölümleri, her birinde
 * "KOD - CARİ ADI" başlığı altında çek satırları. Giriş tarihi / bordro no çek satırının üstünde ve altında
 * ayrı satırlardadır; durum ("Tahsil / Edildi") da bu satırlara bölünebilir.
 */
function zirveCarilereGoreCekOku(satirlar: ZirveSatir[]): ZirveCekListesiSonuc {
  const cekler: ZirveCekKaydi[] = [];
  const uyarilar: string[] = [];
  let toplam = 0;
  let kendi: boolean | null = null;
  let cari: { kod: string; ad: string } | null = null;
  let ust: string | null = null;
  let son: ZirveCekKaydi | null = null;
  let sonDurumEksik = '';
  const SATIR = new RegExp(String.raw`^(\d+) - (${TARIH}) (\S+) (\d+)\s*(.*?)\s*TL ([\d.]+,\d{2})\s*--\s*(.*)$`);
  const UST = new RegExp(String.raw`^(${TARIH}) \/\s*(.*)$`);
  const temizBanka = (b: string) => b.replace(/(^|\s)-(\s+-)*(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  for (const satir of satirlar) {
    const s = bosluk(satir.metin);
    if (!s) continue;
    if (/^Alınan Çek\/Senetler$/i.test(s)) {
      kendi = false;
      cari = null;
      continue;
    }
    if (/^Verilen Çek\/Senetler$/i.test(s)) {
      kendi = true;
      cari = null;
      continue;
    }
    if (/^--|^Vade Tür|^\d+\/\d+$|^\d{2}\.\d{2}\.\d{4} - \d{2}:\d{2}/.test(s)) continue;
    const t = /^Toplamlar\s*:\s*([\d.]+,\d{2})/.exec(s);
    if (t) {
      toplam += zirveKurus(t[1]!);
      continue;
    }
    const m = SATIR.exec(s);
    if (m) {
      if (kendi === null || !cari) {
        uyarilar.push(`Çek raporu: "${s}" satırının bölümü ya da carisi bulunamadı.`);
        continue;
      }
      const u = ust ? UST.exec(ust) : null;
      let ustKalan = u?.[2] ?? '';
      let durum = m[7]!.trim();
      sonDurumEksik = '';
      if (!durum) {
        // Durumun ilk kelimesi üst satırın sonunda, kalanı alt satırda.
        const k = /(\S+)$/.exec(ustKalan);
        if (k && CEK_DURUMLARI.some((d) => d.startsWith(k[1]! + ' '))) {
          sonDurumEksik = k[1]!;
          ustKalan = ustKalan.slice(0, k.index);
        }
      }
      son = {
        portfoyNo: m[4]!,
        vadeTarihi: zirveTarih(m[2]!),
        tur: m[3]!,
        cekNo: '',
        durum: durum || sonDurumEksik,
        tutar: zirveKurus(m[6]!),
        cariAdi: cari.ad,
        banka: temizBanka(`${ustKalan} ${m[5] ?? ''}`),
        borclu: '',
        kendi,
        cariKodu: cari.kod,
        ...(u ? { girisTarihi: zirveTarih(u[1]!) } : {}),
      };
      cekler.push(son);
      ust = null;
      continue;
    }
    if (UST.test(s)) {
      ust = s;
      continue;
    }
    const alt = /^(\d{6,})(?:\s+(.*))?$/.exec(s);
    if (alt && son && !son.bordroNo) {
      son.bordroNo = alt[1]!;
      let kalan = (alt[2] ?? '').trim();
      if (sonDurumEksik) {
        const k = /(\S+)$/.exec(kalan);
        const aday = k ? `${sonDurumEksik} ${k[1]}` : '';
        if (k && CEK_DURUMLARI.includes(aday)) {
          son.durum = aday;
          kalan = kalan.slice(0, k.index).trim();
        }
        sonDurumEksik = '';
      }
      if (kalan) son.banka = temizBanka(`${son.banka} ${kalan}`);
      continue;
    }
    const c = /^(\S+) - (.+)$/.exec(s);
    if (c && kendi !== null) {
      cari = { kod: c[1]!, ad: c[2]!.trim() };
      son = null;
      continue;
    }
  }
  if (!cekler.length) uyarilar.push('Çek raporunda çek satırı bulunamadı.');
  const okunan = cekler.reduce((a, c) => a + c.tutar, 0);
  if (toplam && okunan !== toplam) uyarilar.push(`Çek raporu: okunan çeklerin toplamı (${okunan / 100}) rapordaki cari toplamlarıyla (${toplam / 100}) tutmuyor.`);
  for (const c of cekler) if (!CEK_DURUMLARI.includes(c.durum)) uyarilar.push(`Çek raporu: portföy ${c.portfoyNo} çekinin durumu tanınmadı ("${c.durum}").`);
  return { cekler, toplam: toplam || undefined, uyarilar };
}
