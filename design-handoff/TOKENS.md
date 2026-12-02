# Token changes for `src/design/tokens.ts`

Keep the file's structure and the Tailwind "replace, don't extend" setup. Change only what's listed here.

## Colours

| Token | Now | New | Notes |
|---|---|---|---|
| `accent.DEFAULT` | #3446B0 | **keep** | Adire indigo. 7.93:1 on white, 7.09:1 on paper |
| `accent.soft` | #EEF0FA | **#E4E7F8** | Active tab pill, active-filter chips (text `#26338A`, 8.88:1) |
| `ink.DEFAULT` | #12162B | **#14162B** | Also the sidebar/rail background and dark buttons |
| `ink.muted` | #555B75 | **#4A4D66** | Secondary text: 8.25:1 on white, 7.38:1 on paper |
| `surface.canvas` | #F4F5FA | **#F4F2ED** | Warm paper page background |
| `surface.sunken` | #ECEEF5 | **#F4F2ED** | Inner panels inside white cards (lesson lists, reviews) |
| `line.DEFAULT` | #E3E6F0 | **#E4E1D8** | Dividers and card borders |
| `line.strong` | #7A809B | **keep** for control borders that need 3:1; use **#D9D6CC** (1.5px) for decorative input/pill outlines next to visible labels |
| `success.DEFAULT` | #15803D | keep (references use #1E6B3E; either is fine, stay consistent) |
| `danger.DEFAULT` | #B91C1C | keep (references use #B3261E; either is fine) |

**New group:**

```ts
/** Celebration only: streaks, badges, certificates, quiz scores, "You're in!". */
celebrate: { DEFAULT: '#FFE27A', ink: '#3A3415', soft: '#FFF3C4' }, // ink on DEFAULT 9.76:1
```

Also add `sidebar: { DEFAULT: '#14162B', hover: '#22253F', line: '#2E3252', text: '#C5C8DD' }` for the dark nav.

## Category tints (replace `categoryColors`)

```ts
export const categoryColors = {
  'tech-data':     { bg: '#DCD8FF', ink: '#2E2580' }, // lilac
  design:          { bg: '#F2DDF7', ink: '#5B2470' }, // orchid
  business:        { bg: '#EFE5D2', ink: '#4F3D1C' }, // sand
  communication:   { bg: '#D4EEF3', ink: '#0E4A57' }, // aqua
  career:          { bg: '#FFD9C7', ink: '#6A2A12' }, // peach
  finance:         { bg: '#FBE1EA', ink: '#72243E' }, // rose
} as const;
```

Never use green, amber, red or the indigo accent as a category tint.

## Fonts

```ts
export const fontFamily = {
  sans: ['Instrument Sans Variable', ...fallback],
  display: ['Bricolage Grotesque Variable', ...fallback], // headings and big numbers only, 20px and up
} as const;
```

Self-host both as variable fonts with Latin and Latin Extended subsets (Fontsource variable packages). Remove Plus Jakarta Sans.

## Type scale (add display sizes)

Keep 12–40. Add `'4xl': ['52px', { lineHeight: '52px', letterSpacing: '-0.035em' }]` and `'5xl': ['64px', { lineHeight: '62px', letterSpacing: '-0.038em' }]` for hero headlines. Display headings use weight 800 and negative tracking (see `DesignSystem.dc.html`).

## Radius

| Token | Now | New | Used for |
|---|---|---|---|
| `md` | 14px | keep | Inputs, small panels |
| `lg` | 20px | **18px** | Inner cards, list rows |
| `xl` | 28px | **24px** | All tiles and main cards |
| `full` | 9999px | keep | Buttons, chips, search, tabs |

## Shadows

Cards are flat (no shadow) on the paper background. Keep `raised` for the floating Ask Lumen button and panel. Add:

```ts
hard: '6px 6px 0 #14162B', // the Enrol / Pay card only, with a 2px ink border
```

## Texture (optional, decoration)

The indigo hero tiles use a light adire dot texture (CSS only):

```css
background-image:
  radial-gradient(rgba(255,255,255,.15) 2.2px, transparent 2.8px),
  radial-gradient(rgba(255,255,255,.07) 6px, transparent 6.5px);
background-size: 22px 22px, 66px 66px;
background-position: 0 0, 11px 11px;
```

Lite mode removes it.
