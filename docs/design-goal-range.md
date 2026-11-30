# Goal range: conservative, predicted, aggressive

Issue #22. For review before any code.

## Problem

A plan has one target time. Athletes think in ranges ("4:15 if it goes well, 4:45 if it doesn't"), and on race day a single target gives no guidance once you're clearly ahead of it or behind it. The owner's brief:

- keep one predicted time as the headline;
- add a conservative and an aggressive goal in the plan, each with its own pacing;
- make the range optional in the form, since a 10K runner may not want one.

## How the estimate works today

`estimateTargetTime` (`src/utils/racePlan.js`) takes **one** reference race: the same-sport race with the best percentile. It then:

1. scales that race to the new distance with Riegel's exponent (1.06, runs) or linearly (rides);
2. adds a minute per 100 m of extra climb per km over the reference;
3. applies the heat penalty (2% per °C above 20 °C, `weather.js`).

With no same-sport race it falls back to a generic pace (5:00/km, 25 km/h). The signed-in AI estimate replaces this number with Claude's, using the same references.

Using one race throws away information. An athlete with five trail races has five different answers to "what would this course take?", and how far apart they are is exactly the uncertainty a range should show.

## Proposal

### 1. The range comes from the athlete's own races

- **Every eligible same-sport race gives a prediction**, using the formula above applied to that race alone. The headline prediction stays what it is today, so nothing an athlete already sees changes.
- **With three or more predictions:** conservative is the slowest quarter (75th percentile of the predicted times), aggressive the fastest quarter (25th percentile). Percentiles rather than the extremes, so one outlier race doesn't stretch the range.
- **With one or two:** there's no spread to read. Use a stated default band (±4% road, ±7% trail and gravel), and say so in the plan: "Default range: add more races of this sport to personalise it." These widths are starting points, not research findings. The plan says they're defaults.
- **The band never collapses or inverts.** It's at least ±2% around the prediction, and conservative ≥ predicted ≥ aggressive always.
- **Later (needs #23):** once three or more races are linked to plans (#24), the athlete's own record of "plan said X, I ran Y" calibrates the band. That's a better signal than reference-race spread, and it's what the issue originally asked for.

The engine computes all three numbers. Claude only narrates them (rule 1), and the AI estimate path keeps its single number, with the band built around it by the same engine logic.

### 2. Pacing for each end

`buildRacePlan` is pure and cheap, so the plan is built three times, once per target. Each end gets its own:

- per-km pacing and the pacing table by leg;
- carry plan and nutrition;
- schedule, for ultras: arrival times at each station, darkness, cutoff margins. The schedule becomes the most useful part. "If I'm on the conservative plan, I reach Les Contamines at 14:20; on the aggressive one, 13:35."

**Stored with the saved plan** as `range: { conservative: {...}, aggressive: {...} }`, holding each end's targetMinutes, pacing, pacingSections, carryPlan and schedule. The course path isn't duplicated, so this adds a few KB per plan. Old plans without `range` show the single target as today.

### 3. The form toggle

- In the target section, a switch: **"Plan a goal range"**.
- **Default on** for courses of 21 km or more, and for trail and gravel at any distance. Default off for shorter road races.
- The athlete's choice always wins.
- When on, the section shows the three times. The conservative and aggressive goals are editable like the target, and typing one keeps it, using the same sticky behaviour the target got in the plan form fixes (#19).

### 4. The plan view

- **Header:** "4:36 predicted · 4:15–4:58 range".
- **Selector:** a three-way control (Conservative · Predicted · Aggressive) switches the pacing table, the per-leg times and the schedule.
- **Schedule (ultras):** shows each station's arrival as a range from the aggressive time to the conservative one. This replaces today's ±band, which is a fixed spread around one target.
- **Crew sheet (PDF):** shows the range per station, which is what a crew actually needs.

### 5. Plan vs race

#23 compares the result against the **predicted** plan. It also says which band the result landed in, for example "faster than your aggressive goal (4:15)" or "inside your range".

## Out of scope

- Changing how the headline prediction is made (one best reference race). Worth revisiting once linked plans give us calibration data.
- Cycling power-based estimates.

## Questions for the owner

1. **Default widths.** Are ±4% road and ±7% trail reasonable starting bands for an athlete with one or two races? Or would you rather show no range until there are three races?
2. **Default on for 21 km and above, and for trail.** Is that the right cut-off?
3. **Names.** "Conservative / Predicted / Aggressive", or something softer like "Safe / Target / Stretch"?
