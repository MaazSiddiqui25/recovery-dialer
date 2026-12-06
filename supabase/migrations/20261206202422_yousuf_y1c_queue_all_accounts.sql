-- Y1c: caller_queue shows ALL active accounts assigned to the caller (manual section 6, changed 2026-12-07).
-- Removed: the "behind or due today" filter and the ORDER BY.
-- Grouping, tabs and order are done in the app with src/shared/lib/dueDates.ts,
-- so the due-today rule lives in one place only.
-- Dropped and recreated (not "create or replace") because M2f added accounts.first_installment_due,
-- which changes the column order of a.*.
-- security_invoker = true: row-level security from M0 still applies.

drop view if exists public.caller_queue;

create view public.caller_queue
with (security_invoker = true) as

with last_call as (
  -- most recent call of any kind per account
  select distinct on (c.account_no)
         c.account_no,
         c.outcome   as last_outcome,
         c.logged_at as last_call_at
  from public.calls c
  order by c.account_no, c.logged_at desc, c.id desc
),
last_promise as (
  -- section 6: latest 'promised' call per account = next callback
  select distinct on (c.account_no)
         c.account_no,
         c.promised_at as next_callback_at
  from public.calls c
  where c.outcome = 'promised' and c.promised_at is not null
  order by c.account_no, c.logged_at desc, c.id desc
)
select
  a.*,
  lc.last_outcome,
  lc.last_call_at,
  lp.next_callback_at
from public.accounts a
join public.assignments s
  on s.account_no = a.account_no
 and s.caller_id = auth.uid()
left join last_call    lc on lc.account_no = a.account_no
left join last_promise lp on lp.account_no = a.account_no
left join public.repo_status r on r.account_no = a.account_no
where a.is_active
  -- hide confirmed repos, and potential repos still waiting for verification
  and (
    r.account_no is null
    or not (
      r.state = 'confirmed'
      or (r.state = 'potential'
          and coalesce(r.verify_by >= (now() at time zone 'Asia/Karachi')::date, false))
    )
  );

revoke all on public.caller_queue from anon;
grant select on public.caller_queue to authenticated;