# Decisões e desvios

Registro das decisões da fase 0 (`docs/PLAN.md`) e de tudo que foi verificado ou desviado da especificação durante a execução. Onde este arquivo conflita com `docs/SPEC.md`, este arquivo vale.

## Desvios aprovados na fase 0

- **D1. MCP com OAuth entra no v1.** Conectores do claude.ai não mandam header Bearer fixo. `@better-auth/mcp` faz do app um servidor de autorização OAuth 2.1. `/api/mcp` aceita PAT e token OAuth; `/api/mcp/prospecting` expõe só as ferramentas da rotina (menor privilégio). Transporte (mcp-handler 2.4 ou `@modelcontextprotocol/server` v2) a confirmar na fase 7.
- **D2. Funil novo** (`deal_stages`): `to_diagnose` A diagnosticar 5%, `to_contact` A abordar 10%, `contacted` Abordado 20%, `talking` Em conversa 35%, `negotiating` Em negociação 60%, `won` Ganho 100%, `lost` Perdido 0%. Coluna ➕ `deal_stages.lead_status`. Sem etapa "Proposta enviada": a cadência de proposta dispara por interação `proposal`, com a coluna ➕ `followup_rules.interaction_type`.
- **D3. Sincronia etapa e status só para frente** (`new < to_contact < contacted < no_response < replied < negotiating < client`; `lost`, `client` e `discarded` sempre aplicados). Substitui "deal criado vira `negotiating`" da seção 11. (alterado em 30/11/2026, ver "Automação de status por efeito")
- **D4. Top leads** sem deal aberto ganham um deal na etapa equivalente ao status.
- **D5. DnD**: `@dnd-kit/core` + `@dnd-kit/sortable` (`@dnd-kit/react` está < 1.0).
- **D6. Convenções do repo `lacus.solutions`** (commitlint e lint-staged substituídos em 23/11/2026, ver "Configurações espelhadas do juliolmuller.com"): commitlint com a mesma `type-enum` (inclui `ai`), husky e lint-staged; começou com pnpm no lugar do bun, **trocado para Bun em 21/11/2026** (ver "Migração para Bun" no fim deste arquivo).

## Fase 1: verificações e desvios

### Versões instaladas (19/11/2026)

next 16.4.6, react 19.3.1, better-auth 1.7.26, drizzle-orm 0.45.4, drizzle-kit 0.31.11, @neondatabase/serverless 1.2.1, pg 8.23.1, zod 4.6.7, tailwindcss + @tailwindcss/postcss 4.3.5, vitest 5.1.1, @playwright/test 1.65.1, @axe-core/playwright 4.14.0, sharp 0.35.5, geist 1.9.2, sonner 2.0.8, papaparse 5.7.1, @vercel/functions 3.11.3, typescript 5.9.3, eslint 9.39.5, eslint-config-next 16.4.6, husky 9.1.7, lint-staged 17.6.1, Node 24, pnpm 12.8.1 (depois trocado por Bun 1.4.4). O CLI de geração do Better Auth (`auth@1.7.25`) foi usado via `bunx`.

### Desvios

1. **TypeScript 5.9 e ESLint 9, não as últimas.** `typescript@7.0.2` quebra o `typescript-eslint` 8.73 ("does not support TS 7.0"). Fixados `typescript@5.9` e `eslint@9` até o ecossistema acompanhar.
2. **`proxy.ts` confirmado para o Next 16.4.** A doc (v16.4.5) manda renomear `middleware.ts` para `proxy.ts` (export `proxy`), e o `next build` lista "Proxy (Middleware)". Runtime Node. O proxy também gera o nonce do CSP, por isso roda em toda página (a checagem de cookie só vale fora das rotas públicas da seção 5.3). Desde 28/11/2026 o matcher também ignora `/_vercel/` (ver "Vercel Web Analytics").
3. **Allowlist em `user.validateUserInfo`, não em `databaseHooks.user.create.before`.** O hook `create.before` não recebe o `sub` do provedor, só os campos do usuário. O Better Auth 1.7 tem `user.validateUserInfo`, que recebe o perfil bruto (com `sub`) em `create-user`, `link-account` e a cada `sign-in`, e falha fechado (exceção vira 403). A segunda camada continua sendo a DAL (`requireOwner`, a cada chamada). Regra: com `OWNER_VERCEL_USER_ID` definido, só o `sub` vale; sem ele, vale `OWNER_EMAIL` verificado; sem nenhum dos dois, ninguém entra (em produção a env exige um dos dois). Em dev, a recusa mostra o `sub` recebido (`error_description`); em produção, só "Acesso negado". Não consegui testar o fluxo OAuth real sem credenciais; a função `isOwner` tem testes unitários.
4. **CSP**: scripts com nonce + `strict-dynamic` (padrão da doc do Next 16.4). `style-src 'self' 'unsafe-inline'` sem nonce, porque atributos `style` e o sonner usam estilo inline e nonce não vale para eles; os scripts, que são a parte relevante contra XSS, seguem protegidos. `upgrade-insecure-requests` só em produção. Os demais headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) ficam em `next.config.ts`. O CSP não mudou com o Vercel Web Analytics (ver "Vercel Web Analytics").
5. **Driver do banco**: `src/lib/db/index.ts` usa neon-serverless (Pool/WebSocket) quando o host termina em `.neon.tech` e node-postgres no resto; ambos passam por `attachDatabasePool` (`@vercel/functions`), recomendado pela doc da Vercel para pools em Fluid Compute. Não instalei `ws`: a doc do driver Neon só pede `neonConfig.webSocketConstructor` em Node 21 ou anterior, e o projeto usa Node 24 (superseded 03/12/2026: Node 26, que também dispensa o `ws`, see "Node 26 and semantic-release 26"). Migrations e rollback usam `DATABASE_URL_UNPOOLED` quando existir, senão `DATABASE_URL`.
6. **`db:migrate` é o `drizzle-kit migrate`**, e `db:rollback` é `scripts/rollback.ts` (executa `drizzle/down/<tag>.down.sql` e apaga o registro em `drizzle.__drizzle_migrations`, uma transação por migration; aceita `n` ou `all`). A extensão `pg_trgm` fica na migration `0000_extensions` (antes do índice GIN). Postgres 17 inclui `pg_trgm` no contrib; no Neon, `CREATE EXTENSION pg_trgm` é suportado, mas confirmar no primeiro migrate de produção.
7. **Schema**: todas as colunas do contrato, mais os ➕ da seção 4.1 e os do PLAN. Enumerações citadas só entre parênteses na seção 4.3 viraram `pgEnum` (integridade no banco). Triggers e funções com prefixo `lacus_`. O trigger de `lead_id` do lembrete e o de `do_not_contact` foram separados e numerados (`1_` e `2_`) para a ordem de disparo ser determinística. Tabelas `auth_*` geradas pelo CLI do Better Auth, ajustadas para `timestamptz` e sem relations. Índices extras além da 4.4: três em `suppression_list` (hash/place_id), pois a rotina consulta por eles a cada lead.
8. **`api_usage_log.day/at`, `followup_rules.cadence` e `queue.sort_order`** são `NOT NULL`; `deal_stages.lead_status` é nulável (etapas criadas pelo usuário podem não sincronizar status).
9. **Seeds nunca sobrescrevem edições** (`ON CONFLICT DO NOTHING`; regras de follow-up checadas por nome). Regras semeadas: "Sem resposta ao 1º contato" (outbound; +2/+5/+10), "Proposta enviada" (`interaction_type=proposal`; +2/+5/+10 às 10:00), "Pediu para retomar depois" (+20), "Reunião marcada" (offset -1, ancorado na data informada) e "Ganho" (+1). As condições "lead em `contacted`" e "sem outcome positivo" da regra 1 ficam no motor (fase 4), pois `followup_rules` não tem coluna para elas. "Negociação parada" roda no job diário da fase 4, sem linha em `followup_rules` (o enum `trigger` não tem gatilho de job).
10. **Nichos**: lidos da aba "Nichos" da planilha `PR - Curitiba - Prospecção` (somente leitura, conector do Google Sheets) para `.data/nichos.csv` (fora do git): 18 nichos, com ticket, abertura, "por que costuma comprar" e "o que oferecer primeiro". A planilha não tem prioridade; `niches.priority` fica nulo.
11. **Bypass de E2E**: rota `/api/e2e/login` responde 404 salvo com `E2E_AUTH_BYPASS=1`, `NODE_ENV !== "production"` e `VERCEL_ENV` indefinido. Usa o plugin `testUtils` do Better Auth em uma instância separada (`src/lib/auth/e2e.ts`, importada dinamicamente só depois da guarda), como a doc do plugin recomenda. A DAL aceita o usuário de teste (`sub = e2e-owner`) só com o bypass ativo.
12. **Componentes shadcn escritos à mão** no estilo do shadcn (cva + tokens), sem rodar o CLI, para não importar tokens e estilos que conflitam com os da seção 7. `components.json` aponta para `src/app/globals.css`. Toast via sonner. Seletor de tema próprio (sem Radix).
13. **(histórico, pnpm) `minimumReleaseAge`**: o pnpm 12 bloqueia pacotes muito recentes; ele adicionou `minimumReleaseAgeExclude` do `better-auth@1.7.26` e dependências em `pnpm-workspace.yaml` (versão publicada há poucos dias). Builds de `esbuild` liberados em `allowBuilds`. `sharp` funciona sem script de build.
14. **Husky**: `pre-commit` roda lint-staged, `commit-msg` roda commitlint e `pre-push` roda `bun run check` (desde 23/11/2026, só `bun run typecheck`).

### Hobby da Vercel (verificado em 19/11/2026)

Os Termos de Serviço da Vercel (seção 4, "Hobby Plan") dizem: "You shall only use the Services under a Hobby plan for your personal or non-commercial use." O Lacus CRM sustenta uma atividade comercial (prospecção de clientes da Lacus Solutions), então o plano **Pro** é o enquadramento seguro para produção (US$ 20 por assento de desenvolvedor por mês). Decisão de negócio do Júlio. Limites úteis do Hobby: funções até 300 s, 100 deploys por dia, logs de runtime de 1 hora, 1.000.000 invocações por mês.

**Decisão (21/11/2026): permanece no plano Hobby.** O Júlio não interpreta o uso do CRM como comercial e assume o risco dessa escolha; o assunto está encerrado. A recomendação acima fica registrada só como histórico.

### Pendências da fase 1

- Criar o Vercel App (Client ID/Secret) e preencher `OWNER_VERCEL_USER_ID`/`OWNER_EMAIL`: sem isso o login real e a recusa de conta fora da allowlist não puderam ser exercitados contra a Vercel.
- Deploy de preview abrindo `/login`: depende de deploy (fora do escopo desta execução, sem push).
- Confirmar `pg_trgm` no Neon e "Sign-In Access" para contas Hobby no painel da Vercel.

## Fase 2: Leads, importação e dados reais

### Dependências (conferidas em 19/11/2026)

`@tanstack/react-virtual` 3.14.26, `nuqs` 2.10.3 (adapter `nuqs/adapters/next/app`, `createLoader` no servidor, `shallow: false` para a URL refazer a consulta) e `fractional-indexing` 4.0.0 (chaves de `deals.position`, usadas já pela importação). Papa Parse 5.7.1 já estava no projeto.

### Desvios

1. **Sem `@tanstack/react-table` nem `cmdk`.** Ordenação, filtro e paginação são do servidor (cursor); o que sobra é desenhar linhas virtualizadas, e o react-table v9 (API nova, `tableFeatures`) não ajudaria. A tabela é um `div role="table"` com `useVirtualizer`. `cmdk` é da paleta ⌘K (fase 8). Se a tabela ganhar seleção em lote ou reordenação de colunas, vale reavaliar.
2. **Dialog e drawer em `<dialog>` nativo**, sem Radix: foco preso, Esc, backdrop e `aria-modal` vêm do navegador. O evento `close` borbulha na árvore do React; o `Dialog` o contém com `stopPropagation` para um diálogo aninhado (Não contatar dentro do drawer) não fechar o pai.
3. **Drawer na URL.** Desktop: `/leads?lead=<id>` (o servidor renderiza o detalhe dentro do `<dialog>`); celular (< 768 px): o clique navega para a rota cheia `/leads/[id]`. O mesmo componente `LeadDetail` serve aos dois.
4. **Uma conversão só para tela, CSV e (fase 7) REST/MCP.** `src/lib/leads/csv.ts` define os 40 campos (cabeçalho, coluna do banco, tipo) e converte linha ↔ valores. A aba Dados do drawer e o formulário de criar lead enviam os cabeçalhos da planilha e passam por `prepareLeadInput`, então tela e importação nunca divergem. Campo ausente no arquivo não é tocado; campo vazio vira `null`/`false` ("Sim"/vazio → bool, "Dono responde avaliações" vazio → desconhecido).
5. **Dry-run = a importação real dentro de uma transação desfeita.** Cada linha roda num SAVEPOINT (um erro isola a linha). Por isso os números do dry-run são exatamente os da execução.
6. **"Reimportar não muda nada" é medido linha a linha**: o importador compara o valor convertido com o do banco (`changedFields`) e só grava o que difere; o `updated_at` das linhas iguais não se mexe. Data do contato compara só o dia em São Paulo (a planilha não tem hora).
7. **Aba Leads × Top leads.** O Top leads vence em prioridade, `session_url` e status. Para a reimportação da aba Leads não desfazer o que o Top leads fez (hoje: 2 leads `Perdido` na Leads e `Descartado` no Top leads), a importação da Leads **não toca no status de lead que já tem `priority`** (só o Top leads e a edição na tela definem prioridade). Efeito colateral: mudar o status de um lead priorizado na planilha Leads não chega ao CRM; use o Top leads ou a tela.
8. **Negociações da importação (SPEC 6.2 e D4)** só nascem para lead sem nenhuma negociação (aberta ou não), para a reimportação não duplicar. Status `discarded` não vira negociação. `lost` e `client` entram já fechadas (`lost`/`won`) na etapa correspondente, com histórico `source='import'`.
9. **Histórico de contato**: lead com "Data do contato" ganha uma interação `outbound` (`created_by='import'`, 12:00 de São Paulo, tipo pelo Canal, resumo "Contato por <canal>: <resposta>"); não duplica porque a importação procura `(lead, import, occurred_at)` antes de inserir. Lembretes não são criados a partir de "Próxima ação".
10. **`do_not_contact` nunca é aplicado pela importação.** O importador só lista candidatos (status Perdido/Descartado com recusa explícita em Observações, Resposta ou Próxima ação) em `.data/dnc-candidates.md` para o Júlio confirmar; ver `src/lib/leads/dnc.ts`.
11. **Testes de integração em banco próprio** (`<banco>_test`, criado e migrado por `tests/int/global-setup.ts`), porque a base de desenvolvimento agora guarda os dados reais. Cada teste roda numa transação revertida (`db.transaction` + `rollback`); os serviços usam `transaction()`, que dentro dela vira SAVEPOINT. Os testes de trigger da fase 1 continuam com cliente `pg` próprio.
12. **Edição inline otimista** com rollback e toast. Ordenação suportada só por colunas sem nulos no cursor (score, nome, atualizado, inclusão) ou com `coalesce` (último contato, prioridade); o cursor é o valor da ordenação mais o `id`.
13. **Importar em produção**: a caixa "Somente novos" já vem marcada com `NODE_ENV=production` (SPEC 6.2). O limite do upload é 10 MB por Route Handler (`/api/leads/import`), não Server Action.
14. **Rótulos centralizados** em `src/lib/leads/labels.ts` (status, site, ticket); o `StatusBadge` e o CSV usam a mesma fonte.

