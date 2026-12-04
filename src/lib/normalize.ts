/**
 * Pure normalization (SPEC 14): phone, name and "Cidade / bairro".
 */

/**
 * BR phone → E.164 (+55DDNNNNNNNNN). Without an area code or with an invalid
 * length → null.
 */
export function normalizePhone(raw: null | string | undefined): null | string {
  let d = (raw ?? '').replace(/\D/g, '');

  if (!d) return null;

  if (d.startsWith('00')) d = d.slice(2);

  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);

  const ddd = Number(d.slice(0, 2));
  const validLength = d.length === 10 || (d.length === 11 && d[2] === '9');

  return validLength && ddd >= 11 ? `+55${d}` : null;
}

/**
 * Lowercase, no accents, only letters and numbers separated by a single space.
 */
export const normalizeName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export interface ParsedPlace {
  city: string;
  label: string;
  neighborhood: null | string;
  state: string;
}

/**
 * "Xaxim, Curitiba/PR" → { PR, Curitiba, Xaxim, "PR - Curitiba - Xaxim" }.
 * "Curitiba/PR" → "PR - Curitiba". Accepts "PR - Curitiba - Xaxim" (the label
 * itself). Invalid → null.
 */
export function parseCityNeighborhood(raw: null | string | undefined): null | ParsedPlace {
  const v = (raw ?? '').trim().replace(/\s+/g, ' ');

  if (!v) return null;

  const build = (
    state: string,
    city: string,
    neighborhood: null | string,
  ): { city: string; label: string; neighborhood: null | string; state: string } => ({
    state: state.toUpperCase(),
    city,
    neighborhood,
    label: `${state.toUpperCase()} - ${city}${neighborhood ? ` - ${neighborhood}` : ''}`,
  });
  const label = /^([A-Z]{2}) - ([^-]+?)(?: - (.+))?$/i.exec(v);

  if (label) return build(label[1]!, label[2]!.trim(), label[3]?.trim() || null);

  // eslint-disable-next-line regexp/no-super-linear-backtracking -- runs on one short place label, never on unbounded input
  const slash = /^(?:(.+?)\s*,\s*)?(.+?)\s*\/\s*([A-Z]{2})$/i.exec(v);

  if (slash) return build(slash[3]!, slash[2]!.trim(), slash[1]?.trim() || null);

  return null;
}

/**
 * Inverse of parseCityNeighborhood, to export in the spreadsheet format.
 */
export const formatCityNeighborhood = (r: {
  city: string;
  neighborhood: null | string;
  state: string;
}): string => `${r.neighborhood ? `${r.neighborhood}, ` : ''}${r.city}/${r.state}`;
