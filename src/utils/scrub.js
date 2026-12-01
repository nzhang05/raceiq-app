/*
  Linked course scrubbing on the plan page (docs/design-interactive-plan.md,
  section 2): the elevation profile, the map and the pacing table share one
  "km under the pointer", and a readout says what the plan expects there.
  Pure; the components only pass a km around.
*/

// The map position at `km` along a course path ([{ lat, lon, km }], as
// buildCoursePath stores it), interpolated between the two points around it.
export function pointOnPath(path, km) {
  if (!Array.isArray(path) || path.length < 2 || !Number.isFinite(km)) return null;
  if (km <= path[0].km) return { lat: path[0].lat, lon: path[0].lon };
  const last = path[path.length - 1];
  if (km >= last.km) return { lat: last.lat, lon: last.lon };
  let lo = 0, hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid].km <= km) lo = mid; else hi = mid;
  }
  const a = path[lo], b = path[hi];
  const t = b.km === a.km ? 0 : (km - a.km) / (b.km - a.km);
  return { lat: a.lat + t * (b.lat - a.lat), lon: a.lon + t * (b.lon - a.lon) };
}

// The km of the path point nearest to a map position, with its distance in
// metres (an equirectangular approximation: plenty at course scale).
export function nearestOnPath(path, lat, lon) {
  if (!Array.isArray(path) || !path.length) return null;
  const kx = Math.cos((lat * Math.PI) / 180) * 111320, ky = 110540;
  let best = null;
  for (const p of path) {
    const d = Math.hypot((p.lon - lon) * kx, (p.lat - lat) * ky);
    if (!best || d < best.metres) best = { km: p.km, metres: d };
  }
  return best;
}

// Elevation at `km`, interpolated across the course splits ({ km, elevM }).
function elevAt(splits, km) {
  const pts = (splits ?? []).filter((s) => s.elevM != null);
  if (!pts.length) return null;
  if (km <= pts[0].km) return pts[0].elevM;
  for (let i = 1; i < pts.length; i++) {
    if (km <= pts[i].km) {
      const a = pts[i - 1], b = pts[i];
      const t = b.km === a.km ? 0 : (km - a.km) / (b.km - a.km);
      return a.elevM + t * (b.elevM - a.elevM);
    }
  }
  return pts[pts.length - 1].elevM;
}

// Moving minutes from the start to `km` at the plan's paces. Each pacing row
// covers the distance since the row before it (the first, from the start).
// The pace solver starts at the course's first split rather than km 0, so the
// sum is scaled to land exactly on the plan's moving time at the finish.
function movingMinutesTo(pacing, km, movingMinutes) {
  const sumTo = (limit) => {
    let prev = 0, total = 0;
    for (const row of pacing ?? []) {
      if (limit <= prev) break;
      const len = Math.min(row.km, limit) - prev;
      if (len > 0) total += len * row.suggestedPace;
      prev = row.km;
    }
    return total;
  };
  const whole = sumTo(Infinity);
  const part = sumTo(km);
  return Number.isFinite(movingMinutes) && whole > 0 ? (part / whole) * movingMinutes : part;
}

const pad = (n) => String(n).padStart(2, "0");

// "HH:MM" plus whole days, from a start time of day ("06:00") and minutes after it.
function clockAfter(startTimeOfDay, minutes) {
  const m = /^(\d{1,2}):(\d{2})/.exec(startTimeOfDay ?? "");
  if (!m) return null;
  const abs = Number(m[1]) * 60 + Number(m[2]) + minutes;
  const mins = Math.round(abs) % 1440;
  return { clock: `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`, dayOffset: Math.floor(Math.round(abs) / 1440) };
}

/*
  What the plan expects at `km`:
    km, elevM, gradePct  — the course there (grade from the pacing row it's in)
    elapsedMinutes       — moving time so far plus the stops already passed
    timeOfDay            — { clock, dayOffset } with a start time, else null
    carbsG               — carbs eaten so far at the plan's hourly target
    nextStation          — { name, km, inKm } for the next aid station, or null
*/
export function pointReadout(plan, km) {
  if (!plan?.course || !Number.isFinite(km)) return null;
  const pacing = plan.pacing ?? [];
  const row = pacing.find((r) => km <= r.km) ?? pacing[pacing.length - 1];
  const stations = (plan.stations ?? plan.course.stations ?? []).filter((s) => Number.isFinite(s.km));
  const stopped = stations.filter((s) => s.km < km).reduce((sum, s) => sum + (s.stopMinutes || 0), 0);
  const moving = movingMinutesTo(pacing, km, plan.movingMinutes);
  const elapsed = moving + stopped;
  const next = stations.find((s) => s.km > km + 1e-9);
  const elev = elevAt(plan.course.splits, km);
  const carbsRate = plan.nutrition?.carbsTargetNum;
  return {
    km: Math.round(km * 10) / 10,
    elevM: elev != null ? Math.round(elev) : null,
    gradePct: row?.gradePct ?? null,
    elapsedMinutes: Math.round(elapsed),
    timeOfDay: plan.startTimeOfDay ? clockAfter(plan.startTimeOfDay, elapsed) : null,
    carbsG: Number.isFinite(carbsRate) ? Math.round((carbsRate * moving) / 60) : null,
    nextStation: next ? { name: next.name, km: next.km, inKm: Math.round((next.km - km) * 10) / 10 } : null,
  };
}
