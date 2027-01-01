// 选表头：规则（header.js），按选的表头读，选表头的面板，侧栏的“改”和提醒，空格行，编码。
const { test, assert, fs, path, createScriptContext, createExcelContext, XLSX, Papa, indexHtmlSource } = require("./helpers.cjs");

const HEADER_FIXTURES = path.join(__dirname, "fixtures", "header");
const headerFixture = (name) => fs.readFileSync(path.join(HEADER_FIXTURES, name));

// ---- The rules ----

const HEADER_CASES = JSON.parse(headerFixture("header-cases.json").toString("utf8"));
// A date of the fixture is { "date": [year, month, day] }.
const caseRows = (item) => item.rows.map((row) => row.map((value) => (value && value.date ? new Date(Date.UTC(value.date[0], value.date[1] - 1, value.date[2])) : value)));
const caseMerges = (item) => item.merges.map((ref) => XLSX.utils.decode_range(ref));

function headerRules() {
  const scope = createScriptContext();
  const call = (name, ...args) => {
    scope.context.__args = args;
    return scope.evaluate(`${name}(...__args)`);
  };
  const names = (matrix, merges, start, count, unnamed = (position) => `列 ${position}`) => [...call("buildHeaderNames", matrix, merges, start, count, unnamed)];
  const suggest = (matrix, merges = []) => ({ ...call("suggestHeaderRows", matrix, merges) });
  return { scope, call, names, suggest };
}

test("v4.5.0 rules: the 14 tables: the rows offered, the names made of them and the notes under the table", () => {
  assert.equal(HEADER_CASES.length, 14);
  const { call, names, suggest } = headerRules();
  for (const item of HEADER_CASES) {
    const rows = caseRows(item);
    const merges = caseMerges(item);
    const { start, count } = suggest(rows, merges);
    const got = { start, count, names: names(rows, merges, start, count), footerStart: call("findFooterStart", rows, merges, start + count) };
    assert.deepEqual(got, item.expected, item.name);
  }
});

test("v4.5.0 rules: nothing, one row, blank rows, 200 columns", () => {
  const { call, names, suggest } = headerRules();
  assert.deepEqual(suggest([]), { start: 0, count: 1 });
  assert.deepEqual(names([], [], 0, 1), []);
  assert.equal(call("findFooterStart", [], [], 1), 0);
  assert.deepEqual(suggest([["姓名", "部门"]]), { start: 0, count: 1 });
  assert.deepEqual(names([["姓名", "部门"]], [], 0, 1), ["姓名", "部门"]);
  const blank = [["", ""], [null, " "], [undefined, ""]];
  assert.deepEqual(suggest(blank), { start: 0, count: 1 });
  assert.deepEqual(names(blank, [], 0, 1), ["", ""]);
  assert.equal(call("findFooterStart", blank, [], 1), 3);
  const wide = [Array.from({ length: 200 }, (_, index) => `字段${index + 1}`), ...[1, 2, 3].map((row) => Array.from({ length: 200 }, (_, index) => row * index))];
  assert.deepEqual(suggest(wide), { start: 0, count: 1 });
  assert.deepEqual(names(wide, [], 0, 1), wide[0]);
  assert.deepEqual(names(wide, [], 1, 0), Array.from({ length: 200 }, (_, index) => `列 ${index + 1}`));
  // Rows of different lengths, one of them missing.
  assert.deepEqual(names([["a"], undefined, ["1", "2", "3"]], [], 0, 1), ["a", "列 2", "列 3"]);
});

test("v4.5.0 rules: columns named __proto__ and constructor, taken names, and the word for a column without a name", () => {
  const { scope, call, names } = headerRules();
  const rows = [["__proto__", "constructor", "constructor", "", ""], ["1", "2", "3", "4", ""], ["5", "6", "7", "8", ""]];
  assert.deepEqual(names(rows, [], 0, 1, (position) => `Column ${position}`), ["__proto__", "constructor", "constructor (2)", "Column 4", ""]);
  // A made-up name the file has already, and a name that looks like a second one.
  assert.deepEqual(names([["列 2", "", "a", "a (2)", "a"], ["1", "2", "3", "4", "5"]], [], 0, 1), ["列 2", "列 2 (2)", "a", "a (2)", "a (3)"]);
  scope.context.__rows = [["1", "x"], ["2", "y"], ["3", "z"]];
  scope.evaluate('__made = __rows.map(([a, b]) => Object.assign(Object.create(null), { constructor: b }, JSON.parse(`{"__proto__":"${a}"}`)))');
  assert.equal(call("findHeaderDoubt", ["__proto__", "constructor"], scope.evaluate("__made")), null);
});

test("v4.5.0 rules: a merge past the table, or beginning before it, does no harm", () => {
  const { names, suggest } = headerRules();
  const rows = [["地区", "收入", ""], ["", "上年", "本年"], ["北京", 1, 2], ["天津", 3, 4], ["河北", 5, 6]];
  const merges = [{ s: { r: 0, c: 1 }, e: { r: 0, c: 9 } }, { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } }, { s: { r: 40, c: 0 }, e: { r: 50, c: 3 } }, { s: { r: 1, c: 7 }, e: { r: 1, c: 12 } }];
  const { start, count } = suggest(rows, merges);
  assert.deepEqual([start, count], [0, 2]);
  assert.deepEqual(names(rows, merges, start, count), ["地区", "收入 上年", "收入 本年"]);
  assert.deepEqual(names(rows, [{ s: { r: 0, c: -2 }, e: { r: 0, c: 0 } }], 0, 1), ["", "收入", "列 3"].map((name, column) => name || `列 ${column + 1}`));
});

test("v4.5.0 rules: when a header looks wrong; years and small numbers as names do not", () => {
  const { call } = headerRules();
  const doubt = (fields, rows) => {
    const got = call("findHeaderDoubt", fields, rows.map((row) => Object.fromEntries(fields.map((field, index) => [field, row[index]]))));
    return got && { kind: got.kind, names: [...got.names] };
  };
  assert.deepEqual(doubt(["001", "张敏", "8200"], [["002", "李强", "12600"], ["003", "王芳", "7800"]]), { kind: "data", names: ["001", "8200"] });
  assert.deepEqual(doubt(["单位：元", "制表：人事部"], [["姓名", "月薪"], ["张敏", "1"], ["李强", "2"], ["王芳", "3"]]), { kind: "below", names: ["姓名", "月薪"] });
  assert.equal(doubt(["地区", "2005", "2010", "2015年"], [["北京", "10", "12", "14"], ["天津", "7", "8", "9"], ["河北", "9", "10", "11"]]), null);
  assert.equal(doubt(["地区", "1", "2", "12"], [["北京", "10", "12", "14"], ["天津", "7", "8", "9"], ["河北", "9", "10", "11"]]), null);
  assert.equal(doubt(["姓名", "月薪"], [["张敏", "1"], ["李强", "2"], ["王芳", "3"], ["赵磊", "4"]]), null);
});

test("v4.5.0 rules: how to read bytes that are not all valid UTF-8", () => {
  const { call } = headerRules();
  const guess = (bytes) => call("guessCsvEncoding", Uint8Array.from(bytes));
  const utf8 = [...Buffer.from("姓名,部门\n张敏,销售部\n李强,技术部\n".repeat(4), "utf8")];
  assert.equal(guess([...utf8, 0xe7, 0x8e]), "utf-8");
  // 张敏 in GBK; Penélope, São and one é in Windows-1252.
  assert.equal(guess([0xd5, 0xc5, 0xc3, 0xf4]), "gb18030");
  assert.equal(guess([...Buffer.from("Penélope,São Paulo", "latin1")]), "windows-1252");
  assert.equal(guess([0xe9]), "windows-1252");
});

// ---- The file read again with the header rows chosen ----

const tick = () => new Promise((resolve) => setTimeout(resolve, 2));
// Waits until the page says so, not for a fixed time: a file gives the browser a frame before it is read (v4.9.1).
const until = async (scope, expression) => {
  for (let turn = 0; turn < 1000 && !scope.evaluate(expression); turn += 1) await tick();
};
function headerScope(options = {}) {
  const scope = createExcelContext(options);
  scope.context.Papa = Papa;
  scope.context.window.Papa = Papa;
  scope.evaluate('dom.fileEncoding.value = "auto"');
  return scope;
}
async function openFile(scope, name, content) {
  const bytes = Buffer.isBuffer(content) ? content : typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(content);
  scope.context.__file = { name, size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
  await scope.evaluate("parseDataFile(__file)");
  await tick();
}
const readJson = (scope, code) => JSON.parse(scope.evaluate(`JSON.stringify(${code})`));
// The rows chosen by their file rows: from row first, count rows; what is shown under the button, or "".
function chooseHeader(scope, first, count, { dropNotes = true, source = "state.keptSource", name = "state.sourceFileName" } = {}) {
  return scope.evaluate(`(() => {
    const file = readHeaderFile(${source}, ${name}, state.keptExcel);
    try {
      importWithHeaderRows(file, { start: file.rowNumbers.indexOf(${first}), count: ${count}, dropNotes: ${dropNotes} });
      return "";
    } catch (error) {
      return errorText(error);
    }
  })()`);
}
// Everything an analysis holds and hands out; fileRows: false leaves out what says a file row.
function analysisOf(scope, { fileRows = true } = {}) {
  scope.context.__fileRows = fileRows;
  scope.context.FILE_ROW_KEYS = ["line", "lines", "row"];
  return JSON.parse(scope.evaluate(`(() => {
    const skip = ["keptSource", "headerDetection", "headerRows", "importStatus", "sourceFileName", "analysisCompletedAt", "activeImportId", "headerHint"];
    const plain = (value) => value instanceof Map ? [...value].map(([key, item]) => [key, plain(item)]) : value instanceof Set ? [...value] : value;
    return JSON.stringify({
      state: Object.fromEntries(Object.entries(state).filter(([key]) => !skip.includes(key)).map(([key, value]) => [key, plain(value)])),
      numbers: __fileRows ? state.rows.map(getSourceRowNumber) : null,
      dates: state.rows.map((row) => state.sourceDateCells.get(row) || null),
      errors: state.rows.map((row) => state.sourceFormulaErrors.get(row) || null),
      counts: state.checkupSummary.kinds.map((kind) => [kind.kind, kind.count]),
      cleaned: buildCleanedTable()
    }, (key, value) => (!__fileRows && FILE_ROW_KEYS.includes(key) ? undefined : value));
  })()`));
}
const tableOf = (scope) => readJson(scope, "state.rows.map((row) => state.fields.map((field) => row[field]))");
const fileRowsOf = (scope) => readJson(scope, "state.rows.map(getSourceRowNumber)");

function buildSheetFile(sheets, bookType = "xlsx") {
  const workbook = XLSX.utils.book_new();
  sheets.forEach(({ name = "表", rows, merges = [], cells = {}, origin = "A1" }) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows, { cellDates: true, origin });
    sheet["!merges"] = merges.map((ref) => XLSX.utils.decode_range(ref));
    Object.entries(cells).forEach(([address, cell]) => { sheet[address] = { ...sheet[address], ...cell }; });
    if (origin !== "A1") sheet["!ref"] = `${origin}:${sheet["!ref"].split(":")[1]}`;
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  });
  return Buffer.from(XLSX.write(workbook, { type: "array", bookType }));
}

test("v4.5.0 chosen header: choosing the header the import took gives the same analysis, for every example and fixture", async () => {
  const roots = ["examples", "tests/fixtures", "tests/fixtures/checkup", "tests/fixtures/examples", "tests/fixtures/stage3", "tests/fixtures/header"].map((dir) => path.join(__dirname, "..", dir));
  const files = roots.flatMap((dir) => fs.readdirSync(dir).filter((name) => /\.(csv|xlsx)$/i.test(name)).map((name) => path.join(dir, name)));
  assert.ok(files.length >= 27, String(files.length));
  let compared = 0;
  for (const file of files) {
    const scope = headerScope();
    await openFile(scope, path.basename(file), fs.readFileSync(file));
    if (scope.evaluate("Boolean(state.pendingExcel)")) {
      scope.evaluate("dom.excelSheetSelect.value = state.pendingExcel.sheetNames[0]");
      await scope.evaluate("analyzeSelectedExcelSheet()");
      await tick();
    }
    if (!scope.evaluate("state.rows.length")) continue;
    const rows = readJson(scope, "state.headerRows");
    assert.equal(rows.count, 1, file);
    const before = analysisOf(scope);
    const kept = scope.evaluate("state.keptExcel?.sheetNames.length ?? 0");
    assert.equal(chooseHeader(scope, rows.first, 1, { dropNotes: false }), "", file);
    assert.deepEqual(analysisOf(scope), before, file);
    assert.deepEqual(readJson(scope, "state.headerRows"), rows, file);
    assert.equal(scope.evaluate("state.keptExcel?.sheetNames.length ?? 0"), kept, file);
    compared += 1;
  }
  assert.ok(compared >= 26, String(compared));
});

