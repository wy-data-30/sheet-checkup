// 不算的行（留着的合计行、删掉的行）和质量层。
const {
  test, assert, path, createScriptContext, Papa, fs, indexHtmlSource, put, createExcelContext, openStatistics,
  commitRows, regExpText, reportOf, STAGE3_FIXTURES, importStage3Fixture, importCsvFile,
  REPO_ROOT, repoFile, standardizeCheckOf, qualityFigures, reportPart, reportScope, clickSampleButton, sampleOrdersFetchedText,
  HAN_SPACE_HAN, findOldInterfaceWords, typeNotice, sampleWithRowsOut, rebuildKeepingTypes, textOf,
  htmlText, isHidden, taskTableCsv, CONTAINS_NOTE_IDS, containsNotes, csvOfRows, importCheckupFixture, checkupOf,
  CHECKUP_KIND_ORDER, importEveryCheckupFile, findingsOf, switchLanguage, withoutQuoted,
  importRepoFile, v341LayerTables
} = require("./helpers.cjs");


// ---- The rows counted in the analysis ----
// Two layers: every row of the file (state.rows) -> the rows counted in the analysis
// (getIncludedRows()): without the kept total rows (不用改) and the deleted rows. The sample has its total on file row 44 and a

const SAMPLE_TOTAL_VALUES = ["123440", "123,440"];

const excludedLines = (scope) => JSON.parse(scope.evaluate(`JSON.stringify({
  kept: state.keptTotals.map((index) => getSourceRowNumber(state.rows[index])),
  deleted: [...getAppliedDeletedRows()].map((index) => getSourceRowNumber(state.rows[index]))
})`));

test("v3.1.0 counted rows: without a click nothing is left out and the arrays are the v3.0.1 ones", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.equal(orders.evaluate("getIncludedRows() === state.rows"), true);
  assert.equal(orders.evaluate("state.numericStats === state.qualityNumericStats"), true);
  assert.deepEqual(excludedLines(orders), { kept: [], deleted: [] });
  assert.equal(orders.evaluate("state.suspectedTotals.length"), 1);
  rebuildKeepingTypes(orders);
  assert.equal(orders.evaluate("getIncludedRows() === state.rows && state.numericStats === state.qualityNumericStats"), true);
});

test("v3.1.0 counted rows (v4.3.0: the total kept, the repeated row deleted): every exit counts 40 rows, through a rebuild too", async () => {
  const orders = await sampleWithRowsOut();
  assert.deepEqual(excludedLines(orders), { kept: [44], deleted: [21] });
  const exits = () => JSON.parse(orders.evaluate(`JSON.stringify((() => {
    return {
      included: getIncludedRows().length,
      quantity: state.numericStats.find((item) => item.field === "数量").count,
      amount: state.numericStats.find((item) => item.field === "金额").count,
      region: state.categoryStats.find((item) => item.field === "地区").total,
      histogram: readNumberColumn("数量").values.length,
      dates: readDateColumn("下单日期").count,
      report: buildReportData(new Date(2026, 10, 15)).dataScale,
      quality: getQualityNumericStats().find((item) => item.field === "数量").count,
      // v3.4.1: the quality check counts the rows in analysis; the whole file's statistics stay for finding.
      whole: state.qualityNumericStats.find((item) => item.field === "数量").count
    };
  })())`));
  const expected = {
    included: 40, quantity: 40, amount: 39, region: 40, histogram: 40, dates: 40,
    report: { rows: 40, originalRows: 42, deletedRows: 1, keptTotalRows: 1, fields: 9, activeFields: 9, numericFields: 2, categoryFields: 5, dateFields: 1, idFields: 1, ignoredFields: 0 },
    quality: 40, whole: 41
  };
  assert.deepEqual(exits(), expected);
  rebuildKeepingTypes(orders);
  assert.equal(orders.evaluate("state.numericStats === state.qualityNumericStats"), false);
  assert.deepEqual(exits(), expected);
});

test("v3.1.0 counted rows: no analysis output shows the total row's 123440, before or after a rebuild; only the sum of the other rows is that number", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate('__keepTotals()');
  const outputs = () => {
    const report = JSON.parse(orders.evaluate("JSON.stringify(buildReportData(new Date(2026, 10, 15)))"));
    // The sum of the other rows is the total row's number: looked at here, once on the card and once in
    // the report, and nowhere else.
    const cards = openStatistics(orders);
    const sum = '<p class="statistics-big"><span>合计</span> <strong>123,440</strong></p>';
    assert.equal(cards.split(sum).length, 2);
    const amount = report.numericStats.find((item) => item.field.startsWith("金额"));
    assert.equal(amount.sum, "123,440");
    amount.sum = "";
    // The card names the row it does not count and what it says.
    const left = '<p class="statistics-totals">没算第 44 行“合计”，它写的也是 123,440</p>';
    assert.equal(cards.split(left).length, 2);
    return [cards.replace(sum, "").replace(left, ""), JSON.stringify([report.numericStats, report.categoryStats, report.dateColumns, report.totalsCounted]),
      // The report's quality part leaves the total out too (the blanks and the high or low values by column).
      JSON.stringify(qualityFigures(orders)), reportPart(orders, "blanks").html, reportPart(orders, "outliers").html].join("\n");
  };
  const before = outputs();
  for (const value of SAMPLE_TOTAL_VALUES) assert.ok(!before.includes(value), value);
  assert.ok(before.includes("7,200"), "the largest counted amount is there");
  rebuildKeepingTypes(orders);
  const after = outputs();
  for (const value of SAMPLE_TOTAL_VALUES) assert.ok(!after.includes(value), value);
  // The quality check reads the rows in analysis too; the whole file's statistics still hold the total.
  assert.ok(orders.evaluate('getQualityNumericStats().find((item) => item.field === "金额").max') === 7200);
  assert.ok(orders.evaluate('state.qualityNumericStats.find((item) => item.field === "金额").max') === 123440);
});

test("v4.3.0 (口径二 4; was v3.1.0 / v4.2.0 ②): a kept total stays kept whatever the types say, also when it is no suspected total any more; nothing is said", async () => {
  const orders = await sampleWithRowsOut();
  orders.evaluate('changeFieldType("数量", "ignore"); changeFieldType("金额", "ignore")');
  assert.equal(typeNotice(orders), "「金额」改成不检查了，已经重新检查。改回数字");
  assert.equal(orders.evaluate("state.suspectedTotals.length"), 0);
  assert.deepEqual(excludedLines(orders), { kept: [44], deleted: [21] });
  assert.equal(orders.evaluate("getIncludedRows().length"), 40);
  orders.evaluate('changeFieldType("数量", "numeric"); changeFieldType("金额", "numeric")');
  assert.deepEqual(excludedLines(orders), { kept: [44], deleted: [21] });
  assert.equal(orders.evaluate("state.suspectedTotals.length"), 1);
  assert.equal(orders.evaluate("getIncludedRows().length"), 40);
  rebuildKeepingTypes(orders);
  assert.equal(typeNotice(orders), "「销售代表」改成按文字读了，已经重新检查。改回编号");
  assert.deepEqual(excludedLines(orders), { kept: [44], deleted: [21] });
});

test("v3.1.0 counted rows: the click rebuilds nothing", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate(`(() => {
    globalThis.__calls = {};
    ["refreshRowScans", "refreshQualityResults", "refreshProblemCategories", "computeAnalysis"].forEach((name) => {
      const original = globalThis[name];
      if (typeof original !== "function") throw new Error("no function " + name);
      __calls[name] = 0;
      globalThis[name] = function (...args) { __calls[name] += 1; return original.apply(this, args); };
    });
  })()`);
  assert.equal(orders.evaluate("getIncludedRows().length"), 42);
  assert.equal(orders.evaluate('__keepTotals()'), true);
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(__calls)")), {
    // The kinds of problems of the bar's select follow the rows in analysis (listed once).
    refreshRowScans: 0, refreshQualityResults: 0, refreshProblemCategories: 1, computeAnalysis: 1
  });
  assert.equal(orders.evaluate("getIncludedRows().length"), 41);
});

test("v3.1.0 counted rows: imports and resets clear the left-out rows; the panel of 统一写法 keeps them", async () => {
  const orders = await sampleWithRowsOut();
  // Its figures are the same whatever rows are left out (the panel itself closes: how many of its cells
  // are in rows left out has changed).
  const check = JSON.stringify(standardizeCheckOf(orders));
  assert.equal(orders.evaluate("openDataStandardize()"), true);
  assert.deepEqual(excludedLines(orders), { kept: [44], deleted: [21] });
  orders.evaluate('__remindTotals()');
  assert.equal(JSON.stringify(standardizeCheckOf(orders)), check);
  orders.evaluate('__keepTotals()');
  assert.equal(JSON.stringify(standardizeCheckOf(orders)), check);
  assert.deepEqual(excludedLines(orders), { kept: [44], deleted: [21] });
  assert.equal(orders.evaluate("getIncludedRows().length"), 40);
  orders.evaluate(`commitTabularData(["名称", "金额"], [{ 名称: "甲", 金额: "1" }, { 名称: "乙", 金额: "2" }], "next.csv", beginImport())`);
  assert.deepEqual(excludedLines(orders), { kept: [], deleted: [] });
  assert.equal(orders.evaluate("getIncludedRows() === state.rows"), true);
  orders.evaluate("resetAnalysisState()");
  assert.equal(orders.evaluate("state.exclusionSourceRows === null && state.includedRows === null && state.keptTotals.length === 0 && state.keptPlaces.size === 0"), true);
});

test("v3.1.0 counted rows: left-out rows of another data set never count", async () => {
  const orders = await sampleWithRowsOut();
  orders.evaluate("state.rows = state.rows.slice()");
  assert.equal(orders.evaluate("getIncludedRows() === state.rows"), true);
  assert.equal(orders.evaluate("getExcludedIndexSet().size"), 0);
});

test("v3.1.0 counted rows: an import builds each row key as often as v3.0.1 did", async () => {
  const counts = {};
  for (const [name, file] of [["sample-orders.csv", path.join(REPO_ROOT, "tests", "fixtures", "examples", "orders-2025.csv")],
    ["花名册.xlsx", path.join(STAGE3_FIXTURES, "花名册.xlsx")], ["sample-students.csv", path.join(__dirname, "fixtures", "examples", "sample-students.csv")]]) {
    const scope = createExcelContext();
    put(scope.context, "Papa", Papa);
    scope.context.window.Papa = Papa;
    let calls = 0;
    const original = scope.evaluate("buildExactRowKey");
    put(scope.context, "buildExactRowKey", (...args) => { calls += 1; return original(...args); });
    const bytes = fs.readFileSync(file);
    put(scope.context, "__countedFile", { name, size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) });
    await scope.evaluate("parseDataFile(__countedFile)");
    counts[name] = calls;
  }
  // One key per row for the repeated rows, plus the identical-row check of duplicated IDs.
  assert.deepEqual(counts, { "sample-orders.csv": 44, "花名册.xlsx": 33, "sample-students.csv": 120 });
});

test("v3.1.0 counted rows: findRepeatedRowIndexes() lists the rows the duplicate count counts", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const repeated = JSON.parse(orders.evaluate("JSON.stringify(findRepeatedRowIndexes(state.rows, state.fields))"));
  assert.equal(repeated.length, orders.evaluate("state.duplicateRows"));
  assert.deepEqual(repeated.map((index) => orders.evaluate(`getSourceRowNumber(state.rows[${index}])`)), [21]);
  assert.equal(orders.evaluate("typeof deduplicateRows"), "undefined");
});

