'use client';

import { ExternalLink, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { setSessionUrl } from '@/app/(app)/leads/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { ClaudeIcon } from '@/components/ui/claude-icon';
import { Field } from '@/components/ui/field';
import { safeUrl } from '@/lib/leads/links';

/**
 * The lead's Claude session link (sales assistant), inside the deal: opens the
 * session and lets you change the link without leaving the panel.
 */
export function SessionLink({
  leadId,
  url,
}: {
  leadId: string;
  url: null | string;
}): React.JSX.Element {
  const m = useMessages();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(url ?? '');
  const href = url ? safeUrl(url) : null;

  if (editing)
    return (
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await setSessionUrl(leadId, value);

            if (!r.ok) {
              toast.error(r.error);

              return;
            }

            toast.success(m.funnel.session.saved);
            setEditing(false);
            router.refresh();
          });
        }}
      >
        <Field
          label={m.funnel.session.label}
          type="url"
          inputMode="url"
          placeholder="https://claude.ai/…"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-w-64"
        />
        <Button type="submit" size="sm" disabled={pending}>
          {m.common.save}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
          {m.common.cancel}
        </Button>
      </form>
    );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center gap-1.5 text-body text-primary underline-offset-4 hover:underline"
        >
          <ClaudeIcon />
          {m.funnel.session.open}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : (
        <span className="text-body text-text-muted">{m.funnel.session.none}</span>
      )}
      <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>
        <Pencil className="size-4" aria-hidden />
        {href ? m.funnel.session.edit : m.funnel.session.add}
      </Button>
    </div>
  );
}
