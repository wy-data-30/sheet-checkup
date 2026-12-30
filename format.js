// 显示格式化：数值、整数、百分比和字段格式的展示文本，带单位的字段标签，表头位置说明，编号重复的行号列表和说明文字，像是空值的写法、按单位读取的数字、像是数字的文本列、疑似合计 / 小计行、公式错误单元格、日期写法、整列只有一个值和“同一个值，写法不一样”的说明文字，CSV 读取时有疑问的中文消息，问题行的按钮、类别和摘要文字，数据区各面板（一起改、查找替换、统一写法、填充）的文字，以及 HTML 转义。
// 还有界面语言：currentLanguage、L()、Lp() / Lpick()、enCount()、pickInterfaceLanguage()、readNavigatorLanguages()、languageSwitchLabel() 和 index.html 的英文表 I18N_EN。

// ---- Interface language ----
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

// The names of the columns renamed: field -> its name now. The data layer (edits.js) hands its own Map over; nothing
// else changes it, and only the final texts read it: what is passed around are fields.
let currentFieldNames = new Map();

function setFieldNames(names) {
  currentFieldNames = names;
}

// The name a column has now, for a text shown or written to a file. Only once per name: a column may now have the name
// another had at import.
function fieldName(field) {
  return currentFieldNames.has(field) ? currentFieldNames.get(field) : field;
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

// An error whose message can be written again in the other language. source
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
  "page.description": "Find the problems in a table, fix them and export a clean one. Nothing to install, and the table never leaves your computer.",
  "skip": "Skip to main content",
  "sidebar.toggle": "File and columns",
  "brand.label": "Unmess home",
  "nav.label": "Analysis modules",
  "nav.overview": "Checkup",
  "nav.data": "Table",
  "nav.statistics": "Stats",
  "changeFile": "Change file",
  "sidebar.title": "File and columns",
  "sidebar.close": "Close file and columns",
  "sidebar.fields": "Columns",
  "sidebar.status": "Current status",
  "sidebar.headerChange": "Change the header",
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
  "upload.encodingWestern": "Western European (Windows-1252)",
  "upload.encodingAuto": "Detect automatically",
  "upload.download": "Download sample CSV",
  "upload.downloadHref": "examples/sample-orders-en.csv",
  // The rest of the page.
  "status.collapse": "Collapse",
  "sheet.title": "Choose a worksheet to analyze",
  "sheet.label": "Worksheet",
  "sheet.confirm": "Analyze this worksheet",
  // 换一个工作表 (the sidebar's list; the upload page uses the same words).
  "sheetSwitch.toggle": "Change worksheet",
  "sheetSwitch.list": "Worksheets in this file",
  "headerHint.dismiss": "It’s fine",
  "headerPicker.title": "Which rows are the header?",
  "headerPicker.count": "The header has",
  "headerPicker.rows": "The first rows of the file, scrolls sideways",
  "headerPicker.more": "Show 15 more rows",
  "headerPicker.preview": "How it will be read",
  "headerPicker.previewTable": "The column names and the first 3 rows as they will be read, scrolls sideways",
  "sheetSwitch.note": "Switching analyzes that worksheet from scratch: your changes, what you kept as is and the column types you changed here are not kept.",
  "sample.title": "What it finds and helps you fix",
  "sample.note": "A few rows of the sample data",
  "sample.tableWrap": "A few rows of the sample data, scrolls sideways",
  "sample.row": "#",
  "sample.orderId": "Order ID",
  "sample.orderDate": "Order date",
  "sample.city": "City",
  "sample.customer": "Customer",
  "sample.product": "Product",
  "sample.quantity": "Quantity",
  "sample.amount": "Amount",
  "sample.flagged": "Problem found",
  "sample.fixedTo": "Can be fixed to",
  "sample.otherDate": "01/28/2026",
  "sample.chengdu": "Denver",
  "sample.customerDate": "Ethan Ross",
  "sample.lamp": "Desk lamp",
  "sample.amount360": "$360",
  "sample.noteDate": "Different date format",
  "sample.fixDate": "2026-01-28",
  "sample.garbled": "San JosÃ©",
  "sample.customerGarbled": "Mason Hill",
  "sample.paper": "Printer paper",
  "sample.amount420": "$420",
  "sample.noteGarbled": "Garbled text",
  "sample.fixGarbled": "San José",
  "sample.shanghai": "Chicago",
  "sample.customerDuplicate": "Grace Kim",
  "sample.headphones": "Headphones",
  "sample.amount260": "$260",
  "sample.noteDuplicate": "Same as the row above",
  "sample.fixDelete": "Delete this row",
  "sample.hangzhou": "Seattle",
  "sample.customerPlaceholder": "Adam Cross",
  "sample.bag": "Laptop bag",
  "sample.notePlaceholder": "May mean blank",
  "sample.fixBlank": "(blank) or fill in the amount",
  "sample.total": "Total",
  "sample.amount16860": "$16860",
  "sample.noteTotal": "Total row mixed in with the data",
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
  "checkup.remind": "Remind me again",
  // The 数据 module.
  "data.title": "Table",
  "data.table": "Table; press Esc, then Tab to leave it",
  "data.onlyProblems": "Problem rows",
  "data.howTo": "How to",
  "data.howToClose": "Hide",
  "data.tableWrap": "Data table, scrolls both ways",
  "data.goTo": "Go",
  "data.rangeFill": "Fill with one value…",
  "data.addRow": "+ Add row",
  "data.rangeCopy": "Copy",
  "data.rangeClear": "Clear",
  "data.rangeValue": "Fill with",
  "data.rangeCancel": "Cancel",
  "data.rangeUndo": "Undo",
  "data.jump": "One place at a time",
  "data.jumpCategory": "Kind of problem",
  "data.jumpKeep": "Keep as is",
  "data.jumpRemind": "Remind me again",
  "data.jumpPrev": "‹ Previous",
  "data.find": "Find",
  "data.findHint": "Text in the table, or a column name",
  "data.findAll": "Search the whole table",
  "data.findReplace": "Replace…",
  "data.jumpNext": "Next ›",
  "data.jumpExport": "Export rows",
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
  // The bar of undo, redo and the changes, and the list of the changes.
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

// The list separator of the language, for lists built on a per-row path.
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
// and in lower case; its name now. A Latin unit must not follow a letter ("bag" has no kg).
function formatFieldLabelWithUnit(field, unit) {
  const shown = fieldName(field);
  if (!unit) return shown;
  const name = String(shown).normalize("NFKC").trim().toLowerCase();
  const target = unit.toLowerCase();
  const bracketed = [`(${target})`, `[${target}]`, `【${target}】`].some((ending) => name.endsWith(ending));
  const bare = name.endsWith(target) && !(/^[a-z]/.test(target) && /[a-z]/.test(name.charAt(name.length - target.length - 1)));
  return bracketed || bare ? shown : L(`${shown}（${unit}）`, `${shown} (${unit})`);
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
  return L(`「${fieldName(item.field)}」：${parts.join("；")}`, `“${fieldName(item.field)}”: ${parts.join("; ")}`);
}

// One line of "疑似数值列" for a state.numericLooking item.
function formatNumericLookingHint(item) {
  return L(
    `「${fieldName(item.field)}」：去掉空值和像是空值的写法后，${formatInteger(item.valueCount)} 个值里有 ${formatInteger(item.numericCount)} 个能读成数字（${formatPercent(item.ratio)}），其余的如 ${item.samples.join("、")}。如果这一列应该是数字，请修正这些值，或把这一列改成按数字读。`,
    `“${fieldName(item.field)}”: leaving out blanks and values that may mean blank, ${formatInteger(item.numericCount)} of ${enCount(item.valueCount, "value", "values")} can be read as numbers (${formatPercent(item.ratio)}); the others include ${item.samples.join(", ")}. If this column should hold numbers, correct those values, or set this column to be read as Number.`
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
  "这些单元格的公式算出了错误，当作空的（已计入空值）。整行都是错误值的行不会导入，也不在这里列出。",
  "The formulas in these cells returned an error; they count as blank. Rows that are all errors are not imported and are not listed here."
);

// ---- Row numbers ----
// A row's number is what getSourceRowNumber() gives: its row in the file; for a row added at the end, which the file does
// not have, −1 (新 1), −2 (新 2)…; null for a row without one. Every sentence about a row of the table takes its words from
// these functions, so no added row is said with a file row's words. grouped: the digits as 1,234.
function isAddedLine(line) {
  return typeof line === "number" && line < 0;
}

function formatLineDigits(line, grouped) {
  return grouped ? formatInteger(Math.abs(line)) : String(Math.abs(line));
}

// The row's cell, a small button, the rows' column of a CSV: 6 / 新 1; "—" without a number.
function formatLineMark(line, grouped = false) {
  if (line === null || line === undefined) return "—";
  const digits = formatLineDigits(line, grouped);
  return isAddedLine(line) ? L(`新 ${digits}`, `New ${digits}`) : digits;
}

// One row: 第 6 行 / 新 1, Row 6 / New row 1; lower: row 6 / new row 1.
function formatLineName(line, { grouped = false, lower = false } = {}) {
  const digits = formatLineDigits(line, grouped);
  if (isAddedLine(line)) return L(`新 ${digits}`, `${lower ? "new" : "New"} row ${digits}`);
  return L(`第 ${digits} 行`, `${lower ? "row" : "Row"} ${digits}`);
}

// Rows of the file and added ones, their numbers written already: 第 6、71 行和新 2, rows 6, 71 and new 2; 新 1、新 2, new 1, 2.
// fileCount, addedCount: how many rows they are; marked: the texts of the added ones have their 新 (buttons).
function joinLineWords(file, added, { fileCount = file.length, addedCount = added.length, more = false, marked = false } = {}) {
  const one = !file.length && addedCount === 1 && !more;
  const words = [
    file.length ? L(`第 ${file.join("、")} 行`, `${fileCount === 1 && (added.length || !more) ? "row" : "rows"} ${file.join(", ")}`) : "",
    marked ? added.join(Lpick(LIST_SEPARATOR)) : added.length ? L(added.map((text) => `新 ${text}`).join("、"), `${one ? "new row" : "new"} ${added.join(", ")}`) : ""
  ].filter(Boolean).join(L("和", more ? ", " : " and "));
  return more ? L(`${zhGap(words)}等`, `${words} and more`) : words;
}

// Several rows, each by its number (none null), English without a capital. buttons: the HTML of each, its text formatLineMark().
function formatLines(lines, more = false, { grouped = true, buttons = null } = {}) {
  const texts = buttons || lines.map((line) => formatLineDigits(line, grouped));
  const pick = (added) => texts.filter((text, position) => isAddedLine(lines[position]) === added);
  return joinLineWords(pick(false), pick(true), { more, marked: Boolean(buttons) });
}

// From one row to another: 第 5–32 行 / 新 1–3 / 第 3 行到新 2, rows 5–32 / new 1–3 / row 3 to new 2.
function formatLineSpan(first, last) {
  if (!isAddedLine(first) && isAddedLine(last)) return L(`${formatLineName(first)}到${formatLineName(last)}`, `${formatLineName(first, { lower: true })} to new ${formatLineDigits(last)}`);
  const digits = `${formatLineDigits(first)}–${formatLineDigits(last)}`;
  return isAddedLine(first) ? L(`新 ${digits}`, `new ${digits}`) : L(`第 ${digits} 行`, `rows ${digits}`);
}

// Chinese that follows a Latin letter or a digit is set off by a space.
function zhGap(text) {
  return /[A-Za-z0-9]$/.test(text) ? `${text} ` : text;
}

// The first rows of a quality category, each a button (HTML, already escaped).
function formatQualityLineButtons(lines, buttons, more) {
  return capitalizeFirst(formatLines(lines, more, { buttons }));
}

function formatTotalMatchedFields(fields) {
  if (fields.length <= TOTAL_MATCHED_FIELD_LIMIT) return fields.map(fieldName).join(Lpick(LIST_SEPARATOR));
  const shown = fields.slice(0, TOTAL_MATCHED_FIELD_LIMIT).map(fieldName);
  return L(`${shown.join("、")} 等 ${fields.length} 列`, `${shown.join(", ")} and others (${fields.length} columns in all)`);
}

// "第 5–32 行之和（28 行）", "第 2–13 行中的明细之和（9 行）" when other rows lie in between,
// "第 9 行（只有 1 行）", or the range in words for a table without row numbers.
function formatTotalAddends({ scope, firstLine, lastLine, rowCount, contiguous }) {
  const count = formatInteger(rowCount);
  if (firstLine === null || lastLine === null) {
    return L(`${scope === "all" ? "全表" : "上方"} ${count} 行明细之和`, `the sum of ${enCount(rowCount, "detail row", "detail rows")} ${scope === "all" ? "in the whole table" : "above"}`);
  }
  if (rowCount === 1) return L(`${formatLineName(firstLine)}（只有 1 行）`, `${formatLineName(firstLine, { lower: true })} (1 row only)`);
  const lines = formatLineSpan(firstLine, lastLine);
  if (contiguous) return L(`${zhGap(lines)}之和（${count} 行）`, `the sum of ${lines} (${count} rows)`);
  const from = !isAddedLine(firstLine) && isAddedLine(lastLine);
  return L(`${zhGap(lines)}中的明细之和（${count} 行）`, `the sum of the detail rows ${from ? "from" : "among"} ${lines} (${count} rows)`);
}

// Deleted rows still take part in the totals check; a match that adds a deleted row says
// so: "（含已删除的第 4 行）", "（含已删除的 2 行）" when one has no file row.
function formatTotalDeletedAddends(match) {
  const lines = match.deletedLines;
  if (!Array.isArray(lines) || !lines.length) return "";
  if (lines.every((line) => line !== null)) return L(`（含已删除的${formatLines(lines, false, { grouped: false })}）`, ` (including deleted ${formatLines(lines, false, { grouped: false })})`);
  return L(`（含已删除的 ${formatInteger(lines.length)} 行）`, ` (including ${enCount(lines.length, "deleted row", "deleted rows")})`);
}

// "销售额、成本等于第 5–32 行之和（28 行）": the 说明 of a suspected total's problem row.
// In the Chinese sentence a field list that ends in an ASCII letter or digit ("Quantity",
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
    `${item.line === null ? "有一行" : formatLineName(item.line)}「${item.label}」：${formatSuspectedTotalMatches(item)}。`,
    `${item.line === null ? "A row" : formatLineName(item.line)} “${item.label}”: ${formatSuspectedTotalMatches(item)}.`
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
      `${line === null ? "有一行" : formatLineName(line)}「${formatSkippedRowPreview([label])}」疑似合计行，可以在“数据体检”里处理。`,
      `${line === null ? "A row" : formatLineName(line)} “${formatSkippedRowPreview([label])}” looks like a total row; you can deal with it on Checkup.`
    );
  }
  const lines = items.map((item) => item.line);
  const named = !lines.some((line) => line === null);
  const rows = named ? formatLines(lines.slice(0, STATUS_ROW_NUMBER_LIMIT), lines.length > STATUS_ROW_NUMBER_LIMIT, { grouped: false }) : "";
  return L(
    `发现 ${formatInteger(items.length)} 行疑似合计 / 小计${rows ? `（${rows}）` : ""}，可以在“数据体检”里处理。`,
    `Found ${formatInteger(items.length)} possible total or subtotal rows${rows ? ` (${rows})` : ""}; you can deal with them on Checkup.`
  );
}

// ---- The rows the statistics do not count: the deleted ones and the kept total rows ----
// "（另有 1 行合计不算进来）", or "" when every row counts; the deleted rows are said apart: "（删掉 1 行）",
// "（删掉 1 行，另有 2 行合计不算进来）".
function formatNotCountedTail(totalCount, deletedCount = 0) {
  if (!totalCount && !deletedCount) return "";
  const totals = enCount(totalCount, "total row", "total rows");
  if (!deletedCount) return L(`（另有 ${formatInteger(totalCount)} 行合计不算进来）`, ` (${totals} not counted)`);
  return L(
    `（删掉 ${formatInteger(deletedCount)} 行${totalCount ? `，另有 ${formatInteger(totalCount)} 行合计不算进来` : ""}）`,
    ` (${formatInteger(deletedCount)} deleted${totalCount ? `, ${totals} not counted` : ""})`
  );
}

// The scope sentence of #globalFilterSummary; the statistics page (#statisticsScope) has it when rows are not counted.
// Every row counted: the plain sentence.
function formatAnalysisScope(includedCount, totalCount, deletedCount = 0) {
  const tail = formatNotCountedTail(totalCount, deletedCount);
  if (tail) return L(`${formatInteger(includedCount)} 行${tail}`, `${enCount(includedCount, "row", "rows")}${tail}`);
  return L(`全部 ${formatInteger(includedCount)} 行`, includedCount === 1 ? "1 row" : `All ${formatInteger(includedCount)} rows`);
}

// The export panel. What the cleaned table's file holds: “41 行 × 9 列，删掉了 1 行”; null: no
// column is left to write. blank: the rows with every cell blank, which are not written.
const EXPORT_NO_COLUMN = Lp("每一列都去掉了，没有可以导出的列。", "Every column was removed; there is no column to export.");

