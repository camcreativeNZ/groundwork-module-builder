-- Groundwork website database: accounts, teams, seats and progress.
-- Paste this whole file into Supabase > SQL Editor > New query, then select Run.
-- It is safe to run again: it only creates what is missing and replaces the rules.

-- ---------- Tables ----------

-- A team is whoever bought seats: one person, or a company.
create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'My team',
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- A licence is one purchase of seats on a plan, renewed yearly by Stripe.
create table if not exists public.licences (
  id                   uuid primary key default gen_random_uuid(),
  team_id              uuid not null references public.teams (id) on delete cascade,
  plan                 text not null check (plan in ('foundations', 'full', 'essentials', 'safe', 'leading', 'small-business', 'educators', 'building')),
  plans                text[],              -- every plan this licence covers (one Stripe subscription can hold several)
  seats                integer not null check (seats > 0),
  status               text not null default 'active' check (status in ('active', 'past_due', 'cancelled')),
  renews_at            timestamptz not null,
  stripe_customer      text,
  stripe_subscription  text unique,
  created_at           timestamptz not null default now()
);

-- Who is in a team. Invited people have an email but no user yet; they are linked when they sign up.
create table if not exists public.members (
  team_id     uuid not null references public.teams (id) on delete cascade,
  email       text not null,
  user_id     uuid references auth.users (id) on delete set null,
  role        text not null default 'learner' check (role in ('admin', 'learner')),
  learner     boolean not null default true,      -- an admin may manage without taking a seat
  invited_at  timestamptz not null default now(),
  primary key (team_id, email)
);
create index if not exists members_user_idx on public.members (user_id);

-- One row per learner per module. Saved by the module player as the learner works.
create table if not exists public.progress (
  user_id       uuid not null references auth.users (id) on delete cascade,
  module_id     text not null,
  status        text not null default 'incomplete' check (status in ('incomplete', 'completed')),
  passed        boolean,
  score         real,                                -- 0 to 1 (the share of quiz questions right)
  score_raw     real,
  score_max     real,
  location      text,
  suspend_data  text,
  completed_at  timestamptz,
  updated_at    timestamptz not null default now(),
  primary key (user_id, module_id)
);

-- Columns added after the first version (safe to run again).
alter table public.progress add column if not exists score_raw real;
alter table public.progress add column if not exists score_max real;
-- Stage 2 (team admin): a name for each person, and removing someone without losing their past progress.
alter table public.members add column if not exists name text;
alter table public.members add column if not exists removed_at timestamptz;

-- ---------- Stage 3: SCORM licences, downloads and the owner ----------

-- A SCORM licence, agreed by quote and switched on by the owner. Lets a team's admins download the packages.
create table if not exists public.scorm_licences (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  starts_on    date not null,
  ends_on      date not null,
  staff_limit  integer not null default 1000 check (staff_limit > 0),
  note         text,
  created_at   timestamptz not null default now()
);
create index if not exists scorm_licences_team_idx on public.scorm_licences (team_id);

-- Every SCORM download: who, what and when.
create table if not exists public.downloads (
  id          bigint generated always as identity primary key,
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid references auth.users (id) on delete set null,
  email       text,
  file        text not null,
  module_id   text,
  at          timestamptz not null default now()
);
create index if not exists downloads_team_idx on public.downloads (team_id, at desc);

-- Who can open the Owner page (Groundwork itself).
create table if not exists public.owners (
  user_id  uuid primary key references auth.users (id) on delete cascade
);

-- Update notices sent to SCORM customers, so the same release isn't sent twice.
create table if not exists public.notices (
  release   text primary key,
  sent_at   timestamptz not null default now(),
  sent_to   integer not null default 0
);

-- ---------- Helpers ----------

-- The best plan the signed-in person can use right now: 'full', 'foundations' or null.
create or replace function public.my_plan()
returns text language sql stable security definer set search_path = public as $$
  select case
    when bool_or(l.plan = 'full') then 'full'
    when bool_or(l.plan = 'foundations') then 'foundations'
  end
  from members m
  join licences l on l.team_id = m.team_id
  where m.user_id = auth.uid() and m.learner and m.removed_at is null
    and l.status in ('active', 'past_due') and l.renews_at > now();
