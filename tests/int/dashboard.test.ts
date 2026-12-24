import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { dashboardSummary } from '@/lib/api/ops';
import { type Db } from '@/lib/db';
import {
  type DashboardFilters,
  funnel,
  getDashboard,
  kpis,
  resumingDeals,
} from '@/lib/services/dashboard';
import { upsertLeads } from '@/lib/services/upsert-leads';
import { SettingError } from '@/lib/validation/settings';

import { inTx, schema, seedStages } from './db';

const {
  leads,
  niches,
  regions,
  dealStages,
  deals,
  dealStageHistory,
  interactions,
  reminders,
  prospectingQueue,
  apiUsageLog,
  googleConnections,
} = schema;

// Thursday 19/11/2026, 12:00 in São Paulo.
const NOW = new Date('2026-11-19T15:00:00Z');
const at = (s: string): Date => new Date(s);
const all: DashboardFilters = { period: 'all' };

const D2 = [
  ['to_diagnose', 'A diagnosticar', 1, 5],
  ['to_contact', 'A abordar', 2, 10],
  ['contacted', 'Abordado', 3, 20],
  ['talking', 'Em conversa', 4, 35],
  ['negotiating', 'Em negociação', 5, 60],
  ['won', 'Ganho', 6, 100],
  ['lost', 'Perdido', 7, 0],
] as const;

/**
 * Fixed world (hand-written SQL): the expected numbers below were counted by
 * hand, row by row.
 */
