import { getSupabase } from '@/src/lib/supabase';
import {
  createCollectionSchema,
  submitCollectorPaymentSchema,
  type CreateCollectionPayload,
  type SubmitCollectorPaymentPayload,
} from '@/src/features/collector/schema';

export interface CollectionRecord {
  id: string;
  branch_id: string;
  customer_id: string;
  collector_id: string;
  visited_at: string;
  result: string;
  promised_amount: number | null;
  promised_date: string | null;
  next_visit_date: string | null;
  note: string | null;
}

export async function fetchRecentCollections(): Promise<CollectionRecord[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('collections')
    .select('*')
    .order('visited_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as CollectionRecord[];
}

export async function createCollection(
  rawPayload: CreateCollectionPayload,
  userId: string,
): Promise<string> {
  const payload = createCollectionSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('collections')
    .insert({
      branch_id: payload.branch_id,
      customer_id: payload.customer_id,
      collector_id: userId,
      result: payload.result,
      promised_amount: payload.promised_amount ?? null,
      promised_date: payload.promised_date || null,
      next_visit_date: payload.next_visit_date || null,
      note: payload.note?.trim() || null,
    })
    .select('id')
    .single();

  if (error) throw error;

  const collectionId = (data as { id: string }).id;
  if (payload.invoice_ids && payload.invoice_ids.length > 0) {
    const { error: linkError } = await supabase
      .from('collection_invoices')
      .insert(
        payload.invoice_ids.map((invoiceId) => ({
          collection_id: collectionId,
          sales_invoice_id: invoiceId,
        })),
      );
    if (linkError) throw linkError;
  }

  return collectionId;
}

/**
 * Collector guard enforced strictly in api.ts (RULES.md §4 & AGENT.md §5):
 * - status is ALWAYS forced to 'pending_verification'
 * - verified_by and verified_at are ALWAYS null
 * - received_by and created_by are ALWAYS the logged-in userId
 */
export async function submitCollectorPayment(
  rawPayload: SubmitCollectorPaymentPayload,
  userId: string,
): Promise<string> {
  const payload = submitCollectorPaymentSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { data: paymentRow, error: payError } = await supabase
    .from('payments_in')
    .insert({
      branch_id: payload.branch_id,
      customer_id: payload.customer_id,
      payment_number: payload.payment_number,
      payment_date: payload.payment_date,
      method: payload.method,
      amount: payload.amount,
      bank_name: payload.bank_name?.trim() || null,
      reference_number: payload.reference_number?.trim() || null,
      note: payload.note?.trim() || null,
      // Mandatory locked values — never taken from form input:
      status: 'pending_verification',
      verified_by: null,
      verified_at: null,
      received_by: userId,
      created_by: userId,
    })
    .select('id')
    .single();

  if (payError) throw payError;
  const paymentId = (paymentRow as { id: string }).id;

  const { error: allocError } = await supabase
    .from('payment_in_allocations')
    .insert(
      payload.allocations.map((alloc) => ({
        payment_id: paymentId,
        sales_invoice_id: alloc.sales_invoice_id,
        amount: alloc.amount,
      })),
    );

  if (allocError) throw allocError;
  return paymentId;
}
