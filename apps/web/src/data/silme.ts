/**
 * Silme planı ve geri yükleme kontrolü (saf fonksiyonlar; depo `cariStore.tsx` kullanır).
 *
 * Kurallar:
 * - İşlem silme: aynı `islemId`'li cari, kasa, banka, stok satırları ve fatura belgesi birlikte silinir.
 *   Para yatırma/çekmede kasa + banka, havalede banka + cari, faturada cari + stok (+ peşin perakendede kasa).
 * - Çek: çek girişi silinirse çek kaydı da silinir (yalnızca portföydeyse); ciro silinirse çek portföye döner;
 *   kendi çekimizin çıkışı silinirse çek silinir (ödenmemişse); kasadan çek tahsilat/ödemesi silinirse
 *   çek tekrar portföy / verildi durumuna döner. Sonraki aşamadaki işlem varken önce o silinmelidir.
 * - Silme sonrası kasa ve banka hesapları eksiye, stok kalanı sıfırın altına düşemez.
 * - Kartlar (cari, kasa, banka hesabı, stok) hareketi varken silinemez; son kasa silinemez.
 */
import {
  BANKA_ISLEM_ETIKET,
  BELGE_TURU_ETIKET,
  CARI_ISLEM_ETIKET,
  CEK_DURUM_ETIKET,
  KASA_ISLEM_ETIKET,
  STOK_HAREKET_ETIKET,
  STOK_HAREKET_YON,
  formatMiktar,
  formatMoney,
  ibanBicimle,
  ibanBos,
  type CariHareket,
  type CariKart,
  type Cek,
  type SilinenCekDegisimi,
  type SilinenKayit,
  type SilinenModul,
  type SilinenVeri,
  type SilmeHedefi,
  type StokHareket,
} from '@muhasebe/shared';
import type { State } from './cariStore';

export interface SilmePlani {
  tur: SilinenKayit['tur'];
  modul: SilinenModul;
  baslik: string;
  ozet: string;
  tutar?: number;
  etkiler: string[];
  veri: SilinenVeri;
  /** Doluysa silme yapılamaz; nedeni kullanıcıya gösterilir. */
  engel?: string;
  /** Bakiye dışı engel (ör. çek sonraki aşamada); düzenlemeyi de engeller. */
  durumEngeli?: string;
}

