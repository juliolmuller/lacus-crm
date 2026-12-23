'use client';

import { toast } from 'sonner';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';

export function ToastDemo(): React.JSX.Element {
  const t = useMessages().designSystem.toast;

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => toast.success(t.successText)}>
        {t.success}
      </Button>
      <Button variant="secondary" onClick={() => toast.error(t.errorText)}>
        {t.error}
      </Button>
      <Button variant="secondary" onClick={() => toast.info(t.infoText)}>
        {t.info}
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast(t.actionText, {
            duration: 8000,
            action: { label: t.undo, onClick: () => toast.info(t.undone) },
          })
        }
      >
        {t.action}
      </Button>
    </div>
  );
}