function formatCleanedExportSize(size) {
  if (!size) return Lpick(EXPORT_NO_COLUMN);
  const { count, columns, deleted, blank } = size;
  return [
    L(`${formatInteger(count)} 行 × ${formatInteger(columns)} 列`, `${enCount(count, "row", "rows")} × ${enCount(columns, "column", "columns")}`),
    deleted ? L(`删掉了 ${formatInteger(deleted)} 行`, `${enCount(deleted, "row", "rows")} deleted`) : "",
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
// Under the cleaned table when the file read was an Excel file. The table changed while it was made.
const EXPORT_DATA_ONLY = Lp("只有数据，Excel 里原来的颜色、公式和列宽不会带过来。", "Only the data: the colors, formulas and column widths of the original Excel file are not carried over.");

function formatCsvQuotedCells(count) {
  return L(
    `有 ${formatInteger(count)} 格以 = + - @ 开头，前面会加一个 '，免得 Excel 当成公式。`,
    `${enCount(count, "cell starts", "cells start")} with = + - @. ${count === 1 ? "It gets" : "Each gets"} a ' in front, so Excel does not read it as a formula.`
  );
}

function formatLeadingZeroColumns(fields) {
  const count = fields.length;
  return count === 1
    ? L(`「${fieldName(fields[0])}」里有以 0 开头的数，这一列在 Excel 里写成文字，免得开头的 0 丢掉。`, `“${fieldName(fields[0])}” has numbers that start with 0. The Excel file keeps this column as text, so the zeros are not lost.`)
    : L(`「${fieldName(fields[0])}」等 ${formatInteger(count)} 列里有以 0 开头的数，这几列在 Excel 里写成文字，免得开头的 0 丢掉。`, `${enCount(count, "column", "columns")}, “${fieldName(fields[0])}” among them, have numbers that start with 0. The Excel file keeps these columns as text, so the zeros are not lost.`);
}

const EXPORT_TABLE_CHANGED = Lp("表刚刚改过，这次没有下载。请再点一次“下载”。", "The table has just changed, so nothing was downloaded. Press Download again.");

function formatExportFailed(error) {
  return L(`导出失败：${errorText(error)}`, `The export failed: ${errorText(error)}`);
}

// A cell Excel cannot hold; the Excel file is not written.
function formatCleanedXlsxProblem({ line, field, kind }) {
  const at = L(`${line === null ? "没有行号的一行" : formatLineName(line)}「${fieldName(field)}」`, `${line === null ? "A row without a file row" : formatLineName(line)}, “${fieldName(field)}”`);
  return kind === "long"
    ? L(`${at}的文字超过 Excel 一格能放的 32,767 个字，没有导出 Excel。请导出 CSV。`, `${at}: the text is longer than the 32,767 characters an Excel cell holds, so the Excel file was not exported. Export CSV instead.`)
    : L(`${at}里有一个不完整的字符，Excel 存不下，没有导出 Excel。请导出 CSV。`, `${at} holds a broken character that Excel cannot store, so the Excel file was not exported. Export CSV instead.`);
}

// The 数据 module's page line: every row of the file (the rows not counted are shown too).
// shownCount: with 只看有问题的行, the rows listed; the rest is still of the whole table.
function formatDataPageInfo(page, pageCount, rowCount, deletedCount = 0, totalCount = 0, shownCount = null) {
  if (shownCount !== null) {
    const pages = pageCount > 1 ? L(`第 ${formatInteger(page)} / ${formatInteger(pageCount)} 页，`, `Page ${formatInteger(page)} of ${formatInteger(pageCount)}, `) : "";
    return pages + L(
      `现在显示 ${formatInteger(shownCount)} 行，整份表 ${formatInteger(rowCount)} 行${formatDataRowsApart(deletedCount, totalCount)}`,
      `${pages ? "showing" : "Showing"} ${formatInteger(shownCount)} of ${enCount(rowCount, "row", "rows")}${formatDataRowsApart(deletedCount, totalCount)}`
    );
  }
  return L(
    `第 ${formatInteger(page)} / ${formatInteger(pageCount)} 页，共 ${formatInteger(rowCount)} 行${formatDataRowsApart(deletedCount, totalCount)}`,
    `Page ${formatInteger(page)} of ${formatInteger(pageCount)}, ${enCount(rowCount, "row", "rows")}${formatDataRowsApart(deletedCount, totalCount)}`
  );
}

// The rows that stay in their place and are not exported, or not counted.
function formatDataRowsApart(deletedCount, totalCount) {
  return [
    deletedCount ? L(`，删掉了 ${formatInteger(deletedCount)} 行`, `, ${formatInteger(deletedCount)} deleted`) : "",
    totalCount ? L(`，${formatInteger(totalCount)} 行合计不进统计`, `, ${enCount(totalCount, "total row", "total rows")} not in stats`) : ""
  ].join("");
}

// 怎么操作, what to press and what it does. Ctrl is ⌘ on a Mac; a touch screen has
// four of them, in its own words.
function listDataHowTo({ touch = false, mac = false } = {}) {
  const key = mac ? "⌘" : "Ctrl";
  if (touch) {
    return [
      [L("点一下再打字", "Tap, then type"), L("换掉这一格", "Replaces the cell")],
      [L("点行号", "Tap a row number"), L("删除这一行", "Delete the row")],
      [L("点列名", "Tap a column name"), L("改列名、查找替换、改类型、去掉", "Rename, replace, change type, remove")],
      ["↶ ↷", L("撤销 / 重做", "Undo / redo")]
    ];
  }
  return [
    [L("直接打字", "Just type"), L("换掉这一格", "Replaces the cell")],
    [L("双击，或按 Enter", "Double-click or Enter"), L("在原来的字上改", "Edits what is there")],
    [L("拖动，或按住 Shift 点", "Drag, or hold Shift and click"), L("选一片，一起填、清空", "Selects a block to fill or clear")],
    [L("打完按 Enter、Tab 或方向键", "Then Enter, Tab or an arrow"), L("存下，走到下一格", "Keeps it and moves on")],
    ["Delete", L("清空选中的格", "Clears the selected cells")],
    [`${key} + C / X / V`, L("复制、剪切、粘贴，和 Excel 通用", "Copy, cut and paste, to and from Excel too")],
    [`${key} + Z / Y`, L("撤销 / 重做", "Undo / redo")],
    [L(`${key} + 方向键`, `${key} + arrow`), L("跳到头尾；加 Shift 一路选上", "Jumps to the edge; with Shift, selects")],
    [`${key} + D`, L("照最上面一格往下填", "Fills down from the top cell")],
    [L("点行号、列名", "Click a row number or name"), L("选整行、整列；拖着选几个", "Selects it; drag for several")],
    [L("右键", "Right-click"), L("菜单：删除、改列名、改类型……", "Menu: delete, rename, change type…")],
    [L("拖右下角的小方块", "Drag the corner square"), L("往下填；选了两个数就接着数", "Fills down; from two numbers, counts on")],
    [`${key} + F`, L("查整张表", "Searches the whole table")],
    [L("拖列名右边的线", "Drag a name’s right edge"), L("改列宽；双击按内容调", "Sets the width; double-click to fit")]
  ];
}

// The words before and after the row box, and the row that is not in the table.
const DATA_GO_TO_WORDS = Lp(["跳到第", "行"], ["Go to row", ""]);

function formatDataRowNotFound(line) {
  return L(`文件里没有第 ${line} 行（可能是表头、空行或标题行）。`, `Row ${line} is not in the table (it may be the header, a blank row or a title row).`);
}

// A row number as a button that goes to it in the 数据 module.
function formatDataRowButton(line) {
  return L(`在数据表里看${formatLineName(line, { grouped: true })}`, `Show ${formatLineName(line, { grouped: true, lower: true })} in the table`);
}

function formatDataRowNumberNeeded() {
  return L("请填一个行号，比如 25。", "Enter a row number, such as 25.");
}

// The bar that goes from one place of a kind to the next. A place is a cell
// (a row for the kinds of whole rows); the rows are named when they are not as many.
const DATA_JUMP_WHOLE_CARD = Lp("这张卡片的全部", "Everything on this card");
// Opened from a finding of 其他发现; the findings with places, as the bar names them.
const DATA_JUMP_WHOLE_FINDING = Lp("这条发现的全部", "Everything in this finding");
const CHECKUP_FINDING_NAMES = Object.freeze({
  idDuplicate: Lp("编号重复", "Duplicate IDs"),
  blanks: Lp("空值", "Blanks"),
  maybe: Lp("像是空值的写法", "Values that may mean blank"),
  outliers: Lp("偏大或偏小", "Unusually high or low"),
  labelMismatch: Lp("写着合计或小计", "Labelled as totals"),
  garbled: Lp("乱码", "Garbled text"),
  mistyped: Lp("像是填错的格", "May be mistyped")
});
// One place in the note of an exported row whose places are in several columns: 「日期」空值.
function formatExportedPlace(field, note) {
  return L(`「${fieldName(field)}」${note}`, `“${fieldName(field)}”: ${note}`);
}

function formatRowsExported(count, fileName) {
  return L(`已导出 ${formatInteger(count)} 行：${fileName}`, `Exported ${enCount(count, "row", "rows")}: ${fileName}`);
}

const EXPORTED_PLACE_SEPARATOR = Lp("；", "; ");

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

// Every place of the kind chosen on a card's bar is kept.
const DATA_JUMP_ALL_KEPT = Lp("这一类剩下的你都说过不用改。", "You chose to keep the rest of these as is.");
// At a place kept before, on a bar that still lists it.
const DATA_JUMP_KEPT_BEFORE = Lp("你说过不用改", "You chose to keep this as is");
const DATA_JUMP_HANDLED = Lp("这一类都处理了。", "All of these are handled.");
// The kinds without a card.
const DATA_JUMP_KIND_NAMES = Object.freeze({
  missing: Lp("空值", "Blanks"),
  outlier: Lp("偏大或偏小的值", "Unusually high or low values"),
  idDuplicate: Lp("编号重复", "Duplicate IDs"),
  garbled: CHECKUP_FINDING_NAMES.garbled,
  mistyped: CHECKUP_FINDING_NAMES.mistyped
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
    `${line === null ? "没有行号的一行" : formatLineName(line)}${field === null ? "" : `「${fieldName(field)}」：${value || "（空值）"}`}，第 ${formatInteger(position)} / ${formatInteger(count)} 处`,
    `${line === null ? "A row without a number" : formatLineName(line)}${field === null ? "" : `, “${fieldName(field)}”: ${value || "(Blank)"}`}, ${formatInteger(position)} of ${formatInteger(count)}`
  );
}

// The selected cell's input, for a screen reader: “第 24 行「金额」：约300”, a blank one “…：（空值）”;
// value null (the open editor, whose text is read as it is typed): “第 24 行「金额」”.
function formatDataCellLabel(line, field, value) {
  return L(
    `${line === null ? "没有行号的一行" : formatLineName(line)}「${fieldName(field)}」${value === null ? "" : `：${value || "（空值）"}`}`,
    `${line === null ? "A row without a number" : formatLineName(line)}, “${fieldName(field)}”${value === null ? "" : `: ${value || "(Blank)"}`}`
  );
}

// ---- Adding a row ----
// The blank row under the last one, and what is said about it.
const DATA_ADD_ROW_MARK = Lp("＋", "+");
const DATA_ADD_ROW = Lp("加一行", "Add a row");
const DATA_ADD_ROW_LEFT = Lp("要加的行不在有问题的行里，已改回显示整份表。", "A new row is not one of the problem rows. The whole table is shown again.");

function formatDataAddCellLabel(field) {
  return L(`加一行「${fieldName(field)}」`, `Add a row, “${fieldName(field)}”`);
}

// The table has as many rows as it can. pasted: nothing of a paste went in.
function formatDataRowsFull(limit, pasted = false) {
  return L(`最多 ${formatInteger(limit)} 行，没有${pasted ? "粘贴" : "加上"}。`, `A table can have at most ${formatInteger(limit)} rows; nothing was ${pasted ? "pasted" : "added"}.`);
}

// The file's last row is a total: 第 45 行写着合计，它的数不含新加的行。
function formatDataTotalAbove(line) {
  return line === null
    ? L("末尾有一行写着合计，它的数不含新加的行。", "The last row is a total; its figures do not include the new row.")
    : L(`${formatLineName(line, { grouped: true })}写着合计，它的数不含新加的行。`, `${formatLineName(line, { grouped: true })} is a total; its figures do not include the new row.`);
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

// The bar's button that opens the list of the changes: “改动 2 处 ›”.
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

// Where a change comes from, in the list of the changes (its tool's name) and in the change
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
  const named = field === null ? L(`${formatInteger(columns)} 列`, enCount(columns, "column", "columns")) : L(`「${fieldName(field)}」`, `“${fieldName(field)}”`);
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
  const kind = Lpick(CHECKUP_KIND_NAMES[card] || CHECKUP_FINDING_NAMES[card]);
  return L(`${name}${kind}，${named}${field === null ? " " : ""}${cells}`, `${name}${kind}, ${named}, ${cells}`);
}

// A card's rows deleted: 删除多出来的 12 行（整行重复） / 删除 5 行疑似合计.
function formatDataCardRowsDeleted(card, count) {
  return card === "duplicateRows"
    ? L(`删除多出来的 ${formatInteger(count)} 行（整行重复）`, `Deleted ${enCount(count, "extra row", "extra rows")} (duplicate rows)`)
    : L(`删除 ${formatInteger(count)} 行疑似合计`, `Deleted ${enCount(count, "possible total row", "possible total rows")}`);
}

// 粘贴：第 24–26 行，6 格, the rows it changed; without file rows, the cells alone.
function formatDataPasteChange(lines, count) {
  const cells = L(`${formatInteger(count)} 格`, enCount(count, "cell", "cells"));
  const rows = formatDataRowRanges(lines);
  return rows ? L(`粘贴：${rows}，${cells}`, `Paste: ${rows}, ${cells}`) : L(`粘贴：${cells}`, `Paste: ${cells}`);
}

// Several cells given one text: 「月薪」填成 8000，5 格 / 「月薪」清空，5 格 / 3 列清空，15 格.
function formatDataFillChange({ value, field, columns, count }, full) {
  const cells = L(`${formatInteger(count)} 格`, enCount(count, "cell", "cells"));
  const named = field === null ? L(`${formatInteger(columns)} 列`, enCount(columns, "column", "columns")) : L(`「${fieldName(field)}」`, `“${fieldName(field)}”`);
  const text = formatDataChangeText(value, full);
  return value === ""
    ? L(`${named}清空，${cells}`, `Cleared ${named}, ${cells}`)
    : L(`${named}填成 ${text}，${cells}`, `Filled ${named} with ${text}, ${cells}`);
}

// One step of the list of the changes. change: from describeTableStep(): one cell “第 24 行「金额」约300 → 300”
// (pasted: “粘贴：…” before it), several “「月薪」填成 8000，5 格”, or “改了 100 格” of several texts, rows “删除第 28 行” / “删除 3 行（第 7–9 行）”, “恢复第 28 行”,
// “加了 2 行（新 2–3）” (count: the cells it changed in the rows above),
// a column “去掉「备注」” / “恢复「备注」”, the rest as above. undone: “（已撤销）” after it.
function formatDataChange({ kind, source, line, grouped = false, field, before, after, value, count, lines, card, columns, change }, undone, full = false) {
  let text;
  if (kind === "rule") {
    text = formatDataRuleChange({ source, card, field, columns, change, count }, full);
  } else if (kind === "paste") {
    text = formatDataPasteChange(lines, count);
  } else if (kind === "cell") {
    const was = formatDataChangeText(before, full);
    const now = formatDataChangeText(after, full);
    text = L(
      `${line === null ? "没有行号的一行" : formatLineName(line, { grouped })}「${fieldName(field)}」${was} → ${now}`,
      `${line === null ? "A row without a number" : formatLineName(line, { grouped })}, “${fieldName(field)}”: ${was} → ${now}`
    );
    if (source === "paste") text = L(`粘贴：${text}`, `Paste: ${text}`);
  } else if (kind === "cells" && value !== undefined) {
    text = formatDataFillChange({ value, field, columns, count }, full);
  } else if (kind === "cells") {
    text = L(`改了 ${formatInteger(count)} 格`, `Changed ${enCount(count, "cell", "cells")}`);
  } else if (kind === "deleteRows" || kind === "restoreRows") {
    const deleting = kind === "deleteRows";
    const ranges = lines.length > 1 && !card ? formatDataRowRanges(lines) : "";
    if (card) text = formatDataCardRowsDeleted(card, lines.length);
    else if (lines.length > 1) text = L(`${deleting ? "删除" : "恢复"} ${formatInteger(lines.length)} 行${ranges ? `（${ranges}）` : ""}`, `${deleting ? "Deleted" : "Restored"} ${enCount(lines.length, "row", "rows")}${ranges ? ` (${ranges})` : ""}`);
    else text = L(`${deleting ? "删除" : "恢复"}${lines[0] === null ? "没有行号的一行" : formatLineName(lines[0])}`, `${deleting ? "Deleted" : "Restored"} ${lines[0] === null ? "a row without a number" : formatLineName(lines[0], { lower: true })}`);
  } else if (kind === "addRows") {
    text = L(`加了 ${formatInteger(lines.length)} 行（${formatDataRowRanges(lines)}）`, `Added ${enCount(lines.length, "row", "rows")} (${formatDataRowRanges(lines)})`);
    if (count) text += L(`，改了 ${formatInteger(count)} 格`, `, changed ${enCount(count, "cell", "cells")}`);
  } else if (kind === "renameField") {
    text = L(`列名「${formatDataChangeText(before, full)}」改成「${formatDataChangeText(after, full)}」`, `Renamed “${formatDataChangeText(before, full)}” to “${formatDataChangeText(after, full)}”`);
  } else {
    text = L(`${kind === "dropField" ? "去掉" : "恢复"}「${fieldName(field)}」`, `${kind === "dropField" ? "Removed" : "Restored"} “${fieldName(field)}”`);
  }
  return undone ? `${text}${L("（已撤销）", " (undone)")}` : text;
}

// The strip under the bar while changes wait, its words while they are checked, the sentence
// after a press that checked them first, and the go-to bar's half sentence.
function formatDataRecheckWaiting(count) {
  return L(
    `有 ${formatInteger(count)} 处改动还没重新体检。数据体检和逐处跳转还是改之前的。`,
    `${enCount(count, "change has", "changes have")} not been checked again. Checkup and the step-by-step view still show the table as it was.`
  );
}
const DATA_RECHECKING = Lp("正在重新体检…", "Checking again…");
const DATA_RECHECKED = Lp("刚才的改动已经重新体检，数字可能变了，请再确认一次。", "The recent changes have been checked again, and the numbers may have changed. Please confirm once more.");
const DATA_JUMP_NOT_RECHECKED = Lp("（还没重新体检）", " (not checked again yet)");

// A cell of a removed column (去掉这一列).
function formatDataCellDropped(field) {
  return L(`「${fieldName(field)}」这一列已去掉，恢复这一列后才能改。`, `“${fieldName(field)}” was removed; restore the column to change it.`);
}

// ---- How a column is read ----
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
  return L(`「${fieldName(field)}」按什么读`, `Read “${fieldName(field)}” as`);
}

// “1 格认不出”, “42 格都认不出”. all: none of the column's cells can be read that way.
function formatFieldTypeFailures({ count, all }) {
  if (all && count > 1) return L(`${formatInteger(count)} 格都认不出`, `None of ${formatInteger(count)} cells recognized`);
  return L(`${formatInteger(count)} 格认不出`, `${enCount(count, "cell", "cells")} not recognized`);
}

// The square before a column in the sidebar, for a screen reader.
function formatFieldTypeSquare(field, typeKey) {
  if (typeKey === "ignore") return L(`「${fieldName(field)}」不检查，改`, `“${fieldName(field)}” is not checked. Change`);
  return L(`「${fieldName(field)}」按${fieldTypeLabel(typeKey)}读，改`, `“${fieldName(field)}” is read as ${fieldTypeLabel(typeKey)}. Change`);
}

// The column menu's first item: 按什么读： and the type.
function formatDataColumnType(typeKey) {
  return [L("按什么读：", "Read as: "), fieldTypeLabel(typeKey)];
}

// “「金额」改成按编号读了，已经重新检查。”, with the cells the type cannot read.
function formatFieldTypeChanged(field, typeKey, failures) {
  const changed = typeKey === "ignore"
    ? L(`「${fieldName(field)}」改成不检查了，已经重新检查。`, `“${fieldName(field)}” is no longer checked; the table was checked again.`)
    : L(`「${fieldName(field)}」改成按${fieldTypeLabel(typeKey)}读了，已经重新检查。`, `“${fieldName(field)}” is now read as ${fieldTypeLabel(typeKey)}; the table was checked again.`);
  if (!failures.count) return changed;
  const words = formatFieldTypeFailures(failures);
  return changed + (typeKey === "numeric" ? L(`${words}，不算进合计和平均。`, ` ${words}; left out of totals and averages.`) : L(`${words}。`, ` ${words}.`));
}

// Several columns at once (the toast's 按数字读): 3 列改成按数字读了，已经重新检查。
function formatFieldTypesChanged(count, typeKeys) {
  const as = typeKeys.map(fieldTypeLabel).join(L("或", " or "));
  return L(`${formatInteger(count)} 列改成按${as}读了，已经重新检查。`, `${enCount(count, "column is", "columns are")} now read as ${as}; the table was checked again.`);
}

function formatFieldTypesRunning(count) {
  return L(`正在重新检查这 ${formatInteger(count)} 列……`, `Checking these ${enCount(count, "column", "columns")} again…`);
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
  if (typeKey === "ignore") return L(`正在重新检查，不再检查「${fieldName(field)}」……`, `Checking again without “${fieldName(field)}”…`);
  return L(`正在按${fieldTypeLabel(typeKey)}重新检查「${fieldName(field)}」……`, `Checking “${fieldName(field)}” again as ${fieldTypeLabel(typeKey)}…`);
}

function formatSidebarTypes(count) {
  return L(`${formatInteger(count)} 列`, enCount(count, "column", "columns"));
}

// The line over the 数据 table: “「金额」现在按数字读了。”
// after deleting or restoring rows, or undoing or redoing that, the cause comes
// first: “删掉第 6 行以后，「门店」按文字读了。” cause: { how, kind, rows, lines } or null.
function formatDataReadingChanged({ field, typeKey }, cause = null) {
  if (cause) {
    const said = formatDataReadingCause(cause);
    if (typeKey === "numeric") return L(`${said}「${fieldName(field)}」按数字读了。`, `${said}“${fieldName(field)}” reads as numbers.`);
    if (typeKey === "date") return L(`${said}「${fieldName(field)}」按日期读了。`, `${said}“${fieldName(field)}” reads as dates.`);
    if (typeKey === "category") return L(`${said}「${fieldName(field)}」按文字读了。`, `${said}“${fieldName(field)}” reads as text.`);
    if (typeKey === "id") return L(`${said}「${fieldName(field)}」是编号列了。`, `${said}“${fieldName(field)}” is an ID column.`);
    return L(`${said}「${fieldName(field)}」不参与分析了。`, `${said}“${fieldName(field)}” is no longer analyzed.`);
  }
  if (typeKey === "numeric") return L(`「${fieldName(field)}」现在按数字读了。`, `“${fieldName(field)}” is now read as numbers.`);
  if (typeKey === "date") return L(`「${fieldName(field)}」现在按日期读了。`, `“${fieldName(field)}” is now read as dates.`);
  if (typeKey === "category") return L(`「${fieldName(field)}」现在按文字读了。`, `“${fieldName(field)}” is now read as text.`);
  if (typeKey === "id") return L(`「${fieldName(field)}」现在是编号列了。`, `“${fieldName(field)}” is now an ID column.`);
  return L(`「${fieldName(field)}」现在不参与分析了。`, `“${fieldName(field)}” is no longer analyzed.`);
}

// The cause of a reading changed: 加了 1 行以后， / 删掉第 6 行以后， / 删掉 4 行以后， / 恢复第 6 行以后， / 撤销以后， / 重做以后，.
function formatDataReadingCause({ how, kind, lines }) {
  if (how === "undo") return L("撤销以后，", "After undoing, ");
  if (how === "redo") return L("重做以后，", "After redoing, ");
  if (kind === "addRows") return L(`加了 ${formatInteger(lines.length)} 行以后，`, `After adding ${enCount(lines.length, "row", "rows")}, `);
  const line = lines.length === 1 ? lines[0] : null;
  const one = line !== null && line !== undefined;
  const name = one ? formatLineName(line, { grouped: true, lower: true }) : "";
  if (kind === "deleteRows") {
    return one
      ? L(`删掉${zhGap(name)}以后，`, `After deleting ${name}, `)
      : L(`删掉 ${formatInteger(lines.length)} 行以后，`, `After deleting ${enCount(lines.length, "row", "rows")}, `);
  }
  return one
    ? L(`恢复${zhGap(name)}以后，`, `After restoring ${name}, `)
    : L(`恢复 ${formatInteger(lines.length)} 行以后，`, `After restoring ${enCount(lines.length, "row", "rows")}, `);
}

// The 数据 table's own words, read once per draw (Lpick), never per row.
const DATA_AREA_ROW_HEAD = Lp("行", "Row");
const DATA_AREA_NOT_COUNTED_TAG = Lp("不进统计", "Not in stats");

// A deleted row's tag, and the row menu's words.
const DATA_AREA_DELETED_TAG = Lp("已删除", "Deleted");

// 只看有问题的行: a row that has no problem any more, the line over the table, and what is
// said when the whole table is back, a paste would reach rows not shown, or a panel changes them too.
const DATA_AREA_FIXED_TAG = Lp("已改好", "Fixed");
const DATA_AREA_KEPT_TAG = Lp("不用改", "Kept as is");
const DATA_VIEW_COLLAPSE = Lp("收起改好的", "Hide fixed rows");
const DATA_VIEW_DONE = Lp("有问题的行都改好了，已显示整份表。", "All the problem rows are fixed. The whole table is shown.");
// The same with rows the user kept as they are among them.
const DATA_VIEW_COLLAPSE_KEPT = Lp("收起处理过的", "Hide handled rows");
const DATA_VIEW_DONE_KEPT = Lp("有问题的行都处理过了，已显示整份表。", "All the problem rows are handled. The whole table is shown.");
const DATA_VIEW_PASTE_REFUSED = Lp("这次粘贴会改到没显示的行。先关掉“只看有问题的行”再粘贴。", "This paste would change rows that are not shown. Turn off “Problem rows” first, then paste.");
const DATA_VIEW_WHOLE_TABLE = Lp("会改整张表，包括现在没显示的行。", "This changes the whole table, including rows not shown now.");

function formatDataViewFixed(count, kept = false) {
  if (kept) return L(`${formatInteger(count)} 行刚处理过，先留在原处`, `${enCount(count, "row", "rows")} just handled, left in place for now`);
  return L(`${formatInteger(count)} 行刚改好，先留在原处`, `${enCount(count, "row", "rows")} just fixed, left in place for now`);
}

// line: the file row gone to, or null.
function formatDataViewLeft(line) {
  return L(
    `${line === null ? "这一行" : zhGap(formatLineName(line, { grouped: true }))}不在有问题的行里，已改回显示整份表。`,
    `${line === null ? "This row" : formatLineName(line, { grouped: true })} is not one of the problem rows. The whole table is shown again.`
  );
}

// An undo or a redo also changed rows that are not listed.
function formatDataViewUnseen(count) {
  return L(`这一步还改到了 ${formatInteger(count)} 行没显示的。`, `This step also changed ${enCount(count, "row that is", "rows that are")} not shown.`);
}
// By a removed column's name (its struck-through name alone is hard to see).
const DATA_AREA_DROPPED_TAG = Lp("已去掉", "Removed");
const DATA_ROW_DELETE = Lp("删除这一行", "Delete this row");
const DATA_ROW_RESTORE = Lp("恢复这一行", "Restore this row");
const DATA_ROW_DELETE_NOTE = Lp(
  "导出时不要，分析里也不算；随时能恢复。",
  "Left out of the export and the analysis; you can restore it at any time."
);

// The row menu's name, for a screen reader.
function formatDataRowMenuLabel(line) {
  return line === null ? L("没有行号的一行", "A row without a file row number") : formatLineName(line);
}

// The menu of several rows. Their numbers as ranges, at most DATA_ROW_RANGE_LIMIT of them
// (then 等), or "" when one has none: 第 7–9、12 行和新 1–3.
const DATA_ROW_RANGE_LIMIT = 5;
function formatDataRowRanges(lines) {
  if (lines.some((line) => line === null || line === undefined)) return "";
  const ranges = [];
  lines.forEach((line) => {
    const last = ranges[ranges.length - 1];
    // 44 and 新 1 do not follow one another.
    if (last && isAddedLine(line) === isAddedLine(last[1]) && line === last[1] + (isAddedLine(line) ? -1 : 1)) last[1] = line;
    else ranges.push([line, line]);
  });
  const shown = ranges.slice(0, DATA_ROW_RANGE_LIMIT);
  const pick = (added) => shown.filter(([from]) => isAddedLine(from) === added);
  const textsOf = (list) => list.map(([from, to]) => (from === to ? formatLineDigits(from, true) : `${formatLineDigits(from, true)}–${formatLineDigits(to, true)}`));
  const countOf = (list) => list.reduce((sum, [from, to]) => sum + Math.abs(to - from) + 1, 0);
  const [file, added] = [pick(false), pick(true)];
  return joinLineWords(textsOf(file), textsOf(added), { fileCount: countOf(file), addedCount: countOf(added), more: ranges.length > DATA_ROW_RANGE_LIMIT });
}

// 删除这 3 行（第 7–9 行）, the rows not deleted among those chosen.
function formatDataRowsDelete(lines) {
  const ranges = formatDataRowRanges(lines);
  return L(
    `删除这 ${formatInteger(lines.length)} 行${ranges ? `（${ranges}）` : ""}`,
    `${lines.length === 1 ? "Delete this row" : `Delete these ${formatInteger(lines.length)} rows`}${ranges ? ` (${ranges})` : ""}`
  );
}

// The rows chosen by their numbers: 删除这一行 or 删除这 3 行 of those not deleted, 恢复 when all of them are.
function formatDataRowsAction({ live, deleted }) {
  if (live.length) return live.length === 1 ? Lpick(DATA_ROW_DELETE) : L(`删除这 ${formatInteger(live.length)} 行`, `Delete these ${formatInteger(live.length)} rows`);
  return deleted.length === 1 ? Lpick(DATA_ROW_RESTORE) : formatDataRowsRestore(deleted.length);
}

// 恢复这 2 行, the deleted ones.
function formatDataRowsRestore(count) {
  return L(`恢复这 ${formatInteger(count)} 行`, count === 1 ? "Restore this row" : `Restore these ${formatInteger(count)} rows`);
}

function formatDataRowsMenuLabel(count) {
  return L(`选中的 ${formatInteger(count)} 行`, `${enCount(count, "row", "rows")} selected`);
}

// A column name's menu, and the bar of 整列为空 / 整列只有一个值.
const DATA_COLUMN_DROP = Lp("去掉这一列", "Remove this column");
// On the bar of a whole-row place.
const DATA_JUMP_DELETE_ROW = Lp("删除这一行", "Delete this row");
const DATA_COLUMN_RESTORE = Lp("恢复这一列", "Restore this column");

// ---- The 一起改 panel over the 数据 table ----
// Or a tool of the 数据 module, on one column (field) or on all.
function formatDataBatchTitle(kind, field = null) {
  if (kind === "replace") return L("查找替换", "Find and replace");
  if (kind === "garbled") return L("还原乱码", "Restore garbled text");
  if (kind === "standardize") return field === null ? L("统一写法", "Standardize") : L(`统一写法：「${fieldName(field)}」`, `Standardize: “${fieldName(field)}”`);
  if (kind === "fillDown") return L(`空格用上面一格填上：「${fieldName(field)}」`, `Fill blanks from the cell above: “${fieldName(field)}”`);
  return L(`一起改：${Lpick(CHECKUP_KIND_NAMES[kind])}`, `Fix all: ${Lpick(CHECKUP_KIND_NAMES[kind])}`);
}

// The panel table's heads: 勾选 (for a screen reader) · 列 · 原来的写法 · 处数 · 改成 · 在哪些行.
const DATA_BATCH_HEADS = Lp(["勾选", "列", "原来的写法", "处数", "改成", "在哪些行"], ["Tick", "Column", "Written as", "Cells", "Change to", "Rows"]);
const DATA_BATCH_BLANK = Lp("（空值）", "(Blank)");
const DATA_BATCH_CANCEL = Lp("取消", "Cancel");
// Under a panel with no row ticked.
const DATA_BATCH_TICK_FIRST = Lp("先勾上要改的。", "Tick what to change first.");
const DATA_BATCH_NOTHING = Lp("没有可以一起改的格。", "There are no cells to fix together.");

// The panel of 整行重复 and 疑似合计 deletes rows: its heads, its one row, the tag of a row it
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
  const rows = lines.includes(null) ? "" : formatLines(lines.slice(0, DATA_BATCH_LINE_LIMIT), lines.length > DATA_BATCH_LINE_LIMIT);
  return L(
    `删除这 ${formatInteger(count)} 行${rows ? `（${rows}）` : ""}`,
    `${count === 1 ? "Delete this row" : `Delete these ${formatInteger(count)} rows`}${rows ? ` (${rows})` : ""}`
  );
}

