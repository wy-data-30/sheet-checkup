// 导出、报告、文件名。
const {
  APP_PAGE_FILES,
  test, assert, path, createScriptContext, XLSX, Papa, fs, crypto, indexHtmlSource, put, createExcelContext,
  importXlsxSheet, readExampleCsv, BAD_AMOUNT_ROWS, commitRows, regExpText, assertInOrder, reportOf,
  importStage3Fixture, importWorkbookFile, STORE_HEADER_NOTE, importCsvFile, idDuplicates, behaviorCsv, commitColumns,
  PLACEHOLDER_MAYBE_NOTE_TEXT, UNIT_SECTION_COLUMNS, WEIGHT_CONFLICT_TEXT, SALES_CONVERSION_TEXT, FLOOR_HINT_TEXT,
  ORDER_AMOUNT_CONVERSION_TEXT, captureDownloads, REPO_ROOT, repoFile, buildErrorWorkbook, subtotalsCsv,
  standardizeCheckOf, standardizedCsv, clickSampleButton, sampleOrdersFetchedText, sampleWithRowsOut, textOf,
  OLD_STANDARDIZED_NAME, reportScenario, v321ImportSheet, switchLanguage, importRepoFile, v341LayerTables,
  v400Commit, v400Json, v403, v404Change, v407Open, V407_RECHECKED, v408Downloads, v408Sheet, v408Frame, V408_TABLE,
  v410File, v41iPage, v42rSample, V42R_DELETE_6, openCard, clickFinding, importCheckupFixture, v407Frame
} = require("./helpers.cjs");


test("reports carry unconvertible counts and escaped samples", () => {
  const scope = createScriptContext();
  const rows = BAD_AMOUNT_ROWS.map((row, index) => (index === 2 ? { ...row, 金额: "<b>x</b>|y" } : row));
  commitRows(scope, ["金额", "地区"], rows);

  const report = JSON.parse(scope.evaluate('JSON.stringify(buildReportData(new Date("2026-10-25T00:00:00.000Z")))'));
  assert.equal(report.numericStats.find((item) => item.field === "金额").invalidCount, 3);
  assert.deepEqual(report.fieldTypes.find((item) => item.field === "金额").conversionFailureSamples, ["<b>x</b>|y", "待定", "约500"]);
  assert.deepEqual(report.fieldTypes.find((item) => item.field === "地区").conversionFailureSamples, []);

  put(scope.context, "__report", report);
  const html = scope.evaluate("buildHtmlReport(__report)");
  assert.match(html.split("数字列统计")[1], /<th>有效数量<\/th><th>认不出<\/th>/);
  // The whole header row, in order.
  assert.match(html.split("数字列统计")[1], /<th>字段<\/th><th>有效数量<\/th><th>认不出<\/th><th>合计<\/th><th>平均值<\/th><th>中位数<\/th><th>最小值<\/th><th>最大值<\/th><\/tr>/);
  assert.match(html.split("数字列统计")[1], /<td>金额<\/td><td>12<\/td><td>3<\/td>/);
  assert.match(html, /<td>3（&lt;b&gt;x&lt;\/b&gt;\|y、待定、约500）<\/td>/);
  assert.doesNotMatch(html, /<b>x<\/b>/);


  const legacy = {
    numericStats: [{ field: "金额", count: 2, mean: "1", median: "1", min: "1", max: "1", standardDeviation: "0" }],
    fieldTypes: [{ field: "金额", inferredType: "数值", appliedType: "数值", conversionFailureCount: 1 }],
    customAnalysis: { completed: true, metricField: "金额", groupField: "地区", rows: [] }
  };
  put(scope.context, "__legacy", legacy);
  const normalized = JSON.parse(scope.evaluate("JSON.stringify(normalizeReportSnapshot(__legacy))"));
  assert.equal(normalized.numericStats[0].invalidCount, 0);
  // An older snapshot has no sum.
  assert.equal(normalized.numericStats[0].sum, "—");
  assert.deepEqual(normalized.fieldTypes[0].conversionFailureSamples, []);
  assert.doesNotThrow(() => scope.evaluate("buildHtmlReport(__legacy)"));
});

test("an old report snapshot, with or without filters and a custom analysis, still renders and shows neither", () => {
  const scope = createScriptContext();
  put(scope.context, "__oldSnapshots", [{}, {
    filters: [{ type: "category", field: "地区", description: "地区：保留 2 / 共 3 个类别（华东、华南）" }],
    customAnalysis: { completed: true, metricField: "金额", groupField: "地区", rows: [] }
  }]);
  for (const index of [0, 1]) {
    const html = scope.evaluate(`buildHtmlReport(__oldSnapshots[${index}])`);
    assertInOrder(html, ["<h2>数据规模</h2>", "<h2>字段类型结果</h2>", "<h2>数据质量报告</h2>"]);
    assert.doesNotMatch(html, /筛选|筛除|自定义|保留 2/);
  }
});

test("CSV exports preserve fields, Chinese text, BOM and original rows", async () => {
  const { context, elements, evaluate } = createScriptContext();
  const rows = [
    { 姓名: "张三", 备注: "上海,重点客户" },
    { 姓名: "张三", 备注: "上海,重点客户" },
    { 姓名: "李四", 备注: "包含\"引号\"" }
  ];
  put(context, "__rows", rows);
  const originalSnapshot = JSON.stringify(rows);

  context.window.Papa = {
    unparse(input, options) {
      context.__unparseInput = input;
      context.__unparseOptions = options;
      const escapeCell = (value) => {
        const text = String(value ?? "");
        return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
      };
      return [
        input.fields.map(escapeCell).join(","),
        ...input.data.map((row) => row.map(escapeCell).join(","))
      ].join(options.newline);
    }
  };

  evaluate(`(() => {
    state.rows = __rows;
    state.fields = ["姓名", "备注"];
    state.profiles = state.fields.map((field) => buildColumnProfile(field, state.rows));
    state.duplicateRows = countDuplicateRows(state.rows, state.fields);
    state.sourceFileName = "中文销售.xlsx";
  })()`);

  const csvOf = (list) => evaluate(`buildCsvTableContent(state.fields, ${list}.map((row) => state.fields.map((field) => row[field])))`);
  const csv = csvOf("[state.rows[2]]");
  assert.equal(
    csv,
    '姓名,备注\r\n李四,"包含""引号"""'
  );
  assert.deepEqual(Array.from(context.__unparseInput.fields), ["姓名", "备注"]);
  assert.deepEqual(
    Array.from(context.__unparseInput.data, (row) => Array.from(row)),
    [["李四", '包含"引号"']]
  );
  assert.equal(context.__unparseOptions.newline, "\r\n");

  assert.equal(
    evaluate('buildCleanedFileName("csv", new Date(2026, 6, 18))'),
    "中文销售_整理好的表_20260718.csv"
  );

  const blob = evaluate('createUtf8BomBlob("姓名,城市\\r\\n张三,上海", "text/csv;charset=utf-8")');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual(Array.from(bytes.slice(0, 3)), [0xef, 0xbb, 0xbf]);

  evaluate("updateExportButtons()");
  assert.equal(elements.get("cleanedExportCount").textContent, "3 行 × 2 列");

  assert.equal(
    csvOf("[]"),
    "姓名,备注"
  );

  // Every row in order, the repeated row kept: a comma in a cell, quotes, rows joined by CRLF.
  assert.equal(
    csvOf("state.rows"),
    '姓名,备注\r\n张三,"上海,重点客户"\r\n张三,"上海,重点客户"\r\n李四,"包含""引号"""'
  );
  assert.deepEqual(
    Array.from(context.__unparseInput.data, (row) => Array.from(row)),
    [["张三", "上海,重点客户"], ["张三", "上海,重点客户"], ["李四", '包含"引号"']]
  );
  assert.equal(JSON.stringify(rows), originalSnapshot);
});

test("reports carry the header note and a later first-row import clears it", async () => {
  const scope = await importStage3Fixture("门店报表.xlsx");
  put(scope.context, "__headerNote", STORE_HEADER_NOTE);
  const { report, html } = reportOf(scope);
  assert.deepEqual(report.headerDetection, JSON.parse(scope.evaluate("JSON.stringify(state.headerDetection)")));
  assert.ok(html.includes(`<div><dt>表头位置</dt><dd>${scope.evaluate("escapeHtml(__headerNote)")}</dd></div>`));

  const orders = await importStage3Fixture("订单表.csv");
  assert.equal(orders.evaluate("state.headerDetection"), null);
  assert.doesNotMatch(orders.elements.get("statusPanel").textContent, /表头在第/);
  const after = reportOf(orders);
  assert.equal(after.report.headerDetection, null);
  assert.doesNotMatch(after.html, /表头位置/);

  // The same scope importing again also replaces the previous detection.
  const sameScope = await importStage3Fixture("门店报表.xlsx");
  put(sameScope.context, "__orderRows", [{ 城市: "上海" }]);
  sameScope.evaluate('commitTabularData(["城市"], __orderRows, "later.csv", beginImport())');
  assert.equal(sameScope.evaluate("state.headerDetection"), null);
});

test("legacy report snapshots without header detection still render", () => {
  const scope = createScriptContext();
  assert.equal(scope.evaluate("normalizeReportSnapshot({}).headerDetection"), null);
  assert.doesNotMatch(scope.evaluate("buildHtmlReport({})"), /表头位置/);
});

test("reports add an ID duplicate section after the outliers and count it in the summary", async () => {
  const roster = await importStage3Fixture("花名册.xlsx");
  const { report, html } = reportOf(roster);
  assert.deepEqual(report.quality.idDuplicates, idDuplicates(roster.evaluate));
  assert.ok(html.includes("；读取时有疑问：<strong>0</strong> 处；编号重复：<strong>3</strong> 个字段；日期写法混用：<strong>1</strong> 个字段。</p>"));
  const htmlSection = html.slice(html.indexOf("<h3>编号重复</h3>"), html.indexOf("数字列统计"));
  assertInOrder(html, ["<h3>偏大或偏小的值</h3>", "<h3>编号重复</h3>"]);
  assert.match(htmlSection, /<th>字段<\/th><th>重复值<\/th><th>出现次数<\/th><th>文件行号<\/th><th>说明<\/th>/);
  assert.ok(htmlSection.includes("<td>工号</td><td>E1012</td><td>3</td><td>13、14、25</td><td>其中 2 行内容完全相同</td>"));
  assertInOrder(html, ["<h3>编号重复</h3>", "<h2>数字列统计</h2>"]);

});

test("report ID duplicates show mostly repeated fields, overflow, clean fields and no ID fields", async () => {
  const behavior = await importCsvFile(behaviorCsv(), "sample-user-behavior.csv");
  const behaviorReport = reportOf(behavior);
  put(behavior.context, "__hintItem", idDuplicates(behavior.evaluate)[1]);
  const hint = behavior.evaluate("formatMostlyRepeatedIdHint(__hintItem)");
  assert.ok(behaviorReport.html.includes(`<td>用户ID</td><td>—</td><td>—</td><td>—</td><td>${behavior.evaluate("escapeHtml(formatMostlyRepeatedIdHint(__hintItem))")}</td>`));
  assert.ok(behaviorReport.html.includes("<td>事件ID</td><td>EV-00026</td><td>2</td><td>27、120</td><td>其中 2 行内容完全相同</td>"));
  assert.ok(behaviorReport.html.includes("；编号重复：<strong>1</strong> 个字段。"));

  const ids = [
    ...Array.from({ length: 15 }, () => "S000"),
    ...Array.from({ length: 11 }, (_, index) => [`S${index + 1}`, `S${index + 1}`]).flat(),
    ...Array.from({ length: 40 }, (_, index) => `S${index + 100}`)
  ];
  const long = reportOf(await importCsvFile(`学号\r\n${ids.join("\r\n")}\r\n`));
  assert.ok(long.html.includes("<p>「学号」共 12 个重复值，只列出前 10 个</p>"));

  const grades = reportOf(await importStage3Fixture("成绩表.csv"));
  const gradeSection = grades.html.slice(grades.html.indexOf("<h3>编号重复</h3>"), grades.html.indexOf("数字列统计"));
  assert.ok(gradeSection.includes("<p>编号列没有编号重复（已检查：学号、姓名）</p>"));
  assert.doesNotMatch(gradeSection, /<table>/);
  assert.ok(grades.html.includes("；编号重复：<strong>0</strong> 个字段。"));

  const none = createScriptContext();
  commitRows(none, ["城市"], [{ 城市: "上海" }, { 城市: "北京" }], "cities.csv");
  const noneReport = reportOf(none);
  assert.deepEqual(noneReport.report.quality.idDuplicates, []);
  assert.ok(noneReport.html.includes("<p>未识别到编号列。</p>"));
  assert.match(noneReport.html, /<h3>编号重复<\/h3>\s*<p>未识别到编号列。<\/p>/);
});

test("report ID duplicate values are escaped for HTML", () => {
  const scope = createScriptContext();
  const value = "<b>x</b>|y\nz";
  commitRows(scope, ["编号", "姓名"], [{ 编号: value, 姓名: "甲" }, { 编号: value, 姓名: "乙" }], "escape.csv");
  const { html } = reportOf(scope);
  assert.ok(html.includes("<td>编号</td><td>&lt;b&gt;x&lt;/b&gt;|y\nz</td><td>2</td><td>—</td><td></td>"));
  assert.doesNotMatch(html, /<b>x<\/b>/);
});

test("legacy report snapshots without ID duplicates leave the section out", () => {
  const scope = createScriptContext();
  assert.equal(scope.evaluate("normalizeReportSnapshot({}).quality.idDuplicates"), null);
  const legacy = { quality: { totalMissing: 1, duplicateRows: 0, parseWarningCount: 0, outliers: [{ field: "金额", outlierCount: 1, lowerBound: "1", upperBound: "9" }] } };
  put(scope.context, "__legacyQuality", legacy);
  const html = scope.evaluate("buildHtmlReport(__legacyQuality)");
  assert.doesNotMatch(html, /<h3>编号重复<\/h3>|；编号重复：/);
  assert.ok(html.includes("；读取时有疑问：<strong>0</strong> 处。</p>"));
  assert.ok(html.includes("<td>金额</td><td>1</td><td>1</td><td>9</td>"));
});

test("reports list the placeholders after the missing values and count their fields", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const before = reportOf(orders);
  assert.deepEqual(before.report.quality.placeholders.pending[2], { field: "金额", key: "N/A", tier: "common", rawValues: ["N/A"], count: 1, rowNumbers: [15] });
  assert.equal(before.report.quality.placeholders.pending.length, 5);
  assert.ok(before.html.includes("；编号重复：<strong>1</strong> 个字段；像是空值的写法：<strong>4</strong> 个字段。</p>"));
  const htmlSection = before.html.slice(before.html.indexOf("<h3>像是空值的写法</h3>"), before.html.indexOf("<h3>偏大或偏小的值</h3>"));
  assertInOrder(before.html, ["<h3>各字段空值情况</h3>", "<h3>像是空值的写法</h3>"]);
  assert.match(htmlSection, /<th>字段<\/th><th>写法<\/th><th>档位<\/th><th>出现次数<\/th><th>文件行号<\/th><\/tr>/);
  assert.ok(htmlSection.includes("<td>金额</td><td>「N/A」</td><td>常见</td><td>1</td><td>15</td></tr>"));
  assertInOrder(before.html, ["<h3>像是空值的写法</h3>", "<h3>偏大或偏小的值</h3>"]);

  orders.evaluate('__clearWriting("金额", "N/A"); __clearWriting("备注", "N/A")');
  orders.evaluate('changeFieldType("备注", "ignore")');
  const after = reportOf(orders);
  assert.ok(after.html.includes("；像是空值的写法：<strong>2</strong> 个字段。</p>"));
  // Cleared cells are blanks, and a column not checked lists none.
  assert.deepEqual(after.report.quality.placeholders, { pending: after.report.quality.placeholders.pending });
  assert.deepEqual(after.report.quality.placeholders.pending.map((entry) => entry.field), ["下单日期", "数量"]);
  assert.doesNotMatch(before.html + after.html, /按空值处理/);
});

test("report placeholder summaries appear only with candidates, and legacy snapshots leave the section out", async () => {
  for (const scope of [await importStage3Fixture("花名册.xlsx"), await importStage3Fixture("成绩表.csv"), await importCsvFile(behaviorCsv(), "sample-user-behavior.csv")]) {
    const { report, html } = reportOf(scope);
    assert.deepEqual(report.quality.placeholders, { pending: [] });
    assert.doesNotMatch(html, /像是空值的写法：/);
    assert.ok(html.includes("<p>没有发现像是空值的写法。</p>"));
  }
  const scope = createScriptContext();
  assert.equal(scope.evaluate("normalizeReportSnapshot({}).quality.placeholders"), null);
  assert.equal(scope.evaluate("normalizeReportSnapshot({ quality: { placeholders: {} } }).quality.placeholders"), null);
  put(scope.context, "__legacyPlaceholders", { quality: { totalMissing: 1, duplicateRows: 0, parseWarningCount: 0 } });
  assert.doesNotMatch(scope.evaluate("buildHtmlReport(__legacyPlaceholders)"), /<h3>像是空值的写法<\/h3>|；像是空值的写法：/);
});

test("report placeholder sections escape field names", () => {
  const scope = commitColumns({ "<b>备注</b>|x": ["N/A", "好", "-", "好"], "-前缀": ["—", "甲", "乙", "丙"] });
  const { html } = reportOf(scope);
  const section = html.slice(html.indexOf("<h3>像是空值的写法</h3>"), html.indexOf("<h3>偏大或偏小的值</h3>"));
  assert.ok(section.includes("<td>&lt;b&gt;备注&lt;/b&gt;|x</td><td>「N/A」</td>"));
  assert.ok(section.includes("<td>-前缀</td><td>「—」</td>"));
  assert.doesNotMatch(html, /<b>备注<\/b>/);
  assert.ok(section.includes(`<p>说明：${PLACEHOLDER_MAYBE_NOTE_TEXT}在会计格式里，「-」通常表示 0。</p>`));
});

test("CSV export still neutralizes -2200元 in a yuan column", () => {
  const scope = commitColumns({ 金额: ["-2200元", "1200元", "800元"] });
  scope.context.window.Papa = Papa;
  assert.equal(scope.evaluate('getFieldProfile("金额").typeKey'), "numeric");
  assert.equal(scope.evaluate("buildCsvTableContent(state.fields, state.rows.map((row) => [row.金额]))"), "金额\r\n'-2200元\r\n1200元\r\n800元");
});

test("reports carry number units, conversions and numeric-looking fields like the quality page", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const { report, html } = reportOf(orders);
  assert.deepEqual(report.fieldTypes.map((field) => field.numberUnit), ["", "", "", "", "", "", "元", ""]);
  assert.deepEqual(report.quality.numberConversions, [
    { field: "金额", unit: "元", unitCount: 2, unitSamples: ["2200元", "3500元"], magnitudeCount: 0, fullwidthCount: 0, conflictUnits: [] }
  ]);
  assert.deepEqual(report.quality.numericLooking, []);
  assert.deepEqual(report.dateColumns.map((item) => item.field), ["下单日期"]);
  assert.ok(html.includes("；像是空值的写法：<strong>4</strong> 个字段。</p>"));
  assert.doesNotMatch(html, /按单位读取：<strong>/);
  assert.doesNotMatch(html, /像是数字的文本列/);
  assert.ok(html.includes(`<h3>按单位读取的数字</h3>\n    <ul class="summary-list"><li>${orders.evaluate(`escapeHtml(${JSON.stringify(ORDER_AMOUNT_CONVERSION_TEXT)})`)}</li></ul>`));
  assert.ok(html.includes("<td>金额（元）</td><td>29</td><td>1</td>"));
  assert.ok(html.includes("<td>金额（元）</td><td>1</td><td>-4,275</td><td>9,925</td>"));

  const scope = commitColumns(UNIT_SECTION_COLUMNS);
  const constructed = reportOf(scope);
  assert.deepEqual(constructed.report.quality.numericLooking, [{ field: "楼层", valueCount: 6, numericCount: 4, ratio: 4 / 6, samples: ["B1", "B2"] }]);
  assert.ok(constructed.html.includes("；编号重复：<strong>0</strong> 个字段；像是数字的文本列：<strong>1</strong> 个字段。</p>"));
  assert.doesNotMatch(constructed.html, /按单位读取：<strong>/);
  assert.ok(constructed.html.includes(`<h3>按单位读取的数字</h3>\n    <ul class="summary-list"><li>${WEIGHT_CONFLICT_TEXT}</li><li>${SALES_CONVERSION_TEXT}</li></ul>`));
  assert.ok(constructed.html.includes(`<h3>像是数字的文本列</h3>\n    <ul class="summary-list"><li>${FLOOR_HINT_TEXT}</li></ul>`));
});

