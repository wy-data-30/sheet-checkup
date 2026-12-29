// 外壳：首页、导航、侧栏、状态栏、外观、打印、去掉的功能。
const {
  APP_SCRIPT_FILES, APP_PAGE_FILES, readAppPages,
  test, assert, path, createScriptContext, fs, crypto, indexHtmlSource, put, openStatistics, statisticsCard,
  statisticsText, readExampleCsv, commitRows, assertInOrder, reportOf, importStage3Fixture, importCsvFile,
  idDuplicates, placeholderEntries, STAGE3_IMPORT_FILES, EXAMPLE_CSV_FILES, problemRowCheck, REPO_ROOT, repoFile,
  domKeys, setFieldType, standardizeCheckOf, standardizedCounts, standardizedCellCount, SAMPLE_ORDERS,
  sampleOrdersLfText, sampleOrdersFigures, reportPart, reportHints,
  clickSampleButton, sampleOrdersFetchedText, sampleOrdersSnapshot, sampleOrdersLines, HAN_SPACE_HAN,
  findOldInterfaceWords, commitGuardRows, sidebarItems, cssRule, RENAME_REPO_URL, findOldProductWords, textOf,
  htmlText, isHidden, containsNotes, importCsvInLanguage, checkupClick, switchLanguage, v404Change, v410File,
  v410Wait, v410Page, v411Drag, v411Drop, V41D_TABLE, v423Card, checkupHtml, findingsOf, CHECKUP_KIND_ORDER
} = require("./helpers.cjs");


// Records every Chart config so tests can read the labels and data the
// numeric distribution chart was drawn with.
function createChartContext() {
  const scope = createScriptContext();
  const configs = [];
  class FakeChart {
    constructor(canvas, config) { configs.push({ canvas, config }); }
    destroy() {}
  }
  scope.context.Chart = FakeChart;
  scope.context.window.Chart = FakeChart;
  scope.lastChart = (canvasId) => {
    const canvas = scope.context.document.getElementById(canvasId);
    const { config } = configs.filter((entry) => entry.canvas === canvas).pop();
    return { labels: [...config.data.labels], data: [...config.data.datasets[0].data] };
  };
  scope.lastDistribution = () => scope.lastChart("numericDistributionChart");
  return scope;
}

test("v2.7.0 examples: examples/ keeps only the two files the sample button loads, the other eight are test fixtures", () => {
  assert.deepEqual(fs.readdirSync(path.join(REPO_ROOT, "examples")).sort(), ["sample-orders-en.csv", "sample-orders.csv"]);
  assert.deepEqual(fs.readdirSync(path.join(REPO_ROOT, "tests", "fixtures", "examples")).sort(), [
    "orders-2025-en.csv", "orders-2025.csv", "sample-data.csv", "sample-sales.csv", "sample-students.csv", "sample-survey.csv", "sample-used-products.csv", "sample-user-behavior.csv"
  ]);
  assert.deepEqual(["examples", path.join("tests", "fixtures", "examples")].flatMap((dir) => fs.readdirSync(path.join(REPO_ROOT, dir))).sort(), [
    "orders-2025-en.csv", "orders-2025.csv", "sample-data.csv", "sample-orders-en.csv", "sample-orders.csv", "sample-sales.csv", "sample-students.csv", "sample-survey.csv", "sample-used-products.csv", "sample-user-behavior.csv"
  ]);
});
const typesOf = (scope, names) => JSON.parse(scope.evaluate("JSON.stringify(" + JSON.stringify(names) + ".map((name) => typeof globalThis[name]))"));

test("v2.7.0 workflow: the workflow status bar is gone from the page, the styles and the scripts", () => {
  const scope = createScriptContext();
  assert.doesNotMatch(indexHtmlSource(), /workflow-status|workflowStep/);
  assert.doesNotMatch(repoFile("style.css"), /workflow-|\.step-(?:number|copy|state)/);
  assert.deepEqual(typesOf(scope, ["updateWorkflowSteps"]), ["undefined"]);
  assert.deepEqual(domKeys(scope).filter((key) => key.startsWith("workflowStep")), []);
});

test("v2.7.0 quick grouping: the advanced settings block, its chart and its report fallback are gone", () => {
  const scope = createScriptContext();
  assert.doesNotMatch(indexHtmlSource(), /id="(?:metricField|groupField|aggregateMethod|customAnalysisChart|customAnalysisChartTitle)"|高级设置|快速分组/);
  assert.deepEqual(typesOf(scope, ["renderCustomAnalysisChart"]), ["undefined"]);
  assert.deepEqual(domKeys(scope).filter((key) => ["metricField", "groupField", "aggregateMethod", "customAnalysisChartTitle"].includes(key)), []);
  assert.deepEqual(["REPORT_CHART_TITLES", "REPORT_CHART_HEADING_IDS"].map((name) => scope.evaluate(`typeof ${name}`)), ["undefined", "undefined"]);
  assert.doesNotMatch(repoFile("script.js"), /dom\.(?:metricField|groupField|aggregateMethod)/);
});

test("v2.7.0 templates: templates.js, its markup, styles, startup check and report entries are gone", () => {
  const scope = createScriptContext();
  const html = indexHtmlSource();
  assert.equal(fs.existsSync(path.join(REPO_ROOT, "templates.js")), false);
  assert.doesNotMatch(html, /templates\.js|scenarioTemplate|使用分析模板|id="template[A-Z]/);
  assert.doesNotMatch(repoFile("style.css"), /\.template-/);
  assert.deepEqual(typesOf(scope, ["runTemplateAnalysis", "renderTemplateMappingForm", "resetTemplateResults", "buildTemplateFieldOptions"]), ["undefined", "undefined", "undefined", "undefined"]);
  assert.deepEqual(domKeys(scope).filter((key) => /template/i.test(key)), []);
  // The startup check names one representative function per remaining app script.
  assert.deepEqual([...repoFile("script.js").matchAll(/\["([a-z/-]+\.js)", typeof /g)].map((match) => match[1]), APP_SCRIPT_FILES.filter((file) => file !== "script.js"));
});

const conclusions = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.chartInsights)"));
test("v2.7.0 statistics helpers: the five functions only the removed features used are gone", () => {
  const scope = createScriptContext();
  assert.deepEqual(
    typesOf(scope, ["groupMetricRowsByField", "frequencyRows", "countNonMissingValues", "aggregateByCategory", "summarizeNumbers"]),
    ["undefined", "undefined", "undefined", "undefined", "undefined"]
  );
});
// ---- orders-2025.csv, the file the sample button loaded before (tests/fixtures/examples/), under the name it had ----
// Compared after dropping the CR of every CRLF: the folder has no -text rule, so a Windows
// checkout with core.autocrlf=true has CRLF while the repository and GitHub Pages have LF.
const SAMPLE_ORDERS_LF_SHA256 = "39eec2fe25c23d5ede7411b699c2aef6f1d723f877c29f40d43faa0f60d9b947";

test("v2.11.0 sample: the file holds the planned rows, title and total line", () => {
  const raw = fs.readFileSync(path.join(REPO_ROOT, "tests", "fixtures", "examples", "orders-2025.csv"));
  assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const text = sampleOrdersLfText();
  assert.equal(crypto.createHash("sha256").update(text, "utf8").digest("hex"), SAMPLE_ORDERS_LF_SHA256);
  assert.ok(text.endsWith("\n"));
  const lines = text.slice(1, -1).split("\n");
  assert.equal(lines.length, 44);
  assert.equal(lines[0], "2025年上半年销售订单明细,,,,,,,,");
  assert.equal(lines[1], "订单编号,下单日期,地区,品类,产品,客户类型,数量,金额,销售代表");
  assert.equal(lines[43], "合计,,,,,,800,123440,");
  assert.equal(lines[19], lines[20]);
});

test("v2.11.0 sample: the button fetches its file and names the import after it, like an upload", async () => {
  const script = repoFile("script.js");
  assert.match(script, /fetch\(`examples\/\$\{sampleName\}`\)/);
  assert.match(script, /const sampleName = L\("sample-orders\.csv", "sample-orders-en\.csv"\);/);
  assert.doesNotMatch(script, /sample-data\.csv/);
  assert.match(indexHtmlSource(), /<a href="examples\/sample-orders\.csv" download>下载示例 CSV<\/a>/);
  const clicked = await clickSampleButton(sampleOrdersFetchedText());
  assert.deepEqual(clicked.fetched, ["examples/sample-orders.csv"]);
  // The handler calls parseCsvText() once; the title-row retry calls it again with the same name.
  assert.deepEqual(clicked.parsedNames, [SAMPLE_ORDERS, SAMPLE_ORDERS]);
  const uploaded = await importCsvFile(readExampleCsv("orders-2025.csv"), SAMPLE_ORDERS);
  assert.equal(sampleOrdersSnapshot(clicked), sampleOrdersSnapshot(uploaded));
});

test("v2.11.0 sample: the status line, the six figures and every hint with its rows", async () => {
  const scope = await importCsvFile(readExampleCsv("orders-2025.csv"), SAMPLE_ORDERS);
  assert.equal(scope.elements.get("statusPanel").className, "status-panel success has-note");
  assert.equal(scope.elements.get("statusPanel").textContent,
    "sample-orders.csv 已成功载入，分析结果已生成。表头在第 2 行，已跳过上方 1 行：「2025年上半年销售订单明细」。第 44 行「合计」疑似合计行，可以在“数据体检”里处理。");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => [profile.field, profile.typeKey]))")), [
    ["订单编号", "id"], ["下单日期", "date"], ["地区", "category"], ["品类", "category"], ["产品", "category"],
    ["客户类型", "category"], ["数量", "numeric"], ["金额", "numeric"], ["销售代表", "category"]
  ]);
  assert.equal(sampleOrdersFigures(scope), "6 1 1 2 1 2");
  assert.deepEqual(reportHints(scope), ["totals", "units", "dateStyles", "lookAlikes"]);
  assert.equal(scope.evaluate("state.parseWarnings.length"), 0);
  assert.equal(reportPart(scope, "totals").lines.join(), "第 44 行「合计」：数量、金额等于第 3\u201343 行之和（41 行）。");
  assert.equal(reportPart(scope, "units").lines.join().replace(/&quot;/g, "\""), "「金额」：按\"元\"读取了 3 个值（5400元、900元、1050元）");
  assert.equal(reportPart(scope, "dateStyles").lines.join(),
    "「下单日期」：主写法是 文本 年-月-日 36 个（如 2025-01-03）；另有 5 行是别的写法：文本 年/月/日 3 个（如 2025/2/18）、文本 中文年月日 2 个（如 2025年4月16日）。");
  assert.equal(reportPart(scope, "lookAlikes").lines.join(), "「地区」共 2 行：首尾空格 2 格（如「华南\u2423」）。");
  assert.deepEqual(placeholderEntries(scope.evaluate), [["金额", "N/A", "common", 1, [29]], ["销售代表", "\u2014", "common", 1, [16]]]);
  assert.deepEqual(idDuplicates(scope.evaluate).map((item) => [item.field, item.values.map((value) => [value.value, value.count, value.rowNumbers])]), [["订单编号", [["SO-1018", 2, [20, 21]]]]]);
  const { names, mismatches } = problemRowCheck(scope);
  assert.deepEqual(mismatches, []);
  assert.deepEqual(names, [
    "missing / 下单日期 = 1", "missing / 地区 = 1", "missing / 品类 = 1", "missing / 产品 = 1", "missing / 客户类型 = 1", "missing / 销售代表 = 1",
    "conversion / 金额 = 1", "dateStyle / 下单日期 = 5", "outlier / 数量 = 1", "outlier / 金额 = 1", "duplicateRows = 2", "suspectedTotal = 1",
    "idDuplicate / 订单编号 = 2", "lookAlike / 地区 = 2", "placeholder / 金额 / N/A = 1", "placeholder / 销售代表 / \u2014 = 1"
  ]);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(listProblemCategories().map((category) => listProblemRows(category).items.map((item) => item.line)))")), [
    [44], [44], [44], [44], [44], [44], [29], [12, 19, 25, 36, 39], [44], [44], [20, 21], [44], [20, 21], [10, 32], [29], [16]
  ]);
});

test("v2.11.0 sample: clearing every common placeholder moves the two values to missing and keeps the total", async () => {
  const scope = await importCsvFile(readExampleCsv("orders-2025.csv"), SAMPLE_ORDERS);
  scope.evaluate("__clearCommonWritings()");
  assert.equal(sampleOrdersFigures(scope), "8 1 0 2 1 0");
  assert.equal(scope.evaluate("state.suspectedTotals.length"), 1);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(["金额", "销售代表"].map((field) => getFieldProfile(field).missingCount))')), [1, 2]);
});

test("v2.11.0 sample: the standardized check counts 11 cells, 10 once the common writings are cleared", async () => {
  const scope = await importCsvFile(readExampleCsv("orders-2025.csv"), SAMPLE_ORDERS);
  const changed = (counts) => Object.fromEntries(Object.entries(counts).filter(([, [, ...numbers]]) => numbers.some(Boolean)));
  assert.deepEqual(changed(standardizedCounts(scope)), {
    下单日期: ["date", 5, 0, 0, 0], 地区: ["text", 0, 0, 2, 0], 金额: ["number", 0, 3, 0, 1]
  });
  assert.equal(standardizedCellCount(scope), 11);
  assert.equal(standardizeCheckOf(scope).some((count) => count.orderHint), false);
  scope.evaluate("__clearCommonWritings()");
  assert.deepEqual(changed(standardizedCounts(scope)), {
    下单日期: ["date", 5, 0, 0, 0], 地区: ["text", 0, 0, 2, 0], 金额: ["number", 0, 3, 0, 0]
  });
  assert.equal(standardizedCellCount(scope), 10);
});

// The sample without its problems, built here (no clean file is committed): the hints only show
// what was put into the file. Fix values: SO-1026 is 6 earphones at 260 each (SO-1010, SO-1038);
// every other 华东 order is 张敏's.
const SAMPLE_ORDERS_FIXES = {
  title: (lines) => lines.slice(1),
  total: (lines) => lines.filter((line) => !line.startsWith("合计,")),
  duplicate: (lines) => lines.filter((line, index) => !(line.startsWith("SO-1018,") && line === lines[index - 1])),
  na: (lines) => lines.map((line) => (line.startsWith("SO-1026,") ? line.replace(",N/A,", ",1560,") : line)),
  dash: (lines) => lines.map((line) => (line.startsWith("SO-1014,") ? line.replace(/,\u2014$/, ",张敏") : line)),
  unit: (lines) => lines.map((line) => line.replace(/,(\d+)元,/, ",$1,")),
  date: (lines) => lines.map((line) => line.replace(/^(SO-\d+),(\d{4})(?:\/|年)(\d{1,2})(?:\/|月)(\d{1,2})日?,/, (match, id, year, month, day) => `${id},${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")},`)),
  space: (lines) => lines.map((line) => line.replace(/ +,/g, ","))
};

function sampleOrdersVariant(keep) {
  let lines = sampleOrdersLines();
  for (const [name, fix] of Object.entries(SAMPLE_ORDERS_FIXES)) if (name !== keep) lines = fix(lines);
  return "\uFEFF" + lines.join("\n") + "\n";
}

