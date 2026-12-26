import { z } from 'zod';

export const saleLineItemSchema = z
  .object({
    product_id: z.string().uuid('Produk wajib dipilih.'),
    qty: z.number().finite().positive('Qty harus lebih dari 0.'),
    price: z.number().finite().min(0, 'Harga tidak boleh negatif.'),
    discount_amount: z.number().finite().min(0, 'Diskon tidak boleh negatif.'),
  })
  .refine((item) => item.discount_amount <= item.qty * item.price, {
    message: 'Diskon tidak boleh melebihi qty x harga.',
    path: ['discount_amount'],
  });

export const createCreditSaleSchema = z.object({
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
  p_delivery_type: z.enum(['own_fleet', 'expedition', 'customer_pickup']),
  p_delivery_date: z.string().min(10, 'Tanggal kirim wajib diisi.'),
  p_invoice_number: z.string().trim().min(3, 'Nomor invoice wajib diisi.'),
  p_do_number: z.string().trim().min(3, 'Nomor surat jalan wajib diisi.'),
  p_items: z
    .array(saleLineItemSchema)
    .min(1, 'Minimal 1 item penjualan wajib diisi.'),
  p_note: z.string().nullable().optional(),
  p_credit_amount: z
    .number()
    .finite()
    .min(0, 'Kredit retur tidak boleh negatif.'),
});

export type CreateCreditSalePayload = z.infer<typeof createCreditSaleSchema>;
