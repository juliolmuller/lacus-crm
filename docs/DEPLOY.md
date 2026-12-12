# Production deploy (checklist)

Production domain: `https://lacuscrm.juliolmuller.com`. Every push to `main` produces a production deploy (Vercel project linked to GitHub); branches and PRs produce previews.

**Status on 2026-11-22**

- Done: Vercel and Neon project (step 1) with migrations, seed and import of the real data (53 leads, 20 deals, 216 queue items); environment variables (step 2) and `OWNER_VERCEL_USER_ID`; domain (step 3); Vercel App with the production callbacks (step 4); production deploy; `followups-hourly` Schedule active (step 6); login and dashboard working in production; Google Calendar connected in production (step 5), with an event created and deleted when the reminder was completed, verified in the calendar.
- Pending: claude.ai tokens and connectors (step 7), Web Analytics (step 7.1) and the remaining smoke test items (step 8). The Hobby plan was decided (step 0).

The steps below remain as a reference script (for example, to rebuild the environment).

## 0. Vercel plan: Hobby (decided)

**Júlio's decision (2026-11-21): the project stays on the Hobby plan.** Vercel's Terms limit Hobby to personal, non-commercial use; Júlio does not read the CRM's use as commercial and **accepts the risk** of this choice. Matter closed, no further action. If Vercel restricts the account or the terms change, the path is to migrate to Pro (same configuration).

Technically everything fits on Hobby: functions with `maxDuration = 60` (Hobby limit: 300 s) and scheduling through Schedule (Hobby: minimum interval of 15 min and 5,000 executions per month; `vercel.json` uses 15 per day). On Pro the Schedule jitter is smaller.

## 1. Vercel project and Neon database

