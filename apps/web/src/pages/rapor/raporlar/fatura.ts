/* Fatura raporları: satış/alış listeleri, cariye ve ürüne göre dağılım, KDV, Ba-Bs. */
import { CARI_ISLEM_ETIKET, FATURA_TARAF, faturaSatirHesapla, type Fatura } from '@muhasebe/shared';
import { cariAdi } from '../../cari/cariUi';
import { araliktaMi, ayEtiket, aylar, faturaIsaret, faturaMatrah, faturaTarafAdi, kdvHesapla, type Veri } from '../raporHesap';
import type { RaporFiltre, RaporSonuc, Satir } from '../raporModel';

const donemFaturalari = (v: Veri, f: RaporFiltre) =>
  v.faturalar
    .filter((fa) => araliktaMi(fa.tarih, f) && (!f.cariId || fa.cariId === f.cariId))
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || a.belgeNo.localeCompare(b.belgeNo, 'tr-TR', { numeric: true }));

function odemeEtiketi(fa: Fatura) {
  if (FATURA_TARAF[fa.tur].perakende) return fa.kasaId ? 'Peşin' : 'Açık hesap';
  return fa.vadeTarihi ? 'Vadeli' : 'Açık hesap';
}

export function faturaListesiRaporu(taraf: 'satis' | 'alis') {
  return (v: Veri, f: RaporFiltre): RaporSonuc => {
    const list = donemFaturalari(v, f).filter((fa) => FATURA_TARAF[fa.tur].taraf === taraf);
    const satis = taraf === 'satis';
    let brut = 0;
    let iade = 0;
    let kdv = 0;
    let toplam = 0;
    let stopaj = 0;
    let sgk = 0;
    const turT = new Map<string, { adet: number; matrah: number; kdv: number; toplam: number }>();
    const satirlar: Satir[] = list.map((fa) => {
      const i = faturaIsaret(fa);
      const m = faturaMatrah(fa);
      if (i < 0) iade += m;
      else brut += m;
      kdv += i * fa.toplam.kdvToplam;
      toplam += i * fa.toplam.cariTutar;
      stopaj += fa.toplam.stopaj;
      sgk += fa.toplam.sgkKesinti;
      const t = turT.get(fa.tur) ?? { adet: 0, matrah: 0, kdv: 0, toplam: 0 };
      t.adet++;
      t.matrah += i * m;
      t.kdv += i * fa.toplam.kdvToplam;
      t.toplam += i * fa.toplam.cariTutar;
      turT.set(fa.tur, t);
      const hucreler = [fa.tarih, fa.belgeNo, CARI_ISLEM_ETIKET[fa.tur], faturaTarafAdi(v, fa), i * fa.toplam.iskontoToplam, i * m, i * fa.toplam.kdvToplam];
      return {
        hucreler: satis ? [...hucreler, i * fa.toplam.genelToplam, odemeEtiketi(fa)] : [...hucreler, fa.toplam.stopaj + fa.toplam.sgkKesinti || null, i * fa.toplam.cariTutar],
        link: `/faturalar/${fa.id}`,
      };
    });
    const ortak = [
      { baslik: 'Tarih', tip: 'tarih' as const },
      { baslik: 'Belge no' },
      { baslik: 'Tür', ikincil: true },
      { baslik: satis ? 'Müşteri' : 'Tedarikçi' },
      { baslik: 'İskonto', tip: 'para' as const, ikincil: true },
      { baslik: 'Matrah', tip: 'para' as const },
      { baslik: 'KDV', tip: 'para' as const },
    ];
    return {
      kpiler: [
        { etiket: satis ? 'Brüt satış' : 'Brüt alış', deger: brut, ipucu: 'KDV hariç' },
        { etiket: 'İadeler', deger: iade, ton: iade ? 'uyari' : 'notr' },
        { etiket: satis ? 'Net satış' : 'Net alış', deger: brut - iade, ton: 'pozitif' },
        { etiket: satis ? 'Hesaplanan KDV (net)' : 'İndirilecek KDV (net)', deger: kdv },
      ],
      bolumler: [
        {
          baslik: satis ? 'Satış faturaları (perakende ve iadeler dahil)' : 'Alış faturaları (iadeler ve müstahsil makbuzları dahil)',
          aciklama: 'İade faturaları eksi tutarla gösterilir.',
          kolonlar: satis
            ? [...ortak, { baslik: 'Genel toplam', tip: 'para' }, { baslik: 'Ödeme', ikincil: true }]
            : [...ortak, { baslik: 'Stopaj + SGK', tip: 'para', ikincil: true }, { baslik: 'Cariye yansıyan', tip: 'para' }],
          satirlar,
          toplam: satis ? ['Toplam', `${list.length} belge`, '', '', null, brut - iade, kdv, toplam, ''] : ['Toplam', `${list.length} belge`, '', '', null, brut - iade, kdv, stopaj + sgk || null, toplam],
          bos: 'Dönemde fatura yok.',
        },
        {
          baslik: 'Belge türüne göre özet',
          kolonlar: [{ baslik: 'Belge türü' }, { baslik: 'Adet', tip: 'sayi' }, { baslik: 'Matrah', tip: 'para' }, { baslik: 'KDV', tip: 'para' }, { baslik: 'Toplam', tip: 'para' }],
          satirlar: [...turT.entries()].map(([t, o]) => ({ hucreler: [CARI_ISLEM_ETIKET[t as Fatura['tur']], o.adet, o.matrah, o.kdv, o.toplam] })),
          toplam: ['Toplam', list.length, brut - iade, kdv, toplam],
        },
      ],
      notlar: !satis && (stopaj || sgk) ? [`Müstahsil makbuzlarında kesilen GV stopajı ${(stopaj / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL (360, muhtasar) ve Bağ-Kur kesintisi ${(sgk / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL (361) ayrıca beyan edilir.`] : undefined,
    };
  };
}

