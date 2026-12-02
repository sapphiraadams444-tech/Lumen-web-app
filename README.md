# Lumen

Find it fast, start it today, finish it with momentum, even on 3G.

A clickable, responsive prototype of an online learning platform (ABU IAIICT UI/UX Talent Hunt, Challenge 3).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (also on your phone: use the "Network" URL Vite prints)
npm run build      # type check + production build into dist/
npm run preview    # serve the production build at http://localhost:4173
npm run lint       # includes the "no hard-coded strings" i18n rule
```

## Where things live

| Path | What |
|---|---|
| `src/design/tokens.ts` | Design tokens (colour, type, spacing, radius, shadow). Tailwind reads these and nothing else. |
| `src/components/ui` | Core component library |
| `src/components/layout` | App shell: bottom nav (mobile), rail (tablet), sidebar (desktop) |
| `src/locales/en.json` | Every UI string. Keys are typed, so a missing key fails the build. |
| `src/i18n` | i18n setup, money/date formatters, pseudo-locale stress test |
| `src/state` | Settings (incl. `language`, Lite mode), dev flags, network status |
| `src/data` | Mock course data (course content stays in its original language) |
| `/styleguide` | Live design system with long-text, Lite mode and offline toggles |

## Deploy

Static site. `vercel.json` and `public/_redirects` route every path to `index.html`, so deep links work on Vercel or Netlify.
