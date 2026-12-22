// 显示格式化：数值、整数、百分比和字段格式的展示文本，带单位的字段标签，表头位置说明，编号重复的行号列表和说明文字，像是空值的写法、按单位读取的数字、像是数字的文本列、疑似合计 / 小计行、公式错误单元格、日期写法、整列只有一个值和“同一个值，写法不一样”的说明文字，CSV 读取时有疑问的中文消息，问题行的按钮、类别和摘要文字，数据区各面板（一起改、查找替换、统一写法、填充）的文字，以及 HTML 转义。
// v3.2.0 起还有界面语言：currentLanguage、L()、Lp() / Lpick()、enCount()、pickInterfaceLanguage()、readNavigatorLanguages()、languageSwitchLabel() 和 index.html 的英文表 I18N_EN。

// ---- Interface language (v3.2.0) ----
// Only setInterfaceLanguage() (app/shell.js) changes it. Every text shown to the user reads it through
// L() or Lpick(); the data, the field names and the detection rules never depend on it.
let currentLanguage = "zh";

// One text in both languages, Chinese first. Both arguments are evaluated, so keep L() off the
// per-value and per-row paths.
function L(zh, en) {
  return currentLanguage === "en" ? en : zh;
}

// A fixed text in both languages kept in a constant, Lp("中文", "English"), read with Lpick().
function Lp(zh, en) {
  return Object.freeze([zh, en]);
}

function Lpick(pair) {
  return currentLanguage === "en" ? pair[1] : pair[0];
}

// "1 row", "2 rows", "1,234 rows": English only, the Chinese text has no plural.
function enCount(count, one, many) {
  return `${formatInteger(count)} ${count === 1 ? one : many}`;
}

// ?lang=zh or ?lang=en first (exactly these, lower case), then the browser's first language:
// zh, zh-CN, zh-TW, zh-HK… are Chinese, anything else English. Without either, as in the
// tests, Chinese. The inline script in index.html's <head> follows the same rule (a test runs
// both on the same cases).
function pickInterfaceLanguage(search, languages) {
  const asked = /(?:^|[?&])lang=(zh|en)(?:&|$)/.exec(String(search || ""))?.[1];
  if (asked) return asked;
  const first = Array.isArray(languages) && languages.length ? String(languages[0] || "") : "";
  if (!first) return "zh";
  return /^zh(?:-|$)/i.test(first) ? "zh" : "en";
}

// navigator.languages, or [navigator.language] when that list is empty; [] without a navigator.
function readNavigatorLanguages(browser) {
  if (!browser) return [];
  if (Array.isArray(browser.languages) && browser.languages.length) return browser.languages;
  return browser.language ? [browser.language] : [];
}

// v3.2.0 commit 11: an error whose message can be written again in the other language. source
// is an Lp() pair or a function that writes the message in the current language.
function languageError(source) {
  const build = typeof source === "function" ? source : () => Lpick(source);
  const error = new Error(build());
  error.buildMessage = build;
  return error;
}

// What the status bar shows for a caught error: a function for a languageError (written again
// after a switch), the plain message for any other error (PapaParse, SheetJS, the browser).
function errorMessageBuilder(error) {
  return typeof error?.buildMessage === "function" ? error.buildMessage : String(error?.message ?? error ?? "");
}

// The message of a caught error in the current language.
function errorText(error) {
  return typeof error?.buildMessage === "function" ? error.buildMessage() : String(error?.message ?? error ?? "");
}

// The switch names the other language, in that language.
const LANGUAGE_NAME_ZH = "中文";
function languageSwitchLabel() {
  return currentLanguage === "en" ? LANGUAGE_NAME_ZH : "English";
}

// English for the static text of index.html: data-i18n="key" (the text) and
// data-i18n-attr="attribute=key …" (attributes). The Chinese stays in index.html.
const I18N_EN = Object.freeze({
  "page.title": "Unmess | Find and fix problems in CSV and Excel files",
  "skip": "Skip to main content",
  "sidebar.toggle": "File and columns",
  "brand.label": "Unmess home",
  "nav.label": "Analysis modules",
  "nav.overview": "Checkup",
  "nav.quality": "Quality",
  "nav.data": "Table",
  "nav.statistics": "Stats",
  "changeFile": "Change file",
  "sidebar.title": "File and columns",
  "sidebar.close": "Close file and columns",
  "sidebar.fields": "Columns",
  "sidebar.status": "Current status",
  "sidebar.header": "Header",
  "sidebar.placeholders": "Treated as blank",
  "sidebar.types": "Types changed",
  "sidebar.typesRestore": "Restore all",
  "sidebar.changes": "Changes",
  "fieldType.close": "Close",
  "leave.export": "Export the cleaned table (CSV) first",
  "leave.continue": "Discard and continue",
  "leave.cancel": "Cancel",
  "privacy.sidebar": "Your file is processed only in this browser on this computer and is never uploaded.",
  "hero.title": "Clean up your spreadsheet",
  "hero.description": "Find the problems, fix them, export a clean table. Nothing to install; your file never leaves this computer.",
  "hero.descriptionTouch": "Find the problems, fix them, export a clean table. Nothing to install; your file never leaves this device.",
  "upload.title": "Drop a file here",
  "upload.titleTouch": "Open a spreadsheet",
  "upload.drop": "Drop to open",
  "upload.limits": "CSV, XLSX or XLS, up to 25\u00a0MB, 100,000 rows and 200 columns",
  "upload.choose": "Choose a file",
  "upload.sample": "Use sample data",
  "upload.encoding": "CSV encoding",
  "upload.encodingAuto": "Detect automatically",
  "upload.download": "Download sample CSV",
  "upload.downloadHref": "examples/sample-orders-en.csv",
  // v3.2.0 commit 9: the rest of the page.
  "status.collapse": "Collapse",
  "sheet.title": "Choose a worksheet to analyze",
  "sheet.label": "Worksheet",
  "sheet.confirm": "Analyze this worksheet",
  // v3.2.1 换一个工作表 (the sidebar's list; the upload page uses the same words).
  "sheetSwitch.toggle": "Change worksheet",
  "sheetSwitch.list": "Worksheets in this file",
  "sheetSwitch.note": "Switching analyzes that worksheet from scratch: excluded rows, cells treated as blank and column types you changed here are not kept.",
  "sample.title": "What it finds and helps you fix",
  "sample.note": "A few rows of the sample data",
  "sample.tableWrap": "A few rows of the sample data, scrolls sideways",
  "sample.row": "#",
  "sample.orderId": "Order ID",
  "sample.orderDate": "Order date",
  "sample.region": "Region",
  "sample.category": "Category",
  "sample.product": "Product",
  "sample.quantity": "Quantity",
  "sample.amount": "Amount",
  "sample.electronics": "Electronics",
  "sample.furniture": "Furniture",
  "sample.keyboard": "Keyboard",
  "sample.headphones": "Headphones",
  "sample.desk": "Desk",
  "sample.flagged": "Problem found",
  "sample.south": "South",
  "sample.noteSpace": "Extra space at the end",
  "sample.otherDate": "02/18/2025",
  "sample.southwest": "Southwest",
  "sample.noteDate": "Different date format",
  "sample.noteDuplicate": "Same as the row above",
  "sample.northwest": "Northwest",
  "sample.notePlaceholder": "May mean blank",
  "sample.total": "Total",
  "sample.noteTotal": "Total row mixed in with the data",
  "sample.fixedTo": "Can be fixed to",
  "sample.fixSouth": "South",
  "sample.fixDate": "2025-02-18",
  "sample.fixDelete": "Delete this row",
  "sample.fixBlank": "(blank) or fill in the amount",
  "workspace.title": "Workspace",
  "scope.label": "In analysis: ",
  "scope.none": "No data loaded yet",
  "overview.title": "Checkup",
  "checkup.bar": "Rows that need attention, by kind",
  "checkup.needs": "Need attention",
  "checkup.rowNumbers": "Row numbers match the file, usually Excel too",
  "checkup.openStats": "Open Stats",
  "checkup.checked": "What was checked",
  "checkup.others": "Also noticed",
  "checkup.handled": "Handled",
  "checkup.undo": "Undo",
  "quality.countNote": "Most counts here are cells; “Need attention” in Checkup counts rows, each row once.",
  // v3.5.0: the 数据 module (it took the place of the first screen's data preview).
  "data.title": "Table",
  "data.table": "Table; press Esc, then Tab to leave it",
  "data.onlyProblems": "Problem rows",
  "data.howTo": "How to",
  "data.howToClose": "Hide",
  "data.tableWrap": "Data table, scrolls both ways",
  "data.goTo": "Go",
  "data.jump": "One place at a time",
  "data.jumpCategory": "Kind of problem",
  "data.jumpPrev": "‹ Previous",
  "data.jumpNext": "Next ›",
  "data.jumpBack": "Back to Checkup",
  "data.jumpClose": "Close",
  "data.batchCancel": "Cancel",
  "data.standardize": "Standardize…",
  "data.replaceFind": "Find",
  "data.replaceWith": "Replace with",
  "data.replaceScope": "Look in",
  "data.replaceWhole": "Only cells that match entirely",
  "data.replaceCase": "Match upper and lower case",
  "data.recheck": "Check again",
  // v4.0.0 ④: the bar of undo, redo and the changes, and the list of the changes.
  "data.editBar": "Changes",
  "data.undo": "Undo",
  "data.redo": "Redo",
  "data.changeList": "Change list",
  "data.changeNote": "Only on this page; refreshing or opening another file loses these changes.",
  "data.changeExport": "Export the change list",
  "pager.first": "First",
  "pager.prev": "Previous",
  "pager.next": "Next",
  "pager.last": "Last",
  "quality.title": "Blanks, duplicates and other issues",
  "quality.aside": "Always based on the imported data",
  "quality.asideExcluded": "Based on the rows in analysis",
  "quality.asideEdited": "Based on the table as changed in Table",
  "quality.asideEditedExcluded": "Based on the table as changed in Table, rows in analysis only",
  "quality.totals": "Possible total or subtotal rows",
  "quality.totalsNote": "These rows still count as ordinary data, so their numbers are counted again in sums, averages and the check for unusually high or low values.",
  "quality.formulaNote": "The formulas in these cells returned an error; they are treated as blank (and counted as blanks). Rows that are all errors are not imported and are not listed here.",
  "quality.dateStyleNote": "This tool reads all of these as the same date, but Excel cannot sort or filter dates stored as text, and other systems may read them wrongly.",
  "quality.constantNote": "All non-blank values in these columns are the same. That is not always an error: it may be a fixed column added on export, or values left out or filled in wrongly.",
  "quality.lookAlikeNote": "Leading or trailing spaces: this tool ignores them, but they will not match when exported to other systems or used with VLOOKUP. One value written in several ways: this tool counts them as different values, so value counts and duplicate IDs count them separately. Only invisible characters: the cell looks empty, but this tool does not treat it as blank, so value counts show an extra value you cannot see.",
  "quality.formula": "Cells with formula errors",
  "note.expand": "Expand",
  "quality.missing": "Blanks",
  "quality.missingWrap": "Blanks table, scrolls sideways",
  "quality.missingTable": "Blanks by column",
  "quality.outliers": "Unusually high or low values in number columns",
  "quality.outliersWrap": "Unusually high or low values table, scrolls sideways",
  "problemRows.title": "Problem rows",
  "problemRows.export": "Export these rows",
  "problemRows.close": "Close",
  "problemRows.category": "Category",
  "problemRows.tableWrap": "Problem rows table, scrolls sideways",
  "quality.units": "Numbers read with a unit",
  "quality.numericLooking": "Text columns that look numeric",
  "quality.dateStyles": "Mixed date formats",
  "quality.constant": "Single-value columns",
  "quality.lookAlike": "Same value, written differently",
  "quality.placeholders": "Values that may mean blank",
  "quality.placeholdersNote": "These values are often used to mean “no data”. Once they are treated as blank, they no longer count as numbers or dates not recognized, and they are left out of the statistics, the top 10 and the duplicate ID check. The original data, the values shown in Table and the exported CSV do not change.",
  "quality.idDuplicates": "Duplicate IDs",
  "statistics.title": "Statistics",
  "statistics.scope": "Worked out from the table as it is now: ",
  "statistics.types": "Show one kind of column",
  "sidebar.search": "Find a column",
  "export.open": "Export",
  "export.close": "Close",
  "export.cleaned": "Cleaned table",
  "export.format": "File format",
  "export.changes": "Change list",
  "export.report": "Checkup report",
  "export.reportNote": "What was found, what was changed and what is left",
  "export.download": "Download",
  "export.note": "The files are created in this browser and nothing is uploaded; the original file is not changed.",
  "footer.github": "GitHub repository"
});

function absorbFloatNoise(value) {
  return Math.abs(value) < 1e-10 ? 0 : value;
}

function stripNegativeZeroSign(text) {
  // "-0", "-0.0", "-0%" and "-0.0%" are zero after rounding; show them unsigned.
  return /^-[0.,]*%?$/.test(text) ? text.slice(1) : text;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "-";
  const displayed = absorbFloatNoise(value);
  const magnitude = Math.abs(displayed);
  const options = magnitude > 0 && magnitude < 1
    ? { maximumSignificantDigits: 3 }
    : { maximumFractionDigits: 2 };
  return stripNegativeZeroSign(new Intl.NumberFormat("zh-CN", options).format(displayed));
}

function formatInteger(value) {
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 0
  }).format(value || 0);
}

// v3.2.0: the list separator of the language, for lists built on a per-row path.
const LIST_SEPARATOR = Lp("、", ", ");

// The name of an applied type (数字 / 文字 / 日期 / 编号 / 不检查) in the current language.
function fieldTypeLabel(typeKey) {
  return Lpick(FIELD_TYPE_LABELS[typeKey]);
}

// Plain text such as "3（N/A、待定、约500）"; callers escape it for their output format.
function formatConversionFailures(count, samples = [], countText = String(count ?? 0)) {
  if (!count || !samples.length) return countText;
  return L(`${countText}（${samples.join("、")}）`, `${countText} (${samples.join(", ")})`);
}

function formatPercent(value) {
  if (!Number.isFinite(value)) return "0%";
  return stripNegativeZeroSign(`${(absorbFloatNoise(value) * 100).toFixed(1)}%`);
}

function formatFieldNumber(field, value) {
  if (!Number.isFinite(value)) return "-";
  if (getNumericFormat(field) === "percent") {
    return stripNegativeZeroSign(new Intl.NumberFormat("zh-CN", {
      style: "percent",
      maximumFractionDigits: 2
    }).format(absorbFloatNoise(value)));
  }
  return formatNumber(value);
}

// "金额（元）" for a field read with a unit; the name stays when it already ends
// with the unit: …u, …(u), …[u], …【u】, …/u, …_u, …-u or … u, compared after NFKC
// and in lower case. A Latin unit must not follow a letter ("bag" has no kg).
function formatFieldLabelWithUnit(field, unit) {
  if (!unit) return field;
  const name = String(field).normalize("NFKC").trim().toLowerCase();
  const target = unit.toLowerCase();
  const bracketed = [`(${target})`, `[${target}]`, `【${target}】`].some((ending) => name.endsWith(ending));
  const bare = name.endsWith(target) && !(/^[a-z]/.test(target) && /[a-z]/.test(name.charAt(name.length - target.length - 1)));
  return bracketed || bare ? field : L(`${field}（${unit}）`, `${field} (${unit})`);
}

function formatFieldLabel(field) {
  return formatFieldLabelWithUnit(field, getFieldNumberUnit(field));
}

// One line of "按单位读取的数字" for a buildNumberConversionSummary() item.
function formatNumberConversion(item) {
  const parts = [];
  if (item.unitCount) {
    parts.push(L(
      `按"${item.unit}"读取了 ${formatInteger(item.unitCount)} 个值（${item.unitSamples.join("、")}）`,
      `read ${enCount(item.unitCount, "value", "values")} as “${item.unit}” (${item.unitSamples.join(", ")})`
    ));
  }
  if (item.magnitudeCount) {
    parts.push(L(
      `按万/亿换算了 ${formatInteger(item.magnitudeCount)} 个值`,
      `scaled ${enCount(item.magnitudeCount, "value", "values")} written in units of 10,000 or 100,000,000`
    ));
  }
  if (item.fullwidthCount) {
    parts.push(L(
      `${formatInteger(item.fullwidthCount)} 个全角数字已按半角读取`,
      `read ${enCount(item.fullwidthCount, "full-width number", "full-width numbers")} as half-width`
    ));
  }
  if (item.conflictUnits.length) {
    const units = item.conflictUnits.map(({ unit, count }) => L(`${unit}（${formatInteger(count)} 个）`, `${unit} (${formatInteger(count)})`));
    parts.push(L(
      `同时出现 ${units.slice(0, -1).join("、")}和 ${units[units.length - 1]}，没有按单位读取，这些值不能读成数字。`,
      `has both ${units.slice(0, -1).join(", ")} and ${units[units.length - 1]}, so no unit is applied and these values cannot be read as numbers.`
    ));
  }
  return L(`「${item.field}」：${parts.join("；")}`, `“${item.field}”: ${parts.join("; ")}`);
}

// One line of "疑似数值列" for a state.numericLooking item.
function formatNumericLookingHint(item) {
  return L(
    `「${item.field}」：去掉空值和像是空值的写法后，${formatInteger(item.valueCount)} 个值里有 ${formatInteger(item.numericCount)} 个能读成数字（${formatPercent(item.ratio)}），其余的如 ${item.samples.join("、")}。如果这一列应该是数字，请修正这些值，或把这一列改成按数字读。`,
    `“${item.field}”: leaving out blanks and values that may mean blank, ${formatInteger(item.numericCount)} of ${enCount(item.valueCount, "value", "values")} can be read as numbers (${formatPercent(item.ratio)}); the others include ${item.samples.join(", ")}. If this column should hold numbers, correct those values, or set this column to be read as Number.`
  );
}

// How many columns a suspected total's line names before "等 N 列".
const TOTAL_MATCHED_FIELD_LIMIT = 5;
// How many row numbers the status bar names before 等.
const STATUS_ROW_NUMBER_LIMIT = 5;

// The notes of "疑似合计 / 小计行" and "公式错误单元格" in reports; index.html has the same
// sentences.
const SUSPECTED_TOTAL_NOTE = Lp(
  "这些行目前仍按普通数据参与统计，其中的数字会被重复计入求和、平均值和偏大或偏小的值的判断。",
  "These rows still count as ordinary data, so their numbers are counted again in sums, averages and the check for unusually high or low values."
);
const FORMULA_ERROR_NOTE = Lp(
  "这些单元格的公式算出了错误，按空值处理（已计入空值）。整行都是错误值的行不会导入，也不在这里列出。",
  "The formulas in these cells returned an error; they are treated as blank (and counted as blanks). Rows that are all errors are not imported and are not listed here."
);

// English rows and their numbers: "row 44", "rows 5, 8, 10", "rows 1, 2, 3, 4, 5 and more".
// v4.1.0 ① (V9): the first rows of a quality category, each a button (HTML, already escaped).
function formatQualityLineButtons(buttons, more) {
  return L(`第 ${buttons.join("、")} 行${more ? "等" : ""}`, `${buttons.length === 1 && !more ? "Row" : "Rows"} ${buttons.join(", ")}${more ? " and more" : ""}`);
}

function formatEnglishRows(lines, more = false) {
  return `${lines.length === 1 && !more ? "row" : "rows"} ${lines.join(", ")}${more ? " and more" : ""}`;
}

function formatTotalMatchedFields(fields) {
  if (fields.length <= TOTAL_MATCHED_FIELD_LIMIT) return fields.join(Lpick(LIST_SEPARATOR));
  const shown = fields.slice(0, TOTAL_MATCHED_FIELD_LIMIT);
  return L(`${shown.join("、")} 等 ${fields.length} 列`, `${shown.join(", ")} and others (${fields.length} columns in all)`);
}

// "第 5–32 行之和（28 行）", "第 2–13 行中的明细之和（9 行）" when other rows lie in between,
// "第 9 行（只有 1 行）", or the range in words for a table without row numbers.
function formatTotalAddends({ scope, firstLine, lastLine, rowCount, contiguous }) {
  const count = formatInteger(rowCount);
  if (firstLine === null || lastLine === null) {
    return L(`${scope === "all" ? "全表" : "上方"} ${count} 行明细之和`, `the sum of ${enCount(rowCount, "detail row", "detail rows")} ${scope === "all" ? "in the whole table" : "above"}`);
  }
  if (rowCount === 1) return L(`第 ${firstLine} 行（只有 1 行）`, `row ${firstLine} (1 row only)`);
  const lines = `${firstLine}–${lastLine}`;
  return contiguous
    ? L(`第 ${lines} 行之和（${count} 行）`, `the sum of rows ${lines} (${count} rows)`)
    : L(`第 ${lines} 行中的明细之和（${count} 行）`, `the sum of the detail rows among rows ${lines} (${count} rows)`);
}

// ⑨ (D3, R40): deleted rows still take part in the totals check; a match that adds a deleted row says
// so: "（含已删除的第 4 行）", "（含已删除的 2 行）" when one has no file row.
function formatTotalDeletedAddends(match) {
  const lines = match.deletedLines;
  if (!Array.isArray(lines) || !lines.length) return "";
  if (lines.every((line) => line !== null)) return L(`（含已删除的第 ${lines.join("、")} 行）`, ` (including deleted ${formatEnglishRows(lines)})`);
  return L(`（含已删除的 ${formatInteger(lines.length)} 行）`, ` (including ${enCount(lines.length, "deleted row", "deleted rows")})`);
}

// "销售额、成本等于第 5–32 行之和（28 行）": the 说明 of a suspected total's problem row.
// v3.3.0: in the Chinese sentence a field list that ends in an ASCII letter or digit ("Quantity",
// "Q1") is set off from 等于 by a space; Chinese names and "等 N 列" are followed directly.
function formatSuspectedTotalMatches(item) {
  return item.matches.map((match) => {
    const fields = formatTotalMatchedFields(match.fields);
    return L(
      `${fields}${/[A-Za-z0-9]$/.test(fields) ? " " : ""}等于${formatTotalAddends(match)}${formatTotalDeletedAddends(match)}`,
      `${fields} ${match.fields.length === 1 ? "equals" : "equal"} ${formatTotalAddends(match)}${formatTotalDeletedAddends(match)}`
    );
  }).join(L("；", "; "));
}

