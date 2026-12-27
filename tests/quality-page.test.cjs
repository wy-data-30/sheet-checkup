// 质量检查：报告里的各节、问题行清单和问题行文件。
const {
  test, assert, path, createScriptContext, fs, put, statisticsCard, statisticsText, readExampleCsv, commitRows,
  qualityFigures, reportPart, importStage3Fixture, importWorkbookFile, importCsvFile, idDuplicates, behaviorCsv,
  commitColumns, YEARS_WITH_DASHES, PLACEHOLDER_MAYBE_NOTE_TEXT, UNIT_SECTION_COLUMNS, WEIGHT_CONFLICT_TEXT,
  SALES_CONVERSION_TEXT, FLOOR_HINT_TEXT, ORDER_AMOUNT_CONVERSION_TEXT, importEveryQualityFile, problemRowCheck,
  PREVIEW_CITIES, knownIssues, buildErrorWorkbook, totalsCsv, subtotalsCsv, setFieldType, lookAlikesOf,
  clickSampleButton, sampleOrdersFetchedText, typeNotice, importCsvInLanguage, jumpState
} = require("./helpers.cjs");

// The rows of the report's 编号重复: column, value, times, file rows, note.
const idRows = (scope) => reportPart(scope, "ids").rows;
const idNotes = (scope) => reportPart(scope, "ids").notes;

test("the ID duplicate figure counts the columns with a repeated value, not the mostly repeated ones", async () => {
  assert.equal(qualityFigures(await importStage3Fixture("订单表.csv")).idFields, 1);
  assert.equal(qualityFigures(await importStage3Fixture("成绩表.csv")).idFields, 0);
  // 用户ID and 会话ID are mostly repeated, so only 事件ID counts.
  assert.equal(qualityFigures(await importCsvFile(behaviorCsv(), "sample-user-behavior.csv")).idFields, 1);
});

test("the report lists each ID field's duplicate values, the mostly repeated ones as one line, and the fields without any", async () => {
  const roster = await importStage3Fixture("花名册.xlsx");
  assert.deepEqual(reportPart(roster, "ids").heads, ["字段", "重复值", "出现次数", "文件行号", "说明"]);
  assert.deepEqual([...new Set(idRows(roster).map((row) => row[0]))], ["工号", "身份证号", "手机号"]);
  assert.deepEqual(idRows(roster)[0], ["工号", "E1012", "3", "13、14、25", "其中 2 行内容完全相同"]);

  const behavior = await importCsvFile(behaviorCsv(), "sample-user-behavior.csv");
  put(behavior.context, "__hintItem", idDuplicates(behavior.evaluate)[1]);
  assert.deepEqual(idRows(behavior).filter((row) => row[0] === "用户ID"), [["用户ID", "—", "—", "—", behavior.evaluate("escapeHtml(formatMostlyRepeatedIdHint(__hintItem))")]]);

  assert.deepEqual(idNotes(await importStage3Fixture("成绩表.csv")), ["编号列没有编号重复（已检查：学号、姓名）"]);

  const none = createScriptContext();
  commitRows(none, ["城市"], [{ 城市: "上海" }, { 城市: "上海" }], "cities.csv");
  assert.deepEqual(idNotes(none), ["未识别到编号列。"]);

  const mixed = createScriptContext();
  commitRows(mixed, ["学号", "订单号"], [{ 学号: "S1", 订单号: "D1" }, { 学号: "S2", 订单号: "D1" }], "mixed.csv");
  assert.deepEqual(idRows(mixed), [["订单号", "D1", "2", "—", ""]]);
  assert.deepEqual(idNotes(mixed), ["其余编号列没有编号重复（已检查：学号）"]);
});

test("the report's ID duplicates show without numeric fields, escape data and note long lists", async () => {
  const textOnly = createScriptContext();
  commitRows(textOnly, ["<i>编号</i>", "姓名"], [{ "<i>编号</i>": "<b>x</b>", 姓名: "甲" }, { "<i>编号</i>": "<b>x</b>", 姓名: "乙" }], "text-only.csv");
  assert.match(reportPart(textOnly, "outliers").text, /未识别到数字列/);
  assert.deepEqual(idRows(textOnly)[0].slice(0, 3), ["&lt;i&gt;编号&lt;/i&gt;", "&lt;b&gt;x&lt;/b&gt;", "2"]);

  const ids = [
    ...Array.from({ length: 15 }, () => "S000"),
    ...Array.from({ length: 11 }, (_, index) => [`S${index + 1}`, `S${index + 1}`]).flat(),
    ...Array.from({ length: 40 }, (_, index) => `S${index + 100}`)
  ];
  const long = await importCsvFile(`学号\r\n${ids.join("\r\n")}\r\n`);
  assert.deepEqual(idRows(long)[0].slice(1, 4), ["S000", "15", "2、3、4、5、6、7、8、9、10、11 等 15 个"]);
  assert.equal(idRows(long).length, 10);
  assert.deepEqual(idNotes(long), ["「学号」共 12 个重复值，只列出前 10 个"]);

  long.evaluate("beginImport()");
  assert.equal(long.evaluate("state.idDuplicates.length"), 0);
});

// The rows of the report's 像是空值的写法: column, writing, tier, times, file rows.
const writingRows = (scope) => reportPart(scope, "writings").rows;

test("the figure of writings that may mean blank counts the fields that hold one", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  assert.equal(qualityFigures(orders).writingFields, 4);
  orders.evaluate('__clearWriting("金额", "N/A")');
  assert.equal(qualityFigures(orders).writingFields, 3);
  orders.evaluate("__clearCommonWritings()");
  assert.equal(qualityFigures(orders).writingFields, 0);
  assert.equal(qualityFigures(await importStage3Fixture("成绩表.csv")).writingFields, 0);
});

test("the report lists each writing with its column, how many and in which rows; the bar has the same ones in its list", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  assert.deepEqual(writingRows(orders), [
    ["下单日期", "「—」", "常见", "1", "17"], ["数量", "「—」", "常见", "1", "12"], ["金额", "「N/A」", "常见", "1", "15"], ["备注", "「N/A」", "常见", "1", "29"], ["备注", "「—」", "常见", "1", "30"]
  ]);
  const categories = JSON.parse(orders.evaluate("JSON.stringify(state.problemCategories)"));
  assert.deepEqual(categories.filter((item) => item.kind === "placeholder").map(({ kind, field, key }) => [kind, field, key]),
    [["placeholder", "下单日期", "—"], ["placeholder", "数量", "—"], ["placeholder", "金额", "N/A"], ["placeholder", "备注", "N/A"], ["placeholder", "备注", "—"]]);
  assert.doesNotMatch(reportPart(orders, "writings").text, /按空值处理|也可能是有效值/);

  assert.deepEqual(reportPart(await importStage3Fixture("成绩表.csv"), "writings").notes, ["没有发现像是空值的写法。"]);
});

test("the report's writings name raw texts, maybe-valid keys and missing row numbers", () => {
  const amount = commitColumns({ 金额: ["100", "200", "N/A", "约500", "300", "400", "500"], 年份: YEARS_WITH_DASHES });
  assert.deepEqual(writingRows(amount), [["金额", "「N/A」", "常见", "1", "—"], ["年份", "「—」", "常见", "3", "—"]]);

  const raw = commitColumns({ 备注: ["Ｎ／Ａ", "－－", "好", "N/A", " N/A "] });
  assert.deepEqual(writingRows(raw).map((row) => [row[1], row[3]]), [["「N/A」（原文：Ｎ／Ａ、N/A）", "3"], ["「--」（原文：－－）", "1"]]);

  const maybe = commitColumns({ 是否会员: ["有", "无", "有", "无", "有", "有"], 金额: ["1,200", "-", " - ", "3,400", "560", "(200)"] });
  assert.deepEqual(writingRows(maybe).map((row) => row.slice(0, 4)), [["是否会员", "「无」", "可能是有效值", "2"], ["金额", "「-」", "可能是有效值", "2"]]);
  assert.deepEqual(reportPart(maybe, "writings").notes, [`说明：${PLACEHOLDER_MAYBE_NOTE_TEXT}在会计格式里，「-」通常表示 0。`]);

  const escaped = commitColumns({ "<b>x</b>": ["N/A", "1", "2"] });
  assert.deepEqual(writingRows(escaped)[0].slice(0, 2), ["&lt;b&gt;x&lt;/b&gt;", "「N/A」"]);
});

