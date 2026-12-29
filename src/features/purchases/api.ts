import { getSupabase } from '@/src/lib/supabase';
import type { PurchaseInvoice, PurchaseInvoiceItem } from '@/src/types/database';
import {
  postPurchaseInvoiceSchema,
  type PostPurchaseInvoicePayload,
} from '@/src/features/purchases/schema';

export interface PostPurchaseResult {
  purchase_invoice_id: string;
  total_amount: number;
}

export async function fetchPurchaseInvoices(): Promise<PurchaseInvoice[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('purchase_invoices')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(150);
  if (error) throw error;
  return (data ?? []) as PurchaseInvoice[];
}

export async function fetchPurchaseInvoiceItems(
  invoiceId: string,
): Promise<PurchaseInvoiceItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('purchase_invoice_items')
    .select('*')
    .eq('purchase_invoice_id', invoiceId);
  if (error) throw error;
  return (data ?? []) as PurchaseInvoiceItem[];
}

export async function submitPurchaseInvoice(
  rawPayload: PostPurchaseInvoicePayload,
): Promise<PostPurchaseResult> {
  const payload = postPurchaseInvoiceSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('post_purchase_invoice', {
    p_branch_id: payload.p_branch_id,
    p_warehouse_id: payload.p_warehouse_id,
    p_supplier_id: payload.p_supplier_id,
    p_invoice_number: payload.p_invoice_number,
    p_invoice_date: payload.p_invoice_date,
    p_items: payload.p_items,
    p_note: payload.p_note ?? null,
  });

  if (error) throw error;
  return data as PostPurchaseResult;
}
