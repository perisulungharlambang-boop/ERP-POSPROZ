import { useEffect, useState, type FormEvent } from 'react';
import { Printer, RefreshCw } from 'lucide-react';
import {
  fetchPurchaseInvoiceItems,
  fetchPurchaseInvoices,
  submitPurchaseInvoice,
} from '@/src/features/purchases/api';
import type { ReferenceData } from '@/src/features/shared/api';
import type { PurchaseInvoice, PurchaseInvoiceItem } from '@/src/types/database';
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
  formatQty,
  isDuplicateDocError,
  purchaseRemaining,
  todayISO,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface PurchasesViewProps {
  refs: ReferenceData;
  defaultBranchId: string;
  onDataChanged: () => void;
  canPostPurchases: boolean;
  canPrintPurchaseInvoices: boolean;
}

export function PurchasesView({
  refs,
  defaultBranchId,
  onDataChanged,
  canPostPurchases,
  canPrintPurchaseInvoices,
}: PurchasesViewProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [warehouseId, setWarehouseId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [items, setItems] = useState<EditableLineItem[]>([createEmptyLineItem()]);
  const [list, setList] = useState<PurchaseInvoice[]>([]);
  const [printDocument, setPrintDocument] = useState<{
    invoice: PurchaseInvoice;
    items: PurchaseInvoiceItem[];
  } | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [printingInvoiceId, setPrintingInvoiceId] = useState<string | null>(null);
  const [duplicateAlert, setDuplicateAlert] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  const branchWarehouses = refs.warehouses.filter(
    (w) => w.branch_id === branchId && w.is_active,
  );
  const supplierMap = new Map(refs.suppliers.map((s) => [s.id, s.name]));
  const supplierById = new Map(refs.suppliers.map((supplier) => [supplier.id, supplier]));
  const branchById = new Map(refs.branches.map((branch) => [branch.id, branch]));
  const productById = new Map(refs.products.map((product) => [product.id, product]));

  useEffect(() => {
    if (!printDocument) return;
    const clearPrintDocument = () => setPrintDocument(null);
    window.addEventListener('afterprint', clearPrintDocument);
    window.print();
    return () => window.removeEventListener('afterprint', clearPrintDocument);
  }, [printDocument]);

  useEffect(() => {
    if (!warehouseId || !branchWarehouses.some((w) => w.id === warehouseId)) {
      setWarehouseId(branchWarehouses[0]?.id ?? '');
    }
  }, [branchId, branchWarehouses, warehouseId]);

  useEffect(() => {
    void loadList();
    if (canPostPurchases) void handleGenNumber();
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

  async function handlePrint(invoice: PurchaseInvoice) {
    if (printingInvoiceId) return;
    setFeedback(null);
    setPrintingInvoiceId(invoice.id);
    try {
      const invoiceItems = await fetchPurchaseInvoiceItems(invoice.id);
      if (invoiceItems.length === 0) {
        throw new Error(`Detail barang untuk faktur ${invoice.invoice_number} tidak ditemukan.`);
      }
      setPrintDocument({ invoice, items: invoiceItems });
    } catch (err) {
      setFeedback({ type: 'error', message: extractPgError(err) });
    } finally {
      setPrintingInvoiceId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <PageHeader
          title="Pembelian & Faktur Supplier"
          subtitle={
            canPostPurchases
              ? 'Mencatat penerimaan barang masuk, pembaruan avg_cost tertimbang, serta jurnal hutang melalui RPC post_purchase_invoice.'
              : 'Riwayat faktur supplier untuk Accounting, termasuk cetak bon faktur pembelian.'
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

        {canPostPurchases && <form onSubmit={handleSubmit} className="space-y-5">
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
        </form>}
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
                {canPrintPurchaseInvoices && (
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.length === 0 ? (
                <tr>
                  <td colSpan={canPrintPurchaseInvoices ? 7 : 6} className="py-10 text-center text-sm text-slate-500">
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
                    {canPrintPurchaseInvoices && <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        disabled={printingInvoiceId !== null}
                        onClick={() => void handlePrint(inv)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline disabled:opacity-50"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {printingInvoiceId === inv.id ? 'Menyiapkan...' : 'Cetak bon'}
                      </button>
                    </td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {printDocument && (() => {
        const { invoice, items: invoiceItems } = printDocument;
        const supplier = supplierById.get(invoice.supplier_id);
        const branch = branchById.get(invoice.branch_id);
        const companyName = refs.settings?.company_name ?? branch?.name ?? 'Penerima';
        const discountTotal = invoiceItems.reduce(
          (sum, item) => sum + Number(item.discount_amount),
          0,
        );
        return (
          <div id="purchase-print-root" aria-hidden="true">
            <article className="invoice-print-sheet">
              <header className="invoice-print-header">
                <section>
                  <h1>{supplier?.name ?? 'Supplier'}</h1>
                  {supplier?.address && <p>{supplier.address}</p>}
                  <p>{[supplier?.city, supplier?.phone].filter(Boolean).join(' · ') || '-'}</p>
                </section>
                <section className="invoice-print-recipient">
                  <p>{companyName}</p>
                  <p>{branch?.address ?? '-'}</p>
                  <p>{[branch?.city, branch?.phone].filter(Boolean).join(' · ') || '-'}</p>
                </section>
              </header>

              <div className="invoice-print-meta">
                <div>
                  <p>Jatuh Tempo: {formatDate(invoice.due_date)}</p>
                  <p>Faktur Pembelian: {invoice.invoice_number}</p>
                </div>
                <div className="invoice-print-meta-right">
                  <p>{branch?.city ? `${branch.city}, ` : ''}{formatDate(todayISO())}</p>
                  <p>{companyName}</p>
                  <p>{branch?.address ?? '-'}</p>
                  <p>{branch?.phone ? `Telp. ${branch.phone}` : ''}</p>
                </div>
              </div>

              <table className="invoice-print-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Banyaknya</th>
                    <th>Nama Barang</th>
                    <th>Harga</th>
                    <th>Disc</th>
                    <th>Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceItems.map((item, index) => {
                    const product = productById.get(item.product_id);
                    return (
                      <tr key={item.id}>
                        <td>{index + 1}</td>
                        <td className="invoice-print-number">
                          {formatQty(item.qty)} {product?.unit ?? ''}
                        </td>
                        <td>{product?.name ?? item.product_id}</td>
                        <td className="invoice-print-number">{formatIDR(item.price)}</td>
                        <td className="invoice-print-number">{formatIDR(item.discount_amount)}</td>
                        <td className="invoice-print-number">
                          {formatIDR(
                            Math.max(
                              0,
                              Number(item.qty) * Number(item.price) - Number(item.discount_amount),
                            ),
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {invoice.note && <p className="invoice-print-note">Catatan: {invoice.note}</p>}
              <footer className="invoice-print-footer">
                <div className="invoice-print-terms">
                  <strong>NB:</strong>
                  <p>1. Barang sudah diterima dalam keadaan baik dan lengkap.</p>
                  <p>2. Barang tidak dapat dikembalikan atau ditukar.</p>
                </div>
                <div className="invoice-print-totals">
                  <div><span>Sub Total</span><span>{formatIDR(invoice.subtotal_amount)}</span></div>
                  <div><span>Discount</span><span>{formatIDR(discountTotal)}</span></div>
                  <div><span>PPN {formatQty(invoice.tax_rate)}%</span><span>{formatIDR(invoice.tax_amount)}</span></div>
                  <div className="invoice-print-grand-total">
                    <strong>Total</strong><strong>{formatIDR(invoice.total_amount)}</strong>
                  </div>
                </div>
              </footer>

              <div className="invoice-print-signatures">
                <div><span>Supplier</span><span>{supplier?.name ?? ''}</span></div>
                <div><span>Diterima oleh,</span></div>
                <div><span>Dikirim oleh,</span></div>
                <div><span>Penerima,</span><span>{companyName}</span></div>
              </div>
            </article>
          </div>
        );
      })()}
    </div>
  );
}
