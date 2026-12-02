import type { Config } from 'tailwindcss';
import {
  borderRadius,
  boxShadow,
  colors,
  fontFamily,
  fontSize,
  layout,
  motion,
  screens,
  spacing,
} from './src/design/tokens';

/**
 * Colours, spacing, type and radii REPLACE Tailwind's defaults (not extend),
 * so only design tokens can be used. A stray `text-gray-400` simply won't compile.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors,
    spacing,
    borderRadius,
    boxShadow,
    fontFamily: fontFamily as unknown as Record<string, string[]>,
    // Tailwind's types want mutable arrays; tokens are readonly for safety.
    fontSize: fontSize as unknown as Record<string, [string, { lineHeight: string }]>,
    screens,
    extend: {
      transitionDuration: { fast: motion.fast, base: motion.base, slow: motion.slow },
      transitionTimingFunction: { lumen: motion.easing },
      maxWidth: { content: '1200px', prose: '680px' },
      width: { sidebar: layout.sidebar, rail: layout.rail, panel: layout.panel },
      padding: { sidebar: layout.sidebarOffset, rail: layout.railOffset, panel: layout.panelOffset },
      borderWidth: { 1.5: '1.5px' }, // decorative outlines on inputs and pills (line-outline)
      zIndex: { nav: '30', fab: '40', overlay: '50', toast: '60' },
      keyframes: {
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        pulse: { '50%': { opacity: '0.55' } },
        pop: {
          '0%': { transform: 'scale(0.9)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        burst: {
          '0%': { transform: 'translate(0, 0) scale(0.4)', opacity: '1' },
          '70%': { opacity: '1' },
          '100%': { transform: 'translate(var(--x), var(--y)) scale(1)', opacity: '0' },
        },
      },
      animation: {
        'toast-in': `toast-in ${motion.base} ${motion.easing}`,
        pulse: 'pulse 1.6s ease-in-out infinite',
        pop: `pop 320ms ${motion.easing}`,
        burst: `burst 900ms ${motion.easing} both`,
      },
    },
  },
  plugins: [],
} satisfies Config;
