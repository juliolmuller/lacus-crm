import { enNumber, ptNumber } from '../number';

/**
 * Automation screen: prospecting queue and API usage.
 */
const ptBR = {
  title: 'Automação',
  loading: 'Carregando a fila',
  what: 'a fila',
  intro:
    'Ordem em que a rotina prospecta região e nicho. Arraste para reordenar; a rotina sempre pega o primeiro pendente que não foi pulado.',

  status: {
    pending: 'Pendente',
    done: 'Concluído',
    error: 'Com erro',
    skipped: 'Pulado',
  },
  filters: {
    status: 'Status',
    city: 'Cidade',
    niche: 'Nicho',
    all: 'Todos',
    allCities: 'Todas',
    dragHint: 'Limpe os filtros para arrastar e reordenar.',
    clear: 'Limpar filtros',
  },
  columns: {
    order: 'Ordem',
    region: 'Região',
    niche: 'Nicho',
    status: 'Status',
    executedAt: 'Executado em',
    leadsAdded: 'Leads adicionados',
    notes: 'Observações',
    lease: 'Lease',
  },
  draggable: 'item da fila reordenável',
  reorder: (item: string) => `Reordenar ${item}`,
  leaseActive: (time: string) => `Em andamento até ${time}`,
  leaseExpired: 'Lease vencido',
  moveToTop: 'Mover para o topo',
  movedToTop: 'Movido para o topo',
  skip: 'Pular',
  skipped: 'Item pulado',
  reactivate: 'Reativar',
  reactivated: 'Item reativado',
  markPending: 'Marcar como pendente',
  markedPending: 'Marcado como pendente',
  orderSaved: 'Ordem salva',
  empty: {
    title: 'A fila está vazia',
    text: 'A rotina de prospecção preenche a fila; os tokens e conectores ficam em Configurações.',
    action: 'Conectar a rotina',
    filteredTitle: 'Nenhum item com esses filtros',
    filteredText: 'Ajuste os filtros para ver os itens.',
  },

  usage: {
    title: 'Uso da API',
    /**
     * Follows the number of requests: "12 / 30 requisições hoje · restam 18".
     */
    today: (budget: number, remaining: number) =>
      `/ ${ptNumber(budget)} requisições hoje · restam ${ptNumber(remaining)}`,
    progress: 'Requisições de hoje',
    last30: 'Últimos 30 dias',
    day: 'Dia',
    requests: 'Requisições',
    leads: 'Leads',
    empty: 'Sem registros.',
  },
};

const en = {
  title: 'Automation',
  loading: 'Loading the queue',
  what: 'the queue',
  intro:
    'Order in which the routine prospects each region and niche. Drag to reorder; the routine always takes the first pending item that was not skipped.',

  status: {
    pending: 'Pending',
    done: 'Done',
    error: 'Failed',
    skipped: 'Skipped',
  },
  filters: {
    status: 'Status',
    city: 'City',
    niche: 'Niche',
    all: 'All',
    allCities: 'All',
    dragHint: 'Clear the filters to drag and reorder.',
    clear: 'Clear filters',
  },
  columns: {
    order: 'Order',
    region: 'Region',
    niche: 'Niche',
    status: 'Status',
    executedAt: 'Run at',
    leadsAdded: 'Leads added',
    notes: 'Notes',
    lease: 'Lease',
  },
  draggable: 'reorderable queue item',
  reorder: (item) => `Reorder ${item}`,
  leaseActive: (time) => `In progress until ${time}`,
  leaseExpired: 'Lease expired',
  moveToTop: 'Move to top',
  movedToTop: 'Moved to top',
  skip: 'Skip',
  skipped: 'Item skipped',
  reactivate: 'Reactivate',
  reactivated: 'Item reactivated',
  markPending: 'Mark as pending',
  markedPending: 'Marked as pending',
  orderSaved: 'Order saved',
  empty: {
    title: 'The queue is empty',
    text: 'The prospecting routine fills the queue; tokens and connectors are in Settings.',
    action: 'Connect the routine',
    filteredTitle: 'No items match these filters',
    filteredText: 'Adjust the filters to see the items.',
  },

  usage: {
    title: 'API usage',
    today: (budget, remaining) =>
      `/ ${enNumber(budget)} requests today · ${enNumber(remaining)} left`,
    progress: 'Requests today',
    last30: 'Last 30 days',
    day: 'Day',
    requests: 'Requests',
    leads: 'Leads',
    empty: 'No records.',
  },
} satisfies typeof ptBR;

export const automation = { 'pt-BR': ptBR, en };
