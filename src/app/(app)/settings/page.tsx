import { desc, eq } from 'drizzle-orm';
import { Palette } from 'lucide-react';
import { type Metadata } from 'next';
import Link from 'next/link';

import { Copyright } from '@/components/brand/copyright';
import { StageSettings } from '@/components/funnel/stage-settings';
import { AppearanceSettings } from '@/components/settings/appearance-settings';
import { DataSettings } from '@/components/settings/data-settings';
import { FollowupSettings } from '@/components/settings/followup-settings';
import { GoogleSettings } from '@/components/settings/google-settings';
import { ProfileSettings } from '@/components/settings/profile-settings';
import { ScoreSettingsForm } from '@/components/settings/score-settings';
import { StatusAutomationSettings } from '@/components/settings/status-automation-settings';
import { TemplateSettings } from '@/components/settings/template-settings';
import { TokenSettings } from '@/components/settings/token-settings';
import { buttonVariants } from '@/components/ui/button';
import { getDb, schema } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { googleAvailable, googleConfigured } from '@/lib/google/oauth';
import { syncOverview } from '@/lib/services/calendar-sync';
import { listConnectors } from '@/lib/services/connectors';
import { getSetting, listRules, listTemplates } from '@/lib/services/followup-settings';
import { getScoreSettings } from '@/lib/services/leads';
import { listStages } from '@/lib/services/stages';
import { listSuppression } from '@/lib/services/suppression';
import { listTokens } from '@/lib/services/tokens';
import { cadence, cancelOn } from '@/lib/validation/followups';

export const metadata: Metadata = { title: 'Configurações' };

const { leads, niches, regions } = schema;

