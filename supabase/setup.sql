-- ============================================================
-- PosProz Distributor - One-file Supabase setup
-- For a new, empty Supabase project. Run once.
-- ============================================================
create extension if not exists pgcrypto;

create type user_role as enum ('owner','admin','accounting','finance','gudang','warehouse','sales','collector');
create type stock_condition as enum ('sellable','damaged');
create type movement_type as enum ('opening_balance','purchase_in','sale_out','sales_return_in','purchase_return_out','transfer_out','transfer_in','disposal_out','adjustment_in','adjustment_out','condition_change');
create type order_channel as enum ('sales_visit','phone','whatsapp','walk_in','counter','marketplace','other');
create type sale_type as enum ('cash','credit');
create type document_status as enum ('draft','posted','completed','void');
create type delivery_type as enum ('own_fleet','expedition','customer_pickup');
create type white_copy_status as enum ('at_office','with_collector','attached_to_exchange','handed_to_customer');
create type payment_method as enum ('cash','transfer','giro');
create type payment_status as enum ('pending_verification','verified','rejected','void');
create type giro_status as enum ('pending','on_hold','cleared','rejected','cancelled');
create type collection_result as enum ('paid','partial','promise','not_met','closed','refused','other');
create type exchange_status as enum ('awaiting_transfer','received','overdue_followup','cancelled');
create type proof_type as enum ('paper_note','email','transfer_note','other');
create type return_disposition as enum ('restock','damaged','dispose','return_to_supplier');
create type return_settlement as enum ('credit_note','exchange_goods','cash_refund');
create type tax_identity_type as enum ('npwp','nik','refused','unknown');
create type transfer_status as enum ('draft','in_transit','received','cancelled');
create type account_type as enum ('asset','liability','equity','revenue','expense');
create type journal_source as enum ('sales_invoice','sales_return','payment_in','market_deduction','purchase_invoice','payment_out','stock_disposal','branch_transfer','opening_balance','manual','adjustment');

create table branches (id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, city text, address text, phone text, is_head_office boolean not null default false, is_active boolean not null default true, created_at timestamptz not null default now());
create table warehouses (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), code text not null, name text not null, is_active boolean not null default true, created_at timestamptz not null default now(), unique (branch_id, code));
create table profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text not null, role user_role not null, branch_id uuid references branches(id), phone text, is_active boolean not null default true, created_at timestamptz not null default now());
create table company_settings (id int primary key default 1 check (id = 1), company_name text, address text, city text, phone text, npwp text, is_pkp boolean not null default false, vat_rate numeric(5,2) not null default 11, price_includes_tax boolean not null default false, updated_at timestamptz not null default now());
create table product_categories (id uuid primary key default gen_random_uuid(), name text not null unique, created_at timestamptz not null default now());
create table products (id uuid primary key default gen_random_uuid(), category_id uuid references product_categories(id), sku text not null unique, barcode text, name text not null, unit text not null default 'pcs', pack_unit text, pack_qty numeric(14,3), purchase_price numeric(14,2) not null default 0, is_taxable boolean not null default true, is_active boolean not null default true, created_at timestamptz not null default now());
create table product_prices (id uuid primary key default gen_random_uuid(), product_id uuid not null references products(id), branch_id uuid not null references branches(id), list_price numeric(14,2) not null default 0, effective_from date not null default current_date, created_at timestamptz not null default now(), unique (product_id, branch_id, effective_from));
create table customers (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), code text not null, name text not null, owner_name text, address text, city text, phone text, sales_id uuid references profiles(id), collector_id uuid references profiles(id), credit_limit numeric(14,2) not null default 0, payment_term_days int not null default 0, is_market boolean not null default false, tax_identity_type tax_identity_type not null default 'unknown', npwp text, nik text, is_pkp boolean not null default false, tax_name text, tax_address text, is_active boolean not null default true, created_at timestamptz not null default now(), unique (branch_id, code));
create table suppliers (id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, address text, city text, phone text, contact_name text, payment_term_days int not null default 0, is_active boolean not null default true, created_at timestamptz not null default now());
create table stock_balances (warehouse_id uuid not null references warehouses(id), product_id uuid not null references products(id), condition stock_condition not null default 'sellable', qty_on_hand numeric(14,3) not null default 0, qty_reserved numeric(14,3) not null default 0, avg_cost numeric(14,2) not null default 0, updated_at timestamptz not null default now(), primary key (warehouse_id, product_id, condition));
create table stock_movements (id uuid primary key default gen_random_uuid(), warehouse_id uuid not null references warehouses(id), product_id uuid not null references products(id), condition stock_condition not null default 'sellable', movement_type movement_type not null, qty numeric(14,3) not null, reference_type text, reference_id uuid, note text, created_by uuid references profiles(id), created_at timestamptz not null default now());
create table stock_disposals (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), warehouse_id uuid not null references warehouses(id), product_id uuid not null references products(id), qty numeric(14,3) not null check (qty > 0), reason text not null, disposed_at date not null default current_date, created_by uuid references profiles(id), created_at timestamptz not null default now());
create table sales_orders (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), customer_id uuid not null references customers(id), order_number text not null, order_date date not null default current_date, order_channel order_channel not null default 'sales_visit', taken_by uuid references profiles(id), status document_status not null default 'draft', note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (branch_id, order_number));
create table sales_order_items (id uuid primary key default gen_random_uuid(), sales_order_id uuid not null references sales_orders(id) on delete cascade, product_id uuid not null references products(id), qty numeric(14,3) not null check (qty > 0), qty_delivered numeric(14,3) not null default 0, list_price numeric(14,2) not null default 0, price numeric(14,2) not null default 0 check (price >= 0), discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0 and discount_amount <= qty * price));
create table delivery_trips (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), trip_date date not null default current_date, driver_name text, vehicle_plate text, created_by uuid references profiles(id), created_at timestamptz not null default now());
create table delivery_orders (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), warehouse_id uuid not null references warehouses(id), sales_order_id uuid references sales_orders(id), customer_id uuid not null references customers(id), trip_id uuid references delivery_trips(id), do_number text not null, delivery_date date not null default current_date, delivery_type delivery_type not null default 'own_fleet', expedition_name text, expedition_receipt_number text, handover_number text, handover_copy_returned boolean not null default false, status document_status not null default 'draft', note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (branch_id, do_number));
create table delivery_order_items (id uuid primary key default gen_random_uuid(), delivery_order_id uuid not null references delivery_orders(id) on delete cascade, product_id uuid not null references products(id), qty numeric(14,3) not null check (qty > 0));
create table sales_invoices (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), customer_id uuid not null references customers(id), sales_order_id uuid references sales_orders(id), delivery_order_id uuid references delivery_orders(id), invoice_number text not null, invoice_date date not null default current_date, due_date date, sale_type sale_type not null default 'credit', order_channel order_channel not null default 'sales_visit', subtotal_amount numeric(14,2) not null default 0, tax_rate numeric(5,2) not null default 0, tax_amount numeric(14,2) not null default 0, price_includes_tax boolean not null default false, total_amount numeric(14,2) not null default 0, paid_amount numeric(14,2) not null default 0, return_amount numeric(14,2) not null default 0, deduction_amount numeric(14,2) not null default 0, credit_amount numeric(14,2) not null default 0, white_copy_status white_copy_status not null default 'at_office', tax_invoice_number text, tax_invoice_date date, tax_name_snapshot text, tax_identity_snapshot text, tax_address_snapshot text, is_opening_balance boolean not null default false, status document_status not null default 'posted', note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (branch_id, invoice_number), check (paid_amount + return_amount + deduction_amount + credit_amount <= total_amount));
create table sales_invoice_items (id uuid primary key default gen_random_uuid(), sales_invoice_id uuid not null references sales_invoices(id) on delete cascade, product_id uuid not null references products(id), qty numeric(14,3) not null check (qty > 0), list_price numeric(14,2) not null default 0, price numeric(14,2) not null default 0 check (price >= 0), discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0 and discount_amount <= qty * price), cost_price numeric(14,2) not null default 0);
create table sales_returns (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), customer_id uuid not null references customers(id), sales_invoice_id uuid references sales_invoices(id), warehouse_id uuid references warehouses(id), return_number text not null, return_date date not null default current_date, disposition return_disposition not null default 'restock', settlement_type return_settlement not null default 'credit_note', total_amount numeric(14,2) not null default 0, status document_status not null default 'posted', note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (branch_id, return_number));
create table sales_return_items (id uuid primary key default gen_random_uuid(), sales_return_id uuid not null references sales_returns(id) on delete cascade, product_id uuid not null references products(id), qty numeric(14,3) not null check (qty > 0), price numeric(14,2) not null default 0 check (price >= 0));
create table customer_credits (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), customer_id uuid not null references customers(id), sales_return_id uuid references sales_returns(id), original_amount numeric(14,2) not null check (original_amount > 0), remaining_amount numeric(14,2) not null check (remaining_amount >= 0), status text not null default 'active', created_at timestamptz not null default now());
create table customer_credit_allocations (id uuid primary key default gen_random_uuid(), customer_credit_id uuid not null references customer_credits(id), sales_invoice_id uuid not null references sales_invoices(id), amount numeric(14,2) not null check (amount > 0), created_at timestamptz not null default now(), unique (customer_credit_id, sales_invoice_id));
create table payments_in (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), customer_id uuid not null references customers(id), payment_number text not null, payment_date date not null default current_date, method payment_method not null, amount numeric(14,2) not null check (amount > 0), status payment_status not null default 'pending_verification', received_by uuid references profiles(id), verified_by uuid references profiles(id), verified_at timestamptz, bank_name text, reference_number text, note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (branch_id, payment_number));
create table payment_in_allocations (id uuid primary key default gen_random_uuid(), payment_id uuid not null references payments_in(id) on delete cascade, sales_invoice_id uuid not null references sales_invoices(id), amount numeric(14,2) not null check (amount > 0), unique (payment_id, sales_invoice_id));
create table giros (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), customer_id uuid not null references customers(id), payment_id uuid references payments_in(id), giro_number text not null, bank_name text, amount numeric(14,2) not null check (amount > 0), received_date date not null default current_date, promised_date date not null, status giro_status not null default 'pending', cleared_date date, note text, created_by uuid references profiles(id), created_at timestamptz not null default now());
create table giro_reschedules (id uuid primary key default gen_random_uuid(), giro_id uuid not null references giros(id) on delete cascade, old_promised_date date not null, new_promised_date date not null, changed_by uuid references profiles(id), note text, created_at timestamptz not null default now());
create table collections (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), customer_id uuid not null references customers(id), collector_id uuid not null references profiles(id), visited_at timestamptz not null default now(), result collection_result not null, promised_amount numeric(14,2), promised_date date, next_visit_date date, payment_id uuid references payments_in(id), note text, created_at timestamptz not null default now());
create table collection_invoices (collection_id uuid not null references collections(id) on delete cascade, sales_invoice_id uuid not null references sales_invoices(id), primary key (collection_id, sales_invoice_id));
create table white_copy_movements (id uuid primary key default gen_random_uuid(), sales_invoice_id uuid not null references sales_invoices(id), from_status white_copy_status, to_status white_copy_status not null, holder_id uuid references profiles(id), moved_by uuid references profiles(id), note text, created_at timestamptz not null default now());
create table invoice_exchanges (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), customer_id uuid not null references customers(id), submitted_at date not null default current_date, submitted_by uuid references profiles(id), receipt_number text, received_by_name text, scheduled_payment_date date, promised_amount numeric(14,2) not null default 0, has_white_copy boolean not null default false, has_tax_invoice boolean not null default false, has_market_form boolean not null default false, has_summary_list boolean not null default false, status exchange_status not null default 'awaiting_transfer', note text, created_at timestamptz not null default now());
create table invoice_exchange_items (id uuid primary key default gen_random_uuid(), invoice_exchange_id uuid not null references invoice_exchanges(id) on delete cascade, sales_invoice_id uuid not null references sales_invoices(id), amount numeric(14,2) not null check (amount > 0), unique (invoice_exchange_id, sales_invoice_id));
create table market_deductions (id uuid primary key default gen_random_uuid(), invoice_exchange_id uuid not null references invoice_exchanges(id), payment_id uuid references payments_in(id), deduction_amount numeric(14,2) not null check (deduction_amount > 0), proof_type proof_type not null, proof_date date not null, proof_reference text, proof_file_path text, note text, created_by uuid references profiles(id), created_at timestamptz not null default now());
create table market_deduction_allocations (id uuid primary key default gen_random_uuid(), market_deduction_id uuid not null references market_deductions(id) on delete cascade, sales_invoice_id uuid not null references sales_invoices(id), amount numeric(14,2) not null check (amount > 0), unique (market_deduction_id, sales_invoice_id));
create table purchase_invoices (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), supplier_id uuid not null references suppliers(id), warehouse_id uuid references warehouses(id), invoice_number text not null, invoice_date date not null default current_date, due_date date, subtotal_amount numeric(14,2) not null default 0, tax_rate numeric(5,2) not null default 0, tax_amount numeric(14,2) not null default 0, total_amount numeric(14,2) not null default 0, paid_amount numeric(14,2) not null default 0, return_amount numeric(14,2) not null default 0, is_opening_balance boolean not null default false, status document_status not null default 'posted', note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (supplier_id, invoice_number), check (paid_amount + return_amount <= total_amount));
create table purchase_invoice_items (id uuid primary key default gen_random_uuid(), purchase_invoice_id uuid not null references purchase_invoices(id) on delete cascade, product_id uuid not null references products(id), qty numeric(14,3) not null check (qty > 0), price numeric(14,2) not null default 0 check (price >= 0), discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0 and discount_amount <= qty * price));
create table payments_out (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), supplier_id uuid not null references suppliers(id), payment_number text not null, payment_date date not null default current_date, method payment_method not null, amount numeric(14,2) not null check (amount > 0), status payment_status not null default 'verified', bank_name text, reference_number text, note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (branch_id, payment_number));
create table payment_out_allocations (id uuid primary key default gen_random_uuid(), payment_id uuid not null references payments_out(id) on delete cascade, purchase_invoice_id uuid not null references purchase_invoices(id), amount numeric(14,2) not null check (amount > 0), unique (payment_id, purchase_invoice_id));
create table branch_transfers (id uuid primary key default gen_random_uuid(), from_branch_id uuid not null references branches(id), to_branch_id uuid not null references branches(id), from_warehouse_id uuid not null references warehouses(id), to_warehouse_id uuid not null references warehouses(id), transfer_number text not null unique, sent_date date, received_date date, status transfer_status not null default 'draft', note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), check (from_branch_id <> to_branch_id));
create table branch_transfer_items (id uuid primary key default gen_random_uuid(), branch_transfer_id uuid not null references branch_transfers(id) on delete cascade, product_id uuid not null references products(id), qty_sent numeric(14,3) not null check (qty_sent > 0), qty_received numeric(14,3) not null default 0);
create table document_forms (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), form_type text not null, form_number text not null, status text not null default 'available', holder_id uuid references profiles(id), assigned_at timestamptz, returned_at timestamptz, used_by uuid references profiles(id), used_at timestamptz, created_at timestamptz not null default now(), unique (branch_id, form_type, form_number));
create table envelopes (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), envelope_number text not null, recipient_name text, sent_date date, returned_date date, note text, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (branch_id, envelope_number));
create table envelope_contents (id uuid primary key default gen_random_uuid(), envelope_id uuid not null references envelopes(id) on delete cascade, document_type text not null, document_id uuid, document_number text, note text);
create table audit_logs (id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id), action text not null, table_name text, record_id uuid, old_data jsonb, new_data jsonb, created_at timestamptz not null default now());
create table chart_of_accounts (id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, account_type account_type not null, parent_id uuid references chart_of_accounts(id), is_active boolean not null default true, created_at timestamptz not null default now());
create table journal_entries (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches(id), journal_number text not null, journal_date date not null default current_date, source journal_source not null default 'manual', reference_type text, reference_id uuid, description text, is_posted boolean not null default true, created_by uuid references profiles(id), created_at timestamptz not null default now(), unique (branch_id, journal_number));
create table journal_lines (id uuid primary key default gen_random_uuid(), journal_entry_id uuid not null references journal_entries(id) on delete cascade, account_id uuid not null references chart_of_accounts(id), debit numeric(14,2) not null default 0 check (debit >= 0), credit numeric(14,2) not null default 0 check (credit >= 0), note text, check (debit = 0 or credit = 0));
create table account_mappings (mapping_key text primary key, account_id uuid not null references chart_of_accounts(id));
create table accounting_periods (id uuid primary key default gen_random_uuid(), year int not null, month int not null check (month between 1 and 12), is_closed boolean not null default false, closed_by uuid references profiles(id), closed_at timestamptz, unique (year, month));

