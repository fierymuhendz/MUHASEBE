/**
 * Zirve veritabanı dökümünden (`ZirveDokum`, `tools/zirve-dokum/dokum.py`) aktarım paketi.
 *
 * PDF raporlarından farklı olarak kayıtlar Zirve'nin kendi bağlantılarıyla gelir; tahmin ya da
 * tutar/tarih eşleştirmesi yoktur:
 *  - CBKISLEM: cari fişleri (tahsilat/ödeme kasadan, havaleler bankadan, dekontlar, açılış), kasa ↔ banka,
 *    virman, banka gelir/gider, kasa ve banka açılışları.
 *  - FATURA + FATURA_ALT (P_ID ile): faturalar ve stok hareketleri. Perakende peşin faturanın Zirve'deki
 *    tahsilat dekontu (EVRAKP_ID = fatura P_ID) faturanın kendi tahsilatı olarak yazılır.
 *  - IRSALIYE_ALT: stok açılış, sayım fazlası/eksiği, fire fişleri.
 *  - CEKBORDRO + BORDROCEKLER: çek giriş/çıkış bordroları (cari hareketi) ve her çekin durum geçmişi
 *    (kasadan/bankadan tahsil ve ödeme).
 *
 * Kimlikler PDF aktarımıyla aynı düzende (`zc_<kod>`, `zs_<kod>`, `zk_`, `zb_`, `zirve_<kod>_…`,
 * `zkh_`/`zbh_`/`zsh_`, `zcek_m_`/`zcek_k_`): aynı döküm tekrar aktarılırsa önceki Zirve kayıtları değişir.
 */
import {
  faturaHesapla,
  miktarYuvarla,
  type BankaHareket,
  type BankaHesabi,
  type CariHareket,
  type CariIslemTuru,
  type CariKart,
  type Cek,
  type CekDurum,
  type Fatura,
  type FaturaOdemeIsareti,
  type FaturaSatiri,
  type FaturaTuru,
  type Kasa,
  type KasaHareket,
  type StokHareket,
  type StokHareketTuru,
  type StokKart,
  type ZirveDokum,
  type ZirveDokumIslem,
} from '@muhasebe/shared';
import type { State } from './cariStore';
import { farkSatiri, kodSlug, zirveKodu, ZIRVE_KULLANICI, type ZirvePaket } from './zirveAktarim';

/** TL (ondalıklı) → kuruş. */
const kurus = (tl: number | undefined) => Math.round((tl ?? 0) * 100);

const FATURA_TUR: Record<number, FaturaTuru> = {
  60: 'satis-faturasi',
  61: 'satis-iade-faturasi',
  62: 'alis-faturasi',
  63: 'alis-iade-faturasi',
  67: 'perakende-satis-faturasi',
  68: 'perakende-satis-iade-faturasi',
  69: 'mustahsil-makbuzu',
};
const FATURA_KISA: Record<FaturaTuru, string> = {
  'satis-faturasi': 'SF',
  'satis-iade-faturasi': 'SIF',
  'alis-faturasi': 'AF',
  'alis-iade-faturasi': 'AIF',
  'perakende-satis-faturasi': 'PSF',
  'perakende-satis-iade-faturasi': 'PSIF',
  'mustahsil-makbuzu': 'MM',
};
const STOK_FATURA: Record<FaturaTuru, StokHareketTuru> = {
  'satis-faturasi': 'satis',
  'perakende-satis-faturasi': 'satis',
  'satis-iade-faturasi': 'satis-iade',
  'perakende-satis-iade-faturasi': 'satis-iade',
  'alis-faturasi': 'alis',
  'alis-iade-faturasi': 'alis-iade',
  'mustahsil-makbuzu': 'mustahsil',
};
/** IRSALIYE_ALT türleri. */
const STOK_FIS: Record<number, StokHareketTuru> = { 1: 'devir', 78: 'sayim-fazlasi', 79: 'fire', 83: 'fire' };
/** CBKISLEM cari fiş türleri. */
const CARI_ISLEM: Record<number, { tur: CariIslemTuru; kisa: string }> = {
  30: { tur: 'devir', kisa: 'AC' },
  31: { tur: 'borc-dekontu', kisa: 'BD' },
  32: { tur: 'alacak-dekontu', kisa: 'AD' },
  34: { tur: 'tahsilat', kisa: 'TF' },
  35: { tur: 'odeme', kisa: 'OF' },
  36: { tur: 'tahsilat', kisa: 'GH' },
  37: { tur: 'odeme', kisa: 'GNH' },
  38: { tur: 'tahsilat', kisa: 'TM' }, // tahsilat makbuzu: kasa/banka yok, yalnızca cari
};
/** BORDROCEKLER.DURUM → çek durumu. */
const CEK_DURUM: Record<number, CekDurum> = { 1: 'portfoy', 2: 'ciro', 3: 'tahsil', 4: 'portfoy', 5: 'portfoy', 7: 'iade', 12: 'verildi', 13: 'verildi', 15: 'odendi', 17: 'iade' };

