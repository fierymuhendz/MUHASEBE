/**
 * Zirve veritabanı dökümü: Zirve'nin yıllık SQL Server veritabanından (ör. 2025T.MDF)
 * `tools/zirve-dokum/dokum.py` ile alınan ham tablolar. Alan adları Zirve'deki sütun adlarıdır;
 * tutarlar TL (ondalıklı), tarihler ISO (YYYY-MM-DD). Boş alanlar dosyaya yazılmaz.
 */

export interface ZirveDokumCari {
  REF: number;
  CRK: string;
  STA?: string;
  VERGINO?: string;
  VERGID?: string;
  TEL?: string;
  AKTEL?: string;
  CEP?: string;
  CEPALAN?: string;
  ADRES1?: string;
  ADRES2?: string;
  SEMT?: string;
  SEHIR?: string;
  ALICIORSATICI?: number;
  GORUNSUN?: string;
  EPOSTA?: string;
  YETKILI?: string;
}

export interface ZirveDokumStok {
  REF: number;
  STK: string;
  STA?: string;
  STB?: string;
  KDV?: number;
  ALIS1_1?: number;
  SAT1_1?: number;
  TURU?: number;
  GORUNSUN?: string;
}

export interface ZirveDokumKasa {
  KASAREFNO: number;
  KASAKODU: string;
  KASAADI?: string;
}

export interface ZirveDokumBanka {
  BANKAREFNO: number;
  BANKAKODU: string;
  BANKAADI?: string;
  SUBESI?: string;
  HESAPNO?: string;
  IBAN?: string;
  HESAPADI?: string;
  DOVIZC?: number;
}

/** CBKISLEM: cari, kasa ve banka fişleri (tahsilat, ödeme, havale, dekont, virman, açılış…). */
export interface ZirveDokumIslem {
  REF: number;
  P_ID?: string;
  TARIH: string;
  /** 30 cari açılış, 31 borç dekontu, 32 alacak dekontu, 34 tahsilat, 35 ödeme, 36 gelen havale, 37 gönderilen havale,
   *  40 kasa açılış, 50 banka açılış, 51 bankaya yatırılan, 52 bankadan çekilen, 53 virman, 55 banka gelir, 56 banka gider. */
  ISLEMTURU: number;
  ISLEMAC?: string;
  ISLEMTIPI?: number;
  BORA?: string;
  EVRAKNO?: string;
  ACIKLAMA?: string;
  CARIREF?: number;
  KASAREF?: number;
  BANKAREF?: number;
  CARIREF2?: number;
  KASAREF2?: number;
  BANKAREF2?: number;
  /** Cari (cari yoksa kasa/banka) borç tutarı. */
  TUTARB?: number;
  /** Cari (cari yoksa kasa/banka) alacak tutarı. */
  TUTARA?: number;
  VADETARIHI?: string;
  /** Faturanın kendi tahsilat/ödeme dekontuysa faturanın P_ID'si. */
  EVRAKP_ID?: string;
}

export interface ZirveDokumFatura {
  SIRANO: number;
  P_ID: string;
  /** 60 satış, 61 satış iade, 62 alış, 63 alış iade, 67 perakende satış, 68 perakende satış iade, 69 müstahsil. */
  TUR: number;
  TURAC?: string;
  /** S: cari borçlanır, A: cari alacaklanır. */
  AORS: 'A' | 'S';
  EVRAKNO?: string;
  EVRAKTAR: string;
  VADETARIHI?: string;
  CARIREF?: number;
  CARIADI?: string;
  /** Doluysa peşin (perakende): tahsilat kasaya. */
  KASAKODU?: number;
  GENELTOPLAM?: number;
  TOPLAMKDV?: number;
  ACIKLAMA?: string;
  IPTAL?: number;
}

export interface ZirveDokumFaturaSatiri {
  /** Faturanın P_ID'si. */
  P_ID: string;
  SATIRREF?: number;
  STOKREF?: number;
  STK?: string;
  STA?: string;
  STB?: string;
  MIKTAR?: number;
  BRFTL?: number;
  /** KDV hariç, iskonto öncesi satır tutarı. */
  TUTARTL?: number;
  INDTL?: number;
  KDVY?: number;
  KDVTL?: number;
  KDVDH?: number;
  ACIKLAMA?: string;
}

/** IRSALIYE_ALT: stok fişleri (1 açılış, 78 sayım fazlası, 79 sayım eksiği, 83 fire). */
export interface ZirveDokumStokFisi {
  P_ID?: string;
  TUR: number;
  TURAC?: string;
  TARIH: string;
  EVRAKNO?: string;
  STOKREF?: number;
  STK?: string;
  MIKTAR?: number;
  BRFTL?: number;
  TUTARTL?: number;
}

/** CEKBORDRO: 100 çek girişi, 101 çek çıkışı (cari), 104 iade girişi, 105 iade çıkışı, 106 durum değiştirme. */
export interface ZirveDokumCekBordro {
  BRDNO: number;
  BRDTUR: number;
  BRDTAR: string;
  CARIREF?: number;
  KASAREF?: number;
  BANKAREF?: number;
  TUTAR?: number;
  ACIKLAMA?: string;
  P_ID?: string;
}

/** BORDROCEKLER: her çekin her bordrodaki satırı (çekin durum geçmişi). */
export interface ZirveDokumCekHareketi {
  REF: number;
  PRTFYNO: number;
  VADE?: string;
  /** 1 kendi çekimiz, 3 müşteri çeki. */
  TUR: number;
  /** CEKDURUMLARI: 1 portföyde, 2 ciro, 3 tahsil, 7 iade edilen, 12 çekimiz, 15 ödendi, 17 iade alınan… */
  DURUM: number;
  BORDRONO?: number;
  BRDTUR: number;
  TUTAR?: number;
  CEKNO?: string;
  BANKA?: string;
  BANKASUBE?: string;
  HESAPNO?: string;
  BORCLU?: string;
  CARIREF?: number;
  /** "E": bordro önceki yıldan (bu veritabanında yok). */
  DEVIR?: string;
  /** Durum değişikliği / bordro tarihi. */
  DDTARIHI?: string;
  TNZMTAR?: string;
  BRDKASAREFNO?: number;
  BRDBANKAREFNO?: number;
}

export interface ZirveDokum {
  tur: 'zirve-veritabani';
  surum: number;
  yil: number;
  firma?: string;
  olusturma?: string;
  cariler: ZirveDokumCari[];
  stoklar: ZirveDokumStok[];
  kasalar: ZirveDokumKasa[];
  bankalar: ZirveDokumBanka[];
  islemler: ZirveDokumIslem[];
  faturalar: ZirveDokumFatura[];
  faturaSatirlari: ZirveDokumFaturaSatiri[];
  stokFisleri: ZirveDokumStokFisi[];
  cekBordrolari: ZirveDokumCekBordro[];
  cekHareketleri: ZirveDokumCekHareketi[];
}

/** Dosya içeriği bir Zirve veritabanı dökümü mü. */
export function zirveDokumMu(v: unknown): v is ZirveDokum {
  const d = v as Partial<ZirveDokum> | null;
  return !!d && d.tur === 'zirve-veritabani' && typeof d.yil === 'number' && Array.isArray(d.cariler) && Array.isArray(d.islemler);
}
