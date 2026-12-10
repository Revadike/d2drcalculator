#!/usr/bin/env node
/**
 * List what changed in AndrisBorbas/d2-knowledge since the recorded DDC sync
 * point, so a DDC update can be reviewed before touching the calculator.
 *
 * Usage:
 *   node scripts/ddc-changes.mjs                 # diff docs/ddc-sync.json -> origin/main
 *   node scripts/ddc-changes.mjs --since 77007d3 # diff an explicit commit/tag
 *   node scripts/ddc-changes.mjs --update        # record origin/main as the new sync point
 *   node scripts/ddc-changes.mjs --tabs "Weapon Perks,Armor Perks"
 *   node scripts/ddc-changes.mjs --live "Weapon Perks"   # also diff the live sheet tab
 *   node scripts/ddc-changes.mjs --live all             # live-diff every active tab
 *
 * The clone is cached in the OS temp directory and fetched on every run.
 * No dependencies: Node's child_process and the git CLI only.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SYNC_FILE = join(ROOT, 'docs', 'ddc-sync.json');
const UPSTREAM = 'https://github.com/AndrisBorbas/d2-knowledge.git';
const BRANCH = 'origin/main';
const SHEET_FILES = {
  'ddc-sheet.json': 'the DDC sheet (all tabs)',
  'compendium.json': 'the parsed Compendium glossary',
  'weapon-perks.json': 'perk / origin-trait text',
  'clarity.json': 'Clarity reference text',
  'weapons.json': 'Aegis DPS / boss data',
  'aegis-damage.json': 'Aegis damage sheet',
  'aegis-endgame.json': 'Aegis endgame tiers',
};

const LIVE_GIDS = {
  'Weapon Perks': 1662574278,
  'Armor Perks': 1287885342,
  'Artifact Perks': 473308249,
  'Armor Mods': 1934379638,
  Arc: 618967225,
  Solar: 1186062409,
  Void: 1907852650,
  Stasis: 1088259962,
  Strand: 1870531554,
  Prismatic: 1918152785,
  'Exotic Class': 20898389,
  'Class Abilities': 527596209,
  'Exotic Weapons': 441434520,
  'Exotic Armors': 1500097863,
  'Game Mechanics': 1800463143,
};
const LIVE_SHEET = '1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
if (flag('--help') || flag('-h')) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
  process.exit(0);
}

const cache = resolve(option('--cache', join(tmpdir(), 'd2-knowledge-cache')));
const tabsFilter = option('--tabs', '')
  .split(',')
  .map((t) => t.trim().toLowerCase())
  .filter(Boolean);

const git = (argv, opts = {}) => execFileSync('git', argv, {
  cwd: existsSync(join(cache, '.git')) ? cache : undefined,
  encoding: 'utf8',
  maxBuffer: 256 * 1024 * 1024,
  ...opts,
}).trim();

function ensureClone() {
  if (existsSync(join(cache, '.git'))) {
    git(['fetch', '--quiet', '--filter=blob:none', 'origin', 'main'], { cwd: cache });
  } else {
    mkdirSync(dirname(cache), { recursive: true });
    execFileSync('git', ['clone', '--quiet', '--filter=blob:none', UPSTREAM, cache], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
  }
  return git(['rev-parse', BRANCH], { cwd: cache });
}

function readSyncPoint() {
  if (!existsSync(SYNC_FILE)) return null;
  try {
    return JSON.parse(readFileSync(SYNC_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function readData(rev, file) {
  try {
    return JSON.parse(git(['show', `${rev}:data/${file}`], { cwd: cache }));
  } catch {
    return null;
  }
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const tokens = (s) => clean(s).split(' ').filter(Boolean);

/** Words present only in one side of a changed text, with a little context. */
function tokenDiff(before, after, limit = 180) {
  const a = tokens(before);
  const b = tokens(after);
  if (a.length * b.length > 250000) {
    return [`  - ${clean(before).slice(0, limit * 4)}`, `  + ${clean(after).slice(0, limit * 4)}`];
  }
  const dp = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      i += 1;
      j += 1;
    } else if (j < b.length && (i === a.length || dp[i][j + 1] >= dp[i + 1][j])) {
      const start = j;
      while (j < b.length && !(i < a.length && a[i] === b[j])) j += 1;
      out.push(`  + ${b.slice(start, j).join(' ')}`);
    } else if (i < a.length) {
      const start = i;
      while (i < a.length && !(j < b.length && a[i] === b[j])) i += 1;
      out.push(`  - ${a.slice(start, i).join(' ')}`);
    }
  }
  return out.map((line) => (line.length > 240 ? `${line.slice(0, 237)}...` : line));
}

