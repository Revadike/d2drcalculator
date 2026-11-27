/*
 * Destiny 2 Damage Resist Calculator - data & math.
 *
 * Every number here is transcribed from the original spreadsheet by
 * "Kaio But Stupid" (see README). Each source carries the sheet row it came
 * from (`row`) so it can be audited against data/source.json.
 *
 * UMD so the browser gets window.DR and node:test can require() it.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DR = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ICON = 'https://www.bungie.net/common/destiny2_content/icons/';

  /* ------------------------------------------------------------------ *
   * Categories                                                          *
   * ------------------------------------------------------------------ */

  var CATEGORIES = [
    { id: 'general', name: 'General', color: '#9aa6bd', glyph: 'shield', blurb: 'Global PvE rules and enemy debuffs' },
    { id: 'mods', name: 'Armor Mods', color: '#f0b45c', glyph: 'mod', blurb: 'Chest and artifact-style damage resistance mods' },
    { id: 'artifact', name: 'Artifact Perks', color: '#e8836b', glyph: 'artifact', blurb: 'Seasonal artifact resistance perks' },
    { id: 'resist', name: 'Resist Stacks', color: '#e0c36a', glyph: 'resist', blurb: 'The generic Resist x1-x4 tiers many buffs grant' },
    { id: 'subclass', name: 'Subclass & Abilities', color: '#b28cf5', glyph: 'super', blurb: 'Fragments, aspects, Supers and class abilities' },
    { id: 'guard', name: 'Frontal Guards', color: '#6fd3e8', glyph: 'guard', blurb: 'Blocking with a glaive, sword or shield' },
    { id: 'origin', name: 'Origin Traits', color: '#6fd39a', glyph: 'trait', blurb: 'Weapon origin traits' },
    { id: 'weapons', name: 'Exotic Weapons', color: '#ef7d8c', glyph: 'weapon', blurb: 'Weapon-granted resistance' },
    { id: 'sets', name: 'Set Bonuses', color: '#7fc6c9', glyph: 'set', blurb: 'Armor 2-piece and 4-piece bonuses' },
    { id: 'armor', name: 'Exotic Armor', color: '#7fa8f0', glyph: 'armor', blurb: 'Exotic armor perks' },
    { id: 'activity', name: 'Activity & Misc', color: '#c78fe8', glyph: 'activity', blurb: 'Activity modifiers and other oddities' }
  ];

  /* ------------------------------------------------------------------ *
   * Sheet formulas (the sheet works in percent, we work in fractions)    *
   * ------------------------------------------------------------------ */

  function modPoly(f) {
    // =((-2.5*F^2)+17.5*F)%  -> 15 / 25 / 30
    return (-2.5 * f * f + 17.5 * f) / 100;
  }

  function resistPoly(f) {
    // =(-(0.833333*F^3)+(5*F^2)+(5.83333*F))%  -> 10 / 25 / 40 / 50
    return (-0.833333 * Math.pow(f, 3) + 5 * f * f + 5.83333 * f) / 100;
  }

  // Spark of Resistance / Facet of Protection residuals from the sheet.
  function poly25(f) {
    // 1.45833F^4 - 12.08333F^3 + 28.54167F^2 - 7.91667F -> 10 / 25 / 25 / 25
    return (1.45833 * Math.pow(f, 4) - 12.08333 * Math.pow(f, 3) +
      28.54167 * f * f - 7.91667 * f) / 100;
  }

  function poly15(f) {
    // 0.625F^4 - 5F^3 + 10.625F^2 + 1.25F -> 7.5 / 15 / 15 / 15
    return (0.625 * Math.pow(f, 4) - 5 * Math.pow(f, 3) +
      10.625 * f * f + 1.25 * f) / 100;
  }

  function flat(v) {
    return function () { return v; };
  }

  function tidy(n) {
    return Math.abs(n) < 1e-12 ? 0 : n;
  }

  /* ------------------------------------------------------------------ *
   * Sources                                                            *
   * ------------------------------------------------------------------ */

  var SOURCES = [
    /* ---------------------------------------------------------------- *
     * General
     * ---------------------------------------------------------------- */
    {
      id: 'base-pve', row: 11, cat: 'general', name: 'Base PvE DR',
      note: 'Always active within PvE instances',
      info: 'Every PvE activity applies a flat 30% reduction to incoming combatant damage. Think of it as the floor every build starts from.',
      glyph: 'shield', kind: 'toggle', dr: flat(0.3)
    },
    {
      id: 'critical-health', row: 12, cat: 'general', name: 'Critical Health DR',
      note: 'While shields are depleted',
      info: 'Once your shields break you gain 34.5% damage reduction. It stops the moment shields start regenerating, so it never helps your shield HP.',
      glyph: 'vitals', kind: 'toggle', dr: flat(0.345)
    },
    {
      id: 'exhaust', row: 13, cat: 'general', name: 'Exhaust',
      note: 'Enemy damage reduction',
      info: 'Exhausted combatants deal 25% less outgoing damage. The source calls this buff "my mortal enemy".',
      glyph: 'skull', kind: 'toggle', dr: flat(0.25)
    },
    {
      id: 'roaming-super', row: 14, cat: 'general', name: 'Roaming / Instant Super',
      note: 'Consists of the majority of the Supers in-game',
      info: 'The generic Super damage resistance: 90% while most roaming and instant Supers are active. Supers with their own values (Golden Gun, Well) have separate rows.',
      glyph: 'super', kind: 'toggle', dr: flat(0.9)
    },

    /* ---------------------------------------------------------------- *
     * Armor mods
     * ---------------------------------------------------------------- */
    {
      id: 'concussive', row: 15, cat: 'mods', name: 'Concussive Dampener',
      note: 'Reduces all incoming AoE damage (3 max stacks)',
      info: 'Reduces all Splash-tagged incoming damage. Stacks on the chest piece: 15% / 25% / 30%.',
      icon: ICON + '6df50890b5e91f346630ab461cd78388.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return modPoly(n); }
    },
    {
      id: 'emergency-reinforcement', row: 16, cat: 'mods', name: 'Emergency Reinforcement',
      note: 'Duration increases with Armor Charge stacks consumed',
      info: 'Grants 10% damage resistance for a short time after your shields break. Longer duration the more Armor Charge you spend.',
      icon: ICON + '270088b5b11f0bf479e9c86ec8730c84.png', kind: 'toggle', dr: flat(0.1)
    },
    {
      id: 'melee-res', row: 17, cat: 'mods', name: 'Melee Resistance',
      note: 'Reduces all incoming damage from <4m (3 max stacks)',
      info: 'Chest mod against point-blank combatants (under 4 metres). 15% / 25% / 30%.',
      icon: ICON + '46520f0b4fefc0270823d0b968270142.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return modPoly(n); }
    },
    {
      id: 'sniper-res', row: 18, cat: 'mods', name: 'Sniper Resistance',
      note: 'Reduces all incoming damage from >29m (x3)',
      info: 'Chest mod against long-range combatants (over 29 metres). 15% / 25% / 30%.',
      icon: ICON + '940545b1b27bab39eb6fbf059d26b0bc.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return modPoly(n); }
    },
    {
      id: 'arc-res', row: 19, cat: 'mods', name: 'Arc Resistance', element: 'arc',
      note: 'All incoming Arc damage (3 max stacks)',
      info: 'Chest mod against Arc damage. 15% / 25% / 30%.',
      icon: ICON + '0c4e6d5a8075541730cd1cfc9f51d743.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return modPoly(n); }
    },
    {
      id: 'solar-res', row: 20, cat: 'mods', name: 'Solar Resistance', element: 'solar',
      note: 'All incoming Solar damage (3 max stacks)',
      info: 'Chest mod against Solar damage. 15% / 25% / 30%.',
      icon: ICON + 'fe0331978affdc68f1825a8a94e444c9.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return modPoly(n); }
    },
    {
      id: 'void-res', row: 21, cat: 'mods', name: 'Void Resistance', element: 'void',
      note: 'All incoming Void damage (3 max stacks)',
      info: 'Chest mod against Void damage. 15% / 25% / 30%.',
      icon: ICON + '8853c3d7173e560ba83042c7f7530f62.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return modPoly(n); }
    },
    {
      id: 'stasis-res', row: 22, cat: 'mods', name: 'Stasis Resistance', element: 'stasis',
      note: 'All incoming Stasis damage (3 max stacks)',
      info: 'Chest mod against Stasis damage. 15% / 25% / 30%.',
      icon: ICON + '56282a5ac5bee149d290efd6307ce145.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return modPoly(n); }
    },
    {
      id: 'strand-res', row: 23, cat: 'mods', name: 'Strand Resistance', element: 'strand',
      note: 'All incoming Strand damage (3 max stacks)',
      info: 'Chest mod against Strand damage. 15% / 25% / 30%.',
      icon: ICON + 'edafced0aeee7c1c9c2a6bd7b16b31ed.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return modPoly(n); }
    },

    /* ---------------------------------------------------------------- *
     * Artifact
     * ---------------------------------------------------------------- */
    {
      id: 'energy-diffusion', row: 24, cat: 'artifact', name: 'Energy Diffusion Substrate',
      note: 'Damage resist against all combatants',
      info: 'Artifact perk granting a small 5% resistance to all combatant damage.',
      icon: ICON + '2be15755a79c3795e2cca85341c8db62.png', kind: 'toggle', dr: flat(0.05)
    },
    {
      id: 'iron-lords-vigor', row: 25, cat: 'artifact', name: "Iron Lord's Vigor",
      note: 'While wielding a sword',
      info: 'Artifact perk: 25% damage resistance while wielding a sword.',
      icon: ICON + '08493ea0baf9f657c82c5a7e32e0ff66.png', kind: 'toggle', dr: flat(0.25)
    },
    {
      id: 'passive-aggressive', row: 26, cat: 'artifact', name: 'Passive Aggressive Guard',
      note: 'While wielding a glaive',
      info: 'Artifact perk: 50% damage resistance while wielding a glaive.',
      icon: ICON + 'c2b8daf574576911a89ae85dccaf67d3.png', kind: 'toggle', dr: flat(0.5)
    },

    /* ---------------------------------------------------------------- *
     * Resist stacks
     * ---------------------------------------------------------------- */
    {
      id: 'resist', row: 27, cat: 'resist', name: 'Resist',
      note: 'Generic Resist x1-x4 buffs',
      info: 'The generic "Resist" tiers shared by many abilities. Resist x1 = 10%, x2 = 25%, x3 = 40%, x4 = 50%. Resist stacks also lower the value of Spark of Resistance, Facet of Protection and Frost Armor.',
      glyph: 'resist', kind: 'stacks',
      stacks: { options: [1, 2, 3, 4], initial: 1 },
      dr: function (s, n) { return tidy(resistPoly(n)); }
    },

    /* ---------------------------------------------------------------- *
     * Subclass & abilities
     * ---------------------------------------------------------------- */
    {
      id: 'barricade-cast', row: 9, cat: 'subclass', name: 'Barricade / Rift - Cast Animation',
      note: 'Only during cast animation',
      info: 'Barricade and Rift grant 20% damage reduction while the cast animation plays.',
      icon: ICON + '44389de78b61efe84346a87ed55a5f80.jpg', kind: 'toggle', dr: flat(0.2)
    },
    {
      id: 'barricade-splash', row: 10, cat: 'subclass', name: 'Barricade - Splash Damage Resist',
      note: 'While behind barricade',
      info: 'Standing behind a Barricade reduces splash damage by 80%.',
      icon: ICON + '44389de78b61efe84346a87ed55a5f80.jpg', kind: 'toggle', dr: flat(0.8)
    },
    {
      id: 'amplified', row: 28, cat: 'subclass', name: 'Amplified', element: 'arc',
      note: 'Enemies become less accurate',
      info: 'Amplified grants 15% damage resistance against combatants.',
      icon: ICON + 'cc6ce294e996af1310981de31b45fcdd.png', kind: 'toggle', dr: flat(0.15)
    },
    {
      id: 'flow-state', row: 29, cat: 'subclass', name: 'Flow State', element: 'arc',
      note: 'Only during dodge animation',
      info: 'Arc Hunter aspect: 66% damage resistance during the dodge animation.',
      icon: ICON + '83c6b789cfbe88a92f1d247ebf4ff62f.jpg', kind: 'toggle', dr: flat(0.66)
    },
    {
      id: 'juggernaut-enemy', row: 30, cat: 'subclass', name: 'Juggernaut Shield - Enemy DR', element: 'arc',
      note: 'While Juggernaut shield is active',
      info: 'The Juggernaut shield reduces combatant damage by 10%.',
      icon: ICON + '046dc9f5d7a897b38d12a05ab837f5c7.jpg', kind: 'toggle', dr: flat(0.1)
    },
    {
      id: 'juggernaut-splash', row: 31, cat: 'subclass', name: 'Juggernaut Shield - Splash DR', element: 'arc',
      note: 'While Juggernaut shield is active',
      info: 'The Juggernaut shield reduces splash damage by 60%.',
      icon: ICON + '046dc9f5d7a897b38d12a05ab837f5c7.jpg', kind: 'toggle', dr: flat(0.6)
    },
    {
      id: 'spark', row: 32, cat: 'subclass', name: 'Spark of Resistance', element: 'arc',
      note: 'When near 3 enemies (2s linger)',
      info: 'Arc fragment: 25% resistance while within 15 metres of 3+ combatants. It drops to 15% with Frost Armor or Woven Mail, and is reduced further by each Resist stack (x1 = 15%, x2+ = disabled).',
      detail: 'Sheet rule: with Frost Armor and Woven Mail both active it uses the lower curve (7.5% at Resist x1, 0% at x2+); otherwise the higher curve (15% at x1, 0% at x2+).',
      icon: ICON + 'd92e1a6770ebbb509ceda1c6ab545e43.jpg', kind: 'toggle',
      affectedBy: ['resist', 'frost-armor', 'woven-mail'],
      dr: function (s) {
        var r = stacksIn(s, 'resist');
        var fa = stacksIn(s, 'frost-armor') > 0;
        var wm = !!s['woven-mail'];
        if (!r) return (fa || wm) ? 0.15 : 0.25;
        return tidy(fa && wm ? 0.15 - poly15(r) : 0.25 - poly25(r));
      }
    },
    {
      id: 'speed-booster', row: 33, cat: 'subclass', name: 'Speed Booster', element: 'arc',
      note: 'While sprinting (2s linger)',
      info: 'While Amplified, sprinting for 2.5 seconds grants Speed Booster: 15% damage resistance.',
      glyph: 'wind', kind: 'toggle', dr: flat(0.15)
    },
    {
      id: 'tempest-strike', row: 34, cat: 'subclass', name: 'Tempest Strike', element: 'arc',
      note: 'Lingers for 4s after usage',
      info: 'Arcstrider melee: 75% damage resistance for 4 seconds after use.',
      icon: ICON + 'e216e32eaf026208ef4638f2f274e2dc.jpg', kind: 'toggle', dr: flat(0.75)
    },
    {
      id: 'thunderclap', row: 35, cat: 'subclass', name: 'Thunderclap', element: 'arc',
      note: 'Only during charge time animation',
      info: 'Striker melee: 80% damage resistance while charging Thunderclap.',
      icon: ICON + '45e77f67fbb1e12c36972cd923f7b9e0.jpg', kind: 'toggle', dr: flat(0.8)
    },
    {
      id: 'consecration', row: 36, cat: 'subclass', name: 'Consecration', element: 'solar',
      note: 'Only during animation',
      info: 'Solar Titan aspect: 25% damage resistance during the animation.',
      icon: ICON + '5c71b63e8b653cd63a2ae0d8a8c64979.jpg', kind: 'toggle', dr: flat(0.25)
    },
    {
      id: 'golden-gun', row: 37, cat: 'subclass', name: 'Golden Gun', element: 'solar',
      note: 'Base Golden Gun Super DR',
      info: 'Golden Gun grants 60% damage resistance while it is active.',
      icon: ICON + 'e19ebe4d56d6f95d582703f6b481813f.png', kind: 'toggle', dr: flat(0.6)
    },
    {
      id: 'knock-em-down', row: 38, cat: 'subclass', name: "Golden Gun - Knock 'Em Down", element: 'solar',
      note: 'Affects Golden Gun: Deadshot only',
      info: 'Knock \'Em Down adds 15% damage resistance, but only to Deadshot Golden Gun.',
      icon: ICON + '01a74478066a61232e0eb0d71d56d89c.jpg', kind: 'toggle', dr: flat(0.15)
    },
    {
      id: 'song-of-flame', row: 39, cat: 'subclass', name: 'Song of Flame - (Allies)', element: 'solar',
      note: 'When near a Song of Flame Warlock',
      info: 'Allies near a Song of Flame Warlock gain 30% damage resistance.',
      icon: ICON + 'ed2e5deb9b67c0120468ee136f98f2b2.png', kind: 'toggle', dr: flat(0.3)
    },
    {
      id: 'well-of-radiance', row: 40, cat: 'subclass', name: 'Well of Radiance', element: 'solar',
      note: 'While inside Well',
      info: 'Standing inside a Well of Radiance grants 20% damage resistance.',
      icon: ICON + 'a4647b0aac6c44819a83165fcff9e675.png', kind: 'toggle', dr: flat(0.2)
    },
    {
      id: 'well-vs-bosses', row: 41, cat: 'subclass', name: 'Well of Radiance - (vs Bosses)', element: 'solar',
      note: 'While inside Well (against Bosses)',
      info: 'The extra damage resistance Well provides against bosses: 10%.',
      icon: ICON + 'a4647b0aac6c44819a83165fcff9e675.png', kind: 'toggle', dr: flat(0.1)
    },
    {
      id: 'armor-of-light', row: 42, cat: 'subclass', name: 'Armor of Light', element: 'void',
      note: 'While standing inside bubble',
      info: 'Ward of Dawn grants 40% damage resistance while you stand inside the bubble.',
      glyph: 'bubble', kind: 'toggle', dr: flat(0.4)
    },
    {
      id: 'unbreakable', row: 43, cat: 'subclass', name: 'Unbreakable', element: 'void',
      note: 'Only on blocked damage',
      info: 'The Void Shield blocks 95% of blocked damage.',
      icon: ICON + '717e2702d16fb2175f81b54c2d62b7be.jpg', kind: 'toggle', dr: flat(0.95)
    },
    {
      id: 'void-overshield', row: 44, cat: 'subclass', name: 'Void Overshield', element: 'void',
      note: 'DR only affects Overshield',
      info: 'A Void Overshield has 40 HP and takes 70% less damage. That resistance applies to the overshield only, so it is left out of the Health and Shield EHP numbers.',
      icon: ICON + '9aa4002a8b199d7b8c1444d6f0aec030.png', kind: 'toggle', dr: flat(0.7)
    },
    {
      id: 'frost-armor', row: 45, cat: 'subclass', name: 'Frost Armor', element: 'stasis',
      note: 'Stasis Shard pickup; x5 base, x7 with Whisper of Rime',
      info: 'Each stack grants 1/7 of the maximum 50% resistance (7.14% per stack). Resist stacks lower the 7-stack maximum by 8% each; Woven Mail lowers it to 30% (2% per Resist stack).',
      detail: 'Without Whisper of Rime Frost Armor caps at 5 stacks (35.7%). With the fragment it reaches 7 stacks (50%). While a Super is active the cap drops to 30%, which the sheet does not model.',
      icon: ICON + '888b77538272ec7d76647865c3631d1b.png', kind: 'stacks',
      stacks: { options: [1, 2, 3, 4, 5, 6, 7], initial: 5, rimeCap: true },
      affectedBy: ['resist', 'woven-mail'],
      dr: function (s, n) {
        var wm = !!s['woven-mail'];
        var r = stacksIn(s, 'resist');
        var max = (wm ? 30 : 50) - (wm ? 2 : 8) * r;
        return tidy(Math.max(0, (n * max) / 7) / 100);
      }
    },
    {
      id: 'winters-shroud', row: 46, cat: 'subclass', name: "Winter's Shroud", element: 'stasis',
      note: 'Lingers for 4s after dodge',
      info: 'Dodging slows nearby combatants and grants 50% damage resistance for 4 seconds.',
      icon: ICON + 'edf787affb7089495610e8f8c770d323.png', kind: 'toggle', dr: flat(0.5)
    },
    {
      id: 'flechette-storm', row: 47, cat: 'subclass', name: 'Flechette Storm', element: 'strand',
      note: 'Only during animation',
      info: 'Strand Titan melee: 25% damage resistance during the animation.',
      icon: ICON + '106bf863f701bf09ac51fe023f477bb6.jpg', kind: 'toggle', dr: flat(0.25)
    },
    {
      id: 'sever', row: 48, cat: 'subclass', name: 'Sever', element: 'strand',
      note: 'Enemy damage reduction',
      info: 'Severed combatants deal 40% less outgoing damage.',
      icon: ICON + 'DestinyDamageTypeDefinition_b2fe51a94f3533f97079dfa0d27a4096.png', kind: 'toggle', dr: flat(0.4)
    },
    {
      id: 'weavewalk', row: 49, cat: 'subclass', name: 'Weavewalk', element: 'strand',
      note: 'Cannot interact nor perform actions while active',
      info: 'Weavewalk grants 90% damage resistance while you are inside the weave.',
      icon: ICON + 'b736858e50cbf0ffcdfe9a2d3d70e839.jpg', kind: 'toggle', dr: flat(0.9)
    },
    {
      id: 'woven-mail', row: 50, cat: 'subclass', name: 'Woven Mail', element: 'strand',
      note: '45% resistance to non-precision damage',
      info: 'Woven Mail grants 45% damage resistance. It also lowers Frost Armor\'s maximum and reduces Spark of Resistance to its 15% tier.',
      icon: ICON + '4e86fbbeaf00f584a93e231dd2e36421.png', kind: 'toggle',
      dr: flat(0.45)
    },
    {
      id: 'facet-of-protection', row: 51, cat: 'subclass', name: 'Facet of Protection', element: 'prismatic',
      note: 'When near 3 enemies',
      info: 'Prismatic fragment: 15% resistance while within 15 metres of 3+ combatants, or 25% while Transcendent. Each Resist stack lowers it (x1 = 7.5% / 15%, x2+ = disabled).',
      detail: 'Sheet rule: 15% minus the lower curve normally (7.5% at Resist x1, 0% at x2+), or 25% minus the higher curve while Transcendent (15% at x1, 0% at x2+).',
      icon: ICON + 'b6d90ee669fc1fef2e22ff95188be313.png', kind: 'toggle',
      affectedBy: ['resist', 'transcendence'],
      dr: function (s) {
        var r = stacksIn(s, 'resist');
        var tr = !!s['transcendence'];
        if (!r) return tr ? 0.25 : 0.15;
        return tidy(tr ? 0.25 - poly25(r) : 0.15 - poly15(r));
      }
    },
    {
      id: 'transcendence', row: 52, cat: 'subclass', name: 'Transcendence', element: 'prismatic',
      note: 'While Transcendent',
      info: 'Transcendence grants 20% damage resistance. It also raises Facet of Protection to 25%.',
      icon: ICON + '4647800a51389db133279a8ccf87f8be.png', kind: 'toggle',
      dr: flat(0.2)
    },

    /* ---------------------------------------------------------------- *
     * Frontal guards
     * ---------------------------------------------------------------- */
    {
      id: 'glaive-guard', row: 53, cat: 'guard', name: 'Glaive Guard',
      note: 'Frontal shield only',
      info: 'Blocking with a glaive blocks 97.5% of damage that hits the shield.',
      glyph: 'guard', kind: 'toggle', dr: flat(0.975)
    },
    {
      id: 'praxic-guard', row: 54, cat: 'guard', name: 'Praxic Blade Guard', element: 'solar',
      note: 'DR only applied in a cone in front of player',
      info: 'The Praxic Blade guard blocks 100% of damage inside its frontal cone.',
      icon: ICON + 'd63292c9248c5e3ae823605307140199.jpg', kind: 'toggle', dr: flat(1)
    },
    {
      id: 'sword-guard', row: 55, cat: 'guard', name: 'Sword Guard',
      note: 'Frontal shield only; scales with Guard Resistance',
      info: 'Sword guard resistance scales from 82.5% at 0 Guard Resistance to 95% at 100: 82.5 + 0.125 x stat.',
      detail: 'Guard Resistance is internally the Stability stat, so Stability buffs (e.g. Rally Barricade) also increase it.',
      glyph: 'sword', kind: 'stacks',
      stacks: { options: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100], initial: 0, zeroActive: true, unit: 'stat' },
      dr: function (s, n) { return 0.825 + 0.00125 * n; }
    },
    {
      id: 'transmutation-sphere', row: 61, cat: 'guard', name: 'Transmutation Sphere',
      note: 'While blocking with Transmutation Sphere',
      info: 'Blocking with a Transmutation Sphere reduces incoming damage by 80%.',
      glyph: 'sphere', kind: 'toggle', dr: flat(0.8)
    },

    /* ---------------------------------------------------------------- *
     * Origin traits
     * ---------------------------------------------------------------- */
    {
      id: 'land-tank', row: 56, cat: 'origin', name: 'Land Tank',
      note: '10 bonus health stat per stack (5s linger)',
      info: 'Kills with the weapon grant 5% damage resistance and +10 Health per stack, up to 3 stacks (5 seconds).',
      icon: ICON + '9fe0aad515097193ec6371c25fb5b81d.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return (5 * n) / 100; }
    },
    {
      id: 'vanguards-vindication', row: 57, cat: 'origin', name: "Vanguard's Vindication",
      note: 'Killing after casting class ability (10s/12.5s linger)',
      info: 'Kills shortly after casting your class ability grant 2% damage resistance per stack, up to 3 stacks.',
      icon: ICON + '0eac4566f9f8eb2179d2734e886f958e.png', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 }, dr: function (s, n) { return (2 * n) / 100; }
    },

    /* ---------------------------------------------------------------- *
     * Exotic weapons
     * ---------------------------------------------------------------- */
    {
      id: 'arc-conductor', row: 58, cat: 'weapons', name: 'Arc Conductor', element: 'arc',
      note: 'Only reduces Arc damage taken',
      info: 'Riskrunner\'s Arc Conductor reduces incoming Arc damage by 50%.',
      icon: ICON + 'a4961c9b9db1aa3e14cc4953d497bbce.png', kind: 'toggle', dr: flat(0.5)
    },
    {
      id: 'ravenous-beast', row: 59, cat: 'weapons', name: 'Ravenous Beast', element: 'solar',
      note: 'Only reduces Solar damage taken',
      info: 'Ticuu\'s Divination / solar exotic perk: 50% resistance against Solar damage.',
      icon: ICON + 'b948a2cbfdadce05ba0abfea7ccc61bc.png', kind: 'toggle', dr: flat(0.5)
    },
    {
      id: 'soulfire-zeal', row: 60, cat: 'weapons', name: 'Soulfire Zeal', element: 'solar',
      note: 'Within 15m of a Soulfire crystal explosion (20s linger)',
      info: 'Being within 15 metres of a Soulfire crystal explosion grants 20% damage resistance for 20 seconds.',
      glyph: 'flame', kind: 'toggle', dr: flat(0.2)
    },
    {
      id: 'wolfsbane-unyielding', row: 62, cat: 'weapons', name: 'Wolfsbane - Unyielding Handle',
      note: 'After 2 light attack hits (5s linger)',
      info: 'Wolfsbane: after 2 light attack hits, gain 15% damage resistance for 5 seconds.',
      icon: ICON + 'ed978951c1296fb4e6a55e5de2706ed5.png', kind: 'toggle', dr: flat(0.15)
    },
    {
      id: 'wolfsbane-rampagers', row: 63, cat: 'weapons', name: "Wolfsbane - Rampager's Handle",
      note: 'After 3 light attack hits (5s linger)',
      info: 'Wolfsbane: after 3 light attack hits, gain 20% damage resistance for 5 seconds.',
      icon: ICON + '7333a20bed143a7bf5f2063b1d0ad32b.png', kind: 'toggle', dr: flat(0.2)
    },
    {
      id: 'wolfsbane-tenacious', row: 64, cat: 'weapons', name: 'Wolfsbane - Tenacious Handle',
      note: 'After 4 light attack hits (5s linger)',
      info: 'Wolfsbane: after 4 light attack hits, gain 25% damage resistance for 5 seconds.',
      icon: ICON + '8c9f90f8b2ccfcb94d919b66af976db7.png', kind: 'toggle', dr: flat(0.25)
    },

    /* ---------------------------------------------------------------- *
     * Set bonuses
     * ---------------------------------------------------------------- */
    {
      id: 'aion-aoe', row: 65, cat: 'sets', name: 'AION Adapter 4 Set - AoE Resist',
      note: 'Defeat with a micro-missile, rocket or GL shot (15s linger)',
      info: 'A 4-piece AION Adapter bonus granting 20% AoE resistance after a qualifying defeat.',
      glyph: 'set', kind: 'toggle', dr: flat(0.2)
    },
    {
      id: 'aion-self', row: 66, cat: 'sets', name: 'AION Adapter 4 Set - Self Damage',
      note: 'Explosive self-damage only',
      info: '60% reduction to your own explosive self-damage.',
      glyph: 'set', kind: 'toggle', dr: flat(0.6)
    },
    {
      id: 'crotas-memory', row: 67, cat: 'sets', name: "Crota's Memory 4 Set",
      note: 'While being in combat for a period of time',
      info: 'Grants 5% plus 10% per stack while in combat, up to 2 stacks (15% / 25%).',
      glyph: 'set', kind: 'stacks',
      stacks: { options: [1, 2], initial: 1 }, dr: function (s, n) { return (10 * n + 5) / 100; }
    },
    {
      id: 'exodus-x2', row: 68, cat: 'sets', name: 'Exodus Down 4 Set - x2',
      note: 'Gaining, losing or spending 1 Armor Charge',
      info: 'Exodus Down 4-piece scales with Armor Charge spent: x2 = 13%.',
      glyph: 'set', kind: 'toggle', dr: flat(0.13)
    },
    {
      id: 'exodus-x3', row: 69, cat: 'sets', name: 'Exodus Down 4 Set - x3',
      note: 'Gaining, losing or spending 2 Armor Charges',
      info: 'Exodus Down 4-piece: x3 = 21%.',
      glyph: 'set', kind: 'toggle', dr: flat(0.21)
    },
    {
      id: 'exodus-x4', row: 70, cat: 'sets', name: 'Exodus Down 4 Set - x4',
      note: 'Gaining, losing or spending 3 Armor Charges',
      info: 'Exodus Down 4-piece: x4 = 29.5%.',
      glyph: 'set', kind: 'toggle', dr: flat(0.295)
    },
    {
      id: 'exodus-x5', row: 71, cat: 'sets', name: 'Exodus Down 4 Set - x5',
      note: 'Gaining, losing or spending 4 Armor Charges',
      info: 'Exodus Down 4-piece: x5 = 31%.',
      glyph: 'set', kind: 'toggle', dr: flat(0.31)
    },
    {
      id: 'exodus-x6', row: 72, cat: 'sets', name: 'Exodus Down 4 Set - x6',
      note: 'Gaining, losing or spending 5 Armor Charges',
      info: 'Exodus Down 4-piece: x6 = 33%.',
      glyph: 'set', kind: 'toggle', dr: flat(0.33)
    },
    {
      id: 'exodus-x7', row: 73, cat: 'sets', name: 'Exodus Down 4 Set - x7',
      note: 'Gaining, losing or spending 6 Armor Charges',
      info: 'Exodus Down 4-piece: x7 = 35%.',
      glyph: 'set', kind: 'toggle', dr: flat(0.35)
    },
    {
      id: 'iron-panoply', row: 74, cat: 'sets', name: 'Iron Panoply 4 Set',
      note: 'While shields are depleted; DR applies to enemies within 15m (7s linger)',
      info: '15% damage resistance while shields are depleted against combatants within 15 metres.',
      glyph: 'set', kind: 'toggle', dr: flat(0.15)
    },
    {
      id: 'nezarecs-nightmare', row: 75, cat: 'sets', name: "Nezarec's Nightmare 4 Set",
      note: 'While Devour is active',
      info: '20% damage resistance while Devour is active.',
      icon: ICON + '7c6a982de9632a3a04dbe1c9a51fc150.png', kind: 'toggle', dr: flat(0.2)
    },
    {
      id: 'smoke-jumper', row: 76, cat: 'sets', name: 'Smoke Jumper 2 Set',
      note: 'Upon Orb pickup (3s linger; DR scales down over time)',
      info: 'Orb pickup grants 24% / 40% / 40% damage resistance for 3 seconds, fading over time.',
      glyph: 'set', kind: 'stacks',
      stacks: { options: [1, 2, 3], initial: 1 },
      dr: function (s, n) { return 0.017778 * Math.pow(n, 3) - 0.1244444 * n * n + 0.3466667 * n; }
    },
    {
      id: 'techeuns-regalia', row: 77, cat: 'sets', name: "Techeun's Regalia 4 Set",
      note: 'Stacks from damage, defeats and finishers (999 max)',
      info: 'Damage, defeats and finishers build stacks that grant a small amount of damage resistance.',
      glyph: 'set', kind: 'stacks',
      stacks: { options: [250, 500, 750, 999], initial: 250 },
      dr: function (s, n) {
        return (4.03218e-8 * Math.pow(n, 3) - 0.0000704827 * n * n + 0.0502213 * n - 5.03017) / 100;
      }
    },
    {
      id: 'thunderhead', row: 78, cat: 'sets', name: 'Thunderhead 2 Set',
      note: 'Reduces damage from combatants within <5m (x3)',
      info: 'Reduces incoming damage from combatants within 5 metres: 10% plus 2% per stack. In practice it caps at 3 stacks.',
      glyph: 'set', kind: 'stacks',
      stacks: { options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], initial: 1 },
      dr: function (s, n) { return (10 + n * 2) / 100; }
    },
    {
      id: 'yearning-echo', row: 79, cat: 'sets', name: 'Yearning Echo 2 Set',
      note: 'DR caps at 25 stacks; lose 10 stacks at critical health',
      info: 'Build stacks from damage to gain up to 15% damage resistance at 25 stacks.',
      glyph: 'set', kind: 'stacks',
      stacks: { options: [5, 10, 15, 20, 25], initial: 5 },
      dr: function (s, n) {
        return (-0.0000666667 * Math.pow(n, 4) + 0.00466667 * Math.pow(n, 3) -
          0.118333 * n * n + 1.68333 * n) / 100;
      }
    },

    /* ---------------------------------------------------------------- *
     * Exotic armor
     * ---------------------------------------------------------------- */
    {
      id: 'acd0-x1', row: 80, cat: 'armor', name: 'ACD/0 Feedback Fence - x1',
      note: 'Melee damage only',
      info: 'Melee hits build Reactive Armor; each stack reduces melee damage taken (23.3% / 46.7% / 70% ...).',
      icon: ICON + 'd1bef80d66094bfc54384417aac74b04.jpg', kind: 'toggle', dr: flat(0.233)
    },
    {
      id: 'acd0-x2', row: 81, cat: 'armor', name: 'ACD/0 Feedback Fence - x2',
      note: 'Melee damage only',
      info: 'ACD/0 Feedback Fence with 2 stacks: 46.7% melee resistance.',
      icon: ICON + 'd1bef80d66094bfc54384417aac74b04.jpg', kind: 'toggle', dr: flat(0.467)
    },
    {
      id: 'acd0-x3', row: 82, cat: 'armor', name: 'ACD/0 Feedback Fence - x3',
      note: 'Melee damage only',
      info: 'ACD/0 Feedback Fence with 3 stacks: 70% melee resistance.',
      icon: ICON + 'd1bef80d66094bfc54384417aac74b04.jpg', kind: 'toggle', dr: flat(0.7)
    },
    {
      id: 'acd0-x4', row: 83, cat: 'armor', name: 'ACD/0 Feedback Fence - x4',
      note: 'Melee damage only',
      info: 'ACD/0 Feedback Fence with 4 stacks: 73.3% melee resistance.',
      icon: ICON + 'd1bef80d66094bfc54384417aac74b04.jpg', kind: 'toggle', dr: flat(0.733)
    },
    {
      id: 'acd0-x5', row: 84, cat: 'armor', name: 'ACD/0 Feedback Fence - x5',
      note: 'Melee damage only',
      info: 'ACD/0 Feedback Fence with 5 stacks: 76.7% melee resistance.',
      icon: ICON + 'd1bef80d66094bfc54384417aac74b04.jpg', kind: 'toggle', dr: flat(0.767)
    },
    {
      id: 'acd0-x6', row: 85, cat: 'armor', name: 'ACD/0 Feedback Fence - x6',
      note: 'Melee damage only',
      info: 'ACD/0 Feedback Fence with 6 stacks: 80% melee resistance.',
      icon: ICON + 'd1bef80d66094bfc54384417aac74b04.jpg', kind: 'toggle', dr: flat(0.8)
    },
    {
      id: 'blastwave-striders', row: 86, cat: 'armor', name: 'Blastwave Striders', element: 'stasis',
      note: 'Explosive self-damage only',
      info: 'Reduces your own explosive self-damage by 75%.',
      icon: ICON + '2867edb179061ac96f92d4eed1ceffdb.jpg', kind: 'toggle', dr: flat(0.75)
    },
    {
      id: 'contraverse-hold', row: 87, cat: 'armor', name: 'Contraverse Hold',
      note: 'While overcharging grenade',
      info: 'Overcharging a Vortex grenade grants 20% damage resistance.',
      icon: ICON + 'b667fa414b7d70ed4fe8b34296c76cbb.jpg', kind: 'toggle', dr: flat(0.2)
    },
    {
      id: 'renewal-grasps', row: 88, cat: 'armor', name: 'Renewal Grasps - Duskfields', element: 'stasis',
      note: 'Enemy damage reduction',
      info: 'Combatants inside your Duskfield deal 50% less damage.',
      glyph: 'duskfield', kind: 'toggle', dr: flat(0.5)
    },
    {
      id: 'stomp-ee5', row: 89, cat: 'armor', name: 'St0mp-EE5',
      note: 'While airborne',
      info: 'St0mp-EE5 grants 30% damage resistance while airborne.',
      icon: ICON + '24e61da37158d8c105650edb74ae2bac.jpg', kind: 'toggle', dr: flat(0.3)
    },
    {
      id: 'sect-vigor-critical', row: 90, cat: 'armor', name: 'Sect of Vigor - Critical Health',
      note: 'Applies to allies at critical health (1s linger)',
      info: 'Allies at critical health gain 25% damage resistance.',
      icon: ICON + 'c0b21d0520ccaf3db9f6d90d917723d6.jpg', kind: 'toggle', dr: flat(0.25)
    },
    {
      id: 'sect-vigor-revive', row: 91, cat: 'armor', name: 'Sect of Vigor - Death / Revive',
      note: 'Upon ally dying or being revived (15s/10s linger)',
      info: 'When an ally dies or is revived you gain 40% damage resistance.',
      icon: ICON + 'c0b21d0520ccaf3db9f6d90d917723d6.jpg', kind: 'toggle', dr: flat(0.4)
    },
    {
      id: 'wings-of-sacred-dawn', row: 92, cat: 'armor', name: 'Wings of Sacred Dawn', element: 'solar',
      note: 'While airborne',
      info: 'Wings of Sacred Dawn grants 15% damage resistance while airborne.',
      icon: ICON + '97eadd6736bd5146bc28ff6d14bb2d8e.jpg', kind: 'toggle', dr: flat(0.15)
    },

    /* ---------------------------------------------------------------- *
     * Activity & misc
     * ---------------------------------------------------------------- */
    {
      id: 'glass-cannon', row: 93, cat: 'activity', name: 'Glass Cannon',
      note: 'Bugged: reduces 50% damage instead of increasing it',
      info: 'Intended to make you take 50% more damage; currently it grants 50% damage resistance. Bugged, but unlikely to be patched.',
      glyph: 'glass', kind: 'toggle', dr: flat(0.5)
    },
    {
      id: 'grit', row: 94, cat: 'activity', name: 'Grit',
      note: 'Dying grants a stack of Grit (30 max stacks)',
      info: 'Each stack of Grit grants 3% damage resistance, up to 30 stacks (90%).',
      glyph: 'grit', kind: 'stacks',
      stacks: { options: Array.from({ length: 30 }, function (_, i) { return i + 1; }), initial: 1 },
      dr: function (s, n) { return (3 * n) / 100; }
    },
    {
      id: 'shot-caller', row: 95, cat: 'activity', name: 'Shot Caller',
      note: '3 rapid precision hits (15s linger)',
      info: 'Three rapid precision hits grant 20% damage resistance for 15 seconds.',
      glyph: 'caller', kind: 'toggle', dr: flat(0.2)
    },
    {
      id: 'stunning-emotes', row: 96, cat: 'activity', name: 'Stunning Emotes',
      note: 'Getting 57 kills',
      info: 'The sheet\'s own joke entry: getting 57 kills grants 50% damage resistance.',
      glyph: 'emote', kind: 'toggle', dr: flat(0.5)
    },
    {
      id: 'taking-cover', row: 97, cat: 'activity', name: 'Taking Cover',
      note: "Who would've thought, not taking damage does give you 100% DR",
      info: 'The easter egg row: hide behind a rock and take no damage at all. Effective HP becomes infinite.',
      glyph: 'cover', kind: 'toggle', dr: flat(1)
    }
  ];

  var SOURCE_BY_ID = {};
  SOURCES.forEach(function (src) { SOURCE_BY_ID[src.id] = src; });

  /* ------------------------------------------------------------------ *
   * State helpers                                                       *
   * ------------------------------------------------------------------ */

  function stacksIn(state, id) {
    var v = state ? state[id] : 0;
    return typeof v === 'number' && isFinite(v) ? v : (v ? 1 : 0);
  }

  function isActive(source, state) {
    if (!state) return false;
    if (source.kind === 'stacks') {
      // Sword Guard is active at 0 Guard Resistance, so "off" is null there.
      if (source.stacks.zeroActive) {
        return typeof state[source.id] === 'number' && isFinite(state[source.id]);
      }
      return stacksIn(state, source.id) > 0;
    }
    return !!state[source.id];
  }

  function drOf(source, state) {
    if (!isActive(source, state)) return 0;
    return tidy(source.dr(state, stacksIn(state, source.id)));
  }

  // The value a card shows, whether or not it is toggled on.
  function valueAt(source, state, count) {
    var n = count == null ? stacksIn(state, source.id) : count;
    return tidy(source.dr(state, n));
  }

  function defaults() {
    var state = {};
    SOURCES.forEach(function (src) {
      if (src.kind !== 'stacks') state[src.id] = false;
      else state[src.id] = src.stacks.zeroActive ? null : 0;
    });
    state.whisperOfRime = false;
    return state;
  }

  function sanitizeState(raw) {
    var state = defaults();
    if (!raw || typeof raw !== 'object') return state;
    SOURCES.forEach(function (src) {
      var v = raw[src.id];
      if (src.kind === 'stacks') {
        if (v === null || v === undefined || v === false || v === '') return;
        var n = Number(v);
        if (!isFinite(n) || (!src.stacks.zeroActive && n <= 0)) return;
        var opts = src.stacks.options;
        var best = opts[0];
        var bestDist = Infinity;
        opts.forEach(function (o) {
          var d = Math.abs(o - n);
          if (d < bestDist) { bestDist = d; best = o; }
        });
        state[src.id] = best;
      } else if (v === true || v === 1 || v === '1' || v === 'true') {
        state[src.id] = true;
      }
    });
    state.whisperOfRime = raw.whisperOfRime === true || raw.whisperOfRime === 1 || raw.whisperOfRime === 'true';
    return state;
  }

  /* ------------------------------------------------------------------ *
   * Calculation                                                         *
   * ------------------------------------------------------------------ */

  // Rows the sheet leaves out of the Health (A4) and Shield (D4) pools.
  // The sheet also excludes Taking Cover, but that only hides the div/0 it
  // would cause; keeping it in makes 100% DR report infinite EHP.
  var EHP_EXCLUDE = {
    health: ['void-overshield'],
    shields: ['void-overshield', 'critical-health'],
    overshield: []
  };

  function productOf(rows, exclude) {
    var product = 1;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!row.active || exclude.indexOf(row.id) !== -1) continue;
      product *= 1 - row.dr;
    }
    return product;
  }

  function divide(hp, product) {
    if (product === 0) return Infinity;
    return hp / product;
  }

  function compute(state) {
    var rows = SOURCES.map(function (src) {
      return { id: src.id, source: src, active: isActive(src, state), dr: drOf(src, state) };
    });

    var multiplier = productOf(rows, []);
    var totalDR = tidy(1 - multiplier);

    var health = divide(70, productOf(rows, EHP_EXCLUDE.health));
    var shields = divide(130, productOf(rows, EHP_EXCLUDE.shields));
    var overshieldActive = rows.some(function (r) { return r.id === 'void-overshield' && r.active; });
    var overshield = overshieldActive
      ? divide(40, productOf(rows, EHP_EXCLUDE.overshield))
      : 0;
    var total = health + shields + overshield;

    var values = {};
    var activeCount = 0;
    rows.forEach(function (row) {
      if (row.active) {
        values[row.id] = row.dr;
        activeCount += 1;
      }
    });

    return {
      rows: rows,
      values: values,
      activeCount: activeCount,
      totalDR: totalDR,
      multiplier: multiplier,
      ehp: { health: health, shields: shields, overshield: overshield, total: total }
    };
  }

  return {
    ICON: ICON,
    CATEGORIES: CATEGORIES,
    SOURCES: SOURCES,
    SOURCE_BY_ID: SOURCE_BY_ID,
    defaults: defaults,
    sanitizeState: sanitizeState,
    isActive: isActive,
    stacksIn: stacksIn,
    drOf: drOf,
    valueAt: valueAt,
    compute: compute,
    formulas: { modPoly: modPoly, resistPoly: resistPoly, poly25: poly25, poly15: poly15 }
  };
});