// The quality checks count the rows in analysis: every count follows the rows left out.
test("v3.1.0 quality checks: every count follows the counted rows when rows are left out", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const snapshot = () => ({
    figures: qualityFigures(orders),
    parts: ["blanks", "outliers", "ids", "writings", "dateStyles", "lookAlikes"].map((key) => reportPart(orders, key).html),
    lists: JSON.parse(orders.evaluate("JSON.stringify(listProblemCategories().map((category) => [category.kind, category.field || '', listProblemRows(category).items.map((item) => item.line)]))"))
  });
  const before = snapshot();
  assert.deepEqual(before.lists.filter(([kind]) => kind === "duplicateRows" || kind === "suspectedTotal").map(([kind]) => kind), ["duplicateRows", "suspectedTotal"]);
  orders.evaluate("__keepTotals()");
  orders.evaluate("__deleteRepeats()");
  const after = snapshot();
  // The layer the figures are read from is the reference's (the counted rows as a table of their own).
  orders.evaluate(V341_REFERENCE);
  assert.equal(orders.evaluate("gLayerMismatch()"), "");
  // The total row held 6 blanks: 空值总数 6 → 0; the group of rows 20 and 21 keeps one counted row.
  assert.equal(before.figures.blanks, 6);
  assert.deepEqual([after.figures.blanks, after.figures.duplicateRows], [0, 0]);
  assert.notEqual(JSON.stringify(after.parts), JSON.stringify(before.parts));
  // Neither category is left, no listed row is a row left out, nothing says （不计入分析）.
  assert.deepEqual(after.lists.filter(([kind]) => kind === "duplicateRows" || kind === "suspectedTotal"), []);
  assert.deepEqual(after.lists.flatMap(([, , lines]) => lines).filter((line) => line === 21 || line === 44), []);
  assert.equal(orders.evaluate('openDataJump({ category: { kind: "duplicateRows" } })'), false);
  const csvs = orders.evaluate("state.problemCategories.map((category) => buildProblemRowsCsvContent(listProblemRows(category), state.fields)).join('\\n')");
  assert.doesNotMatch(csvs, /不计入分析/);
});

test("v4.3.0 (口径三 6; was v3.1.0: the two buttons): nothing on the page leaves rows out for good; a kept total has its note and its scope sentence in the report", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const totals = () => reportPart(orders, "totals").text;
  assert.doesNotMatch(indexHtmlSource(), /duplicateExclusion|suspectedTotalMessage|exclusion/);
  const usual = orders.evaluate("SUSPECTED_TOTAL_NOTE[0]");
  assert.ok(totals().includes(usual));
  assert.equal(reportScope(orders), null);

  orders.evaluate("__keepTotals()");
  assert.ok(totals().includes("已点不用改：表里和导出都有，统计不算它。"));
  assert.ok(!totals().includes(usual));
  // The checks below leave the row out, named by file row.
  assert.equal(reportScope(orders), "下面的检查不含留着的 1 行合计（第 44 行）。");
  assert.doesNotMatch(totals(), /不计入分析|撤销/);

  // With a deleted row: the two said apart.
  orders.evaluate("__deleteRepeats()");
  assert.equal(reportScope(orders), "下面的检查不含删掉的 1 行（第 21 行）和留着的 1 行合计。");
  orders.evaluate("undoTableStep(); __remindTotals()");
  assert.equal(reportScope(orders), null);
  assert.ok(totals().includes(usual));
  // The other kinds change nothing here.
  const before = [totals(), qualityFigures(orders)];
  assert.ok(orders.evaluate('Boolean(keepPlaces("duplicateRows"))'));
  assert.deepEqual([totals(), qualityFigures(orders)], before);
  assert.equal(reportScope(orders), null);
});

test("v3.1.0 report: the totals section of 分区小计表 names the totals that only equal the row above", async () => {
  const region = await importStage3Fixture("分区小计表.csv");
  const single = "其中 1 行只等于上面一行，可能不是合计行，先核对一下。";
  assert.ok(reportPart(region, "totals").text.includes(single));
  // In English too; the page has no 查看 any more.
  assert.equal(region.evaluate('(() => { setInterfaceLanguage("en"); const said = [formatSingleRowTotals(1), formatSingleRowTotals(2)].join("|"); setInterfaceLanguage("zh"); return said; })()'),
    "1 of them equals only the row above and may not be a total row; check it first.|2 of them equal only the row above and may not be total rows; check them first.");
  region.evaluate('__keepTotals()');
  assert.ok(reportPart(region, "totals").text.includes(single));
  assert.ok(reportPart(region, "totals").text.includes("已点不用改：表里和导出都有，统计不算它。"));
  for (const scope of [await clickSampleButton(sampleOrdersFetchedText()), await importStage3Fixture("门店报表.xlsx")]) {
    assert.doesNotMatch(reportPart(scope, "totals").text, /只等于上面一行/);
  }
});

// A real total, a subtotal that only equals the row above, and three labels that are each
// alone in their group and add up to nothing. (taskTableCsv() flags nothing: its label
// groups mostly do not add up.)
const singleLabelTotalsCsv = () => ["任务名,工时", "整理需求,2", "编写代码,4", "测试,8", "本周合计,14", "部署,4", "部署小计,4", "周报汇总,7", "数据汇总,9", "月度汇总,5"].join("\n") + "\n";

test("v3.1.0 report: 另有 N 行 names the labelled rows whose numbers do not add up, only where something was checked", async () => {
  const tasks = await importCsvFile(singleLabelTotalsCsv(), "single-labels.csv");
  assert.equal(tasks.evaluate("state.totalLabelRows.length"), 5);
  assert.equal(tasks.evaluate("state.suspectedTotals.length"), 2);
  assert.ok(reportPart(tasks, "totals").text.includes("另有 3 行也带这类字样，但数字对不上，没有列出。"));
  assert.ok(reportPart(tasks, "totals").text.includes("其中 1 行只等于上面一行，可能不是合计行，先核对一下。"));
  tasks.evaluate('changeFieldType("工时", "ignore")');
  assert.equal(reportPart(tasks, "totals"), null);
  assert.equal(tasks.evaluate("formatUnmatchedTotalLabels(95, 0, false)"), "");
  for (const scope of [await clickSampleButton(sampleOrdersFetchedText()), await importStage3Fixture("分区小计表.csv"), await importStage3Fixture("门店报表.xlsx")]) {
    assert.doesNotMatch(reportPart(scope, "totals").text, /另有 \d+ 行也带这类字样/);
  }
});

test("v3.1.0 page: the scope sentence and the data area count the rows left out", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const view = () => ({ scope: textOf(orders, "globalFilterSummary"), preview: textOf(orders, "dataPageInfo") });
  assert.deepEqual(view(), { scope: "全部 42 行", preview: "第 1 / 1 页，共 42 行" });
  orders.evaluate("__keepTotals()");
  orders.evaluate("__deleteRepeats()");
  assert.deepEqual(view(), { scope: "40 行（删掉 1 行，另有 1 行合计不算进来）", preview: "第 1 / 1 页，共 42 行，删掉了 1 行，1 行合计不进统计" });
  // The kept total is in the data area marked 不进统计 and not gray; the deleted row has its own mark.
  const markedRows = () => [...orders.elements.get("dataTable").innerHTML.matchAll(/<tr[^>]*><td class="data-line">(\d+)<span class="data-row-tag">不进统计<\/span><\/td>/g)].map((match) => match[1]);
  assert.deepEqual(markedRows(), ["44"]);
  assert.doesNotMatch(orders.elements.get("dataTable").innerHTML, /is-excluded/);
  assert.equal((orders.elements.get("dataTable").innerHTML.match(/<td class="data-line">/g) || []).length, 42);
  orders.evaluate("undoTableStep()");
  assert.deepEqual(view(), { scope: "41 行（另有 1 行合计不算进来）", preview: "第 1 / 1 页，共 42 行，1 行合计不进统计" });
  // 当前状态 has two rows: 改过类型, 改动 (the header rows are under the file's name).
  const html = indexHtmlSource();
  const status = html.slice(html.indexOf('<dl class="sidebar-status">'), html.indexOf("</dl>", html.indexOf('<dl class="sidebar-status">')));
  assert.deepEqual([...status.matchAll(/<dt>([^<]*)<\/dt>/g)].map((match) => match[1]), ["改过类型", "改动"]);
});

test("v3.1.0 status bar: the totals sentence points to the checkup and never says 仍计入统计 again", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.equal(textOf(orders, "statusPanel"), "sample-orders.csv 已成功载入，分析结果已生成。表头在第 2 行，已跳过上方 1 行：「2025年上半年销售订单明细」。第 44 行「合计」疑似合计行，可以在“数据体检”里处理。");
  const oldEnding = "目前仍计入统计，详情见“数据质量”";
  orders.evaluate('__keepTotals()');
  const { html } = reportOf(orders);
  for (const text of [textOf(orders, "statusPanel"), htmlText(orders, "checkupCards"), html]) {
    assert.ok(!text.includes(oldEnding));
  }
  const region = await importStage3Fixture("分区小计表.csv");
  assert.ok(!textOf(region, "statusPanel").includes(oldEnding));
  assert.ok(textOf(region, "statusPanel").endsWith("发现 5 行疑似合计 / 小计（第 5、8、10、14、15 行），可以在“数据体检”里处理。"));
});
const containsTarget = (scope) => (scope.elements.get("statisticsContainsNote").innerHTML.match(/data-checkup-target="(\w+)"/) || [])[1];

test("v3.1.0 modules: the statistics say what the rows in analysis still contain", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const both = "这些数里算进了 1 行像是合计的行、1 行重复的行。 去数据体检处理";
  assert.deepEqual(containsNotes(orders), [both]);
  assert.equal(containsTarget(orders), "suspectedTotal");
  // The import built no list of repeated rows for it: state.duplicateRows says how many.
  assert.equal(orders.evaluate("state.repeatedRowSource === state.rows"), false);

  const repeated = "这些数里算进了 1 行重复的行。 去数据体检处理";

  // Rows left out are no longer contained; both kinds out, no note.
  orders.evaluate('__keepTotals()');
  assert.deepEqual(containsNotes(orders), [repeated]);
  assert.equal(containsTarget(orders), "duplicateRows");
  orders.evaluate('__deleteRepeats()');
  assert.deepEqual(containsNotes(orders), [null]);
  assert.equal(orders.elements.get("statisticsContainsNote").innerHTML, "");
  orders.evaluate('__remindTotals()');
  const total = "这些数里算进了 1 行像是合计的行。 去数据体检处理";
  assert.deepEqual(containsNotes(orders), [total]);
  assert.equal(containsTarget(orders), "suspectedTotal");

  // Without a clean ID column the repeated rows are not named (they may be different records).
  const noId = await clickSampleButton(sampleOrdersFetchedText());
  noId.evaluate('changeFieldType("订单编号", "category")');
  assert.deepEqual(containsNotes(noId), [total]);
  noId.evaluate("resetAnalysisState()");
  assert.deepEqual(containsNotes(noId), [null]);
  assert.equal(formatAnalysisContainsNoteOf(noId, 0, 0), "");
  assert.equal(formatAnalysisContainsNoteOf(noId, 1234, 5678), "这些数里算进了 1,234 行像是合计的行、5,678 行重复的行。");
});