export function cariyeGoreFaturaRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const m = new Map<string, { ad: string; link?: string; satisAdet: number; satis: number; satisKdv: number; alisAdet: number; alis: number; alisKdv: number }>();
  for (const fa of donemFaturalari(v, f)) {
    const c = v.cariById(fa.cariId);
    if (f.cariTur && c?.tur !== f.cariTur) continue;
    const k = c?.id ?? '_perakende';
    const o = m.get(k) ?? { ad: c ? `${c.kod} · ${cariAdi(c)}` : 'Perakende müşteriler (cari kartsız)', link: c ? `/cari/${c.id}` : undefined, satisAdet: 0, satis: 0, satisKdv: 0, alisAdet: 0, alis: 0, alisKdv: 0 };
    const i = faturaIsaret(fa);
    if (FATURA_TARAF[fa.tur].taraf === 'satis') {
      o.satisAdet++;
      o.satis += i * faturaMatrah(fa);
      o.satisKdv += i * fa.toplam.kdvToplam;
    } else {
      o.alisAdet++;
      o.alis += i * faturaMatrah(fa);
      o.alisKdv += i * fa.toplam.kdvToplam;
    }
    m.set(k, o);
  }
  const list = [...m.values()];
  const sat = list.filter((o) => o.satisAdet).sort((a, b) => b.satis - a.satis);
  const al = list.filter((o) => o.alisAdet).sort((a, b) => b.alis - a.alis);
  const tS = sat.reduce((t, o) => t + o.satis, 0);
  const tA = al.reduce((t, o) => t + o.alis, 0);
  return {
    bolumler: [
      {
        baslik: 'Müşterilere göre satışlar',
        aciklama: 'Net tutarlar (iadeler düşülmüş, KDV hariç). Pay: toplam net satış içindeki oran.',
        kolonlar: [{ baslik: 'Cari' }, { baslik: 'Belge', tip: 'sayi' }, { baslik: 'Net satış', tip: 'para' }, { baslik: 'KDV', tip: 'para', ikincil: true }, { baslik: 'Pay', tip: 'yuzde' }],
        satirlar: sat.map((o) => ({ hucreler: [o.ad, o.satisAdet, o.satis, o.satisKdv, tS ? Math.round((o.satis / tS) * 1000) / 10 : null], link: o.link })),
        toplam: ['Toplam', sat.reduce((t, o) => t + o.satisAdet, 0), tS, sat.reduce((t, o) => t + o.satisKdv, 0), tS ? 100 : null],
        bos: 'Dönemde satış faturası yok.',
      },
      {
        baslik: 'Tedarikçilere göre alışlar',
        kolonlar: [{ baslik: 'Cari' }, { baslik: 'Belge', tip: 'sayi' }, { baslik: 'Net alış', tip: 'para' }, { baslik: 'KDV', tip: 'para', ikincil: true }, { baslik: 'Pay', tip: 'yuzde' }],
        satirlar: al.map((o) => ({ hucreler: [o.ad, o.alisAdet, o.alis, o.alisKdv, tA ? Math.round((o.alis / tA) * 1000) / 10 : null], link: o.link })),
        toplam: ['Toplam', al.reduce((t, o) => t + o.alisAdet, 0), tA, al.reduce((t, o) => t + o.alisKdv, 0), tA ? 100 : null],
        bos: 'Dönemde alış faturası yok.',
      },
    ],
  };
}

