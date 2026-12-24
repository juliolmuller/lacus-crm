/**
 * Text of a map by a key that comes from outside (URL, scope, stored value), so
 * the catalogs keep their exact keys.
 */
export const textOf = (texts: Readonly<Record<string, string>>, key: string): string | undefined =>
  Object.hasOwn(texts, key) ? texts[key] : undefined;
