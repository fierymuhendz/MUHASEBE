import { Link } from 'react-router-dom';

/** Logo + ürün adı. Tıklanınca ana ekrana döner. */
export function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 font-bold text-white shadow-md shadow-brand-600/30">
        M
      </span>
      <span className="text-lg font-semibold tracking-tight text-slate-900">Muhasebe</span>
    </Link>
  );
}
