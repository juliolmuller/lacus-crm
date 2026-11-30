import { cn } from '@/lib/utils';

/**
 * Estrela de 12 raios no estilo do símbolo do Claude, desenhada à mão (o lucide
 * não tem ícones de marca e não entra dependência nova). `currentColor`, só
 * decorativo: quem usa dá o nome acessível ao link ou botão.
 */
export function ClaudeIcon({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={cn('size-4 shrink-0', className)}
    >
      {[0, 30, 60, 90, 120, 150].map((angle) => (
        <rect
          key={angle}
          x="10.6"
          y="1"
          width="2.8"
          height="22"
          rx="1.4"
          transform={`rotate(${angle} 12 12)`}
        />
      ))}
    </svg>
  );
}
