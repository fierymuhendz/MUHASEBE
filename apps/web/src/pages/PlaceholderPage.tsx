import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import type { NavItem } from '@/navigation';

export function PlaceholderPage({ item }: { item: NavItem }) {
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
        <div className="text-4xl" aria-hidden>
          {item.icon}
        </div>
        <p className="mt-3 font-medium text-slate-700">Bu sayfa henüz geliştirilmedi</p>
        <p className="mt-1 text-sm text-slate-500">Yol haritasındaki sayfa adımlarında hazırlanacak.</p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-brand-600 hover:underline">
          ← Ana ekrana dön
        </Link>
      </div>
    </>
  );
}