// Each file, the rows chosen, and the same table saved with its names as one header row.
const CHOSEN_CSV = [
  { name: "two header rows under a title, a note at the end", text: "卫生人员数统计,,,\n地区,收入,,人数\n,上年,本年,\n北京,1,2,10\n天津,3,4,20\n河北,5,6,30\n,,,\n注：①按年末数。,,,\n", first: 2, count: 2, names: "地区,收入 上年,收入 本年,人数", data: "北京,1,2,10\n天津,3,4,20\n河北,5,6,30\n", rows: [4, 5, 6] },
  { name: "semicolons and a comma in a name", text: "a;b\n\"x,y\";z;w\n1;2;3\n4;5;6\n", first: 2, count: 1, names: "\"x,y\";z;w", data: "1;2;3\n4;5;6\n", rows: [3, 4] },
  { name: "tabs", text: "标题\n姓名\t部门\t部门\n张敏\t销售\tA\n李强\t技术\tB\n", first: 2, count: 1, names: "姓名\t部门\t部门 (2)", data: "张敏\t销售\tA\n李强\t技术\tB\n", rows: [3, 4] },
  { name: "line breaks inside cells", text: "\"备注\n两行\",x\n\"名\n称\",\"金额\"\n\"甲\n一\",1\n乙,2\n\"丙\n二\n三\",3\n丁,4\n", first: 3, count: 1, names: "名 称,金额", data: "\"甲\n一\",1\n乙,2\n\"丙\n二\n三\",3\n丁,4\n", rows: [5, 7, 8, 11] },
  { name: "blank lines first, Windows line ends", text: "\r\n\r\n标题,,\r\n,甲,乙\r\n\r\n北京,1,2\r\n\r\n天津,3,4\r\n", first: 4, count: 1, names: "列 1,甲,乙", data: "北京,1,2\r\n\r\n天津,3,4\r\n", rows: [6, 8] },
  { name: "no header", text: "001,张敏,8200\n002,李强,12600\n003,王芳,7800\n", first: 1, count: 0, names: "列 1,列 2,列 3", data: "001,张敏,8200\n002,李强,12600\n003,王芳,7800\n", rows: [1, 2, 3] },
  { name: "a quote in a name, a column without a name or data", text: "x\n\"5\"\" 屏\",,数量\n甲,,1\n乙,,2\n", first: 2, count: 1, names: "\"5\"\" 屏\",,数量", data: "甲,,1\n乙,,2\n", rows: [3, 4] }
];

test("v4.5.0 chosen header: a CSV reads as the same table saved with one header row; the rows are those of the file", async () => {
  for (const item of CHOSEN_CSV) {
    const newline = item.text.includes("\r\n") ? "\r\n" : "\n";
    const scope = headerScope();
    const delimiter = item.name === "tabs" ? "\t" : item.name.startsWith("semicolons") ? ";" : ",";
    scope.context.__source = { text: item.text, meta: { delimiter, newline, delimiterError: null } };
    assert.equal(chooseHeader(scope, item.first, item.count, { source: "__source", name: '"a.csv"' }), "", item.name);
    const fresh = headerScope();
    await openFile(fresh, "a.csv", `${item.names}${newline}${item.data}`);
    assert.ok(fresh.evaluate("state.rows.length") > 1, item.name);
    assert.deepEqual(analysisOf(scope, { fileRows: false }), analysisOf(fresh, { fileRows: false }), item.name);
    assert.deepEqual(fileRowsOf(scope), item.rows, item.name);
    assert.equal(scope.evaluate("state.keptSource === __source"), true, item.name);
  }
});

test("v4.5.0 chosen header: the text is split the way it was split first, whatever the names and the data hold", () => {
  const scope = headerScope();
  scope.context.__source = { text: "标题\na,1;b,2;\"c;3\"\n1,5;2,5;3,5\n4,5;5,5;6,5\n", meta: { delimiter: ";", newline: "\n", delimiterError: null } };
  assert.equal(chooseHeader(scope, 2, 1, { source: "__source", name: '"a.csv"' }), "");
  assert.deepEqual(readJson(scope, "state.fields"), ["a,1", "b,2", "c;3"]);
  assert.deepEqual(tableOf(scope), [["1,5", "2,5", "3,5"], ["4,5", "5,5", "6,5"]]);
  scope.context.__source = { text: "a,1;b,2\n1,5;2,5\n4,5;5,5\n", meta: { delimiter: ";", newline: "\n", delimiterError: null } };
  assert.equal(chooseHeader(scope, 1, 1, { source: "__source", name: '"a.csv"' }), "");
  assert.deepEqual(readJson(scope, "state.fields"), ["a,1", "b,2"]);
});

test("v4.5.0 chosen header: state.headerRows names the file rows; a line break inside the header adds last", async () => {
  const scope = headerScope();
  await openFile(scope, "a.csv", "\n标题\n甲,乙\n1,2\n3,4\n");
  assert.deepEqual(readJson(scope, "state.headerRows"), { first: 3, count: 1 });
  scope.context.__source = { text: "t\n\"a\nb\",x\nc,y\n1,2\n3,4\n", meta: { delimiter: ",", newline: "\n", delimiterError: null } };
  assert.equal(chooseHeader(scope, 2, 2, { source: "__source" }), "");
  assert.deepEqual(readJson(scope, "state.headerRows"), { first: 2, count: 2, last: 4 });
  assert.deepEqual(readJson(scope, "state.fields"), ["a b c", "x y"]);
  assert.equal(scope.evaluate("formatHeaderDetectionNote(state.headerDetection)"), "表头是你选的第 2–4 行，上面跳过 1 行：「t」。");
  assert.equal(chooseHeader(scope, 5, 0), "");
  assert.deepEqual(readJson(scope, "state.headerRows"), { first: 5, count: 0 });
});

// ---- Rows shorter than the header (the user's answer of 2026-12-25) ----

const shortRowsOf = (scope) => readJson(scope, "state.parseWarnings.map(({ row, code, params }) => [row, code, params.cellCount, params.headerCount])");
const twoHundredRows = (line) => Array.from({ length: 200 }, (_, index) => line(index)).join("\n");

test("v4.5.0 chosen header: one row of 200 with a cell more is no reading question for the others", async () => {
  const scope = headerScope();
  scope.context.__source = { text: `甲,乙,丙\n${twoHundredRows((index) => (index === 100 ? "a,1,2,多" : `b,${index},3`))}\n`, meta: { delimiter: ",", newline: "\n", delimiterError: null } };
  assert.equal(chooseHeader(scope, 1, 1, { source: "__source", name: '"a.csv"' }), "");
  assert.deepEqual(readJson(scope, "state.fields"), ["甲", "乙", "丙", "列 4"]);
  assert.deepEqual(shortRowsOf(scope), []);
});

test("v4.5.0 chosen header: without a header, the row length most rows have decides; as frequent, the longer one", async () => {
  const scope = headerScope();
  scope.context.__source = { text: `${twoHundredRows((index) => (index === 100 ? "a,1,2,多" : index === 150 ? "b,1" : `b,${index},3`))}\n`, meta: { delimiter: ",", newline: "\n", delimiterError: null } };
  assert.equal(chooseHeader(scope, 1, 0, { source: "__source", name: '"a.csv"' }), "");
  assert.deepEqual(shortRowsOf(scope), [[151, "TooFewFields", 2, 3]]);
  scope.context.__source = { text: "a,1\nb,2\nc,3,x\nd,4,y\n", meta: { delimiter: ",", newline: "\n", delimiterError: null } };
  assert.equal(chooseHeader(scope, 1, 0, { source: "__source", name: '"a.csv"' }), "");
  assert.deepEqual(shortRowsOf(scope), [[1, "TooFewFields", 2, 3], [2, "TooFewFields", 2, 3]]);
});

test("v4.5.0 chosen header: longer rows and short ones in one file: only the short ones are told, with the header's own width", async () => {
  const scope = headerScope();
  // The two header rows have 3 and 4 cells: 4 is the width.
  scope.context.__source = { text: "标题\n地区,收入,\n,上年,本年,备注\n北京,1,2,a\n天津,3,4,b,多,多\n河北,5\n山西,6,7,c\n辽宁,8,9\n", meta: { delimiter: ",", newline: "\n", delimiterError: null } };
  assert.equal(chooseHeader(scope, 2, 2, { source: "__source", name: '"a.csv"' }), "");
  assert.deepEqual(shortRowsOf(scope), [[6, "TooFewFields", 2, 4], [8, "TooFewFields", 3, 4]]);
  assert.equal(scope.evaluate("formatParseWarning(state.parseWarnings[0])"), "第 6 行只有 2 列（表头有 4 列），缺少的单元格当作空的。");
});

// ---- Excel ----

const MONTHS = [new Date(Date.UTC(2026, 0, 5)), new Date(Date.UTC(2026, 1, 6)), new Date(Date.UTC(2026, 2, 7)), new Date(Date.UTC(2026, 3, 8))];
// The merge C2:D2 alone names the fourth column; most cells of 利润率 are percents, its first one is not.
const YEARBOOK_ROWS = [
  ["门店经营情况", "", "", "", "", ""],
  ["门店", "日期", "收入", "", "增长率", "利润率"],
  ["", "", "上年", "", "", ""],
  ["北京", MONTHS[0], 100, 110, 0.1, 0.2],
  ["天津", MONTHS[1], 200, 230, 0.15, 0.3],
  ["", "", "", "", "", ""],
  ["河北", MONTHS[2], 300, 360, 0.2, 0.4],
  ["山西", MONTHS[3], 400, 500, 0.25, 0.5],
  ["注：①收入按不变价计算。", "", "", "", "", ""],
  ["", "", "", "", "", ""],
  ["资料来源：财务部", "", "", "", "", ""]
];
const shiftRow = (address, rows, columns = 0) => {
  const cell = XLSX.utils.decode_cell(address);
  return XLSX.utils.encode_cell({ r: cell.r + rows, c: cell.c + columns });
};
function yearbookSheet(origin = "A1") {
  const from = XLSX.utils.decode_cell(origin);
  const move = (ref) => ref.split(":").map((address) => shiftRow(address, from.r, from.c)).join(":");
  const cells = { D7: { t: "e", v: 7, w: "#DIV/0!" } };
  ["E4", "E5", "E7", "E8", "F5", "F7", "F8"].forEach((address) => { cells[address] = { z: "0.0%" }; });
  return {
    name: "收入",
    rows: YEARBOOK_ROWS,
    origin,
    merges: ["A1:F1", "A2:A3", "B2:B3", "C2:D2", "E2:E3", "F2:F3", "A9:F9"].map(move),
    cells: Object.fromEntries(Object.entries(cells).map(([address, cell]) => [move(address), cell]))
  };
}

test("v4.5.0 chosen header: an Excel sheet keeps its dates, formula errors, percents and rows below two header rows", async () => {
  for (const origin of ["A1", "C5"]) {
    const down = XLSX.utils.decode_cell(origin).r;
    const scope = headerScope();
    scope.context.__source = { bytes: buildSheetFile([yearbookSheet(origin)]), sheetName: "收入" };
    const names = ["门店", "日期", "收入 上年", "收入", "增长率", "利润率"];
    assert.equal(chooseHeader(scope, 2 + down, 2, { source: "__source", name: '"a.xlsx"' }), "");
    assert.deepEqual(readJson(scope, "state.fields"), names);
    assert.deepEqual(tableOf(scope), [
      ["北京", "2026-01-05", "100", "110", "0.1", "0.2"], ["天津", "2026-02-06", "200", "230", "0.15", "0.3"],
      ["河北", "2026-03-07", "300", "", "0.2", "0.4"], ["山西", "2026-04-08", "400", "500", "0.25", "0.5"]
    ]);
    assert.deepEqual(fileRowsOf(scope), [4, 5, 7, 8].map((row) => row + down));
    assert.deepEqual(readJson(scope, "state.rows.map((row) => state.sourceFormulaErrors.get(row) || null)"), [null, null, { "收入": "#DIV/0!" }, null]);
    assert.deepEqual(readJson(scope, "state.rows.map((row) => Object.keys(state.sourceDateCells.get(row) || {}))"), [["日期"], ["日期"], ["日期"], ["日期"]]);
    assert.deepEqual(readJson(scope, "Object.entries(state.numberFormatHints)"), [["增长率", "percent"], ["利润率", "percent"]]);
    assert.deepEqual(readJson(scope, "state.headerRows"), { first: 2 + down, count: 2 });
    assert.equal(scope.evaluate("formatHeaderDetectionNote(state.headerDetection)"), `表头是你选的第 ${2 + down}–${3 + down} 行，上面跳过 ${1 + down} 行：「门店经营情况」。最后 2 行是说明，没有读进来：「注：①收入按不变价计算。」等。`);
    // The same table saved with one header row.
    const plain = yearbookSheet();
    const fresh = headerScope();
    await openFile(fresh, "a.xlsx", buildSheetFile([{ name: "收入", rows: [names, ...YEARBOOK_ROWS.slice(3, 8)], cells: Object.fromEntries(Object.entries(plain.cells).map(([address, cell]) => [shiftRow(address, -2), cell])) }]));
    assert.deepEqual(analysisOf(scope, { fileRows: false }), analysisOf(fresh, { fileRows: false }));
    // With the notes read in, they are rows again.
    assert.equal(chooseHeader(scope, 2 + down, 2, { dropNotes: false }), "");
    assert.deepEqual(fileRowsOf(scope), [4, 5, 7, 8, 9, 11].map((row) => row + down));
    assert.equal(scope.evaluate("state.headerDetection.notes"), null);
  }
});

