// 检查规则：读数、编号重复、像是空值的写法、单位、合计、日期写法、写法不一样。
const {
  test, assert, path, createScriptContext, fs, crypto, put, buildXlsxBuffer, openStatistics, statisticsText,
  statisticsFacts, listExampleCsvFiles, readExampleCsv, BAD_AMOUNT_ROWS, commitRows, qualityPill, qualityRow,
  reportOf, STAGE3_FIXTURES, importStage3Fixture, importedSummary, importWorkbookFile, importCsvFile, idDuplicates,
  placeholderEntries, placeholderConfirmations, placeholderMessage, commitColumns, AMOUNT_WITH_NA, YEARS_WITH_DASHES,
  STAGE3_IMPORT_FILES, EXAMPLE_CSV_FILES, importEveryQualityFile, knownIssues, formulaErrors, suspectedTotals,
  totalsCsv, setFieldType, constantsOf, lookAlikesOf, standardizeCheckOf, standardizeRowsShown, typeNotice, htmlText,
  isHidden, taskTableCsv, importCsvInLanguage, seededPick, csvOfRows, NORMAL_TOTAL_TABLES, importRepoFile
} = require("./helpers.cjs");


test("unconvertible values are flagged on the quality page from the original data", () => {
  const scope = createScriptContext();
  commitRows(scope, ["金额", "地区"], BAD_AMOUNT_ROWS);

  assert.equal(scope.evaluate('getFieldProfile("金额").conversionFailureCount'), 3);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(getFieldProfile("金额").conversionFailureSamples)')), ["N/A", "待定", "约500"]);
  assert.deepEqual(qualityPill(scope.elements, "认不出的数字或日期"), { tone: "warning", text: "认不出的数字或日期：3 个值" });
  const amountRow = qualityRow(scope.elements, "金额");
  assert.equal(amountRow[amountRow.length - 1].warning, true);
  assert.equal(amountRow[amountRow.length - 1].text, "3（N/A、待定、约500）");
  assert.deepEqual(qualityRow(scope.elements, "地区").slice(-1)[0], { warning: false, text: "0" });

  const clean = createScriptContext();
  commitRows(clean, ["金额"], ["1", "2", "3"].map((amount) => ({ 金额: amount })), "clean.csv");
  assert.deepEqual(qualityPill(clean.elements, "认不出的数字或日期"), { tone: "success", text: "认不出的数字或日期：0 个值" });
});

test("unconvertible dates count as format problems with samples", () => {
  const scope = createScriptContext();
  const dates = ["下周一", "2024-13-45", ...Array.from({ length: 8 }, (_, index) => `2024-01-0${index + 1}`)];
  commitRows(scope, ["日期"], dates.map((value) => ({ 日期: value })), "dates.csv");

  assert.equal(scope.evaluate('getFieldProfile("日期").typeKey'), "date");
  assert.deepEqual(qualityPill(scope.elements, "认不出的数字或日期"), { tone: "warning", text: "认不出的数字或日期：2 个值" });
  assert.equal(qualityRow(scope.elements, "日期").slice(-1)[0].text, "2（下周一、2024-13-45）");
});

test("statistics count unconvertible values", () => {
  const scope = createScriptContext();
  commitRows(scope, ["金额", "地区"], BAD_AMOUNT_ROWS);

  assert.equal(scope.evaluate('state.numericStats.find((item) => item.field === "金额").invalidCount'), 3);
  assert.ok(statisticsText(scope, "金额").endsWith("12 格有数字，3 格认不出：N/A、待定、约500"), statisticsText(scope, "金额"));

  assert.deepEqual(qualityPill(scope.elements, "认不出的数字或日期"), { tone: "warning", text: "认不出的数字或日期：3 个值" });
  assert.equal(qualityRow(scope.elements, "金额").slice(-1)[0].text, "3（N/A、待定、约500）");
});

test("field configuration changes update unconvertible counts and samples", () => {
  const scope = createScriptContext();
  commitRows(scope, ["金额", "地区"], BAD_AMOUNT_ROWS);

  scope.evaluate('changeFieldType("金额", "category")');
  assert.equal(scope.evaluate('getFieldProfile("金额").conversionFailureCount'), 0);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(getFieldProfile("金额").conversionFailureSamples)')), []);
  assert.deepEqual(qualityPill(scope.elements, "认不出的数字或日期"), { tone: "success", text: "认不出的数字或日期：0 个值" });

  scope.evaluate('changeFieldType("金额", "numeric")');
  assert.equal(scope.evaluate('getFieldProfile("金额").conversionFailureCount'), 3);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(getFieldProfile("金额").conversionFailureSamples)')), ["N/A", "待定", "约500"]);
  assert.deepEqual(qualityPill(scope.elements, "认不出的数字或日期"), { tone: "warning", text: "认不出的数字或日期：3 个值" });

  scope.evaluate('changeFieldType("金额", "category"); restoreAutomaticFieldTypes()');
  assert.equal(scope.evaluate('getFieldProfile("金额").conversionFailureCount'), 3);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(getFieldProfile("金额").conversionFailureSamples)')), ["N/A", "待定", "约500"]);
});

test("field inference recognizes ID, numeric, date and category columns", () => {
  const { context, evaluate } = createScriptContext();
  const rows = Array.from({ length: 12 }, (_, index) => ({
    学号: String(20260001 + index),
    成绩: String(70 + index),
    考试日期: `2026-07-${String(index + 1).padStart(2, "0")}`,
    班级: index % 2 === 0 ? "一班" : "二班"
  }));
  put(context, "__rows", rows);

  assert.equal(evaluate('buildColumnProfile("学号", __rows).typeKey'), "id");
  assert.equal(evaluate('buildColumnProfile("成绩", __rows).typeKey'), "numeric");
  assert.equal(evaluate('buildColumnProfile("考试日期", __rows).typeKey'), "date");
  assert.equal(evaluate('buildColumnProfile("班级", __rows).typeKey'), "category");
});

test("missing values, duplicate rows and IQR outliers are detected", () => {
  const { context, evaluate } = createScriptContext();
  const rows = [
    { 数值: "1", 类别: "A", 备注: "" },
    { 数值: "2", 类别: "A", 备注: null },
    { 数值: "3", 类别: "B", 备注: "正常" },
    { 数值: "4", 类别: "B", 备注: "正常" },
    { 数值: "100", 类别: "B", 备注: "异常值" },
    { 数值: "4", 类别: "B", 备注: "正常" }
  ];
  put(context, "__rows", rows);
  evaluate(`(() => {
    state.rows = __rows;
    state.fields = ["数值", "类别", "备注"];
    state.profiles = state.fields.map((field) => buildColumnProfile(field, state.rows));
    state.numericStats = buildNumericStats();
    state.categoryStats = buildCategoryStats();
  })()`);

  assert.equal(evaluate('state.profiles.find((item) => item.field === "备注").missingCount'), 2);
  assert.equal(evaluate('countDuplicateRows(state.rows, state.fields)'), 1);
  assert.equal(evaluate('state.numericStats[0].outlierCount'), 1);
  assert.equal(evaluate('state.numericStats[0].max'), 100);
});

test("quality outlier bounds near zero are displayed without negative zero", () => {
  const { context, elements, evaluate } = createScriptContext();
  const rows = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.002, 0.004, 0.01].map((value) => ({ 比例: String(value) }));
  put(context, "__rows", rows);
  evaluate('commitTabularData(["比例"], __rows, "near-zero.csv", beginImport())');

  assert.equal(evaluate("state.qualityNumericStats[0].lowerBound"), -0.00075);
  const outlierCells = [...elements.get("outlierTable").innerHTML.matchAll(/<td(?: class="[^"]*")?>([^<]*)<\/td>/g)].map((match) => match[1]);
  assert.deepEqual(outlierCells, ["比例", "3", "-0.00075", "0.00125"]);
  assert.equal(outlierCells.includes("-0"), false);

  const outliers = JSON.parse(evaluate('JSON.stringify(buildReportData(new Date("2026-10-25T00:00:00.000Z")).quality.outliers)'));
  assert.deepEqual(outliers, [{ field: "比例", outlierCount: 3, lowerBound: "-0.00075", upperBound: "0.00125" }]);
});

test("descriptive statistics show small averages instead of rounding them to zero", () => {
  const { context, evaluate } = createScriptContext();
  const rows = ["0.001", "0.0012", "0.0014"].map((value) => ({ 误差: value }));
  put(context, "__rows", rows);
  evaluate('commitTabularData(["误差"], __rows, "small-mean.csv", beginImport())');

  const facts = statisticsFacts({ evaluate }, "误差");
  assert.equal(facts.平均, "0.0012");
  assert.equal(Object.values(facts).includes("0"), false);
});

test("descriptive and category statistics return expected values", () => {
  const { context, evaluate } = createScriptContext();
  const rows = [
    { 分数: "10", 等级: "A" },
    { 分数: "20", 等级: "A" },
    { 分数: "30", 等级: "B" },
    { 分数: "40", 等级: "" }
  ];
  put(context, "__rows", rows);
  evaluate(`(() => {
    state.rows = __rows;
    state.fields = ["分数", "等级"];
    state.profiles = state.fields.map((field) => buildColumnProfile(field, state.rows));
    state.numericStats = buildNumericStats();
    state.categoryStats = buildCategoryStats();
  })()`);

  assert.equal(evaluate('state.numericStats[0].mean'), 25);
  assert.equal(evaluate('state.numericStats[0].median'), 25);
  assert.equal(evaluate('state.numericStats[0].min'), 10);
  assert.equal(evaluate('state.numericStats[0].max'), 40);
  assert.equal(evaluate('state.categoryStats[0].top[0].name'), "A");
  assert.equal(evaluate('state.categoryStats[0].top[0].count'), 2);
  assert.equal(evaluate('state.categoryStats[0].top[0].ratio'), 2 / 3);
});

test("empty, single-column and type-missing datasets remain safe", () => {
  const { context, elements, evaluate } = createScriptContext();

  let importId = evaluate("beginImport()");
  put(context, "__importId", importId);
  put(context, "__emptyResult", { errors: [], meta: { fields: [] }, data: [] });
  evaluate('handleParsedData(__emptyResult, "empty.csv", __importId)');
  assert.equal(evaluate("state.rows.length"), 0);
  assert.equal(elements.get("statusPanel").className, "status-panel error");

  importId = evaluate("beginImport()");
  put(context, "__importId", importId);
  put(context, "__singleColumnResult", {
    errors: [],
    meta: { fields: ["状态"] },
    data: [{ 状态: "正常" }, { 状态: "异常" }]
  });
  evaluate('handleParsedData(__singleColumnResult, "single-column.csv", __importId)');
  assert.equal(evaluate("state.fields.length"), 1);
  assert.equal(evaluate("state.rows.length"), 2);
  assert.equal(evaluate("state.numericStats.length"), 0);

  put(context, "__numericOnlyRows", [{ 数量: "1" }, { 数量: "2" }, { 数量: "3" }]);
  evaluate(`(() => {
    state.rows = __numericOnlyRows;
    state.fields = ["数量"];
    state.profiles = [buildColumnProfile("数量", state.rows)];
    state.numericStats = buildNumericStats();
    state.categoryStats = buildCategoryStats();
  })()`);
  assert.equal(evaluate("state.numericStats.length"), 1);
  assert.equal(evaluate("state.categoryStats.length"), 0);
});

const listedValues = (item) => item.values.map(({ value, count, rowNumbers, identicalRowCount }) => [value, count, rowNumbers, identicalRowCount]);

test("the order fixture reports DD1005 twice on lines 6 and 19", async () => {
  const { evaluate } = await importStage3Fixture("订单表.csv");
  assert.deepEqual(idDuplicates(evaluate), [{
    field: "订单号",
    nonMissingCount: 30,
    distinctCount: 29,
    uniqueRatio: 29 / 30,
    mostlyRepeated: false,
    duplicateValueCount: 1,
    values: [{ value: "DD1005", count: 2, rowNumbers: [6, 19], identicalRowCount: 0, identicalGroupCount: 0 }]
  }]);
});

test("the roster fixture reports one value three times in each ID field", async () => {
  const { evaluate } = await importStage3Fixture("花名册.xlsx");
  const summary = idDuplicates(evaluate);
  assert.deepEqual(summary.map((item) => item.field), ["工号", "身份证号", "手机号"]);
  assert.deepEqual(summary.map(listedValues), [
    [["E1012", 3, [13, 14, 25], 2]],
    [["990101199005160123", 3, [13, 14, 25], 2]],
    [["13800010012", 3, [13, 14, 25], 2]]
  ]);
  assert.deepEqual(summary.map((item) => item.values[0].identicalGroupCount), [1, 1, 1]);
});

test("the grade and store fixtures have no ID duplicates", async () => {
  for (const [fileName, fields] of [["成绩表.csv", ["学号", "姓名"]], ["成绩表-标题无逗号.csv", ["学号", "姓名"]], ["门店报表.xlsx", ["门店编号", "门店名称"]]]) {
    const summary = idDuplicates((await importStage3Fixture(fileName)).evaluate);
    assert.deepEqual(summary.map((item) => item.field), fields, fileName);
    assert.ok(summary.every((item) => !item.mostlyRepeated && item.duplicateValueCount === 0 && !item.values.length), fileName);
  }
});

test("user and session IDs in the behavior example are mostly repeated, event IDs are listed", async () => {
  const text = readExampleCsv("sample-user-behavior.csv");
  const summary = idDuplicates((await importCsvFile(text, "sample-user-behavior.csv")).evaluate);
  assert.deepEqual(summary.map((item) => [item.field, item.mostlyRepeated, item.values.length]), [
    ["事件ID", false, 2],
    ["用户ID", true, 0],
    ["会话ID", true, 0]
  ]);
  assert.deepEqual(listedValues(summary[0]), [["EV-00026", 2, [27, 120], 2], ["EV-00065", 2, [66, 121], 2]]);
  assert.deepEqual(summary.slice(1).map((item) => [item.distinctCount, item.nonMissingCount]), [[46, 119], [30, 120]]);
});

test("an Excel number and the same text are one ID value", async () => {
  const scope = await importWorkbookFile(buildXlsxBuffer([{
    name: "S1", rows: [["工号", "部门"], [1012, "销售"], ["1012", "销售"], [1013, "技术"], ["001012", "销售"]]
  }]));
  assert.deepEqual(listedValues(idDuplicates(scope.evaluate)[0]), [["1012", 2, [2, 3], 2]]);
});

test("long ID duplicate lists stop at 10 values and 10 row numbers", async () => {
  // 40 unique IDs keep the unique share at 52 / 77, so the field is not mostly repeated.
  const ids = [
    ...Array.from({ length: 15 }, () => "S000"),
    ...Array.from({ length: 11 }, (_, index) => [`S${index + 1}`, `S${index + 1}`]).flat(),
    ...Array.from({ length: 40 }, (_, index) => `S${index + 100}`)
  ];
  const scope = await importCsvFile(`学号\r\n${ids.join("\r\n")}\r\n`);
  const [summary] = idDuplicates(scope.evaluate);
  put(scope.context, "__longSummary", summary);
  assert.equal(scope.evaluate("formatRowNumberList(__longSummary.values[0].rowNumbers, __longSummary.values[0].count)"), "2、3、4、5、6、7、8、9、10、11 等 15 个");
  assert.equal(scope.evaluate("formatIdDuplicateOverflow(__longSummary.duplicateValueCount, __longSummary.values.length)"), "共 12 个重复值，只列出前 10 个");
});

// 工号 repeats once; 城市 has three values over 12 rows.
const ID_CONFIG_CSV = ["工号,城市,金额", ...Array.from({ length: 12 }, (_, index) => `${index === 11 ? "E01" : `E${String(index + 1).padStart(2, "0")}`},${["上海", "北京", "广州"][index % 3]},${100 + index}`)].join("\r\n");

test("ID duplicates follow field configuration", async () => {
  const scope = await importCsvFile(`${ID_CONFIG_CSV}\r\n`);
  const fieldsWithResults = () => idDuplicates(scope.evaluate).map((item) => item.field);
  assert.deepEqual(fieldsWithResults(), ["工号"]);
  assert.deepEqual(listedValues(idDuplicates(scope.evaluate)[0]), [["E01", 2, [2, 13], 0]]);

  scope.evaluate('changeFieldType("城市", "id")');
  assert.deepEqual(fieldsWithResults(), ["工号", "城市"]);
  assert.equal(idDuplicates(scope.evaluate)[1].mostlyRepeated, true);

  scope.evaluate('changeFieldType("工号", "category")');
  assert.deepEqual(fieldsWithResults(), ["城市"]);

  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(fieldsWithResults(), ["工号"]);
});

test("a later import without ID fields clears the previous ID duplicates", async () => {
  const scope = await importStage3Fixture("订单表.csv");
  assert.equal(idDuplicates(scope.evaluate).length, 1);
  put(scope.context, "__cityRows", [{ 城市: "上海" }, { 城市: "上海" }]);
  scope.evaluate('commitTabularData(["城市"], __cityRows, "cities.csv", beginImport())');
  assert.deepEqual(idDuplicates(scope.evaluate), []);
  scope.evaluate("beginImport()");
  assert.deepEqual(idDuplicates(scope.evaluate), []);
});

test("the order fixture lists its five placeholder cells with tiers and file rows", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  // known-issues.json O6-O10.
  assert.deepEqual(placeholderEntries(orders.evaluate), [
    ["下单日期", "—", "common", 1, [17]],
    ["数量", "—", "common", 1, [12]],
    ["金额", "N/A", "common", 1, [15]],
    ["备注", "N/A", "common", 1, [29]],
    ["备注", "—", "common", 1, [30]]
  ]);
  assert.equal(orders.evaluate("JSON.stringify(state.placeholderConfirmations)"), "{}");
});

test("the grade fixtures and the bundled examples have no placeholder candidates, except the two the sample button's file holds", async () => {
  for (const fileName of ["成绩表.csv", "成绩表-标题无逗号.csv"]) {
    const scope = await importStage3Fixture(fileName);
    assert.equal(scope.evaluate("state.rows.length"), 30, fileName);
    assert.deepEqual(placeholderEntries(scope.evaluate), [], fileName);
  }
  const examples = listExampleCsvFiles();
  assert.equal(examples.length, 8);
  for (const fileName of examples) {
    const scope = await importCsvFile(readExampleCsv(fileName), fileName);
    assert.ok(scope.evaluate("state.rows.length") > 0, fileName);
    const fieldsAndKeys = placeholderEntries(scope.evaluate).map(([field, key]) => [field, key]);
    const expected = { "sample-orders.csv": [["金额", "N/A"], ["销售代表", "\u2014"]], "sample-orders-en.csv": [["Amount", "N/A"], ["Sales rep", "\u2014"]] }[fileName] || [];
    assert.deepEqual(fieldsAndKeys, expected, fileName);
  }
});

test("ignored fields are not checked for placeholders", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('changeFieldType("备注", "ignore")');
  assert.deepEqual(placeholderEntries(orders.evaluate).map(([field, key]) => [field, key]), [["下单日期", "—"], ["数量", "—"], ["金额", "N/A"]]);
  orders.evaluate("restoreAutomaticFieldTypes()");
  assert.equal(placeholderEntries(orders.evaluate).length, 5);
});

test("placeholder candidates and confirmations are cleared on reset and replaced on every import", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('state.placeholderConfirmations = { 金额: ["N/A"] }');
  commitRows(orders, ["城市"], [{ 城市: "上海" }, { 城市: "N/A" }], "cities.csv");
  assert.equal(orders.evaluate("JSON.stringify(state.placeholderConfirmations)"), "{}");
  assert.deepEqual(placeholderEntries(orders.evaluate), [["城市", "N/A", "common", 1, [null]]]);

  orders.evaluate("resetAnalysisState()");
  assert.equal(orders.evaluate("JSON.stringify(state.placeholderConfirmations)"), "{}");
  assert.deepEqual(placeholderEntries(orders.evaluate), []);
});
const manualFieldTypes = (evaluate) => JSON.parse(evaluate("JSON.stringify(state.manualFieldTypes)"));
const fieldFigures = (evaluate, field) => JSON.parse(evaluate(`JSON.stringify((({ typeKey, inferredTypeKey, missingCount, uniqueCount, conversionFailureCount }) => ({ typeKey, inferredTypeKey, missingCount, uniqueCount, conversionFailureCount }))(getFieldProfile(${JSON.stringify(field)})))`));

test("confirming a placeholder re-profiles its field: 4 of 5 amounts make it numeric", () => {
  const scope = commitColumns({ 金额: AMOUNT_WITH_NA });
  assert.deepEqual(fieldFigures(scope.evaluate, "金额"), { typeKey: "category", inferredTypeKey: "category", missingCount: 0, uniqueCount: 6, conversionFailureCount: 0 });
  assert.equal(scope.evaluate('confirmPlaceholder("金额", "N/A")'), true);
  assert.deepEqual(fieldFigures(scope.evaluate, "金额"), { typeKey: "numeric", inferredTypeKey: "numeric", missingCount: 1, uniqueCount: 5, conversionFailureCount: 1 });
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(getFieldProfile("金额").conversionFailureSamples)')), ["约500"]);
  assert.deepEqual(placeholderConfirmations(scope.evaluate), { 金额: ["N/A"] });
  assert.equal(scope.evaluate("state.totalMissing"), 1);
  assert.equal(scope.evaluate("state.placeholders[0].confirmed"), true);
  assert.equal(placeholderMessage(scope), "已把「金额」的 1 个「N/A」按空值处理：空值 0 → 1，认不出 0 → 1。只是把这 1 格当作空，这一行没有删，其他字段照常参与分析，所以行数还是 6。「金额」现在识别为数字（原来是文字）。");
});

