# Destiny 2 Damage Resist Calculator

A user-friendly, static web version of the community **Destiny 2 Damage Resist
Calculator** spreadsheet, with the same values, stack formulas and interaction
rules.

- Live site: <https://revadike.github.io/d2drcalculator/>
- Original spreadsheet: [Destiny 2 Damage Resist Calculator](https://docs.google.com/spreadsheets/d/12MW36h6eL8hmvYe5OcKPjadXVRcJvJuPKFgGOv3-4po/edit) by **Kaio But Stupid**
- Data source: [Destiny Data Compendium](https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4/edit)

## Features

- All **89** PvE damage resist sources from the sheet, grouped into 11 categories.
- Live total damage resistance, damage multiplier and effective HP
  (health, shields, Void Overshield and total).
- Every stackable source keeps the sheet's stack dropdown (Concussive Dampener,
  elemental mods, Resist x1–x4, Frost Armor x1–x7, Sword Guard stat, Grit,
  Techeun's Regalia, Yearning Echo, Thunderhead, …).
- The sheet's interaction rules for **Resist stacks**, **Frost Armor**,
  **Woven Mail**, **Transcendence**, **Spark of Resistance** and
  **Facet of Protection**, with an "Adjusted by …" note on affected cards.
- Whisper of Rime toggle (Frost Armor caps at x5 without it, x7 with it).
- Icons and short explanations for each source, searchable by name, note or
  category.
- Dark and light themes, keyboard-friendly controls, responsive layout.
- State is saved in `localStorage` and can be shared with a `?s=…` link.

No build step, no framework, no runtime dependencies: plain HTML, CSS and
JavaScript.

## Running locally

```bash
python -m http.server 8080
# or: npm run serve
```

Then open <http://localhost:8080/>. Opening `index.html` directly from disk also
works because the scripts are classic scripts (no ES modules).

## Tests

The test suite compares the site's math with the values cached in
`data/source.json`:

```bash
npm test
# or: node --test tests/calc.test.cjs
```

It checks that every row 9–97 of the sheet is represented, that every flat and
formula value matches the sheet's cached `B` column, that the interaction cases
(Resist, Spark, Facet, Frost Armor, Sword Guard) behave as specified, that EHP
uses the sheet's inclusion rules, that 100 % sources produce infinite EHP
without `NaN`, and it fuzzes random loadouts.

## How the math works

- Each active source becomes a damage-received multiplier `(1 − DR)`.
- Total damage resistance is `1 − ∏(1 − DR)`; damage received is `∏(1 − DR)`.
- Health EHP is `70 / ∏` over every source **except** the Void Overshield.
- Shield EHP is `130 / ∏`, also excluding Critical Health DR.
- Void Overshield EHP is `40 / ∏` including the overshield's own 70 % DR.
- Total EHP is the sum of the three pools.
- A source at 100 % damage resistance (including the *Taking Cover* easter egg)
  reports infinite EHP instead of the spreadsheet's `#DIV/0!`.

### Where this intentionally differs from the sheet

- **Frost Armor** uses the Compendium's per-stack model
  (`stacks × (max − penalty × Resist) / 7`) instead of the sheet's
  `7.14 × stacks − 8 × Resist`. Both are identical at 7 stacks; the per-stack
  version is correct at lower stack counts and cannot go negative.
- **Whisper of Rime** is modelled explicitly (x5 vs x7 cap). The sheet always
  allows x7.
- **Taking Cover / 100 % DR** shows `∞` EHP rather than an error.

Everything else — values, rounding, the "hit both Frost Armor and Woven Mail"
branch of Spark of Resistance, and the fact that Void Overshield's DR is
included in the headline total — follows the spreadsheet.

## Project structure

```
index.html                 page shell
assets/styles.css          theme + components
assets/sources.js          categories, all sources, formulas, calculation engine
assets/app.js              rendering, state, sharing, theme
favicon.svg
tests/calc.test.cjs        parity tests against data/source.json
scripts/extract_sheet.py   exports every cell/formula from the .xlsx to JSON
data/source.xlsx           spreadsheet export (provenance)
data/source.json           extracted cells, formulas and tables
data/glossary.md           reference text + icons used in the info dialogs
.github/workflows/pages.yml
```

### Updating from the spreadsheet

1. Re-export/download the sheet and run
   `python scripts/extract_sheet.py data/source.xlsx`.
2. Update `assets/sources.js` (each entry has the sheet `row` it came from).
3. `npm test` will tell you which values drifted.
4. Icon URLs for new sources can be copied from `data/glossary.md`.

## Deployment

The workflow in `.github/workflows/pages.yml` publishes `index.html`,
`favicon.svg`, `.nojekyll` and `assets/` to GitHub Pages on every push to
`master`/`main`.

One-time setup: **Settings → Pages → Build and deployment → Source:
GitHub Actions**. Alternatively choose **Deploy from a branch** and point it at
`master` / `/ (root)` (the site works from the repository root as-is).

## Credits

- Spreadsheet, values and stacking rules: **Kaio But Stupid** —
  [original sheet](https://docs.google.com/spreadsheets/d/12MW36h6eL8hmvYe5OcKPjadXVRcJvJuPKFgGOv3-4po/edit).
- Game data and the quoted explanations: [Destiny Data Compendium](https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4/edit).
- Item icons are served from `bungie.net`.

Unofficial fan tool. Not affiliated with Bungie. Destiny and its assets belong
to Bungie.
