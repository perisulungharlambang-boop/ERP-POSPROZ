import { z } from 'zod';

export const customerSchema = z.object({
  branch_id: z.string().uuid('Cabang wajib dipilih.'),
  code: z.string().trim().min(1, 'Kode toko wajib diisi.'),
  name: z.string().trim().min(2, 'Nama toko wajib diisi.'),
  city: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  credit_limit: z.number().finite().min(0),
  payment_term_days: z.number().int().min(0),
  is_market: z.boolean(),
});

export const productSchema = z.object({
  sku: z.string().trim().min(1, 'SKU wajib diisi.'),
  name: z.string().trim().min(2, 'Nama produk wajib diisi.'),
  unit: z.string().trim().min(1, 'Satuan wajib diisi.'),
  purchase_price: z.number().finite().min(0),
  is_taxable: z.boolean(),
});

export const productPriceSchema = z.object({
  product_id: z.string().uuid('Produk wajib dipilih.'),
  branch_id: z.string().uuid('Cabang wajib dipilih.'),
  list_price: z.number().finite().min(0),
  effective_from: z.string().min(10),
});

export const supplierSchema = z.object({
  code: z.string().trim().min(1, 'Kode supplier wajib diisi.'),
  name: z.string().trim().min(2, 'Nama supplier wajib diisi.'),
  city: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  payment_term_days: z.number().int().min(0),
});

export const companySettingsSchema = z.object({
  company_name: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  npwp: z.string().nullable().optional(),
  is_pkp: z.boolean(),
  vat_rate: z.number().finite().min(0).max(100),
  price_includes_tax: z.boolean(),
});
