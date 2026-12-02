/**
 * Çalışma yılı (dönem): girişten sonra seçilir, tüm kayıtlar bu yıla aittir.
 * İşlem tarihleri seçili yılın dışında olamaz; çek vadeleri ve fatura vade tarihleri bu kuralın dışındadır.
 * Seçim sekme oturumu boyunca saklanır (sessionStorage); her girişte yeniden sorulur.
 */
import { bugunISO } from '@/components/form';

const ANAHTAR = 'muhasebe.calismaYili';
let aktif: number | null = oku();

function oku(): number | null {
  try {
    const v = Number(sessionStorage.getItem(ANAHTAR));
    return Number.isInteger(v) && v > 1900 ? v : null;
  } catch {
    return null;
  }
}

export function aktifYil(): number | null {
  return aktif;
}

/** Seçili yılı ayarlar (null: seçim temizlenir, ör. yeni girişte). */
export function aktifYilAyarla(yil: number | null) {
  aktif = yil;
  try {
    if (yil) sessionStorage.setItem(ANAHTAR, String(yil));
    else sessionStorage.removeItem(ANAHTAR);
  } catch {
    /* gizli sekme vb. */
  }
}

/** Çalışma yılı içindeki varsayılan işlem tarihi: bugün yıl içindeyse bugün, değilse yılın son/ilk günü. */
export function islemTarihi(): string {
  const bugun = bugunISO();
  if (!aktif) return bugun;
  const y = Number(bugun.slice(0, 4));
  if (y === aktif) return bugun;
  return y > aktif ? `${aktif}-12-31` : `${aktif}-01-01`;
}

/** Tarih girişleri için `min` / `max` (seçili yıl). */
export function yilAraligi(): { min?: string; max?: string } {
  return aktif ? { min: `${aktif}-01-01`, max: `${aktif}-12-31` } : {};
}

/** Tarih seçili çalışma yılının dışındaysa hata mesajı; içindeyse null. */
export function yilDisiHatasi(tarih: string | undefined, yil = aktif): string | null {
  if (!yil || !tarih) return null;
  if (tarih.slice(0, 4) === String(yil)) return null;
  const [y, m, d] = tarih.split('-');
  return `${d}.${m}.${y} tarihi ${yil} çalışma yılının dışında. İşlem tarihi 01.01.${yil} – 31.12.${yil} arasında olmalı (çek ve fatura vadeleri hariç).`;
}
