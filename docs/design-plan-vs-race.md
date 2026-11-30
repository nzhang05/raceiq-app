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
- **Moving:** actual moving time − planned moving time. Moving differences are then grouped:
  - **by terrain**, using the plan's grade for that km: climbs (≥ +3%), descents (≤ −3%), flat;
  - **by half**: first half against second half, a fade or a strong finish.
- **Heat:** the plan's forecast against the race's actual temperature, put through the same heat penalty the estimate uses (`heatPenalty`, 2%/°C above 20 °C). This gives "the warmer day explains about N min". It's reported only when the temperatures differ by 3 °C or more, and only as the share the model attributes, never as a certainty.

The causes add back up to the total gap: moving by terrain + stopping = total. Halves are a second view of the same moving time, and heat is a context line, not a bucket. A test holds that invariant.

### 3. The result

```js
{
  planned, actual, diff,                       // minutes, elapsed
  distance: { planKm, raceKm, scaled },        // when they differ
  gap: [{ km, minutes }],                      // cumulative, for the chart
  legs: [{ fromKm, toKm, planned, actual, diff }],
  causes: [                                    // sorted by |minutes|
    { key: "climbs", minutes: -14.2, km: 9.3 },
    { key: "descents", minutes: -6.1, km: 6.0 },
    { key: "stops", minutes: -3.5, planned: 6, actual: 2.5 },
    ...
  ],
  halves: { first, second },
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
   - On a bad race: "**Second half: 11:05 slower than planned**."
3. **Leg table.** Planned, actual and difference per leg between aid stations, or per 5 km with no stations. It scrolls sideways on phones, like the compare table.

Every figure comes from the engine. The AI analysis gets the comparison in its data block and may narrate it ("your climbing was where the plan was most cautious"), but it never computes a difference itself (rule 1). The new data-block lines get grounding fixtures.

## Edge cases

- **Race without per-km data** (typed with a handful of splits): compare at those splits and show the leg table, not the chart. Say why.
- **Plan built without a course file:** not possible today. Every plan needs a course.
- **No linked plan:** nothing new shows; the "Did you plan this race?" card from #41 stays.
- **DNF:** not representable yet. When it is (from the owner's earlier draft), compare up to the drop point.

## Later

- **Calibration:** with several plan-vs-race results, how far an athlete's results usually land from plan feeds the goal range (#22) and, eventually, the estimate itself.

## Questions for the owner

1. **Terrain thresholds:** ±3% grade for "climb" and "descent". Right for road and trail alike, or should trail use ±5%?
2. **Halves or thirds?** The engine's fade analysis uses thirds; halves read more naturally here. Keep halves?
3. **Heat line:** show it at a 3 °C difference, or only larger?