test("v2.11.0 sample: without its problems nothing is flagged, and each problem alone flags only itself", async () => {
  // Blanks, repeated rows, not recognized, columns with high or low values, with repeated IDs, with writings like a blank.
  const NONE = "0 0 0 0 0 0";
  const cases = {
    clean: { figures: NONE, sections: [], note: false, cells: 0 },
    title: { figures: NONE, sections: [], note: true, cells: 0 },
    total: { figures: "6 0 0 2 0 0", sections: ["totals"], note: true, cells: 0 },
    duplicate: { figures: "0 1 0 0 1 0", sections: [], note: false, cells: 0 },
    na: { figures: "0 0 1 0 0 1", sections: [], note: false, cells: 1 },
    dash: { figures: "0 0 0 0 0 1", sections: [], note: false, cells: 0 },
    unit: { figures: NONE, sections: ["units"], note: false, cells: 3 },
    date: { figures: NONE, sections: ["dateStyles"], note: false, cells: 5 },
    space: { figures: NONE, sections: ["lookAlikes"], note: false, cells: 2 }
  };
  for (const [name, expected] of Object.entries(cases)) {
    const scope = await importCsvFile(sampleOrdersVariant(name === "clean" ? null : name), SAMPLE_ORDERS);
    assert.deepEqual(sampleOrdersFigures(scope), expected.figures, name);
    assert.deepEqual(reportHints(scope), expected.sections, name);
    assert.equal(scope.elements.get("statusPanel").className.includes("has-note"), expected.note, name);
    assert.equal(scope.evaluate("state.placeholders.length"), ["na", "dash"].includes(name) ? 1 : 0, name);
    assert.equal(scope.evaluate("state.parseWarnings.length"), 0, name);
    assert.equal(standardizedCellCount(scope), expected.cells, name);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")),
      ["id", "date", "category", "category", "category", "category", "numeric", "numeric", "category"], name);
  }
  // The builder itself: each fix changes the file on its own (a fix that stops matching would
  // leave its problem in every case above), and the clean version has 40 orders and no title.
  const full = sampleOrdersLines();
  for (const [name, fix] of Object.entries(SAMPLE_ORDERS_FIXES)) assert.notDeepEqual(fix(full), full, name);
  assert.equal(sampleOrdersVariant(null).split("\n").length, 1 + 40 + 1);
});
// ---- The two samples the button loads: examples/sample-orders.csv and sample-orders-en.csv (v4.6.1) ----
// The same 40 made-up orders in both languages, with every problem a CSV can show put in, each on a row of its own.
// Compared after dropping the CR of every CRLF, like orders-2025.csv above; a change of a sample made on purpose changes its hash.
const SAMPLES = {
  zh: { file: "sample-orders.csv", sha256: "f76b16cfc2723ecaad5521379f731ab2a6ff82a99dd92c53cf225602d28a7cdb", bytes: 5170 },
  en: { file: "sample-orders-en.csv", sha256: "81b3a8952540f5707328af2f45a9e39c3bc1865432e3fe17428a35145d9ac5ec", bytes: 5076 }
};
const sampleText = (language) => readExampleCsv(SAMPLES[language].file).replace(/\r\n/g, "\n");
// Its cells by file row: rows[8] is row 8. No cell of a sample but the English date has a comma.
const sampleRows = (language) => ["", ...sampleText(language).slice(1, -1).split("\n")].map((line) => line.replace(/"([^"]*)"/g, (all, inner) => inner.replace(/,/g, "\u0001")).split(",").map((cell) => cell.replace(/\u0001/g, ",")));
const sampleCsv = (rows) => "\uFEFF" + rows.map((cells) => cells.map((cell) => (cell.includes(",") ? `"${cell}"` : cell)).join(",")).join("\n") + "\n";
const importSample = (language, text = readExampleCsv(SAMPLES[language].file)) => importCsvInLanguage(text, SAMPLES[language].file, language);

test("v4.6.1 samples: the bytes, the title, the header and the totals; nobody's phone or address; the same orders in both languages", () => {
  const tables = {};
  for (const [language, { file, sha256, bytes }] of Object.entries(SAMPLES)) {
    const raw = fs.readFileSync(path.join(REPO_ROOT, "examples", file));
    assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], file);
    const text = sampleText(language);
    assert.equal(crypto.createHash("sha256").update(text, "utf8").digest("hex"), sha256, file);
    assert.equal(Buffer.byteLength(text, "utf8"), bytes, file);
    const rows = sampleRows(language);
    tables[language] = rows;
    assert.equal(rows.length, 1 + 45, file);
    // The status line's preview of a skipped row shows the title whole.
    assert.ok(rows[1][0].length <= createScriptContext().evaluate("SKIPPED_ROW_PREVIEW_LENGTH"), file);
    // The total adds up every quantity and amount that can be read, the repeated order too, not the subtotal.
    const orders = rows.slice(3, 45).filter((cells) => /^SO-/.test(cells[0]));
    assert.equal(orders.length, 41, file);
    const sum = (column, sign) => orders.reduce((total, cells) => total + (cells[column].startsWith(sign) && Number(cells[column].slice(sign.length)) || 0), 0);
    assert.deepEqual([rows[45][7], rows[45][8]], [String(sum(7, "")), `${language === "zh" ? "¥" : "$"}${sum(8, language === "zh" ? "¥" : "$")}`], file);
    assert.deepEqual(rows[16], rows[15], file);
    // 154 is given to no carrier; 555-0100 to 555-0199 are kept for fiction; example.com belongs to nobody.
    const phone = language === "zh" ? /^1540000\d{3,4}$/ : /^\d{3}55501\d{1,2}$/;
    assert.deepEqual(orders.map((cells) => cells[3]).filter((value) => !phone.test(value)), ["\u2014"], file);
    assert.deepEqual(orders.map((cells) => cells[4]).filter((value) => !/^[a-z]+\d+@?example\.com$/.test(value)), [], file);
  }
  assert.deepEqual(tables.zh[1].concat(tables.zh[2]).filter(Boolean), ["2026年上半年订单明细", "订单编号", "下单日期", "客户", "手机", "邮箱", "城市", "产品", "数量", "金额", "折扣", "运费", "重量", "快递单号", "发货仓", "发票号"]);
  assert.deepEqual(tables.en[1].concat(tables.en[2]).filter(Boolean), ["H1 2026 shop orders", "Order ID", "Order date", "Customer", "Phone", "Email", "City", "Product", "Quantity", "Amount", "Discount", "Shipping", "Weight", "Tracking number", "Warehouse", "Invoice no."]);
  // Row by row: the same numbers, but for the amount in another currency.
  for (let row = 3; row <= 45; row += 1) {
    for (const column of [0, 7, 8, 9, 12]) {
      if (row === 14 && column === 8) continue;
      const [zh, en] = [tables.zh, tables.en].map((rows) => rows[row][column] ?? "missing");
      if (/\d/.test(zh)) assert.equal(zh.replace("¥", "$"), en, `${row} ${column}`);
    }
  }
});

test("v4.6.1 samples: the button loads the one of the language, like an upload; the line on top says what was skipped and what to look at", async () => {
  const said = {
    zh: "CSV 已载入，但读取时有 1 处疑问，涉及 1 行。请在“数据表”里核对这几行和列数。表头在第 2 行，已跳过上方 1 行：「2026年上半年订单明细」。第 45 行「合计」疑似合计行，可以在“数据体检”里处理。",
    en: "The CSV is loaded, but there is 1 reading issue in 1 row. Check those rows and the number of columns in Table. The header is on row 2; 1 row above it was skipped: “H1 2026 shop orders”. Row 45 “Total” looks like a total row; you can deal with it on Checkup."
  };
  for (const language of ["zh", "en"]) {
    const clicked = await clickSampleButton(new TextDecoder("utf-8").decode(fs.readFileSync(path.join(REPO_ROOT, "examples", SAMPLES[language].file))), language);
    assert.deepEqual(clicked.fetched, [`examples/${SAMPLES[language].file}`]);
    assert.equal(textOf(clicked, "statusPanel"), said[language]);
    assert.equal(sampleOrdersSnapshot(clicked), sampleOrdersSnapshot(await importSample(language)));
  }
});

// What 数据体检 shows: [kind, its file rows], then 其他发现 word for word.
const sampleKinds = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.checkupSummary.kinds.map((item) => [item.kind, item.rows.map((index) => getSourceRowNumber(state.rows[index]))]))"));
const SAMPLE_KINDS = [["suspectedTotal", [45]], ["duplicateRows", [15, 16]], ["conversion", [4, 14, 40]], ["cutNumber", [24]], ["placeholder", [28, 36]], ["dateStyle", [8, 26]], ["lookAlike", [6, 32]], ["parseWarnings", [44]]];

test("v4.6.1 samples: 14 rows, a card of every kind a CSV can have and a line of every other finding, the same rows in both languages", async () => {
  const findings = {
    zh: [
      "garbled: 「城市」有 1 格乱码 · 「åŒ—äº¬」能还原成「北京」",
      "mistyped: 3 格像是填错了 · 在「下单日期」「手机」「邮箱」里",
      "idDuplicate: 「订单编号」有 2 个值重复出现 · 在第 15、16、29、30 行",
      "idDuplicate: 「手机」「快递单号」有重复的值 · 就是整行重复的第 15、16 行，处理好就没有了",
      "emptyColumns: 「发票号」整列为空 · 43 行都没有填，下面的空值不算它",
      "blanks: 空值 25 个 · 最多的是「城市」3 个，其次「快递单号」3 个",
      "maybe: 「快递单号」里有 1 个「无」 · 可能就是正常内容，也可能表示没有填",
      "outliers: 偏大的值 6 个 · 在 2 列里，不一定是错误",
      "labelMismatch: 第 22 行写着合计或小计 · 数字和上面的行对不上，按普通数据算",
      "constant: 「发货仓」整列只有一个值「一号仓」 · 另有 3 行是空值",
      "numericLooking: 「运费」大多是数字，但按文本算 · 41 个值里有 31 个能读成数字",
      "unitConflict: 「重量」里有几种单位 · kg、克、斤，没有按单位读取"
    ],
    en: [
      "garbled: 1 garbled cell in “City” · “San JosÃ©” was “San José”",
      "mistyped: 3 cells may be mistyped · in “Order date”, “Phone” and “Email”",
      "idDuplicate: 2 values repeat in “Order ID” · in rows 15, 16, 29, 30",
      "idDuplicate: Values repeat in “Phone” and “Tracking number” · the duplicate rows 15, 16; gone once you deal with them",
      "emptyColumns: “Invoice no.” is blank in every row · none of the 43 rows has a value; not counted in the blanks below",
      "blanks: 25 blank cells · most in “City” (3), then “Tracking number” (3)",
      "maybe: 1 cell in “Tracking number” says “None” · may be real content, or may mean blank",
      "outliers: 6 unusually high values · in 2 columns, not necessarily wrong",
      "labelMismatch: Row 22 is labelled as a total · its numbers do not add up to the rows above, so it counts as data",
      "constant: “Warehouse” has one value only, “Main” · 3 more rows are blank",
      "numericLooking: “Shipping” is mostly numbers but counts as text · 31 of 41 values can be read as numbers",
      "unitConflict: “Weight” mixes units · kg, lb, oz, so no unit is applied"
    ]
  };
  for (const language of ["zh", "en"]) {
    const scope = await importSample(language);
    assert.equal(scope.evaluate("state.checkupSummary.rowCount"), 14, language);
    assert.deepEqual(sampleKinds(scope), SAMPLE_KINDS, language);
    // No row has two problems, and formula errors come from Excel files only.
    assert.equal(scope.evaluate("state.checkupSummary.multiRows"), 0, language);
    assert.deepEqual(CHECKUP_KIND_ORDER.filter((kind) => !SAMPLE_KINDS.some(([name]) => name === kind)), ["formulaError"]);
    assert.deepEqual(findingsOf(scope), findings[language], language);
    assert.deepEqual(problemRowCheck(scope).mismatches, [], language);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")),
      ["id", "date", "category", "id", "category", "category", "category", "numeric", "numeric", "numeric", "category", "category", "id", "category", language === "zh" ? "category" : "id"], language);
  }
  // Every kind of finding the page can write is one of them.
  const written = Object.keys(JSON.parse(createScriptContext().evaluate("JSON.stringify(Object.fromEntries(Object.keys(CHECKUP_FINDING_WORDS).map((kind) => [kind, 1])))")));
  assert.deepEqual([...new Set(findings.zh.map((line) => line.split(":")[0]))].sort(), written.sort());
});

// The samples without their problems, made here (no clean file is committed). Each takes one problem out, by its file row.
const SAMPLE_FIXES = {
  percent: (rows) => { rows[4][9] = "90%"; },
  space: (rows) => { rows[6][5] = rows[6][5].trimEnd(); },
  date: (rows) => { rows[8][1] = "2026-01-28"; rows[26][1] = "2026-04-13"; },
  phone: (rows) => { rows[10][3] += "9"; },
  garbled: (rows, zh) => { rows[12][5] = zh ? "北京" : "San José"; },
  currency: (rows, zh) => { rows[14][8] = zh ? "¥600" : "$600"; },
  mail: (rows) => { rows[18][4] = rows[18][4].replace("example", "@example"); },
  none: (rows) => { rows[20][12] = "900271964337725"; },
  cut: (rows) => { rows[24][12] = "900274119182846"; },
  blankAmount: (rows, zh) => { rows[28][8] = zh ? "¥640" : "$640"; },
  sameId: (rows) => { rows[30][0] = "SO-1026"; },
  writing: (rows, zh) => { rows[32][6] = zh ? "无线鼠标" : "Mouse"; },
  many: (rows, zh) => { rows[34][7] = "16"; rows[34][8] = zh ? "¥240" : "$240"; },
  blankPhone: (rows, zh) => { rows[36][3] = zh ? "15400002289" : "4085550122"; },
  year: (rows) => { rows[38][1] = "2026-06-02"; },
  word: (rows, zh) => { rows[40][8] = zh ? "¥480" : "$480"; },
  blank: (rows, zh) => { rows[42][5] = zh ? "广州" : "Boston"; },
  short: (rows, zh) => { rows[44].push("900288484816860", zh ? "一号仓" : "Main", ""); },
  units: (rows) => { rows.slice(3, 45).forEach((cells) => { if (cells[11] && !/kg$/.test(cells[11])) cells[11] = "1kg"; }); },
  shipping: (rows) => { rows.slice(3, 45).forEach((cells) => { if (cells[10] && !/^\d+$/.test(cells[10])) cells[10] = "10"; }); },
  constant: (rows, zh) => { rows.slice(3, 45).forEach((cells, index) => { if (cells[13] && index % 2) cells[13] = zh ? "二号仓" : "East"; }); },
  empty: (rows) => { rows.slice(3, 45).forEach((cells, index) => { if (/^SO-/.test(cells[0]) && cells.length > 14) cells[14] = `INV-${3001 + index}`; }); },
  repeated: (rows) => { rows[16] = null; },
  subtotal: (rows) => { rows[22] = null; },
  total: (rows) => { rows[45] = null; },
  title: (rows) => { rows[1] = null; }
};

function sampleVariant(language, keep) {
  const zh = language === "zh";
  const rows = sampleRows(language);
  for (const [name, fix] of Object.entries(SAMPLE_FIXES)) if (name !== keep) fix(rows, zh);
  if (keep === "total") {
    const sum = (column) => rows.slice(3, 45).filter(Boolean).reduce((total, cells) => total + Number(cells[column].replace(/^[¥$]/, "")), 0);
    rows[45][7] = String(sum(7));
    rows[45][8] = `${zh ? "¥" : "$"}${sum(8)}`;
  }
  // The whole row twice: the invoice number too.
  if (keep === "repeated") rows[16] = [...rows[15]];
  return sampleCsv(rows.slice(1).filter(Boolean));
}

