// 两个以上测试文件共用的东西：取文件、造表、导入、读页面。只有一个文件用的留在那个文件里。
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { createScriptContext, APP_SCRIPT_FILES, APP_PAGE_FILES, readAppPages } = require("./test-context.cjs");

// The real vendored SheetJS builds and reads workbooks at test time, so no
// binary fixture is committed and the production read options are exercised.
const XLSX = require(path.join(__dirname, "..", "vendor", "xlsx-0.20.3.full.min.js"));
const Papa = require(path.join(__dirname, "..", "vendor", "papaparse-5.4.1.min.js"));
const fs = require("node:fs");
const crypto = require("node:crypto");

// index.html as the tests compare it, without the data-i18n* attributes that carry the
// English keys, so the Chinese text and markup read as before. Tests read index.html only this way.
const DATA_I18N_ATTRIBUTE = /\s+data-i18n[\w-]*="[^"]*"/g;
const stripI18nAttributes = (html) => html.replace(DATA_I18N_ATTRIBUTE, "");
function indexHtmlSource() {
  return stripI18nAttributes(fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8"));
}

function put(context, name, value) {
  context[name] = value;
}

function buildXlsxBuffer(sheets) {
  const workbook = XLSX.utils.book_new();
  sheets.forEach(({ name, rows, formats = {} }) => {
    const worksheet = XLSX.utils.aoa_to_sheet(rows, { cellDates: true });
    Object.entries(formats).forEach(([address, format]) => {
      worksheet[address].z = format;
    });
    XLSX.utils.book_append_sheet(workbook, worksheet, name);
  });
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" });
}

function createExcelContext(options = {}) {
  const scope = createScriptContext(options);
  scope.context.XLSX = XLSX;
  scope.context.window.XLSX = XLSX;
  return scope;
}

function importXlsxSheet(context, evaluate, buffer, sheetName, { newImport = true } = {}) {
  put(context, "__xlsxBuffer", buffer);
  put(context, "__xlsxSheet", sheetName);
  put(context, "__newImport", newImport);
  evaluate(`(() => {
    const importId = __newImport ? beginImport() : state.activeImportId;
    importExcelSheet(readExcelSheet(__xlsxBuffer, __xlsxSheet), "formats.xlsx", __xlsxSheet, importId);
  })()`);
}

// The statistics page as its cards: opened as showModule() does, every card drawn. statisticsCard(): a column's card
// (its HTML); statisticsText(): its words; statisticsFacts(): 平均值, 中位数, … by their names.
function openStatistics(scope) {
  scope.evaluate('dom.results.classList.remove("hidden"); document.body.dataset.module = "statisticsSection"; drawStaleStatistics()');
  return scope.evaluate("dom.statisticsCards.innerHTML");
}
function statisticsCard(scope, field) {
  const column = scope.evaluate(`state.fields.indexOf(${JSON.stringify(field)})`);
  const card = openStatistics(scope).split("<article ").find((part) => part.includes(`data-statistics-column="${column}"`)) || "";
  return card.replace(/<\/article>\s*$/, "").trim();
}
const statisticsText = (scope, field) => statisticsCard(scope, field).replace(/^[^>]*>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const statisticsFacts = (scope, field) => Object.fromEntries([...statisticsCard(scope, field).matchAll(/<dt>([^<]*)<\/dt><dd>([^<]*)<\/dd>/g)].map((match) => [match[1], match[2]]));

// The bundled examples: sample-orders.csv and sample-orders-en.csv stay in examples/ (the "use sample data" button
// loads them), the other eight live in tests/fixtures/examples/. orders-2025.csv and orders-2025-en.csv are the two
// samples the button loaded before; the tests written on them import them under the names they had (IMPORTED_AS).
// Every reader goes through these two helpers, so a file in either directory is found and listed once.
const EXAMPLE_DIRS = [path.join(__dirname, "..", "examples"), path.join(__dirname, "fixtures", "examples")];

function listExampleCsvFiles() {
  return EXAMPLE_DIRS.flatMap((dir) => fs.readdirSync(dir)).filter((fileName) => /\.csv$/.test(fileName)).sort();
}

function readExampleCsv(fileName) {
  const dir = EXAMPLE_DIRS.find((candidate) => fs.existsSync(path.join(candidate, fileName)));
  assert.ok(dir, `example file not found: ${fileName}`);
  return fs.readFileSync(path.join(dir, fileName), "utf8");
}

// 15 amounts, 3 of them not numbers (12 / 15 = 80%, so the column is still
// inferred as numeric). Only the first three rows are 华东 and hold one bad value.
const BAD_AMOUNT_ROWS = ["100", "200", "N/A", "300", "待定", "400", "约500", "600", "700", "800", "900", "1000", "1100", "1200", "1300"]
  .map((amount, index) => ({ 金额: amount, 地区: index < 3 ? "华东" : "华南" }));

function commitRows(scope, fields, rows, fileName = "bad-values.csv") {
  put(scope.context, "__badFields", fields);
  put(scope.context, "__badRows", rows);
  scope.evaluate(`commitTabularData(__badFields, __badRows, ${JSON.stringify(fileName)}, beginImport())`);
}

// What the quality checks count, from the counted rows: the figures the first screen and the report read.
const qualityFigures = (scope) => JSON.parse(scope.evaluate(`JSON.stringify({
  blanks: qualityOf("totalMissing"),
  duplicateRows: qualityOf("duplicateRows"),
  conversions: getQualityProfiles().reduce((sum, profile) => sum + profile.conversionFailureCount, 0),
  outlierFields: getQualityNumericStats().filter((stat) => stat.outlierCount > 0).length,
  idFields: countListedIdDuplicateFields(qualityOf("idDuplicates")),
  writingFields: countPendingPlaceholderFields(qualityOf("placeholders"))
})`));

// One part of the report's quality section, by its heading, in the page's language: null when the report has no such
// part. lines and rows are its HTML (escaped as in the file); text is what a reader sees.
const REPORT_PARTS = {
  totals: ["疑似合计 / 小计行", "Possible total or subtotal rows"],
  formulaErrors: ["公式错误单元格", "Cells with formula errors"],
  blanks: ["各字段空值情况", "Blanks by column"],
  units: ["按单位读取的数字", "Numbers read with a unit"],
  numericLooking: ["像是数字的文本列", "Text columns that look numeric"],
  dateStyles: ["日期写法混用", "Mixed date formats"],
  constants: ["整列只有一个值", "Single-value columns"],
  lookAlikes: ["同一个值，写法不一样", "Same value, written differently"],
  writings: ["像是空值的写法", "Values that may mean blank"],
  outliers: ["偏大或偏小的值", "Unusually high or low values"],
  ids: ["编号重复", "Duplicate IDs"]
};
const readReport = (scope) => scope.evaluate("buildHtmlReport(buildReportData(new Date(2026, 9, 25)))");
function reportPart(scope, key, report = readReport(scope)) {
  const html = report.slice(report.search(/<h2>(?:数据质量报告|Data quality)<\/h2>/));
  const start = REPORT_PARTS[key].map((title) => html.indexOf(`<h3>${title}</h3>`)).find((at) => at >= 0);
  if (start === undefined) return null;
  const body = html.slice(html.indexOf("</h3>", start) + 5);
  const part = body.slice(0, body.search(/<h3>|<\/section>/));
  const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);
  return {
    html: part,
    text: part.replace(/<[^>]+>/g, " ").replace(/&quot;/g, "\"").replace(/\s+/g, " ").trim(),
    notes: all(part, /<p>([\s\S]*?)<\/p>/g),
    lines: all(part, /<li>([\s\S]*?)<\/li>/g),
    heads: all(part, /<th>([^<]*)<\/th>/g),
    rows: all(part, /<tr>([\s\S]*?)<\/tr>/g).map((row) => all(row, /<td>([\s\S]*?)<\/td>/g)).filter((cells) => cells.length)
  };
}
// The parts a report only has when there is something in them.
const reportHints = (scope) => {
  const report = readReport(scope);
  return ["totals", "formulaErrors", "units", "numericLooking", "dateStyles", "constants", "lookAlikes"].filter((key) => reportPart(scope, key, report));
};
// The sentence under the report's quality heading about the rows its checks leave out, or null.
const reportScope = (scope) => (readReport(scope).match(/<h2>(?:数据质量报告|Data quality)<\/h2>\s*<p>([^<]*)<\/p>/) || [])[1] ?? null;


// A literal text inside a RegExp (the HTML assertions that took over from the Markdown ones).
const regExpText = (text) => String(text).replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

// Every marker is in the text, each one after the one before: a bare
// indexOf(a) < indexOf(b) also passes when a is missing.
function assertInOrder(text, markers) {
  const positions = markers.map((marker) => text.indexOf(marker));
  markers.forEach((marker, index) => assert.ok(positions[index] >= 0, `missing: ${marker}`));
  for (let index = 1; index < markers.length; index += 1) {
    assert.ok(positions[index] > positions[index - 1], `${markers[index - 1]} before ${markers[index]}`);
  }
}

function reportOf(scope) {
  const report = JSON.parse(scope.evaluate('JSON.stringify(buildReportData(new Date("2026-10-25T00:00:00.000Z")))'));
  put(scope.context, "__filterReport", report);
  return {
    report,
    html: scope.evaluate("buildHtmlReport(__filterReport)")
  };
}

// Stage 3 acceptance fixtures (tests/fixtures/stage3/, see known-issues.json)
// imported through parseDataFile() with the real PapaParse and SheetJS.
const STAGE3_FIXTURES = path.join(__dirname, "fixtures", "stage3");

async function importStage3Fixture(fileName, language) {
  const scope = createExcelContext(language === undefined ? {} : { language });
  let papaCalls = 0;
  const papaHeaderOptions = [];
  const countingPapa = Object.assign(Object.create(Papa), {
    parse(...args) {
      papaCalls += 1;
      papaHeaderOptions.push(args[1]?.header);
      return Papa.parse(...args);
    }
  });
  put(scope.context, "Papa", countingPapa);
  scope.context.window.Papa = countingPapa;
  const bytes = fs.readFileSync(path.join(STAGE3_FIXTURES, fileName));
  // The VM has no FileReader, so readFileAsArrayBuffer() uses file.arrayBuffer().
  put(scope.context, "__stage3File", {
    name: fileName,
    size: bytes.length,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
  });
  await scope.evaluate("parseDataFile(__stage3File)");
  return { ...scope, papaCalls: () => papaCalls, papaHeaderOptions: () => [...papaHeaderOptions] };
}

function importedSummary(evaluate) {
  return JSON.parse(evaluate(`JSON.stringify({
    rows: state.rows.length,
    fields: state.fields,
    types: state.profiles.map((profile) => profile.typeKey),
    duplicateRows: state.duplicateRows,
    totalMissing: state.totalMissing
  })`));
}

async function importWorkbookFile(buffer, fileName = "t.xlsx", language) {
  const scope = createExcelContext(language === undefined ? {} : { language });
  const bytes = Buffer.from(buffer);
  put(scope.context, "__workbookFile", {
    name: fileName,
    size: bytes.length,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
  });
  await scope.evaluate("parseDataFile(__workbookFile)");
  return scope;
}

const STORE_HEADER_NOTE = "表头在第 4 行，已跳过上方 3 行：「2024年各门店销售报表」「制表日期：2024-08-01」。";

async function importCsvFile(text, fileName = "lines.csv") {
  const scope = createExcelContext();
  let papaCalls = 0;
  const papaOptions = [];
  const countingPapa = Object.assign(Object.create(Papa), {
    parse(...args) {
      papaCalls += 1;
      papaOptions.push({ header: args[1]?.header, preview: args[1]?.preview });
      return Papa.parse(...args);
    }
  });
  put(scope.context, "Papa", countingPapa);
  scope.context.window.Papa = countingPapa;
  const bytes = Buffer.from(text, "utf8");
  put(scope.context, "__csvFile", {
    name: fileName,
    size: bytes.length,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
  });
  await scope.evaluate("parseDataFile(__csvFile)");
  return { ...scope, papaCalls: () => papaCalls, papaOptions: () => papaOptions.map((options) => ({ ...options })) };
}

// ID duplicate detection on the original rows (state.idDuplicates).
function idDuplicates(evaluate) {
  return JSON.parse(evaluate("JSON.stringify(state.idDuplicates)"));
}
const behaviorCsv = () => readExampleCsv("sample-user-behavior.csv");

// Placeholder missing values (stage 3 item 3): candidates from the original rows.
const placeholderEntries = (evaluate) => JSON.parse(evaluate("JSON.stringify(state.placeholders.map(({ field, key, tier, count, rowNumbers }) => [field, key, tier, count, rowNumbers]))"));

function commitColumns(columns, fileName = "placeholders.csv") {
  const scope = createScriptContext();
  const fields = Object.keys(columns);
  const rows = columns[fields[0]].map((_, index) => Object.fromEntries(fields.map((field) => [field, columns[field][index]])));
  commitRows(scope, fields, rows, fileName);
  return scope;
}

const AMOUNT_WITH_NA = ["100", "200", "N/A", "约500", "300", "400"];
const YEARS_WITH_DASHES = ["2020", "2021", "—", "—", "2022", "2023", "—"];
const PLACEHOLDER_MAYBE_NOTE_TEXT = "「无」「暂无」「-」「/」「NA」也可能是有效值（例如“有/无”选项、北美地区），请确认这一列里它确实表示没有数据。";

// Units in labels, the two number subsections of the quality check and reports.
const UNIT_SECTION_COLUMNS = {
  重量: ["5kg", "500千克", "2kg", "1kg", "3kg", "4kg"],
  楼层: ["1", "2", "3", "B1", "B2", "4"],
  销量: ["1.2万", "8000", "３５００", "9500", "1万", "6000"]
};
const WEIGHT_CONFLICT_TEXT = "「重量」：同时出现 kg（5 个）和 千克（1 个），没有按单位读取，这些值不能读成数字。";
const SALES_CONVERSION_TEXT = "「销量」：按万/亿换算了 2 个值；1 个全角数字已按半角读取";
const FLOOR_HINT_TEXT = "「楼层」：去掉空值和像是空值的写法后，6 个值里有 4 个能读成数字（66.7%），其余的如 B1、B2。如果这一列应该是数字，请修正这些值，或把这一列改成按数字读。";
const ORDER_AMOUNT_CONVERSION_TEXT = "「金额」：按\"元\"读取了 2 个值（2200元、3500元）";

// The checks behind the quality counts, shared with the problem-row lists.
const STAGE3_IMPORT_FILES = fs.readdirSync(STAGE3_FIXTURES).filter((fileName) => /\.(csv|xlsx)$/.test(fileName)).sort();
const EXAMPLE_CSV_FILES = listExampleCsvFiles();

async function importEveryQualityFile() {
  const scopes = [];
  for (const fileName of STAGE3_IMPORT_FILES) scopes.push([fileName, await importStage3Fixture(fileName)]);
  for (const fileName of EXAMPLE_CSV_FILES) {
    scopes.push([fileName, await importCsvFile(readExampleCsv(fileName), fileName)]);
  }
  return scopes;
}

// The rows behind each quality count (listProblemCategories / listProblemRows).
// Checks every category against the figure the quality check shows, and the order:
// file order, or by group for the two duplicate kinds.
const problemRowCheck = (scope) => JSON.parse(scope.evaluate(`JSON.stringify((() => {
  const mismatches = [];
  const names = [];
  const ascending = (list) => list.every((value, index) => index === 0 || value > list[index - 1]);
  listProblemCategories().forEach((category) => {
    const name = [category.kind, category.field, category.key].filter((part) => part !== undefined).join(" / ");
    const result = listProblemRows(category);
    if (!result) {
      mismatches.push(name + ": no list");
      return;
    }
    names.push(name + " = " + result.items.length);
    const items = result.items;
    let expected;
    if (category.kind === "missing") expected = getFieldProfile(category.field).missingCount;
    if (category.kind === "conversion") expected = getFieldProfile(category.field).conversionFailureCount;
    if (category.kind === "outlier") expected = getQualityNumericStats().find((stat) => stat.field === category.field).outlierCount;
    if (category.kind === "placeholder") expected = state.placeholders.find((entry) => entry.field === category.field && entry.key === category.key).count;
    if (category.kind === "parseWarnings") expected = state.parseWarnings.length;
    if (category.kind === "suspectedTotal") expected = state.suspectedTotals.length;
    if (category.kind === "formulaError") expected = state.formulaErrors.find((item) => item.field === category.field).count;
    if (category.kind === "dateStyle") expected = state.dateStyles.find((item) => item.field === category.field).otherCount;
    if (category.kind === "lookAlike") expected = state.lookAlikes.find((item) => item.field === category.field).rowCount;
    if (category.kind === "cutNumber") expected = state.cutNumbers.find((item) => item.field === category.field).indexes.length;
    if (category.kind === "garbled") expected = state.garbled.filter((cell) => cell.field === category.field).length;
    if (category.kind === "mistyped") expected = state.mistyped.find((item) => item.field === category.field).cells.length;
    if (category.kind === "duplicateRows") {
      // The quality count leaves out the first row of each group, which is kept.
      expected = state.duplicateRows + result.groupCount;
      if (items.filter((item) => item.kept).length !== result.groupCount) mismatches.push(name + ": kept rows");
    }
    if (category.kind === "idDuplicate") {
      const summary = state.idDuplicates.find((item) => item.field === category.field);
      const groups = new Map();
      items.forEach((item) => groups.set(item.value, [...(groups.get(item.value) || []), item]));
      if (groups.size !== summary.duplicateValueCount) mismatches.push(name + ": " + groups.size + " values, summary " + summary.duplicateValueCount);
      summary.values.forEach((value, position) => {
        const rows = groups.get(value.value) || [];
        if ([...groups.keys()][position] !== value.value) mismatches.push(name + ": value order at " + position);
        if (rows.length !== value.count) mismatches.push(name + ": " + value.value + " has " + rows.length + " rows, summary " + value.count);
        if (JSON.stringify(rows.slice(0, 10).map((item) => item.line)) !== JSON.stringify(value.rowNumbers)) mismatches.push(name + ": " + value.value + " row numbers");
      });
      expected = [...groups.values()].reduce((sum, rows) => sum + rows.length, 0);
    }
    if (items.length !== expected) mismatches.push(name + ": listed " + items.length + ", quality check " + expected);
    if (category.kind === "duplicateRows" || category.kind === "idDuplicate") {
      const firsts = [];
      items.forEach((item, index) => {
        if (index === 0 || item.group !== items[index - 1].group) firsts.push(item.index);
        else if (item.index <= items[index - 1].index) mismatches.push(name + ": order inside group " + item.group);
      });
      if (category.kind === "duplicateRows" && !ascending(firsts)) mismatches.push(name + ": groups not by first appearance");
    } else if (category.kind === "lookAlike") {
      items.forEach((item, index) => {
        if (index > 0 && item.group === items[index - 1].group && item.index <= items[index - 1].index) mismatches.push(name + ": order inside group " + item.group);
      });
    } else if (category.kind !== "parseWarnings" && !ascending(items.map((item) => item.index))) {
      mismatches.push(name + ": not in file order");
    }
    if (items.some((item) => item.index !== null && item.line !== getSourceRowNumber(state.rows[item.index]))) mismatches.push(name + ": line numbers");
  });
  return { names, mismatches };
})())`));

// The data area, over the whole file: pages of rows, 50 at a time, with the
// file row of each row in front.
const PREVIEW_CITIES = ["上海", "北京", "广州"];
const previewCsv = () => `编号,城市\r\n${Array.from({ length: 120 }, (_, index) => `R${index + 1},${PREVIEW_CITIES[index % 3]}`).join("\r\n")}\r\n`;

// 导出这些行 writes the rows the bar goes through as CSV through the existing
// download path (BOM, formula neutralizing, file name sanitizing).
function captureDownloads(scope) {
  const downloads = [];
  scope.context.URL = {
    createObjectURL: (blob) => {
      downloads.push({ blob });
      return "blob:problem-rows";
    },
    revokeObjectURL() {}
  };
  scope.context.document.createElement = () => ({
    click() { downloads[downloads.length - 1].fileName = this.download; },
    remove() {}
  });
  return async () => Promise.all(downloads.map(async ({ blob, fileName }) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { fileName, type: blob.type, bom: Array.from(bytes.slice(0, 3)), text: new TextDecoder("utf-8").decode(bytes.slice(3)) };
  }));
}