test("the order fixture goes from 26 to 27 missing values with one confirmation and to 31 with all five", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const missingByField = () => JSON.parse(orders.evaluate("JSON.stringify(Object.fromEntries(state.profiles.map((profile) => [profile.field, profile.missingCount])))"));
  const types = () => JSON.parse(orders.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))"));
  const orderTypes = ["id", "date", "category", "category", "category", "numeric", "numeric", "category"];
  assert.deepEqual(missingByField(), { 订单号: 0, 下单日期: 0, 客户名称: 0, 大区: 0, 产品: 0, 数量: 0, 金额: 0, 备注: 26 });

  orders.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.equal(orders.evaluate("state.totalMissing"), 27);
  assert.deepEqual(fieldFigures(orders.evaluate, "金额"), { typeKey: "numeric", inferredTypeKey: "numeric", missingCount: 1, uniqueCount: 29, conversionFailureCount: 0 });

  orders.evaluate("confirmAllCommonPlaceholders()");
  assert.equal(orders.evaluate("state.totalMissing"), 31);
  assert.deepEqual(missingByField(), { 订单号: 0, 下单日期: 1, 客户名称: 0, 大区: 0, 产品: 0, 数量: 1, 金额: 1, 备注: 28 });
  assert.deepEqual(types(), orderTypes);
  assert.equal(orders.evaluate('getFieldProfile("下单日期").conversionFailureCount'), 0);
  assert.equal(orders.evaluate('getFieldProfile("数量").conversionFailureCount'), 0);
  assert.equal(orders.evaluate("state.placeholders.every((entry) => entry.confirmed)"), true);
  assert.deepEqual(placeholderConfirmations(orders.evaluate), { 下单日期: ["—"], 数量: ["—"], 金额: ["N/A"], 备注: ["N/A", "—"] });
});

test("confirming all common placeholders skips maybe-valid keys and ignored fields and names type changes first", () => {
  const scope = commitColumns({
    金额: ["100", "200", "N/A", "约500", "300", "400", "500"],
    年份: YEARS_WITH_DASHES,
    是否会员: ["有", "无", "有", "无", "有", "有", "有"],
    说明: ["N/A", "甲", "乙", "丙", "丁", "戊", "己"]
  });
  scope.evaluate('changeFieldType("说明", "ignore")');
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(previewAllCommonPlaceholders())")), [
    { field: "金额", typeKey: "numeric", previousTypeKey: "category" },
    { field: "年份", typeKey: "date", previousTypeKey: "category" }
  ]);
  scope.evaluate("confirmAllCommonPlaceholders()");
  assert.deepEqual(placeholderConfirmations(scope.evaluate), { 金额: ["N/A"], 年份: ["—"] });
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")), ["numeric", "date", "category", "ignore"]);
  assert.equal(placeholderMessage(scope), "已把 2 处常见写法按空值处理（「金额」的「N/A」、「年份」的「—」）。「金额」现在识别为数字（原来是文字）；「年份」现在识别为日期（原来是文字）。只是把这些格当作空，行都没有删，所以行数还是 7。");
});

test("confirmed placeholders leave Top 10 and the value counts", () => {
  const scope = commitColumns({ 城市: ["上海", "N/A", "北京", "N/A", "上海", ""], 金额: ["10", "20", "30", "40", "50", "60"] });
  const { evaluate } = scope;
  const cityStats = () => JSON.parse(evaluate('JSON.stringify(buildCategoryStats().find((item) => item.field === "城市"))'));
  assert.deepEqual(cityStats().top.map((item) => item.name), ["上海", "N/A", "北京"]);

  evaluate('confirmPlaceholder("城市", "N/A")');
  const stats = cityStats();
  assert.deepEqual(stats.top.map((item) => [item.name, item.count]), [["上海", 2], ["北京", 1]]);
  assert.equal(stats.total, 3);
  assert.deepEqual(JSON.parse(evaluate('JSON.stringify([...countValues("城市")])')), [["上海", 2], ["北京", 1]]);
});

test("a confirmed placeholder is no longer an ID duplicate, and undoing lists it again", () => {
  const scope = commitColumns({ 工号: ["E1", "E2", "N/A", "E3", "N/A"] });
  const listed = () => JSON.parse(scope.evaluate("JSON.stringify(state.idDuplicates[0].values.map((value) => [value.value, value.count]))"));
  assert.deepEqual(listed(), [["N/A", 2]]);
  scope.evaluate('confirmPlaceholder("工号", "N/A")');
  assert.deepEqual(listed(), []);
  assert.equal(scope.evaluate('getFieldProfile("工号").typeKey'), "id");
  scope.evaluate('undoPlaceholderConfirmation("工号", "N/A")');
  assert.deepEqual(listed(), [["N/A", 2]]);
});

test("confirming dashes in a year column changes its date strategy and type", () => {
  const scope = commitColumns({ 年份: YEARS_WITH_DASHES });
  assert.equal(scope.evaluate('getFieldProfile("年份").typeKey'), "category");
  const preview = JSON.parse(scope.evaluate('JSON.stringify(previewPlaceholderConfirmation("年份", ["—"]))'));
  assert.equal(preview.typeKey, "date");
  assert.equal(preview.estimated, false);
  scope.evaluate('confirmPlaceholder("年份", "—")');
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(getFieldProfile("年份").dateStrategy)')), { order: "none", allowYearOnly: true, granularity: "year", dmyEvidence: 0, mdyEvidence: 0 });
  assert.deepEqual(fieldFigures(scope.evaluate, "年份"), { typeKey: "date", inferredTypeKey: "date", missingCount: 3, uniqueCount: 4, conversionFailureCount: 0 });
});

test("undoing confirmations restores profiles, missing totals, ID duplicates and candidates exactly", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const snapshot = () => orders.evaluate("JSON.stringify({ profiles: state.profiles, totalMissing: state.totalMissing, idDuplicates: state.idDuplicates, placeholders: state.placeholders, types: state.manualFieldTypes, confirmations: state.placeholderConfirmations })");
  const before = snapshot();
  orders.evaluate('confirmPlaceholder("金额", "N/A"); confirmPlaceholder("备注", "—"); confirmPlaceholder("备注", "N/A")');
  assert.notEqual(snapshot(), before);
  orders.evaluate('undoPlaceholderConfirmation("备注", "N/A"); undoPlaceholderConfirmation("金额", "N/A"); undoPlaceholderConfirmation("备注", "—")');
  assert.equal(snapshot(), before);
  assert.equal(placeholderMessage(orders), "已撤销「备注」的「—」：空值 27 → 26，文字统计里重新有「—」这一类。这 1 格重新按原来的文字处理，行数还是 30。");
});

test("manual field types survive confirmations; a type equal to the automatic one is not manual", () => {
  // 9a: inferred numeric, manually category.
  const counts = commitColumns({ 数量: ["1", "2", "N/A", "3", "4", "5"] });
  counts.evaluate('changeFieldType("数量", "category")');
  assert.deepEqual(manualFieldTypes(counts.evaluate), { 数量: "category" });
  counts.evaluate('confirmPlaceholder("数量", "N/A")');
  assert.deepEqual(fieldFigures(counts.evaluate, "数量"), { typeKey: "category", inferredTypeKey: "numeric", missingCount: 1, uniqueCount: 5, conversionFailureCount: 0 });

  // 9b: choosing the automatic type is not a manual type, so the field follows the new inference.
  const same = commitColumns({ 金额: AMOUNT_WITH_NA });
  same.evaluate('changeFieldType("金额", "category")');
  assert.deepEqual(manualFieldTypes(same.evaluate), {});
  same.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.equal(same.evaluate('getFieldProfile("金额").typeKey'), "numeric");

  // 9c: a manual type that the confirmation makes automatic stays manual through the undo.
  const manual = commitColumns({ 金额: AMOUNT_WITH_NA });
  manual.evaluate('changeFieldType("金额", "numeric")');
  assert.deepEqual(manualFieldTypes(manual.evaluate), { 金额: "numeric" });
  manual.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.deepEqual([manual.evaluate('getFieldProfile("金额").typeKey'), manual.evaluate('getFieldProfile("金额").inferredTypeKey')], ["numeric", "numeric"]);
  assert.equal(manual.evaluate("listManualFieldTypes().length > 0"), true);
  manual.evaluate('undoPlaceholderConfirmation("金额", "N/A")');
  assert.deepEqual([manual.evaluate('getFieldProfile("金额").typeKey'), manual.evaluate('getFieldProfile("金额").inferredTypeKey')], ["numeric", "category"]);
  manual.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(manualFieldTypes(manual.evaluate), {});
  assert.equal(manual.evaluate('getFieldProfile("金额").typeKey'), "category");
});

test("restoring automatic types keeps confirmations; ignored fields keep and can undo theirs", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('confirmPlaceholder("金额", "N/A"); confirmPlaceholder("备注", "N/A")');
  orders.evaluate('changeFieldType("数量", "category"); changeFieldType("备注", "ignore")');
  assert.deepEqual(manualFieldTypes(orders.evaluate), { 数量: "category", 备注: "ignore" });
  // The ignored field lists its confirmed key only; its other placeholder is not checked.
  assert.deepEqual(placeholderEntries(orders.evaluate).filter(([field]) => field === "备注"), [["备注", "N/A", "common", 1, [29]]]);
  assert.equal(orders.evaluate('state.placeholders.find((entry) => entry.field === "备注").fieldIgnored'), true);
  assert.equal(orders.evaluate('getFieldProfile("备注").missingCount'), 27);

  orders.evaluate('undoPlaceholderConfirmation("备注", "N/A")');
  assert.deepEqual(placeholderEntries(orders.evaluate).filter(([field]) => field === "备注"), []);
  assert.equal(orders.evaluate('getFieldProfile("备注").typeKey'), "ignore");
  assert.equal(orders.evaluate('getFieldProfile("备注").missingCount'), 26);

  orders.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(placeholderConfirmations(orders.evaluate), { 金额: ["N/A"] });
  assert.equal(orders.evaluate("state.totalMissing"), 27);
  assert.equal(fieldFigures(orders.evaluate, "金额").missingCount, 1);
  assert.equal(orders.evaluate('getFieldProfile("数量").typeKey'), "numeric");
});

test("confirmations stay through another one, and a new import clears both records", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.deepEqual(placeholderConfirmations(orders.evaluate), { 金额: ["N/A"] });
  assert.equal(orders.evaluate("state.totalMissing"), 27);

  orders.evaluate('confirmPlaceholder("备注", "N/A")');

  orders.evaluate('changeFieldType("数量", "category")');
  commitRows(orders, ["城市"], [{ 城市: "上海" }, { 城市: "N/A" }], "cities.csv");
  assert.deepEqual(placeholderConfirmations(orders.evaluate), {});
  assert.deepEqual(manualFieldTypes(orders.evaluate), {});
  assert.equal(orders.evaluate("listManualFieldTypes().length > 0"), false);
});

// Previews are arithmetic on the current profile; they must equal a full re-profile.
function comparePlaceholderPreviews(scope) {
  return JSON.parse(scope.evaluate(`JSON.stringify((() => {
    const result = { checked: 0, estimated: 0, mismatches: [] };
    const fields = [...new Set(state.placeholders.filter((entry) => !entry.confirmed && !entry.fieldIgnored).map((entry) => entry.field))];
    fields.forEach((field) => {
      const pending = state.placeholders.filter((entry) => entry.field === field && !entry.confirmed).map((entry) => entry.key);
      const keySets = pending.length > 1 ? [...pending.map((key) => [key]), pending] : [pending];
      keySets.forEach((keys) => {
        const preview = previewPlaceholderConfirmation(field, keys);
        const full = buildColumnProfile(field, state.rows, state.numberFormatHints[field], [...getConfirmedPlaceholderKeys(field), ...keys]);
        const typeKey = state.manualFieldTypes[field] || full.inferredTypeKey;
        const expected = { typeKey, missingCount: full.missingCount, uniqueCount: full.uniqueCount, conversionFailureCount: full.conversionFailuresByType[typeKey] || 0 };
        const actual = { typeKey: preview.typeKey, missingCount: preview.missingCount, uniqueCount: preview.uniqueCount, conversionFailureCount: preview.conversionFailureCount };
        result.checked += 1;
        if (preview.estimated) result.estimated += 1;
        if (JSON.stringify(actual) !== JSON.stringify(expected)) result.mismatches.push({ field, keys, actual, expected });
      });
    });
    return result;
  })())`));
}

test("placeholder previews equal a full re-profile for single keys and whole fields", async () => {
  const cases = [
    { 金额: AMOUNT_WITH_NA },
    { 是否会员: ["有", "无", "有", "无", "有", "有"] },
    { 金额: ["1,200", "-", " - ", "3,400", "560", "(200)"] },
    { 地区: ["NA", "EU", "APAC", "NA", "EU", "LATAM"] },
    { 姓名: ["张三", "Nan", "李四", "王五"] },
    { 备注: ["Ｎ／Ａ", "－－", "好", "N/A", " N/A "] },
    { 折扣: ["N/A", "N/A", "N/A", "N/A", "N/A"] },
    { 工号: ["E1", "E2", "N/A", "E3", "N/A"] },
    { 日期: ["2024-01-01", "2024-01-02", "—", "2024-01-04", "2024-01-05"] },
    { 年份: YEARS_WITH_DASHES },
    { 姓名: ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "A11", "N/A", "N/A", "A12"] },
    { 金额: ["100", "200", "300", "400", "500", "600", "700", "N/A", "—", "约500"] }
  ];
  let checked = 0;
  let estimated = 0;
  for (const columns of cases) {
    const result = comparePlaceholderPreviews(commitColumns(columns));
    assert.deepEqual(result.mismatches, [], JSON.stringify(columns));
    checked += result.checked;
    estimated += result.estimated;
  }
  // 9a: a manual type wins over the inferred one in the preview too.
  const manual = commitColumns({ 数量: ["1", "2", "N/A", "3", "4", "5"] });
  manual.evaluate('changeFieldType("数量", "category")');
  assert.deepEqual(comparePlaceholderPreviews(manual).mismatches, []);
  // Previews start from what is already confirmed: one of two keys tips the amounts to numeric.
  const combined = commitColumns({ 金额: ["100", "200", "300", "400", "500", "600", "700", "N/A", "—", "约500"] });
  assert.equal(combined.evaluate('previewPlaceholderConfirmation("金额", ["—"]).typeKey'), "category");
  combined.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.equal(combined.evaluate('previewPlaceholderConfirmation("金额", ["—"]).typeKey'), "numeric");
  assert.deepEqual(comparePlaceholderPreviews(combined).mismatches, []);

  const orders = await importStage3Fixture("订单表.csv");
  const orderResult = comparePlaceholderPreviews(orders);
  assert.deepEqual(orderResult.mismatches, []);
  // Four fields: 备注 has two keys, so its whole-field preview is checked as well.
  assert.equal(orderResult.checked, 6);
  // Every key set but the year column's took the arithmetic path.
  assert.ok(checked >= 15);
  assert.equal(checked - estimated, 1);
});

test("confirmations never change the original rows, the data area, CSV exports or duplicate rows", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const { evaluate } = orders;
  evaluate("globalThis.__rowsBefore = state.rows");
  const snapshot = () => evaluate(`JSON.stringify({
    rows: state.rows,
    duplicateRows: state.duplicateRows,
    csv: buildCsvTableContent(state.fields, state.rows.map((row) => state.fields.map((field) => row[field]))),
    cleaned: buildCleanedTable().rows
  })`);
  const before = snapshot();
  evaluate("confirmAllCommonPlaceholders()");
  assert.equal(evaluate("state.placeholders.every((entry) => entry.confirmed)"), true);
  assert.equal(snapshot(), before);
  assert.equal(evaluate("state.rows === __rowsBefore"), true);
  // The data area shows the whole file's own values, the 备注 placeholders too.
  evaluate("renderDataArea()");
  const shown = orders.elements.get("dataTable").innerHTML;
  assert.match(shown, /<td data-row="\d+" data-col="\d+">N\/A<\/td>/);
  assert.match(shown, /<td data-row="\d+" data-col="\d+">—<\/td>/);
});

test("after confirming every order placeholder, no analysis output shows N/A or a placeholder dash", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const renderEverything = () => {
    openStatistics(orders);
    // v3.4.0 commit 6: 已处理 (#checkupHandled) names the spellings treated as blank; asserted below.
    const skipped = new Set(["dataTable", "placeholderDetails", "placeholderMessage", "checkupHandled"]);
    // The only dash the app writes itself here: the conversion column of types without conversion.
    return [...orders.elements].filter(([id]) => !skipped.has(id))
      .map(([id, element]) => `${id}:${element.innerHTML}${element.textContent}`).join("\n")
      .replace(/当前类型无需转换">—<\/span>/g, "");
  };
  const before = renderEverything();
  assert.ok(before.includes("N/A") && before.includes("—"));
  orders.evaluate("confirmAllCommonPlaceholders()");
  const after = renderEverything();
  assert.equal(after.includes("N/A"), false, after.split("\n").filter((line) => line.includes("N/A")).join("\n").slice(0, 600));
  assert.equal(after.includes("—"), false, after.split("\n").filter((line) => line.includes("—")).join("\n").slice(0, 600));
  // 已处理 lists each spelling once, whatever the fields holding it.
  const handled = orders.elements.get("checkupHandled").innerHTML;
  assert.equal(handled.split("「N/A」").length - 1, 1, handled);
  assert.equal(handled.split("「—」").length - 1, 1, handled);
});

test("applying the configuration for another field keeps a manual type set before a confirmation", () => {
  const scope = commitColumns({ 金额: AMOUNT_WITH_NA, 备注: ["好", "差", "好", "差", "好", "中"] });
  scope.evaluate('changeFieldType("金额", "numeric")');
  scope.evaluate('confirmPlaceholder("金额", "N/A")');
  // The confirmation makes numeric automatic for 金额; applying 备注 must not drop its manual record.
  scope.evaluate('changeFieldType("备注", "ignore")');
  assert.deepEqual(manualFieldTypes(scope.evaluate), { 金额: "numeric", 备注: "ignore" });
  scope.evaluate('undoPlaceholderConfirmation("金额", "N/A")');
  assert.deepEqual([scope.evaluate('getFieldProfile("金额").typeKey'), scope.evaluate('getFieldProfile("金额").inferredTypeKey')], ["numeric", "category"]);
  assert.deepEqual(manualFieldTypes(scope.evaluate), { 金额: "numeric", 备注: "ignore" });
});

// v2.5.0 number strategies: each field reads units, 万/亿 and full-width digits
// through its own profile.numberStrategy.
const numberProfile = (evaluate, field) => JSON.parse(evaluate(`JSON.stringify((({ typeKey, numberStrategy, numberReadings, conversionFailureCount, conversionFailureSamples }) => ({ typeKey, numberStrategy, numberReadings, conversionFailureCount, conversionFailureSamples }))(getFieldProfile(${JSON.stringify(field)})))`));

test("the order fixture reads 2200元 and 3500元 as yuan and keeps only N/A as a format problem", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  assert.deepEqual(numberProfile(orders.evaluate, "金额"), {
    typeKey: "numeric",
    numberStrategy: { unit: "元", unitConflict: false, units: { 元: 2 }, allowMagnitude: false, fullwidth: false },
    numberReadings: { unitCount: 2, unitSamples: ["2200元", "3500元"], magnitudeCount: 0, fullwidthCount: 0 },
    conversionFailureCount: 1,
    conversionFailureSamples: ["N/A"]
  });
  assert.deepEqual(JSON.parse(orders.evaluate('JSON.stringify(["2200元", "3500元", "￥15,007", "￥8,250", "N/A"].map((value) => parseFieldNumber("金额", value)))')), [2200, 3500, 15007, 8250, null]);
  assert.deepEqual(qualityPill(orders.elements, "认不出的数字或日期"), { tone: "warning", text: "认不出的数字或日期：3 个值" });
  const amountStats = JSON.parse(orders.evaluate('JSON.stringify(state.numericStats.find((item) => item.field === "金额"))'));
  assert.deepEqual(amountStats, {
    field: "金额", count: 29, invalidCount: 1, mean: 3293.7241379310344, median: 1700, min: 704, max: 15007, sum: 95518,
    q1: 1050, q3: 4600, lowerBound: -4275, upperBound: 9925, outlierCount: 1
  });
  assert.deepEqual(JSON.parse(orders.evaluate('JSON.stringify(state.qualityNumericStats.find((item) => item.field === "金额"))')), amountStats);
});

test("the other stage3 fixtures keep their types and format problem totals", async () => {
  const expected = {
    "成绩表.csv": [["id", "id", "category", "numeric", "numeric", "numeric", "numeric", "numeric"], 3],
    "成绩表-标题无逗号.csv": [["id", "id", "category", "numeric", "numeric", "numeric", "numeric", "numeric"], 3],
    "花名册.xlsx": [["id", "category", "category", "id", "date", "numeric", "id"], 2],
    "门店报表.xlsx": [["id", "id", "category", "date", "numeric", "numeric", "numeric", "category"], 0]
  };
  for (const [fileName, [types, formatProblems]] of Object.entries(expected)) {
    const scope = await importStage3Fixture(fileName);
    assert.deepEqual(importedSummary(scope.evaluate).types, types, fileName);
    assert.equal(qualityPill(scope.elements, "认不出的数字或日期").text, `认不出的数字或日期：${formatProblems} 个值`, fileName);
    assert.equal(scope.evaluate("state.profiles.some((profile) => hasNumberStrategySwitch(profile.numberStrategy))"), false, fileName);
  }
});

