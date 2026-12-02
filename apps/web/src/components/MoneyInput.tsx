import { useEffect, useState } from 'react';
import { formatKurusInput, parseKurus } from '@muhasebe/shared';
import { inputClass } from './form';

interface Props {
  id?: string;
  /** Kuruş; boşsa null. */
  value: number | null;
  onChange: (kurus: number | null) => void;
  placeholder?: string;
  className?: string;
  allowNegative?: boolean;
  'aria-label'?: string;
}

/** Türkçe biçimli tutar girişi ("1.234,56"). Değeri kuruş (tam sayı) olarak verir. */
export function MoneyInput({ id, value, onChange, placeholder = '0,00', className = '', allowNegative = false, ...rest }: Props) {
  const [text, setText] = useState(value == null ? '' : formatKurusInput(value));
  const [focused, setFocused] = useState(false);

  // Dışarıdan değer değişirse (örn. form sıfırlama) metni güncelle.
  useEffect(() => {
    if (!focused) setText(value == null ? '' : formatKurusInput(value));
  }, [value, focused]);

  return (
    <div className="relative">
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        aria-label={rest['aria-label']}
        className={`${inputClass} pr-8 text-right tabular-nums ${className}`}
        placeholder={placeholder}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          const k = parseKurus(text);
          setText(k == null ? '' : formatKurusInput(k));
        }}
        onChange={(e) => {
          const t = e.target.value.replace(allowNegative ? /[^\d.,\s-]/g : /[^\d.,\s]/g, '');
          setText(t);
          onChange(parseKurus(t));
        }}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-xs text-slate-400">₺</span>
    </div>
  );
}