test("v3.1.0 modules: the repeated-row list is built once per import, however often rows are kept or reminded of", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  // The list comes from the import's duplicate groups (no findRepeatedRowIndexes()), so a
  // build is counted where it is kept (state.repeatedRowSource set to the rows), and no row key is
  // built while leaving rows out.
  orders.evaluate(`globalThis.__repeatedListCalls = 0; globalThis.__rowKeys = 0; globalThis.__source = state.repeatedRowSource;
    Object.defineProperty(state, "repeatedRowSource", { configurable: true, get: () => __source, set: (value) => { __source = value; if (value) __repeatedListCalls += 1; } });
    { const key = buildExactRowKey; buildExactRowKey = (...args) => { __rowKeys += 1; return key(...args); }; }`);
  const calls = () => orders.evaluate("globalThis.__repeatedListCalls");
  const rowKeys = () => orders.evaluate("globalThis.__rowKeys");
  assert.equal(calls(), 0);
  // Nothing left out: state.duplicateRows is the count, no list. The total out: the list, once.
  orders.evaluate("__keepTotals()");
  assert.equal(calls(), 1);
  assert.equal(rowKeys(), 0);
  orders.evaluate("__remindTotals()");
  // Keeping the repeated rows reads the keys of the rows in groups only (two here), not the table's.
  assert.equal(orders.evaluate('keepPlaces("duplicateRows").length'), 2);
  assert.equal(calls(), 1);
  assert.ok(rowKeys() <= 2 * 2, String(rowKeys()));
  // Another file: built again, once.
  const rows = [["A-1", "甲", "10"], ["A-2", "乙", "20"], ["A-2", "乙", "20"], ...Array.from({ length: 12 }, (_, i) => [`A-${i + 3}`, "丙", String(30 + i)])].map(([订单ID, 名称, 金额]) => ({ 订单ID, 名称, 金额 }));
  commitRows(orders, ["订单ID", "名称", "金额"], rows, "another.csv");
  assert.equal(orders.evaluate("state.duplicateRows"), 1);
  // A clean ID column: the notes need the list once a row is left out.
  assert.equal(orders.evaluate("hasCleanIdField()"), true);
  assert.equal(calls(), 1);
  orders.evaluate("globalThis.__rowKeys = 0");
  orders.evaluate('keepPlaces("duplicateRows")');
  assert.equal(calls(), 2);
  assert.deepEqual(containsNotes(orders), [null]);
  orders.evaluate('remindPlaces("duplicateRows")');
  assert.deepEqual(containsNotes(orders), ["这些数里算进了 1 行重复的行。 去数据体检处理"]);
  orders.evaluate('keepPlaces("duplicateRows")');
  assert.equal(calls(), 2);
  // 2 rows in the group, read by each click and by each checkup after it; never the 15 of the table.
  assert.ok(rowKeys() < 15, String(rowKeys()));
});

function formatAnalysisContainsNoteOf(scope, totals, duplicates) {
  return scope.evaluate(`formatAnalysisContainsNote(${totals}, ${duplicates})`);
}

test("v3.1.0 modules: 去数据体检处理 opens the first screen at the card, lit up, and focuses its action (v4.2.0 ③; it was 去数据质量处理)", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const calls = [];
  for (const kind of ["suspectedTotal", "duplicateRows"]) {
    const card = orders.context.document.getElementById(`checkupCard-${kind}`);
    card.scrollIntoView = (options) => calls.push(`${kind}.scrollIntoView ${JSON.stringify(options)}`);
    card.querySelector = (selector) => (selector === "button[data-checkup-action]:not(.checkup-sample-line)" ? { focus: (options) => calls.push(`${kind} action.focus ${JSON.stringify(options)}`) } : null);
  }
  orders.evaluate("flashCheckupCard = (card) => { globalThis.__flashed = card; }");
  const click = (target) => orders.evaluate(`showModule("statisticsSection"); handleStatisticsClick({ target: { closest: () => ({ dataset: { checkupTarget: "${target}" } }) } })`);
  for (const kind of ["suspectedTotal", "duplicateRows"]) {
    calls.length = 0;
    click(kind);
    assert.equal(orders.evaluate("document.body.dataset.module"), "overviewSection");
    assert.deepEqual(calls, [`${kind}.scrollIntoView {"block":"start"}`, `${kind} action.focus {"preventScroll":true}`]);
    assert.equal(orders.evaluate(`__flashed === document.getElementById("checkupCard-${kind}")`), true);
  }
  // The cards do have those ids and actions.
  const cards = orders.elements.get("checkupCards").innerHTML;
  for (const kind of ["suspectedTotal", "duplicateRows"]) assert.match(cards.slice(cards.indexOf(`id="checkupCard-${kind}"`)), /^id="[^>]*>[\s\S]*?<button[^>]*data-checkup-action/, kind);
  // A click beside the button does nothing.
  calls.length = 0;
  orders.evaluate('showModule("statisticsSection"); handleStatisticsClick({ target: { closest: () => null } })');
  assert.equal(orders.evaluate("document.body.dataset.module"), "statisticsSection");
  assert.deepEqual(calls, []);

  // A bar of its own right under the heading, before the cards.
  const html = indexHtmlSource();
  const start = html.indexOf('<section id="statisticsSection"');
  const heading = html.slice(html.indexOf('<div class="section-heading', start), html.indexOf('id="statisticsContainsNote"', start));
  assert.match(heading, /<\/h2>\s*<p class="filter-scope">[^\n]*<\/p>\s*<\/div>\s*<p $/);
  assert.match(html.slice(html.indexOf('id="statisticsContainsNote"')), /^id="[^"]+" class="analysis-contains-note hidden"><\/p>\s*<(div|p) /);
  assert.match(repoFile("script.js"), /dom\.statisticsSection\.addEventListener\("click", handleStatisticsClick\);/);
});

test("v3.1.0 report: a total whose columns match different ranges is not one that only equals the row above", () => {
  const totalsOf = (rows) => {
    const scope = createScriptContext();
    commitRows(scope, ["名称", "数量", "金额"], rows.map(([名称, 数量, 金额]) => ({ 名称, 数量, 金额 })), "two-ranges.csv");
    return scope;
  };
  // 合计: 数量 40 is only 丙 above it (the segment after 小计); 金额 15 is 甲 + 乙 + 丙 (5 + 7 + 3).
  const mixed = totalsOf([["甲", "10", "5"], ["乙", "20", "7"], ["小计", "30", "12"], ["丙", "40", "3"], ["合计", "40", "15"]]);
  const matches = JSON.parse(mixed.evaluate("JSON.stringify(state.suspectedTotals.map((item) => item.matches.map((match) => [match.scope, match.fields.join(), match.rowCount])))"));
  assert.deepEqual(matches, [[["segment", "数量,金额", 2]], [["segment", "数量", 1], ["above", "金额", 3]]]);
  assert.doesNotMatch(reportPart(mixed, "totals").text, /只等于上面一行/);
  // Control: with 金额 3, both columns of 合计 only equal 丙, and the sentence names it.
  const single = totalsOf([["甲", "10", "5"], ["乙", "20", "7"], ["小计", "30", "12"], ["丙", "40", "3"], ["合计", "40", "3"]]);
  assert.ok(reportPart(single, "totals").text.includes("其中 1 行只等于上面一行，可能不是合计行，先核对一下。"));
});

const REPORT_EXCLUDED_KEYS = ["dataScale.keptTotalRows", "keptTotals", "quality.scope", "quality.suspectedTotalsKept", "quality.suspectedTotalExtras"];
const scaleCard = (label, value) => `<div class="scale-card"><div class="label">${label}</div><div class="value">${value}</div></div>`;

test("v3.1.0 report: the rows left out are named at the end of the data scale, in the quality part and in the totals section", async () => {
  const orders = await sampleWithRowsOut();
  const { report, html } = reportOf(orders);
  assert.deepEqual([report.dataScale.rows, report.dataScale.originalRows, report.dataScale.keptTotalRows], [40, 42, 1]);
  assert.ok(!("filteredOutRows" in report.dataScale));
  assert.deepEqual(report.keptTotals, { count: 1, lines: [44] });
  // The left-out rows' file rows instead of their blanks (the checks leave them out).
  assert.deepEqual(report.quality.scope, { totalRows: 42, keptTotalRows: 1, lines: [44], deletedRows: 1, deletedLines: [21] });
  assert.equal(report.quality.suspectedTotalsKept, 1);

  const left = "留着的合计行 1 行（第 44 行）：表里有，统计没算。";
  const scope = "下面的检查不含删掉的 1 行（第 21 行）和留着的 1 行合计。";
  const excludedNote = "已点不用改：表里和导出都有，统计不算它。";
  // HTML: a card after the original rows; the sentence at the end of the data scale (where the
  // filter section had it); the scope sentence under the quality heading; the totals note.
  assert.ok(html.includes(`${scaleCard("原始数据行数", 42)}${scaleCard("删掉的行", 1)}${scaleCard("没算的合计行数", 1)}${scaleCard("字段总数", 9)}`));
  assert.match(html, new RegExp(`<h2>数据规模<\\/h2>(?:(?!<h2>)[\\s\\S])*<p>${left}<\\/p>\\s*<\\/section>`));
  assert.equal(html.split("留着的合计行").length, 2);
  assert.doesNotMatch(html, /筛选条件|筛除|未设置筛选|不受筛选影响/);
  assert.match(html, new RegExp(`<h2>数据质量报告<\\/h2>\\s*<p>${scope}<\\/p>\\s*<p>空值总数：`));
  assert.match(html, new RegExp(`<h3>疑似合计 \\/ 小计行<\\/h3>\\s*<p>${excludedNote}<\\/p>`));
  assert.ok(!html.includes(orders.evaluate("SUSPECTED_TOTAL_NOTE[0]")));

  // The repeated row deleted only: no kept total anywhere; the totals section keeps its usual note.
  const repeats = await sampleWithRowsOut({ totals: false });
  const one = reportOf(repeats);
  // HTML: the same places.
  assert.doesNotMatch(one.html, /留着的合计行|没算的合计行数/);
  assert.match(one.html, new RegExp(`<h3>疑似合计 \\/ 小计行<\\/h3>\\s*<p>${regExpText(repeats.evaluate("SUSPECTED_TOTAL_NOTE[0]"))}<\\/p>`));
  assert.match(one.html, new RegExp(`<h2>数据质量报告<\\/h2>\\s*<p>${regExpText("下面的检查不含删掉的 1 行（第 21 行）。")}<\\/p>`));
  assert.ok(!one.html.includes("完整数据"));
});

