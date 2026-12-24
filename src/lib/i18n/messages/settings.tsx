import { type ReactNode } from 'react';

import { enNumber, ptNumber } from '../number';

/**
 * Settings screen, one block per section.
 */
const ptBR = {
  title: 'Configurações',
  loading: 'Carregando as configurações',
  what: 'as configurações',

  score: {
    title: 'Score',
    intro:
      'Pesos e limiares do score dos leads. A prévia mostra quantos leads mudam de faixa; os valores só chegam aos leads ao clicar em Recalcular.',
    weights: 'Pesos (pontos)',
    weight: {
      website: 'Site (ausente, só rede social ou ruim)',
      reputation: 'Reputação (nota e avaliações mínimas)',
      marketing: 'Marketing (anúncios ou Instagram ativo)',
      ticket: 'Ticket do nicho',
      directContact: 'Contato direto (WhatsApp)',
      competition: 'Concorrência local forte',
    },
    total: (total: string) => `Soma dos pesos: ${total} (o score é limitado a 100).`,
    bands: 'Faixas e reputação',
    green: 'Verde a partir de',
    yellow: 'Amarelo a partir de',
    minRating: 'Nota mínima',
    minReviews: 'Avaliações mínimas',
    ticketPoints: 'Pontos por ticket do nicho (escala do peso)',
    ticket: { high: 'Ticket alto', medium: 'Ticket médio', low: 'Ticket baixo' },
    preview: (changed: number, total: number) =>
      `${ptNumber(changed)} de ${ptNumber(total)} ${total === 1 ? 'lead' : 'leads'} ${changed === 1 ? 'muda' : 'mudam'} de faixa com estes valores.`,
    calculating: 'Calculando prévia…',
    saved: 'Pesos salvos. Clique em Recalcular para aplicar aos leads.',
    recalculate: 'Recalcular',
    recalculated: (n: number) =>
      `${ptNumber(n)} ${n === 1 ? 'lead recalculado' : 'leads recalculados'}`,
  },

  funnel: {
    title: 'Funil',
    intro:
      'Etapas do quadro, na ordem de exibição. Entrar numa etapa define o status do lead, mas só para frente; entrar em “A diagnosticar” não altera o status, a não ser ao reabrir uma negociação encerrada. Ganho e Perdido ficam sempre disponíveis.',
  },

  automation: {
    title: 'Automação de status',
    intro:
      'Escolha o que acontece com a etapa e o status do lead quando você registra interações ou move negociações no app. MCP e REST não seguem esta configuração: só movem a etapa ou mudam o status quando a chamada pede. Ao registrar uma interação, Perguntar abre uma confirmação; ao mover uma negociação entre etapas abertas, Perguntar abre uma confirmação antes de mudar o status do lead.',
    mode: { ask: 'Perguntar', auto: 'Aplicar automaticamente', off: 'Não aplicar' },
    effect: {
      interactionOutbound: {
        legend:
          'Ao registrar uma interação enviada, avançar a negociação para Abordado e atualizar o status do lead',
        help: 'Vale para interações registradas no app, inclusive ao concluir um lembrete. A negociação só avança se estiver antes de Abordado.',
      },
      interactionInbound: {
        legend:
          'Ao registrar uma resposta do lead, avançar a negociação para Em conversa e atualizar o status do lead',
        help: 'Vale para respostas registradas no app. A negociação só avança se estiver antes de Em conversa.',
      },
      stageLeadStatus: {
        legend: 'Ao mover a negociação de etapa, atualizar o status do lead',
        help: 'Vale ao mover entre etapas abertas no quadro. Ganho, Perdido e reabrir sempre atualizam o status.',
      },
    },
    save: 'Salvar automação',
    saved: 'Automação de status salva',
  },

  followups: {
    title: 'Follow-ups',
    intro:
      'Regras criam lembretes nos dias úteis (sem fins de semana, feriados nacionais e de Curitiba). Elas nunca enviam mensagens.',
    trigger: {
      deal_created: 'Negociação criada',
      deal_stage_entered: 'Entrou numa etapa',
      interaction_logged: 'Interação registrada',
    },
    offset: (days: number) =>
      days < 0 ? `${ptNumber(-days)} d.u. antes da data` : `+${ptNumber(days)} d.u.`,
    active: 'Ativa',
    inactive: 'Desativada',
    edit: 'Editar',
    newRule: 'Nova regra',
    editRule: 'Editar regra',
    description: 'Regras criam lembretes (e eventos no Calendar). Nunca enviam mensagens.',
    name: 'Nome',
    triggerField: 'Gatilho',
    direction: 'Direção',
    type: 'Tipo',
    outcome: 'Resultado',
    any: 'Qualquer',
    stage: 'Etapa',
    anyStage: 'Qualquer etapa',
    cadence: 'Cadência (dias úteis; negativo = antes de uma data informada)',
    businessDays: 'Dias úteis',
    time: 'Hora',
    stepTitle: 'Título',
    template: 'Modelo',
    noTemplate: 'Nenhum',
    step: (n: number) => `Passo ${n}`,
    removeStep: (n: number) => `Remover passo ${n}`,
    addStep: 'Adicionar passo',
    suggestNoResponse: 'Ao concluir este passo sem resposta, sugerir o status “Sem resposta”',
    cancelWhen: 'Cancela os pendentes quando',
    cancelInbound: 'Chegar uma interação recebida',
    cancelStageLeft: 'A negociação mudar de etapa',
    simulator: 'Simulador: se o gatilho (ou a data da reunião) for em',
    simulated: 'Datas simuladas',
    simulatedAt: (day: string, time: string) => `${day} às ${time}`,
    saved: 'Regra salva',
    delete: 'Excluir regra',
    confirmDelete: 'Excluir esta regra? Os lembretes já criados continuam.',
    deleted: 'Regra excluída',
  },

  templates: {
    title: 'Modelos de mensagem',
    intro:
      'Use as variáveis para personalizar. Se faltar algum dado do lead, o botão do WhatsApp fica bloqueado até completar.',
    active: 'Ativo',
    inactive: 'Desativado',
    edit: 'Editar',
    newTemplate: 'Novo modelo',
    editTemplate: 'Editar modelo',
    name: 'Nome',
    key: 'Chave',
    keyHelp: 'Usada pelas regras de follow-up (ex.: followup_1).',
    channel: 'Canal',
    channels: { whatsapp: 'WhatsApp', email: 'E-mail', instagram: 'Instagram' },
    message: 'Mensagem',
    insertVariable: 'Inserir variável',
    preview: 'Prévia com o lead',
    noLeads: 'Sem leads para a prévia.',
    emptyPreview: 'Escreva a mensagem para ver a prévia.',
    missing: (vars: string) =>
      `Faltam dados: ${vars}. Com isso, “Abrir WhatsApp” fica bloqueado para este lead.`,
    saved: 'Modelo salvo',
    delete: 'Excluir',
    confirmDelete: 'Excluir este modelo?',
    deleted: 'Modelo excluído',
  },

  google: {
    title: 'Google Calendar',
    intro:
      'Cada lembrete aberto vira um evento no calendário “Lacus CRM – Follow-ups”. Concluir ou cancelar apaga o evento.',
    /**
     * Result of the OAuth round trip, by the `?google=` value.
     */
    flash: {
      connected: 'Google Calendar conectado.',
      denied: 'Você cancelou a autorização no Google.',
      invalid: 'A conexão expirou ou foi inválida. Tente de novo.',
      scope: 'Faltou a permissão de calendário. Marque a opção ao autorizar.',
      error: 'Não foi possível concluir a conexão. Tente de novo.',
      preview: 'Disponível apenas em produção.',
      not_configured: 'Credenciais do Google ainda não configuradas (veja docs/GOOGLE.md).',
    },
    status: 'Status:',
    connected: 'Conectado',
    connectedAs: (email: string) => `Conectado (${email})`,
    needsReauth: 'Precisa reconectar',
    disconnected: 'Desconectado',
    summary: (pending: number, errors: number) =>
      `Calendário: Lacus CRM – Follow-ups · ${ptNumber(pending)} ${pending === 1 ? 'pendente' : 'pendentes'} · ${ptNumber(errors)} com erro`,
    lastError: (raw: string) => `Último erro do Google: ${raw}`,
    productionOnly:
      'Disponível apenas em produção (a conexão com o Google usa endereços de retorno fixos).',
    notConfigured: (doc: ReactNode) => (
      <>As credenciais do Google ainda não estão configuradas. O passo a passo está em {doc}.</>
    ),
    connect: 'Conectar Google Calendar',
    reconnect: 'Reconectar',
    resync: 'Re-sincronizar tudo',
    resynced: (synced: number, deleted: number, errors: number) =>
      `Re-sincronizado: ${ptNumber(synced)} ${synced === 1 ? 'atualizado' : 'atualizados'}, ${ptNumber(deleted)} ${deleted === 1 ? 'removido' : 'removidos'}, ${ptNumber(errors)} ${errors === 1 ? 'erro' : 'erros'}.`,
    disconnect: 'Desconectar',
    confirmDisconnect:
      'Desconectar o Google Calendar? Os eventos já criados continuam no seu calendário.',
    disconnectedToast: 'Desconectado',
    minutesInvalid: 'Use minutos inteiros separados por vírgula',
    minutes: 'Avisos do Calendar (minutos antes)',
    minutesHelp:
      'Ex.: 10, 0 avisa 10 minutos antes e na hora. Vale para eventos novos ou atualizados.',
    saveMinutes: 'Salvar avisos',
    minutesSaved: 'Lembretes padrão salvos',
  },

  profile: {
    title: 'Perfil',
    intro: 'Nome, assinatura e portfólio usados nas variáveis dos modelos.',
    name: 'Nome',
    portfolioUrl: 'Link do portfólio',
    signature: 'Assinatura',
    save: 'Salvar perfil',
    saved: 'Perfil salvo',
  },

  tokens: {
    title: 'Tokens de API e conectores',
    intro:
      'Tokens pessoais (PAT) para o Claude Code, scripts e a rotina. O texto completo aparece uma única vez; no banco fica só o hash.',
    scope: {
      read: 'Ler leads, negociações e lembretes',
      write: 'Alterar o CRM (inclui ler)',
      prospecting: 'Fila e uso da API (rotina de prospecção)',
    },
    name: 'Nome do token',
    namePlaceholder: 'Rotina de prospecção',
    expiry: 'Validade',
    days: (n: number) => `${n} dias`,
    oneYear: '1 ano',
    noExpiry: 'Sem validade',
    scopes: 'Escopos',
    create: 'Criar token',
    copyNow: 'Copie agora: este token não será mostrado de novo.',
    copyToken: 'Copiar token',
    alreadyCopied: 'Já copiei',
    copy: 'Copiar',
    copyWhat: (what: string) => `Copiar ${what}`,
    copied: 'Copiado',
    copyFailed: 'Não foi possível copiar',
    columns: { name: 'Nome', token: 'Token', lastUsed: 'Último uso' },
    never: 'Nunca',
    revoke: 'Revogar',
    revokeToken: (name: string) => `Revogar ${name}`,
    revokeConnector: (name: string) => `Revogar conector ${name}`,
    tokenRevoked: 'Token revogado',
    connectorRevoked: 'Conector revogado',
    revoked: 'Revogado',
    expired: 'Expirado',
    empty: 'Nenhum token criado.',
    howTo: 'Como usar',
    reference: (url: ReactNode, doc: ReactNode) => (
      <>
        Referência da API: {url}. Guia completo em {doc}.
      </>
    ),
    connectors: 'Conectores autorizados (OAuth)',
    since: (when: string) => `desde ${when}`,
    noConnectors:
      'Nenhum conector autorizado. Os conectores do claude.ai aparecem aqui depois do primeiro acesso (veja docs/ROUTINE.md).',
  },

  data: {
    title: 'Dados',
    importCsv: 'Importar CSV',
    exportCsv: 'Exportar CSV',
    privacyTitle: 'LGPD e opt-out',
    privacy:
      'Quem pede para parar de receber mensagens vira “Não contatar”: os lembretes abertos são cancelados, as negociações abertas viram perdidas e o lead entra na lista de supressão. Excluir um lead também o suprime, para que uma nova importação ou a rotina de prospecção não o recrie. Na lista ficam só o identificador do Google Maps e hashes (SHA-256) do telefone e de nome + região, nunca os dados em texto.',
    suppression: 'Lista de supressão',
    when: 'Quando',
    reason: 'Motivo',
    identifier: 'Identificador',
    phoneHash: 'telefone (hash)',
    nameHash: 'nome + região (hash)',
    showing: (n: number) => `Mostrando as ${ptNumber(n)} mais recentes.`,
    empty: 'Nenhum item na lista de supressão.',
  },

  appearance: {
    title: 'Aparência',
    intro:
      'Idioma, tema e densidade das tabelas. A densidade padrão é confortável no celular e compacta no desktop.',
    language: 'Idioma',
    languageFailed: 'Não foi possível trocar o idioma. Tente de novo.',
    designSystem: 'Guia de design: cores, tipografia, componentes e estados, nos dois temas.',
    openDesignSystem: 'Abrir o Design System',
  },

  about: { title: 'Sobre' },
};

