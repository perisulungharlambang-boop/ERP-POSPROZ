import { getSupabase } from '@/src/lib/supabase';
import { invoiceRemaining, purchaseRemaining } from '@/src/lib/format';
import type { SalesInvoice, PurchaseInvoice, DeliveryOrder, PaymentIn } from '@/src/types/database';

export interface DashboardSummary {
  totalReceivable: number;
  totalPayable: number;
  draftDeliveryOrders: number;
  pendingPayments: number;
  activeCustomerCredit: number;
  recentInvoices: SalesInvoice[];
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
