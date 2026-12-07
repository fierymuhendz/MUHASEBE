/* Sık yapılan işlemler: mobil alt çubuktaki "+" panelinin listesi.
   Hedef sayfa `?yeni=` parametresiyle ilgili formu hemen açar (lib/yeniParam.ts). */
import { ArrowDownLeftIcon, ArrowUpRightIcon, ChequeIcon, InvoiceIcon, UsersIcon } from '@/components/icons';
import type { NavIcon } from '@/navigation';

export const HIZLI_ISLEMLER: { to: string; etiket: string; Simge: NavIcon }[] = [
  { to: '/faturalar?yeni=satis-faturasi', etiket: 'Yeni fatura', Simge: InvoiceIcon },
  { to: '/kasa?yeni=tahsilat', etiket: 'Kasa tahsilatı', Simge: ArrowDownLeftIcon },
  { to: '/kasa?yeni=odeme', etiket: 'Kasa ödemesi', Simge: ArrowUpRightIcon },
  { to: '/cek?yeni=giris', etiket: 'Çek girişi', Simge: ChequeIcon },
  { to: '/cari?yeni=1', etiket: 'Yeni cari', Simge: UsersIcon },
];
