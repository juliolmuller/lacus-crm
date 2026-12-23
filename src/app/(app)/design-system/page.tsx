import { type Metadata } from 'next';
import { type ReactNode } from 'react';

import { Copyright } from '@/components/brand/copyright';
import { Logo } from '@/components/brand/logo';
import { CursorDemo } from '@/components/design-system/cursor-demo';
import { DashboardDemo } from '@/components/design-system/dashboard-demo';
import { FunnelDemo } from '@/components/design-system/funnel-demo';
import { LeadsDemo } from '@/components/design-system/leads-demo';
import { MenuDemo } from '@/components/design-system/menu-demo';
import { OverlaysDemo } from '@/components/design-system/overlays-demo';
import { ToastDemo } from '@/components/design-system/toast-demo';
import { Badge, ScoreBadge, StatusBadge, SyncBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { getMessages } from '@/lib/i18n/server';
import { contactStatuses } from '@/lib/leads/labels';

export const metadata: Metadata = { title: 'Design System' };

const THEMES = ['dark', 'light'] as const;
const colorTokens = [
  'bg',
  'surface-1',
  'surface-2',
  'surface-3',
  'border',
  'border-strong',
  'text',
  'text-muted',
  'text-subtle',
  'primary',
  'primary-hover',
  'focus-ring',
  'success',
  'warning',
  'snoozed',
  'snoozed-text',
  'danger',
  'logo-main',
  'logo-accent',
];
const groups = {
  score: [
    'score-high-bg',
    'score-high-fg',
    'score-mid-bg',
    'score-mid-fg',
    'score-low-bg',
    'score-low-fg',
  ],
  stages: [
    'stage-1',
    'stage-2',
    'stage-3',
    'stage-4',
    'stage-5',
    'stage-6',
    'stage-won',
    'stage-lost',
  ],
  charts: ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6'],
};
const scale = [
  ['label', 'text-label'],
  ['table', 'text-table'],
  ['body', 'text-body'],
  ['lead', 'text-lead'],
  ['section', 'text-section'],
  ['page', 'text-page'],
  ['kpi', 'text-kpi'],
] as const;
const variants = ['primary', 'secondary', 'ghost', 'destructive', 'link'] as const;
const sizes = ['sm', 'md', 'lg'] as const;
const forced = {
  hover: {
    primary: 'bg-primary-hover',
    secondary: 'bg-surface-2',
    ghost: 'bg-surface-3',
    destructive: 'brightness-110',
    link: 'underline',
  },
  active: {
    primary: 'brightness-90',
    secondary: 'brightness-90',
    ghost: 'brightness-90',
    destructive: 'brightness-90',
    link: 'brightness-90',
  },
} as const;
const focusCls = 'outline-2 outline-offset-2 outline-focus-ring';
const icons = [
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-192.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
  'favicon.ico',
  'icon.svg',
];

const Section = ({
  id,
  title,
  children,
}: {
  children: ReactNode;
  id: string;
  title: string;
}): React.JSX.Element => (
  <section aria-labelledby={id} className="flex flex-col gap-4">
    <h2 id={id} className="text-section">
      {title}
    </h2>
    {children}
  </section>
);

/**
 * Shows the content in both themes side by side (local data-theme, without
 * depending on the active theme).
 */
const BothThemes = ({
  children,
  names,
}: {
  children: ReactNode;
  names: Record<(typeof THEMES)[number], string>;
}): React.JSX.Element => (
  <div className="grid gap-4 md:grid-cols-2">
    {THEMES.map((t) => (
      <div
        key={t}
        data-theme={t}
        className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-bg p-4 text-text"
      >
        <p className="text-label text-text-muted">{names[t]}</p>
        {children}
      </div>
    ))}
  </div>
);

const Swatches = ({ tokens }: { tokens: string[] }): React.JSX.Element => (
  <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
    {tokens.map((t) => (
      <li key={t} className="flex items-center gap-2">
        <span
          className="size-8 shrink-0 rounded-md border border-border-strong"
          style={{ background: `var(--${t})` }}
        />
        <code className="font-mono text-label">--{t}</code>
      </li>
    ))}
  </ul>
);

export default async function DesignSystemPage(): Promise<React.JSX.Element> {
  const t = (await getMessages()).designSystem;

  return (
    <div className="flex max-w-5xl flex-col gap-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-page">{t.title}</h1>
        <p className="text-body text-text-muted">{t.intro}</p>
      </header>

      <Section id="marca" title={t.sections.brand}>
        <BothThemes names={t}>
          <div className="flex flex-wrap items-center gap-6">
            <Logo variant="mark" size={48} />
            <Logo variant="lockup" size={40} />
          </div>
        </BothThemes>
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-1 p-4">
          <p className="text-label text-text-muted">{t.minSize}</p>
          <div className="flex flex-wrap items-end gap-6">
            {[16, 24, 32, 48].map((s) => (
              <figure key={s} className="flex flex-col items-center gap-1">
                <Logo variant="mark" size={s} />
                <figcaption className="text-label text-text-subtle">{s} px</figcaption>
              </figure>
            ))}
            <Logo variant="lockup" size={16} />
          </div>
          <p className="text-label text-text-muted">{t.icons}</p>
          <ul className="flex flex-wrap items-end gap-4">
            {icons.map((f) => (
              <li key={f} className="flex flex-col items-center gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/brand/${f}`}
                  alt={t.icon(f)}
                  width={64}
                  height={64}
                  className="size-16 rounded-md border border-border object-contain"
                />
                <code className="font-mono text-label text-text-subtle">{f}</code>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="cores" title={t.sections.colors}>
        <BothThemes names={t}>
          <Swatches tokens={colorTokens} />
          {(['score', 'stages', 'charts'] as const).map((name) => (
            <div key={name} className="flex flex-col gap-2">
              <p className="text-label text-text-muted">{t.colorGroups[name]}</p>
              <Swatches tokens={groups[name]} />
            </div>
          ))}
        </BothThemes>
      </Section>

      <Section id="tipografia" title={t.sections.typography}>
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-1 p-4">
          {scale.map(([label, cls]) => (
            <p key={cls} className={cls}>
              {t.scale[label]}
            </p>
          ))}
          <p className="font-mono text-body">Geist Mono: +55 41 99999-0000 · R$ 1.234,56</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['sm', 'rounded-sm'],
            ['md', 'rounded-md'],
            ['lg', 'rounded-lg'],
            ['xl', 'rounded-xl'],
          ].map(([r, cls]) => (
            <div
              key={r}
              className={`flex h-16 items-center justify-center border border-border-strong bg-surface-2 text-label ${cls}`}
            >
              radius {r}
            </div>
          ))}
          {[
            ['e1', 'shadow-e1'],
            ['e2', 'shadow-e2'],
            ['e3', 'shadow-e3'],
            ['drag', 'shadow-drag'],
          ].map(([e, cls]) => (
            <div
              key={e}
              className={`flex h-16 items-center justify-center rounded-lg bg-surface-2 text-label ${cls}`}
            >
              shadow {e}
            </div>
          ))}
        </div>
      </Section>

      <Section id="scrollbar" title={t.sections.scrollbar}>
        <BothThemes names={t}>
          <p className="text-label text-text-muted">{t.scrollbar.intro}</p>
          <div
            // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- a scrollable region must be keyboard reachable
            tabIndex={0}
            role="group"
            aria-label={t.scrollbar.area}
            className="h-40 overflow-auto rounded-md border border-border bg-surface-1 p-3"
          >
            <div className="w-[48rem]">
              {Array.from({ length: 12 }, (_, i) => (
                <p key={i} className="text-body">
                  {t.scrollbar.line(i + 1)}
                </p>
              ))}
            </div>
          </div>
        </BothThemes>
      </Section>

      <Section id="botoes" title={t.sections.buttons}>
        <div className="flex flex-col gap-4 overflow-x-auto rounded-lg border border-border bg-surface-1 p-4">
          {variants.map((v) => (
            <div key={v} className="flex flex-col gap-2">
              <p className="text-label text-text-muted">{v}</p>
              <div className="flex flex-wrap items-center gap-3">
                {sizes.map((s) => (
                  <Button key={s} variant={v} size={s}>
                    {s}
                  </Button>
                ))}
                <Button variant={v} className={forced.hover[v]}>
                  Hover
                </Button>
                <Button variant={v} className={forced.active[v]}>
                  Active
                </Button>
                <Button variant={v} className={focusCls}>
                  Focus
                </Button>
                <Button variant={v} disabled>
                  {t.disabled}
                </Button>
                <Button variant={v} loading>
                  {t.saving}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section id="cursor" title={t.sections.cursor}>
        <CursorDemo />
      </Section>

      <Section id="campos" title={t.sections.fields}>
        <div className="grid gap-4 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2">
          <Field
            label={t.fields.name}
            placeholder={t.fields.namePlaceholder}
            help={t.fields.nameHelp}
          />
          <Field label={t.fields.phone} defaultValue="41 9999" error={t.fields.phoneError} />
          <Field label={t.disabled} defaultValue={t.fields.notEditable} disabled />
          <Field label={t.fields.readOnly} defaultValue="ID 7f3a-91" readOnly />
        </div>
      </Section>

      <Section id="badges" title={t.sections.badges}>
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-1 p-4">
          <div className="flex flex-wrap gap-2">
            <Badge>{t.neutral}</Badge>
            {contactStatuses.map((s) => (
              <StatusBadge key={s} status={s} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <ScoreBadge score={85} />
            <ScoreBadge score={55} />
            <ScoreBadge score={20} />
          </div>
          <div className="flex flex-wrap gap-2">
            <SyncBadge status="synced" />
            <SyncBadge status="pending" />
            <SyncBadge status="error" />
          </div>
        </div>
      </Section>

      <Section id="menu" title={t.sections.menu}>
        <MenuDemo />
      </Section>

      <Section id="leads" title={t.sections.leads}>
        <LeadsDemo />
      </Section>

      <Section id="sobreposicoes" title={t.sections.overlays}>
        <OverlaysDemo />
      </Section>

      <Section id="funil" title={t.sections.funnel}>
        <FunnelDemo />
      </Section>

      <Section id="painel" title={t.sections.dashboard}>
        <DashboardDemo />
      </Section>

      <Section id="toast" title={t.sections.toast}>
        <ToastDemo />
      </Section>

      <Copyright />
    </div>
  );
}
