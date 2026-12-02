# Lumen redesign: handoff for Claude Code

You are updating the existing Lumen app in this repo (Vite + React + TypeScript + Tailwind) to match a new visual design. **The app's logic, routes, data, i18n setup, state and dev panel all stay.** This is a visual and layout redesign, plus a short list of UX changes.

## What's in this folder

- `design-handoff/screens/`: one HTML file per screen (61 files). These are **design references, not code to paste**. Each file is self-contained HTML with inline styles: read them for exact colours, spacing, radius, font sizes, copy and layout, then rebuild each screen with the app's own components and Tailwind tokens. (Ignore the `<x-dc>`, `<helmet>`, `support.js` and `DCLogic` wrapper; that's the design tool's format.)
- `design-handoff/SCREENS.md`: which reference file maps to which route and state.
- `design-handoff/TOKENS.md`: the exact token changes for `src/design/tokens.ts`.
- `design-handoff/screens/DesignSystem.dc.html`: the visual system on one page (colours by role, type scale, buttons, inputs, chips, cards, progress, spacing). The `/styleguide` route should end up matching it.

## Rules

1. **Never hard-code colours, sizes or strings.** All colours come from `src/design/tokens.ts` via Tailwind. All user-facing text comes from `src/locales/en.json` (add new keys there; the app is multilingual-ready for Phase 6). Most copy in the reference screens already exists in `en.json`; reuse those keys.
2. **Keep the colour roles strict:**
   - `accent` (adire indigo #3446B0): the one primary button per screen, active nav, progress, links. Nothing else.
   - Category tints: thumbnails, category tags and anything belonging to that course (e.g. a Python deadline date uses the Tech & Data tint). Never for buttons.
   - `celebrate` (danfo yellow #FFE27A): streaks, badges, certificates, quiz scores, "You're in!". Never for warnings or categories.
   - Status green, amber and red: success, warning and error only, always with an icon or text.
3. **One primary (filled) button per screen.** The Ask Lumen button is always outlined.
4. **Course thumbnails are category tint + one icon.** No photos, no stripes or patterns. This is also the Lite mode thumbnail.
5. **Progress is never a bare percentage.** Headline it as "2 modules to your certificate" with a segmented bar (one segment per module) and time left.
6. Keep everything accessible: WCAG 2.2 AA contrast (all reference colours already pass), 44px minimum targets, visible focus rings, labels on inputs, `aria-current` on nav, `role="status"` on offline banners, reduced motion respected.
7. **Do not change behaviour you weren't asked to change.** If a reference screen shows something the app can't do yet, tell me before building it.

## Build in phases. Stop after each phase, tell me what changed and how to check it, and wait for my OK.

### Phase 1: Foundations
- Apply every change in `TOKENS.md` (colours, category tints, `celebrate`, fonts, radius, shadows).
- Install and self-host the two variable fonts (Bricolage Grotesque for display, Instrument Sans for body), replacing Plus Jakarta Sans. Before you finish, render this test line in both fonts on `/styleguide` and tell me if any character falls back to another font: `Ẹ kú àárọ̀ · Ọmọ ṣé · Ị̀gbò ụ́mụ̀ ṅ · ₦15,000`.
- Update the shared UI components (`Button`, `Card`, `Chip`, `Input`, `Badge`, `ProgressBar`, `EmptyState`, `Skeleton`, `Toast`, `Switch`, `Tabs`, `IconButton`) to match `DesignSystem.dc.html`. Add a segmented progress bar component.
- Update `CourseThumbnail` to tint + icon only.
- Update `/styleguide` to show the new system.

### Phase 2: App shell
- Desktop (≥1024px): dark ink sidebar (236px, `#14162B`, 24px radius) with logo, Home, Explore, My learning, Achievements, **Downloads** (new top-level item; it's a tab today), then Talk to an advisor, Settings and the profile row pinned at the bottom. Active item: indigo pill with white text.
- Tablet (768–1023px): 72px icon-only dark rail (see `TabletLearning.dc.html`).
- Mobile: white bottom nav with labels (Home, Explore, Learning, Awards, Profile); active tab gets a pale indigo pill behind the icon.
- Page background becomes warm paper `#F4F2ED`.
- Focus layout (lesson, quiz) and flow layout (enrolment) hide the main nav, as in the references.

### Phase 3: Key flow screens
Home → Explore → Course details → Enrol (confirm, pay, success) → My learning → Lesson → Quiz → Progress → Course complete → Certificate → Achievements → Downloads → Ask Lumen panel. Desktop and mobile for each; tablet for My learning, Course details and Lesson. See `SCREENS.md`.

### Phase 4: Account and support screens
Landing, Sign up, Log in, Onboarding (2 steps), Profile and settings, Help and advisor.

### Phase 5: States
Every state in the "States" section of `SCREENS.md`. Make sure the `?dev=1` panel can show each one.

### Phase 6: QA
- Walk the key flow at 360, 768 and 1440px and compare each screen against its reference side by side. List any differences you couldn't match and why.
- Grep for hard-coded hex colours and user-facing strings in components.
- Check contrast on every new colour pairing.
- Run Lighthouse (mobile) and report Performance and Accessibility.

## Demo data changes (`src/data/seed.ts`)

The reference screens assume Amina has **3 lessons downloaded** so the Downloads screen and the "Offline Ready" badge have something to show:
- Python Basics: "For and while loops" (audio only, 3.1 MB) and "Week 4 quiz: loops" (0.3 MB)
- CV Writing That Gets Interviews: "Your 3-line summary" (audio only, 2.8 MB)

Add these to the seeded demo state (and to "Reset demo"). Leave everything else in the seed as it is.

## UX changes to implement (beyond the new look)

- **Home:** search is the hero, with popular-search chips under it. "Continue" becomes a slim strip (Home's job is discovery). Remove the decorative shapes in the hero.
- **My learning:** merge the separate "Recommended next step" banner into the main next-step card, so there is only one next step on the screen.
- **Explore:** removable chips for active filters; result count names the search ("3 courses for “data”"); an "Ask Lumen" prompt under the results. On mobile, filters open in a bottom sheet from one "Filters (n)" button.
- **Course details:** a free course says "Free, nothing to pay, ever" and "No payment step" under the button; first lesson can be previewed free; advisor link under the enrol card. Mobile uses a sticky bottom bar for the fee and the Enrol button.
- **Enrol, pay:** show the instalment dates (today, then monthly) before paying; summary shows "Extra charges ₦0"; the button states exactly what's charged today. Mobile uses a sticky bottom bar with "Due today".
- **You're in:** offer "Download week 1 for offline"; keep "I'll start later" as a quiet text link.
- **Lesson:** the audio-only option shows its size in MB; "Next: …" is previewed beside "Mark as complete".
- **Progress:** dedicated next-activity card; deadlines tagged on the lesson itself; the locked certificate says what unlocks it.
- **Ask Lumen:** opens as a 420px side panel on desktop (not an overlay) and full screen on mobile; course replies are cards with View and Enrol; the fallback reply offers a human advisor card.
- **Achievements:** certificate gallery plus a dashed "Next certificate" card; badges show progress (e.g. "4 of 7") when locked.
- **Downloads:** grouped by course, each with size, "Works offline", Open and Remove; shows the offline banner when offline.
