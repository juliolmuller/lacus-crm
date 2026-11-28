import { afterEach, describe, expect, it, vi } from 'vitest';

import { withExplicitSslMode } from '../../src/lib/db/connection';

const BASE = 'postgresql://user:secret@ep-example.us-east-1.aws.neon.tech/db';

describe('withExplicitSslMode', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(['require', 'prefer', 'verify-ca', 'REQUIRE'])(
    'troca sslmode=%s por verify-full',
    (mode) => {
      expect(withExplicitSslMode(`${BASE}?sslmode=${mode}`)).toBe(`${BASE}?sslmode=verify-full`);
    },
  );

  it('mantém os outros parâmetros e a ordem', () => {
    expect(withExplicitSslMode(`${BASE}?sslmode=require&channel_binding=require`)).toBe(
      `${BASE}?sslmode=verify-full&channel_binding=require`,
    );
    expect(withExplicitSslMode(`${BASE}?channel_binding=require&sslmode=require`)).toBe(
      `${BASE}?channel_binding=require&sslmode=verify-full`,
    );
  });

  it('troca todas as ocorrências', () => {
    expect(withExplicitSslMode(`${BASE}?sslmode=require&sslmode=prefer`)).toBe(
      `${BASE}?sslmode=verify-full&sslmode=verify-full`,
    );
  });

  it.each(['verify-full', 'disable', 'no-verify', 'allow', 'whatever', 'required'])(
    'não mexe em sslmode=%s',
    (mode) => {
      expect(withExplicitSslMode(`${BASE}?sslmode=${mode}`)).toBe(`${BASE}?sslmode=${mode}`);
    },
  );

  it('não mexe em URL que opta por uselibpqcompat=true', () => {
    const compat = `${BASE}?uselibpqcompat=true&sslmode=require`;

    expect(withExplicitSslMode(compat)).toBe(compat);
    expect(withExplicitSslMode(`${BASE}?sslmode=require&uselibpqcompat=true`)).toBe(
      `${BASE}?sslmode=require&uselibpqcompat=true`,
    );
    expect(withExplicitSslMode(`${BASE}?uselibpqcompat=false&sslmode=require`)).toBe(
      `${BASE}?uselibpqcompat=false&sslmode=verify-full`,
    );
  });

  it('não mexe em URL sem query ou sem sslmode', () => {
    const local = 'postgres://postgres:postgres@localhost:5432/lacus';

    expect(withExplicitSslMode(local)).toBe(local);
    expect(withExplicitSslMode(`${local}?application_name=x`)).toBe(`${local}?application_name=x`);
  });

  it('não casa por substring', () => {
    expect(withExplicitSslMode(`${BASE}?xsslmode=require`)).toBe(`${BASE}?xsslmode=require`);
  });

  it('não altera a senha antes do ?', () => {
    const url = 'postgres://u:sslmode=require@h/db';

    expect(withExplicitSslMode(url)).toBe(url);
    expect(withExplicitSslMode(`${url}?sslmode=require`)).toBe(`${url}?sslmode=verify-full`);
  });

  it.each(['', 'not a url', '::::'])('não lança com entrada malformada %j', (input) => {
    expect(withExplicitSslMode(input)).toBe(input);
  });

  it('não registra nada no console', () => {
    const spies = (['warn', 'info', 'error', 'log'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );

    withExplicitSslMode(`${BASE}?sslmode=require`);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
