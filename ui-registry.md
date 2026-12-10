# Lumen UI patterns

Audited against `src/design/tokens.ts`, `Card`, `Button`, `Tabs`, and the Studio board on 10 December 2026.

## Existing surfaces and controls

- Page canvas: `bg-surface-canvas` (warm paper); main tiles: `bg-surface rounded-xl`, normally flat.
- Inner panels: `bg-surface-sunken rounded-lg`; borders: `border-line` or `border-line-outline`.
- Headings: Bricolage Grotesque, `font-display font-extrabold`; body and controls: Instrument Sans.
- Actions: shared `Button`, pill corners, at least 44px high. Indigo primary; quiet tertiary links. Use the primary action for the active task.
- Mode tabs: shared `Tabs`, with accent-soft fill and accent-strong text/stroke on the selected pill.

### Handwriting pack gate

File: `src/features/studio/HandwritingPackGate.tsx`
Last updated: 10 December 2026

| Property | Pattern |
| --- | --- |
| Background | Existing chalkboard `#1F2A24`, blurred inert equation preview, translucent dark backdrop |
| Floating panel | `bg-surface border border-line rounded-xl shadow-raised` |
| Icon tile | `bg-accent-soft text-accent-strong rounded-lg` |
| Text | `font-display text-xl font-extrabold`; body `text-sm text-ink-secondary`; notes `text-xs text-ink-muted` |
| Spacing | `p-5 sm:p-8`, `gap-5` between sections, `gap-3` between actions |
| Actions | Shared full-width primary download button and tertiary “Keep typing” button |
| Progress | Shared accent `ProgressBar`, written download amount, separate preparation state |
| Error/offline | `bg-warning-soft text-warning-strong` / `bg-surface-sunken text-ink-secondary`, `rounded-md p-3` |

Keep this gate inside the Handwrite tab rather than covering the page. Type remains accessible throughout download and setup. The preview is decorative and noninteractive; the real board mounts only after the reader is ready. Raised shadow is appropriate here because the white panel floats over the board; ordinary cards stay flat.
