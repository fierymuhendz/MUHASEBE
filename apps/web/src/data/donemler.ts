/**
 * Çalışma yılları (dönemler) ve yıl devri.
 *
 * Her yılın verisi ayrı ve kendi içinde tutarlıdır (`Donemler.yillar[yil]` = o yılın deposu). Kartlar
 * (cari, kasa, banka hesabı, stok) yıllar arasında kopyalanır; hareketler yalnızca kendi yılında durur.
 *
 * Devir: N yılındayken seçilen kalemler N+1 yılına 01.01.N+1 tarihli AÇILIŞ FİŞİ (`devir` satırı) olarak yazılır.
 * - Kasa / banka / cari bakiyeleri → ilgili hesaba devir satırı (karşı hesap yok).
 * - Stok → kalan miktar, ortalama maliyetle devir girişi.
 * - Açık çekler (portföydeki alınan, ödenmemiş verilen kendi çekimiz) → yeni yılın çek listesine aynen.
 * - Vadeli / açık hesap faturalar (kalanı olan) → yeni yılda yalnızca vade takibinde (`devredenFaturalar`).
 * Devir tekrar yapılabilir: aynı kaynaktan önceki devir fişleri silinip güncel bakiyelerle yeniden yazılır;
 * yeni yılda girilen diğer kayıtlar etkilenmez.
 */
import { bakiyesiSifirCariler, faturaTakipListesi, stokYuruyen, type BankaHareket, type CariHareket, type Cek, type Fatura, type FaturaOdemeIsareti, type KasaHareket, type StokHareket } from '@muhasebe/shared';
import type { State } from './cariStore';

export const DEVIR_KALEMLERI = ['kasa', 'banka', 'cari', 'stok', 'cek', 'fatura'] as const;
export type DevirKalemi = (typeof DEVIR_KALEMLERI)[number];
export type DevirSecimi = Record<DevirKalemi, boolean>;

export const DEVIR_ETIKET: Record<DevirKalemi, { baslik: string; aciklama: string }> = {
  kasa: { baslik: 'Kasa bakiyeleri', aciklama: 'Her kasanın yıl sonu bakiyesi kasa açılış fişi olur.' },
  banka: { baslik: 'Banka bakiyeleri', aciklama: 'Her banka hesabının yıl sonu bakiyesi hesap açılış fişi olur.' },
  cari: { baslik: 'Cari bakiyeleri', aciklama: 'Borçlu / alacaklı carilerin bakiyesi cari açılış fişi olur.' },
  stok: { baslik: 'Stok miktarları', aciklama: 'Kalan miktar ortalama maliyetle stok açılış girişi olur.' },
  cek: { baslik: 'Açık çekler', aciklama: 'Portföydeki alınan çekler ve ödenmemiş kendi çeklerimiz yeni yılda takip edilir.' },
  fatura: { baslik: 'Vadeli / açık hesap faturalar', aciklama: 'Ödenmemiş kalanı olan faturalar yeni yılın vade takibinde görünür.' },
};

/** Yeni yılda yapılan devrin özeti (tekrar devirde öncekini bulmak için). */
export interface DevirKaydi {
  kaynakYil: number;
  zaman: string;
  kullanici: string;
  secim: DevirSecimi;
  /** Devredilen çeklerin kimlikleri (tekrar devirde artık açık olmayanları kaldırmak için). */
  cekIdleri: string[];
}

export interface Donemler {
  yillar: Record<string, State>;
}

/* ------------------------------------------------------------------ */
/* Yıl sonu bakiyeleri (devir önizlemesi)                               */
/* ------------------------------------------------------------------ */

