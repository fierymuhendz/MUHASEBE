/* Toplu işlem: seçilen carilerin türünü değiştirme penceresi. */
import { useMemo, useState } from 'react';
import type { CariKart, CariTur } from '@muhasebe/shared';
import { Modal } from '@/components/Modal';
import { Button } from '@/components/form';
import { UsersIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { useCariTurleri } from '@/data/cariTurleri';
import { turStili } from '../cariUi';

interface Props {
  open: boolean;
  onClose: () => void;
  cariler: CariKart[];
  /** Kayıttan sonra değişen kart sayısıyla çağrılır. */
  onSaved: (degisen: number, tur: CariTur) => void;
}

export function TopluTurModal(props: Props) {
  // Pencere her açılışta temiz başlasın diye içerik ayrı bileşende.
  return props.open ? <Icerik {...props} /> : null;
}

function Icerik({ onClose, cariler, onSaved }: Props) {
  const store = useCariStore();
  const { aktifler, etiket } = useCariTurleri();
  const [tur, setTur] = useState<CariTur | null>(null);
  const [hata, setHata] = useState<string | null>(null);

  // Seçilenlerin şu anki türleri.
  const mevcut = useMemo(() => {
    const m = new Map<CariTur, number>();
    for (const c of cariler) m.set(c.tur, (m.get(c.tur) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [cariler]);

  const degisecek = tur ? cariler.filter((c) => c.tur !== tur).length : 0;

  function kaydet() {
    if (!tur) return setHata('Yeni cari türünü seçin.');
    try {
      const n = store.cariTurDegistir(
        cariler.map((c) => c.id),
        tur,
      );
      onSaved(n, tur);
      onClose();
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Kaydedilemedi.');
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Cari türünü değiştir"
      subtitle={`${cariler.length} cari seçildi`}
      icon={<UsersIcon className="size-5" />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={kaydet} disabled={!tur || !degisecek}>
            {tur && degisecek ? `${degisecek} kartı güncelle` : 'Güncelle'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-500">Seçilenlerin şu anki türü</p>
          <div className="flex flex-wrap gap-1.5">
            {mevcut.map(([t, n]) => (
              <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                <span className={`size-1.5 rounded-full ${turStili(t).dot}`} />
                {etiket(t)}
                <span className="text-slate-400 tabular-nums">{n}</span>
              </span>
            ))}
          </div>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-slate-500">Yeni tür</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {aktifler.map((t) => {
              const secili = tur === t.kod;
              return (
                <label
                  key={t.kod}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${
                    secili ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="toplu-tur"
                    className="size-4 accent-brand-600"
                    checked={secili}
                    onChange={() => {
                      setTur(t.kod);
                      setHata(null);
                    }}
                  />
                  <span className={`size-2 rounded-full ${turStili(t.kod).dot}`} />
                  <span className="font-medium text-slate-800">{t.ad}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {tur && (
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
            {degisecek
              ? `${degisecek} kartın türü "${etiket(tur)}" olacak.${cariler.length - degisecek ? ` ${cariler.length - degisecek} kart zaten bu türde.` : ''} Kart kodları ve hareketler değişmez.`
              : `Seçilen kartların hepsi zaten "${etiket(tur)}" türünde.`}
          </p>
        )}

        {hata && <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{hata}</p>}
      </div>
    </Modal>
  );
}
