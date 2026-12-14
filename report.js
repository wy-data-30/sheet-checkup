// 报告与导出：报告快照、HTML 报告生成、处理后 CSV 导出、问题行 CSV 导出、整理好的表和改动清单、导出门禁、文件名和下载。

// v3.2.0: [中文, English] pairs (Lp), read with Lpick(); the report, its file names and its CSV
// columns follow the language at the moment of the export.
const REPORT_CHART_TITLES = Object.freeze({
  numericDistributionChart: Lp("数值字段分布", "Distribution of number columns"),
  categoryTopChart: Lp("分类字段 Top 10", "Top 10 values of text columns"),
  dateTrendChart: Lp("日期字段趋势", "Trend of date columns"),
  v2TopGroupChart: Lp("自定义分析 Top 10 分组", "Breakdown: top 10 groups"),
  v2SelectedTrendChart: Lp("自定义分析时间趋势", "Breakdown: trend over time")
});

const REPORT_FILTER_MAX_VALUES = 10;

const REPORT_NO_FILTER_TEXT = Lp("未设置筛选，结果基于完整数据。", "No filters are set; the results use all the data.");

const REPORT_QUALITY_SCOPE_TEXT = Lp("数据质量部分始终基于原始数据，不受筛选影响。", "The data quality part always uses the original data; filters do not change it.");
// v3.4.1: the same sentence while rows are left out (the quality part counts the rows in analysis).
const REPORT_DROPPED_TYPE = Lp("已去掉", "Removed");
const REPORT_QUALITY_SCOPE_EXCLUDED_TEXT = Lp("数据质量部分按计入分析的行算，不受筛选影响。", "The data quality part uses the rows in analysis; filters do not change it.");
// v4.1.0 ① (spec 1.2): the same two with a change of the table (a report without one keeps the words above).
const REPORT_QUALITY_SCOPE_EDITED_TEXT = Lp("数据质量部分按“数据”里改过的表算，不受筛选影响。", "The data quality part uses the table as changed in Data; filters do not change it.");
const REPORT_QUALITY_SCOPE_EDITED_EXCLUDED_TEXT = Lp("数据质量部分按“数据”里改过的表、计入分析的行算，不受筛选影响。", "The data quality part uses the table as changed in Data, rows in analysis only; filters do not change it.");

const REPORT_NO_CUSTOM_ANALYSIS = Lp("当前没有可导出的自定义分组分析结果。", "There is no breakdown by group to export yet.");

// What ensureFieldConfigurationApplied() refused (app.js writes the sentence).
const DRAFT_ACTION_REPORT = Lp("导出报告", "export the report");

const REPORT_CHART_HEADING_IDS = Object.freeze({
  numericDistributionChart: "numericChartTitle",
  categoryTopChart: "categoryChartTitle",
  dateTrendChart: "dateChartTitle",
  v2TopGroupChart: "v2TopGroupTitle",
  v2SelectedTrendChart: "v2TrendTitle"
});

function canExportReport() {
  return Boolean(
    state.rows.length
      && state.fields.length
      && state.profiles.length
      && state.analysisCompletedAt
      && !hasFieldConfigDraftChanges()
  );
}

function canExportProcessedData() {
  return Boolean(state.rows.length && state.fields.length);
}

function updateExportButtons() {
  const disabled = !canExportReport();
  [dom.exportHtmlReport].filter(Boolean).forEach((button) => {
    button.disabled = disabled;
    button.setAttribute("aria-disabled", String(disabled));
  });
  const dataExportDisabled = !canExportProcessedData();
  if (dom.exportFilteredCsv) {
    dom.exportFilteredCsv.disabled = dataExportDisabled;
    dom.exportFilteredCsv.setAttribute("aria-disabled", String(dataExportDisabled));
  }
  renderDataExportSummary();
}

function renderDataExportSummary() {
  renderCleanedExportSummary();
  renderExportConfirm();
  const filteredCount = getAnalysisRows().length;
  dom.dataExportFilteredCount.textContent = formatInteger(filteredCount);
  // v3.2.0 commit 10: “共 42 行” / “42 rows”, the words written around the number.
  const words = formatExportRowCount(filteredCount);
  dom.dataExportFilteredBefore.textContent = words.before;
  dom.dataExportFilteredAfter.textContent = words.after;
  // v3.1.0: the rows left out are not in this export either.
  const excludedCount = state.rows.length ? countExcludedRows() : 0;
  const deletedCount = state.rows.length ? countDeletedRows() : 0;
  dom.dataExportExcludedNote.textContent = excludedCount || deletedCount ? formatDataExportExcludedNote(excludedCount, deletedCount) : "";
}

function exportProcessedCsv(mode) {
  if (!recheckBeforeAction()) return;
  if (!canExportProcessedData()) {
    setFilterExportStatus(() => L("请先上传并解析有效的数据文件。", "Upload and read a valid data file first."), "warning");
    return;
  }

  try {
    const rows = getProcessedExportRows(mode);
    const exportedAt = new Date();
    // v4.0.0 ⑧ (R36): no removed column.
    const content = buildCsvExportContent(rows, listCleanedFields());
    const fileName = buildDataExportFileName(mode, exportedAt);
    downloadUtf8TextFile(content, fileName, "text/csv;charset=utf-8");
    setFilterExportStatus(() => L(`已导出当前分析的 ${formatInteger(rows.length)} 行：${fileName}`, `Exported ${enCount(rows.length, "row in analysis", "rows in analysis")}: ${fileName}`), "success");
  } catch (error) {
    setFilterExportStatus(() => L(`数据导出失败：${errorText(error)}`, `The data export failed: ${errorText(error)}`), "error");
  }
}

function getProcessedExportRows(mode) {
  // v3.1.0: one data export, the rows of the current analysis (the one without repeats is gone).
  if (mode === "filtered") return getAnalysisRows();
  throw languageError(Lp("不支持的数据导出类型。", "This data export type is not supported."));
}

function buildCsvExportContent(rows, fields) {
  const sourceFields = [...fields];
  return buildCsvTableContent(sourceFields, rows.map((row) => sourceFields.map((field) => readCsvExportCell(row, field))));
}

// CSV text of a header array and rows of cell arrays: every header and cell goes
// through sanitizeCsvExportValue(), lines end with CRLF. The data export (the rows of the
// current analysis) and the problem-row export write through here.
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
// numbered "（2）", "（3）"… (English " (2)") past any field already named so; field names stay.
function buildProblemRowsCsvHeaders(fields) {
  const columns = Lpick(PROBLEM_ROWS_CSV_COLUMNS);
  const taken = new Set(fields);
  const unique = (name) => {
    let candidate = name;
    for (let suffix = 2; taken.has(candidate); suffix += 1) candidate = columns.numbered(name, suffix);
    taken.add(candidate);
    return candidate;
  };
  return [unique(columns.line), unique(columns.note), ...fields];
}

// Every item of a problem-row list (listProblemRows()), not only the page on screen:
// its file row, its note and the original value of every field ("" for a parse
// warning without an imported row).
function buildProblemRowsCsvContent(list, fields) {
  // v3.4.1: the lists hold no left-out row (they count the rows in analysis), so no note says
  // （不计入分析） any more (v3.1.0 added it). v4.1.0 ②a: the rows as the page shows them.
  const shown = getDisplayRows(state.rows);
  return buildCsvTableContent(buildProblemRowsCsvHeaders(fields), list.items.map((item) => {
    const row = item.index === null ? null : shown[item.index];
    return [item.line ?? "", item.note || "", ...fields.map((field) => readCsvExportCell(row, field))];
  }));
}

const PROBLEM_KIND_FILE_NAMES = Object.freeze({
  missing: Lp("空值", "blank"),
  conversion: Lp("认不出", "unrecognized"),
  outlier: Lp("偏大或偏小", "high-or-low"),
  duplicateRows: Lp("整行重复", "duplicate-rows"),
  idDuplicate: Lp("编号重复", "duplicate-ids"),
  placeholder: Lp("像是空值的写法", "blank-like"),
  parseWarnings: Lp("读取有疑问", "reading-issues"),
  suspectedTotal: Lp("疑似合计", "possible-totals"),
  formulaError: Lp("公式错误", "formula-errors"),
  dateStyle: Lp("日期写法", "mixed-date-formats"),
  lookAlike: Lp("写法不一样", "variants")
});

// <原文件名>_问题行_<类别>[_<字段>][_<写法>]_<yyyymmdd>.csv (English <name>_problem-rows_<kind>…);
// only the part before the date is sanitized and shortened, so the date always stays. v3.2.1: a
// multi-sheet file adds _<表名> after the original name (getSourceFileNameParts()).
function buildProblemRowsFileName(category, now = new Date()) {
  const parts = [
    ...getSourceFileNameParts("data"),
    { text: L("问题行", "problem-rows"), cut: false },
    { text: PROBLEM_KIND_FILE_NAMES[category.kind] && Lpick(PROBLEM_KIND_FILE_NAMES[category.kind]), cut: false },
    { text: category.field, cut: true },
    { text: category.key, cut: true }
  ].filter((part) => part.text !== undefined && part.text !== null && part.text !== "");
  return `${buildLabeledFileName(parts)}_${formatReportFileDate(now)}.csv`;
}