// The category chart starts on the first concentrated category field.

// ---------------------------------------------------------------------------------------
// Removals and the two chart conclusions.
// ---------------------------------------------------------------------------------------
const REPO_ROOT = path.join(__dirname, "..");

const repoFile = (name) => fs.readFileSync(path.join(REPO_ROOT, name), "utf8");
const domKeys = (scope) => JSON.parse(scope.evaluate("JSON.stringify(Object.keys(dom))"));

// Suspected total rows and Excel formula errors. Hints only: every existing result stays.
const knownIssues = JSON.parse(fs.readFileSync(path.join(STAGE3_FIXTURES, "known-issues.json"), "utf8"));

// A workbook from an array of rows where { e: code } is an error cell. origin moves the table away from A1.
function buildErrorWorkbook(aoa, { origin = "A1", bookType = "xlsx" } = {}) {
  const start = XLSX.utils.decode_cell(origin);
  const worksheet = XLSX.utils.aoa_to_sheet(aoa.map((row) => row.map((value) => (value && typeof value === "object" ? null : value))), { origin });
  aoa.forEach((row, r) => row.forEach((value, c) => {
    if (value && typeof value === "object") worksheet[XLSX.utils.encode_cell({ r: r + start.r, c: c + start.c })] = { t: "e", v: value.e };
  }));
  worksheet["!ref"] = XLSX.utils.encode_range({ s: start, e: { r: start.r + aoa.length - 1, c: start.c + Math.max(...aoa.map((row) => row.length)) - 1 } });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "S");
  return XLSX.write(workbook, { type: "array", bookType });
}

