import { type Metadata } from 'next';

import { ImportWizard } from '@/components/leads/import-wizard';
import { getMessages } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();

  return { title: m.leadImport.title };
}

export default function Page(): React.JSX.Element {
  // In production the default is "new only" (SPEC 6.2): reimporting does not overwrite edits.
  return <ImportWizard defaultInsertOnly={process.env.NODE_ENV === 'production'} />;
}