test("v3.1.0 report: nothing left out, or an old snapshot, prints none of it", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const plain = reportOf(orders);
  assert.equal(plain.report.dataScale.keptTotalRows, 0);
  assert.equal(plain.report.keptTotals, null);
  assert.equal(plain.report.quality.scope, null);
  assert.equal(plain.report.quality.suspectedTotalsKept, 0);
  for (const text of [plain.html]) {
    assert.doesNotMatch(text, /不计入分析|留着的|没算的合计行数|不含/);
  }
  // An older snapshot has none of the new keys: 0 / null, and no sentence.
  const excluded = await sampleWithRowsOut();
  const report = JSON.parse(excluded.evaluate('JSON.stringify(buildReportData(new Date("2026-10-25T00:00:00.000Z")))'));
  for (const key of REPORT_EXCLUDED_KEYS) {
    const [head, tail] = key.split(".");
    if (tail) delete report[head][tail];
    else delete report[head];
  }
  put(excluded.context, "__oldReport", report);
  const normalized = JSON.parse(excluded.evaluate("JSON.stringify(normalizeReportSnapshot(__oldReport))"));
  assert.deepEqual([normalized.dataScale.keptTotalRows, normalized.keptTotals, normalized.quality.scope, normalized.quality.suspectedTotalsKept, normalized.quality.suspectedTotalExtras], [0, null, null, 0, null]);
  const html = excluded.evaluate("buildHtmlReport(__oldReport)");
  for (const text of [html]) {
    assert.doesNotMatch(text, /留着的|没算的合计行数|不含/);
    assert.ok(!text.includes("质量页检查的是"));
    assert.ok(text.includes(excluded.evaluate("SUSPECTED_TOTAL_NOTE[0]")));
  }
  assert.ok(html.includes(`${scaleCard("字段总数", 9)}`));
});

test("v3.1.0 report: line numbers up to 20, then 等; none when a row has no line number", () => {
  const scope = createScriptContext();
  const lines = (count, from = 5) => Array.from({ length: count }, (_, i) => from + i);
  const sentence = (kept) => scope.evaluate(`formatReportKeptTotals(${JSON.stringify(kept)})`);
  assert.equal(sentence(null), "");
  assert.equal(sentence({ count: 5, lines: [5, 8, 10, 14, 15] }), "留着的合计行 5 行（第 5、8、10、14、15 行）：表里有，统计没算。");
  assert.equal(sentence({ count: 20, lines: lines(20) }), `留着的合计行 20 行（第 ${lines(20).join("、")} 行）：表里有，统计没算。`);
  assert.equal(sentence({ count: 1234, lines: lines(20) }), `留着的合计行 1,234 行（第 ${lines(20).join("、")} 行等）：表里有，统计没算。`);
  assert.equal(sentence({ count: 2, lines: null }), "留着的合计行 2 行：表里有，统计没算。");
  // From the state: at most 20 numbers kept, and none at all when a row has no line number.
  const rows = [["甲", "10"], ["乙", "20"], ["丙", "30"], ["合计", "60"], ["合计", "60"]].map(([名称, 金额]) => ({ 名称, 金额 }));
  commitRows(scope, ["名称", "金额"], rows, "no-lines.csv");
  scope.evaluate('__keepTotals()');
  const report = JSON.parse(scope.evaluate("JSON.stringify(buildReportData())"));
  assert.deepEqual(report.keptTotals, { count: 2, lines: null });
  assert.ok(scope.evaluate("buildHtmlReport(buildReportData())").includes("<p>留着的合计行 2 行：表里有，统计没算。</p>"));
});

test("v3.1.0 report: the totals section has its 只等于上面一行 and 另有 N 行 sentences", async () => {
  const region = await importStage3Fixture("分区小计表.csv");
  const single = "其中 1 行只等于上面一行，可能不是合计行，先核对一下。";
  const regionReport = reportOf(region);
  assert.ok(regionReport.html.includes(`<p>${single}</p>`));
  // Kept: the note that says so and still the same sentence.
  region.evaluate('__keepTotals()');
  const excludedReport = reportOf(region);
  assert.match(excludedReport.html, new RegExp(`<h3>疑似合计 \\/ 小计行<\\/h3>\\s*<p>${regExpText("已点不用改：表里和导出都有，统计不算它。")}<\\/p>`));
  assert.ok(excludedReport.html.includes("<p>留着的合计行 5 行（第 5、8、10、14、15 行）：表里有，统计没算。</p>"));
  assert.ok(excludedReport.html.includes(`<p>${single}</p>`));

  const tasks = await importCsvFile(singleLabelTotalsCsv(), "single-labels.csv");
  const tasksReport = reportOf(tasks);
  for (const sentence of ["另有 3 行也带这类字样，但数字对不上，没有列出。", "其中 1 行只等于上面一行，可能不是合计行，先核对一下。"]) {
    assert.ok(tasksReport.html.includes(`<p>${sentence}</p>`), sentence);
  }
  // The sample has neither.
  const { html } = reportOf(await clickSampleButton(sampleOrdersFetchedText()));
  for (const text of [html]) assert.doesNotMatch(text, /只等于上面一行|也带这类字样/);
});

test("v3.1.0 wording: the new sentences use no old interface word and no space between two Chinese characters", async () => {
  const hits = [];
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const region = await importStage3Fixture("分区小计表.csv");
  const tasks = await importCsvFile(taskTableCsv(), "task-table.csv");
  for (const [name, scope] of [["sample", orders], ["region", region], ["tasks", tasks]]) {
    scope.evaluate('__keepTotals(); if (state.duplicateRows) __deleteRepeats()');
    for (const id of ["globalFilterSummary", "dataPageInfo", "statusPanel", ...CONTAINS_NOTE_IDS]) {
      findOldInterfaceWords(`${name} #${id}`, textOf(scope, id), hits);
      if (HAN_SPACE_HAN.test(textOf(scope, id).replace(/「[^」]*」/g, ""))) hits.push(`${name} #${id}: a space between two Chinese characters`);
    }
    const said = `${reportScope(scope)} ${reportPart(scope, "totals")?.text ?? ""}`;
    findOldInterfaceWords(`${name} report`, said, hits);
  }
  // The sentence above the checks is formatQualityScope() (formatQualityScopeNote() is
  // gone), with each of its shapes; as strict as before.
  const fixed = JSON.parse(orders.evaluate(`JSON.stringify([formatUnmatchedTotalLabels(95, 6, true), formatSingleRowTotals(1),
    formatSuspectedTotalKeptNote(1, 1), formatSuspectedTotalKeptNote(2, 5), formatFieldTypeChanged("金额", "numeric", { count: 1, all: false }), formatFieldTypeChanged("金额", "ignore", { count: 0, all: false }), formatFieldTypesRestored(2), formatFieldTypeRunning("金额", "id"), formatFieldTypeMenuTitle("金额"), formatFieldTypeSquare("金额", "id"),
    formatQualityScope(2, [21, 44]), formatQualityScope(1, [21]), formatQualityScope(1, [44], 2, [6, 7]), formatQualityScope(25, Array.from({ length: 25 }, (_, i) => i + 1)),
    formatQualityScope(2, [21, null]), formatAnalysisScope(40, 2), formatAnalysisScope(40, 2, 1),
    formatAnalysisContainsNote(1, 1), formatAnalysisContainsNote(1, 0), formatAnalysisContainsNote(0, 1), GO_TO_CHECKUP_LABEL[0], ...Object.values(STATISTICS_LABELS).map((pair) => pair[0]), STATISTICS_TYPE_ALL[0],
    formatReportKeptTotals({ count: 30, lines: Array.from({ length: 20 }, (_, i) => i + 2) })])`));
  for (const text of fixed) {
    findOldInterfaceWords("format.js", text, hits);
    if (HAN_SPACE_HAN.test(text)) hits.push(`format.js: a space between two Chinese characters: ${text}`);
  }
  assert.deepEqual(hits, []);
});

// ---- The quality layer of the rows in analysis (the interface does not read it yet) ----

// The reference (the kit's g-layer.js gLayerFull() and gCanon(), claude.ai): the counted rows as a
// table of their own, run through the existing whole-file builders, reading kept from the whole file
// (types, number and date strategies); indexes mapped back to state.rows. Evaluated
// into a test context only, never part of the application.
const V341_REFERENCE = String.raw`
function gIncluded(excluded) {
  const indexes = [];
  for (let i = 0; i < state.rows.length; i += 1) if (!excluded.has(i)) indexes.push(i);
  return indexes;
}
function gQualityProfileFull(profile, rows) {
  const field = profile.field;
  const parseNumber = getNumberParser(profile.numberStrategy);
  const nonMissing = [];
  rows.forEach((row) => { if (!isMissing(row[field])) nonMissing.push(row[field]); });
  const unique = new Set(nonMissing.map((value) => normalizeValue(value)));
  const samples = { numeric: [], date: [] };
  const numericLookingSamples = [];
  const numberReadings = { unitCount: 0, unitSamples: [], magnitudeCount: 0, fullwidthCount: 0 };
  let numericCount = 0;
  let dateCount = 0;
  let placeholderFailureCount = 0;
  nonMissing.forEach((value) => {
    const number = parseNumber(value);
    if (number === null) {
      addConversionFailureSample(samples.numeric, value);
      if (placeholderKey(value)) placeholderFailureCount += 1;
      else addConversionFailureSample(numericLookingSamples, value);
    } else {
      numericCount += 1;
      if (parseNumber !== toPlainNumber && toPlainNumber(value) === null) addNumberReading(numberReadings, value, profile.numberStrategy);
    }
    if (toDate(value, profile.dateStrategy)) dateCount += 1;
    else addConversionFailureSample(samples.date, value);
  });
  const sampleValues = [];
  const sampleKeys = new Set();
  nonMissing.forEach((value) => {
    const key = normalizeValue(value);
    if (sampleValues.length >= 3 || sampleKeys.has(key)) return;
    sampleKeys.add(key);
    sampleValues.push(displayValue(value));
  });
  const total = rows.length;
  const byType = { numeric: nonMissing.length - numericCount, date: nonMissing.length - dateCount };
  return {
    field, typeKey: profile.typeKey, total,
    nonMissingCount: nonMissing.length,
    missingCount: total - nonMissing.length,
    missingRate: total ? (total - nonMissing.length) / total : 0,
    uniqueCount: unique.size,
    uniqueRatio: nonMissing.length ? unique.size / nonMissing.length : 0,
    numericCount, dateCount,
    numberReadings,
    numericLooking: { valueCount: nonMissing.length - placeholderFailureCount, numericCount, samples: numericLookingSamples },
    sampleValues,
    conversionFailuresByType: byType,
    conversionFailureCount: byType[profile.typeKey] || 0,
    conversionFailureSamples: [...(samples[profile.typeKey] || [])]
  };
}
function gLayerFull(excluded) {
  const map = gIncluded(excluded);
  const rows = map.map((index) => state.rows[index]);
  const profiles = state.profiles.map((profile) => gQualityProfileFull(profile, rows));
  const idRowIndexes = new Map();
  // The rows told elsewhere (v4.6.0): the cut numbers of the whole file, and the labels of total rows.
  const told = new Map(state.fields.map((field) => [field, new Set(map.flatMap((index, at) => (
    (state.cutNumbers.find((item) => item.field === field)?.indexes || []).includes(index)
    || state.totalLabelRows.some((item) => item.index === index && item.field === field && state.suspectedTotalLabelIndexes.includes(index)) ? [at] : [])))]));
  const idDuplicates = buildIdDuplicateSummary(rows, state.fields, state.profiles, getSourceRowNumber, idRowIndexes, null, told);
  const counted = new Map(buildPlaceholderSummary(rows, state.fields, state.profiles, getSourceRowNumber)
    .map((entry) => [JSON.stringify([entry.field, entry.key]), entry]));
  const placeholders = state.placeholders.flatMap((entry) => {
    const kept = counted.get(JSON.stringify([entry.field, entry.key]));
    return kept ? [kept] : [];
  });
  const excludedLines = new Set([...excluded].map((index) => getSourceRowNumber(state.rows[index])).filter((line) => line !== null));
  const scans = createFormatScans();
  return {
    total: rows.length,
    profiles,
    totalMissing: profiles.reduce((sum, profile) => sum + profile.missingCount, 0),
    duplicateRows: countDuplicateRows(rows, state.fields),
    idDuplicates,
    idDuplicateRowIndexes: [...idRowIndexes].map(([field, indexes]) => [field, indexes.map((i) => map[i])]),
    cutNumbers: state.cutNumbers.flatMap(({ field, indexes }) => (indexes.some((index) => !excluded.has(index)) ? [{ field, indexes: map.filter((index) => indexes.includes(index)) }] : [])),
    garbled: map.flatMap((index) => state.garbled.filter((cell) => cell.index === index)).sort((a, b) => state.fields.indexOf(a.field) - state.fields.indexOf(b.field)),
    mistyped: state.mistyped.flatMap((item) => {
      const cells = map.flatMap((index) => item.cells.filter((cell) => cell[1] === index));
      return cells.length ? [{ ...item, cells }] : [];
    }),
    placeholders,
    numericLooking: buildNumericLookingSummary(profiles),
    constantFields: buildConstantFieldSummary(profiles),
    formulaErrors: state.formulaErrors.length ? buildFormulaErrorSummary(rows, state.fields, (row) => state.sourceFormulaErrors.get(row), getSourceRowNumber) : [],
    dateStyles: buildDateStyleSummary(rows, state.profiles, (row) => state.sourceDateCells.get(row), getSourceRowNumber, scans),
    lookAlikes: buildLookAlikeSummary(rows, state.profiles, scans),
    parseWarnings: state.parseWarnings.filter((warning) => warning.row === null || !excludedLines.has(warning.row))
  };
}
function gCanon(value) {
  return JSON.stringify(value, function (key, item) {
    if (item instanceof Map) return { __map: [...item] };
    if (item instanceof Set) return { __set: [...item] };
    if (item && typeof item === "object" && !Array.isArray(item)) return Object.fromEntries(Object.keys(item).sort().map((k) => [k, item[k]]));
    if (typeof item === "number" && !Number.isFinite(item)) return "__num:" + item;
    return item;
  });
}
// The layer seen through the reference's keys (it holds more: the profiles' strategies, the rows).
function gProject(ref, value) {
  if (Array.isArray(ref) && Array.isArray(value)) return value.map((item, i) => gProject(ref[i] === undefined ? ref[0] : ref[i], item));
  if (ref && typeof ref === "object" && !(ref instanceof Map) && !(ref instanceof Set) && value && typeof value === "object" && !Array.isArray(value)) {
    return Object.fromEntries(Object.keys(ref).map((k) => [k, gProject(ref[k], value[k])]));
  }
  return value;
}
// "" when state.qualityLayer equals the reference for the rows left out now, else the first part
// that differs.
function gLayerMismatch() {
  const excluded = getExcludedIndexSet();
  const ref = gLayerFull(excluded);
  const layer = state.qualityLayer;
  if (!layer) return "no layer";
  const mine = gProject(ref, Object.fromEntries(Object.keys(ref).map((k) => [k, k === "idDuplicateRowIndexes" ? [...layer.idDuplicateRowIndexes] : layer[k]])));
  for (const key of Object.keys(ref)) {
    const x = gCanon(mine[key]);
    const y = gCanon(ref[key]);
    if (x !== y) {
      let i = 0;
      while (i < x.length && x[i] === y[i]) i += 1;
      return key + ": …" + x.slice(Math.max(0, i - 60), i + 100) + " vs …" + y.slice(Math.max(0, i - 60), i + 100);
    }
  }
  if (gCanon(layer.numericStats) !== gCanon(buildNumericStats(getIncludedRows()))) return "numericStats";
  return "";
}
`;

