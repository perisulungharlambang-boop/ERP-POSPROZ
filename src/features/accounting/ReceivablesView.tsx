import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchReceivableInvoices } from '@/src/features/sales-invoices/api';
import type { SalesInvoice } from '@/src/types/database';
import type { ReferenceData } from '@/src/features/shared/api';
import type { ModuleId } from '@/src/features/auth/permissions';
import {
  submitAccountingInvoicePayment,
} from '@/src/features/accounting/api';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { generateNextDocNumber } from '@/src/lib/docNumbers';
import {
  extractPgError,
  formatDate,
  formatIDR,
  invoiceRemaining,
  sanitizeNumberInput,
  todayISO,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface ReceivablesViewProps {
  refs: ReferenceData;
  onNavigate: (moduleId: ModuleId) => void;
  canRecordPayments: boolean;
}

export function ReceivablesView({
  refs,
  onNavigate,
  canRecordPayments,
}: ReceivablesViewProps) {
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<SalesInvoice | null>(null);
  const [paymentNumber, setPaymentNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('transfer');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function load() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      setInvoices(await fetchReceivableInvoices());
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
  const outstanding = useMemo(
    () => invoices.reduce((sum, invoice) => sum + invoiceRemaining(invoice), 0),
    [invoices],
  );

  async function openPaymentForm(invoice: SalesInvoice) {
    setFeedback(null);
    setPaymentTarget(invoice);
    setPaymentDate(todayISO());
    setPaymentAmount(String(invoiceRemaining(invoice)));
    setPaymentMethod('transfer');
    setReferenceNumber('');
    setPaymentNote('');
    try {
      setPaymentNumber(await generateNextDocNumber('PAY', invoice.branch_id));
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
      setPaymentTarget(null);
    }
  }

  async function submitPayment() {
    if (!paymentTarget || isSubmitting) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      await submitAccountingInvoicePayment({
        p_invoice_id: paymentTarget.id,
        p_payment_number: paymentNumber.trim(),
        p_payment_date: paymentDate,
        p_method: paymentMethod,
        p_amount: Number(paymentAmount) || 0,
        p_reference_number: referenceNumber.trim() || null,
        p_note: paymentNote.trim() || null,
      });
      setFeedback({
        type: 'success',
        message: `Pembayaran ${paymentNumber} tercatat dan terverifikasi untuk invoice ${paymentTarget.invoice_number}.`,
      });
      setPaymentTarget(null);
      await load();
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof ZodError
            ? error.issues.map((issue) => issue.message).join(' | ')
            : extractPgError(error),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Piutang"
        subtitle="Invoice kredit yang sudah diposting Gudang muncul di sini. Invoice draft belum menjadi piutang."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={isLoading}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Perbarui
          </button>
        }
      />

      {errorMsg && (
        <div className="mb-5">
          <FeedbackBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        </div>
      )}
      {feedback && (
        <div className="mb-5">
          <FeedbackBanner
            type={feedback.type}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <div className="text-xs font-medium text-slate-500">Total piutang berjalan</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-900">
            {isLoading ? '...' : formatIDR(outstanding)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('payments-in')}
          className="h-9 px-3 rounded-lg bg-teal-700 text-xs font-medium text-white hover:bg-teal-800"
        >
          Catat / verifikasi pembayaran
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                <th className="py-2.5 px-4">Invoice</th>
                <th className="py-2.5 px-4">Toko</th>
                <th className="py-2.5 px-4">Tanggal / Jatuh Tempo</th>
                <th className="py-2.5 px-4 text-right">Nilai Invoice</th>
                <th className="py-2.5 px-4 text-right">Sisa Piutang</th>
                <th className="py-2.5 px-4">Status</th>
                {canRecordPayments && <th className="py-2.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={6} className="py-8 text-center text-xs text-slate-500">Memuat piutang...</td></tr>
              ) : invoices.length === 0 ? (
                <tr><td colSpan={canRecordPayments ? 7 : 6} className="py-10 text-center text-sm text-slate-500">Belum ada invoice kredit yang diposting Gudang.</td></tr>
              ) : invoices.map((invoice) => {
                const remaining = invoiceRemaining(invoice);
                return (
                  <tr key={invoice.id}>
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900">{invoice.invoice_number}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{customers.get(invoice.customer_id) ?? '-'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDate(invoice.invoice_date)}
                      <span className="block mt-1 text-slate-400">Tempo: {formatDate(invoice.due_date)}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs">{formatIDR(invoice.total_amount)}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-medium">{formatIDR(remaining)}</td>
                    <td className={`py-3 px-4 text-xs font-medium ${remaining === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {remaining === 0 ? 'Lunas' : 'Belum lunas'}
                    </td>
                    {canRecordPayments && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {remaining > 0 ? (
                          <button
                            type="button"
                            onClick={() => void openPaymentForm(invoice)}
                            className="h-8 px-2.5 rounded-md bg-teal-700 text-xs font-medium text-white hover:bg-teal-800"
                          >
                            Catat pembayaran
                          </button>
                        ) : <span className="text-xs text-slate-400">-</span>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {paymentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">Catat Pembayaran Piutang</h2>
            <p className="mt-1 text-xs text-slate-600">
              {paymentTarget.invoice_number} · Sisa {formatIDR(invoiceRemaining(paymentTarget))}
            </p>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="text-xs font-medium text-slate-600">
                Nomor pembayaran
                <input value={paymentNumber} onChange={(event) => setPaymentNumber(event.target.value)} disabled={isSubmitting} className="mt-1 block w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono text-xs" />
              </label>
              <label className="text-xs font-medium text-slate-600">
                Tanggal pembayaran
                <input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} disabled={isSubmitting} className="mt-1 block w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono text-xs" />
              </label>
              <label className="text-xs font-medium text-slate-600">
                Metode
                <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as 'cash' | 'transfer')} disabled={isSubmitting} className="mt-1 block w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs">
                  <option value="cash">Tunai</option>
                  <option value="transfer">Transfer</option>
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">
                Nominal
                <input inputMode="decimal" value={paymentAmount} onChange={(event) => setPaymentAmount(sanitizeNumberInput(event.target.value))} disabled={isSubmitting} className="mt-1 block w-full h-9 rounded-lg border border-slate-300 px-2.5 text-right font-mono text-xs" />
              </label>
              <label className="text-xs font-medium text-slate-600 sm:col-span-2">
                Referensi transfer (opsional)
                <input value={referenceNumber} onChange={(event) => setReferenceNumber(event.target.value)} disabled={isSubmitting} className="mt-1 block w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs" />
              </label>
              <label className="text-xs font-medium text-slate-600 sm:col-span-2">
                Catatan (opsional)
                <textarea rows={2} value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} disabled={isSubmitting} className="mt-1 block w-full rounded-lg border border-slate-300 p-2.5 text-xs" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={isSubmitting} onClick={() => setPaymentTarget(null)} className="h-9 px-4 rounded-lg border border-slate-300 text-xs font-medium text-slate-700">
                Batal
              </button>
              <button type="button" disabled={isSubmitting} onClick={() => void submitPayment()} className="h-9 px-4 rounded-lg bg-teal-700 text-xs font-medium text-white disabled:bg-slate-300">
                {isSubmitting ? 'Mencatat...' : 'Simpan & Lunasi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
