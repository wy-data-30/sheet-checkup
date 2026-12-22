// 数据质量页和问题行查看区。
const {
  test, assert, path, createScriptContext, fs, indexHtmlSource, put, statisticsCard, statisticsText, readExampleCsv,
  commitRows, qualityPill, qualityRow, assertInOrder, importStage3Fixture, importWorkbookFile, importCsvFile,
  idDuplicates, behaviorCsv, placeholderConfirmations, placeholderMessage, commitColumns, AMOUNT_WITH_NA,
  YEARS_WITH_DASHES, PLACEHOLDER_MAYBE_NOTE_TEXT, UNIT_SECTION_COLUMNS, WEIGHT_CONFLICT_TEXT, SALES_CONVERSION_TEXT,
  FLOOR_HINT_TEXT, ORDER_AMOUNT_CONVERSION_TEXT, importEveryQualityFile, problemRowCheck, PREVIEW_CITIES, repoFile,
  knownIssues, buildErrorWorkbook, totalsCsv, subtotalsCsv, setFieldType, lookAlikesOf, clickSampleButton,
  sampleOrdersFetchedText, typeNotice, importCsvInLanguage, importRepoFile, jumpState
} = require("./helpers.cjs");


function tableCells(elements, id) {
  return [...elements.get(id).innerHTML.matchAll(/<td(?: class="[^"]*")?>([^<]*)<\/td>/g)].map((match) => match[1]);
}

// ID duplicates on the quality page (#idDuplicateDetails) and in reports.
const idDetails = (scope) => scope.elements.get("idDuplicateDetails").innerHTML;

test("the quality page has a static ID duplicate container in the dom map", () => {
  const html = indexHtmlSource();
  const quality = html.slice(html.indexOf('id="qualitySection"'), html.indexOf('id="statisticsSection"'));
  assert.match(quality, /<h3 class="subsection-title">编号重复<\/h3>\s*<div id="idDuplicateDetails"/);
  const { evaluate } = createScriptContext();
  assert.equal(evaluate('Object.keys(dom).includes("idDuplicateDetails")'), true);
});

test("the ID duplicate pill counts listed fields after the existing pills", async () => {
  const pillTexts = (scope) => [...scope.elements.get("qualitySummary").innerHTML.matchAll(/<span class="quality-pill[^"]*">([^<]*)<\/span>/g)].map((match) => match[1]);
  const orders = await importStage3Fixture("订单表.csv");
  assert.deepEqual(pillTexts(orders).map((text) => text.split("：")[0]), ["空值总数", "重复行", "认不出的数字或日期", "偏大或偏小的值", "编号重复", "像是空值的写法"]);
  assert.deepEqual(qualityPill(orders.elements, "编号重复"), { tone: "warning", text: "编号重复：1 个字段" });
  const grades = await importStage3Fixture("成绩表.csv");
  assert.deepEqual(qualityPill(grades.elements, "编号重复"), { tone: "success", text: "编号重复：0 个字段" });
  // 用户ID and 会话ID are mostly repeated, so only 事件ID counts.
  const behavior = await importCsvFile(behaviorCsv(), "sample-user-behavior.csv");
  assert.deepEqual(qualityPill(behavior.elements, "编号重复"), { tone: "warning", text: "编号重复：1 个字段" });
});

test("the quality page lists each ID field's duplicate values in its own table", async () => {
  const roster = await importStage3Fixture("花名册.xlsx");
  const html = idDetails(roster);
  ["工号", "身份证号", "手机号"].forEach((field) => assert.ok(html.includes(`<table aria-label="${field} 的重复值">`), field));
  assert.match(html, /<th>重复值<\/th><th>出现次数<\/th><th>文件行号<\/th><th>说明<\/th>/);
  assert.ok(html.includes("<td>E1012</td><td>3</td><td>13、14、25</td><td>其中 2 行内容完全相同</td>"));

  const behavior = await importCsvFile(behaviorCsv(), "sample-user-behavior.csv");
  put(behavior.context, "__hintItem", idDuplicates(behavior.evaluate)[1]);
  assert.ok(idDetails(behavior).includes(behavior.evaluate("escapeHtml(formatMostlyRepeatedIdHint(__hintItem))")));
  assert.ok(!idDetails(behavior).includes('aria-label="用户ID 的重复值"'));

  const grades = await importStage3Fixture("成绩表.csv");
  assert.ok(idDetails(grades).includes("编号列没有编号重复（已检查：学号、姓名）"));

  const none = createScriptContext();
  commitRows(none, ["城市"], [{ 城市: "上海" }, { 城市: "上海" }], "cities.csv");
  assert.ok(idDetails(none).includes("未识别到编号列。"));

  const mixed = createScriptContext();
  commitRows(mixed, ["学号", "订单号"], [{ 学号: "S1", 订单号: "D1" }, { 学号: "S2", 订单号: "D1" }], "mixed.csv");
  assert.ok(idDetails(mixed).includes('<table aria-label="订单号 的重复值">'));
  assert.ok(idDetails(mixed).includes("其余编号列没有编号重复（已检查：学号）"));
  assert.ok(idDetails(mixed).includes("<td>D1</td><td>2</td><td>—</td><td></td>"));
});

test("ID duplicate details show without numeric fields, escape data and note long lists", async () => {
  const textOnly = createScriptContext();
  commitRows(textOnly, ["<i>编号</i>", "姓名"], [{ "<i>编号</i>": "<b>x</b>", 姓名: "甲" }, { "<i>编号</i>": "<b>x</b>", 姓名: "乙" }], "text-only.csv");
  assert.match(textOnly.elements.get("outlierTable").innerHTML, /未识别到数字列/);
  const html = idDetails(textOnly);
  assert.ok(html.includes("<td>&lt;b&gt;x&lt;/b&gt;</td><td>2</td>"));
  assert.ok(html.includes("&lt;i&gt;编号&lt;/i&gt;"));
  assert.doesNotMatch(html, /<b>x<\/b>|<i>编号/);

  const ids = [
    ...Array.from({ length: 15 }, () => "S000"),
    ...Array.from({ length: 11 }, (_, index) => [`S${index + 1}`, `S${index + 1}`]).flat(),
    ...Array.from({ length: 40 }, (_, index) => `S${index + 100}`)
  ];
  const long = await importCsvFile(`学号\r\n${ids.join("\r\n")}\r\n`);
  assert.ok(idDetails(long).includes("<td>S000</td><td>15</td><td>2、3、4、5、6、7、8、9、10、11 等 15 个</td>"));
  assert.ok(idDetails(long).includes("共 12 个重复值，只列出前 10 个"));

  long.evaluate("beginImport()");
  assert.equal(idDetails(long), "");
});

// Placeholder candidates on the quality page (#placeholderDetails) and in reports.
const placeholderDetails = (scope) => scope.elements.get("placeholderDetails").innerHTML;

test("the quality page has a static placeholder subsection before the ID duplicates", () => {
  const html = indexHtmlSource();
  const quality = html.slice(html.indexOf('id="qualitySection"'), html.indexOf('id="statisticsSection"'));
  const placeholderSection = quality.slice(quality.indexOf('<h3 class="subsection-title">像是空值的写法</h3>'), quality.indexOf('<h3 class="subsection-title">编号重复</h3>'));
  assertInOrder(quality, ['<h3 class="subsection-title">像是空值的写法</h3>', '<h3 class="subsection-title">编号重复</h3>']);
  assert.ok(placeholderSection.includes("这些写法常被用来表示“没有数据”。按空值处理后：不再算作认不出的数字或日期，也不参与统计、Top 10 和编号重复检查。原始数据、“数据表”里显示的值和导出的 CSV 不变。"));
  // The message sits outside the container that renderPlaceholderDetails() rewrites.
  assert.match(placeholderSection, /<div id="placeholderDetails" class="placeholder-details"><\/div>/);
  assert.match(placeholderSection, /<p id="placeholderMessage" class="placeholder-message" role="status" tabindex="-1"><\/p>/);
  const { evaluate } = createScriptContext();
  assert.equal(evaluate('["placeholderDetails", "placeholderMessage"].every((id) => Object.keys(dom).includes(id))'), true);
  assert.match(fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8"), /dom\.placeholderDetails\.addEventListener\("click", handlePlaceholderClick\);/);
});

test("the placeholder pill counts fields with unconfirmed keys after the ID duplicate pill", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  assert.deepEqual(qualityPill(orders.elements, "像是空值的写法"), { tone: "warning", text: "像是空值的写法：4 个字段" });
  orders.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.deepEqual(qualityPill(orders.elements, "像是空值的写法"), { tone: "warning", text: "像是空值的写法：3 个字段" });
  orders.evaluate("confirmAllCommonPlaceholders()");
  assert.deepEqual(qualityPill(orders.elements, "像是空值的写法"), { tone: "success", text: "像是空值的写法：0 个字段" });
  const grades = await importStage3Fixture("成绩表.csv");
  assert.deepEqual(qualityPill(grades.elements, "像是空值的写法"), { tone: "success", text: "像是空值的写法：0 个字段" });
});

test("placeholder details show each key with its rows and effect, one button each and a whole-field line", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const html = placeholderDetails(orders);
  for (const text of [
    "「下单日期」：「—」1 个（第 17 行）。按空值处理后，空值 0 → 1，类型仍为日期。",
    "「数量」：「—」1 个（第 12 行）。按空值处理后，空值 0 → 1，类型仍为数字。",
    "「金额」：「N/A」1 个（第 15 行）。按空值处理后，空值 0 → 1，类型仍为数字。",
    "「备注」：「N/A」1 个（第 29 行）。按空值处理后，空值 26 → 27，类型仍为文字。",
    "「备注」：「—」1 个（第 30 行）。按空值处理后，空值 26 → 27，类型仍为文字。",
    "「备注」全部按空值处理后：空值 26 → 28，类型仍为文字。"
  ]) assert.ok(html.includes(text), text);
  assert.deepEqual([...html.matchAll(/data-placeholder-index="(\d+)"[^>]*>按空值处理</g)].map((match) => match[1]), ["0", "1", "2", "3", "4"]);
  assert.ok(html.includes("常见写法全部按空值处理（5 处）"));
  assert.doesNotMatch(html, /按空值处理后类型会变/);
  assert.doesNotMatch(html, /也可能是有效值/);

  const grades = await importStage3Fixture("成绩表.csv");
  assert.ok(placeholderDetails(grades).includes("没有发现像是空值的写法。"));
});

test("placeholder details name raw texts, maybe-valid keys, type changes and missing row numbers", () => {
  const amount = commitColumns({ 金额: ["100", "200", "N/A", "约500", "300", "400", "500"], 年份: YEARS_WITH_DASHES });
  const amountHtml = placeholderDetails(amount);
  assert.ok(amountHtml.includes("「金额」：「N/A」1 个（行号：—）。按空值处理后，空值 0 → 1，「金额」会识别为数字（现在是文字）。"));
  assert.ok(amountHtml.includes("「年份」：「—」3 个（行号：—）。按空值处理后，空值 0 → 3，「年份」会识别为日期（现在是文字）。"));
  assert.ok(amountHtml.includes("常见写法全部按空值处理（2 处）"));
  assert.ok(amountHtml.includes("按空值处理后类型会变：「金额」「年份」"));

  const raw = commitColumns({ 备注: ["Ｎ／Ａ", "－－", "好", "N/A", " N/A "] });
  const rawHtml = placeholderDetails(raw);
  assert.ok(rawHtml.includes("「备注」：「N/A」（原文：Ｎ／Ａ、N/A）3 个（行号：—）。按空值处理后，空值 0 → 3，类型仍为文字。"));
  assert.ok(rawHtml.includes("「备注」：「--」（原文：－－）1 个（行号：—）。按空值处理后，空值 0 → 1，类型仍为文字。"));
  assert.ok(rawHtml.includes("「备注」全部按空值处理后：空值 0 → 4，类型仍为文字。"));

  const maybe = commitColumns({ 是否会员: ["有", "无", "有", "无", "有", "有"], 金额: ["1,200", "-", " - ", "3,400", "560", "(200)"] });
  const maybeHtml = placeholderDetails(maybe);
  assert.ok(maybeHtml.includes("「是否会员」：「无」2 个（行号：—）。按空值处理后，空值 0 → 2，类型仍为文字。"));
  assert.equal(maybeHtml.split(PLACEHOLDER_MAYBE_NOTE_TEXT).length - 1, 2);
  assert.ok(maybeHtml.includes(`${PLACEHOLDER_MAYBE_NOTE_TEXT}在会计格式里，「-」通常表示 0。`));
  assert.equal(maybeHtml.split("在会计格式里").length - 1, 1);
  // No common key, so no confirm-all button.
  assert.doesNotMatch(maybeHtml, /常见写法全部按空值处理/);

  const escaped = commitColumns({ "<b>x</b>": ["N/A", "1", "2"] });
  assert.ok(placeholderDetails(escaped).includes("「&lt;b&gt;x&lt;/b&gt;」：「N/A」1 个"));
  assert.doesNotMatch(placeholderDetails(escaped), /<b>x<\/b>/);
});

test("confirmed keys show an undo button, ignored fields are marked, and more than ten rows end with 等", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('confirmPlaceholder("金额", "N/A"); confirmPlaceholder("备注", "N/A")');
  orders.evaluate('changeFieldType("备注", "ignore")');
  const html = placeholderDetails(orders);
  assert.ok(html.includes("「金额」：「N/A」已按空值处理（1 个）。"));
  assert.ok(html.includes("「备注」（这一列不检查）：「N/A」已按空值处理（1 个）。"));
  assert.deepEqual([...html.matchAll(/data-placeholder-index="(\d+)"[^>]*>撤销</g)].map((match) => match[1]), ["2", "3"]);
  assert.ok(html.includes("常见写法全部按空值处理（2 处）"));

  const many = await importCsvFile(`编号,备注\r\n${Array.from({ length: 12 }, (_, index) => `A${index},N/A`).join("\r\n")}\r\nA99,好\r\n`);
  assert.ok(placeholderDetails(many).includes("「备注」：「N/A」12 个（第 2、3、4、5、6、7、8、9、10、11 行等）。"));
});

test("placeholder buttons confirm, undo and confirm all through one delegated click handler", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const click = (dataset) => {
    put(orders.context, "__placeholderButton", dataset ? { dataset } : null);
    orders.evaluate("handlePlaceholderClick({ target: { closest: () => __placeholderButton } })");
  };
  click(null);
  assert.deepEqual(placeholderConfirmations(orders.evaluate), {});
  click({ placeholderIndex: "2" });
  assert.deepEqual(placeholderConfirmations(orders.evaluate), { 金额: ["N/A"] });
  click({ placeholderIndex: "2" });
  assert.deepEqual(placeholderConfirmations(orders.evaluate), {});
  click({ placeholderAll: "" });
  assert.equal(orders.evaluate("state.placeholders.every((entry) => entry.confirmed)"), true);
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

test("the statistics card says the unit beside the name; the outlier table in its label", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const html = (id) => orders.elements.get(id).innerHTML;
  const card = statisticsCard(orders, "金额");
  assert.ok(card.includes('title="金额">金额</h3><span class="statistics-unit">元</span></div>'), card);
  assert.ok(statisticsText(orders, "金额").endsWith("29 格有数字，1 格认不出：N/A"), statisticsText(orders, "金额"));
  assert.ok(!statisticsCard(orders, "数量").includes("statistics-unit"));
  const outlierCells = tableCells(orders.elements, "outlierTable");
  assert.deepEqual(outlierCells.slice(outlierCells.indexOf("金额（元）"), outlierCells.indexOf("金额（元）") + 2), ["金额（元）", "1"]);
  assert.ok(html("qualityTable").includes("<td>金额</td>"));
});

test("the quality page lists numbers read by unit and numeric-looking fields, and hides empty subsections", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const section = (scope, id) => scope.elements.get(id).classList.contains("hidden");
  assert.equal(section(orders, "numberConversionSection"), false);
  assert.equal(orders.elements.get("numberConversionDetails").innerHTML, `<ul class="number-note-list"><li>${orders.evaluate(`escapeHtml(${JSON.stringify(ORDER_AMOUNT_CONVERSION_TEXT)})`)}</li></ul>`);
  assert.equal(section(orders, "numericLookingSection"), true);

  const scope = commitColumns(UNIT_SECTION_COLUMNS);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(buildNumberConversionSummary(state.profiles).map(formatNumberConversion))")), [WEIGHT_CONFLICT_TEXT, SALES_CONVERSION_TEXT]);
  assert.equal(scope.elements.get("numberConversionDetails").innerHTML, `<ul class="number-note-list"><li>${WEIGHT_CONFLICT_TEXT}</li><li>${SALES_CONVERSION_TEXT}</li></ul>`);
  assert.equal(section(scope, "numericLookingSection"), false);
  assert.equal(scope.elements.get("numericLookingDetails").innerHTML, `<ul class="number-note-list"><li>${FLOOR_HINT_TEXT}</li></ul>`);

  scope.evaluate('changeFieldType("销量", "ignore"); changeFieldType("重量", "ignore"); changeFieldType("楼层", "numeric")');
  assert.equal(section(scope, "numberConversionSection"), true);
  assert.equal(section(scope, "numericLookingSection"), true);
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

test("the quality page has static number subsections between the missing value check and the placeholders", () => {
  const html = indexHtmlSource();
  const quality = html.slice(html.indexOf('id="qualitySection"'), html.indexOf('id="statisticsSection"'));
  const order = ['id="qualityTable"', 'id="numberConversionSection"', 'id="numericLookingSection"', '<h3 class="subsection-title">像是空值的写法</h3>'].map((marker) => quality.indexOf(marker));
  assert.ok(order.every((index, position) => index > 0 && (position === 0 || index > order[position - 1])), JSON.stringify(order));
  assert.match(quality, /<div id="numberConversionSection" class="module-subsection hidden">\s*<h3 class="subsection-title">按单位读取的数字<\/h3>\s*<div id="numberConversionDetails" class="number-note-details"><\/div>/);
  assert.match(quality, /<div id="numericLookingSection" class="module-subsection hidden">\s*<h3 class="subsection-title">像是数字的文本列<\/h3>\s*<div id="numericLookingDetails" class="number-note-details"><\/div>/);
  const { evaluate } = createScriptContext();
  assert.equal(evaluate('["numberConversionSection", "numberConversionDetails", "numericLookingSection", "numericLookingDetails"].every((id) => Object.keys(dom).includes(id))'), true);
});

test("the quality page renders the number subsections even without numeric fields", () => {
  const scope = commitColumns({ 楼层: ["1", "2", "3", "B1", "B2", "4"], 重量: ["5kg", "500千克", "2kg", "1kg", "3kg", "4kg"] });
  assert.equal(scope.evaluate('getProfilesByType("numeric").length'), 0);
  assert.ok(scope.elements.get("numericLookingDetails").innerHTML.includes("「楼层」"));
  assert.ok(scope.elements.get("numberConversionDetails").innerHTML.includes("「重量」"));
});

test("every problem-row list matches its quality count on the stage3 fixtures and examples", async () => {
  const scopes = await importEveryQualityFile();
  // v3.3.0: 11 stage3 fixtures (en-subtotal.csv) and 8 examples.
  assert.equal(scopes.length, 19);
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

test("problem-row lists follow confirmations, manual types, ignored fields and undo", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const check = () => {
    const result = problemRowCheck(orders);
    assert.deepEqual(result.mismatches, []);
    return result.names;
  };
  orders.evaluate("confirmAllCommonPlaceholders()");
  assert.deepEqual(check().filter((name) => !name.startsWith("placeholder")), [
    "missing / 下单日期 = 1", "missing / 数量 = 1", "missing / 金额 = 1", "missing / 备注 = 28",
    "outlier / 数量 = 1", "outlier / 金额 = 1", "idDuplicate / 订单号 = 2"
  ]);
  const confirmedNotes = JSON.parse(orders.evaluate('JSON.stringify(listProblemRows({ kind: "placeholder", field: "金额", key: "N/A" }).items.map((item) => [item.line, item.note]))'));
  assert.deepEqual(confirmedNotes, [[15, "已按空值处理"]]);

  // 客户名称 becomes a mostly repeated ID field; 备注 is ignored but keeps its missing values.
  orders.evaluate('changeFieldType("金额", "category"); changeFieldType("客户名称", "id"); changeFieldType("备注", "ignore")');
  const ignored = check();
  assert.ok(ignored.includes("missing / 备注 = 28"));
  assert.ok(!ignored.some((name) => name.startsWith("outlier / 金额") || name.startsWith("idDuplicate / 客户名称")));
  assert.ok(ignored.includes("placeholder / 备注 / N/A = 1"));

  orders.evaluate('changeFieldType("金额", "numeric"); changeFieldType("数量", "date")');
  assert.ok(check().includes("conversion / 数量 = 29"));
  orders.evaluate('undoPlaceholderConfirmation("金额", "N/A")');
  const undone = check();
  assert.ok(undone.includes("conversion / 金额 = 1"));
  assert.ok(!undone.includes("missing / 金额 = 1"));
  assert.equal(orders.evaluate('state.manualFieldTypes["金额"]'), undefined);
  assert.equal(orders.evaluate('getFieldProfile("金额").typeKey'), "numeric");
});

test("ID duplicate rows follow the quality table's order, with every value and row", async () => {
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
  scope.evaluate('confirmPlaceholder("备注", "N/A")');
  const notes = (category) => JSON.parse(scope.evaluate(`JSON.stringify(listProblemRows(${JSON.stringify(category)}).items.map((item) => [item.line, item.note]))`));
  assert.deepEqual(notes({ kind: "missing", field: "金额" }), [[4, "空值"]]);
  assert.deepEqual(notes({ kind: "missing", field: "备注" }), [[3, "已按空值处理"]]);
  assert.deepEqual(notes({ kind: "conversion", field: "金额" }), [[6, "认不出是数字"]]);
  const bounds = JSON.parse(scope.evaluate('JSON.stringify(getQualityNumericStats().find((stat) => stat.field === "金额"))'));
  assert.deepEqual(notes({ kind: "outlier", field: "金额" }), [[12, `高于上界 ${scope.evaluate(`formatFieldNumber("金额", ${bounds.upperBound})`)}`]]);
  assert.equal(scope.evaluate('listProblemRows({ kind: "conversion", field: "备注" })'), null);
  assert.equal(scope.evaluate('listProblemRows({ kind: "missing", field: "不存在" })'), null);
});

test("parse-warning lists show rows that were imported and say when there is none", async () => {
  const scope = await importCsvFile("a,b\n1,2\n\n \n3\n4,5\n");
  const items = JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "parseWarnings" }).items)'));
  assert.deepEqual(items.map(({ index, line }) => [index, line]), [[null, 4], [1, 5]]);
  assert.equal(items[0].note, "第 4 行只有 1 列（表头有 2 列），缺少的单元格按空值处理。（这一行没有可分析的数据，未导入）");
  assert.equal(items[1].note, "第 5 行只有 1 列（表头有 2 列），缺少的单元格按空值处理。");
  assert.deepEqual(problemRowCheck(scope).mismatches, []);

  const oneColumn = await importCsvFile("a;b\n1;2\n3\n5;6\n");
  const [warning] = JSON.parse(oneColumn.evaluate('JSON.stringify(listProblemRows({ kind: "parseWarnings" }).items)'));
  assert.equal(warning.index, null);
  assert.match(warning.note, /（没有行号）$/);

  const clean = await importStage3Fixture("订单表.csv");
  assert.equal(clean.evaluate('listProblemRows({ kind: "parseWarnings" })'), null);
  assert.equal(clean.evaluate('listProblemCategories().some((category) => category.kind === "parseWarnings")'), false);
});

