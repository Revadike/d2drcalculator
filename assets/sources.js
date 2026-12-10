/**
 * Damage Resist Calculator: data, formulas and state helpers.
 *
 * This file is the site's source of truth. Values and interactions were
 * transcribed from the community "Destiny 2 Damage Resist Calculator" sheet
 * and corrected against the Destiny Data Compendium. The files in `docs/` are
 * reference material only; the website never reads them.
 */

const ICON_BASE = 'https://www.bungie.net/common/destiny2_content/icons/';
const icon = (file) => `${ICON_BASE}${file}`;

/** Colours sampled from the public sheet. */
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

/* Classes and subclasses (the group filter facets) */

export const CLASSES = [
  { id: 'hunter', name: 'Hunter', icon: icon('05e32a388d9a65a0ef59b2193eee2db4.png') },
  { id: 'titan', name: 'Titan', icon: icon('46a19ddd00d0f6ca822230943103b54a.png') },
  { id: 'warlock', name: 'Warlock', icon: icon('e4006d9a8fe167bd7e83193d7601c89a.png') },
];

export const SUBCLASSES = [
  { id: 'arc', name: 'Arc', icon: icon('24932build_arc0.v2.png'), color: C.arc },
  { id: 'solar', name: 'Solar', icon: icon('24421build_thermal0.v2.png'), color: C.solar },
  { id: 'void', name: 'Void', icon: icon('23462build_void0.v2.png'), color: C.void },
  { id: 'stasis', name: 'Stasis', icon: icon('20902build_stasis0.v2.png'), color: C.stasis },
  { id: 'strand', name: 'Strand', icon: icon('26104build_strand0.v2.png'), color: C.strand },
  {
    id: 'prismatic',
    name: 'Prismatic',
    icon: icon('4647800a51389db133279a8ccf87f8be.png'),
    color: C.prismatic,
    classIcons: {
      hunter: icon('fab506e62fa4f188bfe2fb6d56b39614.png'),
      titan: icon('c1740d829e62afc40a9e57af4e3cad4c.png'),
      warlock: icon('652406349e99e3db0c3198f78af4eeae.png'),
    },
  },
];

/** Class-specific subclass names, used for the icon tooltips. */
export const SUBCLASS_NAMES = {
  hunter: { arc: 'Arcstrider', solar: 'Gunslinger', void: 'Nightstalker', stasis: 'Revenant', strand: 'Threadrunner', prismatic: 'Prismatic Hunter' },
  titan: { arc: 'Striker', solar: 'Sunbreaker', void: 'Sentinel', stasis: 'Behemoth', strand: 'Berserker', prismatic: 'Prismatic Titan' },
  warlock: { arc: 'Stormcaller', solar: 'Dawnblade', void: 'Voidwalker', stasis: 'Shadebinder', strand: 'Broodweaver', prismatic: 'Prismatic Warlock' },
};

