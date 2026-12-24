import { describe, expect, it } from 'vitest';

import {
  applyMapping,
  autoMapHeaders,
  COLUMNS,
  HEADERS,
  LABELS,
  leadToRow,
  parseContactDate,
  parseDate,
  parseLeadRow,
  parseNumber,
  parseTypedNumber,
} from '@/lib/leads/csv';
import { normalizeName } from '@/lib/normalize';

describe('header mapping', () => {
  it('there are 40 unique headers, from column A to AN', () => {
    expect(HEADERS).toHaveLength(40);
    expect(new Set(HEADERS).size).toBe(40);
  });
  it('English headers are unique after normalization and never collide with a legacy label', () => {
    const norm = (v: string): string => normalizeName(v);
    const english = HEADERS.map(norm);
    const labels = new Set(LABELS.map(norm));

    expect(new Set(english).size).toBe(40);
    // Same text in both sets is fine only when the column maps to itself (e.g. "WhatsApp").
    for (const c of COLUMNS)
      if (labels.has(norm(c.header))) expect(norm(c.header)).toBe(norm(c.label));
  });
  it('Origin and Origem map to the same column', () => {
    expect(autoMapHeaders(['Origin', 'origem'])).toEqual({ Origin: 'Origem', origem: 'Origem' });
  });
  it('maps English and legacy headers to the same canonical label', () => {
    const m = autoMapHeaders([
      'Business name',
      'nome do negocio',
      'Niche ticket',
      'TICKET DO NICHO',
    ]);

    expect(m).toEqual({
      'Business name': 'Nome do negócio',
      'nome do negocio': 'Nome do negócio',
      'Niche ticket': 'Ticket do nicho',
      'TICKET DO NICHO': 'Ticket do nicho',
    });
  });
  it('parses the English and pt-BR ticket values', () => {
    const ticket = (v: string): ReturnType<typeof parseLeadRow>['ticket'] =>
      parseLeadRow({ 'Ticket do nicho': v }).ticket;

    expect(ticket('Médio')).toBe('medium');
    expect(ticket('ALTO')).toBe('high');
    expect(ticket('baixo')).toBe('low');
    expect(ticket('high')).toBe('high');
    expect(ticket(' Medium ')).toBe('medium');
    expect(ticket('low')).toBe('low');
  });
  it('treats an empty or unknown ticket as null, never as an Object.prototype member', () => {
    expect(parseLeadRow({ 'Ticket do nicho': '' }).ticket).toBeNull();
    expect(parseLeadRow({ 'Ticket do nicho': 'altíssimo' }).ticket).toBeNull();
    expect(parseLeadRow({ 'Ticket do nicho': 'constructor' }).ticket).toBeNull();
  });
  it('recognizes without accents/case and leaves the rest unmapped', () => {
    const m = autoMapHeaders(['nome do negocio', 'WHATSAPP', 'Coluna extra']);

    expect(m).toEqual({
      'nome do negocio': 'Nome do negócio',
      'WHATSAPP': 'WhatsApp',
      'Coluna extra': null,
    });
    expect(applyMapping({ 'nome do negocio': 'X', 'Coluna extra': 'Y' }, m)).toEqual({
      'Nome do negócio': 'X',
    });
  });
});

describe('conversions', () => {
  it('pt-BR numbers', () => {
    expect(parseNumber('4,5')).toBe(4.5);
    expect(parseNumber('R$ 1.500,00')).toBe(1500);
    expect(parseNumber('1.500')).toBe(1500);
    expect(parseNumber('2500')).toBe(2500);
    expect(() => parseNumber('abc')).toThrow();
  });
  it('datas dd/mm/aaaa e ISO; rejeita inexistente', () => {
    expect(parseDate('18/11/2026')).toBe('2026-11-18');
    expect(parseDate('2026-11-18')).toBe('2026-11-18');
    expect(() => parseDate('31/02/2026')).toThrow();
    expect(() => parseDate('ontem')).toThrow();
  });
  it('contact date becomes 12:00 in São Paulo (15:00 UTC)', () => {
    expect(parseContactDate('18/11/2026').toISOString()).toBe('2026-11-18T15:00:00.000Z');
  });
});

