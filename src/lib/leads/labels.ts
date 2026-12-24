/**
 * Pt-BR labels of the lead enums (SPEC 4.2 and the spreadsheet). They are data:
 * the CSV and the form values use them. The screen shows `m.labels`
 * (src/lib/i18n/messages/labels.ts), whose pt-BR side is built from these
 * maps.
 */
export const statusLabel = {
  new: 'Novo',
  to_contact: 'A abordar',
  contacted: 'Abordado',
  no_response: 'Sem resposta',
  replied: 'Respondeu',
  negotiating: 'Em negociação',
  client: 'Cliente',
  lost: 'Perdido',
  discarded: 'Descartado',
} as const;
export type ContactStatus = keyof typeof statusLabel;
export const contactStatuses = Object.keys(statusLabel) as ContactStatus[];

export const siteLabel = {
  none: 'Não tem',
  social_only: 'Só rede social',
  bad: 'Ruim',
  good: 'Bom',
  unknown: 'Não avaliado',
} as const;
export type WebsiteStatus = keyof typeof siteLabel;
export const websiteStatuses = Object.keys(siteLabel) as WebsiteStatus[];

/**
 * Lead origin (SPEC 4.2): where the contact came from. Single source of the
 * labels (the i18n work, issue #9, translates from here). The order follows the
 * `lead_origin` enum. To add an option, see docs/DECISIONS.md ("Lead origin").
 */
export const originLabel = {
  prospecting_automatic: 'Prospecção (automática)',
  prospecting_manual: 'Prospecção (manual)',
  referral: 'Indicação de outros clientes',
  getninjas: 'GetNinjas',
  website: 'Site',
  instagram: 'Instagram',
  other: 'Outro',
  unknown: 'Não informada',
} as const;
export type LeadOrigin = keyof typeof originLabel;
export const leadOrigins = Object.keys(originLabel) as [LeadOrigin, ...LeadOrigin[]];

export const ticketLabel = { high: 'Alto', medium: 'Médio', low: 'Baixo' } as const;

export const interactionTypes = [
  'whatsapp',
  'call',
  'email',
  'instagram_dm',
  'in_person',
  'meeting',
  'proposal',
  'note',
] as const;
export const interactionLabel = {
  whatsapp: 'WhatsApp',
  call: 'Ligação',
  email: 'E-mail',
  instagram_dm: 'Instagram',
  in_person: 'Presencial',
  meeting: 'Reunião',
  proposal: 'Proposta',
  note: 'Nota',
  system: 'Sistema',
} as const;
export const directionLabel = {
  outbound: 'Enviada por mim',
  inbound: 'Recebida',
  internal: 'Interna',
} as const;
export const outcomeLabel = {
  no_answer: 'Sem resposta',
  replied: 'Respondeu',
  interested: 'Interessado',
  not_interested: 'Sem interesse',
  asked_later: 'Pediu para retomar depois',
  meeting_set: 'Reunião marcada',
  proposal_requested: 'Pediu proposta',
  opt_out: 'Pediu para não ser contatado',
} as const;