// v2.6.0: the problem-row viewer on the quality page.
const PROBLEM_ENTRY_CONTAINERS = ["qualitySummary", "parseWarningSummary", "qualityTable", "outlierTable", "idDuplicateDetails", "placeholderDetails", "dateStyleDetails", "lookAlikeDetails"];
// Every "查看" button: its container, data-problem-index, aria-label and other data attributes.
const problemButtons = (scope) => PROBLEM_ENTRY_CONTAINERS.flatMap((id) => [...scope.elements.get(id).innerHTML.matchAll(/<button\b[^>]*\bdata-problem-index="(\d+)"[^>]*>/g)]
  .map((match) => ({
    container: id,
    index: Number(match[1]),
    label: (match[0].match(/aria-label="([^"]*)"/) || [])[1],
    dataAttributes: [...match[0].matchAll(/\b(data-[a-z-]+)=/g)].map((attribute) => attribute[1])
  })));
const clickProblemButton = (scope, index) => {
  put(scope.context, "__problemButton", index === null ? null : { dataset: { problemIndex: String(index) } });
  scope.evaluate("handleProblemViewClick({ target: { closest: () => __problemButton } })");
};
const openCategory = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.problemView && state.problemView.category)"));
const categoryAt = (scope, index) => JSON.parse(scope.evaluate(`JSON.stringify(state.problemCategories[${index}])`));
const viewerState = (scope) => ({
  hidden: scope.elements.get("problemRowsSection").classList.contains("hidden"),
  summary: scope.elements.get("problemRowsSummary").textContent,
  message: scope.elements.get("problemRowsMessage").textContent,
  disabled: ["problemRowsFirstPage", "problemRowsPrevPage", "problemRowsNextPage", "problemRowsLastPage"].map((id) => scope.elements.get(id).disabled),
  lines: [...scope.elements.get("problemRowsTable").innerHTML.matchAll(/<tr><td>(?:<button type="button" class="data-row-button" data-data-row="\d+" aria-label="(?:在数据表里看第 \d+ 行|Show row \d+ in the table)">(\d+)<\/button>|([^<]*))<\/td><td>/g)].map((match) => match[1] ?? match[2])
});
const sameCategory = (category) => ({ kind: category.kind, field: category.field, key: category.key });