// One line of "疑似合计 / 小计行".
function formatSuspectedTotal(item) {
  return L(
    `${item.line === null ? "有一行" : `第 ${item.line} 行`}「${item.label}」：${formatSuspectedTotalMatches(item)}。`,
    `${item.line === null ? "A row" : `Row ${item.line}`} “${item.label}”: ${formatSuspectedTotalMatches(item)}.`
  );
}

// "共 N 行，只列出前 20 行。" when a list of suspected totals is cut short, or "".
function formatSuspectedTotalOverflow(count) {
  if (count <= SUSPECTED_TOTAL_LIST_LIMIT) return "";
  return L(
    `共 ${formatInteger(count)} 行，只列出前 ${SUSPECTED_TOTAL_LIST_LIMIT} 行。`,
    `${formatInteger(count)} rows in all; only the first ${SUSPECTED_TOTAL_LIST_LIMIT} are listed.`
  );
}

// The status bar's sentence after an import, or "".
function formatSuspectedTotalStatus(items) {
  if (!items.length) return "";
  if (items.length === 1) {
    const [{ line, label }] = items;
    return L(
      `${line === null ? "有一行" : `第 ${line} 行`}「${formatSkippedRowPreview([label])}」疑似合计行，可以在“数据质量”里设为不计入分析。`,
      `${line === null ? "A row" : `Row ${line}`} “${formatSkippedRowPreview([label])}” looks like a total row; you can exclude it from analysis in Data quality.`
    );
  }
  const lines = items.map((item) => item.line);
  const named = !lines.some((line) => line === null);
  const shownLines = lines.slice(0, STATUS_ROW_NUMBER_LIMIT);
  const more = lines.length > STATUS_ROW_NUMBER_LIMIT;
  return L(
    `发现 ${formatInteger(items.length)} 行疑似合计 / 小计${named ? `（第 ${shownLines.join("、")} 行${more ? "等" : ""}）` : ""}，可以在“数据质量”里设为不计入分析。`,
    `Found ${formatInteger(items.length)} possible total or subtotal rows${named ? ` (${formatEnglishRows(shownLines, more)})` : ""}; you can exclude them from analysis in Data quality.`
  );
}

// ---- v3.1.0: rows left out of the analysis, the sentences of the rebuild path ----
// How many file rows a sentence names before 等.
const EXCLUSION_LINE_LIMIT = 5;

// "第 44 行", "第 5、8 行", "第 1、2、3、4、5 行等"; null without row numbers.
function formatExclusionLines(lines) {
  if (!lines.length || lines.some((line) => line === null)) return null;
  const shown = lines.slice(0, EXCLUSION_LINE_LIMIT);
  const more = lines.length > EXCLUSION_LINE_LIMIT;
  return L(`第 ${shown.join("、")} 行${more ? "等" : ""}`, formatEnglishRows(shown, more));
}

// After a rebuild: excluded totals that are no longer suspected totals came back.
function formatExclusionRestored(count) {
  if (!count) return "";
  return L(
    `有 ${formatInteger(count)} 行不再是疑似合计行，已恢复计入分析。`,
    count === 1
      ? "1 row is no longer a possible total row and counts in the analysis again."
      : `${formatInteger(count)} rows are no longer possible total rows and count in the analysis again.`
  );
}

// v4.2.0 (review R1): after a change of the data, the totals left out before that are counted again. lines: their file
// rows (null when unknown).
function formatTotalsCountedAgain(lines) {
  const named = formatExclusionLines(lines);
  const one = lines.length === 1;
  return L(
    `${named || `有 ${formatInteger(lines.length)} 行`}的数字和上面的行对不上了，原来设的不计入分析不再起作用，${one ? "这一行" : "这几行"}又算进来了。不想算${one ? "它" : "它们"}，可以删掉${one ? "这一行" : "这几行"}。`,
    `The numbers of ${named || enCount(lines.length, "row", "rows")} no longer add up to the rows above, so ${one ? "it is" : "they are"} counted again although you excluded ${one ? "it" : "them"}. To leave ${one ? "it" : "them"} out, delete the ${one ? "row" : "rows"}.`
  );
}

// The same rows in the export panel: the cleaned table's file has them. "" when there is none.
function formatExportTotalsCounted(lines) {
  if (!lines.length) return "";
  const named = formatExclusionLines(lines);
  return L(`原来设了不计入的${named || ` ${formatInteger(lines.length)} 行`}，现在会写进文件。`, `${named ? capitalizeFirst(named) : enCount(lines.length, "row", "rows")}, which you excluded before, will be in the file.`);
}

// ---- v3.1.0: the page around rows left out of the analysis ----
const EXCLUSION_KIND_LABELS = Object.freeze({ suspectedTotal: Lp("疑似合计行", "possible total rows"), duplicateRows: Lp("重复的行", "duplicate rows") });
// English names with a count: [one, many].
const EXCLUSION_KIND_NOUNS = Object.freeze({ suspectedTotal: ["possible total row", "possible total rows"], duplicateRows: ["duplicate row", "duplicate rows"] });
const NO_ID_DUPLICATE_NOTE = Lp(
  "这张表没有能区分每一行的编号列，内容相同的行也可能是不同的记录，先点“查看重复行”确认。",
  "This table has no ID column that tells each row apart, so rows with the same content may still be different records. Click “View duplicate rows” to check first."
);
// "（另有 2 行不计入分析）", or "" when nothing is left out. v4.0.0 ⑨ (spec 5.3, R16): the deleted
// rows are said apart: "（删掉 1 行）", "（删掉 1 行，另有 2 行不计入分析）".
function formatExcludedTail(excludedCount, deletedCount = 0) {
  if (!excludedCount && !deletedCount) return "";
  if (!deletedCount) return L(`（另有 ${formatInteger(excludedCount)} 行不计入分析）`, ` (${formatInteger(excludedCount)} more excluded from analysis)`);
  return L(
    `（删掉 ${formatInteger(deletedCount)} 行${excludedCount ? `，另有 ${formatInteger(excludedCount)} 行不计入分析` : ""}）`,
    ` (${formatInteger(deletedCount)} deleted${excludedCount ? `, ${formatInteger(excludedCount)} more excluded from analysis` : ""})`
  );
}

// The scope sentence of #globalFilterSummary; the statistics page (#statisticsScope) has it when rows are left out
// or deleted.
// Nothing left out or deleted: the v3.0.1 sentence.
function formatAnalysisScope(includedCount, excludedCount, deletedCount = 0) {
  const tail = formatExcludedTail(excludedCount, deletedCount);
  if (excludedCount || deletedCount) return L(`${formatInteger(includedCount)} 行${tail}`, `${enCount(includedCount, "row", "rows")}${tail}`);
  return L(`全部 ${formatInteger(includedCount)} 行`, includedCount === 1 ? "1 row" : `All ${formatInteger(includedCount)} rows`);
}

// v4.2.0 ④: the export panel. What the cleaned table's file holds: “41 行 × 9 列，删掉了 1 行”; null: no
// column is left to write. blank: the rows with every cell blank, which are not written.
const EXPORT_NO_COLUMN = Lp("每一列都去掉了，没有可以导出的列。", "Every column was removed; there is no column to export.");

function formatCleanedExportSize(size) {
  if (!size) return Lpick(EXPORT_NO_COLUMN);
  const { count, columns, deleted, excluded, blank } = size;
  return [
    L(`${formatInteger(count)} 行 × ${formatInteger(columns)} 列`, `${enCount(count, "row", "rows")} × ${enCount(columns, "column", "columns")}`),
    deleted ? L(`删掉了 ${formatInteger(deleted)} 行`, `${enCount(deleted, "row", "rows")} deleted`) : "",
    excluded ? L(`不计入分析 ${formatInteger(excluded)} 行`, `${enCount(excluded, "row", "rows")} excluded from analysis`) : "",
    blank ? L(`全空的 ${formatInteger(blank)} 行没有写出`, `${enCount(blank, "row", "rows")} with every cell blank not written`) : ""
  ].filter(Boolean).join(L("，", ", "));
}

function formatChangesExportSize(count) {
  if (!count) return L("还没有改动", "No changes yet");
  return L(`${formatInteger(count)} 处改动，每处一行`, count === 1 ? "1 change, one line" : `${enCount(count, "change", "changes")}, one line each`);
}

const EXPORT_MANY_LINES = Lp("行数很多，Excel 打开会比较慢。", "There are many lines; Excel may open the file slowly.");
const EXPORT_LARGE_XLSX = Lp("这张表很大，生成 Excel 要多等一会儿，建议改选 CSV。", "This table is large: creating the Excel file takes longer, and CSV is the better choice.");
const EXPORT_STARTED = Lp("已开始下载", "The download has started.");
// Review R4: under the cleaned table when the file read was an Excel file. R6: the table changed while it was made.
const EXPORT_DATA_ONLY = Lp("只有数据，Excel 里原来的颜色、公式和列宽不会带过来。", "Only the data: the colors, formulas and column widths of the original Excel file are not carried over.");
const EXPORT_TABLE_CHANGED = Lp("表刚刚改过，这次没有下载。请再点一次“下载”。", "The table has just changed, so nothing was downloaded. Press Download again.");

function formatExportFailed(error) {
  return L(`导出失败：${errorText(error)}`, `The export failed: ${errorText(error)}`);
}

// R29: a cell Excel cannot hold; the Excel file is not written.
function formatCleanedXlsxProblem({ line, field, kind }) {
  const at = L(`${line === null ? "没有行号的一行" : `第 ${line} 行`}「${field}」`, `${line === null ? "A row without a file row" : `Row ${line}`}, “${field}”`);
  return kind === "long"
    ? L(`${at}的文字超过 Excel 一格能放的 32,767 个字，没有导出 Excel。请导出 CSV。`, `${at}: the text is longer than the 32,767 characters an Excel cell holds, so the Excel file was not exported. Export CSV instead.`)
    : L(`${at}里有一个不完整的字符，Excel 存不下，没有导出 Excel。请导出 CSV。`, `${at} holds a broken character that Excel cannot store, so the Excel file was not exported. Export CSV instead.`);
}

// v3.5.0: the 数据 module's page line: every row of the file (the rows left out are shown too).
// v4.2.0 ⑥: shownCount: with 只看有问题的行, the rows listed; the rest is still of the whole table.
function formatDataPageInfo(page, pageCount, rowCount, deletedCount = 0, excludedCount = 0, shownCount = null) {
  if (shownCount !== null) {
    const pages = pageCount > 1 ? L(`第 ${formatInteger(page)} / ${formatInteger(pageCount)} 页，`, `Page ${formatInteger(page)} of ${formatInteger(pageCount)}, `) : "";
    return pages + L(
      `现在显示 ${formatInteger(shownCount)} 行，整份表 ${formatInteger(rowCount)} 行${formatDataRowsApart(deletedCount, excludedCount)}`,
      `${pages ? "showing" : "Showing"} ${formatInteger(shownCount)} of ${enCount(rowCount, "row", "rows")}${formatDataRowsApart(deletedCount, excludedCount)}`
    );
  }
  return L(
    `第 ${formatInteger(page)} / ${formatInteger(pageCount)} 页，共 ${formatInteger(rowCount)} 行${formatDataRowsApart(deletedCount, excludedCount)}`,
    `Page ${formatInteger(page)} of ${formatInteger(pageCount)}, ${enCount(rowCount, "row", "rows")}${formatDataRowsApart(deletedCount, excludedCount)}`
  );
}

// v4.2.0 ⑤: the rows that stay in their place and are not exported, or not counted.
function formatDataRowsApart(deletedCount, excludedCount) {
  return [
    deletedCount ? L(`，删掉了 ${formatInteger(deletedCount)} 行`, `, ${formatInteger(deletedCount)} deleted`) : "",
    excludedCount ? L(`，不计入分析 ${formatInteger(excludedCount)} 行`, `, ${formatInteger(excludedCount)} excluded from analysis`) : ""
  ].join("");
}

// v4.2.0 ⑤ (spec 7): 怎么操作, what to press and what it does. Ctrl is ⌘ on a Mac; a touch screen has
// four of them, in its own words.
function listDataHowTo({ touch = false, mac = false } = {}) {
  const key = mac ? "⌘" : "Ctrl";
  if (touch) {
    return [
      [L("点一下再打字", "Tap, then type"), L("换掉这一格", "Replaces the cell")],
      [L("点行号", "Tap a row number"), L("删除这一行", "Delete the row")],
      [L("点列名", "Tap a column name"), L("查找替换、改类型、去掉", "Replace, change type, remove")],
      ["↶ ↷", L("撤销 / 重做", "Undo / redo")]
    ];
  }
  return [
    [L("直接打字", "Just type"), L("换掉这一格", "Replaces the cell")],
    [L("双击，或按 Enter", "Double-click or Enter"), L("在原来的字上改", "Edits what is there")],
    [L("打完按 Enter / Tab", "Then Enter / Tab"), L("往下 / 往右", "Goes down / right")],
    ["Delete", L("清空这一格", "Clears the cell")],
    [`${key} + V`, L("从 Excel 粘贴，可以多格", "Paste from Excel, many cells at once")],
    [`${key} + Z / Y`, L("撤销 / 重做", "Undo / redo")],
    [L("点行号", "Click a row number"), L("删除；按住 Shift 选多行", "Delete; hold Shift for several")],
    [L("点列名", "Click a column name"), L("查找替换、改类型、去掉", "Replace, change type, remove")]
  ];
}

// v3.5.0 (口径 B6): the words before and after the row box, and the row that is not in the table.
const DATA_GO_TO_WORDS = Lp(["跳到第", "行"], ["Go to row", ""]);

function formatDataRowNotFound(line) {
  return L(`文件里没有第 ${line} 行（可能是表头、空行或标题行）。`, `Row ${line} is not in the table (it may be the header, a blank row or a title row).`);
}

// v3.5.0 commit 4: a file row as a button that goes to it in the 数据 module.
function formatDataRowButton(line) {
  return L(`在数据表里看第 ${line} 行`, `Show row ${line} in the table`);
}

function formatDataRowNumberNeeded() {
  return L("请填一个行号，比如 25。", "Enter a row number, such as 25.");
}

// v3.5.0 commit 3 (口径 C): the bar that goes from one place of a kind to the next. A place is a cell
// (a row for the kinds of whole rows); the rows are named when they are not as many.
const DATA_JUMP_WHOLE_CARD = Lp("这张卡片的全部", "Everything on this card");
// v3.5.1: opened from a finding of 其他发现; the findings with places, as the bar names them.
const DATA_JUMP_WHOLE_FINDING = Lp("这条发现的全部", "Everything in this finding");
const CHECKUP_FINDING_NAMES = Object.freeze({
  idDuplicate: Lp("编号重复", "Duplicate IDs"),
  blanks: Lp("空值", "Blanks"),
  maybe: Lp("像是空值的写法", "Values that may mean blank"),
  outliers: Lp("偏大或偏小", "Unusually high or low"),
  labelMismatch: Lp("写着合计或小计", "Labelled as totals")
});
// The bar's two buttons, and over the columns of a finding about whole columns.
const DATA_JUMP_STEPS = Lp(["‹ 上一处", "下一处 ›"], ["‹ Previous", "Next ›"]);
const DATA_JUMP_COLUMN_STEPS = Lp(["‹ 上一列", "下一列 ›"], ["‹ Previous", "Next ›"]);
const DATA_JUMP_FINDING_GONE = Lp("这一条已经没有了。", "This finding is gone.");

function formatDataJumpColumn(position, count) {
  return L(`第 ${formatInteger(position)} / ${formatInteger(count)} 列`, `Column ${formatInteger(position)} of ${formatInteger(count)}`);
}

// What a screen reader says at a column.
function formatDataJumpColumnLive(title, position, count) {
  return L(`${title}，第 ${formatInteger(position)} / ${formatInteger(count)} 列`, `${title}, column ${formatInteger(position)} of ${formatInteger(count)}`);
}

const DATA_JUMP_HANDLED = Lp("这一类都处理了。", "All of these are handled.");
// The quality page's kinds without a card.
const DATA_JUMP_KIND_NAMES = Object.freeze({
  missing: Lp("空值", "Blanks"),
  outlier: Lp("偏大或偏小的值", "Unusually high or low values"),
  idDuplicate: Lp("编号重复", "Duplicate IDs")
});

function formatDataJumpPosition(position, count, rowCount) {
  return L(
    `第 ${formatInteger(position)} / ${formatInteger(count)} 处${rowCount === count ? "" : `（${formatInteger(rowCount)} 行）`}`,
    `${formatInteger(position)} of ${formatInteger(count)}${rowCount === count ? "" : ` (${enCount(rowCount, "row", "rows")})`}`
  );
}

// What a screen reader says at a place; field is null for a whole row.
function formatDataJumpLive(line, field, value, position, count) {
  return L(
    `${line === null ? "没有行号的一行" : `第 ${line} 行`}${field === null ? "" : `「${field}」：${value || "（空值）"}`}，第 ${formatInteger(position)} / ${formatInteger(count)} 处`,
    `${line === null ? "A row without a number" : `Row ${line}`}${field === null ? "" : `, “${field}”: ${value || "(Blank)"}`}, ${formatInteger(position)} of ${formatInteger(count)}`
  );
}

// v4.0.0 ③: the selected cell's input, for a screen reader: “第 24 行「金额」：约300”, a blank one “…：（空值）”;
// value null (the open editor, whose text is read as it is typed): “第 24 行「金额」”.
function formatDataCellLabel(line, field, value) {
  return L(
    `${line === null ? "没有行号的一行" : `第 ${line} 行`}「${field}」${value === null ? "" : `：${value || "（空值）"}`}`,
    `${line === null ? "A row without a number" : `Row ${line}`}, “${field}”${value === null ? "" : `: ${value || "(Blank)"}`}`
  );
}

// A changed cell's title: “原来是：约300”, a blank one “原来是：（空值）”.
function formatDataCellWas({ text, formulaError }) {
  return L(
    `原来是：${formulaError ? `${text}（公式错误）` : text || "（空值）"}`,
    `Was: ${formulaError ? `${text} (formula error)` : text || "(Blank)"}`
  );
}

// Under the bar while a cell is being changed. jump: a bar over places is open; multiline: the text has
// a line break.
function formatDataEditHint(jump, multiline) {
  return L(
    `回车 改好并到下一${jump ? "处" : "行"} · Esc 取消${multiline ? " · Alt+回车 换行" : ""}`,
    `Enter to save and go to the next ${jump ? "one" : "row"} · Esc to cancel${multiline ? " · Alt+Enter for a new line" : ""}`
  );
}

// v4.0.0 ④: the bar's button that opens the list of the changes: “改动 2 处 ›”.
function formatDataChangeCount(count) {
  return L(`改动 ${formatInteger(count)} 处 ›`, `${enCount(count, "change", "changes")} ›`);
}

// A text in the list of the changes: a blank “（空值）”, a line break ↵, a long text cut at 60 characters
// (by code point, never in a surrogate pair) with “…”; full: not cut (the cut line's title and aria-label).
function formatDataChangeText(text, full = false) {
  if (text === "") return L("（空值）", "(Blank)");
  const chars = Array.from(text.replace(/\r\n|\r|\n/g, "↵"));
  return !full && chars.length > 60 ? `${chars.slice(0, 60).join("")}…` : chars.join("");
}

// v4.1.0 ⑨ (spec 5): where a change comes from, in the list of the changes (its tool's name) and in the change
// list's 怎么改的.
const EDIT_SOURCE_NAMES = Object.freeze({
  typed: Lp("手动", "by hand"),
  paste: Lp("粘贴", "paste"),
  batch: Lp("一起改", "fix all"),
  replace: Lp("查找替换", "find and replace"),
  standardize: Lp("统一写法", "standardize"),
  fill: Lp("填充", "fill blanks")
});

// A step with a rule: 一起改：「金额」N/A → 空值，9 格 / 一起改：像是空值的写法，3 列 12 格 / 查找替换：「门店」东城店␣ →
// 东城店，15 格 / 统一写法：3 列，312 格 / 空格用上面一格填上：「部门」，12 格. The texts with their spaces shown.
function formatDataRuleChange({ source, card, field, columns, change, count }, full) {
  const cells = L(`${formatInteger(count)} 格`, enCount(count, "cell", "cells"));
  const named = field === null ? L(`${formatInteger(columns)} 列`, enCount(columns, "column", "columns")) : L(`「${field}」`, `“${field}”`);
  if (source === "standardize") return L(`统一写法：${named}，${cells}`, `Standardize: ${named}, ${cells}`);
  if (source === "fill") return L(`空格用上面一格填上：${named}，${cells}`, `Fill blanks from the cell above: ${named}, ${cells}`);
  const name = source === "replace" ? L("查找替换：", "Find and replace: ") : L("一起改：", "Fix all: ");
  if (change) {
    const was = formatDataChangeText(formatVisibleText(change.before), full);
    const now = change.after !== "" ? formatDataChangeText(formatVisibleText(change.after), full) : change.part ? L("（删掉）", "(removed)") : L("空值", "blank");
    return field === null
      ? L(`${name}${was} → ${now}，${named} ${cells}`, `${name}${was} → ${now}, ${named}, ${cells}`)
      : L(`${name}${named}${was} → ${now}，${cells}`, `${name}${named} ${was} → ${now}, ${cells}`);
  }
  const kind = Lpick(CHECKUP_KIND_NAMES[card]);
  return L(`${name}${kind}，${named}${field === null ? " " : ""}${cells}`, `${name}${kind}, ${named}, ${cells}`);
}

// A card's rows deleted: 删除多出来的 12 行（整行重复） / 删除 5 行疑似合计.
function formatDataCardRowsDeleted(card, count) {
  return card === "duplicateRows"
    ? L(`删除多出来的 ${formatInteger(count)} 行（整行重复）`, `Deleted ${enCount(count, "extra row", "extra rows")} (duplicate rows)`)
    : L(`删除 ${formatInteger(count)} 行疑似合计`, `Deleted ${enCount(count, "possible total row", "possible total rows")}`);
}

