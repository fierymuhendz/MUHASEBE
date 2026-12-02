/**
 * Rapor kataloğu. Yeni rapor eklemek için: ilgili `raporlar/<grup>.ts` dosyasına `(veri, filtre) => RaporSonuc`
 * fonksiyonunu yazın ve buraya bir tanım ekleyin; filtre çubuğu, yazdırma ve CSV otomatik gelir.
 */
import type { Veri } from './raporHesap';
import type { FiltreAlan, RaporFiltre, RaporGrup, RaporSonuc, TarihModu } from './raporModel';
import { cariBakiyeListesi, cariBorcAlacakDurumu, cariEkstre, cariYaslandirmaRaporu } from './raporlar/cari';
import { cekPortfoyRaporu, cekVadeRaporu } from './raporlar/cek';
import { baBsRaporu, cariyeGoreFaturaRaporu, faturaListesiRaporu, kdvRaporu, urunGoreFaturaRaporu } from './raporlar/fatura';
import { bankaHareketRaporu, kasaHareketRaporu, nakitAkisRaporu, nakitBakiyeRaporu } from './raporlar/nakit';
import { gelirGiderRaporu, karZararRaporu, likiditeRaporu, yoneticiOzetiRaporu } from './raporlar/ozet';
import { kritikStokRaporu, stokEnvanterRaporu, stokHareketRaporu, stokKarlilikRaporu, stokMiktarOzetiRaporu } from './raporlar/stok';

export interface RaporTanim {
  id: string;
  grup: RaporGrup;
  baslik: string;
  aciklama: string;
  tarih: TarihModu;
  filtreler: FiltreAlan[];
  hesapla: (v: Veri, f: RaporFiltre) => RaporSonuc;
}

export const GENEL_RAPOR_ID = 'genel-rapor';

