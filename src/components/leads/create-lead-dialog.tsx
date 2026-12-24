'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { createLeadAction } from '@/app/(app)/leads/actions';
import { useInputHint, useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, SelectField } from '@/components/ui/field';
import { textOf } from '@/lib/i18n/text-of';
import { leadOrigins, originLabel, siteLabel, websiteStatuses } from '@/lib/leads/labels';

interface Dup {
  id: string;
  name: string;
  reasons: string[];
  regionLabel: string;
}

/**
 * SPEC 6.2: server-side validation, duplicate check before saving and "open
 * existing".
 *
 * Field names and option values are the pt-BR spreadsheet ones in every
 * language (the server reads them as a CSV row); only the labels are
 * translated.
 */
export function CreateLeadDialog({
  open,
  onClose,
  niches,
  regions,
}: {
  niches: Array<{ id: number; name: string }>;
  onClose: () => void;
  open: boolean;
  regions: string[];
}): React.JSX.Element {
  const m = useMessages();
  const hint = useInputHint();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [dups, setDups] = useState<Dup[]>();
  const [data, setData] = useState<FormData>();
  const listId = useId();

  const submit = (fd: FormData, force: boolean): void =>
    start(async () => {
      const r = await createLeadAction(fd, force);

      if (r.ok) {
        toast.success(m.leads.create.done);
        onClose();
        setDups(undefined);
        router.push(`/leads?lead=${r.id}`);

        return;
      }

      setError(r.error);
      setDups(r.duplicates);
    });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={m.leads.create.title}
      description={m.leads.create.hint}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();

          const fd = new FormData(e.currentTarget);

          setData(fd);
          setError(undefined);
          setDups(undefined);
          submit(fd, false);
        }}
      >
        <Field name="Nome do negócio" label={m.labels.leadField.name} required />
        <SelectField name="Nicho" label={m.labels.leadField.niche} required defaultValue="">
          <option value="" disabled>
            {m.leads.create.select}
          </option>
          {niches.map((n) => (
            <option key={n.id} value={n.name}>
              {n.name}
            </option>
          ))}
        </SelectField>
        <Field
          name="Cidade / bairro"
          label={m.labels.leadField.place}
          required
          placeholder="Xaxim, Curitiba/PR"
          list={listId}
          help={m.leads.create.placeHelp}
        />
        <datalist id={listId}>
          {regions.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <SelectField
          name="Origem"
          label={m.labels.leadField.origin}
          required
          defaultValue={originLabel.prospecting_manual}
        >
          {leadOrigins.map((o) => (
            <option key={o} value={originLabel[o]}>
              {m.labels.origin[o]}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            name="Telefone"
            label={m.labels.leadField.phone}
            inputMode="tel"
            placeholder="(41) 99999-0000"
          />
          <SelectField name="WhatsApp" label={m.labels.leadField.hasWhatsapp} defaultValue="">
            <option value="">{m.leads.no}</option>
            <option value="Sim">{m.leads.yes}</option>
          </SelectField>
          <Field
            name="Instagram"
            label={m.labels.leadField.instagram}
            placeholder={m.leads.create.handlePlaceholder}
          />
          <Field name="Site atual" label={m.labels.leadField.websiteUrl} />
          <SelectField
            name="Situação do site"
            label={m.labels.leadField.websiteStatus}
            defaultValue={siteLabel.unknown}
          >
            {websiteStatuses.map((s) => (
              <option key={s} value={siteLabel[s]}>
                {m.labels.site[s]}
              </option>
            ))}
          </SelectField>
          <Field name="E-mail" label={m.labels.leadField.email} type="email" />
          <Field
            name="Nota no Maps"
            label={m.labels.leadField.mapsRating}
            inputMode="decimal"
            placeholder="4,5"
          />
          <Field
            name="Nº de avaliações no Maps"
            label={m.leads.create.reviews}
            inputMode="numeric"
            help={hint.integer}
          />
        </div>
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
        {dups && (
          <ul
            aria-label={m.leads.create.similar}
            className="flex flex-col gap-2 rounded-md border border-warning/40 bg-warning/10 p-3"
          >
            {dups.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 text-body"
              >
                <span>
                  <strong>{d.name}</strong> · {d.regionLabel} (
                  {d.reasons.map((r) => textOf(m.labels.duplicateReason, r) ?? r).join(', ')})
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onClose();
                    router.push(`/leads?lead=${d.id}`);
                  }}
                >
                  {m.leads.create.openExisting}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {m.common.cancel}
          </Button>
          {dups && data && (
            <Button
              type="button"
              variant="secondary"
              loading={pending}
              onClick={() => submit(data, true)}
            >
              {m.leads.create.createAnyway}
            </Button>
          )}
          <Button type="submit" loading={pending}>
            {m.leads.create.submit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
