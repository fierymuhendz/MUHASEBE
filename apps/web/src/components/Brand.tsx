import { Link } from 'react-router-dom';

/** Logo + ürün adı. Tıklanınca ana ekrana döner. */
export function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25">
      {/* Uygulama simgesiyle aynı logo (public/icons, scripts/pwa-gorseller.mjs). */}
      <img src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="" className="size-9 rounded-xl shadow-md shadow-brand-600/30" />
      <span className="text-lg font-semibold tracking-tight text-slate-900">Muhasebe</span>
    </Link>
  );
}
