import Link from 'next/link';
import 'server-only';

import { type PublicPage } from './types';

/**
 * Terms of use. The Portuguese text is the original; the English one is a
 * translation.
 */
const ptBR: PublicPage = {
  title: 'Termos de Uso',
  description: 'Termos de Uso do Lacus CRM, um aplicativo pessoal de prospecção.',
  body: ({ email, responsible, updatedAt }) => (
    <>
      <h1>Termos de Uso</h1>
      <p className="text-text-muted">Última atualização: {updatedAt}</p>

      <h2>1. Uso pessoal</h2>
      <p>
        O Lacus CRM é um aplicativo pessoal mantido por {responsible}. O acesso é restrito ao dono;
        o app não é oferecido como serviço ao público.
      </p>

      <h2>2. Sem garantias</h2>
      <p>
        O app é fornecido &quot;como está&quot;, sem garantias de qualquer tipo, inclusive de
        disponibilidade, ausência de erros ou adequação a uma finalidade. Na extensão permitida pela
        lei, o responsável não responde por perdas decorrentes do uso do app ou da integração com o
        Google Agenda.
      </p>

      <h2>3. Google Agenda</h2>
      <p>
        A integração é opcional e pode ser desconectada a qualquer momento. O tratamento dos dados
        está descrito na <Link href="/privacy">Política de Privacidade</Link>.
      </p>

      <h2>4. Alterações</h2>
      <p>Estes termos podem mudar; a data no topo indica a última atualização.</p>

      <h2>5. Contato</h2>
      <p>
        <a href={`mailto:${email}`}>{email}</a>
      </p>
    </>
  ),
};

const en: PublicPage = {
  title: 'Terms of Use',
  description: 'Terms of Use of Lacus CRM, a personal prospecting application.',
  body: ({ email, responsible, updatedAt }) => (
    <>
      <h1>Terms of Use</h1>
      <p className="text-text-muted">Last updated: {updatedAt}</p>

      <h2>1. Personal use</h2>
      <p>
        Lacus CRM is a personal application maintained by {responsible}. Access is restricted to the
        owner; the app is not offered as a service to the public.
      </p>

      <h2>2. No warranties</h2>
      <p>
        The app is provided &quot;as is&quot;, without warranties of any kind, including of
        availability, absence of errors or fitness for a purpose. To the extent permitted by law,
        the person responsible is not liable for losses arising from the use of the app or from the
        integration with Google Calendar.
      </p>

      <h2>3. Google Calendar</h2>
      <p>
        The integration is optional and can be disconnected at any time. The processing of the data
        is described in the <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>4. Changes</h2>
      <p>These terms may change; the date at the top shows the last update.</p>

      <h2>5. Contact</h2>
      <p>
        <a href={`mailto:${email}`}>{email}</a>
      </p>
    </>
  ),
};

export const terms = { 'pt-BR': ptBR, en };