test("v4.6.1 samples: without the problems nothing is said, and each problem alone brings its own card or finding only", async () => {
  // [cards, other findings]; what else a problem brings is because of it: a total row's blanks and high sums, the IDs of
  // a repeated row, the blanks of a short row.
  const cases = {
    clean: [[], []],
    percent: [["conversion"], []], space: [["lookAlike"], []], date: [["dateStyle"], []], phone: [[], ["mistyped"]], garbled: [[], ["garbled"]],
    currency: [["conversion"], []], mail: [[], ["mistyped"]], none: [[], ["maybe"]], cut: [["cutNumber"], []], blankAmount: [["placeholder"], []],
    sameId: [[], ["idDuplicate"]], writing: [["lookAlike"], []], many: [[], ["outliers"]], blankPhone: [["placeholder"], []], year: [[], ["mistyped"]],
    word: [["conversion"], []], blank: [[], ["blanks"]], short: [["parseWarnings"], ["blanks"]], units: [[], ["unitConflict"]], shipping: [[], ["numericLooking"]],
    constant: [[], ["constant"]], empty: [[], ["emptyColumns"]], repeated: [["duplicateRows"], ["idDuplicate"]], subtotal: [[], ["blanks", "outliers", "labelMismatch"]],
    total: [["suspectedTotal"], ["blanks", "outliers"]], title: [[], []]
  };
  assert.deepEqual(Object.keys(cases).slice(1).sort(), Object.keys(SAMPLE_FIXES).sort());
  for (const language of ["zh", "en"]) {
    for (const [name, expected] of Object.entries(cases)) {
      const scope = await importSample(language, sampleVariant(language, name));
      assert.deepEqual([sampleKinds(scope).map(([kind]) => kind), JSON.parse(scope.evaluate("JSON.stringify(state.checkupOthers.map((finding) => finding.kind))"))], expected, `${language} ${name}`);
      assert.equal(scope.evaluate("state.rows.length"), 40 + (["repeated", "subtotal", "total"].includes(name) ? 1 : 0), `${language} ${name}`);
    }
    // Every fix changes the file by itself.
    for (const [name, fix] of Object.entries(SAMPLE_FIXES)) {
      const rows = sampleRows(language);
      fix(rows, language === "zh");
      assert.notDeepEqual(rows, sampleRows(language), name);
    }
  }
});

// The notes of the reports: no space between two Chinese characters.
// (the constants are [中文, English] pairs; [0] is the Chinese.)
const SHARED_NOTE_NAMES = ["SUSPECTED_TOTAL_NOTE[0]", "FORMULA_ERROR_NOTE[0]", "DATE_STYLE_NOTE[0]", "CONSTANT_FIELD_NOTE[0]", "LOOK_ALIKE_NOTE[0]", "PLACEHOLDER_MAYBE_NOTE[0]", "PLACEHOLDER_DASH_NOTE[0]",
  // The totals note once they are left out, one row and several.
  "formatSuspectedTotalKeptNote(1, 1)", "formatSuspectedTotalKeptNote(2, 5)"];

function findOldWordsInElements(scope, where, hits, prefix = "") {
  for (const [id, element] of scope.elements) {
    if (prefix && !id.startsWith(prefix)) continue;
    findOldInterfaceWords(`${where} #${id}.innerHTML`, element.innerHTML, hits);
    findOldInterfaceWords(`${where} #${id}.textContent`, element.textContent, hits);
    for (const option of element.options || []) findOldInterfaceWords(`${where} #${id} option`, `${option.textContent ?? ""} ${option.label ?? ""}`, hits);
  }
}

// Import → report → every problem-row category (name, file name, notes, the bar on it) →
// 统一写法 → the common writings cleared → 统一写法 again, its step and the change list → the statistics' cards.
function findOldWordsInImport(scope, name, hits) {
  findOldWordsInElements(scope, `${name} import`, hits);
  const first = reportOf(scope);
  findOldInterfaceWords(`${name} html report`, first.html, hits);
  const categories = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));
  categories.forEach((category, index) => {
    put(scope.context, "__oldWordsCategory", category);
    findOldInterfaceWords(`${name} category ${index}`, scope.evaluate("formatProblemCategoryLabel(__oldWordsCategory)"), hits);
    findOldInterfaceWords(`${name} category ${index} file`, scope.evaluate("buildProblemRowsFileName(__oldWordsCategory, new Date(2026, 10, 12))"), hits);
    findOldInterfaceWords(`${name} category ${index} notes`, scope.evaluate("JSON.stringify(listProblemRows(__oldWordsCategory).items.map((item) => item.note))"), hits);
    scope.evaluate("openDataJump({ category: __oldWordsCategory })");
    findOldWordsInElements(scope, `${name} category ${index} bar`, hits, "dataJump");
  });
  scope.evaluate("closeDataJump(); openDataStandardize()");
  findOldWordsInElements(scope, `${name} standardize`, hits, "data");
  findOldInterfaceWords(`${name} file names`, scope.evaluate('buildCleanedFileName("csv", new Date(2026, 10, 12)) + buildCleanedFileName("changes", new Date(2026, 10, 12))'), hits);
  scope.evaluate("__clearCommonWritings()");
  // Opened again; then the step, its
  // line over the table, the list of changes and the change list's words.
  scope.evaluate("openDataStandardize()");
  findOldWordsInElements(scope, `${name} cleared`, hits);
  if (scope.evaluate("Boolean(applyDataBatch())")) {
    scope.evaluate("toggleDataChangeList(true)");
    findOldWordsInElements(scope, `${name} standardized`, hits, "data");
    findOldInterfaceWords(`${name} change list`, scope.evaluate("JSON.stringify(listEditChanges())"), hits);
    scope.evaluate("undoTableStep()");
  }
  const cleared = reportOf(scope);
  findOldInterfaceWords(`${name} cleared html report`, cleared.html, hits);

  // The statistics' cards, with the common writings cleared.
  const cards = openStatistics(scope);
  findOldInterfaceWords(`${name} statistics`, cards, hits);
  return cards.split("<article ").length - 1;
}

test("v2.12.0: old interface words no longer appear in pages, reports, file names or exported notes", async () => {
  const hits = [];
  const html = indexHtmlSource().replace(/<!--[\s\S]*?-->/g, "");
  findOldInterfaceWords("index.html", html, hits);

  const { evaluate } = createScriptContext();
  for (const name of SHARED_NOTE_NAMES) {
    if (HAN_SPACE_HAN.test(evaluate(name))) hits.push(`${name}: a space between two Chinese characters`);
  }

  let cards = 0;
  for (const fileName of STAGE3_IMPORT_FILES) cards += findOldWordsInImport(await importStage3Fixture(fileName), fileName, hits);
  for (const fileName of EXAMPLE_CSV_FILES) cards += findOldWordsInImport(await importCsvFile(readExampleCsv(fileName), fileName), fileName, hits);
  // No fixture has a parse warning or an empty custom-analysis group: a short row and a blank
  // 备注 cover 读取时有疑问 and the empty group's name.
  const warned = await importCsvFile("名,额,备注\r\nA,1,x\r\nB\r\nC,3,\r\nD,4,x\r\nE,5,y\r\n", "warned.csv");
  assert.equal(warned.evaluate("state.parseWarnings.length"), 1);
  findOldWordsInImport(warned, "warned.csv", hits);
  assert.ok(cards > 0);

  assert.deepEqual(hits.slice(0, 20), [], `${hits.length} hits`);
});

