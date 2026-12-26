import { useEffect, useState, type FormEvent } from 'react';
import {
  getActiveCustomerCredit,
  type ReferenceData,
} from '@/src/features/shared/api';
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
  formatIDR,
  isDuplicateDocError,
  sanitizeNumberInput,
  todayISO,
} from '@/src/lib/format';
import { submitCreditSale } from '@/src/features/credit-sale/api';
import type { DeliveryType, OrderChannel } from '@/src/types/database';
import { ZodError } from 'zod';

interface CreditSaleViewProps {
  refs: ReferenceData;
  defaultBranchId: string;
  onDataChanged: () => void;
}

export function CreditSaleView({
  refs,
  defaultBranchId,
  onDataChanged,
}: CreditSaleViewProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [warehouseId, setWarehouseId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [orderChannel, setOrderChannel] = useState<OrderChannel>('sales_visit');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('own_fleet');
  const [deliveryDate, setDeliveryDate] = useState(todayISO());
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [doNumber, setDoNumber] = useState('');
  const [note, setNote] = useState('');
  const [creditInput, setCreditInput] = useState('0');
  const [items, setItems] = useState<EditableLineItem[]>([createEmptyLineItem()]);

  const [isGeneratingInv, setIsGeneratingInv] = useState(false);
  const [isGeneratingDo, setIsGeneratingDo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateAlert, setDuplicateAlert] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  const branchWarehouses = refs.warehouses.filter(
    (w) => w.branch_id === branchId && w.is_active,
  );
  const branchCustomers = refs.customers.filter(
    (c) => c.branch_id === branchId && c.is_active,
  );

  useEffect(() => {
    if (!warehouseId || !branchWarehouses.some((w) => w.id === warehouseId)) {
      setWarehouseId(branchWarehouses[0]?.id ?? '');
    }
  }, [branchId, branchWarehouses, warehouseId]);

  useEffect(() => {
    if (branchId && !invoiceNumber) {
      void handleGenInv();
    }
    if (branchId && !doNumber) {
      void handleGenDo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  async function handleGenInv() {
    setIsGeneratingInv(true);
    try {
      const next = await generateNextDocNumber('INV', branchId);
      setInvoiceNumber(next);
      setDuplicateAlert(false);
    } finally {
      setIsGeneratingInv(false);
    }
  }

  async function handleGenDo() {
    setIsGeneratingDo(true);
    try {
      const next = await generateNextDocNumber('DO', branchId);
      setDoNumber(next);
      setDuplicateAlert(false);
    } finally {
      setIsGeneratingDo(false);
    }
  }

  const activeCredit = customerId
    ? getActiveCustomerCredit(refs.customerCredits, customerId)
    : 0;
  const estSubtotal = items.reduce((sum, i) => {
    const line = (Number(i.qty) || 0) * (Number(i.price) || 0) - (Number(i.discount_amount) || 0);
    return sum + Math.max(0, line);
  }, 0);
  const maxUsableCredit = Math.min(activeCredit, estSubtotal);
  const selectedCustomer = branchCustomers.find((c) => c.id === customerId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFeedback(null);
    setDuplicateAlert(false);

    const creditAmount = Number(creditInput) || 0;
    if (creditAmount > activeCredit) {
      setFeedback({
        type: 'error',
        message: `Kredit retur yang dipakai (${formatIDR(creditAmount)}) melebihi sisa kredit aktif toko (${formatIDR(activeCredit)}).`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitCreditSale({
        p_branch_id: branchId,
        p_warehouse_id: warehouseId,
        p_customer_id: customerId,
        p_order_channel: orderChannel,
        p_delivery_type: deliveryType,
        p_delivery_date: deliveryDate,
        p_invoice_number: invoiceNumber.trim(),
        p_do_number: doNumber.trim(),
        p_items: items.map((i) => ({
          product_id: i.product_id,
          qty: Number(i.qty) || 0,
          price: Number(i.price) || 0,
          discount_amount: Number(i.discount_amount) || 0,
        })),
        p_note: note.trim() || null,
        p_credit_amount: creditAmount,
      });

      setFeedback({
        type: 'success',
        message: `Penjualan kredit draft tersimpan (${invoiceNumber} / ${doNumber}). Total resmi: ${formatIDR(res.total_amount)}, kredit dipakai: ${formatIDR(res.credit_amount)}, sisa tagihan: ${formatIDR(res.amount_due)}.`,
      });
      setItems([createEmptyLineItem()]);
      setCreditInput('0');
      setNote('');
      onDataChanged();
    } catch (err) {
      if (err instanceof ZodError) {
        setFeedback({
          type: 'error',
          message: err.issues.map((i) => i.message).join(' | '),
        });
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
    <div>
      <PageHeader
        title="Penjualan Kredit"
        subtitle="Membuat surat jalan draft dan invoice draft beserta reservasi stok sellable melalui RPC create_credit_sale."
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

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Cabang
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                disabled={isSubmitting}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {refs.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Gudang Asal
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                disabled={isSubmitting}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">Pilih gudang...</option>
                {branchWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Toko / Pelanggan
              </label>
              <select
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setCreditInput('0');
                }}
                disabled={isSubmitting}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">Pilih toko...</option>
                {branchCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
              {selectedCustomer && (
                <div className="mt-1 text-xs text-slate-500">
                  Limit: <span className="font-mono">{formatIDR(selectedCustomer.credit_limit)}</span> · TOP {selectedCustomer.payment_term_days} hari
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Channel Pesanan
              </label>
              <select
                value={orderChannel}
                onChange={(e) => setOrderChannel(e.target.value as OrderChannel)}
                disabled={isSubmitting}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="sales_visit">Kunjungan Sales</option>
                <option value="phone">Telepon</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="walk_in">Walk In</option>
                <option value="counter">Counter</option>
                <option value="marketplace">Marketplace</option>
                <option value="other">Lainnya</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Tipe Pengiriman
              </label>
              <select
                value={deliveryType}
                onChange={(e) => setDeliveryType(e.target.value as DeliveryType)}
                disabled={isSubmitting}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="own_fleet">Armada Sendiri</option>
                <option value="expedition">Ekspedisi</option>
                <option value="customer_pickup">Ambil Sendiri</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Tanggal Kirim
              </label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                disabled={isSubmitting}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <DocNumberField
              id="credit-inv-number"
              label="Nomor Invoice (INV/YYYY/MM/0001)"
              value={invoiceNumber}
              onChange={setInvoiceNumber}
              onGenerateNew={() => void handleGenInv()}
              isGenerating={isGeneratingInv}
              showGenerateHighlight={duplicateAlert}
              disabled={isSubmitting}
            />
            <DocNumberField
              id="credit-do-number"
              label="Nomor Surat Jalan (DO/YYYY/MM/0001)"
              value={doNumber}
              onChange={setDoNumber}
              onGenerateNew={() => void handleGenDo()}
              isGenerating={isGeneratingDo}
              showGenerateHighlight={duplicateAlert}
              disabled={isSubmitting}
            />
          </div>
        </div>

        <LineItemsEditor
          items={items}
          onChange={setItems}
          products={refs.products}
          productPrices={refs.productPrices}
          stockBalances={refs.stockBalances}
          branchId={branchId}
          warehouseId={warehouseId}
          mode="sale"
          disabled={isSubmitting}
        />

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 max-w-2xl">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Pemakaian Kredit Retur (p_credit_amount)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={creditInput}
                onChange={(e) => setCreditInput(sanitizeNumberInput(e.target.value))}
                disabled={isSubmitting || activeCredit <= 0}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-right font-mono text-sm tabular-nums disabled:bg-slate-50"
              />
              <div className="mt-1 text-xs text-slate-500 flex items-center justify-between">
                <span>Kredit aktif: {formatIDR(activeCredit)}</span>
                {activeCredit > 0 && (
                  <button
                    type="button"
                    onClick={() => setCreditInput(String(Math.round(maxUsableCredit)))}
                    className="text-teal-700 hover:underline font-medium"
                  >
                    Pakai Maks
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Catatan (opsional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={isSubmitting}
                placeholder="Catatan pengiriman atau pesanan"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-3 shrink-0">
            <div className="text-xs text-slate-500">
              Estimasi sebelum PPN:{' '}
              <span className="font-mono font-medium text-slate-900">
                {formatIDR(estSubtotal)}
              </span>
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-6 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium whitespace-nowrap transition-colors"
            >
              {isSubmitting ? 'Menyimpan...' : 'Buat Penjualan Kredit Draft'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
