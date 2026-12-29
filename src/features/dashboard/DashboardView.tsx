import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchDashboardSummary,
  type DashboardSummary,
} from '@/src/features/dashboard/api';
import {
  fetchTodayInvoiceReviewQueue,
  type InvoiceReviewRow,
} from '@/src/features/accounting/api';
import type { ReferenceData } from '@/src/features/shared/api';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import {
  formatDate,
  formatIDR,
  invoiceRemaining,
  extractPgError,
} from '@/src/lib/format';
import type { ModuleId } from '@/src/features/auth/permissions';

interface DashboardViewProps {
  refs: ReferenceData;
  onNavigate: (moduleId: ModuleId) => void;
  allowedModules: ModuleId[];
}

const STATUS_STYLE: Record<string, string> = {
  draft: 'text-amber-700',
  posted: 'text-emerald-700',
  completed: 'text-emerald-700',
  void: 'text-red-700',
};

export function DashboardView({
  refs,
  onNavigate,
  allowedModules,
}: DashboardViewProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [reviewQueue, setReviewQueue] = useState<InvoiceReviewRow[]>([]);
  const [reviewLoading, setReviewLoading] = useState(
    () => allowedModules.includes('invoice-review'),
  );
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function load() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchDashboardSummary();
      setSummary(data);
    } catch (err) {
      setErrorMsg(extractPgError(err));
    } finally {
      setIsLoading(false);
    }
  }

  async function loadReviewQueue() {
    if (!allowedModules.includes('invoice-review')) return;
    setReviewLoading(true);
    setReviewError(null);
    try {
      setReviewQueue(await fetchTodayInvoiceReviewQueue());
    } catch (err) {
      setReviewError(extractPgError(err));
    } finally {
      setReviewLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    void loadReviewQueue();
  }, []);

  const customerMap = new Map(refs.customers.map((c) => [c.id, c.name]));

  return (
    <div>
      <PageHeader
        title={allowedModules.includes('invoice-review') ? 'Dashboard Accounting' : 'Ringkasan Operasional'}
        subtitle={allowedModules.includes('invoice-review')
          ? 'Antrean invoice hari ini yang memerlukan pemeriksaan accounting.'
          : 'Pantau saldo piutang, hutang supplier, surat jalan menunggu kirim, serta verifikasi pembayaran langsung dari database.'}
        actions={
          <button
            type="button"
            onClick={() => {
              void load();
              void loadReviewQueue();
            }}
            disabled={isLoading}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Perbarui</span>
          </button>
        }
      />

      {errorMsg && (
        <div className="mb-6">
          <FeedbackBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        </div>
      )}

      {/* 4-column metric strip with hairline dividers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 mb-8">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Piutang Berjalan
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {isLoading ? '...' : formatIDR(summary?.totalReceivable ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Total sisa invoice posted
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Hutang Supplier
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {isLoading ? '...' : formatIDR(summary?.totalPayable ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Faktur beli belum lunas
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Surat Jalan Draft
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {isLoading ? '...' : summary?.draftDeliveryOrders ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {allowedModules.includes('delivery-order') ? (
              <button
                type="button"
                onClick={() => onNavigate('delivery-order')}
                className="text-teal-700 hover:underline font-medium"
              >
                Buka antrean konfirmasi
              </button>
            ) : (
              'Menunggu posting gudang'
            )}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Bayar Pending Verifikasi
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {isLoading ? '...' : summary?.pendingPayments ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Kredit retur aktif: {formatIDR(summary?.activeCustomerCredit ?? 0)}
          </div>
        </div>
      </div>

      {allowedModules.includes('invoice-review') && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden mb-8">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Invoice Belum Dikoreksi</h2>
              <p className="mt-1 text-xs text-slate-500">Antrean pemeriksaan invoice hari ini</p>
            </div>
            <button type="button" onClick={() => onNavigate('invoice-review')} className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap">
              Buka antrean ({reviewLoading ? '...' : reviewQueue.length})
            </button>
          </div>
          {reviewError ? (
            <div className="p-4 text-xs text-red-700">{reviewError}</div>
          ) : reviewLoading ? (
            <div className="p-5 text-sm text-slate-500">Memuat antrean invoice...</div>
          ) : reviewQueue.length === 0 ? (
            <div className="p-5 text-sm text-slate-500">Tidak ada invoice yang menunggu koreksi hari ini.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {reviewQueue.slice(0, 6).map(({ invoice, attention }) => (
                <button key={invoice.id} type="button" onClick={() => onNavigate('invoice-review')} className="w-full px-5 py-3 text-left hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>
                    <span className="font-mono text-xs font-medium text-slate-900">{invoice.invoice_number}</span>
                    <span className="ml-2 text-xs text-slate-600">{customerMap.get(invoice.customer_id) ?? '-'}</span>
                  </span>
                  <span className="text-xs text-amber-800">{attention.length ? attention.join(' · ') : 'Perlu diperiksa'}</span>
                </button>
              ))}
              {reviewQueue.length > 6 && (
                <div className="px-5 py-3 text-xs text-slate-500">+{reviewQueue.length - 6} invoice lainnya</div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Recent Invoices */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">
            Invoice Penjualan Terbaru
          </h2>
          {allowedModules.includes('sales-invoices') && (
            <button
              type="button"
              onClick={() => onNavigate('sales-invoices')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
            >
              Lihat semua
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Nomor</th>
                <th className="py-2.5 px-4">Tanggal</th>
                <th className="py-2.5 px-4">Toko</th>
                <th className="py-2.5 px-4">Tipe</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Sisa Tagihan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 text-xs">
                    Memuat data invoice...
                  </td>
                </tr>
              ) : !summary || summary.recentInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                    Belum ada invoice penjualan tercatat.
                  </td>
                </tr>
              ) : (
                summary.recentInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-900 whitespace-nowrap">
                      {inv.invoice_number}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDate(inv.invoice_date)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 max-w-[240px] truncate">
                      {customerMap.get(inv.customer_id) ?? '-'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {inv.sale_type === 'credit' ? 'Kredit' : 'Tunai'}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-xs font-medium ${
                        STATUS_STYLE[inv.status] ?? 'text-slate-600'
                      }`}
                    >
                      {inv.status}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                      {formatIDR(inv.total_amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      {formatIDR(invoiceRemaining(inv))}
                    </td>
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
