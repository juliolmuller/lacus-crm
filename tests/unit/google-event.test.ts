import { describe, expect, it } from 'vitest';

import { buildEvent, DESCRIPTION_MAX } from '@/lib/google/event';

const reminder = {
  id: 'r1',
  leadId: 'l1',
  title: 'Mensagem 1',
  notes: null,
  dueAt: new Date('2026-11-24T13:00:00Z'),
  durationMin: 15,
};
const lead: {
  email: null | string;
  name: string;
  nextAction: null | string;
  phoneE164: null | string;
} = {
  name: 'Clínica X',
  phoneE164: '+5541999990000',
  email: 'contato@clinica.example',
  nextAction: null,
};
const opts = { appUrl: 'https://crm.example.com', popupMinutes: [10] };
const lines = (r: object, l = lead): string[] =>
  buildEvent({ ...reminder, ...r }, l, opts).description.split('\n');

describe('buildEvent message block', () => {
  it('adds nothing without a message', () => {
    expect(lines({}).join('\n')).not.toContain('Mensagem pronta');
    expect(
      lines({ messageChannel: null, messageBody: null, messageSubject: null, messageBcc: null }),
    ).toEqual([
      'Telefone: +5541999990000',
      'WhatsApp: https://wa.me/5541999990000',
      'Lead: https://crm.example.com/leads/l1',
    ]);
  });

  it('WhatsApp: link with the text, then the readable text', () => {
    const l = lines({ messageChannel: 'whatsapp', messageBody: 'Olá!\nTudo bem?' });

    expect(l).toContain('WhatsApp: https://wa.me/5541999990000');
    expect(l).toContain(
      'Mensagem pronta (WhatsApp): https://wa.me/5541999990000?text=Ol%C3%A1!%0ATudo%20bem%3F',
    );
    expect(l.slice(l.indexOf('Texto da mensagem:'))).toEqual([
      'Texto da mensagem:',
      'Olá!',
      'Tudo bem?',
    ]);
  });

  it('e-mail: mailto link, subject, bcc and text', () => {
    const l = lines({
      messageChannel: 'email',
      messageBody: 'Corpo',
      messageSubject: 'Assunto',
      messageBcc: 'b@y.com',
    });

    expect(l).toContain(
      'Mensagem pronta (e-mail): mailto:contato%40clinica.example?subject=Assunto&bcc=b%40y.com&body=Corpo',
    );
    expect(l).toContain('Assunto: Assunto');
    expect(l).toContain('Cco: b@y.com');
    expect(l.slice(-2)).toEqual(['Texto da mensagem:', 'Corpo']);
  });

  it('other: no link, only the text', () => {
    const l = lines({ messageChannel: 'other', messageBody: 'Ligar e falar do site' });

    expect(l).toContain('Mensagem pronta:');
    expect(l.slice(-2)).toEqual(['Texto da mensagem:', 'Ligar e falar do site']);
  });

  it('says what the lead lacks instead of a broken link', () => {
    const none = { ...lead, phoneE164: null, email: null };

    expect(lines({ messageChannel: 'whatsapp', messageBody: 'Oi' }, none)).toContain(
      'Mensagem pronta (WhatsApp): sem telefone no lead',
    );
    expect(lines({ messageChannel: 'email', messageBody: 'Oi' }, none)).toContain(
      'Mensagem pronta (e-mail): sem e-mail no lead',
    );
  });

  it('drops the link, keeps the text, when the description would pass the limit', () => {
    // 1,500 characters of accents encode to ~9k: over the limit with the link
    const body = 'ã'.repeat(1500);
    const d = buildEvent(
      { ...reminder, messageChannel: 'whatsapp', messageBody: body },
      lead,
      opts,
    ).description;

    expect(d.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(d).not.toContain('?text=');
    expect(d).toContain('Mensagem pronta (WhatsApp):');
    expect(d).toContain(body);
  });

  it('shortens the notes (not the message) when the description is still too long', () => {
    const body = 'a'.repeat(1500);
    const d = buildEvent(
      {
        ...reminder,
        notes: 'n'.repeat(9000),
        messageChannel: 'other',
        messageBody: body,
      },
      { ...lead, phoneE164: null, email: null },
      opts,
    ).description;

    expect(d.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(d).toContain(body);
    expect(d).toContain('Notas: nnn');
    expect(d).toContain('…');
  });

  it('keeps the description within the limit with a huge next action and notes', () => {
    const body = 'a'.repeat(1500);
    const d = buildEvent(
      {
        ...reminder,
        notes: 'n'.repeat(9000),
        messageChannel: 'other',
        messageBody: body,
      },
      { ...lead, phoneE164: null, email: null, nextAction: 'x'.repeat(20_000) },
      opts,
    ).description;

    expect(d.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(d).toContain(body);
    expect(d).toContain('Próxima ação: xxx');
    expect(d).toContain('…');
  });

  it('does not clip a long next action when everything still fits', () => {
    const next = 'x'.repeat(5000);
    const d = buildEvent(reminder, { ...lead, nextAction: next }, opts).description;

    expect(d).toContain(`Próxima ação: ${next}\n`);
    expect(d).not.toContain('…');
  });

  it('stays within the limit with the largest message, e-mail fields included', () => {
    const bcc = Array.from({ length: 10 }, (_, i) => `${'a'.repeat(247)}${i}@x.com`).join(',');
    const d = buildEvent(
      {
        ...reminder,
        notes: 'n'.repeat(9000),
        messageChannel: 'email',
        messageBody: 'é'.repeat(1500),
        messageSubject: 'a'.repeat(200),
        messageBcc: bcc,
      },
      { ...lead, nextAction: 'x'.repeat(20_000) },
      opts,
    ).description;

    expect(d.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(d).toContain('é'.repeat(1500));
    expect(d).toContain(`Cco: ${bcc}`);
  });

  it('leaves a short description untouched', () => {
    const d = buildEvent({ ...reminder, notes: 'curtas' }, lead, opts).description;

    expect(d).toContain('Notas: curtas');
    expect(d).not.toContain('…');
  });
});
