// 不用改：记哪一处、什么时候算数、合计行、已处理、提示条和“按数字读”、一起改、逐处跳转条。
const {
  test, assert, XLSX, put, importCsvFile, importWorkbookFile, importRepoFile, importCheckupFixture, textOf, htmlText, isHidden,
  JUMP_FILES, v410Page, withFakeDataCells, switchLanguage, checkupClick, statisticsText, openStatistics, v403, v404Change, v408Downloads, v410Wait, Papa, findingsOf, repoFile
} = require("./helpers.cjs");

const ROWS = "编号,日期,城市,金额\n1,2025-01-03,上海,10\n2,2025-01-04,北京,N/A\n3,2025/1/5,上海,30\n4,2025-01-06,上海 ,40\n5,2025-01-07,北京,约50\n5,2025-01-07,北京,60\n7,2025-01-08,广州,70\n7,2025-01-08,广州,70\n8,2025-01-09,上海,80\n9,2025-01-10,北京,90\n10,2025-01-11,上海,100\n";
// The places of a card now: [file row, column]; [] without a card.
const placesOf = (scope, kind) => v403(scope, `(state.checkupSummary.kinds.find((item) => item.kind === "${kind}")?.cells || []).map(({ index, field }) => [checkupLineOf(index), field])`);
const kindsOf = (scope) => v403(scope, "state.checkupSummary.kinds.map((item) => item.kind)");
const change = (scope, index, field, value) => scope.evaluate(v404Change([{ index, field, value }]));
const keep = (scope, kind) => checkupClick(scope, { checkupAction: "keep", checkupKind: kind });
const undo = (scope) => scope.evaluate("undoTableStep()");
const open = (text = ROWS, name = "t.csv") => importCsvFile(text, name);

// ---- What is recorded, and when it counts ----

test("v4.3.0 (口径二 1) the cell kinds: a cell and its text then, spaces too; another text is reported, the old one back is quiet", async () => {
  for (const [kind, index, field, before, after, reportedAs] of [
    ["placeholder", 1, "金额", "N/A", "N/A ", "placeholder"], ["conversion", 4, "金额", "约50", "约51", "conversion"],
    ["dateStyle", 2, "日期", "2025/1/5", "2025/1/6", "dateStyle"], ["lookAlike", 3, "城市", "上海 ", " 上海", "lookAlike"]
  ]) {
    const scope = await open();
    assert.deepEqual(placesOf(scope, kind), [[index + 2, field]], kind);
    keep(scope, kind);
    assert.deepEqual(placesOf(scope, kind), [], kind);
    change(scope, index, field, after);
    assert.deepEqual(placesOf(scope, reportedAs), [[index + 2, field]], `${kind}: ${after}`);
    change(scope, index, field, before);
    assert.deepEqual(placesOf(scope, kind), [], `${kind}: typed back`);
    undo(scope);
    assert.deepEqual(placesOf(scope, reportedAs), [[index + 2, field]], kind);
    undo(scope);
    assert.deepEqual(placesOf(scope, kind), [], `${kind}: undone`);
  }
});

test("v4.3.0 (口径二 1) formula errors: a cell and its error", async () => {
  const worksheet = XLSX.utils.aoa_to_sheet([["名称", "金额", "数量"], ["甲", 1, 1], ["乙", 2, 2], ["丙", 3, 3]]);
  worksheet.B3 = { t: "e", v: 7 };
  worksheet.C4 = { t: "e", v: 42 };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "S");
  const scope = await importWorkbookFile(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }), "f.xlsx");
  assert.deepEqual(placesOf(scope, "formulaError"), [[3, "金额"], [4, "数量"]]);
  scope.evaluate('keepPlaces("formulaError", [{ index: 1, field: "金额" }])');
  assert.deepEqual(placesOf(scope, "formulaError"), [[4, "数量"]]);
  assert.deepEqual(v403(scope, "[...getKeptRecords('formulaError', '金额')]"), [[1, "#DIV/0!"]]);
  // Another error in the same cell is not the one kept.
  scope.evaluate("state.sourceFormulaErrors.get(state.rows[1])['金额'] = '#N/A'; refreshCheckupSummary()");
  assert.deepEqual(placesOf(scope, "formulaError"), [[3, "金额"], [4, "数量"]]);
});

test("v4.3.0 (口径二 1) repeated rows: a whole group; one row of it asked keeps them all, a fourth copy pasted reports all four", async () => {
  const scope = await open("a,b\n1,x\n1,x\n1,x\n2,y\n2,y\n3,z\n4,w\n");
  scope.evaluate('keepPlaces("duplicateRows", [{ index: 1, field: null }])');
  assert.deepEqual(placesOf(scope, "duplicateRows"), [[5, null], [6, null]], "the group of rows 2 to 4 is quiet, the other is not");
  scope.evaluate('applyTableStep({ kind: "cells", source: "paste", cells: [{ index: 5, field: "a", value: "1" }, { index: 5, field: "b", value: "x" }] })');
  assert.deepEqual(placesOf(scope, "duplicateRows").map(([line]) => line).sort((a, b) => a - b), [2, 3, 4, 5, 6, 7]);
  undo(scope);
  assert.deepEqual(placesOf(scope, "duplicateRows"), [[5, null], [6, null]]);
  // 重新提醒 for one row of it: the whole group too.
  scope.evaluate('remindPlaces("duplicateRows", [{ index: 2, field: null }])');
  assert.deepEqual(placesOf(scope, "duplicateRows").map(([line]) => line).sort((a, b) => a - b), [2, 3, 4, 5, 6]);
});

test("v4.3.0 (口径二 1) a suspected total: the row and its label only; other numbers in the row do not matter", async () => {
  const scope = await open("名称,金额\n甲,10\n乙,20\n丙,30\n合计,60\n");
  keep(scope, "suspectedTotal");
  assert.deepEqual([placesOf(scope, "suspectedTotal"), v403(scope, "state.keptTotals")], [[], [3]]);
  change(scope, 3, "金额", "61");
  assert.deepEqual(v403(scope, "state.keptTotals"), [3]);
  change(scope, 3, "名称", "总计");
  assert.deepEqual(v403(scope, "state.keptTotals"), [], "another label is another content");
});

test("v4.3.0 (口径二 1) a reading issue: the row, whatever its content; a changed row has none any more, undone it is quiet again", async () => {
  const scope = await open("名,额,备注\nA,1,x\nB\nC\nD,4,x\nE,5,y\n");
  assert.deepEqual(placesOf(scope, "parseWarnings"), [[3, null], [4, null]]);
  scope.evaluate('keepPlaces("parseWarnings", [{ index: 1, field: null }])');
  assert.deepEqual(placesOf(scope, "parseWarnings"), [[4, null]]);
  change(scope, 1, "额", "2");
  undo(scope);
  assert.deepEqual(placesOf(scope, "parseWarnings"), [[4, null]]);
  assert.match(htmlText(scope, "checkupHandled"), /^不用改：读取时有疑问 1 处/);
});

test("v4.3.0 (口径二 1) the records are kept by kind: a repeated row kept is still reported for its blank-like cells and its dates", async () => {
  const scope = await open("编号,日期,金额\n1,2025-01-03,10\n2,2025/1/4,N/A\n2,2025/1/4,N/A\n3,2025-01-05,30\n4,2025-01-06,40\n5,2025-01-07,50\n6,2025-01-08,60\n7,2025-01-09,70\n");
  const cells = [placesOf(scope, "placeholder"), placesOf(scope, "dateStyle")];
  assert.deepEqual(cells, [[[3, "金额"], [4, "金额"]], [[3, "日期"], [4, "日期"]]]);
  keep(scope, "duplicateRows");
  assert.deepEqual([placesOf(scope, "duplicateRows"), placesOf(scope, "placeholder"), placesOf(scope, "dateStyle")], [[], ...cells]);
  keep(scope, "placeholder");
  assert.deepEqual([placesOf(scope, "placeholder"), placesOf(scope, "dateStyle")], [[], cells[1]]);
});

test("v4.3.0 (口径二 1) a cell kept with two texts is quiet with either; the other cell of its row, and another kind of the same cell, are not", async () => {
  const scope = await open(ROWS.replace("5,2025-01-07,北京,60", "5,2025-01-07,N/A,60").replace("2,2025-01-04,北京,N/A", "2,2025-01-04,N/A,N/A"));
  assert.deepEqual(placesOf(scope, "placeholder"), [[3, "城市"], [7, "城市"], [3, "金额"]]);
  scope.evaluate('keepPlaces("placeholder", [{ index: 1, field: "金额" }])');
  assert.deepEqual(placesOf(scope, "placeholder"), [[3, "城市"], [7, "城市"]]);
  change(scope, 1, "金额", "null");
  assert.equal(placesOf(scope, "placeholder").length, 3);
  scope.evaluate('keepPlaces("placeholder", [{ index: 1, field: "金额" }])');
  assert.equal(placesOf(scope, "placeholder").length, 2);
  undo(scope);
  assert.equal(placesOf(scope, "placeholder").length, 2, "the first text is still kept");
  // A date kept as 日期写法不统一 is a number not recognized once the column is read as numbers.
  keep(scope, "dateStyle");
  scope.evaluate('changeFieldType("日期", "numeric")');
  assert.ok(placesOf(scope, "conversion").some(([line, field]) => line === 4 && field === "日期"));
});

// One line per kind of place.
test("v4.3.0 (口径二 1) result 1: a kept N/A changed to 待定 is reported as a number not recognized; undone, quiet", async () => {
  const scope = await open();
  keep(scope, "placeholder");
  change(scope, 1, "金额", "待定");
  assert.deepEqual([placesOf(scope, "conversion"), placesOf(scope, "placeholder")], [[[3, "金额"], [6, "金额"]], []]);
  undo(scope);
  assert.deepEqual([placesOf(scope, "conversion"), placesOf(scope, "placeholder")], [[[6, "金额"]], []]);
});