async function world(tx: Db) {
  const [A, B] = await tx
    .insert(niches)
    .values([
      { name: 'Nicho A', ticket: 'high' },
      { name: 'Nicho B', ticket: 'low' },
    ])
    .returning();
  const [R1, R2, R3] = await tx
    .insert(regions)
    .values([
      { state: 'PR', city: 'Curitiba', neighborhood: 'Xaxim', label: 'PR - Curitiba - Xaxim' },
      { state: 'PR', city: 'Curitiba', neighborhood: 'Batel', label: 'PR - Curitiba - Batel' },
      { state: 'PR', city: 'Pinhais', label: 'PR - Pinhais' },
    ])
    .returning();
  const stages = await tx
    .insert(dealStages)
    .values(
      D2.map(([key, name, sort, p]) => ({
        key,
        name,
        sort,
        color: 'stage-1',
        isWon: key === 'won',
        isLost: key === 'lost',
        defaultProbability: p,
      })),
    )
    .returning();
  const st = Object.fromEntries(stages.map((s) => [s.key, s.id])) as Record<string, number>;

  const mk = (
    n: number,
    niche: { id: number },
    region: { id: number },
    o: Partial<typeof leads.$inferInsert>,
  ) => ({
    name: `Lead ${n}`,
    nameNormalized: `lead ${n}`,
    nicheId: niche.id,
    regionId: region.id,
    ...o,
  });
  const [L1, L2, L3, L4, L5, , L7] = await tx
    .insert(leads)
    .values([
      mk(1, A!, R1!, { contactStatus: 'contacted', score: 80, includedAt: '2026-11-10' }),
      mk(2, A!, R1!, { contactStatus: 'replied', score: 60, includedAt: '2026-11-15' }),
      mk(3, B!, R2!, { contactStatus: 'new', score: 30, includedAt: '2026-11-18', priority: 2 }),
      mk(4, B!, R2!, {
        contactStatus: 'to_contact',
        score: 75,
        includedAt: '2026-09-01',
        priority: 1,
      }),
      mk(5, A!, R2!, { contactStatus: 'lost', score: 20, includedAt: '2026-10-01' }),
      mk(6, A!, R1!, {
        contactStatus: 'new',
        score: 90,
        includedAt: '2026-11-17',
        doNotContact: true,
      }),
      mk(7, B!, R1!, {
        contactStatus: 'new',
        score: 50,
        includedAt: '2026-11-19',
        origin: 'prospecting_automatic',
        createdAt: at('2026-11-19T14:00:00Z'),
      }),
    ])
    .returning();

  const ix = (
    lead: { id: string },
    type: 'call' | 'note' | 'whatsapp',
    direction: 'inbound' | 'internal' | 'outbound',
    when: string,
  ) => ({
    leadId: lead.id,
    type,
    direction,
    summary: `${type} ${direction}`,
    occurredAt: at(when),
  });

  await tx.insert(interactions).values([
    ix(L1!, 'whatsapp', 'outbound', '2026-11-10T13:00:00Z'),
    ix(L1!, 'whatsapp', 'inbound', '2026-11-11T13:00:00Z'),
    ix(L2!, 'call', 'outbound', '2026-11-16T13:00:00Z'),
    ix(L2!, 'whatsapp', 'inbound', '2026-11-16T14:00:00Z'),
    ix(L3!, 'whatsapp', 'outbound', '2026-11-18T13:00:00Z'),
    ix(L4!, 'whatsapp', 'outbound', '2026-09-01T13:00:00Z'),
    ix(L4!, 'whatsapp', 'inbound', '2026-09-02T13:00:00Z'),
    ix(L5!, 'note', 'internal', '2026-11-01T13:00:00Z'), // a note does not count as contact
    ix(L5!, 'whatsapp', 'inbound', '2026-11-02T13:00:00Z'), // inbound without outbound
  ]);

  const deal = (
    lead: { id: string },
    stage: string,
    n: number,
    o: Partial<typeof deals.$inferInsert>,
  ) => ({
    leadId: lead.id,
    stageId: st[stage]!,
    title: `Deal ${n}`,
    position: `a${n}`,
    ...o,
  });
  const [D1, D2_, D3, D4, D5, D6] = await tx
    .insert(deals)
    .values([
      deal(L1!, 'talking', 1, { value: '1000', createdAt: at('2026-11-01T12:00:00Z') }),
      deal(L2!, 'negotiating', 2, {
        value: '2000',
        probability: 50,
        createdAt: at('2026-11-02T12:00:00Z'),
      }),
      deal(L3!, 'contacted', 3, { createdAt: at('2026-11-18T12:00:00Z') }),
      deal(L4!, 'won', 4, {
        status: 'won',
        value: '3000',
        wonAt: at('2026-11-05T12:00:00Z'),
        createdAt: at('2026-10-25T12:00:00Z'),
      }),
      deal(L5!, 'lost', 5, {
        status: 'lost',
        value: '500',
        lostAt: at('2026-10-01T12:00:00Z'),
        createdAt: at('2026-09-20T12:00:00Z'),
      }),
      deal(L7!, 'won', 6, {
        status: 'won',
        value: '800',
        wonAt: at('2026-09-15T12:00:00Z'),
        createdAt: at('2026-09-05T12:00:00Z'),
      }),
    ])
    .returning();

  // History: D2 skipped "A abordar"; D6 skipped up to Won; D5 was lost after Approached.
  const path = (
    d: { id: string },
    keys: string[],
    day: string,
  ): Array<{ dealId: string; fromStageId: null | number; movedAt: Date; toStageId: number }> =>
    keys.map((k, i) => ({
      dealId: d.id,
      fromStageId: i ? st[keys[i - 1]!]! : null,
      toStageId: st[k]!,
      movedAt: at(`${day}T${String(10 + i).padStart(2, '0')}:00:00Z`),
    }));

  await tx
    .insert(dealStageHistory)
    .values([
      ...path(D1!, ['to_diagnose', 'to_contact', 'contacted', 'talking'], '2026-11-03'),
      ...path(D2_!, ['to_diagnose', 'contacted', 'talking', 'negotiating'], '2026-11-04'),
      ...path(D3!, ['to_diagnose', 'to_contact', 'contacted'], '2026-11-18'),
      ...path(D4!, ['to_contact', 'contacted', 'talking', 'negotiating', 'won'], '2026-10-26'),
      ...path(D5!, ['to_diagnose', 'to_contact', 'contacted', 'lost'], '2026-09-21'),
      ...path(D6!, ['to_diagnose', 'to_contact', 'won'], '2026-09-06'),
    ]);

  const rem = (
    lead: { id: string },
    title: string,
    due: string,
    o: object = {},
  ): { dueAt: Date; leadId: string; title: string } => ({
    leadId: lead.id,
    title,
    dueAt: at(due),
    ...o,
  });

  await tx
    .insert(reminders)
    .values([
      rem(L1!, 'R1 atrasado', '2026-11-18T12:00:00Z'),
      rem(L2!, 'R2 atrasado', '2026-11-19T11:00:00Z'),
      rem(L1!, 'R3 hoje', '2026-11-19T20:00:00Z'),
      rem(L3!, 'R4 próximo', '2026-11-21T12:00:00Z'),
      rem(L3!, 'R5 próximo', '2026-11-26T12:00:00Z'),
      rem(L3!, 'R6 fora dos 7 dias', '2026-11-27T12:00:00Z'),
      rem(L4!, 'R7 feito', '2026-11-18T12:00:00Z', { status: 'done' }),
      rem(L4!, 'R8 cancelado', '2026-11-18T12:00:00Z', { status: 'canceled' }),
    ]);

  await tx.insert(apiUsageLog).values([
    { day: '2026-11-19', at: '09:00', requests: 20, leadsSaved: 5 },
    { day: '2026-11-19', at: '10:00', requests: 15, leadsSaved: 3 },
    { day: '2026-11-17', at: '09:00', requests: 10, leadsSaved: 2 },
    { day: '2026-11-05', at: '09:00', requests: 99, leadsSaved: 9 }, // outside the 14 days
  ]);

  const q = (
    position: number,
    sortOrder: number,
    region: { id: number },
    niche: { id: number },
    o: object,
  ): { nicheId: number; position: number; regionId: number; sortOrder: number } => ({
    position,
    sortOrder,
    regionId: region.id,
    nicheId: niche.id,
    ...o,
  });

  await tx.insert(prospectingQueue).values([
    q(1, 5, R1!, A!, { status: 'done' }),
    q(2, 4, R1!, B!, { status: 'error' }),
    q(3, 2, R2!, A!, {}),
    q(4, 1, R2!, B!, { skippedAt: at('2026-11-18T12:00:00Z') }), // snoozed: not the next one
    q(5, 3, R3!, A!, {}),
  ]);

  return { A: A!, B: B!, R1: R1!, R2: R2!, st };
}

