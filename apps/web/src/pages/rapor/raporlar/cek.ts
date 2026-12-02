/* Çek raporları: portföy ve vade analizi. Çeklerin durum geçmişi tutulmadığından güncel durumdan hesaplanır. */
import { CEK_DURUM_ETIKET, type Cek } from '@muhasebe/shared';
import { acikMi, gunFarki } from '../../cek/cekUi';
import { ayEtiket, cariEtiket, type Veri } from '../raporHesap';
import type { Bolum, Kolon, RaporFiltre, RaporSonuc } from '../raporModel';

const cekKolon: Kolon[] = [
  { baslik: 'Vade', tip: 'tarih' },
  { baslik: 'Çek no' },
  { baslik: 'Banka', ikincil: true },
  { baslik: 'Keşideci', ikincil: true },
  { baslik: 'Cari' },
  { baslik: 'Kalan gün', tip: 'sayi' },
  { baslik: 'Durum', ikincil: true },
  { baslik: 'Tutar', tip: 'para' },
];

const cariFiltre = (f: RaporFiltre) => (c: Cek) => !f.cariId || c.alinanCariId === f.cariId || c.verilenCariId === f.cariId;

function cekBolumu(v: Veri, baslik: string, list: Cek[], tarih: string, aciklama?: string, kisa = false): Bolum {
  const sirali = [...list].sort((a, b) => a.vadeTarihi.localeCompare(b.vadeTarihi));
  return {
    baslik,
    aciklama,
    kolonlar: cekKolon,
    satirlar: sirali.map((c) => {
      const cariId = c.kendiCekimiz || c.durum === 'ciro' ? c.verilenCariId : c.alinanCariId;
      return {
        hucreler: [c.vadeTarihi, c.cekNo, c.banka, c.kesideci, cariEtiket(v.cariById(cariId)), kisa || !acikMi(c) ? null : gunFarki(tarih, c.vadeTarihi), CEK_DURUM_ETIKET[c.durum], c.tutar],
        link: cariId ? `/cari/${cariId}` : undefined,
        stil: acikMi(c) && c.vadeTarihi < tarih ? 'uyari' : undefined,
      };
    }),
    toplam: ['Toplam', `${list.length} çek`, '', '', '', null, '', list.reduce((t, c) => t + c.tutar, 0)],
    bos: 'Çek yok.',
  };
}

export function cekPortfoyRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const cekler = v.cekler.filter(cariFiltre(f));
  const portfoy = cekler.filter((c) => c.durum === 'portfoy');
  const verilen = cekler.filter((c) => c.durum === 'verildi');
  const ciro = cekler.filter((c) => c.durum === 'ciro');
  const kapanan = cekler.filter((c) => c.durum === 'tahsil' || c.durum === 'odendi');
  const t = (l: Cek[]) => l.reduce((s, c) => s + c.tutar, 0);
  return {
    kpiler: [
      { etiket: 'Portföydeki çekler (101)', deger: t(portfoy), ipucu: `${portfoy.length} çek`, ton: 'pozitif' },
      { etiket: 'Ödenecek kendi çeklerimiz (103)', deger: t(verilen), ipucu: `${verilen.length} çek`, ton: 'negatif' },
      { etiket: 'Net çek pozisyonu', deger: t(portfoy) - t(verilen), ton: t(portfoy) >= t(verilen) ? 'pozitif' : 'negatif' },
      { etiket: 'Ciro edilen', deger: t(ciro), ipucu: `${ciro.length} çek · cirantalık riski` },
    ],
    bolumler: [
      cekBolumu(v, 'Portföydeki alınan çekler (tahsil edilecek)', portfoy, f.bit),
      cekBolumu(v, 'Verilen kendi çeklerimiz (ödenecek)', verilen, f.bit),
      cekBolumu(v, 'Ciro edilen çekler', ciro, f.bit, 'Elimizden çıktı; keşideci ödemezse ciranta olarak sorumluluğumuz sürer.', true),
      cekBolumu(v, 'Kapanan çekler (tahsil edildi / ödendi)', kapanan, f.bit, undefined, true),
    ],
    notlar: ['Çek durumları güncel durumdur (geçmiş tarihli durum takibi yok). Kalan gün, rapor tarihine göre hesaplanır; vadesi geçmiş açık çekler vurgulanır.'],
  };
}

