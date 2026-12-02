/* Cari raporları: bakiye listesi, ekstre, yaşlandırma, borç/alacak durumu. */
import { CARI_ISLEM_ETIKET, CARI_TURLERI, CARI_TUR_ETIKET, type CariKart } from '@muhasebe/shared';
import { cariAdi, trCompare } from '../../cari/cariUi';
import { YAS_DILIMLERI, cariBakiyeTarihte, cariDonem, cariHesapGrubu, cariYaslandirma, type Veri } from '../raporHesap';
import type { Bolum, RaporFiltre, RaporSonuc, Satir } from '../raporModel';

const kodSirasi = (a: CariKart, b: CariKart) => a.kod.localeCompare(b.kod, 'tr-TR', { numeric: true });

/** Filtreye uyan cariler (tür ve tek cari seçimi). */
export function filtreliCariler(v: Veri, f: RaporFiltre) {
  return v.cariler.filter((c) => (!f.cariTur || c.tur === f.cariTur) && (!f.cariId || c.id === f.cariId)).sort(kodSirasi);
}

export function cariBakiyeListesi(v: Veri, f: RaporFiltre): RaporSonuc {
  let tDevir = 0;
  let tBorc = 0;
  let tAlacak = 0;
  let borclular = 0;
  let alacaklilar = 0;
  let riskAsan = 0;
  const satirlar: Satir[] = [];
  for (const c of filtreliCariler(v, f)) {
    const d = cariDonem(v, c.id, f, true);
    if (f.sadeceBakiyeli && !d.bakiye && !d.borc && !d.alacak) continue;
    tDevir += d.devir;
    tBorc += d.borc;
    tAlacak += d.alacak;
    if (d.bakiye > 0) borclular += d.bakiye;
    else alacaklilar -= d.bakiye;
    const risk = c.riskLimiti && d.bakiye > c.riskLimiti ? 'Limit aşıldı' : c.riskLimiti ? 'Limit içinde' : '';
    if (risk === 'Limit aşıldı') riskAsan++;
    satirlar.push({ hucreler: [c.kod, cariAdi(c), CARI_TUR_ETIKET[c.tur], d.devir, d.borc, d.alacak, d.bakiye, risk], link: `/cari/${c.id}` });
  }
  return {
    kpiler: [
      { etiket: 'Borçlu cariler (alacağımız)', deger: borclular, ton: 'pozitif' },
      { etiket: 'Alacaklı cariler (borcumuz)', deger: alacaklilar, ton: 'negatif' },
      { etiket: 'Net cari pozisyon', deger: borclular - alacaklilar, ipucu: 'Alacak − borç', ton: borclular >= alacaklilar ? 'pozitif' : 'negatif' },
      { etiket: 'Risk limitini aşan', deger: `${riskAsan} cari`, ton: riskAsan ? 'uyari' : 'notr' },
    ],
    bolumler: [
      {
        baslik: 'Cari bakiye listesi',
        aciklama: 'Devreden: başlangıç tarihinden önceki bakiye ve dönem içi açılış fişleri. Bakiye: bitiş tarihi itibarıyla (B = cari borçlu, A = cari alacaklı).',
        kolonlar: [
          { baslik: 'Kod' },
          { baslik: 'Cari' },
          { baslik: 'Tür', ikincil: true },
          { baslik: 'Devreden', tip: 'bakiye', ikincil: true },
          { baslik: 'Borç', tip: 'para' },
          { baslik: 'Alacak', tip: 'para' },
          { baslik: 'Bakiye', tip: 'bakiye' },
          { baslik: 'Risk', ikincil: true },
        ],
        satirlar,
        toplam: ['Toplam', `${satirlar.length} cari`, '', tDevir, tBorc, tAlacak, tDevir + tBorc - tAlacak, ''],
        bos: 'Filtreye uyan cari yok.',
      },
    ],
  };
}