describe('dashboard: numbers match the hand-written SQL', () => {
  it('KPIs by period: new, approached, response, won, open value, score', async () => {
    await inTx(async (tx) => {
      await world(tx);

      const k30 = await kpis(tx, { period: 30 }, NOW);

      expect(k30.newLeads).toBe(5); // L1, L2, L3, L6, L7 (L4 and L5 are older)
      expect(k30.contacted).toBe(3); // L1, L2, L3
      expect(k30.responseRate).toEqual({ rate: 2 / 3, replied: 2, contacted: 3 });
      expect(k30.winRate).toEqual({ rate: 1, won: 1, lost: 0 });
      // open: 1000 (stage prob. 35%) + 2000 (prob. 50%) + no value
      expect(k30.openValue).toEqual({ value: 3000, weighted: 1350, deals: 3 });
      // L3 (30), L4 (75), L7 (50); L6 is "Não contatar"
      expect(k30.avgScore).toBeCloseTo(155 / 3);

      const k7 = await kpis(tx, { period: 7 }, NOW);

      expect(k7.newLeads).toBe(4);
      expect(k7.responseRate).toEqual({ rate: 1 / 2, replied: 1, contacted: 2 });
      expect(k7.winRate).toEqual({ rate: null, won: 0, lost: 0 });

      const k90 = await kpis(tx, { period: 90 }, NOW);

      expect(k90.newLeads).toBe(7);
      expect(k90.winRate).toEqual({ rate: 2 / 3, won: 2, lost: 1 });

      const kAll = await kpis(tx, all, NOW);

      expect(kAll.responseRate).toEqual({ rate: 3 / 4, replied: 3, contacted: 4 });
    });
  });

  it('zero denominator becomes null, and zero responses is 0% (not null)', async () => {
    await inTx(async (tx) => {
      const { A, B, R2 } = await world(tx);
      // only L5 (inbound without outbound): nobody was approached
      const none = await kpis(tx, { period: 'all', niche: A.id, region: R2.id }, NOW);

      expect(none.contacted).toBe(0);
      expect(none.responseRate).toEqual({ rate: null, replied: 0, contacted: 0 });

      // niche B, 7 days: L3 was approached and did not respond
      const zero = await kpis(tx, { period: 7, niche: B.id }, NOW);

      expect(zero.responseRate).toEqual({ rate: 0, replied: 0, contacted: 1 });
    });
  });

  it('empty database: everything zeroed, rates and score null, no error', async () => {
    await inTx(async (tx) => {
      const d = await getDashboard(tx, { period: 30 }, NOW);

      expect(d.kpis).toEqual({
        newLeads: 0,
        contacted: 0,
        responseRate: { rate: null, replied: 0, contacted: 0 },
        winRate: { rate: null, won: 0, lost: 0 },
        openValue: { value: 0, weighted: 0, deals: 0 },
        avgScore: null,
      });
      expect(d.funnel).toEqual([]);
      expect(d.bestNext).toEqual([]);
      expect(d.activity).toEqual([]);
      expect(d.distributions.status).toEqual([]);
      expect(d.prospecting.series).toHaveLength(14);
      expect(d.prospecting.requestsToday).toBe(0);
      expect(d.prospecting.next).toBeNull();
      expect(d.followups.counts).toEqual({ overdue: 0, today: 0, next7: 0 });
    });
  });

  it('follow-ups: overdue, today and next 7 days (and the niche filter)', async () => {
    await inTx(async (tx) => {
      const { B } = await world(tx);
      const d = await getDashboard(tx, all, NOW);

      expect(d.followups.counts).toEqual({ overdue: 2, today: 1, next7: 2 });
      expect(d.followups.overdue.map((r) => r.title)).toEqual(['R1 atrasado', 'R2 atrasado']);
      expect(d.followups.today.map((r) => r.title)).toEqual(['R3 hoje']);
      expect(d.followups.next7.map((r) => r.title)).toEqual(['R4 próximo', 'R5 próximo']);

      const b = await getDashboard(tx, { period: 'all', niche: B.id }, NOW);

      expect(b.followups.counts).toEqual({ overdue: 0, today: 0, next7: 2 });
    });
  });

  it('follow-ups: brings the lead Claude session link', async () => {
    await inTx(async (tx) => {
      await world(tx);
      await tx.execute(sql`
        update leads set session_url = 'https://claude.ai/chat/x'
        where id = (select lead_id from reminders where title = 'R1 atrasado')`);

      const d = await getDashboard(tx, all, NOW);
      const byTitle = Object.fromEntries(d.followups.overdue.map((r) => [r.title, r.sessionUrl]));

      expect(byTitle['R1 atrasado']).toBe('https://claude.ai/chat/x');
      expect(byTitle['R2 atrasado']).toBeNull();
    });
  });

  it('funnel: bars per stage and conversion over the history (with skipped stages)', async () => {
    await inTx(async (tx) => {
      await world(tx);

      const f = await funnel(tx, all, NOW);
      const by = Object.fromEntries(f.map((s) => [s.key, s]));

      expect(f.map((s) => s.key)).toEqual(D2.map(([k]) => k));
      expect([by.talking!.count, by.talking!.value]).toEqual([1, 1000]);
      expect([by.negotiating!.count, by.negotiating!.value]).toEqual([1, 2000]);
      expect([by.contacted!.count, by.contacted!.value]).toEqual([1, 0]);
      expect([by.won!.count, by.won!.value]).toEqual([2, 3800]);
      expect([by.lost!.count, by.lost!.value]).toEqual([1, 500]);
      // reached each stage: 6, 6, 6, 4, 3, 2 (D2 and D6 skipped stages, D5 was lost at Approached)
      expect(f.filter((s) => !s.isLost).map((s) => s.reached)).toEqual([6, 6, 6, 4, 3, 2]);
      expect(f.filter((s) => s.toNext).map((s) => s.toNext!.rate)).toEqual([
        1,
        1,
        4 / 6,
        3 / 4,
        2 / 3,
      ]);
      expect(by.won!.toNext).toBeNull();
      expect(by.lost!.toNext).toBeNull();

      // 30 days: cohort = deals created since 21/10 (D1 to D4); won/lost only from the period
      const f30 = await funnel(tx, { period: 30 }, NOW);
      const b30 = Object.fromEntries(f30.map((s) => [s.key, s]));

      expect(f30.filter((s) => !s.isLost).map((s) => s.reached)).toEqual([4, 4, 4, 3, 2, 1]);
      expect(f30.filter((s) => s.toNext).map((s) => s.toNext!.rate)).toEqual([
        1,
        1,
        3 / 4,
        2 / 3,
        1 / 2,
      ]);
      expect([b30.won!.count, b30.won!.value]).toEqual([1, 3000]);
      expect(b30.lost!.count).toBe(0);
    });
  });

  it('funnel without deals: null conversion (0 ÷ 0), never NaN', async () => {
    await inTx(async (tx) => {
      await world(tx);
      await tx.delete(deals);

      const f = await funnel(tx, all, NOW);

      expect(f.filter((s) => s.toNext).map((s) => s.toNext!.rate)).toEqual([
        null,
        null,
        null,
        null,
        null,
      ]);
    });
  });

  it('distributions: status, niche, region and score band (thresholds 70/40)', async () => {
    await inTx(async (tx) => {
      await world(tx);

      const d = (await getDashboard(tx, all, NOW)).distributions;

      expect(d.status).toEqual([
        { status: 'new', count: 3 },
        { status: 'to_contact', count: 1 },
        { status: 'contacted', count: 1 },
        { status: 'replied', count: 1 },
        { status: 'lost', count: 1 },
      ]);
      expect(d.niche).toEqual([
        { label: 'Nicho A', count: 4 },
        { label: 'Nicho B', count: 3 },
      ]);
      expect(d.region).toEqual([
        { label: 'PR - Curitiba - Xaxim', count: 4 },
        { label: 'PR - Curitiba - Batel', count: 3 },
      ]);
      expect(d.score).toMatchObject({ high: 3, mid: 2, low: 2 });

      const d30 = (await getDashboard(tx, { period: 30 }, NOW)).distributions;

      expect(d30.status.map((s) => [s.status, s.count])).toEqual([
        ['new', 3],
        ['contacted', 1],
        ['replied', 1],
      ]);
      expect(d30.niche).toEqual([
        { label: 'Nicho A', count: 3 },
        { label: 'Nicho B', count: 2 },
      ]);
    });
  });

  it('niche distribution shows only the top 10', async () => {
    await inTx(async (tx) => {
      const [R] = await tx
        .insert(regions)
        .values({ state: 'PR', city: 'X', label: 'PR - X' })
        .returning();
      const ns = await tx
        .insert(niches)
        .values(Array.from({ length: 12 }, (_, i) => ({ name: `N${String(i).padStart(2, '0')}` })))
        .returning();

      await tx.insert(leads).values(
        ns.flatMap((x, i) =>
          Array.from({ length: i + 1 }, (_, j) => ({
            name: `L${i}-${j}`,
            nicheId: x.id,
            regionId: R!.id,
          })),
        ),
      );

      const d = (await getDashboard(tx, all, NOW)).distributions;

      expect(d.niche).toHaveLength(10);
      expect(d.niche[0]).toEqual({ label: 'N11', count: 12 });
      expect(d.niche[9]).toEqual({ label: 'N02', count: 3 });
    });
  });

  it('prospecting: today usage × budget (exceeded), 14-day sparkline and queue', async () => {
    await inTx(async (tx) => {
      await world(tx);

      const p = (await getDashboard(tx, all, NOW)).prospecting;

      expect(p.budget).toBe(30); // default
      expect([p.requestsToday, p.savedToday, p.overBudget]).toEqual([35, 8, true]);
      expect(p.series).toHaveLength(14);
      expect(p.series[0]!.day).toBe('2026-11-06');
      expect(p.series[13]).toEqual({ day: '2026-11-19', requests: 35, saved: 8 });
      expect(p.series[11]).toEqual({ day: '2026-11-17', requests: 10, saved: 2 });
      expect(p.series.reduce((s, d) => s + d.requests, 0)).toBe(45); // 05/11 is left out
      expect(p.queue).toEqual({ pending: 2, done: 1, error: 1, skipped: 1 });
      expect(p.next).toEqual({ position: 3, region: 'PR - Curitiba - Batel', niche: 'Nicho A' });
    });
  });

  it('budget exactly at the limit is not "exceeded"', async () => {
    await inTx(async (tx) => {
      await world(tx);
      await tx.insert(apiUsageLog).values({ day: '2026-11-19', at: '11:00', requests: -5 });

      const p = (await getDashboard(tx, all, NOW)).prospecting;

      expect([p.requestsToday, p.overBudget]).toEqual([30, false]);
    });
  });

  it('best next: new/to_contact, without "Não contatar", priority 1 first and then score', async () => {
    await inTx(async (tx) => {
      await world(tx);

      const best = (await getDashboard(tx, all, NOW)).bestNext;

      // L4 (priority 1), L3 (priority 2), L7 (no priority); L6 is "Não contatar"
      expect(best.map((b) => b.name)).toEqual(['Lead 4', 'Lead 3', 'Lead 7']);
    });
  });

  it('best next: at most 5, a priority tie is broken by score', async () => {
    await inTx(async (tx) => {
      const [N] = await tx.insert(niches).values({ name: 'N' }).returning();
      const [R] = await tx
        .insert(regions)
        .values({ state: 'PR', city: 'X', label: 'PR - X' })
        .returning();

      await tx.insert(leads).values(
        [10, 90, 50, 70, 30, 80, 60].map((score) => ({
          name: `S${score}`,
          nicheId: N!.id,
          regionId: R!.id,
          score,
        })),
      );

      const best = (await getDashboard(tx, all, NOW)).bestNext;

      expect(best.map((b) => b.score)).toEqual([90, 80, 70, 60, 50]);
    });
  });

  it('recent activity: mixes interactions, moves and automatic-prospecting leads, newest to oldest', async () => {
    await inTx(async (tx) => {
      const { B } = await world(tx);
      const a = (await getDashboard(tx, all, NOW)).activity;

      expect(a).toHaveLength(15);
      expect(a.map((x) => x.at.getTime())).toEqual(
        [...a.map((x) => x.at.getTime())].sort((x, y) => y - x),
      );
      expect(a[0]).toMatchObject({ kind: 'auto_lead', leadName: 'Lead 7' });
      expect(new Set(a.map((x) => x.kind))).toEqual(new Set(['auto_lead', 'interaction', 'move']));

      const b = (await getDashboard(tx, { period: 'all', niche: B.id }, NOW)).activity;

      expect(b.every((x) => ['Lead 3', 'Lead 4', 'Lead 7'].includes(x.leadName))).toBe(true);
    });
  });

  it('recent activity: a lead created by crm_upsert_leads shows as automatic prospecting', async () => {
    await inTx(async (tx) => {
      await seedStages(tx);

      const [n] = await tx
        .insert(niches)
        .values({ name: 'Nicho Rotina', ticket: 'high' })
        .returning();

      await upsertLeads(
        tx,
        {
          runId: 'run-dash',
          leads: [
            { name: 'Lead da Rotina', nicheName: n!.name, regionLabel: 'PR - Curitiba - Xaxim' },
          ],
        },
        'mcp:tok',
      );

      const a = (await getDashboard(tx, all)).activity;

      expect(a).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'auto_lead', leadName: 'Lead da Rotina' }),
          expect.objectContaining({ kind: 'move', source: 'prospecting' }),
        ]),
      );
      expect(a).toHaveLength(2);
    });
  });

  it('alerts: queue with error, exceeded budget, Google and unsynced reminders', async () => {
    await inTx(async (tx) => {
      await world(tx);

      const base = (await getDashboard(tx, all, NOW)).alerts.map((a) => a.kind);

      expect(base).toEqual(['queue_errors', 'over_budget']);

      // the numbers let the interface write its own text; `message` stays pt-BR for the APIs
      const own = (await getDashboard(tx, all, NOW)).alerts;
      const { requestsToday, budget } = (await getDashboard(tx, all, NOW)).prospecting;

      expect(own).toEqual([
        {
          kind: 'queue_errors',
          count: 1,
          message: '1 item da fila de prospecção está com erro.',
          href: '/automation',
        },
        {
          kind: 'over_budget',
          requestsToday,
          budget,
          message: `O uso da API de Places hoje (${requestsToday}) passou do orçamento diário (${budget}).`,
          href: '/automation',
        },
      ]);

      const [g] = await tx
        .insert(googleConnections)
        .values({ googleEmail: 'a@b.c', refreshTokenEnc: 'x', status: 'active' })
        .returning();

      await tx.execute(sql`update reminders set sync_status = 'error' where title = 'R1 atrasado'`);
      expect((await getDashboard(tx, all, NOW)).alerts.map((a) => a.kind)).toEqual([
        'sync_errors',
        'queue_errors',
        'over_budget',
      ]);
      await tx.execute(
        sql`update google_connections set status = 'needs_reauth' where id = ${g!.id}`,
      );
      expect((await getDashboard(tx, all, NOW)).alerts.map((a) => a.kind)).toEqual([
        'google_reauth',
        'queue_errors',
        'over_budget',
      ]);
    });
  });
});

