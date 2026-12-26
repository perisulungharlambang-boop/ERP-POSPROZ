import { getSupabase } from '@/src/lib/supabase';
import {
  createCreditSaleSchema,
  type CreateCreditSalePayload,
} from '@/src/features/credit-sale/schema';

export interface CreateCreditSaleResult {
  invoice_id: string;
  delivery_order_id: string;
  total_amount: number;
  credit_amount: number;
  amount_due: number;
}

export async function submitCreditSale(
  rawPayload: CreateCreditSalePayload,
): Promise<CreateCreditSaleResult> {
  const payload = createCreditSaleSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('create_credit_sale', {
    p_branch_id: payload.p_branch_id,
    p_warehouse_id: payload.p_warehouse_id,
    p_customer_id: payload.p_customer_id,
    p_order_channel: payload.p_order_channel,
    p_delivery_type: payload.p_delivery_type,
    p_delivery_date: payload.p_delivery_date,
    p_invoice_number: payload.p_invoice_number,
    p_do_number: payload.p_do_number,
    p_items: payload.p_items,
    p_note: payload.p_note ?? null,
    p_credit_amount: payload.p_credit_amount,
  });

  if (error) throw error;
  return data as CreateCreditSaleResult;
}
