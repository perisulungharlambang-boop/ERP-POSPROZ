import { getSupabase } from '@/src/lib/supabase';
import {
  postPaymentOutSchema,
  type PostPaymentOutPayload,
} from '@/src/features/payments-out/schema';

export interface PaymentOutRow {
  id: string;
  branch_id: string;
  supplier_id: string;
  payment_number: string;
  payment_date: string;
  method: string;
  amount: number;
  status: string;
  bank_name: string | null;
  reference_number: string | null;
  note: string | null;
  created_at: string;
}

export async function fetchPaymentsOut(): Promise<PaymentOutRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('payments_out')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as PaymentOutRow[];
}

export async function submitPaymentOut(
  rawPayload: PostPaymentOutPayload,
): Promise<string> {
  const payload = postPaymentOutSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('post_payment_out', {
    p_branch_id: payload.p_branch_id,
    p_supplier_id: payload.p_supplier_id,
    p_payment_number: payload.p_payment_number,
    p_payment_date: payload.p_payment_date,
    p_method: payload.p_method,
    p_amount: payload.p_amount,
    p_allocations: payload.p_allocations,
    p_bank_name: payload.p_bank_name?.trim() || null,
    p_reference_number: payload.p_reference_number?.trim() || null,
    p_note: payload.p_note?.trim() || null,
  });

  if (error) throw error;
  return String(data);
}
