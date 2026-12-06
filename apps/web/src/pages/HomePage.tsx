import { Link } from 'react-router-dom';
import { CARI_ISLEM_ETIKET, KASA_ISLEM_ETIKET, BANKA_ISLEM_ETIKET, formatMoney } from '@muhasebe/shared';
import { ArrowDownLeftIcon, ArrowRightIcon, ArrowUpRightIcon, BankIcon, CashIcon } from '@/components/icons';
import { SUMMARY, type SummaryFigure } from '@/data/sampleData';
import { BOS_VERI, useCariStore } from '@/data/cariStore';
import { MAIN_MODULES, type NavIcon } from '@/navigation';
import { DevirDugmesi } from '@/components/devir/DevirModal';
import { HizliIslemDugmeleri } from '@/components/HizliIslemler';
import { bugunISO, formatTarih } from '@/components/form';
import { acikMi, KalanGun, gunFarki } from '@/pages/cek/cekUi';
import { cariAdi } from '@/pages/cari/cariUi';

/* ------------------------------------------------------------------ */
/* Özet şeridi                                                          */
/* ------------------------------------------------------------------ */

const SUMMARY_ICON: Record<SummaryFigure['key'], { icon: NavIcon; to: string }> = {
  kasa: { icon: CashIcon, to: '/kasa' },
  banka: { icon: BankIcon, to: '/banka' },
  alacak: { icon: ArrowDownLeftIcon, to: '/cari' },
  borc: { icon: ArrowUpRightIcon, to: '/cari' },
};

