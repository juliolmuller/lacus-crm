Copyright (c) 2026 Lacus Solutions

# Lacus CRM

Personal prospecting CRM for Lacus Solutions (Curitiba/PR). It brings together leads (imported from the spreadsheet or created by the prospecting routine), a funnel of deals, reminders synced with Google Calendar, follow-ups that **never send anything on their own**, a prospecting queue, and MCP and REST access. It is a single-user app (the owner), installable as a PWA, with the interface in Brazilian Portuguese (default) and English.

Specification in `docs/SPEC.md`; decisions and deviations per phase in `docs/DECISIONS.md` and `docs/PLAN.md`; design in `DESIGN.md`.

## Requirements

Node 26, Bun 1.4 and Docker (local Postgres 17).

## Running locally

```bash
bun install
docker compose up -d            # Postgres on localhost:54329
cp .env.example .env.local      # fill it in (see below)
bun run db:migrate
bun run db:seed
bun run dev                        # http://localhost:3000
```

`bun run dev` (and `bunx next dev`) **warns** in the terminal when there are pending migrations (`[db] N migrations pendentes… Rode bun run db:migrate`); it does not migrate on its own or block startup, and it stays quiet when the database is up to date. In production, migrations are applied at build time (`docs/DEPLOY.md`, step 4).

### Environment variables (`.env.local`)

Generate `BETTER_AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`) and `CRON_SECRET` (`openssl rand -hex 24`). `DATABASE_URL=postgres://lacus:lacus@localhost:54329/lacus_crm` for the local Docker. The app validates everything at boot (`src/lib/env.ts`) and tells you what is missing. The full list, per environment, is in `docs/DEPLOY.md`.

### Sign in with Vercel (needs you)

1. In the Vercel dashboard, create an app under Settings > Apps (Sign in with Vercel) named **Lacus CRM**.
2. Callback: `http://localhost:3000/api/auth/callback/vercel`. Scopes: `openid email profile`.
3. Copy the Client ID and the Client Secret into `VERCEL_CLIENT_ID` and `VERCEL_CLIENT_SECRET`.
4. Sign in once: in dev, the denied-access screen shows the `sub` it received. Put it in `OWNER_VERCEL_USER_ID` (or, alternatively, the verified email in `OWNER_EMAIL`) and sign in again.

### Niches and real data

The seed reads `.data/nichos.csv` (outside git), exported from the "Nichos" tab of the spreadsheet; without the file, the step is skipped. The other CSVs also live in `.data/`. `bun run db:import` imports in the order niches, cities, queue, leads, top leads and API usage; it is idempotent and writes `.data/import-report.json` and `.data/dnc-candidates.md` (candidates for "Não contatar", **never applied**). In the interface: `/leads/import` and **Exportar** on the leads screen.

## Scripts

| Script                                          | What it does                                                                                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `bun run dev` / `build` / `start`               | Next.js (Turbopack)                                                                                                            |
| `bun run check`                                 | typecheck + lint + unit tests                                                                                                  |
| `bun run test:int`                              | integration in a `<name>_test` database (created and migrated automatically)                                                   |
| `bun run e2e`                                   | Playwright (desktop and Pixel 7) against `next dev`, in a `<name>_e2e` database **recreated on every run** (never the dev one) |
| `bun run e2e:pwa`                               | PWA, dashboard and MCP against the production build (port 3101), also in the `<name>_e2e` database                             |
| `bun run db:generate`                           | generates a migration from the Drizzle schema                                                                                  |
| `bun run db:migrate` / `db:rollback [n\|all]`   | applies (under an advisory lock, in one transaction) / rolls back migrations (`drizzle/down/*.down.sql`)                       |
| `bun run db:status [--quiet] [--strict]`        | tells whether the database is behind the repository's migrations (`--strict` exits with 1 if any are pending)                  |
| `bun run db:seed`                               | idempotent seeds                                                                                                               |
| `bun run db:import [--insert-only] [--dry-run]` | imports the CSVs from `.data/`                                                                                                 |
| `bun run icons`                                 | regenerates the icons in `public/brand`                                                                                        |

Commits follow Conventional Commits (commitlint + husky). In-app shortcut: `Ctrl+K` / `⌘K` opens the palette (lead search and quick actions) on desktop.

## Interface language

