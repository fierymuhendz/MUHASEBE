import { MonitorIcon, MoonIcon, SunIcon } from '@/components/icons';
import { useTema, type TemaTercihi } from '@/lib/tema';

/** Üst çubuktaki açık/koyu tema düğmesi. */
export function TemaDugmesi() {
  const { koyu, temaSec } = useTema();
  const etiket = koyu ? 'Açık temaya geç' : 'Karanlık moda geç';
  return (
    <button
      type="button"
      onClick={() => temaSec(koyu ? 'acik' : 'koyu')}
      className="dokunma-serbest dokunma-genis grid size-9 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      title={etiket}
      aria-label={etiket}
    >
      {koyu ? <SunIcon className="size-5" /> : <MoonIcon className="size-5" />}
    </button>
  );
}

const SECENEKLER: { deger: TemaTercihi; etiket: string; aciklama: string; Icon: typeof SunIcon }[] = [
  { deger: 'acik', etiket: 'Açık', aciklama: 'Beyaz zemin', Icon: SunIcon },
  { deger: 'koyu', etiket: 'Karanlık', aciklama: 'Koyu zemin, göz yormaz', Icon: MoonIcon },
  { deger: 'sistem', etiket: 'Cihaza göre', aciklama: 'Bilgisayar/telefon ayarını izler', Icon: MonitorIcon },
];

/** Ayarlar sayfasındaki tema seçimi. */
export function TemaSecimi() {
  const { tercih, temaSec } = useTema();
  return (
    <div role="radiogroup" aria-label="Tema" className="mt-3 grid gap-2 sm:grid-cols-3">
      {SECENEKLER.map(({ deger, etiket, aciklama, Icon }) => {
        const secili = tercih === deger;
        return (
          <button
            key={deger}
            type="button"
            role="radio"
            aria-checked={secili}
            onClick={() => temaSec(deger)}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
              secili ? 'border-brand-500 bg-brand-50 ring-4 ring-brand-500/10' : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${secili ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
              <Icon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-medium ${secili ? 'text-brand-700' : 'text-slate-900'}`}>{etiket}</span>
              <span className="block text-xs text-slate-500">{aciklama}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