const tarihTR = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}.${m}.${y}` : iso;
};
const cariAdi = (c: Pick<CariKart, 'ad' | 'soyad'> | undefined) => (c ? (c.soyad ? `${c.ad} ${c.soyad}` : c.ad) : 'Silinmiş cari');
const tutarOf = (h: CariHareket) => h.borc + h.alacak;
const sayi = (n: number, tekil: string) => `${n} ${tekil}`;
const benzersiz = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];

/** Bir çek giriş/çıkış satırının bağlı olduğu çek (eski kayıtlarda bağlantı alanı yoksa tutar/cari/çek no ile bulunur). */
export function cekBul(state: State, h: CariHareket): Cek | undefined {
  const giris = h.islemTuru === 'cek-giris';
  const bagli = state.cekler.find((c) => (giris ? c.girisIslemId : c.cikisIslemId) === h.islemId);
  if (bagli) return bagli;
  const adaylar = state.cekler.filter((c) =>
    giris
      ? !c.kendiCekimiz && !c.girisIslemId && c.alinanCariId === h.cariId && c.tutar === tutarOf(h)
      : !c.cikisIslemId && c.verilenCariId === h.cariId && c.tutar === tutarOf(h),
  );
  return adaylar.find((c) => h.aciklama.includes(c.cekNo)) ?? (adaylar.length === 1 ? adaylar[0] : undefined);
}

/** Kasa/banka/stok satırları eklenip çıkarıldığında bakiyeler eksiye düşer mi? (işaret: -1 sil, +1 geri yükle) */
export function bakiyeEngeli(state: State, veri: SilinenVeri, isaret: 1 | -1): string | undefined {
  const kasaFark = new Map<string, number>();
  for (const h of veri.kasaHareketleri ?? []) kasaFark.set(h.kasaId, (kasaFark.get(h.kasaId) ?? 0) + isaret * (h.giris - h.cikis));
  for (const [id, f] of kasaFark) {
    if (f >= 0) continue;
    const mevcut = state.kasaHareketleri.reduce((t, h) => (h.kasaId === id ? t + h.giris - h.cikis : t), 0);
    if (mevcut + f < 0) {
      const ad = state.kasalar.find((k) => k.id === id)?.ad ?? 'Kasa';
      return `${ad} eksi bakiyeye düşer (mevcut ${formatMoney(mevcut)}, işlem sonrası ${formatMoney(mevcut + f)}). Kasa eksi bakiye veremez; önce bu parayı kullanan çıkış işlemlerini silin.`;
    }
  }
  const bankaFark = new Map<string, number>();
  for (const h of veri.bankaHareketleri ?? []) bankaFark.set(h.bankaHesapId, (bankaFark.get(h.bankaHesapId) ?? 0) + isaret * (h.giris - h.cikis));
  for (const [id, f] of bankaFark) {
    if (f >= 0) continue;
    const mevcut = state.bankaHareketleri.reduce((t, h) => (h.bankaHesapId === id ? t + h.giris - h.cikis : t), 0);
    if (mevcut + f < 0) {
      const ad = state.bankaHesaplari.find((b) => b.id === id)?.ad ?? 'Banka hesabı';
      return `${ad} eksi bakiyeye düşer (mevcut ${formatMoney(mevcut)}, işlem sonrası ${formatMoney(mevcut + f)}). Vadesiz hesap eksi bakiye veremez.`;
    }
  }
  const stokFark = new Map<string, number>();
  const yonlu = (h: StokHareket) => (STOK_HAREKET_YON[h.hareketTuru] === 'giris' ? h.miktar : -h.miktar);
  for (const h of veri.stokHareketleri ?? []) stokFark.set(h.stokId, (stokFark.get(h.stokId) ?? 0) + isaret * yonlu(h));
  for (const [id, f] of stokFark) {
    if (f >= 0) continue;
    const mevcut = state.stokHareketleri.reduce((t, h) => (h.stokId === id ? t + yonlu(h) : t), 0);
    if (mevcut + f < -1e-9) {
      const st = state.stoklar.find((s) => s.id === id);
      return `${st?.ad ?? 'Stok'} kalanı sıfırın altına düşer (mevcut ${formatMiktar(mevcut)} ${st?.birim ?? ''}, işlem sonrası ${formatMiktar(mevcut + f)}). Önce bu stoğu kullanan çıkış işlemlerini silin.`;
    }
  }
  return undefined;
}

function islemPlani(state: State, islemId: string, cekModulu = false): SilmePlani {
  const hareketler = state.hareketler.filter((h) => h.islemId === islemId);
  const kasaHareketleri = state.kasaHareketleri.filter((h) => h.islemId === islemId);
  const bankaHareketleri = state.bankaHareketleri.filter((h) => h.islemId === islemId);
  const stokHareketleri = state.stokHareketleri.filter((h) => h.islemId === islemId);
  const faturalar = state.faturalar.filter((f) => f.islemId === islemId);
  const belgeler = state.belgeler.filter((b) => b.islemId === islemId);
  const veri: SilinenVeri = { hareketler, kasaHareketleri, bankaHareketleri, stokHareketleri, faturalar };
  if (belgeler.length) veri.belgeler = belgeler;
  const etkiler: string[] = [];
  const bos = (engel: string): SilmePlani => ({ tur: 'islem', modul: 'cari', baslik: 'Kayıt', ozet: '', etkiler: [], veri: {}, engel });

  if (!hareketler.length && !kasaHareketleri.length && !bankaHareketleri.length && !stokHareketleri.length && !faturalar.length) {
    return bos('Kayıt bulunamadı; daha önce silinmiş olabilir.');
  }

  // Çek durumları
  const cekler: SilinenCekDegisimi[] = [];
  let engel: string | undefined;
  for (const h of hareketler) {
    if (h.islemTuru !== 'cek-giris' && h.islemTuru !== 'cek-cikis') continue;
    const cek = cekBul(state, h);
    if (!cek) {
      etkiler.push('Bağlı çek kaydı bulunamadı; yalnızca cari satırı silinecek');
      continue;
    }
    const ad = `${cek.banka} · No ${cek.cekNo}`;
    if (h.islemTuru === 'cek-giris') {
      if (cek.durum !== 'portfoy') engel = `Çek (${ad}) şu an "${CEK_DURUM_ETIKET[cek.durum]}" durumunda. Önce çekin ${cek.durum === 'tahsil' ? 'kasa tahsilat' : 'çıkış (ciro)'} işlemini silin.`;
      cekler.push({ once: cek, sonra: null });
      etkiler.push(`Çek kaydı silinir · ${ad}`);
    } else if (cek.kendiCekimiz) {
      if (cek.durum !== 'verildi') engel = `Çek (${ad}) ödenmiş. Önce kasadaki çek ödeme işlemini silin.`;
      cekler.push({ once: cek, sonra: null });
      etkiler.push(`Kendi çekimiz silinir · ${ad}`);
    } else {
      if (cek.durum !== 'ciro') engel = `Çek (${ad}) "${CEK_DURUM_ETIKET[cek.durum]}" durumunda; ciro silinemez.`;
      cekler.push({ once: cek, sonra: { ...cek, durum: 'portfoy', verilenCariId: undefined, cikisIslemId: undefined } });
      etkiler.push(`Çek portföye geri döner · ${ad}`);
    }
  }
  for (const h of kasaHareketleri) {
    if (!h.cekId || (h.islemTuru !== 'cek-tahsilat' && h.islemTuru !== 'cek-odeme')) continue;
    const cek = state.cekler.find((c) => c.id === h.cekId);
    if (!cek) continue;
    const tahsil = h.islemTuru === 'cek-tahsilat';
    const sonra: Cek = { ...cek, durum: tahsil ? 'portfoy' : 'verildi' };
    cekler.push({ once: cek, sonra });
    etkiler.push(`Çek tekrar "${CEK_DURUM_ETIKET[sonra.durum]}" durumuna döner · ${cek.banka} · No ${cek.cekNo}`);
  }
  if (cekler.length) veri.cekler = cekler;

  // Başlık ve modül
  const fatura = faturalar[0];
  const ilkCari = hareketler[0];
  const ilkKasa = kasaHareketleri[0];
  const ilkBanka = bankaHareketleri[0];
  const ilkStok = stokHareketleri[0];
  let modul: SilinenModul;
  let baslik: string;
  let tutar: number | undefined;
  let tarih: string;
  if (fatura) {
    modul = 'fatura';
    baslik = `${CARI_ISLEM_ETIKET[fatura.tur]} ${fatura.belgeNo}`;
    tutar = fatura.toplam.cariTutar;
    tarih = fatura.tarih;
  } else if (ilkCari) {
    modul = cekler.length || cekModulu ? 'cek' : ilkBanka ? 'banka' : ilkKasa ? 'kasa' : 'cari';
    baslik = `${CARI_ISLEM_ETIKET[ilkCari.islemTuru]} ${ilkCari.belgeNo}`;
    tutar = tutarOf(ilkCari);
    tarih = ilkCari.tarih;
  } else if (ilkBanka) {
    modul = 'banka';
    baslik = `${BANKA_ISLEM_ETIKET[ilkBanka.islemTuru]} ${ilkBanka.belgeNo}`;
    const ana = bankaHareketleri.filter((h) => h.islemTuru !== 'masraf');
    tutar = ana.length ? Math.max(...ana.map((h) => h.giris + h.cikis)) : bankaHareketleri.reduce((t, h) => t + h.cikis, 0);
    tarih = ilkBanka.tarih;
  } else if (ilkKasa) {
    modul = cekler.length ? 'cek' : 'kasa';
    baslik = `${KASA_ISLEM_ETIKET[ilkKasa.islemTuru]} ${ilkKasa.belgeNo}`;
    tutar = ilkKasa.giris + ilkKasa.cikis;
    tarih = ilkKasa.tarih;
  } else {
    modul = 'stok';
    baslik = `${STOK_HAREKET_ETIKET[ilkStok!.hareketTuru]} ${ilkStok!.belgeNo}`;
    tutar = stokHareketleri.reduce((t, h) => t + h.tutar, 0) || undefined;
    tarih = ilkStok!.tarih;
  }

  const cariIds = benzersiz([...hareketler.map((h) => h.cariId), fatura?.cariId]);
  const ozetParca = [tarihTR(tarih), ...cariIds.map((id) => cariAdi(state.cariler.find((c) => c.id === id)))];
  if (!cariIds.length && fatura?.musteriAdi) ozetParca.push(fatura.musteriAdi);

  if (fatura) {
    etkiler.unshift(`Fatura belgesi · ${fatura.satirlar.length} satır`);
    const iadeler = state.faturalar.filter((x) => x.iadeFaturaNo === fatura.belgeNo);
    if (iadeler.length) etkiler.push(`Uyarı: bu faturaya bağlı iade faturası silinmez (${iadeler.map((x) => x.belgeNo).join(', ')})`);
  }
  if (hareketler.length) etkiler.push(`${sayi(hareketler.length, 'cari satırı')} · ${cariIds.map((id) => cariAdi(state.cariler.find((c) => c.id === id))).join(', ')}`);
  if (kasaHareketleri.length)
    etkiler.push(`${sayi(kasaHareketleri.length, 'kasa satırı')} · ${benzersiz(kasaHareketleri.map((h) => state.kasalar.find((k) => k.id === h.kasaId)?.ad)).join(', ')}`);
  if (bankaHareketleri.length)
    etkiler.push(
      `${sayi(bankaHareketleri.length, 'banka satırı')} · ${benzersiz(bankaHareketleri.map((h) => state.bankaHesaplari.find((b) => b.id === h.bankaHesapId)?.ad)).join(', ')}`,
    );
  if (stokHareketleri.length)
    etkiler.push(`${sayi(stokHareketleri.length, 'stok hareketi')} · ${benzersiz(stokHareketleri.map((h) => state.stoklar.find((s) => s.id === h.stokId)?.ad)).join(', ')}`);
  if (belgeler.length) etkiler.push(`${sayi(belgeler.length, 'ekli belge')} · ${belgeler.map((b) => b.ad).join(', ')}`);

  const durumEngeli = engel;
  engel ??= bakiyeEngeli(state, veri, -1);
  return { tur: 'islem', modul, baslik, ozet: ozetParca.join(' · '), tutar, etkiler, veri, engel, durumEngeli };
}

/**
 * Çekin silme/düzenleme işlemi: son aşamadaki işlem (tahsil/ödenmişse kasa işlemi, ciro edilmişse ciro),
 * aksi halde çeki oluşturan işlem (alınan çekte giriş, kendi çekimizde çıkış). cikis verilirse giriş/çıkış seçilir.
 */
export function cekIslemi(state: State, cek: Cek, cikis?: boolean): string | undefined {
  if (cikis === undefined && (cek.durum === 'tahsil' || cek.durum === 'odendi')) {
    const kasa = state.kasaHareketleri.find((h) => h.cekId === cek.id && (h.islemTuru === 'cek-tahsilat' || h.islemTuru === 'cek-odeme'));
    if (kasa) return kasa.islemId;
  }
  const c = cikis ?? (cek.kendiCekimiz || cek.durum === 'ciro');
  return state.hareketler.find((h) => (c ? h.islemTuru === 'cek-cikis' : h.islemTuru === 'cek-giris') && cekBul(state, h)?.id === cek.id)?.islemId;
}

/** Bir işlemin depoda en az bir satırı (ya da faturası) var mı? */
export function islemVarMi(state: State, islemId: string): boolean {
  return (
    state.hareketler.some((h) => h.islemId === islemId) ||
    state.kasaHareketleri.some((h) => h.islemId === islemId) ||
    state.bankaHareketleri.some((h) => h.islemId === islemId) ||
    state.stokHareketleri.some((h) => h.islemId === islemId) ||
    state.faturalar.some((f) => f.islemId === islemId)
  );
}

/** Sağ tık hedefinin bağlı olduğu işlem (belge eklemek için). Kartlarda ve işlemsiz çekte boş döner. */
export function hedefIslemId(state: State, hedef: SilmeHedefi): string | undefined {
  if (hedef.tur === 'islem') return islemVarMi(state, hedef.islemId) ? hedef.islemId : undefined;
  if (hedef.tur === 'cek') {
    const cek = state.cekler.find((c) => c.id === hedef.id);
    return cek ? cekIslemi(state, cek, hedef.cikis) : undefined;
  }
  return undefined;
}

/** Tek belgenin silinmesi: yalnızca belge bağlantısı Son Silinenler'e taşınır, işlem yerinde kalır. */
export function belgeSilmePlani(state: State, belgeId: string): SilmePlani {
  const b = state.belgeler.find((x) => x.id === belgeId);
  if (!b) return { tur: 'belge', modul: 'cari', baslik: 'Belge', ozet: '', etkiler: [], veri: {}, engel: 'Belge bulunamadı; daha önce silinmiş olabilir.' };
  const islem = islemPlani(state, b.islemId);
  const bulundu = islem.etkiler.length > 0;
  return {
    tur: 'belge',
    modul: islem.modul,
    baslik: `${BELGE_TURU_ETIKET[b.tur]} belgesi · ${b.ad}`,
    ozet: bulundu ? `${islem.baslik} · ${islem.ozet}` : '',
    etkiler: [],
    veri: { belgeler: [b] },
  };
}

/** Bir hedefin silinmesi halinde neyin silineceği (ve engel varsa nedeni). */
export function silmePlaniOlustur(state: State, hedef: SilmeHedefi): SilmePlani {
  const kartEngel = (n: number, ad: string) => `${ad} kartında ${n} kayıt var. Kartı silmek için önce bu hareketleri silin (ya da kartı kullanmayı bırakın).`;
  switch (hedef.tur) {
    case 'islem':
      return islemPlani(state, hedef.islemId);
    case 'cek': {
      const cek = state.cekler.find((c) => c.id === hedef.id);
      if (!cek) return { tur: 'islem', modul: 'cek', baslik: 'Çek', ozet: '', etkiler: [], veri: {}, engel: 'Çek bulunamadı.' };
      const islemId = cekIslemi(state, cek, hedef.cikis);
      if (islemId) return islemPlani(state, islemId, true);
      // Cari işlemi olmayan (eski/aktarılmış) çek: yalnızca çek kaydı silinir.
      {
        const acik = cek.durum === 'portfoy' || cek.durum === 'verildi';
        return {
          tur: 'islem',
          modul: 'cek',
          baslik: `Çek ${cek.banka} · No ${cek.cekNo}`,
          ozet: tarihTR(cek.vadeTarihi),
          tutar: cek.tutar,
          etkiler: ['Çek kaydı (bağlı cari işlemi yok)'],
          veri: { cekler: [{ once: cek, sonra: null }] },
          engel: acik ? undefined : `Çek "${CEK_DURUM_ETIKET[cek.durum]}" durumunda; önce bu durumu oluşturan işlemi silin.`,
        };
      }
    }
    case 'cari': {
      const c = state.cariler.find((x) => x.id === hedef.id);
      const n =
        state.hareketler.filter((h) => h.cariId === hedef.id || h.karsiCariId === hedef.id).length +
        state.cekler.filter((x) => x.alinanCariId === hedef.id || x.verilenCariId === hedef.id).length +
        state.faturalar.filter((f) => f.cariId === hedef.id).length +
        state.kasaHareketleri.filter((h) => h.cariId === hedef.id).length +
        state.bankaHareketleri.filter((h) => h.cariId === hedef.id).length +
        state.stokHareketleri.filter((h) => h.cariId === hedef.id).length;
      return {
        tur: 'cari',
        modul: 'cari',
        baslik: `Cari kart ${c?.kod ?? ''}`.trim(),
        ozet: cariAdi(c),
        etkiler: ['Cari kart'],
        veri: c ? { cariler: [c] } : {},
        engel: !c ? 'Cari kart bulunamadı.' : n ? kartEngel(n, cariAdi(c)) : undefined,
      };
    }
    case 'kasa': {
      const k = state.kasalar.find((x) => x.id === hedef.id);
      const n = state.kasaHareketleri.filter((h) => h.kasaId === hedef.id).length + state.bankaHareketleri.filter((h) => h.kasaId === hedef.id).length + state.faturalar.filter((f) => f.kasaId === hedef.id).length;
      return {
        tur: 'kasa',
        modul: 'kasa',
        baslik: `Kasa ${k?.kod ?? ''}`.trim(),
        ozet: k?.ad ?? '',
        etkiler: ['Kasa kartı'],
        veri: k ? { kasalar: [k] } : {},
        engel: !k ? 'Kasa bulunamadı.' : n ? kartEngel(n, k.ad) : state.kasalar.length <= 1 ? 'Tek kasa silinemez; en az bir kasa bulunmalı.' : undefined,
      };
    }
    case 'banka-hesabi': {
      const b = state.bankaHesaplari.find((x) => x.id === hedef.id);
      const n =
        state.bankaHareketleri.filter((h) => h.bankaHesapId === hedef.id || h.karsiBankaHesapId === hedef.id).length +
        state.kasaHareketleri.filter((h) => h.bankaHesapId === hedef.id).length;
      return {
        tur: 'banka-hesabi',
        modul: 'banka',
        baslik: `Banka hesabı ${b?.kod ?? ''}`.trim(),
        ozet: b ? [b.ad, b.iban].filter(Boolean).join(' · ') : '',
        etkiler: ['Banka hesap kartı'],
        veri: b ? { bankaHesaplari: [b] } : {},
        engel: !b ? 'Banka hesabı bulunamadı.' : n ? kartEngel(n, b.ad) : undefined,
      };
    }
    case 'stok': {
      const s = state.stoklar.find((x) => x.id === hedef.id);
      const n = state.stokHareketleri.filter((h) => h.stokId === hedef.id).length + state.faturalar.filter((f) => f.satirlar.some((x) => x.stokId === hedef.id)).length;
      return {
        tur: 'stok',
        modul: 'stok',
        baslik: `Stok kartı ${s?.kod ?? ''}`.trim(),
        ozet: s?.ad ?? '',
        etkiler: ['Stok kartı'],
        veri: s ? { stoklar: [s] } : {},
        engel: !s ? 'Stok kartı bulunamadı.' : n ? kartEngel(n, s.ad) : undefined,
      };
    }
  }
}

/** Geri yüklemeyi engelleyen bir durum varsa açıklaması. */
export function geriYuklemeEngeli(state: State, k: SilinenKayit): string | undefined {
  if (k.geriYukleme) return 'Bu kayıt zaten geri yüklendi.';
  const v = k.veri;
  if (k.tur === 'belge' && (v.belgeler ?? []).some((b) => !islemVarMi(state, b.islemId))) return 'Belgenin bağlı olduğu işlem artık yok; önce işlemi geri yükleyin.';
  const varMi = <T extends { id: string }>(liste: T[], id: string | undefined) => !id || liste.some((x) => x.id === id);
  for (const h of v.hareketler ?? []) {
    if (!varMi(state.cariler, h.cariId) || !varMi(state.cariler, h.karsiCariId)) return 'Bağlı cari kart artık yok; önce cari kartı geri yükleyin.';
  }
  for (const h of v.kasaHareketleri ?? []) {
    if (!varMi(state.kasalar, h.kasaId)) return 'Bağlı kasa artık yok; önce kasayı geri yükleyin.';
    if (!varMi(state.bankaHesaplari, h.bankaHesapId)) return 'Bağlı banka hesabı artık yok; önce banka hesabını geri yükleyin.';
  }
  for (const h of v.bankaHareketleri ?? []) {
    if (!varMi(state.bankaHesaplari, h.bankaHesapId) || !varMi(state.bankaHesaplari, h.karsiBankaHesapId)) return 'Bağlı banka hesabı artık yok; önce banka hesabını geri yükleyin.';
    if (!varMi(state.kasalar, h.kasaId)) return 'Bağlı kasa artık yok; önce kasayı geri yükleyin.';
  }
  for (const h of v.stokHareketleri ?? []) if (!varMi(state.stoklar, h.stokId)) return 'Bağlı stok kartı artık yok; önce stok kartını geri yükleyin.';
  for (const f of v.faturalar ?? []) {
    if (state.faturalar.some((x) => x.belgeNo === f.belgeNo)) return `${f.belgeNo} numarası bu arada başka bir faturaya verilmiş; geri yüklenemez.`;
    if (!varMi(state.cariler, f.cariId)) return 'Faturanın cari kartı artık yok; önce cari kartı geri yükleyin.';
  }
  for (const d of v.cekler ?? []) {
    const simdi = state.cekler.find((c) => c.id === d.once.id);
    if (d.sonra === null ? !!simdi : !simdi || simdi.durum !== d.sonra.durum) return `Çek (${d.once.banka} · No ${d.once.cekNo}) silmeden sonra başka bir işlemde kullanılmış; geri yüklenemez.`;
  }
  for (const c of v.cariler ?? []) if (state.cariler.some((x) => x.kod === c.kod)) return `${c.kod} kodu başka bir cari karta verilmiş.`;
  for (const c of v.kasalar ?? []) if (state.kasalar.some((x) => x.kod === c.kod)) return `${c.kod} kodu başka bir kasaya verilmiş.`;
  for (const b of v.bankaHesaplari ?? []) {
    if (state.bankaHesaplari.some((x) => x.kod === b.kod)) return `${b.kod} kodu başka bir banka hesabına verilmiş.`;
    // IBAN isteğe bağlı: yalnızca iki tarafta da girilmişse karşılaştırılır.
    const iban = ibanBos(b.iban) ? '' : ibanBicimle(b.iban!);
    if (iban && state.bankaHesaplari.some((x) => !ibanBos(x.iban) && ibanBicimle(x.iban!) === iban)) return `${iban} IBAN'ı başka bir banka hesabında kullanılıyor.`;
  }
  for (const s of v.stoklar ?? []) if (state.stoklar.some((x) => x.kod === s.kod)) return `${s.kod} kodu başka bir stok kartına verilmiş.`;
  return bakiyeEngeli(state, v, 1);
}