### Dados reais (somente leitura no Sheets, tudo em `.data/`, fora do git)

- A aba Leads tem **2 linhas de parâmetros do score** acima do cabeçalho (pontos e critérios mínimos); o CSV começa no cabeçalho. A planilha é viva (a rotina grava de 2 em 2 horas), então a contagem muda entre leituras: 52 leads na leitura final.
- "Uso da API": limite diário **30** na planilha. O seed de `places_daily_budget` passou de 150 para 30 na fase 3 (ver abaixo); a importação não muda a configuração.
- Fila: o status "Sem resultados" vira `done` com 0 leads. Datas misturam `dd/mm/aaaa` e ISO.
- Cidades: 6 linhas. As planilhas das outras cidades (Pato Branco, Toledo, Guarapuava, Jaraguá do Sul, Chapecó) só têm a fila, sem leads: não há o que importar delas hoje.
- O Top leads cita um lead (**Pinturas Arcanjo Miguel**, ID `b34554fc-0251-48ec-b6aa-4cc186006794`, nicho Reformas e construção civil) que **não está na aba Leads**: o importador não o cria (falta nicho no Top leads) e o relata como erro. Pedir ao Júlio para conferir a planilha.

### Pendências e riscos da fase 2

- Mensagem do WhatsApp (`?text=`), "Copiar mensagem", "Criar negociação" e "Criar lembrete" dependem de modelos (fase 4), funil (fase 3) e lembretes (fase 4); a barra abre o WhatsApp sem texto. O aviso "Registrar como abordado?" é um toast com ação.
- Mudar os pesos do score ainda não tem tela (Configurações é da fase 8): `recomputeAllScores` existe, testado, e fica pronto para essa tela e para o REST/MCP.
- A aba Interações lista, mas não cria interações; a criação rápida entra com a fase 3.

## Fase 3: Funil e interações

1. **`places_daily_budget` = 30** (era 150). É o limite que a planilha do Júlio já usa; o PLAN chutava 150. Mudou só o default do seed (`src/lib/validation/settings.ts`); o seed nunca sobrescreve, então a base de desenvolvimento foi ajustada à mão (`30` no lugar de `150`, valor que ninguém havia editado). Continua editável em Configurações (fase 8).
2. **`@dnd-kit/core` 6.3.1 + `sortable` 10.0.0 + `utilities` 3.2.2** (D5; `@dnd-kit/react` segue < 1.0). Sensores: `MouseSensor` (distância 5 px), `TouchSensor` (250 ms, tolerância 5 px) e `KeyboardSensor` (Espaço pega e solta, Enter também solta, Esc cancela; Enter fora de um arraste abre o drawer). O foco depois de mover um cartão está em "Foco depois de mover um cartão no funil" (fim do arquivo). O corpo do cartão é o arrastável; WhatsApp e "Mover para…" ficam fora dele ("Mover para…" é um botão de ícone cujo menu é renderizado em portal no `document.body`, também fora do corpo arrastável e sem ser cortado pela rolagem da coluna), para não aninhar controles focáveis (axe `nested-interactive`). Anúncios e instruções em pt-BR via `accessibility` do `DndContext`; `id` fixo para não quebrar a hidratação.
3. **Mover = vizinhos, não índice.** A Server Action recebe a etapa e os ids do cartão de cima e de baixo; o servidor lê as chaves desses vizinhos e gera `generateKeyBetween`. Vizinhos fora de ordem (ou iguais) ou chave > 50 caracteres rebalanceiam a coluna (`generateNKeysBetween`) na mesma transação. Sem vizinhos, vai para o fim.
4. **Entrar numa etapa muda a probabilidade** do deal para a da etapa (`default_probability`). Editar a probabilidade no drawer vale até a próxima mudança de etapa.
5. **D3 na criação e nas interações.** `createDeal` (origem ≠ importação) sincroniza o status do lead com a etapa (A diagnosticar → "A abordar"). A importação não mexe no status vindo da planilha. `logInteraction`: outbound de contato → `contacted` + `last_contact_at` (o maior) + deal de A diagnosticar/A abordar para Abordado; inbound → `replied` + deal para Em conversa, só se ainda estiver antes; resultado `opt_out` → fluxo "Não contatar". `note` e `system` não mexem em nada. Sem `deal_id` informado, a interação fica na negociação aberta do lead. `registerApproach` foi removido: o WhatsApp usa `logInteraction`. (alterado em 30/11/2026, ver "Automação de status por efeito")
6. **Reabrir.** Mover uma negociação encerrada para uma etapa aberta a reabre (status `open`, motivo limpo) e o status do lead acompanha a etapa mesmo retrocedendo; se o lead já tem outra aberta, o índice único vira "já tem uma negociação aberta".
7. **Ganho/Perdido** nunca passam por `moveDeal` (erro `USE_CLOSE`): só `winDeal`/`loseDeal`, pelo diálogo. Perda grava `lost_reason` = "Motivo" ou "Motivo: texto livre". Perda com "Não contatar" roda o fluxo 4.4 com opt-out (entra na lista de supressão). Colunas encerradas mostram as 30 mais recentes (contagem e soma consideram todas).
8. **Desfazer (8 s)** é um novo `moveDeal` para a etapa e os vizinhos de origem. Não desfaz a sincronia de status do lead (que só avança, D3). O toast de lembretes criados entra com a fase 4: `applyRules` (`src/lib/services/rules.ts`) é o ponto de encaixe e hoje devolve `[]`.
9. **Etapas em `/configuracoes`**: nome, cor (tokens `stage-*`), probabilidade, `lead_status`, arquivar e reordenar (dnd-kit, também por teclado). Nova etapa entra antes de Ganho; não se arquiva etapa com negociações abertas nem a última de Ganho/Perdido. O menu do cabeçalho da coluna (renomear/cor/limite) ficou só nessa tela.
10. **Fora desta fase**: criar lembrete (atalhos amanhã 9h30, +2 dias úteis) no drawer da negociação e a data do próximo follow-up no cartão ("—") dependem da fase 4.
11. **Testes**: o e2e semeia leads e negociações direto no banco (`tests/e2e/db.ts`) e cada teste de coordenadas usa colunas próprias (mouse: A abordar → Abordado; teclado: Em conversa → à esquerda; toque: Em negociação), porque desktop e celular rodam em paralelo no mesmo banco. O erro simulado é um `page.route` que aborta o POST da Server Action. axe em `/leads` e `/funil`, nos dois temas.
12. **Correção da fase 2**: a seção do `/design-system` com os componentes de leads (`LeadsDemo`) não tinha sido commitada; entra agora, junto com a do funil.

## Fase 4: Lembretes, Google Calendar e follow-ups

1. **Escopo do Google: `calendar.app.created` basta** (verificado na documentação em 19/11/2026). Ele autoriza `calendars.insert`, `calendars.get` e `events.*` ("faz calendários secundários e vê, cria, altera e apaga eventos neles"). Não autoriza `calendarList.list`: o calendário "Lacus CRM – Follow-ups" **não** pode ser reaproveitado procurando pelo nome (a SPEC 10 pedia "reaproveitar pela `summary`"). O CRM guarda o `calendar_id`; ao reconectar usa `calendars.get` nele e só cria outro se não existir. Desconectar mantém a linha de `google_connections` (`status='revoked'`, tokens apagados) justamente para preservar o id.
2. **Agendamento (Vercel, verificado em 19/11/2026).** Cron Jobs no Hobby: no máximo 1 execução por dia, com precisão de ±59 min, sempre UTC. Schedules (beta): `schedules` no `vercel.json` aceita `path`, `timezone` IANA e `requestMethod` (POST por padrão); no Hobby o jitter é sempre 15 min e o intervalo mínimo é 15 min; 5.000 execuções por mês. O `vercel.json` tem `0 7-21 * * *` em `America/Sao_Paulo` (15 por dia, ~450 por mês) **e** o cron diário de reserva `0 10 * * *` (UTC). Os dois ficam ativos: a doc avisa que a mesma rota roda uma vez por ocorrência de cada um, e o job é idempotente. Remova o `crons` se os Schedules se confirmarem em produção. A rota aceita `POST` (Schedules) e `GET` (cron) com `Authorization: Bearer CRON_SECRET`; a idempotência usa `ce-id` ou `X-Run-Id`. Sem nenhum dos dois (cron legado), o job roda a cada chamada, o que é seguro. Aceitar PAT com escopo `write` é o `TODO(fase 7)` na rota.
3. **Dias úteis.** Além dos feriados da SPEC (fixos, Carnaval seg/ter, Sexta-feira Santa, Corpus Christi, Curitiba 8/set e extras de `settings.business_calendar`), entra o **20/11 (Consciência Negra)**, feriado nacional desde a Lei 14.759/2023. Carnaval é ponto facultativo, mas a SPEC o lista. Datas e horas dos lembretes usam o fuso America/Sao_Paulo (a conversão usa `Intl`, sem assumir −03:00 fixo).
4. **Motor de regras puro (`src/lib/followups/engine.ts`) + `applyRules` (`src/lib/services/rules.ts`).** O motor recebe evento, regras, lembretes abertos e `dedupe_key` já gravadas e devolve criar/cancelar. `applyRules` roda na transação do evento (D2/D3). Regras:
   - a regra genérica de 1º contato (outbound, sem tipo nem resultado) só vale para tipos de contato que não têm cadência própria (fora `proposal` e `meeting`), resultado vazio ou `no_answer`, e lead em Abordado ou Sem resposta depois dos efeitos da interação. Assim uma proposta dispara só a cadência de proposta (3 lembretes, não 6);
   - uma nova âncora da mesma regra **substitui** a cadência anterior (cancela os abertos), exceto no replay _(substituído para interações em "Lembrete aberto bloqueia follow-ups automáticos (03/12/2026)"; vale só para eventos de negociação)_;
   - `cancel_on.inboundInteraction`: interação recebida de tipo de contato; `stageLeft`: o deal do lembrete mudou de etapa (inclui Ganho/Perdido);
   - eventos da importação (`source`/`created_by = import`) e leads "Não contatar" nunca geram lembretes;
   - "Reunião marcada" usa a data informada no formulário da interação (`meetingOn`) menos 1 dia útil; "Pediu para retomar" aceita "dias úteis" editável no momento (`resumeInDays`, padrão 20). Offset negativo que cairia no passado vence agora; offsets positivos de interação retroativa podem nascer já atrasados, de propósito.
5. **"Sugerir `no_response`"**: o passo da cadência ganhou `suggestStatus` (aditivo, validado no Zod). Ao concluir o último passo marcado, com o lead ainda em Abordado, o toast oferece "Marcar como Sem resposta". O seed marca o 3º follow-up; a base de dev foi atualizada por SQL (o seed não sobrescreve regras existentes).
6. **Outbox do Calendar (`src/lib/services/calendar-sync.ts`).** Toda mutação de lembrete grava `sync_status='pending'` na mesma transação; `after()` do Next roda o sync; o job roda tudo.
   - Sem conexão (ou desconectado): `pending/error` viram `disabled`. Ao conectar, lembretes abertos (e encerrados com evento) voltam a `pending`.
   - Cada lembrete é sincronizado numa transação com `FOR UPDATE SKIP LOCKED` (o `after()` e o job não duplicam evento).
   - Falha: `error`, `sync_attempts+1`, backoff de 1, 5 e 30 min no `after()` (o relógio é o `updated_at`); depois só o job. 401: renova o token uma vez e repete. 404/410 em PUT recria; em DELETE conta como feito.
   - `invalid_grant` no refresh: conexão `needs_reauth`, lembretes com erro voltam a `pending`, nada é tentado até reconectar; o banner do shell mostra "Reconectar".
   - Re-sincronizar tudo: põe tudo em `pending` e sincroniza em modo reconciliação (procura por `privateExtendedProperty=crmReminderId=…` antes de criar, adota o primeiro evento e apaga duplicatas). Excluir um lead guarda os ids dos eventos antes do `DELETE` em cascata e os apaga em `after()`.
7. **Cliente do Calendar sem `googleapis`**: `google-auth-library` 11.3.4 (PKCE, troca do código, refresh, `verifyIdToken`) e `fetch` para os 5 endpoints usados. Tudo injetável (`GoogleDeps`), então os testes usam um Google em memória. Tokens cifrados em AES-256-GCM com prefixo de versão (`v1.`); a chave é o SHA-256 do `TOKEN_ENCRYPTION_KEY`, e a rotação é uma nova versão no `KeyRing`.
8. **OAuth (`/api/google/connect` e `/callback`)**: `state` e verificador PKCE em cookies httpOnly (path `/api/google`, 10 min, comparação em tempo constante), `access_type=offline`, `prompt=consent`, `include_granted_scopes=true`. O callback exige o escopo `calendar.app.created` concedido (consentimento granular pode tirá-lo). Em preview (`VERCEL_ENV=preview`) responde com "Disponível apenas em produção".
9. **Job `followups` (`src/lib/services/jobs.ts`)**: idempotência por `job_runs.execution_id` (único); cada etapa falha isolada. Etapas: (a) reaplica regras de interações e movimentos das últimas 48 h só criando (o `dedupe_key` impede duplicatas); (b) "Destravar negociação" para deal aberto há mais de 10 dias úteis na etapa, sem lembrete aberto, **uma vez por permanência na etapa** (`dedupe_key = stalled:{deal}:{stage_entered_at}`; sem isso concluir o lembrete geraria outro na hora seguinte); (c) sync; (d) libera leases da fila vencidos (30 min).
10. **Lembretes na interface.** Atrasados = venceram antes de agora; Hoje = o resto do dia em São Paulo; Próximos = dias seguintes; Concluídos = os 50 últimos. Swipe no celular: direita conclui sem interação, esquerda adia para amanhã 9h30 (os botões Concluir e Adiar ficam sempre visíveis). WhatsApp de um lembrete de regra leva o texto do modelo do passo, se renderizar sem variáveis faltando. "Novo lembrete" fica nos drawers do lead e da negociação; não há criação avulsa em `/lembretes`.
11. **WhatsApp com modelo**: o lead escolhe o modelo (padrão: Primeiro contato se nunca foi contatado, senão Follow-up 1). Variável faltando desabilita "WhatsApp" e "Copiar mensagem" e lista o que falta; a saudação usa a hora do clique. Depois de abrir ou copiar, o toast "Registrar como abordado?" chama `logInteraction` com o modelo e o texto usados.
12. **Contraste dos badges (dívida da fase 3)**: tokens `--*-text` (primário, sucesso, aviso, perigo) mais escuros no tema claro (5,4/5,7/5,5/5,4:1 sobre o fundo translúcido, 4,8:1 no pior fundo) e `#6ab0f0`/`#f47b72` no escuro; o `Badge` usa esses tokens. O token base de cada cor (bordas, pontos, botão) não mudou.
13. **Fora do escopo desta fase**: nenhuma conexão real com o Google foi testada (credenciais vazias); tudo roda contra o Google simulado. O teste manual real está em `docs/GOOGLE.md` e depende do Júlio.

## Fase 5: Dashboard

