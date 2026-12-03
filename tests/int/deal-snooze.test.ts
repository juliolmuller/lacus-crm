import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { type Db } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { dealActiveSql, snoozeDeal, unsnoozeDeal } from '@/lib/services/deal-snooze';
import {
  createDeal,
  getDealDetail,
  listBoard,
  loseDeal,
  moveDeal,
  winDeal,
} from '@/lib/services/deals';
import { runResumeDealsJob } from '@/lib/services/jobs';
import { setDoNotContact } from '@/lib/services/leads';

import { inTx, schema } from './db';

const { leads, niches, regions, dealStages, deals, auditLog } = schema;

// 10/03/2027 12:00 em São Paulo
const NOW = new Date('2027-03-10T15:00:00Z');

const STAGES = [
  ['to_diagnose', 1, 'to_contact'],
  ['contacted', 2, 'contacted'],
  ['won', 3, 'client'],
  ['lost', 4, 'lost'],
] as const;

async function world(tx: Db) {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();

  await tx.insert(dealStages).values(
    STAGES.map(([key, sort, leadStatus]) => ({
      key,
      name: key,
      sort,
      leadStatus,
      color: 'stage-1',
      isWon: key === 'won',
      isLost: key === 'lost',
      defaultProbability: 10,
    })),
  );

  const ls = await tx
    .insert(leads)
    .values(
      [1, 2].map((i) => ({
        name: `Lead ${i}`,
        nameNormalized: `lead ${i}`,
        nicheId: niche!.id,
        regionId: region!.id,
      })),
    )
    .returning();
  const deal = (i = 0) => createDeal(tx, { leadId: ls[i]!.id, source: 'ui' });
  const row = async (id: string) => (await tx.select().from(deals).where(eq(deals.id, id)))[0]!;
  const audits = (id: string, action?: string) =>
    tx
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.entity, 'deal'),
          eq(auditLog.entityId, id),
          ...(action ? [eq(auditLog.action, action)] : []),
        ),
      );

  return { ls, deal, row, audits };
}

describe('snoozeDeal / unsnoozeDeal', () => {
  it('adia, audita e permite trocar a data', () =>
    inTx(async (tx) => {
      const { deal, audits } = await world(tx);
      const d = await deal();
      const a = await snoozeDeal(tx, {
        dealId: d.id,
        until: '2027-04-01',
        actor: 'user',
        now: NOW,
      });

      expect(a).toMatchObject({ status: 'open', snoozedUntil: '2027-04-01', snoozedAt: NOW });

      const b = await snoozeDeal(tx, {
        dealId: d.id,
        until: '2027-05-01',
        actor: 'user',
        now: NOW,
      });

      expect(b.snoozedUntil).toBe('2027-05-01');

      const log = await audits(d.id, 'snooze');

      expect(log.map((l) => l.diff)).toEqual([
        { from: null, to: '2027-04-01' },
        { from: '2027-04-01', to: '2027-05-01' },
      ]);
    }));

  it('reativa e audita; reativar uma negociação ativa não faz nada', () =>
    inTx(async (tx) => {
      const { deal, audits } = await world(tx);
      const d = await deal();

      expect((await unsnoozeDeal(tx, { dealId: d.id, actor: 'user' })).id).toBe(d.id);
      expect(await audits(d.id)).toHaveLength(0);

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });

      const u = await unsnoozeDeal(tx, { dealId: d.id, actor: 'mcp:t1' });

      expect(u).toMatchObject({ snoozedUntil: null, snoozedAt: null });
      expect((await audits(d.id, 'unsnooze')).map((l) => [l.actor, l.diff])).toEqual([
        ['mcp:t1', { until: '2027-04-01', reason: 'manual' }],
      ]);
      // segunda vez: no-op
      await unsnoozeDeal(tx, { dealId: d.id, actor: 'user' });
      expect(await audits(d.id, 'unsnooze')).toHaveLength(1);
    }));

  it('recusa negociações ganhas ou perdidas, inexistentes e datas inválidas', () =>
    inTx(async (tx) => {
      const { deal, ls } = await world(tx);
      const won = await deal(0);

      await winDeal(tx, { dealId: won.id });
      await expect(
        snoozeDeal(tx, { dealId: won.id, until: '2027-04-01', actor: 'user', now: NOW }),
      ).rejects.toMatchObject({ code: 'NOT_OPEN' });

      const lost = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });

      await loseDeal(tx, { dealId: lost.id, reason: 'Timing' });
      await expect(
        snoozeDeal(tx, { dealId: lost.id, until: '2027-04-01', actor: 'user', now: NOW }),
      ).rejects.toMatchObject({ code: 'NOT_OPEN' });
      // reativar fechada: no-op
      await expect(unsnoozeDeal(tx, { dealId: lost.id, actor: 'user' })).resolves.toBeTruthy();
      await expect(
        snoozeDeal(tx, {
          dealId: '00000000-0000-4000-8000-000000000000',
          until: '2027-04-01',
          actor: 'user',
          now: NOW,
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }));

  it('data inválida vira INVALID_DATE', () =>
    inTx(async (tx) => {
      const { deal } = await world(tx);
      const d = await deal();

      for (const until of ['2027-03-10', '2026-01-01', '2028-03-11', '2027-02-30'])
        await expect(
          snoozeDeal(tx, { dealId: d.id, until, actor: 'user', now: NOW }),
        ).rejects.toMatchObject({ code: 'INVALID_DATE' });
    }));
});

