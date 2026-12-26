import { z } from 'zod';

export const deliveryOrderItemSchema = z.object({
  product_id: z.string().uuid('Produk tidak valid.'),
  qty_actual: z.number().finite().positive('Qty aktual harus lebih dari 0.'),
});

export const postDeliveryOrderSchema = z
  .object({
    p_do_id: z.string().uuid('Surat jalan tidak valid.'),
    p_items: z
      .array(deliveryOrderItemSchema)
      .min(1, 'Item surat jalan wajib ada.'),
  })
  .refine(
    (payload) =>
      new Set(payload.p_items.map((i) => i.product_id)).size ===
      payload.p_items.length,
    {
      message: 'Produk tidak boleh duplikat pada konfirmasi surat jalan.',
      path: ['p_items'],
    },
  );

export type PostDeliveryOrderPayload = z.infer<typeof postDeliveryOrderSchema>;