test("every 查看 button opens its own category and carries only its index", async () => {
  const scopes = [await importStage3Fixture("订单表.csv"), await importStage3Fixture("花名册.xlsx"), await importCsvFile("a,b\n1,2\n3\n4,5\n", "warnings.csv")];
  for (const scope of scopes) {
    const buttons = problemButtons(scope);
    const categoryCount = scope.evaluate("state.problemCategories.length");
    assert.ok(categoryCount > 0);
    // Each category has a button, and every button names what it shows.
    assert.deepEqual([...new Set(buttons.map((button) => button.index))].sort((a, b) => a - b), Array.from({ length: categoryCount }, (_, index) => index));
    for (const button of buttons) {
      assert.deepEqual(button.dataAttributes, ["data-problem-index"], button.label);
      assert.match(button.label, /^查看/);
      clickProblemButton(scope, button.index);
      assert.deepEqual(sameCategory(openCategory(scope)), sameCategory(categoryAt(scope, button.index)), button.label);
      assert.equal(scope.elements.get("problemRowsCategory").value, String(button.index));
      assert.equal(viewerState(scope).hidden, false);
    }
  }
  const [orders, roster, warnings] = scopes;
  const label = (scope, container) => problemButtons(scope).filter((button) => button.container === container).map((button) => button.label);
  assert.deepEqual(label(orders, "qualityTable").slice(0, 2), ["查看「下单日期」认不出的值", "查看「数量」认不出的值"]);
  assert.ok(label(orders, "qualityTable").includes("查看「备注」的空值行"));
  assert.deepEqual(label(orders, "outlierTable"), ["查看「数量」偏大或偏小的值", "查看「金额」偏大或偏小的值"]);
  assert.deepEqual(label(orders, "idDuplicateDetails"), ["查看「订单号」的重复行"]);
  assert.ok(label(orders, "placeholderDetails").includes("查看「金额」中「N/A」所在的行"));
  assert.deepEqual(label(roster, "qualitySummary"), ["查看重复行"]);
  assert.deepEqual(label(warnings, "parseWarningSummary"), ["查看读取时有疑问的行"]);
  assert.equal(warnings.elements.get("parseWarningSummary").classList.contains("hidden"), false);
  assert.match(warnings.elements.get("parseWarningSummary").innerHTML, /读取时有疑问：1 处，涉及 1 行/);
  assert.equal(orders.elements.get("parseWarningSummary").classList.contains("hidden"), true);

  // A click outside a button, or on a stale index, changes nothing.
  clickProblemButton(orders, null);
  clickProblemButton(orders, 99);
  assert.equal(viewerState(orders).hidden, false);
});

test("the 查看 columns keep a cell element in every row and leave the count cells as they were", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  for (const id of ["qualityTable", "outlierTable"]) {
    const html = orders.elements.get(id).innerHTML;
    assert.match(html, /<th>查看<\/th>/, id);
    const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((match) => match[1]).filter((row) => row.includes("<td"));
    for (const row of rows) {
      const lastCell = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].pop()[1];
      assert.match(lastCell, /^<(button|span)\b/, `${id}: ${row.slice(0, 60)}`);
    }
  }
  assert.deepEqual(qualityRow(orders.elements, "金额").slice(-1)[0].text, "1（N/A）");
});

test("the viewer lists rows with their file rows, notes and highlighted cells, 50 a page", async () => {
  const csv = `编号,备注\r\n${Array.from({ length: 120 }, (_, index) => `R${index + 1},${index % 2 ? "" : `说明${index}`}`).join("\r\n")}\r\n`;
  const scope = await importCsvFile(csv, "notes.csv");
  scope.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  let view = viewerState(scope);
  assert.equal(view.summary, "共 60 行，第 1 / 2 页");
  assert.deepEqual(view.disabled, [true, true, false, false]);
  assert.equal(view.lines.length, 50);
  assert.deepEqual(view.lines.slice(0, 2), ["3", "5"]);
  const html = scope.elements.get("problemRowsTable").innerHTML;
  assert.match(html, /<th>文件行号<\/th><th>说明<\/th><th>编号<\/th><th>备注<\/th>/);
  assert.match(html, /<tr><td><button type="button" class="data-row-button" data-data-row="1" aria-label="在数据表里看第 3 行">3<\/button><\/td><td>空值<\/td><td>R2<\/td><td class="cell-problem"><\/td><\/tr>/);

  scope.evaluate('goToProblemRowsPage("next")');
  view = viewerState(scope);
  assert.equal(view.summary, "共 60 行，第 2 / 2 页");
  assert.deepEqual(view.disabled, [false, false, true, true]);
  assert.equal(view.lines.length, 10);
  assert.equal(view.lines[9], "121");
  scope.evaluate('goToProblemRowsPage("first")');
  assert.equal(viewerState(scope).summary, "共 60 行，第 1 / 2 页");
});

test("viewer summaries name the unit of each kind of count", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  assert.equal(viewerState(orders).summary, "共 26 行，第 1 / 1 页");
  orders.evaluate('openProblemView({ kind: "conversion", field: "金额" })');
  assert.equal(viewerState(orders).summary, "共 1 个值，第 1 / 1 页");
  const roster = await importStage3Fixture("花名册.xlsx");
  roster.evaluate('openProblemView({ kind: "duplicateRows" })');
  assert.equal(viewerState(roster).summary, "重复 1 行（1 组，共 2 行，每组第一行保留），第 1 / 1 页");
  assert.doesNotMatch(roster.elements.get("problemRowsTable").innerHTML, /cell-problem/);
  const warnings = await importCsvFile("a,b\n1,2\n\n \n3\n4,5\n", "warnings.csv");
  warnings.evaluate('openProblemView({ kind: "parseWarnings" })');
  assert.equal(viewerState(warnings).summary, "共 2 处，第 1 / 1 页");
  assert.deepEqual(viewerState(warnings).lines, ["4", "5"]);
  // The dropped whitespace row has no cells; the imported one shows its values.
  assert.match(warnings.elements.get("problemRowsTable").innerHTML, /<tr><td>4<\/td><td>[^<]*（这一行没有可分析的数据，未导入）<\/td><td><\/td><td><\/td><\/tr>/);
  assert.match(warnings.elements.get("problemRowsTable").innerHTML, /<tr><td><button type="button" class="data-row-button" data-data-row="1" aria-label="在数据表里看第 5 行">5<\/button><\/td><td>[^<]*<\/td><td>3<\/td><td><\/td><\/tr>/);
});

test("the category list switches categories and labels each count", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  const options = [...orders.elements.get("problemRowsCategory").innerHTML.matchAll(/<option value="(\d+)"( selected)?>([^<]*)<\/option>/g)].map((match) => [match[1], Boolean(match[2]), match[3]]);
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
  orders.evaluate('selectProblemCategory("6")');
  assert.deepEqual(sameCategory(openCategory(orders)), { kind: "idDuplicate", field: "订单号", key: undefined });
  assert.equal(viewerState(orders).summary, "共 2 行，第 1 / 1 页");
  const roster = await importStage3Fixture("花名册.xlsx");
  roster.evaluate('openProblemView({ kind: "duplicateRows" })');
  assert.match(roster.elements.get("problemRowsCategory").innerHTML, />整行重复（1 行）</);
  const warnings = await importCsvFile("a,b\n1,2\n3\n4,5\n", "warnings.csv");
  warnings.evaluate('openProblemView({ kind: "parseWarnings" })');
  assert.match(warnings.elements.get("problemRowsCategory").innerHTML, />读取时有疑问（1 处）</);
});

test("opening the viewer moves focus to its title, and closing hides it", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  let focused = 0;
  orders.elements.get("problemRowsTitle").focus = () => { focused += 1; };
  clickProblemButton(orders, 0);
  assert.equal(focused, 1);
  orders.evaluate("closeProblemView()");
  assert.equal(viewerState(orders).hidden, true);
  assert.equal(orders.evaluate("state.problemView"), null);
  assert.equal(orders.elements.get("problemRowsTable").innerHTML, "");
  assert.equal(orders.elements.get("problemRowsCategory").innerHTML, "");
});

// v3.0.0: 查看 scrolls the viewer to the top of the screen (the title alone only scrolled
// into view, landing at the bottom); switching category, paging and re-listing never scroll.
test("v3.0.0: 查看 scrolls the problem rows section to the top; category, paging and re-listing do not", async () => {
  const csv = `金额,备注\r\n${Array.from({ length: 120 }, (_, index) => `${index},${index % 2 ? "" : index % 4 ? "N/A" : `说明${index}`}`).join("\r\n")}\r\n`;
  const scope = await importCsvFile(csv, "scroll.csv");
  const scrolls = [];
  const focuses = [];
  scope.elements.get("problemRowsSection").scrollIntoView = (...args) => { scrolls.push(args); };
  scope.elements.get("problemRowsTitle").focus = (...args) => { focuses.push(args); };
  const missingIndex = scope.evaluate('state.problemCategories.findIndex((item) => item.kind === "missing" && item.field === "备注")');
  const placeholderIndex = scope.evaluate('state.problemCategories.findIndex((item) => item.kind === "placeholder")');
  assert.ok(missingIndex >= 0 && placeholderIndex >= 0);

  // A button whose category is gone opens nothing and scrolls nothing.
  clickProblemButton(scope, 999);
  assert.deepEqual(scrolls, []);
  assert.deepEqual(focuses, []);

  clickProblemButton(scope, missingIndex);
  assert.equal(viewerState(scope).hidden, false);
  assert.deepEqual(JSON.parse(JSON.stringify(scrolls)), [[{ block: "start" }]]);
  assert.deepEqual(JSON.parse(JSON.stringify(focuses)), [[{ preventScroll: true }]]);

  scope.evaluate(`selectProblemCategory("${placeholderIndex}")`);
  assert.equal(openCategory(scope).kind, "placeholder");
  scope.evaluate(`selectProblemCategory("${missingIndex}")`);
  scope.evaluate('goToProblemRowsPage("next")');
  assert.equal(viewerState(scope).summary, "共 60 行，第 2 / 2 页");
  scope.evaluate('goToProblemRowsPage("first")');
  scope.evaluate("refreshProblemView()");
  scope.evaluate('confirmPlaceholder("备注", "N/A")');
  assert.equal(viewerState(scope).summary, "共 90 行，第 1 / 2 页");
  assert.equal(scrolls.length, 1);
  assert.equal(focuses.length, 1);
});

