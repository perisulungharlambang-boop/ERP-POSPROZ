import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchPurchaseInvoices,
  submitPurchaseInvoice,
} from '@/src/features/purchases/api';
import type { ReferenceData } from '@/src/features/shared/api';
import type { PurchaseInvoice } from '@/src/types/database';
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
  purchaseRemaining,
  todayISO,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface PurchasesViewProps {
  refs: ReferenceData;
  defaultBranchId: string;
  onDataChanged: () => void;
}

export function PurchasesView({
  refs,
  defaultBranchId,
  onDataChanged,
}: PurchasesViewProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [warehouseId, setWarehouseId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [items, setItems] = useState<EditableLineItem[]>([createEmptyLineItem()]);
  const [list, setList] = useState<PurchaseInvoice[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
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
  const supplierMap = new Map(refs.suppliers.map((s) => [s.id, s.name]));

  useEffect(() => {
    if (!warehouseId || !branchWarehouses.some((w) => w.id === warehouseId)) {
      setWarehouseId(branchWarehouses[0]?.id ?? '');
    }
  }, [branchId, branchWarehouses, warehouseId]);

  useEffect(() => {
    void loadList();
    void handleGenNumber();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadList() {
    setIsLoadingList(true);
    try {
      setList(await fetchPurchaseInvoices());
    } catch (err) {
      setFeedback({ type: 'error', message: extractPgError(err) });
    } finally {
      setIsLoadingList(false);
    }
  }

  async function handleGenNumber() {
    setIsGenerating(true);
    try {
      setInvoiceNumber(await generateNextDocNumber('PB', branchId, supplierId || null));
      setDuplicateAlert(false);
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFeedback(null);
    setDuplicateAlert(false);
    setIsSubmitting(true);
    try {
      const res = await submitPurchaseInvoice({
        p_branch_id: branchId,
        p_warehouse_id: warehouseId,
        p_supplier_id: supplierId,
        p_invoice_number: invoiceNumber.trim(),
        p_invoice_date: invoiceDate,
        p_items: items.map((i) => ({
          product_id: i.product_id,
          qty: Number(i.qty) || 0,
          price: Number(i.price) || 0,
          discount_amount: Number(i.discount_amount) || 0,
        })),
        p_note: note.trim() || null,
      });
      setFeedback({
        type: 'success',
        message: `Faktur pembelian ${invoiceNumber} berhasil diposting. Total resmi: ${formatIDR(res.total_amount)}. Stok & avg_cost telah diperbarui.`,
      });
      setItems([createEmptyLineItem()]);
      setNote('');
      await loadList();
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
          title="Pembelian & Faktur Supplier"
          subtitle="Mencatat penerimaan barang masuk, pembaruan avg_cost tertimbang, serta jurnal hutang melalui RPC post_purchase_invoice."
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Cabang</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {refs.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Gudang Tujuan</label>
                <select
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="">Pilih gudang...</option>
                  {branchWarehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Supplier</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="">Pilih supplier...</option>
                  {refs.suppliers.filter((s) => s.is_active).map((s) => (
                    <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Tanggal Faktur</label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <DocNumberField
                id="pb-invoice-number"
                label="Nomor Faktur Beli (PB/YYYY/MM/0001)"
                value={invoiceNumber}
                onChange={setInvoiceNumber}
                onGenerateNew={() => void handleGenNumber()}
                isGenerating={isGenerating}
                showGenerateHighlight={duplicateAlert}
                disabled={isSubmitting}
              />
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Catatan (opsional)</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
          </div>

          <LineItemsEditor
            items={items}
            onChange={setItems}
            products={refs.products}
            branchId={branchId}
            warehouseId={warehouseId}
            mode="purchase"
            disabled={isSubmitting}
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-6 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium"
            >
              {isSubmitting ? 'Memposting...' : 'Posting Faktur Pembelian'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Riwayat Faktur Pembelian</h2>
          <button
            type="button"
            onClick={() => void loadList()}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingList ? 'animate-spin' : ''}`} />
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
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Terbayar</th>
                <th className="py-2.5 px-4 text-right">Sisa Hutang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Belum ada faktur pembelian tercatat.
                  </td>
                </tr>
              ) : (
                list.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-900">{inv.invoice_number}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{formatDate(inv.invoice_date)}</td>
                    <td className="py-2.5 px-4 text-slate-900">{supplierMap.get(inv.supplier_id) ?? '-'}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{formatIDR(inv.total_amount)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600">{formatIDR(inv.paid_amount)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium">{formatIDR(purchaseRemaining(inv))}</td>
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