// The sets of rows left out (proto-equiv.cjs) and the three phases: after the import, after every
// common writing is cleared (a change), after one type change.
// Rows are left out through the path of 不用改 on a total (__leaveOut(): refreshAfterKeeping()); the rebuilds are checked as they leave the layer, then every set again.
const V341_LAYER_RUN = `(() => {
  let seed = 11;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const n = state.rows.length;
  const pick = (k) => { const s = new Set(); while (s.size < Math.min(k, n)) s.add(Math.floor(rand() * n)); return s; };
  const sets = [];
  const totals = state.suspectedTotals.map((t) => t.index);
  const repeats = listRepeatedRowIndexes();
  if (totals.length) sets.push(["totals", totals]);
  if (repeats.length) sets.push(["repeats", repeats]);
  if (totals.length && repeats.length) sets.push(["both", [...new Set([...totals, ...repeats])]]);
  if (state.duplicateRowGroups && state.duplicateRowGroups.length) sets.push(["groupFirsts+repeats", [...new Set(state.duplicateRowGroups.flat())]]);
  sets.push(["first", [0]], ["last", [n - 1]], ["r3", [...pick(3)]], ["r10pct", [...pick(Math.ceil(n / 10))]], ["r50pct", [...pick(Math.ceil(n / 2))]]);
  if (n > 1) sets.push(["allButFirst", Array.from({ length: n - 1 }, (_, i) => i + 1)]);
  const bad = [];
  let compared = 0;
  const compare = (phase, name) => { compared += 1; const diff = gLayerMismatch(); if (diff) bad.push(phase + " " + name + ": " + diff.slice(0, 400)); };
  const check = (phase) => sets.forEach(([name, indexes]) => { __leaveOut(indexes); compare(phase, name); });
  const none = () => { __leaveOut([]); return state.qualityLayer === null; };
  check("import");
  const noneAfterImport = none();
  __leaveOut(sets[sets.length - 1][1].slice(0, Math.ceil(n / 3)));
  if (__clearCommonWritings()) check("cleared");
  const numeric = state.profiles.find((p) => p.typeKey === "numeric");
  const category = state.profiles.find((p) => p.typeKey === "category");
  const target = numeric || category;
  __leaveOut(sets[0][1]);
  if (target) {
    changeFieldType(target.field, numeric ? "category" : "numeric");
    compare("retyped", "rebuild");
    check("retyped");
  }
  return JSON.stringify({ bad, compared, noneAfterImport, noneAtEnd: none() });
})()`;

test("v3.4.1 layer: the incremental layer equals the reference on every fixture, example and the generated tables, three phases", async () => {
  const failures = [];
  let tables = 0;
  let compared = 0;
  for (const [file, options] of v341LayerTables()) {
    const scope = await importRepoFile(file, options);
    if (!scope.evaluate("state.rows.length")) {
      failures.push(`${file}: no rows`);
      continue;
    }
    tables += 1;
    scope.evaluate(V341_REFERENCE);
    const result = JSON.parse(scope.evaluate(V341_LAYER_RUN));
    compared += result.compared;
    if (!result.noneAfterImport || !result.noneAtEnd) failures.push(`${file}: a layer with nothing left out`);
    result.bad.forEach((line) => failures.push(`${file}${options.sheet ? `#${options.sheet}` : ""} ${line}`));
  }
  assert.deepEqual(failures, []);
  assert.equal(tables, v341LayerTables().length);
  assert.ok(compared > 500, `compared ${compared}`);
});

test("v4.6.0 layer: with long numbers cut short and total rows whose labels repeat, the layer equals the reference", async () => {
  const line = (id, code, name, number) => `${id},${code},${name},${number}`;
  const rows = Array.from({ length: 30 }, (_, index) => line(`K${100 + (index % 26)}`, index % 5 ? `77310${20567670431000 + index * 7919}` : "7.73108E+18", index === 4 || index === 12 ? "åŒ—äº¬" : index % 3 ? "北京" : "上海", 10 + index));
  rows.splice(8, 0, line("合计", "", "", 999), line("合计", "", "", 998));
  rows.splice(20, 0, line("合计", "", "", 997), line("K101", "7.73108E+18", "锟斤拷", 5));
  // 邮编: three of another length, one of them on a labelled row, which is not told.
  const codes = rows.map((row, index) => `${row},${index === 8 || index === 25 || index === 26 ? "20003" : 200030 + index}`);
  const scope = await importCsvFile(`编号,快递单号,城市,数量,邮编\n${codes.join("\n")}`, "a.csv");
  scope.evaluate(V341_REFERENCE);
  // Three labels, one of them left out: the two others are still no duplicate ID.
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify([state.suspectedTotalLabelIndexes, state.cutNumbers.map((item) => [item.field, item.indexes.length])])")), [[8, 9, 20], [["快递单号", 7]]]);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify([state.garbled.map((cell) => cell.index), state.mistyped.map((item) => item.cells)])")), [[4, 14, 21], [[["20003", 25], ["20003", 26]]]]);
  const repeated = () => JSON.parse(scope.evaluate('JSON.stringify(qualityOf("idDuplicates").map((item) => [item.field, item.values.map((value) => value.value)]))'));
  const REPEATED = [["编号", ["K101", "K100", "K102", "K103"]], ["快递单号", []]];
  assert.deepEqual(repeated(), REPEATED);
  scope.evaluate("__leaveOut([8])");
  assert.deepEqual([repeated(), scope.evaluate("gLayerMismatch()")], [REPEATED, ""]);
  assert.equal(scope.evaluate('listProblemRows({ kind: "mistyped", field: "邮编" }).count'), 2);
  scope.evaluate("__leaveOut([8, 25])");
  assert.deepEqual([scope.evaluate('listProblemRows({ kind: "mistyped", field: "邮编" }).count'), scope.evaluate("gLayerMismatch()")], [1, ""]);
  scope.evaluate("__leaveOut([])");
  const result = JSON.parse(scope.evaluate(V341_LAYER_RUN));
  assert.deepEqual([result.bad, result.noneAfterImport, result.noneAtEnd], [[], true, true]);
  assert.ok(result.compared >= 10, String(result.compared));
});

test("v3.4.1 layer: with nothing left out every getter returns the whole-file object itself", async () => {
  const NAMES = ["totalMissing", "duplicateRows", "idDuplicates", "idDuplicateRowIndexes", "cutNumbers", "garbled", "mistyped", "placeholders", "numericLooking", "constantFields", "formulaErrors", "dateStyles", "lookAlikes", "parseWarnings"];
  const same = (scope) => JSON.parse(scope.evaluate(`JSON.stringify({
    layer: state.qualityLayer,
    names: ${JSON.stringify(NAMES)}.filter((name) => qualityOf(name) !== state[name]),
    profiles: getQualityProfiles() === state.profiles,
    profile: state.profiles.every((profile) => getQualityProfile(profile.field) === profile),
    stats: getQualityNumericStats() === state.qualityNumericStats,
    rows: getQualityRowCount() === state.rows.length,
    excluded: state.rows.some((row, index) => isQualityExcluded(index)),
    writings: state.profiles.filter((profile) => isLookAlikeField(profile)).every((profile) => getQualityWritings(profile.field) === readFieldWritings(state.rows, profile.field, state.formatScans))
  })`));
  const WHOLE = { layer: null, names: [], profiles: true, profile: true, stats: true, rows: true, excluded: false, writings: true };
  for (const file of ["tests/fixtures/examples/orders-2025.csv", "tests/fixtures/checkup/messy.csv"]) {
    const scope = await importRepoFile(file);
    assert.deepEqual(same(scope), WHOLE, `${file} import`);
    const field = scope.evaluate(`state.profiles.find((profile) => profile.typeKey === "numeric").field`);
    // A rebuild (a type change).
    scope.evaluate(`changeFieldType(${JSON.stringify(field)}, "category")`);
    assert.deepEqual(same(scope), WHOLE, `${file} rebuild`);
    // Rows left out: every name is the layer's own; brought back: the whole file's again.
    scope.evaluate('__deleteRepeats()');
    assert.ok(scope.evaluate("state.qualityLayer !== null"));
    assert.deepEqual(JSON.parse(scope.evaluate(`JSON.stringify(${JSON.stringify(NAMES)}.filter((name) => qualityOf(name) !== state.qualityLayer[name]))`)), []);
    assert.equal(scope.evaluate("getQualityProfiles() === state.qualityLayer.profiles && getQualityRowCount() === state.qualityLayer.total"), true);
    scope.evaluate('undoTableStep()');
    assert.deepEqual(same(scope), WHOLE, `${file} left out and brought back`);
  }
});