test("legacy report snapshots without number units or hints leave both sections and counts out", () => {
  const scope = createScriptContext();
  const normalized = JSON.parse(scope.evaluate('JSON.stringify(normalizeReportSnapshot({ fieldTypes: [{ field: "金额" }] }))'));
  assert.equal(normalized.fieldTypes[0].numberUnit, "");
  assert.equal(normalized.quality.numberConversions, null);
  assert.equal(normalized.quality.numericLooking, null);
  const legacy = {
    fieldTypes: [{ field: "金额" }],
    quality: { totalMissing: 0, duplicateRows: 0, parseWarningCount: 0, outliers: [{ field: "金额", outlierCount: 1, lowerBound: "1", upperBound: "9" }] },
    numericStats: [{ field: "金额", count: 3, invalidCount: 0, mean: "2", median: "2", min: "1", max: "3", standardDeviation: "1" }]
  };
  put(scope.context, "__legacyNumbers", legacy);
  const html = scope.evaluate("buildHtmlReport(__legacyNumbers)");
  assert.doesNotMatch(html, /按单位读取|像是数字的文本列/);
  assert.ok(html.includes("<td>金额</td><td>3</td>"));
  // Present but empty lists: no section and no count either.
  put(scope.context, "__emptyNumbers", { ...legacy, quality: { ...legacy.quality, numberConversions: [], numericLooking: [] } });
  assert.doesNotMatch(scope.evaluate("buildHtmlReport(__emptyNumbers)"), /按单位读取|像是数字的文本列/);
});

test("number sections and unit labels escape field names in HTML", () => {
  const field = "<b>重\n量</b>|x";
  const scope = commitColumns({ [field]: ["5kg", "6kg", "7kg", "8kg", "9kg"], "-楼层": ["1", "2", "3", "B1", "B2"] });
  const { html } = reportOf(scope);
  assert.ok(html.includes("<td>&lt;b&gt;重\n量&lt;/b&gt;|x（kg）</td><td>5</td>"));
  assert.ok(html.includes(`<li>${scope.evaluate(`escapeHtml(${JSON.stringify(`「${field}」：按"kg"读取了 5 个值（5kg、6kg、7kg）`)})`)}</li>`));
  assert.ok(scope.elements.get("numberConversionDetails").innerHTML.includes("「&lt;b&gt;重\n量&lt;/b&gt;|x」"));
  assert.ok(scope.elements.get("numericLookingDetails").innerHTML.includes("「-楼层」"));
});

const EXPORT_CSV = "编号,金额,备注,说明,文件行号,=x\r\nR1,100,=1+1,s1,f1,a\r\nR2,,=cmd,s2,f2,b\r\nR3,-2200元,,s3,f3,c\r\nR4,-42,,s4,f4,d\r\n";

test("exporting a problem category writes its rows with file rows, notes and every field", async () => {
  const scope = await importCsvFile(EXPORT_CSV, "导出.csv");
  const downloads = captureDownloads(scope);
  scope.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  scope.evaluate("exportProblemRows()");
  scope.evaluate('openProblemView({ kind: "missing", field: "金额" })');
  scope.evaluate("exportProblemRows()");
  const [remarks, amounts] = await downloads();
  const day = scope.evaluate("formatReportFileDate(new Date())");
  assert.deepEqual(remarks.bom, [0xef, 0xbb, 0xbf]);
  assert.equal(remarks.type, "text/csv;charset=utf-8");
  assert.equal(remarks.fileName, `导出_问题行_空值_备注_${day}.csv`);
  // Extra columns that clash with field names get （2）; formulas, headers included, are
  // neutralized, and -2200元 keeps its apostrophe while -42 stays a number.
  assert.equal(remarks.text, [
    "文件行号（2）,说明（2）,编号,金额,备注,说明,文件行号,'=x",
    "4,空值,R3,'-2200元,,s3,f3,c",
    "5,空值,R4,-42,,s4,f4,d"
  ].join("\r\n"));
  assert.equal(amounts.text.split("\r\n")[1], "3,空值,R2,,'=cmd,s2,f2,b");
  assert.equal(scope.elements.get("problemRowsExportStatus").textContent, `已导出 1 条：导出_问题行_空值_金额_${day}.csv`);
  assert.match(scope.elements.get("problemRowsExportStatus").className, /success/);
});

test("problem-row exports cover the whole category, not the current page", async () => {
  const csv = `编号,备注\r\n${Array.from({ length: 120 }, (_, index) => `R${index + 1},${index % 2 ? "" : `说明${index}`}`).join("\r\n")}\r\n`;
  const scope = await importCsvFile(csv, "notes.csv");
  const downloads = captureDownloads(scope);
  scope.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  scope.evaluate('goToProblemRowsPage("last")');
  scope.evaluate("exportProblemRows()");
  const [download] = await downloads();
  const lines = download.text.split("\r\n");
  assert.equal(lines.length, 61);
  assert.equal(lines[1], "3,空值,R2,");
  assert.equal(lines[60], "121,空值,R120,");
  assert.equal(scope.elements.get("problemRowsExportStatus").textContent.startsWith("已导出 60 条："), true);
});

test("parse warnings without an imported row export with empty fields", async () => {
  const scope = await importCsvFile("a,b\n1,2\n\n \n3\n4,5\n", "warnings.csv");
  const downloads = captureDownloads(scope);
  scope.evaluate('openProblemView({ kind: "parseWarnings" })');
  scope.evaluate("exportProblemRows()");
  const [download] = await downloads();
  assert.deepEqual(download.text.split("\r\n"), [
    "文件行号,说明,a,b",
    "4,第 4 行只有 1 列（表头有 2 列），缺少的单元格当作空的。（这一行没有可分析的数据，未导入）,,",
    "5,第 5 行只有 1 列（表头有 2 列），缺少的单元格当作空的。,3,"
  ]);
  assert.equal(download.fileName, `warnings_问题行_读取有疑问_${scope.evaluate("formatReportFileDate(new Date())")}.csv`);
});

test("problem-row export names keep the date after sanitizing and shortening the rest", () => {
  const { evaluate } = createScriptContext();
  evaluate('state.sourceFileName = "订单表.csv"');
  const name = (category) => evaluate(`buildProblemRowsFileName(${JSON.stringify(category)}, new Date(2026, 9, 29))`);
  assert.equal(name({ kind: "placeholder", field: "金额", key: "N/A" }), "订单表_问题行_像是空值的写法_金额_N-A_20261029.csv");
  assert.equal(name({ kind: "duplicateRows" }), "订单表_问题行_整行重复_20261029.csv");
  assert.equal(name({ kind: "idDuplicate", field: "订单号" }), "订单表_问题行_编号重复_订单号_20261029.csv");
  assert.equal(name({ kind: "conversion", field: "a:b" }), "订单表_问题行_认不出_a-b_20261029.csv");
  const long = name({ kind: "outlier", field: "长".repeat(100) });
  assert.ok(long.endsWith("_20261029.csv"), long);
  assert.equal(long, `${`订单表_问题行_偏大或偏小_${"长".repeat(100)}`.slice(0, 80)}_20261029.csv`);
});

test("problem-row export headers number the extra columns past every clashing field name", () => {
  const { evaluate } = createScriptContext();
  const headers = (fields) => JSON.parse(evaluate(`JSON.stringify(buildProblemRowsCsvHeaders(${JSON.stringify(fields)}))`));
  assert.deepEqual(headers(["a", "b"]), ["文件行号", "说明", "a", "b"]);
  assert.deepEqual(headers(["文件行号", "文件行号（2）", "说明"]), ["文件行号（3）", "说明（2）", "文件行号", "文件行号（2）", "说明"]);
});

test("guard: the shared CSV builder writes exactly what Papa.unparse writes", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const expected = (scope, rows) => scope.evaluate(`window.Papa.unparse({ fields: state.fields.map(sanitizeCsvExportValue), data: ${rows}.map((row) => state.fields.map((field) => (Object.prototype.hasOwnProperty.call(row, field) && row[field] !== null && row[field] !== undefined ? sanitizeCsvExportValue(row[field]) : ""))) }, { header: true, newline: "\\r\\n", skipEmptyLines: false })`);
  const written = (scope, rows) => scope.evaluate(`buildCsvTableContent(state.fields, ${rows}.map((row) => state.fields.map((field) => row[field])))`);
  assert.equal(written(orders, "state.rows"), expected(orders, "state.rows"));
  // With rows left out, the 40 counted rows, still byte for byte the old way.
  const sample = await sampleWithRowsOut();
  assert.equal(sample.evaluate("getIncludedRows().length"), 40);
  assert.equal(written(sample, "getIncludedRows()"), expected(sample, "getIncludedRows()"));
});

test("the export button needs an open category and its status clears with the viewer", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const downloads = captureDownloads(orders);
  orders.evaluate("exportProblemRows()");
  assert.equal(orders.elements.get("problemRowsExportStatus").textContent, "请先打开一类问题行。");
  assert.deepEqual(await downloads(), []);
  orders.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  orders.evaluate("exportProblemRows()");
  assert.match(orders.elements.get("problemRowsExportStatus").textContent, /^已导出 26 条：/);
  orders.evaluate('openProblemView({ kind: "conversion", field: "金额" })');
  assert.equal(orders.elements.get("problemRowsExportStatus").textContent, "");
  orders.evaluate("exportProblemRows(); closeProblemView()");
  assert.equal(orders.elements.get("problemRowsExportStatus").textContent, "");

  const html = indexHtmlSource();
  const section = html.slice(html.indexOf('id="problemRowsSection"'), html.indexOf('id="numberConversionSection"'));
  assert.match(section, /<button id="problemRowsExport" class="secondary-button" type="button">导出这一类<\/button>/);
  assert.match(section, /<p id="problemRowsExportStatus" class="inline-status" aria-live="polite"><\/p>/);
  const { evaluate } = createScriptContext();
  assert.equal(evaluate('["problemRowsExport", "problemRowsExportStatus"].every((id) => Object.keys(dom).includes(id))'), true);
  assert.ok(fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8").includes('dom.problemRowsExport.addEventListener("click", exportProblemRows);'));
});

test("v2.8.0 report: sections and summary counts only when there is something, old snapshots without them", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  const { report, html } = reportOf(store);
  assert.equal(report.quality.suspectedTotals.length, 1);
  assert.ok(html.includes("；疑似合计 / 小计行：<strong>1</strong> 行。"));
  assert.ok(html.includes("<h3>疑似合计 / 小计行</h3>"));
  assert.ok(html.includes("<li>第 33 行「合计」：销售额、成本等于第 5–32 行之和（28 行）。</li>"));
  assertInOrder(html, ["<h3>疑似合计 / 小计行</h3>", "<h3>各字段空值情况</h3>"]);
  assert.doesNotMatch(html, /公式错误/);

  const errors = await importStage3Fixture("公式错误.xlsx");
  const errorReport = reportOf(errors);
  assert.ok(errorReport.html.includes("；公式错误：<strong>7</strong> 个单元格。"));
  assert.ok(errorReport.html.includes("<h3>公式错误单元格</h3>"));
  assert.ok(errorReport.html.includes("<li>「利润率」：3 个（#DIV/0! 2 个、#REF! 1 个），第 3、5、9 行。</li>"));
  assert.doesNotMatch(errorReport.html, /疑似合计/);
  errors.evaluate('changeFieldType("利润率", "ignore")');
  assert.match(reportOf(errors).html, /「利润率」（这一列不检查）：3 个/);

  const clean = reportOf(await importStage3Fixture("订单表.csv"));
  assert.deepEqual([clean.report.quality.suspectedTotals, clean.report.quality.formulaErrors], [[], []]);
  assert.doesNotMatch(clean.html, /疑似合计|公式错误/);

  delete report.quality.suspectedTotals;
  delete report.quality.formulaErrors;
  put(store.context, "__old", report);
  assert.equal(store.evaluate("JSON.stringify([normalizeReportSnapshot(__old).quality.suspectedTotals, normalizeReportSnapshot(__old).quality.formulaErrors])"), "[null,null]");
  assert.doesNotMatch(store.evaluate("buildHtmlReport(__old)"), /疑似合计|公式错误/);
});

test("v2.8.0 report: the note matches the page, at most 20 totals, the counts and overflow say how many there are", async () => {
  const pageHtml = indexHtmlSource();
  const exact = await importCsvFile(subtotalsCsv(20));
  const note = exact.evaluate("SUSPECTED_TOTAL_NOTE[0]");
  assert.equal(note, "这些行目前仍按普通数据参与统计，其中的数字会被重复计入求和、平均值和偏大或偏小的值的判断。");
  assert.ok(pageHtml.includes(`<p class="section-note">${note}</p>`));
  const atLimit = reportOf(exact);
  assert.equal(atLimit.report.quality.suspectedTotals.length, 20);
  assert.ok(atLimit.html.includes(`<p>${note}</p>`));
  assert.doesNotMatch(atLimit.html, /只列出/);

  const over = reportOf(await importCsvFile(subtotalsCsv(21)));
  assert.equal(over.report.quality.suspectedTotals.length, 21);
  assert.ok(over.html.includes("；疑似合计 / 小计行：<strong>21</strong> 行"));
  for (const output of [over.html]) {
    assert.ok(output.includes("第 41 行「A19小计」"));
    assert.ok(!output.includes("第 43 行「A20小计」"));
    assert.ok(output.includes("共 21 行，只列出前 20 行。"));
    assert.doesNotMatch(output, /全部行请点/);
  }
  assert.equal([...over.html.matchAll(/<li>第 \d+ 行「A\d+小计」/g)].length, 20);
});

test("v2.8.0 report: the snapshot shares nothing with state", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  assert.ok(reportOf(store).html.includes("<li>第 33 行「合计」：销售额、成本等于第 5–32 行之和（28 行）。</li>"));
  store.evaluate('__snapshot = buildReportData(new Date("2026-10-25T00:00:00.000Z"))');
  assert.equal(store.evaluate("__snapshot.quality.suspectedTotals[0] === state.suspectedTotals[0]"), false);
  assert.equal(store.evaluate("__snapshot.quality.suspectedTotals[0].matches === state.suspectedTotals[0].matches"), false);
  assert.equal(store.evaluate("__snapshot.quality.suspectedTotals[0].matches[0] === state.suspectedTotals[0].matches[0]"), false);
  assert.equal(store.evaluate("__snapshot.quality.suspectedTotals[0].matches[0].fields === state.suspectedTotals[0].matches[0].fields"), false);
  const errors = await importStage3Fixture("公式错误.xlsx");
  errors.evaluate('__snapshot = buildReportData(new Date("2026-10-25T00:00:00.000Z"))');
  assert.equal(errors.evaluate("__snapshot.quality.formulaErrors[0] === state.formulaErrors[0]"), false);
  assert.equal(errors.evaluate("__snapshot.quality.formulaErrors[0].byError === state.formulaErrors[0].byError"), false);
  assert.equal(errors.evaluate("__snapshot.quality.formulaErrors[0].lines === state.formulaErrors[0].lines"), false);
});

test("v2.8.0 report: labels and fields are escaped for each output", async () => {
  const scope = await importCsvFile('名,<i>额|x</i>\r\nA,10\r\n"<b>y|\n小计",10\r\n');
  const { html } = reportOf(scope);
  assert.ok(html.includes("<li>第 3 行「&lt;b&gt;y|\n小计」：&lt;i&gt;额|x&lt;/i&gt;等于第 2 行（只有 1 行）。</li>"));
  assert.ok(!html.includes("<b>y"));
  const errors = reportOf(await importWorkbookFile(buildErrorWorkbook([["名", "<i>额"], ["A", 1], ["B", { e: 7 }], ["C", 2]])));
  assert.ok(errors.html.includes("<li>「&lt;i&gt;额」：1 个（#DIV/0! 1 个），第 3 行。</li>"));
});

test("v2.8.0 report: the formula error note matches the page and comes before the list, only with errors", async () => {
  const pageHtml = indexHtmlSource();
  const errors = await importStage3Fixture("公式错误.xlsx");
  const note = errors.evaluate("FORMULA_ERROR_NOTE[0]");
  assert.equal(note, "这些单元格的公式算出了错误，当作空的（已计入空值）。整行都是错误值的行不会导入，也不在这里列出。");
  assert.ok(pageHtml.includes(`<p class="section-note">${note}</p>`));
  const { html } = reportOf(errors);
  assert.ok(html.includes(`<h3>公式错误单元格</h3>\n    <p>${note}</p>\n    <ul class="summary-list"><li>「数量」`));
  const totalsOnly = reportOf(await importStage3Fixture("门店报表.xlsx"));
  assert.ok(!totalsOnly.html.includes(note));
  const clean = reportOf(await importStage3Fixture("订单表.csv"));
  assert.ok(!clean.html.includes(note));
});

test("v2.9.0 reports: the notes are the page's sentences", () => {
  const html = indexHtmlSource();
  const { evaluate } = createScriptContext();
  for (const name of ["DATE_STYLE_NOTE", "CONSTANT_FIELD_NOTE", "LOOK_ALIKE_NOTE"]) assert.ok(html.includes(`<p class="section-note">${evaluate(`${name}[0]`)}</p>`), name);
  assert.match(evaluate("LOOK_ALIKE_NOTE[0]"), /只有不可见字符：格子看起来是空的/);
});

test("v2.9.0 reports: three sections with content, two summary counts, constant columns not counted", async () => {
  const roster = reportOf(await importStage3Fixture("花名册.xlsx"));
  assert.ok(roster.html.includes("<h3>日期写法混用</h3>\n    <p>这些写法本工具都能读成同一个日期，但在 Excel 里文本日期不能按日期排序、筛选，导入别的系统时可能读错。</p>"));
  assert.ok(roster.html.includes("<li>「入职日期」：主写法是 Excel 日期单元格 24 个（如 2016-04-01）；另有 6 行是别的写法：文本 年/月/日 2 个（如 2021/3/5）、文本 中文年月日 2 个（如 2021年3月5日）、文本 年.月.日 2 个（如 2021.03.05）。</li>"));
  assert.ok(!roster.html.includes("整列只有一个值"));

  const errorsScope = await importStage3Fixture("公式错误.xlsx");
  const errors = reportOf(errorsScope);
  assert.ok(errors.html.includes("<li>「备注」：只有一种取值「正常」（6 行），另有 3 行是空值。</li>"));
  // The note right under the heading, then the list.
  assert.match(errors.html, new RegExp(`<h3>整列只有一个值<\\/h3>\\s*<p>${regExpText(errorsScope.evaluate("CONSTANT_FIELD_NOTE[0]"))}<\\/p>\\s*<ul[^>]*>\\s*<li>「备注」`));
  assert.ok(!errors.html.includes("整列只有一个值：<strong>"));

  const writing = reportOf(await importStage3Fixture("写法不一致.csv"));
  assert.ok(writing.html.includes("；日期写法混用：<strong>1</strong> 个字段；同一个值，写法不一样：<strong>3</strong> 个字段。</p>"));
  // The section shows whitespace and invisible characters by name; Top 10 and the sample values
  // still print cells as they are.
  const section = writing.html.slice(writing.html.indexOf("<h3>同一个值，写法不一样</h3>"), writing.html.indexOf("<h3>像是空值的写法</h3>"));
  assert.ok(section.includes("「华东[零宽字符]」1 个"));
  assert.ok(section.includes("（如「SKU-002␣」）"));
  assert.ok(!section.includes("\u200B"));
  // Order: after the numeric-looking section's place, before the placeholders, in both outputs.
  const order = (text, titles) => titles.map((title) => text.indexOf(title));
  const htmlOrder = order(writing.html, ["<h3>各字段空值情况</h3>", "<h3>日期写法混用</h3>", "<h3>整列只有一个值</h3>", "<h3>同一个值，写法不一样</h3>", "<h3>像是空值的写法</h3>"]);
  assert.ok(htmlOrder.every((position, index) => position >= 0 && (index === 0 || position > htmlOrder[index - 1])), htmlOrder.join());

  const clean = reportOf(await importStage3Fixture("订单表.csv"));
  assert.deepEqual([clean.report.quality.dateStyles, clean.report.quality.constantFields, clean.report.quality.lookAlikes], [[], [], []]);
  for (const title of ["日期写法混用", "整列只有一个值", "同一个值，写法不一样"]) assert.ok(!clean.html.includes(title), title);
});