// "导出这一类": the open category, every row, as a UTF-8 CSV with BOM.
function exportProblemRows() {
  if (!recheckBeforeAction()) return;
  const view = state.problemView;
  if (!canExportProcessedData() || !view) {
    setProblemRowsExportStatus(() => L("请先打开一类问题行。", "Open a category of problem rows first."), "warning");
    return;
  }
  try {
    const content = buildProblemRowsCsvContent(view.list, listCleanedFields());
    const fileName = buildProblemRowsFileName(view.category, new Date());
    downloadUtf8TextFile(content, fileName, "text/csv;charset=utf-8");
    const count = view.list.items.length;
    setProblemRowsExportStatus(() => L(`已导出 ${formatInteger(count)} 条：${fileName}`, `Exported ${enCount(count, "row", "rows")}: ${fileName}`), "success");
  } catch (error) {
    setProblemRowsExportStatus(() => L(`导出失败：${errorText(error)}`, `The export failed: ${errorText(error)}`), "error");
  }
}

// ---- v4.0.0 ⑧: the cleaned table and the change list (spec 6.1, 6.2; D6, R8, R29, R42, R43) ----

// The text of a cell of the cleaned table: the edited table's text; a formula error cell not changed
// writes its error text, never a blank (R43).
function readCleanedCell(row, field) {
  const errors = state.sourceHasFormulaErrors ? state.sourceFormulaErrors.get(row) : null;
  if (errors && errors[field]) return String(errors[field]);
  return String(readCsvExportCell(row, field));
}

// Every export of the data leaves the removed columns out (R36); while changes wait, those of the last
// check (an export checks them first).
function listCleanedFields() {
  const dropped = getAppliedDroppedFields();
  return state.fields.filter((field) => !dropped.has(field));
}

function canExportCleanedTable() {
  return canExportProcessedData() && listCleanedFields().length > 0;
}

const isCleanedRowBlank = (row, fields) => fields.every((field) => isMissing(readCleanedCell(row, field)));

// The cleaned table (spec 6.1): the edited table without the deleted rows, the rows left out of the
// analysis and the removed columns, not filtered; a row whose every cell is blank is not written (R42).
// { fields, rows (the row objects written), cells (their texts), blankRows }.
function buildCleanedTable() {
  const fields = listCleanedFields();
  const rows = [];
  const cells = [];
  let blankRows = 0;
  getIncludedRows().forEach((row) => {
    if (isCleanedRowBlank(row, fields)) {
      blankRows += 1;
      return;
    }
    rows.push(row);
    cells.push(fields.map((field) => readCleanedCell(row, field)));
  });
  return { fields, rows, cells, blankRows };
}

// The rows the cleaned table writes and the blank ones it leaves, for the export page (once a version).
function countCleanedRows() {
  const rows = getIncludedRows();
  const cached = state.cleanedRowCount;
  if (cached && cached.rows === rows && cached.version === state.dataVersion) return cached;
  const fields = listCleanedFields();
  let blank = 0;
  if (fields.length) rows.forEach((row) => { if (isCleanedRowBlank(row, fields)) blank += 1; });
  state.cleanedRowCount = { rows, version: state.dataVersion, count: fields.length ? rows.length - blank : 0, blank: fields.length ? blank : 0 };
  return state.cleanedRowCount;
}

// The look of a number the page reads in a number column (D6), as an Excel format: the thousands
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
  // A number without % in a column read as percent at import (an Excel percent format, R8): 0%, 0.0%,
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
// _x005F_ (R29). Line breaks are \n.
function toExcelCellText(text) {
  return text.replace(/\r\n?/g, "\n").replace(/_(?=[xX][0-9A-Fa-f]{4}_)/g, "_x005F_");
}

// A formula error cell not changed is written as that error (Excel shows its text, R43; read again it is
// the same formula error); an error without a code (#SPILL!, #错误) as its text.
const EXCEL_ERROR_CODE_OF = new Map(Object.entries(EXCEL_ERROR_CODES).map(([code, text]) => [text, Number(code)]));

// One writer per column: a number cell for a text the page reads as a number in a number column
// (the number it sums, D6; more than 15 significant digits stay text, as written), a date cell for a YYYY-MM-DD from 1900-03-01 on in a date column (R8),
// otherwise null (a text cell).
function buildCleanedColumnWriters(fields) {
  return fields.map((field) => {
    const profile = getFieldProfile(field);
    const typeKey = profile ? profile.typeKey : "ignore";
    if (typeKey === "numeric") {
      const parse = getNumberParser(profile.numberStrategy);
      const keys = getConfirmedPlaceholderKeys(field);
      const percentColumn = state.numberFormatHints[field] === "percent";
      return (text) => {
        if (isMissingOrConfirmed(text, keys)) return null;
        const value = parse(text);
        if (value === null || (mayHaveManyDigits(text) && countExcelSignificantDigits(text, profile.numberStrategy) > EXCEL_SIGNIFICANT_DIGITS)) return null;
        const format = excelNumberFormatOf(text, profile.numberStrategy, percentColumn);
        return format ? { t: "n", v: value, z: format } : { t: "n", v: value };
      };
    }
    if (typeKey === "date") return (text) => (isEditDateText(text) ? { t: "n", v: excelDateSerial(text), z: "yyyy-mm-dd" } : null);
    return () => null;
  });
}

// A cell Excel cannot hold (R29): more than 32,767 characters, or half of a surrogate pair. The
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

// Over 20 MB or 2,000,000 cells: CSV is the better choice (R29); Excel can still be written. The size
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
  table.fields.forEach((field, c) => {
    sheet[encode({ r: 0, c })] = { t: "s", v: toExcelCellText(field) };
    widths[c].text(field);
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
  return buildCsvTableContent(table.fields, table.cells);
}

// <原文件名>_整理好的表_<yyyymmdd>.csv / .xlsx, <原文件名>_改动清单_<yyyymmdd>.csv (English _cleaned_,
// _changes_); a multi-sheet file adds _<表名> (contract 27).
function buildCleanedFileName(kind, now = new Date()) {
  const label = kind === "changes" ? L("改动清单", "changes") : L("整理好的表", "cleaned");
  return `${buildLabeledFileName([...getSourceFileNameParts("data"), { text: label, cut: false }])}_${formatReportFileDate(now)}.${kind === "xlsx" ? "xlsx" : "csv"}`;
}

const XLSX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// The cleaned table's file, after 下载 in the box under 下载… (or 先导出整理好的表 before another file). Excel: a
// cell it cannot hold refuses it, then 正在生成… and a frame; it is written only if the table is still the
// same. at: the time of the file name.
function exportCleanedTable(format, { at = new Date() } = {}) {
  if (!recheckBeforeAction()) return;
  if (!canExportCleanedTable()) {
    setDataExportStatus(() => (canExportProcessedData()
      ? L("每一列都去掉了，没有可以导出的列。", "Every column was removed; there is no column to export.")
      : L("请先上传并解析有效的数据文件。", "Upload and read a valid data file first.")), "warning");
    return;
  }
  const table = buildCleanedTable();
  const count = table.cells.length;
  if (format === "csv") {
    try {
      const fileName = buildCleanedFileName("csv", at);
      downloadUtf8TextFile(buildCleanedCsvContent(table), fileName, "text/csv;charset=utf-8");
      recordCleanedExport();
      setDataExportStatus(() => formatCleanedExported(count, fileName), "success");
    } catch (error) {
      setDataExportStatus(() => L(`导出失败：${errorText(error)}`, `The export failed: ${errorText(error)}`), "error");
    }
    return;
  }
  const problem = findCleanedXlsxProblem(table);
  if (problem) {
    setDataExportStatus(() => formatCleanedXlsxProblem(problem), "warning");
    return;
  }
  const key = { base: state.baseRows, rows: getIncludedRows(), version: state.dataVersion, profiles: state.profiles };
  const slow = estimateCleanedXlsxBytes(table, CLEANED_XLSX_SLOW_BYTES) > CLEANED_XLSX_SLOW_BYTES;
  setDataExportStatus(() => (slow ? L("正在生成…大表要几秒。", "Creating the file… A large table takes a few seconds.") : L("正在生成…", "Creating the file…")), "loading");
  dom.exportCleaned.disabled = true;
  window.requestAnimationFrame(() => setTimeout(() => {
    const same = state.baseRows === key.base && getIncludedRows() === key.rows && state.dataVersion === key.version && state.profiles === key.profiles;
    if (!same) {
      setDataExportStatus("");
      updateExportButtons();
      restoreExportFocus();
      return;
    }
    try {
      const fileName = buildCleanedFileName("xlsx", at);
      downloadBinaryFile(writeCleanedXlsx(table), fileName, XLSX_MIME_TYPE);
      recordCleanedExport();
      setDataExportStatus(() => formatCleanedExported(count, fileName), "success");
    } catch (error) {
      setDataExportStatus(() => L(`导出失败：${errorText(error)}`, `The export failed: ${errorText(error)}`), "error");
    } finally {
      updateExportButtons();
      restoreExportFocus();
    }
  }, 0));
}

// 下载… was disabled while the Excel file was made, and the browser took the focus from it.
function restoreExportFocus() {
  if (document.body.dataset.module !== "exportSection") return;
  if (!document.activeElement || document.activeElement === document.body) dom.exportCleaned.focus?.({ preventScroll: true });
}

const EDIT_CHANGE_HEADERS = Lp(Object.freeze(["文件行号", "字段", "原值", "改后", "怎么改的"]), Object.freeze(["File row", "Column", "Original", "Changed to", "Change"]));

// The change list (spec 6.2): each changed cell, deleted row, row left out of the analysis and
// removed column, by file row then column (a row's own lines first), the removed columns last. A
// blank original or a cell changed to blank is “（空值）”, a formula error's “#N/A（公式错误）”; a row
// without a file row is “—”. v4.1.0 ⑨ (spec 5): 怎么改的 of a cell or a deleted row says where its last change
// comes from: 改了这一格（粘贴）, 删除这一行（一起改）; a column is always removed by hand, and a row left out is no step.
// Lines of cells: [file row, field, original, changed to, how].
function listEditChanges() {
  const sources = findEditSources();
  const how = (text, source) => L(`${text}（${Lpick(EDIT_SOURCE_NAMES[source])}）`, `${text} (${Lpick(EDIT_SOURCE_NAMES[source])})`);
  const column = new Map(state.fields.map((field, position) => [field, position]));
  const lineOf = (index) => getSourceRowNumber(state.baseRows[index]) ?? "—";
  const entries = [];
  state.deletedRows.forEach((index) => entries.push([index, -2, [lineOf(index), "", "", "", how(L("删除这一行", "Row deleted"), sources.rows.get(index) || "typed")]]));
  const left = state.exclusionSourceRows === state.rows ? state.excludedRows : { suspectedTotal: [], duplicateRows: [] };
  [["suspectedTotal", L("不计入分析（疑似合计）", "Excluded from analysis (possible total)")], ["duplicateRows", L("不计入分析（整行重复）", "Excluded from analysis (duplicate row)")]].forEach(([kind, words]) => {
    left[kind].forEach((index) => { if (!state.deletedRows.has(index)) entries.push([index, -1, [lineOf(index), "", "", "", words]]); });
  });
  state.cellEdits.forEach((edits, index) => Object.keys(edits).forEach((field) => {
    const source = sources.cells.get(index)?.get(field) || "typed";
    const { text, formulaError } = describeDataCellOriginal(index, field);
    const original = formulaError ? L(`${text}（公式错误）`, `${text} (formula error)`) : text || L("（空值）", "(Blank)");
    entries.push([index, column.get(field), [lineOf(index), field, original, edits[field] || L("（空值）", "(Blank)"), how(L("改了这一格", "Cell changed"), source)]]);
  }));
  state.fields.forEach((field, position) => {
    if (state.droppedFields.has(field)) entries.push([Infinity, position, ["—", field, "", "", L("去掉这一列", "Column removed")]]);
  });
  entries.sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1));
  return entries.map((entry) => entry[2]);
}

