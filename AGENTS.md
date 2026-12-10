# AGENTS.md

Guidance for coding agents working on this repository. This is the repository's only agent
instruction file — keep it current instead of adding a duplicate under `.github/` or
elsewhere.

Commit subjects are terse but their bodies document why a rule exists (why Supers derive
from the compendium's PvP column, why only the strongest elemental mod counts, why the
test suite and CI were removed). Read `git log` before changing modelled behaviour.

## What this is

A static, dependency-free Destiny 2 PvE damage-resistance calculator
(<https://revadike.github.io/d2drcalculator/>). It mirrors the community "Destiny 2
Damage Resist Calculator" spreadsheet and corrects its numbers against the Destiny Data
Compendium. There is no framework, bundler, package dependency, or runtime build step:
`index.html` loads `assets/app.js` as an ES module, which imports `assets/sources.js`.

## Commands

| Task                        | Command                                                         |
| --------------------------- | --------------------------------------------------------------- |
| Serve locally               | `npx serve` from the repo root (any static server works)        |
| Extract the reference sheet | `node scripts/extract-sheet.js docs/sheet.xlsx docs/sheet.json` |
| Syntax check                | `node --check assets/sources.js` (and `assets/app.js`)          |
| DDC changelog               | `node scripts/ddc-changes.mjs` (see [DDC update workflow](#ddc-update-workflow)) |

- `file://` does not work: ES modules are blocked by the browser.
- There is no `npm install` step, no test suite, no build, and no lint config.
  `package.json` exists only to set `"type": "module"` for the Node scripts. The earlier
  test suite and Pages workflow were removed on purpose (`18208c7`, `087901b`); do not
  reintroduce a framework or CI unless the task asks for it.
- `assets/sources.js` has no DOM or browser dependencies, so it can be imported and
  exercised in Node. Use that instead of a test runner:

```bash
# Whole-model smoke test: "145 sources | DR 0 | EHP 236.2"
node -e "import('./assets/sources.js').then(m=>{const r=m.compute(m.defaults());console.log(m.SOURCES.length,'sources | DR',r.totalDR,'| EHP',r.ehp.total.toFixed(1))})"

# One source's value at one setting: 0.35714285714285715
node -e "import('./assets/sources.js').then(m=>console.log(m.valueAt(m.SOURCE_BY_ID['frost-armor'],{...m.defaults(),'frost-armor':5})))"

# Share-codec round trip: "d20 true 0.45" (Woven Mail alone grants 45% DR)
node -e "import('./assets/sources.js').then(m=>{const s=m.defaults();s['woven-mail']=true;const t=m.encodeShare(s);const b=m.decodeShare(t);console.log(t,b['woven-mail'],m.compute(b).totalDR.toFixed(2))})"

# Source well-formedness: "ok 145" (id, code, colour, icon|glyph, category, valid stacks)
node -e "import('./assets/sources.js').then(m=>{const bad=m.SOURCES.filter(s=>!(s.id&&s.code&&s.color?.startsWith('#')&&(s.icon||s.glyph)&&m.CATEGORIES.some(c=>c.id===s.cat)&&(s.kind!=='stacks'||s.stacks.input||s.stacks.options?.includes(s.stacks.initial))));console.log(bad.length?'BAD '+bad.map(s=>s.id):'ok '+m.SOURCES.length)})"

# Class/subclass facet tags: "ok 145" (omitted tags mean any)
node -e "import('./assets/sources.js').then(m=>{const bad=[]; for(const s of m.SOURCES){const c=m.CATEGORIES.find(c=>c.id===s.cat); if(!c.facets) continue; for(const k of s.classes??[]) if(!m.CLASSES.some(x=>x.id===k)) bad.push(s.id+':'+k); for(const e of m.subclassesFor(s)??[]) if(!m.SUBCLASSES.some(x=>x.id===e)) bad.push(s.id+':'+e);} console.log(bad.length?'BAD '+bad.join(', '):'ok '+m.SOURCES.length)})"
```

`assets/app.js` only runs in a browser: verify UI changes against `npx serve`. The checks
that catch real regressions: equip 3 chest mods and confirm the fourth refuses with
`All 3 resistance mods are equipped` (Emergency Reinforcement counts as one); enable a
Super together with Woven Mail and Spark of Resistance and confirm the `Removed by` /
`Disabled by` chips; enable two 2-piece set bonuses from different sets and confirm a
third set card reads `2 set bonuses equipped` and toasts `Two set bonuses are already
equipped` (a 4-piece set on its own is two bonuses); try search and the Active chip
(groups auto-expand, and a source switched off stays listed until the chip is clicked
again; search is owned by the active tab, so another chip clears the box and coming back
restores that tab's query); set Titan in Supers and confirm the Subclass & Abilities and
Exotic Armor rows follow, the X clears all three, and Active hides the rows; pick Prismatic
and confirm the overlapping abilities/supers remain and the Prismatic tooltip explains the
overlap; pick
Hunter + Solar and confirm the Subclass group stays visible with its empty message; load a
share link and confirm it opens on the Active chip; open a Details dialog; toggle the theme
and reload to confirm the build and theme survive. A clean load logs nothing to the console.
Do this in both themes and at a narrow viewport.

Deployment: GitHub Pages publishes `master` verbatim from the repository root (legacy
build, `.nojekyll`). There is no CI, so a push is a release.

## DDC update workflow

The Destiny Data Compendium is the authoritative source. `AndrisBorbas/d2-knowledge`
mirrors its data commits, but the live sheet can be ahead of the repository, so both
are checked. The sync point is recorded in `docs/ddc-sync.json`.

1. **Pull the latest d2-knowledge data.** From the repo root:

   ```bash
   node scripts/ddc-changes.mjs
   ```

   The script clones/fetches `d2-knowledge` in the OS temp directory and prints every
   changed sheet row, compendium entry, Clarity entry and weapon-perk between the
   recorded commit and `origin/main`. Use `--tabs "Weapon Perks,Armor Perks"` to
   narrow the output and `--since <ref>` to diff an explicit commit.

2. **Read the before/after list.** Rows are paired and shown as `-`/`+` fragments.
   Map each changed row to a source in `assets/sources.js`; only damage-resistance,
   Resist-tier and overshield values belong here. Ignore ability, melee, Super,
   ammo, stat and movement text, and any row marked `OLD`.

3. **Check the live DDC.** The live sheet can contain rows the data repository has not
   captured yet (Adaptive Munitions was rewritten in the sheet before its data
   commit). Run:

   ```bash
   node scripts/ddc-changes.mjs --live "Weapon Perks"
   # or --live all; Exotic Weapons is excluded from d2-knowledge, so read its tab directly
   ```

   The live check reads the sheet through the gviz endpoint in small row chunks
   because the whole-tab response truncates around 50 KB. The live cell is the final
   word when it disagrees with the repository.

4. **Update the site where needed.** Edit the source object and its `info`/`detail`
   copy, then run the checks above. When the values are current, record the new
   d2-knowledge commit:

   ```bash
   node scripts/ddc-changes.mjs --update
   ```

   Commit `docs/ddc-sync.json` together with the source change.

The live sheet is
<https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4>.
`scripts/ddc-changes.mjs` knows the `gid` of every active tab, including
`Exotic Weapons`.

## Architecture

Three files carry the product; everything else is reference material or decoration.

- `index.html` — static shell. All ids, ARIA labels, hint tooltips, Open Graph/Twitter
  tags and JSON-LD live here. A few boot-time placeholders (source count, the four EHP
  cards) are overwritten by `app.js`; the default EHP values must stay correct for the
  no-selection state (`236.2`).
- `assets/sources.js` — the source of truth: category and source data, DR formulas,
  state helpers, the EHP model, and the share codec. Pure module, imports nothing.
- `assets/app.js` — every DOM/UX concern: glyphs, theme, rendering, events, persistence,
  URL sync, toasts, dialog. Imports only from `sources.js`.
- `assets/styles.css` — CSS custom properties for dark (`:root`) and light
  (`html[data-theme='light']`). Per-card accents are injected as `--cat-dark`/`--cat-light`
  by `accentFor()`, derived from each source's sheet colour.
- `docs/` — reference only (`sheet.xlsx`, the generated `sheet.json`, a ~700 KB Owl
  Sector `glossary.md`). The site never reads it; editing it changes nothing.
- `scripts/extract-sheet.js` — dependency-free xlsx extractor (manual ZIP + SpreadsheetML
  parsing, shared-formula translation). Not used at runtime.

Data flow: `state` object → `compute(state)` → `{ rows, values, activeCount,
superActive, totalDR, multiplier, ehp }` → `renderResults()` plus per-card patches.
The DOM is built once from HTML templates and cached in `refs`/`groupRefs`; `updateAll()`
only toggles classes and updates text. Do not reintroduce full re-renders.

## Source data model

Each `SOURCES` entry is a plain object:

- `id` — kebab-case, permanent (DOM ids, storage keys, state keys).
- `code` — permanent 2–4 character share-link code. Never change or reuse one; missing or
  duplicate codes log a console warning at module load.
- `cat` — must exist in `CATEGORIES`. Group order, chips and blurbs come from
  `CATEGORIES`, not from where the entry sits in the array.
- `name`, `note` (card subtitle), `info` (dialog body, PvE-only), `detail` (extra nuance).
- `icon` (Bungie CDN URL via `icon()`) or `glyph` (must exist in `GLYPHS` in `app.js`;
  falls back to the shield glyph), `color` from palette `C`, optional `element`.
- `classes` / `subclasses`: added by the `AVAILABILITY` table after `SOURCE_BY_ID`, not
  written inline. Omitted `classes` means every class; omitted `subclasses` means the
  source's native `element` (or every subclass when it has none); explicit `null` means
  any. `CATEGORIES[].facets` decides which groups expose the filter rows
  (`['class']` for Exotic Armor, `['class', 'element']` for Subclass & Abilities and
  Supers). `CLASSES`, `SUBCLASSES` and `SUBCLASS_NAMES` live next to `CATEGORIES`.
- `kind` — `toggle`, `stacks` or `stat`:
  - `stacks: { options | input, initial, unit?, labels?, zeroActive? }` — an `input`
    without `max` accepts any count (Stunning Emotes) and renders no Max button.
  - `stat: { initial, options?, labels?, bonus?, input }`
- `dr(state, count)` → damage-resistance fraction (0.25, not 25). Use `flat(x)` for
  constants; return 0 when the state disables the effect.
- `overshield` (number or `(state, n) => hp`) plus `shieldOnly: true` when that DR
  protects only the overshield pool.
- Relations and flags: `affectedBy` (which sources adjust it), `requires` (id that must be
  active), `blockedBy` (ids that suppress it), `sync` (another row of the same buff that
  shares state), `appliesTo` (which overshield a `shieldOnly` row boosts),
  `disabledInSuper` (the chip names the Super; it also stops a `resistGrant` from
  applying, while a `dr` source must return 0 itself), `resistGrant` (Resist tier it
  grants), `chestMod` (a toggle that still takes a chest mod slot), `armorSet` +
  `setPieces`, `super: false` for cards in the Supers category that are not a Super
  Ability, and `worksInSuper` (descriptive only — nothing reads it, so the `dr` function
  must return the in-Super value itself, as Frost Armor and Flow State do).

Adding a source means: pick a unique `id` and `code`, place it under the matching
`/* Section */` comment, add `color`/`icon`, and give it `dr`, `overshield` or
`resistGrant`. If it lands in one of the three facet groups, add it to `AVAILABILITY`
when it is class- or subclass-specific; otherwise it is neutral. List every Prismatic
overlap explicitly (Thunderclap, Consecration, Unbreakable, Winter's Shroud, Healing Rift,
Amplified, Speed Booster, Void Overshield, Frost Armor, Woven Mail and the five Prismatic
Supers per class). Counts in the UI are computed; nothing else needs updating.

Well-formedness (the checks the removed test suite enforced, also covered by the command
above): unique `id`, unique `code`, `cat` in `CATEGORIES`, `color` starting with `#`, an
`icon` or `glyph`, and for `stacks` either an `input` or `options` containing `initial`.
Prefer a Bungie manifest icon only when the item exists in the manifest; otherwise keep a
glyph rather than borrowing an unrelated icon.

## Math invariants

These rules are the product. The footer copy in `index.html`, the card `info`/`detail`
strings and the EHP hint `aria-label`s are their user-facing restatement.

- Damage received is `∏ (1 − DR)` and total DR is `1 − ∏ (1 − DR)`, so 50% + 50% is 75%.
  Sources become fractions and are multiplied, never added; `productOf()` owns this.
- Elemental chest mods (`cat: 'mods'` with `element`) never add up: one hit has one element,
  so only the strongest applies. Mods of the same element are a single source and still
  stack; splash, melee and sniper mods describe other properties and keep multiplying.
- Health is `70 / (0.659 × ∏)`: 70 raw HP carries an intrinsic 34.1% DR against combatants,
  giving 106.2 effective health on an empty build. That 34.1% is part of the pool, not a
  card. Shields are `(130 + Health Stat bonus) / ∏`, the bonus ranging from 0 at ≤100 to
  +20 at 200. Total EHP is health + shields + overshields, so the default state is
  `70/0.659 + 130 ≈ 236.2`.
- Overshields add `HP / (own DR × ∏)`, where `own DR` comes from the shield row plus any
  `shieldOnly` row whose `appliesTo` names it (Legion's Bulwark → Heir Apparent). Overshield
  DR never enters the player total; a Void Overshield is 45 HP at 70% DR = 150 effective HP
  and leaves your damage resistance unchanged.
- Base PvE DR (30%) is a normal card, off by default because every build has it; enabling it
  scales EHP by `1/0.7 ≈ 1.43`.
- Resist never stacks: `effectiveResist()` takes the maximum of provider grants and the
  manual tier. Frost Armor, Spark of Resistance and Facet of Protection read that value
  instead of acting as another multiplier.
- Frost Armor grants 1/7 of its current maximum per stack. The maximum is `50 − 8 × Resist`,
  drops to `30 − 2 × Resist` while Woven Mail is active, and inside a Super Ability it is
  `30 − 2.5 × Resist` (30 / 27.5 / 25 / 22.5 / 20 at Resist x0–x4).
- Supers use `superDR(name, element, pvp, scalar = 0.2)`, i.e. `1 − (1 − PvP DR) × 0.2`
  (0.4 for Golden Gun), which is why Thundercrash is 85% rather than the sheet's rounded
  90%. Derive from the compendium's bracketed PvP figure; never hardcode the PvE column.
- Fitted curves are evaluated in normalised/Horner or exact integer-rational form
  (`techeunDr`, `yearningEchoDr`). Keep tiny coefficients and cancellation out of the code.
- For any state, `compute()` must keep `totalDR` inside [0, 1] and every EHP value
  non-negative and never `NaN`; a source at 100% resistance yields `Infinity` (shown as `∞`).

Changing a rule therefore means updating its `info`/`detail` strings, the `index.html`
footer or hint copy, and the maths in `sources.js` together.

## State, sharing and limits

- `state` is a flat object keyed by `stateKey(source)` (the `id`, or the `sync` target).
  `defaults()` builds it, `sanitizeState()` clamps anything loaded from storage or a link.
- `app.js` keeps a separate `memory` of the last stack count per card, so toggling a card
  off and on restores the previous selection, and an inactive card still displays the value
  it would contribute. Its `note`/value is the remembered count, not zero.
- Limits enforced in both UI and `sanitizeState`: 3 chest resistance mods (`MOD_CAP`;
  Emergency Reinforcement is a `chestMod` toggle and uses one of them), and
  5 armor pieces shared by set bonuses (`SET_PIECES`; a set always costs its highest active
  tier, so one 4-piece or two 2-piece bonuses fit, reported as
  `setBonusesEquipped`). Only one Super Ability at a time.
- `sanitizeState` iterates `SOURCES` in array order and keeps the sets sorted by
  `setPieces` descending, so array order decides which entries survive an over-full
  legacy link.
- Persistence: `localStorage` key `d2dr:state:v2`, mirror URL parameter `?s=` (250 ms
  debounce), theme key `d2dr:theme:v1`.
- Share payload is base64url of newline-separated `code[,value]` rows with defaults
  omitted, which is why a single toggle is a token like `d20`. Unknown codes are ignored,
  and a decode is always passed through `sanitizeState()`.
- Encode only real state, never derived state. Resist is active whenever a source grants it,
  so its row stores the manual tier alone; encoding it as "on" with 0 stacks produced an
  invalid token (`cfdba47`).

## Conventions

- All DR values inside `sources.js` are fractions; comments keep the sheet's percent
  formulas next to the helpers.
- Descriptions are PvE-only and say "combatants" rather than "enemies", and "splash"
  rather than "AoE". `note` is a short subtitle and must not repeat stack maxima the
  control already shows.
- Super cards take their `note` and `info` from `superDR()` so the displayed percentage and
  the maths cannot drift apart; do not hand-write those strings.
- Interaction state is communicated only by the card chip (`Granted by`, `Overridden by`,
  `Removed by`, `Disabled by`, `Adjusted by`, `Prevented by`, `Requires`, `Superseded by`,
  mod and set limits) and by a toast when an action is refused. A rule change must update
  those strings, because nothing else surfaces the interaction.
- Theme toggling swaps `favicon.svg`/`favicon-light.svg`, updates the `theme-color` meta,
  and persists to `d2dr:theme:v1`; the first visit follows `prefers-color-scheme`.
- The Active chip and the per-group `active/visible` counters ignore `stat` cards (always
  applied, never "active"), while the Active counter still counts every toggled row, so a
  `sync` pair counts twice.
- Class/subclass filters live inside the Subclass & Abilities, Exotic Armor and Supers
  groups, not in the toolbar. The rows are icon-only (class crests and subclass icons) with
  `title`/`aria-label` tooltips and a round X clear button; the class and subclass selection
  is shared across all three rows. Single-select; click a selected icon to clear it. They
  are view state only: not persisted and not encoded in `?s=`.
- `filter.q` is view state that belongs to the active category chip; `tabQueries` keeps one
  query per chip so `switchTab()` clears the search box on a tab change and restores the
  query when returning. Neither is persisted or encoded in `?s=`.
- The Active chip hides and ignores those rows. Outside Active, an active source that does
  not match the facets stays visible so the EHP total never hides a contributor; the group
  counter then reads `active/visible`, and the category chips count what their group would
  show. A group filtered to zero (Hunter + Solar in Subclass & Abilities) stays visible with
  its filter row and an empty message so it can be cleared.
- Prismatic overlap is data, never inferred from `element`. Team auras (Well of Radiance,
  Song of Flame allies, Armor of Light) are neutral and remain visible under every
  class/subclass filter; The Stag and Precious Scars stay tagged by their wearer class.
- The Active filter is sticky: a card switched off while it is engaged stays listed
  (dimmed, counting as inactive) until the Active chip is clicked again, another chip is
  picked, or the page reloads. That lets a shared build be edited in place. A URL that
  carries a build (`?s=`) therefore opens with the Active filter selected; the bare URL
  still opens on All.
- Health Stat and Class Stat are `stat` sources: free-form numeric input, and the button
  reads "Clear" (reset to 0) once the value is non-zero. Health Stat adds shield HP above the
  130 base; Class Stat grants an overshield at 0.4 HP per point above 100 with 25% DR on its
  own HP. Other numeric stack fields snap to their `input.step` and the button caps at the
  maximum; an `input` without `max` omits the button and stays unbounded.
- Every interpolated string written into HTML goes through `esc()`.
- Formatting helpers: `fmtPct` (2 decimals) for source values, `fmtTotalPct` (1 decimal)
  for the gauge, `fmtEhp` (∞ for infinite).
- Use plain `/* Section */` headings; decorative comment banners were removed on purpose.
  Comment only non-obvious math or behaviour.
- New colours belong in palette `C`; do not hardcode hex values in `app.js`.
- Accessibility is a requirement, not a nicety: `aria-pressed` on toggles, labelled
  controls, keyboard-operable cards, and the hover/focus hint tooltips.
- Commit directly to `master` with an imperative sentence subject; longer bodies explain
  the design choice behind the change. Pushing publishes the site.

## Traps

- Do not change an existing `id` or `code`: old share links and saved states depend on them.
- `docs/sheet.json` is generated output and `docs/glossary.md` is third-party reference;
  search them, do not read or edit them wholesale.
- Two rows can describe one buff (AION Adapter's splash and self-damage rows share `sync`),
  so toggling must keep both cards consistent — go through `stateKey()`.
- Sources in the Supers category without `super: false` count as being in a Super and
  suppress Woven Mail and the surround fragments; effects granted by a Super (Well of
  Radiance, Armor of Light, Song of Flame ally buff) must keep `super: false`.
- Prismatic is not "everything": only sources tagged with `prismatic` in `AVAILABILITY` are
  available there. Do not infer overlap from `element`, and do not add class/subclass
  filters to a category without `facets`.
