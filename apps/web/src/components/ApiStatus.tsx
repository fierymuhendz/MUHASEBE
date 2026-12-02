import { useEffect, useState } from 'react';
import type { HealthResponse } from '@muhasebe/shared';
import { api } from '@/lib/api';
import { DEMO_MODU } from '@/lib/authArka';

/** Backend bağlantısını gösteren küçük rozet. Demo (statik) yayında "Demo modu" yazar. */
export function ApiStatus() {
  const [state, setState] = useState<'checking' | 'ok' | 'down' | 'demo'>(DEMO_MODU ? 'demo' : 'checking');

  useEffect(() => {
    if (DEMO_MODU) return;
    api<HealthResponse>('/health')
      .then(() => setState('ok'))
      .catch(() => setState('down'));
  }, []);

  const styles = {
    checking: 'bg-slate-100 text-slate-500',
    ok: 'bg-emerald-50 text-emerald-700',
    down: 'bg-rose-50 text-rose-700',
    demo: 'bg-amber-50 text-amber-700',
  }[state];
  const label = {
    checking: 'API kontrol ediliyor',
    ok: 'API bağlı',
    down: 'API erişilemiyor',
    demo: 'Demo modu',
  }[state];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${styles}`}
      title={state === 'demo' ? 'Sunucusuz demo: veriler yalnızca bu tarayıcıda tutulur' : undefined}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
