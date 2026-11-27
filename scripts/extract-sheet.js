#!/usr/bin/env node
/**
 * Extract every cell's formula and cached value from an .xlsx workbook.
 *
 * Dependency-free: reads the ZIP container and the SpreadsheetML XML directly.
 * This is reference tooling only; the website never reads the generated JSON.
 *
 * Usage:
 *   node scripts/extract-sheet.js docs/sheet.xlsx docs/sheet.json
 */

import fs from 'node:fs';
import zlib from 'node:zlib';

const readUInt16 = (buffer, offset) => buffer.readUInt16LE(offset);
const readUInt32 = (buffer, offset) => buffer.readUInt32LE(offset);

const findEndOfCentralDirectory = (buffer) => {
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset -= 1) {
    if (readUInt32(buffer, offset) === 0x06054b50) return offset;
  }
  throw new Error('Not a ZIP/xlsx file');
};

const readZip = (path) => {
  const buffer = fs.readFileSync(path);
  const eocd = findEndOfCentralDirectory(buffer);
  const entryCount = readUInt16(buffer, eocd + 10);
  let offset = readUInt32(buffer, eocd + 16);
  const entries = new Map();

  for (let index = 0; index < entryCount; index += 1) {
    if (readUInt32(buffer, offset) !== 0x02014b50) throw new Error('Bad ZIP central directory');
    const method = readUInt16(buffer, offset + 10);
    const compressedSize = readUInt32(buffer, offset + 20);
    const nameLength = readUInt16(buffer, offset + 28);
    const extraLength = readUInt16(buffer, offset + 30);
    const commentLength = readUInt16(buffer, offset + 32);
    const localOffset = readUInt32(buffer, offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    const localNameLength = readUInt16(buffer, localOffset + 26);
    const localExtraLength = readUInt16(buffer, localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

    if (method !== 0 && method !== 8) throw new Error(`Unsupported compression method ${method} for ${name}`);
    entries.set(name, method === 0 ? compressed : zlib.inflateRawSync(compressed));

    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
};

const decodeXml = (value) => value
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'")
  .replace(/&amp;/g, '&');

const attributes = (text) => Object.fromEntries(
  [...text.matchAll(/([\w:]+)="([^"]*)"/g)].map((match) => [match[1], decodeXml(match[2])]),
);

const textOf = (xml) => decodeXml(xml.replace(/<[^>]+>/g, ''));

const parseSharedStrings = (xml) => {
  if (!xml) return [];
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) => textOf(match[1]));
};

const parseRels = (xml) => {
  const rels = new Map();
  for (const match of xml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const attrs = attributes(match[1]);
    rels.set(attrs.Id, attrs.Target);
  }
  return rels;
};

const normalizeTarget = (target) => {
  const clean = target.replace(/^\/+/, '');
  return clean.startsWith('xl/') ? clean : `xl/${clean}`;
};

const parseCellValue = (type, raw, shared) => {
  if (raw == null) return null;
  if (type === 's') return shared[Number(raw)] ?? null;
  if (type === 'b') return raw === '1';
  if (type === 'e' || type === 'str') return decodeXml(raw);
  const number = Number(raw);
  return Number.isFinite(number) ? number : decodeXml(raw);
};

const colToNum = (col) => {
  let value = 0;
  for (const character of col.toUpperCase()) value = value * 26 + character.charCodeAt(0) - 64;
  return value;
};

const numToCol = (value) => {
  let column = '';
  let rest = value;
  while (rest > 0) {
    rest -= 1;
    column = String.fromCharCode(65 + (rest % 26)) + column;
    rest = Math.floor(rest / 26);
  }
  return column;
};

const cellRef = (ref) => {
  const match = ref.match(/^([A-Za-z]+)(\d+)$/);
  return match ? { col: colToNum(match[1]), row: Number(match[2]) } : null;
};

const translateFormula = (formula, fromRef, toRef) => {
  const from = cellRef(fromRef);
  const to = cellRef(toRef);
  if (!from || !to) return formula;
  const deltaRow = to.row - from.row;
  const deltaCol = to.col - from.col;
  return formula.split(/("(?:[^"]|"")*")/).map((part, index) => {
    if (index % 2 === 1) return part;
    return part.replace(/(?<![A-Za-z0-9_.$])(\$?)([A-Za-z]{1,3})(\$?)(\d+)/g, (whole, anchorCol, col, anchorRow, row) => {
      const nextCol = anchorCol ? colToNum(col) : colToNum(col) + deltaCol;
      const nextRow = anchorRow ? Number(row) : Number(row) + deltaRow;
      return nextCol > 0 && nextRow > 0 ? `${anchorCol}${numToCol(nextCol)}${anchorRow}${nextRow}` : whole;
    });
  }).join('');
};

