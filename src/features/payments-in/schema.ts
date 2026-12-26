import { z } from 'zod';

export const verifyPaymentInSchema = z.object({
  p_payment_id: z.string().uuid('Pembayaran tidak valid.'),
});

export type VerifyPaymentInPayload = z.infer<typeof verifyPaymentInSchema>;