const TEMEL: RaporTanim[] = [
  /* Özet */
  { id: 'yonetici-ozeti', grup: 'ozet', baslik: 'Yönetici özeti', aciklama: 'Satış, kâr, nakit, alacak/borç, çek, KDV ve stok göstergeleri tek sayfada', tarih: 'aralik', filtreler: [], hesapla: yoneticiOzetiRaporu },
  { id: 'kar-zarar', grup: 'ozet', baslik: 'Kâr / zarar özeti', aciklama: 'Net satışlar, satılan malın maliyeti, brüt ve faaliyet kârı, dönem kârı', tarih: 'aralik', filtreler: [], hesapla: karZararRaporu },
  { id: 'gelir-gider', grup: 'ozet', baslik: 'Gelir-gider tablosu', aciklama: 'Aylara göre gelir ve gider kalemleri (fatura esaslı)', tarih: 'aralik', filtreler: [], hesapla: gelirGiderRaporu },
  { id: 'kdv', grup: 'ozet', baslik: 'KDV özeti', aciklama: 'Hesaplanan / indirilecek KDV, orana ve aya göre, ödenecek veya devreden KDV', tarih: 'aralik', filtreler: [], hesapla: kdvRaporu },
  { id: 'likidite', grup: 'ozet', baslik: 'Likidite durumu', aciklama: 'Dönen varlıklar, kısa vadeli borçlar, cari oran, asit-test, nakit oranı', tarih: 'itibariyle', filtreler: [], hesapla: likiditeRaporu },

  /* Cari */
  { id: 'cari-bakiye', grup: 'cari', baslik: 'Cari bakiye listesi', aciklama: 'Tüm carilerin devreden, borç, alacak ve bakiyesi; risk limiti kontrolü', tarih: 'aralik', filtreler: ['cariTur', 'sadeceBakiyeli'], hesapla: cariBakiyeListesi },
  { id: 'cari-ekstre', grup: 'cari', baslik: 'Cari ekstre', aciklama: 'Devreden bakiye ve yürüyen bakiyeli hesap ekstresi (tek cari ya da tümü)', tarih: 'aralik', filtreler: ['cari', 'cariTur'], hesapla: cariEkstre },
  { id: 'cari-yaslandirma', grup: 'cari', baslik: 'Alacak / borç yaşlandırma', aciklama: 'Açık bakiyelerin vadesine göre 0–30, 31–60, 61–90, 90+ gün dağılımı', tarih: 'itibariyle', filtreler: ['taraf', 'cariTur'], hesapla: cariYaslandirmaRaporu },
  { id: 'cari-borc-alacak', grup: 'cari', baslik: 'Borç / alacak durumu', aciklama: 'Cari türüne ve TDHP grubuna göre alacak ve borçlar, en büyük bakiyeler', tarih: 'itibariyle', filtreler: ['cariTur'], hesapla: cariBorcAlacakDurumu },

  /* Kasa / banka */
  { id: 'nakit-bakiye', grup: 'nakit', baslik: 'Kasa ve banka bakiyeleri', aciklama: 'Her kasa ve banka hesabının devreden, giriş, çıkış ve bakiyesi', tarih: 'aralik', filtreler: [], hesapla: nakitBakiyeRaporu },
  { id: 'kasa-hareket', grup: 'nakit', baslik: 'Kasa hareket raporu', aciklama: 'Kasa defteri: yürüyen bakiyeli giriş-çıkış dökümü ve tür özeti', tarih: 'aralik', filtreler: ['kasa'], hesapla: kasaHareketRaporu },
  { id: 'banka-hareket', grup: 'nakit', baslik: 'Banka hareket raporu', aciklama: 'Hesap bazında hareketler, işlem türü özeti, masraf ve komisyonlar', tarih: 'aralik', filtreler: ['banka'], hesapla: bankaHareketRaporu },
  { id: 'nakit-akis', grup: 'nakit', baslik: 'Nakit akışı', aciklama: 'Aylık nakit girişleri/çıkışları ve çek vadelerine göre beklenen akış', tarih: 'aralik', filtreler: [], hesapla: nakitAkisRaporu },

  /* Stok */
  { id: 'stok-envanter', grup: 'stok', baslik: 'Envanter (stok durum) raporu', aciklama: 'Tarih itibarıyla kalan miktar, ortalama maliyet, stok ve satış değeri', tarih: 'itibariyle', filtreler: ['stokTur', 'sadeceBakiyeli'], hesapla: stokEnvanterRaporu },
  { id: 'stok-miktar', grup: 'stok', baslik: 'Stok giriş-çıkış özeti', aciklama: 'Kart bazında devir, giriş, çıkış, kalan miktar ve maliyetler', tarih: 'aralik', filtreler: ['stokTur', 'sadeceBakiyeli'], hesapla: stokMiktarOzetiRaporu },
  { id: 'stok-hareket', grup: 'stok', baslik: 'Stok hareket raporu', aciklama: 'Tüm giriş-çıkış hareketleri; stok, cari ve türe göre', tarih: 'aralik', filtreler: ['stok', 'stokTur', 'cari'], hesapla: stokHareketRaporu },
  { id: 'stok-karlilik', grup: 'stok', baslik: 'Ürün kârlılık raporu', aciklama: 'Ürün bazında net satış, satılan malın maliyeti, brüt kâr ve marj', tarih: 'aralik', filtreler: ['stokTur'], hesapla: stokKarlilikRaporu },
  { id: 'stok-kritik', grup: 'stok', baslik: 'Kritik stok raporu', aciklama: 'Kritik seviyenin altındaki kartlar ve önerilen sipariş', tarih: 'itibariyle', filtreler: ['stokTur'], hesapla: kritikStokRaporu },

  /* Fatura */
  { id: 'satis-faturalari', grup: 'fatura', baslik: 'Satış faturaları raporu', aciklama: 'Satış, perakende ve iade faturaları; matrah, KDV, ödeme şekli', tarih: 'aralik', filtreler: ['cari'], hesapla: faturaListesiRaporu('satis') },
  { id: 'alis-faturalari', grup: 'fatura', baslik: 'Alış faturaları raporu', aciklama: 'Alış, alış iade faturaları ve müstahsil makbuzları; stopaj/SGK', tarih: 'aralik', filtreler: ['cari'], hesapla: faturaListesiRaporu('alis') },
  { id: 'fatura-cari', grup: 'fatura', baslik: 'Cariye göre satış / alış', aciklama: 'Müşteri ve tedarikçi bazında net satış, alış ve pay', tarih: 'aralik', filtreler: ['cariTur'], hesapla: cariyeGoreFaturaRaporu },
  { id: 'fatura-urun', grup: 'fatura', baslik: 'Ürüne göre satış / alış', aciklama: 'Ürün ve hizmet bazında miktar, tutar ve ortalama fiyat', tarih: 'aralik', filtreler: ['stok', 'stokTur'], hesapla: urunGoreFaturaRaporu },
  { id: 'kdv-detay', grup: 'fatura', baslik: 'KDV raporu', aciklama: 'KDV oranına göre matrah ve vergi, aylık beyanname ön izlemesi', tarih: 'aralik', filtreler: ['cari'], hesapla: kdvRaporu },
  { id: 'ba-bs', grup: 'fatura', baslik: 'Form Ba / Bs', aciklama: 'Aylık 5.000 TL ve üzeri alış/satış belgeleri (cari ve VKN ile)', tarih: 'aralik', filtreler: [], hesapla: baBsRaporu },

  /* Çek */
  { id: 'cek-portfoy', grup: 'cek', baslik: 'Çek portföy raporu', aciklama: 'Portföydeki, verilen, ciro edilen ve kapanan çekler', tarih: 'itibariyle', filtreler: ['cari'], hesapla: cekPortfoyRaporu },
  { id: 'cek-vade', grup: 'cek', baslik: 'Çek vade analizi', aciklama: 'Açık çeklerin vade dilimleri ve aylara göre dağılımı', tarih: 'itibariyle', filtreler: ['cari'], hesapla: cekVadeRaporu },
];

