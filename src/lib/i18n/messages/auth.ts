/**
 * Login screen.
 */
const ptBR = {
  title: 'Entrar',
  denied: 'Acesso negado',
  devNotice: 'Dev: preencha VERCEL_CLIENT_ID e VERCEL_CLIENT_SECRET no .env.local (veja o README).',
  signIn: 'Entrar com Vercel',
};

const en = {
  title: 'Sign in',
  denied: 'Access denied',
  devNotice: 'Dev: set VERCEL_CLIENT_ID and VERCEL_CLIENT_SECRET in .env.local (see the README).',
  signIn: 'Sign in with Vercel',
} satisfies typeof ptBR;

export const auth = { 'pt-BR': ptBR, en };
