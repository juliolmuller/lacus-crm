import { describe, expect, it } from 'vitest';

import { parseNichesCsv } from '@/lib/niches';

const header =
  '"Nicho","Ticket do serviço","Abertura a site novo","Por que costuma comprar","O que oferecer primeiro"';

describe('parseNichesCsv', () => {
  it('converts pt-BR labels (with accents) to the enums', () => {
    const [n] = parseNichesCsv(`${header}\n"Clínicas","Médio","Média","porque, sim","oferta"`);

    expect(n).toMatchObject({
      name: 'Clínicas',
      ticket: 'medium',
      openness: 'medium',
      whyBuys: 'porque, sim',
    });
  });

  it('leaves ticket and opening null when the spreadsheet has none, and refuses unknown values', () => {
    expect(parseNichesCsv(`${header}\n"X","","","",""`)[0]).toMatchObject({
      ticket: null,
      openness: null,
    });
    expect(() => parseNichesCsv(`${header}\n"X","Caro","","",""`)).toThrow('Ticket do serviço');
  });
});