test("v2.9.0 reports: cells of nothing but invisible characters, escaped field names and values", async () => {
  const field = "<b>备注|*</b>";
  const scope = await importCsvFile(`"${field}",序\r\n\u200B,1\r\n<i>x</i>,2\r\n<I>X</I>,3\r\n`, "r.csv");
  const { report, html } = reportOf(scope);
  assert.equal(report.quality.lookAlikes[0].invisibleOnlyCount, 1);
  assert.ok(html.includes("只有不可见字符 1 格"));
  assert.ok(html.includes("「&lt;b&gt;备注|*&lt;/b&gt;」共 3 行"));
  assert.ok(html.includes("「&lt;i&gt;x&lt;/i&gt;」1 个"));
  assert.ok(html.includes("<h3>同一个值，写法不一样</h3>"));
  assert.doesNotMatch(html.slice(html.indexOf("<h3>同一个值，写法不一样</h3>")), /<i>x|<b>备注/);
});

test("v2.9.0 reports: old snapshots leave the sections out, and the snapshot shares nothing with state", async () => {
  const store = await importStage3Fixture("写法不一致.csv");
  const old = reportOf(store).report;
  delete old.quality.dateStyles;
  delete old.quality.constantFields;
  delete old.quality.lookAlikes;
  put(store.context, "__old", old);
  // null itself: JSON.stringify would write undefined in an array as null too.
  assert.equal(store.evaluate("(() => { const quality = normalizeReportSnapshot(__old).quality; return quality.dateStyles === null && quality.constantFields === null && quality.lookAlikes === null; })()"), true);
  const oldOutput = store.evaluate("buildHtmlReport(__old)");
  for (const title of ["日期写法混用", "整列只有一个值", "同一个值，写法不一样"]) assert.ok(!oldOutput.includes(title), title);
  store.evaluate('__snapshot = buildReportData(new Date("2026-10-25T00:00:00.000Z"))');
  const shared = JSON.parse(store.evaluate(`JSON.stringify([
    __snapshot.quality.dateStyles[0] === state.dateStyles[0],
    __snapshot.quality.dateStyles[0].styles === state.dateStyles[0].styles,
    __snapshot.quality.dateStyles[0].styles[0] === state.dateStyles[0].styles[0],
    __snapshot.quality.constantFields[0] === state.constantFields[0],
    __snapshot.quality.lookAlikes[0] === state.lookAlikes[0],
    __snapshot.quality.lookAlikes[0].groups === state.lookAlikes[0].groups,
    __snapshot.quality.lookAlikes[0].groups[0] === state.lookAlikes[0].groups[0],
    __snapshot.quality.lookAlikes[0].groups[0].reasons === state.lookAlikes[0].groups[0].reasons,
    __snapshot.quality.lookAlikes[0].groups[0].variants === state.lookAlikes[0].groups[0].variants,
    __snapshot.quality.lookAlikes[0].groups[0].variants[0] === state.lookAlikes[0].groups[0].variants[0]
  ])`));
  assert.deepEqual(shared, shared.map(() => false));
});

test("v3.1.0 export: the deduplicated export stays gone, and so does the export of the filtered rows", async () => {
  assert.doesNotMatch(indexHtmlSource(), /筛选后的行|dataExportFiltered|filter-export/);
  for (const source of [...APP_PAGE_FILES, "report.js", "script.js"]) assert.doesNotMatch(repoFile(source), /deduplicated|Deduplicated|exportProcessedCsv|getProcessedExportRows/, source);
});

test("v3.1.0 export: the page never says 去重后 or 导出筛选后 CSV again", async () => {
  const words = ["去重后", "导出筛选后 CSV", "筛选后数据", "_filtered"];
  const html = indexHtmlSource().replace(/<!--[\s\S]*?-->/g, "");
  for (const word of words) assert.ok(!html.includes(word), word);
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate('__keepTotals(); exportCleanedTable("csv")');
  for (const [id, element] of orders.elements) {
    for (const word of words) {
      assert.ok(!String(element.textContent).includes(word) && !String(element.innerHTML).includes(word), `${id}: ${word}`);
    }
  }
});

// Long original names. The original name (and the user's column and writing) is cut, the labels never:
// cut at 80 characters as a whole, two files would get the same name and _前N条 would go missing.
// A name that fits in 80 is what one sanitize over the whole gives.
const LONG_NAME_EN71 = "Quarterly Regional Sales Orders Export for the North America Team v2 Q3";
const LONG_NAME_ZH = (count) => "华东区上半年销售订单明细表".repeat(8).slice(0, count);
const FILE_NAME_DATE = new Date(2026, 10, 21);
// The file names as cd4d2a0 builds them: one sanitize over the whole, cut at 80.
const oldSanitizeFileName = (value) => String(value || "data-report")
  .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-")
  .replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
  .replace(/\s+/g, " ")
  .trim();
const oldCutFileName = (value) => oldSanitizeFileName(value).slice(0, 80) || "data-report";
const PROBLEM_KIND_WORDS = { missing: "空值", conversion: "认不出", outlier: "偏大或偏小", duplicateRows: "整行重复", idDuplicate: "编号重复", placeholder: "像是空值的写法",
  parseWarnings: "读取有疑问", suspectedTotal: "疑似合计", formulaError: "公式错误", dateStyle: "日期写法", lookAlike: "写法不一样" };

async function longNameExports(stem) {
  const scope = await importCsvFile(readExampleCsv("sample-orders.csv"), `${stem}.csv`);
  put(scope.context, "__fileNameDate", FILE_NAME_DATE);
  const categories = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));
  const problemRows = categories.map((category) => {
    put(scope.context, "__fileNameCategory", category);
    const joined = [stem, "问题行", PROBLEM_KIND_WORDS[category.kind], category.field, category.key].filter((part) => part !== undefined && part !== null && part !== "").join("_");
    return { category, name: scope.evaluate("buildProblemRowsFileName(__fileNameCategory, __fileNameDate)"), joined };
  });
  return {
    scope,
    problemRows,
    data: { name: scope.evaluate(`${OLD_STANDARDIZED_NAME}("data", __fileNameDate)`), joined: `${stem}_写法统一` },
    changes: { name: scope.evaluate(`${OLD_STANDARDIZED_NAME}("changes", __fileNameDate)`), joined: `${stem}_写法统一改动清单` },
    changesCut: { name: scope.evaluate(`${OLD_STANDARDIZED_NAME}("changes", __fileNameDate, 1048575)`), joined: `${stem}_写法统一改动清单_前1048575条` },
    cleaned: { name: scope.evaluate('buildCleanedFileName("csv", __fileNameDate)'), joined: `${stem}_整理好的表` },
    cleanedChanges: { name: scope.evaluate('buildCleanedFileName("changes", __fileNameDate)'), joined: `${stem}_改动清单` },
    report: scope.evaluate("buildReportFileName(\"html\", __fileNameDate)")
  };
}
const beforeDate = (name) => name.replace(/_20261121\.csv$/, "");

test("v3.2.0 long file names: the labels stay, so no two exports of one file get the same name", async () => {
  for (const stem of [LONG_NAME_EN71, LONG_NAME_ZH(76)]) {
    const files = await longNameExports(stem);
    assert.ok(files.data.name.endsWith("_写法统一_20261121.csv"), files.data.name);
    assert.ok(files.changes.name.endsWith("_写法统一改动清单_20261121.csv"), files.changes.name);
    assert.ok(files.changesCut.name.endsWith("_写法统一改动清单_前1048575条_20261121.csv"), files.changesCut.name);
    assert.ok(files.cleaned.name.endsWith("_整理好的表_20261121.csv"), files.cleaned.name);
    assert.ok(files.cleanedChanges.name.endsWith("_改动清单_20261121.csv"), files.cleanedChanges.name);
    const names = [files.data.name, files.changes.name, files.changesCut.name, files.cleaned.name, files.cleanedChanges.name, ...files.problemRows.map((item) => item.name)];
    assert.equal(new Set(names).size, names.length, names.join("\n"));
    for (const { category, name } of files.problemRows) {
      assert.ok(name.includes(`_问题行_${PROBLEM_KIND_WORDS[category.kind]}`), name);
      // The column (and the writing) is still there, maybe cut, after the category word.
      if (category.field) assert.ok(beforeDate(name).split(`_问题行_${PROBLEM_KIND_WORDS[category.kind]}_`)[1].length > 0, name);
    }
    for (const name of names) {
      assert.ok(beforeDate(name).length <= 80, `${beforeDate(name).length} ${name}`);
      assert.ok(name.startsWith(stem.slice(0, 10)), name);
    }
  }
  // The rule itself: the parts that may be cut share what the labels leave, longest first (the
  // first one on a tie); a label is never cut, even past 80; a cut part loses a space it ends with.
  const { evaluate } = createScriptContext();
  const labeled = (parts) => evaluate(`buildLabeledFileName(${JSON.stringify(parts)})`);
  assert.equal(labeled([{ text: "S".repeat(90), cut: true }, { text: "L".repeat(40), cut: false }, { text: "F".repeat(40), cut: true }]),
    `${"S".repeat(19)}_${"L".repeat(40)}_${"F".repeat(19)}`);
  assert.equal(labeled([{ text: "S".repeat(10), cut: true }, { text: "L".repeat(90), cut: false }]), `S_${"L".repeat(90)}`);
  assert.equal(labeled([{ text: `${"a".repeat(74)} b`, cut: true }, { text: "写法统一", cut: false }]), `${"a".repeat(74)}_写法统一`);
  assert.equal(labeled([{ text: "表".repeat(81), cut: true }]), "表".repeat(80));
  // One character over: the original name loses its last character, the column none.
  const over = await longNameExports("B".repeat(69));
  const missing = over.problemRows.find((item) => item.category.kind === "missing" && item.category.field === "下单日期");
  assert.equal(missing.joined.length, 81);
  assert.equal(missing.name, `${"B".repeat(68)}_问题行_空值_下单日期_20261121.csv`);
});

test("v3.2.0 long file names: every name that fitted in 80 characters is byte for byte as before", async () => {
  let same = 0;
  let cut = 0;
  for (const stem of [LONG_NAME_EN71, LONG_NAME_ZH(40), LONG_NAME_ZH(76), "B".repeat(68), "B".repeat(69), "短名", `  ${"甲".repeat(70)} 乙  `, `a:b?${"x".repeat(60)} \u202Ec`]) {
    const files = await longNameExports(stem);
    for (const { name, joined } of [files.data, files.changes, files.changesCut, files.cleaned, files.cleanedChanges, ...files.problemRows]) {
      if (oldSanitizeFileName(joined).length > 80) { cut += 1; continue; }
      assert.equal(name, `${oldCutFileName(joined)}_20261121.csv`, joined);
      same += 1;
    }
    // The report's name keeps its label by the rule above (体检报告 is as long as 写法统一).
    assert.equal(files.report, files.data.name.replace("_写法统一_20261121.csv", "_体检报告_20261121.html"));
  }
  // The boundary: 68 + "_问题行_空值_下单日期" is exactly 80 and stays as it was.
  const exact = (await longNameExports("B".repeat(68))).problemRows.find((item) => item.category.kind === "missing" && item.category.field === "下单日期");
  assert.equal(exact.joined.length, 80);
  assert.equal(exact.name, `${exact.joined}_20261121.csv`);
  assert.ok(same > 50 && cut > 10, `${same} same, ${cut} cut`);
});

// An original name that ends in a space, the whole name exactly 80 (or 79) characters: it fits, so
// it is cd4d2a0's name byte for byte, space before "_" included. With "< 80" instead of "<= 80" the
// 80-character names would go the cutting way and lose that space.
test("v3.2.0 long file names: 80 and 79 characters with a space before a label are as before", () => {
  const scope = createScriptContext();
  put(scope.context, "__fileNameDate", FILE_NAME_DATE);
  const nameOf = (stem, expression) => {
    scope.evaluate(`state.sourceFileName = ${JSON.stringify(`${stem}.csv`)}`);
    return scope.evaluate(expression);
  };
  let checked = 0;
  for (const total of [80, 79]) {
    // 问题行 · 空值 · <column>: "订单 " + "_问题行_空值_" + the column.
    const stem = "订单 ";
    const field = "列".repeat(total - stem.length - "_问题行_空值_".length);
    put(scope.context, "__spaceCategory", { kind: "missing", field });
    const problemJoined = `${stem}_问题行_空值_${field}`;
    assert.equal(problemJoined.length, total);
    assert.equal(nameOf(stem, "buildProblemRowsFileName(__spaceCategory, __fileNameDate)"), `${oldCutFileName(problemJoined)}_20261121.csv`);
    assert.ok(nameOf(stem, "buildProblemRowsFileName(__spaceCategory, __fileNameDate)").startsWith("订单 _问题行_"));
    // The labels of OLD_STANDARDIZED_NAME, 整理好的表, 改动清单: an original name of the right length ending in a space.
    for (const [label, expression] of [["写法统一", `${OLD_STANDARDIZED_NAME}("data", __fileNameDate)`], ["写法统一改动清单", `${OLD_STANDARDIZED_NAME}("changes", __fileNameDate)`], ["写法统一改动清单_前1048575条", `${OLD_STANDARDIZED_NAME}("changes", __fileNameDate, 1048575)`], ["整理好的表", 'buildCleanedFileName("csv", __fileNameDate)'], ["改动清单", 'buildCleanedFileName("changes", __fileNameDate)']]) {
      const spaced = `订单${"a".repeat(total - 4 - label.length)} `;
      const joined = `${spaced}_${label}`;
      assert.equal(joined.length, total, label);
      const name = nameOf(spaced, expression);
      assert.equal(name, `${oldCutFileName(joined)}_20261121.csv`, label);
      assert.ok(name.includes(` _${label}_20261121`), name);
      checked += 1;
    }
    checked += 1;
  }
  assert.equal(checked, 12);
});

// ---- Export names carry the worksheet (R2b) ----

const V321_NAME_TIME = "new Date(2026, 10, 23, 14, 30, 5)";
// The five exports (the changes list also with its first-N cut, the problem rows with and without
// a column and a writing): [report, cleaned table, standardized, changes, changes cut, problem rows, duplicate rows].
// The three standardized names are made by the one naming rule here (OLD_STANDARDIZED_NAME).
const V321_EXPORT_NAMES = `[
  buildReportFileName("html", ${V321_NAME_TIME}),
  buildCleanedFileName("csv", ${V321_NAME_TIME}),
  ${OLD_STANDARDIZED_NAME}("data", ${V321_NAME_TIME}),
  ${OLD_STANDARDIZED_NAME}("changes", ${V321_NAME_TIME}),
  ${OLD_STANDARDIZED_NAME}("changes", ${V321_NAME_TIME}, 1048575),
  buildProblemRowsFileName({ kind: "placeholder", field: "金额", key: "N/A" }, ${V321_NAME_TIME}),
  buildProblemRowsFileName({ kind: "duplicateRows" }, ${V321_NAME_TIME})
]`;

// The export names of one source in one language. sheetNames: the worksheets of a kept file (more
// than one), or null for a CSV and a single-sheet file (nothing is kept).
function v321ExportNames(scope, fileName, sheetName, sheetNames, language) {
  put(scope.context, "__nameSource", { fileName, sheetName, sheetNames });
  return JSON.parse(scope.evaluate(`(() => {
    state.sourceFileName = __nameSource.fileName;
    state.sourceSheetName = __nameSource.sheetName;
    state.keptExcel = __nameSource.sheetNames ? { bytes: new ArrayBuffer(0), fileName: __nameSource.fileName, sheetNames: __nameSource.sheetNames } : null;
    currentLanguage = ${JSON.stringify(language)};
    const names = ${V321_EXPORT_NAMES};
    currentLanguage = "zh";
    return JSON.stringify(names);
  })()`));
}

test("v3.2.1 commit 7 (T8): with more than one worksheet the five exports carry it after the file name, in both languages", () => {
  const scope = createScriptContext();
  assert.deepEqual(v321ExportNames(scope, "2025上半年订单.xlsx", "订单", ["订单", "退货"], "zh"), [
    "2025上半年订单_订单_体检报告_20261123.html",
    "2025上半年订单_订单_整理好的表_20261123.csv",
    "2025上半年订单_订单_写法统一_20261123.csv",
    "2025上半年订单_订单_写法统一改动清单_20261123.csv",
    "2025上半年订单_订单_写法统一改动清单_前1048575条_20261123.csv",
    "2025上半年订单_订单_问题行_像是空值的写法_金额_N-A_20261123.csv",
    "2025上半年订单_订单_问题行_整行重复_20261123.csv"
  ]);
  assert.deepEqual(v321ExportNames(scope, "2025上半年订单.xlsx", "订单", ["订单", "退货"], "en"), [
    "2025上半年订单_订单_checkup-report_20261123.html",
    "2025上半年订单_订单_cleaned_20261123.csv",
    "2025上半年订单_订单_standardized_20261123.csv",
    "2025上半年订单_订单_standardized-changes_20261123.csv",
    "2025上半年订单_订单_standardized-changes_first-1048575_20261123.csv",
    "2025上半年订单_订单_problem-rows_blank-like_金额_N-A_20261123.csv",
    "2025上半年订单_订单_problem-rows_duplicate-rows_20261123.csv"
  ]);
  // .xls too; unsafe characters in a worksheet name are made safe like those in a file name.
  assert.equal(v321ExportNames(scope, "2025上半年订单.xls", "一月", ["一月", "二月"], "zh")[1], "2025上半年订单_一月_整理好的表_20261123.csv");
  assert.equal(v321ExportNames(scope, "book.xlsx", "a<b>c", ["a<b>c", "x"], "zh")[1], "book_a-b-c_整理好的表_20261123.csv");
  // The same file with one worksheet: no worksheet in the names (as in 7b6e091).
  assert.deepEqual(v321ExportNames(scope, "2025上半年订单.xlsx", "订单", null, "zh").slice(0, 2),
    ["2025上半年订单_体检报告_20261123.html", "2025上半年订单_整理好的表_20261123.csv"]);
});

test("v3.2.1 commit 7 (T8): a real multi-sheet import names the sheet it analyzes, and the one it switched to", async () => {
  const { scope } = await v321ImportSheet("Orders");
  assert.equal(scope.evaluate(`buildCleanedFileName("csv", ${V321_NAME_TIME})`), "book_Orders_整理好的表_20261123.csv");
  await scope.evaluate('switchExcelSheet("Second", "sidebar")');
  assert.equal(scope.evaluate(`buildCleanedFileName("csv", ${V321_NAME_TIME})`), "book_Second_整理好的表_20261123.csv");
  assert.equal(scope.evaluate(`buildReportFileName("html", ${V321_NAME_TIME})`), "book_Second_体检报告_20261123.html");
});

test("v3.2.1 commit 7 (T8): a 70-character file name and a 30-character worksheet are both cut, longest first, the labels whole, 80 at most", () => {
  const scope = createScriptContext();
  const file = `${"名".repeat(70)}.xlsx`;
  const sheet = "表".repeat(30);
  const zh = v321ExportNames(scope, file, sheet, [sheet, "另一张"], "zh");
  const en = v321ExportNames(scope, file, sheet, [sheet, "另一张"], "en");
  // The file name makes room for the worksheet and the label (the report has one too).
  assert.equal(zh[0], `${"名".repeat(44)}_${sheet}_体检报告_20261123.html`);
  assert.equal(en[0], `${"名".repeat(34)}_${sheet}_checkup-report_20261123.html`);
  assert.equal(zh[1], `${"名".repeat(43)}_${sheet}_整理好的表_20261123.csv`);
  assert.equal(en[1], `${"名".repeat(41)}_${sheet}_cleaned_20261123.csv`);
  // Long labels (70 + 30 + 20 + 13 + 3 "_" = 136, 56 to cut): the file name comes down to the
  // worksheet's 30, then the two lose 8 each.
  assert.equal(en[4], `${"名".repeat(22)}_${"表".repeat(22)}_standardized-changes_first-1048575_20261123.csv`);
  for (const name of [...zh, ...en]) {
    const before = name.replace(/_\d{8}\.(?:html|csv)$/, "");
    assert.ok(before.length <= 80, `${before.length} ${name}`);
    assert.match(before, /^名+_表+_?/, name);
  }
});

