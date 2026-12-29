import { Fragment, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchTodayInvoiceReviewQueue,
  submitInvoiceCorrection,
  type InvoiceCorrectionAction,
  type InvoiceReviewRow,
} from '@/src/features/accounting/api';
import type { ReferenceData } from '@/src/features/shared/api';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { extractPgError, formatDate, formatIDR, formatQty } from '@/src/lib/format';

interface InvoiceReviewViewProps {
  refs: ReferenceData;
}

export function InvoiceReviewView({ refs }: InvoiceReviewViewProps) {
  const [rows, setRows] = useState<InvoiceReviewRow[]>([]);
  const [selected, setSelected] = useState<{
    row: InvoiceReviewRow;
    action: InvoiceCorrectionAction;
  } | null>(null);
  const [note, setNote] = useState('');
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
      setRows(await fetchTodayInvoiceReviewQueue());
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const customerNames = new Map(refs.customers.map((customer) => [
    customer.id,
    customer.name,
  ]));

  async function submit(action: InvoiceCorrectionAction) {
    if (!selected || savingId) return;
    const invoiceId = selected.row.invoice.id;
    setFeedback(null);
    setSavingId(invoiceId);
    try {
      await submitInvoiceCorrection({
        invoice_id: invoiceId,
        action,
        note: note.trim() || null,
      });
      setFeedback({
        type: 'success',
        message:
          action === 'corrected'
            ? `Invoice ${selected.row.invoice.invoice_number} ditandai sudah dikoreksi.`
            : `Catatan koreksi invoice ${selected.row.invoice.invoice_number} tersimpan.`,
      });
      setSelected(null);
      setNote('');
      await load();
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Pemeriksaan Invoice"
        subtitle="Antrean invoice bertanggal hari ini. Data invoice hanya dapat dilihat; catatan pemeriksaan disimpan terpisah sebagai riwayat audit."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={isLoading}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Perbarui
          </button>
        }
      />

      {feedback && (
        <div className="mb-5">
          <FeedbackBanner
            type={feedback.type}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-sm text-slate-900">
            Invoice Belum Dikoreksi
          </h2>
          <span className="text-xs text-slate-500">{rows.length} invoice</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                <th className="py-2.5 px-4">Invoice / Toko</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Perhatian</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={5} className="py-8 text-center text-xs text-slate-500">Memuat antrean...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-sm text-slate-500">Semua invoice hari ini sudah dikoreksi.</td></tr>
              ) : rows.map((row) => {
                const { invoice, attention } = row;
                const isExpanded = expandedInvoiceId === invoice.id;
                return (
                  <Fragment key={invoice.id}>
                    <tr key={invoice.id} className="align-top hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs font-medium text-slate-900">{invoice.invoice_number}</div>
                        <div className="text-xs text-slate-600 mt-1">{customerNames.get(invoice.customer_id) ?? 'Toko tidak diketahui'}</div>
                        <div className="text-[11px] text-slate-400 mt-1">{formatDate(invoice.invoice_date)}</div>
                        <button
                          type="button"
                          onClick={() => setExpandedInvoiceId(isExpanded ? null : invoice.id)}
                          className="mt-1 text-[11px] font-medium text-teal-700 hover:underline"
                        >
                          {isExpanded ? 'Tutup rincian' : 'Lihat rincian read-only'}
                        </button>
                      </td>
                      <td className={`py-3 px-4 text-xs font-medium ${invoice.status === 'void' ? 'text-red-700' : 'text-slate-700'}`}>
                        {invoice.status} · {invoice.sale_type === 'cash' ? 'Tunai' : 'Kredit'}
                      </td>
                      <td className="py-3 px-4">
                        {attention.length > 0 ? (
                          <ul className="space-y-1">
                            {attention.map((item) => <li key={item} className="text-xs text-amber-800">{item}</li>)}
                          </ul>
                        ) : <span className="text-xs text-emerald-700">Tidak ada indikator khusus</span>}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs whitespace-nowrap">{formatIDR(invoice.total_amount)}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => { setSelected({ row, action: 'note' }); setNote(''); }}
                            className="h-8 px-2.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Catatan
                          </button>
                          <button
                            type="button"
                            onClick={() => { setSelected({ row, action: 'corrected' }); setNote(''); }}
                            className="h-8 px-2.5 rounded-md bg-teal-700 text-xs font-medium text-white hover:bg-teal-800"
                          >
                            Sudah Dikoreksi
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr key={`${invoice.id}-details`} className="bg-slate-50">
                        <td colSpan={5} className="px-5 py-4">
                          <div className="mb-2 text-xs font-semibold text-slate-700">Rincian invoice — hanya baca</div>
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[700px] text-xs">
                              <thead>
                                <tr className="border-b border-slate-200 text-left text-slate-500">
                                  <th className="py-2 pr-3">Produk</th>
                                  <th className="py-2 px-2 text-right">Qty Invoice</th>
                                  <th className="py-2 px-2 text-right">Qty Surat Jalan</th>
                                  <th className="py-2 px-2 text-right">Harga Standar</th>
                                  <th className="py-2 px-2 text-right">Harga Invoice</th>
                                  <th className="py-2 pl-2 text-right">Diskon</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {row.items.map((item) => {
                                  const product = refs.products.find((entry) => entry.id === item.product_id);
                                  return (
                                    <tr key={item.id}>
                                      <td className="py-2 pr-3 text-slate-800">{product ? `${product.sku} — ${product.name}` : item.product_id}</td>
                                      <td className="py-2 px-2 text-right font-mono">{formatQty(item.qty)}</td>
                                      <td className="py-2 px-2 text-right font-mono">{item.delivery_qty === null ? '-' : formatQty(item.delivery_qty)}</td>
                                      <td className="py-2 px-2 text-right font-mono">{formatIDR(item.list_price)}</td>
                                      <td className="py-2 px-2 text-right font-mono">{formatIDR(item.price)}</td>
                                      <td className="py-2 pl-2 text-right font-mono">{formatIDR(item.discount_amount)}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              {selected.action === 'note' ? 'Catatan koreksi' : 'Tandai sudah dikoreksi'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {selected.row.invoice.invoice_number} · {customerNames.get(selected.row.invoice.customer_id) ?? '-'}
            </p>
            <label className="block mt-4 text-xs font-medium text-slate-700">
              Catatan {selected.action === 'note' ? '(wajib)' : '(opsional)'}
            </label>
            <textarea
              rows={4}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Tuliskan hasil pemeriksaan atau tindak lanjut..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingId !== null}
                onClick={() => setSelected(null)}
                className="h-9 px-4 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingId !== null || (selected.action === 'note' && !note.trim())}
                onClick={() => void submit(selected.action)}
                className="h-9 px-4 rounded-lg bg-teal-700 text-xs font-medium text-white disabled:bg-slate-300"
              >
                {savingId ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
