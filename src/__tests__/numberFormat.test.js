import { describe, it, expect } from "vitest";
import i18n from "../i18n/index.js";
import { resources } from "../i18n/resources.js";

// i18next separates number() options with ";". With "," it silently drops
// the formatting and prints the raw float ("11.623076923076923% grade").
function walk(obj, path = [], out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "string") out.push([[...path, k].join("."), v]);
    else if (v && typeof v === "object") walk(v, [...path, k], out);
  }
  return out;
}

describe("number formatting in the catalogs", () => {
  const strings = Object.entries(resources).flatMap(([lng, nss]) => walk(nss, [lng]));

  it("separates number() options with ';', never ','", () => {
    const bad = strings.filter(([, s]) => /number\([^)]*,[^)]*\)/.test(s)).map(([k]) => k);
    expect(bad).toEqual([]);
  });

  it("rounds a climb grade to one decimal", async () => {
    await i18n.changeLanguage("en");
    const body = i18n.t("climb.matched.body", { ns: "debrief", grade: 11.623076923076923, deltaPct: 3.4 });
    expect(body).toContain("11.6% grade");
    expect(body).not.toContain("11.623");
  });
});