test("v3.2.1 commit 7 (R2b): the worksheet part is trimmed; a worksheet of spaces adds nothing", () => {
  const scope = createScriptContext();
  assert.deepEqual(v321ExportNames(scope, "book.xlsx", " 订单 ", [" 订单 ", "x"], "zh").slice(0, 3),
    ["book_订单_体检报告_20261123.html", "book_订单_整理好的表_20261123.csv", "book_订单_写法统一_20261123.csv"]);
  // Spaces only: exactly the names of the same file with one worksheet, the file name part as today
  // (here with its own trailing space, which the report and the data export trim as they always did).
  for (const language of ["zh", "en"]) {
    for (const file of ["book.xlsx", " 前后空格 .xlsx", `${"名".repeat(81)}.xlsx`]) {
      assert.deepEqual(v321ExportNames(scope, file, "   ", ["   ", "x"], language), v321ExportNames(scope, file, "   ", null, language), `${file} ${language}`);
    }
  }
});

// A CSV and a single-sheet Excel file keep 7b6e091's names byte for byte, over awkward names:
// spaces around, a name of spaces, unsafe characters, 70–90 characters (the report and the data
// export cut at 80, the others shorten the name), a space or an emoji at the 80th place, emoji,
// combining marks, a bidi control, a tab. (Built from code points: no invisible character here.)
const V321_AWKWARD_STEMS = [
  "订单", "orders", "a<b>c", `x/y${String.fromCharCode(92)}z`, " 前后空格 ", "trailing ", "", "   ", "...",
  "名".repeat(70), "名".repeat(75), "名".repeat(76), "名".repeat(80), "名".repeat(81), "名".repeat(90),
  `${"a".repeat(79)} b`, `${"a".repeat(79)}${String.fromCodePoint(0x1F600)}b`, String.fromCodePoint(0x1F600).repeat(45),
  String.fromCodePoint(0xE9).repeat(50), `${String.fromCodePoint(0x202E)}rtl`, `tab${String.fromCharCode(9)}here`
];
// JSON.stringify([[file, language, the seven names], …]) over the 21 names × .csv/.xlsx/.xls × zh/en,
// computed by running these same calls on `git archive 7b6e091`.
const V321_7B6E091_NAMES_SHA256 = "8fbe080ede4364964e6afcc56d3045c2debdb9df16aae4076b0b97b0c1c4671a";

test("v3.2.1 commit 7 (R2): a CSV and a single-sheet file keep 7b6e091's export names byte for byte, over 21 awkward names", () => {
  const scope = createScriptContext();
  const all = [];
  for (const stem of V321_AWKWARD_STEMS) {
    for (const ext of [".csv", ".xlsx", ".xls"]) {
      for (const language of ["zh", "en"]) {
        const names = v321ExportNames(scope, stem + ext, ext === ".csv" ? "" : "表一", null, language);
        // The report and the data export: 7b6e091's one sanitize-and-cut of the original name.
        const base = (stem + ext).split(/[\\/]/).pop().replace(/\.(?:csv|xlsx|xls)$/i, "");
        // The report is named as the others (_体检报告 / _checkup-report). Its name is checked against the
        // one of the cut rule with a label as long (zh) or by the rule itself (en); the hash below keeps
        // 7b6e091's report name in its place, so the six others stay pinned byte for byte.
        all.push([stem + ext, language, [`${oldCutFileName(base || "data-report")}-20261123-143005.html`, `${oldCutFileName(base || "data")}_${language === "zh" ? "当前分析" : "in-analysis"}_20261123.csv`, ...names.slice(2)]]);
        if (language === "zh") assert.equal(names[0], names[2].replace("_写法统一_20261123.csv", "_体检报告_20261123.html"), JSON.stringify(stem + ext));
        else {
          const whole = oldSanitizeFileName(`${base || "data"}_checkup-report`);
          const cut = names[0].slice(0, -"_20261123.html".length);
          if (whole.length <= 80) assert.equal(names[0], `${whole}_20261123.html`, JSON.stringify(stem + ext));
          else assert.ok(cut.length <= 80 && cut.length >= 78 && cut.endsWith("_checkup-report") && whole.startsWith(cut.slice(0, -"_checkup-report".length)), names[0]);
        }
        // The export of the rows in analysis is gone; its old name keeps its place in the hash the same way.
      }
    }
  }
  assert.equal(all.length, 126);
  // All 882 names, as 7b6e091 builds them (computed on a copy of 7b6e091, not on this code).
  assert.equal(crypto.createHash("sha256").update(JSON.stringify(all)).digest("hex"), V321_7B6E091_NAMES_SHA256);
});

