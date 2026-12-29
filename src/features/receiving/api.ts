import { getSupabase } from '@/src/lib/supabase';

export interface PendingPurchaseReceipt {
  id: string;
  supplier_id: string;
  warehouse_id: string | null;
  invoice_number: string;
  invoice_date: string;
  review_created_at: string;
}

interface ReceiptReviewRecord {
  purchase_invoice_id: string;
  created_at: string;
}

export async function fetchPendingPurchaseReceipts(): Promise<PendingPurchaseReceipt[]> {
  const supabase = getSupabase();
  const { data: reviews, error: reviewsError } = await supabase
    .from('purchase_receipt_reviews')
    .select('purchase_invoice_id, created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1000);
  if (reviewsError) throw reviewsError;

  const reviewRecords = (reviews ?? []) as ReceiptReviewRecord[];
  const invoiceIds = reviewRecords.map((record) => record.purchase_invoice_id);
  if (invoiceIds.length === 0) return [];

  const { data: invoices, error: invoicesError } = await supabase
    .from('purchase_invoices')
    .select('id, supplier_id, warehouse_id, invoice_number, invoice_date')
    .in('id', invoiceIds)
    .eq('status', 'posted');
  if (invoicesError) throw invoicesError;

  const queuedAt = new Map(
    reviewRecords.map((record) => [record.purchase_invoice_id, record.created_at]),
  );
  return ((invoices ?? []) as Omit<PendingPurchaseReceipt, 'review_created_at'>[]).map(
    (invoice) => {
      const reviewCreatedAt = queuedAt.get(invoice.id);
      if (!reviewCreatedAt) {
        throw new Error(`Receipt review timestamp is missing for invoice ${invoice.id}.`);
      }
      return { ...invoice, review_created_at: reviewCreatedAt };
    },
  );
}

export async function completePurchaseReceiptReview(
  purchaseInvoiceId: string,
): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('complete_purchase_receipt_review', {
    p_purchase_invoice_id: purchaseInvoiceId,
  });
  if (error) throw error;
}
