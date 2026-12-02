/* Özet / yönetici raporları: kâr-zarar, gelir-gider, likidite, yönetici özeti. */
import { FATURA_TARAF, faturaSatirHesapla } from '@muhasebe/shared';
import { acikMi, gunFarki } from '../../cek/cekUi';
import { cariAdi } from '../../cari/cariUi';
import {
  araliktaMi,
  ayEtiket,
  bosAylariAt,
  aylar,
  cariBakiyeTarihte,
  cariHesapGrubu,
  cariYaslandirma,
  faturaIsaret,
  faturaMatrah,
  gelirTablosu,
  kdvHesapla,
  MASRAF_GRUP,
  nakitTarihte,
  stokDonemKar,
  stokTarihte,
  yuzde,
  yuzdeMetin,
  type Veri,
} from '../raporHesap';
import type { Deger, Kpi, RaporFiltre, RaporSonuc, Satir } from '../raporModel';


export function karZararRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const g = gelirTablosu(v, f);
  const s = (ad: string, tutar: number, stil?: Satir['stil'], hesap = ''): Satir => ({ hucreler: [hesap, ad, tutar, yuzde(tutar, g.netSatis)], stil });
  return {
    kpiler: [
      { etiket: 'Net satışlar', deger: g.netSatis },
      { etiket: 'Brüt satış kârı', deger: g.brutKar, ipucu: `Marj ${yuzdeMetin(yuzde(g.brutKar, g.netSatis))}`, ton: g.brutKar >= 0 ? 'pozitif' : 'negatif' },
      { etiket: 'Faaliyet kârı', deger: g.faaliyetKari, ton: g.faaliyetKari >= 0 ? 'pozitif' : 'negatif' },
      { etiket: 'Dönem kârı (vergi öncesi)', deger: g.donemKari, ipucu: `Marj ${yuzdeMetin(yuzde(g.donemKari, g.netSatis))}`, ton: g.donemKari >= 0 ? 'pozitif' : 'negatif' },
    ],
    bolumler: [
      {
        baslik: 'Gelir tablosu özeti',
        aciklama: 'Belge verisinden hazırlanan yönetim raporudur (resmi gelir tablosu değildir). Oran: net satışlara göre.',
        kolonlar: [{ baslik: 'Hesap', ikincil: true }, { baslik: 'Kalem' }, { baslik: 'Tutar', tip: 'para' }, { baslik: 'Oran', tip: 'yuzde' }],
        satirlar: [
          s('Brüt satışlar', g.brutSatis, undefined, '600'),
          s('(−) Satıştan iadeler', -g.satisIade, undefined, '610'),
          s('Net satışlar', g.netSatis, 'ara'),
          s('(−) Satılan malın maliyeti', -g.smm, undefined, '621'),
          s('Brüt satış kârı', g.brutKar, 'ara'),
          s('(−) Hizmet ve gider alımları (sınıflandırılmamış)', -g.hizmetGider, undefined, '760/770'),
          s('(−) Banka masrafları ve BSMV', -g.bankaGenelYonetim, undefined, '770'),
          s('Faaliyet kârı', g.faaliyetKari, 'ara'),
          s('(−) Komisyon giderleri', -g.komisyon, undefined, '653'),
          s('(−) Finansman giderleri', -g.finansman, undefined, '780'),
          s('Dönem kârı (vergi öncesi)', g.donemKari, 'vurgu'),
        ],
      },
      {
        baslik: 'Bilgi: stoğa alınan net alımlar',
        kolonlar: [{ baslik: 'Kalem' }, { baslik: 'Tutar', tip: 'para' }],
        satirlar: [{ hucreler: ['Dönemde stoğa giren mal alımları (alış + müstahsil − alış iadesi, KDV hariç)', g.stokAlimlari] }],
      },
    ],
    notlar: [
      'Satılan malın maliyeti hareketli ağırlıklı ortalama maliyetle hesaplanır; satış iadesiyle stoğa dönen malın maliyeti düşülür.',
      'Stok kartı seçilmeyen ya da hizmet kartlı alış satırları gider sayılır. Demirbaş/taşıt alımı (254/255) varsa bu satırda yanlışlıkla gider görünür.',
      'Amortisman, personel giderleri, kur farkı ve vergi karşılığı (691) yevmiye modülü olmadan hesaplanamaz.',
    ],
  };
}