// The repository is called sheet-checkup, though the product is Unmess, and keeps
// that name: the address is in links already sent out. The page, both reports and package.json point to it
// only; the old repository name is joined from parts so that this file is not a hit when the repository
// is searched for it, and the name without a repository (404) must not come back.
test("v4.1.1 repository: the page and both reports link to sheet-checkup only", async () => {
  const oldNames = [["smart", "tabular", "analyzer"].join("-"), "wy-data-30/unmess"];
  const newUrl = "https://github.com/wy-data-30/sheet-checkup";
  const html = indexHtmlSource();
  for (const oldName of oldNames) assert.equal(html.toLowerCase().indexOf(oldName), -1, oldName);
  assert.equal((html.match(/<a class="footer-github-link" href="([^"]*)">/) || [])[1], newUrl);
  for (const lang of ["zh", "en"]) {
    const { html: report } = reportOf(await reportScenario(lang));
    for (const oldName of oldNames) assert.equal(report.toLowerCase().indexOf(oldName), -1, `${lang} ${oldName}`);
    assert.deepEqual((report.match(/<footer>[^<]*<a href="([^"]*)">/) || []).slice(1), [newUrl], lang);
  }
  assert.equal(JSON.parse(repoFile("package.json")).name, "sheet-checkup");
});

// The tab's icon and the phone's home screen icon. Before, the page had none and the browser asked
// for /favicon.ico (404). Relative addresses without ?v=, so a release stays the same number of places.
test("v4.1.1 icons: the three <link>s point to files in assets/icons of the stated kind and size", () => {
  const html = indexHtmlSource();
  const links = [...html.matchAll(/<link rel="(icon|apple-touch-icon)" href="([^"]+)"([^>]*)>/g)].map((match) => match.slice(1, 4));
  assert.deepEqual(links, [
    ["icon", "assets/icons/favicon-32.png", ' sizes="32x32" type="image/png"'],
    ["icon", "assets/icons/favicon.svg", ' type="image/svg+xml"'],
    ["apple-touch-icon", "assets/icons/apple-touch-icon.png", ""]
  ]);
  for (const [file, size] of [["favicon-32.png", 32], ["apple-touch-icon.png", 180]]) {
    const bytes = fs.readFileSync(path.join(REPO_ROOT, "assets", "icons", file));
    assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG", file);
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [size, size], file);
  }
  // The tab's icon is the same drawing as the one in the top bar.
  const shapes = (text) => (text.match(/<rect [^>]*>/g) || []).join("");
  const icon = html.slice(html.indexOf('<svg class="brand-icon"'), html.indexOf("</svg>", html.indexOf('<svg class="brand-icon"')));
  assert.equal((icon.match(/<rect /g) || []).length, 9);
  assert.equal(shapes(repoFile("assets/icons/favicon.svg")), shapes(icon));
});
// A CSV download as rows of cells (its BOM checked and left out).
function v408Csv(file) {
  assert.deepEqual([...file.bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  return Papa.parse(file.bytes.subarray(3).toString("utf8"), { header: false, skipEmptyLines: false }).data;
}
const v408Status = (scope, file = "cleaned") => [scope.elements.get(`${file}ExportStatus`).textContent, scope.elements.get(`${file}ExportStatus`).className];
// The page's cleaned table, as the exports read it.
const v408Table = (scope) => JSON.parse(scope.evaluate("JSON.stringify((() => { const t = buildCleanedTable(); return { fields: t.fields, cells: t.cells, blankRows: t.blankRows }; })())"));

test("v4.0.0 ⑧ (spec 6.1, R42): the cleaned table is the edited table without the deleted rows and the removed columns; a row with every cell blank is not written", async () => {
  const scope = await importCsvFile(V408_TABLE, "订单.csv");
  scope.evaluate(v404Change([{ index: 0, field: "金额", value: "1,234.50" }]));
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  scope.evaluate('__deleteRepeats()');
  scope.evaluate('applyTableStep({ kind: "dropField", field: "备注" })');
  // Every cell of row 6 but the removed column cleared: blank, not written.
  scope.evaluate(v404Change([{ index: 5, field: "编号", value: "" }, { index: 5, field: "金额", value: "" }, { index: 5, field: "日期", value: "" }, { index: 5, field: "城市", value: " " }]));
  assert.deepEqual(v408Table(scope), {
    fields: ["编号", "金额", "日期", "城市"],
    cells: [["1", "1,234.50", "2025-01-03", "上海"], ["3", "40", "2025-01-05", "上海"], ["5", "合计", "", ""]],
    blankRows: 1
  });
  assert.equal(textOf(scope, "cleanedExportCount"), "3 行 × 4 列，删掉了 2 行，全空的 1 行没有写出");
  switchLanguage(scope, "en");
  assert.equal(textOf(scope, "cleanedExportCount"), "3 rows × 4 columns, 2 rows deleted, 1 row with every cell blank not written");
  // Nothing changed; only repeated rows deleted; one column removed and every other one too: no column, a gray button.
  const fresh = await importCsvFile(V408_TABLE, "订单.csv");
  assert.equal(textOf(fresh, "cleanedExportCount"), "6 行 × 5 列");
  fresh.evaluate('__deleteRepeats()');
  assert.equal(textOf(fresh, "cleanedExportCount"), "5 行 × 5 列，删掉了 1 行");
  assert.equal(fresh.evaluate("formatCleanedExportSize({ count: 1200, columns: 1, deleted: 2, blank: 2 })"), "1,200 行 × 1 列，删掉了 2 行，全空的 2 行没有写出");
  assert.equal(fresh.evaluate("dom.exportCleaned.disabled"), false);
  for (const field of ["编号", "金额", "日期", "备注", "城市"]) fresh.evaluate(`applyTableStep({ kind: "dropField", field: ${JSON.stringify(field)} })`);
  assert.deepEqual(v403(fresh, "[dom.exportCleaned.disabled, dom.cleanedExportCount.textContent]"), [true, "每一列都去掉了，没有可以导出的列。"]);
  const downloads = v408Downloads(fresh);
  fresh.evaluate('exportCleanedTable("csv")');
  assert.deepEqual([(await downloads()).length, ...v408Status(fresh)], [0, "每一列都去掉了，没有可以导出的列。", "inline-status warning"]);
});

test("v4.0.0 ⑧ (spec 6.1, contract 13, R43): the CSV: UTF-8 with BOM, a text starting with = + - @ gets a ', a formula error cell not changed writes its error; read again it is the same cell by cell", async () => {
  const scope = createExcelContext();
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  v400Commit(scope, ["编号", "金额", "备注"], [{ 编号: "1", 金额: "", 备注: "=1+1" }, { 编号: "2", 金额: "", 备注: "-x" }, { 编号: "3", 金额: "-42", 备注: "@a" }],
    { rowNumbers: [2, 3, 4], formulaErrors: [{ 金额: "#DIV/0!" }, { 金额: "#N/A" }, null] });
  scope.evaluate(v404Change([{ index: 1, field: "金额", value: "5" }]));
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("csv")');
  const [file] = await downloads();
  assert.match(file.fileName, /^t_整理好的表_\d{8}\.csv$/);
  assert.equal(file.type, "text/csv;charset=utf-8");
  assert.deepEqual(v408Csv(file), [["编号", "金额", "备注"], ["1", "#DIV/0!", "'=1+1"], ["2", "5", "'-x"], ["3", "-42", "'@a"]]);
  assert.deepEqual(v408Status(scope), ["已开始下载", "inline-status success"]);
  // Read again, every cell is the cleaned table's but for the ' in front of a formula-like text.
  const again = await importCsvFile(file.bytes.subarray(3).toString("utf8"), "back.csv");
  const cells = v408Table(scope).cells;
  assert.deepEqual(v403(again, "state.rows.map((row) => state.fields.map((field) => row[field]))"), cells.map((row) => row.map((text) => (/^[=+\-@]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text))));
  // In Excel the error is an error cell (the next test); one without a code is its text.
  scope.evaluate('state.sourceFormulaErrors.get(state.rows[0]).金额 = "#SPILL!"');
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  assert.deepEqual(v408Sheet((await downloads())[1].bytes).cells.filter(([address]) => address === "B2"), [["B2", "s", "#SPILL!", null]]);
});

test("v4.0.0 ⑧ (D6, R8, R43): Excel: a number the page reads in a number column is a number cell with the look of its text; a YYYY-MM-DD from 1900-03-01 a date; the rest text; a blank not written", async () => {
  const scope = await importCsvFile([
    "编号,金额,重量,日期,说明",
    "A1,300,10kg,2025-07-01,2025-07-01",
    "A2,\"1,234.50\",2.5kg,1900-03-01,x",
    "A3,15%,1kg,1900-02-28,",
    "A4,0.10,3kg,2025/7/1,y",
    "A5,\"$1,200\",4kg,2025-07-02,z",
    "A6,(1200),5kg,2025-07-03,w",
    "A7,1.5万,6kg,2025-07-04,v",
    "A8,N/A,7kg,2025-07-05,u",
    "A9,1.5e3,8kg,2025-07-06,t",
    "A10,约300,9kg,2025-07-07,s",
    "A11,-0.5,1kg,2025-07-08,r",
    "A12,12,1kg,2025-07-09,q"
  ].join("\n"), "数.csv");
  assert.deepEqual(v403(scope, '["金额", "重量", "日期", "说明"].map((f) => getFieldProfile(f).typeKey)'), ["numeric", "numeric", "date", "category"]);
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  assert.deepEqual([(await downloads()).length, ...v408Status(scope)], [0, "正在生成…", "inline-status loading"]);
  assert.equal(scope.evaluate("dom.exportCleaned.disabled"), true);
  await v408Frame();
  const [file] = await downloads();
  assert.match(file.fileName, /^数_整理好的表_\d{8}\.xlsx$/);
  assert.equal(file.type, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  assert.deepEqual([...file.bytes.subarray(0, 2)], [0x50, 0x4b]);
  const sheet = v408Sheet(file.bytes);
  assert.deepEqual([sheet.names, sheet.ref], [["Sheet1"], "A1:E13"]);
  const at = (row) => sheet.cells.filter(([address]) => /^[B-E]\d+$/.test(address) && Number(address.slice(1)) === row).map(([address, t, v, z]) => [address.charAt(0), t, v, z]);
  assert.deepEqual(at(1), [["B", "s", "金额", null], ["C", "s", "重量", null], ["D", "s", "日期", null], ["E", "s", "说明", null]]);
  assert.deepEqual(at(2), [["B", "n", 300, null], ["C", "n", 10, '0"kg"'], ["D", "n", 45839, "yyyy-mm-dd"], ["E", "s", "2025-07-01", null]]);
  assert.deepEqual(at(3), [["B", "n", 1234.5, "#,##0.00"], ["C", "n", 2.5, '0.0"kg"'], ["D", "n", 61, "yyyy-mm-dd"], ["E", "s", "x", null]]);
  // 1900-02-28 is before 1900-03-01: text; a blank cell is not written.
  assert.deepEqual(at(4), [["B", "n", 0.15, "0%"], ["C", "n", 1, '0"kg"'], ["D", "s", "1900-02-28", null]]);
  assert.deepEqual(at(5), [["B", "n", 0.1, "0.00"], ["C", "n", 3, '0"kg"'], ["D", "s", "2025/7/1", null], ["E", "s", "y", null]]);
  assert.deepEqual(at(6), [["B", "n", 1200, '"$"#,##0'], ["C", "n", 4, '0"kg"'], ["D", "n", 45840, "yyyy-mm-dd"], ["E", "s", "z", null]]);
  assert.deepEqual(at(7), [["B", "n", -1200, "0;(0)"], ["C", "n", 5, '0"kg"'], ["D", "n", 45841, "yyyy-mm-dd"], ["E", "s", "w", null]]);
  // 万 and an exponent: the number, General; N/A and 约300: text.
  assert.deepEqual(at(8).slice(0, 1), [["B", "n", 15000, null]]);
  assert.deepEqual(at(9).slice(0, 1), [["B", "s", "N/A", null]]);
  assert.deepEqual(at(10).slice(0, 1), [["B", "n", 1500, null]]);
  assert.deepEqual(at(11).slice(0, 1), [["B", "s", "约300", null]]);
  assert.deepEqual(at(12).slice(0, 1), [["B", "n", -0.5, "0.0"]]);
  // The text column A stays text, numbers there too ("A1").
  assert.ok(sheet.cells.filter(([address]) => /^A/.test(address)).every(([, t]) => t === "s"));
  assert.deepEqual(v408Status(scope), ["已开始下载", "inline-status success"]);
  // The formats alone.
  const format = (text, percent = false) => scope.evaluate(`excelNumberFormatOf(${JSON.stringify(text)}, null, ${percent}) ?? null`);
  assert.deepEqual(["300", "12.50", "1,234", "-1,234.5", "15.5%", "€12", "12 €", "USD 200", "$-", "0.15", "15%", "0.155", "0.10", "1", "0.0000123", "0.1500"].map((text, i) => format(text, i >= 9)),
    [null, "0.00", "#,##0", "#,##0.0", "0.0%", '"€"0', '0" €"', '"USD "0', null, "0%", "0%", "0.0%", "0%", "0%", "0.0000%", "0%"]);
});

test("v4.0.0 ⑧ (R8, D6, R43): an Excel percent column writes its numbers as percents, a date column of the import writes its dates as dates, a formula error not changed is that error; read again the numbers, texts, errors and types are the same", async () => {
  const scope = createExcelContext();
  const sheet = XLSX.utils.aoa_to_sheet([["名称", "比例", "日期", "金额"], ["a", 0.15, new Date(Date.UTC(2025, 0, 3)), 10], ["b", 0.2, new Date(Date.UTC(2025, 0, 4)), 20], ["c", 0.25, new Date(Date.UTC(2025, 0, 5)), 30]], { cellDates: true });
  ["B2", "B3", "B4"].forEach((address) => { sheet[address].z = "0%"; });
  sheet.D3 = { t: "e", v: 7, w: "#DIV/0!" };
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "S");
  importXlsxSheet(scope.context, scope.evaluate, XLSX.write(book, { type: "array", bookType: "xlsx" }), "S");
  assert.deepEqual(v403(scope, "[state.numberFormatHints.比例, state.rows[1].金额, state.sourceFormulaErrors.get(state.rows[1]).金额]"), ["percent", "", "#DIV/0!"]);
  scope.evaluate(v404Change([{ index: 0, field: "比例", value: "30%" }, { index: 2, field: "日期", value: "2025-02-01" }]));
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const [file] = await downloads();
  const cells = v408Sheet(file.bytes).cells.filter(([address]) => !/1$/.test(address) || address.length > 2);
  assert.deepEqual(cells.filter(([address]) => /^[BCD][2-4]$/.test(address)), [
    ["B2", "n", 0.3, "0%"], ["C2", "n", 45660, "yyyy-mm-dd"], ["D2", "n", 10, null],
    ["B3", "n", 0.2, "0%"], ["C3", "n", 45661, "yyyy-mm-dd"], ["D3", "e", 7, null],
    ["B4", "n", 0.25, "0%"], ["C4", "n", 45689, "yyyy-mm-dd"], ["D4", "n", 30, null]
  ]);
  // Read again: the same numbers, the same texts.
  const back = createExcelContext();
  importXlsxSheet(back.context, back.evaluate, file.bytes, "Sheet1");
  assert.deepEqual(v403(back, "state.rows.map((row) => state.fields.map((field) => row[field]))"), [["a", "0.3", "2025-01-03", "10"], ["b", "0.2", "2025-01-04", ""], ["c", "0.25", "2025-02-01", "30"]]);
  assert.equal(back.evaluate("state.sourceFormulaErrors.get(state.rows[1]).金额"), "#DIV/0!");
  assert.deepEqual(v403(back, '["比例", "日期", "金额"].map((f) => getFieldProfile(f).typeKey)'), v403(scope, '["比例", "日期", "金额"].map((f) => getFieldProfile(f).typeKey)'));
});

test("v4.0.0 ⑧ (R29): 32,767 characters are written, 32,768 refuse the Excel file and say where; half of a surrogate pair refuses it; a whole pair is written; _xHHHH_ texts read back as written", async () => {
  const long = "字".repeat(32767);
  const high = String.fromCharCode(0xd83d);
  const low = String.fromCharCode(0xde00);
  const pair = high + low;
  const texts = ["_x0041_", "a_x005F_b", "_x0041_x0042_", "_X004a_", pair, "x\r\ny"];
  const scope = await importCsvFile(`k,t\n1,a\n2,b\n3,c\n4,d\n5,e\n6,f\n7,g\n`, "长.csv");
  scope.evaluate(v404Change([{ index: 0, field: "t", value: long }, ...texts.map((value, i) => ({ index: i + 1, field: "t", value }))]));
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const [file] = await downloads();
  const back = XLSX.read(file.bytes, { type: "buffer" }).Sheets.Sheet1;
  assert.deepEqual([back.B2.v.length, back.B2.v === long], [32767, true]);
  assert.deepEqual([3, 4, 5, 6, 7, 8].map((row) => back[`B${row}`].v), [...texts.slice(0, 5), "x\ny"]);
  for (const [value, kind, said] of [[`${long}字`, "long", "第 2 行「t」的文字超过 Excel 一格能放的 32,767 个字，没有导出 Excel。请导出 CSV。"], [`a${high}`, "broken", "第 3 行「t」里有一个不完整的字符，Excel 存不下，没有导出 Excel。请导出 CSV。"], [`${low}a`, "broken", "第 3 行「t」里有一个不完整的字符，Excel 存不下，没有导出 Excel。请导出 CSV。"]]) {
    scope.evaluate(v404Change([{ index: kind === "long" ? 0 : 1, field: "t", value }]));
    scope.evaluate('exportCleanedTable("xlsx")');
    await v408Frame();
    assert.deepEqual([(await downloads()).length, ...v408Status(scope)], [1, said, "inline-status warning"]);
    scope.evaluate("undoTableStep()");
  }
  switchLanguage(scope, "en");
  assert.equal(scope.evaluate('formatCleanedXlsxProblem({ line: null, field: "t", kind: "long" })'), "A row without a file row, “t”: the text is longer than the 32,767 characters an Excel cell holds, so the Excel file was not exported. Export CSV instead.");
  // CSV takes them.
  scope.evaluate(v404Change([{ index: 1, field: "t", value: `a${high}` }]));
  scope.evaluate('exportCleanedTable("csv")');
  assert.equal((await downloads()).length, 2);
});

test("v4.0.0 ⑧ (R29): from 2,000,000 cells or about 20 MB the large table is said while its Excel file is made, CSV is not; a change while 正在生成… writes nothing", async () => {
  const scope = await importCsvFile(V408_TABLE, "订单.csv");
  const fake = (rows, columns, text = "x") => `isCleanedXlsxLarge({ fields: Array(${columns}).fill("f"), cells: Array.from({ length: ${rows} }, () => Array(${columns}).fill(${JSON.stringify(text)})) })`;
  // 2,000,000 cells; 1,999,999 one-character cells are 20,499,990 bytes, under 20 MB (20,971,520).
  assert.deepEqual([scope.evaluate(fake(99999, 20)), scope.evaluate(fake(100000, 20)), scope.evaluate(fake(1999999, 1)), scope.evaluate(fake(2000000, 1))], [false, true, false, true]);
  // Bytes: 10 a cell and a quarter of the text's (×3 with a character past ASCII): 1,000 cells of
  // 83,846 letters are 20,971,500 bytes, of 83,847 letters 20,971,750; of 27,948 and 27,949 字 20,971,000
  // and 20,971,750.
  assert.deepEqual(["a".repeat(83846), "a".repeat(83847), "字".repeat(27948), "字".repeat(27949)].map((text) => scope.evaluate(fake(1000, 1, text))), [false, true, false, true]);
  scope.evaluate("isCleanedXlsxLarge = () => true");
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  assert.deepEqual(v408Status(scope), ["这张表很大，生成 Excel 要多等一会儿，建议改选 CSV。", "inline-status loading"]);
  switchLanguage(scope, "en");
  assert.equal(v408Status(scope)[0], "This table is large: creating the Excel file takes longer, and CSV is the better choice.");
  switchLanguage(scope, "zh");
  await v408Frame();
  assert.deepEqual([(await downloads()).length, ...v408Status(scope)], [1, "已开始下载", "inline-status success"]);
  // A change between 正在生成… and the frame: nothing is written, and the line says so (it was cleared).
  scope.evaluate('exportCleanedTable("xlsx")');
  scope.evaluate(v404Change([{ index: 0, field: "备注", value: "r" }]));
  await v408Frame();
  assert.deepEqual([(await downloads()).length, v408Status(scope)[0], scope.evaluate("dom.exportCleaned.disabled")], [1, "表刚刚改过，这次没有下载。请再点一次“下载”。", false]);
});

test("v4.0.0 ⑧ (spec 6.2, R43): the change list: each cell, deleted row and removed column, by file row then column, removed columns last; （空值）, — and a formula error's note; its file name and English", async () => {
  const scope = createExcelContext();
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  v400Commit(scope, ["编号", "金额", "备注"], [
    { 编号: "1", 金额: "10", 备注: "" }, { 编号: "2", 金额: "", 备注: "x" }, { 编号: "1", 金额: "10", 备注: "" }, { 编号: "4", 金额: "5", 备注: "y" }, { 编号: "6", 金额: "", 备注: "z" }
  ], { rowNumbers: [2, 3, null, 5, 6], formulaErrors: [null, { 金额: "#N/A" }, null, null, null] });
  scope.evaluate('__deleteRepeats()');
  scope.evaluate(v404Change([{ index: 3, field: "备注", value: "=z" }, { index: 4, field: "金额", value: "8" }, { index: 1, field: "金额", value: "7" }]));
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [3] })');
  scope.evaluate('applyTableStep({ kind: "dropField", field: "编号" })');
  assert.deepEqual(v403(scope, "listEditChanges()"), [
    [3, "金额", "#N/A（公式错误）", "7", "改了这一格（手动）"],
    ["—", "", "", "", "删除这一行（手动）"],
    [5, "", "", "", "删除这一行（手动）"],
    [5, "备注", "y", "=z", "改了这一格（手动）"],
    [6, "金额", "（空值）", "8", "改了这一格（手动）"],
    ["—", "编号", "", "", "去掉这一列"]
  ]);
  assert.deepEqual([scope.evaluate("countEditChanges()"), textOf(scope, "changesExportCount"), scope.evaluate("dom.exportEditChanges.disabled")], [6, "6 处改动，每处一行", false]);
  const downloads = v408Downloads(scope);
  scope.evaluate("exportEditChanges()");
  const [file] = await downloads();
  assert.match(file.fileName, /^t_改动清单_\d{8}\.csv$/);
  const rows = v408Csv(file);
  assert.deepEqual(rows[0], ["文件行号", "字段", "原值", "改后", "怎么改的"]);
  assert.deepEqual(rows[4], ["5", "备注", "y", "'=z", "改了这一格（手动）"]);
  assert.deepEqual(v408Status(scope, "changes"), ["已开始下载", "inline-status success"]);
  switchLanguage(scope, "en");
  assert.deepEqual(v403(scope, "listEditChanges()").map((line) => line.slice(2)), [["#N/A (formula error)", "7", "Cell changed (by hand)"], ["", "", "Row deleted (by hand)"], ["", "", "Row deleted (by hand)"], ["y", "=z", "Cell changed (by hand)"], ["(Blank)", "8", "Cell changed (by hand)"], ["", "", "Column removed"]]);
  assert.equal(textOf(scope, "changesExportCount"), "6 changes, one line each");
  scope.evaluate("exportEditChanges()");
  const second = (await downloads())[1];
  assert.match(second.fileName, /^t_changes_\d{8}\.csv$/);
  assert.deepEqual(v408Csv(second)[0], ["File row", "Column", "Original", "Changed to", "Change"]);
  // No change: nothing to export, the button gray.
  const fresh = await importCsvFile(V408_TABLE, "订单.csv");
  assert.deepEqual([textOf(fresh, "changesExportCount"), fresh.evaluate("dom.exportEditChanges.disabled")], ["还没有改动", true]);
  fresh.evaluate("exportEditChanges()");
  assert.deepEqual(v408Status(fresh, "changes"), ["还没有改动", "inline-status warning"]);
});

test("v4.0.0 ⑧ (contract 27): the names of the cleaned table and the change list carry the worksheet of a multi-sheet file; English names", async () => {
  const scope = await importRepoFile("tests/fixtures/en-multi-sheet.xlsx", { sheet: "Customers" });
  scope.evaluate('state.keptExcel = { bytes: new ArrayBuffer(0), fileName: "en-multi-sheet.xlsx", sheetNames: ["Orders", "Customers", "Notes"] }');
  const at = "new Date(2026, 11, 5)";
  assert.deepEqual(["csv", "xlsx", "changes"].map((kind) => scope.evaluate(`buildCleanedFileName("${kind}", ${at})`)), ["en-multi-sheet_Customers_整理好的表_20261205.csv", "en-multi-sheet_Customers_整理好的表_20261205.xlsx", "en-multi-sheet_Customers_改动清单_20261205.csv"]);
  switchLanguage(scope, "en");
  assert.deepEqual(["csv", "xlsx", "changes"].map((kind) => scope.evaluate(`buildCleanedFileName("${kind}", ${at})`)), ["en-multi-sheet_Customers_cleaned_20261205.csv", "en-multi-sheet_Customers_cleaned_20261205.xlsx", "en-multi-sheet_Customers_changes_20261205.csv"]);
});

test("v4.0.0 ⑧ (R36): the problem rows leave the removed columns out; 统一写法 reads the edited table without its deleted rows and removed columns; nothing changed, the problem rows are as before", async () => {
  const before = await importCsvFile(V408_TABLE, "订单.csv");
  const plain = v408Downloads(before);
  before.evaluate("openProblemView(state.problemCategories[0]); exportProblemRows()");
  const unchanged = (await plain()).map((file) => file.bytes.toString("utf8"));
  assert.equal(unchanged.length, 1);
  assert.ok(Papa.parse(unchanged[0].slice(1), { header: false }).data[0].includes("备注"));
  const scope = await importCsvFile(V408_TABLE, "订单.csv");
  scope.evaluate(v404Change([{ index: 2, field: "金额", value: "41" }]));
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  scope.evaluate('applyTableStep({ kind: "dropField", field: "备注" })');
  scope.evaluate('__deleteRepeats()');
  const downloads = v408Downloads(scope);
  scope.evaluate("openProblemView(state.problemCategories[0]); exportProblemRows()");
  const [problems] = (await downloads()).map(v408Csv);
  // The table after 统一写法: the deleted row is gone, the column removed too.
  const standardized = Papa.parse(standardizedCsv(scope), { header: false }).data;
  assert.deepEqual(standardized.map((row) => row[0]), ["编号", "2", "3", "3", "5", "6"]);
  assert.deepEqual(standardized[0], ["编号", "金额", "日期", "城市"]);
  assert.equal(standardized[2][1], "41");
  assert.equal(problems[0].includes("备注"), false);
  assert.equal(standardizeCheckOf(scope).some((count) => count.cells.some((cell) => cell.index === 0)), false);
  scope.evaluate("openDataStandardize()");
  assert.equal(scope.evaluate('state.dataBatch.panel.rows.some((row) => row.field === "备注")'), false);
  assert.match(textOf(scope, "problemRowsExportStatus"), /^已导出 \d+ 条：/);
});

test("v4.0.0 ⑧: 导出改动清单 under the list exports it; with changes waiting each download checks them first and is not carried out, and its item says so", async () => {
  const scope = await v407Open();
  scope.evaluate("shouldBatchEdits = () => false");
  scope.evaluate(v404Change([{ index: 0, field: "b", value: "q" }]));
  const downloads = v408Downloads(scope);
  scope.evaluate('showModule("dataSection"); toggleDataChangeList(true)');
  scope.evaluate("exportEditChanges()");
  assert.match((await downloads())[0].fileName, /^t_改动清单_\d{8}\.csv$/);
  // Waiting changes: checked first, the press not carried out, then carried out.
  scope.evaluate("shouldBatchEdits = () => true");
  let value = 0;
  for (const [name, code] of [["cleaned", 'exportCleanedTable("csv")'], ["cleaned", 'exportCleanedTable("xlsx")'], ["changes", "exportEditChanges()"], ["report", "exportHtmlReport()"]]) {
    scope.evaluate('showModule("dataSection")');
    scope.evaluate(v404Change([{ index: 2, field: "b", value: `w${value += 1}` }]));
    const count = (await downloads()).length;
    scope.evaluate(code);
    await v408Frame();
    assert.deepEqual([name, (await downloads()).length, scope.evaluate("state.recheckPending"), textOf(scope, "dataRecheckMessage"), ...v408Status(scope, name)], [name, count, null, V407_RECHECKED, V407_RECHECKED, "inline-status warning"]);
    scope.evaluate(code);
    await v408Frame();
    assert.deepEqual([(await downloads()).length, v408Status(scope, name)[0]], [count + 1, "已开始下载"], name);
  }
});

// The round trip: every fixture and example table's cleaned table written and read again.
// CSV: every cell the same but for the ' in front of a formula-like text (a formula error's text is
// text there, so its column may read as text). xlsx: a number cell reads as the same number, every other
// cell the same text (line breaks \n), an error cell the same error; each column keeps its type.
async function v408RoundTrip(file, options, edit = "") {
  const scope = await importRepoFile(file, options);
  if (!scope.evaluate("state.rows.length")) return null;
  if (edit) scope.evaluate(edit);
  const table = v408Table(scope);
  const types = v403(scope, `${JSON.stringify(table.fields)}.map((f) => getFieldProfile(f).typeKey)`);
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("csv"); exportCleanedTable("xlsx", { confirmed: true })');
  await v408Frame();
  const [csv, xlsx] = await downloads();
  const out = [];
  const csvBack = await importRepoFile("back.csv", { bytes: csv.bytes });
  const csvCells = v403(csvBack, "state.rows.map((row) => state.fields.map((field) => row[field]))");
  if (JSON.stringify(v403(csvBack, "state.fields")) !== JSON.stringify(table.fields)) out.push(`csv fields ${JSON.stringify(v403(csvBack, "state.fields"))}`);
  if (csvCells.length !== table.cells.length) out.push(`csv rows ${csvCells.length} / ${table.cells.length}`);
  else table.cells.forEach((row, r) => row.forEach((text, c) => {
    const got = csvCells[r][c];
    if (got !== text && got !== `'${text}`) out.push(`csv ${r},${c} ${JSON.stringify(got)} / ${JSON.stringify(text)}`);
  }));
  const xlsxBack = createExcelContext();
  importXlsxSheet(xlsxBack.context, xlsxBack.evaluate, xlsx.bytes, "Sheet1");
  const sheet = XLSX.read(xlsx.bytes, { type: "buffer", cellNF: true }).Sheets.Sheet1;
  const xlsxCells = v403(xlsxBack, "state.rows.map((row) => state.fields.map((field) => readCleanedCell(row, field)))");
  if (xlsxCells.length !== table.cells.length) out.push(`xlsx rows ${xlsxCells.length} / ${table.cells.length}`);
  else table.cells.forEach((row, r) => row.forEach((text, c) => {
    const cell = sheet[XLSX.utils.encode_cell({ r: r + 1, c })];
    const got = xlsxCells[r][c];
    const same = cell && cell.t === "n" && !cell.z?.includes("yyyy") ? Number(got) === cell.v : got === text.replace(/\r\n?/g, "\n");
    if (!same) out.push(`xlsx ${r},${c} ${JSON.stringify(got)} / ${JSON.stringify(text)}`);
  }));
  const typesBack = v403(xlsxBack, `${JSON.stringify(table.fields)}.map((f) => getFieldProfile(f)?.typeKey)`);
  if (JSON.stringify(typesBack) !== JSON.stringify(types)) out.push(`xlsx types ${JSON.stringify(typesBack)} / ${JSON.stringify(types)}`);
  return out;
}

test("v4.0.0 ⑧ (spec 9.5): every fixture and example table, as imported and after changes, written to CSV and Excel and read again is the same table", async () => {
  const failures = [];
  let tables = 0;
  for (const [file, options] of v341LayerTables()) {
    for (const edit of ["", '(() => { const f = state.fields[state.fields.length - 1]; applyTableStep({ kind: "cells", cells: [{ index: 0, field: state.fields[0], value: "=改" }] }); applyTableStep({ kind: "deleteRows", rows: [1] }); if (state.fields.length > 1) applyTableStep({ kind: "dropField", field: f }); })()']) {
      const out = await v408RoundTrip(file, options, edit);
      if (out === null) continue;
      tables += 1;
      if (out.length) failures.push(`${file}${options.sheet ? `#${options.sheet}` : ""}${edit ? " edited" : ""}: ${out.slice(0, 3).join("; ")}`);
    }
  }
  assert.ok(tables >= 40, `${tables} tables`);
  assert.deepEqual(failures, []);
});

// While changes wait, the export page shows the table of the last check (the checks
// read the deleted rows and removed columns of the last check), the language round included; the check
// brings in the changes.
test("v4.0.0 ⑧ with ⑦ (R33 ①, R36): while changes wait, the export panel counts the cleaned table of the last check; after the check, the changes", async () => {
  const scope = await importCsvFile(V408_TABLE, "订单.csv");
  scope.evaluate("shouldBatchEdits = () => true");
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  scope.evaluate('applyTableStep({ kind: "dropField", field: "备注" })');
  assert.equal(scope.evaluate("Boolean(state.recheckPending)"), true);
  switchLanguage(scope, "en");
  switchLanguage(scope, "zh");
  const page = () => [textOf(scope, "cleanedExportCount"), v403(scope, "listCleanedFields()")];
  assert.deepEqual(page(), ["6 行 × 5 列", ["编号", "金额", "日期", "备注", "城市"]]);
  scope.evaluate("recheckPendingChanges()");
  assert.deepEqual(page(), ["5 行 × 4 列，删掉了 1 行", ["编号", "金额", "日期", "城市"]]);
});

// ---- The look of an xlsx: column widths, numbers, percents ----

// The widths of an xlsx's first sheet, in characters (!cols wch), by column.
const v408bWidths = (bytes) => {
  const book = XLSX.read(bytes, { type: "buffer", cellStyles: true });
  return (book.Sheets[book.SheetNames[0]]["!cols"] || []).map((column) => column && column.wch);
};

test("v4.0.0 ⑧b: Excel's column widths follow the cells: the widest of the column name and the texts as shown (East Asian characters 2, a date 10, a number by its format, a text by its longest line), plus 2, from 8 to 50", async () => {
  const long = "x".repeat(80);
  const scope = await importCsvFile([
    "日期,长说明,金额,名,中文名称很长的列,Amount,多行,数",
    `2025-01-03,${long},"5,400 USD",a,甲,"1,234,567.50","""ab\nabcdefghijkl""",15000`,
    "2025-01-04,短,\"12 USD\",b,乙,3,c,-1.5万",
    "2025-01-05,中文说明一共十个汉字吧,\"7 USD\",c,丙,4.25,d,1"
  ].join("\n"), "宽.csv");
  assert.deepEqual(v403(scope, '["日期", "金额", "Amount", "数"].map((f) => getFieldProfile(f).typeKey)'), ["date", "numeric", "numeric", "numeric"]);
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const [file] = await downloads();
  const widths = v408bWidths(file.bytes);
  // 日期: 2025-01-03 is 10 → 12; 长说明: 80 letters → 50; 金额: "5,400 USD" is 9 → 11; 名: 8 at least;
  // 中文名称很长的列: 8 characters × 2 → 18; Amount: 1,234,567.50 → 14; 多行: the lines "ab and
  // abcdefghijkl" (the quotes are part of the text), the longest 13 → 15; 数: -15000 in General → 8.
  assert.deepEqual(widths, [12, 50, 11, 8, 18, 14, 15, 8]);
  assert.ok(widths[0] >= 10);
  // The texts behind them, as Excel shows them.
  const sheet = XLSX.read(file.bytes, { type: "buffer", cellNF: true }).Sheets.Sheet1;
  assert.deepEqual([XLSX.SSF.format(sheet.C2.z, sheet.C2.v), XLSX.SSF.format(sheet.F2.z, sheet.F2.v), XLSX.SSF.format(sheet.H3.z || "General", sheet.H3.v)], ["5,400 USD", "1,234,567.50", "-15000"]);
  // Twenty 汉字 are 40 → 42; twenty-five are 50 → 50.
  scope.evaluate(v404Change([{ index: 1, field: "名", value: "汉".repeat(20) }, { index: 2, field: "中文名称很长的列", value: "汉".repeat(25) }]));
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  assert.deepEqual(v408bWidths((await downloads())[1].bytes).slice(3, 5), [42, 50]);
  // The width alone: half and full width, an emoji, a line break.
  assert.deepEqual(["abc", "表格", "ＡＢ", "a😀", "ab\nabcd", "", "한글"].map((text) => scope.evaluate(`measureExcelText(${JSON.stringify(text)})`)), [3, 4, 4, 3, 4, 0, 4]);
});

test("v4.0.0 ⑧b: Excel's column widths of a number column by the shown number: the widest per magnitude and sign, a negative's brackets, a percent, General past 11 digits; the user's two files: a date column and a 5,400 USD column fit", async () => {
  const scope = await importCsvFile([
    "k,a,b,c,d",
    "1,(1200),9.99,\"$999,999\",123456789012",
    "2,(98),0.5,\"$1,000,000\",5",
    "3,7,99.99,\"$12\",-7"
  ].join("\n"), "数宽.csv");
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const [file] = await downloads();
  // a: (1200) → 6 → 8; b: 99.99 → 5 → 8; c: $1,000,000 → 10 → 12; d: 123456789012 in General is
  // 1.23457E+11 → 11 → 13.
  assert.deepEqual(v408bWidths(file.bytes), [8, 8, 8, 12, 13]);
  const big = await importCsvFile(["k,金额,日期", ...Array.from({ length: 30 }, (_, i) => `${i},"${((i + 1) * 123456).toLocaleString("en-US")}.25",2025-01-${String(i + 1).padStart(2, "0")}`)].join("\n"), "多.csv");
  const more = v408Downloads(big);
  big.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  // 3,703,680.25 is the widest: 12 → 14; the dates 10 → 12.
  assert.deepEqual(v408bWidths((await more())[0].bytes), [8, 14, 12]);
});

test("v4.0.0 ⑧b: a number with more than 15 significant digits is written to Excel as text, as written (sign, thousands separators, currency, % and leading zeros not counted; the trailing zeros of the decimals counted); 15 digits stay numbers", async () => {
  const scope = await importCsvFile([
    "编号,金额",
    "A1,12345678901234567",
    "A2,1234567890123.4567",
    "A3,123456789012345",
    "A4,\"$1,234,567,890,123.45\"",
    "A5,0.000123456789012345",
    "A6,-12345678901234.50",
    "A7,\"1,234,567,890,123,456\"",
    "A8,12.34567890123456%",
    "A9,-1234567890123.45",
    "A10,1234567890123456万",
    "A11,300"
  ].join("\n"), "长数.csv");
  assert.equal(scope.evaluate('getFieldProfile("金额").typeKey'), "numeric");
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const [file] = await downloads();
  const cells = v408Sheet(file.bytes).cells.filter(([address]) => /^B([2-9]|1[0-2])$/.test(address)).map(([, t, v]) => [t, v]);
  assert.deepEqual(cells, [
    ["s", "12345678901234567"], ["s", "1234567890123.4567"], ["n", 123456789012345], ["n", 1234567890123.45], ["n", 0.000123456789012345],
    ["s", "-12345678901234.50"], ["s", "1,234,567,890,123,456"], ["s", "12.34567890123456%"], ["n", -1234567890123.45], ["s", "1234567890123456万"], ["n", 300]
  ]);
  assert.deepEqual(["12345678901234567", "1234567890123.4567", "123456789012345", "$1,234,567,890,123.45", "0.000123456789012345", "-12345678901234.50", "00012345678901234", "1.234567890123456e5", "１２３４５６７８９０１２３４５"].map((text) => scope.evaluate(`countExcelSignificantDigits(${JSON.stringify(text)}, { fullwidth: true })`)), [17, 17, 15, 15, 15, 16, 14, 16, 15]);
  // Read again: the texts as written, the column still numbers; the CSV is as before.
  const back = createExcelContext();
  importXlsxSheet(back.context, back.evaluate, file.bytes, "Sheet1");
  assert.deepEqual(v403(back, "state.rows.map((row) => row.金额)").slice(0, 2), ["12345678901234567", "1234567890123.4567"]);
  assert.equal(back.evaluate('getFieldProfile("金额").typeKey'), "numeric");
  scope.evaluate('exportCleanedTable("csv")');
  assert.deepEqual(v408Csv((await downloads())[1]).slice(1, 3).map((row) => row[1]), ["12345678901234567", "1234567890123.4567"]);
});

test("v4.0.0 ⑧b (R8): a number without % in a column Excel had as percent: 0%, 0.0%, 0.00% … as the number × 100 needs, at most 4 decimals; with % the text's own decimals", async () => {
  const scope = createExcelContext();
  const values = [0.15, 0.155, 0.1234, 1, 0.000001, 0.0000123, 0.5];
  const sheet = XLSX.utils.aoa_to_sheet([["名称", "比例"], ...values.map((value, i) => [`r${i}`, value])]);
  values.forEach((value, i) => { sheet[`B${i + 2}`].z = "0%"; });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "S");
  importXlsxSheet(scope.context, scope.evaluate, XLSX.write(book, { type: "array", bookType: "xlsx" }), "S");
  assert.equal(scope.evaluate("state.numberFormatHints.比例"), "percent");
  scope.evaluate(v404Change([{ index: 6, field: "比例", value: "12.50%" }]));
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const [file] = await downloads();
  const formats = v408Sheet(file.bytes).cells.filter(([address]) => /^B[2-8]$/.test(address)).map(([, t, v, z]) => [v, z]);
  assert.deepEqual(formats, [[0.15, "0%"], [0.155, "0.0%"], [0.1234, "0.00%"], [1, "0%"], [0.000001, "0.0000%"], [0.0000123, "0.0000%"], [0.125, "0.00%"]]);
  const sheetBack = XLSX.read(file.bytes, { type: "buffer", cellNF: true }).Sheets.Sheet1;
  assert.deepEqual(["B2", "B3", "B4", "B5"].map((address) => XLSX.SSF.format(sheetBack[address].z, sheetBack[address].v)), ["15%", "15.5%", "12.34%", "100%"]);
});

test("v4.0.0 ⑧b (spec 6.2): the change list writes （空值） for a cell changed to blank, as for a blank original; English (Blank)", async () => {
  const scope = await importCsvFile(V408_TABLE, "订单.csv");
  scope.evaluate(v404Change([{ index: 0, field: "备注", value: "" }, { index: 2, field: "备注", value: "x" }]));
  assert.deepEqual(v403(scope, "listEditChanges()"), [[2, "备注", "a", "（空值）", "改了这一格（手动）"], [4, "备注", "（空值）", "x", "改了这一格（手动）"]]);
  const downloads = v408Downloads(scope);
  scope.evaluate("exportEditChanges()");
  assert.deepEqual(v408Csv((await downloads())[0])[1], ["2", "备注", "a", "（空值）", "改了这一格（手动）"]);
  switchLanguage(scope, "en");
  assert.deepEqual(v403(scope, "listEditChanges()")[0], [2, "备注", "a", "(Blank)", "Cell changed (by hand)"]);
});

test("v4.0.0 ⑧b: above about 5 MB 正在生成… says 大表要几秒。; 5 MB and under as before; English; the estimate's 5 MB edge", async () => {
  const scope = await importCsvFile(V408_TABLE, "订单.csv");
  const fake = (text) => `estimateCleanedXlsxBytes({ fields: ["f"], cells: Array.from({ length: 1000 }, () => [${JSON.stringify(text)}]) })`;
  // 1,000 cells of 20,931 letters are 5,242,750 bytes, of 20,932 letters 5,243,000; 5 MB is 5,242,880.
  assert.deepEqual([scope.evaluate(fake("a".repeat(20931))), scope.evaluate(fake("a".repeat(20932)))], [5242750, 5243000]);
  const downloads = v408Downloads(scope);
  for (const [bytes, said] of [[5242880, "正在生成…"], [5242881, "正在生成…大表要几秒。"]]) {
    scope.evaluate(`estimateCleanedXlsxBytes = () => ${bytes}`);
    scope.evaluate('exportCleanedTable("xlsx")');
    assert.deepEqual(v408Status(scope), [said, "inline-status loading"]);
    if (bytes > 5242880) {
      switchLanguage(scope, "en");
      assert.equal(v408Status(scope)[0], "Creating the file… A large table takes a few seconds.");
      switchLanguage(scope, "zh");
    }
    await v408Frame();
  }
  assert.equal((await downloads()).length, 2);
});

test("v4.0.0 ⑧b: a percent column's width by its largest number as shown (100.0000% wider than 51.2345% of the same format); full-width digits counted for the 15 digits", async () => {
  const scope = createExcelContext();
  const sheet = XLSX.utils.aoa_to_sheet([["n", "p"], ["a", 0.512345], ["b", 0.99999999]]);
  ["B2", "B3"].forEach((address) => { sheet[address].z = "0%"; });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "S");
  importXlsxSheet(scope.context, scope.evaluate, XLSX.write(book, { type: "array", bookType: "xlsx" }), "S");
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const [file] = await downloads();
  const back = XLSX.read(file.bytes, { type: "buffer", cellNF: true }).Sheets.Sheet1;
  // Both 0.0000%: 51.2345% (8) and 100.0000% (9, the larger of the same magnitude): 9 + 2.
  assert.deepEqual(["B2", "B3"].map((address) => XLSX.SSF.format(back[address].z, back[address].v)), ["51.2345%", "100.0000%"]);
  assert.deepEqual(v408bWidths(file.bytes), [8, 11]);
  // Full-width digits: 17 of them are text, 3 a number.
  const wide = await importCsvFile("编号,金额\nA1,１２３４５６７８９０１２３４５６７\nA2,１２３\nA3,４５\n", "全角.csv");
  assert.equal(wide.evaluate('getFieldProfile("金额").typeKey'), "numeric");
  const more = v408Downloads(wide);
  wide.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const cells = v408Sheet((await more())[0].bytes).cells.filter(([address]) => /^B[2-4]$/.test(address)).map(([, t, v]) => [t, v]);
  assert.deepEqual(cells, [["s", "１２３４５６７８９０１２３４５６７"], ["n", 123], ["n", 45]]);
});
const v41iFocus = (page) => v400Json(page, "__focused").at(-1);
const v41iDay = (page) => page.evaluate("formatReportFileDate(new Date())");

