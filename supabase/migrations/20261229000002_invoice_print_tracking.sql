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