1. **Um serviço, um bloco por função** (`src/lib/services/dashboard.ts`): `kpis`, `followups`, `funnel`, `distributions`, `prospecting`, `bestNext`, `recentActivity`, `alerts` e `getDashboard` (tudo em paralelo; é o que o `crm_dashboard_summary` da fase 7 vai chamar). São ~20 queries agregadas, constantes e independentes do número de leads; nenhuma por linha.
2. **Período em dias de São Paulo.** "7 dias" = hoje e os 6 anteriores, de 00:00 em São Paulo; "Tudo" desliga o corte. O período vale para o que é fluxo: leads novos (por `included_at`, ou o dia da criação se faltar), abordados, resposta, ganho/perda, coorte do funil e distribuições. Valor em aberto, valor ponderado, score médio, follow-ups, melhores próximos, fila e atividade recente são o retrato de agora e ignoram o período. Nicho e região filtram tudo que passa por um lead; a prospecção (API e fila) é da rotina e não tem filtro.
3. **Taxa de resposta** = leads abordados no período que também têm um `inbound` no período ÷ leads com `outbound` no período, contando só tipos de contato (nota e sistema ficam de fora). Um lead que só escreveu sem ter sido abordado não entra no numerador, então a taxa nunca passa de 100%. Denominador zero devolve `null` (a tela mostra "—"); zero respostas com abordados é 0%, não "—". **Taxa de ganho** = ganhos ÷ (ganhos + perdidos) com `won_at`/`lost_at` no período.
4. **Valor ponderado** = soma de `value × (probabilidade do deal ou, se vazia, a padrão da etapa) ÷ 100` dos deals abertos; deal sem valor não entra.
5. **Conversão do funil.** "Chegou à etapa N" = o deal passou por N ou por qualquer etapa seguinte do caminho (etapas abertas + Ganho), olhando o histórico e a etapa atual. Com isso um deal que pulou etapa (Em conversa direto para Em negociação) conta nas duas e a taxa nunca passa de 100%; a leitura literal "tem linha no histórico para N+1 ÷ tem linha para N" passaria. Perdido não é etapa do caminho: o deal conta até onde chegou. A coorte são os deals criados no período. As barras mostram os deals abertos em cada etapa agora; Ganho e Perdido mostram os do período. Divisão por zero devolve `null`.
6. **Prospecção.** Usado hoje = soma de `api_usage_log.requests` do dia de São Paulo; **passou do orçamento** é `>` (igual ao limite não alerta). "Pulada" = `skipped_at` preenchido (o enum da fila só tem pending/done/error), e uma pulada não conta como pendente nem pode ser a próxima. Próximo item = menor `sort_order` pendente e não pulado. Sparkline = 14 dias com zero nos dias sem registro.
7. **Melhores próximos**: `new`/`to_contact`, sem `do_not_contact`, `priority` crescente (1 é o primeiro; sem prioridade vai por último), depois score, depois nome. "Abordar" abre o lead (`/leads?lead=`), onde já estão o WhatsApp com modelo e o "Registrar como abordado?".
8. **Alertas.** O serviço devolve os quatro (Google `needs_reauth`, lembretes com erro de sync, itens da fila com erro, orçamento estourado). A tela mostra só fila e orçamento, porque o banner do shell da fase 4 já cobre os dois do Google. Orçamento estourado também deixa a barra e o contador em vermelho, com ícone e o texto "Acima do orçamento" (nunca só cor).
9. **Gráficos.** `recharts` 3.8.0 (a versão que o shadcn fixa; peer deps de React 19 ok) e o `chart.tsx` do shadcn, enxuto e com os tokens do projeto (o CLI instalou um pacote `cn` errado e um `card.tsx` que não uso; removi os dois e apontei para `@/lib/utils`). Todos os gráficos têm uma série só (magnitude), uma cor, rótulo direto no fim da barra, sem legenda, `accessibilityLayer` desligado e uma tabela `sr-only` com os mesmos números dentro de uma `figure` com `role="img"`. Por isso a validação de paleta categórica do guia de dataviz não se aplica (as cores nunca competem). A paleta da SPEC não passa na checagem de faixa de luminosidade nem de croma (o cinza da 6ª é de propósito), e sobre fundo branco as cores 1 a 5 ficam entre 2,1:1 e 3:1; por isso o **tema claro ganhou passos mais escuros** (`--chart-1..6`: `#1f6fc5`, `#1a7347`, `#9a6a0b`, `#8a4fd0`, `#c25a14`, `#6b7482`, todos ≥ 3:1 sobre branco). No escuro valem os da SPEC. Faixas de score usam `--success`, `--warning` e `--danger`, com o rótulo na barra. Barras zeradas ganham uma lasca de 3 px só para o rótulo "0" aparecer.
10. **Tela.** Filtros na URL com nuqs (`period` padrão 30, `niche`, `region`), `shallow: false` para o servidor refazer as agregações. Follow-ups reaproveitam o `ReminderItem` (Concluir com interação opcional e Adiar, como em `/lembretes`), até 8 por faixa e um link para as abas. A atividade recente rola numa região focável de 30 rem. A página vive em `src/app/(app)/(home)/` para ter `loading.tsx` e `error.tsx` próprios sem pegar `/fila`, `/configuracoes` e as demais.
11. **Desempenho medido** (Postgres local, uma única conexão, 5.000 leads, ~1.700 deals, ~15.000 interações, ~2.500 lembretes, `ANALYZE` feito): tela inteira em **~45 ms** aquecida (limite da SPEC: 1,5 s), nas três combinações de filtro testadas. Em produção as queries rodam em paralelo no pool; o teste fica no pior caso (serializadas numa conexão).
12. **Dívida de acessibilidade encontrada, fora desta fase**: a linha esmaecida de "Não contatar" (`opacity-60` em `leads-table.tsx`) e o `--text-subtle` do tema claro sobre `--bg` (4,44:1) reprovam no axe na página `/design-system` inteira. O axe cobre a tela inicial e a seção nova do `/design-system`; a página toda fica de fora até isso ser tratado.

## Fase 6: PWA

1. **Dívida de acessibilidade da fase 5 paga.** Tema claro: `--text-subtle` passou de `#6b7482` (4,44:1 sobre `--bg`) para `#626c7b` (≥ 4,5:1); é um desvio do valor da SPEC, só no claro, e `--chart-6` acompanha. A linha "Não contatar" da tabela de leads deixou de usar `opacity-60`: o estado vem do ícone `Ban` (com "Não contatar:" para leitor de tela) e do nome em `text-muted`, além do status já mostrado no badge. O axe agora varre a página `/design-system` inteira, nos dois temas.
2. **Serwist com `@serwist/turbopack` 9.5.15** (docs conferidas: `createSerwistRoute` em `src/app/serwist/[path]/route.ts`, `SerwistProvider` de `@serwist/turbopack/react`, `esbuild` como dependência). O worker é gerado no build, em `/serwist/sw.js` (escopo `/` via `Service-Worker-Allowed`), e pré-cacheia `.next/static/**`, `public/**` e `/~offline` (revisão = UUID por build). `withSerwist` no `next.config.ts`; `@swc/core` (dependência do pacote) ficou sem rodar o postinstall (`allowBuilds: false` no pnpm; no Bun é o bloqueio padrão de scripts, fora de `trustedDependencies`), porque o binário vem por pacote opcional. `src/app/sw.ts` tem tsconfig próprio (`tsconfig.sw.json`, lib `webworker`) e entra no `typecheck`.
3. **Cache: lista de permissão, não de bloqueio.** O único cache de runtime é o `NetworkFirst` (3 s) de `GET /api/offline/snapshot` (cache `offline-snapshot`). Navegação usa `NetworkOnly` com fallback para `/~offline`; HTML autenticado, RSC, Server Actions e tudo o mais passam direto pela rede. `neverCache` (`src/lib/pwa/cache-rules.ts`, com teste unitário) continua barrando `/api/auth`, `/api/mcp`, `/api/v1`, `/api/jobs`, `/api/google`, `/.well-known`, não-GET e `Next-Action`, como segunda barreira. `cacheOnNavigation` do provider fica **desligado** (ele guardaria HTML logado) e `reloadOnOnline` também (não perder o que se digita).
4. **Atualização**: sem `skipWaiting` automático. Quando há worker novo esperando, o toast "Nova versão disponível" tem "Atualizar" (`SKIP_WAITING` + recarrega no `controlling`). Logout manda `CLEAR_CACHES` ao worker, que apaga tudo exceto o pré-cache.
5. **Snapshot** (`src/lib/services/offline.ts`, `GET /api/offline/snapshot`): `requireOwner` (401 sem sessão), `Cache-Control: no-store`; lembretes atrasados e de hoje (reaproveita `listReminders`) e os 50 leads de topo (sem "Não contatar"; `priority` crescente com nulos por último, depois score), com nome, telefone, próxima ação, status e score. O app busca o snapshot ao abrir (`SnapshotWarmer`, só depois de o worker controlar a página) e ao voltar a rede. `/~offline` é pública (o proxy já a liberava), pré-cacheada e renderiza o JSON em leitura: "Você está offline: dados de dd/mm hh:mm". Sem snapshot salvo, mostra o aviso e pede para abrir o app com internet uma vez.
6. **Manifest em rota, não em `src/app/manifest.ts`.** A convenção de arquivo do Next injeta o próprio `<link rel="manifest">`, sem `crossorigin` (só põe em preview da Vercel), e o navegador usa o primeiro link; a SPEC pede `use-credentials`. Por isso o JSON sai de `src/app/manifest.webmanifest/route.ts` (mesma URL, mesmo conteúdo da SPEC, tipo `MetadataRoute.Manifest`) e o link único, com `crossOrigin="use-credentials"`, está em `src/app/layout.tsx`. Ícones `any` e `maskable` 192/512 da fase 1; atalhos: `/leads?novo=1` (abre "Novo lead"), `/lembretes` (a aba padrão é Hoje) e `/funil`.
7. **CSP**: `worker-src 'self'` e `manifest-src 'self'` explícitos (com `strict-dynamic` o `'self'` do `script-src` é ignorado; o registro do worker está coberto pelo `worker-src`).
8. **Instalação**: "Mais" mostra "Instalar app" quando o `beforeinstallprompt` dispara (e some depois de instalar ou em standalone); no iOS mostra os passos (Compartilhar, Adicionar à Tela de Início). Uma vez só, no Safari do iOS com `navigator.standalone === false`, abre um diálogo com os mesmos passos (flag em `localStorage`). O login já era redirect em tela cheia (`signIn.social`), sem popup.
9. **Teste contra build de produção** (`bun run e2e:pwa`, `playwright.pwa.config.ts`, porta 3101, `next build && next start`): manifest e ícones sem login, link `use-credentials`, registro do worker, offline (`context.setOffline`) abrindo `/~offline` com lembrete e lead semeados, cache só com `offline-snapshot` + pré-cache (nenhuma rota proibida nem HTML autenticado), logout limpando o runtime, botão de instalar e a dica do iOS. O bypass de login de teste agora também vale em build de produção, **somente** com `E2E_AUTH_BYPASS=1` e `E2E_PROD_BUILD=1` e fora da Vercel (`VERCEL_ENV` indefinido); o ambiente de produção exige `VERCEL_CLIENT_ID`, `VERCEL_CLIENT_SECRET` e `OWNER_VERCEL_USER_ID`, então o config injeta valores de mentira. O painel (`tests/e2e/dashboard.spec.ts`, desktop e celular) também roda nesse config, sem retentativas: ele garante que o painel funciona no build que o usuário recebe. O update toast não tem e2e (exigiria dois builds); ficou para o teste manual.
10. **Lighthouse (mobile, logado, `/`, build de produção local, lighthouse 13.6.0, throttling padrão, banco aquecido)**: Acessibilidade 100 e Boas práticas 100 em todas as execuções; Performance 85, 90 e 92 (LCP 0,8 s, TBT 350 a 600 ms). Execuções com o servidor frio ou a máquina ocupada chegaram a 53 a 65 (resposta do documento de 720 ms e hidratação lenta); é ruído da máquina de dev, não do código. Tentei carregar o `recharts` sob demanda (`next/dynamic`): não mudou a nota (85 a 92 sem, 78 a 89 com) e deixou o e2e do painel instável no `next dev` (hidratação atrasada sob carga), então foi revertido. A categoria PWA não existe mais no Lighthouse 13; a instalabilidade ficou com o teste do manifest e o teste manual.

## Fase 7: MCP, API e Fila

1. **Transporte: `@modelcontextprotocol/server` 2.4.0 (`createMcpHandler`), não `mcp-handler` 2.4.** O `mcp-handler` pede peers de telemetria que o app não usa; o pacote oficial entrega o handler Web-standard (`handler.fetch(request, {authInfo})`) e o `ctx.authInfo` na fábrica. Ficou o `legacy` padrão (`'stateless'`): atende os clientes da safra 2025 (claude.ai, Claude Code) e o protocolo 2026-07-28, sem sessão; `GET` e `DELETE` dão 405. `legacy: 'reject'` ficou de fora porque não confirmei a versão de protocolo que o claude.ai fala. `runtime = 'nodejs'` e `maxDuration = 60` nas rotas MCP e REST (o Hobby permite até 300 s, conferido na fase 1). O cliente oficial (`@modelcontextprotocol/client`, devDependency) lista as ferramentas nos testes.
2. **OAuth (D1)**: Better Auth 1.7.26 com `jwt()` + `mcp({loginPage:'/login', consentPage:'/consent', resource})` + `cimd()` (metadata profile `mcp-2026-07-28`). O claude.ai já usa CIMD, então o registro dinâmico (DCR) ficou **desligado** (sem `registration_endpoint`). O `mcp()` é o provedor OAuth e não combina com `oauthProvider()` separado; ele só publica o documento RFC 9728 do recurso principal, então o do `/api/mcp/prospecting` é uma rota nossa. As rotas `.well-known` ficam fora de `/api/auth`: `src/app/.well-known/oauth-authorization-server/api/auth` (RFC 8414, via `oauthProviderAuthServerMetadata`) e `oauth-protected-resource` (`proxy.ts` já as liberava). `/consent` exige `requireOwner` e mostra os escopos `read`, `write`, `prospecting`. Token de acesso de 15 min (`accessTokenExpiresIn: 900`): revogar um conector vale no máximo nesse prazo, porque o JWT é verificado pelo JWKS sem ir ao banco. Escopos OAuth e de PAT são os mesmos e passam pela mesma função `allows`. Dois recursos (RFC 8707): `/api/mcp` e `/api/mcp/prospecting`.
3. **Ordem de autenticação**: bearer que começa com `lcrm_` é PAT (hash no banco, não revogado, não expirado); qualquer outro vai para `requireMcpAuth` (JWT). 401 sem credencial válida (com `WWW-Authenticate` + `resource_metadata`), 403 `insufficient_scope` quando o corpo chama uma ferramenta fora do escopo. A ferramenta que o token não cobre também não aparece em `tools/list`. REST aceita só PAT.
4. **Uma operação, dois adaptadores** (`src/lib/api/ops.ts`): cada ferramenta MCP e cada rota REST chama a mesma `Op` (Zod de entrada, escopos, `run`). Serviços em `src/lib/services/*` continuam donos da regra. Escritas gravam `audit_log` com `actor = mcp:<tokenId>` (OAuth: `mcp:oauth:<clientId>`). Datas entram como ISO 8601 em texto (o JSON Schema do MCP não representa `Date`). OpenAPI sai de `z.toJSONSchema` (Zod v4 nativo) a partir da tabela de rotas, sem biblioteca extra.
5. **Fila**: `prospecting_queue.claimed_run_id` (migração 0004) faz o `queue_claim_next` repetido com o mesmo `runId` devolver o mesmo item, mesmo depois de concluído; `queue_complete` só muda item ainda `pending`, então repetir não altera nada. Claim usa `FOR UPDATE SKIP LOCKED`, ordem `sort_order`, ignora pulados e leases de 30 min ativos. `api_usage_log.run_id` já era único. Rodar a rotina duas vezes com o mesmo `runId` deixa o banco idêntico (teste de integração).
6. **Upsert**: `updated` inclui os casados que não mudaram (com `changed: []`), para a repetição ser observável sem duplicar. Nicho inexistente rejeita o lote inteiro (nada gravado). Região inválida vira `skipped: invalid_region`.
7. **Atalho: rate limit em memória** (janela fixa de 1 min por token, por instância), sem a contagem no banco que o briefing citava como reserva. Com poucas instâncias do Hobby o erro é pequeno; trocar por contador no banco se for preciso rigor. `last_used_at` é regravado no máximo 1 vez por minuto.
8. **Fila (UI)**: reordenar só com a lista sem filtros (arrastar com mouse, ou Espaço + setas); o filtro é no cliente (a fila tem centenas de linhas). "Ordem" é a `position` original (imutável); a ordem de execução é a posição na lista (`sort_order`).
9. **Não testado localmente**: o fluxo OAuth completo com o claude.ai (exige URL pública HTTPS) e uma execução real da rotina. Os metadados, o 401 com `resource_metadata` e o 401 de JWT inválido são testados; o resto está em `docs/ROUTINE.md` como passo manual.

