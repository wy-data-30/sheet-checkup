// 报告与导出：报告快照、HTML 报告生成、处理后 CSV 导出、问题行 CSV 导出、整理好的表和改动清单、导出门禁、文件名和下载。

const REPORT_DROPPED_TYPE = Lp("已去掉", "Removed");

function canExportReport() {
  return Boolean(
    state.rows.length
      && state.fields.length
      && state.profiles.length
      && state.analysisCompletedAt
  );
}

function canExportProcessedData() {
  return Boolean(state.rows.length && state.fields.length);
}

// The export panel's three files: what each holds, its name today, its 下载. Written whether the
// panel is open or not, so it opens with the numbers of now.
function updateExportButtons() {
  const at = new Date();
  const written = canExportCleanedTable();
  const changes = countEditChanges();
  dom.cleanedExportCount.textContent = formatCleanedExportSize(written ? { ...countCleanedRows(), columns: listCleanedFields().length, deleted: getAppliedDeletedRows().size } : null);
  // What an Excel file loses.
  dom.cleanedExportDataOnly.textContent = written && /\.xlsx?$/i.test(state.sourceFileName) ? Lpick(EXPORT_DATA_ONLY) : "";
  dom.changesExportCount.textContent = formatChangesExportSize(changes);
  dom.changesExportNote.textContent = changes > EXPORT_MANY_LINES_FROM ? Lpick(EXPORT_MANY_LINES) : "";
  renderCleanedExportNote();
  dom.exportFormatCsv.checked = state.exportFormat === "csv";
  dom.exportFormatXlsx.checked = state.exportFormat !== "csv";
  Object.entries(EXPORT_FILES).forEach(([kind, { file }]) => {
    dom[file].textContent = state.rows.length ? buildExportFileName(kind, at) : "";
  });
  [[dom.exportCleaned, written], [dom.exportEditChanges, changes > 0], [dom.exportHtmlReport, canExportReport()]].forEach(([button, on]) => {
    button.disabled = !on;
    button.setAttribute("aria-disabled", String(!on));
  });
}

// In the open panel, what the format chosen writes unlike a plain cell, when it does: in a CSV the cells that get a ' in
// front, in an Excel file the number columns written as text. Only then are the cells read.
function renderCleanedExportNote() {
  dom.cleanedExportQuotes.textContent = state.exportPanel && canExportCleanedTable() ? buildCleanedExportNote() : "";
}

function buildCleanedExportNote() {
  if (state.exportFormat === "csv") {
    const count = countCsvQuotedCells();
    return count ? formatCsvQuotedCells(count) : "";
  }
  const fields = listLeadingZeroFields();
  return fields.length ? formatLeadingZeroColumns(fields) : "";
}

// CSV text of a header array and rows of cell arrays: every header and cell goes
// through sanitizeCsvExportValue(), lines end with CRLF. The cleaned table, the change list and
// the problem-row export write through here.
function buildCsvTableContent(headers, cellRows) {
  if (!window.Papa || typeof window.Papa.unparse !== "function") {
    throw languageError(Lp("CSV 导出组件未加载，请刷新页面重试。", "The CSV writer failed to load; refresh the page and try again."));
  }
  return window.Papa.unparse(
    { fields: headers.map(sanitizeCsvExportValue), data: cellRows.map((cells) => cells.map(sanitizeCsvExportValue)) },
    { header: true, newline: "\r\n", skipEmptyLines: false }
  );
}

// A row's cell for export: "" when the row lacks the field or holds null / undefined.
function readCsvExportCell(row, field) {
  return row && Object.prototype.hasOwnProperty.call(row, field) && row[field] !== null && row[field] !== undefined
    ? row[field]
    : "";
}

// The two columns the export adds, and how a taken name is numbered, in both languages.
const PROBLEM_ROWS_CSV_COLUMNS = Lp(
  { line: "文件行号", note: "说明", numbered: (name, suffix) => `${name}（${suffix}）` },
  { line: "File row", note: "Note", numbered: (name, suffix) => `${name} (${suffix})` }
);

// Column names of a problem-row export: 文件行号 and 说明 ahead of the fields, each
// numbered "（2）", "（3）"… (English " (2)") past any field already named so; the fields keep the names they have now.
function buildProblemRowsCsvHeaders(fields) {
  const columns = Lpick(PROBLEM_ROWS_CSV_COLUMNS);
  const names = fields.map(fieldName);
  const taken = new Set(names);
  const unique = (name) => {
    let candidate = name;
    for (let suffix = 2; taken.has(candidate); suffix += 1) candidate = columns.numbered(name, suffix);
    taken.add(candidate);
    return candidate;
  };
  return [unique(columns.line), unique(columns.note), ...names];
}

// Every item of a problem-row list (listProblemRows()), not only the page on screen:
// its file row, its note and the original value of every field ("" for a parse
// warning without an imported row).
function buildProblemRowsCsvContent(list, fields) {
  // The rows as the page shows them.
  const shown = getDisplayRows(state.rows);
  return buildCsvTableContent(buildProblemRowsCsvHeaders(fields), list.items.map((item) => {
    const row = item.index === null ? null : shown[item.index];
    return [item.line === null || item.line === undefined ? "" : formatLineMark(item.line), item.note || "", ...fields.map((field) => readCsvExportCell(row, field))];
  }));
}

const PROBLEM_KIND_FILE_NAMES = Object.freeze({
  missing: Lp("空值", "blank"),
  conversion: Lp("认不出", "unrecognized"),
  cutNumber: Lp("长编号写坏", "cut-numbers"),
  outlier: Lp("偏大或偏小", "high-or-low"),
  duplicateRows: Lp("整行重复", "duplicate-rows"),
  idDuplicate: Lp("编号重复", "duplicate-ids"),
  garbled: Lp("乱码", "garbled"),
  mistyped: Lp("像是填错", "mistyped"),
  placeholder: Lp("像是空值的写法", "blank-like"),
  parseWarnings: Lp("读取有疑问", "reading-issues"),
  suspectedTotal: Lp("疑似合计", "possible-totals"),
  formulaError: Lp("公式错误", "formula-errors"),
  dateStyle: Lp("日期写法", "mixed-date-formats"),
  lookAlike: Lp("写法不一样", "variants"),
  labelMismatch: Lp("写着合计", "labelled-totals")
});

// <原文件名>_问题行_<类别>[_<字段>][_<写法>]_<yyyymmdd>.csv (English <name>_problem-rows_<kind>…);
// only the part before the date is sanitized and shortened, so the date always stays. A
// multi-sheet file adds _<表名> after the original name (getSourceFileNameParts()).
function buildProblemRowsFileName(category, now = new Date()) {
  const parts = [
    ...getSourceFileNameParts("data"),
    { text: L("问题行", "problem-rows"), cut: false },
    { text: PROBLEM_KIND_FILE_NAMES[category.kind] && Lpick(PROBLEM_KIND_FILE_NAMES[category.kind]), cut: false },
    { text: category.field === undefined || category.field === null ? "" : fieldName(category.field), cut: true },
    { text: category.key, cut: true }
  ].filter((part) => part.text !== undefined && part.text !== null && part.text !== "");
  return `${buildLabeledFileName(parts)}_${formatReportFileDate(now)}.csv`;
}

// ---- The cleaned table and the change list ----

// The text of a cell of the cleaned table: the edited table's text; a formula error cell not changed
// writes its error text, never a blank.
function readCleanedCell(row, field) {
  const errors = state.sourceHasFormulaErrors ? state.sourceFormulaErrors.get(row) : null;
  if (errors && errors[field]) return String(errors[field]);
  return String(readCsvExportCell(row, field));
}

// Every export of the data leaves the removed columns out; while changes wait, those of the last
// check (an export checks them first).
function listCleanedFields() {
  const dropped = getAppliedDroppedFields();
  return state.fields.filter((field) => !dropped.has(field));
}

function canExportCleanedTable() {
  return canExportProcessedData() && listCleanedFields().length > 0;
}

const isCleanedRowBlank = (row, fields) => fields.every((field) => isMissing(readCleanedCell(row, field)));

// The rows of the cleaned table: every row of the table but the deleted ones, the kept total rows too.
function listCleanedRows() {
  const deleted = getAppliedDeletedRows();
  return deleted.size ? state.rows.filter((row, index) => !deleted.has(index)) : state.rows;
}

// The cleaned table: the edited table without the deleted rows and the removed columns; a row
// whose every cell is blank is not written.
// { fields, rows (the row objects written), cells (their texts), blankRows }.
function buildCleanedTable() {
  const fields = listCleanedFields();
  const rows = [];
  const cells = [];
  let blankRows = 0;
  listCleanedRows().forEach((row) => {
    if (isCleanedRowBlank(row, fields)) {
      blankRows += 1;
      return;
    }
    rows.push(row);
    cells.push(fields.map((field) => readCleanedCell(row, field)));
  });
  return { fields, rows, cells, blankRows };
}

// The rows the cleaned table writes and the blank ones it leaves, for the export panel (once a version and the columns
// written: those removed while changes wait are removed only after the check, with no new version).
function countCleanedRows() {
  const cached = state.cleanedRowCount;
  const fields = listCleanedFields();
  const columns = JSON.stringify(fields);
  if (cached && cached.rows === state.rows && cached.version === state.dataVersion && cached.columns === columns) return cached;
  const rows = listCleanedRows();
  let blank = 0;
  if (fields.length) rows.forEach((row) => { if (isCleanedRowBlank(row, fields)) blank += 1; });
  state.cleanedRowCount = { rows: state.rows, version: state.dataVersion, columns, count: fields.length ? rows.length - blank : 0, blank: fields.length ? blank : 0 };
  return state.cleanedRowCount;
}

// The cells of the cleaned table, the column names too, that buildCsvTableContent() writes with a ' in front; once per
// version and columns written, as countCleanedRows().
function countCsvQuotedCells() {
  const cached = state.csvQuotedCount;
  const fields = listCleanedFields();
  const columns = JSON.stringify(fields);
  if (cached && cached.rows === state.rows && cached.version === state.dataVersion && cached.columns === columns) return cached.count;
  let count = fields.map(fieldName).filter(needsCsvQuote).length;
  listCleanedRows().forEach((row) => {
    let quoted = 0;
    fields.forEach((field) => { if (needsCsvQuote(readCleanedCell(row, field))) quoted += 1; });
    if (quoted && !isCleanedRowBlank(row, fields)) count += quoted;
  });
  state.csvQuotedCount = { rows: state.rows, version: state.dataVersion, columns, count };
  return count;
}

