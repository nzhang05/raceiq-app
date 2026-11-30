# Plan vs race: where the time was gained or lost

Issue #23. For review before any code. Builds on #24 (plans linked to races) and #35/#40 (moving pace, stops and point-level GAP from the race file).

## Problem

The owner ran a 30 km trail race in 4:00 against a plan of 4:36. The race page now shows that headline (#41: "36:15 faster"), but not *where* those minutes came from: the climbs, the descents, the second half, or shorter stops. For a bad race, the athlete wants the same breakdown with the sign flipped.

## What we have to compare

| | The plan (saved, linked) | The race (saved) |
|---|---|---|
| Per km | target pace and grade (`pacing`) | moving pace, stopped seconds, GAP from the file, elevation, temperature (`splits`) |
| Per leg | target time between aid stations (`pacingSections`) | from the splits, cut at the same kilometres |
| Stops | planned minutes at each station (`stations`; total in `stopMinutes`) | detected stops with km and duration (`stops`) |
| Conditions | forecast temperature (`weather.tempC`) | temperature per split and for the race |
| Total | `targetMinutes` (elapsed) | `finishTime` (elapsed) |

Races imported from a file have 1 km splits (5 km for cycling). Races typed by hand may have only a few splits. The comparison runs at whatever resolution the race has and says so.

## The comparison (engine, `src/utils/planVsRace.js`, pure)

### 1. Line both up by distance

- **Planned elapsed time at every km** = cumulative target pace + planned stops at the stations passed.
- **Actual elapsed time at every km** = cumulative moving time + stopped time.
- Both are interpolated onto the race's own split kilometres.
- **When the distances differ** (a course measured at 30 km on the plan and 29.15 km by the watch), positions are compared as a share of the course, and the result says by how much the two distances differ.
- **The gap at km d** = actual − planned (negative = ahead of plan). This is the line on the chart.

### 2. Split the difference into causes

Each km's difference splits cleanly into two parts:

- **Stopping:** actual stopped seconds − planned stop at that km.
- **Moving:** actual moving time − planned moving time. Moving differences are then grouped two ways:
  - **by terrain**, using the plan's grade for that km (decided with the owner, see "Terrain buckets"):

    | Bucket | Plan grade for the km | Why this line |
    |---|---|---|
    | Climbs | ≥ +3% | The climb convention Strava and Garmin use (average grade of at least 3%) |
    | Flat and rolling | −3% to +3% | The same convention |
    | Runnable descents | −3% to −10% | Downhill of the energy minimum: free speed |
    | Steep descents | ≤ −10% | Past the minimum (about −10%, Minetti 1994; −9% in Strava's heart-rate model; −14 to −20% depending on speed, Lemire 2021): braking, footing and leg strength |

    The same thresholds apply to road and trail; on a road course the steep-descent bucket is simply empty. There's no separate steep-climb bucket: the research puts the walk/run switch around 15° (~27% grade), which a km average rarely reaches.
  - **by section of the course**: by **aid-station leg** when the plan has stations (the plan already sets a target time per leg and a stop per station, so "6 min gained between Bellevue and Les Contamines" is directly actionable), otherwise by **thirds**, to match the race story's fade analysis, which uses thirds.
- **Heat:** the plan's forecast against the race's actual temperature, put through the same heat penalty the estimate uses (`heatPenalty`, 2%/°C above 20 °C). This gives "the warmer day explains about N min". It's reported only when the temperatures differ by 3 °C or more, and only as the share the model attributes, never as a certainty.

The causes add back up to the total gap: moving by terrain + stopping = total. Sections are a second view of the same total (moving + stopping per leg), and heat is a context line, not a bucket. A test holds that invariant.

### 3. The result

```js
{
  planned, actual, diff,                       // minutes, elapsed
  distance: { planKm, raceKm, scaled },        // when they differ
  gap: [{ km, minutes }],                      // cumulative, for the chart
  causes: [                                    // sorted by |minutes|
    { key: "climbs", minutes: -14.2, km: 9.3 },
    { key: "steepDescents", minutes: -6.1, km: 4.0 },
    { key: "stops", minutes: -3.5, planned: 6, actual: 2.5 },
    ...
  ],
  sections: [{ fromKm, toKm, label, planned, actual, diff }],  // legs, or thirds
  heat: { plannedC, actualC, minutes } | null,
  band: "aggressive" | "inside" | "conservative" | null,   // with #22
}
```

## What the athlete sees

On the race page, under the plan card from #41:

1. **The gap chart.** One line across the course, above zero when behind the plan and below when ahead, over the elevation profile. Stops are marked as on the pace chart. It uses the same measured-width chart as #37, so hover is exact.
2. **"Where the time came from".** The top three causes in plain words, worded by sign:
   - "**Climbs: 14:12 faster than planned** across 9.3 km of climbing."
   - "**Stops: 3:30 shorter** than the 6 min you planned."
   - On a bad race: "**Final third: 11:05 slower than planned**."
3. **Section table.** Planned, actual and difference per aid-station leg, or per third with no stations. It scrolls sideways on phones, like the compare table.

Every figure comes from the engine. The AI analysis gets the comparison in its data block and may narrate it ("your climbing was where the plan was most cautious"), but it never computes a difference itself (rule 1). The new data-block lines get grounding fixtures.

## Edge cases

- **Race without per-km data** (typed with a handful of splits): compare at those splits and show the section table, not the chart. Say why.
- **Plan built without a course file:** not possible today. Every plan needs a course.
- **No linked plan:** nothing new shows; the "Did you plan this race?" card from #41 stays.
- **DNF:** not representable yet. When it is (from the owner's earlier draft), compare up to the drop point.

## Later

- **Calibration:** with several plan-vs-race results, how far an athlete's results usually land from plan feeds the goal range (#22) and, eventually, the estimate itself.

## Decided with the owner

- **Terrain buckets:** four, with the thresholds and sources in the table above.
- **Sections:** aid-station legs when the plan has them, otherwise thirds.
- **Heat line:** shown at a 3 °C difference or more.
