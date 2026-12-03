/**
 * Zirve Finansman'dan içe aktarma: okunan raporlardan (bkz. `packages/shared/src/zirve.ts`) depoya yazılacak
 * paketi hazırlar ve depoya uygular.
 *
 * Kurallar:
 *  - Kimlikler Zirve'deki cari kodu + tarih + evrak türü + evrak no'dan türetilir (`zirve_<kod>_…`).
 *    Aynı rapor tekrar aktarılırsa o carilerin önceki Zirve kayıtları yenileriyle DEĞİŞİR; çift kayıt oluşmaz.
 *    Elle girilmiş kayıtlara ve rapora girmeyen carilere dokunulmaz.
 *  - Cari kartı Zirve koduyla eşleşir: aynı kodlu kart varsa güncellenir, yoksa açılır.
 *  - Önceki yıldan devir (Açılış Fişi) `devir` satırı olur. Faturalar satırlarıyla (KDV/indirim dahil) gelir;
 *    tutar her zaman Zirve ekstresindeki tutardır.
 *  - Tahsilat/ödeme fişleri ve havaleler yalnızca cari ekstresine yazılır (kasa/banka raporları ayrıca aktarılacak).
 *  - Stok kartları açılır ama fatura satırları stok hareketi oluşturmaz (Zirve'deki stok miktarları henüz yok).
 *  - Vade takibi: ekstredeki tahsilat/ödemeler faturalara eskiden yeniye (FIFO) eşleştirilir; ödenmiş görünen
 *    faturalara "Zirve aktarımı" ödeme işareti düşülür, böylece takipte yalnızca gerçekten açık faturalar kalır.
 */
import {
  CARI_ISLEM_ETIKET,
  faturaHesapla,
  faturaSatirHesapla,
  type CariHareket,
  type CariIslemTuru,
  type CariKart,
  type Cek,
  type Fatura,
  type FaturaGirisi,
  type FaturaOdemeIsareti,
  type FaturaSatiri,
  type FaturaTuru,
  type StokKart,
  type ZirveCariBilgi,
  type ZirveEkstreSonuc,
  type ZirveHareket,
} from '@muhasebe/shared';
import type { State } from './cariStore';

/** Depoya tek seferde yazılan aktarım paketi (veri; aksiyon olarak saklanabilir). */
export interface ZirvePaket {
  /** Kayıtları yenilenen carilerin kod kısaltmaları (`zirve_<kod>_` öneki). */
  kodlar: string[];
  cariler: CariKart[];
  stoklar: StokKart[];
  hareketler: CariHareket[];
  faturalar: Fatura[];
  cekler: Cek[];
  faturaOdemeleri: FaturaOdemeIsareti[];
}

export interface ZirveCariKontrol {
  kod: string;
  ad: string;
  hareket: number;
  /** Zirve'nin son bakiyesi (kuruş, + borçlu). */
  zirveBakiye: number;
  /** Aktarım sonrası bu programdaki bakiye. */
  bakiye: number;
  tamam: boolean;
}

export interface ZirveOnizleme {
  paket: ZirvePaket;
  yeniCari: number;
  guncellenenCari: number;
  yeniStok: number;
  hareketSayisi: number;
  faturaSayisi: number;
  devirSayisi: number;
  cekSayisi: number;
  acikFatura: number;
  /** Bu yıl dışında kalan ve aktarılmayan hareketler. */
  yilDisi: number;
  /** Daha önce aktarılmış ve yenilenecek kayıt sayısı. */
  yenilenecek: number;
  kontroller: ZirveCariKontrol[];
  uyarilar: string[];
}

export const ZIRVE_KULLANICI = 'Zirve aktarımı';

/** Kod → kimliklerde güvenle kullanılabilir kısaltma (alt çizgi ayraçtır). */
const kodSlug = (kod: string) => kod.replace(/[^A-Za-z0-9.-]/g, '-');

const TUR_KISA: Record<string, string> = {
  'Açılış Fişi': 'AC',
  'Satış Faturası': 'SF',
  'Alış Faturası': 'AF',
  'Satış İade Faturası': 'SIF',
  'Alış İade Faturası': 'AIF',
  'Perakende Satış Faturası': 'PSF',
  'Müstahsil Makbuzu': 'MM',
  'Tahsilat Fişi': 'TF',
  'Ödeme Fişi': 'OF',
  'Gelen Havale': 'GH',
  'Gönderilen Havale': 'GNH',
  'Borç Dekontu': 'BD',
  'Alacak Dekontu': 'AD',
  'Çek-Senet Girişi': 'CG',
  'Çek-Senet Çıkışı': 'CC',
};

