'use client';

import { AlertTriangle, Check, Clock } from 'lucide-react';
import { type ReactNode } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { type ContactStatus } from '@/lib/leads/labels';
import { cn } from '@/lib/utils';

const tones = {
  neutral: 'bg-surface-3 text-text-muted border-border',
  primary: 'bg-primary/15 text-primary-text border-primary/30',
  success: 'bg-success/15 text-success-text border-success/30',
  warning: 'bg-warning/15 text-warning-text border-warning/30',
  danger: 'bg-danger/15 text-danger-text border-danger/30',
};

export function Badge({
  tone = 'neutral',
  children,
}: {
  children: ReactNode;
  tone?: keyof typeof tones;
}): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-label',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

const statusTone = {
  new: 'neutral',
  to_contact: 'primary',
  contacted: 'primary',
  no_response: 'warning',
  replied: 'success',
  negotiating: 'warning',
  client: 'success',
  lost: 'danger',
  discarded: 'neutral',
} as const satisfies Record<ContactStatus, keyof typeof tones>;

export function StatusBadge({ status }: { status: ContactStatus }): React.JSX.Element {
  const m = useMessages();

  return <Badge tone={statusTone[status]}>{m.labels.status[status]}</Badge>;
}

/**
 * Bands: >= 70 high, 40-69 medium, < 40 low. The number comes with an
 * accessible label, never color alone.
 */
export function ScoreBadge({ score }: { score: number }): React.JSX.Element {
  const m = useMessages();
  const band = score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low';
  const color = {
    high: 'bg-score-high-bg text-score-high-fg',
    mid: 'bg-score-mid-bg text-score-mid-fg',
    low: 'bg-score-low-bg text-score-low-fg',
  }[band];

  return (
    <span
      aria-label={m.common.scoreBadge[band](score)}
      className={cn(
        'tabular inline-flex min-w-9 justify-center rounded-md px-2 py-0.5 text-label font-semibold',
        color,
      )}
    >
      {score}
    </span>
  );
}

const sync = {
  synced: { tone: 'success', Icon: Check },
  pending: { tone: 'neutral', Icon: Clock },
  error: { tone: 'danger', Icon: AlertTriangle },
} as const;

export function SyncBadge({ status }: { status: keyof typeof sync }): React.JSX.Element {
  const m = useMessages();
  const { tone, Icon } = sync[status];

  return (
    <Badge tone={tone}>
      <Icon className="size-3" aria-hidden />
      {m.common.sync[status]}
    </Badge>
  );
}
