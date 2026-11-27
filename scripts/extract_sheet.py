#!/usr/bin/env python3
"""Extract every cell's formula and cached value from an .xlsx workbook.

Stdlib only - no pip install needed. Works on a Google Sheets export
(File > Download > Microsoft Excel), which preserves formulas.

Usage:
    python scripts/extract_sheet.py data/sheet.xlsx
    python scripts/extract_sheet.py https://docs.google.com/spreadsheets/d/<id>/edit
    python scripts/extract_sheet.py https://docs.google.com/spreadsheets/d/<id>/edit --sheet Calc

A Google Sheets URL/ID is downloaded as data/source.xlsx first (the sheet must be
shared as "Anyone with the link"; private sheets must be exported manually).
Table[Column] references are rewritten to plain ranges in "fr" (formula_resolved),
so a single file is enough to read every formula - no join with the tables block.

Outputs:
    <out>.json     single self-contained artifact:
                   {meta, tables, sheets: {name: {A1: {f, v, fr}}}}
    <out>.formulas.csv   only with --csv (flat projection of the same data)
"""

import argparse
import csv
import datetime
import json
import os
import posixpath
import re
import sys
import urllib.error
import urllib.request
import zipfile
import xml.etree.ElementTree as ET

NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS_PKG = "http://schemas.openxmlformats.org/package/2006/relationships"

# A1 reference with optional $ anchors. Guards against LOG10( style tokens.
REF_RE = re.compile(r"(?<![A-Za-z0-9_.$])(\$?)([A-Za-z]{1,3})(\$?)(\d+)")
QUOTED_RE = re.compile(r'"(?:[^"]|"")*"')
STRUCT_REF_RE = re.compile(r"\b([A-Za-z_][A-Za-z0-9_]*)\[([^\[\]]+)\]")
SHEET_URL_RE = re.compile(r"/spreadsheets/d/([A-Za-z0-9_-]+)")


def col_to_num(col):
    n = 0
    for ch in col.upper():
        n = n * 26 + (ord(ch) - 64)
    return n


def num_to_col(n):
    out = ""
    while n > 0:
        n, rem = divmod(n - 1, 26)
        out = chr(65 + rem) + out
    return out


def split_ref(ref):
    """'B12' -> (12, 2) i.e. (row, col)."""
    m = re.match(r"^([A-Za-z]+)(\d+)$", ref)
    if not m:
        return None
    return int(m.group(2)), col_to_num(m.group(1))


def translate_refs(formula, d_row, d_col):
    """Shift relative A1 references by (d_row, d_col), honouring $ anchors."""

    def repl(m):
        anchor_col, col, anchor_row, row = m.groups()
        new_col = col.upper()
        new_row = row
        if not anchor_col:
            idx = col_to_num(col) + d_col
            if idx < 1:
                return m.group(0)
            new_col = num_to_col(idx)
        if not anchor_row:
            idx = int(row) + d_row
            if idx < 1:
                return m.group(0)
            new_row = str(idx)
        return f"{anchor_col}{new_col}{anchor_row}{new_row}"

    # Only rewrite outside of double-quoted string literals.
    parts, last = [], 0
    for qm in QUOTED_RE.finditer(formula):
        parts.append(REF_RE.sub(repl, formula[last:qm.start()]))
        parts.append(qm.group(0))
        last = qm.end()
    parts.append(REF_RE.sub(repl, formula[last:]))
    return "".join(parts)


def read_shared_strings(zf):
    try:
        raw = zf.read("xl/sharedStrings.xml")
    except KeyError:
        return []
    root = ET.fromstring(raw)
    out = []
    for si in root.findall(f"{{{NS_MAIN}}}si"):
        # Text may live in a single <t> or be split across <r><t> runs.
        out.append("".join(t.text or "" for t in si.iter(f"{{{NS_MAIN}}}t")))
    return out


def sheet_paths(zf):
    """Return [(sheet_name, zip_path)] in workbook order, resolved via rels."""
    wb = ET.fromstring(zf.read("xl/workbook.xml"))
    rels = {}
    try:
        rel_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        for rel in rel_root.findall(f"{{{NS_PKG}}}Relationship"):
            target = rel.get("Target", "").lstrip("/")
            if target.startswith("xl/"):
                rels[rel.get("Id")] = target
            else:
                rels[rel.get("Id")] = "xl/" + target
    except KeyError:
        pass

    out = []
    for sheet in wb.iter(f"{{{NS_MAIN}}}sheet"):
        rid = sheet.get(f"{{{NS_REL}}}id")
        path = rels.get(rid)
        if path is None:
            continue
        out.append((sheet.get("name"), path))
    return out


