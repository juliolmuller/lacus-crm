import { CalendarDays, Columns3, type LucideIcon, Plus, Users, Workflow } from 'lucide-react';

import { type Messages } from '@/lib/i18n/messages';
import { normalizeName } from '@/lib/normalize';

type Nav = Messages['nav'];

export interface PaletteAction {
  href: string;
  Icon: LucideIcon;
  /**
   * Page the action opens (its name is the label), or `newLead`.
   */
  key: 'newLead' | keyof Nav['items'];
}

export const ACTIONS: PaletteAction[] = [
  { key: 'newLead', href: '/leads?novo=1', Icon: Plus },
  { key: 'funnel', href: '/funnel', Icon: Columns3 },
  { key: 'leads', href: '/leads', Icon: Users },
  { key: 'calendar', href: '/calendar', Icon: CalendarDays },
  { key: 'automation', href: '/automation', Icon: Workflow },
];

export const actionLabel = ({ key }: PaletteAction, nav: Nav): string =>
  key === 'newLead' ? nav.palette.newLead : nav.items[key];

/**
 * Quick actions whose label or keywords contain the typed text (accent- and
 * case-insensitive), in the language of `nav`; all of them while the text is
 * empty.
 */
export function matchActions(text: string, nav: Nav): PaletteAction[] {
  const needle = normalizeName(text);
  const keywords: Partial<Record<PaletteAction['key'], string[]>> = nav.keywords;

  return ACTIONS.filter(
    (a) =>
      !needle
      || [actionLabel(a, nav), ...(keywords[a.key] ?? [])].some((t) =>
        normalizeName(t).includes(needle),
      ),
  );
}