test("the viewer finds its category again after field configuration, confirmation and undo", async () => {
  const csv = `金额,备注\r\n${Array.from({ length: 120 }, (_, index) => `${index},${index % 2 ? "" : index % 4 ? "N/A" : `说明${index}`}`).join("\r\n")}\r\n`;
  const scope = await importCsvFile(csv, "refind.csv");
  scope.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  scope.evaluate('goToProblemRowsPage("next")');
  assert.equal(viewerState(scope).summary, "共 60 行，第 2 / 2 页");

  // Confirming N/A keeps the category with more rows, back on page 1.
  scope.evaluate('confirmPlaceholder("备注", "N/A")');
  assert.equal(viewerState(scope).summary, "共 90 行，第 1 / 2 页");
  assert.equal(viewerState(scope).hidden, false);
  scope.evaluate('goToProblemRowsPage("next")');
  scope.evaluate('undoPlaceholderConfirmation("备注", "N/A")');
  assert.equal(viewerState(scope).summary, "共 60 行，第 1 / 2 页");

  // Ignoring the field keeps its missing rows; a field configuration rebuild goes back to page 1.
  scope.evaluate('goToProblemRowsPage("next")');
  scope.evaluate('changeFieldType("备注", "ignore")');
  assert.equal(viewerState(scope).summary, "共 60 行，第 1 / 2 页");

  // A category that is gone closes the viewer with a note.
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('openProblemView({ kind: "conversion", field: "金额" })');
  orders.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.equal(viewerState(orders).hidden, true);
  assert.equal(viewerState(orders).message, "这一类已经没有问题行。");
  orders.evaluate('openProblemView({ kind: "outlier", field: "金额" })');
  assert.equal(viewerState(orders).message, "");
  orders.evaluate('changeFieldType("金额", "category")');
  assert.equal(viewerState(orders).hidden, true);
  assert.equal(viewerState(orders).message, "这一类已经没有问题行。");
});

test("a new import closes the viewer and clears its state", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  orders.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  put(orders.context, "__cityRows", [{ 城市: "上海" }, { 城市: "" }]);
  orders.evaluate('commitTabularData(["城市"], __cityRows, "cities.csv", beginImport())');
  assert.equal(orders.evaluate("state.problemView"), null);
  assert.equal(viewerState(orders).hidden, true);
  assert.equal(orders.elements.get("problemRowsTable").innerHTML, "");
  orders.evaluate("beginImport()");
  assert.equal(orders.evaluate("state.problemCategories.length"), 0);
});

test("the viewer escapes field names, values and labels", async () => {
  const field = '<b>备&注"</b>';
  const scope = await importCsvFile(`编号,"${field.replace(/"/g, '""')}",其他\r\nR1,<i>x</i>,a\r\nR2,,<i>y</i>&'q'\r\nR3,'&',c\r\n`, "escape.csv");
  scope.evaluate(`openProblemView({ kind: "missing", field: ${JSON.stringify(field)} })`);
  const html = ["problemRowsTable", "problemRowsCategory", "qualityTable"].map((id) => scope.elements.get(id).innerHTML).join("\n");
  assert.doesNotMatch(html, /<b>|<i>/);
  assert.ok(html.includes("&lt;b&gt;备&amp;注&quot;&lt;/b&gt;"));
  assert.ok(scope.elements.get("problemRowsTable").innerHTML.includes("<td>&lt;i&gt;y&lt;/i&gt;&amp;&#039;q&#039;</td>"));
  assert.ok(scope.elements.get("qualityTable").innerHTML.includes('aria-label="查看「&lt;b&gt;备&amp;注&quot;&lt;/b&gt;」的空值行"'));
  // A category with nothing to show (编号 has no duplicates) leaves the open view as it is.
  scope.evaluate('openProblemView({ kind: "idDuplicate", field: "编号" })');
  assert.equal(openCategory(scope).kind, "missing");
});

test("the problem-row viewer is static in index.html, in the dom map and bound in script.js", () => {
  const html = indexHtmlSource();
  const quality = html.slice(html.indexOf('id="qualitySection"'), html.indexOf('id="statisticsSection"'));
  const order = ['id="qualitySummary"', 'id="parseWarningSummary"', 'id="outlierTable"', 'id="problemRowsSection"', 'id="numberConversionSection"'].map((marker) => quality.indexOf(marker));
  assert.ok(order.every((index, position) => index > 0 && (position === 0 || index > order[position - 1])), JSON.stringify(order));
  assert.match(quality, /<p id="parseWarningSummary" class="[^"]*\bhidden\b[^"]*"/);
  assert.match(quality, /<div id="problemRowsSection" class="[^"]*\bhidden\b[^"]*"/);
  assert.match(quality, /<h3 id="problemRowsTitle" class="subsection-title" tabindex="-1">/);
  assert.match(quality, /<p id="problemRowsSummary" class="[^"]*" aria-live="polite"><\/p>/);
  const ids = ["qualitySection", "parseWarningSummary", "problemRowsSection", "problemRowsTitle", "problemRowsCategory", "problemRowsSummary", "problemRowsTable",
    "problemRowsFirstPage", "problemRowsPrevPage", "problemRowsNextPage", "problemRowsLastPage", "problemRowsClose", "problemRowsMessage"];
  ids.forEach((id) => assert.match(html, new RegExp(`id="${id}"`), id));
  const { evaluate } = createScriptContext();
  assert.equal(evaluate(`${JSON.stringify(ids)}.every((id) => Object.keys(dom).includes(id))`), true);
  const script = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
  assert.ok(script.includes('dom.qualitySection.addEventListener("click", handleProblemViewClick);'));
  assert.ok(script.includes('dom.problemRowsCategory.addEventListener("change", () => selectProblemCategory(dom.problemRowsCategory.value));'));
  assert.ok(script.includes('dom.problemRowsClose.addEventListener("click", closeProblemView);'));
  for (const [id, action] of [["problemRowsFirstPage", "first"], ["problemRowsPrevPage", "prev"], ["problemRowsNextPage", "next"], ["problemRowsLastPage", "last"]]) {
    assert.ok(script.includes(`dom.${id}.addEventListener("click", () => goToProblemRowsPage("${action}"));`), id);
  }
  // The placeholder buttons keep their own handler, untouched.
  assert.ok(script.includes('dom.placeholderDetails.addEventListener("click", handlePlaceholderClick);'));
});

test("without numeric fields the viewer still lists its category again or closes", async () => {
  // renderQuality() returns early when there is no numeric field: the viewer must refresh before that.
  const csv = `城市,备注\r\n${Array.from({ length: 120 }, (_, index) => `${PREVIEW_CITIES[index % 3]},${index % 2 ? "" : index % 4 ? "N/A" : `说明${index}`}`).join("\r\n")}\r\n`;
  const scope = await importCsvFile(csv, "categories.csv");
  assert.match(scope.elements.get("outlierTable").innerHTML, /未识别到数字列/);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")), ["category", "category"]);
  scope.evaluate('openProblemView({ kind: "missing", field: "备注" })');
  scope.evaluate('goToProblemRowsPage("next")');
  assert.equal(viewerState(scope).summary, "共 60 行，第 2 / 2 页");

  scope.evaluate('confirmPlaceholder("备注", "N/A")');
  assert.equal(viewerState(scope).summary, "共 90 行，第 1 / 2 页");
  scope.evaluate('goToProblemRowsPage("next")');
  scope.evaluate('undoPlaceholderConfirmation("备注", "N/A")');
  assert.equal(viewerState(scope).summary, "共 60 行，第 1 / 2 页");

  // Ignoring 备注 drops its pending N/A entry, so that category closes with the note.
  scope.evaluate('openProblemView({ kind: "placeholder", field: "备注", key: "N/A" })');
  assert.equal(viewerState(scope).summary, "共 30 行，第 1 / 1 页");
  scope.evaluate('changeFieldType("备注", "ignore")');
  assert.equal(viewerState(scope).hidden, true);
  assert.equal(viewerState(scope).message, "这一类已经没有问题行。");
});

test("closing the viewer gives focus back to the 查看 button that opened it", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  const document = orders.context.document;
  const fakeButton = (index, connected = true) => ({
    dataset: { problemIndex: String(index) },
    isConnected: connected,
    focus() { document.activeElement = this; }
  });
  document.activeElement = null;
  const opener = fakeButton(0);
  put(orders.context, "__opener", opener);
  orders.evaluate("handleProblemViewClick({ target: { closest: () => __opener } })");
  orders.evaluate("closeProblemView()");
  assert.equal(orders.evaluate("document.activeElement === __opener"), true);

  // The opener was rendered away (a confirmation re-renders the quality page): the new
  // button of the same category takes the focus.
  const stale = fakeButton(0);
  put(orders.context, "__opener", stale);
  orders.evaluate("handleProblemViewClick({ target: { closest: () => __opener } })");
  stale.isConnected = false;
  const fresh = fakeButton(0);
  const selectors = [];
  orders.elements.get("qualitySection").querySelector = (selector) => {
    selectors.push(selector);
    return selector === 'button[data-problem-index="0"]' ? fresh : null;
  };
  orders.evaluate("closeProblemView()");
  assert.equal(document.activeElement, fresh);
  assert.deepEqual(selectors, ['button[data-problem-index="0"]']);

  // No button for the category any more: the focus stays where it was.
  document.activeElement = null;
  const gone = fakeButton(0);
  put(orders.context, "__opener", gone);
  orders.evaluate("handleProblemViewClick({ target: { closest: () => __opener } })");
  gone.isConnected = false;
  orders.elements.get("qualitySection").querySelector = () => null;
  orders.evaluate("closeProblemView()");
  assert.equal(document.activeElement, null);
  assert.equal(viewerState(orders).hidden, true);
});

const sectionItems = (scope, id) => [...scope.elements.get(id).innerHTML.matchAll(/<li>(.*?)<\/li>/gs)].map((match) => match[1]);
const sectionButtons = (scope, id) => [...scope.elements.get(id).innerHTML.matchAll(/data-problem-index="(\d+)"/g)].map((match) => Number(match[1]));
const problemCategories = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));

test("v2.8.0 page: both subsections are static, after the warnings and before the tables, with their notes", () => {
  const html = indexHtmlSource();
  const positions = ['id="parseWarningSummary"', '<div id="suspectedTotalSection" class="module-subsection row-note-section hidden">', '<div id="formulaErrorSection" class="module-subsection row-note-section hidden">', '<div class="two-column">'].map((text) => html.indexOf(text));
  assert.equal(positions.every((position) => position >= 0), true);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  assert.match(html, /<p class="section-note">这些行目前仍按普通数据参与统计，其中的数字会被重复计入求和、平均值和偏大或偏小的值的判断。<\/p>/);
  assert.match(html, /<p class="section-note">这些单元格的公式算出了错误，按空值处理（已计入空值）。整行都是错误值的行不会导入，也不在这里列出。<\/p>/);
});

