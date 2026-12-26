import type { UserRole } from '@/src/types/database';

export type ModuleId =
  | 'dashboard'
  | 'credit-sale'
  | 'delivery-order'
  | 'cash-sale'
  | 'sales-invoices'
  | 'payments-in'
  | 'exchange'
  | 'purchases'
  | 'payments-out'
  | 'sales-returns'
  | 'collector'
  | 'inventory'
  | 'catalog'
  | 'ledger'
  | 'masters';

export interface NavItem {
  id: ModuleId;
  label: string;
  group: 'Operasional' | 'Penjualan & Piutang' | 'Pembelian & Retur' | 'Pengawasan';
  roles: UserRole[];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  finance: 'Finance',
  warehouse: 'Gudang',
  sales: 'Sales',
  collector: 'Collector',
};

/**
 * Navigation and route guard matrix strictly mirroring PRD Baseline Draft-7 Final & AGENT.md §5.
 * Note: Hiding menus is UX only; RPCs enforce role authorization in PostgreSQL.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Ringkasan',
    group: 'Operasional',
    roles: ['owner', 'admin', 'finance', 'warehouse', 'sales'],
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
    roles: ['owner', 'admin', 'warehouse'],
  },
  {
    id: 'cash-sale',
    label: 'Penjualan Tunai',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin', 'finance'],
  },
  {
    id: 'sales-invoices',
    label: 'Invoice & Void',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin', 'finance'],
  },
  {
    id: 'payments-in',
    label: 'Verifikasi Bayar',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin', 'finance'],
  },
  {
    id: 'exchange',
    label: 'Tukar Faktur',
    group: 'Penjualan & Piutang',
    roles: ['owner', 'admin', 'finance'],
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
    roles: ['owner', 'admin', 'finance', 'warehouse'],
  },
  {
    id: 'payments-out',
    label: 'Bayar Supplier',
    group: 'Pembelian & Retur',
    roles: ['owner', 'admin', 'finance'],
  },
  {
    id: 'sales-returns',
    label: 'Retur Penjualan',
    group: 'Pembelian & Retur',
    roles: ['owner', 'admin', 'finance', 'warehouse'],
  },
  {
    id: 'inventory',
    label: 'Stok Gudang',
    group: 'Pengawasan',
    roles: ['owner', 'admin', 'finance', 'warehouse'],
  },
  {
    id: 'catalog',
    label: 'Produk & Toko',
    group: 'Pengawasan',
    roles: ['sales'],
  },
  {
    id: 'ledger',
    label: 'Buku Besar',
    group: 'Pengawasan',
    roles: ['owner', 'admin', 'finance'],
  },
  {
    id: 'masters',
    label: 'Master Data',
    group: 'Pengawasan',
    roles: ['owner', 'admin'],
  },
];

export function getAllowedNavItems(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function canAccessModule(role: UserRole, moduleId: ModuleId): boolean {
  const item = NAV_ITEMS.find((entry) => entry.id === moduleId);
  return item ? item.roles.includes(role) : false;
}

export function getDefaultModuleForRole(role: UserRole): ModuleId {
  if (role === 'collector') return 'collector';
  return 'dashboard';
}
