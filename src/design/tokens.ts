/**
 * Lumen design tokens: the single source of truth for Tailwind and /styleguide.
 * Direction: "Bold bento in adire indigo". One Adire-indigo action colour on warm
 * paper, flat white tiles, soft category tints, danfo yellow for celebration only.
 * Contrast ratios are measured against white (#FFFFFF) unless noted ("paper" = #F4F2ED).
 */

export const colors = {
  transparent: 'transparent',
  current: 'currentColor',
  white: '#FFFFFF',

  /** Adire indigo: the one accent. Primary actions, active states and progress only. */
  accent: {
    DEFAULT: '#3446B0', // 7.93:1 on white (AAA), 7.09:1 on paper
    hover: '#2B3B97', // 9.65:1
    press: '#24317F',
    strong: '#26338A', // accent text on accent-soft: 8.88:1
    soft: '#E4E7F8', // active tab pill, active-filter chips
    muted: '#C9D0F5', // text/lines on accent backgrounds: 5.22:1 on accent
    track: '#ECEAF6', // empty part of progress bars and segments
    ring: '#3446B0',
  },

  /** Text: indigo-tinted ink */
  ink: {
    DEFAULT: '#14162B', // 17.6:1, also dark surfaces and the sidebar
    secondary: '#3A3F58', // 10.34:1
    muted: '#4A4D66', // 8.25:1, 7.38:1 on paper
    subtle: '#6B7190', // 4.78:1, placeholders and captions on white only
    inverse: '#FFFFFF',
  },

  /** Surfaces */
  surface: {
    DEFAULT: '#FFFFFF', // cards, sheets
    canvas: '#F4F2ED', // warm paper page background
    sunken: '#F4F2ED', // inner panels inside white cards (lesson lists, reviews)
  },

  /** Borders and dividers */
  line: {
    DEFAULT: '#E4E1D8', // dividers, card borders, skeletons
    outline: '#D9D6CC', // 1.5px decorative outlines on inputs and pills that have a visible label or icon
    strong: '#7A809B', // 3.90:1 control borders that must carry 3:1 on their own (WCAG 1.4.11)
  },

  /** Status: never used alone; always paired with an icon or text. */
  success: { DEFAULT: '#15803D', strong: '#166534', soft: '#DCFCE7' },
  warning: { DEFAULT: '#8A5A00', strong: '#92400E', soft: '#FEF3C7' },
  danger: { DEFAULT: '#B91C1C', strong: '#991B1B', soft: '#FEE2E2' },

  /** Celebration only: streaks, badges, certificates, quiz scores, "You're in!". Never warnings or categories. */
  celebrate: { DEFAULT: '#FFE27A', ink: '#3A3415', soft: '#FFF3C4' }, // ink on DEFAULT 9.76:1

  /** The dark navigation (desktop sidebar, tablet rail). */
  sidebar: { DEFAULT: '#14162B', hover: '#22253F', line: '#2E3252', text: '#C5C8DD' }, // text 10.5:1
} as const;

/**
 * Category tints: one pale background per category and its darkest shade for the
 * icon and tag text (all ≥ 6.4:1). Deliberately never green, red or amber (reserved
 * for status) and never the indigo accent (reserved for actions).
 */
export const categoryColors = {
  'tech-data': { bg: '#DCD8FF', ink: '#2E2580' }, // lilac
  design: { bg: '#F2DDF7', ink: '#5B2470' }, // orchid
  business: { bg: '#EFE5D2', ink: '#4F3D1C' }, // sand
  communication: { bg: '#D4EEF3', ink: '#0E4A57' }, // aqua
  career: { bg: '#FFD9C7', ink: '#6A2A12' }, // peach
  finance: { bg: '#FBE1EA', ink: '#72243E' }, // rose
  engineering: { bg: '#D7EEDC', ink: '#1C4D2C' }, // circuit green
} as const;

/** Type scale: 12 / 14 / 16 / 20 / 24 / 32 / 40, plus 52 / 64 display sizes for hero headlines. */
export const fontSize = {
  xs: ['12px', { lineHeight: '16px' }],
  sm: ['14px', { lineHeight: '20px' }],
  base: ['16px', { lineHeight: '24px' }],
  lg: ['20px', { lineHeight: '28px' }],
  xl: ['24px', { lineHeight: '32px' }],
  '2xl': ['32px', { lineHeight: '40px', letterSpacing: '-0.01em' }],
  '3xl': ['40px', { lineHeight: '48px', letterSpacing: '-0.015em' }],
  '4xl': ['52px', { lineHeight: '52px', letterSpacing: '-0.035em' }],
  '5xl': ['64px', { lineHeight: '62px', letterSpacing: '-0.038em' }],
} as const;

/** 8pt grid (4px half-steps allowed for tight inline gaps). 11 = 44px, the minimum tap target. */
export const spacing = {
  0: '0px',
  px: '1px',
  0.5: '2px',
  1: '4px',
  2: '8px',
  3: '12px',
  3.5: '14px', // small inline icons only
  4: '16px',
  5: '20px',
  6: '24px',
  8: '32px',
  10: '40px',
  11: '44px',
  12: '48px',
  14: '56px',
  16: '64px',
  20: '80px',
  24: '96px',
  28: '112px', // course-card thumbnail height
  32: '128px',
  40: '160px',
  48: '192px',
  56: '224px',
  64: '256px',
  72: '288px',
  80: '320px',
  96: '384px',
} as const;

/** Bento corners: 24 for tiles and main cards, 18 for inner cards and rows, 14 for inputs, pills for controls. */
export const borderRadius = {
  none: '0px',
  sm: '10px',
  md: '14px',
  lg: '18px',
  xl: '24px',
  full: '9999px',
} as const;

/** Cards are flat on paper. Only floating things (Ask Lumen button and panel) are raised. */
export const boxShadow = {
  none: 'none',
  card: 'none', // flat by design; kept as a token so a future elevation change is one line
  hard: '6px 6px 0 #14162B', // the Enrol / Pay card only, with a 2px ink border
  raised: '0 20px 48px -16px rgba(18, 22, 43, 0.28)',
} as const;

const fallback = ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'];
/** Instrument Sans for everything; Bricolage Grotesque (800, negative tracking) for headings and big numbers, 20px and up. */
export const fontFamily = {
  sans: ['Instrument Sans Variable', 'Lumen Naira', ...fallback], // Lumen Naira: ₦ only (see index.css)
  display: ['Bricolage Grotesque Variable', ...fallback],
} as const;

/**
 * App shell geometry. The sidebar and rail float inside the page gutter as dark tiles;
 * the offsets are gutter + nav width + gap, so content never sits under them.
 */
export const layout = {
  sidebar: '236px',
  sidebarOffset: '280px', // 20 gutter + 236 + 24 gap
  rail: '72px',
  railOffset: '104px', // 16 gutter + 72 + 16 gap
  panel: '420px', // Ask Lumen docked panel
  panelOffset: '464px', // 420 + 20 gutter + 24 gap
} as const;

/** Motion: micro-feedback only. */
export const motion = {
  fast: '120ms',
  base: '200ms',
  slow: '600ms', // progress fills only
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

/** Reference breakpoints: mobile 360, tablet 768 (rail), desktop 1024+ (sidebar), designed at 1440. */
export const screens = {
  sm: '480px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1440px',
} as const;
