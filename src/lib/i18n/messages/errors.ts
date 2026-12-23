/**
 * Rule errors of the services (`DomainError`) and generic failures. The pt-BR
 * text of a rule error is also its `message`, which REST and MCP forward: do
 * not reword it without treating it as an API change.
 */
const ptBR = {
  generic: 'Não foi possível concluir. Tente de novo.',
  offline: 'Sem conexão. Tente de novo.',
  offlineShort: 'Sem conexão',
  unknown: 'Erro',
  unauthorized: 'Não autorizado',

  leadNotFound: 'Lead não encontrado',
  leadNotFoundForDeal: 'Lead não encontrado.',
  nicheOrRegionMissing: 'Nicho ou região inexistente',
  leadAlreadyDnc: 'Lead já está como Não contatar',
  nameMismatch: 'O nome digitado não confere',
  leadDnc: 'Este lead está marcado como Não contatar.',

  dealNotFound: 'Negociação não encontrada.',
  dealNotFoundForLead: 'Negociação não encontrada para este lead.',
  openDealExists: 'Este lead já tem uma negociação aberta.',
  onlyOpenDealsSnooze: 'Só negociações abertas podem ser adiadas.',
  useCloseDialog: 'Use o diálogo de Ganho ou Perdido.',

  stageNotFound: 'Etapa não encontrada.',
  moveDealsBeforeArchive: 'Mova as negociações desta etapa antes de arquivar.',
  keepWonAndLostStages: 'É preciso manter uma etapa de Ganho e uma de Perdido.',

  reminderNotFound: 'Lembrete não encontrado.',
  reminderClosed: 'Este lembrete já foi encerrado.',

  invalidDate: 'Data inválida.',
  resumeDateRequired: 'Informe a data de retomada.',
  resumeDatePast: 'A data de retomada precisa ser depois de hoje.',
  resumeDateTooFar: 'A data de retomada pode ser no máximo daqui a um ano.',

  yellowBelowGreen: 'O limiar amarelo precisa ser menor que o verde',
};

export type ErrorKey = keyof typeof ptBR;

const en = {
  generic: 'Could not finish. Try again.',
  offline: 'No connection. Try again.',
  offlineShort: 'No connection',
  unknown: 'Error',
  unauthorized: 'Not authorized',

  leadNotFound: 'Lead not found',
  leadNotFoundForDeal: 'Lead not found.',
  nicheOrRegionMissing: 'That niche or region does not exist',
  leadAlreadyDnc: 'This lead is already marked as Do not contact',
  nameMismatch: 'The name you typed does not match',
  leadDnc: 'This lead is marked as Do not contact.',

  dealNotFound: 'Deal not found.',
  dealNotFoundForLead: 'Deal not found for this lead.',
  openDealExists: 'This lead already has an open deal.',
  onlyOpenDealsSnooze: 'Only open deals can be snoozed.',
  useCloseDialog: 'Use the Won or Lost dialog.',

  stageNotFound: 'Stage not found.',
  moveDealsBeforeArchive: 'Move the deals out of this stage before archiving it.',
  keepWonAndLostStages: 'You need to keep one Won stage and one Lost stage.',

  reminderNotFound: 'Reminder not found.',
  reminderClosed: 'This reminder is already closed.',

  invalidDate: 'Invalid date.',
  resumeDateRequired: 'Enter the resume date.',
  resumeDatePast: 'The resume date must be after today.',
  resumeDateTooFar: 'The resume date can be at most one year from now.',

  yellowBelowGreen: 'The yellow threshold must be lower than the green one',
} satisfies typeof ptBR;

export const errors = { 'pt-BR': ptBR, en };
