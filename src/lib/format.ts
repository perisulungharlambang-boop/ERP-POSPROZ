import type { SalesInvoice, PurchaseInvoice } from '@/src/types/database';

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const numFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 3,
});

export function formatIDR(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return idrFormatter.format(0);
  return idrFormatter.format(num);
}

export function formatQty(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  return numFormatter.format(num);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Display-only formula from PRD Draft-7 Final & AGENT.md:
 * total_amount - paid_amount - return_amount - deduction_amount - credit_amount
 */
export function invoiceRemaining(inv: Pick<
  SalesInvoice,
  'total_amount' | 'paid_amount' | 'return_amount' | 'deduction_amount' | 'credit_amount'
>): number {
  return Math.max(
    0,
    Number(inv.total_amount) -
      Number(inv.paid_amount) -
      Number(inv.return_amount) -
      Number(inv.deduction_amount) -
      Number(inv.credit_amount),
  );
}

export function purchaseRemaining(
  inv: Pick<PurchaseInvoice, 'total_amount' | 'paid_amount' | 'return_amount'>,
): number {
  return Math.max(
    0,
    Number(inv.total_amount) - Number(inv.paid_amount) - Number(inv.return_amount),
  );
}

/**
 * Preserves exact PostgreSQL / Supabase operational error message for operators.
 */
export function extractPgError(err: unknown): string {
  if (!err) return 'Error tanpa pesan dari database.';
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const obj = err as {
      message?: string;
      details?: string | null;
      hint?: string | null;
      code?: string;
    };
    const parts: string[] = [];
    if (obj.message) parts.push(obj.message);
    if (obj.details) parts.push(obj.details);
    if (obj.hint) parts.push(obj.hint);
    if (parts.length > 0) return parts.join(' — ');
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

export function isDuplicateDocError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('duplicate key') ||
    lower.includes('unique constraint') ||
    lower.includes('23505') ||
    lower.includes('already exists')
  );
}

export function sanitizeNumberInput(raw: string): string {
  return raw.replace(/[^\d.]/g, '');
}

export function parsePositiveOrZero(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}