const FATURA_TUR: Record<string, FaturaTuru> = {
  'Satış Faturası': 'satis-faturasi',
  'Alış Faturası': 'alis-faturasi',
  'Satış İade Faturası': 'satis-iade-faturasi',
  'Alış İade Faturası': 'alis-iade-faturasi',
  'Perakende Satış Faturası': 'perakende-satis-faturasi',
  'Müstahsil Makbuzu': 'mustahsil-makbuzu',
};

const ISLEM_TUR: Record<string, CariIslemTuru> = {
  'Açılış Fişi': 'devir',
  'Tahsilat Fişi': 'tahsilat',
  'Gelen Havale': 'tahsilat',
  'Ödeme Fişi': 'odeme',
  'Gönderilen Havale': 'odeme',
  'Borç Dekontu': 'borc-dekontu',
  'Alacak Dekontu': 'alacak-dekontu',
  'Çek-Senet Girişi': 'cek-giris',
  'Çek-Senet Çıkışı': 'cek-cikis',
};

/** Faturanın beklenen cari yönü (ters yönlü kayıt fatura yerine dekont olarak alınır). */
const FATURA_YON: Record<FaturaTuru, 'borc' | 'alacak'> = {
  'satis-faturasi': 'borc',
  'alis-faturasi': 'alacak',
  'satis-iade-faturasi': 'alacak',
  'alis-iade-faturasi': 'borc',
  'perakende-satis-faturasi': 'borc',
  'perakende-satis-iade-faturasi': 'alacak',
  'mustahsil-makbuzu': 'alacak',
};

/** islemId'den Zirve cari kod kısaltmasını çıkarır (Zirve kaydı değilse undefined). */
export function zirveKodu(islemId: string | undefined): string | undefined {
  if (!islemId?.startsWith('zirve_')) return undefined;
  return islemId.split('_')[1];
}

const buyukHarf = (s: string) => s.toLocaleUpperCase('tr-TR');

/** Zirve satırlarından fatura satırları; toplam ekstredeki tutara eşitlenir. */
function faturaSatirlari(h: ZirveHareket, tur: FaturaTuru, tutar: number): Pick<FaturaGirisi, 'satirlar' | 'stopajOrani'> {
  const satirlar: FaturaSatiri[] = h.kalemler.map((k) => {
    const brutHedef = k.tutar + k.indirim;
    // Birim fiyat iki haneye yuvarlanmış olabilir: satır tutarı aynen çıksın diye gerekirse tam oran kullanılır.
    const birimFiyat = k.miktar > 0 && Math.round(k.miktar * k.birimFiyat) !== brutHedef ? brutHedef / k.miktar : k.birimFiyat;
    const iskontoOrani = brutHedef > 0 && k.indirim ? (k.indirim * 100) / brutHedef : 0;
    const kdvOrani = tur !== 'mustahsil-makbuzu' && k.kdv && k.tutar > 0 ? Math.round((k.kdv * 100) / k.tutar) : 0;
    return { aciklama: `${k.stokKodu} - ${k.stokAdi}`, miktar: k.miktar, birim: k.birim, birimFiyat, iskontoOrani, kdvOrani };
  });
  if (!satirlar.length) {
    satirlar.push({ aciklama: h.aciklama || h.evrakTuru, miktar: 1, birim: 'Adet', birimFiyat: tutar, iskontoOrani: 0, kdvOrani: 0 });
  }
  if (tur === 'mustahsil-makbuzu') {
    // Müstahsilde ekstreye stopaj düşülmüş tutar yazılır.
    const brut = satirlar.reduce((a, s) => a + faturaSatirHesapla({ ...s, kdvOrani: 0 }).toplam, 0);
    const stopajOrani = brut > tutar && brut > 0 ? ((brut - tutar) * 100) / brut : 0;
    return { satirlar, stopajOrani };
  }
  const t = faturaHesapla({ tur, satirlar });
  const fark = tutar - t.cariTutar;
  if (fark !== 0) {
    satirlar.push({ aciklama: 'Zirve tutar farkı (yuvarlama)', miktar: 1, birim: 'Adet', birimFiyat: fark, iskontoOrani: 0, kdvOrani: 0 });
  }
  return { satirlar };
}