1. Import the repository as a Vercel project (Next.js framework, Node 26, pinned by `engines.node` (`26.x`) in `package.json`, which takes precedence over the project's Node.js Version setting). `vercel.json` sets the build to `bun run vercel-build` (`next build` and, in Production only, the migrations from step 4); nothing needs to be configured in the dashboard.
2. Under **Storage**, add **Neon** through the Vercel integration. It creates `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct connection) in the project. Confirm they exist in **Production** (and in Preview, if you want a database in previews; use a Neon branch for that, never the production one). In the Neon wizard: check only **Production and Preview** (not Development: a `vercel env pull` could carry the real credentials into `.env.local`), leave **Neon Auth**, **Data API** and **Realtime** off (login is Better Auth and the app does not use realtime) and pick the region close to the functions (Vercel default: `iad1`/`us-east-1`; on `sa-east-1`, set the functions region to `gru1`). If the integration creates `VITE_NEON_AUTH_URL` and `NEON_AUTH_BASE_URL`, the app does not use them; they can be removed. Do not overwrite `DATABASE_URL`/`DATABASE_URL_UNPOOLED` by hand: they are managed by the integration, and **Preview and Production point to the same database** until the per-preview-deploy branch is enabled.
3. **Backup**: only required when the database **already has data** (before importing real leads onto a database in use, before migrations that touch tables with data and, afterwards, from time to time, with a `pg_dump` of the unpooled connection kept outside Neon and the repository). On a freshly created, empty database, skip it: migrations and seed are redone in minutes and the leads come from the CSVs. To create the backup: in the Neon dashboard, **Branches > Create branch** from `main` (suggested name `backup-YYYY-MM-DD`, "Current data"). Also check your plan's point-in-time restore window (Settings > Storage).
4. **Migrations and seed.**

   **Automatic in Production.** The build runs `next build && bun scripts/migrate.ts --deploy`. After `next build` passes and before Vercel promotes the deploy, the script applies the pending migrations over the direct connection (`DATABASE_URL_UNPOOLED`, required in Production: the pooler breaks the advisory lock). Details:

   - **Only Production migrates.** With `VERCEL_ENV` other than `production` (Preview, Development), the script prints `Migrations not applied: VERCEL_ENV=<x> (only production migrates)` and exits without opening a connection. Preview and Production share the same database until the per-preview branch is enabled, so a preview never migrates.
   - **Failure brings the deploy down.** Any error exits with code 1 and Vercel does not promote the deploy. The drizzle migrator applies all pending migrations **in a single transaction**: if one fails, none is applied. The `-- lacus:manual` marker does **not** work around this: a manual `db:migrate` uses the same migrator, also in a transaction. Statements that do not run in a transaction (for example `CREATE INDEX CONCURRENTLY`) are not supported by this flow, neither in the deploy nor by hand. There is no documented procedure for them: if one is ever needed, handle the case outside the migrations, with a backup (step 3) and validation of the result, and record the decision in `docs/DECISIONS.md`.
   - **No race between deploys.** The script holds a session advisory lock (waits up to 120 s, adjustable with `MIGRATIONS_LOCK_TIMEOUT_MS`; if it times out, it fails with `Another migration is in progress (lock held)`). The second deploy, once it gets in, finds nothing pending.
   - **Window of old code with the new schema.** The migration runs before promotion, so the previous deploy serves for a moment with the new schema. Every automatic migration must be compatible with the code running in production (expand, then contract: add columns and tables in one deploy, remove what became unused in another).
   - **Manual migrations.** A migration that rewrites or deletes data, or that the previous code does not tolerate, carries the `-- lacus:manual` line in the `.sql` (`0005_english_enum_values` is on a fixed list in the code, because existing migrations are not edited). The build **applies none** of them and fails before touching the database, listing the tags. The manual procedure: (1) create the backup branch on Neon (step 3); (2) run `bun run db:migrate` from your machine, with the production unpooled URL, as below; (3) redeploy, which finds nothing pending anymore. The local `db:migrate` ignores the marker: running it by hand is the explicit step.

   **Manual**, for the first setup, the seed and the `-- lacus:manual` migrations, from your machine over the direct connection:

   ```bash
   DATABASE_URL_UNPOOLED='<string unpooled do Neon>' DATABASE_URL='<a mesma>' bun run db:migrate
   DATABASE_URL='<string do Neon>' bun run db:seed
   ```

   To check the database state without changing anything: `DATABASE_URL_UNPOOLED='<string unpooled do Neon>' bun run db:status` (it says whether there are pending migrations or whether the database is ahead of the code).

   History: the suspicion in issue #11 (2026-11-26) was that the code with English `ticketPoints` went live before `0005` on Neon, and `crm_update_lead` and `crm_save_diagnosis` failed reading the old setting (probable cause, not confirmed in production). [Issue #17](https://github.com/juliolmuller/lacus-crm/issues/17) closed that gap: the deploy applies what is safe and stops, with instructions, on what needs a manual step. `0005`, if still pending, fails the first Production build after the merge (see step 9); that is the expected behavior.

   **Postgres TLS mode.** The Neon URLs carry `sslmode=require`; the code swaps `prefer`/`require`/`verify-ca` for `sslmode=verify-full` (`src/lib/db/connection.ts`), which is what `pg@8` already did, so the build log does not show the `pg` `SECURITY WARNING` and the upgrade to `pg@9` does not weaken verification. Do not edit the integration's variables for this. If the warning comes back in the log, some new connection is not going through the helper.

   **Emergency skip.** If the automatic step is blocking an urgent deploy (for example, to revert code), set `SKIP_DB_MIGRATIONS=1` in Production and redeploy: the build prints `WARNING: migrations skipped by SKIP_DB_MIGRATIONS` and goes on without migrating. **Remove the variable afterwards**, or no deploy will migrate again.

   **Rollback.** `bun run db:rollback 1` (uses `drizzle/down/*.down.sql`), with the production unpooled URL, or restore the Neon backup branch. Vercel's "instant rollback" brings the code back, it does **not** undo migrations: if the old code does not tolerate the new schema, undo the migration first.

5. Real data: `bun run db:import --insert-only` with the CSVs from `.data/` pointed at Neon (the "new only" mode is the safe default in production). Check `.data/import-report.json`.

## 2. Environment variables

| Variable                                  | Local (`.env.local`)       | Preview                                                                | Production                                                                           |
| ----------------------------------------- | -------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `DATABASE_URL`                            | Docker Postgres            | Neon integration (preview branch)                                      | Neon integration                                                                     |
| `DATABASE_URL_UNPOOLED`                   | empty                      | Neon integration                                                       | Neon integration                                                                     |
| `BETTER_AUTH_SECRET`                      | `openssl rand -base64 32`  | a different value                                                      | a different value (never reuse)                                                      |
| `BETTER_AUTH_URL`                         | `http://localhost:3000`    | preview URL (the app already accepts `VERCEL_BRANCH_URL` as an origin) | `https://lacuscrm.juliolmuller.com`                                                  |
| `NEXT_PUBLIC_APP_URL`                     | `http://localhost:3000`    | preview URL                                                            | `https://lacuscrm.juliolmuller.com`                                                  |
| `VERCEL_CLIENT_ID` / `_SECRET`            | from the Vercel App        | from the Vercel App                                                    | from the Vercel App (required)                                                       |
| `OWNER_VERCEL_USER_ID` (or `OWNER_EMAIL`) | your `sub`                 | your `sub`                                                             | your `sub` (required)                                                                |
| `GOOGLE_CLIENT_ID` / `_SECRET`            | from Google Cloud          | not used (the screen shows "Disponível apenas em produção")            | from Google Cloud                                                                    |
| `TOKEN_ENCRYPTION_KEY`                    | `openssl rand -base64 32`  | a different value                                                      | a different value; **keep a copy**: losing the key invalidates the Google connection |
| `CRON_SECRET`                             | `openssl rand -hex 24`     | same                                                                   | same (Vercel sends it as a Bearer on Schedules and crons)                            |
| `APP_TIMEZONE`                            | `America/Sao_Paulo`        | same                                                                   | same                                                                                 |
| `E2E_AUTH_BYPASS`                         | `0` (or `1` in tests only) | **never**                                                              | **never**                                                                            |

**Preview:** `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` must be **valid URLs**; the text `VERCEL_BRANCH_URL` is not valid (the app only uses `VERCEL_BRANCH_URL` to widen the trusted origins, not to derive the base URL). Without them, a preview deploy fails environment validation. Set a fixed URL for the preview or adjust the code before using previews.

Variables with the same value in Preview and Production (`APP_TIMEZONE`, `VERCEL_CLIENT_ID`, `VERCEL_CLIENT_SECRET`, `OWNER_VERCEL_USER_ID`) go in a single entry with both environments checked. Secrets (`*_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`) go in as **Sensitive**: once saved they cannot be read back, so keep a copy in the local `.env.production`/`.env.preview` (ignored by git).

`E2E_AUTH_BYPASS` and `E2E_PROD_BUILD` exist only for the tests; the bypass is refused when `VERCEL_ENV` is set. The app validates the environment at boot and lists what is missing.

## 3. Domain and DNS

1. Project > **Settings > Domains** > add `lacuscrm.juliolmuller.com`.
2. In the DNS of the `juliolmuller.com` zone (Hostinger), create the record Vercel indicates (usually `CNAME lacuscrm -> cname.vercel-dns.com`, or the specific value shown in the dashboard). Wait for "Valid Configuration" and the certificate.
3. Set the production `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to `https://lacuscrm.juliolmuller.com` **before** the first deploy (the OAuth metadata and the Google callback derive from them) and redeploy if you change them later.

## 4. Vercel App (Sign in with Vercel)

In the **Lacus CRM** app (Settings > Apps), register the callbacks:

| Environment | Callback                                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Local       | `http://localhost:3000/api/auth/callback/vercel`                                                            |
| Production  | `https://lacuscrm.juliolmuller.com/api/auth/callback/vercel`                                                |
| Preview     | select the Vercel project in the callback field (the docs say it covers previews; confirm in the dashboard) |

Use **a single app** for local, production and preview (the three callbacks above, in the same app; the credentials and `OWNER_VERCEL_USER_ID` are the same across environments). On the app's **Manage** page, enable the **Email** and **Profile** scopes (`openid` is already on): if they are missing, login returns to `/login?error=invalid_scope`. The app requests `openid email profile`. If possible, under "Sign-In Access" restrict to "Members of the team". On the first login in production, fill `OWNER_VERCEL_USER_ID` with the `sub` (in production the access-denied screen does not show it; get it from the local login, which does: with `OWNER_VERCEL_USER_ID` and `OWNER_EMAIL` empty, go to `http://localhost:3000/login` and copy the value of "Acesso negado. sub recebido: …") and redeploy.

## 5. Google Calendar (completed on 2026-11-22)

Full step by step in `docs/GOOGLE.md`. Summary of what to do for production:

1. Google Auth Platform > Audience > **Publish app** (status **In production**). In Testing the refresh token expires in 7 days.
2. OAuth client "Web application" with the exact URI `https://lacuscrm.juliolmuller.com/api/google/callback` (plus the localhost one).
3. `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on Vercel (Production) and redeploy.
4. At `https://lacuscrm.juliolmuller.com/settings#google`, **Conectar** (Connect) and accept the "unverified app" warning (Advanced > Go to). Create a reminder and check the event in the "Lacus CRM – Follow-ups" calendar. The calendar can be renamed in Google Calendar; the CRM reuses it by id.

### Route rename (#81): owner steps

The route segments are English now (`/funnel`, `/automation`, `/calendar`, `/settings`, `/more`, `/leads/import`, `/about`, `/privacy`, `/terms`). The old Portuguese paths return 404 on purpose.

1. In Google Auth Platform > Branding, update the app home page, privacy policy and terms of service links to `https://lacuscrm.juliolmuller.com/about`, `/privacy` and `/terms`, and anywhere else the old URLs were pasted.
2. On every device with the installed PWA, refresh it (open it and accept "Nova versão disponível", or uninstall and reinstall) so the new shortcuts apply. Old bookmarks to Portuguese paths now return 404.

### Navigation rename (#140): owner steps

The pages `/reminders` and `/queue` are now `/calendar` ("Calendário") and `/automation` ("Automação"), and the home screen is called "Resumo". The old two URLs return 404 on purpose (REST and MCP paths are unchanged). Refresh the installed PWA (open it and accept "Nova versão disponível", or uninstall and reinstall) so the shortcut "Calendário" replaces "Lembretes de hoje", and update any bookmark to `/reminders` or `/queue`.

## 6. Follow-ups Schedule

`vercel.json` already declares the `followups-hourly` Schedule (`0 7-21 * * *`, `America/Sao_Paulo`, `POST /api/jobs/followups`), the daily fallback cron of the same job (`0 10 * * *`, UTC) and the daily `resume-deals` cron (`0 6 * * *`, UTC, `GET /api/jobs/resume-deals`). The `resume-deals` job resumes the postponed deals whose date has arrived and creates one "Retomar negociação" reminder (09:00 that day) for each resumed deal without an open reminder; the date has day granularity, and Hobby runs the cron up to ~59 min late, still before 07:00 in São Paulo. After the first deploy:

1. Project > **Settings > Cron Jobs / Schedules**: confirm the Schedule appears and is **active** (checked on 2026-11-21 with `vercel schedules ls`: `followups-hourly`, state `active`).
2. Test by hand (uses `CRON_SECRET` or a PAT with `write`):

   ```bash
   curl -X POST https://lacuscrm.juliolmuller.com/api/jobs/followups \
     -H "Authorization: Bearer $CRON_SECRET" -H "X-Run-Id: deploy-smoke-1"
   ```

   Expected: 200 with the job summary; repeating with the same `X-Run-Id` does nothing. The same test applies to `/api/jobs/resume-deals`, with another `X-Run-Id` (for example `deploy-smoke-resume-1`): the `execution_id` is unique across all jobs, and repeating the `followups` one returns `{"duplicate":true}` without running anything.

3. If the Schedules are confirmed, remove from the `crons` block only the `/api/jobs/followups` entry (it is only a fallback). The `/api/jobs/resume-deals` one stays: it is the official resume routine.

## 7. claude.ai connectors and tokens

1. At `https://lacuscrm.juliolmuller.com/settings#tokens`, create a token (`read`+`write`) for Claude Code and test `claude mcp add` (commands in `docs/OPERATIONS.md`).
2. Add the two claude.ai connectors and schedule the routine following `docs/ROUTINE.md` (needs the public HTTPS URL).
3. Check the connectors under **Configurações > Conectores autorizados** (Settings > Authorized connectors).

## 7.1. Web Analytics

1. In the Vercel dashboard: Project > **Analytics > Enable**. There is no environment variable.
2. The component is only rendered in **Production** (`VERCEL_ENV=production`); Preview and the local environment send nothing, on purpose. Only the `/login`, `/about`, `/privacy` and `/terms` pages generate events, without query string (decision in `docs/DECISIONS.md`, "Vercel Web Analytics").
3. The Hobby plan quota applies; check the event limit in the dashboard (Analytics).

## 8. Post-deploy smoke test

- [ ] `https://lacuscrm.juliolmuller.com/login` opens; signing in with Vercel leads to the dashboard; another account gets "Acesso negado".
- [ ] `/`, `/leads`, `/funnel`, `/calendar`, `/automation`, `/settings` load with the imported data.
- [ ] Create a lead and a deal.
- [x] Create a reminder: it becomes an event in Google Calendar; completing it deletes it (verified on 2026-11-22).
- [ ] `Ctrl+K` opens the palette and finds a lead by name.
- [x] `GET /.well-known/oauth-authorization-server/api/auth` and `/.well-known/oauth-protected-resource/api/mcp` respond 200 with `https://lacuscrm.juliolmuller.com` URLs (verified on 2026-11-21).
- [x] `curl -i -X POST https://lacuscrm.juliolmuller.com/api/mcp` without a token returns 401 with `WWW-Authenticate` pointing to the resource metadata (verified on 2026-11-21).
- [ ] `curl -H "Authorization: Bearer <PAT>" https://lacuscrm.juliolmuller.com/api/v1/leads?limit=1` returns 200.
- [ ] `POST /api/jobs/followups` and `POST /api/jobs/resume-deals` (step 6, each with its own `X-Run-Id`) respond 200.
- [ ] On the phone: install the app (Android: "Instalar app" menu; iOS: Compartilhar > Adicionar à Tela de Início, i.e. Share > Add to Home Screen); opening it offline shows `/~offline` with the data from the last snapshot.
- [ ] One manual run of the routine (`docs/ROUTINE.md`): a queue item becomes "Concluído" and the API usage panel counts the requests.
- [ ] Web Analytics (after enabling it in step 7.1), with the console open at `/login` and `/privacy`: the Analytics script loads (by default `/_vercel/insights/script.js`; check in the Network tab which path the deploy actually uses, because Vercel may inject a project-specific path) and a pageview POST goes out with the URL without parameters and without a referrer path (at most the origin); there is no CSP error. On an internal page (`/leads`) no event is sent. The event shows up in the Analytics tab. If the real path is not `/_vercel/insights/*`, adjust the exclusion in `src/proxy.ts` and the `NEVER` rule in `src/lib/pwa/cache-rules.ts`.
- [ ] Vercel > Logs without 5xx errors after those calls.

## 9. Known issues

- **Production build failed with `pending manual migration(s)`**: there is a migration marked `-- lacus:manual` (or `0005`) not yet applied. Nothing was changed in the database. Take the backup (step 3), run `bun run db:migrate` from your machine with the production unpooled URL and redeploy.
- **Production build failed with `Another migration is in progress (lock held)`**: another deploy held the lock for more than 120 s. Wait for it to finish and redeploy.
- **Production build failed with `DATABASE_URL_UNPOOLED is required`**: the variable is not exposed to the build in Production (step 1.2).
- **`/login?error=invalid_scope`**: the **Email** and **Profile** scopes are not enabled under Manage in the Vercel app (step 4).
- **`Acesso negado. sub recebido: …`**: `OWNER_VERCEL_USER_ID` (or `OWNER_EMAIL`) does not match or is empty. In development the screen shows the `sub`; copy it to `.env.local` and to Vercel (Production and Preview) and restart `bun run dev` (`.env.local` is only read at startup).
- **`bun run dev` returns 500 on every route with `Turbopack Error … task is missing in memory or persistent storage`**: corrupted Turbopack cache (happens after interrupting the server mid-write or after moving folders). Stop the server, delete `.next` (cache only) and start again.
- **`Invalid environment variables` in the Vercel logs**: the deploy was created before the variables existed. New variables only apply to new deploys; redeploy (`vercel redeploy <url-do-deploy> --scope <time>`).
- **`vercel env rm` does not remove**: the CLI asks for explicit confirmation. Show the effect to whoever decides and run the indicated command, with `--confirm-name <NOME>`.
