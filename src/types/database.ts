export type UserRole =
  | 'owner'
  | 'admin'
  | 'accounting'
  | 'gudang'
  | 'finance'
  | 'warehouse'
  | 'sales'
  | 'collector';

export type StockCondition = 'sellable' | 'damaged';
export type OrderChannel =
  | 'sales_visit'
  | 'phone'
  | 'whatsapp'
  | 'walk_in'
  | 'counter'
  | 'marketplace'
  | 'other';
export type SaleType = 'cash' | 'credit';
export type DocumentStatus = 'draft' | 'posted' | 'completed' | 'void';
export type DeliveryType = 'own_fleet' | 'expedition' | 'customer_pickup';
export type WhiteCopyStatus =
  | 'at_office'
  | 'with_collector'
  | 'attached_to_exchange'
  | 'handed_to_customer';
export type PaymentMethod = 'cash' | 'transfer' | 'giro';
export type BaselinePaymentMethod = 'cash' | 'transfer';
export type PaymentStatus =
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'void';
export type CollectionResult =
  | 'paid'
  | 'partial'
  | 'promise'
  | 'not_met'
  | 'closed'
  | 'refused'
  | 'other';
export type ExchangeStatus =
  | 'awaiting_transfer'
  | 'received'
  | 'overdue_followup'
  | 'cancelled';
export type ProofType = 'paper_note' | 'email' | 'transfer_note' | 'other';
export type ReturnDisposition =
  | 'restock'
  | 'damaged'
  | 'dispose'
  | 'return_to_supplier';
export type ReturnSettlement = 'credit_note';
export type TaxIdentityType = 'npwp' | 'nik' | 'refused' | 'unknown';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  is_head_office: boolean;
  is_active: boolean;
}

export interface Warehouse {
  id: string;
  branch_id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  branch_id: string | null;
  phone: string | null;
  is_active: boolean;
}

export interface CompanySettings {
  id: number;
  company_name: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  npwp: string | null;
  is_pkp: boolean;
  vat_rate: number;
  price_includes_tax: boolean;
}

export interface Product {
  id: string;
  category_id: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  unit: string;
  pack_unit: string | null;
  pack_qty: number | null;
  purchase_price?: number;
  is_taxable: boolean;
  is_active: boolean;
}

export interface ProductPrice {
  id: string;
  product_id: string;
  branch_id: string;
  list_price: number;
  effective_from: string;
}

export interface Customer {
  id: string;
  branch_id: string;
  code: string;
  name: string;
  owner_name: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  credit_limit: number;
  payment_term_days: number;
  is_market: boolean;
  tax_identity_type: TaxIdentityType;
  npwp: string | null;
  nik: string | null;
  is_pkp: boolean;
  tax_name: string | null;
  tax_address: string | null;
  is_active: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  contact_name: string | null;
  payment_term_days: number;
  is_active: boolean;
}

export interface StockBalance {
  warehouse_id: string;
  product_id: string;
  condition: StockCondition;
  qty_on_hand: number;
  qty_reserved: number;
  avg_cost?: number;
  updated_at: string;
}

export interface StockMovement {
  id: string;
  warehouse_id: string;
  product_id: string;
  condition: StockCondition;
  movement_type: string;
  qty: number;
  reference_type: string | null;
  reference_id: string | null;
  note: string | null;
  created_at: string;
}

export interface SalesInvoice {
  id: string;
  branch_id: string;
  customer_id: string;
  delivery_order_id: string | null;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  sale_type: SaleType;
  order_channel: OrderChannel;
  subtotal_amount: number;
  tax_rate: number;
  tax_amount: number;
  price_includes_tax: boolean;
  total_amount: number;
  paid_amount: number;
  return_amount: number;
  deduction_amount: number;
  credit_amount: number;
  white_copy_status: WhiteCopyStatus;
  status: DocumentStatus;
  note: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface SalesInvoiceItem {
  id: string;
  sales_invoice_id: string;
  product_id: string;
  qty: number;
  list_price: number;
  price: number;
  discount_amount: number;
  cost_price: number;
}

export interface DeliveryOrder {
  id: string;
  branch_id: string;
  warehouse_id: string;
  customer_id: string;
  do_number: string;
  delivery_date: string;
  delivery_type: DeliveryType;
  status: DocumentStatus;
  note: string | null;
  created_at: string;
}

export interface DeliveryOrderItem {
  id: string;
  delivery_order_id: string;
  product_id: string;
  qty: number;
}

export interface CustomerCredit {
  id: string;
  branch_id: string;
  customer_id: string;
  sales_return_id: string | null;
  original_amount: number;
  remaining_amount: number;
  status: string;
  created_at: string;
}

export interface PaymentIn {
  id: string;
  branch_id: string;
  customer_id: string;
  payment_number: string;
  payment_date: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  received_by: string | null;
  verified_by: string | null;
  verified_at: string | null;
  bank_name: string | null;
  reference_number: string | null;
  note: string | null;
  created_at: string;
}

export interface PurchaseInvoice {
  id: string;
  branch_id: string;
  supplier_id: string;
  warehouse_id: string | null;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  subtotal_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  paid_amount: number;
  return_amount: number;
  status: DocumentStatus;
  note: string | null;
  created_at: string;
}

export interface PurchaseInvoiceItem {
  id: string;
  purchase_invoice_id: string;
  product_id: string;
  qty: number;
  price: number;
  discount_amount: number;
}

export interface InvoiceExchange {
  id: string;
  branch_id: string;
  customer_id: string;
  submitted_at: string;
  receipt_number: string | null;
  received_by_name: string | null;
  scheduled_payment_date: string | null;
  promised_amount: number;
  status: ExchangeStatus;
  note: string | null;
  created_at: string;
}

export interface SalesReturn {
  id: string;
  branch_id: string;
  customer_id: string;
  sales_invoice_id: string | null;
  warehouse_id: string | null;
  return_number: string;
  return_date: string;
  disposition: ReturnDisposition;
  settlement_type: string;
  total_amount: number;
  status: DocumentStatus;
  note: string | null;
  created_at: string;
}
