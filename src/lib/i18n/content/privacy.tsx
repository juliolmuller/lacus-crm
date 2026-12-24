import 'server-only';

import { type PublicPage } from './types';

const mail = (email: string): React.JSX.Element => <a href={`mailto:${email}`}>{email}</a>;

/**
 * Privacy policy. The Portuguese text is the original; the English one is a
 * translation.
 */
const ptBR: PublicPage = {
  title: 'Política de Privacidade',
  description:
    'Como o Lacus CRM trata os dados da conta Google e do Google Agenda: o que acessa, para quê, onde guarda e como revogar.',
  body: ({ email, responsible, updatedAt }) => (
    <>
      <h1>Política de Privacidade</h1>
      <p className="text-text-muted">Última atualização: {updatedAt}</p>

      <h2>1. Quem é o responsável</h2>
      <p>
        O Lacus CRM é um aplicativo pessoal mantido por {responsible}, controlador dos dados
        tratados por ele. Contato: {mail(email)}.
      </p>

      <h2>2. Dados que o app acessa</h2>
      <p>Da conta Google, somente quando o usuário escolhe conectá-la:</p>
      <ul>
        <li>
          o endereço de e-mail da conta Google (escopos <code>openid</code> e <code>email</code>);
        </li>
        <li>
          as agendas e os eventos criados pelo próprio Lacus CRM, pelo escopo{' '}
          <code>https://www.googleapis.com/auth/calendar.app.created</code>.
        </li>
      </ul>
      <p>
        Nada além disso. O app não lê, não altera e não apaga outras agendas, outros eventos,
        contatos, e-mails ou arquivos da conta Google.
      </p>
      <p>
        O login no app é feito com uma conta da Vercel (&quot;Sign in with Vercel&quot;), da qual o
        app recebe identificador, nome, e-mail e foto de perfil, e guarda a sessão de acesso. O app
        também guarda os dados que o próprio usuário cadastra nele (leads, interações, negociações e
        lembretes).
      </p>

      <h2>3. Para que os dados são usados</h2>
      <ul>
        <li>O e-mail da conta Google serve só para mostrar qual conta está conectada.</li>
        <li>
          Os tokens de acesso do Google servem só para criar a agenda &quot;Lacus CRM –
          Follow-ups&quot; e criar, alterar e apagar nela os eventos dos lembretes do usuário. Cada
          evento leva o título do lembrete e, na descrição, dados do lead (nome, próxima ação,
          telefone, link do WhatsApp, notas) e um link para o lead no app.
        </li>
        <li>Os dados da conta Vercel servem só para autenticar o dono do app.</li>
      </ul>
      <p>
        Os dados não são usados para publicidade, perfilamento, venda, treinamento de modelos de
        inteligência artificial nem qualquer finalidade além do funcionamento do app.
      </p>

      <h2>4. Onde e como os dados ficam guardados</h2>
      <ul>
        <li>
          Os dados ficam num banco de dados PostgreSQL hospedado no Neon, acessado pelo app
          hospedado na Vercel.
        </li>
        <li>
          O token de atualização (refresh token) e o token de acesso do Google são guardados
          criptografados com AES-256-GCM; a chave fica fora do banco, nas variáveis de ambiente do
          servidor.
        </li>
        <li>
          Os tokens ficam guardados enquanto a conta Google estiver conectada. Ao desconectar pelo
          app, o token é revogado junto ao Google e os tokens são apagados do banco. O e-mail da
          conta e o identificador da agenda criada continuam registrados, para que uma nova conexão
          reaproveite a mesma agenda, até que a exclusão seja pedida.
        </li>
        <li>
          Se o acesso for revogado direto no Google, o app deixa de conseguir usar os tokens; eles
          permanecem criptografados no banco até a desconexão pelo app ou um pedido de exclusão.
        </li>
        <li>
          A agenda e os eventos criados no Google Agenda pertencem à conta Google do usuário e
          continuam lá depois da desconexão, até que o próprio usuário os apague.
        </li>
        <li>
          Os demais dados do app ficam guardados enquanto o app estiver em uso, ou até um pedido de
          exclusão.
        </li>
      </ul>

      <h2>5. Compartilhamento</h2>
      <p>
        Nenhum dado é vendido, alugado ou compartilhado com terceiros. Os únicos terceiros que
        tratam dados, como prestadores de infraestrutura e em nome do responsável, são:
      </p>
      <ul>
        <li>Vercel Inc.: hospedagem do app, execução das funções, logs técnicos e login;</li>
        <li>Neon (Databricks, Inc.): hospedagem do banco de dados;</li>
        <li>
          Vercel Inc. (Web Analytics): métricas anônimas de visitas às páginas públicas (Sobre,
          Política de Privacidade, Termos de Uso e Entrar);
        </li>
        <li>Google LLC: o próprio Google Agenda, onde os eventos são criados.</li>
      </ul>
      <p>
        Esses prestadores podem processar dados fora do Brasil, conforme as políticas de cada um. As
        métricas de visitas usam o Vercel Web Analytics, sem cookies: o visitante é reconhecido
        apenas por um código temporário gerado a partir da requisição, que a Vercel renova a cada
        dia, e não é identificado pelo nome. Cada visita registra o endereço da página pública (sem
        parâmetros), a data e a hora, a origem da visita (referrer), o país, a região e a cidade
        aproximados, o tipo de dispositivo, o sistema operacional e o navegador. As telas internas
        do app, os leads e qualquer dado cadastrado nunca são enviados. O app não usa outras
        ferramentas de analytics, rastreamento ou publicidade.
      </p>

      <h2>6. Uso de dados das APIs do Google</h2>
      <p>
        O uso e a transferência, para qualquer outro app, de informações recebidas das APIs do
        Google seguem a{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">
          Google API Services User Data Policy
        </a>
        , incluindo os requisitos de Limited Use (uso limitado). Em especial, esses dados são usados
        só para oferecer as funções descritas acima, não são transferidos a terceiros (exceto quando
        necessário para essas funções, por exigência legal ou com consentimento), não são usados
        para publicidade e não são lidos por pessoas, exceto com consentimento, por segurança ou por
        exigência legal.
      </p>

      <h2>7. Como revogar o acesso e pedir a exclusão</h2>
      <ul>
        <li>
          Desconecte o Google Agenda em Configurações, no próprio app, ou revogue o acesso a
          qualquer momento em{' '}
          <a href="https://myaccount.google.com/permissions">
            https://myaccount.google.com/permissions
          </a>
          .
        </li>
        <li>
          Para pedir a exclusão dos dados guardados pelo app, escreva para {mail(email)}. O pedido
          será atendido no menor prazo possível.
        </li>
      </ul>

      <h2>8. Seus direitos (LGPD)</h2>
      <p>
        Conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, art. 18), o titular pode
        pedir: confirmação de que há tratamento; acesso aos dados; correção de dados incompletos,
        inexatos ou desatualizados; anonimização, bloqueio ou eliminação de dados desnecessários ou
        excessivos; portabilidade; eliminação dos dados tratados com consentimento; informação sobre
        com quem os dados foram compartilhados; informação sobre a possibilidade de não consentir e
        suas consequências; e revogação do consentimento. Os pedidos devem ser enviados para{' '}
        {mail(email)}. O titular também pode reclamar à Autoridade Nacional de Proteção de Dados
        (ANPD).
      </p>

      <h2>9. Alterações</h2>
      <p>
        Esta política pode mudar quando o app mudar. A data no topo indica a última atualização.
      </p>
    </>
  ),
};