create index idx_invoices_customer on sales_invoices(customer_id);
create index idx_invoices_branch_due on sales_invoices(branch_id, due_date);
create index idx_payments_in_customer on payments_in(customer_id);
create index idx_collections_collector on collections(collector_id, visited_at);
create index idx_exchange_items_invoice on invoice_exchange_items(sales_invoice_id);
create index idx_stock_movements_product on stock_movements(warehouse_id, product_id, created_at);
create index idx_purchase_invoices_supplier on purchase_invoices(supplier_id, due_date);
create index idx_journal_lines_entry on journal_lines(journal_entry_id);
create index idx_customer_credits_customer on customer_credits(customer_id, status);

insert into branches (code, name, is_head_office) values ('PUSAT','Pusat',true);
insert into warehouses (branch_id, code, name) select id, 'GDG-01', 'Gudang Pusat' from branches where code = 'PUSAT';
insert into company_settings (id) values (1);
insert into chart_of_accounts (code, name, account_type) values
  ('1101','Kas','asset'),('1102','Bank','asset'),('1103','Piutang Dagang','asset'),
  ('1104','Piutang Giro','asset'),('1105','Persediaan Barang','asset'),
  ('1106','PPN Masukan','asset'),('2101','Hutang Dagang','liability'),
  ('2102','PPN Keluaran','liability'),('2103','Kredit Retur Toko','liability'),
  ('3101','Modal','equity'),('3102','Saldo Awal','equity'),
  ('4101','Penjualan','revenue'),('4102','Retur Penjualan','revenue'),
  ('4103','Potongan Market','revenue'),('5101','Harga Pokok Penjualan','expense'),
  ('5102','Kerugian Barang Rusak','expense'),('6101','Beban Operasional','expense');
insert into account_mappings (mapping_key, account_id)
select m.key, a.id from (values
  ('cash','1101'),('bank','1102'),('receivable','1103'),('giro_receivable','1104'),
  ('inventory','1105'),('vat_in','1106'),('payable','2101'),('vat_out','2102'),
  ('customer_credit','2103'),('opening_balance','3102'),('sales','4101'),
  ('sales_return','4102'),('market_deduction','4103'),('cogs','5101'),('stock_loss','5102')
) as m(key, code) join chart_of_accounts a on a.code = m.code;

create or replace function my_role() returns user_role
language sql stable security definer set search_path = public as $$
  select coalesce(
    (
      select case profiles.role::text
        when 'accounting' then 'finance'::user_role
        when 'gudang' then 'warehouse'::user_role
        else profiles.role
      end
      from profiles
      where profiles.id = auth.uid() and profiles.is_active
    ),
    'collector'::user_role
  )
$$;
create or replace function my_branch() returns uuid
language sql stable security definer set search_path = public as $$
  select branch_id from profiles where id = auth.uid() and is_active
$$;
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
    if r.tablename in ('audit_logs','accounting_periods','account_mappings','chart_of_accounts','journal_entries','journal_lines') then
      execute format('create policy sensitive_select on public.%I for select to authenticated using (exists (select 1 from profiles where id = auth.uid() and is_active))', r.tablename);
      execute format('create policy sensitive_write on public.%I for all to authenticated using (my_role() in (''owner'',''admin'',''finance'')) with check (my_role() in (''owner'',''admin'',''finance''))', r.tablename);
    else
      execute format('create policy authenticated_access on public.%I for all to authenticated using (exists (select 1 from profiles where id = auth.uid() and is_active)) with check (exists (select 1 from profiles where id = auth.uid() and is_active))', r.tablename);
    end if;
  end loop;
end $$;

