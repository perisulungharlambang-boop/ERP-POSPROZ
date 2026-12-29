import { getSupabase } from '@/src/lib/supabase';
import {
  invoiceRemaining,
  purchaseRemaining,
  todayISO,
} from '@/src/lib/format';
import type {
  SalesInvoice,
  PurchaseInvoice,
  DeliveryOrder,
  PaymentIn,
  StockBalance,
} from '@/src/types/database';
import { fetchDeliveryOrders } from '@/src/features/delivery-order/api';
import {
  fetchPendingPurchaseReceipts,
  type PendingPurchaseReceipt,
} from '@/src/features/receiving/api';

export interface DashboardSummary {
  totalReceivable: number;
  totalPayable: number;
  draftDeliveryOrders: number;
  pendingPayments: number;
  activeCustomerCredit: number;
  recentInvoices: SalesInvoice[];
}

export interface AdminDepartmentTasks {
  unprintedDrafts: SalesInvoice[];
  todaySales: SalesInvoice[];
  todaySalesTotal: number;
}

export interface AccountingDepartmentTasks {
  dueReceivables: SalesInvoice[];
  pendingPayments: PaymentIn[];
  duePayables: PurchaseInvoice[];
}

export interface WarehouseDepartmentTasks {
  pendingDeliveryOrders: Awaited<ReturnType<typeof fetchDeliveryOrders>>;
  pendingReceipts: PendingPurchaseReceipt[];
  lowStock: StockBalance[];
}

export async function fetchAdminDepartmentTasks(): Promise<AdminDepartmentTasks> {
  const supabase = getSupabase();
  const today = todayISO();
  const [draftsRes, salesRes] = await Promise.all([
    supabase
      .from('sales_invoices')
      .select('*')
      .eq('status', 'draft')
      .order('invoice_date', { ascending: false })
      .limit(500),
    supabase
      .from('sales_invoices')
      .select('*')
      .eq('invoice_date', today)
      .in('status', ['posted', 'completed'])
      .order('created_at', { ascending: false })
      .limit(1000),
  ]);
  if (draftsRes.error) throw draftsRes.error;
  if (salesRes.error) throw salesRes.error;

  const drafts = (draftsRes.data ?? []) as SalesInvoice[];
  const draftIds = drafts.map((invoice) => invoice.id);
  const { data: printRecords, error: printError } = draftIds.length
    ? await supabase
        .from('sales_invoice_print_records')
        .select('invoice_id')
        .in('invoice_id', draftIds)
    : { data: [], error: null };
  if (printError) throw printError;

  const printedIds = new Set(
    ((printRecords ?? []) as { invoice_id: string }[]).map((record) => record.invoice_id),
  );
  const todaySales = (salesRes.data ?? []) as SalesInvoice[];
  return {
    unprintedDrafts: drafts.filter((invoice) => !printedIds.has(invoice.id)),
    todaySales,
    todaySalesTotal: todaySales.reduce(
      (sum, invoice) => sum + Number(invoice.total_amount),
      0,
    ),
  };
}

export async function fetchAccountingDepartmentTasks(): Promise<AccountingDepartmentTasks> {
  const supabase = getSupabase();
  const today = todayISO();
  const [receivablesRes, paymentsRes, payablesRes] = await Promise.all([
    supabase
      .from('sales_invoices')
      .select('*')
      .in('status', ['posted', 'completed'])
      .eq('sale_type', 'credit')
      .eq('due_date', today),
    supabase
      .from('payments_in')
      .select('*')
      .eq('status', 'pending_verification')
      .order('payment_date', { ascending: true })
      .limit(500),
    supabase
      .from('purchase_invoices')
      .select('*')
      .eq('status', 'posted')
      .eq('due_date', today),
  ]);
  const firstError =
    receivablesRes.error || paymentsRes.error || payablesRes.error;
  if (firstError) throw firstError;

  return {
    dueReceivables: ((receivablesRes.data ?? []) as SalesInvoice[]).filter(
      (invoice) => invoiceRemaining(invoice) > 0,
    ),
    pendingPayments: (paymentsRes.data ?? []) as PaymentIn[],
    duePayables: ((payablesRes.data ?? []) as PurchaseInvoice[]).filter(
      (invoice) => purchaseRemaining(invoice) > 0,
    ),
  };
}

export async function fetchWarehouseDepartmentTasks(
  stockBalances: StockBalance[],
): Promise<WarehouseDepartmentTasks> {
  const [orders, pendingReceipts] = await Promise.all([
    fetchDeliveryOrders(),
    fetchPendingPurchaseReceipts(),
  ]);
  return {
    pendingDeliveryOrders: orders.filter((order) => order.status === 'draft'),
    pendingReceipts,
    lowStock: stockBalances.filter(
      (balance) =>
        balance.condition === 'sellable' &&
        Number(balance.qty_on_hand) - Number(balance.qty_reserved) <= 0,
    ),
  };
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const supabase = getSupabase();
  const [invRes, purRes, doRes, payRes, creditRes] = await Promise.all([
    supabase
      .from('sales_invoices')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('purchase_invoices')
      .select('total_amount, paid_amount, return_amount, status')
      .eq('status', 'posted'),
    supabase
      .from('delivery_orders')
      .select('id, status')
      .eq('status', 'draft'),
    supabase
      .from('payments_in')
      .select('id, status')
      .eq('status', 'pending_verification'),
    supabase
      .from('customer_credits')
      .select('remaining_amount')
      .eq('status', 'active'),
  ]);

  const err =
    invRes.error || purRes.error || doRes.error || payRes.error || creditRes.error;
  if (err) throw err;

  const invoices = (invRes.data ?? []) as SalesInvoice[];
  const totalReceivable = invoices
    .filter((i) => i.status === 'posted')
    .reduce((sum, i) => sum + invoiceRemaining(i), 0);

  const totalPayable = ((purRes.data ?? []) as PurchaseInvoice[]).reduce(
    (sum, p) => sum + purchaseRemaining(p),
    0,
  );

  const activeCustomerCredit = (
    (creditRes.data ?? []) as { remaining_amount: number }[]
  ).reduce((sum, c) => sum + Number(c.remaining_amount), 0);

  return {
    totalReceivable,
    totalPayable,
    draftDeliveryOrders: ((doRes.data ?? []) as Pick<DeliveryOrder, 'id'>[]).length,
    pendingPayments: ((payRes.data ?? []) as Pick<PaymentIn, 'id'>[]).length,
    activeCustomerCredit,
    recentInvoices: invoices.slice(0, 12),
  };
}
