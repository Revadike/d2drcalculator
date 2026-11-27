import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  CATEGORIES,
  SOURCES,
  SOURCE_BY_ID,
  compute,
  decodeShare,
  defaults,
  drOf,
  effectiveResist,
  encodeShare,
  isActive,
  resistGranted,
  sanitizeState,
  stacksIn,
  valueAt,
} from '../assets/sources.js';

const sheet = JSON.parse(
  fs.readFileSync(new URL('../docs/sheet.json', import.meta.url), 'utf8'),
).sheets['Damage Resist Calculator'];

const cell = (ref) => sheet[ref]?.v;

// [sheet row, source id, forced stack option for rows that were merged]
const SHEET_ROWS = [
  [9, 'barricade-cast'],
  [10, 'barricade-splash'],
  [11, 'base-pve'],
  [12, 'critical-health'],
  [13, 'exhaust'],
  [14, 'roaming-super'],
  [15, 'concussive'],
  [16, 'emergency-reinforcement'],
  [17, 'melee-res'],
  [18, 'sniper-res'],
  [19, 'arc-res'],
  [20, 'solar-res'],
  [21, 'void-res'],
  [22, 'stasis-res'],
  [23, 'strand-res'],
  [24, 'energy-diffusion'],
  [26, 'passive-aggressive'],
  [27, 'resist'],
  [28, 'amplified'],
  [29, 'flow-state'],
  [30, 'juggernaut-enemy'],
  [31, 'juggernaut-splash'],
  [32, 'spark'],
  [33, 'speed-booster'],
  [34, 'tempest-strike'],
  [35, 'thunderclap'],
  [36, 'consecration'],
  [37, 'golden-gun'],
  [38, 'knock-em-down'],
  [39, 'song-of-flame'],
  [40, 'well-of-radiance'],
  [41, 'well-vs-bosses'],
  [42, 'armor-of-light'],
  [43, 'unbreakable'],
  [44, 'void-overshield'],
  [45, 'frost-armor'],
  [46, 'winters-shroud'],
  [47, 'flechette-storm'],
  [48, 'sever'],
  [49, 'weavewalk'],
  [50, 'woven-mail'],
  [51, 'facet-of-protection'],
  [52, 'transcendence'],
  [53, 'glaive-guard'],
  [54, 'praxic-guard'],
  [55, 'sword-guard'],
  [56, 'land-tank'],
  [57, 'vanguards-determination'],
  [58, 'arc-conductor'],
  [59, 'ravenous-beast'],
  [60, 'soulfire-zeal'],
  [61, 'transmutation-sphere'],
  [62, 'wolfsbane-unyielding'],
  [63, 'wolfsbane-rampagers'],
  [64, 'wolfsbane-tenacious'],
  [65, 'aion-splash'],
  [66, 'aion-self'],
  [67, 'crotas-memory'],
  [68, 'exodus-down', 1],
  [69, 'exodus-down', 2],
  [70, 'exodus-down', 3],
  [71, 'exodus-down', 4],
  [72, 'exodus-down', 5],
  [73, 'exodus-down', 6],
  [74, 'iron-panoply'],
  [75, 'nezarecs-nightmare'],
  [76, 'smoke-jumper'],
  [77, 'techeuns-regalia'],
  [78, 'thunderhead'],
  [79, 'yearning-echo'],
  [80, 'acd0-feedback', 1],
  [81, 'acd0-feedback', 2],
  [82, 'acd0-feedback', 3],
  [83, 'acd0-feedback', 4],
  [84, 'acd0-feedback', 5],
  [85, 'acd0-feedback', 6],
  [86, 'blastwave-striders'],
  [87, 'contraverse-hold'],
  [88, 'renewal-grasps'],
  [89, 'stomp-ee5'],
  [90, 'sect-vigor-critical'],
  [91, 'sect-vigor-revive'],
  [92, 'wings-of-sacred-dawn'],
  [93, 'glass-cannon'],
  [94, 'grit'],
  [95, 'shot-caller'],
  [96, 'stunning-emotes'],
  [97, 'taking-cover'],
];

