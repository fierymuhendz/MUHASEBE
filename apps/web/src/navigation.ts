/**
 * Menü ve sayfa tanımları. Yeni bir sayfa eklerken önce buraya ekleyin,
 * ardından router.tsx içinde bileşenini bağlayın.
 */
export interface NavItem {
  path: string;
  label: string;
  icon: string;
  description: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAVIGATION: NavGroup[] = [
  {
    title: 'Genel',
    items: [
      { path: '/', label: 'Gösterge Paneli', icon: '📊', description: 'Özet bakiye, tahsilat ve ödemeler' },
    ],
  },
  {
    title: 'Ticari',
    items: [
      { path: '/cari', label: 'Cari Hesaplar', icon: '👥', description: 'Müşteri ve tedarikçi kartları, cari ekstreler' },
      { path: '/faturalar', label: 'Faturalar', icon: '🧾', description: 'Satış ve alış faturaları' },
      { path: '/stok', label: 'Stok', icon: '📦', description: 'Ürün/hizmet kartları ve stok hareketleri' },
    ],
  },
  {
    title: 'Finans',
    items: [
      { path: '/kasa-banka', label: 'Kasa & Banka', icon: '🏦', description: 'Kasa ve banka hesapları, tahsilat/ödeme' },
    ],
  },
  {
    title: 'Muhasebe',
    items: [
      { path: '/hesap-plani', label: 'Hesap Planı', icon: '📚', description: 'Tekdüzen hesap planı' },
      { path: '/yevmiye', label: 'Yevmiye Fişleri', icon: '📒', description: 'Mahsup, tahsil ve tediye fişleri' },
      { path: '/raporlar', label: 'Raporlar', icon: '📈', description: 'Mizan, bilanço, gelir tablosu, KDV' },
    ],
  },
  {
    title: 'Sistem',
    items: [
      { path: '/ayarlar', label: 'Ayarlar', icon: '⚙️', description: 'Firma bilgileri, kullanıcılar, dönemler' },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAVIGATION.flatMap((g) => g.items);