test("v4.5.0 chosen header: one sheet of a workbook, read again; the other sheets can still be opened", async () => {
  const scope = headerScope();
  await openFile(scope, "两张表.xlsx", buildSheetFile([{ name: "甲", rows: [["名", "额"], ["小计", "数"], ["a", 1], ["b", 2]] }, { name: "乙", rows: [["x", "y"], [1, 2], [3, 4]] }]));
  scope.evaluate('dom.excelSheetSelect.value = "甲"');
  await scope.evaluate("analyzeSelectedExcelSheet()");
  await tick();
  assert.equal(scope.evaluate("state.keptSource.bytes === state.keptExcel.bytes"), true);
  assert.equal(chooseHeader(scope, 1, 2), "");
  assert.deepEqual(readJson(scope, "[state.fields, state.sourceSheetName, state.keptExcel.sheetNames]"), [["名 小计", "额 数"], "甲", ["甲", "乙"]]);
  assert.equal(scope.evaluate("state.keptSource.bytes === state.keptExcel.bytes"), true);
  await scope.evaluate('switchExcelSheet("乙", "sidebar")');
  await tick();
  assert.deepEqual(readJson(scope, "[state.fields, state.sourceSheetName, state.headerRows, state.keptSource.sheetName]"), [["x", "y"], "乙", { first: 1, count: 1 }, "乙"]);
});

// ---- Errors, and what is kept ----

test("v4.5.0 chosen header: rows that cannot be read leave the analysis, the changes and the file as they were", async () => {
  const everything = (scope) => [
    scope.evaluate('JSON.stringify(state, (key, value) => (value instanceof Map ? [...value] : value instanceof Set ? [...value] : value))'),
    JSON.stringify([...scope.elements].map(([id, element]) => [id, element.innerHTML, element.textContent, element.className, element.value]))
  ];
  const csv = headerScope();
  await openFile(csv, "a.csv", "甲,乙\n1,2\n3,4\n5,6\n");
  const excel = headerScope();
  await openFile(excel, "a.xlsx", buildSheetFile([{ rows: [["甲", "乙"], [1, 2], [3, 4], [5, 6]] }]));
  for (const [scope, message] of [[csv, "CSV 中没有可分析的数据。请确认文件包含表头和至少一行数据。"], [excel, "工作表「表」只有表头，没有可分析的数据行。"]]) {
    scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "甲", value: "9" }] })');
    const [before, page] = everything(scope);
    const importId = scope.evaluate("state.activeImportId");
    assert.equal(chooseHeader(scope, 4, 1), message);
    assert.deepEqual(everything(scope), [before, page]);
    assert.equal(scope.evaluate("state.activeImportId"), importId);
    assert.equal(scope.evaluate("state.editPosition"), 1);
  }
});

test("v4.5.0 chosen header: the file kept is the one under analysis, with the encoding it was read with", async () => {
  const scope = headerScope();
  const gbk = Buffer.from([0xd0, 0xd5, 0xc3, 0xfb, 0x2c, 0x78, 0x0a, 0xd5, 0xc5, 0xc3, 0xf4, 0x2c, 0x31, 0x0a, 0xd5, 0xc5, 0xc3, 0xf4, 0x2c, 0x32, 0x0a]);
  await openFile(scope, "gbk.csv", gbk);
  assert.deepEqual(readJson(scope, "[state.keptSource.encoding, state.keptSource.bytes.byteLength, state.fields]"), ["gb18030", gbk.length, ["姓名", "x"]]);
  assert.equal(chooseHeader(scope, 1, 0), "");
  assert.deepEqual(tableOf(scope), [["姓名", "x"], ["张敏", "1"], ["张敏", "2"]]);
  await openFile(scope, "bad.csv", "a,a\n1,2\n");
  assert.equal(scope.evaluate("state.keptSource"), null);
  assert.equal(scope.evaluate("state.headerRows"), null);
});

test("v4.5.0 chosen header: the note and the report say what was chosen, in both languages; the automatic note is unchanged", async () => {
  const text = "卫生人员数统计,,\n地区,收入,\n,上年,本年\n北京,1,2\n天津,3,4\n河北,5,6\n注：按年末数。,,\n";
  const note = (scope) => scope.evaluate("formatHeaderDetectionNote(state.headerDetection)");
  const zh = headerScope();
  zh.context.__source = { text, meta: { delimiter: ",", newline: "\n", delimiterError: null } };
  assert.equal(chooseHeader(zh, 2, 2, { source: "__source", name: '"a.csv"' }), "");
  const sentence = "表头是你选的第 2–3 行，上面跳过 1 行：「卫生人员数统计」。最后 1 行是说明，没有读进来：「注：按年末数。」。";
  assert.equal(note(zh), sentence);
  assert.ok(zh.evaluate("dom.statusPanel.textContent").endsWith(sentence));
  assert.ok(zh.evaluate("buildHtmlReport(buildReportData())").includes(`<dt>表头位置</dt><dd>${sentence}</dd>`));
  assert.equal(chooseHeader(zh, 4, 0, { dropNotes: false }), "");
  assert.equal(note(zh), "你选了没有表头，列名先叫“列 1”“列 2”。上面跳过 3 行：「卫生人员数统计」「地区 收入」等。");
  // The names stay in the language they were made in.
  zh.evaluate("switchInterfaceLanguage()");
  assert.deepEqual(readJson(zh, "state.fields"), ["列 1", "列 2", "列 3"]);
  assert.equal(note(zh), "You chose no header, so the columns are named “列 1”, “列 2”. 3 rows above the data were skipped: “卫生人员数统计”, “地区 收入” and more.");
  const en = headerScope({ language: "en" });
  en.context.__source = zh.context.__source;
  assert.equal(chooseHeader(en, 2, 2, { source: "__source", name: '"a.csv"' }), "");
  assert.equal(note(en), "You chose rows 2–3 as the header; 1 row above it was skipped: “卫生人员数统计”. The last row is a note and was not read: “注：按年末数。”.");
  assert.ok(en.evaluate("buildHtmlReport(buildReportData())").includes(note(en)));
  await openFile(en, "b.csv", "1,2\n3,4\n5,6\n");
  assert.equal(chooseHeader(en, 1, 0), "");
  assert.equal(note(en), "You chose no header, so the columns are named “Column 1”, “Column 2”.");
  assert.equal(chooseHeader(en, 1, 1), "");
  assert.equal(note(en), "You chose row 1 as the header.");
  await openFile(en, "c.csv", "标题\n甲,乙\n1,2\n3,4\n");
  assert.equal(note(en), "The header is on row 2; 1 row above it was skipped: “标题”.");
});

// ---- The panel ----

const classOf = (scope, id) => scope.evaluate(`dom.${id}.className`);
const textIn = (scope, id) => scope.evaluate(`dom.${id}.textContent`);
const isShown = (scope, id) => !scope.evaluate(`dom.${id}.classList.contains("hidden")`);
// [panel shown, the upload page's parts put away, an error shown].
const pageOf = (scope) => [isShown(scope, "headerPicker"), scope.evaluate('document.body.classList.contains("choosing-header")'), !/\bhidden\b/.test(classOf(scope, "statusPanel"))];
const ASKED = [true, true, false];
const choiceOf = (scope) => readJson(scope, "[state.pendingHeader.start, state.pendingHeader.count, state.pendingHeader.dropNotes]");
// A click on something inside the element that carries the data attribute.
const clickRow = (scope, index) => scope.evaluate(`handleHeaderPickerRowClick({ target: { closest: () => ({ dataset: { headerRow: "${index}" } }) } })`);
const clickCount = (scope, count) => scope.evaluate(`handleHeaderPickerCountClick({ target: { closest: () => ({ dataset: { headerCount: "${count}" } }) } })`);
async function pressUse(scope) {
  const done = scope.evaluate("useHeaderChoice(headerPickerExits)");
  await tick();
  return done;
}
const pressBack = (scope) => scope.evaluate("leaveHeaderPicker(headerPickerExits)");
// The cells of a table's html, row by row, with the class of the row.
const rowsShown = (html) => [...html.matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/g)].map(([, attributes, cells]) => ({
  mark: /is-header/.test(attributes) ? "header" : /is-above/.test(attributes) ? "above" : "",
  cells: [...cells.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) => cell.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/^\||\|$/g, ""))
}));

const SIX_ERRORS = [
  ["a.csv", "姓名,,城市\n甲,1,北京\n乙,2,上海\n丙,3,天津\n", "第 2 列没有名字。", "Column 2 has no name."],
  ["a.csv", "姓名,金额,金额\n甲,1,2\n乙,2,3\n丙,3,4\n", "不止一列叫「金额」。", "More than one column is named “金额”."],
  ["a.csv", "姓名,金额\n甲,1\n乙,2,3\n丙,3\n", "第 3 行比表头多出几格。", "Row 3 has more cells than the header."],
  ["a.xlsx", [["姓名", "", "城市"], ["甲", 1, "北京"], ["乙", 2, "上海"], ["丙", 3, "天津"]], "第 2 列没有名字。", "Column 2 has no name."],
  ["a.xlsx", [["姓名", "金额", "金额"], ["甲", 1, 2], ["乙", 2, 3], ["丙", 3, 4]], "不止一列叫「金额」。", "More than one column is named “金额”."],
  ["a.xlsx", [["姓名", 2024, "城市"], ["甲", 1, "北京"], ["乙", 2, "上海"], ["丙", 3, "天津"]], "第 2 列的名字不是文字。", "The name of column 2 is not text."]
];

test("v4.5.0 panel: each of the six header errors opens it, in the place of the upload page and the error; the language changes the words only", async () => {
  for (const [name, content, zh, en] of SIX_ERRORS) {
    const scope = headerScope();
    await openFile(scope, name, typeof content === "string" ? content : buildSheetFile([{ rows: content }]));
    assert.deepEqual(pageOf(scope), ASKED, zh);
    assert.equal(textIn(scope, "headerPickerWhy"), `${zh}已经先选了第 1 行，不对就改。`);
    assert.deepEqual([textIn(scope, "headerPickerUse"), textIn(scope, "headerPickerBack")], ["用第 1 行作表头", "换一个文件"]);
    assert.equal(isShown(scope, "headerPickerLoss"), false);
    assert.equal(scope.evaluate("state.rows.length"), 0);
    // Another choice, the language, back: the choice stays.
    clickRow(scope, 1);
    clickCount(scope, 2);
    scope.evaluate("switchInterfaceLanguage()");
    assert.deepEqual(choiceOf(scope), [1, 2, true]);
    assert.equal(textIn(scope, "headerPickerWhy"), `${en} Row 1 is selected for you; change it if it is wrong.`);
    assert.deepEqual([textIn(scope, "headerPickerUse"), textIn(scope, "headerPickerBack")], ["Use rows 2–3 as the header", "Change file"]);
    assert.deepEqual([...scope.evaluate("dom.headerPickerCounts.innerHTML").matchAll(/>([^<]+)<\/button>/g)].map((match) => match[1]), ["1 row", "2 rows", "3 rows", "4 rows", "No header"]);
    scope.evaluate("switchInterfaceLanguage()");
    assert.deepEqual(choiceOf(scope), [1, 2, true]);
    assert.equal(textIn(scope, "headerPickerUse"), "用第 2–3 行作表头");
  }
});

test("v4.5.0 panel: when the rows under a title fail too, the reason is the first one's", async () => {
  const scope = headerScope();
  const line = (index, last) => `S${index},学生${index},80,90,${last}`;
  await openFile(scope, "a.csv", ["期中成绩", "学号,姓名,语文,数学,", ...Array.from({ length: 250 }, (_, index) => line(index + 1, "")), line(251, "补录"), line(252, "")].join("\n"));
  assert.deepEqual([pageOf(scope), textIn(scope, "headerPickerWhy")], [ASKED, "第 2 行比表头多出几格。已经先选了第 2 行，不对就改。"]);
});