const sourceForRow = (row) => SOURCE_BY_ID[SHEET_ROWS.find((entry) => entry[0] === row)?.[1]];

const stateForRow = (row, forcedStack) => {
  const source = sourceForRow(row);
  const state = defaults();
  if (source.kind === 'stacks') {
    state[source.id] = forcedStack ?? cell(`F${row}`) ?? source.stacks.initial;
  } else {
    state[source.id] = true;
  }
  return state;
};

test('sources are well formed and fully categorised', () => {
  assert.equal(SOURCES.length, 81);
  assert.equal(new Set(SOURCES.map((source) => source.id)).size, SOURCES.length);

  for (const source of SOURCES) {
    assert.ok(CATEGORIES.some((category) => category.id === source.cat), `${source.id} has category ${source.cat}`);
    assert.ok(source.icon || source.glyph, `${source.id} has no icon or glyph`);
    assert.ok(source.color?.startsWith('#'), `${source.id} has no colour`);
    if (source.kind === 'stacks') {
      assert.ok(source.stacks.options.length > 0, `${source.id} has no stack options`);
      assert.ok(source.stacks.options.includes(source.stacks.initial), `${source.id} initial is not an option`);
    }
  }
});

test('every sheet row is represented once, except the removed Iron Lord’s Vigor', () => {
  const rows = SHEET_ROWS.map(([row]) => row).sort((a, b) => a - b);
  const expected = [];
  for (let row = 9; row <= 97; row += 1) {
    if (row !== 25) expected.push(row);
  }
  assert.deepEqual(rows, expected);
  assert.equal(sourceForRow(25), undefined);
  assert.ok(!SOURCES.some((source) => /iron lord/i.test(source.name)));
});

test('sheet values match, with the documented glossary corrections', () => {
  for (const [row, id, forcedStack] of SHEET_ROWS) {
    const source = SOURCE_BY_ID[id];
    const state = stateForRow(row, forcedStack);

    if (id === 'emergency-reinforcement') {
      assert.equal(resistGranted(source, state), 1);
      assert.equal(drOf(source, state), 0, 'provider adds no separate DR');
      assert.ok(Math.abs(drOf(SOURCE_BY_ID.resist, state) - cell(`B${row}`)) < 1e-6);
      continue;
    }

    if (id === 'energy-diffusion') {
      // Glossary: 10%. The sheet still says 5%.
      assert.ok(Math.abs(drOf(source, state) - 0.1) < 1e-12);
      continue;
    }

    const expected = cell(`B${row}`);
    assert.equal(typeof expected, 'number', `missing B${row}`);
    const tolerance = id === 'frost-armor' ? 1e-4 : 1e-6;
    assert.ok(
      Math.abs(drOf(source, state) - expected) <= tolerance,
      `${source.name} (row ${row}): ${drOf(source, state)} vs sheet ${expected}`,
    );
  }
});

test('EHP and total DR match the sheet defaults', () => {
  const result = compute(defaults());
  assert.equal(result.totalDR, 0);
  assert.equal(result.multiplier, 1);
  assert.deepEqual(result.ehp, { health: 70, shields: 130, overshield: 0, total: 200 });
  assert.equal(result.activeCount, 0);
});

test('EHP exclusions follow the sheet (health / shields / overshield)', () => {
  const state = defaults();
  state['base-pve'] = true;
  state['critical-health'] = true;
  state['void-overshield'] = true;

  const result = compute(state);
  const all = 0.7 * 0.655 * 0.3;

  assert.ok(Math.abs(result.totalDR - (1 - all)) < 1e-12);
  assert.ok(Math.abs(result.multiplier - all) < 1e-12);
  assert.ok(Math.abs(result.ehp.health - 70 / (0.7 * 0.655)) < 1e-9);
  assert.ok(Math.abs(result.ehp.shields - 130 / 0.7) < 1e-9);
  assert.ok(Math.abs(result.ehp.overshield - 40 / all) < 1e-9);
  assert.ok(
    Math.abs(result.ehp.total - (70 / (0.7 * 0.655) + 130 / 0.7 + 40 / all)) < 1e-9,
  );
});