test("15 distinct yuan amounts are numeric, while 4G / 5G and 8G-style sizes keep their types", () => {
  const yuan = commitColumns({ 金额: Array.from({ length: 15 }, (_, index) => `${1000 + index * 37}元`) });
  assert.equal(fieldFigures(yuan.evaluate, "金额").typeKey, "numeric");
  const network = commitColumns({ 网络: ["4G", "5G", "5G", "4G", "5G", "3G", "5G", "4G"] });
  assert.equal(fieldFigures(network.evaluate, "网络").typeKey, "category");
  const memory = commitColumns({ 内存: Array.from({ length: 13 }, (_, index) => `${(index + 1) * 4}G`) });
  assert.equal(fieldFigures(memory.evaluate, "内存").typeKey, "id");
});

test("万 amounts are exact integers, so a column of few values gets one bar per value", () => {
  const scope = createScriptContext();
  commitRows(scope, ["件数"], ["0.0001万", "0.0003万", "0.0005万", "0.0007万", "0.001万", "0.0002万", "0.0007万"].map((value) => ({ 件数: value })), "magnitude.csv");
  assert.equal(scope.evaluate('getFieldProfile("件数").typeKey'), "numeric");
  // 1, 2, 3, 5, 7 (twice) and 10: six values, six bars.
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(buildNumberBars(readNumberColumn("件数").values, -Infinity, Infinity))')), { bars: [1, 1, 1, 1, 2, 1], min: 1, max: 10, low: 0, high: 0 });
  put(scope.context, "__magnitudes", ["0.07万", "0.3万", "1万", "2万", "0.5万", "1.15亿"]);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(__magnitudes.map((value) => toNumber(value, buildNumberStrategy(__magnitudes))))")), [700, 3000, 10000, 20000, 5000, 115000000]);
});

test("placeholder previews equal a full re-profile on unit columns and confirmations keep each number strategy", () => {
  const scope = commitColumns({
    金额: ["2200元", "N/A", "1.2万元", "—", "３５００元", "-", "800元", "n/a", "NULL", "约500"],
    重量: ["5kg", "500千克", "N/A", "2kg", "—", "1kg", "-", "3kg", "无", "4kg"],
    数量: ["１２", "—", "３４", "N/A", "５", "6", "－", "--", "7", "8"]
  });
  const strategies = () => JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => profile.numberStrategy))"));
  const before = strategies();
  assert.deepEqual(before, [
    { unit: "元", unitConflict: false, units: { 元: 4 }, allowMagnitude: true, fullwidth: true },
    { unit: "", unitConflict: true, units: { kg: 5, 千克: 1 }, allowMagnitude: false, fullwidth: false },
    { unit: "", unitConflict: false, units: {}, allowMagnitude: false, fullwidth: true }
  ]);
  const result = comparePlaceholderPreviews(scope);
  assert.ok(result.checked >= 10);
  assert.deepEqual(result.mismatches, []);
  scope.evaluate("confirmAllCommonPlaceholders()");
  assert.deepEqual(strategies(), before);
  scope.evaluate('confirmPlaceholder("金额", "-"); confirmPlaceholder("重量", "无")');
  assert.deepEqual(strategies(), before);
  scope.evaluate('undoPlaceholderConfirmation("金额", "N/A"); undoPlaceholderConfirmation("数量", "—")');
  assert.deepEqual(strategies(), before);
  assert.deepEqual(comparePlaceholderPreviews(scope).mismatches, []);
});

test("manual type changes on a unit column use its strategy only while numeric", () => {
  const scope = commitColumns({ 金额: ["2200元", "3500元", "约500", "N/A", "100元", "800元", "待定"] });
  const snapshot = () => JSON.parse(scope.evaluate(`JSON.stringify((() => {
    const profile = getFieldProfile("金额");
    return [profile.typeKey, profile.conversionFailureCount, profile.conversionFailureSamples, state.numericStats.map((item) => [item.count, item.invalidCount, item.mean])];
  })())`));
  assert.deepEqual(snapshot(), ["category", 0, [], []]);
  scope.evaluate('changeFieldType("金额", "numeric")');
  assert.deepEqual(snapshot(), ["numeric", 3, ["约500", "N/A", "待定"], [[4, 3, 1650]]]);
  scope.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.deepEqual(snapshot(), ["numeric", 2, ["约500", "待定"], [[4, 2, 1650]]]);
  scope.evaluate('undoPlaceholderConfirmation("金额", "N/A")');
  assert.deepEqual(snapshot(), ["numeric", 3, ["约500", "N/A", "待定"], [[4, 3, 1650]]]);
  scope.evaluate('changeFieldType("金额", "id")');
  assert.deepEqual(snapshot(), ["id", 0, [], []]);
  assert.equal(scope.evaluate("state.idDuplicates[0].duplicateValueCount"), 0);
  scope.evaluate('changeFieldType("金额", "date")');
  assert.deepEqual(snapshot(), ["date", 7, ["2200元", "3500元", "约500"], []]);
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(snapshot(), ["category", 0, [], []]);
});

test("header detection keeps reading 5kg as text while the analysis reads it as a number", async () => {
  const headerless = await importCsvFile("库存表\r\n苹果,5kg\r\n香蕉,6kg\r\n梨,7kg\r\n桃,8kg\r\n", "headerless.csv");
  assert.deepEqual(JSON.parse(headerless.evaluate("JSON.stringify([state.headerDetection.headerRowNumber, state.fields, state.rows.length])")), [2, ["苹果", "5kg"], 3]);
  assert.equal(headerless.evaluate('getFieldProfile("5kg").typeKey'), "numeric");
  const titled = await importCsvFile("库存表\r\n水果,重量\r\n苹果,5kg\r\n香蕉,6kg\r\n梨,7kg\r\n", "titled.csv");
  assert.deepEqual(JSON.parse(titled.evaluate("JSON.stringify([state.headerDetection.headerRowNumber, state.fields, state.rows.length])")), [2, ["水果", "重量"], 3]);
  assert.equal(titled.evaluate('getFieldProfile("重量").typeKey'), "numeric");
});

// Numeric-looking category fields: placeholder spellings (confirmed or not) and
// missing values are left out of the count, the share and the samples.
const numericLooking = (evaluate) => JSON.parse(evaluate("JSON.stringify(state.numericLooking)"));

test("the reported amounts with N/A and 约500 are not numeric-looking: without N/A, 4 of 5 is the numeric threshold", () => {
  const scope = commitColumns({ 金额: AMOUNT_WITH_NA });
  assert.equal(fieldFigures(scope.evaluate, "金额").typeKey, "category");
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(getFieldProfile("金额").numericLooking)')), { valueCount: 5, numericCount: 4, samples: ["约500"] });
  assert.deepEqual(numericLooking(scope.evaluate), []);
});

test("floors 1, 2, 3, B1, B2 are numeric-looking (an accepted false hint)", () => {
  const scope = commitColumns({ 楼层: ["1", "2", "3", "B1", "B2"] });
  assert.deepEqual(numericLooking(scope.evaluate), [{ field: "楼层", valueCount: 5, numericCount: 3, ratio: 0.6, samples: ["B1", "B2"] }]);
});

test("a year column with dashes is not numeric-looking", () => {
  const scope = commitColumns({ 年份: YEARS_WITH_DASHES });
  assert.equal(fieldFigures(scope.evaluate, "年份").typeKey, "category");
  assert.deepEqual(numericLooking(scope.evaluate), []);
});

test("numeric-looking fields list up to three unconvertible samples and never a placeholder spelling", () => {
  const scope = commitColumns({
    评分: ["1", "N/A", "2", "5", "—", "4", "非常愿意", "一般", "3", "-", "", "Ｎ／Ａ"],
    金额: ["1200", "800", "面议", "1500", "面议", "900", "700", "面议", "650", "1100", "N/A", "—"],
    报价: ["1200", "待定", "800", "待定", "1500", "待定", "NULL", "", "无", "--", "", "n/a"],
    价格: ["1200元", "800", "约500", "待定", "1500元", "900", "N/A", "—", "", "", "", ""]
  });
  assert.deepEqual(numericLooking(scope.evaluate), [
    { field: "评分", valueCount: 7, numericCount: 5, ratio: 5 / 7, samples: ["非常愿意", "一般"] },
    { field: "金额", valueCount: 10, numericCount: 7, ratio: 0.7, samples: ["面议"] },
    { field: "报价", valueCount: 6, numericCount: 3, ratio: 0.5, samples: ["待定"] },
    { field: "价格", valueCount: 6, numericCount: 4, ratio: 4 / 6, samples: ["约500", "待定"] }
  ]);
  const placeholderSamples = JSON.parse(scope.evaluate("JSON.stringify(state.numericLooking.flatMap((item) => item.samples).filter((sample) => placeholderKey(sample)))"));
  assert.deepEqual(placeholderSamples, []);
});

test("a field with only four values is not numeric-looking", () => {
  const scope = commitColumns({ 金额: ["1200", "800", "约500", "1500"] });
  assert.equal(fieldFigures(scope.evaluate, "金额").typeKey, "category");
  assert.deepEqual(numericLooking(scope.evaluate), []);
});

test("numeric-looking hints follow applied types and confirmations", () => {
  const scope = commitColumns({
    楼层: ["1", "2", "3", "B1", "B2", "1", "2", "3", "4", "B1", "1", "2"],
    房号: ["101", "102", "103", "104", "105", "106", "107", "A1", "B2", "C3", "D4", "N/A"]
  });
  const fields = () => numericLooking(scope.evaluate).map((item) => item.field);
  // 房号 starts as an ID: 12 distinct values, 7 of 12 numeric.
  assert.equal(fieldFigures(scope.evaluate, "房号").typeKey, "id");
  assert.deepEqual(fields(), ["楼层"]);

  scope.evaluate('changeFieldType("楼层", "numeric")');
  assert.deepEqual(fields(), []);
  scope.evaluate('changeFieldType("楼层", "ignore")');
  assert.deepEqual(fields(), []);
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(fields(), ["楼层"]);

  // Confirming N/A leaves 11 values, so 房号 is no longer an ID but a category.
  scope.evaluate('confirmPlaceholder("房号", "N/A")');
  assert.equal(fieldFigures(scope.evaluate, "房号").typeKey, "category");
  assert.deepEqual(numericLooking(scope.evaluate)[1], { field: "房号", valueCount: 11, numericCount: 7, ratio: 7 / 11, samples: ["A1", "B2", "C3"] });
  scope.evaluate('undoPlaceholderConfirmation("房号", "N/A")');
  assert.deepEqual(fields(), ["楼层"]);
});

test("numeric-looking hints are cleared on reset and replaced on every import", () => {
  const scope = commitColumns({ 楼层: ["1", "2", "3", "B1", "B2"] });
  assert.equal(numericLooking(scope.evaluate).length, 1);
  commitRows(scope, ["金额"], ["1", "2", "3", "4", "5"].map((value) => ({ 金额: value })), "next.csv");
  assert.deepEqual(numericLooking(scope.evaluate), []);
  commitRows(scope, ["楼层"], ["1", "2", "3", "B1", "B2"].map((value) => ({ 楼层: value })), "again.csv");
  scope.evaluate("resetAnalysisState()");
  assert.deepEqual(numericLooking(scope.evaluate), []);
});

// [field, type, failures counted by the shared check, profile count] per field and type.
const conversionCheckCounts = (scope) => JSON.parse(scope.evaluate(`JSON.stringify(state.profiles.flatMap((profile) => ["numeric", "date"].map((typeKey) => {
  const fails = getProfileConversionCheck(profile, typeKey);
  const count = state.rows.filter((row) => !isMissingOrConfirmed(row[profile.field], profile.confirmedKeys) && fails(row[profile.field])).length;
  return [profile.field, typeKey, count, profile.conversionFailuresByType[typeKey]];
})))`));

test("guard: the shared conversion check counts every field's failures as its profile does, for both types", async () => {
  const scopes = await importEveryQualityFile();
  // v3.3.0: 11 stage3 fixtures (en-subtotal.csv) and 8 examples.
  assert.equal(scopes.length, 19);
  const orders = scopes.find(([fileName]) => fileName === "订单表.csv")[1];
  orders.evaluate("confirmAllCommonPlaceholders()");
  scopes.push(["订单表.csv（全部确认后）", orders]);
  for (const [fileName, scope] of scopes) {
    const counts = conversionCheckCounts(scope);
    assert.ok(counts.length >= 2, fileName);
    for (const [field, typeKey, count, expected] of counts) assert.equal(count, expected, `${fileName} ${field} ${typeKey}`);
  }
  assert.equal(orders.evaluate("getProfileConversionCheck(state.profiles[0], \"category\")"), null);
});

test("guard: profiles keep the placeholder keys they counted as missing", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const keys = () => JSON.parse(orders.evaluate("JSON.stringify(state.profiles.map((profile) => [profile.field, profile.confirmedKeys, getConfirmedPlaceholderKeys(profile.field)]))"));
  assert.ok(keys().every(([, kept, current]) => kept.length === 0 && current.length === 0));
  orders.evaluate("confirmAllCommonPlaceholders()");
  for (const [field, kept, current] of keys()) assert.deepEqual(kept, current, field);
  assert.deepEqual(keys().find(([field]) => field === "备注")[1], ["N/A", "—"]);
  orders.evaluate('undoPlaceholderConfirmation("备注", "N/A")');
  assert.deepEqual(keys().find(([field]) => field === "备注")[1], ["—"]);
  // A copy: changing the confirmations later never changes a built profile.
  orders.evaluate('state.placeholderConfirmations["备注"].push("x")');
  assert.deepEqual(keys().find(([field]) => field === "备注")[1], ["—"]);
});

test("guard: ID grouping lists each value's rows in first-appearance order", () => {
  const { evaluate } = createScriptContext();
  const groups = JSON.parse(evaluate(`JSON.stringify((() => {
    const rows = ["B", " A", "", "B", "N/A", "A ", "C", "N/A", "B"].map((value) => ({ 编号: value }));
    const plain = groupIdValueIndexes(rows, "编号", []);
    const confirmed = groupIdValueIndexes(rows, "编号", ["N/A"]);
    return { plain: [...plain.indexesByValue], plainCount: plain.nonMissingCount, confirmed: [...confirmed.indexesByValue], sorted: sortIdDuplicates(plain.indexesByValue) };
  })())`));
  assert.deepEqual(groups.plain, [["B", [0, 3, 8]], ["A", [1, 5]], ["N/A", [4, 7]], ["C", [6]]]);
  assert.equal(groups.plainCount, 8);
  assert.deepEqual(groups.confirmed, [["B", [0, 3, 8]], ["A", [1, 5]], ["C", [6]]]);
  assert.deepEqual(groups.sorted, [["B", [0, 3, 8]], ["A", [1, 5]], ["N/A", [4, 7]]]);

  // The most frequent value is not the first one here, so the order tells the rule apart:
  // B (3 times) first, then A and C (2 times each) by first appearance.
  const ordered = JSON.parse(evaluate(`JSON.stringify((() => {
    const rows = ["A", "B", "A", "B", "C", "B", "C"].map((value) => ({ 编号: value }));
    const { indexesByValue } = groupIdValueIndexes(rows, "编号", []);
    const summary = buildIdDuplicateSummary(rows, ["编号"], [{ field: "编号", typeKey: "id" }], () => null);
    return { sorted: sortIdDuplicates(indexesByValue).map(([value]) => value), summary: summary[0].values.map((item) => item.value), mostlyRepeated: summary[0].mostlyRepeated };
  })())`));
  assert.deepEqual(ordered.sorted, ["B", "A", "C"]);
  assert.equal(ordered.mostlyRepeated, false);
  assert.deepEqual(ordered.summary, ["B", "A", "C"]);
});
const totalLines = (scope) => suspectedTotals(scope).map((item) => item.line);

test("v2.8.0 labels: whole cells only, with a short Chinese prefix, notes and colons removed", () => {
  const { context, evaluate } = createScriptContext();
  const label = (value) => {
    put(context, "__value", value);
    return evaluate("totalRowLabel(__value)");
  };
  const matches = {
    "合计": "合计", "合\u3000计": "合计", "合计：": "合计", "合计:": "合计", "合计（元）": "合计", "合计(元)": "合计", "合计（元）：": "合计", "合计：（元）": "合计",
    "上海 小计": "上海小计", "华东区合计": "华东区合计", "总计": "总计", "总和": "总和", "汇总": "汇总", "汇\u3000总": "汇总", "总 和": "总和", "累计": "累计", "本月累计": "本月累计",
    "TOTAL": "TOTAL", "Grand total:": "Grandtotal", "Total (USD)": "Total", "Sub-total": "Sub-total", "Sub total": "Subtotal", "sum": "sum", "\uFF54\uFF4F\uFF54\uFF41\uFF4C": "total", "\u017Fum": "sum", "T o t a l": "Total",
    [`${"一".repeat(12)}合计`]: `${"一".repeat(12)}合计`
  };
  for (const [value, expected] of Object.entries(matches)) assert.equal(label(value), expected, JSON.stringify(value));
  const others = [`${"一".repeat(13)}合计`, "合计金额", "小计说明", "Total Sales", "SUMMARY", "统计", "共计", "合共", "", "   ", "\u3000",
    "（合计）", "合计（元）（含税）", "合计[元]", "合计【元】", "Sub\u2010total", "合\u200B计"];
  for (const value of others) assert.equal(label(value), "", JSON.stringify(value));
  for (const expression of ["12", 'new Date("2024-01-01")', "null", "undefined", "true"]) {
    assert.equal(evaluate(`totalRowLabel(${expression})`), "", expression);
  }
});

test("v2.8.0 labels: a prefix that is only a status word is no label, a longer one still is", async () => {
  const { context, evaluate } = createScriptContext();
  const label = (value) => {
    put(context, "__value", value);
    return evaluate("totalRowLabel(__value)");
  };
  for (const value of ["已汇总", "未汇总", "不累计", "无合计", "無合计", "非合计", "待汇总", "是否汇总", "尚未汇总", "暂未汇总", "暂不汇总", "暫未匯總", "暫不匯總", "已匯總", "未合計", "已 汇总", "已\u3000匯總"]) {
    assert.equal(label(value), "", value);
  }
  // The whole prefix must be the status word: these only begin or end with one.
  for (const value of ["南非小计", "东非合计", "上海小计", "无锡合计", "未名湖小计", "不丹合计", "已汇总合计"]) {
    assert.equal(label(value), value, value);
  }
  // A status column must neither be flagged nor split the details of the real total.
  const scope = await importCsvFile(totalsCsv([["名", "状态", "数量"], ["A", "已汇总", 2], ["B", "处理中", 1], ["C", "已汇总", 1], ["D", "处理中", 2], ["E", "处理中", 3], ["合计", "", 9]]));
  assert.deepEqual(suspectedTotals(scope).map((item) => [item.line, item.label, item.matches[0].rowCount]), [[7, "合计", 5]]);
});

test("v2.8.0 labels: traditional keywords count, with a prefix and full-width spaces", async () => {
  const { context, evaluate } = createScriptContext();
  const label = (value) => {
    put(context, "__value", value);
    return evaluate("totalRowLabel(__value)");
  };
  for (const value of ["合計", "總計", "小計", "總和", "匯總", "彙總", "累計", "台北小計"]) assert.equal(label(value), value, value);
  assert.equal(label("合\u3000計"), "合計");
  assert.equal(label("匯 總"), "匯總");
  assert.equal(label("合計金額"), "");
  assert.deepEqual(totalLines(await importCsvFile(totalsCsv([["名", "额"], ["甲", 10], ["乙", 20], ["台北小計", 30], ["丙", 5], ["總計", 35]]))), [4, 6]);
});

test("v2.8.0 labels: the prefilter lets through every keyword and every code point that normalizes into a keyword character", () => {
  const { evaluate } = createScriptContext();
  const prefilter = evaluate("TOTAL_LABEL_PREFILTER");
  for (const keyword of ["合计", "总计", "小计", "总和", "汇总", "累计", "合計", "總計", "小計", "總和", "匯總", "彙總", "累計", "total", "TOTAL", "sum", "SUM"]) {
    assert.ok(prefilter.test(keyword), keyword);
  }
  const keywordCharacters = new Set("合计总小和汇累計總匯彙totalsumgrandbTOTALSUMGRANDB");
  const missed = [];
  let checked = 0;
  for (let code = 0x80; code <= 0x10ffff; code += 1) {
    if (code >= 0xd800 && code <= 0xdfff) continue;
    const character = String.fromCodePoint(code);
    const normalized = character.normalize("NFKC");
    if (normalized === character || ![...normalized].some((piece) => keywordCharacters.has(piece))) continue;
    checked += 1;
    if (!prefilter.test(character)) missed.push(code.toString(16));
  }
  assert.ok(checked > 500);
  assert.deepEqual(missed, []);
});

test("v2.8.0 performance: a text file without labels never normalizes a plain cell and no numbers are read", async () => {
  const scope = await importCsvFile(totalsCsv([["名", "额"], ["甲", "1"], ["乙", "2"], ["丙", "3"]]));
  const calls = JSON.parse(scope.evaluate(`JSON.stringify((() => {
    const original = String.prototype.normalize;
    let normalized = 0;
    String.prototype.normalize = function (...args) { normalized += 1; return original.apply(this, args); };
    const rows = Array.from({ length: 200 }, (_, index) => ({ 名: "门店" + index, 额: String(index) }));
    const result = buildSuspectedTotalSummary(rows, ["名", "额"], [{ field: "额", typeKey: "numeric", get numberStrategy() { throw new Error("read the number strategy"); }, confirmedKeys: [] }], () => null);
    String.prototype.normalize = original;
    return { normalized, result };
  })())`));
  assert.deepEqual(calls, { normalized: 0, result: [] });
});

