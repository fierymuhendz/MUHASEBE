/* Rapor hücrelerinin ekran ve CSV biçimlemesi + CSV (Excel uyumlu) dışa aktarım. */
import { formatMiktar, formatMoney } from '@muhasebe/shared';
import { formatTarih } from '@/components/form';
import type { Deger, KolonTip, RaporSonuc } from './raporModel';

/** Ekranda gösterilecek metin. */
export function hucreMetni(d: Deger, tip: KolonTip = 'metin'): string {
  if (d == null || d === '') return '';
  if (typeof d === 'string') return tip === 'tarih' ? formatTarih(d) : d;
  if (Object.is(d, -0)) d = 0;
  switch (tip) {
    case 'para':
      return formatMoney(d);
    case 'bakiye':
      return d === 0 ? formatMoney(0) : `${formatMoney(Math.abs(d))} ${d > 0 ? 'B' : 'A'}`;
    case 'miktar':
      return formatMiktar(d);
    case 'yuzde':
      return `${d < 0 ? '-' : ''}%${Math.abs(d).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
    default:
      return d.toLocaleString('tr-TR');
  }
}

/** CSV'de sayılar biçimsiz, ondalık virgüllü (Türkçe Excel ayarına uygun). */
function csvDeger(d: Deger, tip: KolonTip = 'metin'): string {
  if (d == null) return '';
  if (typeof d === 'string') return tip === 'tarih' ? formatTarih(d) : d;
  if (tip === 'para' || tip === 'bakiye') return (d / 100).toFixed(2).replace('.', ',');
  return String(d).replace('.', ',');
}

const kacis = (s: string) => (/[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function raporCsv(baslik: string, altBaslik: string, sonuc: RaporSonuc): string {
  const satirlar: string[][] = [[baslik], [altBaslik], []];
  if (sonuc.kpiler?.length) {
    for (const k of sonuc.kpiler) satirlar.push([k.etiket, typeof k.deger === 'number' ? csvDeger(k.deger, 'para') : k.deger]);
    satirlar.push([]);
  }
  for (const b of sonuc.bolumler) {
    satirlar.push([b.kisim ? `${b.kisim} · ${b.baslik}` : b.baslik]);
    satirlar.push(b.kolonlar.map((k) => k.baslik));
    for (const s of b.satirlar) satirlar.push(s.hucreler.map((d, i) => csvDeger(d, b.kolonlar[i]?.tip)));
    if (b.toplam) satirlar.push(b.toplam.map((d, i) => csvDeger(d, b.kolonlar[i]?.tip)));
    satirlar.push([]);
  }
  for (const n of sonuc.notlar ?? []) satirlar.push([`Not: ${n}`]);
  return satirlar.map((r) => r.map(kacis).join(';')).join('\r\n');
}

/** UTF-8 BOM ile indirir; Excel Türkçe karakterleri ve ";" ayırıcıyı doğru açar. */
export function csvIndir(dosyaAdi: string, icerik: string) {
  const blob = new Blob(['﻿', icerik], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = dosyaAdi;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
