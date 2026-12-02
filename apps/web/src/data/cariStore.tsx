/**
 * Cari ve kasa modülleri için ortak istemci tarafı veri deposu (backend gelene kadar).
 * Cari işlemleri `CariHareket`, kasa işlemleri `KasaHareket` satırlarına dönüştürülür.
 * Kasadan yapılan cari tahsilat/ödeme ile carideki nakit tahsilat/ödeme aynı `islemId`
 * ile iki tarafa birden yazılır; böylece kasa ve cari ekstresi her zaman tutarlıdır.
 * API bağlandığında
 * aynı giriş tipleri (`@muhasebe/shared`) istek gövdesi olarak gönderilecek.
 */
import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import {
  CARI_ISLEM_ETIKET,
  CARI_ISLEM_YON,
  CARI_KOD_ONEK,
  faturaHesapla,
  type CariHareket,
  type CariIslemTuru,
  type CariKart,
  type CariTur,
  type Cek,
  type CekCikisGirisi,
  type CekGirisi,
  type DekontGirisi,
  type FaturaGirisi,
  type Kasa,
  type KasaBankaIslemGirisi,
  type KasaCariIslemGirisi,
  type KasaCekIslemGirisi,
  type KasaGirisi,
  type KasaHareket,
  type KasaIslemTuru,
  type TahsilatOdemeGirisi,
  KASA_ISLEM_ETIKET,
  KASA_ISLEM_YON,
  formatMoney,
} from '@muhasebe/shared';
import { KASA_BANKA_HESAPLARI, ORNEK_CARILER, ORNEK_CEKLER, ORNEK_HAREKETLER } from './cariData';
import { BANKA_HESAPLARI, ORNEK_KASALAR, ORNEK_KASA_HAREKETLERI } from './kasaData';

interface State {
  cariler: CariKart[];
  hareketler: CariHareket[];
  cekler: Cek[];
  kasalar: Kasa[];
  kasaHareketleri: KasaHareket[];
}

type Action =
  | { type: 'cari-kaydet'; cari: CariKart }
  | { type: 'hareket-ekle'; hareketler: CariHareket[] }
  | { type: 'cek-kaydet'; cek: Cek }
  | { type: 'kasa-kaydet'; kasa: Kasa }
  /** Tek işlemin tüm satırlarını (cari + kasa + çek durumu) birlikte yazar. */
  | { type: 'toplu'; hareketler?: CariHareket[]; kasaHareketleri?: KasaHareket[]; cek?: Cek };

const upsert = <T extends { id: string }>(list: T[], x: T) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'cari-kaydet': {
      const exists = state.cariler.some((c) => c.id === action.cari.id);
      return {
        ...state,
        cariler: exists ? state.cariler.map((c) => (c.id === action.cari.id ? action.cari : c)) : [...state.cariler, action.cari],
      };
    }
    case 'hareket-ekle':
      return { ...state, hareketler: [...state.hareketler, ...action.hareketler] };
    case 'cek-kaydet': {
      const exists = state.cekler.some((c) => c.id === action.cek.id);
      return {
        ...state,
        cekler: exists ? state.cekler.map((c) => (c.id === action.cek.id ? action.cek : c)) : [...state.cekler, action.cek],
      };
    }
    case 'kasa-kaydet': {
      // Varsayılan kasa tektir.
      const digerleri = action.kasa.varsayilan ? state.kasalar.map((k) => ({ ...k, varsayilan: false })) : state.kasalar;
      return { ...state, kasalar: upsert(digerleri, action.kasa) };
    }
    case 'toplu':
      return {
        ...state,
        hareketler: action.hareketler ? [...state.hareketler, ...action.hareketler] : state.hareketler,
        kasaHareketleri: action.kasaHareketleri ? [...state.kasaHareketleri, ...action.kasaHareketleri] : state.kasaHareketleri,
        cekler: action.cek ? upsert(state.cekler, action.cek) : state.cekler,
      };
  }
}

