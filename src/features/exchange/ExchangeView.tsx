import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchInvoiceExchanges,
  submitCreateInvoiceExchange,
  submitRecordMarketDeduction,
  type InvoiceExchangeWithItems,
  type MarketDeductionRow,
} from '@/src/features/exchange/api';
import { fetchSalesInvoices } from '@/src/features/sales-invoices/api';
import type { ReferenceData } from '@/src/features/shared/api';
import type { ProofType, SalesInvoice } from '@/src/types/database';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import {
  extractPgError,
  formatDate,
  formatIDR,
  invoiceRemaining,
  sanitizeNumberInput,
  todayISO,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface ExchangeViewProps {
  refs: ReferenceData;
  defaultBranchId: string;
  onDataChanged: () => void;
}

export function ExchangeView({
  refs,
  defaultBranchId,
  onDataChanged,
}: ExchangeViewProps) {
  const [exchanges, setExchanges] = useState<InvoiceExchangeWithItems[]>([]);
  const [deductions, setDeductions] = useState<MarketDeductionRow[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [tab, setTab] = useState<'exchange' | 'deduction'>('exchange');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  // Create Exchange form
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [customerId, setCustomerId] = useState('');
  const [scheduledDate, setScheduledDate] = useState(todayISO());
  const [receiptNumber, setReceiptNumber] = useState('');
  const [receivedByName, setReceivedByName] = useState('');
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);

  // Market Deduction form
  const [exchangeId, setExchangeId] = useState('');
  const [dedAmount, setDedAmount] = useState('');
  const [proofType, setProofType] = useState<ProofType>('paper_note');
  const [proofDate, setProofDate] = useState(todayISO());
  const [proofRef, setProofRef] = useState('');
  const [proofFilePath, setProofFilePath] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});

  async function load() {
    setIsLoading(true);
    try {
      const [exData, invData] = await Promise.all([
        fetchInvoiceExchanges(),
        fetchSalesInvoices(),
      ]);
      setExchanges(exData.exchanges);
      setDeductions(exData.deductions);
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
  const invoiceMap = new Map(invoices.map((i) => [i.id, i]));
  const eligibleInvoices = invoices.filter(
    (i) =>
      i.branch_id === branchId &&
      i.customer_id === customerId &&
      i.status === 'posted' &&
      invoiceRemaining(i) > 0,
  );
  const selectedExchange = exchanges.find((e) => e.id === exchangeId) ?? null;

  function toggleInvoice(id: string) {
    setSelectedInvoiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleCreateExchange(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      await submitCreateInvoiceExchange({
        p_branch_id: branchId,
        p_customer_id: customerId,
        p_scheduled_payment_date: scheduledDate,
        p_invoice_ids: selectedInvoiceIds,
        p_receipt_number: receiptNumber || null,
        p_received_by_name: receivedByName || null,
      });
      setFeedback({
        type: 'success',
        message: 'Paket tukar faktur berhasil dibuat dan lembar putih berpindah ke attached_to_exchange.',
      });
      setSelectedInvoiceIds([]);
      setReceiptNumber('');
      setReceivedByName('');
      await load();
      onDataChanged();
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

  async function handleRecordDeduction(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting || !selectedExchange) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const allocations = selectedExchange.items
        .map((item) => ({
          sales_invoice_id: item.sales_invoice_id,
          amount: Number(allocMap[item.sales_invoice_id] || 0),
        }))
        .filter((a) => a.amount > 0);

      await submitRecordMarketDeduction({
        p_exchange_id: selectedExchange.id,
        p_payment_id: null,
        p_amount: Number(dedAmount) || 0,
        p_proof_type: proofType,
        p_proof_date: proofDate,
        p_proof_reference: proofRef.trim() || null,
        p_proof_file_path: proofFilePath.trim() || null,
        p_allocations: allocations,
      });
      setFeedback({
        type: 'success',
        message: 'Potongan market berhasil dicatat dan dijurnal.',
      });
      setDedAmount('');
      setProofRef('');
      setProofFilePath('');
      setAllocMap({});
      await load();
      onDataChanged();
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
    <div>
      <PageHeader
        title="Tukar Faktur & Potongan Market"
        subtitle="Bentuk paket tukar faktur posted dan catat potongan market dengan bukti wajib. Pembatalan paket belum didukung baseline."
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

      <div className="mb-5 flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('exchange')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'exchange' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Paket Tukar Faktur
        </button>
        <button
          type="button"
          onClick={() => setTab('deduction')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'deduction' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Catat Potongan Market
        </button>
      </div>

      {tab === 'exchange' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateExchange}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Buat Paket Baru
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Cabang</label>
                <select
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setSelectedInvoiceIds([]);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm"
                >
                  {refs.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jadwal Bayar</label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Toko / Pelanggan</label>
              <select
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setSelectedInvoiceIds([]);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">Pilih toko...</option>
                {refs.customers
                  .filter((c) => c.branch_id === branchId && c.is_active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">No. Tanda Terima</label>
                <input
                  type="text"
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Penerima</label>
                <input
                  type="text"
                  value={receivedByName}
                  onChange={(e) => setReceivedByName(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-600 mb-1.5">
                Pilih Invoice Posted ({selectedInvoiceIds.length} dipilih)
              </div>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {eligibleInvoices.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 text-center">
                    Pilih toko untuk melihat invoice yang memenuhi syarat.
                  </div>
                ) : (
                  eligibleInvoices.map((inv) => (
                    <label
                      key={inv.id}
                      className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedInvoiceIds.includes(inv.id)}
                          onChange={() => toggleInvoice(inv.id)}
                        />
                        <span className="font-mono">{inv.invoice_number}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatIDR(invoiceRemaining(inv))}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-10 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium"
            >
              {isSubmitting ? 'Menyimpan...' : 'Buat Paket Tukar Faktur'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
              Daftar Paket Tukar Faktur
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                    <th className="py-2.5 px-4">Toko</th>
                    <th className="py-2.5 px-4">Jadwal</th>
                    <th className="py-2.5 px-4">Tanda Terima</th>
                    <th className="py-2.5 px-4 text-right">Nilai Paket</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {exchanges.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                        Belum ada paket tukar faktur.
                      </td>
                    </tr>
                  ) : (
                    exchanges.map((ex) => (
                      <tr key={ex.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 text-slate-900">
                          {customerMap.get(ex.customer_id) ?? '-'}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {formatDate(ex.scheduled_payment_date)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                          {ex.receipt_number ?? '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                          {formatIDR(ex.promised_amount)}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-medium text-slate-700">
                          {ex.status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleRecordDeduction}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Catat Potongan Market
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Paket Tukar Faktur</label>
              <select
                value={exchangeId}
                onChange={(e) => {
                  setExchangeId(e.target.value);
                  setAllocMap({});
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">Pilih paket...</option>
                {exchanges.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {customerMap.get(ex.customer_id) ?? '-'} · {ex.receipt_number ?? ex.id.slice(0, 8)} ({formatIDR(ex.promised_amount)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nominal Potongan</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={dedAmount}
                  onChange={(e) => setDedAmount(sanitizeNumberInput(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-right font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jenis Bukti</label>
                <select
                  value={proofType}
                  onChange={(e) => setProofType(e.target.value as ProofType)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm"
                >
                  <option value="paper_note">Nota Kertas</option>
                  <option value="email">Email</option>
                  <option value="transfer_note">Bukti Transfer</option>
                  <option value="other">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Bukti</label>
                <input
                  type="date"
                  value={proofDate}
                  onChange={(e) => setProofDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Referensi Bukti (wajib salah satu)
                </label>
                <input
                  type="text"
                  value={proofRef}
                  onChange={(e) => setProofRef(e.target.value)}
                  placeholder="No. surat / memo"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Path File Bukti
                </label>
                <input
                  type="text"
                  value={proofFilePath}
                  onChange={(e) => setProofFilePath(e.target.value)}
                  placeholder="opsional bila referensi terisi"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            {selectedExchange && (
              <div>
                <div className="text-xs font-medium text-slate-600 mb-1.5">
                  Alokasi per Invoice (total wajib persis {formatIDR(Number(dedAmount) || 0)})
                </div>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {selectedExchange.items.map((item) => {
                    const inv = invoiceMap.get(item.sales_invoice_id);
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <div className="text-xs">
                          <div className="font-mono text-slate-900">
                            {inv?.invoice_number ?? item.sales_invoice_id.slice(0, 8)}
                          </div>
                          {inv && (
                            <div className="text-slate-500">
                              Sisa: {formatIDR(invoiceRemaining(inv))}
                            </div>
                          )}
                        </div>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={allocMap[item.sales_invoice_id] ?? ''}
                          onChange={(e) =>
                            setAllocMap((prev) => ({
                              ...prev,
                              [item.sales_invoice_id]: sanitizeNumberInput(e.target.value),
                            }))
                          }
                          placeholder="0"
                          className="w-36 h-8 px-2.5 rounded border border-slate-300 text-right font-mono text-xs tabular-nums"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !selectedExchange}
              className="w-full h-10 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium"
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Potongan Market'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
              Riwayat Potongan Market
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                    <th className="py-2.5 px-4">Tanggal</th>
                    <th className="py-2.5 px-4">Jenis</th>
                    <th className="py-2.5 px-4">Referensi</th>
                    <th className="py-2.5 px-4 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deductions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                        Belum ada potongan market.
                      </td>
                    </tr>
                  ) : (
                    deductions.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2.5 px-4 text-xs text-slate-600">{formatDate(d.proof_date)}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-700">{d.proof_type}</td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-900">
                          {d.proof_reference ?? d.proof_file_path ?? '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                          {formatIDR(d.deduction_amount)}
                        </td>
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
