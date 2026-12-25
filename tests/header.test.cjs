// 选表头：规则（header.js），按选的表头读，选表头的面板，侧栏的“改”和提醒，空格行，编码。
const { test, assert, fs, path, createScriptContext, createExcelContext, XLSX, Papa } = require("./helpers.cjs");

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
    const skip = ["keptSource", "headerDetection", "headerRows", "importStatus", "sourceFileName", "analysisCompletedAt", "activeImportId"];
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
