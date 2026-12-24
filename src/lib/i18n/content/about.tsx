import Link from 'next/link';
import 'server-only';

import { type PublicPage } from './types';

/**
 * What the app is and what it does with Google Calendar.
 */
const ptBR: PublicPage = {
  title: 'Sobre',
  description:
    'Lacus CRM: CRM pessoal de prospecção que cria lembretes de follow-up numa agenda própria do Google Agenda.',
  body: ({ email }) => (
    <>
      <h1>Lacus CRM</h1>
      <p className="text-lead text-text-muted">
        Um CRM pessoal de prospecção, usado por uma única pessoa para organizar leads, negociações e
        lembretes de follow-up.
      </p>

      <h2>O que o app faz</h2>
      <ul>
        <li>Guarda leads, interações, negociações (funil) e uma fila de prospecção.</li>
        <li>Cria lembretes de follow-up para cada lead.</li>
        <li>O acesso ao app é restrito ao dono da conta; não há cadastro aberto ao público.</li>
      </ul>

      <h2>Integração com o Google Agenda</h2>
      <p>
        Se o usuário conectar a conta Google, o Lacus CRM cria na conta dele uma agenda secundária
        própria, chamada &quot;Lacus CRM – Follow-ups&quot;, e mantém nela um evento para cada
        lembrete em aberto. Quando o lembrete é editado, o evento é atualizado; quando é concluído
        ou cancelado, o evento é apagado.
      </p>
      <p>
        Para isso o app pede só o escopo <code>calendar.app.created</code>, que permite criar
        agendas secundárias e gerenciar os eventos dessas agendas. O app não lê, não altera e não
        apaga outras agendas nem outros eventos da conta. Também pede o e-mail da conta Google, para
        mostrar qual conta está conectada.
      </p>
      <p>
        Detalhes sobre os dados tratados estão na{' '}
        <Link href="/privacy">Política de Privacidade</Link>. As regras de uso estão nos{' '}
        <Link href="/terms">Termos de Uso</Link>.
      </p>

      <h2>Contato</h2>
      <p>
        Dúvidas ou pedidos: <a href={`mailto:${email}`}>{email}</a>.
      </p>
    </>
  ),
};

const en: PublicPage = {
  title: 'About',
  description:
    'Lacus CRM: a personal prospecting CRM that creates follow-up reminders in its own calendar in Google Calendar.',
  body: ({ email }) => (
    <>
      <h1>Lacus CRM</h1>
      <p className="text-lead text-text-muted">
        A personal prospecting CRM, used by a single person to organize leads, deals and follow-up
        reminders.
      </p>

      <h2>What the app does</h2>
      <ul>
        <li>Stores leads, interactions, deals (pipeline) and a prospecting queue.</li>
        <li>Creates follow-up reminders for each lead.</li>
        <li>
          Access to the app is restricted to the account owner; there is no public registration.
        </li>
      </ul>

      <h2>Google Calendar integration</h2>
      <p>
        If the user connects their Google account, Lacus CRM creates in that account a secondary
        calendar of its own, called &quot;Lacus CRM – Follow-ups&quot;, and keeps in it one event
        for each open reminder. When the reminder is edited, the event is updated; when it is
        completed or canceled, the event is deleted.
      </p>
      <p>
        For this, the app only asks for the <code>calendar.app.created</code> scope, which allows it
        to create secondary calendars and manage the events of those calendars. The app does not
        read, change or delete other calendars or other events of the account. It also asks for the
        email of the Google account, to show which account is connected.
      </p>
      <p>
        Details about the data processed are in the <Link href="/privacy">Privacy Policy</Link>. The
        rules of use are in the <Link href="/terms">Terms of Use</Link>.
      </p>

      <h2>Contact</h2>
      <p>
        Questions or requests: <a href={`mailto:${email}`}>{email}</a>.
      </p>
    </>
  ),
};

export const about = { 'pt-BR': ptBR, en };