test("v2.8.0 status: the sentences follow the header note, on the warning branch too, one row or many", async () => {
  const region = await importStage3Fixture("分区小计表.csv");
  assert.equal(region.elements.get("statusPanel").textContent, "分区小计表.csv 已成功载入，分析结果已生成。发现 5 行疑似合计 / 小计（第 5、8、10、14、15 行），可以在“数据质量”里设为不计入分析。");
  const errors = await importStage3Fixture("公式错误.xlsx");
  assert.equal(errors.elements.get("statusPanel").textContent, "公式错误.xlsx · 公式错误 已成功载入，分析结果已生成。发现 7 个公式错误单元格，已按空值处理，详情见“数据质量”。");
  const warned = await importCsvFile("名,额\r\nA,10\r\nB\r\nC,20\r\n合计,30\r\n");
  assert.equal(warned.elements.get("statusPanel").textContent, "CSV 已载入，但读取时有 1 处疑问，涉及 1 行。请在“数据表”里核对这几行和列数。第 5 行「合计」疑似合计行，可以在“数据质量”里设为不计入分析。");
  const many = await importCsvFile(subtotalsCsv(7));
  assert.match(many.elements.get("statusPanel").textContent, /发现 7 行疑似合计 \/ 小计（第 3、5、7、9、11 行等），可以在“数据质量”里设为不计入分析/);
  const five = await importCsvFile(subtotalsCsv(5));
  assert.match(five.elements.get("statusPanel").textContent, /发现 5 行疑似合计 \/ 小计（第 3、5、7、9、11 行），可以在“数据质量”里设为不计入分析/);
  const { context, evaluate, elements } = createScriptContext();
  put(context, "__rows", [{ 名: "A", 额: "10" }, { 名: "合计", 额: "10" }]);
  evaluate('commitTabularData(["名", "额"], __rows, "x.csv", beginImport())');
  assert.match(elements.get("statusPanel").textContent, /有一行「合计」疑似合计行/);
  put(context, "__manyRows", [{ 名: "A", 额: "10" }, { 名: "A小计", 额: "10" }, { 名: "B", 额: "20" }, { 名: "B小计", 额: "20" }]);
  evaluate('commitTabularData(["名", "额"], __manyRows, "x.csv", beginImport())');
  assert.match(elements.get("statusPanel").textContent, /发现 2 行疑似合计 \/ 小计，可以在“数据质量”里设为不计入分析/);
  const clean = await importCsvFile("名,额\r\nA,10\r\nB,20\r\n");
  assert.doesNotMatch(clean.elements.get("statusPanel").textContent, /疑似合计|公式错误/);
});

test("v2.8.0 page: the store report has one line and one button, the row opens with its label cell highlighted", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  assert.equal(store.elements.get("suspectedTotalSection").classList.contains("hidden"), false);
  const items = sectionItems(store, "suspectedTotalDetails");
  assert.deepEqual(items, ["第 33 行「合计」：销售额、成本等于第 5–32 行之和（28 行）。"]);
  const buttons = sectionButtons(store, "suspectedTotalDetails");
  assert.equal(buttons.length, 1);
  assert.deepEqual(problemCategories(store)[buttons[0]], { kind: "suspectedTotal", count: 1, unit: "row" });
  clickProblemButton(store, buttons[0]);
  assert.equal(store.elements.get("problemRowsSummary").textContent, "共 1 行，第 1 / 1 页");
  const table = store.elements.get("problemRowsTable").innerHTML;
  assert.match(table, /<tr><td><button type="button" class="data-row-button" data-data-row="28" aria-label="在数据表里看第 33 行">33<\/button><\/td><td>销售额、成本等于第 5–32 行之和（28 行）<\/td><td class="cell-problem">合计<\/td>/);
  assert.equal([...table.matchAll(/cell-problem/g)].length, 1);
  assert.equal(store.elements.get("formulaErrorSection").classList.contains("hidden"), true);
});

test("v2.8.0 page: five subtotals, one button; the note names only the columns that matched", async () => {
  const region = await importStage3Fixture("分区小计表.csv");
  const items = sectionItems(region, "suspectedTotalDetails");
  assert.equal(items.length, 5);
  assert.match(items[0], /^第 5 行「上海 小计」：销售额、成本、占比等于第 2–4 行之和（3 行）。$/);
  assert.match(items[4], /^第 15 行「/);
  assert.doesNotMatch(items[4], /占比/);
  const buttons = sectionButtons(region, "suspectedTotalDetails");
  assert.equal(buttons.length, 1);
  assert.doesNotMatch(region.elements.get("suspectedTotalDetails").innerHTML, /data-placeholder-index/);
  assert.match(region.elements.get("suspectedTotalDetails").innerHTML, /aria-label="查看疑似合计 \/ 小计行"/);
  assert.doesNotMatch(region.elements.get("suspectedTotalDetails").innerHTML, /只列出/);
  assert.deepEqual(problemCategories(region).find((item) => item.kind === "suspectedTotal"), { kind: "suspectedTotal", count: 5, unit: "row" });
  assert.equal(region.evaluate('formatProblemCategoryLabel({ kind: "suspectedTotal", count: 5 })'), "疑似合计 / 小计行（5 行）");
  clickProblemButton(region, buttons[0]);
  assert.equal(region.elements.get("problemRowsSummary").textContent, "共 5 行，第 1 / 1 页");
  assert.match(region.elements.get("problemRowsTable").innerHTML, /<td><button type="button" class="data-row-button" data-data-row="3" aria-label="在数据表里看第 5 行">5<\/button><\/td><td>销售额、成本、占比等于第 2–4 行之和（3 行）<\/td><td class="cell-problem">上海 小计<\/td>/);
  const csv = region.evaluate("buildProblemRowsCsvContent(state.problemView.list, state.fields)");
  assert.match(csv, /^文件行号,说明,门店,城市,销售额,成本,占比\r\n5,销售额、成本、占比等于第 2–4 行之和（3 行）,上海 小计,上海,369\.4,255\.9,46%/);
  assert.equal(region.evaluate('buildProblemRowsFileName({ kind: "suspectedTotal" }, new Date(2026, 10, 2))'), "分区小计表_问题行_疑似合计_20261102.csv");
  // No new pill: exactly the six of the pills assertion.
  assert.equal([...region.elements.get("qualitySummary").innerHTML.matchAll(/<span class="quality-pill/g)].length, 6);
  assert.deepEqual(problemRowCheck(region).mismatches, []);
});

test("v2.8.0 page: suspected totals list at most 20 lines, the viewer has them all", async () => {
  const exact = await importCsvFile(subtotalsCsv(20));
  assert.equal(sectionItems(exact, "suspectedTotalDetails").length, 20);
  assert.doesNotMatch(exact.elements.get("suspectedTotalDetails").innerHTML, /只列出/);

  const over = await importCsvFile(subtotalsCsv(21));
  const items = sectionItems(over, "suspectedTotalDetails");
  assert.equal(items.length, 20);
  assert.match(items[19], /^第 41 行「A19小计」/);
  assert.match(over.elements.get("suspectedTotalDetails").innerHTML, /共 21 行，只列出前 20 行。全部行请点「查看」。/);
  const buttons = sectionButtons(over, "suspectedTotalDetails");
  assert.equal(buttons.length, 1);
  clickProblemButton(over, buttons[0]);
  assert.equal(over.elements.get("problemRowsSummary").textContent, "共 21 行，第 1 / 1 页");
  assert.equal(over.evaluate("state.problemView.list.items.length"), 21);
  assert.equal(over.evaluate("SUSPECTED_TOTAL_LIST_LIMIT"), 20);

  const large = await importCsvFile(subtotalsCsv(5000));
  assert.equal(sectionItems(large, "suspectedTotalDetails").length, 20);
  assert.match(large.elements.get("suspectedTotalDetails").innerHTML, /共 5,000 行，只列出前 20 行。/);
});

test("v2.8.0 page: formula errors have one button per field and every note, the empty cell is highlighted", async () => {
  const scope = await importStage3Fixture("公式错误.xlsx");
  assert.equal(scope.elements.get("formulaErrorSection").classList.contains("hidden"), false);
  const items = sectionItems(scope, "formulaErrorDetails");
  assert.equal(items.length, 4);
  assert.match(items.join(), /「利润率」：3 个（#DIV\/0! 2 个、#REF! 1 个），第 3、5、9 行。/);
  const buttons = sectionButtons(scope, "formulaErrorDetails");
  assert.equal(buttons.length, 4);
  const categories = problemCategories(scope);
  assert.deepEqual(buttons.map((index) => [categories[index].kind, categories[index].field]), knownIssues["公式错误.xlsx"].formulaErrors.map((item) => ["formulaError", item.field]));
  assert.deepEqual(buttons.map((index) => categories[index].count), knownIssues["公式错误.xlsx"].formulaErrors.map((item) => item.count));
  assert.equal(scope.evaluate('formatProblemCategoryLabel({ kind: "formulaError", field: "备注", count: 2 })'), "公式错误 · 备注（2 个值）");
  assert.equal(scope.evaluate('formatProblemViewLabel({ kind: "formulaError", field: "备注" })'), "查看「备注」的公式错误");

  const notes = JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "missing", field: "备注" }).items.map((item) => [item.line, item.note]))'));
  assert.deepEqual(notes, [[5, "公式错误 #NULL!"], [6, "公式错误 #SPILL!"], [8, "空值"]]);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "formulaError", field: "利润率" }).items.map((item) => [item.line, item.note]))')), [[3, "公式错误 #DIV/0!"], [5, "公式错误 #REF!"], [9, "公式错误 #DIV/0!"]]);
  assert.deepEqual(problemRowCheck(scope).mismatches, []);
  clickProblemButton(scope, categories.findIndex((item) => item.kind === "formulaError" && item.field === "备注"));
  assert.equal(scope.elements.get("problemRowsSummary").textContent, "共 2 个值，第 1 / 1 页");
  assert.match(scope.elements.get("problemRowsTable").innerHTML, /<tr><td><button type="button" class="data-row-button" data-data-row="3" aria-label="在数据表里看第 5 行">5<\/button><\/td><td>公式错误 #NULL!<\/td><td>P04<\/td><td>8<\/td><td>6<\/td><td>48<\/td><td><\/td><td class="cell-problem"><\/td><\/tr>/);
  assert.equal(scope.evaluate('buildProblemRowsFileName({ kind: "formulaError", field: "利润率" }, new Date(2026, 10, 2))'), "公式错误_问题行_公式错误_利润率_20261102.csv");

  const before = scope.evaluate("JSON.stringify(state.formulaErrors)");
  scope.evaluate('changeFieldType("利润率", "ignore")');
  assert.equal(scope.evaluate("JSON.stringify(state.formulaErrors)"), before);
  assert.match(scope.elements.get("formulaErrorDetails").innerHTML, /「利润率」（这一列不检查）：3 个（#DIV\/0! 2 个、#REF! 1 个），第 3、5、9 行。/);
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.doesNotMatch(scope.elements.get("formulaErrorDetails").innerHTML, /这一列不检查/);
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
  assert.equal(evaluate('formatFormulaErrorStatus([{ count: 1000 }, { count: 500 }])'), "发现 1,500 个公式错误单元格，已按空值处理，详情见“数据质量”。");
  assert.equal(evaluate("formatFormulaErrorStatus([])"), "");
  assert.equal(evaluate("formatSuspectedTotalStatus([])"), "");
});

test("v2.8.0 problem rows: nine kinds in order, and a confirmed placeholder keeps its own note", () => {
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
  evaluate('confirmPlaceholder("备注", "N/A")');
  assert.deepEqual(JSON.parse(evaluate('JSON.stringify(listProblemRows({ kind: "missing", field: "备注" }).items.map((item) => item.note))')), ["已按空值处理", "空值", "公式错误 #REF!"]);
});

