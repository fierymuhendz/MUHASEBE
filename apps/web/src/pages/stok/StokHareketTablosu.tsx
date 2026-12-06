/* Stok hareketleri tablosu: masaüstünde tablo, mobilde kart listesi. Liste sayfası ve stok kartı ortak kullanır. */
import { Link } from 'react-router-dom';
import { STOK_HAREKET_YON, formatMoney, type StokHareket, type StokKart } from '@muhasebe/shared';
import { formatTarih } from '@/components/form';
import { BelgeIsareti, IslemMenusu, useSilme } from '@/components/silme/SilmeProvider';
import { useCariStore } from '@/data/cariStore';
import { cariAdi } from '../cari/cariUi';
import { HareketBadge, Miktar } from './stokUi';

export type TabloSatiri = StokHareket & { kalan?: number; deger?: number };

export function StokHareketTablosu({ satirlar, stokSutunu = true, kalanSutunu = false }: { satirlar: TabloSatiri[]; stokSutunu?: boolean; kalanSutunu?: boolean }) {
  const store = useCariStore();
  const silme = useSilme();
  const stok = (id: string) => store.stokById(id) as StokKart | undefined;

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="bg-slate-50/70 text-left text-xs font-medium text-slate-500">
            <tr>
              <th className="py-2.5 pl-4 font-medium">Tarih</th>
              <th className="px-3 py-2.5 font-medium">Belge</th>
              {stokSutunu && <th className="px-3 py-2.5 font-medium">Stok</th>}
              <th className="px-3 py-2.5 font-medium">Cari</th>
              <th className="px-3 py-2.5 font-medium">Hareket</th>
              <th className="px-3 py-2.5 text-right font-medium">Giriş</th>
              <th className="px-3 py-2.5 text-right font-medium">Çıkış</th>
              {kalanSutunu && <th className="px-3 py-2.5 text-right font-medium">Kalan</th>}
              <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Birim fiyat</th>
              <th className={`py-2.5 text-right font-medium ${kalanSutunu ? 'px-3' : 'pr-4'}`}>Tutar</th>
              {kalanSutunu && <th className="py-2.5 pr-4 text-right font-medium">Stok değeri</th>}
              <th className="w-12" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {satirlar.map((h) => {
              const st = stok(h.stokId);
              const cari = store.cariById(h.cariId);
              const giris = STOK_HAREKET_YON[h.hareketTuru] === 'giris';
              return (
                <tr key={h.id} {...silme.hedef({ tur: 'islem', islemId: h.islemId })} className="hover:bg-slate-50/60">
                  <td className="py-2.5 pl-4 whitespace-nowrap text-slate-600 tabular-nums">{formatTarih(h.tarih)}</td>
                  <td className="px-3 py-2.5">
                    {(() => {
                      const f = store.faturaOfIslem(h.islemId);
                      return f ? (
                        <Link to={`/faturalar/${f.id}`} className="font-mono text-xs text-brand-600 hover:underline">
                          {h.belgeNo}
                        </Link>
                      ) : (
                        <p className="font-mono text-xs text-slate-700">{h.belgeNo}</p>
                      );
                    })()}
                    <BelgeIsareti islemId={h.islemId} />
                    <p className="max-w-48 truncate text-xs text-slate-400">{h.aciklama}</p>
                  </td>
                  {stokSutunu && (
                    <td className="px-3 py-2.5">
                      {st ? (
                        <Link to={`/stok/${st.id}`} className="block max-w-56 hover:text-brand-700">
                          <span className="block truncate font-medium text-slate-900">{st.ad}</span>
                          <span className="font-mono text-xs text-slate-400">{st.kod}</span>
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                  )}
                  <td className="px-3 py-2.5">
                    {cari ? (
                      <Link to={`/cari/${cari.id}`} className="block max-w-48 truncate text-slate-700 hover:text-brand-700">
                        {cariAdi(cari)}
                      </Link>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <HareketBadge tur={h.hareketTuru} />
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-emerald-700">{giris ? <Miktar m={h.miktar} birim={st?.birim} /> : <Miktar m={0} />}</td>
                  <td className="px-3 py-2.5 text-right font-medium text-rose-700">{!giris ? <Miktar m={h.miktar} birim={st?.birim} /> : <Miktar m={0} />}</td>
                  {kalanSutunu && <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{h.kalan != null ? <Miktar m={h.kalan} /> : null}</td>}
                  <td className="hidden px-3 py-2.5 text-right text-slate-500 tabular-nums lg:table-cell">{h.birimFiyat ? formatMoney(h.birimFiyat) : '—'}</td>
                  <td className={`py-2.5 text-right font-medium text-slate-900 tabular-nums ${kalanSutunu ? 'px-3' : 'pr-4'}`}>{h.tutar ? formatMoney(h.tutar) : '—'}</td>
                  {kalanSutunu && <td className="py-2.5 pr-4 text-right text-slate-600 tabular-nums">{h.deger != null ? formatMoney(h.deger) : null}</td>}
                  <td className="py-2.5 pr-2 text-right">
                    <IslemMenusu hedef={{ tur: 'islem', islemId: h.islemId }} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-slate-100 md:hidden">
        {satirlar.map((h) => {
          const st = stok(h.stokId);
          const cari = store.cariById(h.cariId);
          const giris = STOK_HAREKET_YON[h.hareketTuru] === 'giris';
          return (
            <li key={h.id} {...silme.hedef({ tur: 'islem', islemId: h.islemId })} className="flex gap-3 py-3 pr-2 pl-4">
              <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl text-sm font-semibold ${giris ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`} aria-hidden>
                {giris ? '↓' : '↑'}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate text-sm font-medium text-slate-900">{stokSutunu ? (st?.ad ?? '—') : h.aciklama}</p>
                  <p className={`shrink-0 text-sm font-semibold tabular-nums ${giris ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {giris ? '+' : '−'}
                    <Miktar m={h.miktar} birim={st?.birim} />
                  </p>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {formatTarih(h.tarih)} · <span className="font-mono">{h.belgeNo}</span>
                  <BelgeIsareti islemId={h.islemId} className="ml-1" />
                  {cari && <> · {cariAdi(cari)}</>}
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <HareketBadge tur={h.hareketTuru} />
                  <span className="text-xs text-slate-600 tabular-nums">
                    {h.tutar ? formatMoney(h.tutar) : ''}
                    {kalanSutunu && h.kalan != null && <span className="ml-2 text-slate-400">Kalan {<Miktar m={h.kalan} />}</span>}
                  </span>
                </div>
              </div>
              <IslemMenusu hedef={{ tur: 'islem', islemId: h.islemId }} className="-mt-1" />
            </li>
          );
        })}
      </ul>
    </>
  );
}
