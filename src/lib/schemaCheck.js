/*
  Is the database up to date with supabase/migrations/?

  A migration that was never applied used to surface as a cryptic error the
  first time the app touched it ("Could not find the 'locale' column of
  'profiles' in the schema cache"). This reads the migration files themselves,
  so a new migration is covered with no list to maintain, and asks Supabase
  whether each table and column they create exists. The app names any missing
  migration in a banner (App.jsx).

  The parser understands the two shapes RaceIQ's migrations use:
    create table if not exists public.<table> ( <column> <type> …, … );
    alter table public.<table> add column if not exists <column> …;
*/

const IDENT = "[a-z_][a-z0-9_]*";
const NOT_COLUMNS = new Set(["unique", "primary", "constraint", "foreign", "check", "exclude"]);

// [{ migration, table, columns }] in file order, one entry per table a file
// creates or alters. `files` is { "0002_locale.sql": "<sql>", … }.
export function expectedSchema(files) {
  const out = [];
  for (const name of Object.keys(files).sort()) {
    const sql = files[name].replace(/--[^\n]*/g, "");
    const byTable = new Map();
    const add = (table, cols) => byTable.set(table, [...(byTable.get(table) ?? []), ...cols]);

    for (const m of sql.matchAll(new RegExp(`create table if not exists (?:public\\.)?(${IDENT})\\s*\\(([\\s\\S]*?)\\n\\);`, "gi"))) {
      const cols = splitTopLevel(m[2])
        .map((part) => part.trim().split(/\s+/)[0]?.toLowerCase())
        .filter((c) => c && new RegExp(`^${IDENT}$`).test(c) && !NOT_COLUMNS.has(c));
      add(m[1].toLowerCase(), cols);
    }
    for (const m of sql.matchAll(new RegExp(`alter table (?:public\\.)?(${IDENT})\\s+add column if not exists (${IDENT})`, "gi"))) {
      add(m[1].toLowerCase(), [m[2].toLowerCase()]);
    }
    for (const [table, columns] of byTable) out.push({ migration: name, table, columns });
  }
  return out;
}

// Split a column list on commas that aren't inside parentheses.
function splitTopLevel(s) {
  const parts = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

// PostgREST / Postgres codes for "that table or column isn't there".
const MISSING = new Set(["42703", "42P01", "PGRST204", "PGRST205"]);

// The migrations whose tables or columns the database lacks, in file order.
// Other errors (offline, permissions) don't count: this only names what it
// can prove is missing.
export async function missingMigrations(supabase, schema) {
  const results = await Promise.all(
    schema.map(async ({ migration, table, columns }) => {
      const { error } = await supabase.from(table).select(columns.join(",")).limit(0);
      return error && MISSING.has(String(error.code)) ? migration : null;
    })
  );
  return [...new Set(results.filter(Boolean))];
}

// The migration files, bundled as text by Vite.
export function bundledMigrations() {
  const raw = import.meta.glob("../../supabase/migrations/*.sql", { query: "?raw", import: "default", eager: true });
  return Object.fromEntries(Object.entries(raw).map(([path, sql]) => [path.split("/").pop(), sql]));
}
