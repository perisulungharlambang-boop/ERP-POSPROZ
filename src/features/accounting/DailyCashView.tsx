import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchVerifiedPaymentsForDate } from '@/src/features/accounting/api';
import type { PaymentIn } from '@/src/types/database';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { extractPgError, formatDate, formatIDR, todayISO } from '@/src/lib/format';

export function DailyCashView() {
  const [date, setDate] = useState(todayISO);
  const [payments, setPayments] = useState<PaymentIn[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function load() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      setPayments(await fetchVerifiedPaymentsForDate(date));
    } catch (error) {
      setErrorMsg(extractPgError(error));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const totals = useMemo(() => {
    const sum = (method: PaymentIn['method']) =>
      payments
        .filter((payment) => payment.method === method)
        .reduce((total, payment) => total + Number(payment.amount), 0);
    return {
      cash: sum('cash'),
      transfer: sum('transfer'),
      giro: sum('giro'),
      total: payments.reduce((total, payment) => total + Number(payment.amount), 0),
    };
  }, [payments]);

  return (
    <div>
      <PageHeader
        title="Kas Harian"
        subtitle="Penerimaan yang sudah terverifikasi, diringkas per metode pembayaran."
        actions={
          <button type="button" onClick={() => window.print()} className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 print:hidden">
            Cetak
          </button>
        }
      />

      <div className="mb-5 flex items-end gap-3 print:hidden">
        <label className="text-xs font-medium text-slate-600">
          Tanggal
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 block h-9 rounded-lg border border-slate-300 px-2.5 font-mono text-xs" />
        </label>
        <button type="button" onClick={() => void load()} disabled={isLoading} className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Tampilkan
        </button>
      </div>
      <p className="hidden print:block mb-4 text-sm text-slate-600">Tanggal: {formatDate(date)}</p>

      {errorMsg && (
        <div className="mb-5 print:hidden">
          <FeedbackBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {[
          ['Kas Tunai', totals.cash],
          ['Transfer', totals.transfer],
          ['Giro', totals.giro],
          ['Total Penerimaan', totals.total],
        ].map(([label, amount]) => (
          <div key={label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">{label}</div>
            <div className="mt-2 text-base font-semibold font-mono text-slate-900">{isLoading ? '...' : formatIDR(Number(amount))}</div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Pembayaran Terverifikasi</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                <th className="py-2.5 px-4">Nomor</th>
                <th className="py-2.5 px-4">Waktu Catat</th>
                <th className="py-2.5 px-4">Metode</th>
                <th className="py-2.5 px-4">Referensi</th>
                <th className="py-2.5 px-4 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={5} className="py-8 text-center text-xs text-slate-500">Memuat penerimaan...</td></tr>
              ) : payments.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-xs text-slate-500">Belum ada pembayaran terverifikasi pada tanggal ini.</td></tr>
              ) : payments.map((payment) => (
                <tr key={payment.id}>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-900">{payment.payment_number}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{formatDate(payment.payment_date)}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-700">{payment.method}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{payment.reference_number ?? '-'}</td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs">{formatIDR(payment.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