describe('encerrar limpa o adiamento', () => {
  it('ganho e perda', () =>
    inTx(async (tx) => {
      const { deal, ls, row } = await world(tx);
      const a = await deal(0);
      const b = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });

      for (const d of [a, b])
        await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });

      await winDeal(tx, { dealId: a.id });
      await loseDeal(tx, { dealId: b.id, reason: 'Timing' });

      for (const d of [a, b])
        expect(await row(d.id)).toMatchObject({ snoozedUntil: null, snoozedAt: null });
    }));

  it('"Não contatar" no lead', () =>
    inTx(async (tx) => {
      const { deal, ls, row } = await world(tx);
      const d = await deal();

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });
      await setDoNotContact(tx, ls[0]!.id, { optOut: true, reason: 'pediu' });
      expect(await row(d.id)).toMatchObject({
        status: 'lost',
        snoozedUntil: null,
        snoozedAt: null,
      });
    }));
});

describe('regras de leitura e restrições', () => {
  it('negociação adiada ainda bloqueia uma segunda aberta do lead', () =>
    inTx(async (tx) => {
      const { deal, ls } = await world(tx);
      const d = await deal();

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });
      await expect(createDeal(tx, { leadId: ls[0]!.id, source: 'ui' })).rejects.toMatchObject({
        code: 'OPEN_EXISTS',
      });
    }));

  it('CHECK: só um dos campos preenchido é recusado', () =>
    inTx(async (tx) => {
      const { deal } = await world(tx);
      const d = await deal();

      await expect(
        tx.transaction((sp) =>
          sp.update(deals).set({ snoozedUntil: '2027-04-01' }).where(eq(deals.id, d.id)),
        ),
      ).rejects.toSatisfy(
        (e: { cause?: { code?: string }; code?: string }) => (e.cause?.code ?? e.code) === '23514',
      );
    }));

  it('o quadro e o detalhe expõem snoozedUntil', () =>
    inTx(async (tx) => {
      const { deal } = await world(tx);
      const d = await deal();

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });

      const { cards } = await listBoard(tx, { includeSnoozed: true, today: spYmd(NOW) });
      const card = cards.find((c) => c.id === d.id);

      expect(card?.snoozedUntil).toBe('2027-04-01');
      expect(card?.snoozed).toBe(true);
      expect((await getDealDetail(tx, d.id))?.deal.snoozedUntil).toBe('2027-04-01');
    }));

  describe('listBoard', () => {
    const today = spYmd(NOW);
    const setup = async (tx: Db) => {
      const w = await world(tx);
      const snoozed = await w.deal(0);
      const sibling = await w.deal(1);

      await tx.update(deals).set({ value: '1000.00' }).where(eq(deals.id, snoozed.id));
      await tx.update(deals).set({ value: '500.00' }).where(eq(deals.id, sibling.id));
      await snoozeDeal(tx, { dealId: snoozed.id, until: '2027-04-01', actor: 'user', now: NOW });

      return { snoozed, sibling };
    };
    const first = (stages: Array<{ count: number; total: string }>) => stages[0]!;

    it('hides postponed deals, counts and sums by default', () =>
      inTx(async (tx) => {
        const { snoozed, sibling } = await setup(tx);
        const { cards, stages, snoozedCount } = await listBoard(tx, { today });

        expect(cards.map((c) => c.id)).toEqual([sibling.id]);
        expect(first(stages)).toMatchObject({ count: 1, total: '500.00' });
        expect(snoozedCount).toBe(1);
        expect(cards.some((c) => c.id === snoozed.id)).toBe(false);
      }));

    it('shows them, with counts and sums, when includeSnoozed is set', () =>
      inTx(async (tx) => {
        const { snoozed } = await setup(tx);
        const { cards, stages, snoozedCount } = await listBoard(tx, {
          includeSnoozed: true,
          today,
        });

        expect(cards.find((c) => c.id === snoozed.id)).toMatchObject({
          snoozed: true,
          snoozedUntil: '2027-04-01',
        });
        expect(first(stages)).toMatchObject({ count: 2, total: '1500.00' });
        expect(snoozedCount).toBe(1);
      }));

    it('treats a deal whose resume date is today as active', () =>
      inTx(async (tx) => {
        const { snoozed } = await setup(tx);
        const { cards, stages, snoozedCount } = await listBoard(tx, { today: '2027-04-01' });

        expect(cards.find((c) => c.id === snoozed.id)).toMatchObject({ snoozed: false });
        expect(first(stages).count).toBe(2);
        expect(snoozedCount).toBe(0);
      }));

    it('keeps the postponement when the deal moves to another open stage', () =>
      inTx(async (tx) => {
        const { snoozed } = await setup(tx);
        const [contacted] = await tx
          .select()
          .from(dealStages)
          .where(eq(dealStages.key, 'contacted'));

        await moveDeal(tx, {
          dealId: snoozed.id,
          stageId: contacted!.id,
          prevId: null,
          nextId: null,
        });

        const { cards, snoozedCount } = await listBoard(tx, { today });

        expect(cards.some((c) => c.id === snoozed.id)).toBe(false);
        expect(snoozedCount).toBe(1);
        expect(
          (await listBoard(tx, { includeSnoozed: true, today })).cards.find(
            (c) => c.id === snoozed.id,
          ),
        ).toMatchObject({ stageId: contacted!.id, snoozedUntil: '2027-04-01' });
      }));
  });

  it('dealActiveSql: amanhã fora, hoje dentro', () =>
    inTx(async (tx) => {
      const { deal, ls } = await world(tx);
      const a = await deal(0);
      const b = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
      await snoozeDeal(tx, { dealId: b.id, until: '2027-03-12', actor: 'user', now: NOW });

      const ids = async (today: string) =>
        (await tx.select({ id: deals.id }).from(deals).where(dealActiveSql(today)))
          .map((r) => r.id)
          .sort();

      expect(await ids('2027-03-10')).toEqual([]);
      expect(await ids('2027-03-11')).toEqual([a.id]);
      expect(await ids('2027-03-12')).toEqual([a.id, b.id].sort());
    }));
});

