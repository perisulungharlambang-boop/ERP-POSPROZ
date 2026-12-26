import { getSupabase } from '@/src/lib/supabase';
import type { SalesInvoice, SalesInvoiceItem } from '@/src/types/database';
import {
  voidSalesInvoiceSchema,
  type VoidSalesInvoicePayload,
} from '@/src/features/sales-invoices/schema';

export async function fetchSalesInvoices(): Promise<SalesInvoice[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('sales_invoices')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as SalesInvoice[];
}

export async function fetchSalesInvoiceItems(
  invoiceId: string,
): Promise<SalesInvoiceItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('sales_invoice_items')
    .select('*')
    .eq('sales_invoice_id', invoiceId);
  if (error) throw error;
  return (data ?? []) as SalesInvoiceItem[];
}

export async function submitVoidSalesInvoice(
  rawPayload: VoidSalesInvoicePayload,
): Promise<void> {
  const payload = voidSalesInvoiceSchema.parse(rawPayload);
  const supabase = getSupabase();
  const { error } = await supabase.rpc('void_sales_invoice', {
    p_invoice_id: payload.p_invoice_id,
    p_reason: payload.p_reason,
  });
  if (error) throw error;
}
