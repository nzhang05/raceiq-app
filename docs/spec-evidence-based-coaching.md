# Evidence-based estimation, nutrition and coaching

Product spec, for review before any code. Owner's brief: the coaching, the finish-time estimates and the nutrition suggestions are the core of RaceIQ, and they aren't good enough yet. They should rest on science and studies.

## 1. Summary

RaceIQ already has the right architecture: the engine computes every number and Claude narrates (CLAUDE.md, rule 1). The weakness is what the engine computes. Several of its rules are rules of thumb with no source, a few contradict the literature, two numbers shown to athletes are invented, and one AI path computes a number itself.

This spec proposes four changes:

1. **An evidence registry.** Every rule the engine applies names its source, and the source travels with the finding to the UI and to Claude.
2. **A personal prediction model,** checked against the athlete's own results: an individual fatigue exponent, terrain from the course's own grade profile, a heat curve from race data, and an uncertainty band sized by measured error.
3. **Nutrition from position stands and the athlete,** not formulas: carbohydrate by duration and demonstrated tolerance, fluids by thirst and sweat rate, sodium as a range, caffeine per kilogram.
4. **A measurable coach:** pacing verdicts that know the distance, a test set graded against a rubric, and a review by a qualified professional before launch.

It ships in three phases (section 8). Phase 1 is a set of honesty fixes that can land in days.

## 2. What the product does today (audit)

Read from the code on `main`, 1 December 2026.

### 2.1 Finish-time estimate (`src/utils/racePlan.js`, `api/_lib/prompts.js`)

| Step | Today | Problem |
|---|---|---|
| Reference | The single same-sport race with the best field percentile. | A percentile measures the field as much as the athlete, ignores recency, and throws away every other race. |
| Distance | Riegel, fixed exponent 1.06 (runs), linear (rides). | Riegel is well calibrated up to the half marathon but underestimates marathon times (Vickers & Vertosick 2016). Exponents differ between runners (Blythe & Király 2016). |
| Climbing | +1 minute per 100 m of extra climb, total. | Far below any published equivalence. ITRA counts 100 m of climb as 1 km of flat; popular rules put it at 400–800 m (Crowell 2021). At 6 min/km that's 2.4–6 minutes per 100 m, not 1. Descent is ignored. |
| Heat | +2% per °C above 20 °C, nothing below. | A 1,258-race analysis put the optimum at 7.5–15 °C WBGT (about 10–17.5 °C air temperature), with performance falling 0.3–0.4% per °C WBGT outside it (Mantzios 2022). Marathons slow progressively as WBGT rises from 5 to 25 °C, more so for slower runners (Ely 2007), and the optimum depends on level (El Helou 2012). Today's onset at 20 °C is close, but its slope is several times steeper than anything in this data. The units differ (air temperature against WBGT), and the backtest will settle the slope. |
| AI estimate | Claude is asked to return `estimatedMinutes`, using the same rules of thumb as instructions. | **Breaks rule 1:** the model produces the headline number. Its reasoning can't be checked, and the grounding test doesn't cover it. |

Example: the owner's TDSL 30K was planned at 4:36 and run in 4:00, 15% off. One race proves nothing, but there is currently no way to know how wrong the estimator is on average, because nothing measures it.

### 2.2 Nutrition (`src/utils/fueling.js`)

| Item | Today | Problem |
|---|---|---|
| Carbs | Duration bands up to 80–120 g/h past 4 h. | The bands loosely follow Jeukendrup 2014, but the top band goes beyond the consensus ceiling of 90 g/h. The ISSN ultra position stand recommends 30–50 g/h for ultra racing (Tiller 2019). |
| "Peer average" | The debrief says athletes "at your level" average 15, 45, 72 or 90 g/h. | **Invented.** These are constants in the code with no data behind them. They should be removed now. |
| Sodium | 500 mg/h + 50 mg per °C above 15 °C. | No source. Sweat sodium varies about fourfold between athletes (Baker 2016), so a single formula can't be right for most people. |
| Fluids | 500 ml/h + 30 ml per °C above 15 °C. | No source, and no ceiling. Drinking beyond sweat loss causes exercise-associated hyponatremia; the consensus advice is to drink when thirsty (Hew-Butler 2015). |
| Caffeine | 200 mg flat for anything over an hour. | Evidence is per kilogram: 3–6 mg/kg (ISSN, Guest 2021). The profile already stores body mass, but the engine never reads it. |