/** Rows of a sheet tab, without trailing empty cells or blank rows. */
function sheetRows(grid) {
  return grid
    .map((row) => {
      const cells = (row ?? []).map((cell) => clean(cell));
      while (cells.length && cells[cells.length - 1] === '') cells.pop();
      return cells.join(' || ');
    })
    .filter(Boolean);
}

const tokenSet = (row) => new Set(tokens(row.toLowerCase()));
const dice = (a, b) => {
  let shared = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const word of small) if (large.has(word)) shared += 1;
  return (2 * shared) / (a.size + b.size || 1);
};

function diffSheet(before, after) {
  const oldGrid = before?.grid ?? {};
  const newGrid = after?.grid ?? {};
  let total = 0;
  for (const tab of Object.keys(newGrid)) {
    if (tabsFilter.length && !tabsFilter.some((t) => tab.toLowerCase().includes(t))) continue;
    const oldRows = sheetRows(oldGrid[tab] ?? []);
    const newRows = sheetRows(newGrid[tab] ?? []);
    const oldSet = new Set(oldRows);
    const newSet = new Set(newRows);
    const removed = oldRows.filter((row) => !newSet.has(row));
    const added = newRows.filter((row) => !oldSet.has(row));
    if (!removed.length && !added.length) continue;

    const pairs = [];
    const taken = new Set();
    const removedSets = new Map(removed.map((row) => [row, tokenSet(row)]));
    for (const row of added) {
      const rowSet = tokenSet(row);
      let best = null;
      let score = 0.62;
      for (const candidate of removed) {
        if (taken.has(candidate)) continue;
        const value = dice(rowSet, removedSets.get(candidate));
        if (value > score) {
          score = value;
          best = candidate;
        }
      }
      if (best) {
        taken.add(best);
        pairs.push([best, row]);
      }
    }
    const addedOnly = added.filter((row) => !pairs.some((pair) => pair[1] === row));
    const removedOnly = removed.filter((row) => !taken.has(row));
    if (!pairs.length && !addedOnly.length && !removedOnly.length) continue;

    total += pairs.length + addedOnly.length + removedOnly.length;
    console.log(`\n## ${tab} — ${pairs.length} modified, ${addedOnly.length} added, ${removedOnly.length} removed`);
    for (const [beforeRow, afterRow] of pairs) {
      const name = beforeRow.split(' || ')[0].slice(0, 70);
      console.log(`\n~ ${name}`);
      for (const line of tokenDiff(beforeRow, afterRow)) console.log(line);
    }
    for (const row of addedOnly) console.log(`\n+ ${row.slice(0, 400)}`);
    for (const row of removedOnly) console.log(`\n- ${row.slice(0, 400)}`);
  }
  return total;
}

function entryMap(data) {
  const list = data?.entries ?? data?.relatedEntries ?? [];
  return new Map(list.filter((entry) => entry?.id).map((entry) => [entry.id, entry]));
}

function diffEntries(before, after, label) {
  const oldMap = entryMap(before);
  const newMap = entryMap(after);
  const wanted = (entry) => !tabsFilter.length
    || tabsFilter.some((tab) => String(entry.tab ?? label).toLowerCase().includes(tab));
  const changed = [];
  const added = [];
  for (const [id, entry] of newMap) {
    if (!wanted(entry)) continue;
    if (!oldMap.has(id)) {
      added.push(entry);
      continue;
    }
    const old = oldMap.get(id);
    if (clean(old.description) !== clean(entry.description) || old.title !== entry.title) {
      changed.push([old, entry]);
    }
  }
  const removed = [...oldMap.values()].filter((entry) => !newMap.has(entry.id) && wanted(entry));
  if (!changed.length && !added.length && !removed.length) return 0;

  console.log(`\n## ${label} — ${changed.length} modified, ${added.length} added, ${removed.length} removed`);
  for (const [old, entry] of changed) {
    console.log(`\n~ ${entry.title} [${entry.tab ?? label}] (${entry.id})`);
    if (old.title !== entry.title) console.log(`  title: ${old.title} -> ${entry.title}`);
    for (const line of tokenDiff(old.description ?? '', entry.description ?? '')) console.log(line);
  }
  for (const entry of added) console.log(`\n+ ${entry.title} [${entry.tab ?? label}] (${entry.id})`);
  for (const entry of removed) console.log(`\n- ${entry.title} [${entry.tab ?? label}] (${entry.id})`);
  return changed.length + added.length + removed.length;
}

