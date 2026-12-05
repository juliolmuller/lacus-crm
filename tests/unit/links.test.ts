import { describe, expect, it } from 'vitest';

import {
  instagramUrl,
  mailtoUrl,
  messageLinks,
  reminderMessageLink,
  safeUrl,
  telUrl,
  whatsappUrl,
} from '@/lib/leads/links';

describe('quick action links', () => {
  it('safeUrl accepts only http(s)', () => {
    expect(safeUrl('odontlux.com.br')).toBe('https://odontlux.com.br/');
    expect(safeUrl('http://x.com/a')).toBe('http://x.com/a');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('')).toBeNull();
  });
  it('instagramUrl accepts @profile, profile and URL', () => {
    expect(instagramUrl('@dra_kaliane')).toBe('https://instagram.com/dra_kaliane');
    expect(instagramUrl('https://www.instagram.com/odontoart.cwb/')).toBe(
      'https://www.instagram.com/odontoart.cwb/',
    );
    expect(instagramUrl('Linktree')).toBe('https://instagram.com/Linktree'); // handle válido
    expect(instagramUrl('com espaço')).toBeNull();
  });
  it('wa.me without the "+" and tel:', () => {
    expect(whatsappUrl('+5541988372454')).toBe('https://wa.me/5541988372454');
    expect(whatsappUrl('+5541988372454', 'Olá & tudo bem?')).toBe(
      'https://wa.me/5541988372454?text=Ol%C3%A1%20%26%20tudo%20bem%3F',
    );
    expect(whatsappUrl(null)).toBeNull();
    expect(telUrl('+554130534004')).toBe('tel:+554130534004');
  });

  it('whatsappUrl returns null for an invalid phone and never throws', () => {
    expect(whatsappUrl('+12')).toBeNull();
    expect(whatsappUrl('abc')).toBeNull();
    expect(whatsappUrl('', 'oi')).toBeNull();
    expect(whatsappUrl(undefined)).toBeNull();
  });

  it('whatsappUrl encodes accents, emoji, line breaks and reserved characters', () => {
    const url = whatsappUrl('+5541988372454', 'Olá 👋\r\nA&B #1 ?x +y')!;

    expect(url.startsWith('https://wa.me/5541988372454?text=')).toBe(true);
    expect(decodeURIComponent(url.split('?text=')[1]!)).toBe('Olá 👋\nA&B #1 ?x +y');
    expect(url).toContain('%0A');
    expect(url).not.toContain('%0D');
    expect(url).not.toMatch(/[&#+ ]/);
    expect(whatsappUrl('+5541988372454', '   ')).toBe('https://wa.me/5541988372454');
  });

  it('mailtoUrl encodes with %20 and %0D%0A, keeps commas between BCC addresses', () => {
    const url = mailtoUrl({
      to: 'a@x.com',
      subject: 'Olá & #1?',
      bcc: 'b@y.com,c@z.com',
      body: 'Linha 1\nLinha 2 + 👋',
    })!;

    expect(url).toBe(
      'mailto:a%40x.com?subject=Ol%C3%A1%20%26%20%231%3F&bcc=b%40y.com,c%40z.com&body=Linha%201%0D%0ALinha%202%20%2B%20%F0%9F%91%8B',
    );
    expect(url).not.toContain('+ ');
    expect(url).not.toContain(' ');
  });

  it('mailtoUrl omits empty params and returns null without a recipient', () => {
    expect(mailtoUrl({ to: 'a@x.com' })).toBe('mailto:a%40x.com');
    expect(mailtoUrl({ to: 'a@x.com', subject: '', bcc: null, body: 'oi' })).toBe(
      'mailto:a%40x.com?body=oi',
    );
    expect(mailtoUrl({ to: '' })).toBeNull();
    expect(mailtoUrl({ to: null, body: 'oi' })).toBeNull();
    expect(mailtoUrl({ to: undefined })).toBeNull();
  });

  it('reminderMessageLink per channel, with the contact present and missing', () => {
    const wa = { channel: 'whatsapp', body: 'Oi', subject: null, bcc: null } as const;
    const em = { channel: 'email', body: 'Oi', subject: 'Assunto', bcc: 'b@y.com' } as const;
    const other = { channel: 'other', body: 'Oi', subject: null, bcc: null } as const;
    const full = { phoneE164: '+5541988372454', email: 'lead@x.com' };
    const none = { phoneE164: null, email: null };

    expect(reminderMessageLink(null, full)).toBeNull();
    expect(reminderMessageLink(wa, full)).toEqual({
      kind: 'whatsapp',
      url: 'https://wa.me/5541988372454?text=Oi',
      missing: null,
    });
    expect(reminderMessageLink(wa, none)).toEqual({
      kind: 'whatsapp',
      url: null,
      missing: 'phone',
    });
    expect(reminderMessageLink(em, full)).toEqual({
      kind: 'email',
      url: 'mailto:lead%40x.com?subject=Assunto&bcc=b%40y.com&body=Oi',
      missing: null,
    });
    expect(reminderMessageLink(em, none)).toEqual({ kind: 'email', url: null, missing: 'email' });
    expect(reminderMessageLink(other, full)).toEqual({ kind: 'copy', url: null, missing: null });
  });

  it('messageLinks gives waLink/mailtoLink only for the matching channel', () => {
    const row = {
      messageChannel: 'whatsapp',
      messageBody: 'Oi',
      messageSubject: null,
      messageBcc: null,
    } as const;
    const lead = { phoneE164: '+5541988372454', email: 'lead@x.com' };

    expect(messageLinks(row, lead)).toEqual({
      waLink: 'https://wa.me/5541988372454?text=Oi',
      mailtoLink: null,
    });
    expect(messageLinks({ ...row, messageChannel: null, messageBody: null }, lead)).toEqual({
      waLink: null,
      mailtoLink: null,
    });
  });
});
