# Decisions and deviations

Record of the phase 0 decisions (`docs/PLAN.md`) and of everything that was verified or deviated from the specification during execution. Where this file conflicts with `docs/SPEC.md`, this file wins.

## Deviations approved in phase 0

- **D1. MCP with OAuth is in v1.** claude.ai connectors do not send a fixed Bearer header. `@better-auth/mcp` turns the app into an OAuth 2.1 authorization server. `/api/mcp` accepts a PAT or an OAuth token; `/api/mcp/prospecting` exposes only the routine's tools (least privilege). Transport (mcp-handler 2.4 or `@modelcontextprotocol/server` v2) to be confirmed in phase 7.
- **D2. New funnel** (`deal_stages`): `to_diagnose` A diagnosticar 5%, `to_contact` A abordar 10%, `contacted` Abordado 20%, `talking` Em conversa 35%, `negotiating` Em negociação 60%, `won` Ganho 100%, `lost` Perdido 0%. ➕ column `deal_stages.lead_status`. No "Proposta enviada" stage: the proposal cadence fires on a `proposal` interaction, with the ➕ column `followup_rules.interaction_type`.
- **D3. Stage and status sync only moves forward** (`new < to_contact < contacted < no_response < replied < negotiating < client`; `lost`, `client` and `discarded` are always applied). Replaces "a created deal becomes `negotiating`" from section 11. (changed on 30/11/2026, see "Status automation per effect")
- **D4. Top leads** without an open deal get a deal in the stage equivalent to their status.
- **D5. DnD**: `@dnd-kit/core` + `@dnd-kit/sortable` (`@dnd-kit/react` is < 1.0).
- **D6. Conventions of the `lacus.solutions` repo** (commitlint and lint-staged replaced on 23/11/2026, see "Settings mirrored from juliolmuller.com"): commitlint with the same `type-enum` (includes `ai`), husky and lint-staged; it started with pnpm instead of bun, **switched to Bun on 21/11/2026** (see "Migration to Bun" at the end of this file).

## Phase 1: checks and deviations

### Installed versions (19/11/2026)

next 16.4.6, react 19.3.1, better-auth 1.7.26, drizzle-orm 0.45.4, drizzle-kit 0.31.11, @neondatabase/serverless 1.2.1, pg 8.23.1, zod 4.6.7, tailwindcss + @tailwindcss/postcss 4.3.5, vitest 5.1.1, @playwright/test 1.65.1, @axe-core/playwright 4.14.0, sharp 0.35.5, geist 1.9.2, sonner 2.0.8, papaparse 5.7.1, @vercel/functions 3.11.3, typescript 5.9.3, eslint 9.39.5, eslint-config-next 16.4.6, husky 9.1.7, lint-staged 17.6.1, Node 24, pnpm 12.8.1 (later replaced by Bun 1.4.4). The Better Auth generation CLI (`auth@1.7.25`) was run through `bunx`.

### Deviations

1. **TypeScript 5.9 and ESLint 9, not the latest.** `typescript@7.0.2` breaks `typescript-eslint` 8.73 ("does not support TS 7.0"). Pinned `typescript@5.9` and `eslint@9` until the ecosystem catches up.
2. **`proxy.ts` confirmed for Next 16.4.** The docs (v16.4.5) say to rename `middleware.ts` to `proxy.ts` (export `proxy`), and `next build` lists "Proxy (Middleware)". Node runtime. The proxy also generates the CSP nonce, which is why it runs on every page (the cookie check only applies outside the public routes of section 5.3). Since 28/11/2026 the matcher also skips `/_vercel/` (see "Vercel Web Analytics").
3. **Allowlist in `user.validateUserInfo`, not in `databaseHooks.user.create.before`.** The `create.before` hook does not receive the provider's `sub`, only the user fields. Better Auth 1.7 has `user.validateUserInfo`, which receives the raw profile (with `sub`) on `create-user`, `link-account` and every `sign-in`, and fails closed (an exception becomes a 403). The second layer remains the DAL (`requireOwner`, on every call). Rule: with `OWNER_VERCEL_USER_ID` set, only the `sub` counts; without it, the verified `OWNER_EMAIL` counts; with neither, nobody gets in (in production the env requires one of the two). In dev, the refusal shows the received `sub` (`error_description`); in production, only "Acesso negado". I could not test the real OAuth flow without credentials; the `isOwner` function has unit tests.
4. **CSP**: scripts with nonce + `strict-dynamic` (the Next 16.4 docs default). `style-src 'self' 'unsafe-inline'` without a nonce, because `style` attributes and sonner use inline style and a nonce does not apply to them; scripts, which are the part that matters against XSS, remain protected. `upgrade-insecure-requests` only in production. The other headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) live in `next.config.ts`. The CSP did not change with Vercel Web Analytics (see "Vercel Web Analytics").
5. **Database driver**: `src/lib/db/index.ts` uses neon-serverless (Pool/WebSocket) when the host ends in `.neon.tech` and node-postgres otherwise; both go through `attachDatabasePool` (`@vercel/functions`), recommended by the Vercel docs for pools on Fluid Compute. I did not install `ws`: the Neon driver docs only ask for `neonConfig.webSocketConstructor` on Node 21 or earlier, and the project uses Node 24 (superseded 03/12/2026: Node 26, which also does without `ws`, see "Node 26 and semantic-release 26"). Migrations and rollback use `DATABASE_URL_UNPOOLED` when present, otherwise `DATABASE_URL`.
6. **`db:migrate` is `drizzle-kit migrate`**, and `db:rollback` is `scripts/rollback.ts` (it runs `drizzle/down/<tag>.down.sql` and deletes the record in `drizzle.__drizzle_migrations`, one transaction per migration; it accepts `n` or `all`). The `pg_trgm` extension lives in the `0000_extensions` migration (before the GIN index). Postgres 17 ships `pg_trgm` in contrib; on Neon, `CREATE EXTENSION pg_trgm` is supported, but confirm on the first production migrate.
7. **Schema**: all the contract's columns, plus the ➕ ones from section 4.1 and those from the PLAN. Enumerations cited only in parentheses in section 4.3 became `pgEnum` (integrity in the database). Triggers and functions prefixed with `lacus_`. The reminder `lead_id` trigger and the `do_not_contact` one were split and numbered (`1_` and `2_`) so the firing order is deterministic. `auth_*` tables generated by the Better Auth CLI, adjusted to `timestamptz` and without relations. Extra indexes beyond 4.4: three on `suppression_list` (hash/place_id), since the routine queries by them for every lead.
8. **`api_usage_log.day/at`, `followup_rules.cadence` and `queue.sort_order`** are `NOT NULL`; `deal_stages.lead_status` is nullable (user-created stages may not sync status).
9. **Seeds never overwrite edits** (`ON CONFLICT DO NOTHING`; follow-up rules checked by name). Seeded rules: "Sem resposta ao 1º contato" (outbound; +2/+5/+10), "Proposta enviada" (`interaction_type=proposal`; +2/+5/+10 at 10:00), "Pediu para retomar depois" (+20), "Reunião marcada" (offset -1, anchored on the given date) and "Ganho" (+1). Rule 1's conditions "lead in `contacted`" and "no positive outcome" stay in the engine (phase 4), since `followup_rules` has no column for them. "Negociação parada" runs in the phase 4 daily job, with no row in `followup_rules` (the `trigger` enum has no job trigger). Since #129 the job ignores deals in "A diagnosticar".
10. **Niches**: read from the "Nichos" tab of the `PR - Curitiba - Prospecção` spreadsheet (read-only, Google Sheets connector) into `.data/nichos.csv` (outside git): 18 niches, with ticket, opening, "why they usually buy" and "what to offer first". The spreadsheet has no priority; `niches.priority` stays null.
11. **E2E bypass**: the `/api/e2e/login` route answers 404 unless `E2E_AUTH_BYPASS=1`, `NODE_ENV !== "production"` and `VERCEL_ENV` is undefined. It uses Better Auth's `testUtils` plugin in a separate instance (`src/lib/auth/e2e.ts`, dynamically imported only after the guard), as the plugin docs recommend. The DAL accepts the test user (`sub = e2e-owner`) only with the bypass active.
12. **shadcn components written by hand** in shadcn's style (cva + tokens), without running the CLI, to avoid importing tokens and styles that conflict with those of section 7. `components.json` points to `src/app/globals.css`. Toast via sonner. Custom theme picker (no Radix).
13. **(historical, pnpm) `minimumReleaseAge`**: pnpm 12 blocks very recent packages; it added `minimumReleaseAgeExclude` for `better-auth@1.7.26` and dependencies in `pnpm-workspace.yaml` (a version published a few days earlier). `esbuild` builds allowed in `allowBuilds`. `sharp` works without a build script.
14. **Husky**: `pre-commit` runs lint-staged, `commit-msg` runs commitlint and `pre-push` runs `bun run check` (since 23/11/2026, only `bun run typecheck`).

### Vercel Hobby plan (checked on 19/11/2026)

The Vercel Terms of Service (section 4, "Hobby Plan") say: "You shall only use the Services under a Hobby plan for your personal or non-commercial use." Lacus CRM supports a commercial activity (prospecting clients for Lacus Solutions), so the **Pro** plan is the safe framing for production (US$ 20 per developer seat per month). Business decision for Júlio. Useful Hobby limits: functions up to 300 s, 100 deploys per day, 1-hour runtime logs, 1,000,000 invocations per month.

**Decision (21/11/2026): stays on the Hobby plan.** Júlio does not read the CRM's use as commercial and takes on the risk of that choice; the matter is closed. The recommendation above is kept only as history.

### Phase 1 open items

- Create the Vercel App (Client ID/Secret) and fill in `OWNER_VERCEL_USER_ID`/`OWNER_EMAIL`: without that, the real login and the refusal of accounts outside the allowlist could not be exercised against Vercel.
- Preview deploy opening `/login`: depends on a deploy (outside the scope of this run, no push).
- Confirm `pg_trgm` on Neon and "Sign-In Access" for Hobby accounts in the Vercel dashboard.

## Phase 2: Leads, import and real data

### Dependencies (checked on 19/11/2026)

`@tanstack/react-virtual` 3.14.26, `nuqs` 2.10.3 (adapter `nuqs/adapters/next/app`, `createLoader` on the server, `shallow: false` so the URL re-runs the query) and `fractional-indexing` 4.0.0 (`deals.position` keys, already used by the import). Papa Parse 5.7.1 was already in the project.

### Deviations

1. **No `@tanstack/react-table` or `cmdk`.** Sorting, filtering and pagination are server-side (cursor); what remains is drawing virtualized rows, and react-table v9 (new API, `tableFeatures`) would not help. The table is a `div role="table"` with `useVirtualizer`. `cmdk` is for the ⌘K palette (phase 8). If the table gains bulk selection or column reordering, it is worth revisiting.
2. **Dialog and drawer on native `<dialog>`**, without Radix: focus trap, Esc, backdrop and `aria-modal` come from the browser. The `close` event bubbles up the React tree; `Dialog` contains it with `stopPropagation` so a nested dialog (Não contatar inside the drawer) does not close its parent.
3. **Drawer in the URL.** Desktop: `/leads?lead=<id>` (the server renders the detail inside the `<dialog>`); mobile (< 768 px): the click navigates to the full route `/leads/[id]`. The same `LeadDetail` component serves both.
4. **A single conversion for screen, CSV and (phase 7) REST/MCP.** `src/lib/leads/csv.ts` defines the 40 fields (header, database column, type) and converts row ↔ values. The drawer's Dados tab and the create-lead form send the spreadsheet headers and go through `prepareLeadInput`, so screen and import never diverge. A field missing from the file is not touched; an empty field becomes `null`/`false` ("Sim"/empty → bool, empty "Dono responde avaliações" → unknown).
5. **Dry-run = the real import inside a rolled-back transaction.** Each row runs in a SAVEPOINT (an error isolates the row). That is why the dry-run numbers are exactly those of the real run.
6. **"Re-importing changes nothing" is measured row by row**: the importer compares the converted value with the database's (`changedFields`) and only writes what differs; the `updated_at` of identical rows is left alone. Contact date compares only the day in São Paulo (the spreadsheet has no time).
7. **Leads tab × Top leads.** Top leads wins on priority, `session_url` and status. So that re-importing the Leads tab does not undo what Top leads did (today: 2 leads `Perdido` in Leads and `Descartado` in Top leads), the Leads import **does not touch the lead status of a lead that already has `priority`** (only Top leads and on-screen editing set priority). Side effect: changing the status of a prioritized lead in the Leads spreadsheet does not reach the CRM; use Top leads or the screen.
8. **Import deals (SPEC 6.2 and D4)** are only created for a lead with no deal at all (open or not), so re-importing does not duplicate. Status `discarded` does not become a deal. `lost` and `client` come in already closed (`lost`/`won`) in the matching stage, with history `source='import'`.
9. **Contact history**: a lead with "Data do contato" gets an `outbound` interaction (`created_by='import'`, 12:00 São Paulo time, type from the Canal, summary "Contato por <canal>: <resposta>"); it does not duplicate because the import looks for `(lead, import, occurred_at)` before inserting. Reminders are not created from "Próxima ação".
10. **`do_not_contact` is never applied by the import.** The importer only lists candidates (status Perdido/Descartado with an explicit refusal in Observações, Resposta or Próxima ação) in `.data/dnc-candidates.md` for Júlio to confirm; see `src/lib/leads/dnc.ts`.
11. **Integration tests on their own database** (`<db>_test`, created and migrated by `tests/int/global-setup.ts`), because the development database now holds the real data. Each test runs in a rolled-back transaction (`db.transaction` + `rollback`); services use `transaction()`, which inside it becomes a SAVEPOINT. The phase 1 trigger tests keep their own `pg` client.
12. **Optimistic inline editing** with rollback and toast. Sorting supported only on columns without nulls in the cursor (score, name, updated, inclusion) or with `coalesce` (last contact, priority); the cursor is the sort value plus the `id`.
13. **Importing in production**: the "Somente novos" checkbox comes already checked with `NODE_ENV=production` (SPEC 6.2). The upload limit is 10 MB per Route Handler (`/api/leads/import`), not Server Action.
14. **Centralized labels** in `src/lib/leads/labels.ts` (status, site, ticket); `StatusBadge` and the CSV use the same source.

### Real data (read-only from Sheets, everything in `.data/`, outside git)

- The Leads tab has **2 score parameter rows** above the header (points and minimum criteria); the CSV starts at the header. The spreadsheet is live (the routine writes every 2 hours), so the count changes between reads: 52 leads in the final read.
- "Uso da API": daily limit **30** in the spreadsheet. The `places_daily_budget` seed went from 150 to 30 in phase 3 (see below); the import does not change the setting.
- Queue: the status "Sem resultados" becomes `done` with 0 leads. Dates mix `dd/mm/aaaa` and ISO.
- Cities: 6 rows. The spreadsheets of the other cities (Pato Branco, Toledo, Guarapuava, Jaraguá do Sul, Chapecó) only have the queue, no leads: there is nothing to import from them today.
- Top leads cites a lead (**Pinturas Arcanjo Miguel**, ID `b34554fc-0251-48ec-b6aa-4cc186006794`, niche Reformas e construção civil) that is **not in the Leads tab**: the importer does not create it (Top leads lacks a niche) and reports it as an error. Ask Júlio to check the spreadsheet.

### Phase 2 open items and risks

- The WhatsApp message (`?text=`), "Copiar mensagem", "Criar negociação" and "Criar lembrete" depend on templates (phase 4), the funnel (phase 3) and reminders (phase 4); the bar opens WhatsApp without text. The "Registrar como abordado?" prompt is a toast with an action.
- Changing the score weights has no screen yet (Configurações is phase 8): `recomputeAllScores` exists, tested, and is ready for that screen and for REST/MCP.
- The Interações tab lists but does not create interactions; quick creation comes with phase 3.

## Phase 3: Funnel and interactions

