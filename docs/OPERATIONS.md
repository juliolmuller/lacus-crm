# Operations

## PWA (install and use offline)

The app is installable and opens offline at `/~offline`, with the latest snapshot (today's and overdue reminders, the top 50 leads). The service worker only exists in a production build (`next build`); it is off in `next dev`.

The offline page follows the language chosen in Configurações > Aparência, also when it changed after the page was stored: the page reads the `lacus-locale` cookie on the device. The app name, description and icon shortcuts come from the manifest and are always in Portuguese.

### Quick check on desktop (Chrome)

1. Open the production site, sign in and browse around a bit.
2. DevTools > Application > Manifest: no installability errors; Service Workers: `/serwist/sw.js` active and controlling the page; Cache Storage: `offline-snapshot` with `/api/offline/snapshot`.
3. Application > Service Workers > Offline (or Network > Offline), reload: "Você está offline: dados de dd/mm hh:mm" (you are offline: data from dd/mm hh:mm) appears with the list.
4. Sign out ("Sair"): the `offline-snapshot` cache disappears.

### Android (Chrome), Júlio's test

1. Open the production address in Chrome and sign in with Vercel.
2. **Mais** (More) menu > "Instalar app" (Install app), or Chrome menu > Instalar app. Confirm.
3. Open it from the home screen icon: it should open full screen, with no browser bar. Press and hold the icon: the shortcuts "Novo lead" (New lead), "Calendário" (Calendar) and "Funil" (Funnel) appear.
4. Turn on airplane mode and open the app: `/~offline` should appear with the data. Turn airplane mode off and the app goes back to normal.
5. Sign in again inside the installed app: the Vercel screen opens full screen (no popup).

### iOS (Safari), Júlio's test

1. Open the address in **Safari** and sign in. On the first visit the "Instale o Lacus CRM" (Install Lacus CRM) dialog appears; the same instructions stay under **Mais**.
2. Compartilhar > "Adicionar à Tela de Início" > Adicionar (Share > Add to Home Screen > Add).
3. Open it from the icon: it should open full screen (standalone). Repeat the offline test from Android step 4.
4. If the login does not persist after installing, sign in again inside the app (iOS keeps the installed app's cookies separate from Safari's).

### Updates

After a deploy, the installed app shows the "Nova versão disponível" (new version available) notice; tap "Atualizar" (Update) to swap the worker and reload. If you do not tap, the new version takes over once all the app windows are closed.

### Automated tests

- `bun run e2e:pwa` builds and runs, on port 3101 against a production build, the PWA tests (manifest, worker, offline, forbidden caches, logout, installation) and the dashboard e2e (desktop and mobile).
- Lighthouse (mobile) against the local build: `next start` with `E2E_AUTH_BYPASS=1 E2E_PROD_BUILD=1` (plus the fake production variables in `playwright.pwa.config.ts`), get the cookie from `/api/e2e/login?next=/` and pass it in `--extra-headers`.

## MCP and REST API

Production address: `https://lacuscrm.juliolmuller.com`. Every call uses a personal access token (PAT, `lcrm_...`) created under **Configurações > Tokens de API e conectores** (Settings > API tokens and connectors). The full text is shown only once; only the hash (SHA-256) is stored in the database. Scopes: `read`, `write` (includes `read`) and `prospecting` (queue and API usage). Limit of 120 requests per minute per token. `crm_log_interaction` (and `POST /leads/:id/interactions`) takes `summary` as a short title (up to ~120 characters recommended) and an optional `body` with the detail, up to 5000 characters; above that it returns `validation_error`. `crm_get_lead` returns the interactions' `body`. **Backdated entries:** `crm_log_interaction` (and `POST /leads/:id/interactions`) takes an optional `occurredAt` and `crm_complete_reminder` (and `POST /reminders/:id/complete`) an optional `completedAt`, both ISO 8601 with offset (e.g. `2026-12-01T14:30:00-03:00`), default now. A date more than 5 minutes in the future returns `validation_error` (path `occurredAt` / `completedAt`). An entry more than 5 minutes in the past is flagged "Data retroativa" in the CRM (`recordedAt` holds the real recording time; imports are never flagged), and automatic follow-ups from a backdated interaction are never created already overdue. Dates before year 1 are rejected too. REST returns `validation_error` for a request body that is not valid JSON or not a JSON object (`null`, an array or a primitive); an empty body still counts as `{}`. The UI has no way to set these dates.

### Claude Code

```bash
export LACUS_CRM_TOKEN=lcrm_...   # token com read + write (+ prospecting, se quiser a fila)
claude mcp add --transport http lacus-crm https://lacuscrm.juliolmuller.com/api/mcp --scope user \
  --header "Authorization: Bearer $LACUS_CRM_TOKEN"
claude mcp list
```

To version the configuration in a project, use a `.mcp.json` (the token stays in the environment; do not use reserved names such as `ANTHROPIC_*`):

```json
{
  "mcpServers": {
    "lacus-crm": {
      "type": "http",
      "url": "https://lacuscrm.juliolmuller.com/api/mcp",
      "headers": { "Authorization": "Bearer ${LACUS_CRM_TOKEN}" }
    }
  }
}
```

`/api/mcp` exposes the 20 SPEC 9.1 tools plus `crm_save_diagnosis`, `crm_update_deal`, `crm_snooze_deal`, `crm_unsnooze_deal` and `crm_update_reminder`, 25 in total (tools the token scope does not cover are left out of the list). `crm_save_diagnosis` saves the diagnosis fields and records the text as an internal note in a single transaction; only with `advance: true` does it move the open deal from "A diagnosticar" to "A abordar" (the lead status follows only with `sync_lead_status: true`). `crm_update_lead` accepts the same fields, and `crm_search_leads` filters by `origin`, `hasPriority`/`hasSessionUrl` and sorts by `priority`. `crm_update_deal` (`write` scope) sets or clears the amount of any deal (open, won or lost), never moves the deal or changes the lead status, and writes an audit entry. The amount is a number or a string with a dot as the decimal separator, no thousands separator, up to 10 integer digits and 2 decimals; `null` clears it, and it is stored as a 2-decimal string. `crm_create_deal` follows the same rule, and a malformed amount returns `validation_error` with path `value`. `crm_snooze_deal` (`write` scope) takes `dealId` and `resume_on` (`YYYY-MM-DD`, São Paulo, after today and at most one year ahead), postpones an open deal (replacing the date if it is already postponed), recalculates its open reminders and returns `{deal, remindersMoved}`; a bad date gives `validation_error`, a won or lost deal `conflict`, an unknown deal `not_found`. `crm_unsnooze_deal` (`write` scope) reactivates a deal immediately without moving its reminders back (they keep the dates they got when the deal was postponed) and, on a deal that is not postponed, returns it unchanged. `crm_get_lead` exposes `snoozedUntil` and `snoozedAt` on `openDeal`. `crm_dashboard_summary` leaves postponed deals (and reminders linked to them) out of the open-deal numbers (KPIs, funnel bars, follow-ups) unless `include_snoozed` is `true` (default `false`). The diagnosis skill that uses these tools is in `docs/skills/diagnose-lead.md`.

**Ready-to-send messages on reminders (#115).** `crm_create_reminder` and the new `crm_update_reminder` (`write` scope, not on `/api/mcp/prospecting`) take an optional `message` object: `{channel: "whatsapp" | "email" | "other", body, subject?, bcc?}`. `body` is 1 to 1,500 characters; `subject` (up to 200) and `bcc` (up to 10 addresses separated by commas or semicolons, stored normalized as `a@x.com,b@y.com`) only apply to `email` and are dropped, not rejected, for the other channels. On `crm_update_reminder`, `message: null` clears the message and omitting it leaves it unchanged; the patch must change at least one field (`title`, `notes`, `dueAt`, `durationMin`, `message`), a closed reminder returns `conflict`, an unknown id `not_found`. Reminders returned by `crm_create_reminder`, `crm_update_reminder`, `crm_list_reminders`, `crm_get_lead` and `crm_save_diagnosis` carry the raw columns (`messageChannel`, `messageBody`, `messageSubject`, `messageBcc`) and the computed `waLink` (`https://wa.me/<phone>?text=…`) or `mailtoLink` (`mailto:<lead e-mail>?subject=…&bcc=…&body=…`), each `null` when it does not apply or when the lead lacks the phone or e-mail. The links are computed on read from the lead's current contact; the CRM never sends anything and clicking them logs no interaction. `crm_save_diagnosis` accepts an optional `approaches` array (up to 10 items: `dueAt`, `title`, `dealId?`, `notes?`, `durationMin?`, `message?`) that creates the approach plan as regular `mcp` reminders (linked to the lead's open deal unless `dealId` is given; `dealId: null` leaves them unlinked) in the same transaction as the lead patch and the note; any failure (a `dealId` of another lead, a "Não contatar" lead) rolls everything back, and the created reminders come back in `reminders`. `/api/mcp/prospecting` exposes only `queue_claim_next`, `queue_complete`, `api_usage_today`, `api_usage_log`, `crm_upsert_leads`, `niches_list` and `regions_list`. Without a token, or with a revoked or expired one, the response is 401 (with `WWW-Authenticate` pointing to the resource metadata); with insufficient scope, 403.

**No change notifications.** Both MCP servers advertise `tools.listChanged: false`: the tool list only changes with a deploy or a token's scopes, and a client reconnecting picks it up. With the bit on, 2026-era clients (claude.ai) kept a `subscriptions/listen` stream open on every session, which ran each function to the 60 s timeout on Vercel (see `docs/DECISIONS.md`).

### Explicit effects (breaking change, #35)

MCP and REST **do not move a deal or change the lead status on their own**, and **ignore the `status_automation` setting** (it only applies to the UI). Only the flags count, all `false` by default:

- `crm_log_interaction` (and `POST /leads/:id/interactions`): `advance_deal` moves the open deal to the interaction's stage; `sync_lead_status` changes the status (Abordado/Respondeu and the one of the target stage). The response carries `effects.proposed` and `effects.applied`, with `deal` (`fromStageKey`/`toStageKey`, to use in `crm_move_deal`) and `leadStatus`. The interaction, last contact, channel, "Não contatar" (do not contact, `opt_out`) and rules always apply.
- `crm_log_interaction` (and `POST /leads/:id/interactions`) also takes `occurredAt`, and `crm_complete_reminder` (and `POST /reminders/:id/complete`) takes `completedAt`: see "Backdated entries" above.
- Creating a deal (`crm_create_deal`) or moving an open one into "A diagnosticar" never changes the lead status; entering "A abordar" is what takes the lead to "A abordar" (by moving the deal there or by creating it there). Reopening a closed deal into "A diagnosticar" still sets it. Other creation stages still sync the status.
- `crm_save_diagnosis`: `advance` (move from "A diagnosticar" to "A abordar") and `sync_lead_status` (the status follows the stage). `dealMoved.suggested` indicates the deal was eligible and `leadStatus.proposed` shows what would change.
- `crm_move_deal`: `sync_lead_status` applies between open stages, and in that case (and on reopening) the response carries `leadStatus.proposed`/`applied`. Ganho (won) and Perdido (lost) return only the deal and always update the status; reopening a closed deal does too.

Outside callers (claude.ai skills and routines) must pass the flags, or propose the effects to the owner and apply them with `crm_move_deal` / `crm_update_lead`.

**Deals opened by the upsert (#129).** `crm_upsert_leads` (MCP on `/api/mcp` and `/api/mcp/prospecting`, REST `POST /api/v1/leads/upsert`) opens, in the same transaction as the lead, an open deal at "A diagnosticar" titled with the lead name for every inserted lead and for every matched, non-skipped lead that never had a deal (any status) and is still `new` / `to_contact`. Skipped and "Não contatar" leads never get one. The response gains `dealsCreated: [{ref, leadId, dealId}]` (additive). The deal's history row has `source = prospecting` (shown as "prospecção"), so `deal_created` follow-up rules ignore it, also when the hourly `reapplyRules` replays it, and the daily "Negociação parada" job ignores every deal in "A diagnosticar". If the "A diagnosticar" stage is missing or archived the whole batch fails with `conflict` (HTTP 409) and nothing is saved; retry with the same `runId` after fixing the funnel. The prospecting scope still cannot call `crm_create_deal`.

The **lead origin** (`origin`) is the `lead_origin` enum (`prospecting_automatic`, `prospecting_manual`, `referral`, `getninjas`, `website`, `instagram`, `other`, `unknown`), documented as an enum in the OpenAPI and in the MCP JSON Schema. It shows up in lead payloads (`crm_get_lead`, `crm_search_leads`). `crm_upsert_leads` accepts an optional `origin` (default `prospecting_automatic`), **on creation only**: a lead that already exists keeps its origin. `crm_update_lead` and `crm_save_diagnosis` accept `origin` in the `patch`, and `crm_search_leads` filters by it. A value outside the enum returns `validation_error` with the field path (e.g. `leads.0.origin`).

The niche's `ticket` and `openness` fields (in `niches_list` and in the `niche` of `queue_claim_next`, plus the REST equivalent) are `high`, `medium` or `low`. Before migration `0005` they were `alto|medio|baixo` and `alta|media|baixa`; routines and scripts that compare these values must use the new ones.

### Tool errors

A tool that fails responds with `isError` and the text `code: message`. On `validation_error` the text also carries the issues, and `structuredContent.error` repeats `{code, message, details}`:

```text
validation_error: Invalid input
[{"path":"patch.priority","code":"invalid_value","message":"Invalid option: ..."}]
```

`crm_update_lead` with an empty `patch` writes nothing and returns the current lead.

The `code` is the stable contract: clients must branch on `error.code`, never on `message`, whose text can change.

Input that fails the tool's schema is refused by the MCP SDK before the tool runs, so that reply has no `code` and no `structuredContent`: it is `isError` with the text `Input validation error: Invalid arguments for tool <name>: <path>: <message>` (for example `occurredAt: Date cannot be in the future`). Clients that need a machine-readable code for those refusals should use REST, where the same rule is a `validation_error` with the field path in `details`.

### Error `internal_error: Invalid setting in the database: <key>`

A `settings` value stored in the database does not pass the key's current schema: it is almost always a pending migration (for example `0005`, which renamed `ticketPoints` from `alto/medio/baixo` to `high/medium/low`). The Production deploy normally applies migrations, so the cause is usually a skipped deploy (`SKIP_DB_MIGRATIONS`), a manual migration (`-- lacus:manual`, like `0005`) or a failed build: check the build log on Vercel. To confirm, run `bun run db:status` with the Neon `DATABASE_URL_UNPOOLED`; if any are pending, apply them as in `docs/DEPLOY.md` (step 4). To inspect the value, `select value from settings where key = '<key>';`.

### REST (`/api/v1`)

Reference generated from the schemas: `GET https://lacuscrm.juliolmuller.com/api/v1/openapi.json`. Errors: `{"error": {"code", "message", "details?"}}`, with `details` in the format above (`[{path, code, message}]`) on `validation_error`.

```bash
H="Authorization: Bearer $LACUS_CRM_TOKEN"; B=https://lacuscrm.juliolmuller.com/api/v1
curl -H "$H" "$B/leads?query=clinica&minScore=70&limit=10"
curl -H "$H" "$B/leads/<uuid>"
curl -H "$H" -X PATCH "$B/leads/<uuid>" -H 'content-type: application/json' \
  -d '{"next_action":"Ligar na segunda","priority":1}'
curl -H "$H" "$B/reminders?range=today"
curl -H "$H" -X POST "$B/reminders" -H 'content-type: application/json' \
  -d '{"leadId":"<uuid>","title":"Mensagem 1","dueAt":"2030-01-10T09:00:00-03:00","message":{"channel":"whatsapp","body":"Olá!"}}'
curl -H "$H" -X PATCH "$B/reminders/<uuid>" -H 'content-type: application/json' \
  -d '{"message":null}'   # null clears the ready-to-send message
curl -H "$H" -X POST "$B/leads/<uuid>/interactions" -H 'content-type: application/json' \
  -d '{"type":"whatsapp","direction":"outbound","summary":"Enviei a mensagem 1"}'   # só registra; a resposta propõe os efeitos
curl -H "$H" -X POST "$B/leads/<uuid>/interactions" -H 'content-type: application/json' \
  -d '{"type":"whatsapp","direction":"outbound","summary":"Enviei a mensagem 1","advance_deal":true,"sync_lead_status":true}'
curl -H "$H" -X POST "$B/leads/<uuid>/interactions" -H 'content-type: application/json' \
  -d '{"type":"note","direction":"internal","summary":"Diagnóstico com Claude","body":"Sessão: https://claude.ai/…"}'
curl -H "$H" -X POST "$B/leads/<uuid>/interactions" -H 'content-type: application/json' \
  -d '{"type":"call","direction":"outbound","summary":"Ligação de ontem","occurredAt":"2026-12-01T14:30:00-03:00"}'   # backdated: flagged "Data retroativa"
curl -H "$H" -X POST "$B/reminders/<uuid>/complete" -H 'content-type: application/json' \
  -d '{"completedAt":"2026-12-01T16:00:00-03:00"}'   # without the body, it completes now
curl -H "$H" -X POST "$B/queue/claim" -H 'content-type: application/json' -d '{"runId":"2026-11-20T09-pos12"}'
curl -H "$H" "$B/api-usage/today"
curl -H "$H" -X POST https://lacuscrm.juliolmuller.com/api/jobs/followups -H 'X-Run-Id: manual-1'   # token com write
curl -H "$H" -X POST https://lacuscrm.juliolmuller.com/api/jobs/resume-deals -H 'X-Run-Id: manual-2'  # retoma negociações adiadas; o X-Run-Id é único entre os jobs
```

### OAuth connectors (claude.ai)

claude.ai uses OAuth (Client ID Metadata Document, no dynamic registration): the login is the Vercel one, the `/consent` screen asks for the scopes and the access shows up under **Configurações > Conectores autorizados** (Settings > Authorized connectors), where it can be revoked (access already issued expires within 15 minutes). Step by step in `docs/ROUTINE.md`.
