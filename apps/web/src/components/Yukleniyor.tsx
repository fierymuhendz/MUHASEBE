/** Uygulamanın tek yükleniyor göstergesi ve sayfa iskeleti. */

/** Dönen halka + metin. `tamEkran`: oturum/firma kontrolü gibi sayfa açılmadan önceki beklemeler. */
export function Yukleniyor({ metin = 'Yükleniyor…', tamEkran = false, className = '' }: { metin?: string; tamEkran?: boolean; className?: string }) {
  const icerik = (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-slate-500">
      <span aria-hidden className="size-4 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
      {metin}
    </span>
  );
  if (tamEkran) return <div className={`grid min-h-dvh place-items-center p-6 ${className}`}>{icerik}</div>;
  return <div className={`p-6 ${className}`}>{icerik}</div>;
}

/** Tembel yüklenen sayfa açılırken boş beyaz ekran yerine sayfanın kaba hatları (özet kartları + liste). */
export function SayfaIskeleti() {
  const kutu = 'animate-pulse rounded-2xl bg-slate-200/60';
  return (
    <div role="status" aria-label="Sayfa yükleniyor" className="space-y-4">
      <div className={`${kutu} h-10 w-40`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${kutu} h-20`} />
        ))}
      </div>
      <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`${kutu} h-12 rounded-xl`} />
        ))}
      </div>
    </div>
  );
}
