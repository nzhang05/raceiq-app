import { useState, useMemo, useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate, Navigate } from "react-router";
import { paths, routeFor } from "./lib/routes.js";
import { useTranslation } from "react-i18next";
import { T, FONT_DISPLAY, FONT_BODY, FONT_MONO, SEED_RACES } from "./constants.js";
import { loadCustomRaces, saveCustomRaces, migrateLocalRaces } from "./utils/storage.js";
import { withBaselines } from "./utils/ratings.js";
import { loadPlans, savePlan, deletePlan, asSavedPlan, sortPlans, linkPlans } from "./utils/planStorage.js";
import { useAuth } from "./context/AuthContext.jsx";
import SignIn from "./components/SignIn.jsx";
import ProfileForm from "./components/ProfileForm.jsx";
import RaceList, { HomeBanner } from "./components/RaceList.jsx";
import AddRaceForm from "./components/AddRaceForm.jsx";
import RaceDebrief from "./components/RaceDebrief.jsx";
import CoachView from "./components/Coach.jsx";
import CompareView from "./components/Compare.jsx";
import RacePlanForm from "./components/RacePlanForm.jsx";
import PlanList from "./components/PlanList.jsx";
import RacePlanView from "./components/RacePlanView.jsx";
import LanguageToggle from "./components/LanguageToggle.jsx";
import { isDemo, resetDemoData, DEMO_MAX_RACES, demoRaceLimitReached } from "./lib/demo.js";
import { SparkIcon, MountainIcon, ListIcon, PlusIcon, UserIcon } from "./components/icons.jsx";
import { Card, Button } from "./components/ui.jsx";

// "Noah Zhang" → "NZ"; "noah@example.com" → "N".
function initials(name) {
  const parts = String(name || "").replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase();
}