test("v3.4.1 layer: leaving rows out builds no row key, no profile, no writings; one numeric statistics", async () => {
  const COUNTED = ["buildColumnProfile", "collectFieldWritings", "buildExactRowKey", "groupIdValueIndexes", "forEachDateStyle", "totalRowLabel", "buildNumericStats"];
  for (const file of ["tests/fixtures/examples/orders-2025.csv", "tests/fixtures/checkup/messy.csv"]) {
    const scope = await importRepoFile(file, { count: COUNTED });
    scope.calls();
    // The layer itself, for each kind left out (the repeated rows are shadowed: no writings again).
    const layerCalls = (rows) => {
      scope.evaluate(`__leaveOut(${rows})`);
      scope.calls();
      scope.evaluate("buildQualityLayer(getExcludedIndexSet())");
      return scope.calls();
    };
    const zero = { buildColumnProfile: 0, collectFieldWritings: 0, buildExactRowKey: 0, groupIdValueIndexes: 0, forEachDateStyle: 0, totalRowLabel: 0, buildNumericStats: 0 };
    assert.deepEqual(layerCalls("listRepeatedRowIndexes()"), zero, `${file} repeats`);
    if (scope.evaluate("state.suspectedTotals.length")) {
      const totals = layerCalls("[...listRepeatedRowIndexes(), ...state.suspectedTotals.map((item) => item.index)]");
      assert.deepEqual({ ...totals, collectFieldWritings: 0 }, zero, `${file} totals`);
    }
    scope.evaluate('__leaveOut([])');
    // The whole path without a filter builds the counted rows' statistics once (the layer's, which
    // the analysis takes over); bringing every row back builds none.
    scope.calls();
    scope.evaluate('__leaveOut(listRepeatedRowIndexes())');
    assert.equal(scope.calls().buildNumericStats, 1, `${file} left out`);
    assert.equal(scope.evaluate("state.numericStats === state.qualityLayer.numericStats"), true);
    scope.evaluate('__leaveOut([])');
    assert.equal(scope.calls().buildNumericStats, 0, `${file} brought back`);
    assert.equal(scope.evaluate("state.qualityLayer"), null);
  }
  // The first screen reads the bounds of the rows in analysis;
  // leaving messy's repeated rows out and bringing them back reads 金额 for outliers once in all
  // (checkupOutlierRows() keeps the whole file's bounds and the latest other ones).
  const messy = await importRepoFile("tests/fixtures/checkup/messy.csv", { count: ["scanCheckupOutlierRows"] });
  messy.calls();
  messy.evaluate('__leaveOut(listRepeatedRowIndexes()); __leaveOut([]); __leaveOut(listRepeatedRowIndexes()); __leaveOut([])');
  assert.equal(messy.calls().scanCheckupOutlierRows, 1);
});

// ---- The quality figures, problem rows and column settings follow the rows in analysis ----

// 14 rows and a total row (row 16 of the file): its 数量 cannot be read and its 备注 holds the
// table's only N/A; row 4's 数量 cannot be read either.
const V341_TOTAL_TABLE = (() => {
  const rows = Array.from({ length: 14 }, (_, i) => [String(i + 1), i % 2 ? "华北" : "华东", String(100 * (i + 1)), i === 2 ? "约3" : String(i + 1), "好"]);
  const sum = rows.reduce((total, row) => total + Number(row[2]), 0);
  return ["序号,地区,金额,数量,备注", ...rows.map((row) => row.join(",")), `合计,,${sum},约105,N/A`].join("\r\n") + "\r\n";
})();
const v341TotalTable = () => importCsvFile(V341_TOTAL_TABLE, "totals15.csv");

test("v3.4.1 find and count: a left-out total stays out after a type change, and the quality figures do not count it", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const total = orders.evaluate("state.suspectedTotals[0].index");
  assert.equal(qualityFigures(orders).blanks, 6);
  orders.evaluate('__keepTotals()');
  const check = (step) => {
    assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify([state.suspectedTotals.map((item) => item.index), state.keptTotals])")), [[total], [total]], step);
    assert.equal(qualityFigures(orders).blanks, 0, step);
    assert.equal(qualityFigures(orders).outlierFields, 0, step);
    assert.equal(orders.evaluate('listProblemCategories().some((category) => category.kind === "suspectedTotal")'), false, step);
  };
  check("left out");
  orders.evaluate('changeFieldType("金额", "category")');
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(state.keptTotals)")), [total]);
  assert.equal(qualityFigures(orders).blanks, 0);
  orders.evaluate('changeFieldType("金额", "numeric")');
  check("back to numeric");
  // Brought back: the whole file's figures again.
  orders.evaluate('__remindTotals()');
  assert.equal(qualityFigures(orders).blanks, 6);
  assert.equal(orders.evaluate('listProblemCategories().some((category) => category.kind === "suspectedTotal")'), true);
});

test("v3.4.1 placeholders: a writing only left-out rows hold is not listed; brought back, it is listed again", async () => {
  // A pending key only the left-out rows hold is not listed;
  // brought back, it is again.
  const fresh = await v341TotalTable();
  fresh.evaluate('__keepTotals()');
  assert.deepEqual(JSON.parse(fresh.evaluate('JSON.stringify(qualityOf("placeholders").filter((item) => item.field === "备注"))')), []);
  fresh.evaluate('__remindTotals()');
  assert.deepEqual(JSON.parse(fresh.evaluate('JSON.stringify(qualityOf("placeholders").filter((item) => item.field === "备注").map((item) => [item.key, item.count]))')), [["N/A", 1]]);
});

test("v3.4.1 viewer (v4.4.0: the bar): leaving rows out and back changes the places at once, a rebuild keeps them; a kind with none left is no kind any more", async () => {
  // 备注 blank on rows 1–100 and on the 10 copies of row 100: 110 blank rows.
  const rows = Array.from({ length: 100 }, (_, i) => [`R${i + 1}`, "甲", String(i + 1), ""]);
  for (let k = 0; k < 10; k += 1) rows.push(rows[99].slice());
  for (let i = 101; i <= 120; i += 1) rows.push([`R${i}`, "乙", String(i), "有"]);
  const scope = await importCsvFile(["编号,名称,数量,备注", ...rows.map((row) => row.join(","))].join("\r\n") + "\r\n", "pages.csv");
  assert.equal(scope.evaluate("state.duplicateRows"), 10);
  scope.evaluate('openDataJump({ category: state.problemCategories.find((category) => category.kind === "missing" && category.field === "备注") })');
  const view = () => JSON.parse(scope.evaluate('JSON.stringify([state.dataJump.items.length, listProblemRows({ kind: "missing", field: "备注" }).items.length])'));
  assert.deepEqual(view(), [110, 110]);
  scope.evaluate("__leaveOut(listRepeatedRowIndexes())");
  assert.deepEqual(view(), [100, 100]);
  scope.evaluate("__leaveOut([])");
  assert.deepEqual(view(), [110, 110]);
  scope.evaluate('changeFieldType("名称", "ignore")');
  assert.deepEqual(view(), [110, 110]);
  // The duplicate rows' kind: leaving them out empties it, so it is in no list and opens no more.
  const kinds = () => JSON.parse(scope.evaluate('JSON.stringify([state.problemCategories.some((item) => item.kind === "duplicateRows"), listProblemRows({ kind: "duplicateRows" })?.items.length ?? null, openDataJump({ category: { kind: "duplicateRows" } })])'));
  assert.deepEqual(kinds(), [true, 11, true]);
  scope.evaluate("__leaveOut(listRepeatedRowIndexes())");
  assert.deepEqual(kinds(), [false, null, false]);
});

test("v3.4.1 viewer: no row left out is listed, and no note says （不计入分析）", async () => {
  for (const [scope, language] of [[await clickSampleButton(sampleOrdersFetchedText()), "zh"], [await importCheckupFixture("messy-en.csv", "en"), "en"]]) {
    scope.evaluate('if (state.suspectedTotals.length) __keepTotals(); __deleteRepeats()');
    const excluded = JSON.parse(scope.evaluate("JSON.stringify([...getExcludedIndexSet()])"));
    assert.ok(excluded.length > 0);
    const listed = JSON.parse(scope.evaluate("JSON.stringify(listProblemCategories().flatMap((category) => listProblemRows(category).items.map((item) => item.index)))"));
    assert.deepEqual(listed.filter((index) => excluded.includes(index)), [], language);
    const pages = scope.evaluate(`state.problemCategories.map((category) => { const list = listProblemRows(category); return JSON.stringify(list.items.map((item) => item.note)) + buildProblemRowsCsvContent(list, state.fields); }).join("")`);
    assert.doesNotMatch(pages, /不计入分析|excluded from analysis|不进统计|not in stats/i, language);
  }
});


test("v3.4.1 layer: leaving rows out builds the statistics once, shared with the analysis", async () => {
  const scope = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { count: ["buildNumericStats"] });
  scope.evaluate(V341_REFERENCE);
  for (const kind of ["state.suspectedTotals.map((item) => item.index)", "listRepeatedRowIndexes()"]) {
    scope.calls();
    scope.evaluate(`__leaveOut(${kind})`);
    assert.equal(scope.calls().buildNumericStats, 1, kind);
    assert.equal(scope.evaluate("state.numericStats === state.qualityLayer.numericStats"), true, kind);
    assert.equal(scope.evaluate("gCanon(state.numericStats) === gCanon(buildNumericStats(getIncludedRows()))"), true, kind);
    assert.equal(scope.evaluate("state.numericStats.every((item) => Number.isFinite(item.mean) && Number.isFinite(item.sum))"), true, kind);
  }
});

