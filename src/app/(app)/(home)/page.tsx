import { Inbox } from 'lucide-react';
import { type Metadata } from 'next';
import Link from 'next/link';

import { ActivityTimeline } from '@/components/dashboard/activity';
import { DashboardAlerts } from '@/components/dashboard/alerts';
import { BestNextCard } from '@/components/dashboard/best-next';
import { DistributionsCard } from '@/components/dashboard/distributions-card';
import { DashboardFilters } from '@/components/dashboard/filters';
import { type Band, FollowupsCard } from '@/components/dashboard/followups-card';
import { FunnelCard } from '@/components/dashboard/funnel-card';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { Empty, Panel } from '@/components/dashboard/panel';
import { ProspectingCard } from '@/components/dashboard/prospecting-card';
import { type ReminderView } from '@/components/reminders/reminder-item';
import { rowToView } from '@/components/reminders/view';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { parseDashboardFilters } from '@/lib/dashboard/filters';
import { mergeFollowupItems } from '@/lib/dashboard/followup-items';
import { getDb, schema } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { getFormat, getMessages } from '@/lib/i18n/server';
import { getCatalog } from '@/lib/services/catalog';
import { getDashboard, resumingDeals } from '@/lib/services/dashboard';
import { whatsappLinks } from '@/lib/services/reminders';

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();

  return { title: m.dashboard.title };
}

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({
  searchParams,
}: {
  searchParams: SP;
}): Promise<React.JSX.Element> {
  const m = await getMessages();
  const format = await getFormat();
  const filters = parseDashboardFilters(await searchParams);
  const db = getDb();
  const now = new Date();
  const [d, resume, cat, anyLead] = await Promise.all([
    getDashboard(db, filters, now),
    resumingDeals(db, filters, now),
    getCatalog(db),
    db.select({ id: schema.leads.id }).from(schema.leads).limit(1),
  ]);
  const when = m.dashboard.kpis.since[filters.period];
  const k = d.kpis;

  if (!anyLead.length)
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-page">{m.dashboard.title}</h1>
        <EmptyState
          icon={Inbox}
          title={m.dashboard.empty.title}
          action={
            <Link href="/leads/import" className={buttonVariants()}>
              {m.dashboard.empty.action}
            </Link>
          }
        >
          {m.dashboard.empty.text}
        </EmptyState>
      </section>
    );

  const allRows = [...d.followups.overdue, ...d.followups.today, ...d.followups.next7];
  const links = await whatsappLinks(db, allRows, now);
  const view = (rows: typeof allRows): ReminderView[] =>
    rows.map((r) => rowToView(r, now, links.get(r.id) ?? null));
  const band = (id: 'next7' | 'overdue' | 'today', title: string, tab: string): Band => ({
    id,
    title,
    tab,
    reminderCount: d.followups.counts[id],
    count: d.followups.counts[id] + resume.counts[id],
    items: mergeFollowupItems(view(d.followups[id]), resume[id]),
  });
  const bands = [
    band('overdue', m.dashboard.followups.overdue, 'overdue'),
    band('today', m.dashboard.followups.today, 'today'),
    band('next7', m.dashboard.followups.next7, 'upcoming'),
  ];

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h1 className="text-page">{m.dashboard.title}</h1>
      <DashboardFilters niches={cat.niches} regions={cat.regions} />
      <DashboardAlerts alerts={d.alerts} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6" data-testid="kpis">
        <KpiCard label={m.dashboard.kpis.newLeads} value={format.number(k.newLeads)} hint={when} />
        <KpiCard
          label={m.dashboard.kpis.contacted}
          value={format.number(k.contacted)}
          hint={when}
        />
        <KpiCard
          label={m.dashboard.kpis.responseRate}
          value={format.percent(k.responseRate.rate)}
          hint={m.dashboard.kpis.responseHint(k.responseRate.replied, k.responseRate.contacted)}
        />
        <KpiCard
          label={m.dashboard.kpis.winRate}
          value={format.percent(k.winRate.rate)}
          hint={m.dashboard.kpis.winHint(k.winRate.won, k.winRate.lost)}
        />
        <KpiCard
          label={m.dashboard.kpis.openValue}
          value={format.money(k.openValue.value)}
          hint={m.dashboard.kpis.openHint(format.money(k.openValue.weighted), k.openValue.deals)}
        />
        <KpiCard
          label={m.dashboard.kpis.avgScore}
          value={
            k.avgScore === null ? '—' : format.number(k.avgScore, { maximumFractionDigits: 1 })
          }
          hint={m.dashboard.kpis.avgScoreHint}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <FollowupsCard bands={bands} today={spYmd(now)} />
        </div>
        <div className="min-w-0 lg:col-span-4">
          <BestNextCard leads={d.bestNext} />
        </div>
        <div className="min-w-0 lg:col-span-8">
          <FunnelCard stages={d.funnel} />
        </div>
        <div className="min-w-0 lg:col-span-4">
          <ProspectingCard p={d.prospecting} />
        </div>
        <div className="min-w-0 lg:col-span-8">
          <DistributionsCard d={d.distributions} />
        </div>
        <div className="min-w-0 lg:col-span-4">
          <Panel title={m.dashboard.activity.title}>
            {d.activity.length ? (
              <div
                role="region"
                aria-label={m.dashboard.activity.region}
                // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- a scrollable region must be keyboard reachable
                tabIndex={0}
                className="max-h-120 overflow-y-auto pr-1"
              >
                <ActivityTimeline items={d.activity} />
              </div>
            ) : (
              <Empty>{m.dashboard.activity.empty}</Empty>
            )}
          </Panel>
        </div>
      </div>
    </section>
  );
}
