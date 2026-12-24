import { type ReactNode } from 'react';

import { enNumber, ptNumber } from '../number';

/**
 * Home screen ("Resumo").
 */
const ptBR = {
  title: 'Resumo',
  loading: 'Carregando o painel',
  what: 'o painel',
  empty: {
    title: 'Ainda não há leads',
    action: 'Importar leads',
    text: 'Importe a planilha de leads ou crie o primeiro lead; o painel se preenche sozinho.',
  },
  filters: {
    period: 'Período',
    niche: 'Nicho',
    region: 'Região',
    allNiches: 'Todos',
    allRegions: 'Todas',
    includeSnoozed: 'Incluir negociações adiadas',
    updating: 'Atualizando…',
  },
  alerts: {
    label: 'Alertas',
    queueErrors: (n: number) =>
      `${ptNumber(n)} ${n === 1 ? 'item da fila de prospecção está' : 'itens da fila de prospecção estão'} com erro.`,
    overBudget: (requests: number, budget: number) =>
      `O uso da API de Places hoje (${ptNumber(requests)}) passou do orçamento diário (${ptNumber(budget)}).`,
    seeQueue: 'Ver fila',
  },
  kpis: {
    since: {
      '7': 'nos últimos 7 dias',
      '30': 'nos últimos 30 dias',
      '90': 'nos últimos 90 dias',
      'all': 'em todo o período',
    },
    newLeads: 'Leads novos',
    contacted: 'Abordados',
    responseRate: 'Taxa de resposta',
    responseHint: (replied: number, contacted: number) =>
      `${ptNumber(replied)} de ${ptNumber(contacted)} abordados`,
    winRate: 'Taxa de ganho',
    winHint: (won: number, lost: number) =>
      `${ptNumber(won)} ${won === 1 ? 'ganho' : 'ganhos'} · ${ptNumber(lost)} ${lost === 1 ? 'perdido' : 'perdidos'}`,
    openValue: 'Valor em aberto',
    openHint: (weighted: string, deals: number) =>
      `Ponderado ${weighted} · ${ptNumber(deals)} ${deals === 1 ? 'negociação' : 'negociações'}`,
    avgScore: 'Score médio',
    avgScoreHint: 'novos e a abordar',
  },
  followups: {
    title: 'Follow-ups',
    seeAll: 'Ver todos',
    none: 'Nenhum follow-up pendente para os próximos 7 dias.',
    overdue: 'Atrasados',
    today: 'Hoje',
    next7: 'Próximos 7 dias',
    bandEmpty: 'Nada por aqui.',
    seeBand: (n: number) => `Ver os ${ptNumber(n)} desta faixa`,
    seeResumes: (n: number) =>
      `Ver no funil mais ${ptNumber(n)} ${n === 1 ? 'retomada' : 'retomadas'}`,
  },
  resume: {
    title: 'Retomar negociação',
    today: 'Retomada hoje',
    on: (date: string) => `Retomada em ${date}`,
    open: 'Abrir negociação',
    reactivate: 'Reativar agora',
    reactivated: 'Negociação reativada.',
  },
  bestNext: {
    title: 'Melhores próximos',
    empty: 'Nenhum lead novo ou a abordar com esses filtros.',
    approach: 'Abordar',
    approachLead: (name: string) => `Abordar ${name}`,
    priority: (n: number) => `prioridade ${n}`,
  },
  funnel: {
    title: 'Funil',
    empty: 'Nenhuma negociação ainda. Crie uma a partir de um lead.',
    chart: 'Negociações por etapa, com quantidade e valor',
    conversion: 'Conversão por etapa',
  },
  prospecting: {
    title: 'Prospecção',
    openQueue: 'Abrir fila',
    requestsToday: (n: ReactNode, budget: number) => (
      <>
        {n} / {ptNumber(budget)} requisições hoje
      </>
    ),
    overBudget: 'Acima do orçamento',
    progress: 'Requisições de hoje',
    progressValue: (n: number, budget: number) => `${ptNumber(n)} de ${ptNumber(budget)}`,
    savedToday: (n: number) => `${ptNumber(n)} ${n === 1 ? 'lead gravado' : 'leads gravados'} hoje`,
    chart: 'Requisições por dia nos últimos 14 dias; a linha tracejada é o orçamento diário',
    chartNote: 'Últimos 14 dias (tracejado: orçamento diário)',
    queue: { pending: 'Pendentes', done: 'Feitas', error: 'Com erro', skipped: 'Puladas' },
    next: 'Próximo da fila: ',
    nextItem: (niche: string, region: string) => `${niche} em ${region}`,
    queueEmpty: 'fila vazia',
  },
  distributions: {
    title: 'Distribuição dos leads',
    empty: 'Nenhum lead entrou neste período com esses filtros.',
    byStatus: 'Por status',
    byScore: 'Por faixa de score',
    byNiche: 'Por nicho (top 10)',
    byRegion: 'Por região (top 10)',
    leadsByStatus: 'Leads por status',
    leadsByScore: 'Leads por faixa de score',
    leadsByNiche: 'Leads por nicho',
    leadsByRegion: 'Leads por região',
    high: (from: number) => `Alto (${from}+)`,
    mid: (from: number, to: number) => `Médio (${from}–${to})`,
    low: (below: number) => `Baixo (<${below})`,
  },
  activity: {
    title: 'Atividade recente',
    region: 'Atividade recente, rolável',
    empty: 'Nada registrado ainda.',
    moved: (from: string, to: string, source: string) => `${from} → ${to} (${source})`,
    entered: (to: string, source: string) => `Entrou em ${to} (${source})`,
    autoLead: (lead: ReactNode) => <>Lead da prospecção automática: {lead}</>,
  },
  charts: {
    total: 'Total',
    requests: 'Requisições',
    item: 'Item',
    value: 'Valor',
    day: 'Dia',
  },
};