test("v2.8.0 performance: a rebuild reuses the labels found on import, without scanning the cells again", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  const labelChecks = JSON.parse(store.evaluate(`JSON.stringify((() => {
    const original = totalRowLabel;
    let calls = 0;
    totalRowLabel = (value) => { calls += 1; return original(value); };
    changeFieldType("销售额", "category");
    const rebuild = calls;
    findTotalLabelRows(state.rows, state.fields);
    totalRowLabel = original;
    return { rebuild, scanned: calls > rebuild, kept: state.suspectedTotals.length };
  })())`));
  assert.deepEqual(labelChecks, { rebuild: 0, scanned: true, kept: 1 });
});

test("v2.8.0 fixtures: the store report's row 33 and the region table match known-issues.json", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  const region = await importStage3Fixture("分区小计表.csv");
  const pick = (scope) => suspectedTotals(scope).map((item) => ({ line: item.line, label: item.label, field: item.field, matches: item.matches }));
  assert.deepEqual(pick(store), knownIssues["门店报表.xlsx"].suspectedTotals);
  assert.deepEqual(pick(region), knownIssues["分区小计表.csv"].suspectedTotals);
  assert.deepEqual(importedSummary(region.evaluate).types, knownIssues["分区小计表.csv"].expectedTypes.map((item) => item.expected));
  assert.equal(region.evaluate("state.headerDetection"), null);
  assert.equal(region.evaluate("state.totalMissing"), knownIssues["分区小计表.csv"].expectedTotals.totalMissing);
});

test("v2.8.0 fixtures: no other fixture or example has a suspected total or a formula error (v2.11.0: the sample button's file has one total)", async () => {
  const scopes = await importEveryQualityFile();
  assert.deepEqual(scopes.filter(([, scope]) => suspectedTotals(scope).length).map(([fileName]) => fileName), ["en-formula-errors.xlsx", "en-subtotal.csv", "分区小计表.csv", "门店报表.xlsx", "sample-orders-en.csv", "sample-orders.csv"]);
  assert.deepEqual(scopes.filter(([, scope]) => formulaErrors(scope).length).map(([fileName]) => fileName), ["en-formula-errors.xlsx", "公式错误.xlsx"]);
});

test("v2.8.0 totals: the three ranges, each tried in order", async () => {
  const cases = [
    // No detail above the first row: only the whole table can match.
    [[["名", "额"], ["合计", 30], ["A", 10], ["B", 20]], [[2, "all", 3, 4, 2]]],
    [[["名", "额"], ["A", 10], ["合计", 60], ["B", 20], ["C", 30]], [[3, "all", 2, 5, 3]]],
    // The total below subtotals adds up the details only, not the subtotals.
    [[["名", "额"], ["A", 10], ["小计", 10], ["B", 20], ["小计", 20], ["总计", 30]], [[3, "segment", 2, 2, 1], [5, "segment", 4, 4, 1], [6, "above", 2, 4, 2]]],
    // Two totals in a row: the second has no detail since the first, so it matches everything above.
    [[["名", "额"], ["A", 10], ["B", 20], ["小计", 30], ["合计", 30]], [[4, "segment", 2, 3, 2], [5, "above", 2, 3, 2]]],
    // Returns count as negative; a total can be negative.
    [[["名", "额"], ["A", 100], ["退货", -30], ["合计", 70]], [[4, "segment", 2, 3, 2]]],
    [[["名", "额"], ["A", -10], ["B", -20], ["合计", -30]], [[4, "segment", 2, 3, 2]]]
  ];
  for (const [rows, expected] of cases) {
    const scope = await importCsvFile(totalsCsv(rows));
    const actual = suspectedTotals(scope).map((item) => [item.line, item.matches[0].scope, item.matches[0].firstLine, item.matches[0].lastLine, item.matches[0].rowCount]);
    assert.deepEqual(actual, expected, JSON.stringify(rows));
  }
});

test("v2.8.0 totals: columns that match different ranges are grouped by range", async () => {
  // 额 adds up since the subtotal, 量 only over every detail above it.
  const scope = await importCsvFile(totalsCsv([["名", "额", "量"], ["A", 10, 1], ["B", 20, 2], ["小计", 30, 99], ["C", 40, 4], ["D", 50, 5], ["总计", 90, 12]]));
  const last = suspectedTotals(scope).find((item) => item.line === 7);
  assert.deepEqual(last.matches.map((match) => [match.scope, match.fields, match.firstLine, match.lastLine, match.rowCount, match.contiguous]), [
    ["segment", ["额"], 5, 6, 2, true],
    ["above", ["量"], 2, 6, 4, false]
  ]);
});

test("v2.8.0 totals: counterexamples stay silent, the tolerance is 0.5% of the sum", async () => {
  const silent = [
    [["名", "额"], ["A", 10], ["B", 20], ["合计", 31]],
    [["名", "额"], ["合计", 99], ["A", 10], ["B", 20]],
    // Adds up but says nothing.
    [["名", "额"], ["A", 10], ["B", 20], ["C", 30]],
    // A zero sum never matches, not even a zero cell.
    [["名", "额"], ["A", 5], ["退货", -5], ["合计", 0]],
    [["名", "额"], ["A", 100], ["B", 100], ["合计", 201.2]],
    // Only an empty or unreadable cell on the total row.
    [["名", "额"], ["A", 10], ["B", 20], ["C", 30], ["合计", ""]],
    [["名", "额"], ["A", 10], ["B", 20], ["C", 5], ["D", 5], ["E", 5], ["合计", "见附表"]],
    [["名", "额"], ["A", 10], ["B", 20], ["C", 5], ["D", 5], ["E", 5], ["合计", "N/A"]],
    // No numeric field at all.
    [["名", "说明"], ["A", "甲"], ["合计", "乙"]]
  ];
  for (const rows of silent) assert.deepEqual(totalLines(await importCsvFile(totalsCsv(rows))), [], JSON.stringify(rows));
  assert.deepEqual(totalLines(await importCsvFile(totalsCsv([["名", "额"], ["A", 100], ["B", 100], ["合计", 201]]))), [4]);
});

test("v2.8.0 totals: one column is enough, ratio columns and cells that are not numbers stay out", async () => {
  const scope = await importCsvFile(totalsCsv([["名", "额", "量", "比"], ["A", 10, 1, "0.2"], ["B", 20, "", "0.3"], ["C", "待定", 2, "0.4"], ["D", 5, 1, "0.5"], ["E", 5, 1, "0.1"], ["F", 5, 1, "0.2"], ["合计", 45, 6, "0.28"]]));
  const [item] = suspectedTotals(scope);
  assert.equal(item.line, 8);
  assert.deepEqual(item.matches.map((match) => [match.scope, match.fields, match.firstLine, match.lastLine, match.rowCount, match.contiguous]), [["segment", ["额", "量"], 2, 7, 5, false]]);
});

test("v2.8.0 totals: rows whose label did not add up go back among the details for one more check", async () => {
  // Row 3 only says 合计 in its note: the real total below must not get lost.
  const note = await importCsvFile(totalsCsv([["名", "备注", "额"], ["A", "", 10], ["B", "合计", 20], ["C", "", 30], ["总计", "", 60]]));
  assert.deepEqual(suspectedTotals(note).map((item) => [item.line, item.label, item.matches[0].firstLine, item.matches[0].lastLine, item.matches[0].rowCount]), [[5, "总计", 2, 4, 3]]);
  // A wrong subtotal must not take the rows that passed the first check down with it.
  assert.deepEqual(totalLines(await importCsvFile(totalsCsv([["名", "额"], ["A", 10], ["B", 20], ["小计", 35], ["C", 40], ["D", 50], ["小计", 90], ["总计", 120]]))), [7, 8]);
  // Labels on every row: no plain detail, so equal neighbours are not totals.
  assert.deepEqual(totalLines(await importCsvFile(totalsCsv([["城市", "类型", "额"], ["上海", "小计", 100], ["杭州", "小计", 100], ["宁波", "小计", 300]]))), []);
  // Only one more check: the total below the note and two subtotals stays out (known limit).
  assert.deepEqual(totalLines(await importCsvFile(totalsCsv([["名", "备注", "额"], ["a", "合计", 10], ["b", "", 20], ["上海小计", "", 30], ["c", "", 40], ["d", "", 50], ["杭州小计", "", 90], ["总计", "", 120]]))), [4, 7]);
  // The row checked again is no addend of its own "whole table" range.
  const top = await importCsvFile(totalsCsv([["名", "备注", "额"], ["总计", "", 60], ["A", "", 10], ["B", "合计", 20], ["C", "", 30]]));
  assert.deepEqual(suspectedTotals(top).map((item) => [item.line, item.matches[0].scope, item.matches[0].firstLine, item.matches[0].lastLine, item.matches[0].rowCount]), [[2, "all", 3, 5, 3]]);
});

test("v2.8.0 totals: huge values neither match by overflow nor hide a later segment", async () => {
  assert.deepEqual(totalLines(await importCsvFile(totalsCsv([["名", "额"], ["A", "1e308"], ["B", "1e308"], ["合计", 5]]))), []);
  assert.deepEqual(totalLines(await importCsvFile(totalsCsv([["名", "额"], ["A", "1e308"], ["B", "1e308"], ["小计", "1e308"], ["C", 1], ["D", 2], ["小计", 3]]))), [7]);
  const absorbed = await importCsvFile(totalsCsv([["名", "额"], ["A", "100000000000000000"], ["小计", "100000000000000000"], ["B", 1], ["C", 1], ["小计", 2]]));
  assert.deepEqual(totalLines(absorbed), [3, 6]);
});

test("v2.8.0 totals: numbers read with the field's strategy, labels in any field, the first one in field order", async () => {
  const units = await importCsvFile(totalsCsv([["名", "额"], ["A", "1万"], ["B", "2万"], ["合计", "3万"]]));
  assert.deepEqual(totalLines(units), [4]);
  const first = await importCsvFile(totalsCsv([["名", "备注", "额"], ["A", "", 10], ["B", "", 20], ["华东合计", "小计", 30]]));
  assert.deepEqual(suspectedTotals(first).map((item) => [item.field, item.label]), [["名", "华东合计"]]);
  const store = await importStage3Fixture("门店报表.xlsx");
  store.evaluate('changeFieldType("门店编号", "ignore")');
  assert.deepEqual(totalLines(store), [33]);
  assert.equal(suspectedTotals(store)[0].field, "门店编号");
});

test("v2.8.0 refresh: field configuration and confirmations rebuild the totals", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  const status = store.elements.get("statusPanel").textContent;
  store.evaluate('changeFieldType("销售额", "category")');
  assert.deepEqual(suspectedTotals(store)[0].matches[0].fields, ["成本"]);
  store.evaluate('changeFieldType("成本", "category")');
  assert.deepEqual(suspectedTotals(store), []);
  store.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(totalLines(store), [33]);
  assert.equal(store.elements.get("statusPanel").textContent, status);

  const placeholder = await importCsvFile(totalsCsv([["名", "额"], ["A", 10], ["B", "N/A"], ["C", "N/A"], ["D", 20], ["合计", 30]]));
  assert.equal(placeholder.evaluate('getFieldProfile("额").typeKey'), "category");
  assert.deepEqual(totalLines(placeholder), []);
  placeholder.evaluate('confirmPlaceholder("额", "N/A")');
  assert.deepEqual(totalLines(placeholder), [6]);
  placeholder.evaluate('undoPlaceholderConfirmation("额", "N/A")');
  assert.deepEqual(totalLines(placeholder), []);
});

test("v2.8.0 state: a later commit and resetAnalysisState() clear the labels and the totals", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  assert.equal(store.evaluate("state.totalLabelRows.length"), 1);
  put(store.context, "__plainRows", [{ 城市: "上海" }]);
  store.evaluate('commitTabularData(["城市"], __plainRows, "later.csv", state.activeImportId)');
  assert.equal(store.evaluate("state.totalLabelRows.length"), 0);
  assert.equal(store.evaluate("state.suspectedTotals.length"), 0);
  const again = await importStage3Fixture("门店报表.xlsx");
  again.evaluate("resetAnalysisState()");
  assert.equal(again.evaluate("state.totalLabelRows.length"), 0);
  assert.equal(again.evaluate("state.suspectedTotals.length"), 0);
});

test("v2.8.0 totals: the check changes nothing, the rows and every count stay as they were", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  // Row 33 still counts as data: known-issues.json S5.
  assert.equal(store.evaluate("state.rows.length"), 29);
  assert.equal(store.evaluate("state.totalMissing"), 4);
  assert.equal(store.evaluate('getQualityNumericStats().find((stat) => stat.field === "销售额").count'), 29);
  assert.equal(store.evaluate('getQualityNumericStats().find((stat) => stat.field === "销售额").outlierCount'), 1);
  assert.equal(store.evaluate('state.rows[28]["门店编号"]'), "合计");
  assert.equal(store.evaluate('Object.keys(state.rows[28]).join("|")'), "门店编号|门店名称|城市|开业日期|销售额|成本|毛利率|店长");
});

// v2.9.0: date styles, constant columns and look-alike values, only hints. The guard below
// keeps everything v2.8.1 computed; the fixture 写法不一致.csv holds what the checks look for.
test("v2.9.0 fixture: 写法不一致.csv has the bytes, types and totals of known-issues.json", async () => {
  const bytes = fs.readFileSync(path.join(STAGE3_FIXTURES, "写法不一致.csv"));
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const text = bytes.toString("utf8");
  assert.equal(text.split("\r\n").length - 1, 25);
  assert.equal(text.split("\n").length - 1, 25);
  // The cells that are the point of the fixture, written as escapes here too.
  assert.ok(text.includes("\u3000华东,"));
  assert.ok(text.includes("华东\u200B,"));
  assert.ok(text.includes("\uFF28\uFF24,"));

  const scope = await importStage3Fixture("写法不一致.csv");
  const expected = knownIssues["写法不一致.csv"];
  const summary = importedSummary(scope.evaluate);
  assert.equal(summary.rows, expected.dataRows);
  assert.deepEqual(summary.fields, expected.expectedTypes.map((item) => item.field));
  assert.deepEqual(summary.types, expected.expectedTypes.map((item) => item.expected));
  assert.equal(summary.duplicateRows, expected.expectedTotals.duplicateRows);
  assert.equal(summary.totalMissing, expected.expectedTotals.totalMissing);
  assert.equal(scope.evaluate("state.profiles.reduce((sum, profile) => sum + profile.conversionFailureCount, 0)"), expected.expectedTotals.formatProblems);
  assert.equal(scope.evaluate("state.headerDetection"), null);
  // ID duplicates compare as before: SKU-002 with a trailing space repeats, sku-001 does not.
  assert.deepEqual(idDuplicates(scope.evaluate).map((item) => [item.field, item.values.map((value) => [value.value, value.count, value.rowNumbers])]), [["商品编号", [["SKU-002", 2, [4, 5]]]]]);
});

// The state v2.8.1 computed, by file: profiles, statistics, quality figures, existing problem rows.
// v4.2.0 ②: only the types' names in the profiles changed (数值 → 数字, 分类 → 文字, ID → 编号): the 26 states, with just
// those replaced, are byte for byte the same.
// v4.2.0 ③: the statistics of a column have sum instead of std: without those two the 26 states are byte for byte the same.
// Regenerate tests/fixtures/v2.8.1-guard.json (see docs/TESTING.md) or remove this guard in the
// version that changes these results on purpose, and say so in its PR.
const V281_GUARD_KINDS = ["missing", "formulaError", "conversion", "outlier", "duplicateRows", "suspectedTotal", "idDuplicate", "placeholder", "parseWarnings"];
const v281GuardDigest = (scope) => crypto.createHash("sha256").update(scope.evaluate(`JSON.stringify({
  rows: state.rows, profiles: state.profiles, numericStats: state.numericStats, qualityNumericStats: state.qualityNumericStats, categoryStats: state.categoryStats,
  duplicateRows: state.duplicateRows, totalMissing: state.totalMissing, idDuplicates: state.idDuplicates, placeholders: state.placeholders, numericLooking: state.numericLooking,
  suspectedTotals: state.suspectedTotals, formulaErrors: state.formulaErrors, dedup: state.rows.length - state.duplicateRows,
  problems: listProblemCategories().filter((category) => ${JSON.stringify(V281_GUARD_KINDS)}.includes(category.kind)).map((category) => [category, listProblemRows(category).items])
})`)).digest("hex").slice(0, 32);

test("v2.9.0 guard: everything v2.8.1 computed stays the same on the stage3 fixtures and examples", async () => {
  const expected = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "v2.8.1-guard.json"), "utf8"));
  const actual = {};
  for (const fileName of STAGE3_IMPORT_FILES) {
    if (["写法不一致.csv", "en-issues.csv", "en-formula-errors.xlsx", "en-subtotal.csv"].includes(fileName)) continue;
    const scope = await importStage3Fixture(fileName);
    actual[fileName] = v281GuardDigest(scope);
    scope.evaluate("confirmAllCommonPlaceholders()");
    actual[`${fileName}（全部确认后）`] = v281GuardDigest(scope);
  }
  for (const fileName of EXAMPLE_CSV_FILES) {
    // v2.11.0: the new sample is newer than the guard, like 写法不一致.csv above.
    if (["sample-orders.csv", "sample-orders-en.csv"].includes(fileName)) continue;
    const scope = await importCsvFile(readExampleCsv(fileName), fileName);
    actual[fileName] = v281GuardDigest(scope);
    scope.evaluate("confirmAllCommonPlaceholders()");
    actual[`${fileName}（全部确认后）`] = v281GuardDigest(scope);
  }
  assert.deepEqual(actual, expected);
});

const dateStylesOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.dateStyles)"));

// [written, order, style].
const DATE_STYLE_CASES = [
  ["2024-05-06", "none", "ymdDash"], ["2024-5-6", "none", "ymdDash"], ["2024/05/06", "none", "ymdSlash"], ["2024/5/6", "none", "ymdSlash"],
  ["2024.5.6", "none", "ymdDot"], ["2024年5月6日", "none", "chinese"], ["2024年5月6", "none", "chinese"], ["2024 年 5 月 6 日", "none", "chinese"],
  ["2024-05-06 10:30", "none", "ymdDash"], ["2024-05-06T10:30:00Z", "none", "ymdDash"], ["06/05/2024", "dmy", "dmy"], ["06/05/2024", "mdy", "mdy"],
  ["06-05-2024", "dmy", "dmy"], ["06.05.2024", "mdy", "mdy"],
  ["06/05/2024", "none", null], ["06/05/2024", "conflict", null], ["05/05/2024", "none", "dayMonthSame"], ["05/05/2024", "conflict", "dayMonthSame"],
  ["05/05/2024", "dmy", "dmy"], ["13/05/2024", "conflict", "dmy"], ["05/13/2024", "conflict", "mdy"], ["13/05/2024", "mdy", "dmy"],
  ["May 6, 2024", "none", "english"], ["6 May 2024", "none", "english"], ["Mon, 6 May 2024", "none", "english"], ["2024-May-06", "none", "english"],
  ["\u00A02024/5/6 ", "none", "ymdSlash"], ["\u30002024年5月6日", "none", "chinese"], ["2024-13-01", "none", null], ["2024/5/6/7", "none", null],
  ["待定", "none", null], ["20240506", "none", null], ["", "none", null], ["N/A", "none", null]
];

test("v2.9.0 dateStyleOf: each writing's style, padding and a time part make no new style", () => {
  const { evaluate, context } = createScriptContext();
  for (const [text, order, style] of DATE_STYLE_CASES) {
    put(context, "__text", text);
    assert.equal(evaluate(`dateStyleOf(__text, { order: ${JSON.stringify(order)} })`), style, `${text} ${order}`);
  }
  assert.equal(evaluate('dateStyleOf("2024", { allowYearOnly: true, order: "none" })'), "yearOnly");
  assert.equal(evaluate('dateStyleOf("2024年", { allowYearOnly: true, order: "none" })'), "yearOnly");
  assert.equal(evaluate('dateStyleOf("2024", { order: "none" })'), null);
});

test("v2.9.0 guard: dateStyleOf() is null exactly when toDate() is null", () => {
  const { evaluate } = createScriptContext();
  const result = JSON.parse(evaluate(`JSON.stringify((() => {
    const days = ["1", "01", "6", "06", "12", "13", "29", "31", "32", "0", "00"];
    const years = ["2024", "1999", "0999", "24", "20240"];
    const times = ["", " 10:30", "T10:30:00Z", " 25:00", " 10:30:00.123+08:00", " 10:30 PM"];
    const months = ["May", "may.", "sept", "Foo", "december"];
    const texts = [];
    for (const year of years) for (const month of days) for (const day of days) for (const time of times) {
      for (const separator of ["-", "/", ".", " ", ""]) {
        texts.push(year + separator + month + separator + day + time, day + separator + month + separator + year + time);
      }
      texts.push(year + "年" + month + "月" + day + "日" + time, year + " 年 " + month + " 月 " + day + time);
    }
    for (const month of months) for (const day of days) for (const year of years) for (const time of times) {
      texts.push(month + " " + day + ", " + year + time, day + " " + month + " " + year + time, "Mon, " + day + " " + month + " " + year + time, year + "-" + month + "-" + day);
    }
    const strategies = [{ order: "none" }, { order: "dmy" }, { order: "mdy" }, { order: "conflict" }, { order: "none", allowYearOnly: true }];
    let checked = 0;
    let readable = 0;
    const mismatches = [];
    const styles = new Set();
    for (const text of [...texts, "2024", "2024年", " 2024 ", "", " ", "N/A", "—"]) {
      for (const strategy of strategies) {
        for (const value of [text, " " + text + "\\u3000"]) {
          const style = dateStyleOf(value, strategy);
          const date = toDate(value, strategy);
          checked += 1;
          if (date) readable += 1;
          if (style) styles.add(style);
          if ((style === null) !== (date === null)) mismatches.push([value, strategy.order, style]);
        }
      }
    }
    return { checked, readable, mismatches: mismatches.slice(0, 10), styles: [...styles].sort() };
  })())`));
  assert.deepEqual(result.mismatches, []);
  assert.ok(result.checked > 100000, String(result.checked));
  assert.ok(result.readable > 5000, String(result.readable));
  // v3.3.0: the year "24" after slashes is a two-digit year now, a style of its own (R1).
  assert.deepEqual(result.styles, ["chinese", "dayMonthSame", "dmy", "english", "mdy", "twoDigitYear", "yearOnly", "ymdDash", "ymdDot", "ymdSlash"]);
});