create or replace function check_branch_consistency()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_branch uuid;
begin
  if tg_table_name = 'delivery_orders' then
    select branch_id into v_branch from warehouses where id = new.warehouse_id;
    if v_branch <> new.branch_id then raise exception 'Gudang bukan milik cabang dokumen ini'; end if;
    select branch_id into v_branch from customers where id = new.customer_id;
    if v_branch <> new.branch_id then raise exception 'Toko bukan milik cabang dokumen ini'; end if;
  elsif tg_table_name = 'sales_invoices' then
    select branch_id into v_branch from customers where id = new.customer_id;
    if v_branch <> new.branch_id then raise exception 'Toko bukan milik cabang invoice ini'; end if;
  elsif tg_table_name = 'purchase_invoices' then
    if new.warehouse_id is not null then
      select branch_id into v_branch from warehouses where id = new.warehouse_id;
      if v_branch <> new.branch_id then raise exception 'Gudang bukan milik cabang pembelian ini'; end if;
    end if;
  elsif tg_table_name = 'sales_returns' then
    select branch_id into v_branch from customers where id = new.customer_id;
    if v_branch <> new.branch_id then raise exception 'Toko bukan milik cabang retur ini'; end if;
    if new.warehouse_id is not null then
      select branch_id into v_branch from warehouses where id = new.warehouse_id;
      if v_branch <> new.branch_id then raise exception 'Gudang bukan milik cabang retur ini'; end if;
    end if;
  end if;
  return new;
end $$;
create trigger trg_branch_do before insert or update on delivery_orders for each row execute function check_branch_consistency();
create trigger trg_branch_invoice before insert or update on sales_invoices for each row execute function check_branch_consistency();
create trigger trg_branch_purchase before insert or update on purchase_invoices for each row execute function check_branch_consistency();
create trigger trg_branch_return before insert or update on sales_returns for each row execute function check_branch_consistency();

create or replace function mapped_account(p_key text) returns uuid
language sql stable security definer set search_path = public as $$
  select account_id from account_mappings where mapping_key = p_key