test("v3.4.1 (v4.2.0 ②: the menu of the types): counts of the counted rows, types of the whole file", async () => {
  const table = await v341TotalTable();
  table.evaluate('__keepTotals()');
  // The table is the one of the file without the total row (types are the same both ways here).
  const without = await importCsvFile(V341_TOTAL_TABLE.split("\r\n").filter((line) => !line.startsWith("合计")).join("\r\n"), "totals15.csv");
  assert.deepEqual(JSON.parse(table.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")), JSON.parse(without.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")));
  // The menu of the types, column by column (its failures are of the counted rows).
  const menus = (scope) => JSON.parse(scope.evaluate('JSON.stringify(state.fields.map((field) => { openFieldTypeMenu(field, "sidebar"); const html = dom.fieldTypeItems.innerHTML; closeFieldTypeMenu(); return html; }))'));
  assert.deepEqual(menus(table), menus(without));
  // The menu and the sentence after a change count the rows in analysis (数量: row 4).
  assert.deepEqual([table.evaluate('countQualityConversionFailures("数量", "numeric")'), table.evaluate('countFieldConversionFailures("数量", "numeric")')], [1, 2]);
  table.evaluate('changeFieldType("数量", "category"); changeFieldType("数量", "numeric")');
  assert.equal(typeNotice(table), "「数量」改成按数字读了，已经重新检查。1 格认不出，不算进合计和平均。改回文字");
  // A change writes the whole file's count into the whole-file profile.
  assert.equal(table.evaluate('getFieldProfile("数量").conversionFailureCount'), 2);
  assert.equal(table.evaluate('getQualityProfile("数量").conversionFailureCount'), 1);
});

test("v3.4.1 checkup: 查看这 N 行 counts only the rows the viewer lists", async () => {
  const table = await v341TotalTable();
  // The conversion card's right button is 一起改…; its view is what checkupViewAction() gives (as the button had).
  const viewOf = (scope, kind) => JSON.parse(scope.evaluate(`JSON.stringify(state.checkupCards.filter((card) => card.kind === ${JSON.stringify(kind)}).map((card) => { const action = checkupViewAction(card.kind, state.checkupSummary.kinds.find((item) => item.kind === card.kind).cells, card.rows); return [action.view, new Set(listProblemRows(action.category).items.map((item) => item.index)).size]; }))`))[0];
  // Rows 4 and 16 (the total) cannot be read; then only row 4 is counted, and the viewer lists only it.
  assert.deepEqual(viewOf(table, "conversion"), [{ mode: "rows", count: 2 }, 2]);
  table.evaluate('__keepTotals()');
  assert.deepEqual(viewOf(table, "conversion"), [{ mode: "rows", count: 1 }, 1]);
  // Every 查看这 N 行 card of messy and messy-en (写法不一样, 读取有疑问), the repeated rows left out.
  let checked = 0;
  for (const scope of [await importCheckupFixture("messy.csv"), await importCheckupFixture("messy-en.csv", "en")]) {
    scope.evaluate('__deleteRepeats()');
    // The writing card's right button is 一起改…; its view is what checkupViewAction() gives.
    const cards = JSON.parse(scope.evaluate('JSON.stringify(state.checkupCards.filter((card) => ["lookAlike", "parseWarnings"].includes(card.kind)).map((card) => [card.kind, checkupViewAction(card.kind, state.checkupSummary.kinds.find((item) => item.kind === card.kind).cells, card.rows)]).filter(([, action]) => action.view.mode === "rows").map(([kind, action]) => [kind, action.view.count, new Set(listProblemRows(action.category).items.map((item) => item.index)).size]))'));
    cards.forEach(([kind, count, listed]) => assert.equal(count, listed, kind));
    checked += cards.length;
  }
  // Two of each kind.
  assert.equal(checked, 4);
});

// 「sales」 is written 3 times in the file (one row twice more) and 「Sales」 twice, so the whole
// file's main writing is 「sales」; with the two extra rows left out it is 「Sales」 (2 against 1). The
// date column the same way (2025-01-04 three times, 2025/1/x twice), and 备注 has a blank on the
// repeated row and on another row (a finding that touches the rows left out).
const V341_MAIN_WRITING_CSV = csvOfRows(["姓名", "部门", "日期", "备注", "金额"], [
  ["张一", "Sales", "2025/1/2", "好", 100], ["张二", "Sales", "2025/1/3", "好", 200],
  ["张三", "sales", "2025-01-04", "", 300], ["张三", "sales", "2025-01-04", "", 300], ["张三", "sales", "2025-01-04", "", 300],
  ["李四", "Finance", "", "好", 400], ["王五", "Finance", "", "好", 500], ["赵六", "HR", "", "", 600]
]);

test("v3.4.1 checkup: the main writing can change with the rows left out; the card, the report and the kind's list say the new one", async () => {
  const scope = await importCsvFile(V341_MAIN_WRITING_CSV, "main-writing.csv");
  const kindOf = (name) => { const found = checkupOf(scope).kinds.find(([kind]) => kind === name); return found && [found[0], found[1], found[3]]; };
  const lookAlike = () => kindOf("lookAlike");
  const cardOf = (kind) => JSON.parse(scope.evaluate(`JSON.stringify(state.checkupCards.find((card) => card.kind === ${JSON.stringify(kind)}))`));
  const viewerNotes = () => JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "lookAlike", field: "部门" }).items.map((item) => [item.line, item.note]))'));
  // The whole file: the two 「Sales」 rows (file rows 2 and 3) are the other writing.
  assert.deepEqual(lookAlike(), ["lookAlike", 2, [2, 3]]);
  assert.deepEqual(kindOf("dateStyle"), ["dateStyle", 2, [2, 3]]);
  assert.equal(cardOf("dateStyle").detail.mainSample, "2025-01-04");
  assert.deepEqual(cardOf("lookAlike").detail.parts.map((part) => part.example), ["Sales"]);
  assert.match(reportPart(scope, "lookAlikes").text, /「sales」3 个（主写法） \/ 「Sales」2 个（大小写）/);
  assert.deepEqual(viewerNotes().map(([line]) => line), [2, 3]);
  assert.ok(viewerNotes().every(([, note]) => note.includes("主写法是「sales」")), JSON.stringify(viewerNotes()));
  // The two extra rows (file rows 5 and 6) left out: 「Sales」 is the main writing, file row 4 the other.
  scope.evaluate('__deleteRepeats()');
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(getQualityLayer() && [...getQualityLayer().excluded])")), [3, 4]);
  assert.deepEqual(lookAlike(), ["lookAlike", 1, [4]]);
  assert.deepEqual(kindOf("dateStyle"), ["dateStyle", 1, [4]]);
  assert.equal(cardOf("dateStyle").detail.mainSample, "2025/1/2");
  assert.deepEqual(cardOf("lookAlike").detail.parts.map((part) => part.example), ["sales"]);
  // 备注's blanks: the row in analysis and 赵六; nothing about the rows left out (no half sentence).
  assert.ok(findingsOf(scope).length > 0 && findingsOf(scope).every((line) => !line.includes("不计入分析")), JSON.stringify(findingsOf(scope)));
  assert.equal(JSON.parse(scope.evaluate("JSON.stringify(state.checkupOthers)")).some((finding) => "excluded" in finding), false);
  assert.match(reportPart(scope, "lookAlikes").text, /「Sales」2 个（主写法） \/ 「sales」1 个（大小写）/);
  assert.deepEqual(viewerNotes().map(([line]) => line), [4]);
  assert.match(viewerNotes()[0][1], /主写法是「Sales」/);
  // The card the first screen draws, and the summary it keeps, count the same row.
  const card = cardOf("lookAlike");
  assert.equal(card.rows, 1);
  assert.deepEqual(card.samples.map((sample) => [sample.line, sample.value]), [[4, "sales"]]);
  assert.equal(scope.evaluate("state.checkupSummary.rowCount"), checkupOf(scope).N);
  // English: the same row, the new main writing.
  scope.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.match(reportPart(scope, "lookAlikes").text, /“Sales” 2 \(most common\) \/ “sales” 1 \(upper and lower case\)/);
  assert.match(JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "lookAlike", field: "部门" }).items.map((item) => item.note))'))[0], /most often written “Sales”/);
  scope.evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  // Back in: the whole file's again.
  scope.evaluate('undoTableStep()');
  assert.deepEqual(lookAlike(), ["lookAlike", 2, [2, 3]]);
  assert.equal(cardOf("dateStyle").detail.mainSample, "2025-01-04");
});

