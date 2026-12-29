import { getSupabase } from '@/src/lib/supabase';
import type {
  Branch,
  Warehouse,
  Product,
  ProductPrice,
  Customer,
  Supplier,
  StockBalance,
  CustomerCredit,
  CompanySettings,
} from '@/src/types/database';
import type { UserRole } from '@/src/types/database';

export interface ReferenceData {
  branches: Branch[];
  warehouses: Warehouse[];
  products: Product[];
  productPrices: ProductPrice[];
  customers: Customer[];
  suppliers: Supplier[];
  stockBalances: StockBalance[];
  customerCredits: CustomerCredit[];
  settings: CompanySettings | null;
}

export async function fetchReferenceData(role: UserRole): Promise<ReferenceData> {
  const supabase = getSupabase();
  const isWarehouse = role === 'gudang' || role === 'warehouse';
  const [
    branchesRes,
    warehousesRes,
    productsRes,
    pricesRes,
    customersRes,
    suppliersRes,
    stockRes,
    creditsRes,
    settingsRes,
  ] = await Promise.all([
    supabase.from('branches').select('*').order('code'),
    supabase.from('warehouses').select('*').order('code'),
    supabase
      .from('products')
      .select(
        isWarehouse
          ? 'id, category_id, sku, barcode, name, unit, pack_unit, pack_qty, is_taxable, is_active'
          : '*',
      )
      .order('sku'),
    isWarehouse
      ? Promise.resolve({ data: [] as ProductPrice[], error: null })
      : supabase
          .from('product_prices')
          .select('*')
          .order('effective_from', { ascending: false }),
    supabase.from('customers').select('*').order('code'),
    supabase.from('suppliers').select('*').order('code'),
    supabase
      .from('stock_balances')
      .select(
        isWarehouse
          ? 'warehouse_id, product_id, condition, qty_on_hand, qty_reserved, updated_at'
          : '*',
      ),
    supabase
      .from('customer_credits')
      .select('*')
      .eq('status', 'active')
      .gt('remaining_amount', 0),
    supabase.from('company_settings').select('*').eq('id', 1).maybeSingle(),
  ]);

  const firstError =
    branchesRes.error ||
    warehousesRes.error ||
    productsRes.error ||
    pricesRes.error ||
    customersRes.error ||
    suppliersRes.error ||
    stockRes.error ||
    creditsRes.error ||
    settingsRes.error;

  if (firstError) throw firstError;

  return {
    branches: (branchesRes.data ?? []) as Branch[],
    warehouses: (warehousesRes.data ?? []) as Warehouse[],
    products: (productsRes.data ?? []) as unknown as Product[],
    productPrices: (pricesRes.data ?? []) as ProductPrice[],
    customers: (customersRes.data ?? []) as Customer[],
    suppliers: (suppliersRes.data ?? []) as Supplier[],
    stockBalances: (stockRes.data ?? []) as unknown as StockBalance[],
    customerCredits: (creditsRes.data ?? []) as CustomerCredit[],
    settings: (settingsRes.data as CompanySettings | null) ?? null,
  };
}

export function getActiveCustomerCredit(
  credits: CustomerCredit[],
  customerId: string,
): number {
  return credits
    .filter((c) => c.customer_id === customerId && c.status === 'active')
    .reduce((sum, c) => sum + Number(c.remaining_amount), 0);
}

export function getLatestListPrice(
  prices: ProductPrice[],
  productId: string,
  branchId: string,
): number {
  const match = prices.find(
    (p) => p.product_id === productId && p.branch_id === branchId,
  );
  return match ? Number(match.list_price) : 0;
}

export function getAvailableStock(
  balances: StockBalance[],
  warehouseId: string,
  productId: string,
): number {
  const bal = balances.find(
    (b) =>
      b.warehouse_id === warehouseId &&
      b.product_id === productId &&
      b.condition === 'sellable',
  );
  if (!bal) return 0;
  return Number(bal.qty_on_hand) - Number(bal.qty_reserved);
}