describe('dashboard: desempenho', () => {
  it('5,000 leads with deals, interactions and reminders: the whole screen in < 1.5 s (warm database)', async () => {
    await inTx(async (tx) => {
      await world(tx);
      await tx
        .insert(niches)
        .values(
          Array.from({ length: 17 }, (_, i) => ({ name: `Nicho ${i}`, ticket: 'medium' as const })),
        );
      await tx.insert(regions).values(
        Array.from({ length: 40 }, (_, i) => ({
          state: 'PR',
          city: 'Curitiba',
          neighborhood: `Bairro ${i}`,
          label: `PR - Curitiba - Bairro ${i}`,
        })),
      );
      // ~5,000 leads with varied status, score, inclusion and niche/region
      await tx.execute(sql`
        insert into leads (name, name_normalized, niche_id, region_id, score, contact_status, included_at, priority, do_not_contact, origin)
        select 'Perf ' || g, 'perf ' || g,
               (select id from niches order by id offset (g % 19) limit 1),
               (select id from regions order by id offset (g % 43) limit 1),
               (g * 7) % 100,
               (array['new','to_contact','contacted','no_response','replied','negotiating','client','lost','discarded'])[1 + g % 9]::contact_status,
               date '2026-11-19' - (g % 120),
               case when g % 10 = 0 then g % 50 end,
               g % 97 = 0,
               case when g % 13 = 0 then 'prospecting_automatic' else 'unknown' end::lead_origin
        from generate_series(1, 5000) g`);
      // ~1,500 deals (one open per lead), with a history of 1 to 4 stages
      await tx.execute(sql`
        insert into deals (lead_id, stage_id, title, position, value, status, won_at, lost_at, created_at)
        select l.id, s.id, 'Perf deal ' || l.rn, 'p' || l.rn, (l.rn % 40) * 250,
               case when s.is_won then 'won'::deal_status when s.is_lost then 'lost'::deal_status else 'open'::deal_status end,
               case when s.is_won then timestamptz '2026-11-01' end,
               case when s.is_lost then timestamptz '2026-10-15' end,
               timestamptz '2026-11-19' - (l.rn % 90) * interval '1 day'
        from (select id, row_number() over (order by id) rn from leads where name like 'Perf %' and not do_not_contact) l
        join deal_stages s on s.sort = 1 + l.rn % 7
        where l.rn % 3 = 0`);
      await tx.execute(sql`
        insert into deal_stage_history (deal_id, from_stage_id, to_stage_id, moved_at, source)
        select d.id, null, s.id, d.created_at + (s.sort * interval '1 hour'), 'ui'
        from deals d join deal_stages s on s.sort <= (select sort from deal_stages where id = d.stage_id)
        where d.title like 'Perf deal %'`);
      // ~15,000 interactions and ~3,000 reminders
      await tx.execute(sql`
        insert into interactions (lead_id, type, direction, summary, occurred_at)
        select l.id, (array['whatsapp','call','email','note'])[1 + k % 4]::interaction_type,
               (case when k % 4 = 3 then 'internal' when k % 3 = 0 then 'inbound' else 'outbound' end)::interaction_direction,
               'perf', timestamptz '2026-11-19' - ((l.rn * 7 + k) % 100) * interval '1 day'
        from (select id, row_number() over (order by id) rn from leads where name like 'Perf %') l
        cross join generate_series(1, 3) k`);
      await tx.execute(sql`
        insert into reminders (lead_id, title, due_at)
        select id, 'Perf', timestamptz '2026-11-19 15:00:00+00' + ((rn % 21) - 7) * interval '1 day'
        from (select id, row_number() over (order by id) rn from leads where name like 'Perf %' and not do_not_contact) l
        where rn % 2 = 0`);
      await tx.execute(sql`analyze leads, deals, deal_stage_history, interactions, reminders`);

      const [c] = (
        await tx.execute(
          sql`select (select count(*) from leads) leads, (select count(*) from deals) deals, (select count(*) from interactions) interactions, (select count(*) from reminders) reminders`,
        )
      ).rows as Array<Record<string, string>>;

      expect(Number(c!.leads)).toBeGreaterThanOrEqual(5000);
      expect(Number(c!.deals)).toBeGreaterThan(1500);
      expect(Number(c!.interactions)).toBeGreaterThan(14000);
      expect(Number(c!.reminders)).toBeGreaterThan(2000);

      const filters: DashboardFilters[] = [
        { period: 30 },
        { period: 'all' },
        { period: 7, niche: 3, region: 5 },
      ];
      for (const f of filters) {
        await getDashboard(tx, f, NOW); // aquece (plano, cache)

        const t0 = performance.now();
        const d = await getDashboard(tx, f, NOW);
        const ms = performance.now() - t0;

        console.info(`dashboard (${f.period}): ${ms.toFixed(0)} ms`);

        if (!f.niche) expect(d.kpis.newLeads).toBeGreaterThan(0);

        expect(ms).toBeLessThan(1500);
      }
    });
  }, 120_000);
});

