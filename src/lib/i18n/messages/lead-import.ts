import { enNumber, ptNumber } from '../number';

/**
 * CSV import wizard and the errors of its routes. The problems of each row are
 * in `rowIssues`.
 */
const ptBR = {
  title: 'Importar leads',
  heading: 'Importar CSV',

  file: '1. Arquivo',
  kind: 'Tipo',
  kinds: {
    'leads': 'Leads (40 colunas da planilha)',
    'nichos': 'Nichos',
    'cidades': 'Cidades / regiões',
    'fila': 'Fila de prospecção',
    'uso-api': 'Uso da API',
    'top-leads': 'Top leads',
  },
  chooseFile: 'Escolher arquivo .csv (UTF-8, até 10 MB)',
  fileLabel: 'Arquivo CSV',

  mapping: '2. Mapeamento',
  mappingHint: 'Os cabeçalhos da planilha são reconhecidos sozinhos. Ajuste o que não bateu.',
  missingColumns: (n: number) =>
    `Sem coluna no arquivo: ${n} ${n === 1 ? 'campo (fica como está)' : 'campos (ficam como estão)'}.`,
  column: (header: string) => `Coluna "${header}"`,
  ignore: 'Ignorar',
  origin: 'Origem dos leads novos',
  originHelp: 'Vale para os leads criados sem a coluna Origem.',
  insertOnly: 'Somente novos',
  insertOnlyHint: 'Ignora leads que já existem (mesmo ID ou Place ID). Recomendado em produção.',

  simulation: (step: number) => `${step}. Simulação (dry-run)`,
  simulate: 'Simular importação',
  confirm: 'Confirmar importação',
  done: 'Importação concluída',
  failed: 'Falha na importação',
  viewLeads: 'Ver leads',

  preview: 'Prévia',
  result: 'Resultado',
  created: (n: number) => `Criar: ${ptNumber(n)}`,
  updated: (n: number) => `Atualizar: ${ptNumber(n)}`,
  unchanged: (n: number) => `Sem mudança: ${ptNumber(n)}`,
  skipped: (n: number) => `Ignorar: ${ptNumber(n)}`,
  errors: (n: number) => `Erros: ${ptNumber(n)}`,
  deals: (n: number) => `Negociações: ${ptNumber(n)}`,
  interactions: (n: number) => `Interações: ${ptNumber(n)}`,
  scoreDivergences: (n: number, sample: string) =>
    `Score diferente da planilha em ${ptNumber(n)} ${n === 1 ? 'lead' : 'leads'} (o CRM recalcula): ${sample}`,
  ticketMismatches: (n: number) =>
    `Ticket diferente do nicho em ${ptNumber(n)} ${n === 1 ? 'lead' : 'leads'}.`,
  newRegions: (names: string) => `Regiões novas: ${names}.`,
  atLine: (line: number, text: string) => `linha ${line}: ${text}`,
  unexpected: (raw: string) => `Erro inesperado: ${raw}`,

  rowsCaption: 'Prévia das primeiras 20 linhas',
  line: 'Linha',
  name: 'Nome',
  action: 'Ação',
  detail: 'Detalhe',
  actions: {
    create: 'Criar',
    update: 'Atualizar',
    unchanged: 'Sem mudança',
    skip: 'Ignorar',
    error: 'Erro',
  },
  download: 'Baixar relatório',
  reportFile: 'relatorio-importacao.csv',

  invalidRequest: 'Envie um arquivo CSV e escolha o tipo.',
  tooLarge: 'Arquivo maior que 10 MB.',
};

const en = {
  title: 'Import leads',
  heading: 'Import CSV',

  file: '1. File',
  kind: 'Type',
  kinds: {
    'leads': 'Leads (40 spreadsheet columns)',
    'nichos': 'Niches',
    'cidades': 'Cities / regions',
    'fila': 'Prospecting queue',
    'uso-api': 'API usage',
    'top-leads': 'Top leads',
  },
  chooseFile: 'Choose a .csv file (UTF-8, up to 10 MB)',
  fileLabel: 'CSV file',

  mapping: '2. Mapping',
  mappingHint: 'The spreadsheet headers are recognized automatically. Adjust what did not match.',
  missingColumns: (n) =>
    `No column in the file for ${n} ${n === 1 ? 'field' : 'fields'} (left as they are).`,
  column: (header) => `Column "${header}"`,
  ignore: 'Ignore',
  origin: 'Origin of the new leads',
  originHelp: 'Applies to leads created without the Origin column.',
  insertOnly: 'New ones only',
  insertOnlyHint:
    'Skips leads that already exist (same ID or Place ID). Recommended in production.',

  simulation: (step) => `${step}. Simulation (dry run)`,
  simulate: 'Simulate import',
  confirm: 'Confirm import',
  done: 'Import finished',
  failed: 'The import failed',
  viewLeads: 'View leads',

  preview: 'Preview',
  result: 'Result',
  created: (n) => `Create: ${enNumber(n)}`,
  updated: (n) => `Update: ${enNumber(n)}`,
  unchanged: (n) => `No change: ${enNumber(n)}`,
  skipped: (n) => `Skip: ${enNumber(n)}`,
  errors: (n) => `Errors: ${enNumber(n)}`,
  deals: (n) => `Deals: ${enNumber(n)}`,
  interactions: (n) => `Interactions: ${enNumber(n)}`,
  scoreDivergences: (n, sample) =>
    `Score different from the spreadsheet in ${enNumber(n)} ${n === 1 ? 'lead' : 'leads'} (the CRM recalculates it): ${sample}`,
  ticketMismatches: (n) =>
    `Ticket different from the niche in ${enNumber(n)} ${n === 1 ? 'lead' : 'leads'}.`,
  newRegions: (names) => `New regions: ${names}.`,
  atLine: (line, text) => `line ${line}: ${text}`,
  unexpected: (raw) => `Unexpected error: ${raw}`,

  rowsCaption: 'Preview of the first 20 rows',
  line: 'Line',
  name: 'Name',
  action: 'Action',
  detail: 'Details',
  actions: {
    create: 'Create',
    update: 'Update',
    unchanged: 'No change',
    skip: 'Skip',
    error: 'Error',
  },
  download: 'Download report',
  reportFile: 'import-report.csv',

  invalidRequest: 'Send a CSV file and choose the type.',
  tooLarge: 'The file is larger than 10 MB.',
} satisfies typeof ptBR;

export const leadImport = { 'pt-BR': ptBR, en };
