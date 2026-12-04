/**
 * Quick action links. Only http(s) becomes a link; the rest is discarded
 * (values come from a spreadsheet and from AI).
 */
export function safeUrl(raw: null | string | undefined): null | string {
  const v = (raw ?? '').trim();

  if (!v) return null;

  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);

    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * "@profile", "profile" or URL → https://instagram.com/profile.
 */
export function instagramUrl(raw: null | string | undefined): null | string {
  const v = (raw ?? '').trim();

  if (!v) return null;

  if (/instagram\.com/i.test(v)) return safeUrl(v);

  const handle = v.replace(/^@/, '').trim();

  return /^[\w.]{1,30}$/.test(handle) ? `https://instagram.com/${handle}` : null;
}

/**
 * E.164 (+5541...) → wa.me without the "+".
 */
export const whatsappUrl = (e164: null | string | undefined, text?: string): null | string =>
  e164
    ? `https://wa.me/${e164.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`
    : null;

export const telUrl = (e164: null | string | undefined): null | string =>
  e164 ? `tel:${e164}` : null;
