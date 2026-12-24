'use client';

import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudOff,
  Copy,
  Mail,
  MessageCircle,
  Pencil,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  cancelReminderAction,
  completeReminderAction,
  markNoResponseAction,
  snoozeReminderAction,
  syncNowAction,
  updateReminderAction,
} from '@/app/(app)/calendar/actions';
import { useInteractionEffectsConfirm } from '@/components/funnel/interaction-effects-dialog';
import { InteractionFields, readInteraction } from '@/components/funnel/interaction-form';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { BackdatedBadge } from '@/components/ui/backdated-badge';
import { Button } from '@/components/ui/button';
import { ClaudeIcon } from '@/components/ui/claude-icon';
import { Dialog } from '@/components/ui/dialog';
import { Field, TextareaField } from '@/components/ui/field';
import { spInputValue } from '@/lib/followups/business-days';
import { snoozePresets } from '@/lib/followups/snooze';
import { safeUrl } from '@/lib/leads/links';
import { cn } from '@/lib/utils';
import { type InteractionDecision } from '@/lib/validation/settings';

import {
  draftFrom,
  draftToMessage,
  type MessageDraft,
  ReminderMessageFields,
} from './reminder-message-fields';

export interface ReminderView {
  /**
   * When it was completed (ISO); null while open.
   */
  completedAt: null | string;
  dueAt: string; // ISO
  id: string;
  leadId: string;
  leadName: string;
  /**
   * Ready-to-send message with the link computed from the lead's current
   * phone/e-mail (`missing` says what the lead lacks).
   */
  message: {
    bcc: null | string;
    body: string;
    channel: 'email' | 'other' | 'whatsapp';
    missing: 'email' | 'phone' | null;
    subject: null | string;
    url: null | string;
  } | null;
  notes: null | string;
  /**
   * Became due before now (computed on the server)
   */
  overdue: boolean;
  /**
   * Real recording time (ISO), set only when the completion was backdated.
   */
  recordedAt: null | string;
  /**
   * Raw Claude session link of the lead; sanitized when rendering.
   */
  sessionUrl?: null | string;
  source: 'manual' | 'mcp' | 'rule';
  status: 'canceled' | 'done' | 'open';
  syncError: null | string;
  syncStatus: 'disabled' | 'error' | 'pending' | 'synced';
  title: string;
  whatsapp: null | string;
}

const syncMeta = {
  synced: { Icon: CheckCircle2, cls: 'text-success-text' },
  pending: { Icon: Clock, cls: 'text-text-muted' },
  error: { Icon: AlertTriangle, cls: 'text-danger-text' },
  disabled: { Icon: CloudOff, cls: 'text-text-muted' },
} as const;

