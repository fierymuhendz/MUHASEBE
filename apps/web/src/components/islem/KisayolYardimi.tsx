import type { ReactNode } from 'react';
import { KisayolGrubu } from '@/components/IslemMenusu';
import { Kbd } from '@/components/Kbd';
import { Modal } from '@/components/Modal';
import { KISAYOL } from '@/lib/kisayolHaritasi';
import type { IslemGrubu } from './YeniIslemPaneli';

/** Klavye kısayolları penceresi: işlem grupları + genel kısayollar + ortak kural notu. */
export function KisayolYardimi<T extends string>({
  open,
  onClose,
  sayfa,
  gruplar,
  genel,
  secim,
}: {
  open: boolean;
  onClose: () => void;
  /** Alt başlıkta geçen sayfa adı, ör. "Kasa sayfasında". */
  sayfa: string;
  gruplar: IslemGrubu<T>[];
  /** Sayfaya özgü genel kısayollar ("Yeni kasa", "Hareketlerde ara" …). */
  genel: [string, ReactNode][];
  /** 1–9 ile seçilebilen öğe sayısı ve adı (kasa/hesap); 1'den azsa gösterilmez. */
  secim?: { ad: string; adet: number };
}) {
  const adet = secim ? Math.min(secim.adet, 9) : 0;
  return (
    <Modal open={open} onClose={onClose} title="Klavye kısayolları" subtitle={`${sayfa}, bir pencere açık değilken çalışır`} size="lg">
      <div className="grid gap-4 text-sm sm:grid-cols-2">
        {gruplar.map((g) => (
          <KisayolGrubu key={g.baslik} baslik={g.baslik} satirlar={g.ogeler.map((o) => [o.etiket, <Kbd key={o.id} kisayol={o.kisayol} />])} />
        ))}
        <KisayolGrubu
          baslik="Genel"
          satirlar={[
            ...genel,
            ...(secim && secim.adet > 1 ? ([[`${secim.ad} seç (1–${adet})`, <Kbd key="sec">1…{adet}</Kbd>]] as [string, ReactNode][]) : []),
            ['Bu listeyi aç', <Kbd key="?" kisayol={KISAYOL.yardim} />],
            ['Açık pencereyi kapat', <Kbd key="esc">Esc</Kbd>],
          ]}
        />
        <p className="text-xs text-slate-500 sm:col-span-2">
          Kasa, Banka ve Cari kartında aynı tuş her yerde aynı işlemi açar: harf işlemin baş harfidir, <b>Shift</b> ile aynı harf ters yönü açar (tahsilat/ödeme, gelen/giden
          havale, para yatırma/çekme, çek girişi/çıkışı, satış/alış, iade, perakende). <Kbd>Y</Kbd> yeni kayıt, <Kbd>/</Kbd> ara. Türkçe harfler de çalışır (Ç = C, İ = I).
        </p>
      </div>
    </Modal>
  );
}
