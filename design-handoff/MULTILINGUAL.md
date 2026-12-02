# Multilingual (Concept A): add the feature to the existing app

Goal: the multilingual feature must **exist and be visible** in the app (picker, onboarding step, badges, filter) so the team can demo it and our developer can finish it. English stays the default. This is "Phase 6" from the original build plan; the code already has marked slots for every part.

**To save usage: do NOT open any files in `design-handoff/screens/`.** Use only the files named below. Match the existing look of the app (same components, tokens and spacing).

---

## Part A: for Claude Code (do this now, in one pass, then stop and report)

### 1. Register the languages
- `src/i18n/languages.ts`: `SUPPORTED_LANGUAGES = ['en', 'ha', 'yo', 'ig']`; `LOCALE_TAGS`: `ha: 'ha-NG'`, `yo: 'yo-NG'`, `ig: 'ig-NG'`. Add a `LANGUAGE_NAMES` map, each language written in its own name: `English`, `Hausa`, `Yorùbá`, `Igbo`, plus a short code (`EN`, `HA`, `YO`, `IG`).
- `src/i18n/index.ts`: register `ha`, `yo`, `ig` bundles. Keep `fallbackLng: 'en'` so any key that isn't translated yet shows in English instead of breaking.

### 2. Starter translation files (partial on purpose)
Create `src/locales/ha.json`, `yo.json`, `ig.json`. **Translate only these sections for now:** main navigation, the top bar, the onboarding screens, the Home hero and search, the My learning next-step card, the language picker itself, and the Lite mode label. Everything else falls back to English.
- First line of each file's key set: `"_status": "DRAFT – must be reviewed by a native speaker before submission"`.
- Use correct diacritics (ẹ, ọ, ṣ, ị, ụ, ṅ, tone marks).
- Create `src/locales/GLOSSARY.md` with these terms in all four languages: course, lesson, enrol, module, certificate, progress, free, fee, instalment, download, offline, next step.

### 3. Language step in onboarding
- `src/features/onboarding/steps.config.ts`: prepend `{ id: 'language', Component: LanguageStep }` (the file's comment shows where). Onboarding becomes 3 steps.
- `LanguageStep`: heading "Choose your language" (also shown underneath in the other three languages, small, so a non-English speaker understands it). Four large selectable tiles (radio group), each showing the language in its own name and its code. English is selected by default. Picking one switches the UI language immediately via the settings store (`update({ language })`).

### 4. Language switcher (everywhere)
- **Desktop/tablet top bar:** a pill button next to Lite mode showing a globe icon and the current code ("EN"). Clicking opens a small menu of the four languages (own names, checkmark on the current one).
- **Mobile:** the same switcher as the first row in Profile and settings, plus a globe icon button in the Home header.
- **Profile and settings:** a "Language" row with the current language and a "Change" control (the settings layout already reserves a slot).
- Switching updates `<html lang>` (already wired in `src/i18n/index.ts`) and persists via the settings store.

### 5. Course languages
- Every course already has (or should get) `availableLanguages` in `src/data/courses.ts`. Make sure at least 5 courses list more than English (e.g. Data Analysis: `['en','ha']`, CV Writing: `['en','yo','ig']`, Personal Budgeting: `['en','ha','yo']`, Python: `['en']`, Canva: `['en','ig']`).
- **Course cards and course details:** a small neutral tag, e.g. "EN · HA", with an accessible label "Available in English and Hausa". Not a category colour, not the accent.
- **Explore filters:** `src/features/explore/filters.config.ts` has a Phase 6 comment: add a "Language" group (English, Hausa, Yorùbá, Igbo) in the desktop column and the mobile filter sheet.
- Course text stays in its original language; only the interface is translated.

### 6. Check, then stop
- Switch to each language and confirm: no broken layouts (Hausa/Yoruba run longer: buttons and nav labels must wrap, never truncate), no missing-key text like `home.hero.title`, and the ₦ amounts still format correctly.
- Report what you added, which files changed, and anything you couldn't do. Then stop.

---

## Part B: for the developer (what's left to finish it properly)

1. **Full translations:** translate the rest of `en.json` into `ha.json`, `yo.json` and `ig.json`, keeping every key and interpolation (`{{count}}` etc.) exactly the same.
2. **Native-speaker review:** every non-English file and `GLOSSARY.md` must be checked by a native speaker before the demo. Remove the `_status` line after review.
3. **Ask Lumen in each language:** add `src/assistant/intents/ha.ts`, `yo.ts`, `ig.ts` (same shape as `en.ts`) so the assistant understands questions and replies in the selected language. Suggested-prompt chips come from the locale files.
4. **Lazy-load the extra languages** (`i18n.addResourceBundle`) so English users don't download them; this keeps the low-bandwidth promise.
5. **Font check:** confirm Bricolage Grotesque and Instrument Sans render every Yoruba and Igbo character (no fallback font). If not, swap the body font for one that does.
6. **Test** the key flow (find a course → enrol → lesson → progress → certificate) in all four languages at 360px, 768px and 1440px.