// 粘贴：第 24–26 行，6 格; without file rows, the cells alone.
function formatDataPasteChange([from, to], count) {
  const cells = L(`${formatInteger(count)} 格`, enCount(count, "cell", "cells"));
  if (from === null || to === null) return L(`粘贴：${cells}`, `Paste: ${cells}`);
  return from === to
    ? L(`粘贴：第 ${formatInteger(from)} 行，${cells}`, `Paste: row ${formatInteger(from)}, ${cells}`)
    : L(`粘贴：第 ${formatInteger(from)}–${formatInteger(to)} 行，${cells}`, `Paste: rows ${formatInteger(from)}–${formatInteger(to)}, ${cells}`);
}

// One step of the list of the changes. change: from describeTableStep(): one cell “第 24 行「金额」约300 → 300”
// (pasted: “粘贴：…” before it), several “改了 100 格”, rows “删除第 28 行” / “删除 3 行（第 7–9 行）”, “恢复第 28 行”,
// a column “去掉「备注」” / “恢复「备注」”, the rest as above. undone: “（已撤销）” after it.
function formatDataChange({ kind, source, line, field, before, after, count, lines, card, columns, change }, undone, full = false) {
  let text;
  if (kind === "rule") {
    text = formatDataRuleChange({ source, card, field, columns, change, count }, full);
  } else if (kind === "paste") {
    text = formatDataPasteChange(lines, count);
  } else if (kind === "cell") {
    const was = formatDataChangeText(before, full);
    const now = formatDataChangeText(after, full);
    text = L(
      `${line === null ? "没有行号的一行" : `第 ${line} 行`}「${field}」${was} → ${now}`,
      `${line === null ? "A row without a number" : `Row ${line}`}, “${field}”: ${was} → ${now}`
    );
    if (source === "paste") text = L(`粘贴：${text}`, `Paste: ${text}`);
  } else if (kind === "cells") {
    text = L(`改了 ${formatInteger(count)} 格`, `Changed ${enCount(count, "cell", "cells")}`);
  } else if (kind === "deleteRows" || kind === "restoreRows") {
    const deleting = kind === "deleteRows";
    const ranges = lines.length > 1 && !card ? formatDataRowRanges(lines) : "";
    if (card) text = formatDataCardRowsDeleted(card, lines.length);
    else if (lines.length > 1) text = L(`${deleting ? "删除" : "恢复"} ${formatInteger(lines.length)} 行${ranges ? `（${ranges}）` : ""}`, `${deleting ? "Deleted" : "Restored"} ${enCount(lines.length, "row", "rows")}${ranges ? ` (${ranges})` : ""}`);
    else text = L(`${deleting ? "删除" : "恢复"}${lines[0] === null ? "没有行号的一行" : `第 ${lines[0]} 行`}`, `${deleting ? "Deleted" : "Restored"} ${lines[0] === null ? "a row without a number" : `row ${lines[0]}`}`);
  } else {
    text = L(`${kind === "dropField" ? "去掉" : "恢复"}「${field}」`, `${kind === "dropField" ? "Removed" : "Restored"} “${field}”`);
  }
  return undone ? `${text}${L("（已撤销）", " (undone)")}` : text;
}

// v4.0.0 ⑦: the strip under the bar while changes wait, its words while they are checked, the sentence
// after a press that checked them first, and the go-to bar's half sentence.
function formatDataRecheckWaiting(count) {
  return L(
    `有 ${formatInteger(count)} 处改动还没重新体检。体检结果、质量页和逐处跳转还是改之前的。`,
    `${enCount(count, "change has", "changes have")} not been checked again. The checkup, the quality page and the step-by-step view still show the table as it was.`
  );
}
const DATA_RECHECKING = Lp("正在重新体检…", "Checking again…");
const DATA_RECHECKED = Lp("刚才的改动已经重新体检，数字可能变了，请再确认一次。", "The recent changes have been checked again, and the numbers may have changed. Please confirm once more.");
const DATA_JUMP_NOT_RECHECKED = Lp("（还没重新体检）", " (not checked again yet)");

// A cell of a removed column (v4.0.0 ⑥ removes columns).
function formatDataCellDropped(field) {
  return L(`「${field}」这一列已去掉，恢复这一列后才能改。`, `“${field}” was removed; restore the column to change it.`);
}

// ---- v4.2.0 ②: how a column is read ----
// The menu of the five types: the name and what the type does.
const FIELD_TYPE_MENU = Object.freeze({
  numeric: Object.freeze({ name: Lp("数字", "Number"), note: Lp("算合计、平均，查偏大偏小", "Totals and averages; checks for unusual values") }),
  date: Object.freeze({ name: Lp("日期", "Date"), note: Lp("查日期写法，看起止", "Checks date formats; first and last") }),
  category: Object.freeze({ name: Lp("文字", "Text"), note: Lp("查写法不一样，数每种有几个", "Checks spellings; counts each value") }),
  id: Object.freeze({ name: Lp("编号", "ID"), note: Lp("查有没有重复，不算合计", "Checks for repeats; no totals") }),
  ignore: Object.freeze({ name: Lp("不检查这一列", "Not checked"), note: Lp("不查也不统计，导出时还在", "Not checked or counted; still exported") })
});
const FIELD_TYPE_DETECTED = Lp("自动认出来的", "Detected automatically");

function formatFieldTypeMenuTitle(field) {
  return L(`「${field}」按什么读`, `Read “${field}” as`);
}

// “1 格认不出”, “42 格都认不出”. all: none of the column's cells can be read that way.
function formatFieldTypeFailures({ count, all }) {
  if (all && count > 1) return L(`${formatInteger(count)} 格都认不出`, `None of ${formatInteger(count)} cells recognized`);
  return L(`${formatInteger(count)} 格认不出`, `${enCount(count, "cell", "cells")} not recognized`);
}

// The square before a column in the sidebar, for a screen reader.
function formatFieldTypeSquare(field, typeKey) {
  if (typeKey === "ignore") return L(`「${field}」不检查，改`, `“${field}” is not checked. Change`);
  return L(`「${field}」按${fieldTypeLabel(typeKey)}读，改`, `“${field}” is read as ${fieldTypeLabel(typeKey)}. Change`);
}

// The column menu's first item: 按什么读： and the type.
function formatDataColumnType(typeKey) {
  return [L("按什么读：", "Read as: "), fieldTypeLabel(typeKey)];
}

// “「金额」改成按编号读了，已经重新检查。”, with the cells the type cannot read.
function formatFieldTypeChanged(field, typeKey, failures) {
  const changed = typeKey === "ignore"
    ? L(`「${field}」改成不检查了，已经重新检查。`, `“${field}” is no longer checked; the table was checked again.`)
    : L(`「${field}」改成按${fieldTypeLabel(typeKey)}读了，已经重新检查。`, `“${field}” is now read as ${fieldTypeLabel(typeKey)}; the table was checked again.`);
  if (!failures.count) return changed;
  const words = formatFieldTypeFailures(failures);
  return changed + (typeKey === "numeric" ? L(`${words}，不算进合计和平均。`, ` ${words}; left out of totals and averages.`) : L(`${words}。`, ` ${words}.`));
}

function formatFieldTypeBack(typeKey) {
  return L(`改回${fieldTypeLabel(typeKey)}`, `Back to ${fieldTypeLabel(typeKey)}`);
}

function formatFieldTypesRestored(count) {
  return L(`${formatInteger(count)} 列改回了自动认出来的类型，已经重新检查。`, `${enCount(count, "column is", "columns are")} back to the detected type; the table was checked again.`);
}

// On a large table, before the check. field null: 全部恢复.
function formatFieldTypeRunning(field, typeKey) {
  if (field === null) return L("正在按自动认出来的类型重新检查……", "Checking again with the detected types…");
  if (typeKey === "ignore") return L(`正在重新检查，不再检查「${field}」……`, `Checking again without “${field}”…`);
  return L(`正在按${fieldTypeLabel(typeKey)}重新检查「${field}」……`, `Checking “${field}” again as ${fieldTypeLabel(typeKey)}…`);
}

function formatSidebarTypes(count) {
  return L(`${formatInteger(count)} 列`, enCount(count, "column", "columns"));
}

// The line over the 数据 table: “「金额」现在按数字读了。”
// v4.1.0 ②a (spec 6.6): after deleting or restoring rows, or undoing or redoing that, the cause comes
// first: “删掉第 6 行以后，「门店」按文字读了。” cause: { how, kind, rows, lines } or null.
function formatDataReadingChanged({ field, typeKey }, cause = null) {
  if (cause) {
    const said = formatDataReadingCause(cause);
    if (typeKey === "numeric") return L(`${said}「${field}」按数字读了。`, `${said}“${field}” reads as numbers.`);
    if (typeKey === "date") return L(`${said}「${field}」按日期读了。`, `${said}“${field}” reads as dates.`);
    if (typeKey === "category") return L(`${said}「${field}」按文字读了。`, `${said}“${field}” reads as text.`);
    if (typeKey === "id") return L(`${said}「${field}」是编号列了。`, `${said}“${field}” is an ID column.`);
    return L(`${said}「${field}」不参与分析了。`, `${said}“${field}” is no longer analyzed.`);
  }
  if (typeKey === "numeric") return L(`「${field}」现在按数字读了。`, `“${field}” is now read as numbers.`);
  if (typeKey === "date") return L(`「${field}」现在按日期读了。`, `“${field}” is now read as dates.`);
  if (typeKey === "category") return L(`「${field}」现在按文字读了。`, `“${field}” is now read as text.`);
  if (typeKey === "id") return L(`「${field}」现在是编号列了。`, `“${field}” is now an ID column.`);
  return L(`「${field}」现在不参与分析了。`, `“${field}” is no longer analyzed.`);
}

// The cause of a reading changed: 删掉第 6 行以后， / 删掉 4 行以后， / 恢复第 6 行以后， / 撤销以后， / 重做以后，.
function formatDataReadingCause({ how, kind, lines }) {
  if (how === "undo") return L("撤销以后，", "After undoing, ");
  if (how === "redo") return L("重做以后，", "After redoing, ");
  const line = lines.length === 1 ? lines[0] : null;
  const one = line !== null && line !== undefined;
  if (kind === "deleteRows") {
    return one
      ? L(`删掉第 ${formatInteger(line)} 行以后，`, `After deleting row ${formatInteger(line)}, `)
      : L(`删掉 ${formatInteger(lines.length)} 行以后，`, `After deleting ${enCount(lines.length, "row", "rows")}, `);
  }
  return one
    ? L(`恢复第 ${formatInteger(line)} 行以后，`, `After restoring row ${formatInteger(line)}, `)
    : L(`恢复 ${formatInteger(lines.length)} 行以后，`, `After restoring ${enCount(lines.length, "row", "rows")}, `);
}

// After 仍要计入: “已恢复计入 1 行疑似合计行，参与分析的行 297 → 298。”
function formatCountedAgain({ kind, rows, before, after }) {
  const [one, many] = EXCLUSION_KIND_NOUNS[kind];
  return L(
    `已恢复计入 ${formatInteger(rows)} 行${EXCLUSION_KIND_LABELS[kind][0]}，参与分析的行 ${formatInteger(before)} → ${formatInteger(after)}。`,
    `${enCount(rows, one, many)} ${rows === 1 ? "counts" : "count"} in the analysis again; rows in analysis ${formatInteger(before)} → ${formatInteger(after)}.`
  );
}

// v3.5.0: the 数据 table's own words, read once per draw (Lpick), never per row.
const DATA_AREA_ROW_HEAD = Lp("行", "Row");
const DATA_AREA_EXCLUDED_TAG = Lp("不计入", "Excluded");

// v4.0.0 ⑤ (spec 5.1, 5.6, D3): a deleted row's tag, and the row menu's words.
const DATA_AREA_DELETED_TAG = Lp("已删除", "Deleted");

// v4.2.0 ⑥ (spec 8): 只看有问题的行: a row that has no problem any more, the line over the table, and what is
// said when the whole table is back, a paste would reach rows not shown, or a panel changes them too.
const DATA_AREA_FIXED_TAG = Lp("已改好", "Fixed");
const DATA_VIEW_COLLAPSE = Lp("收起改好的", "Hide fixed rows");
const DATA_VIEW_DONE = Lp("有问题的行都改好了，已显示整份表。", "All the problem rows are fixed. The whole table is shown.");
const DATA_VIEW_PASTE_REFUSED = Lp("这次粘贴会改到没显示的行。先关掉“只看有问题的行”再粘贴。", "This paste would change rows that are not shown. Turn off “Problem rows” first, then paste.");
const DATA_VIEW_WHOLE_TABLE = Lp("会改整张表，包括现在没显示的行。", "This changes the whole table, including rows not shown now.");

function formatDataViewFixed(count) {
  return L(`${formatInteger(count)} 行刚改好，先留在原处`, `${enCount(count, "row", "rows")} just fixed, left in place for now`);
}

// line: the file row gone to, or null.
function formatDataViewLeft(line) {
  return L(
    `${line === null ? "这一行" : `第 ${formatInteger(line)} 行`}不在有问题的行里，已改回显示整份表。`,
    `${line === null ? "This row" : `Row ${formatInteger(line)}`} is not one of the problem rows. The whole table is shown again.`
  );
}

// Review R2: an undo or a redo also changed rows that are not listed.
function formatDataViewUnseen(count) {
  return L(`这一步还改到了 ${formatInteger(count)} 行没显示的。`, `This step also changed ${enCount(count, "row that is", "rows that are")} not shown.`);
}
// ⑨: by a removed column's name (its struck-through name alone is hard to see).
const DATA_AREA_DROPPED_TAG = Lp("已去掉", "Removed");
const DATA_ROW_DELETE = Lp("删除这一行", "Delete this row");
const DATA_ROW_RESTORE = Lp("恢复这一行", "Restore this row");
const DATA_ROW_DELETE_NOTE = Lp(
  "导出时不要，分析里也不算；随时能恢复。",
  "Left out of the export and the analysis; you can restore it at any time."
);

// The row menu's name, for a screen reader.
function formatDataRowMenuLabel(line) {
  return line === null ? L("没有行号的一行", "A row without a file row number") : L(`第 ${line} 行`, `Row ${line}`);
}

// v4.1.0 ⑤ (V12): the menu of several rows. Their file rows as ranges, at most DATA_ROW_RANGE_LIMIT of them
// (then 等), or "" when one has none: 7–9、12.
const DATA_ROW_RANGE_LIMIT = 5;
function formatDataRowRanges(lines) {
  if (lines.some((line) => line === null || line === undefined)) return "";
  const ranges = [];
  lines.forEach((line) => {
    const last = ranges[ranges.length - 1];
    if (last && line === last[1] + 1) last[1] = line;
    else ranges.push([line, line]);
  });
  const texts = ranges.slice(0, DATA_ROW_RANGE_LIMIT).map(([from, to]) => (from === to ? formatInteger(from) : `${formatInteger(from)}–${formatInteger(to)}`));
  const more = ranges.length > DATA_ROW_RANGE_LIMIT;
  return L(`第 ${texts.join("、")} 行${more ? "等" : ""}`, `${lines.length === 1 ? "row" : "rows"} ${texts.join(", ")}${more ? " and more" : ""}`);
}

// 删除这 3 行（第 7–9 行）, the rows not deleted among those chosen.
function formatDataRowsDelete(lines) {
  const ranges = formatDataRowRanges(lines);
  return L(
    `删除这 ${formatInteger(lines.length)} 行${ranges ? `（${ranges}）` : ""}`,
    `${lines.length === 1 ? "Delete this row" : `Delete these ${formatInteger(lines.length)} rows`}${ranges ? ` (${ranges})` : ""}`
  );
}

// 恢复这 2 行, the deleted ones.
function formatDataRowsRestore(count) {
  return L(`恢复这 ${formatInteger(count)} 行`, count === 1 ? "Restore this row" : `Restore these ${formatInteger(count)} rows`);
}

function formatDataRowsMenuLabel(count) {
  return L(`选中的 ${formatInteger(count)} 行`, `${enCount(count, "row", "rows")} selected`);
}

// v4.0.0 ⑥ (spec 5.1 去掉列, 3.3): a column name's menu, and the bar of 整列为空 / 整列只有一个值.
const DATA_COLUMN_DROP = Lp("去掉这一列", "Remove this column");
// v4.1.0 ① (spec 1.3): on the bar of a whole-row place.
const DATA_JUMP_DELETE_ROW = Lp("删除这一行", "Delete this row");
const DATA_COLUMN_RESTORE = Lp("恢复这一列", "Restore this column");

// ---- v4.1.0 ③: the 一起改 panel over the 数据 table (spec 2.1, 2.2, 6.3) ----
// v4.1.0 ⑥: or a tool of the 数据 module, on one column (field) or on all.
function formatDataBatchTitle(kind, field = null) {
  if (kind === "replace") return L("查找替换", "Find and replace");
  if (kind === "standardize") return field === null ? L("统一写法", "Standardize") : L(`统一写法：「${field}」`, `Standardize: “${field}”`);
  if (kind === "fillDown") return L(`空格用上面一格填上：「${field}」`, `Fill blanks from the cell above: “${field}”`);
  return L(`一起改：${Lpick(CHECKUP_KIND_NAMES[kind])}`, `Fix all: ${Lpick(CHECKUP_KIND_NAMES[kind])}`);
}

// The panel table's heads: 勾选 (for a screen reader) · 列 · 原来的写法 · 处数 · 改成 · 在哪些行.
const DATA_BATCH_HEADS = Lp(["勾选", "列", "原来的写法", "处数", "改成", "在哪些行"], ["Tick", "Column", "Written as", "Cells", "Change to", "Rows"]);
const DATA_BATCH_BLANK = Lp("（空值）", "(Blank)");
const DATA_BATCH_CANCEL = Lp("取消", "Cancel");
const DATA_BATCH_NOTHING = Lp("没有可以一起改的格。", "There are no cells to fix together.");

// v4.1.0 ⑤ (V4): the panel of 整行重复 and 疑似合计 deletes rows: its heads, its one row, the tag of a row it
// would delete, its sentence and button, and the line over the table when it is done.
const DATA_BATCH_DELETE_HEADS = Lp(["勾选", "要删除的行", "在哪些行"], ["Tick", "Rows to delete", "Rows"]);
const DATA_BATCH_GOING_TAG = Lp("将删除", "To be deleted");
const DATA_BATCH_LINE_LIMIT = 10;

// 删除多出来的 12 行（每组留第一行）.
function formatDataBatchDeleteRepeated(count) {
  return L(`删除多出来的 ${formatInteger(count)} 行（每组留第一行）`, `Delete the ${formatInteger(count)} extra ${count === 1 ? "row" : "rows"} (the first of each group stays)`);
}

// 删除这 5 行（第 6、10、16、20、21 行）; a row without a file row number: the count alone.
function formatDataBatchDeleteTotals(count, lines) {
  const shown = lines.slice(0, DATA_BATCH_LINE_LIMIT).map((line) => (line === null ? null : formatInteger(line)));
  const more = lines.length > DATA_BATCH_LINE_LIMIT;
  const named = !lines.includes(null);
  return L(
    `删除这 ${formatInteger(count)} 行${named ? `（第 ${shown.join("、")} 行${more ? "等" : ""}）` : ""}`,
    `${count === 1 ? "Delete this row" : `Delete these ${formatInteger(count)} rows`}${named ? ` (${formatEnglishRows(shown, more)})` : ""}`
  );
}

function formatDataBatchDeleteSummary(count, excluded) {
  if (!count) return L("没有要删除的行。", "No rows to delete.");
  if (excluded) {
    return L(
      `将删除 ${formatInteger(count)} 行（其中 ${formatInteger(excluded)} 行本来就不计入分析），算一步，可以撤销。`,
      `Will delete ${enCount(count, "row", "rows")} (${formatInteger(excluded)} of them already excluded from analysis) in one step. You can undo it.`
    );
  }
  return L(`将删除 ${formatInteger(count)} 行，算一步，可以撤销。`, `Will delete ${enCount(count, "row", "rows")} in one step. You can undo it.`);
}

function formatDataBatchDeleteApply(count) {
  return L(`删除这 ${formatInteger(count)} 行`, count === 1 ? "Delete this row" : `Delete these ${formatInteger(count)} rows`);
}

function formatDataBatchRowsDeleted(count) {
  return L(`删除了 ${formatInteger(count)} 行`, `Deleted ${enCount(count, "row", "rows")}`);
}

// v4.1.0 ⑥ (spec 2.5, 3, 5): the panels of 统一写法, 查找替换 and 空格用上面一格填上.
const DATA_STANDARDIZE_HEADS = Lp(["勾选", "列", "会改哪些格", "处数", "保持原样", "在哪些行"], ["Tick", "Column", "What changes", "Cells", "Kept as is", "Rows"]);
const DATA_STANDARDIZE_PARTS = Object.freeze({
  date: Lp("日期", "dates"),
  number: Lp("数字", "numbers"),
  trim: Lp("首尾空格", "leading or trailing spaces"),
  placeholder: Lp("清空", "cleared")
});
// Why a cell is kept as written (STANDARDIZE_KEPT_ACTIONS).
const DATA_STANDARDIZE_KEPT = Object.freeze({
  keptTime: Lp("带时间", "with a time"),
  keptPercent: Lp("百分号", "percentages"),
  keptScientific: Lp("科学计数法", "scientific notation"),
  keptCurrencyMix: Lp("货币符号不一致", "mixed currency symbols"),
  keptPendingPlaceholder: Lp("像是空值，没确认", "may mean blank, not confirmed"),
  keptDateUnreadable: Lp("读不成日期", "not read as dates"),
  keptDateOrder: Lp("日月顺序不确定", "day and month order unclear"),
  keptNumberUnreadable: Lp("读不成数字", "not read as numbers"),
  keptUnsafe: Lp("不能安全改写", "cannot be rewritten safely")
});

// 日期 276 格、首尾空格 15 格; none: 没有要改的格.
function formatDataStandardizeParts(row) {
  const parts = Object.keys(DATA_STANDARDIZE_PARTS).filter((key) => row[key]);
  if (!parts.length) return L("没有要改的格", "No cells to change");
  return parts.map((key) => L(`${DATA_STANDARDIZE_PARTS[key][0]} ${formatInteger(row[key])} 格`, `${DATA_STANDARDIZE_PARTS[key][1]}: ${formatInteger(row[key])}`)).join(Lpick(LIST_SEPARATOR));
}

