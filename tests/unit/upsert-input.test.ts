import { describe, expect, it } from 'vitest';

import { leadInput } from '@/lib/validation/upsert';

const base = {
  name: 'Clínica Alfa',
  nicheName: 'Nicho',
  regionLabel: 'PR - Curitiba - Xaxim',
};

describe('leadInput: placeId e mapsUrl', () => {
  it('accepts real values', () => {
    expect(
      leadInput.safeParse({
        ...base,
        placeId: 'ChIJ-aqyto_73JQR7x-oGSKSbQw',
        mapsUrl: 'https://maps.google.com/?cid=895532576073588719',
      }).success,
    ).toBe(true);
  });

  it('refuses placeholder values', () => {
    for (const placeId of ['PLACEHOLDER', 'placeholder-1', 'TBD', 'n/a', 'null', 'XXXX'])
      expect(leadInput.safeParse({ ...base, placeId }).success, placeId).toBe(false);
    for (const mapsUrl of ['PLACEHOLDER', 'maps.google.com/?cid=1', 'javascript:alert(1)'])
      expect(leadInput.safeParse({ ...base, mapsUrl }).success, mapsUrl).toBe(false);
  });
});

describe('leadInput: origin', () => {
  it('accepts a valid origin and the omission', () => {
    expect(leadInput.safeParse({ ...base, origin: 'referral' }).success).toBe(true);
    expect(leadInput.safeParse(base).success).toBe(true);
  });

  it('refuses an origin outside the enum, with the field path', () => {
    const r = leadInput.safeParse({ ...base, origin: 'foo' });

    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['origin']);
  });
});
