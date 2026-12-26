-- M14 (Maaz, manual 5.16): instant screens.
-- 1. calls.client_id: a result sent twice (retry after a lost answer) is saved only once.
-- 2. caller_card(): everything the customer card shows, in one request.
-- 3. app_events + app_speed_today(): how fast the app is on each caller's phone.

-- ---------------------------------------------------------------------
-- 1. calls.client_id
-- Made by the phone (crypto.randomUUID()) when the caller taps Save.
-- Old rows and rows from other screens stay null (nulls never clash).
-- ---------------------------------------------------------------------
alter table public.calls add column client_id uuid;
alter table public.calls add constraint calls_client_id_key unique (client_id);

-- ---------------------------------------------------------------------
-- 2. caller_card(account_no)
-- security invoker: row-level security applies as the logged-in user,
-- exactly like the separate reads the card made before. Returns null when
-- the user can't see the account ("Customer not found").
-- ---------------------------------------------------------------------
create function public.caller_card(p_account_no text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_account jsonb;
begin
  select to_jsonb(a) into v_account from public.accounts a where a.account_no = p_account_no;
  if v_account is null then
    return null;
  end if;

  return jsonb_build_object(
    'account', v_account,
    -- added numbers and status changes, newest first (as fetchAccountPhones)
    'phones', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.added_at desc, p.id desc)
      from public.account_phones p where p.account_no = p_account_no), '[]'::jsonb),
    -- all guarantors incl. removed ones (the card shows active ones; history needs old names)
    'guarantors', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.added_at, g.id)
      from public.guarantors g where g.account_no = p_account_no), '[]'::jsonb),
    -- latest 21 calls, newest first: the card shows 20, the 21st means "Show all calls"
    'calls', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.logged_at desc, c.id desc)
      from (select * from public.calls c0
            where c0.account_no = p_account_no
            order by c0.logged_at desc, c0.id desc
            limit 21) c), '[]'::jsonb),
    'corrections', coalesce((
      select jsonb_agg(to_jsonb(k) order by k.corrected_at, k.id)
      from public.call_corrections k where k.account_no = p_account_no), '[]'::jsonb),
    'repo_status', (
      select jsonb_build_object('state', r.state, 'note', r.note, 'admin_note', r.admin_note, 'set_at', r.set_at)
      from public.repo_status r where r.account_no = p_account_no),
    'repo_events', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'event', e.event, 'note', e.note,
                                          'actor_id', e.actor_id, 'created_at', e.created_at)
                       order by e.created_at desc, e.id desc)
      from public.repo_events e where e.account_no = p_account_no), '[]'::jsonb),
    'templates', coalesce((
      select jsonb_object_agg(t.key, t.body)
      from public.message_templates t
      where t.key in ('whatsapp_reminder', 'whatsapp_guarantor')), '{}'::jsonb)
  );
end;
$$;

revoke execute on function public.caller_card(text) from public, anon;
grant execute on function public.caller_card(text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. app_events: speed numbers and problems counted on the phones
-- ---------------------------------------------------------------------
create table public.app_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind        text not null
              check (kind in ('queue_load', 'card_load', 'save', 'timeout', 'auth_expired', 'unsent_retry')),
  ms          integer check (ms is null or ms >= 0),
  detail      text check (detail is null or char_length(detail) <= 200),
  happened_at timestamptz not null default now(), -- when it happened on the phone
  created_at  timestamptz not null default now()  -- when the server got it
);
create index app_events_happened_idx on public.app_events (happened_at);

alter table public.app_events enable row level security;
revoke all on public.app_events from anon, authenticated;
grant select, insert on public.app_events to authenticated;

create policy "users insert own app events" on public.app_events
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "admin reads app events" on public.app_events
  for select to authenticated
  using (public.is_admin());

-- "App speed · today" box on the admin dashboard: one row per user who sent events today
-- (Pakistan time). security invoker: only an admin sees other users' rows.
create function public.app_speed_today()
returns table (
  user_id        uuid,
  name           text,
  queue_ms       integer, -- typical (median) queue load
  card_ms        integer, -- typical (median) card load
  save_ms        integer, -- typical (median) save
  timeouts       integer,
  logins_expired integer,
  unsent_retries integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.user_id,
    coalesce(p.full_name, p.username) as name,
    (percentile_cont(0.5) within group (order by e.ms) filter (where e.kind = 'queue_load'))::integer,
    (percentile_cont(0.5) within group (order by e.ms) filter (where e.kind = 'card_load'))::integer,
    (percentile_cont(0.5) within group (order by e.ms) filter (where e.kind = 'save'))::integer,
    (count(*) filter (where e.kind = 'timeout'))::integer,
    (count(*) filter (where e.kind = 'auth_expired'))::integer,
    (count(*) filter (where e.kind = 'unsent_retry'))::integer
  from public.app_events e
  join public.profiles p on p.id = e.user_id
  where e.happened_at >= (date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi')
  group by e.user_id, p.full_name, p.username
  order by 2;
$$;

revoke execute on function public.app_speed_today() from public, anon;
grant execute on function public.app_speed_today() to authenticated;
