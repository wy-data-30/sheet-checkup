const test = require("node:test");
const assert = require("node:assert/strict");
const { createScriptContext } = require("./test-context.cjs");

function installDataset(context, evaluate, rows, fields = Object.keys(rows[0] || {})) {
  context.__qaRows = rows;
  context.__qaFields = fields;
  evaluate(`(() => {
    state.rows = __qaRows;
    state.fields = __qaFields;
    state.profiles = state.fields.map((field) => buildColumnProfile(field, state.rows));
    state.numericStats = buildNumericStats(state.rows);
    state.qualityNumericStats = buildNumericStats(state.rows);
    state.categoryStats = buildCategoryStats(state.rows);
    state.totalMissing = state.profiles.reduce((sum, profile) => sum + profile.missingCount, 0);
    state.duplicateRows = countDuplicateRows(state.rows, state.fields);
    state.analysisCompletedAt = new Date("2026-07-22T00:00:00.000Z");
  })()`);
}

function installPapaUnparse(context) {
  context.window.Papa = {
    unparse(input, options) {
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
}

test("empty CSV, header-only CSV, missing headers and duplicate headers fail cleanly", () => {
  const { context, elements, evaluate } = createScriptContext();
  const cases = [
    { fields: [], data: [], message: /没有可分析的数据/ },
    { fields: ["name"], data: [], message: /没有可分析的数据/ },
    { fields: ["name", ""], data: [{ name: "Alice", "": "orphan" }], message: /缺少表头/ },
    { fields: ["name", "name"], data: [{ name: "Alice" }], message: /重复字段/ }
  ];

  cases.forEach((entry, index) => {
    context.__qaResult = { errors: [], meta: { fields: entry.fields }, data: entry.data };
    const importId = evaluate("beginImport()");
    context.__qaImportId = importId;
    evaluate(`handleParsedData(__qaResult, "case-${index}.csv", __qaImportId)`);
    assert.equal(evaluate("state.rows.length"), 0);
    assert.match(elements.get("statusPanel").textContent, entry.message);
  });
});

test("very long Chinese field names and emoji survive profiling and HTML escaping", () => {
  const { context, elements, evaluate } = createScriptContext();
  const field = `字段<script>${"超长".repeat(5000)}😀`;
  const rows = [{ [field]: "上海😀" }];
  installDataset(context, evaluate, rows, [field]);
  context.__qaField = field;

  evaluate("renderDataArea(); renderSidebar(); openFieldTypeMenu(__qaField)");
  assert.equal(evaluate("state.profiles[0].field === __qaField"), true);
  assert.match(elements.get("dataTable").innerHTML, /上海😀/);
  for (const html of [elements.get("sidebarFieldList").innerHTML]) {
    assert.match(html, /字段&lt;script&gt;/);
    assert.doesNotMatch(html, /字段<script>/);
  }
  // v4.2.0 ②: the menu's title is text, not HTML.
  assert.match(elements.get("fieldTypeTitle").textContent, /^「字段<script>/);
  assert.doesNotMatch(elements.get("fieldTypeItems").innerHTML, /字段<script>/);
});

test("comma, quote, newline, Chinese and emoji values survive analysis input", () => {
  const { context, elements, evaluate } = createScriptContext();
  const value = '上海, "重点客户"\n第二行😀';
  context.__qaResult = {
    errors: [],
    meta: { fields: ["描述"] },
    data: [{ 描述: value }]
  };
  const importId = evaluate("beginImport()");
  context.__qaImportId = importId;
  evaluate('handleParsedData(__qaResult, "quoted.csv", __qaImportId)');

  assert.equal(evaluate('state.rows[0]["描述"]'), value);
  assert.match(elements.get("dataTable").innerHTML, /&quot;重点客户&quot;/);
  assert.match(elements.get("dataTable").innerHTML, /第二行😀/);
});

test("UTF-8, GBK and GB18030 decode Chinese and supplementary characters", () => {
  const { evaluate } = createScriptContext();
  const utf8 = Array.from(new TextEncoder().encode("姓名,城市\n张三,上海"));
  const gbk = [
    0xd0, 0xd5, 0xc3, 0xfb, 0x2c, 0xb3, 0xc7, 0xca, 0xd0, 0x0a,
    0xd5, 0xc5, 0xc8, 0xfd, 0x2c, 0xc9, 0xcf, 0xba, 0xa3
  ];
  const gb18030 = [0x95, 0x34, 0xb2, 0x35];

  assert.equal(evaluate(`decodeCsvBuffer(new Uint8Array(${JSON.stringify(utf8)}).buffer, "utf-8").text`), "姓名,城市\n张三,上海");
  assert.equal(evaluate(`decodeCsvBuffer(new Uint8Array(${JSON.stringify(gbk)}).buffer, "gbk").text`), "姓名,城市\n张三,上海");
  assert.equal(evaluate(`decodeCsvBuffer(new Uint8Array(${JSON.stringify(gbk)}).buffer, "auto").text`), "姓名,城市\n张三,上海");
  assert.equal(evaluate(`decodeCsvBuffer(new Uint8Array(${JSON.stringify(gb18030)}).buffer, "gb18030").text`), "𠮷");
});

test("scientific notation and extreme finite numbers remain numeric without overflow", () => {
  const { context, evaluate } = createScriptContext();
  assert.equal(evaluate('toNumber("1e308")'), 1e308);
  assert.equal(evaluate('toNumber("-1E308")'), -1e308);
  assert.equal(evaluate('toNumber("5e-324")'), 5e-324);
  assert.equal(evaluate('toNumber("1e309")'), null);

  const rows = [{ value: "-1e308" }, { value: "1e308" }];
  installDataset(context, evaluate, rows, ["value"]);
  const stats = JSON.parse(evaluate('JSON.stringify(buildNumericStats(state.rows)[0])'));
  assert.equal(stats.mean, 0);
  assert.equal(stats.median, 0);
  assert.equal(stats.std, 1e308);
  assert.equal(Number.isFinite(stats.mean), true);
  assert.equal(Number.isFinite(stats.std), true);
});

test("non-standard and invalid dates are handled conservatively", () => {
  const { evaluate } = createScriptContext();
  assert.equal(evaluate('toDate("2026/7/8").toISOString()'), "2026-07-08T00:00:00.000Z");
  assert.equal(evaluate('toDate("8.7.2026", {order:"dmy"}).toISOString()'), "2026-07-08T00:00:00.000Z");
  assert.equal(evaluate('toDate("07/08/2026")'), null);
  assert.equal(evaluate('toDate("2026-13-01")'), null);
  assert.equal(evaluate('toDate("2026-02-29")'), null);
});

test("empty Excel sheets fail and multi-sheet workbooks enter selection state", () => {
  const { context, elements, evaluate } = createScriptContext();
  const emptyMessage = evaluate(`(() => {
    try { buildExcelTabularData([], [], "空表"); return ""; }
    catch (error) { return error.message; }
  })()`);
  assert.match(emptyMessage, /为空/);

  // v3.2.1: the waiting state keeps the file's bytes and the names, never a parsed workbook.
  evaluate("globalThis.__qaBytes = new ArrayBuffer(8)");
  const importId = evaluate("beginImport()");
  context.__qaImportId = importId;
  evaluate('showExcelSheetSelection(__qaBytes, "multi.xlsx", ["销售", "库存"], __qaImportId)');
  assert.equal(evaluate("state.pendingExcel.fileName"), "multi.xlsx");
  assert.equal(evaluate("state.pendingExcel.bytes === __qaBytes"), true);
  assert.deepEqual(JSON.parse(evaluate("JSON.stringify(state.pendingExcel.sheetNames)")), ["销售", "库存"]);
  assert.equal(evaluate("state.pendingExcel.importId === __qaImportId"), true);
  assert.equal(evaluate('"workbook" in state.pendingExcel'), false);
  assert.equal(elements.get("excelSheetSelect").options.length, 2);
  assert.deepEqual(elements.get("excelSheetSelect").options.map((option) => option.value), ["销售", "库存"]);
});

test("a newer upload invalidates older results and removes stale state", () => {
  const { context, evaluate } = createScriptContext();
  const firstImport = evaluate("beginImport()");
  context.__firstImport = firstImport;
  context.__firstResult = { errors: [], meta: { fields: ["old"] }, data: [{ old: "stale" }] };
  const secondImport = evaluate("beginImport()");
  context.__secondImport = secondImport;
  context.__secondResult = { errors: [], meta: { fields: ["new"] }, data: [{ new: "current" }] };

  evaluate('handleParsedData(__firstResult, "old.csv", __firstImport)');
  assert.equal(evaluate("state.rows.length"), 0);
  evaluate('handleParsedData(__secondResult, "new.csv", __secondImport)');
  assert.equal(evaluate('state.fields.join(",")'), "new");
  assert.equal(evaluate('state.rows[0].new'), "current");
  assert.equal(evaluate('Object.prototype.hasOwnProperty.call(state.rows[0], "old")'), false);
});

test("a newer upload without date data does not keep the previous date chart title", () => {
  const { context, evaluate } = createScriptContext();
  class FakeChart {
    destroy() {}
  }
  context.Chart = FakeChart;
  context.window.Chart = FakeChart;
  const byId = (id) => context.document.getElementById(id);
  const canvasAttributes = {};
  byId("dateTrendChart").setAttribute = (name, value) => { canvasAttributes[name] = value; };
  const defaultTitle = "日期列趋势（记录数）";

  context.__datedRows = [
    { 日期: "2026-07-01", 金额: "10" },
    { 日期: "2026-07-02", 金额: "20" }
  ];
  evaluate('commitTabularData(["日期", "金额"], __datedRows, "dated.csv", beginImport())');
  byId("dateChartField").value = "日期";
  // The trend chart reads its own metric select.
  byId("dateChartMetric").value = "金额";
  evaluate("renderCharts()");
  const previousTitle = byId("dateChartTitle").textContent;
  assert.match(previousTitle, /金额/);

  // The date select keeps a field name the new dataset no longer has valid dates for.
  context.__undatedRows = [{ 城市: "上海", 分数: "90" }, { 城市: "北京", 分数: "80" }];
  evaluate('commitTabularData(["城市", "分数"], __undatedRows, "undated.csv", beginImport())');
  assert.equal(byId("dateChartMetric").value, "");
  evaluate("renderCharts()");
  assert.equal(byId("dateChartTitle").textContent, defaultTitle);
  assert.equal(canvasAttributes["aria-label"], defaultTitle);

  // No date field selected at all.
  byId("dateChartField").value = "";
  canvasAttributes["aria-label"] = previousTitle;
  byId("dateChartTitle").textContent = previousTitle;
  evaluate("renderCharts()");
  assert.equal(byId("dateChartTitle").textContent, defaultTitle);
  assert.equal(canvasAttributes["aria-label"], defaultTitle);
});

test("repeated field type changes rebuild cleanly", () => {
  const { context, evaluate } = createScriptContext();
  const rows = Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), group: index % 2 ? "B" : "A" }));
  installDataset(context, evaluate, rows, ["value", "group"]);

  for (let index = 0; index < 20; index += 1) {
    context.__qaType = index % 2 ? "numeric" : "category";
    evaluate('changeFieldType("value", __qaType)');
    assert.equal(evaluate('state.profiles.find((profile) => profile.field === "value").typeKey'), context.__qaType);
    assert.equal(evaluate("getIncludedRows().length"), rows.length);
  }
  assert.equal(evaluate('state.numericStats.find((item) => item.field === "value").mean'), 6.5);
});

