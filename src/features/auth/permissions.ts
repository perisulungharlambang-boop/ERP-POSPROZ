import type { UserRole } from '@/src/types/database';

export type ModuleId =
  | 'dashboard'
  | 'credit-sale'
  | 'delivery-order'
  | 'cash-sale'
  | 'sales-invoices'
  | 'receivables'
  | 'invoice-review'
  | 'leadership-report'
  | 'daily-cash'
  | 'payments-in'
  | 'exchange'
  | 'purchases'
  | 'payments-out'
  | 'sales-returns'
  | 'collector'
  | 'inventory'
  | 'catalog'
  | 'ledger'
  | 'masters'
  | 'admin-reports'
  | 'warehouse-reports'
  | 'accounting-reports'
  | 'receiving';

export type DepartmentId = 'admin' | 'gudang' | 'accounting' | 'owner' | 'sales' | 'collector';

export interface NavItem {
  id: ModuleId;
  label: string;
  group: 'Operasional' | 'Penjualan & Piutang' | 'Pembelian & Retur' | 'Pengawasan';
  roles: UserRole[];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  accounting: 'Accounting',
  gudang: 'Gudang',
  finance: 'Accounting',
  warehouse: 'Gudang',
  sales: 'Sales',
  collector: 'Collector',
};

function canonicalRole(role: UserRole): UserRole {
  if (role === 'finance') return 'accounting';
  if (role === 'warehouse') return 'gudang';
  return role;
}

export function getDepartmentId(role: UserRole): DepartmentId {
  if (role === 'owner') return 'owner';
  if (role === 'admin') return 'admin';
  if (role === 'accounting' || role === 'finance') return 'accounting';
  if (role === 'gudang' || role === 'warehouse') return 'gudang';
  return role;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    group: 'Operasional',
    roles: ['owner', 'admin', 'accounting', 'gudang', 'sales', 'collector'],
  },
  {
    id: 'credit-sale',
    label: 'Penjualan Kredit',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin', 'sales'],
  },
  {
    id: 'delivery-order',
    label: 'Surat Jalan',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'gudang'],
  },
  {
    id: 'cash-sale',
    label: 'Penjualan Tunai',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin'],
  },
  {
    id: 'daily-cash',
    label: 'Kas Harian',
    group: 'Operasional',
    roles: ['owner', 'admin'],
  },
  {
    id: 'invoice-review',
    label: 'Pemeriksaan Invoice',
    group: 'Pengawasan',
    roles: ['owner', 'accounting'],
  },
  {
    id: 'leadership-report',
    label: 'Laporan Pimpinan',
    group: 'Pengawasan',
    roles: ['owner', 'accounting'],
  },
  {
    id: 'sales-invoices',
    label: 'Invoice & Void',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin'],
  },
  {
    id: 'receivables',
    label: 'Piutang',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'accounting'],
  },
  {
    id: 'payments-in',
    label: 'Catat Pembayaran',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'accounting'],
  },
  {
    id: 'exchange',
    label: 'Tukar Faktur',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin'],
  },
  {
    id: 'collector',
    label: 'Penagihan',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin', 'collector'],
  },
  {
    id: 'purchases',
    label: 'Pembelian',
    group: 'Pembelian & Retur',
    roles: ['owner', 'admin', 'accounting'],
  },
  {
    id: 'payments-out',
    label: 'Bayar Supplier',
    group: 'Pembelian & Retur',
    roles: ['owner', 'accounting'],
  },
  {
    id: 'sales-returns',
    label: 'Retur Penjualan',
    group: 'Pembelian & Retur',
    roles: ['owner', 'admin'],
  },
  {
    id: 'inventory',
    label: 'Stok Gudang',
    group: 'Pengawasan',
    roles: ['owner'],
  },
  {
    id: 'catalog',
    label: 'Produk & Toko',
    group: 'Pengawasan',
    roles: ['owner', 'sales'],
  },
  {
    id: 'ledger',
    label: 'Buku Besar',
    group: 'Pengawasan',
    roles: ['owner', 'accounting'],
  },
  {
    id: 'masters',
    label: 'Master Data',
    group: 'Pengawasan',
    roles: ['owner', 'admin'],
  },
  {
    id: 'admin-reports',
    label: 'Laporan Admin',
    group: 'Pengawasan',
    roles: ['owner', 'admin'],
  },
  {
    id: 'warehouse-reports',
    label: 'Laporan Gudang',
    group: 'Pengawasan',
    roles: ['owner', 'gudang'],
  },
  {
    id: 'receiving',
    label: 'Penerimaan Barang',
    group: 'Operasional',
    roles: ['owner', 'gudang'],
  },
  {
    id: 'accounting-reports',
    label: 'Laporan Accounting',
    group: 'Pengawasan',
    roles: ['owner', 'accounting'],
  },
];

export function getAllowedNavItems(role: UserRole): NavItem[] {
  const normalizedRole = canonicalRole(role);
  if (normalizedRole === 'owner') return NAV_ITEMS;
  return NAV_ITEMS.filter((item) => item.roles.includes(normalizedRole));
}

export function canAccessModule(role: UserRole, moduleId: ModuleId): boolean {
  if (canonicalRole(role) === 'owner') return NAV_ITEMS.some((item) => item.id === moduleId);
  const item = NAV_ITEMS.find((entry) => entry.id === moduleId);
  return item ? item.roles.includes(canonicalRole(role)) : false;
}

export function getDefaultModuleForRole(role: UserRole): ModuleId {
  if (canonicalRole(role) === 'collector') return 'collector';
  return 'dashboard';
}
