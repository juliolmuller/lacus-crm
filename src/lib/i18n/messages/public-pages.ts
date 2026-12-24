/**
 * Frame of the public pages (the pages themselves are in `../content`).
 */
const ptBR = {
  home: 'Lacus CRM, página inicial',
  signIn: 'Entrar',
  nav: 'Páginas públicas',
  about: 'Sobre',
  privacy: 'Política de Privacidade',
  terms: 'Termos de Uso',
  contact: (email: string) => `Contato: ${email}`,
};

const en = {
  home: 'Lacus CRM, home page',
  signIn: 'Sign in',
  nav: 'Public pages',
  about: 'About',
  privacy: 'Privacy Policy',
  terms: 'Terms of Use',
  contact: (email) => `Contact: ${email}`,
} satisfies typeof ptBR;

export const publicPages = { 'pt-BR': ptBR, en };
