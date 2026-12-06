/**
 * Uygulamanın tek kısa bildirim (toast) sistemi.
 *
 * `bildir('Kaydedildi')` her yerden çağrılabilir (React bağlamı gerekmez). Bildirimler alt ortada üst üste dizilir,
 * mobilde alt sekme çubuğunun ve toplu işlem çubuğunun üstünde durur (`.alt-katman`, `index.css`).
 * `<BildirimAlani />` uygulamada bir kez çizilir (`main.tsx`).
 */
import { useSyncExternalStore } from 'react';
import { CheckIcon, CloseIcon, InfoIcon } from '@/components/icons';

type Tur = 'basari' | 'bilgi' | 'hata';
interface Kayit {
  id: number;
  mesaj: string;
  tur: Tur;
  eylem?: { etiket: string; fn: () => void };
}

let kayitlar: Kayit[] = [];
let sayac = 0;
const dinleyiciler = new Set<() => void>();
const yay = () => dinleyiciler.forEach((d) => d());

export function bildirimiKapat(id: number) {
  kayitlar = kayitlar.filter((k) => k.id !== id);
  yay();
}

/** Kısa bildirim gösterir; kimliğini döner. Eylemli bildirimler (ör. "Geri al") daha uzun kalır. */
export function bildir(mesaj: string, s: { tur?: Tur; eylem?: Kayit['eylem']; sure?: number } = {}): number {
  const id = ++sayac;
  // Aynı anda en fazla 3 bildirim; eskisi düşer.
  // Aynı metin tekrar gelirse eskisi düşer; eylemli olanlar (ör. iki ayrı "Geri al") ayrı kalır.
  kayitlar = [...kayitlar.filter((k) => k.eylem || s.eylem || k.mesaj !== mesaj), { id, mesaj, tur: s.tur ?? 'basari', eylem: s.eylem }].slice(-3);
  yay();
  window.setTimeout(() => bildirimiKapat(id), s.sure ?? (s.eylem ? 6000 : s.tur === 'hata' ? 6000 : 3500));
  return id;
}

function abone(d: () => void) {
  dinleyiciler.add(d);
  return () => dinleyiciler.delete(d);
}

const SIMGE: Record<Tur, string> = { basari: 'bg-emerald-500', bilgi: 'bg-brand-500', hata: 'bg-rose-500' };

export function BildirimAlani() {
  const liste = useSyncExternalStore(abone, () => kayitlar);
  // Canlı bölge her zaman çizilir: ekran okuyucu ilk bildirimi de okusun.
  return (
    <div aria-live="polite" className="alt-katman pointer-events-none fixed inset-x-3 z-(--z-toast) flex flex-col items-center gap-2 print:hidden">
      {liste.map((k) => (
        <div
          key={k.id}
          role={k.tur === 'hata' ? 'alert' : 'status'}
          className="login-enter pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl bg-slate-900 py-2 pr-2 pl-3 text-sm font-medium text-white shadow-xl"
        >
          <span className={`grid size-5 shrink-0 place-items-center rounded-full ${SIMGE[k.tur]}`}>
            {k.tur === 'basari' ? <CheckIcon className="size-3.5" /> : k.tur === 'hata' ? <span className="text-xs font-bold">!</span> : <InfoIcon className="size-3.5" />}
          </span>
          <span className="min-w-0 flex-1 py-1">{k.mesaj}</span>
          {k.eylem && (
            <button
              type="button"
              onClick={() => {
                bildirimiKapat(k.id);
                k.eylem!.fn();
              }}
              className="dokunma-serbest shrink-0 rounded-xl px-2.5 py-1.5 font-semibold text-brand-300 hover:bg-white/10"
            >
              {k.eylem.etiket}
            </button>
          )}
          <button type="button" onClick={() => bildirimiKapat(k.id)} aria-label="Kapat" className="dokunma-serbest dokunma-genis grid size-7 shrink-0 place-items-center rounded-xl text-slate-400 hover:text-white">
            <CloseIcon className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
