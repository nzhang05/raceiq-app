# Evidence-based estimation, nutrition and coaching

Product spec, revised after the owner's first review (1 December 2026). Owner's brief: the coaching, the finish-time estimates and the nutrition suggestions are the core of RaceIQ, and they aren't good enough yet. They should rest on science and studies, and they should be AI-generated.

## 1. Summary

Claude generates the estimate, the nutrition plan and the coaching. The engine's job changes from computing those numbers to three things:

1. **Preparing what Claude works from:** the reference races the athlete chose, facts computed from them (flat-equivalent distance, what each race predicts for this course, conditions), and the evidence that applies.
2. **Checking what Claude produces:** every number Claude outputs passes safety and plausibility checks before an athlete sees it.
3. **Citing:** every suggestion carries its source, reachable from a "Why?" link.

The evidence comes from a registry of studies and position stands. A backtest measures whether the AI's predictions beat the engine's on the athlete's own past races.

Scope: trail running first, road running handled, cycling later (section 9). Rule 1 in CLAUDE.md is rewritten to match (section 4).

## 2. What the product does today (audit)

Read from the code on `main`, 1 December 2026.

### 2.1 Finish-time estimate (`src/utils/racePlan.js`, `api/_lib/prompts.js`)

| Step | Today | Problem |
|---|---|---|
| Reference | Engine: the single same-sport race with the best field percentile. AI: the selected races, with instructions to use Riegel and rules of thumb. | The engine throws away every race but one. The AI path gets no prepared facts and no evidence, and nothing checks its answer. |
| Distance | Riegel, fixed exponent 1.06 for runs. | Riegel is well calibrated up to the half marathon but underestimates marathon times (Vickers & Vertosick 2016). Exponents differ between runners (Blythe & Király 2016). |
| Climbing | +1 minute per 100 m of extra climb, in total. | Far below any published equivalence. ITRA counts 100 m of climb as 1 km of flat; popular rules put it at 400–800 m (Crowell 2021). At 6 min/km that's 2.4–6 minutes per 100 m. Descent is ignored. |
| Heat | +2% per °C above 20 °C, nothing below. | A 1,258-race analysis put the optimum at about 10–17.5 °C air temperature (7.5–15 °C WBGT), with performance falling 0.3–0.4% per °C WBGT outside it (Mantzios 2022). Slower runners are hit harder (Ely 2007). The onset is close, but the slope is several times steeper than this data. |

The owner's TDSL 30K was planned at 4:36 and run in 4:00, 15% off. One race proves nothing, but nothing currently measures how wrong estimates are on average.

### 2.2 Nutrition (`src/utils/fueling.js`)

| Item | Today | Problem |
|---|---|---|
| Carbs | Duration bands up to 80–120 g/h past 4 h. | Loosely follows Jeukendrup 2014, but the top band goes past the 90 g/h consensus ceiling. The ISSN ultra stand recommends 30–50 g/h for ultra racing (Tiller 2019). |
| "Peer average" | The debrief says athletes "at your level" average 15, 45, 72 or 90 g/h. | **Invented:** constants in the code with no data behind them. |
| Sodium | 500 mg/h + 50 mg per °C above 15 °C. | No source. Sweat sodium varies about fourfold between athletes (Baker 2016). |
| Fluids | 500 ml/h + 30 ml per °C above 15 °C. | No source and no ceiling. Drinking beyond thirst is the main cause of exercise-associated hyponatremia (Hew-Butler 2015). |
| Caffeine | 200 mg flat over an hour. | The evidence is per kilogram: 3–6 mg/kg (Guest 2021). |

### 2.3 Coaching (`src/utils/analysis.js`, `ratings.js`, prompts)

- **Pacing verdicts ignore distance.** Fade over 4% is "drift" and over 8% is "faded", for a 10K or a 100-miler alike.
- **Race "score":** `1000 + percentile × 9 + distance × 1.5`, an invented formula shown as the debrief's headline stat. **Owner's decision: remove it.**
- **The coach has no science to reason from.** The prompts stop it inventing numbers, but they give it no evidence, so answers can only restate the athlete's data.

## 3. Principles

