import { getSupabase } from '@/src/lib/supabase';
import { todayISO } from '@/src/lib/format';
import {
  accountingInvoicePaymentSchema,
  type AccountingInvoicePaymentPayload,
} from '@/src/features/accounting/schema';
import type {
  DeliveryOrderItem,
  PaymentIn,
  SalesInvoice,
  SalesInvoiceItem,
} from '@/src/types/database';

export type InvoiceCorrectionAction = 'note' | 'corrected';

export interface InvoiceCorrection {
  id: string;
  invoice_id: string;
  reviewed_by: string;
  created_at: string;
  action: InvoiceCorrectionAction;
  note: string | null;
  reviewer_name?: string;
}

export interface InvoiceReviewRow {
  invoice: SalesInvoice;
  attention: string[];
  items: (SalesInvoiceItem & { delivery_qty: number | null })[];
}

interface InvoiceCorrectionInput {
  invoice_id: string;
  action: InvoiceCorrectionAction;
  note: string | null;
}

async function fetchCorrections(
  from: string,
  through: string,
  invoiceIds?: string[],
): Promise<InvoiceCorrection[]> {
  const supabase = getSupabase();
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${through}T00:00:00`);
  end.setDate(end.getDate() + 1);
  if (invoiceIds?.length === 0) return [];
  const corrections: InvoiceCorrection[] = [];
  for (let offset = 0; ; offset += 1000) {
    let query = supabase
      .from('sales_invoice_corrections')
      .select('id, invoice_id, reviewed_by, created_at, action, note')
      .gte('created_at', start.toISOString())
      .lt('created_at', end.toISOString())
      .order('created_at', { ascending: false })
      .range(offset, offset + 999);
    if (invoiceIds) query = query.in('invoice_id', invoiceIds);
    const { data, error } = await query;
    if (error) throw error;
    const page = (data ?? []) as InvoiceCorrection[];
    corrections.push(...page);
    if (page.length < 1000) break;
  }
  const reviewerIds = [...new Set(corrections.map((row) => row.reviewed_by))];
  if (reviewerIds.length === 0) return corrections;

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, full_name')
    .in('id', reviewerIds);
  if (profilesError) throw profilesError;
  const names = new Map(
    ((profiles ?? []) as { id: string; full_name: string }[]).map((p) => [
      p.id,
      p.full_name,
    ]),
  );
  return corrections.map((row) => ({
    ...row,
    reviewer_name: names.get(row.reviewed_by) ?? row.reviewed_by,
  }));
}

export async function fetchTodayInvoiceReviewQueue(): Promise<InvoiceReviewRow[]> {
  const supabase = getSupabase();
  const today = todayISO();
  const invoices: SalesInvoice[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from('sales_invoices')
      .select('*')
      .eq('invoice_date', today)
      .in('status', ['posted', 'completed', 'void'])
      .order('created_at', { ascending: false })
      .range(offset, offset + 999);
    if (error) throw error;
    const page = (data ?? []) as SalesInvoice[];
    invoices.push(...page);
    if (page.length < 1000) break;
  }
  if (invoices.length === 0) return [];

  const invoiceIds = invoices.map((invoice) => invoice.id);
  const deliveryOrderIds = [
    ...new Set(
      invoices
        .map((invoice) => invoice.delivery_order_id)
        .filter((id): id is string => id !== null),
    ),
  ];
  const [invoiceItems, deliveryItems, corrections] = await Promise.all([
    (async () => {
      const result: SalesInvoiceItem[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from('sales_invoice_items')
          .select('*')
          .in('sales_invoice_id', invoiceIds)
          .range(offset, offset + 999);
        if (error) throw error;
        const page = (data ?? []) as SalesInvoiceItem[];
        result.push(...page);
        if (page.length < 1000) return result;
      }
    })(),
    (async () => {
      const result: Pick<
        DeliveryOrderItem,
        'delivery_order_id' | 'product_id' | 'qty'
      >[] = [];
      if (deliveryOrderIds.length === 0) return result;
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from('delivery_order_items')
          .select('delivery_order_id, product_id, qty')
          .in('delivery_order_id', deliveryOrderIds)
          .range(offset, offset + 999);
        if (error) throw error;
        const page = (data ?? []) as Pick<
          DeliveryOrderItem,
          'delivery_order_id' | 'product_id' | 'qty'
        >[];
        result.push(...page);
        if (page.length < 1000) return result;
      }
    })(),
    fetchCorrections(today, today, invoiceIds),
  ]);
  const correctedInvoiceIds = new Set(
    corrections
      .filter((correction) => correction.action === 'corrected')
      .map((correction) => correction.invoice_id),
  );

  return invoices
    .filter((invoice) => !correctedInvoiceIds.has(invoice.id))
    .map((invoice) => {
      const currentItems = invoiceItems.filter(
        (item) => item.sales_invoice_id === invoice.id,
      );
      const attention: string[] = [];

      if (invoice.status === 'void') attention.push('Invoice void');
      if (
        currentItems.some(
          (item) =>
            Number(item.list_price) > 0 &&
            Number(item.price) < Number(item.list_price),
        )
      ) {
        attention.push('Harga di bawah harga standar');
      }
      if (
        currentItems.some((item) => {
          const gross = Number(item.qty) * Number(item.list_price);
          return (
            gross > 0 &&
            (Number(item.discount_amount) / gross) * 100 > 5
          );
        })
      ) {
        attention.push('Diskon di atas 5%');
      }
      if (invoice.delivery_order_id) {
        const invoiceQty = new Map<string, number>();
        const deliveryQty = new Map<string, number>();
        currentItems.forEach((item) =>
          invoiceQty.set(
            item.product_id,
            (invoiceQty.get(item.product_id) ?? 0) + Number(item.qty),
          ),
        );
        deliveryItems
          .filter((item) => item.delivery_order_id === invoice.delivery_order_id)
          .forEach((item) =>
            deliveryQty.set(
              item.product_id,
              (deliveryQty.get(item.product_id) ?? 0) + Number(item.qty),
            ),
          );
        const products = new Set([...invoiceQty.keys(), ...deliveryQty.keys()]);
        if ([...products].some((id) => invoiceQty.get(id) !== deliveryQty.get(id))) {
          attention.push('Qty surat jalan berbeda dari invoice');
        }
      }
      if (invoice.sale_type === 'cash' && Number(invoice.paid_amount) <= 0) {
        attention.push('Penjualan tunai belum ada pembayaran');
      }

      const deliveryQtyByProduct = new Map<string, number>();
      if (invoice.delivery_order_id) {
        deliveryItems
          .filter((item) => item.delivery_order_id === invoice.delivery_order_id)
          .forEach((item) =>
            deliveryQtyByProduct.set(
              item.product_id,
              (deliveryQtyByProduct.get(item.product_id) ?? 0) + Number(item.qty),
            ),
          );
      }

      return {
        invoice,
        attention,
        items: currentItems.map((item) => ({
          ...item,
          delivery_qty: invoice.delivery_order_id
            ? deliveryQtyByProduct.get(item.product_id) ?? 0
            : null,
        })),
      };
    });
}

export async function submitInvoiceCorrection(
  input: InvoiceCorrectionInput,
): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('sales_invoice_corrections').insert({
    invoice_id: input.invoice_id,
    action: input.action,
    note: input.note?.trim() || null,
  });
  if (error) throw error;
}

export async function submitAccountingInvoicePayment(
  rawPayload: AccountingInvoicePaymentPayload,
): Promise<string> {
  const payload = accountingInvoicePaymentSchema.parse(rawPayload);
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc(
    'record_accounting_invoice_payment',
    payload,
  );
  if (error) throw error;
  return data as string;
}

export async function fetchLeadershipReportData(
  from: string,
  through: string,
): Promise<{
  invoices: SalesInvoice[];
  payments: PaymentIn[];
  corrections: InvoiceCorrection[];
}> {
  const supabase = getSupabase();
  const [invoices, payments, corrections] = await Promise.all([
    (async () => {
      const result: SalesInvoice[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from('sales_invoices')
          .select('*')
          .gte('invoice_date', from)
          .lte('invoice_date', through)
          .order('invoice_date', { ascending: true })
          .range(offset, offset + 999);
        if (error) throw error;
        const page = (data ?? []) as SalesInvoice[];
        result.push(...page);
        if (page.length < 1000) return result;
      }
    })(),
    (async () => {
      const result: PaymentIn[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from('payments_in')
          .select('*')
          .eq('status', 'verified')
          .gte('payment_date', from)
          .lte('payment_date', through)
          .order('payment_date', { ascending: true })
          .range(offset, offset + 999);
        if (error) throw error;
        const page = (data ?? []) as PaymentIn[];
        result.push(...page);
        if (page.length < 1000) return result;
      }
    })(),
    fetchCorrections(from, through),
  ]);
  return {
    invoices,
    payments,
    corrections,
  };
}

export async function fetchVerifiedPaymentsForDate(
  date: string,
): Promise<PaymentIn[]> {
  const supabase = getSupabase();
  const payments: PaymentIn[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from('payments_in')
      .select('*')
      .eq('status', 'verified')
      .eq('payment_date', date)
      .order('created_at', { ascending: true })
      .range(offset, offset + 999);
    if (error) throw error;
    const page = (data ?? []) as PaymentIn[];
    payments.push(...page);
    if (page.length < 1000) return payments;
  }
}
