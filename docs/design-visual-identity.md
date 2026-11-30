# Visual identity: the training-app look

## History

- **v3, "the endurance journal" (Nov 2026).** Warm ivory, forest green, Newsreader serif headings over Inter, photo cards. Editorial and calm, but in use it read like a magazine rather than a training tool.
- **v4, "training app" (this document).** The owner's feedback after using v3: RaceIQ's users are Strava, COROS, Suunto and Garmin users, and the app should feel like those, without adding more data. A mockup was approved before this was built.

## Direction

Feel at home next to the training apps endurance athletes already use: **the numbers are the visual, the layout is calm, and colour is used once.** Nothing on screen is new data; the same engine output is laid out the way athletes are used to reading it.

| Element | Decision |
|---|---|
| Background | Cool grey `#F1F2F4` |
| Surfaces | White cards `#FFFFFF` with a hairline border `#E2E4E8` and 14 px corners |
| Accent | One green `#0C7050` for actions, links, the active tab and "strength". Kept from v3's forest so RaceIQ still looks like itself |
| Text | Near-black `#111418`; secondary `#3F4652`; captions `#5A6270` |
| Limiter / warning | Red `#B42318` |
| Type | Barlow for everything. Its semi-condensed cut is used for headings and for big numbers (times, distances, season totals), bold |
| Data | Tabular numerals everywhere, so times line up in columns |
| Imagery | One full-width photo on the home page. Race cards show the **route outline**, not a photo |
| Controls | One drawn chevron on every dropdown, with room to breathe; filter chips are dark when active |
| Motion | Gentle fade-in; respects `prefers-reduced-motion` |

All text tokens clear WCAG AA (4.5:1) on the grey ground, on white, on the hover surface, on the green tint and on their own 10% tint. The lowest is the accent on the tinted panel, at 5.2:1. White on the accent is 6.1:1. The audit is in the token comment in `src/constants.js`, and axe reports no violations on any view in English or French.

## Page changes

- **Header.** White, with a bold "Race**IQ**" wordmark, tabs with a heavy underline, and *Ask RaceIQ* as a secondary button. On phones the sections move to a **bottom tab bar** (Races, Plan, Add race, plus Profile when signed in) and *Ask RaceIQ* becomes an icon button.
- **Races (home).**
  - A **full-width banner** photo with the tagline on a dark band. The photo has no people in it, so the text always sits on landscape.
  - **Your season** is a white card lifted over the bottom of the banner, the first thing on the page: races, distance and time on course as big numbers, then the strongest race and its time.
  - **A pattern worth noting** keeps its rule (at least two races, at least half of the relevant set) in a compact card with its small chart.
  - **Race cards**: the route outline, sport and date, the name, a row of four stats (time, distance, elevation, temperature; three on phones) and the engine's one insight.
- **Race analysis, plan, add race, compare, coach, profile** pick up the same tokens and type. The italic serif lede on the race page is now a plain bold paragraph.

## Route outlines

`src/utils/route.js` draws each race from its own coordinates: an imported GPX/TCX file stores one lat/lon per split, which is plenty for a thumbnail. The sample races are invented courses, so they carry a hand-drawn `routeSketch` instead (marked as illustrative in `src/constants.js`). A race entered by hand has no coordinates and shows its sport icon.

## Imagery

The app never generates images, and it uses only photos the owner has chosen and credited (the current set is from Unsplash; credits are in `src/assets/photos/README.md`). Photos are discovered at build time from `src/assets/photos/` by file name:

| File | Used for |
|---|---|
| `hero.(jpg|png|webp)` | The full-width home banner. Pick one without people |
| `race-<race-name-slug>.jpg` (e.g. `race-tunkhannock-trail-50k.jpg`) | That race's analysis header |
| `sport-trail-running.jpg`, `sport-road-running.jpg`, `sport-road-cycling.jpg`, `sport-gravel-cycling.jpg` | The analysis header of any race of that sport without its own photo |

A missing photo falls back to topographic contour lines.

## Not in scope

- **More data on the cards.** The brief was the look, not more numbers.
- **Dark mode.** The dark palette exists but the app still ships light only.
- **Per-athlete photo upload.** Photos are a repo-level asset for now.
