# Prospecting routine (claude.ai)

The routine is a scheduled task in claude.ai that prospects one region and one niche per run. It talks to the CRM through two OAuth connectors. The search logic (Places API and the F0 to F8 filters) stays in the routine; the CRM only stores the queue, the API usage and the leads.

## 1. Add the custom connectors

Prerequisite: the app is published at `https://lacuscrm.juliolmuller.com` and you are signed in to it (Vercel login).

1. In claude.ai, open **Configurações > Conectores** (on team plans, only the organization owner can add connectors).
2. Click **Adicionar conector personalizado**.
3. Full connector: name `Lacus CRM`, URL `https://lacuscrm.juliolmuller.com/api/mcp`. Leave client ID and secret blank (the CRM uses a Client ID Metadata Document). Click **Adicionar**.
4. claude.ai opens the (Vercel) login screen and then the CRM's **Autorizar acesso** screen with the `read`, `write` and `prospecting` scopes. Click **Permitir**.
5. Repeat for the routine's connector: name `Lacus CRM Prospecção`, URL `https://lacuscrm.juliolmuller.com/api/mcp/prospecting`. Here the access is `prospecting` only.
6. Check **Configurações do CRM > Conectores autorizados**: both must be listed. To cut access off, click Revogar (it takes effect within 15 minutes).
7. Test in a conversation with the connector enabled: ask "Use `api_usage_today` e diga quanto resta" (that is, "use `api_usage_today` and tell me how much is left"). It must answer `{requestsToday, budget, remaining}`.

## 2. Scheduled task prompt

Create the scheduled task (for example, every 2 hours on business days) with only the `Lacus CRM Prospecção` connector (the Places API is called by a script, see the prompt).

The prompt below is intentionally in Brazilian Portuguese: it drives Claude's output for Brazilian leads. Paste it exactly as is, without editing or translating it. Prompt:

```text
Tarefa de prospecção da LACUS Solutions, um freelancer de tecnologia que vende sites e melhorias de presença online para pequenos negócios de serviço, sempre de forma remota. Execute tudo sem pedir confirmação.

Esta tarefa roda a cada 2 horas. Cada execução processa UMA combinação região + nicho da fila do CRM, se ainda houver saldo de requisições à Places API no dia. O teto diário é compartilhado entre todas as execuções.

OBJETIVO: entregar POUCOS LEADS BONS, não muitos leads fracos. Um lead só é útil se (1) existe de verdade no Google Maps, (2) tem um contato utilizável, (3) tem reputação mínima, (4) mostra interesse em se posicionar digitalmente e (5) tem uma lacuna clara de site que a LACUS pode resolver. Na dúvida, descarte. É melhor enviar 5 leads confiáveis do que 20 duvidosos.

FERRAMENTAS
- Conector "Lacus CRM Prospecção": api_usage_today, queue_claim_next, crm_upsert_leads, api_usage_log, queue_complete. É o ÚNICO lugar onde você lê e grava dados de leads. Não use planilhas.
- Google Maps: Places API (New), chamada pelo script Python do PASSO 3 (o domínio places.googleapis.com está liberado). Não use outra forma de acessar o Maps.
- WebSearch e WebFetch para conferir site e redes sociais.

PASSO 0. CONFERIR O AMBIENTE
Rode TZ=America/Sao_Paulo date +%F e date -u +%Y-%m-%dT%H (esta última é o runId BASE, ex.: 2026-11-23T14). Confirme que python3 está disponível e que você consegue salvar e rodar o script do PASSO 3. Se não conseguir, responda "sem acesso à Places API" e termine SEM chamar nenhuma ferramenta do CRM.

PASSO 1. SALDO DO DIA (antes de pegar qualquer item da fila)
Chame api_usage_today. Ele devolve {requestsToday, budget, remaining}.
- Se remaining for menor que 2: a cota do dia acabou. NÃO faça mais nada (não pegue item da fila, não chame a API) e termine com uma linha: "Cota diária atingida (requestsToday de budget). Próxima execução amanhã."
- Caso contrário: ORÇAMENTO desta execução = o menor entre 8 e remaining.

PASSO 2. PRÓXIMA COMBINAÇÃO DA FILA
Chame queue_claim_next com {runId: "<base>"}. Se o item vier nulo, responda "fila vazia" e termine. Guarde position, regionLabel, nicheName e os dados do nicho (termos de busca, ticket, notas). Daqui em diante o runId é "<base>-pos<position>" (ex.: 2026-11-23T14-pos12); use exatamente o mesmo em TODAS as chamadas seguintes. Se uma chamada falhar por rede ou timeout, repita com o mesmo runId: é seguro, nada duplica. (Só o queue_claim_next usa o runId base; se precisar repeti-lo, repita com o base.)
regionLabel tem o formato "PR - Curitiba - <Bairro>": a área-alvo é aquele bairro de Curitiba/PR.

PASSO 3. BUSCAR CANDIDATOS NA PLACES API (obrigatório)
Salve este script como maps_search.py no diretório de trabalho (copie exatamente):

import json, sys, urllib.request, urllib.error
KEY = "<CHAVE_PLACES_API>"
FIELDS = ",".join(["places.id","places.displayName","places.formattedAddress","places.nationalPhoneNumber",
  "places.rating","places.userRatingCount","places.websiteUri","places.googleMapsUri","places.businessStatus",
  "places.primaryTypeDisplayName","places.regularOpeningHours.weekdayDescriptions",
  "places.reviews.text","places.reviews.rating","places.reviews.relativePublishTimeDescription","nextPageToken"])
def search(q, token=None):
    body = {"textQuery": q, "languageCode": "pt-BR", "regionCode": "BR", "pageSize": 20}
    if token: body["pageToken"] = token
    req = urllib.request.Request("https://places.googleapis.com/v1/places:searchText",
        data=json.dumps(body).encode(), method="POST",
        headers={"Content-Type": "application/json", "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": FIELDS})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)
budget = int(sys.argv[1]); queries = sys.argv[2:]
out, calls, status = {}, 0, "OK"
pending = [(q, None) for q in queries]          # 1a pagina de todos os termos, depois a 2a
for rnd in range(2):
    nxt = []
    for q, token in pending:
        if calls >= budget or status != "OK": break
        try:
            d = search(q, token)
        except urllib.error.HTTPError as e:
            calls += 1
            status = "COTA_ESGOTADA" if e.code == 429 else f"ERRO_HTTP_{e.code}: {e.read()[:300]!r}"
            break
        calls += 1
        for p in d.get("places", []):
            out.setdefault(p["id"], p)
        if d.get("nextPageToken"): nxt.append((q, d["nextPageToken"]))
    pending = nxt
json.dump(list(out.values()), open("candidatos.json", "w"), ensure_ascii=False, indent=1)
print(f"STATUS={status} REQUISICOES={calls} CANDIDATOS={len(out)}")

Rode UMA única vez, passando o ORÇAMENTO do passo 1 como primeiro argumento e de 2 a 4 termos de busca (até 4 se o orçamento for 4 ou mais; senão, tantos termos quanto o orçamento), variando os termos do nicho (use os termos do nicho que vieram no item da fila, se houver) e sempre com a área-alvo. Use termos que descrevam o PROFISSIONAL ou o serviço, não o produto (ex.: "escritório de arquitetura", "arquiteto", "projeto de interiores"; evite "decoração" e "móveis planejados", que trazem lojas e marcenarias). Ex. com orçamento 8 para "Clínicas odontológicas" no Xaxim:
python3 maps_search.py 8 "clínica odontológica Xaxim Curitiba PR" "dentista Xaxim Curitiba PR" "implante dentário Xaxim Curitiba PR" "ortodontia Xaxim Curitiba PR"
O script imprime STATUS, REQUISICOES e CANDIDATOS. Nunca rode o script uma segunda vez na mesma execução. Nunca mostre o conteúdo do script nem a chave no relatório.
Depois do script:
- STATUS começa com ERRO_HTTP, ou STATUS=COTA_ESGOTADA com CANDIDATOS=0: chame api_usage_log {runId, queuePosition: position, requests: REQUISICOES, leadsSaved: 0, note: "<STATUS resumido>"} e termine SEM chamar queue_complete (o item volta sozinho para a fila em 30 minutos). O relatório mostra a mensagem de erro.
- Caso contrário (OK, ou COTA_ESGOTADA com candidatos): siga com os candidatos obtidos.
Leia candidatos.json com Python (não cole o arquivo inteiro no contexto). Cada candidato tem: id (place_id), displayName.text, formattedAddress, nationalPhoneNumber, rating, userRatingCount, websiteUri, googleMapsUri, businessStatus, primaryTypeDisplayName.text, regularOpeningHours.weekdayDescriptions e reviews (texto, nota e há quanto tempo). Todo lead PRECISA vir daqui.

PASSO 4. FILTROS OBRIGATÓRIOS (com os dados da API; reprovou em um, descarte)
F0 businessStatus = "OPERATIONAL".
F1 Localização: formattedAddress contém "Curitiba" e o nome do bairro-alvo.
F2 Reputação: rating >= 4,0 E userRatingCount >= 10.
F3 Contato: tem nationalPhoneNumber.
F4 Nicho: a categoria e o nome batem com o nicho da fila (ex.: clínica de radiologia não é clínica odontológica).
F5 Porte: NÃO é franquia ou rede nacional/regional (ex.: OdontoCompany, OdontoTop, Orthodontic, Sorridents, Royal Face, I9Fit), nem hospital, órgão público, universidade, entidade de classe ou empresa grande. Um websiteUri que aponta para página de unidade de uma rede (ex.: /clinicas/... ou /pato-branco/) indica franquia. Profissionais que atendem no próprio nome (ex.: "Dra. Fulana | Dentista") SÃO válidos.
(O CRM descarta sozinho duplicados por Place ID, telefone ou nome; você não precisa checar duplicados.)
Ordene os aprovados por userRatingCount (maior primeiro) e siga com no máximo 30.

PASSO 5. CONFERIR PRESENÇA DIGITAL
a) Site:
   - websiteUri aponta para instagram.com, facebook.com, linktr.ee, wa.me, doctoralia ou similar: situação = "Só rede social" (guarde o link).
   - websiteUri aponta para site próprio: abra com WebFetch e classifique "Bom" (moderno, HTTPS, funciona no celular, mostra serviços e contato) ou "Ruim" (antigo, lento, sem HTTPS, quebrado, sem versão para celular, página única genérica, Google Sites ou construtor gratuito com aparência amadora, endereço de site temporário). Candidatos com site BOM são DESCARTADOS. Se o WebFetch falhar, tente WebSearch pelo domínio; se não conseguir avaliar, descarte.
   - Sem websiteUri: busque "<nome> <cidade>" com WebSearch. Se achar site próprio, classifique como acima; se achar só rede social, "Só rede social"; se nada, "Não tem".
b) Instagram e Facebook: busque "<nome> <cidade> instagram". Só registre um perfil claramente do negócio (nome e cidade batem). "Instagram atualizado" = true apenas se você viu publicação dos últimos 90 dias.
c) Sinais de interesse digital. Conte os CONFIRMADOS:
   S1 Instagram ou Facebook do negócio identificado
   S2 Publicação no Instagram nos últimos 90 dias
   S3 Horário preenchido no Maps (weekdayDescriptions não vazio)
   S4 30 avaliações ou mais
   S5 Nome do perfil no Maps com serviços ou palavras-chave (ex.: "Dentista em Pato Branco")
   S6 Site existente (mesmo ruim), Linktree ou agenda online
   S7 Anúncios ativos (Meta ou Google), se confirmado
   S8 Avaliação recente (alguma review com "semana" ou "mês" no tempo de publicação)
FILTRO F7 (interesse digital): PELO MENOS 2 sinais, sendo pelo menos um S1 ou S6.
FILTRO F8 (oportunidade): situação do site = "Não tem", "Só rede social" ou "Ruim".

PASSO 6. DADOS MÍNIMOS PARA ENVIAR UM LEAD
Só envie se TODOS estiverem preenchidos com dado confirmado: name, nicheName, regionLabel, phone, websiteStatus, mapsUrl, mapsRating, mapsReviews, placeId, address, mapsCategory, digitalSignals, businessSummary e pitch. Faltou algum? Descarte.
NUNCA invente dados. Opcionais não confirmados ficam de fora. Não entre em contato com ninguém. Colete somente dados comerciais publicados pelo negócio.
Meta: até 20 leads qualificados. Se menos passarem, envie só esses.

PASSO 7. ENVIAR OS LEADS AO CRM
Monte o JSON dos leads com Python, lendo candidatos.json, e imprima-o antes de enviar: placeId (o `id` do candidato) e mapsUrl (o `googleMapsUri`) são COPIADOS do arquivo, nunca digitados nem preenchidos com valor provisório. O CRM recusa placeholders e esses dois campos NÃO podem ser corrigidos depois; se não tiver o valor real, descarte o lead.
Chame crm_upsert_leads com {runId, queuePosition: position, leads: [...]}, até 20 leads por chamada. Campos de cada lead:
- name: displayName, sem sufixos de palavra-chave depois de "|"
- nicheName: EXATAMENTE o nicheName do item da fila
- regionLabel: EXATAMENTE o regionLabel do item da fila
- origin: NÃO envie (opcional; o CRM grava "prospecting_automatic" nos leads criados pela rotina)
- placeId: id | phone: nationalPhoneNumber | address: formattedAddress
- mapsRating: rating (número) | mapsReviews: userRatingCount (inteiro) | mapsUrl: googleMapsUri | mapsCategory: primaryTypeDisplayName.text
- websiteUrl: URL do site próprio, se houver | websiteStatus: "none" (Não tem), "social_only" (Só rede social) ou "bad" (Ruim). Nunca "good".
- instagram: URL ou @ do perfil do negócio, se confirmado
- hasWhatsapp: true se o telefone for celular (9 dígitos começando com 9) ou se houver link de WhatsApp no site/Instagram; senão false
- hasActiveAds: true só se confirmado | instagramActive: true só com publicação dos últimos 90 dias
- digitalSignals: lista curta dos sinais confirmados, ex.: "Instagram ativo (post em out/2026); horário no Maps; 173 avaliações; avaliação recente". Se houver outras redes (Facebook, Linktree, Doctoralia), e-mail publicado ou reclamação concreta (review de nota 1 ou 2), acrescente aqui em poucas palavras
- businessSummary: 1 a 2 frases sobre serviços, especialidades e público, com base nas reviews, no Instagram e no site
- pitch: 1 frase com a lacuna concreta e um dado do próprio negócio (ex.: "Nota 4,9 com 173 avaliações, mas sem site próprio: quem busca 'implante dentário Xaxim' não encontra uma página com os serviços e o agendamento da clínica.")
A resposta traz created, updated e skipped (com o motivo) e dealsCreated: os leads novos já chegam com uma negociação em "A diagnosticar", criada pelo CRM (você não cria negociações). Confira que cada lead enviado aparece em um deles; leads "updated" com changed vazio já existiam e nada mudou. Se a chamada falhar, repita com o MESMO runId (não duplica).

PASSO 8. REGISTRAR O USO E CONCLUIR A FILA (obrigatório, por último)
1. api_usage_log com {runId, queuePosition: position, requests: <REQUISICOES do script>, leadsSaved: <total created>, note: "<Região> × <Nicho>; STATUS=<status>"}.
2. queue_complete com {position, runId, status: "done", leadsAdded: <total created>, notes: <funil>}. O funil é um texto curto, ex.: "API: 38 candidatos (6 req.); reprovados: 5 fora da área, 9 reputação, 1 sem telefone, 3 franquia; site bom: 8; sem interesse digital: 3; enviados: 7; criados: 5". Se nenhum lead passou, use status "done" com leadsAdded 0 e "sem resultados" no início das notas.
Se der erro ANTES de enviar os leads, registre o uso (passo 8.1) e termine sem concluir a fila. Se os leads já foram enviados, conclua a fila mesmo assim. Use status "error" só para falha definitiva e explique em notes.

Regras gerais: nunca invente dados; não repita o passo 2 com outro runId; se qualquer ferramenta responder erro de escopo (403) ou de autenticação (401), pare e informe.

RELATÓRIO FINAL
Curto: cidade/bairro e nicho, funil, requisições usadas nesta execução e saldo restante no dia, os 3 melhores leads com nota, avaliações e situação do site, e qualquer problema. Termine com uma linha:
"pos <position> <regionLabel> / <nicheName>: <created> criados, <skipped> ignorados, <requests> requisições"
```