function diffClarity(before, after) {
  const oldMap = before ?? {};
  const newMap = after ?? {};
  const changed = [];
  for (const [hash, entry] of Object.entries(newMap)) {
    if (oldMap[hash] && JSON.stringify(oldMap[hash]) !== JSON.stringify(entry)) {
      changed.push(entry.name ?? hash);
    }
  }
  if (!changed.length) return 0;
  console.log(`\n## Clarity reference — ${changed.length} changed`);
  for (const name of changed) console.log(`~ ${name}`);
  return changed.length;
}

function diffWeapons(before, after) {
  if (!before || !after) return 0;
  let count = 0;
  for (const key of ['exotics', 'tierRows', 'archetypes', 'damageShots', 'sustained', 'swaps', 'bosses']) {
    if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
    const oldList = Array.isArray(before[key]) ? before[key] : [];
    const newList = Array.isArray(after[key]) ? after[key] : [];
    const nameOf = (item) => item?.name ?? item?.boss ?? item?.id ?? '?';
    const oldMap = new Map(oldList.map((item) => [nameOf(item), item]));
    const newMap = new Map(newList.map((item) => [nameOf(item), item]));
    const changed = [...newMap.keys()].filter((name) => oldMap.has(name)
      && JSON.stringify(oldMap.get(name)) !== JSON.stringify(newMap.get(name)));
    const added = [...newMap.keys()].filter((name) => !oldMap.has(name));
    if (!changed.length && !added.length && oldList.length === newList.length) continue;
    count += changed.length + added.length;
    console.log(`\n## Aegis ${key} — ${changed.length} changed, ${added.length} added`);
    for (const name of changed.slice(0, 40)) console.log(`~ ${name}`);
    if (changed.length > 40) console.log(`... ${changed.length - 40} more`);
    for (const name of added.slice(0, 40)) console.log(`+ ${name}`);
  }
  return count;
}

const columnName = (index) => {
  let name = '';
  let n = index;
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
};

async function fetchLiveRows(gid, width, maxRows = 700) {
  const cells = {};
  let start = 1;
  let win = 10;
  let fails = 0;
  let empty = 0;
  while (start <= maxRows && fails < 6) {
    const range = `A${start}:${columnName(width + 2)}${start + win - 1}`;
    const url = `https://docs.google.com/spreadsheets/d/${LIVE_SHEET}/gviz/tq?tqx=out:json&gid=${gid}`
      + `&range=${encodeURIComponent(range)}`;
    let raw = null;
    for (let attempt = 0; attempt < 4 && raw === null; attempt += 1) {
      try {
        const response = await fetch(url);
        const text = await response.text();
        if (text.includes('"status":"ok"')) raw = text;
      } catch {
        // retry
      }
    }
    if (raw === null || raw.length > 46000) {
      if (win === 1) {
        fails += 1;
        start += 1;
      } else {
        win = Math.max(1, Math.floor(win / 2));
      }
      continue;
    }
    const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    let filled = 0;
    for (const [offset, row] of (json.table.rows ?? []).entries()) {
      const values = (row.c ?? []).map((cell) => (cell?.v === null || cell?.v === undefined ? '' : String(cell.v)));
      while (values.length && values[values.length - 1] === '') values.pop();
      if (values.some((value) => value.trim())) {
        cells[start + offset] = values;
        filled += 1;
      }
    }
    empty = filled === 0 ? empty + 1 : 0;
    if (empty >= 5) break;
    start += win;
  }
  return cells;
}

function liveRows(cells) {
  return Object.keys(cells)
    .sort((a, b) => Number(a) - Number(b))
    .flatMap((key) => sheetRows([cells[key]]));
}

