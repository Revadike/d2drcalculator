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
- **Navigation:** Find sources using search, category filters, icons and descriptions.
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

- Each active source becomes a damage-received multiplier `(1 − DR)`.
- Total damage resistance is `1 − ∏(1 − DR)`; damage received is `∏(1 − DR)`.
- **Base PvE DR:** every Guardian has a flat 30 % damage resistance against
  combatants. It is always on, so the calculator leaves it off by default and
  every figure here excludes it; enabling the *Base PvE DR* card scales EHP by
  `1 / 0.7 ≈ 1.43`.
- **Elemental chest mods:** a hit only ever has one element,
  so only the strongest Arc/Solar/Void/Stasis/Strand mod counts. Mods of the same
  element still stack, and Concussive, Melee and Sniper mods multiply with the
  elemental one. A chest holds **3 resistance mods**, so the calculator locks
  the remaining mods once 3 stacks are equipped.
- **Armor sets:** the **5 armor pieces** a build wears are shared the same way,
  so a build fits **one 4-piece set** (leaving a single spare piece) or **two
  different 2-piece sets**, never a third set. Rows of the same set describe one
  set of armor, so a 4-piece bonus still pairs with that set's 2-piece bonus and
  costs 4 pieces, not 6. The calculator locks the set cards that no longer fit.
- **Supers:** Guardians in a Super already take 20 % of incoming PvE damage
  (40 % for Golden Gun), and that scalar stacks on top of the PvP Super
  resistance: `PvE DR = 1 − (1 − PvP DR) × 0.2` (0.4 for Golden Gun). Each card
  derives its value from the Destiny Data Compendium's bracketed PvP figure
  rather than its rounded 90 % PvE column, so the real spread survives: 85 %
  Thundercrash, 89 % Silkstrike, 89.8 % Blade Barrage, 91.6 % Fists of Havoc,
  60 % Golden Gun. Knock 'Em Down adds its own 15 % source, so Deadshot Golden
  Gun reaches 66 % (`1 − 0.4 × 0.85`). Only the active Super Ability is mutually
  exclusive; Well of Radiance, Armor of Light and the Song of Flame ally buff
  are Super-granted effects, so they do not count as being in a Super and do not
  disable Woven Mail, Spark of Resistance or Facet of Protection.
- **Frost Armor in a Super:** the 7-stack maximum drops from 50 % to 30 % and
  loses 2.5 % per Resist stack (30 / 27.5 / 25 / 22.5 / 20 %). Each stack is 1/7
  of that maximum.
- **Health** is 70 raw HP with a built-in **34.5 % damage resist against
  combatants**. Health EHP is `70 / (0.655 × ∏)` over every active source
  except overshield-only resistance: `70 / 0.655 = 106.9` effective health. The
  106.9 is effective HP; raw health stays 70.
- **Shields** are the 130 base every Guardian has plus the Health Stat bonus:
  nothing up to 100, then 110 = +4, 120 = +7.3, 130 = +10.1, 140 = +12.4,
  150 = +14.2, 160 = +15.8, 170 = +17, 180 = +18.1, 190 = +19.1, 200 = +20
  (a 150 total). Shield EHP is `shieldHP / ∏` over every active source except
  overshield-only resistance.
- **Overshields** each add their own pool, drained oldest first in game (first
  in, first out). An overshield's EHP is `HP / ((1 − own DR) × ∏)`, where `∏` is
  your damage-received multiplier. The Void Overshield's 45 HP at 70 % DR is
  `45 / 0.3 = 150` effective HP; Heir Apparent's 80 HP Arc Shield is 320 with
  Legion's Bulwark. Overshield resistance is excluded from the damage resistance
  total because it protects only the overshield. Healing Rift's 15 HP overshield
  is prevented by a Void Overshield, and Eternal Warrior's 75 HP overshield needs
  Fists of Havoc. The Class Stat selector adds 0.4 overshield HP per point above
  100 (40 HP at 200) with 25 % resist on its own HP; it counts as up whenever the
  stat is above 100.
- Total EHP is the sum of the three pools. With no sources active and the
  default ≤100 Health stat it is `70 / 0.655 + 130 ≈ 236.9`, matching the game's
  ~237 effective HP against combatants.
- A source at 100 % damage resistance reports infinite EHP instead of the
  spreadsheet's `#DIV/0!`.

The 70 HP / 34.5 % / 130–150 shield values are the Destiny Data Compendium's
figures: 70 health with 34.5 % damage resistance against combatants and 130
shields, totalling ~237 effective HP.

The fitted Techeun's Regalia and Yearning Echo curves are evaluated in
normalised/Horner form (or exact integer-rational form) so no tiny coefficients
or avoidable cancellation are involved.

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