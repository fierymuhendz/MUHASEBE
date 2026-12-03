/**
 * Menü ve sayfa tanımları. Yeni bir sayfa eklerken önce buraya ekleyin,
 * ardından router.tsx içinde bileşenini bağlayın.
 */
export interface NavItem {
  path: string;
  label: string;
  icon: string;
  description: string;
  /** Yalnızca yöneticilere gösterilir. */
  adminOnly?: boolean;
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
  { path: '/cari', label: 'Cari', icon: '👥', description: 'Müşteri ve tedarikçi kartları, cari ekstreler' },
  { path: '/kasa', label: 'Kasa', icon: '💵', description: 'Nakit giriş-çıkışları, kasa hareketleri' },
  { path: '/banka', label: 'Banka', icon: '🏦', description: 'Banka hesapları, havale/EFT, virman' },
  { path: '/cek', label: 'Çek', icon: '📝', description: 'Alınan ve verilen çekler, portföy ve vade takibi' },
  { path: '/faturalar', label: 'Fatura', icon: '🧾', description: 'Satış, alış, iade, perakende faturalar ve müstahsil makbuzları' },
  { path: '/stok', label: 'Stok', icon: '📦', description: 'Ürün/hizmet kartları ve stok hareketleri' },
  { path: '/raporlar', label: 'Raporlar', icon: '📈', description: 'Cari, stok, fatura, kasa-banka, çek, KDV, kâr/zarar ve genel raporlar' },
];

export const NAVIGATION: NavGroup[] = [
  {
    title: 'Genel',
    items: [{ path: '/', label: 'Ana Ekran', icon: '🏠', description: 'Özet bakiyeler ve modüller' }],
  },
  { title: 'Modüller', items: MAIN_MODULES },
  {
    title: 'Diğer',
    items: [
      { path: '/zirve-aktar', label: "Zirve'den Aktar", icon: '📥', description: 'Zirve Finansman raporlarından cari, devir, fatura ve fiş aktarımı', adminOnly: true },
      { path: '/son-silinenler', label: 'Son Silinenler', icon: '🗑️', description: 'Silinen kayıtlar, silme açıklamaları ve geri yükleme' },
      { path: '/hesap-plani', label: 'Hesap Planı', icon: '📚', description: 'Tekdüzen hesap planı' },
      { path: '/yevmiye', label: 'Yevmiye Fişleri', icon: '📒', description: 'Mahsup, tahsil ve tediye fişleri' },
      { path: '/kullanicilar', label: 'Kullanıcılar', icon: '👤', description: 'Kullanıcı ekleme ve silme (yönetici)', adminOnly: true },
      { path: '/hesap', label: 'Hesabım', icon: '🔑', description: 'Profil ve şifre değiştirme' },
      { path: '/ayarlar', label: 'Ayarlar', icon: '⚙️', description: 'Firma bilgileri, dönemler' },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAVIGATION.flatMap((g) => g.items);