const VADE_DILIM = ['Vadesi geçmiş', '0–7 gün', '8–30 gün', '31–60 gün', '61–90 gün', '90+ gün'];
const dilimIndex = (gun: number) => (gun < 0 ? 0 : gun <= 7 ? 1 : gun <= 30 ? 2 : gun <= 60 ? 3 : gun <= 90 ? 4 : 5);

export function cekVadeRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const acik = v.cekler.filter(cariFiltre(f)).filter(acikMi);
  const alinan = VADE_DILIM.map(() => ({ adet: 0, tutar: 0 }));
  const verilen = VADE_DILIM.map(() => ({ adet: 0, tutar: 0 }));
  const aylik = new Map<string, { alinan: number; verilen: number }>();
  for (const c of acik) {
    const i = dilimIndex(gunFarki(f.bit, c.vadeTarihi));
    const hedef = c.durum === 'portfoy' ? alinan : verilen;
    hedef[i]!.adet++;
    hedef[i]!.tutar += c.tutar;
    const k = c.vadeTarihi.slice(0, 7);
    const o = aylik.get(k) ?? { alinan: 0, verilen: 0 };
    if (c.durum === 'portfoy') o.alinan += c.tutar;
    else o.verilen += c.tutar;
    aylik.set(k, o);
  }
  const tA = alinan.reduce((t, x) => t + x.tutar, 0);
  const tV = verilen.reduce((t, x) => t + x.tutar, 0);
  // Ağırlıklı ortalama vade (gün).
  const ortVade = (l: Cek[]) => {
    const top = l.reduce((t, c) => t + c.tutar, 0);
    return top ? Math.round(l.reduce((t, c) => t + gunFarki(f.bit, c.vadeTarihi) * c.tutar, 0) / top) : 0;
  };
  const portfoy = acik.filter((c) => c.durum === 'portfoy');
  const kendi = acik.filter((c) => c.durum === 'verildi');
  let kumulatif = 0;
  return {
    kpiler: [
      { etiket: 'Tahsil edilecek', deger: tA, ipucu: `Ort. vade ${ortVade(portfoy)} gün`, ton: 'pozitif' },
      { etiket: 'Ödenecek', deger: tV, ipucu: `Ort. vade ${ortVade(kendi)} gün`, ton: 'negatif' },
      { etiket: 'Vadesi geçmiş açık çek', deger: alinan[0]!.tutar + verilen[0]!.tutar, ton: alinan[0]!.adet + verilen[0]!.adet ? 'uyari' : 'notr' },
      { etiket: '30 gün içinde net', deger: [0, 1, 2].reduce((t, i) => t + alinan[i]!.tutar - verilen[i]!.tutar, 0), ipucu: 'Vadesi geçmiş dahil' },
    ],
    bolumler: [
      {
        baslik: 'Vade dilimlerine göre açık çekler',
        aciklama: 'Kalan gün, rapor tarihine göre. Ciro edilen ve kapanan çekler hariç.',
        kolonlar: [
          { baslik: 'Vade dilimi' },
          { baslik: 'Alınan adet', tip: 'sayi', ikincil: true },
          { baslik: 'Tahsil edilecek', tip: 'para' },
          { baslik: 'Verilen adet', tip: 'sayi', ikincil: true },
          { baslik: 'Ödenecek', tip: 'para' },
          { baslik: 'Net', tip: 'para' },
        ],
        satirlar: VADE_DILIM.map((d, i) => ({ hucreler: [d, alinan[i]!.adet, alinan[i]!.tutar, verilen[i]!.adet, verilen[i]!.tutar, alinan[i]!.tutar - verilen[i]!.tutar], stil: i === 0 && (alinan[0]!.adet || verilen[0]!.adet) ? 'uyari' : undefined })),
        toplam: ['Toplam', portfoy.length, tA, kendi.length, tV, tA - tV],
      },
      {
        baslik: 'Aylara göre vade dağılımı',
        kolonlar: [{ baslik: 'Vade ayı' }, { baslik: 'Tahsil edilecek', tip: 'para' }, { baslik: 'Ödenecek', tip: 'para' }, { baslik: 'Net', tip: 'para' }, { baslik: 'Kümülatif net', tip: 'para' }],
        satirlar: [...aylik.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, o]) => {
            kumulatif += o.alinan - o.verilen;
            return { hucreler: [ayEtiket(k), o.alinan, o.verilen, o.alinan - o.verilen, kumulatif] };
          }),
        bos: 'Açık çek yok.',
      },
    ],
  };
}
