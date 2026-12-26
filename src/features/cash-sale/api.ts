import { getSupabase } from '@/src/lib/supabase';
import {
  postCashSaleSchema,
  type PostCashSalePayload,
} from '@/src/features/cash-sale/schema';

export interface PostCashSaleResult {
  invoice_id: string;
  payment_id: string | null;
  total_amount: number;
  credit_amount: number;
  cash_due: number;
}

export async function submitCashSale(
  rawPayload: PostCashSalePayload,
): Promise<PostCashSaleResult> {
  const payload = postCashSaleSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('post_cash_sale', {
    p_branch_id: payload.p_branch_id,
    p_warehouse_id: payload.p_warehouse_id,
    p_customer_id: payload.p_customer_id,
    p_order_channel: payload.p_order_channel,
    p_invoice_number: payload.p_invoice_number,
    p_payment_number: payload.p_payment_number,
    p_method: payload.p_method,
    p_items: payload.p_items,
    p_note: payload.p_note ?? null,
    p_credit_amount: payload.p_credit_amount,
  });

  if (error) throw error;
  return data as PostCashSaleResult;
}
