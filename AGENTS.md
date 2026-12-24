<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Lacus CRM — agent guide

Single-user prospecting CRM for Lacus Solutions (UI in pt-BR and English, everything else in English): Next.js 16 App Router on Vercel, Postgres through Drizzle (Neon in production, Docker locally), Better Auth (Sign in with Vercel plus OAuth for MCP), Google Calendar sync, an installable PWA, and MCP + REST access. This file is the single source of project rules for every agent (Claude Code reads it via `CLAUDE.md`).

## Read before you change things

| You are touching…                            | Read                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------- |
| Anything architectural, or a past choice     | [docs/DECISIONS.md](docs/DECISIONS.md) (wins over SPEC and PLAN), then the README map |
| Product intent, scope, data model            | [docs/SPEC.md](docs/SPEC.md) and [docs/PLAN.md](docs/PLAN.md)                         |
| UI, tokens, components                       | [DESIGN.md](DESIGN.md) and `/design-system` in the running app                        |
| Env vars, Vercel, DNS, Schedule, production  | [docs/DEPLOY.md](docs/DEPLOY.md)                                                      |
| PWA, MCP, REST, tokens                       | [docs/OPERATIONS.md](docs/OPERATIONS.md)                                              |
| Google Calendar                              | [docs/GOOGLE.md](docs/GOOGLE.md)                                                      |
| The claude.ai prospecting routine, the queue | [docs/ROUTINE.md](docs/ROUTINE.md)                                                    |

## Commands (Bun 1.4 installs and orchestrates; Node 26 runs Next, Vitest, Playwright and Drizzle Kit)

```sh
bun install && docker compose up -d && cp .env.example .env.local
bun run db:migrate && bun run db:seed && bun run dev
bun run db:status                    # is the database behind the migrations in the repo? (dev also warns on startup)
bun run lint && bun run typecheck && bun run test
bun run test:int                     # own `<db>_test` database
bun run e2e && bun run e2e:pwa       # own `<db>_e2e` database, recreated every run
```

Run the relevant gates before saying something works; never claim an unrun check passed. Always `bun run <script>`: `bun test` and `bun build` are Bun's own commands, not this project's scripts.

## Rules

**Language** (applies to every agent and every channel: cloud sessions, local sessions, the issue and review workflows)

- **English for everything that is not UI text**: issues, pull requests (title, body, review comments, replies), commit messages (Conventional Commit subject included), code comments and JSDoc, identifiers, route segments and file names, test names, script and log output, config comments, and docs (including new `docs/DECISIONS.md` entries).
- **UI text lives in the catalogs, in both languages**: every string, message and error shown to the user is an entry of `src/lib/i18n/messages/<feature>.ts` in `pt-BR` (the default, and the source of the type) and in `en`. Never hardcode UI text in a component, page or action. Read it with `useMessages()` (client) or `getMessages()` (server), and format dates, numbers and money with `useFormat()` / `getFormat()`. Counts use plural functions, never `item(s)`.
- **Stays in Brazilian Portuguese, never translated**: lead-facing message templates, seeded niches and regions, stage names, stored summaries and reminder titles, the leads CSV cells, the web manifest, Google Calendar event text, the business-rule text REST and MCP return, and the business content of fixtures. Do not reword an existing pt-BR string while editing nearby code. The full list is in [docs/DECISIONS.md](docs/DECISIONS.md#runtime-language-pt-br-and-english-9-23122026).
- Never write Portuguese in a commit message, PR or issue to match the surrounding history.

**Code**

- TypeScript only, `strict` + `noUncheckedIndexedAccess`. No `any`, no `@ts-ignore`, no disabled lint rule without a `-- reason` comment.
- Formatting and linting come from `eslint-config-any` (Prettier embedded; no Prettier config in the repo). `bun run lint` allows zero warnings. Explicit return types everywhere except `src/lib/services`, `src/lib/db`, `src/lib/auth` and `tests`, where Drizzle and Better Auth inference is the contract, and `src/lib/i18n/messages` and `src/lib/i18n/content`, where the pt-BR catalog is the type.
- Server Components by default; `'use client'` only on interactive leaves. Never use deprecated Next APIs (`middleware.ts` is `src/proxy.ts`).
- Named exports (default only where Next requires). kebab-case filenames. Tests live in `tests/{unit,int,e2e,pwa}`.

**Data layer**

- Business rules live in `src/lib/services/`. Server Actions, REST (`src/lib/api`) and MCP (`src/lib/mcp`) are thin adapters over the same services and the shared ops in `src/lib/api/ops.ts`.
- Every schema change is a Drizzle migration plus its rollback in `drizzle/down/`; CI runs migrate, rollback all, migrate.
- Migrations must be backward compatible with the code in production (expand/contract). Those that rewrite or drop data, or break the previous code, carry a `-- lacus:manual` line and are applied by hand after a backup (docs/DEPLOY.md); production builds apply all the others automatically (`vercel-build`, production only, under an advisory lock, single transaction).
- Tests and e2e never touch the dev database: integration uses `<db>_test`, e2e uses `<db>_e2e`. Real data stays in `.data/` (out of git); fixtures are fictional.
- Follow-ups never send anything on their own: they create reminders and suggestions the owner acts on. "Não contatar" candidates are reported, never applied automatically.

**UI and accessibility**

- Every user-facing string exists in Brazilian Portuguese and in English, natural and direct in both (see **Language**).
- Tokens from `src/app/globals.css` (Tailwind v4 `@theme`), primitives from `src/components/ui`. Dark is the default; light comes from `data-theme="light"`.
- WCAG 2.2 AA: 44 px touch targets, visible focus ring, information never conveyed by color alone, `prefers-reduced-motion` honored. Verify with `@axe-core/playwright` (zero violations).
- At most one backdrop per view: a drawer or dialog never opens another dialog on top of it; prefer inline, menu, toast or a route. See [DESIGN.md](DESIGN.md#overlays).

**Security and privacy**

- One user: every protected page, Server Action and Route Handler checks the owner (`requireOwner` in `src/lib/auth/dal.ts`); never rely on the proxy alone. REST takes PATs; MCP takes PATs or OAuth tokens, with `/api/mcp/prospecting` exposing only the routine's tools.
- Secrets are never `NEXT_PUBLIC_`, never imported by client code, never printed in logs, tests or errors. Google tokens are stored encrypted.
- zod at every boundary (forms, REST, MCP, CSV import).

## Working agreement

- **Decide and document** instead of asking, unless blocked. Record non-obvious decisions in `docs/DECISIONS.md` under the right section (context → decision → consequence); mark replaced ones superseded, never delete them.
- **Docs ship with the change.** Behavior, env var, script, CI or setup changes update the matching doc in the same commit. Docs are written in English (see **Language**).
- **Git flow.** `main` is production (every push deploys on Vercel and runs semantic-release); `next` is the integration branch, where Dependabot and `@claude:next` issues land. Branch from the target branch and open the PR against it.
- Conventional Commits (`feat(scope):`, `fix(scope):`, `docs:`, `ci:`, `test:`…), subject in English, small and focused. Husky runs lint-staged on commit, commitlint on commit-msg and typecheck on push. Never commit secrets or `.env*` (only `.env.example`).
- Keep the `BEGIN/END:nextjs-agent-rules` block above intact; `next dev` re-adds it.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
