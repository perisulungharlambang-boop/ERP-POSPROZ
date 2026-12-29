import { useEffect, useMemo, useState } from 'react';
import { Printer, RefreshCw } from 'lucide-react';
import type { ModuleId } from '@/src/features/auth/permissions';
import type { ReferenceData } from '@/src/features/shared/api';
import type { PurchaseInvoice, SalesInvoice } from '@/src/types/database';
import {
  fetchDepartmentReportData,
  type AdminReportInvoice,
  type DepartmentReportData,
} from '@/src/features/reports/api';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import {
  extractPgError,
  formatDate,
  formatIDR,
  formatQty,
  invoiceRemaining,
  purchaseRemaining,
  todayISO,
} from '@/src/lib/format';

interface DepartmentReportsViewProps {
  moduleId: ModuleId;
  refs: ReferenceData;
}

function monthStart() {
  return `${todayISO().slice(0, 7)}-01`;
}

function sum<T>(rows: T[], value: (row: T) => number) {
  return rows.reduce((total, row) => total + value(row), 0);
}

function groupBy<T>(
  rows: T[],
  key: (row: T) => string,
  value: (row: T) => number,
) {
  const grouped = new Map<string, { count: number; total: number }>();
  rows.forEach((row) => {
    const name = key(row);
    const current = grouped.get(name) ?? { count: 0, total: 0 };
    current.count += 1;
    current.total += value(row);
    grouped.set(name, current);
  });
  return [...grouped.entries()].sort((a, b) => b[1].total - a[1].total);
}