// 3 格（带时间 2、百分号 1）, or —.
function formatDataStandardizeKept(row) {
  if (!row.kept) return "—";
  const reasons = STANDARDIZE_KEPT_ACTIONS.filter((action) => row.keptByAction[action])
    .map((action) => `${Lpick(DATA_STANDARDIZE_KEPT[action])} ${formatInteger(row.keptByAction[action])}`).join(Lpick(LIST_SEPARATOR));
  return L(`${formatInteger(row.kept)} 格（${reasons}）`, `${enCount(row.kept, "cell", "cells")} (${reasons})`);
}

// Up to three of the texts kept: 如「2024-05-08 10:30」、「待定」.
function formatDataStandardizeKeptSamples(samples) {
  return samples.length ? L(
    `如${samples.map((sample) => `「${formatVisibleText(sample)}」`).join("、")}`,
    `such as ${samples.map((sample) => `“${formatVisibleText(sample)}”`).join(", ")}`
  ) : "";
}

// The notes under a column: read by year; its unit not written; the day-month order a second import may
// not find (v2.10.0 D8).
function formatDataStandardizeNotes(row) {
  const notes = [];
  if (row.kind === "year") notes.push(L("按年份读取，不改写日期", "Read as years, dates not rewritten"));
  if (row.unit && row.number) notes.push(L(`单位「${row.unit}」不再写在格子里，列名还是「${row.field}」`, `The unit “${row.unit}” is no longer written in the cells; the column name stays “${row.field}”`));
  if (row.orderHint) {
    notes.push(L(
      "改完以后，剩下的日或月在前的写法没有了确定顺序的依据；导出再导入本工具时，可能读不成日期。",
      "After this, the dates left as written no longer show whether the day or the month comes first; if you export the table and import it again, they may not be read as dates."
    ));
  }
  return notes;
}

// The choices of 查找替换's 范围: the column of the menu, every column.
function formatDataReplaceScope(field) {
  return [L(`「${field}」这一列`, `Column “${field}”`), L("所有列", "All columns")];
}

// The gray words of an empty 替换为: what leaving it empty does.
function formatDataReplaceBlank(whole) {
  return whole ? Lpick(DATA_BATCH_BLANK) : L("空着就是删掉这一段", "Leave empty to remove the text");
}
const DATA_REPLACE_NOTE = Lp("删掉的行不找；不计入分析的行也会换。", "Deleted rows are skipped; rows excluded from analysis are changed too.");
const DATA_REPLACE_LOOKING = Lp("正在找…", "Looking…");

// 找到 15 格（其中 2 格在不计入分析的行里），替换算一步，可以撤销。 reason with 0 cells: "empty" nothing to
// find is written yet; "same" the replacement is the text looked for; else none found.
function formatDataReplaceSummary(count, excluded, reason) {
  if (!count) {
    if (reason === "empty") return L("先写要查找的字。", "Type the text to find first.");
    if (reason === "same") return L("换完和原来一样，没有要改的格。", "The replacement is the same text, so nothing would change.");
    return L("没有找到。", "Nothing found.");
  }
  const part = excluded ? L(`（其中 ${formatInteger(excluded)} 格在不计入分析的行里）`, ` (${formatInteger(excluded)} of them in rows excluded from analysis)`) : "";
  return L(`找到 ${formatInteger(count)} 格${part}，替换算一步，可以撤销。`, `Found ${enCount(count, "cell", "cells")}${part}. Replacing is one step; you can undo it.`);
}

function formatDataFillSummary(count, excluded) {
  if (!count) return L("没有要填的空格。", "No blank cells to fill.");
  const part = excluded ? L(`（其中 ${formatInteger(excluded)} 格在不计入分析的行里）`, ` (${formatInteger(excluded)} of them in rows excluded from analysis)`) : "";
  return L(`将填 ${formatInteger(count)} 格${part}，算一步，可以撤销。`, `Will fill ${enCount(count, "cell", "cells")}${part} in one step. You can undo it.`);
}

// The main button of 查找替换 and of 空格用上面一格填上.
function formatDataToolApply(kind, count) {
  if (kind === "replace") return L(`替换这 ${formatInteger(count)} 格`, count === 1 ? "Replace in this cell" : `Replace in these ${formatInteger(count)} cells`);
  return L(`填上这 ${formatInteger(count)} 格`, count === 1 ? "Fill this cell" : `Fill these ${formatInteger(count)} cells`);
}

// The line over the table after a tool's step.
function formatDataToolDone(kind, count) {
  if (kind === "replace") return L(`替换了 ${formatInteger(count)} 格`, `Replaced text in ${enCount(count, "cell", "cells")}`);
  if (kind === "standardize") return L(`统一写法改了 ${formatInteger(count)} 格`, `Standardized ${enCount(count, "cell", "cells")}`);
  return L(`填上了 ${formatInteger(count)} 格`, `Filled ${enCount(count, "cell", "cells")}`);
}

// v4.1.0 ⑦ (spec 4): what a paste did: 粘贴了 3 行 × 2 列（6 格）。超出表格的 1 行没有粘贴（这里不能加行）。 One cell
// is 粘贴了 1 格. Without anything left out there is no full stop (· 撤销 follows).
const DATA_PASTE_ASK_BUTTONS = Lp(["确定", "不粘贴了"], ["Paste", "Do not paste"]);

function formatDataPasteSkipped(count) {
  return L(`落在去掉的列上的 ${formatInteger(count)} 格没有粘贴。`, `${enCount(count, "cell in a removed column was", "cells in removed columns were")} not pasted.`);
}

function listDataPasteLeft({ cutRows, cutColumns, skipped }) {
  const left = [];
  if (cutRows || cutColumns) {
    const cut = [cutRows ? L(`${formatInteger(cutRows)} 行`, enCount(cutRows, "row", "rows")) : "", cutColumns ? L(`${formatInteger(cutColumns)} 列`, enCount(cutColumns, "column", "columns")) : ""].filter(Boolean).join(L("、", " and "));
    const kinds = [cutRows ? L("行", "rows") : "", cutColumns ? L("列", "columns") : ""].filter(Boolean).join(L("和", " and "));
    left.push(L(`超出表格的 ${cut}没有粘贴（这里不能加${kinds}）。`, `${cut} past the edge of the table ${cutRows + cutColumns === 1 ? "was" : "were"} not pasted (${kinds} cannot be added here).`));
  }
  if (skipped) left.push(formatDataPasteSkipped(skipped));
  return left;
}

function formatDataPasted(paste) {
  if (paste.one) return L("粘贴了 1 格", "Pasted 1 cell");
  const left = listDataPasteLeft(paste);
  const done = L(
    `粘贴了 ${formatInteger(paste.rows)} 行 × ${formatInteger(paste.columns)} 列（${formatInteger(paste.count)} 格）`,
    `Pasted ${enCount(paste.rows, "row", "rows")} × ${enCount(paste.columns, "column", "columns")} (${enCount(paste.count, "cell", "cells")})`
  );
  return left.length ? [`${done}${L("。", ".")}`, ...left].join(L("", " ")) : done;
}

function formatDataPasteSame(paste) {
  return [L("粘贴的内容和原来一样，没有要改的格。", "The pasted text is the same as before, so no cells changed."), ...listDataPasteLeft(paste)].join(L("", " "));
}

function formatDataPasteAsk(count) {
  return L(`要粘贴 ${formatInteger(count)} 格，确定吗？`, `Paste ${enCount(count, "cell", "cells")}?`);
}

// One of the first cells a tool changes: 第 11 行「门店」东城店␣ → 东城店; long texts from a little before where
// they differ.
function formatDataToolSample(line, field, before, after) {
  const cut = (text, start) => (start ? `…${Array.from(text).slice(start).join("")}` : text);
  const [was, now] = [Array.from(before), Array.from(after)];
  let start = 0;
  if (was.length > 60 || now.length > 60) {
    while (start < was.length && was[start] === now[start]) start += 1;
    start = Math.max(0, start - 15);
  }
  const shown = (text) => formatVisibleText(cut(text, start));
  return formatDataChange({ kind: "cell", line: line === null ? null : formatInteger(line), field, before: shown(before), after: shown(after) }, false);
}

// v4.1.0 ④: what the rows of 日期写法混用 and 写法不一样 are written as, and their 改成 in words (spec 2.2).
// 2025/08/22 这样.
function formatDataBatchLike(sample) {
  return L(`${formatVisibleText(sample)} 这样`, `Like ${formatVisibleText(sample)}`);
}

// The one row of a column whose dates are all written again: 全部日期写成 2025-08-22 这样（11 格）.
function formatDataBatchAllDates(sample, count) {
  return L(`全部日期写成 ${sample} 这样（${formatInteger(count)} 格）`, `Write all dates like ${sample} (${enCount(count, "cell", "cells")})`);
}

function formatDataBatchTimed(sample) {
  return L(`带时间，如 ${formatVisibleText(sample)}`, `With a time, such as ${formatVisibleText(sample)}`);
}

function formatDataBatchEnds(sample) {
  return L(`首尾空格，如 ${formatVisibleText(sample)}`, `Leading or trailing spaces, such as ${formatVisibleText(sample)}`);
}
const DATA_BATCH_TIME_OFF = Lp("去掉时间，只留日期", "Date only, the time removed");
const DATA_BATCH_TRIMMED = Lp("去掉首尾空格", "Remove leading and trailing spaces");
const DATA_BATCH_INVISIBLE = Lp("只有看不见的字符", "Only invisible characters");

// A group whose writings are as many (R14): which, and how many cells are written as chosen already.
function formatDataBatchTie(texts, already) {
  const names = texts.map(formatVisibleText);
  return L(
    `${names.map((name) => `「${name}」`).join(names.length === 2 ? "和" : "")}一样多，选一种${already ? `；另外 ${formatInteger(already)} 格已经是这种写法` : ""}`,
    `${names.map((name) => `“${name}”`).join(names.length === 2 ? " and " : ", ")} appear equally often; pick one${already ? `. ${enCount(already, "more cell is", "more cells are")} already written this way` : ""}`
  );
}

// A panel row's note (codes of buildBatchPanel(); contract 26).
function formatDataBatchRowNote(note) {
  if (note === "time") return L("去掉时间会丢信息，默认不改；只改勾上的写法", "The time would be lost; not changed by default. Applies only to the formats ticked");
  if (note === "inGroups") return L("这些格已经算在同一列的其他行里", "These cells are already in the other rows of this column");
  if (note === "timedOnly") return L("都带时间，要连“带时间”那一行一起勾", "All have a time; tick the row for dates with a time as well");
  if (note === "maybe") return L("可能就是 0，默认不改", "May mean 0; not changed by default");
  if (note === "confirmed") return L("已按空值处理（保留原文）", "Already treated as blank (text kept)");
  return "";
}

// The panel's notes over its table (codes and figures of buildBatchPanel()).
function formatDataBatchNote(note) {
  if (note.code === "allIso") {
    return note.mainKey === "excelCell"
      ? L(
        `「${note.field}」多是 Excel 日期单元格，全部日期写成 ${note.after} 这样。`,
        `Most dates in “${note.field}” are Excel date cells, so all its dates are written like ${note.after}.`
      )
      : L(
        `「${note.field}」的主写法 ${formatVisibleText(note.sample)} 不好统一，全部日期写成 ${note.after} 这样。`,
        `The main format of “${note.field}”, ${formatVisibleText(note.sample)}, cannot be written one way, so all its dates are written like ${note.after}.`
      );
  }
  if (note.code === "ignored") {
    return L(`设成“不检查”的 ${formatInteger(note.count)} 列不改。`, `${enCount(note.count, "column set to “Not checked” is", "columns set to “Not checked” are")} left as is.`);
  }
  if (note.code === "fillLeft") {
    return L(`最上面 ${formatInteger(note.count)} 格的上面没有内容，留空。`, `${enCount(note.count, "blank cell at the top has", "blank cells at the top have")} nothing above, so ${note.count === 1 ? "it stays" : "they stay"} blank.`);
  }
  if (note.code === "scattered") {
    return note.oldYears
      ? L(
        `「${note.field}」里认不出的写法很散（${formatInteger(note.count)} 种），多是 1900 年以前的年份：这是工具读不了，不是数据错。`,
        `The values of “${note.field}” that cannot be read vary a lot (${formatInteger(note.count)} kinds); most are years before 1900, which the tool cannot read. The data is not wrong.`
      )
      : L(
        `「${note.field}」里认不出的写法很散（${formatInteger(note.count)} 种），这一列可能本来就不全是数字或日期。`,
        `The values of “${note.field}” that cannot be read vary a lot (${formatInteger(note.count)} kinds); the column may not be all numbers or dates.`
      );
  }
  return "";
}

// 另有 34 种，点开全部.
function formatDataBatchMore(count, columns = false) {
  if (columns) return L(`另有 ${formatInteger(count)} 列，点开全部`, `${enCount(count, "more column", "more columns")}; show all`);
  return L(`另有 ${formatInteger(count)} 种，点开全部`, `${formatInteger(count)} more; show all`);
}

// The sentence under the panel: 将改 9 格，算一步，可以撤销。 / with the cells of rows left out of the analysis.
function formatDataBatchSummary(count, excluded) {
  if (!count) return L("没有要改的格。", "No cells to change.");
  if (excluded) {
    return L(
      `将改 ${formatInteger(count)} 格（其中 ${formatInteger(excluded)} 格在不计入分析的行里），算一步，可以撤销。`,
      `Will change ${enCount(count, "cell", "cells")} (${formatInteger(excluded)} of them in rows excluded from analysis) in one step. You can undo it.`
    );
  }
  return L(`将改 ${formatInteger(count)} 格，算一步，可以撤销。`, `Will change ${enCount(count, "cell", "cells")} in one step. You can undo it.`);
}

// The panel's main button: 改这 9 格.
function formatDataBatchApply(count) {
  return L(`改这 ${formatInteger(count)} 格`, count === 1 ? "Change this cell" : `Change these ${formatInteger(count)} cells`);
}

// Spec 6.3 (appendix D 1): more than 200,000 cells in a step asks; more than 3,000,000 is refused.
function formatStepSizeAsk(count) {
  return L(`要改 ${formatInteger(count)} 格，确定吗？`, `Change ${enCount(count, "cell", "cells")}?`);
}
const STEP_SIZE_ASK_BUTTONS = Lp(["确定", "不改了"], ["Change them", "Do not change"]);
const STEP_SIZE_REFUSAL = Lp(
  "一次最多改 300 万格。先去掉用不到的列，或者分几列做。",
  "You can change at most 3,000,000 cells at once. Remove the columns you do not need first, or do a few columns at a time."
);

// The panel's sentence over the limit: 要改 3,100,000 格。一次最多改 300 万格。……
function formatStepSizeRefused(count) {
  return L(`要改 ${formatInteger(count)} 格。${STEP_SIZE_REFUSAL[0]}`, `That is ${enCount(count, "cell", "cells")}. ${STEP_SIZE_REFUSAL[1]}`);
}

// A panel row's tick and box, for a screen reader: 「金额」N/A / 「金额」N/A 改成.
function formatDataBatchRowLabel(field, written, box = false) {
  return box ? L(`「${field}」${written} 改成`, `“${field}” ${written}: change to`) : L(`「${field}」${written}`, `“${field}” ${written}`);
}

// The line over the table after the panel's step (R17): 一起改了 9 格，都改成了空值 / 都改成了 SKU-001 / 一起改了 15 格.
// to: the one text every cell got, or null.
function formatDataBatchDone(count, to) {
  if (to === null) return L(`一起改了 ${formatInteger(count)} 格`, `Changed ${enCount(count, "cell", "cells")} together`);
  if (to === "") return L(`一起改了 ${formatInteger(count)} 格，都改成了空值`, `Changed ${enCount(count, "cell", "cells")} together, all to blank`);
  return L(`一起改了 ${formatInteger(count)} 格，都改成了 ${to}`, `Changed ${enCount(count, "cell", "cells")} together, all to “${to}”`);
}

// v4.1.0 ④ (R12): dates with a time not taken off stay on the card: 还剩 2 处，带时间.
function formatDataBatchTimeLeft(count) {
  return L(`还剩 ${formatInteger(count)} 处，带时间`, `${formatInteger(count)} left, with a time`);
}
const DATA_COLUMN_DROP_NOTE = Lp(
  "导出时不要；分析里当作“不检查”；整行重复仍按所有列判断。",
  "Left out of the export; the analysis treats it as “Not checked”; duplicate rows are still found by all columns."
);

// v4.1.0 ⑥ (spec 5): the column menu's tools. count: the cells 统一写法 would change in the column, null when
// changes wait for a check.
const DATA_COLUMN_REPLACE = Lp("查找替换…", "Find and replace…");
const DATA_COLUMN_FILL = Lp("空格用上面一格填上…", "Fill blanks from the cell above…");
function formatDataColumnStandardize(count) {
  if (count === null) return L("统一写法…", "Standardize…");
  if (!count) return L("统一写法…（没有要改的格）", "Standardize… (no cells to change)");
  return L(`统一写法…（${formatInteger(count)} 格）`, `Standardize… (${enCount(count, "cell", "cells")})`);
}

// The column menu's name, for a screen reader.
function formatDataColumnMenuLabel(field) {
  return L(`「${field}」这一列`, `Column “${field}”`);
}

// v4.0.0 ⑨ (spec 5.3, 7): what was changed in the 数据 module. parts: "改了 1 格，删了 1 行，去掉了 1 列".
function formatTableChangeParts({ cells, rows, columns }, separator) {
  return [
    cells ? L(`改了 ${formatInteger(cells)} 格`, `${enCount(cells, "cell", "cells")} changed`) : "",
    rows ? L(`删了 ${formatInteger(rows)} 行`, `${enCount(rows, "row", "rows")} deleted`) : "",
    columns ? L(`去掉了 ${formatInteger(columns)} 列`, `${enCount(columns, "column", "columns")} removed`) : ""
  ].filter(Boolean).join(separator);
}

// 已处理's first line: "在“数据表”里改了 2 处 · 改了 1 格，删了 1 行"; with a step of several places (changes.steps)
// "在“数据表”里用 3 步改了 312 处 · …".
function formatCheckupTableChanges(changes) {
  const steps = changes.steps || 0;
  return L(
    `在“数据表”里${steps ? `用 ${formatInteger(steps)} 步` : ""}改了 ${formatInteger(changes.count)} 处 · ${formatTableChangeParts(changes, "，")}`,
    `${enCount(changes.count, "change", "changes")} in Table${steps ? `, in ${enCount(steps, "step", "steps")}` : ""} · ${formatTableChangeParts(changes, ", ")}`
  );
}
const CHECKUP_SEE_CHANGES = Lp("查看改动", "See the changes");

// The report's overview: "在页面里改了 2 处（改了 1 格、删了 1 行），这份报告按改过的表写。"; changes.steps as above.
function formatReportTableChanges(changes) {
  const steps = changes.steps || 0;
  return L(
    `在页面里${steps ? `用 ${formatInteger(steps)} 步` : ""}改了 ${formatInteger(changes.count)} 处（${formatTableChangeParts(changes, "、")}），这份报告按改过的表写。`,
    `${enCount(changes.count, "change was", "changes were")} made in the page${steps ? ` in ${enCount(steps, "step", "steps")}` : ""} (${formatTableChangeParts(changes, ", ")}); this report uses the changed table.`
  );
}

// The sidebar's 改动 row: "2 处".
function formatSidebarTableChanges(count) {
  return L(`${formatInteger(count)} 处`, formatInteger(count));
}

// R38: the import message shown again (back from 换一个文件) is about the file as it was read.
const IMPORT_STATUS_AGAIN = Lp("读文件时：", "When the file was read: ");

// ⑩ (spec 5.5): the dialog before another file replaces changes not exported. count: the changes in
// the 数据 module (more than 0: the dialog is only asked with one).
function formatLeaveWarning(count) {
  return L(`改动还没导出：在“数据表”里改了 ${formatInteger(count)} 处，换文件后会丢。`, `The changes are not exported: ${enCount(count, "change", "changes")} in Table will be lost when another file is opened.`);
}
const LEAVE_EXPORT_FAILED = Lp("没有导出，改动还在。可以选“不要了，继续”或“取消”。", "Nothing was exported; the changes are still here. Choose “Discard and continue” or “Cancel”.");
const LEAVE_DIALOG_FIRST = Lp("先处理上面的对话框", "First answer the dialog above.");

// v3.4.1: on top of the quality page and the report's quality part while rows are left out: the
// checks below leave them out (v3.1.0 to v3.4.0 said they covered the whole file). lines: their file
// rows in row order (at most 20 named, then 等 / and more); none are named when one has no file row.
const QUALITY_SCOPE_LINE_LIMIT = 20;

// ⑨ (spec 5.3, R40): with deleted rows, they are named and the rows left out are counted:
// "下面的检查不含删掉的 3 行（第 6、7、8 行）和不计入分析的 12 行。"
function formatQualityExcludedScope(excludedCount, lines = [], deletedCount = 0, deletedLines = []) {
  if (!excludedCount && !deletedCount) return "";
  const named = (count, rowLines) => {
    const known = rowLines.length > 0 && rowLines.every((line) => line !== null);
    const shown = known ? rowLines.slice(0, QUALITY_SCOPE_LINE_LIMIT) : [];
    return { known, shown, more: known && rowLines.length > shown.length };
  };
  if (deletedCount) {
    const { known: deletedKnown, shown: deletedShown, more: deletedMore } = named(deletedCount, deletedLines);
    return L(
      `下面的检查不含删掉的 ${formatInteger(deletedCount)} 行${deletedKnown ? `（第 ${deletedShown.join("、")} 行${deletedMore ? "等" : ""}）` : ""}${excludedCount ? `和不计入分析的 ${formatInteger(excludedCount)} 行` : ""}。`,
      `The checks below leave out the ${enCount(deletedCount, "deleted row", "deleted rows")}${deletedKnown ? ` (${formatEnglishRows(deletedShown, deletedMore)})` : ""}${excludedCount ? ` and the ${enCount(excludedCount, "row", "rows")} excluded from analysis` : ""}.`
    );
  }
  const { known, shown, more } = named(excludedCount, lines);
  return L(
    `下面的检查不含不计入分析的 ${formatInteger(excludedCount)} 行${known ? `（第 ${shown.join("、")} 行${more ? "等" : ""}）` : ""}。`,
    `The checks below leave out the ${enCount(excludedCount, "row", "rows")} excluded from analysis${known ? ` (${formatEnglishRows(shown, more)})` : ""}.`
  );
}

