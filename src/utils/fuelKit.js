// Fuel-kit builder catalogue. Per-unit macros for the common things an endurance
// athlete actually carries, so the plan's abstract "carry 145 g carbs" can be
// assembled into "3 gels + 1 flask + 1 bar." Values are typical/representative —
// the point is planning, not label-accurate nutrition tracking.
// `label` is the English fallback and a readable identifier for this table; the
// UI renders t(`plan:fuelItem.${key}`) instead, so translations live in the
// catalogs alongside everything else.
export const FUEL_ITEMS = [
  { key: "gel",    label: "Energy gel",              carbs: 25, sodiumMg: 50,  fluidMl: 0 },
  { key: "flask",  label: "Flask w/ sports mix",     carbs: 40, sodiumMg: 400, fluidMl: 500 },
  { key: "bottle", label: "Water bottle",            carbs: 0,  sodiumMg: 0,   fluidMl: 500 },
  { key: "chews",  label: "Chews (packet)",          carbs: 45, sodiumMg: 100, fluidMl: 0 },
  { key: "bar",    label: "Energy bar",              carbs: 40, sodiumMg: 80,  fluidMl: 0 },
  { key: "banana", label: "Banana",                  carbs: 27, sodiumMg: 1,   fluidMl: 0 },
  { key: "salt",   label: "Salt / electrolyte tab",  carbs: 0,  sodiumMg: 250, fluidMl: 0 },
];

/*
  Sum the selected quantities into carb/sodium/fluid totals plus a flat item
  list. `custom` is the athlete's own items, added in the kit builder:
  [{ id, name, carbs, sodiumMg, fluidMl, qty }] (UI feedback, 1 December
  2026). They tally like the catalogue's and carry `custom: true` and their
  own name, since there's no translation for them.
*/
export function tallyKit(quantities, custom = []) {
  const totals = { carbsG: 0, sodiumMg: 0, fluidsMl: 0, count: 0 };
  const items = [];
  const add = (item, qty) => {
    totals.carbsG += item.carbs * qty;
    totals.sodiumMg += item.sodiumMg * qty;
    totals.fluidsMl += item.fluidMl * qty;
    totals.count += qty;
    items.push({ ...item, qty });
  };
  for (const item of FUEL_ITEMS) {
    const qty = quantities?.[item.key] || 0;
    if (qty > 0) add(item, qty);
  }
  for (const c of custom ?? []) {
    const qty = c.qty || 0;
    if (qty > 0) add({ key: c.id, name: c.name, custom: true, carbs: num(c.carbs), sodiumMg: num(c.sodiumMg), fluidMl: num(c.fluidMl) }, qty);
  }
  return { totals, items };
}
const num = (v) => (Number(v) > 0 ? Number(v) : 0);

// A custom item from the kit builder's form, or null when it has no name or
// nothing in it worth counting.
export function makeCustomItem({ name, carbs, sodiumMg, fluidMl }, id) {
  const clean = String(name ?? "").trim().slice(0, 40);
  if (!clean) return null;
  const item = { id, name: clean, carbs: num(carbs), sodiumMg: num(sodiumMg), fluidMl: num(fluidMl), qty: 1 };
  return item.carbs || item.sodiumMg || item.fluidMl ? item : null;
}

// Look up an item definition by key. Drop bags store bare `{ gel: 4 }` maps, so
// anything reading them back needs this to recover the macros.
export function fuelItem(key) {
  return FUEL_ITEMS.find((i) => i.key === key) ?? null;
}

/*
  Tally the fuel staged in drop bags across the whole race, plus a per-bag
  breakdown for the crew sheet.

  The distinction that matters on an ultra: what's *on your body* (the kit
  builder) versus what's *waiting for you* (this). Adding them together would
  tell an athlete they have 900 g of carbs when 700 of it is in a truck.
*/
export function tallyDropBags(stations) {
  const bags = [];
  const totals = { carbsG: 0, sodiumMg: 0, fluidsMl: 0, count: 0, gearCount: 0 };

  for (const station of stations ?? []) {
    if (!station.dropBag) continue;
    const { totals: bagTotals, items } = tallyKit(station.dropBag.items ?? {});
    const gear = station.dropBag.gear ?? [];
    bags.push({
      km: station.km,
      name: station.name,
      crewAccess: station.crewAccess === true,
      items,
      gear,
      notes: station.dropBag.notes ?? "",
      totals: bagTotals,
    });
    totals.carbsG += bagTotals.carbsG;
    totals.sodiumMg += bagTotals.sodiumMg;
    totals.fluidsMl += bagTotals.fluidsMl;
    totals.count += bagTotals.count;
    totals.gearCount += gear.length;
  }

  return { bags, totals };
}

/*
  Hourly rates from what an athlete remembers eating and drinking in a race
  ("3 gels, a bar, 2 bottles"), for those who don't know their g/h (UI
  feedback, 1 December 2026). `extraFluidMl` is drink taken at aid stations,
  as a total. Over the elapsed finish time, so the rates match what the rest
  of RaceIQ compares them with. Null when the finish time isn't known yet.
*/
export function ratesFromItems(quantities, extraFluidMl, finishMinutes) {
  if (!(finishMinutes > 0)) return null;
  const { totals } = tallyKit(quantities ?? {});
  const hours = finishMinutes / 60;
  const fluid = totals.fluidsMl + (Number(extraFluidMl) > 0 ? Number(extraFluidMl) : 0);
  return {
    carbsPerHr: Math.round(totals.carbsG / hours),
    sodiumPerHr: Math.round(totals.sodiumMg / hours),
    fluidsPerHr: Math.round(fluid / hours),
    count: totals.count,
  };
}
