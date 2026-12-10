# Lumen glossary (DRAFT)

> **DRAFT – must be reviewed by a native speaker before submission.**
> Use these terms consistently in `ha.json`, `yo.json` and `ig.json`. Where a borrowed word is
> already common in everyday Nigerian use (e.g. "CV", "data"), prefer it over a coined term.

| English | Hausa | Yorùbá | Igbo | Notes |
|---|---|---|---|---|
| course | kwas (pl. kwasa-kwasai) | kọ́ọ̀sì | kọọsụ | Borrowed forms are the most widely understood. |
| lesson | darasi | ẹ̀kọ́ | ihe ọmụmụ | |
| enrol | yi rajista | forúkọsílẹ̀ | debanye aha | Button labels can use the short verb. |
| module | sashe (pl. sassa) | módù | modulu | One week of a course. |
| certificate | satifiket | ìwé-ẹ̀rí | asambodo | Hausa formal alternative: takardar shaida. |
| progress | ci gaba | ìlọsíwájú | ọganihu | |
| free | kyauta | ọ̀fẹ́ | n'efu | |
| fee | kuɗin kwas | owó kọ́ọ̀sì | ego kọọsụ | |
| instalment | kashi-kashi | ìsanwó díẹ̀díẹ̀ | nkwụnye ụgwọ nke nta nke nta | Describes paying in parts. |
| download | sauke | ìgbàsílẹ̀ | nbudata | Verb forms: sauke / gbà sílẹ̀ / budata. |
| offline | ba tare da intanet ba | láìsí íńtánẹ́ẹ̀tì | na-enweghị ịntanetị | |
| next step | mataki na gaba | ìgbésẹ̀ tó kàn | nzọụkwụ ọzọ | |

## Rules for translators

- Keep every key and every `{{placeholder}}` exactly as in `en.json`.
- Plurals: Hausa uses `_one` and `_other`; Yorùbá and Igbo only need `_other`.
- Language names in the picker are always written in their own language (English, Hausa, Yorùbá, Igbo) and are not translated.
- Translate course titles, summaries, objectives, outlines and written lesson text using the source-matched dictionaries in `content/`. Keep proper names, user reviews, code, pin identifiers and media URLs unchanged. Interface language does not change a video's spoken language.
- Use full diacritics: ẹ ọ ṣ (Yorùbá), ị ọ ụ ṅ (Igbo), ɓ ɗ ƙ (Hausa), and tone marks where they change meaning.

## Content translations

`content/ha.json`, `content/yo.json` and `content/ig.json` are draft display translations of
the bundled catalogue, Arduino written lessons and free Data Analysis lesson notes. They
match canonical source text; newly edited copy without a matching translation falls back
to English. Generated lesson paragraphs use source templates with named placeholders.

Translate a presentation copy only. Never store a translated package over a downloaded
source package, change a course/lesson/quiz ID, reorder quiz answers, translate executable
code, or claim that translated interface text changes a video's audio language. Simulator
part labels are translated when rendered because circuit logic uses their canonical values.

Learner interface keys are covered in all three draft bundles. Administration, developer
tools and the styleguide retain English fallback. Native-speaker review is still required.
