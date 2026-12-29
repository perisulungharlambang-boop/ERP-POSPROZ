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
