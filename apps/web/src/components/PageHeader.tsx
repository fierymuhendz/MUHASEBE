import type { ReactNode } from 'react';

interface Props {
  title: string;
  /** Artık ekranda gösterilmez (her sayfada yer kaplıyordu); başlığın üzerine gelince ipucu olarak görünür. */
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: Props) {
  return (
    <div className={`${actions ? 'mb-4' : 'mb-0'} flex flex-wrap items-center justify-between gap-3 lg:mb-5`}>
      <h1 className="sr-only text-2xl font-semibold tracking-tight text-slate-900 lg:not-sr-only" title={description}>
        {title}
      </h1>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