Flow notes:

- **Places API key:** replace `<CHAVE_PLACES_API>` with the key only in the task prompt in claude.ai; it never goes into the repository or the CRM. In Google Cloud, restrict the key to the "Places API (New)" API.
- **Places failure (HTTP error or quota):** the task logs the usage and does **not** complete the item; the 30-minute lease returns it to the queue on its own. Only a definitive failure uses `status: "error"`, and in that case the item comes back through the **Automação** screen (`/automation`, **Marcar como pendente**).
- **Duplicates:** the routine does not read leads, so candidates that already exist are analyzed again and the CRM discards them on upsert (`updated` with an empty `changed`, or `skipped`). Nothing is duplicated; it only costs analysis.
- **Fields the CRM does not receive:** email, other social networks, complaints, company size and the CNPJ date from the old spreadsheet go as text inside `digitalSignals`.

- The base `runId` is the UTC full hour: two runs in the same hour reuse the same item and change nothing (`queue_complete` only changes a pending item). To repeat a test, wait for the next hour or use another base `runId`.
- The `runId` makes everything idempotent: repeating `queue_claim_next` returns the same item; repeating `crm_upsert_leads` neither duplicates nor changes anything (it opens no second deal, and a missing or archived "A diagnosticar" stage fails the whole batch with `conflict`, so retry with the same `runId`); `api_usage_log` is unique per `runId`; `queue_complete` only changes an item that is still pending.
- If a run dies midway, the 30-minute lease releases the item; a new run (another base `runId`) takes the next pending one. To redo an item completed with an error, use **Marcar como pendente** on the **Automação** screen (`/automation`).
- Suppressed items or items marked "Não contatar" come back in `skipped` and are never recreated; fields you wrote yourself (status, notes, next action, etc.) are never overwritten.

