import { z } from 'zod';

/**
 * Return item schema strictly WITHOUT discount_amount per RULES.md §3.
 */
export const salesReturnItemSchema = z
  .object({
    product_id: z.string().uuid('Produk wajib dipilih.'),
    qty: z.number().finite().positive('Qty retur harus lebih dari 0.'),
    price: z.number().finite().min(0, 'Harga retur tidak boleh negatif.'),
  })
  .strict();

export const postSalesReturnSchema = z.object({
  p_branch_id: z.string().uuid('Cabang wajib dipilih.'),
  p_warehouse_id: z.string().uuid('Gudang wajib dipilih.'),
  p_customer_id: z.string().uuid('Toko wajib dipilih.'),
  p_sales_invoice_id: z.string().uuid().nullable().optional(),
  p_return_number: z.string().trim().min(3, 'Nomor retur wajib diisi.'),
  p_return_date: z.string().min(10, 'Tanggal retur wajib diisi.'),
  p_disposition: z.enum([
    'restock',
    'damaged',
    'dispose',
    'return_to_supplier',
  ]),
  p_settlement: z.literal('credit_note'),
  p_items: z
    .array(salesReturnItemSchema)
    .min(1, 'Minimal 1 item retur wajib diisi.'),
  p_note: z.string().nullable().optional(),
});

export type PostSalesReturnPayload = z.infer<typeof postSalesReturnSchema>;