function formatDataBatchDeleteSummary(count) {
  if (!count) return L("没有要删除的行。", "No rows to delete.");
  return L(`将删除 ${formatInteger(count)} 行，算一步，可以撤销。`, `Will delete ${enCount(count, "row", "rows")} in one step. You can undo it.`);
}

function formatDataBatchDeleteApply(count) {
  return L(`删除这 ${formatInteger(count)} 行`, count === 1 ? "Delete this row" : `Delete these ${formatInteger(count)} rows`);
}

function formatDataBatchRowsDeleted(count) {
  return L(`删除了 ${formatInteger(count)} 行`, `Deleted ${enCount(count, "row", "rows")}`);
}

// The panels of 统一写法, 查找替换 and 空格用上面一格填上.
const DATA_STANDARDIZE_HEADS = Lp(["勾选", "列", "会改哪些格", "处数", "保持原样", "在哪些行"], ["Tick", "Column", "What changes", "Cells", "Kept as is", "Rows"]);
const DATA_STANDARDIZE_PARTS = Object.freeze({
  date: Lp("日期", "dates"),
  number: Lp("数字", "numbers"),
  trim: Lp("首尾空格", "leading or trailing spaces")
});
// Why a cell is kept as written (STANDARDIZE_KEPT_ACTIONS).
const DATA_STANDARDIZE_KEPT = Object.freeze({
  keptTime: Lp("带时间", "with a time"),
  keptPercent: Lp("百分号", "percentages"),
  keptScientific: Lp("科学计数法", "scientific notation"),
  keptCurrencyMix: Lp("货币符号不一致", "mixed currency symbols"),
  keptPendingPlaceholder: Lp("像是空值", "may mean blank"),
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
// not find.
function formatDataStandardizeNotes(row) {
  const notes = [];
  if (row.kind === "year") notes.push(L("按年份读取，不改写日期", "Read as years, dates not rewritten"));
  if (row.unit && row.number) notes.push(L(`单位「${row.unit}」不再写在格子里，列名还是「${fieldName(row.field)}」`, `The unit “${row.unit}” is no longer written in the cells; the column name stays “${fieldName(row.field)}”`));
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
  return [L(`「${fieldName(field)}」这一列`, `Column “${fieldName(field)}”`), L("所有列", "All columns")];
}

// The gray words of an empty 替换为: what leaving it empty does.
function formatDataReplaceBlank(whole) {
  return whole ? Lpick(DATA_BATCH_BLANK) : L("空着就是删掉这一段", "Leave empty to remove the text");
}
const DATA_REPLACE_NOTE = Lp("删掉的行不找；不进统计的合计行也会换。", "Deleted rows are skipped; total rows not in stats are changed too.");
const DATA_REPLACE_LOOKING = Lp("正在找…", "Looking…");

// 找到 15 格（其中 2 格在不进统计的合计行里），替换算一步，可以撤销。 reason with 0 cells: "empty" nothing to
// find is written yet; "same" the replacement is the text looked for; else none found.
function formatDataReplaceSummary(count, excluded, reason) {
  if (!count) {
    if (reason === "empty") return L("先写要查找的字。", "Type the text to find first.");
    if (reason === "same") return L("换完和原来一样，没有要改的格。", "The replacement is the same text, so nothing would change.");
    return L("没有找到。", "Nothing found.");
  }
  const part = excluded ? L(`（其中 ${formatInteger(excluded)} 格在不进统计的合计行里）`, ` (${formatInteger(excluded)} of them in total rows not in stats)`) : "";
  return L(`找到 ${formatInteger(count)} 格${part}，替换算一步，可以撤销。`, `Found ${enCount(count, "cell", "cells")}${part}. Replacing is one step; you can undo it.`);
}

function formatDataFillSummary(count, excluded) {
  if (!count) return L("没有要填的空格。", "No blank cells to fill.");
  const part = excluded ? L(`（其中 ${formatInteger(excluded)} 格在不进统计的合计行里）`, ` (${formatInteger(excluded)} of them in total rows not in stats)`) : "";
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

// What a paste did: 粘贴了 3 行 × 2 列（6 格），其中 2 行加在末尾。超出表格的 1 列没有粘贴（这里不能加列）。 One cell
// is 粘贴了 1 格. Without anything left out there is no full stop (· 撤销 follows).
const DATA_PASTE_ASK_BUTTONS = Lp(["确定", "不粘贴了"], ["Paste", "Do not paste"]);

function formatDataPasteSkipped(count) {
  return L(`落在去掉的列上的 ${formatInteger(count)} 格没有粘贴。`, `${enCount(count, "cell in a removed column was", "cells in removed columns were")} not pasted.`);
}

function listDataPasteLeft({ cutColumns, skipped }) {
  const left = [];
  if (cutColumns) left.push(L(`超出表格的 ${formatInteger(cutColumns)} 列没有粘贴（这里不能加列）。`, `${enCount(cutColumns, "column", "columns")} past the edge of the table ${cutColumns === 1 ? "was" : "were"} not pasted (columns cannot be added here).`));
  if (skipped) left.push(formatDataPasteSkipped(skipped));
  return left;
}

function formatDataPasted(paste) {
  if (paste.one) return paste.added ? L("粘贴了 1 格，加了 1 行", "Pasted 1 cell; 1 row added") : L("粘贴了 1 格", "Pasted 1 cell");
  const left = listDataPasteLeft(paste);
  const columns = paste.columns - (paste.holes || 0);
  const done = L(
    `粘贴了 ${formatInteger(paste.rows)} 行 × ${formatInteger(columns)} 列（${formatInteger(paste.count)} 格）${paste.added ? `，其中 ${formatInteger(paste.added)} 行加在末尾` : ""}`,
    `Pasted ${enCount(paste.rows, "row", "rows")} × ${enCount(columns, "column", "columns")} (${enCount(paste.count, "cell", "cells")})${paste.added ? `; ${enCount(paste.added, "row", "rows")} added at the end` : ""}`
  );
  return left.length ? [`${done}${L("。", ".")}`, ...left].join(L("", " ")) : done;
}

function formatDataPasteSame(paste) {
  return [L("粘贴的内容和原来一样，没有要改的格。", "The pasted text is the same as before, so no cells changed."), ...listDataPasteLeft(paste)].join(L("", " "));
}

function formatDataPasteAsk(count) {
  return L(`要粘贴 ${formatInteger(count)} 格，确定吗？`, `Paste ${enCount(count, "cell", "cells")}?`);
}

// ---- The menu of the cells, cut, the corner square ----
const DATA_CELL_MENU = Lp(
  { cut: "剪切", copy: "复制", names: "连列名一起复制", paste: "粘贴", fill: "填同一个值…", clear: "清空" },
  { cut: "Cut", copy: "Copy", names: "Copy with column names", paste: "Paste", fill: "Fill with one value…", clear: "Clear" }
);

function listDataCellMenuKeys(mac) {
  const key = mac ? "⌘" : "Ctrl";
  return { cut: `${key} + X`, copy: `${key} + C`, names: "", paste: `${key} + V`, fill: "", clear: "Delete" };
}

function formatDataPasteRefused(mac) {
  const key = mac ? "⌘" : "Ctrl";
  return L(`浏览器没有允许读剪贴板，请按 ${key} + V 粘贴。`, `The browser did not allow reading the clipboard. Press ${key} + V to paste.`);
}

// 1 格, or 3 行 × 2 列.
function formatDataBlockSize(rows, columns) {
  if (rows === 1 && columns === 1) return L("1 格", "1 cell");
  return L(`${formatInteger(rows)} 行 × ${formatInteger(columns)} 列`, `${enCount(rows, "row", "rows")} × ${enCount(columns, "column", "columns")}`);
}

function formatDataNamesCopied(rows, columns) {
  return L(`复制了 ${formatDataBlockSize(rows, columns)}，连同列名`, `Copied ${formatDataBlockSize(rows, columns)} with ${columns === 1 ? "its name" : "their names"}`);
}

function formatDataCut(rows, columns) {
  const [they, them] = rows === 1 && columns === 1 ? ["it is", "it"] : ["they are", "them"];
  return L(`剪切了 ${formatDataBlockSize(rows, columns)}，贴到这张表里时原来的地方才清空`, `Cut ${formatDataBlockSize(rows, columns)}; ${they} cleared once you paste ${them} in this table`);
}

// stayed: the cells with no place here, still where they were; covered: those that lost it to a cell pasted over them.
function formatDataMoved({ moved, ...paste }) {
  const { rows, columns, stayed, covered } = moved;
  const size = formatDataBlockSize(rows, columns);
  const done = stayed
    ? L(`剪切的 ${size}贴到了这里；有 ${formatInteger(stayed)} 格没有地方贴，还在原处`, `Moved ${size} here; ${stayed === 1 ? "1 cell had no place here and stays where it was" : `${formatInteger(stayed)} cells had no place here and stay where they were`}`)
    : L(`剪切的 ${size}贴到了这里，原来的地方清空了`, `Moved ${size} here; the old cells are now blank`);
  return covered ? [`${done}${L("。", ".")}`, ...listDataPasteLeft(paste)].join(L("", " ")) : done;
}

const DATA_CUT_LEFT = Lp("这次只贴上了，原来的地方没有清空：剪切以后按过 Esc，或者表又改过。", "Pasted only; the old cells were not cleared, because Esc was pressed or the table changed after the cut.");

// Some texts to be filled in: up to four, or the first two and the last. count: how many there are.
function formatDataFillTexts(texts, count) {
  const shown = texts.map((text) => { const chars = Array.from(formatDataChangeText(text)); return chars.length > 12 ? `${chars.slice(0, 12).join("")}…` : chars.join(""); });
  if (count <= shown.length) return shown.join(L("、", ", "));
  return `${shown.slice(0, 2).join(L("、", ", "))} … ${shown.at(-1)}`;
}

function formatDataFilling({ counting, count, texts, places }) {
  const values = formatDataFillTexts(texts, places);
  return counting
    ? L(`松开后接着数，填 ${formatInteger(count)} 格：${values}`, `Release to count on in ${enCount(count, "cell", "cells")}: ${values}`)
    : L(`松开后照抄，填 ${formatInteger(count)} 格：${values}`, `Release to copy into ${enCount(count, "cell", "cells")}: ${values}`);
}

function formatDataFilledDown({ counting, count }) {
  return counting ? L(`接着数，填了 ${formatInteger(count)} 格`, `Counted on in ${enCount(count, "cell", "cells")}`) : L(`照抄，填了 ${formatInteger(count)} 格`, `Copied into ${enCount(count, "cell", "cells")}`);
}

// texts: the first that counting on would give.
function formatDataFillOther(counting, texts) {
  if (counting) return L("改成照抄", "Copy instead");
  const values = formatDataFillTexts(texts, texts.length);
  return L(`改成接着数（${values}…）`, `Count on instead (${values}…)`);
}

// ---- The find bar, and the writings a column has already ----
function formatDataFindCount(at, total) {
  if (!total) return L("没有找到", "Not found");
  if (at < 0) return L(`共 ${formatInteger(total)} 处`, `${formatInteger(total)} found`);
  return L(`第 ${formatInteger(at + 1)} 处，共 ${formatInteger(total)} 处`, `${formatInteger(at + 1)} of ${formatInteger(total)}`);
}

const DATA_FIND_NAME = Lp("这一处是列名", "This one is a column name");
const DATA_FIND_SHOWN = Lp("只找了显示着的行 · ", "Only the rows shown were searched · ");

function formatDataFindAgain(mac) {
  const key = mac ? "⌘" : "Ctrl";
  return L(`再按一次 ${key} + F 用浏览器的查找`, `Press ${key} + F again for the browser’s own search`);
}

const DATA_SUGGEST_WORDS = Lp(
  { head: "这一列已有的写法", open: "点一下，或按 Alt + ↓ 选", move: "↑ ↓ 换，Enter 用这个" },
  { head: "Already in this column", open: "Click one, or press Alt + ↓", move: "↑ ↓ to move, Enter to use" }
);

// ---- A block of cells ----
// The row under the table: 选了 5 行 × 1 列, with the cells of deleted rows and removed columns, which stay.
function formatDataRange(rows, columns, skipped, none) {
  if (none) return L("选中的格都在删掉的行或去掉的列里", "All selected cells are in deleted rows or removed columns");
  const size = L(`选了 ${formatInteger(rows)} 行 × ${formatInteger(columns)} 列`, `${enCount(rows, "row", "rows")} × ${enCount(columns, "column", "columns")} selected`);
  return skipped
    ? `${size}${L(`，其中 ${formatInteger(skipped)} 格在删掉的行或去掉的列里，不会改`, `; ${enCount(skipped, "cell", "cells")} in deleted rows or removed columns will not change`)}`
    : size;
}

function formatDataRangeSums({ sum, mean, count }) {
  return L(`求和 ${formatNumber(sum)} · 平均 ${formatNumber(mean)} · ${formatInteger(count)} 个数`, `Sum ${formatNumber(sum)} · Average ${formatNumber(mean)} · ${enCount(count, "number", "numbers")}`);
}

function formatDataRangeApply(count) {
  return L(`填上 ${formatInteger(count)} 格`, `Fill ${enCount(count, "cell", "cells")}`);
}

// While its first cell is changed.
function formatDataRangeTyping(count, mac) {
  const key = mac ? "⌘" : "Ctrl";
  if (!count) return L("Enter 只改这一格；选中的格都在删掉的行或去掉的列里，不能一起填", "Enter changes this cell; the selected cells are all in deleted rows or removed columns, so they cannot be filled together");
  return L(`Enter 只改这一格，${key} + Enter 填上选中的 ${formatInteger(count)} 格`, `Enter changes this cell; ${key} + Enter fills the ${count === 1 ? "selected cell" : `${formatInteger(count)} selected cells`}`);
}

// What was done, or why nothing was. said: "filled", "cleared", "copied", "same", "copyFailed", "refused" and those below.
function formatDataRangeSaid(bar, mac) {
  const { said, count, rows, columns, names } = bar;
  const key = mac ? "⌘" : "Ctrl";
  if (said === "copied" && names) return formatDataNamesCopied(rows, columns);
  if (said === "cut") return formatDataCut(rows, columns);
  if (said === "cutTooMany") return L(`要剪切 ${formatInteger(count)} 格，太多了，请少选一些。`, `That is ${enCount(count, "cell", "cells")} to cut; select fewer.`);
  if (said === "filling") return formatDataFilling(bar);
  if (said === "filledDown") return formatDataFilledDown(bar);
  if (said === "notBlank") return L("下面一格已经有字，没有填。要盖掉，按住小方块往下拖。", "The cell below is not blank, so nothing was filled. To replace it, drag the square down.");
  if (said === "filled") return L(`填上了 ${formatInteger(count)} 格`, `Filled ${enCount(count, "cell", "cells")}`);
  if (said === "cleared") return L(`清空了 ${formatInteger(count)} 格`, `Cleared ${enCount(count, "cell", "cells")}`);
  if (said === "copied") return L(`复制了 ${formatInteger(rows)} 行 × ${formatInteger(columns)} 列`, `Copied ${enCount(rows, "row", "rows")} × ${enCount(columns, "column", "columns")}`);
  if (said === "same") return L("这些格已经是这样了，没有要改的。", "These cells are already like this; nothing changed.");
  if (said === "down") return L(`照最上面一行往下填了 ${formatInteger(count)} 格`, `Filled ${enCount(count, "cell", "cells")} from the row on top`);
  if (said === "tooMany") return L(`要填 ${formatInteger(count)} 格，太多了，请少选一些。`, `That is ${enCount(count, "cell", "cells")}; select fewer.`);
  if (said === "refused") return formatStepSizeRefused(count);
  return L(`没有复制成，请按 ${key} + C。`, `Could not copy. Press ${key} + C.`);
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
  return formatDataChange({ kind: "cell", line, grouped: true, field, before: shown(before), after: shown(after) }, false);
}

// What the rows of 日期写法混用 and 写法不一样 are written as, and their 改成 in words.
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

// A group whose writings are as many: which, and how many cells are written as chosen already.
function formatDataBatchTie(texts, already) {
  const names = texts.map(formatVisibleText);
  return L(
    `${names.map((name) => `「${name}」`).join(names.length === 2 ? "和" : "")}一样多，选一种${already ? `；另外 ${formatInteger(already)} 格已经是这种写法` : ""}`,
    `${names.map((name) => `“${name}”`).join(names.length === 2 ? " and " : ", ")} appear equally often; pick one${already ? `. ${enCount(already, "more cell is", "more cells are")} already written this way` : ""}`
  );
}

// A panel row's note (codes of buildBatchPanel()).
function formatDataBatchRowNote(note) {
  if (note === "time") return L("去掉时间会丢信息，默认不改；只改勾上的写法", "The time would be lost; not changed by default. Applies only to the formats ticked");
  if (note === "inGroups") return L("这些格已经算在同一列的其他行里", "These cells are already in the other rows of this column");
  if (note === "timedOnly") return L("都带时间，要连“带时间”那一行一起勾", "All have a time; tick the row for dates with a time as well");
  if (note === "maybe") return L("可能就是 0，默认不改", "May mean 0; not changed by default");
  return "";
}

// The panel's notes over its table (codes and figures of buildBatchPanel()).
function formatDataBatchNote(note) {
  if (note.code === "allIso") {
    return note.mainKey === "excelCell"
      ? L(
        `「${fieldName(note.field)}」多是 Excel 日期单元格，全部日期写成 ${note.after} 这样。`,
        `Most dates in “${fieldName(note.field)}” are Excel date cells, so all its dates are written like ${note.after}.`
      )
      : L(
        `「${fieldName(note.field)}」的主写法 ${formatVisibleText(note.sample)} 不好统一，全部日期写成 ${note.after} 这样。`,
        `The main format of “${fieldName(note.field)}”, ${formatVisibleText(note.sample)}, cannot be written one way, so all its dates are written like ${note.after}.`
      );
  }
  if (note.code === "ignored") {
    return L(`设成“不检查”的 ${formatInteger(note.count)} 列不改。`, `${enCount(note.count, "column set to “Not checked” is", "columns set to “Not checked” are")} left as is.`);
  }
  if (note.code === "fillLeft") {
    return L(`最上面 ${formatInteger(note.count)} 格的上面没有内容，留空。`, `${enCount(note.count, "blank cell at the top has", "blank cells at the top have")} nothing above, so ${note.count === 1 ? "it stays" : "they stay"} blank.`);
  }
  if (note.code === "garbledLost") {
    return L(`另外 ${formatInteger(note.count)} 格还原不了，原来的字已经丢了。`, `${enCount(note.count, "more cell", "more cells")} cannot be restored; ${note.count === 1 ? "its" : "their"} characters are lost.`);
  }
  if (note.code === "scattered") {
    return note.oldYears
      ? L(
        `「${fieldName(note.field)}」里认不出的写法很散（${formatInteger(note.count)} 种），多是 1900 年以前的年份：这是工具读不了，不是数据错。`,
        `The values of “${fieldName(note.field)}” that cannot be read vary a lot (${formatInteger(note.count)} kinds); most are years before 1900, which the tool cannot read. The data is not wrong.`
      )
      : L(
        `「${fieldName(note.field)}」里认不出的写法很散（${formatInteger(note.count)} 种），这一列可能本来就不全是数字或日期。`,
        `The values of “${fieldName(note.field)}” that cannot be read vary a lot (${formatInteger(note.count)} kinds); the column may not be all numbers or dates.`
      );
  }
  return "";
}

// 另有 34 种，点开全部.
function formatDataBatchMore(count, columns = false) {
  if (columns) return L(`另有 ${formatInteger(count)} 列，点开全部`, `${enCount(count, "more column", "more columns")}; show all`);
  return L(`另有 ${formatInteger(count)} 种，点开全部`, `${formatInteger(count)} more; show all`);
}

// The sentence under the panel: 将改 9 格，算一步，可以撤销。 / with the cells of total rows not counted.
function formatDataBatchSummary(count, excluded) {
  if (!count) return L("没有要改的格。", "No cells to change.");
  if (excluded) {
    return L(
      `将改 ${formatInteger(count)} 格（其中 ${formatInteger(excluded)} 格在不进统计的合计行里），算一步，可以撤销。`,
      `Will change ${enCount(count, "cell", "cells")} (${formatInteger(excluded)} of them in total rows not in stats) in one step. You can undo it.`
    );
  }
  return L(`将改 ${formatInteger(count)} 格，算一步，可以撤销。`, `Will change ${enCount(count, "cell", "cells")} in one step. You can undo it.`);
}

// The panel's main button: 改这 9 格.
function formatDataBatchApply(count) {
  return L(`改这 ${formatInteger(count)} 格`, count === 1 ? "Change this cell" : `Change these ${formatInteger(count)} cells`);
}

// More than 200,000 cells in a step asks; more than 3,000,000 is refused.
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
  return box ? L(`「${fieldName(field)}」${written} 改成`, `“${fieldName(field)}” ${written}: change to`) : L(`「${fieldName(field)}」${written}`, `“${fieldName(field)}” ${written}`);
}

// The line over the table after the panel's step: 一起改了 9 格，都改成了空值 / 都改成了 SKU-001 / 一起改了 15 格.
// to: the one text every cell got, or null.
function formatDataBatchDone(count, to) {
  if (to === null) return L(`一起改了 ${formatInteger(count)} 格`, `Changed ${enCount(count, "cell", "cells")} together`);
  if (to === "") return L(`一起改了 ${formatInteger(count)} 格，都改成了空值`, `Changed ${enCount(count, "cell", "cells")} together, all to blank`);
  return L(`一起改了 ${formatInteger(count)} 格，都改成了 ${to}`, `Changed ${enCount(count, "cell", "cells")} together, all to “${to}”`);
}

// Dates with a time not taken off stay on the card: 还剩 2 处，带时间.
function formatDataBatchTimeLeft(count) {
  return L(`还剩 ${formatInteger(count)} 处，带时间`, `${formatInteger(count)} left, with a time`);
}
const DATA_COLUMN_DROP_NOTE = Lp(
  "导出时不要；分析里当作“不检查”；整行重复仍按所有列判断。",
  "Left out of the export; the analysis treats it as “Not checked”; duplicate rows are still found by all columns."
);

// The column menu's tools. count: the cells 统一写法 would change in the column, null when
// changes wait for a check.
const DATA_COLUMN_RENAME = Lp("改列名…", "Rename column…");
const DATA_COLUMN_REPLACE = Lp("查找替换…", "Find and replace…");
const DATA_COLUMN_FILL = Lp("空格用上面一格填上…", "Fill blanks from the cell above…");
function formatDataColumnStandardize(count) {
  if (count === null) return L("统一写法…", "Standardize…");
  if (!count) return L("统一写法…（没有要改的格）", "Standardize… (no cells to change)");
  return L(`统一写法…（${formatInteger(count)} 格）`, `Standardize… (${enCount(count, "cell", "cells")})`);
}

// ---- Renaming a column ----
// Over a renamed column's name: what it was called.
function formatDataNameWas(field) {
  return L(`原来叫：${field}`, `Was: ${field}`);
}

// Why a name cannot be used, under the column's name. problem: findFieldNameProblem().
function formatDataNameProblem({ kind, name }) {
  return kind === "blank"
    ? L("列名不能是空的", "The name cannot be blank")
    : L(`已经有一列叫「${name}」了`, `There is already a column named “${name}”`);
}

// A removed column whose name another column has now cannot come back. name: that name.
function formatDataColumnTaken(name) {
  return L(`已经有一列叫「${name}」了，先给它改个名字，再恢复这一列。`, `There is already a column named “${name}”. Rename it first, then restore this one.`);
}

// The box of a column's new name, for a screen reader.
function formatDataNameLabel(field) {
  return L(`「${fieldName(field)}」的新列名`, `New name of “${fieldName(field)}”`);
}

// The column menu's name, for a screen reader.
function formatDataColumnMenuLabel(field) {
  return L(`「${fieldName(field)}」这一列`, `Column “${fieldName(field)}”`);
}

// What was changed in the 数据 module. parts: "改了 1 格，删了 1 行，去掉了 1 列".
function formatTableChangeParts({ cells, added, rows, columns, names }, separator) {
  return [
    cells ? L(`改了 ${formatInteger(cells)} 格`, `${enCount(cells, "cell", "cells")} changed`) : "",
    added ? L(`加了 ${formatInteger(added)} 行`, `${enCount(added, "row", "rows")} added`) : "",
    rows ? L(`删了 ${formatInteger(rows)} 行`, `${enCount(rows, "row", "rows")} deleted`) : "",
    columns ? L(`去掉了 ${formatInteger(columns)} 列`, `${enCount(columns, "column", "columns")} removed`) : "",
    names ? L(`改了 ${formatInteger(names)} 个列名`, `${enCount(names, "column", "columns")} renamed`) : ""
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

// The import message shown again (back from 换一个文件) is about the file as it was read.
const IMPORT_STATUS_AGAIN = Lp("读文件时：", "When the file was read: ");

// The dialog before another file, worksheet or header replaces changes not exported. count: the changes in
// the 数据 module (more than 0: the dialog is only asked with one).
function formatLeaveWarning(count) {
  return L(`改动还没导出：在“数据表”里改了 ${formatInteger(count)} 处，继续的话会丢。`, `The changes are not exported: ${enCount(count, "change", "changes")} in Table will be lost if you continue.`);
}
const LEAVE_EXPORT_FAILED = Lp("没有导出，改动还在。可以选“不要了，继续”或“取消”。", "Nothing was exported; the changes are still here. Choose “Discard and continue” or “Cancel”.");
const LEAVE_DIALOG_FIRST = Lp("先处理上面的对话框", "First answer the dialog above.");

// On top of the report's quality part while rows are not counted: the
// checks below leave them out. lines: their file
// rows in row order (at most 20 named, then 等 / and more); none are named when one has no file row.
const QUALITY_SCOPE_LINE_LIMIT = 20;

// With deleted rows, they are named and the kept total rows are counted:
// "下面的检查不含删掉的 3 行（第 6、7、8 行）和留着的 2 行合计。"
function formatQualityScope(totalCount, lines = [], deletedCount = 0, deletedLines = []) {
  if (!totalCount && !deletedCount) return "";
  const name = (rowLines) => (rowLines.length > 0 && rowLines.every((line) => line !== null)
    ? formatLines(rowLines.slice(0, QUALITY_SCOPE_LINE_LIMIT), rowLines.length > QUALITY_SCOPE_LINE_LIMIT, { grouped: false })
    : "");
  if (deletedCount) {
    const deletedRows = name(deletedLines);
    return L(
      `下面的检查不含删掉的 ${formatInteger(deletedCount)} 行${deletedRows ? `（${deletedRows}）` : ""}${totalCount ? `和留着的 ${formatInteger(totalCount)} 行合计` : ""}。`,
      `The checks below leave out the ${enCount(deletedCount, "deleted row", "deleted rows")}${deletedRows ? ` (${deletedRows})` : ""}${totalCount ? ` and the ${enCount(totalCount, "kept total row", "kept total rows")}` : ""}.`
    );
  }
  const rows = name(lines);
  return L(
    `下面的检查不含留着的 ${formatInteger(totalCount)} 行合计${rows ? `（${rows}）` : ""}。`,
    `The checks below leave out the ${enCount(totalCount, "kept total row", "kept total rows")}${rows ? ` (${rows})` : ""}.`
  );
}

// The totals subsection's note once the user kept them (不用改); listed: how many suspected totals there are, so
// when only some are kept the rest is said too.
function formatSuspectedTotalKeptNote(count, listed) {
  if (count >= listed) return L("已点不用改：表里和导出都有，统计不算它。", `Kept as is: in the table and in the export, but not counted in the statistics.`);
  return L(
    `其中 ${formatInteger(count)} 行已点不用改：表里和导出都有，统计不算它。其余的仍按普通数据参与统计。`,
    `${formatInteger(count)} of them ${count === 1 ? "is" : "are"} kept as is: in the table and in the export, but not counted in the statistics. The rest still ${listed - count === 1 ? "counts" : "count"} as ordinary data.`
  );
}

// Suspected totals whose every match covers one row only (they may be ordinary rows).
function formatSingleRowTotals(count) {
  if (!count) return "";
  return L(
    `其中 ${formatInteger(count)} 行只等于上面一行，可能不是合计行，先核对一下。`,
    count === 1
      ? "1 of them equals only the row above and may not be a total row; check it first."
      : `${formatInteger(count)} of them equal only the row above and may not be total rows; check them first.`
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

// The last line of the report's 数据规模: the kept total rows, { count, lines } (buildReportKeptTotals()), or null. At
// most REPORT_KEPT_LINE_LIMIT file rows, then 等; lines is null when a row has no file row number, and the
// brackets are left out.
const REPORT_KEPT_LINE_LIMIT = 20;

function formatReportKeptTotals(kept) {
  if (!kept?.count) return "";
  const { count, lines } = kept;
  const rows = Array.isArray(lines) && lines.length ? formatLines(lines, count > lines.length, { grouped: false }) : "";
  return L(
    `留着的合计行 ${formatInteger(count)} 行${rows ? `（${rows}）` : ""}：表里有，统计没算。`,
    `${enCount(count, "total row", "total rows")} kept as is${rows ? ` (${rows})` : ""}: in the table, not counted in the statistics.`
  );
}

// The report's 不用改: a sentence, then per kind the places and their file rows.
const REPORT_KEPT_NOTE = Lp("这些地方看过以后选了“不用改”：表里还是原样，体检不再提醒。", "These were looked at and kept as they are: unchanged in the table, no more reminders in the checkup.");

function formatReportKept({ kind, count, lines, more }) {
  const rows = lines.length ? L(`（${formatLines(lines, more)}）`, ` (${formatLines(lines, more)})`) : "";
  const words = L(`${Lpick(CHECKUP_KIND_NAMES[kind])} ${formatKeptCount(kind, count)}${rows}`, `${Lpick(CHECKUP_KIND_NAMES[kind])}: ${formatKeptCount(kind, count)}${rows}`);
  return kind === "suspectedTotal" ? words + L("：表里和导出都有，统计没算", ", in the table and in the export, not counted in the statistics") : words;
}

// The bar on top of the statistics: the rows in analysis that are still suspected totals or extra
// repeated rows. Empty when there are none.
const GO_TO_CHECKUP_LABEL = Lp("去数据体检处理", "Deal with them in Checkup");

function formatAnalysisContainsNote(totalCount, duplicateCount) {
  if (!totalCount && !duplicateCount) return "";
  return L(
    `这些数里算进了 ${[totalCount ? `${formatInteger(totalCount)} 行像是合计的行` : "", duplicateCount ? `${formatInteger(duplicateCount)} 行重复的行` : ""].filter(Boolean).join("、")}。`,
    `These figures count ${[totalCount ? enCount(totalCount, "possible total row", "possible total rows") : "", duplicateCount ? enCount(duplicateCount, "duplicate row", "duplicate rows") : ""].filter(Boolean).join(" and ")}.`
  );
}

// ---- The statistics page, a card for each column ----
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
    return L(`算进了${formatLineName(line)}“${label}”，去掉后是 `, `Counts ${formatLineName(line, { lower: true })} “${label}”; without it: `);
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

// On a number column's card, the kept total rows it does not count: “没算第 44 行“合计”，它写的也是 123,440”. text: what one
// row says in this column as the card shows numbers, "" when it is no number; same: as the card's sum.
function formatStatisticsLeftTotals(count, { line, label }, text = "", same = false) {
  if (count > 1) return L(`没算 ${formatInteger(count)} 行合计`, `${formatInteger(count)} total rows are not counted`);
  const says = text ? L(`，它写的${same ? "也" : ""}是 ${text}`, `; it ${same ? "also says" : "says"} ${text}`) : "";
  return L(
    `没算${line === null ? "一行" : formatLineName(line, { grouped: true })}“${label}”${says}`,
    `${line === null ? "A row" : formatLineName(line, { grouped: true })} “${label}” is not counted${says}`
  );
}

// Under the report's table of the number columns.
function formatReportTotalsCounted(count, lines) {
  const rows = lines && lines.length ? formatLines(lines, count > lines.length) : "";
  const named = rows ? L(`（${rows}）`, ` (${rows})`) : "";
  return L(`这些数里算进了 ${formatInteger(count)} 行像是合计的行${named}。`, `These figures count ${enCount(count, "possible total row", "possible total rows")}${named}.`);
}

function formatFormulaErrorCount(items) {
  return items.reduce((sum, item) => sum + item.count, 0);
}

// The status bar's sentence after an import, or "".
function formatFormulaErrorStatus(items) {
  if (!items.length) return "";
  const count = formatFormulaErrorCount(items);
  return L(
    `发现 ${formatInteger(count)} 个公式错误单元格，已当作空的，详情见“数据体检”。`,
    `Found ${enCount(count, "formula error cell", "formula error cells")}, counted as blank; see Checkup.`
  );
}

// The folded import message: count is how many of the header, total and formula
// error sentences the message carries.
function formatStatusNoteSummary(sourceName, count) {
  return L(`${sourceName} 已载入，有 ${formatInteger(count)} 条说明`, `${sourceName} loaded, ${enCount(count, "note", "notes")}`);
}

// ---- The checkup (数据体检) ----
// The names of the nine kinds, as the report and the problem rows name them.
const CHECKUP_KIND_NAMES = Object.freeze({
  suspectedTotal: Lp("疑似合计 / 小计行", "Possible total or subtotal rows"),
  duplicateRows: Lp("整行重复", "Duplicate rows"),
  formulaError: Lp("公式错误", "Formula errors"),
  conversion: Lp("认不出的数字或日期", "Numbers or dates not recognized"),
  cutNumber: Lp("写坏的长编号", "Long numbers cut short"),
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

// The cards. Each card's words come from these functions; the figures and the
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

function capitalizeFirst(text) {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

// What the first row on the card adds up to, and what that does to the statistics. single: how many of the rows
// only equal the row above (一起改… would delete a row that may be data).
function formatCheckupTotalDetail(count, first, single) {
  const matches = formatSuspectedTotalMatches(first);
  if (count === 1 && single) return L(`${matches}，也可能不是合计行，先核对一下`, `${matches}; it may not be a total row, so check it first`);
  const check = !single ? "" : L(
    `；其中 ${formatInteger(single)} 行只等于上面一行，先核对一下`,
    single === 1 ? "; 1 of them equals only the row above, so check it first" : `; ${formatInteger(single)} of them equal only the row above, so check them first`
  );
  if (count === 1) return L(`${matches}，统计会重复算它`, `${matches}, so statistics count it twice`);
  return L(
    `像${first.line === null ? "其中一行" : formatLineName(first.line, { grouped: true })}：${matches}。统计会重复算这些行${check}`,
    `${first.line === null ? "One of them" : formatLineName(first.line, { grouped: true })}, for example: ${matches}. Statistics count these rows twice${check}`
  );
}

// One group: 这两行内容完全相同 / 这 3 行…; several: 12 组内容完全相同的行：第 2、22、42、46 行等.
function formatCheckupDuplicateDetail(groupCount, groupSize, lines, more) {
  if (groupCount === 1) {
    return groupSize === 2
      ? L("这两行内容完全相同", "These two rows are exactly the same")
      : L(`这 ${formatInteger(groupSize)} 行内容完全相同`, `These ${formatInteger(groupSize)} rows are exactly the same`);
  }
  return L(`${formatInteger(groupCount)} 组内容完全相同的行：${formatLines(lines, more)}`, `${formatInteger(groupCount)} groups of identical rows: ${formatLines(lines, more)}`);
}

// “A”, “B” and “C”.
function formatEnglishList(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function formatCheckupFormulaDetail(fields, cellCount) {
  return L(
    `${fields.map((field) => `「${fieldName(field)}」`).join("")}里共 ${formatInteger(cellCount)} 格公式算出了错误，已按空值算，没有算进统计`,
    `${enCount(cellCount, "cell", "cells")} in ${formatEnglishList(fields.map((field) => `“${fieldName(field)}”`))} ${cellCount === 1 ? "holds a formula error, so it counts as blank and is" : "hold formula errors, so they count as blank and are"} left out of the statistics`
  );
}

// Long numbers cut short; parts: [{ field, count }], the field with the most cells first.
function formatCheckupCutDetail([first, ...rest]) {
  return L(
    `「${fieldName(first.field)}」有 ${formatInteger(first.count)} 格被表格软件改短了，后面的数字已经丢了，这里补不回来，要回原来的地方重新导出${rest.length ? `；${rest.map((part) => `「${fieldName(part.field)}」还有 ${formatInteger(part.count)} 格`).join("、")}` : ""}`,
    `${enCount(first.count, "cell", "cells")} in “${fieldName(first.field)}” ${first.count === 1 ? "was" : "were"} shortened by a spreadsheet program; the last digits are gone and must come from the source again${rest.length ? `; ${rest.map((part) => `${formatInteger(part.count)} more in “${fieldName(part.field)}”`).join(", ")}` : ""}`
  );
}

// The kinds of amount a column has none of as its main one: ["¥", "$"], or with and without %.
function formatScaleKinds(currencies) {
  return currencies?.length ? currencies : [L("带 % 的", "cells with %"), L("不带 % 的", "cells without %")];
}

// ¥和$; ¥、$和€ (at least two).
function formatKindList(kinds) {
  return L(`${kinds.slice(0, -1).join("、")}和${kinds[kinds.length - 1]}`, formatEnglishList(kinds));
}

// Numbers left out for their scale (splitScaleCells(), app/checkup.js): another currency, or percents written two ways.
function formatScaleDetail({ field, scale, scaleCount, scaleExample }) {
  const count = formatInteger(scaleCount);
  const one = scaleCount === 1;
  if (scale.currency === "mixed" || scale.percent === "mixed") {
    const kinds = formatScaleKinds(scale.currencies);
    return L(
      `「${fieldName(field)}」里${formatKindList(kinds)}都有，没有哪一种占多数，这 ${count} 格不能直接相加，没有算进统计`,
      `“${fieldName(field)}” has ${kinds.length === 2 ? "both " : ""}${formatKindList(kinds)}, with no main one, so statistics leave ${one ? "this 1 cell" : `these ${count} cells`} out`
    );
  }
  if (scale.currency) return L(
    `「${fieldName(field)}」大多是 ${scale.currency}，有 ${count} 格是别的币种，像“${scaleExample}”，不能直接相加，没有算进统计`,
    `“${fieldName(field)}” is mostly in ${scale.currency}; ${enCount(scaleCount, "cell is", "cells are")} in another currency, like “${scaleExample}”, so statistics leave ${one ? "it" : "them"} out`
  );
  if (scale.percent === "percent") return L(
    `「${fieldName(field)}」大多带 %，有 ${count} 格没带，像“${scaleExample}”，照数字读会差 100 倍，没有算进统计`,
    `“${fieldName(field)}” is mostly percents; ${enCount(scaleCount, "cell has", "cells have")} no %, like “${scaleExample}”, which would be 100 times off, so statistics leave ${one ? "it" : "them"} out`
  );
  return L(
    `「${fieldName(field)}」大多不带 %，有 ${count} 格带了，像“${scaleExample}”，没有算进统计`,
    `“${fieldName(field)}” mostly has no %; ${enCount(scaleCount, "cell has", "cells have")} one, like “${scaleExample}”, so statistics leave ${one ? "it" : "them"} out`
  );
}

// The cells of the same column left out for their % where others are for their currency.
function formatScaleSecond({ scale, scaleCount, scaleExample }) {
  const count = formatInteger(scaleCount);
  const more = enCount(scaleCount, "more cell", "more cells");
  if (scale.percent === "mixed") return L(
    `；还有 ${count} 格有的带 %、有的不带，像“${scaleExample}”`,
    `; ${more} ${scaleCount === 1 ? "is" : "are"} written with or without %, like “${scaleExample}”`
  );
  return scale.percent === "percent"
    ? L(`；还有 ${count} 格没带 %，像“${scaleExample}”`, `; ${more} ${scaleCount === 1 ? "has" : "have"} no %, like “${scaleExample}”`)
    : L(`；还有 ${count} 格带了 %，像“${scaleExample}”`, `; ${more} ${scaleCount === 1 ? "has" : "have"} a %, like “${scaleExample}”`);
}

// The other fields of the card: how many more, and what is wrong when it is only the missing %.
function formatScaleRest(rest) {
  const noPercent = (part) => part.scale?.percent === "percent" && !part.wordCount;
  return L(
    `；${rest.map((part) => `「${fieldName(part.field)}」还有 ${formatInteger(part.count)} 格${noPercent(part) ? `没带 %，像“${part.scaleExample}”` : ""}`).join("、")}`,
    `; ${rest.map((part) => `${formatInteger(part.count)} more in “${fieldName(part.field)}”${noPercent(part) ? ` without %, like “${part.scaleExample}”` : ""}`).join(", ")}`
  );
}

// parts: [{ field, count, date, example }], the field with the most cells first; with scale, scaleCount, scaleExample,
// second (the same three), wordCount and word where numbers are left out for their scale.
function formatCheckupConversionDetail(parts) {
  const [first, ...rest] = parts;
  if (first.scale) {
    const words = first.wordCount ? L(
      `；还有 ${formatInteger(first.wordCount)} 格读不成数字，像“${first.word}”`,
      `; ${enCount(first.wordCount, "more cell", "more cells")} cannot be read as ${first.wordCount === 1 ? "a number" : "numbers"}, like “${first.word}”`
    ) : "";
    return formatScaleDetail(first) + (first.second ? formatScaleSecond(first.second) : "") + words + (rest.length ? formatScaleRest(rest) : "");
  }
  const enRest = rest.length ? `; ${rest.map((part) => `${formatInteger(part.count)} more in “${fieldName(part.field)}”`).join(", ")}` : "";
  return L(
    `「${fieldName(first.field)}」有 ${formatInteger(first.count)} 格读不成${first.date ? "日期" : "数字"}，像“${first.example}”，没有算进统计${rest.length ? `；${rest.map((part) => `「${fieldName(part.field)}」还有 ${formatInteger(part.count)} 格`).join("、")}` : ""}`,
    `${enCount(first.count, "cell", "cells")} in “${fieldName(first.field)}” cannot be read as ${first.count === 1 ? (first.date ? "a date" : "a number") : (first.date ? "dates" : "numbers")}, like “${first.example}”, so statistics leave ${first.count === 1 ? "it" : "them"} out${enRest}`
  );
}

// keys: the pending common spellings, in row order; failing: null, or { lines, more, key, date } for
// the cells that also fail their column's type.
function formatCheckupPlaceholderDetail(keys, failing) {
  const enKeys = keys.map((key) => (/[A-Za-z]/.test(key) ? key : `“${key}”`)).join(", ");
  // A spelling of Latin letters needs a space before the Chinese that follows it (N/A 常用).
  const zhSpace = /[A-Za-z0-9]$/.test(keys[keys.length - 1]) ? " " : "";
  return L(
    `${keys.map((key) => (/[A-Za-z]/.test(key) ? key : `「${key}」`)).join("、")}${zhSpace}常用来表示这一格是空的。${failing ? `${zhGap(formatLines(failing.lines, failing.more))}的 ${failing.key} 现在认不出是${failing.date ? "日期" : "数字"}，改成空以后按空值算` : "改成空以后按空值算"}`,
    `${enKeys} usually ${keys.length === 1 ? "means" : "mean"} the cell is blank. ${failing ? `${failing.key} in ${formatLines(failing.lines, failing.more)} cannot be read as a ${failing.date ? "date" : "number"} yet; once cleared it counts as blank` : "Once cleared, they count as blank"}`
  );
}

// others: [{ field, count }] of further date columns.
function formatCheckupDateDetail(lines, more, mainCount, mainSample, others) {
  const enOthers = others.map((item) => `; “${fieldName(item.field)}” has ${formatInteger(item.count)} more`).join("");
  return L(
    `${formatLines(lines, more)}。其余 ${formatInteger(mainCount)} 行写成 ${mainSample} 这样${others.map((item) => `；「${fieldName(item.field)}」也有 ${formatInteger(item.count)} 行写法不一样`).join("")}`,
    `${capitalizeFirst(formatLines(lines, more))}. The other ${enCount(mainCount, "row looks", "rows look")} like ${mainSample}${enOthers}`
  );
}

// parts: [{ field, issue, example }]; issue one of case, compat, invisible, innerSpace,
// edgeEnd, edgeStart, edgeBoth, invisibleOnly. moreFields: the look-alike columns not named.
const CHECKUP_LOOK_ALIKE_ISSUES = Lp({
  case: (field, example) => `「${fieldName(field)}」大小写不一（如「${example}」）`,
  compat: (field, example) => `「${fieldName(field)}」全角半角混用（如「${example}」）`,
  invisible: (field) => `「${fieldName(field)}」有看不见的字符`,
  innerSpace: (field) => `「${fieldName(field)}」中间空格多少不一`,
  edgeEnd: (field) => `「${fieldName(field)}」后面多了空格`,
  edgeStart: (field) => `「${fieldName(field)}」前面多了空格`,
  edgeBoth: (field) => `「${fieldName(field)}」前后多了空格`,
  invisibleOnly: (field) => `「${fieldName(field)}」有只含看不见字符的格`,
  join: "；",
  more: (count) => `；还有 ${count} 列有类似情况`,
  end: "，分组和 VLOOKUP 可能对不上"
}, {
  case: (field, example) => `“${fieldName(field)}” mixes upper and lower case, like “${example}”`,
  compat: (field, example) => `“${fieldName(field)}” mixes full-width and half-width forms, like “${example}”`,
  invisible: (field) => `“${fieldName(field)}” has invisible characters`,
  innerSpace: (field) => `“${fieldName(field)}” has spaces inside that differ`,
  edgeEnd: (field) => `“${fieldName(field)}” has extra spaces at the end`,
  edgeStart: (field) => `“${fieldName(field)}” has extra spaces at the start`,
  edgeBoth: (field) => `“${fieldName(field)}” has extra spaces`,
  invisibleOnly: (field) => `“${fieldName(field)}” has cells of only invisible characters`,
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
    ? L(`这一行的列数少于表头（表头有 ${formatInteger(headerCount)} 列），缺少的格当作空的`, `This row has fewer columns than the header (${formatInteger(headerCount)}); the missing cells count as blank`)
    : L(`这 ${formatInteger(rowCount)} 行的列数少于表头（表头有 ${formatInteger(headerCount)} 列），缺少的格当作空的`, `These ${formatInteger(rowCount)} rows have fewer columns than the header (${formatInteger(headerCount)}); the missing cells count as blank`);
}

function formatCheckupColumns(count) {
  return L(`只有 ${formatInteger(count)} 列`, `${enCount(count, "column", "columns")} only`);
}

// A card's left button, which opens the 数据 module at its places. one: the card
// has a single place (a cell, or a row for the kinds of whole rows).
const CHECKUP_ROW_KINDS = new Set(["suspectedTotal", "duplicateRows", "parseWarnings"]);

function formatCheckupOneByOne(kind, one) {
  if (one) return CHECKUP_ROW_KINDS.has(kind) ? L("去看这一行", "View row") : L("去改这一格", "Fix cell");
  return kind === "parseWarnings" ? L("去看", "View rows") : L("逐个改", "Fix each");
}

// The left button for a screen reader: its words and the card's kind.
function formatCheckupOneByOneLabel(kind, one) {
  return L(`${formatCheckupOneByOne(kind, one)}：${Lpick(CHECKUP_KIND_NAMES[kind])}`, `${formatCheckupOneByOne(kind, one)}: ${Lpick(CHECKUP_KIND_NAMES[kind])}`);
}

// A card's middle button that opens the 一起改 panel, without a number (the panel
// says how many), and its words for a screen reader.
const CHECKUP_BATCH_ACTION = Lp("一起改…", "Fix all…");

// The right button: the card's places stay as they are, and nothing says so any more.
const CHECKUP_KEEP_ACTION = Lp("不用改", "Keep as is");
const CHECKUP_REMIND_ACTION = Lp("重新提醒", "Remind me again");

function formatCheckupKeepLabel(kind) {
  return L(`不用改：${Lpick(CHECKUP_KIND_NAMES[kind])}`, `Keep as is: ${Lpick(CHECKUP_KIND_NAMES[kind])}`);
}

function formatCheckupRemindLabel(kind) {
  return L(`重新提醒：${Lpick(CHECKUP_KIND_NAMES[kind])}`, `Remind me again: ${Lpick(CHECKUP_KIND_NAMES[kind])}`);
}

function formatCheckupBatchLabel(kind) {
  return L(`一起改：${Lpick(CHECKUP_KIND_NAMES[kind])}`, `Fix all: ${Lpick(CHECKUP_KIND_NAMES[kind])}`);
}

// Nothing needs attention (board orig-04's words). keptCount: the places the user kept, which are no longer listed.
function formatCheckupClean(rowCount, keptCount = 0) {
  if (keptCount) {
    return {
      title: L("没有要处理的了", "Nothing left to handle"),
      note: L(`有 ${formatInteger(keptCount)} 处你说过不用改`, `You kept ${enCount(keptCount, "place", "places")} as ${keptCount === 1 ? "it is" : "they are"}`)
    };
  }
  return {
    title: L("没有发现需要处理的问题", "No problems need attention"),
    note: L(`${formatInteger(rowCount)} 行都检查过`, `${enCount(rowCount, "row", "rows")} checked`)
  };
}

// ---- 其他发现 and 查过的项目 ----
function formatCheckupOthersNote(rowCount) {
  return L(`不计入上面的 ${formatInteger(rowCount)} 行`, `Not counted in the ${enCount(rowCount, "row", "rows")} above`);
}

// Only used in the Chinese argument of L() (in English it is never shown).
function formatChineseFields(fields) {
  return L(fields.map((field) => `「${fieldName(field)}」`).join(""), "");
}

function formatEnglishFields(fields) {
  return formatEnglishList(fields.map((field) => `“${fieldName(field)}”`));
}

// 偏大 / 偏小 / 偏大或偏小 (no 明显).
const CHECKUP_OUTLIER_WORDS = Lp({ high: "偏大的值", low: "偏小的值", both: "偏大或偏小的值" }, { high: "high", low: "low", both: "high or low" });

// After the note of a finding whose places are all on a card above.
const CHECKUP_FINDING_GONE_WITH = Lp("，处理好就没有了", "; gone once you deal with them");

// A cell's text in a finding: line breaks and extra spaces shown, a long one cut.
function formatFindingSample(text, limit = 40) {
  const chars = Array.from(formatVisibleText(text));
  return chars.length > limit ? `${chars.slice(0, limit).join("")}…` : chars.join("");
}

// Why the sample of a column of 像是填错的格 is one: the note its row has.
function formatMistypedReason(item) {
  return Lpick(PROBLEM_ROW_NOTES).mistyped(item.sample, item);
}

// Each finding: { title, note } in the current language from its figures (app/checkup.js).
const CHECKUP_FINDING_WORDS = Object.freeze({
  garbled(item) {
    const cells = enCount(item.count, "garbled cell", "garbled cells");
    const lost = item.count - item.fixable;
    const [text, fixed] = [item.text, item.fixed].map((value) => formatFindingSample(value, 18));
    return {
      title: item.fields.length === 1
        ? L(`「${fieldName(item.fields[0])}」有 ${formatInteger(item.count)} 格乱码`, `${cells} in “${fieldName(item.fields[0])}”`)
        : L(`${formatInteger(item.fields.length)} 列里有 ${formatInteger(item.count)} 格乱码`, `${cells} in ${formatInteger(item.fields.length)} columns`),
      note: item.fixable
        ? L(`「${text}」能还原成「${fixed}」${lost ? `，另外 ${formatInteger(lost)} 格还原不了` : ""}`, `“${text}” was “${fixed}”${lost ? `; ${formatInteger(lost)} cannot be restored` : ""}`)
        : L("原来的字已经丢了，要回原来的地方核对", "the characters are lost; check the source")
    };
  },
  mistyped(item) {
    const cells = enCount(item.count, "cell", "cells");
    if (item.items.length === 1) {
      const [only] = item.items;
      const sample = formatFindingSample(only.sample);
      return {
        title: L(`「${fieldName(only.field)}」有 ${formatInteger(only.count)} 格像是填错了`, `${cells} in “${fieldName(only.field)}” may be mistyped`),
        note: L(`「${sample}」${formatMistypedReason(only)}`, `“${sample}”: ${formatMistypedReason(only)}`)
      };
    }
    const names = item.fields.slice(0, 3);
    const more = item.fields.length > 3;
    return {
      title: L(`${formatInteger(item.count)} 格像是填错了`, `${cells} may be mistyped`),
      note: L(`在${formatChineseFields(names)}${more ? "等" : ""}里`, `in ${formatEnglishFields(names)}${more ? " and more" : ""}`)
    };
  },
  idDuplicate(item) {
    const lines = formatLines(item.lines, item.more);
    if (item.fields) {
      return {
        title: L(`${formatChineseFields(item.fields)}有重复的值`, `Values repeat in ${formatEnglishFields(item.fields)}`),
        note: L(`就是整行重复的${lines}`, `the duplicate ${lines}`) + Lpick(CHECKUP_FINDING_GONE_WITH)
      };
    }
    return {
      title: L(`「${fieldName(item.field)}」有 ${formatInteger(item.values)} 个值重复出现`, item.values === 1 ? `1 value repeats in “${fieldName(item.field)}”` : `${formatInteger(item.values)} values repeat in “${fieldName(item.field)}”`),
      note: item.duplicateRows ? L(`就是整行重复的${lines}`, `the duplicate ${lines}`) + Lpick(CHECKUP_FINDING_GONE_WITH) : L(`在${lines}`, `in ${lines}`)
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
      const lines = formatLines(item.totalLines);
      note = L(`都在${zhGap(lines)}疑似合计行上`, `all on the possible total ${lines}`) + Lpick(CHECKUP_FINDING_GONE_WITH);
    } else if (item.top.length === 1) {
      note = L(`都在「${fieldName(item.top[0].field)}」里`, `all in “${fieldName(item.top[0].field)}”`);
    } else {
      const [first, second] = item.top;
      note = L(
        `最多的是「${fieldName(first.field)}」${formatInteger(first.count)} 个，其次「${fieldName(second.field)}」${formatInteger(second.count)} 个`,
        `most in “${fieldName(first.field)}” (${formatInteger(first.count)}), then “${fieldName(second.field)}” (${formatInteger(second.count)})`
      );
    }
    return { title: L(`空值 ${formatInteger(item.count)} 个`, enCount(item.count, "blank cell", "blank cells")), note };
  },
  maybe(item) {
    // Those in a number or date column are on 认不出's card too.
    const all = item.entries.reduce((sum, entry) => sum + entry.count, 0);
    const also = !item.unread ? "" : item.unread === all ? L("；上面“认不出”里也有", "; also listed above as not recognized")
      : L(`；其中 ${formatInteger(item.unread)} 个上面“认不出”里也有`, `; ${formatInteger(item.unread)} of them also listed above as not recognized`);
    const note = L("可能就是正常内容，也可能表示没有填", "may be real content, or may mean blank") + also;
    if (item.entries.length === 1) {
      const [{ field, key, count }] = item.entries;
      return {
        title: L(`「${fieldName(field)}」里有 ${formatInteger(count)} 个「${key}」`, count === 1 ? `1 cell in “${fieldName(field)}” says “${key}”` : `${formatInteger(count)} cells in “${fieldName(field)}” say “${key}”`),
        note
      };
    }
    const keys = [...new Set(item.entries.map((entry) => entry.key))];
    const columns = new Set(item.entries.map((entry) => entry.field)).size;
    return {
      title: L(
        `${formatInteger(columns)} 列里有 ${formatInteger(all)} 个${keys.map((key) => `「${key}」`).join("")}这类写法`,
        `${enCount(all, "cell", "cells")} in ${enCount(columns, "column", "columns")} say ${formatEnglishList(keys.map((key) => `“${key}”`))} or similar`
      ),
      note
    };
  },
  outliers(item) {
    // The word in the current language (the other argument of L() is not shown).
    const word = Lpick(CHECKUP_OUTLIER_WORDS)[item.direction];
    const zhWord = word;
    const enNoun = (count) => `unusually ${word} ${count === 1 ? "value" : "values"}`;
    const count = item.parts.reduce((sum, part) => sum + part.count, 0);
    const columns = item.parts.length;
    // Over several columns only how many: opened, the finding names them.
    const title = columns === 1
      ? L(`「${fieldName(item.parts[0].field)}」有 ${formatInteger(count)} 个${zhWord}`, `${formatInteger(count)} ${enNoun(count)} in “${fieldName(item.parts[0].field)}”`)
      : L(`${zhWord} ${formatInteger(count)} 个`, `${formatInteger(count)} ${enNoun(count)}`);
    let note;
    if (item.totalRows) note = L("都在疑似合计行上", item.totalRows === 1 ? "all on the possible total row" : "all on possible total rows") + Lpick(CHECKUP_FINDING_GONE_WITH);
    else if (columns === 1) note = L("按四分位距规则找出，不一定是错误", "found with the IQR rule, not necessarily wrong");
    else note = L(`在 ${formatInteger(columns)} 列里，不一定是错误`, `in ${formatInteger(columns)} columns, not necessarily wrong`);
    return { title, note };
  },
  labelMismatch(item) {
    const lines = formatLines(item.lines, item.more);
    const one = item.count === 1;
    return {
      title: L(`${zhGap(lines)}写着合计或小计`, `${capitalizeFirst(lines)} ${one ? "is labelled as a total" : "are labelled as totals"}`),
      // kept: how many of them the user kept (不用改) while they still added up; the statistics do not count those.
      note: item.kept
        ? item.kept === item.count
          ? L("数字和上面的行对不上，统计没算它", one ? "its numbers do not add up to the rows above; the statistics do not count it" : "their numbers do not add up to the rows above; the statistics do not count them")
          : L("数字和上面的行对不上", "their numbers do not add up to the rows above")
        : L("数字和上面的行对不上，按普通数据算", one ? "its numbers do not add up to the rows above, so it counts as data" : "their numbers do not add up to the rows above, so they count as data")
    };
  },
  constant(item) {
    if (item.fields.length === 1) {
      const [{ field, value, missingCount }] = item.fields;
      return {
        title: L(`「${fieldName(field)}」整列只有一个值「${formatVisibleText(value)}」`, `“${fieldName(field)}” has one value only, “${formatVisibleText(value)}”`),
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
        title: L(`「${fieldName(field)}」大多是数字，但按文本算`, `“${fieldName(field)}” is mostly numbers but counts as text`),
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
      const [{ field, units, scale }] = item.items;
      if (scale) {
        const kinds = formatScaleKinds(units);
        return {
          title: L(`「${fieldName(field)}」里混着${formatKindList(kinds)}，没有哪一种占多数`, `“${fieldName(field)}” mixes ${formatKindList(kinds)}, with no main one`),
          note: L("不能直接相加，整列没有求和", "they cannot be added up, so the column has no total")
        };
      }
      return {
        title: L(`「${fieldName(field)}」里有几种单位`, `“${fieldName(field)}” mixes units`),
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

// The report's 其他检查, a line for each column: { kind, field, count, lines, more, … }. The rows are left out when lines
// is empty (a table without row numbers).
const REPORT_OTHER_CHECKS_TITLE = Lp("其他检查", "Other checks");
const REPORT_OTHER_CHECK_WORDS = Object.freeze({
  cutNumber: () => "",
  garbled(item) {
    if (!item.fixable) return L("，原来的字已经丢了", ", whose characters are lost");
    const [text, fixed] = [item.text, item.fixed].map((value) => formatFindingSample(value));
    const lost = item.count - item.fixable;
    return L(
      `，像「${text}」，能还原成「${fixed}」${lost ? `，另外 ${formatInteger(lost)} 格还原不了` : ""}`,
      `, like “${text}”, which was “${fixed}”${lost ? ` (${formatInteger(lost)} cannot be restored)` : ""}`
    );
  },
  mistyped(item) {
    const sample = formatFindingSample(item.sample);
    return L(`，「${sample}」${formatMistypedReason(item)}`, `, “${sample}” (${formatMistypedReason(item)})`);
  }
});

function formatReportOtherCheck(item) {
  const name = Lpick(CHECKUP_KIND_NAMES[item.kind] || CHECKUP_FINDING_NAMES[item.kind]);
  const words = REPORT_OTHER_CHECK_WORDS[item.kind](item);
  const rows = item.lines.length ? formatLines(item.lines, item.more) : "";
  return L(
    `${name}：「${fieldName(item.field)}」${formatInteger(item.count)} 格${words}${rows ? `，${rows}` : ""}。`,
    `${name}: “${fieldName(item.field)}”, ${enCount(item.count, "cell", "cells")}${words}${rows ? `, ${rows}` : ""}.`
  );
}

// A column with no main currency or no main way of writing percents, in the report: the finding's title and note.
function formatUnreadScale(item) {
  const { title, note } = CHECKUP_FINDING_WORDS.unitConflict({ items: [item] });
  return L(`${title}，${note}`, `${title}; ${note}`);
}

// The blue word at the right of a finding: where it goes, or that it opens in place.
const CHECKUP_FINDING_GO = Object.freeze({
  fix: Lp("去处理", "Fix"),
  check: Lp("去核对", "Check"),
  view: Lp("去看", "View"),
  expand: Lp("展开", "Expand"),
  collapse: Lp("收起", "Collapse")
});

// By kind; the other three words come from what the finding has.
const CHECKUP_FINDING_GO_OF = Object.freeze({
  idDuplicate: "fix", emptyColumns: "fix", blanks: "fix", maybe: "check", outliers: "check",
  labelMismatch: "check", garbled: "check", mistyped: "check", constant: "check", numericLooking: "check", unitConflict: "check"
});

// ---- An open finding ----
const CHECKUP_FINDING_BATCH = Lp("一起改…", "Fix all…");
const CHECKUP_FINDING_RESTORE = Lp("还原…", "Restore…");
const CHECKUP_FINDING_EACH = Lp("逐个去看", "View one by one");

// A column's button for a screen reader: 去处理：「品类」.
function formatFindingGoLabel(words, field) {
  return L(`${words}：「${fieldName(field)}」`, `${words}: “${fieldName(field)}”`);
}

// The two buttons of 像是空值的写法 for a screen reader: 一起改：「金额」里有 4 个「-」.
function formatFindingButtonLabel(words, title) {
  return L(`${words.replace("…", "")}：${title}`, `${words.replace("…", "")}: ${title}`);
}

function formatFindingCells(count) {
  return L(`${formatInteger(count)} 格`, enCount(count, "cell", "cells"));
}

function formatFindingBlanks(count, rate) {
  return `${formatFindingCells(count)}${L("，", ", ")}${formatPercent(rate)}`;
}

// The three figures under a range, as the column reads them; a unit that is not in the column's name follows the number.
function formatFindingRange(stat) {
  const unit = formatFieldLabel(stat.field) === fieldName(stat.field) ? "" : ` ${getFieldNumberUnit(stat.field)}`;
  const number = (value) => `${formatFieldNumber(stat.field, value)}${unit}`;
  const [min, max, low, high] = [stat.min, stat.max, stat.lowerBound, stat.upperBound].map(number);
  const hasLow = stat.min < stat.lowerBound;
  const hasHigh = stat.max > stat.upperBound;
  const usual = hasLow && hasHigh ? L(`一般 ${low} 到 ${high}`, `Usually ${low} to ${high}`)
    : hasLow ? L(`一般不低于 ${low}`, `Usually ${low} or more`) : L(`一般不超过 ${high}`, `Usually up to ${high}`);
  return [L(`最小 ${min}`, `Min ${min}`), usual, L(`最大 ${max}`, `Max ${max}`)];
}

// The rows of a repeated value; rows: HTML, the numbers as buttons.
function formatFindingRows(lines, buttons, more) {
  return capitalizeFirst(formatLines(lines, more, { buttons }));
}

// Whether the rows of a repeated ID are the same row: all of them only when they are one group.
function formatFindingSameRows({ count, identicalRowCount, identicalGroupCount }) {
  if (!identicalRowCount) return L("别的列不一样", "Other columns differ");
  if (identicalRowCount === count && identicalGroupCount === 1) return L("整行都一样", "Whole rows match");
  return L(`其中 ${formatInteger(identicalRowCount)} 行整行一样`, `${formatInteger(identicalRowCount)} of the rows match`);
}

// fields: the first columns not shown.
function formatFindingMoreColumns(count, fields) {
  const names = fields.map(fieldName);
  const more = count > names.length ? "…" : "";
  return L(`再看另外 ${formatInteger(count)} 列：${names.join("、")}${more}`, `${enCount(count, "more column", "more columns")}: ${names.join(", ")}${more}`);
}

function formatFindingMoreValues(count) {
  return L(`再看另外 ${formatInteger(count)} 个`, enCount(count, "more value", "more values"));
}

function formatFindingNotListed(count) {
  return L(`还有 ${formatInteger(count)} 个`, `${formatInteger(count)} more not listed`);
}

// 查过的项目: [[title, note]] from { kept, unread, numeric, dates: [{ field, sample }] }. kept: the kinds with places
// the user kept; an item that would say there are none of them is left out. unread: a number or date column has
// kept spellings of blanks, which are not read.
function formatCheckupCheckedItems(data) {
  const items = [];
  const keeps = (...kinds) => kinds.some((kind) => data.kept.includes(kind));
  if (!keeps("suspectedTotal", "duplicateRows", "formulaError")) {
    items.push([
      L("没有疑似合计行和整行重复，也没有公式错误", "No possible totals, duplicate rows or formula errors"),
      L(
        `每一行都和其他行比较过${data.deleted ? `，删掉的 ${formatInteger(data.deleted)} 行除外` : ""}`,
        `every row compared with the others${data.deleted ? `, except the ${enCount(data.deleted, "deleted row", "deleted rows")}` : ""}`
      )
    ]);
  }
  const dates = data.dates;
  const dateNote = dates.length === 1
    ? L(`「${fieldName(dates[0].field)}」全部是 ${dates[0].sample} 这种写法`, `“${fieldName(dates[0].field)}” is always like ${dates[0].sample}`)
    : L(`${formatInteger(dates.length)} 个日期列各自只有一种写法`, `each of the ${formatInteger(dates.length)} date columns uses one format`);
  const read = !data.unread && !keeps("conversion", "dateStyle");
  if (read && data.numeric && dates.length) items.push([L("数字和日期都读得出，日期写法一致", "Numbers and dates all read, one date format per column"), dateNote]);
  else if (read && data.numeric) items.push([L("数字都读得出", "Numbers all read"), L(`${formatInteger(data.numeric)} 个数字列`, enCount(data.numeric, "number column", "number columns"))]);
  else if (read && dates.length) items.push([L("日期都读得出，写法一致", "Dates all read, one format per column"), dateNote]);
  if (!keeps("placeholder", "lookAlike")) items.push([
    // The card's name, 像是空值的写法, not N/A or NULL: what the user reads on the card.
    L("没有要确认的像是空值的写法，也没有写法不一样的值", "No values that may mean blank to confirm, and no values written differently"),
    L("包括多余的空格、大小写和全角半角的不同", "including extra spaces, upper and lower case, and full-width forms")
  ]);
  return items;
}

// ---- The toast and 已处理: 不用改 and 重新提醒 ----
// 2 处, or 2 行 for the kinds of whole rows.
function formatKeptCount(kind, count) {
  return kind !== "parseWarnings" && CHECKUP_ROW_KINDS.has(kind)
    ? L(`${formatInteger(count)} 行`, enCount(count, "row", "rows"))
    : L(`${formatInteger(count)} 处`, enCount(count, "place", "places"));
}

// The spellings of blanks in a sentence, the first two.
function formatKeptSpellings(keys) {
  const shown = keys.slice(0, 2).map((key) => `“${key}”`);
  const more = keys.length > shown.length;
  return L(`${shown.join("、")}${more ? "等" : ""}`, `${shown.join(", ")}${more ? " and others" : ""}`);
}

// After 不用改: { title, note }. keys: the spellings of blanks among them; total: { line, label } of the first total row.
function formatKeptToast(kind, count, { keys = [], total = null } = {}) {
  if (kind === "suspectedTotal") {
    return {
      title: count === 1
        ? L(`${total.line === null ? "有一行" : formatLineName(total.line, { grouped: true })}“${total.label}”留在表里，导出也有`, `${total.line === null ? "A row" : formatLineName(total.line, { grouped: true })} “${total.label}” stays in the table and in the export`)
        : L(`${formatInteger(count)} 行合计留在表里，导出也有`, `${formatInteger(count)} total rows stay in the table and in the export`),
      note: count === 1
        ? L("统计不算它，免得同一笔钱算两遍", "Statistics leave it out, so the same amounts are not counted twice")
        : L("统计不算它们，免得同一笔钱算两遍", "Statistics leave them out, so the same amounts are not counted twice")
    };
  }
  const name = keys.length ? formatKeptSpellings(keys) : Lpick(CHECKUP_KIND_NAMES[kind]);
  // A name of Latin letters needs no space: a quote or a Chinese word comes before the number.
  return { title: L(`${name}${keys.length ? "" : " "}${formatKeptCount(kind, count)}不再提醒，表里还是原样`, `${name}: ${formatKeptCount(kind, count)} kept as ${count === 1 ? "it is" : "they are"}. No more reminders`), note: "" };
}

// Under the bar of the table, the place just kept: 第 16 行「销售代表」不再提醒，表里还是原样. lines: its file rows (a
// group of repeated rows has several), null for a row without one.
function formatDataJumpKept({ kind, field, label }, lines) {
  if (kind === "suspectedTotal") {
    const { title, note } = formatKeptToast(kind, 1, { total: { line: lines[0], label } });
    return L(`${title}。${note}。`, `${title}. ${note}.`);
  }
  const known = lines.filter((line) => line !== null);
  const more = known.length > DATA_BATCH_LINE_LIMIT;
  const rows = known.length ? capitalizeFirst(formatLines(known.slice(0, DATA_BATCH_LINE_LIMIT), more)) : L("这一处", "This place");
  return L(
    `${field === null ? zhGap(rows) : `${rows}「${fieldName(field)}」`}不再提醒，表里还是原样。`,
    `${rows}${field === null ? "" : `, “${fieldName(field)}”`} kept as ${known.length > 1 ? "they are" : "it is"}. No more reminders.`
  );
}

// The gray words for a column that reads as text because of the spellings kept in it: 「win_odds」里 -- 太多，这一列现在按
// 文字读，统计里没有合计和平均. types: the types the columns would have without them.
function formatKeptTextFields(field, count, keys, types) {
  const missing = types.length > 1
    ? L("合计、平均和起止日期", "totals, averages or first and last dates")
    : types[0] === "date" ? L("起止日期", "first and last dates") : L("合计和平均", "totals or averages");
  const spellings = `${keys.slice(0, 2).join(L("、", ", "))}${keys.length > 2 ? L(" 等", " and others") : ""}`;
  return count === 1
    ? L(`「${fieldName(field)}」里 ${spellings} 太多，这一列现在按文字读，统计里没有${missing}`, `“${fieldName(field)}” has so many ${spellings} that it reads as text now, so the statistics have no ${missing}`)
    : L(`「${fieldName(field)}」等 ${formatInteger(count)} 列里 ${spellings} 太多，这几列现在按文字读，统计里没有${missing}`, `${enCount(count, "column", "columns")}, “${fieldName(field)}” among them, have so many ${spellings} that they read as text now, so the statistics have no ${missing}`);
}

// The button beside it: 按数字读, 按日期读, 这 3 列按数字读, 这 3 列按数字或日期读.
function formatKeptReadAs(count, types) {
  const as = types.length > 1 ? L("数字或日期", "numbers or dates") : types[0] === "date" ? L("日期", "dates") : L("数字", "numbers");
  return count === 1 ? L(`按${as}读`, `Read as ${as}`) : L(`这 ${formatInteger(count)} 列按${as}读`, `Read these ${formatInteger(count)} columns as ${as}`);
}

// After 重新提醒.
function formatRemindedToast(kind, count) {
  const words = L(`${Lpick(CHECKUP_KIND_NAMES[kind])} ${formatKeptCount(kind, count)}会重新提醒`, `${Lpick(CHECKUP_KIND_NAMES[kind])}: ${formatKeptCount(kind, count)} listed again`);
  return kind === "suspectedTotal" ? words + L("，统计也重新算进来了", " and counted in the statistics again") : words;
}

// After 重新提醒, when every place it took back has another content now.
function formatRemindedLaterToast(kind, count) {
  return L(
    `${Lpick(CHECKUP_KIND_NAMES[kind])} ${formatKeptCount(kind, count)}已经改过，改回原来的内容时会重新提醒`,
    `${Lpick(CHECKUP_KIND_NAMES[kind])}: ${formatKeptCount(kind, count)} changed since, listed again if the old content comes back`
  );
}

// 已处理: one line per kind with places kept now: 不用改：像是空值的写法 2 处.
function formatKeptHandled(kind, count) {
  return {
    title: L(`不用改：${Lpick(CHECKUP_KIND_NAMES[kind])} ${formatKeptCount(kind, count)}`, `Kept as is: ${Lpick(CHECKUP_KIND_NAMES[kind])}, ${formatKeptCount(kind, count)}`),
    note: kind === "suspectedTotal"
      ? L("表里和导出都有，统计不算它", "in the table and in the export, not counted in the statistics")
      : L("表里还是原样，不再提醒", "unchanged in the table, no more reminders")
  };
}

// The upload page's way back to the analysis still in memory.
function formatReturnToAnalysis(sourceName) {
  return L(`回到「${sourceName}」的分析`, `Back to the analysis of “${sourceName}”`);
}

// While a worksheet is read and analyzed (chosen from the list of a new file). The name is
// the user's, shown as it is.
function formatSheetReading(sheetName) {
  return L(`正在读取并分析工作表「${sheetName}」...`, `Reading and analyzing the worksheet “${sheetName}” ...`);
}

// The sidebar's line under the file name of a file with more than one worksheet.
function formatSheetLine(sheetName, count) {
  return L(`工作表：${sheetName}（共 ${formatInteger(count)} 个）`, `Worksheet: ${sheetName} (${formatInteger(count)} in this file)`);
}

// The mark of the sheet under analysis in the worksheet list.
const SHEET_SWITCH_OPEN_NOW = Lp("正在分析", "Current");

// One line of "公式错误单元格": 「利润率」：3 个（#DIV/0! 2 个、#REF! 1 个），第 3、5、9 行。
function formatFormulaError({ field, count, byError, lines, fieldIgnored = false }) {
  const errors = Object.entries(byError);
  const rows = lines.length && !lines.some((line) => line === null) ? formatLines(lines, count > lines.length, { grouped: false }) : "";
  return L(
    `「${fieldName(field)}」${fieldIgnored ? "（这一列不检查）" : ""}：${formatInteger(count)} 个（${errors.map(([error, errorCount]) => `${error} ${formatInteger(errorCount)} 个`).join("、")}），${rows || "行号：—"}。`,
    `“${fieldName(field)}”${fieldIgnored ? " (column not checked)" : ""}: ${formatInteger(count)} (${errors.map(([error, errorCount]) => `${error} ${formatInteger(errorCount)}`).join(", ")}), ${rows || "row: —"}.`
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
  if (headerDetection.chosen) return formatChosenHeaderNote(headerDetection, previews, more);
  const skipped = headerRowNumber - 1;
  return L(
    `表头在第 ${headerRowNumber} 行，已跳过上方 ${skipped} 行${previews.length ? `：${previews.map((preview) => `「${preview}」`).join("")}${more ? "等" : ""}` : ""}。`,
    `The header is on row ${headerRowNumber}; ${skipped === 1 ? "1 row above it was" : `${skipped} rows above it were`} skipped${previews.length ? `: ${previews.map((preview) => `“${preview}”`).join(", ")}${more ? " and more" : ""}` : ""}.`
  );
}

// "表头是你选的第 2–4 行，上面跳过 1 行：「…」。最后 1 行是说明，没有读进来：「…」。"
function formatChosenHeaderNote({ headerRowNumber, chosen, skippedCount, notes }, previews, more) {
  const quoted = previews.length
    ? L(`：${previews.map((preview) => `「${preview}」`).join("")}${more ? "等" : ""}`, `: ${previews.map((preview) => `“${preview}”`).join(", ")}${more ? " and more" : ""}`)
    : "";
  const sentences = chosen.count
    ? [L(
      `表头是你选的${formatHeaderRowRange(headerRowNumber, chosen.last)}${skippedCount ? `，上面跳过 ${skippedCount} 行${quoted}` : ""}。`,
      `You chose ${formatHeaderRowRange(headerRowNumber, chosen.last)} as the header${skippedCount ? `; ${skippedCount === 1 ? "1 row above it was" : `${skippedCount} rows above it were`} skipped${quoted}` : ""}.`
    )]
    : [L(
      `你选了没有表头，列名先叫${chosen.names.map((name) => `“${fieldName(name)}”`).join("")}。${skippedCount ? `上面跳过 ${skippedCount} 行${quoted}。` : ""}`,
      `You chose no header, so the ${chosen.names.length === 1 ? "column is" : "columns are"} named ${chosen.names.map((name) => `“${fieldName(name)}”`).join(", ")}.${skippedCount ? ` ${skippedCount === 1 ? "1 row above the data was" : `${skippedCount} rows above the data were`} skipped${quoted}.` : ""}`
    )];
  if (notes) {
    sentences.push(L(
      `最后 ${notes.count} 行是说明，没有读进来：「${notes.preview}」${notes.count > 1 ? "等" : ""}。`,
      `${notes.count === 1 ? "The last row is a note and was" : `The last ${notes.count} rows are notes and were`} not read: “${notes.preview}”${notes.count > 1 ? " and more" : ""}.`
    ));
  }
  return sentences.join(L("", " "));
}

function formatBrokenCharactersStatus(count) {
  return count
    ? L(`文件里有 ${formatInteger(count)} 处字读不出来，显示成“\uFFFD”。`, `${enCount(count, "character", "characters")} in the file could not be read and ${count === 1 ? "shows" : "show"} as “\uFFFD”.`)
    : "";
}

// ---- Files called .xls that are something else (v4.7.0) ----

// What the import message says first: the file is a web page or a text, and what was done with it.
function formatDisguiseStatus(disguise) {
  if (!disguise) return "";
  if (disguise.kind === "text") return L("这份文件其实是文字，不是真的 Excel，按 CSV 读的。", "This file is plain text, not a true Excel file, and was read as a CSV.");
  const { left, leftText, more, pages, hasHeaderAbove, parts: inner, held, heldSample, unfit, unfitSample, cut } = disguise;
  const parts = [L("这份文件其实是一张网页，读的是里面的文字，颜色和格式没有读。", "This file is a web page: its text was read, not its colors and formats.")];
  if (pages > 1) parts.push(L(`这张表在网页里分成了 ${formatInteger(pages)} 段，已经接成一张。`, `The page has this table in ${formatInteger(pages)} parts; they were joined.`));
  if (hasHeaderAbove) parts.push(L("列名在网页里单独是一张表，已经接在上面。", "The page keeps the column names in a table of their own; they were put on top."));
  if (inner) parts.push(L(`有 ${formatInteger(inner)} 张小表套在格里，字都读进了那一格。`, `${enCount(inner, "small table inside a cell was", "small tables inside cells were")} read as text of the cell.`));
  if (held) {
    parts.push(L(
      `有 ${formatInteger(held)} 格显示的数和文件里存的不完全一样，读的是存的数，像 ${heldSample[0]} 读成 ${heldSample[1]}。`,
      `${enCount(held, "cell shows", "cells show")} a number not quite the one the file holds; the one it holds was read, like ${heldSample[1]} for ${heldSample[0]}.`
    ));
  }
  if (unfit) {
    parts.push(L(
      `有 ${formatInteger(unfit)} 格显示的数和文件里存的对不上，读的是显示的数，像 ${unfitSample[0]}（存的是 ${unfitSample[1]}）。`,
      `${enCount(unfit, "cell shows", "cells show")} a number that does not match the one the file holds; the one shown was read, like ${unfitSample[0]} (held: ${unfitSample[1]}).`
    ));
  }
  if (cut) parts.push(L(`有 ${formatInteger(cut)} 格太长，只读了前 32,767 个字。`, `${enCount(cut, "cell was", "cells were")} too long, and only the first 32,767 characters were read.`));
  if (left) {
    const sample = leftText.length > 30 ? `${leftText.slice(0, 30)}…` : leftText;
    parts.push(L(`另有 ${formatInteger(left)} 张小表没有列出来，像“${sample}”。`, `${enCount(left, "small table is", "small tables are")} left out, like “${sample}”.`));
  }
  if (more) parts.push(L(`网页里的表太多，还有 ${formatInteger(more)} 张行数少的没有列出来。`, `The page has too many tables; ${enCount(more, "shorter one is", "shorter ones are")} left out.`));
  return parts.join(L("", " "));
}

function formatWebSheetName(position) {
  return L(`表格 ${position}`, `Table ${position}`);
}

// A worksheet in the list to choose from. The tables of a web page have no names to go by, so their rows and first column
// names follow: 表格 1：14 行，节次/周次、星期一、星期二.
function formatSheetOption(sheetName, disguise) {
  const sheet = disguise?.sheets?.[sheetName];
  if (!sheet) return sheetName;
  const cutTo = (text, length) => (text.length > length ? `${text.slice(0, length)}…` : text);
  const names = sheet.names.map((name) => cutTo(name.replace(/\s+/g, " "), 12));
  const title = sheet.title ? L(`（${cutTo(sheet.title, 16)}）`, ` (${cutTo(sheet.title, 16)})`) : "";
  return L(`${sheetName}${title}：${formatInteger(sheet.rows)} 行，${names.join("、")}`, `${sheetName}${title}: ${enCount(sheet.rows, "row", "rows")}, ${names.join(", ")}`);
}

function fileExtensionOf(fileName) {
  return fileName.match(/\.[^.]+$/)?.[0].toLowerCase() || "";
}

// A web page with no table to read: { problem: "frames" | "none", title }.
function formatWebPageProblem({ problem, title }, fileName) {
  const type = fileExtensionOf(fileName);
  if (problem === "frames") {
    return Lp(
      `这份 ${type} 只是一张网页的目录，表在旁边同名的文件夹里，这里读不到。请用 Excel 打开，另存为 .xlsx 再上传。`,
      `This ${type} is only the frame of a web page; its tables are in a folder beside it and cannot be read from here. Open it in Excel, save it as .xlsx and upload that.`
    );
  }
  return Lp(
    `这份 ${type} 其实是一张网页，里面没有表格${title ? `，网页的标题是“${title}”` : ""}，没有能检查的数据。本来应该有表的话，多半是下载时出了错，请回原来的网站重新导出。`,
    `This ${type} is a web page without a table${title ? `, titled “${title}”` : ""}, so there is no data to check. If it should have one, the download probably went wrong; export it again from the site.`
  );
}

// Files that Excel opens and this page does not: kind of sniffExcelFile().
function formatNotWorkbookError(kind, fileName) {
  const type = fileExtensionOf(fileName);
  if (kind === "locked") return Lp("这份 Excel 文件加了密，读不了。请用 Excel 打开，另存为 .xlsx 再上传；打开时要输密码的，先去掉密码。", "This Excel file is encrypted and cannot be read. Open it in Excel, save it as .xlsx and upload that; if it asks for a password, remove the password first.");
  if (kind === "xml") return Lp(`这份 ${type} 其实是 XML 表格，这里读不了。请用 Excel 或 WPS 打开，另存为 .xlsx 再上传。`, `This ${type} is an XML spreadsheet, which cannot be read here. Open it in Excel or WPS, save it as .xlsx and upload that.`);
  return Lp(`这份 ${type} 其实是单个文件网页（MHTML），这里读不了。请用 Excel 打开，另存为 .xlsx 再上传。`, `This ${type} is a single-file web page (MHTML), which cannot be read here. Open it in Excel, save it as .xlsx and upload that.`);
}

// 第 13、20 行只有空格，没有导入。 At most five rows are named.
const SPACE_ROWS_LISTED = 5;
function formatSpaceRowsStatus(rows) {
  if (!rows?.length) return "";
  const shown = rows.slice(0, SPACE_ROWS_LISTED);
  const more = rows.length > shown.length;
  return L(
    `第 ${shown.join("、")} 行${more ? `等 ${formatInteger(rows.length)} 行` : ""}只有空格，没有导入。`,
    rows.length === 1
      ? `Row ${shown[0]} holds only spaces and was not imported.`
      : `${more ? `${formatInteger(rows.length)} rows (rows ${shown.join(", ")} and more)` : `Rows ${shown.join(", ")}`} hold only spaces and were not imported.`
  );
}

// 第 2 行 / 第 2–4 行; row 2 / rows 2–4.
function formatHeaderRowRange(first, last) {
  return first === last
    ? L(`第 ${first} 行`, `row ${first}`)
    : L(`第 ${first}–${last} 行`, `rows ${first}–${last}`);
}

// The name of a column whose header is blank. A column name is data: it stays as it was made after a language switch.
function formatUnnamedColumn(position) {
  return L(`列 ${position}`, `Column ${position}`);
}

// The texts of the kept CSV parse warnings, both languages; one is picked per call, so a file
// with many warnings builds each message once.
const CSV_WARNING_TEXTS = Lp({
  tooFewWithCells: (line, cellCount, headerCount) => `第 ${line} 行只有 ${cellCount} 列（表头有 ${headerCount} 列），缺少的单元格当作空的。`,
  tooFewLine: (line) => `第 ${line} 行的列数少于表头，缺少的单元格当作空的。`,
  tooFewCells: (cellCount, headerCount) => `有一条记录的列数少于表头（只有 ${cellCount} 列，表头有 ${headerCount} 列），缺少的单元格当作空的。`,
  tooFew: () => "有一条记录的列数少于表头，缺少的单元格当作空的。",
  quotesLine: (line) => `第 ${line} 行有不规范的引号（引号后面紧跟了其他字符），这一行可能被读错。`,
  quotes: () => "有一处不规范的引号（引号后面紧跟了其他字符），所在的记录可能被读错。",
  separators: { ";": ["分号（；）", "分号"], "\t": ["制表符", "制表符"], "|": ["竖线（|）", "竖线"] },
  oneColumn: (shown, name) => `整份文件只读出 1 列，但表头里有${shown}。如果原文件是用${name}分隔的，请另存为逗号分隔的 CSV 后重新上传。`
}, {
  tooFewWithCells: (line, cellCount, headerCount) => `Row ${line} has only ${cellCount} ${cellCount === 1 ? "column" : "columns"} (the header has ${headerCount}); the missing cells count as blank.`,
  tooFewLine: (line) => `Row ${line} has fewer columns than the header; the missing cells count as blank.`,
  tooFewCells: (cellCount, headerCount) => `A record has fewer columns than the header (only ${cellCount}, the header has ${headerCount}); the missing cells count as blank.`,
  tooFew: () => "A record has fewer columns than the header; the missing cells count as blank.",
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

// Option text of a problem-row category, with its count.
function formatProblemCategoryLabel(category) {
  const count = formatInteger(category.count);
  const rows = enCount(category.count, "row", "rows");
  const values = enCount(category.count, "value", "values");
  const field = category.field;
  switch (category.kind) {
    case "missing": return L(`空值 · ${fieldName(field)}（${count} 行）`, `Blanks · ${fieldName(field)} (${rows})`);
    case "conversion": return L(`认不出的数字或日期 · ${fieldName(field)}（${count} 个值）`, `Numbers or dates not recognized · ${fieldName(field)} (${values})`);
    case "cutNumber": return L(`写坏的长编号 · ${fieldName(field)}（${count} 个值）`, `Long numbers cut short · ${fieldName(field)} (${values})`);
    case "outlier": return L(`偏大或偏小的值 · ${fieldName(field)}（${count} 行）`, `Unusually high or low values · ${fieldName(field)} (${rows})`);
    case "duplicateRows": return L(`整行重复（${count} 行）`, `Duplicate rows (${rows})`);
    case "idDuplicate": return L(`编号重复 · ${fieldName(field)}（${count} 个重复值）`, `Duplicate IDs · ${fieldName(field)} (${enCount(category.count, "duplicate value", "duplicate values")})`);
    case "garbled": return L(`乱码 · ${fieldName(field)}（${count} 个值）`, `Garbled text · ${fieldName(field)} (${values})`);
    case "mistyped": return L(`像是填错的格 · ${fieldName(field)}（${count} 个值）`, `May be mistyped · ${fieldName(field)} (${values})`);
    case "placeholder": return L(`像是空值的写法 · ${fieldName(field)} · 「${category.key}」（${count} 行）`, `Values that may mean blank · ${fieldName(field)} · “${category.key}” (${rows})`);
    case "suspectedTotal": return L(`疑似合计 / 小计行（${count} 行）`, `Possible total or subtotal rows (${rows})`);
    case "formulaError": return L(`公式错误 · ${fieldName(field)}（${count} 个值）`, `Formula errors · ${fieldName(field)} (${values})`);
    case "dateStyle": return L(`日期写法 · ${fieldName(field)}（${count} 个值）`, `Mixed date formats · ${fieldName(field)} (${values})`);
    case "lookAlike": return L(`写法不一样 · ${fieldName(field)}（${count} 行）`, `Variants · ${fieldName(field)} (${rows})`);
    default: return L(`读取时有疑问（${count} 处）`, `Reading issues (${enCount(category.count, "issue", "issues")})`);
  }
}

// "6、19" ("6、新 1"), plus " 等 15 个" when totalCount is more than the numbers shown. Any row
// without a number shows "—" instead of a partial list.
function formatRowNumberList(rowNumbers, totalCount = rowNumbers.length) {
  if (!rowNumbers.length || rowNumbers.some((rowNumber) => rowNumber === null)) return "—";
  const marks = rowNumbers.map((rowNumber) => formatLineMark(rowNumber));
  if (totalCount <= rowNumbers.length) return marks.join(Lpick(LIST_SEPARATOR));
  return L(`${marks.join("、")} 等 ${totalCount} 个`, `${marks.join(", ")} and more, ${totalCount} in all`);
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
    `${afterOthers ? "其余" : ""}编号列没有编号重复（已检查：${fields.map(fieldName).join("、")}）`,
    `${afterOthers ? "The other columns" : "Columns"} of type ID have no duplicate IDs (checked: ${fields.map(fieldName).join(", ")})`
  );
}

// Shown instead of the value list for a mostly repeated ID field (plain text).
function formatMostlyRepeatedIdHint({ field, distinctCount, nonMissingCount, uniqueRatio }) {
  return L(
    `「${fieldName(field)}」的值大多重复出现（${formatInteger(distinctCount)} 个不同值，共 ${formatInteger(nonMissingCount)} 行，唯一率 ${formatPercent(uniqueRatio)}），像是同一对象的多条记录，不逐个列出。如果这一列应该每行唯一，请检查数据；不需要检查的话，可以把这一列改成按文字读。`,
    `Most values of “${fieldName(field)}” repeat (${enCount(distinctCount, "distinct value", "distinct values")} in ${enCount(nonMissingCount, "row", "rows")}, ${formatPercent(uniqueRatio)} unique); they look like several records of the same things, so they are not listed one by one. If each row should have its own value, check the data; if not, set this column to be read as Text.`
  );
}

// Shown with every maybe-valid placeholder key; the dash note only for 「-」. The English names
// only the writings this column has: they come from the data, not from a fixed list.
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

// Five maybe writings (the ones PLACEHOLDER_MAYBE_NOTE is about) come first in PLACEHOLDER_VALUES.maybe (its test pins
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
  "首尾空格：本工具已按去掉空格处理，但导出给别的系统、用 VLOOKUP 时会对不上。同一个值有多种写法：本工具把它们当成不同的值，统计和编号重复都会分开算。只有不可见字符：格子看起来是空的，但本工具不当作空的，统计里会多出一个看不见的值。",
  "Leading or trailing spaces: this tool ignores them, but they will not match when exported to other systems or used with VLOOKUP. One value written in several ways: this tool counts them as different values, so value counts and duplicate IDs count them separately. Only invisible characters: the cell looks empty, but this tool does not count it as blank, so value counts show an extra value you cannot see."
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
  // 3/5/25 and 5-Mar-25, whatever the day / month order.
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
    `「${fieldName(field)}」：主写法是 ${formatDateStylePart(main)}；另有 ${formatInteger(otherCount)} 行是别的写法：${others.map(formatDateStylePart).join("、")}。`,
    `“${fieldName(field)}”: the main format is ${formatDateStylePart(main)}; ${otherCount === 1 ? "1 other row uses another format" : `${formatInteger(otherCount)} other rows use other formats`}: ${others.map(formatDateStylePart).join(", ")}.`
  );
}
// 「备注」：只有一种取值「正常」（6 行），另有 3 行缺失。
function formatConstantField({ field, value, count, missingCount }) {
  return L(
    `「${fieldName(field)}」：只有一种取值「${formatVisibleText(value)}」（${formatInteger(count)} 行）${missingCount ? `，另有 ${formatInteger(missingCount)} 行是空值` : ""}。`,
    `“${fieldName(field)}”: only one value, “${formatVisibleText(value)}” (${enCount(count, "row", "rows")})${missingCount ? `, and ${enCount(missingCount, "row is", "rows are")} blank` : ""}.`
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

// 「HD」2 个（主写法） / 「ＨＤ」1 个 / 「hd」1 个（全角半角或兼容写法、大小写）. The main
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
  return L(`「${fieldName(field)}」共 ${formatInteger(rowCount)} 行：${parts.join("；")}。`, `“${fieldName(field)}”, ${enCount(rowCount, "row", "rows")}: ${parts.join("; ")}.`);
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