test("v4.5.0 panel: other errors stay errors, a web page without a table among them", async () => {
  const wide = Array.from({ length: 201 }, (_, index) => (index ? `c${index}` : "")).join(",");
  const cases = [
    ["a.csv", "", "CSV 中没有可分析的数据。请确认文件包含表头和至少一行数据。"],
    ["a.csv", "甲,乙\n", "CSV 中没有可分析的数据。请确认文件包含表头和至少一行数据。"],
    ["a.csv", "甲,乙\n1,2\n\"3,4\n5,6\n", "CSV 第 3 行开始的引号没有闭合，之后的内容无法正确分列。请检查该行的引号后重试。"],
    // A header that fails, in a file nothing here can open.
    ["a.csv", "甲,乙\n1,2,3\n\"3,4\n5,6\n", "CSV 第 3 行开始的引号没有闭合，之后的内容无法正确分列。请检查该行的引号后重试。"],
    ["a.csv", "甲,甲\n1,2\n\"3,4\n5,6\n", "CSV 第 3 行开始的引号没有闭合，之后的内容无法正确分列。请检查该行的引号后重试。"],
    ["a.csv", `甲,乙\n1,2\n${Array(201).fill(1).join(",")}\n`, "CSV 超过 200 列限制，请减少字段后重试。"],
    ["a.csv", `${wide}\n${Array(201).fill(1).join(",")}\n`, "CSV 超过 200 列限制，请减少字段后重试。"],
    ["a.csv", `甲,甲\n${"1,2\n".repeat(100001)}`, "CSV 超过 100,000 行数据限制，请拆分文件后重试。"],
    ["a.xlsx", buildSheetFile([{ rows: [["甲", "乙"]] }]), "工作表「表」只有表头，没有可分析的数据行。"],
    ["a.xlsx", Buffer.from("not a workbook"), "Excel 文件格式与扩展名不匹配或文件已损坏。请重新导出为有效的 XLSX 或 XLS 文件后再上传。"],
    // A web page with a table is read (v4.7.0, web-page.test.cjs); one without is not.
    ["a.xls", "<html><body><p>收入</p></body></html>", "这份 .xls 其实是一张网页，里面没有表格，没有能检查的数据。本来应该有表的话，多半是下载时出了错，请回原来的网站重新导出。"]
  ];
  for (const [name, content, message] of cases) {
    const scope = headerScope();
    await openFile(scope, name, content);
    assert.deepEqual(pageOf(scope), [false, false, true], message);
    assert.equal(textIn(scope, "statusPanel"), message);
    assert.equal(scope.evaluate("state.pendingHeader"), null);
  }
});

test("v4.5.0 panel: the rows of the file, the header rows marked, and the table as it will be read, for every choice", async () => {
  const scope = headerScope();
  await openFile(scope, "卫生.xlsx", buildSheetFile([{ rows: [["卫生人员数统计"], ["地区", "收入", "", "备注"], ["", "上年", "本年"], ["北京", 1, 2], ["天津", 3, 4], ["河北", 5, 6], ["山西", 7, 8], ["注：按年末数。"]], merges: ["A1:D1", "A2:A3", "B2:C2", "D2:D3"] }]));
  assert.equal(textIn(scope, "headerPickerWhy"), "第 2 列没有名字。已经先选了第 2–3 行，不对就改。");
  const first = rowsShown(scope.evaluate("dom.headerPickerRows.innerHTML"));
  assert.deepEqual(first.map((row) => row.mark), ["above", "header", "header", "", "", "", "", ""]);
  // The title alone over the whole width; the first header row says so.
  assert.deepEqual(first[0].cells, ["1", "卫生人员数统计"]);
  assert.deepEqual(first[1].cells, ["2|表头", "地区", "收入", "", "备注"]);
  assert.deepEqual(first[2].cells, ["3", "", "上年", "本年", ""]);
  assert.match(scope.evaluate("dom.headerPickerRows.innerHTML"), /<td class="is-wide" colspan="4">卫生人员数统计<\/td>/);
  assert.equal(scope.evaluate("dom.headerPickerRows.innerHTML").match(/<button type="button" aria-pressed="true" aria-label="第 \d 行">/g).length, 2);
  const preview = () => rowsShown(scope.evaluate("dom.headerPickerPreview.innerHTML")).map((row) => row.cells);
  assert.deepEqual(preview(), [["行", "地区", "收入 上年", "收入 本年", "备注"], ["4", "北京", "1", "2", ""], ["5", "天津", "3", "4", ""], ["6", "河北", "5", "6", ""]]);
  assert.deepEqual([isShown(scope, "headerPickerNotesLine"), textIn(scope, "headerPickerNotesText"), isShown(scope, "headerPickerNames")], [true, "最后 1 行是说明，不读进来：第 8 行「注：按年末数。」", false]);
  // Row 3 alone: two columns without a name.
  clickRow(scope, 2);
  clickCount(scope, 1);
  assert.deepEqual(preview()[0], ["行", "列 1", "上年", "本年"]);
  assert.match(scope.evaluate("dom.headerPickerPreview.innerHTML"), /<th scope="col" class="is-unnamed" title="列 1">/);
  assert.equal(textIn(scope, "headerPickerNames"), "没有名字的列先叫“列 1”这样的名字。");
  assert.equal(textIn(scope, "headerPickerUse"), "用第 3 行作表头");
  // No header, the data from row 5 on.
  clickCount(scope, 0);
  assert.equal(textIn(scope, "headerPickerHow"), "点一行，数据从它开始。");
  clickRow(scope, 4);
  assert.deepEqual(choiceOf(scope), [4, 0, true]);
  assert.deepEqual(preview(), [["行", "列 1", "列 2", "列 3"], ["5", "天津", "3", "4"], ["6", "河北", "5", "6"], ["7", "山西", "7", "8"]]);
  assert.equal(textIn(scope, "headerPickerUse"), "没有表头，直接打开");
  // Few rows left: the numbers that do not fit are off, and a row further down takes what is there.
  clickCount(scope, 4);
  clickRow(scope, 5);
  assert.deepEqual(choiceOf(scope), [5, 3, true]);
  assert.deepEqual([...scope.evaluate("dom.headerPickerCounts.innerHTML").matchAll(/data-header-count="(\d)" aria-pressed="(\w+)"( disabled)?/g)].map(([, count, pressed, off]) => [count, pressed, Boolean(off)]), [["1", "false", false], ["2", "false", false], ["3", "true", false], ["4", "false", true], ["0", "false", false]]);
});

test("v4.5.0 panel: names that repeat, notes of several rows and long ones, more than 30 columns, and more rows up to 50", async () => {
  const repeated = headerScope();
  const note = `注：${"长".repeat(40)}`;
  await openFile(repeated, "a.csv", `金额,金额,第二 (2)\n1,2,3\n4,5,6\n7,8,9\n${note},,\n资料来源：年鉴,,\n`);
  assert.equal(textIn(repeated, "headerPickerNames"), "同名的列后面加了 (2)。");
  assert.equal(textIn(repeated, "headerPickerNotesText"), `最后 2 行是说明，不读进来：第 5 行「注：${"长".repeat(28)}……」等`);
  repeated.evaluate("switchInterfaceLanguage()");
  assert.equal(textIn(repeated, "headerPickerNames"), "Columns with the same name have (2) added.");
  assert.equal(textIn(repeated, "headerPickerNotesText"), `The last 2 rows are notes; leave them out: row 5 “注：${"长".repeat(28)}……” and more`);
  repeated.evaluate("switchInterfaceLanguage(); changeHeaderChoice({ dropNotes: false })");
  await pressUse(repeated);
  assert.equal(repeated.evaluate("state.rows.length"), 5);

  // A name of the file's own that ends with (2) is not one that was added.
  const own = headerScope();
  await openFile(own, "a.csv", "金额,金额 (2),\n1,2,3\n4,5,6\n7,8,9\n");
  assert.equal(textIn(own, "headerPickerNames"), "没有名字的列先叫“列 1”这样的名字。");

  const wide = headerScope();
  const names = Array.from({ length: 42 }, (_, index) => (index === 1 ? "" : `c${index}`));
  await openFile(wide, "a.csv", [names, ...Array.from({ length: 70 }, (_, row) => names.map((_, column) => row * 100 + column))].map((row) => row.join(",")).join("\n"));
  const rowCount = () => rowsShown(wide.evaluate("dom.headerPickerRows.innerHTML")).length;
  assert.deepEqual([rowCount(), rowsShown(wide.evaluate("dom.headerPickerRows.innerHTML"))[1].cells.length, textIn(wide, "headerPickerColumns")], [10, 31, "还有 12 列没有列出来。"]);
  const listed = [];
  while (isShown(wide, "headerPickerMore")) {
    wide.evaluate("showMoreHeaderPickerRows()");
    listed.push(rowCount());
  }
  assert.deepEqual(listed, [25, 40, 50]);
});

test("v4.5.0 panel: a header under many blank rows is among the rows listed", async () => {
  const scope = headerScope();
  await openFile(scope, "a.csv", `${"\n".repeat(80)}金额,金额\n1,2\n3,4\n5,6\n`);
  const rows = rowsShown(scope.evaluate("dom.headerPickerRows.innerHTML"));
  assert.deepEqual(rows.map((row) => row.cells[0]), ["78", "79", "80", "81|表头", "82", "83", "84"]);
  assert.deepEqual(rows.filter((row) => row.mark === "header").map((row) => row.cells), [["81|表头", "金额", "金额"]]);
  assert.equal(textIn(scope, "headerPickerUse"), "用第 81 行作表头");
  await pressUse(scope);
  assert.deepEqual([readJson(scope, "state.fields"), fileRowsOf(scope)], [["金额", "金额 (2)"], [82, 83, 84]]);
});

test("v4.5.0 panel: what the file holds is text, never HTML", async () => {
  const evil = "<img src=x onerror=\"alert('1')\">&";
  const quoted = `"${evil.replace(/"/g, '""')}"`;
  for (const [name, content] of [["a.csv", `${quoted},${quoted},\n1,${quoted},3\n4,5,6\n7,8,9\n${quoted.replace('"<', '"注：<')},,\n`], ["a.xlsx", buildSheetFile([{ rows: [[evil, evil, ""], [1, evil, 3], [4, 5, 6], [7, 8, 9], [`注：${evil}`]] }])]]) {
    const scope = headerScope();
    await openFile(scope, name, content);
    clickRow(scope, 0);
    clickCount(scope, 1);
    const escaped = "&lt;img src=x onerror=&quot;alert(&#039;1&#039;)&quot;&gt;&amp;";
    for (const id of ["headerPickerRows", "headerPickerPreview"]) {
      const html = scope.evaluate(`dom.${id}.innerHTML`);
      assert.doesNotMatch(html, /<img/i, id);
      assert.ok(html.includes(`title="${escaped}">${escaped}<`), `${name} ${id}`);
    }
    // Sentences are written as text.
    assert.ok(textIn(scope, "headerPickerNotesText").includes("<img src=x"));
    assert.equal(scope.evaluate("dom.headerPickerNotesText.innerHTML").includes("<img"), false);
    await pressUse(scope);
    assert.deepEqual(readJson(scope, "state.fields"), [evil, `${evil} (2)`, "列 3"]);
    assert.doesNotMatch(scope.evaluate("dom.dataTable.innerHTML + dom.statusPanel.innerHTML"), /<img/i);
  }
});

test("v4.5.0 panel: the main button imports the rows chosen; an error is said under it and the panel stays", async () => {
  const text = "标题,,\n地区,收入,\n,上年,本年\n北京,1,2\n天津,3,4\n河北,5,6\n";
  const scope = headerScope();
  await openFile(scope, "a.csv", text);
  assert.deepEqual(choiceOf(scope), [1, 2, true]);
  // The last row alone: no data under it.
  clickRow(scope, 5);
  clickCount(scope, 1);
  const using = scope.evaluate("useHeaderChoice(headerPickerExits)");
  await using;
  assert.equal(textIn(scope, "headerPickerMessage"), "CSV 中没有可分析的数据。请确认文件包含表头和至少一行数据。");
  assert.match(classOf(scope, "headerPickerMessage"), /error/);
  assert.deepEqual(pageOf(scope), ASKED);
  assert.equal(scope.evaluate('document.body.classList.contains("is-loading")'), false);
  scope.evaluate("switchInterfaceLanguage()");
  assert.equal(textIn(scope, "headerPickerMessage"), "The CSV has no data to analyze. Make sure it has a header row and at least one row of data.");
  scope.evaluate("switchInterfaceLanguage()");
  // Another choice clears it.
  clickRow(scope, 1);
  assert.equal(textIn(scope, "headerPickerMessage"), "");
  clickCount(scope, 2);
  const reading = scope.evaluate("useHeaderChoice(headerPickerExits)");
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(textIn(scope, "headerPickerMessage"), "正在读取 a.csv ...");
  // Nothing can be chosen while it reads.
  clickRow(scope, 3);
  await reading;
  await tick();
  assert.deepEqual([readJson(scope, "state.fields"), fileRowsOf(scope)], [["地区", "收入 上年", "收入 本年"], [4, 5, 6]]);
  assert.deepEqual([...pageOf(scope), scope.evaluate("state.pendingHeader")], [false, false, true, null]);
  assert.equal(scope.evaluate('document.body.classList.contains("has-results")'), true);
  assert.equal(scope.evaluate("dom.headerPickerRows.innerHTML + dom.headerPickerPreview.innerHTML"), "");
});