const en = {
  title: 'Settings',
  loading: 'Loading the settings',
  what: 'the settings',

  score: {
    title: 'Score',
    intro:
      'Weights and thresholds of the lead score. The preview shows how many leads change band; the values only reach the leads when you click Recalculate.',
    weights: 'Weights (points)',
    weight: {
      website: 'Website (missing, social media only or poor)',
      reputation: 'Reputation (minimum rating and reviews)',
      marketing: 'Marketing (active ads or Instagram)',
      ticket: 'Niche ticket',
      directContact: 'Direct contact (WhatsApp)',
      competition: 'Strong local competition',
    },
    total: (total) => `Sum of the weights: ${total} (the score is capped at 100).`,
    bands: 'Bands and reputation',
    green: 'Green from',
    yellow: 'Yellow from',
    minRating: 'Minimum rating',
    minReviews: 'Minimum reviews',
    ticketPoints: 'Points per niche ticket (on the weight scale)',
    ticket: { high: 'High ticket', medium: 'Medium ticket', low: 'Low ticket' },
    preview: (changed, total) =>
      `${enNumber(changed)} of ${enNumber(total)} ${total === 1 ? 'lead' : 'leads'} ${changed === 1 ? 'changes' : 'change'} band with these values.`,
    calculating: 'Calculating preview…',
    saved: 'Weights saved. Click Recalculate to apply them to the leads.',
    recalculate: 'Recalculate',
    recalculated: (n) => `${enNumber(n)} ${n === 1 ? 'lead' : 'leads'} recalculated`,
  },

  funnel: {
    title: 'Pipeline',
    intro:
      'Board stages, in display order. Entering a stage sets the lead status, but only forward; entering “A diagnosticar” does not change the status, except when reopening a closed deal. Ganho (won) and Perdido (lost) are always available.',
  },

  automation: {
    title: 'Status automation',
    intro:
      'Choose what happens to the stage and the lead status when you log interactions or move deals in the app. MCP and REST do not follow this setting: they only move the stage or change the status when the call asks for it. When you log an interaction, Ask opens a confirmation; when you move a deal between open stages, Ask opens a confirmation before changing the lead status.',
    mode: { ask: 'Ask', auto: 'Apply automatically', off: 'Do not apply' },
    effect: {
      interactionOutbound: {
        legend:
          'When logging a sent interaction, move the deal forward to Abordado and update the lead status',
        help: 'Applies to interactions logged in the app, including when completing a reminder. The deal only moves forward if it is before Abordado.',
      },
      interactionInbound: {
        legend:
          'When logging a reply from the lead, move the deal forward to Em conversa and update the lead status',
        help: 'Applies to replies logged in the app. The deal only moves forward if it is before Em conversa.',
      },
      stageLeadStatus: {
        legend: 'When moving the deal to another stage, update the lead status',
        help: 'Applies when moving between open stages on the board. Winning, losing and reopening always update the status.',
      },
    },
    save: 'Save automation',
    saved: 'Status automation saved',
  },

  followups: {
    title: 'Follow-ups',
    intro:
      'Rules create reminders on business days (skipping weekends and the national and Curitiba holidays). They never send messages.',
    trigger: {
      deal_created: 'Deal created',
      deal_stage_entered: 'Entered a stage',
      interaction_logged: 'Interaction logged',
    },
    offset: (days) => {
      const n = Math.abs(days);
      const unit = n === 1 ? 'business day' : 'business days';

      return days < 0 ? `${enNumber(n)} ${unit} before the date` : `+${enNumber(n)} ${unit}`;
    },
    active: 'Active',
    inactive: 'Disabled',
    edit: 'Edit',
    newRule: 'New rule',
    editRule: 'Edit rule',
    description: 'Rules create reminders (and Calendar events). They never send messages.',
    name: 'Name',
    triggerField: 'Trigger',
    direction: 'Direction',
    type: 'Type',
    outcome: 'Outcome',
    any: 'Any',
    stage: 'Stage',
    anyStage: 'Any stage',
    cadence: 'Cadence (business days; negative = before a given date)',
    businessDays: 'Business days',
    time: 'Time',
    stepTitle: 'Title',
    template: 'Template',
    noTemplate: 'None',
    step: (n) => `Step ${n}`,
    removeStep: (n) => `Remove step ${n}`,
    addStep: 'Add step',
    suggestNoResponse: 'When this step is completed without a reply, suggest the status “No reply”',
    cancelWhen: 'Cancels the pending ones when',
    cancelInbound: 'An interaction is received',
    cancelStageLeft: 'The deal changes stage',
    simulator: 'Simulator: if the trigger (or the meeting date) is on',
    simulated: 'Simulated dates',
    simulatedAt: (day, time) => `${day} at ${time}`,
    saved: 'Rule saved',
    delete: 'Delete rule',
    confirmDelete: 'Delete this rule? The reminders already created remain.',
    deleted: 'Rule deleted',
  },

  templates: {
    title: 'Message templates',
    intro:
      'Use the variables to personalize. If any lead data is missing, the WhatsApp button stays blocked until it is filled in.',
    active: 'Active',
    inactive: 'Disabled',
    edit: 'Edit',
    newTemplate: 'New template',
    editTemplate: 'Edit template',
    name: 'Name',
    key: 'Key',
    keyHelp: 'Used by the follow-up rules (e.g. followup_1).',
    channel: 'Channel',
    channels: { whatsapp: 'WhatsApp', email: 'Email', instagram: 'Instagram' },
    message: 'Message',
    insertVariable: 'Insert variable',
    preview: 'Preview with the lead',
    noLeads: 'No leads for the preview.',
    emptyPreview: 'Write the message to see the preview.',
    missing: (vars) =>
      `Missing data: ${vars}. Because of that, “Open WhatsApp” is blocked for this lead.`,
    saved: 'Template saved',
    delete: 'Delete',
    confirmDelete: 'Delete this template?',
    deleted: 'Template deleted',
  },

  google: {
    title: 'Google Calendar',
    intro:
      'Every open reminder becomes an event in the “Lacus CRM – Follow-ups” calendar. Completing or canceling it deletes the event.',
    flash: {
      connected: 'Google Calendar connected.',
      denied: 'You canceled the authorization on Google.',
      invalid: 'The connection expired or was invalid. Try again.',
      scope: 'The calendar permission is missing. Tick the option when authorizing.',
      error: 'Could not complete the connection. Try again.',
      preview: 'Available in production only.',
      not_configured: 'Google credentials are not configured yet (see docs/GOOGLE.md).',
    },
    status: 'Status:',
    connected: 'Connected',
    connectedAs: (email) => `Connected (${email})`,
    needsReauth: 'Needs reconnecting',
    disconnected: 'Disconnected',
    summary: (pending, errors) =>
      `Calendar: Lacus CRM – Follow-ups · ${enNumber(pending)} pending · ${enNumber(errors)} failed`,
    lastError: (raw) => `Last Google error: ${raw}`,
    productionOnly:
      'Available in production only (the Google connection uses fixed return addresses).',
    notConfigured: (doc) => (
      <>The Google credentials are not configured yet. The step-by-step guide is in {doc}.</>
    ),
    connect: 'Connect Google Calendar',
    reconnect: 'Reconnect',
    resync: 'Resync everything',
    resynced: (synced, deleted, errors) =>
      `Resynced: ${enNumber(synced)} updated, ${enNumber(deleted)} removed, ${enNumber(errors)} ${errors === 1 ? 'error' : 'errors'}.`,
    disconnect: 'Disconnect',
    confirmDisconnect:
      'Disconnect Google Calendar? The events already created stay in your calendar.',
    disconnectedToast: 'Disconnected',
    minutesInvalid: 'Use whole minutes separated by commas',
    minutes: 'Calendar notifications (minutes before)',
    minutesHelp:
      'E.g. 10, 0 notifies 10 minutes before and at the event time. Applies to new or updated events.',
    saveMinutes: 'Save notifications',
    minutesSaved: 'Default reminders saved',
  },

  profile: {
    title: 'Profile',
    intro: 'Name, signature and portfolio used in the template variables.',
    name: 'Name',
    portfolioUrl: 'Portfolio link',
    signature: 'Signature',
    save: 'Save profile',
    saved: 'Profile saved',
  },

  tokens: {
    title: 'API tokens and connectors',
    intro:
      'Personal access tokens (PAT) for Claude Code, scripts and the routine. The full text is shown only once; the database keeps just the hash.',
    scope: {
      read: 'Read leads, deals and reminders',
      write: 'Change the CRM (includes reading)',
      prospecting: 'Queue and API usage (prospecting routine)',
    },
    name: 'Token name',
    namePlaceholder: 'Prospecting routine',
    expiry: 'Expiration',
    days: (n) => `${n} days`,
    oneYear: '1 year',
    noExpiry: 'No expiration',
    scopes: 'Scopes',
    create: 'Create token',
    copyNow: 'Copy it now: this token will not be shown again.',
    copyToken: 'Copy token',
    alreadyCopied: 'I copied it',
    copy: 'Copy',
    copyWhat: (what) => `Copy ${what}`,
    copied: 'Copied',
    copyFailed: 'Could not copy',
    columns: { name: 'Name', token: 'Token', lastUsed: 'Last used' },
    never: 'Never',
    revoke: 'Revoke',
    revokeToken: (name) => `Revoke ${name}`,
    revokeConnector: (name) => `Revoke connector ${name}`,
    tokenRevoked: 'Token revoked',
    connectorRevoked: 'Connector revoked',
    revoked: 'Revoked',
    expired: 'Expired',
    empty: 'No tokens created.',
    howTo: 'How to use',
    reference: (url, doc) => (
      <>
        API reference: {url}. Full guide in {doc}.
      </>
    ),
    connectors: 'Authorized connectors (OAuth)',
    since: (when) => `since ${when}`,
    noConnectors:
      'No authorized connectors. The claude.ai connectors show up here after the first access (see docs/ROUTINE.md).',
  },

  data: {
    title: 'Data',
    importCsv: 'Import CSV',
    exportCsv: 'Export CSV',
    privacyTitle: 'LGPD and opt-out',
    privacy:
      'Anyone who asks to stop receiving messages becomes “Do not contact”: open reminders are canceled, open deals become lost and the lead enters the suppression list. Deleting a lead also suppresses it, so a new import or the prospecting routine does not create it again. The list only keeps the Google Maps identifier and hashes (SHA-256) of the phone and of name + region, never the data as text.',
    suppression: 'Suppression list',
    when: 'When',
    reason: 'Reason',
    identifier: 'Identifier',
    phoneHash: 'phone (hash)',
    nameHash: 'name + region (hash)',
    showing: (n) => `Showing the ${enNumber(n)} most recent.`,
    empty: 'No items in the suppression list.',
  },

  appearance: {
    title: 'Appearance',
    intro:
      'Language, theme and table density. The default density is comfortable on phones and compact on desktop.',
    language: 'Language',
    languageFailed: 'Could not change the language. Try again.',
    designSystem: 'Design guide: colors, typography, components and states, in both themes.',
    openDesignSystem: 'Open the Design System',
  },

  about: { title: 'About' },
} satisfies typeof ptBR;

export const settings = { 'pt-BR': ptBR, en };
