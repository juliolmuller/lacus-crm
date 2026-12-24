import { enNumber, ptNumber } from '../number';

/**
 * Words used all over the app and the texts of the UI primitives.
 */
const ptBR = {
  appDescription: 'CRM de prospecção da Lacus Solutions',
  homeLink: 'Lacus CRM, início',
  rights: 'Todos os direitos reservados.',

  save: 'Salvar',
  cancel: 'Cancelar',
  close: 'Fechar',
  tryAgain: 'Tentar novamente',
  loading: 'Carregando',

  moneyInputHint: 'Formato: 1.500,00',
  dateInputHint: 'Formato: dd/mm/aaaa',
  integerInputHint: 'Só números, ex.: 1500',

  loadFailed: (what: string) => `Não foi possível carregar ${what}`,
  loadFailedHint: 'Verifique a conexão com o banco e tente novamente.',

  notifications: 'Notificações',
  sortable: {
    instructions:
      'Para mudar a ordem, pressione espaço. Use as setas para mover, espaço para soltar e Esc para cancelar.',
    start: (item: string, position: number, total: number) =>
      `Pegou ${item}, posição ${ptNumber(position)} de ${ptNumber(total)}.`,
    over: (item: string, position: number, total: number) =>
      `${item} sobre a posição ${ptNumber(position)} de ${ptNumber(total)}.`,
    dropped: (item: string, position: number, total: number) =>
      `${item} solto na posição ${ptNumber(position)} de ${ptNumber(total)}.`,
    canceled: (item: string) => `Movimento cancelado. ${item} voltou ao lugar.`,
  },

  backdated: 'Data retroativa',
  recordedAt: (when: string) => `Registrado em ${when}`,
  scoreBadge: {
    high: (score: number) => `Score alto: ${score}`,
    mid: (score: number) => `Score médio: ${score}`,
    low: (score: number) => `Score baixo: ${score}`,
  },
  sync: { synced: 'Sincronizado', pending: 'Pendente', error: 'Erro de sincronização' },

  theme: {
    label: 'Tema',
    system: 'Sistema',
    dark: 'Escuro',
    light: 'Claro',
  },
  density: {
    label: 'Densidade',
    comfortable: 'Confortável',
    compact: 'Compacto',
  },
};

const en = {
  appDescription: 'Lacus Solutions prospecting CRM',
  homeLink: 'Lacus CRM, home',
  rights: 'All rights reserved.',

  save: 'Save',
  cancel: 'Cancel',
  close: 'Close',
  tryAgain: 'Try again',
  loading: 'Loading',

  moneyInputHint: 'Format: 1.500,00',
  dateInputHint: 'Format: dd/mm/yyyy',
  integerInputHint: 'Digits only, e.g. 1500',

  loadFailed: (what) => `Could not load ${what}`,
  loadFailedHint: 'Check the database connection and try again.',

  notifications: 'Notifications',
  sortable: {
    instructions:
      'To change the order, press space. Use the arrow keys to move, space to drop and Esc to cancel.',
    start: (item, position, total) =>
      `Picked up ${item}, position ${enNumber(position)} of ${enNumber(total)}.`,
    over: (item, position, total) =>
      `${item} is over position ${enNumber(position)} of ${enNumber(total)}.`,
    dropped: (item, position, total) =>
      `${item} dropped at position ${enNumber(position)} of ${enNumber(total)}.`,
    canceled: (item) => `Move canceled. ${item} went back to its place.`,
  },

  backdated: 'Backdated',
  recordedAt: (when) => `Recorded on ${when}`,
  scoreBadge: {
    high: (score) => `High score: ${score}`,
    mid: (score) => `Medium score: ${score}`,
    low: (score) => `Low score: ${score}`,
  },
  sync: { synced: 'Synced', pending: 'Pending', error: 'Sync error' },

  theme: {
    label: 'Theme',
    system: 'System',
    dark: 'Dark',
    light: 'Light',
  },
  density: {
    label: 'Density',
    comfortable: 'Comfortable',
    compact: 'Compact',
  },
} satisfies typeof ptBR;

export const common = { 'pt-BR': ptBR, en };
