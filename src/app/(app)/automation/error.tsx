'use client';

import { useMessages } from '@/components/i18n/i18n-provider';
import { RouteError } from '@/components/ui/route-error';

export default function ErrorPage({ reset }: { reset: () => void }): React.JSX.Element {
  const m = useMessages();

  return <RouteError what={m.automation.what} reset={reset} />;
}
