export function parseClockToMinutes(clock) {
  // accepts "H:MM:SS" or "MM:SS"
  const parts = clock.split(":").map((p) => parseFloat(p) || 0);
  if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60;
  if (parts.length === 2) return parts[0] + parts[1] / 60;
  return parseFloat(clock) || 0;
}

/*
  A finish-time target as athletes type it, in minutes (0 when unreadable).
  Takes "4:30:00", "4h30", "4h" and a bare "4" (hours). Two parts are the
  ambiguous case: "4:30" on an ultra means 4½ hours, "52:00" on a 10K means
  52 minutes. With `nearMinutes` (the course estimate) the reading closer to it
  wins; without one, two parts mean hours and minutes, since nobody targets a
  race in minutes and seconds. Reading "4:30" as 4.5 minutes used to make typed
  targets silently wrong.
*/
export function parseTargetClock(input, nearMinutes = 0) {
  const s = String(input ?? "").trim().toLowerCase();
  if (!s) return 0;
  const hm = s.match(/^(\d+(?:[.,]\d+)?)\s*h\s*(\d{1,2})?\s*(?:min|m)?$/);
  if (hm) return parseFloat(hm[1].replace(",", ".")) * 60 + (hm[2] ? parseInt(hm[2], 10) : 0);
  if (!/^[\d:.,\s]+$/.test(s)) return 0;
  const parts = s.split(":").map((p) => parseFloat(p.replace(",", ".")));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60;
  if (parts.length === 2) {
    const hm = parts[0] * 60 + parts[1];
    const ms = parts[0] + parts[1] / 60;
    if (nearMinutes > 0 && ms > 0) {
      return Math.abs(Math.log(ms / nearMinutes)) < Math.abs(Math.log(hm / nearMinutes)) ? ms : hm;
    }
    return hm;
  }
  if (parts.length === 1) return parts[0] * 60;
  return 0;
}

// A target written out in full, H:MM:SS, so it reads one way only.
export function targetClockText(minutes) {
  const total = Math.round(minutes * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

// Date formatting follows the active locale — see src/i18n/format.js. Re-exported
// here so the many existing `from "../utils/time.js"` imports keep working.
export { fmtDate, shortDate, fmtTimeOfDay } from "../i18n/format.js";
