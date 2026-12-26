import { useState } from 'react';
import { getLatestListPrice, type ReferenceData } from '@/src/features/shared/api';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { formatIDR } from '@/src/lib/format';

interface CatalogViewProps {
  refs: ReferenceData;
  branchId: string;
}

export function CatalogView({ refs, branchId }: CatalogViewProps) {
  const [tab, setTab] = useState<'products' | 'customers'>('products');
  const [search, setSearch] = useState('');
  const q = search.toLowerCase();

  return (
    <div>
      <PageHeader
        title="Produk, Harga & Pelanggan"
        subtitle="Referensi baca saja untuk pembuatan pesanan penjualan kredit."
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'products' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Produk & Harga
          </button>
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'customers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Pelanggan
          </button>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau kode..."
          className="h-9 w-64 px-3 rounded-lg border border-slate-300 bg-white text-xs"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'products' ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                  <th className="py-2.5 px-4">SKU</th>
                  <th className="py-2.5 px-4">Nama Produk</th>
                  <th className="py-2.5 px-4">Satuan</th>
                  <th className="py-2.5 px-4 text-right">Harga Jual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refs.products
                  .filter(
                    (p) =>
                      p.name.toLowerCase().includes(q) ||
                      p.sku.toLowerCase().includes(q),
                  )
                  .map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono text-xs">{p.sku}</td>
                      <td className="py-2.5 px-4 text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{p.unit}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                        {formatIDR(getLatestListPrice(refs.productPrices, p.id, branchId))}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                  <th className="py-2.5 px-4">Kode</th>
                  <th className="py-2.5 px-4">Nama Toko</th>
                  <th className="py-2.5 px-4">Kota</th>
                  <th className="py-2.5 px-4 text-right">Limit Kredit</th>
                  <th className="py-2.5 px-4 text-right">TOP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refs.customers
                  .filter(
                    (c) =>
                      c.name.toLowerCase().includes(q) ||
                      c.code.toLowerCase().includes(q),
                  )
                  .map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-mono text-xs">{c.code}</td>
                      <td className="py-2.5 px-4 text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{c.city ?? '-'}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{formatIDR(c.credit_limit)}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{c.payment_term_days} hr</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
