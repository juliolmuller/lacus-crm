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

  loadFailed: (what: string) => `Não foi possível carregar ${what}`,
  loadFailedHint: 'Verifique a conexão com o banco e tente novamente.',

  underConstruction: 'Em construção',
  comesInPhase: (phase: number) => `Esta tela chega na fase ${phase} do projeto.`,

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

  loadFailed: (what) => `Could not load ${what}`,
  loadFailedHint: 'Check the database connection and try again.',

  underConstruction: 'Under construction',
  comesInPhase: (phase) => `This screen arrives in phase ${phase} of the project.`,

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