### 2.3 Coaching (`src/utils/analysis.js`, `ratings.js`, prompts)

- **Pacing verdicts ignore distance.** Fade over 4% is "drift" and over 8% is "faded", whether the race was a 10K or a 100-miler.
- **Race "score".** The debrief's headline stat is `1000 + percentile × 9 + distance × 1.5`, an invented formula presented as a rating.
- **The coach has no science to cite.** The prompts forbid inventing numbers, which works, but they give the model no evidence to reason from. It can only restate the athlete's data, which is why answers feel generic.
- **The six rule-engine patterns** (pacing, heat, fuel, climbs, descents, stops) use thresholds that aren't sourced.

## 3. Principles

1. **Every rule has a source.** A threshold, coefficient or range in the engine either cites a study or position stand, or is marked `heuristic` with the reason. No unsourced constant reaches an athlete.
2. **The engine computes; Claude explains.** This stays absolute, and the estimate path is brought back under it.
3. **The athlete's own data beats the population, once there's enough of it.** Population evidence is the prior; the athlete's history moves it. Each output says which one it used, as `sources.*` already does for nutrition.
4. **Show uncertainty honestly.** A prediction comes with a range sized by measured error, not a fixed band.
5. **Safety outranks precision.** Where the evidence includes a harm (hyponatremia, heat illness, caffeine side effects), the safe advice wins, even if a number would look more precise.
6. **Say what we can't see.** RaceIQ has no training, heart-rate or sleep data. When the answer depends on them, the product says so.

## 4. The evidence registry

A small module, `src/evidence/registry.js`, with one entry per source:

```js
{
  id: "jeukendrup2014",
  citation: "Jeukendrup A. A step towards personalized sports nutrition: carbohydrate intake during exercise. Sports Med 2014;44(S1):25–33.",
  url: "https://doi.org/10.1007/s40279-014-0148-z",
  kind: "review",            // position-stand | meta-analysis | rct | observational | review | heuristic
  claims: { carbs_2_3h_gph: 60, carbs_over_2_5h_gph: 90 },
}
```

- **Engine rules read their constants from the registry,** so the number and its source can't drift apart.
- **Every finding and recommendation carries `evidence: [ids]`.**
- **The UI shows a "Why?" link** on each finding, recommendation and nutrition line. It opens the source: citation, link, and one plain sentence on what it found. English and French, through the catalogs.
- **Claude gets an `EVIDENCE` block** listing the sources behind the data it's narrating, with their claims. The model may cite a guideline's numbers because they're in the data block. The grounding test gains a second check: every source an answer names must be in that block.
- **Heuristics are labelled as such** and listed in a section of the deploy guide, so a reviewer can see what isn't backed yet.

## 5. Finish-time estimation

### 5.1 Model

All terms are computed by the engine. Claude receives the result and its parts.

1. **Every same-sport race contributes,** weighted by recency (a half-life of about 12 months, to be tuned by backtest) and by how comparable it is (distance ratio, terrain).
2. **Distance: an individual fatigue exponent.** With two or more races at different distances, fit the athlete's own power-law exponent: the Riegel form with *their* k. Performance is dominated by an individual power law (Blythe & Király 2016). With one race, use a population prior, and widen it past the half marathon, where Riegel is known to flatter (Vickers & Vertosick 2016).
3. **Terrain: the course's own grade profile.** Replace "1 min per 100 m" with the flat-equivalent distance the app already computes from point-level grade (`flatEquivalentKm`, the Strava/Minetti cost curve used for GAP), applied to both the reference races and the new course. Climbing and descending then cost the same in the estimate as they do in the debrief. Check the result against ITRA's km-effort as a sanity bound.
4. **Personal terrain factor.** With trail races in the history, measure how the athlete's flat-equivalent pace on trail compares with road. Some runners lose more on climbs than the cost curve predicts (technique, hiking), others less.
5. **Heat: a curve, not a step.** No penalty inside the optimum (about 10–17.5 °C air temperature), then slowing at a slope taken from race data (Mantzios 2022), larger for slower runners (Ely 2007). Humidity enters through an estimated WBGT where the forecast has it. The exact conversion is an open item (section 9).
6. **Uncertainty from backtesting.** Predict each of the athlete's past races from the ones before it, measure the error, and size the goal range (#22) from that error instead of from reference-race spread. Show the measured accuracy: "Predictions for your trail races have been within 6% on average."

