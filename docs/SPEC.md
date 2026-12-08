# Original specification: Lacus CRM

> Júlio's original prompt (Nov 2026), kept as a reference. The decisions made in phase 0 and the approved deviations are in `docs/PLAN.md`, and they **prevail** over this document wherever they conflict. `docs/DECISIONS.md` is newer than both this document and `docs/PLAN.md` and wins over both wherever they conflict.

## 1. Context and goal

You will build **Lacus CRM**, a personal web prospecting CRM for Júlio, a technology freelancer in Curitiba/PR (Lacus Solutions) who sells websites to small service businesses (dental clinics, aesthetics, law firms and so on, 18 niches). There is **a single user** and no team.

Today prospecting runs on Google Sheets. A scheduled Claude routine runs every 2 h: it reads the next "Pendente" combination from a queue (216 combinations = 12 regions × 18 niches), queries the Google Places API (New), applies the qualification filters F0–F8 and saves up to 20 leads per run, each with a UUID v4. The app replaces the sheets **Leads** (39 columns per city), **Top leads**, **Fila**, **Cidades**, **Uso da API** and **Nichos**, and becomes the routine's destination.

What the app needs to do:

1. A **dashboard** with prospecting metrics.
2. **Leads**: full CRUD, search, filters, sorting, CSV import and export.
3. **Funnel** (a kanban of deals), with interaction history, reminders and follow-up automation.
4. Reminders with a set time on **Google Calendar**.
5. An installable **PWA** for the phone.
6. **MCP + REST API** so Júlio can operate the CRM by talking to Claude Code and so the scheduled routine can save leads.
7. A dark-first design system, documented and with a living guide.

Business rules that apply to the whole app:

- **LGPD** (Brazilian data protection law): the data is B2B and public. The app records where the data came from, honors opt-out with `do_not_contact` and a suppression list, and lets you export and delete a lead.
- **Never send messages on its own.** The app helps approach one lead at a time: it opens `wa.me` with the text filled in, copies the text to the clipboard and logs the interaction. Do not use a WhatsApp API, mass sending or automatic email or DM sending.
- Each lead stores the link to the Claude conversation session used to plan the approach (`session_url`).

### 1.1 Product identity (brand)

- **Name**: **Lacus CRM** (exact spelling, "Lacus" and not "LACUS"). Slug, repository and package: `lacus-crm`. Use the name in the `<title>` (pages: `Leads · Lacus CRM`), in the manifest, on the login screen, in the README, in the name of the Vercel OAuth app and on the Google consent screen, in the calendar "Lacus CRM – Follow-ups" and in the MCP server (`lacus-crm`).
- **Owner**: **Lacus Solutions**.
  - **Copyright footer**: `© {ano} Lacus Solutions. Todos os direitos reservados.`, with the year computed by `new Date().getFullYear()` in the `America/Sao_Paulo` time zone. It appears in the footer of the login screen, in the sidebar footer (desktop, 12 px, `--text-subtle`), in "Mais" (mobile) and in Configurações > Sobre.
  - **License**: `package.json` with `"private": true`, `"license": "UNLICENSED"` and `"author": "Lacus Solutions"`. The README opens with `Copyright (c) 2026 Lacus Solutions`. No license header in each file.
- **Logo**: it comes from Júlio's original SVG (a 4×4 grid of rounded squares inside a rounded frame, with the square at position 3-3 highlighted), with the colors replaced by the design system tokens. Save it as `public/brand/lacus-logo.svg` (static version, dark theme colors) and use the same drawing in the `<Logo />` component, replacing the `fill`/`stroke` values with `var(--logo-main)` and `var(--logo-accent)`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300" role="img" aria-label="Lacus CRM">
  <defs><rect id="q" width="40" height="40" rx="10"/></defs>
  <rect x="10" y="10" width="280" height="280" rx="40" fill="none" stroke="#4C9EEB" stroke-width="20"/>
  <g fill="#4C9EEB">
    <use href="#q" x="40" y="40"/><use href="#q" x="100" y="40"/><use href="#q" x="160" y="40"/><use href="#q" x="220" y="40"/>
    <use href="#q" x="40" y="100"/><use href="#q" x="100" y="100"/><use href="#q" x="160" y="100"/><use href="#q" x="220" y="100"/>
    <use href="#q" x="40" y="160"/><use href="#q" x="100" y="160"/><use href="#q" x="220" y="160"/>
    <use href="#q" x="40" y="220"/><use href="#q" x="100" y="220"/><use href="#q" x="160" y="220"/><use href="#q" x="220" y="220"/>
  </g>
  <use href="#q" x="160" y="160" fill="#E8EBF0"/>
</svg>
```

- **Colors**: dark theme, frame and squares in `#4C9EEB` and the highlighted square in `#E8EBF0`; light theme, `#1F6FC5` and `#11151B`. The `--logo-main` and `--logo-accent` tokens are in section 7.1. In a monochrome context (the Android monochrome icon, printing), use a single color, with the highlighted square cut out.
- **Variants** of `<Logo variant="mark|lockup" size={…} />`: `mark` is the symbol alone (collapsed sidebar, mobile header at 24 px, favicon); `lockup` is the symbol + "Lacus CRM" in Geist 600 beside it (login and expanded sidebar). Minimum size 16 px, clear space of 10% of the size on all sides. Do not distort it, do not apply shadows or effects, do not use colors outside the tokens.
- **Accessibility**: next to the name, the symbol is decorative (`aria-hidden`); on its own, it carries `role="img"` and `aria-label="Lacus CRM"`.
- **App icons** (`scripts/generate-icons.ts`, with `sharp` as a devDependency; commit the generated files). Background `#0B0D10` in all of them:
  - `public/brand/icon-any.svg`: 512×512, a background rectangle with `rx="112"` and the logo with `translate(76 76) scale(1.2)`;
  - `public/brand/icon-maskable.svg`: 512×512, background filled to the edge and the logo with `translate(96 96) scale(1.0667)`, which keeps it inside the 80% safe zone;
  - outputs: `icon-192.png` and `icon-512.png` (any), `icon-maskable-192.png` and `icon-maskable-512.png`, `apple-touch-icon.png` (180 px, opaque), `favicon.ico` (16 and 32 px) and `icon.svg` (vector favicon).
- `DESIGN.md` gets a "Marca" section, and `/design-system` shows the logo in both themes, the lockup, the minimum size and the generated icons.

## 2. Working rules for you (Claude Code)