test("cleared writings and those of a column not checked are not listed, and more than ten rows end with 等", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('__clearWriting("金额", "N/A")');
  orders.evaluate('changeFieldType("备注", "ignore")');
  assert.deepEqual(writingRows(orders), [["下单日期", "「—」", "常见", "1", "17"], ["数量", "「—」", "常见", "1", "12"]]);

  const many = await importCsvFile(`编号,备注\r\n${Array.from({ length: 12 }, (_, index) => `A${index},N/A`).join("\r\n")}\r\nA99,好\r\n`);
  assert.deepEqual(writingRows(many), [["备注", "「N/A」", "常见", "12", "2、3、4、5、6、7、8、9、10、11 等 12 个"]]);
});

test("field labels add the unit unless the name already ends with it", () => {
  const { context, evaluate } = createScriptContext();
  context.__labelCases = [
    ["金额", "元", "金额（元）"], ["金额（元）", "元", "金额（元）"], ["金额(元)", "元", "金额(元)"], ["金额/元", "元", "金额/元"],
    ["金额【元】", "元", "金额【元】"], ["金额[元]", "元", "金额[元]"], ["金额 元", "元", "金额 元"], ["金额-元", "元", "金额-元"], ["金额元", "元", "金额元"],
    ["weight_kg", "kg", "weight_kg"], ["重量kg", "kg", "重量kg"], ["重量KG", "kg", "重量KG"], ["重量（ＫＧ）", "kg", "重量（ＫＧ）"],
    ["bag", "kg", "bag（kg）"], ["backlog", "kg", "backlog（kg）"], ["元旦活动数", "元", "元旦活动数（元）"], ["数量", "", "数量"]
  ];
  assert.deepEqual(
    JSON.parse(evaluate("JSON.stringify(__labelCases.map(([field, unit]) => formatFieldLabelWithUnit(field, unit)))")),
    context.__labelCases.map(([, , label]) => label)
  );
});

test("the statistics card says the unit beside the name; the report's outlier table in its label", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const card = statisticsCard(orders, "金额");
  assert.ok(card.includes('title="金额">金额</h3><span class="statistics-unit">元</span></div>'), card);
  assert.ok(statisticsText(orders, "金额").endsWith("29 格有数字，1 格认不出：N/A"), statisticsText(orders, "金额"));
  assert.ok(!statisticsCard(orders, "数量").includes("statistics-unit"));
  assert.deepEqual(reportPart(orders, "outliers").rows.map((row) => row.slice(0, 2)), [["数量", "1"], ["金额（元）", "1"]]);
  assert.ok(reportPart(orders, "blanks").rows.some((row) => row[0] === "金额"));
});

test("the report lists numbers read by unit and numeric-looking fields, and leaves empty parts out", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  assert.deepEqual(reportPart(orders, "units").lines, [orders.evaluate(`escapeHtml(${JSON.stringify(ORDER_AMOUNT_CONVERSION_TEXT)})`)]);
  assert.equal(reportPart(orders, "numericLooking"), null);

  const scope = commitColumns(UNIT_SECTION_COLUMNS);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(buildNumberConversionSummary(state.profiles).map(formatNumberConversion))")), [WEIGHT_CONFLICT_TEXT, SALES_CONVERSION_TEXT]);
  assert.deepEqual(reportPart(scope, "units").lines, [WEIGHT_CONFLICT_TEXT, SALES_CONVERSION_TEXT]);
  assert.deepEqual(reportPart(scope, "numericLooking").lines, [FLOOR_HINT_TEXT]);

  scope.evaluate('changeFieldType("销量", "ignore"); changeFieldType("重量", "ignore"); changeFieldType("楼层", "numeric")');
  assert.deepEqual([reportPart(scope, "units"), reportPart(scope, "numericLooking")], [null, null]);
});

test("number conversion texts order conflicting units by count, then first appearance", () => {
  const { context, evaluate } = createScriptContext();
  context.__items = [
    { field: "长度", unit: "", unitCount: 0, unitSamples: [], magnitudeCount: 0, fullwidthCount: 2, conflictUnits: [{ unit: "mm", count: 3 }, { unit: "cm", count: 2 }, { unit: "km", count: 2 }] },
    { field: "金额", unit: "元", unitCount: 5, unitSamples: ["1元", "2元", "3元"], magnitudeCount: 1, fullwidthCount: 1, conflictUnits: [] }
  ];
  assert.deepEqual(JSON.parse(evaluate("JSON.stringify(__items.map(formatNumberConversion))")), [
    "「长度」：2 个全角数字已按半角读取；同时出现 mm（3 个）、cm（2 个）和 km（2 个），没有按单位读取，这些值不能读成数字。",
    "「金额」：按\"元\"读取了 5 个值（1元、2元、3元）；按万/亿换算了 1 个值；1 个全角数字已按半角读取"
  ]);
  const scope = commitColumns({ 长度: ["3cm", "5mm", "7km", "2mm", "4cm", "8km", "6mm"] });
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(buildNumberConversionSummary(state.profiles)[0].conflictUnits)")), [
    { unit: "mm", count: 3 }, { unit: "cm", count: 2 }, { unit: "km", count: 2 }
  ]);
});

test("the report has the number parts even without numeric fields", () => {
  const scope = commitColumns({ 楼层: ["1", "2", "3", "B1", "B2", "4"], 重量: ["5kg", "500千克", "2kg", "1kg", "3kg", "4kg"] });
  assert.equal(scope.evaluate('getProfilesByType("numeric").length'), 0);
  assert.match(reportPart(scope, "numericLooking").text, /「楼层」/);
  assert.match(reportPart(scope, "units").text, /「重量」/);
});

test("every problem-row list matches its quality count on the stage3 fixtures and examples", async () => {
  const scopes = await importEveryQualityFile();
  // 11 stage3 fixtures (en-subtotal.csv) and 10 examples.
  assert.equal(scopes.length, 21);
  for (const [fileName, scope] of scopes) {
    const { names, mismatches } = problemRowCheck(scope);
    assert.deepEqual(mismatches, [], fileName);
    assert.ok(names.length > 0, fileName);
  }
  const names = (fileName) => problemRowCheck(scopes.find(([name]) => name === fileName)[1]).names;
  assert.deepEqual(names("订单表.csv"), [
    "missing / 备注 = 26",
    "conversion / 下单日期 = 1", "conversion / 数量 = 1", "conversion / 金额 = 1",
    "outlier / 数量 = 1", "outlier / 金额 = 1",
    "idDuplicate / 订单号 = 2",
    "placeholder / 下单日期 / — = 1", "placeholder / 数量 / — = 1", "placeholder / 金额 / N/A = 1",
    "placeholder / 备注 / N/A = 1", "placeholder / 备注 / — = 1"
  ]);
  assert.deepEqual(names("花名册.xlsx"), [
    "missing / 身份证号 = 2", "conversion / 月薪 = 2", "dateStyle / 入职日期 = 6", "outlier / 月薪 = 3", "duplicateRows = 2",
    "idDuplicate / 工号 = 3", "idDuplicate / 身份证号 = 3", "idDuplicate / 手机号 = 3"
  ]);
  // 用户ID and 会话ID are mostly repeated: no entry for them.
  assert.deepEqual(names("sample-user-behavior.csv").filter((name) => name.startsWith("idDuplicate")), ["idDuplicate / 事件ID = 4"]);
});

test("problem-row lists follow cells cleared, manual types, ignored fields and undo", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const check = () => {
    const result = problemRowCheck(orders);
    assert.deepEqual(result.mismatches, []);
    return result.names;
  };
  orders.evaluate("__clearCommonWritings()");
  assert.deepEqual(check().filter((name) => !name.startsWith("placeholder")), [
    "missing / 下单日期 = 1", "missing / 数量 = 1", "missing / 金额 = 1", "missing / 备注 = 28",
    "outlier / 数量 = 1", "outlier / 金额 = 1", "idDuplicate / 订单号 = 2"
  ]);
  assert.equal(orders.evaluate('listProblemRows({ kind: "placeholder", field: "金额", key: "N/A" })'), null);

  // 客户名称 becomes a mostly repeated ID field; 备注 is ignored but keeps its missing values.
  orders.evaluate('changeFieldType("金额", "category"); changeFieldType("客户名称", "id"); changeFieldType("备注", "ignore")');
  const ignored = check();
  assert.ok(ignored.includes("missing / 备注 = 28"));
  assert.ok(!ignored.some((name) => name.startsWith("outlier / 金额") || name.startsWith("idDuplicate / 客户名称")));

  orders.evaluate('changeFieldType("金额", "numeric"); changeFieldType("数量", "date")');
  assert.ok(check().includes("conversion / 数量 = 29"));
  orders.evaluate('undoTableStep()');
  const undone = check();
  assert.ok(undone.includes("conversion / 金额 = 1"));
  assert.ok(!undone.includes("missing / 金额 = 1"));
  assert.equal(orders.evaluate('state.manualFieldTypes["金额"]'), undefined);
  assert.equal(orders.evaluate('getFieldProfile("金额").typeKey'), "numeric");
});