$$;

-- Teams the signed-in person administers (used by the security rules below).
create or replace function public.is_team_admin(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where team_id = t and user_id = auth.uid() and role = 'admin' and removed_at is null);
$$;

create or replace function public.is_team_member(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where team_id = t and user_id = auth.uid() and removed_at is null);
$$;

-- When someone signs up, link any invitations sent to their email.
create or replace function public.link_invites()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update members set user_id = new.id where lower(email) = lower(new.email) and user_id is null;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.link_invites();

-- Someone who already had an account when they were invited: My learning calls this to link the invitation.
create or replace function public.link_my_invites()
returns void language sql volatile security definer set search_path = public as $$
  update members set user_id = auth.uid()
  where lower(email) = lower(auth.jwt() ->> 'email') and user_id is null and removed_at is null and auth.uid() is not null;
$$;

-- ---------- Security rules (row level security) ----------
-- The website's public key can only do what these rules allow.
-- Licences and teams are only created by the server after payment (it uses the secret key).

alter table public.teams    enable row level security;
alter table public.licences enable row level security;
alter table public.members  enable row level security;
alter table public.progress enable row level security;
-- Stage 3 tables are used only by the server (secret key), so no row rules open them to the browser.
alter table public.scorm_licences enable row level security;
alter table public.downloads      enable row level security;
alter table public.owners         enable row level security;
alter table public.notices        enable row level security;

drop policy if exists "members see their team" on public.teams;
create policy "members see their team" on public.teams
  for select using (public.is_team_member(id));

drop policy if exists "members see their licences" on public.licences;
create policy "members see their licences" on public.licences
  for select using (public.is_team_member(team_id));

drop policy if exists "see yourself and, as admin, your team" on public.members;
create policy "see yourself and, as admin, your team" on public.members
  for select using (user_id = auth.uid() or public.is_team_admin(team_id));

drop policy if exists "own progress: read" on public.progress;
create policy "own progress: read" on public.progress
  for select using (user_id = auth.uid());

drop policy if exists "own progress: add" on public.progress;
create policy "own progress: add" on public.progress
  for insert with check (user_id = auth.uid() and public.my_plan() is not null);

drop policy if exists "own progress: update" on public.progress;
create policy "own progress: update" on public.progress
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Team admins can see their learners' progress (for reports in stage 2).
drop policy if exists "admins see team progress" on public.progress;
create policy "admins see team progress" on public.progress
  for select using (exists (
    select 1 from public.members m
    where m.user_id = progress.user_id and public.is_team_admin(m.team_id)
  ));

grant execute on function public.my_plan() to authenticated;
grant execute on function public.link_my_invites() to authenticated;

-- ---------- Table access ----------
-- Newer Supabase projects don't open tables to the website automatically, so say who may use what.
-- The row rules above still decide which rows each person sees.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.teams, public.licences, public.members, public.progress to service_role;
grant select, insert, update, delete on public.scorm_licences, public.downloads, public.owners, public.notices to service_role;
grant select on public.teams, public.licences, public.members to authenticated;
grant select, insert, update on public.progress to authenticated;

-- ---------- Stage 4: several courses per purchase, and one-off purchases ----------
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

-- Stage 5: "Using Claude at work" (all five Claude pathways) can be bought on its own (plan key 'claude').
-- Safe to run more than once.
alter table public.licences drop constraint if exists licences_plan_check;
alter table public.licences add constraint licences_plan_check
  check (plan in ('foundations', 'claude', 'full', 'essentials', 'safe', 'leading', 'small-business', 'educators', 'building'));

-- Stage 6: a school licence for AI for Educators (plan key 'educators-school'). Safe to run more than once.
alter table public.licences drop constraint if exists licences_plan_check;
alter table public.licences add constraint licences_plan_check
  check (plan in ('foundations', 'claude', 'full', 'essentials', 'safe', 'leading', 'small-business', 'educators', 'educators-school', 'building'));