function SyncIcon({
  status,
  error,
}: {
  error: null | string;
  status: ReminderView['syncStatus'];
}): React.JSX.Element {
  const m = useMessages();
  const { Icon, cls } = syncMeta[status];
  const text = m.calendar.reminder.sync[status];
  const label = error ? `${text}: ${error}` : text;

  return (
    <span title={label} className={cn('inline-flex', cls)}>
      <Icon className="size-4" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

type Dlg = 'complete' | 'edit' | 'snooze' | null;
const SWIPE = 90;
/**
 * Text shortcuts (WhatsApp, Sessão): 32 px box; the pseudo-element extends the
 * touch area to 44 px vertically (the label already exceeds that in the
 * horizontal).
 */
const SHORTCUT_LINK =
  "relative inline-flex h-8 items-center gap-2 rounded-md px-3 text-body font-medium before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] hover:bg-surface-3";

/**
 * Send link on the "Mensagem pronta" line: the channel name is the link text,
 * 44 px tall.
 */
const MESSAGE_LINK =
  'inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-primary underline-offset-4 hover:underline';

/**
 * Reminder item (list, drawer and deal page). On mobile: swipe → complete, ←
 * postpone (equivalent buttons always visible).
 */
export function ReminderItem({
  r,
  showLead = true,
}: {
  r: ReminderView;
  showLead?: boolean;
}): React.JSX.Element {
  const format = useFormat();
  const m = useMessages();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [withInteraction, setWithInteraction] = useState(false);
  const { confirm, dialog: effectsDialog } = useInteractionEffectsConfirm();
  const [draft, setDraft] = useState<MessageDraft>(() => draftFrom(r.message));
  const [dx, setDx] = useState(0);
  const [showMessage, setShowMessage] = useState(false);
  const previewId = useId();
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const due = new Date(r.dueAt);
  const open = r.status === 'open';
  const overdue = open && r.overdue;
  const session = safeUrl(r.sessionUrl);
  const close = (): void => setDlg(null);
  const msg = r.message;
  const waMessage = msg?.channel === 'whatsapp' && msg.url ? msg.url : null;
  const copyMessage = (): void => {
    if (!msg) return;

    navigator.clipboard.writeText(msg.body).then(
      () => toast.success(m.calendar.message.copied),
      () => toast.error(m.calendar.message.copyFailed),
    );
  };

  const run = (fn: () => Promise<{ error?: string; ok: boolean }>, ok: string): void =>
    start(async () => {
      const res = await fn();

      if (!res.ok) {
        toast.error(res.error ?? m.errors.unknown);

        return;
      }

      toast.success(ok);
      close();
      router.refresh();
    });

  const complete = (interaction: ({ direction?: unknown; type?: unknown } & object) | null): void =>
    start(async () => {
      let decision: InteractionDecision | undefined;

      if (interaction) {
        const c = await confirm({
          leadId: r.leadId,
          type: String(interaction.type),
          direction: String(interaction.direction),
        });

        if (c.kind === 'cancel') return; // the completion dialog stays open

        decision = c.decision;
      }

      const res = await completeReminderAction(r.id, { interaction, decision });

      if (!res.ok) {
        toast.error(res.error);

        return;
      }

      close();

      if (res.suggestion)
        toast(m.calendar.reminder.lastFollowup, {
          duration: 15000,
          action: {
            label: m.calendar.reminder.markNoResponse,
            onClick: () => {
              markNoResponseAction(r.leadId).then(() => router.refresh());
            },
          },
        });
      else toast.success(m.calendar.reminder.completed(res.created));

      router.refresh();
    });

  const onTouchEnd = (): void => {
    const moved = dx;
    touchRef.current = null;
    setDx(0);

    if (!open || pending) return;

    if (moved > SWIPE) complete(null);
    else if (moved < -SWIPE)
      run(() => snoozeReminderAction(r.id, 'tomorrow'), m.calendar.reminder.snoozedTomorrow);
  };

  return (
    <li
      // overflow is clipped only while the swipe can move the card; closed ones show the badge tooltip
      className={cn(
        'relative rounded-md border border-border bg-surface-2',
        open && 'overflow-hidden',
      )}
      data-testid="reminder"
    >
      <div
        className="touch-pan-y p-3"
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onTouchStart={(e) =>
          (touchRef.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY })
        }
        onTouchMove={(e) => {
          const t = touchRef.current;

          if (!t || !open) return;

          const mx = e.touches[0]!.clientX - t.x;

          if (Math.abs(mx) > Math.abs(e.touches[0]!.clientY - t.y))
            setDx(Math.max(-140, Math.min(140, mx)));
        }}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => setDx(0)}
      >
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <p className="text-body font-medium">{r.title}</p>
            {showLead && (
              <Link
                href={`/leads/${r.leadId}`}
                className="text-label text-primary underline-offset-4 hover:underline"
              >
                {r.leadName}
              </Link>
            )}
          </div>
          <div className="flex items-center gap-2 text-label text-text-muted">
            <span className={cn('tabular', overdue && 'font-semibold text-danger-text')}>
              {overdue && `${m.calendar.reminder.overdue} · `}
              {format.dateTime(due)}
            </span>
            {r.status === 'done' && r.recordedAt && (
              <>
                {r.completedAt && (
                  <span>
                    · {m.calendar.reminder.completedAt(format.dateTime(new Date(r.completedAt)))}
                  </span>
                )}
                <BackdatedBadge recordedAt={r.recordedAt} />
              </>
            )}
            <span>· {m.calendar.reminder.source[r.source]}</span>
            <SyncIcon status={r.syncStatus} error={r.syncError} />
          </div>
        </div>
        {r.notes && <p className="mt-1 text-label text-text-muted">{r.notes}</p>}
        {msg && (
          <>
            <div className="mt-1 flex flex-wrap items-center gap-x-1 text-label">
              <button
                type="button"
                aria-expanded={showMessage}
                aria-controls={previewId}
                onClick={() => setShowMessage((v) => !v)}
                className="inline-flex min-h-11 items-center gap-1 rounded-md text-text-muted hover:text-text"
              >
                {m.calendar.message.ready}
                <ChevronDown
                  className={cn(
                    'size-4 motion-safe:transition-transform',
                    showMessage && 'rotate-180',
                  )}
                  aria-hidden
                />
              </button>
              <span aria-hidden className="text-text-muted">
                ·
              </span>
              {open && waMessage ? (
                <a
                  href={waMessage}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={m.calendar.message.sendWhatsapp}
                  title={m.calendar.message.sendWhatsapp}
                  className={MESSAGE_LINK}
                >
                  <MessageCircle className="size-4" aria-hidden />
                  WhatsApp
                </a>
              ) : open && msg.channel === 'email' && msg.url ? (
                <a
                  href={msg.url}
                  aria-label={m.calendar.message.sendEmail}
                  title={m.calendar.message.sendEmail}
                  className={MESSAGE_LINK}
                >
                  <Mail className="size-4" aria-hidden />
                  {m.calendar.message.channels.email}
                </a>
              ) : (
                <span className="text-text-muted">{m.calendar.message.channels[msg.channel]}</span>
              )}
              {open && (
                <button
                  type="button"
                  aria-label={m.calendar.message.copy}
                  title={m.calendar.message.copy}
                  onClick={copyMessage}
                  className="grid size-11 place-items-center rounded-md text-text-muted hover:bg-surface-3 hover:text-text"
                >
                  <Copy className="size-4" aria-hidden />
                </button>
              )}
            </div>
            {showMessage && (
              <div
                id={previewId}
                className="flex flex-col gap-1 rounded-md bg-surface-1 p-2 text-body"
              >
                {msg.channel === 'email' && msg.subject && (
                  <p>
                    <span className="text-text-muted">{m.calendar.message.subject}:</span>{' '}
                    <span lang="pt-BR">{msg.subject}</span>
                  </p>
                )}
                {msg.channel === 'email' && msg.bcc && (
                  <p>
                    <span className="text-text-muted">{m.calendar.message.bcc}:</span> {msg.bcc}
                  </p>
                )}
                <p className="whitespace-pre-wrap" lang="pt-BR">
                  {msg.body}
                </p>
              </div>
            )}
          </>
        )}
        {r.syncStatus === 'error' && (
          <button
            type="button"
            className="mt-1 text-label text-primary underline-offset-4 hover:underline"
            onClick={() =>
              start(async () => {
                const s = await syncNowAction();

                if (s.ok)
                  toast(
                    s.errors ? m.calendar.reminder.stillFailing : m.calendar.reminder.syncedNow,
                  );

                router.refresh();
              })
            }
          >
            {m.calendar.reminder.retrySync}
          </button>
        )}
        {open && (
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setDlg('complete')} loading={pending}>
              <Check className="size-4" aria-hidden />
              {m.calendar.reminder.complete}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDlg('snooze')}>
              <Clock className="size-4" aria-hidden />
              {m.calendar.reminder.snooze}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft(draftFrom(r.message));
                setDlg('edit');
              }}
            >
              <Pencil className="size-4" aria-hidden />
              {m.calendar.reminder.edit}
            </Button>
            {msg?.missing && (
              <p className="inline-flex min-h-8 items-center gap-2 text-label text-text-muted">
                <AlertTriangle className="size-4" aria-hidden />
                {msg.missing === 'phone'
                  ? m.calendar.reminder.noPhone
                  : m.calendar.reminder.noEmail}
              </p>
            )}
            {r.whatsapp && !waMessage && (
              <a
                href={r.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className={SHORTCUT_LINK}
              >
                <MessageCircle className="size-4" aria-hidden />
                WhatsApp
              </a>
            )}
            {session && (
              <a
                href={session}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={m.calendar.reminder.sessionOf(r.leadName)}
                title={m.calendar.reminder.sessionOf(r.leadName)}
                className={SHORTCUT_LINK}
              >
                <ClaudeIcon />
                {m.calendar.reminder.session}
              </a>
            )}
          </div>
        )}
      </div>

      <Dialog
        open={dlg === 'complete'}
        onClose={close}
        title={m.calendar.reminder.completeTitle(r.title)}
      >
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            complete(withInteraction ? readInteraction(new FormData(e.currentTarget)) : null);
          }}
        >
          <label className="flex items-center gap-2 text-body sm:col-span-2">
            <input
              type="checkbox"
              checked={withInteraction}
              onChange={(e) => setWithInteraction(e.target.checked)}
            />
            {m.calendar.reminder.withInteraction}
          </label>
          {withInteraction && <InteractionFields />}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={close}>
              {m.common.cancel}
            </Button>
            <Button type="submit" loading={pending}>
              {m.calendar.reminder.complete}
            </Button>
          </div>
        </form>
      </Dialog>

      {effectsDialog}

      <Dialog
        open={dlg === 'snooze'}
        onClose={close}
        title={m.calendar.reminder.snoozeTitle(r.title)}
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();

            const at = String(new FormData(e.currentTarget).get('at'));

            run(() => snoozeReminderAction(r.id, { at }), m.calendar.reminder.snoozed);
          }}
        >
          <div className="flex flex-wrap gap-2">
            {snoozePresets.map((p) => (
              <Button
                key={p}
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  run(() => snoozeReminderAction(r.id, p), m.calendar.reminder.snoozed)
                }
              >
                {m.labels.reminderSnooze[p]}
              </Button>
            ))}
          </div>
          <Field
            label={m.calendar.reminder.pickDate}
            name="at"
            type="datetime-local"
            required
            defaultValue={spInputValue(due)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>
              {m.common.cancel}
            </Button>
            <Button type="submit" loading={pending}>
              {m.calendar.reminder.snooze}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={dlg === 'edit'} onClose={close} title={m.calendar.reminder.editTitle}>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();

            const f = new FormData(e.currentTarget);

            run(
              () =>
                updateReminderAction(r.id, {
                  title: f.get('title'),
                  notes: f.get('notes') ?? '',
                  at: f.get('at'),
                  message: draftToMessage(draft),
                }),
              m.calendar.reminder.updated,
            );
          }}
        >
          <Field
            label={m.calendar.reminder.title}
            name="title"
            required
            defaultValue={r.title}
            maxLength={200}
          />
          <Field
            label={m.calendar.reminder.when}
            name="at"
            type="datetime-local"
            required
            defaultValue={spInputValue(due)}
          />
          <TextareaField
            label={m.calendar.reminder.notes}
            name="notes"
            defaultValue={r.notes ?? ''}
          />
          <ReminderMessageFields value={draft} onChange={setDraft} />
          <div className="flex justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              className="text-danger-text"
              onClick={() => run(() => cancelReminderAction(r.id), m.calendar.reminder.canceled)}
            >
              {m.calendar.reminder.cancel}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={close}>
                {m.common.close}
              </Button>
              <Button type="submit" loading={pending}>
                {m.common.save}
              </Button>
            </div>
          </div>
        </form>
      </Dialog>
    </li>
  );
}
