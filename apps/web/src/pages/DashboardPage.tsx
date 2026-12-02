import { formatMoney } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';

// Örnek veriler: backend bağlandığında API'den gelecek.
const SUMMARY = [
  { label: 'Kasa + Banka', value: 0 },
  { label: 'Alacaklar', value: 0 },
  { label: 'Borçlar', value: 0 },
  { label: 'Bu Ay Satış', value: 0 },
];

export function DashboardPage() {
  return (
    <>
      <PageHeader title="Gösterge Paneli" description="Firmanızın finansal durumuna genel bakış" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {SUMMARY.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{formatMoney(s.value)}</p>
          </div>
        ))}
      </div>
      <p className="mt-8 text-sm text-slate-400">
        Bu sayfa iskelet aşamasındadır; içerik sayfa geliştirme adımında doldurulacak.
      </p>
    </>
  );
}