$$;
create or replace function create_journal(
  p_branch_id uuid, p_date date, p_source journal_source,
  p_reference_type text, p_reference_id uuid, p_description text, p_lines jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_entry_id uuid; v_line jsonb; v_debit numeric := 0; v_credit numeric := 0;
begin
  if exists (select 1 from accounting_periods where year = extract(year from p_date)
             and month = extract(month from p_date) and is_closed) then
    raise exception 'Periode akuntansi sudah ditutup'; end if;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_debit := v_debit + coalesce((v_line->>'debit')::numeric,0);
    v_credit := v_credit + coalesce((v_line->>'credit')::numeric,0);
    if mapped_account(v_line->>'account') is null then
      raise exception 'Mapping akun % belum ada', v_line->>'account'; end if;
  end loop;
  if v_debit <> v_credit or v_debit = 0 then
    raise exception 'Jurnal tidak seimbang: debit % kredit %', v_debit, v_credit; end if;
  insert into journal_entries (branch_id, journal_number, journal_date, source, reference_type, reference_id, description, created_by)
  values (p_branch_id, 'JV-' || to_char(p_date,'YYYYMMDD') || '-' || substr(md5(random()::text),1,8),
    p_date, p_source, p_reference_type, p_reference_id, p_description, auth.uid())
  returning id into v_entry_id;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if coalesce((v_line->>'debit')::numeric,0) > 0 or coalesce((v_line->>'credit')::numeric,0) > 0 then
      insert into journal_lines (journal_entry_id, account_id, debit, credit)
      values (v_entry_id, mapped_account(v_line->>'account'),
              coalesce((v_line->>'debit')::numeric,0), coalesce((v_line->>'credit')::numeric,0));
    end if;
  end loop;
  return v_entry_id;
end $$;

create or replace function apply_customer_credit(p_customer_id uuid, p_invoice_id uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
declare v_credit record; v_take numeric; v_left numeric := p_amount;
begin
  if p_amount <= 0 then return; end if;
  for v_credit in select * from customer_credits
    where customer_id = p_customer_id and status = 'active' and remaining_amount > 0
    order by created_at for update loop
    exit when v_left <= 0;
    v_take := least(v_credit.remaining_amount, v_left);
    insert into customer_credit_allocations (customer_credit_id, sales_invoice_id, amount)
    values (v_credit.id, p_invoice_id, v_take);
    update customer_credits set remaining_amount = remaining_amount - v_take,
      status = case when remaining_amount - v_take = 0 then 'used' else 'active' end
    where id = v_credit.id;
    v_left := v_left - v_take;
  end loop;
  if v_left > 0 then raise exception 'Kredit retur toko tidak cukup, kurang %', v_left; end if;
  update sales_invoices set credit_amount = credit_amount + p_amount where id = p_invoice_id;
end $$;

create or replace function restore_customer_credit(p_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_alloc record;
begin
  for v_alloc in select * from customer_credit_allocations where sales_invoice_id = p_invoice_id loop
    update customer_credits set remaining_amount = remaining_amount + v_alloc.amount, status = 'active'
    where id = v_alloc.customer_credit_id;
  end loop;
  delete from customer_credit_allocations where sales_invoice_id = p_invoice_id;
end $$;

create or replace function create_credit_sale(
  p_branch_id uuid, p_warehouse_id uuid, p_customer_id uuid,
  p_order_channel order_channel, p_delivery_type delivery_type,
  p_delivery_date date, p_invoice_number text, p_do_number text,
  p_items jsonb, p_note text default null, p_credit_amount numeric default 0
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_customer customers%rowtype; v_settings company_settings%rowtype;
  v_do_id uuid; v_invoice_id uuid; v_item jsonb; v_product record;
  v_bal stock_balances%rowtype; v_qty numeric; v_price numeric; v_disc numeric;
  v_list_price numeric; v_line_net numeric;
  v_subtotal numeric := 0; v_taxable numeric := 0;
  v_tax numeric := 0; v_total numeric := 0; v_existing_ar numeric := 0;
begin
  if my_role() not in ('admin','owner','sales') then raise exception 'Tidak punya hak membuat penjualan kredit'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Item penjualan wajib diisi'; end if;
  select * into v_customer from customers where id = p_customer_id for update;
  if not found then raise exception 'Toko tidak ditemukan'; end if;
  select * into v_settings from company_settings where id = 1;
  insert into delivery_orders (branch_id, warehouse_id, customer_id, do_number, delivery_date, delivery_type, status, note, created_by)
  values (p_branch_id, p_warehouse_id, p_customer_id, p_do_number, p_delivery_date, p_delivery_type, 'draft', p_note, auth.uid())
  returning id into v_do_id;
  insert into sales_invoices (branch_id, customer_id, delivery_order_id, invoice_number, invoice_date, due_date, sale_type, order_channel, tax_rate, price_includes_tax, white_copy_status, tax_name_snapshot, tax_identity_snapshot, tax_address_snapshot, status, note, created_by)
  values (p_branch_id, p_customer_id, v_do_id, p_invoice_number, current_date,
    p_delivery_date + coalesce(v_customer.payment_term_days,0), 'credit', p_order_channel,
    coalesce(v_settings.vat_rate,0), coalesce(v_settings.price_includes_tax,false), 'at_office',
    v_customer.tax_name, coalesce(v_customer.npwp, v_customer.nik), v_customer.tax_address,
    'draft', p_note, auth.uid()) returning id into v_invoice_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::numeric; v_price := (v_item->>'price')::numeric;
    v_disc := coalesce((v_item->>'discount_amount')::numeric,0);
    if v_qty is null or v_qty <= 0 or v_price is null or v_price < 0 or v_disc < 0 or v_disc > v_qty * v_price then
      raise exception 'Qty, harga, atau diskon tidak valid'; end if;
    select * into v_product from products where id = (v_item->>'product_id')::uuid;
    if not found then raise exception 'Produk tidak ditemukan'; end if;
    select list_price into v_list_price from product_prices
    where product_id = v_product.id and branch_id = p_branch_id order by effective_from desc limit 1;
    v_list_price := coalesce(v_list_price, v_price);
    select * into v_bal from stock_balances
    where warehouse_id = p_warehouse_id and product_id = v_product.id and condition = 'sellable' for update;
    if not found or (v_bal.qty_on_hand - v_bal.qty_reserved) < v_qty then
      raise exception 'Stok tersedia tidak cukup untuk %', v_product.name; end if;
    update stock_balances set qty_reserved = qty_reserved + v_qty, updated_at = now()
    where warehouse_id = p_warehouse_id and product_id = v_product.id and condition = 'sellable';
    insert into delivery_order_items (delivery_order_id, product_id, qty) values (v_do_id, v_product.id, v_qty);
    insert into sales_invoice_items (sales_invoice_id, product_id, qty, list_price, price, discount_amount, cost_price)
    values (v_invoice_id, v_product.id, v_qty, v_list_price, v_price, v_disc, v_bal.avg_cost);
    v_line_net := (v_qty * v_price) - v_disc;
    v_subtotal := v_subtotal + v_line_net;
    if v_product.is_taxable then v_taxable := v_taxable + v_line_net; end if;
  end loop;
  if coalesce(v_settings.price_includes_tax,false) then
    v_tax := round(v_taxable - (v_taxable / (1 + coalesce(v_settings.vat_rate,0)/100.0)),2); v_total := v_subtotal;
  else
    v_tax := round(v_taxable * (coalesce(v_settings.vat_rate,0)/100.0),2); v_total := v_subtotal + v_tax;
  end if;
  if coalesce(p_credit_amount,0) < 0 or coalesce(p_credit_amount,0) > v_total then
    raise exception 'Kredit retur yang dipakai tidak valid'; end if;
  if coalesce(v_customer.credit_limit,0) > 0 then
    select coalesce(sum(total_amount - paid_amount - return_amount - deduction_amount - credit_amount),0)
    into v_existing_ar from sales_invoices where customer_id = p_customer_id and status = 'posted';
    if v_existing_ar + v_total - coalesce(p_credit_amount,0) > v_customer.credit_limit then
      raise exception 'Melebihi limit kredit toko'; end if;
  end if;
  update sales_invoices set subtotal_amount = v_subtotal, tax_amount = v_tax, total_amount = v_total where id = v_invoice_id;
  perform apply_customer_credit(p_customer_id, v_invoice_id, coalesce(p_credit_amount,0));
  return jsonb_build_object('invoice_id', v_invoice_id, 'delivery_order_id', v_do_id,
    'total_amount', v_total, 'credit_amount', coalesce(p_credit_amount,0),
    'amount_due', v_total - coalesce(p_credit_amount,0));
end $$;

create or replace function post_delivery_order(p_do_id uuid, p_items jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_do delivery_orders%rowtype; v_inv sales_invoices%rowtype;
  v_item jsonb; v_product_id uuid; v_qty_actual numeric; v_qty_ordered numeric;
  v_bal stock_balances%rowtype; v_cogs numeric := 0; v_cost numeric; v_ordered_count int;
begin
  if my_role() not in ('warehouse','admin','owner') then raise exception 'Hanya gudang/admin yang bisa konfirmasi barang keluar'; end if;
  select * into v_do from delivery_orders where id = p_do_id for update;
  if not found then raise exception 'Surat jalan tidak ditemukan'; end if;
  if v_do.status <> 'draft' then raise exception 'Surat jalan sudah diproses: %', v_do.status; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Item barang keluar wajib diisi'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) e group by e->>'product_id' having count(*) > 1) then
    raise exception 'Produk duplikat di konfirmasi barang keluar'; end if;
  select count(distinct product_id) into v_ordered_count from delivery_order_items where delivery_order_id = p_do_id;
  if jsonb_array_length(p_items) <> v_ordered_count then
    raise exception 'Konfirmasi harus memuat semua produk surat jalan, persis'; end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_qty_actual := coalesce((v_item->>'qty_actual')::numeric,0);
    select coalesce(sum(qty),0) into v_qty_ordered from delivery_order_items
    where delivery_order_id = p_do_id and product_id = v_product_id;
    if v_qty_ordered = 0 then raise exception 'Produk % tidak ada di surat jalan ini', v_product_id; end if;
    if v_qty_actual <> v_qty_ordered then
      raise exception 'Qty keluar % tidak sama qty surat jalan %. Pengiriman harus persis surat jalan', v_qty_actual, v_qty_ordered; end if;
    select * into v_bal from stock_balances
    where warehouse_id = v_do.warehouse_id and product_id = v_product_id and condition = 'sellable' for update;
    if not found or v_bal.qty_on_hand < v_qty_actual then raise exception 'Stok tidak cukup untuk produk %', v_product_id; end if;
    update stock_balances set qty_on_hand = qty_on_hand - v_qty_actual,
      qty_reserved = greatest(qty_reserved - v_qty_ordered, 0), updated_at = now()
    where warehouse_id = v_do.warehouse_id and product_id = v_product_id and condition = 'sellable';
    insert into stock_movements (warehouse_id, product_id, condition, movement_type, qty, reference_type, reference_id, note, created_by)
    values (v_do.warehouse_id, v_product_id, 'sellable', 'sale_out', -v_qty_actual,
      'delivery_order', p_do_id, 'Barang keluar surat jalan', auth.uid());
    select case when sum(qty) > 0 then sum(qty * cost_price) / sum(qty) else v_bal.avg_cost end
    into v_cost from sales_invoice_items where product_id = v_product_id
      and sales_invoice_id in (select id from sales_invoices where delivery_order_id = p_do_id);
    v_cogs := v_cogs + (v_qty_actual * coalesce(v_cost,0));
  end loop;
  update delivery_orders set status = 'posted' where id = p_do_id;
  select * into v_inv from sales_invoices where delivery_order_id = p_do_id and status = 'draft' limit 1;
  if found then
    update sales_invoices set status = 'posted' where id = v_inv.id;
    perform create_journal(v_inv.branch_id, current_date, 'sales_invoice', 'sales_invoice', v_inv.id,
      'Penjualan kredit ' || v_inv.invoice_number, jsonb_build_array(
        jsonb_build_object('account','receivable','debit',v_inv.total_amount),
        jsonb_build_object('account','sales','credit',v_inv.total_amount - v_inv.tax_amount),
        jsonb_build_object('account','vat_out','credit',v_inv.tax_amount)));
    if v_inv.credit_amount > 0 then
      perform create_journal(v_inv.branch_id, current_date, 'sales_invoice', 'sales_invoice', v_inv.id,
        'Pemakaian kredit retur ' || v_inv.invoice_number, jsonb_build_array(
          jsonb_build_object('account','customer_credit','debit',v_inv.credit_amount),
          jsonb_build_object('account','receivable','credit',v_inv.credit_amount)));
    end if;
    if v_cogs > 0 then
      perform create_journal(v_inv.branch_id, current_date, 'sales_invoice', 'sales_invoice', v_inv.id,
        'HPP ' || v_inv.invoice_number, jsonb_build_array(
          jsonb_build_object('account','cogs','debit',round(v_cogs,2)),
          jsonb_build_object('account','inventory','credit',round(v_cogs,2))));
    end if;
  end if;
end $$;

create or replace function post_cash_sale(
  p_branch_id uuid, p_warehouse_id uuid, p_customer_id uuid,
  p_order_channel order_channel, p_invoice_number text, p_payment_number text,
  p_method payment_method, p_items jsonb, p_note text default null,
  p_credit_amount numeric default 0
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_settings company_settings%rowtype; v_invoice_id uuid; v_payment_id uuid;
  v_item jsonb; v_product record; v_bal stock_balances%rowtype;
  v_qty numeric; v_price numeric; v_disc numeric; v_list_price numeric; v_line_net numeric;
  v_subtotal numeric := 0; v_taxable numeric := 0; v_tax numeric := 0;
  v_total numeric := 0; v_cogs numeric := 0; v_cash_account text; v_cash_due numeric;
begin
  if my_role() not in ('admin','owner','finance') then raise exception 'Tidak punya hak membuat penjualan cash'; end if;
  if p_method = 'giro' then raise exception 'Penjualan cash tidak bisa dibayar giro'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Item penjualan wajib diisi'; end if;
  if not exists (select 1 from customers where id = p_customer_id) then raise exception 'Toko tidak ditemukan'; end if;
  if not exists (select 1 from warehouses where id = p_warehouse_id and branch_id = p_branch_id) then
    raise exception 'Gudang bukan milik cabang ini'; end if;
  select * into v_settings from company_settings where id = 1;
  insert into sales_invoices (branch_id, customer_id, invoice_number, invoice_date, due_date, sale_type, order_channel, tax_rate, price_includes_tax, white_copy_status, status, note, created_by)
  values (p_branch_id, p_customer_id, p_invoice_number, current_date, current_date, 'cash', p_order_channel,
    coalesce(v_settings.vat_rate,0), coalesce(v_settings.price_includes_tax,false),
    'handed_to_customer', 'completed', p_note, auth.uid()) returning id into v_invoice_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::numeric; v_price := (v_item->>'price')::numeric;
    v_disc := coalesce((v_item->>'discount_amount')::numeric,0);
    if v_qty is null or v_qty <= 0 or v_price is null or v_price < 0 or v_disc < 0 or v_disc > v_qty * v_price then
      raise exception 'Qty, harga, atau diskon tidak valid'; end if;
    select * into v_product from products where id = (v_item->>'product_id')::uuid;
    if not found then raise exception 'Produk tidak ditemukan'; end if;
    select list_price into v_list_price from product_prices
    where product_id = v_product.id and branch_id = p_branch_id order by effective_from desc limit 1;
    v_list_price := coalesce(v_list_price, v_price);
    select * into v_bal from stock_balances
    where warehouse_id = p_warehouse_id and product_id = v_product.id and condition = 'sellable' for update;
    if not found or (v_bal.qty_on_hand - v_bal.qty_reserved) < v_qty then
      raise exception 'Stok tidak cukup untuk %', v_product.name; end if;
    update stock_balances set qty_on_hand = qty_on_hand - v_qty, updated_at = now()
    where warehouse_id = p_warehouse_id and product_id = v_product.id and condition = 'sellable';
    insert into stock_movements (warehouse_id, product_id, condition, movement_type, qty, reference_type, reference_id, note, created_by)
    values (p_warehouse_id, v_product.id, 'sellable', 'sale_out', -v_qty, 'sales_invoice', v_invoice_id, 'Penjualan cash', auth.uid());
    insert into sales_invoice_items (sales_invoice_id, product_id, qty, list_price, price, discount_amount, cost_price)
    values (v_invoice_id, v_product.id, v_qty, v_list_price, v_price, v_disc, v_bal.avg_cost);
    v_cogs := v_cogs + (v_qty * v_bal.avg_cost);
    v_line_net := (v_qty * v_price) - v_disc;
    v_subtotal := v_subtotal + v_line_net;
    if v_product.is_taxable then v_taxable := v_taxable + v_line_net; end if;
  end loop;
  if coalesce(v_settings.price_includes_tax,false) then
    v_tax := round(v_taxable - (v_taxable / (1 + coalesce(v_settings.vat_rate,0)/100.0)),2); v_total := v_subtotal;
  else
    v_tax := round(v_taxable * (coalesce(v_settings.vat_rate,0)/100.0),2); v_total := v_subtotal + v_tax;
  end if;
  if coalesce(p_credit_amount,0) < 0 or coalesce(p_credit_amount,0) > v_total then
    raise exception 'Kredit retur yang dipakai tidak valid'; end if;
  v_cash_due := v_total - coalesce(p_credit_amount,0);
  update sales_invoices set subtotal_amount = v_subtotal, tax_amount = v_tax,
    total_amount = v_total, paid_amount = v_cash_due where id = v_invoice_id;
  perform apply_customer_credit(p_customer_id, v_invoice_id, coalesce(p_credit_amount,0));
  if v_cash_due > 0 then
    insert into payments_in (branch_id, customer_id, payment_number, payment_date, method, amount, status, received_by, verified_by, verified_at, created_by)
    values (p_branch_id, p_customer_id, p_payment_number, current_date, p_method, v_cash_due,
      'verified', auth.uid(), auth.uid(), now(), auth.uid()) returning id into v_payment_id;
    insert into payment_in_allocations (payment_id, sales_invoice_id, amount)
    values (v_payment_id, v_invoice_id, v_cash_due);
  end if;
  v_cash_account := case when p_method = 'transfer' then 'bank' else 'cash' end;
  perform create_journal(p_branch_id, current_date, 'sales_invoice', 'sales_invoice', v_invoice_id,
    'Penjualan cash ' || p_invoice_number, jsonb_build_array(
      jsonb_build_object('account',v_cash_account,'debit',v_cash_due),
      jsonb_build_object('account','customer_credit','debit',coalesce(p_credit_amount,0)),
      jsonb_build_object('account','sales','credit',v_total - v_tax),
      jsonb_build_object('account','vat_out','credit',v_tax)));
  if v_cogs > 0 then
    perform create_journal(p_branch_id, current_date, 'sales_invoice', 'sales_invoice', v_invoice_id,
      'HPP ' || p_invoice_number, jsonb_build_array(
        jsonb_build_object('account','cogs','debit',round(v_cogs,2)),
        jsonb_build_object('account','inventory','credit',round(v_cogs,2))));
  end if;
  return jsonb_build_object('invoice_id', v_invoice_id, 'payment_id', v_payment_id,
    'total_amount', v_total, 'credit_amount', coalesce(p_credit_amount,0), 'cash_due', v_cash_due);
end $$;

create or replace function void_sales_invoice(p_invoice_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_inv sales_invoices%rowtype; v_move record; v_item record;
  v_cogs numeric := 0; v_payment record; v_cash_account text;
begin
  if my_role() not in ('admin','finance','owner') then raise exception 'Tidak punya hak void invoice'; end if;
  select * into v_inv from sales_invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invoice tidak ditemukan'; end if;
  if v_inv.status = 'void' then raise exception 'Invoice sudah void'; end if;
  if v_inv.sale_type = 'credit' and (v_inv.paid_amount > 0 or v_inv.return_amount > 0 or v_inv.deduction_amount > 0) then
    raise exception 'Invoice sudah ada pembayaran/retur/potongan, tidak bisa langsung void'; end if;
  if v_inv.status = 'draft' then
    for v_item in select ii.*, d.warehouse_id from sales_invoice_items ii
      join delivery_orders d on d.id = v_inv.delivery_order_id
      where ii.sales_invoice_id = p_invoice_id loop
      update stock_balances set qty_reserved = greatest(qty_reserved - v_item.qty,0), updated_at = now()
      where warehouse_id = v_item.warehouse_id and product_id = v_item.product_id and condition = 'sellable';
    end loop;
    perform restore_customer_credit(p_invoice_id);
  else
    for v_move in select warehouse_id, product_id, sum(-qty) as qty_out from stock_movements
      where movement_type = 'sale_out'
        and ((reference_type = 'delivery_order' and reference_id = v_inv.delivery_order_id)
          or (reference_type = 'sales_invoice' and reference_id = p_invoice_id))
      group by warehouse_id, product_id loop
      update stock_balances set qty_on_hand = qty_on_hand + v_move.qty_out, updated_at = now()
      where warehouse_id = v_move.warehouse_id and product_id = v_move.product_id and condition = 'sellable';
      insert into stock_movements (warehouse_id, product_id, condition, movement_type, qty, reference_type, reference_id, note, created_by)
      values (v_move.warehouse_id, v_move.product_id, 'sellable', 'sales_return_in', v_move.qty_out,
        'sales_invoice_void', p_invoice_id, coalesce(p_reason,'Reversal void invoice'), auth.uid());
    end loop;
    select coalesce(sum(qty * cost_price),0) into v_cogs from sales_invoice_items where sales_invoice_id = p_invoice_id;
    if v_inv.sale_type = 'cash' then
      select p.* into v_payment from payments_in p
      join payment_in_allocations a on a.payment_id = p.id
      where a.sales_invoice_id = p_invoice_id and p.status = 'verified' limit 1;
      v_cash_account := case when v_payment.method = 'transfer' then 'bank' else 'cash' end;
      perform create_journal(v_inv.branch_id, current_date, 'adjustment', 'sales_invoice_void', p_invoice_id,
        'Void invoice cash ' || v_inv.invoice_number, jsonb_build_array(
          jsonb_build_object('account','sales','debit',v_inv.total_amount - v_inv.tax_amount),
          jsonb_build_object('account','vat_out','debit',v_inv.tax_amount),
          jsonb_build_object('account',v_cash_account,'credit',v_inv.paid_amount),
          jsonb_build_object('account','customer_credit','credit',v_inv.credit_amount)));
      if v_payment.id is not null then
        update payments_in set status = 'void',
          note = concat_ws(' | ', note, 'VOID invoice ' || v_inv.invoice_number)
        where id = v_payment.id;
      end if;
    else
      perform create_journal(v_inv.branch_id, current_date, 'adjustment', 'sales_invoice_void', p_invoice_id,
        'Void invoice ' || v_inv.invoice_number, jsonb_build_array(
          jsonb_build_object('account','sales','debit',v_inv.total_amount - v_inv.tax_amount),
          jsonb_build_object('account','vat_out','debit',v_inv.tax_amount),
          jsonb_build_object('account','receivable','credit',v_inv.total_amount)));
      if v_inv.credit_amount > 0 then
        perform create_journal(v_inv.branch_id, current_date, 'adjustment', 'sales_invoice_void', p_invoice_id,
          'Reversal kredit retur ' || v_inv.invoice_number, jsonb_build_array(
            jsonb_build_object('account','receivable','debit',v_inv.credit_amount),
            jsonb_build_object('account','customer_credit','credit',v_inv.credit_amount)));
      end if;
    end if;
    perform restore_customer_credit(p_invoice_id);
    if v_cogs > 0 then
      perform create_journal(v_inv.branch_id, current_date, 'adjustment', 'sales_invoice_void', p_invoice_id,
        'Reversal HPP ' || v_inv.invoice_number, jsonb_build_array(
          jsonb_build_object('account','inventory','debit',round(v_cogs,2)),
          jsonb_build_object('account','cogs','credit',round(v_cogs,2))));
    end if;
  end if;
  update sales_invoices set status = 'void',
    note = concat_ws(' | ', note, 'VOID: ' || coalesce(p_reason,''))
  where id = p_invoice_id;
  if v_inv.delivery_order_id is not null then
    update delivery_orders set status = 'void' where id = v_inv.delivery_order_id;
  end if;
end $$;

create or replace function verify_payment_in(p_payment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_payment payments_in%rowtype; v_alloc record; v_inv sales_invoices%rowtype;
  v_total_alloc numeric; v_debit_account text;
begin
  if my_role() not in ('finance','admin','owner') then raise exception 'Hanya finance/admin yang bisa verifikasi pembayaran'; end if;
  select * into v_payment from payments_in where id = p_payment_id for update;
  if not found then raise exception 'Pembayaran tidak ditemukan'; end if;
  if v_payment.status <> 'pending_verification' then raise exception 'Pembayaran sudah diproses: %', v_payment.status; end if;
  select coalesce(sum(amount),0) into v_total_alloc from payment_in_allocations where payment_id = p_payment_id;
  if v_total_alloc <> v_payment.amount then
    raise exception 'Alokasi % tidak sama dengan nominal pembayaran %', v_total_alloc, v_payment.amount; end if;
  for v_alloc in select * from payment_in_allocations where payment_id = p_payment_id loop
    select * into v_inv from sales_invoices where id = v_alloc.sales_invoice_id for update;
    if v_inv.customer_id <> v_payment.customer_id then
      raise exception 'Invoice % bukan milik toko yang membayar', v_inv.invoice_number; end if;
    if v_alloc.amount > (v_inv.total_amount - v_inv.paid_amount - v_inv.return_amount
        - v_inv.deduction_amount - v_inv.credit_amount) then
      raise exception 'Alokasi melebihi sisa tagihan invoice %', v_inv.invoice_number; end if;
    update sales_invoices set paid_amount = paid_amount + v_alloc.amount where id = v_alloc.sales_invoice_id;
  end loop;
  update payments_in set status = 'verified', verified_by = auth.uid(), verified_at = now() where id = p_payment_id;
  v_debit_account := case v_payment.method when 'transfer' then 'bank'
    when 'giro' then 'giro_receivable' else 'cash' end;
  perform create_journal(v_payment.branch_id, v_payment.payment_date, 'payment_in', 'payments_in', p_payment_id,
    'Penerimaan pembayaran ' || v_payment.payment_number, jsonb_build_array(
      jsonb_build_object('account',v_debit_account,'debit',v_payment.amount),
      jsonb_build_object('account','receivable','credit',v_payment.amount)));
end $$;

create or replace function create_invoice_exchange(
  p_branch_id uuid, p_customer_id uuid, p_scheduled_payment_date date,
  p_invoice_ids uuid[], p_receipt_number text default null, p_received_by_name text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_exchange_id uuid; v_invoice record; v_total numeric := 0; v_id uuid; v_remaining numeric;
begin
  if my_role() not in ('admin','finance','owner') then raise exception 'Hanya admin/finance yang bisa buat paket tukar faktur'; end if;
  if p_invoice_ids is null or array_length(p_invoice_ids,1) is null then
    raise exception 'Minimal harus ada 1 invoice dalam paket tukar faktur'; end if;
  foreach v_id in array p_invoice_ids loop
    select * into v_invoice from sales_invoices where id = v_id for update;
    if not found then raise exception 'Invoice % tidak ditemukan', v_id; end if;
    if v_invoice.status <> 'posted' then raise exception 'Invoice % belum posted', v_invoice.invoice_number; end if;
    if v_invoice.customer_id <> p_customer_id then raise exception 'Invoice % bukan milik toko ini', v_invoice.invoice_number; end if;
    if v_invoice.branch_id <> p_branch_id then raise exception 'Invoice % bukan milik cabang ini', v_invoice.invoice_number; end if;
    if exists (select 1 from invoice_exchange_items i join invoice_exchanges e on e.id = i.invoice_exchange_id
      where i.sales_invoice_id = v_id and e.status in ('awaiting_transfer','overdue_followup')) then
      raise exception 'Invoice % sudah ada di paket aktif lain', v_invoice.invoice_number; end if;
    v_remaining := v_invoice.total_amount - v_invoice.paid_amount - v_invoice.return_amount
      - v_invoice.deduction_amount - v_invoice.credit_amount;
    if v_remaining <= 0 then raise exception 'Invoice % sudah tidak memiliki sisa tagihan', v_invoice.invoice_number; end if;
    v_total := v_total + v_remaining;
  end loop;
  insert into invoice_exchanges (branch_id, customer_id, submitted_by, receipt_number, received_by_name, scheduled_payment_date, promised_amount, status)
  values (p_branch_id, p_customer_id, auth.uid(), p_receipt_number, p_received_by_name,
    p_scheduled_payment_date, v_total, 'awaiting_transfer') returning id into v_exchange_id;
  foreach v_id in array p_invoice_ids loop
    select * into v_invoice from sales_invoices where id = v_id;
    v_remaining := v_invoice.total_amount - v_invoice.paid_amount - v_invoice.return_amount
      - v_invoice.deduction_amount - v_invoice.credit_amount;
    insert into invoice_exchange_items (invoice_exchange_id, sales_invoice_id, amount)
    values (v_exchange_id, v_id, v_remaining);
    update sales_invoices set white_copy_status = 'attached_to_exchange' where id = v_id;
    insert into white_copy_movements (sales_invoice_id, from_status, to_status, moved_by, note)
    values (v_id, v_invoice.white_copy_status, 'attached_to_exchange', auth.uid(), 'Masuk paket tukar faktur');
  end loop;
  return v_exchange_id;
end $$;

create or replace function record_market_deduction(
  p_exchange_id uuid, p_payment_id uuid, p_amount numeric,
  p_proof_type proof_type, p_proof_date date,
  p_proof_reference text, p_proof_file_path text, p_allocations jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_deduction_id uuid; v_exchange invoice_exchanges%rowtype; v_item jsonb;
  v_total_alloc numeric := 0; v_invoice_id uuid; v_alloc_amount numeric; v_inv sales_invoices%rowtype;
begin
  if my_role() not in ('finance','admin','owner') then raise exception 'Hanya finance/admin yang bisa catat potongan market'; end if;
  if p_amount <= 0 then raise exception 'Nominal potongan harus lebih dari 0'; end if;
  if p_proof_reference is null and p_proof_file_path is null then
    raise exception 'Potongan wajib ada bukti: nomor/referensi atau file'; end if;
  if p_allocations is null or jsonb_array_length(p_allocations) = 0 then raise exception 'Alokasi potongan wajib diisi'; end if;
  select * into v_exchange from invoice_exchanges where id = p_exchange_id;
  if not found then raise exception 'Paket tukar faktur tidak ditemukan'; end if;
  for v_item in select * from jsonb_array_elements(p_allocations) loop
    v_invoice_id := (v_item->>'sales_invoice_id')::uuid;
    v_alloc_amount := (v_item->>'amount')::numeric;
    if v_alloc_amount is null or v_alloc_amount <= 0 then raise exception 'Nominal alokasi harus lebih dari 0'; end if;
    if not exists (select 1 from invoice_exchange_items
      where invoice_exchange_id = p_exchange_id and sales_invoice_id = v_invoice_id) then
      raise exception 'Invoice % tidak termasuk dalam paket ini', v_invoice_id; end if;
    select * into v_inv from sales_invoices where id = v_invoice_id for update;
    if v_alloc_amount > (v_inv.total_amount - v_inv.paid_amount - v_inv.return_amount
        - v_inv.deduction_amount - v_inv.credit_amount) then
      raise exception 'Potongan melebihi sisa tagihan invoice %', v_inv.invoice_number; end if;
    v_total_alloc := v_total_alloc + v_alloc_amount;
  end loop;
  if v_total_alloc <> p_amount then
    raise exception 'Alokasi potongan % tidak sama dengan bukti %', v_total_alloc, p_amount; end if;
  insert into market_deductions (invoice_exchange_id, payment_id, deduction_amount, proof_type, proof_date, proof_reference, proof_file_path, created_by)
  values (p_exchange_id, p_payment_id, p_amount, p_proof_type, p_proof_date,
    p_proof_reference, p_proof_file_path, auth.uid()) returning id into v_deduction_id;
  for v_item in select * from jsonb_array_elements(p_allocations) loop
    v_invoice_id := (v_item->>'sales_invoice_id')::uuid;
    v_alloc_amount := (v_item->>'amount')::numeric;
    insert into market_deduction_allocations (market_deduction_id, sales_invoice_id, amount)
    values (v_deduction_id, v_invoice_id, v_alloc_amount);
    update sales_invoices set deduction_amount = deduction_amount + v_alloc_amount where id = v_invoice_id;
  end loop;
  perform create_journal(v_exchange.branch_id, p_proof_date, 'market_deduction', 'market_deductions', v_deduction_id,
    'Potongan market bukti ' || coalesce(p_proof_reference,''), jsonb_build_array(
      jsonb_build_object('account','market_deduction','debit',p_amount),
      jsonb_build_object('account','receivable','credit',p_amount)));
  return v_deduction_id;
end $$;

create or replace function post_purchase_invoice(
  p_branch_id uuid, p_warehouse_id uuid, p_supplier_id uuid,
  p_invoice_number text, p_invoice_date date, p_items jsonb, p_note text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_supplier suppliers%rowtype; v_settings company_settings%rowtype; v_invoice_id uuid;
  v_item jsonb; v_product record; v_bal stock_balances%rowtype;
  v_qty numeric; v_price numeric; v_disc numeric; v_line_net numeric; v_line_inventory numeric;
  v_subtotal numeric := 0; v_taxable numeric := 0; v_tax numeric := 0; v_total numeric := 0;
  v_inventory_value numeric := 0; v_new_avg numeric;
begin
  if my_role() not in ('admin','finance','owner','warehouse') then raise exception 'Tidak punya hak input pembelian'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Item pembelian wajib diisi'; end if;
  select * into v_supplier from suppliers where id = p_supplier_id;
  if not found then raise exception 'Supplier tidak ditemukan'; end if;
  select * into v_settings from company_settings where id = 1;
  insert into purchase_invoices (branch_id, supplier_id, warehouse_id, invoice_number, invoice_date, due_date, tax_rate, status, note, created_by)
  values (p_branch_id, p_supplier_id, p_warehouse_id, p_invoice_number, p_invoice_date,
    p_invoice_date + coalesce(v_supplier.payment_term_days,0),
    coalesce(v_settings.vat_rate,0), 'posted', p_note, auth.uid()) returning id into v_invoice_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::numeric; v_price := (v_item->>'price')::numeric;
    v_disc := coalesce((v_item->>'discount_amount')::numeric,0);
    if v_qty is null or v_qty <= 0 or v_price is null or v_price < 0 or v_disc < 0 or v_disc > v_qty * v_price then
      raise exception 'Qty, harga beli, atau diskon tidak valid'; end if;
    select * into v_product from products where id = (v_item->>'product_id')::uuid;
    if not found then raise exception 'Produk tidak ditemukan'; end if;
    insert into purchase_invoice_items (purchase_invoice_id, product_id, qty, price, discount_amount)
    values (v_invoice_id, v_product.id, v_qty, v_price, v_disc);
    v_line_net := (v_qty * v_price) - v_disc;
    v_subtotal := v_subtotal + v_line_net;
    if v_product.is_taxable then v_taxable := v_taxable + v_line_net; end if;
    if coalesce(v_settings.price_includes_tax,false) and v_product.is_taxable then
      v_line_inventory := v_line_net / (1 + coalesce(v_settings.vat_rate,0)/100.0);
    else v_line_inventory := v_line_net; end if;
    insert into stock_balances (warehouse_id, product_id, condition)
    values (p_warehouse_id, v_product.id, 'sellable')
    on conflict (warehouse_id, product_id, condition) do nothing;
    select * into v_bal from stock_balances
    where warehouse_id = p_warehouse_id and product_id = v_product.id and condition = 'sellable' for update;
    if (v_bal.qty_on_hand + v_qty) > 0 then
      v_new_avg := ((v_bal.qty_on_hand * v_bal.avg_cost) + v_line_inventory) / (v_bal.qty_on_hand + v_qty);
    else v_new_avg := v_line_inventory / v_qty; end if;
    update stock_balances set qty_on_hand = qty_on_hand + v_qty,
      avg_cost = round(v_new_avg,2), updated_at = now()
    where warehouse_id = p_warehouse_id and product_id = v_product.id and condition = 'sellable';
    insert into stock_movements (warehouse_id, product_id, condition, movement_type, qty, reference_type, reference_id, note, created_by)
    values (p_warehouse_id, v_product.id, 'sellable', 'purchase_in', v_qty,
      'purchase_invoice', v_invoice_id, 'Pembelian ' || p_invoice_number, auth.uid());
    update products set purchase_price = v_price where id = v_product.id;
  end loop;
  if coalesce(v_settings.price_includes_tax,false) then
    v_tax := round(v_taxable - (v_taxable / (1 + coalesce(v_settings.vat_rate,0)/100.0)),2); v_total := v_subtotal;
  else
    v_tax := round(v_taxable * (coalesce(v_settings.vat_rate,0)/100.0),2); v_total := v_subtotal + v_tax;
  end if;
  v_inventory_value := round(v_total - v_tax, 2);
  update purchase_invoices set subtotal_amount = v_subtotal, tax_amount = v_tax, total_amount = v_total where id = v_invoice_id;
  perform create_journal(p_branch_id, p_invoice_date, 'purchase_invoice', 'purchase_invoice', v_invoice_id,
    'Pembelian ' || p_invoice_number, jsonb_build_array(
      jsonb_build_object('account','inventory','debit',v_inventory_value),
      jsonb_build_object('account','vat_in','debit',v_tax),
      jsonb_build_object('account','payable','credit',v_total)));
  return jsonb_build_object('purchase_invoice_id', v_invoice_id, 'total_amount', v_total);
end $$;

create or replace function post_payment_out(
  p_branch_id uuid, p_supplier_id uuid, p_payment_number text,
  p_payment_date date, p_method payment_method, p_amount numeric, p_allocations jsonb,
  p_bank_name text default null, p_reference_number text default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_payment_id uuid; v_item jsonb; v_total_alloc numeric := 0;
  v_inv purchase_invoices%rowtype; v_invoice_id uuid; v_alloc_amount numeric; v_credit_account text;
begin
  if my_role() not in ('finance','admin','owner') then raise exception 'Hanya finance/admin yang bisa bayar supplier'; end if;
  if p_method = 'giro' then raise exception 'Pembayaran supplier pakai giro belum didukung'; end if;
  if p_amount <= 0 then raise exception 'Nominal pembayaran harus lebih dari 0'; end if;
  if p_allocations is null or jsonb_array_length(p_allocations) = 0 then raise exception 'Alokasi pembayaran wajib diisi'; end if;
  for v_item in select * from jsonb_array_elements(p_allocations) loop
    v_invoice_id := (v_item->>'purchase_invoice_id')::uuid;
    v_alloc_amount := (v_item->>'amount')::numeric;
    select * into v_inv from purchase_invoices where id = v_invoice_id for update;
    if not found then raise exception 'Faktur pembelian tidak ditemukan'; end if;
    if v_inv.supplier_id <> p_supplier_id then raise exception 'Faktur % bukan milik supplier ini', v_inv.invoice_number; end if;
    if v_inv.branch_id <> p_branch_id then raise exception 'Faktur % bukan milik cabang ini', v_inv.invoice_number; end if;
    if v_alloc_amount > (v_inv.total_amount - v_inv.paid_amount - v_inv.return_amount) then
      raise exception 'Alokasi melebihi sisa hutang faktur %', v_inv.invoice_number; end if;
    v_total_alloc := v_total_alloc + v_alloc_amount;
  end loop;
  if v_total_alloc <> p_amount then
    raise exception 'Alokasi % tidak sama dengan nominal pembayaran %', v_total_alloc, p_amount; end if;
  insert into payments_out (branch_id, supplier_id, payment_number, payment_date, method, amount, status, bank_name, reference_number, note, created_by)
  values (p_branch_id, p_supplier_id, p_payment_number, p_payment_date, p_method, p_amount,
    'verified', p_bank_name, p_reference_number, p_note, auth.uid()) returning id into v_payment_id;
  for v_item in select * from jsonb_array_elements(p_allocations) loop
    v_invoice_id := (v_item->>'purchase_invoice_id')::uuid;
    v_alloc_amount := (v_item->>'amount')::numeric;
    insert into payment_out_allocations (payment_id, purchase_invoice_id, amount)
    values (v_payment_id, v_invoice_id, v_alloc_amount);
    update purchase_invoices set paid_amount = paid_amount + v_alloc_amount where id = v_invoice_id;
  end loop;
  v_credit_account := case when p_method = 'transfer' then 'bank' else 'cash' end;
  perform create_journal(p_branch_id, p_payment_date, 'payment_out', 'payments_out', v_payment_id,
    'Pembayaran supplier ' || p_payment_number, jsonb_build_array(
      jsonb_build_object('account','payable','debit',p_amount),
      jsonb_build_object('account',v_credit_account,'credit',p_amount)));
  return v_payment_id;
end $$;

create or replace function post_sales_return(
  p_branch_id uuid, p_warehouse_id uuid, p_customer_id uuid,
  p_sales_invoice_id uuid, p_return_number text, p_return_date date,
  p_disposition return_disposition, p_settlement return_settlement,
  p_items jsonb, p_note text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv sales_invoices%rowtype; v_return_id uuid; v_credit_id uuid;
  v_item jsonb; v_product record; v_qty numeric; v_price numeric; v_line_net numeric;
  v_subtotal numeric := 0; v_taxable numeric := 0; v_tax numeric := 0; v_total numeric := 0;
  v_cost numeric; v_cogs_reversal numeric := 0; v_condition stock_condition;
  v_sold_qty numeric; v_returned_qty numeric;
begin
  if my_role() not in ('admin','finance','owner','warehouse') then raise exception 'Tidak punya hak input retur penjualan'; end if;
  if p_settlement = 'cash_refund' then
    raise exception 'Refund tunai tidak dipakai. Tukar guling, atau kredit untuk invoice baru'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Item retur wajib diisi'; end if;
  if p_sales_invoice_id is not null then
    select * into v_inv from sales_invoices where id = p_sales_invoice_id for update;
    if not found then raise exception 'Invoice asal tidak ditemukan'; end if;
    if v_inv.customer_id <> p_customer_id then raise exception 'Invoice asal bukan milik toko ini'; end if;
  end if;
  v_condition := case when p_disposition = 'damaged' then 'damaged'::stock_condition
                      else 'sellable'::stock_condition end;
  insert into sales_returns (branch_id, customer_id, sales_invoice_id, warehouse_id, return_number, return_date, disposition, settlement_type, status, note, created_by)
  values (p_branch_id, p_customer_id, p_sales_invoice_id, p_warehouse_id, p_return_number,
    p_return_date, p_disposition, p_settlement, 'posted', p_note, auth.uid())
  returning id into v_return_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::numeric; v_price := (v_item->>'price')::numeric;
    if v_qty is null or v_qty <= 0 or v_price is null or v_price < 0 then raise exception 'Qty dan harga retur tidak valid'; end if;
    select * into v_product from products where id = (v_item->>'product_id')::uuid;
    if not found then raise exception 'Produk tidak ditemukan'; end if;
    if p_sales_invoice_id is not null then
      select coalesce(sum(qty),0),
             case when sum(qty) > 0 then sum(qty * cost_price) / sum(qty) else 0 end
      into v_sold_qty, v_cost from sales_invoice_items
      where sales_invoice_id = p_sales_invoice_id and product_id = v_product.id;
      select coalesce(sum(sri.qty),0) into v_returned_qty
      from sales_return_items sri join sales_returns sr on sr.id = sri.sales_return_id
      where sr.sales_invoice_id = p_sales_invoice_id and sr.status = 'posted'
        and sri.product_id = v_product.id and sr.id <> v_return_id;
      if v_qty > (v_sold_qty - v_returned_qty) then
        raise exception 'Qty retur % melebihi qty terjual %', v_product.name, v_sold_qty - v_returned_qty; end if;
    else v_cost := 0; end if;
    insert into sales_return_items (sales_return_id, product_id, qty, price)
    values (v_return_id, v_product.id, v_qty, v_price);
    if p_disposition in ('restock','damaged') then
      insert into stock_balances (warehouse_id, product_id, condition, avg_cost)
      values (p_warehouse_id, v_product.id, v_condition, coalesce(v_cost,0))
      on conflict (warehouse_id, product_id, condition) do nothing;
      update stock_balances set qty_on_hand = qty_on_hand + v_qty, updated_at = now()
      where warehouse_id = p_warehouse_id and product_id = v_product.id and condition = v_condition;
      insert into stock_movements (warehouse_id, product_id, condition, movement_type, qty, reference_type, reference_id, note, created_by)
      values (p_warehouse_id, v_product.id, v_condition, 'sales_return_in', v_qty,
        'sales_return', v_return_id, 'Retur penjualan ' || p_return_number, auth.uid());
      v_cogs_reversal := v_cogs_reversal + (v_qty * coalesce(v_cost,0));
    end if;
    v_line_net := v_qty * v_price;
    v_subtotal := v_subtotal + v_line_net;
    if v_product.is_taxable then v_taxable := v_taxable + v_line_net; end if;
  end loop;
  if p_sales_invoice_id is not null and coalesce(v_inv.tax_rate,0) > 0 then
    if coalesce(v_inv.price_includes_tax,false) then
      v_tax := round(v_taxable - (v_taxable / (1 + v_inv.tax_rate/100.0)),2); v_total := v_subtotal;
    else
      v_tax := round(v_taxable * (v_inv.tax_rate/100.0),2); v_total := v_subtotal + v_tax;
    end if;
  else v_total := v_subtotal; end if;
  update sales_returns set total_amount = v_total where id = v_return_id;
  if p_settlement = 'credit_note' then
    insert into customer_credits (branch_id, customer_id, sales_return_id, original_amount, remaining_amount, status)
    values (p_branch_id, p_customer_id, v_return_id, v_total, v_total, 'active')
    returning id into v_credit_id;
    perform create_journal(p_branch_id, p_return_date, 'sales_return', 'sales_return', v_return_id,
      'Retur jadi kredit toko ' || p_return_number, jsonb_build_array(
        jsonb_build_object('account','sales_return','debit',v_total - v_tax),
        jsonb_build_object('account','vat_out','debit',v_tax),
        jsonb_build_object('account','customer_credit','credit',v_total)));
  end if;
  if v_cogs_reversal > 0 and p_disposition in ('restock','damaged') then
    perform create_journal(p_branch_id, p_return_date, 'sales_return', 'sales_return', v_return_id,
      'Reversal HPP retur ' || p_return_number, jsonb_build_array(
        jsonb_build_object('account','inventory','debit',round(v_cogs_reversal,2)),
        jsonb_build_object('account','cogs','credit',round(v_cogs_reversal,2))));
  end if;
  return jsonb_build_object('sales_return_id', v_return_id,
    'customer_credit_id', v_credit_id, 'total_amount', v_total);
end $$;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' loop
    execute format('revoke execute on function %s from public', r.sig);
    execute format('revoke execute on function %s from anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

revoke execute on function create_journal(uuid, date, journal_source, text, uuid, text, jsonb) from authenticated;
revoke execute on function apply_customer_credit(uuid, uuid, numeric) from authenticated;
revoke execute on function restore_customer_credit(uuid) from authenticated;
revoke execute on function mapped_account(text) from authenticated;
revoke execute on function check_branch_consistency() from authenticated;


-- ============================================================
-- PosProz incremental migrations combined for fresh setup
-- ============================================================

-- Migration 20261229000000_sales_invoice_corrections.sql
create table if not exists public.sales_invoice_corrections (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id),
  reviewed_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  action text not null check (action in ('note', 'corrected')),
  note text,
  constraint sales_invoice_corrections_note_required
    check (action <> 'note' or nullif(btrim(note), '') is not null)
);

create index if not exists sales_invoice_corrections_invoice_created_idx
  on public.sales_invoice_corrections (invoice_id, created_at desc);

create index if not exists sales_invoice_corrections_created_idx
  on public.sales_invoice_corrections (created_at desc);

alter table public.sales_invoice_corrections enable row level security;

grant select, insert on public.sales_invoice_corrections to authenticated;

create policy "Accounting and admins can read invoice correction history"
  on public.sales_invoice_corrections
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.is_active
        and profiles.role in ('finance', 'admin', 'owner')
    )
  );

create policy "Accounting and admins can record invoice corrections"
  on public.sales_invoice_corrections
  for insert
  to authenticated
  with check (
    reviewed_by = auth.uid()
    and exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.is_active
        and profiles.role in ('finance', 'admin', 'owner')
    )
  );

create or replace function public.set_sales_invoice_correction_audit_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.reviewed_by := auth.uid();
  new.created_at := now();
  return new;
end;
$$;

create trigger set_sales_invoice_correction_audit_fields
  before insert on public.sales_invoice_corrections
  for each row execute function public.set_sales_invoice_correction_audit_fields();

create or replace function public.prevent_accounting_invoice_mutations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'finance'
  ) then
    raise exception 'Accounting users cannot create or edit sales invoices'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger prevent_accounting_sales_invoice_mutations
  before insert or update or delete on public.sales_invoices
  for each row execute function public.prevent_accounting_invoice_mutations();

create trigger prevent_accounting_sales_invoice_item_mutations
  before insert or update or delete on public.sales_invoice_items
  for each row execute function public.prevent_accounting_invoice_mutations();

-- Migration 20261229000001_accounting_record_payment.sql
drop policy if exists "Accounting and admins can read invoice correction history"
  on public.sales_invoice_corrections;
create policy "Accounting and admins can read invoice correction history"
  on public.sales_invoice_corrections
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.is_active
        and profiles.role::text in ('finance', 'accounting', 'admin', 'owner')
    )
  );

drop policy if exists "Accounting and admins can record invoice corrections"
  on public.sales_invoice_corrections;
create policy "Accounting and admins can record invoice corrections"
  on public.sales_invoice_corrections
  for insert
  to authenticated
  with check (
    reviewed_by = auth.uid()
    and exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.is_active
        and profiles.role::text in ('finance', 'accounting', 'admin', 'owner')
    )
  );

create or replace function public.prevent_accounting_invoice_mutations()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
    and exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.role::text in ('finance', 'accounting')
    )
  then
    raise exception 'Accounting users cannot create or edit sales invoices'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.record_accounting_invoice_payment(
  p_invoice_id uuid,
  p_payment_number text,
  p_payment_date date,
  p_method text,
  p_amount numeric,
  p_reference_number text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_invoice public.sales_invoices%rowtype;
  v_method public.payments_in.method%type;
  v_payment_id uuid;
  v_remaining numeric;
begin
  if not exists (
    select 1
    from public.profiles
    where profiles.id = v_user_id
      and profiles.is_active
      and profiles.role::text in ('finance', 'accounting')
  ) then
    raise exception 'Only active Accounting users can record invoice payments'
      using errcode = '42501';
  end if;

  select *
    into v_invoice
    from public.sales_invoices
    where id = p_invoice_id
    for update;

  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  if v_invoice.sale_type <> 'credit'
    or v_invoice.status not in ('posted', 'completed')
  then
    raise exception 'Only shipped credit invoices can receive payment'
      using errcode = '22023';
  end if;
  if nullif(btrim(p_payment_number), '') is null then
    raise exception 'Payment number is required' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero'
      using errcode = '22023';
  end if;
  if p_method = 'cash' then
    v_method := 'cash';
  elsif p_method = 'transfer' then
    v_method := 'transfer';
  else
    raise exception 'Payment method must be cash or transfer'
      using errcode = '22023';
  end if;

  v_remaining := greatest(
    0,
    coalesce(v_invoice.total_amount, 0)
      - coalesce(v_invoice.paid_amount, 0)
      - coalesce(v_invoice.return_amount, 0)
      - coalesce(v_invoice.deduction_amount, 0)
      - coalesce(v_invoice.credit_amount, 0)
  );
  if p_amount > v_remaining then
    raise exception 'Payment exceeds the invoice outstanding balance'
      using errcode = '22023';
  end if;

  insert into public.payments_in (
    branch_id,
    customer_id,
    payment_number,
    payment_date,
    method,
    amount,
    status,
    received_by,
    verified_by,
    verified_at,
    reference_number,
    note,
    created_by
  ) values (
    v_invoice.branch_id,
    v_invoice.customer_id,
    btrim(p_payment_number),
    p_payment_date,
    v_method,
    p_amount,
    'pending_verification',
    v_user_id,
    null,
    null,
    nullif(btrim(p_reference_number), ''),
    nullif(btrim(p_note), ''),
    v_user_id
  )
  returning id into v_payment_id;

  insert into public.payment_in_allocations (
    payment_id,
    sales_invoice_id,
    amount
  ) values (
    v_payment_id,
    v_invoice.id,
    p_amount
  );

  perform public.verify_payment_in(v_payment_id);
  return v_payment_id;
end;
$$;

revoke all on function public.record_accounting_invoice_payment(
  uuid, text, date, text, numeric, text, text
) from public;
grant execute on function public.record_accounting_invoice_payment(
  uuid, text, date, text, numeric, text, text
) to authenticated;

-- Migration 20261229000002_invoice_print_tracking.sql
alter table public.sales_invoices
  add column if not exists created_by uuid references public.profiles(id);

create or replace function public.set_sales_invoice_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists set_sales_invoice_creator on public.sales_invoices;
create trigger set_sales_invoice_creator
  before insert on public.sales_invoices
  for each row execute function public.set_sales_invoice_creator();

create table if not exists public.sales_invoice_print_records (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id),
  printed_by uuid not null references public.profiles(id),
  printed_at timestamptz not null default now()
);

create index if not exists sales_invoice_print_records_invoice_idx
  on public.sales_invoice_print_records (invoice_id, printed_at desc);

alter table public.sales_invoice_print_records enable row level security;
grant select on public.sales_invoice_print_records to authenticated;

create policy "Admins can view invoice print records"
  on public.sales_invoice_print_records
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.is_active
        and profiles.role::text in ('admin', 'owner')
    )
  );

create or replace function public.record_sales_invoice_print(p_invoice_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_print_id uuid;
begin
  if not exists (
    select 1
    from public.profiles
    where profiles.id = v_user_id
      and profiles.is_active
      and profiles.role::text in ('admin', 'owner')
  ) then
    raise exception 'Only Admin or Owner can print sales invoices'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.sales_invoices
    where id = p_invoice_id
      and status = 'draft'
  ) then
    raise exception 'Only draft sales invoices can be printed'
      using errcode = '22023';
  end if;

  insert into public.sales_invoice_print_records (invoice_id, printed_by)
  values (p_invoice_id, v_user_id)
  returning id into v_print_id;
  return v_print_id;
end;
$$;

revoke all on function public.record_sales_invoice_print(uuid) from public;
grant execute on function public.record_sales_invoice_print(uuid) to authenticated;

-- Migration 20261229000003_purchase_receipt_review.sql
create table if not exists public.purchase_receipt_reviews (
  purchase_invoice_id uuid primary key
    references public.purchase_invoices(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'checked')),
  created_at timestamptz not null default now(),
  checked_by uuid references public.profiles(id),
  checked_at timestamptz,
  constraint purchase_receipt_reviews_checked_fields
    check (
      (status = 'pending' and checked_by is null and checked_at is null)
      or
      (status = 'checked' and checked_by is not null and checked_at is not null)
    )
);

create index if not exists purchase_receipt_reviews_pending_idx
  on public.purchase_receipt_reviews (created_at desc)
  where status = 'pending';

alter table public.purchase_receipt_reviews enable row level security;
grant select on public.purchase_receipt_reviews to authenticated;

create policy "Warehouse and owners can read purchase receipt reviews"
  on public.purchase_receipt_reviews
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.is_active
        and profiles.role::text in ('gudang', 'warehouse', 'owner')
    )
  );