test("v4.3.0 (口径二 1) result 2: another cell of the row changed: nothing", async () => {
  const scope = await open();
  keep(scope, "placeholder");
  change(scope, 1, "城市", "上海");
  assert.deepEqual(placesOf(scope, "placeholder"), []);
});

test("v4.3.0 (口径二 1) result 3: N/A typed into another cell: that one is reported", async () => {
  const scope = await open();
  keep(scope, "placeholder");
  change(scope, 9, "金额", "N/A");
  assert.deepEqual(placesOf(scope, "placeholder"), [[11, "金额"]]);
});

test("v4.3.0 (口径二 1) result 4: the row deleted and undone: quiet again, and in 已处理 again", async () => {
  const scope = await open();
  keep(scope, "placeholder");
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  // No record counts now: no line of it.
  assert.doesNotMatch(htmlText(scope, "checkupHandled"), /不用改/);
  undo(scope);
  assert.deepEqual(placesOf(scope, "placeholder"), []);
  assert.equal(htmlText(scope, "checkupHandled"), "不用改：像是空值的写法 1 处 表里还是原样，不再提醒 重新提醒");
});

test("v4.3.0 (口径二 1) result 5: the column's type changed and changed back: nothing", async () => {
  const scope = await open();
  keep(scope, "conversion");
  scope.evaluate('changeFieldType("金额", "category")');
  scope.evaluate('changeFieldType("金额", "numeric")');
  assert.deepEqual([placesOf(scope, "conversion"), placesOf(scope, "placeholder")], [[], [[3, "金额"]]]);
});

test("v4.3.0 (口径二 1) result 6: one of two repeated rows changed: no repeat; undone, quiet", async () => {
  const scope = await open();
  keep(scope, "duplicateRows");
  change(scope, 7, "金额", "71");
  assert.equal(scope.evaluate("state.duplicateRows"), 0);
  assert.deepEqual(placesOf(scope, "duplicateRows"), []);
  undo(scope);
  assert.equal(scope.evaluate("state.duplicateRows"), 1, "the quality check's number is a fact as before");
  assert.deepEqual(placesOf(scope, "duplicateRows"), []);
});

test("v4.3.0 (口径二 1 result 7, 二 4) a kept total and a changed amount: still kept and not counted, 写着合计 whose numbers do not add up is reported all the same, and nothing is said over the table", async () => {
  const scope = await open("名称,金额\n甲,10\n乙,20\n丙,30\n合计,60\n");
  keep(scope, "suspectedTotal");
  assert.deepEqual([v403(scope, "state.keptTotals"), findingsOf(scope)], [[3], []]);
  change(scope, 0, "金额", "11");
  assert.equal(scope.evaluate("state.suspectedTotals.length"), 0);
  assert.deepEqual([v403(scope, "state.keptTotals"), scope.evaluate("getIncludedRows().length"), statisticsSum(scope)], [[3], 3, 61]);
  assert.deepEqual(findingsOf(scope), ["labelMismatch: 第 5 行写着合计或小计 · 数字和上面的行对不上，统计没算它"]);
  assert.equal(scope.evaluate("dom.dataEditNotice.innerHTML"), "");
  assert.match(htmlText(scope, "checkupHandled"), /不用改：疑似合计 \/ 小计行 1 行/);
});

test("v4.3.0 (口径二 1) result 8: the label typed over: an ordinary row, counted", async () => {
  const scope = await open("名称,金额\n甲,10\n乙,20\n丙,30\n合计,60\n");
  keep(scope, "suspectedTotal");
  assert.equal(scope.evaluate("getIncludedRows().length"), 3);
  change(scope, 3, "名称", "丁");
  assert.deepEqual([v403(scope, "state.keptTotals"), scope.evaluate("getIncludedRows().length"), statisticsSum(scope)], [[], 4, 120]);
  undo(scope);
  assert.deepEqual([v403(scope, "state.keptTotals"), statisticsSum(scope)], [[3], 60]);
});
const statisticsSum = (scope, field = "金额") => scope.evaluate(`state.numericStats.find((item) => item.field === ${JSON.stringify(field)}).sum`);

// ---- Steps, undo, another file; waiting changes ----

test("v4.3.0 (口径二 3) 不用改 changes no cell, no type, no step, no list of the changes and asks nothing before another file; undo and redo leave it", async () => {
  const scope = await open();
  const facts = () => v403(scope, "[state.rows.map((row) => state.fields.map((field) => row[field])), state.profiles.map((item) => item.typeKey), state.editSteps.length, countEditChanges(), hasUnexportedChanges(), state.numericStats.map((item) => item.sum), qualityOf('duplicateRows')]");
  const before = facts();
  const rows = scope.evaluate("state.rows");
  for (const kind of kindsOf(scope)) keep(scope, kind);
  assert.deepEqual(kindsOf(scope), []);
  assert.deepEqual(facts(), before);
  assert.equal(scope.evaluate("state.rows") === rows, true);
  assert.equal(scope.evaluate("Boolean(undoTableStep())"), false, "nothing to undo");
  change(scope, 0, "金额", "11");
  undo(scope);
  scope.evaluate("redoTableStep()");
  assert.deepEqual([kindsOf(scope), scope.evaluate("countEditChanges()")], [[], 1]);
});

test("v4.3.0 (口径二 3) another file and another worksheet begin with nothing kept", async () => {
  const scope = await open();
  keep(scope, "suspectedTotal");
  keep(scope, "duplicateRows");
  assert.ok(scope.evaluate("state.keptPlaces.size") > 0);
  put(scope.context, "__again", (() => { const bytes = Buffer.from(ROWS); return { name: "t.csv", size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) }; })());
  await scope.evaluate("parseDataFile(__again)");
  assert.deepEqual([scope.evaluate("state.keptPlaces.size"), v403(scope, "state.keptTotals"), placesOf(scope, "duplicateRows").length, isHidden(scope, "checkupHandledSection")], [0, [], 2, true]);
});

test("v4.3.0 (口径二 2) while changes wait, 不用改 and 重新提醒 check them first and are not carried out", async () => {
  const scope = await open();
  scope.evaluate("shouldBatchEdits = () => true; window.requestAnimationFrame = (run) => { __later.push(run); }; setTimeout = (run) => { run(); }; var __later = []");
  change(scope, 0, "城市", "上海 ");
  keep(scope, "placeholder");
  assert.equal(scope.evaluate("state.keptPlaces.size"), 0);
  scope.evaluate("__later.splice(0).forEach((run) => run())");
  assert.deepEqual([scope.evaluate("state.recheckPending"), placesOf(scope, "lookAlike").length, scope.evaluate("state.keptPlaces.size")], [null, 2, 0]);
  keep(scope, "placeholder");
  assert.deepEqual(placesOf(scope, "placeholder"), []);
  change(scope, 0, "城市", "上海");
  assert.equal(scope.evaluate('remindPlaces("placeholder")'), false);
  assert.equal(scope.evaluate("state.keptPlaces.size"), 1);
});

// ---- The kept total rows ----

test("v4.3.0 (口径二 4, 三 5) the sample's total kept: 金额 sums to 123,440 again, the total's blanks and high value are no finding, the cards and the scope say so", async () => {
  const scope = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { language: "zh" });
  const findings = findingsOf(scope);
  assert.ok(findings.some((line) => line.includes("空值")) && findings.some((line) => line.includes("偏大")));
  keep(scope, "suspectedTotal");
  assert.equal(textOf(scope, "globalFilterSummary"), "41 行（另有 1 行合计不算进来）");
  const [amount] = v403(scope, 'state.numericStats.filter((item) => item.field === "金额").map((item) => [Math.round(item.sum), Math.round(item.mean), item.median, item.min, item.max])');
  assert.deepEqual(amount, [123440, 3086, 2840, 480, 7200]);
  openStatistics(scope);
  assert.match(statisticsText(scope, "金额"), /没算第 44 行“合计”，它写的也是 123,440/);
  assert.equal(findingsOf(scope).some((line) => /空值 6 个|偏大/.test(line)), false, JSON.stringify(findingsOf(scope)));
});

test("v4.3.0 (口径二 4, 四) kept total and repeated rows are in the cleaned table, CSV and Excel", async () => {
  const scope = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { language: "zh" });
  const downloads = v408Downloads(scope);
  keep(scope, "suspectedTotal");
  keep(scope, "duplicateRows");
  scope.evaluate('exportCleanedTable("csv")');
  scope.evaluate('exportCleanedTable("xlsx")');
  let files = [];
  await v410Wait(() => { downloads().then((list) => { files = list; }); return files.length === 2; }, "both files");
  const csv = Papa.parse(files[0].bytes.subarray(3).toString("utf8"), { skipEmptyLines: true }).data;
  assert.equal(csv.length, 43);
  assert.deepEqual([csv.at(-1)[0], csv.filter((row) => row[0] === "SO-1018").length], ["合计", 2]);
  const sheet = XLSX.utils.sheet_to_json(XLSX.read(files[1].bytes).Sheets[XLSX.read(files[1].bytes).SheetNames[0]], { header: 1 });
  assert.deepEqual([sheet.length, sheet.at(-1)[0]], [43, "合计"]);
});

test("v4.3.0 (口径二 4) 分区小计表 with its five totals kept: 销售额 801 for 2,403.2, the card counts them, nothing left about them", async () => {
  const scope = await importRepoFile("tests/fixtures/stage3/分区小计表.csv", { language: "zh" });
  const amount = () => v403(scope, 'state.numericStats.filter((item) => item.field === "销售额").map((item) => [Number(item.sum.toFixed(2)), Number(item.mean.toFixed(2))])')[0];
  assert.deepEqual(amount(), [2403.2, 171.66]);
  keep(scope, "suspectedTotal");
  assert.deepEqual(amount(), [801, 89]);
  assert.deepEqual([textOf(scope, "checkupToastText"), textOf(scope, "checkupToastNote")], ["5 行合计留在表里，导出也有", "统计不算它们，免得同一笔钱算两遍"]);
  openStatistics(scope);
  assert.match(statisticsText(scope, "销售额"), /没算 5 行合计/);
  assert.equal(scope.evaluate("buildCleanedTable().rows.length"), scope.evaluate("state.rows.length"));
  assert.deepEqual(placesOf(scope, "suspectedTotal"), []);
});