1. **Start in plan mode.** (Already done: see `docs/PLAN.md`.)
2. **Work in phases** (section 13). A phase only ends when all of its acceptance criteria pass. At the end of each phase, show what was delivered, how to test it and what is left pending.
3. **Make small commits** in Conventional Commits (`feat:`, `fix:`, `chore:` and so on), with at least one commit per deliverable. Do not push or deploy unless Júlio asks.
4. **Check current versions and documentation before installing any dependency** (Context7, WebFetch, `npm view <pkg> version`). This prompt was written in Nov 2026, and where it says "verify in the current documentation", actually verify. If the documentation contradicts this prompt, follow the documentation and record the deviation in `docs/DECISIONS.md`.
5. **Do not invent credentials, IDs or URLs.** Use placeholders in `.env.example`. Never commit `.env*`, tokens or secrets, and never print secrets in logs.
6. **Ask only when there is a real blocker**: a missing credential, an action in the Vercel or Google dashboard, or an ambiguous business decision. For everything else, decide, record it in `docs/DECISIONS.md` and move on.
7. **Test each phase**: `typecheck`, `lint`, unit tests and the phase's e2e tests must pass before the phase's final commit.
8. **Language**: code, database and API identifiers in English; interface texts and error messages shown to the user in pt-BR. _(Documentation, commits, issues and PRs became English on 2026-12-03: see `docs/DECISIONS.md`, "Language: English outside the UI". The old Portuguese docs will be translated by issue #8.)_ Fixed time zone `America/Sao_Paulo`, dates displayed as `dd/mm/aaaa`, currency `R$ 1.234,56`.

## 3. Stack and fixed decisions

| Area            | Choice                                                                                                                                                                                             | Notes                                                                                                                                                                                                                                                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | **Next.js (latest stable) + App Router + TypeScript `strict`**                                                                                                                                     | In Next 16+ the interception file is `proxy.ts` (formerly `middleware.ts`): verify. **Node.js** runtime on every route that uses the database.                                                                                                                                                                                               |
| UI              | **Tailwind CSS v4 + shadcn/ui** (Radix), `lucide-react` icons                                                                                                                                      | Design system tokens in CSS variables (section 7).                                                                                                                                                                                                                                                                                           |
| Database        | **Neon Postgres** via the Vercel Marketplace (`DATABASE_URL` injected; use `DATABASE_URL_UNPOOLED` for migrations, if it exists: verify)                                                           |                                                                                                                                                                                                                                                                                                                                              |
| ORM             | **Drizzle ORM + drizzle-kit**, versioned SQL migrations in `drizzle/`                                                                                                                              | Driver `drizzle-orm/neon-serverless` (WebSocket Pool, with transactions) when the host is Neon; `drizzle-orm/node-postgres` for local Postgres (Docker), for dev and tests. A `db.ts` factory picks the driver from the URL. Check the Vercel/Neon docs for the current pooling recommendation on Fluid Compute (e.g. `attachDatabasePool`). |
| Auth            | **Better Auth** + `vercel` provider (Sign in with Vercel) + Drizzle adapter                                                                                                                        | Rationale in section 5.                                                                                                                                                                                                                                                                                                                      |
| Validation      | **Zod** (v4) on every input: forms, Server Actions, REST, MCP                                                                                                                                      |                                                                                                                                                                                                                                                                                                                                              |
| Client data     | Server Components for reads; mutations through **Server Actions** with a wrapper that validates the session and Zod; **TanStack Query** only where there are optimistic updates (board, reminders) |                                                                                                                                                                                                                                                                                                                                              |
| Table           | **TanStack Table + TanStack Virtual**, filter state in the URL (**nuqs**)                                                                                                                          |                                                                                                                                                                                                                                                                                                                                              |
| Drag & Drop     | **dnd-kit** (decision in section 6.3)                                                                                                                                                              |                                                                                                                                                                                                                                                                                                                                              |
| Ordering        | **`fractional-indexing`** (text keys, column with `COLLATE "C"`)                                                                                                                                   |                                                                                                                                                                                                                                                                                                                                              |
| Charts          | Recharts via the shadcn `chart` components                                                                                                                                                         |                                                                                                                                                                                                                                                                                                                                              |
| Dates           | `date-fns` + `@date-fns/tz`                                                                                                                                                                        |                                                                                                                                                                                                                                                                                                                                              |
| CSV             | Papa Parse                                                                                                                                                                                         |                                                                                                                                                                                                                                                                                                                                              |
| PWA             | **Serwist** (`@serwist/turbopack` if the build uses Turbopack; verify)                                                                                                                             |                                                                                                                                                                                                                                                                                                                                              |
| MCP             | **`mcp-handler`** (Vercel) v2 + `@modelcontextprotocol/server` v2: verify versions and peer deps                                                                                                   |                                                                                                                                                                                                                                                                                                                                              |
| Google          | `google-auth-library` (OAuth2Client) + REST calls to the Calendar API v3 with `fetch` (avoid the whole `googleapis` package)                                                                       |                                                                                                                                                                                                                                                                                                                                              |
| Tests           | **Vitest** (unit), **Playwright** + `@axe-core/playwright` (e2e and accessibility)                                                                                                                 |                                                                                                                                                                                                                                                                                                                                              |
| Package manager | **Bun**                                                                                                                                                                                            |                                                                                                                                                                                                                                                                                                                                              |
| Deploy          | Vercel, Hobby plan                                                                                                                                                                                 |                                                                                                                                                                                                                                                                                                                                              |

Any deviation from this table needs a written justification in `docs/DECISIONS.md`.

## 4. Data model

### 4.1 Contract (do not rename or remove; only add)

Implement exactly these names and types. Fields marked with ➕ are additions the contract allows.

**`niches`**: `id serial pk`, `name text unique not null`, `ticket niche_ticket` (enum `high|medium|low`), `openness niche_openness` (enum `high|medium|low`), `why_buys text`, `first_offer text`, `priority int`. ➕ `created_at`, `updated_at`.

**`regions`**: `id serial pk`, `state char(2) not null`, `city text not null`, `neighborhood text null`, `label text unique not null` (format `"PR - Curitiba - Xaxim"`; without a neighborhood: `"PR - <City>"`), `source_sheet_id text null`.

**`leads`**:

- `id uuid pk` (reuses the UUID from the sheets; if empty, generate a v4)
- `name text not null`, `niche_id int fk→niches not null`, `region_id int fk→regions not null`
- `phone text`, `has_whatsapp bool default false`, `email text`, `decision_maker_contact text`
- `website_url text`, `website_status website_status` (enum `none|social_only|bad|good|unknown`, default `unknown`)
- `instagram text`, `other_socials text`, `maps_url text`
- `maps_rating numeric(2,1)`, `maps_reviews int`, `owner_replies_reviews bool null`, `complaints text`
- `cnpj_opened_at date null`, `years_in_business int null`, `company_size text null`
- `has_active_ads bool default false`, `instagram_active bool default false`, `strong_local_competition bool default false`
- `score int not null default 0` (computed by the app)
- `contact_status contact_status not null default 'new'` (enum in 4.2)
- `last_contact_at timestamptz null`, `channel text`, `response_or_objection text`, `next_action text`
- `proposal_value numeric(12,2) null`, `notes text`, `included_at date`
- `place_id text unique null`, `maps_category text`, `address text`, `digital_signals text`, `business_summary text`, `pitch text`
- `priority int null`, `session_url text null`, `do_not_contact bool not null default false`, `source_sheet text`
- `created_at timestamptz default now()`, `updated_at timestamptz default now()`
- ➕ `phone_e164 text` (normalized, `+55DDDNUMBER`), `name_normalized text` (lowercase, accents removed; used in search and deduplication), `score_breakdown jsonb`, `score_computed_at timestamptz`, `contact_status_changed_at timestamptz`, `do_not_contact_reason text`, `do_not_contact_at timestamptz`, `origin lead_origin NOT NULL DEFAULT 'unknown'` (where the lead came from: `prospecting_automatic` Prospecção (automática), `prospecting_manual` Prospecção (manual), `referral` Indicação de outros clientes, `getninjas` GetNinjas, `website` Site, `instagram` Instagram, `other` Outro, `unknown` Não informada). The old `data_source text` column is **obsolete**: it stays in the database only for expand/contract, no code reads or writes it, and it will be dropped in a future migration (docs/DECISIONS.md, "Lead origin")

**`prospecting_queue`**: `position int pk`, `region_id fk`, `niche_id fk`, `status queue_status` (enum `pending|done|error`), `executed_at timestamptz null`, `leads_added int default 0`, `notes text`. ➕ `sort_order int not null` (execution order; reordering touches this and **never** `position`), `skipped_at timestamptz null`, `claimed_at timestamptz null` (30 min lease), `attempts int default 0`, `unique(region_id, niche_id)`.

**`api_usage_log`**: `id serial pk`, `day date`, `at time`, `queue_position int null`, `requests int`, `leads_saved int`, `note text`. ➕ `run_id text unique null` (idempotency).

### 4.2 Enum `contact_status`

| Value         | pt-BR label   | Spreadsheet mapping |
| ------------- | ------------- | ------------------- |
| `new`         | Novo          | "Novo"              |
| `to_contact`  | A abordar     |                     |
| `contacted`   | Abordado      |                     |
| `no_response` | Sem resposta  |                     |
| `replied`     | Respondeu     |                     |
| `negotiating` | Em negociação |                     |
| `client`      | Cliente       |                     |
| `lost`        | Perdido       |                     |
| `discarded`   | Descartado    | "Descartado"        |

On import, any unknown value becomes `new`, and the original value goes to `notes` with the prefix `[status original: …]`.

### 4.3 Additional tables

| Table                                                                | Main columns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Notes                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications` | Generated by the Better Auth CLI for Drizzle, renamed via `modelName`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Verify the current schema generation command.                                                                                                                                                                                                                     |
| `settings`                                                           | `key text pk`, `value jsonb`, `updated_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Keys: `score_weights`, `score_thresholds`, `places_daily_budget`, `calendar_defaults`, `business_calendar` (extra holidays), `owner_profile` (name, signature, portfolio link). Validate each key with Zod.                                                       |
| `deal_stages`                                                        | `id serial`, `key text unique`, `name`, `color text` (token), `sort int`, `is_won bool`, `is_lost bool`, `default_probability int`, `archived_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Seed: see `docs/PLAN.md` (D2).                                                                                                                                                                                                                                    |
| `deals`                                                              | `id uuid`, `lead_id fk not null on delete cascade`, `stage_id fk`, `title`, `position text collate "C" not null`, `value numeric(12,2) null`, `probability int null`, `service_type text`, `expected_close_on date null`, `snoozed_until date null`, `snoozed_at timestamptz null`, `status deal_status` (`open \| won \| lost`), `lost_reason text`, `won_at`, `lost_at`, `stage_entered_at`, `notes`, `created_at`, `updated_at`                                                                                                                                                                                                                                                                                                                                                                                      | Partial unique index `(lead_id) where status='open'`: at most one open deal per lead. CHECK: `snoozed_until` and `snoozed_at` are both null or both set.                                                                                                          |
| `deal_stage_history`                                                 | `id`, `deal_id fk cascade`, `from_stage_id null`, `to_stage_id`, `moved_at`, `source` (`ui \| mcp \| rule \| import`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Basis for the per-stage conversion metrics.                                                                                                                                                                                                                       |
| `interactions`                                                       | `id uuid`, `lead_id fk not null cascade`, `deal_id fk null set null`, `type` (`whatsapp \| call \| email \| instagram_dm \| in_person \| meeting \| proposal \| note \| system`), `direction` (`outbound \| inbound \| internal`), `outcome null` (`no_answer \| replied \| interested \| not_interested \| asked_later \| meeting_set \| proposal_requested \| opt_out`), `summary text not null`, `body text`, `occurred_at timestamptz`, `template_id null`, `created_by` (`user \| mcp \| rule \| import`), `recorded_at timestamptz null` (real recording time, set only when backdated), `created_at`                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                   |
| `reminders`                                                          | `id uuid`, `lead_id fk not null cascade`, `deal_id fk null cascade`, `title`, `notes`, `due_at timestamptz`, `duration_min int default 15`, `status` (`open \| done \| canceled`), `completed_at`, `snooze_count int default 0`, `source` (`manual \| rule \| mcp`), `rule_id fk null`, `dedupe_key text unique null`, `google_calendar_id text`, `google_event_id text`, `sync_status` (`pending \| synced \| error \| disabled`), `sync_attempts int`, `sync_error text`, `synced_at`, `message_channel` (`whatsapp \| email \| other`, null), `message_body text null`, `message_subject text null`, `message_bcc text null`, `completed_by_interaction_id fk null set null` (internal), `recorded_at timestamptz null` (real recording time, set only when the completion is backdated), `created_at`, `updated_at` | If `deal_id` is set, `lead_id` = `deals.lead_id` (guaranteed by a trigger). The ready-to-send message is one group: CHECK `(message_channel is null) = (message_body is null)` and, outside `email`, no subject or BCC. Links are computed on read, never stored. |
| `followup_rules`                                                     | `id serial`, `name`, `active bool`, `trigger` (`deal_created \| deal_stage_entered \| interaction_logged`), `stage_id null`, `interaction_outcome null`, `interaction_direction null`, `cadence jsonb` (`[{offsetBusinessDays, time:"09:30", title, templateKey?}]`), `cancel_on jsonb`(e.g.:`{"inboundInteraction":true,"stageLeft":true}`), `sort int`                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Validate `cadence` with Zod.                                                                                                                                                                                                                                      |
| `message_templates`                                                  | `id serial`, `key text unique`, `name`, `channel` (`whatsapp \| email \| instagram`), `niche_id null`, `stage_id null`, `body text`, `active bool`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Variables in section 11.                                                                                                                                                                                                                                          |
| `api_tokens`                                                         | `id uuid`, `name`, `token_prefix text` (8 characters, displayable), `token_hash text unique` (SHA-256 hex), `scopes text[]` (`read`, `write`, `prospecting`), `last_used_at`, `expires_at null`, `revoked_at null`, `created_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | The full token appears **only once**, at creation.                                                                                                                                                                                                                |
| `google_connections`                                                 | `id serial`, `google_email`, `refresh_token_enc text`, `access_token_enc text`, `access_token_expires_at`, `scope text`, `calendar_id text`, `status` (`active \| needs_reauth \| revoked`), `last_error`, `connected_at`, `updated_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | A single row. Tokens encrypted with AES-256-GCM (`TOKEN_ENCRYPTION_KEY`, key version prefix).                                                                                                                                                                     |
| `job_runs`                                                           | `id uuid`, `job text`, `execution_id text unique null`, `started_at`, `finished_at`, `status`, `stats jsonb`, `error text`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Idempotency for cron and schedules.                                                                                                                                                                                                                               |
| `saved_views`                                                        | `id serial`, `scope` (`leads \| deals`), `name`, `params jsonb`, `is_default bool`, `sort int`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Saved filters.                                                                                                                                                                                                                                                    |
| `suppression_list`                                                   | `id serial`, `place_id null`, `phone_e164_hash null`, `name_region_hash null`, `reason`, `created_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Stops a deleted or opted-out lead from being re-imported by the routine. SHA-256 hash.                                                                                                                                                                            |
| `audit_log`                                                          | `id bigserial`, `entity`, `entity_id`, `action`, `actor` (`user \| mcp:<tokenId> \| rule \| job`), `diff jsonb`, `at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Records mutations coming from MCP/REST and rules.                                                                                                                                                                                                                 |

### 4.4 Indexes and integrity

- **Indexes**:
  - `leads`: `(contact_status)`, `(niche_id)`, `(region_id)`, `(score desc)`, `(phone_e164)`, GIN `pg_trgm` on `name_normalized`, `(updated_at desc)`, partial `(id) where do_not_contact`.
  - `deals`: `(stage_id, position)`, `(lead_id)`.
  - `interactions`: `(lead_id, occurred_at desc)`, `(deal_id, occurred_at desc)`.
  - `reminders`: `(status, due_at)`, `(lead_id)`, partial `(sync_status) where sync_status in ('pending','error')`.
  - `prospecting_queue`: `(status, sort_order)`.
  - `api_usage_log`: `(day)`.
- **Extensions**: `pg_trgm` (confirm availability on Neon).
- **SQL triggers** in a custom migration (`drizzle-kit generate --custom`):
  - `BEFORE INSERT` on `deals` and `reminders`: if the lead has `do_not_contact = true`, `RAISE EXCEPTION 'LEAD_DO_NOT_CONTACT'`. The app translates the error into the toast "Este lead está marcado como Não contatar."
  - `BEFORE INSERT OR UPDATE` on `reminders`: if `deal_id` is not null, force `lead_id` = the deal's lead.
  - Automatic `updated_at` on the tables that have that column.
- **Setting `do_not_contact = true`** happens in a single app transaction that:
  1. cancels the open reminders and queues the removal of the Calendar events;
  2. moves the open deals to "Perdido" with `lost_reason = 'Não contatar'`;
  3. changes the status to `discarded`;
  4. writes `do_not_contact_reason` and `do_not_contact_at`;
  5. inserts an entry into `suppression_list` if the reason is opt-out.
- **Lead deletion**: hard delete with typed confirmation (the user types the business name), cascading to deals, interactions and reminders, and an automatic entry in `suppression_list`.
- **Reversible migrations**: for each migration `NNNN_*.sql`, write `drizzle/down/NNNN_*.down.sql` by hand and create the `bun run db:rollback` script. Before migrating production, create a backup Neon branch (document the command or the dashboard step).

### 4.5 Seeds (idempotent, `bun run db:seed`)

- **18 niches**: only the names Júlio provides, or an import of the CSV from the Nichos sheet. **Do not invent** ticket or openness.
- **Funnel stages**: see `docs/PLAN.md` (D2), which replaces the original table.
- **Follow-up rules and message templates**: the defaults from section 11 (adapted to D2).
- **`settings`**:
  - `score_weights`: `{"website":30,"reputation":20,"marketing":15,"ticket":15,"directContact":10,"competition":10}`
  - `score_thresholds`: `{"green":70,"yellow":40,"minRating":4.0,"minReviews":20,"ticketPoints":{"high":15,"medium":7.5,"low":0}}`

### 4.6 Score (pure function `computeScore(lead, niche, settings)`)

| Criterion                                                                                | Points (editable weight) |
| ---------------------------------------------------------------------------------------- | ------------------------ |
| `website_status ∈ {none, social_only, bad}`                                              | `website` (30)           |
| `maps_rating ≥ minRating` **and** `maps_reviews ≥ minReviews`                            | `reputation` (20)        |
| `has_active_ads` **or** `instagram_active`                                               | `marketing` (15)         |
| `niche.ticket`: high 15 · medium 7.5 · low 0 (scale proportional to the `ticket` weight) | `ticket`                 |
| `has_whatsapp` **or** `decision_maker_contact` not empty                                 | `directContact` (10)     |
| `strong_local_competition`                                                               | `competition` (10)       |

- The result is `Math.round(sum)`, clamped to 0..100. The per-criterion breakdown goes into `score_breakdown`.
- Bands: **≥ 70 green**, **40–69 yellow**, **< 40 red**.
- The score is recalculated when the lead is saved and, in batches (transaction, 500 rows at a time), when the weights change.
- Mandatory test with a fictional lead: `social_only`, rating 5.0, 83 reviews, high niche, WhatsApp, strong competition, no ads, inactive Instagram → **85**.

## 5. Authentication and security

### 5.1 Design (validated against the Vercel documentation in Nov 2026)

- **Deployment Protection does not replace the app's login.**
  - _Standard Protection_ protects previews and generated URLs, but **not** the production domains.
  - _All Deployments_ protects production too, but it does not exist on `localhost`, does not hand the user's identity to the app and blocks automated callers (MCP, the routine, an external cron).
  - A known report says the PWA `manifest` gets a 401 on a protected deployment. Mitigation: `<link rel="manifest" crossorigin="use-credentials">`, which needs to be tested.
- **Mandatory layer: auth inside the app** with **Sign in with Vercel** (OAuth 2.0/OIDC, PKCE S256, scopes `openid email profile`), using **Better Auth** with the native `vercel` provider.
- **Why Better Auth and not Auth.js**: official `vercel` provider with PKCE; Drizzle adapter and database sessions with a cookie cache; hooks for the allowlist; Auth.js is now maintained by the Better Auth team.
- **Allowlist**:
  - Access is granted if `OWNER_VERCEL_USER_ID` (the ID token's `sub`) matches, or, as a fallback, if the verified email equals `OWNER_EMAIL`.
  - Block it in `databaseHooks.user.create.before` **and** on every session check in the DAL.
  - In development, when access is denied, the screen shows the received `sub` so Júlio can fill in the variable. In production, it shows only "Acesso negado".
- **Extra layer in the dashboard**: in the Vercel App, under "Sign-In Access", restrict it to "Members of the team" (verify whether it applies to Hobby accounts).
- **Session**: `httpOnly`, `secure`, `sameSite=lax` cookie. 30-day expiry, daily renewal, 5 min `cookieCache`.
- **Logout** revokes the session and tells the service worker to clear the caches.

### 5.2 Callbacks and environments

| Environment | Callback registered in the Vercel App                        | `BETTER_AUTH_URL`                                               |
| ----------- | ------------------------------------------------------------ | --------------------------------------------------------------- |
| Local       | `http://localhost:3000/api/auth/callback/vercel`             | `http://localhost:3000`                                         |
| Preview     | Select the Vercel project in the callback field (verify)     | Derive from `VERCEL_BRANCH_URL` and include in `trustedOrigins` |
| Production  | `https://lacuscrm.juliolmuller.com/api/auth/callback/vercel` | `https://lacuscrm.juliolmuller.com`                             |

Confirm the exact callback path in the Better Auth docs.

### 5.3 Route protection

- **`proxy.ts`**: only the optimistic check of the session cookie. Without a cookie, it redirects to `/login`. Exceptions: `/login`, `/api/auth/*`, `/api/mcp`, `/api/v1/*`, `/api/jobs/*`, `/api/google/callback` (the handler checks the session), `/~offline`, static assets, the manifest, the icons, the service worker routes (`/serwist/*`), the OAuth/MCP `.well-known` endpoints and Vercel Web Analytics (`/_vercel/*`).
- **DAL** `src/lib/auth/dal.ts` with `requireOwner()`. Every Server Action, Route Handler and Server Component with data calls this function. Never rely on the proxy alone.
- **`/api/mcp` and `/api/v1/*`**: `Authorization: Bearer <PAT>` (MCP also accepts an OAuth token, see PLAN D1); hash + lookup in `api_tokens` (not revoked, not expired) + scope check; `last_used_at` throttled to 1×/min; per-token rate limit (120 req/min) in memory with a database fallback. 401 without a token, 403 with an insufficient scope.
- **`/api/jobs/*`**: `Authorization: Bearer ${CRON_SECRET}` **or** a PAT with the `write` scope.
- **Server Actions**: Next's default origin protection. No action accepts a `lead_id` without checking that it exists.
- **Security headers**: CSP with a nonce (verify the current Next pattern), `X-Content-Type-Options`, `Referrer-Policy: strict-origin` (origin only, even between app pages: Web Analytics reads `document.referrer`) and a minimal `Permissions-Policy`.
- **Logs**: they do not record request bodies with lead data or tokens.

## 6. Screens and behavior

**General layout**:

- **Mobile-first.** On the phone, a fixed bottom navigation with 5 items: **Início**, **Leads**, **Funil**, **Lembretes**, **Mais** (Fila, Configurações). Touch targets ≥ 44 px, respecting `safe-area-inset`.
- **Desktop (≥ 1024 px)**: collapsible sidebar and command palette. The sidebar lists Início, Leads, Funil, Lembretes and Fila, with Configurações in the bottom block above Sair and the copyright below it. The collapse/expand control is an icon-only button in the header, next to the logo when expanded and below the logo mark when collapsed, with a tooltip and the accessible name "Recolher menu" / "Expandir menu". The command palette (`⌘K`/`Ctrl+K`, cmdk) searches leads by name, phone or neighborhood and offers quick actions.
- Every list has a skeleton, an empty state with a primary action and error handling with "Tentar novamente".
- The **copyright footer** appears on the login screen, in the sidebar and in "Mais".

### 6.1 Dashboard (`/`)

Period filter (7/30/90 days/all) and niche and region filters, plus the "Incluir negociações adiadas" toggle (off by default, in the URL as `includeSnoozed=true`). Postponed deals (and the reminders linked to them) are left out of "Valor em aberto", of the funnel bars and of the reminder lists and counts in the follow-up bands unless that toggle is on; funnel conversion is unchanged. The toggle does not affect the computed resume items (see Follow-ups below): they always show, since they announce the return of a postponed deal. Aggregations run in a few SQL queries on the server, no N+1.

| Block           | Definition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| KPIs (cards)    | New leads in the period · Approached in the period · **Response rate** = leads with ≥1 `inbound` interaction ÷ leads with ≥1 `outbound` · **Win rate** = won ÷ (won + lost) · **Open value** (sum of `value` of open deals) and **weighted value** (× probability) · **Average score** of the `new`/`to_contact` leads                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Follow-ups      | Bands Atrasados (red), Hoje and Próximos 7 dias. Each reminder has "Concluir", "Adiar" and the WhatsApp and Claude session shortcuts, as in `/reminders`. Open postponed deals whose resume date is at most 7 days ahead show as computed resume items in the band of that date (before today: Atrasados; today: Hoje), ordered with the reminders and capped at 8 per band (resume items cut by the cap are reachable through "Ver no funil mais N retomadas", which opens the board with the postponed deals shown). Each has a dashed `--snoozed` border, the `CalendarClock` icon, the text "Retomar negociação" with the lead, deal and date, and the actions "Abrir negociação" and "Reativar agora". Band counts include them. Do-not-contact leads are skipped |
| Funnel          | Bars with deals per stage (count and R$) and **per-stage conversion** = deals that reached stage N+1 ÷ deals that reached stage N (via `deal_stage_history`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Distributions   | Leads by status (horizontal bar), by niche (top 10), by region, and by score band                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Prospecting     | API requests today ÷ budget (`places_daily_budget`), leads saved today, a 14-day sparkline, the queue (pending/done/error/skipped) and the next item                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Best next       | Top 5 `new`/`to_contact` leads without `do_not_contact`, ordered by `priority` and then `score`, with an "Abordar" button                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Recent activity | The last 15 interactions, deal moves and leads created through MCP                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Alerts          | A banner if Google is in `needs_reauth`, if there are reminders with `sync_status=error`, if the queue has items in `error` or if API usage goes over the budget                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

### 6.2 Leads (`/leads`, `/leads/[id]`)

- **Table**: virtualized, with server-side pagination (cursor, 50 per page) and state in the URL: search, filters, sorting and visible columns.
  - Default columns: Score (badge), Nome, Nicho, Região, Status, Site, Nota/Avaliações, WhatsApp, Próxima ação, Último contato, Prioridade.
- **Filters**: status (multi), niche, region, score band, website status, has WhatsApp, `do_not_contact` (default: hidden); with/without an open deal, with an overdue reminder, inclusion date and **origin** (the 8 fixed options; `origin` URL parameter). **Saved filters** (`saved_views`) appear as tabs.
- **Search**: `name_normalized` by trigram, phone by digits, Instagram, neighborhood.
- **Minimal inline editing**: Status, Next action and Priority, with optimistic feedback and an error toast with rollback.
- **Detail drawer** (on mobile, a full route at `/leads/[id]`), with tabs: **Resumo** (data, score with breakdown, pitch, business summary), **Interações** (timeline and quick creation), **Negociação**, **Lembretes**, **Dados** (all 40 editable fields, including Origin, plus the read-only metadata). The origin also appears as a fact in the Resumo tab.
- **Quick actions** (fixed bar in the drawer): Open in Maps; WhatsApp (`https://wa.me/<e164 without +>?text=<rendered template>`); Instagram; Call (`tel:`); Copy pitch; Copy message; Open the Claude session (`session_url`) and Edit the session link; Create deal; Create reminder; **Mark "Não contatar"** (dialog with a reason). After opening WhatsApp, the app asks "Registrar como abordado?". If yes, it creates the `outbound`/`whatsapp` interaction, applies the rules and, depending on the automation mode (with `ask`, going through the effects confirmation dialog, see 6.3), changes the status and the stage.
- **Create lead**: a form with validation and a required **Origin** (preselected to "Prospecção (manual)"). Before saving, it checks for duplicates by `place_id`, `phone_e164` and `name_normalized` + region, and offers "Abrir existente".
- **CSV import** (`/leads/import`): 1. Upload. 2. Automatic mapping by the 40 headers (column A to AN), in English or in the original sheet's pt-BR ones, editable. 3. **Dry-run** with create/update/skip/error counts, a 20-row preview and a downloadable report. 4. Confirmation.
  - **Conversions**: "Sim"/empty → bool; "Não tem" → `none`, "Só rede social" → `social_only`, "Ruim" → `bad`; rating with a comma → numeric; `dd/mm/aaaa` → date; "Cidade / bairro" → `regions` by label (e.g. "Xaxim, Curitiba/PR" → `PR - Curitiba - Xaxim`), creating the region if it does not exist; "Ticket do nicho" is only used to cross-check against `niches.ticket` (a mismatch goes into the report).
  - The score is **recalculated**, and the report lists the differences from the sheet's score.
  - Upsert by `id`, then by `place_id`.
  - **Origin**: the screen asks for the batch's "Origem dos leads novos" (default "Não informada"), which applies to leads created without the `Origin`/`Origem` column. The column is optional and per row: it accepts the key (`referral`) or the pt-BR label, ignoring accents and case; a filled value wins over the batch origin and also updates existing leads; an empty cell is ignored; an unknown value is a row error (`Origem: origem desconhecida "x"`). `scripts/import-data.ts` uses `unknown`.
  - **"Insert-only" mode** (`--insert-only` in the scripts, a checkbox on the screen, **the default in production**): skips leads that already exist.
  - **History**: for each lead with "Data do contato" filled in, create an `outbound` interaction (`created_by='import'`, at 12:00 `America/Sao_Paulo`, channel and summary taken from Canal and Resposta ou objeção). Create a deal for leads in `negotiating`, `client` or `lost`, or with a proposal value (and for Top leads, see PLAN D4). Do not create reminders from "Próxima ação".
  - **Top leads overrides**: `priority`, `session_url` and, when they differ, the status (the Top leads one wins). `do_not_contact` is only applied after a list of cases is confirmed by Júlio.
  - Equivalent importers for Nichos, Cidades/Regiões, Fila, Uso da API and Top leads.
- **CSV export**: the 40 headers in English (the last one is `Origin`, exported as the pt-BR label, including "Não informada", so it can be re-imported without loss) (import still accepts the pt-BR ones), UTF-8 with BOM, `;` or `,` separator, respecting the current filters.

### 6.3 Funnel (`/funnel`)

- **Library: dnd-kit** — `@dnd-kit/core` + `@dnd-kit/sortable` (see PLAN D5).
- **Columns** = non-archived `deal_stages`, in `sort` order, with a header showing name, count, sum in R$ and a menu (rename, color, limit).
- **Mobile**: columns with horizontal scroll and `scroll-snap-type: x mandatory`, each column at 85vw. Stage selector as pills at the top. Dragging only after a 250 ms long-press with a 5 px tolerance. Horizontal auto-scroll when dragging near the edge.
- **Card**: lead name, niche · neighborhood, value (R$), score badge; next follow-up (relative date; red if overdue); WhatsApp icon; shortcut to the lead's Claude session (only when there is an http(s) link; opens in a new tab); days in the stage (from `stage_entered_at`); when the deal is postponed, the line "Adiada até dd/mm" with an icon (see below).
- **Postponed deals on the board**: hidden by default and excluded from column counts and sums. The "Mostrar adiadas" switch above the board (`?snoozed=true`, kept across reload, opening and closing the drawer) shows them. A postponed card has a dashed `--snoozed` border, a calendar icon and the text "Adiada até dd/mm" (`dd/mm/aaaa` when the year differs from the current one). It can still be opened, edited and moved, and moving keeps the postponement. A deal whose resume date is today counts as active and is never hidden.
- **Ordering**: on drop, `position = generateKeyBetween(previous, next)`. Optimistic update; the `moveDeal` Server Action persists in a transaction (updates `stage_id`/`position`, writes `deal_stage_history` and applies the rules); error → rollback with a toast. Keys > 50 characters → rebalance the column.
- **When dropping on another stage**, apply the `followup_rules` (`deal_stage_entered`), cancel the automatic reminders with `cancel_on.stageLeft` and show a toast summarizing the reminders created, with **Desfazer** for 8 s.
- **Won/Lost**: dropping on those columns opens a mandatory dialog. Won: final value and date. Lost: a reason from a list (Sem orçamento, Já tem fornecedor, Sem interesse, Sem resposta, Timing, Não contatar, Outro) and free text. It updates `deals.status` and the lead's `contact_status` (with "Não contatar", it applies the flow from 4.4).
- **Postpone deal**: open deals only; requires a resume date after today and at most one year ahead (São Paulo calendar). The deal becomes active again from that date (the daily `resume-deals` job, 06:00 UTC, clears the postponement). Won or Lost (including "Não contatar") clears the postponement. A postponed deal still counts as the lead's open deal. The deal's open reminders move to the resume date, keeping their business-day offsets and time of day. When the `resume-deals` job resumes a deal that has no open reminder (and whose lead is not "Não contatar"), it creates one "Retomar negociação" reminder due at 09:00 of that day, deduplicated by `resume:{dealId}:{date}`, so a re-run or a recovery run creates it once. Manual reactivation creates no reminder.
- **Postpone UI**: in the deal drawer, an open and active deal shows "Adiar negociação" (the card menu is unchanged). The dialog requires a resume date (tomorrow to one year ahead, errors inline in pt-BR), offers the quick choices "Em 1 semana", "Em 1 mês" and "Em 3 meses", and says the open reminders will move. A toast reports how many reminders moved. A postponed deal shows the banner "Adiada até dd/mm" with "Alterar data" (same dialog, pre-filled) and "Reativar agora" (no confirmation; reminders stay where they are). Won and lost deals offer no actions.
- **Deal drawer**: editable data (title, value, probability, service type, expected close date); unified timeline (interactions + stage changes + reminders; an interaction or a completed reminder recorded more than 5 minutes after it happened (imports are never marked) carries the read-only "Data retroativa" badge with the tooltip "Registrado em <date and time>"; the lead's Interações tab and the Concluídos reminders list show it too, the latter with "Concluído em <date>"); quick creation of an interaction and of a reminder (shortcuts: tomorrow 9:30, +2 business days, +1 week, custom date).
- **Interaction effects confirmation** (`ask` mode): when logging an outbound or inbound interaction that would change the deal's stage and/or the lead's status, a dialog lists the changes in text ("Mover a negociação de X para Y", "Alterar o status do lead de A para B") and offers **Aplicar mudanças** (initial focus), **Só registrar a interação** and **Cancelar** (Esc, the backdrop and ✕ also cancel; nothing is saved). The "Não mostrar esta mensagem novamente" checkbox saves `auto` (with Aplicar) or `off` (with Só registrar) for the interaction's direction. With no change to propose (a note, internal, a deal already further ahead), there is no dialog. It applies in the interaction form of the drawers, in "Registrar como abordado?" and when completing a reminder with an interaction.
- **Status confirmation when moving the deal** (`ask` mode): when moving a deal between open stages (drag, keyboard or "Mover para…"), the move is saved and, if the lead's status would change, a dialog "Atualizar o status do lead?" shows "Alterar o status do lead de X para Y" with **Atualizar status do lead** (initial focus) and **Só mover a negociação** (Esc, the backdrop and ✕ also only move). The "Não mostrar esta mensagem novamente" checkbox saves `auto` or `off` in `stageLeadStatus`. The "Desfazer" toast appears after the answer. Won, Lost and reopening keep updating the status without asking.
- **Refresh when returning to the tab**: the board calls `router.refresh()` when the tab becomes visible again or the window regains focus, at most once every 5 s and never twice at the same time. It waits while there is a drag, a move being saved, a Won/Lost or status confirmation dialog, or while the deal drawer is open, and runs once when that clears. Offline or on error, it stays silent. There is no polling and no indicator.
- **Accessibility**: move a card with the keyboard (Space picks up, arrows move, Esc cancels), with announcements in pt-BR. An icon button "Mover para…" on every card (footer, right side), which opens a menu with the other stages; it works with mouse, touch and keyboard (Enter/Space open, arrows and Home/End navigate, Esc closes and returns focus).

### 6.4 Reminders (`/reminders`)

- Tabs **Atrasados**, **Hoje** and **Próximos**, plus a "Concluídos" filter.
- Each item: lead, title, time, origin (manual/rule/MCP), Calendar sync status (an icon with an error tooltip) and the actions **Concluir**, **Adiar** (1 h, tomorrow 9:30, +2 business days, choose), **Editar**, **Abrir lead**, **WhatsApp** and **Sessão** (shortcut to the lead's Claude session, only when there is an http(s) link; opens in a new tab).
- **Ready-to-send message** (optional, #115): channel (WhatsApp, e-mail or other), text (up to 1,500 characters) and, for e-mail, subject (up to 200) and BCC (up to 10 addresses). The card shows "Enviar por WhatsApp" (`wa.me` link with the text, replacing the plain WhatsApp shortcut) or "Enviar por e-mail" (`mailto:` with the lead's e-mail, subject, BCC and body), plus "Copiar mensagem"; `other` only offers copying. When the lead lacks the phone or e-mail, the card says so instead of linking. The text is also in a collapsible "Mensagem pronta" block. The funnel card gets a "Enviar mensagem pronta" icon link for the lead's next open reminder that has a WhatsApp or e-mail message, and the Calendar event description carries the link and the text. Nothing is sent and no interaction is logged by these links.
- On mobile, swipe to complete/postpone, with equivalent visible buttons.
- Completing offers the option to log an interaction along with it; with the `ask` mode, the interaction goes through the effects confirmation dialog (see 6.3) and canceling keeps the reminder open.

### 6.5 Prospecting queue (`/queue`)

- Table with Ordem (`sort_order`), Região, Nicho, Status, Executado em, Leads adicionados, Observações and Lease.
- Actions: reorder by drag or "Mover para o topo"; **Pular** (`skipped_at`) and **Reativar**; "Marcar como pendente" for items in error; filters by status, city and niche.
- Side panel with API consumption: today × budget and a table of the `api_usage_log` (last 30 days).

### 6.6 Settings (`/settings`)

1. **Score**: weights and thresholds with a live preview ("X leads mudam de faixa") and a Recalcular button.
2. **Funil**: CRUD of stages (name, color by token, probability, `lead_status`, archive), with drag reordering.
3. **Automação de status**: one mode per effect (interaction sent, lead's reply and stage change): Perguntar, Aplicar automaticamente or Não aplicar. Defaults: `ask`, `ask`, `auto`. MCP and REST do not follow the setting.
4. **Follow-ups**: CRUD of rules with a cadence editor and a simulator.
5. **Modelos de mensagem**: an editor with clickable variables and a rendered preview with a chosen lead.
6. **Google Calendar**: connect/disconnect, status, the calendar used, default reminders and "Re-sincronizar tudo".
7. **Tokens de API/MCP**: create (name, scopes, expiry), copy once, revoke, see last use, and ready-made `claude mcp add` and `curl` snippets. It also lists the OAuth authorizations (claude.ai connectors) with an option to revoke.
8. **Perfil**: name, signature and portfolio link (template variables).
9. **Dados**: CSV import/export, the suppression list and an explanation of LGPD/opt-out.
10. **Sobre**: version and copyright footer. The theme selector (Sistema/Escuro/Claro) and density live under "Aparência".

## 7. Design System

Write `DESIGN.md` at the root and create the **`/design-system`** route (behind the login) showing all tokens, components and states. The tokens live in `src/app/globals.css` as CSS variables, mapped in the Tailwind v4 `@theme`. The dark theme is the default. The light one is available via `data-theme="light"` with a selector in Configurações (Sistema/Escuro/Claro). The guide is opened from Configurações > Aparência (it is not in the navigation).

### 7.1 Colors (hex; every text/background combination listed passes WCAG AA)

| Token                                            | Dark (default)                 | Light                      |
| ------------------------------------------------ | ------------------------------ | -------------------------- |
| `--bg`                                           | `#0B0D10`                      | `#F7F8FA`                  |
| `--surface-1` (cards)                            | `#12151A`                      | `#FFFFFF`                  |
| `--surface-2` (drawer, popover)                  | `#181C22`                      | `#FFFFFF`                  |
| `--surface-3` (input, hover)                     | `#1F242C`                      | `#EEF1F5`                  |
| `--border`                                       | `#2A303A`                      | `#DDE2E8`                  |
| `--border-strong`                                | `#3A424F`                      | `#C5CCD6`                  |
| `--text`                                         | `#E8EBF0`                      | `#11151B`                  |
| `--text-muted`                                   | `#A3ABB8`                      | `#4A5361`                  |
| `--text-subtle` (only ≥ 12 px, never on actions) | `#7F8896`                      | `#6B7482`                  |
| `--primary`                                      | `#4C9EEB` (text `#0B0D10`)     | `#1F6FC5` (text `#FFFFFF`) |
| `--primary-hover`                                | `#6AB0F0`                      | `#185DA8`                  |
| `--focus-ring`                                   | `#7CC0FF` (2 px + 2 px offset) | `#1F6FC5`                  |
| `--success`                                      | `#3FB97A`                      | `#1E7F4F`                  |
| `--warning`                                      | `#E5A93B`                      | `#9A6A0B`                  |
| `--danger`                                       | `#F0645A`                      | `#C23A31`                  |
| `--logo-main`                                    | `#4C9EEB` (= `--primary`)      | `#1F6FC5` (= `--primary`)  |
| `--logo-accent`                                  | `#E8EBF0` (= `--text`)         | `#11151B` (= `--text`)     |

**Score (badge)**: the number with the token's background and text, never color alone (also include the label in the `aria-label`).

| Band  | Background | Text      | Accessible label |
| ----- | ---------- | --------- | ---------------- |
| ≥ 70  | `#133A27`  | `#6EE0A2` | "Score alto"     |
| 40–69 | `#3A2F12`  | `#F2C55C` | "Score médio"    |
| < 40  | `#3D1A18`  | `#FF8A80` | "Score baixo"    |

In the light theme, use the backgrounds `#E3F5EB`/`#FBF0D5`/`#FBE4E2` and the text `#1E7F4F`/`#8A5D00`/`#B3261E`.

**Funnel stages** (3 px top border on the column and a dot on the card): `stage-1 #8B95A5`, `stage-2 #4C9EEB`, `stage-3 #8B8CF6`, `stage-4 #B57BEE`, `stage-5 #E5A93B`, `stage-6 #F08A4B`, `stage-won #3FB97A`, `stage-lost #F0645A`.

**Charts**: categorical series in this order: `#4C9EEB`, `#3FB97A`, `#E5A93B`, `#B57BEE`, `#F08A4B`, `#8B95A5`. Grid `--border`, axes `--text-muted`.

### 7.2 Typography, spacing, shape, motion

- **Fonts**: **Geist** (UI) and **Geist Mono** (IDs, phones, values), via `next/font`. Numbers in tables and KPIs with `font-variant-numeric: tabular-nums`.
- **Scale** (size/line height, in px): Labels 12/16 weight 500 · Table 13/18 · Body 14/20 · Emphasis 16/24 · Section title 20/28 weight 600 · Page title 24/32 weight 600 · KPI 30/36 weight 600.
- **Spacing** (base 4): 0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- **Radii**: `sm 6`, `md 8` (inputs, buttons), `lg 12` (cards), `xl 16` (drawer, dialog), `full`.
- **Elevation (dark)**: `e1`: `inset 0 1px 0 rgba(255,255,255,.04), 0 1px 2px rgba(0,0,0,.40)`; `e2`: `0 4px 12px rgba(0,0,0,.45)`; `e3` (drawer/dialog): `0 12px 32px rgba(0,0,0,.55)`; `drag`: `0 16px 40px rgba(0,0,0,.60)`, with `scale(1.02) rotate(1deg)`. In light, the same offsets with alpha of `.08/.10/.14/.18`.
- **Motion**: `fast 120ms` (hover, toggle), `base 180ms` (popover, toast), `slow 260ms` (drawer). Enter `cubic-bezier(.2,0,0,1)`, exit `cubic-bezier(.4,0,1,1)`. With `prefers-reduced-motion`, only a 120 ms fade, no transform.
- **Density**: toggle Comfortable (44 px table row) / Compact (36 px), default Comfortable on mobile and Compact on desktop. Controls: `sm 32 px`, `md 36 px`, `lg 44 px` (default on mobile).
- **Z-index**: base 0, sticky 10, nav 20, drawer 40, dialog 50, toast 60, drag overlay 70.

### 7.3 Required components and states (all demonstrated in `/design-system`)

| Component                                              | States and variants                                                                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Button                                                 | primary, secondary, ghost, destructive, link; sizes sm/md/lg; default, hover, active, focus-visible, disabled and loading (spinner + text kept, `aria-busy`) |
| Input, Select, Combobox, Textarea, DatePicker          | Always-visible label, help, error (`--danger` border + message with `aria-describedby`), disabled, read-only                                                 |
| Table                                                  | Sticky header, sorting with an icon and `aria-sort`, hover/selected row, editable cell, 8-row skeleton, empty state                                          |
| Badge                                                  | Neutral, status (one per `contact_status`), score (3 bands), sync (synced/pending/error)                                                                     |
| Kanban card                                            | Resting, hover, focus, dragging (`drag`), placeholder (dashed `--border-strong` border), overdue (`--danger` left bar)                                       |
| Drawer                                                 | Right side (desktop, 480 px) and bottom sheet (mobile, 92vh with a handle); focus trapped and Esc closes                                                     |
| Toast                                                  | success, error, info, with an action (Desfazer); 5 s lifetime (8 s with an action); `aria-live="polite"`                                                     |
| Empty state                                            | 40 px icon, title, sentence, primary action                                                                                                                  |
| Skeleton                                               | 1.2 s pulse; off with reduced-motion                                                                                                                         |
| KPI card, chart, timeline, bottom nav, command palette | Demonstrated with fictional data                                                                                                                             |

**Rules**: never convey information by color alone; minimum AA contrast (4.5:1 for text, 3:1 for icons and focus borders); focus always visible; no text smaller than 12 px.

## 8. PWA

- **Manifest** (`src/app/manifest.ts`): `name`/`short_name` "Lacus CRM", `display: standalone`, `start_url: "/?source=pwa"`, `scope: "/"`; `background_color #0B0D10`, `theme_color #0B0D10`, `lang pt-BR`; icons 192/512 `any` and 192/512 `maskable`; `apple-touch-icon` 180 px; shortcuts "Novo lead", "Lembretes de hoje", "Funil". Link with `crossorigin="use-credentials"`.
- **Service worker (Serwist)**: precache of the shell and static assets; `NetworkFirst` (3 s timeout) **only** for `GET /api/offline/snapshot`, which returns a minimal JSON (today's and overdue reminders, the 50 leads with the highest priority/score with name, phone, next action, status and score, and the snapshot date); navigation fallback to `/~offline`, which renders that snapshot in read-only mode with the notice "Você está offline: dados de dd/mm hh:mm". **Never cache**: `/api/auth/*`, `/api/mcp*`, `/api/v1/*`, `/api/jobs/*`, `/api/google/*`, `.well-known/*`, `/_vercel/*` (Web Analytics), POSTs, Server Actions and authenticated HTML pages. On logout, the SW receives a message and clears all runtime caches.
- **Installation**: Android/Chrome with an "Instalar app" button (`beforeinstallprompt`) in "Mais"; iOS with an instruction screen (Share → Add to Home Screen) shown once, when `navigator.standalone` is false.
- **Update**: a "Nova versão disponível" toast with "Atualizar".
- **Login in the installed app**: only by a full-screen redirect (never a popup).
- **Acceptance criteria**: DevTools > Application > Manifest with no installability errors; installs and opens in standalone on Android and iOS; offline opens `/~offline` with the snapshot; Lighthouse (mobile, logged in, warm database) on `/`: Performance ≥ 80, Accessibility ≥ 95, Best Practices ≥ 95.
- **Out of v1**: Web Push and an offline interaction queue.

## 9. MCP and REST API

**Architecture**: all business rules live in `src/lib/services/*`, used by Server Actions, REST and MCP. REST and MCP are just thin adapters with Zod and `audit_log`.

### 9.1 MCP endpoint

- `src/app/api/mcp/route.ts` (Streamable HTTP, stateless), validating a PAT **or** an OAuth token (PLAN D1), `runtime = "nodejs"` and a `maxDuration` suited to Hobby (verify). `src/app/api/mcp/prospecting/route.ts` exposes only the prospecting tools.
- Every tool returns `structuredContent` and a short text. Lists are limited to 50 items, with a cursor.
- Tool errors come back with `isError` and the text `code: message`; on `validation_error` the text also carries the issues as JSON (`[{path, code, message}]`) and `structuredContent.error` repeats `{code, message, details}`.
- `crm_update_lead` with an empty `patch` is a no-op: it returns the current lead, without writing or auditing.

| Tool                                | Scope                  | Input (summary)                                                                                                                                                                                                                                                         | Output (summary)                                                                                                                                                                      |
| ----------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crm_search_leads`                  | read                   | `query?`, `status?[]`, `nicheId?`, `regionLabel?`, `minScore?`, `hasOpenDeal?`, `limit≤50`, `cursor?`                                                                                                                                                                   | `{items: LeadSummary[], nextCursor}`                                                                                                                                                  |
| `crm_get_lead`                      | read                   | `id` or `placeId`                                                                                                                                                                                                                                                       | Full lead + open deal + last 20 interactions + open reminders                                                                                                                         |
| `crm_upsert_leads`                  | write or prospecting   | `{runId, queuePosition?, leads: LeadInput[≤20]}`                                                                                                                                                                                                                        | `{created[], updated[], skipped[{ref, reason}]}`                                                                                                                                      |
| `crm_update_lead`                   | write                  | `id`, `patch` (allowlist of fields, including `session_url`, `next_action`, `pitch`, `priority`, `contact_status`)                                                                                                                                                      | Lead                                                                                                                                                                                  |
| `crm_set_do_not_contact`            | write                  | `id`, `reason`, `optOut: bool`                                                                                                                                                                                                                                          | Result of the 4.4 flow                                                                                                                                                                |
| `crm_log_interaction`               | write                  | `leadId`, `dealId?`, `type`, `direction`, `outcome?`, `summary` (short title), `body?` (detail, ≤5000), `occurredAt?` (ISO 8601 with offset, default now; rejected only when more than 5 min in the future; recorded more than 5 min late it is flagged), `advance_deal?`, `sync_lead_status?` (default `false`) | Interaction + reminders created/canceled + `effects.proposed`/`applied` (#35)                                                                                                         |
| `crm_create_deal` / `crm_move_deal` | write                  | `leadId`, `title`, `value?`, `stageKey?` / `dealId`, `stageKey`, `placement: top\|bottom`, `lostReason?`, `sync_lead_status?` (default `false`)                                                                                                                         | Deal + rule effects                                                                                                                                                                   |
| `crm_update_deal`                   | write                  | `dealId`, `value` (number or `"1500.50"`; `null` clears)                                                                                                                                                                                                                | Updated deal                                                                                                                                                                          |
| `crm_snooze_deal`                   | write                  | `dealId`, `resume_on` (`YYYY-MM-DD`, after today, up to 1 year)                                                                                                                                                                                                         | `{deal, remindersMoved}`                                                                                                                                                              |
| `crm_unsnooze_deal`                 | write                  | `dealId`                                                                                                                                                                                                                                                                | Deal                                                                                                                                                                                  |
| `crm_list_reminders`                | read                   | `range: overdue\|today\|next7`                                                                                                                                                                                                                                          | Reminders                                                                                                                                                                             |
| `crm_create_reminder`               | write                  | `leadId`, `dealId?` (must belong to the lead), `title`, `notes?`, `dueAt`, `durationMin?`, `message?: {channel, body, subject?, bcc?}`                                                                                                                                  | Reminder + `waLink` / `mailtoLink`                                                                                                                                                    |
| `crm_update_reminder`               | write                  | `id`, and at least one of `title`, `notes`, `dueAt`, `durationMin`, `message` (`null` clears it: `{id, message: null}`)                                                                                                                                                 | Reminder + `waLink` / `mailtoLink`                                                                                                                                                    |
| `crm_complete_reminder`             | write                  | `id`, `completedAt?` (same rules as `occurredAt`: more than 5 min ahead is rejected, more than 5 min late is flagged)                                                                                                                                                                                                                        | `{reminderIds, suggestion}`                                                                                                                                                           |
| `crm_snooze_reminder`               | write                  | `id`, `preset` or `until`                                                                                                                                                                                                                                               | Reminder                                                                                                                                                                              |
| `crm_render_message`                | read                   | `leadId`, `templateKey`                                                                                                                                                                                                                                                 | `{text, waLink}` (never sends)                                                                                                                                                        |
| `crm_dashboard_summary`             | read                   | `period?`: `7\|30\|90\|"all"` (default 30; also accepts `"7"`, `"30"`, `"90"`); `include_snoozed?: boolean` (default `false`)                                                                                                                                           | KPIs from 6.1                                                                                                                                                                         |
| `queue_claim_next`                  | prospecting            | `{runId}`                                                                                                                                                                                                                                                               | Next `pending` item, not skipped and with no active lease (`sort_order` order), with `regionLabel`, `nicheName` and the niche's data; sets `claimed_at`. `null` if the queue is empty |
| `queue_complete`                    | prospecting            | `{position, runId, status: done\|error, leadsAdded, notes}`                                                                                                                                                                                                             | Updated item (idempotent)                                                                                                                                                             |
| `api_usage_today` / `api_usage_log` | prospecting            | — / `{runId, queuePosition?, requests, leadsSaved, note}`                                                                                                                                                                                                               | `{requestsToday, budget, remaining}` / record (unique per `runId`)                                                                                                                    |
| `niches_list`, `regions_list`       | read (and prospecting) | —                                                                                                                                                                                                                                                                       | Lists                                                                                                                                                                                 |

### 9.2 Idempotent lead upsert (the same service for MCP and REST)

1. **Normalization**: `phone_e164`, `name_normalized`, region by `regionLabel` (created if it does not exist), niche by exact `nicheName` (error if it does not exist).
2. **Suppression**: if `place_id`, phone or name+region is in the `suppression_list`, or if the existing lead has `do_not_contact`, the item goes to `skipped` with the reason `suppressed`/`do_not_contact`.
3. **Matching**: first `place_id`, then `phone_e164`, then `name_normalized` + `region_id`. A duplicate with a different `place_id` → `skipped: duplicate_phone|duplicate_name`.
4. **Updating an existing lead**: only "machine fields". Always updates: `maps_rating`, `maps_reviews`, `maps_url`, `address`, `maps_category`, `digital_signals`. Fills in if empty: `website_url`, `instagram`, `business_summary`, `pitch`. `website_status` only changes if the current one is `unknown`. **Never** overwrites human fields: status, notes, next action, priority, `session_url`, `do_not_contact`, response/objection, channel, proposal.
5. **Insert**: the given `id` or a new v4, `origin` = the `origin` sent or `prospecting_automatic`, only on creation (an existing lead keeps its origin), `included_at` = today, score computed.
6. Everything in one transaction per batch, with `audit_log` recording `actor = mcp:<tokenId>`.

Repeating the same call produces the same state (mandatory test).

### 9.3 Equivalent REST (`/api/v1`, JSON, Bearer PAT)

`GET /leads` · `GET /leads/:id` · `PATCH /leads/:id` · `POST /leads/upsert` · `POST /leads/:id/interactions` · `POST /queue/claim` · `POST /queue/:position/complete` · `GET /api-usage/today` · `POST /api-usage` · `GET /reminders?range=` · `POST /jobs/followups`.

Errors in the format `{error: {code, message, details?}}`; on `validation_error`, `details` is `[{path, code, message}]` (`path` with dots, e.g. `patch.channel`). Publish `GET /api/v1/openapi.json`, generated from the Zod schemas.

### 9.4 Connection and scheduled routine (document in `docs/OPERATIONS.md` and `docs/ROUTINE.md`)

```bash
# Claude Code (interactive) – token with read+write scopes
claude mcp add --transport http lacus-crm https://lacuscrm.juliolmuller.com/api/mcp --scope user \
  --header "Authorization: Bearer <PAT>"
```

To version it, use a `.mcp.json` with `"headers": {"Authorization": "Bearer ${LACUS_CRM_TOKEN}"}`. Do not use reserved variable names, such as `ANTHROPIC_*`.

**Scheduled routine** (a scheduled task on claude.ai, OAuth connector at `/api/mcp/prospecting`). Flow:

1. `queue_claim_next`
2. `api_usage_today` (aborts if `remaining` is insufficient)
3. Places API + filters F0–F8 (the logic stays in the routine, not in the app)
4. `crm_upsert_leads`
5. `api_usage_log`
6. `queue_complete`

Every step carries the same `runId` (e.g. `2026-11-18T14:00Z-pos37`), and a retry duplicates nothing. Include an example prompt for the routine in `docs/ROUTINE.md`.

## 10. Google Calendar

- **Google Cloud setup** (step by step in `docs/GOOGLE.md`, without real IDs): use the existing project; enable the Calendar API; in Google Auth Platform: Branding, Audience **External**, Data Access; OAuth Client **Web application** with the exact redirect URIs `http://localhost:3000/api/google/callback` and `https://lacuscrm.juliolmuller.com/api/google/callback`. No wildcard → connecting Google only works locally and in production; in preview, the screen shows "Disponível apenas em produção".
- **Minimum scope**: `https://www.googleapis.com/auth/calendar.app.created` + `openid email`. Use `calendar.events` only if necessary; justify it in DECISIONS.
- **Flow**: `GET /api/google/connect` (requires a session) generates `state` + PKCE in a cookie and redirects with `access_type=offline`, `prompt=consent`, `include_granted_scopes=true`. `GET /api/google/callback` validates `state`, exchanges the code, encrypts and saves the tokens, and creates (or reuses, by `summary`) the calendar **"Lacus CRM – Follow-ups"** with `timeZone: America/Sao_Paulo`.
- **Testing mode**: refresh tokens expire after 7 days → publish the app ("In production"); an "unverified app" screen is acceptable for personal use. Check the current policy and document it.
- **Reminder → event mapping**: `summary` `"Follow-up: {lead.name} – {title}"`; `description` with the next action, phone, `wa.me` link, a link to `/leads/{id}` and notes; `start`/`end` = `due_at` + `duration_min`; `reminders: {useDefault:false, overrides:[{method:"popup", minutes:N}]}` (default 10 and 0); `extendedProperties.private: {crmReminderId, crmLeadId}`.
- **Synchronization (outbox)**: every mutation sets `sync_status='pending'` in the same transaction; Next's `after()` tries to sync; completed or canceled → **delete the event**; failure → `error` with `sync_attempts++` and backoff (1, 5, 30 min, then only in the job); `invalid_grant` → `needs_reauth`, banner, reminders go back to `pending`; 404/410 with an open reminder → recreate; "Re-sincronizar tudo" reconciles via `privateExtendedProperty=crmReminderId=…`; without a connection → `disabled`.

## 11. Follow-up automation

**Principle**: rules **create reminders** (and events) and suggest the message. **They never send anything.**

- **Business days**: Monday to Friday, minus national holidays (fixed and movable via Easter: Carnival, Good Friday, Corpus Christi), Curitiba (Sep 8) and the extras in `settings.business_calendar`. Pure function `addBusinessDays(date, n, calendar)` with tests.
- **Default cadences (seed, adapted to the D2 funnel)**:

| Rule                    | Trigger                                                                                                        | Cadence                                                                                                               | Canceled when                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| No reply to 1st contact | `interaction_logged` (outbound, without a positive outcome) with the lead in `contacted`                       | +2, +5 and +10 business days at 09:30 ("Follow-up 1/2/3"). On completing the 3rd with no reply, suggest `no_response` | `inbound` interaction or stage change |
| Proposal sent           | `interaction_logged` with `interaction_type = proposal` (PLAN D2)                                              | +2, +5 and +10 business days at 10:00                                                                                 | Inbound or stage left                 |
| Asked to resume later   | outcome `asked_later`                                                                                          | +20 business days (editable at the time)                                                                              | Inbound                               |
| Meeting scheduled       | outcome `meeting_set`                                                                                          | Given date − 1 business day, "Preparar diagnóstico"                                                                   | —                                     |
| Stalled deal            | Daily job: open and active (not postponed) deal for > 10 business days in the same stage with no open reminder | "Destravar negociação"                                                                                                | —                                     |
| Won                     | `deal_stage_entered` = Ganho                                                                                   | +1 business day "Onboarding: coletar materiais"                                                                       | —                                     |

- **Postponing a deal recalculates its open reminders**: in the same transaction, each open reminder of the deal keeps its business-day offset from a base date (today, or the previous resume date while the deal is still postponed) and its São Paulo time of day, applied to the new resume date. Overdue and same-day reminders land on the resume date. Moved reminders are marked `pending` for Google Calendar re-sync, the `snooze` audit entry carries `remindersMoved`, and `snoozeDeal` returns the count. Done, canceled and deal-less reminders are untouched; unsnoozing does not recalculate. See DECISIONS, "Postponing a deal moves its open reminders".
- **Lead status effects**: see PLAN D3 (forward-only sync). The effects of interactions and the stage → status sync follow the per-effect modes in Configurações (default: `ask`, `ask`, `auto`; `ask` asks in the app, through the confirmation dialog); MCP and REST ignore those modes and only apply the effects requested with `advance_deal`/`sync_lead_status` (default `false`, see DECISIONS, "Explicit effects contract in MCP and REST"); Won, Lost and "Não contatar" always apply. 1st outbound → `contacted` + `last_contact_at`; inbound → `replied`; won → `client`; lost → `lost`; outcome `opt_out` → the "Não contatar" flow.
- **Idempotency**: `dedupe_key = rule:{ruleId}:step:{i}:anchor:{interactionId|dealStageHistoryId}`.
- **An open reminder blocks new ones (interactions)**: when logging an interaction, the `cancel_on` cancellations apply first. If the lead still has any open reminder (manual, MCP, from a rule or "Destravar negociação"), no automatic reminder is created; otherwise the whole cadence is created. The job's replay follows the same rule. Exception: completing a reminder with an interaction never restarts that reminder's own cadence step, and when the reminder has a ready-to-send message the interaction does not start the generic first-contact cadence (other rules still apply). The completed reminder keeps a link to that interaction so the job's replay applies the same exceptions. The deal rules (`deal_created`, `deal_stage_entered`) are not affected and keep replacing the previous cadence of the same rule.
- **Message templates**: variables `{{nome_negocio}}`, `{{nicho}}`, `{{bairro}}`, `{{cidade}}`, `{{nota_maps}}`, `{{avaliacoes}}`, `{{situacao_site}}`, `{{argumento}}` (pitch), `{{meu_nome}}`, `{{link_portfolio}}`, `{{saudacao}}`. A missing variable → a warning in the preview; the final text cannot contain `{{` (it blocks "Abrir WhatsApp"). Seeds: "Primeiro contato – WhatsApp", "Follow-up 1", "Follow-up 2 (último)", "Envio de proposta", "Retomada". The first contact ends with: "Se preferir não receber mensagens minhas, é só avisar que não entro mais em contato." Generic texts, no real data.
- **Jobs**: `POST /api/jobs/followups` reapplies pending rules, creates "stalled deal", reprocesses `pending`/`error` sync, releases expired queue leases and writes `job_runs`. Idempotency by `execution_id` (the Schedules' `ce-id` header or `X-Run-Id`). `GET`/`POST /api/jobs/resume-deals` (job `resume-deals`, once a day at 06:00 UTC) reactivates the postponed deals whose resume date has arrived, with the same authorization and idempotency.
- **Scheduling on Hobby**: preference for a Vercel Schedule with a _path_ target every hour between 7h and 21h `America/Sao_Paulo`, authenticated by `CRON_SECRET`; fallback daily cron at 10:00 UTC. Verify availability and syntax. Resuming postponed deals is its own Vercel Cron, `0 6 * * *` (UTC). It also accepts an external trigger with a PAT.

## 12. Repository structure and `.env.example`

```text
src/app/
  (auth)/login/  (app)/page.tsx  (app)/leads/  (app)/funnel/  (app)/reminders/
  (app)/queue/  (app)/settings/  (app)/design-system/  ~offline/
  api/auth/[...all]/  api/mcp/  api/v1/…  api/jobs/{followups,resume-deals}/  api/google/{connect,callback}/
  api/offline/snapshot/  manifest.ts  sw.ts
src/components/{ui,brand,leads,deals,reminders,dashboard,layout}/
src/lib/{db/{schema/*.ts,index.ts},auth/{auth.ts,dal.ts},services/*,score/,rules/,business-days/,
     google/,crypto/,csv/,mcp/tools/*,validation/*,format/}
drizzle/{NNNN_*.sql,down/,meta/}   scripts/{seed.ts,import/*.ts,rollback.ts,generate-icons.ts}
tests/{unit,e2e}   docs/{DECISIONS.md,OPERATIONS.md,GOOGLE.md,ROUTINE.md}   DESIGN.md  README.md
```

```dotenv
DATABASE_URL=
DATABASE_URL_UNPOOLED=
BETTER_AUTH_SECRET=            # openssl rand -base64 32
BETTER_AUTH_URL=http://localhost:3000
VERCEL_CLIENT_ID=
VERCEL_CLIENT_SECRET=
OWNER_VERCEL_USER_ID=
OWNER_EMAIL=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
TOKEN_ENCRYPTION_KEY=
CRON_SECRET=                   # >= 16 random characters
APP_TIMEZONE=America/Sao_Paulo
NEXT_PUBLIC_APP_URL=http://localhost:3000
E2E_AUTH_BYPASS=0
```

Validate the variables at boot with Zod (`src/lib/env.ts`), with clear messages saying what is missing.

## 13. Execution phases

| #   | Phase                             | Deliverables                                                                                                                                                                                                                                                       | Acceptance criteria                                                                                                                                                                                                                                                                              |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Foundation + auth + database      | Scaffold; tokens and shell (sidebar, bottom nav, theme); brand (logo, favicon, icons) and footer; full schema + triggers + down migrations; seeds; Better Auth + allowlist; `proxy.ts` + DAL; initial `/design-system`; CI (GitHub Actions: typecheck, lint, unit) | Login with Vercel works on localhost; an account outside the allowlist is refused; `db:migrate` → `db:rollback` → `db:migrate` runs clean; `do_not_contact` triggers tested; a preview deploy opens `/login`; logo and footer appear on the login and in the shell                               |
| 2   | Leads                             | Table, filters, saved views, drawer, CRUD, score, quick actions, "Não contatar", CSV import/export (+ importers for niches, regions, queue, API usage, top leads)                                                                                                  | Importing a sample CSV with the 39 headers creates/updates correctly (re-importing changes nothing); exporting and re-importing gives the same result; duplicate detected; score = 85; e2e "create → edit → mark Não contatar"                                                                   |
| 3   | Funnel + interactions             | dnd-kit board, stage CRUD, deals, timeline, won/lost, stage history                                                                                                                                                                                                | Dragging with mouse, keyboard and touch persists the order after reload; a simulated error rolls back; one open deal per lead; e2e "create deal → move → win"                                                                                                                                    |
| 4   | Reminders + Calendar + follow-ups | Reminders screen, Google OAuth, dedicated calendar, outbox, rules engine, business days, templates, `/api/jobs/followups`, schedule/cron                                                                                                                           | A Proposal interaction creates 3 reminders on the correct business dates (with a holiday); inbound cancels the pending ones; re-running the job does not duplicate; the event appears, changes and disappears on Calendar (documented manual test); a simulated `invalid_grant` shows the banner |
| 5   | Dashboard                         | Blocks from 6.1                                                                                                                                                                                                                                                    | Numbers match the SQL fixtures; 5,000 leads < 1.5 s on the server with a warm database                                                                                                                                                                                                           |
| 6   | PWA                               | Manifest, icons, Serwist, `/~offline`, snapshot, iOS instruction, update toast                                                                                                                                                                                     | Criteria from section 8                                                                                                                                                                                                                                                                          |
| 7   | MCP/API + Queue                   | Tokens, MCP OAuth, `/api/mcp`, `/api/mcp/prospecting`, `/api/v1`, OpenAPI, the queue screen, operations and routine docs                                                                                                                                           | `claude mcp add` connects and lists the tools; the routine flow runs 2× with the same `runId` without duplicating; a `prospecting` token gets 403 on `crm_update_lead`; a revoked token gets 401                                                                                                 |
| 8   | Polish + deploy                   | ⌘K palette, accessibility review, empty and error states, README, deploy checklist                                                                                                                                                                                 | Green e2e suite; axe with no serious/critical violations; Lighthouse from section 8; deploy validated by Júlio                                                                                                                                                                                   |

## 14. Tests and quality

- **Unit (Vitest)**: `computeScore` (all combinations and the 3.9/4.0 and 19/20 limits); `addBusinessDays` (movable holidays of 2026 and 2027); rules engine (creation, cancellation, `dedupe_key`); template rendering; phone/name normalization; "Cidade / bairro" parser; CSV mapping; fractional keys; encrypt/decrypt; PAT hash and validation.
- **Integration**: services against a real Postgres (Docker), each test in a rolled-back transaction. Idempotent upsert and triggers.
- **E2E (Playwright)**: login through a bypass route active **only** with `E2E_AUTH_BYPASS=1` and `NODE_ENV !== "production"` and `VERCEL_ENV` undefined; flows for leads, funnel (keyboard and touch), reminders, import, tokens; desktop and mobile projects (iPhone 14, Pixel 7).
- **Accessibility**: `@axe-core/playwright` on all main routes in both themes.
- **Migrations**: CI applies up, down and up on a throwaway database.
- **Quality**: ESLint + Prettier, `tsc --noEmit`, no `any` without a comment, `bun run check` and `bun run e2e` scripts.

## 15. Out of scope and risks

**Out of v1**: calling the Places API from the app; automatic WhatsApp/email/DM sending; multi-user; Web Push; offline editing; two-way sync with Calendar.

| Risk                                    | Mitigation                                                       |
| --------------------------------------- | ---------------------------------------------------------------- |
| Hobby is for non-commercial use         | Check the terms; may need to move to Pro                         |
| Daily cron ±59 min; Schedules in beta   | Timed reminders live on Calendar; idempotent job; daily fallback |
| Neon cold start                         | `cookieCache`, skeletons, aggregated queries                     |
| Neon free plan limits                   | Small volume; check the limits                                   |
| Google refresh token expires in Testing | Publish to production; `invalid_grant` with a banner             |
| WhatsApp ban                            | Manual `wa.me` only, one approach at a time                      |