function printLiveDiff(tab, snapshotRows, live) {
  const oldSet = new Set(snapshotRows);
  const newSet = new Set(live);
  const removed = snapshotRows.filter((row) => !newSet.has(row));
  const added = live.filter((row) => !oldSet.has(row));
  if (!removed.length && !added.length) {
    console.log(`  ${tab}: identical to the d2-knowledge snapshot.`);
    return 0;
  }
  const pairs = [];
  const taken = new Set();
  const removedSets = new Map(removed.map((row) => [row, tokenSet(row)]));
  for (const row of added) {
    const rowSet = tokenSet(row);
    let best = null;
    let score = 0.62;
    for (const candidate of removed) {
      if (taken.has(candidate)) continue;
      const value = dice(rowSet, removedSets.get(candidate));
      if (value > score) {
        score = value;
        best = candidate;
      }
    }
    if (best) {
      taken.add(best);
      pairs.push([best, row]);
    }
  }
  const addedOnly = added.filter((row) => !pairs.some((pair) => pair[1] === row));
  const removedOnly = removed.filter((row) => !taken.has(row));
  console.log(`  ${tab}: ${pairs.length} modified, ${addedOnly.length} added, ${removedOnly.length} removed vs the snapshot.`);
  for (const [beforeRow, afterRow] of pairs) {
    console.log(`  ~ ${beforeRow.split(' || ')[0].slice(0, 70)}`);
    for (const line of tokenDiff(beforeRow, afterRow, 80)) console.log(`  ${line.trim()}`);
  }
  for (const row of addedOnly) console.log(`  + ${row.slice(0, 300)}`);
  for (const row of removedOnly) console.log(`  - ${row.slice(0, 300)}`);
  return pairs.length + addedOnly.length + removedOnly.length;
}

async function checkLive(snapshot) {
  const requested = option('--live', '');
  const names = requested === 'all'
    ? Object.keys(LIVE_GIDS)
    : Object.keys(LIVE_GIDS).filter((name) => name.toLowerCase().includes(requested.toLowerCase()));
  if (!names.length) {
    console.error(`--live "${requested}" does not name a known tab.`);
    return;
  }
  console.log(`\n## Live DDC check (${names.join(', ')})`);
  for (const name of names) {
    const snapshotGrid = snapshot?.grid?.[name];
    if (!snapshotGrid) {
      console.log(`  ${name}: not in the d2-knowledge snapshot (excluded upstream); open the live tab directly.`);
      continue;
    }
    const width = Math.max(...snapshotGrid.map((row) => (row ?? []).length), 10);
    try {
      const cells = await fetchLiveRows(LIVE_GIDS[name], width);
      printLiveDiff(name, sheetRows(snapshotGrid), liveRows(cells));
    } catch (error) {
      console.log(`  ${name}: live fetch failed (${error.message}). Open the sheet in a browser.`);
    }
  }
}

const head = ensureClone();
const sync = readSyncPoint();
const since = option('--since', sync?.commit);

if (!since) {
  console.error('No --since given and docs/ddc-sync.json has no commit.');
  process.exit(2);
}
let base;
try {
  base = git(['rev-parse', since], { cwd: cache });
} catch {
  console.error(`Cannot resolve ${since} in the d2-knowledge clone.`);
  process.exit(2);
}

console.log(`d2-knowledge ${base.slice(0, 10)} -> ${head.slice(0, 10)}`);
if (base === head) {
  console.log('No new d2-knowledge data commits. Next: check the live DDC sheet (step 3).');
} else {
  let total = 0;
  for (const [file, label] of Object.entries(SHEET_FILES)) {
    const before = readData(base, file);
    const after = readData(head, file);
    if (!before || !after) continue;
    if (file === 'ddc-sheet.json') total += diffSheet(before, after);
    else if (file === 'compendium.json' || file === 'weapon-perks.json') total += diffEntries(before, after, label);
    else if (file === 'clarity.json') total += diffClarity(before, after);
    else if (file === 'weapons.json') total += diffWeapons(before, after);
    else if (file.startsWith('aegis-')) {
      const oldTabs = Object.keys(before.grid ?? {});
      const newTabs = Object.keys(after.grid ?? {});
      const changedTabs = [...new Set([...oldTabs, ...newTabs])]
        .filter((tab) => JSON.stringify(before.grid?.[tab]) !== JSON.stringify(after.grid?.[tab]));
      if (changedTabs.length) {
        total += changedTabs.length;
        console.log(`\n## ${label} — changed tabs: ${changedTabs.join(', ')}`);
      }
    }
  }
  console.log(`\n${total} DDC change(s) listed above.`);
}

if (flag('--live')) {
  const snapshot = readData(head, 'ddc-sheet.json');
  await checkLive(snapshot);
}

if (flag('--update')) {
  const next = {
    repository: 'AndrisBorbas/d2-knowledge',
    commit: head,
    checked: new Date().toISOString().slice(0, 10),
  };
  writeFileSync(SYNC_FILE, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`\nRecorded ${head.slice(0, 10)} in ${SYNC_FILE}.`);
}
console.log('\nNext: open the live DDC sheet and confirm the same rows, then update assets/sources.js\nfor anything the changelog missed (the sheet can be ahead of d2-knowledge).');