test("v3.4.1 report: the quality part counts the rows in analysis, types from the whole file; its sentence in both languages, no old words", async () => {
  const reportIn = (scope, language) => {
    const shown = scope.evaluate("currentLanguage");
    switchLanguage(scope, language);
    try { return reportOf(scope); } finally { switchLanguage(scope, shown); }
  };
  const orders = await sampleWithRowsOut();
  const zh = reportIn(orders, "zh");
  const en = reportIn(orders, "en");
  // Counts and examples of the 40 counted rows (as the page shows them), types of the whole file.
  const field = (report, name) => report.fieldTypes.find((item) => item.field === name);
  assert.deepEqual(["订单编号", "下单日期", "数量"].map((name) => { const item = field(zh.report, name); return [item.typeKey, item.nonMissingCount, item.uniqueCount, item.missingCount]; }),
    [["id", 40, 40, 0], ["date", 40, 40, 0], ["numeric", 40, 21, 0]]);
  assert.deepEqual(zh.report.fieldTypes, JSON.parse(orders.evaluate("JSON.stringify(getQualityProfiles().map((profile) => [profile.field, profile.nonMissingCount, profile.uniqueCount]))")).map(([name, nonMissingCount, uniqueCount]) => ({ ...field(zh.report, name), nonMissingCount, uniqueCount })));
  assert.deepEqual([zh.report.quality.totalMissing, zh.report.quality.duplicateRows, zh.report.quality.idDuplicates.flatMap((item) => item.values).length], [0, 0, 0]);
  assert.deepEqual(zh.report.quality.missingByField.map((item) => item.missingCount), Array(9).fill(0));
  assert.deepEqual(zh.report.quality.outliers.map((item) => item.outlierCount), [0, 0]);
  assert.deepEqual(zh.report.quality.placeholders.pending.map((entry) => [entry.field, entry.count]), [["金额", 1], ["销售代表", 1]]);
  // The totals section still lists what was found (the finding is the whole file's).
  assert.equal(zh.report.quality.suspectedTotals.length, 1);
  // The sentence of the quality part, Chinese and English; the one under the filters went with that section.
  const sentences = [
    [zh.html, "下面的检查不含删掉的 1 行（第 21 行）和留着的 1 行合计。"],
    [en.html, "The checks below leave out the 1 deleted row (row 21) and the 1 kept total row."]
  ];
  for (const [html, scope] of sentences) {
    assert.ok(html.includes(`<p>${scope}</p>`), scope);
  }
  for (const old of ["质量页检查的是", "数据质量部分始终基于原始数据", "The quality checks cover all", "数据质量部分", "The data quality part", "不受筛选影响", "未设置筛选", "filters do not change", "always uses the original data", "（不计入分析）", "(excluded from analysis)"]) {
    assert.ok(!zh.html.includes(old) && !en.html.includes(old), old);
  }

  // English file, repeats only: twelve rows named; one row; more than 20; a row without a file row.
  const messy = await importCheckupFixture("messy-en.csv", "en");
  messy.evaluate('__deleteRepeats()');
  const messyEn = reportIn(messy, "en");
  const messyLines = messyEn.report.quality.scope.deletedLines;
  assert.equal(messyLines.length, 12);
  assert.ok(messyEn.html.includes(`<p>The checks below leave out the 12 deleted rows (rows ${messyLines.join(", ")}).</p>`));
  const scopeSentence = (count, lines) => messy.evaluate(`formatQualityScope(${count}, ${JSON.stringify(lines)})`);
  const many = Array.from({ length: 25 }, (_, i) => 5 + i);
  const inZh = (text) => { switchLanguage(messy, "zh"); try { return text(); } finally { switchLanguage(messy, "en"); } };
  assert.equal(scopeSentence(1, [44]), "The checks below leave out the 1 kept total row (row 44).");
  assert.equal(scopeSentence(25, many), `The checks below leave out the 25 kept total rows (rows ${many.slice(0, 20).join(", ")} and more).`);
  assert.equal(scopeSentence(2, [21, null]), "The checks below leave out the 2 kept total rows.");
  assert.equal(inZh(() => scopeSentence(25, many)), `下面的检查不含留着的 25 行合计（第 ${many.slice(0, 20).join("、")} 行等）。`);
  assert.equal(inZh(() => scopeSentence(2, [21, null])), "下面的检查不含留着的 2 行合计。");

  // A snapshot without the file rows: the sentence without them.
  const old = JSON.parse(JSON.stringify(zh.report));
  old.quality.scope = { totalRows: 42, keptTotalRows: 2 };
  put(orders.context, "__oldScopeReport", old);
  const oldHtml = orders.evaluate("buildHtmlReport(normalizeReportSnapshot(__oldScopeReport))");
  assert.match(oldHtml, /<h2>数据质量报告<\/h2>\s*<p>下面的检查不含留着的 2 行合计。<\/p>/);

  // The old-word guard and the English wording guard, on what only shows with rows left out.
  const hits = [];
  for (const [name, html] of [["zh", zh.html], ["messy zh", reportIn(messy, "zh").html]]) findOldInterfaceWords(`report ${name}`, html, hits);
  assert.deepEqual(hits, []);
  for (const text of [sentences[0][1], inZh(() => scopeSentence(25, many))]) {
    assert.doesNotMatch(text, HAN_SPACE_HAN, text);
    assert.doesNotMatch(text, /[A-Za-z0-9][㐀-鿿]/, text);
    assert.doesNotMatch(text, /排除|剔除|移除/, text);
  }
  for (const text of [sentences[1][1], scopeSentence(1, [44]), scopeSentence(25, many), scopeSentence(2, [21, null])]) {
    assert.doesNotMatch(text, /[㐀-鿿]|\bcategor(y|ies)\b|\bempty\b|n['’]t\b/i, text);
  }
});

// The checkup's rows made the slow way from the problem rows with the checkup's rules,
// on the quality layer's spellings: the rows the first screen counts are the rows the quality check
// lists, with rows left out too.
const CHECKUP_SLOW_ROWS = `(() => {
  const pending = new Map();
  qualityOf("placeholders").forEach((entry) => {
    if (entry.fieldIgnored || entry.tier !== "common") return;
    if (!pending.has(entry.field)) pending.set(entry.field, new Set());
    pending.get(entry.field).add(entry.key);
  });
  const rows = {};
  listProblemCategories().forEach((category) => {
    if (!${JSON.stringify(CHECKUP_KIND_ORDER)}.includes(category.kind)) return;
    if (category.kind === "placeholder" && !pending.get(category.field)?.has(category.key)) return;
    listProblemRows(category).items.forEach((item) => {
      if (item.index === null) return;
      if (category.kind === "conversion" && pending.get(category.field)?.has(placeholderKey(state.rows[item.index][category.field]))) return;
      (rows[category.kind] = rows[category.kind] || new Set()).add(item.index);
    });
  });
  const expected = Object.entries(rows).map(([kind, set]) => [kind, [...set].sort((a, b) => a - b)]);
  return JSON.stringify(${JSON.stringify(CHECKUP_KIND_ORDER)}.flatMap((kind) => expected.filter(([k]) => k === kind)));
})()`;

test("v3.4.1 checkup: with rows left out, every row the first screen counts is a row the quality check lists", async () => {
  const scopes = [...await importEveryCheckupFile(), ["main-writing.csv", await importCsvFile(V341_MAIN_WRITING_CSV, "main-writing.csv")], ["totals15.csv", await v341TotalTable()]];
  let compared = 0;
  for (const [name, scope] of scopes) {
    const sets = JSON.parse(scope.evaluate(`JSON.stringify((() => {
      const n = state.rows.length;
      const sets = [];
      if (state.suspectedTotals.length) sets.push(["totals", state.suspectedTotals.map((item) => item.index)]);
      const repeats = listRepeatedRowIndexes();
      if (repeats.length) sets.push(["repeats", repeats]);
      if (state.duplicateRowGroups && state.duplicateRowGroups.length) sets.push(["groups", [...new Set(state.duplicateRowGroups.flat())]]);
      sets.push(["first", [0]], ["every third", Array.from({ length: n }, (_, i) => i).filter((i) => i % 3 === 1)], ["half", Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === 0)]);
      return sets.filter(([, indexes]) => indexes.length < n);
    })())`));
    for (const [set, indexes] of sets) {
      scope.evaluate(`__leaveOut(${JSON.stringify(indexes)})`);
      const actual = scope.evaluate("JSON.stringify(state.checkupSummary.kinds.map((item) => [item.kind, item.rows]))");
      assert.equal(actual, scope.evaluate(CHECKUP_SLOW_ROWS), `${name} ${set}`);
      assert.equal(scope.evaluate("JSON.stringify(buildCheckupSummary().kinds.map((item) => [item.kind, item.rows]))"), actual, `${name} ${set} (made again)`);
      // No finding names the rows left out (they are in none of them).
      assert.equal(JSON.parse(scope.evaluate("JSON.stringify(state.checkupOthers)")).some((finding) => "excluded" in finding), false, `${name} ${set}`);
      compared += 1;
    }
    scope.evaluate("__leaveOut([])");
  }
  assert.ok(compared > 80, `compared ${compared}`);
});

// 其他发现 that only the rows in analysis show: 14 rows, two identical rows with 金额 900, then the
// total of all of them. 备注 is 好 but N/A on the total; 规格 is a number on 7 rows of 17; 地区 is
// blank on one row and on the total.
const V341_FINDINGS_CSV = (() => {
  const rows = Array.from({ length: 14 }, (_, i) => [`项${i + 1}`, i === 4 ? "" : i % 2 ? "华北" : "华东", String(10 + i), "好", i < 7 ? String(100 + i) : `A${i}`]);
  rows.push(["重复", "华南", "900", "好", "X"], ["重复", "华南", "900", "好", "X"]);
  const sum = rows.reduce((total, row) => total + Number(row[2]), 0);
  rows.push(["合计", "", String(sum), "N/A", "合计码"]);
  return csvOfRows(["名称", "地区", "金额", "备注", "规格"], rows);
})();

test("v3.4.1 also noticed: constant columns, numeric-looking text, blanks on totals and outlier rows count the rows in analysis", async () => {
  const scope = await importCsvFile(V341_FINDINGS_CSV, "findings.csv");
  const leaveOut = (indexes) => scope.evaluate(`__leaveOut(${JSON.stringify(indexes)})`);
  const others = () => JSON.parse(scope.evaluate("JSON.stringify(state.checkupOthers)"));
  const find = (kind) => others().find((finding) => finding.kind === kind);
  assert.equal(scope.evaluate("state.suspectedTotals.map((item) => item.index).join()"), "16");
  assert.equal(scope.evaluate('getFieldProfile("规格").typeKey'), "category");
  assert.deepEqual([find("constant"), find("numericLooking")], [undefined, undefined]);
  // The two 900 rows and the total left out: 备注 is only 好, 规格 is a number on 7 of 14, and the one
  // blank of 地区 is not on a total row.
  leaveOut([14, 15, 16]);
  assert.deepEqual(find("constant").fields.map((item) => [item.field, item.value]), [["备注", "好"]]);
  assert.deepEqual(find("numericLooking").items, [{ field: "规格", valueCount: 14, numericCount: 7 }]);
  assert.deepEqual([find("blanks").count, find("blanks").totalLines], [1, null]);
  // Only the two 900 rows left out: the total is the only high value, and the finding says so.
  leaveOut([14, 15]);
  assert.deepEqual([find("outliers").parts, find("outliers").totalRows], [[{ field: "金额", count: 1 }], 1]);
  leaveOut([]);
  assert.equal(scope.evaluate("getQualityLayer()"), null);
});

// Every sentence said only with rows left out (with "The extra row …" for one repeated
// row), pinned in both languages and run through the old-word guard and the English wording guard:
// they only show with rows left out, so no other fixture reaches them.
const V341_SENTENCES = [
  ["formatQualityScope(1, [44])", "下面的检查不含留着的 1 行合计（第 44 行）。", "The checks below leave out the 1 kept total row (row 44)."],
  ["formatQualityScope(2, [21, 44])", "下面的检查不含留着的 2 行合计（第 21、44 行）。", "The checks below leave out the 2 kept total rows (rows 21, 44)."],
  ["formatQualityScope(25, Array.from({ length: 25 }, (_, i) => i + 2))", `下面的检查不含留着的 25 行合计（第 ${Array.from({ length: 20 }, (_, i) => i + 2).join("、")} 行等）。`, `The checks below leave out the 25 kept total rows (rows ${Array.from({ length: 20 }, (_, i) => i + 2).join(", ")} and more).`],
  ["formatQualityScope(2, [21, null])", "下面的检查不含留着的 2 行合计。", "The checks below leave out the 2 kept total rows."],
  ["formatSuspectedTotalKeptNote(1, 1)", "已点不用改：表里和导出都有，统计不算它。", "Kept as is: in the table and in the export, but not counted in the statistics."],
  ["formatSuspectedTotalKeptNote(2, 3)", "其中 2 行已点不用改：表里和导出都有，统计不算它。其余的仍按普通数据参与统计。", "2 of them are kept as is: in the table and in the export, but not counted in the statistics. The rest still counts as ordinary data."],
  ["formatSuspectedTotalKeptNote(1, 3)", "其中 1 行已点不用改：表里和导出都有，统计不算它。其余的仍按普通数据参与统计。", "1 of them is kept as is: in the table and in the export, but not counted in the statistics. The rest still count as ordinary data."]
];

test("v3.4.1 wording: every new sentence in both languages, no old words, no space between Han characters", () => {
  const scope = createScriptContext();
  const sayIn = (language, call) => {
    scope.evaluate(`setInterfaceLanguage(${JSON.stringify(language)})`);
    return scope.evaluate(call);
  };
  const pairs = V341_SENTENCES.map(([call, zh, en]) => {
    assert.equal(sayIn("zh", call), zh, call);
    assert.equal(sayIn("en", call), en, call);
    return [zh, en];
  });
  const hits = [];
  for (const [zh, en] of pairs) {
    // The user's own field names and values sit in 「」 / “”; the words around them are checked.
    const ownZh = withoutQuoted(zh);
    const ownEn = withoutQuoted(en);
    findOldInterfaceWords("v3.4.1", ownZh, hits);
    if (/排除|剔除|移除/.test(ownZh)) hits.push(`排除 / 剔除 / 移除: ${zh}`);
    if (HAN_SPACE_HAN.test(ownZh)) hits.push(`a space between two Chinese characters: ${zh}`);
    if (/[A-Za-z0-9][㐀-鿿]/.test(ownZh)) hits.push(`no space after Latin letters or digits: ${zh}`);
    if (/[\p{Script=Han}　-〿！-／：-＠]/u.test(ownEn)) hits.push(`Chinese in the English: ${en}`);
    if (/["']|\bcategor(y|ies)\b|\bempty\b|n['’]t\b|\b1 rows\b|\bthese 1\b|\bThe 1 extra\b/i.test(ownEn)) hits.push(`English wording: ${en}`);
  }
  assert.deepEqual(hits, []);
});