const en: PublicPage = {
  title: 'Privacy Policy',
  description:
    'How Lacus CRM handles Google account and Google Calendar data: what it accesses, what for, where it is stored and how to revoke it.',
  body: ({ email, responsible, updatedAt }) => (
    <>
      <h1>Privacy Policy</h1>
      <p className="text-text-muted">Last updated: {updatedAt}</p>

      <h2>1. Who is responsible</h2>
      <p>
        Lacus CRM is a personal application maintained by {responsible}, controller of the data
        processed by it. Contact: {mail(email)}.
      </p>

      <h2>2. Data the app accesses</h2>
      <p>From the Google account, only when the user chooses to connect it:</p>
      <ul>
        <li>
          the email address of the Google account (<code>openid</code> and <code>email</code>{' '}
          scopes);
        </li>
        <li>
          the calendars and events created by Lacus CRM itself, through the{' '}
          <code>https://www.googleapis.com/auth/calendar.app.created</code> scope.
        </li>
      </ul>
      <p>
        Nothing beyond that. The app does not read, change or delete other calendars, other events,
        contacts, emails or files of the Google account.
      </p>
      <p>
        Signing in to the app uses a Vercel account (&quot;Sign in with Vercel&quot;), from which
        the app receives the identifier, name, email and profile picture, and it stores the access
        session. The app also stores the data the user enters in it (leads, interactions, deals and
        reminders).
      </p>

      <h2>3. What the data is used for</h2>
      <ul>
        <li>The email of the Google account is only used to show which account is connected.</li>
        <li>
          The Google access tokens are only used to create the &quot;Lacus CRM – Follow-ups&quot;
          calendar and to create, change and delete in it the events of the user&apos;s reminders.
          Each event carries the reminder title and, in the description, lead data (name, next
          action, phone, WhatsApp link, notes) and a link to the lead in the app.
        </li>
        <li>The Vercel account data is only used to authenticate the app owner.</li>
      </ul>
      <p>
        The data is not used for advertising, profiling, sale, training of artificial intelligence
        models or any purpose other than the operation of the app.
      </p>

      <h2>4. Where and how the data is stored</h2>
      <ul>
        <li>
          The data is kept in a PostgreSQL database hosted on Neon, accessed by the app hosted on
          Vercel.
        </li>
        <li>
          The Google refresh token and access token are stored encrypted with AES-256-GCM; the key
          is kept outside the database, in the server environment variables.
        </li>
        <li>
          The tokens are kept while the Google account is connected. When disconnecting through the
          app, the token is revoked with Google and the tokens are deleted from the database. The
          account email and the identifier of the calendar created remain on record, so that a new
          connection reuses the same calendar, until deletion is requested.
        </li>
        <li>
          If access is revoked directly at Google, the app can no longer use the tokens; they remain
          encrypted in the database until the account is disconnected through the app or deletion is
          requested.
        </li>
        <li>
          The calendar and the events created in Google Calendar belong to the user&apos;s Google
          account and remain there after disconnecting, until the user deletes them.
        </li>
        <li>The other app data is kept while the app is in use, or until deletion is requested.</li>
      </ul>

      <h2>5. Sharing</h2>
      <p>
        No data is sold, rented or shared with third parties. The only third parties that process
        data, as infrastructure providers and on behalf of the controller, are:
      </p>
      <ul>
        <li>Vercel Inc.: app hosting, function execution, technical logs and sign-in;</li>
        <li>Neon (Databricks, Inc.): database hosting;</li>
        <li>
          Vercel Inc. (Web Analytics): anonymous metrics of visits to the public pages (About,
          Privacy Policy, Terms of Use and Sign in);
        </li>
        <li>Google LLC: Google Calendar itself, where the events are created.</li>
      </ul>
      <p>
        These providers may process data outside Brazil, according to the policies of each one. The
        visit metrics use Vercel Web Analytics, without cookies: the visitor is recognized only by a
        temporary code generated from the request, which Vercel renews every day, and is not
        identified by name. Each visit records the address of the public page (without parameters),
        the date and time, the origin of the visit (referrer), the approximate country, region and
        city, the device type, the operating system and the browser. The internal screens of the
        app, the leads and any data entered are never sent. The app does not use other analytics,
        tracking or advertising tools.
      </p>

      <h2>6. Use of data from Google APIs</h2>
      <p>
        The use and transfer to any other app of information received from Google APIs adhere to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. In particular, this data is only used to provide
        the features described above, is not transferred to third parties (except when necessary for
        those features, when required by law or with consent), is not used for advertising and is
        not read by people, except with consent, for security or when required by law.
      </p>

      <h2>7. How to revoke access and request deletion</h2>
      <ul>
        <li>
          Disconnect Google Calendar in Settings, in the app itself, or revoke access at any time at{' '}
          <a href="https://myaccount.google.com/permissions">
            https://myaccount.google.com/permissions
          </a>
          .
        </li>
        <li>
          To request deletion of the data stored by the app, write to {mail(email)}. The request
          will be fulfilled as soon as possible.
        </li>
      </ul>

      <h2>8. Your rights (LGPD)</h2>
      <p>
        Under the Brazilian General Data Protection Law (Law No. 13,709/2018, art. 18), the data
        subject may request: confirmation that processing takes place; access to the data;
        correction of incomplete, inaccurate or outdated data; anonymization, blocking or deletion
        of unnecessary or excessive data; portability; deletion of data processed with consent;
        information about with whom the data was shared; information about the possibility of not
        giving consent and its consequences; and withdrawal of consent. Requests must be sent to{' '}
        {mail(email)}. The data subject may also file a complaint with the Brazilian National Data
        Protection Authority (ANPD).
      </p>

      <h2>9. Changes</h2>
      <p>This policy may change when the app changes. The date at the top shows the last update.</p>
    </>
  ),
};

export const privacy = { 'pt-BR': ptBR, en };
