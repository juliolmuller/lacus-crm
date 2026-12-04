import { z } from 'zod';

const DEAL_VALUE_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/;

/**
 * Deal amount accepted by the MCP deal tools: a JSON number, a plain decimal
 * string (dot separator, no thousands separator, no sign, up to 10 integer
 * digits and 2 decimals) or `null` to clear it. Normalize with `toDealValue`.
 * Deliberately not a transform so JSON Schema generation keeps working.
 */
export const dealValueInput = z
  .union([z.number(), z.string()])
  .nullable()
  .refine((v) => v === null || DEAL_VALUE_PATTERN.test(typeof v === 'number' ? String(v) : v), {
    message:
      'Amount in BRL with a dot as decimal separator and no thousands separator (e.g. 1500.00), or null to clear it.',
  })
  .describe(
    'Amount in BRL, dot as decimal separator, no thousands separator (e.g. 1500.50); null clears it',
  );

/**
 * Normalizes a validated deal amount to the 2-decimal string stored in
 * `deals.value`, or `null` when clearing.
 */
export function toDealValue(v: null | number | string): null | string {
  return v === null ? null : Number(String(v)).toFixed(2);
}