export function urunGoreFaturaRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  type O = { ad: string; birim: string; link?: string; sM: number; sT: number; aM: number; aT: number };
  const m = new Map<string, O>();
  for (const fa of donemFaturalari(v, f)) {
    const i = faturaIsaret(fa);
    const satis = FATURA_TARAF[fa.tur].taraf === 'satis';
    for (const s of fa.satirlar) {
      if (f.stokId && s.stokId !== f.stokId) continue;
      const st = v.stokById(s.stokId);
      if (f.stokTur && st?.tur !== f.stokTur) continue;
      const k = st?.id ?? `serbest:${s.aciklama}`;
      const o = m.get(k) ?? { ad: st ? `${st.kod} · ${st.ad}` : `${s.aciklama} (stoksuz satır)`, birim: s.birim, link: st ? `/stok/${st.id}` : undefined, sM: 0, sT: 0, aM: 0, aT: 0 };
      const net = faturaSatirHesapla(fa.tur === 'mustahsil-makbuzu' ? { ...s, kdvOrani: 0 } : s).net;
      if (satis) {
        o.sM += i * s.miktar;
        o.sT += i * net;
      } else {
        o.aM += i * s.miktar;
        o.aT += i * net;
      }
      m.set(k, o);
    }
  }
  const list = [...m.values()].sort((a, b) => b.sT - a.sT || b.aT - a.aT);
  const ort = (t: number, mk: number) => (mk ? Math.round(t / mk) : null);
  return {
    bolumler: [
      {
        baslik: 'Ürün / hizmete göre alış-satış',
        aciklama: 'Fatura satırlarından, net (iskonto sonrası, KDV hariç). Ortalama fiyat = tutar ÷ miktar.',
        kolonlar: [
          { baslik: 'Ürün / hizmet' },
          { baslik: 'Birim', ikincil: true },
          { baslik: 'Satış miktarı', tip: 'miktar' },
          { baslik: 'Satış tutarı', tip: 'para' },
          { baslik: 'Ort. satış fiyatı', tip: 'para', ikincil: true },
          { baslik: 'Alış miktarı', tip: 'miktar' },
          { baslik: 'Alış tutarı', tip: 'para' },
          { baslik: 'Ort. alış fiyatı', tip: 'para', ikincil: true },
        ],
        satirlar: list.map((o) => ({ hucreler: [o.ad, o.birim, o.sM || null, o.sT || null, ort(o.sT, o.sM), o.aM || null, o.aT || null, ort(o.aT, o.aM)], link: o.link })),
        toplam: ['Toplam', '', null, list.reduce((t, o) => t + o.sT, 0), null, null, list.reduce((t, o) => t + o.aT, 0), null],
        bos: 'Dönemde fatura satırı yok.',
      },
    ],
  };
}

