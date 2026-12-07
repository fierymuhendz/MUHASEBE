/**
 * Genel Durum Raporu: tarih itibarıyla stok, cari, kasa, banka ve çek durumları ile
 * tek tabloda genel durum özeti. Tutarlar kuruştur; yalnızca gösterimde biçimlenir.
 *
 * Cari türü seçimi yalnızca Cari Durumu bölümünü ve özetteki "Açık cari hesap" tutarını etkiler.
 */
import { cariTurEtiketi, stokYuruyen, type CariKart, type CariTur, type Cek } from '@muhasebe/shared';
import type { CariStore } from '@/data/cariStore';
import { gunEkle } from '@/components/form';
import { cariAdi } from '../cari/cariUi';
import type { Bolum, RaporSonuc, Satir } from './raporModel';

export interface GenelDurumFiltre {
  /** Rapor tarihi (ISO); tüm bakiyeler bu tarih itibarıyla. */
  tarih: string;
  /** Dahil edilecek cari türleri; boş dizi = tümü. */
  cariTurleri: CariTur[];
}

export interface GenelDurumOzet {
  kasa: number;
  banka: number;
  nakit: number;
  eldekiCek: number;
  ciroCek: number;
  verilenCek: number;
  stok: number;
  /** Net cari bakiye (pozitif: cariler bize borçlu). */
  cari: number;
  cariBorclu: number;
  cariAlacakli: number;
  genelToplam: number;
}

