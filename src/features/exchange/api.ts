import { getSupabase } from '@/src/lib/supabase';
import type { InvoiceExchange } from '@/src/types/database';
import {
  createInvoiceExchangeSchema,
  recordMarketDeductionSchema,
  type CreateInvoiceExchangePayload,
  type RecordMarketDeductionPayload,
} from '@/src/features/exchange/schema';

export interface ExchangeItemRow {
  id: string;
  invoice_exchange_id: string;
  sales_invoice_id: string;
  amount: number;
}

export interface InvoiceExchangeWithItems extends InvoiceExchange {
  items: ExchangeItemRow[];
}

export interface MarketDeductionRow {
  id: string;
  invoice_exchange_id: string;
  deduction_amount: number;
  proof_type: string;
  proof_date: string;
  proof_reference: string | null;
  proof_file_path: string | null;
  created_at: string;
}

export async function fetchInvoiceExchanges(): Promise<{
  exchanges: InvoiceExchangeWithItems[];
  deductions: MarketDeductionRow[];
}> {
  const supabase = getSupabase();
  const [exRes, itemsRes, dedRes] = await Promise.all([
    supabase
      .from('invoice_exchanges')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('invoice_exchange_items').select('*'),
    supabase
      .from('market_deductions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (exRes.error) throw exRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (dedRes.error) throw dedRes.error;

  const items = (itemsRes.data ?? []) as ExchangeItemRow[];
  return {
    exchanges: ((exRes.data ?? []) as InvoiceExchange[]).map((ex) => ({
      ...ex,
      items: items.filter((item) => item.invoice_exchange_id === ex.id),
    })),
    deductions: (dedRes.data ?? []) as MarketDeductionRow[],
  };
}

export async function submitCreateInvoiceExchange(
  rawPayload: CreateInvoiceExchangePayload,
): Promise<string> {
  const payload = createInvoiceExchangeSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('create_invoice_exchange', {
    p_branch_id: payload.p_branch_id,
    p_customer_id: payload.p_customer_id,
    p_scheduled_payment_date: payload.p_scheduled_payment_date,
    p_invoice_ids: payload.p_invoice_ids,
    p_receipt_number: payload.p_receipt_number?.trim() || null,
    p_received_by_name: payload.p_received_by_name?.trim() || null,
  });

  if (error) throw error;
  return String(data);
}

export async function submitRecordMarketDeduction(
  rawPayload: RecordMarketDeductionPayload,
): Promise<string> {
  const payload = recordMarketDeductionSchema.parse(rawPayload);
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('record_market_deduction', {
    p_exchange_id: payload.p_exchange_id,
    p_payment_id: payload.p_payment_id ?? null,
    p_amount: payload.p_amount,
    p_proof_type: payload.p_proof_type,
    p_proof_date: payload.p_proof_date,
    p_proof_reference: payload.p_proof_reference?.trim() || null,
    p_proof_file_path: payload.p_proof_file_path?.trim() || null,
    p_allocations: payload.p_allocations,
  });

  if (error) throw error;
  return String(data);
}