## Fase 8: Polimento e preparação de deploy

1. **E2E isolado do banco de desenvolvimento.** `bun run e2e` e `bun run e2e:pwa` usam `<banco>_e2e` (o nome vem de `DATABASE_URL` com o sufixo `_e2e`). O comando do `webServer` roda antes `tests/e2e/setup-db.ts`, que **derruba e recria** o banco, aplica as migrations, roda `scripts/seed.ts` (com `SEED_SKIP_NICHES=1`, sem o CSV real) e insere só fixtures: 2 nichos, 2 regiões, 2 leads-base e 2 itens de fila (para painel, lista e fila não ficarem no estado vazio). O servidor recebe `DATABASE_URL`/`_UNPOOLED` do e2e por `webServer.env` (que vence o `.env.local`), `reuseExistingServer` ficou `false` (um servidor já aberto apontaria para o banco de dev) e os helpers de teste (`db.ts`, `mcp.spec.ts`) chamam `pointToE2eDatabase()`. O setup recusa nome que não termine em `_e2e`. Prova: contagem e md5 de `leads`, `prospecting_queue` e `deals` do banco de dev idênticos antes e depois das suítes completas.
2. **Score editável (`/configuracoes#score`).** Pesos, faixas (verde/amarelo), nota e avaliações mínimas e pontos por ticket. A prévia ("X leads mudam de faixa") é calculada no servidor (`previewBandChanges`: faixa do score gravado com os limiares atuais contra o score recalculado com os valores novos). **Salvar** só grava a configuração; **Recalcular** aplica a todos os leads em lotes de 500 por transação. Salvar com amarelo >= verde é recusado.
3. **Dados, Aparência e Sobre.** Dados: links de importar/exportar, a explicação de LGPD/opt-out e a lista de supressão (50 mais recentes; só `place_id` e a existência de hashes, nunca dados em texto). Aparência: tema e densidade (Confortável 44 px, Compacto 36 px, `--row-h`); o padrão é confortável abaixo de 1024 px e compacto acima, definido pelo script do `<head>` antes da pintura (como o tema), e a escolha vai para `localStorage`. A tabela de leads mede as linhas (`measureElement`), então a troca de densidade vale sem recarregar. Sobre: copyright (a versão saiu em 23/11/2026; ela fica nas tags e releases do GitHub).
4. **Paleta ⌘K / Ctrl+K com `cmdk` 1.1.1** (peer React 19 confirmado na documentação). Só no desktop (>= 1024 px; o gatilho da barra lateral também respeita isso). Busca de leads com o mesmo `listLeads` da tela de leads (nome por trigram, telefone, bairro; mínimo 2 caracteres, 8 resultados, incluindo "Não contatar" com a marca) e ações rápidas (Novo lead, Lembretes de hoje, Funil, Fila, Leads). `shouldFilter={false}`: quem filtra é o servidor e a lista de ações.
5. **Estados.** Todas as rotas com lista têm `loading.tsx` (skeleton), estado vazio com ação principal e `error.tsx` com "Tentar novamente" (componente único `RouteError`). A Fila ganhou o vazio ("Conectar a rotina" ou "Limpar filtros").
6. **Atalhos assumidos.** O recálculo de 500 em 500 mantém uma transação por lote (um lote com erro não desfaz os anteriores; repetir é seguro). A prévia lê todos os leads (suficiente para milhares; trocar por agregação SQL se passar de dezenas de milhares).
7. **Testes instáveis: causa raiz, sem `retries`.** (a) Funil: um `router.refresh()` com dados anteriores ao movimento refazia o quadro por cima do cartão que o usuário acabara de mover, e um cartão que outro teste removeu do banco ficava no estado local e quebrava o `DealCard`; agora o quadro ignora o refresh enquanto há movimento em andamento (`saving`) e só renderiza ids que existem nos dados. (b) Fila, Leads e smoke mobile: o HTML do servidor aparece antes da hidratação e o clique/edição nesse intervalo se perde; os testes repetem a ação (`expect(...).toPass()`) até o efeito acontecer. (c) `mcp.spec`: o `afterAll` fechava o pool compartilhado entre os dois projetos do mesmo worker. (d) Paleta: com o drawer de lead aberto (`<dialog>` modal, que torna o resto inerte) o campo da paleta não recebia digitação e o Enter fechava o drawer; a paleta agora não abre sobre um `<dialog>` aberto. (e) Tabela de leads: `estimateSize` dependia de `document` e divergia entre servidor e cliente (hidratação); agora é fixo e `measureElement` corrige.

## Estrutura do repositório

1. **Código-fonte em `src/` — pedido do Júlio, sem mudança de comportamento.** `app/`, `components/`, `lib/`, `proxy.ts` e `instrumentation.ts` moveram para `src/` (o Next 16 exige `proxy.ts` e `instrumentation.ts` ao lado de `src/app`). Ficam na raiz: `public/`, `drizzle/`, `scripts/`, `tests/`, `docs/`, `.data/` e os arquivos de configuração. O alias `@/*` aponta para `./src/*` (`tsconfig.json` e `vitest.config.ts`); ajustados também `swSrc` do Serwist (`src/app/sw.ts`, saída continua `/serwist/sw.js`), `tsconfig.sw.json`, `drizzle.config.ts` (schema) e `components.json` (css). Os caminhos nos textos acima são os atuais; as decisões antigas citam `app/`, `lib/` e `components/` com o prefixo `src/` aplicado.

## Migração para Bun (21/11/2026)

Pedido do Júlio: usar Bun, como no repo `lacus.solutions`. Sem mudança de comportamento do app.

1. **Gerenciador e lockfile**: `packageManager: bun@1.4.4`, `bun.lock` no lugar de `pnpm-lock.yaml`, `pnpm-workspace.yaml` removido. Como o `bun.lock` foi gerado do zero, as faixas `^` foram resolvidas de novo (algumas versões menores podem diferir das do lockfile antigo); typecheck, lint e testes foram rodados depois.
2. **Comandos**: sempre `bun run <script>` (`bun test` e `bun build` são comandos próprios do Bun, não os scripts do projeto). `pnpm dlx` virou `bunx`.
3. **Scripts TypeScript** (`db:seed`, `db:rollback`, `db:import`, `icons`, `tests/e2e/setup-db.ts`) rodam direto no Bun; a dependência `tsx` foi removida.
4. **Next, Vitest, Playwright e Drizzle Kit continuam em Node** (os binários têm shebang `node`; o Bun só instala e orquestra). Nenhum `--bun` foi usado.
5. **Scripts de ciclo de vida**: o Bun não roda postinstall de dependências fora de `trustedDependencies`. Só `@swc/core` foi bloqueado, igual ao antigo `allowBuilds: false`; `esbuild` e `sharp` funcionam.
6. **Perdido na troca**: o `minimumReleaseAge` do pnpm 12 (atraso para pacotes recém-publicados). O Bun tem equivalente em `bunfig.toml`, mas não foi configurado; avaliar se quiser a proteção de volta.
7. **Husky e CI**: hooks usam `bunx lint-staged`, `bunx commitlint` e `bun run check`; o CI usa `oven-sh/setup-bun` (1.4.4) mais `setup-node` 24 e `bun install --frozen-lockfile` (superseded 03/12/2026: o CI lê o `.nvmrc`, agora 26, see "Node 26 and semantic-release 26").
8. **Vercel**: detecta o `bun.lock` e instala com `bun install`; o build do Next continua em Node 24 (superseded 03/12/2026: Node 26, see "Node 26 and semantic-release 26").

## Configurações espelhadas do juliolmuller.com (23/11/2026)

Pedido do Júlio: usar no CRM as mesmas configurações de repositório, Git flow, lint e hooks do repo `juliolmuller.com`.

1. **Lint**: ESLint 10 com `eslint-config-any@next` (3.0 beta, config `next`), que já traz Prettier, typescript-eslint, React, import, a11y e Markdown. Saíram `eslint-config-next`, `@next/eslint-plugin-next`, `typescript-eslint`, `eslint-config-prettier`, `prettier` e `prettier.config.mjs`. `bun run lint` não aceita avisos (`--max-warnings=0`). TypeScript foi para `~6.0.3` (o `eslint-config-any` aceita `<6.1`).
2. **Retorno explícito**: a regra `explicit-function-return-type` vale em todo o código, exceto `src/lib/services`, `src/lib/db`, `src/lib/auth` e `tests`, onde o tipo vem da inferência do Drizzle e do Better Auth; escrevê-lo à mão copiaria o schema. A adoção reformatou o código e trouxe tipos de retorno, `===` no lugar de `== null`, `public` nos construtores e renomes de refs (`…Ref`) e ids (`…Id`), sem mudar comportamento.
3. **Commits e hooks**: commitlint só com `@commitlint/config-conventional` (sai o tipo `ai` do D6), lint-staged no `package.json` só para JS/TS (`eslint --max-warnings=0 --fix`), `pre-push` roda `bun run typecheck`.
4. **Git flow**: `main` é produção e `next` é a branch de integração. CI (`ci.yml`) roda em push para `main` e `next`, mais um job de `bun audit`. Dependabot abre PRs semanais agrupados contra `next`. `release.yml` roda o semantic-release em `main` (`.releaserc`): tag e release no GitHub. Como no `podcastr`, o `package.json` fica com `"version": "auto"` e o release não commita nada; a versão vive só nas tags.
5. **Claude no GitHub**: `claude-issue.yml` (label `@claude` ou `@claude:next` numa issue: planeja, pergunta se precisar, implementa e abre o PR), `claude-review.yml` (revisa PRs do dono ou do `claude[bot]` com a label `@claude`), `claude-unblock.yml` (libera issues bloqueadas por dependências) e `pr-author-assign.yml`. Textos para o dono em português (amended 25/11/2026: the issue and implementation agents now write in English, and the flow gained phases and a separate publish job; see "Claude issue: phases and split publishing"). As verificações do implementer são `lint`, `typecheck`, `test` e `test:int`, com Postgres no job. Precisa do segredo `CLAUDE_CODE_OAUTH_TOKEN` e do app Claude no repositório.
6. **Repositório**: `CODEOWNERS`, `.gitattributes` (LF, com `*.csv -text` para os fixtures com CRLF ficarem byte a byte), `.nvmrc` (24) (superseded 03/12/2026: 26, see "Node 26 and semantic-release 26"), `AGENTS.md` como guia dos agentes e `CLAUDE.md` apontando para ele.

## Diagnóstico de leads pelo MCP (23/11/2026)

Contexto: o Júlio diagnostica os leads de maior prioridade numa skill do claude.ai que lia a planilha Top leads e guardava os resultados em arquivos do projeto. Com o CRM, a fonte e o destino passam a ser o próprio CRM.

1. **`crm_save_diagnosis`** (nova ferramenta, 21 no total em `/api/mcp`): numa transação, grava os campos do diagnóstico, registra o texto como nota interna ("Diagnóstico do lead") e, com `advance` (padrão `true`), move a negociação aberta de "A diagnosticar" para "A abordar". A sincronia D3 leva o status do lead para `to_contact`. Se não há negociação aberta ou ela já passou dessa etapa, só grava e devolve o motivo em `dealMoved`. _(Substituído em 30/11/2026 por "Contrato explícito de efeitos no MCP e na REST": `advance` e `sync_lead_status` agora valem `false` por padrão.)_
2. **`crm_update_lead`** passou a aceitar os campos do diagnóstico (site, redes, e-mail, decisor, WhatsApp, anúncios, resposta do dono, queixas, concorrência).
3. **Busca**: `crm_search_leads` ganhou `hasPriority`, `hasSessionUrl` e `sort: "priority"`, e devolve `sessionUrl`. "O próximo lead" é `status: ["new"]` + `hasPriority` + `sort: "priority"`: quem já foi diagnosticado sai sozinho porque o status avança.
4. **Link da sessão** editável no painel da negociação.
5. **Consequência**: a nota do diagnóstico entra nas 20 últimas interações de `crm_get_lead`, e o texto da ferramenta é truncado em 8.000 caracteres. Por isso a skill limita o diagnóstico a ~5.000 caracteres e deixa o detalhe bruto na sessão.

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

## Seletor de tema fora da barra lateral (25/11/2026)

Contexto: no rodapé da barra lateral o seletor de tema transbordava sobre o conteúdo. Além disso, é uma preferência que não precisa estar sempre visível, e era o único ouvinte de `prefers-color-scheme` montado em todas as páginas do desktop.

Decisão: remover o `ThemeSelector` da barra lateral, mantendo-o em Configurações > Aparência e em Mais. O ouvinte do sistema operacional passa para o `THEME_SCRIPT` do `<head>`, que relê `localStorage` a cada mudança e só aplica o tema quando a escolha é "Sistema".

Consequência: "Sistema" acompanha o sistema operacional em todas as páginas, no desktop e no celular, com ou sem o seletor montado. O ouvinte próprio do `ThemeSelector` fica redundante, mas permanece, então o componente não muda.

## Enums e cabeçalhos do CSV em inglês (26/11/2026)

