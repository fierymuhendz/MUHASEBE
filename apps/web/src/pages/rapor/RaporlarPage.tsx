import { useMemo, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { inputClass } from '@/components/form';
import { ArrowRightIcon, BoxIcon, CashIcon, ChartIcon, ChequeIcon, InvoiceIcon, SearchIcon, UsersIcon } from '@/components/icons';
import { useCariStore } from '@/data/cariStore';
import { trLower } from '../cari/cariUi';
import { RAPOR_GRUP_ETIKET, type RaporGrup } from './raporModel';
import { yoneticiOzetiRaporu } from './raporlar/ozet';
import { GENEL_RAPOR_ID, RAPORLAR } from './raporTanim';
import { KpiIzgara, useRaporFiltre } from './raporUi';
import { islemTarihi } from '@/data/calismaYili';

const GRUP_STIL: Record<RaporGrup, { icon: ComponentType<{ className?: string }>; tone: string }> = {
  ozet: { icon: ChartIcon, tone: 'bg-brand-50 text-brand-600' },
  cari: { icon: UsersIcon, tone: 'bg-emerald-50 text-emerald-600' },
  nakit: { icon: CashIcon, tone: 'bg-amber-50 text-amber-600' },
  stok: { icon: BoxIcon, tone: 'bg-violet-50 text-violet-600' },
  fatura: { icon: InvoiceIcon, tone: 'bg-sky-50 text-sky-600' },
  cek: { icon: ChequeIcon, tone: 'bg-rose-50 text-rose-600' },
};

const GRUP_SIRASI: RaporGrup[] = ['ozet', 'cari', 'fatura', 'stok', 'nakit', 'cek'];

const ERTELENEN = [
  'Mizan, bilanço, resmi gelir tablosu',
  'Yevmiye defteri ve defter-i kebir',
  'Karşılaştırmalı dönem (geçen yıl / bütçe)',
  'Personel, bordro ve amortisman raporları',
  'Döviz ve kur farkı raporları',
  'Gerçek .xlsx / PDF dosyası ve zamanlanmış e-posta',
];

export function RaporlarPage() {
  const store = useCariStore();
  const { filtre } = useRaporFiltre();
  const [q, setQ] = useState('');
  const yil = islemTarihi().slice(0, 4);
  const ozet = useMemo(() => yoneticiOzetiRaporu(store, { ...filtre, bas: `${yil}-01-01`, bit: islemTarihi() }), [store, filtre, yil]);

  const ql = trLower(q.trim());
  const eslesen = RAPORLAR.filter((r) => r.id !== GENEL_RAPOR_ID && (!ql || trLower(`${r.baslik} ${r.aciklama}`).includes(ql)));
  const genel = RAPORLAR.find((r) => r.id === GENEL_RAPOR_ID)!;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Raporlar" description={`${RAPORLAR.length} rapor · tarih aralığı ve filtrelerle; her rapor yazdırılabilir ve Excel'e (CSV) aktarılabilir`} />

      <p className="mb-2 text-xs font-medium text-slate-500">{yil} yılı başından bugüne</p>
      <KpiIzgara kpiler={(ozet.kpiler ?? []).slice(0, 4)} />

      <div className="mb-6 grid gap-3 lg:grid-cols-3">
        <Link
          to={`/raporlar/${genel.id}`}
          className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 p-5 text-white shadow-sm shadow-brand-600/20 lg:col-span-2"
        >
          <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-white/10 blur-2xl" />
          <p className="text-xs font-medium tracking-wide text-white/70 uppercase">Hepsi bir arada</p>
          <h2 className="mt-1 text-xl font-semibold">{genel.baslik}</h2>
          <p className="mt-1 max-w-xl text-sm text-white/80">{genel.aciklama}</p>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-sm font-medium transition group-hover:bg-white/25">
            Raporu aç <ArrowRightIcon className="size-4" />
          </span>
        </Link>
        <Link to="/raporlar/yonetici-ozeti" className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-brand-200 hover:shadow-md">
          <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">Tek sayfa</p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">Yönetici özeti</h2>
          <p className="mt-1 text-sm text-slate-500">Satış, kâr, nakit, alacak, çek, KDV ve stok göstergeleri; dikkat gerektiren kalemler.</p>
          <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700">
            Aç <ArrowRightIcon className="size-4 transition group-hover:translate-x-0.5" />
          </span>
        </Link>
      </div>

      <div className="relative mb-4 max-w-md">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
        <input type="search" className={`${inputClass} pl-9`} placeholder="Rapor ara (ör. KDV, ekstre, envanter)" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {GRUP_SIRASI.map((g) => {
          const list = eslesen.filter((r) => r.grup === g);
          if (!list.length) return null;
          const { icon: Icon, tone } = GRUP_STIL[g];
          return (
            <section key={g} className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
              <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
                  <Icon className="size-[18px]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-slate-900">{RAPOR_GRUP_ETIKET[g].baslik}</h2>
                  <p className="truncate text-xs text-slate-500">{RAPOR_GRUP_ETIKET[g].aciklama}</p>
                </div>
              </header>
              <ul className="divide-y divide-slate-100">
                {list.map((r) => (
                  <li key={r.id}>
                    <Link to={`/raporlar/${r.id}`} className="group flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800 group-hover:text-brand-700">{r.baslik}</p>
                        <p className="truncate text-xs text-slate-500">{r.aciklama}</p>
                      </div>
                      <ArrowRightIcon className="size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {eslesen.length === 0 && <p className="text-sm text-slate-500">“{q}” ile eşleşen rapor yok.</p>}
      </div>

      <aside className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-600">
        <p className="font-medium text-slate-800">Sonraki aşamada</p>
        <p className="mt-0.5 text-xs text-slate-500">Bu raporlar yevmiye (çift taraflı kayıt) modülü ve backend ile gelecek; şimdiki raporlar belge ve hareket verisinden hesaplanır.</p>
        <ul className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {ERTELENEN.map((e) => (
            <li key={e} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-slate-300" />
              {e}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
