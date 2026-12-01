/*
  The evidence registry (docs/spec-evidence-based-coaching.md, section 5).

  One entry per source a RaceIQ rule rests on. Each has:
    citation  how to cite it (not translated: citations aren't)
    url       where to read it, when there's a stable link
    kind      position-stand | meta-analysis | rct | observational | review |
              model | heuristic
    claims    the numbers RaceIQ takes from it, so rules and prompts can read
              them from here instead of repeating them

  The plain-language summary for each entry is in the catalogs
  (evidence.summary.<id>, English and French), because it's shown to athletes.

  `heuristic` entries are RaceIQ's own rules of thumb with no study behind
  them yet. They're listed so the "Why?" popover can say so, and so a
  reviewer can see what still needs a source. Phases 1–3 of the spec replace
  most of them.

  RULE_EVIDENCE maps each rule-engine finding and recommendation key
  (src/utils/analysis.js, src/utils/racePlan.js) to its sources.
  PLAN_EVIDENCE does the same for the plan's lines (target, nutrition).
*/

export const REGISTRY = {
  // ---- Nutrition --------------------------------------------------------
  jeukendrup2014: {
    citation: "Jeukendrup A. A step towards personalized sports nutrition: carbohydrate intake during exercise. Sports Med 2014;44(Suppl 1):S25–33.",
    url: "https://pubmed.ncbi.nlm.nih.gov/24791914/",
    kind: "review",
    claims: { carbs_1_2h_gph: 30, carbs_2_3h_gph: 60, carbs_over_2_5h_gph: 90, single_source_max_gph: 60 },
  },
  gssi2024: {
    citation: "Gatorade Sports Science Institute. The science of carbohydrate (2024), table 2: during-exercise carbohydrate needs for endurance athletes.",
    url: "https://performancepartner.gatorade.com/content/resources/pdfs/science-of-carbohydrate-2024.pdf",
    kind: "review",
    claims: {},
  },
  tiller2019: {
    citation: "Tiller NB, Roberts JD, Beasley L, et al. International Society of Sports Nutrition position stand: nutritional considerations for single-stage ultra-marathon training and racing. J Int Soc Sports Nutr 2019;16:50.",
    url: "https://doi.org/10.1186/s12970-019-0312-9",
    kind: "position-stand",
    claims: { ultra_carbs_low_gph: 30, ultra_carbs_high_gph: 50, fluids_low_mlph: 450, fluids_high_mlph: 750 },
  },
  viribay2020: {
    citation: "Viribay A, Arribalzaga S, Mielgo-Ayuso J, et al. Effects of 120 g/h of carbohydrates intake during a mountain marathon on exercise-induced muscle damage in elite runners. Nutrients 2020;12(5):1367.",
    url: "https://pubmed.ncbi.nlm.nih.gov/32403259/",
    kind: "rct",
    claims: { high_carbs_gph: 120 },
  },
  miall2018: {
    citation: "Miall A, Khoo A, Rauch C, et al. Two weeks of repetitive gut-challenge reduce exercise-associated gastrointestinal symptoms and malabsorption. Scand J Med Sci Sports 2018;28(2):630–40.",
    url: "https://pubmed.ncbi.nlm.nih.gov/28508559/",
    kind: "rct",
    claims: {},
  },
  guest2021: {
    citation: "Guest NS, VanDusseldorp TA, Nelson MT, et al. International Society of Sports Nutrition position stand: caffeine and exercise performance. J Int Soc Sports Nutr 2021;18:1.",
    url: "https://doi.org/10.1186/s12970-020-00383-4",
    kind: "position-stand",
    claims: { caffeine_low_mgkg: 3, caffeine_high_mgkg: 6, caffeine_min_mgkg: 2 },
  },
  acsm2007: {
    citation: "Sawka MN, Burke LM, Eichner ER, et al. American College of Sports Medicine position stand: exercise and fluid replacement. Med Sci Sports Exerc 2007;39(2):377–90.",
    url: "https://pubmed.ncbi.nlm.nih.gov/17277604/",
    kind: "position-stand",
    claims: { max_body_mass_loss_pct: 2 },
  },
  hewbutler2015: {
    citation: "Hew-Butler T, Rosner MH, Fowkes-Godek S, et al. Statement of the 3rd International Exercise-Associated Hyponatremia Consensus Development Conference, Carlsbad, California, 2015. Br J Sports Med 2015;49(22):1432.",
    url: "https://bjsm.bmj.com/content/49/22/1432",
    kind: "position-stand",
    claims: {},
  },
  baker2016: {
    citation: "Baker LB, Barnes KA, Anderson ML, Passe DH, Stofan JR. Normative data for regional sweat sodium concentration and whole-body sweating rate in athletes. J Sports Sci 2016;34(4):358–68.",
    url: "https://pubmed.ncbi.nlm.nih.gov/26070030/",
    kind: "observational",
    claims: { sweat_na_mean_mmol: 35.9, sweat_na_low_mmol: 18.2, sweat_na_high_mmol: 70.8 },
  },
  mccubbin2023: {
    citation: "McCubbin AJ. Modelling sodium requirements of athletes across a variety of exercise scenarios: identifying when to test and target, or season to taste. Eur J Sport Sci 2023;23(6):992–1000.",
    url: "https://pubmed.ncbi.nlm.nih.gov/35616504/",
    kind: "model",
    claims: {},
  },

  // ---- Prediction ---------------------------------------------------------
  riegel1981: {
    citation: "Riegel PS. Athletic records and human endurance. American Scientist 1981;69(3):285–90.",
    url: null,
    kind: "model",
    claims: { exponent: 1.06 },
  },
  vickers2016: {
    citation: "Vickers AJ, Vertosick EA. An empirical study of race times in recreational endurance runners. BMC Sports Sci Med Rehabil 2016;8:26.",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509",
    kind: "observational",
    claims: {},
  },
  blythe2016: {
    citation: "Blythe DAJ, Király FJ. Prediction and quantification of individual athletic performance of runners. PLoS ONE 2016;11(6):e0157257.",
    url: "https://doi.org/10.1371/journal.pone.0157257",
    kind: "observational",
    claims: {},
  },
  itra: {
    citation: "International Trail Running Association. Km-effort: distance plus one km per 100 m of elevation gain.",
    url: "https://itra.run/About/DiscoverTrailRunning",
    kind: "model",
    claims: { km_per_100m_climb: 1 },
  },
  crowell2021: {
    citation: "Crowell B. From treadmill to trails: predicting performance of runners. bioRxiv 2021 (preprint).",
    url: "https://www.biorxiv.org/content/10.1101/2021.04.03.438339v2",
    kind: "model",
    claims: { flat_m_per_100m_climb_low: 400, flat_m_per_100m_climb_high: 800 },
  },
  minetti2002: {
    citation: "Minetti AE, Moia C, Roi GS, Susta D, Ferretti G. Energy cost of walking and running at extreme uphill and downhill slopes. J Appl Physiol 2002;93(3):1039–46.",
    url: null,
    kind: "rct",
    claims: {},
  },
  mantzios2022: {
    citation: "Mantzios K, Ioannou LG, Panagiotaki Z, et al. Effects of weather parameters on endurance running performance: discipline-specific analysis of 1258 races. Med Sci Sports Exerc 2022;54(1):153–61.",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8677617",
    kind: "observational",
    claims: { optimum_air_low_c: 10, optimum_air_high_c: 17.5, decline_pct_per_c_wbgt_low: 0.3, decline_pct_per_c_wbgt_high: 0.4 },
  },
  ely2007: {
    citation: "Ely MR, Cheuvront SN, Roberts WO, Montain SJ. Impact of weather on marathon-running performance. Med Sci Sports Exerc 2007;39(3):487–93.",
    url: null,
    kind: "observational",
    claims: {},
  },

  // ---- Pacing -------------------------------------------------------------
  smyth2018: {
    citation: "Smyth B. Pacing at the start and end of the marathon in 1.7 million recreational runners. J Sports Analytics 2018.",
    url: "https://doi.org/10.3233/JSA-170205",
    kind: "observational",
    claims: {},
  },
  smyth2021: {
    citation: "Smyth B. How recreational marathon runners hit the wall: a large-scale data analysis of late-race pacing collapse in the marathon. PLoS ONE 2021;16(5):e0251513.",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8133477",
    kind: "observational",
    claims: { wall_men_pct: 28, wall_women_pct: 17 },
  },
  smythChicago2016: {
    citation: "Smyth B. Fast starts = slow finishes (Chicago edition). Running with Data, 2016; reported by World Athletics, 1 November 2016.",
    url: null,
    kind: "observational",
    claims: { even_split_pct: 2, fastest_runners_pct: 5 },
  },
  seffrin2026: {
    citation: "Seffrin A, Villiger E, Andrade MS, et al. Sex differences in marathon pacing: analysis of 873,000 Berlin marathon runners reveals men are twice as likely to \"hit the wall\". Sci Rep 2026;16:19529.",
    url: "https://doi.org/10.1038/s41598-026-56334-7",
    kind: "observational",
    claims: { wall_pct: 20, mean_slowdown_men_pct: 10.73, mean_slowdown_women_pct: 8.34 },
  },
  ristanovic2023: {
    citation: "Ristanović et al. Pacing of half-marathon and marathon finishers at the Vienna City Marathon. 2023.",
    url: null,
    kind: "observational",
    claims: {},
  },
  suter2020: {
    citation: "Suter D, Sousa CV, Hill L, Scheer V, Nikolaidis PT, Knechtle B. Even pacing is associated with faster finishing times in ultramarathon distance trail running: the Ultra-Trail du Mont Blanc 2008–2019. Int J Environ Res Public Health 2020;17(19):7074.",
    url: "https://doi.org/10.3390/ijerph17197074",
    kind: "observational",
    claims: {},
  },
  genitrini2022: {
    citation: "Genitrini M, Fritz J, Zimmermann G, Schwameder H. Downhill sections are crucial for performance in trail running ultramarathons: a pacing strategy analysis. 2022.",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9680470",
    kind: "observational",
    claims: {},
  },

  // ---- RaceIQ heuristics (no study behind them yet) -----------------------
  "raceiq-short-race-pacing": {
    citation: "RaceIQ rule: below 30 km, the marathon's drift and wall cut-offs (10% and 20%) are scaled by 0.75, because shorter races are paced more evenly.",
    url: null, kind: "heuristic", claims: { below_km: 30, scale: 0.75 },
  },
  "raceiq-section-drift": {
    citation: "RaceIQ rule: within one fuelling section, pace more than 8% slower at its end than its start is a slowdown, and 4% or less is held.",
    url: null, kind: "heuristic", claims: { slowed_pct: 8, held_pct: 4 },
  },
  "raceiq-ride-baseline": {
    citation: "RaceIQ rule: pacing research is on runners, so a ride's second-half fade is compared with the athlete's other rides in the same sport; 5 points beyond their worst or best is clearly worse or better.",
    url: null, kind: "heuristic", claims: { margin_pct: 5 },
  },
  "raceiq-ultra-baseline": {
    citation: "RaceIQ rule: an ultra's second-half fade is compared with the athlete's other ultras; 5 points beyond their worst or best is clearly worse or better.",
    url: null, kind: "heuristic", claims: { margin_pct: 5 },
  },
  "raceiq-heat-thresholds": {
    citation: "RaceIQ rule: heat is flagged when the race reached 24 °C, warmed by 3 °C or more, and faded.",
    url: null, kind: "heuristic", claims: { hot_c: 24, rise_c: 3 },
  },
  "raceiq-climb-threshold": {
    citation: "RaceIQ rule: climbs are matched when grade-adjusted pace on them is within 8% of the flats.",
    url: null, kind: "heuristic", claims: { matched_pct: 8 },
  },
  "raceiq-stop-threshold": {
    citation: "RaceIQ rule: stops are flagged at 3 minutes or more and 5% or more of the race.",
    url: null, kind: "heuristic", claims: { min_sec: 180, min_pct: 5 },
  },
};

