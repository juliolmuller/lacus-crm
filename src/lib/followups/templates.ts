import { siteLabel, type WebsiteStatus } from '@/lib/leads/labels';

export const templateVars = [
  'nome_negocio',
  'nicho',
  'bairro',
  'cidade',
  'nota_maps',
  'avaliacoes',
  'situacao_site',
  'argumento',
  'meu_nome',
  'link_portfolio',
  'saudacao',
] as const;
export type TemplateVar = (typeof templateVars)[number];
export type TemplateValues = Partial<Record<TemplateVar, null | string | undefined>>;

/**
 * "Bom dia" until 11:59, "Boa tarde" until 17:59, "Boa noite" afterwards (São
 * Paulo Paulo).
 */
export function greeting(now: Date): string {
  const h = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  );

  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/**
 * Replaces `{{variable}}` with the values. A missing (or unknown) variable
 * stays in the text and goes into `missing`; with any `{{` left over, `blocked`
 * is true and the app does not open WhatsApp.
 */
export function renderTemplate(
  body: string,
  values: TemplateValues,
  now = new Date(),
): { blocked: boolean; missing: string[]; text: string } {
  const all: TemplateValues = { ...values, saudacao: greeting(now) };
  const missing = new Set<string>();
  const text = body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (whole, name: string) => {
    const v = all[name as TemplateVar];

    if (v !== null && v !== undefined && String(v).trim() !== '') return String(v).trim();

    missing.add(name);

    return whole;
  });

  return { text, missing: [...missing], blocked: text.includes('{{') };
}

interface LeadLike {
  mapsRating: null | string;
  mapsReviews: null | number;
  name: string;
  pitch: null | string;
  websiteStatus: null | WebsiteStatus;
}

export function templateValues(
  lead: LeadLike,
  niche: { name: string },
  region: { city: string; neighborhood: null | string },
  profile: { name?: string; portfolioUrl?: string },
): TemplateValues {
  return {
    nome_negocio: lead.name,
    nicho: niche.name,
    bairro: region.neighborhood,
    cidade: region.city,
    nota_maps: lead.mapsRating,
    avaliacoes: lead.mapsReviews?.toString(),
    situacao_site: siteLabel[lead.websiteStatus ?? 'unknown'],
    argumento: lead.pitch,
    meu_nome: profile.name,
    link_portfolio: profile.portfolioUrl,
  };
}