// Every one of these sentences must appear, word for word, under its
// trigger.
test("v3.0.0 guard: every empty-state sentence still appears under its trigger", () => {
  // Only text columns: no numeric, date or ID field, no placeholder.
  const words = createScriptContext();
  commitGuardRows(words, ["名称", "备注"], Array.from({ length: 20 }, (_, index) => ({ 名称: ["甲", "乙", "丙"][index % 3], 备注: index % 2 ? "x" : "y" })), "words.csv");
  assert.deepEqual(JSON.parse(words.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")), ["category", "category"]);
  assert.match(reportPart(words, "outliers").html, /未识别到数字列，暂无可用数值统计。/);
  assert.match(reportPart(words, "ids").html, />未识别到编号列。</);
  assert.match(reportPart(words, "writings").html, />没有发现像是空值的写法。</);

  // A column with nothing in it, and a text column read as dates, then as numbers: its card has that sentence only
  // (the charts' own sentences went with them).
  const blank = createScriptContext();
  commitGuardRows(blank, ["金额", "备注"], Array.from({ length: 30 }, (_, index) => ({ 金额: String(100 + index * 10), 备注: "" })), "blank.csv");
  assert.deepEqual(JSON.parse(blank.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")), ["numeric", "category"]);
  assert.equal(statisticsText(blank, "备注"), "Aa 备注 30 格都是空的");
  setFieldType(words, "备注", "date");
  assert.equal(statisticsText(words, "备注"), "日 备注 20 格都认不出：y、x");
  setFieldType(words, "备注", "numeric");
  assert.equal(statisticsText(words, "备注"), "12 备注 20 格都认不出：y、x");
  // No column left to count.
  setFieldType(words, "备注", "ignore");
  setFieldType(words, "名称", "ignore");
  assert.equal(htmlText(words, "statisticsCards"), words.evaluate("STATISTICS_LABELS.noCards[0]"));
});

// The report text of the sample, as imported, then with the total kept and the repeated row deleted, times and version blanked.
// It may change only with a change of the report made on purpose: put that change back in the text and prove the rest is byte for byte
// the same first (many files, states and both languages, not this sample alone), then change the hash.
const GUARD_REPORT_SHA256 = "f984a6a93ce355f12d43c3ef912d8743dc866ca63f8e79e47d262d957c45c79e";
test("v3.0.1 guard: the sample's report text is pinned, as imported and with the total kept and the repeated row deleted", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const version = orders.evaluate("buildReportData().version");
  const texts = [];
  const snapshot = () => {
    const report = JSON.parse(orders.evaluate("JSON.stringify(buildReportData())"));
    ["analysisTime", "analysisTimeIso", "exportTime"].forEach((key) => {
      assert.ok(key in report, key);
      report[key] = "T";
    });
    put(orders.context, "__guardReport", report);
    texts.push(orders.evaluate("buildHtmlReport(__guardReport)"));
  };
  snapshot();
  orders.evaluate('__keepTotals(); __deleteRepeats()');
  snapshot();
  const normalized = texts.join("\n----\n").split(version).join("VERSION");
  assert.ok(normalized.includes("VERSION"));
  assert.equal(crypto.createHash("sha256").update(normalized).digest("hex"), GUARD_REPORT_SHA256);
});

// One module at a time.
const MODULE_SECTION_IDS = ["overviewSection", "dataSection", "statisticsSection"];

// The fake page has no navigation links, history or scrolling, and its focus() does nothing:
// this gives showModule() all three and records what it did.
function withModuleNavigation(scope) {
  const record = { urls: [], scrolls: [], focused: [] };
  const links = MODULE_SECTION_IDS.map((id) => {
    const attributes = { href: `#${id}` };
    const classes = new Set();
    return {
      getAttribute: (name) => (name in attributes ? attributes[name] : null),
      setAttribute: (name, value) => { attributes[name] = String(value); },
      removeAttribute: (name) => { delete attributes[name]; },
      classList: {
        toggle(name, force) { if (force) classes.add(name); else classes.delete(name); return classes.has(name); },
        contains: (name) => classes.has(name)
      }
    };
  });
  const document = scope.context.document;
  const originalQuery = document.querySelectorAll;
  document.querySelectorAll = (selector) => (selector === "#moduleNav a" ? links : originalQuery.call(document, selector));
  scope.context.window.history = { replaceState: (state, title, url) => record.urls.push(url) };
  // JSON copy: objects made inside the VM have another realm's prototype.
  scope.context.window.scrollTo = (...args) => record.scrolls.push(JSON.parse(JSON.stringify(args)));
  MODULE_SECTION_IDS.forEach((id) => { document.getElementById(`${id}Title`).focus = () => record.focused.push(id); });
  document.getElementById("reportTitle").focus = () => record.focused.push("reportTitle");
  record.current = () => links.filter((link) => link.getAttribute("aria-current") === "page").map((link) => link.getAttribute("href"));
  record.shown = () => MODULE_SECTION_IDS.filter((id) => !document.getElementById(id).classList.contains("module-off"));
  record.inert = () => MODULE_SECTION_IDS.filter((id) => document.getElementById(id).inert === true);
  record.hiddenClass = () => MODULE_SECTION_IDS.filter((id) => document.getElementById(id).classList.contains("hidden"));
  record.clear = () => { record.urls.length = 0; record.scrolls.length = 0; record.focused.length = 0; };
  return record;
}

test("v3.0.0 modules: the page wraps the modules in one stage, each title can take the focus", () => {
  const html = indexHtmlSource();
  const stageStart = html.indexOf('<div id="moduleStage" class="module-stage">');
  assert.ok(stageStart >= 0);
  assertInOrder(html.slice(stageStart), MODULE_SECTION_IDS.map((id) => `<section id="${id}"`));
  MODULE_SECTION_IDS.forEach((id) => {
    const section = html.slice(html.indexOf(`<section id="${id}"`));
    assert.match(section.slice(0, 400), new RegExp(`<h2 id="${id}Title" tabindex="-1">`), id);
  });
  assert.match(html, /<nav id="moduleNav"[^>]*>/);
});

test("v3.0.0 modules: hidden modules keep their layout (visibility, never display: none or .hidden), print shows all", () => {
  const css = repoFile("style.css");
  const stage = css.match(/\n\.module-stage \{([^}]*)\}/);
  assert.ok(stage, ".module-stage rule");
  assert.match(stage[1], /overflow: clip;/);
  const off = css.match(/\n\.module-stage \.module-off \{([^}]*)\}/);
  assert.ok(off, ".module-off rule");
  assert.match(off[1], /visibility: hidden;/);
  assert.match(off[1], /position: absolute;/);
  assert.doesNotMatch(off[1], /display:/);
  const script = repoFile("script.js");
  const start = script.indexOf("function showModule(");
  assert.ok(start >= 0);
  const showModule = script.slice(start, start + script.slice(start).search(/\r?\n\}\r?\n/));
  assert.match(showModule, /module-off/);
  assert.doesNotMatch(showModule, /"hidden"/);
  const print = css.match(/@media print \{([\s\S]*?)\n\}/)[1];
  assert.equal((css.match(/@media print \{/g) || []).length, 1);
  assert.match(print, /\.module-stage \.module-off \{[^}]*position: static !important;[^}]*visibility: visible !important;/);
  assert.match(print, /\.skip-link,/);
  // The statistics' cards: two a row, and their bars printed in their colour.
  assert.match(print, /\.statistics-cards \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(print, /print-color-adjust: exact;/);
});

test("v3.0.0 modules: showModule shows one module, marks one link, writes the hash, scrolls up and focuses its title", () => {
  const scope = createScriptContext();
  const record = withModuleNavigation(scope);
  scope.evaluate('showModule("dataSection")');
  assert.deepEqual(record.shown(), ["dataSection"]);
  assert.deepEqual(record.inert(), MODULE_SECTION_IDS.filter((id) => id !== "dataSection"));
  assert.deepEqual(record.hiddenClass(), []);
  assert.deepEqual(record.current(), ["#dataSection"]);
  assert.deepEqual(record.urls, ["#dataSection"]);
  assert.deepEqual(record.scrolls, [[{ top: 0, behavior: "instant" }]]);
  assert.deepEqual(record.focused, ["dataSection"]);
  // Not a module: nothing changes.
  record.clear();
  scope.evaluate('showModule("dropZone")');
  assert.deepEqual(record.shown(), ["dataSection"]);
  assert.deepEqual([record.urls, record.scrolls, record.focused], [[], [], []]);
});

test("v3.0.0 modules: an import shows the overview, scrolls up and focuses its title; a reset goes back quietly", () => {
  const scope = createScriptContext();
  const record = withModuleNavigation(scope);
  scope.evaluate('showModule("dataSection")');
  record.clear();
  commitGuardRows(scope, ["城市", "金额"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京", 金额: String(index) })), "cities.csv");
  assert.deepEqual(record.shown(), ["overviewSection"]);
  assert.deepEqual(record.current(), ["#overviewSection"]);
  assert.deepEqual(record.focused, ["overviewSection"]);
  assert.deepEqual(record.scrolls, [[{ top: 0, behavior: "instant" }]]);
  scope.evaluate('showModule("statisticsSection")');
  record.clear();
  scope.evaluate("resetAnalysisState()");
  assert.deepEqual(record.shown(), ["overviewSection"]);
  assert.deepEqual(record.current(), ["#overviewSection"]);
  assert.deepEqual([record.urls, record.scrolls, record.focused], [[], [], []]);
});

test("v3.0.0 modules: a type changed and cells cleared stay in the current module", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const record = withModuleNavigation(orders);
  orders.evaluate('showModule("dataSection")');
  record.clear();
  orders.evaluate('changeFieldType("客户类型", "id")');
  assert.equal(orders.evaluate('getFieldProfile("客户类型").typeKey'), "id");
  orders.evaluate("__clearCommonWritings()");
  assert.ok(orders.evaluate("state.editSteps.length") > 0);
  assert.deepEqual(record.shown(), ["dataSection"]);
  assert.deepEqual(record.current(), ["#dataSection"]);
  assert.deepEqual([record.urls, record.scrolls], [[], []]);
  assert.ok(!record.focused.some((id) => MODULE_SECTION_IDS.includes(id)), JSON.stringify(record.focused));
});

// Top bar and sidebar.
test("v3.0.0 shell: the top bar holds the toggle, the brand, the navigation and 导出 (v4.2.0: 换一个文件 only in the sidebar); no section labels", () => {
  const html = indexHtmlSource();
  const header = html.slice(html.indexOf('<header class="app-header">'), html.indexOf("</header>", html.indexOf('<header class="app-header">')));
  assertInOrder(header, ['<button id="sidebarToggle"', '<svg class="brand-wordmark"', '<nav id="moduleNav"', '<button id="exportOpen"']);
  assert.match(header, /<button id="sidebarToggle" class="[^"]*" type="button" aria-controls="appSidebar" aria-expanded="false" aria-label="文件和字段">/);
  // No privacy badge in the top bar. Outside the export panel (whose foot says how
  // exporting works) the page states it twice: under the upload title and at the foot of the sidebar.
  assert.doesNotMatch(header, /数据仅在浏览器本地处理|换一个文件/);
  const exportStart = html.indexOf('<div id="exportPanel"');
  assert.ok(exportStart > 0);
  // (The description in <head> is for search engines, not on the page.)
  const outsideExport = html.slice(html.indexOf("<body>"), exportStart) + html.slice(html.indexOf('<div id="leaveDialog"', exportStart));
  assert.doesNotMatch(outsideExport.replace(/<p class="sidebar-privacy">[^<]*<\/p>|<p class="product-description">(?:<span[^>]*>[^<]*<\/span>)+<\/p>/g, ""), /不会上传|不会离开|仅在浏览器本地|本地处理/);
  assert.deepEqual(outsideExport.match(/<p class="[^"]+">[^<]*(?:不会上传|不会离开)[^<]*<\/p>/g), ['<p class="sidebar-privacy">表格只在这台电脑的浏览器里处理，不会上传。</p>']);
  // Under the upload title, 这台电脑 with a mouse and 这台设备 on a touch screen (style.css shows one).
  assert.ok(outsideExport.includes('<p class="product-description"><span class="say-mouse">查出问题，改好，导出干净的表。不用安装，表格不会离开这台电脑。</span><span class="say-touch">查出问题，改好，导出干净的表。不用安装，表格不会离开这台设备。</span></p>'));
  assert.doesNotMatch(html, /class="header-cta"|上传文件<\/a>|上传新文件/);
  assert.doesNotMatch(html, /class="section-label"/);
  assert.doesNotMatch(html, /class="report-header"|class="results-nav"/);
  assert.match(html, /<h2 id="reportTitle" class="visually-hidden" tabindex="-1">表格工作区<\/h2>/);
  assert.match(html, /<section id="results" class="results hidden" aria-labelledby="reportTitle">/);
});

test("v3.0.0 shell: the sidebar's static parts, and the one 换一个文件 inside it", () => {
  const html = indexHtmlSource();
  const start = html.indexOf('<aside id="appSidebar"');
  assert.ok(start >= 0);
  const sidebar = html.slice(start, html.indexOf("</aside>", start));
  assertInOrder(sidebar, [
    '<h2 id="sidebarTitle" class="sidebar-title">文件和字段</h2>',
    '<button id="sidebarClose"',
    '<p id="sourceName" class="source-name"></p>',
    'id="sidebarFileSize"',
    '<p id="sidebarHeaderLine" class="sidebar-header-line hidden"><span id="sidebarHeaderText"></span><button id="sidebarHeaderChange"',
    '<a class="nav-new-analysis secondary-button sidebar-new-analysis" href="#dropZone">换一个文件</a>',
    '<button id="sidebarFieldsToggle"',
    '<ul id="sidebarFieldList"',
    "当前状态",
    '<div id="sidebarTypesRow" class="hidden"><dt>改过类型</dt>',
    "表格只在这台电脑的浏览器里处理，不会上传。"
  ]);
  assert.match(html, /<div id="sidebarBackdrop" class="sidebar-backdrop" hidden><\/div>/);
  assert.equal((html.match(/class="nav-new-analysis /g) || []).length, 1);
});

test("v3.0.0 shell: the analysis range is on the first screen and the statistics only (v4.2.0 ③)", () => {
  const html = indexHtmlSource();
  const heading = (id) => {
    const section = html.slice(html.indexOf(`<section id="${id}"`));
    return section.slice(0, section.indexOf("</h2>") + 600);
  };
  assert.match(heading("overviewSection"), /<p id="globalFilterStatus" class="filter-scope" aria-live="polite">当前分析范围：<span id="globalFilterSummary">尚未加载数据<\/span><\/p>/);
  assert.match(heading("statisticsSection"), /<p class="filter-scope">按数据表里现在的样子算，<span id="statisticsScope">尚未加载数据<\/span><\/p>/);
  assert.doesNotMatch(heading("dataSection"), /当前分析范围：/);
  assert.doesNotMatch(html, /清除筛选/);
});

test("v3.0.0 shell: the statistics' range follows #globalFilterSummary; with no row left out it is the number of rows", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const scopeText = () => orders.elements.get("statisticsScope").textContent;
  assert.equal(scopeText(), "42 行");
  const summary = () => orders.elements.get("globalFilterSummary").textContent;
  orders.evaluate('__keepTotals()');
  assert.equal(summary(), "41 行（另有 1 行合计不算进来）");
  assert.equal(scopeText(), summary());
  orders.evaluate('__remindTotals()');
  assert.equal(summary(), "全部 42 行");
  assert.equal(scopeText(), "42 行");
});

test("v3.0.0 shell: the sidebar lists the file, its size and every field with its applied type, and the state rows", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const text = (id) => orders.elements.get(id).textContent;
  const hidden = (id) => orders.elements.get(id).classList.contains("hidden");
  assert.equal(text("sourceName"), "sample-orders.csv");
  assert.equal(orders.elements.get("sourceName").title, "sample-orders.csv");
  assert.equal(text("topbarFileName"), "sample-orders.csv");
  assert.equal(text("sidebarFileSize"), "42 行 × 9 列");
  assert.equal(text("sidebarFieldCount"), "9");
  assert.deepEqual(sidebarItems(orders), [
    ["sidebar-field", "订单编号", "#", "订单编号", "", ["整行重复"]],
    ["sidebar-field", "下单日期", "日", "下单日期", "", ["日期写法混用"]],
    ["sidebar-field", "地区", "Aa", "地区", "", ["同一个值，写法不一样"]],
    ["sidebar-field", "品类", "Aa", "品类", "", []],
    ["sidebar-field", "产品", "Aa", "产品", "", []],
    ["sidebar-field", "客户类型", "Aa", "客户类型", "", []],
    ["sidebar-field", "数量", "12", "数量", "", []],
    ["sidebar-field", "金额", "12", "金额", "元", ["像是空值的写法"]],
    ["sidebar-field", "销售代表", "Aa", "销售代表", "", ["像是空值的写法"]]
  ]);
  assert.equal(hidden("sidebarHeaderLine"), false);
  assert.equal(text("sidebarHeaderText"), "表头：第 2 行");

  // An ignored field greys out with a dash for its mark.
  orders.evaluate('changeFieldType("销售代表", "ignore")');
  assert.deepEqual(sidebarItems(orders).at(-1), ["sidebar-field is-ignored", "销售代表", "–", "销售代表", "", []]);

  orders.evaluate("resetAnalysisState()");
  ["sourceName", "topbarFileName", "sidebarFileSize", "sidebarFieldCount", "sidebarHeaderText"].forEach((id) => assert.equal(text(id), "", id));
  assert.equal(orders.elements.get("sidebarFieldList").innerHTML, "");
  assert.equal(hidden("sidebarHeaderLine"), true);
});

test("v3.0.0 shell: an Excel sheet joins the file name; without the file kept there is no header line; field names are escaped", () => {
  const scope = createChartContext();
  put(scope.context, "__sidebarRows", Array.from({ length: 12 }, (_, index) => ({ "字段<script>": index % 2 ? "x" : "y" })));
  scope.evaluate('commitTabularData(["字段<script>"], __sidebarRows, "a<b>.xlsx", beginImport(), [], "表一")');
  assert.equal(scope.elements.get("sourceName").textContent, "a<b>.xlsx · 表一");
  assert.equal(scope.elements.get("sourceName").title, "a<b>.xlsx · 表一");
  assert.equal(scope.elements.get("topbarFileName").textContent, "a<b>.xlsx · 表一");
  assert.equal(scope.elements.get("sidebarHeaderLine").classList.contains("hidden"), true);
  const list = scope.elements.get("sidebarFieldList").innerHTML;
  assert.match(list, /字段&lt;script&gt;/);
  assert.doesNotMatch(list, /字段<script>/);
});

test("v3.0.0 shell: the sidebar opens by width until the user chooses; Escape closes an overlay and gives the focus back", () => {
  const scope = createChartContext();
  let wide = true;
  scope.context.window.matchMedia = () => ({ matches: wide, addEventListener() {} });
  const body = scope.context.document.body;
  const toggle = scope.elements.get("sidebarToggle") || scope.context.document.getElementById("sidebarToggle");
  const attributes = {};
  toggle.setAttribute = (name, value) => { attributes[name] = String(value); };
  const focused = [];
  toggle.focus = () => focused.push("toggle");
  scope.context.document.getElementById("sidebarClose").focus = () => focused.push("close");
  const backdrop = scope.context.document.getElementById("sidebarBackdrop");
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "cities.csv");
  assert.equal(attributes["aria-expanded"], "true");
  scope.evaluate("toggleSidebar()");
  assert.equal(body.classList.contains("sidebar-closed"), true);
  assert.equal(attributes["aria-expanded"], "false");
  scope.evaluate("resetAnalysisState()");
  assert.equal(body.classList.contains("sidebar-closed"), false);
  assert.equal(body.classList.contains("sidebar-open"), false);

  // Narrow: closed by default; opening moves the focus in, Escape closes and returns it.
  wide = false;
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "cities.csv");
  assert.equal(attributes["aria-expanded"], "false");
  scope.evaluate("toggleSidebar()");
  assert.equal(body.classList.contains("sidebar-open"), true);
  assert.equal(backdrop.hidden, false);
  assert.deepEqual(focused, ["close"]);
  let prevented = 0;
  put(scope.context, "__escape", { key: "Escape", preventDefault() { prevented += 1; } });
  scope.evaluate("handleSidebarKeydown(__escape)");
  assert.equal(body.classList.contains("sidebar-open"), false);
  assert.equal(backdrop.hidden, true);
  assert.deepEqual(focused, ["close", "toggle"]);
  assert.equal(prevented, 1);
  // Escape with the sidebar closed does nothing.
  scope.evaluate("handleSidebarKeydown(__escape)");
  assert.equal(prevented, 1);
});

test("v3.0.0 shell: the sidebar controls are bound once each in script.js", () => {
  const script = repoFile("script.js");
  [
    /dom\.sidebarToggle\.addEventListener\("click", toggleSidebar\)/,
    /dom\.sidebarClose\.addEventListener\("click", \(\) => closeSidebar\(\)\)/,
    /dom\.sidebarBackdrop\.addEventListener\("click", \(\) => closeSidebar\(\)\)/,
    /dom\.sidebarFieldsToggle\.addEventListener\("click", toggleSidebarFields\)/,
    /dom\.appSidebar\.addEventListener\("keydown", handleSidebarKeydown\)/
  ].forEach((pattern) => assert.equal((script.match(new RegExp(pattern.source, "g")) || []).length, 1, pattern.source));
});

// The import message with notes can fold to one line. #statusPanel itself
// keeps its text, classes and role: the fold lives on the wrapper #statusNote.
test("v3.0.0 status note: a wrapper around the unchanged #statusPanel, folded by CSS that keeps the text for screen readers", () => {
  const html = indexHtmlSource();
  const start = html.indexOf('<div id="statusNote" class="status-note">');
  assert.ok(start >= 0);
  const note = html.slice(start, html.indexOf('<section id="sheetSelectionPanel"'));
  assertInOrder(note, [
    '<div class="status-note-bar">',
    '<p id="statusNoteSummary" class="status-note-summary" aria-hidden="true"></p>',
    '<button id="statusNoteToggle" class="text-button status-note-toggle" type="button" aria-controls="statusPanel" aria-expanded="true">收起</button>',
    '<section id="statusPanel" class="status-panel hidden" role="status" aria-live="polite" aria-atomic="true"></section>'
  ]);
  const css = repoFile("style.css");
  const folded = css.match(/\n\.status-note\.is-collapsed #statusPanel \{([^}]*)\}/);
  assert.ok(folded, "folded rule");
  assert.match(folded[1], /position: absolute;/);
  assert.match(folded[1], /clip-path: inset\(50%\);/);
  assert.doesNotMatch(folded[1], /display:|visibility:/);
  // Off the overview only a success hides: warnings and errors (the report export's) show
  // on every module.
  assert.match(css, /body\.has-results:not\(\[data-module="overviewSection"\]\) #statusNote\[data-tone="success"\] \{\s*display: none;\s*\}/);
  assert.equal((css.match(/#statusNote(?:\[[^\]]*\])* \{\s*display: none;/g) || []).length, 1);
  assert.doesNotMatch(css, /#statusNote \{\s*display: none;/);
  assert.match(css, /body\.has-results #statusPanel\.success:not\(\.has-note\)\s*\{\s*display:\s*none;\s*\}/);
  const script = repoFile("script.js");
  assert.equal((script.match(/dom\.statusNoteToggle\.addEventListener\("click", toggleStatusNote\)/g) || []).length, 1);
  const workspace = script.slice(script.indexOf("function setupWorkspaceNavigation("));
  assert.match(workspace, /resetStatusNote\(\);/);
});

test("v3.0.0 status note: a success with notes folds to 〈file〉已载入，有 N 条说明 (v3.4.0: folded on import); #statusPanel never changes", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const panel = orders.elements.get("statusPanel");
  const note = orders.elements.get("statusNote");
  const toggle = orders.elements.get("statusNoteToggle");
  const attributes = {};
  toggle.setAttribute = (name, value) => { attributes[name] = String(value); };
  const before = { className: panel.className, text: panel.textContent, role: panel.role };
  assert.equal(before.className, "status-panel success has-note");
  assert.match(before.text, /^sample-orders\.csv 已成功载入，分析结果已生成。表头在第 2 行/);
  assert.equal(note.classList.contains("can-collapse"), true);
  // The import message starts folded; one click opens what it says.
  assert.equal(note.classList.contains("is-collapsed"), true);
  assert.equal(toggle.textContent, "看说明");
  assert.equal(orders.elements.get("statusNoteSummary").textContent, "sample-orders.csv 已载入，有 2 条说明");

  orders.evaluate("toggleStatusNote()");
  assert.equal(note.classList.contains("is-collapsed"), false);
  assert.equal(attributes["aria-expanded"], "true");
  assert.equal(toggle.textContent, "收起");
  assert.deepEqual({ className: panel.className, text: panel.textContent, role: panel.role }, before);
  orders.evaluate("toggleStatusNote()");
  assert.equal(note.classList.contains("is-collapsed"), true);
  assert.equal(attributes["aria-expanded"], "false");
  assert.equal(toggle.textContent, "看说明");
  assert.deepEqual({ className: panel.className, text: panel.textContent, role: panel.role }, before);

  // A later message replaces the import's: nothing left to fold.
  orders.evaluate('toggleStatusNote(); setStatus("HTML 报告已生成：x.html", "success")');
  assert.equal(note.classList.contains("can-collapse"), false);
  assert.equal(note.classList.contains("is-collapsed"), false);
  assert.equal(attributes["aria-expanded"], "true");
  assert.equal(toggle.textContent, "收起");

  // A reset clears the summary.
  orders.evaluate("resetAnalysisState()");
  assert.equal(orders.elements.get("statusNoteSummary").textContent, "");
  assert.equal(note.classList.contains("can-collapse"), false);
});

test("v3.0.0 status note: N counts the notes that are there; a warning is one more and folds too (v3.4.0)", async () => {
  const errors = await importStage3Fixture("公式错误.xlsx");
  assert.equal(errors.elements.get("statusNote").classList.contains("can-collapse"), true);
  assert.equal(errors.elements.get("statusNoteSummary").textContent, "公式错误.xlsx · 公式错误 已载入，有 1 条说明");
  const warned = await importCsvFile("名,额,备注\r\nA,1,x\r\nB\r\nC,3,\r\nD,4,x\r\nE,5,y\r\n", "warned.csv");
  assert.equal(warned.elements.get("statusPanel").className, "status-panel warning");
  assert.equal(warned.elements.get("statusNote").classList.contains("can-collapse"), true);
  assert.equal(warned.elements.get("statusNote").classList.contains("is-collapsed"), true);
  assert.equal(warned.elements.get("statusNoteSummary").textContent, "warned.csv 已载入，有 1 条说明");
  // A plain success has no note: no summary, nothing to fold.
  const plain = createScriptContext();
  commitGuardRows(plain, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "plain.csv");
  assert.equal(plain.elements.get("statusPanel").className, "status-panel success");
  assert.equal(plain.elements.get("statusNote").classList.contains("can-collapse"), false);
  assert.equal(plain.elements.get("statusNoteSummary").textContent, "");
});

test("v3.0.0 status note: showModule marks the current module on <body>, so the note shows only on the overview", () => {
  const scope = createScriptContext();
  const body = scope.context.document.body;
  scope.evaluate('showModule("statisticsSection")');
  assert.equal(body.dataset.module, "statisticsSection");
  scope.evaluate('showModule("overviewSection", { quiet: true })');
  assert.equal(body.dataset.module, "overviewSection");
});

test("v3.0.0 status note: on another module, setStatus marks warnings and errors so they show; #statusPanel is as setStatus wrote it", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const note = orders.elements.get("statusNote");
  const panel = orders.elements.get("statusPanel");
  assert.equal(note.dataset.tone, "success");
  orders.evaluate('showModule("dataSection")');
  assert.equal(orders.context.document.body.dataset.module, "dataSection");
  orders.evaluate('setStatus("请先完成数据分析，再导出报告。", "warning")');
  assert.equal(note.dataset.tone, "warning");
  assert.equal(panel.className, "status-panel warning");
  assert.equal(panel.textContent, "请先完成数据分析，再导出报告。");
  orders.evaluate('setStatus("报告导出失败：x", "error")');
  assert.equal(note.dataset.tone, "error");
  assert.equal(panel.className, "status-panel error");
  assert.equal(panel.textContent, "报告导出失败：x");
  orders.evaluate('setStatus("HTML 报告已生成：x.html", "success")');
  assert.equal(note.dataset.tone, "success");
  orders.evaluate('setStatus("正在读取 x.csv ...")');
  assert.equal(note.dataset.tone, "loading");
  orders.evaluate('showError("文件中没有可分析的数据。", state.activeImportId)');
  assert.equal(note.dataset.tone, "error");
  assert.equal(panel.className, "status-panel error");
});

// The upload page and the way back to the last analysis.
test("v3.0.0 upload page: the new title, the drop area and the encoding line; the old intro is gone", () => {
  const html = indexHtmlSource();
  const hero = html.slice(html.indexOf('<div class="upload-hero">'), html.indexOf('<div id="statusNote"'));
  assertInOrder(hero, [
    '<h1 id="heroTitle">把表格整理干净</h1>',
    '<p class="product-description"><span class="say-mouse">查出问题，改好，导出干净的表。不用安装，表格不会离开这台电脑。</span><span class="say-touch">查出问题，改好，导出干净的表。不用安装，表格不会离开这台设备。</span></p>',
    '<button id="returnToAnalysis" class="secondary-button return-to-analysis hidden" type="button"></button>',
    '<section id="dropZone" class="upload-panel" aria-labelledby="uploadTitle">',
    '<h2 id="uploadTitle"><span class="say-mouse">把文件拖进来</span><span class="say-touch">打开一份表格</span><span class="say-drop">松手就打开</span></h2>',
    '<input id="csvFile" type="file"',
    '<label class="file-button" for="csvFile">',
    "选择数据文件",
    '<div class="upload-footer">',
    '<p class="upload-limits">CSV、XLSX、XLS，最大 25&nbsp;MB，最多 100,000 行、200 列</p>',
    '<label class="encoding-control" for="fileEncoding">',
    "<span>CSV 文件编码</span>",
    '<select id="fileEncoding">'
  ]);
  // The sample's button and file are beside the sample rows, not in the card.
  assert.doesNotMatch(hero, /loadSample|下载示例 CSV|upload-drop|upload-buttons/);
  // The visually hidden file input stays right before its label (focus ring, style.css).
  assert.match(hero, /<input id="csvFile" type="file"[^>]*>\s*<label class="file-button" for="csvFile">/);
  assert.doesNotMatch(html, /class="eyebrow"|浏览器端 CSV \/ Excel 数据分析工具|快速看懂你的数据|product-capabilities|主要功能|上传数据文件<\/h2>|拖放文件到此处/);
});

// The six rows of examples/sample-orders.csv shown on the upload page, as they are in the file. Seven
// of its fifteen fields.
const SAMPLE_PREVIEW_FIELDS = ["订单编号", "下单日期", "城市", "客户", "产品", "数量", "金额"];
test("v3.0.0 upload page: the sample table shows rows 8, 12, 15, 16, 28 and 45 of sample-orders.csv with their marks", () => {
  const html = indexHtmlSource();
  const start = html.indexOf('<section class="sample-preview" aria-labelledby="samplePreviewTitle">');
  assert.ok(start >= 0);
  assert.ok(start > html.indexOf('<div id="statusNote"'), "below the upload card and the status");
  const section = html.slice(start, html.indexOf("</section>", start));
  assertInOrder(section, ['<h2 id="samplePreviewTitle">会帮你查出来，也能一起改掉</h2>', '<a href="examples/sample-orders.csv" download>下载示例 CSV</a>', '<button id="loadSample" class="secondary-button" type="button">使用示例数据</button>', '<table class="sample-preview-table" aria-label="示例数据里的几行">']);
  assert.match(section, /<thead><tr><th>行<\/th><th>订单编号<\/th><th>下单日期<\/th><th>城市<\/th><th class="col-extra">客户<\/th><th class="col-extra">产品<\/th><th class="col-extra">数量<\/th><th>金额<\/th><th>查出来的问题<\/th><th>可以改成<\/th><\/tr><\/thead>/);
  const rows = [...section.matchAll(/<tr>(<td[\s\S]*?)<\/tr>/g)].map((match) => [...match[1].matchAll(/<td(?: class="([^"]*)")?>([\s\S]*?)<\/td>/g)]
    .map((cell) => [cell[1] || "", cell[2]]));
  assert.deepEqual(rows.map((cells) => cells[0][1]), ["8", "12", "15", "16", "28", "45"]);
  const lines = readExampleCsv(SAMPLE_ORDERS).replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = lines[1].split(",");
  rows.forEach((cells) => {
    const values = lines[Number(cells[0][1]) - 1].split(",");
    SAMPLE_PREVIEW_FIELDS.forEach((field, index) => assert.equal(cells[index + 1][1], values[header.indexOf(field)], `${cells[0][1]} ${field}`));
  });
  // 客户, 产品 and 数量 carry col-extra (hidden where ten columns do not fit) in every row.
  rows.forEach((cells) => assert.deepEqual(cells.map(([className]) => className.startsWith("col-extra")), [false, false, false, false, true, true, true, false, false, false], cells[0][1]));
  const marks = rows.map((cells) => cells.slice(1, 8).map(([className], index) => [SAMPLE_PREVIEW_FIELDS[index], className.replace(/^col-extra ?/, "")]).filter(([, className]) => className).map((item) => item.join(":")));
  assert.deepEqual(marks, [
    ["下单日期:mark mark-date"],
    ["城市:mark mark-garbled"],
    [],
    SAMPLE_PREVIEW_FIELDS.map((field) => `${field}:mark mark-duplicate`),
    ["金额:mark mark-placeholder"],
    SAMPLE_PREVIEW_FIELDS.map((field) => `${field}:mark mark-total`)
  ]);
  assert.deepEqual(rows.map((cells) => cells[8]), [
    ["mark-note mark-date", "日期写法不一样"],
    ["mark-note mark-garbled", "乱码"],
    ["mark-note", ""],
    ["mark-note mark-duplicate", "和上一行完全相同"],
    ["mark-note mark-placeholder", "像是空值"],
    ["mark-note mark-total", "合计行混在数据里"]
  ]);
});

test("v3.0.0 upload page: an error shows between the title and the card; loading text stays below the card", () => {
  const css = repoFile("style.css");
  assert.match(css, /body:not\(\.has-results\) \.upload-hero \{\s*order: -2;\s*\}/);
  assert.match(css, /body:not\(\.has-results\) #statusNote\[data-tone="error"\] \{\s*order: -1;\s*\}/);
  assert.match(css, /body\.has-results \.upload-hero,\s*body\.has-results \.sample-preview \{\s*display: none;\s*\}/);
  const html = indexHtmlSource();
  // The sheet choice sits right under the card, above the sample rows.
  assertInOrder(html, ['<div class="upload-hero">', '<section id="dropZone"', '<div id="statusNote"', '<section id="sheetSelectionPanel"', '<section class="sample-preview"', '<section id="results"']);
  assert.match(css, /\.sheet-selection-panel \{\s*grid-template-columns: 1fr;\s*\}/);
  // The upload page's top bar has no sidebar toggle: .icon-button (inline-grid) comes later in
  // the file, so the hiding rule must be more specific than a bare .sidebar-toggle.
  assert.match(css, /body:not\(\.has-results\) \.sidebar-toggle,/);
});

// What 换一个文件 does, and the way back. The fake page ignores addEventListener, so these call
// the functions script.js binds.
function withRenderCounts(scope) {
  scope.evaluate(`(() => {
    globalThis.__renderCalls = 0;
    ["renderCheckup", "renderSidebar", "refreshProblemCategories", "renderStatistics", "computeAnalysis", "redrawStatistics"].forEach((name) => {
      const original = globalThis[name];
      globalThis[name] = function (...args) { __renderCalls += 1; return original.apply(this, args); };
    });
  })()`);
  return () => scope.evaluate("__renderCalls");
}

test("v3.0.0 way back: 换一个文件 keeps the analysis, offers 回到「名」的分析, and coming back restores the module and the message without recalculating", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const record = withModuleNavigation(orders);
  const entry = orders.elements.get("returnToAnalysis");
  const focused = [];
  entry.focus = () => focused.push("entry");
  orders.elements.get("csvFile").focus = () => focused.push("file");
  const body = orders.context.document.body;
  const panel = orders.elements.get("statusPanel");
  const imported = { className: panel.className, text: panel.textContent, summary: orders.elements.get("statusNoteSummary").textContent };
  assert.equal(imported.summary, "sample-orders.csv 已载入，有 2 条说明");
  orders.evaluate('showModule("statisticsSection")');
  const renders = withRenderCounts(orders);

  orders.evaluate("showUploadPage()");
  assert.equal(body.classList.contains("has-results"), false);
  assert.equal(orders.elements.get("results").classList.contains("hidden"), true);
  assert.equal(panel.className, "status-panel hidden");
  assert.equal(panel.textContent, "");
  assert.equal(entry.classList.contains("hidden"), false);
  assert.equal(entry.textContent, "回到「sample-orders.csv」的分析");
  assert.deepEqual(focused, ["entry"]);
  assert.equal(orders.evaluate("state.rows.length"), 42);

  record.clear();
  orders.evaluate("returnToAnalysis()");
  assert.equal(body.classList.contains("has-results"), true);
  assert.equal(orders.elements.get("results").classList.contains("hidden"), false);
  assert.equal(entry.classList.contains("hidden"), true);
  assert.deepEqual(record.shown(), ["statisticsSection"]);
  assert.deepEqual(record.focused, ["statisticsSection"]);
  assert.deepEqual({ className: panel.className, text: panel.textContent, summary: orders.elements.get("statusNoteSummary").textContent }, imported);
  assert.equal(orders.elements.get("statusNote").classList.contains("can-collapse"), true);
  assert.equal(renders(), 0);
});

test("v3.0.0 way back: no entry without an analysis, while a workbook waits for its sheet, or after a failed import", async () => {
  const scope = createChartContext();
  const entry = scope.elements.get("returnToAnalysis") || scope.context.document.getElementById("returnToAnalysis");
  const focused = [];
  scope.context.document.getElementById("csvFile").focus = () => focused.push("file");
  entry.focus = () => focused.push("entry");
  scope.evaluate("showUploadPage()");
  assert.equal(entry.classList.contains("hidden"), true);
  assert.deepEqual(focused, ["file"]);

  // An Excel sheet name joins the file name.
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "a.xlsx");
  scope.evaluate('state.sourceSheetName = "表一"; showUploadPage()');
  assert.equal(entry.textContent, "回到「a.xlsx · 表一」的分析");

  // A new import begins: the analysis and the recorded message are gone.
  scope.evaluate("beginImport()");
  assert.equal(entry.classList.contains("hidden"), true);
  assert.equal(scope.evaluate("state.importStatus"), null);
  scope.evaluate("showUploadPage()");
  assert.equal(entry.classList.contains("hidden"), true);

  // A workbook waiting for its sheet.
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "b.csv");
  scope.evaluate('state.pendingExcel = { fileName: "c.xlsx" }; showUploadPage()');
  assert.equal(entry.classList.contains("hidden"), true);

  // A failed import.
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "d.csv");
  scope.evaluate('showError("文件中没有可分析的数据。", state.activeImportId); showUploadPage()');
  assert.equal(entry.classList.contains("hidden"), true);
  assert.equal(scope.evaluate("returnToAnalysis(); document.body.classList.contains('has-results')"), false);
});

test("v3.0.0 way back: 换一个文件 and the entry are bound in script.js", () => {
  const script = repoFile("script.js");
  assert.match(script, /document\.querySelectorAll\("\.nav-new-analysis"\)\.forEach\(\(link\) => \{\s*link\.addEventListener\("click", \(event\) => \{\s*event\.preventDefault\(\);\s*showUploadPage\(\);/);
  assert.equal((script.match(/dom\.returnToAnalysis\.addEventListener\("click", returnToAnalysis\)/g) || []).length, 1);
});

test("v3.0.0 dirty data: a truncated table cell shows its full text on hover", () => {
  const scope = createScriptContext();
  const cell = (scrollWidth, text) => ({ tagName: "TD", textContent: text, scrollWidth, clientWidth: 100, title: "" });
  const long = cell(300, "很长的一格内容");
  const short = cell(80, "短");
  put(scope.context, "__cells", [long, short]);
  scope.evaluate("__cells.forEach((td) => showTruncatedCellTitle({ target: { closest: (selector) => (selector === \".table-wrap td, .table-wrap th\" ? td : null) } }))");
  assert.equal(long.title, "很长的一格内容");
  assert.equal(short.title, "");
  assert.equal((repoFile("script.js").match(/dom\.results\.addEventListener\("mouseover", showTruncatedCellTitle\)/g) || []).length, 1);
});

test("v3.0.0 dirty data and phones: table cells are capped and cut; the upload sample rows wrap their reason below on phones", () => {
  const css = repoFile("style.css");
  // The table of raw cell values: the data area.
  assert.match(cssRule(css, ".data-table td"), /max-width: 30em;[^}]*overflow: hidden;[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/);
  assert.match(css, /\.table-wrap :is\(td, th\):first-child \{[^}]*position: sticky;[^}]*left: 0;/);
  const phone = css.slice(css.indexOf("@media (max-width: 640px)"));
  assert.match(phone, /\.sample-preview-table tr \{[^}]*display: grid;/);
  // The second line of a row: what is found, then what it can become; without the two headings.
  assert.match(phone, /\.sample-preview-table th:nth-last-child\(-n \+ 2\) \{\s*display: none;/);
  assert.match(phone, /\.sample-preview-table td\.mark-note \{\s*grid-column: 2 \/ 4;/);
  assert.match(phone, /\.sample-preview-table td\.sample-fix \{\s*grid-column: 4 \/ -1;/);
  // Where ten columns do not fit, the three extra ones go, never the last two.
  assert.match(css, /@media \(max-width: 1140px\) \{\s*\.sample-preview-table \{\s*min-width: 0;\s*\}\s*\.sample-preview-table \.col-extra \{\s*display: none;/);
  // The statistics' cards: three a row, fewer where one would be narrower than 300 px.
  assert.match(css, /\n\.statistics-cards \{[^}]*grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, max\(300px, \(100% - 28px\) \/ 3\)\), 1fr\)\);/);
});

test("v3.0.0 look: the colour tokens, the system font stack, seven font sizes and three weights (v3.4.0: and 52 px for the checkup's number, 40 px for it on phones)", () => {
  const css = repoFile("style.css");
  const root = cssRule(css, ":root");
  [["--bg", "#f2f2f7"], ["--panel", "#ffffff"], ["--text", "#1c1c1e"], ["--text-secondary", "#636366"], ["--muted", "#636366"], ["--primary", "#0068e0"], ["--sidebar-bg", "#f9f9fb"], ["--card-border", "rgba(28, 28, 30, 0.07)"], ["--radius-card", "16px"]]
    .forEach(([name, value]) => assert.ok(root.includes(`${name}: ${value};`), name));
  const body = cssRule(css, "body");
  assert.match(body, /background: var\(--bg\);/);
  const family = body.match(/font-family: ([^;]+);/)[1];
  assert.doesNotMatch(family, /Inter/);
  assert.ok(family.indexOf('"Segoe UI"') >= 0 && family.indexOf('"Segoe UI"') < family.indexOf('"Microsoft YaHei"'), family);
  const sizes = new Set([...css.matchAll(/font-size: ([^;]+);/g)].map((match) => match[1]));
  sizes.forEach((size) => assert.ok(["12px", "13px", "15px", "17px", "22px", "28px", "clamp(28px, 4vw, 40px)", "52px", "40px"].includes(size), size));
  // 52 px once, in the rule of the checkup's big number; 40 px once, the same number on
  // phones (the user's choice), inside the phone block.
  assert.equal((css.match(/font-size: 52px;/g) || []).length, 1);
  assert.match(cssRule(css, ".checkup-total-number"), /font-size: 52px;/);
  assert.equal((css.match(/font-size: 40px;/g) || []).length, 1);
  const phone = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (max-width: 390px)"));
  assert.match(phone, /\.checkup-total-number \{\s*font-size: 40px;\s*line-height: 44px;\s*\}/);
  const weights = new Set([...css.matchAll(/font-weight: ([^;]+);/g)].map((match) => match[1]));
  weights.forEach((weight) => assert.ok(["400", "600", "700"].includes(weight), weight));
  // The old purple is gone, the focus ring is the new blue.
  assert.doesNotMatch(css, /#4f46e5|#4338ca|rgba\(79, 70, 229/i);
  assert.match(css, /\[tabindex="0"\]:focus-visible \{\s*outline: 3px solid rgba\(0, 104, 224, 0\.45\);/);
});

test("v3.0.0 look: modules sit on the grey page; their content blocks are white cards with a hairline and no shadow", () => {
  const css = repoFile("style.css");
  // The module itself: no card (no fill, border or padding), so its title is on the grey.
  const block = cssRule(css, ".section-block");
  assert.match(block, /padding: 0;/);
  assert.match(block, /border: 0;/);
  assert.match(block, /background: transparent;/);
  assert.doesNotMatch(block, /box-shadow/);
  // The content blocks inside it are the cards.
  const cards = css.match(/\n(\.table-wrap,\s*\.statistics-card[^{]*)\{([^}]*)\}/);
  assert.ok(cards, "one card rule");
  const cardSelectors = cards[1].split(",").map((part) => part.trim());
  assert.deepEqual(cardSelectors, [".table-wrap", ".statistics-card"]);
  assert.match(cards[2], /border: 1px solid var\(--card-border\);/);
  assert.match(cards[2], /border-radius: var\(--radius-card\);/);
  assert.match(cards[2], /background: #fff;/);
  // Those blocks set no other fill, border or radius of their own.
  cardSelectors.forEach((selector) => {
    const own = css.match(new RegExp(`(?:^|\\n)(?<!,\\r?\\n)${selector.replace(".", "\\.")} \\{([^}]*)\\}`));
    if (own) assert.doesNotMatch(own[1], /background:|border:|border-radius:/, selector);
  });
  // Every box-shadow is none, an inset line, a 1 px outline ring, or the sidebar over the content.
  const shadows = [...css.matchAll(/\n\s*([^{}\n][^{}]*?)\s*\{([^{}]*box-shadow: ([^;]+);[^{}]*)\}/g)].map((match) => [match[1].trim(), match[3]]);
  assert.ok(shadows.length > 0);
  shadows.forEach(([selector, value]) => {
    const ok = value === "none" || /^inset /.test(value) || /^0 0 0 1px /.test(value) || selector === "body.has-results.sidebar-open .app-sidebar";
    assert.ok(ok, `${selector}: ${value}`);
  });
});

test("v3.0.0 look: buttons 34 high, 44 on phones; the navigation is a segmented control; no hover on plain rows", () => {
  const css = repoFile("style.css");
  const base = css.match(/\nbutton,\r?\n\.file-button,\r?\n\.secondary-button \{([^}]*)\}/)[1];
  assert.match(base, /min-height: 34px;/);
  assert.match(base, /border-radius: 10px;/);
  // Secondary buttons are white with a grey line and body-coloured text; text buttons stay blue.
  const secondary = cssRule(css, ".secondary-button");
  assert.match(secondary, /border-color: rgba\(28, 28, 30, 0\.14\);/);
  assert.match(secondary, /background: #fff;/);
  assert.match(secondary, /color: var\(--text\);/);
  assert.match(cssRule(css, ".text-button"), /border: 0;[\s\S]*background: transparent;[\s\S]*color: var\(--primary\);/);
  const nav = cssRule(css, ".module-nav");
  assert.match(nav, /background: rgba\(28, 28, 30, 0\.06\);/);
  assert.match(nav, /border-radius: 11px;/);
  assert.match(css, /\.module-nav a\[aria-current="page"\] \{[^}]*background: #fff;[^}]*font-weight: 600;/);
  const phone = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (max-width: 390px)"));
  assert.match(phone, /\s+button,\s+\.file-button,\s+\.secondary-button,\s+select,\s+input:not\(\[type="checkbox"\], \[type="radio"\], \[type="file"\]\) \{\s*min-height: 44px;/);
  assert.doesNotMatch(css, /tbody tr:hover/);
  const th = cssRule(css, "th");
  assert.match(th, /background: #fafafb;/);
  assert.match(th, /font-size: 12px;/);
});

test("v3.0.0 look: the import message keeps its amber warning; no privacy badge and no style of it", () => {
  const css = repoFile("style.css");
  assert.match(cssRule(css, ".status-panel.warning"), /background: var\(--warning-soft\);/);
  assert.doesNotMatch(css, /\.privacy-badge/);
});

// ---- The look of the page ----
test("v3.0.0 look2: the top bar has only the icon and the wordmark (no subtitle, no privacy badge); the footer only the GitHub link", () => {
  const html = indexHtmlSource();
  const css = repoFile("style.css");
  const header = html.slice(html.indexOf('<header class="app-header">'), html.indexOf("</header>", html.indexOf('<header class="app-header">')));
  // The icon and the name as shapes; the link's label and the wordmark's say the name.
  assert.match(header, /<svg class="brand-icon" viewBox="0 0 16 16" aria-hidden="true">/);
  assert.match(header, /<svg class="brand-wordmark" viewBox="-20 -790 4004 880" role="img" aria-label="Unmess">/);
  assert.doesNotMatch(header, /<strong>/);
  assert.doesNotMatch(header, /<small>|brand-mark|privacy-badge|数据仅在浏览器本地处理/);
  assert.doesNotMatch(html, /brand-mark|privacy-badge/);
  assert.doesNotMatch(css, /\.brand-mark|\.privacy-badge|\.brand-copy small/);
  assert.match(html, /<title>Unmess \| 查出并改好 CSV、Excel 表格里的问题<\/title>/);
  const footer = html.slice(html.indexOf('<footer class="app-footer">'), html.indexOf("</footer>"));
  assert.equal((footer.match(/<p>/g) || []).length, 1);
  assert.match(footer, /<p><a class="footer-github-link" href="https:\/\/github\.com\/wy-data-30\/sheet-checkup">[\s\S]*<span>GitHub 仓库<\/span><\/a><\/p>/);
  assert.doesNotMatch(footer, /表格数据体检工具|表格体检|Unmess|检查 CSV、Excel 表格的数据问题|不会上传到服务器|<strong>/);
  // The privacy sentences that stay: under the upload title and at the foot of the sidebar.
  assert.ok(html.includes('<p class="product-description"><span class="say-mouse">查出问题，改好，导出干净的表。不用安装，表格不会离开这台电脑。</span><span class="say-touch">查出问题，改好，导出干净的表。不用安装，表格不会离开这台设备。</span></p>'));
  assert.match(html, /<p class="sidebar-privacy">表格只在这台电脑的浏览器里处理，不会上传。<\/p>/);
  const footerRule = cssRule(css, ".app-footer");
  assert.match(footerRule, /justify-content: flex-end;/);
  assert.match(footerRule, /font-size: 12px;/);
  assert.match(footerRule, /color: var\(--text-secondary\);/);
});

test("v3.0.0 look2: module titles are 17 px without a rule; no aside next to any of them (v4.4.0)", () => {
  const html = indexHtmlSource();
  const css = repoFile("style.css");
  const heading = cssRule(css, ".section-heading");
  assert.doesNotMatch(heading, /border-bottom|padding-bottom/);
  assert.match(heading, /margin-bottom: 14px;/);
  const h2 = cssRule(css, ".section-heading h2");
  assert.match(h2, /font-size: 17px;/);
  assert.match(h2, /font-weight: 600;/);
  assert.match(h2, /letter-spacing: 0;/);
  assert.doesNotMatch(html, /系统已自动推断字段类型|本模块始终基于导入的原始数据计算|分类、数值和日期条件可以同时应用/);
  assert.doesNotMatch(html + css, /section-aside|section-title-line/);
  assert.doesNotMatch(html, /不受筛选影响/);
  assert.equal((html.match(/class="filter-scope"/g) || []).length, 2);
});

test("v3.0.0 look2: the report's tables carry no class for number columns", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const report = orders.evaluate("buildHtmlReport(buildReportData(new Date(2026, 0, 1)))");
  assert.doesNotMatch(report, /class="num/);
});

test("v3.0.0 look2: subheadings inside modules are 15 px, weight 600 (the export headings no longer look like module titles; v3.4.0: but the checkup's 17 px)", () => {
  const css = repoFile("style.css");
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((match) => [match[1].trim().replace(/\s+/g, " "), match[2]])
    .filter(([selector, body]) => /(?:^|[ ,])(?:[^ ,]* )?h3$|\.subsection-title$/.test(selector) && /font-size:/.test(body));
  // The checkup's 需要处理 (and later 其他发现, 已处理) is the one exception, 17 px / 600;
  // its cards' titles are h4 (15 px / 600).
  const checkup = found.filter(([selector]) => selector === ".checkup-caption h3");
  assert.equal(checkup.length, 1);
  assert.match(checkup[0][1], /font-size: 17px;/);
  assert.match(checkup[0][1], /font-weight: 600;/);
  const rules = found.filter(([selector]) => selector !== ".checkup-caption h3");
  const selectors = rules.map(([selector]) => selector);
  assert.deepEqual(selectors, [".statistics-head h3", ".export-item h3"]);
  rules.forEach(([selector, body]) => {
    assert.match(body, /font-size: 15px;/, selector);
    assert.match(body, /font-weight: 600;/, selector);
  });
});

test("v3.0.0 look2: the upload icon has no tinted square; the two upload buttons have no icon", () => {
  const html = indexHtmlSource();
  assert.match(html, /<label class="file-button" for="csvFile">选择数据文件<\/label>/);
  assert.match(html, /<button id="loadSample" class="secondary-button" type="button">使用示例数据<\/button>/);
  assert.match(html, /<span class="upload-icon" aria-hidden="true">\s*<svg viewBox="0 0 48 48">/);
  const icon = cssRule(repoFile("style.css"), ".upload-icon");
  assert.doesNotMatch(icon, /background|border-radius/);
  assert.match(icon, /color: var\(--primary\);/);
});

function findOldWordsInProductScope(scope, hits) {
  for (const [id, element] of scope.elements) {
    findOldProductWords(`#${id}.textContent`, element.textContent, hits);
    findOldProductWords(`#${id}.innerHTML`, element.innerHTML, hits);
  }
}

test("v3.0.1 rename: the old product name and report title never appear; the new name is exact", async () => {
  const hits = [];
  const html = indexHtmlSource().replace(/<!--[\s\S]*?-->/g, "");
  findOldProductWords("index.html", html, hits);
  assert.equal((html.match(/<title>([^<]*)<\/title>/) || [])[1], "Unmess | 查出并改好 CSV、Excel 表格里的问题");
  assert.equal((html.match(/<a class="brand" href="#mainContent" aria-label="([^"]*)">/) || [])[1], "Unmess 首页");
  const header = html.slice(html.indexOf('<header class="app-header">'), html.indexOf("</header>"));
  assert.deepEqual(header.match(/<svg class="brand-wordmark"[^>]*aria-label="([^"]*)">/).slice(1), ["Unmess"]);
  for (const label of html.match(/aria-label="[^"]*"/g) || []) findOldProductWords("index.html aria-label", label, hits);

  // The name must not shrink beside the module links (642-790 px): the icon and the wordmark have fixed sizes.
  const css = repoFile("style.css");
  for (const [selector, width, height] of [[".brand-icon", 24, 24], [".brand-wordmark", 132, 29]]) {
    const rule = cssRule(css, selector);
    assert.match(rule, /flex: none;/, selector);
    assert.match(rule, new RegExp(`width: ${width}px;\\s*height: ${height}px;`), selector);
  }
  assert.doesNotMatch(css, /brand-copy/);

  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  findOldWordsInProductScope(orders, hits);
  const { html: reportHtml } = reportOf(orders);
  findOldProductWords("html report", reportHtml, hits);
  assert.equal((reportHtml.match(/<title>([^<]*)<\/title>/) || [])[1], "sample-orders.csv - 体检报告");
  assert.deepEqual(reportHtml.match(/<h1>[^<]*<\/h1>/g), ["<h1>体检报告</h1>"]);
  assert.equal((reportHtml.match(/<footer>由 <a href="([^"]*)">([^<]*)<\/a> /) || []).slice(1).join(" "), `${RENAME_REPO_URL} Unmess`);
  for (const text of [html, reportHtml]) assert.ok(text.includes(RENAME_REPO_URL));

  const names = [
    orders.evaluate(`buildReportFileName("html", new Date(2026, 10, 15))`),
    orders.evaluate(`buildCleanedFileName("csv", new Date(2026, 10, 15))`), orders.evaluate(`buildCleanedFileName("changes", new Date(2026, 10, 15))`),
    ...JSON.parse(orders.evaluate("JSON.stringify(state.problemCategories.map((category) => buildProblemRowsFileName(category, new Date(2026, 10, 15))))"))
  ];
  assert.ok(names.length > 6);
  // 19 names, the cleaned table and its change list among them.
  assert.equal(names.length, 19);
  for (const name of names) {
    assert.ok(name.startsWith("sample-orders"), name);
    findOldProductWords("file name", name, hits);
    assert.ok(!name.includes("Unmess"), name);
  }
  assert.deepEqual(hits.slice(0, 20), [], `${hits.length} hits`);
});

// ---- A file dragged over the page ----
test("v4.1.1 drag: on the home page a file can be let go anywhere; only the drop area changes while it is over the page", async () => {
  const page = await v410Page();
  page.evaluate("showUploadPage()");
  const dragging = () => page.evaluate('dom.dropZone.classList.contains("dragging")');
  assert.equal(dragging(), false);
  for (const type of ["dragenter", "dragover"]) {
    assert.equal(v411Drag(page, type).prevented, 1, type);
    assert.equal(dragging(), true, type);
  }
  // From one element to another within the page: still dragging. Out of the window, or Esc: not any more.
  v411Drag(page, "dragleave", { relatedTarget: {} });
  assert.equal(dragging(), true);
  v411Drag(page, "dragleave");
  assert.equal(dragging(), false);
  v411Drag(page, "dragover");
  const drop = v411Drag(page, "drop", { files: [v410File("表三.csv", "a,b\n1,2\n")] });
  assert.deepEqual([drop.prevented, dragging()], [1, false]);
  await v410Wait(() => page.evaluate("state.sourceFileName") === "表三.csv", "the dropped file");
});

test("v4.1.1 drag: while the dialog asks about changes not exported, the page behind it does not react to a file", async () => {
  const page = await v410Page();
  page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  const asked = v411Drop(page, v410File("表三.csv", "a,b\n1,2\n"));
  assert.equal(asked.prevented, 1);
  assert.equal(page.evaluate("isLeaveDialogOpen()"), true);
  for (const type of ["dragenter", "dragover", "drop"]) {
    // (handleDialogFileDrag() stops the browser and says 先处理上面的对话框.)
    assert.equal(v411Drag(page, type, { files: [v410File("表四.csv", "a\n1\n")] }).prevented, 0, type);
    assert.equal(page.evaluate('dom.dropZone.classList.contains("dragging")'), false, type);
  }
  assert.equal(page.evaluate("state.sourceFileName"), "表一.csv");
});

// One drop reaches both handlers on the window, in the order script.js adds them:
// the drop that opens the dialog must not go on to handleDialogFileDrag() as a second file.
test("v4.1.1 drag: the drop that opens the dialog does not say 先处理上面的对话框; the next one does", async () => {
  const page = await v410Page();
  page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  page.evaluate("showUploadPage()");
  const script = repoFile("script.js");
  const order = [
    ["handleDialogFileDrag", script.indexOf('window.addEventListener("drop", handleDialogFileDrag);')],
    ["handlePageFileDrag", script.indexOf("window.addEventListener(eventName, handlePageFileDrag)")]
  ];
  order.forEach(([name, index]) => assert.ok(index >= 0, name));
  order.sort((left, right) => left[1] - right[1]);
  const drop = (name) => {
    put(page.context, "__windowDrop", { type: "drop", preventDefault() {}, dataTransfer: { types: ["Files"], files: [v410File(name, "a,b\n1,2\n")] } });
    order.forEach(([handler]) => page.evaluate(`${handler}(__windowDrop)`));
    return [page.evaluate("isLeaveDialogOpen()"), textOf(page, "leaveDialogMessage"), page.evaluate("state.sourceFileName")];
  };
  assert.deepEqual(drop("表三.csv"), [true, "", "表一.csv"]);
  assert.deepEqual(drop("表四.csv"), [true, "先处理上面的对话框", "表一.csv"]);
});

// Which of the three titles shows is CSS only, which the fake DOM cannot see: the rules themselves are kept here.
test("v4.1.1 touch: a screen with no mouse asks to open a table instead of dragging one, whatever its width", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const hidden = css.match(/\n\.say-touch,\n\.say-drop,\n\.upload-panel\.dragging \.say-mouse \{\s*display: none;\s*\}/);
  assert.ok(hidden, "with a mouse: .say-mouse alone; while dragging: .say-drop alone");
  assert.match(css, /\n\.upload-panel\.dragging \.say-drop \{\s*display: inline;\s*\}/);
  const queries = [...css.matchAll(/@media ([^{]*(?:hover|pointer)[^{]*) \{/g)].map((match) => match[1]);
  assert.deepEqual(queries, ["(hover: none) and (pointer: coarse)"]);
  const start = css.indexOf("@media (hover: none) and (pointer: coarse) {");
  assert.ok(start > hidden.index, "after the rules it changes");
  const block = css.slice(start, css.indexOf("\n}\n", start));
  assert.deepEqual([...block.matchAll(/\n  ([^\n{]+) \{\s*([^}]*?)\s*\}/g)].map((match) => [match[1], match[2]]), [
    [".say-mouse", "display: none;"],
    [".say-touch", "display: inline;"],
    [".upload-panel.dragging .say-touch", "display: none;"],
    [".upload-panel:not(.dragging)", "border: 1px solid var(--card-border);"]
  ]);
});

test("v4.1.1 drag: text or a link is left to the browser; with a table open a file is stopped and not imported", async () => {
  const page = await v410Page();
  const dragging = () => page.evaluate('dom.dropZone.classList.contains("dragging")');
  // The analysis is on the page: the browser does not open the file, the table stays.
  assert.equal(page.evaluate('document.body.classList.contains("has-results")'), true);
  for (const type of ["dragenter", "dragover", "drop"]) {
    const event = v411Drag(page, type, { files: [v410File("表三.csv", "a,b\n1,2\n")] });
    assert.deepEqual([event.prevented, event.dataTransfer.dropEffect, dragging()], [1, "none", false], type);
  }
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(page.evaluate("state.sourceFileName"), "表一.csv");
  page.evaluate("showUploadPage()");
  for (const types of [["text/plain"], ["text/uri-list", "text/html"]]) {
    for (const type of ["dragenter", "dragover", "drop"]) {
      const event = v411Drag(page, type, { types });
      assert.deepEqual([event.prevented, dragging()], [0, false], `${types} ${type}`);
    }
  }
  const script = repoFile("script.js");
  assert.ok(script.includes('["dragenter", "dragover", "dragleave", "drop"].forEach((eventName) => window.addEventListener(eventName, handlePageFileDrag));'));
  assert.doesNotMatch(script, /dom\.dropZone\.addEventListener/);
  // While it is dragged the card keeps its size: only the border's and the ground's color and the title change.
  const css = repoFile("style.css");
  assert.equal(cssRule(css, ".upload-panel.dragging").replace(/\s+/g, " ").trim(), "border-color: var(--primary); background: var(--primary-soft);");
});

test("v4.1.0 ①: the home page and the hidden title say what the page does now; the sample table has a column of what it can be fixed to", async () => {
  const html = indexHtmlSource();
  assert.match(html, /<title>Unmess \| 查出并改好 CSV、Excel 表格里的问题<\/title>/);
  assert.match(html, /<h1 id="heroTitle">把表格整理干净<\/h1>/);
  assert.ok(html.includes('<p class="product-description"><span class="say-mouse">查出问题，改好，导出干净的表。不用安装，表格不会离开这台电脑。</span><span class="say-touch">查出问题，改好，导出干净的表。不用安装，表格不会离开这台设备。</span></p>'));
  assert.match(html, /<h2 id="samplePreviewTitle">会帮你查出来，也能一起改掉<\/h2>/);
  assert.match(html, /<h2 id="reportTitle" class="visually-hidden" tabindex="-1">表格工作区<\/h2>/);
  const section = html.slice(html.indexOf('<section class="sample-preview"'), html.indexOf("</section>", html.indexOf('<section class="sample-preview"')));
  assert.match(section, /<thead><tr><th>行<\/th><th>订单编号<\/th><th>下单日期<\/th><th>城市<\/th><th class="col-extra">客户<\/th><th class="col-extra">产品<\/th><th class="col-extra">数量<\/th><th>金额<\/th><th>查出来的问题<\/th><th>可以改成<\/th><\/tr><\/thead>/);
  const rows = [...section.matchAll(/<tr><td>(\d+)<\/td>.*?<\/tr>/g)].map((match) => {
    const cells = [...match[0].matchAll(/<td( class="[^"]*")?>(.*?)<\/td>/g)];
    assert.equal(cells.length, 10, match[1]);
    const last = cells[9];
    return [match[1], last[1] || "", last[2]];
  });
  assert.deepEqual(rows, [
    ["8", ' class="sample-fix"', "2026-01-28"],
    ["12", ' class="sample-fix"', "北京"],
    ["15", ' class="sample-fix"', ""],
    ["16", ' class="sample-fix"', "删除这一行"],
    ["28", ' class="sample-fix"', "（空值）或填上金额"],
    ["45", ' class="sample-fix"', "删除这一行"]
  ]);
  assert.match(indexHtmlSource(), /<th>可以改成<\/th>/);
  const scope = await importCsvInLanguage(readExampleCsv("orders-2025-en.csv"), "sample-orders-en.csv", "en");
  const english = JSON.parse(scope.evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual(["page.title", "hero.title", "hero.description", "sample.title", "workspace.title", "sample.fixedTo", "sample.fixGarbled", "sample.fixDate", "sample.fixDelete", "sample.fixBlank"].map((key) => english[key]), [
    "Unmess | Find and fix problems in CSV and Excel files",
    "Clean up your spreadsheet",
    "Find the problems, fix them, export a clean table. Nothing to install; your file never leaves this computer.",
    "What it finds and helps you fix",
    "Workspace",
    "Can be fixed to",
    "San José",
    "2026-01-28",
    "Delete this row",
    "(blank) or fill in the amount"
  ]);
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(cssRule(css, ".sample-preview-table td.sample-fix"), /color: var\(--primary\);/);
});

test("v4.1.0 ①: the navigation, the modules and their order", async () => {
  const html = indexHtmlSource();
  const nav = [...html.slice(html.indexOf('id="moduleNav"'), html.indexOf("</nav>", html.indexOf('id="moduleNav"'))).matchAll(/<a[^>]* href="#(\w+)"[^>]*>([^<]+)<\/a>/g)].map((match) => [match[1], match[2]]);
  const order = ["overviewSection", "dataSection", "statisticsSection"];
  assert.deepEqual(nav.map(([id]) => id), order);
  assert.deepEqual(nav.map(([, text]) => text), ["数据体检", "数据表", "统计"]);
  const sections = [...html.matchAll(/<section id="(\w+Section)" class="section-block/g)].map((match) => match[1]);
  assert.deepEqual(sections, order);
  assert.ok(repoFile("script.js").includes(`const MODULE_IDS = ${JSON.stringify(order).replace(/","/g, '", "')};`));
});

test("v4.4.0: the page 数据质量 is gone; its old address opens the first page like any other", async () => {
  const html = indexHtmlSource();
  assert.doesNotMatch(html + ["script.js", "style.css"].map(repoFile).join("\n"), /qualitySection/);
  // Nothing reads the address's #part, so #qualitySection cannot ask for a page that is not there.
  assert.doesNotMatch(APP_SCRIPT_FILES.map(repoFile).join("\n"), /location\??\.hash|hashchange/);
  const scope = await importCsvFile("名,额\r\nA,10\r\nB,\r\n");
  scope.evaluate('showModule("qualitySection")');
  assert.equal(scope.evaluate("document.body.dataset.module"), "overviewSection");
});

// ---- No button is printed, the row numbers are ----
test("v4.1.0 ⑪c: print hides every button but the row numbers (the cards' samples, the findings' rows) and the findings, whose button is their text", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const print = css.slice(css.indexOf("@media print {"), css.indexOf("@media (prefers-reduced-motion"));
  const rule = print.match(/\n  button((?::not\(\.[\w-]+\))+) \{\n    display: none !important;\n  \}/);
  assert.ok(rule, "the rule for every button");
  const kept = [...rule[1].matchAll(/:not\(\.([\w-]+)\)/g)].map((match) => match[1]);
  assert.deepEqual(kept, ["problem-line-button", "checkup-sample-line", "checkup-finding"]);
  // Nothing in print hides the kept ones, or the row cells of the data table (td, not buttons).
  for (const [, selectors] of print.matchAll(/([^{}]+)\{[^{}]*display: none !important;[^{}]*\}/g)) {
    for (const name of [...kept, "data-line", "data-row-line"]) {
      if (!selectors.includes("button:not(")) assert.doesNotMatch(selectors, new RegExp(`\\.${name}(?![\\w-])(?!\\))`), name);
    }
  }
  // The kept classes are drawn by the app, on buttons; no button of the page itself has one.
  const app = readAppPages();
  for (const name of kept) assert.match(app, new RegExp(`<button[^>]*class="(?:[^"]* )?${name}[" ]`), name);
  const still = [...indexHtmlSource().matchAll(/<button[^>]*class="([^"]*)"/g)].filter((match) => kept.some((name) => match[1].split(" ").includes(name)));
  assert.equal(still.length, 0);
});


// ---- The filter and custom analysis pages are gone ----

const V420_GONE_IDS = [
  "sidebarFilterSummary", "globalClearFilters", "checkupOpenCharts", "overviewCards", "filterSection",
  "filterSectionTitle", "filterOriginalCount", "filterCurrentCount", "filterExcludedCount", "filterNotCountedItem",
  "filterNotCountedCount", "categoryFilterSelectionCount", "categoryFilterField", "categoryFilterControls",
  "categoryFilterSearch", "selectAllCategoryValues", "clearCategoryValues", "categoryFilterValues",
  "categoryFilterEmpty", "numericFilterRange", "numericFilterField", "numericFilterMin", "numericFilterMax",
  "dateFilterRange", "dateFilterField", "dateFilterStart", "dateFilterEnd", "filterMessage", "clearAllFilters",
  "applyFilters", "dataExportFilteredBefore", "dataExportFilteredCount", "dataExportFilteredAfter",
  "dataExportExcludedNote", "exportFilteredCsv", "filterExportStatus", "customSection", "customSectionTitle",
  "customContainsNote", "v2MetricField", "v2GroupField", "v2AggregateMethod", "v2DateField", "v2AnalyzeButton",
  "v2FieldPrompt", "v2AnalysisResults", "v2SummaryCards", "v2ResultSummary", "v2PrimaryTableTitle",
  "v2PrimaryTable", "v2TopGroupTitle", "v2TopGroupChart", "v2TopGroupChartEmpty", "v2TrendCard", "v2TrendTitle",
  "v2SelectedTrendChart", "v2SelectedTrendChartEmpty", "v2SumTable", "v2AvgTable"
];

test("v4.2.0 ①: the filter and custom analysis pages are gone: none of their ids, functions or state", () => {
  const html = indexHtmlSource();
  assert.deepEqual([...html.matchAll(/<section id="(\w+)" class="section-block/g)].map((match) => match[1]),
    ["overviewSection", "dataSection", "statisticsSection"]);
  const code = [...APP_PAGE_FILES, "edits.js", "rules.js", "importer.js", "report.js", "script.js", "quality.js", "stats.js", "format.js"].map(repoFile).join("\n");
  for (const id of V420_GONE_IDS) {
    assert.ok(!html.includes(`"${id}"`), id);
    assert.doesNotMatch(code, new RegExp(`["']${id}["']|\\bdom\\.${id}\\b`), id);
  }
  const scope = createScriptContext();
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(["filters", "filteredRows", "filterSourceRows", "customAnalysis", "filterMessage"].filter((key) => key in state))')), []);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(["applyFilters", "clearAllFilters", "filterRowsByConfig", "getAnalysisRows", "renderV2Analysis", "exportProcessedCsv"].filter((name) => new Function(`return typeof ${name}`)() !== "undefined" || typeof globalThis[name] !== "undefined"))')), []);
  for (const key of Object.keys(JSON.parse(scope.evaluate("JSON.stringify(I18N_EN)")))) assert.doesNotMatch(key, /^(filter|custom)\./);
});

test("v4.2.0 ①: the scope line and the notes of what the results hold follow every import, edit, type change and language", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const said = () => [textOf(orders, "globalFilterSummary"), ...containsNotes(orders).map(Boolean)];
  // As imported: the line of this file, and the notes that the results hold a total and a repeated row.
  assert.deepEqual(said(), ["全部 42 行", true]);
  orders.evaluate('__keepTotals(); __deleteRepeats()');
  assert.deepEqual(said(), ["40 行（删掉 1 行，另有 1 行合计不算进来）", false]);
  // A type change after which nothing is a suspected total: the kept one stays kept.
  orders.evaluate('["数量", "金额"].forEach((field) => changeFieldType(field, "ignore"))');
  assert.equal(orders.evaluate("state.suspectedTotals.length"), 0);
  assert.deepEqual(said(), ["40 行（删掉 1 行，另有 1 行合计不算进来）", false]);
  orders.evaluate('__remindTotals(); undoTableStep(); applyTableStep({ kind: "deleteRows", rows: [0] })');
  assert.deepEqual(said(), ["41 行（删掉 1 行）", true]);
  switchLanguage(orders, "en");
  assert.deepEqual(said(), ["41 rows (1 deleted)", true]);
  // Another file: its own line.
  commitRows(orders, ["名称", "金额"], Array.from({ length: 6 }, (_, i) => ({ 名称: `n${i}`, 金额: String(i * 7 % 5 + 1) })), "another.csv");
  assert.deepEqual(said(), ["All 6 rows", false]);
});

test("v4.2.0 ①: the report says the rows left out at the end of the data scale, in both languages, and nothing without them", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const size = () => ["zh", "en"].map((language) => {
    switchLanguage(orders, language);
    const { html } = reportOf(orders);
    const sections = html.split("<section>").filter((section) => /<h2>(数据规模|Data size)<\/h2>/.test(section));
    assert.equal(sections.length, 1);
    assert.doesNotMatch(html, /筛选条件|未设置筛选|筛除行数|自定义|数据质量部分|No filters|Rows filtered out|Breakdown|data quality part/);
    return (sections[0].match(/<p>([^<]*)<\/p>\s*<\/section>/) || [null, null])[1];
  });
  assert.deepEqual(size(), [null, null]);
  orders.evaluate('__keepTotals(); __deleteRepeats()');
  assert.deepEqual(size(), ["留着的合计行 1 行（第 44 行）：表里有，统计没算。", "1 total row kept as is (row 44): in the table, not counted in the statistics."]);
});

// ---- Four small fixes ----

// A declaration as it applies to a selector of its own or in a list, the last one written winning; scope: the CSS to
// read (a media query's inside, or the sheet without any).
const v426bValue = (css, selector, property) => {
  let value = null;
  for (const [, selectors, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(",").map((part) => part.trim()).includes(selector)) continue;
    const found = [...body.matchAll(new RegExp(`(?:^|[;\\s])${property}: ([^;]+);`, "g"))].pop();
    if (found) value = found[1];
  }
  return value;
};
const v426bMedia = (css, query) => {
  const blocks = [];
  for (let at = css.indexOf(`\n${query} {\n`); at >= 0; at = css.indexOf(`\n${query} {\n`, at + 1)) blocks.push(css.slice(at + query.length + 3, css.indexOf("\n}", at)));
  return blocks.join("\n");
};
const v426bOutsideMedia = (css) => css.replace(/\n@media [^\n]*\{\n[\s\S]*?\n\}/g, "\n");

test("v4.2.0 ⑥b: the title of 数据表 is as large and as bold as the other pages'", () => {
  const css = v426bOutsideMedia(repoFile("style.css").replace(/\r\n/g, "\n"));
  const look = (selector) => ["font-size", "font-weight", "letter-spacing"].map((property) => v426bValue(css, selector, property));
  assert.deepEqual(look(".section-heading h2"), ["17px", "600", "0"]);
  assert.deepEqual(look(".data-toolbar h2"), look(".section-heading h2"));
});

test("v4.2.0 ⑥b: on a phone the top bar's buttons are 8 px from the top of the window", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const phone = v426bMedia(css, "@media (max-width: 640px)");
  const bar = "body.has-results .header-inner";
  assert.deepEqual([v426bValue(phone, bar, "padding-top"), v426bValue(phone, bar, "padding-bottom"), v426bValue(phone, bar, "gap")], ["8px", "6px", "4px 8px"]);
  assert.equal(v426bValue(v426bOutsideMedia(css), ".header-inner", "padding"), "0 16px", "wider windows as before");
});

test("v4.2.0 ⑥b: 当前状态 shows only with a line under it", async () => {
  // The style hides the title's block while each of its lines has the class hidden; the lines are all it holds.
  const css = v426bOutsideMedia(repoFile("style.css").replace(/\r\n/g, "\n"));
  assert.equal(v426bValue(css, ".sidebar-section:has(> .sidebar-status):not(:has(> .sidebar-status > div:not(.hidden)))", "display"), "none");
  const html = indexHtmlSource();
  const section = html.match(/<div class="sidebar-section">\s*<h3 class="sidebar-subtitle">当前状态<\/h3>\s*<dl class="sidebar-status">([\s\S]*?)<\/dl>\s*<\/div>/);
  const lines = [...section[1].matchAll(/<div id="(\w+)" class="hidden">/g)].map((match) => match[1]);
  assert.deepEqual([lines, section[1].match(/<div\b/g).length], [["sidebarTypesRow", "sidebarChangesRow"], 2]);
  const shown = (scope) => lines.filter((id) => !isHidden(scope, id));
  const csv = fs.readFileSync(path.join(__dirname, "fixtures", "stage3", "分区小计表.csv"), "utf8");
  const scope = await importCsvFile(csv, "分区小计表.csv");
  assert.deepEqual(shown(scope), []);
  scope.evaluate('changeFieldType(state.fields[0], "ignore")');
  assert.deepEqual(shown(scope), ["sidebarTypesRow"]);
  scope.evaluate("restoreAutomaticFieldTypes()");
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: state.fields[0], value: "改" }] })');
  assert.deepEqual(shown(scope), ["sidebarChangesRow"]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(shown(scope), []);
});

test("v4.2.0 ⑥b: the menus, the export panel and the floating 怎么操作 have the stronger border; the cards and the panel beside the table do not", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const edge = (text, selector) => v426bValue(text, selector, "border-color");
  const sheet = v426bOutsideMedia(css);
  for (const selector of [".field-type-menu", ".data-row-menu", ".export-panel"]) {
    assert.equal(edge(sheet, selector), "var(--border-strong)", selector);
    assert.ok(css.lastIndexOf("border-color: var(--border-strong);") > css.indexOf(`\n${selector} {`), `${selector}: after its own rule`);
  }
  assert.equal(edge(v426bMedia(css, "@media (max-width: 1279px)"), ".data-how-to"), "var(--border-strong)");
  assert.equal(edge(sheet, ".data-how-to"), null, "beside the table it is a card");
  assert.match(css, /\n  --border-strong: rgba\(28, 28, 30, 0\.18\);\n/);
  assert.match(css, /\n  --card-border: rgba\(28, 28, 30, 0\.07\);\n/);
});

// What the printed pages show, not only which buttons are hidden.
test("v4.2.0 print: the cells of the table wrap and have no width limit, so the last columns are on the paper; the arrows beside the column names are not printed", () => {
  const print = repoFile("style.css").replace(/\r\n/g, "\n").match(/@media print \{([\s\S]*?)\n\}/)[1].replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...print.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selectors: match[1].split(",").map((one) => one.trim()), body: match[2] }));
  // The last declaration of a property in the rules that name this selector exactly.
  const value = (selector, property) => rules.filter((rule) => rule.selectors.includes(selector)).flatMap((rule) => [...rule.body.matchAll(/([\w-]+):\s*([^;]+);/g)]).filter((match) => match[1] === property).map((match) => match[2]).pop();
  for (const cell of [".data-table th", ".data-table td", ".data-table tbody td"]) {
    const said = ["max-width", "height", "padding", "font-size", "overflow", "overflow-wrap", "white-space"].map((property) => value(cell, property));
    assert.deepEqual(said, ["none", "auto", "4px", "12px", "visible", "break-word", "normal"], cell);
  }
  assert.equal(value(".data-table-wrap", "overflow"), "visible");
  // The row number stays on one line and does not stick to the side.
  for (const line of [".data-table .data-line", ".data-table .data-line-head"]) assert.deepEqual([value(line, "white-space"), value(line, "position")], ["nowrap", "static"], line);
  // The arrow on the screen is in this rule's ::after; in print the same selector has no content.
  const arrow = ".data-table thead th:not(.data-line-head):not(.is-dropped)::after";
  assert.equal(value(arrow, "content"), "none");
  const screen = repoFile("style.css").replace(/\r\n/g, "\n").split("@media print {")[0];
  const at = screen.indexOf(`${arrow} {`);
  assert.ok(at >= 0, "the arrow's rule on the screen");
  assert.match(screen.slice(at, screen.indexOf("}", at)), /content: "▾"/);
});

// What a rule of the block says, by its selector alone in its list: the last value of each property.
const v440Rules = (block) => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const text = [...css.matchAll(/\n@media ([^{]+) \{([\s\S]*?)\n\}/g)].filter((match) => match[1] === block).map((match) => match[2]).join("\n");
  const rules = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selectors: match[1].split(",").map((one) => one.trim()), body: match[2] }));
  return (selector, property) => rules.filter((rule) => rule.selectors.includes(selector)).flatMap((rule) => [...rule.body.matchAll(/([\w-]+):\s*([^;]+);/g)]).filter((match) => match[1] === property).map((match) => match[2]).pop();
};

test("v4.4.0 phones: the bar's buttons are 44 high, three of one width in a row, the places first; what only some kinds have goes on after 不用改", () => {
  const phone = v440Rules("(max-width: 640px)");
  assert.deepEqual([phone(".data-jump-buttons", "display"), phone(".data-jump-buttons", "grid-template-columns"), phone(".data-jump-buttons", "width")], ["grid", "repeat(3, minmax(0, 1fr))", "100%"]);
  // Two lines where the words do not fit (Back to Checkup at 360), never cut.
  assert.deepEqual([phone(".data-jump-buttons button", "min-height"), phone(".data-jump-buttons button", "white-space")], ["44px", "normal"]);
  assert.equal(phone(".checkup-findings-list .finding-go", "min-height"), "44px");
  // Every button of the bar has its place.
  const html = indexHtmlSource();
  const buttons = [...html.slice(html.indexOf('class="data-jump-buttons"'), html.indexOf("</span>", html.indexOf('class="data-jump-buttons"'))).matchAll(/<button id="(\w+)"/g)].map((match) => match[1]);
  const placed = buttons.map((id) => [Number(phone(`#${id}`, "order")), id]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(placed.map(([, id]) => id).filter((id) => id !== "dataJumpDeleteRow"), ["dataJumpPrev", "dataJumpNext", "dataJumpKeep", "dataJumpDropColumn", "dataJumpBack", "dataJumpExport", "dataJumpClose"]);
  assert.equal(phone("#dataJumpDeleteRow", "order"), phone("#dataJumpDropColumn", "order"));
});

test("v4.4.0 print: the first page starts on the first sheet and only its parts stay whole; the import message is not printed; bars, ranges, dots and the cards' marks keep their colours", () => {
  const print = v440Rules("print");
  assert.equal(print(".section-block", "break-inside"), "avoid");
  assert.equal(print("#overviewSection", "break-inside"), "auto");
  for (const part of [".checkup-panel", ".checkup-card", ".checkup-finding", ".finding-line", ".checkup-checked-item", ".checkup-handled-item"]) assert.equal(print(part, "break-inside"), "avoid", part);
  // A title stays with what is under it.
  for (const title of [".checkup-caption", ".finding-fold > .checkup-finding"]) assert.equal(print(title, "break-after"), "avoid", title);
  assert.equal(print(".status-note", "display"), "none !important");
  assert.equal(print(".print-only", "display"), "block");
  assert.match(cssRule(repoFile("style.css"), ".print-only"), /display: none;/);
  for (const mark of [".checkup-segment", ".finding-bar", ".finding-bar span", ".finding-track", ".finding-track *", ".checkup-card-icon", ".checkup-others::before", ".checkup-legend-item.is-multi::before"]) {
    assert.equal(print(mark, "print-color-adjust"), "exact", mark);
  }
});

test("v4.4.0 print: the first line is the file and its size, in the language of the page, and goes with the file", async () => {
  // Before every page of results, out of sight on the screen.
  const html = indexHtmlSource();
  assertInOrder(html, ['id="results"', '<p id="printFileLine" class="print-only"></p>', 'id="moduleStage"', 'id="overviewSection"']);
  const scope = await importCsvFile("名,额\r\nA,10\r\nB,20\r\n", "店.csv");
  const line = () => scope.elements.get("printFileLine").textContent;
  assert.equal(line(), "店.csv\u30002 行 × 2 列");
  switchLanguage(scope, "en");
  assert.equal(line(), "店.csv · 2 rows × 2 columns");
  put(scope.context, "__one", [{ 城市: "上海" }]);
  scope.evaluate('commitTabularData(["城市"], __one, "b.xlsx", beginImport(), [], "表二")');
  assert.equal(line(), "b.xlsx · 表二 · 1 row × 1 column");
  scope.evaluate("resetAnalysisState()");
  assert.equal(line(), "");
});

test("v4.2.0 print: the dot before a button goes with the button: 看前 10 种 on a text card and 撤销 over the table", async () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const print = css.match(/@media print \{([\s\S]*?)\n\}/)[1];
  assert.match(print, /\n {2}\.screen-only \{\s*display: none !important;\s*\}/);
  assert.equal((css.match(/\.screen-only/g) || []).length, 1, "on the screen the class does nothing");
  // What is left on paper: without the screen-only part; no button and no dot at the end of a line.
  const printed = (html) => html.replace(/<span class="screen-only">[\s\S]*?<\/button><\/span>/g, "");
  const part = (html) => (html.match(/<span class="screen-only"> · <button [^>]*>[^<]*<\/button><\/span>/g) || []).length;
  const texts = Array.from({ length: 12 }, (_, i) => Array(12 - i).fill(`写法${i}`)).flat();
  const { scope } = v423Card(texts, "甲", "category");
  for (const language of ["zh", "en"]) {
    switchLanguage(scope, language);
    for (const opened of [false, true]) {
      scope.evaluate(`state.statisticsView.opened = new Set(${opened ? '["甲"]' : "[]"}); renderStatistics()`);
      const foot = statisticsCard(scope, "甲").match(/<\/ul>([\s\S]*)$/)[1];
      assert.equal(part(foot), 1, `${language} ${opened}`);
      assert.match(foot, /data-statistics-open="0"/);
      assert.doesNotMatch(printed(foot), /·|data-statistics-open/, `${language} ${opened}`);
      assert.match(printed(foot), language === "zh" ? /12 种/ : /12 values/);
    }
  }
  const page = await v410Page({ text: V41D_TABLE });
  page.evaluate('openDataJump({ cardKind: "placeholder" })');
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  page.fire("dataBatchApply", "click");
  const notice = page.elements.get("dataEditNotice").innerHTML;
  assert.equal(part(notice), 1);
  assert.match(notice, /data-edit-undo="true"/);
  assert.equal(printed(notice).replace(/<[^>]+>/g, ""), "一起改了 3 格，都改成了空值");
});

test("v4.4.0 fix focus: the ring of a finding is drawn inside its list, which cuts what is outside", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(css, /\n\.checkup-findings-list \{[^}]*overflow: hidden;/);
  const ring = css.match(/\n\.checkup-findings-list \.checkup-finding:focus-visible \{([^}]*)\}/)[1];
  // As wide as the ring of every button.
  const width = Number(css.match(/\nbutton:focus-visible,[^{]*\{\s*outline: (\d+)px/)[1]);
  assert.ok(Number(ring.match(/outline-offset: (-?\d+)px/)[1]) <= -width);
});