// ---- What goes quiet along ----

test("v4.3.0 (口径二 5) an ID repeated only by kept repeated rows is no 编号重复; another repeat of it is", async () => {
  const lines = Array.from({ length: 16 }, (_, at) => `B${String(at + 1).padStart(3, "0")},v${at}`);
  const scope = await open(`编号,值\n${[...lines, lines[2], lines[2], "B005,other"].join("\n")}\n`);
  const repeats = () => findingsOf(scope).filter((line) => line.includes("编号重复") || line.includes("重复"));
  const values = () => v403(scope, '(state.checkupOthers.filter((item) => item.kind === "idDuplicate")).map((item) => item.values)');
  assert.equal(repeats().length > 0, true);
  const [before] = values();
  keep(scope, "duplicateRows");
  assert.deepEqual([before, values()], [2, [1]]);
  undo(scope);
  change(scope, 18, "编号", "B099");
  assert.deepEqual(values(), [], "none left: no finding");
});

test("v4.3.0 (口径二 5) the statistics' line about repeated rows does not count the kept groups", async () => {
  const scope = await open();
  openStatistics(scope);
  const line = () => v403(scope, "countAnalysisContains()");
  const [, duplicates] = [null, line().duplicates];
  assert.equal(duplicates, 1);
  keep(scope, "duplicateRows");
  assert.equal(line().duplicates, 0);
});

test("v4.3.0 (口径二 5) a date or writing card with some places kept takes its samples and its sentence from the places left", async () => {
  const scope = await open("日期,城市,数\n2025-01-03,上海,1\n2025-01-04,上海,2\n2025-01-05,上海,3\n2025-01-06,上海,4\n2025/1/7,上海 ,5\n2025年1月8日, 上海,6\n2025-01-09,北京,7\n2025-01-10,上海,8\n2025-01-11,上海,9\n");
  const samples = (kind) => v403(scope, `buildCheckupCards().find((card) => card.kind === "${kind}").samples.map((item) => item.text)`);
  assert.deepEqual([samples("dateStyle"), samples("lookAlike")], [["2025/1/7", "2025年1月8日"], ["上海␣", "␣上海"]]);
  scope.evaluate('keepPlaces("dateStyle", [{ index: 4, field: "日期" }]); keepPlaces("lookAlike", [{ index: 4, field: "城市" }])');
  assert.deepEqual([samples("dateStyle"), samples("lookAlike")], [["2025年1月8日"], ["␣上海"]]);
  const card = htmlText(scope, "checkupCards");
  assert.doesNotMatch(card, /2025\/1\/7|上海␣/);
});

test("v4.3.0 (口径二 5) kept rows are in no card, bar, row count or list of problem rows, and the sidebar's dot goes", async () => {
  const scope = await open();
  const now = () => v403(scope, "[state.checkupSummary.rowCount, listProblemDataRows().length]");
  assert.deepEqual(now(), [6, 6]);
  keep(scope, "duplicateRows");
  assert.deepEqual(now(), [4, 4]);
  for (const kind of kindsOf(scope)) keep(scope, kind);
  assert.deepEqual(now(), [0, 0]);
  assert.match(htmlText(scope, "checkupTotal"), /^没有要处理的了 有 6 处你说过不用改$/);
  switchLanguage(scope, "en");
  assert.match(htmlText(scope, "checkupTotal"), /^Nothing left to handle You kept 6 places as they are$/);
  // Nothing kept: the words of before.
  const clean = await open("城市,数量\n北京,1\n上海,2\n广州,3\n");
  assert.doesNotMatch(htmlText(clean, "checkupTotal"), /没有要处理的了|不用改/);
});

// ---- The toast, and 按数字读 ----

test("v4.3.0 查过的项目 does not say all numbers or dates are read while a kept spelling of blanks is in a number or date column", async () => {
  const listed = async (columns) => {
    const scope = await open(tableOf(columns));
    keep(scope, "placeholder");
    assert.equal(isHidden(scope, "checkupChecked"), false);
    return htmlText(scope, "checkupCheckedList");
  };
  const nine = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  assert.doesNotMatch(await listed({ 名: NAMES, 数: [...nine, "N/A"] }), /读得出/);
  assert.doesNotMatch(await listed({ 名: NAMES, 日: [...DAYS.slice(0, 7), "2025-01-08", "2025-01-09", "N/A"] }), /读得出/);
  // In a text column the numbers are all read.
  assert.match(await listed({ 名: [...NAMES.slice(0, 9), "N/A"], 数: [...nine, "10"] }), /数字都读得出/);
});

const TEN = ["1", "2", "3", "4", "5", "6", "7", "--", "--", "--"];
const DAYS = ["2025-01-01", "2025-01-02", "2025-01-03", "2025-01-04", "2025-01-05", "2025-01-06", "2025-01-07", "N/A", "N/A", "N/A"];
const tableOf = (columns) => [Object.keys(columns).join(","), ...Array.from({ length: 10 }, (_, row) => Object.values(columns).map((values) => values[row]).join(","))].join("\n") + "\n";
const NAMES = "甲乙丙丁戊己庚辛壬癸".split("");
const said = (scope) => [textOf(scope, "checkupToastText"), textOf(scope, "checkupToastNote"), isHidden(scope, "checkupToastRead") ? "" : textOf(scope, "checkupToastRead")];

test("v4.3.0 (口径三 2) the column reads as text because of the kept --: the gray words and 按数字读; pressed, it is read as numbers and -- is not reported again as not recognized", async () => {
  const scope = await open(tableOf({ 名: NAMES, win_odds: TEN }));
  assert.equal(v403(scope, "getFieldProfile('win_odds').typeKey"), "category");
  keep(scope, "placeholder");
  assert.deepEqual(said(scope), ["“--”3 处不再提醒，表里还是原样", "「win_odds」里 -- 太多，这一列现在按文字读，统计里没有合计和平均", "按数字读"]);
  switchLanguage(scope, "en");
  assert.deepEqual(said(scope), ["“--”: 3 places kept as they are. No more reminders", "“win_odds” has so many -- that it reads as text now, so the statistics have no totals or averages", "Read as numbers"]);
  switchLanguage(scope, "zh");
  scope.evaluate("handleCheckupToastRead()");
  assert.deepEqual([v403(scope, "getFieldProfile('win_odds').typeKey"), statisticsSum(scope, "win_odds"), kindsOf(scope)], ["numeric", 28, []]);
  assert.equal(scope.evaluate("state.rows[7].win_odds"), "--");
  // 改回文字 in the same place.
  assert.match(said(scope)[0], /「win_odds」/);
  assert.equal(said(scope)[2], "改回文字");
  scope.evaluate("handleCheckupToastRead()");
  assert.deepEqual([v403(scope, "getFieldProfile('win_odds').typeKey"), kindsOf(scope)], ["category", []]);
});

const scopeCells = (scope, cells) => scope.evaluate(v404Change(cells.map(([index, value]) => ({ index, field: "v", value }))));

test("v4.5.0 toast: after 按数字读 or a type changed, another change ends the old sentence; it is not back on the page, nor after a language switch", async () => {
  const start = async () => {
    const scope = await open(tableOf({ 名: NAMES, win_odds: TEN, 备注: NAMES }));
    keep(scope, "placeholder");
    scope.evaluate("handleCheckupToastRead()");
    assert.match(said(scope)[0], /^「win_odds」/);
    return scope;
  };
  const gone = ["", "", ""];
  // Left for another page: the sentence ends there.
  const left = await start();
  left.evaluate('showModule("dataSection"); showModule("overviewSection")');
  assert.deepEqual(said(left), gone);
  switchLanguage(left, "en");
  assert.deepEqual(said(left), gone, "a language switch does not write it again");
  // A cell changed, a row deleted, a step undone, 不用改 in the table.
  const others = [
    'applyTableStep({ kind: "cells", cells: [{ index: 0, field: "备注", value: "x" }] })',
    'applyTableStep({ kind: "deleteRows", rows: [2] })',
    'applyTableStep({ kind: "cells", cells: [{ index: 0, field: "备注", value: "x" }] }); undoTableStep()',
    'changeFieldType("备注", "ignore", { place: "data" })'
  ];
  for (const code of others) {
    const away = await start();
    away.evaluate(`showModule("dataSection"); ${code}; showModule("overviewSection")`);
    assert.deepEqual(said(away), gone, code);
    // Without leaving the page either.
    const here = await start();
    here.evaluate(code);
    assert.deepEqual(said(here), gone, code);
  }
  // The sidebar's own sentence takes the place of the toast, whatever the toast said.
  const kept = await open(tableOf({ 名: NAMES, win_odds: TEN, 备注: NAMES }));
  keep(kept, "placeholder");
  assert.match(said(kept)[0], /不再提醒/);
  kept.evaluate('changeFieldType("备注", "ignore")');
  assert.deepEqual(said(kept), gone);
  assert.match(kept.elements.get("sidebarTypeNotice").innerHTML, /「备注」/);
  // A type changed on the toast is still said there.
  const again = await start();
  again.evaluate("handleCheckupToastRead()");
  assert.match(said(again)[0], /「win_odds」/);
});

