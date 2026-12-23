'use client';

import {
  AtSign,
  Ban,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  deleteLeadAction,
  markDoNotContact,
  registerApproachAction,
  setSessionUrl,
} from '@/app/(app)/leads/actions';
import { CreateDealButton } from '@/components/funnel/create-deal-button';
import { useInteractionEffectsConfirm } from '@/components/funnel/interaction-effects-dialog';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { ClaudeIcon } from '@/components/ui/claude-icon';
import { Dialog } from '@/components/ui/dialog';
import { Field, TextareaField } from '@/components/ui/field';
import { renderTemplate, type TemplateValues } from '@/lib/followups/templates';
import { instagramUrl, safeUrl, telUrl, whatsappUrl } from '@/lib/leads/links';
import { cn } from '@/lib/utils';

interface Props {
  lead: {
    contacted: boolean;
    doNotContact: boolean;
    hasOpenDeal: boolean;
    id: string;
    instagram: null | string;
    mapsUrl: null | string;
    name: string;
    phoneE164: null | string;
    pitch: null | string;
    sessionUrl: null | string;
  };
  templates: Array<{ body: string; id: number; key: string; name: string }>;
  values: TemplateValues;
}

const linkCls = buttonVariants({ variant: 'secondary', size: 'sm' });

function Item({
  href,
  icon,
  children,
}: {
  children: ReactNode;
  href: null | string;
  icon: ReactNode;
}): React.JSX.Element {
  if (!href)
    return (
      <span aria-disabled className={cn(linkCls, 'opacity-50')}>
        {icon}
        {children}
      </span>
    );

  return (
    <a
      href={href}
      target={href.startsWith('tel:') ? undefined : '_blank'}
      rel="noopener noreferrer"
      className={linkCls}
    >
      {icon}
      {children}
    </a>
  );
}

/**
 * Fixed bar of the drawer (SPEC 6.2). WhatsApp and "Copiar mensagem" use the
 * chosen template.
 */