describe('dashboard: settings and crm_dashboard_summary', () => {
  it('score_thresholds in the pre-0005 format throws SettingError, not ZodError', async () => {
    await inTx(async (tx) => {
      const value = {
        green: 70,
        yellow: 40,
        minRating: 4,
        minReviews: 20,
        ticketPoints: { alto: 15, medio: 7.5, baixo: 0 },
      };

      await tx
        .insert(schema.settings)
        .values({ key: 'score_thresholds', value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });

      const err = await getDashboard(tx, { period: 30 }).catch((e: unknown) => e);

      expect(err).toBeInstanceOf(SettingError);
      expect((err as SettingError).key).toBe('score_thresholds');
    });
  });

  it('the tool answers for {}, 30, "30" and "all"; {} and "30" are equivalent to 30', async () => {
    await inTx(async (tx) => {
      await world(tx); // a queue item with an error: there is an alert to project

      const run = (x: object) =>
        dashboardSummary.run(dashboardSummary.input.parse(x), { db: tx, actor: 'test' });
      const base = await run({ period: 30 });

      expect(base).toHaveProperty('kpis');

      const { alerts } = base as { alerts: object[] };

      expect(alerts).not.toEqual([]);
      for (const a of alerts) expect(Object.keys(a)).toEqual(['kind', 'message', 'href']);

      expect(await run({})).toEqual(base);
      expect(await run({ period: '30' })).toEqual(base);
      expect(await run({ period: 'all' })).toHaveProperty('kpis');
    });
  });
});

