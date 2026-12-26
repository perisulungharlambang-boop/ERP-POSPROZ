import { useEffect, useState } from 'react';
import { Lock, RefreshCw } from 'lucide-react';
import {
  fetchDeliveryOrders,
  submitPostDeliveryOrder,
  type DeliveryOrderWithItems,
} from '@/src/features/delivery-order/api';
import type { ReferenceData } from '@/src/features/shared/api';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { extractPgError, formatDate, formatQty } from '@/src/lib/format';
import { ZodError } from 'zod';

interface DeliveryOrderViewProps {
  refs: ReferenceData;
  onDataChanged: () => void;
}

export function DeliveryOrderView({
  refs,
  onDataChanged,
}: DeliveryOrderViewProps) {
  const [orders, setOrders] = useState<DeliveryOrderWithItems[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'draft' | 'all'>('draft');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
      const data = await fetchDeliveryOrders();
      setOrders(data);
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
  const productMap = new Map(refs.products.map((p) => [p.id, p]));
  const warehouseMap = new Map(refs.warehouses.map((w) => [w.id, w.name]));

  const visibleOrders =
    filter === 'draft' ? orders.filter((o) => o.status === 'draft') : orders;
  const selected = orders.find((o) => o.id === selectedId) ?? null;

  async function handleConfirmDO(order: DeliveryOrderWithItems) {
    if (isSubmitting) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      // Strictly prefill qty_actual identically from DO items (no partial delivery allowed).
      await submitPostDeliveryOrder({
        p_do_id: order.id,
        p_items: order.items.map((item) => ({
          product_id: item.product_id,
          qty_actual: Number(item.qty),
        })),
      });
      setFeedback({
        type: 'success',
        message: `Surat jalan ${order.do_number} berhasil diposting. Stok keluar, invoice posted, dan jurnal penjualan/HPP telah dibentuk.`,
      });
      setSelectedId(null);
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

  return (
    <div>
      <PageHeader
        title="Surat Jalan"
        subtitle="Konfirmasi barang keluar memuat persis seluruh item DO. Pengiriman sebagian tidak didukung pada baseline."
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
          onClick={() => setFilter('draft')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            filter === 'draft'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Menunggu Kirim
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
          Semua DO
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Nomor DO</th>
                  <th className="py-2.5 px-4">Tanggal</th>
                  <th className="py-2.5 px-4">Toko</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                      Memuat surat jalan...
                    </td>
                  </tr>
                ) : visibleOrders.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                      Tidak ada surat jalan pada filter ini.
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedId(order.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedId === order.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-900 whitespace-nowrap">
                        {order.do_number}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatDate(order.delivery_date)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-900 truncate max-w-[200px]">
                        {customerMap.get(order.customer_id) ?? '-'}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-700">
                        <span
                          className={
                            order.status === 'draft'
                              ? 'text-amber-700'
                              : order.status === 'posted'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                          }
                        >
                          {order.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          {!selected ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Pilih satu surat jalan di sebelah kiri untuk meninjau item dan memposting pengiriman.
            </div>
          ) : (
            <div>
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-semibold font-mono text-slate-900">
                    {selected.do_number}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {customerMap.get(selected.customer_id) ?? '-'} ·{' '}
                    {warehouseMap.get(selected.warehouse_id) ?? '-'}
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-700">
                  {selected.status}
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>Item terkunci sesuai DO (qty_actual)</span>
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                      <th className="py-2 px-3">Produk</th>
                      <th className="py-2 px-3 text-right">Qty DO</th>
                      <th className="py-2 px-3 text-right">Qty Aktual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selected.items.map((item) => {
                      const prod = productMap.get(item.product_id);
                      return (
                        <tr key={item.id}>
                          <td className="py-2 px-3 text-xs text-slate-900">
                            {prod ? `${prod.sku} — ${prod.name}` : item.product_id}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-xs tabular-nums text-slate-600">
                            {formatQty(item.qty)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-xs tabular-nums font-semibold text-slate-900">
                            {formatQty(item.qty)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {selected.status === 'draft' && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleConfirmDO(selected)}
                  className="mt-6 w-full h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium transition-colors"
                >
                  {isSubmitting
                    ? 'Memposting surat jalan...'
                    : 'Konfirmasi & Posting Surat Jalan'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
