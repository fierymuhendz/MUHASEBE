/**
 * Cari modülü için istemci tarafı veri deposu (backend gelene kadar).
 * Tüm işlemler burada `CariHareket` satırlarına dönüştürülür; API bağlandığında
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
  type TahsilatOdemeGirisi,
} from '@muhasebe/shared';
import { KASA_BANKA_HESAPLARI, ORNEK_CARILER, ORNEK_CEKLER, ORNEK_HAREKETLER } from './cariData';

interface State {
  cariler: CariKart[];
  hareketler: CariHareket[];
  cekler: Cek[];
}

type Action =
  | { type: 'cari-kaydet'; cari: CariKart }
  | { type: 'hareket-ekle'; hareketler: CariHareket[] }
  | { type: 'cek-kaydet'; cek: Cek };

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
  }
}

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

    return {
      ...state,
      cariById,
      sonrakiBelgeNo,
      sonrakiCariKod,
      hareketlerOf: (cariId: string) => state.hareketler.filter((h) => h.cariId === cariId),

      cariKaydet(cari: Omit<CariKart, 'id'> & { id?: string }) {
        const kayit: CariKart = { ...cari, id: cari.id ?? yeniId('c') };
        dispatch({ type: 'cari-kaydet', cari: kayit });
        return kayit;
      },

      tahsilatOdemeKaydet(g: TahsilatOdemeGirisi) {
        const hesap = KASA_BANKA_HESAPLARI.find((x) => x.id === g.hesapId);
        const aciklama = g.aciklama || `${g.tur === 'tahsilat' ? 'Tahsilat' : 'Ödeme'} · ${hesap?.ad ?? ''}`;
        dispatch({ type: 'hareket-ekle', hareketler: [tekAyak({ ...g, aciklama }, g.tur, g.tutar, yeniId('i'))] });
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