describe('job diário resume-deals', () => {
  it('retoma só as negociações cuja data chegou, de forma idempotente e auditada', () =>
    inTx(async (tx) => {
      const { deal, ls, row, audits } = await world(tx);
      const a = await deal(0);
      const b = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
      await snoozeDeal(tx, { dealId: b.id, until: '2027-03-12', actor: 'user', now: NOW });

      // 06:00 UTC = 03:00 em São Paulo, já no dia 11
      const now = new Date('2027-03-11T06:00:00Z');
      const r1 = await runResumeDealsJob(tx, { executionId: 'r1', now });

      expect(r1.duplicate === false && r1.stats.resumed).toBe(1);
      expect(await row(a.id)).toMatchObject({ snoozedUntil: null, snoozedAt: null });
      expect(await row(b.id)).toMatchObject({ snoozedUntil: '2027-03-12' });
      expect(await audits(a.id, 'unsnooze')).toMatchObject([
        { actor: 'job', diff: { until: '2027-03-11', reason: 'due' } },
      ]);

      const r2 = await runResumeDealsJob(tx, { executionId: 'r2', now });

      expect(r2.duplicate === false && r2.stats.resumed).toBe(0);
      expect(await audits(a.id, 'unsnooze')).toHaveLength(1);
      expect(await runResumeDealsJob(tx, { executionId: 'r2', now })).toEqual({ duplicate: true });
    }));

  it('antes da meia-noite de São Paulo ainda não retoma; recupera dias perdidos', () =>
    inTx(async (tx) => {
      const { deal, row } = await world(tx);
      const a = await deal();

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
      // 02:59 UTC do dia 11 = 23:59 do dia 10 em São Paulo
      await runResumeDealsJob(tx, { now: new Date('2027-03-11T02:59:00Z') });

      expect((await row(a.id)).snoozedUntil).toBe('2027-03-11');

      // o job de um dia falhou: o do dia 14 ainda retoma
      const r = await runResumeDealsJob(tx, { now: new Date('2027-03-14T06:00:00Z') });

      expect(r.duplicate === false && r.stats.resumed).toBe(1);
      expect((await row(a.id)).snoozedUntil).toBeNull();
    }));

  it('não toca em negociação ganha ou perdida', () =>
    inTx(async (tx) => {
      const { deal, row } = await world(tx);
      const a = await deal();

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
      await winDeal(tx, { dealId: a.id });

      const r = await runResumeDealsJob(tx, { now: new Date('2027-03-11T06:00:00Z') });

      expect(r.duplicate === false && r.stats.resumed).toBe(0);
      expect((await row(a.id)).status).toBe('won');
    }));
});