export function cariEkstre(v: Veri, f: RaporFiltre): RaporSonuc {
  const cariler = filtreliCariler(v, f);
  const bolumler: Bolum[] = [];
  for (const c of cariler) {
    const d = cariDonem(v, c.id, f);
    const hs = v.hareketler
      .map((h, i) => ({ h, i }))
      .filter(({ h }) => h.cariId === c.id && h.tarih >= f.bas && h.tarih <= f.bit)
      .sort((a, b) => a.h.tarih.localeCompare(b.h.tarih) || a.i - b.i)
      .map(({ h }) => h);
    // Tek cari seçilmediyse yalnızca hareketi ya da bakiyesi olan cariler listelenir.
    if (!f.cariId && !hs.length && !d.devir) continue;
    let bakiye = d.devir;
    const satirlar: Satir[] = [{ hucreler: ['', '', 'Devreden bakiye', '', d.devir > 0 ? d.devir : 0, d.devir < 0 ? -d.devir : 0, d.devir], stil: 'ara' }];
    for (const h of hs) {
      bakiye += h.borc - h.alacak;
      const fatura = v.faturaOfIslem(h.islemId);
      satirlar.push({
        hucreler: [h.tarih, h.belgeNo, `${CARI_ISLEM_ETIKET[h.islemTuru]}${h.aciklama && h.aciklama !== CARI_ISLEM_ETIKET[h.islemTuru] ? ` · ${h.aciklama}` : ''}`, h.vadeTarihi ?? '', h.borc, h.alacak, bakiye],
        link: fatura ? `/faturalar/${fatura.id}` : undefined,
      });
    }
    bolumler.push({
      baslik: `${c.kod} · ${cariAdi(c)}`,
      aciklama: [CARI_TUR_ETIKET[c.tur], c.vergiNo && `VKN/TCKN ${c.vergiNo}`, c.vadeGun && `Vade ${c.vadeGun} gün`].filter(Boolean).join(' · '),
      kolonlar: [
        { baslik: 'Tarih', tip: 'tarih' },
        { baslik: 'Belge no' },
        { baslik: 'İşlem / açıklama' },
        { baslik: 'Vade', tip: 'tarih', ikincil: true },
        { baslik: 'Borç', tip: 'para' },
        { baslik: 'Alacak', tip: 'para' },
        { baslik: 'Bakiye', tip: 'bakiye' },
      ],
      satirlar,
      toplam: ['Dönem toplamı', '', `${hs.length} hareket`, '', d.borc, d.alacak, d.bakiye],
    });
  }
  return {
    bolumler,
    notlar: f.cariId ? undefined : ['Cari seçilmediğinde dönemde hareketi ya da devreden bakiyesi olan tüm carilerin ekstresi alt alta listelenir.'],
  };
}

export function cariYaslandirmaRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const alacak = f.taraf !== 'borc';
  const toplam = [0, 0, 0, 0, 0];
  let tNet = 0;
  const satirlar: Satir[] = [];
  for (const c of filtreliCariler(v, f)) {
    const y = cariYaslandirma(v, c, f.bit);
    if (alacak ? y.net <= 0 : y.net >= 0) continue;
    const net = Math.abs(y.net);
    tNet += net;
    y.dilim.forEach((t, i) => (toplam[i]! += t));
    satirlar.push({ hucreler: [c.kod, cariAdi(c), net, ...y.dilim, y.vadesiGecmis ? y.ortGecikme : null], link: `/cari/${c.id}` });
  }
  satirlar.sort((a, b) => (b.hucreler[2] as number) - (a.hucreler[2] as number));
  const gecmis = toplam[1]! + toplam[2]! + toplam[3]! + toplam[4]!;
  return {
    kpiler: [
      { etiket: alacak ? 'Toplam açık alacak' : 'Toplam açık borç', deger: tNet },
      { etiket: 'Vadesi gelmemiş', deger: toplam[0]!, ton: 'pozitif' },
      { etiket: 'Vadesi geçmiş', deger: gecmis, ton: gecmis ? 'uyari' : 'notr' },
      { etiket: '90 günü aşan', deger: toplam[4]!, ton: toplam[4] ? 'negatif' : 'notr' },
    ],
    bolumler: [
      {
        baslik: alacak ? 'Alacak yaşlandırma (borçlu cariler)' : 'Borç yaşlandırma (alacaklı cariler)',
        aciklama: 'Tahsilat/ödemeler en eski kalemleri kapatır (FIFO). Açık kalemin yaşı = rapor tarihi − vade tarihi (vade yoksa belge tarihi + cari vade günü).',
        kolonlar: [
          { baslik: 'Kod', ikincil: true },
          { baslik: 'Cari' },
          { baslik: 'Açık bakiye', tip: 'para' },
          ...YAS_DILIMLERI.map((d) => ({ baslik: d, tip: 'para' as const })),
          { baslik: 'Ort. gecikme (gün)', tip: 'sayi', ikincil: true },
        ],
        satirlar,
        toplam: ['Toplam', `${satirlar.length} cari`, tNet, ...toplam, null],
        bos: alacak ? 'Bu tarihte borçlu cari yok.' : 'Bu tarihte alacaklı cari yok.',
      },
    ],
    notlar: ['Avans niteliğindeki ters bakiyeler (ör. müşteriden alınan avans) diğer tarafta listelenir; yaşlandırmaya karıştırılmaz.'],
  };
}

