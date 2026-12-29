import { useEffect, useState, type FormEvent } from 'react';
import {
  createCollection,
  fetchRecentCollections,
  submitCollectorPayment,
  type CollectionRecord,
} from '@/src/features/collector/api';
import { fetchSalesInvoices } from '@/src/features/sales-invoices/api';
import type { ReferenceData } from '@/src/features/shared/api';
import type {
  BaselinePaymentMethod,
  CollectionResult,
  SalesInvoice,
} from '@/src/types/database';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { DocNumberField } from '@/src/features/shared/components/DocNumberField';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { generateNextDocNumber } from '@/src/lib/docNumbers';
import {
  extractPgError,
  formatDate,
  formatIDR,
  invoiceRemaining,
  isDuplicateDocError,
  sanitizeNumberInput,
  todayISO,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface CollectorViewProps {
  refs: ReferenceData;
  userId: string;
  defaultBranchId: string;
  onDataChanged: () => void;
}

export function CollectorView({
  refs,
  userId,
  defaultBranchId,
  onDataChanged,
}: CollectorViewProps) {
  const [tab, setTab] = useState<'payment' | 'visit'>('payment');
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [customerId, setCustomerId] = useState('');
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [collections, setCollections] = useState<CollectionRecord[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [duplicateAlert, setDuplicateAlert] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  // Payment submission state (status/verified_by/verified_at NOT editable anywhere!)
  const [paymentNumber, setPaymentNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [method, setMethod] = useState<BaselinePaymentMethod>('cash');
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [payNote, setPayNote] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});

  // Visit state
  const [result, setResult] = useState<CollectionResult>('promise');
  const [promisedAmount, setPromisedAmount] = useState('');
  const [promisedDate, setPromisedDate] = useState('');
  const [nextVisitDate, setNextVisitDate] = useState('');
  const [visitNote, setVisitNote] = useState('');

  async function load() {
    try {
      const [invData, colData] = await Promise.all([
        fetchSalesInvoices(),
        fetchRecentCollections(),
      ]);
      setInvoices(invData);
      setCollections(colData);
    } catch (err) {
      setFeedback({ type: 'error', message: extractPgError(err) });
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
      setPaymentNumber(await generateNextDocNumber('PAY', branchId));
      setDuplicateAlert(false);
    } finally {
      setIsGenerating(false);
    }
  }

  const customerMap = new Map(refs.customers.map((c) => [c.id, c.name]));
  const openInvoices = invoices.filter(
    (i) =>
      i.branch_id === branchId &&
      i.customer_id === customerId &&
      i.status === 'posted' &&
      invoiceRemaining(i) > 0,
  );
  const totalAlloc = openInvoices.reduce(
    (sum, inv) => sum + (Number(allocMap[inv.id]) || 0),
    0,
  );

  async function handleSubmitPayment(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFeedback(null);
    setDuplicateAlert(false);
    setIsSubmitting(true);
    try {
      const allocations = openInvoices
        .map((inv) => ({
          sales_invoice_id: inv.id,
          amount: Number(allocMap[inv.id] || 0),
        }))
        .filter((a) => a.amount > 0);

      await submitCollectorPayment(
        {
          branch_id: branchId,
          customer_id: customerId,
          payment_number: paymentNumber.trim(),
          payment_date: paymentDate,
          method,
          amount: Number(amount) || 0,
          bank_name: bankName || null,
          reference_number: referenceNumber || null,
          note: payNote || null,
          allocations,
        },
        userId,
      );

      setFeedback({
        type: 'success',
        message: `Pengajuan pembayaran ${paymentNumber} tersimpan dengan status pending_verification dan menunggu verifikasi Accounting/Admin.`,
      });
      setAmount('');
      setAllocMap({});
      setBankName('');
      setReferenceNumber('');
      setPayNote('');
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

  async function handleSubmitVisit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      await createCollection(
        {
          branch_id: branchId,
          customer_id: customerId,
          result,
          promised_amount: promisedAmount ? Number(promisedAmount) : null,
          promised_date: promisedDate || null,
          next_visit_date: nextVisitDate || null,
          note: visitNote || null,
        },
        userId,
      );
      setFeedback({ type: 'success', message: 'Kunjungan penagihan berhasil dicatat.' });
      setPromisedAmount('');
      setPromisedDate('');
      setNextVisitDate('');
      setVisitNote('');
      await load();
    } catch (err) {
      if (err instanceof ZodError) {
        setFeedback({ type: 'error', message: err.issues.map((i) => i.message).join(' | ') });
      } else {
        setFeedback({ type: 'error', message: extractPgError(err) });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Penagihan Collector"
        subtitle="Pengajuan pembayaran selalu dikirim berstatus pending_verification tanpa verifikasi otomatis."
      />

      {feedback && (
        <FeedbackBanner
          type={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('payment')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'payment' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Pengajuan Pembayaran
        </button>
        <button
          type="button"
          onClick={() => setTab('visit')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'visit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Catat Kunjungan
        </button>
      </div>

      {tab === 'payment' ? (
        <form onSubmit={handleSubmitPayment} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Cabang</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm">
                {refs.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Toko</label>
              <select
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setAllocMap({});
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">Pilih toko...</option>
                {refs.customers.filter((c) => c.branch_id === branchId).map((c) => (
                  <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Metode</label>
              <select value={method} onChange={(e) => setMethod(e.target.value as BaselinePaymentMethod)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm">
                <option value="cash">Cash (Tunai)</option>
                <option value="transfer">Transfer Bank</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Tanggal Bayar</label>
              <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <DocNumberField
              id="col-pay-number"
              label="Nomor Pembayaran (PAY/YYYY/MM/0001)"
              value={paymentNumber}
              onChange={setPaymentNumber}
              onGenerateNew={() => void handleGen()}
              isGenerating={isGenerating}
              showGenerateHighlight={duplicateAlert}
              disabled={isSubmitting}
            />
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Nominal</label>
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
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Bank</label>
              <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Referensi</label>
              <input type="text" value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Catatan</label>
              <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-600">Alokasi Invoice</span>
              <span className="font-mono text-slate-700">Total: {formatIDR(totalAlloc)}</span>
            </div>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {openInvoices.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">
                  Pilih toko untuk melihat invoice dengan sisa tagihan.
                </div>
              ) : (
                openInvoices.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between gap-4 px-3 py-2">
                    <div className="text-xs">
                      <div className="font-mono text-slate-900">{inv.invoice_number}</div>
                      <div className="text-slate-500">Sisa: {formatIDR(invoiceRemaining(inv))}</div>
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
                      className="w-36 h-8 px-2.5 rounded border border-slate-300 text-right font-mono text-xs tabular-nums"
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
              {isSubmitting ? 'Mengirim...' : 'Ajukan Pembayaran (Pending)'}
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSubmitVisit} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Catat Kunjungan</h2>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Toko</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm">
                <option value="">Pilih toko...</option>
                {refs.customers.filter((c) => c.branch_id === branchId).map((c) => (
                  <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Hasil Kunjungan</label>
              <select value={result} onChange={(e) => setResult(e.target.value as CollectionResult)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm">
                <option value="paid">Lunas</option>
                <option value="partial">Sebagian</option>
                <option value="promise">Janji Bayar</option>
                <option value="not_met">Tidak Bertemu</option>
                <option value="closed">Toko Tutup</option>
                <option value="refused">Menolak</option>
                <option value="other">Lainnya</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nominal Janji</label>
                <input type="text" inputMode="decimal" value={promisedAmount} onChange={(e) => setPromisedAmount(sanitizeNumberInput(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-right font-mono text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Janji</label>
                <input type="date" value={promisedDate} onChange={(e) => setPromisedDate(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Kunjungan Berikutnya</label>
              <input type="date" value={nextVisitDate} onChange={(e) => setNextVisitDate(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Catatan</label>
              <textarea rows={2} value={visitNote} onChange={(e) => setVisitNote(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 text-sm" />
            </div>
            <button type="submit" disabled={isSubmitting} className="w-full h-10 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium">
              {isSubmitting ? 'Menyimpan...' : 'Simpan Kunjungan'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
              Riwayat Kunjungan Terbaru
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                    <th className="py-2.5 px-4">Tanggal</th>
                    <th className="py-2.5 px-4">Toko</th>
                    <th className="py-2.5 px-4">Hasil</th>
                    <th className="py-2.5 px-4">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {collections.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                        Belum ada kunjungan penagihan.
                      </td>
                    </tr>
                  ) : (
                    collections.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">{formatDate(c.visited_at)}</td>
                        <td className="py-2.5 px-4 text-slate-900">{customerMap.get(c.customer_id) ?? '-'}</td>
                        <td className="py-2.5 px-4 text-xs font-medium text-slate-700">{c.result}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 truncate max-w-[200px]">{c.note ?? '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