test("v4.5.0 panel: another file, chosen or dropped, takes its place, also while it reads; 换一个文件 goes back to the upload page", async () => {
  const bad = "金额,金额\n1,2\n3,4\n5,6\n";
  const good = "甲,乙\n1,2\n3,4\n5,6\n";
  const scope = headerScope();
  await openFile(scope, "bad.csv", bad);
  await openFile(scope, "good.csv", good);
  assert.deepEqual([...pageOf(scope), scope.evaluate("state.pendingHeader"), scope.evaluate("state.sourceFileName")], [false, false, true, null, "good.csv"]);
  // A file that cannot be read either: its own panel, or its own error.
  await openFile(scope, "bad.csv", bad);
  await openFile(scope, "bad2.csv", "甲,,\n1,2,3\n4,5,6\n7,8,9\n");
  assert.deepEqual([pageOf(scope), scope.evaluate("state.pendingHeader.file.fileName"), textIn(scope, "headerPickerWhy").startsWith("第 2 列没有名字。")], [ASKED, "bad2.csv", true]);
  await openFile(scope, "empty.csv", "");
  assert.deepEqual([...pageOf(scope), scope.evaluate("state.pendingHeader")], [false, false, true, null]);
  // Dropped on the page while the panel is open: a file is taken.
  await openFile(scope, "bad.csv", bad);
  const bytes = Buffer.from(good);
  scope.context.__dropped = { name: "dropped.csv", size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
  scope.evaluate('handlePageFileDrag({ type: "drop", preventDefault() {}, stopPropagation() {}, dataTransfer: { types: ["Files"], files: [__dropped] } })');
  await until(scope, 'state.sourceFileName === "dropped.csv"');
  assert.deepEqual([scope.evaluate("state.sourceFileName"), pageOf(scope)[0]], ["dropped.csv", false]);
  // The main button pressed, then another file: the later one stays.
  await openFile(scope, "bad.csv", bad);
  // The page's next frame is held back until the other file is in.
  scope.evaluate("globalThis.__frame = window.requestAnimationFrame; window.requestAnimationFrame = (run) => { globalThis.__held = run; }");
  const reading = scope.evaluate("useHeaderChoice(headerPickerExits)");
  await tick();
  scope.evaluate("window.requestAnimationFrame = __frame");
  await openFile(scope, "good.csv", good);
  assert.equal(scope.evaluate("state.sourceFileName"), "good.csv");
  scope.evaluate("__held()");
  await reading;
  await tick();
  assert.deepEqual([scope.evaluate("state.sourceFileName"), readJson(scope, "state.fields"), scope.evaluate('document.body.classList.contains("is-loading")')], ["good.csv", ["甲", "乙"], false]);
  await openFile(scope, "bad.csv", bad);
  let focused = 0;
  scope.elements.get("csvFile").focus = () => { focused += 1; };
  pressBack(scope);
  assert.deepEqual([...pageOf(scope), scope.evaluate("state.pendingHeader"), focused], [false, false, false, null, 1]);
});

const TWO_SHEETS = () => buildSheetFile([
  { name: "好", rows: [["甲", "乙"], ...Array.from({ length: 9 }, (_, index) => [index, index * 2])] },
  { name: "坏", rows: [["标题"], ["地区", "收入", ""], ["", "上年", "本年"], ["北京", 1, 2], ["天津", 3, 4]], merges: ["A1:C1", "A2:A3", "B2:C2"] }
]);

test("v4.5.0 panel: a worksheet that cannot be read, on the way in: back to the list and forth", async () => {
  const scope = headerScope();
  await openFile(scope, "两张表.xlsx", TWO_SHEETS());
  scope.evaluate('dom.excelSheetSelect.value = "坏"');
  await scope.evaluate("analyzeSelectedExcelSheet()");
  await tick();
  assert.deepEqual([...pageOf(scope), isShown(scope, "sheetSelectionPanel"), textIn(scope, "headerPickerBack")], [...ASKED, false, "选别的工作表"]);
  // The switches of the language work again.
  assert.equal(scope.evaluate("isLanguageSwitchLocked()"), false);
  pressBack(scope);
  assert.deepEqual([...pageOf(scope), isShown(scope, "sheetSelectionPanel"), scope.evaluate("state.pendingHeader")], [false, false, false, true, null]);
  assert.deepEqual([scope.evaluate("dom.excelSheetSelect.value"), readJson(scope, "state.pendingExcel.sheetNames"), textIn(scope, "sheetSelectionMessage")], ["坏", ["好", "坏"], "请选择一个工作表，确认后再生成分析结果。"]);
  await scope.evaluate("analyzeSelectedExcelSheet()");
  await tick();
  assert.deepEqual(pageOf(scope), ASKED);
  await pressUse(scope);
  assert.deepEqual(readJson(scope, "[state.fields, state.sourceSheetName, state.keptExcel.sheetNames, state.headerRows]"), [["地区", "收入 上年", "收入 本年"], "坏", ["好", "坏"], { first: 2, count: 2 }]);
  // And the other one by the list first, then by the switch.
  await scope.evaluate('switchExcelSheet("好", "sidebar")');
  await tick();
  assert.deepEqual(readJson(scope, "state.fields"), ["甲", "乙"]);
});

test("v4.5.0 panel: switching to a worksheet that cannot be read and 取消 leaves the changes and 不用改 as they were", async () => {
  for (const place of ["sidebar", "upload"]) {
    const scope = headerScope();
    await openFile(scope, "两张表.xlsx", TWO_SHEETS());
    scope.evaluate('dom.excelSheetSelect.value = "好"');
    await scope.evaluate("analyzeSelectedExcelSheet()");
    await tick();
    scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "甲", value: "无" }] }); keepPlaces("conversion"); showModule("dataSection")');
    assert.deepEqual(readJson(scope, "[...state.keptPlaces.keys()]"), ["conversion"]);
    if (place === "upload") scope.evaluate("showUploadPage()");
    const before = JSON.stringify(analysisOf(scope));
    scope.context.__click = { target: { closest: () => ({ dataset: { sheetIndex: "1" } }) } };
    const switching = scope.evaluate(`handleSheetSwitchClick(__click, "${place}")`);
    // Changes not exported: asked first.
    assert.equal(scope.evaluate("isLeaveDialogOpen()"), true);
    scope.evaluate("answerLeaveDialog(true)");
    await switching;
    await tick();
    assert.deepEqual([...pageOf(scope), textIn(scope, "headerPickerBack"), isShown(scope, "headerPickerLoss"), isShown(scope, "results")], [...ASKED, "取消", true, false]);
    assert.equal(textIn(scope, "headerPickerLoss"), "换表头会重新读一遍这份文件，现在的改动、“不用改”和改过的类型都不会保留。");
    pressBack(scope);
    assert.deepEqual(pageOf(scope).slice(0, 2), [false, false]);
    assert.equal(scope.evaluate('document.body.classList.contains("has-results")'), place === "sidebar");
    if (place === "upload") scope.evaluate("returnToAnalysis()");
    assert.equal(scope.evaluate("document.body.dataset.module"), "dataSection");
    const after = analysisOf(scope);
    assert.deepEqual(JSON.parse(before).state.keptPlaces, after.state.keptPlaces);
    assert.deepEqual({ ...after.state, returnModule: null }, { ...JSON.parse(before).state, returnModule: null });
    assert.deepEqual([after.numbers, after.counts, after.cleaned], [JSON.parse(before).numbers, JSON.parse(before).counts, JSON.parse(before).cleaned]);
    // Undo still works on it.
    scope.evaluate("undoTableStep()");
    assert.equal(scope.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true);
  }
});

// ---- 改 in the sidebar, and the hint ----

const headerLine = (scope) => (isShown(scope, "sidebarHeaderLine") ? textIn(scope, "sidebarHeaderText") : "");
const hintOf = (scope) => (isShown(scope, "headerHint") ? [textIn(scope, "headerHintText"), textIn(scope, "headerHintNote")] : null);
const sameWords = (scope) => {
  const zh = [headerLine(scope), textIn(scope, "sidebarHeaderChange")];
  scope.evaluate("switchInterfaceLanguage()");
  const en = [headerLine(scope), textIn(scope, "sidebarHeaderChange")];
  scope.evaluate("switchInterfaceLanguage()");
  return [zh, en];
};

test("v4.5.0 header line: the sidebar always says which rows are the header, by their rows in the file", async () => {
  const cases = [
    ["a.csv", "甲,乙\n1,2\n3,4\n", "表头：第 1 行", "Header: row 1"],
    ["a.csv", "标题\n\n甲,乙\n1,2\n3,4\n", "表头：第 3 行", "Header: row 3"],
    ["a.xlsx", buildSheetFile([{ rows: [["甲", "乙"], [1, 2], [3, 4]], origin: "B5" }]), "表头：第 5 行", "Header: row 5"]
  ];
  for (const [name, content, zh, en] of cases) {
    const scope = headerScope();
    assert.equal(headerLine(scope), "");
    await openFile(scope, name, content);
    assert.deepEqual(sameWords(scope), [[zh, "改"], [en, "Change"]]);
    chooseHeader(scope, readJson(scope, "state.headerRows.first"), 2);
    const [, first] = zh.match(/第 (\d+) 行/);
    assert.equal(headerLine(scope), `表头：第 ${first}–${Number(first) + 1} 行`);
    chooseHeader(scope, Number(first), 0);
    assert.deepEqual(sameWords(scope), [["表头：没有", "改"], ["Header: none", "Change"]]);
    scope.evaluate("resetAnalysisState()");
    assert.deepEqual([isShown(scope, "sidebarHeaderLine"), textIn(scope, "sidebarHeaderText")], [false, ""]);
  }
  const html = indexHtmlSource();
  assert.ok(html.indexOf('id="sidebarFileSize"') < html.indexOf('id="sidebarHeaderLine"') && html.indexOf('id="sidebarHeaderLine"') < html.indexOf('id="sidebarSheetToggle"'));
});

test("v4.5.0 header line: 改 opens the panel with the rows in use; the same rows again change nothing, 取消 neither", async () => {
  const text = "标题,,\n地区,收入,\n,上年,本年\n北京,1,2\n天津,N/A,4\n河北,5,6\n注：年末数。,,\n";
  for (const leave of ["use", "back"]) {
    const scope = headerScope();
    await openFile(scope, "a.csv", text);
    await pressUse(scope);
    assert.deepEqual(readJson(scope, "state.headerRows"), { first: 2, count: 2 });
    scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "收入 上年", value: "9" }] }); changeFieldType("收入 本年", "category"); showModule("dataSection")');
    const before = analysisOf(scope);
    const importId = scope.evaluate("state.activeImportId");
    let focused = 0;
    scope.elements.get("sidebarHeaderChange").focus = () => { focused += 1; };
    const opening = scope.evaluate('reopenHeaderPicker("sidebar")');
    assert.equal(textIn(scope, "sidebarHeaderChange"), "正在读取...");
    await opening;
    assert.deepEqual([...pageOf(scope), textIn(scope, "sidebarHeaderChange")], [...ASKED, "改"]);
    assert.deepEqual([textIn(scope, "headerPickerWhy"), choiceOf(scope), textIn(scope, "headerPickerBack"), isShown(scope, "headerPickerLoss")], ["现在用的是第 2–3 行。", [1, 2, true], "取消", true]);
    scope.evaluate("switchInterfaceLanguage()");
    assert.equal(textIn(scope, "headerPickerWhy"), "Rows 2–3 are used now.");
    scope.evaluate("switchInterfaceLanguage()");
    if (leave === "use") {
      // Away and back to the same rows: no question about the change not exported.
      clickRow(scope, 3);
      clickRow(scope, 1);
      await pressUse(scope);
      assert.equal(scope.evaluate("isLeaveDialogOpen()"), false);
    } else {
      clickRow(scope, 3);
      pressBack(scope);
    }
    assert.deepEqual([pageOf(scope).slice(0, 2), scope.evaluate("state.pendingHeader"), scope.evaluate("state.activeImportId") === importId, scope.evaluate("document.body.dataset.module"), focused], [[false, false], null, true, "dataSection", 1]);
    assert.deepEqual({ ...analysisOf(scope), state: { ...analysisOf(scope).state, returnModule: null } }, { ...before, state: { ...before.state, returnModule: null } });
    scope.evaluate("undoTableStep()");
    assert.equal(scope.evaluate('state.rows[0]["收入 上年"]'), "1");
  }
  // The notes read in after all are another table.
  const scope = headerScope();
  await openFile(scope, "a.csv", text);
  await pressUse(scope);
  await scope.evaluate('reopenHeaderPicker("sidebar")');
  scope.evaluate("changeHeaderChoice({ dropNotes: false })");
  await pressUse(scope);
  assert.equal(scope.evaluate("state.rows.length"), 4);
  await scope.evaluate('reopenHeaderPicker("sidebar")');
  assert.deepEqual(choiceOf(scope), [1, 2, false]);
  pressBack(scope);
  // No header in use.
  chooseHeader(scope, 4, 0);
  await scope.evaluate('reopenHeaderPicker("sidebar")');
  assert.deepEqual([textIn(scope, "headerPickerWhy"), choiceOf(scope).slice(0, 2)], ["现在没有用表头。", [3, 0]]);
});