const FONT_IMPORT = (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Semi+Condensed:wght@500;600;700&display=swap');

    :root {
      --bg: ${T.bg};
      --bg2: ${T.bg2};
      --paper: ${T.paper};
      --ink: ${T.ink};
      --ink-dim: ${T.inkDim};
      --line: ${T.line};
      --brass: ${T.brass};
      --brass-dim: ${T.brassDim};
      --green: ${T.green};
      --ember: ${T.ember};
    }

    * { box-sizing: border-box; }
    html, body {
      background: ${T.bg};
      color: ${T.paper};
      margin: 0;
      font-family: ${FONT_BODY};
      /* Tabular figures everywhere: finish times, paces and distances line up
         in columns without a monospace face. */
      font-variant-numeric: tabular-nums;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      text-rendering: optimizeLegibility;
    }
    ::selection { background: ${T.brass}; color: #fff; }

    /* One chevron for every dropdown: the browser's own arrow sat flush
       against the right edge and looked different in each browser. */
    select {
      appearance: none;
      -webkit-appearance: none;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%235A6270' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") !important;
      background-repeat: no-repeat !important;
      background-position: right 14px center !important;
      background-size: 12px 8px !important;
      padding-right: 40px !important;
    }
    select::-ms-expand { display: none; }

    .sr-only { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

    @keyframes fadeIn {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    @keyframes slideUp {
      from { opacity: 0; transform: translateY(10px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes fadeInView {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .app-header {
      position: sticky;
      top: 0;
      z-index: 100;
      backdrop-filter: blur(14px) saturate(140%);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      /* T.surface (#FFFFFF) at ~92% — update alongside a theme toggle */
      background: rgba(255, 255, 255, 0.92) !important;
    }

    .view-enter {
      animation: fadeInView 220ms ease backwards; /* not "both": a kept transform would trap position:fixed children (the compare bar) */
    }

    .app-tab:hover { color: ${T.paper} !important; }

    /* Gentle motion only, and none for people who ask for none. */
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation-duration: 1ms !important; animation-delay: 0ms !important; transition-duration: 1ms !important; }
    }

    .race-row {
      transition: box-shadow 180ms ease, border-color 180ms ease, transform 180ms ease;
    }
    .race-row:hover {
      border-color: ${T.brass}55 !important;
      box-shadow: 0 8px 24px rgba(30, 41, 35, 0.08);
      transform: translateY(-1px);
    }
    /* The row's secondary controls appear on hover — and also whenever the
       row holds keyboard focus, and always on touch screens, which have no
       hover to reveal them. */
    .race-row .delete-btn,
    .race-row .select-cb {
      opacity: 0;
      transition: opacity 120ms ease, color 120ms ease;
    }
    .race-row:hover .delete-btn,
    .race-row:focus-within .delete-btn,
    .race-row:hover .select-cb,
    .race-row:focus-within .select-cb,
    .race-row.is-selected .select-cb {
      opacity: 1;
    }
    @media (hover: none) {
      .race-row .delete-btn,
      .race-row .select-cb { opacity: 1; }
    }

    .stat-enter {
      animation: slideUp 300ms ease both;
    }

    button { font-family: inherit; }

    /* Keyboard focus is always visible. Many controls set outline: none inline
       to drop the mouse-click ring, so this needs !important to win; it only
       applies to :focus-visible, so mouse users don't see it. */
    :focus-visible {
      outline: 2px solid ${T.brass} !important;
      outline-offset: 2px;
      border-radius: 4px;
    }
    input:focus-visible, select:focus-visible, textarea:focus-visible {
      outline-offset: 0;
    }

    .visually-hidden {
      position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px;
      overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
    }

    /* The only responsive rules in the app. Layout is otherwise fixed
       gridTemplateColumns in inline styles, which cannot carry a media query —
       so the multi-column blocks that genuinely break below ~900px collapse
       here instead. Keep the selectors in sync with the components that set
       these classNames (RaceDebrief, SeasonForm). */
    .app-tabbar {
      display: none;
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 20;
      grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr);
      height: 64px; padding-bottom: env(safe-area-inset-bottom);
      background: ${T.surface}; border-top: 1px solid ${T.line};
    }
    .app-tabbar button {
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
      background: none; border: none; cursor: pointer; min-height: 44px;
      font-family: ${FONT_BODY}; font-size: 12px;
    }

    /* The course profile is a keyboard slider on the plan page: show its
       focus ring for the keyboard, not after a tap or click. */
    .profile-scrub:focus:not(:focus-visible) { outline: none; }
    /* Leaflet's controls sit at z-index 1000; keep them inside the map so
       they don't draw over the sticky header when the page scrolls. */
    .leaflet-container { isolation: isolate; }
    /* 3D course map (CourseMap3D): the same isolation for MapLibre, and its
       markers: numbered aid stations and the runner. */
    .course3d { isolation: isolate; }
    .course3d-station { width: 22px; height: 22px; border-radius: 50%; background: #FFFFFF; border: 1.5px solid ${T.paper}; color: ${T.paper}; font: 700 12px/19px ${FONT_BODY}; text-align: center; box-sizing: border-box; }
    .course3d-runner { width: 16px; height: 16px; border-radius: 50%; background: ${T.paper}; border: 3px solid #FFFFFF; box-shadow: 0 1px 4px rgba(0,0,0,0.35); box-sizing: content-box; }
    .course3d .maplibregl-ctrl-attrib a { color: ${T.ink}; }

    /* The season card (or the first-race card) rides up over the banner. */
    .home-lift { position: relative; margin-top: -56px; }

    /* Kit builder (RacePlanView): the list and its totals stack on phones,
       and the own-item form's amounts take two columns. */
    @media (max-width: 640px) {
      .kit-grid { grid-template-columns: 1fr !important; }
      .kit-custom-grid { grid-template-columns: 1fr 1fr !important; }
    }

    @media (max-width: 900px) {
      .race-card {
        grid-template-columns: 120px minmax(0, 1fr) 28px !important;
        grid-template-areas: "thumb head chev" "thumb stats chev" "thumb insight chev" !important;
      }
      .race-card .rc-insight { border-left: none !important; border-top: 1px solid ${T.line}; margin: 0 22px 16px !important; padding: 12px 0 0 !important; }
      .pattern-panel { grid-template-columns: auto minmax(0, 1fr) !important; }
      .pattern-panel figure { grid-column: 1 / -1; }
    }
    @media (max-width: 900px) {
      .debrief-head { grid-template-columns: 1fr !important; gap: 22px !important; }
      .debrief-head .debrief-photo { min-height: 180px !important; order: -1; }
      .takeaway-grid,
      .fueling-grid {
        grid-template-columns: 1fr !important;
      }
      .season-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; row-gap: 16px !important; }
      .season-strongest { grid-column: 1 / -1; border-left: none !important; border-top: 1px solid ${T.line}; padding: 14px 0 0 !important; }
    }

    /* Phones (checked at 390px). Fixed inline grids reflow here; selectors
       match classNames in App, RaceList, RaceDebrief, Compare and the forms. */
    @media (max-width: 640px) {
      .app-header-actions { gap: 8px !important; }
      .nutrition-panel { padding: 16px 14px !important; }
      /* The sections move to the bottom tab bar. */
      .app-tabs { display: none !important; }
      .app-header-row { min-height: 56px !important; padding: 0 16px !important; }
      .nav-pill { width: 44px; height: 44px; justify-content: center; padding: 0 !important; }
      .nav-pill .nav-pill-label { display: none; }
      .app-tabbar { display: grid !important; }
      .app-breadcrumb { padding: 0 16px 10px !important; flex-wrap: wrap; }
      .demo-banner { padding: 8px 16px !important; }
      .app-main { padding: 20px 12px 104px !important; }
      .app-main.is-home { padding-top: 0 !important; }

      .home-banner { height: 210px !important; }
      .home-banner-text { padding: 14px 16px 62px !important; }
      .home-banner h1 { font-size: 25px !important; }
      .home-banner-sub { display: none; }
      .home-lift { margin-top: -46px; }
      .season-card { padding: 16px 18px !important; }
      .season-grid { gap: 10px !important; }
      .season-value { font-size: 34px !important; }
      .season-stat > div:first-child { font-size: 12.5px !important; }
      .pattern-panel { grid-template-columns: auto minmax(0, 1fr) !important; padding: 14px 16px !important; gap: 12px !important; align-items: start !important; }
      .race-card {
        grid-template-columns: 80px minmax(0, 1fr) 24px !important;
        grid-template-areas: "thumb head chev" "stats stats stats" "insight insight insight" !important;
      }
      .race-card .rc-thumb { min-height: 0 !important; margin: 14px 0 0 14px; height: 66px; border-radius: 10px; padding: 8px !important; }
      .race-card .rc-head { padding: 14px 10px 0 12px !important; align-self: center; }
      .race-card .rc-head h3 button { font-size: 17px !important; }
      .race-card .rc-chevron { padding-right: 6px !important; }
      .race-card .rc-stats { padding: 12px 16px !important; gap: 8px !important; }
      .race-card .rc-stat-value { font-size: 21px !important; }
      .race-card .rc-stats { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
      .race-card .rc-stats > :nth-child(3) { display: none; }
      .sample-chip { display: none !important; }
      .plan-row { grid-template-columns: 64px minmax(0, 1fr) auto !important; }
      .plan-link-stats { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .plan-link-stats > :nth-child(3) { grid-column: 1 / -1; }
      .plan-row > div:first-child { padding: 8px !important; }
      .plan-row-stats { gap: 8px !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .plan-row-stats > :nth-child(3) { display: none; }
      .plan-row-stats > div > div:last-child { font-size: 18px !important; }
      .race-card .rc-insight { margin: 0 16px 14px !important; }

      .stat-strip { grid-template-columns: 1fr 1fr !important; }
      .stat-strip > :nth-child(odd) { border-left: none !important; }
      .stat-strip > :nth-child(n+3) { border-top: 1px solid ${T.line}; }

      .form-grid-2, .form-grid-3, .form-grid-4 { grid-template-columns: 1fr !important; }
      .page-title { font-size: 30px !important; }
      .debrief-head h1 { font-size: 34px !important; }
      .plan-stats { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .debrief-head p { font-size: 22px !important; }
      .compare-bar { left: 12px !important; right: 12px; bottom: 76px !important; transform: none !important; justify-content: space-between; }
      /* Compare tables keep their columns and scroll sideways inside their own
         box (a focusable region), rather than squeezing figures or pushing the
         page wider than the screen. */
      .compare-table { overflow-x: auto !important; }
      .compare-row { min-width: 500px; }
      .weather-lookup { flex-wrap: wrap; }
      .weather-lookup > button { flex: 1 1 100% !important; }
    }

    /* "What I ate" (AddRaceForm): its two extra fields stack on phones. */
    @media (max-width: 640px) {
      .fuel-items-extra { grid-template-columns: 1fr !important; }
    }

    @media (prefers-reduced-motion: reduce) {
      * { animation-duration: 0.001ms !important; transition-duration: 0.001ms !important; }
    }
  `}</style>
);

// RaceIQ used to ask athletes for their own Anthropic key and keep it in
// localStorage. Claude calls now run server-side (api/claude.js), so any key
// left behind by that flow is a credential sitting in the browser for no
// reason — clear it once, on load.
function purgeLegacyApiKey() {
  try { localStorage.removeItem("raceiq:apikey"); } catch {}
}

export default function RaceIQApp() {
  const { t } = useTranslation();
  const { ready, isConfigured, user, profile, signOut } = useAuth();
  useEffect(purgeLegacyApiKey, []);
  // The page comes from the URL (src/lib/routes.js), so back and forward move
  // through the app and every page can be reloaded or shared.
  const location = useLocation();
  const navigate = useNavigate();
  const route = routeFor(location);
  const view = route.view ?? "list";
  const activeId = route.raceId;
  const coachContextRaceId = route.coachRaceId;

  // React Router changes the page without a real page load, so the window
  // would keep its scroll position: open a race from halfway down the list
  // and its page opened halfway down too. Every new page starts at the top,
  // except the races list, which comes back to where the athlete left it.
  // Layout effect, so the jump happens before paint. The browser's own
  // restoration is off, or it would fight this on back and forward.
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  }, []);
  const listScrollY = useRef(0);
  const pageKey = location.pathname + location.search;
  const prevPage = useRef(pageKey);
  // Tracked while on the list: by the time the next view has rendered, the
  // browser may already have clamped scrollY to the new, shorter page.
  // The guard matters: jumping the next page to the top fires one last scroll
  // event before this listener is removed, which would overwrite the saved
  // position with 0.
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => {
    if (view !== "list") return undefined;
    const onScroll = () => { if (viewRef.current === "list") listScrollY.current = window.scrollY; };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [view]);
  useLayoutEffect(() => {
    if (prevPage.current === pageKey) return;
    window.scrollTo(0, view === "list" ? listScrollY.current : 0);
    prevPage.current = pageKey;
  }, [pageKey, view]);
  const [customRaces, setCustomRaces] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  // Saved plans (docs/design-saved-plans.md), loaded alongside races.
  const [plans, setPlans] = useState([]);
  // The latest list, for saves that fire after a delay (the kit builder's):
  // a stale closure would save an old copy over a newer one.
  const plansRef = useRef(plans);
  plansRef.current = plans;
  const [plansLoaded, setPlansLoaded] = useState(false);
  const [unsavedPlanId, setUnsavedPlanId] = useState(null);
  useEffect(() => {
    if (isConfigured && !user) { setPlans([]); setPlansLoaded(false); return undefined; }
    let cancelled = false;
    loadPlans().then((loadedPlans) => {
      if (cancelled) return;
      setPlans(loadedPlans);
      setPlansLoaded(true);
    });
    return () => { cancelled = true; };
  }, [isConfigured, user?.id]);

  // Load races for the current context. When Supabase is configured, this
  // re-runs on sign-in/out (keyed on user id) and imports any localStorage
  // races into the account once, on first login.
  useEffect(() => {
    if (isConfigured && !user) {
      setCustomRaces([]);
      setLoaded(false);
      return;
    }
    let cancelled = false;
    (async () => {
      if (isConfigured && user) await migrateLocalRaces();
      const races = await loadCustomRaces();
      if (!cancelled) {
        setCustomRaces(races);
        setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [isConfigured, user?.id]);

  useEffect(() => {
    if (!loaded) return;
    saveCustomRaces(customRaces);
  }, [customRaces, loaded]);

  // The sample athlete belongs to local and demo mode only. A signed-in
  // athlete sees their own races — the coach and the cross-race analysis would
  // otherwise treat four strangers' results as theirs — and a new account
  // starts at the first-race empty state instead.
  const allRaces = useMemo(
    // Ultras are judged against the athlete's other ultras, so their verdicts
    // are settled once every race is known.
    () => withBaselines([...customRaces, ...(isConfigured ? [] : SEED_RACES)]).sort((a, b) => new Date(b.date) - new Date(a.date)),
    [customRaces, isConfigured]
  );

  const activeRace = allRaces.find((r) => r.id === activeId);

  // Header identity. A signed-in athlete sees their initials (linking to their
  // profile); everyone else is looking at the sample athlete, and the header
  // says so.
  const signedIn = isConfigured && Boolean(user);
  const athleteName = signedIn ? (profile?.display_name || user.email) : t("nav.sampleAthlete");

  function handleResetDemo() {
    if (!window.confirm(t("demo.resetConfirm"))) return;
    resetDemoData();
    window.location.reload();
  }
  const coachContextRace = coachContextRaceId ? allRaces.find(r => r.id === coachContextRaceId) : null;

  function toggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 3) next.add(id);
      return next;
    });
  }

  const go = (path) => navigate(path);
  const openRace = (id) => go(paths.race(id));
  const openCoach = (raceId = null) => go(paths.coach(raceId));

  function handleSaveRace(race) {
    if (demoRaceLimitReached(customRaces.length)) return; // the form isn't shown at the limit
    const next = [...customRaces, race];
    setCustomRaces(next);
    // Logged from a plan ("Log this race"): link the two. In Supabase the
    // plan's race_id references races(id), so the race row is written first
    // (the save effect would get there too, but not necessarily before this).
    const fromPlan = route.fromPlanId ? plans.find((p) => p.id === route.fromPlanId) : null;
    if (fromPlan) saveCustomRaces(next).then(() => linkPlan(fromPlan.id, race.id));
    // Replace, so back from the new race's page doesn't reopen a blank form.
    navigate(paths.race(race.id), { replace: true });
  }

  /*
    Link a plan to the race it was for (or unlink, with raceId null). A race
    has at most one plan and a plan at most one race, so linking a plan
    releases whichever plan the race had before.
  */
  function linkPlan(planId, raceId) {
    const { plans: next, changed } = linkPlans(plans, planId, raceId);
    setPlans(next);
    changed.forEach(savePlan);
  }

  function handleEditRace(race) {
    setCustomRaces((prev) => prev.map((r) => (r.id === race.id ? race : r)));
    navigate(paths.race(race.id), { replace: true });
  }

  // Every built plan is saved straight away and opened at its own URL. If the
  // save fails (offline, or the migration not yet run), the plan still opens
  // from memory and the page says it won't survive a reload.
  function handlePlanGenerated(plan) {
    const saved = asSavedPlan(plan);
    setPlans((prev) => sortPlans([...prev, saved]));
    setUnsavedPlanId(null);
    savePlan(saved).then((ok) => { if (!ok) setUnsavedPlanId(saved.id); });
    go(paths.planView(saved.id));
  }

  // The kit builder's contents are saved with the plan.
  function handleKitChange(planId, kit) {
    const current = plansRef.current.find((p) => p.id === planId);
    if (!current) return;
    const updated = { ...current, kit };
    plansRef.current = plansRef.current.map((p) => (p.id === planId ? updated : p));
    setPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
    savePlan(updated);
  }

  // "Keep this target" on the plan page: the plan re-solved for the new
  // target (keepWhatIf), with the kit as it stands now.
  function handleKeepTarget(next) {
    const current = plansRef.current.find((p) => p.id === next.id);
    const updated = { ...next, kit: current?.kit ?? next.kit };
    plansRef.current = plansRef.current.map((p) => (p.id === next.id ? updated : p));
    setPlans((prev) => sortPlans(prev.map((p) => (p.id === next.id ? updated : p))));
    savePlan(updated).then((ok) => { if (!ok) setUnsavedPlanId(next.id); });
  }

  function handleDeletePlan(id) {
    setPlans((prev) => prev.filter((p) => p.id !== id));
    deletePlan(id);
  }

  function handleCoachBack() {
    go(coachContextRaceId ? paths.race(coachContextRaceId) : paths.list());
  }

  /*
    A URL can name something this athlete can't see right now: a race that was
    deleted or belongs to someone else, a sample race after signing in, a
    compare link with races missing, or a plan that was deleted. Each goes to
    the nearest page that makes sense rather than rendering an empty one.
    Races and plans load asynchronously, so those checks wait for `loaded` /
    `plansLoaded`.
  */
  const activePlan = route.planId ? plans.find((p) => p.id === route.planId) : null;
  const compareRaces = route.compareIds.map((id) => allRaces.find((r) => r.id === id)).filter(Boolean);
  let redirect = null;
  if (!route.view) redirect = paths.list();
  else if (plansLoaded && view === "plan-view" && !activePlan) redirect = paths.plans();
  else if (loaded && (view === "debrief" || view === "edit") && !activeRace) redirect = paths.list();
  else if (view === "edit" && activeRace && !activeRace.id.startsWith("custom-")) redirect = paths.race(activeRace.id);
  else if (loaded && view === "compare" && compareRaces.length < 2) redirect = paths.list();
  else if (loaded && view === "coach" && coachContextRaceId && !coachContextRace) redirect = paths.coach();

  // Auth gate (only when a backend is configured). While the session resolves
  // we render a neutral background; unauthenticated users get the SignIn screen.
  if (isConfigured && !ready) {
    return <div style={{ minHeight: "100vh", background: T.bg }}>{FONT_IMPORT}</div>;
  }
  if (isConfigured && !user) {
    return <>{FONT_IMPORT}<SignIn /></>;
  }
  if (redirect) return <Navigate to={redirect} replace />;

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.paper, fontFamily: FONT_BODY, padding: "0" }}>
      {FONT_IMPORT}

      <header className="app-header" style={{ borderBottom: `1px solid ${T.line}`, background: T.surface }}>
        <div className="app-header-row" style={{ padding: "0 32px", minHeight: 64, display: "flex", alignItems: "center", gap: 40 }}>
          <button
            type="button"
            onClick={() => go(paths.list())}
            aria-label={t("nav.home")}
            style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontFamily: FONT_BODY, fontSize: 23, fontWeight: 700, letterSpacing: -0.3, color: T.paper, lineHeight: 1 }}
          >
            Race<span style={{ color: T.brass }}>IQ</span>
          </button>

          {/* Top-level sections. The tab underline marks where you are; nested
              views (a race, the compare page) still belong to Races. */}
          <nav aria-label={t("nav.main")} className="app-tabs" style={{ display: "flex", alignSelf: "stretch", gap: 4 }}>
            {[
              { key: "races", label: t("nav.races"), views: ["list", "debrief", "add", "compare"], go: () => go(paths.list()) },
              { key: "plan", label: t("nav.plan"), views: ["plans", "plan", "plan-view"], go: () => go(paths.plans()) },
              ...(signedIn ? [{ key: "profile", label: t("nav.profile"), views: ["profile"], go: () => go(paths.profile()) }] : []),
            ].map((tab) => {
              const active = tab.views.includes(view);
              return (
                <button
                  key={tab.key}
                  type="button"
                  className="app-tab"
                  aria-current={active ? "page" : undefined}
                  onClick={tab.go}
                  style={{ background: "none", border: "none", borderBottom: `3px solid ${active ? T.brass : "transparent"}`, padding: "0 14px", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 15.5, fontWeight: active ? 600 : 500, color: active ? T.paper : T.ink, transition: "color 140ms ease, border-color 140ms ease" }}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="app-header-actions" style={{ display: "flex", alignItems: "center", gap: 12, marginLeft: "auto" }}>
            <LanguageToggle />
            <button
              type="button"
              className="nav-pill"
              aria-current={view === "coach" ? "page" : undefined}
              onClick={() => openCoach(null)}
              aria-label={t("nav.askRaceIQ")}
              style={{ display: "inline-flex", alignItems: "center", gap: 7, fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, padding: "8px 16px", borderRadius: 8, border: `1px solid ${view === "coach" ? T.brass : T.line}`, background: view === "coach" ? `${T.brass}14` : T.surface, color: view === "coach" ? T.brass : T.paper, cursor: "pointer", transition: "all 140ms ease" }}
            >
              <SparkIcon size={15} />
              <span className="nav-pill-label">{t("nav.askRaceIQ")}</span>
            </button>
            {signedIn ? (
              <button
                type="button"
                onClick={() => go(paths.profile())}
                aria-label={t("nav.profileOf", { name: athleteName })}
                title={athleteName}
                style={{ width: 36, height: 36, borderRadius: 999, border: `1px solid ${view === "profile" ? T.brass : T.line}`, background: T.sageTint, color: T.brassDim, fontFamily: FONT_BODY, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
              >
                {initials(athleteName)}
              </button>
            ) : (
              // The sample athlete is a label, not a link to a profile that
              // can't be saved without an account.
              <span className="sample-chip" style={{ fontFamily: FONT_BODY, fontSize: 13, fontWeight: 500, color: T.ink, padding: "7px 12px", borderRadius: 999, background: T.surfaceHi }}>
                {athleteName}
              </span>
            )}
            {signedIn && (
              <button
                type="button"
                onClick={signOut}
                style={{ fontFamily: FONT_BODY, fontSize: 13, fontWeight: 500, padding: 0, border: "none", background: "none", color: T.inkDim, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}
              >
                {t("nav.signOut")}
              </button>
            )}
          </div>
        </div>

        {["debrief", "add", "compare", "plan-view"].includes(view) || (view === "coach" && coachContextRace) ? (
          <nav aria-label={t("nav.breadcrumb")} className="app-breadcrumb" style={{ padding: "10px 32px", borderTop: `1px solid ${T.line}`, display: "flex", alignItems: "center", gap: 7, fontFamily: FONT_BODY, fontSize: 13 }}>
            {/* Plan pages hang off "Your plans"; everything else off Races. */}
            {view !== "plan-view" && (
              <button onClick={() => go(paths.list())} style={{ background: "none", border: "none", padding: 0, color: T.inkDim, cursor: "pointer", fontFamily: "inherit", fontSize: "inherit" }}>
                {t("nav.races")}
              </button>
            )}
            {view === "profile" && <><span style={{ color: T.line }}>/</span><span style={{ color: T.ink }}>{t("nav.profile")}</span></>}
            {(view === "debrief" || view === "add" || view === "coach" || view === "compare" || view === "plan" || view === "plan-view") && (
              <>
                {view !== "plan-view" && <span style={{ color: T.line }}>/</span>}
                {view === "debrief" && activeRace && <span style={{ color: T.ink }}>{activeRace.name}</span>}
                {view === "add" && <span style={{ color: T.ink }}>{t("nav.addRace")}</span>}
                {view === "compare" && <span style={{ color: T.ink }}>{t("nav.compare")}</span>}
                {view === "plan" && <span style={{ color: T.ink }}>{t("nav.planRace")}</span>}
                {view === "plan-view" && (
                  <>
                    <button onClick={() => go(paths.plans())} style={{ background: "none", border: "none", padding: 0, color: T.inkDim, cursor: "pointer", fontFamily: "inherit", fontSize: "inherit" }}>
                      {t("nav.plans")}
                    </button>
                    <span style={{ color: T.line }}>/</span>
                    <span style={{ color: T.ink }}>{activePlan?.course?.name ?? t("nav.racePlan")}</span>
                  </>
                )}
                {view === "coach" && coachContextRace && (
                  <>
                    <button onClick={() => go(paths.race(coachContextRaceId ?? activeId))} style={{ background: "none", border: "none", padding: 0, color: T.inkDim, cursor: "pointer", fontFamily: "inherit", fontSize: "inherit" }}>
                      {coachContextRace.name}
                    </button>
                    <span style={{ color: T.line }}>/</span>
                    <span style={{ color: T.ink }}>{t("nav.askRaceIQ")}</span>
                  </>
                )}
                {view === "coach" && !coachContextRace && <span style={{ color: T.ink }}>{t("nav.askRaceIQ")}</span>}
              </>
            )}
          </nav>
        ) : null}

        {isDemo && (
          <div role="note" className="demo-banner" style={{ borderTop: `1px solid ${T.line}`, padding: "8px 32px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontFamily: FONT_BODY, fontSize: 13, color: T.ink }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 11, fontWeight: 600, letterSpacing: 0.8, color: T.brass, background: `${T.brass}1A`, borderRadius: 999, padding: "2px 8px" }}>{t("demo.badge")}</span>
            <span style={{ flex: "1 1 240px" }}>{t("demo.banner")}</span>
            <button
              type="button"
              onClick={handleResetDemo}
              style={{ background: "none", border: "none", padding: 0, color: T.brass, fontFamily: "inherit", fontSize: "inherit", fontWeight: 600, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}
            >
              {t("demo.reset")}
            </button>
          </div>
        )}
      </header>

      {view === "list" && <HomeBanner />}
      <main key={view} className={`view-enter app-main${view === "list" ? " is-home" : ""}`} style={{ maxWidth: view === "list" ? 1160 : 1040, margin: "0 auto", padding: view === "list" ? "0 32px 80px" : "40px 32px 80px" }}>
        {view === "list" && (
          <RaceList
            races={allRaces}
            onOpen={openRace}
            onAddRace={() => go(paths.add())}
            onPlanRace={() => go(paths.plan())}
            onDelete={(id) => setCustomRaces((prev) => prev.filter((r) => r.id !== id))}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onCompare={() => go(paths.compare(selectedIds))}
            onClearSelection={() => setSelectedIds(new Set())}
          />
        )}
        {view === "compare" && (
          <CompareView
            races={compareRaces}
            onBack={() => go(paths.list())}
            onOpenDebrief={openRace}
            onAskCoach={() => openCoach(null)}
          />
        )}
        {view === "profile" && (
          <ProfileForm onBack={() => go(paths.list())} />
        )}
        {view === "add" && demoRaceLimitReached(customRaces.length) && (
          <Card style={{ padding: "22px 24px", maxWidth: 560 }}>
            <h1 style={{ fontFamily: FONT_DISPLAY, fontSize: 26, fontWeight: 600, margin: "0 0 8px", color: T.paper }}>{t("demo.raceLimitTitle")}</h1>
            <p style={{ fontFamily: FONT_BODY, fontSize: 15, lineHeight: 1.6, color: T.ink, margin: "0 0 16px" }}>{t("demo.raceLimitBody", { count: DEMO_MAX_RACES })}</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Button onClick={() => go(paths.list())}>{t("demo.raceLimitBack")}</Button>
              <Button variant="secondary" onClick={handleResetDemo}>{t("demo.reset")}</Button>
            </div>
          </Card>
        )}
        {view === "add" && !demoRaceLimitReached(customRaces.length) && (
          <AddRaceForm
            // Remount once the plan has loaded, so a link opened directly still prefills.
            key={route.fromPlanId && plans.some((p) => p.id === route.fromPlanId) ? route.fromPlanId : "new"}
            onSave={handleSaveRace}
            onCancel={() => go(route.fromPlanId ? paths.planView(route.fromPlanId) : paths.list())}
            fromPlan={route.fromPlanId ? plans.find((p) => p.id === route.fromPlanId) ?? null : null}
          />
        )}
        {view === "edit" && activeRace && (
          <AddRaceForm initialRace={activeRace} onSave={handleEditRace} onCancel={() => go(paths.race(activeId))} />
        )}
        {view === "debrief" && activeRace && (
          <RaceDebrief
            race={activeRace}
            allRaces={allRaces}
            // The plan this race was run against, by explicit link only: a
            // course name can repeat year to year, or differ from the race's.
            // It also goes to the analysis as planned-vs-actual context.
            plan={plans.find((p) => p.raceId === activeRace.id) ?? null}
            // A link to a race that's since been deleted counts as no link
            // (Supabase clears it too: race_id is "on delete set null").
            plans={plans.map((p) => (p.raceId && !allRaces.some((r) => r.id === p.raceId) ? { ...p, raceId: null } : p))}
            onLinkPlan={linkPlan}
            onUnlinkPlan={(planId) => linkPlan(planId, null)}
            onOpenPlan={(id) => go(paths.planView(id))}
            onBack={() => go(paths.list())}
            onAskCoach={() => openCoach(activeRace.id)}
            onEdit={activeRace.id.startsWith("custom-") ? () => go(paths.edit(activeRace.id)) : undefined}
          />
        )}
        {view === "coach" && (
          <CoachView races={allRaces} contextRace={coachContextRace} onBack={handleCoachBack} />
        )}
        {view === "plans" && (
          <PlanList
            plans={plans}
            loaded={plansLoaded}
            onOpen={(id) => go(paths.planView(id))}
            onNew={() => go(paths.plan())}
            onDelete={handleDeletePlan}
            races={allRaces}
            onOpenRace={openRace}
          />
        )}
        {view === "plan" && (
          <RacePlanForm
            allRaces={allRaces}
            onPlanGenerated={handlePlanGenerated}
            onCancel={() => go(paths.plans())}
          />
        )}
        {view === "plan-view" && activePlan && unsavedPlanId === activePlan.id && (
          <div role="alert" style={{ marginBottom: 20, padding: "12px 16px", borderRadius: 10, background: `${T.ember}12`, border: `1px solid ${T.emberDim}`, color: T.ember, fontFamily: FONT_BODY, fontSize: 14.5, lineHeight: 1.5 }}>
            {t("plans.saveFailed")}
          </div>
        )}
        {view === "plan-view" && activePlan && (
          <RacePlanView
            key={activePlan.id}
            plan={activePlan}
            onKitChange={(kit) => handleKitChange(activePlan.id, kit)}
            onKeepTarget={handleKeepTarget}
            allRaces={allRaces}
            onBack={() => go(paths.plans())}
            onLogRace={() => go(paths.add(activePlan.id))}
            onAskCoach={() => openCoach(null)}
          />
        )}
      </main>

      {/* Phones get the tab bar at the bottom, within thumb reach, as in the
          training apps; the top tabs hide below 640px (see the CSS above). */}
      <nav aria-label={t("nav.main")} className="app-tabbar">
        {[
          { key: "races", label: t("nav.races"), Icon: MountainIcon, views: ["list", "debrief", "compare"], go: () => go(paths.list()) },
          { key: "plan", label: t("nav.plan"), Icon: ListIcon, views: ["plans", "plan", "plan-view"], go: () => go(paths.plans()) },
          { key: "add", label: t("nav.addRace"), Icon: PlusIcon, views: ["add"], go: () => go(paths.add()) },
          ...(signedIn ? [{ key: "profile", label: t("nav.profile"), Icon: UserIcon, views: ["profile"], go: () => go(paths.profile()) }] : []),
        ].map(({ key, label, Icon, views, go }) => {
          const active = views.includes(view);
          return (
            <button key={key} type="button" onClick={go} aria-current={active ? "page" : undefined} style={{ color: active ? T.brass : T.inkDim, fontWeight: active ? 600 : 500 }}>
              <Icon size={22} />
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