/**
 * Okunan raporlardan aktarım paketini ve önizlemesini hazırlar. `liste` (cari hesap listesi) kart
 * bilgilerini tamamlar; ekstre olmadan da yalnızca kartlar aktarılabilir.
 */
export function zirvePaketiHazirla(state: State, ekstre: ZirveEkstreSonuc | null, liste: ZirveCariBilgi[], yil: number): ZirveOnizleme {
  const uyarilar = [...(ekstre?.uyarilar ?? [])];
  const simdi = new Date().toISOString();
  const bugun = simdi.slice(0, 10);
  const kodaGore = new Map(state.cariler.map((c) => [c.kod, c]));
  const stokKodaGore = new Map(state.stoklar.map((s) => [s.kod, s]));
  const listeKod = new Map(liste.map((c) => [c.kod, c]));
  const ekstreKod = new Map((ekstre?.cariler ?? []).map((c) => [c.kod, c]));

  const cariler: CariKart[] = [];
  const cariIdleri = new Map<string, string>();
  let yeniCari = 0;
  let guncellenenCari = 0;
  for (const kod of new Set([...listeKod.keys(), ...ekstreKod.keys()])) {
    const b = listeKod.get(kod);
    const e = ekstreKod.get(kod);
    const mevcut = kodaGore.get(kod);
    const ad = (b?.ad || e?.ad || mevcut?.ad || kod).trim();
    const turler = new Set((e?.hareketler ?? []).map((h) => h.evrakTuru));
    const tedarikci = (turler.has('Alış Faturası') || turler.has('Müstahsil Makbuzu')) && !turler.has('Satış Faturası');
    const kart: CariKart = {
      ...(mevcut ?? { id: `zc_${kodSlug(kod)}`, tur: tedarikci ? 'tedarikci' : 'musteri', aktif: true, olusturma: bugun }),
      kod,
      ad,
      soyad: mevcut?.soyad && mevcut.ad === ad ? mevcut.soyad : undefined,
      vergiNo: b?.vergiNo || mevcut?.vergiNo,
      vergiDairesi: b?.vergiDairesi || mevcut?.vergiDairesi,
      telefon: b?.telefon || mevcut?.telefon,
    } as CariKart;
    if (mevcut) guncellenenCari++;
    else yeniCari++;
    cariler.push(kart);
    cariIdleri.set(kod, kart.id);
  }

  const hareketler: CariHareket[] = [];
  const faturalar: Fatura[] = [];
  const cekler = new Map<string, Cek>();
  const stoklar = new Map<string, StokKart>();
  const odemeler = new Map<string, FaturaOdemeIsareti>();
  const kontroller: ZirveCariKontrol[] = [];
  let yilDisi = 0;
  let devirSayisi = 0;

  for (const e of ekstre?.cariler ?? []) {
    const cariId = cariIdleri.get(e.kod)!;
    const slug = kodSlug(e.kod);
    const tekrar = new Map<string, number>();
    // FIFO eşleştirme kuyrukları (vade takibi): açık borç ve alacak kalemleri.
    const kuyruk: Record<'borc' | 'alacak', { kalan: number; faturaId?: string }[]> = { borc: [], alacak: [] };
    const isaretle = (faturaId: string | undefined, tarih: string, tutar: number) => {
      if (!faturaId) return;
      const id = `zo_${faturaId}`;
      const o = odemeler.get(id);
      odemeler.set(id, {
        id,
        faturaId,
        tarih: o && o.tarih > tarih ? o.tarih : tarih,
        tutar: (o?.tutar ?? 0) + tutar,
        aciklama: 'Zirve aktarımı: ekstredeki tahsilat/ödemelerle otomatik eşleştirildi',
        kullanici: ZIRVE_KULLANICI,
        zaman: simdi,
      });
    };
    let bakiye = 0;
    let sayi = 0;
    for (const h of e.hareketler) {
      if (!h.tarih.startsWith(`${yil}-`)) {
        yilDisi++;
        continue;
      }
      const tutar = h.borc || h.alacak;
      const yon = h.borc ? 'borc' : 'alacak';
      if (!tutar) continue;
      const kk = TUR_KISA[h.evrakTuru] ?? 'X';
      const anahtar = `${h.tarih}_${kk}_${h.evrakNo || '0'}`;
      const n = (tekrar.get(anahtar) ?? 0) + 1;
      tekrar.set(anahtar, n);
      const islemId = `zirve_${slug}_${anahtar}_${n}`;
      const belgeNo = h.evrakNo || `${kk}-${h.tarih}`;
      let faturaTur = FATURA_TUR[h.evrakTuru];
      if (faturaTur && FATURA_YON[faturaTur] !== yon) {
        uyarilar.push(`${e.kod} ${e.ad}: ${h.evrakTuru} ${h.evrakNo} beklenenin tersi yönde; dekont olarak alındı.`);
        faturaTur = undefined;
      }
      let islemTuru: CariIslemTuru = faturaTur ?? ISLEM_TUR[h.evrakTuru] ?? (yon === 'borc' ? 'borc-dekontu' : 'alacak-dekontu');
      if (islemTuru === 'devir') devirSayisi++;
      // Yön her zaman Zirve'deki gibidir (örn. ters kayıtlı tahsilat fişi).
      if (!faturaTur && islemTuru !== 'devir' && (yon === 'borc') !== (islemTuru === 'odeme' || islemTuru === 'borc-dekontu' || islemTuru === 'cek-cikis')) {
        islemTuru = yon === 'borc' ? 'borc-dekontu' : 'alacak-dekontu';
      }
      const etiket = faturaTur ? CARI_ISLEM_ETIKET[faturaTur] : CARI_ISLEM_ETIKET[islemTuru];
      const aciklama = [h.evrakTuru !== etiket ? h.evrakTuru : '', h.aciklama].filter(Boolean).join(' · ') || etiket;
      const vadeTarihi = h.vadeTarihi && h.vadeTarihi !== h.tarih ? h.vadeTarihi : undefined;
      hareketler.push({
        id: `${islemId}_h`,
        cariId,
        tarih: h.tarih,
        vadeTarihi: faturaTur ? vadeTarihi : undefined,
        belgeNo,
        islemTuru,
        aciklama,
        borc: h.borc,
        alacak: h.alacak,
        islemId,
      });
      sayi++;
      bakiye += h.borc - h.alacak;

      let faturaId: string | undefined;
      if (faturaTur) {
        const iade = faturaTur.includes('iade');
        const vadeli = !!vadeTarihi && vadeTarihi > h.tarih;
        const giris: FaturaGirisi = {
          tur: faturaTur,
          cariId,
          tarih: h.tarih,
          belgeNo,
          odemeTipi: iade ? undefined : vadeli ? 'vadeli' : 'acik-hesap',
          vadeTarihi: !iade && vadeli ? vadeTarihi : undefined,
          aciklama,
          ...faturaSatirlari(h, faturaTur, tutar),
        };
        const fatura: Fatura = { ...giris, id: `zf_${islemId.slice(6)}`, islemId, toplam: faturaHesapla(giris) };
        faturalar.push(fatura);
        if (!iade) faturaId = fatura.id;
        for (const k of h.kalemler) {
          const s = stoklar.get(k.stokKodu);
          const satis = FATURA_YON[faturaTur] === 'borc';
          if (stokKodaGore.has(k.stokKodu)) continue;
          stoklar.set(k.stokKodu, {
            ...(s ?? {
              id: `zs_${kodSlug(k.stokKodu)}`,
              kod: k.stokKodu,
              ad: k.stokAdi,
              tur: 'ticari-mal',
              birim: k.birim,
              kdvOrani: 0,
              alisFiyati: 0,
              satisFiyati: 0,
              aktif: true,
              olusturma: bugun,
            }),
            // Son fiyatlar liste fiyatı olur (rapor tarih sırasıyla gelir).
            ...(satis ? { satisFiyati: Math.round(k.birimFiyat) } : { alisFiyati: Math.round(k.birimFiyat) }),
            ...(k.kdv && k.tutar > 0 ? { kdvOrani: Math.round((k.kdv * 100) / k.tutar) } : {}),
          });
        }
      }

      for (const c of h.cekler) {
        const id = `zcek_${kodSlug(c.portfoyNo)}`;
        const kendi = /^Çekimiz|^Kendi/i.test(c.tur);
        const onceki = cekler.get(id);
        if (islemTuru === 'cek-giris') {
          cekler.set(id, {
            ...(onceki ?? {}),
            id,
            cekNo: c.portfoyNo,
            banka: onceki?.banka ?? '—',
            kesideci: c.borclu || e.ad,
            vadeTarihi: c.vadeTarihi,
            tutar: c.tutar,
            durum: onceki?.verilenCariId ? 'ciro' : 'portfoy',
            alinanCariId: cariId,
            kendiCekimiz: false,
            girisIslemId: islemId,
          } as Cek);
        } else {
          cekler.set(id, {
            ...(onceki ?? { id, cekNo: c.portfoyNo, banka: '—', kesideci: c.borclu || buyukHarf(e.ad), vadeTarihi: c.vadeTarihi, tutar: c.tutar }),
            durum: kendi ? 'verildi' : 'ciro',
            kendiCekimiz: kendi,
            verilenCariId: cariId,
            cikisIslemId: islemId,
          } as Cek);
        }
      }

      // FIFO: gelen kalem karşı taraftaki en eski açık kalemleri kapatır.
      let kalan = tutar;
      const karsi = kuyruk[yon === 'borc' ? 'alacak' : 'borc'];
      while (kalan > 0 && karsi.length) {
        const ilk = karsi[0]!;
        const m = Math.min(kalan, ilk.kalan);
        ilk.kalan -= m;
        kalan -= m;
        isaretle(ilk.faturaId, h.tarih, m);
        isaretle(faturaId, h.tarih, m);
        if (ilk.kalan === 0) karsi.shift();
      }
      if (kalan > 0) kuyruk[yon].push({ kalan, faturaId });
    }
    const son = e.hareketler[e.hareketler.length - 1];
    kontroller.push({
      kod: e.kod,
      ad: e.ad,
      hareket: sayi,
      zirveBakiye: son?.bakiye ?? 0,
      bakiye,
      // Zirve'nin bakiye sütunu kuruş yuvarlaması içerebilir.
      tamam: Math.abs((son?.bakiye ?? 0) - bakiye) <= 10,
    });
  }

  const faturaIdleri = new Set(faturalar.map((f) => f.id));
  const faturaOdemeleri = [...odemeler.values()].filter((o) => faturaIdleri.has(o.faturaId));
  const odenen = new Map(faturaOdemeleri.map((o) => [o.faturaId, o.tutar]));
  const acikFatura = faturalar.filter((f) => f.odemeTipi && (odenen.get(f.id) ?? 0) < f.toplam.cariTutar).length;

  const kodlar = [...ekstreKod.keys()].map(kodSlug);
  const kodSet = new Set(kodlar);
  const yenilenecek = state.hareketler.filter((h) => kodSet.has(zirveKodu(h.islemId) ?? '')).length;
  if (yilDisi) uyarilar.push(`${yilDisi} hareket ${yil} dışında olduğu için aktarılmadı (o yılı seçip tekrar aktarın).`);

  return {
    paket: { kodlar, cariler, stoklar: [...stoklar.values()], hareketler, faturalar, cekler: [...cekler.values()], faturaOdemeleri },
    yeniCari,
    guncellenenCari,
    yeniStok: stoklar.size,
    hareketSayisi: hareketler.length,
    faturaSayisi: faturalar.length,
    devirSayisi,
    cekSayisi: cekler.size,
    acikFatura,
    yilDisi,
    yenilenecek,
    kontroller,
    uyarilar,
  };
}

