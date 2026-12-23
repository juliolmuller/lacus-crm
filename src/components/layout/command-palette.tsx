'use client';

import { Command } from 'cmdk';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { searchLeadsForPalette } from '@/app/(app)/palette-actions';
import { useMessages } from '@/components/i18n/i18n-provider';

import { actionLabel, matchActions } from './palette-actions-list';

type Hit = Awaited<ReturnType<typeof searchLeadsForPalette>>[number];

// Desktop only and without a native drawer/dialog open: it leaves the rest of the page inert (the palette field would not receive typing).
const canOpen = (): boolean =>
  matchMedia('(min-width: 1024px)').matches && !document.querySelector('dialog[open]');

/**
 * ⌘K / Ctrl+K palette (desktop): lead search and quick actions.
 */
export function CommandPalette(): React.JSX.Element {
  const m = useMessages();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [sel, setSel] = useState(''); // highlighted item (controlled: Enter never acts on an item that already left the list)
  const seqRef = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && canOpen()) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = (): false | void => canOpen() && setOpen(true);

    window.addEventListener('keydown', onKey);
    window.addEventListener('open-palette', onOpen);

    return (): void => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('open-palette', onOpen);
    };
  }, []);

  useEffect(() => {
    const mine = ++seqRef.current;
    const t = setTimeout(async () => {
      const r = q.trim().length >= 2 ? await searchLeadsForPalette(q).catch(() => []) : [];

      if (mine === seqRef.current) setHits(r);
    }, 200);

    return (): void => clearTimeout(t);
  }, [q]);

  const go = (href: string): void => {
    setOpen(false);
    setQ('');
    setHits([]);
    setSel('');
    router.push(href);
  };
  const actions = matchActions(q, m.nav);

  return (
    <Command.Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);

        if (!o) {
          setQ('');
          setHits([]);
          setSel('');
        }
      }}
      value={sel}
      onValueChange={setSel}
      label={m.nav.palette.label}
      shouldFilter={false}
      loop
      overlayClassName="fixed inset-0 z-50 bg-black/50"
      contentClassName="fixed top-[15vh] left-1/2 z-50 w-[min(36rem,92vw)] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface-2 shadow-e3"
    >
      <div className="flex items-center gap-2 border-b border-border px-3">
        <Search className="size-4 text-text-muted" aria-hidden />
        <Command.Input
          value={q}
          onValueChange={(v) => {
            setQ(v);

            const first = matchActions(v, m.nav)[0];

            setSel(first ? `action-${first.href}` : '');
          }}
          placeholder={m.nav.palette.placeholder}
          className="h-12 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-subtle"
        />
      </div>
      <Command.List className="max-h-80 overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 text-center text-body text-text-muted">
          {m.nav.palette.empty}
        </Command.Empty>
        {hits.length > 0 && (
          <Command.Group
            heading={m.nav.palette.leads}
            className="text-label text-text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1"
          >
            {hits.map((h) => (
              <Command.Item
                key={h.id}
                value={`lead-${h.id}`}
                onSelect={() => go(`/leads?lead=${h.id}`)}
                className="flex cursor-pointer flex-col rounded-md px-2 py-2 text-body text-text data-[selected=true]:bg-surface-3"
              >
                <span>
                  {h.name}
                  {h.doNotContact && (
                    <span className="text-text-muted"> · {m.nav.palette.doNotContact}</span>
                  )}
                </span>
                <span className="text-label text-text-muted">
                  {[h.region, h.phone].filter(Boolean).join(' · ')}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {actions.length > 0 && (
          <Command.Group
            heading={m.nav.palette.actions}
            className="text-label text-text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1"
          >
            {actions.map((a) => (
              <Command.Item
                key={a.href}
                value={`action-${a.href}`}
                onSelect={() => go(a.href)}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-body text-text data-[selected=true]:bg-surface-3"
              >
                <a.Icon className="size-4" aria-hidden />
                {actionLabel(a, m.nav)}
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
    </Command.Dialog>
  );
}
