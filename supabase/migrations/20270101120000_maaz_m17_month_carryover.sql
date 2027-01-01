-- M17 (Maaz, 2027-01-01): last month's unpaid stays visible after the month changes.
--
-- "Carried over" = the oldest unpaid installment (accounts.next_due_date) is before the 1st of
-- this month (Pakistan time) and something is still owed. It includes older months too.
-- The list at the start of the month comes from the last upload before the 1st
-- (account_snapshots), so progress (recovered = was on that list, not carried over any more)
-- can be counted. It rolls over by itself every month.

-- Account numbers that were unpaid when this month began. A caller gets only the accounts
-- assigned to them now; an admin gets all. security definer: callers can't read account_snapshots.
create function public.month_start_unpaid()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with m as (
    select date_trunc('month', now() at time zone 'Asia/Karachi')::date as first_day
  ),
  last_snap as (
    select max(s.snapshot_date) as d
    from public.account_snapshots s, m
    where s.snapshot_date < m.first_day
  )
  select coalesce(jsonb_agg(s.account_no), '[]'::jsonb)
  from public.account_snapshots s
  join last_snap l on s.snapshot_date = l.d
  cross join m
  where s.is_active
    and s.next_due_date < m.first_day
    and (coalesce(s.arrears, 0) > 0 or coalesce(s.remaining_balance, 0) > 0)
    and (
      public.is_admin()
      or exists (select 1 from public.assignments a
                 where a.account_no = s.account_no and a.caller_id = auth.uid())
    );
$$;

revoke execute on function public.month_start_unpaid() from public, anon;
grant execute on function public.month_start_unpaid() to authenticated;

-- Dashboard: per caller, how much of last month's unpaid is recovered. Admin only
-- (anyone else gets no rows).
create function public.month_progress()
returns table (
  caller_id   uuid,
  name        text,
  total       integer,  -- recovered + left
  recovered   integer,
  left_count  integer,
  left_amount numeric   -- arrears of the customers still carried over
)
language sql
stable
security definer
set search_path = ''
as $$
  with m as (
    select date_trunc('month', now() at time zone 'Asia/Karachi')::date as first_day
  ),
  start_list as (
    select jsonb_array_elements_text(public.month_start_unpaid()) as account_no
  ),
  rows as (
    select
      a.caller_id,
      coalesce(c.next_due_date < m.first_day
               and (coalesce(c.arrears, 0) > 0 or coalesce(c.remaining_balance, 0) > 0), false) as still_due,
      s.account_no is not null as was_due,
      c.arrears
    from public.assignments a
    join public.accounts c on c.account_no = a.account_no
    cross join m
    left join start_list s on s.account_no = c.account_no
    left join public.repo_status r on r.account_no = c.account_no
    where c.is_active
      and r.state is distinct from 'confirmed'
  )
  select
    p.id,
    coalesce(p.full_name, p.username),
    (count(*) filter (where x.still_due or x.was_due))::integer,
    (count(*) filter (where x.was_due and not x.still_due))::integer,
    (count(*) filter (where x.still_due))::integer,
    coalesce(sum(x.arrears) filter (where x.still_due), 0)
  from rows x
  join public.profiles p on p.id = x.caller_id
  where public.is_admin()
  group by p.id, p.full_name, p.username
  having count(*) filter (where x.still_due or x.was_due) > 0
  order by 2;
$$;

revoke execute on function public.month_progress() from public, anon;
grant execute on function public.month_progress() to authenticated;
