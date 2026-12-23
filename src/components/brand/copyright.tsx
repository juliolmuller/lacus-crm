import { currentYear } from '@/lib/format';
import { getMessages } from '@/lib/i18n/server';
import { cn } from '@/lib/utils';

export async function Copyright({ className }: { className?: string }): Promise<React.JSX.Element> {
  const m = await getMessages();

  return (
    <p className={cn('text-label text-text-subtle', className)}>
      © {currentYear()} Lacus Solutions. {m.common.rights}
    </p>
  );
}