// Whether a number's text has a 0 before its other digits (02139, 001, 05.5, -05), which a number cell of Excel does not
// show. 0, 0.5 and 0% have none.
function hasLeadingZero(text, strategy) {
  const raw = strategy && strategy.fullwidth ? toHalfwidthNumberText(text) : text;
  const at = raw.search(/\d|\.\d/);
  return at >= 0 && /^0[, \u00a0]?\d/.test(raw.slice(at));
}

// The number columns with such a number in a row the cleaned table writes: the whole column is text in an Excel file, so
// it sorts and looks up as one kind. Once per version, the columns written and how each is read, as countCleanedRows().
function listLeadingZeroFields() {
  const cached = state.leadingZeroFields;
  const columns = listCleanedFields().map(getFieldProfile).filter((profile) => profile && profile.typeKey === "numeric");
  const key = JSON.stringify(columns.map((profile) => [profile.field, profile.numberStrategy]));
  if (cached && cached.rows === state.rows && cached.version === state.dataVersion && cached.key === key) return cached.fields;
  const rows = listCleanedRows();
  const fields = columns.filter(({ field, numberStrategy }) => {
    const parse = getNumberParser(numberStrategy);
    return rows.some((row) => {
      const text = readCleanedCell(row, field);
      return hasLeadingZero(text, numberStrategy) && parse(text) !== null;
    });
  }).map((profile) => profile.field);
  state.leadingZeroFields = { rows: state.rows, version: state.dataVersion, key, fields };
  return fields;
}

// The look of a number the page reads in a number column, as an Excel format: the thousands
// separator, the decimals as written, a currency or unit before or after as text, % only when the
// text has one, a negative in brackets. undefined: General (a plain number, 万 / 亿, an exponent).
function excelNumberFormatOf(text, strategy, percentColumn) {
  let raw = text.trim();
  if (strategy && strategy.fullwidth) raw = toHalfwidthNumberText(raw);
  const at = raw.search(/\d|\.\d/);
  // "$-" (zero in Excel's accounting format) has no digit.
  if (at < 0) return undefined;
  const number = /^(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d+))?/.exec(raw.slice(at));
  let head = raw.slice(0, at);
  let tail = raw.slice(at + number[0].length);
  if (/^\s*[eE]/.test(tail) || matchNumberWithUnit(raw)?.magnitude) return undefined;
  const bracketed = /^\s*\(/.test(head) && /\)\s*$/.test(tail);
  if (bracketed) {
    head = head.replace("(", "");
    tail = tail.replace(/\)\s*$/, "");
  }
  head = head.replace(/[+-]/g, "");
  const percent = /%\s*$/.test(tail);
  // A number without % in a column read as percent at import (an Excel percent format): 0%, 0.0%,
  // 0.00% … as the number × 100 needs, at most 4 decimals.
  if (!percent && percentColumn) {
    const places = Math.min(4, Math.max(0, (number[2] || "").replace(/0+$/, "").length - 2));
    return places ? `0.${"0".repeat(places)}%` : "0%";
  }
  if (percent) tail = tail.replace(/\s*%\s*$/, "");
  const decimals = number[2] ? `.${"0".repeat(number[2].length)}` : "";
  const quote = (literal) => (literal ? `"${literal.replace(/"/g, "")}"` : "");
  const core = `${number[1].includes(",") ? "#,##0" : "0"}${decimals}${percent ? "%" : ""}`;
  const shown = `${quote(head)}${core}${quote(tail)}`;
  if (bracketed) return `${shown};(${shown})`;
  return shown === "0" ? undefined : shown;
}

// The significant digits of a number's text: its digits before an exponent, without the leading zeros
// (sign, thousands separators, currency, units and % are not digits; the decimals' trailing zeros count).
// Excel keeps 15: a number cell of more would change its last digits.
const EXCEL_SIGNIFICANT_DIGITS = 15;
function countExcelSignificantDigits(text, strategy) {
  const raw = strategy && strategy.fullwidth ? toHalfwidthNumberText(text) : text;
  const at = raw.search(/\d/);
  if (at < 0) return 0;
  const exponent = raw.slice(at).search(/[eE][+-]?\d/);
  const mantissa = exponent < 0 ? raw : raw.slice(0, at + exponent);
  return mantissa.replace(/\D/g, "").replace(/^0+/, "").length;
}

// A text under 16 characters once its spaces are out cannot have more than 15 digits: not counted.
const mayHaveManyDigits = (text) => text.length > EXCEL_SIGNIFICANT_DIGITS && text.replace(/\s/g, "").length > EXCEL_SIGNIFICANT_DIGITS;

