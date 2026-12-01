import { withGap } from "./utils/pace.js";
import { deriveVerdict, deriveHeadline, baselineFades } from "./utils/ratings.js";

/* ---------------------------------------------------------
   Design tokens — "training app" (v4)
   Cool grey ground, white cards, near-black ink and one green
   accent, in the family of the training apps endurance athletes
   already use. See docs/design-visual-identity.md. Token *names*
   are unchanged since v1 so every view re-skins for free.
     bg        app background (cool grey)
     bg2       quiet inset surface (inputs, upload wells)
     surface   card / panel base (white)
     surfaceHi hover + elevated state
     line      hairline dividers
     paper     primary text          ink  secondary   inkDim  captions
     brass     THE accent (green) — CTAs, links, active states
     sage      quiet fill (inactive bars, tracks) — never text
     sageTint  tinted panel / icon tile background
     green     strength   ember  limiter   neutral  "mixed"
     fuel      the plan's nutrition panel (amber, so it stands out
               from the greens; owner, 1 December 2026)

   CONTRAST RULE: every token used as *text* clears WCAG AA 4.5:1
   on bg, surface, surfaceHi and sageTint, and on its own 10% tint
   (pills). Audit, Nov 2026 (worst case):
     paper 15.7 · ink 8.1 · inkDim 5.2 · brass 5.2 · ember 5.6
     · neutral 6.4 · temp 5.5. White text on brass is 6.1:1.
   Re-run the audit if you touch these values, and run axe-core
   on every view.

   `brass` and `green` are deliberately the SAME green: the brand
   and the "strength" verdict are one idea. "mixed" therefore uses
   `neutral`, not the brand colour. --------- */

/* Two palettes sharing identical token *names* so components read `T`
   without caring about mode. `T` is the active theme; the app ships light
   only. "paper" = primary text, "bg" = app background in both. */

const LIGHT = {
  bg: "#F1F2F4",        // cool grey ground
  bg2: "#F7F8FA",       // quiet inset (inputs, wells)
  surface: "#FFFFFF",   // white cards
  surfaceHi: "#EBEDF0", // hover / elevated
  paper: "#111418",     // primary text — near black
  ink: "#3F4652",       // secondary text
  inkDim: "#5A6270",    // captions
  line: "#E2E4E8",      // hairline
  brass: "#0C7050",     // green — the accent
  brassDim: "#09553D",  // darker green for borders / pressed states
  sage: "#C9D1CC",      // quiet fill — bars and tracks only
  sageTint: "#E8F2EC",  // tinted panel / icon tile
  green: "#0C7050",     // strength — same as the accent, by design
  greenDim: "#CFE3D8",  // pale green, borders/tints only (never text)
  ember: "#B42318",     // limiter / warning
  emberDim: "#F4D3CF",  // pale red, borders/tints only (never text)
  neutral: "#4B5563",   // "mixed" verdict
  temp: "#1F5FA8",      // temperature series
  fuel: "#8A5A00",      // nutrition panel heading (amber) — 5.4:1 on fuelTint
  fuelTint: "#FBF0DC",  // nutrition panel ground
  fuelLine: "#E6C88E",  // nutrition panel border
};

const DARK = {
  bg: "#121814",
  bg2: "#18201B",
  surface: "#1A221D",
  surfaceHi: "#222C26",
  paper: "#EEF1EA",
  ink: "#BAC4BC",
  inkDim: "#9AA59D",
  line: "#2A352E",
  brass: "#5FC39A",
  brassDim: "#1D5A43",
  sage: "#6F866F",
  sageTint: "#1F2A22",
  green: "#5FC39A",
  greenDim: "#1E3A2D",
  ember: "#F08A7A",
  emberDim: "#3A211D",
  neutral: "#A9B3AB",
  temp: "#86C2D6",
  fuel: "#E2B566",
  fuelTint: "#26211A",
  fuelLine: "#4A3D24",
};

export const THEMES = { light: LIGHT, dark: DARK };

// Active theme. Flip to THEMES.dark (or wire a toggle) for dark mode.
export const T = LIGHT;

/* ---------------------------------------------------------
   Course-visualisation scales (map + elevation profile)

   Two different colour *jobs*, so two different structures:

   - SEGMENT_COLORS is CATEGORICAL. The job is telling one
     segment from the next on the map and profile. It used to
     be a one-hue teal ramp, but neighbouring segments got
     neighbouring shades and testers couldn't tell them apart
     (UI feedback, 1 December 2026). Four hues — violet, aqua,
     amber, pink — none of them the profile's blue (descent),
     red/orange (climb) or grey (flat). They repeat in this
     fixed order on a course with more segments, so two
     neighbours never share a colour; the S-number labels and
     the numbered station markers carry identity beyond that.
     Aqua and pink are close for deuteranopes, so they're never
     adjacent, including across the wrap (pink → violet).
     Validated with the dataviz validator on #FFFFFF and
     #1A221D: adjacent CVD ΔE ≥ 11, normal ≥ 20 (wrap pair
     included). On white, aqua, amber and pink are under 3:1,
     relieved by the S labels and the route's light casing.
   - GRADE_SCALE is DIVERGING. Gradient has a natural zero, so
     it takes two hues either side of a neutral grey midpoint:
     cool/blue for descent, warm/red for climb. Near the
     midpoint hue carries the sign; at the extremes lightness
     does. Never a rainbow.

   The grade scale was validated (not eyeballed) against the
   surfaces it renders on — white cards in light mode, #161C23
   in dark: each diverging arm is monotone outward from the
   midpoint with every step ≥ 2:1.
   Re-run the dataviz validator if you touch these values.
   --------------------------------------------------------- */