export function devirHesapla(k: State, yil: number) {
  const topla = <T,>(xs: T[], anahtar: (x: T) => string, deger: (x: T) => number) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(anahtar(x), (m.get(anahtar(x)) ?? 0) + deger(x));
    return m;
  };
  const kasaB = topla(k.kasaHareketleri, (h) => h.kasaId, (h) => h.giris - h.cikis);
  const bankaB = topla(k.bankaHareketleri, (h) => h.bankaHesapId, (h) => h.giris - h.cikis);
  const cariB = topla(k.hareketler, (h) => h.cariId, (h) => h.borc - h.alacak);
  const kasa = k.kasalar.map((x) => ({ kart: x, bakiye: kasaB.get(x.id) ?? 0 })).filter((x) => x.bakiye !== 0);
  const banka = k.bankaHesaplari.map((x) => ({ kart: x, bakiye: bankaB.get(x.id) ?? 0 })).filter((x) => x.bakiye !== 0);
  const cari = k.cariler.map((x) => ({ kart: x, bakiye: cariB.get(x.id) ?? 0 })).filter((x) => x.bakiye !== 0);
  const stok = k.stoklar
    .filter((x) => x.tur !== 'hizmet')
    .map((x) => ({ kart: x, ozet: stokYuruyen(k.stokHareketleri.filter((h) => h.stokId === x.id)).ozet }))
    .filter((x) => x.ozet.kalan > 0);
  const cek = k.cekler.filter((c) => c.durum === 'portfoy' || c.durum === 'verildi');
  const fatura = faturaTakipListesi([...k.faturalar, ...k.devredenFaturalar], k.faturaOdemeleri, `${yil}-12-31`, false, bakiyesiSifirCariler(k.hareketler)).filter((t) => t.kalan > 0);
  return { kasa, banka, cari, stok, cek, fatura };
}

/**
 * Yapılmış devir güncel mi? Kaynak yıl devirden sonra değiştiyse (ör. eski yıla fatura girildi) yeni yılın açılış
 * fişleri bayat kalır. Devredilmiş kalemlerin bugünkü kaynak bakiyesiyle hedefteki devir fişleri karşılaştırılır;
 * farklı olanların açıklaması döner (boş = güncel ya da hiç devir yapılmamış).
 */
export function devirFarklari(kaynak: State, kaynakYil: number, hedef: State): string[] {
  const kayit = hedef.devirler.find((d) => d.kaynakYil === kaynakYil);
  if (!kayit) return [];
  const p = `devir-${kaynakYil}-`;
  const h = devirHesapla(kaynak, kaynakYil);
  const farklar: string[] = [];
  const karsilastir = (ad: string, beklenen: Map<string, number>, mevcut: Map<string, number>) => {
    const ids = new Set([...beklenen.keys(), ...mevcut.keys()]);
    let n = 0;
    for (const id of ids) if ((beklenen.get(id) ?? 0) !== (mevcut.get(id) ?? 0)) n++;
    if (n) farklar.push(`${ad}: ${n} hesabın bakiyesi devirden sonra değişti`);
  };
  const harita = <T,>(xs: T[], k: (x: T) => string, v: (x: T) => number) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(k(x), (m.get(k(x)) ?? 0) + v(x));
    return m;
  };
  if (kayit.secim.kasa) {
    karsilastir('Kasa', new Map(h.kasa.map((x) => [x.kart.id, x.bakiye])), harita(hedef.kasaHareketleri.filter((x) => x.islemId.startsWith(p)), (x) => x.kasaId, (x) => x.giris - x.cikis));
  }
  if (kayit.secim.banka) {
    karsilastir('Banka', new Map(h.banka.map((x) => [x.kart.id, x.bakiye])), harita(hedef.bankaHareketleri.filter((x) => x.islemId.startsWith(p)), (x) => x.bankaHesapId, (x) => x.giris - x.cikis));
  }
  if (kayit.secim.cari) {
    karsilastir('Cari', new Map(h.cari.map((x) => [x.kart.id, x.bakiye])), harita(hedef.hareketler.filter((x) => x.islemId.startsWith(p)), (x) => x.cariId, (x) => x.borc - x.alacak));
  }
  if (kayit.secim.stok) {
    karsilastir('Stok', new Map(h.stok.map((x) => [x.kart.id, Math.round(x.ozet.kalan * 1000)])), harita(hedef.stokHareketleri.filter((x) => x.islemId.startsWith(p)), (x) => x.stokId, (x) => Math.round(x.miktar * 1000)));
  }
  return farklar;
}