describe('dashboard: postponed deals', () => {
  /**
   * Builds on `world()`: Deal 2 (R$ 2000, negotiating) is postponed until
   * 26/11, Deal 3 (no value, contacted) has its resume date today (job not run
   * yet, so it counts as active), and the reminders R1 and R2 point to Deal 1
   * (active) and Deal 2 (postponed).
   */
  async function postponedWorld(tx: Db) {
    const w = await world(tx);

    await tx.execute(
      sql`update deals set snoozed_until = '2026-11-26', snoozed_at = ${at('2026-11-18T12:00:00Z').toISOString()}::timestamptz where title = 'Deal 2'`,
    );
    await tx.execute(
      sql`update deals set snoozed_until = '2026-11-19', snoozed_at = ${at('2026-11-12T12:00:00Z').toISOString()}::timestamptz where title = 'Deal 3'`,
    );
    await tx.execute(
      sql`update reminders set deal_id = (select id from deals where title = 'Deal 1') where title = 'R1 atrasado'`,
    );
    await tx.execute(
      sql`update reminders set deal_id = (select id from deals where title = 'Deal 2') where title = 'R2 atrasado'`,
    );

    return w;
  }

  it('KPIs: open value, weighted and count skip postponed deals by default', async () => {
    await inTx(async (tx) => {
      await postponedWorld(tx);

      const off = await kpis(tx, { period: 30 }, NOW);
      const on = await kpis(tx, { period: 30, includeSnoozed: true }, NOW);

      // Deal 1 (R$ 1000 at 35%) and Deal 3 (resume date arrived)
      expect(off.openValue).toEqual({ value: 1000, weighted: 350, deals: 2 });
      expect(on.openValue).toEqual({ value: 3000, weighted: 1350, deals: 3 });
      expect(off.winRate).toEqual(on.winRate);
    });
  });

  it('funnel: per-stage bars skip postponed deals, conversion does not change', async () => {
    await inTx(async (tx) => {
      await postponedWorld(tx);

      const off = await funnel(tx, all, NOW);
      const on = await funnel(tx, { ...all, includeSnoozed: true }, NOW);
      const by = (f: typeof off) => Object.fromEntries(f.map((s) => [s.key, s]));

      expect([by(off).negotiating!.count, by(off).negotiating!.value]).toEqual([0, 0]);
      expect([by(on).negotiating!.count, by(on).negotiating!.value]).toEqual([1, 2000]);
      // the resumed Deal 3 and the won/lost bars are unaffected
      expect(by(off).contacted!.count).toBe(1);
      expect([by(off).won!.count, by(off).lost!.count]).toEqual([2, 1]);
      expect(off.map((s) => [s.reached, s.toNext])).toEqual(on.map((s) => [s.reached, s.toNext]));
    });
  });

  it('follow-ups: reminders linked to a postponed deal drop out of counts and lists', async () => {
    await inTx(async (tx) => {
      await postponedWorld(tx);

      const off = await getDashboard(tx, all, NOW);
      const on = await getDashboard(tx, { ...all, includeSnoozed: true }, NOW);

      expect(off.followups.counts).toEqual({ overdue: 1, today: 1, next7: 2 });
      expect(off.followups.overdue.map((r) => r.title)).toEqual(['R1 atrasado']);
      expect(on.followups.counts).toEqual({ overdue: 2, today: 1, next7: 2 });
      expect(on.followups.overdue.map((r) => r.title)).toEqual(['R1 atrasado', 'R2 atrasado']);
    });
  });

  it('a snooze date that arrived counts as active again', async () => {
    await inTx(async (tx) => {
      await postponedWorld(tx);

      const later = new Date('2026-11-26T15:00:00Z');
      const k = await kpis(tx, { period: 'all' }, later);

      expect(k.openValue).toEqual({ value: 3000, weighted: 1350, deals: 3 });
    });
  });

  it('best next, distributions, alerts and activity do not depend on the filter', async () => {
    await inTx(async (tx) => {
      await postponedWorld(tx);

      const off = await getDashboard(tx, all, NOW);
      const on = await getDashboard(tx, { ...all, includeSnoozed: true }, NOW);

      expect(off.bestNext).toEqual(on.bestNext);
      expect(off.distributions).toEqual(on.distributions);
      expect(off.alerts).toEqual(on.alerts);
      expect(off.activity).toEqual(on.activity);
    });
  });

  it('crm_dashboard_summary: include_snoozed defaults to false and counts them when true', async () => {
    await inTx(async (tx) => {
      await postponedWorld(tx);
      // the tool uses the real clock, so Deal 2 must be postponed far ahead
      await tx.execute(sql`update deals set snoozed_until = '2099-01-01' where title = 'Deal 2'`);

      const run = (x: object) =>
        dashboardSummary.run(dashboardSummary.input.parse(x), { db: tx, actor: 'test' });
      const deals = async (x: object): Promise<number> =>
        ((await run(x)) as Awaited<ReturnType<typeof getDashboard>>).kpis.openValue.deals;

      expect(await run({ period: 'all', include_snoozed: false })).toEqual(
        await run({ period: 'all' }),
      );
      expect(await deals({ period: 'all' })).toBe(2);
      expect(await deals({ period: 'all', include_snoozed: true })).toBe(3);
      expect(() => dashboardSummary.input.parse({ include_snoozed: 'yes' })).toThrow();
    });
  });
});