function ageBucket(dueDate: string | null, through: string) {
  if (!dueDate) return 'Belum jatuh tempo';
  const daysLate = Math.floor(
    (Date.parse(`${through}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) /
      86_400_000,
  );
  if (daysLate <= 0) return 'Belum jatuh tempo';
  if (daysLate <= 30) return '1–30 hari';
  if (daysLate <= 60) return '31–60 hari';
  if (daysLate <= 90) return '61–90 hari';
  return '>90 hari';
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-2 text-lg font-semibold font-mono tabular-nums text-slate-900">{value}</div>
    </div>
  );
}

function ReportTable({
  title,
  headers,
  rows,
}: {
  title: string;
  headers: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-600">
              {headers.map((header) => <th key={header} className="px-4 py-2.5">{header}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length ? rows.map((row, index) => (
              <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex} className="px-4 py-2.5 text-xs text-slate-700">{cell}</td>)}</tr>
            )) : (
              <tr><td colSpan={headers.length} className="px-4 py-8 text-center text-xs text-slate-500">Tidak ada data pada periode ini.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function DepartmentReportsView({ moduleId, refs }: DepartmentReportsViewProps) {
  const [from, setFrom] = useState(monthStart);
  const [through, setThrough] = useState(todayISO);
  const [data, setData] = useState<DepartmentReportData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function load() {
    if (from > through) {
      setErrorMsg('Tanggal awal tidak boleh melewati tanggal akhir.');
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      setData(await fetchDepartmentReportData(moduleId, from, through));
    } catch (error) {
      setErrorMsg(extractPgError(error));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [moduleId]);

  const customerNames = new Map(refs.customers.map((customer) => [customer.id, customer.name]));
  const supplierNames = new Map(refs.suppliers.map((supplier) => [supplier.id, supplier.name]));
  const productNames = new Map(refs.products.map((product) => [product.id, `${product.sku} — ${product.name}`]));
  const warehouseNames = new Map(refs.warehouses.map((warehouse) => [warehouse.id, warehouse.name]));

  const activeSales = (data?.salesInvoices ?? []).filter((invoice) => invoice.status !== 'void');
  const salesByCustomer = useMemo(
    () => groupBy(activeSales, (invoice) => customerNames.get(invoice.customer_id) ?? 'Customer tidak diketahui', (invoice) => Number(invoice.total_amount)),
    [data, refs.customers],
  );
  const salesByCreator = useMemo(
    () => groupBy(activeSales, (invoice) => invoice.created_by ? data?.creatorNames.get(invoice.created_by) ?? 'Pembuat tidak diketahui' : 'Tidak tercatat', (invoice) => Number(invoice.total_amount)),
    [data],
  );
  const receivables = (data?.receivables ?? []).filter((invoice) => invoiceRemaining(invoice) > 0);
  const payables = (data?.payables ?? []).filter((invoice) => purchaseRemaining(invoice) > 0);
  const agingBuckets = ['Belum jatuh tempo', '1–30 hari', '31–60 hari', '61–90 hari', '>90 hari'];
  const agingRows = agingBuckets.map((bucket) => [
    bucket,
    formatIDR(sum(receivables.filter((invoice) => ageBucket(invoice.due_date, through) === bucket), invoiceRemaining)),
    formatIDR(sum(payables.filter((invoice) => ageBucket(invoice.due_date, through) === bucket), purchaseRemaining)),
  ]);
  const title =
    moduleId === 'admin-reports'
      ? 'Laporan Admin'
      : moduleId === 'warehouse-reports'
        ? 'Laporan Gudang'
        : 'Laporan Accounting';

  const damagedBalances = refs.stockBalances.filter((balance) => balance.condition === 'damaged');
  const stockMovements = data?.stockMovements ?? [];
  const journalEntryIds = new Set((data?.journalEntries ?? []).map((entry) => entry.id));
  const journalLines = (data?.journalLines ?? []).filter((line) => journalEntryIds.has(line.journal_entry_id));
  const accountNames = new Map((data?.accounts ?? []).map((account) => [account.id, `${account.code} — ${account.name}`]));
  const profitSales = sum(data?.profitSalesInvoices ?? [], (invoice) => Number(invoice.subtotal_amount));
  const costOfGoodsSold = sum(
    data?.profitSalesItems ?? [],
    (item) => Number(item.qty) * Number(item.cost_price),
  );

  return (
    <div>
      <PageHeader
        title={title}
        subtitle="Laporan dapat difilter berdasarkan tanggal dan dicetak."
        actions={
          <button type="button" onClick={() => window.print()} className="h-9 px-3 rounded-lg bg-teal-700 text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-teal-800 print:hidden">
            <Printer className="h-3.5 w-3.5" />
            Cetak
          </button>
        }
      />

      <div className="mb-5 flex flex-wrap items-end gap-3 print:hidden">
        <label className="text-xs font-medium text-slate-600">
          Dari
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 block h-9 rounded-lg border border-slate-300 px-2.5 font-mono text-xs" />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Sampai
          <input type="date" value={through} onChange={(event) => setThrough(event.target.value)} className="mt-1 block h-9 rounded-lg border border-slate-300 px-2.5 font-mono text-xs" />
        </label>
        <button type="button" onClick={() => void load()} disabled={isLoading} className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Tampilkan
        </button>
      </div>
      <p className="hidden print:block mb-4 text-sm text-slate-600">Periode: {formatDate(from)} – {formatDate(through)}</p>

      {errorMsg && <div className="mb-5 print:hidden"><FeedbackBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} /></div>}
      {isLoading && <p className="mb-4 text-xs text-slate-500">Memuat laporan...</p>}

      {moduleId === 'admin-reports' && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Metric label="Penjualan (tidak termasuk void)" value={formatIDR(sum(activeSales, (invoice) => Number(invoice.total_amount)))} />
            <Metric label="Invoice" value={String(activeSales.length)} />
            <Metric label="Invoice void" value={String(data.salesInvoices.length - activeSales.length)} />
          </div>
          <ReportTable title="Penjualan per salesman / pembuat invoice" headers={['Pembuat invoice', 'Invoice', 'Total']} rows={salesByCreator.map(([name, value]) => [name, value.count, formatIDR(value.total)])} />
          <ReportTable title="Penjualan per customer" headers={['Customer', 'Invoice', 'Total']} rows={salesByCustomer.map(([name, value]) => [name, value.count, formatIDR(value.total)])} />
          <ReportTable title="Rincian penjualan per periode" headers={['Tanggal', 'Invoice', 'Customer', 'Tipe', 'Status', 'Total']} rows={(data.salesInvoices as AdminReportInvoice[]).map((invoice) => [formatDate(invoice.invoice_date), invoice.invoice_number, customerNames.get(invoice.customer_id) ?? '-', invoice.sale_type === 'cash' ? 'Tunai' : 'Kredit', invoice.status, formatIDR(invoice.total_amount)])} />
        </div>
      )}

      {moduleId === 'warehouse-reports' && data && (
        <div className="space-y-5">
          <ReportTable title="Saldo stok saat ini" headers={['Gudang', 'Produk', 'Kondisi', 'On hand', 'Reserved', 'Tersedia']} rows={refs.stockBalances.map((balance) => [warehouseNames.get(balance.warehouse_id) ?? '-', productNames.get(balance.product_id) ?? '-', balance.condition, formatQty(balance.qty_on_hand), formatQty(balance.qty_reserved), formatQty(Number(balance.qty_on_hand) - Number(balance.qty_reserved))])} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Metric label="Mutasi masuk pada periode" value={formatQty(sum(stockMovements.filter((movement) => Number(movement.qty) > 0), (movement) => Number(movement.qty)))} />
            <Metric label="Mutasi keluar pada periode" value={formatQty(Math.abs(sum(stockMovements.filter((movement) => Number(movement.qty) < 0), (movement) => Number(movement.qty))))} />
          </div>
          <ReportTable title="Kartu stok / mutasi masuk-keluar" headers={['Tanggal', 'Gudang', 'Produk', 'Jenis', 'Kondisi', 'Qty', 'Catatan']} rows={stockMovements.map((movement) => [formatDate(movement.created_at), warehouseNames.get(movement.warehouse_id) ?? '-', productNames.get(movement.product_id) ?? '-', movement.movement_type, movement.condition, Number(movement.qty) > 0 ? `+${formatQty(movement.qty)}` : formatQty(movement.qty), movement.note ?? '-'])} />
          <ReportTable title="Barang rusak (saldo saat ini)" headers={['Gudang', 'Produk', 'Qty rusak']} rows={damagedBalances.map((balance) => [warehouseNames.get(balance.warehouse_id) ?? '-', productNames.get(balance.product_id) ?? '-', formatQty(balance.qty_on_hand)])} />
        </div>
      )}

      {moduleId === 'accounting-reports' && data && (
        <div className="space-y-5">
          <ReportTable title={`Aging piutang dan hutang per ${formatDate(through)}`} headers={['Umur jatuh tempo', 'Piutang', 'Hutang supplier']} rows={agingRows} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Metric label="Kas masuk terverifikasi" value={formatIDR(sum(data.paymentsIn.filter((payment) => payment.method === 'cash'), (payment) => Number(payment.amount)))} />
            <Metric label="Transfer / giro masuk terverifikasi" value={formatIDR(sum(data.paymentsIn.filter((payment) => payment.method !== 'cash'), (payment) => Number(payment.amount)))} />
            <Metric label="Kas keluar ke supplier" value={formatIDR(sum(data.paymentsOut.filter((payment) => payment.method === 'cash'), (payment) => Number(payment.amount)))} />
            <Metric label="Transfer keluar ke supplier" value={formatIDR(sum(data.paymentsOut.filter((payment) => payment.method !== 'cash'), (payment) => Number(payment.amount)))} />
          </div>
          <ReportTable title="Rincian piutang jatuh tempo" headers={['Invoice', 'Customer', 'Jatuh tempo', 'Sisa']} rows={receivables.map((invoice: SalesInvoice) => [invoice.invoice_number, customerNames.get(invoice.customer_id) ?? '-', invoice.due_date ? formatDate(invoice.due_date) : '-', formatIDR(invoiceRemaining(invoice))])} />
          <ReportTable title="Rincian hutang supplier" headers={['Invoice', 'Supplier', 'Jatuh tempo', 'Sisa']} rows={payables.map((invoice: PurchaseInvoice) => [invoice.invoice_number, supplierNames.get(invoice.supplier_id) ?? '-', invoice.due_date ? formatDate(invoice.due_date) : '-', formatIDR(purchaseRemaining(invoice))])} />
          <ReportTable title="Jurnal pada periode" headers={['Tanggal', 'Nomor', 'Sumber', 'Keterangan', 'Debit', 'Kredit']} rows={data.journalEntries.map((entry) => {
            const lines = journalLines.filter((line) => line.journal_entry_id === entry.id);
            return [formatDate(entry.journal_date), entry.journal_number, entry.source, entry.description ?? '-', formatIDR(sum(lines, (line) => Number(line.debit))), formatIDR(sum(lines, (line) => Number(line.credit)))];
          })} />
          <ReportTable title="Ringkasan jurnal per akun" headers={['Akun', 'Debit', 'Kredit']} rows={(data.accounts ?? []).map((account) => {
            const lines = journalLines.filter((line) => line.account_id === account.id);
            return [accountNames.get(account.id) ?? account.name, formatIDR(sum(lines, (line) => Number(line.debit))), formatIDR(sum(lines, (line) => Number(line.credit)))];
          }).filter((row) => row[1] !== formatIDR(0) || row[2] !== formatIDR(0))} />
          <ReportTable title="Laba rugi sederhana (laba kotor)" headers={['Penjualan sebelum pajak', 'HPP', 'Laba kotor']} rows={[[formatIDR(profitSales), formatIDR(costOfGoodsSold), formatIDR(profitSales - costOfGoodsSold)]]} />
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="text-sm font-semibold text-amber-900">Laba rugi sederhana</h2>
            <p className="mt-2 text-xs leading-5 text-amber-800">
              Angka laba kotor memakai subtotal invoice posted/completed dikurangi HPP dari snapshot item. Retur, pajak, dan biaya operasional tidak termasuk; chart of accounts belum menyediakan klasifikasi pendapatan dan beban.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