const SEGMENT_COLORS_LIGHT = ["#6A4CE2", "#00B894", "#F2A600", "#EE7FAC"];
const SEGMENT_COLORS_DARK = ["#9887EF", "#00A888", "#D28E05", "#E24D8B"];

// Diverging gradient arms, listed mild → strong away from the neutral midpoint.
const GRADE_SCALE_LIGHT = {
  flat: "#AAB0B8",
  descent: ["#7FB0E8", "#3E86D8", "#1B5FA8"],
  climb: ["#EC9578", "#E1603F", "#B62F2C"],
};
const GRADE_SCALE_DARK = {
  flat: "#5A626C",
  descent: ["#3D7CC4", "#5E9AE2", "#A8CCF5"],
  climb: ["#CC4A40", "#E4744F", "#F3B49F"],
};

// Selected per mode alongside `T` — dark is its own set of steps for the dark
// surface, not an automatic flip of the light one.
export const SEGMENT_COLORS = T === LIGHT ? SEGMENT_COLORS_LIGHT : SEGMENT_COLORS_DARK;
export const GRADE_SCALE = T === LIGHT ? GRADE_SCALE_LIGHT : GRADE_SCALE_DARK;

// Radius scale for the rounded-card language
export const R = { sm: 6, md: 10, lg: 14, pill: 999 };

// Three separable hues for overlaid race series. `green` is omitted on purpose
// — it is the same value as `brass`, so using both would draw two identical lines.
export const COMPARE_COLORS = [T.paper, T.brass, T.temp];

// Barlow throughout. FONT_DISPLAY is its semi-condensed cut, used for
// headings and for the big numbers (times, distances, season totals) that
// carry the training-app look. Tabular numerals are set on <body> in
// App.jsx so times still align in columns. FONT_MONO stays as a name so the
// many data styles keep a single handle.
export const FONT_DISPLAY = "'Barlow Semi Condensed', 'Barlow', system-ui, sans-serif";
export const FONT_BODY = "'Barlow', system-ui, -apple-system, sans-serif";
export const FONT_MONO = FONT_BODY;

export const SPORTS = ["All", "Road Running", "Trail Running", "Road Cycling", "Gravel Cycling"];
export const SPORT_OPTIONS = SPORTS.filter((s) => s !== "All");
export const SURFACES = ["Road", "Singletrack", "Gravel", "Mixed", "Track"];

// True for "Road Cycling" / "Gravel Cycling"; false for the running sports.
export function isCyclingSport(sport) {
  return /cycling/i.test(sport || "");
}

// `headlineKey` indexes `seed.*` in the debrief catalog rather than carrying
// prose — these are demo data, but they are still user-visible sentences.
// Race *names* stay as they are: they are proper nouns.
//
// `routeSketch` is an illustrative outline (0–100 units) for the race card.
// These are invented courses, so there is no real GPS track to draw; races
// imported from a file use their own coordinates (src/utils/route.js).
//
// Verdicts are derived, not written: each sample race's `verdict` comes from
// the engine (deriveVerdict in src/utils/ratings.js) when this module loads,
// exactly as enrichRace() does for races entered in the app. So a change to
// the engine (such as the GAP model) can't leave a sample race wearing a
// label the engine disagrees with. The hand-written headline (`seed.*`) is
// kept only while the derived verdict still matches the one it was written
// for (`headlineFor`); otherwise the race gets the engine's standard headline.
//
// Tunkhannock carries per-split elevation so it exercises grade-adjusted pace
// the way an uploaded trail file would; seedGap() adds gapPace/gradePct exactly
// as enrichRace() does for races entered in the app.
function seedGap(race) {
  return { ...race, usesGap: true, splits: withGap(race.splits, race.sport) };
}