const en = {
  title: 'Overview',
  loading: 'Loading the dashboard',
  what: 'the dashboard',
  empty: {
    title: 'No leads yet',
    action: 'Import leads',
    text: 'Import the leads spreadsheet or create the first lead; the dashboard fills itself in.',
  },
  filters: {
    period: 'Period',
    niche: 'Niche',
    region: 'Region',
    allNiches: 'All',
    allRegions: 'All',
    includeSnoozed: 'Include snoozed deals',
    updating: 'Updating…',
  },
  alerts: {
    label: 'Alerts',
    queueErrors: (n) =>
      `${enNumber(n)} ${n === 1 ? 'item in the prospecting queue has' : 'items in the prospecting queue have'} an error.`,
    overBudget: (requests, budget) =>
      `Today's Places API usage (${enNumber(requests)}) is over the daily budget (${enNumber(budget)}).`,
    seeQueue: 'See queue',
  },
  kpis: {
    since: {
      '7': 'in the last 7 days',
      '30': 'in the last 30 days',
      '90': 'in the last 90 days',
      'all': 'all time',
    },
    newLeads: 'New leads',
    contacted: 'Contacted',
    responseRate: 'Reply rate',
    responseHint: (replied, contacted) =>
      `${enNumber(replied)} of ${enNumber(contacted)} contacted`,
    winRate: 'Win rate',
    winHint: (won, lost) => `${enNumber(won)} won · ${enNumber(lost)} lost`,
    openValue: 'Open value',
    openHint: (weighted, deals) =>
      `Weighted ${weighted} · ${enNumber(deals)} ${deals === 1 ? 'deal' : 'deals'}`,
    avgScore: 'Average score',
    avgScoreHint: 'new and to contact',
  },
  followups: {
    title: 'Follow-ups',
    seeAll: 'See all',
    none: 'No follow-ups due in the next 7 days.',
    overdue: 'Overdue',
    today: 'Today',
    next7: 'Next 7 days',
    bandEmpty: 'Nothing here.',
    seeBand: (n) => `See all ${enNumber(n)} in this group`,
    seeResumes: (n) =>
      `See ${enNumber(n)} more ${n === 1 ? 'deal' : 'deals'} to resume in the pipeline`,
  },
  resume: {
    title: 'Resume deal',
    today: 'Resumes today',
    on: (date) => `Resumes on ${date}`,
    open: 'Open deal',
    reactivate: 'Reactivate now',
    reactivated: 'Deal reactivated.',
  },
  bestNext: {
    title: 'Best next leads',
    empty: 'No new or to-contact leads match these filters.',
    approach: 'Contact',
    approachLead: (name) => `Contact ${name}`,
    priority: (n) => `priority ${n}`,
  },
  funnel: {
    title: 'Pipeline',
    empty: 'No deals yet. Create one from a lead.',
    chart: 'Deals by stage, with count and value',
    conversion: 'Conversion by stage',
  },
  prospecting: {
    title: 'Prospecting',
    openQueue: 'Open queue',
    requestsToday: (n, budget) => (
      <>
        {n} / {enNumber(budget)} requests today
      </>
    ),
    overBudget: 'Over budget',
    progress: "Today's requests",
    progressValue: (n, budget) => `${enNumber(n)} of ${enNumber(budget)}`,
    savedToday: (n) => `${enNumber(n)} ${n === 1 ? 'lead' : 'leads'} saved today`,
    chart: 'Requests per day over the last 14 days; the dashed line is the daily budget',
    chartNote: 'Last 14 days (dashed: daily budget)',
    queue: { pending: 'Pending', done: 'Done', error: 'Failed', skipped: 'Skipped' },
    next: 'Next in the queue: ',
    nextItem: (niche, region) => `${niche} in ${region}`,
    queueEmpty: 'empty queue',
  },
  distributions: {
    title: 'Lead distribution',
    empty: 'No leads came in during this period with these filters.',
    byStatus: 'By status',
    byScore: 'By score band',
    byNiche: 'By niche (top 10)',
    byRegion: 'By region (top 10)',
    leadsByStatus: 'Leads by status',
    leadsByScore: 'Leads by score band',
    leadsByNiche: 'Leads by niche',
    leadsByRegion: 'Leads by region',
    high: (from) => `High (${from}+)`,
    mid: (from, to) => `Medium (${from}–${to})`,
    low: (below) => `Low (<${below})`,
  },
  activity: {
    title: 'Recent activity',
    region: 'Recent activity, scrollable',
    empty: 'Nothing recorded yet.',
    moved: (from, to, source) => `${from} → ${to} (${source})`,
    entered: (to, source) => `Entered ${to} (${source})`,
    autoLead: (lead) => <>Lead from automatic prospecting: {lead}</>,
  },
  charts: {
    total: 'Total',
    requests: 'Requests',
    item: 'Item',
    value: 'Value',
    day: 'Day',
  },
} satisfies typeof ptBR;

export const dashboard = { 'pt-BR': ptBR, en };
