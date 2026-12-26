import { z } from 'zod';

export const paymentOutAllocationSchema = z.object({
  purchase_invoice_id: z.string().uuid('Faktur beli tidak valid.'),
  amount: z.number().finite().positive('Nominal alokasi harus lebih dari 0.'),
});

export const postPaymentOutSchema = z
  .object({
    p_branch_id: z.string().uuid('Cabang wajib dipilih.'),
    p_supplier_id: z.string().uuid('Supplier wajib dipilih.'),
    p_payment_number: z.string().trim().min(3, 'Nomor pembayaran wajib diisi.'),
    p_payment_date: z.string().min(10, 'Tanggal pembayaran wajib diisi.'),
    p_method: z.enum(['cash', 'transfer']),
    p_amount: z.number().finite().positive('Nominal pembayaran harus lebih dari 0.'),
    p_allocations: z
      .array(paymentOutAllocationSchema)
      .min(1, 'Minimal 1 faktur alokasi wajib diisi.'),
    p_bank_name: z.string().nullable().optional(),
    p_reference_number: z.string().nullable().optional(),
    p_note: z.string().nullable().optional(),
  })
  .refine(
    (payload) => {
      const total = payload.p_allocations.reduce((sum, a) => sum + a.amount, 0);
      return Math.abs(total - payload.p_amount) < 0.01;
    },
    {
      message: 'Total alokasi harus sama persis dengan nominal pembayaran.',
      path: ['p_allocations'],
    },
  );

export type PostPaymentOutPayload = z.infer<typeof postPaymentOutSchema>;
