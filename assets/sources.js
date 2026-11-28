/**
 * Damage Resist Calculator — data, formulas and state helpers.
 *
 * This file is the site's source of truth. Values and interactions were
 * transcribed from the community "Destiny 2 Damage Resist Calculator" sheet
 * and corrected against the Destiny Data Compendium. The files in `docs/` are
 * reference material only; the website never reads them.
 */

const ICON_BASE = 'https://www.bungie.net/common/destiny2_content/icons/';
const icon = (file) => `${ICON_BASE}${file}`;

/** Colours sampled from the public sheet (colors.csv). */
const C = {
  neutral: '#999999',
  mod: '#666666',
  artifact: '#434343',
  resist: '#1E1E1E',
  arc: '#82E9F7',
  solar: '#FF9900',
  void: '#9255BA',
  stasis: '#0B5394',
  strand: '#34A853',
  prismatic: '#F8AAF8',
  guard: '#E377AC',
  origin: '#434343',
  weapon: '#FFF2CC',
  set: '#DD7E6B',
  exotic: '#FFFF00',
  activity: '#6D9EEB',
  super: '#7B8BF0',
};

export const CATEGORIES = [
  { id: 'general', name: 'General', glyph: 'shield', color: C.neutral, blurb: 'Global PvE rules, enemy debuffs and Resist stacks' },
  { id: 'subclass', name: 'Subclass & Abilities', glyph: 'spark', color: C.arc, blurb: 'Aspects, fragments and class abilities' },
  { id: 'mods', name: 'Armor Mods', glyph: 'mod', color: C.mod, blurb: 'Chest resistance mods' },
  { id: 'artifact', name: 'Artifact Perks', glyph: 'artifact', color: C.artifact, blurb: 'Seasonal artifact resistance perks' },
  { id: 'sets', name: 'Armor Sets', glyph: 'set', color: C.set, blurb: '2-piece and 4-piece set bonuses' },
  { id: 'exotics', name: 'Exotic Armor', glyph: 'armor', color: C.exotic, blurb: 'Exotic armor perks' },
  { id: 'weapons', name: 'Exotic Weapons', glyph: 'weapon', color: C.weapon, blurb: 'Weapon-granted resistance' },
  { id: 'origin', name: 'Origin Traits', glyph: 'trait', color: C.origin, blurb: 'Weapon origin traits' },
  { id: 'guards', name: 'Guards & Blocking', glyph: 'guard', color: C.guard, blurb: 'Glaive, sword and shield guards' },
  { id: 'supers', name: 'Supers', glyph: 'super', color: C.super, blurb: 'Super Ability resistance, grouped by element' },
  { id: 'activity', name: 'Activity modifiers', glyph: 'activity', color: C.activity, blurb: 'Activity, raid and encounter-specific resistance' },
];

/* Formulas (the sheet works in percent, we work in fractions) */

// =((-2.5*F^2)+17.5*F)% -> 15 / 25 / 30
const modPoly = (f) => (-2.5 * f * f + 17.5 * f) / 100;

// =(-(0.833333*F^3)+(5*F^2)+(5.83333*F))% -> 10 / 25 / 40 / 50
const resistPoly = (f) => (-0.833333 * f ** 3 + 5 * f * f + 5.83333 * f) / 100;

// Residual curves used by Spark of Resistance and Facet of Protection.
// 1.45833F^4 - 12.08333F^3 + 28.54167F^2 - 7.91667F -> 10 / 25 / 25 / 25
const poly25 = (f) => (1.45833 * f ** 4 - 12.08333 * f ** 3 + 28.54167 * f * f - 7.91667 * f) / 100;

// 0.625F^4 - 5F^3 + 10.625F^2 + 1.25F -> 7.5 / 15 / 15 / 15
const poly15 = (f) => (0.625 * f ** 4 - 5 * f ** 3 + 10.625 * f * f + 1.25 * f) / 100;

const flat = (value) => () => value;
const tidy = (n) => (Math.abs(n) < 1e-12 ? 0 : n);

// Techeun's cubic is fitted over 0-999 stacks. Normalise to x = stacks / 999
// so the coefficients stay O(1) instead of around 4e-8, and use Horner's
// method to limit cancellation. Reproduces the sheet's anchors:
// 250 = 3.75%, 500 = 7.5%, 750 = 10%, 999 = 15%.
const techeunDr = (stacks) => {
  const x = stacks / 999;
  const percent = ((40.2009555250782 * x - 70.3418050827) * x + 50.1710787) * x - 5.03017;
  return Math.max(0, percent / 100);
};

// The sheet's Yearning Echo quartic uses rounded repeating decimals. Its exact
// integer form is (-n^4 + 70n^3 - 1775n^2 + 25250n) / 1,500,000, which avoids
// tiny coefficients entirely and is exact for integer stack counts.
const yearningEchoDr = (stacks) => {
  const numerator = (((-stacks + 70) * stacks - 1775) * stacks + 25250) * stacks;
  return Math.max(0, numerator / 1500000);
};

/* Sources */