test('Resist tiers match the sheet polynomial', () => {
  [0.09999997, 0.25, 0.4, 0.5].forEach((expected, index) => {
    const state = defaults();
    state.resist = index + 1;
    assert.ok(Math.abs(drOf(SOURCE_BY_ID.resist, state) - expected) < 1e-5);
  });
});

test('Resist providers share one value and the highest tier wins', () => {
  const state = defaults();
  state['emergency-reinforcement'] = true;
  assert.equal(effectiveResist(state), 1);
  assert.ok(Math.abs(drOf(SOURCE_BY_ID.resist, state) - 0.09999997) < 1e-6);

  state.promised = true;
  assert.equal(effectiveResist(state), 2);
  assert.ok(Math.abs(drOf(SOURCE_BY_ID.resist, state) - 0.25) < 1e-6);

  state.swordmaster = true;
  assert.equal(effectiveResist(state), 4);
  assert.ok(Math.abs(drOf(SOURCE_BY_ID.resist, state) - 0.5) < 1e-6);

  // Manual Resist is included in the max.
  state.swordmaster = false;
  state.resist = 3;
  assert.equal(effectiveResist(state), 3);
  state['emergency-reinforcement'] = false;
  assert.equal(effectiveResist(state), 3, 'manual x3 beats Promised x2');
  state.resist = 0;
  assert.equal(effectiveResist(state), 2);

  // Gifted Conviction is a stack provider with x2–x4.
  state['gifted-conviction'] = 4;
  assert.equal(effectiveResist(state), 4);
  state.promised = false;
  assert.equal(effectiveResist(state), 4);
  state['gifted-conviction'] = 2;
  assert.equal(effectiveResist(state), 2);
  assert.equal(drOf(SOURCE_BY_ID.promised, state), 0);
  assert.equal(valueAt(SOURCE_BY_ID.promised, state), 0);
});

test('provider sources expose their granted Resist tier', () => {
  const cases = [
    ['emergency-reinforcement', 1],
    ['promised', 2],
    ['swordmaster', 4],
  ];
  for (const [id, grant] of cases) {
    const state = defaults();
    state[id] = true;
    assert.equal(resistGranted(SOURCE_BY_ID[id], state), grant);
  }

  const gifted = SOURCE_BY_ID['gifted-conviction'];
  const state = defaults();
  state['gifted-conviction'] = 3;
  assert.equal(resistGranted(gifted, state), 3);
  assert.deepEqual(gifted.stacks.options, [2, 3, 4]);
});