// The day number Excel keeps for a YYYY-MM-DD from 1900-03-01 on.
function excelDateSerial(text) {
  const [year, month, day] = text.split("-").map(Number);
  return (Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 86400000;
}

// Excel reads _xHHHH_ in a cell's text as one character: an underscore that starts one is written
// _x005F_. Line breaks are \n.
function toExcelCellText(text) {
  return text.replace(/\r\n?/g, "\n").replace(/_(?=[xX][0-9A-Fa-f]{4}_)/g, "_x005F_");
}

// A formula error cell not changed is written as that error (Excel shows its text; read again it is
// the same formula error); an error without a code (#SPILL!, #错误) as its text.
const EXCEL_ERROR_CODE_OF = new Map(Object.entries(EXCEL_ERROR_CODES).map(([code, text]) => [text, Number(code)]));

// One writer per column: a number cell for a text the page reads as a number in a number column
// (the number it sums; more than 15 significant digits stay text, as written, except isExactDecimal()), unless the column has leading zeros
// (listLeadingZeroFields()), a date cell for a YYYY-MM-DD from 1900-03-01 on in a date column, otherwise null (a text cell).
function buildCleanedColumnWriters(fields) {
  const zeros = new Set(listLeadingZeroFields());
  return fields.map((field) => {
    const profile = getFieldProfile(field);
    const typeKey = profile ? profile.typeKey : "ignore";
    if (typeKey === "numeric" && !zeros.has(field)) {
      const parse = getNumberParser(profile.numberStrategy);
      const percentColumn = state.numberFormatHints[field] === "percent";
      return (text) => {
        if (isMissing(text)) return null;
        const value = parse(text);
        const isLong = value !== null && mayHaveManyDigits(text) && countExcelSignificantDigits(text, profile.numberStrategy) > EXCEL_SIGNIFICANT_DIGITS;
        if (value === null || (isLong && !isExactDecimal(text))) return null;
        // As written it would show 304.55000000000000: General shows 304.55, as the source did.
        const format = isLong && !percentColumn ? undefined : excelNumberFormatOf(text, profile.numberStrategy, percentColumn);
        return format ? { t: "n", v: value, z: format } : { t: "n", v: value };
      };
    }
    if (typeKey === "date") return (text) => (isEditDateText(text) ? { t: "n", v: excelDateSerial(text), z: "yyyy-mm-dd" } : null);
    return () => null;
  });
}

// A cell Excel cannot hold: more than 32,767 characters, or half of a surrogate pair. The
// first one by row then column: { line, field, kind: "long" | "broken" }, or null.
const EXCEL_CELL_TEXT_LIMIT = 32767;
const LONE_SURROGATE_PATTERN = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
function findCleanedXlsxProblem(table) {
  for (let r = 0; r < table.cells.length; r += 1) {
    for (let c = 0; c < table.fields.length; c += 1) {
      const text = table.cells[r][c];
      const kind = text.length > EXCEL_CELL_TEXT_LIMIT ? "long" : LONE_SURROGATE_PATTERN.test(text) ? "broken" : "";
      if (kind) return { line: getSourceRowNumber(table.rows[r]), field: table.fields[c], kind };
    }
  }
  return null;
}

// Over 20 MB or 2,000,000 cells: CSV is the better choice; Excel can still be written. The size
// is rough: SheetJS writes about 10 bytes a cell (compressed; 6.5–12.5 measured on 400,000 cells of
// numbers, short, Chinese and unique texts), and a quarter of the text's UTF-8 bytes (a character past
// ASCII taken as 3) is added for the texts.
const CLEANED_XLSX_WARN_BYTES = 20 * 1024 * 1024;
const CLEANED_XLSX_WARN_CELLS = 2000000;
// Above about 5 MB 正在生成… says the file takes a few seconds.
const CLEANED_XLSX_SLOW_BYTES = 5 * 1024 * 1024;
// The rough size; counting stops once it is past stopAbove.
function estimateCleanedXlsxBytes(table, stopAbove = Infinity) {
  let bytes = 0;
  for (const texts of table.cells) {
    for (const text of texts) bytes += 10 + (/[^\x00-\x7F]/.test(text) ? text.length * 3 : text.length) / 4;
    if (bytes > stopAbove) return bytes;
  }
  return bytes;
}
function isCleanedXlsxLarge(table) {
  const cellCount = table.cells.length * table.fields.length;
  if (cellCount >= CLEANED_XLSX_WARN_CELLS) return true;
  return estimateCleanedXlsxBytes(table, CLEANED_XLSX_WARN_BYTES) > CLEANED_XLSX_WARN_BYTES;
}

// Column widths in characters (!cols wch): the widest of the column name and its cells as Excel shows
// them, plus 2, from 8 to 50. A character of East Asian width counts 2; a text by its longest line; a
// date cell is yyyy-mm-dd, 10; a number cell by its format.
const EXCEL_COLUMN_MIN_WIDTH = 8;
const EXCEL_COLUMN_MAX_WIDTH = 50;
const EXCEL_WIDE_RANGES = Object.freeze([
  [0x1100, 0x115f], [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf], [0xac00, 0xd7a3],
  [0xf900, 0xfaff], [0xfe30, 0xfe4f], [0xff00, 0xff60], [0xffe0, 0xffe6], [0x1f300, 0x1f64f], [0x1f900, 0x1f9ff], [0x20000, 0x3fffd]
]);
const isExcelWideCodePoint = (point) => EXCEL_WIDE_RANGES.some(([from, to]) => point >= from && point <= to);
function measureExcelText(text) {
  // ASCII without a line break: its length.
  if (!/[^\x00-\x09\x0b\x0c\x0e-\x7f]/.test(text)) return text.length;
  let widest = 0;
  for (const line of text.split(/\r\n?|\n/)) {
    let width = 0;
    if (/^[\x00-ჿ]*$/.test(line)) width = line.length;
    else for (const character of line) width += isExcelWideCodePoint(character.codePointAt(0)) ? 2 : 1;
    if (width > widest) widest = width;
  }
  return widest;
}

// One column's width: take(text) for a text or error cell, number(cell) for a number or date cell, then
// wch. A number cell's shown length grows with its size for a given format and sign, so per format, sign
// and power of ten only the largest is formatted; General shows an integer under 10^11 as its digits, any
// other number in General is formatted.
function createColumnWidthCounter() {
  let widest = 0;
  const largest = new Map();
  const full = () => widest + 2 >= EXCEL_COLUMN_MAX_WIDTH;
  const take = (width) => { if (width > widest) widest = width; };
  return {
    text(text) { if (!full()) take(measureExcelText(text)); },
    number(cell) {
      if (full()) return;
      if (cell.z === "yyyy-mm-dd") take(10);
      else if (!cell.z && Number.isInteger(cell.v) && Math.abs(cell.v) < 1e11) take(String(cell.v).length);
      else if (!cell.z) take(XLSX.SSF.format("General", cell.v).length);
      else {
        const key = `${cell.v < 0 ? "-" : "+"}${cell.v === 0 ? 0 : Math.floor(Math.log10(Math.abs(cell.v)))} ${cell.z}`;
        const seen = largest.get(key);
        if (!seen || Math.abs(cell.v) > Math.abs(seen.v)) largest.set(key, cell);
      }
    },
    wch() {
      largest.forEach((cell) => take(XLSX.SSF.format(cell.z, cell.v).length));
      return Math.min(EXCEL_COLUMN_MAX_WIDTH, Math.max(EXCEL_COLUMN_MIN_WIDTH, widest + 2));
    }
  };
}

// The sheet: the column names, then the rows; a blank cell is not written; the column widths.
function buildCleanedSheet(table) {
  const sheet = {};
  const encode = XLSX.utils.encode_cell;
  const writers = buildCleanedColumnWriters(table.fields);
  const widths = table.fields.map(() => createColumnWidthCounter());
  table.fields.map(fieldName).forEach((name, c) => {
    sheet[encode({ r: 0, c })] = { t: "s", v: toExcelCellText(name) };
    widths[c].text(name);
  });
  table.cells.forEach((texts, r) => {
    const errors = state.sourceHasFormulaErrors ? state.sourceFormulaErrors.get(table.rows[r]) : null;
    texts.forEach((text, c) => {
      if (text === "") return;
      const error = errors && errors[table.fields[c]] ? EXCEL_ERROR_CODE_OF.get(text) : undefined;
      const cell = error !== undefined ? { t: "e", v: error } : writers[c](text) || { t: "s", v: toExcelCellText(text) };
      sheet[encode({ r: r + 1, c })] = cell;
      if (cell.t === "n") widths[c].number(cell);
      else widths[c].text(text);
    });
  });
  sheet["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: table.cells.length, c: Math.max(0, table.fields.length - 1) } });
  sheet["!cols"] = widths.map((counter) => ({ wch: counter.wch() }));
  return sheet;
}

// The xlsx bytes: one sheet, shared strings, data only.
function writeCleanedXlsx(table) {
  if (!window.XLSX || typeof window.XLSX.write !== "function") {
    throw languageError(Lp("Excel 导出组件未加载，请刷新页面重试。", "The Excel writer failed to load; refresh the page and try again."));
  }
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, buildCleanedSheet(table), "Sheet1");
  return XLSX.write(book, { type: "array", bookType: "xlsx", bookSST: true, compression: true });
}

function buildCleanedCsvContent(table) {
  return buildCsvTableContent(table.fields.map(fieldName), table.cells);
}

// <原文件名>_整理好的表_<yyyymmdd>.csv / .xlsx, <原文件名>_改动清单_<yyyymmdd>.csv (English _cleaned_,
// _changes_); a multi-sheet file adds _<表名>.
function buildCleanedFileName(kind, now = new Date()) {
  const label = kind === "changes" ? L("改动清单", "changes") : L("整理好的表", "cleaned");
  return `${buildLabeledFileName([...getSourceFileNameParts("data"), { text: label, cut: false }])}_${formatReportFileDate(now)}.${kind === "xlsx" ? "xlsx" : "csv"}`;
}

const XLSX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// An export while changes wait checks them first; the press is not carried out, and the file's item says so.
function recheckBeforeExport(kind) {
  if (!state.recheckPending) return true;
  startRecheck(() => {
    setDataRecheckMessage(() => Lpick(DATA_RECHECKED));
    setExportStatus(kind, () => Lpick(DATA_RECHECKED), "warning");
  });
  return false;
}

// The cleaned table's file: 下载 in the export panel, or 先导出整理好的表 before another file. Excel: a
// cell it cannot hold refuses it, then 正在生成… and a frame; it is written only if the table is still the
// same.
function exportCleanedTable(format) {
  if (!recheckBeforeExport("cleaned")) return;
  if (!canExportCleanedTable()) {
    setExportStatus("cleaned", () => (canExportProcessedData()
      ? Lpick(EXPORT_NO_COLUMN)
      : L("请先上传并解析有效的数据文件。", "Upload and read a valid data file first.")), "warning");
    return;
  }
  const table = buildCleanedTable();
  if (format === "csv") {
    try {
      downloadUtf8TextFile(buildCleanedCsvContent(table), buildCleanedFileName("csv"), "text/csv;charset=utf-8");
      recordCleanedExport();
      setExportStatus("cleaned", () => Lpick(EXPORT_STARTED), "success");
    } catch (error) {
      setExportStatus("cleaned", () => formatExportFailed(error), "error");
    }
    return;
  }
  const problem = findCleanedXlsxProblem(table);
  if (problem) {
    setExportStatus("cleaned", () => formatCleanedXlsxProblem(problem), "warning");
    return;
  }
  const key = { base: state.baseRows, rows: getIncludedRows(), version: state.dataVersion, profiles: state.profiles };
  const large = isCleanedXlsxLarge(table);
  const slow = large || estimateCleanedXlsxBytes(table, CLEANED_XLSX_SLOW_BYTES) > CLEANED_XLSX_SLOW_BYTES;
  setExportStatus("cleaned", () => (large ? Lpick(EXPORT_LARGE_XLSX) : slow ? L("正在生成…大表要几秒。", "Creating the file… A large table takes a few seconds.") : L("正在生成…", "Creating the file…")), "loading");
  dom.exportCleaned.disabled = true;
  window.requestAnimationFrame(() => setTimeout(() => {
    const same = state.baseRows === key.base && getIncludedRows() === key.rows && state.dataVersion === key.version && state.profiles === key.profiles;
    if (!same) {
      if (state.baseRows === key.base) setExportStatus("cleaned", () => Lpick(EXPORT_TABLE_CHANGED), "warning");
      else setExportStatus("cleaned", "");
      updateExportButtons();
      restoreExportFocus();
      return;
    }
    try {
      downloadBinaryFile(writeCleanedXlsx(table), buildCleanedFileName("xlsx"), XLSX_MIME_TYPE);
      recordCleanedExport();
      setExportStatus("cleaned", () => Lpick(EXPORT_STARTED), "success");
    } catch (error) {
      setExportStatus("cleaned", () => formatExportFailed(error), "error");
    } finally {
      updateExportButtons();
      restoreExportFocus();
    }
  }, 0));
}

// 下载 was disabled while the Excel file was made, and the browser took the focus from it.
function restoreExportFocus() {
  if (!state.exportPanel) return;
  if (!document.activeElement || document.activeElement === document.body) dom.exportCleaned.focus?.({ preventScroll: true });
}

const EDIT_CHANGE_HEADERS = Lp(Object.freeze(["文件行号", "字段", "原值", "改后", "怎么改的"]), Object.freeze(["File row", "Column", "Original", "Changed to", "Change"]));

// The change list: each changed cell, added row (its cells in one line, 工号：HR0121；姓名：周敏), deleted row, column renamed and
// removed column, by file row then column (a row's own lines first), then the names, the removed columns last; every column
// by its name now, a renamed one's old name as the original. A
// blank original or a cell changed to blank is “（空值）”, a formula error's “#N/A（公式错误）”; a row
// without a file row is “—”. 怎么改的 of a cell or a deleted row says where its last change
// comes from: 改了这一格（粘贴）, 删除这一行（一起改）, 加了这一行（手动）; a column is always renamed and removed by hand.
// Lines of cells: [file row, field, original, changed to, how].
function listEditChanges() {
  const sources = findEditSources();
  const how = (text, source) => L(`${text}（${Lpick(EDIT_SOURCE_NAMES[source])}）`, `${text} (${Lpick(EDIT_SOURCE_NAMES[source])})`);
  const column = new Map(state.fields.map((field, position) => [field, position]));
  const lineOf = (index) => {
    const line = getTableLine(index);
    return line > 0 ? line : formatLineMark(line);
  };
  const entries = [];
  // An added row deleted again is no change; its cells are in its own line.
  state.deletedRows.forEach((index) => {
    if (!isAddedRow(index)) entries.push([index, -2, [lineOf(index), "", "", "", how(L("删除这一行", "Row deleted"), sources.rows.get(index) || "typed")]]);
  });
  state.addedRows.forEach((row, position) => {
    const index = state.baseRows.length + position;
    if (state.deletedRows.has(index)) return;
    const edits = state.cellEdits.get(index) || {};
    const cells = state.fields.filter((field) => edits[field]).map((field) => L(`${fieldName(field)}：${edits[field]}`, `${fieldName(field)}: ${edits[field]}`)).join(L("；", "; "));
    entries.push([index, -2, [lineOf(index), "", "", cells || L("（空值）", "(Blank)"), how(L("加了这一行", "Row added"), sources.rows.get(index) || "typed")]]);
  });
  state.cellEdits.forEach((edits, index) => !isAddedRow(index) && Object.keys(edits).forEach((field) => {
    const source = sources.cells.get(index)?.get(field) || "typed";
    const { text, formulaError } = describeDataCellOriginal(index, field);
    const original = formulaError ? L(`${text}（公式错误）`, `${text} (formula error)`) : text || L("（空值）", "(Blank)");
    entries.push([index, column.get(field), [lineOf(index), fieldName(field), original, edits[field] || L("（空值）", "(Blank)"), how(L("改了这一格", "Cell changed"), source)]]);
  }));
  state.fields.forEach((field, position) => {
    const name = fieldName(field);
    if (state.fieldNames.has(field)) entries.push([Infinity, position, ["—", name, field, name, how(L("改列名", "Column renamed"), "typed")]]);
    if (state.droppedFields.has(field)) entries.push([Infinity, state.fields.length + position, ["—", name, "", "", L("去掉这一列", "Column removed")]]);
  });
  entries.sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1));
  return entries.map((entry) => entry[2]);
}

