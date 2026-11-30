import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

export const PLANS_KEY = "raceiq:plans";

/*
  Saved race plans (docs/design-saved-plans.md). Same two backends as races
  (storage.js):

  - Supabase configured  → per-user rows in `race_plans`, isolated by RLS.
  - Not configured       → localStorage.

  A saved plan is the buildRacePlan output plus identity:
    { ...plan, id, groupId, version, raceId, createdAt }
  Unlike races, plans are saved and deleted one at a time: a plan can be
  ~100 KB with its course path, so rewriting every plan on each change (the
  races pattern) would be wasteful.
*/

// Give a freshly built plan its identity. Ids are made in the browser, like
// race ids, so the app can navigate to the plan before the save returns.
export function asSavedPlan(plan, now = new Date()) {
  const id = globalThis.crypto?.randomUUID?.() ?? `plan-${now.getTime()}-${Math.random().toString(36).slice(2)}`;
  return { ...plan, id, groupId: id, version: 1, raceId: null, createdAt: now.toISOString() };
}

/*
  Link a plan to the race it was for, or unlink it (raceId null). A race has
  at most one plan and a plan at most one race, so linking releases whichever
  plan the race had before. Returns the new list and the plans that changed
  (to be saved).
*/
export function linkPlans(plans, planId, raceId) {
  const next = plans.map((p) => {
    if (p.id === planId) return p.raceId === raceId ? p : { ...p, raceId };
    if (raceId && p.raceId === raceId) return { ...p, raceId: null };
    return p;
  });
  return { plans: next, changed: next.filter((p, i) => p !== plans[i]) };
}

// Newest race date first; plans without a date after those with one.
export function sortPlans(plans) {
  return [...plans].sort((a, b) => {
    if (a.raceDate && b.raceDate) return b.raceDate.localeCompare(a.raceDate);
    if (a.raceDate || b.raceDate) return a.raceDate ? -1 : 1;
    return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
  });
}

// --- localStorage ------------------------------------------------------------
function loadLocal() {
  try {
    const raw = localStorage.getItem(PLANS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocal(plans) {
  try {
    localStorage.setItem(PLANS_KEY, JSON.stringify(plans));
    return true;
  } catch {
    return false; // quota or storage unavailable: the plan still works this session
  }
}

// --- Supabase ----------------------------------------------------------------
async function currentUserId() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

function toRow(plan, userId) {
  return {
    id: plan.id,
    user_id: userId,
    group_id: plan.groupId,
    version: plan.version ?? 1,
    race_id: plan.raceId ?? null,
    name: plan.course?.name ?? null,
    race_date: plan.raceDate || null,
    sport: plan.sport ?? null,
    data: plan,
  };
}

// --- public API --------------------------------------------------------------
export async function loadPlans() {
  if (!isSupabaseConfigured) return sortPlans(loadLocal());
  const uid = await currentUserId();
  if (!uid) return [];
  const { data, error } = await supabase
    .from("race_plans")
    .select("data")
    .eq("user_id", uid);
  if (error) {
    console.error("loadPlans:", error.message);
    return [];
  }
  return sortPlans(data.map((row) => row.data));
}

// Resolves true when the plan is stored, false when it could only be kept in
// memory (no session, quota, network, or the migration not yet run).
export async function savePlan(plan) {
  if (!isSupabaseConfigured) {
    const others = loadLocal().filter((p) => p.id !== plan.id);
    return saveLocal([...others, plan]);
  }
  const uid = await currentUserId();
  if (!uid) return false;
  const { error } = await supabase.from("race_plans").upsert(toRow(plan, uid));
  if (error) {
    console.error("savePlan:", error.message);
    return false;
  }
  return true;
}

export async function deletePlan(id) {
  if (!isSupabaseConfigured) return saveLocal(loadLocal().filter((p) => p.id !== id));
  const { error } = await supabase.from("race_plans").delete().eq("id", id);
  if (error) {
    console.error("deletePlan:", error.message);
    return false;
  }
  return true;
}