test("v2.9.0 date styles: the fixture, the roster and the sample button's file (v2.11.0), and no other file", async () => {
  const scopes = await importEveryQualityFile();
  const expected = knownIssues["写法不一致.csv"].dateStyles;
  const writing = scopes.find(([name]) => name === "写法不一致.csv")[1];
  assert.deepEqual(dateStylesOf(writing).map(({ field, mainKey, otherCount, styles }) => ({ field, mainKey, otherCount, styles })), expected.map(({ field, mainKey, otherCount, styles }) => ({ field, mainKey, otherCount, styles })));
  const roster = scopes.find(([name]) => name === "花名册.xlsx")[1];
  assert.deepEqual(dateStylesOf(roster), [{
    field: "入职日期", mainKey: "excelCell", otherCount: 6,
    styles: [
      { key: "excelCell", count: 24, sample: "2016-04-01", firstLine: 2 },
      { key: "ymdSlash", count: 2, sample: "2021/3/5", firstLine: 6 },
      { key: "chinese", count: 2, sample: "2021年3月5日", firstLine: 10 },
      { key: "ymdDot", count: 2, sample: "2021.03.05", firstLine: 15 }
    ]
  }]);
  assert.deepEqual(scopes.filter(([, scope]) => dateStylesOf(scope).length).map(([name]) => name), ["写法不一致.csv", "花名册.xlsx", "sample-orders-en.csv", "sample-orders.csv"]);
});

test("v2.9.0 date styles: the most frequent style is the main one, ties go to the first seen", async () => {
  // The first value is not the most frequent one, so the order tells the rule apart.
  const scope = await importCsvFile("日期,序\r\n2024/1/1,1\r\n2024-01-02,2\r\n2024-01-03,3\r\n2024.1.4,4\r\n2024.1.5,5\r\n", "m.csv");
  assert.deepEqual(dateStylesOf(scope)[0].styles.map(({ key, count }) => [key, count]), [["ymdDash", 2], ["ymdDot", 2], ["ymdSlash", 1]]);
  assert.equal(dateStylesOf(scope)[0].mainKey, "ymdDash");
  assert.equal(dateStylesOf(scope)[0].otherCount, 3);
  // Padding and a time part alone are one style.
  const same = await importCsvFile("日期,序\r\n2024-1-1,1\r\n2024-01-02,2\r\n2024-01-03 10:30,3\r\n", "s.csv");
  assert.deepEqual(dateStylesOf(same), []);
  // A value that cannot be read is a format problem, not a style.
  const unread = await importCsvFile("日期,序\r\n2024-01-01,1\r\n2024-01-02,2\r\n2024-01-03,3\r\n2024-01-04,4\r\n待定,5\r\n", "u.csv");
  assert.equal(unread.evaluate("state.profiles[0].typeKey"), "date");
  assert.deepEqual(dateStylesOf(unread), []);
});

test("v2.9.0 a field read by year has no date styles", async () => {
  const scope = await importCsvFile(`年份\r\n${["2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024/1/1"].join("\r\n")}\r\n`, "y.csv");
  assert.equal(scope.evaluate("state.profiles[0].typeKey"), "date");
  assert.equal(scope.evaluate("state.profiles[0].dateStrategy.granularity"), "year");
  assert.deepEqual(dateStylesOf(scope), []);
});

test("v2.9.0 date styles follow the field configuration and confirmations", async () => {
  const writing = await importStage3Fixture("写法不一致.csv");
  setFieldType(writing, "下单日期", "category");
  assert.deepEqual(dateStylesOf(writing), []);
  writing.evaluate("restoreAutomaticFieldTypes()");
  assert.equal(dateStylesOf(writing)[0].otherCount, 6);
  // A confirmation rebuilds them too, with the same result.
  writing.evaluate('__styles = state.dateStyles; confirmPlaceholder("客户", "N/A")');
  assert.equal(writing.evaluate("__styles === state.dateStyles"), false);
  assert.equal(dateStylesOf(writing)[0].otherCount, 6);

  // A text field made a date field is read then, with its own strategy.
  const later = await importCsvFile("文字,序\r\n2024-01-01,1\r\n2024/1/2,2\r\nx,3\r\ny,4\r\nz,5\r\n", "l.csv");
  assert.equal(later.evaluate("state.profiles[0].typeKey"), "category");
  assert.deepEqual(dateStylesOf(later), []);
  setFieldType(later, "文字", "date");
  assert.deepEqual(dateStylesOf(later)[0].styles.map(({ key, count }) => [key, count]), [["ymdDash", 1], ["ymdSlash", 1]]);

  const roster = await importStage3Fixture("花名册.xlsx");
  setFieldType(roster, "入职日期", "category");
  assert.deepEqual(dateStylesOf(roster), []);
  setFieldType(roster, "入职日期", "date");
  assert.equal(dateStylesOf(roster)[0].otherCount, 6);
});

test("v2.9.0 a rebuild reads the date cells only for a field it has not scanned yet", async () => {
  const scope = await importStage3Fixture("写法不一致.csv");
  const count = (action) => scope.evaluate(`(() => {
    const each = forEachDateStyle;
    let calls = 0;
    forEachDateStyle = (...args) => { calls += 1; return each(...args); };
    ${action};
    forEachDateStyle = each;
    return calls;
  })()`);
  assert.equal(count("rebuildAnalysisFromProfiles()"), 0);
  assert.equal(count('confirmPlaceholder("客户", "N/A")'), 0);
  assert.equal(count('changeFieldType("状态", "date")'), 1);
  assert.equal(count('changeFieldType("状态", "category")'), 0);
  // Each distinct text is classified once: 3000 rows, 3 texts.
  const small = createScriptContext();
  put(small.context, "__rows", Array.from({ length: 3000 }, (_, index) => ({ 日期: ["2024-01-01", "2024/1/2", "2024.1.3"][index % 3] })));
  assert.equal(small.evaluate(`(() => {
    const style = dateStyleOf;
    let calls = 0;
    dateStyleOf = (...args) => { calls += 1; return style(...args); };
    const profile = buildColumnProfile("日期", __rows);
    buildDateStyleSummary(__rows, [profile], () => undefined, () => null);
    dateStyleOf = style;
    return calls;
  })()`), 3);
});

test("v2.9.0 state: a later commit and resetAnalysisState() replace the date styles and their scans", async () => {
  const scope = await importStage3Fixture("写法不一致.csv");
  // The same field name with other cells, without beginImport().
  scope.evaluate('commitTabularData(["下单日期"], Array.from({ length: 3 }, (_, index) => ({ 下单日期: "2024-01-0" + (index + 1) })), "later.csv", state.activeImportId)');
  assert.deepEqual(dateStylesOf(scope), []);
  const cleared = await importStage3Fixture("写法不一致.csv");
  assert.equal(dateStylesOf(cleared).length, 1);
  cleared.evaluate("resetAnalysisState()");
  assert.deepEqual(dateStylesOf(cleared), []);
  assert.equal(cleared.evaluate("state.formatScans.dateStyles.size"), 0);
});

test("v2.9.0 texts: the date style line and how whitespace is shown", async () => {
  const roster = await importStage3Fixture("花名册.xlsx");
  assert.equal(roster.evaluate("formatDateStyleLine(state.dateStyles[0])"), "「入职日期」：主写法是 Excel 日期单元格 24 个（如 2016-04-01）；另有 6 行是别的写法：文本 年/月/日 2 个（如 2021/3/5）、文本 中文年月日 2 个（如 2021年3月5日）、文本 年.月.日 2 个（如 2021.03.05）。");
  const { evaluate, context } = createScriptContext();
  const shown = (text) => {
    put(context, "__text", text);
    return evaluate("formatVisibleText(__text)");
  };
  assert.equal(shown("华东 "), "华东␣");
  assert.equal(shown("  华东"), "␣␣华东");
  assert.equal(shown("上海  浦东"), "上海␣␣浦东");
  assert.equal(shown("上海 浦东"), "上海 浦东");
  assert.equal(shown("\u3000华东\u00A0"), "[全角空格]华东[不换行空格]");
  assert.equal(shown("华\u200B东\uFEFF"), "华[零宽字符]东[零宽字符]");
  assert.equal(shown("华\u00AD东\u200E"), "华[软连字符]东[方向符]");
  assert.equal(shown("a\tb"), "a[制表符]b");
  assert.equal(shown("\u2003x"), "[空白]x");
});

test("v2.9.0 constant columns: the fixture and the formula-error sheet, and no other file", async () => {
  const scopes = await importEveryQualityFile();
  assert.deepEqual(constantsOf(scopes.find(([name]) => name === "写法不一致.csv")[1]), knownIssues["写法不一致.csv"].constantFields);
  const errors = scopes.find(([name]) => name === "公式错误.xlsx")[1];
  assert.deepEqual(constantsOf(errors), [{ field: "备注", value: "正常", count: 6, missingCount: 3 }]);
  assert.equal(errors.evaluate("formatConstantField(state.constantFields[0])"), "「备注」：只有一种取值「正常」（6 行），另有 3 行是空值。");
  assert.deepEqual(scopes.filter(([, scope]) => constantsOf(scope).length).map(([name]) => name), ["en-issues.csv", "公式错误.xlsx", "写法不一致.csv"]);
  assert.equal(scopes.find(([name]) => name === "写法不一致.csv")[1].evaluate("formatConstantField(state.constantFields[0])"), "「状态」：只有一种取值「正常」（24 行）。");
});

test("v2.9.0 constant columns: at least five values, one distinct value after trimming", async () => {
  const columns = async (cells) => constantsOf(await importCsvFile(`值,序\r\n${cells.map((cell, index) => `${cell},${index + 1}`).join("\r\n")}\r\n`, "k.csv"));
  assert.deepEqual(await columns(["a", "a", "a", "a"]), []);
  assert.deepEqual(await columns(["a", "a", "a", "a", "a"]), [{ field: "值", value: "a", count: 5, missingCount: 0 }]);
  assert.deepEqual(await columns(["a ", " a", "a", "a", "a", ""]), [{ field: "值", value: "a", count: 5, missingCount: 1 }]);
  assert.deepEqual(await columns(["1", "1.0", "1", "1", "1"]), []);
  assert.deepEqual(await columns(["1", "\uFF11", "1", "1", "1"]), []);
  assert.deepEqual(await columns(["a", "A", "a", "a", "a"]), []);
  // Every applied type counts; an all-empty column is none.
  assert.deepEqual(await columns(["", "", "", "", ""]), []);
  const types = await importCsvFile("编号,金额,日期\r\nA1,5,2024-01-01\r\nA1,5,2024-01-01\r\nA1,5,2024-01-01\r\nA1,5,2024-01-01\r\nA1,5,2024-01-01\r\n", "t.csv");
  assert.deepEqual(JSON.parse(types.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")), ["id", "numeric", "date"]);
  assert.deepEqual(constantsOf(types).map((item) => item.field), ["编号", "金额", "日期"]);
});

test("v2.9.0 constant columns: a column of one placeholder spelling is left to the placeholder section", async () => {
  const single = async (value) => constantsOf(await importCsvFile(`状态,序\r\n${Array.from({ length: 6 }, (_, index) => `${value},${index + 1}`).join("\r\n")}\r\n`, "p.csv"));
  assert.deepEqual(await single("N/A"), []);
  assert.deepEqual(await single("无"), []);
  assert.deepEqual(await single("Ｎ/\uFF21"), []);
  assert.equal((await single("正常")).length, 1);
  // Still listed as a placeholder, confirmed or not, and no constant column either way.
  const listed = await importCsvFile("状态,序\r\nN/A,1\r\nN/A,2\r\nN/A,3\r\nN/A,4\r\nN/A,5\r\n", "l.csv");
  assert.equal(listed.evaluate("state.placeholders.length"), 1);
  assert.deepEqual(constantsOf(listed), []);
  listed.evaluate('confirmPlaceholder("状态", "N/A")');
  assert.deepEqual(constantsOf(listed), []);
});

test("v2.9.0 constant columns follow the field configuration and confirmations", async () => {
  const writing = await importStage3Fixture("写法不一致.csv");
  setFieldType(writing, "状态", "ignore");
  assert.deepEqual(constantsOf(writing), []);
  // Any applied type but ignored.
  setFieldType(writing, "状态", "numeric");
  assert.deepEqual(constantsOf(writing).map((item) => item.field), ["状态"]);
  writing.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(constantsOf(writing).map((item) => item.field), ["状态"]);

  // Confirming the other value leaves one, and the confirmed rows count as missing.
  const confirmed = await importCsvFile("状态,序\r\n正常,1\r\n正常,2\r\n正常,3\r\n正常,4\r\n无,5\r\n正常,6\r\n", "c.csv");
  assert.deepEqual(constantsOf(confirmed), []);
  confirmed.evaluate('confirmPlaceholder("状态", "无")');
  assert.deepEqual(constantsOf(confirmed), [{ field: "状态", value: "正常", count: 5, missingCount: 1 }]);
  assert.equal(confirmed.evaluate("formatConstantField(state.constantFields[0])"), "「状态」：只有一种取值「正常」（5 行），另有 1 行是空值。");
  confirmed.evaluate('undoPlaceholderConfirmation("状态", "无")');
  assert.deepEqual(constantsOf(confirmed), []);

  // Confirming below the minimum ends it.
  const below = await importCsvFile("状态,序\r\n正常,1\r\n正常,2\r\n正常,3\r\n正常,4\r\n无,5\r\n", "b.csv");
  below.evaluate('confirmPlaceholder("状态", "无")');
  assert.deepEqual(constantsOf(below), []);
});

test("v2.9.0 constant columns read the profiles only, and a commit or reset replaces them", async () => {
  const { evaluate } = createScriptContext();
  // No rows at all: the figures come from the profile.
  assert.deepEqual(JSON.parse(evaluate('JSON.stringify(buildConstantFieldSummary([{ field: "甲", typeKey: "category", uniqueCount: 1, nonMissingCount: 5, missingCount: 2, sampleValues: ["好"] }]))')), [{ field: "甲", value: "好", count: 5, missingCount: 2 }]);
  const scope = await importStage3Fixture("写法不一致.csv");
  assert.equal(constantsOf(scope).length, 1);
  scope.evaluate('commitTabularData(["城市"], [{ 城市: "上海" }, { 城市: "北京" }], "later.csv", state.activeImportId)');
  assert.deepEqual(constantsOf(scope), []);
  const cleared = await importStage3Fixture("写法不一致.csv");
  cleared.evaluate("resetAnalysisState()");
  assert.deepEqual(constantsOf(cleared), []);
});

test("v2.9.0 hasEdgeWhitespace() agrees with trim() on every UTF-16 unit at either end", () => {
  const { evaluate } = createScriptContext();
  const mismatches = JSON.parse(evaluate(`JSON.stringify((() => {
    const bad = [];
    for (let code = 0; code <= 0xffff; code += 1) {
      const character = String.fromCharCode(code);
      for (const text of [character + "x", "x" + character, "x" + character + "x"]) {
        if (hasEdgeWhitespace(text) !== (text.trim() !== text)) bad.push(code);
      }
    }
    return bad.slice(0, 10);
  })())`));
  assert.deepEqual(mismatches, []);
  assert.equal(evaluate('hasEdgeWhitespace("\\u200b华东")'), false);
  assert.equal(evaluate('hasEdgeWhitespace("\\ufeff华东")'), true);
  assert.equal(evaluate('hasEdgeWhitespace("")'), false);
});

test("v2.9.0 lookAlikeKey: what merges and what stays apart", () => {
  const { evaluate, context } = createScriptContext();
  const same = (a, b) => {
    put(context, "__a", a);
    put(context, "__b", b);
    return evaluate("lookAlikeKey(__a) === lookAlikeKey(__b)");
  };
  for (const [a, b] of [
    ["ABC公司", "\uFF21\uFF22\uFF23公司"], ["ABC公司", "abc公司"], ["华东（一）", "华东(一)"], ["华东", "华东\u200B"], ["华东", "\u200B华东"], ["华东", "华\u200B东"],
    ["华东", "华\u200C东"], ["华东", "华\u200D东"], ["华东", "华\u2060东"], ["华东", "华\uFEFF东"], ["华东", "华东\u00AD"], ["华东", "华\u00AD东"], ["华东", "华东\u200E"], ["华东", "华东\u200F"],
    ["上海  浦东", "上海 浦东"], ["上海\u3000浦东", "上海 浦东"], ["上海\t浦东", "上海 浦东"],
    ["Ⅱ", "II"], ["①", "1"], ["ﾃｽﾄ", "テスト"], ["İ", "i̇"], ["K", "k"], ["㎡", "m2"], ["华东 \u200B", "华东"]
  ]) assert.equal(same(a, b), true, `${a} / ${b}`);
  for (const [a, b] of [["上海 浦东", "上海浦东"], ["华东", "华东区"], ["華东", "华东"], ["张 三", "张三"], ["ı", "i"], ["华东", "华东\uFE0F"]]) assert.equal(same(a, b), false, `${a} / ${b}`);
  for (const text of ["\u200B\u200C", "\u00AD", "\u200E", "\u200F", "\u2060"]) {
    put(context, "__text", text);
    assert.equal(evaluate("lookAlikeKey(__text)"), "", text);
  }
});

test("v2.9.0 lookAlikeKey leaves pure ASCII texts out of NFKC", () => {
  const scope = createScriptContext();
  put(scope.context, "__rows", Array.from({ length: 200 }, (_, index) => ({ 编号: `ORDER-LONG-${index}` })));
  const calls = scope.evaluate(`(() => {
    const original = String.prototype.normalize;
    let count = 0;
    String.prototype.normalize = function (...args) { count += 1; return original.apply(this, args); };
    buildLookAlikeSummary(__rows, [{ field: "编号", typeKey: "id" }]);
    String.prototype.normalize = original;
    return count;
  })()`);
  assert.equal(calls, 0);
});

test("v2.9.0 lookAlikeReasons: one writing's difference names only its own reason", () => {
  const { evaluate, context } = createScriptContext();
  const reasons = (texts) => {
    put(context, "__texts", texts);
    return JSON.parse(evaluate("JSON.stringify(lookAlikeReasons(__texts))"));
  };
  assert.deepEqual(reasons(["ABC", "abc"]), ["case"]);
  assert.deepEqual(reasons(["ABC", "\uFF21\uFF22\uFF23"]), ["compat"]);
  assert.deepEqual(reasons(["HD", "\uFF28\uFF24", "hd"]), ["compat", "case"]);
  // Both full-width, one with a zero-width character: not a width difference.
  assert.deepEqual(reasons(["\uFF21\uFF22", "\uFF21\uFF22\u200B"]), ["invisible"]);
  assert.deepEqual(reasons(["华东", "华东\u00AD", "华东\u200E"]), ["invisible"]);
  assert.deepEqual(reasons(["上海 浦东", "上海  浦东"]), ["innerSpace"]);
  assert.deepEqual(reasons(["上海 浦东", "上海\u3000浦东"]), ["compat"]);
  assert.deepEqual(reasons(["华东 \u200B", "华东"]), ["invisible"]);
  // Either step alone unifies the Kelvin sign and K: still some reason.
  assert.deepEqual(reasons(["K", "K"]), ["compat"]);
});

test("v2.9.0 look-alike values: the fixture and the sample button's file (v2.11.0), and no other file", async () => {
  const scopes = await importEveryQualityFile();
  const writing = scopes.find(([name]) => name === "写法不一致.csv")[1];
  const summary = lookAlikesOf(writing);
  assert.deepEqual(summary.map(({ field, edgeSpaceCount, groupCount, rowCount, groups }) => ({
    field, edgeSpaceCount, groupCount, rowCount,
    groups: groups.map(({ variants, reasons, rowCount: count }) => ({ variants: variants.map(({ text, count: n }) => [text, n]), reasons, rowCount: count }))
  })), knownIssues["写法不一致.csv"].lookAlikes);
  assert.ok(summary.every((item) => item.invisibleOnlyCount === 0));
  assert.deepEqual(scopes.filter(([, scope]) => lookAlikesOf(scope).length).map(([name]) => name), ["en-issues.csv", "写法不一致.csv", "sample-orders-en.csv", "sample-orders.csv"]);
  // ID duplicates and look-alikes count apart: SKU-002 with a space is a duplicate value and
  // an edge space, SKU-001 and sku-001 are a look-alike and no duplicate.
  assert.deepEqual(idDuplicates(writing.evaluate)[0].values.map((value) => value.value), ["SKU-002"]);
  assert.equal(summary[0].edgeSpaceCount, 1);
  // v3.4.0: the main writing of each group (null when tied) is not counted, and the line marks it.
  assert.deepEqual(JSON.parse(writing.evaluate("JSON.stringify(state.lookAlikes.map((item) => item.groups.map(lookAlikeMainText)))")), [[null], ["华东", "HD", "上海 浦东"], ["ABC公司"]]);
  assert.equal(writing.evaluate("formatLookAlikeLine(state.lookAlikes[1])"), "「区域」共 6 行：首尾空格 2 格（如「华东␣」）；3 组写法不一样：「华东」10 个（主写法） / 「华东[零宽字符]」1 个（不可见字符）；「HD」2 个（主写法） / 「\uFF28\uFF24」1 个 / 「hd」1 个（全角半角或兼容写法、大小写）；「上海 浦东」2 个（主写法） / 「上海␣␣浦东」1 个（中间空格多少）。");
  // A tied group has no main writing and no mark.
  assert.equal(writing.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), "「商品编号」共 3 行：首尾空格 1 格（如「SKU-002␣」）；1 组写法不一样：「SKU-001」1 个 / 「sku-001」1 个（大小写）。");
});

test("v2.9.0 look-alike values skip placeholders, numbers and dates", async () => {
  const scope = await importCsvFile("分类,数值,日期\r\n N/A,1,2024-01-01\r\nn/a,1.0,2024-01-02\r\nx , 1,2024-01-03 \r\nx,1,2024-01-04\r\ny,2,2024-01-05\r\n", "l.csv");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")), ["category", "numeric", "date"]);
  assert.deepEqual(lookAlikesOf(scope).map((item) => [item.field, item.edgeSpaceCount, item.groupCount, item.rowCount]), [["分类", 1, 0, 1]]);
});

test("v2.9.0 cells of nothing but invisible characters are counted per field", async () => {
  const scope = await importCsvFile("备注,序\r\n\u200B,1\r\n\u00AD,2\r\n\u200E,3\r\n甲,4\r\n乙,5\r\n丙,6\r\n", "z.csv");
  // They are not missing values: trim() cannot remove them.
  assert.equal(scope.evaluate('getFieldProfile("备注").missingCount'), 0);
  const [item] = lookAlikesOf(scope);
  assert.deepEqual([item.field, item.invisibleOnlyCount, item.edgeSpaceCount, item.groupCount, item.rowCount], ["备注", 3, 0, 0, 3]);
  assert.equal(scope.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), "「备注」共 3 行：只有不可见字符 3 格。");
  // With other findings, and a cell with both counts in both but once in the rows.
  const mixed = await importCsvFile("备注,序\r\n\u200B ,1\r\n甲 ,2\r\nAB,3\r\nab,4\r\n丙,5\r\n", "m.csv");
  const [both] = lookAlikesOf(mixed);
  assert.deepEqual([both.invisibleOnlyCount, both.edgeSpaceCount, both.groupCount, both.rowCount], [1, 2, 1, 4]);
  assert.match(mixed.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), /共 4 行：首尾空格 2 格.*只有不可见字符 1 格；1 组写法不一样/);
  // Zero stays out of the line.
  const none = await importCsvFile("备注,序\r\nAB,1\r\nab,2\r\n", "n.csv");
  assert.doesNotMatch(none.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), /不可见字符/);
  // Fields that are not category or ID are not read.
  const numeric = await importCsvFile("金额,序\r\n1,1\r\n2,2\r\n3,3\r\n4,4\r\n5,5\r\n6,6\r\n7,7\r\n8,8\r\n9,9\r\n\u200B,10\r\n", "o.csv");
  assert.equal(numeric.evaluate('getFieldProfile("金额").typeKey'), "numeric");
  assert.deepEqual(lookAlikesOf(numeric), []);
});