1. **Claude generates; the engine prepares, checks and cites.** (New rule 1, section 4.)
2. **Every suggestion has a source,** shown behind a "Why?" link without crowding the screen.
3. **Every chosen reference race counts.** One race or several, the prediction uses all of them and says how certain it is.
4. **Safety outranks precision.** Where the evidence includes a harm (hyponatremia, heat illness, caffeine side effects), the checks enforce the safe side.
5. **Nothing depends on optional data.** Body mass, sweat rate and the like improve advice when present; without them the advice still works.
6. **Say what we can't see.** RaceIQ has no training, heart-rate or sleep data. When the answer hinges on them, the product says so.
7. **Measure it.** AI predictions are backtested against the engine's, and the coach is graded against a rubric.

## 4. Architecture: prepare, generate, check, cite

```
selected races + course + forecast + profile
        │
   engine: PREPARE ──► data block: races, per-race features, conditions, EVIDENCE entries
        │
   Claude: GENERATE ──► structured answer: numbers + reasoning + source ids
        │
   engine: CHECK ──► every number within bounds? every source id in the registry?
        │                 fail → engine fallback numbers, with a note
   UI: SHOW ──► each suggestion with a "Why?" link to its sources
```

**Rule 1, rewritten in CLAUDE.md:**

> **Claude generates; the engine prepares, checks and cites.** Claude produces the finish-time estimate, nutrition targets and coaching, from a data block the engine prepares: the athlete's chosen races, engine-computed features and registry evidence. Every number in an AI answer is either in that data block or a declared output that passes the engine's checks and cites registry sources. No AI number reaches the athlete without passing the checks. `src/__tests__/grounding.test.js` enforces this, so keep it passing. New AI surfaces need recordings or fixtures in that test, and new declared outputs need checks.

**Declared outputs** are the fields Claude is allowed to originate, each with a schema and a check:

| Output | Check (source) |
|---|---|
| `estimatedMinutes` | Within ±15% of the median per-race prediction the engine prepared (section 6.3). Outside it → engine fallback. |
| `rangeMinutes { aggressive, conservative }` | Straddles the estimate, each end between 2% and 7% from it. The range athletes see is never wider than ±7%. |
| `carbsPerHr` | Within the duration band (Jeukendrup 2014; Tiller 2019 for ultras). Above 90 g/h only if the athlete has logged that rate in a race. |
| `fluidsMlPerHr` | Within 450–750 ml/h for long races (Tiller 2019), and never above a measured sweat rate (ACSM 2007; Hew-Butler 2015). |
| `sodiumMgPerHr` (ultra only) | Within the range implied by sweat sodium norms (Baker 2016), or "to taste" for shorter races (McCubbin 2023). |
| `caffeineMgPerKg` | 0–6 mg/kg (Guest 2021); converted to a total only when body mass is in the profile. |
| Coaching findings | Existing grounding check, plus every cited source in the evidence block. |

**When a check fails,** the athlete sees the engine's evidence-based fallback with a short note (owner's decision), and the failure is logged so prompts can be improved. **Without AI** (signed out, local mode, demo out of budget), the engine's numbers are shown, as today.

## 5. Evidence registry and the "Why?" link

`src/evidence/registry.js`, one entry per source:

```js
{
  id: "jeukendrup2014",
  citation: "Jeukendrup A. A step towards personalized sports nutrition: carbohydrate intake during exercise. Sports Med 2014;44(S1):25–33.",
  url: "https://doi.org/10.1007/s40279-014-0148-z",
  kind: "review",            // position-stand | meta-analysis | rct | observational | review | heuristic
  claims: { carbs_2_3h_gph: 60, carbs_over_2_5h_gph: 90 },
  summary: { en: "…one plain sentence…", fr: "…" },
}
```

- **One source of truth.** The checks read their bounds from the registry, and the prompts include the same entries in an `EVIDENCE` block, so the limits Claude is told and the limits that are enforced can't drift apart.
- **Claude cites by id.** Each suggestion in its answer lists `sources: [ids]`. The check rejects ids that aren't in the block.
- **The "Why?" link** sits after each suggestion: a nutrition line, an estimate, a finding, a recommendation. It's small, muted text that opens a popover with:
  - Claude's one-sentence reason for this athlete;
  - each source's plain-language summary;
  - the citation, with a link.

  It opens on hover, on tap (phones have no hover) and on keyboard focus, and closes with Escape. Nothing else is added to the screen.
