// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import "../i18n/index.js";
import i18n from "../i18n/index.js";
import { REGISTRY, RULE_EVIDENCE, PLAN_EVIDENCE, evidenceFor } from "../evidence/registry.js";
import en from "../i18n/en/common.js";
import fr from "../i18n/fr/common.js";
import WhyLink from "../components/WhyLink.jsx";

const KINDS = ["position-stand", "meta-analysis", "rct", "observational", "review", "model", "heuristic"];

describe("evidence registry", () => {
  it("gives every entry a citation, a known kind, and a summary in both languages", () => {
    for (const [id, e] of Object.entries(REGISTRY)) {
      expect(e.citation, id).toBeTruthy();
      expect(KINDS, id).toContain(e.kind);
      expect(en.evidence.summary[id], `${id} en`).toBeTruthy();
      expect(fr.evidence.summary[id], `${id} fr`).toBeTruthy();
    }
    expect(Object.keys(en.evidence.summary).sort()).toEqual(Object.keys(REGISTRY).sort());
    expect(Object.keys(fr.evidence.summary).sort()).toEqual(Object.keys(REGISTRY).sort());
  });

  it("labels RaceIQ's own rules as heuristics, by id", () => {
    for (const [id, e] of Object.entries(REGISTRY)) expect(id.startsWith("raceiq-"), id).toBe(e.kind === "heuristic");
  });

  it("only maps rules to sources that exist", () => {
    for (const [key, ids] of Object.entries({ ...RULE_EVIDENCE, ...PLAN_EVIDENCE })) {
      for (const id of ids) expect(REGISTRY[id], `${key} → ${id}`).toBeTruthy();
    }
  });

  it("maps every finding and recommendation the rule engine can produce", () => {
    const src = ["src/utils/analysis.js", "src/utils/racePlan.js"].map((f) => readFileSync(f, "utf8")).join("\n");
    const keys = new Set([...src.matchAll(/key: "([a-z]+\.[a-zA-Z]+)"/g)].map((m) => m[1]));
    expect(keys.size).toBeGreaterThan(20);
    for (const key of keys) expect(RULE_EVIDENCE, key).toHaveProperty([key]);
  });

  it("cites at least one study for every claim that isn't a context note", () => {
    for (const [key, ids] of Object.entries(RULE_EVIDENCE)) {
      if (key.startsWith("context.")) continue;
      expect(ids.length, key).toBeGreaterThan(0);
    }
    expect(evidenceFor("nope")).toEqual([]);
  });
});

describe("WhyLink", () => {
  afterEach(() => { cleanup(); i18n.changeLanguage("en"); });

  it("renders nothing without sources", () => {
    const { container } = render(<WhyLink sources={[]} />);
    expect(container.textContent).toBe("");
  });

  it("opens on click with each source's summary, citation and link, and closes on Escape", () => {
    render(<WhyLink sources={["jeukendrup2014", "raceiq-ultra-baseline"]} reason="You took 38 g/h in a 4-hour race." />);
    const button = screen.getByRole("button", { name: /sources for this suggestion/i });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(dialog.textContent).toContain("You took 38 g/h in a 4-hour race.");
    expect(dialog.textContent).toContain(en.evidence.summary.jeukendrup2014);
    expect(dialog.textContent).toContain("Sports Med 2014");
    expect(screen.getByRole("link", { name: /read the source/i }).getAttribute("href")).toBe(REGISTRY.jeukendrup2014.url);
    // A heuristic says so and shows no citation.
    expect(dialog.textContent).toContain(en.evidence.heuristic);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button); // focus returns, and doesn't reopen it
  });

  it("stays open when a click lands on it after hover or focus opened it, and a second click closes it", () => {
    render(<WhyLink sources={["guest2021"]} />);
    const button = screen.getByRole("button");
    fireEvent.focus(button);       // a mouse click focuses first…
    fireEvent.click(button);       // …then clicks: it must stay open
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens on keyboard focus", () => {
    render(<WhyLink sources={["guest2021"]} />);
    fireEvent.focus(screen.getByRole("button"));
    expect(screen.getByRole("dialog").textContent).toContain(en.evidence.summary.guest2021);
  });

  it("speaks French", async () => {
    await i18n.changeLanguage("fr");
    render(<WhyLink sources={["guest2021"]} />);
    const button = screen.getByRole("button", { name: /sources de cette suggestion/i });
    expect(button.textContent).toBe("Pourquoi ?");
    fireEvent.click(button);
    expect(screen.getByRole("dialog").textContent).toContain(fr.evidence.summary.guest2021);
  });
});

describe("InfoTip", () => {
  it("opens its help on focus and on click, labelled for screen readers, and closes on Escape", async () => {
    const { default: InfoTip } = await import("../components/InfoTip.jsx");
    render(<InfoTip text="Fluid you can hold between stations." label="More about Carry capacity" />);
    const button = screen.getByRole("button", { name: "More about Carry capacity" });
    fireEvent.focus(button);
    expect(screen.getByRole("tooltip").textContent).toBe("Fluid you can hold between stations.");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole("tooltip")).toBeTruthy();
  });
});
