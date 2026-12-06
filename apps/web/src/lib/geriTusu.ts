/**
 * Telefonun geri tuşu (ve tarayıcı geri hareketi) açık pencereyi / menüyü kapatsın, sayfadan çıkmasın.
 *
 * Katman açılınca geçmişe aynı adresli bir kayıt eklenir (`history.state.katmanlar` listesine kimliği yazılır).
 * Geri basılınca bu kayıt çıkar, `popstate` gelir ve katman kendi kapatma isteğini çalıştırır. Kapatma isteği
 * `false` dönerse (ör. "kaydedilmemiş değişiklikler" sorusu açıldı) kayıt yeniden eklenir; ikinci geri de soruya gelir.
 * Katman başka yoldan (X, Esc, Kaydet) kapanırsa kendi kaydı hâlâ en üstteyse geri alınır; bu arada sayfa
 * değiştiyse (ör. kaydettikten sonra başka sayfaya gidildiyse) dokunulmaz.
 */
import { useEffect, useRef } from 'react';

type Durum = { katmanlar?: string[] } & Record<string, unknown>;
let sayac = 0;

function durum(): Durum {
  const s = window.history.state as unknown;
  return s && typeof s === 'object' ? (s as Durum) : {};
}

function ekle(id: string) {
  const s = durum();
  window.history.pushState({ ...s, katmanlar: [...(s.katmanlar ?? []), id] }, '');
}

/** `acik` iken geri tuşu `kapat`ı çağırır. `kapat` false dönerse katman açık kalır. */
export function useGeriTusu(acik: boolean, kapat: () => boolean | void) {
  const kapatRef = useRef(kapat);
  useEffect(() => {
    kapatRef.current = kapat;
  });

  useEffect(() => {
    if (!acik) return;
    const id = `k${++sayac}`;
    ekle(id);
    const onPop = (e: PopStateEvent) => {
      const liste = (e.state as Durum | null)?.katmanlar ?? [];
      if (liste.includes(id)) return; // geri basma başka (üstteki) bir katmanı kapattı
      if (kapatRef.current() === false) ekle(id);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // Kaydet sonrası yönlendirme gibi işler bitsin diye bir tur beklenir; kayıt hâlâ en üstteyse geri alınır.
      window.setTimeout(() => {
        const liste = durum().katmanlar ?? [];
        if (liste[liste.length - 1] === id) window.history.back();
      }, 0);
    };
  }, [acik]);
}