const formulaErrors = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.formulaErrors)"));

const suspectedTotals = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotals)"));
const totalsCsv = (rows) => `${rows.map((row) => row.join(",")).join("\r\n")}\r\n`;
// Two rows per group: one detail and its subtotal, the subtotals at lines 3, 5, 7, ...
const subtotalsCsv = (count) => `名,额\r\n${Array.from({ length: count }, (_, index) => `A${index},10\r\nA${index}小计,10`).join("\r\n")}\r\n`;

function buildCellSheetBuffer(cells, ref, bookType = "xlsx") {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, { "!ref": ref, ...JSON.parse(JSON.stringify(cells)) }, "S");
  return XLSX.write(workbook, { type: "buffer", bookType, bookSST: true });
}
const setFieldType = (scope, field, typeKey) => scope.evaluate(`changeFieldType(${JSON.stringify(field)}, ${JSON.stringify(typeKey)})`);

const constantsOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.constantFields)"));

const lookAlikesOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.lookAlikes)"));

// The check of the old 写法统一的表 is the panel of 统一写法 and its step. What it finds for every column
// (the old counts, field by field); the cells it lists (changed and kept); the table after the step, through
// the panel's own button, then undone.
const standardizeCheckOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(buildStandardizeCheck(state.fields))"));

function standardizedCounts(scope) {
  return Object.fromEntries(standardizeCheckOf(scope).map((count) => [count.field, [count.kind, count.date, count.number, count.trim, count.kept]]));
}

const standardizedCellCount = (scope) => standardizeCheckOf(scope).reduce((sum, count) => sum + count.cells.length + count.kept, 0);

function afterStandardize(scope, expression) {
  assert.equal(scope.evaluate("openDataStandardize()"), true);
  const count = scope.evaluate("state.dataBatch.count");
  const step = JSON.parse(scope.evaluate("JSON.stringify(applyDataBatch())"));
  assert.equal(step === null, count === 0);
  if (step) assert.deepEqual([step.source, step.rule.kind, step.cells.length], ["standardize", "standardize", count]);
  else scope.evaluate("closeDataBatch()");
  const result = scope.evaluate(expression);
  if (step) scope.evaluate("undoTableStep()");
  return result;
}
const standardizedCsv = (scope) => afterStandardize(scope, "buildCleanedCsvContent(buildCleanedTable())");

// The check table on the page. The panel of 统一写法 over the 数据 table, a row per column: what
// changes, the cells, those kept as written and why, the rows.
// [ticked (null: cannot be), column, what changes (and its notes after "|"), cells, kept (and samples after "|"), rows].
const standardizeRowsShown = (scope) => [...scope.elements.get("dataBatchTable").innerHTML.matchAll(/<tr><td><input type="checkbox" data-batch-check="\d+"( checked)?( disabled)? aria-label="[^"]*"><\/td><td>(.*?)<\/td><td>(.*?)<\/td><td class="data-batch-count">([^<]*)<\/td><td>(.*?)<\/td><td>(.*?)<\/td><\/tr>/g)]
  .map(([, checked, disabled, ...cells]) => [disabled ? null : Boolean(checked), ...cells.slice(0, 4).map((cell) => cell.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/^\||\|$/g, "")), cells[4].replace(/<[^>]+>/g, "").trim()]);

// ---------------------------------------------------------------------------------------
// The sample before the present one (tests/fixtures/examples/orders-2025.csv), imported under the name the button gives.
// ---------------------------------------------------------------------------------------
const SAMPLE_ORDERS = "sample-orders.csv";
const sampleOrdersLfText = () => fs.readFileSync(path.join(REPO_ROOT, "tests", "fixtures", "examples", "orders-2025.csv"), "utf8").replace(/\r\n/g, "\n");

// The six figures of qualityFigures() in one line: blanks, repeated rows, values not recognized, columns with high or low
// values, columns with repeated IDs, columns with writings that may mean blank.
const sampleOrdersFigures = (scope) => Object.values(qualityFigures(scope)).join(" ");

// Clicks the real "使用示例数据" handler of script.js. The fake DOM ignores addEventListener, so
// the shared element prototype records the listeners while one context loads, then is restored.
async function clickSampleButton(fetchedText, language) {
  const probe = createScriptContext();
  const proto = Object.getPrototypeOf(probe.context.document.getElementById("loadSample"));
  const original = proto.addEventListener;
  const listeners = new Map();
  proto.addEventListener = function (type, listener) {
    if (!listeners.has(this)) listeners.set(this, []);
    listeners.get(this).push([type, listener]);
  };
  let scope;
  try {
    scope = createExcelContext(language === undefined ? {} : { language });
  } finally {
    proto.addEventListener = original;
  }
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  const fetched = [];
  const parsedNames = [];
  put(scope.context, "fetch", async (url) => {
    fetched.push(url);
    return { ok: true, text: async () => fetchedText };
  });
  const realParse = scope.evaluate("parseCsvText");
  // Forwards every argument: the title-row retry passes a fourth one (its line offset).
  put(scope.context, "parseCsvText", (...args) => {
    parsedNames.push(args[1]);
    return realParse(...args);
  });
  const clicks = (listeners.get(scope.elements.get("loadSample")) || []).filter(([type]) => type === "click");
  assert.equal(clicks.length, 1);
  await clicks[0][1]();
  return { ...scope, fetched, parsedNames };
}

// What fetch().text() gives: UTF-8 decoded, BOM removed. The table is orders-2025.csv.
const sampleOrdersFetchedText = () => new TextDecoder("utf-8").decode(fs.readFileSync(path.join(REPO_ROOT, "tests", "fixtures", "examples", "orders-2025.csv")));

// Everything a quality check shows for one import, for comparing two entries.
const sampleOrdersSnapshot = (scope) => JSON.stringify({
  status: [scope.elements.get("statusPanel").textContent, scope.elements.get("statusPanel").className],
  figures: qualityFigures(scope),
  report: Object.keys(REPORT_PARTS).map((key) => [key, reportPart(scope, key)?.html ?? null]),
  shown: ["checkupCards", "checkupOthersList", "dataTable"].map((id) => [id, scope.elements.get(id).innerHTML]),
  problems: problemRowCheck(scope),
  lines: JSON.parse(scope.evaluate("JSON.stringify(listProblemCategories().map((category) => listProblemRows(category).items.map((item) => item.line)))")),
  types: JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => [profile.field, profile.typeKey]))"))
});

const sampleOrdersLines = () => sampleOrdersLfText().slice(1, -1).split("\n");

// The interface terms were unified. None of the replaced words may come back on the
// page, in reports, in problem-row names, aria labels, file names and notes, or in the 处理
// column of the change list (problem-row notes and change-list actions are exported as text).
// 数据概览, 体检结果: the first module's earlier names (数据体检 now). 数据质量: the page gone in v4.4.0; the report's section
// 数据质量报告 keeps its name.
const OLD_INTERFACE_WORDS = ["缺失", "未填写", "疑似缺失值", "疑似值", "按缺失处理", "格式问题", "无法转换", "转换失败", "异常值", "数值异常",
  "写法细节不同", "写法不同", "解析警告", "条警告", "编号列重复", "ID 重复", "ID重复", "常量列", "疑似数值列", "标准化", "可安全转换", "数据概览", "体检结果", "数据质量", "按空值处理", "不计入分析"];
