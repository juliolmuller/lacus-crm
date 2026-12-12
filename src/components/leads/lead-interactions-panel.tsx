import { InteractionForm } from '@/components/funnel/interaction-form';
import { InteractionItem } from '@/components/funnel/timeline';
import { type LeadDetail } from '@/lib/services/lead-detail';

/**
 * Lead "Interações" panel: quick creation form plus the interaction list.
 */
export function LeadInteractionsPanel({
  leadId,
  interactions,
}: {
  interactions: LeadDetail['interactions'];
  leadId: string;
}): React.JSX.Element {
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
        <p className="text-body text-text-muted">Nenhuma interação registrada ainda.</p>
      )}
    </div>
  );
}
