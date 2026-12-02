import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expectedSchema, missingMigrations } from "../lib/schemaCheck.js";

const DIR = join(process.cwd(), "supabase/migrations");
const files = Object.fromEntries(readdirSync(DIR).filter((f) => f.endsWith(".sql")).map((f) => [f, readFileSync(join(DIR, f), "utf8")]));

describe("the migrations the app checks for", () => {
  it("reads every table and column each migration creates", () => {
    const schema = expectedSchema(files);
    const find = (m, t) => schema.find((e) => e.migration === m && e.table === t)?.columns;
    expect(find("0001_auth_and_profiles.sql", "profiles")).toEqual(expect.arrayContaining(["id", "units", "migrated_local", "updated_at"]));
    expect(find("0001_auth_and_profiles.sql", "races")).toEqual(["id", "user_id", "name", "sport", "date", "data", "created_at", "updated_at"]);
    expect(find("0002_locale.sql", "profiles")).toEqual(["locale"]);
    expect(find("0003_race_plans.sql", "race_plans")).toEqual(["id", "user_id", "group_id", "version", "race_id", "name", "race_date", "sport", "data", "created_at", "updated_at"]);
  });

  it("covers every migration file, so a new one in another shape fails here until the check understands it", () => {
    const covered = new Set(expectedSchema(files).map((e) => e.migration));
    for (const f of Object.keys(files)) expect(covered.has(f), f).toBe(true);
  });
});

describe("every migration is safe to re-run", () => {
  for (const [name, raw] of Object.entries(files)) {
    it(name, () => {
      const sql = raw.replace(/--[^\n]*/g, "").toLowerCase();
      for (const m of sql.matchAll(/create table (?!if not exists)/g)) throw new Error(`${name}: create table without if not exists at ${m.index}`);
      for (const m of sql.matchAll(/create (unique )?index (?!if not exists)/g)) throw new Error(`${name}: create index without if not exists at ${m.index}`);
      for (const m of sql.matchAll(/add column (?!if not exists)/g)) throw new Error(`${name}: add column without if not exists at ${m.index}`);
      for (const m of sql.matchAll(/create function/g)) throw new Error(`${name}: create function without or replace at ${m.index}`);
      for (const m of sql.matchAll(/create trigger (\w+) [^;]*? on ([\w.]+)/g)) {
        expect(sql.slice(0, m.index), `${name}: trigger ${m[1]}`).toContain(`drop trigger if exists ${m[1]} on ${m[2]}`);
      }
      for (const m of sql.matchAll(/create policy ("[^"]+") on ([\w.]+)/g)) {
        expect(sql.slice(0, m.index), `${name}: policy ${m[1]}`).toContain(`drop policy if exists ${m[1]} on ${m[2]}`);
      }
    });
  }
});

describe("checking a database", () => {
  const fake = (errors) => ({
    from: (table) => ({
      select: (cols) => ({ limit: async () => ({ error: errors(table, cols) ?? null }) }),
    }),
  });

  it("names a migration whose column is missing (the 'locale' schema-cache error)", async () => {
    const db = fake((table, cols) => (table === "profiles" && cols === "locale" ? { code: "PGRST204", message: "Could not find the 'locale' column of 'profiles' in the schema cache" } : null));
    expect(await missingMigrations(db, expectedSchema(files))).toEqual(["0002_locale.sql"]);
  });

  it("names a migration whose table is missing", async () => {
    const db = fake((table) => (table === "race_plans" ? { code: "PGRST205" } : null));
    expect(await missingMigrations(db, expectedSchema(files))).toEqual(["0003_race_plans.sql"]);
  });

  it("doesn't blame a migration for being offline or refused", async () => {
    const db = fake(() => ({ code: "", message: "Failed to fetch" }));
    expect(await missingMigrations(db, expectedSchema(files))).toEqual([]);
  });
});