test("ID duplicate rows follow the report's order, with every value and row", async () => {
  const ordered = await importCsvFile(`编号,值\r\n${["A", "B", "A", "B", "C", "B", "C"].map((id, index) => `${id},${index}`).join("\r\n")}\r\n`);
  const items = JSON.parse(ordered.evaluate('JSON.stringify(listProblemRows({ kind: "idDuplicate", field: "编号" }).items.map((item) => [item.value, item.line, item.note]))'));
  assert.deepEqual(items, [
    ["B", 3, "第 1 组：「B」出现 3 次"], ["B", 5, "第 1 组：「B」出现 3 次"], ["B", 7, "第 1 组：「B」出现 3 次"],
    ["A", 2, "第 2 组：「A」出现 2 次"], ["A", 4, "第 2 组：「A」出现 2 次"],
    ["C", 6, "第 3 组：「C」出现 2 次"], ["C", 8, "第 3 组：「C」出现 2 次"]
  ]);

  // More than 10 duplicate values: the summary lists 10, the problem rows every one.
  const ids = [
    ...Array.from({ length: 15 }, () => "S000"),
    ...Array.from({ length: 11 }, (_, index) => [`S${index + 1}`, `S${index + 1}`]).flat(),
    ...Array.from({ length: 40 }, (_, index) => `S${index + 100}`)
  ];
  const long = await importCsvFile(`学号\r\n${ids.join("\r\n")}\r\n`);
  assert.deepEqual(problemRowCheck(long).mismatches, []);
  const result = JSON.parse(long.evaluate('JSON.stringify(listProblemRows({ kind: "idDuplicate", field: "学号" }))'));
  assert.equal(result.items.length, 37);
  assert.equal(new Set(result.items.map((item) => item.value)).size, 12);
  assert.equal(result.items.filter((item) => item.value === "S000").length, 15);
  assert.equal(long.evaluate('state.idDuplicates[0].values.length'), 10);
});

test("duplicate-row lists mark the kept first row of each group", async () => {
  const scope = await importCsvFile("城市,值\r\n上海,1\r\n北京,2\r\n上海,1\r\n北京,2\r\n上海,1\r\n广州,3\r\n");
  const result = JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "duplicateRows" }))'));
  assert.equal(result.groupCount, 2);
  assert.equal(scope.evaluate("state.duplicateRows"), 3);
  assert.deepEqual(result.items.map((item) => [item.line, item.group, item.kept, item.note]), [
    [2, 1, true, "第 1 组（保留）"], [4, 1, false, "第 1 组"], [6, 1, false, "第 1 组"],
    [3, 2, true, "第 2 组（保留）"], [5, 2, false, "第 2 组"]
  ]);
});

test("missing, conversion and outlier lists explain each row", async () => {
  const scope = await importCsvFile("金额,备注\r\n10,a\r\n12,N/A\r\n,b\r\n11,c\r\n待定,d\r\n13,e\r\n9,f\r\n10,g\r\n11,h\r\n12,i\r\n500,j\r\n");
  scope.evaluate('__clearWriting("备注", "N/A")');
  const notes = (category) => JSON.parse(scope.evaluate(`JSON.stringify(listProblemRows(${JSON.stringify(category)}).items.map((item) => [item.line, item.note]))`));
  assert.deepEqual(notes({ kind: "missing", field: "金额" }), [[4, "空值"]]);
  assert.deepEqual(notes({ kind: "missing", field: "备注" }), [[3, "空值"]]);
  assert.deepEqual(notes({ kind: "conversion", field: "金额" }), [[6, "认不出是数字"]]);
  const bounds = JSON.parse(scope.evaluate('JSON.stringify(getQualityNumericStats().find((stat) => stat.field === "金额"))'));
  assert.deepEqual(notes({ kind: "outlier", field: "金额" }), [[12, `高于上界 ${scope.evaluate(`formatFieldNumber("金额", ${bounds.upperBound})`)}`]]);
  assert.equal(scope.evaluate('listProblemRows({ kind: "conversion", field: "备注" })'), null);
  assert.equal(scope.evaluate('listProblemRows({ kind: "missing", field: "不存在" })'), null);
});

test("parse-warning lists show rows that were imported and say when there is none", async () => {
  const scope = await importCsvFile("a,b,c\n1,2,3\n\n,\n3\n4,5,6\n");
  const items = JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "parseWarnings" }).items)'));
  assert.deepEqual(items.map(({ index, line }) => [index, line]), [[null, 4], [1, 5]]);
  assert.equal(items[0].note, "第 4 行只有 2 列（表头有 3 列），缺少的单元格当作空的。（这一行没有可分析的数据，未导入）");
  assert.equal(items[1].note, "第 5 行只有 1 列（表头有 3 列），缺少的单元格当作空的。");
  assert.deepEqual(problemRowCheck(scope).mismatches, []);

  const oneColumn = await importCsvFile("a;b\n1;2\n3\n5;6\n");
  const [warning] = JSON.parse(oneColumn.evaluate('JSON.stringify(listProblemRows({ kind: "parseWarnings" }).items)'));
  assert.equal(warning.index, null);
  assert.match(warning.note, /（没有行号）$/);

  const clean = await importStage3Fixture("订单表.csv");
  assert.equal(clean.evaluate('listProblemRows({ kind: "parseWarnings" })'), null);
  assert.equal(clean.evaluate('listProblemCategories().some((category) => category.kind === "parseWarnings")'), false);
});

// The categories, as the select of the bar in 数据表 offers them.
const problemCategories = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));
const categoryNames = (scope) => problemCategories(scope).map((item) => [item.kind, item.field, item.key].filter(Boolean).join(" "));
const problemCount = (scope, category) => scope.evaluate(`listProblemRows(${JSON.stringify(category)})?.count ?? null`);
const jumpOptions = (scope) => [...scope.elements.get("dataJumpCategory").innerHTML.matchAll(/<option value="(\d*)"( selected)?>([^<]*)<\/option>/g)].map((match) => [match[1], Boolean(match[2]), match[3]]);

test("every category is in the bar's select and opens its own places", async () => {
  for (const scope of [await importStage3Fixture("订单表.csv"), await importStage3Fixture("花名册.xlsx"), await importCsvFile("a,b\n1,2\n3\n4,5\n", "warnings.csv")]) {
    const categories = problemCategories(scope);
    assert.ok(categories.length > 0);
    categories.forEach((category, index) => {
      const name = JSON.stringify(category);
      assert.equal(scope.evaluate(`openDataJump({ category: state.problemCategories[${index}] })`), true, name);
      const jump = jumpState(scope);
      assert.deepEqual([jump.category.kind, jump.category.field, jump.category.key], [category.kind, category.field, category.key], name);
      const listed = JSON.parse(scope.evaluate(`JSON.stringify(listProblemRows(state.problemCategories[${index}]).items.map((item) => item.index))`));
      assert.deepEqual([...new Set(jump.items.map((item) => item.index))].sort((a, b) => a - b), [...new Set(listed)].sort((a, b) => a - b), name);
      assert.deepEqual(jumpOptions(scope).map(([value, selected]) => [value, selected]), categories.map((item, at) => [String(at), at === index]), name);
      assert.equal(scope.elements.get("dataJumpCategory").value, String(index));
    });
  }
});

test("a category lists every row with its file row, not only the first ones", async () => {
  const csv = `编号,备注\r\n${Array.from({ length: 120 }, (_, index) => `R${index + 1},${index % 2 ? "" : `说明${index}`}`).join("\r\n")}\r\n`;
  const scope = await importCsvFile(csv, "notes.csv");
  const items = JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "missing", field: "备注" }).items)'));
  assert.deepEqual(items.map((item) => item.line), Array.from({ length: 60 }, (_, index) => 3 + index * 2));
  assert.ok(items.every((item) => item.note === "空值"));
});

