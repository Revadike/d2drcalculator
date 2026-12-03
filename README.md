# Damage Resist Calculator

A lightweight Destiny 2 PvE damage resistance calculator with accurate stacking maths.

- Live site: [revadike.github.io/d2drcalculator](https://revadike.github.io/d2drcalculator/)
- Original spreadsheet: [Destiny 2 Damage Resist Calculator](https://docs.google.com/spreadsheets/d/12MW36h6eL8hmvYe5OcKPjadXVRcJvJuPKFgGOv3-4po/edit) by **Kaio But Stupid**
- Reference data: [Destiny Data Compendium](https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4/edit)

## Features

- **Damage resistance sources:** General, Subclass & Abilities, Armor Mods, Artifact Perks, Armor Sets, Exotic Armor, Exotic Weapons, Origin Traits, Guards & Blocking, Supers and Activity Modifiers.
- **Total damage resistance:** View damage reduction, damage multiplier and effective health, including shields and overshields.
- **Customization:** Adjust resistance, health, bonuses and stack counts within set limits.
- **Stacking:** Apply correct stacking rules to overlapping resistance sources.
- **Navigation:** Find sources using search and filters for category, class and subclass. Each category tab keeps its own search text, which is cleared while another tab is open.
- **Accessibility:** Choose distinct source colours, dark or light themes, keyboard-friendly controls and a responsive layout.
- **Save and share builds:** Keep builds saved automatically and share them through links.

## Running locally

The page uses ES modules, so browsers block it when opened directly from
`file://`, or serve the repository root instead:

```bash
npx serve
```

Open the URL that `serve` prints. Any static file server works.

## How the math works

- **Stacking:** sources never add up. Each active source becomes a
  damage-received multiplier `(1 − DR)` and they multiply, so 50 % + 50 % is
  75 %; total resistance is `1 − ∏(1 − DR)`.
- **Base PvE DR:** every Guardian has a flat 30 % damage resistance against
  combatants. It is always on, so the calculator leaves it off by default and
  every figure here excludes it; enabling the *Base PvE DR* card scales EHP by
  `1 / 0.7 ≈ 1.43`.
- **One element per hit:** only the strongest Arc/Solar/Void/Stasis/Strand chest
  mod counts. Mods of the same element still stack, Concussive, Melee and Sniper
  mods multiply with them, and a chest fits **3 resistance mods**. Emergency
  Reinforcement is a chest mod too, so it uses one of those slots.
- **Two set bonuses:** five armor slots hold one exotic and four set pieces, so a
  build fits **a 4-piece bonus** (which brings its own 2-piece bonus along) or
  **two 2-piece bonuses** — two set bonuses either way, and cards that no longer fit
  are locked. A 4-piece bonus and its own 2-piece share the same four pieces.
- **Supers:** PvE Super resistance is derived from the compendium's PvP figure
  (`1 − (1 − PvP DR) × 0.2`, `0.4` for Golden Gun) instead of the rounded 90 %
  PvE column, so the cards show the real values. Only the Super Ability itself
  is mutually exclusive; Super-granted effects such as Well of Radiance do not
  count as being in a Super.
- **Effective health** is health + shields + overshields, each scaled by the
  damage you actually take:
  - health is 70 HP with an intrinsic 34.1 % resistance against combatants, so
    `70 / 0.659 ≈ 106.2` effective health;
  - shields are 130 plus the Health Stat bonus (up to +20 at 200);
  - overshields add their own pool, with their own resistance applied on top of
    yours. That resistance is excluded from the damage-resistance total because
    it protects only the overshield.
- An empty build totals `≈ 236.2` effective HP, matching the game's ~237 against
  combatants. A source at 100 % resistance reports infinite EHP.

## Project structure

```
index.html                   page shell (ES module entry)
assets/styles.css            themes, layout and components
assets/sources.js            source of truth: data, formulas, state and share codec
assets/app.js                rendering, events, sharing and theme
assets/og-image.png          social preview card (Open Graph / X)
favicon.svg                  dark-theme icon
favicon-light.svg            light-theme icon
.nojekyll                    serve the tree verbatim (no Jekyll)
docs/sheet.json              reference only
docs/sheet.xlsx              reference only
docs/*.md                    reference only notes
scripts/extract-sheet.js     reference extractor (Node.js, no dependencies)
package.json                 module type only
```

### Updating from the reference material

1. Download the spreadsheet and extract it:

   ```bash
   node scripts/extract-sheet.js docs/sheet.xlsx docs/sheet.json
   ```

2. Update `assets/sources.js` by hand. It is the source of truth; `docs/` is
   only reference material.
3. Copy any new icon URL from the reference notes in `docs/`.
4. Reload the site.