describe('parseLeadRow', () => {
  const row = {
    'ID': '54ccff37-d6e1-4b65-b244-df29358576d6',
    'Nome do negócio': 'Odontlux',
    'WhatsApp': 'Sim',
    'Situação do site': 'Só rede social',
    'Nota no Maps': '4,5',
    'Dono responde avaliações': '',
    'Instagram atualizado': '',
    'Ticket do nicho': 'Médio',
    'Status do contato': 'Em negociação',
    'Valor da proposta (R$)': '1.200,50',
    'Data de inclusão': '12/11/2026',
  };

  it('converts and only returns the present fields', () => {
    const r = parseLeadRow(row);

    expect(r.errors).toEqual([]);
    expect(r.values).toMatchObject({
      id: row.ID,
      name: 'Odontlux',
      hasWhatsapp: true,
      websiteStatus: 'social_only',
      mapsRating: '4.5',
      ownerRepliesReviews: null,
      instagramActive: false,
      contactStatus: 'negotiating',
      proposalValue: '1200.50',
      includedAt: '2026-11-12',
    });
    expect(r.ticket).toBe('medium');
    expect('email' in r.values).toBe(false);
  });
  it('unknown status becomes new and the original goes to the notes', () => {
    const r = parseLeadRow({ 'Status do contato': 'Em análise', 'Observações': 'algo' });

    expect(r.values).toMatchObject({
      contactStatus: 'new',
      notes: '[status original: Em análise] algo',
    });
  });
  it('accumulates errors per column without throwing', () => {
    const r = parseLeadRow({
      'Nota no Maps': '7',
      'Data do contato': 'x',
      'WhatsApp': 'talvez',
      'ID': 'abc',
    });

    expect(r.errors).toHaveLength(4);
  });
  it('an empty inclusion date keeps the database default', () => {
    expect('includedAt' in parseLeadRow({ 'Data de inclusão': '' }).values).toBe(false);
  });
  it('Origem: accepts the key and the label, without accents or case', () => {
    for (const raw of ['referral', 'Indicação de outros clientes', 'indicacao de outros CLIENTES'])
      expect(parseLeadRow({ Origem: raw }).values.origin, raw).toBe('referral');

    expect(parseLeadRow({ Origem: 'Prospecção (manual)' }).values.origin).toBe(
      'prospecting_manual',
    );
    expect(parseLeadRow({ Origem: 'prospecting_automatic' }).values.origin).toBe(
      'prospecting_automatic',
    );
    expect(parseLeadRow({ Origem: 'GetNinjas' }).values.origin).toBe('getninjas');
    expect(parseLeadRow({ Origem: 'Não informada' }).values.origin).toBe('unknown');
  });
  it('Origem: an empty cell is ignored and an unknown value is a row error', () => {
    const empty = parseLeadRow({ 'Nome do negócio': 'A', 'Origem': '  ' });

    expect(empty.errors).toEqual([]);
    expect('origin' in empty.values).toBe(false);

    const bad = parseLeadRow({ Origem: 'Panfleto' });

    expect(bad.errors).toEqual(['Origem: origem desconhecida "Panfleto"']);
    expect('origin' in bad.values).toBe(false);
  });
});

describe('numbers typed in a form', () => {
  it.each(['1,500.00', 'R$1,500.00', '1,500', '1,250', '12,345,678', '-1,500', '+1,500'])(
    'refuses %s, which the Brazilian format would read about 1000 times smaller',
    (raw) => {
      expect(() => parseTypedNumber(raw)).toThrow(/formato brasileiro/);
    },
  );

  it.each([
    ['1.500,00', 1500],
    ['R$ 1.500,00', 1500],
    ['1.500', 1500],
    ['+1.500', 1500],
    ['-1.500', -1500],
    ['R$ +1.500.000', 1500000],
    ['1500.00', 1500],
    ['4,5', 4.5],
    ['1500,50', 1500.5],
  ])('accepts %s', (raw, n) => {
    expect(parseTypedNumber(raw)).toBe(n);
  });

  it('applies to the money, integer and rating fields of a typed row, not to a spreadsheet', () => {
    const row = {
      'Valor da proposta (R$)': '1,500.00',
      'Nº de avaliações no Maps': '1,250',
      'Nota no Maps': '4,500',
    };
    const typed = parseLeadRow(row, { typed: true });

    expect(typed.issues.map((i) => [i.field, i.code])).toEqual([
      ['mapsRating', 'ratingOutOfRange'], // 4500 in English: "use 1.500,00" would not help
      ['mapsReviews', 'englishNumber'],
      ['proposalValue', 'englishNumber'],
    ]);
    expect(parseLeadRow(row).issues).toEqual([]);
  });
});

describe('leadToRow ↔ parseLeadRow', () => {
  it('round trip preserves the values', () => {
    const lead = {
      id: '54ccff37-d6e1-4b65-b244-df29358576d6',
      name: 'Odontlux',
      phone: '(41) 98837-2454',
      hasWhatsapp: true,
      websiteStatus: 'bad',
      mapsRating: '5.0',
      mapsReviews: 155,
      ownerRepliesReviews: false,
      hasActiveAds: false,
      instagramActive: false,
      strongLocalCompetition: true,
      score: 85,
      contactStatus: 'lost',
      lastContactAt: new Date('2026-11-18T15:00:00Z'),
      proposalValue: '1500.00',
      includedAt: '2026-11-12',
      notes: 'linha 1\nlinha 2, com vírgula; e ponto-e-vírgula',
      origin: 'getninjas',
    } as { score: number } & Record<string, unknown>;
    const row = leadToRow(
      lead,
      { name: 'Clínicas odontológicas', ticket: 'high' },
      'Xaxim, Curitiba/PR',
    );

    expect(Object.keys(row)).toEqual(LABELS);

    const back = parseLeadRow(row);

    expect(back.errors).toEqual([]);
    for (const col of COLUMNS) {
      if (['niche', 'place', 'ticket', 'score'].includes(col.kind)) continue;

      const v = lead[col.key];

      if (v === undefined) continue;

      expect(back.values[col.key], col.key).toEqual(v);
    }
    expect(back.nicheName).toBe('Clínicas odontológicas');
    expect(back.place).toBe('Xaxim, Curitiba/PR');
    expect(back.ticket).toBe('high');
    expect(back.sheetScore).toBe(85);
    expect(row['Origem']).toBe('GetNinjas');
  });
  it('a lead without a known origin comes out as "Não informada"', () => {
    const row = leadToRow({ score: 0 }, null, '');

    expect(row['Origem']).toBe('Não informada');
  });
});
