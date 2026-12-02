/* Rapor görünümü ortak parçaları: filtre durumu (URL), KPI kutuları ve bölüm tablosu. */
import { Fragment } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CARI_TURLERI, STOK_TURLERI, formatMoney, type CariTur, type StokTur } from '@muhasebe/shared';
import { hucreMetni } from './raporBicim';
import type { Bolum, Kpi, KpiTon, RaporFiltre, Satir } from './raporModel';
import { islemTarihi } from '@/data/calismaYili';

/** Filtreler URL'de tutulur (`?bas=&bit=&cari=…`); rapor linkleri paylaşılabilir. */
export function useRaporFiltre() {
  const [params, setParams] = useSearchParams();
  const bugun = islemTarihi();
  const cariTur = params.get('cariTur') ?? '';
  const stokTur = params.get('stokTur') ?? '';
  const filtre: RaporFiltre = {
    bas: params.get('bas') ?? `${bugun.slice(0, 4)}-01-01`,
    bit: params.get('bit') ?? bugun,
    cariId: params.get('cari') ?? '',
    cariTur: (CARI_TURLERI as readonly string[]).includes(cariTur) ? (cariTur as CariTur) : '',
    kasaId: params.get('kasa') ?? '',
    bankaId: params.get('banka') ?? '',
    stokId: params.get('stok') ?? '',
    stokTur: (STOK_TURLERI as readonly string[]).includes(stokTur) ? (stokTur as StokTur) : '',
    taraf: params.get('taraf') === 'borc' ? 'borc' : 'alacak',
    sadeceBakiyeli: params.get('tumu') !== '1',
  };
  const ayarla = (degisim: Record<string, string | null>) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(degisim)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: true },
    );
  return { filtre, ayarla, params };
}

const TON: Record<KpiTon, string> = {
  pozitif: 'text-emerald-700',
  negatif: 'text-rose-700',
  uyari: 'text-amber-700',
  notr: 'text-slate-900',
};
const TON_SERIT: Record<KpiTon, string> = {
  pozitif: 'bg-emerald-500',
  negatif: 'bg-rose-500',
  uyari: 'bg-amber-500',
  notr: 'bg-slate-300',
};

export function KpiIzgara({ kpiler }: { kpiler: Kpi[] }) {
  return (
    <section aria-label="Özet göstergeler" className={`mb-5 grid grid-cols-2 gap-3 ${kpiler.length >= 4 && kpiler.length % 3 !== 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} print:grid-cols-4`}>
      {kpiler.map((k) => {
        const ton = k.ton ?? 'notr';
        return (
          <div key={k.etiket} className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm print:break-inside-avoid print:shadow-none">
            <span className={`absolute inset-y-0 left-0 w-1 ${TON_SERIT[ton]}`} aria-hidden />
            <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">{k.etiket}</p>
            <p className={`truncate text-[15px] font-semibold tabular-nums sm:text-lg ${TON[ton]}`}>{typeof k.deger === 'number' ? formatMoney(k.deger) : k.deger}</p>
            {k.ipucu && <p className="truncate text-[11px] text-slate-400">{k.ipucu}</p>}
          </div>
        );
      })}
    </section>
  );
}

const SAYISAL = new Set(['para', 'bakiye', 'miktar', 'sayi', 'yuzde']);

const SATIR_STIL: Record<NonNullable<Satir['stil']>, string> = {
  ara: 'bg-slate-50 font-medium text-slate-800',
  baslik: 'bg-slate-50/70 text-[11px] font-semibold tracking-wide text-slate-500 uppercase',
  vurgu: 'bg-brand-50/70 font-semibold text-slate-900',
  uyari: 'bg-amber-50/70',
  soluk: 'text-slate-400',
};

