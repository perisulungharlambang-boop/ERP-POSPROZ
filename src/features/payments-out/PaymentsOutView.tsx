import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchPaymentsOut,
  submitPaymentOut,
  type PaymentOutRow,
} from '@/src/features/payments-out/api';
import { fetchPurchaseInvoices } from '@/src/features/purchases/api';
import type { ReferenceData } from '@/src/features/shared/api';
import type { BaselinePaymentMethod, PurchaseInvoice } from '@/src/types/database';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { DocNumberField } from '@/src/features/shared/components/DocNumberField';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { generateNextDocNumber } from '@/src/lib/docNumbers';
import {
  extractPgError,
  formatDate,
  formatIDR,
  isDuplicateDocError,
  purchaseRemaining,
  sanitizeNumberInput,
  todayISO,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface PaymentsOutViewProps {
  refs: ReferenceData;
  defaultBranchId: string;
  onDataChanged: () => void;
}

export function PaymentsOutView({
  refs,
  defaultBranchId,
  onDataChanged,
}: PaymentsOutViewProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [supplierId, setSupplierId] = useState('');
  const [paymentNumber, setPaymentNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [method, setMethod] = useState<BaselinePaymentMethod>('transfer');
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [note, setNote] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});
  const [purchases, setPurchases] = useState<PurchaseInvoice[]>([]);
  const [payments, setPayments] = useState<PaymentOutRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateAlert, setDuplicateAlert] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
      const [purData, payData] = await Promise.all([
        fetchPurchaseInvoices(),
        fetchPaymentsOut(),
      ]);
      setPurchases(purData);
      setPayments(payData);
    } catch (err) {
      setFeedback({ type: 'error', message: extractPgError(err) });
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
    void handleGen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleGen() {
    setIsGenerating(true);
    try {
      setPaymentNumber(await generateNextDocNumber('OUT', branchId));
      setDuplicateAlert(false);
    } finally {
      setIsGenerating(false);
    }
  }

  const supplierMap = new Map(refs.suppliers.map((s) => [s.id, s.name]));
  const openPurchases = purchases.filter(
    (p) =>
      p.branch_id === branchId &&
      p.supplier_id === supplierId &&
      p.status === 'posted' &&
      purchaseRemaining(p) > 0,
  );
  const totalAllocated = openPurchases.reduce(
    (sum, inv) => sum + (Number(allocMap[inv.id]) || 0),
    0,
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFeedback(null);
    setDuplicateAlert(false);
    setIsSubmitting(true);
    try {
      const allocations = openPurchases
        .map((inv) => ({
          purchase_invoice_id: inv.id,
          amount: Number(allocMap[inv.id] || 0),
        }))
        .filter((a) => a.amount > 0);

      await submitPaymentOut({
        p_branch_id: branchId,
        p_supplier_id: supplierId,
        p_payment_number: paymentNumber.trim(),
        p_payment_date: paymentDate,
        p_method: method,
        p_amount: Number(amount) || 0,
        p_allocations: allocations,
        p_bank_name: bankName || null,
        p_reference_number: referenceNumber || null,
        p_note: note || null,
      });
      setFeedback({
        type: 'success',
        message: `Pembayaran supplier ${paymentNumber} berhasil diposting.`,
      });
      setAmount('');
      setAllocMap({});
      setBankName('');
      setReferenceNumber('');
      setNote('');
      await load();
      onDataChanged();
    } catch (err) {
      if (err instanceof ZodError) {
        setFeedback({ type: 'error', message: err.issues.map((i) => i.message).join(' | ') });
      } else {
        const msg = extractPgError(err);
        if (isDuplicateDocError(msg)) setDuplicateAlert(true);
        setFeedback({ type: 'error', message: msg });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <PageHeader
          title="Pembayaran Supplier"
          subtitle="Metode hanya Cash atau Transfer melalui RPC post_payment_out. Pembayaran supplier dengan giro belum didukung baseline."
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

        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Cabang</label>
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setAllocMap({});
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              >
                {refs.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => {
                  setSupplierId(e.target.value);
                  setAllocMap({});
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">Pilih supplier...</option>
                {refs.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Metode</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as BaselinePaymentMethod)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              >
                <option value="transfer">Transfer Bank</option>
                <option value="cash">Cash (Tunai)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Tanggal Bayar</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <DocNumberField
              id="out-payment-number"
              label="Nomor Pembayaran (OUT/YYYY/MM/0001)"
              value={paymentNumber}
              onChange={setPaymentNumber}
              onGenerateNew={() => void handleGen()}
              isGenerating={isGenerating}
              showGenerateHighlight={duplicateAlert}
              disabled={isSubmitting}
            />
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Nominal Pembayaran</label>
              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(sanitizeNumberInput(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-right font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Nama Bank (opsional)</label>
              <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">No. Referensi</label>
              <input type="text" value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Catatan</label>
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-600">Alokasi Faktur Hutang</span>
              <span className="font-mono text-slate-700">
                Total Alokasi: {formatIDR(totalAllocated)}
              </span>
            </div>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {openPurchases.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">
                  Pilih supplier untuk menampilkan faktur yang memiliki sisa hutang.
                </div>
              ) : (
                openPurchases.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between gap-4 px-3 py-2">
                    <div className="text-xs">
                      <div className="font-mono text-slate-900">{inv.invoice_number}</div>
                      <div className="text-slate-500">Sisa: {formatIDR(purchaseRemaining(inv))}</div>
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={allocMap[inv.id] ?? ''}
                      onChange={(e) =>
                        setAllocMap((prev) => ({
                          ...prev,
                          [inv.id]: sanitizeNumberInput(e.target.value),
                        }))
                      }
                      placeholder="0"
                      className="w-40 h-8 px-2.5 rounded border border-slate-300 text-right font-mono text-xs tabular-nums"
                    />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-6 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium"
            >
              {isSubmitting ? 'Memposting...' : 'Posting Pembayaran Supplier'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Riwayat Pembayaran Keluar</h2>
          <button
            type="button"
            onClick={() => void load()}
            className="text-xs font-medium text-slate-600 inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Perbarui</span>
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                <th className="py-2.5 px-4">Nomor</th>
                <th className="py-2.5 px-4">Tanggal</th>
                <th className="py-2.5 px-4">Supplier</th>
                <th className="py-2.5 px-4">Metode</th>
                <th className="py-2.5 px-4 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    Belum ada pembayaran supplier.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">{p.payment_number}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{formatDate(p.payment_date)}</td>
                    <td className="py-2.5 px-4 text-slate-900">{supplierMap.get(p.supplier_id) ?? '-'}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{p.method}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{formatIDR(p.amount)}</td>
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