test("v4.5.0 header line: changes not exported are asked about first, each of the three buttons", async () => {
  const start = async () => {
    const scope = headerScope();
    await openFile(scope, "a.csv", "甲,乙\nx,y\n1,2\n3,4\n5,6\n");
    scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "甲", value: "9" }] })');
    await scope.evaluate('reopenHeaderPicker("sidebar")');
    clickCount(scope, 2);
    const using = scope.evaluate("useHeaderChoice(headerPickerExits)");
    await tick();
    assert.equal(scope.evaluate("isLeaveDialogOpen()"), true);
    assert.equal(textIn(scope, "leaveDialogText"), "改动还没导出：在“数据表”里改了 1 处，继续的话会丢。");
    return { scope, using };
  };
  // 取消: the panel stays, and the change with it.
  const cancel = await start();
  cancel.scope.evaluate("answerLeaveDialog(false)");
  await cancel.using;
  assert.deepEqual([pageOf(cancel.scope), choiceOf(cancel.scope), cancel.scope.evaluate("state.rows[1].甲")], [ASKED, [0, 2, true], "9"]);
  pressBack(cancel.scope);
  assert.equal(cancel.scope.evaluate("state.editPosition"), 1);
  // 不导出，继续.
  const goOn = await start();
  goOn.scope.evaluate("answerLeaveDialog(true)");
  await goOn.using;
  await tick();
  assert.deepEqual([readJson(goOn.scope, "state.fields"), goOn.scope.evaluate("state.rows[0]['甲 x']"), goOn.scope.evaluate("state.editSteps.length")], [["甲 x", "乙 y"], "1", 0]);
  // 先导出整理好的表.
  const first = await start();
  first.scope.evaluate("globalThis.__exported = 0; exportCleanedTable = () => { __exported += 1; recordCleanedExport(); }; exportBeforeLeaving()");
  await new Promise((resolve) => setTimeout(resolve, first.scope.evaluate("LEAVE_EXPORT_PAUSE_MS") + 20));
  await first.using;
  await tick();
  assert.deepEqual([first.scope.evaluate("__exported"), readJson(first.scope, "state.fields")], [1, ["甲 x", "乙 y"]]);
});

const HINTED = [
  ["no-header.csv",
    ["第 1 行看起来是数据，不是表头。", "现在「001」「8200」「2021-03-01」被当成了列名，这一行没有算进数据。"],
    ["Row 1 looks like data, not a header.", "“001”, “8200” and “2021-03-01” are used as column names, so this row is not counted as data."],
    "第 1 行的「001」「8200」「2021-03-01」和下面的数据是一类东西，像是没有表头。已经先选了“没有表头”，不对就改。",
    "“001”, “8200” and “2021-03-01” in row 1 look like the data below them; the table may have no header. “No header” is selected for you; change it if it is wrong.",
    [0, 0]],
  ["note-as-header.csv",
    ["第 2 行看起来是列名，不是数据。", "现在用作列名的是第 1 行：「单位：元」「制表：人事部」等。"],
    ["Row 2 looks like column names, not data.", "Row 1 is used for the names now: “单位：元”, “制表：人事部” and more."],
    "第 2 行写的像是列名。已经先选了第 2 行，不对就改。",
    "Row 2 looks like column names. Row 2 is selected for you; change it if it is wrong.",
    [1, 1]]
];

test("v4.5.0 hint: a header that looks like data, or like a note: said over 数据体检, and the panel opens with the likely rows", async () => {
  for (const [file, zh, en, whyZh, whyEn, chosen] of HINTED) {
    const scope = headerScope();
    await openFile(scope, file, headerFixture(file));
    assert.deepEqual(hintOf(scope), zh);
    assert.equal(textIn(scope, "headerHintChoose"), "选表头");
    scope.evaluate("switchInterfaceLanguage()");
    assert.deepEqual([hintOf(scope), textIn(scope, "headerHintChoose")], [en, "Choose header"]);
    scope.evaluate("switchInterfaceLanguage()");
    // Not one of the things to deal with, nor in the report or the list of changes.
    assert.equal(readJson(scope, "state.checkupSummary.kinds.map((kind) => kind.kind)").some((kind) => /header/i.test(kind)), false);
    assert.equal(scope.evaluate("buildHtmlReport(buildReportData())").includes(zh[0].slice(0, -1)), false);
    assert.equal(scope.evaluate("listEditChanges().length"), 0);
    await scope.evaluate('reopenHeaderPicker("hint")');
    assert.deepEqual([pageOf(scope), textIn(scope, "headerPickerWhy"), choiceOf(scope).slice(0, 2), textIn(scope, "headerPickerBack")], [ASKED, whyZh, chosen, "取消"]);
    scope.evaluate("switchInterfaceLanguage()");
    assert.equal(textIn(scope, "headerPickerWhy"), whyEn);
    scope.evaluate("switchInterfaceLanguage()");
    // 取消: the hint is still there.
    let focused = 0;
    scope.elements.get("headerHintChoose").focus = () => { focused += 1; };
    pressBack(scope);
    assert.deepEqual([hintOf(scope), focused], [zh, 1]);
    await scope.evaluate('reopenHeaderPicker("hint")');
    const rows = scope.evaluate("state.rows.length");
    await pressUse(scope);
    // The rows the user chose are not doubted.
    assert.deepEqual([hintOf(scope), scope.evaluate("state.rows.length")], [null, chosen[1] ? rows - 1 : rows + 1]);
  }
});

test("v4.5.0 hint: names under names: both rows, or the second alone when it is the first again; few and many names", async () => {
  const body = "北京,1,2,2026-01-05\n天津,3,4,2026-02-06\n河北,5,6,2026-03-07\n山西,7,8,2026-04-08\n";
  const open = async (text) => {
    const scope = headerScope();
    await openFile(scope, "a.csv", text);
    const hint = hintOf(scope);
    await scope.evaluate('reopenHeaderPicker("hint")');
    return [hint, choiceOf(scope).slice(0, 2)];
  };
  assert.deepEqual(await open(`region,last,this,day\n地区,上年,本年,日期\n${body}`), [["第 2 行看起来是列名，不是数据。", "现在用作列名的是第 1 行：「region」「last」等。"], [0, 2]]);
  assert.deepEqual((await open(`地区,上年,本年,日期\n地区,上年,本年,日期\n${body}`))[1], [1, 1]);
  // Half of the cells with a colon is a note, fewer is not.
  assert.deepEqual((await open(`单位：元,制表：甲,c,d\n地区,上年,本年,日期\n${body}`))[1], [1, 1]);
  assert.deepEqual((await open(`单位：元,b,c,d\n地区,上年,本年,日期\n${body}`))[1], [0, 2]);
  // One name, and more than three.
  const one = headerScope({ language: "en" });
  await openFile(one, "a.csv", "北京,100\n天津,200\n河北,300\n山西,400\n");
  assert.deepEqual(hintOf(one), ["Row 1 looks like data, not a header.", "“100” is used as a column name, so this row is not counted as data."]);
  await one.evaluate('reopenHeaderPicker("hint")');
  assert.equal(textIn(one, "headerPickerWhy"), "“100” in row 1 looks like the data below it; the table may have no header. “No header” is selected for you; change it if it is wrong.");
  const four = headerScope();
  await openFile(four, "a.csv", "100,200,300,400\n110,210,310,410\n120,220,320,420\n130,230,330,430\n");
  assert.equal(hintOf(four)[1], "现在「100」「200」「300」等被当成了列名，这一行没有算进数据。");
  // Over 1–12 they are names: values are about as large as those below them.
  const sizes = headerScope();
  await openFile(sizes, "a.csv", "100,200,300,400\n1,2,3,4\n5,6,7,8\n9,10,11,12\n");
  assert.equal(hintOf(sizes), null);
  // Words of the file are written as text.
  const evil = headerScope();
  await openFile(evil, "a.csv", `<b>x</b>：1,y：2,z,w\n地区,上年,本年,日期\n${body}`);
  assert.ok(hintOf(evil)[1].includes("「<b>x</b>：1」"));
  assert.equal(evil.evaluate("dom.headerHintNote.innerHTML").includes("<b>"), false);
});

test("v4.5.0 hint: 没问题 ends it for this file, whatever is done next; the file opened again is looked at again", async () => {
  const scope = headerScope();
  const bytes = headerFixture("no-header.csv");
  await openFile(scope, "no-header.csv", bytes);
  // Changes do not end it, nor make it anew.
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: state.fields[0], value: "改" }] }); showModule("statisticsSection"); showModule("overviewSection")');
  assert.equal(hintOf(scope)[0], "第 1 行看起来是数据，不是表头。");
  let focused = 0;
  scope.elements.get("checkupTotal").focus = () => { focused += 1; };
  scope.evaluate("dismissHeaderHint()");
  assert.deepEqual([hintOf(scope), focused], [null, 1]);
  for (const code of ['applyTableStep({ kind: "cells", cells: [{ index: 1, field: state.fields[0], value: "改" }] })', "undoTableStep()", 'changeFieldType(state.fields[0], "ignore")', "switchInterfaceLanguage()", 'showModule("dataSection")', 'showModule("overviewSection")', "showUploadPage()", "returnToAnalysis()", "switchInterfaceLanguage()"]) {
    scope.evaluate(code);
    assert.equal(hintOf(scope), null, code);
  }
  await openFile(scope, "no-header.csv", bytes);
  assert.equal(hintOf(scope)[0], "第 1 行看起来是数据，不是表头。");
  // The same row chosen by the user is not doubted.
  chooseHeader(scope, 1, 1);
  assert.deepEqual([scope.evaluate("state.fields[0]"), hintOf(scope)], ["001", null]);
  await openFile(scope, "no-header.csv", bytes);
  scope.evaluate("resetAnalysisState()");
  assert.deepEqual([isShown(scope, "headerHint"), textIn(scope, "headerHintText"), scope.evaluate("state.headerHint")], [false, "", null]);
  await openFile(scope, "a.csv", "甲,乙\n1,2\n3,4\n5,6\n");
  assert.equal(hintOf(scope), null);
});

test("v4.5.0 hint: no example and no fixture is doubted, years as names neither", async () => {
  const roots = ["examples", "tests/fixtures", "tests/fixtures/checkup", "tests/fixtures/examples", "tests/fixtures/stage3"].map((dir) => path.join(__dirname, "..", dir));
  let looked = 0;
  for (const file of roots.flatMap((dir) => fs.readdirSync(dir).filter((name) => /\.(csv|xlsx)$/i.test(name)).map((name) => path.join(dir, name)))) {
    const scope = headerScope();
    await openFile(scope, path.basename(file), fs.readFileSync(file));
    const sheets = scope.evaluate("state.pendingExcel ? state.pendingExcel.sheetNames.length : 1");
    for (let index = 0; index < sheets; index += 1) {
      if (sheets > 1) {
        await openFile(scope, path.basename(file), fs.readFileSync(file));
        scope.evaluate(`dom.excelSheetSelect.value = state.pendingExcel.sheetNames[${index}]`);
        await scope.evaluate("analyzeSelectedExcelSheet()");
        await tick();
      }
      if (!scope.evaluate("state.rows.length")) continue;
      assert.equal(hintOf(scope), null, `${path.basename(file)} ${index}`);
      looked += 1;
    }
  }
  assert.ok(looked >= 26, String(looked));
  const years = headerScope();
  await openFile(years, "years.csv", "地区,2005,2010,2015\n北京,100,200,300\n天津,400,500,600\n河北,700,800,900\n山西,1000,1100,1200\n");
  assert.equal(hintOf(years), null);
});

test("v4.5.0 hint: it is the first thing of 数据体检 only, and neither it nor the panel is printed", () => {
  const root = path.join(__dirname, "..");
  const html = indexHtmlSource();
  const overview = html.slice(html.indexOf('<section id="overviewSection"'), html.indexOf('<section id="dataSection"'));
  assert.ok(overview.indexOf('id="headerHint"') > 0 && overview.indexOf('id="headerHint"') < overview.indexOf('id="checkupToast"'));
  const css = fs.readFileSync(path.join(root, "style.css"), "utf8").replace(/\r\n/g, "\n");
  const print = css.slice(css.indexOf("@media print {"));
  const hidden = print.slice(0, print.indexOf("display: none !important;", print.indexOf(".skip-link,")));
  for (const selector of [".header-picker,", ".header-hint,"]) assert.ok(hidden.includes(`\n  ${selector}\n`), selector);
});

