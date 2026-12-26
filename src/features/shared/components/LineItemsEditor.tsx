import { Plus, Trash2 } from 'lucide-react';
import type { Product, ProductPrice, StockBalance } from '@/src/types/database';
import { getAvailableStock, getLatestListPrice } from '@/src/features/shared/api';
import { formatIDR, formatQty, sanitizeNumberInput } from '@/src/lib/format';

export interface EditableLineItem {
  key: string;
  product_id: string;
  qty: string;
  price: string;
  discount_amount: string;
}

interface LineItemsEditorProps {
  items: EditableLineItem[];
  onChange: (items: EditableLineItem[]) => void;
  products: Product[];
  productPrices?: ProductPrice[];
  stockBalances?: StockBalance[];
  branchId: string;
  warehouseId: string;
  mode: 'sale' | 'purchase' | 'return';
  disabled?: boolean;
}

export function createEmptyLineItem(): EditableLineItem {
  return {
    key: crypto.randomUUID(),
    product_id: '',
    qty: '1',
    price: '0',
    discount_amount: '0',
  };
}

export function LineItemsEditor({
  items,
  onChange,
  products,
  productPrices = [],
  stockBalances = [],
  branchId,
  warehouseId,
  mode,
  disabled = false,
}: LineItemsEditorProps) {
  const showDiscount = mode !== 'return';

  function updateItem(key: string, patch: Partial<EditableLineItem>) {
    onChange(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function handleProductSelect(key: string, productId: string) {
    const prod = products.find((p) => p.id === productId);
    let defaultPrice = '0';
    if (prod) {
      if (mode === 'purchase') {
        defaultPrice = String(prod.purchase_price ?? 0);
      } else {
        const listPrice = getLatestListPrice(productPrices, productId, branchId);
        defaultPrice = String(listPrice || prod.purchase_price || 0);
      }
    }
    updateItem(key, { product_id: productId, price: defaultPrice, discount_amount: '0' });
  }

  function addRow() {
    onChange([...items, createEmptyLineItem()]);
  }

  function removeRow(key: string) {
    if (items.length <= 1) return;
    onChange(items.filter((i) => i.key !== key));
  }

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
              <th className="py-2.5 px-3 min-w-[220px]">Produk</th>
              {mode === 'sale' && (
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Tersedia</th>
              )}
              <th className="py-2.5 px-3 text-right w-28">Qty</th>
              <th className="py-2.5 px-3 text-right w-36">Harga</th>
              {showDiscount && (
                <th className="py-2.5 px-3 text-right w-36">Diskon (Rp)</th>
              )}
              <th className="py-2.5 px-3 text-right w-36 whitespace-nowrap">
                Subtotal Baris
              </th>
              <th className="py-2.5 px-2 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => {
              const qty = Number(item.qty) || 0;
              const price = Number(item.price) || 0;
              const disc = showDiscount ? Number(item.discount_amount) || 0 : 0;
              const net = Math.max(0, qty * price - disc);
              const avail =
                mode === 'sale' && item.product_id && warehouseId
                  ? getAvailableStock(stockBalances, warehouseId, item.product_id)
                  : null;

              return (
                <tr key={item.key} className="hover:bg-slate-50/60">
                  <td className="py-2 px-3">
                    <select
                      value={item.product_id}
                      disabled={disabled}
                      onChange={(e) => handleProductSelect(item.key, e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                    >
                      <option value="">Pilih produk...</option>
                      {products
                        .filter((p) => p.is_active)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name} ({p.unit})
                          </option>
                        ))}
                    </select>
                  </td>
                  {mode === 'sale' && (
                    <td className="py-2 px-3 text-right font-mono text-xs tabular-nums text-slate-600">
                      {avail === null ? '-' : (
                        <span className={avail < qty ? 'text-red-700 font-medium' : ''}>
                          {formatQty(avail)}
                        </span>
                      )}
                    </td>
                  )}
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={disabled}
                      value={item.qty}
                      onChange={(e) =>
                        updateItem(item.key, { qty: sanitizeNumberInput(e.target.value) })
                      }
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-right font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={disabled}
                      value={item.price}
                      onChange={(e) =>
                        updateItem(item.key, { price: sanitizeNumberInput(e.target.value) })
                      }
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-right font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </td>
                  {showDiscount && (
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={disabled}
                        value={item.discount_amount}
                        onChange={(e) =>
                          updateItem(item.key, {
                            discount_amount: sanitizeNumberInput(e.target.value),
                          })
                        }
                        className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-right font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </td>
                  )}
                  <td className="py-2 px-3 text-right font-mono text-sm tabular-nums text-slate-900">
                    {formatIDR(net)}
                  </td>
                  <td className="py-2 px-2 text-center">
                    <button
                      type="button"
                      disabled={disabled || items.length <= 1}
                      onClick={() => removeRow(item.key)}
                      aria-label="Hapus baris"
                      className="p-1.5 rounded text-slate-400 hover:text-red-700 disabled:opacity-30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-3 py-2.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between">
        <button
          type="button"
          onClick={addRow}
          disabled={disabled}
          className="h-8 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Baris</span>
        </button>
        <span className="text-xs text-slate-500">
          {items.length} baris · angka resmi dihitung oleh database
        </span>
      </div>
    </div>
  );
}