export function gelirGiderRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const ay = aylar(f.bas, f.bit);
  const satir = () => ay.map(() => 0);
  const satis = satir();
  const iade = satir();
  const malAlis = satir();
  const mustahsil = satir();
  const hizmet = satir();
  const masraf = satir();
  const finans = satir();
  for (const fa of v.faturalar) {
    const i = ay.indexOf(fa.tarih.slice(0, 7));
    if (i < 0 || !araliktaMi(fa.tarih, f)) continue;
    const { taraf, iade: iadeMi } = FATURA_TARAF[fa.tur];
    if (taraf === 'satis') {
      if (iadeMi) iade[i]! += faturaMatrah(fa);
      else satis[i]! += faturaMatrah(fa);
      continue;
    }
    if (fa.tur === 'mustahsil-makbuzu') {
      mustahsil[i]! += faturaMatrah(fa);
      continue;
    }
    for (const s of fa.satirlar) {
      const st = v.stokById(s.stokId);
      const net = faturaSatirHesapla(s).net;
      const hedef = st && st.tur !== 'hizmet' ? malAlis : hizmet;
      hedef[i]! += faturaIsaret(fa) * net;
    }
  }
  for (const h of v.bankaHareketleri) {
    const i = ay.indexOf(h.tarih.slice(0, 7));
    if (i < 0 || h.islemTuru !== 'masraf' || !h.masrafTuru || !araliktaMi(h.tarih, f)) continue;
    if (MASRAF_GRUP[h.masrafTuru] === '780') finans[i]! += h.cikis;
    else masraf[i]! += h.cikis;
  }
  const sum = (r: number[]) => r.reduce((t, x) => t + x, 0);
  const gelir = satis.map((x, i) => x - iade[i]!);
  const gider = malAlis.map((x, i) => x + mustahsil[i]! + hizmet[i]! + masraf[i]! + finans[i]!);
  const fark = gelir.map((x, i) => x - gider[i]!);
  const r = (ad: string, d: number[], stil?: Satir['stil']): Satir => ({ hucreler: [ad, ...d, sum(d)], stil });
  const bos = (ad: string): Satir => ({ hucreler: [ad, ...ay.map((): Deger => null), null], stil: 'baslik' });
  const tablo = bosAylariAt(
    ay,
    ay.map((_, i) => !!(gelir[i] || gider[i])),
    [
      bos('Gelirler'),
      r('Satışlar (toptan + perakende)', satis),
      r('(−) Satış iadeleri', iade.map((x) => -x)),
      r('Toplam gelir', gelir, 'ara'),
      bos('Giderler'),
      r('Mal alımları (net)', malAlis),
      r('Müstahsil alımları', mustahsil),
      r('Hizmet ve gider alımları', hizmet),
      r('Banka masraf ve komisyonları', masraf),
      r('Finansman giderleri', finans),
      r('Toplam gider', gider, 'ara'),
      r('Gelir − gider', fark, 'vurgu'),
    ],
  );
  return {
    kpiler: [
      { etiket: 'Toplam gelir', deger: sum(gelir), ton: 'pozitif' },
      { etiket: 'Toplam gider', deger: sum(gider), ton: 'negatif' },
      { etiket: 'Gelir − gider', deger: sum(fark), ton: sum(fark) >= 0 ? 'pozitif' : 'negatif' },
    ],
    bolumler: [
      {
        baslik: 'Aylık gelir-gider tablosu',
        aciklama: 'Belge (fatura) esaslı, KDV hariç. Mal alımları alındığı ay gider yazılır; stok etkisi için Kâr/zarar özetine bakın. Hareketsiz aylar gösterilmez.',
        kolonlar: [{ baslik: 'Kalem' }, ...tablo.aylar.map((a) => ({ baslik: ayEtiket(a), tip: 'para' as const })), { baslik: 'Toplam', tip: 'para' }],
        satirlar: tablo.satirlar,
      },
    ],
  };
}
export function likiditeRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const n = nakitTarihte(v, f.bit);
  const portfoyCek = v.cekler.filter((c) => c.durum === 'portfoy').reduce((t, c) => t + c.tutar, 0);
  const verilenCek = v.cekler.filter((c) => c.durum === 'verildi').reduce((t, c) => t + c.tutar, 0);
  const gruplar = new Map<string, { taraf: 'aktif' | 'pasif'; tutar: number }>();
  for (const c of v.cariler) {
    const b = cariBakiyeTarihte(v, c.id, f.bit);
    if (!b) continue;
    const g = cariHesapGrubu(c, b);
    const k = `${g.kod} ${g.ad}`;
    const o = gruplar.get(k) ?? { taraf: g.taraf, tutar: 0 };
    o.tutar += Math.abs(b);
    gruplar.set(k, o);
  }
  let stok = 0;
  for (const s of v.stoklar) if (s.tur !== 'hizmet') stok += Math.max(stokTarihte(v, s.id, f.bit).ozet.deger, 0);
  const sirali = [...gruplar.entries()].sort(([a], [b]) => a.localeCompare(b, 'tr-TR', { numeric: true }));
  const aktifCari = sirali.filter(([, o]) => o.taraf === 'aktif');
  const pasifCari = sirali.filter(([, o]) => o.taraf === 'pasif');
  const hazir = n.kasa + n.banka;
  const donen = hazir + portfoyCek + aktifCari.reduce((t, [, o]) => t + o.tutar, 0) + stok;
  const kvb = verilenCek + pasifCari.reduce((t, [, o]) => t + o.tutar, 0);
  const oran = (a: number) => (kvb ? Math.round((a / kvb) * 100) / 100 : null);
  const oranMetin = (x: number | null) => (x == null ? '—' : x.toLocaleString('tr-TR', { minimumFractionDigits: 2 }));
  const cari = oran(donen);
  const asit = oran(donen - stok);
  const nakit = oran(hazir + portfoyCek);
  const satirlar: Satir[] = [
    { hucreler: ['', 'Dönen varlıklar', null], stil: 'baslik' },
    { hucreler: ['100', 'Kasa', n.kasa] },
    { hucreler: ['101', 'Alınan çekler (portföy)', portfoyCek] },
    { hucreler: ['102', 'Bankalar', n.banka] },
    ...aktifCari.map(([k, o]): Satir => ({ hucreler: [k.slice(0, 3), k.slice(4), o.tutar] })),
    { hucreler: ['15x', 'Stoklar (maliyet)', stok] },
    { hucreler: ['', 'Toplam dönen varlıklar', donen], stil: 'ara' },
    { hucreler: ['', 'Kısa vadeli yabancı kaynaklar', null], stil: 'baslik' },
    { hucreler: ['103', 'Verilen çekler (ödenmemiş)', verilenCek] },
    ...pasifCari.map(([k, o]): Satir => ({ hucreler: [k.slice(0, 3), k.slice(4), o.tutar] })),
    { hucreler: ['', 'Toplam kısa vadeli borçlar', kvb], stil: 'ara' },
    { hucreler: ['', 'Net işletme sermayesi', donen - kvb], stil: 'vurgu' },
  ];
  const ton = (x: number | null, iyi: number) => (x == null ? 'notr' : x >= iyi ? 'pozitif' : 'uyari');
  return {
    kpiler: [
      { etiket: 'Cari oran', deger: oranMetin(cari), ipucu: 'Dönen varlık ÷ KV borç (ideal ≥ 1,5)', ton: ton(cari, 1.5) },
      { etiket: 'Asit-test oranı', deger: oranMetin(asit), ipucu: '(Dönen − stok) ÷ KV borç (ideal ≥ 1)', ton: ton(asit, 1) },
      { etiket: 'Nakit oranı', deger: oranMetin(nakit), ipucu: '(Hazır değer + çek) ÷ KV borç', ton: ton(nakit, 0.2) },
      { etiket: 'Net işletme sermayesi', deger: donen - kvb, ton: donen >= kvb ? 'pozitif' : 'negatif' },
    ],
    bolumler: [
      {
        baslik: 'Likidite tablosu',
        aciklama: 'Bitiş tarihi itibarıyla. Cari bakiyeler türüne ve yönüne göre TDHP gruplarına ayrılır.',
        kolonlar: [{ baslik: 'Hesap' }, { baslik: 'Kalem' }, { baslik: 'Tutar', tip: 'para' }],
        satirlar,
      },
    ],
    notlar: ['Çekler güncel durumdan alınır. Vergi, SGK, KDV borçları ve banka kredileri bu veride yer almadığından kısa vadeli borçlar eksik olabilir.'],
  };
}