const HAN_SPACE_HAN = /\p{Script=Han} +\p{Script=Han}/u;

function findOldInterfaceWords(where, text, hits) {
  for (const word of OLD_INTERFACE_WORDS) {
    const at = String(text).search(word === "数据质量" ? /数据质量(?!报告)/ : new RegExp(regExpText(word)));
    if (at >= 0) hits.push(`${where}: 「${word}」 in …${String(text).slice(Math.max(0, at - 20), at + word.length + 20)}…`);
  }
}

// Guards of what the shell must leave as it is, so a later change cannot touch it unnoticed.

function commitGuardRows(scope, fields, rows, fileName) {
  put(scope.context, "__guardFields", fields);
  put(scope.context, "__guardRows", rows);
  scope.evaluate(`commitTabularData(__guardFields, __guardRows, ${JSON.stringify(fileName)}, beginImport())`);
}

// The last column is the aria-labels of the checkup dots (H), [] without any.
const sidebarItems = (scope) => [...scope.elements.get("sidebarFieldList").innerHTML.matchAll(/<li class="([^"]*)" title="([^"]*)"><(?:span class="sidebar-type"|button type="button" class="sidebar-type"[^>]*)>([^<]*)<\/(?:span|button)><button type="button" class="sidebar-field-name" data-name-column="\d+">([^<]*)<\/button>(?:<span class="sidebar-unit">([^<]*)<\/span>)?(?:<span class="sidebar-dots">((?:<span class="sidebar-dot" data-kind="[^"]+" role="img" title="[^"]*" aria-label="[^"]*"><\/span>)+)<\/span>)?<\/li>/g)]
  .map((match) => [match[1], match[2], match[3], match[4], match[5] || "", [...(match[6] || "").matchAll(/aria-label="([^"]*)"/g)].map((dot) => dot[1])]);

// The look (section 二·7, 二·11). Styles only: these read style.css.
const cssRule = (css, selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // A rule of its own: not the last selector of a list ("a,\n b {").
  const match = css.match(new RegExp(`(?:^|\\n)(?<!,\\r?\\n)${escaped} \\{([^}]*)\\}`));
  assert.ok(match, selector);
  return match[1];
};

// The product is Unmess in both languages; it was called 表格体检. The old names, the old subtitle and the old report title
// never come back on the page (source without comments, title, aria labels, every element after
// importing the sample), in either report, or in an export file name; the new texts are exact.
// The old words are joined from parts so that this file is not a hit when the repository is
// searched for them. The Latin words are matched without case but with a space, so a lowercase
// repository name with hyphens is never a hit: the repository is still called sheet-checkup. The
// repository guard further down looks for the old repository name on its own.
const OLD_PRODUCT_WORDS = [["Smart", "Tabular", "Analyzer"].join(" "), ["Tabular", "Analyzer"].join(" "), ["表格数据", "体检工具"].join(""), ["数据分析", "报告"].join(""),
  ["表格", "体检"].join(""), ["Sheet", "Checkup"].join(" ")];
const RENAME_REPO_URL = "https://github.com/wy-data-30/sheet-checkup";

function findOldProductWords(where, text, hits) {
  const lower = String(text).toLowerCase();
  for (const word of OLD_PRODUCT_WORDS) {
    const at = lower.indexOf(word.toLowerCase());
    if (at >= 0) hits.push(`${where}: 「${word}」 in …${String(text).slice(Math.max(0, at - 20), at + word.length + 20)}…`);
  }
}

// The sentence of the last type change under the sidebar's list, with its button.
const typeNotice = (scope) => htmlText(scope, "sidebarTypeNotice").replace(/\s+(?=改回|Back to)/, "");

async function sampleWithRowsOut({ totals = true, duplicates = true } = {}) {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  if (totals) orders.evaluate('__keepTotals()');
  if (duplicates) orders.evaluate('__deleteRepeats()');
  return orders;
}

// A rebuild that ends with every type as it was: 销售代表 to ID and back.
function rebuildKeepingTypes(scope) {
  scope.evaluate('changeFieldType("销售代表", "id"); changeFieldType("销售代表", "category")');
}

const textOf = (scope, id) => scope.elements.get(id).textContent;
const htmlText = (scope, id) => scope.elements.get(id).innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const isHidden = (scope, id) => scope.elements.get(id).classList.contains("hidden");

// A normal task table: names sometimes end in 汇总, hours are 2, 4 or 8.
function taskTableCsv() {
  let seed = 20261115;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (list) => list[Math.floor(random() * list.length)];
  const names = ["整理需求", "评审方案", "编写代码", "测试", "部署", "周报汇总", "数据汇总", "月度汇总", "客户回访", "资料归档"];
  const people = ["张敏", "李强", "王芳", "赵磊", "陈静"];
  const lines = ["任务名,负责人,工时,完成日期"];
  for (let i = 0; i < 300; i += 1) {
    const day = String(1 + Math.floor(random() * 28)).padStart(2, "0");
    lines.push(`${pick(names)},${pick(people)},${pick([2, 4, 8])},2026-0${1 + Math.floor(random() * 9)}-${day}`);
  }
  return `${lines.join("\n")}\n`;
}

const CONTAINS_NOTE_IDS = ["statisticsContainsNote"];
const containsNotes = (scope) => CONTAINS_NOTE_IDS.map((id) => (isHidden(scope, id) ? null : htmlText(scope, id)));

// The standardized table and its change list are gone. Their names stay here as the longest labels of
// the one rule (buildLabeledFileName() and its source parts), so what those versions pinned stays pinned.
const OLD_STANDARDIZED_NAME = `((kind, now, truncatedTo = 0) => {
  const labels = kind === "changes" ? [L("写法统一改动清单", "standardized-changes"), ...(truncatedTo ? [L("前" + truncatedTo + "条", "first-" + truncatedTo)] : [])] : [L("写法统一", "standardized")];
  return buildLabeledFileName([...getSourceFileNameParts("data"), ...labels.map((text) => ({ text, cut: false }))]) + "_" + formatReportFileDate(now) + ".csv";
})`;

// ---- The language skeleton and the static guard ----
const i18nGuard = require("./i18n-guard.cjs");
const ENGLISH_BAD = /[\p{Script=Han}\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65]/u;

// ---- The sentences of app.js in English ----
// A table with English names and values that reaches most of app.js: an ID column with a repeated
// ID, a repeated row, N/A, a total row, a short row (a reading issue), two date formats, "east" next
// to "East", a value with a trailing space, a blank region and regions whose order depends on the
// sort key ("(A)", "Z", blank).
function englishScenarioCsv() {
  const regions = ["East", "(A)", "Z", "North"];
  const rows = Array.from({ length: 16 }, (_, index) => ({
    id: `A${String(index + 1).padStart(2, "0")}`,
    region: index === 5 ? "east" : index === 9 ? "" : regions[index % 4],
    amount: index === 3 ? "N/A" : String((index + 1) * 100),
    date: index === 7 || index === 11 ? `01/${String(index + 2).padStart(2, "0")}/2025` : `2025-01-${String(index + 2).padStart(2, "0")}`,
    rep: index === 4 ? "Cy " : ["Ann", "Bob", "Cy", "Dee"][index % 4]
  }));
  const line = (row) => [row.id, row.region, row.amount, row.date, row.rep].join(",");
  const amounts = [...rows, rows[2]].map((row) => Number(row.amount)).filter(Number.isFinite);
  return ["ID,Region,Amount,Date,Rep", ...rows.map(line), line(rows[2]), "A17,East", `Total,,${amounts.reduce((sum, value) => sum + value, 0)},,`].join("\r\n") + "\r\n";
}

async function importCsvInLanguage(text, fileName, language) {
  const scope = createScriptContext({ language });
  put(scope.context, "XLSX", XLSX);
  scope.context.window.XLSX = XLSX;
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  const bytes = Buffer.from(text, "utf8");
  put(scope.context, "__languageFile", { name: fileName, size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) });
  await scope.evaluate("parseDataFile(__languageFile)");
  return scope;
}

// Every element's text, markup, options and attributes (the fake setAttribute keeps nothing, so
// it is recorded on the shared prototype for the length of the scenario).
function elementTexts(scope) {
  const out = {};
  for (const [id, element] of scope.elements) {
    out[id] = [element.textContent, element.innerHTML, element.value, ...(element.options || []).map((option) => `${option.textContent ?? ""}`), ...Object.values(element.__attributes || {})].join(" ¦ ");
  }
  return out;
}

// ---- The report, file names and CSV columns in English ----
// The scenario's steps that reach every part of the report: values like blanks pending, the
// repeated row left out (and the panel of 统一写法, open: no part of it).
async function reportScenario(language, csv = englishScenarioCsv(), fileName = "orders.csv") {
  const scope = await importCsvInLanguage(csv, fileName, language);
  const fields = JSON.parse(scope.evaluate("JSON.stringify(state.fields)"));
  if (fields.includes("Region")) {
    scope.evaluate('__deleteRepeats()');
  }
  scope.evaluate("openDataStandardize()");
  // The analysis time is the clock of the import: the same for both languages, or the two reports
  // differ by a second now and then (comparing the numbers then fails at random).
  scope.evaluate('state.analysisCompletedAt = new Date("2026-10-25T08:00:00.000Z")');
  return scope;
}

// ---- Read one worksheet at a time ----

// Puts a counting XLSX into the context: every XLSX.read call's options, in order.
function countXlsxReads(scope) {
  const reads = [];
  const counting = Object.assign(Object.create(XLSX), {
    read(data, options) {
      reads.push({ ...options });
      return XLSX.read(data, options);
    }
  });
  put(scope.context, "XLSX", counting);
  scope.context.window.XLSX = counting;
  return reads;
}

// A workbook file as parseDataFile() gets it.
function putWorkbookFile(scope, buffer, fileName) {
  const bytes = Buffer.from(buffer);
  put(scope.context, "__workbookFile", {
    name: fileName,
    size: bytes.length,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
  });
}

const V321_GOOD_ROWS = [["编号", "金额"], ["A-1", 10], ["A-2", 20], ["A-3", 30]];

// ---- Keep a multi-sheet file and switch worksheets ----

// The English scenario's orders as a worksheet (text cells, as the CSV reads them), a second sheet
// with other orders, and sheets that fail.
function v321ScenarioRows(shift) {
  const rows = Papa.parse(englishScenarioCsv().trim(), { header: false }).data;
  if (!shift) return rows;
  return rows.map((row, index) => (index === 0 || row[0] === "Total" ? row : row.map((cell, column) => (column === 2 && /^\d+$/.test(cell) ? String(Number(cell) + shift) : cell))));
}
const v321ScenarioBook = () => buildXlsxBuffer([
  { name: "Orders", rows: v321ScenarioRows(0) },
  { name: "Second", rows: v321ScenarioRows(7) },
  { name: "Empty", rows: [] },
  { name: "HeaderOnly", rows: [["ID", "Amount"]] },
  { name: "Doubled", rows: [["ID", "Amount", "Amount"], ["a", 1, 2]] }
]);

// A context with the scenario workbook imported and one sheet chosen through the list.
async function v321ImportSheet(sheetName, { buffer = v321ScenarioBook(), language } = {}) {
  const scope = createExcelContext(language === undefined ? {} : { language });
  const reads = countXlsxReads(scope);
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  putWorkbookFile(scope, buffer, "book.xlsx");
  await scope.evaluate("parseDataFile(__workbookFile)");
  scope.elements.get("excelSheetSelect").value = sheetName;
  await scope.evaluate("analyzeSelectedExcelSheet()");
  assert.equal(scope.evaluate("state.sourceSheetName"), sheetName);
  return { scope, reads };
}

// ---- English subtotal labels and label groups that mostly do not add up ----
// The tables below are built by a seeded generator (not in the repository), so
// their rows are fixed. A label group is a field and a normalized label; a group of two or more
// rows of which fewer than half add up is dropped and everything is checked again without it.
const seededPick = (seed) => {
  let state = seed;
  const random = () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648);
  return { random, pick: (list) => list[Math.floor(random() * list.length)] };
};
const csvOfRows = (header, rows) => [header.join(","), ...rows.map((row) => row.map((value) => (/[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : value)).join(","))].join("\n") + "\n";

// Seven ordinary tables whose labels are values, not totals: nothing of them may be flagged.
const NORMAL_TOTAL_TABLES = {
  metric: () => { const { random, pick } = seededPick(12345); return csvOfRows(["Date", "Metric", "Value"], Array.from({ length: 300 }, (_, i) => [`2025-01-${String(1 + (i % 28)).padStart(2, "0")}`, pick(["Order Total", "Tax Total", "Shipping", "Discount"]), 1 + Math.floor(random() * 9)])); },
  timesheet: () => { const { pick } = seededPick(12345); return csvOfRows(["Employee", "Task", "Hours"], Array.from({ length: 300 }, () => [pick(["Ann", "Bo", "Cy", "Di"]), pick(["Weekly Total", "Client call", "Reporting", "Admin", "Review"]), pick([2, 4, 8])])); },
  brand: () => { const { random, pick } = seededPick(12345); return csvOfRows(["Brand", "Product", "Units"], Array.from({ length: 300 }, () => { const brand = pick(["Total", "Crest", "Sensodyne"]); return [brand, brand === "Total" ? "Colgate Total" : pick(["Colgate Total", "Pro-Health", "Whitening"]), 1 + Math.floor(random() * 9)]; })); },
  kpi: () => { const { pick } = seededPick(12345); return csvOfRows(["KPI", "Aggregation", "Weight"], Array.from({ length: 300 }, (_, i) => [`KPI-${i}`, pick(["Sum", "Average", "Count", "Max"]), pick([1, 2, 5])])); },
  orderType: () => { const { random, pick } = seededPick(12345); return csvOfRows(["Order", "Type", "Amount"], Array.from({ length: 300 }, (_, i) => [`O-${i}`, pick(["Order Total", "Refund", "Credit"]), Math.floor(random() * 90000) + 1000])); },
  tasksZh: () => { const { pick } = seededPick(12345); return csvOfRows(["员工", "任务", "工时"], Array.from({ length: 300 }, () => [pick(["张三", "李四", "王五"]), pick(["数据汇总", "周报汇总", "客户拜访", "报价单", "会议"]), pick([1, 2, 4, 8])])); },
  statusZh: () => { const { random, pick } = seededPick(12345); return csvOfRows(["单号", "状态", "数量"], Array.from({ length: 300 }, (_, i) => [`D${1000 + i}`, pick(["已汇总", "未汇总", "汇总", "待处理"]), 1 + Math.floor(random() * 9)])); }
};

// ---- The checkup counts (buildCheckupSummary()) ----
// tests/fixtures/checkup/ (not stage3: no directory-wide guard reads it) holds the two messy
// tables of the design boards, copied byte for byte; their generator is not in the repository.
const CHECKUP_FIXTURES = path.join(__dirname, "fixtures", "checkup");

async function importCheckupFixture(fileName, language) {
  const scope = createExcelContext(language === undefined ? {} : { language });
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  const bytes = fs.readFileSync(path.join(CHECKUP_FIXTURES, fileName));
  put(scope.context, "__checkupFile", { name: fileName, size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) });
  await scope.evaluate("parseDataFile(__checkupFile)");
  return scope;
}

// The checkup of a scope: per kind [kind, rows, K, file lines], then N, the rows of two or more
// kinds, the counted rows and the bar's segments.
const checkupOf = (scope) => JSON.parse(scope.evaluate(`(() => {
  const summary = buildCheckupSummary();
  const line = (index) => getSourceRowNumber(state.rows[index]);
  return JSON.stringify({
    kinds: summary.kinds.map((item) => [item.kind, item.rows.length, item.otherKindRows, item.rows.map(line)]),
    N: summary.rowCount, multi: summary.multiRows, total: summary.total,
    segments: summary.segments.map((segment) => segment.kind + " " + segment.rows).join(", ")
  });
})()`));

const sampleOrdersEn = () => importCsvInLanguage(readExampleCsv("orders-2025-en.csv"), "sample-orders-en.csv", "en");

const CHECKUP_KIND_ORDER = ["suspectedTotal", "duplicateRows", "formulaError", "conversion", "cutNumber", "placeholder", "dateStyle", "lookAlike", "parseWarnings"];

async function importEveryCheckupFile() {
  const scopes = await importEveryQualityFile();
  scopes.push(["sample-orders-en.csv (en)", await importCsvInLanguage(readExampleCsv("sample-orders-en.csv"), "sample-orders-en.csv", "en")]);
  scopes.push(["orders-2025-en.csv (en)", await sampleOrdersEn()]);
  scopes.push(["messy.csv", await importCheckupFixture("messy.csv")]);
  scopes.push(["messy-en.csv", await importCheckupFixture("messy-en.csv", "en")]);
  return scopes;
}

// ---- The first screen is the checkup ----
const checkupHtml = (scope, id) => scope.elements.get(id).innerHTML;
const checkupClick = (scope, dataset, segment = false) => scope.evaluate(`handleCheckupClick({ target: { closest: (selector) => (selector === ".checkup-segment") === ${segment} ? { dataset: ${JSON.stringify(dataset)} } : null } })`);

// ---- 其他发现 and 查过的项目 ----
const findingsOf = (scope) => JSON.parse(scope.evaluate(`JSON.stringify((state.checkupOthers || []).map((finding) => {
  const words = describeFinding(finding);
  return finding.kind + ": " + words.title + " · " + words.note;
}))`));
const switchLanguage = (scope, language) => scope.evaluate(`setInterfaceLanguage(${JSON.stringify(language)}); rerenderForLanguage()`);
// The user's own text inside quotes (field names, values) is not ours to check.
const withoutQuoted = (text) => text.replace(/「[^」]*」/g, "「」").replace(/“[^”]*”/g, "“”");

// ---- Keep the blank-spelling previews ----

// Imports a file of the repository through parseDataFile() (real Papa / SheetJS); names: global
// functions counted from before the import (they call each other through the global object).
// Also sheet (one worksheet of a workbook, read as the sheet panel's 分析所选工作表 reads
// it) and bytes (a table made in the test, relPath then only names it).
const IMPORTED_AS = { "orders-2025.csv": "sample-orders.csv", "orders-2025-en.csv": "sample-orders-en.csv" };
const importNameOf = (relPath) => IMPORTED_AS[path.basename(relPath)] || path.basename(relPath);

async function importRepoFile(relPath, { language, count = [], sheet, bytes: given } = {}) {
  const scope = createExcelContext(language === undefined ? {} : { language });
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  const bytes = given || fs.readFileSync(path.join(__dirname, "..", relPath));
  const buffer = () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
  put(scope.context, "__repoFile", { name: importNameOf(relPath), size: bytes.length, arrayBuffer: async () => buffer() });
  scope.evaluate(`globalThis.__calls = {}; ${JSON.stringify(count)}.forEach((name) => { const f = globalThis[name]; __calls[name] = 0; globalThis[name] = function (...args) { __calls[name] += 1; return f.apply(this, args); }; })`);
  if (sheet === undefined) await scope.evaluate("parseDataFile(__repoFile)");
  else {
    put(scope.context, "__repoSheet", [buffer(), sheet]);
    scope.evaluate(`(() => { const id = beginImport(); importExcelSheet(readExcelSheet(__repoSheet[0], __repoSheet[1]), ${JSON.stringify(path.basename(relPath))}, __repoSheet[1], id); })()`);
  }
  const calls = () => { const c = JSON.parse(scope.evaluate("JSON.stringify(__calls)")); scope.evaluate("Object.keys(__calls).forEach((k) => { __calls[k] = 0; })"); return c; };
  return { ...scope, calls };
}

// gen-g-synthetic.cjs's rules (seed 20261128): messy tables with writings close to a tie, exact
// copies of earlier rows, total rows (some labels in a group of writings or with an edge space),
// invisible-only cells, two date styles close to a tie, an ID column with repeats and placeholders,
// numbers with units, 万, full-width digits, failing values and placeholders. Tables 0..count-1.
function v341SyntheticTables(count) {
  let seed = 20261128;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const q = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const tables = [];
  for (let t = 0; t < count; t += 1) {
    const n = 20 + Math.floor(rand() * 260);
    const regions = pick([["East", "east", "EAST", "East ", " East", "West", "west"], ["华东", "华东 ", "华北", "华北", "ＡＢＣ", "ABC", "abc"], ["Sales", "sales", "Sales", "Ops", "ops ", "\u200b"]]);
    const rows = [];
    for (let i = 0; i < n; i += 1) {
      const d = 1 + (i % 27);
      const date = rand() < 0.5 ? `2025-03-${String(d).padStart(2, "0")}` : rand() < 0.5 ? `2025/3/${d}` : pick(["", "N/A", "—", "3月5日"]);
      rows.push([
        rand() < 0.1 ? pick(["N/A", "—", "", "-"]) : `ID-${1000 + Math.floor(rand() * n * 0.9)}`,
        pick(regions),
        date,
        rand() < 0.08 ? pick(["约300", "N/A", "—", "", "n/a"]) : rand() < 0.15 ? `${Math.floor(rand() * 900)}元` : rand() < 0.1 ? `${(rand() * 9).toFixed(1)}万` : rand() < 0.05 ? "１２３" : String(Math.floor(rand() * 1000)),
        String(Math.floor(rand() * 50)),
        pick(["ok", "ok", "late", "N/A", "Unknown", "", "—", "ok "]),
        rand() < 0.3 ? "" : pick(["a", "b", "b", "c"])
      ]);
    }
    const copies = Math.floor(rand() * n * 0.3);
    for (let k = 0; k < copies; k += 1) rows.splice(Math.floor(rand() * rows.length) + 1, 0, rows[Math.floor(rand() * rows.length)].slice());
    const totals = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < totals; k += 1) {
      const at = k === totals - 1 ? rows.length : Math.floor(rand() * rows.length);
      const above = rows.slice(0, at);
      const sum = (c) => above.reduce((s, r) => s + (/^\d+$/.test(r[c]) ? Number(r[c]) : 0), 0);
      const label = pick(["合计", "合计 ", "Total", "total", "小计", "East Total"]);
      const row = [pick([label, ""]), pick(["", label, regions[0]]), "", String(sum(3)), String(sum(4)), "", ""];
      if (!row[0] && !row[1]) row[0] = label;
      rows.splice(at, 0, row);
    }
    if (rand() < 0.4) rows.push(rows[rows.length - 1].slice());
    tables.push(["订单编号,地区,日期,金额,数量,状态,备注", ...rows.map((r) => r.map(q).join(","))].join("\n") + "\n");
  }
  return tables;
}

// gen-g-cross.cjs: two groups of writings that swap places once the repeated rows are left out (the
// copies are all of the first group), with and without a tie.
function v341CrossTables() {
  const make = (south, north, copies) => {
    const rows = [];
    let id = 1;
    for (let i = 0; i < south; i += 1) rows.push([`S${id++}`, i === 0 ? "south" : "South", String(10 + i)]);
    for (let i = 0; i < north; i += 1) rows.push([`N${id++}`, i < 2 ? "north" : "North", String(20 + i)]);
    for (let k = 0; k < copies; k += 1) rows.push(rows[south + 2 + k].slice());
    return ["Code,Region,Qty", ...rows.map((r) => r.join(","))].join("\n") + "\n";
  };
  return [["g-cross-tie.csv", make(12, 12, 3)], ["g-cross-flip.csv", make(12, 11, 4)], ["g-cross-main.csv", make(8, 6, 5)]];
}

// Every fixture and example table (each worksheet with rows of the two workbooks), the generated
// tables (V341_SYNTHETIC_PICK of gen-g-synthetic's first 40) and the three cross tables. Table 2
// is the one generated table: with all 40, a layer that does not sort the writings of a group again
// fails only on tables 2, 3, 4, 10, 11, 14, 21, 22, 23, 26 and 32, one that keeps the old main
// writing on all but 33; no fixture catches either.
const V341_SYNTHETIC_PICK = [2];
function v341LayerTables() {
  const files = [
    "examples/sample-orders.csv", "examples/sample-orders-en.csv",
    "tests/fixtures/checkup/messy.csv", "tests/fixtures/checkup/messy-en.csv",
    "tests/fixtures/field-inference-edge-cases.csv",
    ...fs.readdirSync(path.join(__dirname, "fixtures", "examples")).filter((name) => name.endsWith(".csv")).map((name) => `tests/fixtures/examples/${name}`),
    ...fs.readdirSync(STAGE3_FIXTURES).filter((name) => /\.(csv|xlsx)$/.test(name)).map((name) => `tests/fixtures/stage3/${name}`)
  ].map((file) => [file, {}]);
  const sheets = [["tests/fixtures/en-multi-sheet.xlsx", ["Orders", "Customers"]], ["tests/fixtures/excel-import-test.xlsx", ["销售数据", "用户数据"]]]
    .flatMap(([file, names]) => names.map((sheet) => [file, { sheet }]));
  const synthetic = v341SyntheticTables(40);
  const made = [
    ...V341_SYNTHETIC_PICK.map((t) => [`g-synth-${t}.csv`, { bytes: Buffer.from(synthetic[t], "utf8") }]),
    ...v341CrossTables().map(([name, text]) => [name, { bytes: Buffer.from(text, "utf8") }])
  ];
  return [...files, ...sheets, ...made];
}
// ---- 跳到第 N 行 ----
// A table the fake page can look into: querySelector() reads the cell from the table's HTML.
function withFakeDataCells(scope) {
  put(scope.context, "__cells", { log: [], made: new Map(), parent: new Map(), focused: null, label: null });
  scope.evaluate('dom.dataJumpBar.scrollIntoView = (options) => { __cells.log.push("bar scroll " + JSON.stringify(options)); }');
  // Where the input and the editor are put, which of them has the focus and the input's
  // aria-label are kept apart from the log, so the log is as before.
  scope.evaluate(`dom.dataCellHolder.append = (...nodes) => nodes.forEach((node) => __cells.parent.set(node, "holder"));
    dom.dataCellInput.focus = () => { __cells.focused = "dataCellInput"; };
    dom.dataCellEditor.focus = () => { __cells.focused = "dataCellEditor"; };
    dom.dataCellInput.setAttribute = (name, value) => { if (name === "aria-label") __cells.label = String(value); };
    dom.dataCellEditor.setSelectionRange = (start, end) => { __cells.caret = [start, end]; };`);
  scope.evaluate(`dom.dataTable.querySelector = (selector) => {
    const match = /^td\\[data-row="(\\d+)"\\](?:\\[data-col="(\\d+)"\\])?$/.exec(selector);
    const [, row, col = "0"] = match;
    if (!dom.dataTable.innerHTML.includes('<td data-row="' + row + '" data-col="' + col + '"')) return null;
    const make = (id) => ({ id, tabIndex: 0, offsetWidth: 1, classList: { set: new Set(), add(name) { this.set.add(name); __cells.log.push(id + " +" + name); }, remove(name) { this.set.delete(name); } },
      scrollIntoView(options) { __cells.log.push(id + " scroll " + JSON.stringify(options)); }, focus(options) { __cells.log.push(id + " focus " + this.tabIndex + " " + JSON.stringify(options)); } });
    const cell = make(row + ":" + col);
    const tr = make("row " + row);
    tr.cells = [make("line " + row)];
    cell.closest = () => tr;
    cell.append = (...nodes) => nodes.forEach((node) => __cells.parent.set(node, cell.id));
    return cell;
  }`);
  return () => { const log = [...scope.context.__cells.log]; scope.context.__cells.log.length = 0; return log; };
}
// ---- From one place of a kind to the next ----
const jumpState = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.dataJump && { cardKind: state.dataJump.cardKind, category: state.dataJump.category, items: state.dataJump.items, rowCount: state.dataJump.rowCount, position: state.dataJump.position })"));
const openCard = (scope, kind, at = {}) => scope.evaluate(`openDataJump(${JSON.stringify({ cardKind: kind, ...at })})`);
const jumpBar = (scope) => ({
  hidden: isHidden(scope, "dataJumpBar"), kind: textOf(scope, "dataJumpKind"), field: textOf(scope, "dataJumpField"), position: textOf(scope, "dataJumpPosition"), note: textOf(scope, "dataJumpNote"),
  disabled: [scope.elements.get("dataJumpPrev").disabled, scope.elements.get("dataJumpNext").disabled], live: textOf(scope, "dataJumpLive")
});
const JUMP_FILES = ["tests/fixtures/checkup/messy.csv", "tests/fixtures/checkup/messy-en.csv", "tests/fixtures/examples/orders-2025.csv", "tests/fixtures/examples/orders-2025-en.csv", "tests/fixtures/stage3/写法不一致.csv", "tests/fixtures/stage3/公式错误.xlsx", "tests/fixtures/field-inference-edge-cases.csv", "tests/fixtures/stage3/分区小计表.csv"];
const cardHtml = (scope, kind) => { const html = checkupHtml(scope, "checkupCards"); const at = html.indexOf(`<article id="checkupCard-${kind}"`); return html.slice(at, html.indexOf("</article>", at)); };

// ---- The findings with places open the bar of the data module ----
const clickFinding = (scope, kind) => {
  const position = scope.evaluate(`state.checkupOthers.findIndex((item) => item.kind === ${JSON.stringify(kind)})`);
  scope.evaluate(`handleCheckupFindingClick({ target: { closest: () => ({ dataset: { checkupFinding: "${position}" } }) } })`);
  return position;
};
// ---- The findings about whole columns ----
// Every kind of whole-column finding: 备注 and 附注 blank, 来源 and 币种 of one value, 评分 mostly numbers, 重量 and 长度 of several units.
const COLUMN_FIELDS = ["名称", "来源", "备注", "评分", "重量", "币种", "长度", "附注"];
const wholeColumnRows = (count = 60) => Array.from({ length: count }, (_, index) => ({
  名称: `n${index % 7}`, 来源: "网站", 备注: "", 评分: index % 10 < 7 ? String(100 + index) : `x${index % 10}`,
  重量: index % 2 ? `${10 + index}kg` : `${10 + index}吨`, 币种: index < 5 ? "" : "CNY", 长度: index % 2 ? `${10 + index}cm` : `${10 + index}mm`, 附注: ""
}));
function commitWholeColumns(rows = wholeColumnRows()) {
  const scope = createScriptContext();
  scope.evaluate("document.body.dataset.module = document.body.dataset.module || ''");
  commitRows(scope, COLUMN_FIELDS, rows, "columns.csv");
  put(scope.context, "__heads", []);
  scope.evaluate(`dom.dataJumpBar.scrollIntoView = (options) => { __heads.push("bar scroll " + JSON.stringify(options)); };
    dom.dataTable.querySelector = (selector) => {
      if (selector !== "th.is-current-column" || !dom.dataTable.innerHTML.includes('<th class="is-current-column">')) return null;
      return { tabIndex: 0, scrollIntoView(options) { __heads.push("head scroll " + JSON.stringify(options)); }, focus(options) { __heads.push("head focus " + this.tabIndex + " " + JSON.stringify(options)); } };
    }`);
  return scope;
}
const columnJump = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.dataJump && { columns: state.dataJump.columns, items: state.dataJump.items, position: state.dataJump.position })"));
const markedColumn = (scope) => {
  const html = scope.elements.get("dataTable").innerHTML;
  return {
    heads: [...html.matchAll(/<th class="is-current-column">([^<]*)<\/th>/g)].map(([, name]) => name),
    cells: [...new Set([...html.matchAll(/data-col="(\d+)" class="is-problem-column">/g)].map(([, column]) => Number(column)))],
    count: (html.match(/class="is-problem-column"/g) || []).length
  };
};

// ---- The editing layer (edits.js); no refresh path yet ----

function v400Commit(scope, fields, rows, { rowNumbers = null, formulaErrors = null, dateCells = null, warnings = [] } = {}) {
  put(scope.context, "__v400Args", [fields, rows, "t.csv", null, warnings, "", null, null, rowNumbers, formulaErrors, dateCells]);
  scope.evaluate("(() => { const a = __v400Args; a[3] = beginImport(); commitTabularData(...a); })()");
}

function v400Json(scope, expression) {
  return JSON.parse(scope.evaluate(`JSON.stringify(${expression})`));
}

// ---- Changing a cell in the 数据 module ----
const V403_TABLE = "a,b\n1,x\n2, y \n3,\n4,\"p\nq\"\n5,v";
const v403Key = (key, more = {}) => ({ key, preventDefault() {}, ...more });
// A table, the 数据 module, the cell selected (fake cells: the input and the editor have a place).
async function v403Open(text = V403_TABLE, cell = [0, 1]) {
  const scope = await importCsvFile(text, "t.csv");
  withFakeDataCells(scope);
  scope.evaluate(`showModule("dataSection"); selectDataCell(${cell[0]}, ${cell[1]})`);
  return scope;
}
const v403 = (scope, expression) => JSON.parse(scope.evaluate(`JSON.stringify(${expression})`));
const v403Steps = (scope) => scope.evaluate("state.editSteps.length");
const v404Change = (cells) => `applyTableStep({ kind: "cells", cells: ${JSON.stringify(cells)} })`;
// A row cell as an event's target: closest() finds it, the cells beside it say its row.
const v405Line = (row) => `{ closest: (selector) => (selector === "td.data-line" ? { parentElement: { querySelector: () => ({ dataset: { row: "${row}" } }) } } : null) }`;
// The names drawn, as fakes: the table's head row, the row column's name first, then a name a column
// (cellIndex as a browser's), each focus logged.
const v406Heads = (scope) => scope.evaluate(`dom.dataTable.tHead = { rows: [{ cells: [{ cellIndex: 0 }].concat(state.fields.map((field, column) => ({ cellIndex: column + 1, focus(options) { __cells.log.push("head " + column + " focus " + JSON.stringify(options)); } }))) }] }`);
// A small table whose changes wait, as on a table of more than 200,000 cells: a repeated row (row 5 is
// row 2), N/A twice in c, blanks in c.
const V407_TABLE = "a,b,c\n1,x,N/A\n2,y,\n3,z,\n1,x,N/A\n5,v,7\n";
async function v407Open(text = V407_TABLE, cell = [0, 1]) {
  const scope = await v403Open(text, cell);
  scope.evaluate("shouldBatchEdits = () => true");
  return scope;
}
// The check started by a press runs after a frame and a timer.
const v407Frame = () => new Promise((resolve) => setTimeout(resolve, 20));
const V407_RECHECKED = "刚才的改动已经重新体检，数字可能变了，请再确认一次。";

// ---- The cleaned table, the change list, the export page ----
// Downloads with their raw bytes (an xlsx has no BOM): [{ fileName, type, bytes }].
function v408Downloads(scope) {
  const downloads = [];
  scope.context.URL = { createObjectURL: (blob) => { downloads.push({ blob }); return "blob:v408"; }, revokeObjectURL() {} };
  scope.context.document.createElement = () => ({ click() { downloads[downloads.length - 1].fileName = this.download; }, remove() {} });
  return async () => Promise.all(downloads.map(async ({ blob, fileName }) => ({ fileName, type: blob.type, bytes: Buffer.from(await blob.arrayBuffer()) })));
}
// The cells of an xlsx's first sheet: [address, t, v, z] of each written cell, by row then column.
function v408Sheet(bytes) {
  const book = XLSX.read(bytes, { type: "buffer", cellNF: true });
  const sheet = book.Sheets[book.SheetNames[0]];
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const cells = [];
  for (let r = range.s.r; r <= range.e.r; r += 1) {
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const address = XLSX.utils.encode_cell({ r, c });
      const cell = sheet[address];
      if (cell) cells.push([address, cell.t, cell.v, cell.z === undefined || cell.z === "General" ? null : cell.z]);
    }
  }
  return { names: book.SheetNames, ref: sheet["!ref"], cells };
}
const v408Frame = () => new Promise((resolve) => setTimeout(resolve, 20));
const V408_TABLE = "编号,金额,日期,备注,城市\n1,300,2025-01-03,a,上海\n2,12.5,2025-01-04,b,北京\n3,40,2025-01-05,,上海\n3,40,2025-01-05,,上海\n5,合计,,,\n6,7,2025-01-08,c,广州\n";

