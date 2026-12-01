/*
  How the plan shows fluids and caffeine (view and PDF read the same text).

  Fluids: the athlete's own rate when they have one; otherwise "to thirst"
  with the usual range, never a quota (registry: hewbutler2015, tiller2019).
  Caffeine: a total when body mass is known, and always the per-kg dose the
  evidence is written in (registry: guest2021).
*/
export function fluidsText(P, nutrition) {
  const [low, high] = nutrition.fluidsRangeMl ?? [450, 750];
  return nutrition.sources?.fluids === "generic"
    ? P("view.nutrition.fluidsThirst", { low, high })
    : `${nutrition.fluidsMlHr} ml`;
}

// Sodium: the athlete's own rate; for ultras, the fluid-matched estimate with
// its range across sweat types; otherwise "to taste".
export function sodiumText(P, nutrition) {
  const { sodiumMgHr, sodiumRangeMg } = nutrition;
  if (sodiumMgHr == null) return P("view.nutrition.sodiumToTaste");
  if (sodiumRangeMg) return P("view.nutrition.sodiumRange", { mg: sodiumMgHr, low: sodiumRangeMg[0], high: sodiumRangeMg[1] });
  return `${sodiumMgHr} mg`;
}

export function caffeineText(P, nutrition) {
  const { caffeineMg, caffeineMgPerKg } = nutrition;
  if (caffeineMg != null && caffeineMgPerKg != null) return P("view.nutrition.caffeineBoth", { mg: caffeineMg, mgkg: caffeineMgPerKg });
  if (caffeineMg != null) return `${caffeineMg} mg`;
  if (caffeineMgPerKg != null) return P("view.nutrition.caffeinePerKg", { mgkg: caffeineMgPerKg });
  return null;
}
