import { type ReactNode } from 'react';

/**
 * OAuth consent screen of the MCP connectors.
 */
const ptBR = {
  title: 'Autorizar acesso',
  anApp: 'Um aplicativo',
  request: (app: ReactNode) => <>{app} quer acessar o Lacus CRM como você, com estas permissões:</>,
  /**
   * What each OAuth scope allows, by scope name.
   */
  scopes: {
    read: 'Ler leads, negociações, lembretes e o painel',
    write: 'Criar e alterar leads, interações, negociações e lembretes',
    prospecting: 'Usar a fila de prospecção e registrar o uso da API (rotina)',
    offline_access: 'Manter a conexão sem pedir login de novo',
  } as Record<string, string>,
  failed: 'Não foi possível concluir. Volte ao aplicativo e tente de novo.',
  allow: 'Permitir',
  deny: 'Negar',
};

const en = {
  title: 'Authorize access',
  anApp: 'An application',
  request: (app) => <>{app} wants to access Lacus CRM as you, with these permissions:</>,
  scopes: {
    read: 'Read leads, deals, reminders and the dashboard',
    write: 'Create and change leads, interactions, deals and reminders',
    prospecting: 'Use the prospecting queue and record API usage (routine)',
    offline_access: 'Keep the connection without asking you to sign in again',
  },
  failed: 'Could not finish. Go back to the application and try again.',
  allow: 'Allow',
  deny: 'Deny',
} satisfies typeof ptBR;

export const consent = { 'pt-BR': ptBR, en };
