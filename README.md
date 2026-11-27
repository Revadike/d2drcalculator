# Damage Resist Calculator

A dependency-free, static Destiny 2 PvE damage resistance calculator. It is a
friendlier version of the community **Destiny 2 Damage Resist Calculator**
spreadsheet with the same stacking maths, plus a few corrections from the
Destiny Data Compendium glossary.

- Live site: <https://revadike.github.io/d2drcalculator/>
- Original spreadsheet: [Destiny 2 Damage Resist Calculator](https://docs.google.com/spreadsheets/d/12MW36h6eL8hmvYe5OcKPjadXVRcJvJuPKFgGOv3-4po/edit) by **Kaio But Stupid**
- Reference data: [Destiny Data Compendium](https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4/edit)

## Features

- **81 PvE damage resist sources**, grouped into 10 categories.
- Live total damage resistance, damage multiplier and effective HP
  (health, shields, Void Overshield and total).
- Stack selectors for every scalable source: mods, Resist x1–x4, Frost Armor
  x1–x7, Sword Guard, Armor Charge sources, Grit, Techeun's Regalia,
  Yearning Echo, Thunderhead and more.
- **Resist providers share one value.** Emergency Reinforcement, Promised 2
  Piece, Swordmaster 4 Piece and Gifted Conviction all grant Resist; the
  highest tier wins and never stacks with the others.
- Interaction rules for **Resist**, **Frost Armor**, **Woven Mail**,
  **Transcendence**, **Spark of Resistance** and **Facet of Protection**, with
  an “Adjusted by …” note on affected cards.
- Unique colours per source, sampled from the original sheet, with a
  theme-aware contrast adjustment so the same hue reads on dark and light.
- Icons and explanations for every source, searchable by name, note or
  category.
- Dark and light themes, keyboard-friendly controls and a responsive layout.
- State is saved in `localStorage` and shared through a compact `?s=…` token
  (usually 3–16 characters).

No build step, no framework and no runtime dependencies: plain HTML, CSS and
JavaScript ES modules.

## Running locally

ES modules need to be served over HTTP:

```bash
python -m http.server 8080
# or: npm run serve
```

Then open <http://localhost:8080/>.

## Tests

```bash
npm test
# or: node --test
```

The suite reads `docs/sheet.json` (reference only) and checks that every source
still matches the sheet's cached values, apart from the documented corrections
below. It also covers Resist providers, merged stack sources, Frost Armor,
Spark/Facet interactions, EHP exclusions, compact share round-trips and random
loadouts.

## How the math works

- Each active source becomes a damage-received multiplier `(1 − DR)`.
- Total damage resistance is `1 − ∏(1 − DR)`; damage received is `∏(1 − DR)`.
- Health EHP is `70 / ∏` over every source **except** the Void Overshield.
- Shield EHP is `130 / ∏`, also excluding Critical Health DR.
- Void Overshield EHP is `40 / ∏`, including the overshield's own 70 % DR.
- Total EHP is the sum of the three pools.
- A source at 100 % damage resistance (including the *Taking Cover* easter egg)
  reports infinite EHP instead of the spreadsheet's `#DIV/0!`.

### Deliberate corrections and deviations

The glossary is the leading source where it disagrees with the sheet:

- **Iron Lord's Vigor is not included.** The glossary states that it grants no
  Damage Resist, contrary to its in-game description.
- **Energy Diffusion Substrate is 10 %**, per the glossary. The sheet still
  says 5 %.
- **Frost Armor scales per stack** with the compendium model
  `stacks × (max − penalty × Resist) / 7`. It is identical to the sheet at 7
  stacks and correct at lower counts. The sheet always allows 7; the site lets
  you pick 1–7 and notes that 6–7 require Whisper of Rime.
- **Resist sources use max-stacks semantics.** A Resist x2 source and a Resist
  x4 source give x4, not x6. Manual Resist stacks are included in the max.
- **ACD/0 Feedback Fence and Exodus Down are one source each**, with an Armor
  Charge selector, instead of six rows.
- **Void Overshield EHP uses 40 HP** for parity with the sheet; the glossary
  says the overshield can reach 45 HP.
- **Smoke Jumper / Ride Together, Die Together** keeps the sheet's three decay
  tiers; its description notes that the buff starts at 60 % and decays.
- **Taking Cover / 100 % DR** shows `∞` EHP rather than an error.

Everything else — values, rounding, the “both Frost Armor and Woven Mail”
branch of Spark of Resistance, and the fact that Void Overshield's DR is
included in the headline total — follows the spreadsheet.

## Project structure

```
index.html                   page shell (ES module entry)
assets/styles.css            themes, layout and components
assets/sources.js            source of truth: data, formulas, state and share codec
assets/app.js                rendering, events, sharing and theme
favicon.svg                  dark-theme icon
favicon-light.svg            light-theme icon
.nojekyll                    serve the tree verbatim (no Jekyll)
docs/glossary.md             reference only
docs/sheet.json              reference only
docs/sheet.xlsx              reference only
scripts/extract_sheet.py     reference extractor
tests/calc.test.js           parity and behaviour tests
package.json                 test/serve scripts only
```

`docs/` is never fetched by the site. It exists so the data can be audited and
regenerated.

### Updating from the reference material

1. Download the spreadsheet and run
   `python scripts/extract_sheet.py docs/sheet.xlsx`.
2. Update `assets/sources.js` by hand. It is the source of truth; `docs/` is
   only reference material.
3. Copy any new icon URL from `docs/glossary.md`.
4. Run `npm test` — the parity tests will report which values drifted.
5. `docs/sheet.json` is read by the tests only, never by the page.

## Deployment

GitHub Pages is configured with **Deploy from a branch**:

1. **Settings → Pages → Build and deployment**
2. **Source: Deploy from a branch**
3. **Branch: `master`, folder: `/ (root)`**
4. Save. Every push to `master` publishes the site.

There is no GitHub Actions workflow and no build step. `.nojekyll` keeps the
published tree byte-for-byte as committed.

## Credits

- Spreadsheet, values and stacking rules: **Kaio But Stupid** —
  [original sheet](https://docs.google.com/spreadsheets/d/12MW36h6eL8hmvYe5OcKPjadXVRcJvJuPKFgGOv3-4po/edit).
- Game data and the quoted explanations: [Destiny Data Compendium](https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4/edit).
- Item icons are served from `bungie.net`.

Unofficial fan tool. Not affiliated with Bungie. Destiny and its assets belong
to Bungie.
