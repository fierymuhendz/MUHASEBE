/* İşlem formlarında ortak parçalar. */
import { CARI_ISLEM_YON, formatMoney, type CariIslemTuru, type CariKart } from '@muhasebe/shared';
import { useCariStore } from '@/data/cariStore';
import { Bakiye, cariAdi } from '../cariUi';

export interface IslemFormProps {
  cari: CariKart;
  onClose: () => void;
  /** Kayıt sonrası kullanıcıya gösterilecek mesaj. */
  onSaved: (mesaj: string) => void;
}

/** İşlemin cari bakiyesine etkisini gösteren kutu. */
export function BakiyeEtkisi({ cari, tur, tutar }: { cari: CariKart; tur: CariIslemTuru; tutar: number | null }) {
  const store = useCariStore();
  const mevcut = store.hareketlerOf(cari.id).reduce((t, h) => t + h.borc - h.alacak, 0);
  const yon = CARI_ISLEM_YON[tur];
  const yeni = mevcut + (yon === 'borc' ? 1 : -1) * (tutar ?? 0);
  return (
    <div className="grid grid-cols-3 divide-x divide-slate-200/70 rounded-2xl bg-slate-50 text-center ring-1 ring-slate-200/70 ring-inset">
      <div className="px-2 py-3">
        <p className="text-[11px] font-medium text-slate-500">Mevcut bakiye</p>
        <p className="mt-0.5 text-sm font-semibold">
          <Bakiye kurus={mevcut} />
        </p>
      </div>
      <div className="px-2 py-3">
        <p className="text-[11px] font-medium text-slate-500">{yon === 'borc' ? 'Cari borçlanır' : 'Cari alacaklanır'}</p>
        <p className={`mt-0.5 text-sm font-semibold tabular-nums ${yon === 'borc' ? 'text-emerald-700' : 'text-rose-700'}`}>
          {yon === 'borc' ? '+' : '−'} {formatMoney(tutar ?? 0)}
        </p>
      </div>
      <div className="px-2 py-3">
        <p className="text-[11px] font-medium text-slate-500">İşlem sonrası</p>
        <p className="mt-0.5 text-sm font-semibold">
          <Bakiye kurus={yeni} />
        </p>
      </div>
      <p className="sr-only">{cariAdi(cari)}</p>
    </div>
  );
}

/** Basit segment seçici. */
export function Segment<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex w-full rounded-xl bg-slate-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-lg px-2 py-1.5 text-sm font-medium transition ${value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