export const CATEGORIES = [
  { id: 'general', name: 'General', glyph: 'shield', color: C.neutral, blurb: 'Global PvE rules, enemy debuffs and Resist stacks' },
  { id: 'subclass', name: 'Subclass & Abilities', glyph: 'spark', color: C.arc, blurb: 'Aspects, fragments and class abilities', facets: ['class', 'element'] },
  { id: 'mods', name: 'Armor Mods', glyph: 'mod', color: C.mod, blurb: 'Chest resistance mods and class armor mods' },
  { id: 'artifact', name: 'Artifact Perks', glyph: 'artifact', color: C.artifact, blurb: 'Seasonal artifact resistance perks' },
  { id: 'sets', name: 'Armor Sets', glyph: 'set', color: C.set, blurb: '2-piece and 4-piece set bonuses' },
  { id: 'exotics', name: 'Exotic Armor', glyph: 'armor', color: C.exotic, blurb: 'Exotic armor perks', facets: ['class'] },
  { id: 'weapons', name: 'Exotic Weapons', glyph: 'weapon', color: C.weapon, blurb: 'Weapon-granted resistance' },
  { id: 'origin', name: 'Origin Traits', glyph: 'trait', color: C.origin, blurb: 'Weapon origin traits' },
  { id: 'guards', name: 'Guards & Blocking', glyph: 'guard', color: C.guard, blurb: 'Glaive, sword and shield guards' },
  { id: 'supers', name: 'Supers', glyph: 'super', color: C.super, blurb: 'Super Ability resistance, grouped by element', facets: ['class', 'element'] },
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

/**
 * Super Ability resistance against combatants. Guardians in a Super already
 * have 80% DR (60% for Golden Gun) in PvE, and that scalar stacks on top of
 * the PvP Super resistance: PvE DR = 1 - (1 - PvP DR) * 0.2 (0.4 for Golden
 * Gun). The DDC derives its PvE column the same way but rounds it, so only
 * Thundercrash (85%), Chaos Reach (91%) and Stormtrance (91.6%) visibly differ
 * from the sheet's 90% / 80%.
 */
const superDR = (name, element, pvp, scalar = 0.2) => {
  const dr = 1 - (1 - pvp) * scalar;
  const percent = Math.round(dr * 1000) / 10;
  return {
    note: `${element} · ${percent}% Super DR`,
    info: `${name} grants ${percent}% damage resistance against combatants while the Super is active.`,
    dr: flat(dr),
  };
};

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
    code: 'bp',
    cat: 'general',
    name: 'Base PvE DR',
    note: 'Always active in PvE instances',
    info: 'Every player gets a universal 30% PvE damage resistance against combatants. It is separate from the 34.1% health DR, which only covers the red health bar, not shields.',
    detail: 'Left off by default because every build has it. The ~237 baseline excludes it; enabling it scales EHP by ×1.43 (≈338 at the default Health Stat).',
    glyph: 'shield',
    color: C.neutral,
    kind: 'toggle',
    dr: flat(0.3),
  },
  {
    id: 'health-stat',
    code: 'hs',
    cat: 'general',
    name: 'Health Stat',
    note: 'Bonus shield HP above the 130 base',
    info: 'Every Guardian has 130 base shields against combatants. Only Health stat points above 100 add shield HP, up to +20 at 200 (110 = +4, 120 = +7.3, 130 = +10.1, 140 = +12.4, 150 = +14.2, 160 = +15.8, 170 = +17, 180 = +18.1, 190 = +19.1, 200 = +20). Health itself stays at 70 HP with its built-in 34.1% damage resist; Health Stat does not change that.',
    detail: 'The 130 base shields are always part of Shield EHP, so the card only adds the Health Stat bonus. The 34.1% damage resist is intrinsic to the 70 HP health pool, so it is always included in health EHP rather than being a separate source.',
    glyph: 'vitals',
    icon: icon('717b8b218cc14325a54869bef21d2964.png'),
    color: C.neutral,
    kind: 'stat',
    stat: {
      options: [100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200],
      labels: ['≤100', '110', '120', '130', '140', '150', '160', '170', '180', '190', '200'],
      bonus: [0, 4, 7.3, 10.1, 12.4, 14.2, 15.8, 17, 18.1, 19.1, 20],
      initial: 0,
      input: { min: 0, max: 200, step: 10, label: 'Value' },
    },
  },
  {
    id: 'class-stat-overshield',
    code: 'cso',
    cat: 'general',
    name: 'Class Stat',
    note: 'Overshield HP on class ability use',
    info: 'From 101 to 200 Class stat, each point above 100 adds 0.4 overshield HP, up to 40 HP at 200 Class stat. Using your Class Ability grants the overshield: it lasts 5 seconds for Thruster, Dodge and Air Move, and 10 seconds for Barricade and Rift. The overshield has 25% damage resist, so 200 Class stat gives about 53 effective HP.',
    detail: 'The overshield only exists for a few seconds after you use your Class Ability, so the card counts it as up; set Class Stat to 100 or lower to leave it out. It stacks with other overshields, such as Void Overshield and Turnabout.',
    glyph: 'vitals',
    icon: icon('7eb845acb5b3a4a9b7e0b2f05f5c43f1.png'),
    color: C.neutral,
    kind: 'stat',
    stat: { initial: 0, input: { min: 0, max: 200, step: 1, label: 'Value' } },
    overshield: (_state, n) => 0.4 * Math.max(0, n - 100),
    shieldOnly: true,
    dr: flat(0.25),
  },
  {
    id: 'exhaust',
    code: 'exh',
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
    id: 'sever',
    code: 'sev',
    cat: 'general',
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
    id: 'resist',
    code: 'res',
    cat: 'general',
    name: 'Resist',
    note: 'Generic Resist tiers',
    info: 'The generic Resist tiers: x1 = 10%, x2 = 25%, x3 = 40%, x4 = 50%. Resist sources do not stack; the calculator keeps the highest tier. Resist also lowers Spark of Resistance, Facet of Protection and Frost Armor.',
    detail: 'In-game the surviving tier depends on the source: Emergency Reinforcement, Wildwood 2pc and Ferropotent 2pc only apply over a weaker Resist, while most other sources simply overwrite the active tier, even a higher one. Bushido 4pc should also extend the active Resist by 2 seconds per hit.',
    glyph: 'resist',
    color: C.resist,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4], initial: 1 },
    dr: (state) => tidy(resistPoly(effectiveResist(state))),
  },

  /* Armor mods */
  {
    id: 'concussive',
    code: 'con',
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
    code: 'er',
    cat: 'mods',
    name: 'Emergency Reinforcement',
    note: 'Resist x1 when shields break (3+ Armor Charge)',
    info: 'When your shields break at 3 or more Armor Charge, you gain Resist x1 (10% damage reduction) for 6–15 seconds depending on the charges spent. Resist sources do not stack; the calculator keeps the highest tier. It is a chest armor mod, so it uses one of the three chest mod slots.',
    detail: 'In-game it only applies while no stronger Resist is active.',
    icon: icon('270088b5b11f0bf479e9c86ec8730c84.png'),
    color: C.mod,
    kind: 'toggle',
    chestMod: true,
    resistGrant: 1,
  },
  {
    id: 'melee-res',
    code: 'mr',
    cat: 'mods',
    name: 'Melee Resistance',
    note: 'Point-blank damage (≤5 m)',
    info: 'Reduces incoming damage from combatants within 5 metres by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: Thrall swarms, husks and boss stomps.',
    icon: icon('46520f0b4fefc0270823d0b968270142.png'),
    color: C.mod,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'sniper-res',
    code: 'sr',
    cat: 'mods',
    name: 'Sniper Resistance',
    note: 'Long-range damage (≥30 m)',
    info: 'Reduces incoming damage from combatants 30 metres away or farther by 15% / 25% / 30% with 1 / 2 / 3 mods equipped.',
    detail: 'Common sources: hobgoblins and snipers past 30 m.',
    icon: icon('940545b1b27bab39eb6fbf059d26b0bc.png'),
    color: C.mod,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'arc-res',
    code: 'ar',
    cat: 'mods',
    name: 'Arc Resistance',
    element: 'arc',
    note: 'Arc damage',
    info: 'Reduces incoming Arc damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped. Arc mods stack with each other, but a hit only has one element, so other elemental mods only count when they are stronger.',
    detail: 'Common sources: Fallen captains, Hive boomers and Vex slap rifles.',
    icon: icon('0c4e6d5a8075541730cd1cfc9f51d743.png'),
    color: C.arc,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'solar-res',
    code: 'sor',
    cat: 'mods',
    name: 'Solar Resistance',
    element: 'solar',
    note: 'Solar damage',
    info: 'Reduces incoming Solar damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped. Solar mods stack with each other, but a hit only has one element, so other elemental mods only count when they are stronger.',
    detail: 'Common sources: Cabal, Hive wizards and Vex hobgoblins.',
    icon: icon('fe0331978affdc68f1825a8a94e444c9.png'),
    color: C.solar,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'void-res',
    code: 'vr',
    cat: 'mods',
    name: 'Void Resistance',
    element: 'void',
    note: 'Void damage',
    info: 'Reduces incoming Void damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped. Void mods stack with each other, but a hit only has one element, so other elemental mods only count when they are stronger.',
    detail: 'Common sources: Taken axions, Vex torch hammers and Hive shredders.',
    icon: icon('8853c3d7173e560ba83042c7f7530f62.png'),
    color: C.void,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'stasis-res',
    code: 'str',
    cat: 'mods',
    name: 'Stasis Resistance',
    element: 'stasis',
    note: 'Stasis damage',
    info: 'Reduces incoming Stasis damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped. Stasis mods stack with each other, but a hit only has one element, so other elemental mods only count when they are stronger.',
    detail: 'Common sources: Dread subjugators and Stasis crystals.',
    icon: icon('56282a5ac5bee149d290efd6307ce145.png'),
    color: C.stasis,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'strand-res',
    code: 'sre',
    cat: 'mods',
    name: 'Strand Resistance',
    element: 'strand',
    note: 'Strand damage',
    info: 'Reduces incoming Strand damage from combatants by 15% / 25% / 30% with 1 / 2 / 3 mods equipped. Strand mods stack with each other, but a hit only has one element, so other elemental mods only count when they are stronger.',
    detail: 'Common sources: Dread weavers and Strand attacks.',
    icon: icon('edafced0aeee7c1c9c2a6bd7b16b31ed.png'),
    color: C.strand,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => modPoly(n),
  },
  {
    id: 'proximity-ward',
    code: 'pw',
    cat: 'mods',
    name: 'Proximity Ward',
    note: '200 HP overshield during a finisher',
    info: 'Class armor mod: grants a 200 HP overshield for the duration of a finisher.',
    icon: icon('5b49f23b04016f6429247feed47944d8.png'),
    color: C.mod,
    kind: 'toggle',
    overshield: 200,
  },

  /* Artifact */
  {
    id: 'energy-diffusion',
    code: 'ed',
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
    code: 'pa',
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
    code: 'arm',
    cat: 'artifact',
    name: 'Armorsmith',
    note: 'Resist x1 after breaking a shield (6 s)',
    info: 'Breaking a combatant shield or performing a finisher grants 10% damage resist (Resist x1) for 6 seconds, plus 100% increased melee damage. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x1 tier overwrites the active Resist tier, even a higher one.',
    icon: icon('f48754b849cbc1b813ea2d078e36ed0c.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'sustained-fire',
    code: 'sf',
    cat: 'artifact',
    name: 'Sustained Fire',
    note: 'Resist x2 after 10 auto rifle hits (6 s)',
    info: 'Scoring 10 auto rifle hits within 1.5 seconds of each against a single combatant grants 25% damage resist (Resist x2) for 6 seconds. Support autos trigger it by healing allies. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x2 tier overwrites the active Resist tier, even a higher one.',
    icon: icon('3485c4751f37951002170d05c4468a87.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'heavy-ordnance',
    code: 'ho',
    cat: 'artifact',
    name: 'Heavy Ordnance Regeneration',
    note: 'Resist x2 after sustained heavy damage (10.5 s)',
    info: 'Scoring 8 machine gun hits or 2 rocket launcher hits within 7 seconds grants 25% damage resist (Resist x2) for 10.5 seconds. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x2 tier overwrites the active Resist tier, even a higher one.',
    icon: icon('d1e477b155ded312541855d8dc482084.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'shoulder-to-shoulder',
    code: 'sts',
    cat: 'artifact',
    name: 'Shoulder to Shoulder',
    note: 'Resist x2 after precision hits near allies (3 s)',
    info: 'Scoring multiple precision hits within 3 seconds while within 15 metres of two allies grants 25% damage resist (Resist x2) for 3 seconds, extended to 5 seconds when retriggered. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x2 tier overwrites the active Resist tier, even a higher one.',
    icon: icon('50d5aacb8e5ea334f20e6effb16c669d.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'total-carnage',
    code: 'tc',
    cat: 'artifact',
    name: 'Total Carnage',
    note: 'Resist x2 after an Elite+ finisher (11 s)',
    info: 'Finishing an Elite or stronger combatant restores 100 HP, starts health regeneration and grants 25% damage resist (Resist x2) for 11 seconds. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x2 tier overwrites the active Resist tier, even a higher one.',
    icon: icon('3645b62e3dbf97f12a6dac5b7ed52549.png'),
    color: C.artifact,
    kind: 'toggle',
    resistGrant: 2,
  },

  /* Subclass & abilities */
  {
    id: 'barricade-cast',
    code: 'bc',
    cat: 'subclass',
    name: 'Barricade (Cast Animation)',
    note: 'Only during the placement animation',
    info: 'Placing a Barricade grants 80% damage reduction while the placement animation plays.',
    icon: icon('44389de78b61efe84346a87ed55a5f80.jpg'),
    color: C.neutral,
    kind: 'toggle',
    dr: flat(0.8),
  },
  {
    id: 'rift-cast',
    code: 'rc',
    cat: 'subclass',
    name: 'Rift (Cast Animation)',
    note: 'Only during the placement animation',
    info: 'Placing a Rift grants 20% damage reduction while the placement animation plays.',
    icon: icon('21c913ded4a635f654ee47bed3d780be.jpg'),
    color: C.neutral,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'barricade-splash',
    code: 'bs',
    cat: 'subclass',
    name: 'Barricade (Splash Damage)',
    note: 'While behind a barricade',
    info: 'Standing behind a Barricade reduces incoming splash damage by 80%.',
    icon: icon('44389de78b61efe84346a87ed55a5f80.jpg'),
    color: C.neutral,
    kind: 'toggle',
    dr: flat(0.8),
  },
  {
    id: 'amplified',
    code: 'amp',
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
    code: 'fs',
    cat: 'subclass',
    name: 'Flow State',
    element: 'arc',
    note: 'During the dodge animation while Amplified',
    info: 'While Amplified, dodging grants 32% damage resistance against combatants during the dodge animation. It still works inside a Super Ability, but drops to 10%.',
    icon: icon('83c6b789cfbe88a92f1d247ebf4ff62f.jpg'),
    color: C.arc,
    kind: 'toggle',
    worksInSuper: true,
    dr: (state) => (superActive(state) ? 0.1 : 0.32),
  },
  {
    id: 'juggernaut-enemy',
    code: 'je',
    cat: 'subclass',
    name: 'Juggernaut Shield (Enemy DR)',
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
    code: 'js',
    cat: 'subclass',
    name: 'Juggernaut Shield (Splash DR)',
    element: 'arc',
    note: 'While the Juggernaut shield is active',
    info: 'The Juggernaut frontal shield grants 60% splash damage resist while it is active.',
    icon: icon('046dc9f5d7a897b38d12a05ab837f5c7.jpg'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.6),
  },
  {
    id: 'juggernaut-overshield',
    code: 'jo',
    cat: 'subclass',
    name: 'Juggernaut Shield (Overshield)',
    element: 'arc',
    note: '50 HP frontal shield · 33% DR while Amplified',
    info: 'Sprinting above ~4 m/s with full Class Ability Energy raises a 50 HP frontal overshield. While Amplified it takes 33% less damage, about 75 effective HP on its own. The shield absorbs the hit that breaks it, then depletes your Class Ability Energy.',
    detail: 'The overshield stacks with other overshields.',
    icon: icon('046dc9f5d7a897b38d12a05ab837f5c7.jpg'),
    color: C.arc,
    kind: 'toggle',
    overshield: 50,
    shieldOnly: true,
    affectedBy: ['amplified'],
    dr: (state) => (state.amplified ? 0.33 : 0),
  },
  {
    id: 'spark',
    code: 'spa',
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
    code: 'sb',
    cat: 'subclass',
    name: 'Speed Booster',
    element: 'arc',
    note: 'Sprinting while Amplified (2 s linger)',
    info: 'While Amplified, sprinting for 2.5 seconds grants Speed Booster: 15% damage resist against combatants. It lingers for 2 seconds after you stop sprinting.',
    icon: icon('DestinyDamageTypeDefinition_092d066688b879c807c3b460afdd61e6.png'),
    color: C.arc,
    kind: 'toggle',
    dr: flat(0.15),
  },
  {
    id: 'tempest-strike',
    code: 'ts',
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
    code: 'thu',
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
    code: 'cons',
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
    code: 'unb',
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
    code: 'vo',
    cat: 'subclass',
    name: 'Void Overshield',
    element: 'void',
    note: '45 HP · 70% DR on its own HP',
    info: 'A Void Overshield has up to 45 HP and lasts 10 seconds (15 with Echo of Persistence). Its HP takes 70% less damage from combatants, so it has 150 effective HP (45 ÷ 0.3). The resistance protects only the overshield, so it is not part of your damage resistance.',
    detail: 'Overshields stack with each other; damage drains the oldest layer first (first in, first out). Damage dealt to an overshield does not stop health regeneration.',
    icon: icon('9aa4002a8b199d7b8c1444d6f0aec030.png'),
    color: C.void,
    kind: 'toggle',
    overshield: 45,
    shieldOnly: true,
    dr: flat(0.7),
  },
  {
    id: 'healing-rift',
    code: 'hr',
    cat: 'subclass',
    name: 'Healing Rift',
    element: 'solar',
    note: '15 HP overshield while at full health',
    info: 'A Healing Rift restores 40 HP per second in a 5 metre radius for 15 seconds. While you are at full health it also generates 3 overshield HP per second, up to 15 HP. A Void Overshield prevents the overshield from forming.',
    detail: 'Standing in a Healing Rift counts as having an overshield for perk interactions.',
    icon: icon('21c913ded4a635f654ee47bed3d780be.jpg'),
    color: C.solar,
    kind: 'toggle',
    overshield: 15,
    blockedBy: ['void-overshield'],
  },
  {
    id: 'frost-armor',
    code: 'fa',
    cat: 'subclass',
    name: 'Frost Armor',
    element: 'stasis',
    note: '1/7 of the maximum per stack; 6–7 need Whisper of Rime',
    info: 'Layered Stasis matter that grants up to 50% damage resist at 7 stacks. Each stack grants 1/7 of the maximum: 7.14% per stack, or 35.7% at 5 stacks. Whisper of Rime raises the cap from 5 to 7 stacks.',
    detail: 'Resist stacks lower the 7-stack maximum by 8% each (x1 = 42%, x4 = 18%). While Woven Mail is active the maximum is 30%, reduced by a further 2% per Resist stack. Frost Armor keeps working inside a Super Ability, where the maximum drops to 30% and loses 2.5% per Resist stack (x1 = 27.5%, x2 = 25%, x3 = 22.5%, x4 = 20%).',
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
    code: 'ws',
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
    code: 'cry',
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
    code: 'sha',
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
    code: 'fls',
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
    id: 'weavewalk',
    code: 'wea',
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
    code: 'wm',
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
    code: 'fop',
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
    code: 'tra',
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
    code: 'sfoh',
    cat: 'supers',
    name: 'Fists of Havoc',
    element: 'arc',
    ...superDR('Fists of Havoc', 'Arc', 0.58),
    icon: icon('82b4516a8c90dd9f4ad0f8b48d737404.png'),
    color: C.arc,
    kind: 'toggle',
  },
  {
    id: 'super-thundercrash',
    code: 'st',
    cat: 'supers',
    name: 'Thundercrash',
    element: 'arc',
    ...superDR('Thundercrash', 'Arc', 0.25),
    info: 'Thundercrash grants 85% damage resistance against combatants while the Super is active. The DDC PvE column rounds this to 90%, but its own PvP-derived formula gives 85% from the listed 25% PvP value.',
    icon: icon('adb140aba83a6c14345852531d4ee2e0.png'),
    color: C.arc,
    kind: 'toggle',
  },
  {
    id: 'super-storms-edge',
    code: 'sse',
    cat: 'supers',
    name: "Storm's Edge",
    element: 'arc',
    ...superDR("Storm's Edge", 'Arc', 0.45),
    icon: icon('515dafc7f95e310e26bf3189f640231c.png'),
    color: C.arc,
    kind: 'toggle',
  },
  {
    id: 'super-chaos-reach',
    code: 'scr',
    cat: 'supers',
    name: 'Chaos Reach',
    element: 'arc',
    ...superDR('Chaos Reach', 'Arc', 0.55),
    info: 'Chaos Reach grants 91% damage resistance against combatants while the Super is active. The DDC PvE column still lists 80%, but its own PvP-derived formula gives 91% from the listed 55% PvP value.',
    icon: icon('b54195b2d82a31ae970ca85fb7fb0be7.png'),
    color: C.arc,
    kind: 'toggle',
  },
  {
    id: 'super-stormtrance',
    code: 'ss',
    cat: 'supers',
    name: 'Stormtrance',
    element: 'arc',
    ...superDR('Stormtrance', 'Arc', 0.58),
    info: 'Stormtrance grants 91.6% damage resistance against combatants while the Super is active. The DDC PvE column still lists 80%, but its own PvP-derived formula gives 91.6% from the listed 58% PvP value.',
    icon: icon('91babfb6e6c4a0c410ad510f6e17783b.png'),
    color: C.arc,
    kind: 'toggle',
  },
  {
    id: 'super-arc-staff',
    code: 'sas',
    cat: 'supers',
    name: 'Arc Staff',
    element: 'arc',
    ...superDR('Arc Staff', 'Arc', 0.53),
    icon: icon('405818134f0a18fb09afb2dcae6714c3.png'),
    color: C.arc,
    kind: 'toggle',
  },
  {
    id: 'super-gathering-storm',
    code: 'sgs',
    cat: 'supers',
    name: 'Gathering Storm',
    element: 'arc',
    ...superDR('Gathering Storm', 'Arc', 0.49),
    icon: icon('edf23f2e6951efcab4c4b10630b6f7c4.png'),
    color: C.arc,
    kind: 'toggle',
  },
  {
    id: 'super-hammer-of-sol',
    code: 'shos',
    cat: 'supers',
    name: 'Hammer of Sol',
    element: 'solar',
    ...superDR('Hammer of Sol', 'Solar', 0.51),
    icon: icon('9d1fd669f61cce4abd35dbefd22ba90c.png'),
    color: C.solar,
    kind: 'toggle',
  },
  {
    id: 'super-burning-maul',
    code: 'sbm',
    cat: 'supers',
    name: 'Burning Maul',
    element: 'solar',
    ...superDR('Burning Maul', 'Solar', 0.53),
    icon: icon('a0391bd2a8cf73c58cec261961db0136.png'),
    color: C.solar,
    kind: 'toggle',
  },
  {
    id: 'super-daybreak',
    code: 'sd',
    cat: 'supers',
    name: 'Daybreak',
    element: 'solar',
    ...superDR('Daybreak', 'Solar', 0.51),
    icon: icon('e4957e5c8e58bc38e379105fc46d6b5f.png'),
    color: C.solar,
    kind: 'toggle',
  },
  {
    id: 'super-blade-barrage',
    code: 'sbb',
    cat: 'supers',
    name: 'Blade Barrage',
    element: 'solar',
    ...superDR('Blade Barrage', 'Solar', 0.49),
    icon: icon('268a6f8be45955e8bb698ae624f63eb3.png'),
    color: C.solar,
    kind: 'toggle',
  },
  {
    id: 'golden-gun',
    code: 'gg',
    cat: 'supers',
    name: 'Golden Gun',
    element: 'solar',
    ...superDR('Golden Gun', 'Solar', 0, 0.4),
    info: 'Golden Gun grants 60% damage resistance while the Super is active. It is the only Super with a 0.4 PvE scalar instead of 0.2, so it has the lowest Super resistance.',
    icon: icon('e19ebe4d56d6f95d582703f6b481813f.png'),
    color: C.solar,
    kind: 'toggle',
  },
  {
    id: 'knock-em-down',
    code: 'ked',
    cat: 'supers',
    name: "Golden Gun (Knock 'Em Down)",
    element: 'solar',
    note: 'Deadshot Golden Gun only',
    info: "Knock 'Em Down gives Deadshot Golden Gun 15% extra damage resist on top of Golden Gun's 60%, for 66% total. Marksman Golden Gun instead gets a longer duration.",
    icon: icon('01a74478066a61232e0eb0d71d56d89c.jpg'),
    color: C.solar,
    kind: 'toggle',
    requires: 'golden-gun',
    super: false,
    dr: flat(0.15),
  },
  {
    id: 'well-of-radiance',
    code: 'wor',
    cat: 'supers',
    name: 'Well of Radiance',
    element: 'solar',
    note: 'Inside the Well',
    info: 'Standing inside a Well of Radiance grants 20% damage resistance against rank-and-file, elite and champion combatants.',
    icon: icon('a4647b0aac6c44819a83165fcff9e675.png'),
    color: C.solar,
    kind: 'toggle',
    super: false,
    dr: flat(0.2),
  },
  {
    id: 'well-vs-bosses',
    code: 'wvb',
    cat: 'supers',
    name: 'Well of Radiance (Bosses)',
    element: 'solar',
    note: 'Inside the Well, against bosses',
    info: 'The extra damage resistance Well of Radiance provides against minibosses and bosses: 10%.',
    icon: icon('a4647b0aac6c44819a83165fcff9e675.png'),
    color: C.solar,
    kind: 'toggle',
    super: false,
    dr: flat(0.1),
  },
  {
    id: 'song-of-flame',
    code: 'sof',
    cat: 'supers',
    name: 'Song of Flame (Allies)',
    element: 'solar',
    note: 'Near a Song of Flame Warlock',
    info: 'Allies within 15 metres of a Song of Flame Warlock gain 30% damage resist. The caster has 90% damage resistance while the Super is active; use the Caster card for that.',
    icon: icon('ed2e5deb9b67c0120468ee136f98f2b2.png'),
    color: C.solar,
    kind: 'toggle',
    super: false,
    dr: flat(0.3),
  },
  {
    id: 'song-of-flame-caster',
    code: 'sofc',
    cat: 'supers',
    name: 'Song of Flame (Caster)',
    element: 'solar',
    ...superDR('Song of Flame (Caster)', 'Solar', 0.5),
    info: 'The Song of Flame caster has 90% damage resistance against combatants while the Super is active. The DDC lists its PvP value as ~50% (unconfirmed).',
    icon: icon('ed2e5deb9b67c0120468ee136f98f2b2.png'),
    color: C.solar,
    kind: 'toggle',
  },
  {
    id: 'super-nova-bomb-vortex',
    code: 'snbv',
    cat: 'supers',
    name: 'Nova Bomb: Vortex',
    element: 'void',
    ...superDR('Nova Bomb: Vortex', 'Void', 0.49),
    icon: icon('e9dc1cc0179cda4d2445845cf8992a7e.png'),
    color: C.void,
    kind: 'toggle',
  },
  {
    id: 'super-nova-bomb-cataclysm',
    code: 'snbc',
    cat: 'supers',
    name: 'Nova Bomb: Cataclysm',
    element: 'void',
    ...superDR('Nova Bomb: Cataclysm', 'Void', 0.49),
    icon: icon('b1efa0eaa710653d85e2fcf5321047fb.png'),
    color: C.void,
    kind: 'toggle',
  },
  {
    id: 'super-nova-warp',
    code: 'snw',
    cat: 'supers',
    name: 'Nova Warp',
    element: 'void',
    ...superDR('Nova Warp', 'Void', 0.58),
    icon: icon('feb001db8e9776bc822007c74564c1b6.png'),
    color: C.void,
    kind: 'toggle',
  },
  {
    id: 'super-spectral-blades',
    code: 'ssb',
    cat: 'supers',
    name: 'Spectral Blades',
    element: 'void',
    ...superDR('Spectral Blades', 'Void', 0.58),
    info: 'Spectral Blades grants 91.6% damage resistance against combatants while the Super is active. The DDC lists 58% in PvP while visible and ~59% while invisible.',
    icon: icon('1fbfacd5dfe847c5cd0262c5616653ff.png'),
    color: C.void,
    kind: 'toggle',
  },
  {
    id: 'super-shadowshot-deadfall',
    code: 'ssd',
    cat: 'supers',
    name: 'Shadowshot: Deadfall',
    element: 'void',
    ...superDR('Shadowshot: Deadfall', 'Void', 0.53),
    icon: icon('61feac4f1271ba6cecc29cc50e20ab5a.png'),
    color: C.void,
    kind: 'toggle',
  },
  {
    id: 'super-moebius-quiver',
    code: 'smq',
    cat: 'supers',
    name: 'Shadowshot: Moebius Quiver',
    element: 'void',
    ...superDR('Shadowshot: Moebius Quiver', 'Void', 0.53),
    icon: icon('986e8f2dd0699371d605a331bb63742a.png'),
    color: C.void,
    kind: 'toggle',
  },
  {
    id: 'super-sentinel-shield',
    code: 'sss',
    cat: 'supers',
    name: 'Sentinel Shield',
    element: 'void',
    ...superDR('Sentinel Shield', 'Void', 0.53),
    icon: icon('5a0c6b997d4498afb01470d55bb8c5a6.png'),
    color: C.void,
    kind: 'toggle',
  },
  {
    id: 'armor-of-light',
    code: 'aol',
    cat: 'supers',
    name: 'Armor of Light',
    element: 'void',
    note: 'Ward of Dawn · 40% inside the bubble',
    info: 'Armor of Light grants 40% damage resistance while you stand inside the Ward of Dawn bubble. The dome itself is still being tested.',
    icon: icon('1caf1eccf1072969ab93bd35fde62599.png'),
    color: C.void,
    kind: 'toggle',
    super: false,
    dr: flat(0.4),
  },
  {
    id: 'super-twilight-arsenal',
    code: 'sta',
    cat: 'supers',
    name: 'Twilight Arsenal',
    element: 'void',
    note: 'Void · 90% Super DR (unverified)',
    info: 'Twilight Arsenal grants 90% damage resistance against combatants while the Super is active. The DDC only lists an unknown cast-animation resistance and no roaming value, so the standard 90% roaming Super resistance is used as a placeholder.',
    icon: icon('ad8fd9cd668f4d980b29e26ade9e4369.png'),
    color: C.void,
    kind: 'toggle',
    dr: flat(0.9),
  },
  {
    id: 'super-winters-wrath',
    code: 'sww',
    cat: 'supers',
    name: "Winter's Wrath",
    element: 'stasis',
    ...superDR("Winter's Wrath", 'Stasis', 0.51),
    icon: icon('c9f25c8f6d5e647366ffc4f71a825961.png'),
    color: C.stasis,
    kind: 'toggle',
  },
  {
    id: 'super-silence-and-squall',
    code: 'ssas',
    cat: 'supers',
    name: 'Silence & Squall',
    element: 'stasis',
    ...superDR('Silence & Squall', 'Stasis', 0.53),
    icon: icon('a8bbee32ce8f259e7b9e112c0c8a401a.png'),
    color: C.stasis,
    kind: 'toggle',
  },
  {
    id: 'super-glacial-quake',
    code: 'sgq',
    cat: 'supers',
    name: 'Glacial Quake',
    element: 'stasis',
    ...superDR('Glacial Quake', 'Stasis', 0.47),
    icon: icon('3c522f849a7d4d86d5224d7d5d5671a4.png'),
    color: C.stasis,
    kind: 'toggle',
  },
  {
    id: 'super-bladefury',
    code: 'sub',
    cat: 'supers',
    name: 'Bladefury',
    element: 'strand',
    ...superDR('Bladefury', 'Strand', 0.5),
    icon: icon('228496331415f6854ef589f33c2a2622.png'),
    color: C.strand,
    kind: 'toggle',
  },
  {
    id: 'super-silkstrike',
    code: 'sus',
    cat: 'supers',
    name: 'Silkstrike',
    element: 'strand',
    ...superDR('Silkstrike', 'Strand', 0.45),
    icon: icon('3da7e8684b09600e90ea5c16f1edebe0.png'),
    color: C.strand,
    kind: 'toggle',
  },
  {
    id: 'super-needlestorm',
    code: 'sn',
    cat: 'supers',
    name: 'Needlestorm',
    element: 'strand',
    ...superDR('Needlestorm', 'Strand', 0.53),
    info: 'Needlestorm grants 90.6% damage resistance against combatants while the Super is active. The DDC leaves its PvE value blank and lists 53% in PvP.',
    icon: icon('2e486aef07bd3551c35807f416ba0b6c.png'),
    color: C.strand,
    kind: 'toggle',
  },

  /* Guards & blocking */
  {
    id: 'glaive-guard',
    code: 'glg',
    cat: 'guards',
    name: 'Glaive Guard',
    note: 'Frontal shield only',
    info: 'Blocking with a glaive blocks 97.5% of damage that hits the shield.',
    icon: icon('a10f4362ece67050f07e2d3acf163afe.png'),
    color: C.guard,
    kind: 'toggle',
    dr: flat(0.975),
  },
  {
    id: 'sword-guard',
    code: 'sg',
    cat: 'guards',
    name: 'Sword Guard',
    note: 'Frontal shield only; scales with Guard Resistance',
    info: 'Sword guard damage resistance scales with Guard Resistance from 82.5% at 0 to 95% at 100. Guard Resistance is internally the Stability stat, so Stability buffs such as Rally Barricade also increase it.',
    icon: icon('fd2ab299fe25b09697aaa7d46f2ed540.png'),
    color: C.guard,
    kind: 'stacks',
    stacks: {
      initial: 0,
      zeroActive: true,
      unit: 'stat',
      input: { min: 0, max: 100, step: 1, label: 'Guard stat' },
    },
    dr: (_state, n) => 0.825 + 0.00125 * n,
  },
  {
    id: 'praxic-blade-block',
    code: 'pbb',
    cat: 'guards',
    name: 'Praxic Blade (Block)',
    note: 'Blocked damage only',
    info: 'Blocking with Praxic Blade grants 100% damage resistance against attacks that strike its cone, and each blocked hit reflects a bolt back at the attacker.',
    icon: icon('d63292c9248c5e3ae823605307140199.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(1),
  },
  {
    id: 'transmutation-sphere',
    code: 'trs',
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
    code: 'cf',
    cat: 'guards',
    name: 'Clenched Fist (Stronghold)',
    note: 'Resist x4 while guarding with a Sword',
    info: 'Clenched Fist maximises the guard stats of equipped Swords and grants 50% damage resist (Resist x4) while you guard, on top of Sword Guard itself. Blocked hits build Perfect Guard stacks that grant Restoration. Resist sources do not stack; the calculator keeps the highest tier.',
    icon: icon('94ea4f627e75d7f1d71304057c569c4f.jpg'),
    color: C.exotic,
    kind: 'toggle',
    resistGrant: 4,
  },

  /* Origin traits */
  {
    id: 'land-tank',
    code: 'lt',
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
    code: 'vd',
    cat: 'origin',
    name: "Vanguard's Determination",
    note: 'Weapon kill after a class ability (10–12.5 s)',
    info: "A weapon kill within 20 seconds of using your class ability grants a stack of Vanguard's Determination for 10–12.5 seconds, up to 3 stacks: 5% / 10% / 15% damage resist.",
    icon: icon('0eac4566f9f8eb2179d2734e886f958e.png'),
    color: C.origin,
    kind: 'stacks',
    stacks: { options: [1, 2, 3], initial: 1 },
    dr: (_state, n) => (5 * n) / 100,
  },

  /* Exotic weapons */
  {
    id: 'arc-conductor',
    code: 'ac',
    cat: 'weapons',
    name: 'Arc Conductor',
    element: 'arc',
    note: 'Arc damage only',
    info: "Arc Conductor grants 50% damage resistance to Arc damage for 6 seconds. Ergo Sum triggers it with a powered heavy attack; Riskrunner triggers it by taking Arc damage. Both chain lightning to nearby targets.",
    icon: icon('a4961c9b9db1aa3e14cc4953d497bbce.png'),
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'ravenous-beast',
    code: 'rb',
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
    code: 'sz',
    cat: 'weapons',
    name: 'Soulfire Zeal',
    element: 'solar',
    note: 'Within 15 m of a Soulfire crystal explosion (7–20 s)',
    info: 'Being within 15 metres of a Soulfire crystal explosion grants 15% damage resistance for 7 seconds, extending up to 20 seconds.',
    icon: icon('b07d5494d08fab673b76ff2343e1283a.jpg'),
    color: C.weapon,
    kind: 'toggle',
    dr: flat(0.15),
  },
  {
    id: 'wolfsbane',
    code: 'wb',
    cat: 'weapons',
    name: 'Wolfsbane',
    note: 'Handle: 2 / 3 / 4 light attack hits (5 s)',
    info: 'Traditional guarding is disabled in favour of raw offence: being in combat grants damage resistance for 5 seconds, and the equipped handle decides the reward. Unyielding grants 15% after 2 light attack hits within 4 seconds, Rampager\'s grants 20% after 3, and Tenacious grants 30% after 4. The buff can be refreshed, but it does not trigger while you are in a Super Ability.',
    detail: 'The three handles replace each other, so only the equipped one applies.',
    icon: icon('6acdff9af5ae274c70055f816aab2389.jpg'),
    color: C.weapon,
    kind: 'stacks',
    stacks: {
      options: [1, 2, 3],
      labels: ['Unyielding', "Rampager's", 'Tenacious'],
      initial: 1,
      unit: 'handle',
      select: true,
    },
    disabledInSuper: true,
    dr: (state, n) => (superActive(state) ? 0 : [0.15, 0.2, 0.3][n - 1]),
  },
  {
    id: 'praxic-blade',
    code: 'pb',
    cat: 'weapons',
    name: 'Praxic Blade',
    note: 'While attacking or throwing',
    info: 'Praxic Blade grants 20% damage resistance while attacking or throwing.',
    icon: icon('d63292c9248c5e3ae823605307140199.jpg'),
    color: C.exotic,
    kind: 'toggle',
    dr: flat(0.2),
  },

  {
    id: 'turnabout',
    code: 'tur',
    cat: 'weapons',
    name: 'Turnabout',
    note: '50 HP overshield (10.5 s)',
    info: 'Breaking a combatant\'s elemental shield, or a Guardian\'s shield while they are in their Super, grants a 50 HP overshield for 10.5 seconds (11.5 with duration extensions). Damage dealt to the overshield does not stop health regeneration.',
    detail: 'The overshield stacks with other overshields, such as Void Overshield and the Class stat overshield.',
    icon: icon('02786692ea8de976f059b01b4450a67e.png'),
    color: C.weapon,
    kind: 'toggle',
    overshield: 50,
  },
  {
    id: 'heir-apparent',
    code: 'ha',
    cat: 'weapons',
    name: 'Heir Apparent (Arc Shield)',
    element: 'arc',
    note: '80 HP Arc Shield',
    info: 'While at full health and fully spun up, Heir Apparent grants an 80 HP Arc Shield over 1 second. The shield recharges over 1 second after 2 seconds without damage, and detonates for 130 damage to you and nearby allies if it is destroyed by Arc damage.',
    detail: 'The Arc Shield negates precision damage, takes 50% less Kinetic damage and 15% less non-Arc elemental damage. It is modelled here as an 80 HP pool with no extra resistance; those resistances apply only to damage that strikes the shield.',
    icon: icon('273379dd44efda777c53b3902a3a1eee.jpg'),
    color: C.weapon,
    kind: 'toggle',
    overshield: 80,
  },
  {
    id: 'legions-bulwark',
    code: 'lb',
    cat: 'weapons',
    name: "Legion's Bulwark (Heir Apparent)",
    element: 'arc',
    note: 'The Heir Apparent Arc Shield only',
    info: 'The catalyst gives the Arc Shield 75% damage resistance against combatants and refills 50% of the magazine when the shield is destroyed. The resistance applies to the shield, not to you.',
    icon: icon('7fa5222c025a19d0ef67f6e8bbf0bd84.png'),
    color: C.weapon,
    kind: 'toggle',
    shieldOnly: true,
    appliesTo: 'heir-apparent',
    requires: 'heir-apparent',
    dr: flat(0.75),
  },

  /* Armor sets */
  {
    id: 'queensfoil-rush',
    code: 'qr',
    cat: 'sets',
    armorSet: 'queensfoil-rush',
    setPieces: 2,
    name: 'Queensfoil Rush 2 pcs',
    note: '200 HP overshield after a finisher (2 s)',
    info: 'Finishers grant a 200 HP overshield for 2 seconds and inflict x10 Slow on enemies within 6 metres for 4.75 seconds.',
    icon: icon('a57b51a297cda79eacb02322ada388ea.png'),
    color: C.set,
    kind: 'toggle',
    overshield: 200,
  },
  {
    id: 'aion-splash',
    code: 'as',
    cat: 'sets',
    armorSet: 'aion-adapter',
    setPieces: 2,
    name: 'AION Adapter 2 pcs',
    note: 'Splash damage after a missile / rocket / GL kill (16 s)',
    info: 'Force Absorption: scoring a missile, Rocket Launcher or Grenade Launcher kill grants 20% splash damage resist and 60% explosive self-damage resist for 16 seconds.',
    detail: 'Splash and explosive self-damage are two effects of the same Force Absorption buff, so both AION Adapter rows share one switch and always toggle together.',
    icon: icon('93c69df9a8c648602b10844524e8a0e6.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'aion-self',
    code: 'ais',
    cat: 'sets',
    armorSet: 'aion-adapter',
    setPieces: 2,
    name: 'AION Adapter 2 pcs',
    note: 'Explosive self-damage after a missile / rocket / GL kill (16 s)',
    info: 'Force Absorption: reduces your own explosive self-damage by 60% for 16 seconds after a qualifying kill.',
    detail: 'Splash and explosive self-damage are two effects of the same Force Absorption buff, so both AION Adapter rows share one switch and always toggle together.',
    sync: 'aion-splash',
    icon: icon('93c69df9a8c648602b10844524e8a0e6.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.6),
  },
  {
    id: 'crotas-memory',
    code: 'cm',
    cat: 'sets',
    armorSet: 'crotas-memory',
    setPieces: 4,
    name: "Crota's Memory 4 pcs",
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
    code: 'exd',
    cat: 'sets',
    armorSet: 'exodus-down',
    setPieces: 4,
    name: 'Exodus Down 4 pcs',
    note: '1–6 Armor Charge gained, lost or spent',
    info: 'Repurposed Charge: gaining, losing or spending Armor Charge grants damage reduction for a short time, scaling with the amount: 13.1% / 21.5% / 29.8% / 31.5% / 33.25% / 35%.',
    icon: icon('98a8854b4477cb8a722024a7015dcf89.png'),
    color: C.set,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5, 6], initial: 1, unit: 'charge' },
    dr: (_state, n) => [0.131, 0.215, 0.298, 0.315, 0.3325, 0.35][n - 1],
  },
  {
    id: 'iron-panoply',
    code: 'ip',
    cat: 'sets',
    armorSet: 'iron-panoply',
    setPieces: 4,
    name: 'Iron Panoply 4 pcs',
    note: 'At critical health, within 10 m (7 s)',
    info: 'Iron Conviction: when your shields break you gain 15% damage resist against combatants within 10 metres for 7 seconds. Final blows extend the effect.',
    icon: icon('729f24f6efeca3f59162885c8eddbaf3.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.15),
  },
  {
    id: 'rapid-repair',
    code: 'rr',
    cat: 'sets',
    armorSet: 'ferropotent',
    setPieces: 2,
    name: 'Ferropotent 2 pcs',
    note: 'Resist x1 when shields start regenerating (7 s)',
    info: 'Rapid Repair: healing shield HP grants 10% damage resist (Resist x1) and 10% flinch resist for 7 seconds. It can only trigger once per full heal. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x1 tier only applies over a weaker Resist.',
    icon: icon('a3ce83264ba9520c563cf6d621c66565.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'shoot-to-scoot',
    code: 'sht',
    cat: 'sets',
    armorSet: 'triumphal-anthem',
    setPieces: 4,
    name: 'Triumphal Anthem 4 pcs',
    note: 'Resist x4 while scooting (3 s)',
    info: 'Shoot to Scoot: dealing weapon damage extends your slide distance for 3 seconds. While scooting you gain 50% damage resist (Resist x4). Resist sources do not stack; the calculator keeps the highest tier.',
    icon: icon('69c0437e7a2926aeb72b0395f4b88beb.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 4,
  },
  {
    id: 'so-very-thin',
    code: 'svt',
    cat: 'sets',
    armorSet: 'coda',
    setPieces: 4,
    name: 'CODA 4 pcs',
    note: 'Resist x3 after alternating Light/Dark kills (5 s)',
    info: 'So Very Thin: scoring a Light weapon kill within 10 seconds of a Dark or Kinetic kill (or vice versa) grants 40% damage resist (Resist x3) for 5 seconds. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x3 tier overwrites the active Resist tier, even a higher one.',
    icon: icon('e9dc45fc2e1f56748d5ddb414ebdf99d.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 3,
  },
  {
    id: 'unfaltering-focus',
    code: 'uf',
    cat: 'sets',
    armorSet: 'bushido',
    setPieces: 4,
    name: 'Bushido 4 pcs',
    note: 'Resist x1 after bow / shotgun / sword kills (7 s)',
    info: 'Unfaltering Focus: bow, shotgun or sword final blows grant 10% damage resist (Resist x1) for 7 seconds. Further weapon damage extends it by 2 seconds, up to 10 seconds. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game it overwrites any Resist, and its hits extend it by 2s.',
    icon: icon('533277959c64b90c06bdea0a6dbaa723.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'nezarecs-nightmare',
    code: 'nn',
    cat: 'sets',
    armorSet: 'nezarecs-nightmare',
    setPieces: 4,
    name: "Nezarec's Nightmare 4 pcs",
    note: 'While Devour is active',
    info: 'Dream-Devourer: performing an Elite+ finisher grants Devour. While Devour is active you gain 20% damage resist against combatants.',
    icon: icon('7c6a982de9632a3a04dbe1c9a51fc150.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'promised',
    code: 'pro',
    cat: 'sets',
    armorSet: 'promised',
    setPieces: 2,
    name: 'Promised 2 pcs',
    note: 'Resist x2 after an Elite+ kill (12.5 s)',
    info: 'Stable Resonance: defeating a powerful combatant grants 7% increased weapon damage and Resist x2 (25% damage resist) for 12.5 seconds. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x2 tier overwrites the active Resist tier, even a higher one.',
    icon: icon('f49ca4f83e2c2f9bc8b8fb331ccf58d7.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'great-hunt',
    code: 'gh',
    cat: 'sets',
    armorSet: 'great-hunt',
    setPieces: 2,
    name: 'Great Hunt 2 pcs',
    note: 'Resist x1 for 7 s after a grenade kill',
    info: 'Taken Barrier: grenade final blows grant 10% damage resist (Resist x1) for 7 seconds. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x1 tier overwrites the active Resist tier, even a higher one.',
    icon: icon('28dc5b70823b878a972034c6eb05e666.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 1,
  },
  {
    id: 'watchtower',
    code: 'wat',
    cat: 'sets',
    armorSet: 'wildwood',
    setPieces: 2,
    name: 'Wildwood 2 pcs',
    note: 'Resist x2 while aiming down sights after a kill',
    info: 'Watchtower: precision final blows while aiming down sights grant 25% damage resist (Resist x2) until you stop aiming. Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game the x2 tier only applies over a weaker Resist.',
    icon: icon('4e2aece7b23761d572a716fa737c5d2d.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'cursed-fist',
    code: 'cuf',
    cat: 'sets',
    armorSet: 'crotas-memory',
    setPieces: 2,
    name: "Crota's Memory 2 pcs",
    note: 'Cursed Thrall damage only',
    info: 'Cursed Fist: melee final blows trigger a Cursed Thrall explosion, and you passively take 50% less damage from Cursed Thralls.',
    icon: icon('161a3720af72721392e459e6a66f087d.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'radiolaria-breach',
    code: 'rab',
    cat: 'sets',
    armorSet: 'atheons-memory',
    setPieces: 2,
    name: "Atheon's Memory 2 pcs",
    note: 'Vex Exploder damage only',
    info: 'Radiolaria Breach: picking up an Orb of Power or taking Radiolaria damage grants 50% damage resist against Vex Exploder combatants. Losing your shields consumes the buff to heal you and release a radiolaria burst.',
    icon: icon('0a0c002d2eb7c7687fe93c02143d9c23.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.5),
  },
  {
    id: 'smoke-jumper',
    code: 'sj',
    cat: 'sets',
    armorSet: 'smoke-jumper',
    setPieces: 2,
    name: 'Smoke Jumper 2 pcs',
    note: 'Orb pickup (3 s, rapidly decaying)',
    info: 'Ride Together, Die Together: picking up an Orb of Power grants 40% damage resist. Damage resist rapidly scales down over time for 3 seconds, being most effective within the first 1.5 seconds.',
    icon: icon('e752466e7923c7137927722f38f18550.png'),
    color: C.set,
    kind: 'toggle',
    dr: flat(0.4),
  },
  {
    id: 'swordmaster',
    code: 'swo',
    cat: 'sets',
    armorSet: 'swordmaster',
    setPieces: 4,
    name: 'Swordmaster 4 pcs',
    note: 'Resist x4 after blocking (3 s)',
    info: 'Stesso Tempo: blocking damage with a glaive or sword grants Resist x4 (50% damage resist) for 3 seconds once you drop your guard. Resist sources do not stack; the calculator keeps the highest tier.',
    icon: icon('837bdc2b437d0ed6da5d665b59af7ebc.png'),
    color: C.set,
    kind: 'toggle',
    resistGrant: 4,
  },
  {
    id: 'techeuns-regalia',
    code: 'tr',
    cat: 'sets',
    armorSet: 'techeuns-regalia',
    setPieces: 4,
    name: "Techeun's Regalia 4 pcs",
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
    code: 'thd',
    cat: 'sets',
    armorSet: 'thunderhead',
    setPieces: 2,
    name: 'Thunderhead 2 pcs',
    note: 'Close range (<5 m)',
    info: 'License to Thrill: using a grenade or triggering a missile origin trait grants a stack for 15 seconds, up to 10 stacks. Stacks do not scale linearly: it grants 11.3% damage resist against enemies within 5 metres at x1, then 16.7% / 19.8% / 22.8% / 24.7% / 26% / 27.4% / 28.7% / 29.7% / 30% at x2–x10.',
    icon: icon('41f83623b1974e71b4e008b6baeb6269.png'),
    color: C.set,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], initial: 1 },
    dr: (_state, n) => [0.113, 0.167, 0.198, 0.228, 0.247, 0.26, 0.274, 0.287, 0.297, 0.3][n - 1],
  },
  {
    id: 'yearning-echo',
    code: 'ye',
    cat: 'sets',
    armorSet: 'yearning-echo',
    setPieces: 2,
    name: 'Yearning Echo 2 pcs',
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
    code: 'af',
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
    code: 'bls',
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
    code: 'ch',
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
    code: 'gc',
    cat: 'exotics',
    name: 'Gifted Conviction',
    element: 'arc',
    note: 'Resist x2–x4 after Jolting enemies (10 s)',
    info: 'The Gift of Certainty: applying Jolt to enemies within 18 metres grants a Resist stack for 10 seconds, up to 3 times. The buff is Resist x2 / x3 / x4 (25% / 40% / 50%). Resist sources do not stack; the calculator keeps the highest tier.',
    detail: 'In-game each new tier overwrites the active Resist tier, even if it is a higher one.',
    icon: icon('4365fd49261fb81d069d0db10acb9fd4.jpg'),
    color: C.exotic,
    kind: 'stacks',
    stacks: { options: [2, 3, 4], initial: 2, unit: 'tier' },
    resistGrant: true,
  },
  {
    id: 'glorious-charge',
    code: 'glc',
    cat: 'exotics',
    name: 'Glorious Charge (Cuirass of the Falling Star)',
    element: 'arc',
    note: 'Resist x4 for 5 s after Thundercrash',
    info: 'On Thundercrash deactivation you gain 50% damage resist (Resist x4) for 5 seconds. Melee kills while Amplified also grant extra Super energy. Resist sources do not stack; the calculator keeps the highest tier.',
    icon: icon('bd423a4890e05228b89c0835f8b47633.png'),
    color: C.exotic,
    kind: 'toggle',
    resistGrant: 4,
  },
  {
    id: 'icefall-mantle',
    code: 'im',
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
    code: 'omn',
    cat: 'exotics',
    name: 'Omnioculus (Invisibility)',
    element: 'void',
    note: 'Resist x4 while invisible',
    info: 'Beyond the Veil: you gain a second Smoke Bomb charge and invisibility grants 50% damage resist (Resist x4). Allies you make invisible gain the same damage resist. The resistance does not apply in a Super Ability. Resist sources do not stack; the calculator keeps the highest tier.',
    icon: icon('9b5e31b72b4c2b7061a7857eba7f8863.jpg'),
    color: C.exotic,
    kind: 'toggle',
    disabledInSuper: true,
    resistGrant: 4,
  },
  {
    id: 'skull-of-dire-ahamkara',
    code: 'soda',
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
    code: 'ths',
    cat: 'exotics',
    name: 'The Stag',
    note: 'Resist x2 for allies in your Rift',
    info: 'Allies standing in a Rift you created gain 25% damage resist (Resist x2) against combatants. The Solipsism perk Spirit of the Stag has the same effect. Resist sources do not stack; the calculator keeps the highest tier.',
    icon: icon('0a1199008a6bf59ab699612b7035d79f.jpg'),
    color: C.exotic,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'renewal-grasps',
    code: 'rg',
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
    code: 'se',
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
    code: 'svc',
    cat: 'exotics',
    name: 'Sect of Vigor (Critical Health)',
    note: 'Resist x2 for allies at critical health (1 s linger)',
    info: 'Allies at critical health within 10 metres gain 25% combatant damage resist (Resist x2). The buff lingers for 1 second. Resist sources do not stack; the calculator keeps the highest tier.',
    icon: icon('c0b21d0520ccaf3db9f6d90d917723d6.jpg'),
    color: C.exotic,
    kind: 'toggle',
    resistGrant: 2,
  },
  {
    id: 'sect-vigor-revive',
    code: 'svr',
    cat: 'exotics',
    name: 'Sect of Vigor (Death / Revive)',
    note: 'Resist x3 for 15 s on ally death, 10 s on revive',
    info: 'When an ally dies you gain 40% combatant damage resist (Resist x3) for 15 seconds; reviving an ally grants it for 10 seconds. Resist sources do not stack; the calculator keeps the highest tier.',
    icon: icon('c0b21d0520ccaf3db9f6d90d917723d6.jpg'),
    color: C.exotic,
    kind: 'toggle',
    resistGrant: 3,
  },
  {
    id: 'wings-of-sacred-dawn',
    code: 'wosd',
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
  {
    id: 'eternal-warrior',
    code: 'ew',
    cat: 'exotics',
    name: 'Eternal Warrior (Overshield)',
    element: 'arc',
    note: '75 HP overshield on Fists of Havoc cast',
    info: 'Casting Fists of Havoc grants a 75 HP overshield that negates precision damage. As long as it is not fully destroyed it regenerates over 7 seconds after 5 seconds without damage.',
    icon: icon('83255143cc395d2d15fef32bf435e229.jpg'),
    color: C.exotic,
    kind: 'toggle',
    overshield: 75,
    requires: 'super-fists-of-havoc',
  },
  {
    id: 'mk44-stand-asides',
    code: 'mk44',
    cat: 'exotics',
    name: 'Mk. 44 Stand Asides (Overshield)',
    note: '75 HP overshield while sprinting at full health',
    info: 'Sprinting for 0.5 seconds with a powered shoulder-charge melee equipped and at full health grants a 75 HP overshield at 25 HP per second. The overshield disappears instantly when you stop sprinting. A generic overshield overrides a Void Overshield.',
    icon: icon('0cc53513e37b4f0b5442dff88c3d9a45.jpg'),
    color: C.exotic,
    kind: 'toggle',
    overshield: 75,
  },
  {
    id: 'one-eyed-mask',
    code: 'oem',
    cat: 'exotics',
    name: 'One-Eyed Mask (Overshield)',
    note: '95 HP overshield after a marked kill (6 s)',
    info: 'Taking damage highlights the enemy that dealt it for 8 seconds. Killing that enemy restores 50 HP and grants a 95 HP overshield for 6 seconds.',
    icon: icon('dd639fc06ad17e69915bf47295426ac0.jpg'),
    color: C.exotic,
    kind: 'toggle',
    overshield: 95,
  },
  {
    id: 'precious-scars',
    code: 'ps',
    cat: 'exotics',
    name: 'Precious Scars (Shielded)',
    note: '100 HP overshield after a revive (10 s)',
    info: 'Reviving an ally or being revived projects a 15 metre aura for 10 seconds that grants you and nearby allies a 100 HP overshield. The overshield regenerates over 1 second after 2 seconds without damage, but it is lost for good if it is destroyed.',
    icon: icon('1a410b9325f5e155cd76286416c0269a.jpg'),
    color: C.exotic,
    kind: 'toggle',
    overshield: 100,
  },
  {
    id: 'star-eater-scales',
    code: 'ses',
    cat: 'exotics',
    name: 'Star-Eater Scales (Overshield)',
    note: '100 HP overshield at x6 Feast of Light (16 s)',
    info: 'Casting a Super at x6 Feast of Light consumes the stacks, restores 200 HP, increases Super damage by 70% for 14 seconds and grants a 100 HP overshield for 16 seconds.',
    icon: icon('5b7f647435bbe18d2c83d3691758184c.jpg'),
    color: C.exotic,
    kind: 'toggle',
    overshield: 100,
  },

  /* Activity modifiers */
  {
    id: 'dreambane',
    code: 'dre',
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
    code: 'rt',
    cat: 'activity',
    name: 'Resistant Tether (Garden of Salvation)',
    note: '5% per mod while tethered to a Vex cube',
    info: 'While tethered to a Vex Cube each Resistant Tether mod grants 5% damage resist, up to 25% with 5 mods. Enhanced Resistant Tether mods grant 10% each, up to 50%. Enhanced and regular copies do not stack together.',
    icon: icon('c5397c2ef5b14e6458f18489e3729572.png'),
    color: C.activity,
    kind: 'stacks',
    stacks: { options: [1, 2, 3, 4, 5], initial: 1 },
    dr: (_state, n) => (5 * n) / 100,
  },
  {
    id: 'voltaic-mote-collector',
    code: 'vmc',
    cat: 'activity',
    name: 'Voltaic Mote Collector (Garden of Salvation)',
    note: '90 HP overshield after 10 motes (7.5 s)',
    info: 'Picking up 10 motes within 3 seconds of each other grants a 90 HP overshield for 7.5 seconds. In PvP the requirement is 5 motes.',
    icon: icon('ac529b21834ff5d4693357cb8a40044d.png'),
    color: C.activity,
    kind: 'toggle',
    overshield: 90,
  },
  {
    id: 'taken-barrier',
    code: 'tb',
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
    code: 'ogb',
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
    code: 'swp',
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
    code: 'gca',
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
    code: 'gri',
    cat: 'activity',
    name: 'Grit',
    note: 'Dying grants a permanent stack',
    info: 'Each stack after the first grants 3.1% damage resistance, scaling to a maximum of 90% at 30 stacks.',
    icon: icon('71deb64e69aa418a33ee4a807d4b407f.png'),
    color: C.activity,
    kind: 'stacks',
    stacks: { options: Array.from({ length: 30 }, (_, i) => i + 1), initial: 1, input: { min: 1, max: 30, step: 1, label: 'Stacks' } },
    // 3.1% per extra stack: the 29 stacks after the first reach the 90% cap.
    dr: (_state, n) => Math.min(0.9, (Math.max(0, n - 1) * 0.9) / 29),
  },
  {
    id: 'shot-caller',
    code: 'sc',
    cat: 'activity',
    name: 'Shot Caller',
    note: '3 rapid precision hits (15 s)',
    info: 'Three rapid precision hits grant 20% damage resistance for 15 seconds.',
    icon: icon('660899690112212eb5c3536d8ebed9bd.png'),
    color: C.activity,
    kind: 'toggle',
    dr: flat(0.2),
  },
  {
    id: 'stunning-emotes',
    code: 'ste',
    cat: 'activity',
    name: 'Stunning Emotes',
    note: 'Getting 57 kills',
    info: 'The sheet’s own joke entry: getting 57 kills grants an infinitely stacking 50% damage resistance.',
    glyph: 'emote',
    color: C.activity,
    kind: 'stacks',
    stacks: { input: { min: 1, step: 1, label: 'Stacks' }, initial: 1 },
    // Each stack is another 50% layer, so 50% + 50% is 75%.
    dr: (_state, n) => 1 - 0.5 ** n,
  },
];

export const SOURCE_BY_ID = Object.fromEntries(SOURCES.map((source) => [source.id, source]));

/**
 * Class and subclass availability for the three facet groups. Sources not listed are
 * open on the omitted dimension: no `classes` means every class, no `subclasses` means
 * the source's own `element` (or every subclass when it has none). `null` is an explicit
 * "any", used by team auras such as Well of Radiance.
 *
 * Prismatic overlaps are data, not inference: Thunderclap, Consecration, Unbreakable,
 * Winter's Shroud and Healing Rift are available on Prismatic, as are Amplified, Speed
 * Booster, Void Overshield, Frost Armor and Woven Mail. The five Prismatic Supers per
 * class are tagged the same way.
 */
const AVAILABILITY = {
  /* Subclass & Abilities */
  'barricade-cast': { classes: ['titan'] },
  'rift-cast': { classes: ['warlock'] },
  'barricade-splash': { classes: ['titan'] },
  'amplified': { subclasses: ['arc', 'prismatic'] },
  'flow-state': { classes: ['hunter'] },
  'juggernaut-enemy': { classes: ['titan'] },
  'juggernaut-splash': { classes: ['titan'] },
  'juggernaut-overshield': { classes: ['titan'] },
  'speed-booster': { subclasses: ['arc', 'prismatic'] },
  'tempest-strike': { classes: ['hunter'] },
  'thunderclap': { classes: ['titan'], subclasses: ['arc', 'prismatic'] },
  'consecration': { classes: ['titan'], subclasses: ['solar', 'prismatic'] },
  'unbreakable': { classes: ['titan'], subclasses: ['void', 'prismatic'] },
  'void-overshield': { subclasses: ['void', 'prismatic'] },
  'healing-rift': { classes: ['warlock'], subclasses: ['solar', 'prismatic'] },
  'frost-armor': { subclasses: ['stasis', 'prismatic'] },
  'winters-shroud': { classes: ['hunter'], subclasses: ['stasis', 'prismatic'] },
  'cryoclasm': { classes: ['titan'] },
  'shatterdive': { classes: ['hunter'] },
  'flechette-storm': { classes: ['hunter'] },
  'weavewalk': { classes: ['warlock'] },
  'woven-mail': { subclasses: ['strand', 'prismatic'] },

  /* Exotic Armor */
  'acd0-feedback': { classes: ['titan'] },
  'blastwave-striders': { classes: ['titan'] },
  'contraverse-hold': { classes: ['warlock'] },
  'gifted-conviction': { classes: ['hunter'] },
  'glorious-charge': { classes: ['titan'] },
  'icefall-mantle': { classes: ['titan'] },
  'mk44-stand-asides': { classes: ['titan'] },
  'omnioculus': { classes: ['hunter'] },
  'skull-of-dire-ahamkara': { classes: ['warlock'] },
  'the-stag': { classes: ['warlock'] },
  'renewal-grasps': { classes: ['hunter'] },
  'stomp-ee5': { classes: ['hunter'] },
  'wings-of-sacred-dawn': { classes: ['warlock'] },
  'eternal-warrior': { classes: ['titan'] },
  'one-eyed-mask': { classes: ['titan'] },
  'precious-scars': { classes: ['titan'] },
  'star-eater-scales': { classes: ['hunter'] },

  /* Supers */
  'super-fists-of-havoc': { classes: ['titan'] },
  'super-thundercrash': { classes: ['titan'], subclasses: ['arc', 'prismatic'] },
  'super-storms-edge': { classes: ['hunter'], subclasses: ['arc', 'prismatic'] },
  'super-chaos-reach': { classes: ['warlock'] },
  'super-stormtrance': { classes: ['warlock'], subclasses: ['arc', 'prismatic'] },
  'super-arc-staff': { classes: ['hunter'] },
  'super-gathering-storm': { classes: ['hunter'] },
  'super-hammer-of-sol': { classes: ['titan'], subclasses: ['solar', 'prismatic'] },
  'super-burning-maul': { classes: ['titan'] },
  'super-daybreak': { classes: ['warlock'] },
  'super-blade-barrage': { classes: ['hunter'] },
  'golden-gun': { classes: ['hunter'], subclasses: ['solar', 'prismatic'] },
  'knock-em-down': { classes: ['hunter'] },
  'well-of-radiance': { classes: null, subclasses: null },
  'well-vs-bosses': { classes: null, subclasses: null },
  'song-of-flame': { classes: null, subclasses: null },
  'song-of-flame-caster': { classes: ['warlock'], subclasses: ['solar', 'prismatic'] },
  'super-nova-bomb-vortex': { classes: ['warlock'] },
  'super-nova-bomb-cataclysm': { classes: ['warlock'], subclasses: ['void', 'prismatic'] },
  'super-nova-warp': { classes: ['warlock'] },
  'super-spectral-blades': { classes: ['hunter'] },
  'super-shadowshot-deadfall': { classes: ['hunter'], subclasses: ['void', 'prismatic'] },
  'super-moebius-quiver': { classes: ['hunter'] },
  'super-sentinel-shield': { classes: ['titan'] },
  'armor-of-light': { classes: null, subclasses: null },
  'super-twilight-arsenal': { classes: ['titan'], subclasses: ['void', 'prismatic'] },
  'super-winters-wrath': { classes: ['warlock'], subclasses: ['stasis', 'prismatic'] },
  'super-silence-and-squall': { classes: ['hunter'], subclasses: ['stasis', 'prismatic'] },
  'super-glacial-quake': { classes: ['titan'], subclasses: ['stasis', 'prismatic'] },
  'super-bladefury': { classes: ['titan'], subclasses: ['strand', 'prismatic'] },
  'super-silkstrike': { classes: ['hunter'], subclasses: ['strand', 'prismatic'] },
  'super-needlestorm': { classes: ['warlock'], subclasses: ['strand', 'prismatic'] },
};

const CLASS_IDS = new Set(CLASSES.map((entry) => entry.id));
const SUBCLASS_IDS = new Set(SUBCLASSES.map((entry) => entry.id));

for (const [id, tags] of Object.entries(AVAILABILITY)) {
  const source = SOURCE_BY_ID[id];
  if (!source) {
    console.warn(`Class/subclass tags for unknown source: ${id}`);
    continue;
  }
  if ('classes' in tags) {
    source.classes = tags.classes;
    for (const classId of tags.classes ?? []) {
      if (!CLASS_IDS.has(classId)) console.warn(`Unknown class on ${id}: ${classId}`);
    }
  }
  if ('subclasses' in tags) {
    source.subclasses = tags.subclasses;
    for (const subclassId of tags.subclasses ?? []) {
      if (!SUBCLASS_IDS.has(subclassId)) console.warn(`Unknown subclass on ${id}: ${subclassId}`);
    }
  }
}

/** Subclasses a source belongs to; `null` means every subclass. */
export const subclassesFor = (source) => ('subclasses' in source
  ? source.subclasses
  : (source.element ? [source.element] : null));

export const matchesClass = (source, classId) => !source.classes || source.classes.includes(classId);

export const matchesSubclass = (source, subclassId) => {
  const subclasses = subclassesFor(source);
  return !subclasses || subclasses.includes(subclassId);
};

/* State helpers */

export const stacksIn = (state, id) => {
  const value = state?.[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : value ? 1 : 0;
};

/** Chest armor holds 3 resistance mods; every stack counts against them. */
export const MOD_CAP = 3;

/**
 * Chest armor mods occupy a shared slot: stack mods once per stack, and
 * `chestMod` toggles such as Emergency Reinforcement once while on.
 */
export const isMod = (source) => source.cat === 'mods'
  && (source.kind === 'stacks' || source.chestMod === true);

/** Chest armor mod slots currently used. */
export const modsEquipped = (state) => SOURCES.reduce(
  (total, source) => (isMod(source) ? total + stacksIn(state, source.id) : total),
  0,
);

/** Slots this mod may use, keeping the slots its own stacks or toggle already take. */
export const modRoom = (state, source) => {
  if (!isMod(source)) return 0;
  const own = stacksIn(state, source.id);
  return Math.max(0, MOD_CAP - (modsEquipped(state) - own));
};

/**
 * State key for a source. AION Adapter's splash and self-damage rows are two
 * effects of one buff, so the second row points at the first row's switch.
 */
export const stateKey = (source) => source.sync ?? source.id;

export const isActive = (source, state) => {
  if (!state) return false;
  if (source.kind === 'stat') return true;
  // The Resist card is on whenever any source grants Resist, even if the
  // manual stack selector is at zero.
  if (source.id === 'resist') return effectiveResist(state) > 0;
  const key = stateKey(source);
  if (source.kind === 'stacks') {
    // Sword Guard is active at 0 Guard Resistance, so "off" is null there.
    if (source.stacks.zeroActive) {
      return typeof state[key] === 'number' && Number.isFinite(state[key]);
    }
    return stacksIn(state, key) > 0;
  }
  return Boolean(state[key]);
};

export const isSuperSource = (source) => source.cat === 'supers';

/**
 * True for cards that mean "you are in your Super Ability". Some cards sit in
 * the Supers category without being a Super: Well of Radiance, Armor of Light
 * and the Song of Flame ally buff are Super-granted effects, and Knock 'Em Down
 * only modifies Golden Gun. Those must not disable other Super effects.
 */
export const isSuperAbility = (source) => isSuperSource(source) && source.super !== false;

/** The Super Ability that is currently active, if any. */
export const activeSuper = (state) => SOURCES.find(
  (source) => isSuperAbility(source) && isActive(source, state),
) ?? null;

/** True while a Super Ability itself is active. */
export const superActive = (state) => activeSuper(state) !== null;

/**
 * Armor sets share the five armor pieces the way resistance mods share the
 * three chest slots: a 4-piece bonus leaves one spare piece, while two
 * different 2-piece bonuses fill four. Rows of the same set describe one set of
 * armor, so a set always costs its highest active tier rather than the sum.
 */
export const SET_PIECES = 5;

export const isArmorSet = (source) => source.cat === 'sets' && Boolean(source.armorSet);

/** Pieces each armor set currently holds, keyed by set. */
const piecesBySet = (state) => {
  const held = new Map();
  for (const source of SOURCES) {
    if (!isArmorSet(source) || !isActive(source, state)) continue;
    held.set(source.armorSet, Math.max(held.get(source.armorSet) ?? 0, source.setPieces));
  }
  return held;
};

const totalPieces = (held) => [...held.values()].reduce((total, pieces) => total + pieces, 0);

/** Armor pieces committed to set bonuses. */
export const setPiecesEquipped = (state) => totalPieces(piecesBySet(state));

/**
 * Set bonuses equipped: a 4-piece bonus comes with its 2-piece bonus, so one
 * 4-piece set is two bonuses and two 2-piece sets are two as well. Never more.
 */
export const setBonusesEquipped = (state) => [...piecesBySet(state).values()]
  .reduce((total, pieces) => total + (pieces === 4 ? 2 : 1), 0);

const roomIn = (held, source) => {
  const own = held.get(source.armorSet) ?? 0;
  return Math.max(0, SET_PIECES - (totalPieces(held) - own));
};

/** Pieces this set bonus may use, keeping the pieces its own set already holds. */
export const setRoom = (state, source) => (isArmorSet(source) ? roomIn(piecesBySet(state), source) : 0);

/** Resist stacks a single source grants while active. */
export const resistGranted = (source, state) => {
  if (!source.resistGrant || !isActive(source, state)) return 0;
  if (source.disabledInSuper && superActive(state)) return 0;
  return source.kind === 'stacks' ? stacksIn(state, stateKey(source)) : source.resistGrant;
};

/**
 * Resist sources do not stack: the calculator keeps the highest tier.
 * Manual Resist stacks are included in the comparison.
 */
export const effectiveResist = (state) =>
  SOURCES.reduce((max, source) => Math.max(max, resistGranted(source, state)), stacksIn(state, 'resist'));

export const drOf = (source, state) => {
  if (!source.dr || !isActive(source, state)) return 0;
  return tidy(source.dr(state, stacksIn(state, stateKey(source))));
};

/** The value a card shows, whether or not it is toggled on. */
export const valueAt = (source, state, count) => {
  if (!source.dr) return 0;
  const n = count ?? stacksIn(state, stateKey(source));
  return tidy(source.dr(state, n));
};

const nearest = (options, n) => options.reduce(
  (best, option) => (Math.abs(option - n) < Math.abs(best - n) ? option : best),
  options[0],
);

const clampStep = (n, min, max, step) => {
  const ceiling = max ?? Infinity;
  const clamped = Math.min(ceiling, Math.max(min, n));
  return Math.min(ceiling, min + Math.round((clamped - min) / step) * step);
};

export const defaults = () => {
  const state = {};
  for (const source of SOURCES) {
    const key = stateKey(source);
    if (source.kind === 'stat') state[key] = source.stat.initial;
    else if (source.kind === 'stacks') state[key] = source.stacks.zeroActive ? null : 0;
    else state[key] = false;
  }
  return state;
};

export const sanitizeState = (raw) => {
  const state = defaults();
  if (!raw || typeof raw !== 'object') return state;

  for (const source of SOURCES) {
    const key = stateKey(source);
    const value = raw[key];
    if (source.kind === 'stat') {
      const n = Number(value);
      if (!Number.isFinite(n)) continue;
      const { min, max } = source.stat.input;
      state[key] = Math.min(max, Math.max(min, Math.round(n)));
    } else if (source.kind === 'stacks') {
      if (value === null || value === undefined || value === false || value === '') continue;
      const n = Number(value);
      if (!Number.isFinite(n)) continue;
      if (source.stacks.zeroActive && n === 0) {
        state[key] = 0;
        continue;
      }
      if (n <= 0) continue;
      if (source.stacks.input) {
        const { min, max, step } = source.stacks.input;
        state[key] = clampStep(n, min, max, step);
      } else {
        state[key] = nearest(source.stacks.options, n);
      }
    } else if (value === true || value === 1 || value === '1' || value === 'true') {
      state[key] = true;
    }
  }

  // Older links and saves may hold more than 3 chest mods; trim the extras.
  let room = MOD_CAP;
  for (const source of SOURCES) {
    if (!isMod(source)) continue;
    const key = stateKey(source);
    const used = source.kind === 'stacks'
      ? Math.min(stacksIn(state, key), room)
      : Math.min(stacksIn(state, key) ? 1 : 0, room);
    state[key] = source.kind === 'stacks' ? used : used > 0;
    room -= used;
  }

  // Five armor pieces fit one 4-piece bonus or two different 2-piece bonuses, so
  // drop whatever an older link crammed in, keeping the larger bonus.
  const held = new Map();
  const setSources = SOURCES.filter(isArmorSet).sort((a, b) => b.setPieces - a.setPieces);
  for (const source of setSources) {
    if (!isActive(source, state)) continue;
    if (roomIn(held, source) < source.setPieces) {
      state[stateKey(source)] = source.kind === 'stacks' ? 0 : false;
      continue;
    }
    held.set(source.armorSet, Math.max(held.get(source.armorSet) ?? 0, source.setPieces));
  }

  return state;
};

/** Base shields every Guardian has; the Health stat adds its bonus on top. */
const BASE_SHIELDS = 130;

/** Index of a stat's tier at or below a value. */
const statTier = (source, value) => {
  let index = 0;
  source.stat.options.forEach((option, i) => {
    if (option <= value) index = i;
  });
  return index;
};

/** Bonus shield HP from a Health stat value, above the 130 base. */
export const shieldBonusFor = (value) => {
  const source = SOURCE_BY_ID['health-stat'];
  return source.stat.bonus[statTier(source, value)];
};

/** Display label for a stat value, or the raw value when it has no tiers. */
export const statLabel = (source, value) => {
  if (!source.stat.options) return value;
  return source.stat.labels?.[statTier(source, value)] ?? value;
};

/** Shield HP granted by the selected Health stat, base included. */
export const shieldHP = (state) => {
  const value = Number(state?.[SOURCE_BY_ID['health-stat'].id]);
  return BASE_SHIELDS + shieldBonusFor(Number.isFinite(value) ? value : 0);
};

/* Calculation */

// Health has a built-in 34.1% damage resist against combatants (Game Mechanics,
// Health and Shields). It covers the health pool only, not shields.
const HEALTH_DR = 0.341;

/**
 * Elemental chest mods: each covers one element and a hit only has one, so the
 * elemental mods never add up, as only the strongest of them applies. Mods of the
 * same element are one source and still stack; splash, melee and sniper mods
 * describe other properties, so they keep multiplying.
 */
export const elementalMod = (source) => source.cat === 'mods' && Boolean(source.element);

/** Damage-received multiplier for one set of rows. */
const productOf = (rows) => {
  let product = 1;
  let bestElement = 0;
  for (const row of rows) {
    if (!row.active) continue;
    if (elementalMod(row.source)) {
      bestElement = Math.max(bestElement, row.dr);
      continue;
    }
    product *= 1 - row.dr;
  }
  return product * (1 - bestElement);
};

const divide = (hp, product) => (product === 0 ? Infinity : hp / product);

/** Overshield HP a source grants, or null when it grants none. */
export const overshieldHP = (source, state, count) => {
  if (source.overshield === undefined) return null;
  const n = count ?? stacksIn(state, stateKey(source));
  const hp = typeof source.overshield === 'function' ? source.overshield(state, n) : source.overshield;
  return Math.max(0, tidy(hp));
};

export const compute = (state) => {
  // A source can be toggled on and still do nothing: Healing Rift's overshield
  // is prevented by a Void Overshield, and Eternal Warrior needs Fists of Havoc.
  const enabled = new Set(SOURCES.filter((source) => isActive(source, state)).map((source) => source.id));
  const rows = SOURCES.map((source) => {
    const blocked = Boolean(source.blockedBy?.some((id) => enabled.has(id)));
    const missing = Boolean(source.requires && !enabled.has(source.requires));
    return {
      id: source.id,
      source,
      active: enabled.has(source.id) && !blocked && !missing,
      dr: drOf(source, state),
    };
  });

  // Overshield resistance only protects an overshield's own HP, never health or
  // shields, so those rows are kept out of the player's damage multiplier.
  const playerRows = rows.filter((row) => !row.source.shieldOnly);
  const multiplier = productOf(playerRows);
  const totalDR = tidy(1 - multiplier);
  const health = divide(70, (1 - HEALTH_DR) * multiplier);
  const shields = divide(shieldHP(state), multiplier);

  let overshield = 0;
  for (const row of rows) {
    if (!row.active) continue;
    const hp = overshieldHP(row.source, state);
    if (!hp) continue;
    // A shield's own entry plus any row aimed at it (Legion's Bulwark).
    const shieldDR = rows.reduce((product, other) => (
      other.active && other.source.shieldOnly && (other.id === row.id || other.source.appliesTo === row.id)
        ? product * (1 - other.dr)
        : product
    ), 1);
    overshield += divide(hp, shieldDR * multiplier);
  }

  const total = health + shields + overshield;

  // The "Active" filter and group counters list every toggled-on card, so the
  // count has to match them even when a source is blocked or missing its
  // requirement and therefore contributes nothing.
  const values = {};
  for (const row of rows) {
    if (row.active) values[row.id] = row.dr;
  }
  const activeCount = SOURCES.filter(
    (source) => source.kind !== 'stat' && enabled.has(source.id),
  ).length;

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

/* Share tokens
 *
 * base64url(<code>[,<value>] rows joined by newlines)
 *
 * Each source has a permanent short code (never change an existing one), so
 * adding, removing or reordering sources cannot corrupt existing links;
 * unknown codes are ignored. Values matching a source's default are omitted.
 */

const CODE_TO_SOURCE = new Map();
for (const source of SOURCES) {
  if (!source.code) console.warn(`Add a code to ${source.id} for shorter share links.`);
  const code = source.code ?? source.id;
  if (CODE_TO_SOURCE.has(code)) console.warn(`Duplicate share code: ${code}`);
  CODE_TO_SOURCE.set(code, source);
}

const hasCustomState = (state) => {
  const base = defaults();
  return SOURCES.some((source) => state[stateKey(source)] !== base[stateKey(source)]);
};

const toBase64Url = (text) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromBase64Url = (token) => {
  let base64 = token.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  return atob(base64);
};

const encodeCsv = (state) => {
  const rows = [];
  for (const source of SOURCES) {
    const code = source.code ?? source.id;
    if (source.kind === 'stat') {
      const value = Number(state[stateKey(source)]);
      if (value === source.stat.initial) continue;
      rows.push(`${code},${value}`);
      continue;
    }
    if (!isActive(source, state)) continue;
    if (source.kind === 'toggle') {
      rows.push(code);
      continue;
    }
    // Resist is active whenever a source grants it; encode only the manual stacks.
    const value = stacksIn(state, stateKey(source));
    if (source.id === 'resist' && value === 0) continue;
    rows.push(value === source.stacks.initial ? code : `${code},${value}`);
  }
  return rows.join('\n');
};

const decodeCsv = (payload) => {
  const state = defaults();
  let matched = 0;
  for (const row of payload.split('\n')) {
    if (!row) continue;
    const [code, rawValue] = row.split(',');
    const source = CODE_TO_SOURCE.get(code);
    if (!source) continue; // Unknown code, e.g. a source that was removed.
    matched += 1;
    if (source.kind === 'stat' || source.kind === 'stacks') {
      const fallback = source.kind === 'stat' ? source.stat.initial : source.stacks.initial;
      const value = rawValue ? Number(rawValue) : fallback;
      if (Number.isFinite(value)) state[stateKey(source)] = value;
    } else {
      state[stateKey(source)] = true;
    }
  }
  return matched ? state : null;
};

/** Encode the active state as base64url CSV, stable across source changes. */
export const encodeShare = (state) => {
  if (!hasCustomState(state)) return '';
  return toBase64Url(encodeCsv(state));
};

/** Decode a share token. Null when the token is missing or not our format. */
export const decodeShare = (token) => {
  if (!token) return defaults();
  let csv;
  try {
    csv = fromBase64Url(token);
  } catch {
    return null;
  }
  if (!/^[a-z0-9,\n-]*$/i.test(csv)) return null;
  const state = decodeCsv(csv);
  return state ? sanitizeState(state) : null;
};

export const formulas = { modPoly, resistPoly, poly25, poly15 };
