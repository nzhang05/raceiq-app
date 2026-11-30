import { describe, it, expect } from "vitest";
import { paths, routeFor } from "../lib/routes.js";

const at = (url) => {
  const u = new URL(url, "http://x");
  return routeFor({ pathname: u.pathname, search: u.search });
};

describe("routes", () => {
  it("maps every page's URL back to its view", () => {
    expect(at(paths.list()).view).toBe("list");
    expect(at(paths.add()).view).toBe("add");
    expect(at(paths.add("p 1"))).toMatchObject({ view: "add", fromPlanId: "p 1" });
    expect(at(paths.race("r1"))).toMatchObject({ view: "debrief", raceId: "r1" });
    expect(at(paths.edit("custom-1"))).toMatchObject({ view: "edit", raceId: "custom-1" });
    expect(at(paths.plans()).view).toBe("plans");
    expect(at(paths.plan()).view).toBe("plan");
    expect(at(paths.planView("p1"))).toMatchObject({ view: "plan-view", planId: "p1" });
    expect(at(paths.coach()).view).toBe("coach");
    expect(at(paths.coach("r2"))).toMatchObject({ view: "coach", coachRaceId: "r2" });
    expect(at(paths.profile()).view).toBe("profile");
  });

  it("reads /races/new as the add form, not a race called 'new'", () => {
    expect(at("/races/new")).toMatchObject({ view: "add", raceId: null });
  });

  it("reads /plan/new as the plan form, not a plan called 'new'", () => {
    expect(at("/plan/new")).toMatchObject({ view: "plan", planId: null });
  });

  it("round-trips race ids that need encoding", () => {
    const id = "custom-17 été/2";
    expect(at(paths.race(id)).raceId).toBe(id);
    expect(at(paths.compare(new Set(["r1", id]))).compareIds).toEqual(["r1", id]);
  });

  it("keeps at most three races in a compare link", () => {
    expect(at("/compare?ids=a,b,c,d").compareIds).toEqual(["a", "b", "c"]);
    expect(at("/compare").compareIds).toEqual([]);
  });

  it("gives no view for an unknown path, which App sends home", () => {
    expect(at("/nope").view).toBeNull();
    expect(at("/races/r1/whatever").view).toBeNull();
  });
});