test("v4.3.0 (口径三 2) without any one of the three conditions there is no such sentence and no button", async () => {
  const quiet = (scope, name) => assert.deepEqual(said(scope).slice(1), ["", ""], name);
  // Not text now: too few -- to matter.
  const numeric = await open(tableOf({ 名: NAMES, v: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "--"] }));
  assert.equal(v403(numeric, "getFieldProfile('v').typeKey"), "numeric");
  keep(numeric, "placeholder");
  quiet(numeric, "a number column");
  // The user said it is text (every other value is a number: without the hand it would be one).
  const manual = await open(tableOf({ 名: NAMES, v: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "--"] }));
  manual.evaluate('changeFieldType("v", "category")');
  keep(manual, "placeholder");
  quiet(manual, "set by hand");
  // Still set by hand after changes that would make it text without the hand.
  scopeCells(manual, [[0, "--"], [1, "--"]]);
  assert.equal(v403(manual, "getFieldProfile('v').inferredTypeKey"), "category");
  keep(manual, "placeholder");
  quiet(manual, "set by hand, then changed");
  // Without the -- it is text too.
  const words = await open(tableOf({ 名: NAMES, v: ["1", "2", "a", "b", "c", "d", "7", "--", "--", "--"] }));
  keep(words, "placeholder");
  assert.match(said(words)[0], /不再提醒/);
  quiet(words, "words");
  // Another card says no such thing either.
  const other = await open(tableOf({ 名: NAMES, v: TEN, 城: ["上海", "上海", "上海", "上海 ", "北京", "北京", "北京", "北京", "北京", "北京"] }));
  keep(other, "lookAlike");
  quiet(other, "another kind");
});

test("v4.3.0 (口径三 2) a date column says 起止日期 and 按日期读; several columns are read at once, in one rebuild, and go back at once", async () => {
  const day = await open(tableOf({ 名: NAMES, 日: DAYS }));
  keep(day, "placeholder");
  assert.deepEqual(said(day).slice(1), ["「日」里 N/A 太多，这一列现在按文字读，统计里没有起止日期", "按日期读"]);
  day.evaluate("handleCheckupToastRead()");
  assert.equal(v403(day, "getFieldProfile('日').typeKey"), "date");
  const two = await open(tableOf({ 名: NAMES, a: TEN, b: TEN }));
  keep(two, "placeholder");
  assert.deepEqual(said(two).slice(1), ["「a」等 2 列里 -- 太多，这几列现在按文字读，统计里没有合计和平均", "这 2 列按数字读"]);
  const mixed = await open(tableOf({ 名: NAMES, a: TEN, 日: DAYS, b: TEN }));
  keep(mixed, "placeholder");
  assert.deepEqual(said(mixed).slice(1), ["「a」等 3 列里 -- 太多，这几列现在按文字读，统计里没有合计、平均和起止日期", "这 3 列按数字或日期读"]);
  switchLanguage(mixed, "en");
  assert.deepEqual(said(mixed).slice(1), ["3 columns, “a” among them, have so many -- that they read as text now, so the statistics have no totals, averages or first and last dates", "Read these 3 columns as numbers or dates"]);
  switchLanguage(mixed, "zh");
  mixed.evaluate("var __rebuilds = 0; (() => { const real = rebuildAnalysisFromProfiles; rebuildAnalysisFromProfiles = (...args) => { __rebuilds += 1; return real(...args); }; })()");
  const types = () => v403(mixed, "['a', '日', 'b'].map((field) => getFieldProfile(field).typeKey)");
  mixed.evaluate("handleCheckupToastRead()");
  assert.deepEqual([types(), mixed.evaluate("__rebuilds")], [["numeric", "date", "numeric"], 1]);
  assert.equal(said(mixed)[0].includes("3 列"), true, said(mixed)[0]);
  mixed.evaluate("handleCheckupToastRead()");
  assert.deepEqual([types(), mixed.evaluate("__rebuilds")], [["category", "category", "category"], 2]);
});

test("v4.3.0 (口径三 2) 重新提醒 on the toast takes back that click only; the button of 已处理 the whole kind", async () => {
  const scope = await open(tableOf({ 名: NAMES, a: TEN }));
  scope.evaluate('keepPlaces("placeholder", [{ index: 7, field: "a" }])');
  keep(scope, "placeholder");
  assert.equal(said(scope)[0], "“--”2 处不再提醒，表里还是原样");
  scope.evaluate("handleCheckupToastRemind()");
  assert.deepEqual([placesOf(scope, "placeholder"), said(scope)[0]], [[[9, "a"], [10, "a"]].map(([line, field]) => [line + 1, field]), "像是空值的写法 2 处会重新提醒"]);
  keep(scope, "placeholder");
  scope.evaluate('handleCheckupHandledClick({ target: { closest: () => ({ dataset: { checkupRemind: "placeholder" } }) } })');
  assert.equal(placesOf(scope, "placeholder").length, 3);
  assert.equal(isHidden(scope, "checkupHandledSection"), true);
});

test("v4.3.0 (口径三 1) every card has 不用改 last, 读取时有疑问 without 一起改…, with a label that names the kind; no arrow in the style", async () => {
  const scope = await importCheckupFixture("messy.csv");
  const cards = [...scope.elements.get("checkupCards").innerHTML.matchAll(/data-kind="(\w+)">[\s\S]*?<div class="checkup-card-foot">([\s\S]*?)<\/div>/g)].map(([, kind, foot]) => [kind, [...foot.matchAll(/data-checkup-action="(\w+)"[^>]*aria-label="([^"]+)">([^<]+)</g)].map((match) => match.slice(1))]);
  assert.equal(cards.length, 6);
  for (const [kind, buttons] of cards) {
    const name = scope.evaluate(`Lpick(CHECKUP_KIND_NAMES.${kind})`);
    assert.deepEqual(buttons.at(-1), ["keep", `不用改：${name}`, "不用改"], kind);
    assert.deepEqual(buttons.map(([action]) => action), kind === "parseWarnings" ? ["view", "keep"] : ["open", "batch", "keep"], kind);
  }
  assert.doesNotMatch(repoFile("style.css"), /\.checkup-action(?::hover)?::after/);
});

test("v4.3.0 messy.csv: each card kept in turn takes its places out of the checkup and leaves every other card as it was", async () => {
  const scope = await importCheckupFixture("messy.csv");
  const all = Object.fromEntries(kindsOf(scope).map((kind) => [kind, placesOf(scope, kind)]));
  for (const kind of Object.keys(all)) {
    keep(scope, kind);
    delete all[kind];
    assert.deepEqual(Object.fromEntries(kindsOf(scope).map((item) => [item, placesOf(scope, item)])), all, kind);
  }
  scope.evaluate("CHECKUP_KINDS.forEach((kind) => remindPlaces(kind))");
  assert.equal(scope.evaluate("state.checkupSummary.rowCount"), 73);
});

// ---- 一起改… leaves what is kept alone ----

const BATCH_ROWS = "编号,日期,城市,金额\n1,2025-01-03,上海,10\n2,2025-01-04,北京,N/A\n3,2025/1/5,上海,N/A\n4,2025/1/6,上海 ,N/A\n5,2025/1/7,上海 ,约50\n6,2025-01-08,上海 ,约60\n7,2025-01-09,上海,约70\n8,2025-01-10,北京,80\n9,2025-01-11,上海,90\n10,2025-01-12,北京,100\n11,2025-01-13,北京,110\n12,2025-01-14,上海,120\n13,2025-01-15,北京,130\n14,2025-01-16,上海,140\n15,2025-01-17,北京,150\n"
  + Array.from({ length: 27 }, (_, i) => `${i + 16},2025-02-${String(i + 1).padStart(2, "0")},${i % 2 ? "上海" : "北京"},${i + 90}\n`).join("");
const press = (page, id, event) => page.fire(id, "click", event);
const jump = (page) => ({ at: v403(page, "state.dataJump && state.dataJump.items.length ? [checkupLineOf(state.dataJump.items[state.dataJump.position].index), state.dataJump.items[state.dataJump.position].field] : null"), count: page.evaluate("state.dataJump ? state.dataJump.items.length : -1") });
const line = (page) => (isHidden(page, "dataJumpKept") ? "" : textOf(page, "dataJumpKeptText"));
const tableRows = (page) => v403(page, "getCurrentTable().rows.map((row, index) => (getCurrentTable().isDeleted(index) ? null : state.fields.map((field) => row[field])))");
// The open panel with every row ticked: { count (the cells its rows say), said (its sentence), rows }.
const tickAll = (page) => v403(page, `(() => {
  const batch = state.dataBatch;
  batch.panel.rows.forEach((row) => { batch.choices[row.id] = { ...batch.choices[row.id], checked: true }; });
  computeDataBatch();
  renderDataBatch();
  return { count: countBatchChoice(batch.panel, batch.choices), said: dom.dataBatchSummary.textContent, preview: batch.kind === "duplicateRows" || batch.kind === "suspectedTotal" ? batch.deleting.size : [...batch.preview.values()].reduce((sum, fields) => sum + fields.size, 0) };
})()`);
const stepPlaces = (page) => v403(page, "(({ cells, rows }) => (cells ? cells.map(({ index, field }) => [checkupLineOf(index), field]) : rows.map((index) => [index + 2, null])))(state.editSteps[state.editPosition - 1])");

function buildErrorBook() {
  const worksheet = XLSX.utils.aoa_to_sheet([["名称", "金额", "数量"], ["甲", 1, 1], ["乙", 2, 2], ["丙", 3, 3], ["丁", 4, 4]]);
  worksheet.B3 = { t: "e", v: 7 };
  worksheet.C4 = { t: "e", v: 42 };
  worksheet.B5 = { t: "e", v: 7 };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "S");
  return workbook;
}

test("v4.3.0 (口径二 6) the five kinds of cells: one place kept from the bar, then 一起改…: it stays, the others change, as many as the panel says; undo and redo give the same tables", async () => {
  for (const kind of ["placeholder", "conversion", "dateStyle", "lookAlike", "formulaError"]) {
    // The panel of what is not a number has the N/A cells too, unticked: none of them here.
    const page = await v410Page({ text: kind === "conversion" ? BATCH_ROWS.replaceAll("N/A", "15") : BATCH_ROWS });
    if (kind === "formulaError") {
      const bytes = Buffer.from(XLSX.write(buildErrorBook(), { type: "buffer", bookType: "xlsx" }));
      put(page.context, "__book", { name: "f.xlsx", size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) });
      await page.evaluate("parseDataFile(__book)");
    }
    const all = placesOf(page, kind);
    assert.ok(all.length >= 3, `${kind}: ${all.length}`);
    page.evaluate(`openDataJump({ cardKind: "${kind}" })`);
    press(page, "dataJumpKeep");
    const left = placesOf(page, kind);
    assert.deepEqual(left, all.slice(1), kind);
    const before = tableRows(page);
    checkupClick(page, { checkupAction: "batch", checkupKind: kind });
    const panel = tickAll(page);
    assert.deepEqual([panel.count, panel.preview, panel.said], [left.length, left.length, `将改 ${left.length} 格，算一步，可以撤销。`], kind);
    assert.equal(v403(page, "state.dataBatch.panel.rows.every((row) => row.count > 0 && row.count === row.cells.length)"), true, kind);
    press(page, "dataBatchApply");
    const inOrder = (places) => places.map(String).sort();
    assert.deepEqual(inOrder(stepPlaces(page)), inOrder(left), kind);
    const after = tableRows(page);
    const [keptLine, keptField] = all[0];
    const column = v403(page, `state.fields.indexOf(${JSON.stringify(keptField)})`);
    assert.equal(after[keptLine - 2][column], before[keptLine - 2][column], kind);
    assert.deepEqual(placesOf(page, kind), [], kind);
    page.evaluate("undoTableStep()");
    assert.deepEqual([tableRows(page), placesOf(page, kind)], [before, left], kind);
    page.evaluate("redoTableStep()");
    assert.deepEqual([tableRows(page), placesOf(page, kind)], [after, []], kind);
  }
});

