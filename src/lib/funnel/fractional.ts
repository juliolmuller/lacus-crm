import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';

/**
 * Keys above this are rewritten (SPEC 6.3): `a0`, `a1`... grow slowly, but
 * always inserting at the same point fattens the key.
 */
export const MAX_KEY_LENGTH = 50;

/**
 * Key between `prev` and `next` (null = end). Returns null if the order is
 * invalid (prev >= next): the caller rebalances.
 */
export function keyBetween(prev: null | string, next: null | string): null | string {
  if (prev !== null && next !== null && prev >= next) return null;

  return generateKeyBetween(prev, next);
}

export const needsRebalance = (key: string): boolean => key.length > MAX_KEY_LENGTH;

/**
 * `n` short keys, in order, to rewrite the column.
 */
export const rebalanceKeys = (n: number): string[] => generateNKeysBetween(null, null, n);
