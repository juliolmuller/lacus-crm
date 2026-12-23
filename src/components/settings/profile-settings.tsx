'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';

import { saveProfileAction } from '@/app/(app)/settings/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Field, TextareaField } from '@/components/ui/field';

/**
 * Profile: feeds {{meu_nome}} and {{link_portfolio}} of the templates.
 */
export function ProfileSettings({
  profile,
}: {
  profile: { name?: string; portfolioUrl?: string; signature?: string };
}): React.JSX.Element {
  const t = useMessages().settings.profile;
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();

        const f = new FormData(e.currentTarget);

        start(async () => {
          const r = await saveProfileAction({
            name: String(f.get('name')).trim(),
            signature: String(f.get('signature')).trim(),
            portfolioUrl: String(f.get('portfolioUrl')).trim(),
          });

          if (!r.ok) {
            toast.error(r.error);

            return;
          }

          toast.success(t.saved);
          router.refresh();
        });
      }}
    >
      <Field label={t.name} name="name" defaultValue={profile.name ?? ''} />
      <Field
        label={t.portfolioUrl}
        name="portfolioUrl"
        type="url"
        defaultValue={profile.portfolioUrl ?? ''}
        placeholder="https://"
      />
      <TextareaField
        label={t.signature}
        name="signature"
        defaultValue={profile.signature ?? ''}
        className="sm:col-span-2"
      />
      <div className="flex justify-end sm:col-span-2">
        <Button type="submit" loading={pending}>
          {t.save}
        </Button>
      </div>
    </form>
  );
}