// ---- Changes not exported, before another file or leaving the page ----

const V410_TABLE = "编号,金额,城市\n1,10,上海\n2,20,北京\n3,30,上海\n3,30,上海\n5,N/A,广州\n6,50,北京\n";
const v410File = (name, text, size) => {
  const bytes = Buffer.from(text, "utf8");
  return { name, size: size === undefined ? bytes.length : size, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
};
const v410Wait = async (check, what) => {
  for (let i = 0; i < 400; i += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail(`waited for ${what}`);
};

// A page with script.js's listeners kept (the fake DOM drops them: the elements' prototype records
// them while the context loads, as clickSampleButton() does), the table imported, the downloads and
// the sample's fetch caught. fire(id, type, event) calls every listener of that element and type.
async function v410Page({ language, text = V410_TABLE, name = "表一.csv" } = {}) {
  const probe = createScriptContext();
  const proto = Object.getPrototypeOf(probe.context.document.getElementById("loadSample"));
  const original = proto.addEventListener;
  const listeners = new Map();
  proto.addEventListener = function (type, listener) {
    if (!listeners.has(this)) listeners.set(this, []);
    listeners.get(this).push([type, listener]);
  };
  let scope;
  try {
    scope = createExcelContext(language === undefined ? {} : { language });
  } finally {
    proto.addEventListener = original;
  }
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  const downloads = [];
  put(scope.context, "__downloads", downloads);
  scope.evaluate("downloadUtf8TextFile = (content, fileName) => { __downloads.push(fileName); }; downloadBinaryFile = (content, fileName) => { __downloads.push(fileName); }");
  put(scope.context, "fetch", async (url) => ({ ok: true, text: async () => "订单,数量\nA,1\nB,2\n" }));
  // Focus as a page has it: the element focused last is document.activeElement.
  scope.evaluate('["leaveDialogExport", "leaveDialogContinue", "leaveDialogCancel", "loadSample", "fileInput"].forEach((id) => { dom[id === "fileInput" ? "fileInput" : id].focus = function () { document.activeElement = this; }; }); document.activeElement = null');
  put(scope.context, "__file", v410File(name, text));
  await scope.evaluate("parseDataFile(__file)");
  const fire = (id, type, event = {}) => (listeners.get(scope.elements.get(id)) || []).filter(([kind]) => kind === type).map(([, listener]) => listener(event));
  const dialog = () => [!scope.evaluate("isLeaveDialogOpen()"), textOf(scope, "leaveDialogText"), textOf(scope, "leaveDialogMessage")];
  return { ...scope, fire, downloads, dialog, listeners };
}

// A file let go on the home page (it opens there only, anywhere on it): the one handler, as script.js
// registers it on the window. types as a browser gives them while dragging; the files come with the drop.
function v411Drag(page, type, { files = [], types = ["Files"], relatedTarget = null } = {}) {
  const event = { type, relatedTarget, prevented: 0, preventDefault() { event.prevented += 1; }, dataTransfer: { types, files: type === "drop" ? files : [], dropEffect: "copy" } };
  put(page.context, "__pageDrag", event);
  page.evaluate("handlePageFileDrag(__pageDrag)");
  return event;
}
const v411Drop = (page, file) => {
  page.evaluate('if (document.body.classList.contains("has-results")) showUploadPage()');
  return v411Drag(page, "drop", { files: [file] });
};

// ---- The 一起改 panel for placeholders, formula errors and texts not read ----

// 20 orders: 金额 is numeric (16 numbers) with N/A, "n/a " (common), "-" (maybe) and 约300 (not read); 备注 has NULL.
const V41D_TABLE = [
  "订单,金额,城市,备注",
  "A01,10,上海,好", "A02,N/A,北京,NULL", "A03,20,广州,好", "A04,n/a ,上海,好", "A05,-,北京,好", "A06,30,广州,好", "A07,约300,上海,好",
  ...Array.from({ length: 13 }, (_, i) => `A${String(i + 8).padStart(2, "0")},${(i + 4) * 10},${["上海", "北京", "广州"][i % 3]},好`)
].join("\n") + "\n";

// ---- Cells pasted from Excel or WPS, a cell copied ----

const V41H_TABLE = "a,b,c,d\n1,x,10,p\n2,y,20,q\n3,z,30,r\n4,w,40,s\n5,v,50,t\n";
async function v41hPage({ text = V41H_TABLE, language, cell = [1, 1] } = {}) {
  const page = await v410Page({ text, name: "t.csv", language });
  withFakeDataCells(page);
  page.evaluate(`showModule("dataSection"); selectDataCell(${cell[0]}, ${cell[1]})`);
  return page;
}
// Ctrl / ⌘+V as the browser fires it: whether the browser's own paste was stopped.
const v41hPaste = (page, text, more = {}) => {
  let stopped = false;
  page.fire("dataCellInput", "paste", { clipboardData: { getData: (type) => (type === "text/plain" ? text : "<table></table>") }, preventDefault() { stopped = true; }, ...more });
  return stopped;
};

// ---- The three files; in the export panel, without the box under 下载… ----

async function v41iPage(options = {}) {
  const page = await v410Page({ text: V408_TABLE, name: "订单.csv", ...options });
  put(page.context, "__focused", []);
  page.evaluate('["exportOpen", "exportPanel", "exportCleaned"].forEach((id) => { dom[id].focus = function () { document.activeElement = this; __focused.push(id); }; })');
  return page;
}
// A table of one column, and its card's words.
const v423Card = (values, field = "值", type = "") => {
  const scope = commitColumns({ [field]: values });
  if (type) scope.evaluate(`changeFieldType(${JSON.stringify(field)}, ${JSON.stringify(type)})`);
  return { scope, text: statisticsText(scope, field), read: (code) => v403(scope, code) };
};

// ---- 只看有问题的行 ----

const v426Table = (scope) => [...scope.elements.get("dataTable").innerHTML.matchAll(/<tr(?: class="([^"]*)")?><td class="data-line">([^<]*)(?:<span class="data-row-tag(?: data-fixed-tag)?">([^<]*)<\/span>)?<\/td><td data-row="(\d+)"/g)].map(([, , line, tag, index]) => [Number(index), line, tag || ""]);
const v426Rows = (scope) => v426Table(scope).map(([index]) => index);
const v426On = (scope) => scope.evaluate("Boolean(state.dataView)");
async function v426Open(text = null) {
  const scope = text === null ? await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv") : await importCsvFile(text, "t.csv");
  withFakeDataCells(scope);
  v406Heads(scope);
  put(scope.context, "__key", v403Key);
  if (text !== null) scope.evaluate('changeFieldType("a", "numeric")');
  scope.evaluate('showModule("dataSection"); toggleDataView()');
  return scope;
}
// Rows 2, 5, 8 … (index % 3 === 2) of 30 have a number not read, once a is read as numbers (v426Open()).
const V426_TEXT = "a,b\n" + Array.from({ length: 30 }, (_, index) => `${index % 3 === 2 ? "约" + index : index},x${index}`).join("\n");

// ---- The totals still counted, the export panel, 只看有问题的行 and the menu of the types ----

// The sample with file row 6 deleted: the total row 44 is no longer the sum of the rows above.
async function v42rSample(language = "zh") {
  const scope = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  if (language !== "zh") switchLanguage(scope, language);
  return scope;
}
const V42R_DELETE_6 = 'applyTableStep({ kind: "deleteRows", rows: [3] })';

module.exports = {
  APP_SCRIPT_FILES, APP_PAGE_FILES, readAppPages,
  test, assert, path, createScriptContext, XLSX, Papa, fs, crypto, DATA_I18N_ATTRIBUTE, stripI18nAttributes,
  indexHtmlSource, put, buildXlsxBuffer, createExcelContext, importXlsxSheet, openStatistics, statisticsCard,
  statisticsText, statisticsFacts, EXAMPLE_DIRS, listExampleCsvFiles, readExampleCsv, BAD_AMOUNT_ROWS, commitRows,
  qualityFigures, reportPart, reportHints, reportScope, regExpText, assertInOrder, reportOf, STAGE3_FIXTURES, importStage3Fixture, importedSummary,
  importWorkbookFile, STORE_HEADER_NOTE, importCsvFile, idDuplicates, behaviorCsv, placeholderEntries,
  commitColumns, AMOUNT_WITH_NA, YEARS_WITH_DASHES,
  PLACEHOLDER_MAYBE_NOTE_TEXT, UNIT_SECTION_COLUMNS, WEIGHT_CONFLICT_TEXT, SALES_CONVERSION_TEXT, FLOOR_HINT_TEXT,
  ORDER_AMOUNT_CONVERSION_TEXT, STAGE3_IMPORT_FILES, EXAMPLE_CSV_FILES, importEveryQualityFile, problemRowCheck,
  PREVIEW_CITIES, previewCsv, captureDownloads, REPO_ROOT, repoFile, domKeys, knownIssues, buildErrorWorkbook,
  formulaErrors, suspectedTotals, totalsCsv, subtotalsCsv, buildCellSheetBuffer, setFieldType, constantsOf,
  lookAlikesOf, standardizeCheckOf, standardizedCounts, standardizedCellCount, afterStandardize, standardizedCsv,
  standardizeRowsShown, SAMPLE_ORDERS, sampleOrdersLfText, sampleOrdersFigures, clickSampleButton, sampleOrdersFetchedText,
  sampleOrdersSnapshot, sampleOrdersLines, OLD_INTERFACE_WORDS, HAN_SPACE_HAN, findOldInterfaceWords, commitGuardRows,
  sidebarItems, cssRule, OLD_PRODUCT_WORDS, RENAME_REPO_URL, findOldProductWords, typeNotice, sampleWithRowsOut,
  rebuildKeepingTypes, textOf, htmlText, isHidden, taskTableCsv, CONTAINS_NOTE_IDS, containsNotes,
  OLD_STANDARDIZED_NAME, i18nGuard, ENGLISH_BAD, englishScenarioCsv, importCsvInLanguage, elementTexts,
  reportScenario, countXlsxReads, putWorkbookFile, V321_GOOD_ROWS, v321ScenarioRows, v321ScenarioBook,
  v321ImportSheet, seededPick, csvOfRows, NORMAL_TOTAL_TABLES, CHECKUP_FIXTURES, importCheckupFixture, checkupOf,
  sampleOrdersEn, CHECKUP_KIND_ORDER, importEveryCheckupFile, checkupHtml, checkupClick, findingsOf, switchLanguage,
  withoutQuoted, importRepoFile, importNameOf, v341SyntheticTables, v341CrossTables,
  V341_SYNTHETIC_PICK, v341LayerTables, withFakeDataCells, jumpState, openCard, jumpBar, JUMP_FILES, cardHtml,
  clickFinding, COLUMN_FIELDS, wholeColumnRows, commitWholeColumns, columnJump, markedColumn, v400Commit, v400Json,
  V403_TABLE, v403Key, v403Open, v403, v403Steps, v404Change, v405Line, v406Heads, V407_TABLE, v407Open, v407Frame,
  V407_RECHECKED, v408Downloads, v408Sheet, v408Frame, V408_TABLE, V410_TABLE, v410File, v410Wait, v410Page, v411Drag,
  v411Drop, V41D_TABLE, V41H_TABLE, v41hPage, v41hPaste, v41iPage, v423Card, v426Table, v426Rows, v426On, v426Open,
  V426_TEXT, v42rSample, V42R_DELETE_6
};
