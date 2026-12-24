'use client';

import { ArrowRightLeft, Bot, MessageSquare } from 'lucide-react';

import { HBarChart, Sparkline } from '@/components/dashboard/charts';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { ResumeDealItem } from '@/components/dashboard/resume-deal-item';
import { Timeline } from '@/components/dashboard/timeline';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { BottomNavBar } from '@/components/layout/bottom-nav';
import { ReminderItem, type ReminderView } from '@/components/reminders/reminder-item';

const funnel = [
  { name: 'A diagnosticar', value: 18, amount: 4500 },
  { name: 'A abordar', value: 11, amount: 6200 },
  { name: 'Abordado', value: 7, amount: 5100 },
  { name: 'Em conversa', value: 4, amount: 7800 },
  { name: 'Em negociação', value: 2, amount: 9000 },
  { name: 'Ganho', value: 1, amount: 3000, fill: 'var(--success)' },
  { name: 'Perdido', value: 0, amount: 0, fill: 'var(--danger)' },
];
const usage = [4, 12, 30, 28, 0, 0, 22, 30, 18, 9, 30, 25, 31, 15].map((requests, i) => ({
  day: `2026-11-${String(i + 6).padStart(2, '0')}`,
  requests,
}));
const reminderBase: ReminderView = {
  id: 'demo-r1',
  leadId: 'demo-lead-1',
  leadName: 'Clínica Exemplo',
  title: 'Follow-up 1: Clínica Exemplo',
  notes: null,
  dueAt: '2026-11-19T12:30:00.000Z',
  completedAt: null,
  recordedAt: null,
  overdue: true,
  source: 'rule',
  status: 'open',
  syncError: null,
  syncStatus: 'disabled',
  whatsapp: 'https://wa.me/5511999990000',
  sessionUrl: 'https://claude.ai/chat/exemplo',
  message: {
    channel: 'whatsapp',
    body: 'Olá! Vi o site da clínica e tenho uma sugestão rápida. Posso enviar?',
    subject: null,
    bcc: null,
    url: 'https://wa.me/5511999990000?text=Ol%C3%A1!',
    missing: null,
  },
};
const reminderPlain: ReminderView = {
  ...reminderBase,
  id: 'demo-r2',
  leadId: 'demo-lead-2',
  leadName: 'Estúdio Modelo',
  title: 'Follow-up 1: Estúdio Modelo',
  dueAt: '2026-11-20T12:30:00.000Z',
  overdue: false,
  whatsapp: null,
  sessionUrl: null,
  message: null,
};
const at = (h: number): Date => new Date(Date.UTC(2026, 10, 19, h));

/**
 * KPI card, chart, timeline and bottom navigation with fictional data (SPEC
 * 7.3).
 */
export function DashboardDemo(): React.JSX.Element {
  const t = useMessages().designSystem.dashboard;
  const format = useFormat();

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <h3 className="text-label font-semibold text-text-muted">{t.kpi}</h3>
        <div className="grid grid-cols-2 gap-3">
          <KpiCard label={t.newLeads} value={52} hint={t.last30} />
          <KpiCard label={t.replyRate} value={format.percent(0.38)} hint={t.replyHint} />
          <KpiCard
            label={t.openValue}
            value={format.money(28_600)}
            hint={t.weighted(format.money(9240))}
          />
          <KpiCard label={t.overdue} value={3} hint={t.overdueHint} tone="danger" />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-label font-semibold text-text-muted">{t.charts}</h3>
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <HBarChart
            data={funnel.map(({ amount, ...s }) => ({
              ...s,
              text: `${s.value} · ${format.money(amount)}`,
            }))}
            label={t.dealsByStage}
            labelWidth={150}
            nameWidth={112}
          />
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <Sparkline
            data={usage.map(({ day, requests }) => ({ name: format.dayMonth(day), requests }))}
            budget={30}
            label={t.requestsPerDay}
          />
          <p className="text-label text-text-muted">{t.budget}</p>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-label font-semibold text-text-muted">{t.timeline}</h3>
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <Timeline
            label={t.activity}
            items={[
              {
                id: 'a',
                Icon: MessageSquare,
                title: 'WhatsApp · Clínica Exemplo',
                detail: t.firstContact,
                at: at(15),
              },
              {
                id: 'b',
                Icon: ArrowRightLeft,
                title: 'Clínica Exemplo',
                detail: `A abordar → Abordado ${t.byRule}`,
                at: at(14),
              },
              {
                id: 'c',
                Icon: Bot,
                title: t.prospected('Estúdio Modelo'),
                at: at(12),
              },
            ]}
          />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-label font-semibold text-text-muted">{t.reminder}</h3>
        <ul className="flex flex-col gap-2">
          <ReminderItem r={reminderBase} />
          <ReminderItem r={reminderPlain} />
        </ul>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-label font-semibold text-text-muted">{t.resume}</h3>
        <ul className="flex flex-col gap-2">
          <ResumeDealItem
            d={{
              dealId: 'demo-deal-1',
              dealTitle: 'Site institucional',
              leadId: 'demo-lead-3',
              leadName: 'Ateliê Exemplo',
              resumeOn: '2026-11-21',
            }}
            today="2026-11-19"
          />
        </ul>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-label font-semibold text-text-muted">{t.bottomNav}</h3>
        <div className="mx-auto w-full max-w-sm overflow-hidden rounded-lg border border-border">
          <BottomNavBar pathname="/funnel" label={t.navLabel} />
        </div>
      </div>
    </div>
  );
}