### 5.2 The AI estimate

The AI estimate stops producing a number. The engine produces the estimate and its components (base, distance, terrain, heat, uncertainty), and Claude writes the one-sentence explanation from them. The grounding test then covers the estimate like every other AI surface.

### 5.3 Acceptance

A backtest harness (`npm run eval:prediction`) runs over the sample athletes, the fixtures and, locally, the owner's own races. It reports median and 90th-percentile absolute error, old model against new.

- **Ship gate:** the new model is better than the old on median error, overall and for trail.
- **Target:** within the range published models reach for the marathon from training data: about 8% average error from critical speed (Smyth & Muniz-Pumares 2020), and 5.2% once durability is added (Smyth et al. 2022).

## 6. Nutrition

### 6.1 Carbohydrate

| Duration | Guideline | Source |
|---|---|---|
| 30–75 min | Small amounts or mouth rinse | Jeukendrup 2014 |
| 1–2 h | Up to 30 g/h | Jeukendrup 2014 |
| 2–3 h | Up to 60 g/h, single source fine | Jeukendrup 2014 |
| Over 2.5 h | Up to 90 g/h, multiple transportable carbs (2:1 glucose:fructose) | Jeukendrup 2014 |
| Ultra (6 h+) | 30–50 g/h practical, from varied foods, with savoury options later | Tiller 2019 (ISSN) |

The duration bands are as tabulated in GSSI's 2024 summary of Jeukendrup 2014.

- **Target:** the athlete's proven tolerance, meaning the highest rate they sustained in a race without a fueling limiter (the existing `provenRates` logic), bounded by the band.
- **Above 90 g/h only for athletes who have logged it.** The evidence for 120 g/h comes from gut-trained elite runners and shows lower muscle-damage markers and internal load, not faster times (Viribay 2020). It is shown as "you've tolerated this; the evidence is limited", never as a default.
- **Gut training is advice, not a number:** two weeks of repeated carbohydrate intake during runs reduced GI symptoms (Miall/Costa 2018). It's suggested when the athlete's history shows low intake in long races.
- **Ultra conflict shown honestly.** Jeukendrup gives about 90 g/h for ultra-endurance; the ISSN ultra stand gives 30–50 g/h as a practical target. The plan shows both, anchored on what the athlete has managed.
- **The "peer average" line goes** (phase 1).

### 6.2 Fluids

- **Default advice: drink to thirst,** within 450–750 ml/h for long races (Tiller 2019; Hew-Butler 2015). A fixed volume isn't presented as a requirement.
- **Optional sweat test.** The athlete logs body mass before and after a long run, plus what they drank, and RaceIQ computes their sweat rate (ACSM 2007). With a sweat rate, the plan aims to keep losses under 2% of body mass without ever planning to drink more than is lost (ACSM 2007).
- **Hyponatremia note** on long events. Drinking beyond thirst is the main cause of exercise-associated hyponatremia (Hew-Butler 2015).

### 6.3 Sodium

- **A range, not a number.** Whole-body sweat sodium averages about 36 mmol/L (roughly 830 mg per litre of sweat), ranging from 18 to 71 mmol/L (about 420–1,630 mg/L) across 506 athletes (Baker 2016).
- **With a sweat rate:** loss per hour = sweat rate × concentration, shown as a range. A modelling study found that sodium needs depend mainly on how much of the sweat loss is replaced with fluid, and on sweat concentration. Targeted replacement was unnecessary in realistic marathon scenarios; it matters mainly in ultras (McCubbin 2023). RaceIQ applies the sodium range only to ultra plans, and for shorter races says "to taste".
- **Without a sweat rate:** sodium is shown as "depends on your sweat; here's how to find out", plus the athlete's own logged intake if they have one.
- **Cramps:** the evidence that sweat sodium causes cramps is equivocal (Ranchordas 2017), so RaceIQ doesn't claim it.

### 6.4 Caffeine

- **3 mg/kg by default,** within the ISSN's 3–6 mg/kg; possibly effective from 2 mg/kg (Guest 2021).
- **Needs body mass.** Without it, show mg/kg guidance instead of a total.
- **Late-race use in ultras,** especially overnight, per the ISSN ultra stand (Tiller 2019).
- **Never recommended above the athlete's logged use without a note** to try it in training first.

## 7. Coaching

### 7.1 Pacing verdicts by distance