- **Heuristics are labelled.** Anything in the registry without a study behind it has `kind: "heuristic"`, and the popover says so.

## 6. Finish-time estimation

### 6.1 Inputs the engine prepares

For **each reference race the athlete selected**, one race or many:

- distance, climb and descent, and flat-equivalent distance from its grade profile (the same cost curve GAP uses);
- finish time, moving time and stops;
- temperature, and its date (recency);
- what that race alone predicts for the new course, using flat-equivalent distance and a Riegel scaling. This is a reference point for Claude and the check, not the answer.

For the **course:** distance, climb and descent, flat-equivalent distance, the profile summarised by section, forecast temperature, and planned aid-station stops.

For **the evidence:** distance scaling and its limits (Vickers & Vertosick 2016; Blythe & Király 2016), climbing equivalence (ITRA; Crowell 2021), heat (Mantzios 2022; Ely 2007).

### 6.2 What Claude does

- **Weighs the races against each other:** which are most comparable to this course (terrain, length, conditions), which are recent, whether there's a trend, and whether one is an outlier (a bad day, or a race with long stops).
- **Returns** `estimatedMinutes`, `rangeMinutes`, a one-sentence reason, the races it leaned on, and its sources.
- **With one race,** says the estimate rests on a single result, and widens the range, up to the ±7% cap.

### 6.3 Checks

