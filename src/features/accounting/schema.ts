import { z } from 'zod';

export const accountingInvoicePaymentSchema = z.object({
  p_invoice_id: z.string().uuid('Invoice tidak valid.'),
  p_payment_number: z.string().trim().min(3, 'Nomor pembayaran wajib diisi.'),
  p_payment_date: z.string().date('Tanggal pembayaran tidak valid.'),
  p_method: z.enum(['cash', 'transfer']),
  p_amount: z.number().finite().positive('Nominal pembayaran harus lebih dari 0.'),
  p_reference_number: z.string().nullable().optional(),
  p_note: z.string().nullable().optional(),
});

export type AccountingInvoicePaymentPayload = z.infer<
  typeof accountingInvoicePaymentSchema
>;