test("the bar's select switches categories and labels each count", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('openDataJump({ category: { kind: "missing", field: "备注" } })');
  const options = jumpOptions(orders);
  assert.deepEqual(options.slice(0, 7), [
    ["0", true, "空值 · 备注（26 行）"],
    ["1", false, "认不出的数字或日期 · 下单日期（1 个值）"],
    ["2", false, "认不出的数字或日期 · 数量（1 个值）"],
    ["3", false, "认不出的数字或日期 · 金额（1 个值）"],
    ["4", false, "偏大或偏小的值 · 数量（1 行）"],
    ["5", false, "偏大或偏小的值 · 金额（1 行）"],
    ["6", false, "编号重复 · 订单号（1 个重复值）"]
  ]);
  assert.equal(options[9][2], "像是空值的写法 · 金额 · 「N/A」（1 行）");
  orders.evaluate('selectDataJumpCategory("6")');
  assert.deepEqual([jumpState(orders).category, jumpState(orders).items.length], [{ kind: "idDuplicate", field: "订单号" }, 2]);
  const roster = await importStage3Fixture("花名册.xlsx");
  roster.evaluate('openDataJump({ category: { kind: "duplicateRows" } })');
  assert.ok(jumpOptions(roster).some((option) => option[1] && option[2] === "整行重复（1 行）"));
  const warnings = await importCsvFile("a,b\n1,2\n3\n4,5\n", "warnings.csv");
  warnings.evaluate('openDataJump({ category: { kind: "parseWarnings" } })');
  assert.ok(jumpOptions(warnings).some((option) => option[1] && option[2] === "读取时有疑问（1 处）"));
});

test("the categories follow a cell changed, an undo and a type changed at once", async () => {
  // Without a number column too: the categories do not wait for one.
  for (const [first, types] of [[(index) => String(index), ["numeric", "category"]], [(index) => PREVIEW_CITIES[index % 3], ["category", "category"]]]) {
    const csv = `第一列,备注\r\n${Array.from({ length: 120 }, (_, index) => `${first(index)},${index % 2 ? "" : index % 4 ? "N/A" : `说明${index}`}`).join("\r\n")}\r\n`;
    const scope = await importCsvFile(csv, "refind.csv");
    assert.equal(scope.evaluate('getFieldProfile("第一列").typeKey') === "numeric", types[0] === "numeric");
    const blanks = () => problemCategories(scope).filter((item) => item.kind === "missing" && item.field === "备注").map((item) => item.count);
    const writings = () => categoryNames(scope).filter((name) => name.startsWith("placeholder"));
    assert.deepEqual([blanks(), writings()], [[60], ["placeholder 备注 N/A"]]);
    scope.evaluate('__clearWriting("备注", "N/A")');
    assert.deepEqual([blanks(), writings()], [[90], []]);
    assert.equal(problemCount(scope, { kind: "placeholder", field: "备注", key: "N/A" }), null);
    scope.evaluate("undoTableStep()");
    assert.deepEqual([blanks(), writings()], [[60], ["placeholder 备注 N/A"]]);
    // A column not checked keeps its blanks; its writings are not asked about.
    scope.evaluate('changeFieldType("备注", "ignore")');
    assert.deepEqual([blanks(), writings()], [[60], []]);
  }
  const orders = await importStage3Fixture("订单表.csv");
  assert.ok(categoryNames(orders).includes("conversion 金额"));
  orders.evaluate('__clearWriting("金额", "N/A")');
  assert.ok(!categoryNames(orders).includes("conversion 金额"));
  assert.ok(categoryNames(orders).includes("outlier 金额"));
  orders.evaluate('changeFieldType("金额", "category")');
  assert.ok(!categoryNames(orders).includes("outlier 金额"));
  assert.equal(problemCount(orders, { kind: "outlier", field: "金额" }), null);
});

test("v4.4.0: a cell changed so that a column has a new kind of problem puts it in the open bar's select at once", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('openDataJump({ category: { kind: "missing", field: "备注" } })');
  const has = () => jumpOptions(orders).map((option) => option[2]).filter((text) => text.startsWith("空值 · 金额"));
  assert.deepEqual(has(), []);
  orders.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "金额", value: "" }] })');
  assert.deepEqual(has(), ["空值 · 金额（1 行）"]);
  orders.evaluate("undoTableStep()");
  assert.deepEqual(has(), []);
});

test("a new import has its own categories, and none while it is read", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('openDataJump({ category: { kind: "missing", field: "备注" } })');
  put(orders.context, "__cityRows", [{ 城市: "上海" }, { 城市: "" }]);
  orders.evaluate('commitTabularData(["城市"], __cityRows, "cities.csv", beginImport())');
  assert.equal(jumpState(orders), null);
  assert.deepEqual(categoryNames(orders), ["missing 城市"]);
  orders.evaluate("beginImport()");
  assert.equal(orders.evaluate("state.problemCategories.length"), 0);
});

test("the bar's select and the report escape field names", async () => {
  const field = '<b>备&注"</b>';
  const scope = await importCsvFile(`编号,"${field.replace(/"/g, '""')}",其他\r\nR1,<i>x</i>,a\r\nR2,,<i>y</i>&'q'\r\nR3,'&',c\r\n`, "escape.csv");
  scope.evaluate(`openDataJump({ category: { kind: "missing", field: ${JSON.stringify(field)} } })`);
  assert.equal(jumpOptions(scope)[0][2], "空值 · &lt;b&gt;备&amp;注&quot;&lt;/b&gt;（1 行）");
  const html = scope.elements.get("dataJumpCategory").innerHTML + scope.elements.get("dataTable").innerHTML + reportPart(scope, "blanks").html;
  assert.doesNotMatch(html, /<b>|<i>/);
  assert.ok(scope.elements.get("dataTable").innerHTML.includes("&lt;i&gt;y&lt;/i&gt;&amp;&#039;q&#039;"));
  // A category with nothing to show (编号 has no duplicates) leaves the open bar as it is.
  assert.equal(scope.evaluate('openDataJump({ category: { kind: "idDuplicate", field: "编号" } })'), false);
  assert.equal(jumpState(scope).category.kind, "missing");
});

const partLines = (scope, key) => reportPart(scope, key)?.lines ?? [];

test("v2.8.0 status: the sentences follow the header note, on the warning branch too, one row or many", async () => {
  const region = await importStage3Fixture("分区小计表.csv");
  assert.equal(region.elements.get("statusPanel").textContent, "分区小计表.csv 已成功载入，分析结果已生成。发现 5 行疑似合计 / 小计（第 5、8、10、14、15 行），可以在“数据体检”里处理。");
  const errors = await importStage3Fixture("公式错误.xlsx");
  assert.equal(errors.elements.get("statusPanel").textContent, "公式错误.xlsx · 公式错误 已成功载入，分析结果已生成。发现 7 个公式错误单元格，已当作空的，详情见“数据体检”。");
  const warned = await importCsvFile("名,额\r\nA,10\r\nB\r\nC,20\r\n合计,30\r\n");
  assert.equal(warned.elements.get("statusPanel").textContent, "CSV 已载入，但读取时有 1 处疑问，涉及 1 行。请在“数据表”里核对这几行和列数。第 5 行「合计」疑似合计行，可以在“数据体检”里处理。");
  const many = await importCsvFile(subtotalsCsv(7));
  assert.match(many.elements.get("statusPanel").textContent, /发现 7 行疑似合计 \/ 小计（第 3、5、7、9、11 行等），可以在“数据体检”里处理/);
  const five = await importCsvFile(subtotalsCsv(5));
  assert.match(five.elements.get("statusPanel").textContent, /发现 5 行疑似合计 \/ 小计（第 3、5、7、9、11 行），可以在“数据体检”里处理/);
  const { context, evaluate, elements } = createScriptContext();
  put(context, "__rows", [{ 名: "A", 额: "10" }, { 名: "合计", 额: "10" }]);
  evaluate('commitTabularData(["名", "额"], __rows, "x.csv", beginImport())');
  assert.match(elements.get("statusPanel").textContent, /有一行「合计」疑似合计行/);
  put(context, "__manyRows", [{ 名: "A", 额: "10" }, { 名: "A小计", 额: "10" }, { 名: "B", 额: "20" }, { 名: "B小计", 额: "20" }]);
  evaluate('commitTabularData(["名", "额"], __manyRows, "x.csv", beginImport())');
  assert.match(elements.get("statusPanel").textContent, /发现 2 行疑似合计 \/ 小计，可以在“数据体检”里处理/);
  const clean = await importCsvFile("名,额\r\nA,10\r\nB,20\r\n");
  assert.doesNotMatch(clean.elements.get("statusPanel").textContent, /疑似合计|公式错误/);
});