/** Yönetici özeti: tek sayfada temel göstergeler ve dikkat gerektiren kalemler. */
export function yoneticiOzetiRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const g = gelirTablosu(v, f);
  const n = nakitTarihte(v, f.bit);
  const kdv = kdvHesapla(v.faturalar.filter((fa) => araliktaMi(fa.tarih, f)));
  let alacak = 0;
  let borc = 0;
  let gecmis = 0;
  const gecmisListe: { ad: string; id: string; tutar: number; gun: number }[] = [];
  for (const c of v.cariler) {
    const y = cariYaslandirma(v, c, f.bit);
    if (y.net > 0) {
      alacak += y.net;
      gecmis += y.vadesiGecmis;
      if (y.vadesiGecmis) gecmisListe.push({ ad: cariAdi(c), id: c.id, tutar: y.vadesiGecmis, gun: y.ortGecikme });
    } else borc -= y.net;
  }
  let stokDeger = 0;
  let kritik = 0;
  const urunler: { ad: string; id: string; satis: number; kar: number }[] = [];
  for (const s of v.stoklar) {
    if (s.tur !== 'hizmet') {
      const o = stokTarihte(v, s.id, f.bit).ozet;
      stokDeger += o.deger;
      if (s.kritikSeviye != null && o.kalan < s.kritikSeviye) kritik++;
    }
    const k = stokDonemKar(v, s, f);
    if (k.netSatis) urunler.push({ ad: s.ad, id: s.id, satis: k.netSatis, kar: k.kar });
  }
  const portfoy = v.cekler.filter((c) => c.durum === 'portfoy');
  const verilen = v.cekler.filter((c) => c.durum === 'verildi');

  // Aylık özet
  const ay = aylar(f.bas, f.bit);
  const aylik = ay.map((a) => {
    let satis = 0;
    let alis = 0;
    let tahsilat = 0;
    let odeme = 0;
    for (const fa of v.faturalar) {
      if (!fa.tarih.startsWith(a) || !araliktaMi(fa.tarih, f)) continue;
      if (FATURA_TARAF[fa.tur].taraf === 'satis') satis += faturaIsaret(fa) * faturaMatrah(fa);
      else alis += faturaIsaret(fa) * faturaMatrah(fa);
    }
    for (const h of v.hareketler) {
      if (!h.tarih.startsWith(a) || !araliktaMi(h.tarih, f)) continue;
      if (h.islemTuru === 'tahsilat' || h.islemTuru === 'cek-giris') tahsilat += h.alacak;
      if (h.islemTuru === 'odeme' || h.islemTuru === 'cek-cikis') odeme += h.borc;
    }
    return { a, satis, alis, tahsilat, odeme };
  });
  const aktifAylar = aylik.filter((x) => x.satis || x.alis || x.tahsilat || x.odeme);

  // Müşteri sıralaması
  const musteri = new Map<string, number>();
  for (const fa of v.faturalar) {
    if (!araliktaMi(fa.tarih, f) || FATURA_TARAF[fa.tur].taraf !== 'satis') continue;
    const k = fa.cariId ?? '';
    musteri.set(k, (musteri.get(k) ?? 0) + faturaIsaret(fa) * faturaMatrah(fa));
  }
  const yaklasan = v.cekler.filter((c) => acikMi(c) && gunFarki(f.bit, c.vadeTarihi) <= 30).sort((a, b) => a.vadeTarihi.localeCompare(b.vadeTarihi));
  const kdvFark = kdv.hesaplanan - kdv.indirilecek;

  const kpiler: Kpi[] = [
    { etiket: 'Net satışlar', deger: g.netSatis, ipucu: 'KDV hariç' },
    { etiket: 'Brüt kâr', deger: g.brutKar, ipucu: `Marj ${yuzdeMetin(yuzde(g.brutKar, g.netSatis))}`, ton: g.brutKar >= 0 ? 'pozitif' : 'negatif' },
    { etiket: 'Dönem kârı (vergi öncesi)', deger: g.donemKari, ton: g.donemKari >= 0 ? 'pozitif' : 'negatif' },
    { etiket: 'Hazır değerler', deger: n.kasa + n.banka, ipucu: 'Kasa + banka' },
    { etiket: 'Cari alacaklar', deger: alacak, ipucu: `Vadesi geçmiş ${(gecmis / 100).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL`, ton: gecmis ? 'uyari' : 'pozitif' },
    { etiket: 'Cari borçlar', deger: borc, ton: 'negatif' },
    { etiket: 'Çek pozisyonu', deger: portfoy.reduce((t, c) => t + c.tutar, 0) - verilen.reduce((t, c) => t + c.tutar, 0), ipucu: `${portfoy.length} alınan · ${verilen.length} verilen` },
    { etiket: kdvFark >= 0 ? 'Ödenecek KDV' : 'Devreden KDV', deger: Math.abs(kdvFark), ipucu: 'Dönem toplamı', ton: kdvFark >= 0 ? 'negatif' : 'pozitif' },
    { etiket: 'Stok değeri', deger: stokDeger, ipucu: kritik ? `${kritik} kart kritik seviyede` : 'Kritik stok yok', ton: kritik ? 'uyari' : 'notr' },
  ];
  return {
    kpiler,
    bolumler: [
      {
        baslik: 'Aylık özet',
        kolonlar: [{ baslik: 'Ay' }, { baslik: 'Net satış', tip: 'para' }, { baslik: 'Net alış', tip: 'para' }, { baslik: 'Tahsilat (nakit/banka/çek)', tip: 'para' }, { baslik: 'Ödeme (nakit/banka/çek)', tip: 'para' }],
        satirlar: aktifAylar.map((x) => ({ hucreler: [ayEtiket(x.a), x.satis, x.alis, x.tahsilat, x.odeme] })),
        toplam: ['Toplam', aylik.reduce((t, x) => t + x.satis, 0), aylik.reduce((t, x) => t + x.alis, 0), aylik.reduce((t, x) => t + x.tahsilat, 0), aylik.reduce((t, x) => t + x.odeme, 0)],
        bos: 'Dönemde hareket yok.',
      },
      {
        baslik: 'En çok satış yapılan müşteriler',
        kolonlar: [{ baslik: 'Müşteri' }, { baslik: 'Net satış', tip: 'para' }, { baslik: 'Pay', tip: 'yuzde' }],
        satirlar: [...musteri.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([id, t]) => {
            const c = v.cariById(id);
            return { hucreler: [c ? cariAdi(c) : 'Perakende müşteriler', t, yuzde(t, g.netSatis)], link: c ? `/cari/${c.id}` : undefined };
          }),
        bos: 'Dönemde satış yok.',
      },
      {
        baslik: 'En kârlı ürünler',
        kolonlar: [{ baslik: 'Ürün / hizmet' }, { baslik: 'Net satış', tip: 'para' }, { baslik: 'Brüt kâr', tip: 'para' }, { baslik: 'Marj', tip: 'yuzde' }],
        satirlar: urunler
          .sort((a, b) => b.kar - a.kar)
          .slice(0, 5)
          .map((u) => ({ hucreler: [u.ad, u.satis, u.kar, yuzde(u.kar, u.satis)], link: `/stok/${u.id}` })),
        bos: 'Dönemde ürün satışı yok.',
      },
      {
        baslik: 'Vadesi geçmiş alacaklar',
        kolonlar: [{ baslik: 'Cari' }, { baslik: 'Vadesi geçmiş tutar', tip: 'para' }, { baslik: 'Ort. gecikme (gün)', tip: 'sayi' }],
        satirlar: gecmisListe
          .sort((a, b) => b.tutar - a.tutar)
          .slice(0, 5)
          .map((x) => ({ hucreler: [x.ad, x.tutar, x.gun], link: `/cari/${x.id}` })),
        bos: 'Vadesi geçmiş alacak yok.',
      },
      {
        baslik: '30 gün içinde vadesi gelen çekler',
        kolonlar: [{ baslik: 'Vade', tip: 'tarih' }, { baslik: 'Çek' }, { baslik: 'Yön' }, { baslik: 'Tutar', tip: 'para' }],
        satirlar: yaklasan.map((c) => ({ hucreler: [c.vadeTarihi, `${c.banka} · No ${c.cekNo}`, c.durum === 'portfoy' ? 'Tahsil edilecek' : 'Ödenecek', c.tutar], stil: c.vadeTarihi < f.bit ? 'uyari' : undefined })),
        bos: 'Yaklaşan çek yok.',
      },
    ],
  };
}
