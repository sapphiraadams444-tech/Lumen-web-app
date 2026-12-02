# Auth and welcome showcase: replace the empty indigo panel with a product collage

**To save usage: don't open anything in `design-handoff/screens/`.** Work in `src/features/auth/AuthPages.tsx` (the `AuthShell` aside), `src/features/landing/LandingPage.tsx`, and a new component. Use only existing tokens and components. Do this in one pass, then stop and report.

## The idea

The indigo panel on Log in and Sign up has a headline but no focal point, so the top half feels empty. Replace it with **an illustration made from Lumen's own UI**: a small collage of floating, slightly tilted app cards that show what the product does. It's built in HTML/SVG (not an image), so it costs almost no data. It follows this structure: **one focal visual → one benefit headline → one row of proof.**

## 1. New component: `src/components/brand/AuthShowcase.tsx`

A decorative collage (`aria-hidden="true"` on the collage itself; the headline and proof row stay readable) with **exactly 4 cards**, layered with clear depth:

1. **Next-step card (back, largest):** white, 20px radius. Small indigo label "Your next step", display headline "2 modules to your certificate", and the existing segmented progress bar (3 of 5 filled). Rotated about −4°.
2. **Certificate card (top right):** white with a 2px indigo border, award icon, the label "Certificate" and a small "Python Basics" line. Rotated about +6°.
3. **Streak sticker (bottom left):** the `celebrate` yellow tile, flame icon, "4-day streak". Rotated about −6°. This is the only yellow element.
4. **Course chip (bottom right):** a Tech & Data category-tint pill with its icon, "Data Analysis · Free". Rotated about +3°.

Plus one small ink pill, "Works offline", tucked against the certificate card.

Refinements over the rough sketch:
- **Nothing should collide or clip.** Use a fixed-aspect stage (about 4:3) with percentage positions, so it scales cleanly from tablet to wide desktop, and leave at least 12px between card edges.
- Rotations stay between −6° and +6°. One shadow token for all cards (`raised`), no extra glows or gradients.
- **Minimum text size 12px.** Card text uses the existing type scale and colour tokens.
- Gentle entrance: cards fade up in sequence (60ms stagger), then hold still. **No looping float animation.** Respect `prefers-reduced-motion` (no animation at all).
- **Lite mode:** remove the collage entirely and keep the headline and proof row. (Lite mode already hides decorative visuals; follow the same pattern.)
- All visible text comes from `en.json` (new keys under `auth.showcase.*`) and gets added to `ha/yo/ig.json` as well; untranslated keys fall back to English as today.

Two variants via a prop:
- `variant="login"`: the next-step card shows the learner's real next step from the learner state (course name, modules left) when available; otherwise the demo values above.
- `variant="signup"`: the back card becomes "Start free today" with a short list of 3 free course names (taken from `src/data/courses.ts`, free courses only), and the certificate card says "Certificate included".

## 2. Proof row (under the headline)

Three short claims in a translucent strip (white at 12% on indigo), dividers between them. **Only use real facts, no invented numbers:**
- **`{{count}} courses`**: count computed from `src/data/courses.ts`
- **"Free to start"**
- **"Works offline"**

## 3. Where it goes

- **Log in and Sign up, desktop and tablet (`lg` and up):** inside the `AuthShell` aside: logo → collage (takes the upper ~55%) → headline + body → proof row. Keep the existing "light on data" line at the bottom only if it still fits; otherwise drop it (the proof row covers it).
- **Phones:** keep the auth pages short (slim logo band, as now). Do **not** add the collage there.
- **Landing page on phones = the single welcome screen.** On widths under 768px, the landing page hero becomes: collage (compact, 3 cards: drop the course chip) → headline → proof row → "Get started, it's free" (primary) → "Log in" (text link). No multi-slide carousel. On desktop, the landing hero may use the same component on its right side instead of any current illustration.

## 4. Check, then stop

- Check at 360, 768, 1024 and 1440px, in English and in one other language (longer strings must wrap, never clip).
- Check Lite mode on and off, and reduced motion.
- Confirm the collage is ignored by screen readers and the headline and proof row are read correctly.
- Report the files changed and stop.