test("v2.8.0 totals: the store report has one line, and its row opens at the label cell", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  assert.deepEqual(partLines(store, "totals"), ["第 33 行「合计」：销售额、成本等于第 5–32 行之和（28 行）。"]);
  assert.deepEqual(problemCategories(store).filter((item) => item.kind === "suspectedTotal"), [{ kind: "suspectedTotal", count: 1, unit: "row" }]);
  assert.deepEqual(JSON.parse(store.evaluate('JSON.stringify(listProblemRows({ kind: "suspectedTotal" }).items.map((item) => [item.index, item.line, item.note]))')), [[28, 33, "销售额、成本等于第 5–32 行之和（28 行）"]]);
  store.evaluate('openDataJump({ category: { kind: "suspectedTotal" } })');
  assert.equal(store.elements.get("dataJumpNote").textContent, "销售额、成本等于第 5–32 行之和（28 行）");
  assert.equal(reportPart(store, "formulaErrors"), null);
});

test("v2.8.0 totals: five subtotals; the note names only the columns that matched", async () => {
  const region = await importStage3Fixture("分区小计表.csv");
  const items = partLines(region, "totals");
  assert.equal(items.length, 5);
  assert.equal(items[0], "第 5 行「上海 小计」：销售额、成本、占比等于第 2–4 行之和（3 行）。");
  assert.match(items[4], /^第 15 行「/);
  assert.doesNotMatch(items[4], /占比/);
  assert.deepEqual(problemCategories(region).find((item) => item.kind === "suspectedTotal"), { kind: "suspectedTotal", count: 5, unit: "row" });
  assert.equal(region.evaluate('formatProblemCategoryLabel({ kind: "suspectedTotal", count: 5 })'), "疑似合计 / 小计行（5 行）");
  const csv = region.evaluate('buildProblemRowsCsvContent(listProblemRows({ kind: "suspectedTotal" }), state.fields)');
  assert.match(csv, /^文件行号,说明,门店,城市,销售额,成本,占比\r\n5,销售额、成本、占比等于第 2–4 行之和（3 行）,上海 小计,上海,369\.4,255\.9,46%/);
  assert.equal(region.evaluate('buildProblemRowsFileName({ kind: "suspectedTotal" }, new Date(2026, 10, 2))'), "分区小计表_问题行_疑似合计_20261102.csv");
  assert.deepEqual(problemRowCheck(region).mismatches, []);
});

test("v2.8.0 totals: the report lists at most 20 lines, the bar goes through them all", async () => {
  const exact = await importCsvFile(subtotalsCsv(20));
  assert.equal(partLines(exact, "totals").length, 20);
  assert.doesNotMatch(reportPart(exact, "totals").text, /只列出/);

  const over = await importCsvFile(subtotalsCsv(21));
  const items = partLines(over, "totals");
  assert.equal(items.length, 20);
  assert.match(items[19], /^第 41 行「A19小计」/);
  assert.match(reportPart(over, "totals").text, /共 21 行，只列出前 20 行。/);
  over.evaluate('openDataJump({ category: { kind: "suspectedTotal" } })');
  assert.equal(jumpState(over).items.length, 21);
  assert.equal(over.evaluate("SUSPECTED_TOTAL_LIST_LIMIT"), 20);

  const large = await importCsvFile(subtotalsCsv(5000));
  assert.equal(partLines(large, "totals").length, 20);
  assert.match(reportPart(large, "totals").text, /共 5,000 行，只列出前 20 行。/);
});

test("v2.8.0 formula errors: one category per field and every note", async () => {
  const scope = await importStage3Fixture("公式错误.xlsx");
  const items = partLines(scope, "formulaErrors");
  assert.equal(items.length, 4);
  assert.match(items.join(), /「利润率」：3 个（#DIV\/0! 2 个、#REF! 1 个），第 3、5、9 行。/);
  const categories = problemCategories(scope).filter((item) => item.kind === "formulaError");
  assert.deepEqual(categories.map((item) => [item.field, item.count]), knownIssues["公式错误.xlsx"].formulaErrors.map((item) => [item.field, item.count]));
  assert.equal(scope.evaluate('formatProblemCategoryLabel({ kind: "formulaError", field: "备注", count: 2 })'), "公式错误 · 备注（2 个值）");

  const notes = JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "missing", field: "备注" }).items.map((item) => [item.line, item.note]))'));
  assert.deepEqual(notes, [[5, "公式错误 #NULL!"], [6, "公式错误 #SPILL!"], [8, "空值"]]);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "formulaError", field: "利润率" }).items.map((item) => [item.line, item.note]))')), [[3, "公式错误 #DIV/0!"], [5, "公式错误 #REF!"], [9, "公式错误 #DIV/0!"]]);
  assert.deepEqual(problemRowCheck(scope).mismatches, []);
  scope.evaluate('openDataJump({ category: { kind: "formulaError", field: "备注" } })');
  assert.deepEqual(jumpState(scope).items.map((item) => [item.index, item.field]), [[3, "备注"], [4, "备注"]]);
  assert.equal(scope.evaluate('buildProblemRowsFileName({ kind: "formulaError", field: "利润率" }, new Date(2026, 10, 2))'), "公式错误_问题行_公式错误_利润率_20261102.csv");

  const before = scope.evaluate("JSON.stringify(state.formulaErrors)");
  scope.evaluate('changeFieldType("利润率", "ignore")');
  assert.equal(scope.evaluate("JSON.stringify(state.formulaErrors)"), before);
  assert.match(partLines(scope, "formulaErrors").join(), /「利润率」（这一列不检查）：3 个（#DIV\/0! 2 个、#REF! 1 个），第 3、5、9 行。/);
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.doesNotMatch(partLines(scope, "formulaErrors").join(), /这一列不检查/);
});

test("v2.8.0 page: the sentences for row ranges, many columns and missing row numbers", () => {
  const { evaluate } = createScriptContext();
  const line = (item) => evaluate(`formatSuspectedTotal(${JSON.stringify(item)})`);
  const match = { scope: "segment", fields: ["额"], firstLine: 2, lastLine: 13, rowCount: 12, contiguous: true };
  assert.equal(line({ line: 14, label: "合计", matches: [match] }), "第 14 行「合计」：额等于第 2–13 行之和（12 行）。");
  assert.equal(line({ line: 14, label: "合计", matches: [{ ...match, rowCount: 9, contiguous: false }] }), "第 14 行「合计」：额等于第 2–13 行中的明细之和（9 行）。");
  assert.equal(line({ line: 3, label: "小计", matches: [{ ...match, firstLine: 2, lastLine: 2, rowCount: 1 }] }), "第 3 行「小计」：额等于第 2 行（只有 1 行）。");
  assert.equal(line({ line: null, label: "合计", matches: [{ ...match, firstLine: null, lastLine: null, rowCount: 3 }] }), "有一行「合计」：额等于上方 3 行明细之和。");
  assert.equal(line({ line: null, label: "合计", matches: [{ ...match, scope: "all", firstLine: null, lastLine: null, rowCount: 3 }] }), "有一行「合计」：额等于全表 3 行明细之和。");
  assert.equal(line({ line: 14, label: "合计", matches: [{ ...match, rowCount: 1000, firstLine: 2, lastLine: 1001 }] }), "第 14 行「合计」：额等于第 2–1001 行之和（1,000 行）。");
  assert.equal(line({ line: 14, label: "合计", matches: [{ ...match, fields: ["a", "b", "c", "d", "e"] }, { ...match, scope: "all", fields: ["a", "b", "c", "d", "e", "f"] }] }), "第 14 行「合计」：a、b、c、d、e 等于第 2–13 行之和（12 行）；a、b、c、d、e 等 6 列等于第 2–13 行之和（12 行）。");

  const error = (item) => evaluate(`formatFormulaError(${JSON.stringify(item)})`);
  const base = { field: "额", count: 2, byError: { "#N/A": 2 }, lines: [3, 4] };
  assert.equal(error(base), "「额」：2 个（#N/A 2 个），第 3、4 行。");
  assert.equal(error({ ...base, lines: [null, null] }), "「额」：2 个（#N/A 2 个），行号：—。");
  assert.equal(error({ ...base, count: 12, byError: { "#N/A": 12 } }), "「额」：12 个（#N/A 12 个），第 3、4 行等。");
  assert.equal(evaluate('formatFormulaErrorStatus([{ count: 1000 }, { count: 500 }])'), "发现 1,500 个公式错误单元格，已当作空的，详情见“数据体检”。");
  assert.equal(evaluate("formatFormulaErrorStatus([])"), "");
  assert.equal(evaluate("formatSuspectedTotalStatus([])"), "");
});