- **Thresholds by distance and duration.** In Smyth's Chicago Marathon data, the fastest runners kept half-to-half variation under about 5% (reported by World Athletics, 2016). Across 1.7 million recreational marathoners, fast starts were associated with slower finishes (Smyth 2018). Hitting the wall, a sustained late slowdown, affected 28% of men and 17% of women (Smyth 2021). Fade thresholds become distance-specific, with the source named.
- **Ultras use their own norms.** A steady decline in GAP over 100 km is expected, not a limiter.

### 7.2 What the coach can draw on

- **The `EVIDENCE` block** (section 4) gives Claude the science behind each finding, so it can explain *why*: for example, "carbs under 30 g/h in a 4-hour race is below what Jeukendrup's guidelines suggest, and your pace dropped from km 28".
- **New prompt rule:** a mechanism may be stated only if the evidence block supports it; otherwise "tracks with". This extends the existing correlation rule.
- **Missing inputs become questions,** not guesses. When body mass, sweat rate, GI history or caffeine habit would change the advice, the coach asks for them and points to the profile.

### 7.3 The race score

Remove the invented rating or replace it with something defined. Options are in section 9.

### 7.4 Measuring the coach

- **A test set of about 40 cases** across sports, distances and data quality. Each has a short rubric written from the registry: what a correct answer must mention, what it must not claim, and which sources apply.
- **Graded on each prompt change:** grounding (existing), named sources present in the evidence block (new), and rubric score (graded by a model against the rubric, spot-checked by a person).
- **Before launch, a qualified reviewer** (sports dietitian or accredited coach) reads a sample of plans and debriefs and the registry. Their notes go into the registry.

## 8. Phases

### Phase 1: honesty fixes (days)

- Remove the invented "peer average".
- Bring the AI estimate under rule 1: the engine computes, Claude explains.
- Replace the climb rule with the course's flat-equivalent distance.
- Replace the heat step with the curve.
- Fix the over-4-hour carb band to the published ceiling, keeping proven tolerance above it.
- Caffeine in mg/kg when body mass is known.
- Fluids: thirst-led wording, the 450–750 ml/h range, and the hyponatremia note.
- Registry with ids on existing rules, "Why?" links in the UI, and heuristics labelled.

### Phase 2: personal model (1–2 weeks)

- Backtest harness, and an error report on the PR.
- Individual fatigue exponent, recency weighting, personal terrain factor.
- Goal range from backtest error.
- Sweat test and sodium range.
- Pacing thresholds by distance.

### Phase 3: coach (1–2 weeks)

