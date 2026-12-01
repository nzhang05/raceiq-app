# Deploying RaceIQ

**Current deployment:** the full app (Supabase sign-in, live AI coach) runs at
<https://raceiq-app-mr8i.vercel.app>, deployed from `main`. A separate public
demo project, described below, is optional and not deployed yet.

RaceIQ deploys to Vercel as a static Vite build plus one serverless function
(`api/claude.js`). `vercel.json` holds the build settings, a 60-second cap on
the function, security headers, and a rewrite that serves `index.html` for
every page URL (`/races/…`, `/plan`, `/coach`), so reloading or opening a
shared link works. There are two ways to deploy it.

| | Public demo | Full app |
|---|---|---|
| Who it's for | Reviewers opening a link from the README | Athletes with accounts |
| Sign-in | None | Supabase (email or OAuth) |
| Data | Sample athlete, plus anything the visitor adds, kept in their browser | Per-user rows protected by row-level security |
| AI | Recorded answers for the sample races; live calls only within a budget you set | Live, per-user rate limit |

Both can be separate Vercel projects pointing at the same repo.

## Public demo

### 1. Create the project

1. In Vercel, choose **Add New → Project** and import `nzhang05/raceiq-app`.
2. Leave the framework preset as **Vite**. Build settings come from `vercel.json`.
3. Under **Environment Variables**, add:

   | Name | Value | Notes |
   |---|---|---|
   | `VITE_DEMO_MODE` | `true` | Read by the bundle at build time and by the function at runtime. |

   Leave `VITE_SUPABASE_*` unset. A demo build ignores them even when they're
   present, but leaving them out keeps it obvious.
4. Deploy. The demo works now: the debrief and the coach's suggested
   questions replay recorded answers for the sample athlete, and
   free-form questions get a "live questions are off" message.

`VITE_*` variables are inlined at build time, so redeploy after you change one.

### 2. Optional: a small live budget

To let visitors ask their own questions, give the demo its own key and a
budget:

1. In the [Anthropic Console](https://console.anthropic.com), create a separate
   workspace for the demo, set a **monthly spend limit** on it, and create an API
   key there. The spend limit is the real ceiling. The daily counter below only
   bounds a busy day.
2. Add to the Vercel project:

   | Name | Value | Notes |
   |---|---|---|
   | `ANTHROPIC_API_KEY` | `sk-ant-…` | The demo workspace key. **No `VITE_` prefix, ever.** |
   | `DEMO_AI_GLOBAL_PER_DAY` | `30` | Live calls for the whole deployment per UTC day. Must be above 0 for live calls. |
   | `DEMO_AI_PER_CLIENT_PER_DAY` | unset | Optional per-visitor cap per rolling 24 hours. Unset or `0` means none. |
   | `VITE_DEMO_MAX_RACES` | `3` (default) | How many races of their own a visitor can add. Build-time, like every `VITE_` variable. |

   The demo limits visitors by how many races they can add rather than by AI calls (issue #28; `docs/spec-evidence-based-coaching.md`, section 11).
3. Redeploy.

**What it costs.** The app calls Claude Opus 5 ($5 per million input tokens,
$25 per million output tokens, as of December 2026). A coach answer is capped
at 4,000 output tokens, roughly $0.05–0.15. A debrief or plan analysis is
capped at 16,000, about $0.45 at most. At 30 calls a day that's at most about
$13 a day per serverless instance. Because the counters are per instance, set
the workspace's monthly spend limit to what you're willing to spend (for
example $30). When the budget or the spend limit runs out, the debrief and
plan show the engine's own findings, and the coach shows an error and keeps
the visitor's question so they can try again later. Recorded answers for the
sample athlete keep working either way.

The counters live in memory (`api/_lib/demo.js`), so each serverless instance
keeps its own, and a cold start resets them. To get an exact global cap, move
them to a shared store such as Vercel KV or Upstash Redis.

Recorded answers are always used for the sample races, even with a budget, so
the first impression costs nothing.

### 3. Point the README at it

The README's live link currently points at the full app. If you deploy the
demo, link to it there as well, as the no-sign-up way in.

## Full app

1. Create a Supabase project and run the migrations in `supabase/migrations/`
   in order (SQL editor, or `supabase db push`).
2. In Supabase **Authentication → URL configuration**, add the Vercel URL to
   the allowed redirect URLs (needed for OAuth sign-in).
3. Create a Vercel project as above, with these variables instead:

   | Name | Notes |
   |---|---|
   | `VITE_SUPABASE_URL` | Public. |
   | `VITE_SUPABASE_ANON_KEY` | Public by design. Row-level security protects data. |
   | `ANTHROPIC_API_KEY` | Server-side only. No `VITE_` prefix. |

   Leave `VITE_DEMO_MODE` unset.
4. Deploy, sign up, and open a race debrief to check the full path end to end.
   `npm run smoke` checks both credentials locally first (it costs a few cents).

## Previewing the demo locally

```bash
npm run dev:demo     # dev server in demo mode (loads .env.demo)
npm run build:demo   # production bundle in demo mode
```

With `ANTHROPIC_API_KEY` and the two `DEMO_AI_*` variables in `.env.local`,
`dev:demo` also exercises the live demo budget through the same handler Vercel
runs.

## Re-recording the demo answers

The recordings in `src/demo/recordings/` are checked by the grounding test
(`npm test`): every number in them must appear in the data block the server
would send for that request. To replace them with fresh output from the model:

```bash
npm run record:demo   # 16 live calls; needs ANTHROPIC_API_KEY in .env.local
npm test              # fails if a new recording cites a number that isn't in the data
```
