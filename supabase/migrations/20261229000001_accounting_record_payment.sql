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