/* ------------------------------------------------------------------ */
/* Devri uygula                                                         */
/* ------------------------------------------------------------------ */

function seri(onek: string, liste: { belgeNo: string }[]) {
  let max = 0;
  for (const h of liste) if (h.belgeNo.startsWith(onek)) max = Math.max(max, Number(h.belgeNo.slice(onek.length)) || 0);
  return () => `${onek}${String(++max).padStart(4, '0')}`;
}

/** Eksik kartları ekler (mevcut kartlar yeni yıldaki haliyle kalır). */
function kartBirlestir<T extends { id: string }>(hedef: T[], kaynak: T[], uyarla: (x: T) => T = (x) => x) {
  const var_ = new Set(hedef.map((x) => x.id));
  return [...hedef, ...kaynak.filter((x) => !var_.has(x.id)).map(uyarla)];
}

/** Yeni (boş) yıl: kartlar önceki yıldan kopyalanır, hareket yoktur. */
export function yeniYilDurumu(bos: State, onceki?: State): State {
  if (!onceki) return { ...bos };
  return {
    ...bos,
    cariler: [...onceki.cariler],
    kasalar: kartBirlestir([...onceki.kasalar], bos.kasalar),
    bankaHesaplari: [...onceki.bankaHesaplari],
    stoklar: [...onceki.stoklar],
    cariTurleri: onceki.cariTurleri ?? bos.cariTurleri,
  };
}

/**
 * `kaynak` (N yılı) verisinden seçilen kalemleri `hedef` (N+1 yılı) deposuna açılış fişi olarak yazar.
 * Aynı kaynaktan önceki devir kayıtları önce kaldırılır (tekrar devir = güncelleme).
 */