test("v2.9.0 look-alike lists stop at the limits but count everything", async () => {
  const many = Array.from({ length: 12 }, (_, index) => [`K${index}`, `k${index}`]).flat();
  const overflow = await importCsvFile(`分类\r\n${many.join("\r\n")}\r\n`, "o.csv");
  const [item] = lookAlikesOf(overflow);
  assert.deepEqual([item.groups.length, item.groupCount, item.rowCount], [10, 12, 24]);
  assert.match(overflow.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), /12 组写法不一样，只列出前 10 组：/);
  // Twelve writings of one value: ten shown and how many there are.
  const spellings = ["abcd", "Abcd", "aBcd", "abCd", "abcD", "ABcd", "AbCd", "AbcD", "aBCd", "aBcD", "abCD", "ABCd"];
  const variants = await importCsvFile(`分类,序\r\n${spellings.map((text, index) => `${text},${index}`).join("\r\n")}\r\n`, "v.csv");
  // 12 distinct values of 12 make it an ID field by uniqueness: still read.
  const [group] = lookAlikesOf(variants)[0].groups;
  assert.deepEqual([group.variants.length, group.variantCount, group.rowCount], [10, 12, 12]);
  assert.match(variants.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), / 等 12 种（大小写）/);
  // Groups by rows, most first; writings by count, most first, not by first appearance.
  const sorted = await importCsvFile("分类,序\r\nx,1\r\nA,2\r\nb,3\r\nB,4\r\nB,5\r\nB,6\r\nX,7\r\n", "s.csv");
  assert.deepEqual(lookAlikesOf(sorted)[0].groups.map((entry) => entry.variants.map(({ text, count }) => [text, count])), [[["B", 3], ["b", 1]], [["x", 1], ["X", 1]]]);
});

test("v2.9.0 look-alike work runs once per distinct text, and a rebuild reuses it", async () => {
  const small = createScriptContext();
  put(small.context, "__rows", Array.from({ length: 3000 }, (_, index) => ({ 城市: ["上海", "北京", "abc"][index % 3] })));
  assert.equal(small.evaluate(`(() => {
    const original = lookAlikeKey;
    let count = 0;
    lookAlikeKey = (text) => { count += 1; return original(text); };
    const profile = buildColumnProfile("城市", __rows);
    buildLookAlikeSummary(__rows, [profile]);
    lookAlikeKey = original;
    return count;
  })()`), 3);
  const scope = await importStage3Fixture("写法不一致.csv");
  const count = (action) => scope.evaluate(`(() => {
    const collect = collectFieldWritings;
    let calls = 0;
    collectFieldWritings = (...args) => { calls += 1; return collect(...args); };
    ${action};
    collectFieldWritings = collect;
    return calls;
  })()`);
  assert.equal(count("rebuildAnalysisFromProfiles()"), 0);
  assert.equal(count('confirmPlaceholder("客户", "N/A")'), 0);
  // 金额 was numeric on import, so this is its first scan.
  assert.equal(count('changeFieldType("金额", "category")'), 1);
  assert.equal(count('changeFieldType("金额", "numeric")'), 0);
});

test("v2.9.0 look-alike values follow the field configuration, not the confirmations", async () => {
  const writing = await importStage3Fixture("写法不一致.csv");
  const fields = () => lookAlikesOf(writing).map((item) => item.field);
  setFieldType(writing, "区域", "ignore");
  assert.deepEqual(fields(), ["商品编号", "客户"]);
  setFieldType(writing, "区域", "numeric");
  assert.deepEqual(fields(), ["商品编号", "客户"]);
  writing.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(fields(), ["商品编号", "区域", "客户"]);
  // Placeholder spellings are left out, confirmed or not: confirming moves nothing.
  const before = JSON.stringify(lookAlikesOf(writing));
  writing.evaluate('confirmPlaceholder("客户", "N/A"); confirmPlaceholder("客户", "n/a")');
  assert.equal(JSON.stringify(lookAlikesOf(writing)), before);
  writing.evaluate('undoPlaceholderConfirmation("客户", "N/A")');
  assert.equal(JSON.stringify(lookAlikesOf(writing)), before);
  // The roster's date column as a category holds nothing to report.
  const roster = await importStage3Fixture("花名册.xlsx");
  setFieldType(roster, "入职日期", "category");
  assert.deepEqual(lookAlikesOf(roster), []);
});

test("v2.9.0 state: a later commit and resetAnalysisState() replace the look-alike values and scans", async () => {
  const scope = await importStage3Fixture("写法不一致.csv");
  assert.equal(lookAlikesOf(scope).length, 3);
  // The same field name with other cells, without beginImport().
  scope.evaluate('commitTabularData(["区域"], [{ 区域: "甲" }, { 区域: "乙" }], "later.csv", state.activeImportId)');
  assert.deepEqual(lookAlikesOf(scope), []);
  const cleared = await importStage3Fixture("写法不一致.csv");
  cleared.evaluate("resetAnalysisState()");
  assert.deepEqual(lookAlikesOf(cleared), []);
  assert.equal(cleared.evaluate("state.formatScans.writings.size"), 0);
});

// Excel's Subtotal command: five regions, a labelled subtotal under each, a grand total last.
function excelSubtotalCsv(label = (region) => `${region} Total`, grand = "Grand Total") {
  const { random, pick } = seededPick(777);
  const rows = [];
  let grandQuantity = 0;
  let grandAmount = 0;
  for (const region of ["East", "North", "South", "West", "Central"]) {
    let quantity = 0;
    let amount = 0;
    const count = 3 + Math.floor(random() * 4);
    for (let i = 0; i < count; i += 1) {
      const qty = 1 + Math.floor(random() * 12);
      const amt = qty * pick([15, 20, 35, 50]);
      rows.push([region, pick(["Pens", "Paper", "Desk", "Chair"]), qty, amt]);
      quantity += qty;
      amount += amt;
    }
    rows.push([label(region), "", quantity, amount]);
    grandQuantity += quantity;
    grandAmount += amount;
  }
  if (grand) rows.push([grand, "", grandQuantity, grandAmount]);
  return csvOfRows(["Region", "Product", "Quantity", "Amount"], rows);
}

// The brand table with a real grand total at the bottom; extraLabel adds one labelled row on top
// that is alone in its group and adds up to nothing.
function brandWithGrandTotalCsv(extraLabel = "") {
  const { random, pick } = seededPick(12345);
  const rows = Array.from({ length: 300 }, () => { const brand = pick(["Total", "Crest", "Sensodyne"]); return [brand, brand === "Total" ? "Colgate Total" : pick(["Pro-Health", "Whitening"]), 1 + Math.floor(random() * 9)]; });
  rows.push(["Grand Total", "", rows.reduce((sum, row) => sum + row[2], 0)]);
  if (extraLabel) rows.unshift([extraLabel, "", 3]);
  return csvOfRows(["Brand", "Product", "Units"], rows);
}

const totalsOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotals.map((item) => [item.line, item.label]))"));

test("v3.3.0 totalRowLabel(): an English prefix before Total / Subtotal / Sub-total / Totals, and Totals alone", () => {
  const { context, evaluate } = createScriptContext();
  const label = (value) => {
    put(context, "__label", value);
    return evaluate("totalRowLabel(__label)");
  };
  const enDash = String.fromCharCode(0x2013);
  const prefix40 = "A".repeat(40);
  for (const [value, expected] of [
    ["East Total", "EastTotal"], ["East Subtotal", "EastSubtotal"], ["East Sub-total", "EastSub-total"], ["East Totals", "EastTotals"],
    ["East - Total", "East-Total"], [`East ${enDash} Total`, `East${enDash}Total`], ["East:Total", "East:Total"], ["East: Total", "East:Total"],
    ["East Total (USD)", "EastTotal"], ["East Total:", "EastTotal"], ["EAST TOTAL", "EASTTOTAL"], ["  east total  ", "easttotal"],
    ["North-East Region Total", "North-EastRegionTotal"], [`${prefix40} Total`, `${prefix40}Total`], ["Totals", "Totals"], ["TOTALS:", "TOTALS"],
    // A label like any other prefix: metric columns full of it lose it as a group that mostly does not add up.
    ["Net Total", "NetTotal"],
    // Unchanged: the whole-cell words and the Chinese labels.
    ["Total", "Total"], ["Grand Total", "GrandTotal"], ["Subtotal", "Subtotal"], ["Sum", "Sum"], ["上海小计", "上海小计"]
  ]) assert.equal(label(value), expected, value);
  for (const value of ["Teetotal", "Total East", "Total for East", "Subtotal: East", "Overall", "Summary", `A${prefix40} Total`, "Total Card, Inc.", "Total Units", "-Total", "East Totality", "East Total Units", "已汇总"]) {
    assert.equal(label(value), "", value);
  }
});

test("v3.3.0 totals: Excel's subtotal rows are flagged in all three writings, with or without a grand total", async () => {
  for (const [name, csv, expected] of [
    ["East Total", excelSubtotalCsv(), [[6, "East Total"], [10, "North Total"], [17, "South Total"], [23, "West Total"], [29, "Central Total"], [30, "Grand Total"]]],
    ["East Subtotal", excelSubtotalCsv((region) => `${region} Subtotal`), [[6, "East Subtotal"], [10, "North Subtotal"], [17, "South Subtotal"], [23, "West Subtotal"], [29, "Central Subtotal"], [30, "Grand Total"]]],
    ["East - Total", excelSubtotalCsv((region) => `${region} - Total`), [[6, "East - Total"], [10, "North - Total"], [17, "South - Total"], [23, "West - Total"], [29, "Central - Total"], [30, "Grand Total"]]],
    ["no grand total", excelSubtotalCsv(undefined, ""), [[6, "East Total"], [10, "North Total"], [17, "South Total"], [23, "West Total"], [29, "Central Total"]]]
  ]) {
    const scope = await importCsvFile(csv, "subtotal.csv");
    assert.deepEqual(totalsOf(scope), expected, name);
    assert.equal(scope.evaluate("state.suspectedTotalLabelCount"), expected.length, name);
    scope.evaluate('setRowExclusion("suspectedTotal", true)');
    const quantity = JSON.parse(scope.evaluate('JSON.stringify(state.numericStats.find((item) => item.field === "Quantity"))'));
    // 23 detail rows remain in every writing (28 or 29 rows minus the flagged ones).
    assert.equal(quantity.count, 23, name);
    assert.equal(quantity.max, 12, name);
    assert.equal(quantity.mean.toFixed(1), "7.1", name);
  }
});

test("v3.3.0 totals: seven ordinary tables whose labels are values flag nothing", async () => {
  const expected = { metric: 144, timesheet: 62, brand: 168, kpi: 65, orderType: 98, tasksZh: 115, statusZh: 85 };
  for (const [name, make] of Object.entries(NORMAL_TOTAL_TABLES)) {
    const scope = await importCsvFile(make(), `${name}.csv`);
    assert.equal(scope.evaluate("state.totalLabelRows.length"), expected[name], name);
    assert.deepEqual(totalsOf(scope), [], name);
    assert.equal(scope.evaluate("state.suspectedTotalLabelCount"), 0, name);
    assert.equal(isHidden(scope, "suspectedTotalSection"), true, name);
  }
});

test("v3.3.0 totals: a brand called Total gives way to the real grand total; 另有 N 行 leaves the dropped group out", async () => {
  const brand = await importCsvFile(brandWithGrandTotalCsv(), "brand.csv");
  assert.deepEqual(totalsOf(brand), [[302, "Grand Total"]]);
  assert.equal(brand.evaluate("state.totalLabelRows.length"), 96);
  assert.equal(brand.evaluate("state.suspectedTotalLabelCount"), 1);
  assert.equal(brand.evaluate("getSuspectedTotalExtras().labelRows"), 1);
  assert.doesNotMatch(htmlText(brand, "suspectedTotalDetails"), /也带这类字样/);

  const extra = await importCsvFile(brandWithGrandTotalCsv("Promo Subtotal"), "brand-extra.csv");
  assert.deepEqual(totalsOf(extra), [[303, "Grand Total"]]);
  assert.equal(extra.evaluate("state.suspectedTotalLabelCount"), 2);
  assert.ok(htmlText(extra, "suspectedTotalDetails").includes("另有 1 行也带这类字样，但数字对不上，没有列出。"));
  assert.ok(reportOf(extra).html.includes("<p>另有 1 行也带这类字样，但数字对不上，没有列出。</p>"));
});

test("v3.3.0 totals: label groups are per field: the same word in another column is its own group", async () => {
  // Region's two "Total" rows add up; Note's four "Total" rows do not. Grouping by the word alone
  // would make one group of six with two matches and drop the real subtotals.
  const csv = csvOfRows(["Region", "Note", "Amount"], [
    ["East", "", 10], ["East", "", 20], ["Total", "", 30], ["West", "", 5], ["West", "", 7], ["Total", "", 12],
    ["North", "Total", 3], ["North", "Total", 4], ["North", "Total", 5], ["North", "Total", 6]
  ]);
  const scope = await importCsvFile(csv, "two-columns.csv");
  assert.deepEqual(totalsOf(scope), [[4, "Total"], [7, "Total"]]);
  assert.equal(scope.evaluate("state.totalLabelRows.length"), 6);
  assert.equal(scope.evaluate("state.suspectedTotalLabelCount"), 2);
});

test("v3.3.0 totals: a group of which exactly half adds up stays; only fewer than half drops it", async () => {
  // Four "Total" rows in one column: rows 4 and 7 add up, rows 9 and 11 do not.
  const csv = csvOfRows(["Region", "Amount"], [
    ["East", 10], ["East", 20], ["Total", 30], ["West", 5], ["West", 7], ["Total", 12],
    ["North", 3], ["Total", 999], ["South", 4], ["Total", 888]
  ]);
  const scope = await importCsvFile(csv, "half.csv");
  assert.equal(scope.evaluate("state.totalLabelRows.length"), 4);
  assert.deepEqual(totalsOf(scope), [[4, "Total"], [7, "Total"]]);
  assert.equal(scope.evaluate("state.suspectedTotalLabelCount"), 4);
  assert.ok(htmlText(scope, "suspectedTotalDetails").includes("另有 2 行也带这类字样，但数字对不上，没有列出。"));
});

test("v3.3.0 totals: Chinese tables keep their results (three subtotals, one off by rounding)", async () => {
  const csv = csvOfRows(["门店", "销售额"], [["A店", 100.4], ["B店", 200.3], ["华东小计", 300.7], ["C店", 50.2], ["D店", 49.9], ["华南小计", 101.5], ["E店", 10], ["F店", 20], ["华北小计", 30], ["合计", 432.8]]);
  const scope = await importCsvFile(csv, "stores.csv");
  assert.deepEqual(totalsOf(scope), [[4, "华东小计"], [10, "华北小计"], [11, "合计"]]);
  assert.equal(scope.evaluate("state.suspectedTotalLabelCount"), 4);
  assert.ok(htmlText(scope, "suspectedTotalDetails").includes("另有 1 行也带这类字样，但数字对不上，没有列出。"));
});

test("v3.3.0 totals: groups are dropped in at most three rounds; checkTotalRows() runs at most eight times", () => {
  const scope = createScriptContext();
  // A chain: "G0 Total" never adds up; "Gk Total" equals the one detail row since the previous
  // label, which holds only while the previous label is a boundary. Two identical sections.
  const run = (groups) => JSON.parse(scope.evaluate(`JSON.stringify((() => {
    const rows = [];
    for (let i = 0; i < 50; i += 1) rows.push({ Label: "row " + i, Value: String(1 + (i % 7)) });
    // Each section's G0 differs by far more than 0.5% from any sum it could be compared with.
    for (let s = 0; s < 2; s += 1) {
      rows.push({ Label: "G0 Total", Value: String(1000000 * (s + 1)) });
      for (let k = 1; k < ${groups}; k += 1) { const value = String(7 + k * 3); rows.push({ Label: "detail " + k, Value: value }, { Label: "G" + k + " Total", Value: value }); }
    }
    const fields = ["Label", "Value"];
    const profiles = fields.map((field) => buildColumnProfile(field, rows));
    const original = checkTotalRows;
    let calls = 0;
    checkTotalRows = (...args) => { calls += 1; return original(...args); };
    try {
      const check = checkSuspectedTotals(rows, fields, profiles, (row) => rows.indexOf(row) + 2, findTotalLabelRows(rows, fields));
      return { calls, labelRowCount: check.labelRowCount, totals: check.totals.map((item) => item.label), summary: buildSuspectedTotalSummary(rows, fields, profiles, () => null).length };
    } finally {
      checkTotalRows = original;
    }
  })())`));
  // G0..G2 are dropped in three rounds, then one last check: G3 no longer adds up, G4 still does.
  assert.deepEqual(run(5), { calls: 8, labelRowCount: 4, totals: ["G4 Total", "G4 Total"], summary: 2 });
  // Fifty groups that never add up go in one round: two checks, nothing left.
  const many = JSON.parse(scope.evaluate(`JSON.stringify((() => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ Label: "Item " + (1 + (i % 50)) + " Total", Value: String(1 + ((i * 7) % 13)) }));
    const fields = ["Label", "Value"];
    const profiles = fields.map((field) => buildColumnProfile(field, rows));
    const original = checkTotalRows;
    let calls = 0;
    checkTotalRows = (...args) => { calls += 1; return original(...args); };
    try {
      const check = checkSuspectedTotals(rows, fields, profiles, () => null, findTotalLabelRows(rows, fields));
      return { calls, labelRowCount: check.labelRowCount, totals: check.totals.length };
    } finally {
      checkTotalRows = original;
    }
  })())`));
  assert.deepEqual(many, { calls: 2, labelRowCount: 0, totals: 0 });
});

test("v3.3.0 totals: labels carry a lower-case key; suspected totals and rebuilds add no key and scan no cell", async () => {
  const scope = await importCsvFile(excelSubtotalCsv(), "subtotal.csv");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.totalLabelRows.slice(0, 2))")), [
    { index: 4, field: "Region", label: "East Total", key: "easttotal" },
    { index: 8, field: "Region", label: "North Total", key: "northtotal" }
  ]);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(Object.keys(state.suspectedTotals[0]))")), ["index", "line", "field", "label", "matches"]);
  assert.equal(scope.evaluate("Array.isArray(buildSuspectedTotalSummary(state.rows, state.fields, state.profiles, getSourceRowNumber, state.totalLabelRows))"), true);
  const calls = scope.evaluate(`(() => {
    const original = totalRowLabel;
    let count = 0;
    totalRowLabel = (value) => { count += 1; return original(value); };
    changeFieldType("Product", "ignore");
    totalRowLabel = original;
    return count;
  })()`);
  assert.equal(calls, 0);
  assert.equal(scope.evaluate("state.suspectedTotalLabelCount"), 6);
  scope.evaluate("resetAnalysisState()");
  assert.equal(scope.evaluate("state.suspectedTotalLabelCount"), 0);
});

