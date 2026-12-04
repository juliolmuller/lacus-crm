import { type Metadata } from 'next';

import { ImportWizard } from '@/components/leads/import-wizard';

export const metadata: Metadata = { title: 'Importar leads' };

export default function Page(): React.JSX.Element {
  // In production the default is "new only" (SPEC 6.2): reimporting does not overwrite edits.
  return <ImportWizard defaultInsertOnly={process.env.NODE_ENV === 'production'} />;
}
