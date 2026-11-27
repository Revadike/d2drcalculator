'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DR = require('../assets/sources.js');
const sheet = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'source.json'), 'utf8')
).sheets['Damage Resist Calculator'];

const calcCell = (ref) => sheet[ref];

function sheetStack(row) {
  const cell = sheet['F' + row];
  return cell && cell.v != null ? Number(cell.v) : null;
}

/** State that mirrors the sheet's default stack dropdowns for one active row. */
function singleSourceState(src) {
  const state = DR.defaults();
  if (src.kind === 'stacks') {
    const n = sheetStack(src.row);
    state[src.id] = n == null ? src.stacks.initial : n;
  } else {
    state[src.id] = true;
  }
  return state;
}

test('every sheet row 9-97 is represented exactly once', () => {
  const rows = DR.SOURCES.map((s) => s.row).sort((a, b) => a - b);
  const expected = [];
  for (let r = 9; r <= 97; r++) expected.push(r);
  assert.deepEqual(rows, expected);
  assert.equal(DR.SOURCES.length, 89);
  assert.equal(new Set(DR.SOURCES.map((s) => s.id)).size, 89);
});

test('every flat and formula value matches the sheet cached value', () => {
  for (const src of DR.SOURCES) {
    const cached = calcCell('B' + src.row);
    assert.ok(cached, `missing B${src.row} for ${src.name}`);
    const ours = DR.drOf(src, singleSourceState(src));
    const tolerance = src.id === 'frost-armor' ? 1e-4 : 1e-6;
    assert.ok(
      Math.abs(ours - cached.v) <= tolerance,
      `${src.name} (row ${src.row}): ours ${ours} vs sheet ${cached.v}`
    );
  }
});

test('EHP and total DR match the sheet defaults', () => {
  const result = DR.compute(DR.defaults());
  assert.equal(result.totalDR, 0);
  assert.equal(result.multiplier, 1);
  assert.equal(result.ehp.health, 70);
  assert.equal(result.ehp.shields, 130);
  assert.equal(result.ehp.overshield, 0);
  assert.equal(result.ehp.total, 200);
  assert.equal(result.activeCount, 0);
});

test('EHP exclusions follow the sheet (health / shields / overshield)', () => {
  const state = DR.defaults();
  state['base-pve'] = true;
  state['critical-health'] = true;
  state['void-overshield'] = true;

  const result = DR.compute(state);
  const all = 0.7 * 0.655 * 0.3;

  assert.ok(Math.abs(result.totalDR - (1 - all)) < 1e-12);
  assert.ok(Math.abs(result.multiplier - all) < 1e-12);
  assert.ok(Math.abs(result.ehp.health - 70 / (0.7 * 0.655)) < 1e-9);
  assert.ok(Math.abs(result.ehp.shields - 130 / 0.7) < 1e-9);
  assert.ok(Math.abs(result.ehp.overshield - 40 / all) < 1e-9);
  assert.ok(
    Math.abs(result.ehp.total - (70 / (0.7 * 0.655) + 130 / 0.7 + 40 / all)) < 1e-9
  );
});

test('Resist tiers match the sheet polynomial', () => {
  const expected = [0.09999997, 0.25, 0.4, 0.5];
  expected.forEach((want, i) => {
    const state = DR.defaults();
    state.resist = i + 1;
    const got = DR.drOf(DR.SOURCE_BY_ID.resist, state);
    assert.ok(Math.abs(got - want) < 1e-5, `Resist x${i + 1}: ${got}`);
  });
});

test('Spark of Resistance reacts to Resist, Frost Armor and Woven Mail', () => {
  const spark = DR.SOURCE_BY_ID.spark;
  const state = DR.defaults();
  state.spark = true;
  assert.equal(DR.drOf(spark, state), 0.25);

  state.resist = 1;
  assert.ok(Math.abs(DR.drOf(spark, state) - 0.15) < 1e-6);

  state.resist = 2;
  assert.ok(Math.abs(DR.drOf(spark, state)) < 1e-5);

  state.resist = 1;
  state['frost-armor'] = 5;
  assert.ok(Math.abs(DR.drOf(spark, state) - 0.15) < 1e-6, 'Frost Armor alone -> 15% tier');

  state['woven-mail'] = true;
  assert.ok(Math.abs(DR.drOf(spark, state) - 0.075) < 1e-6, 'FA + WM + Resist x1 -> 7.5%');
});

