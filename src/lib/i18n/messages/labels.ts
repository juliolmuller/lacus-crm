import {
  directionLabel,
  interactionLabel,
  originLabel,
  outcomeLabel,
  siteLabel,
  statusLabel,
  ticketLabel,
} from '@/lib/leads/labels';

type Labels<T> = Record<keyof T, string>;

/**
 * Names of the enums and fields shown across the app. The pt-BR names of the
 * lead enums come from `src/lib/leads/labels.ts`, where they are also data (CSV
 * cells, form values).
 */
const ptBR = {
  status: statusLabel as Labels<typeof statusLabel>,
  site: siteLabel as Labels<typeof siteLabel>,
  origin: originLabel as Labels<typeof originLabel>,
  ticket: ticketLabel as Labels<typeof ticketLabel>,
  interaction: interactionLabel as Labels<typeof interactionLabel>,
  direction: directionLabel as Labels<typeof directionLabel>,
  outcome: outcomeLabel as Labels<typeof outcomeLabel>,

  /**
   * Who made a move, by `actor_source`.
   */
  source: {
    ui: 'por mim',
    mcp: 'pelo MCP',
    rule: 'por regra',
    import: 'importação',
    prospecting: 'prospecção',
  },
  /**
   * Reasons `findDuplicates` returns (stable text, part of the API output).
   */
  duplicateReason: {
    'place_id': 'place_id',
    'telefone': 'telefone',
    'nome + região': 'nome + região',
  },

  period: { '7': '7 dias', '30': '30 dias', '90': '90 dias', 'all': 'Tudo' },
  reminderSnooze: {
    '1h': 'Daqui a 1 hora',
    'tomorrow': 'Amanhã, 9h30',
    'plus2bd': '+2 dias úteis, 9h30',
  },
  dealSnooze: { '1w': 'Em 1 semana', '1m': 'Em 1 mês', '3m': 'Em 3 meses' },

  /**
   * Columns of the leads table.
   */
  tableColumn: {
    score: 'Score',
    name: 'Nome',
    niche: 'Nicho',
    region: 'Região',
    status: 'Status',
    site: 'Site',
    rating: 'Nota/Avaliações',
    whatsapp: 'WhatsApp',
    nextAction: 'Próxima ação',
    contact: 'Último contato',
    priority: 'Prioridade',
  },
  /**
   * The spreadsheet fields, by `COLUMNS` key (src/lib/leads/csv.ts).
   */
  leadField: {
    id: 'ID',
    name: 'Nome do negócio',
    niche: 'Nicho',
    place: 'Cidade / bairro',
    phone: 'Telefone',
    hasWhatsapp: 'WhatsApp',
    email: 'E-mail',
    decisionMakerContact: 'Contato direto com o decisor',
    websiteUrl: 'Site atual',
    websiteStatus: 'Situação do site',
    instagram: 'Instagram',
    otherSocials: 'Outras redes sociais',
    mapsUrl: 'Link no Google Maps',
    mapsRating: 'Nota no Maps',
    mapsReviews: 'Nº de avaliações no Maps',
    ownerRepliesReviews: 'Dono responde avaliações',
    complaints: 'Reclamações (Maps ou Reclame Aqui)',
    cnpjOpenedAt: 'Data de abertura (CNPJ)',
    yearsInBusiness: 'Anos de mercado',
    companySize: 'Porte (MEI, ME, EPP)',
    hasActiveAds: 'Anúncios ativos (Meta ou Google)',
    instagramActive: 'Instagram atualizado',
    strongLocalCompetition: 'Concorrência local com site forte',
    ticket: 'Ticket do nicho',
    score: 'Score (0 a 100)',
    contactStatus: 'Status do contato',
    lastContactAt: 'Data do contato',
    channel: 'Canal',
    responseOrObjection: 'Resposta ou objeção',
    nextAction: 'Próxima ação',
    proposalValue: 'Valor da proposta (R$)',
    notes: 'Observações',
    includedAt: 'Data de inclusão',
    placeId: 'Place ID (Google Maps)',
    address: 'Endereço (Maps)',
    mapsCategory: 'Categoria no Maps',
    digitalSignals: 'Sinais de interesse digital',
    businessSummary: 'Resumo do negócio',
    pitch: 'Argumento de abordagem',
    origin: 'Origem',
    // columns of the other files
    priority: 'Prioridade',
    sessionUrl: 'Link da sessão',
  },
};

