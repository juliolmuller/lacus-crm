import { createFormat } from './format';

/**
 * Counts inside the messages of each catalog: "1.500" and "1,500".
 */
export const ptNumber = createFormat('pt-BR').number;
export const enNumber = createFormat('en').number;