// ---- Rows that hold only spaces ----

const statusOf = (scope) => textIn(scope, "statusPanel");
const canFold = (scope) => scope.elements.get("statusNote").classList.contains("can-collapse");
const inEnglish = (scope, read) => {
  scope.evaluate("switchInterfaceLanguage()");
  const words = read(scope);
  scope.evaluate("switchInterfaceLanguage()");
  return words;
};

test("v4.5.0 rows of spaces: said with their rows, in CSV and Excel, one space or several; no reading question any more", async () => {
  const cases = [
    // One cell of spaces, two; only commas, a blank line and what is below the last row are not told.
    ["a.csv", "甲,乙\n1,2\n \n3,4\n  ,   \n5,6\n,\n\n7,8\n   \n ,\n"],
    ["a.xlsx", buildSheetFile([{ rows: [["甲", "乙"], [1, 2], [" "], [3, 4], ["  ", "   "], [5, 6], [], ["", ""], [7, 8], [" "]] }])]
  ];
  for (const [name, content] of cases) {
    const scope = headerScope();
    await openFile(scope, name, content);
    assert.deepEqual(tableOf(scope).map((row) => row.join()), ["1,2", "3,4", "5,6", "7,8"], name);
    assert.equal(statusOf(scope), "第 3、5 行只有空格，没有导入。", name);
    assert.equal(inEnglish(scope, statusOf), "Rows 3, 5 hold only spaces and were not imported.", name);
    // The sentence itself: nothing to unfold.
    assert.deepEqual([canFold(scope), textIn(scope, "statusNoteSummary"), scope.elements.get("statusPanel").className], [false, "", "status-panel success has-note"], name);
    assert.deepEqual(readJson(scope, "state.parseWarnings"), [], name);
    assert.equal(scope.evaluate('state.checkupSummary.kinds.find((kind) => kind.kind === "parseWarnings")?.count || 0'), 0, name);
    assert.equal(scope.evaluate("buildHtmlReport(buildReportData())").includes("只有空格"), false, name);
    // Back from 换一个文件 the same sentence.
    scope.evaluate("showUploadPage(); returnToAnalysis()");
    assert.deepEqual([statusOf(scope), canFold(scope)], ["第 3、5 行只有空格，没有导入。", false], name);
  }
});

test("v4.5.0 rows of spaces: one, five, more than five; under a title, under chosen rows; with other notes behind 看说明", async () => {
  const table = (count) => `甲,乙\n1,2\n${" \n".repeat(count)}3,4\n`;
  const said = async (text, name = "a.csv") => {
    const scope = headerScope();
    await openFile(scope, name, text);
    return [statusOf(scope), inEnglish(scope, statusOf)];
  };
  assert.deepEqual(await said(table(1)), ["第 3 行只有空格，没有导入。", "Row 3 holds only spaces and was not imported."]);
  assert.equal((await said(table(5)))[0], "第 3、4、5、6、7 行只有空格，没有导入。");
  assert.deepEqual(await said(table(12)), ["第 3、4、5、6、7 行等 12 行只有空格，没有导入。", "12 rows (rows 3, 4, 5, 6, 7 and more) hold only spaces and were not imported."]);
  // A line break inside a cell, a blank line: the file's own rows.
  assert.equal((await said("甲,乙\n\"1\n1\",2\n\n \n3,4\n"))[0], "第 5 行只有空格，没有导入。");
  for (const [name, content] of [["a.csv", "标题\n甲,乙\n1,2\n \n3,4\n5,6\n"], ["a.xlsx", buildSheetFile([{ rows: [["标题"], ["甲", "乙"], [1, 2], [" "], [3, 4], [5, 6]] }])]]) {
    const scope = headerScope();
    await openFile(scope, name, content);
    const shown = name === "a.xlsx" ? "a.xlsx · 表" : name;
    assert.equal(statusOf(scope), `${shown} 已成功载入，分析结果已生成。表头在第 2 行，已跳过上方 1 行：「标题」。第 4 行只有空格，没有导入。`);
    assert.deepEqual([canFold(scope), textIn(scope, "statusNoteSummary")], [true, `${shown} 已载入，有 2 条说明`]);
    chooseHeader(scope, 1, 2);
    assert.equal(statusOf(scope), `${shown} 已成功载入，分析结果已生成。表头是你选的第 1–2 行。第 4 行只有空格，没有导入。`);
  }
  // A short row is still a reading question.
  const short = headerScope();
  await openFile(short, "a.csv", "甲,乙\n1,2\n \n3\n5,6\n");
  assert.deepEqual(readJson(short, "state.parseWarnings.map((warning) => [warning.row, warning.code])"), [[4, "TooFewFields"]]);
  assert.equal(statusOf(short), "CSV 已载入，但读取时有 1 处疑问，涉及 1 行。请在“数据表”里核对这几行和列数。第 3 行只有空格，没有导入。");
  // Nothing of it stays for the next file.
  await openFile(short, "b.csv", "甲,乙\n1,2\n3,4\n");
  assert.equal(statusOf(short), "b.csv 已成功载入，分析结果已生成。");
});

// ---- Encodings ----

// The bytes of a text in GBK, by reading every pair back.
const GBK_BYTES = (() => {
  const decoder = new TextDecoder("gbk");
  const bytes = new Map();
  for (let high = 0x81; high <= 0xfe; high += 1) {
    for (let low = 0x40; low <= 0xfe; low += 1) {
      const text = decoder.decode(Uint8Array.of(high, low));
      if (text.length === 1 && text !== "\uFFFD" && !bytes.has(text)) bytes.set(text, [high, low]);
    }
  }
  return bytes;
})();
const toGbk = (text) => Buffer.from([...text].flatMap((letter) => (letter.charCodeAt(0) < 0x80 ? [letter.charCodeAt(0)] : GBK_BYTES.get(letter))));
const openBytes = async (bytes, encoding = "auto") => {
  const scope = headerScope();
  scope.elements.get("fileEncoding").value = encoding;
  await openFile(scope, "a.csv", bytes);
  return scope;
};
const readAs = (scope) => [scope.evaluate("state.keptSource.encoding"), tableOf(scope).map((row) => row.join()).join("|")];

test("v4.5.0 encoding: Chinese in GBK, long or two characters; Windows-1252; a UTF-8 file cut inside a character", async () => {
  const long = `地区,名称\n${Array.from({ length: 40 }, (_, index) => `北京市朝阳区,第${index}中心小学`).join("\n")}\n`;
  const chinese = await openBytes(toGbk(long));
  assert.equal(chinese.evaluate("state.keptSource.encoding"), "gb18030");
  assert.deepEqual([chinese.evaluate("state.rows.length"), chinese.evaluate("state.rows[39].名称")], [40, "第39中心小学"]);
  assert.deepEqual(readAs(await openBytes(toGbk("a,b\n张敏,1\n李四,2\n"))), ["gb18030", "张敏,1|李四,2"]);
  assert.deepEqual(readAs(await openBytes(toGbk("a,b\n北京市,1\nx,2\n"))), ["gb18030", "北京市,1|x,2"]);
  assert.deepEqual(readAs(await openBytes(Buffer.from("name,city\nPenélope,São Paulo\nJosé,Málaga\n", "latin1"))), ["windows-1252", "Penélope,São Paulo|José,Málaga"]);
  assert.deepEqual(readAs(await openBytes(Buffer.from("name,n\nRené,1\nAnn,2\n", "latin1"))), ["windows-1252", "René,1|Ann,2"]);
  // 0x80 is the euro sign, not a control character.
  assert.deepEqual(readAs(await openBytes(Buffer.from("name,price\nTh\xe9,5 \x80\nCaf\xe9,6 \x80\n", "latin1")))[1], "Thé,5 €|Café,6 €");
  const cut = await openBytes(Buffer.from(long).subarray(0, -2));
  assert.equal(cut.evaluate("state.keptSource.encoding"), "utf-8");
  assert.deepEqual([cut.evaluate("state.rows.length"), cut.evaluate("state.rows[39].名称")], [40, "第39中心小\uFFFD"]);
  assert.equal(statusOf(cut), "a.csv 已成功载入，分析结果已生成。文件里有 1 处字读不出来，显示成“\uFFFD”。");
  assert.equal(textIn(cut, "statusNoteSummary"), "a.csv 已载入，有 1 条说明");
  assert.equal(inEnglish(cut, statusOf), "a.csv is loaded and the analysis is ready. 1 character in the file could not be read and shows as “\uFFFD”.");
});

test("v4.5.0 encoding: the encoding chosen is not guessed; whatever is read as UTF-8 says how many characters broke", async () => {
  const western = Buffer.from("name,n\nRen\xe9,1\nJos\xe9,2\n", "latin1");
  const utf8 = await openBytes(western, "utf-8");
  assert.deepEqual(readAs(utf8), ["utf-8", "Ren\uFFFD,1|Jos\uFFFD,2"]);
  assert.ok(statusOf(utf8).endsWith("文件里有 2 处字读不出来，显示成“\uFFFD”。"));
  assert.ok(inEnglish(utf8, statusOf).endsWith("2 characters in the file could not be read and show as “\uFFFD”."));
  // Read again with other header rows: still so.
  chooseHeader(utf8, 1, 0);
  assert.ok(statusOf(utf8).endsWith("文件里有 2 处字读不出来，显示成“\uFFFD”。"));
  assert.equal((await openBytes(western, "gbk")).evaluate("state.keptSource.encoding"), "gbk");
  assert.deepEqual(readAs(await openBytes(Buffer.from("名,n\n张敏,1\n李四,2\n"), "windows-1252"))[0], "windows-1252");
  assert.deepEqual(readAs(await openBytes(western, "windows-1252")), ["windows-1252", "René,1|José,2"]);
  // Good UTF-8, with a byte order mark or without, says nothing.
  for (const start of ["", "\uFEFF"]) {
    const good = await openBytes(Buffer.from(`${start}名,n\nRené,1\n张敏,2\n`));
    assert.deepEqual([readAs(good), statusOf(good)], [["utf-8", "René,1|张敏,2"], "a.csv 已成功载入，分析结果已生成。"]);
  }
  const html = indexHtmlSource();
  assert.ok(html.includes('<option value="windows-1252">西欧（Windows-1252）</option>'));
  const scope = headerScope();
  assert.deepEqual([scope.evaluate('ENCODING_LABELS["windows-1252"]'), scope.evaluate('currentLanguage = "en"; ENCODING_LABELS["windows-1252"]'), scope.evaluate('I18N_EN["upload.encodingWestern"]')], ["西欧（Windows-1252）", "Western European (Windows-1252)", "Western European (Windows-1252)"]);
});

test("v4.5.0 encoding: a rare character of four bytes is Chinese; a score with dashes is not one", async () => {
  // 𠮷 alone is in core.test.cjs.
  assert.deepEqual(readAs(await openBytes(Buffer.concat([Buffer.from("a,b\n"), Buffer.from([0x95, 0x34, 0xb2, 0x35]), Buffer.from(",1\nx,2\n")]))), ["gb18030", "𠮷,1|x,2"]);
  // 8–5–3 and 7–1–1, the dash 0x96 or 0x97.
  for (const [byte, dash] of [["\x96", "–"], ["\x97", "—"]]) {
    const scores = await openBytes(Buffer.from(`team,record\nReds,8${byte}5${byte}3\nBlues,7${byte}1${byte}1\n`, "latin1"));
    assert.deepEqual(readAs(scores), ["windows-1252", `Reds,8${dash}5${dash}3|Blues,7${dash}1${dash}1`]);
  }
  // With a third byte of 0x91–0x97 it does not count, but the letters beside it do.
  const rare = Buffer.from([0x95, 0x32, 0x91, 0x35]);
  const letter = new TextDecoder("gb18030").decode(rare);
  assert.deepEqual([[...letter].length, letter.codePointAt(0) >= 0x20000], [1, true]);
  assert.deepEqual(readAs(await openBytes(Buffer.concat([Buffer.from("a,b\n"), toGbk("张敏"), rare, Buffer.from(",1\nx,2\n")]))), ["gb18030", `张敏${letter},1|x,2`]);
});

// The bytes of a character GB18030 writes in four bytes, by reading them back.
const toFourBytes = (letter) => {
  const decoder = new TextDecoder("gb18030");
  for (const first of [0x81, 0x82]) {
    for (let second = 0x30; second <= 0x39; second += 1) {
      for (let third = 0x81; third <= 0xfe; third += 1) {
        for (let fourth = 0x30; fourth <= 0x39; fourth += 1) {
          if (decoder.decode(Uint8Array.of(first, second, third, fourth)) === letter) return Buffer.from([first, second, third, fourth]);
        }
      }
    }
  }
  throw new Error(`no four bytes for ${letter}`);
};

