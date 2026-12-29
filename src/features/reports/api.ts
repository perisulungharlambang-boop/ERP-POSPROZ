import { getSupabase } from '@/src/lib/supabase';
import type {
  PaymentIn,
  PurchaseInvoice,
  SalesInvoice,
  SalesInvoiceItem,
  StockMovement,
} from '@/src/types/database';
import type { ModuleId } from '@/src/features/auth/permissions';
import type { PaymentOutRow } from '@/src/features/payments-out/api';

export interface AdminReportInvoice
  extends Pick<
    SalesInvoice,
    | 'id'
    | 'invoice_number'
    | 'invoice_date'
    | 'customer_id'
    | 'created_by'
    | 'sale_type'
    | 'total_amount'
    | 'status'
  > {}

export interface JournalEntryReportRow {
  id: string;
  journal_number: string;
  journal_date: string;
  source: string;
  description: string | null;
}

export interface JournalLineReportRow {
  id: string;
  journal_entry_id: string;
  account_id: string;
  debit: number;
  credit: number;
}

export interface ReportAccount {
  id: string;
  code: string;
  name: string;
}

export interface DepartmentReportData {
  salesInvoices: AdminReportInvoice[];
  creatorNames: Map<string, string>;
  stockMovements: StockMovement[];
  damagedBalances: { warehouse_id: string; product_id: string; qty_on_hand: number }[];
  receivables: SalesInvoice[];
  profitSalesInvoices: SalesInvoice[];
  profitSalesItems: Pick<SalesInvoiceItem, 'sales_invoice_id' | 'qty' | 'cost_price'>[];
  payables: PurchaseInvoice[];
  paymentsIn: PaymentIn[];
  paymentsOut: PaymentOutRow[];
  journalEntries: JournalEntryReportRow[];
  journalLines: JournalLineReportRow[];
  accounts: ReportAccount[];
}

async function fetchAll<T>(queryForPage: (offset: number) => PromiseLike<{
  data: unknown[] | null;
  error: { message: string } | null;
}>): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await queryForPage(offset);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const emptyData = (): DepartmentReportData => ({
  salesInvoices: [],
  creatorNames: new Map(),
  stockMovements: [],
  damagedBalances: [],
  receivables: [],
  profitSalesInvoices: [],
  profitSalesItems: [],
  payables: [],
  paymentsIn: [],
  paymentsOut: [],
  journalEntries: [],
  journalLines: [],
  accounts: [],
});

export async function fetchDepartmentReportData(
  moduleId: ModuleId,
  from: string,
  through: string,
): Promise<DepartmentReportData> {
  const supabase = getSupabase();
  const result = emptyData();

  if (moduleId === 'admin-reports') {
    result.salesInvoices = await fetchAll<AdminReportInvoice>((offset) =>
      supabase
        .from('sales_invoices')
        .select('id, invoice_number, invoice_date, customer_id, created_by, sale_type, total_amount, status')
        .gte('invoice_date', from)
        .lte('invoice_date', through)
        .order('invoice_date', { ascending: true })
        .range(offset, offset + 999),
    );
    const creatorIds = [
      ...new Set(
        result.salesInvoices
          .map((invoice) => invoice.created_by)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (creatorIds.length) {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', creatorIds);
      if (error) throw error;
      result.creatorNames = new Map(
        (data ?? []).map((profile) => [profile.id, profile.full_name]),
      );
    }
  } else if (moduleId === 'warehouse-reports') {
    result.stockMovements = await fetchAll<StockMovement>((offset) =>
      supabase
        .from('stock_movements')
        .select('*')
        .gte('created_at', `${from}T00:00:00`)
        .lte('created_at', `${through}T23:59:59.999`)
        .order('created_at', { ascending: false })
        .range(offset, offset + 999),
    );
  } else if (moduleId === 'accounting-reports') {
    const [receivables, profitSalesInvoices, payables, paymentsIn, paymentsOut, journalEntries, accounts] =
      await Promise.all([
        fetchAll<SalesInvoice>((offset) =>
          supabase
            .from('sales_invoices')
            .select('*')
            .eq('sale_type', 'credit')
            .in('status', ['posted', 'completed'])
            .lte('invoice_date', through)
            .order('invoice_date', { ascending: true })
            .range(offset, offset + 999),
        ),
        fetchAll<SalesInvoice>((offset) =>
          supabase
            .from('sales_invoices')
            .select('*')
            .in('status', ['posted', 'completed'])
            .gte('invoice_date', from)
            .lte('invoice_date', through)
            .order('invoice_date', { ascending: true })
            .range(offset, offset + 999),
        ),
        fetchAll<PurchaseInvoice>((offset) =>
          supabase
            .from('purchase_invoices')
            .select('*')
            .eq('status', 'posted')
            .lte('invoice_date', through)
            .order('invoice_date', { ascending: true })
            .range(offset, offset + 999),
        ),
        fetchAll<PaymentIn>((offset) =>
          supabase
            .from('payments_in')
            .select('*')
            .eq('status', 'verified')
            .gte('payment_date', from)
            .lte('payment_date', through)
            .order('payment_date', { ascending: true })
            .range(offset, offset + 999),
        ),
        fetchAll<PaymentOutRow>((offset) =>
          supabase
            .from('payments_out')
            .select('*')
            .gte('payment_date', from)
            .lte('payment_date', through)
            .order('payment_date', { ascending: true })
            .range(offset, offset + 999),
        ),
        fetchAll<JournalEntryReportRow>((offset) =>
          supabase
            .from('journal_entries')
            .select('id, journal_number, journal_date, source, description')
            .gte('journal_date', from)
            .lte('journal_date', through)
            .order('journal_date', { ascending: true })
            .range(offset, offset + 999),
        ),
        (async () => {
          const { data, error } = await supabase
            .from('chart_of_accounts')
            .select('id, code, name')
            .order('code');
          if (error) throw error;
          return (data ?? []) as ReportAccount[];
        })(),
      ]);
    result.receivables = receivables;
    result.profitSalesInvoices = profitSalesInvoices;
    result.payables = payables;
    result.paymentsIn = paymentsIn;
    result.paymentsOut = paymentsOut;
    result.journalEntries = journalEntries;
    result.accounts = accounts;
    const profitInvoiceIds = profitSalesInvoices.map((invoice) => invoice.id);
    for (let start = 0; start < profitInvoiceIds.length; start += 200) {
      const invoiceIdBatch = profitInvoiceIds.slice(start, start + 200);
      result.profitSalesItems.push(
        ...(await fetchAll<
          Pick<SalesInvoiceItem, 'sales_invoice_id' | 'qty' | 'cost_price'>
        >((offset) =>
          supabase
            .from('sales_invoice_items')
            .select('sales_invoice_id, qty, cost_price')
            .in('sales_invoice_id', invoiceIdBatch)
            .range(offset, offset + 999),
        )),
      );
    }
    const journalIds = journalEntries.map((entry) => entry.id);
    if (journalIds.length) {
      result.journalLines = await fetchAll<JournalLineReportRow>((offset) =>
        supabase
          .from('journal_lines')
          .select('id, journal_entry_id, account_id, debit, credit')
          .in('journal_entry_id', journalIds)
          .range(offset, offset + 999),
      );
    }
  }
  return result;
}