test("v4.1.0 ⑧ (spec 1.4): CSV / Excel only chooses the format: the name follows, nothing is downloaded; another file starts with Excel again", async () => {
  const page = await v41iPage();
  const day = v41iDay(page);
  const shown = () => [textOf(page, "cleanedExportFile"), ...v400Json(page, "[dom.exportFormatCsv.checked, dom.exportFormatXlsx.checked]")];
  assert.deepEqual(shown(), [`订单_整理好的表_${day}.xlsx`, false, true]);
  page.fire("exportFormatCsv", "change", {});
  assert.deepEqual(shown(), [`订单_整理好的表_${day}.csv`, true, false]);
  assert.deepEqual(page.downloads, []);
  page.fire("exportCleaned", "click", {});
  assert.deepEqual(page.downloads, [`订单_整理好的表_${day}.csv`]);
  // A change or the other language keeps the choice; another import does not.
  page.evaluate(v404Change([{ index: 0, field: "金额", value: "1" }]));
  switchLanguage(page, "en");
  assert.deepEqual(shown(), [`订单_cleaned_${day}.csv`, true, false]);
  switchLanguage(page, "zh");
  put(page.context, "__file", v410File("另一份.csv", "a,b\n1,2\n"));
  await page.evaluate("parseDataFile(__file)");
  assert.deepEqual(shown(), [`另一份_整理好的表_${day}.xlsx`, false, true]);
});

test("v4.1.0 ⑧ (R21): a change list of more than 200,000 lines is said in the panel; 200,000 is not", async () => {
  const page = await v41iPage();
  page.evaluate(v404Change([{ index: 0, field: "金额", value: "1" }]));
  const said = (count) => {
    page.evaluate(`countEditChanges = () => ${count}; updateExportButtons()`);
    return [textOf(page, "changesExportCount"), textOf(page, "changesExportNote")];
  };
  assert.deepEqual(said(200000), ["200,000 处改动，每处一行", ""]);
  assert.deepEqual(said(200001), ["200,001 处改动，每处一行", "行数很多，Excel 打开会比较慢。"]);
  switchLanguage(page, "en");
  assert.deepEqual(said(200001), ["200,001 changes, one line each", "There are many lines; Excel may open the file slowly."]);
});

test("v4.1.0 ⑧ (spec 1.4): 先导出整理好的表 before another file and 导出改动清单 under the list download at once, the panel closed", async () => {
  const page = await v41iPage();
  const day = v41iDay(page);
  page.evaluate(v404Change([{ index: 0, field: "金额", value: "8" }]));
  page.fire("dataChangeExport", "click", { at: new Date(2001, 1, 3) });
  assert.deepEqual([page.downloads.splice(0), page.evaluate("state.exportPanel")], [[`订单_改动清单_${day}.csv`], null]);
  page.evaluate("askBeforeReplacing(); exportBeforeLeaving()");
  assert.deepEqual([page.downloads.splice(0), page.evaluate("state.exportPanel")], [[`订单_整理好的表_${day}.csv`], null]);
});

// ---- The export panel under 导出 in the top bar ----

const V424_GONE_IDS = ["exportSection", "exportSectionTitle", "checkupExportReport", "dataExportCleaned", "cleanedExportAfter", "cleanedExportNote", "cleanedExportFormatNote", "changesExportAfter",
  "exportFiles", "exportConfirm", "exportConfirmTitle", "exportConfirmFile", "exportConfirmNote", "exportConfirmWarning", "exportConfirmCancel", "exportConfirmDownload", "dataExportStatus"];
const v424Panel = (page) => v400Json(page, '[Boolean(state.exportPanel), !dom.exportPanel.classList.contains("hidden")]');
const v424Sizes = (page) => ["cleanedExportCount", "changesExportCount"].map((id) => textOf(page, id));

test("v4.2.0 ④ (spec 6): the panel's markup: three files, each with its name, 下载 and its own line; 导出 at the end of the top bar; the English", () => {
  const html = indexHtmlSource();
  const header = html.slice(html.indexOf('<header class="app-header">'), html.indexOf("</header>"));
  assert.match(header, /<button id="exportOpen" class="export-open" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="exportPanel">导出<\/button>\s*<\/div>\s*<\/div>\s*$/);
  const panel = html.slice(html.indexOf('<div id="exportBackdrop"'), html.indexOf('<div id="leaveDialog"')).replace(/>\s+</g, "><").replace(/<svg.*?<\/svg>/g, "").trim();
  const item = (title, name, middle, file, status, id, secondary) => `<section class="export-item"><div class="export-words"><h3 id="${title}">${name}</h3>${middle}<p id="${file}" class="export-file"></p><p id="${status}" class="inline-status" aria-live="polite"></p></div><button id="${id}"${secondary ? ' class="secondary-button"' : ""} type="button" aria-labelledby="${id} ${title}" disabled>下载</button></section>`;
  assert.equal(panel, '<div id="exportBackdrop" class="field-type-backdrop" hidden></div><div id="exportPanel" class="export-panel hidden" role="dialog" aria-labelledby="exportPanelTitle" tabindex="-1">'
    + '<div class="export-panel-head"><h2 id="exportPanelTitle">导出</h2><button id="exportPanelClose" class="icon-button" type="button" aria-label="关闭"></button></div>'
    + item("cleanedExportTitle", "整理好的表", '<p id="cleanedExportCount"></p><p id="cleanedExportDataOnly"></p><div class="export-format" role="radiogroup" aria-label="文件格式"><label><input id="exportFormatXlsx" type="radio" name="exportFormat" value="xlsx" checked><span>Excel</span></label><label><input id="exportFormatCsv" type="radio" name="exportFormat" value="csv"><span>CSV</span></label></div><p id="cleanedExportQuotes"></p>', "cleanedExportFile", "cleanedExportStatus", "exportCleaned", false)
    + item("changesExportTitle", "改动清单", '<p id="changesExportCount"></p><p id="changesExportNote"></p>', "changesExportFile", "changesExportStatus", "exportEditChanges", true)
    + item("reportExportTitle", "体检报告", "<p>查出了什么、改了什么、还剩什么</p>", "reportExportFile", "reportExportStatus", "exportHtmlReport", true)
    + '<p class="export-foot">文件在浏览器里生成，不上传；原来的文件不会变。</p></div>');
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual(Object.keys(english).filter((key) => key.startsWith("export.")).map((key) => english[key]), ["Export", "Close", "Cleaned table", "File format", "Change list", "Checkup report", "What was found, what was changed and what is left", "Download",
    "The files are created in this browser and nothing is uploaded; the original file is not changed."]);
});

