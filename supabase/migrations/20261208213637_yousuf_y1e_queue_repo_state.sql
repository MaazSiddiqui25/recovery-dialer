-- Y1e: caller_queue gets the repo columns repo_state and admin_note (manual section 6, after M3a).
-- Same rows as Y1c (all active assigned accounts, only confirmed repos hidden).
-- Dropped and recreated (not "create or replace"): new columns are added at the end, and
-- "create or replace" can't be trusted with a.* (see section 11, Y1c).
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
  lp.next_callback_at,
  r.state      as repo_state,   -- null when the account has no repo row
  r.admin_note as admin_note    -- admin's note (the rejection reason when rejected)
from public.accounts a
join public.assignments s
  on s.account_no = a.account_no
 and s.caller_id = auth.uid()
left join last_call    lc on lc.account_no = a.account_no
left join last_promise lp on lp.account_no = a.account_no
left join public.repo_status r on r.account_no = a.account_no
where a.is_active
  and r.state is distinct from 'confirmed';

revoke all on public.caller_queue from anon;
grant select on public.caller_queue to authenticated;