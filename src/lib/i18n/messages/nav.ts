import { enNumber, ptNumber } from '../number';

/**
 * App shell: navigation, command palette, Google notice and sign out.
 */
const ptBR = {
  main: 'Principal',
  secondary: 'Secundária',
  items: {
    overview: 'Resumo',
    funnel: 'Funil',
    leads: 'Leads',
    calendar: 'Calendário',
    automation: 'Automação',
    more: 'Mais',
    settings: 'Configurações',
  },
  appearance: 'Aparência',
  expand: 'Expandir menu',
  collapse: 'Recolher menu',
  search: 'Buscar',
  searchShortcut: 'Buscar (Ctrl+K)',
  signOut: 'Sair',

  palette: {
    label: 'Paleta de comandos',
    placeholder: 'Buscar lead por nome, telefone ou bairro…',
    empty: 'Nada encontrado.',
    leads: 'Leads',
    doNotContact: 'Não contatar',
    actions: 'Ações rápidas',
    newLead: 'Novo lead',
  },
  /**
   * Extra search terms of the palette (old or entity names), besides the label.
   */
  keywords: {
    calendar: ['lembretes', 'lembretes de hoje', 'agenda'],
    automation: ['fila', 'rotina', 'prospecção'],
  },

  google: {
    needsReauth:
      'O Google Calendar precisa ser reconectado. Seus lembretes continuam salvos e sincronizam de novo depois.',
    unsynced: (n: number) =>
      `${ptNumber(n)} ${n === 1 ? 'lembrete não sincronizou' : 'lembretes não sincronizaram'} com o Google Calendar.`,
    reconnect: 'Reconectar',
    details: 'Ver detalhes',
  },
};

const en = {
  main: 'Main',
  secondary: 'Secondary',
  items: {
    overview: 'Overview',
    funnel: 'Pipeline',
    leads: 'Leads',
    calendar: 'Calendar',
    automation: 'Automation',
    more: 'More',
    settings: 'Settings',
  },
  appearance: 'Appearance',
  expand: 'Expand menu',
  collapse: 'Collapse menu',
  search: 'Search',
  searchShortcut: 'Search (Ctrl+K)',
  signOut: 'Sign out',

  palette: {
    label: 'Command palette',
    placeholder: 'Search leads by name, phone or neighborhood…',
    empty: 'Nothing found.',
    leads: 'Leads',
    doNotContact: 'Do not contact',
    actions: 'Quick actions',
    newLead: 'New lead',
  },
  keywords: {
    calendar: ["today's reminders", 'todays reminders', 'agenda'],
    automation: ['queue', 'routine', 'prospecting'],
  },

  google: {
    needsReauth:
      'Google Calendar needs to be reconnected. Your reminders stay saved and will sync again afterwards.',
    unsynced: (n) =>
      `${enNumber(n)} ${n === 1 ? 'reminder did not sync' : 'reminders did not sync'} with Google Calendar.`,
    reconnect: 'Reconnect',
    details: 'See details',
  },
} satisfies typeof ptBR;

export const nav = { 'pt-BR': ptBR, en };
