# Interactive plan: "what if" finish time and linked course scrubbing

From the UI feedback round (1 December 2026): *"What are things I can add to the UI to make it more dynamic, less like a report?"* The owner chose to start with the two ideas that give the plan page the most life for the work involved. Five more are listed at the end for later.

## Problem

The plan page is computed once, when the plan is built, and then read top to bottom like a report. Two questions athletes ask of it can't be answered without going back to the form:

1. **"What if I'm slower (or faster) than the target?"** The goal range shows three fixed answers (aggressive, predicted, conservative). Anything in between, or outside it, means rebuilding the plan.
2. **"What's happening at km 23?"** The elevation profile, the map, the pacing table, the schedule and the carry plan each describe the course, but separately. Hovering the profile shows only km, elevation and grade, and nothing on the map moves.

## 1. "What if" finish-time slider

### What the athlete sees

- A slider in the plan header, under the target time: **"What if I finish in…"**. Dragging it shows the new finish time in large type, and everything that depends on the target updates as you drag: pacing, splits and pacing sections, the schedule (arrival times, cutoff margins, darkness), the carry plan, the kit targets and the nutrition.
- **Tick marks** for the goal range ends (aggressive, predicted, conservative), so the range is still visible. Tapping a tick snaps to it. This replaces the three-way range selector.
- **Range:** from 20% faster to 20% slower than the plan's target. Steps of 1 minute; 5 minutes once the target is past 6 hours.
- **What-if state is obvious:** while the slider is off the saved target, a bar says "Showing a 4:30 finish. Your plan's target is 4:14." with **Reset** and **Keep this target**.
- **Keep this target** saves the plan with the new target. The goal range ends move with it, keeping their ratios to the target, the same rule the form uses.
- **Cutoffs:** if the what-if time misses a published cutoff, the schedule row turns red with the margin, as it does today, and the bar says how many cutoffs are missed.
- **Keyboard and screen readers:** a native `<input type="range">`, labelled, with the value announced as a clock time (`aria-valuetext`), so arrow keys and Page Up/Down work.

### How it works

- **Re-solve, don't scale.** `buildRacePlan` is pure and cheap; the plan form already re-runs it as the athlete types. The slider calls it with the new target and the plan's original inputs. Scaling the saved plan proportionally would be wrong where it matters: nutrition bands change at duration thresholds (2.5 h, 6 h), and stop time doesn't scale with pace.
- **New plans store their inputs.** A saved plan keeps the course and the results, but not everything needed to re-solve it (raw aid stations, carry capacity, manual fuel overrides, sweat rate, start time, body mass, point labels, the weather used). New plans get an `inputs` field with exactly the `buildRacePlan` arguments. It's small (the course is already stored).
- **Old plans** (no `inputs`) don't show the slider. A one-line note says "Rebuild this plan to try other finish times." Reconstructing inputs from results would be fragile.
- **Nutrition in a what-if.** A checked AI nutrition plan was checked against the saved target's duration band; a different finish time can fall in another band. So a what-if re-solves nutrition with the engine (history, research bands, the athlete's manual overrides) and labels it as RaceIQ's. Keeping a target keeps RaceIQ's nutrition for it too; re-running the AI suggestion from the plan page is left for later, since it means a server call from a page that doesn't make one today.
- **Smoothness.** The re-solve runs on the deferred value (`useDeferredValue`), so the slider never stutters on a long ultra; measured cost is checked in the PR.
- **Coaching text** (the AI's recommendations) is written for the saved target and isn't regenerated while dragging; the bar says so.

## 2. Linked course scrubbing

### What the athlete sees

- Moving along the **elevation profile** (mouse hover, or touch and drag on phones) moves a **marker on the map** to the same point. Moving the pointer along the route on the map moves the profile's cursor.
- A **readout** above the profile, for that point: km and elevation, grade, expected elapsed time and time of day (with a start time), carbs eaten so far at the plan's rate, and the next aid station with its distance.
- The **pacing table row** for that point is highlighted.
- **Keyboard:** the profile is focusable; left/right arrows move the cursor by one split, Home and End jump to start and finish. The readout is a polite live region.
- With the slider moved, the readout uses the what-if plan.

### How it works

- **Shared state.** `RacePlanView` owns `scrubKm` (km or null) and passes it to `ElevationProfile` (which already tracks hover locally) and `CourseMap`. Both report changes through `onScrub(km)`.
- **Map marker.** The course path stores `km` at every point (`buildCoursePath`), so the marker is a binary search plus interpolation between two points. Map-to-profile finds the nearest path point to the pointer.
- **Readout values** come from the plan: elapsed time from cumulative pacing plus the stops before that km, time of day from `startTimeOfDay`, carbs from the nutrition rate times moving time so far, and the next station from `course.stations`. A pure helper (`pointReadout(plan, km)`) computes them, tested on its own.
- **The race debrief** can use the same pieces later (its route and splits are stored); not in this round.

## 3. 3D course map (issue #75)

Added after the first two, from the "more impressive" ideas (owner, 2 and 7 December 2026); mockup on the owner's design canvas.

### What the athlete sees

- The plan page's course map is 3D by default: the course tilted over shaded terrain, the route in the S1… segment colours, numbered aid stations, and the runner marker shared with the profile, readout and pacing table.
- **3D / 2D** above the map. 2D is a flat, north-up map without terrain. Switching frames the whole course again. The choice is remembered on that device.
- **Fly through** (3D only): the runner travels the course in about 45 seconds, and the camera follows behind, turning with the route; the readout and profile cursor move with it. **Pause** stops it, as do dragging or zooming the map and scrubbing the profile. With reduced motion, the camera stays where it is and only the marker moves.
- Scrolling the page doesn't zoom the map; Ctrl/⌘ + scroll does (two fingers on a phone), with the hint in the athlete's language.
- If WebGL is missing, the 2D Leaflet map is shown as before. If the 3D map can't load (no base map within 15 seconds, or an error before its style arrives), the 2D map replaces it with a one-line note.

### How it works

- **MapLibre GL JS** (open source), loaded lazily by `CourseMapPanel`, so it's a separate chunk (about 1 MB, 290 kB gzipped) that only the plan page fetches. The main bundle grows by a few kB for the panel and strings.
- **Tiles, free and keyless** (`src/lib/mapConfig.js`): OpenFreeMap's base map, and Terrain Tiles on AWS Open Data (Terrarium encoding) for the terrain mesh and hillshading, exaggerated 1.4×. Both credited in the map's attribution. `VITE_MAP_STYLE_URL` and `VITE_TERRAIN_TILES` override them (another provider, or a local tile server for checks where the real ones can't be reached).
- **Geometry** is pure (`src/utils/courseGeo.js`): the route as one GeoJSON line per segment, station points, bounds, the bearing of travel and the camera's eased turning.
- The fly-through aims the camera at the terrain's height under the runner (`queryTerrainElevation`), so the runner stays in the middle of the view on high ground; the marker stays visible when terrain is in front of it.
- The plan form keeps the 2D Leaflet map.

## Order of work

1. This doc, `inputs` on new plans, and the slider (one PR).
2. Linked scrubbing (second PR).
3. The 3D course map (third PR, on top of the slider).

Each with tests, build, and checks at 1280×800 and 390×844 in English and French.

## Later

From the same list, not in this round:

- A race-day timeline: stations as steps to tap or swipe through.
- Live kit feedback: bars that fill with motion and an "on target" state.
- A sticky summary bar and collapsible sections.
- Debrief replay on the map, coloured by pace.
- Small motion (count-up numbers, AI loading skeleton), off under reduced motion.
