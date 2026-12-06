/** Detay sayfalarında işlemin belgeleri: küçük önizlemeler + ekle / görüntüle / sil. */
import { BELGE_TURU_ETIKET, formatBoyut } from '@muhasebe/shared';
import { useCariStore } from '@/data/cariStore';
import { useSilme } from '@/components/silme/SilmeProvider';
import { PaperclipIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { KucukResim } from './belgeAlani';

export function BelgelerKarti({ islemId }: { islemId: string }) {
  const store = useCariStore();
  const { belgeleriAc } = useSilme();
  const belgeler = store.belgelerOf(islemId);
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm print:hidden">
      <div className="mb-3 flex items-center gap-2">
        <PaperclipIcon className="size-4 text-slate-400" />
        <h2 className="flex-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Belgeler</h2>
        {belgeler.length > 0 && (
          <button type="button" onClick={() => belgeleriAc(islemId, 'sil')} aria-label="Belge sil" title="Belge sil" className="dokunma-serbest dokunma-genis grid size-7 place-items-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600">
            <TrashIcon className="size-4" />
          </button>
        )}
        <button type="button" onClick={() => belgeleriAc(islemId, 'ekle')} className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
          <PlusIcon className="size-3.5" />
          Ekle
        </button>
      </div>
      {belgeler.length ? (
        <ul className="space-y-2">
          {belgeler.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => belgeleriAc(islemId, 'goruntule')} className="-m-1 flex w-full items-center gap-3 rounded-xl p-1 text-left hover:bg-slate-50">
                <KucukResim mime={b.mime} kaynak={{ belge: b }} className="size-10" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-800">{b.ad}</span>
                  <span className="block text-xs text-slate-500">
                    {BELGE_TURU_ETIKET[b.tur]} · {formatBoyut(b.boyut)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">Fatura veya irsaliye görüntüsü eklenmemiş.</p>
      )}
    </section>
  );
}