const kodSirasi = (a: { kod: string }, b: { kod: string }) => a.kod.localeCompare(b.kod, 'tr-TR', { numeric: true });

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const ayAdi = (ym: string) => `${AYLAR[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/**
 * Rapor tarihindeki çekler: rapor tarihinden sonra alınmış ya da verilmiş çekler hariç, durum da rapor tarihindeki
 * haliyle. Rapor tarihinden SONRA tahsil edilen / ödenen / ciro edilen çek o tarihte hâlâ portföyde (ya da verilmiş,
 * ödenmemiş) sayılır; aksi halde ne çeklerde ne kasada görünür ve genel toplam çek tutarı kadar eksik çıkar.
 * Giriş tarihi bağlı işlemden (`girisIslemId` alınan çekte, `cikisIslemId` kendi çekimizde) ya da aktarılmış
 * çekteki `girisTarihi`nden bulunur; bilinmiyorsa çek baştan beri var sayılır. Kapanış tarihi tahsil/ödemede çeke
 * bağlı kasa/banka satırından, ciroda çıkış işleminden bulunur; bilinmiyorsa bugünkü durum kullanılır.
 */
export function cekDurumlari(v: Pick<CariStore, 'cekler' | 'hareketler' | 'kasaHareketleri' | 'bankaHareketleri'>, tarih: string) {
  const islemTarihi = new Map<string, string>();
  for (const h of [...v.hareketler, ...v.kasaHareketleri, ...v.bankaHareketleri]) if (h.islemId && !islemTarihi.has(h.islemId)) islemTarihi.set(h.islemId, h.tarih);
  const kapanis = new Map<string, string>();
  for (const h of [...v.kasaHareketleri, ...v.bankaHareketleri]) {
    if (!h.cekId) continue;
    const o = kapanis.get(h.cekId);
    if (!o || h.tarih < o) kapanis.set(h.cekId, h.tarih);
  }
  const oncedenVar = (c: Cek) => {
    const g = islemTarihi.get((c.kendiCekimiz ? c.cikisIslemId : c.girisIslemId) ?? '') ?? c.girisTarihi;
    return !g || g <= tarih;
  };
  /** Rapor tarihindeki durum. */
  const durum = (c: Cek): Cek['durum'] => {
    const kapanmaTarihi =
      c.durum === 'tahsil' || c.durum === 'odendi'
        ? kapanis.get(c.id)
        : c.durum === 'ciro' && !c.kendiCekimiz
          ? islemTarihi.get(c.cikisIslemId ?? '')
          : undefined;
    if (kapanmaTarihi && kapanmaTarihi > tarih) return c.kendiCekimiz ? 'verildi' : 'portfoy';
    return c.durum;
  };
  const hepsi = v.cekler.filter(oncedenVar).map((c) => ({ c, d: durum(c) }));
  return {
    eldeki: hepsi.filter((x) => x.d === 'portfoy').map((x) => x.c),
    verilen: hepsi.filter((x) => x.d === 'verildi').map((x) => x.c),
    ciro: hepsi.filter((x) => x.d === 'ciro' && x.c.vadeTarihi >= tarih).map((x) => x.c),
  };
}

/** Bakiyenin son vadesi: bakiye yönündeki en son hareketin vadesi (yoksa belge tarihi + carinin vade günü). */
function cariVade(v: CariStore, c: CariKart, tarih: string, bakiye: number): string | null {
  let son: { tarih: string; vade: string } | null = null;
  for (const h of v.hareketler) {
    if (h.cariId !== c.id || h.tarih > tarih) continue;
    if (bakiye > 0 ? h.borc <= 0 : h.alacak <= 0) continue;
    if (!son || h.tarih >= son.tarih) son = { tarih: h.tarih, vade: h.vadeTarihi ?? gunEkle(h.tarih, c.vadeGun ?? 0) };
  }
  return son?.vade ?? null;
}

function cekAylik(baslik: string, list: Cek[], aciklama: string): Bolum {
  const aylik = new Map<string, { adet: number; tutar: number }>();
  for (const c of list) {
    const k = c.vadeTarihi.slice(0, 7);
    const o = aylik.get(k) ?? { adet: 0, tutar: 0 };
    o.adet++;
    o.tutar += c.tutar;
    aylik.set(k, o);
  }
  return {
    baslik,
    aciklama,
    kolonlar: [{ baslik: 'Vade ayı' }, { baslik: 'Evrak adedi', tip: 'sayi' }, { baslik: 'Toplam tutar', tip: 'para' }],
    satirlar: [...aylik.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, o]) => ({ hucreler: [ayAdi(k), o.adet, o.tutar] })),
    toplam: ['Toplam', list.length, list.reduce((t, c) => t + c.tutar, 0)],
    bos: 'Çek yok.',
    kaydir: true,
  };
}

export function genelDurumRaporu(v: CariStore, f: GenelDurumFiltre): { sonuc: RaporSonuc; ozet: GenelDurumOzet } {
  const { tarih } = f;

  /*
   * Stok durumu (hizmetler hariç; hareketli ağırlıklı ortalama maliyet). Eksi bakiyeli stok ortalama maliyetle
   * eksi değer alır ve toplamdan düşer. Raporda elle birim fiyat girilen stokta değer = miktar × elle fiyat.
   */
  const elleFiyat = new Map((v.stokRaporFiyatlari ?? []).map((x) => [x.id, x.birimFiyat]));
  const stokHareketleri = new Map<string, CariStore['stokHareketleri']>();
  for (const h of v.stokHareketleri) {
    if (h.tarih > tarih) continue;
    const l = stokHareketleri.get(h.stokId);
    if (l) l.push(h);
    else stokHareketleri.set(h.stokId, [h]);
  }
  const stokSatirlar: Satir[] = [];
  let stokMiktar = 0;
  let stokDeger = 0;
  let eksiStok = 0;
  let elleStok = 0;
  for (const s of [...v.stoklar].filter((s) => s.tur !== 'hizmet').sort(kodSirasi)) {
    const o = stokYuruyen(stokHareketleri.get(s.id) ?? [], s.alisFiyati).ozet;
    const elle = elleFiyat.get(s.id);
    const deger = elle != null ? Math.round(o.kalan * elle) || 0 : o.deger;
    if (elle != null) elleStok++;
    if (o.kalan < 0) eksiStok++;
    stokMiktar += o.kalan;
    stokDeger += deger;
    stokSatirlar.push({
      hucreler: [stokSatirlar.length + 1, s.kod, s.ad, o.kalan, s.birim, o.kalan !== 0 ? deger : '--', o.ortalamaMaliyet, elle ?? null],
      link: `/stok/${s.id}`,
      anahtar: s.id,
      stil: o.kalan < 0 ? 'uyari' : o.kalan === 0 ? 'soluk' : undefined,
    });
  }
  stokMiktar = Math.round(stokMiktar * 1000) / 1000;

  /* Cari durumu (seçilen türler, bakiyesi olanlar) */
  const turAdi = (t: CariTur) => cariTurEtiketi(v.cariTurleri, t);
  const turSecili = (t: CariTur) => !f.cariTurleri.length || f.cariTurleri.includes(t);
  const bakiye = new Map<string, number>();
  for (const h of v.hareketler) if (h.tarih <= tarih) bakiye.set(h.cariId, (bakiye.get(h.cariId) ?? 0) + h.borc - h.alacak);
  const cariSatirlar: Satir[] = [];
  let cariBorclu = 0;
  let cariAlacakli = 0;
  const turToplam = new Map<CariTur, { adet: number; borclu: number; alacakli: number }>();
  for (const c of [...v.cariler].filter((c) => turSecili(c.tur)).sort((a, b) => cariAdi(a).localeCompare(cariAdi(b), 'tr-TR'))) {
    const b = bakiye.get(c.id) ?? 0;
    if (!b) continue;
    if (b > 0) cariBorclu += b;
    else cariAlacakli -= b;
    const t = turToplam.get(c.tur) ?? { adet: 0, borclu: 0, alacakli: 0 };
    t.adet++;
    if (b > 0) t.borclu += b;
    else t.alacakli -= b;
    turToplam.set(c.tur, t);
    cariSatirlar.push({
      hucreler: [cariSatirlar.length + 1, c.kod, cariAdi(c), turAdi(c.tur), b, cariVade(v, c, tarih, b)],
      link: `/cari/${c.id}`,
    });
  }
  const cariNet = cariBorclu - cariAlacakli;

  /* Kasa / banka */
  const kasaB = new Map<string, number>();
  for (const h of v.kasaHareketleri) if (h.tarih <= tarih) kasaB.set(h.kasaId, (kasaB.get(h.kasaId) ?? 0) + h.giris - h.cikis);
  const bankaB = new Map<string, number>();
  for (const h of v.bankaHareketleri) if (h.tarih <= tarih) bankaB.set(h.bankaHesapId, (bankaB.get(h.bankaHesapId) ?? 0) + h.giris - h.cikis);
  const kasalar = [...v.kasalar].sort(kodSirasi);
  const bankalar = [...v.bankaHesaplari].sort(kodSirasi);
  const kasaToplam = kasalar.reduce((t, k) => t + (kasaB.get(k.id) ?? 0), 0);
  const bankaToplam = bankalar.reduce((t, b) => t + (bankaB.get(b.id) ?? 0), 0);

  /* Çekler (tarih itibarıyla durum) */
  const { eldeki, verilen, ciro } = cekDurumlari(v, tarih);
  const top = (l: Cek[]) => l.reduce((t, c) => t + c.tutar, 0);

  const nakit = kasaToplam + bankaToplam;
  const ozet: GenelDurumOzet = {
    kasa: kasaToplam,
    banka: bankaToplam,
    nakit,
    eldekiCek: top(eldeki),
    ciroCek: top(ciro),
    verilenCek: top(verilen),
    stok: stokDeger,
    cari: cariNet,
    cariBorclu,
    cariAlacakli,
    genelToplam: nakit + top(eldeki) - top(verilen) + stokDeger + cariNet,
  };

  const turSatirlari: Satir[] = [...turToplam.entries()]
    .sort(([a], [b]) => turAdi(a).localeCompare(turAdi(b), 'tr-TR'))
    .map(([t, o]) => ({ hucreler: [turAdi(t), o.adet, o.borclu, o.alacakli, o.borclu - o.alacakli] }));

  const bolumler: Bolum[] = [
    {
      baslik: 'Stok durumu',
      aciklama:
        'Rapor tarihi itibarıyla kalan miktar; bakiye tutarı hareketli ağırlıklı ortalama maliyetle (hizmet kartları hariç). Eksi bakiyeli stoklar ortalama maliyetle eksi değer alır ve toplamdan düşer. "Elle birim fiyat" girilirse tutar miktar × o fiyattır; alanı boşaltınca ortalamaya döner.',
      kolonlar: [
        { baslik: '#', tip: 'sayi', ikincil: true },
        { baslik: 'Stok kodu' },
        { baslik: 'Stok adı' },
        { baslik: 'Bakiye miktarı', tip: 'miktar' },
        { baslik: 'Birim', ikincil: true },
        { baslik: 'Bakiye tutar', tip: 'para' },
        { baslik: 'Ort. birim fiyat', tip: 'para', ikincil: true },
        { baslik: 'Elle birim fiyat', tip: 'para' },
      ],
      duzenlenebilirKolon: 7,
      satirlar: stokSatirlar,
      toplam: ['', 'Stok durumu toplamları', `${stokSatirlar.length} kart`, stokMiktar, '', stokDeger, null, elleStok ? `${elleStok} elle` : null],
      bos: 'Stok kartı yok.',
      kaydir: true,
    },
    {
      baslik: 'Cari durumu',
      aciklama: 'Rapor tarihi itibarıyla bakiyesi olan cariler. B: cari bize borçlu (alacağımız), A: cari alacaklı (borcumuz).',
      kolonlar: [
        { baslik: '#', tip: 'sayi', ikincil: true },
        { baslik: 'Cari kodu' },
        { baslik: 'Cari adı' },
        { baslik: 'Tür', ikincil: true },
        { baslik: 'Bakiye', tip: 'bakiye' },
        { baslik: 'Vade tarihi', tip: 'tarih', ikincil: true },
      ],
      satirlar: cariSatirlar,
      toplam: ['', 'Cari durumu toplamları', `${cariSatirlar.length} cari`, '', cariNet, null],
      bos: 'Seçilen cari türlerinde bakiyesi olan cari yok.',
      kaydir: true,
    },
    {
      baslik: 'Cari türlerine göre',
      kolonlar: [
        { baslik: 'Cari türü' },
        { baslik: 'Cari', tip: 'sayi' },
        { baslik: 'Borçlu (alacağımız)', tip: 'para' },
        { baslik: 'Alacaklı (borcumuz)', tip: 'para' },
        { baslik: 'Net', tip: 'bakiye' },
      ],
      satirlar: turSatirlari,
      toplam: ['Toplam', cariSatirlar.length, cariBorclu, cariAlacakli, cariNet],
      bos: 'Bakiyeli cari yok.',
    },
    {
      baslik: 'Kasa durumu',
      kolonlar: [{ baslik: '#', tip: 'sayi', ikincil: true }, { baslik: 'Kasa kodu' }, { baslik: 'Kasa adı' }, { baslik: 'Para br.', ikincil: true }, { baslik: 'Bakiye', tip: 'para' }],
      satirlar: kasalar.map((k, i) => ({ hucreler: [i + 1, k.kod, k.ad, 'TL', kasaB.get(k.id) ?? 0], link: '/kasa' })),
      toplam: ['', 'Kasa toplamı', '', '', kasaToplam],
      bos: 'Kasa yok.',
      kaydir: true,
    },
    {
      baslik: 'Banka durumu',
      kolonlar: [
        { baslik: '#', tip: 'sayi', ikincil: true },
        { baslik: 'Banka kodu' },
        { baslik: 'Banka adı' },
        { baslik: 'Hesap no', ikincil: true },
        { baslik: 'Para br.', ikincil: true },
        { baslik: 'Bakiye', tip: 'para' },
      ],
      satirlar: bankalar.map((b, i) => ({ hucreler: [i + 1, b.kod, b.ad, b.hesapNo ?? b.iban ?? '', 'TL', bankaB.get(b.id) ?? 0], link: '/banka' })),
      toplam: ['', 'Banka toplamı', '', '', '', bankaToplam],
      bos: 'Banka hesabı yok.',
      kaydir: true,
    },
    cekAylik('Eldeki çekler (portföyde)', eldeki, 'Müşterilerden alınıp henüz tahsil edilmemiş veya ciro edilmemiş çekler, vade ayına göre.'),
    cekAylik('Verilen çekler (kendi çeklerimiz)', verilen, 'Henüz ödenmemiş kendi çeklerimiz, vade ayına göre.'),
    {
      baslik: 'Genel durum özet tablosu',
      kolonlar: [{ baslik: 'Kalem' }, { baslik: 'Toplam tutar', tip: 'para' }],
      satirlar: [
        { hucreler: ['   Kasa', kasaToplam], stil: 'soluk' },
        { hucreler: ['   Banka', bankaToplam], stil: 'soluk' },
        { hucreler: ['Nakit toplamı', nakit], stil: 'ara' },
        { hucreler: ['Eldeki çekler', ozet.eldekiCek] },
        { hucreler: ['   Ciro edilen çekler (bilgi, toplama girmez)', ozet.ciroCek], stil: 'soluk' },
        { hucreler: ['Verilen çekler', -ozet.verilenCek] },
        { hucreler: ['Mevcut stok değeri', stokDeger] },
        { hucreler: [`Açık cari hesap${f.cariTurleri.length ? ` (${f.cariTurleri.map((t) => turAdi(t)).join(', ')})` : ''}`, cariNet] },
      ],
      toplam: ['GENEL TOPLAM', ozet.genelToplam],
    },
  ];

  return {
    sonuc: {
      kpiler: [
        { etiket: 'Nakit (kasa + banka)', deger: nakit },
        { etiket: 'Çek (eldeki − verilen)', deger: ozet.eldekiCek - ozet.verilenCek, ton: ozet.eldekiCek >= ozet.verilenCek ? 'pozitif' : 'negatif' },
        { etiket: 'Stok değeri', deger: stokDeger },
        { etiket: 'Açık cari hesap (net)', deger: cariNet, ton: cariNet >= 0 ? 'pozitif' : 'negatif' },
      ],
      bolumler,
      notlar: [
        'Açık cari hesap = borçlu carilerin toplamı (alacağımız) − alacaklı carilerin toplamı (borcumuz). Cari türü seçimi yalnızca cari bölümünü ve bu tutarı etkiler.',
        'Genel toplam = nakit + eldeki çekler − verilen çekler + stok değeri + açık cari hesap.',
        `Stok değeri: eksi bakiyeli stoklar (${eksiStok}) ortalama maliyetle eksi değer alır ve toplamdan düşer; elle birim fiyat girilen ${elleStok} stokta tutar miktar × elle fiyattır. Elle fiyatlar bu çalışma yılında saklanır, Zirve aktarımı bunlara dokunmaz.`,
        'Çeklerde geçmiş tarihli durum takibi yoktur; çekler güncel durumlarına göre listelenir.',
      ],
    },
    ozet,
  };
}
