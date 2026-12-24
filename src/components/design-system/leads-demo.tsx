'use client';

import { SearchX } from 'lucide-react';
import { useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { LeadsTable } from '@/components/leads/leads-table';
import { ScoreBreakdown } from '@/components/leads/score-breakdown';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { type LeadListRow } from '@/lib/services/lead-list';

const sample: LeadListRow[] = [
  ['Clínica Exemplo Um', 85, 'new', 'social_only', '5.0', 83, true, 'Abordar por WhatsApp', 1],
  ['Escritório Exemplo Dois', 55, 'contacted', 'bad', '4.5', 40, false, 'Ligar na segunda', null],
  ['Estúdio Exemplo Três', 20, 'discarded', 'good', null, null, false, null, null],
].map(([name, score, status, site, rating, reviews, wa, next, priority], i) => ({
  id: `demo-${i}`,
  name: name as string,
  score: score as number,
  origin: 'unknown' as const,
  contactStatus: status as LeadListRow['contactStatus'],
  websiteStatus: site as LeadListRow['websiteStatus'],
  mapsRating: rating as null | string,
  mapsReviews: reviews as null | number,
  hasWhatsapp: wa as boolean,
  nextAction: next as null | string,
  lastContactAt: i === 1 ? new Date('2026-11-15T15:00:00Z') : null,
  priority: priority as null | number,
  sessionUrl: null,
  doNotContact: i === 2,
  phone: null,
  placeId: null,
  nicheName: 'Clínicas odontológicas',
  regionLabel: 'PR - Curitiba - Xaxim',
  sortValue: '',
}));

/**
 * The phase 2 components with fictional data (nothing here touches the
 * database).
 */
export function LeadsDemo(): React.JSX.Element {
  const t = useMessages().designSystem.leads;
  const [side, setSide] = useState(false);
  const [center, setCenter] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-label text-text-muted">{t.table}</p>
        <div className="[&>div]:h-64!">
          <LeadsTable
            initialRows={sample}
            initialCursor={null}
            qs=""
            columns={[
              'score',
              'name',
              'niche',
              'status',
              'site',
              'rating',
              'nextAction',
              'priority',
            ]}
            sort="score"
            dir="desc"
            onSort={() => {}}
            onOpen={() => setSide(true)}
            loadMore={async () => ({ rows: [], nextCursor: null })}
            update={async () => ({ ok: true })}
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="text-label text-text-muted">{t.empty}</p>
          <EmptyState
            icon={SearchX}
            title={t.emptyTitle}
            action={<Button variant="secondary">{t.clear}</Button>}
          >
            {t.emptyText}
          </EmptyState>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-label text-text-muted">{t.skeleton}</p>
          <Skeleton className="h-6 w-1/2" />
          <TableSkeleton rows={4} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="text-label text-text-muted">{t.score}</p>
          <ScoreBreakdown
            score={85}
            weights={{
              website: 30,
              reputation: 20,
              marketing: 15,
              ticket: 15,
              directContact: 10,
              competition: 10,
            }}
            breakdown={{
              website: 30,
              reputation: 20,
              marketing: 0,
              ticket: 15,
              directContact: 10,
              competition: 10,
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-label text-text-muted">{t.tabs}</p>
          <Tabs
            label={t.tabsLabel}
            tabs={[
              { id: 'a', label: t.tab.summary },
              { id: 'b', label: t.tab.interactions },
              { id: 'c', label: t.tab.data },
            ].map((tab) => ({ ...tab, panel: <p className="text-body">{t.panel(tab.label)}</p> }))}
          />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setCenter(true)}>
              {t.openDialog}
            </Button>
            <Button variant="secondary" onClick={() => setSide(true)}>
              {t.openDrawer}
            </Button>
          </div>
        </div>
      </div>

      <Dialog
        open={center}
        onClose={() => setCenter(false)}
        title={t.dialog}
        description={t.dialogDescription}
      >
        <p className="text-body">{t.dialogText}</p>
      </Dialog>
      <Dialog open={side} onClose={() => setSide(false)} title={t.drawer} variant="side">
        <p className="text-body">{t.drawerText}</p>
      </Dialog>
    </div>
  );
}
