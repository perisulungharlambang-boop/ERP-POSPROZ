import { getSupabase } from '@/src/lib/supabase';

export type DocPrefix = 'INV' | 'DO' | 'PAY' | 'OUT' | 'RET' | 'PB';

interface DocTarget {
  table: string;
  column: string;
  branchScoped: boolean;
}

const DOC_TARGETS: Record<DocPrefix, DocTarget> = {
  INV: { table: 'sales_invoices', column: 'invoice_number', branchScoped: true },
  DO: { table: 'delivery_orders', column: 'do_number', branchScoped: true },
  PAY: { table: 'payments_in', column: 'payment_number', branchScoped: true },
  OUT: { table: 'payments_out', column: 'payment_number', branchScoped: true },
  RET: { table: 'sales_returns', column: 'return_number', branchScoped: true },
  PB: { table: 'purchase_invoices', column: 'invoice_number', branchScoped: false },
};

function currentPeriodSegment(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${yyyy}/${mm}`;
}

export function formatDocNumber(prefix: DocPrefix, seq: number, date = new Date()): string {
  return `${prefix}/${currentPeriodSegment(date)}/${String(seq).padStart(4, '0')}`;
}

/**
 * Generates next sequential document number matching format:
 * INV/YYYY/MM/0001, DO/YYYY/MM/0001, PAY/YYYY/MM/0001,
 * OUT/YYYY/MM/0001, RET/YYYY/MM/0001, PB/YYYY/MM/0001.
 * Never auto-called after a submit error; operator triggers explicitly.
 */
export async function generateNextDocNumber(
  prefix: DocPrefix,
  branchId?: string | null,
  supplierId?: string | null,
): Promise<string> {
  const supabase = getSupabase();
  const target = DOC_TARGETS[prefix];
  const basePrefix = `${prefix}/${currentPeriodSegment()}/`;

  let query = supabase
    .from(target.table)
    .select(target.column)
    .like(target.column, `${basePrefix}%`)
    .order(target.column, { ascending: false })
    .limit(20);

  if (target.branchScoped && branchId) {
    query = query.eq('branch_id', branchId);
  }
  if (prefix === 'PB' && supplierId) {
    query = query.eq('supplier_id', supplierId);
  }

  const { data, error } = await query;
  if (error) {
    // Fallback starts at 0001 only if read fails — DB unique constraint remains authoritative.
    return formatDocNumber(prefix, 1);
  }

  let maxSeq = 0;
  for (const row of (data ?? []) as unknown as Record<string, unknown>[]) {
    const val = String(row[target.column] ?? '');
    const suffix = val.slice(basePrefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return formatDocNumber(prefix, maxSeq + 1);
}
