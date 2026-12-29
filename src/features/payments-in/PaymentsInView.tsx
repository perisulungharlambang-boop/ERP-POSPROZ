import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchPaymentsIn,
  submitVerifyPaymentIn,
  type PaymentInWithAllocations,
} from '@/src/features/payments-in/api';
import { fetchSalesInvoices } from '@/src/features/sales-invoices/api';
import type { ReferenceData } from '@/src/features/shared/api';
import type { SalesInvoice } from '@/src/types/database';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { extractPgError, formatDate, formatIDR } from '@/src/lib/format';

interface PaymentsInViewProps {
  refs: ReferenceData;
  onDataChanged: () => void;
}

export function PaymentsInView({ refs, onDataChanged }: PaymentsInViewProps) {
  const [payments, setPayments] = useState<PaymentInWithAllocations[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [filter, setFilter] = useState<'pending_verification' | 'all'>('pending_verification');
  const [isLoading, setIsLoading] = useState(true);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
      const [payData, invData] = await Promise.all([
        fetchPaymentsIn(),
        fetchSalesInvoices(),
      ]);
      setPayments(payData);
      setInvoices(invData);
    } catch (err) {
      setFeedback({ type: 'error', message: extractPgError(err) });
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const customerMap = new Map(refs.customers.map((c) => [c.id, c.name]));
  const invoiceMap = new Map(invoices.map((i) => [i.id, i.invoice_number]));
  const visible =
    filter === 'pending_verification'
      ? payments.filter((p) => p.status === 'pending_verification')
      : payments;

  async function handleVerify(payment: PaymentInWithAllocations) {
    if (verifyingId) return;
    setFeedback(null);
    setVerifyingId(payment.id);
    try {
      await submitVerifyPaymentIn({ p_payment_id: payment.id });
      setFeedback({
        type: 'success',
        message: `Pembayaran ${payment.payment_number} terverifikasi. paid_amount invoice dan jurnal telah diperbarui.`,
      });
      await load();
      onDataChanged();
    } catch (err) {
      setFeedback({ type: 'error', message: extractPgError(err) });
    } finally {
      setVerifyingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Catat Pembayaran"
        subtitle="Periksa pembayaran yang diajukan melalui Penagihan, lalu verifikasi dan catat melalui RPC. Alokasi terverifikasi memperbarui piutang dan jurnal."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={isLoading}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Perbarui</span>
          </button>
        }
      />

      {feedback && (
        <div className="mb-6">
          <FeedbackBanner
            type={feedback.type}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        </div>
      )}

      <div className="mb-4 flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setFilter('pending_verification')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            filter === 'pending_verification'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Menunggu Verifikasi
        </button>
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            filter === 'all'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Semua Pembayaran
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Nomor</th>
                <th className="py-2.5 px-4">Tanggal</th>
                <th className="py-2.5 px-4">Toko</th>
                <th className="py-2.5 px-4">Metode</th>
                <th className="py-2.5 px-4">Alokasi Invoice</th>
                <th className="py-2.5 px-4 text-right">Nominal</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    Memuat pembayaran...
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Tidak ada pembayaran pada filter ini.
                  </td>
                </tr>
              ) : (
                visible.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-900 whitespace-nowrap">
                      {p.payment_number}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDate(p.payment_date)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 max-w-[180px] truncate">
                      {customerMap.get(p.customer_id) ?? '-'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {p.method}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 font-mono">
                      {p.allocations.length === 0
                        ? '-'
                        : p.allocations
                            .map(
                              (a) =>
                                `${invoiceMap.get(a.sales_invoice_id) ?? a.sales_invoice_id.slice(0, 8)} (${formatIDR(a.amount)})`,
                            )
                            .join(', ')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {formatIDR(p.amount)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-xs font-medium whitespace-nowrap ${
                        p.status === 'verified'
                          ? 'text-emerald-700'
                          : p.status === 'pending_verification'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {p.status}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {p.status === 'pending_verification' && (
                        <button
                          type="button"
                          disabled={verifyingId !== null}
                          onClick={() => void handleVerify(p)}
                          className="h-8 px-3 rounded-md bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-medium"
                        >
                          {verifyingId === p.id ? 'Mencatat...' : 'Verifikasi & Catat'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
