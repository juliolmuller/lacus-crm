import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../..');

/**
 * Not interface: machine-facing routes, the service worker and the manifest,
 * which stays in pt-BR (docs/DECISIONS.md "Runtime language").
 */
const SKIPPED = [
  'src/app/api/',
  'src/app/sw.ts',
  'src/app/manifest.webmanifest/',
  'src/app/serwist/',
];

/**
 * Portuguese text that is data, not interface: it is the same in both
 * languages. A new entry needs a reason.
 */
const ALLOWED: Array<{ file: string; reason: string; texts: RegExp }> = [
  {
    file: 'src/components/design-system/',
    reason: 'fictional business data of the samples',
    texts:
      /^(?:(?:Follow-up 1: |WhatsApp · )?(?:Clínica|Ateliê|Estúdio|Escritório|Oficina) (?:Exemplo(?: Um| Dois| Três)?|Modelo)|Clínicas odontológicas|Em negociação|Olá! Vi o site da clínica e tenho uma sugestão rápida\. Posso enviar\?|Ligação de apresentação registrada depois)$/,
  },
  {
    file: 'src/components/leads/create-lead-dialog.tsx',
    reason: 'form field names are the spreadsheet headers',
    texts: /^(Nome do negócio|Situação do site|Nº de avaliações no Maps)$/,
  },
  {
    file: 'src/components/leads/lead-data-form.tsx',
    reason: 'option value of the spreadsheet format',
    texts: /^Não$/,
  },
  {
    file: 'src/components/funnel/close-dialogs.tsx',
    reason: 'compares with the stored lost reason',
    texts: /^Não contatar$/,
  },
  { file: 'src/app/(public)/site.ts', reason: 'proper name', texts: /^Júlio do Lago Müller$/ },
];

const PORTUGUESE = /[ãõçáéíóúâêôà]/i;

/**
 * Literals of a file with Portuguese diacritics: strings, templates and JSX
 * text. Comments are not literals, so they never count.
 */
function literals(file: string, source: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isStringLiteralLike(node)
        || ts.isTemplateHead(node)
        || ts.isTemplateMiddleOrTemplateTail(node)
        || ts.isJsxText(node))
      && PORTUGUESE.test(node.text)
    )
      found.push(node.text.trim());

    ts.forEachChild(node, visit);
  };

  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));

  return found;
}

const files = ['src/components', 'src/app'].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name))
    .map((e) => relative(ROOT, join(e.parentPath, e.name)).replaceAll('\\', '/'))
    .filter((f) => !SKIPPED.some((s) => f.startsWith(s))),
);

describe('interface text lives in the catalogs', () => {
  it('finds strings, templates and JSX text, and ignores comments', () => {
    const source = `
      // comentário em português
      const a = 'Não';
      const b = \`Olá \${a} até \${a} já\`;
      const c = <p title="Ação">Você está <b>offline</b></p>;
    `;

    expect(literals('x.tsx', source)).toEqual(['Não', 'Olá', 'até', 'já', 'Ação', 'Você está']);
  });

  it('no component or page has Portuguese text of its own', () => {
    expect(files.length).toBeGreaterThan(100);

    const offenders = files.flatMap((file) =>
      literals(file, readFileSync(join(ROOT, file), 'utf8'))
        .filter((text) => !ALLOWED.some((a) => file.startsWith(a.file) && a.texts.test(text)))
        .map((text) => `${file}: ${text}`),
    );

    expect(offenders).toEqual([]);
  });

  it('every exception is still in use', () => {
    for (const { file, texts } of ALLOWED) {
      const used = files
        .filter((f) => f.startsWith(file))
        .some((f) => literals(f, readFileSync(join(ROOT, f), 'utf8')).some((t) => texts.test(t)));

      expect(used, file).toBe(true);
    }
  });
});
