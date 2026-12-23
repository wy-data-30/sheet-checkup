// 不用改（v4.3.0）：记哪一处、什么时候算数、合计行、已处理、提示条和“按数字读”。
const {
  test, assert, XLSX, put, importCsvFile, importWorkbookFile, importRepoFile, importCheckupFixture, textOf, htmlText, isHidden,
  switchLanguage, checkupClick, statisticsText, openStatistics, v403, v404Change, v408Downloads, v410Wait, Papa, findingsOf, repoFile
} = require("./helpers.cjs");

const ROWS = "编号,日期,城市,金额\n1,2025-01-03,上海,10\n2,2025-01-04,北京,N/A\n3,2025/1/5,上海,30\n4,2025-01-06,上海 ,40\n5,2025-01-07,北京,约50\n5,2025-01-07,北京,60\n7,2025-01-08,广州,70\n7,2025-01-08,广州,70\n8,2025-01-09,上海,80\n9,2025-01-10,北京,90\n10,2025-01-11,上海,100\n";
// The places of a card now: [file row, column]; [] without a card.
const placesOf = (scope, kind) => v403(scope, `(state.checkupSummary.kinds.find((item) => item.kind === "${kind}")?.cells || []).map(({ index, field }) => [checkupLineOf(index), field])`);
const kindsOf = (scope) => v403(scope, "state.checkupSummary.kinds.map((item) => item.kind)");
const change = (scope, index, field, value) => scope.evaluate(v404Change([{ index, field, value }]));
const keep = (scope, kind) => checkupClick(scope, { checkupAction: "keep", checkupKind: kind });
const undo = (scope) => scope.evaluate("undoTableStep()");
const open = (text = ROWS, name = "t.csv") => importCsvFile(text, name);

// ---- 口径二 1: what is recorded, and when it counts ----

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

// The eight lines of the table in 口径二 1.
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
  assert.equal(scope.evaluate("state.duplicateRows"), 1, "the quality page's number is a fact as before");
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

// ---- 口径二 2 and 3 ----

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

// ---- 口径二 4: the kept total rows ----

test("v4.3.0 (口径二 4, 三 5) the sample's total kept: 金额 sums to 123,440 again, the total's blanks and high value are no finding, the cards and the scope say so", async () => {
  const scope = await importRepoFile("examples/sample-orders.csv", { language: "zh" });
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
  const scope = await importRepoFile("examples/sample-orders.csv", { language: "zh" });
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

// ---- 口径二 5: what goes quiet along ----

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

// ---- 口径三 2: the toast, and 按数字读 ----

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