test("building reports does not block later analysis", () => {
  const { context, evaluate } = createScriptContext();
  const rows = [
    { amount: "10", group: "A", date: "2026-01-01" },
    { amount: "20", group: "B", date: "2026-01-02" },
    { amount: "30", group: "A", date: "2026-01-03" }
  ];
  installDataset(context, evaluate, rows);
  context.__qaReport = JSON.parse(evaluate('JSON.stringify(buildReportData(new Date("2026-07-22T01:00:00.000Z")))'));
  assert.doesNotThrow(() => evaluate("buildHtmlReport(__qaReport, [])"));

  evaluate('commitTabularData(state.fields, state.rows, "qa.csv", beginImport())');
  evaluate("applyTableStep({ kind: 'cells', cells: [{ index: 1, field: 'amount', value: '50' }] })");
  assert.equal(evaluate('state.numericStats.find((item) => item.field === "amount").mean'), 30);
  assert.equal(evaluate("state.rows.length"), 3);
});

test("CSV export preserves Chinese, emoji, commas, quotes and UTF-8 BOM", async () => {
  const { context, evaluate } = createScriptContext();
  installPapaUnparse(context);
  context.__qaRows = [{ 姓名: "张三😀", 备注: '上海, "重点"\n第二行' }];
  context.__qaFields = ["姓名", "备注"];

  const csv = evaluate("buildCsvTableContent(__qaFields, __qaRows.map((row) => __qaFields.map((field) => row[field])))");
  assert.equal(csv, '姓名,备注\r\n张三😀,"上海, ""重点""\n第二行"');
  context.__qaCsv = csv;
  const blob = evaluate('createUtf8BomBlob(__qaCsv, "text/csv;charset=utf-8")');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual(Array.from(bytes.slice(0, 3)), [0xef, 0xbb, 0xbf]);
  assert.equal(new TextDecoder("utf-8").decode(bytes.slice(3)), csv);

  assert.equal(evaluate('sanitizeCsvExportValue("=1+1")'), "'=1+1");
  assert.equal(evaluate('sanitizeCsvExportValue("@SUM(A1:A2)")'), "'@SUM(A1:A2)");
  assert.equal(evaluate('sanitizeCsvExportValue("-42")'), "-42");
  assert.equal(evaluate('sanitizeCsvExportValue("12$34")'), "12$34");
  context.__qaFormulaRows = [{ note: '=HYPERLINK("https://example.invalid", "open")' }];
  context.__qaFormulaFields = ["note"];
  assert.equal(
    evaluate("buildCsvTableContent(__qaFormulaFields, __qaFormulaRows.map((row) => [row.note]))"),
    'note\r\n"\'=HYPERLINK(""https://example.invalid"", ""open"")"'
  );
});

test("100,000-row analysis completes with correct results", (testContext) => {
  const { context, evaluate } = createScriptContext();
  const rows = Array.from({ length: 100000 }, (_, index) => ({
    id: `ROW-${String(index + 1).padStart(6, "0")}`,
    category: `Group-${index % 20}`,
    amount: String((index % 10000) / 10),
    date: `2026-${String((index % 12) + 1).padStart(2, "0")}-${String((index % 28) + 1).padStart(2, "0")}`,
    note: index % 997 === 0 ? "" : `记录-${index % 100}`
  }));

  const analysisStartedAt = Date.now();
  installDataset(context, evaluate, rows);
  const analysisDuration = Date.now() - analysisStartedAt;

  assert.equal(evaluate('state.numericStats.find((item) => item.field === "amount").count'), 100000);
  assert.ok(Math.abs(evaluate('state.numericStats.find((item) => item.field === "amount").mean') - 499.95) < 1e-6);
  assert.equal(evaluate("state.rows.length"), 100000);
  assert.equal(evaluate("state.duplicateRows"), 0);
  assert.equal(evaluate('state.profiles.find((profile) => profile.field === "amount").typeKey'), "numeric");
  testContext.diagnostic(`100k analysis: ${analysisDuration} ms`);
});