const PACING_HELD = ["smythChicago2016", "smyth2018"];
const PACING_FADE = ["seffrin2026", "smyth2021", "ristanovic2023", "raceiq-short-race-pacing"];
const PACING_ULTRA = ["suter2020", "raceiq-ultra-baseline"];
const HEAT = ["mantzios2022", "ely2007", "raceiq-heat-thresholds"];
const CARBS = ["jeukendrup2014", "gssi2024", "tiller2019"];
const CLIMB = ["minetti2002", "raceiq-climb-threshold"];

export const RULE_EVIDENCE = {
  "pacing.negative": PACING_HELD,
  "pacing.even": PACING_HELD,
  "pacing.steady": PACING_HELD,
  "pacing.controlled": ["seffrin2026", "smythChicago2016", "raceiq-short-race-pacing"],
  "pacing.drift": PACING_FADE,
  "pacing.faded": PACING_FADE,
  "pacing.ultraBetter": PACING_ULTRA,
  "pacing.ultraTypical": PACING_ULTRA,
  "pacing.ultraWorse": PACING_ULTRA,
  "pacing.ultraNoBaseline": PACING_ULTRA,
  "pacing.rideBetter": ["raceiq-ride-baseline"],
  "pacing.rideTypical": ["raceiq-ride-baseline"],
  "pacing.rideWorse": ["raceiq-ride-baseline"],
  "pacing.rideNoBaseline": ["raceiq-ride-baseline"],
  "rec.openEasier": ["smyth2018", "seffrin2026"],
  "rec.evenStart": ["smyth2018", "smyth2021"],

  "heat.tracked": HEAT,
  "heat.cool": HEAT,
  "rec.heatPlan": ["mantzios2022", "ely2007"],
  "rec.heatStart": ["mantzios2022", "ely2007"],
  "rec.preCool": ["mantzios2022", "ely2007"],

  "fuel.light": CARBS,
  "fuel.matched": CARBS,
  "rec.raiseCarbs": [...CARBS, "miall2018"],
  "rec.fuelEarly": CARBS,
  "rec.holdCarbs": CARBS,
  "section.fuelDropped": [...CARBS, "raceiq-section-drift"],
  "section.fuelledClose": [...CARBS, "raceiq-section-drift"],
  "section.fluidFell": ["acsm2007", "hewbutler2015"],

  "climb.costly": CLIMB,
  "climb.matched": CLIMB,
  "descent.efficient": ["minetti2002", "genitrini2022"],
  "rec.climbIntervals": CLIMB,
  "rec.climbByEffort": ["minetti2002", "itra"],

  "stops.long": ["raceiq-stop-threshold"],
  "rec.aidStations": ["raceiq-stop-threshold"],

  // Context notes describe missing data, not a claim, so they cite nothing.
  "context.noElevation": [],
  "context.noFueling": [],
  "context.noSplits": [],
  "context.thinData": [],
};

