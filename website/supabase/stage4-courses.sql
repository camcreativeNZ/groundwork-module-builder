-- Stage 4: every course on sale, several courses in one purchase, and the AI Rollout Toolkit.
-- Safe to run more than once. Also included in schema.sql for new projects.

-- A licence can now cover several plans (one Stripe subscription with one item per course).
alter table public.licences add column if not exists plans text[];
update public.licences set plans = array[plan] where plans is null;
alter table public.licences drop constraint if exists licences_plan_check;
alter table public.licences add constraint licences_plan_check
  check (plan in ('foundations', 'full', 'essentials', 'safe', 'leading', 'small-business', 'educators', 'building'));

-- One-off purchases (the AI Rollout Toolkit). Only our server reads and writes these.
create table if not exists public.purchases (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users (id) on delete set null,
  email           text not null,
  item            text not null check (item in ('toolkit')),
  stripe_session  text unique,
  bought_at       timestamptz not null default now(),
  updates_until   timestamptz
);
alter table public.purchases enable row level security;
grant select, insert, update, delete on public.purchases to service_role;

-- Every plan the signed-in person can use right now, for example {full,building}.
create or replace function public.my_plans()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct p), '{}')
  from members m
  join licences l on l.team_id = m.team_id
  cross join lateral unnest(coalesce(l.plans, array[l.plan])) as p
  where m.user_id = auth.uid() and m.learner and m.removed_at is null
    and l.status in ('active', 'past_due') and l.renews_at > now();
$$;
grant execute on function public.my_plans() to authenticated;

-- The older one-plan helper (used by the progress rules): the best plan the person holds, or null.
create or replace function public.my_plan()
returns text language sql stable security definer set search_path = public as $$
  select case when 'full' = any(x) then 'full' when 'foundations' = any(x) then 'foundations' else x[1] end
  from (select public.my_plans() as x) s;
$$;
