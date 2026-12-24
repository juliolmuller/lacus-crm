'use client';

import { Copy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  createTokenAction,
  revokeConnectorAction,
  revokeTokenAction,
} from '@/app/(app)/settings/actions';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';

export interface TokenRow {
  expired: boolean;
  expiresAt: Date | null;
  id: string;
  lastUsedAt: Date | null;
  name: string;
  revokedAt: Date | null;
  scopes: string[];
  tokenPrefix: string;
}
export interface ConnectorRow {
  authorizedAt: Date;
  clientId: string;
  name: null | string;
  scopes: string[];
}

const SCOPES = ['read', 'write', 'prospecting'] as const;

/**
 * Copies a text and says whether it worked, in the current language.
 */
const useCopy = (): ((text: string) => Promise<number | string>) => {
  const t = useMessages().settings.tokens;

  return (text) =>
    navigator.clipboard.writeText(text).then(
      () => toast.success(t.copied),
      () => toast.error(t.copyFailed),
    );
};

function Snippet({ label, code }: { code: string; label: string }): React.JSX.Element {
  const t = useMessages().settings.tokens;
  const copy = useCopy();

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="text-label text-text-muted">{label}</span>
        <Button size="sm" variant="ghost" onClick={() => copy(code)} aria-label={t.copyWhat(label)}>
          <Copy className="size-4" aria-hidden /> {t.copy}
        </Button>
      </div>
      <pre
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- a scrollable code block must be keyboard reachable
        tabIndex={0}
        className="overflow-x-auto rounded-md border border-border bg-surface-1 p-3 text-label"
      >
        {code}
      </pre>
    </div>
  );
}

const BASE = 'https://lacuscrm.juliolmuller.com';

export function TokenSettings({
  tokens,
  connectors,
}: {
  connectors: ConnectorRow[];
  tokens: TokenRow[];
}): React.JSX.Element {
  const t = useMessages().settings.tokens;
  const format = useFormat();
  const copy = useCopy();
  const expiry = [
    ['30', t.days(30)],
    ['90', t.days(90)],
    ['365', t.oneYear],
    ['', t.noExpiry],
  ] as const;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [created, setCreated] = useState<null | string>(null);
  const [scopes, setScopes] = useState<string[]>(['read']);

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-3 rounded-lg border border-border bg-surface-1 p-4"
        onSubmit={(e) => {
          e.preventDefault();

          const form = e.currentTarget;
          const f = new FormData(form);
          const days = String(f.get('expires'));

          start(async () => {
            const r = await createTokenAction({
              name: String(f.get('name')),
              scopes,
              expiresInDays: days ? Number(days) : null,
            });

            if (!r.ok) {
              toast.error(r.error);

              return;
            }

            setCreated(r.token);
            form.reset();
            router.refresh();
          });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t.name} name="name" placeholder={t.namePlaceholder} required />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="token-expires" className="text-label text-text">
              {t.expiry}
            </label>
            <select
              id="token-expires"
              name="expires"
              defaultValue="90"
              className="h-10 rounded-md border border-border-strong bg-surface-3 px-3 text-body"
            >
              {expiry.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
        <fieldset className="flex flex-wrap gap-4">
          <legend className="mb-1 text-label text-text">{t.scopes}</legend>
          {SCOPES.map((s) => (
            // eslint-disable-next-line jsx-a11y-x/label-has-associated-control -- the text is the scope name and help rendered inside
            <label key={s} className="flex items-center gap-2 text-body">
              <input
                type="checkbox"
                checked={scopes.includes(s)}
                onChange={(e) =>
                  setScopes((cur) => (e.target.checked ? [...cur, s] : cur.filter((x) => x !== s)))
                }
              />
              <span>
                <code>{s}</code> <span className="text-text-muted">{t.scope[s]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end">
          <Button type="submit" loading={pending}>
            {t.create}
          </Button>
        </div>
      </form>

      {created && (
        <div
          role="status"
          data-testid="new-token"
          className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 p-4"
        >
          <p className="text-body">{t.copyNow}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-surface-1 px-2 py-1 text-label">{created}</code>
            <Button size="sm" variant="secondary" onClick={() => copy(created)}>
              <Copy className="size-4" aria-hidden /> {t.copyToken}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>
              {t.alreadyCopied}
            </Button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-body">
          <thead className="text-label text-text-muted">
            <tr>
              <th className="py-2 pr-3">{t.columns.name}</th>
              <th className="py-2 pr-3">{t.columns.token}</th>
              <th className="py-2 pr-3">{t.scopes}</th>
              <th className="py-2 pr-3">{t.columns.lastUsed}</th>
              <th className="py-2 pr-3">{t.expiry}</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {tokens.map((row) => (
              <tr key={row.id} className="border-t border-border">
                <td className="py-2 pr-3">{row.name}</td>
                <td className="py-2 pr-3">
                  <code>{row.tokenPrefix}…</code>
                </td>
                <td className="py-2 pr-3">{row.scopes.join(', ')}</td>
                <td className="py-2 pr-3">
                  {row.lastUsedAt ? format.dateTime(row.lastUsedAt) : t.never}
                </td>
                <td className="py-2 pr-3">
                  {row.revokedAt ? (
                    <Badge tone="danger">{t.revoked}</Badge>
                  ) : row.expiresAt ? (
                    row.expired ? (
                      <Badge tone="warning">{t.expired}</Badge>
                    ) : (
                      format.dateTime(row.expiresAt)
                    )
                  ) : (
                    t.noExpiry
                  )}
                </td>
                <td className="py-2 text-right">
                  {!row.revokedAt && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      aria-label={t.revokeToken(row.name)}
                      onClick={() =>
                        start(async () => {
                          const r = await revokeTokenAction(row.id);

                          if (!r.ok) {
                            toast.error(r.error);

                            return;
                          }

                          toast.success(t.tokenRevoked);
                          router.refresh();
                        })
                      }
                    >
                      {t.revoke}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {!tokens.length && (
              <tr>
                <td colSpan={6} className="py-3 text-text-muted">
                  {t.empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-label text-text">{t.howTo}</h3>
        <Snippet
          label="Claude Code"
          code={`claude mcp add --transport http lacus-crm ${BASE}/api/mcp \\\n  --header "Authorization: Bearer $LACUS_CRM_TOKEN"`}
        />
        <Snippet
          label="curl (REST)"
          code={`curl -H "Authorization: Bearer $LACUS_CRM_TOKEN" \\\n  "${BASE}/api/v1/leads?limit=5"`}
        />
        <p className="text-label text-text-muted">
          {t.reference(<code>{BASE}/api/v1/openapi.json</code>, <code>docs/OPERATIONS.md</code>)}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-label text-text">{t.connectors}</h3>
        {connectors.length ? (
          <ul className="flex flex-col gap-2">
            {connectors.map((c) => (
              <li
                key={c.clientId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
              >
                <span className="text-body">
                  {c.name ?? c.clientId}{' '}
                  <span className="text-text-muted">
                    · {c.scopes.join(', ')} · {t.since(format.dateTime(c.authorizedAt))}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pending}
                  aria-label={t.revokeConnector(c.name ?? c.clientId)}
                  onClick={() =>
                    start(async () => {
                      const r = await revokeConnectorAction(c.clientId);

                      if (!r.ok) {
                        toast.error(r.error);

                        return;
                      }

                      toast.success(t.connectorRevoked);
                      router.refresh();
                    })
                  }
                >
                  {t.revoke}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-text-muted">{t.noConnectors}</p>
        )}
      </div>
    </div>
  );
}
