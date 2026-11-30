# Saved plans

Issue #24. Builds on the owner's earlier draft (`design-p0-plans-deletion-dnf.md`, kept locally, Phase 2) and the router from #30.

## Problem

A plan lives in one `useState` in `App.jsx`. An athlete can spend twenty minutes on a 100-mile plan (course, weather, aid stations, drop bags) and lose it by reloading. The race page also only sees a plan when the in-memory plan's course name equals the race name, in the same session. That makes planned-against-actual (#23) impossible.

## Decisions

- **Supabase table for signed-in athletes**, localStorage otherwise. This mirrors `storage.js`'s two-backend contract, so local and demo mode keep working without an account. (Owner's choice.)
- **A plan is stored whole**, as the `buildRacePlan` output in a `data jsonb` column, with a few promoted columns for listing and sorting. This is the same pattern as `races`. A plan is only ever read whole, so it isn't normalised.
- **Versioning columns now, versioning later.** `group_id` and `version` are created in the migration, but this work only ever writes version 1. Plan editing (draft §5.3) adds versions without another migration.
- **The race link is explicit and text.** `race_id text references races(id) on delete set null`. Race ids are text (`custom-…`), not UUIDs as the draft assumed. Deleting a race orphans its plan rather than deleting it.
- **Plans get URLs** (#30): `/plan` lists saved plans, `/plan/new` is the form, and `/plan/:planId` shows one plan, which now survives a reload.

## Delivered in two PRs

1. **This one: save and list.**
   - Migration `0003_race_plans.sql`.
   - `src/utils/planStorage.js`.
   - Saving on "Build my plan".
   - The plan list on the Plan tab, with open and delete.
   - The race page still finds a plan by course name, but now among saved plans, so it survives reloads.
2. **Link plans to races** (done: see below).
   - Carry the plan id through "Log this race" (`onLogRace`) into the add-race form, and set `raceId` on save.
   - "Link a plan" on the race page for races logged without one.
   - Replace the name match with the real link.
   - This is what #23 (plan vs race) reads.

## Linking (part 2)

- **From a plan:** "Log this race" opens `/races/new?plan=<id>` with the name, sport, date and distance prefilled from the plan. Saving writes the race first (the plan's `race_id` references it), then links the plan.
- **From a race:** a race with no plan gets "Did you plan this race?", a picker of saved plans that aren't linked to another race, closest race date first. Linked races show the plan's target, the result and the difference, with "Open" and "Unlink".
- **The rules** (`linkPlans` in `planStorage.js`): a race has at most one plan and a plan at most one race, so linking releases the race's previous plan. A link to a deleted race counts as no link; Supabase clears it too (`on delete set null`).
- **The name match is gone.** The race page and the AI analysis read the linked plan only. A course name can repeat year to year, or differ from what the athlete calls the race.
- **The plan list** shows "Raced: <race> in <time>" on a linked plan, opening the race.

## Data model

```sql
create table public.race_plans (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  group_id   uuid not null,
  version    integer not null default 1,
  race_id    text references public.races(id) on delete set null,
  name       text,
  race_date  date,
  sport      text,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, version)
);
```

**Row-level security** mirrors `races`: an athlete reads and writes only their own rows. The write check also requires that a linked `race_id` belongs to the same athlete, so a plan can't be attached to someone else's race.

**In the app**, a saved plan is the plan object plus `id`, `groupId`, `version`, `raceId`, `createdAt`. The id is generated in the browser (`crypto.randomUUID()`), like race ids, so saving needs no round trip before navigating.

**Stays in the browser:** like races, saved plans are not sent to the AI endpoint whole. The prompts already receive only what they need.

## Plan list

The Plan tab opens on "Your plans": one row per plan showing the course name, sport, race date, distance and target time, with open and delete (confirmed). "Plan a race" opens the form. With no saved plans, the page invites the athlete to plan their first race.

## Risks

- **The migration must be run before merging.** Until it is, saving a plan fails for signed-in athletes. The plan still opens from memory and the error is logged, but it won't be there after a reload. The PR says this up front.
- **Size.** A plan carries the simplified course path (up to 1,500 points), so a row can reach roughly 100 KB. That's fine for jsonb at this scale. The list query selects only promoted columns, plus `data` for the target time, so this is worth revisiting if athletes keep hundreds of plans.
- **localStorage quota** (around 5 MB) could fill after about 40 large plans in local mode. Saving fails quietly and the plan still opens. Acceptable for a demo path.
