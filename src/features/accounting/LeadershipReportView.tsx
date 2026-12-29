import { useEffect, useMemo, useState } from 'react';
import { Printer, RefreshCw } from 'lucide-react';
import {
  fetchLeadershipReportData,
  type InvoiceCorrection,
} from '@/src/features/accounting/api';
import type { PaymentIn, SalesInvoice } from '@/src/types/database';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { extractPgError, formatDate, formatIDR, todayISO } from '@/src/lib/format';

function monthStart() {
  return `${todayISO().slice(0, 7)}-01`;
}

function reportMetrics(invoices: SalesInvoice[], payments: PaymentIn[]) {
  const activeInvoices = invoices.filter((invoice) => invoice.status !== 'void');
  const cashSales = activeInvoices
    .filter((invoice) => invoice.sale_type === 'cash')
    .reduce((sum, invoice) => sum + Number(invoice.total_amount), 0);
  const creditSales = activeInvoices
    .filter((invoice) => invoice.sale_type === 'credit')
    .reduce((sum, invoice) => sum + Number(invoice.total_amount), 0);
  const newReceivables = activeInvoices
    .filter((invoice) => invoice.sale_type === 'credit')
    .reduce(
      (sum, invoice) =>
        sum + Math.max(0, Number(invoice.total_amount) - Number(invoice.credit_amount)),
      0,
    );
  const voidInvoices = invoices.filter((invoice) => invoice.status === 'void');
  const verifiedPayments = payments.filter((payment) => payment.status === 'verified');
  return {
    cashSales,
    creditSales,
    cashIn: verifiedPayments
      .filter((payment) => payment.method === 'cash')
      .reduce((sum, payment) => sum + Number(payment.amount), 0),
    newReceivables,
    paymentsReceived: verifiedPayments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0,
    ),
    voidCount: voidInvoices.length,
    voidAmount: voidInvoices.reduce(
      (sum, invoice) => sum + Number(invoice.total_amount),
      0,
    ),
  };
}

export function LeadershipReportView() {
  const [from, setFrom] = useState(monthStart);
  const [through, setThrough] = useState(todayISO);
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [payments, setPayments] = useState<PaymentIn[]>([]);
  const [corrections, setCorrections] = useState<InvoiceCorrection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function load() {
    if (from > through) {
      setErrorMsg('Tanggal awal tidak boleh melewati tanggal akhir.');
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchLeadershipReportData(from, through);
      setInvoices(data.invoices);
      setPayments(data.payments);
      setCorrections(data.corrections);
    } catch (error) {
      setErrorMsg(extractPgError(error));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const metrics = useMemo(
    () => reportMetrics(invoices, payments),
    [invoices, payments],
  );
  const invoiceNumbers = new Map(
    invoices.map((invoice) => [invoice.id, invoice.invoice_number]),
  );

  return (
    <div>
      <PageHeader
        title="Laporan Pimpinan"
        subtitle="Ringkasan penjualan, arus kas, piutang, pembayaran, void, dan catatan koreksi berdasarkan rentang tanggal."
        actions={
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg bg-teal-700 text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-teal-800 print:hidden"
          >
            <Printer className="w-3.5 h-3.5" />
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
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Tampilkan
        </button>
      </div>
      <p className="hidden print:block mb-4 text-sm text-slate-600">
        Periode: {formatDate(from)} – {formatDate(through)}
      </p>

      {errorMsg && (
        <div className="mb-5 print:hidden">
          <FeedbackBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mb-7">
        {[
          ['Penjualan Tunai', formatIDR(metrics.cashSales)],
          ['Penjualan Kredit', formatIDR(metrics.creditSales)],
          ['Kas Masuk Tunai', formatIDR(metrics.cashIn)],
          ['Piutang Baru', formatIDR(metrics.newReceivables)],
          ['Pembayaran Diterima', formatIDR(metrics.paymentsReceived)],
          ['Invoice Void', `${metrics.voidCount} invoice · ${formatIDR(metrics.voidAmount)}`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">{label}</div>
            <div className="mt-2 text-lg font-semibold font-mono tabular-nums text-slate-900">{isLoading ? '...' : value}</div>
          </div>
        ))}
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Catatan Koreksi</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                <th className="py-2.5 px-4">Waktu</th>
                <th className="py-2.5 px-4">Invoice</th>
                <th className="py-2.5 px-4">Accounting</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={5} className="py-8 text-center text-xs text-slate-500">Memuat laporan...</td></tr>
              ) : corrections.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-xs text-slate-500">Tidak ada catatan koreksi pada periode ini.</td></tr>
              ) : corrections.map((correction: InvoiceCorrection) => (
                <tr key={correction.id}>
                  <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">{new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(correction.created_at))}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-900">{invoiceNumbers.get(correction.invoice_id) ?? correction.invoice_id.slice(0, 8)}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-700">{correction.reviewer_name ?? '-'}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-700">{correction.action === 'corrected' ? 'Sudah Dikoreksi' : 'Catatan'}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-700">{correction.note ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
