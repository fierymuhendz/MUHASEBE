/**
 * Vade takibi (Cari bölümü): ödenmemiş vadeli ve açık hesap faturalar üç listede.
 * - Vadesi gelenler: vade tarihi bugün ya da geçmiş (gecikme günü ile, en eski vade üstte)
 * - Vadesi gelmeyenler: vade tarihi ileride (en yakın vade üstte)
 * - Açık hesap: vadesiz faturalar (en eski fatura üstte)
 * Satış (tahsil edilecek) ve alış (ödenecek) ayrı; cariye göre filtre. Filtreler URL'de (?liste=&yon=&cari=&gorunum=).
 * Varsayılan görünüm cariye göre gruplu: bir carinin listede birden çok faturası varsa tek satırda toplanır
 * (toplam kalan, fatura sayısı, en erken vade); satıra tıklayınca faturalar tek tek açılır. ?gorunum=fatura → eski düz liste.
 * "Ödendi işaretle" (sağ tık ya da satırdaki düğme) yalnızca takip işaretidir; hareket oluşturmaz.
 */
import { tiklanabilirSatir } from '@/components/tiklanabilirSatir';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { VADE_DURUM_ETIKET, formatMoney, type FaturaTakip, type VadeDurumu, type VadeYonu } from '@muhasebe/shared';
import { PageHeader } from '@/components/PageHeader';
import { bugunISO, formatTarih, inputClass } from '@/components/form';
import { ArrowDownLeftIcon, ArrowUpRightIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, InvoiceIcon } from '@/components/icons';
import { BelgeIsareti, SatirMenusu, useSilme } from '@/components/silme/SilmeProvider';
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

/** Dar ekranda kart başlığı taşmasın diye kısa adlar. */
const KISA_ETIKET: Record<VadeDurumu, string> = { 'vadesi-gelen': 'Vadesi gelen', 'vadesi-gelmeyen': 'Gelecek', 'acik-hesap': 'Açık hesap' };