test("v2.8.0 problem rows: nine kinds in order, and a cleared cell is a blank", () => {
  const { context, evaluate } = createScriptContext();
  const amounts = [10, 11, 12, 10, 11, 12, 10, 11, 12, 1000];
  const rows = amounts.map((amount, index) => ({ 订单ID: `P${index}`, 名: `A${index}`, 额: String(amount), 备注: "好" }));
  rows.push({ ...rows[0] });
  rows.push({ 订单ID: "P20", 名: "B", 额: "abc", 备注: "N/A" });
  rows.push({ 订单ID: "P21", 名: "C", 额: "12", 备注: "" });
  rows.push({ 订单ID: "P22", 名: "D", 额: "13", 备注: "" });
  const sum = rows.reduce((total, row) => total + (Number(row.额) || 0), 0);
  rows.push({ 订单ID: "P23", 名: "合计", 额: String(sum), 备注: "好" });
  put(context, "__rows", rows);
  put(context, "__errors", rows.map((row) => (row.订单ID === "P22" ? { 备注: "#REF!" } : null)));
  put(context, "__warnings", [{ row: 2, code: "TooFewFields", message: "少一列" }]);
  evaluate('commitTabularData(["订单ID", "名", "额", "备注"], __rows, "x.xlsx", beginImport(), __warnings, "", null, null, null, __errors)');
  const kinds = JSON.parse(evaluate("JSON.stringify(state.problemCategories.map((item) => item.kind))"));
  assert.deepEqual(kinds.filter((kind, index) => kind !== kinds[index - 1]), ["missing", "formulaError", "conversion", "outlier", "duplicateRows", "suspectedTotal", "idDuplicate", "placeholder", "parseWarnings"]);
  evaluate('__clearWriting("备注", "N/A")');
  assert.deepEqual(JSON.parse(evaluate('JSON.stringify(listProblemRows({ kind: "missing", field: "备注" }).items.map((item) => item.note))')), ["空值", "空值", "公式错误 #REF!"]);
});

test("v2.8.0 page: labels and field names are escaped", async () => {
  const scope = await importWorkbookFile(buildErrorWorkbook([["名", "<i>额"], ["A", 1], ["B", { e: 7 }], ["<b>合计", 1]]));
  assert.match(reportPart(scope, "totals").html, /「&lt;b&gt;合计」：&lt;i&gt;额等于/);
  assert.doesNotMatch(reportPart(scope, "totals").html, /<b>|<i>/);
  assert.match(reportPart(scope, "formulaErrors").html, /「&lt;i&gt;额」：1 个/);
  assert.doesNotMatch(reportPart(scope, "formulaErrors").html, /<i>/);
});

test("v2.8.0 formula errors show without numeric fields, the totals go when the last numeric field does", async () => {
  const text = await importWorkbookFile(buildErrorWorkbook([["名", "说明"], ["A", "好"], ["B", { e: 42 }], ["C", "好"]]));
  assert.equal(text.evaluate("state.qualityNumericStats.length"), 0);
  assert.match(partLines(text, "formulaErrors").join(), /「说明」：1 个（#N\/A 1 个），第 3 行。/);

  const totals = await importCsvFile(totalsCsv([["名", "额"], ["A", 10], ["B", 20], ["合计", 30]]));
  assert.equal(partLines(totals, "totals").length, 1);
  assert.ok(categoryNames(totals).includes("suspectedTotal"));
  totals.evaluate('changeFieldType("额", "category")');
  assert.equal(totals.evaluate("state.qualityNumericStats.length"), 0);
  assert.equal(reportPart(totals, "totals"), null);
  assert.ok(!categoryNames(totals).includes("suspectedTotal"));
  assert.equal(totals.evaluate('listProblemRows({ kind: "suspectedTotal" })'), null);
  totals.evaluate("restoreAutomaticFieldTypes()");
  assert.equal(partLines(totals, "totals").length, 1);
});

test("v2.8.0 the totals follow the types and the cells changed, the status bar stays", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  const status = store.elements.get("statusPanel").textContent;
  store.evaluate('changeFieldType("销售额", "category")');
  assert.deepEqual(partLines(store, "totals"), ["第 33 行「合计」：成本等于第 5–32 行之和（28 行）。"]);
  assert.equal(store.elements.get("statusPanel").textContent, status);

  const placeholder = await importCsvFile(totalsCsv([["名", "额"], ["A", 10], ["B", "N/A"], ["C", "N/A"], ["D", 20], ["合计", 30]]));
  assert.equal(reportPart(placeholder, "totals") === null, true);
  placeholder.evaluate('__clearWriting("额", "N/A")');
  assert.equal(reportPart(placeholder, "totals") === null, false);
  placeholder.evaluate('undoTableStep()');
  assert.equal(reportPart(placeholder, "totals") === null, true);
});

test("v2.8.0 state: a later commit and resetAnalysisState() empty the formula errors and the totals", async () => {
  const scope = await importStage3Fixture("公式错误.xlsx");
  assert.ok(scope.evaluate("state.formulaErrors.length") > 0);
  put(scope.context, "__cityRows", [{ 城市: "上海" }]);
  // The same import id, so resetAnalysisState() in beginImport() cannot hide a commit that keeps them.
  scope.evaluate('commitTabularData(["城市"], __cityRows, "later.csv", state.activeImportId)');
  assert.deepEqual([scope.evaluate("state.formulaErrors.length"), categoryNames(scope)], [0, []]);
  for (const [file, key] of [["公式错误.xlsx", "formulaErrors"], ["门店报表.xlsx", "suspectedTotals"]]) {
    const again = await importStage3Fixture(file);
    assert.ok(again.evaluate(`state.${key}.length`) > 0, file);
    again.evaluate("resetAnalysisState()");
    assert.deepEqual([again.evaluate(`state.${key}.length`), categoryNames(again)], [0, []], file);
  }
});

test("the import status keeps has-note when it carries a note: header rows, totals, formula errors", async () => {
  const statusClass = (scope) => scope.elements.get("statusPanel").className;
  const store = await importStage3Fixture("门店报表.xlsx");
  assert.equal(statusClass(store), "status-panel success has-note");
  for (const fileName of ["成绩表.csv", "成绩表-标题无逗号.csv"]) {
    const grades = await importStage3Fixture(fileName);
    assert.match(grades.elements.get("statusPanel").textContent, /已跳过上方 1 行/);
    assert.equal(statusClass(grades), "status-panel success has-note");
  }
  assert.equal(statusClass(await importStage3Fixture("分区小计表.csv")), "status-panel success has-note");
  assert.equal(statusClass(await importStage3Fixture("公式错误.xlsx")), "status-panel success has-note");
  const warned = await importCsvFile("名,额\r\nA,10\r\nB\r\nC,20\r\n合计,30\r\n");
  assert.equal(statusClass(warned), "status-panel warning has-note");

  const sample = await importCsvFile(readExampleCsv("sample-data.csv"), "sample-data.csv");
  assert.equal(sample.elements.get("statusPanel").textContent, "sample-data.csv 已成功载入，分析结果已生成。");
  assert.equal(statusClass(sample), "status-panel success");
  const warnedOnly = await importCsvFile("名,额\r\nA,10\r\nB\r\nC,20\r\n");
  assert.equal(statusClass(warnedOnly), "status-panel warning");

  // Any later message replaces the import's: a plain import and a report message drop the class.
  put(store.context, "__plainRows", [{ 城市: "上海" }]);
  store.evaluate('commitTabularData(["城市"], __plainRows, "later.csv", state.activeImportId)');
  assert.equal(statusClass(store), "status-panel success");
  const again = await importStage3Fixture("门店报表.xlsx");
  again.evaluate('setStatus("HTML 报告已生成：x.html", "success")');
  assert.equal(statusClass(again), "status-panel success");
});