// The source of the last step in effect on each changed cell, deleted row and added row, those changed by hand aside:
// { cells: Map(index → Map(field → source)), rows: Map(index → source) }.
function findEditSources() {
  const cells = new Map();
  const rows = new Map();
  state.editSteps.slice(0, state.editPosition).forEach(({ kind, source, cells: changed, rows: touched }) => {
    const typed = source === "typed";
    if (kind === "addRows" && !typed) touched.forEach((index) => rows.set(index, source));
    if (kind === "cells" || kind === "addRows") {
      changed.forEach(({ index, field }) => {
        let fields = cells.get(index);
        if (typed) {
          if (fields) fields.delete(field);
          return;
        }
        if (!fields) {
          fields = new Map();
          cells.set(index, fields);
        }
        fields.set(field, source);
      });
    } else if (kind === "deleteRows") {
      touched.forEach((index) => { if (typed) rows.delete(index); else rows.set(index, source); });
    }
  });
  return { cells, rows };
}

// How many lines the change list has, for the export panel.
function countEditChanges() {
  if (!state.rows.length) return 0;
  return countTableChanges();
}

function buildEditChangesCsvContent() {
  return buildCsvTableContent([...Lpick(EDIT_CHANGE_HEADERS)], listEditChanges());
}

// The change list's file: 下载 in the export panel, and 导出改动清单 under the list of the changes.
function exportEditChanges() {
  if (!recheckBeforeExport("changes")) return;
  if (!countEditChanges()) {
    setExportStatus("changes", () => formatChangesExportSize(0), "warning");
    return;
  }
  try {
    downloadUtf8TextFile(buildEditChangesCsvContent(), buildCleanedFileName("changes"), "text/csv;charset=utf-8");
    setExportStatus("changes", () => Lpick(EXPORT_STARTED), "success");
  } catch (error) {
    setExportStatus("changes", () => formatExportFailed(error), "error");
  }
}

// ---- The export panel under 导出 in the top bar ----
// Three files, each with its own 下载 and what became of it; a sheet from the bottom of a narrow window, the
// rest of the page inert. state.exportPanel: { sheet, inerted } while it is open, else null.

const EXPORT_FILES = Object.freeze({
  cleaned: Object.freeze({ file: "cleanedExportFile", status: "cleanedExportStatus" }),
  changes: Object.freeze({ file: "changesExportFile", status: "changesExportStatus" }),
  report: Object.freeze({ file: "reportExportFile", status: "reportExportStatus" })
});
const EXPORT_MANY_LINES_FROM = 200000;
// A press outside closed the panel: 导出 takes the focus when that press gave it to nothing.
let exportFocusWaiting = false;

function buildExportFileName(kind, at) {
  if (kind === "report") return buildReportFileName("html", at);
  return buildCleanedFileName(kind === "changes" ? "changes" : state.exportFormat, at);
}

function setExportFormat(format) {
  state.exportFormat = format === "csv" ? "csv" : "xlsx";
  setExportStatus("cleaned", "");
  updateExportButtons();
}

// 导出: the panel opens, or closes when it is open. Changes that wait are checked first, then it opens.
function toggleExportPanel() {
  if (state.exportPanel) {
    closeExportPanel();
    return;
  }
  if (state.recheckPending) startRecheck(openExportPanel);
  else openExportPanel();
}

function openExportPanel() {
  if (state.exportPanel || !state.rows.length) return;
  clearExportStatuses();
  updateExportButtons();
  const sheet = isNarrowSheet();
  dom.exportPanel.classList.toggle("is-sheet", sheet);
  dom.exportPanel.classList.remove("hidden");
  dom.exportBackdrop.hidden = !sheet;
  state.exportPanel = { sheet, inerted: sheet ? makeOthersInert([dom.exportPanel, dom.exportBackdrop]) : [] };
  renderCleanedExportNote();
  dom.exportOpen.setAttribute("aria-expanded", "true");
  dom.exportPanel.focus?.({ preventScroll: true });
}

// focus: back to 导出.
function closeExportPanel({ focus = true } = {}) {
  const open = state.exportPanel;
  if (!open) return;
  state.exportPanel = null;
  open.inerted.forEach((element) => { element.inert = false; });
  dom.exportPanel.classList.add("hidden");
  dom.exportBackdrop.hidden = true;
  dom.exportOpen.setAttribute("aria-expanded", "false");
  if (focus) dom.exportOpen.focus?.({ preventScroll: true });
}

// Esc in the panel or on 导出. The focus may leave the panel: that does not close it.
function handleExportPanelKeydown(event) {
  if (!state.exportPanel || event.key !== "Escape") return false;
  event.preventDefault();
  closeExportPanel();
  return true;
}

function handleExportPanelOutside(event) {
  exportFocusWaiting = false;
  if (!state.exportPanel || event.target.closest?.("#exportPanel, #exportOpen")) return;
  closeExportPanel({ focus: false });
  exportFocusWaiting = true;
}

// The end of the press that closed the panel: what was pressed keeps the focus, else 导出 has it.
function returnExportFocus() {
  if (!exportFocusWaiting) return;
  exportFocusWaiting = false;
  if (!document.activeElement || document.activeElement === document.body) dom.exportOpen.focus?.({ preventScroll: true });
}

// The window became narrow or wide: the panel would be the other kind.
function handleExportPanelResize() {
  if (state.exportPanel && state.exportPanel.sheet !== isNarrowSheet()) closeExportPanel();
}

// Whether a text is written into a CSV with a ' in front, so that Excel does not read it as a formula. A lone - or --, a
// usual way to write "none", is no formula to Excel.
function needsCsvQuote(text) {
  if (!/^[\s=+\-@]/.test(text) || text === "-" || text === "--") return false;
  if (/^[\t\r]/.test(text)) return true;
  const candidate = text.replace(/^[ \t\r]+/, "");
  if (!/^[=+\-@]/.test(candidate)) return false;
  return !(/^[+\-]/.test(candidate) && toNumber(candidate) !== null);
}

function sanitizeCsvExportValue(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return value;
  return needsCsvQuote(String(value)) ? `'${value}` : value;
}

// One report, HTML.
function exportHtmlReport() {
  if (!recheckBeforeExport("report")) return;
  if (!canExportReport()) {
    setExportStatus("report", () => L("请先完成数据分析，再导出报告。", "Finish the analysis before exporting the report."), "warning");
    return;
  }
  try {
    const exportedAt = new Date();
    downloadUtf8TextFile(buildHtmlReport(buildReportData(exportedAt)), buildReportFileName("html", exportedAt), "text/html;charset=utf-8");
    setExportStatus("report", () => Lpick(EXPORT_STARTED), "success");
  } catch (error) {
    setExportStatus("report", () => formatExportFailed(error), "error");
  }
}

// The bytes of an xlsx, as they are (no BOM).
function downloadBinaryFile(bytes, fileName, mimeType) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createUtf8BomBlob(content, mimeType) {
  return new Blob(["\uFEFF", content], { type: mimeType });
}