const RAW_SEED_RACES = [
  {
    id: "r1",
    name: "Brandywine Valley Marathon",
    sport: "Road Running",
    date: "2026-04-19",
    distanceKm: 42.2,
    elevationM: 310,
    surface: "Road",
    finishTime: "3:24:51",
    placement: 142,
    field: 1850,
    percentile: 92.3,
    tempC: 27,
    humidity: 71,
    wind: 14,
    headlineFor: "limiter",
    headlineKey: "seed.r1",
    routeSketch: [[12, 70], [22, 40], [34, 26], [48, 38], [58, 30], [74, 22], [88, 34], [84, 58], [70, 74], [50, 80], [30, 78], [12, 70]],
    splits: [
      { km: 5, pace: 4.42, tempC: 18 },
      { km: 10, pace: 4.45, tempC: 19 },
      { km: 15, pace: 4.5, tempC: 21 },
      { km: 20, pace: 4.55, tempC: 23 },
      { km: 25, pace: 5.05, tempC: 25 },
      { km: 30, pace: 5.22, tempC: 26 },
      { km: 35, pace: 5.51, tempC: 27 },
      { km: 40, pace: 6.08, tempC: 27 },
      { km: 42.2, pace: 6.15, tempC: 27 },
    ],
    fueling: { carbsPerHr: 52, sodiumPerHr: 280, fluidsPerHr: 480, caffeine: 80 },
  },
  seedGap({
    id: "r2",
    name: "Tunkhannock Trail 50K",
    sport: "Trail Running",
    date: "2026-02-08",
    distanceKm: 50,
    elevationM: 1640,
    surface: "Singletrack",
    finishTime: "5:48:12",
    placement: 11,
    field: 210,
    percentile: 95.2,
    tempC: 6,
    humidity: 58,
    wind: 9,
    headlineFor: "strength",
    headlineKey: "seed.r2",
    routeSketch: [[20, 82], [26, 64], [18, 48], [32, 34], [26, 18], [46, 12], [56, 28], [74, 20], [88, 38], [80, 56], [90, 74], [68, 84], [46, 72], [20, 82]],
    splits: [
      { km: 8, pace: 6.1, tempC: 4, elevM: 310 },
      { km: 16, pace: 6.4, tempC: 5, elevM: 400 },
      { km: 24, pace: 6.55, tempC: 6, elevM: 490 },
      { km: 32, pace: 7.05, tempC: 7, elevM: 710 },
      { km: 40, pace: 7.0, tempC: 7, elevM: 900 },
      { km: 50, pace: 7.1, tempC: 6, elevM: 1120 },
    ],
    fueling: { carbsPerHr: 78, sodiumPerHr: 540, fluidsPerHr: 620, caffeine: 120 },
  }),
  {
    id: "r3",
    name: "Hollow Road Gravel Classic",
    sport: "Gravel Cycling",
    date: "2025-11-02",
    distanceKm: 105,
    elevationM: 980,
    surface: "Gravel",
    finishTime: "3:51:09",
    placement: 28,
    field: 340,
    percentile: 91.8,
    tempC: 11,
    humidity: 64,
    wind: 22,
    headlineFor: "mixed",
    headlineKey: "seed.r3",
    routeSketch: [[10, 50], [24, 22], [44, 12], [70, 10], [92, 28], [94, 54], [80, 76], [58, 86], [40, 66], [22, 80], [10, 50]],
    splits: [
      { km: 20, pace: 2.1, tempC: 9 },
      { km: 40, pace: 2.2, tempC: 10 },
      { km: 60, pace: 2.35, tempC: 11 },
      { km: 80, pace: 2.4, tempC: 12 },
      { km: 105, pace: 2.3, tempC: 11 },
    ],
    fueling: { carbsPerHr: 64, sodiumPerHr: 410, fluidsPerHr: 550, caffeine: 60 },
  },
  {
    id: "r4",
    name: "Lakefront 10K",
    sport: "Road Running",
    date: "2025-09-14",
    distanceKm: 10,
    elevationM: 35,
    surface: "Road",
    finishTime: "0:38:42",
    placement: 9,
    field: 640,
    percentile: 98.6,
    tempC: 14,
    humidity: 49,
    wind: 6,
    headlineFor: "strength",
    headlineKey: "seed.r4",
    routeSketch: [[14, 66], [34, 58], [54, 50], [74, 40], [88, 32], [74, 40], [54, 50], [34, 58], [14, 66]],
    splits: [
      { km: 2.5, pace: 3.52, tempC: 13 },
      { km: 5, pace: 3.5, tempC: 13 },
      { km: 7.5, pace: 3.47, tempC: 14 },
      { km: 10, pace: 3.44, tempC: 14 },
    ],
    fueling: { carbsPerHr: 0, sodiumPerHr: 0, fluidsPerHr: 200, caffeine: 100 },
  },
];

export const SEED_RACES = RAW_SEED_RACES.map(({ headlineFor, ...r }) => {
  const verdict = deriveVerdict(r.splits, r.tempC, r.sport, r.distanceKm, baselineFades(r, RAW_SEED_RACES));
  return { ...r, verdict, headlineKey: verdict === headlineFor ? r.headlineKey : deriveHeadline(verdict, r) };
});
