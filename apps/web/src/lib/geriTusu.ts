/**
 * Telefonun geri tuşu (ve tarayıcı geri hareketi) açık pencereyi / menüyü kapatsın, sayfadan çıkmasın.
 *
 * Katman açılınca geçmişe aynı adresli bir kayıt eklenir (`history.state.katmanlar` listesine kimliği yazılır).
 * Geri basılınca bu kayıt çıkar, `popstate` gelir ve listede kimliği kalmayan açık katmanlar kapatma isteğini
 * çalıştırır. İstek `false` dönerse (ör. "kaydedilmemiş değişiklikler" sorusu açıldı) kayıt yeniden eklenir.
 *
 * Katman başka yoldan kapanırsa (X, Kaydet) kendi kaydı en üstteyse geri alınır. En üstte değilse (katmandan bir
 * bağlantıyla sayfa değişti, ya da üstüne başka pencere açıldı) kayıt geçmişte kalır; geri tuşu böyle "ölü" bir
 * kayda gelince onu kendiliğinden atlar, kullanıcı boşa basmış olmaz.
 */
import { useEffect, useRef } from 'react';

type Durum = { katmanlar?: string[] } & Record<string, unknown>;
let sayac = 0;
/** Açık katmanlar ve kapatma istekleri (açılış sırasıyla). */
const canli = new Map<string, () => boolean | void>();
let dinleniyor = false;

function durum(): Durum {
  const s = window.history.state as unknown;
  return s && typeof s === 'object' ? (s as Durum) : {};
}

function ekle(id: string) {
  const s = durum();
  window.history.pushState({ ...s, katmanlar: [...(s.katmanlar ?? []).filter((k) => canli.has(k)), id] }, '');
}

/** Bizim başlattığımız geri hareketleri: bunların `popstate`'i kullanıcının basışı sayılmaz. */
let kendi = 0;
function geriAl() {
  kendi++;
  window.history.back();
}

function geriGeldi(e: PopStateEvent) {
  const liste = (e.state as Durum | null)?.katmanlar ?? [];
  // Bu kayıttaki en üst katman artık açık değilse ölü kayıttır: atla.
  const ust = liste[liste.length - 1];
  if (ust && !canli.has(ust)) {
    if (kendi > 0) kendi--;
    geriAl();
    return;
  }
  if (kendi > 0) {
    // Kendi geri almamız (ör. menü kapanırken üstüne pencere açıldı): açık katmanların kaydı eksikse geri koy.
    kendi--;
    for (const id of canli.keys()) if (!liste.includes(id)) ekle(id);
    return;
  }
  // Kullanıcı geri bastı: listede olmayan en son açılan katman kapanır (tek basış tek katman).
  for (const [id, kapat] of [...canli].reverse()) {
    if (liste.includes(id)) continue;
    if (kapat() === false) ekle(id);
    break;
  }
}

/** `acik` iken geri tuşu `kapat`ı çağırır. `kapat` false dönerse katman açık kalır. */
export function useGeriTusu(acik: boolean, kapat: () => boolean | void) {
  const kapatRef = useRef(kapat);
  useEffect(() => {
    kapatRef.current = kapat;
  });

  useEffect(() => {
    if (!acik) return;
    if (!dinleniyor) {
      window.addEventListener('popstate', geriGeldi);
      dinleniyor = true;
    }
    const id = `k${++sayac}`;
    canli.set(id, () => kapatRef.current());
    // Kayıt bir tur sonra eklenir: aynı anda adresi değiştiren yönlendirme (ör. `?yeni=` temizliği) önce bitsin,
    // katman kaydını ezmesin.
    const t = window.setTimeout(() => {
      if (canli.has(id)) ekle(id);
    }, 0);
    return () => {
      window.clearTimeout(t);
      canli.delete(id);
      // Kaydet sonrası yönlendirme gibi işler bitsin diye bir tur beklenir; kayıt hâlâ en üstteyse geri alınır.
      window.setTimeout(() => {
        const liste = durum().katmanlar ?? [];
        if (liste[liste.length - 1] === id) geriAl();
      }, 0);
    };
  }, [acik]);
}
