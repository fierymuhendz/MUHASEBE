/**
 * Menü ve sayfa tanımları. Yeni bir sayfa eklerken önce buraya ekleyin,
 * ardından router.tsx içinde bileşenini bağlayın.
 */
import type { ComponentType } from 'react';
import { BankIcon, BoxIcon, CashIcon, ChartIcon, ChequeIcon, HomeIcon, ImportIcon, InvoiceIcon, SettingsIcon, TrashIcon, UsersIcon } from '@/components/icons';

export type NavIcon = ComponentType<{ className?: string }>;

export interface NavItem {
  path: string;
  label: string;
  icon: NavIcon;
  description: string;
  /** Yalnızca yöneticilere gösterilir. */
  adminOnly?: boolean;
  /** Menüde yer almayan ama bu öğenin altında sayılan sayfalar (menüde bu öğe seçili görünür). */
  altYollar?: string[];
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

/**
 * Ana ekranda büyük kartlar olarak sıralanan modüller (sırası önemlidir).
 * Diğer sayfalardaki yan menüde de "Modüller" grubu olarak görünür.
 */
export const MAIN_MODULES: NavItem[] = [
  { path: '/cari', label: 'Cari', icon: UsersIcon, description: 'Müşteri ve tedarikçi kartları, cari ekstreler' },
  { path: '/kasa', label: 'Kasa', icon: CashIcon, description: 'Nakit giriş-çıkışları, kasa hareketleri' },
  { path: '/banka', label: 'Banka', icon: BankIcon, description: 'Banka hesapları, havale/EFT, virman' },
  { path: '/cek', label: 'Çek', icon: ChequeIcon, description: 'Alınan ve verilen çekler, portföy ve vade takibi' },
  { path: '/faturalar', label: 'Fatura', icon: InvoiceIcon, description: 'Satış, alış, iade, perakende faturalar ve müstahsil makbuzları' },
  { path: '/stok', label: 'Stok', icon: BoxIcon, description: 'Ürün/hizmet kartları ve stok hareketleri' },
  { path: '/raporlar', label: 'Raporlar', icon: ChartIcon, description: 'Genel durum raporu: stok, cari, kasa, banka ve çek durumu' },
];

export const NAVIGATION: NavGroup[] = [
  {
    title: 'Genel',
    items: [{ path: '/', label: 'Ana Ekran', icon: HomeIcon, description: 'Özet bakiyeler ve modüller' }],
  },
  { title: 'Modüller', items: MAIN_MODULES },
  {
    title: 'Diğer',
    items: [
      { path: '/zirve-aktar', label: "Zirve'den Aktar", icon: ImportIcon, description: 'Zirve Finansman raporlarından cari, devir, fatura ve fiş aktarımı', adminOnly: true },
      { path: '/son-silinenler', label: 'Son Silinenler', icon: TrashIcon, description: 'Silinen kayıtlar, silme açıklamaları ve geri yükleme' },
      {
        path: '/ayarlar',
        label: 'Ayarlar',
        icon: SettingsIcon,
        description: 'Hesabım, kullanıcılar, görünüm ve çalışma yılları',
        altYollar: ['/hesap', '/kullanicilar'],
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAVIGATION.flatMap((g) => g.items);
