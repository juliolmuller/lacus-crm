# Design System: Lacus CRM

Living guide at `/design-system` (behind the login; outside the navigation, opened through the link in Configurações > Aparência). Token source: `src/app/globals.css` (CSS variables, mapped in the Tailwind v4 `@theme`). Dark is the default; light comes with `data-theme="light"` (selector in the same section: Sistema, Escuro, Claro). UI labels quoted here are the pt-BR ones; the English names are in `src/lib/i18n/messages`. Full reference: `docs/SPEC.md` sections 7.1 to 7.3.

Product vocabulary: see the glossary in [README.md](README.md#glossary).

## Principles

- Dark-first, mobile-first. 44 px touch targets, `safe-area-inset` on the navigation.
- Never convey information by color alone: badges carry text and `aria-label`.
- AA contrast (4.5:1 text, 3:1 icons and focus). Focus always visible (`--focus-ring`, 2 px + 2 px offset). No text smaller than 12 px.
- `--text-subtle` only on text of 12 px or more, never on actions.
- With `prefers-reduced-motion`, only a 120 ms fade, no transform.

### Text and formats

- No text in the components: every string comes from the catalogs, in pt-BR and English (`useMessages()` / `getMessages()`), including `aria-label`, `title`, placeholders and toasts. Leave room for both languages; do not size a control to one of them.
- Dates, numbers and money go through `useFormat()` / `getFormat()`. Never slice a formatted date or call `Intl` in a component.
- Amounts and dates typed as text use the Brazilian format in both languages; `useInputHint()` gives the hint the English fields show.

### Interaction states (cursor)

- Enabled controls (`button`, `[role='button']`, `[role='menuitem']`, `summary`, `select`, checkbox, radio and file inputs and their labels) show the pointer through one zero-specificity rule in the base layer of `globals.css`. Do not add `cursor-pointer` per usage.
- Disabled controls show `not-allowed`; the native `disabled` attribute blocks the click. `Button` hover styles are guarded with `not-disabled:`, so a disabled button does not react to hover.
- A busy `Button` (`aria-busy`) has pointer events off: it is not clickable and never shows the pointer.
- Drag handles use the `cursor-grab` and `cursor-grabbing` utilities, which override the base rule.
- `role="option"` lists (command palette) set their own cursor.
- The "Cursor" section of `/design-system` shows each state.

## Tokens

- Colors: `--bg`, `--surface-1..3`, `--border(-strong)`, `--text(-muted|-subtle)`, `--primary(-hover)`, `--focus-ring`, `--success`, `--warning`, `--danger`, `--logo-main`, `--logo-accent`.
- Postponed deals: `--snoozed` (card border and icon, at least 3:1) and `--snoozed-text` (at least 4.5:1), both themes, checked by `tests/unit/snoozed-contrast.test.ts`. A postponed card has a dashed `--snoozed` border plus the `CalendarClock` icon and "Adiada até dd/mm", so the state never relies on color alone. The home resume item (`ResumeDealItem`) uses the same dashed `--snoozed` border and `CalendarClock` with the text "Retomar negociação" and the date. The "Mostrar adiadas" control is a `role="switch"` with `aria-checked`, a 44 px target and a knob position as the non-color cue.
- Score: `--score-{high,mid,low}-{bg,fg}`. Funnel stages: `--stage-1..6`, `--stage-won`, `--stage-lost`. Charts: `--chart-1..6`.
- Typography: Geist (UI) and Geist Mono (IDs, phone numbers, amounts) via `next/font`. Scale in `text-label|table|body|lead|section|page|kpi` utilities. Numbers in tables and KPIs use `.tabular`.
- Radii `sm 6 · md 8 · lg 12 · xl 16`. Elevation `shadow-e1|e2|e3|drag`. Motion `fast 120 · base 180 · slow 260 ms`.
- Scrollbars: `--scrollbar-thumb` (= `--text-subtle`), `--scrollbar-thumb-hover` (= `--text-muted`), `--scrollbar-track` (transparent), declared in both themes. A global rule in `globals.css` (`@layer base`) makes every scrollbar thin (`scrollbar-width`/`scrollbar-color`, with a `::-webkit-scrollbar` fallback where `scrollbar-color` is unsupported). Never hide scrollbars or reserve a gutter. Shown in `/design-system` under "Barras de rolagem".
- Z-index: sticky 10, nav 20, menu 30, drawer 40, dialog 50, toast 60, drag 70.

## Components (phase 1)

`Button` (primary, secondary, ghost, destructive, link; sm 32 / md 36 / lg 44 px; `loading` keeps the text and sets `aria-busy`; disabled shows `not-allowed`), `Field` (visible label, help and error through `aria-describedby`), `Badge`, `StatusBadge`, `ScoreBadge`, `SyncBadge`, `BackdatedBadge` ("Data retroativa": a focusable badge, icon plus text, with an accessible tooltip "Registrado em …" that opens on hover, keyboard focus and tap, closes with Escape and blur, and keeps a 44 px touch area), `Menu` (`MenuButton`: icon button plus a portaled menu, `role="menu"`, 44 px items, flips upward near the edge), `Tabs` (WAI-ARIA: arrows with wrap, Home/End, roving tabindex, 44 px tabs, required `label`; optional split mode `columnsFrom="md"`, see Page layout), `Toaster` (sonner; 5 s, 8 s with an action), `sortableAccessibility` (screen-reader text of a drag-and-drop list, by item name and in the interface language), `Logo`, `ClaudeIcon` (the Claude symbol as inline SVG, `currentColor`, for session links), `Copyright`, shell (`Sidebar`, `BottomNav`; in the `Sidebar`: the main list, then Configurações in the footer above Sair, icon-only with a `title` when collapsed; the collapse toggle is an icon-only 44 px button in the header with a `title` tooltip, next to the logo when expanded and stacked under the mark when collapsed), `Segmented` (one choice among a few, all visible: a WAI-ARIA `radiogroup` with one Tab stop, arrows with wrap, Home/End and 44 px options; the theme, density and language selectors use it), `ThemeSelector` (Sistema/Escuro/Claro, in Configurações > Aparência and in Mais on mobile; "Sistema" follows the operating system change without reloading), `LanguageSelector` (Configurações > Aparência; each language by its own name, "Português (Brasil)" and "English", with its `lang`). The remaining items of section 7.3 arrive with the components of later phases.

## Overlays

**Rule.** A view shows at most one layer with a backdrop (`Dialog`, `center` or `side`; both use `backdrop:bg-black/50`). A drawer or a dialog must not open another dialog on top of it: two stacked backdrops darken the page twice and make focus, Escape and closing ambiguous.

**Alternatives, in order of preference.**

1. Inline expansion or disclosure (`<button aria-expanded aria-controls>`).
2. A popover or menu with no backdrop (`MenuButton`).
3. An in-place confirmation or an undo toast (`Toaster` with an action, 8 s).
4. A dedicated route or page (on mobile the lead drawer is already the full route `/leads/[id]`; the deal detail is the route `/funnel/[id]`).
5. Only when unavoidable, a single modal.

**Chained steps.** Keep them in the same layer: replace the dialog content (step 1, then step 2) or show the next step inline. "Log interaction, then confirm effects" must not open a second modal.

**Reviewer checklist.**

- Does this open a `Dialog` from inside a `Dialog` or a drawer?
- Could it be inline, a menu or a toast?
- If it is a modal, is it the only backdrop on screen?
- Do multi-step flows replace content instead of stacking?
- Does focus return to the trigger on close?

**Legacy exceptions (do not copy).** Dialogs that open on top of the lead drawer (`src/components/ui/url-drawer.tsx`) or of another dialog:

- `src/components/reminders/reminder-item.tsx` (Concluir, Adiar, Editar), shown in the lead drawer through `lead-reminders.tsx`; Concluir also opens the effects confirmation over its own dialog, which remains an exception on the deal page too
- `src/components/funnel/interaction-effects-dialog.tsx`, from `quick-actions.tsx` and `reminder-item.tsx`
- `src/components/leads/quick-actions.tsx` (Excluir, Não contatar, link da sessão)

Not exceptions: the Ganho/Perdido (`close-dialogs.tsx`) and stage-status (`stage-status-dialog.tsx`) dialogs open from the funnel board page, which has no drawer. The postpone dialog (`snooze-dialog.tsx`) opens from the deal page as a single modal.

`Dialog` stops the `close` event from bubbling only so that these cases keep working; new code must not rely on it. See the do/avoid demo in `/design-system`, section "Sobreposições".

## Disclosure forms

Use `Disclosure` (`src/components/ui/disclosure.tsx`) for creation forms that sit next to read-only data, so the form is out of the way until requested (deal page: "Registrar interação" in the header, "Novo lembrete" in Lembretes). `Disclosure` takes an optional `actions` slot rendered on the trigger row; Escape from it does not collapse the panel.

- **API.** `<Disclosure label disabled? actions?>{children}</Disclosure>` (`actions` is an optional node rendered on the trigger row, beside the trigger); children are plain nodes (it works from Server Components). A child calls `useDisclosure()` to get `{ close }`, or `null` outside a disclosure, so shared forms render "Fechar" and collapse after saving only inside one.
- **Trigger.** Primary, `lg` (44 px), `aria-expanded`/`aria-controls`, stays visible and toggles. Focus stays on it when opening and returns to it on save, "Fechar" and Escape.
- **Drafts.** The panel is always mounted and hidden with `hidden`, so typed text survives collapsing and `router.refresh()`; only a successful save clears it. Do not add classes that try to show a `hidden` panel (preflight forces `display: none !important`).
- **Escape** collapses the open panel but ignores events from a `dialog` inside it (for example the effects confirmation), so the dialog closes alone.
- **Busy.** A form that is saving calls `setBusy(true)` from `useDisclosure()`; while busy, Escape and the trigger do not collapse the panel and the form's "Fechar" is disabled. A `dialog` inside a collapsed panel is invisible but still modal, so the panel must stay open until the save (and any confirmation dialog) settles.
- **Demo.** `/design-system`, section "Sobreposições", uses the primitive.

## Page layout

**Main column plus side column.** The deal page (`/funnel/[id]`) puts a shared header on top, then from `md` a main column (`max-w-3xl`) that stacks the deal panel and the lead panel, and a fixed side column of 20 rem (26 rem from `xl`) holding the timeline. On mobile the three panels are tabs ("Negociação", "Lead", "Linha do tempo") through `Tabs` with `columnsFrom="md"`. A plain `Tabs` may nest inside a split-mode panel (the lead sections), with its own distinct `label`.

- The side column is `position: fixed` from `md`, anchored to the content area: top 4.5 rem, bottom 5 rem + `--safe-bottom` and right 1 rem below `lg`, and 2 rem on every side from `lg`. It sits at `z-10` and fills the viewport height from the first load; the list scrolls on its own. `main` reserves its width through `has-[[data-side-panel]]`; the route's loading skeleton mirrors the box. The offsets must follow the shell padding and the mobile header and bottom nav heights.
- A scrollable region must be labelled (`role="region"` plus `aria-labelledby`) and focusable (`tabIndex={0}`) with a visible focus ring.
- Render each panel once: in split mode the tablist and the tab/tabpanel roles exist only below `md` (`useMediaQuery`), so the accessibility tree never has a tabpanel without a tablist or duplicated content.
- Never use the `hidden` attribute for panels that must show again at a breakpoint: Tailwind's preflight forces `[hidden]` to `display: none !important`. Use `max-md:hidden`.

## Brand

- **Name**: Lacus CRM (never "LACUS"). **Owner**: Lacus Solutions.
- **Logo**: 4x4 grid of rounded squares inside a rounded frame, with square 3-3 highlighted. Static version (dark theme): `public/brand/lacus-logo.svg`. In the app, `<Logo variant="mark|lockup" size />` uses `--logo-main` and `--logo-accent`, so it follows the theme.
- **Colors**: dark `#4C9EEB` + highlight `#E8EBF0`; light `#1F6FC5` + highlight `#11151B`. In a monochrome context (Android monochrome icon, print) use a single color, with the highlighted square cut out.
- **Variants**: `mark` (collapsed sidebar, mobile header at 24 px, favicon) and `lockup` (symbol + "Lacus CRM" in Geist 600; login and expanded sidebar).
- **Minimum size** 16 px. **Clear space** of 10% of the size on all sides (the component already applies it). Do not distort, do not apply shadow or effects, do not use colors outside the tokens.
- **Accessibility**: next to the name the symbol is decorative (`aria-hidden`); on its own it carries `role="img"` and `aria-label="Lacus CRM"`.
- **App icons**: generated by `bun run icons` (`scripts/generate-icons.ts`, sharp) in `public/brand/`, background `#0B0D10`: `icon-any.svg` (512, radius 112, logo `translate(76 76) scale(1.2)`), `icon-maskable.svg` (background to the edge, logo `translate(96 96) scale(1.0667)`, 80% safe zone), `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `apple-touch-icon.png` (180, opaque), `favicon.ico` (16 and 32) and `icon.svg`. The generated files are versioned.
- **Copyright footer**: `© {ano} Lacus Solutions. Todos os direitos reservados.`, year in the America/Sao_Paulo time zone, 12 px in `--text-subtle`. It appears on the login, in the sidebar, in "Mais" and (phase 2) in Configurações > Sobre.