export function kdvRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  const list = donemFaturalari(v, f);
  const k = kdvHesapla(list);
  const fark = k.hesaplanan - k.indirilecek;
  const oranSatir: Satir[] = k.oranlar.map((o) => ({
    hucreler: [`%${o.oran}`, o.satisMatrah, o.satisKdv, o.alisIadeKdv, o.alisMatrah, o.alisKdv, o.satisIadeKdv, o.satisKdv + o.alisIadeKdv - o.alisKdv - o.satisIadeKdv],
  }));
  const top = (fn: (o: (typeof k.oranlar)[number]) => number) => k.oranlar.reduce((t, o) => t + fn(o), 0);

  // Aylık KDV: devreden KDV bir sonraki aya taşınır (dönem başındaki devreden bilinmiyor, 0 kabul edilir).
  let devreden = 0;
  const aySatir: Satir[] = aylar(f.bas, f.bit).map((ay) => {
    const a = kdvHesapla(list.filter((fa) => fa.tarih.startsWith(ay)));
    const once = devreden;
    const sonuc = a.hesaplanan - a.indirilecek - once;
    devreden = sonuc < 0 ? -sonuc : 0;
    return { hucreler: [ayEtiket(ay), a.hesaplanan, a.indirilecek, once, sonuc > 0 ? sonuc : 0, devreden, a.stopaj, a.sgk] };
  });
  return {
    kpiler: [
      { etiket: 'Hesaplanan KDV (391)', deger: k.hesaplanan },
      { etiket: 'İndirilecek KDV (191)', deger: k.indirilecek },
      fark >= 0 ? { etiket: 'Ödenecek KDV (360)', deger: fark, ton: 'negatif' } : { etiket: 'Devreden KDV (190)', deger: -fark, ton: 'pozitif' },
      { etiket: 'Müstahsil stopaj + Bağ-Kur', deger: k.stopaj + k.sgk, ipucu: '360 / 361 — muhtasar' },
    ],
    bolumler: [
      {
        baslik: 'KDV oranına göre döküm',
        aciklama: 'Hesaplanan = satış KDV + alış iadesi KDV. İndirimler = alış KDV + satış iadesi KDV (beyannamede “satıştan iade” indirimi).',
        kolonlar: [
          { baslik: 'Oran' },
          { baslik: 'Satış matrahı', tip: 'para' },
          { baslik: 'Satış KDV', tip: 'para' },
          { baslik: 'Alış iadesi KDV', tip: 'para', ikincil: true },
          { baslik: 'Alış matrahı', tip: 'para' },
          { baslik: 'Alış KDV', tip: 'para' },
          { baslik: 'Satış iadesi KDV', tip: 'para', ikincil: true },
          { baslik: 'Fark', tip: 'para' },
        ],
        satirlar: oranSatir,
        toplam: ['Toplam', top((o) => o.satisMatrah), top((o) => o.satisKdv), top((o) => o.alisIadeKdv), top((o) => o.alisMatrah), top((o) => o.alisKdv), top((o) => o.satisIadeKdv), fark],
        bos: 'Dönemde KDV’li belge yok.',
      },
      {
        baslik: 'Aylık KDV özeti (beyanname ön izlemesi)',
        aciklama: 'Ödenecek KDV = hesaplanan − indirilecek − önceki aydan devreden. Sonuç eksiyse sonraki aya devreder.',
        kolonlar: [
          { baslik: 'Dönem' },
          { baslik: 'Hesaplanan', tip: 'para' },
          { baslik: 'İndirilecek', tip: 'para' },
          { baslik: 'Önceki devreden', tip: 'para', ikincil: true },
          { baslik: 'Ödenecek', tip: 'para' },
          { baslik: 'Sonraki aya devreden', tip: 'para' },
          { baslik: 'GV stopajı', tip: 'para', ikincil: true },
          { baslik: 'Bağ-Kur', tip: 'para', ikincil: true },
        ],
        satirlar: aySatir,
      },
    ],
    notlar: ['Yönetim amaçlı ön izlemedir; tevkifat, istisna ve önceki dönemden devreden KDV dikkate alınmaz. Beyan öncesi mali müşavirle mutabakat yapın.'],
  };
}

