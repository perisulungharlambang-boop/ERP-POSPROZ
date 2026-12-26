import { z } from 'zod';
import { saleLineItemSchema } from '@/src/features/credit-sale/schema';

export const postPurchaseInvoiceSchema = z.object({
  p_branch_id: z.string().uuid('Cabang wajib dipilih.'),
  p_warehouse_id: z.string().uuid('Gudang wajib dipilih.'),
  p_supplier_id: z.string().uuid('Supplier wajib dipilih.'),
  p_invoice_number: z.string().trim().min(3, 'Nomor faktur beli wajib diisi.'),
  p_invoice_date: z.string().min(10, 'Tanggal faktur wajib diisi.'),
  p_items: z
    .array(saleLineItemSchema)
    .min(1, 'Minimal 1 item pembelian wajib diisi.'),
  p_note: z.string().nullable().optional(),
});

export type PostPurchaseInvoicePayload = z.infer<
  typeof postPurchaseInvoiceSchema
>;