test("v4.5.0 encoding: traditional and rare Chinese in GBK is Chinese, alone, beside English or in one cell", async () => {
  assert.deepEqual(readAs(await openBytes(toGbk("姓名,電話,備註\n陳學廣,0912,無\n張國華,0933,請假\n"))), ["gb18030", "陳學廣,0912,無|張國華,0933,請假"]);
  const counties = `縣市,鄉鎮,學校名稱\n${Array.from({ length: 40 }, (_, index) => `臺東縣,關山鎮,第${index}國民小學`).join("\n")}\n`;
  const long = await openBytes(toGbk(counties));
  assert.deepEqual([long.evaluate("state.keptSource.encoding"), readJson(long, "state.fields"), long.evaluate("state.rows[39].學校名稱")], ["gb18030", ["縣市", "鄉鎮", "學校名稱"], "第39國民小學"]);
  // One such character in a file of English; the second byte of 镕 is a letter.
  for (const cell of ["Tom 喆", "Li (堃)", "镕"]) assert.deepEqual(readAs(await openBytes(toGbk(`a,b\n1,${cell}\n2,x\n`))), ["gb18030", `1,${cell}|2,x`], cell);
  assert.deepEqual(readAs(await openBytes(Buffer.concat([toGbk("a,b\n1,张"), toFourBytes("㛃"), Buffer.from("\n2,x\n")]))), ["gb18030", "1,张㛃|2,x"]);
  assert.deepEqual(readAs(await openBytes(toGbk("Name,備註\nDavid 陳,VIP客戶\nApple Inc,無\nMary,請看email\n"))), ["gb18030", "David 陳,VIP客戶|Apple Inc,無|Mary,請看email"]);
});

test("v4.5.0 encoding: accents side by side are Western European, and so are two no-break spaces beside an accent", async () => {
  const latin = (text) => openBytes(Buffer.from(text, "latin1"));
  const portuguese = await latin("Descri\xe7\xe3o,Situa\xe7\xe3o,C\xf3digo\nx,y,1\nz,w,2\n");
  assert.deepEqual([portuguese.evaluate("state.keptSource.encoding"), readJson(portuguese, "state.fields")], ["windows-1252", ["Descrição", "Situação", "Código"]]);
  assert.deepEqual(readAs(await latin("a,b\ncr\xe9\xe9e,1\nx,2\n")), ["windows-1252", "créée,1|x,2"]);
  assert.deepEqual(readAs(await latin("a,b\nPe\xf1\xf3n,1\nx,2\n")), ["windows-1252", "Peñón,1|x,2"]);
  assert.deepEqual(readAs(await latin("a,b\nx \xa0\xa0 y,1\nRen\xe9,2\n")), ["windows-1252", "x \xa0\xa0 y,1|René,2"]);
});

test("v4.5.0 encoding: no-break spaces in a row in plain English are Western European, two, three or four; beside Chinese they do not count", async () => {
  for (const count of [2, 3, 4]) {
    const spaces = Buffer.alloc(count, 0xa0);
    for (const [label, after] of [["a letter after them", "y"], ["the cell ends", ""], ["a digit after them", "7"]]) {
      const name = `${count}, ${label}`;
      const english = await openBytes(Buffer.concat([Buffer.from("name,n\nx"), spaces, Buffer.from(`${after},1\nz,2\n`)]));
      assert.equal(english.evaluate("state.keptSource.encoding"), "windows-1252", name);
      assert.equal(english.evaluate("state.rows[0].name.trimEnd()"), `x${"\u00a0".repeat(count)}${after}`.trimEnd(), name);
      const chinese = await openBytes(Buffer.concat([toGbk("姓名,n\n张敏,1\n李四x"), spaces, Buffer.from(`${after},2\n`)]));
      assert.deepEqual([chinese.evaluate("state.keptSource.encoding"), readJson(chinese, "state.fields"), chinese.evaluate("state.rows[0].姓名")], ["gb18030", ["姓名", "n"], "张敏"], name);
    }
  }
  // One Chinese character and three of them in two cells: the odd one is not an accent either.
  assert.deepEqual(readAs(await openBytes(Buffer.concat([toGbk("a,b\n张,x"), Buffer.alloc(3, 0xa0), Buffer.from("\ny,z"), Buffer.alloc(3, 0xa0), Buffer.from("\n")])))[0], "gb18030");
});

test("v4.5.0 encoding: a short UTF-8 file with one broken byte stays UTF-8; a whole GBK file never becomes it", async () => {
  // 27 characters, the second byte of the first one of the rows lost.
  const text = "姓名,部门,城市\n张小敏,销售部,北京市\n李小四,市场部,上海市\n王,人,广\n";
  assert.equal([...text].filter((letter) => letter.charCodeAt(0) > 0x7f).length, 27);
  const bytes = Buffer.from(text);
  const at = Buffer.byteLength("姓名,部门,城市\n") + 1;
  const broken = await openBytes(Buffer.concat([bytes.subarray(0, at), bytes.subarray(at + 1)]));
  assert.equal(broken.evaluate("state.keptSource.encoding"), "utf-8");
  assert.deepEqual([readJson(broken, "state.fields"), tableOf(broken)[1]], [["姓名", "部门", "城市"], ["李小四", "市场部", "上海市"]]);
  assert.ok(/读不出来/.test(statusOf(broken)));
  // Every character of GBK in two bytes, a hundred to a file, simplified and traditional.
  const { call } = headerRules();
  const letters = [...GBK_BYTES.keys()].filter((letter) => letter >= "\u4e00" && letter <= "\u9fa5");
  assert.equal(letters.length, 20902);
  for (let from = 0; from < letters.length; from += 100) {
    const file = Uint8Array.from(toGbk(letters.slice(from, from + 100).join("").replace(/(.{5})/g, "$1,")));
    assert.equal(call("guessCsvEncoding", file), "gb18030", letters[from]);
  }
});

// ---- Line breaks of two kinds ----

const openedWithout = (scope) => [isShown(scope, "headerPicker"), readJson(scope, "state.parseWarnings").length];

test("v4.5.0 line breaks: \\r\\n and \\n in one file: every row is a row, with its own row number", async () => {
  // Before, the \n in the middle joined two rows and the panel offered to open them so.
  const mixed = headerScope();
  await openFile(mixed, "a.csv", "编号,姓名,金额\r\n1,张,10\r\n2,李,20\n3,王,30\r\n4,赵,40\r\n");
  assert.deepEqual(openedWithout(mixed), [false, 0]);
  assert.deepEqual([tableOf(mixed), fileRowsOf(mixed)], [[["1", "张", "10"], ["2", "李", "20"], ["3", "王", "30"], ["4", "赵", "40"]], [2, 3, 4, 5]]);
  // The first row ends in \n, some below in \r\n: no \r is left in a cell.
  const other = headerScope();
  await openFile(other, "a.csv", "编号,姓名\n1,张\r\n2,李\n3,王\r\n");
  assert.deepEqual([openedWithout(other), tableOf(other), fileRowsOf(other)], [[false, 0], [["1", "张"], ["2", "李"], ["3", "王"]], [2, 3, 4]]);
  // An empty row that ends in \r\n is empty, not a row of spaces.
  const blank = headerScope();
  await openFile(blank, "a.csv", "编号,姓名\n1,张\n\r\n2,李\n");
  assert.deepEqual([openedWithout(blank), tableOf(blank), fileRowsOf(blank)], [[false, 0], [["1", "张"], ["2", "李"]], [2, 4]]);
  assert.equal(statusOf(blank), "a.csv 已成功载入，分析结果已生成。");
});

test("v4.5.0 line breaks: those inside quotes stay as they are; a text with one kind is not touched; an open quote", async () => {
  const { call } = headerRules();
  const same = ["a,b\n1,2\n", "a,b\r\n1,2\r\n", "a,b\r\n1,\"x\ny\"\r\n2,3\r\n", "a,b\n1,\"x\r\ny\"\n2,3\n", "a\rb\r", "", "a,b\r\n1,\"x\n2,3\r\n4,5\n"];
  for (const text of same) assert.equal(call("unifyLineBreaks", text), text, JSON.stringify(text));
  assert.equal(call("unifyLineBreaks", "a,b\r\n1,\"x\r\ny\"\n2,\"p\nq \"\"r\"\"\"\r\n3,4\n"), "a,b\n1,\"x\r\ny\"\n2,\"p\nq \"\"r\"\"\"\n3,4\n");
  // A quote in the middle of a cell opens nothing: 5" is a size.
  assert.equal(call("unifyLineBreaks", "a,b\r\n5\",1\r\n6\",2\n"), "a,b\n5\",1\n6\",2\n");
  const scope = headerScope();
  await openFile(scope, "a.csv", "名,备注\r\n甲,\"一\r\n二\"\n乙,\"三\n四\"\r\n丙,五\n");
  assert.deepEqual([openedWithout(scope), tableOf(scope), fileRowsOf(scope)], [[false, 0], [["甲", "一\r\n二"], ["乙", "三\n四"], ["丙", "五"]], [2, 4, 6]]);
  // A quote never closed is said as before, the row it opens in.
  const open = headerScope();
  await openFile(open, "a.csv", "名,备注\r\n甲,1\n乙,\"二\r\n丙,3\r\n");
  assert.equal(open.evaluate("state.rows.length"), 0);
  assert.ok(/引号/.test(statusOf(open)) && /第 3 行/.test(statusOf(open)), statusOf(open));
});

test("v4.5.0 line breaks: of two kinds and a header that cannot be read: opened from the panel, then changed", async () => {
  const scope = headerScope();
  await openFile(scope, "a.csv", "销售表,,\r\n编号,,金额\n1,张,10\r\n2,李,20\n3,王,30\r\n");
  assert.equal(isShown(scope, "headerPicker"), true);
  clickRow(scope, 1);
  clickCount(scope, 1);
  await pressUse(scope);
  assert.deepEqual([openedWithout(scope), readJson(scope, "state.fields"), tableOf(scope), fileRowsOf(scope)], [[false, 0], ["编号", "列 2", "金额"], [["1", "张", "10"], ["2", "李", "20"], ["3", "王", "30"]], [3, 4, 5]]);
  await scope.evaluate('reopenHeaderPicker("sidebar")');
  clickRow(scope, 2);
  clickCount(scope, 1);
  await pressUse(scope);
  assert.deepEqual([readJson(scope, "state.headerRows"), readJson(scope, "state.fields"), tableOf(scope), fileRowsOf(scope)], [{ first: 3, count: 1 }, ["1", "张", "10"], [["2", "李", "20"], ["3", "王", "30"]], [4, 5]]);
});

// ---- Names and columns ----

test("v4.5.0 names: spaces inside a name stay as they are when the header is chosen; a line break becomes one space", async () => {
  const scope = headerScope();
  await openFile(scope, "a.csv", "姓\u3000名,a  b,c\n甲,1,2\n乙,3,4\n丙,5,6\n");
  const first = [readJson(scope, "state.fields"), tableOf(scope)];
  assert.deepEqual(first[0], ["姓\u3000名", "a  b", "c"]);
  chooseHeader(scope, 2, 1);
  assert.deepEqual(readJson(scope, "state.fields"), ["甲", "1", "2"]);
  chooseHeader(scope, 1, 1);
  assert.deepEqual([readJson(scope, "state.fields"), tableOf(scope)], first);
  const { call } = headerRules();
  assert.deepEqual(["单价\r\n（元）", "单价 \n\n （元）", "a  b\nc"].map((text) => call("headerCellText", text)), ["单价 （元）", "单价 （元）", "a  b c"]);
});

test("v4.5.0 names: a merged header cell over a column without data adds no column; with data it does", async () => {
  const merges = [XLSX.utils.decode_range("B1:C1")];
  const { call } = headerRules();
  const names = (cell) => [...call("buildHeaderNames", [["地区", "金额", null], ["甲", 1, cell], ["乙", 2, null]], merges, 0, 1, (column) => `列 ${column}`)];
  assert.deepEqual(names(null), ["地区", "金额", ""]);
  assert.deepEqual(names(5), ["地区", "金额", "金额 (2)"]);
  // Two header rows: a name of its own keeps the column, data or not.
  assert.deepEqual([...call("buildHeaderNames", [["地区", "金额", null], [null, "上年", "本年"], ["甲", 1, null]], merges, 0, 2, (column) => `列 ${column}`)], ["地区", "金额 上年", "金额 本年"]);
});

test("v4.5.0 hint: numbers as names over much smaller ones are names; a row of data as the header is still told", async () => {
  const scope = headerScope();
  await openFile(scope, "a.csv", "样品,100,200,500\nA,0.1,0.2,0.5\nB,0.2,0.3,0.4\nC,0.1,0.4,0.5\n");
  assert.equal(hintOf(scope), null);
  const data = headerScope();
  await openFile(data, "a.csv", headerFixture("no-header.csv"));
  assert.equal(hintOf(data)[0], "第 1 行看起来是数据，不是表头。");
});
