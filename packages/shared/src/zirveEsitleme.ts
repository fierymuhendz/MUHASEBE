/** "Zirve'den şimdi eşitle" isteğinin durumu (Zirve bilgisayarındaki program yazar, Ayarlar sayfası gösterir). */
export interface ZirveEsitlemeYil {
  /** `yok`: Zirve'de o yılın veritabanı yok; `guvenlik`: nedeni `mesaj`da, yazılmadı. */
  asama: 'okunuyor' | 'yaziliyor' | 'tamam' | 'yok' | 'hata' | 'guvenlik';
  /** Siteye yazılan (eklenen, değişen, silinen) kayıt sayısı. */
  degisen?: number;
  /** Yazdıktan sonra site yeniden okunup Zirve ile karşılaştırıldı ve fark kalmadı. */
  eslesti?: boolean;
  /** Sitede elle girilmiş, Zirve'de olmayan işlem sayısı (korunur). */
  elle?: number;
  mesaj?: string;
}

export interface ZirveEsitlemeIlerleme {
  /** Otomatik aktarım o anda çalışıyor, bitmesi bekleniyor. */
  sirada?: boolean;
  /** Genel hata kodu: `sql-kapali`, `yedek-saati`, `mesgul`, `program`, `yarida-kaldi`. */
  hata?: string;
  yillar?: Record<number, ZirveEsitlemeYil>;
}

export interface ZirveEsitlemeDurumu {
  /** Zirve bilgisayarındaki program kaç saniye önce görüldü; hiç görülmediyse null. */
  gorulme: number | null;
  istek: {
    id: string;
    yillar: number[];
    durum: 'bekliyor' | 'calisiyor' | 'tamam' | 'hata';
    ilerleme: ZirveEsitlemeIlerleme;
    istek: string;
    bitis: string | null;
    /** İstekten bu yana (bittiyse bitişe kadar) geçen saniye. */
    gecen: number;
  } | null;
}