export const SOURCES = [
  /* General */
  {
    id: 'base-pve',
    cat: 'general',
    name: 'Base PvE DR',
    note: 'Always active in PvE instances',
    info: 'Every player gets a universal 30% PvE damage resistance against combatants. It is separate from the 34.5% health DR, which only covers the red health bar — not shields.',
    detail: 'Left off by default because every build has it. The ~237 baseline excludes it; enable it to see absolute EHP (~338 at default Health Stat).',
    glyph: 'shield',
    color: C.neutral,
    kind: 'toggle',
    dr: flat(0.3),
  },
  {
    id: 'health-stat',
    cat: 'general',
    name: 'Health Stat',
    note: 'Shield HP against combatants',
    info: 'Your Health stat raises shield HP against combatants: anything up to 100 gives the base 130, then 110 = 134, 120 = 137.3, 130 = 140.1, 140 = 142.4, 150 = 144.2, 160 = 145.8, 170 = 147, 180 = 148.1, 190 = 149.1, 200 = 150. Health itself stays at 70 HP with its built-in 34.5% damage resist; Health Stat does not change that.',
    detail: 'Critical Health is the shield-depleted state. The 34.5% damage resist is intrinsic to the 70 HP health pool, so it is always included in health EHP rather than being a separate source.',
    glyph: 'vitals',
    color: C.neutral,
    kind: 'stat',
    stat: {
      options: [100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200],
      labels: ['≤100', '110', '120', '130', '140', '150', '160', '170', '180', '190', '200'],
      shields: [130, 134, 137.3, 140.1, 142.4, 144.2, 145.8, 147, 148.1, 149.1, 150],
      initial: 0,
      input: { min: 0, max: 200, step: 10, label: 'Value' },
    },
  },
  {
    id: 'exhaust',
    cat: 'general',
    name: 'Exhaust',
    note: 'Exhausted combatants deal 25% less damage',
    info: 'Exhausted targets deal reduced outgoing damage. Exhaust from perks and weapons reduces combatant damage output by 25%.',
    glyph: 'skull',
    color: C.neutral,
    kind: 'toggle',
    dr: flat(0.25),
  },
  {
    id: 'resist',
    cat: 'general',
    name: 'Resist',
    note: 'Generic Resist tiers',
    info: 'The generic Resist tiers shared by many abilities and armor sets: x1 = 10%, x2 = 25%, x3 = 40%, x4 = 50%. Sources that grant Resist do not stack with each other — the highest tier wins. Resist also lowers Spark of Resistance, Facet of Protection and Frost Armor.',
    glyph: 'resist',
    color: C.resist,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4], initial: 1 },
    dr: (state) => tidy(resistPoly(effectiveResist(state))),
  },

  /* Armor mods */
  {
    id: 'concussive',
    cat: 'mods',
    name: 'Concussive Dampener',
    note: 'Splash damage',
    info: 'Reduces incoming splash-tagged damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped. Different resistance mods stack multiplicatively.',
    detail: 'Common sources: any splash or area-of-effect damage.',
    icon: icon('6df50890b5e91f346630ab461cd78388.png'),
    color: C.mod,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'emergency-reinforcement',
    cat: 'mods',
    name: 'Emergency Reinforcement',
    note: 'Resist x1 when shields break (3+ Armor Charge)',
    info: 'When your shields break at 3 or more Armor Charge, you gain Resist x1 (10% damage reduction) for 6–15 seconds depending on the charges spent. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('270088b5b11f0bf479e9c86ec8730c84.png'),
    color: C.mod,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'melee-res',
    cat: 'mods',
    name: 'Melee Resistance',
    note: 'Point-blank damage (<4 m)',
    info: 'Reduces incoming damage from combatants less than 4 metres away by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: Thrall swarms, husks and boss stomps.',
    icon: icon('46520f0b4fefc0270823d0b968270142.png'),
    color: C.mod,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'sniper-res',
    cat: 'mods',
    name: 'Sniper Resistance',
    note: 'Long-range damage (>29 m)',
    info: 'Reduces incoming damage from combatants more than 29 metres away by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: hobgoblins and snipers past 30 m.',
    icon: icon('940545b1b27bab39eb6fbf059d26b0bc.png'),
    color: C.mod,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'arc-res',
    cat: 'mods',
    name: 'Arc Resistance',
    element: 'arc',
    note: 'Arc damage',
    info: 'Reduces incoming Arc damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: Fallen captains, Hive boomers and Vex slap rifles.',
    icon: icon('0c4e6d5a8075541730cd1cfc9f51d743.png'),
    color: C.arc,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'solar-res',
    cat: 'mods',
    name: 'Solar Resistance',
    element: 'solar',
    note: 'Solar damage',
    info: 'Reduces incoming Solar damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: Cabal, Hive wizards and Vex hobgoblins.',
    icon: icon('fe0331978affdc68f1825a8a94e444c9.png'),
    color: C.solar,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'void-res',
    cat: 'mods',
    name: 'Void Resistance',
    element: 'void',
    note: 'Void damage',
    info: 'Reduces incoming Void damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: Taken axions, Vex torch hammers and Hive shredders.',
    icon: icon('8853c3d7173e560ba83042c7f7530f62.png'),
    color: C.void,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'stasis-res',
    cat: 'mods',
    name: 'Stasis Resistance',
    element: 'stasis',
    note: 'Stasis damage',
    info: 'Reduces incoming Stasis damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: Dread subjugators and Stasis crystals.',
    icon: icon('56282a5ac5bee149d290efd6307ce145.png'),
    color: C.stasis,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'strand-res',
    cat: 'mods',
    name: 'Strand Resistance',
    element: 'strand',
    note: 'Strand damage',
    info: 'Reduces incoming Strand damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: Dread weavers and Strand attacks.',
    icon: icon('edafced0aeee7c1c9c2a6bd7b16b31ed.png'),
    color: C.strand,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },

  /* Artifact */
  {
    id: 'energy-diffusion',
    cat: 'artifact',
    name: 'Energy Diffusion Substrate',
    note: '10% resistance from all combatants',
    info: 'Artifact perk that grants a small amount of resistance to all damage dealt to you by combatants: 10% damage resist against combatants.',
    icon: icon('2be15755a79c3795e2cca85341c8db62.png'),
    color: C.artifact,
    kind: 'toggle',
    dr: flat(0.1),
  },
  {
    id: 'passive-aggressive',
    cat: 'artifact',
    name: 'Passive Aggressive Guard',
    note: '50% while wielding a loaded glaive (within 20 m)',
    info: 'While a glaive is readied and loaded, you take 50% less damage from combatants within 20 metres.',
    icon: icon('c2b8daf574576911a89ae85dccaf67d3.png'),
    color: C.artifact,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'armorsmith',
    cat: 'artifact',
    name: 'Armorsmith',
    note: 'Resist x1 after breaking a shield (6 s)',
    info: 'Breaking a combatant shield or performing a finisher grants 10% damage resist (Resist x1) for 6 seconds, plus 100% increased melee damage. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('f48754b849cbc1b813ea2d078e36ed0c.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'sustained-fire',
    cat: 'artifact',
    name: 'Sustained Fire',
    note: 'Resist x2 after 10 auto rifle hits (6 s)',
    info: 'Scoring 10 auto rifle hits within 1.5 seconds of each against a single combatant grants 25% damage resist (Resist x2) for 6 seconds. Support autos trigger it by healing allies. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('3485c4751f37951002170d05c4468a87.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'heavy-ordnance',
    cat: 'artifact',
    name: 'Heavy Ordnance Regeneration',
    note: 'Resist x2 after sustained heavy damage (10.5 s)',
    info: 'Scoring 8 machine gun hits or 2 rocket launcher hits within 7 seconds grants 25% damage resist (Resist x2) for 10.5 seconds. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('d1e477b155ded312541855d8dc482084.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'shoulder-to-shoulder',
    cat: 'artifact',
    name: 'Shoulder to Shoulder',
    note: 'Resist x2 after precision hits near allies (3 s)',
    info: 'Scoring multiple precision hits within 3 seconds while within 15 metres of two allies grants 25% damage resist (Resist x2) for 3 seconds, extended to 5 seconds when retriggered. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('50d5aacb8e5ea334f20e6effb16c669d.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'total-carnage',
    cat: 'artifact',
    name: 'Total Carnage',
    note: 'Resist x2 after an Elite+ finisher (11 s)',
    info: 'Finishing an Elite or stronger combatant restores 100 HP, starts health regeneration and grants 25% damage resist (Resist x2) for 11 seconds. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('3645b62e3dbf97f12a6dac5b7ed52549.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 2,
  },

  /* Subclass & abilities */
  {
    id: 'barricade-cast',
    cat: 'subclass',
    name: 'Barricade / Rift — Cast Animation',
    note: 'Only during the cast animation',
    info: 'Barricade and Rift grant 20% damage reduction while their cast animation plays.',
    icon: icon('44389de78b61efe84346a87ed55a5f80.jpg'),
    color: C.neutral,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'barricade-splash',
    cat: 'subclass',
    name: 'Barricade — Splash Damage',
    note: 'While behind a barricade',
    info: 'Standing behind a Barricade reduces incoming splash damage by 80%.',
    icon: icon('44389de78b61efe84346a87ed55a5f80.jpg'),
    color: C.neutral,
    kind: 'toggle',
    dr: flat(0.8),
  },
  {
    id: 'amplified',
    cat: 'subclass',
    name: 'Amplified',
    element: 'arc',
    note: 'Combatants are less accurate',
    info: 'While Amplified, combatants are less accurate at targeting you and you gain 15% damage resist against combatants.',
    icon: icon('cc6ce294e996af1310981de31b45fcdd.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.15),
  },
  {
    id: 'flow-state',
    cat: 'subclass',
    name: 'Flow State',
    element: 'arc',
    note: 'During the dodge animation while Amplified',
    info: 'While Amplified, dodging grants 66% damage resistance against combatants during the dodge animation. It still works inside a Super Ability, but drops to 10%.',
    icon: icon('83c6b789cfbe88a92f1d247ebf4ff62f.jpg'),
    color: C.arc,
    kind: 'toggle',
    worksInSuper: true,
    dr: (state) => (superActive(state) ? 0.1 : 0.66),
  },
  {
    id: 'juggernaut-enemy',
    cat: 'subclass',
    name: 'Juggernaut Shield — Enemy DR',
    element: 'arc',
    note: 'While the Juggernaut shield is active',
    info: 'The Juggernaut frontal shield grants 10% damage resist against combatants while it is active.',
    icon: icon('046dc9f5d7a897b38d12a05ab837f5c7.jpg'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.1),
  },
  {
    id: 'juggernaut-splash',
    cat: 'subclass',
    name: 'Juggernaut Shield — Splash DR',
    element: 'arc',
    note: 'While the Juggernaut shield is active',
    info: 'The Juggernaut frontal shield grants 60% splash damage resist while it is active.',
    icon: icon('046dc9f5d7a897b38d12a05ab837f5c7.jpg'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.6),
  },
  {
    id: 'spark',
    cat: 'subclass',
    name: 'Spark of Resistance',
    element: 'arc',
    note: 'Within 15 m of 3 enemies (2 s linger)',
    info: 'Arc fragment: up to 25% damage resist while within 15 metres of at least 3 enemies. Resist x1 lowers it to 15% and x2+ disables it. With Frost Armor or Woven Mail the baseline drops to 15%, and Resist x1 to 7.5%. Disabled in a Super Ability.',
    detail: 'Either Frost Armor or Woven Mail is enough to use the reduced curve.',
    icon: icon('d92e1a6770ebbb509ceda1c6ab545e43.jpg'),
    color: C.arc,
    kind: 'toggle',
    affectedBy: ['resist', 'frost-armor', 'woven-mail'],
    disabledInSuper: true,
    dr: (state) => {
      if (superActive(state)) return 0;
      const r = effectiveResist(state);
      const weakened = stacksIn(state, 'frost-armor') > 0 || Boolean(state['woven-mail']);
      if (!r) return weakened ? 0.15 : 0.25;
      return tidy(weakened ? 0.15 - poly15(r) : 0.25 - poly25(r));
    },
  },
  {
    id: 'speed-booster',
    cat: 'subclass',
    name: 'Speed Booster',
    element: 'arc',
    note: 'Sprinting while Amplified (2 s linger)',
    info: 'While Amplified, sprinting for 2.5 seconds grants Speed Booster: 15% damage resist against combatants. It lingers for 2 seconds after you stop sprinting.',
    glyph: 'wind',
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.15),
  },
  {
    id: 'tempest-strike',
    cat: 'subclass',
    name: 'Tempest Strike',
    element: 'arc',
    note: 'Lingers for 4 s after use',
    info: 'Using your charged melee while sliding grants 75% damage resist against combatants for 4 seconds after the uppercut.',
    icon: icon('e216e32eaf026208ef4638f2f274e2dc.jpg'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.75),
  },
  {
    id: 'thunderclap',
    cat: 'subclass',
    name: 'Thunderclap',
    element: 'arc',
    note: 'During the charge animation',
    info: 'Thunderclap grants 80% damage resist against combatants during the charge animation and for a short time after use.',
    icon: icon('45e77f67fbb1e12c36972cd923f7b9e0.jpg'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.8),
  },
  {
    id: 'consecration',
    cat: 'subclass',
    name: 'Consecration',
    element: 'solar',
    note: 'During the animation',
    info: 'Consecration grants 25% damage resistance against combatants during the slide and slam animation.',
    icon: icon('5c71b63e8b653cd63a2ae0d8a8c64979.jpg'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.25),
  },
  {
    id: 'unbreakable',
    cat: 'subclass',
    name: 'Unbreakable',
    element: 'void',
    note: 'Blocked damage only',
    info: 'The Unbreakable Void Shield grants 95% damage resistance against blocked damage and taunts combatants in front of you.',
    icon: icon('717e2702d16fb2175f81b54c2d62b7be.jpg'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.95),
  },
  {
    id: 'void-overshield',
    cat: 'subclass',
    name: 'Void Overshield',
    element: 'void',
    note: 'Overshield HP only',
    info: 'A Void Overshield has up to 45 HP, and its HP takes 70% less damage from combatants. The sheet models 40 HP. This resistance protects only the overshield, so it is excluded from Health and Shield EHP.',
    icon: icon('9aa4002a8b199d7b8c1444d6f0aec030.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.7),
  },
  {
    id: 'frost-armor',
    cat: 'subclass',
    name: 'Frost Armor',
    element: 'stasis',
    note: '1/7 of the maximum per stack; 6–7 need Whisper of Rime',
    info: 'Layered Stasis matter that grants up to 50% damage resist at 7 stacks. Each stack grants 1/7 of the maximum: 7.14% per stack, or 35.7% at 5 stacks. Whisper of Rime raises the cap from 5 to 7 stacks.',
    detail: 'Resist stacks lower the 7-stack maximum by 8% each (x1 = 42%, x4 = 18%). While Woven Mail is active the maximum is 30%, reduced by a further 2% per Resist stack. Frost Armor keeps working inside a Super Ability, where the maximum drops to 30% and loses 2.5% per Resist stack.',
    icon: icon('888b77538272ec7d76647865c3631d1b.png'),
    color: C.stasis,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5, 6, 7], initial: 5 },
    affectedBy: ['resist', 'woven-mail'],
    worksInSuper: true,
    dr: (state, n) => {
      const r = effectiveResist(state);
      const max = superActive(state)
        ? 30 - 2.5 * r
        : (state['woven-mail'] ? 30 - 2 * r : 50 - 8 * r);
      return tidy(Math.max(0, (n * max) / 7) / 100);
    },
  },
  {
    id: 'winters-shroud',
    cat: 'subclass',
    name: "Winter's Shroud",
    element: 'stasis',
    note: '4 s after dodging',
    info: 'Dodging slows nearby targets and grants 50% damage resist against combatants for 4 seconds.',
    icon: icon('edf787affb7089495610e8f8c770d323.png'),
    color: C.stasis,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'cryoclasm',
    cat: 'subclass',
    name: 'Cryoclasm',
    element: 'stasis',
    note: 'Shatter damage while sliding',
    info: 'Sliding into Stasis crystals or frozen enemies shatters them. While sliding you take 95% less shatter damage.',
    icon: icon('784d860ee0cf74b4afff93f2ffbd4d83.png'),
    color: C.stasis,
    kind: 'toggle',
    dr: flat(0.95),
  },
  {
    id: 'shatterdive',
    cat: 'subclass',
    name: 'Shatterdive',
    element: 'stasis',
    note: 'Shatter damage for 1 s after the dive',
    info: 'Triggering Shatterdive grants 90% damage resist against Stasis shatter damage and immunity to fall damage for 1 second.',
    icon: icon('a177413a2eea2ddbefde9c9111ecd04a.png'),
    color: C.stasis,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'flechette-storm',
    cat: 'subclass',
    name: 'Flechette Storm',
    element: 'strand',
    note: 'During the melee animation (non-melee damage)',
    info: 'Flechette Storm grants 25% damage resist against non-melee damage while you are in the melee animation.',
    icon: icon('106bf863f701bf09ac51fe023f477bb6.jpg'),
    color: C.strand,
    kind: 'toggle',
    dr: flat(0.25),
  },
  {
    id: 'sever',
    cat: 'subclass',
    name: 'Sever',
    element: 'strand',
    note: 'Severed combatants deal 40% less damage',
    info: 'Severed combatants deal reduced outgoing damage, effectively granting 40% damage reduction against their attacks.',
    icon: icon('DestinyDamageTypeDefinition_b2fe51a94f3533f97079dfa0d27a4096.png'),
    color: C.strand,
    kind: 'toggle',
    dr: flat(0.4),
  },
  {
    id: 'weavewalk',
    cat: 'subclass',
    name: 'Weavewalk',
    element: 'strand',
    note: 'Cannot interact or act while active',
    info: 'Weavewalk grants 90% damage resistance against combatants and players while you are inside the weave. You cannot interact with the world while it is active.',
    icon: icon('b736858e50cbf0ffcdfe9a2d3d70e839.jpg'),
    color: C.strand,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'woven-mail',
    cat: 'subclass',
    name: 'Woven Mail',
    element: 'strand',
    note: '45% for 10 s; removed when you cast a Super',
    info: 'Woven Mail grants 45% damage reduction against combatants for 10 seconds. It is removed when you cast a Super Ability, so it cannot be active while a Super is up.',
    detail: 'It also lowers Frost Armor’s maximum and drops Spark of Resistance and Facet of Protection to their reduced tiers.',
    icon: icon('4e86fbbeaf00f584a93e231dd2e36421.png'),
    color: C.strand,
    kind: 'toggle',
    dr: (state) => (superActive(state) ? 0 : 0.45),
  },
  {
    id: 'facet-of-protection',
    cat: 'subclass',
    name: 'Facet of Protection',
    element: 'prismatic',
    note: 'Within 15 m of 3 enemies (2 s linger)',
    info: 'Prismatic fragment: 15% damage resist while within 15 metres of 3 enemies, or 25% while Transcendent. Resist stacks lower it: x1 = 7.5% / 15%, x2+ = disabled. Disabled in a Super Ability.',
    detail: 'The 25% value applies while Transcendent. It is not an extra stack on top of Transcendence in the sheet, but the two multiply like every other source.',
    icon: icon('b6d90ee669fc1fef2e22ff95188be313.png'),
    color: C.prismatic,
    kind: 'toggle',
    affectedBy: ['resist', 'transcendence'],
    disabledInSuper: true,
    dr: (state) => {
      if (superActive(state)) return 0;
      const r = effectiveResist(state);
      const transcendent = Boolean(state.transcendence);
      if (!r) return transcendent ? 0.25 : 0.15;
      return tidy(transcendent ? 0.25 - poly25(r) : 0.15 - poly15(r));
    },
  },
  {
    id: 'transcendence',
    cat: 'subclass',
    name: 'Transcendence',
    element: 'prismatic',
    note: 'While Transcendent',
    info: 'Transcendence grants increased ability regeneration, weapon damage and 20% damage resistance against combatants. It also raises Facet of Protection to 25%.',
    icon: icon('4647800a51389db133279a8ccf87f8be.png'),
    color: C.prismatic,
    kind: 'toggle',
    dr: flat(0.2),
  },

  /* Supers */
  {
    id: 'super-fists-of-havoc',
    cat: 'supers',
    name: 'Fists of Havoc',
    element: 'arc',
    note: 'Arc · 90% Super DR',
    info: 'Fists of Havoc grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('82b4516a8c90dd9f4ad0f8b48d737404.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-thundercrash',
    cat: 'supers',
    name: 'Thundercrash',
    element: 'arc',
    note: 'Arc · 90% Super DR',
    info: 'Thundercrash grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('adb140aba83a6c14345852531d4ee2e0.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-storms-edge',
    cat: 'supers',
    name: "Storm's Edge",
    element: 'arc',
    note: 'Arc · 90% Super DR',
    info: "Storm's Edge grants 90% damage resistance against combatants while the Super is active.",
    icon: icon('515dafc7f95e310e26bf3189f640231c.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-chaos-reach',
    cat: 'supers',
    name: 'Chaos Reach',
    element: 'arc',
    note: 'Arc · 80% Super DR',
    info: 'Chaos Reach grants 80% damage resistance against combatants while the Super is active.',
    icon: icon('b54195b2d82a31ae970ca85fb7fb0be7.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.8),
  },
  {
    id: 'super-stormtrance',
    cat: 'supers',
    name: 'Stormtrance',
    element: 'arc',
    note: 'Arc · 80% Super DR',
    info: 'Stormtrance grants 80% damage resistance against combatants while the Super is active.',
    icon: icon('91babfb6e6c4a0c410ad510f6e17783b.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.8),
  },
  {
    id: 'super-arc-staff',
    cat: 'supers',
    name: 'Arc Staff',
    element: 'arc',
    note: 'Arc · 90% Super DR',
    info: 'Arc Staff grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('405818134f0a18fb09afb2dcae6714c3.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-gathering-storm',
    cat: 'supers',
    name: 'Gathering Storm',
    element: 'arc',
    note: 'Arc · 90% Super DR',
    info: 'Gathering Storm grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('edf23f2e6951efcab4c4b10630b6f7c4.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-hammer-of-sol',
    cat: 'supers',
    name: 'Hammer of Sol',
    element: 'solar',
    note: 'Solar · 90% Super DR',
    info: 'Hammer of Sol grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('9d1fd669f61cce4abd35dbefd22ba90c.png'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-burning-maul',
    cat: 'supers',
    name: 'Burning Maul',
    element: 'solar',
    note: 'Solar · 90% Super DR',
    info: 'Burning Maul grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('a0391bd2a8cf73c58cec261961db0136.png'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-daybreak',
    cat: 'supers',
    name: 'Daybreak',
    element: 'solar',
    note: 'Solar · 90% Super DR',
    info: 'Daybreak grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('e4957e5c8e58bc38e379105fc46d6b5f.png'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-blade-barrage',
    cat: 'supers',
    name: 'Blade Barrage',
    element: 'solar',
    note: 'Solar · 90% Super DR',
    info: 'Blade Barrage grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('268a6f8be45955e8bb698ae624f63eb3.png'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'golden-gun',
    cat: 'supers',
    name: 'Golden Gun',
    element: 'solar',
    note: 'Solar · 60% Super DR',
    info: 'Golden Gun grants 60% damage resistance while the Super is active.',
    icon: icon('e19ebe4d56d6f95d582703f6b481813f.png'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.6),
  },
  {
    id: 'knock-em-down',
    cat: 'supers',
    name: "Golden Gun — Knock 'Em Down",
    element: 'solar',
    note: 'Deadshot Golden Gun only',
    info: "Knock 'Em Down gives Deadshot Golden Gun 15% extra damage resist (66% total). Marksman Golden Gun instead gets a longer duration.",
    icon: icon('01a74478066a61232e0eb0d71d56d89c.jpg'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.15),
  },
  {
    id: 'well-of-radiance',
    cat: 'supers',
    name: 'Well of Radiance',
    element: 'solar',
    note: 'Inside the Well',
    info: 'Standing inside a Well of Radiance grants 20% damage resistance against rank-and-file, elite and champion combatants.',
    icon: icon('a4647b0aac6c44819a83165fcff9e675.png'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'well-vs-bosses',
    cat: 'supers',
    name: 'Well of Radiance — Bosses',
    element: 'solar',
    note: 'Inside the Well, against bosses',
    info: 'The extra damage resistance Well of Radiance provides against minibosses and bosses: 10%.',
    icon: icon('a4647b0aac6c44819a83165fcff9e675.png'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.1),
  },
  {
    id: 'song-of-flame',
    cat: 'supers',
    name: 'Song of Flame — Allies',
    element: 'solar',
    note: 'Near a Song of Flame Warlock',
    info: 'Allies near a Song of Flame Warlock gain 30% damage resist. The caster has 90% damage resistance while the Super is active.',
    icon: icon('ed2e5deb9b67c0120468ee136f98f2b2.png'),
    color: C.solar,
    kind: 'toggle',
    dr: flat(0.3),
  },
  {
    id: 'super-nova-bomb-vortex',
    cat: 'supers',
    name: 'Nova Bomb: Vortex',
    element: 'void',
    note: 'Void · 90% Super DR',
    info: 'Nova Bomb: Vortex grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('e9dc1cc0179cda4d2445845cf8992a7e.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-nova-bomb-cataclysm',
    cat: 'supers',
    name: 'Nova Bomb: Cataclysm',
    element: 'void',
    note: 'Void · 90% Super DR',
    info: 'Nova Bomb: Cataclysm grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('b1efa0eaa710653d85e2fcf5321047fb.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-nova-warp',
    cat: 'supers',
    name: 'Nova Warp',
    element: 'void',
    note: 'Void · 90% Super DR',
    info: 'Nova Warp grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('feb001db8e9776bc822007c74564c1b6.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-spectral-blades',
    cat: 'supers',
    name: 'Spectral Blades',
    element: 'void',
    note: 'Void · 90% Super DR',
    info: 'Spectral Blades grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('1fbfacd5dfe847c5cd0262c5616653ff.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-shadowshot-deadfall',
    cat: 'supers',
    name: 'Shadowshot: Deadfall',
    element: 'void',
    note: 'Void · 90% Super DR',
    info: 'Shadowshot: Deadfall grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('61feac4f1271ba6cecc29cc50e20ab5a.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-moebius-quiver',
    cat: 'supers',
    name: 'Shadowshot: Moebius Quiver',
    element: 'void',
    note: 'Void · 90% Super DR',
    info: 'Shadowshot: Moebius Quiver grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('986e8f2dd0699371d605a331bb63742a.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-sentinel-shield',
    cat: 'supers',
    name: 'Sentinel Shield',
    element: 'void',
    note: 'Void · 90% Super DR',
    info: 'Sentinel Shield grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('5a0c6b997d4498afb01470d55bb8c5a6.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'armor-of-light',
    cat: 'supers',
    name: 'Armor of Light',
    element: 'void',
    note: 'Ward of Dawn · 40% inside the bubble',
    info: 'Armor of Light grants 40% damage resistance while you stand inside the Ward of Dawn bubble. The dome itself is still being tested.',
    icon: icon('1caf1eccf1072969ab93bd35fde62599.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.4),
  },
  {
    id: 'super-twilight-arsenal',
    cat: 'supers',
    name: 'Twilight Arsenal',
    element: 'void',
    note: 'Void · 90% Super DR (assumed)',
    info: 'Twilight Arsenal grants 90% damage resistance against combatants while the Super is active. The exact value is not published, so it uses the standard roaming Super resistance.',
    icon: icon('ad8fd9cd668f4d980b29e26ade9e4369.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-winters-wrath',
    cat: 'supers',
    name: "Winter's Wrath",
    element: 'stasis',
    note: 'Stasis · 90% Super DR',
    info: "Winter's Wrath grants 90% damage resistance against combatants while the Super is active.",
    icon: icon('c9f25c8f6d5e647366ffc4f71a825961.png'),
    color: C.stasis,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-silence-and-squall',
    cat: 'supers',
    name: 'Silence & Squall',
    element: 'stasis',
    note: 'Stasis · 90% Super DR',
    info: 'Silence & Squall grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('a8bbee32ce8f259e7b9e112c0c8a401a.png'),
    color: C.stasis,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-glacial-quake',
    cat: 'supers',
    name: 'Glacial Quake',
    element: 'stasis',
    note: 'Stasis · 90% Super DR',
    info: 'Glacial Quake grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('3c522f849a7d4d86d5224d7d5d5671a4.png'),
    color: C.stasis,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-bladefury',
    cat: 'supers',
    name: 'Bladefury',
    element: 'strand',
    note: 'Strand · 90% Super DR',
    info: 'Bladefury grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('228496331415f6854ef589f33c2a2622.png'),
    color: C.strand,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-silkstrike',
    cat: 'supers',
    name: 'Silkstrike',
    element: 'strand',
    note: 'Strand · 90% Super DR',
    info: 'Silkstrike grants 90% damage resistance against combatants while the Super is active.',
    icon: icon('3da7e8684b09600e90ea5c16f1edebe0.png'),
    color: C.strand,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-needlestorm',
    cat: 'supers',
    name: 'Needlestorm',
    element: 'strand',
    note: 'Strand · 90% Super DR (assumed)',
    info: 'Needlestorm grants 90% damage resistance against combatants while the Super is active. The exact value is not published, so it uses the standard roaming Super resistance.',
    icon: icon('2e486aef07bd3551c35807f416ba0b6c.png'),
    color: C.strand,
    kind: 'toggle',
    dr: flat(0.9),
  },

  /* Guards & blocking */
  {
    id: 'glaive-guard',
    cat: 'guards',
    name: 'Glaive Guard',
    note: 'Frontal shield only',
    info: 'Blocking with a glaive blocks 97.5% of damage that hits the shield.',
    glyph: 'guard',
    color: C.guard,
    kind: 'toggle',
    dr: flat(0.975),
  },
  {
    id: 'praxic-guard',
    cat: 'guards',
    name: 'Praxic Blade Guard',
    element: 'solar',
    note: 'Frontal cone only',
    info: 'While guarding, Praxic Blade grants 100% damage resistance against attacks inside its frontal cone.',
    icon: icon('d63292c9248c5e3ae823605307140199.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(1),
  },
  {
    id: 'sword-guard',
    cat: 'guards',
    name: 'Sword Guard',
    note: 'Frontal shield only; scales with Guard Resistance',
    info: 'Sword guard damage resistance scales with Guard Resistance from 82.5% at 0 to 95% at 100. Guard Resistance is internally the Stability stat, so Stability buffs such as Rally Barricade also increase it.',
    glyph: 'sword',
    color: C.guard,
    kind: 'stacks',
    stacks: { options: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100], initial: 0, zeroActive: true, unit: 'stat' },
    dr: (_state, n) => 0.825 + 0.00125 * n,
  },
  {
    id: 'transmutation-sphere',
    cat: 'guards',
    name: 'Transmutation Sphere',
    note: 'While guarding with Ruinous Effigy’s sphere',
    info: 'Ruinous Effigy turns defeated combatants into Transmutation Spheres. Guarding with a sphere projects a draining field that disorients enemies, heals you and grants 80% damage resistance along with knockback immunity while it drains.',
    icon: icon('8787b1c97fe674d51a0450ba546ddb4b.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.8),
  },
  {
    id: 'clenched-fist',
    cat: 'guards',
    name: 'Clenched Fist (Stronghold)',
    note: 'Resist x4 while guarding with a Sword',
    info: 'Clenched Fist maximises the guard stats of equipped Swords and grants 50% damage resist (Resist x4) while you guard, on top of Sword Guard itself. Blocked hits build Perfect Guard stacks that grant Restoration. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('94ea4f627e75d7f1d71304057c569c4f.jpg'),
    color: C.exotic,
    kind: 'toggle',
    resistGrant: 4,
  },

  /* Origin traits */
  {
    id: 'land-tank',
    cat: 'origin',
    name: 'Land Tank',
    note: 'Weapon kills (5 s)',
    info: 'Kills with the weapon grant a stack of Land Tank: +10 Health stat and 5% damage resist against combatants per stack for 5 seconds, up to 3 stacks.',
    icon: icon('9fe0aad515097193ec6371c25fb5b81d.png'),
    color: C.origin,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => (5 * n) / 100,
  },
  {
    id: 'vanguards-determination',
    cat: 'origin',
    name: "Vanguard's Determination",
    note: 'Weapon kill after a class ability (10–12.5 s)',
    info: "A weapon kill within 20 seconds of using your class ability grants a stack of Vanguard's Determination for 10–12.5 seconds, up to 3 stacks: 2% / 4% / 6% damage resist.",
    icon: icon('0eac4566f9f8eb2179d2734e886f958e.png'),
    color: C.origin,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => (2 * n) / 100,
  },

  /* Exotic weapons */
  {
    id: 'arc-conductor',
    cat: 'weapons',
    name: 'Arc Conductor',
    element: 'arc',
    note: 'Arc damage only',
    info: "Ergo Sum's Arc Conductor grants 50% damage resistance to Arc damage for 6 seconds after a powered heavy attack, and chains lightning to nearby targets.",
    icon: icon('a4961c9b9db1aa3e14cc4953d497bbce.png'),
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'ravenous-beast',
    cat: 'weapons',
    name: 'Ravenous Beast',
    element: 'solar',
    note: 'Solar damage only',
    info: "Unleashing Tarrabah's Ravenous Beast grants 50% Solar damage resistance for 8 seconds alongside its damage bonus.",
    icon: icon('b948a2cbfdadce05ba0abfea7ccc61bc.png'),
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'soulfire-zeal',
    cat: 'weapons',
    name: 'Soulfire Zeal',
    element: 'solar',
    note: 'Within 15 m of a Soulfire crystal explosion (20 s)',
    info: 'Being within 15 metres of a Soulfire crystal explosion grants 20% damage resistance for 20 seconds.',
    glyph: 'flame',
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'wolfsbane-unyielding',
    cat: 'weapons',
    name: 'Wolfsbane — Unyielding Handle',
    note: '2 light attack hits (5 s)',
    info: 'Wolfsbane grants 15% damage resistance for 5 seconds after scoring 2 light attack hits within 3 seconds.',
    icon: icon('ed978951c1296fb4e6a55e5de2706ed5.png'),
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.15),
  },
  {
    id: 'wolfsbane-rampagers',
    cat: 'weapons',
    name: "Wolfsbane — Rampager's Handle",
    note: '3 light attack hits (5 s)',
    info: 'Wolfsbane grants 20% damage resistance for 5 seconds after scoring 3 light attack hits within 3 seconds.',
    icon: icon('7333a20bed143a7bf5f2063b1d0ad32b.png'),
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'wolfsbane-tenacious',
    cat: 'weapons',
    name: 'Wolfsbane — Tenacious Handle',
    note: '4 light attack hits (5 s)',
    info: 'Wolfsbane grants 25% damage resistance for 5 seconds after scoring 4 light attack hits within 3 seconds.',
    icon: icon('8c9f90f8b2ccfcb94d919b66af976db7.png'),
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.25),
  },

  {
    id: 'legions-bulwark',
    cat: 'weapons',
    name: "Legion's Bulwark (Heir Apparent)",
    element: 'arc',
    note: 'The Heir Apparent Arc shield only',
    info: 'The catalyst gives the Arc shield 75% damage resistance against combatants and refills 50% of the magazine when the shield is destroyed. The resistance applies to the shield, not to you.',
    icon: icon('7fa5222c025a19d0ef67f6e8bbf0bd84.png'),
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.75),
  },

  /* Armor sets */
  {
    id: 'aion-splash',
    cat: 'sets',
    name: 'AION Adapter 4 Set — Splash',
    note: 'Splash damage after a missile / rocket / GL kill (16 s)',
    info: 'Force Absorption: scoring a missile, Rocket Launcher or Grenade Launcher kill grants 20% splash damage resist and 60% explosive self-damage resist for 16 seconds.',
    icon: icon('93c69df9a8c648602b10844524e8a0e6.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'aion-self',
    cat: 'sets',
    name: 'AION Adapter 4 Set — Self-Damage',
    note: 'Explosive self-damage only',
    info: 'Force Absorption reduces your own explosive self-damage by 60% for 16 seconds after a qualifying kill.',
    icon: icon('93c69df9a8c648602b10844524e8a0e6.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.6),
  },
  {
    id: 'crotas-memory',
    cat: 'sets',
    name: "Crota's Memory 4 Set",
    note: 'In combat for 12 / 24 s',
    info: 'Power of the Son: staying in combat for 12 seconds grants x1 (15% damage resist against combatants), and 24 seconds grants x2 (25%).',
    icon: icon('63000cbeef61981c3efe32992739789b.png'),
    color: C.set,
    kind: 'stacks',
    stacks: { options: [1, 2], initial: 1 },
    dr: (_state, n) => (10 * n + 5) / 100,
  },
  {
    id: 'exodus-down',
    cat: 'sets',
    name: 'Exodus Down 4 Set',
    note: '1–6 Armor Charge gained, lost or spent',
    info: 'Repurposed Charge: gaining, losing or spending Armor Charge grants damage reduction for a short time, scaling with the amount: 13% / 21% / 29.5% / 31% / 33% / 35%.',
    icon: icon('98a8854b4477cb8a722024a7015dcf89.png'),
    color: C.set,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5, 6], initial: 1, unit: 'charge' },
    dr: (_state, n) => [0.13, 0.21, 0.295, 0.31, 0.33, 0.35][n - 1],
  },
  {
    id: 'iron-panoply',
    cat: 'sets',
    name: 'Iron Panoply 4 Set',
    note: 'At critical health, within 10 m (7 s)',
    info: 'Iron Conviction: when your shields break you gain 15% damage resist against combatants within 10 metres for 7 seconds. Final blows extend the effect.',
    icon: icon('729f24f6efeca3f59162885c8eddbaf3.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.15),
  },
  {
    id: 'rapid-repair',
    cat: 'sets',
    name: 'Rapid Repair (Ferropotent 2 Set)',
    note: 'Resist x1 when shields start regenerating (7 s)',
    info: 'Healing shield HP grants 10% damage resist (Resist x1) and 10% flinch resist for 7 seconds. It can only trigger once per full heal. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('a3ce83264ba9520c563cf6d621c66565.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'shoot-to-scoot',
    cat: 'sets',
    name: 'Shoot to Scoot (Triumphal Anthem 4 Set)',
    note: 'Resist x4 while scooting (3 s)',
    info: 'Dealing weapon damage extends your slide distance for 3 seconds. While scooting you gain 50% damage resist (Resist x4). Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('69c0437e7a2926aeb72b0395f4b88beb.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 4,
  },
  {
    id: 'so-very-thin',
    cat: 'sets',
    name: 'So Very Thin (CODA 4 Set)',
    note: 'Resist x3 after alternating Light/Dark kills (5 s)',
    info: 'Scoring a Light weapon kill within 10 seconds of a Dark or Kinetic kill (or vice versa) grants 40% damage resist (Resist x3) for 5 seconds. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('e9dc45fc2e1f56748d5ddb414ebdf99d.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 3,
  },
  {
    id: 'unfaltering-focus',
    cat: 'sets',
    name: 'Unfaltering Focus (Bushido 4 Set)',
    note: 'Resist x1 after bow / shotgun / sword kills (7 s)',
    info: 'Bow, shotgun or sword final blows grant 10% damage resist (Resist x1) for 7 seconds. Further weapon damage extends it by 2 seconds, up to 10 seconds. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('533277959c64b90c06bdea0a6dbaa723.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'nezarecs-nightmare',
    cat: 'sets',
    name: "Nezarec's Nightmare 4 Set",
    note: 'While Devour is active',
    info: 'Dream-Devourer: performing an Elite+ finisher grants Devour. While Devour is active you gain 20% damage resist against combatants.',
    icon: icon('7c6a982de9632a3a04dbe1c9a51fc150.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'promised',
    cat: 'sets',
    name: 'Promised 2 Piece',
    note: 'Resist x2 after an Elite+ kill (12.5 s)',
    info: 'Stable Resonance: defeating a powerful combatant grants 7% increased weapon damage and Resist x2 (25% damage resist) for 12.5 seconds. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('f49ca4f83e2c2f9bc8b8fb331ccf58d7.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'great-hunt',
    cat: 'sets',
    name: 'Great Hunt 2 Piece',
    note: 'Resist x1 after grenade final blows',
    info: 'Taken Barrier: grenade final blows briefly reduce the damage you take, granting 10% damage resist (Resist x1). Resist sources do not stack with each other — the highest tier wins.',
    glyph: 'set',
    color: C.set,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'watchtower',
    cat: 'sets',
    name: 'Watchtower (Wildwood 2 Set)',
    note: 'Resist x2 while aiming down sights after a kill',
    info: 'Precision final blows while aiming down sights grant 25% damage resist (Resist x2) until you stop aiming. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('4e2aece7b23761d572a716fa737c5d2d.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'cursed-fist',
    cat: 'sets',
    name: "Cursed Fist (Crota's Memory 2 Set)",
    note: 'Cursed Thrall damage only',
    info: 'Melee final blows trigger a Cursed Thrall explosion, and you passively take 50% less damage from Cursed Thralls.',
    icon: icon('161a3720af72721392e459e6a66f087d.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'radiolaria-breach',
    cat: 'sets',
    name: "Radiolaria Breach (Atheon's Memory 2 Set)",
    note: 'Vex Exploder damage only',
    info: 'Picking up an Orb of Power or taking Radiolaria damage grants Radiolaria Breach: 50% damage resist against Vex Exploder combatants. Losing your shields consumes it to heal you and release a radiolaria burst.',
    icon: icon('0a0c002d2eb7c7687fe93c02143d9c23.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'smoke-jumper',
    cat: 'sets',
    name: 'Smoke Jumper 2 Set',
    note: 'Orb pickup (3 s, rapidly decaying)',
    info: 'Ride Together, Die Together: picking up an Orb of Power grants 40% damage resist. Damage resist rapidly scales down over time for 3 seconds, being most effective within the first 1.5 seconds.',
    icon: icon('e752466e7923c7137927722f38f18550.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.4),
  },
  {
    id: 'swordmaster',
    cat: 'sets',
    name: 'Swordmaster 4 Piece',
    note: 'Resist x4 after blocking (3 s)',
    info: 'Stesso Tempo: blocking damage with a glaive or sword grants Resist x4 (50% damage resist) for 3 seconds once you drop your guard. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('837bdc2b437d0ed6da5d665b59af7ebc.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 4,
  },
  {
    id: 'techeuns-regalia',
    cat: 'sets',
    name: "Techeun's Regalia 4 Set",
    note: 'Stacks from damage, defeats and finishers',
    info: 'Truth to Power: damage, defeats and finishers build stacks that grant damage resist, up to 15% at 999 stacks. 250 = 3.75%, 500 = 7.5%, 750 = 10%.',
    icon: icon('4449e9beedbec136551849b5a8802b35.png'),
    color: C.set,
    kind: 'stacks',
    stacks: { options: [250, 500, 750, 999], initial: 250, input: { min: 1, max: 999, step: 1, label: 'Stacks' } },
    dr: (_state, n) => techeunDr(n),
  },
  {
    id: 'thunderhead',
    cat: 'sets',
    name: 'Thunderhead 2 Set',
    note: 'Close range (<5 m)',
    info: 'License to Thrill: using a grenade or triggering a missile origin trait grants a stack for 15 seconds, up to 10 stacks. It grants 12% damage resist against enemies within 5 metres at x1, +2% per stack, up to 30% at x10.',
    icon: icon('41f83623b1974e71b4e008b6baeb6269.png'),
    color: C.set,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], initial: 1 },
    dr: (_state, n) => (10 + n * 2) / 100,
  },
  {
    id: 'yearning-echo',
    cat: 'sets',
    name: 'Yearning Echo 2 Set',
    note: 'Stacks from pickups',
    info: 'Untold Greed: picking up ammo, Orbs, Elemental pickups or destroying a Tangle grants a stack, up to 100. Damage resist caps at 25 stacks: x5 = 6%, x10 = 9%, x15 = 11%, x20 = 13%, x25 = 15%. Reaching critical health removes 5 stacks.',
    icon: icon('e5e74b200fa0ca8c0a9edc63e62a4559.png'),
    color: C.set,
    kind: 'stacks',
    stacks: { options: [5, 10, 15, 20, 25], initial: 5, input: { min: 1, max: 25, step: 1, label: 'Stacks' } },
    dr: (_state, n) => yearningEchoDr(n),
  },

  /* Exotic armor */
  {
    id: 'acd0-feedback',
    cat: 'exotics',
    name: 'ACD/0 Feedback Fence',
    note: 'Melee damage only; scales with Armor Charge',
    info: 'Melee hits grant Armor Charge. While you have Armor Charge, you take less melee damage from combatants: 23.3% / 46.7% / 70% / 73.3% / 76.7% / 80% at 1–6 charges.',
    icon: icon('d1bef80d66094bfc54384417aac74b04.jpg'),
    color: C.exotic,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5, 6], initial: 1, unit: 'charge' },
    dr: (_state, n) => [0.233, 0.467, 0.7, 0.733, 0.767, 0.8][n - 1],
  },
  {
    id: 'blastwave-striders',
    cat: 'exotics',
    name: 'Blastwave Striders',
    element: 'stasis',
    note: 'Explosive self-damage only',
    info: 'Blastwave Striders passively grant 75% damage resistance against explosive self-damage.',
    icon: icon('2867edb179061ac96f92d4eed1ceffdb.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.75),
  },
  {
    id: 'contraverse-hold',
    cat: 'exotics',
    name: 'Contraverse Hold',
    element: 'void',
    note: 'While overcharging a Void grenade',
    info: 'While overcharging a Void grenade with Chaos Accelerant, Contraverse Hold grants 20% damage resistance.',
    icon: icon('b667fa414b7d70ed4fe8b34296c76cbb.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'gifted-conviction',
    cat: 'exotics',
    name: 'Gifted Conviction',
    element: 'arc',
    note: 'Resist x2–x4 after Jolting enemies (10 s)',
    info: 'The Gift of Certainty: applying Jolt to enemies within 18 metres grants a Resist stack for 10 seconds, up to 3 times. The buff is Resist x2 / x3 / x4 (25% / 40% / 50%). Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('4365fd49261fb81d069d0db10acb9fd4.jpg'),
    color: C.exotic,
    kind: 'stacks',
    stacks: { options: [2, 3, 4], initial: 2, unit: 'tier' },
    resistGrant: true,
  },
  {
    id: 'glorious-charge',
    cat: 'exotics',
    name: 'Glorious Charge (Cuirass of the Falling Star)',
    element: 'arc',
    note: 'Resist x4 for 5 s after Thundercrash',
    info: 'On Thundercrash deactivation you gain 50% damage resist (Resist x4) for 5 seconds. Melee kills while Amplified also grant extra Super energy. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('bd423a4890e05228b89c0835f8b47633.png'),
    color: C.exotic,
    kind: 'toggle',
    resistGrant: 4,
  },
  {
    id: 'icefall-mantle',
    cat: 'exotics',
    name: 'Icefall Mantle',
    element: 'stasis',
    note: '80% during the Glacial Guard cast',
    info: 'With a Stasis Super equipped, Glacial Guard grants maximum Frost Armor. During the cast animation you take 80% less damage from combatants.',
    icon: icon('8c6e9159014b670c7e316aee4b1df3a8.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.8),
  },
  {
    id: 'omnioculus',
    cat: 'exotics',
    name: 'Omnioculus (Invisibility)',
    element: 'void',
    note: 'Resist x4 while invisible',
    info: 'Beyond the Veil: you gain a second Smoke Bomb charge and invisibility grants 50% damage resist (Resist x4). Allies you make invisible gain the same damage resist. Resist sources do not stack with each other — the highest tier wins.',
    icon: icon('9b5e31b72b4c2b7061a7857eba7f8863.jpg'),
    color: C.exotic,
    kind: 'toggle',
    resistGrant: 4,
  },
  {
    id: 'skull-of-dire-ahamkara',
    cat: 'exotics',
    name: 'Skull of Dire Ahamkara',
    element: 'void',
    note: 'During the Nova Bomb cast',
    info: 'Actual Grandeur massively increases damage resist during the Nova Bomb cast: 99.5% at the start, falling to 75% near the end.',
    icon: icon('19137504db8dcd63bb852f5324bbbbb3.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.995),
  },
  {
    id: 'the-stag',
    cat: 'exotics',
    name: 'The Stag',
    note: '25% while standing in your Rift',
    info: 'Allies standing in a Rift you created gain 25% damage resist against combatants. The Solipsism perk Spirit of the Stag has the same effect.',
    icon: icon('0a1199008a6bf59ab699612b7035d79f.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.25),
  },
  {
    id: 'renewal-grasps',
    cat: 'exotics',
    name: 'Renewal Grasps (Duskfields)',
    element: 'stasis',
    note: 'Combatants inside your Duskfield',
    info: 'Combatants inside your Duskfield deal less damage, effectively granting 50% damage reduction against their attacks.',
    icon: icon('4943351eeea32eacd98c50e33c840416.jpg'),
    glyph: 'duskfield',
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'stomp-ee5',
    cat: 'exotics',
    name: 'St0mp-EE5',
    note: 'While airborne',
    info: 'St0mp-EE5 passively grants 30% damage resistance against combatants while airborne.',
    icon: icon('24e61da37158d8c105650edb74ae2bac.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.3),
  },
  {
    id: 'sect-vigor-critical',
    cat: 'exotics',
    name: 'Sect of Vigor — Critical Health',
    note: 'Allies at critical health within 10 m (1 s linger)',
    info: 'Allies at critical health within 10 metres receive 25% damage resistance. The buff lingers for 1 second.',
    icon: icon('c0b21d0520ccaf3db9f6d90d917723d6.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.25),
  },
  {
    id: 'sect-vigor-revive',
    cat: 'exotics',
    name: 'Sect of Vigor — Death / Revive',
    note: 'Ally death 15 s, revive 10 s',
    info: 'When an ally dies you gain 40% damage resistance for 15 seconds; reviving an ally grants 40% for 10 seconds.',
    icon: icon('c0b21d0520ccaf3db9f6d90d917723d6.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.4),
  },
  {
    id: 'wings-of-sacred-dawn',
    cat: 'exotics',
    name: 'Wings of Sacred Dawn',
    element: 'solar',
    note: 'While airborne',
    info: 'Wings of Sacred Dawn grants 15% damage resistance while airborne.',
    icon: icon('97eadd6736bd5146bc28ff6d14bb2d8e.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.15),
  },

  /* Activity modifiers */
  {
    id: 'dreambane',
    cat: 'activity',
    name: 'Dreambane Mods (Shadowkeep)',
    note: '5% per mod against Nightmare bosses',
    info: 'Each Dreambane mod reduces damage from Nightmare Hunt bosses by 5%, up to 25% with 5 mods.',
    icon: icon('73646d8e7de35958aa7e99872168a716.png'),
    color: C.activity,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5], initial: 1 },
    dr: (_state, n) => (5 * n) / 100,
  },
  {
    id: 'resistant-tether',
    cat: 'activity',
    name: 'Resistant Tether (Garden of Salvation)',
    note: '5% per mod while tethered to a Vex cube',
    info: 'While tethered to a Vex Cube each Resistant Tether mod grants 5% damage resist, up to 25% with 5 mods. Enhanced and regular copies do not stack together.',
    icon: icon('c5397c2ef5b14e6458f18489e3729572.png'),
    color: C.activity,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5], initial: 1 },
    dr: (_state, n) => (5 * n) / 100,
  },
  {
    id: 'taken-barrier',
    cat: 'activity',
    name: 'Taken Barrier (Last Wish)',
    note: '20% for 10 s after Taken damage',
    info: 'Taking damage from a Taken combatant grants 20% damage resist for 10 seconds.',
    icon: icon('3f7a1d1700b425302439464cd7aa0c31.png'),
    color: C.activity,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'old-gods-boon',
    cat: 'activity',
    name: "Old Gods' Boon (King's Fall)",
    note: 'While carrying the relic',
    info: "While carrying the King's Fall relic each copy of Old Gods' Boon grants 10% damage resist, up to 40% with 4 copies.",
    icon: icon('8e04bb7e8289305c7da7fcf23dd65612.png'),
    color: C.activity,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4], initial: 1 },
    dr: (_state, n) => (10 * n) / 100,
  },
  {
    id: 'stoic-when-panicked',
    cat: 'activity',
    name: "Stoic when Panicked (Crota's End)",
    note: 'On plates, near totems or carrying the relic',
    info: "While standing on a plate, near a plate or totem, or carrying the Crota's End relic sword, each copy of Stoic when Panicked grants 3% damage resist, up to 15% with 5 copies.",
    icon: icon('0b2819f1fe807f93801d483d0aabcac5.png'),
    color: C.activity,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5], initial: 1 },
    dr: (_state, n) => (3 * n) / 100,
  },
  {
    id: 'glass-cannon',
    cat: 'activity',
    name: 'Glass Cannon',
    note: 'Bugged: reduces damage instead of increasing it',
    info: 'Intended to make you take 50% more damage; currently it grants 50% damage resistance. Bugged, but unlikely to be patched.',
    glyph: 'glass',
    color: C.activity,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'grit',
    cat: 'activity',
    name: 'Grit',
    note: 'Dying grants a stack',
    info: 'Each stack of Grit grants 3% damage resistance, up to 30 stacks (90%).',
    glyph: 'grit',
    color: C.activity,
    kind: 'stacks',
    stacks: { options: Array.from({ length: 30 }, (_, i) => i + 1), initial: 1, input: { min: 1, max: 30, step: 1, label: 'Stacks' } },
    dr: (_state, n) => (3 * n) / 100,
  },
  {
    id: 'shot-caller',
    cat: 'activity',
    name: 'Shot Caller',
    note: '3 rapid precision hits (15 s)',
    info: 'Three rapid precision hits grant 20% damage resistance for 15 seconds.',
    glyph: 'caller',
    color: C.activity,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'stunning-emotes',
    cat: 'activity',
    name: 'Stunning Emotes',
    note: 'Getting 57 kills',
    info: 'The sheet’s own joke entry: getting 57 kills grants 50% damage resistance.',
    glyph: 'emote',
    color: C.activity,
    kind: 'toggle',
    dr: flat(0.5),
  },
];

export const SOURCE_BY_ID = Object.fromEntries(SOURCES.map((source) => [source.id, source]));

/* State helpers */

export const stacksIn = (state, id) => {
  const value = state?.[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : value ? 1 : 0;
};

export const isActive = (source, state) => {
  if (!state) return false;
  if (source.kind === 'stat') return true;
  // The Resist card is on whenever any source grants Resist, even if the
  // manual stack selector is at zero.
  if (source.id === 'resist') return effectiveResist(state) > 0;
  if (source.kind === 'stacks') {
    // Sword Guard is active at 0 Guard Resistance, so "off" is null there.
    if (source.stacks.zeroActive) {
      return typeof state[source.id] === 'number' && Number.isFinite(state[source.id]);
    }
    return stacksIn(state, source.id) > 0;
  }
  return Boolean(state[source.id]);
};

export const isSuperSource = (source) => source.cat === 'supers';

/** True while any Super Ability is selected. */
export const superActive = (state) => SOURCES.some(
  (source) => isSuperSource(source) && isActive(source, state),
);

/** Resist stacks a single source grants while active. */
export const resistGranted = (source, state) => {
  if (!source.resistGrant || !isActive(source, state)) return 0;
  return source.kind === 'stacks' ? stacksIn(state, source.id) : source.resistGrant;
};

/**
 * Resist sources do not stack with each other: the highest tier wins.
 * Manual Resist stacks are included in the comparison.
 */
export const effectiveResist = (state) =>
  SOURCES.reduce((max, source) => Math.max(max, resistGranted(source, state)), stacksIn(state, 'resist'));

export const drOf = (source, state) => {
  if (!source.dr || !isActive(source, state)) return 0;
  return tidy(source.dr(state, stacksIn(state, source.id)));
};

/** The value a card shows, whether or not it is toggled on. */
export const valueAt = (source, state, count) => {
  if (!source.dr) return 0;
  const n = count ?? stacksIn(state, source.id);
  return tidy(source.dr(state, n));
};

const nearest = (options, n) => options.reduce(
  (best, option) => (Math.abs(option - n) < Math.abs(best - n) ? option : best),
  options[0],
);

const clampStep = (n, min, max, step) => {
  const clamped = Math.min(max, Math.max(min, n));
  return Math.min(max, min + Math.round((clamped - min) / step) * step);
};

export const defaults = () => {
  const state = {};
  for (const source of SOURCES) {
    if (source.kind === 'stat') state[source.id] = source.stat.initial;
    else if (source.kind === 'stacks') state[source.id] = source.stacks.zeroActive ? null : 0;
    else state[source.id] = false;
  }
  return state;
};

export const sanitizeState = (raw) => {
  const state = defaults();
  if (!raw || typeof raw !== 'object') return state;

  for (const source of SOURCES) {
    const value = raw[source.id];
    if (source.kind === 'stat') {
      const n = Number(value);
      if (!Number.isFinite(n)) continue;
      const { min, max } = source.stat.input;
      state[source.id] = Math.min(max, Math.max(min, Math.round(n)));
    } else if (source.kind === 'stacks') {
      if (value === null || value === undefined || value === false || value === '') continue;
      const n = Number(value);
      if (!Number.isFinite(n)) continue;
      if (source.stacks.zeroActive && n === 0) {
        state[source.id] = 0;
        continue;
      }
      if (n <= 0) continue;
      if (source.stacks.input) {
        const { min, max, step } = source.stacks.input;
        state[source.id] = clampStep(n, min, max, step);
      } else {
        state[source.id] = nearest(source.stacks.options, n);
      }
    } else if (value === true || value === 1 || value === '1' || value === 'true') {
      state[source.id] = true;
    }
  }

  return state;
};

/** Shield HP granted by the selected Health stat (nearest tier at or below). */
export const shieldHP = (state) => {
  const source = SOURCE_BY_ID['health-stat'];
  const value = Number(state?.[source.id]);
  let index = 0;
  source.stat.options.forEach((option, i) => {
    if (option <= value) index = i;
  });
  return source.stat.shields[index];
};

/* Calculation */

// Health has a built-in 34.5% damage resist against combatants. The sheet's
// "Critical Health" row is that resistance, so it is applied to the health
// pool directly instead of being a toggle.
const HEALTH_DR = 0.345;
const EXCLUDE_VOID_OVERSHIELD = new Set(['void-overshield']);
const NO_EXCLUSIONS = new Set();

const productOf = (rows, exclude) => {
  let product = 1;
  for (const row of rows) {
    if (!row.active || exclude.has(row.id)) continue;
    product *= 1 - row.dr;
  }
  return product;
};

const divide = (hp, product) => (product === 0 ? Infinity : hp / product);

export const compute = (state) => {
  const rows = SOURCES.map((source) => ({
    id: source.id,
    source,
    active: isActive(source, state),
    dr: drOf(source, state),
  }));

  const multiplier = productOf(rows, NO_EXCLUSIONS);
  const totalDR = tidy(1 - multiplier);
  const health = divide(70, (1 - HEALTH_DR) * productOf(rows, EXCLUDE_VOID_OVERSHIELD));
  const shields = divide(shieldHP(state), productOf(rows, EXCLUDE_VOID_OVERSHIELD));
  const overshieldActive = rows.some((row) => row.id === 'void-overshield' && row.active);
  const overshield = overshieldActive ? divide(40, productOf(rows, NO_EXCLUSIONS)) : 0;
  const total = health + shields + overshield;

  const values = {};
  let activeCount = 0;
  for (const row of rows) {
    if (!row.active || row.source.kind === 'stat') continue;
    values[row.id] = row.dr;
    activeCount += 1;
  }

  return {
    rows,
    values,
    activeCount,
    superActive: superActive(state),
    totalDR,
    multiplier,
    ehp: { health, shields, overshield, total },
  };
};

/* Compact share tokens
 *
 * Sparse: 2s<source index base36>[-<value base36>].[next source]...
 * Dense:  2d<base64url bitfield> — one active bit per source, followed by the
 *         value bits for active stack/stat sources. Bits are written LSB
 *         first, so trailing zero padding is harmless.
 *         Version 1 tokens (option indices) are still decoded for old links.
 */

const bitWidth = (count) => Math.max(1, Math.ceil(Math.log2(count)));

const rangeOf = (source) => {
  if (source.kind === 'stat') return [source.stat.input.min, source.stat.input.max];
  if (source.kind === 'stacks') {
    if (source.stacks.input) return [source.stacks.input.min, source.stacks.input.max];
    return [source.stacks.options[0], source.stacks.options[source.stacks.options.length - 1]];
  }
  return null;
};

const valueOf = (source, state) => (
  source.kind === 'stat' ? Number(state[source.id]) : stacksIn(state, source.id)
);

const activeEntries = (state) => {
  const entries = [];
  SOURCES.forEach((source, index) => {
    if (source.kind === 'stat') {
      entries.push([index, valueOf(source, state)]);
      return;
    }
    if (!isActive(source, state)) return;
    entries.push([index, source.kind === 'stacks' ? valueOf(source, state) : null]);
  });
  return entries;
};

const hasCustomState = (state) => {
  const stat = SOURCE_BY_ID['health-stat'];
  if (Number(state[stat.id]) !== stat.stat.initial) return true;
  return SOURCES.some((source) => source.kind !== 'stat' && isActive(source, state));
};

const toBase64Url = (big) => {
  if (big === 0n) return '';
  let hex = big.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  let binary = '';
  for (let i = 0; i < hex.length; i += 2) binary += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (token) => {
  let base64 = token.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  const binary = atob(base64);
  let big = 0n;
  for (let i = 0; i < binary.length; i += 1) big = (big << 8n) | BigInt(binary.charCodeAt(i));
  return big;
};

const encodeSparse = (entries) => entries
  .map(([index, value]) => (value == null ? index.toString(36) : `${index.toString(36)}-${value.toString(36)}`))
  .join('.');

const encodeDense = (state) => {
  let bits = 0n;
  let position = 0n;
  for (const source of SOURCES) {
    // The Resist card is on whenever a source grants Resist, even with zero
    // manual stacks; encode only the manual selection so the value stays in range.
    const active = source.kind === 'stat'
      || (source.id === 'resist' ? stacksIn(state, source.id) > 0 : isActive(source, state));
    if (active) bits |= 1n << position;
    position += 1n;
    if (!active || source.kind === 'toggle') continue;
    const [min, max] = rangeOf(source);
    const width = BigInt(bitWidth(max - min + 1));
    bits |= BigInt(valueOf(source, state) - min) << position;
    position += width;
  }
  return toBase64Url(bits);
};

const decodeSparse = (payload) => {
  const state = defaults();
  if (!payload) return state;
  for (const entry of payload.split('.')) {
    if (!entry) continue;
    const [rawIndex, rawValue] = entry.split('-');
    const source = SOURCES[parseInt(rawIndex, 36)];
    if (!source) continue;
    if (source.kind === 'stat' || source.kind === 'stacks') {
      state[source.id] = rawValue == null ? 0 : parseInt(rawValue, 36);
    } else {
      state[source.id] = true;
    }
  }
  return state;
};

const decodeDense = (payload) => {
  const state = defaults();
  if (!payload) return state;
  const bits = fromBase64Url(payload);
  let position = 0n;
  for (const source of SOURCES) {
    const active = ((bits >> position) & 1n) === 1n;
    position += 1n;
    if (!active) continue;
    if (source.kind === 'stat' || source.kind === 'stacks') {
      const [min, max] = rangeOf(source);
      const width = BigInt(bitWidth(max - min + 1));
      state[source.id] = min + Number((bits >> position) & ((1n << width) - 1n));
      position += width;
    } else {
      state[source.id] = true;
    }
  }
  return state;
};

// Version 1 stored stack option indices instead of values.
const decodeSparseV1 = (payload) => {
  const state = defaults();
  if (!payload) return state;
  for (const entry of payload.split('.')) {
    if (!entry) continue;
    const [rawIndex, rawOption] = entry.split('-');
    const source = SOURCES[parseInt(rawIndex, 36)];
    if (!source) continue;
    if (source.kind === 'stacks') {
      const option = rawOption == null ? 0 : parseInt(rawOption, 36);
      state[source.id] = source.stacks.options[Math.min(option, source.stacks.options.length - 1)];
    } else {
      state[source.id] = true;
    }
  }
  return state;
};

const decodeDenseV1 = (payload) => {
  const state = defaults();
  if (!payload) return state;
  const bits = fromBase64Url(payload);
  let position = 0n;
  for (const source of SOURCES) {
    const active = ((bits >> position) & 1n) === 1n;
    position += 1n;
    if (!active) continue;
    if (source.kind === 'stacks') {
      const width = BigInt(bitWidth(source.stacks.options.length));
      const option = Number((bits >> position) & ((1n << width) - 1n));
      state[source.id] = source.stacks.options[Math.min(option, source.stacks.options.length - 1)];
      position += width;
    } else {
      state[source.id] = true;
    }
  }
  return state;
};

/** Encode the active state as the shortest of the two token formats. */
export const encodeShare = (state) => {
  if (!hasCustomState(state)) return '';
  const entries = activeEntries(state);
  const sparse = `2s${encodeSparse(entries)}`;
  const dense = `2d${encodeDense(state)}`;
  return dense.length <= sparse.length ? dense : sparse;
};

/** Decode a compact token, or a legacy JSON-base64 token. Null when invalid. */
export const decodeShare = (token) => {
  if (!token) return defaults();
  if (token.startsWith('2s')) return sanitizeState(decodeSparse(token.slice(2)));
  if (token.startsWith('2d')) return sanitizeState(decodeDense(token.slice(2)));
  if (token.startsWith('1s')) return sanitizeState(decodeSparseV1(token.slice(2)));
  if (token.startsWith('1d')) return sanitizeState(decodeDenseV1(token.slice(2)));

  try {
    const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (payload?.s) return sanitizeState(payload.s);
  } catch {
    // Not a legacy token.
  }
  return null;
};

export const formulas = { modPoly, resistPoly, poly25, poly15 };
