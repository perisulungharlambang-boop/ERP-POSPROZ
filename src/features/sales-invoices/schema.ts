import { z } from 'zod';

export const voidSalesInvoiceSchema = z.object({
  p_invoice_id: z.string().uuid('Invoice tidak valid.'),
  p_reason: z.string().trim().min(3, 'Alasan void minimal 3 karakter.'),
});

export type VoidSalesInvoicePayload = z.infer<typeof voidSalesInvoiceSchema>;
