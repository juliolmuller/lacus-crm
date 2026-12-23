import { type ReactNode } from 'react';

/**
 * Installed app: install instructions, update notice and offline page.
 */
const ptBR = {
  install: 'Instalar app',
  iosTitle: 'Instale o Lacus CRM',
  iosDescription: 'Use como app, em tela cheia.',
  iosShare: (icon: ReactNode) => <>Toque em Compartilhar ({icon}) na barra do Safari.</>,
  iosAdd: 'Escolha "Adicionar à Tela de Início".',
  iosConfirm: 'Confirme em "Adicionar".',
  gotIt: 'Entendi',

  updateAvailable: 'Nova versão disponível',
  update: 'Atualizar',

  offline: {
    loading: 'Carregando…',
    title: 'Você está offline',
    empty: 'Ainda não há dados salvos neste aparelho. Abra o app com internet ao menos uma vez.',
    dataFrom: (when: string) => `Você está offline: dados de ${when}`,
    reminders: 'Lembretes de hoje e atrasados',
    noReminders: 'Nenhum lembrete.',
    overdue: 'Atrasado',
    leads: 'Leads para abordar',
    score: (score: number) => `Score ${score}`,
  },
};

const en = {
  install: 'Install app',
  iosTitle: 'Install Lacus CRM',
  iosDescription: 'Use it as an app, full screen.',
  iosShare: (icon) => <>Tap Share ({icon}) in the Safari toolbar.</>,
  iosAdd: 'Choose "Add to Home Screen".',
  iosConfirm: 'Confirm with "Add".',
  gotIt: 'Got it',

  updateAvailable: 'New version available',
  update: 'Update',

  offline: {
    loading: 'Loading…',
    title: 'You are offline',
    empty:
      'There is no data saved on this device yet. Open the app with an internet connection at least once.',
    dataFrom: (when) => `You are offline: data from ${when}`,
    reminders: "Today's and overdue reminders",
    noReminders: 'No reminders.',
    overdue: 'Overdue',
    leads: 'Leads to contact',
    score: (score) => `Score ${score}`,
  },
} satisfies typeof ptBR;

export const pwa = { 'pt-BR': ptBR, en };