test("v4.3.0 (口径二 6) the two kinds of rows: the kept group and the kept total stay, the others are deleted; undo and redo give the same tables", async () => {
  for (const [kind, text, going] of [
    ["duplicateRows", "a,b\n1,x\n1,x\n2,y\n2,y\n2,y\n3,z\n3,z\n4,w\n", [5, 6, 8]],
    ["suspectedTotal", "名称,金额\na,1\nb,2\n小计,3\nc,4\nd,5\n小计,9\n合计,12\n", [7, 8]]
  ]) {
    const page = await v410Page({ text });
    const before = tableRows(page);
    page.evaluate(`openDataJump({ cardKind: "${kind}" })`);
    press(page, "dataJumpKeep");
    checkupClick(page, { checkupAction: "batch", checkupKind: kind });
    const panel = tickAll(page);
    assert.deepEqual([panel.count, panel.preview, panel.said], [going.length, going.length, `将删除 ${going.length} 行，算一步，可以撤销。`], kind);
    press(page, "dataBatchApply");
    assert.deepEqual(stepPlaces(page), going.map((row) => [row, null]), kind);
    const after = tableRows(page);
    assert.deepEqual(after, before.map((row, index) => (going.includes(index + 2) ? null : row)), kind);
    page.evaluate("undoTableStep()");
    assert.deepEqual(tableRows(page), before, kind);
    page.evaluate("redoTableStep()");
    assert.deepEqual(tableRows(page), after, kind);
    assert.deepEqual(placesOf(page, kind), [], kind);
  }
});

test("v4.3.0 (口径二 6) no cell of a kept total row is changed, whatever the panel; its rule says nothing about it", async () => {
  const text = `店,日期,金额,备注\n东城,2025-01-01,10,N/A\n东城 ,2025-01-02,20,好\n东城,2025/1/3,N/A,好\n西城,2025-01-04,30,NULL\n西城,2025-01-05,abc,好\n${Array.from({ length: 14 }, (_, i) => `西城,2025-01-${i + 10},10,好\n`).join("")}合计 ,2025/1/28,200,N/A\n`;
  const page = await v410Page({ text });
  assert.deepEqual(placesOf(page, "suspectedTotal"), [[21, null]]);
  assert.ok(placesOf(page, "placeholder").some(([row]) => row === 21));
  keep(page, "suspectedTotal");
  for (const kind of ["placeholder", "dateStyle", "lookAlike", "conversion"]) {
    checkupClick(page, { checkupAction: "batch", checkupKind: kind });
    const panel = tickAll(page);
    assert.ok(panel.count > 0, kind);
    assert.doesNotMatch(panel.said, /合计行/, kind);
    press(page, "dataBatchApply");
    assert.equal(stepPlaces(page).length, panel.count, kind);
    assert.ok(stepPlaces(page).every(([row]) => row !== 21), kind);
    assert.deepEqual(tableRows(page)[19], ["合计 ", "2025/1/28", "200", "N/A"], kind);
    page.evaluate("undoTableStep()");
  }
  assert.deepEqual(v403(page, 'buildRuleStepInput("batch", { v: 1, kind: "placeholder", field: "备注", keys: [{ key: "N/A", to: "" }] }, createKeptCheck("placeholder"))'),
    { kind: "cells", source: "batch", rule: { v: 1, kind: "placeholder", field: "备注", keys: [{ key: "N/A", to: "" }] }, cells: [{ index: 0, field: "备注", value: "" }] });
});

test("v4.3.0 (口径二 6) 查找替换, 统一写法, 填充 and a paste change what is kept as well, and the first three say how many of the cells are in kept total rows", async () => {
  const text = "店,金额,备注\n东城 ,\"1,000\",N/A\n东城,20,\n东城,30,好\n合计 ,\"1,050\",N/A\n";
  const page = await v410Page({ text });
  assert.deepEqual(kindsOf(page), ["suspectedTotal", "placeholder", "lookAlike"]);
  ["suspectedTotal", "placeholder", "lookAlike"].forEach((kind) => keep(page, kind));
  assert.deepEqual(kindsOf(page), []);
  page.evaluate('openDataBatch("replace", { module: "dataSection", field: "备注" })');
  page.evaluate('state.dataBatch.choices.replace = { find: "N/A", with: "无", all: false, whole: true, matchCase: false }; computeDataBatch(); renderDataBatchFoot()');
  assert.equal(textOf(page, "dataBatchSummary"), "找到 2 格（其中 1 格在不进统计的合计行里），替换算一步，可以撤销。");
  press(page, "dataBatchApply");
  assert.deepEqual(stepPlaces(page), [[2, "备注"], [5, "备注"]]);
  page.evaluate("undoTableStep()");
  page.evaluate('openDataBatch("standardize", { module: "dataSection", field: null })');
  assert.equal(textOf(page, "dataBatchSummary"), "将改 4 格（其中 2 格在不进统计的合计行里），算一步，可以撤销。");
  press(page, "dataBatchApply");
  assert.deepEqual(stepPlaces(page), [[2, "店"], [2, "金额"], [5, "店"], [5, "金额"]]);
  page.evaluate("undoTableStep()");
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 3, field: "备注", value: "" }] })');
  page.evaluate('openDataBatch("fillDown", { module: "dataSection", field: "备注" })');
  assert.equal(textOf(page, "dataBatchSummary"), "将填 2 格（其中 1 格在不进统计的合计行里），算一步，可以撤销。");
  page.evaluate("closeDataBatch()");
  assert.equal(page.evaluate('applyTableStep({ kind: "cells", source: "paste", cells: [{ index: 0, field: "店", value: "x" }] }).cells.length'), 1);
});

test("v4.3.0 (口径二 6) a cell kept on one card is not in another card's panel, unless that card reports it", async () => {
  const text = `编号,金额\n${Array.from({ length: 20 }, (_, i) => `${i + 1},${i + 10}`).join("\n")}\n21,N/A\n22,N/A\n23,x\n`;
  const page = await v410Page({ text });
  assert.deepEqual([placesOf(page, "placeholder"), placesOf(page, "conversion")], [[[22, "金额"], [23, "金额"]], [[24, "金额"]]]);
  page.evaluate('openDataJump({ cardKind: "placeholder" })');
  press(page, "dataJumpKeep");
  checkupClick(page, { checkupAction: "batch", checkupKind: "conversion" });
  assert.deepEqual(v403(page, "state.dataBatch.panel.rows.map((row) => [row.text, row.cells.map((cell) => cell.index + 2)])"), [["N/A", [23]], ["x", [24]]]);
  page.evaluate("closeDataBatch()");
  // Kept as not a number, then the column is read as text, where the spaces make another writing: that card has it.
  const stores = await v410Page({ text: `编号,店\n${Array.from({ length: 6 }, (_, i) => `${i + 1},东城`).join("\n")}\n7,东城 \n` });
  stores.evaluate('changeFieldType("店", "numeric")');
  keep(stores, "conversion");
  stores.evaluate('changeFieldType("店", "category")');
  assert.deepEqual(placesOf(stores, "lookAlike"), [[8, "店"]]);
  checkupClick(stores, { checkupAction: "batch", checkupKind: "lookAlike" });
  press(stores, "dataBatchApply");
  assert.deepEqual(stepPlaces(stores), [[8, "店"]]);
});