// The totals subsection's note once they are left out (SUSPECTED_TOTAL_NOTE before).
function formatSuspectedTotalExcludedNote(count) {
  return L(
    `这 ${formatInteger(count)} 行已不计入分析：统计不再包含${count > 1 ? "它们" : "它"}。`,
    `${enCount(count, "row is", "rows are")} excluded from analysis: stats no longer include ${count > 1 ? "them" : "it"}.`
  );
}

// Suspected totals whose every match covers one row only (they may be ordinary rows).
function formatSingleRowTotals(count) {
  if (!count) return "";
  return L(
    `其中 ${formatInteger(count)} 行只等于上面一行，可能不是合计行，先点“查看”确认。`,
    count === 1
      ? "1 of them equals only the row above and may not be a total row; click “View” to check first."
      : `${formatInteger(count)} of them equal only the row above and may not be total rows; click “View” to check first.`
  );
}

// Labelled rows that are not suspected totals; only when a numeric column was checked.
function formatUnmatchedTotalLabels(labelCount, totalCount, checked) {
  if (!checked || labelCount <= totalCount) return "";
  const extra = labelCount - totalCount;
  return L(
    `另有 ${formatInteger(extra)} 行也带这类字样，但数字对不上，没有列出。`,
    extra === 1
      ? "1 more row also has such a word, but its numbers do not add up, so it is not listed."
      : `${formatInteger(extra)} more rows also have such words, but their numbers do not add up, so they are not listed.`
  );
}

// The two sentences under the suspected totals, page and report alike: extras is
// { singleRow, labelRows, checked } (getSuspectedTotalExtras()), or null for an old snapshot.
function formatSuspectedTotalExtras(extras, totalCount) {
  if (!extras) return [];
  return [formatSingleRowTotals(extras.singleRow), formatUnmatchedTotalLabels(extras.labelRows, totalCount, extras.checked)].filter(Boolean);
}

// The last line of the report's 数据规模: { suspectedTotal: { count, lines }, duplicateRows: { count, lines } }
// (buildReportExclusions()). At most REPORT_EXCLUSION_LINE_LIMIT file rows, then 等; lines is
// null when a row has no file row number, and the brackets are left out.
const REPORT_EXCLUSION_LINE_LIMIT = 20;

function formatReportExclusions(exclusions) {
  if (!exclusions) return "";
  const parts = ["suspectedTotal", "duplicateRows"].map((kind) => {
    const item = exclusions[kind];
    if (!item?.count) return "";
    const listed = Array.isArray(item.lines) && item.lines.length;
    const more = listed && item.count > item.lines.length;
    return L(
      `${Lpick(EXCLUSION_KIND_LABELS[kind])} ${formatInteger(item.count)} 行${listed ? `（第 ${item.lines.join("、")} 行${more ? "等" : ""}）` : ""}`,
      `${enCount(item.count, ...EXCLUSION_KIND_NOUNS[kind])}${listed ? ` (${formatEnglishRows(item.lines, more)})` : ""}`
    );
  }).filter(Boolean);
  if (!parts.length) return "";
  return L(
    `不计入分析：${parts.join("、")}${formatReportExclusionOverlap(exclusions)}。`,
    `Excluded from analysis: ${parts.join(", ")}${formatReportExclusionOverlap(exclusions)}.`
  );
}

// Rows of both kinds are counted in each: then "，共 N 行（第 7 行两类都是）", N the rows left out.
// exclusions.overlap is { count, lines } (lines null without file rows), or null without overlap.
function formatReportExclusionOverlap({ suspectedTotal, duplicateRows, overlap }) {
  if (!overlap?.count) return "";
  const total = (suspectedTotal?.count || 0) + (duplicateRows?.count || 0) - overlap.count;
  const listed = Array.isArray(overlap.lines) && overlap.lines.length;
  const more = listed && overlap.count > overlap.lines.length;
  return L(
    `，共 ${formatInteger(total)} 行${listed ? `（第 ${overlap.lines.join("、")} 行${more ? "等" : ""}两类都是）` : ""}`,
    `, ${enCount(total, "row", "rows")} in all${listed ? ` (${formatEnglishRows(overlap.lines, more)} ${overlap.lines.length === 1 && !more ? "is" : "are"} both)` : ""}`
  );
}

// The repeated-rows line before they are left out, when a clean ID column tells the records apart.
function formatDuplicateIncludedNote(count) {
  return L(
    `重复行里多出来的 ${formatInteger(count)} 行目前仍计入分析。`,
    `${enCount(count, "extra copy", "extra copies")} of duplicate rows still ${count === 1 ? "counts" : "count"} in the analysis.`
  );
}

function formatDuplicateExcludedNote(count) {
  return L(`多出来的 ${formatInteger(count)} 行已不计入分析。`, `${enCount(count, "extra copy is", "extra copies are")} excluded from analysis.`);
}

// The bar on top of the statistics: the rows in analysis that are still suspected totals or extra
// repeated rows. Empty when there are none.
const GO_TO_CHECKUP_LABEL = Lp("去体检结果处理", "Deal with them in Checkup");

function formatAnalysisContainsNote(totalCount, duplicateCount) {
  if (!totalCount && !duplicateCount) return "";
  return L(
    `这些数里算进了 ${[totalCount ? `${formatInteger(totalCount)} 行像是合计的行` : "", duplicateCount ? `${formatInteger(duplicateCount)} 行重复的行` : ""].filter(Boolean).join("、")}。`,
    `These figures count ${[totalCount ? enCount(totalCount, "possible total row", "possible total rows") : "", duplicateCount ? enCount(duplicateCount, "duplicate row", "duplicate rows") : ""].filter(Boolean).join(" and ")}.`
  );
}

// ---- v4.2.0 ③: the statistics page, a card for each column ----
const STATISTICS_TYPE_ALL = Lp("全部", "All");
const STATISTICS_LABELS = Object.freeze({
  sum: Lp("合计", "Total"),
  mean: Lp("平均", "Average"),
  median: Lp("中位数", "Median"),
  min: Lp("最小", "Lowest"),
  max: Lp("最大", "Highest"),
  noSum: Lp("数太大，算不出合计", "Too large to add up"),
  to: Lp("到", "to"),
  noRepeats: Lp("没有重复", "No repeats"),
  collapse: Lp("收起", "Show less"),
  noRows: Lp("没有可以算的行。", "No rows to work with."),
  noCards: Lp("没有可以统计的列。", "No columns to show."),
  noFields: Lp("没有找到这样的列", "No columns found")
});

// “算进了第 44 行“合计”，去掉后是 ” and the number after it is drawn bold. totals: the suspected total rows with a
// number in the column ([{ line, label }]).
function formatStatisticsTotalsNote(totals) {
  const [{ line, label }] = totals;
  if (totals.length === 1 && line !== null && line !== undefined) {
    return L(`算进了第 ${line} 行“${label}”，去掉后是 `, `Counts row ${line} “${label}”; without it: `);
  }
  return L(`算进了 ${formatInteger(totals.length)} 行像是合计的行，去掉后是 `, `Counts ${enCount(totals.length, "possible total row", "possible total rows")}; without ${totals.length === 1 ? "it" : "them"}: `);
}

function formatStatisticsOutside(kind, count) {
  return kind === "high"
    ? L(`偏大 ${formatInteger(count)} 格`, `${formatInteger(count)} high`)
    : L(`偏小 ${formatInteger(count)} 格`, `${formatInteger(count)} low`);
}

// The last line of a card. kind: numeric, date or id. “41 格有数字，1 格认不出：N/A，1 格是空的”.
function formatStatisticsCells(kind, { count, invalidCount = 0, blankCount, samples = [] }) {
  const noun = { numeric: L("数字", "number"), date: L("日期", "date"), id: L("内容", "value") }[kind];
  if (!count && !invalidCount) return blankCount ? formatStatisticsAllBlank(blankCount) : Lpick(STATISTICS_LABELS.noRows);
  const examples = samples.length ? L(`：${samples.join("、")}`, `: ${samples.join(", ")}`) : "";
  const blank = blankCount ? formatStatisticsBlank(blankCount) : "";
  const parts = [];
  if (count) {
    parts.push(invalidCount || blankCount
      ? L(`${formatInteger(count)} 格有${noun}`, `${enCount(count, "cell has", "cells have")} ${count === 1 ? `a ${noun}` : `${noun}s`}`)
      : L(`${formatInteger(count)} 格都有${noun}`, count === 1 ? `The 1 cell has a ${noun}` : `All ${formatInteger(count)} cells have ${noun}s`));
  }
  if (invalidCount) {
    parts.push((count ? L(`${formatInteger(invalidCount)} 格认不出`, `${formatInteger(invalidCount)} not recognized`) : formatFieldTypeFailures({ count: invalidCount, all: true })) + examples);
  }
  if (blank) parts.push(blank);
  return parts.join(L("，", ", "));
}

function formatStatisticsBlank(count) {
  return L(`${formatInteger(count)} 格是空的`, `${formatInteger(count)} blank`);
}

function formatStatisticsAllBlank(count) {
  return L(`${formatInteger(count)} 格都是空的`, count === 1 ? "The 1 cell is blank" : `All ${formatInteger(count)} cells are blank`);
}

function formatStatisticsKinds(distinctCount, blankCount) {
  return [L(`${formatInteger(distinctCount)} 种`, enCount(distinctCount, "value", "values")), blankCount ? formatStatisticsBlank(blankCount) : ""].filter(Boolean).join(L("，", ", "));
}

// 看前 10 种, or 看全部 6 种 when ten show them all.
function formatStatisticsMore(distinctCount) {
  return distinctCount > 10 ? L("看前 10 种", "Show the top 10") : L(`看全部 ${formatInteger(distinctCount)} 种`, `Show all ${formatInteger(distinctCount)}`);
}

function formatStatisticsIds(count) {
  return L(`个不同的编号，一共 ${formatInteger(count)} 格`, `different IDs in ${enCount(count, "cell", "cells")}`);
}

function formatStatisticsRepeat(count) {
  return L(`出现 ${formatInteger(count)} 次`, enCount(count, "time", "times"));
}

function formatStatisticsMoreRepeats(count) {
  return L(`另有 ${formatInteger(count)} 个编号重复`, `${enCount(count, "more ID repeats", "more IDs repeat")}`);
}

// A day (counted from 1970-01-01) as written in the cards; of a column of years only, its year.
function formatStatisticsDay(day, yearOnly = false) {
  const text = new Date(day * 86400000).toISOString().slice(0, 10);
  return yearOnly ? text.slice(0, 4) : text;
}

function formatStatisticsSpan({ first, last, days }, yearOnly) {
  if (yearOnly) {
    const years = Number(formatStatisticsDay(last, true)) - Number(formatStatisticsDay(first, true));
    return years ? L(`最早到最晚，相差 ${formatInteger(years)} 年`, `First to last, ${enCount(years, "year", "years")} apart`) : L("都是同一年", "All in one year");
  }
  return days ? L(`最早到最晚，相差 ${formatInteger(days)} 天`, `First to last, ${enCount(days, "day", "days")} apart`) : L("都是同一天", "All on one day");
}

const ENGLISH_MONTHS = Object.freeze(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);

// The name of a period of readDateColumn(): a day, a month (years × 12 + month) or a year. short: under its bar.
function formatStatisticsPeriod(unit, period, short = false) {
  if (unit === "day") return formatStatisticsDay(period);
  if (unit === "year") return short ? String(period) : L(`${period} 年`, String(period));
  const year = Math.floor(period / 12);
  const month = period - year * 12;
  if (short) return L(`${month + 1} 月`, ENGLISH_MONTHS[month].slice(0, 3));
  return L(`${year} 年 ${month + 1} 月`, `${ENGLISH_MONTHS[month]} ${year}`);
}

function formatStatisticsBusiestLabel(unit) {
  return L(`最多的一${{ day: "天", month: "个月", year: "年" }[unit]}`, `Busiest ${unit}`);
}

// “2025 年 6 月，10 行”; two periods that tie are both named, more are counted.
function formatStatisticsBusiest({ unit, busiest, busiestCount }) {
  const rows = L(`${formatInteger(busiestCount)} 行`, enCount(busiestCount, "row", "rows"));
  if (busiest.length > 2) {
    return L(
      `有 ${formatInteger(busiest.length)} ${{ day: "天", month: "个月", year: "年" }[unit]}并列，各 ${rows}`,
      `${formatInteger(busiest.length)} ${unit}s tie, ${rows} each`
    );
  }
  const names = busiest.map((period) => formatStatisticsPeriod(unit, period)).join(L("、", " and "));
  return busiest.length === 2 ? L(`${names}，各 ${rows}`, `${names}, ${rows} each`) : L(`${names}，${rows}`, `${names}, ${rows}`);
}

function formatStatisticsShown(shown, total) {
  return L(`显示了 ${formatInteger(shown)} / ${formatInteger(total)} 列`, `${formatInteger(shown)} of ${formatInteger(total)} columns shown`);
}

function formatStatisticsShowMore(count) {
  return L(`再显示 ${formatInteger(count)} 列`, `Show ${formatInteger(count)} more`);
}

// Under the report's table of the number columns.
function formatReportTotalsCounted(count, lines) {
  const named = lines && lines.length ? L(`（第 ${lines.map((line) => formatInteger(line)).join("、")} 行${count > lines.length ? "等" : ""}）`, ` (${lines.length === 1 ? "row" : "rows"} ${lines.map((line) => formatInteger(line)).join(", ")}${count > lines.length ? " and more" : ""})`) : "";
  return L(`这些数里算进了 ${formatInteger(count)} 行像是合计的行${named}。`, `These figures count ${enCount(count, "possible total row", "possible total rows")}${named}.`);
}

// The message of a click: { kind, on, rows, changed, before, after } (state.lastExclusion).
// "N 行" counts only the rows this click left out or brought back.
function formatExclusionMessage({ kind, on, rows, changed, before, after }) {
  const otherKind = kind === "duplicateRows" ? "suspectedTotal" : "duplicateRows";
  const label = EXCLUSION_KIND_LABELS[kind][0];
  const other = EXCLUSION_KIND_LABELS[otherKind][0];
  const [one, many] = EXCLUSION_KIND_NOUNS[kind];
  const otherMany = EXCLUSION_KIND_NOUNS[otherKind][1];
  const counted = L(`参与分析的行 ${formatInteger(before)} → ${formatInteger(after)}`, `rows in analysis ${formatInteger(before)} → ${formatInteger(after)}`);
  const still = L(`参与分析的行仍是 ${formatInteger(after)}`, `rows in analysis still ${formatInteger(after)}`);
  if (on) {
    if (changed) return L(`已把 ${formatInteger(changed)} 行${label}设为不计入分析，${counted}。`, `Excluded ${enCount(changed, one, many)} from analysis; ${counted}.`);
    if (kind === "duplicateRows") {
      return L(
        `多出来的 ${formatInteger(rows)} 行已经作为${other}不计入分析，${still}。`,
        `${rows === 1 ? "The 1 extra copy is" : `The ${formatInteger(rows)} extra copies are`} already excluded as ${otherMany}; ${still}.`
      );
    }
    return L(
      `这 ${formatInteger(rows)} 行${label}已经作为${other}不计入分析，${still}。`,
      `${rows === 1 ? `This 1 ${one} is` : `These ${formatInteger(rows)} ${many} are`} already excluded as ${otherMany}; ${still}.`
    );
  }
  if (changed) {
    return L(
      `已撤销：${formatInteger(changed)} 行${label}重新计入分析，${counted}。`,
      `Undone: ${enCount(changed, one, many)} ${changed === 1 ? "counts" : "count"} in the analysis again; ${counted}.`
    );
  }
  return L(
    `已撤销：这 ${formatInteger(rows)} 行仍作为${other}不计入分析，${still}。`,
    `Undone: ${rows === 1 ? "this 1 row is" : `these ${formatInteger(rows)} rows are`} still excluded as ${otherMany}; ${still}.`
  );
}

function formatFormulaErrorCount(items) {
  return items.reduce((sum, item) => sum + item.count, 0);
}

// The status bar's sentence after an import, or "".
function formatFormulaErrorStatus(items) {
  if (!items.length) return "";
  const count = formatFormulaErrorCount(items);
  return L(
    `发现 ${formatInteger(count)} 个公式错误单元格，已按空值处理，详情见“数据质量”。`,
    `Found ${enCount(count, "formula error cell", "formula error cells")}, treated as blank; see Data quality.`
  );
}

// The folded import message (v3.0.0): count is how many of the header, total and formula
// error sentences the message carries.
function formatStatusNoteSummary(sourceName, count) {
  return L(`${sourceName} 已载入，有 ${formatInteger(count)} 条说明`, `${sourceName} loaded, ${enCount(count, "note", "notes")}`);
}

// ---- v3.4.0: the checkup (体检结果) ----
// The names of the eight kinds, as the quality page and the problem rows name them.
const CHECKUP_KIND_NAMES = Object.freeze({
  suspectedTotal: Lp("疑似合计 / 小计行", "Possible total or subtotal rows"),
  duplicateRows: Lp("整行重复", "Duplicate rows"),
  formulaError: Lp("公式错误", "Formula errors"),
  conversion: Lp("认不出的数字或日期", "Numbers or dates not recognized"),
  placeholder: Lp("像是空值的写法", "Values that may mean blank"),
  dateStyle: Lp("日期写法混用", "Mixed date formats"),
  lookAlike: Lp("同一个值，写法不一样", "Same value, written differently"),
  parseWarnings: Lp("读取时有疑问", "Reading issues"),
  multi: Lp("同时有几类问题", "Several kinds of problems"),
  clean: Lp("没有发现问题", "No problems found")
});

function formatCheckupRows(count) {
  return L(`${formatInteger(count)} 行`, enCount(count, "row", "rows"));
}

// The big number's words: 行需要处理 / rows need attention (formatCheckupClean() when there are none).
function formatCheckupTotalLabel(count) {
  return L("行需要处理", count === 1 ? "row needs attention" : "rows need attention");
}

// One segment of the bar: 疑似合计 / 小计行 1 行.
function formatCheckupSegment(kind, count) {
  return `${Lpick(CHECKUP_KIND_NAMES[kind])} ${formatCheckupRows(count)}`;
}

// The legend under the bar: [label, rows, multi] per item.
function formatCheckupLegend(summary) {
  return [
    ...(summary.rowCount ? [[L("需要处理", "Need attention"), summary.rowCount, false]] : []),
    ...(summary.multiRows ? [[L("其中同时有几类问题", "Several kinds of problems"), summary.multiRows, true]] : []),
    [Lpick(CHECKUP_KIND_NAMES.clean), summary.total - summary.rowCount, false]
  ];
}

// v3.4.0 commit 4: the cards. Each card's words come from these functions; the figures and the
// samples come from app/checkup.js (buildCheckupCards()).
function formatCheckupOverlap(rowCount) {
  return L(`同一行可能有几类问题，卡片上的行数相加会多于 ${formatInteger(rowCount)}`, `Some rows are in more than one card, so the cards add up to more than ${formatInteger(rowCount)}`);
}

function formatCheckupUnit(count) {
  return L("行", count === 1 ? "row" : "rows");
}

const CHECKUP_AFFECTS_TAG = Lp("影响统计结果", "Changes the statistics");

function formatCheckupOthers(count) {
  return L(`其中 ${formatInteger(count)} 行还有别的问题`, count === 1 ? "1 of them also has other problems" : `${formatInteger(count)} of them also have other problems`);
}

// 第 12、19 行等 / rows 12, 19 and more; English without a capital (callers add one).
function formatCheckupLines(lines, more) {
  return L(
    `第 ${lines.join("、")} 行${more ? "等" : ""}`,
    `${lines.length === 1 && !more ? "row" : "rows"} ${lines.join(", ")}${more ? " and more" : ""}`
  );
}

