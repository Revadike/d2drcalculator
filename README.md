# Damage Resist Calculator

A dependency-free, static Destiny 2 PvE damage resistance calculator. It is a
friendlier version of the community **Destiny 2 Damage Resist Calculator**
spreadsheet with the same stacking maths, plus corrections from the Destiny
Data Compendium glossary.

- Live site: <https://revadike.github.io/d2drcalculator/>
- Original spreadsheet: [Destiny 2 Damage Resist Calculator](https://docs.google.com/spreadsheets/d/12MW36h6eL8hmvYe5OcKPjadXVRcJvJuPKFgGOv3-4po/edit) by **Kaio But Stupid**
- Reference data: [Destiny Data Compendium](https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4/edit) and [Owl Sector mechanics](https://owlsector.net/mechanics)

## Features

- **120 entries** grouped into 11 categories, ordered for browsing: General,
  Subclass & Abilities, Armor Mods, Artifact Perks, Armor Sets, Exotic Armor,
  Exotic Weapons, Origin Traits, Guards & Blocking, Supers and Activity
  modifiers. **Supers** lists every Super Ability that has a published PvE
  damage resistance, grouped by element (Arc, Solar, Void, Stasis, Strand).
- Live total damage resistance, damage multiplier and effective HP
  (health, shields, Void Overshield and total).
- Stack selectors for every scalable source: mods, Resist x1–x4, Frost Armor
  x1–x7, Sword Guard, Armor Charge sources and Thunderhead.
- **Number fields with Max buttons** for Health Stat, Grit, Techeun's Regalia
  and Yearning Echo; each enforces its own maximum. Health Stat starts at 0 and
  accepts 0–200; anything up to 100 simply keeps the base 130 shields.
- **Resist providers share one value.** Emergency Reinforcement, Promised 2
  Piece, Swordmaster 4 Piece, Gifted Conviction, Armorsmith, Sustained Fire,
  Heavy Ordnance, Rapid Repair, Shoot to Scoot, So Very Thin, Unfaltering
  Focus and Glorious Charge all grant Resist; the highest tier wins and never
  stacks with the others.
- **Super rule.** Resistance keeps working inside a Super Ability. Woven Mail
  is the one known exception because casting a Super removes it, and Frost
  Armor runs at its reduced 30 % super cap.
- Interaction rules for **Resist**, **Frost Armor**, **Woven Mail**,
  **Transcendence**, **Spark of Resistance** and **Facet of Protection**, with
  an “Adjusted by …” note on affected cards.
- **Activity modifiers**, including raid mods: Dreambane, Resistant Tether,
  Taken Barrier and Old Gods' Boon.
- Unique colours per source, sampled from the original sheet, with a
  theme-aware contrast adjustment so the same hue reads on dark and light.
- Icons and explanations for every source, searchable by name, note or
  category.
- An **Active** filter next to *All* that lists only the sources currently
  selected, so a finished loadout can be reviewed at a glance.
- Dark and light themes, keyboard-friendly controls and a responsive layout.
- State is saved in `localStorage` and shared through a compact `?s=…` token.

No build step, no framework and no runtime dependencies: plain HTML, CSS and
JavaScript ES modules.

## Running locally

The page uses ES modules, so browsers block it when opened directly from
`file://`. Serve the repository root instead:

```bash
npx serve
```

Open the URL that `serve` prints. Any static file server works.

## How the math works

- Each active source becomes a damage-received multiplier `(1 − DR)`.
- Total damage resistance is `1 − ∏(1 − DR)`; damage received is `∏(1 − DR)`.
- **Health** is 70 raw HP with a built-in **34.5 % damage resist against
  combatants**. Health EHP is `70 / (0.655 × ∏)` over every active source
  except the Void Overshield: `70 / 0.655 = 106.9` effective health. The 106.9
  is effective HP; raw health stays 70.
- **Shields** come from the Health Stat selector: anything up to 100 = 130
  shield HP, then 110 = 134, 120 = 137.3, 130 = 140.1, 140 = 142.4,
  150 = 144.2, 160 = 145.8, 170 = 147, 180 = 148.1, 190 = 149.1, 200 = 150.
  Shield EHP is `shieldHP / ∏` over every active source except the Void
  Overshield.
- Void Overshield EHP is `40 / ∏`, including the overshield's own 70 % DR.
- Total EHP is the sum of the three pools. With no sources active and the
  default ≤100 Health stat it is `70 / 0.655 + 130 ≈ 236.9`, matching the game's
  ~237 effective HP against combatants.
- A source at 100 % damage resistance reports infinite EHP instead of the
  spreadsheet's `#DIV/0!`.

The 70 HP / 34.5 % / 130–150 shield values match [Owl Sector's mechanics
reference](https://owlsector.net/mechanics), which states that players have 70
health with 34.5 % damage resistance against combatants and 130 shields,
totalling ~237 effective HP.

The fitted Techeun's Regalia and Yearning Echo curves are evaluated in
normalised/Horner form (or exact integer-rational form) so no tiny coefficients
or avoidable cancellation are involved.

### Deliberate corrections and deviations

The glossary and in-game values are leading where they disagree with the sheet:

- **Health has its built-in 34.5 % DR.** The “Critical Health” state still
  exists in game, but the sheet's “Critical Health” row is the intrinsic
  resistance on the 70 HP health pool, not a separate buff. It is always
  applied to health EHP (`70 / 0.655 = 106.9`). Keeping it as a toggle either
  undercounted health when off or added health-only DR to the headline when
  on. The default total is therefore ~237, not 200.
- **Health Stat controls shield HP**, using the table above instead of a fixed
  130 shields.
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
- **Activity modifiers and raid mods are included** (Dreambane, Resistant
  Tether, Taken Barrier, Old Gods' Boon), and the sheet's *Taking Cover*
  easter-egg row is removed.
- **Supers are their own category.** The sheet's single “Roaming / Instant
  Super” row is replaced by the individual Supers with their published PvE
  values, and only one Super can be selected at a time.
- **Resistance in a Super Ability.** Most resistance keeps working, so only
  Woven Mail (removed on cast) and Frost Armor (30 % super cap) change. Flow
  State drops to 10 % in a Super, as the glossary states.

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
scripts/extract-sheet.js     reference extractor (Node.js, no dependencies)
package.json                 module type only
```

`docs/` is never fetched by the site. It exists so the data can be audited and
regenerated.

### Updating from the reference material

1. Download the spreadsheet and extract it:

   ```bash
   node scripts/extract-sheet.js docs/sheet.xlsx docs/sheet.json
   ```

2. Update `assets/sources.js` by hand. It is the source of truth; `docs/` is
   only reference material.
3. Copy any new icon URL from `docs/glossary.md`.
4. Reload the site. There is no test suite or build step.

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