test("only a successful status without a note is hidden once results show", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  assert.match(css, /body\.has-results #statusPanel\.success:not\(\.has-note\)\s*\{\s*display:\s*none;\s*\}/);
  assert.doesNotMatch(css, /body\.has-results #statusPanel\.success\s*\{/);
});

const problemNotes = (scope, kind, field) => JSON.parse(scope.evaluate(`JSON.stringify(listProblemRows({ kind: ${JSON.stringify(kind)}, field: ${JSON.stringify(field)} }).items.map((item) => [item.line, item.note]))`));
const problemLinesOf = (scope, kind, field) => problemNotes(scope, kind, field).map(([line]) => line);

test("v2.9.0 problem rows: the rows of the date styles", async () => {
  const roster = await importStage3Fixture("花名册.xlsx");
  assert.deepEqual(problemNotes(roster, "dateStyle", "入职日期"), [
    [6, "文本 年/月/日（主写法是 Excel 日期单元格）"],
    [10, "文本 中文年月日（主写法是 Excel 日期单元格）"],
    [15, "文本 年.月.日（主写法是 Excel 日期单元格）"],
    [19, "文本 年/月/日（主写法是 Excel 日期单元格）"],
    [22, "文本 中文年月日（主写法是 Excel 日期单元格）"],
    [28, "文本 年.月.日（主写法是 Excel 日期单元格）"]
  ]);
  const writing = await importStage3Fixture("写法不一致.csv");
  assert.deepEqual(problemLinesOf(writing, "dateStyle", "下单日期"), knownIssues["写法不一致.csv"].dateStyles[0].otherLines);
});

test("v2.9.0 problem rows: look-alike rows go group by group, then the others", async () => {
  const writing = await importStage3Fixture("写法不一致.csv");
  assert.deepEqual(problemLinesOf(writing, "lookAlike", "商品编号"), [2, 3, 5]);
  // Only the counted cells; the main writing's rows (区域 line 2 「华东」, 18 「HD」,
  // 22 「上海 浦东」; 客户 line 2 「ABC公司」) are not listed, unless the cell has edge spaces.
  assert.deepEqual(problemLinesOf(writing, "lookAlike", "区域"), [5, 6, 7, 20, 21, 24, 25]);
  assert.deepEqual(problemLinesOf(writing, "lookAlike", "客户"), [8, 9]);
  assert.ok(![2, 18, 22].some((line) => problemLinesOf(writing, "lookAlike", "区域").includes(line)));
  assert.ok(!problemLinesOf(writing, "lookAlike", "客户").includes(2));
  assert.deepEqual(problemNotes(writing, "lookAlike", "区域"), [
    // Lines 5 and 6 are the main writing 「华东」 once trimmed: only the edge spaces, still in group 1's place.
    [5, "首尾空格：「华东␣」"],
    [6, "首尾空格：「[全角空格]华东」"],
    [7, "第 1 组（不可见字符，主写法是「华东」）：「华东[零宽字符]」"],
    [20, "第 2 组（全角半角或兼容写法、大小写，主写法是「HD」）：「\uFF28\uFF24」"],
    [21, "第 2 组（全角半角或兼容写法、大小写，主写法是「HD」）：「hd」"],
    [24, "第 3 组（中间空格多少，主写法是「上海 浦东」）：「上海␣␣浦东」"],
    [25, "第 3 组（中间空格多少，主写法是「上海 浦东」）：「上海浦东」"]
  ]);
  // A tied group names no main writing.
  assert.deepEqual(problemNotes(writing, "lookAlike", "商品编号"), [[2, "第 1 组（大小写）：「SKU-001」"], [3, "第 1 组（大小写）：「sku-001」"], [5, "首尾空格：「SKU-002␣」"]]);
  // Cells of nothing but invisible characters, alone or with edge whitespace.
  const invisible = await importCsvFile("备注,序\r\n甲,1\r\nAB,2\r\n\u200B,3\r\nab,4\r\n\u00AD ,5\r\n乙 ,6\r\n丙,7\r\n", "z.csv");
  assert.deepEqual(problemNotes(invisible, "lookAlike", "备注"), [
    [3, "第 1 组（大小写）：「AB」"],
    [5, "第 1 组（大小写）：「ab」"],
    [4, "只有不可见字符：「[零宽字符]」"],
    [6, "只有不可见字符，首尾空格：「[软连字符]␣」"],
    [7, "首尾空格：「乙␣」"]
  ]);
  assert.equal(invisible.evaluate("state.lookAlikes[0].rowCount"), 5);
  // A field with only such cells has a category of its own.
  const alone = await importCsvFile("备注,序\r\n\u200B,1\r\n甲,2\r\n", "a.csv");
  assert.deepEqual(problemNotes(alone, "lookAlike", "备注"), [[2, "只有不可见字符：「[零宽字符]」"]]);
  assert.deepEqual(JSON.parse(alone.evaluate('JSON.stringify(state.problemCategories.filter((item) => item.kind === "lookAlike"))')), [{ kind: "lookAlike", field: "备注", count: 1, unit: "row" }]);
});

// A look-alike group's main writing is its most frequent trimmed writing and is not
// counted; a tie leaves the group without one and every writing counts. Edge spaces and cells of
// nothing but invisible characters count, the main writing's cells with edge spaces too.
const MAIN_WRITING_CSV = "部门,序\r\nSales,1\r\nsales,2\r\nSales,3\r\nHR,4\r\nhr,5\r\nSales ,6\r\nSales,7\r\n\u200B,8\r\n财务,9\r\n";

test("v3.4.0 look-alike: the main writing is not counted, a tie counts the whole group, and the list is the count", async () => {
  const scope = await importCsvFile(MAIN_WRITING_CSV, "main.csv");
  const [item] = lookAlikesOf(scope);
  assert.deepEqual([item.field, item.edgeSpaceCount, item.invisibleOnlyCount, item.groupCount, item.rowCount], ["部门", 1, 1, 2, 5]);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.lookAlikes[0].groups.map(lookAlikeMainText))")), ["Sales", null]);
  // The groups keep every writing's count (group rowCount 5 and 2); only the field's rowCount is new.
  assert.deepEqual(item.groups.map((group) => group.rowCount), [5, 2]);
  assert.equal(scope.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), "「部门」共 5 行：首尾空格 1 格（如「Sales␣」）；只有不可见字符 1 格；2 组写法不一样：「Sales」4 个（主写法） / 「sales」1 个（大小写）；「HR」1 个 / 「hr」1 个（大小写）。");
  assert.deepEqual(problemNotes(scope, "lookAlike", "部门"), [
    [3, "第 1 组（大小写，主写法是「Sales」）：「sales」"],
    [7, "首尾空格：「Sales␣」"],
    [5, "第 2 组（大小写）：「HR」"],
    [6, "第 2 组（大小写）：「hr」"],
    [9, "只有不可见字符：「[零宽字符]」"]
  ]);
  // The rows of the main writing (lines 2, 4, 8) are not listed; the list is the count.
  assert.equal(scope.evaluate('listProblemRows({ kind: "lookAlike", field: "部门" }).count'), 5);
  assert.equal(scope.evaluate('formatProblemCategoryLabel(state.problemCategories.find((item) => item.kind === "lookAlike"))'), "写法不一样 · 部门（5 行）");
  const en = await importCsvInLanguage(MAIN_WRITING_CSV, "main.csv", "en");
  assert.equal(en.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), "“部门”, 5 rows: leading or trailing spaces in 1 cell (e.g. “Sales␣”); only invisible characters in 1 cell; 2 values are written differently: “Sales” 4 (most common) / “sales” 1 (upper and lower case); “HR” 1 / “hr” 1 (upper and lower case).");
  assert.deepEqual(problemNotes(en, "lookAlike", "部门"), [
    [3, "group 1 (upper and lower case, most often written “Sales”): “sales”"],
    [7, "leading or trailing spaces: “Sales␣”"],
    [5, "group 2 (upper and lower case): “HR”"],
    [6, "group 2 (upper and lower case): “hr”"],
    [9, "only invisible characters: “[zero-width character]”"]
  ]);
});

test("v3.4.0 look-alike: the main writing is the most frequent trimmed text, clean or not", async () => {
  // Three full-width writings and one half-width: the full-width one is the main writing, so one cell counts.
  const scope = await importCsvFile("客户,序\r\n\uFF21\uFF22\uFF23公司,1\r\nABC公司,2\r\n\uFF21\uFF22\uFF23公司,3\r\n\uFF21\uFF22\uFF23公司,4\r\n甲公司,5\r\n", "full.csv");
  const [item] = lookAlikesOf(scope);
  assert.equal(item.rowCount, 1);
  assert.equal(scope.evaluate("lookAlikeMainText(state.lookAlikes[0].groups[0])"), "\uFF21\uFF22\uFF23公司");
  assert.deepEqual(problemNotes(scope, "lookAlike", "客户"), [[3, "第 1 组（全角半角或兼容写法，主写法是「\uFF21\uFF22\uFF23公司」）：「ABC公司」"]]);
  assert.equal(scope.evaluate("formatLookAlikeLine(state.lookAlikes[0])"), "「客户」共 1 行：1 组写法不一样：「\uFF21\uFF22\uFF23公司」3 个（主写法） / 「ABC公司」1 个（全角半角或兼容写法）。");
});