export function devirUygula(kaynak: State, kaynakYil: number, hedef: State, secim: DevirSecimi, kullanici: string, zaman = new Date().toISOString()): State {
  const yeniYil = kaynakYil + 1;
  const p = `devir-${kaynakYil}-`;
  const tarih = `${yeniYil}-01-01`;
  const aciklama = `${kaynakYil} yılından devir`;
  const devirMi = (x: { islemId: string }) => x.islemId.startsWith(p);
  const h = devirHesapla(kaynak, kaynakYil);
  const onceki = hedef.devirler.find((d) => d.kaynakYil === kaynakYil);

  // 1) Önceki devrin fişlerini çıkar.
  const s: State = {
    ...hedef,
    hareketler: hedef.hareketler.filter((x) => !devirMi(x)),
    kasaHareketleri: hedef.kasaHareketleri.filter((x) => !devirMi(x)),
    bankaHareketleri: hedef.bankaHareketleri.filter((x) => !devirMi(x)),
    stokHareketleri: hedef.stokHareketleri.filter((x) => !devirMi(x)),
    faturaOdemeleri: hedef.faturaOdemeleri.filter((x) => !x.id.startsWith(p)),
  };

  // 2) Kartlar: yeni yılda olmayanlar eklenir (hepsi; açılış fişleri kartsız olamaz).
  const varsayilanKasaVar = s.kasalar.some((x) => x.varsayilan);
  s.cariler = kartBirlestir(s.cariler, kaynak.cariler);
  s.kasalar = kartBirlestir(s.kasalar, kaynak.kasalar, (x) => (varsayilanKasaVar ? { ...x, varsayilan: false } : x));
  // Yeni yılda zaten varsayılan hesap varsa devirle gelen hesap varsayılan olmaz (varsayılan tektir).
  const varsayilanBankaVar = s.bankaHesaplari.some((x) => x.varsayilan);
  s.bankaHesaplari = kartBirlestir(s.bankaHesaplari, kaynak.bankaHesaplari, (x) => (varsayilanBankaVar ? { ...x, varsayilan: false } : x));
  s.stoklar = kartBirlestir(s.stoklar, kaynak.stoklar);

  // 3) Açılış fişleri.
  if (secim.kasa) {
    const no = seri(`DVR-${yeniYil}-`, s.kasaHareketleri);
    s.kasaHareketleri = [
      ...s.kasaHareketleri,
      ...h.kasa.map(({ kart, bakiye }): KasaHareket => ({ id: `${p}kh-${kart.id}`, islemId: `${p}kasa-${kart.id}`, islemTuru: 'devir', kasaId: kart.id, tarih, belgeNo: no(), aciklama, giris: Math.max(0, bakiye), cikis: Math.max(0, -bakiye) })),
    ];
  }
  if (secim.banka) {
    const no = seri(`DVR-${yeniYil}-`, s.bankaHareketleri);
    s.bankaHareketleri = [
      ...s.bankaHareketleri,
      ...h.banka.map(({ kart, bakiye }): BankaHareket => ({
        id: `${p}bh-${kart.id}`,
        islemId: `${p}banka-${kart.id}`,
        islemTuru: 'devir',
        bankaHesapId: kart.id,
        tarih,
        belgeNo: no(),
        aciklama,
        giris: Math.max(0, bakiye),
        cikis: Math.max(0, -bakiye),
      })),
    ];
  }
  if (secim.cari) {
    const no = seri(`DVR-${yeniYil}-`, s.hareketler);
    s.hareketler = [
      ...s.hareketler,
      ...h.cari.map(({ kart, bakiye }): CariHareket => ({
        id: `${p}h-${kart.id}`,
        islemId: `${p}cari-${kart.id}`,
        islemTuru: 'devir',
        cariId: kart.id,
        tarih,
        belgeNo: no(),
        aciklama: bakiye > 0 ? `${aciklama} (borçlu)` : `${aciklama} (alacaklı)`,
        borc: Math.max(0, bakiye),
        alacak: Math.max(0, -bakiye),
      })),
    ];
  }
  if (secim.stok) {
    const no = seri(`DVR-${yeniYil}-`, s.stokHareketleri);
    s.stokHareketleri = [
      ...s.stokHareketleri,
      ...h.stok.map(({ kart, ozet }): StokHareket => ({
        id: `${p}sh-${kart.id}`,
        islemId: `${p}stok-${kart.id}`,
        stokId: kart.id,
        tarih,
        belgeNo: no(),
        hareketTuru: 'devir',
        miktar: ozet.kalan,
        birimFiyat: Math.round(ozet.ortalamaMaliyet),
        tutar: Math.round(ozet.deger),
        aciklama,
      })),
    ];
  }

  // 4) Açık çekler: yeni yılda zaten varsa (orada işlem görmüş olabilir) olduğu gibi kalır.
  const acikCekler = secim.cek ? h.cek : [];
  const acikIdler = new Set(acikCekler.map((c) => c.id));
  const yeniIslemler = new Set([...s.hareketler, ...s.kasaHareketleri, ...s.bankaHareketleri].map((x) => x.islemId));
  const cekKullanildi = (c: Cek) => s.kasaHareketleri.some((x) => x.cekId === c.id) || (!!c.cikisIslemId && yeniIslemler.has(c.cikisIslemId));
  const oncekiCekler = new Set(onceki?.cekIdleri ?? []);
  s.cekler = kartBirlestir(
    s.cekler.filter((c) => !(oncekiCekler.has(c.id) && !acikIdler.has(c.id) && !cekKullanildi(c))),
    acikCekler,
  );

  // 5) Vadeli / açık hesap faturalar: yalnızca vade takibi için kopya; önceki yıllarda ödenen/iade edilen kısım tek işaret olarak.
  const faturalar: Fatura[] = secim.fatura ? h.fatura.map((t) => ({ ...t.fatura, devirYili: t.fatura.devirYili ?? kaynakYil })) : [];
  const faturaIdleri = new Set(faturalar.map((f) => f.id));
  const isaretler: FaturaOdemeIsareti[] = secim.fatura
    ? h.fatura
        .filter((t) => t.tutar - t.kalan > 0)
        .map((t) => ({
          id: `${p}fo-${t.fatura.id}`,
          faturaId: t.fatura.id,
          tarih: `${kaynakYil}-12-31`,
          tutar: t.tutar - t.kalan,
          aciklama: `${kaynakYil} yılı sonuna kadar ödenen / iade edilen`,
          kullanici,
          zaman,
        }))
    : [];
  s.devredenFaturalar = faturalar;
  // Yeni yılda devreden faturalara düşülen işaretler korunur; artık devredilmeyen faturalarınki kaldırılır.
  const devredenOnceki = new Set(hedef.devredenFaturalar.map((f) => f.id));
  s.faturaOdemeleri = [...s.faturaOdemeleri.filter((x) => !devredenOnceki.has(x.faturaId) || faturaIdleri.has(x.faturaId)), ...isaretler];

  s.devirler = [...s.devirler.filter((d) => d.kaynakYil !== kaynakYil), { kaynakYil, zaman, kullanici, secim, cekIdleri: acikCekler.map((c) => c.id) }];
  return s;
}

