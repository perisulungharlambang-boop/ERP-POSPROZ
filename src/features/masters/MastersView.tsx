import { useState, type FormEvent } from 'react';
import {
  createCustomer,
  createProduct,
  createProductPrice,
  createSupplier,
  updateCompanySettings,
} from '@/src/features/masters/api';
import { UserManagementTab } from '@/src/features/masters/UserManagementTab';
import { getLatestListPrice, type ReferenceData } from '@/src/features/shared/api';
import { PageHeader } from '@/src/features/shared/components/PageHeader';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import {
  extractPgError,
  formatIDR,
  sanitizeNumberInput,
  todayISO,
} from '@/src/lib/format';
import { ZodError } from 'zod';

interface MastersViewProps {
  refs: ReferenceData;
  defaultBranchId: string;
  onDataChanged: () => void;
  canManageUsers: boolean;
}

export function MastersView({
  refs,
  defaultBranchId,
  onDataChanged,
  canManageUsers,
}: MastersViewProps) {
  const [tab, setTab] = useState<
    'customers' | 'products' | 'suppliers' | 'settings' | 'users'
  >('customers');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  // Customer form
  const [custCode, setCustCode] = useState('');
  const [custName, setCustName] = useState('');
  const [custCity, setCustCity] = useState('');
  const [custLimit, setCustLimit] = useState('0');
  const [custTop, setCustTop] = useState('14');
  const [custMarket, setCustMarket] = useState(false);

  // Product & Price form
  const [prodSku, setProdSku] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodUnit, setProdUnit] = useState('pcs');
  const [prodCost, setProdCost] = useState('0');
  const [prodTaxable, setProdTaxable] = useState(true);
  const [priceProdId, setPriceProdId] = useState('');
  const [priceValue, setPriceValue] = useState('0');

  // Supplier form
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supCity, setSupCity] = useState('');
  const [supTop, setSupTop] = useState('30');

  // Company Settings form
  const [compName, setCompName] = useState(refs.settings?.company_name ?? '');
  const [compCity, setCompCity] = useState(refs.settings?.city ?? '');
  const [compNpwp, setCompNpwp] = useState(refs.settings?.npwp ?? '');
  const [vatRate, setVatRate] = useState(String(refs.settings?.vat_rate ?? 11));
  const [isPkp, setIsPkp] = useState(Boolean(refs.settings?.is_pkp));
  const [inclTax, setInclTax] = useState(Boolean(refs.settings?.price_includes_tax));

  async function runAction(fn: () => Promise<void>, successMessage: string) {
    if (isSubmitting) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      await fn();
      setFeedback({ type: 'success', message: successMessage });
      onDataChanged();
    } catch (err) {
      if (err instanceof ZodError) {
        setFeedback({ type: 'error', message: err.issues.map((i) => i.message).join(' | ') });
      } else {
        setFeedback({ type: 'error', message: extractPgError(err) });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleAddCustomer(e: FormEvent) {
    e.preventDefault();
    void runAction(async () => {
      await createCustomer({
        branch_id: defaultBranchId,
        code: custCode,
        name: custName,
        city: custCity || null,
        phone: null,
        credit_limit: Number(custLimit) || 0,
        payment_term_days: Number.parseInt(custTop, 10) || 0,
        is_market: custMarket,
      });
      setCustCode('');
      setCustName('');
      setCustCity('');
      setCustLimit('0');
    }, 'Toko baru berhasil ditambahkan.');
  }

  function handleAddProduct(e: FormEvent) {
    e.preventDefault();
    void runAction(async () => {
      await createProduct({
        sku: prodSku,
        name: prodName,
        unit: prodUnit,
        purchase_price: Number(prodCost) || 0,
        is_taxable: prodTaxable,
      });
      setProdSku('');
      setProdName('');
      setProdCost('0');
    }, 'Produk baru berhasil ditambahkan.');
  }

  function handleAddPrice(e: FormEvent) {
    e.preventDefault();
    void runAction(async () => {
      await createProductPrice({
        product_id: priceProdId,
        branch_id: defaultBranchId,
        list_price: Number(priceValue) || 0,
        effective_from: todayISO(),
      });
      setPriceValue('0');
    }, 'Harga jual berhasil diperbarui.');
  }

  function handleAddSupplier(e: FormEvent) {
    e.preventDefault();
    void runAction(async () => {
      await createSupplier({
        code: supCode,
        name: supName,
        city: supCity || null,
        phone: null,
        payment_term_days: Number.parseInt(supTop, 10) || 0,
      });
      setSupCode('');
      setSupName('');
      setSupCity('');
    }, 'Supplier baru berhasil ditambahkan.');
  }

  function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    void runAction(async () => {
      await updateCompanySettings({
        company_name: compName || null,
        address: refs.settings?.address ?? null,
        city: compCity || null,
        phone: refs.settings?.phone ?? null,
        npwp: compNpwp || null,
        is_pkp: isPkp,
        vat_rate: Number(vatRate) || 0,
        price_includes_tax: inclTax,
      });
    }, 'Pengaturan perusahaan dan PPN berhasil disimpan.');
  }

  return (
    <div>
      <PageHeader
        title="Master Data & Pengaturan"
        subtitle="Pengelolaan langsung khusus Owner & Admin untuk pelanggan, produk, harga jual, supplier, dan pengaturan PPN."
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

      <div className="mb-5 flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            ['customers', 'Pelanggan'],
            ['products', 'Produk & Harga'],
            ['suppliers', 'Supplier'],
            ['settings', 'Perusahaan & PPN'],
            ...(canManageUsers ? [['users', 'Pengguna'] as const] : []),
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddCustomer} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Tambah Pelanggan</h2>
            <input type="text" placeholder="Kode Toko" value={custCode} onChange={(e) => setCustCode(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm font-mono" />
            <input type="text" placeholder="Nama Toko" value={custName} onChange={(e) => setCustName(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm" />
            <input type="text" placeholder="Kota" value={custCity} onChange={(e) => setCustCity(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Limit Kredit</label>
                <input type="text" inputMode="decimal" value={custLimit} onChange={(e) => setCustLimit(sanitizeNumberInput(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-right font-mono text-sm" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">TOP (Hari)</label>
                <input type="text" inputMode="numeric" value={custTop} onChange={(e) => setCustTop(sanitizeNumberInput(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-right font-mono text-sm" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={custMarket} onChange={(e) => setCustMarket(e.target.checked)} />
              <span>Toko Modern / Market</span>
            </label>
            <button type="submit" disabled={isSubmitting} className="w-full h-9 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-medium">
              Simpan Pelanggan
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                    <th className="py-2.5 px-4">Kode</th>
                    <th className="py-2.5 px-4">Nama Toko</th>
                    <th className="py-2.5 px-4 text-right">Limit Kredit</th>
                    <th className="py-2.5 px-4 text-right">TOP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {refs.customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-mono text-xs">{c.code}</td>
                      <td className="py-2.5 px-4 text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{formatIDR(c.credit_limit)}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{c.payment_term_days} hr</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-5">
            <form onSubmit={handleAddProduct} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Tambah Produk</h2>
              <input type="text" placeholder="SKU" value={prodSku} onChange={(e) => setProdSku(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm font-mono" />
              <input type="text" placeholder="Nama Produk" value={prodName} onChange={(e) => setProdName(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="Satuan (pcs/dus)" value={prodUnit} onChange={(e) => setProdUnit(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm" />
                <input type="text" inputMode="decimal" placeholder="Harga Beli" value={prodCost} onChange={(e) => setProdCost(sanitizeNumberInput(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-right font-mono text-sm" />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={prodTaxable} onChange={(e) => setProdTaxable(e.target.checked)} />
                <span>Kena PPN</span>
              </label>
              <button type="submit" disabled={isSubmitting} className="w-full h-9 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-medium">
                Simpan Produk
              </button>
            </form>

            <form onSubmit={handleAddPrice} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Atur Harga Jual Cabang</h2>
              <select value={priceProdId} onChange={(e) => setPriceProdId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-sm">
                <option value="">Pilih produk...</option>
                {refs.products.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                ))}
              </select>
              <input type="text" inputMode="decimal" placeholder="Harga Jual" value={priceValue} onChange={(e) => setPriceValue(sanitizeNumberInput(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-right font-mono text-sm" />
              <button type="submit" disabled={isSubmitting} className="w-full h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-900">
                Simpan Harga Jual
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                    <th className="py-2.5 px-4">SKU</th>
                    <th className="py-2.5 px-4">Produk</th>
                    <th className="py-2.5 px-4">Satuan</th>
                    <th className="py-2.5 px-4 text-right">Harga Beli</th>
                    <th className="py-2.5 px-4 text-right">Harga Jual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {refs.products.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono text-xs">{p.sku}</td>
                      <td className="py-2.5 px-4 text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{p.unit}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{formatIDR(p.purchase_price)}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium">
                        {formatIDR(getLatestListPrice(refs.productPrices, p.id, defaultBranchId))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddSupplier} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Tambah Supplier</h2>
            <input type="text" placeholder="Kode Supplier" value={supCode} onChange={(e) => setSupCode(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm font-mono" />
            <input type="text" placeholder="Nama Supplier" value={supName} onChange={(e) => setSupName(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm" />
            <input type="text" placeholder="Kota" value={supCity} onChange={(e) => setSupCity(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm" />
            <input type="text" inputMode="numeric" placeholder="TOP (Hari)" value={supTop} onChange={(e) => setSupTop(sanitizeNumberInput(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-right font-mono text-sm" />
            <button type="submit" disabled={isSubmitting} className="w-full h-9 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-medium">
              Simpan Supplier
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 text-left">
                  <th className="py-2.5 px-4">Kode</th>
                  <th className="py-2.5 px-4">Nama Supplier</th>
                  <th className="py-2.5 px-4">Kota</th>
                  <th className="py-2.5 px-4 text-right">TOP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refs.suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">{s.code}</td>
                    <td className="py-2.5 px-4 text-slate-900">{s.name}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{s.city ?? '-'}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">{s.payment_term_days} hr</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="max-w-lg bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Profil Perusahaan & Pajak</h2>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nama Perusahaan</label>
            <input type="text" value={compName} onChange={(e) => setCompName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Kota</label>
              <input type="text" value={compCity} onChange={(e) => setCompCity(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">NPWP</label>
              <input type="text" value={compNpwp} onChange={(e) => setCompNpwp(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tarif PPN (%)</label>
            <input type="text" inputMode="decimal" value={vatRate} onChange={(e) => setVatRate(sanitizeNumberInput(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm" />
          </div>
          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={isPkp} onChange={(e) => setIsPkp(e.target.checked)} />
              <span>Pengusaha Kena Pajak (PKP)</span>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={inclTax} onChange={(e) => setInclTax(e.target.checked)} />
              <span>Harga jual sudah termasuk PPN (price_includes_tax)</span>
            </label>
          </div>
          <button type="submit" disabled={isSubmitting} className="h-10 px-5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium">
            {isSubmitting ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </form>
      )}
      {tab === 'users' && canManageUsers && (
        <UserManagementTab branches={refs.branches} />
      )}
    </div>
  );
}