test("v2.8.0 page: labels and field names are escaped", async () => {
  const scope = await importWorkbookFile(buildErrorWorkbook([["名", "<i>额"], ["A", 1], ["B", { e: 7 }], ["<b>合计", 1]]));
  assert.match(scope.elements.get("suspectedTotalDetails").innerHTML, /「&lt;b&gt;合计」：&lt;i&gt;额等于/);
  assert.doesNotMatch(scope.elements.get("suspectedTotalDetails").innerHTML, /<b>|<i>/);
  assert.match(scope.elements.get("formulaErrorDetails").innerHTML, /「&lt;i&gt;额」：1 个/);
  assert.doesNotMatch(scope.elements.get("formulaErrorDetails").innerHTML, /<i>/);
});

test("v2.8.0 page: formula errors show without numeric fields, the totals section hides when the last numeric field goes", async () => {
  const text = await importWorkbookFile(buildErrorWorkbook([["名", "说明"], ["A", "好"], ["B", { e: 42 }], ["C", "好"]]));
  assert.equal(text.evaluate("state.qualityNumericStats.length"), 0);
  assert.equal(text.elements.get("formulaErrorSection").classList.contains("hidden"), false);
  assert.match(text.elements.get("formulaErrorDetails").innerHTML, /「说明」：1 个（#N\/A 1 个），第 3 行。/);

  const totals = await importCsvFile(totalsCsv([["名", "额"], ["A", 10], ["B", 20], ["合计", 30]]));
  const buttons = sectionButtons(totals, "suspectedTotalDetails");
  assert.equal(buttons.length, 1);
  clickProblemButton(totals, buttons[0]);
  assert.equal(totals.evaluate("state.problemView.category.kind"), "suspectedTotal");
  totals.evaluate('changeFieldType("额", "category")');
  assert.equal(totals.evaluate("state.qualityNumericStats.length"), 0);
  assert.equal(totals.elements.get("suspectedTotalSection").classList.contains("hidden"), true);
  assert.equal(totals.elements.get("suspectedTotalDetails").innerHTML, "");
  assert.equal(totals.evaluate('listProblemRows({ kind: "suspectedTotal" })'), null);
  assert.equal(totals.evaluate("state.problemView"), null);
  assert.equal(totals.elements.get("problemRowsMessage").textContent, "这一类已经没有问题行。");
  totals.evaluate("restoreAutomaticFieldTypes()");
  assert.equal(totals.elements.get("suspectedTotalSection").classList.contains("hidden"), false);
  assert.equal(sectionItems(totals, "suspectedTotalDetails").length, 1);
});

test("v2.8.0 page: the sections follow field configuration and confirmations, the status bar stays", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  const status = store.elements.get("statusPanel").textContent;
  store.evaluate('changeFieldType("销售额", "category")');
  assert.deepEqual(sectionItems(store, "suspectedTotalDetails"), ["第 33 行「合计」：成本等于第 5–32 行之和（28 行）。"]);
  assert.equal(store.elements.get("statusPanel").textContent, status);

  const placeholder = await importCsvFile(totalsCsv([["名", "额"], ["A", 10], ["B", "N/A"], ["C", "N/A"], ["D", 20], ["合计", 30]]));
  assert.equal(placeholder.elements.get("suspectedTotalSection").classList.contains("hidden"), true);
  placeholder.evaluate('confirmPlaceholder("额", "N/A")');
  assert.equal(placeholder.elements.get("suspectedTotalSection").classList.contains("hidden"), false);
  placeholder.evaluate('undoPlaceholderConfirmation("额", "N/A")');
  assert.equal(placeholder.elements.get("suspectedTotalSection").classList.contains("hidden"), true);
});