export function VadeTakipPage() {
  const store = useCariStore();
  const silme = useSilme();
  const [params, setParams] = useSearchParams();
  const bugun = bugunISO();
  const liste = LISTE_PARAM[params.get('liste') ?? ''] ?? 'vadesi-gelen';
  const yon: VadeYonu = params.get('yon') === 'odeme' ? 'odeme' : 'tahsil';
  const cariFiltre = params.get('cari') ?? '';
  const gruplu = params.get('gorunum') !== 'fatura';
  const [acikGruplar, setAcikGruplar] = useState<Set<string>>(() => new Set());
  const acikMi = (anahtar: string) => !!cariFiltre || acikGruplar.has(anahtar);
  const degistir = (anahtar: string) =>
    setAcikGruplar((prev) => {
      const n = new Set(prev);
      if (n.has(anahtar)) n.delete(anahtar);
      else n.add(anahtar);
      return n;
    });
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

  // Sıralı listeden gruplar: grup sırası, grubun ilk (en eski / en yakın vadeli) faturasına göre.
  const gruplar = useMemo(() => {
    const harita = new Map<string, CariGrubu>();
    for (const t of satirlar) {
      const taraf = faturaTaraf(t.fatura, store.cariById);
      const anahtar = gruplu ? (taraf.cari ? `c:${taraf.cari.id}` : `a:${taraf.ad.toLocaleLowerCase('tr-TR')}`) : `f:${t.fatura.id}`;
      let g = harita.get(anahtar);
      if (!g) {
        g = { anahtar, taraf, ilk: t, faturalar: [], tutar: 0, odenen: 0, kalan: 0, ilkTarih: t.fatura.tarih, sonTarih: t.fatura.tarih };
        harita.set(anahtar, g);
      }
      g.faturalar.push(t);
      g.tutar += t.tutar;
      g.odenen += t.odenen + t.iade;
      g.kalan += t.kalan;
      if (t.fatura.tarih < g.ilkTarih) g.ilkTarih = t.fatura.tarih;
      if (t.fatura.tarih > g.sonTarih) g.sonTarih = t.fatura.tarih;
    }
    return [...harita.values()];
  }, [satirlar, store, gruplu]);
  const cokluGrupVar = gruplu && gruplar.some((g) => g.faturalar.length > 1);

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
      <PageHeader title="Vade Takibi" />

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
                <span className="min-w-0 text-sm leading-tight font-semibold [overflow-wrap:anywhere] text-slate-900 sm:text-base">
                  <span className="sm:hidden">{KISA_ETIKET[l]}</span>
                  <span className="hidden sm:inline">{VADE_DURUM_ETIKET[l]}</span>
                </span>
                <span className="ml-auto hidden self-start rounded-full bg-slate-100 px-2 text-xs font-semibold text-slate-600 tabular-nums sm:inline">{ozet[l].tahsil.adet + ozet[l].odeme.adet}</span>
              </div>
              <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">{s.aciklama}</p>
              <dl className="mt-2 grid gap-1 text-xs sm:mt-3 sm:grid-cols-2 sm:gap-2 sm:text-xs">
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
                <span className="rounded-full bg-slate-200/70 px-1.5 text-xs tabular-nums">{ozet[liste][y].adet}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 md:ml-auto">
            <div role="radiogroup" aria-label="Görünüm" className="flex flex-1 rounded-xl bg-slate-100 p-1 md:flex-none">
              {(
                [
                  [true, 'Cariye göre'],
                  [false, 'Fatura fatura'],
                ] as const
              ).map(([g, etiket]) => (
                <button
                  key={etiket}
                  type="button"
                  role="radio"
                  aria-checked={gruplu === g}
                  onClick={() => ayarla({ gorunum: g ? null : 'fatura' })}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition ${gruplu === g ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  {etiket}
                </button>
              ))}
            </div>
            {cokluGrupVar && !cariFiltre && (
              <button
                type="button"
                onClick={() => setAcikGruplar((prev) => (prev.size ? new Set() : new Set(gruplar.filter((g) => g.faturalar.length > 1).map((g) => g.anahtar))))}
                className="rounded-lg px-2.5 py-1.5 text-sm font-medium whitespace-nowrap text-slate-600 hover:bg-slate-100"
              >
                {acikGruplar.size ? 'Tümünü kapat' : 'Tümünü aç'}
              </button>
            )}
          </div>
          <label className="relative md:w-72">
            <span className="sr-only">Cari filtresi</span>
            <select className={`${inputClass} appearance-none pr-9`} value={cariFiltre} onChange={(e) => ayarla({ cari: e.target.value || null })}>
              <option value="">Tüm cariler</option>
              {cariSecenekleri.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ad}
                </option>
              ))}
            </select>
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
                  {vadeli && <th className="px-3 py-2.5 font-medium">{gruplu ? 'Vade (en erken)' : 'Vade'}</th>}
                  <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Tutar</th>
                  <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Ödenen</th>
                  <th className="px-3 py-2.5 text-right font-medium">Kalan</th>
                  <th className="w-px py-2.5 pr-4" />
                </tr>
              </thead>
              {gruplar.map((g) => {
                if (g.faturalar.length === 1) {
                  return (
                    <tbody key={g.anahtar} className="border-t border-slate-100 first:border-t-0">
                      <FaturaSatiri t={g.ilk} vadeli={vadeli} yon={yon} bugun={bugun} />
                    </tbody>
                  );
                }
                const acik = acikMi(g.anahtar);
                const ilk = g.ilk;
                return (
                  <tbody key={g.anahtar} className="border-t border-slate-100 first:border-t-0">
                    <tr {...tiklanabilirSatir(() => degistir(g.anahtar))} className={`group cursor-pointer transition hover:bg-brand-50/40 ${acik ? 'bg-slate-50/80' : ''}`} aria-expanded={acik}>
                      <td className="py-2.5 pl-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <ChevronRightIcon className={`size-4 text-slate-400 transition ${acik ? 'rotate-90' : ''}`} />
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 tabular-nums ring-1 ring-slate-200 ring-inset">{g.faturalar.length} fatura</span>
                        </span>
                      </td>
                      <td className="max-w-64 px-3 py-2.5">
                        <CariAdi taraf={g.taraf} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 tabular-nums">
                        {formatTarih(g.ilkTarih)}
                        {g.sonTarih !== g.ilkTarih && <p className="text-xs text-slate-400">– {formatTarih(g.sonTarih)}</p>}
                      </td>
                      {vadeli && (
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <p className="text-slate-800 tabular-nums">{formatTarih(ilk.fatura.vadeTarihi)}</p>
                          {ilk.fatura.vadeTarihi && <KalanGun vade={ilk.fatura.vadeTarihi} bugun={bugun} />}
                        </td>
                      )}
                      <td className="hidden px-3 py-2.5 text-right whitespace-nowrap text-slate-600 tabular-nums lg:table-cell">{formatMoney(g.tutar)}</td>
                      <td className="hidden px-3 py-2.5 text-right whitespace-nowrap text-slate-500 tabular-nums lg:table-cell">{g.odenen ? formatMoney(g.odenen) : '—'}</td>
                      <td className={`px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums ${yon === 'tahsil' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(g.kalan)}</td>
                      <td className="py-2.5 pr-4">
                        <span className="inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap text-slate-500 group-hover:text-brand-700">{acik ? 'Gizle' : 'Faturalar'}</span>
                      </td>
                    </tr>
                    {acik && g.faturalar.map((t) => <FaturaSatiri key={t.fatura.id} t={t} vadeli={vadeli} yon={yon} bugun={bugun} ic />)}
                  </tbody>
                );
              })}
              <tfoot className="border-t border-slate-200 bg-slate-50/70 text-sm">
                <tr>
                  <td className="py-2.5 pl-4 font-medium text-slate-600" colSpan={vadeli ? 4 : 3}>
                    {gruplu ? `${gruplar.length} cari · ` : ''}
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
              {gruplar.map((g) => {
                if (g.faturalar.length === 1) return <FaturaKarti key={g.anahtar} t={g.ilk} vadeli={vadeli} yon={yon} bugun={bugun} />;
                const acik = acikMi(g.anahtar);
                const ilk = g.ilk;
                return (
                  <li key={g.anahtar} className={acik ? 'bg-slate-50/80' : ''}>
                    <button type="button" onClick={() => degistir(g.anahtar)} aria-expanded={acik} className="flex w-full items-start gap-3 px-4 py-3 text-left">
                      <ChevronRightIcon className={`mt-0.5 size-4 shrink-0 text-slate-400 transition ${acik ? 'rotate-90' : ''}`} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-900">{g.taraf.ad}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">{g.faturalar.length} fatura</span> · {formatTarih(g.ilkTarih)}
                          {g.sonTarih !== g.ilkTarih ? ` – ${formatTarih(g.sonTarih)}` : ''}
                        </p>
                        {vadeli && ilk.fatura.vadeTarihi && (
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                            En erken vade {formatTarih(ilk.fatura.vadeTarihi)} <KalanGun vade={ilk.fatura.vadeTarihi} bugun={bugun} />
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <p className={`font-semibold tabular-nums ${yon === 'tahsil' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(g.kalan)}</p>
                        {g.kalan !== g.tutar && <p className="text-xs text-slate-400 tabular-nums">/ {formatMoney(g.tutar)}</p>}
                      </div>
                    </button>
                    {acik && (
                      <ul className="divide-y divide-slate-100 border-t border-slate-100 pl-6">
                        {g.faturalar.map((t) => (
                          <FaturaKarti key={t.fatura.id} t={t} vadeli={vadeli} yon={yon} bugun={bugun} ic />
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
              <li className="flex justify-between bg-slate-50/70 px-4 py-3 text-sm">
                <span className="font-medium text-slate-600">
                  {gruplu ? `${gruplar.length} cari · ` : ''}
                  {satirlar.length} fatura
                </span>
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
      title={yon === 'tahsil' ? 'Tahsil edildi olarak işaretle' : 'Ödendi olarak işaretle'}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium whitespace-nowrap text-slate-700 shadow-xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
    >
      <CheckIcon className="size-3.5 text-emerald-600" />
      İşaretle
    </button>
  );
}

type Taraf = ReturnType<typeof faturaTaraf>;

/** Aynı carinin (cari kartsızsa aynı adın) aynı listedeki faturaları. */
interface CariGrubu {
  anahtar: string;
  taraf: Taraf;
  /** Listede en üstte duran fatura (en eski / en yakın vade). */
  ilk: FaturaTakip;
  faturalar: FaturaTakip[];
  tutar: number;
  odenen: number;
  kalan: number;
  ilkTarih: string;
  sonTarih: string;
}

function CariAdi({ taraf }: { taraf: Taraf }): ReactNode {
  return (
    <>
      {taraf.cari ? (
        <Link to={`/cari/${taraf.cari.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-medium text-slate-900 hover:text-brand-700 hover:underline">
          {taraf.ad}
        </Link>
      ) : (
        <p className="truncate font-medium text-slate-600">{taraf.ad}</p>
      )}
      <p className="truncate text-xs text-slate-400">{taraf.alt}</p>
    </>
  );
}

interface SatirProps {
  t: FaturaTakip;
  vadeli: boolean;
  yon: VadeYonu;
  bugun: string;
  /** Bir cari grubunun içinde (açılmış) gösteriliyor. */
  ic?: boolean;
}

function FaturaSatiri({ t, vadeli, yon, bugun, ic }: SatirProps): ReactNode {
  const store = useCariStore();
  const silme = useSilme();
  const navigate = useNavigate();
  const taraf = faturaTaraf(t.fatura, store.cariById);
  return (
    <tr {...tiklanabilirSatir(() => navigate(`/faturalar/${t.fatura.id}`), silme.hedef({ tur: 'islem', islemId: t.fatura.islemId }))} className={`group cursor-pointer border-t border-slate-100 transition first:border-t-0 hover:bg-brand-50/40 ${ic ? 'bg-slate-50/50' : ''}`}>
      <td className={`py-2.5 ${ic ? 'pl-10' : 'pl-4'}`}>
        <Link to={`/faturalar/${t.fatura.id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-xs font-semibold text-slate-800 hover:text-brand-700 hover:underline">
          {t.fatura.belgeNo}
        </Link>
        <BelgeIsareti islemId={t.fatura.islemId} className="ml-1" />
        <div className="mt-0.5">
          <FaturaTurBadge tur={t.fatura.tur} />
        </div>
      </td>
      <td className="max-w-64 px-3 py-2.5">{ic ? <p className="truncate text-xs text-slate-400">{taraf.ad}</p> : <CariAdi taraf={taraf} />}</td>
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
        {t.iade > 0 && <p className="text-xs text-slate-400">iade {formatMoney(t.iade)}</p>}
      </td>
      <td className={`px-3 py-2.5 text-right whitespace-nowrap tabular-nums ${ic ? 'font-medium' : 'font-semibold'} ${yon === 'tahsil' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(t.kalan)}</td>
      <td className="py-2.5 pr-2">
        <div className="flex items-center justify-end gap-1">
          <OdendiDugmesi onClick={() => silme.odemeyiAc(t.fatura.id)} yon={yon} />
          <SatirMenusu hedef={{ tur: 'islem', islemId: t.fatura.islemId }} />
        </div>
      </td>
    </tr>
  );
}

function FaturaKarti({ t, vadeli, yon, bugun, ic }: SatirProps): ReactNode {
  const store = useCariStore();
  const silme = useSilme();
  const taraf = faturaTaraf(t.fatura, store.cariById);
  return (
    <li {...silme.hedef({ tur: 'islem', islemId: t.fatura.islemId })} className={`flex items-start gap-3 py-3 pr-4 ${ic ? 'pl-3' : 'pl-4'}`}>
      <Link to={`/faturalar/${t.fatura.id}`} className="min-w-0 flex-1">
        {ic ? <p className="truncate font-mono text-xs font-semibold text-slate-800">{t.fatura.belgeNo}</p> : <p className="truncate font-medium text-slate-900">{taraf.ad}</p>}
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          {!ic && <span className="font-mono">{t.fatura.belgeNo}</span>}
          <BelgeIsareti islemId={t.fatura.islemId} />
          <span>
            {ic ? '' : '· '}
            {formatTarih(t.fatura.tarih)}
          </span>
        </p>
        {vadeli && t.fatura.vadeTarihi && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
            Vade {formatTarih(t.fatura.vadeTarihi)} <KalanGun vade={t.fatura.vadeTarihi} bugun={bugun} />
          </p>
        )}
      </Link>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <p className={`font-semibold tabular-nums ${yon === 'tahsil' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(t.kalan)}</p>
        {t.kalan !== t.tutar && <p className="text-xs text-slate-400 tabular-nums">/ {formatMoney(t.tutar)}</p>}
        <div className="flex items-center gap-1">
          <OdendiDugmesi onClick={() => silme.odemeyiAc(t.fatura.id)} yon={yon} />
          <SatirMenusu hedef={{ tur: 'islem', islemId: t.fatura.islemId }} className="-mr-2" />
        </div>
      </div>
    </li>
  );
}
