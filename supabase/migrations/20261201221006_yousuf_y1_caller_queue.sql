-- Y1: caller_queue view (manual section 6).
-- One row per account the logged-in caller should work on today.
-- security_invoker = true: the view runs with the caller's own permissions,
-- so the row-level security from M0 still applies (callers only see their accounts).

create or replace view public.caller_queue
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
  -- "today" in Karachi, not UTC (request from Maaz, section 10)
  and (a.arrears > 0
       or a.next_due_date = (now() at time zone 'Asia/Karachi')::date)
  -- hide confirmed repos, and potential repos still waiting for verification
  and (
    r.account_no is null
    or not (
      r.state = 'confirmed'
      or (r.state = 'potential'
          and coalesce(r.verify_by >= (now() at time zone 'Asia/Karachi')::date, false))
    )
  )
order by
  -- callbacks that are due come first, earliest first
  (lp.next_callback_at is not null and lp.next_callback_at <= now()) desc,
  lp.next_callback_at asc nulls last,
  a.arrears desc;

revoke all on public.caller_queue from anon;
grant select on public.caller_queue to authenticated;