const H = ({ id, children }: { children: string; id: string }): React.JSX.Element => (
  <h2 id={id} className="text-section scroll-mt-4">
    {children}
  </h2>
);

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ google?: string }>;
}): Promise<React.JSX.Element> {
  const { google } = await searchParams;
  const db = getDb();
  const [
    rows,
    rules,
    templates,
    profile,
    calendar,
    popup,
    overview,
    tokens,
    connectors,
    scoreSettings,
    suppression,
    automation,
    previewLeads,
  ] = await Promise.all([
    listStages(db),
    listRules(db),
    listTemplates(db),
    getSetting(db, 'owner_profile'),
    getSetting(db, 'business_calendar'),
    getSetting(db, 'calendar_defaults'),
    syncOverview(db),
    listTokens(db),
    listConnectors(db),
    getScoreSettings(db),
    listSuppression(db),
    getSetting(db, 'status_automation'),
    db
      .select({
        id: leads.id,
        name: leads.name,
        mapsRating: leads.mapsRating,
        mapsReviews: leads.mapsReviews,
        websiteStatus: leads.websiteStatus,
        pitch: leads.pitch,
        niche: niches.name,
        city: regions.city,
        neighborhood: regions.neighborhood,
      })
      .from(leads)
      .innerJoin(niches, eq(niches.id, leads.nicheId))
      .innerJoin(regions, eq(regions.id, leads.regionId))
      .orderBy(desc(leads.score))
      .limit(30),
  ]);
  const stages = rows.map(({ stage }) => ({ id: stage.id, name: stage.name }));
  const validRules = rules.flatMap((r) => {
    const c = cadence.safeParse(r.cadence);
    const o = cancelOn.safeParse(r.cancelOn);

    return c.success && o.success
      ? [
          {
            id: r.id,
            name: r.name,
            active: r.active,
            trigger: r.trigger,
            stageId: r.stageId,
            interactionOutcome: r.interactionOutcome,
            interactionDirection: r.interactionDirection,
            interactionType: r.interactionType,
            cadence: c.data,
            cancelOn: o.data,
          },
        ]
      : [];
  });
  const lede = 'text-body text-text-muted';

  return (
    <section className="flex max-w-4xl flex-col gap-8">
      <h1 className="text-page">Configurações</h1>

      <div className="flex flex-col gap-3">
        <H id="score">Score</H>
        <p className={lede}>
          Pesos e limiares do score dos leads. A prévia mostra quantos leads mudam de faixa; os
          valores só chegam aos leads ao clicar em Recalcular.
        </p>
        <ScoreSettingsForm initial={scoreSettings} />
      </div>

      <div className="flex flex-col gap-3">
        <H id="funil">Funil</H>
        <p className={lede}>
          Etapas do quadro, na ordem de exibição. Entrar numa etapa define o status do lead, mas só
          para frente; entrar em “A diagnosticar” não altera o status, a não ser ao reabrir uma
          negociação encerrada. Ganho e Perdido ficam sempre disponíveis.
        </p>
        <StageSettings
          stages={rows.map(({ stage: s, open }) => ({
            id: s.id,
            name: s.name,
            color: s.color,
            defaultProbability: s.defaultProbability,
            leadStatus: s.leadStatus,
            isWon: s.isWon,
            isLost: s.isLost,
            archived: s.archivedAt !== null,
            open,
          }))}
        />
      </div>

      <div className="flex flex-col gap-3">
        <H id="automacao">Automação de status</H>
        <p className={lede}>
          Escolha o que acontece com a etapa e o status do lead quando você registra interações ou
          move negociações no app. MCP e REST não seguem esta configuração: só movem a etapa ou
          mudam o status quando a chamada pede. Ao registrar uma interação, Perguntar abre uma
          confirmação; ao mover uma negociação entre etapas abertas, Perguntar abre uma confirmação
          antes de mudar o status do lead.
        </p>
        <StatusAutomationSettings initial={automation} />
      </div>

      <div className="flex flex-col gap-3">
        <H id="followups">Follow-ups</H>
        <p className={lede}>
          Regras criam lembretes nos dias úteis (sem fins de semana, feriados nacionais e de
          Curitiba). Elas nunca enviam mensagens.
        </p>
        <FollowupSettings
          rules={validRules}
          stages={stages}
          templates={templates.map((t) => ({ key: t.key, name: t.name }))}
          calendar={calendar}
          today={spYmd(new Date())}
        />
      </div>

      <div className="flex flex-col gap-3">
        <H id="modelos">Modelos de mensagem</H>
        <p className={lede}>
          Use as variáveis para personalizar. Se faltar algum dado do lead, o botão do WhatsApp fica
          bloqueado até completar.
        </p>
        <TemplateSettings
          templates={templates.map((t) => ({
            id: t.id,
            key: t.key,
            name: t.name,
            channel: t.channel,
            body: t.body,
            active: t.active,
          }))}
          leads={previewLeads}
          profile={profile}
        />
      </div>

      <div className="flex flex-col gap-3">
        <H id="google">Google Calendar</H>
        <p className={lede}>
          Cada lembrete aberto vira um evento no calendário “Lacus CRM – Follow-ups”. Concluir ou
          cancelar apaga o evento.
        </p>
        <GoogleSettings
          configured={googleConfigured()}
          available={googleAvailable()}
          status={overview.status}
          email={overview.email}
          lastError={overview.lastError}
          errors={overview.errors}
          pending={overview.pending}
          popupMinutes={popup.popupReminderMinutes}
          flash={google ?? null}
        />
      </div>

      <div className="flex flex-col gap-3">
        <H id="perfil">Perfil</H>
        <p className={lede}>Nome, assinatura e portfólio usados nas variáveis dos modelos.</p>
        <ProfileSettings profile={profile} />
      </div>

      <div className="flex flex-col gap-3">
        <H id="tokens">Tokens de API e conectores</H>
        <p className={lede}>
          Tokens pessoais (PAT) para o Claude Code, scripts e a rotina. O texto completo aparece uma
          única vez; no banco fica só o hash.
        </p>
        <TokenSettings
          tokens={tokens.map((t) => ({
            ...t,
            expired: !!t.expiresAt && t.expiresAt <= new Date(),
          }))}
          connectors={connectors}
        />
      </div>

      <div className="flex flex-col gap-3">
        <H id="dados">Dados</H>
        <DataSettings suppression={suppression} />
      </div>

      <div className="flex flex-col gap-3">
        <H id="aparencia">Aparência</H>
        <p className={lede}>
          Tema e densidade das tabelas. O padrão é confortável no celular e compacto no desktop.
        </p>
        <AppearanceSettings />
        <div className="flex flex-col items-start gap-2">
          <p className={lede}>
            Guia de design: cores, tipografia, componentes e estados, nos dois temas.
          </p>
          <Link
            href="/design-system"
            className={buttonVariants({ variant: 'secondary', size: 'lg' })}
          >
            <Palette className="size-5" aria-hidden />
            Abrir o Design System
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <H id="sobre">Sobre</H>
        <Copyright />
      </div>
    </section>
  );
}