function capitalizeFirst(text) {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

function formatCheckupTotalDetail(count) {
  return count === 1
    ? L("它被当成了一条普通数据，总和与平均值会偏大", "It counts as an ordinary row, so sums and averages come out too high")
    : L(`这 ${formatInteger(count)} 行被当成了普通数据，总和与平均值会偏大`, `These ${formatInteger(count)} rows count as ordinary rows, so sums and averages come out too high`);
}

// One group: 这两行内容完全相同 / 这 3 行…; several: 12 组内容完全相同的行：第 2、22、42、46 行等.
function formatCheckupDuplicateDetail(groupCount, groupSize, lines, more) {
  if (groupCount === 1) {
    return groupSize === 2
      ? L("这两行内容完全相同", "These two rows are exactly the same")
      : L(`这 ${formatInteger(groupSize)} 行内容完全相同`, `These ${formatInteger(groupSize)} rows are exactly the same`);
  }
  return L(`${formatInteger(groupCount)} 组内容完全相同的行：${formatCheckupLines(lines, more)}`, `${formatInteger(groupCount)} groups of identical rows: ${formatCheckupLines(lines, more)}`);
}

// “A”, “B” and “C”.
function formatEnglishList(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function formatCheckupFormulaDetail(fields, cellCount) {
  return L(
    `${fields.map((field) => `「${field}」`).join("")}里共 ${formatInteger(cellCount)} 格公式算出了错误，已按空值算，没有算进统计`,
    `${enCount(cellCount, "cell", "cells")} in ${formatEnglishList(fields.map((field) => `“${field}”`))} ${cellCount === 1 ? "holds a formula error, so it counts as blank and is" : "hold formula errors, so they count as blank and are"} left out of the statistics`
  );
}

// parts: [{ field, count, date, example }], the field with the most cells first.
function formatCheckupConversionDetail(parts) {
  const [first, ...rest] = parts;
  const enRest = rest.length ? `; ${rest.map((part) => `${formatInteger(part.count)} more in “${part.field}”`).join(", ")}` : "";
  return L(
    `「${first.field}」有 ${formatInteger(first.count)} 格读不成${first.date ? "日期" : "数字"}，像“${first.example}”，没有算进统计${rest.length ? `；${rest.map((part) => `「${part.field}」还有 ${formatInteger(part.count)} 格`).join("、")}` : ""}`,
    `${enCount(first.count, "cell", "cells")} in “${first.field}” cannot be read as ${first.count === 1 ? (first.date ? "a date" : "a number") : (first.date ? "dates" : "numbers")}, like “${first.example}”, so statistics leave ${first.count === 1 ? "it" : "them"} out${enRest}`
  );
}

// keys: the pending common spellings, in row order; failing: null, or { lines, more, key, date } for
// the cells that also fail their column's type.
function formatCheckupPlaceholderDetail(keys, failing) {
  const enKeys = keys.map((key) => (/[A-Za-z]/.test(key) ? key : `“${key}”`)).join(", ");
  // A spelling of Latin letters needs a space before the Chinese that follows it (N/A 常用).
  const zhSpace = /[A-Za-z0-9]$/.test(keys[keys.length - 1]) ? " " : "";
  return L(
    `${keys.map((key) => (/[A-Za-z]/.test(key) ? key : `「${key}」`)).join("、")}${zhSpace}常用来表示这一格是空的。${failing ? `${formatCheckupLines(failing.lines, failing.more)}的 ${failing.key} 现在认不出是${failing.date ? "日期" : "数字"}，确认后按空值算` : "确认后按空值算"}`,
    `${enKeys} usually ${keys.length === 1 ? "means" : "mean"} the cell is blank. ${failing ? `${failing.key} in ${formatCheckupLines(failing.lines, failing.more)} cannot be read as a ${failing.date ? "date" : "number"} yet; once confirmed it counts as blank` : "Once confirmed, they count as blank"}`
  );
}

// others: [{ field, count }] of further date columns.
function formatCheckupDateDetail(lines, more, mainCount, mainSample, others) {
  const enOthers = others.map((item) => `; “${item.field}” has ${formatInteger(item.count)} more`).join("");
  return L(
    `${formatCheckupLines(lines, more)}。其余 ${formatInteger(mainCount)} 行写成 ${mainSample} 这样${others.map((item) => `；「${item.field}」也有 ${formatInteger(item.count)} 行写法不一样`).join("")}`,
    `${capitalizeFirst(formatCheckupLines(lines, more))}. The other ${enCount(mainCount, "row looks", "rows look")} like ${mainSample}${enOthers}`
  );
}

// parts: [{ field, issue, example }]; issue one of case, compat, invisible, innerSpace,
// edgeEnd, edgeStart, edgeBoth, invisibleOnly. moreFields: the look-alike columns not named.
const CHECKUP_LOOK_ALIKE_ISSUES = Lp({
  case: (field, example) => `「${field}」大小写不一（如「${example}」）`,
  compat: (field, example) => `「${field}」全角半角混用（如「${example}」）`,
  invisible: (field) => `「${field}」有看不见的字符`,
  innerSpace: (field) => `「${field}」中间空格多少不一`,
  edgeEnd: (field) => `「${field}」后面多了空格`,
  edgeStart: (field) => `「${field}」前面多了空格`,
  edgeBoth: (field) => `「${field}」前后多了空格`,
  invisibleOnly: (field) => `「${field}」有只含看不见字符的格`,
  join: "；",
  more: (count) => `；还有 ${count} 列有类似情况`,
  end: "，分组和 VLOOKUP 可能对不上"
}, {
  case: (field, example) => `“${field}” mixes upper and lower case, like “${example}”`,
  compat: (field, example) => `“${field}” mixes full-width and half-width forms, like “${example}”`,
  invisible: (field) => `“${field}” has invisible characters`,
  innerSpace: (field) => `“${field}” has spaces inside that differ`,
  edgeEnd: (field) => `“${field}” has extra spaces at the end`,
  edgeStart: (field) => `“${field}” has extra spaces at the start`,
  edgeBoth: (field) => `“${field}” has extra spaces`,
  invisibleOnly: (field) => `“${field}” has cells of only invisible characters`,
  join: "; ",
  more: (count) => `; ${count === 1 ? "1 more column has similar issues" : `${count} more columns have similar issues`}`,
  end: ", so groups and VLOOKUP may not match"
});

function formatCheckupLookAlikeDetail(parts, moreFields) {
  const words = Lpick(CHECKUP_LOOK_ALIKE_ISSUES);
  return `${parts.map((part) => words[part.issue](part.field, part.example)).join(words.join)}${moreFields ? words.more(moreFields) : ""}${words.end}`;
}

// headerCount: the header's columns when every issue is a row with too few columns, else null.
function formatCheckupReadingDetail(rowCount, headerCount) {
  if (headerCount === null) {
    return L(`这 ${formatInteger(rowCount)} 行读取时有疑问，查看时每一行都有说明`, `${enCount(rowCount, "row has", "rows have")} reading issues; each has its note when you view it`);
  }
  return rowCount === 1
    ? L(`这一行的列数少于表头（表头有 ${formatInteger(headerCount)} 列），缺少的格按空值处理`, `This row has fewer columns than the header (${formatInteger(headerCount)}); the missing cells count as blank`)
    : L(`这 ${formatInteger(rowCount)} 行的列数少于表头（表头有 ${formatInteger(headerCount)} 列），缺少的格按空值处理`, `These ${formatInteger(rowCount)} rows have fewer columns than the header (${formatInteger(headerCount)}); the missing cells count as blank`);
}

function formatCheckupColumns(count) {
  return L(`只有 ${formatInteger(count)} 列`, `${enCount(count, "column", "columns")} only`);
}

// v4.1.0 ① (spec 1.1): a card's left button, which opens the 数据 module at its places. one: the card
// has a single place (a cell, or a row for the kinds of whole rows).
const CHECKUP_ROW_KINDS = new Set(["suspectedTotal", "duplicateRows", "parseWarnings"]);

function formatCheckupOneByOne(kind, one) {
  if (one) return CHECKUP_ROW_KINDS.has(kind) ? L("去看这一行", "View this row") : L("去改这一格", "Fix this cell");
  return kind === "parseWarnings" ? L("逐个看", "View one by one") : L("逐个改", "Fix one by one");
}

// The left button for a screen reader: its words and the card's kind.
function formatCheckupOneByOneLabel(kind, one) {
  return L(`${formatCheckupOneByOne(kind, one)}：${Lpick(CHECKUP_KIND_NAMES[kind])}`, `${formatCheckupOneByOne(kind, one)}: ${Lpick(CHECKUP_KIND_NAMES[kind])}`);
}

// v4.1.0 ③ (spec 2.1, U1): a card's right button that opens the 一起改 panel, without a number (the panel
// says how many), and its words for a screen reader.
const CHECKUP_BATCH_ACTION = Lp("一起改…", "Fix all…");

function formatCheckupBatchLabel(kind) {
  return L(`一起改：${Lpick(CHECKUP_KIND_NAMES[kind])}`, `Fix all: ${Lpick(CHECKUP_KIND_NAMES[kind])}`);
}

function formatCheckupExclude(count) {
  return L(`多出来的 ${formatInteger(count)} 行不计入分析`, `Exclude the ${formatInteger(count)} extra ${count === 1 ? "row" : "rows"}`);
}

// v3.4.1: the suspected-total card's action (and the button of the viewer's strip for totals).
function formatCheckupExcludeTotals(count) {
  return count === 1
    ? L("这一行不计入分析", "Exclude this row")
    : L(`这 ${formatInteger(count)} 行不计入分析`, `Exclude these ${formatInteger(count)} rows`);
}

// v3.4.1: the strip above the problem rows of 疑似合计 (kind suspectedTotal) or 整行重复: what leaving
// these rows out does. count: the rows the button leaves out.
function formatViewerExclusion(kind, count) {
  const one = count === 1;
  const effect = L(`统计不再算${one ? "它" : "它们"}，原表不变。`, `the statistics stop counting ${one ? "it" : "them"}, and the file stays as it is.`);
  if (kind === "suspectedTotal") {
    return L(
      `这 ${formatInteger(count)} 行可以不计入分析：${effect}`,
      `${one ? "This row" : `These ${formatInteger(count)} rows`} can be excluded from analysis: ${effect}`
    );
  }
  return L(
    `多出来的 ${formatInteger(count)} 行可以不计入分析：${effect}`,
    `${one ? "The extra row" : `The ${formatInteger(count)} extra rows`} can be excluded from analysis: ${effect}`
  );
}

// v3.4.1: the strip once the rows are left out (a 撤销 button follows): their file rows, at most
// 20 (then 等 / and more), or only how many when one has no file row.
const VIEWER_EXCLUDED_LINE_LIMIT = 20;

function formatViewerExcluded(lines, count) {
  if (!lines.length || lines.some((line) => line === null)) {
    return L(`${formatInteger(count)} 行已不计入分析。`, `${enCount(count, "row is", "rows are")} excluded from analysis.`);
  }
  const shown = lines.slice(0, VIEWER_EXCLUDED_LINE_LIMIT);
  const more = lines.length > shown.length;
  return L(
    `第 ${shown.join("、")} 行${more ? "等" : ""}已不计入分析。`,
    `${lines.length === 1 ? "Row" : "Rows"} ${shown.join(", ")}${more ? " and more" : ""} ${lines.length === 1 ? "is" : "are"} excluded from analysis.`
  );
}

// Nothing needs attention (board orig-04's words).
function formatCheckupClean(rowCount) {
  return {
    title: L("没有发现需要处理的问题", "No problems need attention"),
    note: L(`${formatInteger(rowCount)} 行都检查过`, `${enCount(rowCount, "row", "rows")} checked`)
  };
}

// ---- v3.4.0 commit 5: 其他发现 and 查过的项目 ----
// The tag on the right of a finding.
const CHECKUP_FINDING_TAGS = Object.freeze({
  ids: Lp("编号重复", "Duplicate IDs"),
  blanks: Lp("空值", "Blanks"),
  check: Lp("值得核对", "Worth checking")
});

function formatCheckupOthersNote(rowCount) {
  return L(`不计入上面的 ${formatInteger(rowCount)} 行`, `Not counted in the ${enCount(rowCount, "row", "rows")} above`);
}

// Only used in the Chinese argument of L() (in English it is never shown).
function formatChineseFields(fields) {
  return L(fields.map((field) => `「${field}」`).join(""), "");
}

function formatEnglishFields(fields) {
  return formatEnglishList(fields.map((field) => `“${field}”`));
}

// 偏大 / 偏小 / 偏大或偏小 (R15: no 明显).
const CHECKUP_OUTLIER_WORDS = Lp({ high: "偏大的值", low: "偏小的值", both: "偏大或偏小的值" }, { high: "high", low: "low", both: "high or low" });

// Each finding: { title, note } in the current language from its figures (app/checkup.js).
const CHECKUP_FINDING_WORDS = Object.freeze({
  idDuplicate(item) {
    const lines = formatCheckupLines(item.lines.map(formatInteger), item.more);
    return {
      title: L(`「${item.field}」有 ${formatInteger(item.values)} 个值重复出现`, item.values === 1 ? `1 value repeats in “${item.field}”` : `${formatInteger(item.values)} values repeat in “${item.field}”`),
      note: item.duplicateRows ? L(`就是整行重复的${lines}`, `the duplicate ${lines}`) : L(`在${lines}`, `in ${lines}`)
    };
  },
  emptyColumns(item) {
    const one = item.fields.length === 1;
    return {
      title: L(`${formatChineseFields(item.fields)}整列为空`, `${formatEnglishFields(item.fields)} ${one ? "is" : "are"} blank in every row`),
      note: L(
        `${formatInteger(item.rows)} 行都没有填${item.blanksBelow ? `，下面的空值不算${one ? "它" : "这些列"}` : ""}`,
        `${item.rows === 1 ? "the 1 row has no value" : `none of the ${formatInteger(item.rows)} rows has a value`}${item.blanksBelow ? "; not counted in the blanks below" : ""}`
      )
    };
  },
  blanks(item) {
    let note;
    if (item.totalLines) {
      const lines = formatCheckupLines(item.totalLines.map(formatInteger), false);
      note = L(`都在${lines}疑似合计行上`, `all on the possible total ${lines}`);
    } else if (item.top.length === 1) {
      note = L(`都在「${item.top[0].field}」里`, `all in “${item.top[0].field}”`);
    } else {
      const [first, second] = item.top;
      note = L(
        `最多的是「${first.field}」${formatInteger(first.count)} 个，其次「${second.field}」${formatInteger(second.count)} 个`,
        `most in “${first.field}” (${formatInteger(first.count)}), then “${second.field}” (${formatInteger(second.count)})`
      );
    }
    return { title: L(`空值 ${formatInteger(item.count)} 个`, enCount(item.count, "blank cell", "blank cells")), note };
  },
  maybe(item) {
    const note = L("可能就是正常内容，也可能表示没有填", "may be real content, or may mean blank");
    if (item.entries.length === 1) {
      const [{ field, key, count }] = item.entries;
      return {
        title: L(`「${field}」里有 ${formatInteger(count)} 个「${key}」`, count === 1 ? `1 cell in “${field}” says “${key}”` : `${formatInteger(count)} cells in “${field}” say “${key}”`),
        note
      };
    }
    const keys = [...new Set(item.entries.map((entry) => entry.key))];
    const columns = new Set(item.entries.map((entry) => entry.field)).size;
    const total = item.entries.reduce((sum, entry) => sum + entry.count, 0);
    return {
      title: L(
        `${formatInteger(columns)} 列里有 ${formatInteger(total)} 个${keys.map((key) => `「${key}」`).join("")}这类写法`,
        `${enCount(total, "cell", "cells")} in ${enCount(columns, "column", "columns")} say ${formatEnglishList(keys.map((key) => `“${key}”`))} or similar`
      ),
      note
    };
  },
  outliers(item) {
    // The word in the current language (the other argument of L() is not shown).
    const word = Lpick(CHECKUP_OUTLIER_WORDS)[item.direction];
    const zhWord = word;
    const enNoun = (count) => `unusually ${word} ${count === 1 ? "value" : "values"}`;
    const counts = item.parts.map((part) => part.count);
    let title;
    if (item.parts.length === 1) {
      title = L(`「${item.parts[0].field}」有 ${formatInteger(counts[0])} 个${zhWord}`, `${formatInteger(counts[0])} ${enNoun(counts[0])} in “${item.parts[0].field}”`);
    } else if (counts.every((count) => count === counts[0])) {
      const fields = item.parts.map((part) => part.field);
      title = L(`${formatChineseFields(fields)}各有 ${formatInteger(counts[0])} 个${zhWord}`, `${formatInteger(counts[0])} ${enNoun(counts[0])} each in ${formatEnglishFields(fields)}`);
    } else {
      title = L(
        `${item.parts.map((part) => `「${part.field}」${formatInteger(part.count)} 个`).join("、")}${zhWord}`,
        `${capitalizeFirst(enNoun(2))}: ${item.parts.map((part) => `${formatInteger(part.count)} in “${part.field}”`).join(", ")}`
      );
    }
    const note = item.totalRows
      ? L("都在疑似合计行上，不一定是错误", item.totalRows === 1 ? "all on the possible total row, not necessarily wrong" : "all on possible total rows, not necessarily wrong")
      : L("按四分位距规则找出，不一定是错误", "found with the IQR rule, not necessarily wrong");
    return { title, note };
  },
  labelMismatch(item) {
    const lines = formatCheckupLines(item.lines.map(formatInteger), item.more);
    const one = item.count === 1;
    return {
      title: L(`${lines}写着合计或小计`, `${capitalizeFirst(lines)} ${one ? "is labelled as a total" : "are labelled as totals"}`),
      note: L("数字和上面的行对不上，按普通数据算", one ? "its numbers do not add up to the rows above, so it counts as data" : "their numbers do not add up to the rows above, so they count as data")
    };
  },
  constant(item) {
    if (item.fields.length === 1) {
      const [{ field, value, missingCount }] = item.fields;
      return {
        title: L(`「${field}」整列只有一个值「${formatVisibleText(value)}」`, `“${field}” has one value only, “${formatVisibleText(value)}”`),
        note: missingCount
          ? L(`另有 ${formatInteger(missingCount)} 行是空值`, `${enCount(missingCount, "more row is", "more rows are")} blank`)
          : L("每一行都一样", "every row is the same")
      };
    }
    const names = item.fields.slice(0, 3).map((entry) => entry.field);
    const more = item.fields.length > 3;
    return {
      title: L(`${formatInteger(item.fields.length)} 列整列只有一个值`, `${formatInteger(item.fields.length)} columns have one value only`),
      note: L(`${formatChineseFields(names)}${more ? "等" : ""}`, `${formatEnglishFields(names)}${more ? " and more" : ""}`)
    };
  },
  numericLooking(item) {
    if (item.items.length === 1) {
      const [{ field, valueCount, numericCount }] = item.items;
      return {
        title: L(`「${field}」大多是数字，但按文本算`, `“${field}” is mostly numbers but counts as text`),
        note: L(`${formatInteger(valueCount)} 个值里有 ${formatInteger(numericCount)} 个能读成数字`, `${formatInteger(numericCount)} of ${enCount(valueCount, "value", "values")} can be read as numbers`)
      };
    }
    const names = item.items.slice(0, 3).map((entry) => entry.field);
    const more = item.items.length > 3;
    return {
      title: L(`${formatInteger(item.items.length)} 列大多是数字，但按文本算`, `${formatInteger(item.items.length)} columns are mostly numbers but count as text`),
      note: L(`${formatChineseFields(names)}${more ? "等" : ""}`, `${formatEnglishFields(names)}${more ? " and more" : ""}`)
    };
  },
  unitConflict(item) {
    if (item.items.length === 1) {
      const [{ field, units }] = item.items;
      return {
        title: L(`「${field}」里有几种单位`, `“${field}” mixes units`),
        note: L(`${units.join("、")}，没有按单位读取`, `${units.join(", ")}, so no unit is applied`)
      };
    }
    const names = item.items.slice(0, 3).map((entry) => entry.field);
    const more = item.items.length > 3;
    return {
      title: L(`${formatInteger(item.items.length)} 列里有几种单位`, `${formatInteger(item.items.length)} columns mix units`),
      note: L(`${formatChineseFields(names)}${more ? "等" : ""}`, `${formatEnglishFields(names)}${more ? " and more" : ""}`)
    };
  }
});

// The tag of each kind of finding.
// v4.1.0 ① (spec 1.1): after the gray kind, where the finding goes; 值得核对 is to be checked.
const CHECKUP_FINDING_GO = Object.freeze({
  fix: Lp("去处理", "Fix"),
  check: Lp("去核对", "Check")
});

const CHECKUP_FINDING_TAG_OF = Object.freeze({
  idDuplicate: "ids", emptyColumns: "blanks", blanks: "blanks", maybe: "check", outliers: "check",
  labelMismatch: "check", constant: "check", numericLooking: "check", unitConflict: "check"
});

// 查过的项目 (R21): [[title, note]] from { excluded, numeric, dates: [{ field, sample }] }.
function formatCheckupCheckedItems(data) {
  const items = [[
    L("没有疑似合计行和整行重复，也没有公式错误", "No possible totals, duplicate rows or formula errors"),
    L(
      `每一行都和其他行比较过${data.deleted ? `，删掉的 ${formatInteger(data.deleted)} 行除外` : ""}${data.excluded ? `，另有 ${formatInteger(data.excluded)} 行不计入分析` : ""}`,
      `every row compared with the others${data.deleted ? `, except the ${enCount(data.deleted, "deleted row", "deleted rows")}` : ""}${data.excluded ? (data.excluded === 1 ? "; 1 more row is left out of the analysis" : `; ${formatInteger(data.excluded)} more rows are left out of the analysis`) : ""}`
    )
  ]];
  const dates = data.dates;
  const dateNote = dates.length === 1
    ? L(`「${dates[0].field}」全部是 ${dates[0].sample} 这种写法`, `“${dates[0].field}” is always like ${dates[0].sample}`)
    : L(`${formatInteger(dates.length)} 个日期列各自只有一种写法`, `each of the ${formatInteger(dates.length)} date columns uses one format`);
  if (data.numeric && dates.length) items.push([L("数字和日期都读得出，日期写法一致", "Numbers and dates all read, one date format per column"), dateNote]);
  else if (data.numeric) items.push([L("数字都读得出", "Numbers all read"), L(`${formatInteger(data.numeric)} 个数字列`, enCount(data.numeric, "number column", "number columns"))]);
  else if (dates.length) items.push([L("日期都读得出，写法一致", "Dates all read, one format per column"), dateNote]);
  items.push([
    // R21 item 3, reworded by the user: the card name 像是空值的写法 instead of N/A, NULL (basic:2555).
    L("没有要确认的像是空值的写法，也没有写法不一样的值", "No values that may mean blank to confirm, and no values written differently"),
    L("包括多余的空格、大小写和全角半角的不同", "including extra spaces, upper and lower case, and full-width forms")
  ]);
  return items;
}

// ---- v3.4.0 commit 6: the toast and 已处理 (G) ----
// Facts of rows left out (app/checkup.js checkupExclusionFacts()): { count, lines, more, groups, kept }; lines
// are file rows (numbers, the first five), empty without row numbers; groups and kept (the kept
// row's file row or null) for duplicate rows only. Rows are named when there are at most five.
const checkupNamesRows = (facts) => facts.lines.length > 0 && !facts.more;

function formatCheckupRowsChange(before, after) {
  return L(`需要处理的行从 ${formatInteger(before)} 变成 ${formatInteger(after)}。`, `Rows that need attention went from ${formatInteger(before)} to ${formatInteger(after)}.`);
}

// The toast after rows were left out (on) or brought back.
function formatCheckupExclusionToast(kind, facts, on) {
  const lines = facts.lines.map(formatInteger);
  const one = facts.count === 1;
  if (kind === "suspectedTotal") {
    if (!checkupNamesRows(facts)) {
      const count = formatInteger(facts.count);
      const rows = enCount(facts.count, "possible total row", "possible total rows");
      return on
        ? L(`${count} 行疑似合计行不再计入分析。`, `${rows} ${one ? "is" : "are"} now left out of the analysis.`)
        : L(`${count} 行疑似合计行重新计入分析。`, `${rows} ${one ? "counts" : "count"} in the analysis again.`);
    }
    const rows = one ? `Row ${lines[0]} (a total)` : `Rows ${lines.join(", ")} (totals)`;
    return on
      ? L(`第 ${lines.join("、")} 行（合计）不再计入分析。`, `${rows} ${one ? "is" : "are"} now left out of the analysis.`)
      : L(`第 ${lines.join("、")} 行（合计）重新计入分析。`, `${rows} ${one ? "counts" : "count"} in the analysis again.`);
  }
  if (facts.groups === 1 && checkupNamesRows(facts) && facts.kept !== null) {
    const kept = formatInteger(facts.kept);
    const enRows = one ? `Row ${lines[0]} (the repeated one)` : `Rows ${lines.join(", ")} (the repeated ones)`;
    if (one) {
      return on
        ? L(`第 ${lines[0]} 行（重复的那一行）不再计入分析，第 ${kept} 行保留。`, `${enRows} is now left out of the analysis; row ${kept} stays.`)
        : L(`第 ${lines[0]} 行（重复的那一行）重新计入分析。`, `${enRows} counts in the analysis again.`);
    }
    return on
      ? L(`第 ${lines.join("、")} 行（重复的行）不再计入分析，第 ${kept} 行保留。`, `${enRows} are now left out of the analysis; row ${kept} stays.`)
      : L(`第 ${lines.join("、")} 行（重复的行）重新计入分析。`, `${enRows} count in the analysis again.`);
  }
  const count = formatInteger(facts.count);
  const rows = `The ${enCount(facts.count, "extra duplicate row", "extra duplicate rows")}`;
  return on
    ? L(`多出来的 ${count} 行重复行不再计入分析，每组保留第一行。`, `${rows} ${one ? "is" : "are"} now left out of the analysis; the first row of each group stays.`)
    : L(`多出来的 ${count} 行重复行重新计入分析。`, `${rows} ${one ? "counts" : "count"} in the analysis again.`);
}

// The toast after cells were treated as blank (on) or no longer.
function formatCheckupTreatToast(count, on) {
  if (on) return L(`已把 ${formatInteger(count)} 处按空值处理。`, `${enCount(count, "cell is", "cells are")} now treated as blank.`);
  return L(`这 ${formatInteger(count)} 处不再按空值处理。`, `The ${enCount(count, "cell is", "cells are")} no longer treated as blank.`);
}

// 已处理: [{ kind, title, note }] from app/checkup.js buildCheckupHandledData(): suspectedTotal and
// duplicateRows are exclusion facts, placeholder is { count, keys: [{ key, lines, more }], moreKeys }.
function formatCheckupHandledItems(data) {
  const items = [];
  const name = (kind) => Lpick(CHECKUP_KIND_NAMES[kind]);
  const total = data.suspectedTotal;
  if (total) {
    const lines = total.lines.map(formatInteger);
    const one = total.count === 1;
    const enRows = checkupNamesRows(total) ? `${one ? "row" : "rows"} ${lines.join(", ")}` : enCount(total.count, "row", "rows");
    items.push({
      kind: "suspectedTotal",
      title: checkupNamesRows(total)
        ? L(`${name("suspectedTotal")}：第 ${lines.join("、")} 行不计入分析`, `${name("suspectedTotal")}: ${enRows} ${one ? "is" : "are"} left out of the analysis`)
        : L(`${name("suspectedTotal")}：${formatInteger(total.count)} 行不计入分析`, `${name("suspectedTotal")}: ${enRows} ${one ? "is" : "are"} left out of the analysis`),
      note: one
        ? L("统计不再算它，原表不变", "the statistics no longer count it; the file is unchanged")
        : L("统计不再算它们，原表不变", "the statistics no longer count them; the file is unchanged")
    });
  }
  const duplicates = data.duplicateRows;
  if (duplicates) {
    const lines = duplicates.lines.map(formatInteger);
    const one = duplicates.count === 1;
    const named = duplicates.groups === 1 && checkupNamesRows(duplicates) && duplicates.kept !== null;
    items.push({
      kind: "duplicateRows",
      title: named
        ? L(`${name("duplicateRows")}：多出来的第 ${lines.join("、")} 行不计入分析`, `${name("duplicateRows")}: the extra ${one ? "row" : "rows"} ${lines.join(", ")} ${one ? "is" : "are"} left out of the analysis`)
        : L(`${name("duplicateRows")}：多出来的 ${formatInteger(duplicates.count)} 行不计入分析`, `${name("duplicateRows")}: the ${enCount(duplicates.count, "extra row", "extra rows")} ${one ? "is" : "are"} left out of the analysis`),
      note: named
        ? L(`第 ${formatInteger(duplicates.kept)} 行保留`, `row ${formatInteger(duplicates.kept)} stays`)
        : L("每组保留第一行", "the first row of each group stays")
    });
  }
  const treated = data.placeholder;
  if (treated) {
    const parts = treated.keys.map((entry) => {
      const lines = entry.lines.map(formatInteger);
      if (!lines.length) return L(`「${entry.key}」`, `“${entry.key}”`);
      return L(`${formatCheckupLines(lines, entry.more)}「${entry.key}」`, `“${entry.key}” in ${formatCheckupLines(lines, entry.more)}`);
    });
    const one = treated.count === 1;
    items.push({
      kind: "placeholder",
      title: L(`${name("placeholder")}：${formatInteger(treated.count)} 处已按空值处理`, `${name("placeholder")}: ${enCount(treated.count, "cell", "cells")} treated as blank`),
      note: L(
        `${parts.join("、")}${treated.moreKeys ? "等" : ""}。不再参与统计，原表不变`,
        `${parts.join(", ")}${treated.moreKeys ? " and more" : ""}; statistics leave ${one ? "it" : "them"} out; the file is unchanged`
      )
    });
  }
  return items;
}

// What an 已处理 撤销 undoes, for its aria-label (the exclusions reuse exclusionUndoLabel()).
function formatCheckupTreatUndoLabel(count) {
  return L(`撤销：让这 ${formatInteger(count)} 处不再按空值处理`, `Undo: stop treating the ${enCount(count, "cell", "cells")} as blank`);
}

// The aria-label of an exclusion's 撤销, on the quality page and in 已处理.
function exclusionUndoLabel(kind) {
  const label = Lpick(EXCLUSION_KIND_LABELS[kind]);
  return L(`撤销：让${label}重新计入分析`, `Undo: count the ${label} in the analysis again`);
}

// The upload page's way back to the analysis still in memory (v3.0.0).
function formatReturnToAnalysis(sourceName) {
  return L(`回到「${sourceName}」的分析`, `Back to the analysis of “${sourceName}”`);
}

// v3.2.1: while a worksheet is read and analyzed (chosen from the list of a new file). The name is
// the user's, shown as it is.
function formatSheetReading(sheetName) {
  return L(`正在读取并分析工作表「${sheetName}」...`, `Reading and analyzing the worksheet “${sheetName}” ...`);
}

// v3.2.1: the sidebar's line under the file name of a file with more than one worksheet.
function formatSheetLine(sheetName, count) {
  return L(`工作表：${sheetName}（共 ${formatInteger(count)} 个）`, `Worksheet: ${sheetName} (${formatInteger(count)} in this file)`);
}

// v3.2.1: the mark of the sheet under analysis in the worksheet list.
const SHEET_SWITCH_OPEN_NOW = Lp("正在分析", "Current");

// One line of "公式错误单元格": 「利润率」：3 个（#DIV/0! 2 个、#REF! 1 个），第 3、5、9 行。
function formatFormulaError({ field, count, byError, lines, fieldIgnored = false }) {
  const errors = Object.entries(byError);
  const numbered = lines.length && !lines.some((line) => line === null);
  const more = count > lines.length;
  return L(
    `「${field}」${fieldIgnored ? "（这一列不检查）" : ""}：${formatInteger(count)} 个（${errors.map(([error, errorCount]) => `${error} ${formatInteger(errorCount)} 个`).join("、")}），${numbered ? `第 ${lines.join("、")} 行${more ? "等" : ""}` : "行号：—"}。`,
    `“${field}”${fieldIgnored ? " (column not checked)" : ""}: ${formatInteger(count)} (${errors.map(([error, errorCount]) => `${error} ${formatInteger(errorCount)}`).join(", ")}), ${numbered ? formatEnglishRows(lines, more) : "row: —"}.`
  );
}

// Longest preview of one skipped title row, counted in characters.
const SKIPPED_ROW_PREVIEW_LENGTH = 20;
// How many skipped rows the header note quotes before adding 等.
const SKIPPED_ROW_PREVIEW_COUNT = 2;

function formatSkippedRowPreview(cells) {
  const characters = [...cells.join(" ")];
  return characters.length > SKIPPED_ROW_PREVIEW_LENGTH
    ? `${characters.slice(0, SKIPPED_ROW_PREVIEW_LENGTH).join("")}…`
    : characters.join("");
}

// "表头在第 N 行，已跳过上方 K 行：「…」「…」。" for state.headerDetection, or "".
// K counts every row above the header; only non-empty rows have a preview.
function formatHeaderDetectionNote(headerDetection) {
  if (!headerDetection) return "";
  const { headerRowNumber, skippedRows = [] } = headerDetection;
  const previews = skippedRows.slice(0, SKIPPED_ROW_PREVIEW_COUNT).map((row) => row.preview);
  const more = skippedRows.length > SKIPPED_ROW_PREVIEW_COUNT;
  const skipped = headerRowNumber - 1;
  return L(
    `表头在第 ${headerRowNumber} 行，已跳过上方 ${skipped} 行${previews.length ? `：${previews.map((preview) => `「${preview}」`).join("")}${more ? "等" : ""}` : ""}。`,
    `The header is on row ${headerRowNumber}; ${skipped === 1 ? "1 row above it was" : `${skipped} rows above it were`} skipped${previews.length ? `: ${previews.map((preview) => `“${preview}”`).join(", ")}${more ? " and more" : ""}` : ""}.`
  );
}

// The texts of the kept CSV parse warnings, both languages; one is picked per call, so a file
// with many warnings builds each message once.
const CSV_WARNING_TEXTS = Lp({
  tooFewWithCells: (line, cellCount, headerCount) => `第 ${line} 行只有 ${cellCount} 列（表头有 ${headerCount} 列），缺少的单元格按空值处理。`,
  tooFewLine: (line) => `第 ${line} 行的列数少于表头，缺少的单元格按空值处理。`,
  tooFewCells: (cellCount, headerCount) => `有一条记录的列数少于表头（只有 ${cellCount} 列，表头有 ${headerCount} 列），缺少的单元格按空值处理。`,
  tooFew: () => "有一条记录的列数少于表头，缺少的单元格按空值处理。",
  quotesLine: (line) => `第 ${line} 行有不规范的引号（引号后面紧跟了其他字符），这一行可能被读错。`,
  quotes: () => "有一处不规范的引号（引号后面紧跟了其他字符），所在的记录可能被读错。",
  separators: { ";": ["分号（；）", "分号"], "\t": ["制表符", "制表符"], "|": ["竖线（|）", "竖线"] },
  oneColumn: (shown, name) => `整份文件只读出 1 列，但表头里有${shown}。如果原文件是用${name}分隔的，请另存为逗号分隔的 CSV 后重新上传。`
}, {
  tooFewWithCells: (line, cellCount, headerCount) => `Row ${line} has only ${cellCount} ${cellCount === 1 ? "column" : "columns"} (the header has ${headerCount}); the missing cells are treated as blank.`,
  tooFewLine: (line) => `Row ${line} has fewer columns than the header; the missing cells are treated as blank.`,
  tooFewCells: (cellCount, headerCount) => `A record has fewer columns than the header (only ${cellCount}, the header has ${headerCount}); the missing cells are treated as blank.`,
  tooFew: () => "A record has fewer columns than the header; the missing cells are treated as blank.",
  quotesLine: (line) => `Row ${line} has a quote mark followed by other characters, so this row may be read wrongly.`,
  quotes: () => "A quote mark is followed by other characters, so its record may be read wrongly.",
  separators: { ";": ["semicolons (;)", "semicolons"], "\t": ["tabs", "tabs"], "|": ["vertical bars (|)", "vertical bars"] },
  oneColumn: (shown, name) => `Only 1 column was read from the whole file, but the header has ${shown}. If the file is separated by ${name}, save it as a comma-separated CSV and upload it again.`
});

// The text of a kept CSV parse warning by its PapaParse code, or "" for other
// codes. line is the warning's file line or null; for TooFewFields cellCount and
// headerCount are the cells of the row and of the header (cellCount null when
// unknown); for UndetectableDelimiter separator is the character found in the header
// of a one-column file.
function formatCsvWarningMessage(code, { line = null, cellCount = null, headerCount = null, separator = "" } = {}) {
  const texts = Lpick(CSV_WARNING_TEXTS);
  if (code === "TooFewFields") {
    if (line && cellCount !== null) return texts.tooFewWithCells(line, cellCount, headerCount);
    if (line) return texts.tooFewLine(line);
    if (cellCount !== null) return texts.tooFewCells(cellCount, headerCount);
    return texts.tooFew();
  }
  if (code === "InvalidQuotes") return line ? texts.quotesLine(line) : texts.quotes();
  if (code === "UndetectableDelimiter") {
    const [shown, name] = texts.separators[separator] || [];
    return name ? texts.oneColumn(shown, name) : "";
  }
  return "";
}

// aria-label of a 查看 button for a problem-row category.
function formatProblemViewLabel(category) {
  const field = category.field;
  switch (category.kind) {
    case "missing": return L(`查看「${field}」的空值行`, `View blank rows in “${field}”`);
    case "conversion": return L(`查看「${field}」认不出的值`, `View values not recognized in “${field}”`);
    case "outlier": return L(`查看「${field}」偏大或偏小的值`, `View unusually high or low values in “${field}”`);
    case "duplicateRows": return L("查看重复行", "View duplicate rows");
    case "idDuplicate": return L(`查看「${field}」的重复行`, `View rows with duplicate IDs in “${field}”`);
    case "placeholder": return L(`查看「${field}」中「${category.key}」所在的行`, `View rows with “${category.key}” in “${field}”`);
    case "suspectedTotal": return L("查看疑似合计 / 小计行", "View possible total or subtotal rows");
    case "formulaError": return L(`查看「${field}」的公式错误`, `View formula errors in “${field}”`);
    case "dateStyle": return L(`查看「${field}」不是主写法的行`, `View rows of “${field}” not in the main date format`);
    case "lookAlike": return L(`查看「${field}」写法不一样的行`, `View rows of “${field}” with values written differently`);
    default: return L("查看读取时有疑问的行", "View rows with reading issues");
  }
}

// Option text of a problem-row category, with the quality page's count.
function formatProblemCategoryLabel(category) {
  const count = formatInteger(category.count);
  const rows = enCount(category.count, "row", "rows");
  const values = enCount(category.count, "value", "values");
  const field = category.field;
  switch (category.kind) {
    case "missing": return L(`空值 · ${field}（${count} 行）`, `Blanks · ${field} (${rows})`);
    case "conversion": return L(`认不出的数字或日期 · ${field}（${count} 个值）`, `Numbers or dates not recognized · ${field} (${values})`);
    case "outlier": return L(`偏大或偏小的值 · ${field}（${count} 行）`, `Unusually high or low values · ${field} (${rows})`);
    case "duplicateRows": return L(`整行重复（${count} 行）`, `Duplicate rows (${rows})`);
    case "idDuplicate": return L(`编号重复 · ${field}（${count} 个重复值）`, `Duplicate IDs · ${field} (${enCount(category.count, "duplicate value", "duplicate values")})`);
    case "placeholder": return L(`像是空值的写法 · ${field} · 「${category.key}」（${count} 行）`, `Values that may mean blank · ${field} · “${category.key}” (${rows})`);
    case "suspectedTotal": return L(`疑似合计 / 小计行（${count} 行）`, `Possible total or subtotal rows (${rows})`);
    case "formulaError": return L(`公式错误 · ${field}（${count} 个值）`, `Formula errors · ${field} (${values})`);
    case "dateStyle": return L(`日期写法 · ${field}（${count} 个值）`, `Mixed date formats · ${field} (${values})`);
    case "lookAlike": return L(`写法不一样 · ${field}（${count} 行）`, `Variants · ${field} (${rows})`);
    default: return L(`读取时有疑问（${count} 处）`, `Reading issues (${enCount(category.count, "issue", "issues")})`);
  }
}

// v3.4.1: the category select's first option while a category emptied from the viewer's strip stays open.
function formatEmptyProblemCategoryLabel(kind) {
  return kind === "duplicateRows"
    ? L("整行重复（已全部不计入分析）", "Duplicate rows (all excluded from analysis)")
    : L("疑似合计 / 小计行（已全部不计入分析）", "Possible total or subtotal rows (all excluded from analysis)");
}

// Viewer summary: the listed count in its unit, then "第 X / Y 页". Duplicate rows
// say how the quality count (without each group's kept first row) relates to the list.
function formatProblemRowsSummary(category, list, page, pageCount) {
  const pages = L(`第 ${formatInteger(page)} / ${formatInteger(pageCount)} 页`, `page ${formatInteger(page)} of ${formatInteger(pageCount)}`);
  const listedCount = list.items.length;
  const listed = formatInteger(listedCount);
  if (category.kind === "duplicateRows") {
    return L(
      `重复 ${formatInteger(list.count)} 行（${formatInteger(list.groupCount)} 组，共 ${listed} 行，每组第一行保留），${pages}`,
      `${enCount(list.count, "duplicate row", "duplicate rows")} (${enCount(list.groupCount, "group", "groups")}, ${enCount(listedCount, "row", "rows")} in all, the first row of each group kept), ${pages}`
    );
  }
  if (category.kind === "conversion" || category.kind === "formulaError" || category.kind === "dateStyle") return L(`共 ${listed} 个值，${pages}`, `${enCount(listedCount, "value", "values")} in all, ${pages}`);
  if (category.kind === "parseWarnings") return L(`共 ${listed} 处，${pages}`, `${enCount(listedCount, "issue", "issues")} in all, ${pages}`);
  return L(`共 ${listed} 行，${pages}`, `${enCount(listedCount, "row", "rows")} in all, ${pages}`);
}

// "6、19", plus " 等 15 个" when totalCount is more than the numbers shown. Any row
// without a number shows "—" instead of a partial list.
function formatRowNumberList(rowNumbers, totalCount = rowNumbers.length) {
  if (!rowNumbers.length || rowNumbers.some((rowNumber) => rowNumber === null)) return "—";
  if (totalCount <= rowNumbers.length) return rowNumbers.join(Lpick(LIST_SEPARATOR));
  return L(`${rowNumbers.join("、")} 等 ${totalCount} 个`, `${rowNumbers.join(", ")} and more, ${totalCount} in all`);
}

// The note on one duplicate ID value: how many of its rows repeat a whole row.
function formatIdenticalRows(rowCount, groupCount) {
  if (!rowCount) return "";
  return L(
    `其中 ${rowCount} 行内容完全相同${groupCount > 1 ? `（分 ${groupCount} 组）` : ""}`,
    `${rowCount} of these rows are identical${groupCount > 1 ? ` (in ${groupCount} groups)` : ""}`
  );
}

function formatIdDuplicateOverflow(totalCount, listedCount) {
  if (totalCount <= listedCount) return "";
  return L(`共 ${totalCount} 个重复值，只列出前 ${listedCount} 个`, `${totalCount} duplicate values in all; only the first ${listedCount} are listed`);
}

// Names the ID fields without duplicates; afterOthers when other ID fields were reported first.
function formatCleanIdFieldsNote(fields, afterOthers = false) {
  return L(
    `${afterOthers ? "其余" : ""}编号列没有编号重复（已检查：${fields.join("、")}）`,
    `${afterOthers ? "The other columns" : "Columns"} of type ID have no duplicate IDs (checked: ${fields.join(", ")})`
  );
}

// Shown instead of the value list for a mostly repeated ID field (plain text).
function formatMostlyRepeatedIdHint({ field, distinctCount, nonMissingCount, uniqueRatio }) {
  return L(
    `「${field}」的值大多重复出现（${formatInteger(distinctCount)} 个不同值，共 ${formatInteger(nonMissingCount)} 行，唯一率 ${formatPercent(uniqueRatio)}），像是同一对象的多条记录，不逐个列出。如果这一列应该每行唯一，请检查数据；不需要检查的话，可以把这一列改成按文字读。`,
    `Most values of “${field}” repeat (${enCount(distinctCount, "distinct value", "distinct values")} in ${enCount(nonMissingCount, "row", "rows")}, ${formatPercent(uniqueRatio)} unique); they look like several records of the same things, so they are not listed one by one. If each row should have its own value, check the data; if not, set this column to be read as Text.`
  );
}

// Shown with every maybe-valid placeholder key; the dash note only for 「-」. The English names
// only the writings this column has (R11): they come from the data, not from a fixed list.
const PLACEHOLDER_MAYBE_NOTE = Lp(
  "「无」「暂无」「-」「/」「NA」也可能是有效值（例如“有/无”选项、北美地区），请确认这一列里它确实表示没有数据。",
  (keys) => {
    // The examples of the Chinese sentence, for the writings found: NA can be North America, the
    // others (无, 暂无, -, /) an answer to a yes/no question.
    const examples = [keys.some((key) => key !== "NA") ? "a yes/no answer" : "", keys.includes("NA") ? "NA for North America" : ""].filter(Boolean).join(", or ");
    return keys.length === 1
      ? `“${keys[0]}” may also be a real value (for example ${examples}); make sure that in this column it means there is no data.`
      : `${keys.map((key) => `“${key}”`).join(", ")} may also be real values (for example ${examples}); make sure that in this column they mean there is no data.`;
  }
);
const PLACEHOLDER_DASH_NOTE = Lp("在会计格式里，「-」通常表示 0。", "In accounting formats, “-” usually means 0.");

// v3.3.0: the five maybe writings of v2.4.0 come first in PLACEHOLDER_VALUES.maybe (its test pins
// the order). A column whose maybe writings are all among them keeps PLACEHOLDER_MAYBE_NOTE byte
// for byte; one with a newer writing gets a sentence that names only its own writings, with one
// example per kind of writing below, in this order.
const PLACEHOLDER_MAYBE_OLD_KEYS = Object.freeze(PLACEHOLDER_VALUES.maybe.slice(0, 5));
const PLACEHOLDER_MAYBE_EXAMPLES = Object.freeze([
  [(key) => PLACEHOLDER_MAYBE_OLD_KEYS.includes(key) && key !== "NA", Lp("“有/无”选项", "a yes/no answer")],
  [(key) => key === "NA", Lp("北美地区", "NA for North America")],
  [(key) => key.toLowerCase() === "none", Lp("表示“没有”的回答，比如损坏程度：None", "an answer meaning “none”, such as damage: None")],
  [(key) => key.toLowerCase() === "unknown", Lp("单独的一个选项", "an option of its own")],
  [(key) => key.toLowerCase() === "tbd", Lp("表示“待定”的状态", "a status such as “to be decided”")],
  [(key) => key === "?", Lp("问卷里的“不确定”", "“not sure” in a survey")],
  [(key) => key.toLowerCase() === "n.a.", Lp("“不适用”", "“not applicable”")]
]);

// 「N/A」, plus "（原文：Ｎ／Ａ、N/A）" when a raw text differs from the key.
function formatPlaceholderValue({ key, rawValues }) {
  if (!rawValues.some((value) => value !== key)) return L(`「${key}」`, `“${key}”`);
  return L(`「${key}」（原文：${rawValues.join("、")}）`, `“${key}” (written as ${rawValues.join(", ")})`);
}

// "（第 15 行）", "（第 2、…、11 行等）" when more rows hold the key, "（行号：—）" without row numbers.
function formatPlaceholderRows(rowNumbers, count) {
  const list = formatRowNumberList(rowNumbers);
  if (list === "—") return L("（行号：—）", " (row: —)");
  const more = count > rowNumbers.length;
  return L(`（第 ${list} 行${more ? "等" : ""}）`, ` (${formatEnglishRows(rowNumbers, more)})`);
}

// "缺失值 0 → 1，类型仍为数值", or the new type when the confirmation changes it.
function formatPlaceholderChange(field, missingBefore, typeKeyBefore, preview) {
  const same = preview.typeKey === typeKeyBefore;
  return L(
    `空值 ${formatInteger(missingBefore)} → ${formatInteger(preview.missingCount)}，${same ? `类型仍为${fieldTypeLabel(typeKeyBefore)}` : `「${field}」会识别为${fieldTypeLabel(preview.typeKey)}（现在是${fieldTypeLabel(typeKeyBefore)}）`}`,
    `blanks ${formatInteger(missingBefore)} → ${formatInteger(preview.missingCount)}, ${same ? `type still ${fieldTypeLabel(typeKeyBefore)}` : `“${field}” will be read as ${fieldTypeLabel(preview.typeKey)} (now ${fieldTypeLabel(typeKeyBefore)})`}`
  );
}

function formatPendingPlaceholder(entry, change) {
  return L(
    `「${entry.field}」：${formatPlaceholderValue(entry)}${formatInteger(entry.count)} 个${formatPlaceholderRows(entry.rowNumbers, entry.count)}。按空值处理后，${change}。`,
    `“${entry.field}”: ${formatPlaceholderValue(entry)}, ${enCount(entry.count, "cell", "cells")}${formatPlaceholderRows(entry.rowNumbers, entry.count)}. Treated as blank: ${change}.`
  );
}

function formatConfirmedPlaceholder(entry) {
  // v3.4.1: every cell of it is in a row left out of the analysis.
  if (!entry.count) {
    return L(
      `「${entry.field}」${entry.fieldIgnored ? "（这一列不检查）" : ""}：${formatPlaceholderValue(entry)}已按空值处理，都在不计入分析的行里。`,
      `“${entry.field}”${entry.fieldIgnored ? " (column not checked)" : ""}: ${formatPlaceholderValue(entry)} treated as blank; every cell of it is in a row excluded from analysis.`
    );
  }
  return L(
    `「${entry.field}」${entry.fieldIgnored ? "（这一列不检查）" : ""}：${formatPlaceholderValue(entry)}已按空值处理（${formatInteger(entry.count)} 个）。`,
    `“${entry.field}”${entry.fieldIgnored ? " (column not checked)" : ""}: ${formatPlaceholderValue(entry)} treated as blank (${enCount(entry.count, "cell", "cells")}).`
  );
}

// keys can repeat (the report passes the writings of every column at once): each is named once.
function formatPlaceholderNotes(keys) {
  const maybe = [...new Set(keys.filter((key) => placeholderTier(key) === "maybe"))];
  if (!maybe.length) return "";
  const dash = keys.includes("-");
  if (maybe.every((key) => PLACEHOLDER_MAYBE_OLD_KEYS.includes(key))) {
    return L(
      `${PLACEHOLDER_MAYBE_NOTE[0]}${dash ? PLACEHOLDER_DASH_NOTE[0] : ""}`,
      `${PLACEHOLDER_MAYBE_NOTE[1](maybe)}${dash ? ` ${PLACEHOLDER_DASH_NOTE[1]}` : ""}`
    );
  }
  const examples = PLACEHOLDER_MAYBE_EXAMPLES.filter(([fits]) => maybe.some(fits)).map(([, example]) => Lpick(example));
  const one = maybe.length === 1;
  return L(
    `${maybe.map((key) => `「${key}」`).join("")}也可能是有效值（例如${examples.join("；")}），请确认这一列里${one ? "它" : "它们"}确实表示没有数据。${dash ? PLACEHOLDER_DASH_NOTE[0] : ""}`,
    `${one ? `“${maybe[0]}” may also be a real value` : `${maybe.map((key) => `“${key}”`).join(", ")} may also be real values`} (for example ${examples.join("; or ")}); make sure that in this column ${one ? "it means" : "they mean"} there is no data.${dash ? ` ${PLACEHOLDER_DASH_NOTE[1]}` : ""}`
  );
}

// v3.1.0: what treating a spelling as empty (or undoing it) changed. before / after are
// { missing, failures, typeKey, listed } of the field: its missing count, values it cannot
// read, applied type and whether the ID duplicates list the key.
function formatPlaceholderCounts(key, before, after, confirmed) {
  const reads = (typeKey) => typeKey === "numeric" || typeKey === "date";
  const parts = [L(`空值 ${formatInteger(before.missing)} → ${formatInteger(after.missing)}`, `blanks ${formatInteger(before.missing)} → ${formatInteger(after.missing)}`)];
  if (reads(before.typeKey) || reads(after.typeKey)) parts.push(L(`认不出 ${formatInteger(before.failures)} → ${formatInteger(after.failures)}`, `not recognized ${formatInteger(before.failures)} → ${formatInteger(after.failures)}`));
  if (before.typeKey === "category" && after.typeKey === "category") {
    parts.push(confirmed
      ? L(`文字统计里不再有「${key}」这一类`, `the value counts no longer have “${key}”`)
      : L(`文字统计里重新有「${key}」这一类`, `the value counts have “${key}” again`));
  }
  if (confirmed && before.listed && !after.listed) parts.push(L(`编号重复里不再列出「${key}」`, `duplicate IDs no longer list “${key}”`));
  if (!confirmed && !before.listed && after.listed) parts.push(L(`编号重复里重新列出「${key}」`, `duplicate IDs list “${key}” again`));
  return parts.join(L("，", ", "));
}

// "「金额」现在识别为数值（原来是分类）", without the full stop.
function formatPlaceholderTypeChange(field, typeKeyBefore, typeKeyAfter) {
  return L(
    `「${field}」现在识别为${fieldTypeLabel(typeKeyAfter)}（原来是${fieldTypeLabel(typeKeyBefore)}）`,
    `“${field}” is now read as ${fieldTypeLabel(typeKeyAfter)} (was ${fieldTypeLabel(typeKeyBefore)})`
  );
}

// "行数还是 42", or "参与分析的行还是 40" when rows are left out of the analysis (v3.1.0):
// rowCount is the rows counted in the analysis.
function formatPlaceholderRowCount(rowCount, rowsLeftOut) {
  return L(
    `${rowsLeftOut ? "参与分析的行" : "行数"}还是 ${formatInteger(rowCount)}`,
    rowsLeftOut ? `the rows in analysis are still ${formatInteger(rowCount)}` : `there are still ${enCount(rowCount, "row", "rows")}`
  );
}

// count: the cells the key covers; rowCount: the rows of the analysis, which do not change.
function formatPlaceholderConfirmMessage({ field, key, count, before, after, rowCount, rowsLeftOut = false }) {
  const cells = formatInteger(count);
  const typeChanged = before.typeKey !== after.typeKey;
  const counts = formatPlaceholderCounts(key, before, after, true);
  const rowCountText = formatPlaceholderRowCount(rowCount, rowsLeftOut);
  const typeText = typeChanged ? formatPlaceholderTypeChange(field, before.typeKey, after.typeKey) : "";
  return L(
    `已把「${field}」的 ${cells} 个「${key}」按空值处理：${counts}。只是把这 ${cells} 格当作空，${count === 1 ? "这一行" : "这些行"}没有删，其他字段照常参与分析，所以${rowCountText}。${typeChanged ? `${typeText}。` : after.typeKey === "numeric" ? `平均值等统计不变，因为「${key}」本来就没有算进去。` : after.typeKey === "date" ? `日期的统计不变，因为「${key}」本来就没有算进去。` : ""}`,
    `Treated ${cells} “${key}” in “${field}” as blank: ${counts}. ${count === 1 ? "Only this 1 cell is" : `Only these ${cells} cells are`} treated as blank; ${count === 1 ? "its row is" : "their rows are"} not deleted and the other columns still count, so ${rowCountText}.${typeChanged ? ` ${typeText}.` : after.typeKey === "numeric" ? ` Averages and other stats do not change, because “${key}” was never counted in them.` : after.typeKey === "date" ? ` Date stats do not change, because “${key}” was never counted in them.` : ""}`
  );
}

// v3.4.1: undoing a spelling that only the left-out rows hold.
function formatPlaceholderUndoOnlyExcluded(field, key) {
  return L(
    `已撤销「${field}」的「${key}」。它只出现在不计入分析的行里，计入分析的数不变。`,
    `Undone “${key}” in “${field}”. It is only in rows excluded from analysis, so the counts of the rows in analysis stay the same.`
  );
}

function formatPlaceholderUndoMessage({ field, key, count, before, after, rowCount, rowsLeftOut = false, ignored }) {
  if (ignored) {
    return L(
      `已撤销「${field}」的「${key}」。「${field}」这一列不检查，撤销只影响以后改回其他类型时的结果。`,
      `Undone “${key}” in “${field}”. “${field}” is not checked, so this only matters if its type is changed back later.`
    );
  }
  const typeChanged = before.typeKey !== after.typeKey;
  const counts = formatPlaceholderCounts(key, before, after, false);
  const rowCountText = formatPlaceholderRowCount(rowCount, rowsLeftOut);
  const typeText = typeChanged ? formatPlaceholderTypeChange(field, before.typeKey, after.typeKey) : "";
  return L(
    `已撤销「${field}」的「${key}」：${counts}。这 ${formatInteger(count)} 格重新按原来的文字处理，${rowCountText}。${typeChanged ? `${typeText}。` : ""}`,
    `Undone “${key}” in “${field}”: ${counts}. ${count === 1 ? "This 1 cell is" : `These ${formatInteger(count)} cells are`} read as their original text again, and ${rowCountText}.${typeChanged ? ` ${typeText}.` : ""}`
  );
}

// entries: [{ field, key }] with the fields whose type changed first; typeChanges: [{ field,
// typeKey, previousTypeKey }] in the same order.
function formatAllPlaceholdersMessage(entries, typeChanges, rowCount, rowsLeftOut = false) {
  const types = typeChanges.map((change) => formatPlaceholderTypeChange(change.field, change.previousTypeKey, change.typeKey));
  const rowCountText = formatPlaceholderRowCount(rowCount, rowsLeftOut);
  return L(
    `已把 ${formatInteger(entries.length)} 处常见写法按空值处理（${entries.map((entry) => `「${entry.field}」的「${entry.key}」`).join("、")}）。${types.length ? `${types.join("；")}。` : ""}只是把这些格当作空，行都没有删，所以${rowCountText}。`,
    `Treated ${enCount(entries.length, "common one", "common ones")} as blank (${entries.map((entry) => `“${entry.key}” in “${entry.field}”`).join(", ")}). ${types.length ? `${types.join("; ")}. ` : ""}Only these cells are treated as blank and no rows are deleted, so ${rowCountText}.`
  );
}

// The notes of "日期写法混用", "常量列" and "写法细节不同的值" in reports; index.html has the same
// sentences.
const DATE_STYLE_NOTE = Lp(
  "这些写法本工具都能读成同一个日期，但在 Excel 里文本日期不能按日期排序、筛选，导入别的系统时可能读错。",
  "This tool reads all of these as the same date, but Excel cannot sort or filter dates stored as text, and other systems may read them wrongly."
);
const CONSTANT_FIELD_NOTE = Lp(
  "这些列的非空值全都一样。不一定是错误：可能是导出时带上的固定列，也可能是漏填或填错。",
  "All non-blank values in these columns are the same. That is not always an error: it may be a fixed column added on export, or values left out or filled in wrongly."
);
const LOOK_ALIKE_NOTE = Lp(
  "首尾空格：本工具已按去掉空格处理，但导出给别的系统、用 VLOOKUP 时会对不上。同一个值有多种写法：本工具把它们当成不同的值，统计和编号重复都会分开算。只有不可见字符：格子看起来是空的，但本工具不按空值处理，统计里会多出一个看不见的值。",
  "Leading or trailing spaces: this tool ignores them, but they will not match when exported to other systems or used with VLOOKUP. One value written in several ways: this tool counts them as different values, so value counts and duplicate IDs count them separately. Only invisible characters: the cell looks empty, but this tool does not treat it as blank, so value counts show an extra value you cannot see."
);
// Names of the date styles, as a user would recognise them in Excel.
const DATE_STYLE_NAMES = Object.freeze({
  excelCell: Lp("Excel 日期单元格", "Excel date cell"),
  ymdDash: Lp("文本 年-月-日", "text YYYY-MM-DD"),
  ymdSlash: Lp("文本 年/月/日", "text YYYY/MM/DD"),
  ymdDot: Lp("文本 年.月.日", "text YYYY.MM.DD"),
  chinese: Lp("文本 中文年月日", "text with Chinese year/month/day characters"),
  dmy: Lp("文本 日/月/年", "text DD/MM/YYYY"),
  mdy: Lp("文本 月/日/年", "text MM/DD/YYYY"),
  dayMonthSame: Lp("文本 日和月相同（看不出先后）", "text with the same day and month (order unclear)"),
  english: Lp("文本 英文月份", "text with English month names"),
  yearOnly: Lp("只写年份", "year only"),
  // v3.3.0 (R1): 3/5/25 and 5-Mar-25, whatever the day / month order.
  twoDigitYear: Lp("文本 两位年份", "text with a two-digit year")
});

const VISIBLE_TEXT_NAMES = Object.freeze({
  "\t": Lp("[制表符]", "[tab]"), "\n": Lp("[换行]", "[line break]"), "\r": Lp("[换行]", "[line break]"), "\u00A0": Lp("[不换行空格]", "[no-break space]"), "\u3000": Lp("[全角空格]", "[full-width space]"),
  "\u00AD": Lp("[软连字符]", "[soft hyphen]"), "\u200E": Lp("[方向符]", "[direction mark]"), "\u200F": Lp("[方向符]", "[direction mark]"),
  "\u200B": Lp("[零宽字符]", "[zero-width character]"), "\u200C": Lp("[零宽字符]", "[zero-width character]"), "\u200D": Lp("[零宽字符]", "[zero-width character]"), "\u2060": Lp("[零宽字符]", "[zero-width character]"), "\uFEFF": Lp("[零宽字符]", "[zero-width character]")
});
const VISIBLE_TEXT_OTHER = Lp("[空白]", "[whitespace]");
const VISIBLE_TEXT_PATTERN = new RegExp(`[\\s${INVISIBLE_CHARACTER_CLASS}]`, "g");

// A text with its whitespace and invisible characters shown: "␣" for a half-width space at
// an end or in a run (a single space inside stays), a name in brackets for the others.
// Plain text; callers escape it for their output format.
function formatVisibleText(text) {
  return String(text)
    .replace(/^ +| +$| {2,}/g, (spaces) => "␣".repeat(spaces.length))
    .replace(VISIBLE_TEXT_PATTERN, (character) => (character === " " ? " " : Lpick(VISIBLE_TEXT_NAMES[character] || VISIBLE_TEXT_OTHER)));
}

function formatDateStylePart({ key, count, sample }) {
  return L(
    `${DATE_STYLE_NAMES[key][0]} ${formatInteger(count)} 个（如 ${formatVisibleText(sample)}）`,
    `${DATE_STYLE_NAMES[key][1]}: ${formatInteger(count)} (e.g. ${formatVisibleText(sample)})`
  );
}

// 「入职日期」：主写法是 Excel 日期单元格 24 个（如 2016-04-01）；另有 6 行是别的写法：文本 年/月/日 2 个（如 2021/3/5）、…。
function formatDateStyleLine({ field, styles, otherCount }) {
  const [main, ...others] = styles;
  return L(
    `「${field}」：主写法是 ${formatDateStylePart(main)}；另有 ${formatInteger(otherCount)} 行是别的写法：${others.map(formatDateStylePart).join("、")}。`,
    `“${field}”: the main format is ${formatDateStylePart(main)}; ${otherCount === 1 ? "1 other row uses another format" : `${formatInteger(otherCount)} other rows use other formats`}: ${others.map(formatDateStylePart).join(", ")}.`
  );
}
// 「备注」：只有一种取值「正常」（6 行），另有 3 行缺失。
function formatConstantField({ field, value, count, missingCount }) {
  return L(
    `「${field}」：只有一种取值「${formatVisibleText(value)}」（${formatInteger(count)} 行）${missingCount ? `，另有 ${formatInteger(missingCount)} 行是空值` : ""}。`,
    `“${field}”: only one value, “${formatVisibleText(value)}” (${enCount(count, "row", "rows")})${missingCount ? `, and ${enCount(missingCount, "row is", "rows are")} blank` : ""}.`
  );
}

const LOOK_ALIKE_REASON_NAMES = Object.freeze({
  compat: Lp("全角半角或兼容写法", "full-width, half-width or compatibility forms"),
  case: Lp("大小写", "upper and lower case"),
  invisible: Lp("不可见字符", "invisible characters"),
  innerSpace: Lp("中间空格多少", "spaces inside")
});

function formatLookAlikeReasons(reasons) {
  return reasons.map((reason) => Lpick(LOOK_ALIKE_REASON_NAMES[reason])).join(Lpick(LIST_SEPARATOR));
}

// 「HD」2 个（主写法） / 「ＨＤ」1 个 / 「hd」1 个（全角半角或兼容写法、大小写）. v3.4.0: the main
// writing (lookAlikeMainText()) is marked; a group tied for the most frequent has none.
function formatLookAlikeGroup(group) {
  const { variants, variantCount = variants.length, reasons } = group;
  const more = variantCount > variants.length;
  const main = lookAlikeMainText(group);
  return L(
    `${variants.map(({ text, count }) => `「${formatVisibleText(text)}」${formatInteger(count)} 个${text === main ? "（主写法）" : ""}`).join(" / ")}${more ? ` 等 ${formatInteger(variantCount)} 种` : ""}（${formatLookAlikeReasons(reasons)}）`,
    `${variants.map(({ text, count }) => `“${formatVisibleText(text)}” ${formatInteger(count)}${text === main ? " (most common)" : ""}`).join(" / ")}${more ? ` and more, ${formatInteger(variantCount)} ways in all` : ""} (${formatLookAlikeReasons(reasons)})`
  );
}

// 「区域」共 18 行：首尾空格 2 格（如「华东␣」）；只有不可见字符 1 格；3 组写法不同：…；…。
function formatLookAlikeLine({ field, edgeSpaceCount, edgeSample, invisibleOnlyCount = 0, groups, groupCount, rowCount }) {
  const parts = [];
  if (edgeSpaceCount) {
    parts.push(L(
      `首尾空格 ${formatInteger(edgeSpaceCount)} 格（如「${formatVisibleText(edgeSample)}」）`,
      `leading or trailing spaces in ${enCount(edgeSpaceCount, "cell", "cells")} (e.g. “${formatVisibleText(edgeSample)}”)`
    ));
  }
  if (invisibleOnlyCount) {
    parts.push(L(`只有不可见字符 ${formatInteger(invisibleOnlyCount)} 格`, `only invisible characters in ${enCount(invisibleOnlyCount, "cell", "cells")}`));
  }
  if (groupCount) {
    const cut = groupCount > groups.length;
    const listed = groups.map(formatLookAlikeGroup);
    parts.push(L(
      `${formatInteger(groupCount)} 组写法不一样${cut ? `，只列出前 ${groups.length} 组` : ""}：${listed.join("；")}`,
      `${groupCount === 1 ? "1 value is" : `${formatInteger(groupCount)} values are`} written differently${cut ? `, only the first ${groups.length} listed` : ""}: ${listed.join("; ")}`
    ));
  }
  return L(`「${field}」共 ${formatInteger(rowCount)} 行：${parts.join("；")}。`, `“${field}”, ${enCount(rowCount, "row", "rows")}: ${parts.join("; ")}.`);
}

// The 说明 of a problem row (one call per listed row): a template pair, only the chosen one is built.
const DATE_STYLE_ROW_NOTE = Lp(
  (style, main) => `${style}（主写法是 ${main}）`,
  (style, main) => `${style} (the main format is ${main})`
);

function formatDateStyleRowNote(key, mainKey) {
  return Lpick(DATE_STYLE_ROW_NOTE)(Lpick(DATE_STYLE_NAMES[key]), Lpick(DATE_STYLE_NAMES[mainKey]));
}

// The words of a look-alike problem row's 说明 (one call per listed row).
const LOOK_ALIKE_ROW_NOTE_WORDS = Lp({
  group: (position, reasons, main) => `第 ${position} 组（${reasons}${main === null ? "" : `，主写法是「${main}」`}）`,
  invisibleOnly: "只有不可见字符",
  edge: "首尾空格",
  joiner: "，",
  value: (parts, text) => `${parts}：「${text}」`
}, {
  group: (position, reasons, main) => `group ${position} (${reasons}${main === null ? "" : `, most often written “${main}”`})`,
  invisibleOnly: "only invisible characters",
  edge: "leading or trailing spaces",
  joiner: ", ",
  value: (parts, text) => `${parts}: “${text}”`
});

// The 说明 of a problem row: the cell's own text with its whitespace shown, since the table
// shows the value trimmed.
function formatLookAlikeRowNote(value, group, hasEdge, invisibleOnly) {
  const words = Lpick(LOOK_ALIKE_ROW_NOTE_WORDS);
  const parts = [];
  if (group) parts.push(words.group(group.position + 1, formatLookAlikeReasons(group.reasons), group.main === undefined || group.main === null ? null : formatVisibleText(group.main)));
  if (invisibleOnly) parts.push(words.invisibleOnly);
  if (hasEdge) parts.push(words.edge);
  return words.value(parts.join(words.joiner), formatVisibleText(value));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