test("v3.3.0 totals: a group that stops adding up brings its left-out rows back, and leaves them out again when flagged again (v4.2.0 ②)", async () => {
  // Region "Total" three times: rows 5 and 9 add up (row 9 only by Amount), row 12 adds up to nothing.
  const csv = csvOfRows(["Region", "Qty", "Amount"], [
    ["East", 2, 20], ["East", 3, 30], ["East", 4, 40], ["Total", 9, 90],
    ["West", 1, 10], ["West", 5, 50], ["West", 6, 60], ["Total", 99, 120],
    ["North", 7, 70], ["North", 8, 80], ["Total", 1, 1]
  ]);
  const scope = await importCsvFile(csv, "groups.csv");
  const view = () => JSON.parse(scope.evaluate(`JSON.stringify({
    flagged: state.suspectedTotals.map((item) => item.line),
    excluded: state.excludedRows.suspectedTotal.map((index) => getSourceRowNumber(state.rows[index])),
    included: getIncludedRows().length
  })`));
  assert.deepEqual(view(), { flagged: [5, 9], excluded: [], included: 11 });
  scope.evaluate('setRowExclusion("suspectedTotal", true)');
  assert.deepEqual(view(), { flagged: [5, 9], excluded: [5, 9], included: 9 });
  // Without Amount only row 5 adds up: one of three, so the whole group goes and both rows come back.
  scope.evaluate('changeFieldType("Amount", "category")');
  assert.deepEqual(view(), { flagged: [], excluded: [], included: 11 });
  assert.ok(typeNotice(scope).includes("有 2 行不再是疑似合计行，已恢复计入分析。"));
  scope.evaluate('changeFieldType("Amount", "numeric")');
  assert.deepEqual(view(), { flagged: [5, 9], excluded: [5, 9], included: 9 });
  assert.ok(typeNotice(scope).includes("第 5、9 行又被认作疑似合计行，你之前选了不计入，所以没有计入分析。"));
});

test("v3.3.0 totals: the task table of v3.1.0 has three label groups that mostly do not add up and flags nothing", async () => {
  const tasks = await importCsvFile(taskTableCsv(), "task-table.csv");
  assert.equal(tasks.evaluate("state.totalLabelRows.length"), 95);
  assert.equal(tasks.evaluate("state.suspectedTotals.length"), 0);
  assert.equal(tasks.evaluate("state.suspectedTotalLabelCount"), 0);
  assert.equal(isHidden(tasks, "suspectedTotalSection"), true);
  assert.equal(tasks.evaluate("getSuspectedTotalExtras()"), null);
});

// v3.3.0 ②b: in the Chinese sentence a space separates a field list that ends in an ASCII letter or
// digit from 等于; Chinese names, the "等 N 列" form and the English sentence are as before.
test("v3.3.0 totals: the Chinese sentence puts a space between an English field name and 等于", () => {
  const match = { scope: "segment", fields: ["额"], firstLine: 2, lastLine: 5, rowCount: 4, contiguous: true };
  const line = (fields, language) => {
    const { evaluate } = createScriptContext(language ? { language } : {});
    return evaluate(`formatSuspectedTotal(${JSON.stringify({ line: 6, label: "East Total", matches: [{ ...match, fields }] })})`);
  };
  assert.equal(line(["Quantity", "Amount"]), "第 6 行「East Total」：Quantity、Amount 等于第 2–5 行之和（4 行）。");
  assert.equal(line(["Q1"]), "第 6 行「East Total」：Q1 等于第 2–5 行之和（4 行）。");
  assert.equal(line(["金额USD"]), "第 6 行「East Total」：金额USD 等于第 2–5 行之和（4 行）。");
  assert.equal(line(["销售额", "成本"]), "第 6 行「East Total」：销售额、成本等于第 2–5 行之和（4 行）。");
  assert.equal(line(["金额", "Amount", "额"]), "第 6 行「East Total」：金额、Amount、额等于第 2–5 行之和（4 行）。");
  // Not ASCII, so no space: a full-width letter and a closing bracket.
  assert.equal(line([String.fromCharCode(0xff31)]), `第 6 行「East Total」：${String.fromCharCode(0xff31)}等于第 2–5 行之和（4 行）。`);
  assert.equal(line(["Amount (USD)"]), "第 6 行「East Total」：Amount (USD)等于第 2–5 行之和（4 行）。");
  assert.equal(line(["A", "B", "C", "D", "E", "F"]), "第 6 行「East Total」：A、B、C、D、E 等 6 列等于第 2–5 行之和（4 行）。");
  assert.equal(line(["Quantity", "Amount"], "en"), "Row 6 “East Total”: Quantity, Amount equal the sum of rows 2–5 (4 rows).");
});

// ---- v3.3.0 ③: None and new spellings that may mean blank ----
test("v3.3.0 placeholders: None and Unknown are listed one by one, never confirmed with the common writings, and stay as written", async () => {
  // 金额: 16 numbers, None twice, Unknown twice (numeric); 损坏程度: an answer column with None.
  const lines = ["编号,金额,损坏程度"];
  for (let i = 0; i < 20; i += 1) {
    const amount = i === 3 || i === 9 ? "None" : i === 5 || i === 13 ? "Unknown" : String(100 + i * 10);
    lines.push(`R-${1000 + i},${amount},${i % 4 === 0 ? "None" : ["Minor", "Medium", "Substantial"][i % 3]}`);
  }
  const scope = await importCsvFile(`${lines.join("\n")}\n`, "damage.csv");
  const placeholders = () => JSON.parse(scope.evaluate("JSON.stringify(state.placeholders.map((item) => [item.field, item.key, item.tier, item.count]))"));
  assert.deepEqual(placeholders(), [["金额", "None", "maybe", 2], ["金额", "Unknown", "maybe", 2], ["损坏程度", "None", "maybe", 5]]);
  assert.equal(scope.evaluate('getFieldProfile("金额").typeKey'), "numeric");
  // Not confirmed, so still values that are not numbers: as before for None, and now listed for Unknown too.
  assert.equal(scope.evaluate('getFieldProfile("金额").conversionFailureCount'), 4);
  assert.equal(qualityPill(scope.elements, "像是空值的写法").text, "像是空值的写法：2 个字段");
  // Nothing of the common tier is here, so "常见写法全部按空值处理" has nothing to confirm.
  scope.evaluate("confirmAllCommonPlaceholders()");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.placeholderConfirmations)")), {});
  assert.doesNotMatch(scope.elements.get("placeholderDetails").innerHTML, /常见写法全部按空值处理/);
  // The standardized table keeps them as written and says why.
  scope.evaluate("openDataStandardize()");
  assert.deepEqual(standardizeRowsShown(scope), [[null, "金额", "没有要改的格", "0", "4 格（像是空值，没确认 4）|如「None」、「Unknown」", "—"]]);
  assert.deepEqual(standardizeCheckOf(scope).map((count) => count.cells), [[], [], []]);
  // Confirming one writing of one field is the user's call, writing by writing.
  scope.evaluate('updatePlaceholderConfirmations({ ...state.placeholderConfirmations, "金额": ["Unknown"] })');
  assert.equal(scope.evaluate('getFieldProfile("金额").conversionFailureCount'), 2);
  assert.equal(scope.evaluate('getFieldProfile("金额").missingCount'), 2);
});

test("v3.3.0 placeholders: the report's one note names a writing once even when several columns hold it", async () => {
  // Like biopics: "-" in two columns, Unknown in a third.
  const lines = ["编号,票房,主演,种族已知"];
  for (let i = 0; i < 12; i += 1) lines.push(`F-${100 + i},${i % 4 === 0 ? "-" : `${i}00`},${i === 5 ? "-" : `演员${i}`},${i % 3 === 0 ? "Unknown" : "Known"}`);
  const csv = `${lines.join("\n")}\n`;
  const zh = reportOf(await importCsvFile(csv, "films.csv")).html;
  assert.ok(zh.includes("<p>说明：「-」「Unknown」也可能是有效值（例如“有/无”选项；单独的一个选项），请确认这一列里它们确实表示没有数据。在会计格式里，「-」通常表示 0。</p>"));
  assert.doesNotMatch(zh, /「-」「Unknown」「-」/);
  const en = reportOf(await importCsvInLanguage(csv, "films.csv", "en")).html;
  assert.ok(en.includes("<p>Note: “-”, “Unknown” may also be real values (for example a yes/no answer; or an option of its own); make sure that in this column they mean there is no data. In accounting formats, “-” usually means 0.</p>"));
  // Only "-", twice: the Chinese old sentence as before; the English one names it once, singular.
  const dashOnly = csv.replace(/Unknown/g, "Known");
  assert.ok(reportOf(await importCsvFile(dashOnly, "films.csv")).html.includes("<p>说明：「无」「暂无」「-」「/」「NA」也可能是有效值（例如“有/无”选项、北美地区），请确认这一列里它确实表示没有数据。在会计格式里，「-」通常表示 0。</p>"));
  assert.ok(reportOf(await importCsvInLanguage(dashOnly, "films.csv", "en")).html.includes("<p>Note: “-” may also be a real value (for example a yes/no answer); make sure that in this column it means there is no data. In accounting formats, “-” usually means 0.</p>"));
});

// ---- v3.3.0 ⑧: two-digit years ----
test("v3.3.0 two-digit years: mixed with four-digit years in a column, the quality page names the two styles (R1)", async () => {
  const csv = ["编号,Hired", "E-1,3/5/2025", "E-2,3/6/2025", "E-3,3/7/2025", "E-4,3/13/25", "E-5,3/14/25"].join("\n") + "\n";
  const zh = await importCsvFile(csv, "hired.csv");
  assert.equal(zh.evaluate('getFieldProfile("Hired").typeKey'), "date");
  assert.equal(zh.evaluate("formatDateStyleLine(state.dateStyles[0])"), "「Hired」：主写法是 文本 月/日/年 3 个（如 3/5/2025）；另有 2 行是别的写法：文本 两位年份 2 个（如 3/13/25）。");
  assert.equal(isHidden(zh, "dateStyleSection"), false);
  assert.ok(htmlText(zh, "dateStyleDetails").includes("「Hired」：主写法是 文本 月/日/年 3 个（如 3/5/2025）；另有 2 行是别的写法：文本 两位年份 2 个（如 3/13/25）。"));
  const category = zh.evaluate('JSON.stringify(state.problemCategories.find((c) => c.kind === "dateStyle"))');
  const notes = JSON.parse(zh.evaluate(`JSON.stringify(listProblemRows(${category}).items.map((item) => item.note))`));
  assert.deepEqual(notes, ["文本 两位年份（主写法是 文本 月/日/年）", "文本 两位年份（主写法是 文本 月/日/年）"]);
  const en = await importCsvInLanguage(csv, "hired.csv", "en");
  assert.equal(en.evaluate("formatDateStyleLine(state.dateStyles[0])"), "“Hired”: the main format is text MM/DD/YYYY: 3 (e.g. 3/5/2025); 2 other rows use other formats: text with a two-digit year: 2 (e.g. 3/13/25).");
  // A column of two-digit years only is one style: no hint.
  const only = await importCsvFile(["编号,Hired", "E-1,3/5/25", "E-2,3/6/25", "E-3,3/13/25", "E-4,5-Mar-25"].join("\n") + "\n", "only.csv");
  assert.equal(only.evaluate('getFieldProfile("Hired").typeKey'), "date");
  assert.equal(only.evaluate("state.dateStyles.length"), 0);
  assert.equal(isHidden(only, "dateStyleSection"), true);
});

test("v3.4.1 previews: a blank-spelling preview is worked out once per profile, type, keys and manual type", async () => {
  const orders = await importRepoFile("examples/sample-orders.csv", { count: ["estimateConfirmedProfile"] });
  const imported = orders.calls().estimateConfirmedProfile;
  assert.ok(imported > 0);
  const fresh = (field, keys) => orders.evaluate(`(() => { const current = getConfirmedPlaceholderKeys(${JSON.stringify(field)}); const next = [...current, ...${JSON.stringify(keys)}.filter((key) => !current.includes(key))]; return JSON.stringify(estimateConfirmedProfile(getFieldProfile(${JSON.stringify(field)}), state.rows, current, next, state.numberFormatHints[${JSON.stringify(field)}], state.manualFieldTypes[${JSON.stringify(field)}])); })()`);
  const preview = (field, keys) => orders.evaluate(`JSON.stringify(previewPlaceholderConfirmation(${JSON.stringify(field)}, ${JSON.stringify(keys)}))`);
  const pending = JSON.parse(orders.evaluate("JSON.stringify(state.placeholders.filter((entry) => !entry.confirmed).map((entry) => [entry.field, entry.key]))"));
  assert.ok(pending.length >= 2);
  orders.calls();
  // Drawing the quality page again, and the report's list, work nothing out again.
  orders.evaluate("renderQuality()");
  orders.evaluate("buildReportData(new Date(2026, 10, 15, 9, 0, 0))");
  pending.forEach(([field, key]) => preview(field, [key]));
  assert.equal(orders.calls().estimateConfirmedProfile, 0);
  // What it gives back is what working it out gives.
  pending.forEach(([field, key]) => assert.equal(preview(field, [key]), fresh(field, [key])));
  // A type applied by hand (the type and the manual type are in the key): that field again, only it.
  const [field, key] = pending[0];
  const target = orders.evaluate(`getFieldProfile(${JSON.stringify(field)}).typeKey === "category" ? "numeric" : "category"`);
  orders.calls();
  orders.evaluate(`changeFieldType(${JSON.stringify(field)}, ${JSON.stringify(target)})`);
  // The rebuild draws the quality page: only the retyped field (one spelling, one key) again.
  assert.equal(orders.calls().estimateConfirmedProfile, 1);
  pending.forEach(([other, otherKey]) => preview(other, [otherKey]));
  assert.equal(orders.calls().estimateConfirmedProfile, 0);
  assert.equal(preview(field, [key]), fresh(field, [key]));
  assert.equal(JSON.parse(preview(field, [key])).typeKey, target);
  const others = pending.filter(([other]) => other !== field);
  assert.ok(others.length > 0);
  // Treating a spelling as blank rebuilds that profile: a new object, worked out again.
  orders.evaluate(`confirmPlaceholder(${JSON.stringify(others[0][0])}, ${JSON.stringify(others[0][1])})`);
  orders.calls();
  const left = JSON.parse(orders.evaluate("JSON.stringify(state.placeholders.filter((entry) => !entry.confirmed).map((entry) => [entry.field, entry.key]))"));
  left.forEach(([other, otherKey]) => assert.equal(preview(other, [otherKey]), fresh(other, [otherKey])));
  // A new import starts with nothing kept.
  // The keys are in the key: messy.csv's 金额 has two pending spellings, each one and both together
  // are three previews (the quality page asks for all three).
  const messy = await importRepoFile("tests/fixtures/checkup/messy.csv", { count: ["estimateConfirmedProfile"] });
  assert.equal(messy.calls().estimateConfirmedProfile, 3);
  const messyPreview = (keys) => messy.evaluate(`JSON.stringify(previewPlaceholderConfirmation("金额", ${JSON.stringify(keys)}))`);
  const messyFresh = (keys) => messy.evaluate(`JSON.stringify(estimateConfirmedProfile(getFieldProfile("金额"), state.rows, [], ${JSON.stringify(keys)}, state.numberFormatHints["金额"], state.manualFieldTypes["金额"]))`);
  const answers = [["-"], ["N/A"], ["-", "N/A"]].map((keys) => messyPreview(keys));
  assert.equal(messy.calls().estimateConfirmedProfile, 0);
  assert.deepEqual(answers, [["-"], ["N/A"], ["-", "N/A"]].map((keys) => messyFresh(keys)));
  assert.equal(new Set(answers.map((answer) => JSON.parse(answer).missingCount)).size, 3);
  assert.equal(orders.evaluate("globalThis.__kept = state.profiles.find((profile) => state.placeholderPreviews.has(profile)); Boolean(__kept)"), true);
  orders.evaluate("resetAnalysisState()");
  assert.equal(orders.evaluate("state.placeholderPreviews.has(__kept)"), false);
});

const V341_IMPORT_COUNTED = ["buildColumnProfile", "collectFieldWritings", "groupIdValueIndexes", "buildExactRowKey", "placeholderKey", "lookAlikeKey", "dateStyleOf", "estimateConfirmedProfile"];

test("v3.4.1 import: the import calls every check as often as v3.4.0", async () => {
  // v3.4.0 (16f39a3) counts; placeholderKey and estimateConfirmedProfile may only go down (the
  // previews are kept from commit 1 on: the per-spelling and per-column previews share a key).
  const V340 = {
    "examples/sample-orders.csv": { buildColumnProfile: 9, collectFieldWritings: 6, groupIdValueIndexes: 1, buildExactRowKey: 44, placeholderKey: 991, lookAlikeKey: 70, dateStyleOf: 41, estimateConfirmedProfile: 4 },
    "examples/sample-orders-en.csv": { buildColumnProfile: 9, collectFieldWritings: 6, groupIdValueIndexes: 1, buildExactRowKey: 44, placeholderKey: 993, lookAlikeKey: 71, dateStyleOf: 41, estimateConfirmedProfile: 4 },
    "tests/fixtures/checkup/messy.csv": { buildColumnProfile: 7, collectFieldWritings: 4, groupIdValueIndexes: 1, buildExactRowKey: 318, placeholderKey: 5101, lookAlikeKey: 294, dateStyleOf: 190, estimateConfirmedProfile: 4 },
    "tests/fixtures/stage3/en-formula-errors.xlsx": { buildColumnProfile: 4, collectFieldWritings: 1, groupIdValueIndexes: 0, buildExactRowKey: 11, placeholderKey: 66, lookAlikeKey: 11, dateStyleOf: 0, estimateConfirmedProfile: 0 }
  };
  const AT_MOST = new Set(["placeholderKey", "estimateConfirmedProfile"]);
  for (const [file, expected] of Object.entries(V340)) {
    const scope = await importRepoFile(file, { count: V341_IMPORT_COUNTED });
    assert.ok(scope.evaluate("state.rows.length") > 0, file);
    const calls = scope.calls();
    for (const name of V341_IMPORT_COUNTED) {
      if (AT_MOST.has(name)) assert.ok(calls[name] <= expected[name], `${file} ${name}: ${calls[name]} > ${expected[name]}`);
      else assert.equal(calls[name], expected[name], `${file} ${name}`);
    }
  }
});

// Every element of the fake DOM (innerHTML, textContent, value, classes, hidden; ids sorted) and both
// HTML reports with the times fixed, as sha256 (S\scripts\no-exclusion-dom2.cjs as a test). skip:
// ids left out of the hash (and returned on their own).
// v4.1.0 ①: adjust(id, value), when given, gives the value an element has in the page hash (skipped
// elements keep theirs).
function v341PageHashes(scope, skip = [], adjust = null) {
  const elements = {};
  const skipped = {};
  [...scope.elements.keys()].sort().forEach((id) => {
    const el = scope.elements.get(id);
    // Commit 3: the fake classList has no values() (every element's classes read as "" before), so
    // the class hidden is read with contains().
    const value = [el.innerHTML, el.textContent, el.value, el.classList?.contains?.("hidden") ? "hidden" : "", el.hidden].map((v) => (v === undefined ? null : String(v)));
    if (skip.includes(id)) skipped[id] = value;
    else elements[id] = adjust ? adjust(id, value) : value;
  });
  // The report hashes below were pinned on v3.4.0 (16f39a3), so the reports are built with that
  // version; the version itself is the version test's ("public current version markers agree…").
  const reports = JSON.parse(scope.evaluate(`(() => {
    const shown = currentLanguage; const out = [];
    for (const language of ["zh", "en"]) { currentLanguage = language; const data = buildReportData(new Date(2026, 10, 15, 9, 0, 0)); data.analysisTime = "T"; data.analysisTimeIso = "T"; data.exportTime = "T"; data.version = "v3.4.0"; out.push(buildHtmlReport(data)); }
    currentLanguage = shown; return JSON.stringify(out);
  })()`));
  const sha = (value) => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
  return { page: sha(elements), reports: reports.map(sha), skipped };
}

// v4.1.0 ①: the card's left button says 逐个改 (or 逐个看, 去改这一格, 去看这一行) with its own label; its words
// and label are blanked, on both sides of a comparison (the foot's button as 查看, so withoutCardEntries()
// takes it out as before).
const withoutV410CardLabels = (html) => html
  .replace(/(<button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="[A-Za-z]+") aria-label="[^"<>]+">[^<]*<\/button>/g, '$1 aria-label="‹L›">查看</button>')
  .replace(/(<button class="checkup-action" type="button" data-checkup-action="view" data-checkup-kind="[A-Za-z]+") aria-label="[^"<>]+">[^<]*<\/button>/g, '$1 aria-label="‹L›">‹L›</button>');