export function cariBorcAlacakDurumu(v: Veri, f: RaporFiltre): RaporSonuc {
  const turSatir: Satir[] = [];
  const grup = new Map<string, { ad: string; taraf: 'aktif' | 'pasif'; tutar: number; adet: number }>();
  const liste: { c: CariKart; b: number }[] = [];
  let tA = 0;
  let tB = 0;
  for (const tur of CARI_TURLERI) {
    if (f.cariTur && tur !== f.cariTur) continue;
    let adet = 0;
    let borclu = 0;
    let alacakli = 0;
    let borcluAdet = 0;
    let alacakliAdet = 0;
    for (const c of v.cariler.filter((x) => x.tur === tur)) {
      adet++;
      const b = cariBakiyeTarihte(v, c.id, f.bit);
      if (!b) continue;
      liste.push({ c, b });
      const g = cariHesapGrubu(c, b);
      const k = `${g.kod} ${g.ad}`;
      const gg = grup.get(k) ?? { ad: k, taraf: g.taraf, tutar: 0, adet: 0 };
      gg.tutar += Math.abs(b);
      gg.adet++;
      grup.set(k, gg);
      if (b > 0) {
        borclu += b;
        borcluAdet++;
      } else {
        alacakli -= b;
        alacakliAdet++;
      }
    }
    tA += borclu;
    tB += alacakli;
    turSatir.push({ hucreler: [CARI_TUR_ETIKET[tur], adet, borcluAdet, borclu, alacakliAdet, alacakli, borclu - alacakli] });
  }
  const gruplar = [...grup.values()].sort((a, b) => a.ad.localeCompare(b.ad, 'tr-TR', { numeric: true }));
  const enCok = (pozitif: boolean): Satir[] =>
    liste
      .filter((x) => (pozitif ? x.b > 0 : x.b < 0))
      .sort((a, b) => (pozitif ? b.b - a.b : a.b - b.b) || trCompare(a.c.ad, b.c.ad))
      .slice(0, 10)
      .map(({ c, b }) => ({ hucreler: [c.kod, cariAdi(c), CARI_TUR_ETIKET[c.tur], Math.abs(b)], link: `/cari/${c.id}` }));
  const kisaKolon = [{ baslik: 'Kod', ikincil: true }, { baslik: 'Cari' }, { baslik: 'Tür', ikincil: true }, { baslik: 'Bakiye', tip: 'para' as const }];
  return {
    kpiler: [
      { etiket: 'Toplam alacağımız', deger: tA, ton: 'pozitif' },
      { etiket: 'Toplam borcumuz', deger: tB, ton: 'negatif' },
      { etiket: 'Net', deger: tA - tB, ton: tA >= tB ? 'pozitif' : 'negatif' },
    ],
    bolumler: [
      {
        baslik: 'Cari türüne göre borç / alacak',
        kolonlar: [
          { baslik: 'Cari türü' },
          { baslik: 'Kart', tip: 'sayi', ikincil: true },
          { baslik: 'Borçlu', tip: 'sayi', ikincil: true },
          { baslik: 'Alacağımız', tip: 'para' },
          { baslik: 'Alacaklı', tip: 'sayi', ikincil: true },
          { baslik: 'Borcumuz', tip: 'para' },
          { baslik: 'Net', tip: 'bakiye' },
        ],
        satirlar: turSatir,
        toplam: ['Toplam', null, null, tA, null, tB, tA - tB],
      },
      {
        baslik: 'Hesap grubuna göre (TDHP)',
        aciklama: 'Bakiye yönüne göre: müşteride 120 / 340, satıcıda 320 / 159, personelde 196 / 335, diğerlerinde 136 / 336.',
        kolonlar: [{ baslik: 'Hesap grubu' }, { baslik: 'Taraf' }, { baslik: 'Cari sayısı', tip: 'sayi' }, { baslik: 'Tutar', tip: 'para' }],
        satirlar: gruplar.map((g) => ({ hucreler: [g.ad, g.taraf === 'aktif' ? 'Alacak (aktif)' : 'Borç (pasif)', g.adet, g.tutar] })),
      },
      { baslik: 'En yüksek 10 alacağımız (borçlu cariler)', kolonlar: kisaKolon, satirlar: enCok(true), bos: 'Borçlu cari yok.' },
      { baslik: 'En yüksek 10 borcumuz (alacaklı cariler)', kolonlar: kisaKolon, satirlar: enCok(false), bos: 'Alacaklı cari yok.' },
    ],
  };
}
