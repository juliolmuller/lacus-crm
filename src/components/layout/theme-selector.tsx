'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Segmented } from '@/components/ui/segmented';

type Theme = 'dark' | 'light' | 'system';
const options = [
  { value: 'system', Icon: Monitor },
  { value: 'dark', Icon: Moon },
  { value: 'light', Icon: Sun },
] as const;

const resolve = (t: Theme): 'dark' | 'light' =>
  t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;

export function ThemeSelector(): React.JSX.Element {
  const m = useMessages();
  const [theme, setTheme] = useState<Theme>('system');

  useEffect(() => {
    try {
      // eslint-disable-next-line @eslint-react/set-state-in-effect -- reads the saved value on the client only
      setTheme((localStorage.getItem('theme') as Theme) || 'system');
    } catch {
      // localStorage unavailable (private browsing or blocked): goes on with the default
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolve(theme);

    if (theme !== 'system') return;

    const mq = matchMedia('(prefers-color-scheme: light)');
    const onChange = (): 'dark' | 'light' =>
      (document.documentElement.dataset.theme = resolve('system'));

    mq.addEventListener('change', onChange);

    return (): void => mq.removeEventListener('change', onChange);
  }, [theme]);

  const choose = (t: Theme): void => {
    setTheme(t);

    try {
      localStorage.setItem('theme', t);
    } catch {
      // localStorage unavailable (private browsing or blocked): goes on with the default
    }
  };

  return (
    <Segmented
      label={m.common.theme.label}
      value={theme}
      options={options.map(({ value, Icon }) => ({
        value,
        content: (
          <>
            <Icon className="size-4" aria-hidden />
            {m.common.theme[value]}
          </>
        ),
      }))}
      onChange={choose}
    />
  );
}