// v4.1.0 ①: the quality page's 在哪些行 (a column of the blanks and the high or low values tables, the
// rows after a date or writing line) and the other findings' 去处理 / 去核对, taken out.
const V410_ROW_IDS = ["qualityTable", "outlierTable", "dateStyleDetails", "lookAlikeDetails", "checkupOthersList"];
const withoutV410Rows = (html) => html
  .replace(/\s*<th>(?:空值在哪些行|在哪些行|Blank in rows|In rows)<\/th>/g, "")
  .replace(/\s*<td class="problem-lines">[\s\S]*?<\/td>/g, "")
  .replace(/<span class="problem-lines">[\s\S]*?<\/span> /g, "")
  .replace(/<span class="checkup-finding-go">[^<]*<\/span>/g, "");

// v4.1.0 ③: the right button of the placeholder, conversion and formula error cards. Before ③ the placeholder
// card had 按空值处理（N 处） there and the other two a 逐个改 as their only button; now all three have 逐个改
// on the left and 一起改… on the right. Each is one token with the left button's words, on both sides.
// v4.1.0 ④: the same for the date and writing cards (before, 导出写法统一的表 there, or a writing card's 逐个改 alone).
// v4.1.0 ⑤: the same for the duplicate and total cards (before, 不计入分析 there).
const withoutV410BatchButtons = (html) => html
  .replace(/<div class="checkup-card-foot"><button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="(placeholder|conversion|formulaError|dateStyle|lookAlike|duplicateRows|suspectedTotal)" aria-label="[^"<>]+">([^<]*)<\/button><button class="checkup-action" type="button" data-checkup-action="(?:batch|treat|standardize|exclude)" data-checkup-kind="\1"[^>]*>[^<]*<\/button><\/div>/g, "‹A:$1:$2›")
  .replace(/<button class="checkup-action" type="button" data-checkup-action="view" data-checkup-kind="(conversion|formulaError|lookAlike)" aria-label="[^"<>]+">([^<]*)<\/button>/g, "‹A:$1:$2›");

const withoutCardEntries = (html) => html
  .replace(/<button type="button" class="checkup-sample-line" data-checkup-action="sample" data-checkup-kind="[A-Za-z]+" data-checkup-sample="\d" aria-label="(?:在数据表里看第 ([\d,]+) 行|Show row ([\d,]+) in the table)">([\d,]+)<\/button>/g, (all, zh, en, line) => ((zh || en) === line ? `<span class="checkup-sample-line">${line}</span>` : all))
  .replace(/<div class="checkup-card-foot"><button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="([A-Za-z]+)" aria-label="[^"<>]+">(?:查看|View)<\/button>(<button class="checkup-action" type="button" data-checkup-action="(?:exclude|treat|standardize)" data-checkup-kind="\1">[^<]*<\/button>)<\/div>/g, "$2");

const V341_STEPS = [
  ["import", ""],
  ["treated", "if (getPendingCommonPlaceholders().length) confirmAllCommonPlaceholders()"],
  ["retyped", `(() => { const n = state.profiles.find((p) => p.typeKey === "numeric"); const c = state.profiles.find((p) => p.typeKey === "category"); const t = n || c; if (t) { changeFieldType(t.field, n ? "category" : "numeric"); } })()`]
];

test("v3.4.1 layer: nothing left out keeps every element and both reports byte for byte", async () => {
  // Pinned on v3.4.0 (16f39a3, again in commit 3 once the class hidden was read, see v341PageHashes()):
  // with nothing left out, every element and both reports, after the
  // import, after treating every common spelling as blank and after one type change, in Chinese and
  // English. Two parts are not v3.4.0's on purpose:
  // - #checkupCards (last column) is pinned on commit 0b (746747f): 0b changed the suspected-total
  //   card's action from 查看这一行 to 这一行不计入分析, and nothing else in it (checked against
  //   16f39a3 on 69 tables × 3 steps: 125 states differ, all in that button);
  // - the three elements 0b added above the problem rows stay empty (the strip hidden);
  // - commit 3's two asides of the quality heading: the first shown, the second hidden.
  // v4.1.0 ①: the cards' hash (the last value) blanks the left button's words and label
  // (withoutV410CardLabels()); the values are 9f9ddeb's, computed the same way.
  // v4.1.0 ③: and the right button of the placeholder, conversion and formula error cards is one token
  // (withoutV410BatchButtons()); the two import values are 5f7d972's computed the same way, and the new
  // code gives the same six values (the other four did not change: no such card after treating or retyping).
  // v4.1.0 ④: the date and writing cards' right button too: all six last values are 2fb8912's computed the same
  // way, and the new code gives the same.
  // v4.1.0 ⑤: the duplicate and total cards' right button too: the six values are ④'s computed the same way, and
  // the new code gives the same.
  // v4.1.0 ⑥: the page hashes leave out the eleven elements of 写法统一的表 taken off the export page; they are
  // bc42d49's without those eleven, and the new code gives the same without its tools (TOOL_IDS).
  // v4.1.1 ①: the twelve report hashes are 001af5d's texts with only the product's name in the title, the
  // heading and the footer's link replaced, compared byte for byte; then the Chinese ones with one
  // space more, 由 Unmess in the footer (a Latin name after a Chinese character).
  // v4.2.0 ①: the six page hashes are without the 55 elements of the two pages taken out, every other element byte for byte
  // as before; the twelve report hashes as GUARD_REPORT_SHA256's.
  // v4.2.0 ②: without the twelve elements of the column settings page and the drafts; of the others only the squares in the
  // sidebar (buttons now) and the types' names changed, byte for byte with those put back; TYPE_IDS are new.
  // v4.2.0 ③: without the 21 elements of the charts and the two tables of the statistics; of the others only the column names
  // of the sidebar (buttons now) and the strip over the statistics changed, byte for byte with those put back; STATISTICS_IDS are new.
  const STATISTICS_IDS = ["statisticsScope", "statisticsTypeNotice", "statisticsTypes", "statisticsCards", "statisticsMore", "sidebarSearch", "sidebarSearchEmpty"];
  const TYPE_IDS = ["sidebarTypeNotice", "sidebarTypesRow", "sidebarTypesValue", "sidebarTypesRestore", "dataColumnMenuType", "dataColumnMenuTypeLine", "fieldTypeBackdrop", "fieldTypeMenu", "fieldTypeTitle", "fieldTypeClose", "fieldTypeItems"];
  const NEW_IDS = ["problemRowsExclusion", "problemRowsExclusionText", "problemRowsExclusionAction"];
  const ASIDE_IDS = ["qualityAside", "qualityAsideExcluded"];
  // v3.4.1 commit 3: the problem rows' table frame and pager got ids (hidden only with emptyKind).
  const FRAME_IDS = ["problemRowsTableWrap", "problemRowsPager"];
  // v3.5.0: the data module took the place of the preview. The page hashes are 93dfc2a's with the seven
  // preview elements left out (the same six states, every other element byte for byte the same).
  const DATA_IDS = ["dataSection", "dataTableWrap", "dataTable", "dataPageInfo", "dataFirstPage", "dataPrevPage", "dataNextPage", "dataLastPage",
    "dataGoToBefore", "dataGoToRow", "dataGoToAfter", "dataGoToButton", "dataGoToMessage",
    "dataJumpBar", "dataJumpDot", "dataJumpKind", "dataJumpCategory", "dataJumpField", "dataJumpPosition", "dataJumpNote", "dataJumpPrev", "dataJumpNext", "dataJumpBack", "dataJumpClose",
    "dataJumpExclusion", "dataJumpExclusionText", "dataJumpExclusionAction", "dataJumpMessage", "dataJumpLive"];
  // v4.2.0 ⑤: the how-to panel (open or closed by the screen's width, its lines from listDataHowTo()) and the table's own box.
  const HOW_TO_IDS = ["dataBars", "dataTableArea", "dataPager", "dataHowTo", "dataHowToOpen", "dataHowToClose", "dataHowToTitle", "dataHowToItems", "dataHowToBackdrop"];
  // v4.2.0 ⑥: 只看有问题的行, off, with the number of 体检结果; its line and its sentence empty.
  const VIEW_IDS = ["dataOnlyProblems", "dataOnlyProblemsCount", "dataViewLegend", "dataViewKinds", "dataViewFixed", "dataViewCollapse", "dataViewMessage"];
  // v4.0.0 ③: the five elements of editing a cell, all empty here (the notice hidden); every other element as pinned.
  const EDIT_IDS = ["dataEditNotice", "dataEditMessage", "dataCellHolder", "dataCellInput", "dataCellEditor"];
  // v4.0.0 ④: the bar and the list of the changes; no change here, so the changes' button and the list
  // are hidden and empty, undo and redo gray.
  const BAR_IDS = ["dataUndo", "dataRedo", "dataChanges", "dataChangeList", "dataChangeItems"];
  // v4.0.0 ⑤: a row's menu, closed (hidden) and empty here.
  // v4.1.0 ⑤: and its 恢复这 N 行, empty and never shown here (hidden in index.html, the ⑤ menu test).
  const ROW_MENU_IDS = ["dataRowMenu", "dataRowMenuAction", "dataRowMenuNote", "dataRowMenuRestore"];
  // v4.0.0 ⑥: a column's menu, closed (hidden) and empty here; the bar's 去掉这一列, hidden and empty.
  const COLUMN_MENU_IDS = ["dataColumnMenu", "dataColumnMenuAction", "dataColumnMenuNote", "dataJumpDropColumn"];
  // v4.0.0 ⑦: the strip of the changes waiting (hidden: nothing waits here) and the sentence after a check (empty).
  const RECHECK_IDS = ["dataRecheck", "dataRecheckText", "dataRecheckButton", "dataRecheckMessage"];
  // v4.0.0 ⑧: the list's 导出改动清单. v4.2.0 ④: the export panel, closed, with what each file holds, its name and an
  // empty line for what becomes of it.
  const CLEANED_IDS = ["dataChangeExport", "cleanedExportCount", "exportFormatCsv", "exportFormatXlsx", "cleanedExportFile", "exportCleaned", "cleanedExportStatus", "changesExportCount", "changesExportNote", "changesExportFile",
    "exportEditChanges", "changesExportStatus", "reportExportFile", "exportHtmlReport", "reportExportStatus", "exportOpen", "exportBackdrop", "exportPanel", "exportPanelClose"];
  // v4.2.0, review R1 and R4: the export panel's two more lines, empty here (nothing counted again, no Excel file).
  const PANEL_LINE_IDS = ["cleanedExportTotals", "cleanedExportDataOnly"];
  // v4.0.0 ⑨: the sidebar's 改动 row, hidden and empty (no change here).
  const CHANGES_IDS = ["sidebarChangesRow", "sidebarChangesValue"];
  // v4.0.0 ⑩: the dialog before another file, closed and empty (nothing here changes the table).
  const LEAVE_IDS = ["leaveDialog", "leaveDialogText", "leaveDialogMessage", "leaveDialogExport", "leaveDialogContinue", "leaveDialogCancel"];
  // v4.1.0 ①: the quality page's two asides for a changed table and the bar's 删除这一行, hidden and empty here.
  const V410_IDS = ["qualityAsideEdited", "qualityAsideEditedExcluded", "dataJumpDeleteRow"];
  // v4.1.0 ③: the 一起改 panel's ten elements, closed (hidden once a table is in, ⑥) and empty here.
  const BATCH_IDS = ["dataBatch", "dataBatchTitle", "dataBatchNotes", "dataBatchTable", "dataBatchMore", "dataBatchSummary", "dataBatchApply", "dataBatchCancel", "dataBatchAskConfirm", "dataBatchAskCancel"];
  // v4.1.0 ⑥: the tools' button, boxes, samples and menu items, empty here (a new table closes and empties the panel).
  const TOOL_IDS = ["dataStandardize", "dataReplace", "dataReplaceFind", "dataReplaceWith", "dataReplaceScope", "dataReplaceWhole", "dataReplaceCase", "dataBatchSamples", "dataColumnMenuReplace", "dataColumnMenuStandardize", "dataColumnMenuFill", "dataColumnMenuLine"];
  const cleanedWords = (language) => (language === "zh"
    ? [" 行 × ", " 列", "还没有改动", "整理好的表", "改动清单", "体检报告"]
    : [" rows × ", " columns", "No changes yet", "cleaned", "changes", "checkup-report"]);
  const PINNED = [
    ["examples/sample-orders.csv", "import", "5b9bae4c94220956844ef5ba5c3f75d3db480634b29e1f3d7a704ba05cfc960e", "b8c646a6288aab0aabc0dd5ce966e235a0974bb1ce84dd7545c756fb0bf9c550", "9ea08d395807ca7da7468d6b8aa65afc89725c38d36bf390416a20b25ac66f67", "59d59128749be521adb8815ee01e9ef871c00944f57ce1a72057f9c13cfc071e"],
    ["examples/sample-orders.csv", "treated", "28e4131970afed819aed8c044575bb65a98ca12f0ea484281a89fd1ab81ee9e5", "526129443e780e89280eac6a480276ea288fa015569bcba3311ae716410ef47a", "76cbc9b2327d698ed1a6b336834555a547a37c7c2d8e139e5f6266d9e5fca242", "7242738e3abe31a6f3d422c34cf90790fc47547b15bc6e8b0adeb0d7d30d757b"],
    ["examples/sample-orders.csv", "retyped", "2f254244f304579caf5200c03c38b0f6e419e1ac2a608786b3f5456b9edb2e9b", "bc43f6420425322dc71d5a64647bebf20cac441ef87d5bd7a18dc06d9d9769b7", "1a7e259c3bc04e4c3ce83cc52dec4f52c1fb5bc493233fbeaf7ddf066ace835d", "4e18a9e32665e9a9c032e47a6a3a6299988f81a3227cffddeafede51b7868304"],
    ["examples/sample-orders-en.csv", "import", "10236af42e0d2c036983240f42ab9f943bbc5f981483c93a922bb4f0df59b2f4", "0c767f635705718ac35e021ea07ee48874f9f1b7007a7bf96a4d300f100c2a82", "d6e119a4c996f62f27722738eb076dae1c220bd44dac0ce60244c044acc9ed8b", "77d5d2bcaaaeb9e8d853f67fa1c7c42f1de81d03468788c8119143cd821db79a"],
    ["examples/sample-orders-en.csv", "treated", "2d8bfae4783eadf1cd44ad5f0ea2502fde5454c4f68b056d9f7b01796079ba7b", "e748524ae25dbaa30748e59361711a66142fd30fa8c10382a8c87f0f30c569a8", "14e4998705ca3ef2e2a5af174dc4edb5ebdb26e0e2185aca0fee4dfff1599470", "3caa586a7ca68f8d66609f458f637b69da44e787ede450e117ffcd2e5161ec8b"],
    ["examples/sample-orders-en.csv", "retyped", "4489afd50ac253fc77b57f599cce8126be12e48be03b1213ca5e439cc68ad197", "aba51eaa44dde1dd822fa796f6dd7658506248ac930644e4abec217dd3e23b95", "a5fa9422bba22a9adffe611add18ecb6750f9b5bdd45e2060c0725be759ad1d1", "b6852f0fe541283a96b054cc74f90b6594af1186fb411bc95d7c5f7f5a341c31"]
  ];
  const sha = (value) => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
  let row = 0;
  for (const [file, language] of [["examples/sample-orders.csv", "zh"], ["examples/sample-orders-en.csv", "en"]]) {
    const scope = await importRepoFile(file, { language });
    for (const [name, code] of V341_STEPS) {
      if (code) scope.evaluate(code);
      assert.equal(scope.evaluate("state.qualityLayer || null"), null);
      // v4.1.0 ①: the five elements with 在哪些行 or 去处理 count without them (each has some after the import),
      // its two asides for a changed table and the bar's 删除这一行 are left out (hidden and empty here).
      const stripped = [];
      const hashes = v341PageHashes(scope, ["checkupCards", ...NEW_IDS, ...ASIDE_IDS, ...FRAME_IDS, ...DATA_IDS, ...EDIT_IDS, ...BAR_IDS, ...ROW_MENU_IDS, ...COLUMN_MENU_IDS, ...RECHECK_IDS, ...CLEANED_IDS, ...PANEL_LINE_IDS, ...CHANGES_IDS, ...LEAVE_IDS, ...V410_IDS, ...BATCH_IDS, ...TOOL_IDS, ...TYPE_IDS, ...STATISTICS_IDS, ...HOW_TO_IDS, ...VIEW_IDS],
        (id, value) => {
          if (!V410_ROW_IDS.includes(id)) return value;
          const html = withoutV410Rows(value[0]);
          if (html !== value[0]) stripped.push(id);
          return [html, ...value.slice(1)];
        });
      if (name === "import") assert.deepEqual(stripped, ["checkupOthersList", "dateStyleDetails", "lookAlikeDetails", "outlierTable", "qualityTable"], `${file} ${name}`);
      assert.equal((hashes.skipped.dataTable[0].match(/<td class="data-line">/g) || []).length, 42, `${file} ${name}`);
      // v3.5.0 commit 4: without its two additions (the sample rows' buttons, a second button in a foot) the
      // cards are the pinned ones, byte for byte.
      const cards = [...hashes.skipped.checkupCards];
      cards[0] = withoutCardEntries(withoutV410CardLabels(withoutV410BatchButtons(cards[0])));
      assert.notEqual(cards[0], hashes.skipped.checkupCards[0]);
      assert.deepEqual([file, name, hashes.page, ...hashes.reports, sha(cards)], PINNED[row], `${file} ${name}`);
      assert.deepEqual(BATCH_IDS.map((id) => hashes.skipped[id]), BATCH_IDS.map((id) => ["", "", "", id === "dataBatch" ? "hidden" : "", null]), `${file} ${name}`);
      assert.deepEqual(TOOL_IDS.map((id) => hashes.skipped[id]), TOOL_IDS.map((id) => ["", "", "", id === "dataBatchSamples" ? "hidden" : "", null]), `${file} ${name}`);
      assert.deepEqual(NEW_IDS.map((id) => hashes.skipped[id]), [["", "", "", "hidden", null], ["", "", "", "", null], ["", "", "", "", null]], `${file} ${name}`);
      assert.deepEqual(ASIDE_IDS.map((id) => hashes.skipped[id][3]), ["", "hidden"], `${file} ${name}`);
      assert.deepEqual(FRAME_IDS.map((id) => hashes.skipped[id][3]), ["", ""], `${file} ${name}`);
      assert.deepEqual(EDIT_IDS.map((id) => hashes.skipped[id]), [["", "", "", "hidden", null], ...Array(4).fill(["", "", "", "", null])], `${file} ${name}`);
      assert.deepEqual(BAR_IDS.map((id) => hashes.skipped[id]), [["", "", "", "", null], ["", "", "", "", null], ["", "", "", "hidden", null], ["", "", "", "hidden", null], ["", "", "", "", null]], `${file} ${name}`);
      assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify([dom.dataUndo.disabled, dom.dataRedo.disabled])")), [true, true], `${file} ${name}`);
      assert.deepEqual(ROW_MENU_IDS.map((id) => hashes.skipped[id]), [["", "", "", "hidden", null], ["", "", "", "", null], ["", "", "", "", null], ["", "", "", "", null]], `${file} ${name}`);
      assert.deepEqual(COLUMN_MENU_IDS.map((id) => hashes.skipped[id]), [["", "", "", "hidden", null], ["", "", "", "", null], ["", "", "", "", null], ["", "", "", "hidden", null]], `${file} ${name}`);
      assert.deepEqual(RECHECK_IDS.map((id) => hashes.skipped[id]), [["", "", "", "hidden", null], ["", "", "", "", null], ["", "", "", "", null], ["", "", "", "", null]], `${file} ${name}`);
      const [rowsWord, columnsWord, noChange, ...labels] = cleanedWords(language);
      const blank = ["", "", "", "", null];
      const said = (text) => ["", text, "", "", null];
      const stem = file.replace(/^examples\/|\.csv$/g, "");
      const [cleanedFile, changesFile, reportFile] = labels.map((label, position) => said(`${stem}_${label}_${scope.evaluate("formatReportFileDate(new Date())")}.${["xlsx", "csv", "html"][position]}`));
      assert.deepEqual(CLEANED_IDS.map((id) => hashes.skipped[id]), [blank, said(`42${rowsWord}${scope.evaluate("state.fields.length")}${columnsWord}`), blank, blank, cleanedFile, blank, blank, said(noChange), blank, changesFile,
        blank, blank, reportFile, blank, blank, blank, blank, blank, blank], `${file} ${name}`);
      assert.deepEqual(PANEL_LINE_IDS.map((id) => hashes.skipped[id]), [blank, blank], `${file} ${name}`);
      assert.deepEqual(CHANGES_IDS.map((id) => hashes.skipped[id]), [["", "", "", "hidden", null], ["", "", "", "", null]], `${file} ${name}`);
      assert.deepEqual(LEAVE_IDS.map((id) => hashes.skipped[id]), Array(6).fill(["", "", "", "", null]), `${file} ${name}`);
      assert.deepEqual(V410_IDS.map((id) => hashes.skipped[id][3]), ["hidden", "hidden", "hidden"], `${file} ${name}`);
      // Closed and empty; only the retyped table has a sentence under the list and the row 改过类型.
      assert.deepEqual(TYPE_IDS.filter((id) => hashes.skipped[id].some((value, i) => i < 3 && value)), name === "retyped" ? ["sidebarTypeNotice", "sidebarTypesValue"] : [], `${file} ${name}`);
      // The statistics page is not the one open: no cards, no kinds; only the rows it counts.
      assert.deepEqual(STATISTICS_IDS.map((id) => hashes.skipped[id]), [said(language === "zh" ? "42 行" : "42 rows"), ["", "", "", "hidden", null], ["", "", "", "hidden", null], blank, ["", "", "", "hidden", null], ["", "", "", "hidden", null], ["", "", "", "hidden", null]], `${file} ${name}`);
      row += 1;
    }
  }
  assert.equal(row, PINNED.length);
});