### Contract change (#35)

`crm_log_interaction`, `crm_save_diagnosis` and `crm_move_deal` no longer move the deal or change the lead status by default (details in [OPERATIONS.md](OPERATIONS.md#explicit-effects-breaking-change-35)). The prospecting routine only uses the prospecting connector and is **not affected**, but any routine, skill or instruction kept in claude.ai that calls these three tools must be updated by hand: pass `advance_deal`/`sync_lead_status` (or `advance`/`sync_lead_status` for the diagnosis), or propose the effects to the owner and apply them with `crm_move_deal` / `crm_update_lead`. The up-to-date reference to paste into claude.ai is `docs/skills/diagnose-lead.md`.

## 3. Lead-diagnosis skill

`docs/skills/diagnose-lead.md` is the claude.ai skill that researches a lead, saves the diagnosis with `crm_save_diagnosis` (`advance: true`, `sync_lead_status: true`) and drafts the three-message approach plan, which it saves in the same call through `approaches` (one reminder per message, each with its date, channel and ready-to-send text; the CRM only builds the WhatsApp or `mailto:` link and sends nothing). It also shows message 1 for copying. It needs the full `Lacus CRM` connector (the prospecting connector does not expose these tools).

The file is deliberately all in Brazilian Portuguese: every line is an instruction to Claude that produces Portuguese, lead-facing output, and the file is the exact artifact uploaded to claude.ai. Its name in claude.ai is the front matter `name` (`diagnosticar-lead`), not the file name `diagnose-lead.md`.

To install it, upload the file as a skill in claude.ai (the file's front matter is the skill metadata).

## 4. Owner steps when these files change

- **The prompt block in section 2 changes:** open the scheduled task in claude.ai and replace its prompt with the new block, substituting `<CHAVE_PLACES_API>` with the real key again.
- **`docs/skills/diagnose-lead.md` changes:** re-upload it to claude.ai, replacing the existing `diagnosticar-lead` skill. This is required after #115 (ready-to-send messages): until the skill is re-uploaded it keeps saving only the diagnosis and message 1 in the chat, with no `approaches`.
- **The front matter `name` changes** (only with the owner's agreement): delete the old skill in claude.ai before uploading the new one, otherwise both stay active.
- **The #95 rename itself** (from `docs/ROUTINE.md` and `docs/skills/diagnosticar-lead.md`): neither file's Claude-facing content changed, so no action is needed in claude.ai.

## 5. What only you can test (⏳)

1. Add both connectors (step 1 of section 1) and watch the OAuth flow complete: Vercel login, **Autorizar acesso**, connector active. It requires the public HTTPS URL.
2. Run the task once manually and check on the **Automação** screen (`/automation`) the `Concluído` item, "Leads adicionados" and the API usage panel.
3. Run the same task again with the same `runId` (ask in the prompt: "use o runId 2026-11-20T14-pos12", that is, "use the runId …") and check that nothing changed.