/** Genel raporda sırayla yer alan raporlar ve modül başlıkları. */
const GENEL_ICERIK: [string, string][] = [
  ['kar-zarar', '1. Kâr / zarar'],
  ['likidite', '2. Likidite'],
  ['kdv', '3. KDV'],
  ['nakit-bakiye', '4. Kasa ve banka'],
  ['nakit-akis', '4. Kasa ve banka'],
  ['cari-bakiye', '5. Cari hesaplar'],
  ['cari-yaslandirma', '5. Cari hesaplar'],
  ['satis-faturalari', '6. Faturalar'],
  ['alis-faturalari', '6. Faturalar'],
  ['fatura-cari', '6. Faturalar'],
  ['stok-envanter', '7. Stok'],
  ['stok-karlilik', '7. Stok'],
  ['stok-kritik', '7. Stok'],
  ['cek-portfoy', '8. Çekler'],
  ['cek-vade', '8. Çekler'],
];

function genelRapor(v: Veri, f: RaporFiltre): RaporSonuc {
  const yalin: RaporFiltre = { ...f, cariId: '', cariTur: '', kasaId: '', bankaId: '', stokId: '', stokTur: '', taraf: 'alacak', sadeceBakiyeli: true };
  const ozet = yoneticiOzetiRaporu(v, yalin);
  const bolumler = ozet.bolumler.slice(0, 1).map((b) => ({ ...b, kisim: 'Genel görünüm' }));
  const notlar: string[] = [];
  for (const [id, kisim] of GENEL_ICERIK) {
    const t = TEMEL.find((r) => r.id === id)!;
    const s = t.hesapla(v, yalin);
    bolumler.push(...s.bolumler.map((b, i) => ({ ...b, kisim, baslik: i === 0 && b.baslik !== t.baslik ? `${t.baslik} — ${b.baslik}` : b.baslik })));
    for (const n of s.notlar ?? []) if (!notlar.includes(n)) notlar.push(n);
  }
  return { kpiler: ozet.kpiler, bolumler, notlar };
}

export const RAPORLAR: RaporTanim[] = [
  {
    id: GENEL_RAPOR_ID,
    grup: 'ozet',
    baslik: 'Detaylı genel rapor',
    aciklama: 'Tüm modüllerin raporları tek belgede: kâr/zarar, likidite, KDV, kasa-banka, cari, fatura, stok ve çek',
    tarih: 'aralik',
    filtreler: [],
    hesapla: genelRapor,
  },
  ...TEMEL,
];

export const raporBul = (id: string | undefined) => RAPORLAR.find((r) => r.id === id);