/** Form Ba / Bs: bir cariyle bir ayda KDV hariç 5.000 TL ve üzeri belge toplamı. */
const BA_BS_ESIK = 500_000;

export function baBsRaporu(v: Veri, f: RaporFiltre): RaporSonuc {
  type O = { ay: string; cariId: string; adet: number; tutar: number };
  const ba = new Map<string, O>();
  const bs = new Map<string, O>();
  for (const fa of donemFaturalari(v, f)) {
    if (!fa.cariId || fa.tur === 'mustahsil-makbuzu') continue;
    // Ba: bize kesilen belgeler (alış + müşterinin kestiği satış iadesi); Bs: bizim kestiklerimiz (satış + alış iadesi).
    const { taraf, iade } = FATURA_TARAF[fa.tur];
    const hedef = (taraf === 'alis') !== iade ? ba : bs;
    const k = `${fa.tarih.slice(0, 7)}|${fa.cariId}`;
    const o = hedef.get(k) ?? { ay: fa.tarih.slice(0, 7), cariId: fa.cariId, adet: 0, tutar: 0 };
    o.adet++;
    o.tutar += faturaMatrah(fa);
    hedef.set(k, o);
  }
  const bolum = (ad: string, m: Map<string, O>) => {
    const list = [...m.values()].sort((a, b) => a.ay.localeCompare(b.ay) || b.tutar - a.tutar);
    const satirlar: Satir[] = list.map((o) => {
      const c = v.cariById(o.cariId);
      const bildirim = o.tutar >= BA_BS_ESIK;
      return { hucreler: [ayEtiket(o.ay), c ? cariAdi(c) : '—', c?.vergiNo ?? '', o.adet, o.tutar, bildirim ? 'Bildirilecek' : 'Eşik altı'], link: c ? `/cari/${c.id}` : undefined, stil: bildirim ? undefined : 'soluk' };
    });
    const bildirilen = list.filter((o) => o.tutar >= BA_BS_ESIK);
    return {
      baslik: ad,
      kolonlar: [{ baslik: 'Dönem' }, { baslik: 'Cari' }, { baslik: 'VKN / TCKN', ikincil: true }, { baslik: 'Belge', tip: 'sayi' as const }, { baslik: 'KDV hariç tutar', tip: 'para' as const }, { baslik: 'Durum' }],
      satirlar,
      toplam: ['Bildirilecek', `${bildirilen.length} satır`, '', bildirilen.reduce((t, o) => t + o.adet, 0), bildirilen.reduce((t, o) => t + o.tutar, 0), ''],
      bos: 'Dönemde belge yok.',
    };
  };
  return {
    bolumler: [bolum('Form Ba (mal ve hizmet alımları)', ba), bolum('Form Bs (mal ve hizmet satışları)', bs)],
    notlar: [
      'Eşik: aynı kişiyle bir ayda KDV hariç 5.000 TL ve üzeri (belge sayısı ve toplam tutar bildirilir).',
      'Müstahsil makbuzları ve cari kartsız perakende satışlar dahil edilmez. Nihai tüketiciye (vergi mükellefi olmayan) satışlar Bs’ye girmez; kontrol edin.',
    ],
  };
}
