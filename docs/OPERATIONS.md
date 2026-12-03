# Operação

## PWA (instalar e usar offline)

O app é instalável e abre offline em `/~offline`, com o último snapshot (lembretes de hoje e atrasados, 50 leads de topo). O service worker só existe em build de produção (`next build`); em `next dev` ele fica desligado.

### Checagem rápida no desktop (Chrome)

1. Abra o site em produção, entre e navegue um pouco.
2. DevTools > Application > Manifest: sem erros de instalabilidade; Service Workers: `/serwist/sw.js` ativo e controlando a página; Cache Storage: `offline-snapshot` com `/api/offline/snapshot`.
3. Application > Service Workers > Offline (ou Network > Offline), recarregue: aparece "Você está offline: dados de dd/mm hh:mm" com a lista.
4. Saia (Sair): o cache `offline-snapshot` some.

### Android (Chrome), teste do Júlio

1. Abra o endereço de produção no Chrome e entre com a Vercel.
2. Menu Mais > "Instalar app" (ou menu do Chrome > Instalar app). Confirme.
3. Abra pelo ícone na tela inicial: deve abrir em tela cheia, sem barra do navegador. Pressione e segure o ícone: aparecem os atalhos "Novo lead", "Lembretes de hoje" e "Funil".
4. Modo avião, abra o app: deve aparecer `/~offline` com os dados. Desligue o modo avião e o app volta ao normal.
5. Faça login de novo dentro do app instalado: a tela da Vercel abre em tela cheia (sem popup).

### iOS (Safari), teste do Júlio

1. Abra o endereço no **Safari** e entre. Na primeira visita aparece o diálogo "Instale o Lacus CRM"; as mesmas instruções ficam em Mais.
2. Compartilhar > "Adicionar à Tela de Início" > Adicionar.
3. Abra pelo ícone: deve abrir em tela cheia (standalone). Repita o teste offline do passo 4 do Android.
4. Se o login não persistir depois de instalar, entre de novo dentro do app (o iOS guarda os cookies do app instalado separados do Safari).

### Atualizações

Depois de um deploy, o app instalado mostra o aviso "Nova versão disponível"; toque em "Atualizar" para trocar o worker e recarregar. Sem tocar, a versão nova entra quando todas as janelas do app forem fechadas.

### Testes automatizados

- `bun run e2e:pwa` faz o build e roda na porta 3101, contra produção, os testes de PWA (manifest, worker, offline, caches proibidos, logout, instalação) e o e2e do painel (desktop e celular).
- Lighthouse (mobile) contra o build local: `next start` com `E2E_AUTH_BYPASS=1 E2E_PROD_BUILD=1` (mais as variáveis de produção de mentira que estão em `playwright.pwa.config.ts`), pegue o cookie em `/api/e2e/login?next=/` e passe em `--extra-headers`.

## MCP e API REST

Endereço de produção: `https://lacuscrm.juliolmuller.com`. Toda chamada usa um token pessoal (PAT, `lcrm_...`) criado em **Configurações > Tokens de API e conectores**. O texto completo aparece uma única vez; no banco fica só o hash (SHA-256). Escopos: `read`, `write` (inclui `read`) e `prospecting` (fila e uso da API). Limite de 120 requisições por minuto por token. `crm_log_interaction` (e `POST /leads/:id/interactions`) recebe `summary` como título curto (recomendado até ~120 caracteres) e `body` opcional, com o detalhe, até 5000 caracteres; acima disso devolve `validation_error`. `crm_get_lead` devolve o `body` das interações.

### Claude Code

```bash
export LACUS_CRM_TOKEN=lcrm_...   # token com read + write (+ prospecting, se quiser a fila)
claude mcp add --transport http lacus-crm https://lacuscrm.juliolmuller.com/api/mcp --scope user \
  --header "Authorization: Bearer $LACUS_CRM_TOKEN"
claude mcp list
```

Para versionar a configuração num projeto, use um `.mcp.json` (o token fica no ambiente; não use nomes reservados como `ANTHROPIC_*`):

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

