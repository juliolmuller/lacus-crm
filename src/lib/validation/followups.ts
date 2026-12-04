import { z } from 'zod';

// negative offsetBusinessDays = business days before a given date (e.g. scheduled meeting).
export const cadenceStep = z.object({
  offsetBusinessDays: z.number().int(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use HH:MM'),
  title: z.string().min(1),
  templateKey: z.string().optional(),
  // on completing this step without a reply, suggests changing the lead status (e.g. no_response)
  suggestStatus: z.enum(['no_response']).optional(),
});

export const cadence = z.array(cadenceStep).min(1);

export const cancelOn = z.object({
  inboundInteraction: z.boolean().optional(),
  stageLeft: z.boolean().optional(),
});
