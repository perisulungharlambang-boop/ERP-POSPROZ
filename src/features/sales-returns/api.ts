import { getSupabase } from '@/src/lib/supabase';
import type { SalesReturn } from '@/src/types/database';
import {
  postSalesReturnSchema,
  type PostSalesReturnPayload,
} from '@/src/features/sales-returns/schema';

export interface PostSalesReturnResult {
  sales_return_id: string;
  customer_credit_id: string | null;
  total_amount: number;
}

export async function fetchSalesReturns(): Promise<SalesReturn[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('sales_returns')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as SalesReturn[];
}

export async function submitSalesReturn(
  rawPayload: PostSalesReturnPayload,
): Promise<PostSalesReturnResult> {
  const payload = postSalesReturnSchema.parse(rawPayload);
  const supabase = getSupabase();

  // Explicitly construct items without discount_amount
  const cleanItems = payload.p_items.map((item) => ({
    product_id: item.product_id,
    qty: item.qty,
    price: item.price,
  }));

  const { data, error } = await supabase.rpc('post_sales_return', {
    p_branch_id: payload.p_branch_id,
    p_warehouse_id: payload.p_warehouse_id,
    p_customer_id: payload.p_customer_id,
    p_sales_invoice_id: payload.p_sales_invoice_id ?? null,
    p_return_number: payload.p_return_number,
    p_return_date: payload.p_return_date,
    p_disposition: payload.p_disposition,
    p_settlement: payload.p_settlement,
    p_items: cleanItems,
    p_note: payload.p_note ?? null,
  });

  if (error) throw error;
  return data as PostSalesReturnResult;
}