export function QuickActions({ lead, templates, values }: Props): React.JSX.Element {
  const m = useMessages();
  const router = useRouter();
  const [pending, start] = useTransition();
  const { confirm, dialog: effectsDialog } = useInteractionEffectsConfirm();
  const approachToastRef = useRef<number | string>(undefined);
  const [dialog, setDialog] = useState<'delete' | 'dnc' | 'session' | null>(null);
  const [reason, setReason] = useState('');
  const [optOut, setOptOut] = useState(true);
  const [typed, setTyped] = useState('');
  const [session, setSession] = useState(lead.sessionUrl ?? '');
  // 1st contact not made yet → first-contact template; afterwards, the 1st follow-up
  const first = lead.contacted ? 'followup_1' : 'first_contact';
  const [tplKey, setTplKey] = useState(templates.find((t) => t.key === first)?.key ?? '');
  const tpl = templates.find((t) => t.key === tplKey);
  const missing = tpl ? renderTemplate(tpl.body, values).missing : [];
  const close = (): void => setDialog(null);
  const icon = 'size-4';

  /**
   * Final template text (the greeting uses the time of the click); undefined
   * without a template.
   */
  const message = (): string | undefined =>
    tpl ? renderTemplate(tpl.body, values, new Date()).text : undefined;

  // the invitation depends on this component's confirmation dialog: it does not survive it
  useEffect((): (() => void) => {
    return () => {
      // `toast.dismiss(undefined)` would close all toasts
      if (approachToastRef.current !== undefined) toast.dismiss(approachToastRef.current);
    };
  }, []);

  const askRegister = (): void => {
    const sent = tpl && { templateId: tpl.id, name: tpl.name, body: message() ?? '' };

    approachToastRef.current = toast(m.leads.actions.askRegister, {
      duration: 15000,
      action: {
        label: m.leads.actions.register,
        onClick: () =>
          start(async () => {
            const c = await confirm({ leadId: lead.id, type: 'whatsapp', direction: 'outbound' });

            if (c.kind === 'cancel') return;

            const r = await registerApproachAction(lead.id, sent, c.decision);

            if (!r.ok) {
              toast.error(r.error);

              return;
            }

            toast.success(m.leads.actions.registered);
            router.refresh();
          }),
      },
    });
  };

  const run = (
    fn: () => Promise<{ error?: string; ok: boolean }>,
    ok: string,
    then?: () => void,
  ): void =>
    start(async () => {
      const r = await fn();

      if (!r.ok) {
        toast.error(r.error ?? m.errors.unknown);

        return;
      }

      toast.success(ok);
      close();
      then?.();
      router.refresh();
    });

  return (
    <div className="flex flex-wrap gap-2" role="toolbar" aria-label={m.leads.actions.label}>
      {effectsDialog}
      <Item href={safeUrl(lead.mapsUrl)} icon={<MapPin className={icon} aria-hidden />}>
        Maps
      </Item>
      {templates.length > 0 && (
        <label className="flex items-center gap-2 text-label text-text-muted">
          {m.leads.actions.message}
          <select
            value={tplKey}
            onChange={(e) => setTplKey(e.target.value)}
            className="h-8 rounded-md border border-border-strong bg-surface-3 px-2 text-label text-text"
          >
            <option value="">{m.leads.actions.noMessage}</option>
            {templates.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button
        variant="secondary"
        size="sm"
        disabled={!lead.phoneE164 || missing.length > 0}
        title={missing.length ? m.leads.actions.missingTitle(missing.join(', ')) : undefined}
        onClick={() => {
          const text = message();

          window.open(whatsappUrl(lead.phoneE164, text) ?? '', '_blank', 'noopener,noreferrer');
          askRegister();
        }}
      >
        <MessageCircle className={icon} aria-hidden />
        WhatsApp
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={!tpl || missing.length > 0}
        title={missing.length ? m.leads.actions.missingTitle(missing.join(', ')) : undefined}
        onClick={() =>
          navigator.clipboard.writeText(message() ?? '').then(() => {
            toast.success(m.leads.actions.messageCopied);
            askRegister();
          })
        }
      >
        <Copy className={icon} aria-hidden />
        {m.leads.actions.copyMessage}
      </Button>
      {missing.length > 0 && (
        <p role="status" className="w-full text-label text-warning-text">
          {m.leads.actions.missing(missing.join(', '))}
        </p>
      )}
      <Item href={instagramUrl(lead.instagram)} icon={<AtSign className={icon} aria-hidden />}>
        Instagram
      </Item>
      <Item href={telUrl(lead.phoneE164)} icon={<Phone className={icon} aria-hidden />}>
        {m.leads.actions.call}
      </Item>
      <Button
        variant="secondary"
        size="sm"
        disabled={!lead.pitch}
        onClick={() =>
          navigator.clipboard
            .writeText(lead.pitch ?? '')
            .then(() => toast.success(m.leads.actions.pitchCopied))
        }
      >
        <Copy className={icon} aria-hidden />
        {m.leads.actions.copyPitch}
      </Button>
      {lead.sessionUrl ? (
        <Item href={safeUrl(lead.sessionUrl)} icon={<ClaudeIcon className={icon} />}>
          {m.leads.actions.session}
        </Item>
      ) : null}
      <Button variant="ghost" size="sm" onClick={() => setDialog('session')}>
        <ExternalLink className={icon} aria-hidden />
        {lead.sessionUrl ? m.leads.actions.editSessionLink : m.leads.actions.sessionLink}
      </Button>
      {!lead.doNotContact && !lead.hasOpenDeal && <CreateDealButton leadId={lead.id} />}
      {!lead.doNotContact && (
        <Button variant="secondary" size="sm" onClick={() => setDialog('dnc')}>
          <Ban className={icon} aria-hidden />
          {m.leads.actions.dnc}
        </Button>
      )}
      <Button variant="ghost" size="sm" className="text-danger" onClick={() => setDialog('delete')}>
        <Trash2 className={icon} aria-hidden />
        {m.leads.actions.delete}
      </Button>

      <Dialog
        open={dialog === 'dnc'}
        onClose={close}
        title={m.leads.actions.dncTitle}
        description={m.leads.actions.dncHint}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => markDoNotContact(lead.id, reason, optOut), m.leads.actions.dncDone);
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-label">{m.leads.actions.dncKind}</legend>
            <label className="flex items-start gap-2 text-body">
              <input
                type="radio"
                name="kind"
                checked={optOut}
                onChange={() => setOptOut(true)}
                className="mt-1"
              />
              <span>
                {m.leads.actions.dncOptOut}
                <span className="block text-label text-text-muted">
                  {m.leads.actions.dncOptOutHint}
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-body">
              <input
                type="radio"
                name="kind"
                checked={!optOut}
                onChange={() => setOptOut(false)}
                className="mt-1"
              />
              {m.leads.actions.dncOther}
            </label>
          </fieldset>
          <TextareaField
            label={m.leads.actions.dncReason}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={3}
            placeholder={m.leads.actions.dncReasonPlaceholder}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>
              {m.common.cancel}
            </Button>
            <Button type="submit" variant="destructive" loading={pending}>
              {m.leads.actions.dncTitle}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={dialog === 'delete'}
        onClose={close}
        title={m.leads.actions.deleteTitle}
        description={m.leads.actions.deleteHint}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => deleteLeadAction(lead.id, typed),
              m.leads.actions.deleted,
              () => router.replace('/leads'),
            );
          }}
        >
          <Field
            label={m.leads.actions.deleteConfirm(lead.name)}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>
              {m.common.cancel}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              loading={pending}
              disabled={typed.trim() !== lead.name.trim()}
            >
              {m.leads.actions.deleteSubmit}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={dialog === 'session'} onClose={close} title={m.leads.actions.sessionTitle}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => setSessionUrl(lead.id, session), m.leads.actions.sessionSaved);
          }}
        >
          <Field
            label={m.leads.actions.sessionUrl}
            value={session}
            onChange={(e) => setSession(e.target.value)}
            placeholder="https://claude.ai/share/…"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>
              {m.common.cancel}
            </Button>
            <Button type="submit" loading={pending}>
              {m.common.save}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