// The source of the last step in effect on each changed cell and deleted row, those changed by hand aside:
// { cells: Map(index → Map(field → source)), rows: Map(index → source) }.
function findEditSources() {
  const cells = new Map();
  const rows = new Map();
  state.editSteps.slice(0, state.editPosition).forEach(({ kind, source, cells: changed, rows: touched }) => {
    const typed = source === "typed";
    if (kind === "cells") {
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

// How many lines the change list has, for the export page.
function countEditChanges() {
  if (!state.rows.length) return 0;
  const left = state.exclusionSourceRows === state.rows ? state.excludedRows : { suspectedTotal: [], duplicateRows: [] };
  const notDeleted = (index) => !state.deletedRows.has(index);
  return countTableChanges() + left.suspectedTotal.filter(notDeleted).length + left.duplicateRows.filter(notDeleted).length;
}

function buildEditChangesCsvContent() {
  return buildCsvTableContent([...Lpick(EDIT_CHANGE_HEADERS)], listEditChanges());
}

// The change list's file: after 下载 on the export page, and 导出改动清单 under the list of the changes.
function exportEditChanges({ at = new Date() } = {}) {
  if (!recheckBeforeAction()) return;
  const count = countEditChanges();
  if (!count) {
    setDataExportStatus(() => L("还没有改动，没有可以导出的改动清单。", "There are no changes yet, so there is no change list to export."), "warning");
    return;
  }
  try {
    const fileName = buildCleanedFileName("changes", at);
    downloadUtf8TextFile(buildEditChangesCsvContent(), fileName, "text/csv;charset=utf-8");
    setDataExportStatus(() => L(`已导出改动清单 ${formatInteger(count)} 条：${fileName}`, `Exported the change list, ${enCount(count, "line", "lines")}: ${fileName}`), "success");
  } catch (error) {
    setDataExportStatus(() => L(`导出失败：${errorText(error)}`, `The export failed: ${errorText(error)}`), "error");
  }
}

// 导出整理好的表 on the 数据 module's bar: the export module, at the cleaned table's options.
function openCleanedExport() {
  showModule("exportSection");
  if (document.body.dataset.module === "exportSection") dom.cleanedExportTitle.focus({ preventScroll: false });
}

// The three files of the export page (v4.1.0 ⑧, spec 1.4): what each holds, its name today, its 下载….
function renderCleanedExportSummary() {
  const enabled = canExportCleanedTable();
  const counted = enabled ? countCleanedRows() : { count: 0, blank: 0 };
  const now = new Date();
  dom.cleanedExportCount.textContent = formatInteger(counted.count);
  dom.cleanedExportAfter.textContent = formatExportTableAfter(counted.count, enabled ? listCleanedFields().length : 0);
  let cells = 0;
  state.cellEdits.forEach((edits) => { cells += Object.keys(edits).length; });
  dom.cleanedExportNote.textContent = state.rows.length
    ? formatCleanedExportNote({ cells, dropped: getAppliedDroppedFields().size, deleted: getAppliedDeletedRows().size, excluded: countExcludedRows(), blank: counted.blank })
    : "";
  dom.exportFormatCsv.checked = state.exportFormat === "csv";
  dom.exportFormatXlsx.checked = state.exportFormat !== "csv";
  dom.cleanedExportFormatNote.textContent = formatCleanedFormatNote(state.exportFormat);
  const changes = countEditChanges();
  dom.changesExportCount.textContent = formatInteger(changes);
  dom.changesExportAfter.textContent = formatExportLinesAfter(changes);
  [["cleaned", dom.cleanedExportFile], ["changes", dom.changesExportFile], ["report", dom.reportExportFile]].forEach(([kind, element]) => {
    element.textContent = state.rows.length ? buildExportFileName(kind, now) : "";
  });
  [[dom.exportCleaned, enabled], [dom.dataExportCleaned, enabled], [dom.exportEditChanges, changes > 0]].forEach(([button, on]) => {
    button.disabled = !on;
    button.setAttribute("aria-disabled", String(!on));
  });
}

// ---- v4.1.0 ⑧: the box under 下载… on the export page (spec 1.4, V7) ----
// One box for the three files: its name, format and size; 下载 (the focus is on it: Enter) and 取消 (Esc).
// state.exportConfirm: { kind, at (the time of the file name), large, base, rows, version, profiles }.

const EXPORT_MANY_LINES_FROM = 200000;

function setExportFormat(format) {
  closeExportConfirm({ focus: false });
  state.exportFormat = format === "csv" ? "csv" : "xlsx";
  renderCleanedExportSummary();
}

function getExportFileButton(kind) {
  return { cleaned: dom.exportCleaned, changes: dom.exportEditChanges, report: dom.exportHtmlReport }[kind];
}

function canExportFile(kind) {
  if (kind === "report") return canExportReport();
  return kind === "changes" ? countEditChanges() > 0 : canExportCleanedTable();
}

function buildExportFileName(kind, at) {
  if (kind === "report") return buildReportFileName("html", at);
  return buildCleanedFileName(kind === "changes" ? "changes" : state.exportFormat, at);
}

function downloadExportFile(kind, at) {
  if (kind === "report") exportHtmlReport({ at });
  else if (kind === "changes") exportEditChanges({ at });
  else exportCleanedTable(state.exportFormat, { at });
}

// 下载…: the box opens, or closes when it is open for this file. A file that cannot be made says why, as
// its download does.
function openExportConfirm(kind) {
  if (!recheckBeforeAction()) return false;
  if (state.exportConfirm && state.exportConfirm.kind === kind) {
    closeExportConfirm();
    return false;
  }
  closeExportConfirm({ focus: false });
  const at = new Date();
  if (!canExportFile(kind)) {
    downloadExportFile(kind, at);
    return false;
  }
  const large = kind === "cleaned" && state.exportFormat !== "csv" && isCleanedXlsxLarge(buildCleanedTable());
  state.exportConfirm = { kind, at, large, key: exportConfirmKey() };
  renderExportConfirm();
  dom.exportConfirm.classList.remove("hidden");
  getExportFileButton(kind).setAttribute("aria-expanded", "true");
  placeExportConfirm();
  dom.exportConfirmDownload.focus?.({ preventScroll: true });
  dom.exportConfirm.scrollIntoView?.({ block: "nearest" });
  return true;
}

// What the box was opened about: the file, its rows, its changes and the columns' types.
function exportConfirmKey() {
  return [state.baseRows, getIncludedRows(), state.dataVersion, state.profiles];
}

// Writes the open box (again in another language); a table that changed under it closes it.
function renderExportConfirm() {
  const open = state.exportConfirm;
  if (!open) {
    if (!dom.exportConfirm.classList.contains("hidden")) closeExportConfirm({ focus: false });
    return;
  }
  const same = exportConfirmKey().every((part, index) => part === open.key[index]);
  if (!same || !canExportFile(open.kind)) {
    closeExportConfirm({ focus: false });
    return;
  }
  const lines = open.kind === "changes" ? countEditChanges() : 0;
  dom.exportConfirmFile.textContent = buildExportFileName(open.kind, open.at);
  dom.exportConfirmNote.textContent = formatExportConfirmNote({ kind: open.kind, format: state.exportFormat, rows: countCleanedRows().count, columns: listCleanedFields().length, lines });
  dom.exportConfirmWarning.textContent = lines > EXPORT_MANY_LINES_FROM ? Lpick(EXPORT_MANY_LINES) : open.large ? Lpick(EXPORT_LARGE_XLSX) : "";
}

// Right under its 下载…, its right edge under the button's. Under the last file the page gets the room the box needs.
function placeExportConfirm() {
  const open = state.exportConfirm;
  const box = dom.exportConfirm;
  if (!open || !box.style || !dom.exportFiles.getBoundingClientRect) return;
  dom.exportFiles.style.marginBottom = "";
  const button = getExportFileButton(open.kind).getBoundingClientRect();
  const files = dom.exportFiles.getBoundingClientRect();
  box.style.top = `${button.bottom - files.top + 6}px`;
  box.style.right = `${Math.max(0, files.right - button.right)}px`;
  const below = box.getBoundingClientRect().bottom - files.bottom;
  if (below > 0) dom.exportFiles.style.marginBottom = `${Math.ceil(below) + 16}px`;
}

// focus: the focus goes back to 下载….
function closeExportConfirm({ focus = true } = {}) {
  const open = state.exportConfirm;
  state.exportConfirm = null;
  dom.exportConfirm.classList.add("hidden");
  [dom.exportConfirmFile, dom.exportConfirmNote, dom.exportConfirmWarning].forEach((element) => { element.textContent = ""; });
  if (dom.exportFiles.style) dom.exportFiles.style.marginBottom = "";
  [dom.exportCleaned, dom.exportEditChanges, dom.exportHtmlReport].forEach((button) => button.setAttribute("aria-expanded", "false"));
  if (focus && open) getExportFileButton(open.kind).focus?.({ preventScroll: true });
}

// 下载: the box closes, the file it named is made.
function confirmExport() {
  const open = state.exportConfirm;
  if (!open) return false;
  closeExportConfirm();
  downloadExportFile(open.kind, open.at);
  return true;
}

// Esc is 取消, also from the button the box is under.
function handleExportConfirmKeydown(event) {
  if (!state.exportConfirm || event.key !== "Escape") return false;
  event.preventDefault();
  closeExportConfirm();
  return true;
}

// The focus moved on (Tab): the box closes. A press on its text moves the focus nowhere.
function handleExportConfirmFocusOut(event) {
  const to = event.relatedTarget;
  if (!state.exportConfirm || !to || to.closest?.("#exportConfirm") || to === getExportFileButton(state.exportConfirm.kind)) return;
  closeExportConfirm({ focus: false });
}

// A press anywhere but the box and its 下载… closes it.
function handleExportConfirmOutside(event) {
  if (!state.exportConfirm || event.target.closest?.("#exportConfirm") || event.target === getExportFileButton(state.exportConfirm.kind)) return;
  closeExportConfirm({ focus: false });
}

function sanitizeCsvExportValue(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return value;
  const text = String(value);
  const candidate = text.replace(/^[ \t\r]+/, "");
  const startsWithControl = /^[\t\r]/.test(text);
  const startsWithFormulaToken = /^[=+\-@]/.test(candidate);
  if (!startsWithControl && !startsWithFormulaToken) return value;
  if (/^[+\-]/.test(candidate) && toNumber(candidate) !== null) return value;
  return `'${text}`;
}

function exportHtmlReport({ at = new Date() } = {}) {
  exportAnalysisReport(at);
}

// v3.2.0: one report, HTML (the Markdown report is gone). at: the time of the file name (v4.1.0 ⑧).
function exportAnalysisReport(at) {
  if (!recheckBeforeAction()) return;
  if (!canExportReport()) {
    if (state.rows.length && hasFieldConfigDraftChanges()) {
      ensureFieldConfigurationApplied(DRAFT_ACTION_REPORT);
      setReportExportStatus(() => L("字段配置有未应用的修改，请先应用配置后再导出。", "Column settings have changes that are not applied; apply them before exporting."), "warning");
    } else {
      setStatus(() => L("请先完成数据分析，再导出报告。", "Finish the analysis before exporting the report."), "warning");
      setReportExportStatus(() => L("请先完成数据分析，再导出报告。", "Finish the analysis before exporting the report."), "warning");
    }
    updateExportButtons();
    return;
  }

  const buttons = [dom.exportHtmlReport].filter(Boolean);
  const labels = buttons.map((button) => button.textContent);
  buttons.forEach((button) => {
    button.disabled = true;
  });
  if (dom.exportHtmlReport) dom.exportHtmlReport.textContent = L("正在导出...", "Exporting...");
  setReportExportStatus(() => L("正在生成报告...", "Creating the report..."), "loading");

  try {
    const exportedAt = new Date();
    // v3.5.1: charts still waiting for the charts module are drawn, so the report has their images.
    drawStaleCharts();
    const reportData = buildReportData(exportedAt);
    const content = buildHtmlReport(reportData, captureCurrentChartImages());
    const fileName = buildReportFileName("html", at);
    downloadUtf8TextFile(content, fileName, "text/html;charset=utf-8");
    setStatus(() => L(`报告已生成：${fileName}`, `The report is ready: ${fileName}`), "success");
    setReportExportStatus(() => L(`报告已生成：${fileName}`, `The report is ready: ${fileName}`), "success");
  } catch (error) {
    setStatus(() => L(`报告导出失败：${errorText(error)}`, `The report export failed: ${errorText(error)}`), "error");
    setReportExportStatus(() => L(`报告导出失败：${errorText(error)}`, `The report export failed: ${errorText(error)}`), "error");
  } finally {
    buttons.forEach((button, index) => {
      button.textContent = labels[index];
    });
    updateExportButtons();
  }
}

// v4.0.0 ⑧: the bytes of an xlsx, as they are (no BOM).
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

function captureCurrentChartImages() {
  const knownIds = Object.keys(REPORT_CHART_TITLES);
  const chartIds = [
    ...knownIds,
    ...Object.keys(state.charts).filter((id) => !knownIds.includes(id))
  ];

  return chartIds.flatMap((id) => {
    const chart = state.charts[id];
    if (!chart) return [];
    const canvas = chart.canvas || document.getElementById(id);
    if (!canvas) return [];
    if (typeof canvas.closest === "function" && canvas.closest(".hidden")) return [];

    try {
      if (typeof chart.stop === "function") chart.stop();
      if (typeof chart.update === "function") chart.update("none");
      const dataUrl = typeof chart.toBase64Image === "function"
        ? chart.toBase64Image()
        : canvas.toDataURL("image/png");
      if (!isSafeChartDataUrl(dataUrl)) return [];
      return [{
        id,
        title: document.getElementById(REPORT_CHART_HEADING_IDS[id])?.textContent?.trim()
          || (REPORT_CHART_TITLES[id] && Lpick(REPORT_CHART_TITLES[id]))
          || chart.data?.datasets?.[0]?.label
          || L("分析图表", "Chart"),
        dataUrl
      }];
    } catch {
      return [];
    }
  });
}

function isSafeChartDataUrl(value) {
  return /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(String(value || ""));
}

function buildReportData(now = new Date()) {
  const exportedAt = normalizeReportDate(now, new Date());
  const analysisAt = normalizeReportDate(state.analysisCompletedAt, exportedAt);
  const analysisRows = getAnalysisRows();
  const qualityNumericStats = getQualityNumericStats();
  const activeProfiles = getActiveProfiles();
  // v3.4.1: types from the whole file, counts and examples from the rows in analysis (the quality layer).
  const fieldTypes = getQualityProfiles().map((profile) => ({
    field: profile.field,
    // The names in the language of the export (in Chinese the same as profile.inferredType / type).
    inferredType: fieldTypeLabel(profile.inferredTypeKey),
    // ⑨ (spec 3.3, 7): a column removed in the 数据 module is 已去掉.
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
    mean: formatFieldNumber(stat.field, stat.mean),
    median: formatFieldNumber(stat.field, stat.median),
    min: formatFieldNumber(stat.field, stat.min),
    max: formatFieldNumber(stat.field, stat.max),
    standardDeviation: formatFieldNumber(stat.field, stat.std),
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

  // ⑨ (spec 7): the changes made in the 数据 module and the deleted rows, only when there are some (a
  // report without changes is the one of v3.5.1, byte for byte).
  const changes = describeCheckedTableChanges();
  const deletedRows = countDeletedRows();
  const scopeRows = listQualityScopeRows();
  return {
    version: "v4.0.0",
    ...(changes.count ? { edits: changes } : {}),
    fileName: getReportSourceFileName(),
    sheetName: state.sourceSheetName || "",
    sourceType: state.sourceType || (state.sourceSheetName ? "excel" : "csv"),
    headerDetection: state.headerDetection
      ? {
        headerRowNumber: state.headerDetection.headerRowNumber,
        skippedRows: state.headerDetection.skippedRows.map((row) => ({ ...row }))
      }
      : null,
    analysisTime: formatReportDateTime(analysisAt),
    analysisTimeIso: analysisAt.toISOString(),
    exportTime: formatReportDateTime(exportedAt),
    dataScale: {
      rows: analysisRows.length,
      originalRows: state.rows.length,
      filteredOutRows: Math.max(0, getIncludedRows().length - analysisRows.length),
      excludedRows: countExcludedRows(),
      ...(deletedRows ? { deletedRows } : {}),
      fields: state.fields.length,
      activeFields: activeProfiles.length,
      numericFields: getProfilesByType("numeric").length,
      categoryFields: getProfilesByType("category").length,
      dateFields: getProfilesByType("date").length,
      idFields: getProfilesByType("id").length,
      ignoredFields: getProfilesByType("ignore").length
    },
    filters: buildReportFilters(),
    exclusions: buildReportExclusions(),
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
      numberConversions: buildNumberConversionSummary(getQualityProfiles()),
      numericLooking: qualityOf("numericLooking").map((item) => ({ ...item, samples: [...item.samples] })),
      suspectedTotals: state.suspectedTotals.map((item) => ({ ...item, matches: item.matches.map((match) => ({ ...match, fields: [...match.fields] })) })),
      suspectedTotalsExcluded: state.exclusionSourceRows === state.rows ? state.excludedRows.suspectedTotal.length : 0,
      suspectedTotalExtras: getSuspectedTotalExtras(),
      excludedScope: scopeRows.excludedCount || scopeRows.deletedCount
        ? {
          totalRows: state.rows.length,
          excludedRows: scopeRows.excludedCount,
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
    categoryStats,
    dateTrends: buildReportDateTrends(),
    customAnalysis: buildReportCustomAnalysis(),
    insights: [state.chartInsights.category, state.chartInsights.trend].filter(Boolean)
  };
}

// v3.1.0: the rows left out of the analysis, by kind: how many and the file rows of the first
// REPORT_EXCLUSION_LINE_LIMIT (null when one of them has no file row). null when none.
function buildReportExclusions() {
  if (!countExcludedRows()) return null;
  const describe = (indexes) => {
    const lines = indexes.slice(0, REPORT_EXCLUSION_LINE_LIMIT).map((index) => getSourceRowNumber(state.rows[index]));
    return { count: indexes.length, lines: lines.some((line) => line === null) ? null : lines };
  };
  // Rows of both kinds, in row order; null when there are none.
  const totals = new Set(state.excludedRows.suspectedTotal);
  const overlap = state.excludedRows.duplicateRows.filter((index) => totals.has(index));
  return {
    suspectedTotal: describe(state.excludedRows.suspectedTotal),
    duplicateRows: describe(state.excludedRows.duplicateRows),
    overlap: overlap.length ? describe(overlap) : null
  };
}

// Confirmed keys, and pending keys with the effect text of the quality page.
function buildReportPlaceholders() {
  const entries = qualityOf("placeholders");
  return {
    confirmed: entries.filter((entry) => entry.confirmed).map((entry) => ({
      field: entry.field,
      key: entry.key,
      rawValues: [...entry.rawValues],
      count: entry.count,
      fieldIgnored: entry.fieldIgnored
    })),
    pending: entries.filter((entry) => !entry.confirmed).map((entry) => {
      const profile = getQualityProfile(entry.field);
      const preview = previewPlaceholderConfirmation(entry.field, [entry.key]);
      return {
        field: entry.field,
        key: entry.key,
        tier: entry.tier,
        rawValues: [...entry.rawValues],
        count: entry.count,
        rowNumbers: [...entry.rowNumbers],
        effect: L(`按空值处理后，${formatPlaceholderChange(entry.field, profile.missingCount, profile.typeKey, preview)}`, `If treated as blank: ${formatPlaceholderChange(entry.field, profile.missingCount, profile.typeKey, preview)}`)
      };
    })
  };
}

// Describes the applied filters (state.filters only changes on "应用筛选",
// never on drafts) in the fixed order category, numeric, date.
function buildReportFilters(filters = state.filters) {
  const items = [];
  if (filters?.category) {
    const { field, values } = filters.category;
    const options = getCategoryFilterOptions(field);
    const keptKeys = new Set(values);
    // Kept labels follow the filter panel order (display labels, zh-CN sort).
    const keptOptions = options.filter((option) => keptKeys.has(option.value));
    const kept = keptOptions.map((option) => option.label);
    const keptValues = kept.slice(0, REPORT_FILTER_MAX_VALUES);
    // English lists the values after a colon, each in curly quotes; the blank one is its label (Blank).
    const quotedValues = () => keptOptions.slice(0, REPORT_FILTER_MAX_VALUES).map((option) => (option.value === "" ? option.label : `“${option.label}”`)).join(", ");
    const more = kept.length > keptValues.length ? L(`……等 ${formatInteger(kept.length)} 个`, `, … ${formatInteger(kept.length)} in all`) : "";
    items.push({
      type: "category",
      field,
      keptCount: kept.length,
      totalCount: options.length,
      keptValues,
      description: L(
        `${field}：保留 ${formatInteger(kept.length)} / 共 ${formatInteger(options.length)} 个类别${kept.length ? `（${keptValues.join("、")}${more}）` : ""}`,
        `${field}: keeps ${formatInteger(kept.length)} of ${enCount(options.length, "value", "values")}${kept.length ? `: ${quotedValues()}${more}` : ""}`
      )
    });
  }
  if (filters?.numeric) {
    const { field, min, max } = filters.numeric;
    items.push({
      type: "numeric",
      field,
      min,
      max,
      description: L(`${field}：${formatFieldNumber(field, min)} 至 ${formatFieldNumber(field, max)}`, `${field}: ${formatFieldNumber(field, min)} to ${formatFieldNumber(field, max)}`)
    });
  }
  if (filters?.date) {
    const { field, start, end } = filters.date;
    items.push({ type: "date", field, start, end, description: L(`${field}：${start} 至 ${end}`, `${field}: ${start} to ${end}`) });
  }
  return items;
}

// v3.2.0 (R10): #sourceName holds the display name alone since v3.0.0 (“name · sheet”), so the
// old “已载入 · ” prefix is gone from the fallback.
function getReportSourceFileName() {
  if (state.sourceFileName) return state.sourceFileName;
  const sourceTitle = dom.sourceName?.title || dom.sourceName?.textContent || "";
  return sourceTitle.split(" · ")[0] || "data-report";
}

// v3.2.1 (R2): an Excel file with more than one worksheet (its bytes are kept for 换一个工作表).
function isMultiSheetSource() {
  return Boolean(state.keptExcel && state.sourceSheetName);
}

// v3.2.1 (R2b): the worksheet in the export names of such a file, trimmed; "" when that leaves
// nothing (the names are then those of a single-sheet file).
function getSheetFileNamePart() {
  return isMultiSheetSource() ? state.sourceSheetName.trim() : "";
}

// v3.2.1: how every export name begins: the original name without its extension, then the
// worksheet (see above); buildLabeledFileName() may cut both, the longest first.
function getSourceFileNameParts(fallback) {
  const originalName = getReportSourceFileName().split(/[\\/]/).pop() || fallback;
  const stem = originalName.replace(/\.(?:csv|xlsx|xls)$/i, "") || fallback;
  const sheet = getSheetFileNamePart();
  return sheet ? [{ text: stem, cut: true }, { text: sheet, cut: true }] : [{ text: stem, cut: true }];
}

// Every date field uses the trend chart's current metric / aggregate selection.
function buildReportDateTrends() {
  const { metricField, aggregate } = getDateChartSelection();
  return getProfilesByType("date").map((profile) => {
    const trend = buildDateChartTrend(profile.field, metricField, aggregate);
    if (!trend.labels.length) {
      return {
        field: profile.field,
        metricField,
        pointCount: 0,
        labels: [],
        values: [],
        start: "",
        end: "",
        summary: L(`日期字段「${profile.field}」里没有认得出的日期。`, `The date column “${profile.field}” has no recognized dates.`)
      };
    }

    const firstValue = trend.values[0];
    const lastValue = trend.values[trend.values.length - 1];
    const valueLabel = metricField
      ? L(`${formatFieldLabel(metricField)}${getDateChartAggregateLabel(aggregate)}`, `the ${getDateChartAggregateLabel(aggregate)} of ${formatFieldLabel(metricField)}`)
      : L("记录数", "the record count");
    const firstDisplay = metricField
      ? formatFieldNumber(metricField, firstValue)
      : formatInteger(firstValue);
    const lastDisplay = metricField
      ? formatFieldNumber(metricField, lastValue)
      : formatInteger(lastValue);
    const direction = formatReportTrendDirection(trend.values.length, firstValue, lastValue);

    return {
      field: profile.field,
      metricField,
      pointCount: trend.labels.length,
      labels: [...trend.labels],
      values: [...trend.values],
      start: trend.labels[0],
      end: trend.labels[trend.labels.length - 1],
      summary: L(
        `日期字段「${profile.field}」包含 ${formatInteger(trend.labels.length)} 个时间点；${valueLabel}从 ${trend.labels[0]} 的 ${firstDisplay} 变为 ${trend.labels[trend.labels.length - 1]} 的 ${lastDisplay}，${direction}。`,
        `The date column “${profile.field}” has ${enCount(trend.labels.length, "point in time", "points in time")}; ${valueLabel} goes from ${firstDisplay} in ${trend.labels[0]} to ${lastDisplay} in ${trend.labels[trend.labels.length - 1]}${direction}`
      )
    };
  });
}

// The direction at the end of a trend sentence: Chinese "整体上升" (the sentence adds "。"),
// English with its own punctuation (", rising overall." or " (only one point in time).").
function formatReportTrendDirection(pointCount, first, last) {
  if (pointCount < 2) return L("仅有一个时间点", " (only one point in time).");
  if (last > first) return L("整体上升", ", rising overall.");
  if (last < first) return L("整体下降", ", falling overall.");
  return L("整体持平", ", about the same overall.");
}

function buildReportCustomAnalysis() {
  const current = state.customAnalysis;

  if (!current || !Array.isArray(current.grouped) || !current.grouped.length) {
    return {
      completed: false,
      message: Lpick(REPORT_NO_CUSTOM_ANALYSIS)
    };
  }

  const rows = current.grouped.map((item) => ({
    group: displayGroupName(item.name),
    count: item.count,
    sum: formatFieldNumber(current.metricField, item.sum),
    average: formatFieldNumber(current.metricField, item.avg),
    median: formatFieldNumber(current.metricField, item.median),
    minimum: formatFieldNumber(current.metricField, item.min),
    maximum: formatFieldNumber(current.metricField, item.max)
  }));
  const aggregateMethod = current.aggregateMethod || "sum";
  const trendSummary = current.dateField
    ? summarizeCustomTrend(current.dateField, current.metricField, current.trend, aggregateMethod)
    : "";

  return {
    completed: true,
    metricField: current.metricField,
    groupField: current.groupField,
    aggregateMethod,
    aggregateLabel: getAggregateMethodLabel(aggregateMethod),
    dateField: current.dateField || "",
    metricInvalidCount: current.metricInvalidCount ?? countInvalidNumericValues(current.metricField, getAnalysisRows()),
    rows,
    trendSummary
  };
}

function summarizeCustomTrend(dateField, metricField, trend, aggregateMethod = "sum") {
  if (!trend?.labels?.length) {
    return L(`日期字段「${dateField}」没有足够的有效记录生成自定义趋势。`, `The date column “${dateField}” does not have enough valid records for a trend.`);
  }
  const first = trend.values[0];
  const last = trend.values[trend.values.length - 1];
  if (!Number.isFinite(first) || !Number.isFinite(last)) {
    return L(`按「${dateField}」观察时，「${metricField}」的聚合结果超出浏览器可表示的有限数值范围，无法可靠判断趋势。`, `By “${dateField}”, the aggregated “${metricField}” is beyond the numbers the browser can represent, so the trend cannot be judged reliably.`);
  }
  const direction = formatReportTrendDirection(trend.values.length, first, last);
  return L(
    `按「${dateField}」观察，「${metricField}」${getAggregateMethodLabel(aggregateMethod)}从 ${trend.labels[0]} 的 ${formatFieldNumber(metricField, first)} 变为 ${trend.labels[trend.labels.length - 1]} 的 ${formatFieldNumber(metricField, last)}，${direction}。`,
    `By “${dateField}”, the ${getAggregateMethodLabel(aggregateMethod)} of “${metricField}” goes from ${formatFieldNumber(metricField, first)} in ${trend.labels[0]} to ${formatFieldNumber(metricField, last)} in ${trend.labels[trend.labels.length - 1]}${direction}`
  );
}

function normalizeReportSnapshot(reportData = {}) {
  const quality = reportData.quality || {};
  const dataScale = reportData.dataScale || {};
  return {
    ...reportData,
    version: reportData.version || "v4.0.0",
    fileName: reportData.fileName || "data-report",
    sheetName: reportData.sheetName || "",
    // Snapshots from before v2.2.0 have no header detection.
    headerDetection: reportData.headerDetection || null,
    analysisTime: reportData.analysisTime || "—",
    exportTime: reportData.exportTime || "—",
    dataScale: {
      rows: 0,
      originalRows: dataScale.rows ?? 0,
      filteredOutRows: 0,
      // Snapshots from before v3.1.0 leave no rows out.
      excludedRows: 0,
      fields: 0,
      activeFields: 0,
      numericFields: 0,
      categoryFields: 0,
      dateFields: 0,
      idFields: 0,
      ignoredFields: 0,
      ...dataScale
    },
    filters: Array.isArray(reportData.filters) ? reportData.filters : [],
    // Snapshots of v3.1.0 before the fix have no overlap: null leaves the 共 N 行 part out.
    exclusions: reportData.exclusions ? { ...reportData.exclusions, overlap: reportData.exclusions.overlap || null } : null,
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
      // Snapshots from before v2.5.0 have no number units.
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
      // Snapshots from before v2.3.0 have no ID duplicate check: null leaves it out.
      idDuplicates: Array.isArray(quality.idDuplicates) ? quality.idDuplicates : null,
      // Snapshots from before v2.4.0 have no placeholder check: null leaves it out.
      placeholders: Array.isArray(quality.placeholders?.confirmed) && Array.isArray(quality.placeholders?.pending)
        ? quality.placeholders
        : null,
      // Snapshots from before v2.5.0 have no number sections: null leaves them out.
      numberConversions: Array.isArray(quality.numberConversions) ? quality.numberConversions : null,
      numericLooking: Array.isArray(quality.numericLooking) ? quality.numericLooking : null,
      // Snapshots from before v2.8.0 have neither check: null leaves them out.
      suspectedTotals: Array.isArray(quality.suspectedTotals) ? quality.suspectedTotals : null,
      formulaErrors: Array.isArray(quality.formulaErrors) ? quality.formulaErrors : null,
      // Snapshots from before v3.1.0: nothing left out, no sentences under the totals.
      suspectedTotalsExcluded: quality.suspectedTotalsExcluded ?? 0,
      suspectedTotalExtras: quality.suspectedTotalExtras || null,
      excludedScope: quality.excludedScope || null,
      // Snapshots from before v2.9.0 have none of the three: null leaves them out.
      dateStyles: Array.isArray(quality.dateStyles) ? quality.dateStyles : null,
      constantFields: Array.isArray(quality.constantFields) ? quality.constantFields : null,
      lookAlikes: Array.isArray(quality.lookAlikes) ? quality.lookAlikes : null
    },
    numericStats: (Array.isArray(reportData.numericStats) ? reportData.numericStats : []).map((item) => ({
      ...item,
      invalidCount: item.invalidCount ?? 0
    })),
    categoryStats: Array.isArray(reportData.categoryStats) ? reportData.categoryStats : [],
    dateTrends: Array.isArray(reportData.dateTrends) ? reportData.dateTrends : [],
    customAnalysis: reportData.customAnalysis
      ? {
        ...reportData.customAnalysis,
        ...(reportData.customAnalysis.completed ? { metricInvalidCount: reportData.customAnalysis.metricInvalidCount ?? 0 } : {})
      }
      : {
        completed: false,
        message: Lpick(REPORT_NO_CUSTOM_ANALYSIS)
      },
    insights: Array.isArray(reportData.insights) ? reportData.insights : []
  };
}

const REPORT_ID_DUPLICATE_HEADERS = Lp(["字段", "重复值", "出现次数", "文件行号", "说明"], ["Column", "Duplicate value", "Count", "File rows", "Note"]);

// Plain-text rows and notes of the report's ID duplicate section: listed values and
// mostly repeated fields as table rows, then overflow and clean-field notes.
function buildReportIdDuplicateSection(idDuplicates) {
  if (!idDuplicates.length) return { rows: [], notes: [L("未识别到 ID 字段。", "No ID columns were found.")] };
  const rows = [];
  const notes = [];
  const cleanFields = [];
  idDuplicates.forEach((item) => {
    if (item.mostlyRepeated) {
      rows.push([item.field, "—", "—", "—", formatMostlyRepeatedIdHint(item)]);
      return;
    }
    if (!item.values.length) {
      cleanFields.push(item.field);
      return;
    }
    item.values.forEach((value) => rows.push([
      item.field,
      value.value,
      value.count,
      formatRowNumberList(value.rowNumbers, value.count),
      formatIdenticalRows(value.identicalRowCount, value.identicalGroupCount)
    ]));
    const overflow = formatIdDuplicateOverflow(item.duplicateValueCount, item.values.length);
    if (overflow) notes.push(L(`「${item.field}」${overflow}`, `“${item.field}”: ${overflow}.`));
  });
  if (cleanFields.length) notes.push(formatCleanIdFieldsNote(cleanFields, rows.length > 0));
  return { rows, notes };
}

const REPORT_PLACEHOLDER_CONFIRMED_HEADERS = Lp(["字段", "写法", "出现次数", "状态"], ["Column", "Value", "Count", "Status"]);
const REPORT_PLACEHOLDER_PENDING_HEADERS = Lp(["字段", "写法", "档位", "出现次数", "文件行号", "按空值处理后的影响"], ["Column", "Value", "Kind", "Count", "File rows", "If treated as blank"]);
const REPORT_PLACEHOLDER_TIER_LABELS = { common: Lp("常见", "Common"), maybe: Lp("可能是有效值", "May be a real value") };

// Plain-text tables and notes of the report's placeholder section. Every note
// starts with fixed text, never with a field name or value.
function buildReportPlaceholderSection({ confirmed, pending }) {
  if (!confirmed.length && !pending.length) return { confirmedRows: [], pendingRows: [], notes: [L("没有发现像是空值的写法。", "No values that may mean blank were found.")] };
  const notes = formatPlaceholderNotes(pending.map((entry) => entry.key));
  return {
    confirmedRows: confirmed.map((entry) => [
      entry.field,
      formatPlaceholderValue(entry),
      entry.count,
      entry.fieldIgnored ? L("已按空值处理（字段已忽略）", "Treated as blank (column ignored)") : L("已按空值处理", "Treated as blank")
    ]),
    pendingRows: pending.map((entry) => [
      entry.field,
      formatPlaceholderValue(entry),
      REPORT_PLACEHOLDER_TIER_LABELS[entry.tier] ? Lpick(REPORT_PLACEHOLDER_TIER_LABELS[entry.tier]) : "—",
      entry.count,
      formatRowNumberList(entry.rowNumbers, entry.count),
      entry.effect
    ]),
    notes: notes ? [L(`说明：${notes}`, `Note: ${notes}`)] : []
  };
}

// Field labels of a normalized snapshot, with the unit its fieldTypes recorded.
function buildReportFieldLabeler(reportData) {
  const units = new Map(reportData.fieldTypes.map((field) => [field.field, field.numberUnit]));
  return (field) => formatFieldLabelWithUnit(field, units.get(field) || "");
}

// The lines of "按单位读取的数字" and "疑似数值列", the quality page's texts; an
// empty list for a missing (pre-v2.5.0) or empty section.
function buildReportNumberSections(quality) {
  return {
    conversions: (quality.numberConversions || []).map(formatNumberConversion),
    numericLooking: (quality.numericLooking || []).map(formatNumericLookingHint)
  };
}

// The counts and sections of "疑似合计 / 小计行" and "公式错误单元格", the quality page's
// texts; no section for a missing (pre-v2.8.0) or empty check. The report has no 查看, so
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
        // The page's note: another one once the totals are left out (v3.1.0).
        note: quality.suspectedTotalsExcluded ? formatSuspectedTotalExcludedNote(quality.suspectedTotalsExcluded) : Lpick(SUSPECTED_TOTAL_NOTE),
        lines: totals.slice(0, SUSPECTED_TOTAL_LIST_LIMIT).map((item) => formatSuspectedTotal(item)),
        overflow: formatSuspectedTotalOverflow(totals.length),
        extras: formatSuspectedTotalExtras(quality.suspectedTotalExtras, totals.length)
      },
      { title: L("公式错误单元格", "Cells with formula errors"), note: Lpick(FORMULA_ERROR_NOTE), lines: errors.map((item) => formatFormulaError(item)), overflow: "", extras: [] }
    ].filter((section) => section.lines.length)
  };
}

// The sections of "日期写法混用", "常量列" and "写法细节不同的值", the quality page's texts,
// and the two counts of the summary; no section for a missing (pre-v2.9.0) or empty check.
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

function buildHtmlReport(reportData, chartImages = []) {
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
  const rowNotes = buildReportRowNoteSections(reportData.quality);
  const rowNoteSummary = `${rowNotes.suspectedTotalCount ? L(`；疑似合计 / 小计行：<strong>${escapeHtml(rowNotes.suspectedTotalCount)}</strong> 行`, `; possible total or subtotal rows: <strong>${escapeHtml(rowNotes.suspectedTotalCount)}</strong>`) : ""}${rowNotes.formulaErrorCount ? L(`；公式错误：<strong>${escapeHtml(rowNotes.formulaErrorCount)}</strong> 个单元格`, `; formula errors: <strong>${escapeHtml(rowNotes.formulaErrorCount)}</strong> ${reportCountUnit(rowNotes.formulaErrorCount, "cell", "cells")}`) : ""}`;
  const rowNoteSectionHtml = rowNotes.sections.map(({ title, note, lines, overflow, extras }) => `<h3>${title}</h3>${note ? `
    <p>${escapeHtml(note)}</p>` : ""}
    <ul class="summary-list">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>${overflow ? `
    <p>${escapeHtml(overflow)}</p>` : ""}${extras.map((extra) => `
    <p>${escapeHtml(extra)}</p>`).join("")}`).join("\n    ");
  // v3.1.0: the rows left out, each sentence only when there are any.
  const exclusionsText = formatReportExclusions(reportData.exclusions);
  const noFilterText = formatReportNoFilterText(reportData.dataScale.rows, reportData.dataScale.excludedRows, reportData.dataScale.deletedRows || 0) || Lpick(REPORT_NO_FILTER_TEXT);
  const excludedScope = reportData.quality.excludedScope;
  // v3.4.1: the page's sentence; a snapshot from v3.1.0 to v3.4.0 has no file rows, so none are named.
  const qualityScopeText = excludedScope
    ? formatQualityExcludedScope(excludedScope.excludedRows, Array.isArray(excludedScope.lines) ? excludedScope.lines : [], excludedScope.deletedRows || 0, Array.isArray(excludedScope.deletedLines) ? excludedScope.deletedLines : [])
    : "";
  // ⑨ (spec 7): the overview says the report uses the changed table.
  const editsText = reportData.edits && reportData.edits.count ? formatReportTableChanges(reportData.edits) : "";
  const safeCharts = chartImages.filter((chart) => isSafeChartDataUrl(chart.dataUrl));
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
  const placeholderSummary = placeholders && (placeholders.confirmed.length || placeholders.pending.length)
    ? L(`；像是空值的写法：<strong>${escapeHtml(countPendingPlaceholderFields(placeholders.pending))}</strong> 个字段`, `; values that may mean blank: <strong>${escapeHtml(countPendingPlaceholderFields(placeholders.pending))}</strong> ${reportCountUnit(countPendingPlaceholderFields(placeholders.pending), "column", "columns")}`)
    : "";
  const placeholderSection = placeholders ? buildReportPlaceholderSection(placeholders) : null;
  const placeholderSectionHtml = placeholderSection
    ? `<h3>${L("像是空值的写法", "Values that may mean blank")}</h3>
    ${placeholderSection.confirmedRows.length ? `<p>${L("已按空值处理的写法：", "Treated as blank:")}</p>${buildHtmlReportTable(Lpick(REPORT_PLACEHOLDER_CONFIRMED_HEADERS), placeholderSection.confirmedRows, "")}` : ""}
    ${placeholderSection.pendingRows.length ? `<p>${L("还没确认的写法：", "Not treated as blank yet:")}</p>${buildHtmlReportTable(Lpick(REPORT_PLACEHOLDER_PENDING_HEADERS), placeholderSection.pendingRows, "")}` : ""}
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
        <h3>${escapeHtml(category.field)} Top 10</h3>
        ${buildHtmlReportTable(
          Lpick(REPORT_CATEGORY_HEADERS),
          category.top.map((item) => [item.name, item.count, item.ratio]),
          L("该分类字段没有可统计的非空值。", "This text column has no non-blank values to count.")
        )}
      </section>
    `).join("")
    : `<p class="empty">${L("无适用的分类字段。", "There are no text columns.")}</p>`;
  const dateTrendItems = reportData.dateTrends.length
    ? `<ul class="summary-list">${reportData.dateTrends.map((trend) => `<li>${escapeHtml(trend.summary)}</li>`).join("")}</ul>`
    : `<p class="empty">${L("无适用的日期字段。", "There are no date columns.")}</p>`;
  const customSection = reportData.customAnalysis.completed
    ? `
      <p><strong>${L("指标字段：", "Metric column:")}</strong>${L("", " ")}${escapeHtml(fieldLabel(reportData.customAnalysis.metricField))}${L("　", " &nbsp;")}
      <strong>${L("分组字段：", "Group by:")}</strong>${L("", " ")}${escapeHtml(reportData.customAnalysis.groupField)}
      ${reportData.customAnalysis.aggregateLabel ? `${L("　", "&nbsp; ")}<strong>${L("聚合方式：", "Aggregation:")}</strong>${L("", " ")}${escapeHtml(reportData.customAnalysis.aggregateLabel)}` : ""}
      ${reportData.customAnalysis.dateField ? `${L("　", "&nbsp; ")}<strong>${L("日期字段：", "Date column:")}</strong>${L("", " ")}${escapeHtml(reportData.customAnalysis.dateField)}` : ""}</p>
      ${reportData.customAnalysis.trendSummary ? `<p>${escapeHtml(reportData.customAnalysis.trendSummary)}</p>` : ""}
      ${buildHtmlReportTable(
        [reportData.customAnalysis.groupField, ...Lpick(REPORT_CUSTOM_HEADERS)],
        reportData.customAnalysis.rows.map((row) => [row.group, row.count, row.sum, row.average, row.median, row.minimum, row.maximum]),
        Lpick(REPORT_NO_CUSTOM_ANALYSIS)
      )}
    `
    : `<p class="empty">${escapeHtml(reportData.customAnalysis.message)}</p>`;
  const chartSection = safeCharts.length
    ? `<div class="chart-list">${safeCharts.map((chart) => `
        <figure>
          <figcaption>${escapeHtml(chart.title)}</figcaption>
          <img src="${chart.dataUrl}" alt="${escapeHtml(chart.title)}">
        </figure>
      `).join("")}</div>`
    : `<p class="empty">${L("当前没有可嵌入的图表。", "There are no charts to include.")}</p>`;

  return `<!DOCTYPE html>
<html lang="${L("zh-CN", "en")}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(L(`${reportData.fileName} - 表格体检报告`, `${reportData.fileName} - Sheet Checkup report`))}</title>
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
    .summary-list, .insights { margin: 0; padding-left: 22px; }
    .summary-list li, .insights li { margin: 7px 0; }
    .empty { margin: 0; padding: 12px; border-radius: 8px; color: var(--muted); background: #f7f7fb; }
    .chart-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
    figure { margin: 0; padding: 14px; border: 1px solid var(--line); border-radius: 10px; }
    figcaption { margin-bottom: 10px; font-weight: 650; }
    img { display: block; width: 100%; height: auto; }
    footer { color: var(--muted); text-align: center; font-size: 12px; }
    @media (max-width: 640px) { body { padding: 14px 8px; } header, section { padding: 16px; } .chart-list { grid-template-columns: 1fr; } }
    @media print { body { padding: 0; background: #fff; } header, section { break-inside: avoid; box-shadow: none; } }
  </style>
</head>
<body>
<main>
  <header>
    <h1>${L("表格体检报告", "Sheet Checkup report")}</h1>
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
        ...(reportData.dataScale.deletedRows ? [[L("删掉的行", "Rows deleted"), reportData.dataScale.deletedRows]] : []),
        [L("筛除行数", "Rows filtered out"), reportData.dataScale.filteredOutRows],
        ...(reportData.dataScale.excludedRows ? [[L("不计入分析行数", "Rows excluded from analysis"), reportData.dataScale.excludedRows]] : []),
        [L("字段总数", "Columns"), reportData.dataScale.fields],
        [L("参与分析字段", "Columns in analysis"), reportData.dataScale.activeFields],
        [L("数值字段", "Number columns"), reportData.dataScale.numericFields],
        [L("分类字段", "Text columns"), reportData.dataScale.categoryFields],
        [L("日期字段", "Date columns"), reportData.dataScale.dateFields],
        [L("ID 字段", "ID columns"), reportData.dataScale.idFields],
        [L("忽略字段", "Ignored columns"), reportData.dataScale.ignoredFields]
      ].map(([label, value]) => `<div class="scale-card"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div></div>`).join("")}
    </div>
  </section>
  <section>
    <h2>${L("筛选条件", "Filters")}</h2>
    ${reportData.filters.length
      ? buildHtmlReportTable(Lpick(REPORT_FILTER_HEADERS), reportData.filters.map((item) => [item.field, item.description]), Lpick(REPORT_NO_FILTER_TEXT))
      : `<p>${escapeHtml(noFilterText)}</p>`}${exclusionsText ? `
    <p>${escapeHtml(exclusionsText)}</p>` : ""}
    <p>${escapeHtml(Lpick(reportData.edits && reportData.edits.count
      ? (excludedScope ? REPORT_QUALITY_SCOPE_EDITED_EXCLUDED_TEXT : REPORT_QUALITY_SCOPE_EDITED_TEXT)
      : (excludedScope ? REPORT_QUALITY_SCOPE_EXCLUDED_TEXT : REPORT_QUALITY_SCOPE_TEXT)))}</p>
  </section>
  <section>
    <h2>${L("字段类型结果", "Column types")}</h2>
    ${buildHtmlReportTable(
      Lpick(REPORT_FIELD_TYPE_HEADERS),
      reportData.fieldTypes.map((field) => [
        field.field,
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
      reportData.quality.missingByField.map((item) => [item.field, item.type, item.missingCount, item.missingRate]),
      L("无字段质量结果。", "No column results.")
    )}
    ${numberSectionHtml}
    ${formatSectionHtml}
    ${placeholderSectionHtml}
    <h3>${L("偏大或偏小的值", "Unusually high or low values")}</h3>
    ${buildHtmlReportTable(
      Lpick(REPORT_OUTLIER_HEADERS),
      reportData.quality.outliers.map((item) => [fieldLabel(item.field), item.outlierCount, item.lowerBound, item.upperBound]),
      Lpick(REPORT_NO_NUMBER_FIELDS)
    )}
    ${idSectionHtml}
  </section>
  <section>
    <h2>${L("数值字段描述性统计", "Number column statistics")}</h2>
    ${buildHtmlReportTable(
      Lpick(REPORT_NUMERIC_HEADERS),
      reportData.numericStats.map((item) => [fieldLabel(item.field), item.count, item.invalidCount, item.mean, item.median, item.min, item.max, item.standardDeviation]),
      Lpick(REPORT_NO_NUMBER_FIELDS)
    )}
  </section>
  <section>
    <h2>${L("分类字段 Top 10", "Top 10 values of text columns")}</h2>
    ${categorySections}
  </section>
  <section>
    <h2>${L("日期趋势摘要", "Date trends")}</h2>
    ${dateTrendItems}
  </section>
  <section>
    <h2>${L("自定义分组分析结果", "Breakdown by group")}</h2>
    ${customSection}
  </section>
  <section>
    <h2>${L("当前图表", "Charts")}</h2>
    ${chartSection}
  </section>
  <section>
    <h2>${L("自动分析结论", "Automatic conclusions")}</h2>
    ${reportData.insights.length
      ? `<ol class="insights">${reportData.insights.map((insight) => `<li>${escapeHtml(insight)}</li>`).join("")}</ol>`
      : `<p class="empty">${L("暂无自动分析结论。", "There are no automatic conclusions.")}</p>`}
  </section>
  <footer>${L(
    `由<a href="https://github.com/wy-data-30/sheet-checkup">表格体检</a> ${escapeHtml(reportData.version)} 在浏览器本地生成；数据未上传。`,
    `Created by <a href="https://github.com/wy-data-30/sheet-checkup">Sheet Checkup</a> ${escapeHtml(reportData.version)} in your browser; no data was uploaded.`
  )}</footer>
</main>
</body>
</html>`;
}

// The report's table headers in both languages (v3.2.0).
const REPORT_CATEGORY_HEADERS = Lp(["类别", "数量", "占比"], ["Value", "Count", "Share"]);
const REPORT_CUSTOM_HEADERS = Lp(["记录数", "求和", "平均值", "中位数", "最小值", "最大值"], ["Records", "Sum", "Average", "Median", "Minimum", "Maximum"]);
const REPORT_FILTER_HEADERS = Lp(["字段", "条件"], ["Column", "Condition"]);
const REPORT_FIELD_TYPE_HEADERS = Lp(["字段名", "自动识别类型", "最终类型", "非空值", "唯一值", "空值", "认不出", "示例值"], ["Column", "Detected type", "Applied type", "Non-blank", "Unique", "Blank", "Unrecognized", "Sample values"]);
const REPORT_MISSING_HEADERS = Lp(["字段", "类型", "空值", "空值占比"], ["Column", "Type", "Blank", "Blank share"]);
const REPORT_OUTLIER_HEADERS = Lp(["字段", "偏大或偏小的个数", "下界", "上界"], ["Column", "High/low values", "Lower bound", "Upper bound"]);
const REPORT_NUMERIC_HEADERS = Lp(["字段", "有效数量", "认不出", "平均值", "中位数", "最小值", "最大值", "标准差"], ["Column", "Valid", "Unrecognized", "Average", "Median", "Minimum", "Maximum", "Standard deviation"]);
const REPORT_NO_NUMBER_FIELDS = Lp("未识别到数值字段，暂无可用数值统计。", "No number columns were found, so there are no number statistics.");

function buildHtmlReportTable(headers, rows, emptyMessage) {
  if (!rows.length) return `<p class="empty">${escapeHtml(emptyMessage)}</p>`;
  return `<div class="table-wrap"><table>
    <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

// v4.1.0 ⑧ (spec 1.4): <原文件名>_体检报告_<yyyymmdd>.html (English _checkup-report_), as the other files; a
// multi-sheet file adds _<表名> (contract 27). Always .html; the extension parameter stays so the callers do not change.
function buildReportFileName(extension, now = new Date()) {
  return `${buildLabeledFileName([...getSourceFileNameParts("data"), { text: L("体检报告", "checkup-report"), cut: false }])}_${formatReportFileDate(now)}.html`;
}

function buildDataExportFileName(mode, now = new Date()) {
  const suffix = L("当前分析", "in-analysis");
  if (getSheetFileNamePart()) return `${buildLabeledFileName([...getSourceFileNameParts("data"), { text: suffix, cut: false }])}_${formatReportFileDate(now)}.csv`;
  const originalName = getReportSourceFileName().split(/[\\/]/).pop() || "data";
  const stem = originalName.replace(/\.(?:csv|xlsx|xls)$/i, "") || "data";
  return `${sanitizeFileName(stem)}_${suffix}_${formatReportFileDate(now)}.csv`;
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

// v3.2.0 (R1): at most this many characters before the date and the extension.
const FILE_NAME_LIMIT = 80;

// What sanitizeFileName() does before trimming and cutting: unsafe characters become "-", bidi
// controls go, runs of white space become one space.
function cleanFileNamePart(value) {
  return String(value)
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-")
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ");
}

function sanitizeFileName(value) {
  return cleanFileNamePart(value || "data-report").trim().slice(0, FILE_NAME_LIMIT) || "data-report";
}

// The original name and the labels joined by "_", for the problem-row and cleaned files
// (v3.2.0, R1). A name that fits in FILE_NAME_LIMIT is exactly sanitizeFileName() over the whole,
// as before. A longer one is cut in the parts marked { cut: true } (the original name, the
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

function setReportExportStatus(message, tone = "") {
  if (!dom.reportExportStatus) return;
  writeOneOffMessage(dom.reportExportStatus, "inline-status", message, tone);
}

function setProblemRowsExportStatus(message, tone = "") {
  if (!dom.problemRowsExportStatus) return;
  writeOneOffMessage(dom.problemRowsExportStatus, "inline-status", message, tone);
}

// v4.1.0 ⑧: under 导出筛选后的行 on the filter page.
function setFilterExportStatus(message, tone = "") {
  if (!dom.filterExportStatus) return;
  writeOneOffMessage(dom.filterExportStatus, "inline-status", message, tone);
}

// The data changed: what was exported before is said no more, on either page.
function clearDataExportStatus() {
  setDataExportStatus("");
  setFilterExportStatus("");
}

function setDataExportStatus(message, tone = "") {
  if (!dom.dataExportStatus) return;
  writeOneOffMessage(dom.dataExportStatus, "inline-status", message, tone);
}
