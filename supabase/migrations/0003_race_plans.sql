-- RaceIQ — saved race plans
-- See docs/design-saved-plans.md. Safe to re-run.
--
-- A plan is stored whole (the buildRacePlan output) in `data`, with a few
-- promoted columns for listing, like `races`. group_id + version are here for
-- plan editing later; for now every plan is version 1.

create table if not exists public.race_plans (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  group_id   uuid not null,
  version    integer not null default 1,
  -- Race ids are text ('custom-…'). Deleting a race keeps its plan.
  race_id    text references public.races(id) on delete set null,
  name       text,
  race_date  date,
  sport      text,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, version)
);

create index if not exists race_plans_user_id_idx on public.race_plans(user_id);
create index if not exists race_plans_race_id_idx on public.race_plans(race_id);

drop trigger if exists race_plans_touch on public.race_plans;
create trigger race_plans_touch before update on public.race_plans
  for each row execute function public.touch_updated_at();

-- Row-Level Security: an athlete sees and writes only their own plans, and can
-- only link a plan to a race that is also theirs.
alter table public.race_plans enable row level security;

drop policy if exists "own plans" on public.race_plans;
create policy "own plans" on public.race_plans
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      race_id is null
      or exists (select 1 from public.races r where r.id = race_id and r.user_id = auth.uid())
    )
  );
