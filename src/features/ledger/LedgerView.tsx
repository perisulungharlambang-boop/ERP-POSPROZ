import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { getSupabase } from '@/src/lib/supabase';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { extractPgError, formatDate, formatIDR } from '@/src/lib/format';

interface JournalEntryRow {
  id: string;
  journal_number: string;
  journal_date: string;
  source: string;
  description: string | null;
}

interface JournalLineRow {
  id: string;
  journal_entry_id: string;
  account_id: string;
  debit: number;
  credit: number;
}

interface AccountRow {
  id: string;
  code: string;
  name: string;
}

interface PeriodRow {
  id: string;
  year: number;
  month: number;
  is_closed: boolean;
}

export function LedgerView() {
  const [tab, setTab] = useState<'journals' | 'periods'>('journals');
  const [entries, setEntries] = useState<JournalEntryRow[]>([]);
  const [lines, setLines] = useState<JournalLineRow[]>([]);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function load() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabase();
      const [entRes, lineRes, accRes, perRes] = await Promise.all([
        supabase
          .from('journal_entries')
          .select('id, journal_number, journal_date, source, description')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('journal_lines')
          .select('id, journal_entry_id, account_id, debit, credit'),
        supabase.from('chart_of_accounts').select('id, code, name').order('code'),
        supabase
          .from('accounting_periods')
          .select('id, year, month, is_closed')
          .order('year', { ascending: false })
          .order('month', { ascending: false }),
      ]);
      const err = entRes.error || lineRes.error || accRes.error || perRes.error;
      if (err) throw err;

      setEntries((entRes.data ?? []) as JournalEntryRow[]);
      setLines((lineRes.data ?? []) as JournalLineRow[]);
      setAccounts((accRes.data ?? []) as AccountRow[]);
      setPeriods((perRes.data ?? []) as PeriodRow[]);
    } catch (err) {
      setErrorMsg(extractPgError(err));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const selectedEntry = entries.find((e) => e.id === selectedId) ?? null;
  const selectedLines = selectedEntry
    ? lines.filter((l) => l.journal_entry_id === selectedEntry.id)
    : [];
  const totalDebit = selectedLines.reduce((s, l) => s + Number(l.debit), 0);
  const totalCredit = selectedLines.reduce((s, l) => s + Number(l.credit), 0);

  return (
    <div>
      <PageHeader
        title="Buku Besar & Periode Akuntansi"
        subtitle="Tampilan baca saja (read-only). Jurnal otomatis terbentuk dan diverifikasi seimbang di dalam RPC database."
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

      {errorMsg && (
        <div className="mb-6">
          <FeedbackBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        </div>
      )}

      <div className="mb-4 flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('journals')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'journals' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Jurnal Umum
        </button>
        <button
          type="button"
          onClick={() => setTab('periods')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'periods' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Periode Akuntansi
        </button>
      </div>

      {tab === 'journals' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                    <th className="py-2.5 px-4">Nomor Jurnal</th>
                    <th className="py-2.5 px-4">Tanggal</th>
                    <th className="py-2.5 px-4">Sumber</th>
                    <th className="py-2.5 px-4">Deskripsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entries.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                        Belum ada jurnal tercatat.
                      </td>
                    </tr>
                  ) : (
                    entries.map((entry) => (
                      <tr
                        key={entry.id}
                        onClick={() => setSelectedId(entry.id)}
                        className={`cursor-pointer ${
                          selectedId === entry.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-900 whitespace-nowrap">
                          {entry.journal_number}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {formatDate(entry.journal_date)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                          {entry.source}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-800 truncate max-w-[220px]">
                          {entry.description ?? '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
            {!selectedEntry ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Pilih satu jurnal di sebelah kiri untuk melihat detail baris debit dan kredit.
              </div>
            ) : (
              <div>
                <h2 className="text-sm font-semibold font-mono text-slate-900">
                  {selectedEntry.journal_number}
                </h2>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  {selectedEntry.description ?? '-'}
                </p>

                <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                      <th className="py-2 px-3">Akun</th>
                      <th className="py-2 px-3 text-right">Debit</th>
                      <th className="py-2 px-3 text-right">Kredit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedLines.map((line) => {
                      const acc = accountMap.get(line.account_id);
                      return (
                        <tr key={line.id}>
                          <td className="py-2 px-3 text-slate-900">
                            {acc ? `${acc.code} — ${acc.name}` : line.account_id.slice(0, 8)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {Number(line.debit) > 0 ? formatIDR(line.debit) : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {Number(line.credit) > 0 ? formatIDR(line.credit) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                      <td className="py-2 px-3">Total</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{formatIDR(totalDebit)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{formatIDR(totalCredit)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden max-w-2xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                <th className="py-2.5 px-4">Tahun</th>
                <th className="py-2.5 px-4">Bulan</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {periods.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-sm text-slate-500">
                    Belum ada periode akuntansi yang dikonfigurasi (default terbuka).
                  </td>
                </tr>
              ) : (
                periods.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">{p.year}</td>
                    <td className="py-2.5 px-4 font-mono text-xs">{String(p.month).padStart(2, '0')}</td>
                    <td className={`py-2.5 px-4 text-xs font-medium ${p.is_closed ? 'text-red-700' : 'text-emerald-700'}`}>
                      {p.is_closed ? 'Tertutup' : 'Terbuka'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