test("v2.9.0 problem rows: order of the categories, labels, places and file names", async () => {
  const writing = await importStage3Fixture("写法不一致.csv");
  const kinds = JSON.parse(writing.evaluate("JSON.stringify(state.problemCategories.map((item) => item.kind))"));
  assert.deepEqual(kinds.filter((kind, index) => kind !== kinds[index - 1]), ["missing", "conversion", "dateStyle", "idDuplicate", "lookAlike", "placeholder"]);
  assert.deepEqual(categoryNames(writing).filter((name) => /^(dateStyle|lookAlike)/.test(name)), ["dateStyle 下单日期", "lookAlike 商品编号", "lookAlike 区域", "lookAlike 客户"]);
  for (const [kind, field, places] of [["lookAlike", "区域", 7], ["dateStyle", "下单日期", 6]]) {
    writing.evaluate(`openDataJump({ category: { kind: "${kind}", field: "${field}" } })`);
    assert.deepEqual([jumpState(writing).items.length, new Set(jumpState(writing).items.map((item) => item.field))], [places, new Set([field])], kind);
  }
  assert.equal(writing.evaluate('formatProblemCategoryLabel(state.problemCategories.find((item) => item.kind === "dateStyle"))'), "日期写法 · 下单日期（6 个值）");
  assert.equal(writing.evaluate('formatProblemCategoryLabel(state.problemCategories.find((item) => item.kind === "lookAlike" && item.field === "区域"))'), "写法不一样 · 区域（7 行）");
  assert.equal(writing.evaluate('buildProblemRowsFileName({ kind: "dateStyle", field: "下单日期" }, new Date(2026, 10, 5))'), "写法不一致_问题行_日期写法_下单日期_20261105.csv");
  assert.equal(writing.evaluate('buildProblemRowsFileName({ kind: "lookAlike", field: "区域" }, new Date(2026, 10, 5))'), "写法不一致_问题行_写法不一样_区域_20261105.csv");
  // Exported cells keep the original value, whitespace included.
  const content = writing.evaluate('buildProblemRowsCsvContent(listProblemRows({ kind: "lookAlike", field: "区域" }), state.fields)');
  assert.ok(content.includes(',"华东 ",'));
  assert.ok(content.includes(",\u3000华东,"));
  assert.ok(content.includes(",华东\u200B,"));
});

test("v2.9.0 the date styles follow the type of the column, and constant columns have no category", async () => {
  const roster = await importStage3Fixture("花名册.xlsx");
  assert.ok(categoryNames(roster).includes("dateStyle 入职日期"));
  setFieldType(roster, "入职日期", "category");
  assert.ok(!categoryNames(roster).includes("dateStyle 入职日期"));
  assert.equal(reportPart(roster, "dateStyles"), null);
  const errors = await importStage3Fixture("公式错误.xlsx");
  assert.equal(errors.evaluate('state.problemCategories.some((item) => item.kind === "constantField")'), false);
  assert.match(reportPart(errors, "constants").text, /另有 3 行是空值/);
});

test("v2.9.0 the three parts of the report show without a numeric field, escape data and go when empty", () => {
  const scope = createScriptContext();
  const name = "<i>名</i>";
  const dates = "<s>日期</s>";
  commitRows(scope, [name, dates, "固定"], [
    { [name]: "<b>x</b>", [dates]: "2024-01-01", 固定: "<u>同</u>" },
    { [name]: "<B>X</B>", [dates]: "2024/1/2", 固定: "<u>同</u>" },
    { [name]: "y ", [dates]: "2024-01-03", 固定: "<u>同</u>" },
    { [name]: "z", [dates]: "2024-01-04", 固定: "<u>同</u>" },
    { [name]: "z", [dates]: "2024-01-05", 固定: "<u>同</u>" }
  ], "text-only.csv");
  assert.match(reportPart(scope, "outliers").text, /未识别到数字列/);
  assert.match(reportPart(scope, "dateStyles").html, /「&lt;s&gt;日期&lt;\/s&gt;」/);
  assert.match(reportPart(scope, "constants").html, /&lt;u&gt;同&lt;\/u&gt;/);
  assert.match(reportPart(scope, "lookAlikes").html, /&lt;b&gt;x&lt;\/b&gt;/);
  // The page has the same three as findings.
  const page = scope.elements.get("checkupOthersList").innerHTML + scope.elements.get("checkupCards").innerHTML;
  for (const html of [page, ...["dateStyles", "constants", "lookAlikes"].map((key) => reportPart(scope, key).html)]) assert.doesNotMatch(html, /<b>x|<i>名|<u>同|<B>X|<s>日期/);
  assert.match(page, /&lt;u&gt;同&lt;\/u&gt;/);
  const clean = createScriptContext();
  commitRows(clean, ["城市"], [{ 城市: "上海" }, { 城市: "北京" }], "clean.csv");
  for (const key of ["dateStyles", "constants", "lookAlikes"]) assert.equal(reportPart(clean, key), null, key);
});

test("v2.9.0 mixed writings leave the import's sentence as it is", async () => {
  const writing = await importStage3Fixture("写法不一致.csv");
  assert.equal(writing.elements.get("statusPanel").textContent, "写法不一致.csv 已成功载入，分析结果已生成。");
});

// ---- What treating a value as empty changed ----
// The messages say the counts before and after, that no row went, and why the statistics
// stay.

test("v3.1.0 a type changed says what it did", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate('changeFieldType("销售代表", "id")');
  // The sentence under the sidebar's list, with 改回…….
  assert.equal(typeNotice(orders), "「销售代表」改成按编号读了，已经重新检查。改回文字");
  orders.evaluate("restoreAutomaticFieldTypes()");
  assert.equal(typeNotice(orders), "1 列改回了自动认出来的类型，已经重新检查。");
});

const v411ReportScope = (scope) => {
  const html = scope.evaluate("buildHtmlReport(buildReportData())");
  return [...html.matchAll(/<p>(数据质量部分[^<]*|The data quality part[^<]*)<\/p>/g)].map((match) => match[1]);
};

test("v4.1.0 ①: the report has no sentence about whose rows its quality part counts, whatever was changed or kept", async () => {
  const steps = {
    zh: ["0", "__keepTotals()", 'applyTableStep({ kind: "cells", cells: [{ index: 0, field: "地区", value: "华北" }] })', "__remindTotals()", "undoTableStep()", 'applyTableStep({ kind: "deleteRows", rows: [3] })'],
    en: ["0", 'applyTableStep({ kind: "cells", cells: [{ index: 0, field: "Region", value: "North" }] })', "__keepTotals(); __deleteRepeats()"]
  };
  for (const [language, file] of [["zh", "sample-orders.csv"], ["en", "sample-orders-en.csv"]]) {
    const scope = await importCsvInLanguage(readExampleCsv(file), file, language);
    for (const step of steps[language]) {
      scope.evaluate(step);
      assert.deepEqual(v411ReportScope(scope), [], `${language} ${step}`);
    }
  }
});

test("v4.1.0 ①: a deleted row is not among the rows of a kind", async () => {
  // A repeated row among the first ones of a date line and a high-or-low line: deleted, it is not listed,
  // and the next one is.
  const lines = ["日期,金额,备注", "2025/01/02,99999,x", "2025/01/02,99999,x"];
  for (let day = 3; day <= 28; day += 1) lines.push(`2025-01-${String(day).padStart(2, "0")},${10 + (day % 7)},n${day}`);
  lines.push("2025/02/01,88888,y", "2025/02/02,77777,z", "2025/02/03,66666,w");
  const table = await importCsvFile(lines.join("\r\n") + "\r\n", "first-rows.csv");
  const firstOf = (kind, field) => JSON.parse(table.evaluate(`JSON.stringify(listProblemRows({ kind: "${kind}", field: "${field}" }).items.slice(0, 3).map((item) => item.index))`));
  assert.deepEqual([firstOf("dateStyle", "日期"), firstOf("outlier", "金额")], [[0, 1, 28], [0, 1, 28]]);
  table.evaluate("__deleteRepeats()");
  assert.deepEqual(JSON.parse(table.evaluate("JSON.stringify([...getQualityLayer().excluded])")), [1]);
  assert.deepEqual([firstOf("dateStyle", "日期"), firstOf("outlier", "金额")], [[0, 28, 29], [0, 28, 29]]);
});