- The estimate must fall within ±15% of the median per-race prediction (with one race, its prediction). Using the median keeps the check equally strict whether the athlete picks one race or five. Owner's decision: ±10% at first, widened to ±15% on 1 December 2026 after an AI estimate closer to the real finish was rejected; revisit with the live backtest.
- The goal range must straddle the estimate, with each end 2–7% from it. ±7% is the most an athlete is ever shown (owner's decision).
- The range must straddle the estimate.
- Any race Claude says it leaned on must be one of the selected races.

### 6.4 Measuring it

`npm run eval:prediction` predicts each past race from the races before it, for both the AI and the engine fallback. It reports median and 90th-percentile error for trail and road separately, and runs on the sample athletes, the fixtures and, locally, the owner's races.

- **Ship gate:** the AI estimate beats the engine fallback on median error for trail.
- **Target:** within the range published models reach from training data, about 5–8% (Smyth & Muniz-Pumares 2020: 8.0%; Smyth et al. 2022: 5.2%).

## 7. Nutrition

Claude writes the plan for this athlete and this race, within the checks in section 4.

### 7.1 Carbohydrate

| Duration | Guideline | Source |
|---|---|---|
| 30–75 min | Small amounts or mouth rinse | Jeukendrup 2014 |
| 1–2 h | Up to 30 g/h | Jeukendrup 2014 |
| 2–3 h | Up to 60 g/h, single source fine | Jeukendrup 2014 |
| Over 2.5 h | Up to 90 g/h, multiple transportable carbs (2:1 glucose:fructose) | Jeukendrup 2014 |
| Ultra (6 h+) | 30–50 g/h practical, from varied foods, with savoury options later | Tiller 2019 (ISSN) |

The duration bands are as tabulated in GSSI's 2024 summary of Jeukendrup 2014.

- **Claude's input includes the athlete's logged rates** and whether those races had fueling limiters. The target leans on what they've actually managed.
- **Above 90 g/h only for athletes who have logged it.** The evidence for 120 g/h comes from gut-trained elite runners and shows lower muscle-damage markers and internal load, not faster times (Viribay 2020).
- **Gut training** (two weeks of repeated carbohydrate intake on runs reduced GI symptoms; Miall/Costa 2018) is suggested when long races show low intake.
- **Where the sources disagree on ultras** (Jeukendrup's ~90 g/h against the ISSN's 30–50 g/h practical target), Claude says so in the "Why?" text.

### 7.2 Fluids

- **The default is drink to thirst,** within 450–750 ml/h for long races (Tiller 2019; Hew-Butler 2015).
- **Optional sweat test:** body mass before and after a long run, plus what was drunk, gives a sweat rate (ACSM 2007). The plan never exceeds it. This uses the weight change, so it works without a stored body mass.
- **A hyponatremia note** on long races (Hew-Butler 2015).

### 7.3 Sodium

- **Ultras:** a range from sweat rate (if known) × sweat sodium norms. Whole-body sweat sodium averages about 36 mmol/L (about 830 mg per litre of sweat), ranging from 18 to 71 mmol/L (about 420–1,630 mg/L) (Baker 2016).
- **Shorter races:** "to taste". Targeted replacement was unnecessary in realistic marathon scenarios (McCubbin 2023).
- **No cramp claims;** the link with sweat sodium is equivocal (Ranchordas 2017).

### 7.4 Caffeine

- **Guidance in mg/kg** (3 mg/kg default, within the 3–6 mg/kg range; Guest 2021). It becomes a milligram total only when the profile has body mass. Without it, the plan gives mg/kg plus what common products contain.
- **Late-race use in ultras** (Tiller 2019).
- **Never above the athlete's logged use** without a note to try it in training first.

### 7.5 Removed

- **The invented "peer average" line.**
- **The unsourced sodium and fluid formulas.** They stay only as labelled heuristics in the fallback until phase 2 replaces them.

## 8. Coaching

- **Distance-aware pacing** (built in phase 3; owner's decisions, 1 December 2026: measure halves, judge ultras against the athlete's own ultras). Code: `src/utils/pacingBands.js`.
  - Fade is the second half's average pace against the first half's (grade-adjusted on hilly courses), as the research measures it. With an odd number of splits, the middle one is left out.
  - Marathon bands: a second half 2% or more faster is a negative split; under 2% is even (Smyth, Chicago, 2016); under 5% is steady (the fastest Chicago runners); under 10% is a controlled fade, about what the average Berlin finisher slows (10.7% men, 8.3% women; Seffrin et al. 2026); under 20% is drift; 20% or more is hitting the wall (the Berlin study's definition). Even, steady and negative are strengths in the verdict, a controlled fade is mixed (shown as a strength in the debrief), drift and the wall are limiters.
  - Below 30 km, races are paced more evenly (Ristanović et al. 2023), but no study gives cut-offs, so the drift and wall lines scale by 0.75 (a RaceIQ heuristic).
  - Ultras (45 km and up, so a GPS-measured marathon isn't one): slowing is expected and no study sets a normal fade; more even pacing goes with faster UTMB finishes (Suter et al. 2020). An ultra is compared with the athlete's other ultras in the same sport: 5 points past their worst is a limiter, 5 points better than their best a strength, otherwise typical. With no other ultra, the debrief shows a neutral note and the verdict is mixed.
  - Rides: the research is on runners and cycling comes later, so a ride is compared the same way with the athlete's other rides in the same sport.
  - Heat no longer changes the pacing verdict; it's its own finding, raised when the race heated up and slowed more than typical for its length.
  - Across 1.7 million recreational marathoners, fast starts went with slower finishes (Smyth 2018). Hitting the wall affected 28% of men and 17% of women (Smyth 2021). Better ultra finishers lose less on late descents (Genitrini 2022).
- **Evidence in every prompt.** The `EVIDENCE` block lets Claude explain why, not just what. A mechanism may be stated only if the block supports it; otherwise "tracks with" (an extension of today's correlation rule).
- **Missing inputs become questions.** When body mass, a sweat rate, GI history or caffeine habit would change the advice, the coach asks for them, and nothing waits on them.
- **Measured.** A test set of about 40 cases (mostly trail, some road), each with a rubric written from the registry, graded on each prompt change alongside the grounding and source checks.
- **The race score goes.**

## 9. Scope

- **Trail running first.** Climbing and descending, flat-equivalent distance, aid-station stops, ultra nutrition, overnight caffeine, heat on exposed courses.
- **Road running handled.** The same pipeline, with road-specific evidence (Riegel's limits past the half; marathon pacing data).
- **Cycling later.** Cycling keeps today's behaviour, labelled in the registry as heuristic, until a cycling pass.
- **Temperature, not WBGT,** for now. The heat evidence is applied in air-temperature terms, using Mantzios 2022's air-temperature optimum.

## 10. Phases

### Phase 1: honesty fixes and the registry (days)

- Remove the "peer average" line and the race score.
- The registry, with ids on existing rules, the "Why?" popover, and heuristics labelled.
- Engine fallback corrected:
  - flat-equivalent climbing;
  - the heat curve;
  - the carb ceiling;
  - caffeine in mg/kg;
  - thirst-led fluids with the 450–750 ml/h range;
  - all selected reference races used, not only the best one;
  - the goal range capped at ±7%.

### Phase 2: AI-generated estimate and nutrition (1–2 weeks)

- Prepared inputs (section 6.1), declared outputs and checks (section 4).
- AI estimate from all selected races; AI nutrition plan.
- Backtest harness, with AI against engine on the PR.
- Optional sweat test; sodium range for ultras.

### Phase 3: coach (1–2 weeks)

- `EVIDENCE` block in every prompt, and source checks in the grounding test.
- Distance-aware pacing.
- Coach test set and rubric grading; re-record the demo (#26).

Each phase gets its own design doc and PRs, and sample data is re-derived as the rules change (rule 6).

## 11. Decisions and open questions

### Decided with the owner (1 December 2026)

- **AI-generated** estimate, nutrition and coaching, inside engine checks; rule 1 rewritten.
- **Citations behind a "Why?" link** on every suggestion, as a popover.
- **The prediction uses every reference race the athlete selects,** one or several.
- **Remove the race score.**
- **No professional review for now;** wanted later.
- **Body mass stays optional;** nothing depends on it.
- **Trail first,** road handled, cycling later.
- **Air temperature,** not WBGT.

- **When a check fails,** show the engine's numbers with a note.
- **The estimate check is ±15%** around the median per-race prediction (±10% until 1 December 2026, widened after an AI estimate closer to the real time was rejected). This is a guardrail, not shown to athletes.
- **The goal range athletes see is at most ±7%** around the estimate. That applies to the AI range and to the engine's own range (`estimateGoalRange`), which today can exceed 7% when an athlete's races disagree. Phase 1 caps it.
- **The demo limits visitors by races added, not AI calls.** A demo visitor can add a small number of races of their own (proposed: 3). The AI calls those races and their plans trigger don't count per visitor. The deployment-wide daily cap and the API key's monthly spend limit stay as the hard stop. This changes the per-visitor call budget set in #46 (`DEMO_AI_PER_CLIENT_PER_DAY`), so phase 2 updates `api/_lib/demo.js` and `docs/deploy.md` with it.

### Still open

- The number of races a demo visitor can add (3 proposed).

## 12. Sources

- **Baker LB et al.** Normative data for regional sweat sodium concentration and whole-body sweating rate in athletes. *J Sports Sci* 2016;34(4):358–68. https://pubmed.ncbi.nlm.nih.gov/26070030/
- **Baker LB.** Sweating rate and sweat sodium concentration in athletes: a review of methodology and intra/interindividual variability. *Sports Med* 2017;47(S1):111–28. https://pubmed.ncbi.nlm.nih.gov/28332116/
- **Blythe DAJ, Király FJ.** Prediction and quantification of individual athletic performance of runners. *PLoS ONE* 2016;11(6):e0157257.
- **Crowell B.** From treadmill to trails: predicting performance of runners (preprint). *bioRxiv* 2021. https://www.biorxiv.org/content/10.1101/2021.04.03.438339v2
- **El Helou N et al.** Impact of environmental parameters on marathon running performance. *PLoS ONE* 2012;7(5):e37407. https://pubmed.ncbi.nlm.nih.gov/22649525/
- **Ely MR et al.** Impact of weather on marathon-running performance. *Med Sci Sports Exerc* 2007;39(3):487–93.
- **Genitrini M, Fritz J, Zimmermann G, Schwameder H.** Downhill sections are crucial for performance in trail running ultramarathons: a pacing strategy analysis. 2022. https://pmc.ncbi.nlm.nih.gov/articles/PMC9680470
- **GSSI.** The science of carbohydrate (2024), table 2: during-exercise carbohydrate needs for endurance athletes. https://performancepartner.gatorade.com/content/resources/pdfs/science-of-carbohydrate-2024.pdf
- **Guest NS et al.** ISSN position stand: caffeine and exercise performance. *J Int Soc Sports Nutr* 2021;18:1. https://doi.org/10.1186/s12970-020-00383-4
- **Hew-Butler T et al.** Statement of the 3rd International Exercise-Associated Hyponatremia Consensus Development Conference, Carlsbad 2015. *Br J Sports Med* 2015;49(22):1432. https://bjsm.bmj.com/content/49/22/1432
- **ITRA.** Km-effort and ITRA points. https://itra.run/About/DiscoverTrailRunning
- **Jeukendrup A.** A step towards personalized sports nutrition: carbohydrate intake during exercise. *Sports Med* 2014;44(S1):25–33. https://pubmed.ncbi.nlm.nih.gov/24791914/
- **Mantzios K et al.** Effects of weather parameters on endurance running performance: discipline-specific analysis of 1258 races. *Med Sci Sports Exerc* 2022;54(1):153–61. https://pmc.ncbi.nlm.nih.gov/articles/PMC8677617
- **McCubbin AJ.** Modelling sodium requirements of athletes across a variety of exercise scenarios: identifying when to test and target, or season to taste. *Eur J Sport Sci* 2023;23(6):992–1000. https://pubmed.ncbi.nlm.nih.gov/35616504/
- **Miall A, Costa RJS et al.** Two weeks of repetitive gut-challenge reduce exercise-associated gastrointestinal symptoms and malabsorption. *Scand J Med Sci Sports* 2018;28(2):630–40. https://pubmed.ncbi.nlm.nih.gov/28508559/
- **Ranchordas MK et al.** Normative data on regional sweat-sodium concentrations of professional male team-sport athletes. *J Int Soc Sports Nutr* 2017. https://doi.org/10.1186/s12970-017-0197-4
- **Ristanović et al.** Pacing of half-marathon and marathon finishers at the Vienna City Marathon. 2023.
- **Sawka MN et al.** ACSM position stand: exercise and fluid replacement. *Med Sci Sports Exerc* 2007;39(2):377–90. https://pubmed.ncbi.nlm.nih.gov/17277604/
- **Seffrin A, Villiger E, Andrade MS, et al.** Sex differences in marathon pacing: analysis of 873,000 Berlin marathon runners reveals men are twice as likely to "hit the wall". *Sci Rep* 2026;16:19529. https://doi.org/10.1038/s41598-026-56334-7
- **Smyth B.** Pacing at the start and end of the marathon in 1.7 million recreational runners. *J Sports Analytics* 2018. https://doi.org/10.3233/JSA-170205
- **Smyth B.** Fast starts = slow finishes (Chicago edition), *Running with Data*, 2016; reported by World Athletics, "Barry Smyth recreational runner analysis", 1 Nov 2016.
- **Smyth B et al.** Decoupling of internal and external workload during a marathon: an analysis of durability in 82,303 recreational runners. *Sports Med* 2022;52:2283–95. https://doi.org/10.1007/s40279-022-01680-5
- **Smyth B.** How recreational marathon runners hit the wall. *PLoS ONE* 2021;16(5):e0251513. https://pmc.ncbi.nlm.nih.gov/articles/PMC8133477
- **Smyth B, Muniz-Pumares D.** Calculation of critical speed from raw training data in recreational marathon runners. *Med Sci Sports Exerc* 2020;52(12):2637–45. https://pmc.ncbi.nlm.nih.gov/articles/PMC7664951
- **Suter D, Sousa CV, Hill L, Scheer V, Nikolaidis PT, Knechtle B.** Even pacing is associated with faster finishing times in ultramarathon distance trail running: the Ultra-Trail du Mont Blanc 2008–2019. *Int J Environ Res Public Health* 2020;17(19):7074. https://doi.org/10.3390/ijerph17197074
- **Tiller NB et al.** ISSN position stand: nutritional considerations for single-stage ultra-marathon training and racing. *J Int Soc Sports Nutr* 2019;16:50. https://doi.org/10.1186/s12970-019-0312-9
- **Vickers AJ, Vertosick EA.** An empirical study of race times in recreational endurance runners. *BMC Sports Sci Med Rehabil* 2016;8:26. https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509
- **Viribay A et al.** Effects of 120 g/h of carbohydrates intake during a mountain marathon on exercise-induced muscle damage in elite runners. *Nutrients* 2020;12(5):1367. https://pubmed.ncbi.nlm.nih.gov/32403259/