def cell_value(node, shared, cell_type):
    v = node.find(f"{{{NS_MAIN}}}v")
    if cell_type == "inlineStr":
        return "".join(t.text or "" for t in node.iter(f"{{{NS_MAIN}}}t"))
    if v is None or v.text is None:
        return None
    text = v.text
    if cell_type == "s":
        try:
            return shared[int(text)]
        except (ValueError, IndexError):
            return text
    if cell_type in ("str", "e"):
        return text
    if cell_type == "b":
        return text == "1"
    try:
        return int(text) if re.fullmatch(r"-?\d+", text) else float(text)
    except ValueError:
        return text


def read_tables(zf):
    """Return {table_name: {sheet, ref, columns}} for structured references."""
    tables = {}
    for name, sheet_xml in sheet_paths(zf):
        base = posixpath.dirname(sheet_xml)
        rels_path = f"{base}/_rels/{posixpath.basename(sheet_xml)}.rels"
        try:
            rel_root = ET.fromstring(zf.read(rels_path))
        except KeyError:
            continue
        for rel in rel_root.findall(f"{{{NS_PKG}}}Relationship"):
            if not rel.get("Type", "").endswith("/table"):
                continue
            path = posixpath.normpath(posixpath.join(base, rel.get("Target", "")))
            try:
                troot = ET.fromstring(zf.read(path))
            except KeyError:
                continue
            tname = troot.get("displayName") or troot.get("name")
            columns = [
                c.get("name") for c in troot.iter(f"{{{NS_MAIN}}}tableColumn")
            ]
            tables[tname] = {
                "sheet": name,
                "ref": troot.get("ref"),
                "columns": columns,
            }
    return tables


def table_column_range(table, column):
    """'DR_Stacking' + 'Damage Received' -> 'C9:C97' (header row excluded)."""
    start, _, end = table["ref"].partition(":")
    bounds = split_ref(start), split_ref(end or start)
    if not all(bounds):
        return None
    (first_row, first_col), (last_row, _) = bounds
    try:
        offset = table["columns"].index(column)
    except ValueError:
        return None
    col = num_to_col(first_col + offset)
    return f"{col}{first_row + 1}:{col}{last_row}"


def resolve_structured(formula, tables):
    """Replace Table[Column] with its absolute range, e.g. 'Sheet'!C9:C97."""

    def repl(m):
        table = tables.get(m.group(1))
        if not table:
            return m.group(0)
        rng = table_column_range(table, m.group(2))
        if not rng:
            return m.group(0)
        return f"'{table['sheet']}'!{rng}"

    def apply(text):
        return STRUCT_REF_RE.sub(repl, text)

    parts, last = [], 0
    for qm in QUOTED_RE.finditer(formula):
        parts.append(apply(formula[last:qm.start()]))
        parts.append(qm.group(0))
        last = qm.end()
    parts.append(apply(formula[last:]))
    return "".join(parts)


def extract(path):
    """Return ({sheet_name: {A1: {'f', 'v'}}}, {table_name: {...}})."""
    books = {}
    with zipfile.ZipFile(path) as zf:
        shared = read_shared_strings(zf)
        tables = read_tables(zf)
        for name, sheet_xml in sheet_paths(zf):
            root = ET.fromstring(zf.read(sheet_xml))
            cells = {}
            masters = {}  # si -> ((row, col), formula)
            for row in root.iter(f"{{{NS_MAIN}}}row"):
                for c in row.findall(f"{{{NS_MAIN}}}c"):
                    ref = c.get("r")
                    if not ref:
                        continue
                    f = c.find(f"{{{NS_MAIN}}}f")
                    value = cell_value(c, shared, c.get("t"))
                    if f is not None:
                        text = f.text
                        if f.get("t") == "shared":
                            si = f.get("si")
                            origin = split_ref(ref)
                            if text:
                                masters[si] = (origin, text)
                            elif si in masters and origin:
                                (o_row, o_col), base = masters[si]
                                text = translate_refs(
                                    base, origin[0] - o_row, origin[1] - o_col
                                )
                        if text:
                            cells[ref] = {
                                "f": text,
                                "v": value,
                                "fr": resolve_structured(text, tables),
                            }
                        elif value is not None:
                            cells[ref] = {"f": None, "v": value, "fr": None}
                        continue
                    if value is not None and value != "":
                        cells[ref] = {"f": None, "v": value, "fr": None}
            books[name] = cells
    return books, tables