describe('dashboard: resume items', () => {
  /**
   * Open deals: Deal 1 (Lead 1, niche A), Deal 2 (Lead 2, A), Deal 3 (Lead 3,
   * B). Today is 2026-11-19. Extra deals: Lead 4 (B) at +1, Lead 5 (A) at +8
   * and the do-not-contact Lead 7 (B) at +2; the won Deal 4 keeps an old date.
   */
  async function resumeWorld(tx: Db) {
    const w = await world(tx);
    const extra = async (n: number, title: string): Promise<void> => {
      const [l] = await tx
        .select({ id: leads.id })
        .from(leads)
        .where(sql`${leads.name} = ${`Lead ${n}`}`);

      await tx
        .insert(deals)
        .values({ leadId: l!.id, stageId: w.st.contacted!, title, position: `z${title}` });
    };

    await extra(4, 'Deal plus1');
    await extra(5, 'Deal plus8');
    await extra(7, 'Deal dnc');
    // the trigger refuses deals for a do-not-contact lead, so flag it afterwards
    await tx.execute(sql`update leads set do_not_contact = true where name = 'Lead 7'`);

    const set = (title: string, ymd: string) =>
      tx.execute(
        sql`update deals set snoozed_until = ${ymd}::date, snoozed_at = now() where title = ${title}`,
      );

    await set('Deal 1', '2026-11-18');
    await set('Deal 2', '2026-11-19');
    await set('Deal 3', '2026-11-26');
    await set('Deal plus1', '2026-11-20');
    await set('Deal plus8', '2026-11-27');
    await set('Deal dnc', '2026-11-21');
    await set('Deal 4', '2026-01-01'); // won: never shown

    return w;
  }

  const titles = (rows: Array<{ dealTitle: string }>): string[] => rows.map((r) => r.dealTitle);

  it('buckets by São Paulo date and excludes later, won and do-not-contact deals', async () => {
    await inTx(async (tx) => {
      await resumeWorld(tx);

      const r = await resumingDeals(tx, all, NOW);

      expect(titles(r.overdue)).toEqual(['Deal 1']);
      expect(titles(r.today)).toEqual(['Deal 2']);
      expect(titles(r.next7)).toEqual(['Deal plus1', 'Deal 3']);
      expect(r.counts).toEqual({ overdue: 1, today: 1, next7: 2 });
      expect(r.today[0]).toMatchObject({ leadName: 'Lead 2', resumeOn: '2026-11-19' });
    });
  });

  it('ignores deals that are not postponed', async () => {
    await inTx(async (tx) => {
      await resumeWorld(tx);
      await tx.execute(sql`update deals set snoozed_until = null, snoozed_at = null`);

      expect((await resumingDeals(tx, all, NOW)).counts).toEqual({
        overdue: 0,
        today: 0,
        next7: 0,
      });
    });
  });

  it('applies the niche filter and ignores includeSnoozed', async () => {
    await inTx(async (tx) => {
      const { B } = await resumeWorld(tx);
      const r = await resumingDeals(tx, { ...all, niche: B.id }, NOW);

      expect(titles(r.next7)).toEqual(['Deal plus1', 'Deal 3']);
      expect(r.counts).toEqual({ overdue: 0, today: 0, next7: 2 });
      expect(await resumingDeals(tx, { ...all, includeSnoozed: true }, NOW)).toEqual(
        await resumingDeals(tx, all, NOW),
      );
    });
  });

  it('does not add resume items to getDashboard followups (MCP output)', async () => {
    await inTx(async (tx) => {
      await world(tx);

      const d = await getDashboard(tx, all, NOW);

      expect(Object.keys(d.followups).sort()).toEqual(['counts', 'next7', 'overdue', 'today']);
      expect(d.followups.counts).toEqual({ overdue: 2, today: 1, next7: 2 });
    });
  });
});
