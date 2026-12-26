import { z } from 'zod';

export const createInvoiceExchangeSchema = z.object({
  p_branch_id: z.string().uuid('Cabang wajib dipilih.'),
  p_customer_id: z.string().uuid('Toko wajib dipilih.'),
  p_scheduled_payment_date: z
    .string()
    .min(10, 'Tanggal jadwal bayar wajib diisi.'),
  p_invoice_ids: z
    .array(z.string().uuid())
    .min(1, 'Pilih minimal 1 invoice untuk paket tukar faktur.'),
  p_receipt_number: z.string().nullable().optional(),
  p_received_by_name: z.string().nullable().optional(),
});

export const marketDeductionAllocationSchema = z.object({
  sales_invoice_id: z.string().uuid('Invoice tidak valid.'),
  amount: z.number().finite().positive('Nominal alokasi harus lebih dari 0.'),
});

export const recordMarketDeductionSchema = z
  .object({
    p_exchange_id: z.string().uuid('Paket tukar faktur wajib dipilih.'),
    p_payment_id: z.string().uuid().nullable().optional(),
    p_amount: z.number().finite().positive('Nominal potongan harus lebih dari 0.'),
    p_proof_type: z.enum(['paper_note', 'email', 'transfer_note', 'other']),
    p_proof_date: z.string().min(10, 'Tanggal bukti wajib diisi.'),
    p_proof_reference: z.string().trim().nullable().optional(),
    p_proof_file_path: z.string().trim().nullable().optional(),
    p_allocations: z
      .array(marketDeductionAllocationSchema)
      .min(1, 'Minimal 1 alokasi potongan wajib diisi.'),
  })
  .refine(
    (payload) =>
      Boolean(payload.p_proof_reference?.trim()) ||
      Boolean(payload.p_proof_file_path?.trim()),
    {
      message: 'Bukti wajib diisi: nomor referensi atau path file bukti.',
      path: ['p_proof_reference'],
    },
  )
  .refine(
    (payload) => {
      const total = payload.p_allocations.reduce((sum, a) => sum + a.amount, 0);
      return Math.abs(total - payload.p_amount) < 0.01;
    },
    {
      message: 'Total alokasi harus sama persis dengan nominal potongan.',
      path: ['p_allocations'],
    },
  );

export type CreateInvoiceExchangePayload = z.infer<
  typeof createInvoiceExchangeSchema
>;
export type RecordMarketDeductionPayload = z.infer<
  typeof recordMarketDeductionSchema
>;