/** Paketi depoya uygular: aynı carilerin önceki Zirve kayıtları çıkarılır, yenileri eklenir (saf fonksiyon). */
export function zirvePaketiUygula(state: State, p: ZirvePaket): State {
  const kodlar = new Set(p.kodlar);
  const eski = (islemId?: string) => kodlar.has(zirveKodu(islemId) ?? '');
  const eskiFaturalar = new Set(state.faturalar.filter((f) => eski(f.islemId)).map((f) => f.id));
  const yeniCekler = new Set(p.cekler.map((c) => c.id));
  const cariler = new Map(state.cariler.map((c) => [c.id, c]));
  for (const c of p.cariler) cariler.set(c.id, c);
  const stoklar = new Map(state.stoklar.map((s) => [s.id, s]));
  for (const s of p.stoklar) stoklar.set(s.id, s);
  return {
    ...state,
    cariler: [...cariler.values()],
    stoklar: [...stoklar.values()],
    hareketler: [...state.hareketler.filter((h) => !eski(h.islemId)), ...p.hareketler],
    faturalar: [...state.faturalar.filter((f) => !eskiFaturalar.has(f.id)), ...p.faturalar],
    faturaOdemeleri: [...state.faturaOdemeleri.filter((o) => !(o.kullanici === ZIRVE_KULLANICI && eskiFaturalar.has(o.faturaId))), ...p.faturaOdemeleri],
    cekler: [...state.cekler.filter((c) => !yeniCekler.has(c.id) && !(c.id.startsWith('zcek_') && (eski(c.girisIslemId) || eski(c.cikisIslemId)))), ...p.cekler],
  };
}
