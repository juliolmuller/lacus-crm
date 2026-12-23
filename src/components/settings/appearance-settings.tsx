import { ThemeSelector } from '@/components/layout/theme-selector';
import { getMessages } from '@/lib/i18n/server';

import { DensitySelector } from './density-selector';
import { LanguageSelector } from './language-selector';

export async function AppearanceSettings(): Promise<React.JSX.Element> {
  const m = await getMessages();

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="flex flex-col gap-1.5">
        <span className="text-label text-text">{m.common.theme.label}</span>
        <ThemeSelector />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-label text-text">{m.common.density.label}</span>
        <DensitySelector />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-label text-text">{m.settings.appearance.language}</span>
        <LanguageSelector />
      </div>
    </div>
  );
}