/** Yalnızca kasada doğan işlemlerin belge önekleri (cari tahsilat/ödeme TF/OF kullanır). */
export const KASA_BELGE_ONEK: Record<Exclude<KasaIslemTuru, 'cari-tahsilat' | 'cari-odeme'>, string> = {
  devir: 'DVR',
  'bankaya-yatirilan': 'BY',
  'bankadan-cekilen': 'BC',
  'cek-tahsilat': 'CT',
  'cek-odeme': 'CO',
};

export const BELGE_ONEK: Record<CariIslemTuru, string> = {
  devir: 'DVR',
  tahsilat: 'TF',
  odeme: 'OF',
  'borc-dekontu': 'BD',
  'alacak-dekontu': 'AD',
  'satis-faturasi': 'SF',
  'alis-faturasi': 'AF',
  'satis-iade-faturasi': 'SIF',
  'alis-iade-faturasi': 'AIF',
  'mustahsil-makbuzu': 'MM',
  'cek-giris': 'CG',
  'cek-cikis': 'CC',
};

let seq = 0;
const yeniId = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Tek ayaklı hareket (yönü işlem türünden gelir). */
function tekAyak(
  base: { cariId: string; tarih: string; belgeNo: string; aciklama: string; vadeTarihi?: string; karsiCariId?: string },
  islemTuru: CariIslemTuru,
  tutar: number,
  islemId: string,
  yon = CARI_ISLEM_YON[islemTuru],
): CariHareket {
  return {
    id: yeniId('h'),
    islemId,
    islemTuru,
    cariId: base.cariId,
    tarih: base.tarih,
    vadeTarihi: base.vadeTarihi,
    belgeNo: base.belgeNo,
    aciklama: base.aciklama || CARI_ISLEM_ETIKET[islemTuru],
    karsiCariId: base.karsiCariId,
    borc: yon === 'borc' ? tutar : 0,
    alacak: yon === 'alacak' ? tutar : 0,
  };
}