Configurações > Aparência > **Idioma** (Settings > Appearance > Language) switches the interface between Brazilian Portuguese and English. The choice is stored in the `lacus-locale` cookie (`pt-BR` or `en`) of that browser and never appears in the URL. Texts live in `src/lib/i18n/messages`, one file per feature with both languages; a key missing in one of them fails the typecheck. Stored data, message templates, the leads CSV cells and API responses do not change with the setting; the downloadable import report does (`docs/DECISIONS.md`, "Runtime language").

In the e2e tests, `setLocale(context, baseURL, 'en')` from `tests/e2e/locale.ts` opens the app in English.

## Architecture map

| Folder                                  | What's there                                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `src/app/(app)/`                        | protected screens: dashboard, leads, funnel, reminders, queue, settings, design system                    |
| `src/app/api/`                          | `auth` (Better Auth), `mcp` and `mcp/prospecting` (MCP), `v1` (REST + OpenAPI), `jobs`, `google`, `leads` |
| `src/app/.well-known/`                  | MCP OAuth metadata (RFC 8414 and 9728)                                                                    |
| `src/lib/services/`                     | **all the business rules**; Server Actions, REST and MCP are thin adapters                                |
| `src/lib/api/`                          | `ops.ts`: operations shared by MCP and REST; `rest.ts`: routes, PAT auth and OpenAPI                      |
| `src/lib/auth/`, `src/proxy.ts`         | Better Auth (Vercel + MCP OAuth), the `requireOwner` DAL, CSP and the optimistic session check            |
| `src/lib/db/`, `drizzle/`               | Drizzle schema, migrations and `down/` for rollback                                                       |
| `src/lib/followups/`, `src/lib/google/` | rules engine and business days; Google Calendar (outbox)                                                  |
| `src/lib/i18n/`                         | interface texts (pt-BR and English), formats, and the language cookie                                     |
| `src/components/`                       | UI per area; `src/components/ui` holds the design system primitives                                       |
| `tests/`                                | `unit`, `int` (`_test` database), `e2e` and `pwa` (`_e2e` database)                                       |

## Glossary

Recurring product terms, so every doc translates them the same way. The UI term is what the screen shows in Brazilian Portuguese (the default language; the English interface uses the terms in `src/lib/i18n/messages`); a dash means there is no matching UI label.

| Term                      | UI term             | Notes                                                                                                    |
| ------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| lead                      | "Lead"              | a prospected business                                                                                    |
| deal                      | "Negociação"        | an opportunity on the funnel (`deals` in code)                                                           |
| funnel                    | "Funil"             | the deal board; its columns are **stages** ("Etapas")                                                    |
| reminder                  | "Lembrete"          | synced to Google Calendar                                                                                |
| follow-up                 | "Follow-up"         | rule-generated suggestion; never sends anything on its own                                               |
| prospecting queue         | "Fila"              | candidates waiting to become leads; its screen is "Automação" (`/automation`)                            |
| prospecting routine       | —                   | the scheduled claude.ai routine (`docs/ROUTINE.md`); the UI only calls it "Rotina" in the token settings |
| niche                     | "Nicho"             | business segment, with ticket and openness                                                               |
| region / city             | "Cidade / bairro"   | as in the CSV header and the create-lead form                                                            |
| dashboard                 | "Resumo"            | the home screen (navigation label)                                                                       |
| reminders screen          | "Calendário"        | `/calendar`; the entity stays "Lembrete" (tab, "Novo lembrete")                                          |
| settings                  | "Configurações"     |                                                                                                          |
| "More" tab                | "Mais"              | mobile overflow screen                                                                                   |
| postpone / postponed deal | "Adiar" / "Adiada"  | `snooze` in code                                                                                         |
| do not contact            | "Não contatar"      | candidates are reported, never applied automatically                                                     |
| won / lost                | "Ganha" / "Perdida" | closing stages and deal statuses                                                                         |

## Documentation

- `docs/DEPLOY.md`: production checklist, variables per environment, DNS, callbacks, Google, Schedule and post-deploy smoke test.
- `docs/OPERATIONS.md`: PWA, MCP and REST (`claude mcp add` and `curl` examples).
- `docs/ROUTINE.md`: claude.ai connectors and the scheduled routine prompt.
- `docs/GOOGLE.md`: Google Calendar setup.
- `docs/DECISIONS.md`: decisions and deviations of each phase.