test("v4.3.0 (口径二 6) a row of the panel of writings names only the writings it changes, whichever is chosen; a style of dates all kept has no row", async () => {
  const text = "编号,店,日期\n1,Abc,2025-01-01\n2,Abc,2025-01-02\n3,Abc,2025-01-03\n4,ABC,2025/1/4\n5,ABC,2025-01-05\n6,abc,2025年1月6日\n7,Xyz,2025-01-07\n8,Xyz,2025-01-08\n";
  const page = await v410Page({ text });
  page.evaluate('keepPlaces("lookAlike", [{ index: 5, field: "店" }])');
  checkupClick(page, { checkupAction: "batch", checkupKind: "lookAlike" });
  const row = () => v403(page, "[describeDataBatchWriting(state.dataBatch, state.dataBatch.panel.rows[0], getDataAreaRows()), listBatchRowCells(state.dataBatch.panel, state.dataBatch.panel.rows[0], state.dataBatch.choices).map((cell) => cell.index + 2)]");
  assert.deepEqual(row(), ["ABC", [5, 6]]);
  page.evaluate('state.dataBatch.choices[state.dataBatch.panel.rows[0].id] = { to: "abc" }; computeDataBatch()');
  assert.deepEqual(row(), ["Abc、ABC", [2, 3, 4, 5, 6]]);
  assert.deepEqual(v403(page, "state.dataBatch.input.cells.map((cell) => cell.index + 2)"), [2, 3, 4, 5, 6]);
  page.evaluate("closeDataBatch()");
  page.evaluate('remindPlaces("lookAlike"); keepPlaces("lookAlike", [{ index: 3, field: "店" }])');
  checkupClick(page, { checkupAction: "batch", checkupKind: "lookAlike" });
  assert.deepEqual(row(), ["ABC、abc", [6, 7]]);
  page.evaluate('state.dataBatch.choices[state.dataBatch.panel.rows[0].id] = { to: "abc" }; computeDataBatch()');
  assert.deepEqual(row(), ["Abc、ABC", [2, 3, 4, 6]]);
  page.evaluate("closeDataBatch()");
  const styles = () => { checkupClick(page, { checkupAction: "batch", checkupKind: "dateStyle" }); const rows = v403(page, "state.dataBatch.panel.rows.map((item) => [item.sample.before, item.count])"); page.evaluate("closeDataBatch()"); return rows; };
  assert.equal(styles().length, 2);
  page.evaluate('keepPlaces("dateStyle", [{ index: 3, field: "日期" }])');
  assert.deepEqual(styles(), [["2025年1月6日", 1]]);
});

test("v4.3.0 (口径二 6, contract 30) with half of the places of every kind kept, a step of 一起改 is its rule worked on the table before without the places kept then", async () => {
  let steps = 0;
  for (const file of [...JUMP_FILES, "tests/fixtures/stage3/分区小计表.csv"]) {
    const scope = await importRepoFile(file);
    scope.evaluate("state.checkupSummary.kinds.map(({ kind, cells }) => [kind, cells.filter((_, at) => at % 2 === 0)]).forEach(([kind, places]) => keepPlaces(kind, places))");
    for (const kind of kindsOf(scope)) {
      const result = v403(scope, `(() => {
        const key = ({ index, field }) => index + "|" + field;
        const card = state.checkupSummary.kinds.find((item) => item.kind === "${kind}").cells.map(key);
        const isKept = createKeptCheck("${kind}");
        const panel = buildBatchPanel("${kind}", null, isKept);
        if (!panel) return null;
        const choices = {};
        panel.rows.forEach((row) => { choices[row.id] = { checked: true }; });
        const rule = buildBatchRule(panel, choices);
        if (!rule) return null;
        const said = countBatchChoice(panel, choices);
        const listed = new Set(panel.rows.flatMap((row) => listBatchRowCells(panel, row, choices)).map(key));
        const everything = buildBatchPanel("${kind}");
        const full = countBatchChoice(everything, Object.fromEntries(everything.rows.map((row) => [row.id, { checked: true }])));
        const computed = computeRuleStep(rule, isKept);
        const kept = Object.fromEntries(CHECKUP_KINDS.map((item) => [item, countKeptPlaces(item)]));
        const step = applyTableStep(buildRuleStepInput("batch", rule, isKept));
        const changed = (step.cells || step.rows.map((index) => ({ index, field: null }))).map(key);
        const result = {
          consistent: isRuleStepConsistent(step, computed), count: changed.length === said && said === listed.size && changed.every((item) => listed.has(item)),
          fewer: changed.length < full, quiet: changed.every((item) => { const [index, field] = item.split("|"); return !isKept(Number(index), field === "null" ? null : field); }),
          keptOf: [kept["${kind}"], countKeptPlaces("${kind}")], missed: card.filter((item) => !changed.includes(item) && !panel.kept.some((cell) => key(cell) === item)).length
        };
        undoTableStep();
        return result;
      })()`);
      if (!result) continue;
      steps += 1;
      assert.deepEqual([result.consistent, result.count, result.quiet, result.missed], [true, true, true, 0], `${file} ${kind}`);
      if (!["duplicateRows", "suspectedTotal"].includes(kind)) assert.ok(result.fewer, `${file} ${kind}: some are left`);
      assert.equal(result.keptOf[0] > 0 && result.keptOf[1] <= result.keptOf[0], true, `${file} ${kind}`);
    }
  }
  assert.ok(steps >= 15, `${steps}`);
});

// ---- 不用改 on the bar of the table ----

test("v4.3.0 (口径三 4) a card's bar: 不用改 keeps the place and goes to the next; after the last one all are handled; the line under the bar says which and takes it back, to that place", async () => {
  const page = await v410Page({ text: BATCH_ROWS });
  withFakeDataCells(page);
  page.evaluate('openDataJump({ cardKind: "placeholder" })');
  assert.deepEqual([isHidden(page, "dataJumpKeep"), line(page), jump(page)], [false, "", { at: [3, "金额"], count: 3 }]);
  press(page, "dataJumpKeep");
  assert.deepEqual([line(page), jump(page), textOf(page, "dataJumpPosition")], ["第 3 行「金额」不再提醒，表里还是原样。", { at: [4, "金额"], count: 2 }, "第 1 / 2 处"]);
  page.evaluate("stepDataJump(1)");
  assert.equal(line(page), "第 3 行「金额」不再提醒，表里还是原样。", "still about the place just kept");
  press(page, "dataJumpRemind");
  assert.deepEqual([line(page), jump(page), isHidden(page, "dataJumpKeep")], ["", { at: [3, "金额"], count: 3 }, false]);
  assert.deepEqual(placesOf(page, "placeholder"), [[3, "金额"], [4, "金额"], [5, "金额"]]);
  for (let i = 0; i < 3; i += 1) press(page, "dataJumpKeep");
  assert.deepEqual([jump(page).count, textOf(page, "dataJumpPosition"), isHidden(page, "dataJumpKeep"), isHidden(page, "dataJumpPrev"), isHidden(page, "dataJumpNext"), isHidden(page, "dataJumpBack")], [0, "这一类都处理了。", true, true, true, false]);
  assert.equal(line(page), "第 5 行「金额」不再提醒，表里还是原样。");
  assert.equal(textOf(page, "dataJumpLive"), "这一类都处理了。");
  switchLanguage(page, "en");
  assert.equal(line(page), "Row 5, “金额” kept as it is. No more reminders.");
  press(page, "dataJumpRemind");
  assert.deepEqual([line(page), jump(page), isHidden(page, "dataJumpKeep")], ["", { at: [5, "金额"], count: 1 }, false]);
  assert.equal(page.evaluate("countKeptPlaces('placeholder')"), 2);
});

test("v4.3.0 (口径三 4) rows on the bar: a whole group of repeated rows, a total, a reading issue; each with its own words", async () => {
  const page = await v410Page({ text: "a,b\n1,x\n1,x\n2,y\n2,y\n2,y\n3,z\n4,w\n" });
  page.evaluate('openDataJump({ cardKind: "duplicateRows" })');
  press(page, "dataJumpKeep");
  assert.deepEqual([line(page), jump(page)], ["第 2、3 行不再提醒，表里还是原样。", { at: [4, null], count: 3 }]);
  press(page, "dataJumpRemind");
  assert.deepEqual([jump(page), placesOf(page, "duplicateRows").length], [{ at: [2, null], count: 5 }, 5]);
  const totals = await v410Page({ text: "名称,金额\na,1\nb,2\n小计,3\nc,4\nd,5\n小计,9\n合计,12\n" });
  totals.evaluate('openDataJump({ cardKind: "suspectedTotal", index: 6 })');
  press(totals, "dataJumpKeep");
  assert.deepEqual([line(totals), v403(totals, "state.keptTotals")], ["第 8 行“合计”留在表里，导出也有。统计不算它，免得同一笔钱算两遍。", [6]]);
  assert.deepEqual(jump(totals), { at: [7, null], count: 2 }, "none after it: the last one left");
  switchLanguage(totals, "en");
  assert.equal(line(totals), "Row 8 “合计” stays in the table and in the export. Statistics leave it out, so the same amounts are not counted twice.");
  press(totals, "dataJumpRemind");
  assert.deepEqual([jump(totals), v403(totals, "state.keptTotals")], [{ at: [8, null], count: 3 }, []]);
  const issue = await v410Page({ text: "名,额,备注\nA,1,x\nB\nC\nD,4,x\nE,5,y\n" });
  issue.evaluate('openDataJump({ cardKind: "parseWarnings" })');
  press(issue, "dataJumpKeep");
  assert.deepEqual([line(issue), placesOf(issue, "parseWarnings")], ["第 3 行不再提醒，表里还是原样。", [[4, null]]]);
});

