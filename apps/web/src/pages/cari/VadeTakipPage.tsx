/**
 * Vade takibi (Cari bölümü): ödenmemiş vadeli ve açık hesap faturalar üç listede.
 * - Vadesi gelenler: vade tarihi bugün ya da geçmiş (gecikme günü ile, en eski vade üstte)
 * - Vadesi gelmeyenler: vade tarihi ileride (en yakın vade üstte)
 * - Açık hesap: vadesiz faturalar (en eski fatura üstte)
 * Satış (tahsil edilecek) ve alış (ödenecek) ayrı; cariye göre filtre. Filtreler URL'de (?liste=&yon=&cari=).
 * "Ödendi işaretle" (sağ tık ya da satırdaki düğme) yalnızca takip işaretidir; hareket oluşturmaz.
 */
import { useMemo, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { VADE_DURUM_ETIKET, formatMoney, type FaturaTakip, type VadeDurumu, type VadeYonu } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { bugunISO, formatTarih, inputClass } from '@/components/form';
import { ArrowDownLeftIcon, ArrowUpRightIcon, CheckIcon, ChevronDownIcon, InvoiceIcon } from '@/components/icons';
import { useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { FaturaTurBadge, faturaTaraf } from '../fatura/faturaUi';
import { KalanGun } from '../cek/cekUi';
import { CariSekmeleri } from './CariSekmeleri';
import { cariAdi, trCompare } from './cariUi';

const LISTE_PARAM: Record<string, VadeDurumu> = { gelen: 'vadesi-gelen', gelmeyen: 'vadesi-gelmeyen', acik: 'acik-hesap' };
const PARAM_LISTE: Record<VadeDurumu, string> = { 'vadesi-gelen': 'gelen', 'vadesi-gelmeyen': 'gelmeyen', 'acik-hesap': 'acik' };
const LISTELER: VadeDurumu[] = ['vadesi-gelen', 'vadesi-gelmeyen', 'acik-hesap'];

const LISTE_STIL: Record<VadeDurumu, { aktif: string; nokta: string; aciklama: string }> = {
  'vadesi-gelen': { aktif: 'border-rose-300 bg-rose-50/60 ring-rose-500/20', nokta: 'bg-rose-500', aciklama: 'Vadesi bugün ya da geçmiş, ödenmemiş' },
  'vadesi-gelmeyen': { aktif: 'border-amber-300 bg-amber-50/60 ring-amber-500/20', nokta: 'bg-amber-500', aciklama: 'Vadesi ileride, ileride ödenecek' },
  'acik-hesap': { aktif: 'border-brand-300 bg-brand-50/60 ring-brand-500/20', nokta: 'bg-brand-500', aciklama: 'Vadesiz, ödenmemiş' },
};

const YON_ETIKET: Record<VadeYonu, string> = { tahsil: 'Tahsil edilecek', odeme: 'Ödenecek' };

const SIRALA: Record<VadeDurumu, (a: FaturaTakip, b: FaturaTakip) => number> = {
  'vadesi-gelen': (a, b) => (a.fatura.vadeTarihi ?? '').localeCompare(b.fatura.vadeTarihi ?? '') || b.kalan - a.kalan,
  'vadesi-gelmeyen': (a, b) => (a.fatura.vadeTarihi ?? '').localeCompare(b.fatura.vadeTarihi ?? '') || b.kalan - a.kalan,
  'acik-hesap': (a, b) => a.fatura.tarih.localeCompare(b.fatura.tarih) || b.kalan - a.kalan,
};

export function VadeTakipPage() {
  const store = useCariStore();
  const silme = useSilme();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const bugun = bugunISO();
  const liste = LISTE_PARAM[params.get('liste') ?? ''] ?? 'vadesi-gelen';
  const yon: VadeYonu = params.get('yon') === 'odeme' ? 'odeme' : 'tahsil';
  const cariFiltre = params.get('cari') ?? '';
  const ayarla = (p: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(p)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: true },
    );

  const tumu = useMemo(() => store.faturaTakip(bugun), [store, bugun]);
  const cariye = useMemo(() => (cariFiltre ? tumu.filter((t) => (t.fatura.cariId ?? '') === cariFiltre) : tumu), [tumu, cariFiltre]);

  const ozet = useMemo(() => {
    const o = {} as Record<VadeDurumu, Record<VadeYonu, { adet: number; kalan: number }>>;
    for (const l of LISTELER) o[l] = { tahsil: { adet: 0, kalan: 0 }, odeme: { adet: 0, kalan: 0 } };
    for (const t of cariye) {
      o[t.durum][t.yon].adet++;
      o[t.durum][t.yon].kalan += t.kalan;
    }
    return o;
  }, [cariye]);

  const satirlar = useMemo(() => cariye.filter((t) => t.durum === liste && t.yon === yon).sort(SIRALA[liste]), [cariye, liste, yon]);
  const toplam = useMemo(() => satirlar.reduce((a, t) => ({ tutar: a.tutar + t.tutar, odenen: a.odenen + t.odenen + t.iade, kalan: a.kalan + t.kalan }), { tutar: 0, odenen: 0, kalan: 0 }), [satirlar]);

  const cariSecenekleri = useMemo(() => {
    const ids = new Set(tumu.map((t) => t.fatura.cariId).filter((x): x is string => !!x));
    const list = [...ids].flatMap((id) => {
      const c = store.cariById(id);
      return c ? [{ id, ad: cariAdi(c) }] : [];
    });
    return list.sort((a, b) => trCompare(a.ad, b.ad));
  }, [tumu, store]);

  const sonIsaretler = useMemo(() => [...store.faturaOdemeleri].sort((a, b) => b.zaman.localeCompare(a.zaman)).slice(0, 10), [store.faturaOdemeleri]);
  const vadeli = liste !== 'acik-hesap';

  return (
    <div className="mx-auto max-w-7xl">
      <CariSekmeleri />
      <PageHeader title="Vade Takibi" description="Vadeli ve açık hesap faturaların tahsilat / ödeme takibi. Sağ tık (mobilde basılı tutun) → Ödendi işaretle." />

      {/* Üç liste */}
      <div role="tablist" aria-label="Liste" className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
        {LISTELER.map((l) => {
          const aktif = l === liste;
          const s = LISTE_STIL[l];
          return (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={aktif}
              onClick={() => ayarla({ liste: PARAM_LISTE[l] })}
              className={`min-w-0 rounded-2xl border bg-white p-3 text-left shadow-sm transition sm:p-4 ${aktif ? `${s.aktif} ring-4` : 'border-slate-200/80 hover:border-slate-300'}`}
            >
              <div className="flex items-center gap-2">
                <span className={`size-2.5 shrink-0 rounded-full ${s.nokta}`} />
                <span className="min-w-0 text-sm leading-tight font-semibold text-slate-900 sm:text-base">{VADE_DURUM_ETIKET[l]}</span>
                <span className="ml-auto self-start rounded-full bg-slate-100 px-2 text-xs font-semibold text-slate-600 tabular-nums">{ozet[l].tahsil.adet + ozet[l].odeme.adet}</span>
              </div>
              <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">{s.aciklama}</p>
              <dl className="mt-2 grid gap-1 text-[11px] sm:mt-3 sm:grid-cols-2 sm:gap-2 sm:text-xs">
                <div>
                  <dt className="text-slate-500">
                    Tahsil<span className="hidden sm:inline"> edilecek</span>
                  </dt>
                  <dd className="font-semibold text-emerald-700 tabular-nums">{formatMoney(ozet[l].tahsil.kalan)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Ödenecek</dt>
                  <dd className="font-semibold text-rose-700 tabular-nums">{formatMoney(ozet[l].odeme.kalan)}</dd>
                </div>
              </dl>
            </button>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {/* Araç çubuğu */}
        <div className="flex flex-col gap-2 border-b border-slate-100 p-4 md:flex-row md:items-center">
          <div role="radiogroup" aria-label="Yön" className="flex w-full rounded-xl bg-slate-100 p-1 md:w-auto">
            {(['tahsil', 'odeme'] as const).map((y) => (
              <button
                key={y}
                type="button"
                role="radio"
                aria-checked={yon === y}
                onClick={() => ayarla({ yon: y === 'tahsil' ? null : y })}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 sm:px-3 text-sm font-medium whitespace-nowrap transition ${yon === y ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                {y === 'tahsil' ? <ArrowDownLeftIcon className="size-4 text-emerald-600" /> : <ArrowUpRightIcon className="size-4 text-rose-600" />}
                {YON_ETIKET[y]} <span className="hidden text-xs text-slate-400 sm:inline">({y === 'tahsil' ? 'satış' : 'alış'})</span>
                <span className="rounded-full bg-slate-200/70 px-1.5 text-[11px] tabular-nums">{ozet[liste][y].adet}</span>
              </button>
            ))}
          </div>
          <label className="relative md:ml-auto md:w-72">
            <span className="sr-only">Cari filtresi</span>
            <select className={`${inputClass} appearance-none pr-9`} value={cariFiltre} onChange={(e) => ayarla({ cari: e.target.value || null })}>
              <option value="">Tüm cariler</option>
              {cariSecenekleri.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ad}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400" />
          </label>
        </div>

        {satirlar.length === 0 ? (
          <div className="grid place-items-center gap-2 px-6 py-16 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-500">
              <CheckIcon className="size-6" />
            </span>
            <p className="font-medium text-slate-700">
              {VADE_DURUM_ETIKET[liste]} listesinde {YON_ETIKET[yon].toLocaleLowerCase('tr-TR')} fatura yok
            </p>
            {cariFiltre && (
              <button type="button" className="text-sm font-medium text-brand-600 hover:underline" onClick={() => ayarla({ cari: null })}>
                Cari filtresini temizle
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Masaüstü tablo */}
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="py-2.5 pl-4 font-medium">Fatura</th>
                  <th className="px-3 py-2.5 font-medium">Cari</th>
                  <th className="px-3 py-2.5 font-medium">Tarih</th>
                  {vadeli && <th className="px-3 py-2.5 font-medium">Vade</th>}
                  <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Tutar</th>
                  <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Ödenen</th>
                  <th className="px-3 py-2.5 text-right font-medium">Kalan</th>
                  <th className="w-px py-2.5 pr-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {satirlar.map((t) => {
                  const taraf = faturaTaraf(t.fatura, store.cariById);
                  return (
                    <tr key={t.fatura.id} {...silme.hedef({ tur: 'islem', islemId: t.fatura.islemId })} className="group cursor-pointer transition hover:bg-brand-50/40" onClick={() => navigate(`/faturalar/${t.fatura.id}`)}>
                      <td className="py-2.5 pl-4">
                        <Link to={`/faturalar/${t.fatura.id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-xs font-semibold text-slate-800 hover:text-brand-700 hover:underline">
                          {t.fatura.belgeNo}
                        </Link>
                        <div className="mt-0.5">
                          <FaturaTurBadge tur={t.fatura.tur} />
                        </div>
                      </td>
                      <td className="max-w-64 px-3 py-2.5">
                        {taraf.cari ? (
                          <Link to={`/cari/${taraf.cari.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-medium text-slate-900 hover:text-brand-700 hover:underline">
                            {taraf.ad}
                          </Link>
                        ) : (
                          <p className="truncate font-medium text-slate-700 italic">{taraf.ad}</p>
                        )}
                        <p className="truncate text-[11px] text-slate-400">{taraf.alt}</p>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 tabular-nums">{formatTarih(t.fatura.tarih)}</td>
                      {vadeli && (
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <p className="text-slate-800 tabular-nums">{formatTarih(t.fatura.vadeTarihi)}</p>
                          {t.fatura.vadeTarihi && <KalanGun vade={t.fatura.vadeTarihi} bugun={bugun} />}
                        </td>
                      )}
                      <td className="hidden px-3 py-2.5 text-right whitespace-nowrap text-slate-600 tabular-nums lg:table-cell">{formatMoney(t.tutar)}</td>
                      <td className="hidden px-3 py-2.5 text-right whitespace-nowrap text-slate-500 tabular-nums lg:table-cell">
                        {t.odenen + t.iade ? formatMoney(t.odenen + t.iade) : '—'}
                        {t.iade > 0 && <p className="text-[11px] text-slate-400">iade {formatMoney(t.iade)}</p>}
                      </td>
                      <td className={`px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums ${yon === 'tahsil' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(t.kalan)}</td>
                      <td className="py-2.5 pr-4">
                        <OdendiDugmesi onClick={() => silme.odemeyiAc(t.fatura.id)} yon={yon} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50/70 text-sm">
                <tr>
                  <td className="py-2.5 pl-4 font-medium text-slate-600" colSpan={vadeli ? 4 : 3}>
                    {satirlar.length} fatura
                  </td>
                  <td className="hidden px-3 py-2.5 text-right font-medium text-slate-600 tabular-nums lg:table-cell">{formatMoney(toplam.tutar)}</td>
                  <td className="hidden px-3 py-2.5 text-right font-medium text-slate-500 tabular-nums lg:table-cell">{formatMoney(toplam.odenen)}</td>
                  <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${yon === 'tahsil' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(toplam.kalan)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>

            {/* Mobil kartlar */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {satirlar.map((t) => {
                const taraf = faturaTaraf(t.fatura, store.cariById);
                return (
                  <li key={t.fatura.id} {...silme.hedef({ tur: 'islem', islemId: t.fatura.islemId })} className="flex items-start gap-3 px-4 py-3">
                    <Link to={`/faturalar/${t.fatura.id}`} className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900">{taraf.ad}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-mono">{t.fatura.belgeNo}</span>
                        <span>· {formatTarih(t.fatura.tarih)}</span>
                      </p>
                      {vadeli && t.fatura.vadeTarihi && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                          Vade {formatTarih(t.fatura.vadeTarihi)} <KalanGun vade={t.fatura.vadeTarihi} bugun={bugun} />
                        </p>
                      )}
                    </Link>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <p className={`font-semibold tabular-nums ${yon === 'tahsil' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(t.kalan)}</p>
                      {t.kalan !== t.tutar && <p className="text-[11px] text-slate-400 tabular-nums">/ {formatMoney(t.tutar)}</p>}
                      <OdendiDugmesi onClick={() => silme.odemeyiAc(t.fatura.id)} yon={yon} />
                    </div>
                  </li>
                );
              })}
              <li className="flex justify-between bg-slate-50/70 px-4 py-3 text-sm">
                <span className="font-medium text-slate-600">{satirlar.length} fatura</span>
                <span className={`font-semibold tabular-nums ${yon === 'tahsil' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(toplam.kalan)}</span>
              </li>
            </ul>
          </>
        )}
      </section>

      {sonIsaretler.length > 0 && (
        <details className="group mt-5 rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-slate-700">
            <CheckIcon className="size-4 text-emerald-600" />
            Son ödeme işaretleri
            <span className="text-xs font-normal text-slate-400">(geri almak için)</span>
            <ChevronDownIcon className="ml-auto size-4 text-slate-400 transition group-open:rotate-180" />
          </summary>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {sonIsaretler.map((i) => {
              const f = store.faturaById(i.faturaId);
              return (
                <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <InvoiceIcon className="size-4 shrink-0 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-slate-800">
                      {f ? (
                        <Link to={`/faturalar/${f.id}`} className="font-mono text-xs font-semibold hover:text-brand-700 hover:underline">
                          {f.belgeNo}
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Silinmiş fatura</span>
                      )}{' '}
                      · <span className="font-medium tabular-nums">{formatMoney(i.tutar)}</span> · {formatTarih(i.tarih)}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {f ? `${faturaTaraf(f, store.cariById).ad} · ` : ''}
                      {i.aciklama ? `${i.aciklama} · ` : ''}
                      {i.kullanici}
                    </p>
                  </div>
                  {f && (
                    <button type="button" onClick={() => silme.odemeyiAc(f.id)} className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100">
                      ↺ Geri al…
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

function OdendiDugmesi({ onClick, yon }: { onClick: () => void; yon: VadeYonu }): ReactNode {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-emerald-700 transition hover:bg-emerald-100"
    >
      <CheckIcon className="size-3.5" />
      {yon === 'tahsil' ? 'Tahsil edildi' : 'Ödendi'}
    </button>
  );
}
