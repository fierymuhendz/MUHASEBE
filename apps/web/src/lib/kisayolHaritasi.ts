import type { Kisayol } from './kisayol';

/**
 * Tek klavye kısayolu haritası: Kasa, Banka ve Cari kartında AYNI tuş HER YERDE aynı işlemi açar.
 * Kural: harf işlemin baş harfi; Shift aynı harfle ters yönü açar. Bir sayfada olmayan işlemin tuşu
 * orada boş kalır (başka bir anlama gelmez).
 *
 *   T  Tahsilat            Shift+T  Ödeme
 *   G  Gelen havale        Shift+G  Giden havale
 *   P  Para yatırma (bankaya yatırılan)   Shift+P  Para çekme (bankadan çekilen)
 *   C  Çek girişi/tahsilatı               Shift+C  Çek çıkışı/ödemesi
 *   F  Satış faturası      Shift+F  Alış faturası
 *   I  Satış iade          Shift+I  Alış iade
 *   R  Perakende satış     Shift+R  Perakende iade
 *   U  Müstahsil makbuzu   B Borç dekontu   A Alacak dekontu   D Açılış fişi
 *   V  Virman              M Masraf / komisyon
 *   Y  Yeni kayıt (kart/hesap/kasa/stok/çek/fatura)   /  Ara   ?  Yardım   E  Kartı düzenle
 */
export const KISAYOL = {
  tahsilat: { tus: 't' },
  odeme: { tus: 't', shift: true },
  gelenHavale: { tus: 'g' },
  gidenHavale: { tus: 'g', shift: true },
  paraYatirma: { tus: 'p' },
  paraCekme: { tus: 'p', shift: true },
  cekGiris: { tus: 'c' },
  cekCikis: { tus: 'c', shift: true },
  satisFaturasi: { tus: 'f' },
  alisFaturasi: { tus: 'f', shift: true },
  satisIade: { tus: 'i' },
  alisIade: { tus: 'i', shift: true },
  perakendeSatis: { tus: 'r' },
  perakendeIade: { tus: 'r', shift: true },
  mustahsil: { tus: 'u' },
  borcDekontu: { tus: 'b' },
  alacakDekontu: { tus: 'a' },
  acilisFisi: { tus: 'd' },
  virman: { tus: 'v' },
  masraf: { tus: 'm' },
  yeni: { tus: 'y' },
  ara: { tus: '/' },
  yardim: { tus: '?' },
  duzenle: { tus: 'e' },
} as const satisfies Record<string, Kisayol>;
