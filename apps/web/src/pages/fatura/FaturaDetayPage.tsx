import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  CARI_ISLEM_ETIKET,
  FATURA_TARAF,
  KASA_ISLEM_ETIKET,
  STOK_HAREKET_YON,
  faturaSatirHesapla,
  formatMiktar,
  formatMoney,
  faturaOdemeTipi,
} from '@muhasebe/shared';
import { Button, formatTarih } from '@/components/form';
import { ArrowLeftIcon, BoxIcon, CashIcon, CheckIcon, InvoiceIcon, PrinterIcon, UsersIcon } from '@/components/icons';
import { DuzenleDugmesi, SilDugmesi } from '@/components/silme/SilmeProvider';
import { BelgelerKarti } from '@/components/belge/BelgelerKarti';
import { useCariStore } from '@/data/cariStore';
import { NotFoundPage } from '../NotFoundPage';
import { CariAvatar, IslemSimge } from '../cari/cariUi';
import { HareketBadge } from '../stok/stokUi';
import { FaturaTurBadge, faturaOdemeEtiketi, faturaTaraf } from './faturaUi';

export function FaturaDetayPage() {
  const { id = '' } = useParams();
  const store = useCariStore();
  const location = useLocation();
  const navigate = useNavigate();
  const f = store.faturaById(id);
  const [bildirim, setBildirim] = useState<string | null>((location.state as { bildirim?: string } | null)?.bildirim ?? null);

  useEffect(() => {
    if (!bildirim) return;
    const t = setTimeout(() => setBildirim(null), 2800);
    return () => clearTimeout(t);
  }, [bildirim]);

  const bagli = useMemo(() => {
    if (!f) return null;
    return {
      cari: store.hareketler.filter((h) => h.islemId === f.islemId),
      kasa: store.kasaHareketleri.filter((h) => h.islemId === f.islemId),
      stok: store.stokHareketleriOfIslem(f.islemId),
      iadeler: store.faturalar.filter((x) => x.iadeFaturaNo === f.belgeNo),
    };
  }, [store, f]);

  if (!f || !bagli) return <NotFoundPage />;

  const t = faturaTaraf(f, store.cariById);
  const mustahsil = f.tur === 'mustahsil-makbuzu';
  const perakende = FATURA_TARAF[f.tur].perakende;
  const iadeEdilen = store.faturaByBelgeNo(f.iadeFaturaNo);
  const kasa = store.kasaById(f.kasaId);
  const kdvDagilim = new Map<number, { matrah: number; kdv: number }>();
  for (const s of f.satirlar) {
    const x = faturaSatirHesapla(s);
    const d = kdvDagilim.get(s.kdvOrani) ?? { matrah: 0, kdv: 0 };
    kdvDagilim.set(s.kdvOrani, { matrah: d.matrah + x.net, kdv: d.kdv + x.kdv });
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <Link to="/faturalar" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
          <ArrowLeftIcon className="size-4" />
          Faturalar
        </Link>
        <div className="flex flex-wrap justify-end gap-2">
          {!f.devirYili && (
            <>
              <DuzenleDugmesi hedef={{ tur: 'islem', islemId: f.islemId }} />
              <SilDugmesi hedef={{ tur: 'islem', islemId: f.islemId }} onSilindi={() => navigate('/faturalar')} />
            </>
          )}
          <Button variant="secondary" onClick={() => window.print()}>
            <PrinterIcon className="size-4" />
            Yazdır
          </Button>
        </div>
      </div>

      {f.devirYili && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 print:hidden">
          Bu fatura {f.devirYili} yılından devredildi. Bu yılda yalnızca vade takibinde görünür; faturayı düzenlemek için {f.devirYili} çalışma yılını açın.
        </div>
      )}
      {/* Başlık */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 print:border-0 print:shadow-none">
        <div className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-brand-500/10 blur-3xl print:hidden" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <IslemSimge tur={f.tur} className="size-14 rounded-2xl" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{f.belgeNo}</h1>
                <FaturaTurBadge tur={f.tur} uzun />
              </div>
              <p className="mt-1 text-sm text-slate-500">{f.aciklama}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:flex sm:flex-wrap">
                <Bilgi l="Tarih" v={formatTarih(f.tarih)} />
                <Bilgi l="Ödeme" v={faturaOdemeTipi(f) === 'vadeli' ? `Vadeli · ${formatTarih(f.vadeTarihi)}` : faturaOdemeEtiketi(f)} />
                {kasa && <Bilgi l="Kasa" v={kasa.ad} />}
                {f.iadeFaturaNo && (
                  <Bilgi
                    l="İade edilen fatura"
                    v={
                      iadeEdilen ? (
                        <Link to={`/faturalar/${iadeEdilen.id}`} className="font-mono text-brand-700 hover:underline">
                          {f.iadeFaturaNo}
                        </Link>
                      ) : (
                        <span className="font-mono">{f.iadeFaturaNo}</span>
                      )
                    }
                  />
                )}
              </dl>
            </div>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70 ring-inset lg:w-72">
            <p className="text-xs font-medium text-slate-500">{mustahsil ? 'Net ödenecek' : 'Genel toplam'}</p>
            <p className="text-2xl font-semibold text-slate-900 tabular-nums">{formatMoney(f.toplam.cariTutar)}</p>
            <p className="mt-1 text-xs text-slate-500">
              {f.satirlar.length} satır · {mustahsil ? `Brüt ${formatMoney(f.toplam.genelToplam)}` : `KDV ${formatMoney(f.toplam.kdvToplam)}`}
            </p>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_20rem]">
        {/* Satırlar */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm print:shadow-none">
          <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">Fatura satırları</h2>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 text-left text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pl-4 font-medium">#</th>
                  <th className="px-3 py-2.5 font-medium">{mustahsil ? 'Ürün' : 'Ürün / hizmet'}</th>
                  <th className="px-3 py-2.5 text-right font-medium">Miktar</th>
                  <th className="px-3 py-2.5 text-right font-medium">Birim fiyat</th>
                  <th className="px-3 py-2.5 text-right font-medium">İskonto</th>
                  {!mustahsil && <th className="px-3 py-2.5 text-right font-medium">KDV</th>}
                  <th className="py-2.5 pr-4 text-right font-medium">Tutar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {f.satirlar.map((s, i) => {
                  const x = faturaSatirHesapla(s);
                  const stok = store.stokById(s.stokId);
                  return (
                    <tr key={i}>
                      <td className="py-2.5 pl-4 text-slate-400 tabular-nums">{i + 1}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-900">{s.aciklama}</p>
                        {stok && (
                          <Link to={`/stok/${stok.id}`} className="font-mono text-[11px] text-brand-600 hover:underline">
                            {stok.kod}
                          </Link>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-700 tabular-nums">
                        {formatMiktar(s.miktar)} <span className="text-xs text-slate-400">{s.birim}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-700 tabular-nums">{formatMoney(s.birimFiyat)}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-500 tabular-nums">{s.iskontoOrani ? `%${s.iskontoOrani} · ${formatMoney(x.iskonto)}` : '—'}</td>
                      {!mustahsil && <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-500 tabular-nums">%{s.kdvOrani}</td>}
                      <td className="py-2.5 pr-4 text-right font-medium whitespace-nowrap text-slate-900 tabular-nums">{formatMoney(x.net)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-slate-100 md:hidden">
            {f.satirlar.map((s, i) => {
              const x = faturaSatirHesapla(s);
              const stok = store.stokById(s.stokId);
              return (
                <li key={i} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{s.aciklama}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatMiktar(s.miktar)} {s.birim} × {formatMoney(s.birimFiyat)}
                      {s.iskontoOrani ? ` · isk. %${s.iskontoOrani}` : ''}
                      {!mustahsil && ` · KDV %${s.kdvOrani}`}
                    </p>
                    {stok && <p className="font-mono text-[11px] text-brand-600">{stok.kod}</p>}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 tabular-nums">{formatMoney(x.net)}</p>
                </li>
              );
            })}
          </ul>

          {/* Toplamlar */}
          <div className="border-t border-slate-100 bg-slate-50/60 p-4">
            <dl className="ml-auto max-w-sm space-y-1.5 text-sm">
              <Tutar l={mustahsil ? 'Brüt tutar' : 'Ara toplam'} v={f.toplam.araToplam} />
              {f.toplam.iskontoToplam > 0 && <Tutar l="İskonto" v={-f.toplam.iskontoToplam} />}
              {!mustahsil &&
                [...kdvDagilim.entries()]
                  .sort((a, b) => a[0] - b[0])
                  .map(([oran, d]) => <Tutar key={oran} l={`KDV %${oran} (matrah ${formatMoney(d.matrah)})`} v={d.kdv} />)}
              {mustahsil && (
                <>
                  <Tutar l="Ürün bedeli" v={f.toplam.genelToplam} />
                  <Tutar l={`GV stopajı %${f.stopajOrani ?? 0}`} v={-f.toplam.stopaj} />
                  <Tutar l={`SGK kesintisi %${f.sgkKesintiOrani ?? 0}`} v={-f.toplam.sgkKesinti} />
                </>
              )}
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-2">
                <dt className="font-semibold text-slate-900">{mustahsil ? 'Net ödenecek' : 'Genel toplam'}</dt>
                <dd className="text-lg font-semibold text-slate-900 tabular-nums">{formatMoney(f.toplam.cariTutar)}</dd>
              </div>
            </dl>
          </div>
        </section>

        <aside className="space-y-5">
          {/* Taraf */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm print:shadow-none">
            <h2 className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">{FATURA_TARAF[f.tur].taraf === 'satis' ? 'Alıcı' : 'Satıcı'}</h2>
            {t.cari ? (
              <Link to={`/cari/${t.cari.id}`} className="flex items-center gap-3 rounded-xl p-1 -m-1 hover:bg-slate-50">
                <CariAvatar cari={t.cari} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{t.ad}</p>
                  <p className="font-mono text-xs text-slate-500">{t.alt}</p>
                </div>
              </Link>
            ) : (
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-slate-500">
                  <UsersIcon className="size-[18px]" />
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-900">{t.ad}</p>
                  <p className="text-xs text-slate-500">{t.alt}</p>
                </div>
              </div>
            )}
            {t.cari?.vergiNo && (
              <p className="mt-3 text-xs text-slate-500">
                VKN/TCKN <span className="font-mono text-slate-700">{t.cari.vergiNo}</span>
                {t.cari.vergiDairesi && ` · ${t.cari.vergiDairesi} V.D.`}
              </p>
            )}
          </section>

          <BelgelerKarti islemId={f.islemId} />

          {/* Bağlı kayıtlar */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm print:hidden">
            <h2 className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Oluşan kayıtlar</h2>
            <ul className="space-y-3 text-sm">
              {bagli.cari.map((h) => (
                <Kayit key={h.id} icon={<InvoiceIcon className="size-4" />} tone="bg-brand-50 text-brand-600" to={`/cari/${h.cariId}`}>
                  <span className="font-medium text-slate-900">Cari · {CARI_ISLEM_ETIKET[h.islemTuru]}</span>
                  <span className="text-xs text-slate-500">
                    {h.borc ? `Borç ${formatMoney(h.borc)}` : `Alacak ${formatMoney(h.alacak)}`}
                  </span>
                </Kayit>
              ))}
              {bagli.kasa.map((h) => (
                <Kayit key={h.id} icon={<CashIcon className="size-4" />} tone="bg-emerald-50 text-emerald-600" to="/kasa">
                  <span className="font-medium text-slate-900">
                    {store.kasaById(h.kasaId)?.ad} · {KASA_ISLEM_ETIKET[h.islemTuru]}
                  </span>
                  <span className="text-xs text-slate-500">{h.giris ? `Giriş ${formatMoney(h.giris)}` : `Çıkış ${formatMoney(h.cikis)}`}</span>
                </Kayit>
              ))}
              {bagli.stok.map((h) => {
                const st = store.stokById(h.stokId);
                return (
                  <Kayit key={h.id} icon={<BoxIcon className="size-4" />} tone="bg-sky-50 text-sky-600" to={`/stok/${h.stokId}`}>
                    <span className="truncate font-medium text-slate-900">{st?.ad ?? h.stokId}</span>
                    <span className="flex items-center gap-1.5 text-xs text-slate-500">
                      <HareketBadge tur={h.hareketTuru} />
                      {STOK_HAREKET_YON[h.hareketTuru] === 'giris' ? '+' : '−'}
                      {formatMiktar(h.miktar)} {st?.birim}
                    </span>
                  </Kayit>
                );
              })}
              {bagli.cari.length + bagli.kasa.length + bagli.stok.length === 0 && <li className="text-slate-500">Bağlı kayıt yok.</li>}
            </ul>
            {f.satirlar.some((s) => !s.stokId) && <p className="mt-3 text-[11px] text-slate-400">Stok seçilmeyen satırlar ve hizmetler stok hareketi oluşturmaz.</p>}
          </section>

          {bagli.iadeler.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm print:hidden">
              <h2 className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Bu faturanın iadeleri</h2>
              <ul className="space-y-2 text-sm">
                {bagli.iadeler.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2">
                    <Link to={`/faturalar/${x.id}`} className="font-mono text-brand-700 hover:underline">
                      {x.belgeNo}
                    </Link>
                    <span className="text-slate-500 tabular-nums">
                      {formatTarih(x.tarih)} · {formatMoney(x.toplam.cariTutar)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {bildirim && (
        <div role="status" className="login-enter fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl print:hidden">
          <span className="grid size-5 place-items-center rounded-full bg-emerald-500">
            <CheckIcon className="size-3.5" />
          </span>
          {bildirim}
        </div>
      )}
    </div>
  );
}

function Bilgi({ l, v }: { l: string; v: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-medium text-slate-500">{l}</dt>
      <dd className="font-medium text-slate-900 tabular-nums">{v}</dd>
    </div>
  );
}

function Tutar({ l, v }: { l: string; v: number }) {
  return (
    <div className="flex justify-between gap-3 text-slate-600">
      <dt>{l}</dt>
      <dd className="tabular-nums">{v < 0 ? `− ${formatMoney(-v)}` : formatMoney(v)}</dd>
    </div>
  );
}

function Kayit({ icon, tone, to, children }: { icon: ReactNode; tone: string; to: string; children: ReactNode }) {
  return (
    <li>
      <Link to={to} className="-m-1 flex items-center gap-2.5 rounded-xl p-1 hover:bg-slate-50">
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}>{icon}</span>
        <span className="flex min-w-0 flex-col">{children}</span>
      </Link>
    </li>
  );
}
