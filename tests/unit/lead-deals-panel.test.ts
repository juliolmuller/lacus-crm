import { type ComponentProps, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { I18nProvider } from '@/components/i18n/i18n-provider';
import { LeadDealsPanel } from '@/components/leads/lead-deals-panel';
import { type Locale } from '@/lib/i18n/config';
import { type LeadDetail } from '@/lib/services/lead-detail';

// The button pulls in Server Actions (`server-only`), which cannot load outside Next; it is not under test.
vi.mock('@/components/funnel/create-deal-button', () => ({ CreateDealButton: () => null }));

function entry(id: string, title: string): LeadDetail['deals'][number] {
  return {
    deal: { id, title, status: 'open', value: '1500.00', lostReason: null },
    stage: { name: 'Abordado' },
  } as LeadDetail['deals'][number];
}

const deals = [entry('deal-a', 'Site novo'), entry('deal-b', 'Manutenção')];
const lead = { id: 'lead-1', doNotContact: true };

function renderPanel(
  props: ComponentProps<typeof LeadDealsPanel>,
  locale: Locale = 'pt-BR',
): string {
  return renderToStaticMarkup(
    createElement(I18nProvider, { locale }, createElement(LeadDealsPanel, props)),
  );
}

const render = (currentDealId?: string): string => renderPanel({ lead, deals, currentDealId });

describe('LeadDealsPanel', () => {
  it('links every deal and marks none as current by default', () => {
    const html = render();

    expect(html).toContain('href="/funnel/deal-a"');
    expect(html).toContain('href="/funnel/deal-b"');
    expect(html).not.toContain('aria-current');
    expect(html).not.toContain('esta negociação');
  });

  it('renders the current deal without a self-link and with a textual marker', () => {
    const html = render('deal-a');

    expect(html).not.toContain('href="/funnel/deal-a"');
    expect(html).toContain('href="/funnel/deal-b"');
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(html.match(/esta negociação/g)).toHaveLength(1);
    expect(html).toContain('border-primary');
    expect(html).toContain('Site novo');
  });

  it('lists the open deal first and keeps the order of the rest', () => {
    const lost = (id: string, title: string): LeadDetail['deals'][number] => {
      const e = entry(id, title);

      return { ...e, deal: { ...e.deal, status: 'lost' } } as LeadDetail['deals'][number];
    };
    const html = renderPanel({
      lead,
      deals: [lost('deal-x', 'Perdida X'), lost('deal-y', 'Perdida Y'), entry('deal-o', 'Aberta')],
    });

    expect(html.indexOf('Aberta')).toBeLessThan(html.indexOf('Perdida X'));
    expect(html.indexOf('Perdida X')).toBeLessThan(html.indexOf('Perdida Y'));
  });

  it('keeps the empty state when there are no deals', () => {
    const html = renderPanel({ lead, deals: [] });

    expect(html).toContain('Sem negociação para este lead.');
  });

  it('follows the language of the provider', () => {
    const html = renderPanel({ lead, deals, currentDealId: 'deal-a' }, 'en');

    expect(html).toContain('Abordado · open · this deal'); // the stage name is data
    expect(html).not.toContain('esta negociação');
  });
});
