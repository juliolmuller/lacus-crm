'use client';

import { useMessages } from '@/components/i18n/i18n-provider';

export function RememberChoice({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}): React.JSX.Element {
  const m = useMessages();

  return (
    <label className="mt-4 flex min-h-11 items-center gap-3 text-body">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5"
      />
      {m.funnel.effects.remember}
    </label>
  );
}
