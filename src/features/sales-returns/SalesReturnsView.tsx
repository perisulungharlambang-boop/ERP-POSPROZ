import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchSalesReturns,
  submitSalesReturn,
} from '@/src/features/sales-returns/api';
import { fetchSalesInvoices } from '@/src/features/sales-invoices/api';
import type { ReferenceData } from '@/src/features/shared/api';
import type {
  ReturnDisposition,
  SalesInvoice,
  SalesReturn,
} from '@/src/types/database';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { DocNumberField } from '@/src/features/shared/components/DocNumberField';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import {
  LineItemsEditor,
  createEmptyLineItem,
  type EditableLineItem,
} from '@/src/features/shared/components/LineItemsEditor';
import { generateNextDocNumber } from '@/src/lib/docNumbers';
import {
  extractPgError,
  formatDate,
  formatIDR,
  isDuplicateDocError,
  todayISO,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface SalesReturnsViewProps {
  refs: ReferenceData;
  defaultBranchId: string;
  onDataChanged: () => void;
}

export function SalesReturnsView({
  refs,
  defaultBranchId,
  onDataChanged,
}: SalesReturnsViewProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [warehouseId, setWarehouseId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [salesInvoiceId, setSalesInvoiceId] = useState('');
  const [returnNumber, setReturnNumber] = useState('');
  const [returnDate, setReturnDate] = useState(todayISO());
  const [disposition, setDisposition] = useState<ReturnDisposition>('restock');
  const [note, setNote] = useState('');
  const [items, setItems] = useState<EditableLineItem[]>([createEmptyLineItem()]);
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateAlert, setDuplicateAlert] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  const branchWarehouses = refs.warehouses.filter(
    (w) => w.branch_id === branchId && w.is_active,
  );
  const customerMap = new Map(refs.customers.map((c) => [c.id, c.name]));

  useEffect(() => {
    if (!warehouseId || !branchWarehouses.some((w) => w.id === warehouseId)) {
      setWarehouseId(branchWarehouses[0]?.id ?? '');
    }
  }, [branchId, branchWarehouses, warehouseId]);

  useEffect(() => {
    void load();
    void handleGen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load() {
    setIsLoading(true);
    try {
      const [invData, retData] = await Promise.all([
        fetchSalesInvoices(),
        fetchSalesReturns(),
      ]);
      setInvoices(invData);
      setReturns(retData);
    } catch (err) {
      setFeedback({ type: 'error', message: extractPgError(err) });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGen() {
    setIsGenerating(true);
    try {
      setReturnNumber(await generateNextDocNumber('RET', branchId));
      setDuplicateAlert(false);
    } finally {
      setIsGenerating(false);
    }
  }

  const customerInvoices = invoices.filter(
    (i) => i.customer_id === customerId && i.branch_id === branchId && i.status !== 'void',
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFeedback(null);
    setDuplicateAlert(false);
    setIsSubmitting(true);
    try {
      const res = await submitSalesReturn({
        p_branch_id: branchId,
        p_warehouse_id: warehouseId,
        p_customer_id: customerId,
        p_sales_invoice_id: salesInvoiceId || null,
        p_return_number: returnNumber.trim(),
        p_return_date: returnDate,
        p_disposition: disposition,
        // Strictly locked to credit_note per baseline PRD & AGENT.md §2
        p_settlement: 'credit_note',
        p_items: items.map((i) => ({
          product_id: i.product_id,
          qty: Number(i.qty) || 0,
          price: Number(i.price) || 0,
        })),
        p_note: note.trim() || null,
      });

      setFeedback({
        type: 'success',
        message: `Retur ${returnNumber} diposting sebagai kredit retur toko (credit_note). Total kredit: ${formatIDR(res.total_amount)}.`,
      });
      setItems([createEmptyLineItem()]);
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
          title="Retur Penjualan"
          subtitle="Penyelesaian terkunci ke credit_note (kredit retur untuk invoice baru). Refund tunai dan tukar guling dinonaktifkan pada baseline."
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

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Cabang</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                >
                  {refs.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Gudang Penerima</label>
                <select
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                >
                  <option value="">Pilih gudang...</option>
                  {branchWarehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Toko / Pelanggan</label>
                <select
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    setSalesInvoiceId('');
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
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Invoice Asal (opsional)</label>
                <select
                  value={salesInvoiceId}
                  onChange={(e) => setSalesInvoiceId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                >
                  <option value="">Tanpa referensi invoice</option>
                  {customerInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_number} ({inv.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Disposisi Barang</label>
                <select
                  value={disposition}
                  onChange={(e) => setDisposition(e.target.value as ReturnDisposition)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                >
                  <option value="restock">Restock (Masuk Sellable)</option>
                  <option value="damaged">Damaged (Masuk Rusak)</option>
                  <option value="dispose">Dispose</option>
                  <option value="return_to_supplier">Return to Supplier</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Tanggal Retur</label>
                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <DocNumberField
                id="ret-number"
                label="Nomor Retur (RET/YYYY/MM/0001)"
                value={returnNumber}
                onChange={setReturnNumber}
                onGenerateNew={() => void handleGen()}
                isGenerating={isGenerating}
                showGenerateHighlight={duplicateAlert}
                disabled={isSubmitting}
              />
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Penyelesaian (Terkunci)
                </label>
                <div className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center text-sm text-slate-700 font-mono">
                  credit_note (Kredit Retur Toko)
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Catatan</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <LineItemsEditor
            items={items}
            onChange={setItems}
            products={refs.products}
            productPrices={refs.productPrices}
            branchId={branchId}
            warehouseId={warehouseId}
            mode="return"
            disabled={isSubmitting}
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-6 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium"
            >
              {isSubmitting ? 'Memposting...' : 'Posting Retur (Credit Note)'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Riwayat Retur Penjualan</h2>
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
                <th className="py-2.5 px-4">Toko</th>
                <th className="py-2.5 px-4">Disposisi</th>
                <th className="py-2.5 px-4">Settlement</th>
                <th className="py-2.5 px-4 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {returns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Belum ada retur penjualan.
                  </td>
                </tr>
              ) : (
                returns.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">{r.return_number}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{formatDate(r.return_date)}</td>
                    <td className="py-2.5 px-4 text-slate-900">{customerMap.get(r.customer_id) ?? '-'}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{r.disposition}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{r.settlement_type}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{formatIDR(r.total_amount)}</td>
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