`/api/mcp` exposes the 20 SPEC 9.1 tools plus `crm_save_diagnosis`, `crm_update_deal`, `crm_snooze_deal` and `crm_unsnooze_deal`, 24 in total (tools the token scope does not cover are left out of the list). `crm_save_diagnosis` saves the diagnosis fields and records the text as an internal note in a single transaction; only with `advance: true` does it move the open deal from "A diagnosticar" to "A abordar" (the lead status follows only with `sync_lead_status: true`). `crm_update_lead` accepts the same fields, and `crm_search_leads` filters by `origin`, `hasPriority`/`hasSessionUrl` and sorts by `priority`. `crm_update_deal` (`write` scope) sets or clears the amount of any deal (open, won or lost), never moves the deal or changes the lead status, and writes an audit entry. The amount is a number or a string with a dot as the decimal separator, no thousands separator, up to 10 integer digits and 2 decimals; `null` clears it, and it is stored as a 2-decimal string. `crm_create_deal` follows the same rule, and a malformed amount returns `validation_error` with path `value`. `crm_snooze_deal` (`write` scope) takes `dealId` and `resume_on` (`YYYY-MM-DD`, São Paulo, after today and at most one year ahead), postpones an open deal (replacing the date if it is already postponed), recalculates its open reminders and returns `{deal, remindersMoved}`; a bad date gives `validation_error`, a won or lost deal `conflict`, an unknown deal `not_found`. `crm_unsnooze_deal` (`write` scope) reactivates a deal immediately without moving its reminders back (they keep the dates they got when the deal was postponed) and, on a deal that is not postponed, returns it unchanged. `crm_get_lead` exposes `snoozedUntil` and `snoozedAt` on `openDeal`. `crm_dashboard_summary` leaves postponed deals (and reminders linked to them) out of the open-deal numbers (KPIs, funnel bars, follow-ups) unless `include_snoozed` is `true` (default `false`). The diagnosis skill that uses these tools is in `docs/skills/diagnosticar-lead.md`. `/api/mcp/prospecting` exposes only `queue_claim_next`, `queue_complete`, `api_usage_today`, `api_usage_log`, `crm_upsert_leads`, `niches_list` and `regions_list`. Without a token, or with a revoked or expired one, the response is 401 (with `WWW-Authenticate` pointing to the resource metadata); with insufficient scope, 403.

### Efeitos explícitos (mudança incompatível, #35)

MCP e REST **não movem negociação nem mudam o status do lead por conta própria**, e **ignoram a configuração `status_automation`** (ela vale só para a interface). Só as flags contam, todas `false` por padrão:

- `crm_log_interaction` (e `POST /leads/:id/interactions`): `advance_deal` leva a negociação aberta para a etapa da interação; `sync_lead_status` muda o status (Abordado/Respondeu e o da etapa de destino). A resposta traz `effects.proposed` e `effects.applied`, com `deal` (`fromStageKey`/`toStageKey`, para usar em `crm_move_deal`) e `leadStatus`. Interação, último contato, canal, "Não contatar" (`opt_out`) e regras valem sempre.
- `crm_save_diagnosis`: `advance` (mover de "A diagnosticar" para "A abordar") e `sync_lead_status` (o status acompanha a etapa). `dealMoved.suggested` indica que a negociação estava elegível e `leadStatus.proposed` mostra o que mudaria.
- `crm_move_deal`: `sync_lead_status` vale entre etapas abertas, e nesse caso (e ao reabrir) a resposta traz `leadStatus.proposed`/`applied`. Ganho e Perdido devolvem só a negociação e sempre atualizam o status; reabrir uma negociação encerrada também.

Quem chama de fora (skills e rotinas do claude.ai) precisa passar as flags ou propor os efeitos ao dono e aplicá-los com `crm_move_deal` / `crm_update_lead`.

A **origem do lead** (`origin`) é o enum `lead_origin` (`prospecting_automatic`, `prospecting_manual`, `referral`, `getninjas`, `website`, `instagram`, `other`, `unknown`), documentado como enum no OpenAPI e no JSON Schema do MCP. Aparece nos payloads de lead (`crm_get_lead`, `crm_search_leads`). `crm_upsert_leads` aceita `origin` opcional (padrão `prospecting_automatic`), **só na criação**: um lead que já existe mantém a origem. `crm_update_lead` e `crm_save_diagnosis` aceitam `origin` no `patch`, e `crm_search_leads` filtra por ele. Um valor fora do enum devolve `validation_error` com o caminho do campo (ex.: `leads.0.origin`).