- `EVIDENCE` block in every prompt, and source checks in the grounding test.
- The coach test set and rubric grading; re-record the demo (#26).
- Professional review, and registry updates from it.

Each phase gets its own design doc and PRs. Every sample race must still agree with the engine (rule 6), so sample verdicts and recordings are re-derived as the rules change.

## 9. Open questions for the owner

1. **The race score.** Remove it; replace it with field percentile, which is real data; or define a score from the prediction ("4% faster than predicted")?
2. **A professional reviewer.** Is there a sports dietitian or coach you could ask? Without one, the registry is still sourced, but nobody qualified has checked how it's applied.
3. **Body mass.** Fine to ask for it in the plan form when it's missing, since caffeine and sweat rate depend on it?
4. **Cycling.** Most of these sources study running. Should phase 1–2 be running-first, with cycling kept on today's rules and labelled as such until a cycling pass?
5. **Heat input.** The forecast has temperature and sometimes humidity. Should an estimated WBGT be used (more accurate, but an approximation), or should we stay with air temperature from the race-data curves?
6. **Citations in the UI.** A "Why?" link per finding (proposed), or a single "How RaceIQ works" page with all sources?

## 10. Sources

- **Baker LB et al.** Normative data for regional sweat sodium concentration and whole-body sweating rate in athletes. *J Sports Sci* 2016;34(4):358–68. https://pubmed.ncbi.nlm.nih.gov/26070030/
- **Baker LB.** Sweating rate and sweat sodium concentration in athletes: a review of methodology and intra/interindividual variability. *Sports Med* 2017;47(S1):111–28. https://pubmed.ncbi.nlm.nih.gov/28332116/
- **Blythe DAJ, Király FJ.** Prediction and quantification of individual athletic performance of runners. *PLoS ONE* 2016;11(6):e0157257.
- **Crowell B.** From treadmill to trails: predicting performance of runners (preprint). *bioRxiv* 2021. https://www.biorxiv.org/content/10.1101/2021.04.03.438339v2
- **El Helou N et al.** Impact of environmental parameters on marathon running performance. *PLoS ONE* 2012;7(5):e37407. https://pubmed.ncbi.nlm.nih.gov/22649525/
- **Ely MR et al.** Impact of weather on marathon-running performance. *Med Sci Sports Exerc* 2007;39(3):487–93.
- **GSSI.** The science of carbohydrate (2024), table 2: during-exercise carbohydrate needs for endurance athletes. https://performancepartner.gatorade.com/content/resources/pdfs/science-of-carbohydrate-2024.pdf
- **Guest NS et al.** ISSN position stand: caffeine and exercise performance. *J Int Soc Sports Nutr* 2021;18:1. https://doi.org/10.1186/s12970-020-00383-4
- **Hew-Butler T et al.** Statement of the 3rd International Exercise-Associated Hyponatremia Consensus Development Conference, Carlsbad 2015. *Br J Sports Med* 2015;49(22):1432. https://bjsm.bmj.com/content/49/22/1432
- **ITRA.** Km-effort and ITRA points. https://itra.run/About/DiscoverTrailRunning
- **Jeukendrup A.** A step towards personalized sports nutrition: carbohydrate intake during exercise. *Sports Med* 2014;44(S1):25–33. https://pubmed.ncbi.nlm.nih.gov/24791914/
- **Mantzios K et al.** Effects of weather parameters on endurance running performance: discipline-specific analysis of 1258 races. *Med Sci Sports Exerc* 2022;54(1):153–61. https://pmc.ncbi.nlm.nih.gov/articles/PMC8677617
- **McCubbin AJ.** Modelling sodium requirements of athletes across a variety of exercise scenarios: identifying when to test and target, or season to taste. *Eur J Sport Sci* 2023;23(6):992–1000. https://pubmed.ncbi.nlm.nih.gov/35616504/
- **Miall A, Costa RJS et al.** Two weeks of repetitive gut-challenge reduce exercise-associated gastrointestinal symptoms and malabsorption. *Scand J Med Sci Sports* 2018;28(2):630–40. https://pubmed.ncbi.nlm.nih.gov/28508559/
- **Ranchordas MK et al.** Normative data on regional sweat-sodium concentrations of professional male team-sport athletes. *J Int Soc Sports Nutr* 2017. https://doi.org/10.1186/s12970-017-0197-4
- **Sawka MN et al.** ACSM position stand: exercise and fluid replacement. *Med Sci Sports Exerc* 2007;39(2):377–90. https://pubmed.ncbi.nlm.nih.gov/17277604/
- **Smyth B.** Pacing at the start and end of the marathon in 1.7 million recreational runners. *J Sports Analytics* 2018. https://doi.org/10.3233/JSA-170205
- **Smyth B.** Fast starts = slow finishes (Chicago edition), *Running with Data*, 2016; reported by World Athletics, "Barry Smyth recreational runner analysis", 1 Nov 2016.
- **Smyth B et al.** Decoupling of internal and external workload during a marathon: an analysis of durability in 82,303 recreational runners. *Sports Med* 2022;52:2283–95. https://doi.org/10.1007/s40279-022-01680-5
- **Smyth B.** How recreational marathon runners hit the wall. *PLoS ONE* 2021;16(5):e0251513. https://pmc.ncbi.nlm.nih.gov/articles/PMC8133477
- **Smyth B, Muniz-Pumares D.** Calculation of critical speed from raw training data in recreational marathon runners. *Med Sci Sports Exerc* 2020;52(12):2637–45. https://pmc.ncbi.nlm.nih.gov/articles/PMC7664951
- **Tiller NB et al.** ISSN position stand: nutritional considerations for single-stage ultra-marathon training and racing. *J Int Soc Sports Nutr* 2019;16:50. https://doi.org/10.1186/s12970-019-0312-9
- **Vickers AJ, Vertosick EA.** An empirical study of race times in recreational endurance runners. *BMC Sports Sci Med Rehabil* 2016;8:26. https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509
- **Viribay A et al.** Effects of 120 g/h of carbohydrates intake during a mountain marathon on exercise-induced muscle damage in elite runners. *Nutrients* 2020;12(5):1367. https://pubmed.ncbi.nlm.nih.gov/32403259/
