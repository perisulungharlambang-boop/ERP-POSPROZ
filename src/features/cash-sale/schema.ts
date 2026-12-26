import { z } from 'zod';
import { saleLineItemSchema } from '@/src/features/credit-sale/schema';

export const postCashSaleSchema = z.object({
  p_branch_id: z.string().uuid('Cabang wajib dipilih.'),
  p_warehouse_id: z.string().uuid('Gudang wajib dipilih.'),
  p_customer_id: z.string().uuid('Toko wajib dipilih.'),
  p_order_channel: z.enum([
    'sales_visit',
    'phone',
    'whatsapp',
    'walk_in',
    'counter',
    'marketplace',
    'other',
  ]),
  p_invoice_number: z.string().trim().min(3, 'Nomor invoice wajib diisi.'),
  p_payment_number: z.string().trim().min(3, 'Nomor pembayaran wajib diisi.'),
  p_method: z.enum(['cash', 'transfer']),
  p_items: z
    .array(saleLineItemSchema)
    .min(1, 'Minimal 1 item penjualan wajib diisi.'),
  p_note: z.string().nullable().optional(),
  p_credit_amount: z
    .number()
    .finite()
    .min(0, 'Kredit retur tidak boleh negatif.'),
});

export type PostCashSalePayload = z.infer<typeof postCashSaleSchema>;