function useCariStoreValue() {
  const [state, dispatch] = useReducer(reducer, {
    cariler: ORNEK_CARILER,
    hareketler: ORNEK_HAREKETLER,
    cekler: ORNEK_CEKLER,
    kasalar: ORNEK_KASALAR,
    kasaHareketleri: ORNEK_KASA_HAREKETLERI,
  });

  return useMemo(() => {
    const cariById = (id: string | undefined) => state.cariler.find((c) => c.id === id);

    /** Örn. TF-2026-0189: aynı önek ve yıldaki en büyük sıra + 1. */
    const sonrakiBelgeNo = (tur: CariIslemTuru, tarih = new Date().toISOString().slice(0, 10)) => {
      const yil = tarih.slice(0, 4);
      const onek = `${BELGE_ONEK[tur]}-${yil}-`;
      let max = 0;
      for (const h of state.hareketler) {
        if (h.belgeNo.startsWith(onek)) max = Math.max(max, Number(h.belgeNo.slice(onek.length)) || 0);
      }
      return `${onek}${String(max + 1).padStart(4, '0')}`;
    };

    const sonrakiCariKod = (tur: CariTur) => {
      const onek = `${CARI_KOD_ONEK[tur]}-`;
      let max = 0;
      for (const c of state.cariler) if (c.kod.startsWith(onek)) max = Math.max(max, Number(c.kod.slice(onek.length)) || 0);
      return `${onek}${String(max + 1).padStart(4, '0')}`;
    };

    const kasaById = (id: string | undefined) => state.kasalar.find((k) => k.id === id);
    const kasaBakiyesi = (kasaId: string) => state.kasaHareketleri.reduce((t, h) => (h.kasaId === kasaId ? t + h.giris - h.cikis : t), 0);

    /** Kasa satırı oluşturur; çıkışta kasa bakiyesi eksiye düşemez. */
    const kasaSatiri = (
      base: { kasaId: string; tarih: string; belgeNo: string; aciklama: string; cariId?: string; bankaHesapId?: string; cekId?: string },
      islemTuru: KasaIslemTuru,
      tutar: number,
      islemId: string,
    ): KasaHareket => {
      const kasa = kasaById(base.kasaId);
      if (!kasa) throw new Error('Kasa seçilmelidir.');
      if (!(tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      const yon = KASA_ISLEM_YON[islemTuru];
      if (yon === 'cikis' && tutar > kasaBakiyesi(kasa.id)) {
        throw new Error(`${kasa.ad} bakiyesi yetersiz (mevcut ${formatMoney(kasaBakiyesi(kasa.id))}). Kasa eksi bakiye veremez.`);
      }
      return {
        id: yeniId('kh'),
        islemId,
        islemTuru,
        kasaId: kasa.id,
        tarih: base.tarih,
        belgeNo: base.belgeNo,
        aciklama: base.aciklama || KASA_ISLEM_ETIKET[islemTuru],
        cariId: base.cariId,
        bankaHesapId: base.bankaHesapId,
        cekId: base.cekId,
        giris: yon === 'giris' ? tutar : 0,
        cikis: yon === 'cikis' ? tutar : 0,
      };
    };

    return {
      ...state,
      bankaHesaplari: BANKA_HESAPLARI,
      kasaById,
      kasaBakiyesi,
      varsayilanKasa: state.kasalar.find((k) => k.varsayilan && k.aktif) ?? state.kasalar[0],
      kasaHareketleriOf: (kasaId: string) => state.kasaHareketleri.filter((h) => h.kasaId === kasaId),

      /** Kasa işlemi belge no: cari tahsilat/ödemede TF/OF serisi, diğerlerinde kasa serisi. */
      sonrakiKasaBelgeNo(tur: KasaIslemTuru, tarih = new Date().toISOString().slice(0, 10)) {
        if (tur === 'cari-tahsilat') return sonrakiBelgeNo('tahsilat', tarih);
        if (tur === 'cari-odeme') return sonrakiBelgeNo('odeme', tarih);
        const onek = `${KASA_BELGE_ONEK[tur]}-${tarih.slice(0, 4)}-`;
        let max = 0;
        for (const h of state.kasaHareketleri) if (h.belgeNo.startsWith(onek)) max = Math.max(max, Number(h.belgeNo.slice(onek.length)) || 0);
        return `${onek}${String(max + 1).padStart(4, '0')}`;
      },

      sonrakiKasaKod() {
        let max = 0;
        for (const k of state.kasalar) if (k.kod.startsWith('KASA-')) max = Math.max(max, Number(k.kod.slice(5)) || 0);
        return `KASA-${String(max + 1).padStart(2, '0')}`;
      },

      kasaKaydet(g: KasaGirisi) {
        if (!g.ad.trim()) throw new Error('Kasa adı zorunlu.');
        if (state.kasalar.some((k) => k.kod === g.kod)) throw new Error('Bu kasa kodu zaten kullanılıyor.');
        const kasa: Kasa = {
          id: yeniId('kasa'),
          kod: g.kod,
          ad: g.ad.trim(),
          aciklama: g.aciklama,
          paraBirimi: 'TRY',
          varsayilan: !!g.varsayilan,
          aktif: true,
          olusturma: g.acilisTarihi ?? new Date().toISOString().slice(0, 10),
        };
        dispatch({ type: 'kasa-kaydet', kasa });
        if (g.acilisBakiyesi && g.acilisBakiyesi > 0) {
          const tarih = g.acilisTarihi ?? kasa.olusturma;
          dispatch({
            type: 'toplu',
            kasaHareketleri: [
              { id: yeniId('kh'), islemId: yeniId('i'), islemTuru: 'devir', kasaId: kasa.id, tarih, belgeNo: `DVR-${tarih.slice(0, 4)}`, aciklama: 'Açılış bakiyesi', giris: g.acilisBakiyesi, cikis: 0 },
            ],
          });
        }
        return kasa;
      },

      /** Kasadan cari tahsilat/ödeme: kasa satırı + cari ekstresine tahsilat/ödeme fişi. */
      kasaCariIslemKaydet(g: KasaCariIslemGirisi) {
        const cari = cariById(g.cariId);
        if (!cari) throw new Error('Cari kart seçilmelidir.');
        const islemId = yeniId('i');
        const kasa = kasaById(g.kasaId);
        const cariTur = g.tur === 'cari-tahsilat' ? 'tahsilat' : 'odeme';
        const kasaSatir = kasaSatiri(g, g.tur, g.tutar, islemId);
        const cariAciklama = g.aciklama || `${g.tur === 'cari-tahsilat' ? 'Nakit tahsilat' : 'Nakit ödeme'} · ${kasa?.ad ?? ''}`;
        dispatch({
          type: 'toplu',
          kasaHareketleri: [kasaSatir],
          hareketler: [tekAyak({ ...g, aciklama: cariAciklama }, cariTur, g.tutar, islemId)],
        });
      },

      kasaBankaIslemKaydet(g: KasaBankaIslemGirisi) {
        const banka = BANKA_HESAPLARI.find((b) => b.id === g.bankaHesapId);
        if (!banka) throw new Error('Banka hesabı seçilmelidir.');
        const aciklama = g.aciklama || `${KASA_ISLEM_ETIKET[g.tur]} · ${banka.banka}`;
        dispatch({ type: 'toplu', kasaHareketleri: [kasaSatiri({ ...g, aciklama }, g.tur, g.tutar, yeniId('i'))] });
      },

      /** Çek tahsilatı: portföydeki alınan çek nakit tahsil edilir. Çek ödemesi: verdiğimiz kendi çekimiz kasadan ödenir. */
      kasaCekIslemKaydet(g: KasaCekIslemGirisi) {
        const cek = state.cekler.find((c) => c.id === g.cekId);
        if (!cek) throw new Error('Çek seçilmelidir.');
        if (g.tur === 'cek-tahsilat' && (cek.durum !== 'portfoy' || cek.kendiCekimiz)) throw new Error('Yalnızca portföydeki alınan çekler tahsil edilebilir.');
        if (g.tur === 'cek-odeme' && (cek.durum !== 'verildi' || !cek.kendiCekimiz)) throw new Error('Yalnızca verilmiş ve ödenmemiş kendi çeklerimiz ödenebilir.');
        const aciklama = g.aciklama || `${KASA_ISLEM_ETIKET[g.tur]} · ${cek.banka} · No ${cek.cekNo}`;
        dispatch({
          type: 'toplu',
          kasaHareketleri: [kasaSatiri({ ...g, aciklama }, g.tur, cek.tutar, yeniId('i'))],
          cek: { ...cek, durum: g.tur === 'cek-tahsilat' ? 'tahsil' : 'odendi' },
        });
      },

      cariById,
      sonrakiBelgeNo,
      sonrakiCariKod,
      hareketlerOf: (cariId: string) => state.hareketler.filter((h) => h.cariId === cariId),

      cariKaydet(cari: Omit<CariKart, 'id'> & { id?: string }) {
        const kayit: CariKart = { ...cari, id: cari.id ?? yeniId('c') };
        dispatch({ type: 'cari-kaydet', cari: kayit });
        return kayit;
      },

      /** Nakit seçilirse aynı işlem seçilen kasaya da (aynı islemId ile) yazılır. */
      tahsilatOdemeKaydet(g: TahsilatOdemeGirisi) {
        const islemId = yeniId('i');
        if (g.odemeSekli === 'nakit') {
          const kasa = kasaById(g.hesapId);
          const aciklama = g.aciklama || `${g.tur === 'tahsilat' ? 'Nakit tahsilat' : 'Nakit ödeme'} · ${kasa?.ad ?? ''}`;
          const kasaTur = g.tur === 'tahsilat' ? 'cari-tahsilat' : 'cari-odeme';
          dispatch({
            type: 'toplu',
            kasaHareketleri: [kasaSatiri({ ...g, kasaId: g.hesapId, cariId: g.cariId, aciklama }, kasaTur, g.tutar, islemId)],
            hareketler: [tekAyak({ ...g, aciklama }, g.tur, g.tutar, islemId)],
          });
          return;
        }
        const hesap = KASA_BANKA_HESAPLARI.find((x) => x.id === g.hesapId);
        const aciklama = g.aciklama || `${g.tur === 'tahsilat' ? 'Tahsilat' : 'Ödeme'} · ${hesap?.ad ?? ''}`;
        dispatch({ type: 'hareket-ekle', hareketler: [tekAyak({ ...g, aciklama }, g.tur, g.tutar, islemId)] });
      },

      /** Dekontun iki ayağı aynı anda yazılır: Σborç = Σalacak. */
      dekontKaydet(g: DekontGirisi) {
        if (!g.karsiCariId || g.karsiCariId === g.cariId) throw new Error('Karşı cari kart seçilmelidir.');
        const islemId = yeniId('i');
        const yon = CARI_ISLEM_YON[g.tur];
        const ters = yon === 'borc' ? 'alacak' : 'borc';
        dispatch({
          type: 'hareket-ekle',
          hareketler: [
            tekAyak({ ...g, karsiCariId: g.karsiCariId }, g.tur, g.tutar, islemId, yon),
            tekAyak({ ...g, cariId: g.karsiCariId, karsiCariId: g.cariId }, g.tur, g.tutar, islemId, ters),
          ],
        });
      },

      faturaKaydet(g: FaturaGirisi) {
        const t = faturaHesapla(g);
        const aciklama = g.aciklama || (g.iadeFaturaNo ? `${CARI_ISLEM_ETIKET[g.tur]} (${g.iadeFaturaNo})` : CARI_ISLEM_ETIKET[g.tur]);
        dispatch({ type: 'hareket-ekle', hareketler: [tekAyak({ ...g, aciklama }, g.tur, t.cariTutar, yeniId('i'))] });
      },

      cekGirisKaydet(g: CekGirisi) {
        const islemId = yeniId('i');
        dispatch({
          type: 'cek-kaydet',
          cek: {
            id: yeniId('k'),
            cekNo: g.cekNo,
            banka: g.banka,
            sube: g.sube,
            hesapNo: g.hesapNo,
            kesideci: g.kesideci,
            vadeTarihi: g.vadeTarihi,
            tutar: g.tutar,
            durum: 'portfoy',
            alinanCariId: g.cariId,
            kendiCekimiz: false,
          },
        });
        const aciklama = g.aciklama || `Çek girişi · ${g.banka} · No ${g.cekNo}`;
        dispatch({ type: 'hareket-ekle', hareketler: [tekAyak({ ...g, aciklama }, 'cek-giris', g.tutar, islemId)] });
      },

      cekCikisKaydet(g: CekCikisGirisi) {
        const islemId = yeniId('i');
        if (g.sekil === 'ciro') {
          const cek = state.cekler.find((c) => c.id === g.cekId);
          if (!cek || cek.durum !== 'portfoy') throw new Error('Portföyde olmayan çek ciro edilemez.');
          dispatch({ type: 'cek-kaydet', cek: { ...cek, durum: 'ciro', verilenCariId: g.cariId } });
          const aciklama = g.aciklama || `Çek çıkışı (ciro) · ${cek.banka} · No ${cek.cekNo}`;
          dispatch({
            type: 'hareket-ekle',
            hareketler: [tekAyak({ ...g, aciklama, vadeTarihi: cek.vadeTarihi }, 'cek-cikis', cek.tutar, islemId)],
          });
          return;
        }
        dispatch({
          type: 'cek-kaydet',
          cek: {
            id: yeniId('k'),
            cekNo: g.cekNo,
            banka: g.banka,
            kesideci: 'Demo Firma A.Ş.',
            vadeTarihi: g.vadeTarihi,
            tutar: g.tutar,
            durum: 'verildi',
            verilenCariId: g.cariId,
            kendiCekimiz: true,
          },
        });
        const aciklama = g.aciklama || `Çek çıkışı (kendi çekimiz) · ${g.banka} · No ${g.cekNo}`;
        dispatch({
          type: 'hareket-ekle',
          hareketler: [tekAyak({ ...g, aciklama, vadeTarihi: g.vadeTarihi }, 'cek-cikis', g.tutar, islemId)],
        });
      },
    };
  }, [state]);
}

export type CariStore = ReturnType<typeof useCariStoreValue>;

const Ctx = createContext<CariStore | null>(null);

export function CariStoreProvider({ children }: { children: ReactNode }) {
  const value = useCariStoreValue();
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCariStore(): CariStore {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCariStore, CariStoreProvider içinde kullanılmalı.');
  return v;
}