test("v2.8.0 state: a later commit and resetAnalysisState() empty both sections", async () => {
  const scope = await importStage3Fixture("公式错误.xlsx");
  put(scope.context, "__cityRows", [{ 城市: "上海" }]);
  // The same import id, so resetAnalysisState() in beginImport() cannot hide a commit that keeps them.
  scope.evaluate('commitTabularData(["城市"], __cityRows, "later.csv", state.activeImportId)');
  assert.equal(scope.elements.get("formulaErrorSection").classList.contains("hidden"), true);
  assert.equal(scope.elements.get("formulaErrorDetails").innerHTML, "");
  const again = await importStage3Fixture("公式错误.xlsx");
  again.evaluate("resetAnalysisState()");
  assert.equal(again.elements.get("formulaErrorSection").classList.contains("hidden"), true);
  assert.equal(again.elements.get("formulaErrorDetails").innerHTML, "");
  const store = await importStage3Fixture("门店报表.xlsx");
  store.evaluate("resetAnalysisState()");
  assert.equal(store.elements.get("suspectedTotalSection").classList.contains("hidden"), true);
  assert.equal(store.elements.get("suspectedTotalDetails").innerHTML, "");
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
  // v3.4.0: only the counted cells; the main writing's rows (区域 line 2 「华东」, 18 「HD」,
  // 22 「上海 浦东」; 客户 line 2 「ABC公司」) are not listed, unless the cell has edge spaces.
  assert.deepEqual(problemLinesOf(writing, "lookAlike", "区域"), [5, 6, 7, 20, 21, 24]);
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
    [24, "第 3 组（中间空格多少，主写法是「上海 浦东」）：「上海␣␣浦东」"]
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

// v3.4.0 (A): a look-alike group's main writing is its most frequent trimmed writing and is not
// counted; a tie leaves the group without one and every writing counts. Edge spaces and cells of
// nothing but invisible characters count as before, the main writing's cells with edge spaces too.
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

test("v2.9.0 problem rows: order of the categories, labels, buttons, highlighted cells and file names", async () => {
  const writing = await importStage3Fixture("写法不一致.csv");
  const kinds = JSON.parse(writing.evaluate("JSON.stringify(state.problemCategories.map((item) => item.kind))"));
  assert.deepEqual(kinds.filter((kind, index) => kind !== kinds[index - 1]), ["missing", "conversion", "dateStyle", "idDuplicate", "lookAlike", "placeholder"]);
  const buttons = problemButtons(writing).filter((button) => ["dateStyleDetails", "lookAlikeDetails"].includes(button.container));
  assert.deepEqual(buttons.map((button) => button.label), ["查看「下单日期」不是主写法的行", "查看「商品编号」写法不一样的行", "查看「区域」写法不一样的行", "查看「客户」写法不一样的行"]);
  assert.ok(buttons.every((button) => button.dataAttributes.join() === "data-problem-index"));
  clickProblemButton(writing, buttons[2].index);
  assert.deepEqual(sameCategory(openCategory(writing)), sameCategory(categoryAt(writing, buttons[2].index)));
  assert.equal(openCategory(writing).field, "区域");
  assert.equal(writing.elements.get("problemRowsSummary").textContent, "共 6 行，第 1 / 1 页");
  assert.equal((writing.elements.get("problemRowsTable").innerHTML.match(/<td class="cell-problem">/g) || []).length, 6);
  assert.match(writing.elements.get("problemRowsTable").innerHTML, /<td class="cell-problem">华东<\/td>/);
  clickProblemButton(writing, buttons[0].index);
  assert.equal(writing.elements.get("problemRowsSummary").textContent, "共 6 个值，第 1 / 1 页");
  assert.equal((writing.elements.get("problemRowsTable").innerHTML.match(/<td class="cell-problem">/g) || []).length, 6);
  assert.equal(writing.evaluate('formatProblemCategoryLabel(state.problemCategories.find((item) => item.kind === "dateStyle"))'), "日期写法 · 下单日期（6 个值）");
  assert.equal(writing.evaluate('formatProblemCategoryLabel(state.problemCategories.find((item) => item.kind === "lookAlike" && item.field === "区域"))'), "写法不一样 · 区域（6 行）");
  assert.equal(writing.evaluate('buildProblemRowsFileName({ kind: "dateStyle", field: "下单日期" }, new Date(2026, 10, 5))'), "写法不一致_问题行_日期写法_下单日期_20261105.csv");
  assert.equal(writing.evaluate('buildProblemRowsFileName({ kind: "lookAlike", field: "区域" }, new Date(2026, 10, 5))'), "写法不一致_问题行_写法不一样_区域_20261105.csv");
  // Exported cells keep the original value, whitespace included.
  const content = writing.evaluate('buildProblemRowsCsvContent(listProblemRows({ kind: "lookAlike", field: "区域" }), state.fields)');
  assert.ok(content.includes(',"华东 ",'));
  assert.ok(content.includes(",\u3000华东,"));
  assert.ok(content.includes(",华东\u200B,"));
});

test("v2.9.0 the viewer follows the field configuration, and constant columns have no category", async () => {
  const roster = await importStage3Fixture("花名册.xlsx");
  const [button] = problemButtons(roster).filter((item) => item.container === "dateStyleDetails");
  clickProblemButton(roster, button.index);
  assert.equal(viewerState(roster).hidden, false);
  setFieldType(roster, "入职日期", "category");
  assert.equal(viewerState(roster).hidden, true);
  assert.equal(viewerState(roster).message, "这一类已经没有问题行。");
  const errors = await importStage3Fixture("公式错误.xlsx");
  assert.equal(errors.evaluate('state.problemCategories.some((item) => item.kind === "constantField")'), false);
  assert.doesNotMatch(errors.elements.get("constantFieldDetails").innerHTML, /<button/);
  assert.match(errors.elements.get("constantFieldDetails").innerHTML, /另有 3 行是空值/);
});

test("v2.9.0 the three sections render without a numeric field, escape data and hide when empty", () => {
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
  assert.match(scope.elements.get("dateStyleDetails").innerHTML, /「&lt;s&gt;日期&lt;\/s&gt;」/);
  assert.match(scope.elements.get("outlierTable").innerHTML, /未识别到数字列/);
  for (const [section, details] of [["dateStyleSection", "dateStyleDetails"], ["constantFieldSection", "constantFieldDetails"], ["lookAlikeSection", "lookAlikeDetails"]]) {
    assert.equal(scope.elements.get(section).classList.contains("hidden"), false, section);
    assert.doesNotMatch(scope.elements.get(details).innerHTML, /<b>|<i>|<u>|<B>|<s>/, details);
  }
  assert.match(scope.elements.get("lookAlikeDetails").innerHTML, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(scope.elements.get("lookAlikeDetails").innerHTML, /data-problem-index="\d+"/);
  assert.doesNotMatch(scope.elements.get("lookAlikeDetails").innerHTML + scope.elements.get("dateStyleDetails").innerHTML, /data-placeholder-index/);
  const clean = createScriptContext();
  commitRows(clean, ["城市"], [{ 城市: "上海" }, { 城市: "北京" }], "clean.csv");
  for (const section of ["dateStyleSection", "constantFieldSection", "lookAlikeSection"]) assert.equal(clean.elements.get(section).classList.contains("hidden"), true, section);
  // Rendered again from the current state, and emptied by a reset.
  const scopeHtml = scope.elements.get("dateStyleDetails").innerHTML;
  assert.notEqual(scopeHtml, "");
  scope.evaluate("resetAnalysisState()");
  assert.equal(scope.elements.get("dateStyleDetails").innerHTML, "");
  assert.equal(scope.elements.get("dateStyleSection").classList.contains("hidden"), true);
  assert.equal(scope.elements.get("lookAlikeDetails").innerHTML, "");
  assert.equal(scope.elements.get("constantFieldDetails").innerHTML, "");
});

test("v2.9.0 the sections are static, in place and change neither the pills nor the status", async () => {
  const html = indexHtmlSource();
  const positions = ['id="numericLookingSection"', 'id="dateStyleSection"', 'id="constantFieldSection"', 'id="lookAlikeSection"', 'id="placeholderDetails"'].map((id) => html.indexOf(id));
  assert.ok(positions.every((position, index) => position >= 0 && (index === 0 || position > positions[index - 1])), positions.join());
  const writing = await importStage3Fixture("写法不一致.csv");
  assert.equal((writing.elements.get("qualitySummary").innerHTML.match(/class="quality-pill/g) || []).length, 6);
  assert.equal(writing.elements.get("statusPanel").textContent, "写法不一致.csv 已成功载入，分析结果已生成。");
});

test("v3.0.0 quality: only notes of more than one sentence keep their paragraph and get a 展开 button after it", () => {
  const html = indexHtmlSource();
  const quality = html.slice(html.indexOf('<section id="qualitySection"'), html.indexOf('<section id="statisticsSection"'));
  const notes = [...quality.matchAll(/<p class="section-note">([^<]*)<\/p>(\s*<button type="button" class="text-button note-toggle" aria-expanded="false">展开<\/button>)?/g)];
  const sentences = notes.map((match) => (match[1].match(/。/g) || []).length);
  // v3.0.0 look2: the module's own one-sentence note became the aside next to the title.
  assert.deepEqual(sentences, [1, 2, 1, 2, 3, 3]);
  // A single sentence shows whole and has no button.
  assert.deepEqual(notes.map((match) => Boolean(match[2])), sentences.map((count) => count > 1));
  assert.equal((quality.match(/class="text-button note-toggle"/g) || []).length, 4);
  // script.js marks the notes before a button; only those are cut to one line.
  assert.match(repoFile("script.js"), /document\.querySelectorAll\("\.note-toggle"\)\.forEach\(\(button\) => button\.previousElementSibling\.classList\.add\("is-clamped"\)\)/);
  assert.match(repoFile("style.css"), /#qualitySection \.section-note\.is-clamped:not\(\.is-expanded\) \{[^}]*white-space: nowrap;/);
  assert.match(quality, /<div id="placeholderSection" class="module-subsection">\s*<h3 class="subsection-title">像是空值的写法<\/h3>/);
  assert.equal((repoFile("script.js").match(/dom\.qualitySection\.addEventListener\("click", toggleSectionNote\)/g) || []).length, 1);
});

test("v3.0.0 quality: 展开 / 收起 opens the note before it and says so", () => {
  const scope = createScriptContext();
  const classes = new Set();
  const note = { classList: { toggle(name, force) { if (force) classes.add(name); else classes.delete(name); }, contains: (name) => classes.has(name) } };
  const attributes = { "aria-expanded": "false" };
  const button = { textContent: "展开", previousElementSibling: note, getAttribute: (name) => attributes[name], setAttribute: (name, value) => { attributes[name] = String(value); } };
  put(scope.context, "__noteEvent", { target: { closest: (selector) => (selector === ".note-toggle" ? button : null) } });
  scope.evaluate("toggleSectionNote(__noteEvent)");
  assert.deepEqual([classes.has("is-expanded"), attributes["aria-expanded"], button.textContent], [true, "true", "收起"]);
  scope.evaluate("toggleSectionNote(__noteEvent)");
  assert.deepEqual([classes.has("is-expanded"), attributes["aria-expanded"], button.textContent], [false, "false", "展开"]);
  // Clicks elsewhere do nothing.
  put(scope.context, "__otherEvent", { target: { closest: () => null } });
  scope.evaluate("toggleSectionNote(__otherEvent)");
});

// ---- v3.1.0 commit 1: what treating a value as empty changed ----
// The messages say the counts before and after, that no row went, and why the statistics
// stay.

const ID_WITH_NA = ["N/A", "N/A", "N/A", ...Array.from({ length: 11 }, (_, index) => `D${100 + index}`)];

test("v3.1.0 empty values: a numeric field says the counts, that no row went and that the statistics stay", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.equal(placeholderMessage(orders), "已把「金额」的 1 个「N/A」按空值处理：空值 0 → 1，认不出 1 → 0。只是把这 1 格当作空，这一行没有删，其他字段照常参与分析，所以行数还是 42。平均值等统计不变，因为「N/A」本来就没有算进去。");
  orders.evaluate('undoPlaceholderConfirmation("金额", "N/A")');
  assert.equal(placeholderMessage(orders), "已撤销「金额」的「N/A」：空值 1 → 0，认不出 0 → 1。这 1 格重新按原来的文字处理，行数还是 42。");
});

test("v3.1.0 empty values: a date field says the trend by date stays, not the average", async () => {
  const dates = await importStage3Fixture("订单表.csv");
  dates.evaluate('confirmPlaceholder("下单日期", "—")');
  assert.equal(placeholderMessage(dates), "已把「下单日期」的 1 个「—」按空值处理：空值 0 → 1，认不出 1 → 0。只是把这 1 格当作空，这一行没有删，其他字段照常参与分析，所以行数还是 30。日期的统计不变，因为「—」本来就没有算进去。");
  assert.doesNotMatch(placeholderMessage(dates), /平均值/);
});

test("v3.1.0 empty values: a category field loses the class, and the count is every cell the spelling covers", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate('confirmPlaceholder("销售代表", "—")');
  assert.equal(placeholderMessage(orders), "已把「销售代表」的 1 个「—」按空值处理：空值 1 → 2，文字统计里不再有「—」这一类。只是把这 1 格当作空，这一行没有删，其他字段照常参与分析，所以行数还是 42。");
  orders.evaluate('undoPlaceholderConfirmation("销售代表", "—")');
  assert.equal(placeholderMessage(orders), "已撤销「销售代表」的「—」：空值 2 → 1，文字统计里重新有「—」这一类。这 1 格重新按原来的文字处理，行数还是 42。");
  const mixed = await importStage3Fixture("写法不一致.csv");
  mixed.evaluate('confirmPlaceholder("客户", "N/A")');
  assert.equal(placeholderMessage(mixed), "已把「客户」的 2 个「N/A」按空值处理：空值 1 → 3，文字统计里不再有「N/A」这一类。只是把这 2 格当作空，这些行没有删，其他字段照常参与分析，所以行数还是 24。");
});

test("v3.1.0 empty values: an ID field says the duplicate list, a changed type says the type, an ignored field says why", () => {
  const ids = commitColumns({ 订单ID: ID_WITH_NA, 金额: ID_WITH_NA.map((_, index) => String(10 + index)) });
  ids.evaluate('confirmPlaceholder("订单ID", "N/A")');
  assert.equal(placeholderMessage(ids), "已把「订单ID」的 3 个「N/A」按空值处理：空值 0 → 3，编号重复里不再列出「N/A」。只是把这 3 格当作空，这些行没有删，其他字段照常参与分析，所以行数还是 14。");
  ids.evaluate('undoPlaceholderConfirmation("订单ID", "N/A")');
  assert.equal(placeholderMessage(ids), "已撤销「订单ID」的「N/A」：空值 3 → 0，编号重复里重新列出「N/A」。这 3 格重新按原来的文字处理，行数还是 14。");

  const amounts = commitColumns({ 金额: AMOUNT_WITH_NA });
  amounts.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.equal(placeholderMessage(amounts), "已把「金额」的 1 个「N/A」按空值处理：空值 0 → 1，认不出 0 → 1。只是把这 1 格当作空，这一行没有删，其他字段照常参与分析，所以行数还是 6。「金额」现在识别为数字（原来是文字）。");
  amounts.evaluate('undoPlaceholderConfirmation("金额", "N/A")');
  assert.equal(placeholderMessage(amounts), "已撤销「金额」的「N/A」：空值 1 → 0，认不出 1 → 0。这 1 格重新按原来的文字处理，行数还是 6。「金额」现在识别为文字（原来是数字）。");

  const notes = commitColumns({ 备注: ["N/A", "N/A", "甲", "乙", "丙", "丁"], 金额: ["1", "2", "3", "4", "5", "6"] });
  notes.evaluate('confirmPlaceholder("备注", "N/A"); changeFieldType("备注", "ignore")');
  assert.equal(notes.evaluate('undoPlaceholderConfirmation("备注", "N/A")'), true);
  assert.equal(placeholderMessage(notes), "已撤销「备注」的「N/A」。「备注」这一列不检查，撤销只影响以后改回其他类型时的结果。");
});

test("v3.1.0 empty values: treating every common spelling as empty names them, type changes first", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate("confirmAllCommonPlaceholders()");
  assert.equal(placeholderMessage(orders), "已把 2 处常见写法按空值处理（「金额」的「N/A」、「销售代表」的「—」）。只是把这些格当作空，行都没有删，所以行数还是 42。");
  // 说明 comes first in the table but keeps its type, so it is named after the two that change.
  const scope = commitColumns({
    说明: ["N/A", "甲", "乙", "丙", "丁", "戊", "己"],
    年份: YEARS_WITH_DASHES,
    金额: ["100", "200", "N/A", "约500", "300", "400", "500"]
  });
  scope.evaluate("confirmAllCommonPlaceholders()");
  assert.equal(placeholderMessage(scope), "已把 3 处常见写法按空值处理（「年份」的「—」、「金额」的「N/A」、「说明」的「N/A」）。「年份」现在识别为日期（原来是文字）；「金额」现在识别为数字（原来是文字）。只是把这些格当作空，行都没有删，所以行数还是 7。");
});

test("v3.1.0 a rebuild's message says what it did and nothing about filters", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate('changeFieldType("销售代表", "id")');
  // v4.2.0 ②: the sentence under the sidebar's list, with 改回…….
  assert.equal(typeNotice(orders), "「销售代表」改成按编号读了，已经重新检查。改回文字");
  orders.evaluate("restoreAutomaticFieldTypes()");
  assert.equal(typeNotice(orders), "1 列改回了自动认出来的类型，已经重新检查。");
  orders.evaluate('confirmPlaceholder("金额", "N/A")');
  assert.match(placeholderMessage(orders), /所以行数还是 42。平均值等统计不变，因为「N\/A」本来就没有算进去。$/);
  orders.evaluate('undoPlaceholderConfirmation("金额", "N/A")');
  assert.doesNotMatch(placeholderMessage(orders), /筛选/);
});

const v411Aside = (scope) => ["qualityAside", "qualityAsideExcluded", "qualityAsideEdited", "qualityAsideEditedExcluded"].filter((id) => !scope.elements.get(id).classList.contains("hidden"));
const v411ReportScope = (scope) => {
  const html = scope.evaluate("buildHtmlReport(buildReportData())");
  return [...html.matchAll(/<p>(数据质量部分[^<]*|The data quality part[^<]*)<\/p>/g)].map((match) => match[1]);
};

test("v4.1.0 ①: the quality page says it counts the changed table once there is a change; without one, the words of v4.0.0; the report has no such sentence", async () => {
  const html = indexHtmlSource();
  assert.match(html, /<p class="section-aside" id="qualityAside">始终按导入的原始数据算<\/p><p class="section-aside hidden" id="qualityAsideExcluded">按计入分析的行算<\/p><p class="section-aside hidden" id="qualityAsideEdited">按“数据表”里改过的表算<\/p><p class="section-aside hidden" id="qualityAsideEditedExcluded">按“数据表”里改过的表、计入分析的行算<\/p>/);
  const orders = await importCsvFile(readExampleCsv("sample-orders.csv"), "sample-orders.csv");
  orders.evaluate("showModule('qualitySection')");
  // 1. Nothing changed, nothing left out.
  assert.deepEqual(v411Aside(orders), ["qualityAside"]);
  assert.deepEqual(v411ReportScope(orders), []);
  // 2. Rows left out only.
  orders.evaluate('setRowExclusion("duplicateRows", true)');
  assert.deepEqual(v411Aside(orders), ["qualityAsideExcluded"]);
  assert.deepEqual(v411ReportScope(orders), []);
  // 3. Both.
  orders.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "地区", value: "华北" }] })');
  assert.deepEqual(v411Aside(orders), ["qualityAsideEditedExcluded"]);
  assert.deepEqual(v411ReportScope(orders), []);
  // 4. A change only; undone, the words of v4.0.0 again.
  orders.evaluate('setRowExclusion("duplicateRows", false)');
  assert.deepEqual(v411Aside(orders), ["qualityAsideEdited"]);
  assert.deepEqual(v411ReportScope(orders), []);
  orders.evaluate("undoTableStep()");
  assert.deepEqual(v411Aside(orders), ["qualityAside"]);
  assert.deepEqual(v411ReportScope(orders), []);
  // A deleted row is a change, and it is left out of the checks too.
  orders.evaluate('applyTableStep({ kind: "deleteRows", rows: [3] })');
  assert.deepEqual(v411Aside(orders), ["qualityAsideEditedExcluded"]);
  // English.
  const english = await importCsvInLanguage(readExampleCsv("sample-orders-en.csv"), "sample-orders-en.csv", "en");
  english.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "Region", value: "North" }] })');
  assert.deepEqual(v411ReportScope(english), []);
  english.evaluate('setRowExclusion("duplicateRows", true)');
  assert.deepEqual(v411ReportScope(english), []);
  const words = JSON.parse(english.evaluate('JSON.stringify([I18N_EN["quality.asideEdited"], I18N_EN["quality.asideEditedExcluded"]])'));
  assert.deepEqual(words, ["Based on the table as changed in Table", "Based on the table as changed in Table, rows in analysis only"]);
});

