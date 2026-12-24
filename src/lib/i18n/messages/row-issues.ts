import { textOf } from '../text-of';
import { labels } from './labels';

/**
 * What is wrong with a spreadsheet row or a lead form field. The pt-BR text is
 * also the `message` of `RowError` and the `reason` of the import report. Every
 * entry takes the raw values of the issue as text.
 */
const ptBR = {
  notBoolean: (raw: string) => `"${raw}" não é Sim/Não`,
  invalidDate: (raw: string) => `data inválida "${raw}" (use dd/mm/aaaa)`,
  nonexistentDate: (raw: string) => `data inexistente "${raw}"`,
  invalidNumber: (raw: string) => `número inválido "${raw}"`,
  englishNumber: (raw: string) =>
    `número "${raw}" fora do formato brasileiro (use 1500 ou 1.500,00)`,
  notUuid: (raw: string) => `ID "${raw}" não é UUID`,
  unknownOrigin: (raw: string) => `origem desconhecida "${raw}"`,
  ratingOutOfRange: (raw: string) => `nota fora de 0–5: "${raw}"`,
  unknownWebsiteStatus: (raw: string) => `situação do site desconhecida "${raw}"`,
  unknownStatus: (raw: string) => `status desconhecido "${raw}"`,
  unknownNiche: (raw: string) => `nicho desconhecido "${raw}"`,
  nicheNotRegistered: (raw: string) => `Nicho desconhecido: "${raw}"`,
  invalidPlace: (raw: string) => `"Cidade / bairro" inválido: "${raw}"`,
  placeFormat: () => 'Use o formato "Bairro, Cidade/UF" (ex.: Xaxim, Curitiba/PR)',
  invalidCity: (raw: string) => `cidade inválida "${raw}"`,
  nameRequired: () => 'Nome do negócio é obrigatório',
  nicheRequired: () => 'Nicho é obrigatório',
  placeRequired: () => 'Cidade / bairro é obrigatório',
  alreadyExists: () => 'já existe (somente novos)',
  suppressed: () => 'na lista de supressão',
  duplicate: (name: string, reasons: string) => `duplicata de "${name}" (${reasons})`,
  leadNotInCrm: () => 'lead não existe no CRM (importe a aba Leads antes)',
  nicheWithoutName: () => 'Linha de nicho sem nome',
  invalidNicheValue: (column: string, raw: string) => `Valor inválido em "${column}": "${raw}"`,
  usageHeaderMissing: () => 'Cabeçalho "Data" não encontrado na aba Uso da API',
  dailyLimit: (limit: string) => `limite diário na planilha: ${limit}`,
};

export type RowIssueCode = keyof typeof ptBR;

const en = {
  notBoolean: (raw) => `"${raw}" is not Sim/Não (yes/no)`,
  invalidDate: (raw) => `invalid date "${raw}" (use dd/mm/yyyy)`,
  nonexistentDate: (raw) => `the date "${raw}" does not exist`,
  invalidNumber: (raw) => `invalid number "${raw}"`,
  englishNumber: (raw) => `"${raw}" is not in the Brazilian number format (use 1500 or 1.500,00)`,
  notUuid: (raw) => `ID "${raw}" is not a UUID`,
  unknownOrigin: (raw) => `unknown origin "${raw}"`,
  ratingOutOfRange: (raw) => `rating outside 0–5: "${raw}"`,
  unknownWebsiteStatus: (raw) => `unknown website status "${raw}"`,
  unknownStatus: (raw) => `unknown status "${raw}"`,
  unknownNiche: (raw) => `unknown niche "${raw}"`,
  nicheNotRegistered: (raw) => `Unknown niche: "${raw}"`,
  invalidPlace: (raw) => `invalid "City / neighborhood": "${raw}"`,
  placeFormat: () => 'Use the format "Neighborhood, City/UF" (e.g. Xaxim, Curitiba/PR)',
  invalidCity: (raw) => `invalid city "${raw}"`,
  nameRequired: () => 'Business name is required',
  nicheRequired: () => 'Niche is required',
  placeRequired: () => 'City / neighborhood is required',
  alreadyExists: () => 'already exists (new leads only)',
  suppressed: () => 'on the suppression list',
  duplicate: (name, reasons) =>
    `duplicate of "${name}" (${reasons
      .split(', ')
      .map((r) => textOf(labels.en.duplicateReason, r) ?? r)
      .join(', ')})`,
  leadNotInCrm: () => 'this lead is not in the CRM (import the Leads sheet first)',
  nicheWithoutName: () => 'Niche row without a name',
  invalidNicheValue: (column, raw) => `Invalid value in "${column}": "${raw}"`,
  usageHeaderMissing: () => 'The "Data" header was not found in the API usage sheet',
  dailyLimit: (limit) => `daily limit in the spreadsheet: ${limit}`,
} satisfies typeof ptBR;

export const rowIssues = { 'pt-BR': ptBR, en };