export function BolumTablosu({ bolum, id }: { bolum: Bolum; id?: string }) {
  const navigate = useNavigate();
  const { kolonlar } = bolum;
  const hucreSinif = (i: number) => {
    const k = kolonlar[i];
    return `${k && SAYISAL.has(k.tip ?? '') ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'} ${k?.ikincil ? 'hidden md:table-cell print:table-cell' : ''} ${k?.tip === 'tarih' ? 'whitespace-nowrap' : ''} ${i === 0 && kolonlar.length > 6 && k?.tip !== 'tarih' ? 'min-w-44' : !k?.tip && !k?.ikincil && k?.baslik ? 'min-w-32' : ''}`;
  };
  const negatifMi = (d: unknown, i: number) => typeof d === 'number' && d < 0 && kolonlar[i]?.tip === 'para';
  /** Gövde satırlarında sıfır tutarlar soluk gösterilir; dolu hücreler öne çıkar. */
  const sifirMi = (d: unknown, i: number) => d === 0 && (kolonlar[i]?.tip === 'para' || kolonlar[i]?.tip === 'miktar');
  return (
    <section id={id} className="mb-5 scroll-mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm print:mb-4 print:rounded-none print:border-0 print:shadow-none">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-3 print:px-0 print:py-1.5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900">{bolum.baslik}</h2>
          {bolum.aciklama && <p className="mt-0.5 text-xs text-slate-500">{bolum.aciklama}</p>}
        </div>
        <span className="text-xs text-slate-400 print:hidden">{bolum.satirlar.filter((s) => !s.stil || s.stil === 'uyari' || s.stil === 'soluk').length} satır</span>
      </header>
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full text-[13px] print:text-[10px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-medium text-slate-500 print:bg-transparent">
              {kolonlar.map((k, i) => (
                <th key={i} scope="col" className={`px-3 py-2 font-medium first:pl-4 last:pr-4 print:px-1.5 ${hucreSinif(i)}`}>
                  {k.baslik}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bolum.satirlar.length === 0 && (
              <tr>
                <td colSpan={kolonlar.length} className="px-4 py-8 text-center text-sm text-slate-400">
                  {bolum.bos ?? 'Kayıt yok.'}
                </td>
              </tr>
            )}
            {bolum.satirlar.map((s, r) => (
              <tr
                key={r}
                onClick={s.link ? () => navigate(s.link!) : undefined}
                className={`border-b border-slate-100 last:border-0 print:break-inside-avoid ${s.stil ? SATIR_STIL[s.stil] : 'text-slate-700'} ${s.link ? 'cursor-pointer hover:bg-brand-50/40' : ''}`}
              >
                {s.hucreler.map((d, i) => (
                  <td key={i} className={`px-3 py-2 first:pl-4 last:pr-4 print:px-1.5 print:py-1 ${hucreSinif(i)} ${negatifMi(d, i) ? 'text-rose-600' : sifirMi(d, i) ? 'text-slate-300' : ''} ${i === 1 && s.link ? 'font-medium text-slate-900' : ''}`}>
                    {hucreMetni(d, kolonlar[i]?.tip)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {bolum.toplam && bolum.satirlar.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900 print:bg-transparent">
                {bolum.toplam.map((d, i) => (
                  <td key={i} className={`px-3 py-2.5 first:pl-4 last:pr-4 print:px-1.5 ${hucreSinif(i)} ${negatifMi(d, i) ? 'text-rose-600' : ''}`}>
                    {hucreMetni(d, kolonlar[i]?.tip)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}

/** Genel raporda bölümleri kısım başlıklarıyla çizer. */
export function Bolumler({ bolumler }: { bolumler: Bolum[] }) {
  let onceki: string | undefined;
  return (
    <>
      {bolumler.map((b, i) => {
        const yeniKisim = b.kisim && b.kisim !== onceki;
        onceki = b.kisim;
        return (
          <Fragment key={i}>
            {yeniKisim && (
              <h2 id={`kisim-${i}`} className="mt-8 mb-3 scroll-mt-4 border-b border-slate-200 pb-2 text-lg font-semibold text-slate-900 first:mt-0 print:mt-4 print:break-after-avoid">
                {b.kisim}
              </h2>
            )}
            <BolumTablosu bolum={b} id={`bolum-${i}`} />
          </Fragment>
        );
      })}
    </>
  );
}
