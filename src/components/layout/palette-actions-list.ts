import { CalendarDays, Columns3, type LucideIcon, Plus, Users, Workflow } from 'lucide-react';

import { normalizeName } from '@/lib/normalize';

export interface PaletteAction {
  href: string;
  Icon: LucideIcon;
  /**
   * Extra search terms (old or entity names), matched besides the label.
   */
  keywords?: string[];
  label: string;
}

export const ACTIONS: PaletteAction[] = [
  { label: 'Novo lead', href: '/leads?novo=1', Icon: Plus },
  { label: 'Funil', href: '/funnel', Icon: Columns3 },
  { label: 'Leads', href: '/leads', Icon: Users },
  {
    label: 'Calendário',
    href: '/calendar',
    Icon: CalendarDays,
    keywords: ['lembretes', 'lembretes de hoje', 'agenda'],
  },
  {
    label: 'Automação',
    href: '/automation',
    Icon: Workflow,
    keywords: ['fila', 'rotina', 'prospecção'],
  },
];

/**
 * Quick actions whose label or keywords contain the typed text (accent- and
 * case-insensitive); all of them while the text is empty.
 */
export function matchActions(text: string, actions: PaletteAction[] = ACTIONS): PaletteAction[] {
  const needle = normalizeName(text);

  return actions.filter(
    (a) =>
      !needle || [a.label, ...(a.keywords ?? [])].some((t) => normalizeName(t).includes(needle)),
  );
}