const parseSheet = (xml, shared) => {
  const cells = {};
  // Empty cells are self-closing (<c r="A1" s="1"/>); drop them first so the
  // non-greedy cell matcher does not swallow the following rows.
  const content = xml.replace(/<c\b[^>]*\/>/g, '');
  for (const match of content.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
    const attrs = attributes(match[1]);
    if (!attrs.r) continue;
    const inner = match[2];
    const formulaMatch = inner.match(/<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/);
    const value = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
    const inline = inner.match(/<is\b[^>]*>([\s\S]*?)<\/is>/)?.[1];
    const cell = { f: null, v: inline != null ? textOf(inline) : parseCellValue(attrs.t, value, shared) };
    if (formulaMatch) {
      const formulaAttrs = attributes(formulaMatch[1]);
      const text = formulaMatch[2] ? decodeXml(formulaMatch[2]) : null;
      cell.f = text;
      if (formulaAttrs.t === 'shared') cell.shared = { si: formulaAttrs.si, text };
    }
    cells[attrs.r] = cell;
  }

  const masters = new Map();
  for (const [ref, cell] of Object.entries(cells)) {
    if (cell.shared?.text) masters.set(cell.shared.si, { ref, formula: cell.shared.text });
  }
  for (const [ref, cell] of Object.entries(cells)) {
    if (cell.shared && !cell.shared.text && masters.has(cell.shared.si)) {
      const master = masters.get(cell.shared.si);
      cell.f = translateFormula(master.formula, master.ref, ref);
    }
    if (cell.shared) delete cell.shared;
  }

  return cells;
};

const extract = (path) => {
  const zip = readZip(path);
  const workbook = zip.get('xl/workbook.xml')?.toString('utf8');
  const relsXml = zip.get('xl/_rels/workbook.xml.rels')?.toString('utf8');
  if (!workbook || !relsXml) throw new Error('Missing workbook.xml or its relationships');

  const rels = parseRels(relsXml);
  const shared = parseSharedStrings(zip.get('xl/sharedStrings.xml')?.toString('utf8'));
  const sheets = {};

  for (const match of workbook.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const attrs = attributes(match[1]);
    const target = rels.get(attrs['r:id']);
    if (!attrs.name || !target) continue;
    const xml = zip.get(normalizeTarget(target))?.toString('utf8');
    if (xml) sheets[attrs.name] = parseSheet(xml, shared);
  }

  const cellCount = Object.values(sheets).reduce((sum, cells) => sum + Object.keys(cells).length, 0);
  const formulaCount = Object.values(sheets).reduce(
    (sum, cells) => sum + Object.values(cells).filter((cell) => cell.f).length,
    0,
  );

  return {
    meta: {
      source: path,
      extracted: new Date().toISOString(),
      sheets: Object.keys(sheets),
      cell_count: cellCount,
      formula_count: formulaCount,
    },
    sheets,
  };
};

const input = process.argv[2] ?? 'docs/sheet.xlsx';
const output = process.argv[3] ?? input.replace(/\.xlsx$/i, '.json');

const payload = extract(input);
fs.writeFileSync(output, JSON.stringify(payload, null, 1));

console.log(`sheets: ${payload.meta.sheets.length}`);
console.log(`cells: ${payload.meta.cell_count} (${payload.meta.formula_count} formulas)`);
for (const [name, cells] of Object.entries(payload.sheets)) console.log(`  - ${name}: ${Object.keys(cells).length} cells`);
console.log(`wrote ${output}`);
