-- Stage 6: a school licence for AI for Educators (plan key 'educators-school'). Safe to run more than once.
alter table public.licences drop constraint if exists licences_plan_check;
alter table public.licences add constraint licences_plan_check
  check (plan in ('foundations', 'claude', 'full', 'essentials', 'safe', 'leading', 'small-business', 'educators', 'educators-school', 'building'));
