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