// The 在哪些行 of a quality table or line: [file rows shown, more, the category index, the rows' indexes].
const v411Lines = (fragment) => {
  const buttons = [...fragment.matchAll(/<button type="button" class="problem-line-button" data-problem-line="(\d+)" data-data-row="(\d+)" aria-label="([^"]+)">(\d+)<\/button>/g)];
  return { lines: buttons.map((match) => Number(match[4])), categories: [...new Set(buttons.map((match) => Number(match[1])))], indexes: buttons.map((match) => Number(match[2])), labels: buttons.map((match) => match[3]), more: /行等|and more/.test(fragment) };
};

test("v4.1.0 ①: the blanks and the high or low values tables have a 在哪些行 column, the date and writing lines name their rows; each row opens the data area there", async () => {
  for (const file of ["tests/fixtures/checkup/messy.csv", "examples/sample-orders.csv", "tests/fixtures/checkup/messy-en.csv"]) {
    const scope = await importRepoFile(file, { language: "zh" });
    const categories = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));
    const firstRows = (category) => JSON.parse(scope.evaluate(`JSON.stringify((() => { const list = listProblemRows(${JSON.stringify(category)}); const items = list.items.filter((item) => item.index !== null).slice().sort((a, b) => a.index - b.index); return { lines: items.slice(0, 3).map((item) => item.line), indexes: items.slice(0, 3).map((item) => item.index), more: new Set(items.map((item) => item.index)).size > 3 }; })())`));
    const check = (fragment, category, where) => {
      const expected = firstRows(category);
      const got = v411Lines(fragment);
      assert.deepEqual([got.lines, got.indexes, got.more], [expected.lines, expected.indexes, expected.more], `${file} ${where}`);
      assert.deepEqual(got.categories, [categories.findIndex((item) => item.kind === category.kind && item.field === category.field)], `${file} ${where}`);
      got.lines.forEach((line, at) => assert.equal(got.labels[at], `在数据表里看第 ${line} 行`));
      return got;
    };
    const quality = scope.elements.get("qualityTable").innerHTML;
    assert.match(quality, /<th>空值在哪些行<\/th>\s*<th>查看<\/th>/);
    let shown = 0;
    for (const row of quality.split("<tr>").slice(2)) {
      const field = row.match(/<td>([^<]*)<\/td>/)[1];
      const missing = Number(row.match(/<td class="num">([\d,]+)<\/td>/)[1].replace(/,/g, ""));
      const cell = row.match(/<td class="problem-lines">(.*?)<\/td>/s)[1];
      if (!missing) {
        assert.equal(cell, '<span class="problem-view-none">无</span>');
        continue;
      }
      const got = check(cell, { kind: "missing", field }, `blanks ${field}`);
      assert.equal(cell.startsWith("第 "), true);
      shown += got.lines.length;
    }
    assert.ok(shown > 0, file);
    const outliers = scope.elements.get("outlierTable").innerHTML;
    if (!outliers.includes("is-empty")) {
      assert.match(outliers, /<th>在哪些行<\/th>\s*<th>查看<\/th>/);
      const statFields = JSON.parse(scope.evaluate("JSON.stringify(getQualityNumericStats().map((stat) => stat.field))"));
      for (const [at, row] of outliers.split("<tr>").slice(2).entries()) {
        const field = statFields[at];
        const cell = row.match(/<td class="problem-lines">(.*?)<\/td>/s)[1];
        const count = Number(row.match(/<td class="num">([\d,]+)<\/td>/)[1].replace(/,/g, ""));
        if (count) check(cell, { kind: "outlier", field }, `outliers ${field}`);
        else assert.equal(cell, '<span class="problem-view-none">无</span>');
      }
    }
    for (const [id, kind] of [["dateStyleDetails", "dateStyle"], ["lookAlikeDetails", "lookAlike"]]) {
      const items = [...scope.elements.get(id).innerHTML.matchAll(/<li>(.*?)<\/li>/gs)].map((match) => match[1]);
      const fields = JSON.parse(scope.evaluate(`JSON.stringify(qualityOf(${JSON.stringify(kind === "dateStyle" ? "dateStyles" : "lookAlikes")}).map((item) => item.field))`));
      assert.equal(items.length, fields.length);
      items.forEach((item, at) => {
        const lines = item.match(/<span class="problem-lines">(.*?)<\/span>/s);
        assert.ok(lines, `${file} ${kind}`);
        check(lines[1], { kind, field: fields[at] }, `${kind} ${fields[at]}`);
        // The rows come after the sentence and before 查看.
        assertInOrder(item, ['<span class="problem-lines">', 'class="secondary-button problem-view-button"']);
      });
    }
  }
  // A row number opens the data area at that row, with the category of its line.
  const orders = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  const quality = orders.elements.get("qualityTable").innerHTML;
  const button = quality.match(/<button type="button" class="problem-line-button" data-problem-line="(\d+)" data-data-row="(\d+)"/);
  orders.evaluate(`handleProblemViewClick({ target: { closest: (selector) => selector === "button[data-problem-line]" ? { dataset: { problemLine: "${button[1]}", dataRow: "${button[2]}" } } : null } })`);
  const jump = jumpState(orders);
  const category = JSON.parse(orders.evaluate(`JSON.stringify(state.problemCategories[${button[1]}])`));
  assert.deepEqual([jump.category.kind, jump.category.field, jump.category.key], [category.kind, category.field, category.key]);
  assert.equal(jump.items[jump.position].index, Number(button[2]));
  assert.equal(orders.evaluate("document.body.dataset.module"), "dataSection");
  // English: rows 30, 61, 122 and more.
  const english = await importRepoFile("tests/fixtures/checkup/messy-en.csv", { language: "en" });
  const cell = english.elements.get("qualityTable").innerHTML.match(/<td class="problem-lines">(Rows? [^]*?)<\/td>/);
  assert.ok(cell, "an English row list");
  assert.match(cell[1], /^Rows? <button[^]*<\/button>(?:, <button[^]*<\/button>)*(?: and more)?$/);
  assert.match(cell[1], /aria-label="Show row \d+ in the table"/);
});

test("v4.1.0 ①: the rows of a quality line are read from what the import keeps: no cell read again, no note written; rows left out are not named", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  const calls = { dateStyleOf: 0, forEachDateStyle: 0, problemRowItem: 0, readFieldWritings: 0, scanCheckupOutlierRows: 0 };
  Object.keys(calls).forEach((name) => {
    const original = scope.context[name];
    scope.context[name] = function counting(...args) { calls[name] += 1; return original.apply(this, args); };
  });
  scope.evaluate("renderQuality()");
  assert.deepEqual(calls, { dateStyleOf: 0, forEachDateStyle: 0, problemRowItem: 0, readFieldWritings: 0, scanCheckupOutlierRows: 0 });
  // Every line with rows: the first three of listProblemRows() in file order, with and without rows left out.
  const compare = (where) => {
    const result = JSON.parse(scope.evaluate(`JSON.stringify(state.problemCategories.filter((category) => ["missing", "outlier", "dateStyle", "lookAlike"].includes(category.kind)).map((category) => {
      const items = listProblemRows(category).items.map((item) => item.index).sort((a, b) => a - b);
      return [category.kind, category.field, listProblemFirstRows(category, 3), { indexes: items.slice(0, 3), more: items.length > 3 }];
    }))`));
    assert.ok(result.length >= 4, where);
    assert.deepEqual(new Set(result.map((item) => item[0])).size, 4, where);
    result.forEach(([kind, field, got, expected]) => assert.deepEqual(got, expected, `${where} ${kind} ${field}`));
    return result;
  };
  compare("whole file");
  scope.evaluate(`["suspectedTotal", "duplicateRows"].forEach((kind) => handleExclusionClick({ target: { closest: () => ({ dataset: { exclusionKind: kind, exclusionOn: "true" } }) } }))`);
  const excluded = JSON.parse(scope.evaluate("JSON.stringify([...getQualityLayer().excluded])"));
  assert.ok(excluded.length > 0);
  compare("rows left out").forEach(([kind, field, got]) => got.indexes.forEach((index) => assert.equal(excluded.includes(index), false, `${kind} ${field}`)));
  // A repeated row among the first ones of a date line and a high-or-low line: left out, it is not named,
  // and the next one is.
  const lines = ["日期,金额,备注", "2025/01/02,99999,x", "2025/01/02,99999,x"];
  for (let day = 3; day <= 28; day += 1) lines.push(`2025-01-${String(day).padStart(2, "0")},${10 + (day % 7)},n${day}`);
  lines.push("2025/02/01,88888,y", "2025/02/02,77777,z", "2025/02/03,66666,w");
  const table = await importCsvFile(lines.join("\r\n") + "\r\n", "first-rows.csv");
  const firstOf = (kind, field) => JSON.parse(table.evaluate(`JSON.stringify(listProblemFirstRows({ kind: "${kind}", field: "${field}" }, 3))`));
  assert.deepEqual([firstOf("dateStyle", "日期"), firstOf("outlier", "金额")], [{ indexes: [0, 1, 28], more: true }, { indexes: [0, 1, 28], more: true }]);
  table.evaluate(`handleExclusionClick({ target: { closest: () => ({ dataset: { exclusionKind: "duplicateRows", exclusionOn: "true" } }) } })`);
  assert.deepEqual(JSON.parse(table.evaluate("JSON.stringify([...getQualityLayer().excluded])")), [1]);
  assert.deepEqual([firstOf("dateStyle", "日期"), firstOf("outlier", "金额")], [{ indexes: [0, 28, 29], more: true }, { indexes: [0, 28, 29], more: true }]);
  assert.match(table.elements.get("outlierTable").innerHTML, /<td class="problem-lines">第 <button[^>]*data-data-row="0"[^>]*>2<\/button>、<button[^>]*data-data-row="28"[^>]*>30<\/button>、<button[^>]*data-data-row="29"[^>]*>31<\/button> 行等<\/td>/);
});

test("v4.1.0 ①b: the blanks table's column is 空值在哪些行 (Blank in rows), the high or low values table's 在哪些行 (In rows)", async () => {
  for (const [file, language, blanks, values] of [["tests/fixtures/checkup/messy.csv", "zh", "空值在哪些行", "在哪些行"], ["tests/fixtures/checkup/messy-en.csv", "en", "Blank in rows", "In rows"]]) {
    const scope = await importRepoFile(file, { language });
    const quality = scope.elements.get("qualityTable").innerHTML;
    const outliers = scope.elements.get("outlierTable").innerHTML;
    assert.equal(quality.match(/<th>([^<]*)<\/th>\s*<th>(?:查看|View)<\/th>/)[1], blanks, file);
    assert.equal(outliers.match(/<th>([^<]*)<\/th>\s*<th>(?:查看|View)<\/th>/)[1], values, file);
    // One header each, the old English one in neither.
    assert.equal([...quality.matchAll(/<th[ >]/g)].length, 7);
    assert.equal([...outliers.matchAll(/<th[ >]/g)].length, 6);
    assert.doesNotMatch(quality + outliers, /<th>Rows<\/th>/);
  }
});