export interface ZirveDokumKontrol {
  ad: string;
  /** Kuruş. */
  tutar: number;
  adet: number;
}

export interface ZirveDokumOnizleme {
  paket: ZirvePaket;
  yil: number;
  firma?: string;
  cariSayisi: number;
  hareketSayisi: number;
  faturaSayisi: number;
  kasaHareketSayisi: number;
  bankaHareketSayisi: number;
  stokHareketSayisi: number;
  cekSayisi: number;
  /** Yıl sonu bakiyeleri (Zirve'deki karşılıklarıyla karşılaştırmak için). */
  bakiyeler: ZirveDokumKontrol[];
  uyarilar: string[];
}

/** Dökümü seçili çalışma yılına aktarılacak pakete çevirir (saf fonksiyon). */
export function zirveDokumPaketi(state: State, d: ZirveDokum, simdi = new Date().toISOString()): ZirveDokumOnizleme {
  const uyarilar: string[] = [];
  const bugun = simdi.slice(0, 10);
  const yilda = (t: string | undefined) => !!t && t.startsWith(`${d.yil}-`);

  /* ---------------- Kartlar ---------------- */
  const cariRef = new Map<number, CariKart>();
  const cariler: CariKart[] = [];
  const mevcutCari = new Map(state.cariler.map((c) => [c.id, c]));
  for (const c of d.cariler) {
    const id = `zc_${c.CRK}`;
    const tel = [c.CEPALAN && c.CEP ? `${c.CEPALAN} ${c.CEP}` : c.CEP, c.AKTEL && c.TEL ? `${c.AKTEL} ${c.TEL}` : c.TEL].filter(Boolean).join(' / ');
    const kart: CariKart = {
      // Elle değiştirilmiş tür korunur.
      tur: mevcutCari.get(id)?.tur ?? (/^G\./i.test(c.CRK) ? 'gider' : c.ALICIORSATICI === 2 ? 'tedarikci' : 'musteri'),
      ...(mevcutCari.get(id) ?? {}),
      id,
      kod: c.CRK,
      ad: c.STA || c.CRK,
      aktif: c.GORUNSUN !== 'HAYIR',
      olusturma: mevcutCari.get(id)?.olusturma ?? bugun,
      ...(c.VERGINO ? { vergiNo: c.VERGINO } : {}),
      ...(c.VERGID ? { vergiDairesi: c.VERGID } : {}),
      ...(tel ? { telefon: tel } : {}),
      ...(c.EPOSTA && c.EPOSTA.includes('@') ? { eposta: c.EPOSTA } : {}),
      ...(c.SEHIR ? { il: c.SEHIR } : {}),
      ...(c.SEMT ? { ilce: c.SEMT } : {}),
      ...(c.ADRES1 ? { adres: c.ADRES1 } : {}),
    };
    cariRef.set(c.REF, kart);
    cariler.push(kart);
  }
  const stokRef = new Map<number, StokKart>();
  const stokKod = new Map<string, StokKart>();
  const stoklar: StokKart[] = [];
  for (const s of d.stoklar) {
    const kart: StokKart = {
      id: `zs_${s.STK}`,
      kod: s.STK,
      ad: s.STA || s.STK,
      tur: 'ticari-mal',
      birim: s.STB || 'Adet',
      kdvOrani: s.KDV ?? 0,
      alisFiyati: kurus(s.ALIS1_1),
      satisFiyati: kurus(s.SAT1_1),
      aktif: s.GORUNSUN !== 'HAYIR',
      olusturma: bugun,
    };
    stokRef.set(s.REF, kart);
    stokKod.set(s.STK, kart);
    stoklar.push(kart);
  }
  const kasaRef = new Map<number, Kasa>();
  const kasalar: Kasa[] = d.kasalar.map((k, i) => {
    const kasa: Kasa = { id: `zk_${k.KASAKODU}`, kod: k.KASAKODU, ad: k.KASAADI || k.KASAKODU, paraBirimi: 'TRY', varsayilan: i === 0, aktif: true, olusturma: bugun };
    kasaRef.set(k.KASAREFNO, kasa);
    return kasa;
  });
  const bankaRef = new Map<number, BankaHesabi>();
  const bankaHesaplari: BankaHesabi[] = d.bankalar.map((b, i) => {
    const h: BankaHesabi = {
      id: `zb_${b.BANKAKODU}`,
      kod: b.BANKAKODU,
      banka: b.BANKAADI || b.BANKAKODU,
      ...(b.SUBESI ? { sube: b.SUBESI } : {}),
      ...(b.HESAPNO ? { hesapNo: b.HESAPNO } : {}),
      ...(b.IBAN ? { iban: b.IBAN.replace(/\s+/g, '') } : {}),
      ad: [b.BANKAADI, b.SUBESI, b.HESAPNO].filter(Boolean).join(' · '),
      paraBirimi: 'TRY',
      varsayilan: i === 0,
      aktif: true,
      ...(b.DOVIZC && b.DOVIZC !== 1 ? { aciklama: 'Zirve\'de dövizli hesap; tutarlar TL karşılığıdır.' } : {}),
      olusturma: bugun,
    };
    bankaRef.set(b.BANKAREFNO, h);
    return h;
  });
  const varsayilanKasa = kasalar[0];

  /* ---------------- Ortak yazıcılar ---------------- */
  const hareketler: CariHareket[] = [];
  const kasaHareketleri: KasaHareket[] = [];
  const bankaHareketleri: BankaHareket[] = [];
  const stokHareketleri: StokHareket[] = [];
  const faturalar: Fatura[] = [];
  const kullanilanKodlar = new Set<string>();
  const cariBul = (ref: number | undefined, nerede: string) => {
    if (!ref) return undefined;
    const c = cariRef.get(ref);
    if (!c) uyarilar.push(`${nerede}: Zirve cari kaydı (${ref}) bulunamadı; carisiz alındı.`);
    return c;
  };
  const islemIdi = (cari: CariKart, tarih: string, kisa: string, ref: string | number) => {
    kullanilanKodlar.add(kodSlug(cari.kod));
    return `zirve_${kodSlug(cari.kod)}_${tarih}_${kisa}_${ref}`;
  };
  // Satır kimlikleri işlem içindeki sırayla verilir (genel sayaç değil): Zirve'de bir kayıt eklenip silinince
  // diğer kayıtların kimliği değişmez, otomatik aktarım yalnızca değişen kayıtları yazar.
  const sayaclar = new Map<string, number>();
  const sira = (anahtar: string) => {
    const n = sayaclar.get(anahtar) ?? 0;
    sayaclar.set(anahtar, n + 1);
    return n;
  };
  const cariYaz = (h: Omit<CariHareket, 'id'>) => {
    if (h.borc || h.alacak) hareketler.push({ ...h, id: `${h.islemId}_h${sira(`h|${h.islemId}`)}` });
  };
  /** Giriş/çıkış eksi olamaz: eksi tutar karşı sütuna geçer. */
  const artir = <T extends { giris: number; cikis: number }>(h: T): T => {
    const net = h.giris - h.cikis;
    return { ...h, giris: Math.max(net, 0), cikis: Math.max(-net, 0) };
  };
  const kasaYaz = (h: Omit<KasaHareket, 'id'>) => {
    if (h.giris || h.cikis) kasaHareketleri.push({ ...artir(h), id: `zkh_${sira(`k|${h.islemId}`)}_${h.islemId}` });
  };
  const bankaYaz = (h: Omit<BankaHareket, 'id'>) => {
    if (h.giris || h.cikis) bankaHareketleri.push({ ...artir(h), id: `zbh_${sira(`b|${h.islemId}`)}_${h.islemId}` });
  };
  const aciklamaYap = (i: ZirveDokumIslem) => [i.ISLEMAC, i.ACIKLAMA].filter(Boolean).join(' · ') || '-';

  /* ---------------- Faturalar ---------------- */
  const satirlar = new Map<string, ZirveDokum['faturaSatirlari']>();
  for (const s of d.faturaSatirlari) satirlar.set(s.P_ID, [...(satirlar.get(s.P_ID) ?? []), s]);
  /** Perakende peşin faturanın Zirve'deki kendi tahsilat dekontu (CBKISLEM.EVRAKP_ID). */
  const faturaDekontu = new Set<string>();
  const faturaP = new Map(d.faturalar.map((f) => [f.P_ID, f]));
  for (const i of d.islemler) if (i.EVRAKP_ID && faturaP.get(i.EVRAKP_ID)?.KASAKODU) faturaDekontu.add(i.EVRAKP_ID);
  /** Vade takibi FIFO kuyrukları için cari başına fatura kalemleri. */
  const faturaIslem = new Map<string, string>();
  let iptal = 0;
  for (const f of d.faturalar) {
    if (f.IPTAL) {
      iptal++;
      continue;
    }
    const tur = FATURA_TUR[f.TUR] ?? (f.AORS === 'S' ? 'satis-faturasi' : 'alis-faturasi');
    if (!FATURA_TUR[f.TUR]) uyarilar.push(`${f.TURAC ?? f.TUR} türündeki ${f.EVRAKNO} nolu evrak ${tur === 'satis-faturasi' ? 'satış' : 'alış'} faturası olarak alındı.`);
    const cari = cariBul(f.CARIREF, `Fatura ${f.EVRAKNO}`);
    const tarih = f.EVRAKTAR;
    const tutar = kurus(f.GENELTOPLAM);
    const kisa = FATURA_KISA[tur];
    const islemId = cari ? islemIdi(cari, tarih, kisa, f.SIRANO) : `zpf_${tarih}_${f.SIRANO}`;
    const belgeNo = (f.EVRAKNO ?? '').replace(/^0+(?=\d)/, '') || String(f.SIRANO);
    const perakende = tur === 'perakende-satis-faturasi' || tur === 'perakende-satis-iade-faturasi';
    const iade = tur === 'satis-iade-faturasi' || tur === 'alis-iade-faturasi' || tur === 'perakende-satis-iade-faturasi';
    const kasa = perakende && f.KASAKODU ? (kasaRef.get(f.KASAKODU) ?? varsayilanKasa) : undefined;
    const vadeli = !iade && !kasa && f.VADETARIHI && f.VADETARIHI > tarih;
    const fs: FaturaSatiri[] = (satirlar.get(f.P_ID) ?? []).map((s) => {
      const stok = (s.STOKREF ? stokRef.get(s.STOKREF) : undefined) ?? (s.STK ? stokKod.get(s.STK) : undefined);
      const miktar = miktarYuvarla(s.MIKTAR || 1);
      const brut = kurus(s.TUTARTL);
      const birimFiyat = Math.round(brut / miktar);
      const ind = kurus(s.INDTL);
      return {
        ...(stok ? { stokId: stok.id } : {}),
        aciklama: stok ? `${stok.kod} - ${stok.ad}` : s.STA || s.ACIKLAMA || 'Hizmet',
        miktar,
        birim: s.STB || stok?.birim || 'Adet',
        birimFiyat,
        iskontoOrani: brut > 0 && ind ? (ind * 100) / brut : 0,
        kdvOrani: tur === 'mustahsil-makbuzu' ? 0 : (s.KDVY ?? 0),
      };
    });
    if (!fs.length) fs.push({ aciklama: f.ACIKLAMA || f.TURAC || 'Fatura', miktar: 1, birim: 'Adet', birimFiyat: tutar, iskontoOrani: 0, kdvOrani: 0 });
    const satirlarSon = tur === 'mustahsil-makbuzu' ? fs : farkSatiri(tur, fs, tutar);
    const giris = {
      tur,
      ...(cari ? { cariId: cari.id } : { musteriAdi: f.CARIADI }),
      ...(kasa ? { kasaId: kasa.id } : {}),
      tarih,
      ...(iade ? {} : { odemeTipi: kasa ? ('pesin' as const) : vadeli ? ('vadeli' as const) : ('acik-hesap' as const) }),
      ...(vadeli ? { vadeTarihi: f.VADETARIHI } : {}),
      belgeNo,
      satirlar: satirlarSon,
      aciklama: f.ACIKLAMA || f.TURAC || '',
    };
    const fatura: Fatura = { ...giris, id: `zf_${islemId.replace(/^zirve_/, '')}`, islemId, toplam: { ...faturaHesapla(giris), cariTutar: tutar } };
    faturalar.push(fatura);
    faturaIslem.set(islemId, fatura.id);
    const borcYonu = f.AORS === 'S';
    if (cari) {
      cariYaz({ cariId: cari.id, tarih, ...(vadeli ? { vadeTarihi: f.VADETARIHI } : {}), belgeNo, islemTuru: tur, aciklama: fatura.aciklama || f.TURAC || '', borc: borcYonu ? tutar : 0, alacak: borcYonu ? 0 : tutar, islemId });
      if (kasa) {
        // Peşin: faturanın tahsilatı (iadede ödemesi) aynı işlemde.
        cariYaz({ cariId: cari.id, tarih, belgeNo, islemTuru: borcYonu ? 'tahsilat' : 'odeme', aciklama: `${f.TURAC ?? ''} · peşin`, borc: borcYonu ? 0 : tutar, alacak: borcYonu ? tutar : 0, islemId });
      }
    }
    if (kasa) {
      kasaYaz({
        kasaId: kasa.id,
        tarih,
        belgeNo,
        islemTuru: borcYonu ? 'perakende-satis' : 'perakende-iade',
        aciklama: `${belgeNo} nolu ${f.TURAC ?? 'perakende fatura'}${f.CARIADI ? ` (${f.CARIADI})` : ''}`,
        giris: borcYonu ? tutar : 0,
        cikis: borcYonu ? 0 : tutar,
        islemId,
        faturaId: fatura.id,
        ...(cari ? { cariId: cari.id } : {}),
      });
    }
    for (const s of satirlar.get(f.P_ID) ?? []) {
      const stok = (s.STOKREF ? stokRef.get(s.STOKREF) : undefined) ?? (s.STK ? stokKod.get(s.STK) : undefined);
      if (!stok || !s.MIKTAR) continue;
      const net = kurus((s.TUTARTL ?? 0) - (s.INDTL ?? 0));
      stokHareketleri.push({
        id: `zsh_${sira(`s|${islemId}`)}_${islemId}`,
        stokId: stok.id,
        tarih,
        belgeNo,
        hareketTuru: STOK_FATURA[tur],
        miktar: miktarYuvarla(Math.abs(s.MIKTAR)),
        birimFiyat: Math.round(net / Math.abs(s.MIKTAR)),
        tutar: Math.abs(net),
        ...(cari ? { cariId: cari.id } : {}),
        islemId,
        aciklama: `${f.TURAC ?? tur}${f.CARIADI ? ` · ${f.CARIADI}` : ''}`,
      });
    }
  }
  if (iptal) uyarilar.push(`${iptal} iptal edilmiş fatura alınmadı.`);

  /* ---------------- Stok fişleri ---------------- */
  for (const s of d.stokFisleri) {
    const stok = (s.STOKREF ? stokRef.get(s.STOKREF) : undefined) ?? (s.STK ? stokKod.get(s.STK) : undefined);
    const tur = STOK_FIS[s.TUR];
    if (!stok || !tur || !s.MIKTAR) {
      if (s.MIKTAR) uyarilar.push(`Stok fişi ${s.TURAC ?? s.TUR} (${s.STK ?? '?'}) alınmadı.`);
      continue;
    }
    const fis = `${s.TUR}_${s.TARIH}_${s.P_ID ?? s.EVRAKNO ?? ''}`;
    const id = `zsh_${sira(`f|${fis}`)}_${fis}`;
    stokHareketleri.push({
      id,
      stokId: stok.id,
      tarih: s.TARIH,
      belgeNo: (s.EVRAKNO ?? '').replace(/^0+(?=\d)/, '') || '-',
      hareketTuru: tur,
      miktar: miktarYuvarla(Math.abs(s.MIKTAR)),
      birimFiyat: kurus(s.BRFTL),
      tutar: Math.abs(kurus(s.TUTARTL)),
      islemId: id,
      aciklama: s.TURAC ?? tur,
    });
  }

  /* ---------------- Cari, kasa ve banka fişleri (CBKISLEM) ---------------- */
  const bilinmeyen = new Map<string, number>();
  for (const i of d.islemler) {
    if (i.EVRAKP_ID && faturaDekontu.has(i.EVRAKP_ID)) continue; // faturanın peşin tahsilatı olarak yazıldı
    const B = kurus(i.TUTARB);
    const A = kurus(i.TUTARA);
    const tarih = i.TARIH;
    const belgeNo = (i.EVRAKNO ?? '').replace(/^0+(?=\d)/, '') || String(i.REF);
    const aciklama = aciklamaYap(i);
    const kasa = i.KASAREF ? kasaRef.get(i.KASAREF) : undefined;
    const banka = i.BANKAREF ? bankaRef.get(i.BANKAREF) : undefined;
    const ci = CARI_ISLEM[i.ISLEMTURU];
    if (ci) {
      const cari = cariBul(i.CARIREF, `${i.ISLEMAC} ${belgeNo}`);
      const islemId = cari ? islemIdi(cari, tarih, ci.kisa, i.REF) : `zdb_${i.REF}`;
      if (cari) {
        cariYaz({ cariId: cari.id, tarih, ...(i.VADETARIHI && i.VADETARIHI > tarih ? { vadeTarihi: i.VADETARIHI } : {}), belgeNo, islemTuru: ci.tur, aciklama, borc: B, alacak: A, islemId });
      }
      // Kasa/banka tarafı: cari alacak (A) = para girişi, cari borç (B) = para çıkışı.
      if (kasa)
        kasaYaz({ kasaId: kasa.id, tarih, belgeNo, islemTuru: cari ? (A ? 'cari-tahsilat' : 'cari-odeme') : A ? 'diger-giris' : 'diger-cikis', aciklama, giris: A, cikis: B, islemId, ...(cari ? { cariId: cari.id } : {}) });
      if (banka)
        bankaYaz({ bankaHesapId: banka.id, tarih, belgeNo, islemTuru: cari ? (A ? 'gelen-havale' : 'giden-havale') : A ? 'diger-giris' : 'diger-cikis', aciklama, giris: A, cikis: B, islemId, ...(cari ? { cariId: cari.id } : {}) });
      continue;
    }
    switch (i.ISLEMTURU) {
      case 33: {
        // cari virman: CARIREF'e B borç / A alacak, CARIREF2'ye tersi
        const c1 = cariBul(i.CARIREF, `${i.ISLEMAC} ${belgeNo}`);
        const c2 = cariBul(i.CARIREF2, `${i.ISLEMAC} ${belgeNo}`);
        const ilk = c1 ?? c2;
        const islemId = ilk ? islemIdi(ilk, tarih, 'CV', i.REF) : `zdb_${i.REF}`;
        if (c2 && c2 !== ilk) kullanilanKodlar.add(kodSlug(c2.kod));
        const tur = (borc: number): CariIslemTuru => (borc ? 'borc-dekontu' : 'alacak-dekontu');
        if (c1) cariYaz({ cariId: c1.id, tarih, belgeNo, islemTuru: tur(B), aciklama, borc: B, alacak: A, islemId });
        if (c2) cariYaz({ cariId: c2.id, tarih, belgeNo, islemTuru: tur(A), aciklama, borc: A, alacak: B, islemId });
        break;
      }
      case 41: // kasa tahsil fişi (cari dışı): TUTARB kasaya girer
      case 42: // kasa ödeme fişi (cari dışı): TUTARA kasadan çıkar
        if (kasa) kasaYaz({ kasaId: kasa.id, tarih, belgeNo, islemTuru: B >= A ? 'diger-giris' : 'diger-cikis', aciklama, giris: B, cikis: A, islemId: `zkf_${i.REF}` });
        break;
      case 40: // kasa açılış
        if (kasa) kasaYaz({ kasaId: kasa.id, tarih, belgeNo, islemTuru: 'devir', aciklama, giris: B, cikis: A, islemId: `zkh_ac_${i.REF}` });
        break;
      case 50: // banka açılış
        if (banka) bankaYaz({ bankaHesapId: banka.id, tarih, belgeNo, islemTuru: 'devir', aciklama, giris: B, cikis: A, islemId: `zbh_ac_${i.REF}` });
        break;
      case 51: // bankaya yatırılan
      case 52: {
        // bankadan çekilen
        const yatir = i.ISLEMTURU === 51;
        const t = yatir ? A || B : B || A;
        const islemId = `ztr_${i.REF}`;
        if (kasa) kasaYaz({ kasaId: kasa.id, tarih, belgeNo, islemTuru: yatir ? 'bankaya-yatirilan' : 'bankadan-cekilen', aciklama, giris: yatir ? 0 : t, cikis: yatir ? t : 0, islemId, ...(banka ? { bankaHesapId: banka.id } : {}) });
        if (banka) bankaYaz({ bankaHesapId: banka.id, tarih, belgeNo, islemTuru: yatir ? 'para-yatirma' : 'para-cekme', aciklama, giris: yatir ? t : 0, cikis: yatir ? 0 : t, islemId, ...(kasa ? { kasaId: kasa.id } : {}) });
        break;
      }
      case 53:
      case 54: {
        // virman / döviz fişi: BANKAREF'e B − A girer, BANKAREF2'den çıkar (döviz fişinde TL karşılığı)
        const karsi = i.BANKAREF2 ? bankaRef.get(i.BANKAREF2) : undefined;
        const net = B - A;
        const islemId = `zvr_${i.REF}`;
        if (banka) bankaYaz({ bankaHesapId: banka.id, tarih, belgeNo, islemTuru: net >= 0 ? 'virman-gelen' : 'virman-giden', aciklama, giris: Math.max(net, 0), cikis: Math.max(-net, 0), islemId, ...(karsi ? { karsiBankaHesapId: karsi.id } : {}) });
        if (karsi) bankaYaz({ bankaHesapId: karsi.id, tarih, belgeNo, islemTuru: net >= 0 ? 'virman-giden' : 'virman-gelen', aciklama, giris: Math.max(-net, 0), cikis: Math.max(net, 0), islemId, ...(banka ? { karsiBankaHesapId: banka.id } : {}) });
        break;
      }
      case 55: // banka gelir
      case 56: {
        // banka gider
        const net = B - A;
        const islemId = `zbh_gg_${i.REF}`;
        if (banka)
          bankaYaz({ bankaHesapId: banka.id, tarih, belgeNo, islemTuru: net >= 0 ? 'diger-giris' : 'masraf', aciklama, giris: Math.max(net, 0), cikis: Math.max(-net, 0), islemId, ...(net < 0 ? { masrafTuru: 'diger' as const } : {}) });
        break;
      }
      default:
        if (!i.ISLEMTURU && !A && !B) break; // Zirve'de boş kalmış kayıt
        bilinmeyen.set(i.ISLEMAC ?? String(i.ISLEMTURU), (bilinmeyen.get(i.ISLEMAC ?? String(i.ISLEMTURU)) ?? 0) + 1);
    }
  }
  for (const [ad, n] of bilinmeyen) uyarilar.push(`${n} adet "${ad}" fişi tanınmadı, alınmadı.`);

  /* ---------------- Çekler ---------------- */
  /** Bordro → cari hareketinin islemId'si. */
  const bordroIslem = new Map<string, string>();
  const BORDRO_CARI: Record<number, { tur: CariIslemTuru; borc: boolean; kisa: string }> = {
    100: { tur: 'cek-giris', borc: false, kisa: 'CG' },
    101: { tur: 'cek-cikis', borc: true, kisa: 'CC' },
    104: { tur: 'cek-giris', borc: false, kisa: 'CIG' },
    105: { tur: 'cek-cikis', borc: true, kisa: 'CIC' },
  };
  for (const b of d.cekBordrolari) {
    const t = BORDRO_CARI[b.BRDTUR];
    // Önceki yıldan devreden bordrolar (ör. 2024 tarihli) bu yılın açılış bakiyesinin içindedir.
    if (!t || !yilda(b.BRDTAR)) continue;
    const cari = cariBul(b.CARIREF, `Çek bordrosu ${b.BRDNO}`);
    if (!cari) continue;
    const islemId = islemIdi(cari, b.BRDTAR, t.kisa, b.BRDNO);
    bordroIslem.set(`${b.BRDTUR}|${b.BRDNO}`, islemId);
    const tutar = kurus(b.TUTAR);
    cariYaz({ cariId: cari.id, tarih: b.BRDTAR, belgeNo: String(b.BRDNO), islemTuru: t.tur, aciklama: b.ACIKLAMA || (t.borc ? 'Çek-Senet Çıkışı' : 'Çek-Senet Girişi'), borc: t.borc ? tutar : 0, alacak: t.borc ? 0 : tutar, islemId });
  }
  const cekGruplari = new Map<string, ZirveDokum['cekHareketleri']>();
  for (const h of d.cekHareketleri) {
    const anahtar = `${h.TUR === 1 ? 'k' : 'm'}_${h.PRTFYNO}`;
    cekGruplari.set(anahtar, [...(cekGruplari.get(anahtar) ?? []), h]);
  }
  const cekler: Cek[] = [];
  for (const [anahtar, satir] of cekGruplari) {
    const kendi = anahtar.startsWith('k_');
    const id = `zcek_${anahtar}`;
    // Bu yılın bordrolarından olanlar (önceki yıldan devreden bordrolar bu veritabanında yok).
    const bordrolu = (h: (typeof satir)[number]) => (h.DEVIR !== 'E' && h.BORDRONO ? bordroIslem.get(`${h.BRDTUR}|${h.BORDRONO}`) : undefined);
    const ilk = satir[0]!;
    const son = satir[satir.length - 1]!;
    const giris = satir.find((h) => h.BRDTUR === (kendi ? 101 : 100));
    const cikis = [...satir].reverse().find((h) => h.BRDTUR === (kendi ? 104 : 101) || (!kendi && h.BRDTUR === 105));
    const cariRefi = (giris ?? ilk).CARIREF;
    const cari = cariRefi ? cariRef.get(cariRefi) : undefined;
    const cikisCari = cikis?.CARIREF ? cariRef.get(cikis.CARIREF) : undefined;
    const cek: Cek = {
      id,
      cekNo: ilk.CEKNO || String(ilk.PRTFYNO),
      banka: ilk.BANKA || '—',
      ...(ilk.BANKASUBE ? { sube: ilk.BANKASUBE } : {}),
      ...(ilk.HESAPNO ? { hesapNo: ilk.HESAPNO } : {}),
      kesideci: kendi ? 'Firmamız' : ilk.BORCLU || cari?.ad || '—',
      vadeTarihi: ilk.VADE ?? son.VADE ?? `${d.yil}-12-31`,
      tutar: kurus(ilk.TUTAR),
      durum: CEK_DURUM[son.DURUM] ?? (kendi ? 'verildi' : 'portfoy'),
      kendiCekimiz: kendi,
      ...(kendi ? { verilenCariId: cari?.id } : { alinanCariId: cari?.id, ...(cikisCari && cikis?.BRDTUR === 101 ? { verilenCariId: cikisCari.id } : {}) }),
      girisTarihi: (giris ?? ilk).DDTARIHI ?? `${d.yil}-01-01`,
    };
    if (kendi) {
      const v = giris && bordrolu(giris);
      if (v) cek.cikisIslemId = v;
      const geri = satir.find((h) => h.BRDTUR === 104);
      const g = geri && bordrolu(geri);
      if (g) cek.girisIslemId = g;
    } else {
      const g = giris && bordrolu(giris);
      if (g) cek.girisIslemId = g;
      const c = cikis && bordrolu(cikis);
      if (c) cek.cikisIslemId = c;
    }
    cekler.push(cek);
    // Durum değiştirme (106): kasadan/bankadan tahsil ve ödeme.
    for (const h of satir) {
      if (h.BRDTUR !== 106 || !h.DDTARIHI || !yilda(h.DDTARIHI)) continue;
      const tutar = kurus(h.TUTAR);
      const tahsil = h.DURUM === 3;
      const odeme = h.DURUM === 15;
      if (!tahsil && !odeme) continue;
      const islemId = `zcd_${h.REF}`;
      const aciklama = `Portföy no ${h.PRTFYNO}${h.CEKNO ? ` - Çek no ${h.CEKNO}` : ''} ${tahsil ? 'tahsil edildi' : 'ödendi'}`;
      const k = h.BRDKASAREFNO ? kasaRef.get(h.BRDKASAREFNO) : undefined;
      const b = h.BRDBANKAREFNO ? bankaRef.get(h.BRDBANKAREFNO) : undefined;
      if (k) kasaYaz({ kasaId: k.id, tarih: h.DDTARIHI, belgeNo: String(h.PRTFYNO), islemTuru: tahsil ? 'cek-tahsilat' : 'cek-odeme', aciklama, giris: tahsil ? tutar : 0, cikis: tahsil ? 0 : tutar, islemId, cekId: id });
      else if (b) bankaYaz({ bankaHesapId: b.id, tarih: h.DDTARIHI, belgeNo: String(h.PRTFYNO), islemTuru: tahsil ? 'diger-giris' : 'cek-odeme', aciklama, giris: tahsil ? tutar : 0, cikis: tahsil ? 0 : tutar, islemId, cekId: id });
      else uyarilar.push(`Portföy ${h.PRTFYNO} çekinin ${h.DDTARIHI} tarihli ${tahsil ? 'tahsili' : 'ödemesi'} kasa/banka bilgisi olmadan geldi; yalnızca durum işlendi.`);
    }
  }

  /* ---------------- Vade takibi (FIFO) ---------------- */
  const odemeler = new Map<string, FaturaOdemeIsareti>();
  const cariHareketleri = new Map<string, CariHareket[]>();
  for (const h of hareketler) cariHareketleri.set(h.cariId, [...(cariHareketleri.get(h.cariId) ?? []), h]);
  for (const liste of cariHareketleri.values()) {
    liste.sort((a, b) => a.tarih.localeCompare(b.tarih));
    const kuyruk: Record<'borc' | 'alacak', { kalan: number; faturaId?: string }[]> = { borc: [], alacak: [] };
    const isaretle = (faturaId: string | undefined, tarih: string, tutar: number) => {
      if (!faturaId) return;
      const oid = `zo_${faturaId}`;
      const o = odemeler.get(oid);
      odemeler.set(oid, {
        id: oid,
        faturaId,
        tarih: o && o.tarih > tarih ? o.tarih : tarih,
        tutar: (o?.tutar ?? 0) + tutar,
        aciklama: 'Zirve aktarımı: cari tahsilat/ödemeleriyle otomatik eşleştirildi',
        kullanici: ZIRVE_KULLANICI,
        zaman: simdi,
      });
    };
    for (const h of liste) {
      const yon = h.borc ? 'borc' : 'alacak';
      let kalan = h.borc || h.alacak;
      // Yalnızca faturanın kendi satırı fatura kalemidir (peşin tahsilat satırı değil).
      const faturaId = h.islemTuru.endsWith('faturasi') || h.islemTuru === 'mustahsil-makbuzu' ? faturaIslem.get(h.islemId) : undefined;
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
  }
  const faturaTutar = new Map(faturalar.map((f) => [f.id, f]));
  const faturaOdemeleri = [...odemeler.values()].filter((o) => {
    const f = faturaTutar.get(o.faturaId);
    // Peşin ve iade faturaları takibe girmez.
    return f && f.odemeTipi && f.odemeTipi !== 'pesin';
  });

  /* ---------------- Yıl dışı tarihler ---------------- */
  const yilDisi = [...hareketler, ...kasaHareketleri, ...bankaHareketleri, ...stokHareketleri, ...faturalar].filter((x) => !yilda(x.tarih)).length;
  if (yilDisi) uyarilar.push(`${yilDisi} kayıt ${d.yil} dışında tarihli; site bu kayıtları kabul etmeyebilir.`);

  /* ---------------- Bakiyeler ---------------- */
  const bakiyeler: ZirveDokumKontrol[] = [];
  const cariNet = hareketler.reduce((a, h) => a + h.borc - h.alacak, 0);
  bakiyeler.push({ ad: 'Cari net bakiye (borçlu − alacaklı)', tutar: cariNet, adet: cariler.length });
  for (const k of kasalar) {
    const l = kasaHareketleri.filter((h) => h.kasaId === k.id);
    bakiyeler.push({ ad: `Kasa: ${k.ad}`, tutar: l.reduce((a, h) => a + h.giris - h.cikis, 0), adet: l.length });
  }
  for (const b of bankaHesaplari) {
    const l = bankaHareketleri.filter((h) => h.bankaHesapId === b.id);
    if (!l.length) continue;
    bakiyeler.push({ ad: `Banka: ${b.ad}`, tutar: l.reduce((a, h) => a + h.giris - h.cikis, 0), adet: l.length });
  }
  const acik = (d: CekDurum[]) => cekler.filter((c) => d.includes(c.durum));
  bakiyeler.push({ ad: 'Eldeki çekler', tutar: acik(['portfoy']).reduce((a, c) => a + c.tutar, 0), adet: acik(['portfoy']).length });
  bakiyeler.push({ ad: 'Verilen çekler (ödenmemiş)', tutar: acik(['verildi']).reduce((a, c) => a + c.tutar, 0), adet: acik(['verildi']).length });

  const paket: ZirvePaket = {
    // Depoda Zirve kaydı olan cariler de yenilenir: Zirve'de tek fişi (ya da kartı) silinen cari dökümde hiç geçmez.
    kodlar: [...new Set([...kullanilanKodlar, ...state.hareketler.flatMap((h) => zirveKodu(h.islemId) ?? []), ...state.faturalar.flatMap((f) => zirveKodu(f.islemId) ?? [])])],
    cariler,
    stoklar,
    hareketler,
    faturalar,
    cekler,
    faturaOdemeleri,
    kasalar,
    kasaHareketleri,
    bankaHesaplari,
    bankaHareketleri,
    stokHareketleri,
    yenile: { kasa: true, banka: true, stok: true, cek: true },
  };
  return {
    paket,
    yil: d.yil,
    firma: d.firma,
    cariSayisi: cariler.length,
    hareketSayisi: hareketler.length,
    faturaSayisi: faturalar.length,
    kasaHareketSayisi: kasaHareketleri.length,
    bankaHareketSayisi: bankaHareketleri.length,
    stokHareketSayisi: stokHareketleri.length,
    cekSayisi: cekler.length,
    bakiyeler,
    uyarilar,
  };
}

/** .json ya da .json.gz dosyasını okur. */
export async function zirveDokumOku(dosya: File): Promise<unknown> {
  const gz = /\.gz$/i.test(dosya.name);
  const metin = gz ? await new Response(dosya.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await dosya.text();
  return JSON.parse(metin) as unknown;
}