1. **`places_daily_budget` = 30** (was 150). It is the limit Júlio's spreadsheet already uses; the PLAN guessed 150. Only the seed default changed (`src/lib/validation/settings.ts`); the seed never overwrites, so the development database was adjusted by hand (`30` in place of `150`, a value nobody had edited). Still editable in Configurações (phase 8).
2. **`@dnd-kit/core` 6.3.1 + `sortable` 10.0.0 + `utilities` 3.2.2** (D5; `@dnd-kit/react` is still < 1.0). Sensors: `MouseSensor` (5 px distance), `TouchSensor` (250 ms, 5 px tolerance) and `KeyboardSensor` (Space picks up and drops, Enter also drops, Esc cancels; Enter outside a drag opens the drawer). Focus after moving a card is covered in "Focus after moving a funnel card" (end of the file). The card body is the draggable; WhatsApp and "Mover para…" stay outside it ("Mover para…" is an icon button whose menu is rendered in a portal on `document.body`, also outside the draggable body and not clipped by the column's scroll), so as not to nest focusable controls (axe `nested-interactive`). Announcements and instructions in pt-BR via the `DndContext` `accessibility` prop; fixed `id` so hydration does not break.
3. **Move = neighbors, not index.** The Server Action receives the stage and the ids of the card above and below; the server reads those neighbors' keys and generates `generateKeyBetween`. Neighbors out of order (or equal) or a key > 50 characters rebalance the column (`generateNKeysBetween`) in the same transaction. Without neighbors, it goes to the end.
4. **Entering a stage changes the probability** of the deal to the stage's (`default_probability`). Editing the probability in the drawer holds until the next stage change.
5. **D3 on creation and on interactions.** `createDeal` (origin ≠ import) syncs the lead status with the stage (A diagnosticar → "A abordar"). _(Superseded for "A diagnosticar" on 11/12/2026 by "Entering "A diagnosticar" keeps the lead status (#128)".)_ The import does not touch the status coming from the spreadsheet. `logInteraction`: outbound contact → `contacted` + `last_contact_at` (the greatest) + deal from A diagnosticar/A abordar to Abordado; inbound → `replied` + deal to Em conversa, only if still earlier; outcome `opt_out` → "Não contatar" flow. `note` and `system` change nothing. Without a given `deal_id`, the interaction stays on the lead's open deal. `registerApproach` was removed: WhatsApp uses `logInteraction`. (changed on 30/11/2026, see "Status automation per effect")
6. **Reopening.** Moving a closed deal to an open stage reopens it (status `open`, reason cleared) and the lead status follows the stage even when going backwards; if the lead already has another open one, the unique index becomes "já tem uma negociação aberta".
7. **Ganho/Perdido** never go through `moveDeal` (error `USE_CLOSE`): only `winDeal`/`loseDeal`, through the dialog. A loss records `lost_reason` = "Motivo" or "Motivo: free text". A loss with "Não contatar" runs the 4.4 flow with opt-out (enters the suppression list). Closed columns show the 30 most recent (count and sum consider all).
8. **Undo (8 s)** is a new `moveDeal` to the origin stage and neighbors. It does not undo the lead status sync (which only moves forward, D3). The toast for created reminders comes with phase 4: `applyRules` (`src/lib/services/rules.ts`) is the hook point and today returns `[]`.
9. **Stages in `/settings`**: name, color (`stage-*` tokens), probability, `lead_status`, archive and reorder (dnd-kit, also by keyboard). A new stage enters before Ganho; a stage with open deals cannot be archived, nor can the last Ganho/Perdido. The column header menu (rename/color/limit) stayed only on that screen.
10. **Outside this phase**: creating a reminder (shortcuts tomorrow 9:30, +2 business days) in the deal drawer and the next follow-up date on the card ("—") depend on phase 4.
11. **Tests**: e2e seeds leads and deals straight into the database (`tests/e2e/db.ts`) and each coordinate test uses its own columns (mouse: A abordar → Abordado; keyboard: Em conversa → left; touch: Em negociação), because desktop and mobile run in parallel on the same database. The simulated error is a `page.route` that aborts the Server Action POST. axe on `/leads` and `/funnel`, in both themes.
12. **Phase 2 fix**: the `/design-system` section with the leads components (`LeadsDemo`) had not been committed; it goes in now, together with the funnel one.

## Phase 4: Reminders, Google Calendar and follow-ups

1. **Google scope: `calendar.app.created` is enough** (verified in the documentation on 19/11/2026). It authorizes `calendars.insert`, `calendars.get` and `events.*` ("creates secondary calendars and views, creates, changes and deletes events in them"). It does not authorize `calendarList.list`: the "Lacus CRM – Follow-ups" calendar **cannot** be reused by searching for its name (SPEC 10 asked to "reuse by `summary`"). The CRM stores the `calendar_id`; on reconnect it uses `calendars.get` on it and only creates another if it does not exist. Disconnecting keeps the `google_connections` row (`status='revoked'`, tokens deleted) precisely to preserve the id.
2. **Scheduling (Vercel, verified on 19/11/2026).** Cron Jobs on Hobby: at most 1 run per day, with ±59 min precision, always UTC. Schedules (beta): `schedules` in `vercel.json` accepts `path`, IANA `timezone` and `requestMethod` (POST by default); on Hobby the jitter is always 15 min and the minimum interval is 15 min; 5,000 runs per month. `vercel.json` has `0 7-21 * * *` in `America/Sao_Paulo` (15 per day, ~450 per month) **and** the fallback daily cron `0 10 * * *` (UTC). Both stay active: the docs warn that the same route runs once per occurrence of each, and the job is idempotent. Remove `crons` if Schedules are confirmed in production. The route accepts `POST` (Schedules) and `GET` (cron) with `Authorization: Bearer CRON_SECRET`; idempotency uses `ce-id` or `X-Run-Id`. With neither (legacy cron), the job runs on every call, which is safe. Accepting a PAT with `write` scope is the `TODO(fase 7)` in the route.
3. **Business days.** Besides the SPEC's holidays (fixed ones, Carnival Mon/Tue, Good Friday, Corpus Christi, Curitiba 8/Sep and extras from `settings.business_calendar`), **20/11 (Consciência Negra)** is included, a national holiday since Law 14.759/2023. Carnival is an optional day off, but the SPEC lists it. Reminder dates and times use the America/Sao_Paulo time zone (the conversion uses `Intl`, without assuming a fixed −03:00).
4. **Pure rules engine (`src/lib/followups/engine.ts`) + `applyRules` (`src/lib/services/rules.ts`).** The engine receives the event, rules, open reminders and already-recorded `dedupe_key`s and returns create/cancel. `applyRules` runs in the event's transaction (D2/D3). Rules:
   - the generic first-contact rule (outbound, no type or outcome) only applies to contact types that have no cadence of their own (excluding `proposal` and `meeting`), empty outcome or `no_answer`, and a lead in Abordado or Sem resposta after the interaction's effects. This way a proposal fires only the proposal cadence (3 reminders, not 6);
   - a new anchor for the same rule **replaces** the previous cadence (cancels the open ones), except on replay _(superseded for interactions by "An open reminder blocks automatic follow-ups (03/12/2026)"; it holds only for deal events)_;
   - `cancel_on.inboundInteraction`: an inbound interaction of a contact type; `stageLeft`: the reminder's deal changed stage (includes Ganho/Perdido);
   - import events (`source`/`created_by = import`) and "Não contatar" leads never generate reminders;
   - "Reunião marcada" uses the date given in the interaction form (`meetingOn`) minus 1 business day; "Pediu para retomar" accepts "business days" editable at the moment (`resumeInDays`, default 20). A negative offset that would fall in the past is due now; positive offsets of a retroactive interaction may be born already overdue, on purpose.
5. **"Suggest `no_response`"**: the cadence step gained `suggestStatus` (additive, validated in Zod). When the last marked step is completed, with the lead still in Abordado, the toast offers "Marcar como Sem resposta". The seed marks the 3rd follow-up; the dev database was updated by SQL (the seed does not overwrite existing rules).
6. **Calendar outbox (`src/lib/services/calendar-sync.ts`).** Every reminder mutation writes `sync_status='pending'` in the same transaction; Next's `after()` runs the sync; the job runs everything.
   - Without a connection (or disconnected): `pending/error` become `disabled`. On connect, open reminders (and closed ones with an event) go back to `pending`.
   - Each reminder is synced in a transaction with `FOR UPDATE SKIP LOCKED` (`after()` and the job do not duplicate events).
   - Failure: `error`, `sync_attempts+1`, backoff of 1, 5 and 30 min in `after()` (the clock is `updated_at`); after that only the job. 401: refresh the token once and retry. 404/410 on PUT recreates; on DELETE it counts as done.
   - `invalid_grant` on refresh: connection `needs_reauth`, reminders with errors go back to `pending`, nothing is attempted until reconnect; the shell banner shows "Reconectar".
   - Re-sync everything: puts everything in `pending` and syncs in reconciliation mode (searches for `privateExtendedProperty=crmReminderId=…` before creating, adopts the first event and deletes duplicates). Deleting a lead stores the event ids before the cascading `DELETE` and deletes them in `after()`.
7. **Calendar client without `googleapis`**: `google-auth-library` 11.3.4 (PKCE, code exchange, refresh, `verifyIdToken`) and `fetch` for the 5 endpoints used. Everything is injectable (`GoogleDeps`), so tests use an in-memory Google. Tokens encrypted with AES-256-GCM with a version prefix (`v1.`); the key is the SHA-256 of `TOKEN_ENCRYPTION_KEY`, and rotation is a new version in the `KeyRing`.
8. **OAuth (`/api/google/connect` and `/callback`)**: `state` and PKCE verifier in httpOnly cookies (path `/api/google`, 10 min, constant-time comparison), `access_type=offline`, `prompt=consent`, `include_granted_scopes=true`. The callback requires the `calendar.app.created` scope to be granted (granular consent may remove it). In preview (`VERCEL_ENV=preview`) it answers with "Disponível apenas em produção".
9. **`followups` job (`src/lib/services/jobs.ts`)**: idempotency by `job_runs.execution_id` (unique); each step fails in isolation. Steps: (a) re-applies rules for interactions and moves from the last 48 h only creating (the `dedupe_key` prevents duplicates); (b) "Destravar negociação" for a deal open for more than 10 business days in the stage, with no open reminder, **once per stay in the stage** (`dedupe_key = stalled:{deal}:{stage_entered_at}`; without this, completing the reminder would generate another one the next hour); (c) sync; (d) releases expired queue leases (30 min).
10. **Reminders in the interface.** Overdue = due before now; Today = the rest of the day in São Paulo; Upcoming = following days; Completed = the last 50. Swipe on mobile: right completes without an interaction, left postpones to tomorrow 9:30 (the Concluir and Adiar buttons are always visible). WhatsApp from a rule reminder carries the step's template text, if it renders with no missing variables. "Novo lembrete" lives in the lead and deal drawers; there is no standalone creation in `/calendar`.
11. **WhatsApp with template**: the lead picks the template (default: Primeiro contato if never contacted, otherwise Follow-up 1). A missing variable disables "WhatsApp" and "Copiar mensagem" and lists what is missing; the greeting uses the time of the click. After opening or copying, the "Registrar como abordado?" toast calls `logInteraction` with the template and the text used.
12. **Badge contrast (phase 3 debt)**: `--*-text` tokens (primary, success, warning, danger) darker in the light theme (5.4/5.7/5.5/5.4:1 over the translucent background, 4.8:1 on the worst background) and `#6ab0f0`/`#f47b72` in the dark; `Badge` uses those tokens. Each color's base token (borders, dots, button) did not change.
13. **Outside the scope of this phase**: no real Google connection was tested (empty credentials); everything runs against the simulated Google. The real manual test is in `docs/GOOGLE.md` and depends on Júlio.

## Phase 5: Dashboard

1. **One service, one block per function** (`src/lib/services/dashboard.ts`): `kpis`, `followups`, `funnel`, `distributions`, `prospecting`, `bestNext`, `recentActivity`, `alerts` and `getDashboard` (everything in parallel; it is what phase 7's `crm_dashboard_summary` will call). That is ~20 aggregate queries, constant and independent of the number of leads; none per row.
2. **Period in São Paulo days.** "7 dias" = today and the 6 before, from 00:00 São Paulo time; "Tudo" turns the cutoff off. The period applies to what is flow: new leads (by `included_at`, or the creation day if missing), approached, reply, won/lost, funnel cohort and distributions. Open value, weighted value, average score, follow-ups, best next, queue and recent activity are a snapshot of now and ignore the period. Niche and region filter everything that goes through a lead; prospecting (API and queue) belongs to the routine and has no filter.
3. **Reply rate** = leads approached in the period that also have an `inbound` in the period ÷ leads with `outbound` in the period, counting only contact types (note and system are left out). A lead that only wrote without having been approached does not enter the numerator, so the rate never exceeds 100%. A zero denominator returns `null` (the screen shows "—"); zero replies with approached leads is 0%, not "—". **Win rate** = won ÷ (won + lost) with `won_at`/`lost_at` in the period.
4. **Weighted value** = sum of `value × (the deal's probability or, if empty, the stage default) ÷ 100` over open deals; a deal without a value does not count.
5. **Funnel conversion.** "Reached stage N" = the deal went through N or through any later stage of the path (open stages + Ganho), looking at the history and the current stage. With that, a deal that skipped a stage (Em conversa straight to Em negociação) counts in both and the rate never exceeds 100%; the literal reading "has a history row for N+1 ÷ has a row for N" would exceed it. Perdido is not a stage of the path: the deal counts up to where it got. The cohort is the deals created in the period. The bars show the deals open in each stage now; Ganho and Perdido show those of the period. Division by zero returns `null`.
6. **Prospecting.** Used today = sum of `api_usage_log.requests` for the São Paulo day; **over budget** is `>` (equal to the limit does not alert). "Skipped" = `skipped_at` filled (the queue enum only has pending/done/error), and a skipped item counts neither as pending nor can it be the next one. Next item = lowest `sort_order` that is pending and not skipped. Sparkline = 14 days with zero on days without a record.
7. **Best next**: `new`/`to_contact`, without `do_not_contact`, `priority` ascending (1 is first; no priority goes last), then score, then name. "Abordar" opens the lead (`/leads?lead=`), where the WhatsApp with template and the "Registrar como abordado?" prompt already are.
8. **Alerts.** The service returns all four (Google `needs_reauth`, reminders with sync errors, queue items with errors, budget exceeded). The screen shows only queue and budget, because the phase 4 shell banner already covers the two Google ones. A budget overrun also turns the bar and the counter red, with an icon and the text "Acima do orçamento" (never color alone).
9. **Charts.** `recharts` 3.8.0 (the version shadcn pins; React 19 peer deps ok) and shadcn's `chart.tsx`, trimmed and with the project's tokens (the CLI installed a wrong `cn` package and a `card.tsx` that I do not use; I removed both and pointed to `@/lib/utils`). All charts have a single series (magnitude), one color, a direct label at the end of the bar, no legend, `accessibilityLayer` off and a `sr-only` table with the same numbers inside a `figure` with `role="img"`. That is why the dataviz guide's categorical palette validation does not apply (the colors never compete). The SPEC palette fails the lightness-band check and the chroma check (the 6th's gray is on purpose), and on a white background colors 1 to 5 sit between 2.1:1 and 3:1; so the **light theme gained darker steps** (`--chart-1..6`: `#1f6fc5`, `#1a7347`, `#9a6a0b`, `#8a4fd0`, `#c25a14`, `#6b7482`, all ≥ 3:1 on white). In dark the SPEC's apply. Score bands use `--success`, `--warning` and `--danger`, with the label on the bar. Zero bars get a 3 px sliver just so the "0" label shows up.
10. **Screen.** Filters in the URL with nuqs (`period` default 30, `niche`, `region`), `shallow: false` so the server redoes the aggregations. Follow-ups reuse `ReminderItem` (Concluir with an optional interaction and Adiar, as in `/calendar`), up to 8 per band and a link to the tabs. Recent activity scrolls in a focusable 30 rem region. The page lives in `src/app/(app)/(home)/` so it has its own `loading.tsx` and `error.tsx` without catching `/automation`, `/settings` and the others.
11. **Measured performance** (local Postgres, a single connection, 5,000 leads, ~1,700 deals, ~15,000 interactions, ~2,500 reminders, `ANALYZE` done): the whole screen in **~45 ms** warmed up (SPEC limit: 1.5 s), in the three filter combinations tested. In production the queries run in parallel on the pool; the test stays in the worst case (serialized on one connection).
12. **Accessibility debt found, outside this phase**: the dimmed "Não contatar" row (`opacity-60` in `leads-table.tsx`) and the light theme's `--text-subtle` over `--bg` (4.44:1) fail axe on the whole `/design-system` page. axe covers the home screen and the new `/design-system` section; the whole page stays out until this is handled.

## Phase 6: PWA

1. **Phase 5 accessibility debt paid.** Light theme: `--text-subtle` went from `#6b7482` (4.44:1 over `--bg`) to `#626c7b` (≥ 4.5:1); it is a deviation from the SPEC value, light only, and `--chart-6` follows. The "Não contatar" row of the leads table no longer uses `opacity-60`: the state comes from the `Ban` icon (with "Não contatar:" for the screen reader) and the name in `text-muted`, besides the status already shown in the badge. axe now scans the whole `/design-system` page, in both themes.
2. **Serwist with `@serwist/turbopack` 9.5.15** (docs checked: `createSerwistRoute` in `src/app/serwist/[path]/route.ts`, `SerwistProvider` from `@serwist/turbopack/react`, `esbuild` as a dependency). The worker is generated at build time, at `/serwist/sw.js` (scope `/` via `Service-Worker-Allowed`), and precaches `.next/static/**`, `public/**` and `/~offline` (revision = UUID per build). `withSerwist` in `next.config.ts`; `@swc/core` (a dependency of the package) was left without running its postinstall (`allowBuilds: false` in pnpm; in Bun it is the default script block, outside `trustedDependencies`), because the binary comes through an optional package. `src/app/sw.ts` has its own tsconfig (`tsconfig.sw.json`, lib `webworker`) and is part of `typecheck`.
3. **Cache: an allowlist, not a blocklist.** The only runtime cache is the `NetworkFirst` (3 s) of `GET /api/offline/snapshot` (cache `offline-snapshot`). Navigation uses `NetworkOnly` with a fallback to `/~offline`; authenticated HTML, RSC, Server Actions and everything else go straight to the network. `neverCache` (`src/lib/pwa/cache-rules.ts`, with a unit test) still blocks `/api/auth`, `/api/mcp`, `/api/v1`, `/api/jobs`, `/api/google`, `/.well-known`, non-GET and `Next-Action`, as a second barrier. The provider's `cacheOnNavigation` stays **off** (it would store logged-in HTML) and so does `reloadOnOnline` (do not lose what is being typed).
4. **Updating**: no automatic `skipWaiting`. When a new worker is waiting, the "Nova versão disponível" toast has "Atualizar" (`SKIP_WAITING` + reload on `controlling`). Logout sends `CLEAR_CACHES` to the worker, which deletes everything except the precache.
5. **Snapshot** (`src/lib/services/offline.ts`, `GET /api/offline/snapshot`): `requireOwner` (401 without a session), `Cache-Control: no-store`; overdue and today's reminders (reuses `listReminders`) and the top 50 leads (without "Não contatar"; `priority` ascending with nulls last, then score), with name, phone, next action, status and score. The app fetches the snapshot on open (`SnapshotWarmer`, only after the worker controls the page) and when the network returns. `/~offline` is public (the proxy already allowed it), precached and renders the JSON read-only: "Você está offline: dados de dd/mm hh:mm". With no saved snapshot, it shows the notice and asks to open the app online once.
6. **Manifest as a route, not `src/app/manifest.ts`.** Next's file convention injects its own `<link rel="manifest">`, without `crossorigin` (it only adds it on Vercel preview), and the browser uses the first link; the SPEC asks for `use-credentials`. That is why the JSON comes from `src/app/manifest.webmanifest/route.ts` (same URL, same SPEC content, type `MetadataRoute.Manifest`) and the single link, with `crossOrigin="use-credentials"`, is in `src/app/layout.tsx`. `any` and `maskable` icons 192/512 from phase 1; shortcuts: `/leads?novo=1` (opens "Novo lead"), `/calendar` "Calendário" (the default tab is Hoje) and `/funnel`.
7. **CSP**: `worker-src 'self'` and `manifest-src 'self'` explicit (with `strict-dynamic` the `script-src` `'self'` is ignored; worker registration is covered by `worker-src`).
8. **Installation**: "Mais" shows "Instalar app" when `beforeinstallprompt` fires (and disappears after installing or in standalone); on iOS it shows the steps (Share, Add to Home Screen). Once only, on iOS Safari with `navigator.standalone === false`, it opens a dialog with the same steps (flag in `localStorage`). Login was already a full-screen redirect (`signIn.social`), with no popup.
9. **Test against the production build** (`bun run e2e:pwa`, `playwright.pwa.config.ts`, port 3101, `next build && next start`): manifest and icons without login, `use-credentials` link, worker registration, offline (`context.setOffline`) opening `/~offline` with a seeded reminder and lead, cache with only `offline-snapshot` + precache (no forbidden route or authenticated HTML), logout clearing the runtime, the install button and the iOS hint. The test login bypass now also applies in a production build, **only** with `E2E_AUTH_BYPASS=1` and `E2E_PROD_BUILD=1` and outside Vercel (`VERCEL_ENV` undefined); the production environment requires `VERCEL_CLIENT_ID`, `VERCEL_CLIENT_SECRET` and `OWNER_VERCEL_USER_ID`, so the config injects fake values. The dashboard (`tests/e2e/dashboard.spec.ts`, desktop and mobile) also runs in this config, without retries: it ensures the dashboard works in the build the user receives. The update toast has no e2e (it would need two builds); it was left for the manual test.
10. **Lighthouse (mobile, logged in, `/`, local production build, lighthouse 13.6.0, default throttling, warmed-up database)**: Accessibility 100 and Best Practices 100 in every run; Performance 85, 90 and 92 (LCP 0.8 s, TBT 350 to 600 ms). Runs with a cold server or a busy machine reached 53 to 65 (720 ms document response and slow hydration); that is dev machine noise, not the code. I tried loading `recharts` on demand (`next/dynamic`): it did not change the score (85 to 92 without, 78 to 89 with) and made the dashboard e2e unstable on `next dev` (delayed hydration under load), so it was reverted. The PWA category no longer exists in Lighthouse 13; installability was left to the manifest test and the manual test.

## Phase 7: MCP, API and Queue

1. **Transport: `@modelcontextprotocol/server` 2.4.0 (`createMcpHandler`), not `mcp-handler` 2.4.** `mcp-handler` asks for telemetry peers the app does not use; the official package delivers the Web-standard handler (`handler.fetch(request, {authInfo})`) and `ctx.authInfo` in the factory. The default `legacy` (`'stateless'`) was kept: it serves the 2025 vintage clients (claude.ai, Claude Code) and the 2026-07-28 protocol, with no session; `GET` and `DELETE` return 405. `legacy: 'reject'` was left out because I did not confirm the protocol version claude.ai speaks. `runtime = 'nodejs'` and `maxDuration = 60` on the MCP and REST routes (Hobby allows up to 300 s, checked in phase 1). The official client (`@modelcontextprotocol/client`, devDependency) lists the tools in the tests.
2. **OAuth (D1)**: Better Auth 1.7.26 with `jwt()` + `mcp({loginPage:'/login', consentPage:'/consent', resource})` + `cimd()` (metadata profile `mcp-2026-07-28`). claude.ai already uses CIMD, so dynamic registration (DCR) was left **off** (no `registration_endpoint`). `mcp()` is the OAuth provider and does not combine with a separate `oauthProvider()`; it only publishes the RFC 9728 document of the main resource, so the one for `/api/mcp/prospecting` is a route of ours. The `.well-known` routes live outside `/api/auth`: `src/app/.well-known/oauth-authorization-server/api/auth` (RFC 8414, via `oauthProviderAuthServerMetadata`) and `oauth-protected-resource` (`proxy.ts` already allowed them). `/consent` requires `requireOwner` and shows the scopes `read`, `write`, `prospecting`. Access token of 15 min (`accessTokenExpiresIn: 900`): revoking a connector takes effect in at most that time, because the JWT is verified through the JWKS without hitting the database. OAuth and PAT scopes are the same and go through the same `allows` function. Two resources (RFC 8707): `/api/mcp` and `/api/mcp/prospecting`.
3. **Authentication order**: a bearer starting with `lcrm_` is a PAT (hash in the database, not revoked, not expired); anything else goes to `requireMcpAuth` (JWT). 401 without a valid credential (with `WWW-Authenticate` + `resource_metadata`), 403 `insufficient_scope` when the body calls a tool outside the scope. A tool the token does not cover also does not appear in `tools/list`. REST accepts only PATs.
4. **One operation, two adapters** (`src/lib/api/ops.ts`): each MCP tool and each REST route calls the same `Op` (input Zod, scopes, `run`). Services in `src/lib/services/*` remain the owners of the rules. Writes record `audit_log` with `actor = mcp:<tokenId>` (OAuth: `mcp:oauth:<clientId>`). Dates come in as ISO 8601 text (MCP's JSON Schema cannot represent `Date`). OpenAPI comes out of `z.toJSONSchema` (native Zod v4) from the route table, with no extra library.
5. **Queue**: `prospecting_queue.claimed_run_id` (migration 0004) makes a repeated `queue_claim_next` with the same `runId` return the same item, even after it is completed; `queue_complete` only changes an item that is still `pending`, so repeating changes nothing. Claim uses `FOR UPDATE SKIP LOCKED`, order `sort_order`, ignores skipped items and active 30 min leases. `api_usage_log.run_id` was already unique. Running the routine twice with the same `runId` leaves the database identical (integration test).
6. **Upsert**: `updated` includes matched ones that did not change (with `changed: []`), so repetition is observable without duplicating. A nonexistent niche rejects the whole batch (nothing written). An invalid region becomes `skipped: invalid_region`.
7. **Shortcut: in-memory rate limit** (fixed 1 min window per token, per instance), without the database count the briefing cited as a fallback. With the few Hobby instances the error is small; switch to a database counter if rigor is needed. `last_used_at` is rewritten at most once per minute.
8. **Queue (UI)**: reordering only with the list unfiltered (drag with the mouse, or Space + arrows); the filter is client-side (the queue has hundreds of rows). "Ordem" is the original `position` (immutable); the execution order is the position in the list (`sort_order`).
9. **Not tested locally**: the complete OAuth flow with claude.ai (needs a public HTTPS URL) and a real run of the routine. The metadata, the 401 with `resource_metadata` and the invalid JWT 401 are tested; the rest is in `docs/ROUTINE.md` as a manual step.

## Phase 8: Polish and deploy preparation

1. **E2E isolated from the development database.** `bun run e2e` and `bun run e2e:pwa` use `<db>_e2e` (the name comes from `DATABASE_URL` with the `_e2e` suffix). The `webServer` command first runs `tests/e2e/setup-db.ts`, which **drops and recreates** the database, applies the migrations, runs `scripts/seed.ts` (with `SEED_SKIP_NICHES=1`, without the real CSV) and inserts only fixtures: 2 niches, 2 regions, 2 base leads and 2 queue items (so dashboard, list and queue are not in the empty state). The server receives the e2e `DATABASE_URL`/`_UNPOOLED` through `webServer.env` (which beats `.env.local`), `reuseExistingServer` stayed `false` (an already-open server would point to the dev database) and the test helpers (`db.ts`, `mcp.spec.ts`) call `pointToE2eDatabase()`. The setup refuses a name that does not end in `_e2e`. Proof: count and md5 of `leads`, `prospecting_queue` and `deals` in the dev database identical before and after the full suites.
2. **Editable score (`/settings#score`).** Weights, bands (green/yellow), minimum rating and reviews, and points per ticket. The preview ("X leads mudam de faixa") is computed on the server (`previewBandChanges`: band of the stored score with the current thresholds against the score recomputed with the new values). **Salvar** only saves the configuration; **Recalcular** applies it to all leads in batches of 500 per transaction. Saving with yellow >= green is refused.
3. **Data, Appearance and About.** Data: import/export links, the LGPD/opt-out explanation and the suppression list (50 most recent; only `place_id` and the existence of hashes, never plain-text data). Appearance: theme and density (Confortável 44 px, Compacto 36 px, `--row-h`); the default is comfortable below 1024 px and compact above, set by the `<head>` script before paint (like the theme), and the choice goes to `localStorage`. The leads table measures the rows (`measureElement`), so changing density takes effect without reloading. About: copyright (the version was removed on 23/11/2026; it lives in the GitHub tags and releases).
4. **⌘K / Ctrl+K palette with `cmdk` 1.1.1** (React 19 peer confirmed in the documentation). Desktop only (>= 1024 px; the sidebar trigger also respects this). Lead search with the same `listLeads` as the leads screen (name by trigram, phone, neighborhood; minimum 2 characters, 8 results, including "Não contatar" with the marker) and quick actions (Novo lead, Lembretes de hoje, Funil, Fila, Leads). `shouldFilter={false}`: the server and the action list do the filtering.
5. **States.** All routes with a list have `loading.tsx` (skeleton), an empty state with a primary action and `error.tsx` with "Tentar novamente" (single `RouteError` component). The Fila gained the empty state ("Conectar a rotina" or "Limpar filtros").
6. **Assumed shortcuts.** The recompute in batches of 500 keeps one transaction per batch (a failing batch does not undo the previous ones; repeating is safe). The preview reads all leads (enough for thousands; switch to a SQL aggregate if it goes past tens of thousands).
7. **Flaky tests: root cause, no `retries`.** (a) Funnel: a `router.refresh()` with data from before the move redid the board over the card the user had just moved, and a card that another test removed from the database stayed in local state and broke `DealCard`; now the board ignores the refresh while a move is in progress (`saving`) and only renders ids that exist in the data. (b) Fila, Leads and mobile smoke: the server HTML appears before hydration and a click/edit in that gap is lost; the tests repeat the action (`expect(...).toPass()`) until the effect happens. (c) `mcp.spec`: `afterAll` closed the pool shared between the two projects of the same worker. (d) Palette: with the lead drawer open (a modal `<dialog>`, which makes the rest inert) the palette field did not receive typing and Enter closed the drawer; the palette now does not open over an open `<dialog>`. (e) Leads table: `estimateSize` depended on `document` and diverged between server and client (hydration); it is now fixed and `measureElement` corrects it.

## Repository structure

1. **Source code in `src/`: requested by Júlio, no behavior change.** `app/`, `components/`, `lib/`, `proxy.ts` and `instrumentation.ts` moved to `src/` (Next 16 requires `proxy.ts` and `instrumentation.ts` next to `src/app`). `public/`, `drizzle/`, `scripts/`, `tests/`, `docs/`, `.data/` and the configuration files stay at the root. The `@/*` alias points to `./src/*` (`tsconfig.json` and `vitest.config.ts`); Serwist's `swSrc` (`src/app/sw.ts`, output is still `/serwist/sw.js`), `tsconfig.sw.json`, `drizzle.config.ts` (schema) and `components.json` (css) were adjusted too. The paths in the texts above are the current ones; the older decisions cite `app/`, `lib/` and `components/` with the `src/` prefix applied.

## Migration to Bun (21/11/2026)

Júlio's request: use Bun, as in the `lacus.solutions` repo. No change to the app's behavior.

1. **Manager and lockfile**: `packageManager: bun@1.4.4`, `bun.lock` instead of `pnpm-lock.yaml`, `pnpm-workspace.yaml` removed. Since `bun.lock` was generated from scratch, the `^` ranges were resolved again (some minor versions may differ from the old lockfile's); typecheck, lint and tests were run afterwards.
2. **Commands**: always `bun run <script>` (`bun test` and `bun build` are Bun's own commands, not the project's scripts). `pnpm dlx` became `bunx`.
3. **TypeScript scripts** (`db:seed`, `db:rollback`, `db:import`, `icons`, `tests/e2e/setup-db.ts`) run directly on Bun; the `tsx` dependency was removed.
4. **Next, Vitest, Playwright and Drizzle Kit stay on Node** (the binaries have a `node` shebang; Bun only installs and orchestrates). No `--bun` was used.
5. **Lifecycle scripts**: Bun does not run dependencies' postinstall outside `trustedDependencies`. Only `@swc/core` was blocked, same as the old `allowBuilds: false`; `esbuild` and `sharp` work.
6. **Lost in the switch**: pnpm 12's `minimumReleaseAge` (a delay for freshly published packages). Bun has an equivalent in `bunfig.toml`, but it was not configured; evaluate it if you want the protection back.
7. **Husky and CI**: hooks use `bunx lint-staged`, `bunx commitlint` and `bun run check`; CI uses `oven-sh/setup-bun` (1.4.4) plus `setup-node` 24 and `bun install --frozen-lockfile` (superseded 03/12/2026: CI reads `.nvmrc`, now 26, see "Node 26 and semantic-release 26").
8. **Vercel**: detects `bun.lock` and installs with `bun install`; the Next build stays on Node 24 (superseded 03/12/2026: Node 26, see "Node 26 and semantic-release 26").

## Settings mirrored from juliolmuller.com (23/11/2026)

Júlio's request: use in the CRM the same repository settings, Git flow, lint and hooks as the `juliolmuller.com` repo.

1. **Lint**: ESLint 10 with `eslint-config-any@next` (3.0 beta, `next` config), which already brings Prettier, typescript-eslint, React, import, a11y and Markdown. `eslint-config-next`, `@next/eslint-plugin-next`, `typescript-eslint`, `eslint-config-prettier`, `prettier` and `prettier.config.mjs` were removed. `bun run lint` accepts no warnings (`--max-warnings=0`). TypeScript went to `~6.0.3` (`eslint-config-any` accepts `<6.1`).
2. **Explicit return type**: the `explicit-function-return-type` rule applies to all code, except `src/lib/services`, `src/lib/db`, `src/lib/auth` and `tests`, where the type comes from Drizzle and Better Auth inference; writing it by hand would copy the schema. The adoption reformatted the code and brought return types, `===` instead of `== null`, `public` on constructors and renames of refs (`…Ref`) and ids (`…Id`), with no behavior change.
3. **Commits and hooks**: commitlint with only `@commitlint/config-conventional` (D6's `ai` type goes away), lint-staged in `package.json` only for JS/TS (`eslint --max-warnings=0 --fix`), `pre-push` runs `bun run typecheck`.
4. **Git flow**: `main` is production and `next` is the integration branch. CI (`ci.yml`) runs on push to `main` and `next`, plus a `bun audit` job. Dependabot opens weekly grouped PRs against `next`. `release.yml` runs semantic-release on `main` (`.releaserc`): tag and GitHub release. As in `podcastr`, `package.json` keeps `"version": "auto"` and the release commits nothing; the version lives only in the tags.
5. **Claude on GitHub**: `claude-issue.yml` (label `@claude` or `@claude:next` on an issue: plans, asks if needed, implements and opens the PR), `claude-review.yml` (reviews PRs from the owner or from `claude[bot]` with the `@claude` label), `claude-unblock.yml` (releases issues blocked by dependencies) and `pr-author-assign.yml`. Texts for the owner in Portuguese (amended 25/11/2026: the issue and implementation agents now write in English, and the flow gained phases and a separate publish job; see "Claude issue: phases and split publishing"). The implementer's checks are `lint`, `typecheck`, `test` and `test:int`, with Postgres in the job. Needs the `CLAUDE_CODE_OAUTH_TOKEN` secret and the Claude app on the repository.
6. **Repository**: `CODEOWNERS`, `.gitattributes` (LF, with `*.csv -text` so the CRLF fixtures stay byte for byte), `.nvmrc` (24) (superseded 03/12/2026: 26, see "Node 26 and semantic-release 26"), `AGENTS.md` as the agents' guide and `CLAUDE.md` pointing to it.

## Lead diagnosis through MCP (23/11/2026)

Context: Júlio diagnoses the highest-priority leads in a claude.ai skill that read the Top leads spreadsheet and stored the results in project files. With the CRM, the source and the destination become the CRM itself.

1. **`crm_save_diagnosis`** (new tool, 21 in total on `/api/mcp`): in one transaction, it writes the diagnosis fields, records the text as an internal note ("Diagnóstico do lead") and, with `advance` (default `true`), moves the open deal from "A diagnosticar" to "A abordar". The D3 sync takes the lead status to `to_contact`. If there is no open deal or it is already past that stage, it only writes and returns the reason in `dealMoved`. _(Superseded on 30/11/2026 by "Explicit effects contract in MCP and REST": `advance` and `sync_lead_status` now default to `false`.)_
2. **`crm_update_lead`** now accepts the diagnosis fields (site, social networks, e-mail, decision maker, WhatsApp, ads, owner's reply, complaints, competition).
3. **Search**: `crm_search_leads` gained `hasPriority`, `hasSessionUrl` and `sort: "priority"`, and returns `sessionUrl`. "The next lead" is `status: ["new"]` + `hasPriority` + `sort: "priority"`: whoever was already diagnosed drops out on its own because the status advances.
4. **Session link** editable in the deal panel.
5. **Consequence**: the diagnosis note enters the last 20 interactions of `crm_get_lead`, and the tool's text is truncated at 8,000 characters. That is why the skill limits the diagnosis to ~5,000 characters and leaves the raw detail in the session.

## Claude issue: phases and split publishing (25/11/2026)

Owner request: bring the structure of [`juliolmuller/portfolio#124`](https://github.com/juliolmuller/portfolio/pull/124), which the owner reports working well there, to the CRM, and write everything the workflow posts in English. Context: in `claude-issue.yml` the "Push and open PR" step lived in the same job as "Implement" and the quality gates. When it failed after everything had passed, the code existed only on the runner and was lost; the retry planned and implemented again, and "Re-run failed jobs" could not help because the failing step and the expensive steps shared a job. Only `.github/workflows/claude-issue.yml` changes; `claude-unblock.yml`, `claude-review.yml` and `ci.yml` stay as they are.

1. **`phase` input** on "Run workflow": `full` (default), `plan` or `implement`. Label, owner comment and `claude-unblock.yml` runs pass no input, so they are `full`, and the gate's idempotency skips (which only apply to bot dispatches) are unchanged.
   - `full`: plan, implement and publish. The same as removing and re-adding the trigger label.
   - `plan`: stops after the plan comment, whose footer says implementation was not started. If the planner asks questions, the questions comment carries `<!-- claude:questions-meta {"phase":"plan"} -->` on line 2 and the owner's answer resumes as `plan` too. A release by `claude-unblock.yml` always restarts as `full`.
   - `implement`: no planner. It builds from the latest plan posted by `github-actions[bot]`; the implementer reads exactly that comment (by URL), not "the last plan" of the thread.
2. **Plan metadata**: line 2 of the plan comment is `<!-- claude:plan-meta {"slug":"…","base":"…"} -->`, so a retry reuses the same branch instead of inventing another slug. Only line 2 counts, the slug (`^[a-z0-9]+(-[a-z0-9]+)*$`) and the base (`main` or `next`) are validated again, and only the bot's comments count (anyone can post the marker on a public repository).
3. **`phase: implement` refuses** (a comment mentioning the owner and a failed run) when the issue is `@claude:needs-input`, there is no bot plan, the plan has no `plan-meta` (plans posted before this change: run `plan` first), the plan was written for another base than the label now selects, or the bot posted questions or a blocked notice after the plan. It also refuses when the metadata is not valid (slug or base) or the plan comment has an unexpected URL. No slug is ever guessed.
4. **Hand-off artifact**: the `implement` job runs the gates and ends by uploading `claude-issue-<n>-handoff` (7 days): `branch.bundle` (`origin/<base>..<branch>`), `head.txt`, `pr-body.md`, `gates.md` and `meta.json` (`branch`, `base`, `title`, `labels`, `draft`, `remote`). The API reads of "Prepare PR" are retried up to three times, because one transient error there would lose the implementation, and they still fail closed. Each attempt's output is captured apart and printed only on success, so an error body from a failed attempt (`gh api` writes it to stdout) cannot corrupt a later good read. This differs from the portfolio's helper, which does not keep them apart; the same change is worth porting back there.
5. **`publish` job** (`needs: [gate, implement]`): downloads the artifact with `gh run download` (no extra action to pin), checks `meta.json` and `head.txt`, restores the branch from the bundle, builds `publish.sh` and runs the same Claude App token step (Haiku), the PR check and the failure comment, which points at "Re-run failed jobs". When an open PR already exists for the branch, the script also syncs its draft state (`gh pr ready --undo` after failing gates, `gh pr ready` otherwise), because `gh pr edit` cannot. `publish.sh` writes a completion marker as its last command and the PR check fails without it, since the Claude step reports success even when the script stops halfway.
6. **Publishing never replaces more than its implementation saw**: `remote` in `meta.json` is the head `origin` had for the branch when `implement` finished (empty when there was none), `publish.sh` pushes with `--force-with-lease=refs/heads/<branch>:<remote>` instead of `--force`, and the PR check also requires the branch tip to be `head.txt`, because an open PR alone would let a refused push look like success. The first publish, a retry of its own earlier push and a newer implementation replacing the one it saw all work; an older artifact, or a branch with manual commits on top, is refused and nothing is lost. The lease protects what was published since; it does not order runs: when two runs both failed before pushing, whichever is re-run first publishes and the other is refused (it needs a new implementation).
7. **Restarting**:
   - from scratch: remove and re-add the trigger label (only one of the two; with both, `@claude:next` wins), or "Run workflow" with `phase: full`;
   - only the plan: "Run workflow" with `phase: plan`;
   - the code, from the plan already on the issue: "Run workflow" with `phase: implement`;
   - a failed push or PR: **Re-run failed jobs** on the run (within 7 days). Only `publish` runs again, from the artifact. If the branch changed since or the artifact expired, it fails and `phase: implement` is the way forward.
8. **Language**: questions, plans, status comments, PR titles and bodies and the commit subjects written by the implementer are in English, as in the portfolio. For the commit subject the implementer prompt says this overrides the Brazilian Portuguese rule in `AGENTS.md`; code, UI strings and the other docs keep their own language. `claude-review.yml` is unchanged and still writes its review comments in Portuguese. _(Superseded on 03/12/2026 by "Language: English outside the UI": the review now writes in English too, and the override is gone because `AGENTS.md` itself says English.)_
9. **Consequences**: `publish` gains `actions: read` (the only permission change) and runs no `bun install`, so Husky's hooks are not installed there and the `pre-push` typecheck does not run (the gates already ran it in `implement`). A push that edits `.github/workflows` needs the Claude App to have the Workflows permission; the PR check reports a rejected push. A single workflow file was kept: two workflows triggered by labels would add a second trigger and the race the gate's idempotency already fixed. The `issues` and `issue_comment` events use the workflow on the default branch, so none of this applies until it reaches `main`. Not exercised in a real run: only the scripts' syntax and the `plan-meta`, `questions-meta` and `publish.sh` logic were checked with simulated data.

## Theme picker outside the sidebar (25/11/2026)

Context: in the sidebar footer the theme picker overflowed over the content. Besides, it is a preference that does not need to be always visible, and it was the only `prefers-color-scheme` listener mounted on every desktop page.

Decision: remove the `ThemeSelector` from the sidebar, keeping it in Configurações > Aparência and in Mais. The operating system listener moves to the `<head>`'s `THEME_SCRIPT`, which re-reads `localStorage` on every change and only applies the theme when the choice is "Sistema".

Consequence: "Sistema" follows the operating system on every page, on desktop and mobile, with or without the picker mounted. The `ThemeSelector`'s own listener becomes redundant, but stays, so the component does not change.

## Enums and CSV headers in English (26/11/2026)

Context: [issue #8](https://github.com/juliolmuller/lacus-crm/issues/8) takes the code and documentation to English and keeps the interface in pt-BR. This is the first slice: the data that crosses boundaries (database, MCP, REST and CSV). Routes, comments and the other docs are left for the next PRs.

1. **Niche enums**: `niche_ticket` and `niche_openness` go from `alto|medio|baixo` and `alta|media|baixa` to `high|medium|low`. Migration `0005_english_enum_values` uses `ALTER TYPE … RENAME VALUE` (the type is not recreated) and also renames the keys of `settings.score_thresholds.ticketPoints`. The rollback does the reverse path, data included. The interface labels remain "Alto", "Médio" and "Baixo".
2. **Leads CSV**: the export writes the 39 headers in English. The import accepts the English headers and the old pt-BR ones, ignoring accents and case, and the "Ticket do nicho" field accepts `Alto/Médio/Baixo` and `high/medium/low`. The cells stay in pt-BR (Sim/Não, `dd/mm/aaaa` dates, status labels), because they are data and not headers.
3. **Row's internal key**: `Column.label` (the pt-BR header) remains the form label and the key of the row objects; `Column.header` (English) only exists in the file. Changing the internal key would force touching interface texts, which belong to issue #9.
4. **Niches spreadsheet** (`.data/nichos.csv`): keeps pt-BR headers and values, as it is source data. `parseNichesCsv` converts to the enum values.

Consequence: `niches_list` and the `niche` of `queue_claim_next` (and the equivalent REST) now return `high/medium/low`; claude.ai routines that compare those fields with the old values need to be updated. The service worker's offline cache does not store ticket or openness, so there is no old value to handle there. Since the migration renames values in use and the old code does not understand the new ones (nor the new, the old), apply it on Neon (`bun run db:migrate`) right before promoting the deploy; the rollback is `bun run db:rollback 1`.

## Invalid settings in the database and the dashboard period (26/11/2026)

Context: in [issue #12](https://github.com/juliolmuller/lacus-crm/issues/12) `crm_dashboard_summary` returned `validation_error: Invalid input`. That text only comes out of our `catch` (`toApiError` with `ZodError`), so the error came from inside `getDashboard`, where the only `parse` calls are the reads of `settings` (`score_thresholds`, `places_daily_budget`). The probable cause is migration `0005` not applied on Neon: `ticketPoints` still with `alto/medio/baixo` does not pass the new schema. Not reproduced in production.

1. **Invalid configuration in the database is a server error**: `parseSetting` throws `SettingError` (key and Zod issues) and `toApiError` turns it into `internal_error: Invalid setting in the database: <key>. Check that the migrations have been applied.`, logging the key and issues (never the value). `saveSetting` keeps `.parse`, because invalid user input remains `validation_error`. There is no tolerance for the old keys: accepting them would hide an unmigrated database, whose niche enums would also still be in Portuguese.
2. **`period` also accepts `"7"`, `"30"`, `"90"`**: the schema has no `transform` (the published JSON Schema stays representable) and `run` normalizes to a number. The default stays 30. It is hardening for clients that serialize numbers as text, not the cause of the bug.

Consequence: [issue #11](https://github.com/juliolmuller/lacus-crm/issues/11) (`crm_update_lead` and `crm_save_diagnosis` read `score_thresholds`) probably has the same cause; the MCP error format change stays on it. If the production database lacks `0005`, only applying it fixes the tool.

## MCP errors: validation details and empty `patch` (26/11/2026)

Context: [issue #11](https://github.com/juliolmuller/lacus-crm/issues/11) reported `validation_error: Invalid input` on every call to `crm_update_lead` and `crm_save_diagnosis`, with no field path. The probable cause is the same as the previous section (`score_thresholds` in the old format, now `internal_error`); this section deals with what made the diagnosis hard: the error did not say which field or key failed.

1. **MCP tool errors carry the details.** On `validation_error`, the text is `validation_error: Invalid input` followed by the issues in JSON (`[{path, code, message}]`, dotted `path`, root `''`) and the same goes in `structuredContent.error`. Other codes carry no `details`. REST now returns `details` in that compact shape (before it was the raw Zod issues).
2. **An empty `patch` in `crm_update_lead` is a no-op**: it returns the current lead, without writing and without an audit row (`not_found` if the id does not exist). In `crm_save_diagnosis`, an empty `patch` is normal (only the diagnosis text).
3. **No coercion of a `patch` arriving as JSON text.** `z.preprocess` would erase the fields from the published JSON Schema; tests through the real transport show that a typed `patch` works and that the text is refused.

Consequence: whoever uses MCP sees the refused field; outdated configuration appears as `internal_error` citing the key and pointing to run the migrations. Migrations must be applied before (or right after) the deploy that depends on them (`docs/DEPLOY.md`).

## Interaction body through MCP and REST (26/11/2026)

Context: [issue #13](https://github.com/juliolmuller/lacus-crm/issues/13). `crm_log_interaction` and `POST /api/v1/leads/:id/interactions` did not declare `body`, and zod silently discarded it; long texts ended up in `summary`.

Decision: optional `body` in the shared operation (`logInteractionOp`), at most 5000 characters, the same limit as the interface forms (and below the 8,000-character cut of the MCP text). The value goes through `trim` and empty becomes `null`. `summary` is the short title (recommended up to ~120 characters, no new validation).

Consequence: a single change covers MCP and REST, and OpenAPI shows `maxLength: 5000`. `crm_get_lead` already returned `body`. Above the limit, the response is `validation_error` (422 on REST); whoever sent `body` before saw the field ignored and now sees it saved. Several long `body` values can still exceed the cut of `crm_get_lead`'s text; the `structuredContent` stays complete.

## Automatic migrations on production deploys (27/11/2026)

Context: in [issue #17](https://github.com/juliolmuller/lacus-crm/issues/17) the code with migration `0005` went live without the migration on Neon (the probable cause of the failures in issues #11 and #12). The Vercel build only runs `next build`, and the migration was a manual step nothing reminded of. Front and back share the same schema, so the code cannot get ahead of the database, neither in production nor in local development.

1. **Mechanism: migrate inside the Vercel build, versioned in the repository.** `vercel.json` defines `"buildCommand": "bun run vercel-build"`, and the script is `next build && bun scripts/migrate.ts --deploy`. The migration runs **after** `next build`: a broken build never touches the database. It still runs before Vercel promotes the deploy, so a migration that fails (non-zero exit) fails the deploy and nothing is promoted. Nothing in `src/app` prerenders database data at build time (only the serwist and manifest routes are static, and none reads the database), so migrating after the build is safe. Rejected alternatives: (a) a GitHub Actions job on `main`, which runs in parallel with the Vercel deploy and would need a deployment block; (b) only a guard that fails, which would still leave a manual step on every deploy; (c) migrating at runtime in `instrumentation`, where cold starts race one another and the migration only happens with the code already live.
2. **Only production migrates.** The script uses `resolveDeployAction`, a pure function: with `VERCEL_ENV` other than `production` (preview, development, empty) it prints the skip line and exits 0 **without opening a connection**, because Preview and Production share the same Neon database (`docs/DEPLOY.md`). In production, `DATABASE_URL_UNPOOLED` is required: without it the build fails with a clear message, since the pooler (PgBouncer) breaks session advisory locks.
3. **Concurrency.** A session `pg_try_advisory_lock` on a single connection, retried every 1 s up to 120 s (`MIGRATIONS_LOCK_TIMEOUT_MS`). If it times out: `Another migration is in progress (lock held)` and the build fails. The second deploy, once it gets the lock, sees the database up to date.
4. **A single migrator.** `db:migrate` stops being `drizzle-kit migrate` and becomes `bun scripts/migrate.ts`, which uses `migrate()` from `drizzle-orm/node-postgres/migrator` (same `drizzle.__drizzle_migrations` table, same `created_at`, so `db:rollback` and CI stay the same) inside the same lock. `.env.local` is read without overriding variables already set, and the URL follows `drizzle.config.ts`'s precedence (`DATABASE_URL_UNPOOLED || DATABASE_URL`). `drizzle-kit generate` still generates the migrations.
5. **Manual migrations.** A migration with the line `-- lacus:manual`, or in the fixed list `LEGACY_MANUAL_MIGRATIONS` (today only `0005_english_enum_values`, which rewrites data and is incompatible with the previous code; existing migrations are not edited), is never applied by `--deploy`. If any is pending, the build fails **before applying anything**, with the tags and the steps (backup on Neon, `bun run db:migrate` on the owner's machine, redeploy). Local `db:migrate` ignores the marker: running it by hand is the explicit step. Rule for whoever writes migrations (in `AGENTS.md`): compatible with the code in production (expand/contract); if that is not possible, or if it rewrites/deletes data, it carries `-- lacus:manual`.
6. **Emergency skip.** `SKIP_DB_MIGRATIONS=1` in Production and redeploy: the build warns loudly (`ATENÇÃO: migrations puladas por SKIP_DB_MIGRATIONS`) and exits 0. The variable must be removed afterwards.
7. **A single definition of "behind".** `src/lib/db/migrations.ts` (no `server-only`, no `@/` imports) feeds `db:status`, the development warning and the deploy. Pending follows drizzle: journal entries with `when` greater than the largest applied `created_at` (table or schema missing: everything pending). `ahead` (the database has a `created_at` the journal does not know, for example on an older branch) only warns, never fails. `checkMigrationStatus` never throws and never includes a URL or credentials in the reason.
8. **Warning in development in `src/instrumentation.ts`**, with `NEXT_RUNTIME === 'nodejs' && NODE_ENV === 'development'`. The Next 16 docs say `register` runs **once**, on server startup, which covers `bun run dev` and `bunx next dev` (Playwright) without a duplicated `predev`. The check is fired and forgotten (`void … .catch(() => {})`) with a 2 s connection timeout: it does not block startup, does not migrate and never runs in production. That is why plan B (chaining a `db:status` into the `dev` script) was not needed. Silence when the database is up to date; an unreachable database becomes a hint, not an error.

Consequences:

- There is a brief window in which the old code serves against the new schema (the migration runs before promotion). Hence the expand/contract rule; what does not fit it goes to `-- lacus:manual`.
- All pending ones go into a single transaction (the drizzle migrator's behavior): if one fails, none is applied. The cost is that statements that cannot run in a transaction (`CREATE INDEX CONCURRENTLY`) are not supported by this flow: `-- lacus:manual` only takes the migration out of the deploy, and the manual `db:migrate` uses the same migrator, also in a transaction. There is no documented procedure for them: if one is ever needed, the case is handled outside the migrations, with a backup, and the decision is recorded here.
- Since the migration runs last, a build that fails for another reason never leaves the database migrated without the matching code. The reverse (migrated, but the promotion failed afterwards) leaves the database ahead of the old code, which the compatibility rule covers.
- Previews never migrate; they will only get their own schema when there is one Neon branch per preview (out of scope).
- The lock requires the direct (unpooled) URL and the variable must be exposed to the build in Production. Neon over TCP depends on `sslmode=require` in the URL, as it already did with `drizzle-kit migrate`.
- Applying `0005` on the production database remains a manual step for the owner. If it is still pending, the first Production build after the merge fails with the manual migration message; that is intentional.
- It was not possible to exercise the real Vercel build (Preview or Production) from the agent's environment; what was verified is in the PR.

## Explicit TLS mode on pg connections (28/11/2026)

Context: the first deploy after PR #21 printed, in the migrations step, `pg`'s `SECURITY WARNING`: `prefer`, `require` and `verify-ca` are aliases of `verify-full` in `pg@8`, and `pg@9` starts treating them with libpq semantics (encrypts, but does not verify the certificate). The URL comes from the Neon integration, which should not be edited by hand.

Decision: `withExplicitSslMode` (`src/lib/db/connection.ts`) swaps `prefer`/`require`/`verify-ca` for `verify-full` in the connection string of every `pg`/`NeonPool` of the app and scripts (`migrations.ts`, `rollback.ts`, `db/index.ts`, `drizzle.config.ts`). The swap is textual, only in the query string, without parsing the URL. The environment variables are left intact; `uselibpqcompat=true` was rejected as a solution (it weakens verification), but a URL that already carries it is left intact, as an explicit choice. Without `sslmode` in the URL, SSL is not forced (local Postgres stays as it is).

Consequences:

- Same TLS as today, without the warning, and upgrading to `pg@9` does not weaken verification.
- A Postgres with a self-signed certificate and `sslmode=require` fails, as it already failed on `pg@8`; to accept it, use `sslmode=no-verify` explicitly.
- The end of the warning can only be confirmed in the log of the first Production build after the merge (Preview does not migrate).

## Lead origin (28/11/2026)

Context: [issue #20](https://github.com/juliolmuller/lacus-crm/issues/20) asks for a restricted origin for each lead (where the contact came from), for future analysis. There was already `leads.data_source`, free and technical text (`google_places`, `import_sheet`, `manual`, `mcp`), written by the code and shown as "Origem"/"Origem dos dados". A second field with the same name would confuse. Besides, the dashboard's recent activity filtered `data_source = 'mcp'`, a value the routine never writes (`crm_upsert_leads` wrote `google_places`), so the item never showed up in production.

1. **Replace `data_source`, with expand/contract.** The new column `leads.origin` (enum `lead_origin`) is the only origin the code reads or writes, and the field disappears from the Drizzle schema. The physical column `data_source` **stays in the database** in this change: the old code keeps working between the migration and the promotion (it still writes `data_source`, and `origin` takes the default), and migration `0006_lead_origin` only adds and fills, so it is automatic (no `-- lacus:manual`). The technical provenance remains recorded where it already lived: `audit_log` (actor `mcp:<id>`, action `upsert_create`) and `source_sheet`. **Pending (contraction migration, follow-up issue):** `UPDATE leads SET origin = 'prospecting_automatic' WHERE origin = 'unknown' AND data_source = 'google_places'`, to catch the leads the old code created in the window, and then `DROP COLUMN data_source`. Since it deletes data, it carries `-- lacus:manual` and is born with `drizzle-kit generate --custom`. The Drizzle snapshot no longer lists `data_source`, on purpose.
2. **Postgres enum, not a reference table.** Like `contact_status` and `website_status`: typed end to end, zod and OpenAPI come for free and the labels stay in the code, where the i18n catalogs translate them (see "Runtime language: pt-BR and English (#9)"). The cost is that a new option requires a migration. An editable table in Configurações would avoid that, but needs a management screen and translated labels in data.
3. **Keys and labels** (single source: `src/lib/leads/labels.ts`, `originLabel`): `prospecting_automatic` Prospecção (automática), `prospecting_manual` Prospecção (manual), `referral` Indicação de outros clientes, `getninjas` GetNinjas, `website` Site, `instagram` Instagram, `other` Outro, `unknown` Não informada. The column is `NOT NULL DEFAULT 'unknown'`: a value in place of NULL, so filtering, export and analysis never have to deal with null.
4. **Legacy mapping in the migration:** `google_places` and `mcp` become `prospecting_automatic`; `manual`, `import_sheet`, `import_csv` and NULL become `unknown`, because they have no business meaning. The owner reclassifies later (the 53 leads imported from the spreadsheets stay as "Não informada"). The backfill turns off `trg_leads_updated_at` only during the `UPDATE`, in the same transaction, so as not to rewrite `updated_at` (the list sorts by it).
5. **Who defines the origin:** `crm_upsert_leads` accepts an optional `origin` (default `prospecting_automatic`) **only on insert**; an existing lead keeps its own, consistent with "only machine fields on an existing lead". The "Novo lead" dialog requires the Origem (default "Prospecção (manual)"). The import asks for the batch's "Origem dos leads novos" (default "Não informada") and accepts the optional `Origin`/`Origem` column per row (key or pt-BR label, ignoring accents and case; a filled value beats the batch and updates existing ones; empty is ignored; unknown is a row error). `scripts/import-data.ts` uses `unknown`. The detail's Dados tab edits the origin through the same `updateLeadAction` (edits through the interface do not generate an audit entry, today). `crm_update_lead` and `crm_save_diagnosis` accept `origin` in the `patch`.
6. **Filter:** the URL parameter `source` became `origin` (`parseAsStringLiteral(leadOrigins)`, single value), with the options coming from the labels and not from `selectDistinct`. Saved views with `source=` lose that filter (nuqs ignores unknown keys), which is acceptable: the old values no longer exist. `crm_search_leads` gained `origin`. No index: small table and low-cardinality column; revisit when the analysis widgets arrive.
7. **Dashboard:** the "lead created by MCP" item queries `origin = 'prospecting_automatic'`. Since the owner can also pick that origin by hand, the text became "Lead da prospecção automática: <lead>" and the internal `kind` became `auto_lead`.
8. **Export:** the CSV gained the 40th column, `Origin`, with the pt-BR label (including "Não informada"), to re-import without loss. Old exports, without the column, still import.
9. **Lossless rollback.** The `down` locks `leads` (`SHARE ROW EXCLUSIVE`, inside `db:rollback`'s transaction) so no write is lost between the copy and the `DROP COLUMN`, and gives the origin back to `data_source`: automatic becomes `google_places` (what the previous code writes) and the others become the enum's own key; `unknown` writes nothing. `0006` recognizes those keys when re-applied, so rollback + re-apply preserves the origin of all leads, including those created after the promotion and those the owner reclassified. As in the backfill, `updated_at` is not touched. Cost: after a rollback, `data_source` of reclassified leads no longer keeps the old technical provenance (`import_sheet`, for example), replaced by the owner's explicit classification. Known limit: `unknown` ("Não informada") means "not yet defined", and that is what lets the contraction repair (item 1) and the re-application of `0006` treat `data_source = 'google_places'` with `origin = 'unknown'` as automatic. A legacy `google_places` lead that the owner deliberately sets back to "Não informada" cannot be told apart from one created by the old code in the transition window, so it comes back as "Prospecção (automática)"; whoever wants another classification should pick "Outro".

### How to add a new origin

1. Add the key to `originLabel` (`src/lib/leads/labels.ts`, with the pt-BR label) and to `leadOrigin` (`src/lib/db/schema/enums.ts`); a unit test guarantees the two lists are equal.
2. Run `bun run db:generate`. The result is `ALTER TYPE "lead_origin" ADD VALUE '<key>'`, compatible with the code in production and therefore automatic.
3. Write the rollback by hand in `drizzle/down/`. Postgres does not remove an enum value, so recreating the type means: rename the old type, create the type without the value, `UPDATE` the rows that use the value to `'other'`, `ALTER COLUMN origin TYPE lead_origin USING origin::text::lead_origin` (dropping and restoring the `DEFAULT` around it) and `DROP TYPE` the old one.
4. `ADD VALUE` cannot be used in the same transaction that creates it: the migration must not use the new value (including in an `UPDATE`).

Consequences: a single "Origem" in the interface and in the data, ready for future analysis (widgets by origin, outside this change); the `data_source` key dies in a later manual migration; leads the old code creates between the migration and the promotion stay as "Não informada" until that contraction fixes them; routines and scripts that filtered by `data_source` need to use `origin`.

## Vercel Web Analytics (28/11/2026)

Context: issue [#19](https://github.com/juliolmuller/lacus-crm/issues/19) asks for simple, anonymous visit metrics with `@vercel/analytics` (2.0.1, caret like the other `@vercel/*`; the `peerDependencies` accept `next >= 13` and `react ^18 || ^19`, so Next 16.4.6 and React 19.3 are supported). The app is private, single-user, and many authenticated URLs carry data (`/leads/[id]`, `nuqs` filters in the query string); by default Web Analytics records the page URL.

Decision:

1. **Scope: public pages only.** Only visits to exactly `/login`, `/about`, `/privacy` and `/terms` are sent (`TRACKED_PATHS` in `src/lib/analytics/before-send.ts`). Everything else is discarded (`beforeSend` returns `null`): the entire `(app)` group, including `/leads/[id]`, plus `/consent`, `/~offline`, `/design-system` and any unknown path. It is an allowlist that fails closed, so a lead's id never leaves. Rejected alternative: tracking authenticated routes with masked dynamic segments; it is more complex and risky, and in a single-user app the usage numbers add little. It stays as a future path if the owner wants numbers for the whole app.
2. **Redaction.** The URL is rewritten to `origin + path`, which removes the query string (`?next=`, `?error=`, `nuqs` state) and the hash; the trailing slash is normalized before comparing with the allowlist. Events that are not `pageview` (custom `track()`, out of scope) and URLs that cannot be parsed are discarded.
3. **Environments: Production only.** `<Analytics />` is only rendered with `VERCEL_ENV === 'production'` (`analyticsEnabled`, in the root layout, which is already dynamic because of `headers()`). Preview uses the same database as production and only the owner accesses it; their traffic would only pollute the metrics. Local dev, Vitest and Playwright (`next dev` and the `next start` of `e2e:pwa`) have no `VERCEL_ENV`: nothing is sent, with no debug-mode noise and no 404 on `/_vercel/insights/script.js` outside Vercel.
4. **CSP unchanged.** The component injects `/_vercel/insights/script.js` at runtime from a Next chunk with a nonce, which `'strict-dynamic'` accepts; the beacons go to `/_vercel/insights/*` on the same origin, covered by `connect-src 'self'`. If the manual check in production shows a violation, only what it points at is fixed and recorded here. Nothing was loosened speculatively.
5. **The proxy matcher skips `/_vercel/`.** Vercel serves `/_vercel/insights/*` at the platform level, but if the proxy ever ran on those paths, a beacon coming from `/login` (without a session cookie) would be redirected to `/login`. It is defensive routing, not a CSP change.
6. **Service worker.** `/^\/_vercel(\/|$)/` goes into `NEVER` (`src/lib/pwa/cache-rules.ts`, with a test). Today the script would not be cached anyway (the only runtime cache is the snapshot and navigations are `NetworkOnly`) and the beacons are POST, already covered by `neverCache`; the rule prevents a future cache from capturing those paths. Offline, the beacons fail and the component swallows the error, with no effect on the app.
7. **Privacy policy.** The public `/privacy` page now cites Vercel Web Analytics and describes what Vercel documents: no cookies, a temporary visitor code renewed every day, the address of the public page without parameters, date and time, referrer, approximate country/region/city, device, operating system and browser. The policy's update date got its own constant (`PRIVACY_UPDATED_AT`, 28/11/2026), so `/terms` and `/about` do not show a date that is not theirs.

Consequences:

- There are no usage numbers for the authenticated screens.
- Preview does not appear in the Analytics dashboard.
- `@vercel/analytics` reads the script and beacon path from `NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH`/`..._CLIENT_CONFIG` when Vercel injects them; the default is `/_vercel/insights/*`, which is what the proxy exclusion and the service worker's `NEVER` rule cover. If a deploy uses another path, check the real paths in the smoke test and adjust those two rules. The manual check is only possible in Production, after the owner enables Analytics on the project (`docs/DEPLOY.md`, steps 1 and 8); the agent could not verify the behavior in a real deployment (script load, beacon payload, CSP on Vercel, dashboard).
- To widen the scope, change `TRACKED_PATHS` and the privacy policy together.
- `document.referrer` stays out of `beforeSend`: the script collects the referrer on its own, and with `strict-origin-when-cross-origin` a full load of a public page coming from an internal screen (for example, the expired-session redirect) would carry `/leads/<id>?q=…` as the referrer. That is why the app's `Referrer-Policy` became `strict-origin` (`next.config.ts`): the referrer is only the origin, even on same-site navigations. Nothing in the app reads `Referer`; Better Auth and Server Actions check `Origin`. An e2e test covers the case (`smoke.spec.ts`).
- Reverting is undoing the commit or turning Analytics off in the dashboard; nothing visible to the user depends on it. If the Hobby plan quota runs out, events simply stop being recorded.

## Claude session shortcut on the funnel card (30/11/2026)

Context: issue [#26](https://github.com/juliolmuller/lacus-crm/issues/26) asks for a button in the funnel card footer that opens the lead's Claude session (`leads.session_url`). lucide has no brand icons.

Decision:

1. **`BoardCard.sessionUrl`** holds the raw value; `safeUrl` sanitizes at render time, as in the other links. No new migration, MCP or REST.
2. **`ClaudeIcon`** (`src/components/ui/claude-icon.tsx`) is an inline SVG with the official symbol path from Simple Icons (CC0), with no new dependency. It also replaces the `Sparkles` of the session link in the funnel detail (`session-link.tsx`) and in the lead's quick actions, so the same link has the same icon across the whole app.
3. **44 px target with a 32 px icon.** The shortcut uses the same `ICON_CONTROL` as WhatsApp and the "Mover para…" menu (`deal-card.tsx`): 32 px visual and a 44 px touch area through a pseudo-element (`before:-inset-1.5`), without growing the card. The buttons sit 4 px apart, so the touch areas overlap a little at the boundary.
4. It shows on every card with a valid link, including Ganho and Perdido, outside the draggable body.

Consequences: clicking the shortcut does not open the drawer or start a drag; without an http(s) link the footer does not change.

## Status automation per effect (30/11/2026)

Context: the owner reported that the automatic stage and status changes get in the way (#30). This change delivers only the backend (#31); the "ask" dialog comes in #33 and the MCP/REST contract in #35.

Decision:

1. **`status_automation` setting** (key in `settings`, no migration): `interactionOutbound`, `interactionInbound` and `stageLeadStatus`, each `ask | auto | off`. Default: `ask`, `ask`, `auto`.
2. **Only `auto` applies.** `ask` is equivalent to `off` until the dialog (#33) exists. (changed on 30/11/2026, see "Confirming interaction effects")
3. **One mode per direction covers both effects.** `interactionOutbound` controls the advance to Abordado and the `contacted` status; `interactionInbound`, Em conversa and `replied`. The service receives two booleans (`advanceDeal`, `syncStatus`) so #33 can apply them separately. When the interaction moves the deal, the destination stage's status follows `syncStatus`, not `stageLeadStatus`.
4. **Always applied:** the interaction, `last_contact_at` and channel, the "Não contatar" flow (`opt_out`) and the rules (`applyRules`). Ganho, Perdido and reopening keep forcing the status.
5. **`moveDeal({ syncLeadStatus })`** only affects moving between open stages; reopening, Ganho and Perdido keep forcing the status.
6. **Without the option, the services keep D3** (MCP, REST and `saveDiagnosis` do not change; their output stays the same until #35). _(Superseded on 30/11/2026 by #35: MCP and REST require the explicit flags and ignore `status_automation`.)_ The interface's Server Actions, including completing a reminder with an interaction, read the setting.
7. **Pure preview** in `previewInteractionEffects` (`src/lib/funnel/status-sync.ts`); `logInteraction` and `moveDeal` return the proposed and the applied effects.

Consequences:

- With the defaults, logging an interaction in the app no longer moves the deal or the status.
- `interaction_logged` rules keep running; `deal_stage_entered` does not fire when the deal does not move.
- The "Sem resposta" (`no_response`) suggestion only appears with the lead in `contacted`, which now depends on the owner applying the status.

## Status automation screen (30/11/2026)

Context: #32 exposes in Configurações the `status_automation` setting from #31.

Decision:

1. **"Automação de status" section** right after "Funil" (`#automacao`), with a group of options per effect and a single "Salvar automação" button (no autosave, so as not to generate a toast per click or partial writes).
2. **Native radios in 44 px cards**, instead of the segmented control used for theme and density (36 px). The selected one does not depend on color alone: native dot checked, bold text and a thicker border (a 1 px ring over the border, without shifting the content).
3. **Validation** in the Server Action `saveStatusAutomationAction` (`requireOwner` and #31's zod schema, via `saveSetting`). Invalid values write nothing.
4. **Temporary sentence** in the section text: "Perguntar não aplica nada", because `ask` is equivalent to `off` until #33. #33 should remove it (there is a `TODO(#33)` in `page.tsx`).

Consequences:

- No migration: the setting lives in `settings` with defaults in the code.
- The section text warns that MCP and REST do not follow the setting (the explicit contract arrived in #35, which replaced the sentence).
- The section's e2e changes a global setting and runs in its own Playwright project (`settings`), desktop only and after the others, so it does not compete with tests that depend on the defaults.

## Confirming interaction effects (30/11/2026)

Context: with the `ask` mode (the default), the interface treated the interaction as `off` and the owner had no way to apply the stage and status change (#33).

Decision:

1. **Two trips to the server: preview, then save with an explicit decision.** `previewInteractionAction` only reads and returns the changes (or `null`, no dialog). The save actions accept `decision: { apply, remember }`. With `decision`, it beats the configured mode (it is the owner's choice, even if the setting changed in the meantime); without it, the previous behavior holds (`ask` does not apply). Applying or only logging holds for both effects together (`advanceDeal` and `syncStatus`), because the mode is per direction.
2. **The dialog only appears** on an outbound or inbound interaction, with the direction's mode on `ask` and with a stage and/or status change to propose. Notes, system, internal ones, a deal already at or past the target stage and an unchanged status never ask.
3. **"Não mostrar esta mensagem novamente"** only applies with "Aplicar mudanças" (saves `auto`) or "Só registrar a interação" (saves `off`), only for the interaction's direction, and in the same transaction as the interaction. Cancel ignores the checkbox.
4. **Completing a reminder with an interaction also confirms** (same fields and same reading of the setting). Completing without an interaction (including by swipe) never asks.
5. **A failed preview aborts the save**, with a toast, instead of guessing.
6. **`Dialog` gained `initialFocus` and `describedBy`** (optional): initial focus goes to "Aplicar mudanças" (not to the ✕) and the list of changes is read as the description.

Consequences:

- In `ask` mode each log makes two requests (preview and save); in `auto` and `off` modes the preview opens no dialog.
- Between the preview and the save the data may change: the service recomputes on save and only applies what still holds.
- The dialog's checkbox is a shortcut to change the `status_automation` setting per direction.
- MCP and REST are out (#35). Moving a deal with `stageLeadStatus` on `ask` still does not change the lead's status (changed on 30/11/2026, see "Confirming the lead status when moving deals"); the settings screen sentence (`TODO(#33)`) was rewritten to say so, rather than removed.
- The e2e changes the global automation and runs in Playwright's `effects` project, desktop only and after the `settings` project.

## Explicit effects contract in MCP and REST (30/11/2026)

Context: with per-effect automation (#31), the interface started to ask or to not move anything, but `crm_log_interaction`, `crm_save_diagnosis` and `crm_move_deal` still moved deals and changed the lead status on their own (#35, part of #30).

Decision:

1. **`crm_log_interaction`** (and `POST /api/v1/leads/:id/interactions`) gained `advance_deal` and `sync_lead_status`, both `boolean` with default `false`, wired straight to `logInteraction(..., { effects })`. MCP and REST **do not read `status_automation`**: only the flags count. The interaction, `last_contact_at`, the channel, the "Não contatar" flow (`opt_out`) and the `interaction_logged` rules always apply.
2. **Response** `{ interaction, reminderIds, effects: { proposed, applied } }`. In `deal`, each effect carries `dealId`, `fromStageId`, `toStageId` and the keys `fromStageKey`/`toStageKey`, so the assistant can call `crm_move_deal` with `stageKey`; `leadStatus` is `{ from, to }` or `null`.
3. **`crm_save_diagnosis`**: `advance` now defaults to `false` and there is `sync_lead_status` (`false`), which decides whether the stage change takes the lead's status along (without it, `advance: true` would still change the status implicitly; this goes beyond the issue's text). The response carries `dealMoved: { dealId, moved, suggested, reason? }` (`suggested: true` when the deal was in "A diagnosticar" and just was not moved) and `leadStatus: { proposed, applied }`.
4. **`crm_move_deal`**: `sync_lead_status` (`false`) applies between open stages and the response of those moves carries `leadStatus: { proposed, applied }`. **Ganho and Perdido always update the status** (the response is just the deal, without `leadStatus`), and **reopening** a closed deal still forces the status (item 5 of "Status automation per effect"), otherwise the lead would stay as Cliente/Perdido with an open deal.
5. **The diagnosis skill keeps the behavior** by asking explicitly: `docs/skills/diagnose-lead.md` passes `advance: true` and `sync_lead_status: true`, since the owner already confirmed the summary before the call and "the next lead" (`status: ["new"]` + `hasPriority`) depends on the status advancing.

Consequences:

- **Breaking change** for outside callers (routines and skills maintained on claude.ai): calls with the defaults stop moving the deal and the status; the instructions need to pass the flags or propose the effects to the owner.
- With the defaults, the "Sem resposta" (`no_response`) suggestion only appears after the owner applies `contacted`; `deal_stage_entered` rules do not fire when nothing moves.
- `crm_create_deal` still syncs the lead status with the creation stage (outside #35's scope; possible follow-up). _(Superseded for "A diagnosticar" on 11/12/2026 by "Entering "A diagnosticar" keeps the lead status (#128)".)_

## Confirming the lead status when moving deals (30/11/2026)

Context: with `stageLeadStatus` on `ask`, moving a deal between open stages did not change the lead's status and the owner had no way to apply it (#34).

Decision:

1. **Move first, ask only about the status.** The card moves optimistically and `moveDealAction` records the move as before (on `ask`, without applying the status). When there is a status to propose, the action returns `leadStatus: { from, to }` and the interface opens the dialog. "Atualizar status do lead" calls `applyStageLeadStatusAction`. Dragging is never blocked, there is no extra trip to the server and the optimistic update, the rollback and the refresh stay the same. Rejected alternative: a preview before the move, with the move waiting for the answer (two trips per move and the board stuck on "saving" with the dialog open).
2. **No "Cancelar".** The move is already saved. Esc, backdrop and ✕ count as "Só mover a negociação" without saving the checkbox; undoing the move still goes through the "Desfazer" toast.
3. **The "Desfazer" toast appears after the answer.** The modal `<dialog>` makes the page inert, so the toast action could not be clicked and it could expire. Moves without a dialog show the toast right away.
4. **The action recomputes on the server.** It only applies if the deal is still open at the dialog's `stageId`, with the same forward-only `syncLeadStatus`; otherwise it does nothing and still succeeds (the checkbox is still saved). Status and setting change in the same transaction.
5. **Undoing the move after updating the status does not revert the status**, as in `auto` mode (PLAN D3).
6. **Dialog condition (on the server):** `ask` mode and `proposed !== null && applied === null`. Reopening (dragging out of Ganho/Perdido) forces the status, so it does not ask.
7. **Replaced dialog:** if a new one arrives while another is pending, the pending one resolves as "Só mover" without saving the checkbox (a pending dialog never goes unanswered).

Consequences:

- No migration: the setting lives in `settings`.
- Ganho, Perdido and reopening stay as before; MCP and REST are out (#35).
- The e2e runs in the `effects` project (global setting), serially.

## Focus after moving a funnel card (30/11/2026)

Context: issue [#36](https://github.com/juliolmuller/lacus-crm/issues/36) (WCAG 2.4.3). When the card changes column, React unmounts the old `<li>` and mounts another in the new column, and keyboard focus falls to `body`. This applies to the "Mover para…" menu, to the Ganho/Perdido dialog (which does not call `close()`, so the browser does not restore focus) and to the rollback on a server error.

Decision:

1. **Pending focus in `FunnelBoard`.** A ref holds `{ id, part, col, since }`; a `useEffect` with no dependencies resolves it after every commit. If the card is already in `col`, it gets the focus; if it is not there yet and `cards` (server data) has changed since `since`, focus goes to the column's `<section>` (`tabIndex={-1}`, the "closest place"); otherwise it waits.
2. **The part that had focus gets it back**: the "Mover para…" button (menu) or the card body (drag).
3. **It never steals focus**: the effect only acts if focus is on `body` or on the card itself; anywhere else the pending one is discarded.
4. **Ganho/Perdido** stores the origin when opening the dialog: Cancel gives focus back to the card in the original column; confirming waits for `router.refresh()` to put it in Ganho/Perdido (or falls back to the column, if it is not among the 30 most recent).
5. **Undo** only refocuses the card if focus was on it; when clicked on the toast, nothing moves. A **server error** gives focus back to the card in the original column.
6. **Keyboard dragging** uses dnd-kit's `restoreFocus`, which already focuses the card body.
7. **The menu filters by the visible column** (the column's `stageId`, not `card.stageId`), so as not to offer the stage the card just entered before the refresh.
8. **The lead status dialog** ("Confirming the lead status when moving deals") needs no treatment of its own: focus had already returned to the card button in the new column before the server response opened it, and the native `<dialog>` gives it back to that button on close (Atualizar, Só mover or Esc). An e2e covers the three answers (`confirm-effects.spec.ts`).

Consequences: on mobile the board scrolls to the destination column after moving through the menu, because `focus()` scrolls the element into view. A column `<section>` can receive programmatic focus (it does not enter the Tab order). `MenuButton` and `Dialog` did not change.

## Settings in the sidebar footer (03/12/2026)

Context: Configurações appeared mixed with the work items in the sidebar's main list (#45).

Decision: on desktop it moves to the footer block, inside a `nav` named "Secundária", above Sair. `settingsNav` is the single definition; `desktopNav` filters it out and `moreNav` keeps it for mobile.

Consequences:

- The sidebar now has two navigation landmarks; Sair stays outside the `nav` because it is an action.
- Tab order: main list, Configurações, Sair, collapse, footer. _(superseded by "Sidebar collapse toggle in the header (03/12/2026)")_
- On mobile nothing changes: "Mais" still lists Configurações and is active on `/settings` (`bottom-nav`'s `moreRoutes`, which was not touched).
- Since `desktopNav` filters `settingsNav` by `href`, removing Design System (#43) or moving the collapse button (#40) does not require touching Configurações' position.

## An open reminder blocks automatic follow-ups (03/12/2026)

Context: each interaction is a new anchor (`rule:{id}:step:{i}:anchor:{interactionId}`), so the keys never collided. Only reminders of the same rule were replaced; manual ones, MCP ones, stalled-deal ones and those of other rules were ignored (the query filtered by `rule_id`), and follow-ups piled up (#53).

Decision: on `interaction_logged`, the pure engine receives all the lead's open reminders, applies `cancel_on` first and, if any remain open, creates nothing. The replay job uses the same guard. Replacement by a new anchor holds only for deal events. It is not configurable.

Consequences:

- A "Reunião marcada" logged as an outbound call with "Sem resposta" follow-ups open does **not** create "Preparar diagnóstico" (those follow-ups only cancel on inbound or a stage change); the owner creates it by hand or completes/cancels the follow-ups first.
- A reminder created in the same transaction by a stage rule fired by the interaction itself also blocks.
- On replay, an interaction blocked earlier may get the cadence later if, within 48 h, the lead ends up with no open reminder.
- Completing a reminder with an interaction stays the same: the completed one is already `done` before the interaction and `skipRuleIds` avoids restarting the cadence on the last step.
- The block lasts while the reminder is open, even with a distant due date: a "Retomar contato" (20 business days) or a future "Preparar diagnóstico" prevents new interaction cadences until it is completed or canceled (or canceled by inbound, when the rule has `cancel_on.inboundInteraction`).
- A proposal sent (outbound) with "Sem resposta" follow-ups still open does not create "Proposta enviada", for the same reason; the owner completes or cancels the open ones first, or creates the reminders by hand.
- The discard is silent: `meetingOn` and `resumeInDays` given in the form are ignored when there is an open reminder, and the response just carries zero reminders created. Warning in the interface stays as a future improvement.
- The job's replay does not receive `skipRuleIds`; it was already like that before this decision and stays the same. _(superseded by "Completing a reminder with a ready message does not start the first-contact cadence (#120)")_

## Design System link in Settings (03/12/2026)

Context: the `/design-system` guide is hardly used day to day and took up an item in the sidebar and in the "Mais" list.

Decision:

1. **It leaves the navigation.** `/design-system` leaves `moreNav` and `moreRoutes`; the route, the content and the access (behind login) do not change.
2. **It goes into Configurações > Aparência**, the closest section (theme and density), with a description and the "Abrir o Design System" link (secondary button, 44 px, same tab).
3. **No navigation item is highlighted on `/design-system`**; there is no special "active" rule just for that page.
4. **It stays out of the command palette.**

Consequences:

- No migration. SPEC and DESIGN.md cite the new path.
- The smoke e2e checks its absence from the navigation and the path through the link, on desktop (keyboard) and mobile.

## Claude session shortcut on reminders (03/12/2026)

Context: issue [#47](https://github.com/juliolmuller/lacus-crm/issues/47) asks, on the follow-up cards (home and `/calendar`), for the same shortcut to the lead's Claude session that already exists in the funnel.

Decision:

1. **`sessionUrl` comes from `reminderRow`** (`leads.session_url` in the join that already existed), so `listReminders` and the home's follow-ups card get the value without another query. The offline snapshot and the MCP and REST tools do not change, except `crm_dashboard_summary`, which returns `getDashboard` as is and now carries `sessionUrl` in the `followups` items.
2. **`ReminderView.sessionUrl` is optional.** `toReminderView` (lead and deal panels) does not fill it and does not show the button; only `rowToView` fills it.
3. **Sanitization at render time** with `safeUrl`: only http(s) becomes a link; `javascript:` or empty shows nothing.
4. **Visible label "Sessão"** with the accessible name `Sessão do Claude de {lead}` (starts with the visible label, WCAG 2.5.3), right after "WhatsApp", only on open reminders.
5. **44 px target only vertically:** the text shortcuts (WhatsApp and Sessão) share the `SHORTCUT_LINK` constant: 32 px tall and the touch area extended by a pseudo-element (`before:-inset-y-1.5`); horizontally the label already exceeds 44 px and there are 8 px between actions. WhatsApp gets the same target.

Consequences: no migration; `/design-system` shows a reminder with and without the button (fictional ids: the actions reject and never touch the database).

## Refreshing the funnel when returning to the tab (03/12/2026)

Context: agents (MCP) and other tabs change deals in the background and the funnel only updated after some interaction from the owner (#52).

Decision:

1. **Pure logic separated from React.** The rules (interval, de-duplication, busy, offline, one refresh at a time, deferred execution) live in `src/lib/refresh-on-focus.ts`, without React; the `useRefreshOnFocus` hook (`src/lib/hooks`) only wires that to `router.refresh()`. This way the unit project (Node, no jsdom) tests everything with a fake clock and `EventTarget`.
2. **Signals:** `focus` on the window and `visibilitychange` on the document, only with the page visible. De-duplication comes from the 5 s interval measured from the start of the last refresh; the first signal after mounting is never blocked.
3. **One refresh at a time:** it runs inside `startTransition` and the lock is released when `isPending` goes back to `false`; a 30 s safety timeout also releases it, so the gate never gets stuck.
4. **Busy defers, does not lose:** during a drag, a move being saved, Ganho/Perdido or status dialogs and an open drawer, the signal only marks "pending"; on release, a refresh runs (ignoring the interval) if the page is visible and online.
5. _(Superseded by #134: the deal opens as a page and `drawerOpen` was removed.)_ **The drawer counts as a funnel dialog.** `DealForm` uses `key={String(deal.updatedAt)}`; a refresh after the same deal changes from outside would remount the form and lose the typed text. Skipping the refresh with the drawer open is the only deterministic way to keep the text. Consequence: the drawer's content does not update on focus; on close, the page renders again and the pending refresh runs.
6. **Offline and errors in silence:** no refresh with `navigator.onLine === false`; exceptions are swallowed, with no toast or log.
7. **There may be two refreshes after a move:** `persist()` already calls `router.refresh()`; a refresh deferred during the move may run right before. They are idempotent and Next merges them, so we accept it without coupling `persist` to the hook.

Rejected alternatives: React Query (a new dependency for a single case), polling (cost and out of scope) and refreshing with the drawer open (loses what was typed).

Consequences:

- No migration or new dependency; only `FunnelBoard` uses the hook, other screens can adopt it later.

## Language: English outside the UI (03/12/2026)

Context: issues, PRs, commits and code kept coming out in Brazilian Portuguese even though the owner wants everything except UI text in English (issue #8). A scan found the causes in the harness, not in the agents:

1. `AGENTS.md`, the only rulebook that interactive sessions have, said "pt-BR only", "Docs are written in Brazilian Portuguese" and "subject in Brazilian Portuguese" for commits, and said nothing about issues, PRs, comments, identifiers or test names.
2. `claude-issue.yml` translated only the questions, plan, PR title and body and the commit subject, and said in its own prompt that this "overrides" `AGENTS.md`. Docs, comments, tests and identifiers still followed the Portuguese rule.
3. `claude-review.yml` told the reviewer to write inline comments and the summary in Portuguese, and review-fix commits then came out in Portuguese too.
4. Interactive (cloud and local) sessions had no override at all.
5. The existing corpus (docs, about 300 comment lines, most test titles, routes) is Portuguese, and agents imitate their surroundings.
6. Issue #8, which carries the translation and the `AGENTS.md` rewrite, was closed as completed after the partial PR #10 (enums and CSV headers), although most of its plan had not landed. That also satisfied the `blocked_by` of #9 (i18n).

Decision:

1. **One rule, in `AGENTS.md` ("Language")**: English for issues, PRs, review comments, commits, comments, identifiers, routes, file names, test names, logs, config and docs. Portuguese stays only for UI strings (until #9), user-facing messages, lead-facing templates, seeded business data and fixtures' business content. _(Partly superseded 23/12/2026: UI strings exist in pt-BR and English, see "Runtime language: pt-BR and English (#9)".)_
2. **Legacy Portuguese is not a style to copy** _(superseded 04/12/2026: the corpus is translated, see "Codebase and docs in English")_. New and changed text is English even next to Portuguese neighbors; unrelated text is translated by #8, not in passing; UI strings are never translated outside #9.
3. **The workflows follow the rule instead of overriding it**: the planner, the implementer and the reviewer all write in English, and the reviewer treats Portuguese outside the exemptions as a finding. `.github/pull_request_template.md` gives PRs the same English headings.
4. **New entries in this file are English.** The existing Portuguese sections were translated under #8; superseded ones are marked, never deleted.
5. **#8 was reopened** (its remaining steps are the routes, comments, tests, scripts and docs) so that #9 stays blocked until the codebase is actually in English.

Consequence: the issue workflow changes reach `claude-issue.yml` runs only when this lands on `main`, because its `issues` and `issue_comment` events use the workflow on the default branch. `claude-review.yml` runs on `pull_request`, which uses the workflow from the PR's merge commit, so its new prompt can be exercised on an eligible PR (with the `@claude` label) before merge. The reviewer reports metadata findings (PR title, body, commit subject), which have no changed line to anchor to, in one PR-level comment. Nothing prevents a Portuguese slip mechanically: commitlint cannot check the language, so the reviewer's finding is the enforcement. Existing Portuguese docs and code keep pulling agents toward Portuguese until #8 is done.

## Themed scrollbars (03/12/2026)

Context: the default thick, light scrollbars clashed with the dark UI (#39). Nothing in the code styled them.

Decision:

1. **Standard properties first, WebKit pseudo-elements only as a fallback.** `scrollbar-width: thin` and `scrollbar-color` live inside `@supports (scrollbar-color: auto)`; the `::-webkit-scrollbar*` rules live inside `@supports not (scrollbar-color: auto)`. In Chromium 121+ any standard property disables the pseudo-elements, and Safari supports `scrollbar-width` but (until recently) not `scrollbar-color`, so keeping `scrollbar-width` in the same block avoids a thin but uncolored bar there.
2. **Selector `*`.** `scrollbar-width` is not inherited, so the rule targets every element, `html` included. No `scrollbar-gutter`, never `scrollbar-width: none`. Overlay and touch scrollbars keep the system behavior.
3. **Tokens.** `--scrollbar-thumb` (= `--text-subtle`), `--scrollbar-thumb-hover` (= `--text-muted`), `--scrollbar-track` (transparent): aliases, so no new hex values. They are declared in both theme blocks because a custom property holding `var()` resolves where it is declared; declaring them once, on `html`, would give the light subtrees in `/design-system` the dark color.
4. **Contrast.** Dark `#7f8896`: about 5.4:1 on `--bg`, 4.4:1 on `--surface-3`. Light `#626c7b`: about 5.0:1 on `--bg`, 4.7:1 on `--surface-3`. Both are at least 3:1. `--border-strong` was rejected (below 3:1).
5. **Hover.** The standard properties cannot style hover, so only the WebKit fallback changes the thumb on `:hover`/`:active`. Hover carries no information, so this does not conflict with "never by color alone".

Consequence: Firefox and Chromium show no hover change. Classic (non-overlay) scrollbars take a few pixels less than the default, statically, with no layout shift.

## Sidebar collapse toggle in the header (03/12/2026)

Context: the "Recolher" button at the bottom of the sidebar was far from the logo and took a full row (#40).

Decision: the collapse control is an icon-only 44 px button in the sidebar header, on the same row as the logo when expanded (right-aligned) and stacked under the logo mark when collapsed (a 24 px mark plus a 44 px button do not fit side by side in 64 px). It has `title` plus `aria-label` ("Recolher menu" / "Expandir menu"), `aria-expanded`, and the same icons, persistence (`localStorage` `sidebar`) and width transition as before.

Consequences:

- New tab order: logo, toggle, Buscar, main list, Configurações, Sair, footer.
- The collapsed header is 88 px against 56 px expanded, so the nav shifts down 32 px on every toggle, and the toggle itself changes position between the two states (top right when expanded, under the mark when collapsed).
- The header row has `overflow-hidden`: its layout switches at once while the width still animates (260 ms), and without it the toggle is drawn outside the aside for a few frames while expanding. The row keeps at least 6 px of room around the 44 px button and the logo, so their focus rings (4 px) are not clipped.
- The mobile layout is unchanged.

## Deal amount through MCP (03/12/2026)

Context: the owner could fix a wrong or missing deal amount only in the app (#48). `updateDeal` already handled `value`, but no MCP tool exposed it, and `crm_create_deal` took any string, so a malformed amount reached `numeric(12, 2)` and failed as a database error.

Decision:

1. **`crm_update_deal`, MCP-only, `write` scope.** It changes only `deals.value`, on any deal (open, won or lost), and never moves the deal or touches the lead status. The other deal fields stay out until a use case appears. No REST route, no value history; the change is recorded in the audit log as `{ value: { from, to } }`.
2. **One shared amount schema** (`src/lib/validation/deal-value.ts`): a number, a plain decimal string (`^\d{1,10}(?:\.\d{1,2})?$`: dot separator, no thousands separator, no sign) or `null`. `crm_create_deal` uses it too, so both tools answer `validation_error` on `value`. The schema is a `refine`, not a `transform`, because zod transforms break JSON Schema generation for MCP and OpenAPI. The op normalizes to a 2-decimal string (`toDealValue`) inside `run`.
3. **The row is locked (`lockDeal`) before the update**, so the audited previous value is the one that was actually replaced, and an unknown id is `not_found` through the same `DealError` the service uses.
4. **The tool description and the validation message stay in pt-BR**, like the other tools: the assistant reads them in a pt-BR conversation. The docs touched are in English.

Consequences: `crm_create_deal` no longer accepts pt-BR amounts such as `"1.500,00"` (they return `validation_error`); plain amounts such as `"1500"` still work and are stored as `1500.00`. `/api/mcp` lists 22 tools; `/api/mcp/prospecting` is unchanged.

## Postponing deals: model and automatic resume (01/12/2026, revised on 03/12/2026)

Context: the owner needs to take a deal out of the way until a resume date without losing or closing it (#54). This step (#55) delivers only the model, the services and the automatic resume; board filters, reminders, interface and MCP come in #56 to #61.

Decision:

1. **Model.** `deals.snoozed_until date null` and `deals.snoozed_at timestamptz null`, with the CHECK `deals_snooze_consistency_chk` (both null or both filled). The postponed deal stays `status = 'open'`, in the same stage; the partial unique index `deals_one_open_per_lead_idx` does not change, so it still prevents a second open deal for the lead.
2. **Active.** An active deal is one with `snoozed_until is null or snoozed_until <= today`, with today on the São Paulo calendar (`spYmd`). `today` comes in as a parameter (`YYYY-MM-DD`), not from SQL's `now()`, so tests and the job control the clock. It counts as active again from the start of the resume day, even if the job has not run yet. The predicate exists in TS (`isDealActive`, `src/lib/funnel/deal-snooze.ts`) and in SQL (`dealActiveSql`, `src/lib/services/deal-active.ts`, apart so that `deals.ts` and `deal-snooze.ts` do not import each other); #56 to #61 should reuse it. The name `deal-snooze` avoids confusion with `src/lib/followups/snooze.ts` (postponing reminders).
3. **Dates.** The date is `YYYY-MM-DD`, real (2026-02-30 is refused), strictly after today and at most one year ahead (29/02 becomes 28/02 of the following year). A zod schema (`dealSnoozeUntil`) serves the edges and the service validates again (`INVALID_DATE`).
4. **Services.** `snoozeDeal` only accepts an open deal (`NOT_OPEN`) and, if already postponed, swaps the date. `unsnoozeDeal` on a deal with no postponement (including won or lost) is a no-op: it returns the deal and does not audit. If the date has arrived but the job has not cleared it yet, the fields are filled and the service clears and audits.
5. **Audit.** `entity 'deal'`: `snooze` with `{ from, to }` and `unsnooze` with `{ until, reason: 'manual' | 'due' }`; the manual actor comes from the caller and the job uses `job`.
6. **Closing clears.** Ganho, Perda (`closeTx`) and "Não contatar" (`setDoNotContact`) zero both fields. Moving between open stages and logging interactions do not touch the postponement.
7. **Own daily job.** The resume date is a day; the time does not matter. So the resume does not go in the hourly `followups` job: it has its own routine, `resume-deals` (`GET`/`POST /api/jobs/resume-deals`), once a day at 06:00 UTC (03:00 in São Paulo, already on the new day), through Vercel Cron in `crons` of `vercel.json`. On Hobby the cron runs up to ~59 min later, still before the first `followups` of the day (07:00 in São Paulo). The routine clears the open deals with `snoozed_until <= today` in a transaction and records one audit entry per deal (actor `job`, reason `due`); it is idempotent, records `job_runs` (`job = 'resume-deals'`, `X-Run-Id`/`ce-id`) and, if one day it fails, the next recovers. The correctness of the numbers does not depend on it: the active predicate already holds from the start of the day. `createStalled` (hourly job) also filters by the predicate, as a defense if the routine is late. The authorization of the `/api/jobs/*` routes is in `src/lib/api/job-auth.ts`.
8. **Migration `0007_deal_snooze`.** Only expands (nullable columns, no data rewrite), no `-- lacus:manual`. The rollback drops the postponements (the deals become active again), which the previous code already did by ignoring them.

Consequences:

- `BoardCard.snoozedUntil` and `getDealDetail().deal.snoozedUntil` are already exposed, but the board does not filter yet; deal rows in MCP and REST gain two nullable fields (additive).
- A deal that comes back after a long time has an old `stage_entered_at`; without an open reminder, the 07:00 `stalled` creates "Destravar negociação" right away. The "Retomar negociação" reminder is #61's and is born in the daily routine itself, before the first `followups` of the day, which prevents it (there is an open reminder). Until #61 lands, the effect is accepted.
- ~~Existing reminders are not recalculated when postponing.~~ Superseded by "Postponing a deal moves its open reminders" (#56) below: postponing now moves them.
- The dashboard (#57) applies the predicate: see "Postponed deals in the dashboard".
- The board filtering landed in #58 (see "Funnel board: hiding and showing postponed deals (#58)").

## Postponing a deal moves its open reminders (03/12/2026)

Context: after #55 a postponed deal kept its reminders on the old dates, so they fired during the postponement (#56, part of #54). The issue asked for pt-BR docs; AGENTS.md requires English for docs and new entries, and wins.

Decision (`snoozeDeal`, one transaction, no schema change):

1. **Base date.** Offsets are counted from a base: today on the first postponement; the previous `snoozed_until` when the deal is already postponed and still inactive (its reminders were placed relative to that date); today when the previous resume date has arrived but the daily job has not cleared it yet. The previous value is read before the update.
2. **Offset.** `dueYmd = spYmd(dueAt)`. If `dueYmd <= base` the offset is 0 (overdue, same-day, or created during the postponement before the old resume date). Otherwise it is `businessDaysBetween(base, dueYmd)`, and the new date is `addBusinessDays(resume, offset)`. A future reminder on a non-business day right after the base also has offset 0; accepted.
3. **Resume date on a non-business day.** Offset-0 reminders land on the resume date itself, since the owner picked it; offsets of 1 or more skip to business days.
4. **Time of day.** The São Paulo `HH:MM` of the old `dueAt` is kept, and so are its seconds and milliseconds (a reminder created over MCP can carry them). A shift that changes nothing, such as postponing again to the same date, therefore returns the same instant and is skipped (item 6).
5. **Order.** The new date is a non-decreasing function of the old date, so day order is kept; reminders collapsing onto one day are ordered by their own time of day, so two overdue ones can swap within the resume date.
6. **Which rows move.** `status = 'open' AND deal_id = deal.id`, locked `FOR UPDATE`. Done, canceled, deal-less and other deals' reminders are untouched. `durationMin`, `dedupeKey`, `snoozeCount` and `title` do not change, so the follow-up replay never creates duplicates. Rows whose date does not change (e.g. postponing again to the same date) are skipped: they are not marked `pending`, so no needless Google Calendar update, and are not counted in `remindersMoved`.
7. **Re-sync.** Moved rows get `syncStatus: 'pending'`, `syncAttempts: 0`, `syncError: null` (same as `updateReminder`); without a Google connection the next sync sets them back to `disabled`.
8. **Audit.** The deal's `snooze` entry gains `remindersMoved`: `{ from, to, remindersMoved }`, always present, one entry rather than one per reminder.
9. **Return shape.** `snoozeDeal` returns `{ deal, remindersMoved }`; the UI and MCP of #57+ report the count.
10. **Unsnoozing does nothing to reminders**, for both `unsnoozeDeal` and the `resume-deals` job. (The `resume-deals` part is superseded by "Resume items on the home and the return reminder (#61)": the job now creates a reminder when none is open; it still never moves or changes existing ones.)

Consequences: one extra `UPDATE` per moved reminder of the deal inside the snooze transaction (a deal has few). The pure date math is `shiftDueAt`/`snoozeShiftBase` in `src/lib/followups/deal-snooze-shift.ts`.

Lock order (added in the review of #80): `snoozeDeal` locks the deal and then its reminders, so `setDoNotContact` now locks the lead's open deals (by id) before it cancels the lead's reminders; the opposite order could deadlock when both run at once. For the same reason `createStalled` re-checks that the deal is open, active and has no open reminder under its row lock before inserting "Destravar negociação", so a deal postponed after the candidate query never gets a reminder the postponement would not move, and a "Retomar negociação" reminder inserted by `resume-deals` in between is not duplicated.

## Postponed deals in the dashboard (03/12/2026)

Context: a postponed deal (#55) stays `open`, so the dashboard kept counting it in "Valor em aberto", in the funnel bars and, through reminders linked to it, in the follow-up bands (#57, part of #54). Only `kpis`, `funnel` and `followups` read open deals; `distributions`, `bestNext`, `alerts` and `recentActivity` work from leads, the queue, Places usage and Google sync.

Decision:

1. **Off by default.** `DashboardFilters.includeSnoozed?: boolean`. Unset or `false`, the "open now" deal metrics count only active open deals, using the single predicate `dealActiveSql(today)` with `today = spYmd(now)` (a deal whose resume date is today or earlier counts again, even if `resume-deals` has not run). Won and lost deals are never affected.
2. **Funnel conversion is unchanged.** `reached` and `toNext` are a cohort of deals created in the period and measure how far each deal progressed; postponing does not undo that. Only the per-stage bars (count and R$ of open deals) skip postponed deals.
3. **Follow-ups.** With the filter off, a reminder is left out of the counts and lists when its `deal_id` points to an open deal that is not active (`not exists`). Reminders without a deal, or linked to won, lost or active deals, still show. `/calendar` is not changed.
4. **Surfaces.** A URL-backed checkbox "Incluir negociações adiadas" (`includeSnoozed=true`, dropped from the URL when off) and `include_snoozed` (boolean, default `false`) in `crm_dashboard_summary`. There is no REST dashboard route. `crm_dashboard_summary` still ignores niche and region (pre-existing, out of scope).
5. `hasOpenDeal`, the unique-open-deal rule and the stage-archiving checks are untouched: a postponed deal is still an open deal.

Consequences: the default numbers of the dashboard and of `crm_dashboard_summary` drop when deals are postponed; `include_snoozed: true` restores the previous behavior.

## Funnel board: hiding and showing postponed deals (#58)

Context: after #55 the board still showed every open deal, postponed or not. #58 hides the postponed ones by default and styles them when shown.

Decision:

1. **Service option.** `listBoard(db, { includeSnoozed?, today? })`; `includeSnoozed` defaults to `false` and `today` to `spYmd(new Date())` (tests inject it). Without it, `dealActiveSql(today)` is applied to the open-cards query and to the per-stage totals, so counts and sums follow the toggle. `BoardCard` gains `snoozed` (`!isDealActive`), and `listBoard` returns `snoozedCount` (open postponed deals in non-archived stages, whatever the toggle). A deal whose resume date is today is active and never hidden, even if the daily job has not cleared it.
2. **URL parameter `?snoozed=true`.** English, like the existing `deal` parameter (the issue suggested `?adiadas=1`). Parsed with nuqs `parseAsBoolean.withDefault(false)` on the client and `createLoader` on the server (`src/lib/funnel/board-filters.ts`); invalid values fall back to `false` and turning the switch off removes the parameter. Opening a deal builds the URL from the current search params, so the toggle survives opening and closing the drawer. _(Since #134 the board carries its params to `/funnel/<id>` and the back link restores them.)_
3. **Switch.** A `role="switch"` button with `aria-checked`, the visible label "Mostrar adiadas" and a 44 px target, always rendered next to the page title so the layout does not shift.
4. **Card marker.** Dashed `--snoozed` border, `CalendarClock` icon and "Adiada até dd/mm" (`dd/mm/aaaa` when the year differs from today's), formatted from the `YYYY-MM-DD` string without `Date`. Two new tokens, `--snoozed` and `--snoozed-text`, in both themes with a unit contrast test.
5. **Empty state.** The full-board empty state shows only when there are no cards, no counts and `snoozedCount === 0`; if every deal is postponed and the toggle is off, the columns show their own "Nenhuma negociação".
6. **Moving.** Moving a postponed deal between open stages keeps the postponement (`moveTx` never touches the snooze fields). Positions computed from visible neighbors stay valid with fractional keys. The follow-up rules still run for a moved or contacted postponed deal and create reminders linked to it, due in business days from today; they are hidden from the dashboard while the deal is postponed (#57) but stay on `/calendar` and in Google Calendar, because only the reminders that exist when the deal is postponed are shifted. Accepted for a single owner who acts on a postponed deal on purpose.

Consequences:

- Hidden cards may reappear between visible ones when the switch is turned on.
- `today` is computed on the server and passed down, so the client never uses its own timezone.

## Deal postpone UI (03/12/2026)

Context: #59 (part of #54) adds the UI over `snoozeDeal`/`unsnoozeDeal`. The issue asked for pt-BR SPEC text; AGENTS.md requires English for docs, so the SPEC bullet is in English with the UI labels quoted in pt-BR (as in #56).

Decision:

1. **Detail only, not the card menu.** The card's only menu is "Mover para…", a list of stages; a postpone item does not fit, and showing postponement on the board is a separate issue.
2. **When the actions show.** The page passes `today = spYmd(new Date())`. Not open: nothing. Open and `isDealActive`: the "Adiar negociação" button (this includes a deal whose resume date arrived but the daily job has not cleared yet; postponing again uses today as the base). Otherwise: the banner.
3. **Validation in three places, one source.** The form uses `noValidate` so pt-BR messages show instead of the browser's; the input still sets `min`/`max`. The client runs `validateSnoozeUntil`, the Server Action runs `dealSnoozeUntil` and the service validates again. An empty value is `Informe a data de retomada.` (`MSG_REQUIRED`), returned by `validateSnoozeUntil('')`.
4. **Quick choices.** "Em 1 semana" (+7 calendar days), "Em 1 mês" and "Em 3 meses" (same day, clamped to the month's last day). They fill the field and do not submit. Calendar days, since the service already handles non-business resume dates (#56, item 3).
5. **Actor `user`** for both actions.
6. **Toasts.** Snooze: `Negociação adiada até {date}. {n}` with "Nenhum lembrete movido." / "1 lembrete movido." / "{n} lembretes movidos."; reactivate: "Negociação reativada."; errors show the action's message. "Alterar data" uses the snooze toast.
7. **Date display.** `dd/mm` in the current São Paulo year, `dd/mm/aaaa` otherwise (`formatResumeDate` in `src/lib/format.ts`, shared with the board cards of #58), since the date can be a year ahead.
8. **Reactivate asks nothing**: no dialog, reminders stay (#56, item 10).
9. **Focus.** After a successful action the view swaps, so a "just acted" ref restores focus: to "Alterar data" after postponing, to "Adiar negociação" after reactivating. Closing the dialog (Esc, Cancel, ✕ or the backdrop) gives focus back to its trigger: the form unmounts instead of calling `dialog.close()`, so an effect does it. The form is a child that mounts on each open, so a canceled draft never comes back. A request that finishes after the form was closed still refreshes the view (the postponement is committed) but does not close or refocus a dialog the user has reopened since.

Consequences: no schema change. `Field` now accepts a `ref` (typed with `ComponentProps<'input'>`) so the dialog can focus the date input.

## Resume items on the home and the return reminder (#61)

Context: #61 (part of #54). A postponed deal is not a reminder, so when its resume date arrives and the daily `resume-deals` job clears the postponement, the return could pass unnoticed. The issue asked for pt-BR SPEC text; AGENTS.md requires English for docs, so the SPEC text is in English with the UI labels quoted in pt-BR (as in #56 and #59).

Decision:

1. **Computed on the home page, outside `getDashboard`.** `resumingDeals(db, f, now)` in `src/lib/services/dashboard.ts` is called by the home page next to `getDashboard`. It is not part of `getDashboard`/`followups`, so the `crm_dashboard_summary` output (MCP) and `/calendar` do not change.
2. **Band placement by São Paulo date.** `snoozed_until < today` is overdue (the job missed a day), `= today` is today (the job has not run yet, or failed), `today+1 … today+7` is next7 (same window as the reminders). Later dates are excluded.
3. **Which deals.** `status = 'open'`, `snoozed_until` within the window, lead not `do_not_contact` (the DB trigger refuses reminders for those leads and "resume" contradicts the flag), niche and region filters apply. `includeSnoozed` is ignored: the items exist to announce the return. Ordered by `snoozed_until, id`; no SQL limit.
4. **Merge with reminders.** Each band shows at most 8 items, reminders and resume items merged by date (`mergeFollowupItems`, `src/lib/dashboard/followup-items.ts`). Resume items cut by that limit are not lost: the band shows "Ver no funil mais N retomadas", linking to `/funnel?snoozed=true`. A resume item sorts at 00:00 of its date and comes first on a tie. Band counts are reminders + resume items. "Ver os N desta faixa" links to `/calendar`, which lists only reminders, so N is the reminder count and the link shows only when some reminders were left out.
5. **Return reminder in `resumeDueDeals`**, in the same transaction, for each resumed deal whose lead can be contacted and that has no open reminder: title "Retomar negociação", due at 09:00 (`RESUME_REMINDER_TIME`) of the run day in São Paulo, `source: 'rule'`, `dedupeKey` `resume:{dealId}:{cleared date}` with `ON CONFLICT DO NOTHING`, so a re-run or a recovery run creates it once. The job runs at 03:00 in São Paulo, before the 07:00 hourly run; a recovery run after 09:00 makes the reminder overdue at once. As it is open, `createStalled` does not add "Destravar negociação" for that deal.
6. **Manual "Reativar agora" creates no reminder**: the owner is acting on the deal right then (#59, item 8 is unchanged).
7. **Stats and audit.** `resumeDueDeals` returns `{ deals, reminders }`, so `stats.resumed` in the job response becomes that object. The `unsnooze` audit diff gains `reminderCreated`: `{ until, reason: 'due', reminderCreated }`.

Consequences: no schema change. On the resume day, reminders moved there by #56 show next to the resume item until the job clears `snoozed_until`. The item has its own style (dashed `--snoozed` border, `CalendarClock`, text "Retomar negociação" and the date) with the actions "Abrir negociação" and "Reativar agora".

## Deal postponement over MCP (03/12/2026)

Context: #60 (part of #54) exposes `snoozeDeal`/`unsnoozeDeal` as MCP tools. The issue asked for pt-BR docs; AGENTS.md requires English for docs and wins.

Decision:

1. **Tools.** `crm_snooze_deal` (`dealId`, `resume_on`) and `crm_unsnooze_deal` (`dealId`), both `write`, not exposed on `/api/mcp/prospecting`. They are thin adapters: the services already run their own transaction and audit with the caller as actor, so the ops add neither. There are still no REST routes for deals.
2. **Validation split.** `resume_on` is `z.iso.date()` (malformed → `validation_error` with path `resume_on`); the relative rules (after today, at most one year ahead) stay in the service, the single source of truth with the same pt-BR messages the UI uses.
3. **`INVALID_DATE` → `validation_error`** in `toApiError` (422) instead of the `conflict` fallthrough: a bad date is bad input, not a state conflict. Only `snoozeDeal` throws it. `NOT_OPEN` stays `conflict`, `NOT_FOUND` stays `not_found`.
4. **Shapes.** Snooze returns `{ deal, remindersMoved }`; unsnooze returns the deal row and, on a deal that is not postponed, returns it unchanged without an audit entry (idempotent, not an error).
5. **Visibility.** `crm_get_lead`, `crm_create_deal` and `crm_move_deal` already return the full deal row, so `snoozedUntil`/`snoozedAt` show up with no payload change; tests cover it.

Consequences: the MCP tool count goes from 22 to 24. Moved reminders reach Google Calendar through the existing `syncAfterWrite` for `write` ops.

## Node 26 and semantic-release 26 (03/12/2026)

**Context.** Issue #77. Node 26 is the current LTS and `semantic-release@26` requires Node `>=26.13` (latest 26.x at the time: 26.14.0). Until now nothing in the repo pinned Vercel's Node version; it was a dashboard setting only.

**Decision.**

1. `.nvmrc` is `26` and stays the single CI source: `ci.yml`, `release.yml` and `claude-issue.yml` read it through `node-version-file`, so no workflow was edited.
2. `package.json` gets `engines.node: "26.x"`. It pins Vercel (which only reads the major and runs the latest patch) and makes local installs warn on older Node. `26.x` rather than `>=26.13`: it pins the major without an open upper bound, and `semantic-release` checks its own `>=26.13` at runtime.
3. `semantic-release` goes to `^26.0.1`; the `@semantic-release/*` plugins and `.releaserc` are unchanged (all accept Node 26).
4. The release job needs no change. The v26 breaking changes are Node `>=26.13`, the bundled npm CLI v12 (only used by `@semantic-release/npm`, which is not used here) and a new check that the local branch matches the remote. The job runs on `push` to `main`, and `actions/checkout` checks out `main` at the pushed SHA, so they match; if another push lands during the run, the release is skipped, which is the desired behavior. semantic-release already unshallows the default shallow clone.

**Consequences.** Vercel builds and functions move to Node 26 on the next deploy; the owner confirms the Node.js Version shown in the Vercel project after that deployment. The `@types/node ^26` typings now match the runtime.

## Stubbing `@semantic-release/npm` to clear the audit job (03/12/2026)

**Context.** The CI `audit` job (`bun audit --audit-level=high`) failed with 18 high advisories, all in `tar@7.5.24`. It is bundled inside `npm@12.2.3`, which `@semantic-release/npm` depends on, and `semantic-release` itself depends on `@semantic-release/npm` (v25 and v26 alike, so the failure predates the v26 upgrade). Bundled dependencies cannot be overridden and `tar` 8 is a major bump, so `bun audit fix` and `overrides: { tar }` do nothing. The release does not use the plugin: `.releaserc` lists its plugins explicitly (commit-analyzer, release-notes-generator, git, github), and `@semantic-release/npm` is only in semantic-release's default plugin list, which an explicit `plugins` replaces. Nothing is published to npm (`private: true`).

**Decision.** `package.json` overrides `@semantic-release/npm` with an empty local package (`tools/stubs/semantic-release-npm`). The real plugin, the npm CLI and the vulnerable `tar` are no longer installed. Checked with `semantic-release --dry-run` on Node 26.14: every plugin of `.releaserc` loads and the run only stops at GitHub authentication, as expected without a token.

**Consequences.** `bun run audit:deps` passes (3 moderate and 1 low remain, below the `high` threshold). If the release ever needs the npm plugin (publishing, or a `.releaserc` without explicit `plugins`), remove the override and the stub, and fix the `tar` advisory another way (a newer `@semantic-release/npm`, or `bun audit --ignore`). The note in "Node 26 and semantic-release 26" about the bundled npm CLI is now moot.

## English output in scripts and root config (#88)

**Context.** Step 8 of the English translation (#8). The scripts in `scripts/` print messages to developers, to the Vercel build log and, in one case, to the owner (`.data/dnc-candidates.md`). Some of the text a script prints is not built in the script: `src/lib/db/migrations.ts` produces `formatMigrationStatus`, `MigrationLockTimeoutError`, the `DATABASE_URL_UNPOOLED é obrigatória…` error of `resolveDeployAction` and `ManualMigrationError`.

**Decision.**

1. Comments and developer-facing output of `scripts/*.ts`, `.env.example`, `next.config.ts`, `playwright*.config.ts` and `drizzle.config.ts` are in English. Line count and order, stdout/stderr channel, exit codes and `-- lacus:manual` handling are unchanged. The `migrate: <tag>` and `rollback: <tag>` prefixes are kept.
2. Messages that come from `src/lib/db/migrations.ts` are **not** changed here. They belong to the `src/lib` translation step, together with `tests/int/migration-status.test.ts` (which asserts `'DATABASE_URL não definida'`). Until then the build log mixes English (script lines) and Portuguese (library messages).
3. `.data/dnc-candidates.md` is in English, but the product term **"Não contatar"** stays because it matches the UI button.
4. Input file names in `.data/` (`nichos.csv`, `cidades.csv`, `fila.csv`, `uso-da-api.csv`, `leads_PR-Curitiba.csv`, `top-leads.csv`) are not renamed: they are the owner's exported spreadsheets.
5. The keys of `.data/import-report.json` and of the `db:import` console output become English (`nichos`→`niches`, `cidades`→`regions`, `fila`→`queue`, `usoApi`→`apiUsage`). Nothing reads that file; it is regenerated on every run.
6. Config values are untouched, including the Portuguese Playwright project names (`painel-desktop`, `painel-mobile`) and the spec regexes. They are identifiers and file names for the renaming step.
7. The older entry about the emergency skip keeps its Portuguese quote of the old output; the line now reads `WARNING: migrations skipped by SKIP_DB_MIGRATIONS…`.

**Consequences.** `docs/DEPLOY.md` quotes the new output. Anyone grepping old Portuguese build-log lines must use the English ones. Seeded business data (stage, template and rule names and bodies) is byte-identical.

## Routine and lead-diagnosis docs: English names, Portuguese prompt and skill (#95)

(04/12/2026)

**Context.** Step 15 of #8. `docs/ROTINA.md` documents the claude.ai prospecting routine and holds its scheduled-task prompt; `docs/skills/diagnosticar-lead.md` is the skill the owner uploads to claude.ai. Both had Portuguese names, and parts of them are instructions that make Claude write Portuguese for Brazilian leads, so they are business content rather than documentation.

**Decision.**

1. The files are `docs/ROUTINE.md` and `docs/skills/diagnose-lead.md`, moved with `git mv` so history follows.
2. In `ROUTINE.md` the explanatory prose is English. The fenced prompt block (including the Python script, `languageCode: "pt-BR"` and the `<CHAVE_PLACES_API>` placeholder) is unchanged byte for byte and labeled as intentionally Portuguese. Connector names, URLs, CRM UI labels (**Autorizar acesso**, **Fila**, **Marcar como pendente**, ...), claude.ai menu labels (pt-BR interface) and the sample phrases the owner types to Claude stay verbatim.
3. The skill file is content in its entirety and is only renamed (a 100% rename), including the front matter `name: 'diagnosticar-lead'`, which is not changed without the owner's agreement. Its English explanation lives in `ROUTINE.md` (sections 3 and 4), so no prose leaks into the uploaded skill.
4. References in other docs are path-only edits; the surrounding Portuguese sentences belong to their own #8 steps. Older entries of this file got the path updated in place and nothing else.
5. `src/components/settings/token-settings.tsx` mentions `docs/ROTINA.md` in a UI string. Only the file name token changed to `ROUTINE.md`; the Portuguese words are untouched. This is the one deliberate exception to "never change a UI string": it is a repository path, and leaving it would point to a file that no longer exists.

**Consequences.** The prompt block and the skill bytes did not change, so the owner has nothing to re-paste or re-upload for this change. The skill keeps its claude.ai name `diagnosticar-lead` while the repo file is `diagnose-lead.md`; renaming the front matter would create a new skill in claude.ai, so the old one would have to be deleted and the new one uploaded (documented in `ROUTINE.md` section 4). The anchor link from `ROUTINE.md` to `OPERATIONS.md#efeitos-explícitos-mudança-incompatível-35` depends on that heading staying Portuguese; update it when `OPERATIONS.md` is translated.

## Docs translation: glossary and quoted UI copy (04/12/2026)

**Context.** Issue #91, step 11 of #8, is the first doc translation. The later steps (SPEC, PLAN, DECISIONS, DEPLOY, GOOGLE, ROTINA, skills) need one shared vocabulary and one rule for text that the screen shows in Brazilian Portuguese.

**Decision.**

1. The glossary of recurring product terms lives in `README.md` (`## Glossary`), the repo's entry point. `DESIGN.md` links to it.
2. UI labels, menu paths and on-screen messages quoted in docs stay in pt-BR byte for byte, in quotes or bold (for example "Não contatar", Configurações > Aparência, and the `[db] N migrations pendentes…` terminal output while the script still prints it in Portuguese).
3. Code spans, commands, paths and file names that have not been renamed yet (`docs/ROTINA.md`, `.data/nichos.csv`) are untouched.
4. Comments inside fenced shell blocks are prose and are translated.

**Consequences.** Later doc translations reuse the glossary terms and extend the glossary when they add a recurring term. `docs/SPEC.md` still calls the brand section of `DESIGN.md` "Marca" until SPEC is translated.

## Comment-only edits to applied migrations (04/12/2026)

**Context.** Issue #89 (step 9 of the #8 translation) translates the Portuguese comments in `drizzle/*.sql` and `drizzle/down/*.sql`. Item 5 of "Migrações automáticas no deploy de produção" says existing migrations are not edited.

**Decision.** drizzle-orm 0.45.x identifies applied migrations by `created_at` (the journal `when`): `migrate()` in `pg-core/dialect.js` applies a migration only when the last applied row's `created_at` is lower than its `folderMillis`. The sha256 `hash` it stores in `drizzle.__drizzle_migrations` is never compared, and our status, deploy and rollback code (`src/lib/db/migrations.ts`, `scripts/rollback.ts`) also use `created_at` only. So comments in applied migrations may be edited. Statements, `--> statement-breakpoint` markers and the journal may not. The `-- lacus:manual` marker cannot be added to an applied migration after the fact: it only matters for pending migrations, which is why `0005` stays on the legacy list. No translated comment may start with `lacus:manual`.

**Consequences.** The stored `hash` differs between databases migrated before and after this change; that is harmless. If a future drizzle upgrade starts validating hashes, these edits would surface there, so re-check this on drizzle-orm major upgrades (v1).

## English route segments (#81) (04/12/2026)

**Context.** Issue #81, step 1 of #8, renames the Portuguese route segments. The app has a single user (the owner), so the old URLs need no support.

**Decision.**

1. **Mapping.**

   | Old               | New             |
   | ----------------- | --------------- |
   | `/funil`          | `/funnel`       |
   | `/fila`           | `/queue`        |
   | `/lembretes`      | `/reminders`    |
   | `/configuracoes`  | `/settings`     |
   | `/mais`           | `/more`         |
   | `/leads/importar` | `/leads/import` |
   | `/sobre`          | `/about`        |
   | `/privacidade`    | `/privacy`      |
   | `/termos`         | `/terms`        |

   _Partly superseded by #140: the UI pages `/queue` and `/reminders` are now `/automation` and `/calendar` (REST and MCP paths unchanged)._

2. **No backward compatibility.** The old paths return 404: no redirects, no proxy rewrites, no alias routes. The owner updates the Google consent-screen links and refreshes the installed PWA (docs/DEPLOY.md, "Route rename (#81): owner steps").
3. **Query parameters and hashes keep their names** (`?deal=` is a legacy redirect since #134). `?novo=1`, `?tab=`, `?deal=`, `?snoozed=`, `?google=<status>`, `#google`, `#tokens` and `#score` are contracts that the UI and the tests rely on; renaming them is a separate change.
4. **Not route segments, left untouched:** the import `kind` value `'fila'` (`/api/leads/import`, the import wizard) and the `.data/fila.csv` file name. They are a data contract, not URLs.
5. **Older entries are updated in place.** Paths inside earlier DECISIONS, SPEC and other docs now name the real routes, and the surrounding text is untouched. This mapping table is the only place the old paths remain.
6. **E2E specs follow the routes** (`funnel`, `queue`, `reminders`, `settings`, `confirm-effects`). The Playwright config regexes that serialize `settings.spec.ts` and `confirm-effects.spec.ts` were renamed in the same change.

**Consequences.** `tests/unit/routes.test.ts` checks that every navigation href and manifest shortcut resolves to an existing page and that no Portuguese route folder is left. `tests/e2e/smoke.spec.ts` checks that the new protected routes redirect to `/login` and that the new public pages open without a session.

## Skipping semantic-release on a push (04/12/2026)

**Context.** The #8 translation lands as many small merges into `main`, none of them user-facing, and each push to `main` runs the `Release` workflow. Cancelling the run by hand after the merge is a race: on #105 the run had already pushed the `v2.5.1` tag when it was cancelled.

**Decision.** The `release` job in `.github/workflows/release.yml` is skipped on a `push` whose head commit message contains `[skip release]`. Unlike `[skip ci]`, it leaves CI and the Vercel deploy untouched. Put the term in the merge commit message (for example with `gh api -X PUT repos/{owner}/{repo}/pulls/{n}/merge -f commit_message='[skip release]'`, or in the squash/merge message field). `workflow_dispatch` always runs.

**Consequences.** Skipped merges leave no release, and the next releasing push covers their commits in its notes, because semantic-release analyzes everything since the last tag.

## Comment translation: trailing comments (04/12/2026)

**Context.** The comment-only check in the #8 sub-issues (`git diff … | grep -vE '^[+-]\s*(//|\*|/\*)'`) only recognizes lines that start with a comment, so a translated comment that trails code (`foo(); // old text`) is printed as a code change.

**Decision.** Translate trailing comments in place, which is the smallest diff (moving them above the code would change the code line), and verify them with a second check that strips a trailing `// …` from each removed and added non-comment line and diffs what is left; the output must be empty.

**Consequences.** Every translation step reuses the same two checks, and the PR body says that the lines the first check prints are trailing comments. Re-run `eslint --fix` after translating: prettier re-wraps JSDoc blocks whose width changed.

## Non-UI technical messages in English (04/12/2026)

**Context.** After the comments and routes (#8), the remaining Portuguese outside the UI was runtime text produced by the adapters and infrastructure: MCP/REST tool and parameter descriptions, adapter error messages, OpenAPI summaries, migration and environment diagnostics, job route replies. These are read by agents and developers, not by the owner in the app.

**Decision.**

1. **Class (b), translated to English:** every MCP tool `description` and parameter `.describe(...)` in `src/lib/api/ops.ts`; adapter error texts in `src/lib/api/errors.ts`, `src/lib/api/rest.ts` and `src/lib/mcp/server.ts` (token, rate limit, scope, route); OpenAPI summaries; `SettingError`; zod messages of `src/lib/validation` that describe the API contract; `src/lib/db/migrations.ts` and `src/lib/env.ts` diagnostics; Google OAuth setup errors; the 401 text of the job and offline-snapshot routes. Field names, enum values, numbers and behavioral guarantees are unchanged. Quoted stage and status labels (for example "A diagnosticar", "Não contatar", "Perdido") are data and stay in pt-BR.
2. **Class (a), kept in pt-BR until #9 (i18n)** _(partly superseded 23/12/2026: the app now shows these messages in the interface language; the text REST and MCP forward is still the pt-BR one, see "Runtime language: pt-BR and English (#9)")_**:** messages that reach the owner's screen or that the services raise as business-rule errors (`LeadError`, `DealError`, `ReminderError` and `INVALID_DATE` texts in `src/lib/funnel/deal-snooze.ts`), the generic Server Action error, the score-threshold error, CSV import/export row and header errors, niche errors, crypto and `invalid_grant` texts, dashboard alert messages, the `Não autorizado` reply of the lead import/export routes, lead-facing templates, seeded niches and regions, and the business content of fixtures. REST and MCP forward these business-rule messages as they are.
3. **`code` is the stable contract.** `error.code` (REST and MCP) does not change; clients branch on it, never on `message`.

**Consequence.** The claude.ai prospecting routine and any client that copied tool descriptions must refresh them (the PR lists the changed texts). Documentation that quotes these messages was updated in the same change.

## Codebase and docs in English (04/12/2026)

**Context.** Closes the translation tracked in #8 (sub-issues #81–#96). The repository was written in Portuguese first; agents kept copying that style, so the whole corpus was translated in small, separately reviewed slices.

**Decision.**

1. **Everything that is not UI text is English**: code comments, identifiers, file and route names, test titles, scripts, config, docs, issues, PRs and commit messages. The route mapping is in "English route segments (#81)"; the doc renames (`docs/ROUTINE.md`, `docs/skills/diagnose-lead.md`) are in "Routine and lead-diagnosis docs (#95)"; the technical message split is in "Non-UI technical messages in English".
2. **Where Portuguese is allowed** _(partly superseded 23/12/2026: UI strings and user-facing errors live in the catalogs, in pt-BR and English, see "Runtime language: pt-BR and English (#9)")_: UI strings and user-facing errors (until the i18n work in #9), lead-facing message templates, seeded niches and regions, the business content of fixtures, the Portuguese prompt and skill blocks (they drive Portuguese output), quoted UI copy and labels in docs and comments (for example "Não contatar", "A diagnosticar"), stage and status labels as data, and the business-rule error messages listed in the technical-messages decision.
3. **No cheap automated guard.** A lint or CI rule that fails on Portuguese comments would need a stop-word heuristic with many false positives (quoted UI labels, fixtures, "São Paulo"), and a model-based check duplicates the Language rule that `claude-review.yml` already enforces on every PR. Reviewed and rejected; revisit if Portuguese starts creeping back.
4. **Agent instructions** (`AGENTS.md`, `claude-issue.yml`) no longer describe the corpus as half-translated.

**Consequence.** A leftover sweep (stop words and accented characters outside quotes, Portuguese file names) finds only the exceptions above.

## Ready-to-send messages on reminders (#115) (05/12/2026)

**Context.** The diagnosis skill produced the approach plan (three messages on three dates) only as chat text, and the owner had to copy each message, open WhatsApp or the mail client and paste it. A reminder had only a title, notes and a date; there was no MCP tool to edit a reminder, and the Calendar event carried a plain WhatsApp link without text. AGENTS.md still holds: follow-ups never send anything on their own.

**Decision.**

1. **Columns on `reminders`, not a separate table** (`message_channel`, `message_body`, `message_subject`, `message_bcc`, migration `0008_reminder_message`). A reminder has at most one message and it lives and dies with the reminder (cancel, complete, cascade), so there are no joins and the Calendar re-sync reuses the `updateReminder` reset.
2. **New enum `reminder_message_channel`** (`whatsapp`, `email`, `other`), separate from `template_channel` so the two vocabularies can evolve alone.
3. **The message is an all-or-nothing group.** At the API and service level it is one object `message: {channel, body, subject?, bcc?}`: `null` clears it and omitting it leaves it unchanged. Subject and BCC are normalization, not validation: for `whatsapp` and `other` they are ignored and stored as `null`. CHECK constraints enforce the same rules in the database (a body needs a channel; subject and BCC only for `email`, written with `is not distinct from` so a subject with no channel at all is rejected too).
4. **Limits.** Body 1 to 1,500 characters (keeps an encoded `mailto:` around 2 KB for typical pt-BR text; `wa.me` takes it), subject up to 200, BCC up to 10 valid addresses (separated by commas or semicolons, stored as `a@x.com,b@y.com`: trimmed, lowercased, de-duplicated; empty becomes `null`). Subject and BCC are only validated for `email`; for the other channels they are discarded unchecked, so changing the channel never trips on stale e-mail fields. BCC addresses use Zod's `email()` with a wider local part (RFC 5322 characters such as `/`) and still need a dotted domain.
5. **Links are computed on read, never stored**, from the lead's current phone and e-mail, so they follow later edits. WhatsApp uses `phone_e164` whether or not `has_whatsapp` is set, because the owner chose the channel. A missing phone or e-mail gives "no link plus the reason", never a broken link; `other` only offers copying.
6. **`open-zap@1.0.1` is a normal dependency** (zero-dependency MIT library by the project owner; it runs in server and client code). `whatsappUrl(e164, text?)` stays the single entry point and is reimplemented on top of it, guarded by `isValidPhone` so callers never see its `TypeError`/`RangeError`. Two differences from the old hand-built URL: an invalid phone now returns `null` instead of a URL with whatever digits were left, and `\r\n` in the text becomes `%0A`. The `mailto:` builder (`mailtoUrl`) is ours: `encodeURIComponent` everywhere (`%20`, never `+`), line breaks as `%0D%0A`, literal commas between BCC addresses.
7. **MCP/REST shape.** Reminders carry the raw columns plus `waLink` and `mailtoLink` (each `null` when not applicable or the contact is missing). New tool `crm_update_reminder` (25 tools on `/api/mcp`; not on the prospecting connector) and REST `POST /reminders` and `PATCH /reminders/:id`. `createReminder` (the service, so the Server Action, MCP, REST and the diagnosis all get it) rejects a `dealId` of another lead with `ReminderError('NOT_FOUND')`, because the reminders trigger would silently re-point the reminder to that deal's lead.
8. **`approaches` in `crm_save_diagnosis`** are regular `mcp` reminders created in the diagnosis transaction: any failure (a foreign `dealId`, a "Não contatar" lead) rolls back the lead patch, the note and every reminder, and each is audited like `crm_create_reminder`. Without an explicit `dealId` they are linked to the lead's open deal (`null` keeps one unlinked), so snoozing the deal moves the whole plan. Redoing a diagnosis does not replace an earlier plan: the skill checks the open `reminders` of `crm_get_lead` first. They are open reminders, so the rule from #53 (a lead with an open reminder gets no automatic cadence) keeps the cadence from duplicating them when the owner later logs message 1.
9. **Calendar.** The event description gets the message link and, always, the plain text; an 8,000-character guard drops the link when the encoded text is too long and, if the description is still over, shortens the notes (never the message text). The guard is conservative: no maximum is documented and rendering of `mailto:`/long `wa.me` links is still to be checked by the owner (docs/GOOGLE.md).
10. **UI.** The reminder card shows "Enviar por WhatsApp" (replacing the plain WhatsApp shortcut, so there are never two WhatsApp links) or "Enviar por e-mail", "Copiar mensagem" and the collapsible text; the funnel card gets a "Enviar mensagem pronta" icon link for the lead's next open reminder with a WhatsApp or e-mail message. _(placement superseded by "Ready-message actions on the reminder's message line (#126)")_
11. **Known limit: concluding the last approach reminder with an interaction.** `completeReminder` suppresses the cadence restart only for reminders that belong to a rule step (`rule:` dedupe key). Approach reminders are plain `mcp` reminders with no rule, so when the last open one is completed _with_ an outbound interaction there is no open reminder left and the first-contact rule creates its three reminders after the plan ended. The skill therefore tells the owner to log the interaction first (the reminder is still open, so by #53 nothing is created) and then complete the last reminder without one. Changing the engine (for example skipping first-contact rules when a reminder with a message is completed) was left out on purpose: it alters when cadences start for every reminder with a message, and that is a product choice to make separately. _(superseded by "Completing a reminder with a ready message does not start the first-contact cadence (#120)")_

**Consequence.** Existing reminders are untouched (additive migration, applied automatically; rollback drops only the four columns and the enum). The `diagnosticar-lead` skill (`docs/skills/diagnose-lead.md`) now saves the three-message plan through `approaches` and has to be re-uploaded to claude.ai (docs/ROUTINE.md). Clicking a link logs no interaction, so completing the reminder with an interaction stays the owner's step. `toReminderView` takes the lead's contact instead of only its name.

## Completing a reminder with a ready message does not start the first-contact cadence (#120) (07/12/2026)

**Context.** `completeReminder` marks the reminder `done` and then logs the interaction, so when the completed reminder was the last open one, #53 no longer blocks and the generic first-contact rule ("Sem resposta") creates three reminders. Only cadence steps were protected (`skipRuleIds`). For the approach reminders saved with the diagnosis this restarted a cadence right after the plan ended; item 11 of "Ready-to-send messages on reminders (#115)" worked around it in the skill. Finding while planning the fix: the hourly follow-up job replays every interaction of the last 48 h without `skipRuleIds`, so once the last reminder is `done` the replay would create the cadence anyway, an hour later. The same gap already let a completed last cadence step restart its cadence on replay.

**Decision.**

1. The engine gets a narrow option, `skipFirstContact`, threaded through `logInteraction` and `applyRules` to `planFollowups`, which drops the rules for which `isFirstContact` holds (it stays private to the engine). It is not a list of rule ids, so no service has to load rules.
2. `completionSkips(reminder)` (`src/lib/services/reminders.ts`) is the single place that decides the skips: the step's rule id (if the reminder is a cadence step) and `skipFirstContact` when `message_channel` is not null (any channel). `completeReminder` and the replay both use it.
3. New nullable column `reminders.completed_by_interaction_id` (FK to `interactions`, `ON DELETE SET NULL`, partial index), set by `completeReminder` when an interaction is recorded. Internal only: no API input, no UI. Migration 0009 is expand-only and applied automatically.
4. `reapplyRules` loads the reminders linked to the replayed interactions and passes the same `completionSkips` to `applyRules`.
5. Scope stays on reminders with a ready message. Manual, MCP (without a message) and stalled-deal reminders behave as before. `crm_complete_reminder` is unchanged (it records no interaction).
6. Every other rule still applies to the interaction: a proposal logged while completing an approach reminder still creates the proposal cadence; meeting, `asked_later` and inbound rules and their `cancel_on` work as before, and #53 is unchanged.

**Consequence.** The workaround (log first, then complete without an interaction) is no longer needed and the `diagnosticar-lead` skill text was simplified (it has to be re-uploaded to claude.ai, docs/ROUTINE.md). The replay now also respects step skips, so a completed last cadence step is no longer restarted. Interactions logged within the 48 h before the deploy have no link, a transition window in which the cadence can still be created once. Raw reminder rows returned by MCP (e.g. `crm_get_lead`) gain `completedByInteractionId` (always `null` for open reminders). Possible follow-up, an owner decision: extend the skip to every reminder that is not a cadence step. Known limit: the replay only knows the interactions linked through `completed_by_interaction_id`; an interaction logged on its own while the last reminder is open, followed by completing that reminder without an interaction, is still replayed as a first contact an hour later (the skill therefore says to complete with the interaction).

## Backdated history entries (#121) (07/12/2026)

**Context.** The connected agent records things that already happened (a call yesterday, a reminder done last week). `crm_log_interaction` already took `occurredAt` but did not document it, `crm_complete_reminder` always completed "now", and nothing told the owner that an entry was recorded later than it happened. A past `occurredAt` also anchors the follow-up cadences on that day, so an ordinary cadence could create reminders that were already overdue. Stage moves (`crm_move_deal`) drive the stalled-deal job and stage cadences, so backdating them has wider consequences and is out of scope, as are deal creation, lead edits and editing an entry's date afterwards.

**Decision.**

1. **Marker data: a nullable `recorded_at timestamptz` on `interactions` and `reminders`** (migration `0010_history_recorded_at`, expand-only, rollback in `drizzle/down/`). It is set only when the entry is backdated and holds the real time the write happened; `NULL` means "not backdated". `interactions.created_at` is not reused: one rule and one column for both tables, no comparison at read time, and the migration cannot flag old rows (they get `NULL`).
2. **Tolerance: `BACKDATE_TOLERANCE_MS = 5 * 60_000`** (`src/lib/history-date.ts`). An entry is backdated when `now - date > tolerance`; a date is rejected as "in the future" when `date - now > tolerance`, so clock skew between the agent and the server is accepted in both directions.
3. **Imports are never marked** (`createdBy === 'import'` keeps `recorded_at` null whatever the date).
4. **Validation lives at the boundary.** `historyDate` (zod, ISO 8601 with offset, no instant before year 1 UTC because PostgreSQL cannot store it, no future beyond the tolerance, error `Date cannot be in the future`) is used by `crm_log_interaction.occurredAt` and the new `crm_complete_reminder.completedAt` in the shared ops, so MCP and REST behave the same and return `validation_error` with the field path. The services receive `Date`s and only compute `recordedAt`. Over MCP the SDK validates the input schema before the tool runs and still answers with a tool error (`isError`, field path in the text), covered by an e2e test. REST now rejects a request body that is not valid JSON, or valid JSON that is not an object (`null`, array, primitive), with `validation_error` instead of treating it as `{}`, so a truncated `{"completedAt": …` can no longer complete a reminder "now". The UI Server Actions keep their schemas with no date field: the UI cannot backdate, it only shows the marker.
5. **Reminder completion.** `completeReminder(db, id, { completedAt? })` writes `completed_at = completedAt` (default now) and `recorded_at` when backdated. If it is also given an interaction without its own `occurredAt`, that interaction takes `completedAt`. New REST route `POST /reminders/:id/complete` (scope `write`) maps to the same op; `crm_complete_reminder` stays off `/api/mcp/prospecting`.
6. **Follow-up rules with a backdated interaction.** Cadences keep anchoring on `occurredAt`. A rule reminder is never created already overdue: among the steps whose computed due date is before now, only the last one is created, with `dueAt = now`; the others are dropped and future steps keep their dates. This refines the issue's "clamp to now" suggestion, which alone would stack several reminders of the same cadence at the same instant. The collapse is computed over all steps before the `existingKeys` filter, so the 48 h replay job never brings back a dropped step. The engine receives an explicit `backdated` flag, set by `applyRules` from the stored `recorded_at`, and not a `now - at` comparison: the replay job reapplies ordinary interactions hours after they happened, and those must keep today's behavior (a negative offset that falls in the past still clamps to now). The #53 guard (an open reminder blocks new ones) is unchanged.
7. **UI.** `BackdatedBadge` (a client leaf) shows "Data retroativa" with an icon, with a tooltip "Registrado em <data e hora>" (hover, keyboard focus and tap; closes with Escape and on blur) in the deal timeline, the lead timeline and the completed reminders list (the badge on a reminder only when `status = done`). A backdated completed reminder also shows "Concluído em <data>", so the owner sees which date the badge refers to; ordinary rows do not change. The home activity feed has no marker.

**Consequence.** Existing rows are not flagged and ordinary entries look and behave as before. Existing integration tests that used a fixed past date as "now" (`tests/int/followups.test.ts`) now pin the clock to it, because an interaction on a past date is by definition backdated. `crm_get_lead` and the reminder tools return the new `recordedAt` field. `docs/skills/diagnose-lead.md` is unchanged, so the `diagnosticar-lead` skill does not need re-uploading. Stage moves stay unable to be backdated.

## Pointer cursor on enabled controls (#124) (08/12/2026)

**Context.** Tailwind v4 preflight leaves the default cursor on `button`, so buttons did not look clickable while links did. `Button` also used `disabled:pointer-events-none`, which hid any disabled cursor.

**Decision.**

1. One global rule in the existing `@layer base` of `globals.css`, wrapped in `:where()` (zero specificity): `pointer` on `button`, `[role='button']`, `[role='menuitem']`, `summary`, `select`, checkbox, radio and file inputs, and labels containing those inputs. Utilities (`cursor-grab`, `cursor-grabbing`, `cursor-not-allowed`, `cursor-pointer`) always win. `[role='option']` is left out: the command palette keeps its own class.
2. Disabled (`:disabled`, `[aria-disabled='true']`, labels with a disabled checkbox, radio or file input) get `not-allowed`. The label rule is scoped to the same input types as the enabled one, so a label around a disabled text input is left alone.
3. `Button` drops `disabled:pointer-events-none` so the cursor is visible; the native attribute still blocks clicks and submits. Every variant hover is prefixed with `not-disabled:` (not `enabled:`, so it still works on `<a>` and `<summary>` styled with `buttonVariants`).
4. A busy `Button` keeps `aria-busy:pointer-events-none`: clicks and hover stay blocked and the cursor falls through to the surface underneath, never the pointer. A `wait` cursor would need a JS click guard in `Button`, which was rejected.
5. The redundant `cursor-pointer` classes were removed (labels, summaries, import wizard); the command palette items, `cursor-grab`, `cursor-grabbing` and `disabled:cursor-not-allowed` stay.
6. `MenuButton` is unchanged; the rule covers its trigger and items.

**Consequence.** New controls need no cursor class and utilities still override. Disabled buttons now receive hover and pointer events (a `title` tooltip shows) but no click and no hover style; a disabled button inside a draggable card still lets the card receive `pointerdown`, as before. The `/design-system` "Cursor" section and `tests/e2e/cursor.spec.ts` pin the behavior.

## Ready-message actions on the reminder's message line (#126) (08/12/2026)

**Context.** On a reminder card with a ready-to-send message (#115), the send link, "Copiar mensagem", Concluir, Adiar, Editar, the missing-contact hint and the Claude session link shared one button row, which wrapped in the deal drawer. The "Mensagem pronta · channel" line was the `<summary>` of a `<details>`; a summary cannot hold interactive controls, and controls placed outside `<details>` would show below the preview once it opened.

**Decision.**

1. The "Mensagem pronta" line is one row: a toggle button, the channel and an icon-only copy button. The channel text is the send link ("WhatsApp", accessible name "Enviar por WhatsApp"; "E-mail", accessible name "Enviar por e-mail"; the visible text is contained in the name). Copy is an icon button named "Copiar mensagem" with a 44 px target.
2. The disclosure is a `<button aria-expanded aria-controls>` with local state instead of `<details>`, and the preview is rendered only while expanded. Following the link does not toggle it.
3. The channel is plain text when there is nothing to open (`missing`, `other`) and for done or canceled reminders, which get no link and no copy button, as before. Copy stays on open reminders, including `missing` and `other`.
4. The missing-contact hint stays in the bottom row, with Concluir, Adiar, Editar, the plain WhatsApp shortcut and the session link.

**Consequence.** The bottom row no longer wraps because of the message actions. The change applies wherever `ReminderItem` renders (reminders page, lead tab, home card, deal drawer). Links, `copyMessage` and the data model are unchanged.

## Entering "A diagnosticar" keeps the lead status (#128) (11/12/2026)

**Context.** `createDeal` opens deals at "A diagnosticar", whose `lead_status` mapping is `to_contact` (PLAN D2), so creating a deal took a lead from "Novo" to "A abordar" before it was diagnosed. This would also have hit the prospecting upsert (#129).

**Decision.**

1. `syncLeadStatus` in `src/lib/services/deals.ts` takes the stage's status through `stageEntryStatus` (`src/lib/funnel/status-sync.ts`): the stage with key `to_diagnose` sets no status. Every channel (UI, MCP, REST, services) inherits it, so no `ask` dialog or proposal appears for moves into that stage.
2. Moving back to "A diagnosticar" from a later open stage usually changed nothing already (forward-only sync). The exception was a lead still at "Novo" whose deal had moved forward without syncing the status (MCP defaults, `off` mode), which jumped to "A abordar" on the way back. It is now explicitly null for any `sync_lead_status` value, so no confirmation dialog is proposed in the `ask` mode either.
3. Reopening a closed deal (Ganho/Perdido) there is the exception: the mapping still applies (`to_contact`), because a lead left "Perdido" or "Cliente" with an open deal would be inconsistent.
4. The mapping stays as is: no migration, no seed change, no backfill. Setting it to NULL was rejected because it would also drop the reopen behavior.

**Consequence.** The "Status do lead" setting of the "A diagnosticar" stage only matters when a closed deal is reopened there. `crm_create_deal` in other stages still syncs the status and still ignores `status_automation`. Leads already moved to "A abordar" by the old rule are not corrected. The rule depends on the fixed stage key `to_diagnose` (keys are not editable). Follow-up rules that read the lead status on `deal_created` now see the status the lead had before the deal.

## Prospecting upsert opens the "A diagnosticar" deal (#129) (11/12/2026)

**Context.** The routine runs with a `prospecting`-only token, which cannot call `crm_create_deal`, so the leads it created had no deal and never showed up in the funnel. Creating the deal in the upsert service also meant deciding what rules, jobs and metrics do with those deals.

**Decision.**

1. **Origin.** New `prospecting` value in the `actor_source` enum (additive migration `0011`; the rollback maps it to `import`). `createDeal` writes it to `deal_stage_history.source`. The rules engine ignores it like `import`, so the hourly `reapplyRules` replay ignores it too. Reusing `import` was rejected: it would mislabel the history. UI label: "prospecção".
2. **Who gets a deal.** Inserted leads always. Matched, non-skipped leads only if no row in `deals` exists for them (any status) and their status maps to "A diagnosticar" (`new`, `to_contact`); a `contacted`, `client`, `lost` or `discarded` lead without a deal gets none, because the deal would contradict its status. Skipped and "Não contatar" leads never get one. The "never had a deal" check is the shared `hasAnyDeal` (also used by `ensureImportDeal`).
3. **Idempotency.** A repeat with the same `runId` takes the update branch, where the deal already exists. `OPEN_EXISTS` and `DO_NOT_CONTACT` from `createDeal` (concurrency) mean "no deal, continue": the lead is reported as usual and not listed in `dealsCreated`.
4. **Failure policy.** The stage (`to_diagnose`, not archived) is resolved before any lead is processed; if it is missing, `UpsertError('STAGE_NOT_FOUND')` rolls back the whole batch and maps to `conflict`. Any other unexpected error from `createDeal` also rolls the batch back, so no lead is silently left without a deal; the routine retries with the same `runId`.
5. **Response and audit.** `dealsCreated: [{ref, leadId, dealId}]` is additive. Each deal has an `audit_log` row (`entity: deal`, `action: create`); `dealId` is added to the lead's `upsert_create` / `upsert_update` diff when both happen.
6. **"Negociação parada".** `createStalled` excludes every open deal in "A diagnosticar" (also ones created by hand): the backlog of undiagnosed leads is expected, and one "Destravar negociação" per lead would flood the reminders. To narrow it later, filter on a creation history row with `source = prospecting`.
7. **Scope.** `crm_create_deal` stays `write`-only and no tool is added to `/api/mcp/prospecting`; `docs/skills/` is unchanged.
8. **Metrics.** Dashboard and funnel counts of open deals now include undiagnosed prospecting leads. This is intended; no filter was added.

**Consequence.** The routine prompt in `docs/ROUTINE.md` mentions `dealsCreated`, so the owner must re-paste it into claude.ai. Two parallel upserts may give two deals in the stage the same `position`; the existing rebalance handles ties.

## Single backdrop per view (#133) (11/12/2026)

**Context.** `Dialog` backdrops stack. The owner saw a muddy double backdrop on the deal drawer, and several dialogs open from drawers.

**Decision.**

1. The rule only guides new work. Existing nested dialogs stay as they are and are listed as legacy exceptions in `DESIGN.md`. No runtime warning and no lint rule.
2. Order of preference: inline expansion or disclosure, a popover or menu (no backdrop), an in-place confirmation or an undo toast, a dedicated route or page, and only as a last resort a single modal.
3. A flow with chained steps stays in one layer: the dialog replaces its content, or the next step shows inline.
4. The `/design-system` demo follows the active theme, like `LeadsDemo`, and is not wrapped in `BothThemes` (that would render two dialogs with the same name and duplicate ids). The `axe: full /design-system` scans and the new e2e test cover both themes.
5. The "avoid" side is a static drawing plus text; the page never stacks two dialogs.

**Consequence.** New UI follows the rule and reviewers use the checklist in `DESIGN.md`. The legacy cases remain until a separate issue of epic #132 migrates them. The `close` stopPropagation in `Dialog` stays.

## Deal detail as a full page (#134) (11/12/2026)

**Context.** The deal opened in a side drawer (`/funnel?deal=<id>`), so the modals opened from it stacked a second backdrop on the drawer's. Part of epic #132; the two-column layout comes in a later step.

**Decision.**

1. **Route `/funnel/[id]`**, nested under the funnel so the sidebar and bottom nav keep highlighting "Funil" (`isActive` matches `href/…`). `page.tsx`, `loading.tsx` and `error.tsx` follow `/leads/[id]`. The owner check is the one in `src/app/(app)/layout.tsx`.
2. **Id validation** is a strict 8-4-4-4-12 hex pattern (the looser `[0-9a-f-]{36}` used by `/leads/[id]` lets an id such as 36 hyphens reach Postgres, which throws instead of returning no row). A malformed or unknown id renders the not-found state inside the page with HTTP 200.
3. **Headings.** The page `<h1>` is the deal title ("Negociação" when not found). The section headings in `DealDetailView` became `<h2>` to avoid an h1→h3 jump (axe `heading-order`).
4. **Width** `max-w-3xl` while the content is one column. _(Superseded by #135: two columns from `md`.)_
5. **Metadata** is the static title "Negociação".
6. **Board filters carried cheaply.** The board's `open(id)` keeps its search params (`/funnel/<id>?snoozed=true`); the deal page parses them with `parseBoardFilters` and the back link restores them. Other entry points link without filters.
7. **Legacy redirect.** `/funnel?deal=<id>` redirects on the server to `/funnel/<id>`; other params are dropped and the id is not validated there.
8. **`drawerOpen` removed.** The board is not mounted while a deal is open, so there is no refresh on focus on the deal page and typed text is safe. `UrlDrawer` stays for `/leads`.
9. **Back link** "Funil" with an `ArrowLeft` icon and a 44 px touch target.

**Consequences.**

- The board is not mounted on the deal page, so no refresh on focus there, and coming back through the "Funil" link starts the board from its initial scroll position and column.
- Filters other than the board's are lost on the way back from non-board entry points.
- `?deal=` survives only as a legacy redirect.
- The `/design-system` demo is unchanged.

## Deal page layout: side timeline column and mobile tab (#135) (11/12/2026)

**Context.** After #134 the deal page was a single `max-w-3xl` column with the timeline at the bottom. Part of epic #132; the forms are reworked in a later part.

**Decision.**

1. **One generalized tabs primitive.** `LeadTabs` moved to `src/components/ui/tabs.tsx` as `Tabs`; the tablist label is a required `label` prop (the lead page and the leads demo pass "Seções do lead"). The tab buttons got `min-h-11` (44 px touch target).
2. **Split mode** (`columnsFrom="md"`) instead of a second component. Panels are always in the DOM, once. Below `md` the tablist is visible and inactive panels use `max-md:hidden` (the `hidden` attribute cannot be used: Tailwind v4 preflight forces `[hidden]` to `display: none !important`, which no `md:` class overrides). From `md` the tablist is `md:hidden` and every panel shows, so SSR already has the right layout. ARIA follows the viewport through `useMediaQuery('(min-width: 48rem)')` (`useSyncExternalStore`, server snapshot `false`; the query is in `rem` like Tailwind's `md`, so it flips with the `md:` classes even when the user enlarges the browser's default font size): when wide, the tablist is not rendered and the panels lose `role`, `id` and `aria-labelledby`.
3. **Breakpoint `md`**, consistent with the `max-width: 767px` already used in `leads-view.tsx`.
4. **Columns.** Grid `minmax(0,1fr)` plus a 20 rem side column (26 rem from `xl`); the left content is capped at `max-w-3xl`, so the page section no longer is. The side column is `sticky` (`top-4`, `lg:top-8`) with a max height that discounts the fixed bottom nav until `lg`, and uses `md:items-start` on the grid so sticky works. _(Superseded on 12/12/2026 by "Deal page timeline fixed to the viewport (#149)": the side column is fixed, no longer sticky.)_
5. **Scroll region.** The timeline list is `role="region"`, `tabIndex={0}`, labelled by the "Linha do tempo" heading, and scrolls internally from `md`. The focus ring is the global `:focus-visible` rule.
6. **Header** (badges, stage/status, lead link, Claude session, postpone controls) stays above both columns and above the mobile tab bar. The tab state is local (`useState`, no URL parameter), defaults to "Negociação" and survives `router.refresh()`.
7. **Copy.** Tabs "Negociação" and "Linha do tempo"; tablist label "Seções da negociação"; the timeline heading stays visible inside the panel on mobile too. _(Since #138 a third tab, "Lead", sits between them.)_

**Consequences.**

- The lead page tabs become 44 px tall.
- On desktop the ARIA switches after hydration: the SSR markup carries the tab roles for a moment.
- The left content is capped at `max-w-3xl`. At 1024 px with the expanded sidebar about 380 px remain for the forms, and `DealForm` keys its `sm:` grid off the viewport; the next part reworks the forms.
- Supersedes item 4 of the #134 entry.

## Main navigation: Resumo, Calendário, Automação (#140) (11/12/2026)

**Context.** The owner asked to reorder and rename the main menu: "Início" → "Resumo", "Lembretes" → "Calendário" and "Fila" → "Automação", with the pages moved to `/calendar` and `/automation`. What the pages show does not change; a calendar grid is a separate feature.

**Decision.**

1. **Order, labels and icons** (`lucide-react`). Sidebar: Resumo (`BarChart3`), Funil (`Columns3`), Leads (`Users`), Calendário (`CalendarDays`), Automação (`Workflow`), with Configurações in the bottom block. Bottom bar: Resumo, Funil, Leads, Calendário, Mais; "Mais" lists Automação and Configurações. `Bell` and `ListChecks` leave the navigation and the palette.
2. **Routes.** `src/app/(app)/reminders` → `calendar` and `queue` → `automation` (UI pages only). No redirects: `/reminders` and `/queue` return 404 (the test `routes.test.ts` keeps both folders retired). Page titles and `<h1>` follow the label; the home `<h1>`/title/skeleton is "Resumo".
3. **`nav.ts` builds its arrays from named items** (`desktopNav` is an explicit list, no `slice`/`filter` on positions) and `moreRoutes` in `bottom-nav.tsx` derives from `moreNav`, so "Mais" stays active on `/automation` and `/settings` without a second list to keep in sync.
4. **Palette search keywords.** Each quick action may carry `keywords`, matched next to the label (accent- and case-insensitive): Calendário also answers to "lembretes", "lembretes de hoje" and "agenda"; Automação to "fila", "rotina" and "prospecção". The list and `matchActions` live in `src/components/layout/palette-actions-list.ts` (unit tested).
5. **Manifest shortcut** "Lembretes de hoje" becomes "Calendário" (`/calendar`).
6. **Entity wording unchanged.** The lead/deal "Lembretes" tab, "Novo lembrete", the home band "Lembretes de hoje", the offline view and the "Fila e uso da API…" token scope copy, the import kind `'fila'` and "Adicionar à Tela de Início" keep their text.
7. **Unchanged:** REST (`/api/v1/reminders…`, `/api/v1/queue/…`) and MCP (`crm_*`, `queue_*`), the `components/{reminders,queue}` and `lib/services/{reminders,queue}` folders, the database tables and `/`.

**Consequences.**

- The owner refreshes the installed PWA to get the new shortcut; bookmarks to `/reminders` and `/queue` return 404 (docs/DEPLOY.md, "Navigation rename (#140): owner steps").
- Partly supersedes the route table of "English route segments (#81)" for these two pages, and the palette action names of the entry that introduced the palette.

## Deal page forms on demand (#136) (12/12/2026)

_(Placement of the interaction trigger superseded by #148.)_

**Context.** The deal page showed the "Nova interação" form and the "Novo lembrete" form permanently, next to read-only data. Logging an interaction can open `InteractionEffectsDialog`, so turning the form into a modal would stack two backdrops (DESIGN.md, "Overlays"). Part of epic #132.

**Decision.**

1. **Inline disclosure, not a modal** (Overlays alternative 1). `InteractionEffectsDialog` stays the only backdrop.
2. **New primitive `Disclosure`** (`src/components/ui/disclosure.tsx`) takes `children`, not a render prop, because `DealDetailView` is a Server Component. Children collapse it through `useDisclosure()`, which returns `null` outside a `Disclosure`; that is how the shared forms show "Fechar" and collapse after saving only on the deal page, and stay unchanged on the lead screen (`LeadReminders` opts in with `collapsible`).
3. **The trigger stays visible and toggles the panel.** A primary `lg` (44 px) button with `aria-expanded`/`aria-controls`. Focus stays on it when opening and returns to it on save, "Fechar" and Escape.
4. **Drafts survive collapsing.** The panel is always mounted and hidden with `hidden` (safe here: no breakpoint ever shows it, unlike the tab panels of #135). Only a successful save clears the form. `router.refresh()` does not remount these client components, so refreshes keep the draft. If a refresh-on-focus is added to the deal page, it must wait while a disclosure is open.
5. **Copy.** Triggers "Registrar interação" and "Novo lembrete"; the deal page submit is "Salvar interação" (new `submitLabel` prop) so the two buttons have different names; "Fechar" rather than "Cancelar" because it keeps the draft.
6. **Do-not-contact lead.** The interaction trigger is disabled; the reminder disclosure is not rendered (as the form was hidden before).
7. **Escape** collapses only while open and ignores events that were default-prevented or come from inside a `dialog`, so Escape on the effects dialog (a DOM descendant of the panel) does not also collapse the form.

**Consequences.**

- A `<dialog>` inside a `display: none` panel is invisible yet still modal (the page goes inert), so the panel must never collapse while the effects dialog can still open. The preview request is asynchronous, so a form that is saving calls `useDisclosure().setBusy(true)`: Escape and the trigger then ignore the collapse, "Fechar" is disabled, and only the post-save `close()` collapses the panel, once the dialog has settled. Covered by the "in flight" cases in `tests/e2e/confirm-effects.spec.ts`.
- The `/design-system` "Sobreposições" demo uses the primitive; its trigger is now primary.

## Lead panels shared between the lead and deal screens (#137) (12/12/2026)

**Context.** `LeadDetail` built the five tab panels inline, so the deal page (#138, epic #132) could not reuse them. Loading a deal plus its lead with `getDealDetail` and `getLeadDetail` would also run the interactions query and the lead read twice.

**Decision.**

1. **One Server Component per panel** in `src/components/leads/`: `LeadSummaryPanel`, `LeadInteractionsPanel`, `LeadDealsPanel`, `LeadRemindersPanel`, `LeadDataPanel`. Each takes only the fields it renders (types by indexed access on `LeadDetail`), with no page heading, no dialog/drawer assumption and no container width. The header, do-not-contact banner, `QuickActions` and the `Tabs` wrapper stay in `LeadDetail`. The lead screen markup is unchanged.
2. **`currentDealId` on `LeadDealsPanel`.** The current deal renders as plain text (no self-link), its `<li>` gets `aria-current="true"` and `border-primary`, and its meta line ends with " · esta negociação" so the marker is not conveyed by color alone. The lead screen never passes it.
3. **`Tabs` is not changed.** It already supports the deal page layout (`columnsFrom`, per-panel `className`); #138 adds the lead panels as extra `TabItem`s.
4. **`getDealWithLead(db, dealId)`** (`src/lib/services/deal-with-lead.ts`) returns `{ deal, lead }` with one deal+lead+niche+region read and one interactions query. `getLeadDetail` and `getDealDetail` were split into shared helpers (`loadLeadExtras`; `loadDealExtras`, `buildDealDetail`) and keep their signatures and output.

**Consequences.**

- The deal page (#138) renders the panels inside `DealDetailView` from `getDealWithLead`; the Interações and Lembretes panels stay available, and #138 decides whether to use them.
- `tests/int/deal-with-lead.test.ts` proves both halves equal the standalone service outputs, and `tests/unit/lead-deals-panel.test.ts` covers the `currentDealId` marker until #138 exercises it.

## Lead embedded in the deal page (#138) (12/12/2026)

**Context.** The deal page only linked out to the lead ("Abrir o lead…"), so reading or editing the lead meant leaving the deal. After #137 the lead panels are reusable and `getDealWithLead` loads both halves. The deal page already has "Nova interação", "Lembretes" and the unified timeline, which cover what the lead's Interações and Lembretes tabs show.

**Decision.**

1. **What is shared.** A "Lead" section with nested plain `Tabs` (label "Seções do lead"): "Resumo" (default, `LeadSummaryPanel`), "Dados" (`LeadDataPanel`, edited in place with `updateLeadAction`) and "Negociações" (`LeadDealsPanel` with `currentDealId`; it also offers "Criar negociação" when there is no open deal and the lead is not "Não contatar"). The tab is "Negociações" so its name differs from the page-level "Negociação" tab.
2. **What is intentionally not shared.** `LeadInteractionsPanel` (the timeline and "Registrar interação" already cover it), `LeadRemindersPanel` (the deal's "Lembretes" already lists the lead's open reminders), `QuickActions` and the "Não contatar" banner (they stay on the full lead page). One control per action, no duplicated data, and no legacy dialog exceptions on the deal page.
3. **Layout.** Page tabs become "Negociação" | "Lead" | "Linha do tempo". From `md` the grid has `grid-rows-[auto_1fr]`: the deal panel in row 1 and the lead panel in row 2 of the main column, the timeline in column 2 with `row-span-2`, still sticky. The lead panel is `max-w-3xl min-w-0` like the deal panel. _(Superseded on 12/12/2026 by "Deal page timeline fixed to the viewport (#149)": the side column is fixed, no longer sticky.)_
4. **Header.** The lead name is plain text next to the niche; a smaller "Abrir ficha completa" link (still 44 px tall) goes to `/leads/<id>` and stays visible from every mobile tab.
5. **Consistency on the lead screen.** `LeadDealsPanel` sorts the open deal first (stable sort; at most one open deal per lead). It is done in the component, so `loadLeadExtras` and the API output are unchanged.
6. **Revalidation.** `LeadDataForm` calls `router.refresh()` after `updateLeadAction`, which re-renders the current route, so the header, summary and timeline pick up the change. Next 16 dynamic pages are not cached, so no `revalidatePath` is needed. `LeadDataPanel` is keyed on `lead.updatedAt`, so a save remounts the form.
7. **Overlays.** Nothing opens a dialog: the section is inline tabs and the form sits behind a tab click, in line with #136.

**Consequences.**

- The deal page loads `getCatalog` (niches and regions for the lead form), one extra cheap query.
- Both `DealForm` and `LeadDataForm` are on the page on desktop, so e2e locators for shared labels are scoped to their section.
- Supersedes item 7 of the #135 entry (two tabs), as noted there.

## Interaction trigger in the deal page header (#148) (12/12/2026)

**Context.** The "Registrar interação" trigger lived in its own "Nova interação" section of the main column, spending a block on one button and sitting far from the other deal actions in the header. Logging an interaction is the most frequent action, so it should be reachable without scrolling and from every mobile tab. Partly supersedes #136, for the placement of the interaction trigger only.

**Decision.**

1. **Still an inline `Disclosure`, no modal** (#136, DESIGN.md "Overlays"): `InteractionEffectsDialog` stays the only backdrop.
2. **New optional `actions` slot on `Disclosure`.** The trigger and the panel must share the wrapper (context, Escape listener, busy state), so sibling controls render inside it: a `flex flex-wrap` row with the trigger and the slot (`min-w-0 grow`), and the panel below at full width. Without `actions` the markup is unchanged, so the lead screen, the reminders disclosure and the `/design-system` demo are untouched.
3. **Escape from the actions slot is ignored**, so Escape on "Adiar negociação", "Alterar data" or "Reativar agora" does not collapse the interaction form.
4. **Order and visibility.** "Registrar interação" comes first, then the postpone controls (open deals only). The trigger is shown for open, won and lost deals and disabled only for "Não contatar" leads.
5. **Width.** The header disclosure is `max-w-3xl`, no wider than the main column.
6. **Copy unchanged.** The "Nova interação" heading and its `deal-new` id are removed; no other string changes.

**Consequences.**

- The form lives inside `<header>`, above the tabs, so it is reachable from all three mobile tabs; e2e locators are page-wide.
- The "Nova interação" mention in the #136 entry is historical (placement of the interaction trigger superseded by #148).

## Deal page timeline fixed to the viewport (#149) (12/12/2026)

**Context.** The timeline box was the side column of a grid that started below the deal header, so the top-right of the screen was empty on load and the box only reached the top after scrolling.

**Decisions.**

1. **`position: fixed` instead of a sticky grid cell.** A sticky cell cannot meet the criteria below `lg`: the mobile header (`h-14`) scrolls away, so the box would either move by 3.5 rem when it sticks or overlap the bottom nav on first load. It also could not reach the top of the content area, because the back link, the `<h1>` and the header live outside the `Tabs` grid.
2. **Offsets, derived from the shell in `src/app/(app)/layout.tsx`.** Below `lg`: `top` 4.5 rem (mobile header plus `p-4`), `bottom` `5rem + --safe-bottom` (the `main` bottom padding that clears the bottom nav), `right` 1 rem. From `lg` (no header, no nav): 2 rem on all three (`lg:p-8`). Width stays `w-80`, `xl:w-[26rem]`. `z-10`, the sticky level: nav, menu, drawer, dialog and toast stay above it. After scrolling below `lg`, the mobile header leaves a 3.5 rem gap above the box, which is accepted.
3. **The width is reserved on `main` with a `:has()` marker.** The scroll region carries `data-side-panel`; `main` adds right padding (shell padding + box width + 1.5 rem gap): `22.5rem` at `md`, `23.5rem` at `lg`, `29.5rem` at `xl`. This also narrows the Google banner, so the box never covers its link. Pages without the marker are unaffected.
4. **The `Tabs` grid goes away.** The deal and lead panels stack. The panel is still rendered once and still takes part in split-mode `Tabs` (`columnsFrom="md"`); `Tabs` is unchanged.
5. **Supersedes** item 4 of #135 (columns) and item 3 of #138 (layout note), both marked above.

**Consequences.**

- Changes to the shell padding or to the header or bottom nav heights must update the offsets in `deal-detail.tsx`, the padding in `layout.tsx` and the skeleton in `src/app/(app)/funnel/[id]/loading.tsx`, which mirrors the box (same offsets, width and `data-side-panel` marker) so the page does not shift when it arrives.
- Below `lg`, a 3.5 rem gap appears above the box once the mobile header scrolls away.
- Sonner toasts (`z-60`) may sit over the box's bottom-right corner while they show.

## MCP servers do not advertise tool list changes (18/12/2026)

**Context.** The Vercel Hobby team reached 75% of its Fluid Active CPU on 17/12/2026, and `lacus-crm` used 93% of it. In Observability, `/api/mcp` and `/api/mcp/prospecting` made up about 85% of the project's CPU, and about half of their invocations ended in "Task timed out after 60 seconds", in pairs on both routes at the same moments. `McpServer` advertises `tools.listChanged: true` unless told otherwise. A client on the 2026-07-28 protocol (claude.ai) that sees that bit opens a `subscriptions/listen` stream on connect. `createMcpHandler` serves it as an SSE response with keep-alives that never ends on its own, so on Vercel every Claude session holds one function per connector until `maxDuration` (60 s), then times out.

**Decision.** `buildServer` passes `capabilities: { tools: { listChanged: false } }` (`SERVER_OPTIONS` in `src/lib/mcp/server.ts`). The tool list is fixed per deploy and per token scopes, and the stateless per-request server never sends `notifications/tools/list_changed`, so nothing is lost. `tests/unit/mcp-listen.test.ts` connects the official client on both protocol eras through the handler, with only POST served as on the route, and checks that the capability is off, that no `subscriptions/listen` is sent and that every response body ends.

**Consequences.**

- A new deploy that adds or removes tools reaches a connected client when it reconnects, not through a notification. That was already the case in practice, since the per-request server never emitted one.
- If a server ever needs change notifications, it needs a stream that outlives a serverless invocation (or a shorter `maxDuration` on the listen path), not this bit turned back on.
- The effect on Active CPU and memory is checked in Vercel Observability after the deploy (timeout rate on the two MCP routes, and the usage page).

## Runtime language: pt-BR and English (#9) (23/12/2026)

**Context.** The interface existed only in Brazilian Portuguese, with the text inside about 140 components, pages, actions and services. Issue #9 asks for an English option chosen in Settings, without moving the app to another URL and without changing what the APIs and the stored data say.

**Decisions.**

1. **No i18n library.** Two languages, one user and no translators: a typed object per language does the job. The function-valued messages (plurals, rich text) are plain TypeScript, so there is no message syntax, parser or extraction step.
2. **Catalogs in `src/lib/i18n/messages/<feature>.ts(x)`.** The pt-BR object is the source of the type and the English one is checked with `satisfies`, so a missing key does not compile. `tests/unit/i18n-catalog.test.ts` also compares keys, kinds and argument counts. Counts use plural functions and are written in the format of the language (`src/lib/i18n/number.ts`). Keys that come from outside (a scope, a URL flag, a stored reason) are read with `textOf`, so no catalog needs a cast to a loose map.
3. **Two access points.** `useMessages()` / `useFormat()` in Client Components (`src/components/i18n/i18n-provider.tsx`) and `getMessages()` / `getFormat()` on the server (`src/lib/i18n/server.ts`). Both catalogs ship to the browser: the cached offline page may be in another language and is corrected on the device, and functions cannot cross from the server as props. The long public pages are apart, in `src/lib/i18n/content/`, server only.
4. **The choice lives in a cookie, not in the database or the URL.** `lacus-locale` (`pt-BR` or `en`, `SameSite=Lax`, `Secure` in production, 400 days). It is not `HttpOnly` because the offline page and the script in the `<head>` read it. The root layout reads it for every route, including `/login` and the public pages, with no query. Any other value, or no cookie, means pt-BR on the server and in the browser (the cached offline page included), and `Accept-Language` is ignored.
5. **Setting the language** is `setLocaleAction` (owner only). A tab that was open when the language changed in another one follows the cookie when it is focused again (`src/components/i18n/locale-sync.tsx`), and a change that fails to save goes back to the language in the cookie. `src/proxy.ts` and the routes do not know about languages.
6. **Dates and numbers follow the language, money does not change currency.** `createFormat(locale)` in `src/lib/i18n/format.ts` is the only place that formats for display: `pt-BR` or `en-US`, always BRL and always `America/Sao_Paulo`. Amounts and dates typed as text stay in the Brazilian format in both languages, because the server parses `1.500,00` and would read `1,500.00` as 1.5. The English fields show the format as a hint, and a number typed the English way (`1,500.00`, `1,250`) in a form is refused with a message instead of being saved about 1000 times smaller (`parseTypedNumber`); in the Maps rating it is refused as out of the 0 to 5 range. The CSV import keeps its previous reading. The Maps rating now always follows the language, so pt-BR shows a decimal comma ("4,5") where it used to show a dot.
7. **Rule errors carry a key.** `LeadError`, `DealError` and `ReminderError` extend `DomainError(code, key)`. `message` is still the pt-BR text, so REST and MCP answer byte for byte as before; the Server Actions look the key up in the current catalog.
8. **Other service text is translated at the screen by stable codes**: dashboard alerts have `kind` and parameters, import rows and niche catalog reports have `issues` (`code`, `params`). The old `message` and `reason` stay for the APIs, and MCP does not expose the new fields. Stored `syncError` and Google `last_error` are shown as they are, under a localized label.
9. **What stays in pt-BR whatever the setting**: the manifest (one static file, no cookie), `openGraph.locale`, Google Calendar event text (built by jobs without a request), stored data (stage names, interaction summaries, reminder titles created by jobs, loss reasons, holidays, message templates, niches, regions), the leads CSV cells and the fictional business data of `/design-system`. The downloadable import report is the exception among the CSV files: it has the columns of the table on the screen, with every row, and nothing reads it back, so its file name, headers, actions and details follow the interface language, while the line number, the lead name and the column order do not change. `src/lib/leads/labels.ts` keeps the pt-BR labels as data for the CSV and the form values; its screen names come from `m.labels`.
10. **Zod messages are never shown.** `firstIssueMessage` (`src/lib/i18n/zod.ts`) maps the first issue to a catalog message by path or code. The pt-BR messages in the shared schemas stay for the APIs.
11. **English names**: Overview, Leads, Pipeline, Calendar, Automation, Settings, More. Text about a stage quotes its stored name (“A diagnosticar”), which is what the board shows.
12. **Offline.** The precached `/~offline` page carries the language of the day the service worker stored it. The `<head>` script fixes `<html lang>` before paint and the provider switches the text after hydration, so the service worker did not change.
13. **Guard for interface text.** `tests/unit/i18n-hardcoded.test.ts` reads the syntax tree of `src/components` and `src/app` and fails on literals with Portuguese diacritics outside a short list of exceptions, each with its reason. This is narrower than the guard rejected in "Codebase and docs in English" (item 3), which was about comments. Text without diacritics still depends on review.
14. **The English legal pages are a translation.** `/privacy` and `/terms` keep the Portuguese text and its dates unchanged.
15. **`lang` on Portuguese content.** Lead-facing text (message subject and body, template body and preview, shown or being typed) carries `lang="pt-BR"`, so a screen reader in English pronounces it right. Free text typed by the owner (summaries, notes, pitch) carries none: its language is unknown.

**Consequences.**

- Every new interface text needs both languages (`AGENTS.md`, **Language**).
- `loading.tsx` files that show text are Client Components: a server one would have to be async, and would suspend while it is itself the fallback.
- The browser downloads both catalogs.
- A new language needs an entry in `LOCALES`, a catalog per feature and an Intl locale; the types point to every place.

## Author assignment on `pull_request` (28/12/2026)

**Context.** Since 02/12/2026 GitHub blocks `pull_request_target` by default in public repositories, so `pr-author-assign.yml` ended as `startup_failure` on every run, with no jobs and no logs. The same workflow ran in 15 of Júlio's public repositories, in five slightly different versions.

**Decision.**

1. **Trigger**: `pull_request` with `opened`, `reopened` and `synchronize`. `synchronize` makes it run again on each push, so a pull request opened with a merge conflict (when `pull_request` workflows do not run) gets its assignee once the conflict is resolved. The action does nothing when someone is already assigned.
2. **Forks are skipped**: the job runs only when `github.event.pull_request.head.repo.full_name == github.repository`. A fork pull request gets a read-only token on `pull_request`, so it would fail; those authors are assigned by hand.
3. **One file in every repository**: `toshimaru/auto-author-assign` v3.1.1 pinned by commit SHA, on `ubuntu-26.04`, with only `pull-requests: write`.

**Consequences.**

- Pull requests from forks are no longer assigned automatically.
- A change to this workflow goes to the 15 repositories with the same YAML.