test('Facet of Protection reacts to Resist and Transcendence', () => {
  const facet = DR.SOURCE_BY_ID['facet-of-protection'];
  const state = DR.defaults();
  state['facet-of-protection'] = true;
  assert.equal(DR.drOf(facet, state), 0.15);

  state.transcendence = true;
  assert.equal(DR.drOf(facet, state), 0.25);

  state.resist = 1;
  assert.ok(Math.abs(DR.drOf(facet, state) - 0.15) < 1e-6, 'Transcendent + Resist x1 -> 15%');

  state.transcendence = false;
  assert.ok(Math.abs(DR.drOf(facet, state) - 0.075) < 1e-6, 'Resist x1 -> 7.5%');
});

test('Frost Armor scales per stack (glossary model, identical at 7 stacks)', () => {
  const frost = DR.SOURCE_BY_ID['frost-armor'];
  const state = DR.defaults();
  state['frost-armor'] = 7;
  assert.ok(Math.abs(DR.drOf(frost, state) - 0.5) < 1e-9);

  state.resist = 1;
  assert.ok(Math.abs(DR.drOf(frost, state) - 0.42) < 1e-9);

  state.resist = 4;
  assert.ok(Math.abs(DR.drOf(frost, state) - 0.18) < 1e-9);

  state.resist = 1;
  state['frost-armor'] = 5;
  assert.ok(Math.abs(DR.drOf(frost, state) - 0.3) < 1e-9, '5 stacks + Resist x1 -> 30%');

  state['woven-mail'] = true;
  assert.ok(Math.abs(DR.drOf(frost, state) - 0.2) < 1e-9, 'WM + Resist x1, 5 stacks -> 20%');

  state.resist = 4;
  state['frost-armor'] = 7;
  assert.ok(Math.abs(DR.drOf(frost, state) - 0.22) < 1e-9, 'WM + Resist x4, 7 stacks -> 22%');
});

test('Sword Guard scales from 82.5% to 95%', () => {
  const sword = DR.SOURCE_BY_ID['sword-guard'];
  [0, 50, 100].forEach((stat) => {
    const state = DR.defaults();
    state['sword-guard'] = stat;
    assert.ok(Math.abs(DR.drOf(sword, state) - (0.825 + 0.00125 * stat)) < 1e-12);
  });
});

test('100% sources give infinite EHP without NaN', () => {
  const state = DR.defaults();
  state['taking-cover'] = true;
  let result = DR.compute(state);
  assert.equal(result.totalDR, 1);
  assert.equal(result.multiplier, 0);
  assert.equal(result.ehp.health, Infinity);
  assert.equal(result.ehp.shields, Infinity);
  assert.equal(result.ehp.overshield, 0);
  assert.equal(result.ehp.total, Infinity);

  state['void-overshield'] = true;
  result = DR.compute(state);
  assert.equal(result.ehp.overshield, Infinity);
  assert.ok(!Number.isNaN(result.ehp.total));
});

test('sanitizes shared state', () => {
  const state = DR.sanitizeState({
    resist: 99,
    'frost-armor': '3',
    'base-pve': 'true',
    nonsense: 5,
    'sword-guard': 42
  });
  assert.equal(state.resist, 4);
  assert.equal(state['frost-armor'], 3);
  assert.equal(state['base-pve'], true);
  assert.equal(state['sword-guard'], 40);
  assert.equal(state.nonsense, undefined);
  assert.equal(state['golden-gun'], false);
});

test('random states never produce NaN or out-of-range values', () => {
  let seed = 123456789;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };

  for (let i = 0; i < 500; i++) {
    const state = DR.defaults();
    for (const src of DR.SOURCES) {
      if (src.kind === 'stacks') {
        if (rand() < 0.35) {
          const opts = src.stacks.options;
          state[src.id] = opts[Math.floor(rand() * opts.length)];
        }
      } else {
        state[src.id] = rand() < 0.3;
      }
    }
    state.whisperOfRime = rand() < 0.5;

    const result = DR.compute(state);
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