Os campos `ticket` e `openness` do nicho (em `niches_list` e no `niche` de `queue_claim_next`, além do equivalente na REST) valem `high`, `medium` ou `low`. Antes da migration `0005` eram `alto|medio|baixo` e `alta|media|baixa`; rotinas e scripts que comparam esses valores precisam usar os novos.

### Erros das ferramentas

Uma ferramenta que falha responde com `isError` e o texto `código: mensagem`. Em `validation_error` o texto traz também as issues, e `structuredContent.error` repete `{code, message, details}`:

```text
validation_error: Entrada inválida
[{"path":"patch.priority","code":"invalid_value","message":"Invalid option: ..."}]
```

`crm_update_lead` com `patch` vazio não grava nada e devolve o lead atual.

### Erro `internal_error: Configuração inválida no banco: <chave>`

Um valor de `settings` guardado no banco não passa no schema atual da chave: quase sempre é uma migration pendente (por exemplo a `0005`, que renomeou `ticketPoints` de `alto/medio/baixo` para `high/medium/low`). O deploy de Production normalmente aplica as migrations, então a causa costuma ser um deploy pulado (`SKIP_DB_MIGRATIONS`), uma migration manual (`-- lacus:manual`, como a `0005`) ou um build que falhou: olhe o log do build na Vercel. Para confirmar, rode `bun run db:status` com `DATABASE_URL_UNPOOLED` do Neon; se houver pendentes, aplique-as como em `docs/DEPLOY.md` (passo 4). Para conferir, `select value from settings where key = '<chave>';`.

### REST (`/api/v1`)

Referência gerada dos schemas: `GET https://lacuscrm.juliolmuller.com/api/v1/openapi.json`. Erros: `{"error": {"code", "message", "details?"}}`, com `details` no formato acima (`[{path, code, message}]`) em `validation_error`.

```bash
H="Authorization: Bearer $LACUS_CRM_TOKEN"; B=https://lacuscrm.juliolmuller.com/api/v1
curl -H "$H" "$B/leads?query=clinica&minScore=70&limit=10"
curl -H "$H" "$B/leads/<uuid>"
curl -H "$H" -X PATCH "$B/leads/<uuid>" -H 'content-type: application/json' \
  -d '{"next_action":"Ligar na segunda","priority":1}'
curl -H "$H" "$B/reminders?range=today"
curl -H "$H" -X POST "$B/leads/<uuid>/interactions" -H 'content-type: application/json' \
  -d '{"type":"whatsapp","direction":"outbound","summary":"Enviei a mensagem 1"}'   # só registra; a resposta propõe os efeitos
curl -H "$H" -X POST "$B/leads/<uuid>/interactions" -H 'content-type: application/json' \
  -d '{"type":"whatsapp","direction":"outbound","summary":"Enviei a mensagem 1","advance_deal":true,"sync_lead_status":true}'
curl -H "$H" -X POST "$B/leads/<uuid>/interactions" -H 'content-type: application/json' \
  -d '{"type":"note","direction":"internal","summary":"Diagnóstico com Claude","body":"Sessão: https://claude.ai/…"}'
curl -H "$H" -X POST "$B/queue/claim" -H 'content-type: application/json' -d '{"runId":"2026-11-20T09-pos12"}'
curl -H "$H" "$B/api-usage/today"
curl -H "$H" -X POST https://lacuscrm.juliolmuller.com/api/jobs/followups -H 'X-Run-Id: manual-1'   # token com write
curl -H "$H" -X POST https://lacuscrm.juliolmuller.com/api/jobs/resume-deals -H 'X-Run-Id: manual-2'  # retoma negociações adiadas; o X-Run-Id é único entre os jobs
```

### Conectores OAuth (claude.ai)

O claude.ai usa OAuth (Client ID Metadata Document, sem registro dinâmico): o login é o da Vercel, a tela `/consent` pede os escopos e o acesso aparece em **Configurações > Conectores autorizados**, onde dá para revogar (o acesso já emitido expira em até 15 minutos). Passo a passo em `docs/ROTINA.md`.