Contexto: a [issue #8](https://github.com/juliolmuller/lacus-crm/issues/8) leva o código e a documentação para o inglês e mantém a interface em pt-BR. Este é o primeiro recorte: os dados que cruzam fronteiras (banco, MCP, REST e CSV). Rotas, comentários e os demais docs ficam para os próximos PRs.

1. **Enums de nicho**: `niche_ticket` e `niche_openness` passam de `alto|medio|baixo` e `alta|media|baixa` para `high|medium|low`. A migration `0005_english_enum_values` usa `ALTER TYPE … RENAME VALUE` (o tipo não é recriado) e também renomeia as chaves de `settings.score_thresholds.ticketPoints`. O rollback faz o caminho inverso, dados incluídos. Os rótulos da interface continuam "Alto", "Médio" e "Baixo".
2. **CSV de leads**: a exportação escreve os 39 cabeçalhos em inglês. A importação aceita os cabeçalhos em inglês e os antigos em pt-BR, sem distinguir acento nem caixa, e o campo "Ticket do nicho" aceita `Alto/Médio/Baixo` e `high/medium/low`. As células seguem em pt-BR (Sim/Não, datas `dd/mm/aaaa`, rótulos de status), porque são dados e não cabeçalhos.
3. **Chave interna da linha**: `Column.label` (o cabeçalho pt-BR) continua sendo o rótulo do formulário e a chave dos objetos de linha; `Column.header` (inglês) só existe no arquivo. Trocar a chave interna obrigaria a mexer em textos da interface, que pertencem à issue #9.
4. **Planilha de nichos** (`.data/nichos.csv`): mantém cabeçalhos e valores em pt-BR, por ser dado de origem. `parseNichesCsv` converte para os valores do enum.

Consequência: `niches_list` e o `niche` de `queue_claim_next` (e a REST equivalente) passam a devolver `high/medium/low`; rotinas do claude.ai que comparem esses campos com os valores antigos precisam ser atualizadas. O cache offline do service worker não guarda ticket nem abertura, então não há valor antigo para tratar ali. Como a migration renomeia valores em uso e o código antigo não entende os novos (nem o novo, os antigos), aplique-a no Neon (`bun run db:migrate`) logo antes de promover o deploy; o rollback é `bun run db:rollback 1`.

## Configurações inválidas no banco e o período do painel (26/11/2026)

Contexto: na [issue #12](https://github.com/juliolmuller/lacus-crm/issues/12) o `crm_dashboard_summary` devolvia `validation_error: Entrada inválida`. Esse texto só sai do nosso `catch` (`toApiError` com `ZodError`), então o erro veio de dentro de `getDashboard`, onde os únicos `parse` são as leituras de `settings` (`score_thresholds`, `places_daily_budget`). A causa provável é a migration `0005` não aplicada no Neon: `ticketPoints` ainda com `alto/medio/baixo` não passa no schema novo. Não foi reproduzido em produção.

1. **Configuração inválida no banco é erro do servidor**: `parseSetting` lança `SettingError` (chave e issues do Zod) e `toApiError` a transforma em `internal_error: Configuração inválida no banco: <chave>. Confira se as migrations foram aplicadas.`, registrando chave e issues (nunca o valor). `saveSetting` continua com `.parse`, porque entrada inválida do usuário segue sendo `validation_error`. Não há tolerância às chaves antigas: aceitá-las esconderia um banco sem migrar, cujos enums de nicho também continuariam em português.
2. **`period` aceita também `"7"`, `"30"`, `"90"`**: o schema fica sem `transform` (o JSON Schema publicado continua representável) e `run` normaliza para número. O padrão segue 30. É endurecimento para clientes que serializam números como texto, não a causa do bug.

Consequência: a [issue #11](https://github.com/juliolmuller/lacus-crm/issues/11) (`crm_update_lead` e `crm_save_diagnosis` leem `score_thresholds`) provavelmente tem a mesma causa; a mudança do formato de erro do MCP continua nela. Se o banco de produção estiver sem a `0005`, só aplicá-la corrige a ferramenta.

## Erros do MCP: detalhes de validação e `patch` vazio (26/11/2026)

Contexto: a [issue #11](https://github.com/juliolmuller/lacus-crm/issues/11) relatou `validation_error: Entrada inválida` em toda chamada de `crm_update_lead` e `crm_save_diagnosis`, sem caminho de campo. A causa provável é a mesma da seção anterior (`score_thresholds` no formato antigo, agora `internal_error`); esta seção trata do que dificultou o diagnóstico: o erro não dizia qual campo ou chave falhou.

1. **Erros de ferramenta do MCP levam os detalhes.** Em `validation_error`, o texto é `validation_error: Entrada inválida` seguido das issues em JSON (`[{path, code, message}]`, `path` com pontos, raiz `''`) e o mesmo vai em `structuredContent.error`. Outros códigos não levam `details`. A REST passa a devolver `details` nessa forma compacta (antes eram as issues cruas do Zod).
2. **`patch` vazio em `crm_update_lead` é no-op**: devolve o lead atual, sem gravar e sem linha de auditoria (`not_found` se o id não existe). Em `crm_save_diagnosis`, `patch` vazio é normal (só o texto do diagnóstico).
3. **Sem coerção de `patch` vindo como texto JSON.** `z.preprocess` apagaria os campos do JSON Schema publicado; os testes pelo transporte real mostram que `patch` tipado funciona e que o texto é recusado.

Consequência: quem usa o MCP vê o campo recusado; configuração desatualizada aparece como `internal_error` citando a chave e indicando rodar as migrations. Migrations devem ser aplicadas antes (ou logo depois) do deploy que depende delas (`docs/DEPLOY.md`).

## Corpo das interações pelo MCP e pela REST (26/11/2026)

Contexto: a [issue #13](https://github.com/juliolmuller/lacus-crm/issues/13). `crm_log_interaction` e `POST /api/v1/leads/:id/interactions` não declaravam `body`, e o zod o descartava em silêncio; textos longos acabavam em `summary`.

Decisão: `body` opcional na operação compartilhada (`logInteractionOp`), com no máximo 5000 caracteres, o mesmo limite dos formulários da interface (e abaixo do corte de 8.000 caracteres do texto do MCP). O valor passa por `trim` e vazio vira `null`. `summary` é o título curto (recomendado até ~120 caracteres, sem validação nova).

Consequência: uma única mudança cobre MCP e REST, e o OpenAPI mostra `maxLength: 5000`. `crm_get_lead` já devolvia `body`. Acima do limite, a resposta é `validation_error` (422 na REST); quem enviava `body` antes via o campo ignorado e agora o vê salvo. Vários `body` longos ainda podem estourar o corte do texto de `crm_get_lead`; o `structuredContent` segue completo.

## Migrations automáticas no deploy de produção (27/11/2026)

Contexto: na [issue #17](https://github.com/juliolmuller/lacus-crm/issues/17) o código com a migration `0005` foi ao ar sem a migration no Neon (causa provável das falhas das issues #11 e #12). O build da Vercel só roda `next build`, e a migration era um passo manual que nada lembrava. Front e back compartilham o mesmo schema, então o código não pode ficar à frente do banco, nem em produção nem no desenvolvimento local.

1. **Mecanismo: migrar dentro do build da Vercel, versionado no repositório.** `vercel.json` define `"buildCommand": "bun run vercel-build"`, e o script é `next build && bun scripts/migrate.ts --deploy`. A migration roda **depois** do `next build`: um build quebrado nunca toca o banco. Ainda roda antes de a Vercel promover o deploy, então uma migration que falha (saída diferente de 0) falha o deploy e nada é promovido. Nada em `src/app` pré-renderiza dados do banco no build (só as rotas do serwist e do manifest são estáticas, e nenhuma lê o banco), então migrar depois do build é seguro. Alternativas rejeitadas: (a) job do GitHub Actions em `main`, que roda em paralelo ao deploy da Vercel e exigiria bloqueio de deployment; (b) apenas um guard que falha, que ainda deixaria um passo manual a cada deploy; (c) migrar em runtime no `instrumentation`, em que as cold starts correm umas contra as outras e a migration só ocorre com o código já no ar.
2. **Só produção migra.** O script usa `resolveDeployAction`, uma função pura: com `VERCEL_ENV` diferente de `production` (preview, development, vazio) imprime a linha de pulo e sai com 0 **sem abrir conexão**, porque Preview e Production compartilham o mesmo banco do Neon (`docs/DEPLOY.md`). Em produção, `DATABASE_URL_UNPOOLED` é obrigatória: sem ela o build falha com mensagem clara, já que o pooler (PgBouncer) quebra advisory locks de sessão.
3. **Concorrência.** Um `pg_try_advisory_lock` de sessão numa única conexão, repetido a cada 1 s até 120 s (`MIGRATIONS_LOCK_TIMEOUT_MS`). Estourou o tempo: `Outra migração está em andamento (lock ocupado)` e o build falha. O segundo deploy, ao obter o lock, vê o banco em dia.
4. **Um único migrator.** `db:migrate` deixa de ser `drizzle-kit migrate` e passa a `bun scripts/migrate.ts`, que usa `migrate()` do `drizzle-orm/node-postgres/migrator` (mesma tabela `drizzle.__drizzle_migrations`, mesmo `created_at`, então `db:rollback` e a CI seguem iguais) dentro do mesmo lock. O `.env.local` é lido sem sobrescrever variáveis já definidas, e a URL segue a precedência de `drizzle.config.ts` (`DATABASE_URL_UNPOOLED || DATABASE_URL`). O `drizzle-kit generate` continua gerando as migrations.
5. **Migrations manuais.** Uma migration com a linha `-- lacus:manual`, ou na lista fixa `LEGACY_MANUAL_MIGRATIONS` (hoje só a `0005_english_enum_values`, que reescreve dados e é incompatível com o código anterior; migrations existentes não se editam), nunca é aplicada por `--deploy`. Se houver alguma pendente, o build falha **antes de aplicar qualquer coisa**, com as tags e os passos (backup no Neon, `bun run db:migrate` na máquina do dono, redeploy). O `db:migrate` local ignora o marcador: rodar à mão é o passo explícito. Regra para quem escreve migrations (em `AGENTS.md`): compatível com o código em produção (expandir/contrair); se não der, ou se reescreve/apaga dados, leva `-- lacus:manual`.
6. **Pulo de emergência.** `SKIP_DB_MIGRATIONS=1` em Production e redeploy: o build avisa em voz alta (`ATENÇÃO: migrations puladas por SKIP_DB_MIGRATIONS`) e sai com 0. É preciso remover a variável depois.
7. **Uma só definição de "atrasado".** `src/lib/db/migrations.ts` (sem `server-only`, sem imports `@/`) alimenta `db:status`, o aviso do desenvolvimento e o deploy. Pendente segue o drizzle: entradas do journal com `when` maior que o maior `created_at` aplicado (tabela ou schema ausentes: tudo pendente). `ahead` (o banco tem `created_at` que o journal não conhece, por exemplo num branch mais antigo) só avisa, nunca falha. `checkMigrationStatus` nunca lança e nunca inclui URL ou credenciais no motivo.
8. **Aviso no desenvolvimento em `src/instrumentation.ts`**, com `NEXT_RUNTIME === 'nodejs' && NODE_ENV === 'development'`. A doc do Next 16 diz que `register` roda **uma vez**, na subida do servidor, o que cobre `bun run dev` e `bunx next dev` (Playwright) sem um `predev` duplicado. A checagem é disparada e esquecida (`void … .catch(() => {})`) com timeout de conexão de 2 s: não bloqueia a subida, não migra e nunca roda em produção. Por isso não houve necessidade do plano B (encadear um `db:status` no script `dev`). Silêncio com o banco em dia; banco inacessível vira dica, não erro.

Consequências:

- Há uma janela breve em que o código antigo atende contra o schema novo (a migration roda antes da promoção). Daí a regra de expandir/contrair; o que não cabe nela vai para `-- lacus:manual`.
- Todas as pendentes entram numa transação única (comportamento do migrator do drizzle): falhou uma, nenhuma foi aplicada. O custo é que instruções que não rodam em transação (`CREATE INDEX CONCURRENTLY`) não são suportadas por este fluxo: o `-- lacus:manual` só tira a migration do deploy, e o `db:migrate` à mão usa o mesmo migrator, também em transação. Não há procedimento documentado para elas: se um dia for preciso, o caso é tratado fora das migrations, com backup, e a decisão é registrada aqui.
- Como a migration roda por último, um build que falha por outro motivo nunca deixa o banco migrado sem o código correspondente. O inverso (migrou, mas a promoção falhou depois) deixa o banco à frente do código antigo, o que a regra de compatibilidade cobre.
- Previews nunca migram; só passam a ter schema próprio quando houver um branch do Neon por preview (fora de escopo).
- O lock exige a URL direta (unpooled) e a variável precisa estar exposta ao build em Production. O Neon por TCP depende de `sslmode=require` na URL, como já era no `drizzle-kit migrate`.
- Aplicar a `0005` no banco de produção continua sendo um passo manual do dono. Se ainda estiver pendente, o primeiro build de Production depois do merge falha com a mensagem de migration manual; é intencional.
- Não foi possível exercitar o build real da Vercel (Preview ou Production) a partir do ambiente do agente; o que foi verificado está no PR.

## Modo TLS explícito nas conexões pg (28/11/2026)

Contexto: o primeiro deploy depois do PR #21 imprimiu, no passo de migrations, o `SECURITY WARNING` do `pg`: `prefer`, `require` e `verify-ca` são aliases de `verify-full` no `pg@8`, e o `pg@9` passa a tratá-los com a semântica da libpq (criptografa, mas não verifica o certificado). A URL vem da integração do Neon, que não deve ser editada à mão.

Decisão: `withExplicitSslMode` (`src/lib/db/connection.ts`) troca `prefer`/`require`/`verify-ca` por `verify-full` na string de conexão de todo `pg`/`NeonPool` do app e dos scripts (`migrations.ts`, `rollback.ts`, `db/index.ts`, `drizzle.config.ts`). A troca é textual, só na query string, sem parse da URL. As variáveis de ambiente ficam intactas; `uselibpqcompat=true` foi rejeitado como solução (enfraquece a verificação), mas uma URL que já o traz fica intacta, por ser uma escolha explícita. Sem `sslmode` na URL, o SSL não é forçado (Postgres local segue como está).

Consequências:

- Mesmo TLS de hoje, sem o aviso, e o upgrade para o `pg@9` não enfraquece a verificação.
- Um Postgres com certificado autoassinado e `sslmode=require` falha, como já falhava no `pg@8`; para aceitá-lo, use `sslmode=no-verify` de forma explícita.
- Só dá para confirmar o fim do aviso no log do primeiro build de Production depois do merge (Preview não migra).

## Origem do lead (28/11/2026)

Contexto: a [issue #20](https://github.com/juliolmuller/lacus-crm/issues/20) pede uma origem restrita para cada lead (de onde veio o contato), para a análise futura. Já existia `leads.data_source`, texto livre e técnico (`google_places`, `import_sheet`, `manual`, `mcp`), gravado pelo código e mostrado como "Origem"/"Origem dos dados". Um segundo campo com o mesmo nome confundiria. Além disso, a atividade recente do painel filtrava `data_source = 'mcp'`, valor que a rotina nunca grava (`crm_upsert_leads` escrevia `google_places`), então o item nunca aparecia em produção.

1. **Substituir `data_source`, com expand/contract.** A nova coluna `leads.origin` (enum `lead_origin`) é a única origem que o código lê ou grava, e o campo some do schema Drizzle. A coluna física `data_source` **continua no banco** nesta mudança: o código antigo segue funcionando entre a migration e a promoção (ele ainda grava `data_source`, e `origin` fica com o padrão), e a migration `0006_lead_origin` só adiciona e preenche, então é automática (sem `-- lacus:manual`). A procedência técnica continua registrada onde já vivia: `audit_log` (ator `mcp:<id>`, ação `upsert_create`) e `source_sheet`. **Pendente (migration de contração, issue de acompanhamento):** `UPDATE leads SET origin = 'prospecting_automatic' WHERE origin = 'unknown' AND data_source = 'google_places'`, para pegar os leads que o código antigo criou na janela, e depois `DROP COLUMN data_source`. Como apaga dados, leva `-- lacus:manual` e nasce com `drizzle-kit generate --custom`. O snapshot do Drizzle já não lista `data_source`, de propósito.
2. **Enum do Postgres, não tabela de referência.** Igual a `contact_status` e `website_status`: tipado de ponta a ponta, zod e OpenAPI vêm de graça e os rótulos ficam no código, onde a i18n (#9) os traduz. O custo é que uma opção nova exige migration. Tabela editável nas Configurações evitaria isso, mas pede tela de gestão e rótulos traduzidos em dado.
3. **Chaves e rótulos** (única fonte: `src/lib/leads/labels.ts`, `originLabel`): `prospecting_automatic` Prospecção (automática), `prospecting_manual` Prospecção (manual), `referral` Indicação de outros clientes, `getninjas` GetNinjas, `website` Site, `instagram` Instagram, `other` Outro, `unknown` Não informada. A coluna é `NOT NULL DEFAULT 'unknown'`: um valor no lugar de NULL, para filtro, exportação e análise nunca tratarem nulo.
4. **Mapeamento legado na migration:** `google_places` e `mcp` viram `prospecting_automatic`; `manual`, `import_sheet`, `import_csv` e NULL viram `unknown`, porque não têm sentido de negócio. O dono reclassifica depois (os 53 leads importados das planilhas ficam como "Não informada"). O backfill desliga `trg_leads_updated_at` só durante o `UPDATE`, na mesma transação, para não reescrever `updated_at` (a lista ordena por ele).
5. **Quem define a origem:** `crm_upsert_leads` aceita `origin` opcional (padrão `prospecting_automatic`) **só na inserção**; lead existente mantém a sua, coerente com "só campos de máquina em lead existente". O diálogo "Novo lead" exige a Origem (padrão "Prospecção (manual)"). A importação pede a "Origem dos leads novos" do lote (padrão "Não informada") e aceita a coluna opcional `Origin`/`Origem` por linha (chave ou rótulo pt-BR, sem acento nem caixa; valor preenchido vence o lote e atualiza existentes; vazio é ignorado; desconhecido é erro da linha). `scripts/import-data.ts` usa `unknown`. A aba Dados do detalhe edita a origem pelo mesmo `updateLeadAction` (edições pela interface não geram auditoria, hoje). `crm_update_lead` e `crm_save_diagnosis` aceitam `origin` no `patch`.
6. **Filtro:** o parâmetro de URL `source` virou `origin` (`parseAsStringLiteral(leadOrigins)`, valor único), com as opções vindas dos rótulos e não de `selectDistinct`. Views salvas com `source=` perdem esse filtro (o nuqs ignora chaves desconhecidas), o que é aceitável: os valores antigos já não existem. `crm_search_leads` ganhou `origin`. Sem índice: tabela pequena e coluna de baixa cardinalidade; rever quando os widgets de análise chegarem.
7. **Painel:** o item "lead criado pelo MCP" consulta `origin = 'prospecting_automatic'`. Como o dono também pode escolher essa origem à mão, o texto passou a "Lead da prospecção automática: <lead>" e o `kind` interno virou `auto_lead`.
8. **Exportação:** o CSV ganhou a 40ª coluna, `Origin`, com o rótulo pt-BR (inclusive "Não informada"), para reimportar sem perda. Exportações antigas, sem a coluna, continuam importando.
9. **Rollback sem perda.** O `down` trava `leads` (`SHARE ROW EXCLUSIVE`, dentro da transação do `db:rollback`) para nenhuma escrita se perder entre a cópia e o `DROP COLUMN`, e devolve a origem a `data_source`: automática vira `google_places` (o que o código anterior grava) e as demais viram a própria chave do enum; `unknown` não grava nada. A `0006` reconhece essas chaves ao reaplicar, então rollback + reaplicação preserva a origem de todos os leads, inclusive dos criados depois da promoção e dos que o dono reclassificou. Como no backfill, `updated_at` não é tocado. Custo: depois de um rollback, `data_source` de leads reclassificados deixa de guardar a procedência técnica antiga (`import_sheet`, por exemplo), trocada pela classificação explícita do dono. Limite conhecido: `unknown` ("Não informada") significa "ainda não definida", e é isso que deixa o reparo da contração (item 1) e a reaplicação da `0006` tratarem `data_source = 'google_places'` com `origin = 'unknown'` como automático. Um lead legado `google_places` que o dono voltar de propósito para "Não informada" não se distingue de um criado pelo código antigo na janela de transição, então volta como "Prospecção (automática)"; quem quiser outra classificação deve escolher "Outro".

### Como adicionar uma origem nova

1. Inclua a chave em `originLabel` (`src/lib/leads/labels.ts`, com o rótulo pt-BR) e em `leadOrigin` (`src/lib/db/schema/enums.ts`); um teste unitário garante que as duas listas são iguais.
2. Rode `bun run db:generate`. O resultado é `ALTER TYPE "lead_origin" ADD VALUE '<chave>'`, compatível com o código em produção e, portanto, automático.
3. Escreva à mão o rollback em `drizzle/down/`. O Postgres não remove valor de enum, então a recriação do tipo é: renomear o tipo antigo, criar o tipo sem o valor, `UPDATE` das linhas que usam o valor para `'other'`, `ALTER COLUMN origin TYPE lead_origin USING origin::text::lead_origin` (soltando e recolocando o `DEFAULT` em volta) e `DROP TYPE` do antigo.
4. O `ADD VALUE` não pode ser usado na mesma transação que o cria: a migration não deve usar o valor novo (inclusive em `UPDATE`).

Consequências: uma única "Origem" na interface e nos dados, pronta para a análise futura (widgets por origem, fora desta mudança); a chave `data_source` morre numa migration manual posterior; leads que o código antigo criar entre a migration e a promoção ficam como "Não informada" até essa contração os corrigir; rotinas e scripts que filtravam por `data_source` precisam usar `origin`.

## Vercel Web Analytics (28/11/2026)

Contexto: a issue [#19](https://github.com/juliolmuller/lacus-crm/issues/19) pede métricas simples e anônimas de visitas com `@vercel/analytics` (2.0.1, caret como os demais `@vercel/*`; os `peerDependencies` aceitam `next >= 13` e `react ^18 || ^19`, então o Next 16.4.6 e o React 19.3 são suportados). O app é privado, de usuário único, e muitas URLs autenticadas carregam dados (`/leads/[id]`, filtros do `nuqs` na query string); por padrão o Web Analytics registra a URL da página.

Decisão:

1. **Escopo: só páginas públicas.** Só visitas a exatamente `/login`, `/sobre`, `/privacidade` e `/termos` são enviadas (`TRACKED_PATHS` em `src/lib/analytics/before-send.ts`). Todo o resto é descartado (`beforeSend` devolve `null`): o grupo `(app)` inteiro, incluindo `/leads/[id]`, além de `/consent`, `/~offline`, `/design-system` e qualquer caminho desconhecido. É uma allowlist que falha fechada, então o id de um lead nunca sai. Alternativa rejeitada: rastrear rotas autenticadas com segmentos dinâmicos mascarados; é mais complexa e arriscada, e num app de usuário único os números de uso pouco acrescentam. Fica como caminho futuro se o dono quiser números do app todo.
2. **Redação.** A URL é reescrita para `origem + caminho`, o que remove a query string (`?next=`, `?error=`, estado do `nuqs`) e o hash; a barra final é normalizada antes de comparar com a allowlist. Eventos que não são `pageview` (`track()` customizado, fora de escopo) e URLs que não dá para interpretar são descartados.
3. **Ambientes: só Production.** `<Analytics />` só é renderizado com `VERCEL_ENV === 'production'` (`analyticsEnabled`, no layout raiz, que já é dinâmico por causa de `headers()`). O Preview usa o mesmo banco da produção e só o dono o acessa; o tráfego dele só poluiria as métricas. Dev local, Vitest e Playwright (`next dev` e o `next start` do `e2e:pwa`) não têm `VERCEL_ENV`: nada é enviado, sem ruído do modo debug e sem 404 em `/_vercel/insights/script.js` fora da Vercel.
4. **CSP inalterado.** O componente injeta `/_vercel/insights/script.js` em runtime a partir de um chunk do Next com nonce, o que o `'strict-dynamic'` aceita; os beacons vão para `/_vercel/insights/*` no mesmo origin, coberto por `connect-src 'self'`. Se a checagem manual em produção mostrar violação, corrige-se só o que ela apontar e registra-se aqui. Nada foi afrouxado de forma especulativa.
5. **O matcher do proxy ignora `/_vercel/`.** A Vercel serve `/_vercel/insights/*` na plataforma, mas, se o proxy chegasse a rodar nesses caminhos, um beacon vindo de `/login` (sem cookie de sessão) seria redirecionado para `/login`. É roteamento defensivo, não mudança de CSP.
6. **Service worker.** `/^\/_vercel(\/|$)/` entra em `NEVER` (`src/lib/pwa/cache-rules.ts`, com teste). Hoje o script não seria cacheado de qualquer forma (o único cache de runtime é o snapshot e as navegações são `NetworkOnly`) e os beacons são POST, já cobertos por `neverCache`; a regra evita que um cache futuro capture esses caminhos. Offline, os beacons falham e o componente engole o erro, sem efeito no app.
7. **Política de privacidade.** A página pública `/privacidade` passou a citar o Vercel Web Analytics e a descrever o que a Vercel documenta: sem cookies, código temporário do visitante renovado a cada dia, endereço da página pública sem parâmetros, data e hora, referrer, país/região/cidade aproximados, dispositivo, sistema operacional e navegador. A data de atualização da política ganhou constante própria (`PRIVACY_UPDATED_AT`, 28/11/2026), para `/termos` e `/sobre` não mostrarem uma data que não é delas.

Consequências:

- Não há números de uso das telas autenticadas.
- O Preview não aparece no painel de Analytics.
- O `@vercel/analytics` lê o caminho do script e do beacon de `NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH`/`..._CLIENT_CONFIG` quando a Vercel os injeta; o padrão é `/_vercel/insights/*`, que é o que a exclusão do proxy e a regra `NEVER` do service worker cobrem. Se um deploy usar outro caminho, confira no smoke os caminhos reais e ajuste essas duas regras. A checagem manual só é possível em Production, depois que o dono habilitar o Analytics no projeto (`docs/DEPLOY.md`, passos 1 e 8); o agente não conseguiu verificar o comportamento numa implantação real (carga do script, payload do beacon, CSP na Vercel, painel).
- Para ampliar o escopo, mude `TRACKED_PATHS` e a política de privacidade juntas.
- `document.referrer` fica fora do `beforeSend`: o script coleta o referrer por conta própria, e com `strict-origin-when-cross-origin` uma carga completa de página pública vinda de uma tela interna (por exemplo, o redirect de sessão expirada) levaria `/leads/<id>?q=…` como referrer. Por isso o `Referrer-Policy` do app passou a `strict-origin` (`next.config.ts`): o referrer é só a origem, mesmo em navegações do mesmo site. Nada no app lê o `Referer`; o Better Auth e as Server Actions checam `Origin`. Um teste e2e cobre o caso (`smoke.spec.ts`).
- Reverter é desfazer o commit ou desligar o Analytics no painel; nada visível ao usuário depende dele. Se a cota do plano Hobby estourar, os eventos simplesmente deixam de ser registrados.

## Atalho da sessão do Claude no cartão do funil (30/11/2026)

Contexto: a issue [#26](https://github.com/juliolmuller/lacus-crm/issues/26) pede um botão no rodapé do cartão do funil que abra a sessão do Claude do lead (`leads.session_url`). O lucide não tem ícones de marca.

Decisão:

1. **`BoardCard.sessionUrl`** guarda o valor bruto; o `safeUrl` sanitiza na renderização, como nos outros links. Sem migration, MCP ou REST novos.
2. **`ClaudeIcon`** (`src/components/ui/claude-icon.tsx`) é um SVG inline com o caminho oficial do símbolo no Simple Icons (CC0), sem dependência nova. Ele também substitui o `Sparkles` do link da sessão no detalhe do funil (`session-link.tsx`) e nas ações rápidas do lead, para o mesmo link ter o mesmo ícone em todo o app.
3. **Alvo de 44 px com ícone de 32 px.** O atalho usa o mesmo `ICON_CONTROL` do WhatsApp e do menu "Mover para…" (`deal-card.tsx`): 32 px visuais e área de toque de 44 px por um pseudo-elemento (`before:-inset-1.5`), sem aumentar o cartão. Os botões ficam a 4 px de distância, então as áreas de toque se sobrepõem um pouco na divisa.
4. Aparece em todo cartão com link válido, inclusive Ganho e Perdido, fora do corpo arrastável.

Consequências: clicar no atalho não abre o drawer nem inicia arraste; sem link http(s) o rodapé não muda.

## Automação de status por efeito (30/11/2026)

Contexto: o dono relatou que as mudanças automáticas de etapa e de status atrapalham (#30). Esta mudança entrega só o backend (#31); o diálogo "perguntar" vem no #33 e o contrato de MCP/REST no #35.

Decisão:

1. **Configuração `status_automation`** (chave em `settings`, sem migration): `interactionOutbound`, `interactionInbound` e `stageLeadStatus`, cada um `ask | auto | off`. Padrão: `ask`, `ask`, `auto`.
2. **Só `auto` aplica.** `ask` equivale a `off` até o diálogo (#33) existir. (alterado em 30/11/2026, ver "Confirmação dos efeitos das interações")
3. **Um modo por direção cobre os dois efeitos.** `interactionOutbound` controla o avanço para Abordado e o status `contacted`; `interactionInbound`, Em conversa e `replied`. O serviço recebe dois booleanos (`advanceDeal`, `syncStatus`) para o #33 aplicá-los separadamente. Quando a interação move a negociação, o status da etapa de destino segue `syncStatus`, não `stageLeadStatus`.
4. **Sempre aplicados:** a interação, `last_contact_at` e canal, o fluxo "Não contatar" (`opt_out`) e as regras (`applyRules`). Ganho, Perdido e reabertura continuam forçando o status.
5. **`moveDeal({ syncLeadStatus })`** só afeta mover entre etapas abertas; reabrir, Ganho e Perdido seguem forçando o status.
6. **Sem a opção, os serviços mantêm o D3** (MCP, REST e `saveDiagnosis` não mudam; a saída deles continua a mesma até o #35). _(Substituído em 30/11/2026 pelo #35: MCP e REST exigem as flags explícitas e ignoram `status_automation`.)_ As Server Actions da interface, inclusive concluir um lembrete com interação, leem a configuração.
7. **Prévia pura** em `previewInteractionEffects` (`src/lib/funnel/status-sync.ts`); `logInteraction` e `moveDeal` devolvem os efeitos propostos e os aplicados.

Consequências:

- Com os padrões, registrar uma interação no app não move mais a negociação nem o status.
- Regras `interaction_logged` continuam rodando; `deal_stage_entered` não dispara quando a negociação não se move.
- A sugestão "Sem resposta" (`no_response`) só aparece com o lead em `contacted`, o que agora depende de o dono aplicar o status.

## Tela da automação de status (30/11/2026)

Contexto: o #32 expõe em Configurações a configuração `status_automation` do #31.

Decisão:

1. **Seção "Automação de status"** logo depois de "Funil" (`#automacao`), com um grupo de opções por efeito e um único botão "Salvar automação" (sem autosave, para não gerar um toast por clique nem gravações parciais).
2. **Radios nativos em cartões de 44 px**, em vez do controle segmentado de tema e densidade (36 px). O selecionado não depende só de cor: ponto nativo marcado, texto em negrito e borda mais grossa (anel de 1 px sobre a borda, sem deslocar o conteúdo).
3. **Validação** na Server Action `saveStatusAutomationAction` (`requireOwner` e o schema zod do #31, via `saveSetting`). Valores inválidos não gravam nada.
4. **Frase temporária** no texto da seção: "Perguntar não aplica nada", porque `ask` equivale a `off` até o #33. O #33 deve removê-la (há um `TODO(#33)` em `page.tsx`).

Consequências:

- Sem migration: a configuração fica em `settings` com padrões no código.
- O texto da seção avisa que MCP e REST não seguem a configuração (o contrato explícito chegou no #35, que trocou a frase).
- O e2e da seção muda uma configuração global e roda num projeto próprio do Playwright (`settings`), só em desktop e depois dos demais, para não competir com os testes que dependem dos padrões.

## Confirmação dos efeitos das interações (30/11/2026)

Contexto: com o modo `ask` (o padrão), a interface tratava a interação como `off` e o dono não tinha como aplicar a mudança de etapa e de status (#33).

Decisão:

1. **Duas idas ao servidor: prévia e depois gravação com decisão explícita.** `previewInteractionAction` só lê e devolve as mudanças (ou `null`, sem diálogo). As ações de salvar aceitam `decision: { apply, remember }`. Com `decision`, ela vale mais que o modo configurado (é a escolha do dono, mesmo que a configuração tenha mudado no meio); sem ela, vale o comportamento anterior (`ask` não aplica). Aplicar ou só registrar vale para os dois efeitos juntos (`advanceDeal` e `syncStatus`), porque o modo é por direção.
2. **O diálogo só aparece** em interação outbound ou inbound, com o modo da direção em `ask` e com mudança de etapa e/ou de status a propor. Nota, sistema, internas, negociação já na etapa-alvo ou além e status inalterado nunca perguntam.
3. **"Não mostrar esta mensagem novamente"** só vale com "Aplicar mudanças" (grava `auto`) ou "Só registrar a interação" (grava `off`), só para a direção da interação, e na mesma transação que a interação. Cancelar ignora a caixa.
4. **Concluir lembrete com interação também confirma** (mesmos campos e mesma leitura da configuração). Concluir sem interação (inclusive por swipe) nunca pergunta.
5. **Falha na prévia aborta o salvamento**, com toast, em vez de adivinhar.
6. **`Dialog` ganhou `initialFocus` e `describedBy`** (opcionais): o foco inicial vai para "Aplicar mudanças" (não para o ✕) e a lista de mudanças é lida como descrição.

Consequências:

- No modo `ask` cada registro faz duas requisições (prévia e gravação); nos modos `auto` e `off` a prévia não abre diálogo.
- Entre a prévia e a gravação os dados podem mudar: o serviço recalcula ao gravar e só aplica o que ainda vale.
- A caixa do diálogo é um atalho para mudar a configuração `status_automation` por direção.
- MCP e REST ficam fora (#35). Mover uma negociação com `stageLeadStatus` em `ask` segue sem alterar o status do lead (alterado em 30/11/2026, ver "Confirmação do status do lead ao mover negociações"); a frase da tela de configurações (`TODO(#33)`) foi reescrita para dizer isso, em vez de removida.
- O e2e muda a automação global e roda no projeto `effects` do Playwright, só em desktop e depois do projeto `settings`.

## Contrato explícito de efeitos no MCP e na REST (30/11/2026)

Contexto: com a automação por efeito (#31), a interface passou a perguntar ou a não mover nada, mas `crm_log_interaction`, `crm_save_diagnosis` e `crm_move_deal` ainda moviam negociações e mudavam o status do lead por conta própria (#35, parte do #30).

Decisão:

1. **`crm_log_interaction`** (e `POST /api/v1/leads/:id/interactions`) ganhou `advance_deal` e `sync_lead_status`, ambos `boolean` com padrão `false`, ligados direto a `logInteraction(..., { effects })`. MCP e REST **não leem `status_automation`**: só as flags contam. A interação, `last_contact_at`, o canal, o fluxo "Não contatar" (`opt_out`) e as regras `interaction_logged` valem sempre.
2. **Resposta** `{ interaction, reminderIds, effects: { proposed, applied } }`. Em `deal`, cada efeito traz `dealId`, `fromStageId`, `toStageId` e as chaves `fromStageKey`/`toStageKey`, para o assistente chamar `crm_move_deal` com `stageKey`; `leadStatus` é `{ from, to }` ou `null`.
3. **`crm_save_diagnosis`**: `advance` passa a valer `false` por padrão e há `sync_lead_status` (`false`), que decide se a mudança de etapa leva o status do lead (sem ele, `advance: true` ainda mudaria o status implicitamente; vai além do texto da issue). A resposta traz `dealMoved: { dealId, moved, suggested, reason? }` (`suggested: true` quando a negociação estava em "A diagnosticar" e só não foi movida) e `leadStatus: { proposed, applied }`.
4. **`crm_move_deal`**: `sync_lead_status` (`false`) vale entre etapas abertas e a resposta dessas movimentações traz `leadStatus: { proposed, applied }`. **Ganho e Perdido sempre atualizam o status** (a resposta é só a negociação, sem `leadStatus`), e **reabrir** uma negociação encerrada continua forçando o status (item 5 de "Automação de status por efeito"), senão o lead ficaria em Cliente/Perdido com negociação aberta.
5. **A skill de diagnóstico mantém o comportamento** pedindo explicitamente: `docs/skills/diagnose-lead.md` passa `advance: true` e `sync_lead_status: true`, pois o dono já confirmou o resumo antes da chamada e "o próximo lead" (`status: ["new"]` + `hasPriority`) depende de o status avançar.

Consequências:

- **Mudança incompatível** para quem chama de fora (rotinas e skills mantidas no claude.ai): chamadas com os padrões deixam de mover a negociação e o status; as instruções precisam passar as flags ou propor os efeitos ao dono.
- Com os padrões, a sugestão "Sem resposta" (`no_response`) só aparece depois de o dono aplicar `contacted`; regras `deal_stage_entered` não disparam quando nada se move.
- `crm_create_deal` continua sincronizando o status do lead com a etapa de criação (fora do escopo do #35; possível follow-up).

## Confirmação do status do lead ao mover negociações (30/11/2026)

Contexto: com `stageLeadStatus` em `ask`, mover uma negociação entre etapas abertas não mudava o status do lead e o dono não tinha como aplicá-lo (#34).

Decisão:

1. **Mover primeiro, perguntar só sobre o status.** O cartão se move de forma otimista e `moveDealAction` grava o movimento como antes (em `ask`, sem aplicar o status). Quando há status a propor, a ação devolve `leadStatus: { from, to }` e a interface abre o diálogo. "Atualizar status do lead" chama `applyStageLeadStatusAction`. Arrastar nunca é bloqueado, não há ida extra ao servidor e a atualização otimista, o rollback e o refresh seguem iguais. Alternativa rejeitada: prévia antes do movimento, com o movimento esperando a resposta (duas idas por movimento e o quadro preso em "salvando" com o diálogo aberto).
2. **Sem "Cancelar".** O movimento já está salvo. Esc, fundo e ✕ valem como "Só mover a negociação" sem gravar a caixa; desfazer o movimento continua pelo toast "Desfazer".
3. **O toast "Desfazer" aparece depois da resposta.** O `<dialog>` modal deixa a página inerte, então a ação do toast não poderia ser clicada e ele poderia expirar. Movimentos sem diálogo mostram o toast na hora.
4. **A ação recalcula no servidor.** Só aplica se a negociação ainda está aberta na `stageId` do diálogo, com o mesmo `syncLeadStatus` só para frente; senão não faz nada e continua com sucesso (a caixa ainda é gravada). Status e configuração mudam na mesma transação.
5. **Desfazer o movimento depois de atualizar o status não reverte o status**, como no modo `auto` (PLAN D3).
6. **Condição do diálogo (no servidor):** modo `ask` e `proposed !== null && applied === null`. Reabrir (arrastar para fora de Ganho/Perdido) força o status, então não pergunta.
7. **Diálogo substituído:** se chega um novo enquanto outro está pendente, o pendente resolve como "Só mover" sem gravar a caixa (um diálogo pendente nunca fica sem resposta).

Consequências:

- Sem migration: a configuração fica em `settings`.
- Ganho, Perdido e reabertura seguem como antes; MCP e REST ficam fora (#35).
- O e2e roda no projeto `effects` (configuração global), em série.

## Foco depois de mover um cartão no funil (30/11/2026)

Contexto: a issue [#36](https://github.com/juliolmuller/lacus-crm/issues/36) (WCAG 2.4.3). Quando o cartão muda de coluna, o React desmonta o `<li>` antigo e monta outro na coluna nova, e o foco do teclado cai no `body`. Isso vale para o menu "Mover para…", para o diálogo de Ganho/Perdido (que não chama `close()`, então o navegador não restaura o foco) e para o rollback de erro do servidor.

Decisão:

1. **Foco pendente no `FunnelBoard`.** Um ref guarda `{ id, part, col, since }`; um `useEffect` sem dependências o resolve depois de cada commit. Se o cartão já está em `col`, recebe o foco; se ainda não está e `cards` (dados do servidor) mudou desde `since`, o foco vai para a `<section>` da coluna (`tabIndex={-1}`, o "lugar mais próximo"); senão espera.
2. **A parte que tinha o foco o recebe de volta**: o botão "Mover para…" (menu) ou o corpo do cartão (arraste).
3. **Nunca rouba o foco**: o efeito só age se o foco está no `body` ou no próprio cartão; em qualquer outro lugar o pendente é descartado.
4. **Ganho/Perdido** guarda a origem ao abrir o diálogo: Cancelar devolve o foco ao cartão na coluna original; confirmar espera o `router.refresh()` colocá-lo em Ganho/Perdido (ou cai na coluna, se ele não estiver entre os 30 mais recentes).
5. **Desfazer** só refoca o cartão se o foco estava nele; clicado no toast, nada se move. **Erro do servidor** devolve o foco ao cartão na coluna original.
6. **O arraste por teclado** usa o `restoreFocus` do dnd-kit, que já foca o corpo do cartão.
7. **O menu filtra pela coluna visível** (`stageId` da coluna, não `card.stageId`), para não oferecer a etapa em que o cartão acabou de entrar antes do refresh.
8. **O diálogo do status do lead** ("Confirmação do status do lead ao mover negociações") não precisa de tratamento próprio: o foco já voltou ao botão do cartão na coluna nova antes de a resposta do servidor abri-lo, e o `<dialog>` nativo o devolve a esse botão ao fechar (Atualizar, Só mover ou Esc). Um e2e cobre as três respostas (`confirmar-efeitos.spec.ts`).

Consequências: no celular o quadro rola até a coluna de destino depois de mover pelo menu, porque `focus()` rola o elemento para a vista. Uma `<section>` de coluna pode receber foco programático (não entra na ordem do Tab). `MenuButton` e `Dialog` não mudaram.

## Configurações no rodapé da barra lateral (03/12/2026)

Contexto: Configurações aparecia misturada aos itens de trabalho na lista principal da sidebar (#45).

Decisão: no desktop ela vai para o bloco do rodapé, dentro de um `nav` chamado "Secundária", acima de Sair. `settingsNav` é a definição única; `desktopNav` a filtra e `moreNav` a mantém para o celular.

Consequências:

- A sidebar passa a ter dois landmarks de navegação; Sair fica fora do `nav` por ser uma ação.
- Ordem de tabulação: lista principal, Configurações, Sair, recolher, rodapé. _(superseded by "Sidebar collapse toggle in the header (03/12/2026)")_
- No celular nada muda: "Mais" continua listando Configurações e fica ativo em `/configuracoes` (`moreRoutes` do `bottom-nav`, que não foi tocado).
- Como `desktopNav` filtra `settingsNav` por `href`, remover Design System (#43) ou mover o botão de recolher (#40) não exige mexer na posição de Configurações.

## Lembrete aberto bloqueia follow-ups automáticos (03/12/2026)

Contexto: cada interação é uma âncora nova (`rule:{id}:step:{i}:anchor:{interactionId}`), então as chaves nunca colidiam. Só os lembretes da mesma regra eram substituídos; os manuais, do MCP, de negociação parada e de outras regras eram ignorados (a consulta filtrava por `rule_id`), e os follow-ups se acumulavam (#53).

Decisão: em `interaction_logged`, o motor puro recebe todos os lembretes abertos do lead, aplica o `cancel_on` primeiro e, se sobrar algum aberto, não cria nada. O job de replay usa a mesma guarda. A substituição por nova âncora vale só para eventos de negociação. Não é configurável.

Consequências:

- Uma "Reunião marcada" registrada como ligação de saída com follow-ups de "Sem resposta" abertos **não** cria "Preparar diagnóstico" (esses follow-ups só cancelam com inbound ou mudança de etapa); o dono cria à mão ou conclui/cancela os follow-ups antes.
- Um lembrete criado na mesma transação por regra de etapa disparada pela própria interação também bloqueia.
- No replay, uma interação bloqueada antes pode ganhar a cadência depois se, em até 48 h, o lead ficar sem lembrete aberto.
- Concluir um lembrete com interação segue igual: o concluído já está `done` antes da interação e `skipRuleIds` evita reiniciar a cadência no último passo.
- O bloqueio dura enquanto o lembrete estiver aberto, mesmo com vencimento distante: um "Retomar contato" (20 dias úteis) ou um "Preparar diagnóstico" futuro impede novas cadências de interação até ser concluído ou cancelado (ou cancelado por inbound, quando a regra tem `cancel_on.inboundInteraction`).
- Uma proposta enviada (outbound) com follow-ups de "Sem resposta" ainda abertos não cria "Proposta enviada", pelo mesmo motivo; o dono conclui ou cancela os abertos antes, ou cria os lembretes à mão.
- O descarte é silencioso: `meetingOn` e `resumeInDays` informados no formulário são ignorados quando há lembrete aberto, e a resposta só traz zero lembretes criados. Avisar na interface fica como melhoria futura.
- O replay do job não recebe `skipRuleIds`; já era assim antes desta decisão e continua igual.

## Link do Design System em Configurações (03/12/2026)

Contexto: o guia `/design-system` quase não é usado no dia a dia e ocupava um item na barra lateral e na lista "Mais".

Decisão:

1. **Sai da navegação.** `/design-system` deixa `moreNav` e `moreRoutes`; a rota, o conteúdo e o acesso (atrás do login) não mudam.
2. **Entra em Configurações > Aparência**, a seção mais próxima (tema e densidade), com descrição e o link "Abrir o Design System" (botão secundário, 44 px, mesma aba).
3. **Nenhum item da navegação fica destacado em `/design-system`**; não há regra especial de "ativo" só para essa página.
4. **Continua fora da paleta de comandos.**

Consequências:

- Sem migration. SPEC e DESIGN.md citam o novo caminho.
- O e2e de smoke confere a ausência na navegação e o caminho pelo link, em desktop (teclado) e mobile.

## Atalho da sessão do Claude nos lembretes (03/12/2026)

Contexto: a issue [#47](https://github.com/juliolmuller/lacus-crm/issues/47) pede, nos cartões de follow-up (home e `/lembretes`), o mesmo atalho para a sessão do Claude do lead que já existe no funil.

Decisão:

1. **`sessionUrl` vem do `reminderRow`** (`leads.session_url` no join que já existia), então `listReminders` e o card de follow-ups da home ganham o valor sem outra consulta. O snapshot offline e as ferramentas do MCP e do REST não mudam, exceto `crm_dashboard_summary`, que devolve o `getDashboard` como está e passa a trazer `sessionUrl` nos itens de `followups`.
2. **`ReminderView.sessionUrl` é opcional.** `toReminderView` (painéis do lead e da negociação) não o preenche e não mostra o botão; só `rowToView` o preenche.
3. **Sanitização na renderização** com `safeUrl`: só http(s) vira link; `javascript:` ou vazio não mostra nada.
4. **Rótulo visível "Sessão"** com o nome acessível `Sessão do Claude de {lead}` (começa pelo rótulo visível, WCAG 2.5.3), logo após "WhatsApp", só em lembretes abertos.
5. **Alvo de 44 px só na vertical:** os atalhos de texto (WhatsApp e Sessão) compartilham a constante `SHORTCUT_LINK`: 32 px de altura e a área de toque estendida por um pseudo-elemento (`before:-inset-y-1.5`); na horizontal o rótulo já passa de 44 px e há 8 px entre as ações. O WhatsApp ganha o mesmo alvo.

Consequências: sem migration; o `/design-system` mostra um lembrete com e sem o botão (ids fictícios: as ações rejeitam e nunca tocam o banco).

## Atualização do funil ao voltar para a aba (03/12/2026)

Contexto: agentes (MCP) e outras abas mudam negociações em segundo plano e o funil só atualizava depois de alguma interação do dono (#52).

Decisão:

1. **Lógica pura separada do React.** As regras (intervalo, de-duplicação, ocupado, offline, um refresh por vez, execução adiada) ficam em `src/lib/refresh-on-focus.ts`, sem React; o hook `useRefreshOnFocus` (`src/lib/hooks`) só liga isso a `router.refresh()`. Assim o projeto unit (Node, sem jsdom) testa tudo com relógio falso e `EventTarget`.
2. **Sinais:** `focus` na janela e `visibilitychange` no documento, só com a página visível. A de-duplicação vem do intervalo de 5 s medido desde o início do último refresh; o primeiro sinal depois de montar nunca é barrado.
3. **Um refresh por vez:** roda dentro de `startTransition` e a trava solta quando `isPending` volta a `false`; um timeout de segurança de 30 s também solta, para o gate nunca travar.
4. **Ocupado adia, não perde:** durante arrasto, movimento sendo salvo, diálogos de Ganho/Perdido ou de status e drawer aberto, o sinal só marca "pendente"; ao liberar, roda um refresh (ignorando o intervalo) se a página estiver visível e online.
5. **O drawer conta como diálogo do funil.** `DealForm` usa `key={String(deal.updatedAt)}`; um refresh depois de a mesma negociação mudar por fora remontaria o formulário e perderia o texto digitado. Pular o refresh com o drawer aberto é a única forma determinística de manter o texto. Consequência: o conteúdo do drawer não atualiza por foco; ao fechar, a página renderiza de novo e o refresh pendente roda.
6. **Offline e erros em silêncio:** sem refresh com `navigator.onLine === false`; exceções são engolidas, sem toast nem log.
7. **Pode haver dois refreshes depois de um movimento:** `persist()` já chama `router.refresh()`; um refresh adiado durante o movimento pode rodar logo antes. São idempotentes e o Next os combina, então aceitamos sem acoplar `persist` ao hook.

Alternativas rejeitadas: React Query (nova dependência para um caso só), polling (custo e fora de escopo) e atualizar com o drawer aberto (perde o que foi digitado).

Consequências:

- Sem migration nem dependência nova; só `FunnelBoard` usa o hook, outras telas podem adotá-lo depois.

## Language: English outside the UI (03/12/2026)

Context: issues, PRs, commits and code kept coming out in Brazilian Portuguese even though the owner wants everything except UI text in English (issue #8). A scan found the causes in the harness, not in the agents:

1. `AGENTS.md`, the only rulebook that interactive sessions have, said "pt-BR only", "Docs are written in Brazilian Portuguese" and "subject in Brazilian Portuguese" for commits, and said nothing about issues, PRs, comments, identifiers or test names.
2. `claude-issue.yml` translated only the questions, plan, PR title and body and the commit subject, and said in its own prompt that this "overrides" `AGENTS.md`. Docs, comments, tests and identifiers still followed the Portuguese rule.
3. `claude-review.yml` told the reviewer to write inline comments and the summary in Portuguese, and review-fix commits then came out in Portuguese too.
4. Interactive (cloud and local) sessions had no override at all.
5. The existing corpus (docs, about 300 comment lines, most test titles, routes) is Portuguese, and agents imitate their surroundings.
6. Issue #8, which carries the translation and the `AGENTS.md` rewrite, was closed as completed after the partial PR #10 (enums and CSV headers), although most of its plan had not landed. That also satisfied the `blocked_by` of #9 (i18n).

Decision:

1. **One rule, in `AGENTS.md` ("Language")**: English for issues, PRs, review comments, commits, comments, identifiers, routes, file names, test names, logs, config and docs. Portuguese stays only for UI strings (until #9), user-facing messages, lead-facing templates, seeded business data and fixtures' business content.
2. **Legacy Portuguese is not a style to copy.** New and changed text is English even next to Portuguese neighbors; unrelated text is translated by #8, not in passing; UI strings are never translated outside #9.
3. **The workflows follow the rule instead of overriding it**: the planner, the implementer and the reviewer all write in English, and the reviewer treats Portuguese outside the exemptions as a finding. `.github/pull_request_template.md` gives PRs the same English headings.
4. **New entries in this file are English.** The existing Portuguese sections stay as they are until #8 translates them; superseded ones are marked, never deleted.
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

## Adiar negociações: modelo e retorno automático (01/12/2026, revisado em 03/12/2026)

Contexto: o dono precisa tirar uma negociação do caminho até uma data de retomada sem perdê-la nem encerrá-la (#54). Esta etapa (#55) entrega só o modelo, os serviços e o retorno automático; filtros do quadro, lembretes, interface e MCP vêm nos #56 a #61.

Decisão:

1. **Modelo.** `deals.snoozed_until date null` e `deals.snoozed_at timestamptz null`, com o CHECK `deals_snooze_consistency_chk` (ambos nulos ou ambos preenchidos). A negociação adiada continua `status = 'open'`, na mesma etapa; o índice único parcial `deals_one_open_per_lead_idx` não muda, então ela ainda impede uma segunda negociação aberta do lead.
2. **Ativa.** Negociação ativa é a que tem `snoozed_until is null or snoozed_until <= hoje`, com hoje no calendário de São Paulo (`spYmd`). `hoje` entra como parâmetro (`YYYY-MM-DD`), não vem de `now()` do SQL, para testes e job controlarem o relógio. Ela volta a contar como ativa desde o início do dia de retomada, mesmo que o job ainda não tenha rodado. O predicado existe em TS (`isDealActive`, `src/lib/funnel/deal-snooze.ts`) e em SQL (`dealActiveSql`, `src/lib/services/deal-active.ts`, apart so that `deals.ts` and `deal-snooze.ts` do not import each other); os #56 a #61 devem reutilizá-lo. O nome `deal-snooze` evita confusão com `src/lib/followups/snooze.ts` (adiar lembretes).
3. **Datas.** A data é `YYYY-MM-DD`, real (2026-02-30 é recusada), estritamente depois de hoje e no máximo um ano à frente (29/02 vira 28/02 do ano seguinte). Um schema zod (`dealSnoozeUntil`) serve às bordas e o serviço revalida (`INVALID_DATE`).
4. **Serviços.** `snoozeDeal` só aceita negociação aberta (`NOT_OPEN`) e, se já adiada, troca a data. `unsnoozeDeal` numa negociação sem adiamento (inclusive ganha ou perdida) é no-op: devolve a negociação e não audita. Se a data chegou mas o job ainda não limpou, os campos estão preenchidos e o serviço limpa e audita.
5. **Auditoria.** `entity 'deal'`: `snooze` com `{ from, to }` e `unsnooze` com `{ until, reason: 'manual' | 'due' }`; o ator manual vem do chamador e o job usa `job`.
6. **Encerrar limpa.** Ganho, Perda (`closeTx`) e "Não contatar" (`setDoNotContact`) zeram os dois campos. Mover entre etapas abertas e registrar interações não mexem no adiamento.
7. **Job diário próprio.** A data de retomada é um dia; a hora não importa. Por isso o retorno não entra no job horário `followups`: ele tem a sua rotina, `resume-deals` (`GET`/`POST /api/jobs/resume-deals`), uma vez por dia às 06:00 UTC (03:00 em São Paulo, já no dia novo), por Vercel Cron em `crons` do `vercel.json`. No Hobby o cron roda até ~59 min depois, ainda antes do primeiro `followups` do dia (07:00 em São Paulo). A rotina limpa as negociações abertas com `snoozed_until <= hoje` numa transação e grava uma auditoria por negociação (ator `job`, motivo `due`); é idempotente, grava `job_runs` (`job = 'resume-deals'`, `X-Run-Id`/`ce-id`) e, se um dia falhar, o seguinte recupera. A correção dos números não depende dela: o predicado de ativa já vale desde o início do dia. `createStalled` (job horário) também filtra pelo predicado, como defesa se a rotina atrasar. A autorização das rotas `/api/jobs/*` está em `src/lib/api/job-auth.ts`.
8. **Migration `0007_deal_snooze`.** Só expande (colunas anuláveis, sem reescrever dados), sem `-- lacus:manual`. O rollback descarta os adiamentos (as negociações voltam a ficar ativas), o que o código anterior já fazia ao ignorá-los.

Consequências:

- `BoardCard.snoozedUntil` e `getDealDetail().deal.snoozedUntil` já são expostos, mas o quadro ainda não filtra; linhas de negociação em MCP e REST ganham dois campos anuláveis (aditivo).
- Uma negociação que volta depois de muito tempo tem `stage_entered_at` antigo; sem lembrete aberto, o `stalled` das 07:00 cria "Destravar negociação" na hora. O lembrete "Retomar negociação" é do #61 e nasce na própria rotina diária, antes do primeiro `followups` do dia, o que o impede (há um lembrete aberto). Até o #61 entrar, o efeito é aceito.
- ~~Lembretes existentes não são recalculados ao adiar.~~ Superseded by "Postponing a deal moves its open reminders" (#56) below: postponing now moves them.
- O painel (#57) aplica o predicado: ver "Postponed deals in the dashboard".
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
3. **Follow-ups.** With the filter off, a reminder is left out of the counts and lists when its `deal_id` points to an open deal that is not active (`not exists`). Reminders without a deal, or linked to won, lost or active deals, still show. `/lembretes` is not changed.
4. **Surfaces.** A URL-backed checkbox "Incluir negociações adiadas" (`includeSnoozed=true`, dropped from the URL when off) and `include_snoozed` (boolean, default `false`) in `crm_dashboard_summary`. There is no REST dashboard route. `crm_dashboard_summary` still ignores niche and region (pre-existing, out of scope).
5. `hasOpenDeal`, the unique-open-deal rule and the stage-archiving checks are untouched: a postponed deal is still an open deal.

Consequences: the default numbers of the dashboard and of `crm_dashboard_summary` drop when deals are postponed; `include_snoozed: true` restores the previous behavior.

## Funnel board: hiding and showing postponed deals (#58)

Context: after #55 the board still showed every open deal, postponed or not. #58 hides the postponed ones by default and styles them when shown.

Decision:

1. **Service option.** `listBoard(db, { includeSnoozed?, today? })`; `includeSnoozed` defaults to `false` and `today` to `spYmd(new Date())` (tests inject it). Without it, `dealActiveSql(today)` is applied to the open-cards query and to the per-stage totals, so counts and sums follow the toggle. `BoardCard` gains `snoozed` (`!isDealActive`), and `listBoard` returns `snoozedCount` (open postponed deals in non-archived stages, whatever the toggle). A deal whose resume date is today is active and never hidden, even if the daily job has not cleared it.
2. **URL parameter `?snoozed=true`.** English, like the existing `deal` parameter (the issue suggested `?adiadas=1`). Parsed with nuqs `parseAsBoolean.withDefault(false)` on the client and `createLoader` on the server (`src/lib/funnel/board-filters.ts`); invalid values fall back to `false` and turning the switch off removes the parameter. Opening a deal builds the URL from the current search params, so the toggle survives opening and closing the drawer.
3. **Switch.** A `role="switch"` button with `aria-checked`, the visible label "Mostrar adiadas" and a 44 px target, always rendered next to the page title so the layout does not shift.
4. **Card marker.** Dashed `--snoozed` border, `CalendarClock` icon and "Adiada até dd/mm" (`dd/mm/aaaa` when the year differs from today's), formatted from the `YYYY-MM-DD` string without `Date`. Two new tokens, `--snoozed` and `--snoozed-text`, in both themes with a unit contrast test.
5. **Empty state.** The full-board empty state shows only when there are no cards, no counts and `snoozedCount === 0`; if every deal is postponed and the toggle is off, the columns show their own "Nenhuma negociação".
6. **Moving.** Moving a postponed deal between open stages keeps the postponement (`moveTx` never touches the snooze fields). Positions computed from visible neighbors stay valid with fractional keys. The follow-up rules still run for a moved or contacted postponed deal and create reminders linked to it, due in business days from today; they are hidden from the dashboard while the deal is postponed (#57) but stay on `/lembretes` and in Google Calendar, because only the reminders that exist when the deal is postponed are shifted. Accepted for a single owner who acts on a postponed deal on purpose.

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

1. **Computed on the home page, outside `getDashboard`.** `resumingDeals(db, f, now)` in `src/lib/services/dashboard.ts` is called by the home page next to `getDashboard`. It is not part of `getDashboard`/`followups`, so the `crm_dashboard_summary` output (MCP) and `/lembretes` do not change.
2. **Band placement by São Paulo date.** `snoozed_until < today` is overdue (the job missed a day), `= today` is today (the job has not run yet, or failed), `today+1 … today+7` is next7 (same window as the reminders). Later dates are excluded.
3. **Which deals.** `status = 'open'`, `snoozed_until` within the window, lead not `do_not_contact` (the DB trigger refuses reminders for those leads and "resume" contradicts the flag), niche and region filters apply. `includeSnoozed` is ignored: the items exist to announce the return. Ordered by `snoozed_until, id`; no SQL limit.
4. **Merge with reminders.** Each band shows at most 8 items, reminders and resume items merged by date (`mergeFollowupItems`, `src/lib/dashboard/followup-items.ts`). Resume items cut by that limit are not lost: the band shows "Ver no funil mais N retomadas", linking to `/funil?snoozed=true`. A resume item sorts at 00:00 of its date and comes first on a tie. Band counts are reminders + resume items. "Ver os N desta faixa" links to `/lembretes`, which lists only reminders, so N is the reminder count and the link shows only when some reminders were left out.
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
