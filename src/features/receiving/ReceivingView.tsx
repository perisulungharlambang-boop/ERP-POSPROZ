import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  completePurchaseReceiptReview,
  fetchPendingPurchaseReceipts,
  type PendingPurchaseReceipt,
} from '@/src/features/receiving/api';
import type { ReferenceData } from '@/src/features/shared/api';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { extractPgError, formatDate } from '@/src/lib/format';

interface ReceivingViewProps {
  refs: ReferenceData;
}

export function ReceivingView({ refs }: ReceivingViewProps) {
  const [receipts, setReceipts] = useState<PendingPurchaseReceipt[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
      setReceipts(await fetchPendingPurchaseReceipts());
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function markChecked(receipt: PendingPurchaseReceipt) {
    if (checkingId) return;
    setCheckingId(receipt.id);
    setFeedback(null);
    try {
      await completePurchaseReceiptReview(receipt.id);
      setFeedback({
        type: 'success',
        message: `Penerimaan ${receipt.invoice_number} ditandai sudah diperiksa.`,
      });
      await load();
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setCheckingId(null);
    }
  }

  const supplierNames = new Map(refs.suppliers.map((supplier) => [supplier.id, supplier.name]));
  const warehouseNames = new Map(refs.warehouses.map((warehouse) => [warehouse.id, warehouse.name]));

  return (
    <div>
      <PageHeader
        title="Penerimaan Barang"
        subtitle="Antrean faktur pembelian yang sudah diposting dan menunggu pemeriksaan Gudang."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={isLoading}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Perbarui
          </button>
        }
      />

      <p className="mb-5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-900">
        Pemeriksaan ini mencatat tindak lanjut Gudang setelah faktur diposting. Alur posting stok, hutang, dan jurnal tidak diubah.
      </p>

      {feedback && (
        <div className="mb-5">
          <FeedbackBanner
            type={feedback.type}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Menunggu pemeriksaan</h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            {isLoading ? '...' : receipts.length}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-600">
                <th className="px-4 py-2.5">Nomor faktur</th>
                <th className="px-4 py-2.5">Supplier</th>
                <th className="px-4 py-2.5">Gudang</th>
                <th className="px-4 py-2.5">Tanggal faktur</th>
                <th className="px-4 py-2.5">Masuk antrean</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">Memuat antrean penerimaan...</td></tr>
              ) : receipts.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">Tidak ada penerimaan barang yang menunggu pemeriksaan.</td></tr>
              ) : receipts.map((receipt) => (
                <tr key={receipt.id}>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-900">{receipt.invoice_number}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{supplierNames.get(receipt.supplier_id) ?? '-'}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{receipt.warehouse_id ? warehouseNames.get(receipt.warehouse_id) ?? '-' : '-'}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{formatDate(receipt.invoice_date)}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{formatDate(receipt.review_created_at)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      disabled={checkingId !== null}
                      onClick={() => void markChecked(receipt)}
                      className="text-xs font-medium text-teal-700 hover:underline disabled:opacity-50"
                    >
                      {checkingId === receipt.id ? 'Menyimpan...' : 'Tandai sudah diperiksa'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
