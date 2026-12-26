import { z } from 'zod';

export const createCollectionSchema = z.object({
  branch_id: z.string().uuid('Cabang wajib dipilih.'),
  customer_id: z.string().uuid('Toko wajib dipilih.'),
  result: z.enum([
    'paid',
    'partial',
    'promise',
    'not_met',
    'closed',
    'refused',
    'other',
  ]),
  promised_amount: z.number().finite().min(0).nullable().optional(),
  promised_date: z.string().nullable().optional(),
  next_visit_date: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  invoice_ids: z.array(z.string().uuid()).optional(),
});

export const collectorPaymentAllocationSchema = z.object({
  sales_invoice_id: z.string().uuid('Invoice tidak valid.'),
  amount: z.number().finite().positive('Nominal alokasi harus lebih dari 0.'),
});

export const submitCollectorPaymentSchema = z
  .object({
    branch_id: z.string().uuid('Cabang wajib dipilih.'),
    customer_id: z.string().uuid('Toko wajib dipilih.'),
    payment_number: z.string().trim().min(3, 'Nomor pembayaran wajib diisi.'),
    payment_date: z.string().min(10, 'Tanggal pembayaran wajib diisi.'),
    method: z.enum(['cash', 'transfer']),
    amount: z.number().finite().positive('Nominal pembayaran harus lebih dari 0.'),
    bank_name: z.string().nullable().optional(),
    reference_number: z.string().nullable().optional(),
    note: z.string().nullable().optional(),
    allocations: z
      .array(collectorPaymentAllocationSchema)
      .min(1, 'Minimal 1 alokasi invoice wajib diisi.'),
  })
  .refine(
    (payload) => {
      const sum = payload.allocations.reduce((acc, a) => acc + a.amount, 0);
      return Math.abs(sum - payload.amount) < 0.01;
    },
    {
      message: 'Total alokasi harus sama persis dengan nominal pembayaran.',
      path: ['allocations'],
    },
  );

export type CreateCollectionPayload = z.infer<typeof createCollectionSchema>;
export type SubmitCollectorPaymentPayload = z.infer<
  typeof submitCollectorPaymentSchema
>;
