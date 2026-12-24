'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { deleteTemplateAction, saveTemplateAction } from '@/app/(app)/settings/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, SelectField, TextareaField } from '@/components/ui/field';
import { renderTemplate, templateValues, templateVars } from '@/lib/followups/templates';
import { type WebsiteStatus } from '@/lib/leads/labels';
import { type TemplateInput } from '@/lib/services/followup-settings';

export type TemplateRowView = { id: number } & TemplateInput;
export interface PreviewLead {
  city: string;
  id: string;
  mapsRating: null | string;
  mapsReviews: null | number;
  name: string;
  neighborhood: null | string;
  niche: string;
  pitch: null | string;
  websiteStatus: null | WebsiteStatus;
}

const blank: TemplateInput = { key: '', name: '', channel: 'whatsapp', body: '', active: true };

/**
 * Preview with a chosen lead: missing variables stay visible and block sending.
 */
function Preview({
  body,
  leads,
  profile,
}: {
  body: string;
  leads: PreviewLead[];
  profile: { name?: string; portfolioUrl?: string };
}): React.JSX.Element {
  const t = useMessages().settings.templates;
  const [leadId, setLeadId] = useState(leads[0]?.id ?? '');
  const lead = leads.find((l) => l.id === leadId);

  if (!lead) return <p className="text-label text-text-muted">{t.noLeads}</p>;

  const rendered = renderTemplate(
    body,
    templateValues(
      lead,
      { name: lead.niche },
      { city: lead.city, neighborhood: lead.neighborhood },
      profile,
    ),
  );

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-1 p-3">
      <SelectField label={t.preview} value={leadId} onChange={(e) => setLeadId(e.target.value)}>
        {leads.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </SelectField>
      <p
        className="whitespace-pre-line rounded-md bg-surface-3 p-3 text-body"
        data-testid="template-preview"
        lang={rendered.text ? 'pt-BR' : undefined}
      >
        {rendered.text || t.emptyPreview}
      </p>
      {rendered.blocked && (
        <p role="status" className="text-label text-warning-text">
          {t.missing(rendered.missing.join(', '))}
        </p>
      )}
    </div>
  );
}

export function TemplateSettings({
  templates,
  leads,
  profile,
}: {
  leads: PreviewLead[];
  profile: { name?: string; portfolioUrl?: string };
  templates: TemplateRowView[];
}): React.JSX.Element {
  const m = useMessages();
  const t = m.settings.templates;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<{ id: null | number; tpl: TemplateInput } | null>(null);
  const tpl = editing?.tpl;
  const set = (patch: Partial<TemplateInput>): void =>
    setEditing((e) => e && { ...e, tpl: { ...e.tpl, ...patch } });
  const done = (ok: string): void => {
    toast.success(ok);
    setEditing(null);
    router.refresh();
  };
  const insert = (v: string): void => {
    const el = document.getElementById('template-body') as HTMLTextAreaElement | null;
    const text = `{{${v}}}`;

    if (!el || !tpl) return;

    const [a, b] = [el.selectionStart, el.selectionEnd];

    set({ body: tpl.body.slice(0, a) + text + tpl.body.slice(b) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + text.length, a + text.length);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {templates.map((x) => (
          <li
            key={x.id}
            className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-border bg-surface-2 p-3"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-body font-medium">
                {x.name}
                <Badge tone={x.active ? 'success' : 'neutral'}>
                  {x.active ? t.active : t.inactive}
                </Badge>
              </p>
              <p lang="pt-BR" className="line-clamp-2 text-label text-text-muted">
                {x.body}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditing({ id: x.id, tpl: { ...x } })}
            >
              {t.edit}
            </Button>
          </li>
        ))}
      </ul>
      <div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setEditing({ id: null, tpl: { ...blank } })}
        >
          <Plus className="size-4" aria-hidden />
          {t.newTemplate}
        </Button>
      </div>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? t.editTemplate : t.newTemplate}
      >
        {tpl && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await saveTemplateAction(editing!.id, tpl);

                if (!res.ok) {
                  toast.error(res.error);

                  return;
                }

                done(t.saved);
              });
            }}
          >
            <Field
              label={t.name}
              value={tpl.name}
              onChange={(e) => set({ name: e.target.value })}
              required
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={t.key}
                value={tpl.key}
                onChange={(e) => set({ key: e.target.value })}
                readOnly={!!editing?.id}
                required
                help={t.keyHelp}
              />
              <SelectField
                label={t.channel}
                value={tpl.channel}
                onChange={(e) => set({ channel: e.target.value as TemplateInput['channel'] })}
              >
                <option value="whatsapp">{t.channels.whatsapp}</option>
                <option value="email">{t.channels.email}</option>
                <option value="instagram">{t.channels.instagram}</option>
              </SelectField>
            </div>
            <div className="flex flex-col gap-1.5">
              <TextareaField
                id="template-body"
                label={t.message}
                lang="pt-BR"
                value={tpl.body}
                onChange={(e) => set({ body: e.target.value })}
                required
                rows={6}
              />
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.insertVariable}>
                {templateVars.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insert(v)}
                    className="rounded-md border border-border-strong bg-surface-3 px-2 py-0.5 text-label hover:bg-surface-2"
                  >
                    {`{{${v}}}`}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-body">
              <input
                type="checkbox"
                checked={tpl.active}
                onChange={(e) => set({ active: e.target.checked })}
              />
              {t.active}
            </label>
            <Preview body={tpl.body} leads={leads} profile={profile} />
            <div className="flex justify-between gap-2">
              {editing?.id ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-danger-text"
                  onClick={() => {
                    if (!window.confirm(t.confirmDelete)) return;

                    start(async () => {
                      const res = await deleteTemplateAction(editing.id!);

                      if (!res.ok) {
                        toast.error(res.error);

                        return;
                      }

                      done(t.deleted);
                    });
                  }}
                >
                  {t.delete}
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                  {m.common.cancel}
                </Button>
                <Button type="submit" loading={pending}>
                  {m.common.save}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
