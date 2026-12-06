/* Ortak form parçaları: etiketli alan, giriş/seçim sınıfları, düğmeler. */
import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { CheckIcon } from './icons';

export const inputClass =
  'block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 disabled:bg-slate-50 disabled:text-slate-500';

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | false;
  required?: boolean;
  className?: string;
  /** Alanı oluşturan fonksiyon; verilen id'yi input'a bağlayın. */
  children: (id: string) => ReactNode;
}

export function Field({ label, hint, error, required, className = '', children }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-slate-600">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {children(id)}
      {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white shadow-sm shadow-brand-600/20 hover:bg-brand-700 disabled:bg-slate-300 disabled:shadow-none',
  secondary: 'border border-slate-200 bg-white text-slate-700 shadow-xs hover:bg-slate-50 disabled:text-slate-400',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
};

export function Button({ variant = 'primary', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25 disabled:cursor-not-allowed ${VARIANT[variant]} ${className}`}
    />
  );
}

/** Bugünün tarihi ISO (YYYY-MM-DD), yerel saatle. */
export function bugunISO(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** ISO tarihe gün ekler. */
export function gunEkle(iso: string, gun: number) {
  const [y, m, d] = iso.split('-').map(Number);
  return bugunISO(new Date(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + gun));
}

/** ISO tarihi gg.aa.yyyy biçiminde gösterir. */
export function formatTarih(iso: string | undefined) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/** Seçim listelerinde (cari, çek, kasa seçimi) satırın sağındaki yuvarlak işaret: seçiliyse dolu + tik. */
export function SecimNoktasi({ secili }: { secili: boolean }) {
  return (
    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full ${secili ? 'bg-brand-600 text-white' : 'ring-1 ring-slate-300'}`}>
      {secili && <CheckIcon className="size-3.5" />}
    </span>
  );
}
