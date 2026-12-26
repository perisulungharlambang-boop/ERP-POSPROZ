import { getSupabase } from '@/src/lib/supabase';
import type { PaymentIn } from '@/src/types/database';
import {
  verifyPaymentInSchema,
  type VerifyPaymentInPayload,
} from '@/src/features/payments-in/schema';

export interface PaymentInAllocationRow {
  id: string;
  payment_id: string;
  sales_invoice_id: string;
  amount: number;
}

export interface PaymentInWithAllocations extends PaymentIn {
  allocations: PaymentInAllocationRow[];
}

export async function fetchPaymentsIn(): Promise<PaymentInWithAllocations[]> {
  const supabase = getSupabase();
  const [payRes, allocRes] = await Promise.all([
    supabase
      .from('payments_in')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(150),
    supabase.from('payment_in_allocations').select('*'),
  ]);

  if (payRes.error) throw payRes.error;
  if (allocRes.error) throw allocRes.error;

  const allocs = (allocRes.data ?? []) as PaymentInAllocationRow[];
  return ((payRes.data ?? []) as PaymentIn[]).map((pay) => ({
    ...pay,
    allocations: allocs.filter((a) => a.payment_id === pay.id),
  }));
}

export async function submitVerifyPaymentIn(
  rawPayload: VerifyPaymentInPayload,
): Promise<void> {
  const payload = verifyPaymentInSchema.parse(rawPayload);
  const supabase = getSupabase();
  const { error } = await supabase.rpc('verify_payment_in', {
    p_payment_id: payload.p_payment_id,
  });
  if (error) throw error;
}
