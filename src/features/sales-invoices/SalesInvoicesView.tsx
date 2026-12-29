import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchSalesInvoices,
  recordSalesInvoicePrint,
  submitVoidSalesInvoice,
} from '@/src/features/sales-invoices/api';
import type { ReferenceData } from '@/src/features/shared/api';
import type { SalesInvoice } from '@/src/types/database';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import {
  extractPgError,
  formatDate,
  formatIDR,
  invoiceRemaining,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface SalesInvoicesViewProps {
  refs: ReferenceData;
  onDataChanged: () => void;
}

export function SalesInvoicesView({
  refs,
  onDataChanged,
}: SalesInvoicesViewProps) {
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [voidTarget, setVoidTarget] = useState<SalesInvoice | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [printingInvoiceId, setPrintingInvoiceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
      setInvoices(await fetchSalesInvoices());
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

  const filtered = invoices.filter((inv) => {
    if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const custName = (customerMap.get(inv.customer_id) ?? '').toLowerCase();
    return inv.invoice_number.toLowerCase().includes(q) || custName.includes(q);
  });

  async function handleVoidSubmit() {
    if (!voidTarget || isSubmitting) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      await submitVoidSalesInvoice({
        p_invoice_id: voidTarget.id,
        p_reason: voidReason.trim(),
      });
      setFeedback({
        type: 'success',
        message: `Invoice ${voidTarget.invoice_number} berhasil di-void.`,
      });
      setVoidTarget(null);
      setVoidReason('');
      await load();
      onDataChanged();
    } catch (err) {
      if (err instanceof ZodError) {
        setFeedback({
          type: 'error',
          message: err.issues.map((i) => i.message).join(' | '),
        });
      } else {
        setFeedback({ type: 'error', message: extractPgError(err) });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleMarkPrinted(invoice: SalesInvoice) {
    if (printingInvoiceId) return;
    setFeedback(null);
    setPrintingInvoiceId(invoice.id);
    try {
      await recordSalesInvoicePrint(invoice.id);
      setFeedback({
        type: 'success',
        message: `Invoice ${invoice.invoice_number} ditandai sudah dicetak.`,
      });
      await load();
      onDataChanged();
    } catch (err) {
      setFeedback({ type: 'error', message: extractPgError(err) });
    } finally {
      setPrintingInvoiceId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Invoice Penjualan & Void"
        subtitle="Sisa tagihan tampilan: total_amount - paid_amount - return_amount - deduction_amount - credit_amount."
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

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(['all', 'draft', 'posted', 'completed', 'void'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? 'Semua' : st}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nomor invoice atau toko..."
          className="h-9 w-full sm:w-64 px-3 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Nomor</th>
                <th className="py-2.5 px-4">Tanggal</th>
                <th className="py-2.5 px-4">Toko</th>
                <th className="py-2.5 px-4">Tipe</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Terbayar</th>
                <th className="py-2.5 px-4 text-right">Sisa</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-slate-500">
                    Memuat invoice...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                    Tidak ada invoice yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => {
                  const displayStatus =
                    ['posted', 'completed'].includes(inv.status) &&
                    invoiceRemaining(inv) === 0
                      ? 'Lunas'
                      : inv.status;
                  return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-900 whitespace-nowrap">
                      {inv.invoice_number}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDate(inv.invoice_date)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 max-w-[200px] truncate">
                      {customerMap.get(inv.customer_id) ?? '-'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {inv.sale_type === 'credit' ? 'Kredit' : 'Tunai'}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-xs font-medium ${
                        displayStatus === 'void'
                          ? 'text-red-700'
                          : displayStatus === 'draft'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {displayStatus}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      {formatIDR(inv.total_amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600">
                      {formatIDR(
                        Number(inv.paid_amount) +
                          Number(inv.deduction_amount) +
                          Number(inv.credit_amount),
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium text-slate-900">
                      {formatIDR(invoiceRemaining(inv))}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {inv.status === 'draft' && (
                        <button
                          type="button"
                          disabled={printingInvoiceId !== null}
                          onClick={() => void handleMarkPrinted(inv)}
                          className="mr-3 text-xs font-medium text-teal-700 hover:underline disabled:opacity-50"
                        >
                          Tandai dicetak
                        </button>
                      )}
                      {inv.status !== 'void' && (
                        <button
                          type="button"
                          onClick={() => {
                            setVoidTarget(inv);
                            setVoidReason('');
                          }}
                          className="text-xs font-medium text-red-700 hover:underline"
                        >
                          Void
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-semibold text-slate-900">
              Void Invoice {voidTarget.invoice_number}
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Stok, kredit retur, dan jurnal akan dikembalikan atau di-reversal
              secara atomik oleh RPC <span className="font-mono">void_sales_invoice</span>.
            </p>
            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Alasan Void
              </label>
              <textarea
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                disabled={isSubmitting}
                placeholder="Contoh: Salah input item pesanan"
                className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setVoidTarget(null)}
                className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleVoidSubmit()}
                className="h-9 px-4 rounded-lg bg-red-700 hover:bg-red-800 disabled:bg-slate-300 text-white text-xs font-medium"
              >
                {isSubmitting ? 'Memproses void...' : 'Konfirmasi Void'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