test("v4.2.0 ④ (spec 6.3, 6.6): the export page, the box under 下载…, the checkup's and the table's export buttons are gone; the three exports elsewhere stay", () => {
  const html = indexHtmlSource();
  const code = [...APP_PAGE_FILES, "edits.js", "rules.js", "importer.js", "report.js", "script.js", "quality.js", "stats.js", "format.js"].map(repoFile).join("\n");
  for (const id of V424_GONE_IDS) {
    assert.ok(!html.includes(`"${id}"`), id);
    assert.doesNotMatch(code, new RegExp(`["'#]${id}["']|\\bdom\\.${id}\\b`), id);
  }
  assert.doesNotMatch(code + repoFile("style.css"), /[eE]xportConfirm|export-confirm|openCleanedExport|exportAnalysisReport|data-export-option/);
  for (const id of ["dataChangeExport", "problemRowsExport", "leaveDialogExport"]) assert.ok(html.includes(`id="${id}"`), id);
  assert.deepEqual([...html.matchAll(/class="nav-new-analysis /g)].length, 1);
});

test("v4.2.0 ④ style: the panel is 392 px with a border and no shadow, a sheet when narrow, not printed; 导出 only with a table open; four links across a phone", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const rule = (selector) => { const at = css.indexOf(`\n${selector} {`); assert.ok(at >= 0, selector); return css.slice(at, css.indexOf("}", at)); };
  assert.match(rule(".export-panel"), /position: fixed;[\s\S]*width: 392px;[\s\S]*overflow-y: auto;[\s\S]*border: 1px solid var\(--card-border\);/);
  for (const [, selector, body] of css.matchAll(/([^{}]*export-(?:panel|item|foot)[^{}]*)\{([^{}]*)\}/g)) assert.doesNotMatch(body, /box-shadow/, selector);
  assert.match(rule(".export-panel.is-sheet"), /right: 0;\n  bottom: 0;\n  left: 0;\n  width: 100%;/);
  assert.match(rule(".export-panel.hidden"), /display: none;/);
  assert.match(css, /\n\.module-nav,\n\.export-open,\n\.topbar-file-name \{\n  display: none;/);
  assert.match(rule("body.has-results .export-open"), /display: inline-flex;/);
  assert.match(css.slice(css.indexOf("@media print {")), /\n  \.export-panel,\n[\s\S]*?display: none !important;/);
  const phone = css.slice(css.indexOf("@media (max-width: 640px) {"));
  assert.match(phone, /body\.has-results \.module-nav a \{\n    flex: 1 1 auto;\n    justify-content: center;\n    min-height: 44px;/);
  assert.doesNotMatch(phone, /\.header-actions[^{}]*\{\s*display: none;/);
});

test("v4.2.0 ④ (spec 6.1, 6.5): 导出 opens and closes the panel; Esc, the close button and a press outside close it and 导出 has the focus; the focus leaving does not", async () => {
  const page = await v41iPage();
  const expanded = [];
  page.elements.get("exportOpen").setAttribute = (name, value) => { if (name === "aria-expanded") expanded.push(value); };
  const open = () => { page.fire("exportOpen", "click", {}); assert.deepEqual([v424Panel(page), v41iFocus(page), expanded.at(-1)], [[true, true], "exportPanel", "true"]); };
  const closed = (how) => assert.deepEqual([v424Panel(page), expanded.at(-1)], [[false, false], "false"], how);
  open();
  page.fire("exportOpen", "click", {});
  closed("pressed again");
  assert.equal(v41iFocus(page), "exportOpen");
  let stopped = 0;
  for (const from of ["exportPanel", "exportOpen"]) {
    open();
    page.fire(from, "keydown", { key: "Enter", preventDefault() { throw new Error("taken"); } });
    assert.deepEqual(v424Panel(page), [true, true]);
    page.fire(from, "keydown", { key: "Escape", preventDefault() { stopped += 1; } });
    closed(`Esc on ${from}`);
    assert.equal(v41iFocus(page), "exportOpen");
  }
  assert.equal(stopped, 2);
  page.fire("exportOpen", "keydown", { key: "Escape", preventDefault() { throw new Error("closed already"); } });
  open();
  page.fire("exportPanelClose", "click", {});
  closed("the close button");
  // A press in the panel or on 导出 is not outside; the focus elsewhere changes nothing.
  open();
  put(page.context, "__inside", { closest: (selector) => (/#exportPanel\b.*#exportOpen\b/.test(selector) ? {} : null) });
  put(page.context, "__away", { closest: () => null });
  page.evaluate("handleExportPanelOutside({ target: __inside }); returnExportFocus(); document.activeElement = dom.dataTable; updateExportButtons()");
  assert.deepEqual(v424Panel(page), [true, true]);
  // Outside: closed; 导出 has the focus once the press ends, unless what was pressed took it.
  const focusedBefore = page.evaluate("__focused.length");
  page.evaluate("handleExportPanelOutside({ target: __away }); document.activeElement = document.body");
  closed("outside");
  assert.equal(page.evaluate("__focused.length"), focusedBefore);
  page.evaluate("returnExportFocus()");
  assert.deepEqual([page.evaluate("__focused.length"), v41iFocus(page)], [focusedBefore + 1, "exportOpen"]);
  page.evaluate("document.activeElement = document.body; returnExportFocus()");
  assert.equal(page.evaluate("__focused.length"), focusedBefore + 1, "once a press");
  open();
  const taken = page.evaluate("__focused.length");
  page.evaluate("handleExportPanelOutside({ target: __away }); document.activeElement = dom.dataTable; returnExportFocus()");
  assert.equal(page.evaluate("__focused.length"), taken);
});

test("v4.2.0 ④ (spec 6.3, 6.7): 下载 makes the file at once, the panel stays and the file's own line says so; a failure is said there too", async () => {
  for (const [language, started, failed] of [["zh", "已开始下载", "导出失败：坏了"], ["en", "The download has started.", "The export failed: 坏了"]]) {
    const page = await v41iPage({ language });
    page.evaluate(v404Change([{ index: 0, field: "金额", value: "301" }]));
    page.fire("exportOpen", "click", {});
    const day = v41iDay(page);
    const names = language === "zh" ? [`订单_整理好的表_${day}.xlsx`, `订单_改动清单_${day}.csv`, `订单_体检报告_${day}.html`] : [`订单_cleaned_${day}.xlsx`, `订单_changes_${day}.csv`, `订单_checkup-report_${day}.html`];
    assert.deepEqual(["cleanedExportFile", "changesExportFile", "reportExportFile"].map((id) => textOf(page, id)), names);
    const lines = () => ["cleaned", "changes", "report"].map((file) => v408Status(page, file)[0]);
    const status = textOf(page, "statusPanel");
    for (const [position, id] of ["exportCleaned", "exportEditChanges", "exportHtmlReport"].entries()) {
      page.fire(id, "click", {});
      await v408Frame();
      assert.deepEqual([page.downloads.splice(0), v424Panel(page)], [[names[position]], [true, true]]);
      assert.deepEqual(lines(), [0, 1, 2].map((at) => (at <= position ? started : "")));
    }
    assert.equal(textOf(page, "statusPanel"), status, "nothing over the page");
    // Opened again: the lines are empty.
    page.evaluate("closeExportPanel(); toggleExportPanel()");
    assert.deepEqual(lines(), ["", "", ""]);
    page.evaluate('downloadUtf8TextFile = () => { throw new Error("坏了"); }; downloadBinaryFile = downloadUtf8TextFile');
    for (const id of ["exportCleaned", "exportEditChanges", "exportHtmlReport"]) page.fire(id, "click", {});
    await v408Frame();
    assert.deepEqual(["cleaned", "changes", "report"].map((file) => v408Status(page, file)), Array(3).fill([failed, "inline-status error"]));
    assert.equal(page.evaluate("dom.exportCleaned.disabled"), false);
    page.evaluate('setExportFormat("csv")');
    assert.deepEqual(lines(), ["", failed, failed], "another format is another file");
  }
});

test("v4.2.0 ④ (spec 6.4): the open panel's numbers follow a change, an undo, deleted rows and the language, also while changes wait and when the wait ends by itself", async () => {
  const page = await v41iPage();
  page.fire("exportOpen", "click", {});
  assert.deepEqual(v424Sizes(page), ["6 行 × 5 列", "还没有改动"]);
  assert.equal(page.evaluate("dom.exportEditChanges.disabled"), true);
  page.evaluate(v404Change([{ index: 0, field: "金额", value: "301" }]));
  assert.deepEqual(v424Sizes(page), ["6 行 × 5 列", "1 处改动，每处一行"]);
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  assert.deepEqual(v424Sizes(page), ["5 行 × 5 列，删掉了 1 行", "2 处改动，每处一行"]);
  page.evaluate('__deleteRepeats()');
  assert.deepEqual(v424Sizes(page), ["4 行 × 5 列，删掉了 2 行", "3 处改动，每处一行"]);
  switchLanguage(page, "en");
  assert.deepEqual(v424Sizes(page), ["4 rows × 5 columns, 2 rows deleted", "3 changes, one line each"]);
  switchLanguage(page, "zh");
  page.evaluate('undoTableStep(); undoTableStep()');
  assert.deepEqual(v424Sizes(page), ["6 行 × 5 列", "1 处改动，每处一行"]);
  // Waiting: the change list is of now, the table of the last check.
  page.evaluate("shouldBatchEdits = () => true");
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [1, 2] })');
  assert.equal(page.evaluate("Boolean(state.recheckPending)"), true);
  assert.deepEqual(v424Sizes(page), ["6 行 × 5 列", "3 处改动，每处一行"]);
  switchLanguage(page, "en");
  assert.deepEqual(v424Sizes(page), ["6 rows × 5 columns", "3 changes, one line each"]);
  switchLanguage(page, "zh");
  page.evaluate(v404Change([{ index: 3, field: "城市", value: "广州" }]));
  assert.equal(v424Sizes(page)[1], "4 处改动，每处一行", "a second change while waiting");
  page.evaluate("undoTableStep(); undoTableStep()");
  assert.equal(page.evaluate("state.recheckPending"), null, "the wait ended by itself");
  assert.deepEqual(v424Sizes(page), ["6 行 × 5 列", "1 处改动，每处一行"]);
  assert.deepEqual(v424Panel(page), [true, true]);
});

test("v4.2.0 ④ (spec 6.4): changes that wait are checked first, then the panel opens with the numbers of now", async () => {
  const page = await v41iPage();
  page.evaluate('shouldBatchEdits = () => true; applyTableStep({ kind: "deleteRows", rows: [0] })');
  assert.ok(page.evaluate("Boolean(state.recheckPending)"));
  page.fire("exportOpen", "click", {});
  assert.equal(page.evaluate("state.exportPanel"), null);
  await v408Frame();
  assert.deepEqual([page.evaluate("state.recheckPending"), v424Panel(page), v424Sizes(page)], [null, [true, true], ["5 行 × 5 列，删掉了 1 行", "1 处改动，每处一行"]]);
});

test("v4.2.0 ④ (spec 6.2): below 700 px the panel is a sheet with the rest of the page inert; closing gives back exactly what it took; the other width closes it", async () => {
  const page = await v41iPage();
  page.evaluate('var __narrow = true; isNarrowSheet = () => __narrow; var __a = { tagName: "MAIN", inert: false }, __b = { tagName: "ASIDE", inert: true }, __s = { tagName: "SCRIPT", inert: false }; document.body.children = [__a, __b, __s, dom.exportPanel, dom.exportBackdrop]; dom.exportPanel.inert = false; dom.exportBackdrop.inert = false');
  const inert = () => v400Json(page, "[__a.inert, __b.inert, __s.inert, dom.exportPanel.inert, dom.exportBackdrop.inert, dom.exportBackdrop.hidden, dom.exportPanel.classList.contains('is-sheet')]");
  page.fire("exportOpen", "click", {});
  assert.deepEqual(inert(), [true, true, false, false, false, false, true]);
  page.evaluate("handleExportPanelResize()");
  assert.deepEqual(v424Panel(page), [true, true]);
  page.evaluate("__narrow = false; handleExportPanelResize()");
  assert.deepEqual(v424Panel(page), [false, false]);
  assert.deepEqual(inert().slice(0, 6), [false, true, false, false, false, true]);
  page.fire("exportOpen", "click", {});
  assert.deepEqual(inert(), [false, true, false, false, false, true, false]);
});

test("v4.2.0 ④: another file or 换一个文件 closes the panel; without a table it does not open", async () => {
  const page = await v41iPage();
  page.fire("exportOpen", "click", {});
  page.evaluate("showUploadPage()");
  assert.deepEqual(v424Panel(page), [false, false]);
  page.evaluate("returnToAnalysis(); openExportPanel()");
  assert.deepEqual(v424Panel(page), [true, true]);
  put(page.context, "__file", v410File("另一份.csv", "a,b\n1,2\n"));
  await page.evaluate("parseDataFile(__file)");
  assert.deepEqual([v424Panel(page), v424Sizes(page)], [[false, false], ["1 行 × 2 列", "还没有改动"]]);
  const empty = createScriptContext();
  empty.evaluate("openExportPanel()");
  assert.equal(empty.evaluate("state.exportPanel"), null);
});

test("v4.2.0 review R1: the report has the sentence of the total rows for it too", async () => {
  const scope = await v42rSample();
  assert.match(reportOf(scope).html, /这些数里算进了 1 行像是合计的行（第 44 行）。/);
  scope.evaluate(V42R_DELETE_6);
  assert.deepEqual(reportOf(scope).report.totalsCounted, { count: 1, lines: [44] });
  assert.match(reportOf(scope).html, /这些数里算进了 1 行像是合计的行（第 44 行）。/);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [41] })');
  assert.equal(reportOf(scope).report.totalsCounted, null);
  assert.doesNotMatch(reportOf(scope).html, /像是合计的行/);
});

test("v4.2.0 review R1 (v4.3.0 口径二 4): a kept total row is always in the cleaned table, whatever the rows above it are, and the panel says nothing about it", async () => {
  const scope = await v42rSample();
  const written = () => scope.evaluate("buildCleanedTable().rows.includes(state.rows[41])");
  assert.equal(scope.evaluate("dom.cleanedExportTotals"), undefined);
  assert.equal(textOf(scope, "cleanedExportCount"), "42 行 × 9 列");
  scope.evaluate("__keepTotals()");
  assert.deepEqual([written(), textOf(scope, "cleanedExportCount")], [true, "42 行 × 9 列"]);
  scope.evaluate(V42R_DELETE_6);
  assert.deepEqual([written(), textOf(scope, "cleanedExportCount")], [true, "41 行 × 9 列，删掉了 1 行"]);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [41] })');
  assert.deepEqual([written(), textOf(scope, "cleanedExportCount")], [false, "40 行 × 9 列，删掉了 2 行"]);
});

test("v4.2.0 review R3: the export panel's rows are those of the file when a column goes or comes back while changes wait", async () => {
  // Rows 1 and 2 have only a, rows 3 to 5 only b.
  const scope = await importCsvFile("a,b,c,d\nx,,,\ny,,,\n,p,,\n,q,,\n,r,,\nm,n,o,o\nm2,n2,o2,o\n", "t.csv");
  const same = (how) => {
    const [columns, rows, blank] = v403(scope, "(({ fields, rows, blankRows }) => [fields.length, rows.length, blankRows])(buildCleanedTable())");
    assert.equal(textOf(scope, "cleanedExportCount"), `${rows} 行 × ${columns} 列${blank ? `，全空的 ${blank} 行没有写出` : ""}`, how);
    return blank;
  };
  scope.evaluate("shouldBatchEdits = () => true; openExportPanel()");
  assert.equal(same("imported"), 0);
  scope.evaluate('applyTableStep({ kind: "dropField", field: "a" })');
  assert.equal(same("waiting"), 0);
  scope.evaluate("recheckPendingChanges()");
  assert.equal(same("a removed"), 2);
  // As many columns as before, others.
  scope.evaluate('applyTableStep({ kind: "restoreField", field: "a" }); applyTableStep({ kind: "dropField", field: "b" })');
  assert.equal(same("waiting again"), 2);
  scope.evaluate("recheckPendingChanges()");
  assert.equal(same("b removed, a back"), 3);
});

test("v4.2.0 review R4: under the cleaned table of an Excel file: only the data is carried over; not for a CSV", async () => {
  const words = ["只有数据，Excel 里原来的颜色、公式和列宽不会带过来。", "Only the data: the colors, formulas and column widths of the original Excel file are not carried over."];
  const excel = await importRepoFile("tests/fixtures/stage3/en-formula-errors.xlsx");
  assert.equal(textOf(excel, "cleanedExportDataOnly"), words[0]);
  excel.evaluate('setExportFormat("csv")');
  assert.equal(textOf(excel, "cleanedExportDataOnly"), words[0], "whatever the format");
  switchLanguage(excel, "en");
  assert.equal(textOf(excel, "cleanedExportDataOnly"), words[1]);
  excel.evaluate('state.sourceFileName = "OLD.XLS"; updateExportButtons()');
  assert.equal(textOf(excel, "cleanedExportDataOnly"), words[1]);
  const csv = await v42rSample();
  assert.equal(textOf(csv, "cleanedExportDataOnly"), "");
  csv.evaluate('state.sourceFileName = "a.xlsx.csv"; updateExportButtons()');
  assert.equal(textOf(csv, "cleanedExportDataOnly"), "");
});

test("v4.2.0 review R6: a change while the Excel file is made: no file, and it is said, as a warning", async () => {
  const scope = await importCsvFile(V408_TABLE, "订单.csv");
  const downloads = v408Downloads(scope);
  const changes = [v404Change([{ index: 0, field: "备注", value: "r" }]), "undoTableStep()", '__deleteRepeats()', 'changeFieldType("备注", "ignore")'];
  for (const change of changes) {
    scope.evaluate('exportCleanedTable("xlsx")');
    scope.evaluate(change);
    await v408Frame();
    assert.deepEqual([(await downloads()).length, ...v408Status(scope)], [0, "表刚刚改过，这次没有下载。请再点一次“下载”。", "inline-status warning"], change);
  }
  switchLanguage(scope, "en");
  assert.equal(v408Status(scope)[0], "The table has just changed, so nothing was downloaded. Press Download again.");
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  assert.deepEqual([(await downloads()).length, v408Status(scope)[0]], [1, "The download has started."]);
  // Another file meanwhile: nothing is said of the one before.
  scope.evaluate('exportCleanedTable("xlsx")');
  commitRows(scope, ["a"], [{ a: "1" }], "n.csv");
  await v408Frame();
  assert.deepEqual([(await downloads()).length, v408Status(scope)[0]], [1, ""]);
});

test("v4.2.0 review R7: the second click of a double click downloads nothing more; a key and a later click do", async () => {
  const page = await v41iPage();
  page.evaluate(v404Change([{ index: 0, field: "金额", value: "301" }]));
  page.evaluate('setExportFormat("csv")');
  for (const id of ["exportCleaned", "exportEditChanges", "exportHtmlReport"]) {
    const files = (detail) => { page.fire(id, "click", { detail }); return page.downloads.splice(0).length; };
    assert.deepEqual([files(1), files(2), files(3), files(1), files(0)], [1, 0, 0, 1, 1], id);
  }
});

// ---- What a CSV puts in front of some cells ----
const quotesOf = (scope) => textOf(scope, "cleanedExportQuotes");
// The cells of the cleaned CSV that differ from the table's by a ' in front, read back from the file's text.
const writtenQuotes = (scope) => {
  const { fields, cells, content } = JSON.parse(scope.evaluate("(() => { const table = buildCleanedTable(); return JSON.stringify({ ...table, rows: 0, content: buildCleanedCsvContent(table) }); })()"));
  const written = Papa.parse(content).data;
  assert.equal(written.length, cells.length + 1);
  return [fields, ...cells].flatMap((row, line) => row.filter((text, col) => {
    if (written[line][col] === text) return false;
    assert.equal(written[line][col], `'${text}`);
    return true;
  })).length;
};

test("v4.3.0 (口径四) CSV chosen in the open panel: how many cells get a ' in front, as many as the file has; not for Excel, not when none does", async () => {
  const scope = await importCsvFile("编号,=公式,备注\n1,=1+1,-x\n2,-5,+3.5\n3,@a,  =2\n4,+,a-b\n5,-2200元,-\n", "a.csv");
  assert.equal(quotesOf(scope), "");
  scope.evaluate("openExportPanel()");
  assert.equal(quotesOf(scope), "", "Excel");
  scope.evaluate('setExportFormat("csv")');
  const count = writtenQuotes(scope);
  assert.equal(count, 7);
  assert.equal(quotesOf(scope), `有 ${count} 格以 = + - @ 开头，前面会加一个 '，免得 Excel 当成公式。`);
  switchLanguage(scope, "en");
  assert.equal(quotesOf(scope), `${count} cells start with = + - @. Each gets a ' in front, so Excel does not read it as a formula.`);
  scope.evaluate('setExportFormat("xlsx")');
  assert.equal(quotesOf(scope), "");
  assert.deepEqual([scope.evaluate("formatCsvQuotedCells(1)"), scope.evaluate("formatCsvQuotedCells(1234)").slice(0, 11)], ["1 cell starts with = + - @. It gets a ' in front, so Excel does not read it as a formula.", "1,234 cells"]);
  const none = await importCsvFile("编号,金额\n1,-5\n2,+3\n3,a=b\n", "a.csv");
  none.evaluate('setExportFormat("csv"); openExportPanel()');
  assert.deepEqual([quotesOf(none), writtenQuotes(none)], ["", 0]);
});

test("v4.3.0 (口径四) the cells are those of the file: changed, deleted, removed and blank rows as it writes them", async () => {
  const scope = await importCsvFile("编号,金额,备注\n1,10,=a\n2,20,=b\n3,30,ok\n4,40,@c\n", "a.csv");
  scope.evaluate('setExportFormat("csv")');
  const shown = () => {
    scope.evaluate("openExportPanel()");
    const text = quotesOf(scope);
    scope.evaluate("closeExportPanel()");
    const count = writtenQuotes(scope);
    assert.equal(text, count ? scope.evaluate(`formatCsvQuotedCells(${count})`) : "");
    return count;
  };
  assert.equal(shown(), 3);
  scope.evaluate(v404Change([{ index: 2, field: "备注", value: "=d" }]));
  assert.equal(shown(), 4);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  assert.equal(shown(), 3);
  scope.evaluate("undoTableStep()");
  assert.equal(shown(), 4);
  scope.evaluate('applyTableStep({ kind: "dropField", field: "备注" })');
  assert.equal(shown(), 0);
});

test("v4.3.0 (口径四) the cells are counted when the panel opens with CSV or CSV is chosen, once a version; never on a refresh", async () => {
  const scope = await importCsvFile("编号,备注\n1,=a\n2,b\n3,c\n", "a.csv");
  scope.evaluate("var __reads = 0; const __needs = needsCsvQuote; needsCsvQuote = (text) => { __reads += 1; return __needs(text); }");
  const reads = () => scope.evaluate("(() => { const n = __reads; __reads = 0; return n; })()");
  scope.evaluate('setExportFormat("csv")');
  scope.evaluate(v404Change([{ index: 1, field: "备注", value: "=b" }]));
  scope.evaluate("updateExportButtons()");
  assert.equal(reads(), 0, "the panel is closed");
  scope.evaluate("openExportPanel()");
  assert.equal(reads(), 8);
  assert.ok(quotesOf(scope).startsWith("有 2 格"));
  scope.evaluate('updateExportButtons(); setExportFormat("xlsx"); setExportFormat("csv"); closeExportPanel(); openExportPanel()');
  assert.equal(reads(), 0, "the same table");
  scope.evaluate("closeExportPanel()");
  scope.evaluate("undoTableStep()");
  assert.equal(reads(), 0);
  scope.evaluate('setExportFormat("xlsx"); openExportPanel()');
  assert.equal(reads(), 0, "Excel");
  scope.evaluate('setExportFormat("csv")');
  assert.equal(reads(), 8);
  assert.ok(quotesOf(scope).startsWith("有 1 格"));
});

test("v4.3.0 (口径四) the count goes with the columns written, also when one is removed or put back while changes wait", async () => {
  const scope = await importCsvFile("a,b,c\n1,=x,x\n2,=y,y\n3,z,=z\n", "t.csv");
  const same = () => {
    const count = writtenQuotes(scope);
    assert.equal(quotesOf(scope), scope.evaluate(`formatCsvQuotedCells(${count})`));
    return count;
  };
  scope.evaluate('shouldBatchEdits = () => true; setExportFormat("csv"); openExportPanel()');
  assert.equal(same(), 3);
  scope.evaluate('applyTableStep({ kind: "dropField", field: "b" })');
  assert.equal(same(), 3);
  scope.evaluate("recheckPendingChanges()");
  assert.equal(same(), 1);
  scope.evaluate('applyTableStep({ kind: "restoreField", field: "b" }); applyTableStep({ kind: "dropField", field: "c" })');
  assert.equal(same(), 1);
  scope.evaluate("recheckPendingChanges()");
  assert.equal(same(), 2);
});

test("v4.3.0 (口径四) which texts get a ' in front of them: a formula's start, spaces, tabs and returns before it too, any tab or return at the start; not a number", async () => {
  const scope = await v42rSample();
  const quoted = (texts) => v403(scope, `${JSON.stringify(texts)}.filter((text) => needsCsvQuote(text))`);
  const yes = ["=1+1", "+x", "-x", "@a", " =1", "  @a", "\t=1", "\r-x", "\tabc", "\r1", " \t=1", "---", "-abc", " -", "- ", " --", "-- ", "+", "++", "=", "@", "-2200元", "\t-"];
  const no = ["", "-", "--", "a", " a", "1", "-5", "+3.5", "-1,200", "-5%", " -5", "a=1", "'=1", "\n=1", "\u3000=1"];
  // A cell that is just - or -- is written as it is, so what was kept leaves as it is (tried in Excel by the user).
  assert.deepEqual(quoted([...yes, ...no]), yes);
  assert.deepEqual(v403(scope, `${JSON.stringify([...yes, ...no])}.map(sanitizeCsvExportValue)`), [...yes.map((text) => `'${text}`), ...no]);
});

test("v4.3.0 (口径四) a lone - or -- is in every CSV as it is in the table: the cleaned table, the change list, the problem rows", async () => {
  const scope = await importCsvFile("编号,-,备注\n1,--,N/A\n2,-,N/A\n3,---,x\n4,7,x\n", "a.csv");
  assert.deepEqual(Papa.parse(scope.evaluate("buildCleanedCsvContent(buildCleanedTable())")).data, [["编号", "-", "备注"], ["1", "--", "N/A"], ["2", "-", "N/A"], ["3", "'---", "x"], ["4", "7", "x"]]);
  scope.evaluate(v404Change([{ index: 1, field: "-", value: "--" }]));
  assert.deepEqual(Papa.parse(scope.evaluate("buildEditChangesCsvContent()")).data[1].slice(0, 4), ["3", "-", "-", "--"]);
  const rows = scope.evaluate('buildProblemRowsCsvContent(listProblemRows(state.problemCategories.find((item) => item.kind === "placeholder" && item.key === "N/A")), state.fields)');
  assert.ok(rows.includes(",--,N/A") && !rows.includes("'--"), rows);
});

// ---- Numbers that start with 0, in the Excel file ----

const ZIP_TABLE = "城市,邮编\n波士顿,02139\n纽约,10001\n霍博肯,07030\n";
const exportNote = (scope, format = "xlsx") => {
  scope.evaluate(`setExportFormat("${format}"); openExportPanel()`);
  const text = textOf(scope, "cleanedExportQuotes");
  scope.evaluate("closeExportPanel()");
  return text;
};
// The cells of a column of the xlsx, read back: [t, v] of each written row under the name, null for a blank.
const xlsxColumn = (scope, field) => {
  const bytes = Buffer.from(scope.evaluate("writeCleanedXlsx(buildCleanedTable())"));
  const sheet = XLSX.read(bytes, { type: "buffer" }).Sheets.Sheet1;
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const at = Array.from({ length: range.e.c + 1 }, (_, c) => sheet[XLSX.utils.encode_cell({ r: 0, c })].v).indexOf(field);
  return Array.from({ length: range.e.r }, (_, r) => sheet[XLSX.utils.encode_cell({ r: r + 1, c: at })]).map((cell) => (cell ? [cell.t, cell.v] : null));
};
const asText = (...texts) => texts.map((text) => ["s", text]);
const asNumbers = (...numbers) => numbers.map((number) => ["n", number]);

test("a number column with numbers that start with 0 is text in the Excel file, every cell as in the table; the CSV, the type and the statistics are as before", async () => {
  const scope = await importCsvFile(ZIP_TABLE, "a.csv");
  assert.equal(scope.evaluate('getFieldProfile("邮编").typeKey'), "numeric");
  assert.deepEqual(xlsxColumn(scope, "邮编"), asText("02139", "10001", "07030"));
  assert.deepEqual(Papa.parse(scope.evaluate("buildCleanedCsvContent(buildCleanedTable())")).data.slice(1).map((row) => row[1]), ["02139", "10001", "07030"]);
  assert.equal(scope.evaluate('state.numericStats.find((item) => item.field === "邮编").sum'), 2139 + 10001 + 7030);
});

test("the same from an Excel file with the numbers as text; the file written reads back as it was", async () => {
  const sheet = XLSX.utils.aoa_to_sheet([["城市", "邮编", "人数"], ["波士顿", "02139", 5], ["纽约", "10001", 6], ["霍博肯", "07030", 7]]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "S");
  const scope = await importWorkbookFile(XLSX.write(book, { type: "array", bookType: "xlsx" }));
  assert.deepEqual([xlsxColumn(scope, "邮编"), xlsxColumn(scope, "人数")], [asText("02139", "10001", "07030"), asNumbers(5, 6, 7)]);
  const again = await importWorkbookFile(scope.evaluate("writeCleanedXlsx(buildCleanedTable())"));
  assert.deepEqual(v403(again, "state.rows"), v403(scope, "state.rows"));
  assert.deepEqual(xlsxColumn(again, "邮编"), asText("02139", "10001", "07030"));
});

test("which texts are numbers that start with 0: read as a number by the column, a digit after the 0; 0, 0.5, 0% and a text not read are none", async () => {
  // Each text in a column of plain numbers of its kind: the whole column is text, or none of it.
  const column = async (texts) => {
    const scope = await importCsvFile(`名,量\n${texts.map((text, i) => `n${i},"${text}"`).join("\n")}\n`, "a.csv");
    assert.equal(scope.evaluate('getFieldProfile("量").typeKey'), "numeric", texts.join());
    return { cells: xlsxColumn(scope, "量"), note: exportNote(scope) };
  };
  const plain = Array.from({ length: 9 }, (_, i) => String(i + 11));
  for (const text of ["02139", "001", "05.5", "-05", "00", "0,123", "05%", "$05", "(05)", " 07"]) {
    const { cells, note } = await column([text, ...plain]);
    assert.deepEqual(cells, asText(text, ...plain), text);
    assert.ok(note.startsWith("「量」里有以 0 开头的数"), text);
  }
  const wide = ["０２１３９", ...Array.from({ length: 9 }, () => "１２")];
  assert.deepEqual((await column(wide)).cells, asText(...wide));
  assert.deepEqual((await column(["05kg", ...plain.map((text) => `${text}kg`)])).cells, asText("05kg", ...plain.map((text) => `${text}kg`)));
  for (const text of ["0", "-0", "0.5", "0.05", ".05", "0%", "0.05%", "100", "10.05", "1,005", "1e05", "0kg"]) {
    const { cells, note } = await column([text, ...(text === "0kg" ? plain.map((item) => `${item}kg`) : plain)]);
    assert.ok(cells.every(([type]) => type === "n"), `${text}: ${JSON.stringify(cells)}`);
    assert.equal(note, "", text);
  }
  for (const text of ["03/20/60", "0a1", "01-02", "N/A"]) {
    const { cells, note } = await column([text, ...plain]);
    assert.deepEqual([cells, note], [[["s", text], ...asNumbers(...plain.map(Number))], ""], text);
  }
});

test("dates, texts and IDs that start with 0 are written as ever and named by no note", async () => {
  const scope = await importCsvFile(`编号,日期,说明\n${Array.from({ length: 14 }, (_, i) => `${String(i + 1).padStart(3, "0")},0${1 + (i % 9)}/25/2024,0${i % 3}号`).join("\n")}\n`, "a.csv");
  assert.deepEqual(v403(scope, "state.profiles.map((profile) => profile.typeKey)"), ["id", "date", "category"]);
  assert.equal(exportNote(scope), "");
  assert.deepEqual([xlsxColumn(scope, "编号").slice(0, 2), xlsxColumn(scope, "日期")[0], xlsxColumn(scope, "说明")[0]], [asText("001", "002"), ["s", "01/25/2024"], ["s", "00号"]]);
});

test("only the rows and columns exported count, as they are now: the last such number changed, deleted or its column removed, the numbers are numbers again; undone, text", async () => {
  const scope = await importCsvFile("城市,邮编\n波士顿,02139\n纽约,10001\n芝加哥,60601\n", "a.csv");
  const text = [asText("02139", "10001", "60601"), "「邮编」里有以 0 开头的数，这一列在 Excel 里写成文字，免得开头的 0 丢掉。"];
  const now = () => [xlsxColumn(scope, "邮编"), exportNote(scope)];
  assert.deepEqual(now(), text);
  scope.evaluate(v404Change([{ index: 0, field: "邮编", value: "2139" }]));
  assert.deepEqual(now(), [asNumbers(2139, 10001, 60601), ""]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(now(), text);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  assert.deepEqual(now(), [asNumbers(10001, 60601), ""]);
  scope.evaluate("undoTableStep()");
  scope.evaluate('applyTableStep({ kind: "dropField", field: "邮编" })');
  assert.equal(exportNote(scope), "");
  scope.evaluate("undoTableStep()");
  assert.deepEqual(now(), text);
  // Read another way: a text column is written as ever.
  scope.evaluate('changeFieldType("邮编", "category")');
  assert.deepEqual(now(), [text[0], ""]);
  scope.evaluate('changeFieldType("邮编", "numeric")');
  assert.deepEqual(now(), text);
});

test("the note of the open panel: one column, several, in both languages, for Excel only; the cells are read once a version and never on a refresh", async () => {
  const scope = await importCsvFile("邮编,分机,量\n02139,001,5\n10001,002,6\n07030,103,7\n", "a.csv");
  assert.deepEqual([exportNote(scope), exportNote(scope, "csv")], ["「邮编」等 2 列里有以 0 开头的数，这几列在 Excel 里写成文字，免得开头的 0 丢掉。", ""]);
  assert.deepEqual([xlsxColumn(scope, "分机"), xlsxColumn(scope, "量")], [asText("001", "002", "103"), asNumbers(5, 6, 7)]);
  switchLanguage(scope, "en");
  assert.equal(exportNote(scope), "2 columns, “邮编” among them, have numbers that start with 0. The Excel file keeps these columns as text, so the zeros are not lost.");
  assert.equal(scope.evaluate('formatLeadingZeroColumns(["ZIP"])'), "“ZIP” has numbers that start with 0. The Excel file keeps this column as text, so the zeros are not lost.");
  scope.evaluate("var __reads = 0; const __has = hasLeadingZero; hasLeadingZero = (...given) => { __reads += 1; return __has(...given); }");
  const reads = () => scope.evaluate("(() => { const n = __reads; __reads = 0; return n; })()");
  scope.evaluate(v404Change([{ index: 0, field: "量", value: "8" }]));
  scope.evaluate("updateExportButtons()");
  assert.equal(reads(), 0, "the panel is closed");
  exportNote(scope);
  // The two columns stop at their first such number, the third is read to its end.
  assert.equal(reads(), 5);
  exportNote(scope);
  scope.evaluate("writeCleanedXlsx(buildCleanedTable())");
  assert.equal(reads(), 0, "the same table");
});

// ---- 导出这些行 on the bar (v4.4.0) ----
const barExport = async (scope, downloads) => {
  scope.evaluate("exportDataJumpRows()");
  const all = await downloads();
  const last = all[all.length - 1];
  return { ...last, lines: last.text.split("\r\n"), count: all.length };
};
const barRows = (scope) => JSON.parse(scope.evaluate("JSON.stringify([...new Set(state.dataJump.items.map((item) => item.index))].map((index) => checkupLineOf(index)))"));
const exportHidden = (scope) => scope.elements.get("dataJumpExport").classList.contains("hidden");
const BAR_EXPORT_CSV = "订单号,日期,金额,备注\r\nA1,2026-01-01,100,\"北京,朝阳\"\r\n,,200,\"两行\n文字\"\r\nA3,2026-01-03,,=1+1\r\nA4,2026-01-04,400,\r\nA5,2026-01-05,500,ok\r\n";

test("v4.4.0 ③ export: a finding, one kind of the select and a card each write the rows the bar goes through, once a row, in order, with their notes", async () => {
  const scope = await importCsvFile(BAR_EXPORT_CSV, "名单.csv");
  const downloads = captureDownloads(scope);
  const day = scope.evaluate("formatReportFileDate(new Date())");
  // The whole finding: 4 blanks in 3 rows, each with its column's name.
  clickFinding(scope, "blanks");
  assert.equal(exportHidden(scope), false);
  const whole = await barExport(scope, downloads);
  assert.deepEqual(whole.bom, [0xef, 0xbb, 0xbf]);
  assert.equal(whole.fileName, `名单_问题行_空值_${day}.csv`);
  assert.equal(whole.text, [
    "文件行号,说明,订单号,日期,金额,备注",
    "3,「订单号」空值；「日期」空值,,,200,\"两行\n文字\"",
    "5,「金额」空值,A3,2026-01-03,,'=1+1",
    "6,「备注」空值,A4,2026-01-04,400,"
  ].join("\r\n"));
  assert.equal(textOf(scope, "dataJumpMessage"), `已导出 3 行：名单_问题行_空值_${day}.csv`);
  assert.equal(scope.evaluate("state.dataJump.items.length"), 4);
  // One kind chosen in the select: its column in the name, the note as ever; the sentence before goes.
  const amount = scope.evaluate('state.problemCategories.findIndex((item) => item.kind === "missing" && item.field === "金额")');
  scope.evaluate(`selectDataJumpCategory("${amount}")`);
  assert.equal(textOf(scope, "dataJumpMessage"), "");
  const one = await barExport(scope, downloads);
  assert.deepEqual([one.fileName, one.lines.slice(1)], [`名单_问题行_空值_金额_${day}.csv`, ["5,空值,A3,2026-01-03,,'=1+1"]]);
  // A removed column is not written; the export is not one of the cleaned table.
  scope.evaluate('selectDataJumpCategory("")');
  scope.evaluate('applyTableStep({ kind: "dropField", field: "备注" })');
  const dropped = await barExport(scope, downloads);
  assert.equal(dropped.lines[0], "文件行号,说明,订单号,日期,金额");
  assert.equal(scope.evaluate("hasUnexportedChanges()"), true);
  switchLanguage(scope, "en");
  assert.equal(textOf(scope, "dataJumpMessage"), `Exported ${dropped.lines.length - 1} rows: ${dropped.fileName}`);
  const english = await barExport(scope, downloads);
  assert.equal(english.lines[1].startsWith("3,“订单号”: Blank; “日期”: Blank,"), true, english.lines[1]);
  assert.equal(english.fileName, `名单_problem-rows_blank_${day}.csv`);
});

test("v4.4.0 ③ export: from a card the places kept are not in it; over whole columns, or with nothing left, no button", async () => {
  const scope = await importCsvFile(`编号,金额\n${Array.from({ length: 24 }, (_, at) => `R${at},${at === 3 ? "面议" : at === 7 ? "没填" : at === 9 ? "待定价" : 100 + at}`).join("\n")}\n`, "a.csv");
  const downloads = captureDownloads(scope);
  openCard(scope, "conversion");
  const before = await barExport(scope, downloads);
  assert.deepEqual(before.lines.slice(1), ["5,认不出是数字,R3,面议", "9,认不出是数字,R7,没填", "11,认不出是数字,R9,待定价"]);
  scope.evaluate("keepDataJumpPlace()");
  const kept = await barExport(scope, downloads);
  assert.deepEqual(kept.lines.slice(1), before.lines.slice(2));
  assert.match(textOf(scope, "dataJumpMessage"), /^已导出 2 行：a_问题行_认不出_金额_\d{8}\.csv$/);
  scope.evaluate("keepDataJumpPlace(); keepDataJumpPlace()");
  assert.deepEqual([scope.evaluate("state.dataJump.items.length"), exportHidden(scope)], [0, true]);
  const count = (await downloads()).length;
  scope.evaluate("exportDataJumpRows()");
  assert.equal((await downloads()).length, count);
  const columns = await importCsvFile("a,b,c\n1,,x\n2,,x\n3,,x\n", "b.csv");
  const none = captureDownloads(columns);
  for (const kind of ["emptyColumns", "constant"]) {
    clickFinding(columns, kind);
    assert.equal(exportHidden(columns), true, kind);
    columns.evaluate("exportDataJumpRows()");
  }
  assert.equal((await none()).length, 0);
});

test("v4.4.0 ③ export: rows labelled as totals, repeated rows and values that may be real have their own names and notes", async () => {
  const scope = await importCsvFile("区域,金额\n甲,无\n乙,10\n合计,999\n丙,20\n丁,30\n戊,40\n己,50\n庚,60\n乙,10\n", "店.csv");
  const downloads = captureDownloads(scope);
  const day = scope.evaluate("formatReportFileDate(new Date())");
  clickFinding(scope, "labelMismatch");
  const label = await barExport(scope, downloads);
  assert.deepEqual([label.fileName, label.lines.slice(1)], [`店_问题行_写着合计_${day}.csv`, ["4,写着合计或小计,合计,999"]]);
  clickFinding(scope, "maybe");
  const maybe = await barExport(scope, downloads);
  assert.deepEqual([maybe.fileName, maybe.lines.slice(1)], [`店_问题行_像是空值的写法_金额_无_${day}.csv`, ["2,待确认,甲,无"]]);
  openCard(scope, "duplicateRows");
  const repeated = await barExport(scope, downloads);
  assert.equal(repeated.fileName, `店_问题行_整行重复_${day}.csv`);
  assert.deepEqual(repeated.lines.slice(1), ["3,第 1 组（保留）,乙,10", "10,第 1 组,乙,10"]);
});

test("v4.4.0 ③ export: every bar of the fixtures writes as many rows as it counts, none without a note; a kind's file is the one its list writes", async () => {
  for (const file of ["messy.csv", "messy-en.csv"]) {
    const scope = await importCheckupFixture(file);
    const wrong = JSON.parse(scope.evaluate(`(() => {
      const out = [];
      const check = (name, jump) => {
        const list = listDataJumpExport(jump);
        const rows = [...new Set(jump.items.map((item) => item.index))];
        if (list.items.length !== jump.rowCount || JSON.stringify(list.items.map((item) => item.index)) !== JSON.stringify(rows)) out.push([name, "rows", list.items.length, jump.rowCount]);
        if (rows.some((row, at) => at && row <= rows[at - 1])) out.push([name, "order"]);
        list.items.forEach((item) => { if (!item.note || /(^|；)「[^」]*」(；|$)/.test(item.note)) out.push([name, "note", item.index, item.note]); });
        return list;
      };
      state.checkupSummary.kinds.forEach(({ kind }) => { if (openDataJump({ cardKind: kind })) check(kind, state.dataJump); });
      state.checkupOthers.forEach((finding) => { if (openDataJump({ finding }) && !state.dataJump.columns) check(finding.kind, state.dataJump); });
      state.problemCategories.forEach((category) => {
        if (!openDataJump({ category })) return;
        const name = JSON.stringify(category);
        const list = check(name, state.dataJump);
        const own = listProblemRows(category).items;
        if (buildProblemRowsFileName(list.category) !== buildProblemRowsFileName(category)) out.push([name, "file", buildProblemRowsFileName(list.category)]);
        if (own.length === list.items.length && own.every((item, at) => !at || item.index > own[at - 1].index)
          && buildProblemRowsCsvContent(list, state.fields) !== buildProblemRowsCsvContent({ items: own }, state.fields)) out.push([name, "content"]);
      });
      return JSON.stringify(out);
    })()`));
    assert.deepEqual(wrong, [], file);
  }
});

test("v4.4.0 ③ export: changes waiting are checked first, and this press writes nothing", async () => {
  const scope = await v407Open();
  const downloads = captureDownloads(scope);
  assert.equal(scope.evaluate('openDataJump({ cardKind: "duplicateRows" })'), true);
  scope.evaluate(v404Change([{ index: 2, field: "b", value: "w1" }]));
  assert.equal(scope.evaluate("Boolean(state.recheckPending)"), true);
  scope.evaluate("exportDataJumpRows()");
  await v407Frame();
  assert.deepEqual([(await downloads()).length, scope.evaluate("state.recheckPending"), scope.evaluate("dom.dataRecheckMessage.textContent")], [0, null, V407_RECHECKED]);
  assert.equal(scope.evaluate('openDataJump({ category: state.problemCategories[0] })'), true);
  scope.evaluate("exportDataJumpRows()");
  assert.equal((await downloads()).length, 1);
});