/* ------------------------------------------------------------------ */
/* Mevcut (tek yıllık) veriyi yıllara ayırma                            */
/* ------------------------------------------------------------------ */

/**
 * Yıllara ayrılmadan önce kaydedilmiş veriyi işlem tarihlerine göre yıllara dağıtır. Hiçbir kayıt atılmaz:
 * - Tüm kayıtlar tek yıldaysa (en olası durum) her şey o yıla gider.
 * - Birden çok yıl varsa her işlem (aynı islemId'li tüm satırlar) kendi tarihinin yılına, kartlar her yıla,
 *   çekler giriş/çıkış işleminin yılına, belgeler işlemleriyle, ödeme işaretleri faturalarıyla gider.
 *   Son silinenler en son yıla yazılır.
 * - Hiç işlem yoksa veri `varsayilanYil`'a yazılır.
 */
export function donemlereAyir(v: State, varsayilanYil: number): Record<string, State> {
  const yilOf = (t: string | undefined) => (t && /^\d{4}/.test(t) ? Number(t.slice(0, 4)) : undefined);
  const islemYili = new Map<string, number>();
  const kaydet = (islemId: string, tarih: string) => {
    const y = yilOf(tarih);
    if (y === undefined) return;
    const o = islemYili.get(islemId);
    if (o === undefined || y < o) islemYili.set(islemId, y);
  };
  for (const x of [...v.hareketler, ...v.kasaHareketleri, ...v.bankaHareketleri, ...v.stokHareketleri, ...v.faturalar]) kaydet(x.islemId, x.tarih);
  const yillar = new Set(islemYili.values());
  if (yillar.size <= 1) return { [String([...yillar][0] ?? varsayilanYil)]: v };

  const sirali = [...yillar].sort((a, b) => a - b);
  const son = sirali[sirali.length - 1]!;
  const kayitYili = (x: { islemId: string; tarih: string }) => islemYili.get(x.islemId) ?? yilOf(x.tarih) ?? son;
  const faturaYili = new Map(v.faturalar.map((f) => [f.id, kayitYili(f)]));
  const sonuc: Record<string, State> = {};
  for (const y of sirali) {
    sonuc[String(y)] = {
      ...v,
      hareketler: v.hareketler.filter((x) => kayitYili(x) === y),
      kasaHareketleri: v.kasaHareketleri.filter((x) => kayitYili(x) === y),
      bankaHareketleri: v.bankaHareketleri.filter((x) => kayitYili(x) === y),
      stokHareketleri: v.stokHareketleri.filter((x) => kayitYili(x) === y),
      faturalar: v.faturalar.filter((x) => kayitYili(x) === y),
      cekler: v.cekler.filter((c) => (islemYili.get(c.girisIslemId ?? '') ?? islemYili.get(c.cikisIslemId ?? '') ?? son) === y),
      belgeler: v.belgeler.filter((b) => (islemYili.get(b.islemId) ?? son) === y),
      faturaOdemeleri: v.faturaOdemeleri.filter((o) => (faturaYili.get(o.faturaId) ?? son) === y),
      devredenFaturalar: y === son ? v.devredenFaturalar : [],
      silinenler: y === son ? v.silinenler : [],
      devirler: y === son ? v.devirler : [],
    };
  }
  return sonuc;
}
