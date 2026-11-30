// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { loadPlans, savePlan, deletePlan, asSavedPlan, sortPlans, linkPlans, PLANS_KEY } from "../utils/planStorage.js";

// No Supabase env in tests, so these exercise the localStorage backend: the
// one local and demo mode use.
const built = (name, raceDate) => ({ course: { name, distanceKm: 30, elevationM: 900, path: [] }, targetClock: "4:36:00", raceDate, sport: "Trail Running" });

beforeEach(() => localStorage.clear());

describe("planStorage (local)", () => {
  it("gives a built plan an identity as version 1, unlinked", () => {
    const p = asSavedPlan(built("Trail du Salève", "2026-11-29"), new Date("2026-11-01T10:00:00Z"));
    expect(p).toMatchObject({ version: 1, raceId: null, createdAt: "2026-11-01T10:00:00.000Z" });
    expect(p.id).toBeTruthy();
    expect(p.groupId).toBe(p.id);
    expect(p.course.name).toBe("Trail du Salève");
  });

  it("saves, reloads and deletes plans one at a time", async () => {
    const a = asSavedPlan(built("A", "2026-05-01"));
    const b = asSavedPlan(built("B", "2026-09-01"));
    expect(await savePlan(a)).toBe(true);
    expect(await savePlan(b)).toBe(true);
    expect((await loadPlans()).map((p) => p.course.name)).toEqual(["B", "A"]);

    // Saving again replaces rather than duplicating.
    await savePlan({ ...a, targetClock: "4:00:00" });
    const reloaded = await loadPlans();
    expect(reloaded).toHaveLength(2);
    expect(reloaded.find((p) => p.id === a.id).targetClock).toBe("4:00:00");

    await deletePlan(a.id);
    expect((await loadPlans()).map((p) => p.id)).toEqual([b.id]);
  });

  it("survives unreadable storage", async () => {
    localStorage.setItem(PLANS_KEY, "{not json");
    expect(await loadPlans()).toEqual([]);
  });

  it("sorts by race date, newest first, with undated plans last", () => {
    const plans = [
      { id: "1", raceDate: "2026-03-01" },
      { id: "2", raceDate: "", createdAt: "2026-11-01" },
      { id: "3", raceDate: "2026-10-01" },
    ];
    expect(sortPlans(plans).map((p) => p.id)).toEqual(["3", "1", "2"]);
  });

  it("links a plan to a race, one plan per race, and unlinks", () => {
    const plans = [{ id: "a", raceId: null }, { id: "b", raceId: "r1" }, { id: "c", raceId: null }];
    // Linking "a" to r1 releases "b", which held r1.
    let r = linkPlans(plans, "a", "r1");
    expect(r.plans.map((p) => p.raceId)).toEqual(["r1", null, null]);
    expect(r.changed.map((p) => p.id)).toEqual(["a", "b"]);
    // Unlinking only touches that plan.
    r = linkPlans(r.plans, "a", null);
    expect(r.plans.map((p) => p.raceId)).toEqual([null, null, null]);
    expect(r.changed.map((p) => p.id)).toEqual(["a"]);
    // Linking what's already linked changes nothing.
    expect(linkPlans(plans, "b", "r1").changed).toEqual([]);
  });
});