const en = {
  status: {
    new: 'New',
    to_contact: 'To contact',
    contacted: 'Contacted',
    no_response: 'No reply',
    replied: 'Replied',
    negotiating: 'Negotiating',
    client: 'Client',
    lost: 'Lost',
    discarded: 'Discarded',
  },
  site: {
    none: 'None',
    social_only: 'Social media only',
    bad: 'Poor',
    good: 'Good',
    unknown: 'Not assessed',
  },
  origin: {
    prospecting_automatic: 'Prospecting (automatic)',
    prospecting_manual: 'Prospecting (manual)',
    referral: 'Referral from other clients',
    getninjas: 'GetNinjas',
    website: 'Website',
    instagram: 'Instagram',
    other: 'Other',
    unknown: 'Not provided',
  },
  ticket: { high: 'High', medium: 'Medium', low: 'Low' },
  interaction: {
    whatsapp: 'WhatsApp',
    call: 'Call',
    email: 'Email',
    instagram_dm: 'Instagram',
    in_person: 'In person',
    meeting: 'Meeting',
    proposal: 'Proposal',
    note: 'Note',
    system: 'System',
  },
  direction: { outbound: 'Sent by me', inbound: 'Received', internal: 'Internal' },
  outcome: {
    no_answer: 'No answer',
    replied: 'Replied',
    interested: 'Interested',
    not_interested: 'Not interested',
    asked_later: 'Asked to resume later',
    meeting_set: 'Meeting scheduled',
    proposal_requested: 'Asked for a proposal',
    opt_out: 'Asked not to be contacted',
  },

  source: {
    ui: 'by me',
    mcp: 'via MCP',
    rule: 'by rule',
    import: 'import',
    prospecting: 'prospecting',
  },
  duplicateReason: {
    'place_id': 'place_id',
    'telefone': 'phone',
    'nome + região': 'name + region',
  },

  period: { '7': '7 days', '30': '30 days', '90': '90 days', 'all': 'All' },
  reminderSnooze: {
    '1h': 'In 1 hour',
    'tomorrow': 'Tomorrow, 9:30 AM',
    'plus2bd': '+2 business days, 9:30 AM',
  },
  dealSnooze: { '1w': 'In 1 week', '1m': 'In 1 month', '3m': 'In 3 months' },

  tableColumn: {
    score: 'Score',
    name: 'Name',
    niche: 'Niche',
    region: 'Region',
    status: 'Status',
    site: 'Website',
    rating: 'Rating/Reviews',
    whatsapp: 'WhatsApp',
    nextAction: 'Next action',
    contact: 'Last contact',
    priority: 'Priority',
  },
  leadField: {
    id: 'ID',
    name: 'Business name',
    niche: 'Niche',
    place: 'City / neighborhood',
    phone: 'Phone',
    hasWhatsapp: 'WhatsApp',
    email: 'Email',
    decisionMakerContact: 'Decision-maker direct contact',
    websiteUrl: 'Current website',
    websiteStatus: 'Website status',
    instagram: 'Instagram',
    otherSocials: 'Other social networks',
    mapsUrl: 'Google Maps link',
    mapsRating: 'Maps rating',
    mapsReviews: 'Maps review count',
    ownerRepliesReviews: 'Owner replies to reviews',
    complaints: 'Complaints (Maps or Reclame Aqui)',
    cnpjOpenedAt: 'Opening date (CNPJ)',
    yearsInBusiness: 'Years in business',
    companySize: 'Company size (MEI, ME, EPP)',
    hasActiveAds: 'Active ads (Meta or Google)',
    instagramActive: 'Instagram up to date',
    strongLocalCompetition: 'Local competition with a strong website',
    ticket: 'Niche ticket',
    score: 'Score (0 to 100)',
    contactStatus: 'Contact status',
    lastContactAt: 'Contact date',
    channel: 'Channel',
    responseOrObjection: 'Response or objection',
    nextAction: 'Next action',
    proposalValue: 'Proposal value (R$)',
    notes: 'Notes',
    includedAt: 'Date added',
    placeId: 'Place ID (Google Maps)',
    address: 'Address (Maps)',
    mapsCategory: 'Maps category',
    digitalSignals: 'Digital interest signals',
    businessSummary: 'Business summary',
    pitch: 'Approach pitch',
    origin: 'Origin',
    priority: 'Priority',
    sessionUrl: 'Session link',
  },
} satisfies typeof ptBR;

export const labels = { 'pt-BR': ptBR, en };
