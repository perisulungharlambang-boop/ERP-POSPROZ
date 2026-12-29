import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  fetchAccountingDepartmentTasks,
  fetchAdminDepartmentTasks,
  fetchWarehouseDepartmentTasks,
  type AccountingDepartmentTasks,
  type AdminDepartmentTasks,
  type WarehouseDepartmentTasks,
} from '@/src/features/dashboard/api';
import { getDepartmentId, type ModuleId } from '@/src/features/auth/permissions';
import type { UserRole } from '@/src/types/database';
import type { ReferenceData } from '@/src/features/shared/api';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import {
  extractPgError,
  formatDate,
  formatIDR,
  formatQty,
  invoiceRemaining,
  purchaseRemaining,
} from '@/src/lib/format';

interface DepartmentDashboardViewProps {
  role: UserRole;
  refs: ReferenceData;
  onNavigate: (moduleId: ModuleId) => void;
  allowedModules: ModuleId[];
}

function TaskSection({
  title,
  count,
  children,
}: {
  title: string;
  count: number | string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{count}</span>
      </div>
      <div>{children}</div>
    </section>
  );
}

export function DepartmentDashboardView({
  role,
  refs,
  onNavigate,
  allowedModules,
}: DepartmentDashboardViewProps) {
  const department = getDepartmentId(role);
  const showAdmin = department === 'admin' || department === 'owner';
  const showWarehouse = department === 'gudang' || department === 'owner';
  const showAccounting = department === 'accounting' || department === 'owner';
  const [adminTasks, setAdminTasks] = useState<AdminDepartmentTasks | null>(null);
  const [warehouseTasks, setWarehouseTasks] = useState<WarehouseDepartmentTasks | null>(null);
  const [accountingTasks, setAccountingTasks] = useState<AccountingDepartmentTasks | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function load() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [adminData, warehouseData, accountingData] = await Promise.all([
        showAdmin ? fetchAdminDepartmentTasks() : Promise.resolve(null),
        showWarehouse
          ? fetchWarehouseDepartmentTasks(refs.stockBalances)
          : Promise.resolve(null),
        showAccounting ? fetchAccountingDepartmentTasks() : Promise.resolve(null),
      ]);
      setAdminTasks(adminData);
      setWarehouseTasks(warehouseData);
      setAccountingTasks(accountingData);
    } catch (error) {
      setErrorMsg(extractPgError(error));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const customers = new Map(refs.customers.map((customer) => [
    customer.id,
    customer.name,
  ]));
  const products = new Map(refs.products.map((product) => [
    product.id,
    `${product.sku} — ${product.name}`,
  ]));
  const suppliers = new Map(refs.suppliers.map((supplier) => [
    supplier.id,
    supplier.name,
  ]));
  const warehouses = new Map(refs.warehouses.map((warehouse) => [
    warehouse.id,
    warehouse.name,
  ]));
  const allowed = (moduleId: ModuleId) => allowedModules.includes(moduleId);

  return (
    <div>
      <PageHeader
        title={`Dashboard ${department === 'gudang' ? 'Gudang' : department === 'accounting' ? 'Accounting' : department === 'owner' ? 'Owner' : department === 'sales' ? 'Sales' : department === 'collector' ? 'Penagihan' : 'Admin'}`}
        subtitle="Tugas Hari Ini"
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={isLoading}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            Perbarui
          </button>
        }
      />

      {errorMsg && (
        <div className="mb-5">
          <FeedbackBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {showAdmin && (
          <>
            <TaskSection
              title="Invoice draft belum dicetak"
              count={isLoading ? '...' : adminTasks?.unprintedDrafts.length ?? 0}
            >
              {isLoading ? (
                <p className="p-5 text-sm text-slate-500">Memuat antrean invoice...</p>
              ) : adminTasks?.unprintedDrafts.length ? (
                <div className="divide-y divide-slate-100">
                  {adminTasks.unprintedDrafts.slice(0, 8).map((invoice) => (
                    <button
                      type="button"
                      key={invoice.id}
                      onClick={() => onNavigate('sales-invoices')}
                      className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50"
                    >
                      <span>
                        <span className="block font-mono text-xs font-medium text-slate-900">{invoice.invoice_number}</span>
                        <span className="mt-1 block text-xs text-slate-500">{customers.get(invoice.customer_id) ?? '-'} · {formatDate(invoice.invoice_date)}</span>
                      </span>
                      <span className="text-xs font-medium text-teal-700">Buka untuk cetak</span>
                    </button>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-500">Tidak ada invoice draft yang menunggu dicetak.</p>}
            </TaskSection>

            <TaskSection
              title="Penjualan hari ini"
              count={isLoading ? '...' : adminTasks?.todaySales.length ?? 0}
            >
              <div className="px-5 py-4">
                <div className="text-xl font-semibold font-mono text-slate-900">
                  {isLoading ? '...' : formatIDR(adminTasks?.todaySalesTotal ?? 0)}
                </div>
                <div className="mt-3 divide-y divide-slate-100">
                  {(adminTasks?.todaySales ?? []).slice(0, 6).map((invoice) => (
                    <div key={invoice.id} className="flex justify-between gap-3 py-2 text-xs">
                      <span className="font-mono text-slate-700">{invoice.invoice_number}</span>
                      <span className="text-slate-600">{formatIDR(invoice.total_amount)}</span>
                    </div>
                  ))}
                </div>
                {allowed('credit-sale') && (
                  <button type="button" onClick={() => onNavigate('credit-sale')} className="mt-3 text-xs font-medium text-teal-700 hover:underline">
                    Buat invoice
                  </button>
                )}
              </div>
            </TaskSection>
          </>
        )}

        {showWarehouse && (
          <>
            <TaskSection
              title="Surat jalan menunggu konfirmasi keluar"
              count={isLoading ? '...' : warehouseTasks?.pendingDeliveryOrders.length ?? 0}
            >
              {isLoading ? (
                <p className="p-5 text-sm text-slate-500">Memuat surat jalan...</p>
              ) : warehouseTasks?.pendingDeliveryOrders.length ? (
                <div className="divide-y divide-slate-100">
                  {warehouseTasks.pendingDeliveryOrders.slice(0, 8).map((order) => (
                    <button
                      type="button"
                      key={order.id}
                      onClick={() => onNavigate('delivery-order')}
                      className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50"
                    >
                      <span className="font-mono text-xs font-medium text-slate-900">{order.do_number}</span>
                      <span className="text-xs text-slate-600">{customers.get(order.customer_id) ?? '-'} · {formatDate(order.delivery_date)}</span>
                    </button>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-500">Tidak ada surat jalan yang menunggu konfirmasi.</p>}
            </TaskSection>

            <TaskSection
              title="Penerimaan barang belum dicek"
              count={isLoading ? '...' : warehouseTasks?.pendingReceipts.length ?? 0}
            >
              {isLoading ? (
                <p className="p-5 text-sm text-slate-500">Memuat antrean penerimaan...</p>
              ) : warehouseTasks?.pendingReceipts.length ? (
                <div className="divide-y divide-slate-100">
                  {warehouseTasks.pendingReceipts.slice(0, 8).map((receipt) => (
                    <button
                      type="button"
                      key={receipt.id}
                      onClick={() => onNavigate('receiving')}
                      className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50"
                    >
                      <span>
                        <span className="block font-mono text-xs font-medium text-slate-900">{receipt.invoice_number}</span>
                        <span className="mt-1 block text-xs text-slate-500">{suppliers.get(receipt.supplier_id) ?? '-'} · {receipt.warehouse_id ? warehouses.get(receipt.warehouse_id) ?? '-' : '-'}</span>
                      </span>
                      <span className="text-xs font-medium text-teal-700">Periksa</span>
                    </button>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-500">Tidak ada penerimaan barang yang menunggu pemeriksaan.</p>}
            </TaskSection>

            <TaskSection
              title="Stok kritis (qty tersedia 0 atau kurang)"
              count={isLoading ? '...' : warehouseTasks?.lowStock.length ?? 0}
            >
              {isLoading ? (
                <p className="p-5 text-sm text-slate-500">Memuat saldo stok...</p>
              ) : warehouseTasks?.lowStock.length ? (
                <div className="divide-y divide-slate-100">
                  {warehouseTasks.lowStock.slice(0, 8).map((balance) => (
                    <div key={`${balance.warehouse_id}-${balance.product_id}-${balance.condition}`} className="flex justify-between gap-3 px-5 py-3 text-xs">
                      <span className="text-slate-700">{products.get(balance.product_id) ?? '-'} · {warehouses.get(balance.warehouse_id) ?? '-'}</span>
                      <span className="font-mono font-medium text-red-700">{formatQty(Number(balance.qty_on_hand) - Number(balance.qty_reserved))}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-500">Tidak ada stok dengan qty tersedia 0 atau kurang.</p>}
            </TaskSection>

          </>
        )}

        {showAccounting && (
          <>
            <TaskSection
              title="Piutang jatuh tempo hari ini"
              count={isLoading ? '...' : accountingTasks?.dueReceivables.length ?? 0}
            >
              {isLoading ? (
                <p className="p-5 text-sm text-slate-500">Memuat piutang...</p>
              ) : accountingTasks?.dueReceivables.length ? (
                <div className="divide-y divide-slate-100">
                  {accountingTasks.dueReceivables.slice(0, 8).map((invoice) => (
                    <button key={invoice.id} type="button" onClick={() => onNavigate('receivables')} className="flex w-full justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50">
                      <span className="text-xs text-slate-700">{invoice.invoice_number} · {customers.get(invoice.customer_id) ?? '-'}</span>
                      <span className="font-mono text-xs font-medium">{formatIDR(invoiceRemaining(invoice))}</span>
                    </button>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-500">Tidak ada piutang jatuh tempo hari ini.</p>}
            </TaskSection>

            <TaskSection
              title="Pembayaran menunggu verifikasi"
              count={isLoading ? '...' : accountingTasks?.pendingPayments.length ?? 0}
            >
              {isLoading ? (
                <p className="p-5 text-sm text-slate-500">Memuat pembayaran...</p>
              ) : accountingTasks?.pendingPayments.length ? (
                <div className="divide-y divide-slate-100">
                  {accountingTasks.pendingPayments.slice(0, 8).map((payment) => (
                    <button key={payment.id} type="button" onClick={() => onNavigate('payments-in')} className="flex w-full justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50">
                      <span className="text-xs text-slate-700">{payment.payment_number} · {formatDate(payment.payment_date)}</span>
                      <span className="font-mono text-xs font-medium">{formatIDR(payment.amount)}</span>
                    </button>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-500">Tidak ada pembayaran yang menunggu verifikasi.</p>}
            </TaskSection>

            <TaskSection
              title="Hutang supplier jatuh tempo"
              count={isLoading ? '...' : accountingTasks?.duePayables.length ?? 0}
            >
              {isLoading ? (
                <p className="p-5 text-sm text-slate-500">Memuat hutang supplier...</p>
              ) : accountingTasks?.duePayables.length ? (
                <div className="divide-y divide-slate-100">
                  {accountingTasks.duePayables.slice(0, 8).map((invoice) => (
                    <button key={invoice.id} type="button" onClick={() => onNavigate('payments-out')} className="flex w-full justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50">
                      <span className="text-xs text-slate-700">{invoice.invoice_number} · {suppliers.get(invoice.supplier_id) ?? '-'}</span>
                      <span className="font-mono text-xs font-medium">{formatIDR(purchaseRemaining(invoice))}</span>
                    </button>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-500">Tidak ada hutang supplier jatuh tempo hari ini.</p>}
            </TaskSection>
          </>
        )}
      </div>
    </div>
  );
}
