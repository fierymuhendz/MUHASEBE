/*
 * Türkçe tarih alanı: her tarayıcı dilinde gg.aa.yyyy yazılır ve gösterilir; değer ISO (YYYY-MM-DD) olarak döner.
 * Yerel <input type="date"> tarayıcı İngilizce olunca mm/dd/yyyy gösterdiği için onun yerine kullanılır.
 * Takvim düğmesi tarayıcının takvimini açar (gizli yerel alan üzerinden).
 * `onChange` imzası yerel alanla uyumludur: `(e) => setTarih(e.target.value)` aynen çalışır.
 */
import { useEffect, useRef, useState } from 'react';
import { CalendarIcon } from '@/components/icons';

interface Props {
  id?: string;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  'aria-label'?: string;
}

const isoGoster = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
};

/** "6.12.2026", "06122026", "6/12/26" gibi girişleri ISO'ya çevirir; geçersizse null. */
export function tarihCoz(metin: string, varsayilanYil = new Date().getFullYear()): string | null {
  const t = metin.trim();
  if (!t) return '';
  let g: number, a: number, y: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t); // yapıştırılan ISO tarih
  const parca = t.split(/[.\-/\s]+/).filter(Boolean);
  if (iso) {
    y = Number(iso[1]);
    a = Number(iso[2]);
    g = Number(iso[3]);
  } else if (parca.length >= 2) {
    g = Number(parca[0]);
    a = Number(parca[1]);
    y = parca[2] ? Number(parca[2]) : varsayilanYil;
  } else if (/^(\d{6}|\d{8})$/.test(t)) {
    g = Number(t.slice(0, 2));
    a = Number(t.slice(2, 4));
    y = Number(t.slice(4));
  } else if (/^\d{4}$/.test(t)) {
    g = Number(t.slice(0, 2));
    a = Number(t.slice(2, 4));
    y = varsayilanYil;
  } else return null;
  if (y < 100) y += 2000;
  if (!Number.isInteger(g) || !Number.isInteger(a) || !Number.isInteger(y) || y < 1900 || y > 2100) return null;
  const d = new Date(y, a - 1, g);
  if (d.getFullYear() !== y || d.getMonth() !== a - 1 || d.getDate() !== g) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${y}-${p(a)}-${p(g)}`;
}

export function TarihInput({ id, value, onChange, min, max, className = '', disabled, required, 'aria-label': ariaLabel }: Props) {
  const [metin, setMetin] = useState(isoGoster(value));
  const [hata, setHata] = useState(false);
  const yerel = useRef<HTMLInputElement>(null);
  const odakta = useRef(false);

  // Dışarıdan gelen değer değişince (odakta değilken) metni güncelle.
  useEffect(() => {
    if (!odakta.current) {
      setMetin(isoGoster(value));
      setHata(false);
    }
  }, [value]);

  const varsayilanYil = Number((min ?? max ?? value)?.slice(0, 4)) || new Date().getFullYear();

  /** `geriAl`: geçersiz metin alandan çıkınca son geçerli tarihe döner (ekranda yanlış tarih kalmasın). */
  const uygula = (m: string, geriAl = false) => {
    const iso = tarihCoz(m, varsayilanYil);
    if (iso === null || (iso && ((min && iso < min) || (max && iso > max)))) {
      if (geriAl) {
        setMetin(isoGoster(value));
        setHata(false);
      } else setHata(true);
      return;
    }
    setHata(false);
    if (iso !== value) onChange({ target: { value: iso } });
    setMetin(isoGoster(iso));
  };

  const takvimiAc = () => {
    const el = yerel.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };

  // Genişlik sınıfları (w-36 gibi) kapsayıcıya taşınır; alanın kendisi kapsayıcıyı doldurur.
  const tumGenislik = className.split(/\s+/).filter((c) => /^(sm:|md:|lg:)?w-/.test(c));
  // inputClass'taki w-full, çağıranın verdiği daha özel temel genişliği (w-36 gibi) ezmesin; yalnızca
  // kırılımlı genişlik verildiyse (`w-full sm:w-36`: telefonda tam, genişte 36) w-full kalır.
  const ozelTemel = tumGenislik.some((c) => /^w-/.test(c) && c !== 'w-full');
  const genislik = [...new Set(ozelTemel ? tumGenislik.filter((c) => c !== 'w-full') : tumGenislik)];
  const alanSinifi = className
    .split(/\s+/)
    .filter((c) => !tumGenislik.includes(c))
    .join(' ');

  return (
    <div className={`relative min-w-0 shrink-0 ${genislik.length ? genislik.join(' ') : 'w-full'}`}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="gg.aa.yyyy"
        aria-label={ariaLabel}
        aria-invalid={hata || undefined}
        title={hata ? `Geçersiz tarih: gg.aa.yyyy yazın${min && max ? ` (${isoGoster(min)} – ${isoGoster(max)})` : ''}` : 'gg.aa.yyyy · Alt+↓ takvim'}
        required={required}
        disabled={disabled}
        className={`${alanSinifi} w-full pr-9 tabular-nums ${hata ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : ''}`}
        value={metin}
        onFocus={() => (odakta.current = true)}
        onChange={(e) => {
          const v = e.target.value.replace(/[^\d./-]/g, '').slice(0, 10);
          setMetin(v);
          setHata(false);
          // Tam yazılınca hemen uygula (liste filtreleri anında güncellensin).
          if (/^\d{1,2}[./-]\d{1,2}[./-]\d{4}$/.test(v) || /^\d{8}$/.test(v)) {
            const iso = tarihCoz(v, varsayilanYil);
            if (iso && !(min && iso < min) && !(max && iso > max) && iso !== value) onChange({ target: { value: iso } });
          }
        }}
        onBlur={() => {
          odakta.current = false;
          uygula(metin, true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') uygula(metin);
          if (e.key === 'ArrowDown' && e.altKey) {
            e.preventDefault();
            takvimiAc();
          }
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={takvimiAc}
        aria-label="Takvimi aç"
        className="absolute inset-y-0 right-0 grid w-9 place-items-center rounded-r-xl text-slate-400 hover:text-slate-600 disabled:opacity-50"
      >
        <CalendarIcon className="size-4" />
      </button>
      <input
        ref={yerel}
        type="date"
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute right-0 bottom-0 h-px w-px opacity-0"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          setHata(false);
          setMetin(isoGoster(e.target.value));
          onChange({ target: { value: e.target.value } });
        }}
      />
    </div>
  );
}