test("v4.3.0 (口径三 4) on a card's bar the list of kinds leaves out the places kept; a kind with every place kept says so and the bar stays", async () => {
  const page = await v410Page({ text: BATCH_ROWS });
  keep(page, "dateStyle");
  page.evaluate('keepPlaces("conversion", [{ index: 4, field: "金额" }])');
  page.evaluate('openDataJump({ cardKind: "placeholder" })');
  const choose = (kind) => page.evaluate(`selectDataJumpCategory(String(state.problemCategories.findIndex((entry) => entry.kind === "${kind}")))`);
  choose("dateStyle");
  assert.deepEqual([textOf(page, "dataJumpMessage"), jump(page).at, page.evaluate("state.dataJump.category")], ["这一类剩下的你都说过不用改。", [3, "金额"], null]);
  assert.equal(page.elements.get("dataJumpCategory").value, "");
  // The quality check's list of what is not a number has the three N/A too; those are on the other card.
  choose("conversion");
  assert.deepEqual(v403(page, "state.dataJump.items.map((item) => item.index + 2)"), [3, 4, 5, 7, 8]);
  assert.equal(textOf(page, "dataJumpMessage"), "");
  press(page, "dataJumpKeep");
  assert.deepEqual([v403(page, "state.dataJump.items.map((item) => item.index + 2)"), page.evaluate("countKeptPlaces('placeholder')"), jump(page).at], [[4, 5, 7, 8], 1, [4, "金额"]]);
});

test("v4.3.0 (口径三 4) the quality check's bar lists every place: at a kept one no button but 你说过不用改; the bar goes past what is kept", async () => {
  const page = await v410Page({ text: BATCH_ROWS });
  page.evaluate('openDataJump({ category: state.problemCategories.find((entry) => entry.kind === "placeholder"), index: 2 })');
  assert.deepEqual([isHidden(page, "dataJumpKeep"), textOf(page, "dataJumpNote")], [false, "待确认"]);
  press(page, "dataJumpKeep");
  assert.deepEqual([jump(page), isHidden(page, "dataJumpKeep"), line(page)], [{ at: [5, "金额"], count: 3 }, false, "第 4 行「金额」不再提醒，表里还是原样。"]);
  page.evaluate("stepDataJump(-1)");
  assert.deepEqual([jump(page).at, isHidden(page, "dataJumpKeep"), textOf(page, "dataJumpNote")], [[4, "金额"], true, "你说过不用改"]);
  switchLanguage(page, "en");
  assert.equal(textOf(page, "dataJumpNote"), "You chose to keep this as is");
  switchLanguage(page, "zh");
  press(page, "dataJumpRemind");
  assert.deepEqual([jump(page).at, isHidden(page, "dataJumpKeep"), textOf(page, "dataJumpNote")], [[4, "金额"], false, "待确认"]);
  // A group: past its other rows; its rows keep their own note.
  const rows = await v410Page({ text: "a,b\n1,x\n2,y\n1,x\n2,y\n3,z\n" });
  rows.evaluate('openDataJump({ category: { kind: "duplicateRows" } })');
  press(rows, "dataJumpKeep");
  assert.deepEqual([jump(rows), isHidden(rows, "dataJumpKeep")], [{ at: [3, null], count: 4 }, false]);
  rows.evaluate("stepDataJump(1)");
  assert.deepEqual([jump(rows).at, isHidden(rows, "dataJumpKeep")], [[4, null], true]);
  assert.match(textOf(rows, "dataJumpNote"), /^.+ · 你说过不用改$/);
  const next = await v410Page({ text: "a,b\n1,x\n1,x\n2,y\n2,y\n3,z\n" });
  next.evaluate('openDataJump({ category: { kind: "duplicateRows" } })');
  press(next, "dataJumpKeep");
  assert.deepEqual([jump(next), isHidden(next, "dataJumpKeep")], [{ at: [4, null], count: 4 }, false]);
  // Blanks have no card.
  const blanks = await v410Page({ text: "a,b\n1,\n2,y\n" });
  blanks.evaluate('openDataJump({ category: state.problemCategories.find((entry) => entry.kind === "missing") })');
  assert.deepEqual([jump(blanks).count, isHidden(blanks, "dataJumpKeep"), textOf(blanks, "dataJumpNote")], [1, true, "空值"]);
});

test("v4.3.0 (口径三 4) a bar opened from 其他发现 has no 不用改, also with a kind of a card chosen on it", async () => {
  const page = await v410Page({ text: "编号,金额,备注\n1,10,y\n2,20,\n3,N/A,x\n4,40,x\n5,50,x\n6,60,x\n7,70,x\n" });
  assert.equal(page.evaluate('openDataJump({ finding: state.checkupOthers.find((item) => item.kind === "blanks") })'), true);
  assert.equal(isHidden(page, "dataJumpKeep"), true);
  page.evaluate('selectDataJumpCategory(String(state.problemCategories.findIndex((entry) => entry.kind === "placeholder" && entry.key === "N/A")))');
  assert.deepEqual([jump(page).at, isHidden(page, "dataJumpKeep")], [[4, "金额"], true]);
  press(page, "dataJumpKeep");
  assert.equal(page.evaluate("countKeptPlaces('placeholder')"), 0);
});

test("v4.3.0 (口径三 4) while changes wait, 不用改 and 重新提醒 on the bar check them first and are not carried out", async () => {
  const page = await v410Page({ text: BATCH_ROWS });
  page.evaluate('openDataJump({ cardKind: "placeholder" })');
  press(page, "dataJumpKeep");
  page.evaluate("shouldBatchEdits = () => true; window.requestAnimationFrame = (run) => { __later.push(run); }; setTimeout = (run) => { run(); }; var __later = []");
  const state = () => v403(page, "[Boolean(state.recheckPending), countKeptPlaces('placeholder')]");
  for (const [id, value] of [["dataJumpKeep", "101"], ["dataJumpRemind", "102"]]) {
    change(page, 9, "金额", value);
    assert.deepEqual(state(), [true, 1], id);
    press(page, id);
    page.evaluate("__later.splice(0).forEach((run) => run())");
    assert.deepEqual(state(), [false, 1], id);
  }
  press(page, "dataJumpRemind");
  assert.equal(page.evaluate("countKeptPlaces('placeholder')"), 0);
});

test("v4.3.0 (口径三 4) 不用改 pressed while a cell is being changed keeps nothing when that changed the cell, and keeps the place when it did not", async () => {
  for (const [typed, keptCount] of [["12", 0], ["N/A", 1]]) {
    const page = await v410Page({ text: BATCH_ROWS });
    withFakeDataCells(page);
    page.evaluate('openDataJump({ cardKind: "placeholder" })');
    page.evaluate("startDataCellEdit(1, 3)");
    page.evaluate(`dom.dataCellEditor.value = ${JSON.stringify(typed)}`);
    page.fire("dataJumpKeep", "pointerdown", { currentTarget: page.elements.get("dataJumpKeep") });
    press(page, "dataJumpKeep");
    assert.deepEqual([page.evaluate("countKeptPlaces('placeholder')"), page.evaluate("state.dataJumpStepTaken"), jump(page).at], [keptCount, false, [4, "金额"]], typed);
  }
});

test("v4.3.0 (口径三 4) the line under the bar goes when its place is changed or reported again, comes back when that is undone, and is folded away with the bar", async () => {
  const page = await v410Page({ text: BATCH_ROWS });
  page.evaluate('openDataJump({ cardKind: "placeholder" })');
  press(page, "dataJumpKeep");
  const words = line(page);
  change(page, 1, "金额", "20");
  assert.equal(line(page), "");
  page.evaluate("undoTableStep()");
  assert.equal(line(page), words);
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  assert.equal(line(page), "");
  page.evaluate("closeDataBatch()");
  assert.equal(line(page), words);
  page.evaluate('remindCheckupPlaces("placeholder")');
  assert.equal(line(page), "");
  press(page, "dataJumpKeep");
  assert.notEqual(line(page), "");
  press(page, "dataJumpClose");
  assert.equal(line(page), "");
});

// ---- The report ----

const keptSection = (scope) => {
  const html = scope.evaluate("buildHtmlReport(buildReportData())");
  const start = html.search(/<h2>(不用改|Keep as is)<\/h2>/);
  return start < 0 ? null : html.slice(start, html.indexOf("</section>", start)).match(/<li>.*?<\/li>/g).map((item) => item.slice(4, -5));
};

test("v4.3.0 (口径四) the report says what was kept, per kind: how many places, the file rows, a total not counted; nothing when nothing is", async () => {
  const scope = await open(`${ROWS}合计,,,340\n`);
  assert.equal(keptSection(scope), null);
  assert.equal(scope.evaluate('"kept" in buildReportData()'), false);
  keep(scope, "placeholder");
  scope.evaluate('keepPlaces("conversion")');
  assert.deepEqual(keptSection(scope), ["认不出的数字或日期 1 处（第 6 行）", "像是空值的写法 1 处（第 3 行）"]);
  const report = scope.evaluate("buildHtmlReport(buildReportData())");
  assert.ok(report.includes("<p>这些地方看过以后选了“不用改”：表里还是原样，体检不再提醒。</p>"));
  // Another text in the cell: no longer the one kept.
  change(scope, 1, "金额", "20");
  assert.deepEqual(keptSection(scope), ["认不出的数字或日期 1 处（第 6 行）"]);
  undo(scope);
  assert.equal(keptSection(scope).length, 2);
  scope.evaluate('remindPlaces("conversion"); remindPlaces("placeholder")');
  assert.equal(keptSection(scope), null);

  const orders = await importRepoFile("tests/fixtures/examples/orders-2025.csv");
  orders.evaluate("CHECKUP_KINDS.forEach((kind) => keepPlaces(kind))");
  assert.deepEqual(keptSection(orders).slice(0, 2), ["疑似合计 / 小计行 1 行（第 44 行）：表里和导出都有，统计没算", "整行重复 2 行（第 20、21 行）"]);
  switchLanguage(orders, "en");
  assert.deepEqual(keptSection(orders).slice(0, 3), ["Possible total or subtotal rows: 1 row (row 44), in the table and in the export, not counted in the statistics", "Duplicate rows: 2 rows (rows 20, 21)", "Values that may mean blank: 2 places (rows 16, 29)"]);
});

