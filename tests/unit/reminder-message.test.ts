import { describe, expect, it } from 'vitest';

import { reminderMessage } from '@/lib/validation/reminder-message';

const ok = (v: unknown) => reminderMessage.parse(v);
const fails = (v: unknown): string[] => {
  const r = reminderMessage.safeParse(v);

  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('reminderMessage', () => {
  it('requires a body and limits it to 1,500 characters', () => {
    expect(fails({ channel: 'whatsapp', body: '' })).toContain('Escreva o texto da mensagem');
    expect(fails({ channel: 'whatsapp', body: '   ' })).toContain('Escreva o texto da mensagem');
    expect(ok({ channel: 'whatsapp', body: 'a'.repeat(1500) }).body).toHaveLength(1500);
    expect(fails({ channel: 'whatsapp', body: 'a'.repeat(1501) })).toContain(
      'A mensagem passa de 1.500 caracteres',
    );
  });

  it('rejects an unknown channel', () => {
    expect(fails({ channel: 'sms', body: 'oi' }).length).toBeGreaterThan(0);
    expect(fails({ body: 'oi' }).length).toBeGreaterThan(0);
  });

  it('drops subject and bcc for whatsapp and other', () => {
    for (const channel of ['whatsapp', 'other'] as const)
      expect(ok({ channel, body: 'oi', subject: 'x', bcc: 'a@x.com' })).toEqual({
        channel,
        body: 'oi',
        subject: null,
        bcc: null,
      });
  });

  it('keeps subject and bcc for email, trimmed', () => {
    expect(ok({ channel: 'email', body: ' oi ', subject: '  Assunto ', bcc: 'a@x.com' })).toEqual({
      channel: 'email',
      body: 'oi',
      subject: 'Assunto',
      bcc: 'a@x.com',
    });
    expect(ok({ channel: 'email', body: 'oi' })).toMatchObject({ subject: null, bcc: null });
  });

  it('normalizes the bcc list', () => {
    expect(ok({ channel: 'email', body: 'oi', bcc: ' A@X.com ; b@y.com,, a@x.com ' }).bcc).toBe(
      'a@x.com,b@y.com',
    );
  });

  it('turns an empty subject or bcc into null', () => {
    expect(ok({ channel: 'email', body: 'oi', subject: '', bcc: '' })).toMatchObject({
      subject: null,
      bcc: null,
    });
    expect(ok({ channel: 'email', body: 'oi', bcc: ' ; , ' }).bcc).toBeNull();
  });

  it('rejects an invalid address and more than 10 addresses', () => {
    const msg = 'Cco: informe e-mails válidos separados por vírgula';

    expect(fails({ channel: 'email', body: 'oi', bcc: 'a@x.com, nope' })).toContain(msg);
    expect(
      fails({
        channel: 'email',
        body: 'oi',
        bcc: Array.from({ length: 11 }, (_, i) => `u${i}@x.com`).join(','),
      }),
    ).toContain(msg);
    expect(
      ok({
        channel: 'email',
        body: 'oi',
        bcc: Array.from({ length: 10 }, (_, i) => `u${i}@x.com`).join(','),
      }).bcc?.split(','),
    ).toHaveLength(10);
  });

  it('rejects a subject over 200 characters', () => {
    expect(fails({ channel: 'email', body: 'oi', subject: 'a'.repeat(201) }).length).toBe(1);
  });

  it('accepts RFC 5322 local-part characters such as "/" and still needs a dotted domain', () => {
    expect(ok({ channel: 'email', body: 'oi', bcc: 'IT/Service@Example.com' }).bcc).toBe(
      'it/service@example.com',
    );
    expect(fails({ channel: 'email', body: 'oi', bcc: 'a@x' }).length).toBe(1);
    expect(fails({ channel: 'email', body: 'oi', bcc: 'a b@x.com' }).length).toBe(1);
    expect(ok({ channel: 'email', body: 'oi', bcc: 'first.last@x.com' }).bcc).toBe(
      'first.last@x.com',
    );

    // a whole address is at most 254 characters
    expect(ok({ channel: 'email', body: 'oi', bcc: `${'a'.repeat(248)}@x.com` }).bcc).toHaveLength(
      254,
    );
    expect(fails({ channel: 'email', body: 'oi', bcc: `${'a'.repeat(8001)}@x.com` }).length).toBe(
      1,
    );
    expect(fails({ channel: 'email', body: 'oi', bcc: `${'a'.repeat(249)}@x.com` }).length).toBe(1);

    for (const bcc of ['.a@x.com', 'a.@x.com', 'a..b@x.com'])
      expect(fails({ channel: 'email', body: 'oi', bcc }).length).toBe(1);
  });

  it('does not validate e-mail fields for other channels, only for e-mail', () => {
    for (const channel of ['whatsapp', 'other'] as const)
      expect(ok({ channel, body: 'oi', subject: 'a'.repeat(500), bcc: 'not-an-email' })).toEqual({
        channel,
        body: 'oi',
        subject: null,
        bcc: null,
      });
    expect(fails({ channel: 'email', body: 'oi', bcc: 'not-an-email' }).length).toBe(1);
  });
});
