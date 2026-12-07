import { useCallback, useEffect, useId, useRef, useState, type PointerEvent as IsaretciOlayi, type ReactNode } from 'react';
import { CloseIcon } from './icons';
import { useGeriTusu } from '@/lib/geriTusu';
import { dokunmatik } from '@/lib/cihaz';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  /** Başlığın solundaki renkli simge alanı. */
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
  /**
   * Formda kaydedilmemiş değişiklik varsa true verin: Esc, arka plana tıklama ve kapat (X) düğmesi
   * doğrudan kapatmak yerine önce onay ister.
   */
  kirli?: boolean;
}

/** Açık modallar (üstteki sonda): Esc ve Tab yalnızca en üsttekini etkiler. */
const modalYigini: symbol[] = [];
const ODAKLANABILIR = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

const WIDTH = { md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-5xl' };

/** Genel modal: mobilde alttan açılan tam genişlik sayfa, masaüstünde ortada kart. Esc ile kapanır; Tab modal içinde döner, kapanınca odak geri verilir. */
export function Modal({ open, onClose, title, subtitle, icon, children, footer, size = 'md', kirli = false }: Props) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [onay, setOnay] = useState(false);
  // onClose / kirli her render'da değişebilir; efekti (ve odaklamayı) tekrar tetiklememesi için ref'te tut.
  const closeRef = useRef(onClose);
  const kirliRef = useRef(kirli);
  const onayRef = useRef(false);
  useEffect(() => {
    closeRef.current = onClose;
    kirliRef.current = kirli;
    onayRef.current = onay;
  });

  /** Kapatma isteği (Esc, arka plan, X): kirliyse önce onay ister. */
  const kapatmayiDene = useCallback(() => {
    if (kirliRef.current) setOnay(true);
    else closeRef.current();
  }, []);

  // Telefonun geri tuşu da kapatma isteğidir: kirliyse önce soru, soru açıksa soruyu kapatır.
  useGeriTusu(open, () => {
    if (onayRef.current) {
      setOnay(false);
      return false;
    }
    if (kirliRef.current) {
      setOnay(true);
      return false;
    }
    closeRef.current();
  });

  // Mobilde başlık çubuğu aşağı sürüklenince pencere kapanır (alt sayfa davranışı).
  const surukle = useRef<{ y: number; dy: number } | null>(null);
  const [kayma, setKayma] = useState(0);
  const surukBasla = (e: IsaretciOlayi) => {
    if (e.pointerType === 'mouse' || window.matchMedia('(min-width: 640px)').matches) return;
    if ((e.target as HTMLElement).closest('button')) return;
    surukle.current = { y: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const surukHareket = (e: IsaretciOlayi) => {
    const s = surukle.current;
    if (!s) return;
    s.dy = Math.max(0, e.clientY - s.y);
    setKayma(s.dy);
  };
  const surukBitir = () => {
    const s = surukle.current;
    surukle.current = null;
    setKayma(0);
    if (s && s.dy > 90) kapatmayiDene();
  };

  useEffect(() => {
    if (!open) return;
    const kimlik = Symbol('modal');
    modalYigini.push(kimlik);
    const onceki = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (modalYigini[modalYigini.length - 1] !== kimlik) return;
      if (e.key === 'Escape') {
        if (onayRef.current) setOnay(false);
        else kapatmayiDene();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      // Odak tuzağı: Tab modalın içinde döner.
      const liste = Array.from(panel.current.querySelectorAll<HTMLElement>(ODAKLANABILIR)).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!liste.length) {
        e.preventDefault();
        return;
      }
      const ilk = liste[0]!;
      const son = liste[liste.length - 1]!;
      const aktif = document.activeElement;
      if (!panel.current.contains(aktif)) {
        e.preventDefault();
        ilk.focus();
      } else if (e.shiftKey && aktif === ilk) {
        e.preventDefault();
        son.focus();
      } else if (!e.shiftKey && aktif === son) {
        e.preventDefault();
        ilk.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Dokunmatikte ilk alana odaklanmak klavyeyi açıp pencerenin yarısını kapatır: yalnızca pencere odak alır.
    const ilkAlan = dokunmatik()
      ? null
      : panel.current?.querySelector<HTMLElement>('input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not([data-modal-close]):not(:disabled)');
    (ilkAlan ?? panel.current)?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      const i = modalYigini.indexOf(kimlik);
      if (i >= 0) modalYigini.splice(i, 1);
      // Kapanınca odağı modalı açan öğeye geri ver.
      if (onceki && document.contains(onceki)) onceki.focus({ preventScroll: true });
    };
  }, [open, kapatmayiDene]);

  useEffect(() => {
    if (!open) setOnay(false);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-(--z-modal) flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 touch-none bg-slate-900/40 backdrop-blur-[2px]" onClick={kapatmayiDene} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={kayma ? { transform: `translateY(${kayma}px)`, transition: 'none' } : undefined}
        className={`login-enter relative flex max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] w-full flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none transition-transform sm:max-h-[92dvh] sm:rounded-3xl sm:pb-0 ${WIDTH[size]}`}
      >
        <div
          className="relative flex touch-none items-start gap-3 border-b border-slate-100 px-5 pt-5 pb-4 sm:touch-auto sm:px-6 sm:pt-4"
          onPointerDown={surukBasla}
          onPointerMove={surukHareket}
          onPointerUp={surukBitir}
          onPointerCancel={surukBitir}
        >
          {/* Tutamaç: aşağı çekince kapanır (yalnızca mobil). */}
          <span aria-hidden className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-slate-200 sm:hidden" />
          {icon}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold tracking-tight text-slate-900">
              {title}
            </h2>
            {subtitle && <div className="mt-0.5 text-sm text-slate-500">{subtitle}</div>}
          </div>
          <button
            type="button"
            data-modal-close
            onClick={kapatmayiDene}
            aria-label="Kapat"
            className="-m-1 grid size-11 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:bg-slate-200 sm:m-0 sm:size-9"
          >
            <CloseIcon className="size-5" />
          </button>
        </div>
        <div className="flex-1 overscroll-contain overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {onay && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-slate-900/30 p-4" role="alertdialog" aria-modal="true" aria-label="Kaydedilmemiş değişiklikler">
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
              <p className="text-sm font-semibold text-slate-900">Kaydedilmemiş değişiklikler kaybolacak. Kapatılsın mı?</p>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" autoFocus onClick={() => setOnay(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  Düzenlemeye dön
                </button>
                <button type="button" onClick={() => closeRef.current()} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">
                  Değişiklikleri at ve kapat
                </button>
              </div>
            </div>
          </div>
        )}
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 sm:px-6">{footer}</div>}
      </div>
    </div>
  );
}
