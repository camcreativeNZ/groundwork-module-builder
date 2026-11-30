-- Stage 5: "Using Claude at work" (all five Claude pathways) can be bought on its own (plan key 'claude').
-- Safe to run more than once.
alter table public.licences drop constraint if exists licences_plan_check;
alter table public.licences add constraint licences_plan_check
  check (plan in ('foundations', 'claude', 'full', 'essentials', 'safe', 'leading', 'small-business', 'educators', 'building'));
