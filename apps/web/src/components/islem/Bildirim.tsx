import { useEffect } from 'react';
import { CheckIcon } from '@/components/icons';

/** Alt ortada kısa süre görünen başarı bildirimi; `mesaj` doluysa 3,5 sn sonra `onKapat` çağrılır. */
export function Bildirim({ mesaj, onKapat }: { mesaj: string | null; onKapat: () => void }) {
  useEffect(() => {
    if (!mesaj) return;
    const t = setTimeout(onKapat, 3500);
    return () => clearTimeout(t);
  }, [mesaj, onKapat]);
  if (!mesaj) return null;
  return (
    <div role="status" className="login-enter fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 lg:bottom-5 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl">
      <span className="grid size-5 place-items-center rounded-full bg-emerald-500">
        <CheckIcon className="size-3.5" />
      </span>
      {mesaj}
    </div>
  );
}