def sheet_id_from(value):
    """Extract a spreadsheet ID from a docs.google.com URL, or accept a bare ID."""
    m = SHEET_URL_RE.search(value)
    if m:
        return m.group(1)
    if re.fullmatch(r"[A-Za-z0-9_-]{25,}", value.strip()):
        return value.strip()
    return None


def download_xlsx(sheet_id, dest):
    """Download a link-shared sheet as .xlsx (formulas are preserved)."""
    url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=xlsx"
    parent = os.path.dirname(dest)
    if parent:
        os.makedirs(parent, exist_ok=True)
    try:
        with urllib.request.urlopen(url) as resp:
            data = resp.read()
    except urllib.error.HTTPError as err:
        sys.exit(
            f"Download failed (HTTP {err.code}). Share the sheet as 'Anyone with "
            "the link', or for a private sheet download it manually "
            "(File > Download > Microsoft Excel) and pass the .xlsx path."
        )
    if not data.startswith(b"PK"):
        sys.exit("Download did not return an .xlsx - the sheet is probably not public.")
    with open(dest, "wb") as fh:
        fh.write(data)
    print(f"downloaded {len(data)} bytes -> {dest}")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source", help="path to a .xlsx, or a Google Sheets URL/ID")
    ap.add_argument("--out", help="output basename (default: data/source for URLs)")
    ap.add_argument("--sheet", action="append", help="only this sheet (repeatable)")
    ap.add_argument("--csv", action="store_true", help="also write a flat .csv")
    args = ap.parse_args()

    sheet_id = sheet_id_from(args.source)
    if sheet_id:
        base = args.out or os.path.join("data", "source")
        xlsx = base + ".xlsx"
        download_xlsx(sheet_id, xlsx)
    else:
        xlsx = args.source
        base = args.out or xlsx.rsplit(".", 1)[0]

    books, tables = extract(xlsx)
    available = list(books)
    if args.sheet:
        wanted = set(args.sheet)
        books = {k: v for k, v in books.items() if k in wanted}
        if not books:
            sys.exit(f"No matching sheets. Available: {', '.join(available)}")

    cell_count = sum(len(cells) for cells in books.values())
    formula_count = sum(
        1 for cells in books.values() for cell in cells.values() if cell["f"]
    )
    no_value = [
        (name, ref)
        for name, cells in books.items()
        for ref, cell in cells.items()
        if cell["f"] and cell["v"] is None
    ]
    if no_value:
        print(
            f"WARNING: {len(no_value)} formula cells have no cached value "
            f"(e.g. {no_value[0][0]}!{no_value[0][1]}). The workbook was saved by "
            "something that strips computed results. Re-export from Google Sheets "
            "with File > Download > Microsoft Excel, or 'v' will be null.",
            file=sys.stderr,
        )

    json_path = base + ".json"
    payload = {
        "meta": {
            "source": args.source,
            "extracted": datetime.datetime.now().astimezone().isoformat(
                timespec="seconds"
            ),
            "sheets": list(books),
            "cell_count": cell_count,
            "formula_count": formula_count,
        },
        "tables": tables,
        "sheets": books,
    }
    with open(json_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1, ensure_ascii=False)

    print(f"sheets: {len(books)}")
    print(f"cells: {cell_count} ({formula_count} formulas)")
    for name, cells in books.items():
        print(f"  - {name}: {len(cells)} cells")
    for tname, table in tables.items():
        print(f"table {tname}: {table['sheet']}!{table['ref']} {table['columns']}")
    print(f"wrote {json_path}")

    if args.csv:
        csv_path = base + ".formulas.csv"
        with open(csv_path, "w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow(
                ["sheet", "cell", "kind", "formula", "value", "formula_resolved"]
            )
            for name, cells in books.items():
                for ref in sorted(cells, key=lambda r: split_ref(r) or (0, 0)):
                    cell = cells[ref]
                    writer.writerow(
                        [
                            name,
                            ref,
                            "formula" if cell["f"] else "literal",
                            ("=" + cell["f"]) if cell["f"] else "",
                            "" if cell["v"] is None else cell["v"],
                            ("=" + cell["fr"]) if cell["fr"] else "",
                        ]
                    )
        print(f"wrote {csv_path}")


if __name__ == "__main__":
    main()
