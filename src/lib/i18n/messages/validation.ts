/**
 * Validation messages of the Server Actions: one per field, plus the generic
 * ones `firstIssueMessage` falls back to.
 */
const ptBR = {
  invalid: 'Dados inválidos',
  invalidValue: 'Valor inválido',
  invalidValues: 'Valores inválidos',
  tooSmall: 'Um dos campos está vazio ou abaixo do mínimo',
  tooBig: 'Um dos campos passa do limite',

  invalidMove: 'Movimento inválido',
  lossReason: 'Escolha o motivo da perda',
  describeInteraction: 'Descreva a interação',

  invalidDateTime: 'Data e hora inválidas',
  reminderTitle: 'Dê um título ao lembrete',
  summarizeInteraction: 'Resuma a interação',
  messageBody: 'Escreva o texto da mensagem',
  messageTooLong: 'A mensagem passa de 1.500 caracteres',
  messageSubject: 'O assunto passa de 200 caracteres',
  messageBcc: 'Cco: informe e-mails válidos separados por vírgula',

  leadRequired: 'Nome, nicho e "Cidade / bairro" são obrigatórios',
  leadNameRequired: 'O nome é obrigatório',
  leadSuppressed: 'Este lead está na lista de supressão (excluído ou opt-out).',
  leadDuplicate: 'Já existe um lead parecido.',
  url: 'Informe uma URL http(s) válida',
  reason: 'Informe o motivo',
  viewName: 'Dê um nome de até 40 caracteres',

  stageName: 'Informe o nome',
  ruleName: 'Dê um nome à regra',
  stepTime: 'use HH:MM',
  stepTitle: 'Dê um título a cada passo',
  templateKey: 'Chave: letras minúsculas, números e _',
  templateKeyTaken: 'Já existe um modelo com essa chave',
  templateName: 'Dê um nome ao modelo',
  templateBody: 'Escreva a mensagem',
  portfolioUrl: 'Informe um link válido para o portfólio',
  tokenName: 'Dê um nome ao token',
  tokenScopes: 'Escolha ao menos um escopo',
};

const en = {
  invalid: 'Invalid data',
  invalidValue: 'Invalid value',
  invalidValues: 'Invalid values',
  tooSmall: 'A field is empty or below the minimum',
  tooBig: 'A field is over the limit',

  invalidMove: 'Invalid move',
  lossReason: 'Choose the loss reason',
  describeInteraction: 'Describe the interaction',

  invalidDateTime: 'Invalid date and time',
  reminderTitle: 'Give the reminder a title',
  summarizeInteraction: 'Summarize the interaction',
  messageBody: 'Write the message text',
  messageTooLong: 'The message is over 1,500 characters',
  messageSubject: 'The subject is over 200 characters',
  messageBcc: 'Bcc: enter valid email addresses separated by commas',

  leadRequired: 'Name, niche and "City / neighborhood" are required',
  leadNameRequired: 'The name is required',
  leadSuppressed: 'This lead is on the suppression list (deleted or opted out).',
  leadDuplicate: 'There is already a similar lead.',
  url: 'Enter a valid http(s) URL',
  reason: 'Enter the reason',
  viewName: 'Enter a name of up to 40 characters',

  stageName: 'Enter the name',
  ruleName: 'Give the rule a name',
  stepTime: 'use HH:MM',
  stepTitle: 'Give each step a title',
  templateKey: 'Key: lowercase letters, numbers and _',
  templateKeyTaken: 'There is already a template with this key',
  templateName: 'Give the template a name',
  templateBody: 'Write the message',
  portfolioUrl: 'Enter a valid portfolio link',
  tokenName: 'Give the token a name',
  tokenScopes: 'Choose at least one scope',
} satisfies typeof ptBR;

export const validation = { 'pt-BR': ptBR, en };