function downloadUtf8TextFile(content, fileName, mimeType) {
  const blob = createUtf8BomBlob(content, mimeType);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildReportData(now = new Date()) {
  const exportedAt = normalizeReportDate(now, new Date());
  const analysisAt = normalizeReportDate(state.analysisCompletedAt, exportedAt);
  const qualityNumericStats = getQualityNumericStats();
  const activeProfiles = getActiveProfiles();
  // Types from the whole file, counts and examples from the rows in analysis (the quality layer).
  const fieldTypes = getQualityProfiles().map((profile) => ({
    field: profile.field,
    // The names in the language of the export (in Chinese the same as profile.inferredType / type).
    inferredType: fieldTypeLabel(profile.inferredTypeKey),
    // A column removed in the 数据 module is 已去掉.
    appliedType: isFieldDropped(profile.field) ? Lpick(REPORT_DROPPED_TYPE) : fieldTypeLabel(profile.typeKey),
    typeKey: profile.typeKey,
    nonMissingCount: profile.nonMissingCount,
    uniqueCount: profile.uniqueCount,
    missingCount: profile.missingCount,
    missingRate: formatPercent(profile.missingRate),
    conversionFailureCount: profile.conversionFailureCount || 0,
    conversionFailureSamples: [...(profile.conversionFailureSamples || [])],
    sampleValues: [...profile.sampleValues],
    numberUnit: getFieldNumberUnit(profile.field)
  }));
  const numericStats = state.numericStats.map((stat) => ({
    field: stat.field,
    count: stat.count,
    invalidCount: stat.invalidCount || 0,
    sum: formatReportSum(stat),
    mean: formatFieldNumber(stat.field, stat.mean),
    median: formatFieldNumber(stat.field, stat.median),
    min: formatFieldNumber(stat.field, stat.min),
    max: formatFieldNumber(stat.field, stat.max),
    outlierCount: stat.outlierCount
  }));
  const categoryStats = state.categoryStats.map((category) => ({
    field: category.field,
    total: category.total,
    distinctCount: category.distinctCount,
    top: category.top.slice(0, 10).map((item) => ({
      name: displayGroupName(item.name),
      count: item.count,
      ratio: formatPercent(item.ratio)
    }))
  }));

  // The changes made in the 数据 module and the deleted rows, only when there are some (a
  // report without changes says nothing of them).
  const changes = describeCheckedTableChanges();
  const deletedRows = listReportDeletedRows().length;
  // The rows added at the end, not those deleted again. state.rows is the table of the last check, as the deleted rows are.
  const addedRows = state.rows.length - state.baseRows.length - (countDeletedRows() - deletedRows);
  const kept = buildReportKept();
  const scopeRows = listQualityScopeRows();
  const numberConversions = buildNumberConversionSummary(getQualityProfiles());
  // Both only when there are some, as the changes.
  const unreadScales = listUnreadScales(getQualityProfiles(), new Set(numberConversions.filter((item) => item.conflictUnits.length).map((item) => item.field)));
  const otherChecks = buildReportOtherChecks();
  return {
    version: "v4.9.1",
    ...(changes.count ? { edits: changes } : {}),
    ...(kept.length ? { kept } : {}),
    fileName: getReportSourceFileName(),
    sheetName: state.sourceSheetName || "",
    sourceType: state.sourceType || (state.sourceSheetName ? "excel" : "csv"),
    headerDetection: state.headerDetection
      ? {
        headerRowNumber: state.headerDetection.headerRowNumber,
        skippedRows: state.headerDetection.skippedRows.map((row) => ({ ...row })),
        ...(state.headerDetection.chosen ? {
          chosen: { ...state.headerDetection.chosen, names: [...state.headerDetection.chosen.names] },
          skippedCount: state.headerDetection.skippedCount,
          notes: state.headerDetection.notes && { ...state.headerDetection.notes }
        } : {})
      }
      : null,
    analysisTime: formatReportDateTime(analysisAt),
    analysisTimeIso: analysisAt.toISOString(),
    exportTime: formatReportDateTime(exportedAt),
    dataScale: {
      rows: getIncludedRows().length,
      originalRows: state.baseRows.length,
      ...(addedRows ? { addedRows } : {}),
      keptTotalRows: state.keptTotals.length,
      ...(deletedRows ? { deletedRows } : {}),
      fields: state.fields.length,
      activeFields: activeProfiles.length,
      numericFields: getProfilesByType("numeric").length,
      categoryFields: getProfilesByType("category").length,
      dateFields: getProfilesByType("date").length,
      idFields: getProfilesByType("id").length,
      ignoredFields: getProfilesByType("ignore").length
    },
    keptTotals: buildReportKeptTotals(),
    fieldTypes,
    quality: {
      totalMissing: qualityOf("totalMissing"),
      duplicateRows: qualityOf("duplicateRows"),
      parseWarningCount: qualityOf("parseWarnings").length,
      parseWarnings: qualityOf("parseWarnings").slice(0, 50).map((warning) => ({
        row: warning.row ?? "",
        message: formatParseWarning(warning)
      })),
      missingByField: getQualityProfiles().filter((profile) => !isFieldDropped(profile.field)).map((profile) => ({
        field: profile.field,
        type: fieldTypeLabel(profile.typeKey),
        missingCount: profile.missingCount,
        missingRate: formatPercent(profile.missingRate)
      })),
      outliers: qualityNumericStats.map((stat) => ({
        field: stat.field,
        outlierCount: stat.outlierCount,
        lowerBound: formatFieldNumber(stat.field, stat.lowerBound),
        upperBound: formatFieldNumber(stat.field, stat.upperBound)
      })),
      idDuplicates: qualityOf("idDuplicates").map((item) => ({
        ...item,
        values: item.values.map((value) => ({ ...value, rowNumbers: [...value.rowNumbers] }))
      })),
      placeholders: buildReportPlaceholders(),
      numberConversions,
      ...(unreadScales.length ? { unreadScales } : {}),
      ...(otherChecks.length ? { otherChecks } : {}),
      numericLooking: qualityOf("numericLooking").map((item) => ({ ...item, samples: [...item.samples] })),
      suspectedTotals: state.suspectedTotals.map((item) => ({ ...item, matches: item.matches.map((match) => ({ ...match, fields: [...match.fields] })) })),
      suspectedTotalsKept: countKeptSuspectedTotals(),
      suspectedTotalExtras: getSuspectedTotalExtras(),
      scope: scopeRows.totalCount || scopeRows.deletedCount
        ? {
          totalRows: state.rows.length,
          keptTotalRows: scopeRows.totalCount,
          lines: scopeRows.lines,
          ...(scopeRows.deletedCount ? { deletedRows: scopeRows.deletedCount, deletedLines: scopeRows.deletedLines } : {})
        }
        : null,
      formulaErrors: qualityOf("formulaErrors").map((item) => ({ ...item, byError: { ...item.byError }, lines: [...item.lines], fieldIgnored: getFieldProfile(item.field)?.typeKey === "ignore" })),
      dateStyles: qualityOf("dateStyles").map((item) => ({ ...item, styles: item.styles.map((style) => ({ ...style })) })),
      constantFields: qualityOf("constantFields").map((item) => ({ ...item })),
      lookAlikes: qualityOf("lookAlikes").map((item) => ({ ...item, groups: item.groups.map((group) => ({ ...group, reasons: [...group.reasons], variants: group.variants.map((variant) => ({ ...variant })) })) }))
    },
    numericStats,
    totalsCounted: buildReportTotalsCounted(),
    dateColumns: buildReportDateColumns(),
    categoryStats
  };
}

// 其他检查, a line for each column of the three checks (formatReportOtherCheck()): how many cells, an example, and the file
// rows of the first REPORT_CHECK_LINE_LIMIT (none when one of them has no file row).
const REPORT_CHECK_LINE_LIMIT = 5;
function buildReportOtherChecks() {
  const rowsOf = (kind, field) => {
    const { items, count } = listProblemRows({ kind, field });
    const lines = items.slice(0, REPORT_CHECK_LINE_LIMIT).map((item) => item.line);
    return { count, lines: lines.includes(null) ? [] : lines, more: count > lines.length };
  };
  const garbled = qualityOf("garbled");
  return [
    ...qualityOf("cutNumbers").map(({ field }) => ({ kind: "cutNumber", field, ...rowsOf("cutNumber", field) })),
    ...[...new Set(garbled.map((cell) => cell.field))].map((field) => {
      const cells = garbled.filter((cell) => cell.field === field);
      const fixable = cells.filter((cell) => cell.fixed);
      const { text, fixed } = fixable[0] || cells[0];
      return { kind: "garbled", field, fixable: fixable.length, text, fixed, ...rowsOf("garbled", field) };
    }),
    ...qualityOf("mistyped").map(({ field, why, cells, length, low, high }) => ({ kind: "mistyped", field, why, length, low, high, sample: cells[0][0], ...rowsOf("mistyped", field) }))
  ];
}

// Percentages are not added up.
function formatReportSum(stat) {
  if (getNumericFormat(stat.field) === "percent") return "—";
  return stat.sum === null ? Lpick(STATISTICS_LABELS.noSum) : formatFieldNumber(stat.field, stat.sum);
}

// The total rows the number columns' figures still count (listCountedTotalRows()): how many, and the file rows of the
// first REPORT_KEPT_LINE_LIMIT (none when one of them has no file row). null when none, or without number columns.
function buildReportTotalsCounted() {
  const indexes = state.numericStats.length ? listCountedTotalRows().map((item) => item.index) : [];
  if (!indexes.length) return null;
  const lines = indexes.slice(0, REPORT_KEPT_LINE_LIMIT).map((index) => getSourceRowNumber(state.rows[index]));
  return { count: indexes.length, lines: lines.some((line) => line === null) ? [] : lines };
}

// The date columns, from the first day to the last.
function buildReportDateColumns() {
  return state.profiles.filter((profile) => profile.typeKey === "date" && !isFieldDropped(profile.field)).map((profile) => {
    const read = readDateColumn(profile.field);
    const yearOnly = getDateGranularity(profile.field) === "year";
    return {
      field: profile.field,
      count: read.count,
      first: read.count ? formatStatisticsDay(read.first, yearOnly) : "—",
      last: read.count ? formatStatisticsDay(read.last, yearOnly) : "—"
    };
  });
}

// The total rows the user kept, which the report's figures do not count: how many and the file rows of the first
// REPORT_KEPT_LINE_LIMIT (null when one of them has no file row). null when none.
function buildReportKeptTotals() {
  if (!state.keptTotals.length) return null;
  const lines = state.keptTotals.slice(0, REPORT_KEPT_LINE_LIMIT).map((index) => getSourceRowNumber(state.rows[index]));
  return { count: state.keptTotals.length, lines: lines.some((line) => line === null) ? null : lines };
}

// What the user kept as it is: per kind how many places and the file rows of the first REPORT_KEPT_LINE_LIMIT rows (none
// when one of them has no file row).
function buildReportKept() {
  return CHECKUP_KINDS.filter(countKeptPlaces).map((kind) => {
    const rows = listKeptRows(kind);
    const lines = rows.slice(0, REPORT_KEPT_LINE_LIMIT).map((index) => getSourceRowNumber(state.rows[index]));
    return { kind, count: countKeptPlaces(kind), lines: lines.some((line) => line === null) ? [] : lines, more: rows.length > lines.length };
  });
}

// What the two sentences under the suspected totals need of the report: the totals whose
// every match covers only one row, the labelled rows, and whether any numeric column was
// checked at all. null without suspected totals.
function getSuspectedTotalExtras() {
  if (!state.suspectedTotals.length) return null;
  return {
    singleRow: state.suspectedTotals.filter(isSingleRowTotal).length,
    // The labelled rows still checked, not every labelled row (dropped groups are values).
    labelRows: state.suspectedTotalLabelCount,
    checked: state.profiles.some((profile) => profile.typeKey === "numeric")
  };
}

// The deleted rows the report counts and names, in row order: a row added and deleted again was never in the file, and
// the changes do not count it either.
function listReportDeletedRows() {
  return countDeletedRows() ? [...getAppliedDeletedRows()].filter((index) => !isAddedRow(index)).sort((a, b) => a - b) : [];
}

// The rows the quality checks leave out, for the report: the kept total rows and, apart, the
// deleted ones, each with their file rows in row order.
function listQualityScopeRows() {
  const lineOf = (index) => getSourceRowNumber(state.rows[index]);
  const deleted = listReportDeletedRows();
  return {
    totalCount: state.keptTotals.length,
    lines: state.keptTotals.map(lineOf),
    deletedCount: deleted.length,
    deletedLines: deleted.map(lineOf)
  };
}

// The writings that may mean blank.
function buildReportPlaceholders() {
  return {
    pending: qualityOf("placeholders").map((entry) => ({
      field: entry.field,
      key: entry.key,
      tier: entry.tier,
      rawValues: [...entry.rawValues],
      count: entry.count,
      rowNumbers: [...entry.rowNumbers]
    }))
  };
}

// #sourceName holds the display name alone (“name · sheet”), so the
// old “已载入 · ” prefix is not in the fallback.
function getReportSourceFileName() {
  if (state.sourceFileName) return state.sourceFileName;
  const sourceTitle = dom.sourceName?.title || dom.sourceName?.textContent || "";
  return sourceTitle.split(" · ")[0] || "data-report";
}

// An Excel file with more than one worksheet (its bytes are kept for 换一个工作表).
function isMultiSheetSource() {
  return Boolean(state.keptExcel && state.sourceSheetName);
}

// The worksheet in the export names of such a file, trimmed; "" when that leaves
// nothing (the names are then those of a single-sheet file).
function getSheetFileNamePart() {
  return isMultiSheetSource() ? state.sourceSheetName.trim() : "";
}

// How every export name begins: the original name without its extension, then the
// worksheet (see above); buildLabeledFileName() may cut both, the longest first.
function getSourceFileNameParts(fallback) {
  const originalName = getReportSourceFileName().split(/[\\/]/).pop() || fallback;
  const stem = originalName.replace(/\.(?:csv|xlsx|xls)$/i, "") || fallback;
  const sheet = getSheetFileNamePart();
  return sheet ? [{ text: stem, cut: true }, { text: sheet, cut: true }] : [{ text: stem, cut: true }];
}

function normalizeReportSnapshot(reportData = {}) {
  const quality = reportData.quality || {};
  const dataScale = reportData.dataScale || {};
  return {
    ...reportData,
    version: reportData.version || "v4.9.1",
    fileName: reportData.fileName || "data-report",
    sheetName: reportData.sheetName || "",
    // Older snapshots have no header detection.
    headerDetection: reportData.headerDetection || null,
    analysisTime: reportData.analysisTime || "—",
    exportTime: reportData.exportTime || "—",
    dataScale: {
      rows: 0,
      originalRows: dataScale.rows ?? 0,
      keptTotalRows: 0,
      fields: 0,
      activeFields: 0,
      numericFields: 0,
      categoryFields: 0,
      dateFields: 0,
      idFields: 0,
      ignoredFields: 0,
      ...dataScale
    },
    keptTotals: reportData.keptTotals || null,
    kept: Array.isArray(reportData.kept) ? reportData.kept : [],
    fieldTypes: (reportData.fieldTypes || []).map((field) => ({
      ...field,
      inferredType: field.inferredType || field.type || "—",
      appliedType: field.appliedType || field.type || "—",
      nonMissingCount: field.nonMissingCount ?? 0,
      uniqueCount: field.uniqueCount ?? 0,
      missingCount: field.missingCount ?? 0,
      conversionFailureCount: field.conversionFailureCount ?? 0,
      conversionFailureSamples: Array.isArray(field.conversionFailureSamples) ? field.conversionFailureSamples : [],
      sampleValues: Array.isArray(field.sampleValues) ? field.sampleValues : [],
      // Older snapshots have no number units.
      numberUnit: typeof field.numberUnit === "string" ? field.numberUnit : ""
    })),
    quality: {
      ...quality,
      totalMissing: quality.totalMissing ?? 0,
      duplicateRows: quality.duplicateRows ?? 0,
      parseWarnings: Array.isArray(quality.parseWarnings) ? quality.parseWarnings : [],
      parseWarningCount: quality.parseWarningCount ?? quality.parseWarnings?.length ?? 0,
      missingByField: Array.isArray(quality.missingByField)
        ? quality.missingByField
        : Array.isArray(quality.fields) ? quality.fields : [],
      outliers: Array.isArray(quality.outliers) ? quality.outliers : [],
      // Older snapshots have no ID duplicate check: null leaves it out.
      idDuplicates: Array.isArray(quality.idDuplicates) ? quality.idDuplicates : null,
      // Older snapshots have no placeholder check: null leaves it out.
      placeholders: Array.isArray(quality.placeholders?.pending)
        ? quality.placeholders
        : null,
      // Older snapshots have no number sections: null leaves them out.
      numberConversions: Array.isArray(quality.numberConversions) ? quality.numberConversions : null,
      numericLooking: Array.isArray(quality.numericLooking) ? quality.numericLooking : null,
      // Older snapshots have neither check: null leaves them out.
      suspectedTotals: Array.isArray(quality.suspectedTotals) ? quality.suspectedTotals : null,
      formulaErrors: Array.isArray(quality.formulaErrors) ? quality.formulaErrors : null,
      // Older snapshots have no sentences under the totals.
      suspectedTotalsKept: quality.suspectedTotalsKept ?? 0,
      suspectedTotalExtras: quality.suspectedTotalExtras || null,
      scope: quality.scope || null,
      // Older snapshots have none of the three: null leaves them out.
      dateStyles: Array.isArray(quality.dateStyles) ? quality.dateStyles : null,
      constantFields: Array.isArray(quality.constantFields) ? quality.constantFields : null,
      lookAlikes: Array.isArray(quality.lookAlikes) ? quality.lookAlikes : null
    },
    numericStats: (Array.isArray(reportData.numericStats) ? reportData.numericStats : []).map((item) => ({
      ...item,
      invalidCount: item.invalidCount ?? 0,
      sum: item.sum ?? "—"
    })),
    categoryStats: Array.isArray(reportData.categoryStats) ? reportData.categoryStats : [],
    // Older snapshots have neither.
    totalsCounted: reportData.totalsCounted || null,
    dateColumns: Array.isArray(reportData.dateColumns) ? reportData.dateColumns : []
  };
}

const REPORT_ID_DUPLICATE_HEADERS = Lp(["字段", "重复值", "出现次数", "文件行号", "说明"], ["Column", "Duplicate value", "Count", "File rows", "Note"]);

// Plain-text rows and notes of the report's ID duplicate section: listed values and
// mostly repeated fields as table rows, then overflow and clean-field notes.
function buildReportIdDuplicateSection(idDuplicates) {
  if (!idDuplicates.length) return { rows: [], notes: [L("未识别到编号列。", "No ID columns were found.")] };
  const rows = [];
  const notes = [];
  const cleanFields = [];
  idDuplicates.forEach((item) => {
    if (item.mostlyRepeated) {
      rows.push([fieldName(item.field), "—", "—", "—", formatMostlyRepeatedIdHint(item)]);
      return;
    }
    if (!item.values.length) {
      cleanFields.push(item.field);
      return;
    }
    item.values.forEach((value) => rows.push([
      fieldName(item.field),
      value.value,
      value.count,
      formatRowNumberList(value.rowNumbers, value.count),
      formatIdenticalRows(value.identicalRowCount, value.identicalGroupCount)
    ]));
    const overflow = formatIdDuplicateOverflow(item.duplicateValueCount, item.values.length);
    if (overflow) notes.push(L(`「${fieldName(item.field)}」${overflow}`, `“${fieldName(item.field)}”: ${overflow}.`));
  });
  if (cleanFields.length) notes.push(formatCleanIdFieldsNote(cleanFields, rows.length > 0));
  return { rows, notes };
}

const REPORT_PLACEHOLDER_PENDING_HEADERS = Lp(["字段", "写法", "档位", "出现次数", "文件行号"], ["Column", "Value", "Kind", "Count", "File rows"]);
const REPORT_PLACEHOLDER_TIER_LABELS = { common: Lp("常见", "Common"), maybe: Lp("可能是有效值", "May be a real value") };

// Plain-text tables and notes of the report's placeholder section. Every note
// starts with fixed text, never with a field name or value.
function buildReportPlaceholderSection({ pending }) {
  if (!pending.length) return { pendingRows: [], notes: [L("没有发现像是空值的写法。", "No values that may mean blank were found.")] };
  const notes = formatPlaceholderNotes(pending.map((entry) => entry.key));
  return {
    pendingRows: pending.map((entry) => [
      fieldName(entry.field),
      formatPlaceholderValue(entry),
      REPORT_PLACEHOLDER_TIER_LABELS[entry.tier] ? Lpick(REPORT_PLACEHOLDER_TIER_LABELS[entry.tier]) : "—",
      entry.count,
      formatRowNumberList(entry.rowNumbers, entry.count)
    ]),
    notes: notes ? [L(`说明：${notes}`, `Note: ${notes}`)] : []
  };
}

// Field labels of a normalized snapshot, with the unit its fieldTypes recorded.
function buildReportFieldLabeler(reportData) {
  const units = new Map(reportData.fieldTypes.map((field) => [field.field, field.numberUnit]));
  return (field) => formatFieldLabelWithUnit(field, units.get(field) || "");
}

// The lines of "按单位读取的数字" and "疑似数值列", the texts of the quality results; an
// empty list for a missing (older snapshot) or empty section.
function buildReportNumberSections(quality) {
  return {
    conversions: [...(quality.numberConversions || []).map(formatNumberConversion), ...(quality.unreadScales || []).map(formatUnreadScale)],
    numericLooking: (quality.numericLooking || []).map(formatNumericLookingHint)
  };
}

// The counts and sections of "疑似合计 / 小计行" and "公式错误单元格", the results'
// texts; no section for a missing (older snapshot) or empty check. The report has no 查看, so
// the suspected totals beyond the limit are only counted.
function buildReportRowNoteSections(quality) {
  const totals = quality.suspectedTotals || [];
  const errors = quality.formulaErrors || [];
  return {
    suspectedTotalCount: totals.length,
    formulaErrorCount: formatFormulaErrorCount(errors),
    sections: [
      {
        title: L("疑似合计 / 小计行", "Possible total or subtotal rows"),
        // The page's note: another one once the user kept the totals.
        note: quality.suspectedTotalsKept ? formatSuspectedTotalKeptNote(quality.suspectedTotalsKept, quality.suspectedTotals.length) : Lpick(SUSPECTED_TOTAL_NOTE),
        lines: totals.slice(0, SUSPECTED_TOTAL_LIST_LIMIT).map((item) => formatSuspectedTotal(item)),
        overflow: formatSuspectedTotalOverflow(totals.length),
        extras: formatSuspectedTotalExtras(quality.suspectedTotalExtras, totals.length)
      },
      { title: L("公式错误单元格", "Cells with formula errors"), note: Lpick(FORMULA_ERROR_NOTE), lines: errors.map((item) => formatFormulaError(item)), overflow: "", extras: [] }
    ].filter((section) => section.lines.length)
  };
}

// The sections of "日期写法混用", "常量列" and "写法细节不同的值", from the quality results,
// and the two counts of the summary; no section for a missing (older snapshot) or empty check.
// Constant columns are no problem in themselves, so the summary does not count them.
function buildReportFormatSections(quality) {
  const dateStyles = quality.dateStyles || [];
  const constantFields = quality.constantFields || [];
  const lookAlikes = quality.lookAlikes || [];
  return {
    dateStyleCount: dateStyles.length,
    lookAlikeCount: lookAlikes.length,
    sections: [
      { title: L("日期写法混用", "Mixed date formats"), note: Lpick(DATE_STYLE_NOTE), lines: dateStyles.map(formatDateStyleLine) },
      { title: L("整列只有一个值", "Single-value columns"), note: Lpick(CONSTANT_FIELD_NOTE), lines: constantFields.map(formatConstantField) },
      { title: L("同一个值，写法不一样", "Same value, written differently"), note: Lpick(LOOK_ALIKE_NOTE), lines: lookAlikes.map(formatLookAlikeLine) }
    ].filter((section) => section.lines.length)
  };
}

// The unit after a count in <strong> of the English summary ("1 column", "2 columns").
function reportCountUnit(count, one, many) {
  return Number(count) === 1 ? one : many;
}

function buildHtmlReport(reportData) {
  reportData = normalizeReportSnapshot(reportData);
  const fieldLabel = buildReportFieldLabeler(reportData);
  const numberSections = buildReportNumberSections(reportData.quality);
  // The summary counts problems only: numbers read by unit get their section, no count.
  const numericLookingSummary = numberSections.numericLooking.length
    ? L(`；像是数字的文本列：<strong>${escapeHtml(numberSections.numericLooking.length)}</strong> 个字段`, `; text columns that look numeric: <strong>${escapeHtml(numberSections.numericLooking.length)}</strong> ${reportCountUnit(numberSections.numericLooking.length, "column", "columns")}`)
    : "";
  const numberSectionHtml = [
    [L("按单位读取的数字", "Numbers read with a unit"), numberSections.conversions],
    [L("像是数字的文本列", "Text columns that look numeric"), numberSections.numericLooking]
  ].filter(([, lines]) => lines.length).map(([title, lines]) => `<h3>${title}</h3>
    <ul class="summary-list">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`).join("\n    ");
  const formatSections = buildReportFormatSections(reportData.quality);
  const formatSummary = `${formatSections.dateStyleCount ? L(`；日期写法混用：<strong>${escapeHtml(formatSections.dateStyleCount)}</strong> 个字段`, `; mixed date formats: <strong>${escapeHtml(formatSections.dateStyleCount)}</strong> ${reportCountUnit(formatSections.dateStyleCount, "column", "columns")}`) : ""}${formatSections.lookAlikeCount ? L(`；同一个值，写法不一样：<strong>${escapeHtml(formatSections.lookAlikeCount)}</strong> 个字段`, `; same value, written differently: <strong>${escapeHtml(formatSections.lookAlikeCount)}</strong> ${reportCountUnit(formatSections.lookAlikeCount, "column", "columns")}`) : ""}`;
  const formatSectionHtml = formatSections.sections.map(({ title, note, lines }) => `<h3>${title}</h3>
    <p>${escapeHtml(note)}</p>
    <ul class="summary-list">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`).join("\n    ");
  // Nothing at all without one, not even its blank line.
  const otherChecks = reportData.quality.otherChecks || [];
  const otherCheckHtml = otherChecks.length ? `
    <h3>${escapeHtml(Lpick(REPORT_OTHER_CHECKS_TITLE))}</h3>
    <ul class="summary-list">${otherChecks.map((item) => `<li>${escapeHtml(formatReportOtherCheck(item))}</li>`).join("")}</ul>` : "";
  const rowNotes = buildReportRowNoteSections(reportData.quality);
  const rowNoteSummary = `${rowNotes.suspectedTotalCount ? L(`；疑似合计 / 小计行：<strong>${escapeHtml(rowNotes.suspectedTotalCount)}</strong> 行`, `; possible total or subtotal rows: <strong>${escapeHtml(rowNotes.suspectedTotalCount)}</strong>`) : ""}${rowNotes.formulaErrorCount ? L(`；公式错误：<strong>${escapeHtml(rowNotes.formulaErrorCount)}</strong> 个单元格`, `; formula errors: <strong>${escapeHtml(rowNotes.formulaErrorCount)}</strong> ${reportCountUnit(rowNotes.formulaErrorCount, "cell", "cells")}`) : ""}`;
  const rowNoteSectionHtml = rowNotes.sections.map(({ title, note, lines, overflow, extras }) => `<h3>${title}</h3>${note ? `
    <p>${escapeHtml(note)}</p>` : ""}
    <ul class="summary-list">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>${overflow ? `
    <p>${escapeHtml(overflow)}</p>` : ""}${extras.map((extra) => `
    <p>${escapeHtml(extra)}</p>`).join("")}`).join("\n    ");
  // The rows not counted, each sentence only when there are any.
  const keptTotalsText = formatReportKeptTotals(reportData.keptTotals);
  const scope = reportData.quality.scope;
  const qualityScopeText = scope
    ? formatQualityScope(scope.keptTotalRows, scope.lines, scope.deletedRows || 0, scope.deletedLines || [])
    : "";
  // The overview says the report uses the changed table.
  const editsText = reportData.edits && reportData.edits.count ? formatReportTableChanges(reportData.edits) : "";
  const sampleSeparator = L("、", ", ");
  const sheetMeta = reportData.sheetName
    ? `<div><dt>${L("工作表名称", "Worksheet")}</dt><dd>${escapeHtml(reportData.sheetName)}</dd></div>`
    : "";
  const headerNote = formatHeaderDetectionNote(reportData.headerDetection);
  const headerMeta = headerNote
    ? `<div><dt>${L("表头位置", "Header row")}</dt><dd>${escapeHtml(headerNote)}</dd></div>`
    : "";
  const idDuplicates = reportData.quality.idDuplicates;
  const idSummary = idDuplicates
    ? L(`；编号重复：<strong>${escapeHtml(countListedIdDuplicateFields(idDuplicates))}</strong> 个字段`, `; duplicate IDs: <strong>${escapeHtml(countListedIdDuplicateFields(idDuplicates))}</strong> ${reportCountUnit(countListedIdDuplicateFields(idDuplicates), "column", "columns")}`)
    : "";
  const idSection = idDuplicates ? buildReportIdDuplicateSection(idDuplicates) : null;
  const placeholders = reportData.quality.placeholders;
  const placeholderSummary = placeholders && placeholders.pending.length
    ? L(`；像是空值的写法：<strong>${escapeHtml(countPendingPlaceholderFields(placeholders.pending))}</strong> 个字段`, `; values that may mean blank: <strong>${escapeHtml(countPendingPlaceholderFields(placeholders.pending))}</strong> ${reportCountUnit(countPendingPlaceholderFields(placeholders.pending), "column", "columns")}`)
    : "";
  const placeholderSection = placeholders ? buildReportPlaceholderSection(placeholders) : null;
  const placeholderSectionHtml = placeholderSection
    ? `<h3>${L("像是空值的写法", "Values that may mean blank")}</h3>
    ${placeholderSection.pendingRows.length ? buildHtmlReportTable(Lpick(REPORT_PLACEHOLDER_PENDING_HEADERS), placeholderSection.pendingRows, "") : ""}
    ${placeholderSection.notes.map((note) => `<p>${escapeHtml(note)}</p>`).join("")}`
    : "";
  const idSectionHtml = idSection
    ? `<h3>${L("编号重复", "Duplicate IDs")}</h3>
    ${idSection.rows.length ? buildHtmlReportTable(Lpick(REPORT_ID_DUPLICATE_HEADERS), idSection.rows, "") : ""}
    ${idSection.notes.map((note) => `<p>${escapeHtml(note)}</p>`).join("")}`
    : "";
  const categorySections = reportData.categoryStats.length
    ? reportData.categoryStats.map((category) => `
      <section class="subsection">
        <h3>${escapeHtml(fieldName(category.field))} Top 10</h3>
        ${buildHtmlReportTable(
          Lpick(REPORT_CATEGORY_HEADERS),
          category.top.map((item) => [item.name, item.count, item.ratio]),
          L("这个文字列没有可统计的非空值。", "This text column has no non-blank values to count.")
        )}
      </section>
    `).join("")
    : `<p class="empty">${L("无适用的文字列。", "There are no text columns.")}</p>`;
  return `<!DOCTYPE html>
<html lang="${L("zh-CN", "en")}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(L(`${reportData.fileName} - 体检报告`, `${reportData.fileName} - Checkup report`))}</title>
  <style>
    :root { color-scheme: light; --ink: #23263a; --muted: #686f82; --line: #dfe2ea; --panel: #ffffff; --accent: #625bde; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px 20px; color: var(--ink); background: #f4f5f9; font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; line-height: 1.6; }
    main { max-width: 1120px; margin: 0 auto; }
    header, section { margin-bottom: 20px; padding: 24px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); }
    header { border-top: 5px solid var(--accent); }
    h1, h2, h3 { margin: 0 0 14px; line-height: 1.3; }
    h1 { font-size: 28px; }
    h2 { padding-bottom: 9px; border-bottom: 1px solid var(--line); font-size: 20px; }
    h3 { font-size: 16px; }
    .meta, .scale-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
    .meta div, .scale-card { padding: 12px; border-radius: 9px; background: #f7f7fb; }
    dt, .label { color: var(--muted); font-size: 12px; }
    dd { margin: 3px 0 0; font-weight: 650; overflow-wrap: anywhere; }
    .value { margin-top: 3px; font-size: 20px; font-weight: 720; }
    .table-wrap { width: 100%; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 9px 10px; border: 1px solid var(--line); text-align: left; vertical-align: top; overflow-wrap: anywhere; }
    th { background: #f0efff; }
    .subsection + .subsection { margin-top: 22px; }
    .summary-list { margin: 0; padding-left: 22px; }
    .summary-list li { margin: 7px 0; }
    .empty { margin: 0; padding: 12px; border-radius: 8px; color: var(--muted); background: #f7f7fb; }
    footer { color: var(--muted); text-align: center; font-size: 12px; }
    @media (max-width: 640px) { body { padding: 14px 8px; } header, section { padding: 16px; } }
    @media print { body { padding: 0; background: #fff; } header, section { break-inside: avoid; box-shadow: none; } }
  </style>
</head>
<body>
<main>
  <header>
    <h1>${L("体检报告", "Checkup report")}</h1>
    <dl class="meta">
      <div><dt>${L("文件名称", "File")}</dt><dd>${escapeHtml(reportData.fileName)}</dd></div>
      ${sheetMeta}
      ${headerMeta}
      <div><dt>${L("分析时间", "Analyzed at")}</dt><dd>${escapeHtml(reportData.analysisTime)}</dd></div>
      <div><dt>${L("报告生成时间", "Report created at")}</dt><dd>${escapeHtml(reportData.exportTime)}</dd></div>
    </dl>
  </header>
  <section>
    <h2>${L("数据规模", "Data size")}</h2>${editsText ? `
    <p>${escapeHtml(editsText)}</p>` : ""}
    <div class="scale-grid">
      ${[
        [L("当前分析行数", "Rows in analysis"), reportData.dataScale.rows],
        [L("原始数据行数", "Rows in the original data"), reportData.dataScale.originalRows],
        ...(reportData.dataScale.addedRows ? [[L("加的行", "Rows added"), reportData.dataScale.addedRows]] : []),
        ...(reportData.dataScale.deletedRows ? [[L("删掉的行", "Rows deleted"), reportData.dataScale.deletedRows]] : []),
        ...(reportData.dataScale.keptTotalRows ? [[L("没算的合计行数", "Total rows not counted"), reportData.dataScale.keptTotalRows]] : []),
        [L("字段总数", "Columns"), reportData.dataScale.fields],
        [L("参与分析字段", "Columns in analysis"), reportData.dataScale.activeFields],
        [L("数字列", "Number columns"), reportData.dataScale.numericFields],
        [L("文字列", "Text columns"), reportData.dataScale.categoryFields],
        [L("日期列", "Date columns"), reportData.dataScale.dateFields],
        [L("编号列", "ID columns"), reportData.dataScale.idFields],
        [L("不检查的列", "Columns not checked"), reportData.dataScale.ignoredFields]
      ].map(([label, value]) => `<div class="scale-card"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div></div>`).join("")}
    </div>${keptTotalsText ? `
    <p>${escapeHtml(keptTotalsText)}</p>` : ""}
  </section>
  <section>
    <h2>${L("字段类型结果", "Column types")}</h2>
    ${buildHtmlReportTable(
      Lpick(REPORT_FIELD_TYPE_HEADERS),
      reportData.fieldTypes.map((field) => [
        fieldName(field.field),
        field.inferredType,
        field.appliedType,
        field.nonMissingCount,
        field.uniqueCount,
        field.missingCount,
        formatConversionFailures(field.conversionFailureCount, field.conversionFailureSamples),
        field.sampleValues.join(sampleSeparator) || "—"
      ]),
      L("无字段类型结果。", "No column types.")
    )}
  </section>
  <section>
    <h2>${L("数据质量报告", "Data quality")}</h2>${qualityScopeText ? `
    <p>${escapeHtml(qualityScopeText)}</p>` : ""}
    <p>${L(
      `空值总数：<strong>${escapeHtml(reportData.quality.totalMissing)}</strong>；重复行：<strong>${escapeHtml(reportData.quality.duplicateRows)}</strong>；读取时有疑问：<strong>${escapeHtml(reportData.quality.parseWarningCount)}</strong> 处`,
      `Blanks: <strong>${escapeHtml(reportData.quality.totalMissing)}</strong>; duplicate rows: <strong>${escapeHtml(reportData.quality.duplicateRows)}</strong>; reading issues: <strong>${escapeHtml(reportData.quality.parseWarningCount)}</strong>`
    )}${idSummary}${placeholderSummary}${numericLookingSummary}${rowNoteSummary}${formatSummary}${L("。", ".")}</p>
    ${rowNoteSectionHtml}
    <h3>${L("各字段空值情况", "Blanks by column")}</h3>
    ${buildHtmlReportTable(
      Lpick(REPORT_MISSING_HEADERS),
      reportData.quality.missingByField.map((item) => [fieldName(item.field), item.type, item.missingCount, item.missingRate]),
      L("无字段质量结果。", "No column results.")
    )}
    ${numberSectionHtml}
    ${formatSectionHtml}${otherCheckHtml}
    ${placeholderSectionHtml}
    <h3>${L("偏大或偏小的值", "Unusually high or low values")}</h3>
    ${buildHtmlReportTable(
      Lpick(REPORT_OUTLIER_HEADERS),
      reportData.quality.outliers.map((item) => [fieldLabel(item.field), item.outlierCount, item.lowerBound, item.upperBound]),
      Lpick(REPORT_NO_NUMBER_FIELDS)
    )}
    ${idSectionHtml}
  </section>${reportData.kept.length ? `
  <section>
    <h2>${Lpick(CHECKUP_KEEP_ACTION)}</h2>
    <p>${escapeHtml(Lpick(REPORT_KEPT_NOTE))}</p>
    <ul class="summary-list">${reportData.kept.map((item) => `<li>${escapeHtml(formatReportKept(item))}</li>`).join("")}</ul>
  </section>` : ""}
  <section>
    <h2>${L("数字列统计", "Number columns")}</h2>
    ${buildHtmlReportTable(
      Lpick(REPORT_NUMERIC_HEADERS),
      reportData.numericStats.map((item) => [fieldLabel(item.field), item.count, item.invalidCount, item.sum, item.mean, item.median, item.min, item.max]),
      Lpick(REPORT_NO_NUMBER_FIELDS)
    )}${reportData.totalsCounted ? `
    <p>${escapeHtml(formatReportTotalsCounted(reportData.totalsCounted.count, reportData.totalsCounted.lines))}</p>` : ""}
  </section>${reportData.dateColumns.length ? `
  <section>
    <h2>${L("日期列", "Date columns")}</h2>
    ${buildHtmlReportTable(
      Lpick(REPORT_DATE_HEADERS),
      reportData.dateColumns.map((item) => [fieldName(item.field), item.count, item.first, item.last]),
      ""
    )}
  </section>` : ""}
  <section>
    <h2>${L("文字列 Top 10", "Top 10 values of text columns")}</h2>
    ${categorySections}
  </section>
  <footer>${L(
    `由 <a href="https://github.com/wy-data-30/sheet-checkup">Unmess</a> ${escapeHtml(reportData.version)} 在浏览器本地生成；数据未上传。`,
    `Created by <a href="https://github.com/wy-data-30/sheet-checkup">Unmess</a> ${escapeHtml(reportData.version)} in your browser; no data was uploaded.`
  )}</footer>
</main>
</body>
</html>`;
}

// The report's table headers in both languages.
const REPORT_CATEGORY_HEADERS = Lp(["类别", "数量", "占比"], ["Value", "Count", "Share"]);
const REPORT_FIELD_TYPE_HEADERS = Lp(["字段名", "自动识别类型", "最终类型", "非空值", "唯一值", "空值", "认不出", "示例值"], ["Column", "Detected type", "Applied type", "Non-blank", "Unique", "Blank", "Unrecognized", "Sample values"]);
const REPORT_MISSING_HEADERS = Lp(["字段", "类型", "空值", "空值占比"], ["Column", "Type", "Blank", "Blank share"]);
const REPORT_OUTLIER_HEADERS = Lp(["字段", "偏大或偏小的个数", "下界", "上界"], ["Column", "High/low values", "Lower bound", "Upper bound"]);
const REPORT_NUMERIC_HEADERS = Lp(["字段", "有效数量", "认不出", "合计", "平均值", "中位数", "最小值", "最大值"], ["Column", "Valid", "Unrecognized", "Total", "Average", "Median", "Minimum", "Maximum"]);
const REPORT_DATE_HEADERS = Lp(["字段", "有日期的格数", "最早", "最晚"], ["Column", "Cells with a date", "First", "Last"]);
const REPORT_NO_NUMBER_FIELDS = Lp("未识别到数字列，暂无可用数值统计。", "No number columns were found, so there are no number statistics.");

function buildHtmlReportTable(headers, rows, emptyMessage) {
  if (!rows.length) return `<p class="empty">${escapeHtml(emptyMessage)}</p>`;
  return `<div class="table-wrap"><table>
    <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

// <原文件名>_体检报告_<yyyymmdd>.html (English _checkup-report_), as the other files; a
// multi-sheet file adds _<表名>. Always .html; the extension parameter stays so the callers do not change.
function buildReportFileName(extension, now = new Date()) {
  return `${buildLabeledFileName([...getSourceFileNameParts("data"), { text: L("体检报告", "checkup-report"), cut: false }])}_${formatReportFileDate(now)}.html`;
}

function normalizeReportDate(value, fallback = new Date()) {
  const parsed = value instanceof Date ? new Date(value.getTime()) : value ? new Date(value) : null;
  if (parsed && !Number.isNaN(parsed.getTime())) return parsed;
  const fallbackDate = fallback instanceof Date ? new Date(fallback.getTime()) : new Date(fallback);
  return Number.isNaN(fallbackDate.getTime()) ? new Date() : fallbackDate;
}

function formatReportDateTime(value) {
  const date = normalizeReportDate(value);
  return `${date.getFullYear()}-${padReportNumber(date.getMonth() + 1)}-${padReportNumber(date.getDate())} ${padReportNumber(date.getHours())}:${padReportNumber(date.getMinutes())}:${padReportNumber(date.getSeconds())}`;
}

function formatReportFileDate(value) {
  const date = normalizeReportDate(value);
  return `${date.getFullYear()}${padReportNumber(date.getMonth() + 1)}${padReportNumber(date.getDate())}`;
}

function padReportNumber(value) {
  return String(value).padStart(2, "0");
}

// At most this many characters before the date and the extension.
const FILE_NAME_LIMIT = 80;

// File names: unsafe characters become "-", bidi
// controls go, runs of white space become one space.
function cleanFileNamePart(value) {
  return String(value)
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-")
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ");
}

// The original name and the labels joined by "_", for the problem-row and cleaned files
//. A name that fits in FILE_NAME_LIMIT is only cleaned and trimmed. A longer one is cut in the parts marked { cut: true } (the original name, the
// user's column and writing), the longest first, one character at a time; the labels (问题行,
// the category word, 整理好的表, 改动清单) are never cut.
function buildLabeledFileName(parts) {
  const whole = cleanFileNamePart(parts.map((part) => part.text).join("_")).trim();
  if (whole.length <= FILE_NAME_LIMIT) return whole || "data-report";
  const pieces = parts.map((part) => ({ cut: part.cut, chars: Array.from(cleanFileNamePart(part.text)) }));
  pieces[0].chars = Array.from(pieces[0].chars.join("").trimStart());
  pieces[pieces.length - 1].chars = Array.from(pieces[pieces.length - 1].chars.join("").trimEnd());
  const textLength = (piece) => piece.chars.join("").length;
  let length = pieces.reduce((sum, piece) => sum + textLength(piece), pieces.length - 1);
  while (length > FILE_NAME_LIMIT) {
    let longest = null;
    pieces.forEach((piece) => {
      if (piece.cut && piece.chars.length > 1 && (!longest || textLength(piece) > textLength(longest))) longest = piece;
    });
    if (!longest) break;
    length -= longest.chars.pop().length;
  }
  return pieces
    .map((piece) => (piece.cut ? piece.chars.join("").trim() : piece.chars.join("")))
    .filter(Boolean)
    .join("_");
}

// The data changed: what was exported before is said no more.
function clearExportStatuses() {
  Object.keys(EXPORT_FILES).forEach((kind) => setExportStatus(kind, ""));
}

// What became of a file, under its name in the export panel.
function setExportStatus(kind, message, tone = "") {
  const element = dom[EXPORT_FILES[kind].status];
  if (element) writeOneOffMessage(element, "inline-status", message, tone);
}