function SummaryStrip() {
  const store = useCariStore();
  const kasalar = store.kasalar.filter((k) => k.aktif);
  const bankalar = store.bankaHesaplari.filter((b) => b.aktif);
  const cariBakiye = new Map<string, number>();
  for (const h of store.hareketler) cariBakiye.set(h.cariId, (cariBakiye.get(h.cariId) ?? 0) + h.borc - h.alacak);
  const bakiyeler = [...cariBakiye.values()];
  const alacaklar = bakiyeler.filter((b) => b > 0);
  const borclar = bakiyeler.filter((b) => b < 0);
  const deger: Record<SummaryFigure['key'], { value: number; hint: string }> = {
    kasa: { value: kasalar.reduce((t, k) => t + store.kasaBakiyesi(k.id), 0), hint: `${kasalar.length} kasa` },
    banka: { value: bankalar.reduce((t, b) => t + store.bankaBakiyesi(b.id), 0), hint: `${bankalar.length} hesap` },
    alacak: { value: alacaklar.reduce((t, b) => t + b, 0), hint: `${alacaklar.length} cari` },
    borc: { value: borclar.reduce((t, b) => t - b, 0), hint: `${borclar.length} cari` },
  };
  const ozet = SUMMARY.map((s) => ({ ...s, ...deger[s.key] }));
  return (
    <section aria-label="Özet bakiyeler" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {ozet.map((s) => {
        const { icon: Icon, to } = SUMMARY_ICON[s.key];
        return (
          <Link key={s.key} to={to} className="group rounded-xl border border-slate-200 bg-white p-3.5 hover:border-slate-300 sm:p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Icon className="size-4 text-slate-400" />
              <span className="truncate">{s.label}</span>
            </div>
            <p className="mt-1.5 truncate text-lg font-semibold text-slate-900 tabular-nums sm:text-xl">{formatMoney(s.value)}</p>
            <p className="mt-0.5 text-xs text-slate-400">{s.hint}</p>
          </Link>
        );
      })}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Yaklaşan / geciken vadeler                                           */
/* ------------------------------------------------------------------ */

interface VadeSatiri {
  key: string;
  vade: string;
  baslik: string;
  alt: string;
  tutar: number;
  yon: 'tahsil' | 'odeme';
  to: string;
}

function Vadeler() {
  const store = useCariStore();
  const bugun = bugunISO();
  const satirlar: VadeSatiri[] = [];
  for (const c of store.cekler) {
    if (!acikMi(c) || gunFarki(bugun, c.vadeTarihi) > 14) continue;
    const tahsil = c.durum === 'portfoy';
    const cari = store.cariById(tahsil ? c.alinanCariId : c.verilenCariId);
    satirlar.push({
      key: `cek-${c.id}`,
      vade: c.vadeTarihi,
      baslik: `Çek · ${c.banka} No ${c.cekNo}`,
      alt: cari ? cariAdi(cari) : c.kesideci,
      tutar: c.tutar,
      yon: tahsil ? 'tahsil' : 'odeme',
      to: tahsil ? '/cek?sekme=tahsil' : '/cek?sekme=odenecek',
    });
  }
  for (const t of store.faturaTakip(bugun)) {
    if (t.kalan <= 0 || !t.fatura.vadeTarihi || t.durum === 'acik-hesap' || gunFarki(bugun, t.fatura.vadeTarihi) > 14) continue;
    const cari = store.cariById(t.fatura.cariId);
    satirlar.push({
      key: `fat-${t.fatura.id}`,
      vade: t.fatura.vadeTarihi,
      baslik: `Fatura · ${t.fatura.belgeNo}`,
      alt: cari ? cariAdi(cari) : '',
      tutar: t.kalan,
      yon: t.yon,
      to: `/cari/vade-takibi?liste=${t.durum === 'vadesi-gelen' ? 'gelen' : 'gelmeyen'}&yon=${t.yon}`,
    });
  }
  satirlar.sort((a, b) => a.vade.localeCompare(b.vade));

  return (
    <Panel baslik="Yaklaşan ve geciken vadeler" alt="Önümüzdeki 14 gün ve vadesi geçenler" link={{ to: '/cari/vade-takibi', etiket: 'Vade takibi' }}>
      {satirlar.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-slate-500">Yaklaşan ya da geciken vade yok.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {satirlar.slice(0, 8).map((s) => (
            <li key={s.key}>
              <Link to={s.to} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                <div className="w-24 shrink-0">
                  <p className="text-sm text-slate-700 tabular-nums">{formatTarih(s.vade)}</p>
                  <KalanGun vade={s.vade} bugun={bugun} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{s.alt || s.baslik}</p>
                  <p className="truncate text-xs text-slate-500">{s.baslik}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(s.tutar)}</p>
                  <p className="text-xs text-slate-500">{s.yon === 'tahsil' ? 'Tahsil edilecek' : 'Ödenecek'}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Son işlemler                                                         */
/* ------------------------------------------------------------------ */

function SonIslemler() {
  const store = useCariStore();
  const gorulen = new Set<string>();
  const satirlar: { key: string; tarih: string; tur: string; aciklama: string; tutar: number; giris: boolean; to: string }[] = [];
  for (const h of store.hareketler) {
    if (gorulen.has(h.islemId)) continue;
    gorulen.add(h.islemId);
    const cari = store.cariById(h.cariId);
    satirlar.push({
      key: h.id,
      tarih: h.tarih,
      tur: CARI_ISLEM_ETIKET[h.islemTuru],
      aciklama: [cari ? cariAdi(cari) : '', h.belgeNo].filter(Boolean).join(' · '),
      tutar: h.borc || h.alacak,
      giris: h.alacak > 0,
      to: `/cari/${h.cariId}`,
    });
  }
  for (const h of store.kasaHareketleri) {
    if (gorulen.has(h.islemId)) continue;
    gorulen.add(h.islemId);
    satirlar.push({ key: h.id, tarih: h.tarih, tur: KASA_ISLEM_ETIKET[h.islemTuru], aciklama: [h.aciklama, h.belgeNo].filter(Boolean).join(' · '), tutar: h.giris || h.cikis, giris: h.giris > 0, to: '/kasa' });
  }
  for (const h of store.bankaHareketleri) {
    if (gorulen.has(h.islemId)) continue;
    gorulen.add(h.islemId);
    satirlar.push({ key: h.id, tarih: h.tarih, tur: BANKA_ISLEM_ETIKET[h.islemTuru], aciklama: [h.aciklama, h.belgeNo].filter(Boolean).join(' · '), tutar: h.giris || h.cikis, giris: h.giris > 0, to: '/banka' });
  }
  satirlar.sort((a, b) => b.tarih.localeCompare(a.tarih));

  return (
    <Panel baslik="Son işlemler" alt="Cari, kasa ve banka">
      {satirlar.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-slate-500">Henüz işlem yok.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {satirlar.slice(0, 8).map((s) => (
            <li key={s.key}>
              <Link to={s.to} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                <p className="w-24 shrink-0 text-sm text-slate-500 tabular-nums">{formatTarih(s.tarih)}</p>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{s.tur}</p>
                  <p className="truncate text-xs text-slate-500">{s.aciklama}</p>
                </div>
                <p className={`shrink-0 text-sm font-semibold tabular-nums ${s.giris ? 'text-emerald-700' : 'text-slate-900'}`}>
                  {s.giris ? '+' : '−'}
                  {formatMoney(s.tutar)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Panel({ baslik, alt, link, children }: { baslik: string; alt?: string; link?: { to: string; etiket: string }; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">{baslik}</h2>
          {alt && <p className="text-xs text-slate-500">{alt}</p>}
        </div>
        {link && (
          <Link to={link.to} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            {link.etiket}
            <ArrowRightIcon className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Modüller (kompakt)                                                    */
/* ------------------------------------------------------------------ */

function Moduller() {
  const store = useCariStore();
  const stoklu = store.stoklar.filter((x) => x.tur !== 'hizmet');
  const kritik = stoklu.filter((x) => store.stokKritik(x.id)).length;
  const portfoy = store.cekler.filter((c) => c.durum === 'portfoy').length;
  const stats: Record<string, string> = {
    '/cari': `${store.cariler.length} kart`,
    '/kasa': `${store.kasalar.length} kasa`,
    '/banka': `${store.bankaHesaplari.length} hesap`,
    '/cek': `${portfoy} portföyde`,
    '/faturalar': `${store.faturalar.length} fatura`,
    '/stok': kritik ? `${kritik} kritik stokta` : `${store.stoklar.length} kart`,
    '/raporlar': 'Genel durum',
  };
  return (
    <nav aria-label="Modüller" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
      {MAIN_MODULES.map((m) => (
        <Link key={m.path} to={m.path} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-slate-300 hover:bg-slate-50">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
            <m.icon className="size-[18px]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-900">{m.label}</span>
            <span className="block truncate text-xs text-slate-500">{stats[m.path]}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Sayfa                                                               */
/* ------------------------------------------------------------------ */

function greeting(date: Date) {
  const h = date.getHours();
  if (h < 6) return 'İyi geceler';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

export function HomePage() {
  const now = new Date();
  const today = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500 first-letter:uppercase">{today}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{greeting(now)}</h1>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {!BOS_VERI && <p className="text-xs text-slate-400">Örnek veriler gösteriliyor</p>}
          <DevirDugmesi />
        </div>
      </div>

      <div className="hidden lg:block">
        <HizliIslemDugmeleri />
      </div>

      <SummaryStrip />

      <div className="grid gap-4 lg:grid-cols-2">
        <Vadeler />
        <SonIslemler />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-slate-900">Modüller</h2>
        <Moduller />
      </div>
    </div>
  );
}
