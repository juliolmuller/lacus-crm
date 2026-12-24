'use client';

import { Handshake } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';

import { createDealAction } from '@/app/(app)/funnel/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';

/**
 * "Criar negociação": opens in A diagnosticar and takes you to the deal page.
 */
export function CreateDealButton({
  leadId,
  variant = 'secondary',
}: {
  leadId: string;
  variant?: 'primary' | 'secondary';
}): React.JSX.Element {
  const m = useMessages();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      variant={variant}
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await createDealAction(leadId);

          if (!r.ok) {
            toast.error(r.error);

            return;
          }

          toast.success(m.funnel.create.done('A diagnosticar'));
          router.push(`/funnel/${r.id}`);
        })
      }
    >
      <Handshake className="size-4" aria-hidden />
      {m.funnel.create.action}
    </Button>
  );
}
