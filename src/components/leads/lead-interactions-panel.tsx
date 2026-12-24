import { InteractionForm } from '@/components/funnel/interaction-form';
import { InteractionItem } from '@/components/funnel/timeline';
import { getMessages } from '@/lib/i18n/server';
import { type LeadDetail } from '@/lib/services/lead-detail';

/**
 * Lead "Interações" panel: quick creation form plus the interaction list.
 */
export async function LeadInteractionsPanel({
  leadId,
  interactions,
}: {
  interactions: LeadDetail['interactions'];
  leadId: string;
}): Promise<React.JSX.Element> {
  const m = await getMessages();

  return (
    <div className="flex flex-col gap-4">
      <InteractionForm leadId={leadId} />
      {interactions.length ? (
        <ol className="flex flex-col gap-3">
          {interactions.map((i) => (
            <InteractionItem key={i.id} i={i} />
          ))}
        </ol>
      ) : (
        <p className="text-body text-text-muted">{m.leads.noInteractions}</p>
      )}
    </div>
  );
}