test('ACD/0 and Exodus Down use one stack selector each', () => {
  const acd = SOURCE_BY_ID['acd0-feedback'];
  [0.233, 0.467, 0.7, 0.733, 0.767, 0.8].forEach((expected, index) => {
    const state = defaults();
    state['acd0-feedback'] = index + 1;
    assert.ok(Math.abs(drOf(acd, state) - expected) < 1e-12);
  });

  const exodus = SOURCE_BY_ID['exodus-down'];
  [0.13, 0.21, 0.295, 0.31, 0.33, 0.35].forEach((expected, index) => {
    const state = defaults();
    state['exodus-down'] = index + 1;
    assert.ok(Math.abs(drOf(exodus, state) - expected) < 1e-12);
  });

  assert.deepEqual(acd.stacks.options, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(exodus.stacks.options, [1, 2, 3, 4, 5, 6]);
});

test('Spark of Resistance reacts to Resist, Frost Armor and Woven Mail', () => {
  const spark = SOURCE_BY_ID.spark;
  const state = defaults();
  state.spark = true;
  assert.equal(drOf(spark, state), 0.25);

  state.resist = 1;
  assert.ok(Math.abs(drOf(spark, state) - 0.15) < 1e-6);

  state.resist = 2;
  assert.ok(Math.abs(drOf(spark, state)) < 1e-5);

  state.resist = 1;
  state['frost-armor'] = 5;
  assert.ok(Math.abs(drOf(spark, state) - 0.15) < 1e-6, 'Frost Armor alone -> 15% tier');

  state['woven-mail'] = true;
  assert.ok(Math.abs(drOf(spark, state) - 0.075) < 1e-6, 'FA + WM + Resist x1 -> 7.5%');
});

test('a Resist provider feeds the interaction rules', () => {
  const spark = SOURCE_BY_ID.spark;
  const state = defaults();
  state.spark = true;
  state.promised = true;
  assert.equal(effectiveResist(state), 2);
  assert.ok(Math.abs(drOf(spark, state)) < 1e-5, 'Resist x2 disables Spark of Resistance');
});

test('Facet of Protection reacts to Resist and Transcendence', () => {
  const facet = SOURCE_BY_ID['facet-of-protection'];
  const state = defaults();
  state['facet-of-protection'] = true;
  assert.equal(drOf(facet, state), 0.15);

  state.transcendence = true;
  assert.equal(drOf(facet, state), 0.25);

  state.resist = 1;
  assert.ok(Math.abs(drOf(facet, state) - 0.15) < 1e-6, 'Transcendent + Resist x1 -> 15%');

  state.transcendence = false;
  assert.ok(Math.abs(drOf(facet, state) - 0.075) < 1e-6, 'Resist x1 -> 7.5%');
});

test('Frost Armor scales per stack from 1 to 7', () => {
  const frost = SOURCE_BY_ID['frost-armor'];
  const state = defaults();

  state['frost-armor'] = 7;
  assert.ok(Math.abs(drOf(frost, state) - 0.5) < 1e-9);

  state['frost-armor'] = 5;
  assert.ok(Math.abs(drOf(frost, state) - 0.3571428571) < 1e-9);

  state['frost-armor'] = 1;
  assert.ok(Math.abs(drOf(frost, state) - 0.0714285714) < 1e-9);

  state['frost-armor'] = 7;
  state.resist = 1;
  assert.ok(Math.abs(drOf(frost, state) - 0.42) < 1e-9);

  state.resist = 4;
  assert.ok(Math.abs(drOf(frost, state) - 0.18) < 1e-9);

  state.resist = 1;
  state['frost-armor'] = 5;
  assert.ok(Math.abs(drOf(frost, state) - 0.3) < 1e-9, '5 stacks + Resist x1 -> 30%');

  state['woven-mail'] = true;
  assert.ok(Math.abs(drOf(frost, state) - 0.2) < 1e-9, 'WM + Resist x1, 5 stacks -> 20%');

  state.resist = 4;
  state['frost-armor'] = 7;
  assert.ok(Math.abs(drOf(frost, state) - 0.22) < 1e-9, 'WM + Resist x4, 7 stacks -> 22%');
});

test('Frost Armor accepts all 1–7 stacks without Whisper state', () => {
  const frost = SOURCE_BY_ID['frost-armor'];
  assert.deepEqual(frost.stacks.options, [1, 2, 3, 4, 5, 6, 7]);
  const state = defaults();
  for (let stacks = 1; stacks <= 7; stacks += 1) {
    state['frost-armor'] = stacks;
    assert.ok(drOf(frost, state) > 0);
  }
});

test('Sword Guard scales from 82.5% to 95%', () => {
  const sword = SOURCE_BY_ID['sword-guard'];
  [0, 50, 100].forEach((stat) => {
    const state = defaults();
    state['sword-guard'] = stat;
    assert.ok(Math.abs(drOf(sword, state) - (0.825 + 0.00125 * stat)) < 1e-12);
  });
});

test('100% sources give infinite EHP without NaN', () => {
  const state = defaults();
  state['taking-cover'] = true;
  let result = compute(state);
  assert.equal(result.totalDR, 1);
  assert.equal(result.multiplier, 0);
  assert.equal(result.ehp.health, Infinity);
  assert.equal(result.ehp.shields, Infinity);
  assert.equal(result.ehp.overshield, 0);
  assert.equal(result.ehp.total, Infinity);

  state['void-overshield'] = true;
  result = compute(state);
  assert.equal(result.ehp.overshield, Infinity);
  assert.ok(!Number.isNaN(result.ehp.total));
});

test('no user-facing source text still says AoE', () => {
  const fields = [
    ...SOURCES.flatMap((source) => [source.name, source.note ?? '', source.info ?? '', source.detail ?? '']),
    ...CATEGORIES.flatMap((category) => [category.name, category.blurb]),
  ];
  for (const field of fields) {
    assert.ok(!/\bAoE\b/.test(field), `AoE found in: ${field}`);
  }
});

test('sanitizes shared state', () => {
  const state = sanitizeState({
    resist: 99,
    'frost-armor': '3',
    'base-pve': 'true',
    nonsense: 5,
    'sword-guard': 42,
  });
  assert.equal(state.resist, 4);
  assert.equal(state['frost-armor'], 3);
  assert.equal(state['base-pve'], true);
  assert.equal(state['sword-guard'], 40);
  assert.equal(state.nonsense, undefined);
  assert.equal(state['golden-gun'], false);
});

test('share tokens are compact and round-trip', () => {
  assert.equal(encodeShare(defaults()), '');

  const sparseState = defaults();
  sparseState['base-pve'] = true;
  sparseState.resist = 2;
  sparseState.spark = true;
  const sparse = encodeShare(sparseState);
  assert.ok(sparse.length <= 16, `token too long: ${sparse}`);
  assert.ok(!sparse.includes(','));
  const sparseBack = decodeShare(sparse);
  assert.equal(sparseBack['base-pve'], true);
  assert.equal(sparseBack.resist, 2);
  assert.equal(sparseBack.spark, true);

  const denseState = defaults();
  for (const source of SOURCES) {
    if (source.kind === 'stacks') denseState[source.id] = source.stacks.options[source.stacks.options.length - 1];
    else denseState[source.id] = true;
  }
  const dense = encodeShare(denseState);
  assert.ok(dense.startsWith('1d'), `expected dense token, got ${dense}`);
  const denseBack = decodeShare(dense);
  for (const source of SOURCES) {
    assert.equal(isActive(source, denseBack), true, `${source.id} missing from dense token`);
    if (source.kind === 'stacks') {
      assert.equal(stacksIn(denseBack, source.id), source.stacks.options[source.stacks.options.length - 1]);
    }
  }

  const legacy = Buffer.from(JSON.stringify({ v: 1, s: { 'base-pve': true, resist: 2 } })).toString('base64url');
  const legacyBack = decodeShare(legacy);
  assert.equal(legacyBack['base-pve'], true);
  assert.equal(legacyBack.resist, 2);

  assert.equal(decodeShare('not-a-token'), null);
});

test('random states never produce NaN or out-of-range values', () => {
  let seed = 123456789;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };

  for (let iteration = 0; iteration < 500; iteration += 1) {
    const state = defaults();
    for (const source of SOURCES) {
      if (source.kind === 'stacks') {
        if (random() < 0.35) {
          state[source.id] = source.stacks.options[Math.floor(random() * source.stacks.options.length)];
        }
      } else {
        state[source.id] = random() < 0.3;
      }
    }

    const result = compute(state);
    assert.ok(!Number.isNaN(result.totalDR));
    assert.ok(result.totalDR >= 0 && result.totalDR <= 1, `totalDR ${result.totalDR}`);
    for (const key of ['health', 'shields', 'overshield', 'total']) {
      assert.ok(!Number.isNaN(result.ehp[key]), `${key} is NaN`);
      assert.ok(result.ehp[key] >= 0, `${key} is negative`);
    }
    for (const row of result.rows) {
      assert.ok(!Number.isNaN(row.dr), `${row.id} is NaN`);
      assert.ok(row.dr >= 0 && row.dr <= 1, `${row.id} dr ${row.dr}`);
    }
  }
});
