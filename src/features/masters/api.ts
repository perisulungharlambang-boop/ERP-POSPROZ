import { getSupabase } from '@/src/lib/supabase';
import {
  companySettingsSchema,
  customerSchema,
  productPriceSchema,
  productSchema,
  supplierSchema,
} from '@/src/features/masters/schema';
import type { z } from 'zod';

export async function createCustomer(input: z.infer<typeof customerSchema>) {
  const payload = customerSchema.parse(input);
  const { error } = await getSupabase().from('customers').insert({
    branch_id: payload.branch_id,
    code: payload.code,
    name: payload.name,
    city: payload.city || null,
    phone: payload.phone || null,
    credit_limit: payload.credit_limit,
    payment_term_days: payload.payment_term_days,
    is_market: payload.is_market,
  });
  if (error) throw error;
}

export async function createProduct(input: z.infer<typeof productSchema>) {
  const payload = productSchema.parse(input);
  const { error } = await getSupabase().from('products').insert({
    sku: payload.sku,
    name: payload.name,
    unit: payload.unit,
    purchase_price: payload.purchase_price,
    is_taxable: payload.is_taxable,
  });
  if (error) throw error;
}

export async function createProductPrice(
  input: z.infer<typeof productPriceSchema>,
) {
  const payload = productPriceSchema.parse(input);
  const { error } = await getSupabase().from('product_prices').insert({
    product_id: payload.product_id,
    branch_id: payload.branch_id,
    list_price: payload.list_price,
    effective_from: payload.effective_from,
  });
  if (error) throw error;
}

export async function createSupplier(input: z.infer<typeof supplierSchema>) {
  const payload = supplierSchema.parse(input);
  const { error } = await getSupabase().from('suppliers').insert({
    code: payload.code,
    name: payload.name,
    city: payload.city || null,
    phone: payload.phone || null,
    payment_term_days: payload.payment_term_days,
  });
  if (error) throw error;
}

export async function updateCompanySettings(
  input: z.infer<typeof companySettingsSchema>,
) {
  const payload = companySettingsSchema.parse(input);
  const { error } = await getSupabase()
    .from('company_settings')
    .update({
      company_name: payload.company_name || null,
      address: payload.address || null,
      city: payload.city || null,
      phone: payload.phone || null,
      npwp: payload.npwp || null,
      is_pkp: payload.is_pkp,
      vat_rate: payload.vat_rate,
      price_includes_tax: payload.price_includes_tax,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
  if (error) throw error;
}