test("v4.3.0 (口径四) the report names at most 20 file rows of a kind, each once; none when one of them has no file row", async () => {
  const rows = Array.from({ length: 25 }, (_, i) => `${i + 1},N/A,N/A`).join("\n");
  const scope = await open(`编号,甲,乙\n${rows}\n26,1,2\n`);
  scope.evaluate('keepPlaces("placeholder")');
  assert.deepEqual(keptSection(scope), [`像是空值的写法 50 处（第 ${Array.from({ length: 20 }, (_, i) => i + 2).join("、")} 行等）`]);
  scope.evaluate("state.sourceRowNumbers.set(state.rows[3], null)");
  assert.deepEqual(keptSection(scope), ["像是空值的写法 50 处"]);
  const few = await open(`编号,甲,乙\n${rows.split("\n").slice(0, 20).join("\n")}\n26,1,2\n`);
  few.evaluate('keepPlaces("placeholder")');
  assert.deepEqual(keptSection(few), [`像是空值的写法 40 处（第 ${Array.from({ length: 20 }, (_, i) => i + 2).join("、")} 行）`]);
});

// ---- 一起改 on repeated rows beside kept total rows, and what 重新提醒 takes back ----

const TWO_TOTALS = "月,额\n1月,2\n2月,3\n合计,5\n合计,5\n甲,7\n甲,7\n乙,1\n";
// The panel of repeated rows: the rows it says, previews and deletes (file rows), and its count.
const fixRepeated = (scope) => {
  assert.equal(scope.evaluate('openDataBatch("duplicateRows", { module: "overviewSection", kind: "duplicateRows" })'), true);
  const panel = v403(scope, "state.dataBatch.panel.rows.map((row) => [row.count, row.cells.map(({ index }) => checkupLineOf(index))])");
  const going = v403(scope, "[...state.dataBatch.deleting].map(checkupLineOf).sort((a, b) => a - b)");
  scope.evaluate("applyDataBatch()");
  const deleted = v403(scope, "[...state.deletedRows].map(checkupLineOf).sort((a, b) => a - b)");
  assert.deepEqual([panel, going], [[[deleted.length, deleted]], deleted]);
  return deleted;
};

test("一起改 on repeated rows does not count a kept total row: one of two equal totals kept, the other is no extra row; of three, the second stays and the third goes", async () => {
  const two = await open(TWO_TOTALS);
  two.evaluate('keepPlaces("suspectedTotal", [{ index: 2, field: null }])');
  assert.deepEqual(placesOf(two, "duplicateRows").map(([line]) => line), [6, 7]);
  assert.deepEqual(fixRepeated(two), [7]);
  assert.deepEqual(placesOf(two, "suspectedTotal").map(([line]) => line), [5], "the other total still waits on its own card");
  undo(two);
  two.evaluate("redoTableStep()");
  assert.deepEqual(v403(two, "[...state.deletedRows].map(checkupLineOf)"), [7]);

  const three = await open(TWO_TOTALS.replace("合计,5\n甲", "合计,5\n合计,5\n甲"));
  three.evaluate('keepPlaces("suspectedTotal", [{ index: 2, field: null }])');
  assert.deepEqual(placesOf(three, "duplicateRows").map(([line]) => line), [5, 6, 7, 8]);
  assert.deepEqual(fixRepeated(three), [6, 8]);
});

test("一起改 on repeated rows without a kept total row is as ever: the first of each group stays; the only repeats being the kept total and its copy, there is nothing to fix", async () => {
  assert.deepEqual(fixRepeated(await open(TWO_TOTALS)), [5, 7]);
  const group = await open(TWO_TOTALS);
  group.evaluate('keepPlaces("duplicateRows", [{ index: 5, field: null }])');
  assert.deepEqual(fixRepeated(group), [5], "a kept group stays whole");
  const only = await open(TWO_TOTALS.replace("甲,7\n甲,7", "甲,7"));
  only.evaluate('keepPlaces("suspectedTotal", [{ index: 2, field: null }])');
  assert.deepEqual([placesOf(only, "duplicateRows"), v403(only, 'computeRuleStep({ v: 1, kind: "deleteRepeated" }, createKeptCheck("duplicateRows")).rows')], [[], []]);
});

const quietNow = (scope, kind) => v403(scope, `(state.keptFound.places[${JSON.stringify(kind)}] || []).map(checkupLineOf)`);

test("重新提醒 on the toast takes back the places and the contents of that click, whatever they hold now: one changed, then undone, is reported again", async () => {
  const scope = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { language: "zh" });
  keep(scope, "placeholder");
  assert.equal(textOf(scope, "checkupToastText"), "“N/A”、“—”2 处不再提醒，表里还是原样");
  change(scope, 26, "金额", "待定");
  scope.evaluate("handleCheckupToastRemind()");
  assert.equal(textOf(scope, "checkupToastText"), "像是空值的写法 1 处会重新提醒");
  undo(scope);
  assert.deepEqual([placesOf(scope, "placeholder"), quietNow(scope, "placeholder")], [[[29, "金额"], [16, "销售代表"]], []]);
});

test("重新提醒 on the toast when none of its places counts now: taken back all the same, and the toast says so in both languages", async () => {
  const scope = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { language: "zh" });
  keep(scope, "placeholder");
  scope.evaluate(v404Change([{ index: 26, field: "金额", value: "1" }, { index: 13, field: "销售代表", value: "王" }]));
  scope.evaluate("handleCheckupToastRemind()");
  assert.deepEqual([textOf(scope, "checkupToastText"), isHidden(scope, "checkupToastRemind")], ["像是空值的写法 2 处已经改过，改回原来的内容时会重新提醒", true]);
  switchLanguage(scope, "en");
  assert.equal(textOf(scope, "checkupToastText"), "Values that may mean blank: 2 places changed since, listed again if the old content comes back");
  undo(scope);
  assert.deepEqual([placesOf(scope, "placeholder").length, quietNow(scope, "placeholder")], [2, []]);
});

test("重新提醒 leaves what another click kept: another content of the same cell, and another cell", async () => {
  const scope = await open();
  keep(scope, "placeholder");
  change(scope, 1, "金额", "N/A ");
  keep(scope, "placeholder");
  // The second click is taken back while the cell holds a third content.
  change(scope, 1, "金额", "20");
  scope.evaluate("handleCheckupToastRemind()");
  undo(scope);
  assert.deepEqual([placesOf(scope, "placeholder"), quietNow(scope, "placeholder")], [[[3, "金额"]], []], "N/A with a space is reported");
  undo(scope);
  assert.deepEqual([placesOf(scope, "placeholder"), quietNow(scope, "placeholder")], [[], [3]], "N/A, kept by the first click, is not");
});

test("重新提醒 on the toast: a group of repeated rows with one row changed since, undone, is reported again whole", async () => {
  const scope = await open();
  keep(scope, "duplicateRows");
  assert.deepEqual(quietNow(scope, "duplicateRows"), [8, 9]);
  change(scope, 7, "金额", "71");
  assert.deepEqual(quietNow(scope, "duplicateRows"), []);
  scope.evaluate("handleCheckupToastRemind()");
  undo(scope);
  assert.deepEqual([placesOf(scope, "duplicateRows").map(([line]) => line), quietNow(scope, "duplicateRows")], [[8, 9], []]);
});

test("重新提醒 under the bar takes back the content kept there, not another one of the same cell", async () => {
  const page = await v410Page({ text: ROWS, name: "t.csv" });
  withFakeDataCells(page);
  page.evaluate('openDataJump({ cardKind: "placeholder" }); keepDataJumpPlace()');
  const [place] = v403(page, "state.dataJump.kept.places.map(({ index, field, content }) => [index, field, content])");
  assert.deepEqual(place, [1, "金额", "N/A"]);
  assert.equal(page.evaluate("remindDataJumpPlace()"), true);
  assert.deepEqual(placesOf(page, "placeholder"), [[3, "金额"]]);
});

// A column of numbers with so many -- that it reads as text, and a second number column.
const DASHES = `名,赔率,量\n${Array.from({ length: 30 }, (_, i) => `n${i},${i < 20 ? "--" : i},${i}`).join("\n")}\n`;

test("after 按数字读, a new 不用改 or 重新提醒 on the checkup: the older sentence about types does not come back, whatever is drawn again", async () => {
  const scope = await open(DASHES);
  keep(scope, "placeholder");
  scope.evaluate("handleCheckupToastRead()");
  assert.ok(textOf(scope, "checkupToastText").startsWith("「赔率」"), textOf(scope, "checkupToastText"));
  const said = textOf(scope, "checkupToastText");
  // Nothing else done yet: the language and drawing again leave the sentence and its button.
  switchLanguage(scope, "en");
  switchLanguage(scope, "zh");
  scope.evaluate("renderSidebar()");
  assert.deepEqual([textOf(scope, "checkupToastText"), isHidden(scope, "checkupToastRead")], [said, false]);
  change(scope, 25, "量", "abc");
  keep(scope, "conversion");
  const kept = textOf(scope, "checkupToastText");
  assert.ok(kept.startsWith("认不出的数字或日期 1 处不再提醒"), kept);
  scope.evaluate("renderSidebar()");
  assert.deepEqual([textOf(scope, "checkupToastText"), isHidden(scope, "checkupToastRemind"), isHidden(scope, "checkupToastRead")], [kept, false, true]);
  change(scope, 3, "名", "改");
  switchLanguage(scope, "en");
  switchLanguage(scope, "zh");
  assert.notEqual(textOf(scope, "checkupToastText"), said);

  // The same after 重新提醒 of 已处理.
  const other = await open(DASHES);
  keep(other, "placeholder");
  other.evaluate("handleCheckupToastRead()");
  other.evaluate('remindCheckupPlaces("placeholder")');
  const reminded = textOf(other, "checkupToastText");
  assert.ok(reminded.includes("会重新提醒"), reminded);
  other.evaluate("renderSidebar()");
  assert.deepEqual([textOf(other, "checkupToastText"), isHidden(other, "checkupToastRead")], [reminded, true]);
});
