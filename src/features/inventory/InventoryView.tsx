import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { getSupabase } from '@/src/lib/supabase';
import type { ReferenceData } from '@/src/features/shared/api';
import type { StockMovement } from '@/src/types/database';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import { extractPgError, formatDate, formatIDR, formatQty } from '@/src/lib/format';

interface InventoryViewProps {
  refs: ReferenceData;
  onRefreshRefs: () => void;
}

export function InventoryView({ refs, onRefreshRefs }: InventoryViewProps) {
  const [tab, setTab] = useState<'balances' | 'movements'>('balances');
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [conditionFilter, setConditionFilter] = useState<'all' | 'sellable' | 'damaged'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadMovements() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from('stock_movements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;
      setMovements((data ?? []) as StockMovement[]);
    } catch (err) {
      setErrorMsg(extractPgError(err));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (tab === 'movements') {
      void loadMovements();
    }
  }, [tab]);

  const productMap = new Map(refs.products.map((p) => [p.id, p]));
  const warehouseMap = new Map(refs.warehouses.map((w) => [w.id, w.name]));
  const balances = refs.stockBalances.filter(
    (b) => conditionFilter === 'all' || b.condition === conditionFilter,
  );

  return (
    <div>
      <PageHeader
        title="Stok Gudang"
        subtitle="Tampilan baca saja (read-only). Mutasi stok hanya berubah melalui RPC transaksi resmi."
        actions={
          <button
            type="button"
            onClick={() => {
              onRefreshRefs();
              if (tab === 'movements') void loadMovements();
            }}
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

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('balances')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'balances' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Saldo Stok
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'movements' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Riwayat Mutasi
          </button>
        </div>

        {tab === 'balances' && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'sellable', 'damaged'] as const).map((cond) => (
              <button
                key={cond}
                type="button"
                onClick={() => setConditionFilter(cond)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  conditionFilter === cond ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {cond === 'all' ? 'Semua Kondisi' : cond}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'balances' ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                  <th className="py-2.5 px-4">Gudang</th>
                  <th className="py-2.5 px-4">SKU</th>
                  <th className="py-2.5 px-4">Produk</th>
                  <th className="py-2.5 px-4">Kondisi</th>
                  <th className="py-2.5 px-4 text-right">On Hand</th>
                  <th className="py-2.5 px-4 text-right">Reserved</th>
                  <th className="py-2.5 px-4 text-right">Tersedia</th>
                  <th className="py-2.5 px-4 text-right">Avg Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {balances.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                      Belum ada saldo stok tercatat.
                    </td>
                  </tr>
                ) : (
                  balances.map((b) => {
                    const prod = productMap.get(b.product_id);
                    const avail = Number(b.qty_on_hand) - Number(b.qty_reserved);
                    return (
                      <tr key={`${b.warehouse_id}-${b.product_id}-${b.condition}`}>
                        <td className="py-2.5 px-4 text-xs text-slate-700">{warehouseMap.get(b.warehouse_id) ?? '-'}</td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-900">{prod?.sku ?? '-'}</td>
                        <td className="py-2.5 px-4 text-slate-900">{prod?.name ?? '-'}</td>
                        <td className={`py-2.5 px-4 text-xs font-medium ${b.condition === 'damaged' ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {b.condition}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{formatQty(b.qty_on_hand)}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600">{formatQty(b.qty_reserved)}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium text-slate-900">{formatQty(avail)}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">{formatIDR(b.avg_cost)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                  <th className="py-2.5 px-4">Tanggal</th>
                  <th className="py-2.5 px-4">Gudang</th>
                  <th className="py-2.5 px-4">Produk</th>
                  <th className="py-2.5 px-4">Jenis</th>
                  <th className="py-2.5 px-4">Kondisi</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500">Memuat mutasi...</td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">Belum ada mutasi stok.</td>
                  </tr>
                ) : (
                  movements.map((m) => {
                    const prod = productMap.get(m.product_id);
                    return (
                      <tr key={m.id}>
                        <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">{formatDate(m.created_at)}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-700">{warehouseMap.get(m.warehouse_id) ?? '-'}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-900">{prod ? `${prod.sku} — ${prod.name}` : '-'}</td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-700">{m.movement_type}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">{m.condition}</td>
                        <td className={`py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium ${Number(m.qty) < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                          {Number(m.qty) > 0 ? `+${formatQty(m.qty)}` : formatQty(m.qty)}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-500 max-w-[200px] truncate">{m.note ?? '-'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