export const PLAN_EVIDENCE = {
  target: ["riegel1981", "vickers2016", "minetti2002", "itra", "mantzios2022"],
  carbs: [...CARBS, "viribay2020"],
  sodium: ["baker2016", "mccubbin2023"],
  sweatRate: ["acsm2007", "baker2016"],
  fluids: ["hewbutler2015", "tiller2019", "acsm2007"],
  caffeine: ["guest2021"],
  fuelingContext: ["jeukendrup2014", "gssi2024"],
};

// The sources for a rule key (or plan line), in registry order of listing.
export function evidenceFor(key) {
  return RULE_EVIDENCE[key] ?? PLAN_EVIDENCE[key] ?? [];
}

export const isHeuristic = (id) => REGISTRY[id]?.kind === "heuristic";

/*
  The EVIDENCE block each AI surface receives (spec, section 8). Claude may
  state a guideline, threshold or mechanism only when one of these supports
  it, and cites it by id; the API drops any id it wasn't given.
*/
export const PROMPT_EVIDENCE = {
  debrief: ["jeukendrup2014", "tiller2019", "hewbutler2015", "baker2016", "mantzios2022", "ely2007", "smyth2018", "smyth2021", "smythChicago2016", "seffrin2026", "suter2020", "minetti2002", "genitrini2022"],
  plan: ["jeukendrup2014", "tiller2019", "viribay2020", "hewbutler2015", "acsm2007", "guest2021", "mantzios2022", "smyth2018", "minetti2002", "itra"],
  coach: ["jeukendrup2014", "tiller2019", "miall2018", "hewbutler2015", "guest2021", "mantzios2022", "ely2007", "smyth2018", "smyth2021", "smythChicago2016", "seffrin2026", "suter2020", "minetti2002", "vickers2016", "blythe2016"],
};