/** Düzenleme sonrası: etkilenen kasa/banka hesabı eksiye, stok kalanı sıfırın altına düşmüş mü? */
export function sonBakiyeEngeli(state: State, ids: { kasa: Set<string>; banka: Set<string>; stok: Set<string> }): string | undefined {
  for (const id of ids.kasa) {
    const b = state.kasaHareketleri.reduce((t, h) => (h.kasaId === id ? t + h.giris - h.cikis : t), 0);
    if (b < 0) return `${state.kasalar.find((k) => k.id === id)?.ad ?? 'Kasa'} eksi bakiyeye düşer (${formatMoney(b)}). Kasa eksi bakiye veremez.`;
  }
  for (const id of ids.banka) {
    const b = state.bankaHareketleri.reduce((t, h) => (h.bankaHesapId === id ? t + h.giris - h.cikis : t), 0);
    if (b < 0) return `${state.bankaHesaplari.find((x) => x.id === id)?.ad ?? 'Banka hesabı'} eksi bakiyeye düşer (${formatMoney(b)}). Vadesiz hesap eksi bakiye veremez.`;
  }
  for (const id of ids.stok) {
    const k = state.stokHareketleri.reduce((t, h) => (h.stokId === id ? t + (STOK_HAREKET_YON[h.hareketTuru] === 'giris' ? h.miktar : -h.miktar) : t), 0);
    if (k < -1e-9) {
      const st = state.stoklar.find((x) => x.id === id);
      return `${st?.ad ?? 'Stok'} kalanı sıfırın altına düşer (${formatMiktar(k)} ${st?.birim ?? ''}).`;
    }
  }
  return undefined;
}