create or replace function public.enqueue_purchase_receipt_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'posted'
    and (tg_op = 'INSERT' or old.status is distinct from new.status)
  then
    insert into public.purchase_receipt_reviews (purchase_invoice_id)
    values (new.id)
    on conflict (purchase_invoice_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists enqueue_purchase_receipt_review
  on public.purchase_invoices;
create trigger enqueue_purchase_receipt_review
  after insert or update of status on public.purchase_invoices
  for each row execute function public.enqueue_purchase_receipt_review();

create or replace function public.complete_purchase_receipt_review(
  p_purchase_invoice_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if not exists (
    select 1
    from public.profiles
    where profiles.id = v_user_id
      and profiles.is_active
      and profiles.role::text in ('gudang', 'warehouse', 'owner')
  ) then
    raise exception 'Only active Warehouse users or Owner can check purchase receipts'
      using errcode = '42501';
  end if;

  update public.purchase_receipt_reviews
  set status = 'checked',
      checked_by = v_user_id,
      checked_at = now()
  where purchase_invoice_id = p_purchase_invoice_id
    and status = 'pending';

  if not found then
    raise exception 'Pending purchase receipt review not found'
      using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.complete_purchase_receipt_review(uuid) from public;
grant execute on function public.complete_purchase_receipt_review(uuid) to authenticated;

-- Migration 20261229000004_owner_invoice_payment_access.sql
create or replace function public.record_accounting_invoice_payment(
  p_invoice_id uuid,
  p_payment_number text,
  p_payment_date date,
  p_method text,
  p_amount numeric,
  p_reference_number text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_invoice public.sales_invoices%rowtype;
  v_method public.payments_in.method%type;
  v_payment_id uuid;
  v_remaining numeric;
begin
  if not exists (
    select 1
    from public.profiles
    where profiles.id = v_user_id
      and profiles.is_active
      and profiles.role::text in ('finance', 'accounting', 'owner')
  ) then
    raise exception 'Only active Accounting users or Owner can record invoice payments'
      using errcode = '42501';
  end if;

  select *
    into v_invoice
    from public.sales_invoices
    where id = p_invoice_id
    for update;

  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  if v_invoice.sale_type <> 'credit'
    or v_invoice.status not in ('posted', 'completed')
  then
    raise exception 'Only shipped credit invoices can receive payment'
      using errcode = '22023';
  end if;
  if nullif(btrim(p_payment_number), '') is null then
    raise exception 'Payment number is required' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero'
      using errcode = '22023';
  end if;
  if p_method = 'cash' then
    v_method := 'cash';
  elsif p_method = 'transfer' then
    v_method := 'transfer';
  else
    raise exception 'Payment method must be cash or transfer'
      using errcode = '22023';
  end if;

  v_remaining := greatest(
    0,
    coalesce(v_invoice.total_amount, 0)
      - coalesce(v_invoice.paid_amount, 0)
      - coalesce(v_invoice.return_amount, 0)
      - coalesce(v_invoice.deduction_amount, 0)
      - coalesce(v_invoice.credit_amount, 0)
  );
  if p_amount > v_remaining then
    raise exception 'Payment exceeds the invoice outstanding balance'
      using errcode = '22023';
  end if;

  insert into public.payments_in (
    branch_id,
    customer_id,
    payment_number,
    payment_date,
    method,
    amount,
    status,
    received_by,
    verified_by,
    verified_at,
    reference_number,
    note,
    created_by
  ) values (
    v_invoice.branch_id,
    v_invoice.customer_id,
    btrim(p_payment_number),
    p_payment_date,
    v_method,
    p_amount,
    'pending_verification',
    v_user_id,
    null,
    null,
    nullif(btrim(p_reference_number), ''),
    nullif(btrim(p_note), ''),
    v_user_id
  )
  returning id into v_payment_id;

  insert into public.payment_in_allocations (
    payment_id,
    sales_invoice_id,
    amount
  ) values (
    v_payment_id,
    v_invoice.id,
    p_amount
  );

  perform public.verify_payment_in(v_payment_id);
  return v_payment_id;
end;
$$;

