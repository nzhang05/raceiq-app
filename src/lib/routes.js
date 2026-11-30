import { matchPath } from "react-router";

/*
  Every page has a URL, so the browser's back and forward buttons move through
  RaceIQ and any page can be reloaded, bookmarked or shared (issue #30).

  App.jsx still decides what to render from one `view` name, as it did when
  the view lived in React state; the difference is that the view is now read
  from the URL, and every move between pages goes through `paths` below and
  React Router's `navigate`. Keeping one table here means a URL is never
  spelled out by hand anywhere else.

  Order matters: the first pattern that matches wins, so `/races/new` must come
  before `/races/:id`, and `/plan/new` before `/plan/:planId`.
*/
export const ROUTES = [
  { view: "list", pattern: "/" },
  { view: "add", pattern: "/races/new" },
  { view: "edit", pattern: "/races/:raceId/edit" },
  { view: "debrief", pattern: "/races/:raceId" },
  { view: "compare", pattern: "/compare" },
  { view: "plans", pattern: "/plan" },
  { view: "plan", pattern: "/plan/new" },
  { view: "plan-view", pattern: "/plan/:planId" },
  { view: "coach", pattern: "/coach" },
  { view: "profile", pattern: "/profile" },
];

const enc = encodeURIComponent;

export const paths = {
  list: () => "/",
  // `planId`: logging the race a saved plan was for (it links on save).
  add: (planId) => (planId ? `/races/new?plan=${enc(planId)}` : "/races/new"),
  race: (id) => `/races/${enc(id)}`,
  edit: (id) => `/races/${enc(id)}/edit`,
  compare: (ids) => `/compare?ids=${[...ids].map(enc).join(",")}`,
  plans: () => "/plan",
  plan: () => "/plan/new",
  planView: (id) => `/plan/${enc(id)}`,
  coach: (raceId) => (raceId ? `/coach?race=${enc(raceId)}` : "/coach"),
  profile: () => "/profile",
};

/*
  The page a location shows. `view` is null for an unknown path, which App
  sends back to the races list. Query values are decoded here so callers get
  plain race ids.
*/
// matchPath only partly decodes parameters (it turns %2F back into "/" but
// leaves %20 and accents encoded), so finish the job. Ids we build are
// encodeURIComponent'd; a malformed one is passed through as-is.
function decodeParam(value) {
  if (value == null) return null;
  try { return decodeURIComponent(value); } catch { return value; }
}

export function routeFor({ pathname, search = "" }) {
  const params = new URLSearchParams(search);
  for (const { view, pattern } of ROUTES) {
    const m = matchPath({ path: pattern, end: true }, pathname);
    if (!m) continue;
    return {
      view,
      raceId: decodeParam(m.params.raceId),
      planId: decodeParam(m.params.planId),
      compareIds: view === "compare"
        ? (params.get("ids") ?? "").split(",").filter(Boolean).slice(0, 3)
        : [],
      coachRaceId: view === "coach" ? params.get("race") : null,
      fromPlanId: view === "add" ? params.get("plan") : null,
    };
  }
  return { view: null, raceId: null, planId: null, compareIds: [], coachRaceId: null, fromPlanId: null };
}
