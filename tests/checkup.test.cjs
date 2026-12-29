// 数据体检页：计数、卡片、其他发现、已处理。
const {
  test, assert, path, createScriptContext, fs, crypto, indexHtmlSource, put, listExampleCsvFiles, readExampleCsv,
  assertInOrder, importStage3Fixture, importWorkbookFile, importCsvFile, STAGE3_IMPORT_FILES, repoFile,
  buildErrorWorkbook, setFieldType, clickSampleButton, sampleOrdersFetchedText, sidebarItems, cssRule,
  sampleWithRowsOut, rebuildKeepingTypes, textOf, htmlText, isHidden, reportPart, importCsvInLanguage, csvOfRows,
  NORMAL_TOTAL_TABLES, CHECKUP_FIXTURES, importCheckupFixture, checkupOf, sampleOrdersEn, CHECKUP_KIND_ORDER,
  importEveryCheckupFile, checkupHtml, checkupClick, findingsOf, switchLanguage, withoutQuoted,
  importRepoFile, jumpState, jumpBar, JUMP_FILES, cardHtml
} = require("./helpers.cjs");


// ---- The sidebar's dots (H) ----
const sidebarDots = (scope) => Object.fromEntries(sidebarItems(scope).filter((row) => row[5].length).map((row) => [row[1], row[5]]));

test("v3.4.0 sidebar dots: one per kind in its fields, in the cards' order; duplicate rows on the first field only; labels in both languages", async () => {
  // Several kinds in one field, in the cards' order (乱表 中文 / English).
  const messy = await importCheckupFixture("messy.csv");
  assert.deepEqual(sidebarDots(messy), {
    订单号: ["整行重复"], 日期: ["认不出的数字或日期", "日期写法混用"], 门店: ["同一个值，写法不一样"], 金额: ["认不出的数字或日期", "像是空值的写法"]
  });
  assert.match(messy.elements.get("sidebarFieldList").innerHTML, /<button type="button" class="sidebar-field-name" data-name-column="1">日期<\/button><span class="sidebar-dots"><span class="sidebar-dot" data-kind="conversion" role="img" title="认不出的数字或日期" aria-label="认不出的数字或日期"><\/span><span class="sidebar-dot" data-kind="dateStyle" role="img" title="日期写法混用" aria-label="日期写法混用"><\/span><\/span><\/li>/);
  const english = await importCheckupFixture("messy-en.csv", "en");
  assert.deepEqual(sidebarDots(english), {
    "Order ID": ["Duplicate rows"], Date: ["Numbers or dates not recognized", "Mixed date formats"], Store: ["Same value, written differently"], Amount: ["Numbers or dates not recognized", "Values that may mean blank"]
  });
  // A language switch writes the labels again.
  switchLanguage(messy, "en");
  assert.deepEqual(sidebarDots(messy).金额, ["Numbers or dates not recognized", "Values that may mean blank"]);
  // Three ID columns: duplicate rows only on the first field; no dot for kinds without a field.
  const roster = await importStage3Fixture("花名册.xlsx");
  assert.deepEqual(JSON.parse(roster.evaluate("JSON.stringify(state.idDuplicates.map((item) => item.field))")), ["工号", "身份证号", "手机号"]);
  assert.deepEqual(sidebarDots(roster), { 工号: ["整行重复"], 入职日期: ["日期写法混用"], 月薪: ["认不出的数字或日期"] });
  const formula = await importStage3Fixture("公式错误.xlsx");
  assert.deepEqual(sidebarDots(formula), { 数量: ["公式错误"], 金额: ["公式错误"], 利润率: ["公式错误"], 备注: ["公式错误"] });
  // The sample's total row has no dot; leaving the duplicate row out takes its dot away, undoing brings it back.
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.deepEqual(Object.keys(sidebarDots(orders)), ["订单编号", "下单日期", "地区", "金额", "销售代表"]);
  orders.evaluate('__deleteRepeats()');
  assert.equal(sidebarDots(orders).订单编号, undefined);
  orders.evaluate('undoTableStep()');
  assert.deepEqual(sidebarDots(orders).订单编号, ["整行重复"]);
  // Treated as blank: the placeholder dots go.
  orders.evaluate("__clearCommonWritings()");
  assert.deepEqual(Object.keys(sidebarDots(orders)), ["订单编号", "下单日期", "地区"]);
  // Nothing to fix: the list is as before, no dots element at all.
  const clean = await importCsvFile(CLEAN_TABLE_CSV, "clean.csv");
  assert.doesNotMatch(clean.elements.get("sidebarFieldList").innerHTML, /sidebar-dot/);
  // The colours are the cards'; the dots never shrink and sit at the end of the row.
  const css = repoFile("style.css");
  for (const kind of ["suspectedTotal", "duplicateRows", "formulaError", "conversion", "placeholder", "dateStyle", "lookAlike", "parseWarnings"]) {
    const card = css.match(new RegExp(`\\.checkup-card\\[data-kind="${kind}"\\] \\.checkup-card-icon \\{ background: (#[0-9a-f]{6}); \\}`))[1];
    assert.match(css, new RegExp(`\\.sidebar-dot\\[data-kind="${kind}"\\] \\{ background: ${card}; \\}`), kind);
  }
  assert.match(cssRule(css, ".sidebar-dots"), /flex: none;[\s\S]*margin-left: auto;/);
});

// Module structure (section 二·6, 二·7, 二·9).

test("v3.0.0 overview: no data preview on the first screen; the table sits in the data module (v3.5.0)", () => {
  const html = indexHtmlSource();
  const overview = html.slice(html.indexOf('id="overviewSection"'), html.indexOf('id="dataSection"'));
  assert.doesNotMatch(overview, /preview|数据预览|<details|<table/);
  assertInOrder(html, [
    '<section id="overviewSection" class="section-block">',
    '<section id="dataSection" class="section-block">',
    '<h2 id="dataSectionTitle" tabindex="-1">数据表</h2>',
    '<table id="dataTable" class="data-table" aria-label="数据表，按 Esc 再按 Tab 离开表格"></table>',
    '<p id="dataPageInfo"',
    '<section id="statisticsSection" class="section-block">'
  ]);
});
const CHECKUP_FIXTURE_BYTES = {
  "messy.csv": [13801, "8d281d08acbff72ecd96861db471f9976eab1b14a5eae25c51244e2cff2115d3"],
  "messy-en.csv": [13408, "026123e068d98b7acef869418ee25e938ffba4035f7f7a76dfb8a15147eeca9a"]
};
const checkupCounts = (scope) => checkupOf(scope).kinds.map(([kind, rows, other]) => [kind, rows, other]);

test("v3.4.0 checkup fixtures: messy.csv and messy-en.csv keep their bytes", () => {
  assert.deepEqual(fs.readdirSync(CHECKUP_FIXTURES).sort(), Object.keys(CHECKUP_FIXTURE_BYTES).sort());
  for (const [fileName, [size, sha256]] of Object.entries(CHECKUP_FIXTURE_BYTES)) {
    const bytes = fs.readFileSync(path.join(CHECKUP_FIXTURES, fileName));
    assert.equal(bytes.length, size, fileName);
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), sha256, fileName);
  }
});

test("v3.4.0 checkup: N and rows per kind on four tables", async () => {
  const zh = checkupOf(await clickSampleButton(sampleOrdersFetchedText()));
  assert.deepEqual(zh.kinds, [
    ["suspectedTotal", 1, 0, [44]], ["duplicateRows", 2, 0, [20, 21]], ["placeholder", 2, 0, [16, 29]],
    ["dateStyle", 5, 0, [12, 19, 25, 36, 39]], ["lookAlike", 2, 0, [10, 32]]
  ]);
  assert.deepEqual([zh.N, zh.multi, zh.total], [12, 0, 42]);
  const en = checkupOf(await sampleOrdersEn());
  assert.deepEqual(en.kinds, [
    ["suspectedTotal", 1, 0, [44]], ["duplicateRows", 2, 0, [20, 21]], ["placeholder", 2, 0, [16, 29]],
    ["dateStyle", 5, 0, [12, 19, 25, 36, 39]], ["lookAlike", 4, 0, [10, 32, 37, 42]]
  ]);
  assert.deepEqual([en.N, en.multi, en.total], [14, 0, 42]);
  const messy = await importCheckupFixture("messy.csv");
  assert.deepEqual(checkupCounts(messy), [["duplicateRows", 24, 2], ["conversion", 22, 4], ["placeholder", 9, 0], ["dateStyle", 9, 0], ["lookAlike", 14, 6], ["parseWarnings", 1, 0]]);
  assert.deepEqual([checkupOf(messy).N, checkupOf(messy).multi, checkupOf(messy).total], [73, 6, 298]);
  const messyEn = await importCheckupFixture("messy-en.csv", "en");
  assert.deepEqual(checkupCounts(messyEn), [["duplicateRows", 24, 2], ["conversion", 24, 6], ["placeholder", 10, 0], ["dateStyle", 10, 0], ["lookAlike", 12, 4], ["parseWarnings", 1, 0]]);
  assert.deepEqual([checkupOf(messyEn).N, checkupOf(messyEn).multi, checkupOf(messyEn).total], [75, 6, 298]);
  // The import keeps it in state; a call gives the same figures.
  assert.equal(messy.evaluate("state.checkupSummary.rowCount"), 73);
});

test("v3.4.0 checkup: a cell counts once (a pending N/A that fails conversion is a placeholder only)", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  // The quality check counts the N/A of 金额 as a value it cannot read ...
  assert.equal(orders.evaluate('getFieldProfile("金额").conversionFailureCount'), 1);
  assert.deepEqual(JSON.parse(orders.evaluate('JSON.stringify(listProblemRows({ kind: "conversion", field: "金额" }).items.map((item) => item.line))')), [29]);
  // ... and the checkup counts that cell as a placeholder, not also as one it cannot read.
  const summary = JSON.parse(orders.evaluate('JSON.stringify(buildCheckupSummary().kinds.map((item) => [item.kind, item.cells.map((cell) => [getSourceRowNumber(state.rows[cell.index]), cell.field])]))'));
  assert.equal(summary.some(([kind]) => kind === "conversion"), false);
  assert.deepEqual(summary.find(([kind]) => kind === "placeholder")[1], [[29, "金额"], [16, "销售代表"]]);
  // A placeholder of the second tier is not counted, and neither is one cleared.
  const second = await importCsvFile("编号,状态,数量\r\n1,无,5\r\n2,好,6\r\n3,好,7\r\n4,中,8\r\n5,N/A,9\r\n", "tier.csv");
  assert.deepEqual(JSON.parse(second.evaluate("JSON.stringify(state.placeholders.map((entry) => [entry.key, entry.tier === \"common\"]))")).sort(), [["N/A", true], ["无", false]]);
  assert.deepEqual(checkupOf(second).kinds, [["placeholder", 1, 0, [6]]]);
  second.evaluate("__clearCommonWritings()");
  assert.deepEqual(checkupOf(second).kinds, []);
});

test("v3.4.0 checkup: duplicate rows count the kept row", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.equal(orders.evaluate("state.duplicateRows"), 1);
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(state.duplicateRowGroups.map((group) => group.map((index) => getSourceRowNumber(state.rows[index]))))")), [[20, 21]]);
  assert.deepEqual(checkupOf(orders).kinds[1], ["duplicateRows", 2, 0, [20, 21]]);
  // countDuplicateRows() without the array still returns the count alone.
  assert.equal(orders.evaluate("countDuplicateRows(state.rows, state.fields)"), 1);
  // Groups by first appearance, every row of each, a group of three too.
  const rows = [["a", "1"], ["b", "2"], ["a", "1"], ["c", "3"], ["b", "2"], ["a", "1"]].map(([x, y]) => ({ x, y }));
  put(orders.context, "__rows", rows);
  assert.deepEqual(JSON.parse(orders.evaluate('(() => { const groups = []; const count = countDuplicateRows(__rows, ["x", "y"], groups); return JSON.stringify([count, groups]); })()')), [3, [[0, 2, 5], [1, 4]]]);
});

test("v3.4.0 checkup: rows left out of the analysis are not counted", async () => {
  const totals = await sampleWithRowsOut({ duplicates: false });
  assert.deepEqual([checkupOf(totals).N, checkupOf(totals).total], [11, 41]);
  assert.equal(checkupOf(totals).kinds.some(([kind]) => kind === "suspectedTotal"), false);
  // The repeated row left out, its group has one counted row: the kept row is no longer a duplicate.
  const repeats = await sampleWithRowsOut({ totals: false });
  assert.deepEqual([checkupOf(repeats).N, checkupOf(repeats).total], [10, 41]);
  assert.equal(checkupOf(repeats).kinds.some(([kind]) => kind === "duplicateRows"), false);
  const both = await sampleWithRowsOut();
  assert.deepEqual([checkupOf(both).N, checkupOf(both).total], [9, 40]);
  assert.equal(checkupOf(both).segments, "placeholder 2, dateStyle 5, lookAlike 2, clean 31");
  // Brought back, counted again.
  both.evaluate('__remindTotals(); undoTableStep()');
  assert.deepEqual([checkupOf(both).N, checkupOf(both).total], [12, 42]);
});

test("v3.4.0 checkup: the bar adds up, every row in one segment", async () => {
  const scopes = await importEveryCheckupFile();
  assert.equal(scopes.length, 25);
  for (const [name, scope] of scopes) {
    const check = JSON.parse(scope.evaluate(`(() => {
      const s = buildCheckupSummary();
      const only = new Map();
      s.kindsOfRow.forEach((kinds) => { if (kinds.length === 1) only.set(kinds[0], (only.get(kinds[0]) || 0) + 1); });
      return JSON.stringify({
        sum: s.segments.reduce((total, segment) => total + segment.rows, 0), total: s.total, counted: getIncludedRows().length,
        multi: s.segments.filter((segment) => segment.kind === "multi").map((segment) => segment.rows), multiRows: s.multiRows,
        clean: s.segments[s.segments.length - 1], N: s.rowCount, rowsOfKinds: s.kindsOfRow.size,
        kindsOk: s.kinds.every((item) => item.onlyRows + item.otherKindRows === item.rows.length && item.onlyRows === (only.get(item.kind) || 0)),
        onlySegments: s.segments.filter((segment) => segment.kind !== "multi" && segment.kind !== "clean").map((segment) => [segment.kind, segment.rows]),
        onlyKinds: s.kinds.filter((item) => item.onlyRows).map((item) => [item.kind, item.onlyRows])
      });
    })()`));
    assert.equal(check.sum, check.total, name);
    assert.equal(check.total, check.counted, name);
    assert.deepEqual(check.multi, check.multiRows ? [check.multiRows] : [], name);
    assert.deepEqual(check.clean, { kind: "clean", rows: check.total - check.N }, name);
    assert.equal(check.N, check.rowsOfKinds, name);
    assert.ok(check.kindsOk, name);
    assert.deepEqual(check.onlySegments, check.onlyKinds, name);
  }
  // The messy tables: six rows of two or more kinds get one segment of their own.
  const messy = scopes.find(([name]) => name === "messy.csv")[1];
  assert.equal(checkupOf(messy).segments, "duplicateRows 22, conversion 18, placeholder 9, dateStyle 9, lookAlike 8, parseWarnings 1, multi 6, clean 225");
  const messyEn = scopes.find(([name]) => name === "messy-en.csv")[1];
  assert.equal(checkupOf(messyEn).segments, "duplicateRows 22, conversion 18, placeholder 10, dateStyle 10, lookAlike 8, parseWarnings 1, multi 6, clean 223");
});

test("v3.4.0 checkup: card order and K, and every row is a row the quality check lists", async () => {
  const scopes = await importEveryCheckupFile();
  for (const [name, scope] of scopes) {
    const kinds = checkupCounts(scope).map(([kind]) => kind);
    assert.deepEqual(kinds, CHECKUP_KIND_ORDER.filter((kind) => kinds.includes(kind)), name);
    // The same rows, made the slow way from the problem rows with the checkup's rules.
    const expected = JSON.parse(scope.evaluate(`(() => {
      const pending = new Map();
      state.placeholders.forEach((entry) => {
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
      return JSON.stringify(Object.entries(rows).map(([kind, set]) => [kind, [...set].sort((a, b) => a - b)]));
    })()`));
    const actual = JSON.parse(scope.evaluate("JSON.stringify(buildCheckupSummary().kinds.map((item) => [item.kind, item.rows]))"));
    assert.deepEqual(actual, CHECKUP_KIND_ORDER.flatMap((kind) => expected.filter(([k]) => k === kind)), name);
  }
  const messy = scopes.find(([name]) => name === "messy.csv")[1];
  assert.deepEqual(checkupCounts(messy).map(([kind, , other]) => [kind, other]), [["duplicateRows", 2], ["conversion", 4], ["placeholder", 0], ["dateStyle", 0], ["lookAlike", 6], ["parseWarnings", 0]]);
  // Formula errors: one row per row, a field each cell.
  const errors = scopes.find(([name]) => name === "公式错误.xlsx")[1];
  assert.deepEqual(checkupOf(errors).kinds, [["formulaError", 5, 0, [3, 4, 5, 6, 9]]]);
  assert.deepEqual(JSON.parse(errors.evaluate('JSON.stringify(buildCheckupSummary().kinds[0].fields)')), ["数量", "金额", "利润率", "备注"]);
  // Reading issues without an imported row are not counted (en-issues.csv: two with rows).
  const issues = scopes.find(([name]) => name === "en-issues.csv")[1];
  assert.deepEqual(checkupOf(issues).kinds, [["lookAlike", 3, 0, [4, 7, 10]], ["parseWarnings", 2, 0, [13, 16]]]);
});

// The checkup reads what the import and the rebuilds keep; it builds no row key, classifies
// no date style and reads no total label. The guards basic:5523 and basic:8899 still hold.
test("v3.4.0 checkup reads caches only", async () => {
  const scopes = [
    ["sample-orders.csv", await clickSampleButton(sampleOrdersFetchedText())],
    ["messy.csv", await importCheckupFixture("messy.csv")],
    ["写法不一致.csv", await importStage3Fixture("写法不一致.csv")],
    ["花名册.xlsx", await importStage3Fixture("花名册.xlsx")]
  ];
  for (const [name, scope] of scopes) {
    scope.evaluate(`globalThis.__checkupCalls = { forEachDateStyle: 0, buildExactRowKey: 0, totalRowLabel: 0 };
      for (const name of Object.keys(globalThis.__checkupCalls)) {
        const original = globalThis[name];
        globalThis[name] = (...args) => { globalThis.__checkupCalls[name] += 1; return original(...args); };
      }`);
    const first = scope.evaluate("JSON.stringify(buildCheckupSummary().kinds.map((item) => [item.kind, item.rows]))");
    assert.equal(scope.evaluate("JSON.stringify(buildCheckupSummary().kinds.map((item) => [item.kind, item.rows]))"), first, name);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(__checkupCalls)")), { forEachDateStyle: 0, buildExactRowKey: 0, totalRowLabel: 0 }, name);
  }
  // A rebuild (销售代表 to ID and back) scans no date style; the checkup it makes reads the scan of
  // the import. (Its four row keys are the ID check's identical rows, buildIdDuplicateSummary().)
  const orders = scopes[0][1];
  rebuildKeepingTypes(orders);
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(__checkupCalls)")), { forEachDateStyle: 0, buildExactRowKey: 4, totalRowLabel: 0 });
  orders.evaluate("buildCheckupSummary()");
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(__checkupCalls)")), { forEachDateStyle: 0, buildExactRowKey: 4, totalRowLabel: 0 });
  assert.equal(orders.evaluate("state.checkupSummary.rowCount"), 12);
});

test("v3.4.0 checkup: made on commit, rebuild and rows left out", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate("globalThis.__checkups = 0; const __build = buildCheckupSummary; buildCheckupSummary = (...args) => { globalThis.__checkups += 1; return __build(...args); }");
  const calls = () => orders.evaluate("globalThis.__checkups");
  const before = orders.evaluate("globalThis.__before = state.checkupSummary; state.checkupSummary.rowCount");
  assert.equal(before, 12);
  assert.equal(calls(), 0);
  assert.equal(orders.evaluate("state.checkupSummary === __before"), true);
  orders.evaluate('__keepTotals()');
  assert.equal(calls(), 1);
  assert.equal(orders.evaluate("state.checkupSummary.rowCount"), 11);
  orders.evaluate('__remindTotals()');
  assert.deepEqual([calls(), orders.evaluate("state.checkupSummary.rowCount")], [2, 12]);
  // Cells cleared, an undo and a type changed: N follows.
  orders.evaluate("__clearCommonWritings()");
  assert.deepEqual([calls(), orders.evaluate("state.checkupSummary.rowCount")], [3, 10]);
  orders.evaluate('undoTableStep()');
  assert.deepEqual([calls(), orders.evaluate("state.checkupSummary.rowCount")], [4, 12]);
  orders.evaluate('__clearWriting("销售代表", "—")');
  assert.equal(orders.evaluate("state.checkupSummary.rowCount"), 11);
  setFieldType(orders, "下单日期", "category");
  assert.equal(orders.evaluate('state.checkupSummary.kinds.some((item) => item.kind === "dateStyle")'), false);
  setFieldType(orders, "下单日期", "date");
  assert.equal(orders.evaluate('state.checkupSummary.kinds.find((item) => item.kind === "dateStyle").rows.length'), 5);
  // A field type changed in place keeps the profile object: the rows failing it are made again.
  const messy = await importCheckupFixture("messy.csv");
  const conversionRows = () => messy.evaluate('state.checkupSummary.kinds.find((item) => item.kind === "conversion").rows.length');
  assert.equal(conversionRows(), 22);
  setFieldType(messy, "日期", "category");
  assert.equal(messy.evaluate('state.checkupSummary.kinds.find((item) => item.kind === "conversion")?.fields.join()'), "金额");
  // As a number, 日期 fails other rows than as a date: the cells the quality check lists now.
  setFieldType(messy, "日期", "numeric");
  const numericRows = JSON.parse(messy.evaluate('JSON.stringify(state.checkupSummary.kinds.find((item) => item.kind === "conversion").cells.filter((cell) => cell.field === "日期").map((cell) => cell.index))'));
  assert.deepEqual(numericRows, JSON.parse(messy.evaluate('JSON.stringify(listProblemRows({ kind: "conversion", field: "日期" }).items.map((item) => item.index).filter((index) => !(state.placeholders.some((entry) => entry.field === "日期" && entry.tier === "common" && entry.key === placeholderKey(state.rows[index]["日期"])))))')));
  assert.ok(numericRows.length > 22);
  setFieldType(messy, "日期", "date");
  assert.equal(conversionRows(), 22);
  // Cleared with the analysis, replaced by the next import.
  orders.evaluate("resetAnalysisState()");
  assert.equal(orders.evaluate("state.checkupSummary"), null);
  assert.equal(orders.evaluate("state.duplicateRowGroups.length"), 0);
  const next = await clickSampleButton(sampleOrdersFetchedText());
  assert.equal(next.evaluate("state.checkupSummary.rowCount"), 12);
});
const checkupSegments = (scope) => [...checkupHtml(scope, "checkupBar").matchAll(/<span class="checkup-segment" data-kind="([^"]+)" role="img" title="([^"]+)" aria-label="([^"]+)" style="flex-grow: (\d+)"><\/span>/g)]
  .map(([, kind, title, label, grow]) => { assert.equal(title, label); return [kind, title, Number(grow)]; });
const checkupLegend = (scope) => [...checkupHtml(scope, "checkupLegend").matchAll(/<span class="checkup-legend-item( is-multi)?">([^<]*) <b>([^<]*)<\/b><\/span>/g)]
  .map(([, multi, label, rows]) => `${multi ? "■ " : ""}${label} ${rows}`);

test("v3.4.0 status fold: the import message starts folded, a warning too; #statusPanel is read as before", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const note = orders.elements.get("statusNote");
  const panel = orders.elements.get("statusPanel");
  assert.deepEqual([note.classList.contains("can-collapse"), note.classList.contains("is-collapsed")], [true, true]);
  assert.equal(textOf(orders, "statusNoteToggle"), "看说明");
  assert.equal(textOf(orders, "statusNoteSummary"), "sample-orders.csv 已载入，有 2 条说明");
  // The live region keeps its role and its whole text: folding only moves it out of sight. (The fake
  // setAttribute keeps nothing: record the role setStatus() gives it while writing it again.)
  const roles = [];
  panel.setAttribute = (name, value) => { if (name === "role") roles.push(value); };
  orders.evaluate("showImportStatus(state.importStatus)");
  assert.deepEqual(roles, ["status"]);
  assert.equal(panel.className, "status-panel success has-note");
  assert.match(panel.textContent, /^sample-orders\.csv 已成功载入，分析结果已生成。表头在第 2 行，已跳过上方 1 行/);
  assert.match(indexHtmlSource(), /<section id="statusPanel" class="status-panel hidden" role="status" aria-live="polite" aria-atomic="true"><\/section>/);
  // The toggle says it is folded (the fake setAttribute keeps nothing: record it while writing again).
  const attributes = {};
  orders.elements.get("statusNoteToggle").setAttribute = (name, value) => { attributes[name] = String(value); };
  orders.evaluate("showImportStatus(state.importStatus)");
  assert.equal(attributes["aria-expanded"], "false");
  // The other language: folded the same way, in its words.
  orders.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.equal(textOf(orders, "statusNoteSummary"), "sample-orders.csv loaded, 2 notes");
  assert.equal(textOf(orders, "statusNoteToggle"), "Show notes");
  assert.equal(note.classList.contains("is-collapsed"), true);
  // A warning without any other note is one note, folded.
  const warned = await importCsvFile("名,额,备注\r\nA,1,x\r\nB\r\nC,3,\r\nD,4,x\r\nE,5,y\r\n", "warned.csv");
  assert.equal(warned.elements.get("statusPanel").className, "status-panel warning");
  assert.equal(warned.elements.get("statusNote").classList.contains("is-collapsed"), true);
  assert.equal(textOf(warned, "statusNoteSummary"), "warned.csv 已载入，有 1 条说明");
  // Other messages are not folded: the report export's warning shows whole.
  warned.evaluate('setStatus("请先完成数据分析，再导出报告。", "warning")');
  assert.deepEqual([warned.elements.get("statusNote").classList.contains("can-collapse"), warned.elements.get("statusNote").classList.contains("is-collapsed")], [false, false]);
  // Back from 换一个文件, the import message is folded again.
  orders.evaluate('setInterfaceLanguage("zh"); toggleStatusNote(); showUploadPage(); returnToAnalysis()');
  assert.equal(note.classList.contains("is-collapsed"), true);
  assert.equal(textOf(orders, "statusNoteSummary"), "sample-orders.csv 已载入，有 2 条说明");
});

test("v3.4.0 first screen: the number of rows that need attention, the bar and its legend", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.equal(orders.elements.get("checkupPanel").classList.contains("hidden"), false);
  assert.equal(checkupHtml(orders, "checkupTotal"), '<span class="checkup-total-number">12</span> <span class="checkup-total-label">行需要处理</span>');
  assert.deepEqual(checkupSegments(orders), [
    ["suspectedTotal", "疑似合计 / 小计行 1 行", 1], ["duplicateRows", "整行重复 2 行", 2], ["placeholder", "像是空值的写法 2 行", 2],
    ["dateStyle", "日期写法混用 5 行", 5], ["lookAlike", "同一个值，写法不一样 2 行", 2], ["clean", "没有发现问题 30 行", 30]
  ]);
  assert.deepEqual(checkupLegend(orders), ["需要处理 12 行", "没有发现问题 30 行"]);
  // The bar is not in the tab order (no links, no buttons) and its group is named.
  assert.doesNotMatch(checkupHtml(orders, "checkupBar"), /tabindex|<a |<button/);
  assert.match(indexHtmlSource(), /<div id="checkupBar" class="checkup-bar" role="group" aria-label="需要处理的行按类别"><\/div>/);
  // Rows left out are not counted: 12 -> 11, the bar adds up to the 41 counted rows.
  orders.evaluate('__keepTotals()');
  assert.match(checkupHtml(orders, "checkupTotal"), />11<\/span>/);
  assert.equal(checkupSegments(orders).reduce((sum, [, , grow]) => sum + grow, 0), 41);
  // In English, one row in the singular.
  const en = await sampleOrdersEn();
  assert.equal(checkupHtml(en, "checkupTotal"), '<span class="checkup-total-number">14</span> <span class="checkup-total-label">rows need attention</span>');
  assert.deepEqual(checkupLegend(en), ["Need attention 14 rows", "No problems found 28 rows"]);
  assert.equal(checkupSegments(en)[0][1], "Possible total or subtotal rows 1 row");
  // Rows of several kinds: a dark segment and a legend item of their own.
  const messyEn = await importCheckupFixture("messy-en.csv", "en");
  assert.deepEqual(checkupSegments(messyEn).map(([kind, , grow]) => [kind, grow]), [["duplicateRows", 22], ["conversion", 18], ["placeholder", 10], ["dateStyle", 10], ["lookAlike", 8], ["parseWarnings", 1], ["multi", 6], ["clean", 223]]);
  assert.deepEqual(checkupLegend(messyEn), ["Need attention 75 rows", "■ Several kinds of problems 6 rows", "No problems found 223 rows"]);
  const messy = await importCheckupFixture("messy.csv");
  assert.deepEqual(checkupLegend(messy), ["需要处理 73 行", "■ 其中同时有几类问题 6 行", "没有发现问题 225 行"]);
  // Nothing to fix (board orig-04): a check and its line, no number, bar or legend.
  const clean = await importCsvFile("城市,数量\r\n北京,1\r\n上海,2\r\n广州,3\r\n", "clean.csv");
  assert.equal(checkupHtml(clean, "checkupTotal"), '<span class="checkup-clean-icon" aria-hidden="true"></span><span class="checkup-clean"><span class="checkup-total-label">没有发现需要处理的问题</span><span class="checkup-clean-note">3 行都检查过</span></span>');
  assert.equal(clean.elements.get("checkupBar").classList.contains("hidden"), true);
  assert.equal(clean.elements.get("checkupLegend").classList.contains("hidden"), true);
  // A language switch writes it again; a reset hides and empties it.
  orders.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.equal(checkupHtml(orders, "checkupTotal"), '<span class="checkup-total-number">11</span> <span class="checkup-total-label">rows need attention</span>');
  orders.evaluate('setInterfaceLanguage("zh"); resetAnalysisState()');
  assert.equal(orders.elements.get("checkupPanel").classList.contains("hidden"), true);
  assert.equal(checkupHtml(orders, "checkupTotal") + checkupHtml(orders, "checkupBar") + checkupHtml(orders, "checkupLegend"), "");
});

test("v3.4.0 first screen: 数据体检 (v4.4.0; 体检结果 before) in the navigation and the title, the range line only when it narrows, no preview (v3.5.0: the data module)", async () => {
  const html = indexHtmlSource();
  assert.match(html, /<a class="active" href="#overviewSection" aria-current="page">数据体检<\/a>/);
  assert.match(html, /<h2 id="overviewSectionTitle" tabindex="-1">数据体检<\/h2>/);
  assert.doesNotMatch(html, /数据概览|数据规模与预览/);
  // The title is for screen readers only: the same rule as .visually-hidden.
  const css = repoFile("style.css");
  assert.match(css, /\n\.visually-hidden,\r?\n#overviewSectionTitle \{\r?\n  position: absolute;/);
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.doesNotMatch(html, /overviewCards|metric-grid/);
  // No preview here; the data module after it has the table, with every row and column.
  const overview = html.slice(html.indexOf('<section id="overviewSection"'), html.indexOf('<section id="dataSection"'));
  assert.doesNotMatch(overview, /preview|数据预览|<details|<table/);
  assert.match(html.slice(html.indexOf('<section id="dataSection"'), html.indexOf('<section id="statisticsSection"')), /<table id="dataTable" class="data-table" aria-label="数据表，按 Esc 再按 Tab 离开表格"><\/table>/);
  const tableSize = (scope) => [(checkupHtml(scope, "dataTable").match(/<tr/g) || []).length - 1, (checkupHtml(scope, "dataTable").match(/<th/g) || []).length - 1 - 1];
  // The row to add is one more.
  assert.deepEqual(tableSize(orders), [42 + 1, 9]);
  // The range line: hidden with no rows left out.
  const scope = () => orders.elements.get("globalFilterStatus").classList.contains("hidden");
  assert.equal(scope(), true);
  orders.evaluate('__deleteRepeats()');
  assert.equal(scope(), false);
  orders.evaluate('undoTableStep()');
  assert.equal(scope(), true);
  // English names.
  const english = JSON.parse(orders.evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual([english["nav.overview"], english["overview.title"], english["checkup.bar"]], ["Checkup", "Checkup", "Rows that need attention, by kind"]);
  const en = await sampleOrdersEn();
  assert.deepEqual(tableSize(en), [42 + 1, 9]);
  // Folded, the note is the boards' grey line with an (i) icon and a regular 看说明. Opened, the note
  // keeps its own rules.
  const folded = css.slice(css.indexOf("/* v3.4.0: folded (as every import message starts)"));
  assert.match(folded, /\.status-note\.can-collapse\.is-collapsed \.status-note-bar \{[^}]*margin: -8px 0 -4px;[^}]*background: rgba\(28, 28, 30, 0\.045\);/);
  assert.match(folded, /\.status-note\.can-collapse\.is-collapsed \.status-note-bar::before \{[^}]*\n  mask: url\("data:image\/svg\+xml,[^"]*circle[^"]*"\)/);
  assert.match(folded, /\.status-note\.can-collapse\.is-collapsed \.status-note-toggle \{[^}]*font-weight: 400;/);
  assert.match(cssRule(css, ".status-note.can-collapse .status-note-bar"), /margin-top: 18px;/);
  assert.doesNotMatch(css, /preview-details/);
  // Printing shows the data table's whole page and keeps the bar's colours, inside the one print block.
  const print = css.slice(css.indexOf("@media print {"));
  assert.match(print, /\.data-table-area \{\s*display: block;\s*height: auto !important;\s*\}\s*\.data-table-wrap \{\s*overflow: visible;\s*\}/);
  assert.match(print, /\.checkup-segment \{\s*-webkit-print-color-adjust: exact;\s*print-color-adjust: exact;\s*\}/);
});

// ---- The cards ----
const checkupCards = (scope) => JSON.parse(scope.evaluate(`JSON.stringify(buildCheckupCards().map((card) => [card.kind, card.rows, card.others,
  card.samples.map((sample) => (sample.line === null ? "" : sample.line + " ") + sample.text).join(" | "), card.detail, card.action.type, card.action.label]))`));
const cardTitles = (scope) => [...checkupHtml(scope, "checkupCards").matchAll(/<article id="checkupCard-([^"]+)" class="checkup-card" data-kind="\1">[\s\S]*?<h4 class="checkup-card-title">([^<]*)<\/h4><p class="checkup-card-count"><b>([^<]*)<\/b><small>([^<]*)<\/small><\/p>/g)]
  .map(([, kind, title, count, unit]) => [kind, title, `${count} ${unit}`]);

test("v3.4.0 cards: the kinds in their order, only those with rows, with counts, tags and the rows of other kinds", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.equal(orders.elements.get("checkupNeeds").classList.contains("hidden"), false);
  assert.deepEqual(cardTitles(orders), [
    ["suspectedTotal", "疑似合计 / 小计行", "1 行"], ["duplicateRows", "整行重复", "2 行"], ["placeholder", "像是空值的写法", "2 行"],
    ["dateStyle", "日期写法混用", "5 行"], ["lookAlike", "同一个值，写法不一样", "2 行"]
  ]);
  const html = checkupHtml(orders, "checkupCards");
  // 影响统计结果 on the first five kinds only; no 其中 K 行 without rows of other kinds.
  assert.equal((html.match(/<span class="checkup-tag">影响统计结果<\/span>/g) || []).length, 3);
  assert.doesNotMatch(html, /checkup-others/);
  assert.equal(textOf(orders, "checkupOverlap"), "");
  assert.match(indexHtmlSource(), /<section id="checkupNeeds" class="checkup-needs hidden" aria-labelledby="checkupNeedsTitle">\s*<div class="checkup-caption">\s*<h3 id="checkupNeedsTitle">需要处理<\/h3>\s*<span id="checkupOverlap" class="checkup-caption-note"><\/span>\s*<span class="checkup-caption-aside">行号是文件里的行号，一般和 Excel 里看到的一致<\/span>/);
  // The rows of several kinds: 其中 K 行 on each card that has some, and the note by the title.
  const messy = await importCheckupFixture("messy.csv");
  assert.deepEqual([...checkupHtml(messy, "checkupCards").matchAll(/<p class="checkup-others">([^<]*)<\/p>/g)].map((match) => match[1]),
    ["其中 2 行还有别的问题", "其中 4 行还有别的问题", "其中 6 行还有别的问题"]);
  assert.equal(textOf(messy, "checkupOverlap"), "同一行可能有几类问题，卡片上的行数相加会多于 73");
  const messyEn = await importCheckupFixture("messy-en.csv", "en");
  assert.deepEqual(cardTitles(messyEn).map(([kind, title, count]) => `${title} ${count}`), ["Duplicate rows 24 rows", "Numbers or dates not recognized 24 rows", "Values that may mean blank 10 rows", "Mixed date formats 10 rows", "Same value, written differently 12 rows", "Reading issues 1 row"]);
  assert.deepEqual([...checkupHtml(messyEn, "checkupCards").matchAll(/<p class="checkup-others">([^<]*)<\/p>/g)].map((match) => match[1]),
    ["2 of them also have other problems", "6 of them also have other problems", "4 of them also have other problems"]);
  // Formula errors are a card of their own (9 kinds in all: the order is fixed).
  const errors = await importStage3Fixture("公式错误.xlsx");
  assert.deepEqual(cardTitles(errors), [["formulaError", "公式错误", "5 行"]]);
  // Nothing to fix: no cards.
  const clean = await importCsvFile("城市,数量\r\n北京,1\r\n上海,2\r\n广州,3\r\n", "clean.csv");
  assert.equal(clean.elements.get("checkupNeeds").classList.contains("hidden"), true);
  assert.equal(checkupHtml(clean, "checkupCards"), "");
});

test("v3.4.0 cards: every card's samples, sentence and action, in Chinese and in English", async () => {
  assert.deepEqual(checkupCards(await clickSampleButton(sampleOrdersFetchedText())), [
    ["suspectedTotal", 1, 0, "44 合计 | 800 | 123440", "数量、金额等于第 3–43 行之和（41 行），统计会重复算它", "batch", "一起改…"],
    ["duplicateRows", 2, 0, "20 SO-1018 | 21 SO-1018", "这两行内容完全相同", "batch", "一起改…"],
    ["placeholder", 2, 0, "16 — | 29 N/A", "「—」、N/A 常用来表示这一格是空的。第 29 行的 N/A 现在认不出是数字，改成空以后按空值算", "batch", "一起改…"],
    ["dateStyle", 5, 0, "2025/2/18 | 2025年4月16日", "第 12、19、25、36、39 行。其余 36 行写成 2025-01-03 这样", "batch", "一起改…"],
    ["lookAlike", 2, 0, "10 华南␣ | 32 华东␣", "「地区」后面多了空格，分组和 VLOOKUP 可能对不上", "batch", "一起改…"]
  ]);
  assert.deepEqual(checkupCards(await sampleOrdersEn()), [
    ["suspectedTotal", 1, 0, "44 Total | 800 | 123440", "Quantity, Amount equal the sum of rows 3–43 (41 rows), so statistics count it twice", "batch", "Fix all…"],
    ["duplicateRows", 2, 0, "20 SO-1018 | 21 SO-1018", "These two rows are exactly the same", "batch", "Fix all…"],
    ["placeholder", 2, 0, "16 — | 29 N/A", "“—”, N/A usually mean the cell is blank. N/A in row 29 cannot be read as a number yet; once cleared it counts as blank", "batch", "Fix all…"],
    ["dateStyle", 5, 0, "02/18/2025 | Apr 16, 2025", "Rows 12, 19, 25, 36, 39. The other 36 rows look like 2025-01-03", "batch", "Fix all…"],
    ["lookAlike", 4, 0, "10 South␣ | 32 East␣", "“Region” mixes upper and lower case, like “east”; “Sales rep” has extra spaces at the start, so groups and VLOOKUP may not match", "batch", "Fix all…"]
  ]);
  assert.deepEqual(checkupCards(await importCheckupFixture("messy.csv")), [
    ["duplicateRows", 24, 2, "2 A20269 | 22 A20206", "12 组内容完全相同的行：第 2、22、42、46 行等", "batch", "一起改…"],
    ["conversion", 22, 4, "24 约300 | 26 约300", "「金额」有 14 格读不成数字，像“约300”，没有算进统计；「日期」还有 8 格", "batch", "一起改…"],
    ["placeholder", 9, 0, "30 N/A | 61 N/A", "N/A 常用来表示这一格是空的。第 30、61、122、128 行等的 N/A 现在认不出是数字，改成空以后按空值算", "batch", "一起改…"],
    ["dateStyle", 9, 0, "2025/08/22", "第 13、54、81、88、138 行等。其余 276 行写成 2025-07-04 这样", "batch", "一起改…"],
    ["lookAlike", 14, 6, "11 东城店␣ | 38 海淀店␣", "「门店」后面多了空格，分组和 VLOOKUP 可能对不上", "batch", "一起改…"],
    ["parseWarnings", 1, 0, "299 只有 3 列", "这一行的列数少于表头（表头有 7 列），缺少的格当作空的", "view", "去看这一行"]
  ]);
  assert.deepEqual(checkupCards(await importCheckupFixture("messy-en.csv", "en")), [
    ["duplicateRows", 24, 2, "6 A20197 | 34 A20032", "12 groups of identical rows: rows 6, 34, 46, 49 and more", "batch", "Fix all…"],
    ["conversion", 24, 6, "17 approx 300 | 49 approx 300", "16 cells in “Amount” cannot be read as numbers, like “approx 300”, so statistics leave them out; 8 more in “Date”", "batch", "Fix all…"],
    ["placeholder", 10, 0, "2 N/A | 23 N/A", "N/A usually means the cell is blank. N/A in rows 2, 23, 59, 89 and more cannot be read as a number yet; once cleared it counts as blank", "batch", "Fix all…"],
    ["dateStyle", 10, 0, "11/19/2025", "Rows 5, 41, 82, 109, 118 and more. The other 275 rows look like 2025-06-05", "batch", "Fix all…"],
    ["lookAlike", 12, 4, "3 Riverside␣ | 39 mall", "“Store” mixes upper and lower case, like “airport”, so groups and VLOOKUP may not match", "batch", "Fix all…"],
    ["parseWarnings", 1, 0, "299 3 columns only", "This row has fewer columns than the header (7); the missing cells count as blank", "view", "View row"]
  ]);
  assert.deepEqual(checkupCards(await importStage3Fixture("公式错误.xlsx")), [
    ["formulaError", 5, 0, "3 #DIV/0! | 4 #N/A | 4 #VALUE!", "「数量」「金额」「利润率」「备注」里共 7 格公式算出了错误，已按空值算，没有算进统计", "batch", "一起改…"]
  ]);
  // In English every column is named too, the last after “and”.
  assert.deepEqual(checkupCards(await importStage3Fixture("公式错误.xlsx", "en")), [
    ["formulaError", 5, 0, "3 #DIV/0! | 4 #N/A | 4 #VALUE!", "7 cells in “数量”, “金额”, “利润率” and “备注” hold formula errors, so they count as blank and are left out of the statistics", "batch", "Fix all…"]
  ]);
  assert.deepEqual(checkupCards(await importStage3Fixture("写法不一致.csv")), [
    ["conversion", 1, 0, "15 待定", "「下单日期」有 1 格读不成日期，像“待定”，没有算进统计", "batch", "一起改…"],
    ["placeholder", 3, 2, "11 N/A | 12 N/A", "N/A、n/a 常用来表示这一格是空的。改成空以后按空值算", "batch", "一起改…"],
    ["dateStyle", 6, 5, "2024/03/07 | 2024年3月9日", "第 4、8、9、11、13 行等。其余 16 行写成 2024-03-01 这样", "batch", "一起改…"],
    ["lookAlike", 11, 3, "2 SKU-001 | 3 sku-001", "「商品编号」大小写不一（如「sku-001」）；「区域」有看不见的字符；还有 1 列有类似情况，分组和 VLOOKUP 可能对不上", "batch", "一起改…"]
  ]);
  assert.deepEqual(checkupCards(await importStage3Fixture("en-issues.csv", "en")), [
    ["lookAlike", 3, 0, "4 sales | 7 Sales[zero-width character]", "“Team” mixes upper and lower case, like “sales”; “Note” has cells of only invisible characters, so groups and VLOOKUP may not match", "batch", "Fix all…"],
    ["parseWarnings", 2, 0, "13 5 columns only", "2 rows have reading issues; each has its note when you view it", "view", "View rows"]
  ]);
});

test("v3.4.0 cards: 查看 opens the data area on the card's places (v3.5.0; R12 labels); the other actions call what the page calls", async () => {
  const messy = await importCheckupFixture("messy.csv");
  // The view buttons carry the viewer's own aria-label. (the card's own words and kind.)
  // The conversion card's 逐个改 is the left button, 一起改… the right one.
  assert.match(checkupHtml(messy, "checkupCards"), /<div class="checkup-card-foot"><button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="conversion" aria-label="逐个改：认不出的数字或日期">逐个改<\/button><button class="checkup-action" type="button" data-checkup-action="batch" data-checkup-kind="conversion" aria-label="一起改：认不出的数字或日期">一起改…<\/button><button class="checkup-open-data checkup-keep" type="button" data-checkup-action="keep" data-checkup-kind="conversion" aria-label="不用改：认不出的数字或日期">不用改<\/button><\/div>/);
  assert.match(checkupHtml(messy, "checkupCards"), /<button class="checkup-action" type="button" data-checkup-action="batch" data-checkup-kind="duplicateRows" aria-label="一起改：整行重复">一起改…<\/button>/);
  checkupClick(messy, { checkupAction: "open", checkupKind: "conversion" });
  assert.equal(messy.context.document.body.dataset.module, "dataSection");
  // Everything on the card, 22 cells (14 of 金额); over two columns. The
  // kind of 金额 alone has 23 values (the 9 pending N/A too), so the button names no number.
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify([state.dataJump.cardKind, state.dataJump.category, state.dataJump.items.length])")), ["conversion", null, 22]);
  assert.equal(messy.evaluate('openDataJump({ category: { kind: "conversion", field: "金额" } })'), true);
  assert.equal(messy.evaluate("state.dataJump.items.length"), 23);
  // One column whose kind lists the card's rows: the number; one whose kind lists more: the name only.
  const one = await importCsvFile("编号,金额\r\n1,10\r\n2,x\r\n3,30\r\n4,40\r\n5,50\r\n6,60\r\n", "one.csv");
  assert.deepEqual(checkupCards(one).map((card) => [card[0], card[6]]), [["conversion", "一起改…"]]);
  assert.match(checkupHtml(one, "checkupCards"), /data-checkup-action="open" data-checkup-kind="conversion" aria-label="[^"]*">去改这一格<\/button>/);
  const more = await importCsvFile("编号,金额\r\n1,10\r\n2,x\r\n3,N/A\r\n4,40\r\n5,50\r\n6,60\r\n7,70\r\n8,80\r\n9,90\r\n10,100\r\n", "more.csv");
  assert.deepEqual(checkupCards(more).map((card) => [card[0], card[6]]), [["conversion", "一起改…"], ["placeholder", "一起改…"]]);
  assert.deepEqual([...checkupHtml(more, "checkupCards").matchAll(/data-checkup-action="open" data-checkup-kind="(\w+)" aria-label="[^"]*">([^<]*)<\/button>/g)].map((match) => [match[1], match[2]]), [["conversion", "去改这一格"], ["placeholder", "去改这一格"]]);
  more.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.deepEqual(checkupCards(more).map((card) => card[6]), ["Fix all…", "Fix all…"]);
  assert.deepEqual([...checkupHtml(more, "checkupCards").matchAll(/data-checkup-action="open" data-checkup-kind="(\w+)" aria-label="[^"]*">([^<]*)<\/button>/g)].map((match) => match[2]), ["Fix cell", "Fix cell"]);
  checkupClick(messy, { checkupAction: "view", checkupKind: "parseWarnings" });
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify([state.dataJump.cardKind, state.dataJump.category, state.dataJump.items.length])")), ["parseWarnings", null, 1]);
  // The duplicate rows deleted: N counts the rows left.
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate('__deleteRepeats()');
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify([...getAppliedDeletedRows()].map((index) => getSourceRowNumber(state.rows[index])))")), [21]);
  assert.equal(orders.evaluate("state.checkupSummary.rowCount"), 10);
  // The dates' 一起改… opens its panel in the 数据 module.
  checkupClick(orders, { checkupAction: "batch", checkupKind: "dateStyle" });
  assert.equal(orders.context.document.body.dataset.module, "dataSection");
  assert.equal(orders.evaluate("state.dataBatch.kind"), "dateStyle");
  // script.js binds the bar and the cards to the one handler.
  const script = repoFile("script.js");
  assert.match(script, /dom\.checkupBar\.addEventListener\("click", handleCheckupClick\);\r?\ndom\.checkupCards\.addEventListener\("click", handleCheckupClick\);/);
});

test("v3.4.0 bar: a coloured segment scrolls to its card, the dark one to the first card with rows of several kinds, the grey one nowhere", async () => {
  const messy = await importCheckupFixture("messy.csv");
  messy.evaluate(`globalThis.__scrolled = []; ["duplicateRows", "conversion", "placeholder", "dateStyle", "lookAlike", "parseWarnings"].forEach((kind) => {
    document.getElementById("checkupCard-" + kind).scrollIntoView = () => __scrolled.push(kind);
  })`);
  checkupClick(messy, { kind: "dateStyle" }, true);
  checkupClick(messy, { kind: "multi" }, true);
  checkupClick(messy, { kind: "clean" }, true);
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify(__scrolled)")), ["dateStyle", "duplicateRows"]);
  // Where the first card has no rows of other kinds (认不出, K 0), the dark segment skips it.
  const writing = await importStage3Fixture("写法不一致.csv");
  writing.evaluate(`globalThis.__scrolled = []; ["conversion", "placeholder", "dateStyle", "lookAlike"].forEach((kind) => {
    document.getElementById("checkupCard-" + kind).scrollIntoView = () => __scrolled.push(kind);
  })`);
  checkupClick(writing, { kind: "multi" }, true);
  assert.deepEqual(JSON.parse(writing.evaluate("JSON.stringify(__scrolled)")), ["placeholder"]);
  // Only the coloured and dark segments look clickable; none is a tab stop.
  const css = repoFile("style.css");
  assert.match(cssRule(css, '.checkup-segment:not([data-kind="clean"])'), /cursor: pointer;/);
  assert.doesNotMatch(checkupHtml(messy, "checkupBar"), /tabindex|<a |<button/);
});

test("v3.4.0 cards: three columns, two under 1100 px, one on phones; titles h4 at 15 / 600; actions 13 / 600; the dot is drawn", () => {
  const css = repoFile("style.css");
  assert.match(cssRule(css, ".checkup-cards"), /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
  assert.match(css, /@media \(max-width: 1099px\) \{\s*\.checkup-cards \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.checkup-cards \{\s*grid-template-columns: minmax\(0, 1fr\);/);
  const title = cssRule(css, ".checkup-card-title");
  assert.match(title, /font-size: 15px;/);
  assert.match(title, /font-weight: 600;/);
  const action = cssRule(css, ".checkup-cards .checkup-action");
  assert.match(action, /font-size: 13px;/);
  assert.match(action, /font-weight: 600;/);
  // The square before 其中 K 行 is a 7 px box, not a character in a new size.
  assert.match(cssRule(css, ".checkup-others::before"), /width: 7px;[\s\S]*background: #48484a;[\s\S]*content: "";/);
  // The card icons share the bar's colours (dates #A86400).
  assert.match(css, /\.checkup-segment\[data-kind="dateStyle"\],\r?\n\.checkup-card\[data-kind="dateStyle"\] \.checkup-card-icon \{ background: #a86400; \}/);
});

test("v3.4.0 cards: their figures are made with the checkup counts; language switches only write the words", async () => {
  const messy = await importCheckupFixture("messy.csv");
  messy.evaluate("globalThis.__cardData = 0; globalThis.__lists = 0; const __data = buildCheckupCardData; buildCheckupCardData = (...args) => { __cardData += 1; return __data(...args); }; const __list = listProblemRows; listProblemRows = (...args) => { __lists += 1; return __list(...args); }");
  const calls = () => JSON.parse(messy.evaluate("JSON.stringify([__cardData, __lists])"));
  const zh = checkupHtml(messy, "checkupCards");
  // Two language switches: the cards are drawn again, nothing is counted.
  messy.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.match(checkupHtml(messy, "checkupCards"), /data-checkup-action="batch" data-checkup-kind="duplicateRows" aria-label="Fix all: Duplicate rows">Fix all…</);
  messy.evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  assert.deepEqual(calls(), [0, 0]);
  assert.equal(checkupHtml(messy, "checkupCards"), zh);
  // The figures are plain data: no sentence is kept in state.
  assert.doesNotMatch(messy.evaluate("JSON.stringify(state.checkupCards)"), /查看|View|不计入|按空值|写法统一|standardized/);
  // Left out or brought back, cells cleared: made again with the counts.
  messy.evaluate('__deleteRepeats()');
  assert.equal(calls()[0], 1);
  messy.evaluate('undoTableStep()');
  messy.evaluate("__clearCommonWritings()");
  assert.equal(calls()[0], 3);
  messy.evaluate("resetAnalysisState()");
  assert.equal(messy.evaluate("state.checkupCards"), null);
});

test("v3.4.0 cards: a shown space (␣) is a light element of its own in the sample", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.match(checkupHtml(orders, "checkupCards"), /<button type="button" class="checkup-sample-line" data-checkup-action="sample" data-checkup-kind="lookAlike" data-checkup-sample="0" aria-label="在数据表里看第 10 行">10<\/button><span class="checkup-sample">华南<span class="checkup-sample-space">␣<\/span><\/span>/);
  const space = cssRule(repoFile("style.css"), ".checkup-sample-space");
  assert.match(space, /color: #aeaeb2;/);
  assert.doesNotMatch(space, /font-size/);
});
const checkedOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.checkupChecked ? formatCheckupCheckedItems(state.checkupChecked).map(([title, note]) => title + ' · ' + note) : null)"));

test("v3.4.0 also noticed: the findings in their order (F1), with their words in Chinese and in English", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.deepEqual(findingsOf(orders), [
    "idDuplicate: 「订单编号」有 1 个值重复出现 · 就是整行重复的第 20、21 行，处理好就没有了",
    "blanks: 空值 6 个 · 都在第 44 行疑似合计行上，处理好就没有了",
    "outliers: 偏大的值 2 个 · 都在疑似合计行上，处理好就没有了"
  ]);
  assert.equal(textOf(orders, "checkupOthersNote"), "不计入上面的 12 行");
  assert.equal(orders.elements.get("checkupOthers").classList.contains("hidden"), false);
  // Each row is a button that ends in the blue word: all three go with a card above.
  assert.deepEqual([...checkupHtml(orders, "checkupOthersList").matchAll(/<span class="checkup-finding-go">([^<]*)<\/span>/g)].map((match) => match[1]), ["去看", "去看", "去看"]);
  assert.match(checkupHtml(orders, "checkupOthersList"), /^<button type="button" class="checkup-finding" data-checkup-finding="0"><b class="checkup-finding-title">「订单编号」有 1 个值重复出现<\/b><span class="checkup-finding-note">就是整行重复的第 20、21 行，处理好就没有了<\/span>/);
  assert.deepEqual(findingsOf(await sampleOrdersEn()), [
    "idDuplicate: 1 value repeats in “Order ID” · the duplicate rows 20, 21; gone once you deal with them",
    "blanks: 6 blank cells · all on the possible total row 44; gone once you deal with them",
    "outliers: 2 unusually high values · all on the possible total row; gone once you deal with them"
  ]);
  assert.deepEqual(findingsOf(await importCheckupFixture("messy.csv")), [
    "idDuplicate: 「订单号」有 12 个值重复出现 · 就是整行重复的第 2、22、42、46、73 行等，处理好就没有了",
    "emptyColumns: 「备注」整列为空 · 298 行都没有填，下面的空值不算它",
    "blanks: 空值 23 个 · 最多的是「品类」6 个，其次「数量」6 个",
    "maybe: 「金额」里有 4 个「-」 · 可能就是正常内容，也可能表示没有填；上面“认不出”里也有",
    "outliers: 「金额」有 5 个偏大的值 · 按四分位距规则找出，不一定是错误",
    "labelMismatch: 第 100、105、109、268、298 行写着合计或小计 · 数字和上面的行对不上，按普通数据算"
  ]);
  assert.deepEqual(findingsOf(await importCheckupFixture("messy-en.csv", "en")), [
    "idDuplicate: 12 values repeat in “Order ID” · the duplicate rows 6, 34, 46, 49, 95 and more; gone once you deal with them",
    "emptyColumns: “Notes” is blank in every row · none of the 298 rows has a value; not counted in the blanks below",
    "blanks: 23 blank cells · most in “Category” (6), then “Qty” (6)",
    "maybe: 4 cells in “Amount” say “-” · may be real content, or may mean blank; also listed above as not recognized",
    "outliers: 5 unusually high values in “Amount” · found with the IQR rule, not necessarily wrong",
    "labelMismatch: Rows 128, 151, 267, 292, 298 are labelled as totals · their numbers do not add up to the rows above, so they count as data"
  ]);
  assert.deepEqual(findingsOf(await importStage3Fixture("公式错误.xlsx")), [
    "blanks: 空值 8 个 · 最多的是「利润率」3 个，其次「备注」3 个",
    "outliers: 「金额」有 1 个偏大的值 · 按四分位距规则找出，不一定是错误",
    "constant: 「备注」整列只有一个值「正常」 · 另有 3 行是空值"
  ]);
  assert.deepEqual(findingsOf(await importStage3Fixture("en-issues.csv", "en")), [
    "blanks: 18 blank cells · most in “Note” (17), then “Status” (1)",
    "constant: “Status” has one value only, “Active” · 1 more row is blank",
    "numericLooking: “Floor” is mostly numbers but counts as text · 12 of 20 values can be read as numbers"
  ]);
  assert.deepEqual(findingsOf(await importStage3Fixture("花名册.xlsx")), [
    "idDuplicate: 「工号」有 1 个值重复出现 · 在第 13、14、25 行",
    "idDuplicate: 「身份证号」有 1 个值重复出现 · 在第 13、14、25 行",
    "idDuplicate: 「手机号」有 1 个值重复出现 · 在第 13、14、25 行",
    "blanks: 空值 2 个 · 都在「身份证号」里",
    "outliers: 「月薪」有 3 个偏大的值 · 按四分位距规则找出，不一定是错误"
  ]);
  // A unit conflict (kg and 斤 in one column).
  const units = await importCsvFile("编号,重量\r\n1,5kg\r\n2,3斤\r\n3,4kg\r\n4,6斤\r\n5,2kg\r\n", "units.csv");
  assert.deepEqual(findingsOf(units).filter((line) => line.startsWith("unitConflict")), ["unitConflict: 「重量」里有几种单位 · kg、斤，没有按单位读取"]);
});

test("v3.4.0 also noticed: labelled rows that do not add up (R7) are a finding, also when no total matches", async () => {
  const messy = await importCheckupFixture("messy.csv");
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify(state.suspectedTotalLabelIndexes.map((index) => getSourceRowNumber(state.rows[index])))")), [100, 105, 109, 268, 298]);
  assert.equal(messy.evaluate("state.suspectedTotals.length"), 0);
  // The first screen has the finding, the five rows its places; the report has no section for them.
  assert.deepEqual(findingsOf(messy).filter((line) => line.startsWith("labelMismatch")).length, 1);
  assert.equal(messy.evaluate('openDataJump({ finding: { kind: "labelMismatch" } })'), true);
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify(state.dataJump.items.map((item) => getSourceRowNumber(state.rows[item.index])))")), [100, 105, 109, 268, 298]);
  assert.equal(reportPart(messy, "totals"), null);
  // The seven tables whose labels are values: no labelled row is left, so nothing is said.
  for (const [name, make] of Object.entries(NORMAL_TOTAL_TABLES)) {
    const scope = await importCsvFile(make(), `${name}.csv`);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotalLabelIndexes)")), [], name);
    assert.equal(findingsOf(scope).some((line) => line.startsWith("labelMismatch")), false, name);
    assert.equal(reportPart(scope, "totals"), null, name);
  }
  // More than five: the first five, then 等; a total that adds up is not among them.
  const rows = [["甲", 10], ["乙", 20], ["合计", 30], ["A小计", 999], ["B小计", 998], ["C小计", 997], ["D小计", 996], ["E小计", 995], ["F小计", 994], ["丙", 5], ["丁", 6], ["戊", 7]];
  const six = await importCsvFile(csvOfRows(["名称", "金额"], rows), "six.csv");
  assert.deepEqual(findingsOf(six).filter((line) => line.startsWith("labelMismatch")), ["labelMismatch: 第 5、6、7、8、9 行等写着合计或小计 · 数字和上面的行对不上，按普通数据算"]);
  // checkSuspectedTotals() names them: the one key it adds.
  assert.deepEqual(JSON.parse(six.evaluate("JSON.stringify(Object.keys(checkSuspectedTotals(state.rows, state.fields, state.profiles, getSourceRowNumber, state.totalLabelRows)))")), ["totals", "labelRowCount", "labelIndexes"]);
  six.evaluate("resetAnalysisState()");
  assert.deepEqual(JSON.parse(six.evaluate("JSON.stringify(state.suspectedTotalLabelIndexes)")), []);
});

// The findings count the rows in analysis, so the rows left out are in none of them
// and no half sentence says they are left out.
test("v3.4.0 also noticed: rows left out of the analysis are in no finding", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const before = findingsOf(orders);
  orders.evaluate('__keepTotals()');
  // The blanks and the high value were all on row 44.
  assert.deepEqual(findingsOf(orders), ["idDuplicate: 「订单编号」有 1 个值重复出现 · 就是整行重复的第 20、21 行，处理好就没有了"]);
  assert.equal(textOf(orders, "checkupOthersNote"), "不计入上面的 11 行");
  orders.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.deepEqual(findingsOf(orders), ["idDuplicate: 1 value repeats in “订单编号” · the duplicate rows 20, 21; gone once you deal with them"]);
  orders.evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  // Row 21 left out too: 订单编号 has no repeated value among the rows in analysis.
  orders.evaluate('__deleteRepeats()');
  assert.deepEqual(findingsOf(orders), []);
  assert.equal(textOf(orders, "checkupOthersNote"), "");
  assert.equal(JSON.parse(orders.evaluate("JSON.stringify(state.checkupOthers)")).some((finding) => "excluded" in finding), false);
  // Brought back: the findings of the whole file again.
  orders.evaluate('__remindTotals(); undoTableStep()');
  assert.deepEqual(findingsOf(orders), before);
  assert.equal(findingsOf(orders).some((line) => line.includes("不计入分析")), false);
});

test("v3.4.0 also noticed: each finding goes to the data module (v3.5.1)", async () => {
  const kinds = JSON.parse(createScriptContext().evaluate("JSON.stringify([Object.keys(CHECKUP_FINDING_NAMES), [...DATA_JUMP_COLUMN_KINDS], Object.keys(CHECKUP_FINDING_GO_OF)])"));
  assert.deepEqual(kinds.slice(0, 2), [["idDuplicate", "blanks", "maybe", "outliers", "labelMismatch", "garbled", "mistyped"], ["emptyColumns", "constant", "numericLooking", "unitConflict"]]);
  assert.deepEqual([...kinds[2]].sort(), [...kinds[0], ...kinds[1]].sort(), "all eleven kinds");
  const messy = await importCheckupFixture("messy.csv");
  messy.evaluate(`handleCheckupFindingClick({ target: { closest: () => ({ dataset: { checkupFinding: "5" } }) } })`);
  assert.equal(messy.context.document.body.dataset.module, "dataSection");
  assert.deepEqual([jumpState(messy).items.length, jumpBar(messy).kind], [5, "写着合计或小计"]);
  assert.equal(messy.evaluate("state.checkupOthers[1].kind"), "emptyColumns");
  messy.evaluate('showModule("overviewSection")');
  messy.evaluate(`handleCheckupFindingClick({ target: { closest: () => ({ dataset: { checkupFinding: "1" } }) } })`);
  assert.equal(messy.context.document.body.dataset.module, "dataSection");
  assert.equal(jumpBar(messy).kind, "「备注」整列为空");
  assert.match(repoFile("script.js"), /dom\.checkupOthersList\.addEventListener\("click", handleCheckupFindingClick\);/);
  // Phones: the title and the note under each other, the blue word at their right.
  assert.match(repoFile("style.css"), /@media \(max-width: 640px\) \{[\s\S]*?\.checkup-findings-list \.checkup-finding \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\) auto;/);
});

const CLEAN_TABLE_CSV = "姓名,入职日期,月薪\r\n张一,2023-03-13,8000\r\n张二,2023-04-02,8100\r\n张三,2023-05-20,8200\r\n张四,2023-06-11,8300\r\n张五,2023-07-08,8400\r\n";

test("v3.4.0 checked (R21): nothing to fix shows what was checked and a way to the statistics, in Chinese and in English", async () => {
  const clean = await importCsvFile(CLEAN_TABLE_CSV, "clean.csv");
  assert.equal(clean.evaluate("state.checkupSummary.rowCount"), 0);
  assert.deepEqual(checkedOf(clean), [
    "没有疑似合计行和整行重复，也没有公式错误 · 每一行都和其他行比较过",
    "数字和日期都读得出，日期写法一致 · 「入职日期」全部是 2023-03-13 这种写法",
    "没有要确认的像是空值的写法，也没有写法不一样的值 · 包括多余的空格、大小写和全角半角的不同"
  ]);
  assert.equal(clean.elements.get("checkupChecked").classList.contains("hidden"), false);
  assert.equal(clean.elements.get("checkupOpenStats").classList.contains("hidden"), false);
  assert.match(checkupHtml(clean, "checkupCheckedList"), /^<li class="checkup-checked-item"><span class="checkup-check" aria-hidden="true"><\/span><b>没有疑似合计行和整行重复，也没有公式错误<\/b><span class="checkup-checked-note">每一行都和其他行比较过<\/span><\/li>/);
  // No 不计入上面的 0 行 when other findings show: a blank cell is one, and nothing needs attention.
  const blank = await importCsvFile(CLEAN_TABLE_CSV.replace("张三,2023-05-20,8200", "张三,2023-05-20,"), "blank.csv");
  assert.equal(blank.evaluate("state.checkupSummary.rowCount"), 0);
  assert.deepEqual(findingsOf(blank), ["blanks: 空值 1 个 · 都在「月薪」里"]);
  assert.equal(blank.elements.get("checkupOthers").classList.contains("hidden"), false);
  assert.equal(textOf(blank, "checkupOthersNote"), "");
  const en = await importCsvInLanguage(CLEAN_TABLE_CSV, "clean.csv", "en");
  assert.deepEqual(checkedOf(en), [
    "No possible totals, duplicate rows or formula errors · every row compared with the others",
    "Numbers and dates all read, one date format per column · “入职日期” is always like 2023-03-13",
    "No values that may mean blank to confirm, and no values written differently · including extra spaces, upper and lower case, and full-width forms"
  ]);
  // The buttons: 查看统计 (primary) (导出体检报告 is in the export panel).
  const html = indexHtmlSource();
  assert.match(html, /<div class="checkup-actions">\s*<button id="checkupOpenStats" class="checkup-open hidden" type="button">查看统计<\/button>\s*<\/div>/);
  const english = JSON.parse(en.evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual([english["checkup.openStats"], english["checkup.checked"], english["checkup.others"]], ["Open Stats", "What was checked", "Also noticed"]);
  const script = repoFile("script.js");
  assert.match(script, /dom\.checkupOpenStats\.addEventListener\("click", \(\) => showModule\("statisticsSection"\)\);/);
  clean.evaluate('showModule("statisticsSection")');
  assert.equal(clean.context.document.body.dataset.module, "statisticsSection");
  // Something to fix: neither the list nor the button.
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.equal(checkedOf(orders), null);
  assert.equal(orders.elements.get("checkupChecked").classList.contains("hidden"), true);
  assert.equal(orders.elements.get("checkupOpenStats").classList.contains("hidden"), true);
});

test("v3.4.0 checked (R21): the second item by the columns there are, and the first with rows left out", async () => {
  const second = async (csv) => checkedOf(await importCsvFile(csv, "t.csv"))?.[1] ?? null;
  // Numbers and several date columns.
  assert.equal(await second("姓名,入职日期,生日,月薪\r\n张一,2023-03-13,1990-01-02,8000\r\n张二,2023-04-02,1991-02-03,8100\r\n张三,2023-05-20,1992-03-04,8200\r\n张四,2023-06-11,1993-04-05,8300\r\n张五,2023-07-08,1994-05-06,8400\r\n"),
    "数字和日期都读得出，日期写法一致 · 2 个日期列各自只有一种写法");
  // Numbers only.
  assert.equal(await second("姓名,月薪,奖金\r\n张一,8000,100\r\n张二,8100,110\r\n张三,8200,120\r\n张四,8300,130\r\n张五,8400,140\r\n"), "数字都读得出 · 2 个数字列");
  // Dates only.
  assert.equal(await second("姓名,入职日期\r\n张一,2023-03-13\r\n张二,2023-04-02\r\n张三,2023-05-20\r\n张四,2023-06-11\r\n张五,2023-07-08\r\n"), "日期都读得出，写法一致 · 「入职日期」全部是 2023-03-13 这种写法");
  // Neither: three items become two (the third is now second).
  const text = await importCsvFile("姓名,部门\r\n张一,甲\r\n张二,乙\r\n张三,甲\r\n张四,乙\r\n张五,甲\r\n", "t.csv");
  assert.deepEqual(checkedOf(text).map((line) => line.split(" · ")[0]), ["没有疑似合计行和整行重复，也没有公式错误", "没有要确认的像是空值的写法，也没有写法不一样的值"]);
  // A total row kept: nothing left to handle, and the first item, which would say there is none, is left out.
  const total = await importCsvFile("姓名,月薪\r\n张一,8000\r\n张二,8100\r\n张三,8200\r\n张四,8300\r\n张五,8400\r\n合计,41000\r\n", "total.csv");
  assert.equal(total.evaluate("state.checkupSummary.rowCount"), 1);
  total.evaluate('__keepTotals()');
  assert.equal(checkedOf(total)[0], "数字都读得出 · 1 个数字列");
  total.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.equal(checkedOf(total).length, 2);
});

test("v3.4.0 also noticed and checked: made with the checkup counts; language switches only write the words", async () => {
  for (const scope of [await importCheckupFixture("messy.csv"), await importCsvFile(CLEAN_TABLE_CSV, "clean.csv")]) {
    scope.evaluate("globalThis.__made = 0; for (const name of ['buildCheckupOtherData', 'buildCheckupCheckedData']) { const original = globalThis[name]; globalThis[name] = (...args) => { __made += 1; return original(...args); }; }");
    const zh = checkupHtml(scope, "checkupOthersList") + checkupHtml(scope, "checkupCheckedList");
    scope.evaluate('setInterfaceLanguage("en"); rerenderForLanguage(); setInterfaceLanguage("zh"); rerenderForLanguage()');
    assert.equal(scope.evaluate("__made"), 0);
    assert.equal(checkupHtml(scope, "checkupOthersList") + checkupHtml(scope, "checkupCheckedList"), zh);
    assert.doesNotMatch(scope.evaluate("JSON.stringify([state.checkupOthers, state.checkupChecked])"), /其他发现|查过的|不计入|空值 |Also noticed|blank cells/);
  }
});

// Counts the column scans of the findings: an outlier column read (scanCheckupOutlierRows(), with
// its field) and an ID column grouped (groupIdValueIndexes(), listIdDuplicateRows()).
const countCheckupScans = (scope) => scope.evaluate(`globalThis.__scans = { outlier: [], id: 0 };
  { const scan = scanCheckupOutlierRows; globalThis.scanCheckupOutlierRows = (profile, stat) => { __scans.outlier.push(profile.field); return scan(profile, stat); }; }
  for (const name of ['groupIdValueIndexes', 'listIdDuplicateRows']) { const original = globalThis[name]; globalThis[name] = (...args) => { __scans.id += 1; return original(...args); }; }`);
const checkupScans = (scope) => JSON.parse(scope.evaluate("JSON.stringify(__scans)"));
// The findings made again from nothing kept: what the cached ones must equal.
// Its own scans are not counted.
const freshFindings = (scope) => scope.evaluate("JSON.stringify((() => { const counted = globalThis.__scans; globalThis.__scans = { outlier: [], id: 0 }; const kept = state.formatScans.outlierRows; state.formatScans.outlierRows = new WeakMap(); const map = state.idDuplicateRowIndexes; state.idDuplicateRowIndexes = new Map(); buildIdDuplicateSummary(state.rows, state.fields, state.profiles, getSourceRowNumber, state.idDuplicateRowIndexes); const out = buildCheckupOtherData(); state.formatScans.outlierRows = kept; state.idDuplicateRowIndexes = map; globalThis.__scans = counted; return out; })())");

test("v3.4.0 also noticed: leaving rows out or back in scans no column, and the findings follow the rows in analysis", async () => {
  const messy = await importCheckupFixture("messy.csv");
  const before = messy.evaluate("JSON.stringify(state.checkupOthers)");
  assert.ok(JSON.parse(before).some((finding) => finding.kind === "idDuplicate") && JSON.parse(before).some((finding) => finding.kind === "outliers"));
  countCheckupScans(messy);
  messy.evaluate('__leaveOut(listRepeatedRowIndexes())');
  const out = JSON.parse(messy.evaluate("JSON.stringify(state.checkupOthers)"));
  // No half sentence (the findings count the rows in analysis; the field is gone).
  assert.ok(!out.some((finding) => "excluded" in finding), "no half sentence");
  // The findings before, on the 286 rows in analysis: 订单号's 12 repeated values were
  // all the duplicate rows (none repeats now) and 整列为空 counts 286 rows; the rest is the same.
  const expected = JSON.parse(before).filter((finding) => finding.kind !== "idDuplicate").map((finding) => (finding.kind === "emptyColumns" ? { ...finding, rows: 286 } : finding));
  assert.equal(JSON.parse(before).find((finding) => finding.kind === "idDuplicate").duplicateRows, true);
  assert.equal(JSON.stringify(out), JSON.stringify(expected));
  assert.equal(messy.evaluate("JSON.stringify(state.checkupOthers)"), freshFindings(messy));
  messy.evaluate('__leaveOut([])');
  assert.equal(messy.evaluate("JSON.stringify(state.checkupOthers)"), before);
  // The bounds of the rows in analysis are new once, so 金额 is read once; both
  // bounds are then kept (checkupOutlierRows()'s two entries) and bringing the rows back reads nothing.
  assert.deepEqual(checkupScans(messy), { outlier: ["金额"], id: 0 });
  // The sample's total row too, and a direct call.
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  countCheckupScans(orders);
  orders.evaluate('__keepTotals(); __remindTotals(); buildCheckupOtherData()');
  assert.deepEqual(checkupScans(orders), { outlier: [], id: 0 });
});

test("v3.4.0 also noticed: a field type change scans only that column, and the kept rows give the same findings", async () => {
  const rows = Array.from({ length: 12 }, (_, index) => [index < 11 ? index + 1 : 999, index === 3 ? "N/A" : index < 11 ? 10 + index : 900, index % 2 ? "甲" : "乙"]);
  const scope = await importCsvFile(csvOfRows(["序号", "金额", "部门"], rows), "scan.csv");
  assert.equal(scope.evaluate("getFieldProfile('序号').typeKey"), "id");
  assert.deepEqual(findingsOf(scope).filter((line) => line.startsWith("outliers")), ["outliers: 「金额」有 1 个偏大的值 · 按四分位距规则找出，不一定是错误"]);
  countCheckupScans(scope);
  setFieldType(scope, "序号", "numeric");
  assert.deepEqual(checkupScans(scope).outlier, ["序号"]);
  assert.deepEqual(findingsOf(scope).filter((line) => line.startsWith("outliers")), ["outliers: 偏大的值 2 个 · 在 2 列里，不一定是错误"]);
  assert.equal(scope.evaluate("JSON.stringify(state.checkupOthers)"), freshFindings(scope));
  // Another column's type: no outlier column is read again.
  setFieldType(scope, "部门", "ignore");
  setFieldType(scope, "序号", "id");
  assert.deepEqual(checkupScans(scope).outlier, ["序号"]);
  assert.equal(scope.evaluate("JSON.stringify(state.checkupOthers)"), freshFindings(scope));
  // Back to numeric: the same type, keys and bounds as its kept rows, so they serve.
  setFieldType(scope, "序号", "numeric");
  assert.deepEqual(checkupScans(scope).outlier, ["序号"]);
  assert.equal(scope.evaluate("JSON.stringify(state.checkupOthers)"), freshFindings(scope));
  // A cell cleared gives that column a new profile: it alone is read again.
  scope.evaluate('__clearWriting("金额", "N/A")');
  assert.deepEqual(checkupScans(scope).outlier, ["序号", "金额"]);
  assert.equal(scope.evaluate("JSON.stringify(state.checkupOthers)"), freshFindings(scope));
  scope.evaluate("resetAnalysisState()");
  assert.equal(scope.evaluate("state.idDuplicateRowIndexes.size"), 0);
});

// ---- The cards' data from the checkup's own cells ----
// What the cards' data must equal, made the direct way: the 查看 count from listProblemRows() and the
// placeholder and conversion samples and details by reading and sorting every cell.
const CARD_REFERENCE = `(() => {
  const s = state.checkupSummary;
  if (!s) return "[]";
  const out = [];
  s.kinds.forEach((item) => {
    const fields = checkupFieldsByCount(item.cells.filter((cell) => cell.field !== null));
    if (fields.length <= 1 && ["suspectedTotal", "formulaError", "conversion", "lookAlike", "parseWarnings"].includes(item.kind)) {
      const category = fields.length ? { kind: item.kind, field: fields[0].field } : { kind: item.kind };
      const list = listProblemRows(category);
      const listed = list ? new Set(list.items.map((entry) => entry.index).filter((index) => index !== null && index !== undefined)).size : 0;
      const cardRows = fields.length ? new Set(fields[0].cells.map((cell) => cell.index)).size : item.rows.length;
      out.push({ kind: item.kind, view: listed, viewed: checkupViewedRowCount(category, cardRows) });
    }
    const card = state.checkupCards.find((entry) => entry.kind === item.kind);
    const text = (index, field) => ({ line: checkupLineOf(index), value: displayValue(state.rows[index][field]), form: "text" });
    if (item.kind === "placeholder") {
      const cells = item.cells.slice().sort((a, b) => a.index - b.index);
      const keyOf = (cell) => placeholderKey(state.rows[cell.index][cell.field]);
      const failing = cells.filter((cell) => { const profile = getFieldProfile(cell.field); const fails = profile && getProfileConversionCheck(profile, profile.typeKey); return Boolean(fails && fails(state.rows[cell.index][cell.field])); });
      const expected = { samples: cells.slice(0, 2).map((cell) => text(cell.index, cell.field)), detail: { keys: [...new Set(cells.map(keyOf))], failing: failing.length ? { ...checkupLines(failing.map((cell) => cell.index), CHECKUP_GROUP_LINE_LIMIT), keys: [...new Set(failing.map(keyOf))], date: getFieldProfile(failing[0].field)?.typeKey === "date" } : null } };
      // v4.1.0 ③ (U1): the card's 一起改… names no number (the count was 按空值处理（N 处）'s).
      out.push({ kind: "placeholder", expected: JSON.stringify(expected), actual: JSON.stringify({ samples: card.samples, detail: card.detail, action: card.action.count }) });
    }
    if (item.kind === "conversion") {
      const values = (cells, field) => cells.filter((cell) => !placeholderKey(state.rows[cell.index][field]));
      const firstCells = values(fields[0].cells, fields[0].field);
      const expected = { samples: (firstCells.length ? firstCells : fields[0].cells).slice(0, 2).map((cell) => text(cell.index, cell.field)), examples: fields.map((entry) => displayValue(state.rows[(values(entry.cells, entry.field)[0] || entry.cells[0]).index][entry.field])) };
      out.push({ kind: "conversion", expected: JSON.stringify(expected), actual: JSON.stringify({ samples: card.samples, examples: card.detail.parts.map((part) => part.example) }) });
    }
  });
  return JSON.stringify(out);
})()`;
const checkCardsAgainstReference = (scope, name) => {
  const checks = JSON.parse(scope.evaluate(CARD_REFERENCE));
  checks.forEach((check) => {
    if ("view" in check) assert.equal(check.viewed, check.view, `${name} ${check.kind} 查看`);
    else assert.equal(check.actual, check.expected, `${name} ${check.kind}`);
  });
  return checks.length;
};
// Placeholders in a number, a date and a text column (more than four failing rows, two in one row),
// a second-tier "-" before a real bad value, and a total row and a duplicate row to leave out.
const CARD_CASES_CSV = csvOfRows(["名称", "金额", "日期", "备注"], [
  ["甲", "-", "2025-01-02", "N/A"], ["乙", "N/A", "NULL", "好"], ["丙", "12", "2025-01-04", "好"], ["丁", "N/A", "2025-01-05", "NULL"],
  ["戊", "abc", "2025-01-06", "好"], ["己", "N/A", "NULL", "好"], ["庚", "15", "2025-01-08", "N/A"], ["辛", "NULL", "2025-01-09", "好"],
  ["壬", "17", "2025-01-10", "好"], ["癸", "18", "2025-01-11", "好"], ["子", "19", "2025-01-12", "好"], ["子", "19", "2025-01-12", "好"],
  ["丑", "21", "2025-01-14", "好"], ["寅", "22", "2025-01-15", "好"],
  ...Array.from({ length: 20 }, (_, index) => [`卯${index + 1}`, String(30 + index), `2025-02-${String(index + 1).padStart(2, "0")}`, "好"]),
  ["合计", "999", "", ""]
]);

test("v3.4.0 perf: the cards' data reads no row and lists nothing, and equals the direct way", async () => {
  const scope = await importCsvFile(CARD_CASES_CSV, "cards.csv");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.checkupSummary.kinds.map((item) => item.kind))")), ["duplicateRows", "conversion", "placeholder"]);
  assert.ok(checkCardsAgainstReference(scope, "cards.csv") >= 3);
  // The failing rows: more than four, the number column and the date column both on rows 3 and 7.
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(state.checkupCards.find((card) => card.kind === "placeholder").detail.failing)')), { lines: [3, 3, 5, 7], more: true, keys: ["N/A", "NULL"], date: false });
  // Counted only while the cards are made (the findings' half sentences read the rows left out).
  scope.evaluate(`globalThis.__reads = { key: 0, list: 0, check: 0, cards: 0 }; globalThis.__inCards = false;
    { const cards = buildCheckupCardData; globalThis.buildCheckupCardData = (...a) => { __reads.cards += 1; __inCards = true; try { return cards(...a); } finally { __inCards = false; } }; }
    { const key = placeholderKey; globalThis.placeholderKey = (...a) => { if (__inCards) __reads.key += 1; return key(...a); }; }
    { const make = getProfileConversionCheck; globalThis.getProfileConversionCheck = (...a) => { const fails = make(...a); return fails && ((value) => { if (__inCards) __reads.check += 1; return fails(value); }); }; }
    for (const name of ["listProblemRows", "listConversionFailureRows", "listPlaceholderRows", "listFormulaErrorRows", "listLookAlikeRows", "listParseWarningRows", "listSuspectedTotalRows"]) { const list = globalThis[name]; globalThis[name] = (...a) => { if (__inCards) __reads.list += 1; return list(...a); }; }`);
  const before = scope.evaluate("JSON.stringify(state.checkupCards)");
  assert.equal(scope.evaluate("JSON.stringify(buildCheckupCardData(state.checkupSummary))"), before);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(__reads)")), { key: 0, list: 0, check: 0, cards: 1 });
  // Leaving rows out and back in: the cards are made twice more and read nothing.
  scope.evaluate('__deleteRepeats(); undoTableStep()');
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(__reads)")), { key: 0, list: 0, check: 0, cards: 3 });
  assert.equal(scope.evaluate("JSON.stringify(state.checkupCards)"), before);
});

test("v3.4.0 perf: on every fixture and example, before and after rows are left out, the cards equal the direct way", async () => {
  const scopes = [
    ...await Promise.all(STAGE3_IMPORT_FILES.map(async (fileName) => [fileName, await importStage3Fixture(fileName)])),
    ...await Promise.all(listExampleCsvFiles().map(async (fileName) => [fileName, await importCsvFile(readExampleCsv(fileName), fileName)])),
    ["messy.csv", await importCheckupFixture("messy.csv")], ["messy-en.csv", await importCheckupFixture("messy-en.csv", "en")],
    ["cards.csv", await importCsvFile(CARD_CASES_CSV, "cards.csv")],
    // A formula error and a short row on a duplicate row: once it is left out, the viewer still lists it.
    ["formula-dup.xlsx", await importWorkbookFile(buildErrorWorkbook([["名", "额", "说明"], ["A", 10, "好"], ["B", { e: 7 }, "好"], ["B", { e: 7 }, "好"], ["C", 30, "好"]]))],
    ["short-dup.csv", await importCsvFile("名,额,说明\r\nA,1,好\r\nB,2\r\nB,2\r\nC,3,好\r\n", "short-dup.csv")]
  ];
  let checked = 0;
  for (const [name, scope] of scopes) {
    if (!scope.evaluate("Boolean(state.checkupSummary)")) continue;
    checked += checkCardsAgainstReference(scope, name);
    scope.evaluate('if (state.suspectedTotals.length) __keepTotals(); if (state.duplicateRows > 0) __deleteRepeats()');
    checked += checkCardsAgainstReference(scope, `${name} (rows left out)`);
  }
  assert.ok(checked > 40, `checked ${checked}`);
});

// ---- Card actions, the toast and 已处理 (G) ----
// The toast: its sentence, its second line, its tone, whether 重新提醒 shows, and the words of the button that reads a column another way.
const toastOf = (scope) => [textOf(scope, "checkupToastText"), textOf(scope, "checkupToastNote"), scope.elements.get("checkupToast").dataset.tone, !isHidden(scope, "checkupToastRemind"), isHidden(scope, "checkupToastRead") ? "" : textOf(scope, "checkupToastRead")];
const NO_TOAST = ["", "", "", false, ""];
const handledOf = (scope) => htmlText(scope, "checkupHandled");
const rowCountOf = (scope) => scope.evaluate("state.checkupSummary.rowCount");
const cardClick = (scope, kind) => scope.evaluate(`handleCheckupClick({ target: { closest: (selector) => (selector === ".checkup-segment" ? null : { dataset: { checkupKind: ${JSON.stringify(kind)} } }) } })`);
const handledClick = (scope, kind) => scope.evaluate(`handleCheckupHandledClick({ target: { closest: () => ({ dataset: { checkupRemind: ${JSON.stringify(kind)} } }) } })`);

test("v3.4.0 handled (v4.3.0 口径三 2 和 3): 不用改 on the cards, N 12 → 11 → 9 and back, with the toast and 已处理 in Chinese and in English", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const cardsBefore = checkupCards(orders);
  const keep = (scope, kind) => checkupClick(scope, { checkupAction: "keep", checkupKind: kind });
  assert.equal(rowCountOf(orders), 12);
  assert.deepEqual(toastOf(orders), NO_TOAST);
  assert.equal(isHidden(orders, "checkupHandledSection"), true);
  // The total row, then the card's duplicate rows: only the last click is said, with 重新提醒.
  keep(orders, "suspectedTotal");
  assert.equal(rowCountOf(orders), 11);
  assert.deepEqual(toastOf(orders), ["第 44 行“合计”留在表里，导出也有", "统计不算它，免得同一笔钱算两遍", "success", true, ""]);
  keep(orders, "duplicateRows");
  assert.equal(rowCountOf(orders), 9);
  assert.deepEqual(toastOf(orders), ["整行重复 2 行不再提醒，表里还是原样", "", "success", true, ""]);
  assert.equal(isHidden(orders, "checkupHandledSection"), false);
  assert.equal(handledOf(orders), "不用改：疑似合计 / 小计行 1 行 表里和导出都有，统计不算它 重新提醒 不用改：整行重复 2 行 表里还是原样，不再提醒 重新提醒");
  assert.match(checkupHtml(orders, "checkupHandled"), /<button type="button" class="secondary-button checkup-handled-undo" data-checkup-remind="suspectedTotal" aria-label="重新提醒：疑似合计 \/ 小计行">重新提醒<\/button>/);
  // A language switch writes both again; back in Chinese they are as they were.
  const zh = checkupHtml(orders, "checkupHandled") + textOf(orders, "checkupToastText");
  switchLanguage(orders, "en");
  assert.deepEqual(toastOf(orders), ["Duplicate rows: 2 rows kept as they are. No more reminders", "", "success", true, ""]);
  assert.equal(handledOf(orders), "Kept as is: Possible total or subtotal rows, 1 row in the table and in the export, not counted in the statistics Remind me again Kept as is: Duplicate rows, 2 rows unchanged in the table, no more reminders Remind me again");
  switchLanguage(orders, "zh");
  assert.equal(checkupHtml(orders, "checkupHandled") + textOf(orders, "checkupToastText"), zh);
  // The toast's 重新提醒 takes back its click; 已处理's 重新提醒 its own kind.
  orders.evaluate("handleCheckupToastRemind()");
  assert.deepEqual(toastOf(orders), ["整行重复 2 行会重新提醒", "", "success", false, ""]);
  assert.equal(handledOf(orders), "不用改：疑似合计 / 小计行 1 行 表里和导出都有，统计不算它 重新提醒");
  handledClick(orders, "suspectedTotal");
  assert.deepEqual(toastOf(orders), ["疑似合计 / 小计行 1 行会重新提醒，统计也重新算进来了", "", "success", false, ""]);
  assert.equal(isHidden(orders, "checkupHandledSection"), true);
  assert.deepEqual(checkupCards(orders), cardsBefore);
  // Many groups (乱表), and the other units: cells are 处, whole rows 行.
  const messy = await importCheckupFixture("messy.csv");
  const said = [];
  for (const kind of ["duplicateRows", "conversion", "placeholder", "dateStyle", "lookAlike", "parseWarnings"]) {
    keep(messy, kind);
    said.push(toastOf(messy)[0]);
  }
  assert.deepEqual(said, ["整行重复 24 行不再提醒，表里还是原样", "认不出的数字或日期 22 处不再提醒，表里还是原样", "“N/A”9 处不再提醒，表里还是原样",
    "日期写法混用 9 处不再提醒，表里还是原样", "同一个值，写法不一样 14 处不再提醒，表里还是原样", "读取时有疑问 1 处不再提醒，表里还是原样"]);
  // Everything handled, some of it kept: the title says so.
  assert.equal(rowCountOf(messy), 0);
  assert.match(htmlText(messy, "checkupTotal"), /^没有要处理的了 有 79 处你说过不用改$/);
  switchLanguage(messy, "en");
  assert.match(htmlText(messy, "checkupTotal"), /^Nothing left to handle You kept 79 places as they are$/);
  assert.equal(messy.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true);
});

test("v3.4.0 toast: role=status, the focus goes from the card that is gone to its button, it goes with another module or file while 已处理 stays", async () => {
  assert.match(indexHtmlSource(), /<div id="checkupToast" class="checkup-toast is-empty">\s*<div class="checkup-toast-words">\s*<p id="checkupToastText" class="checkup-toast-text" role="status"><\/p>\s*<p id="checkupToastNote" class="checkup-toast-note" role="status"><\/p>\s*<\/div>\s*<div class="checkup-toast-buttons">\s*<button id="checkupToastRead" class="checkup-toast-button hidden" type="button"><\/button>\s*<button id="checkupToastRemind" class="checkup-toast-button hidden" type="button">重新提醒<\/button>\s*<\/div>\s*<\/div>\s*<div id="checkupPanel"/);
  assert.match(indexHtmlSource(), /<div id="checkupOthersList"[^>]*><\/div>\s*<\/section>\s*<section id="checkupHandledSection" class="checkup-handled hidden" aria-labelledby="checkupHandledTitle">\s*<div class="checkup-caption">\s*<h3 id="checkupHandledTitle">已处理<\/h3>\s*<\/div>\s*<ul id="checkupHandled" class="checkup-handled-list"><\/ul>\s*<\/section>\s*<\/section>\s*<section id="dataSection"/);
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual([english["checkup.handled"], english["checkup.remind"]], ["Handled", "Remind me again"]);
  const script = repoFile("script.js");
  assert.match(script, /dom\.checkupToastRemind\.addEventListener\("click", handleCheckupToastRemind\);\r?\ndom\.checkupToastRead\.addEventListener\("click", handleCheckupToastRead\);/);
  assert.match(script, /dom\.checkupHandled\.addEventListener\("click", handleCheckupHandledClick\);/);
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  // The pressed button goes with its card, so the focus moves to the toast's 重新提醒; back again, to the card's 不用改.
  orders.evaluate("globalThis.__focused = []; for (const id of ['checkupToastRemind', 'checkupToastRead', 'checkupToastText', 'checkupToast']) { dom[id].focus = () => __focused.push(id); }");
  orders.evaluate(`document.getElementById("checkupCard-suspectedTotal").querySelector = (selector) => (selector === 'button[data-checkup-action="keep"]' ? { focus: () => __focused.push("card") } : null)`);
  orders.evaluate('keepCheckupCard("duplicateRows"); keepCheckupCard("suspectedTotal"); handleCheckupToastRemind()');
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(__focused)")), ["checkupToastRemind", "checkupToastRemind", "card"]);
  // Another module: the toast goes, 已处理 stays; coming back shows no toast.
  assert.notEqual(textOf(orders, "checkupToastText"), "");
  orders.evaluate('showModule("statisticsSection")');
  assert.deepEqual(toastOf(orders), NO_TOAST);
  assert.equal(orders.elements.get("checkupToast").classList.contains("is-empty"), true);
  assert.equal(orders.evaluate("state.checkupToast"), null);
  assert.match(handledOf(orders), /^不用改：整行重复 2 行/);
  orders.evaluate('showModule("overviewSection")');
  assert.deepEqual(toastOf(orders), NO_TOAST);
  // A switch writes nothing into an empty toast.
  switchLanguage(orders, "en");
  assert.deepEqual(toastOf(orders), NO_TOAST);
  switchLanguage(orders, "zh");
  // The next operation replaces it; a new import or worksheet ends it.
  orders.evaluate('keepCheckupCard("suspectedTotal")');
  assert.match(textOf(orders, "checkupToastText"), /^第 44 行“合计”留在表里，导出也有$/);
  orders.evaluate("resetAnalysisState()");
  assert.deepEqual(toastOf(orders), NO_TOAST);
  assert.equal(orders.evaluate("state.keptPlaces.size + state.keptTotals.length"), 0);
  assert.equal(orders.evaluate("state.checkupToast"), null);
});

// ---- Phone and English details ----
// The sentences of the checkup as shown: every part of the first screen that the checkup writes, with
// the cards' sample chips taken out (they are the user's cells), and the labels of the bar and the dots.
const CHECKUP_SENTENCE_IDS = ["checkupTotal", "checkupLegend", "checkupOverlap", "checkupCards", "checkupHandled", "checkupCheckedList", "checkupOthersNote", "checkupOthersList", "checkupToastText"];
const checkupSentences = (scope) => {
  // Each text node on its own (an element's tags split it), so two items are never read as one.
  const parts = CHECKUP_SENTENCE_IDS.flatMap((id) => {
    const element = scope.elements.get(id);
    const html = element.innerHTML || "";
    if (!html) return [element.textContent || ""];
    return html.replace(/<span class="checkup-sample(?:-line)?">[\s\S]*?<\/span>(?=<span|<\/div>)/g, "\n").replace(/<[^>]+>/g, "\n").split("\n");
  });
  const labels = [...(scope.elements.get("checkupBar").innerHTML + scope.elements.get("sidebarFieldList").innerHTML).matchAll(/aria-label="([^"]*)"/g)].map((match) => match[1]);
  // Escaped as written by escapeHtml(): read back as text (an apostrophe is &#039; in the page).
  const unescape = (text) => text.replace(/&#0*39;/g, "'").replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  return [...parts, ...labels].map((text) => unescape(text).replace(/\s+/g, " ").trim()).filter(Boolean);
};

test("v3.4.0 words: every checkup sentence in both languages: English without Chinese, category, empty or contractions; Chinese without a space between two characters and with one after Latin letters or digits", async () => {
  const han = /[㐀-鿿]/;
  const states = [
    ["sample-orders.csv", async () => clickSampleButton(sampleOrdersFetchedText())],
    ["messy.csv", async () => importCheckupFixture("messy.csv")],
    ["clean.csv", async () => importCsvFile(CLEAN_TABLE_CSV, "clean.csv")],
    ["blank cell", async () => importCsvFile(CLEAN_TABLE_CSV.replace("张三,2023-05-20,8200", "张三,2023-05-20,"), "blank.csv")],
    ["公式错误.xlsx", async () => importStage3Fixture("公式错误.xlsx")],
    ["en-issues.csv", async () => importStage3Fixture("en-issues.csv")],
    ["写法不一致.csv", async () => importStage3Fixture("写法不一致.csv")],
    ["kept", async () => { const scope = await clickSampleButton(sampleOrdersFetchedText()); scope.evaluate('keepCheckupCard("suspectedTotal"); keepCheckupCard("duplicateRows")'); return scope; }],
    ["cleared", async () => { const scope = await clickSampleButton(sampleOrdersFetchedText()); scope.evaluate("__clearCommonWritings()"); return scope; }],
    ["all kept", async () => { const scope = await importCheckupFixture("messy.csv"); scope.evaluate("state.checkupSummary.kinds.map((item) => item.kind).forEach((kind) => keepCheckupCard(kind))"); return scope; }],
    ["undone", async () => { const scope = await importCheckupFixture("messy.csv"); scope.evaluate('keepCheckupCard("duplicateRows"); handleCheckupToastRemind()'); return scope; }]
  ];
  let checked = 0;
  for (const [name, make] of states) {
    const scope = await make();
    const zh = checkupSentences(scope);
    switchLanguage(scope, "en");
    const en = checkupSentences(scope);
    switchLanguage(scope, "zh");
    assert.ok(zh.length > 2 && en.length === zh.length, `${name}: ${zh.length} / ${en.length}`);
    for (const text of en) {
      // A total's columns are named without quotes, as in the statistics.
      const own = withoutQuoted(text).replace(/^(Row \d+, for example: )?.+(?= equals? the sum of )/, "$1");
      assert.doesNotMatch(own, han, `${name} en: ${text}`);
      assert.doesNotMatch(own, /\bcategor(y|ies)\b|\bempty\b/i, `${name} en: ${text}`);
      assert.doesNotMatch(own, /n['’]t\b/i, `${name} en: ${text}`);
    }
    for (const text of zh) {
      const own = withoutQuoted(text);
      assert.doesNotMatch(own, /[㐀-鿿] [㐀-鿿]/, `${name} zh: ${text}`);
      assert.doesNotMatch(own, /[A-Za-z0-9][㐀-鿿]/, `${name} zh: ${text}`);
    }
    checked += zh.length + en.length;
  }
  assert.ok(checked > 200, `checked ${checked}`);
});

test("v3.4.0 phone: the number and its words on one line, 导出体检报告 across the foot of the card, 需要处理's note under its title; wide 其他发现 rows keep the blue word on one line", () => {
  const css = repoFile("style.css");
  const phone = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (max-width: 390px)"));
  assert.match(phone, /\.checkup-panel \{\s*display: flex;\s*flex-direction: column;/);
  assert.match(phone, /\.checkup-headline \{\s*display: contents;\s*\}/);
  // 40 px on phones (the user chose it over the existing clamp, 28 px at 390).
  assert.match(phone, /\.checkup-total-number \{\s*font-size: 40px;\s*line-height: 44px;\s*\}/);
  assert.match(phone, /\.checkup-total-number ~ \.checkup-total-label \{\s*white-space: nowrap;\s*\}/);
  assert.match(phone, /\.checkup-bar \{\s*order: 1;\s*\}\s*\.checkup-legend \{\s*order: 2;\s*\}\s*\.checkup-actions \{\s*order: 3;\s*width: 100%;/);
  assert.match(phone, /\.checkup-caption-aside \{\s*flex-basis: 100%;\s*margin-left: 0;\s*\}/);
  // One block for wide screens (the one the field table already has), and the blue word never wraps.
  assert.equal((css.match(/@media \(min-width: 641px\) \{/g) || []).length, 1);
  const wide = css.slice(css.indexOf("@media (min-width: 641px) {"));
  assert.match(wide, /^@media \(min-width: 641px\) \{[\s\S]*?\.checkup-findings-list \.checkup-finding \{\s*flex-wrap: nowrap;\s*\}\s*\.checkup-finding-title \{\s*flex: 0 1 auto;\s*min-width: 0;\s*\}\s*\.checkup-finding-note \{\s*flex: 1 1 0;\s*min-width: 0;\s*\}\s*\}/);
  assert.match(cssRule(css, ".checkup-finding-go"), /flex: none;[\s\S]*white-space: nowrap;/);
});

// ---- The bar and the card arrow answer the mouse (H, boards orig-01…new-05) ----

test("v3.4.1 bar: coloured segments darken and grow under the mouse, the grey one does not; the card's buttons have no arrow (v4.3.0); reduced motion keeps only the colour", () => {
  // LF on every checkout (a Windows working tree is CRLF), so the slices below find their ends.
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  // The segments' own rule carries the transition (boards: .sg { transition: filter .15s, transform .15s }).
  assert.match(cssRule(css, ".checkup-segment"), /transition: filter 0\.15s ease, transform 0\.15s ease;/);
  // The rule that applies: coloured and dark segments only, more specific than the colour rules.
  assert.match(cssRule(css, '.checkup-segment:not([data-kind="clean"]):hover'), /^\s*filter: brightness\(0\.9\);\s*transform: scaleY\(1\.5\);\s*$/);
  assert.doesNotMatch(css, /\.checkup-segment(?:\[data-kind="clean"\])?:hover\s*\{/);
  // The action has no arrow.
  assert.doesNotMatch(css, /\.checkup-action(?::hover)?::after/);
  // The flash is an outline, never a shadow (cards have no shadow).
  assert.match(cssRule(css, ".checkup-card.is-flash"), /^\s*animation: checkup-card-flash 1s ease-out;\s*$/);
  const frames = css.slice(css.indexOf("@keyframes checkup-card-flash {"), css.indexOf("}\n}", css.indexOf("@keyframes checkup-card-flash {")) + 3);
  assert.match(frames, /0%, 35% \{ border-color: var\(--primary\); outline: 3px solid rgba\(0, 104, 224, 0\.28\); \}/);
  assert.match(frames, /100% \{ border-color: var\(--card-border\); outline: 3px solid rgba\(0, 104, 224, 0\); \}/);
  assert.doesNotMatch(frames, /box-shadow/);
  // Reduced motion: no growing segment, no fading ring; the ring shows for the second instead.
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {"));
  assert.match(reduced, /^@media \(prefers-reduced-motion: reduce\) \{\s*(?:\/\*[^*]*\*\/\s*)?\.checkup-segment:not\(\[data-kind="clean"\]\):hover \{ transform: none; \}\s*\.checkup-card\.is-flash \{ animation: none; border-color: var\(--primary\); outline: 3px solid rgba\(0, 104, 224, 0\.28\); \}/);
});

test("v3.4.1 bar: the card a segment leads to flashes for a second, the focus stays, a second click starts it again", async () => {
  const messy = await importCheckupFixture("messy.csv");
  messy.evaluate(`(() => {
    globalThis.__timers = [];
    globalThis.__cleared = [];
    setTimeout = (fn, ms) => { __timers.push({ fn, ms }); return __timers.length; };
    clearTimeout = (id) => { __cleared.push(id); };
    globalThis.__focused = 0;
    ["duplicateRows", "dateStyle"].forEach((kind) => { const card = document.getElementById("checkupCard-" + kind); card.focus = () => { __focused += 1; }; });
  })()`);
  const flashing = (kind) => messy.evaluate(`document.getElementById("checkupCard-${kind}").classList.contains("is-flash")`);
  assert.equal(flashing("dateStyle"), false);
  checkupClick(messy, { kind: "dateStyle" }, true);
  assert.equal(flashing("dateStyle"), true);
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify(__timers.map((t) => t.ms))")), [1000]);
  // A second click before the second is over: the earlier timer is cleared and its card stops; the
  // dark segment flashes the first card with rows of several kinds.
  checkupClick(messy, { kind: "multi" }, true);
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify(__cleared)")), [1]);
  assert.equal(flashing("dateStyle"), false);
  assert.equal(flashing("duplicateRows"), true);
  // After a second the class goes.
  messy.evaluate("__timers[1].fn()");
  assert.equal(flashing("duplicateRows"), false);
  // The same card again after it ended: it flashes again, nothing left to clear.
  checkupClick(messy, { kind: "duplicateRows" }, true);
  assert.equal(flashing("duplicateRows"), true);
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify(__cleared)")), [1]);
  // The grey segment does nothing; nothing ever takes the focus.
  checkupClick(messy, { kind: "clean" }, true);
  assert.equal(messy.evaluate("__timers.length"), 3);
  assert.equal(messy.evaluate("__focused"), 0);
});

// ---- Exclude a total from its card and from the row viewer (I) ----

const cardAction = (scope, kind) => JSON.parse(scope.evaluate(`JSON.stringify(buildCheckupCards().filter((card) => card.kind === ${JSON.stringify(kind)}).map((card) => [card.action.type, card.action.label]))`))[0];

test("v3.4.1 total card (v4.1.0 ⑤: its action is 一起改…, as the duplicate card's; v4.3.0: 不用改 in place of leaving the rows out), each kind its own rows", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.deepEqual(cardAction(orders, "suspectedTotal"), ["batch", "一起改…"]);
  assert.deepEqual(cardAction(orders, "duplicateRows"), ["batch", "一起改…"]);
  // The card's button says it too (the action foot of the card).
  assert.match(checkupHtml(orders, "checkupCards"), /<button class="checkup-action" type="button" data-checkup-action="batch" data-checkup-kind="suspectedTotal"[^>]*>一起改…<\/button>/);
  // The total: kept in the table, not counted; then the duplicate rows, each kind its own records.
  checkupClick(orders, { checkupAction: "keep", checkupKind: "suspectedTotal" });
  const keptOf = () => JSON.parse(orders.evaluate("JSON.stringify([state.keptTotals.map(checkupLineOf), [...(getKeptRecords('duplicateRows') || new Map()).keys()].map(checkupLineOf)])"));
  assert.deepEqual(keptOf(), [[44], []]);
  assert.equal(orders.evaluate("getIncludedRows().length"), 41);
  checkupClick(orders, { checkupAction: "keep", checkupKind: "duplicateRows" });
  assert.deepEqual(keptOf(), [[44], [20, 21]]);
  assert.equal(orders.evaluate("getIncludedRows().length"), 41, "the repeated rows still count");
  // 重新提醒 from 已处理, then once more.
  handledClick(orders, "duplicateRows");
  assert.deepEqual(keptOf(), [[44], []]);
  handledClick(orders, "suspectedTotal");
  assert.deepEqual(keptOf(), [[], []]);
  assert.equal(orders.evaluate("getIncludedRows().length"), 42);
  // The card has no 按空值处理; a "treat" does nothing.
  const treat = await clickSampleButton(sampleOrdersFetchedText());
  treat.evaluate(`handleCheckupClick({ target: { closest: (selector) => (selector === ".checkup-segment" ? null : { isConnected: false, dataset: { checkupAction: "treat", checkupKind: "placeholder" } }) } })`);
  assert.deepEqual([toastOf(treat), treat.evaluate("state.editSteps.length")], [NO_TOAST, 0]);
  // English, several totals.
  const totals = await importStage3Fixture("分区小计表.csv", "en");
  assert.deepEqual(cardAction(totals, "suspectedTotal"), ["batch", "Fix all…"]);
  totals.evaluate("setInterfaceLanguage(\"zh\"); rerenderForLanguage()");
  assert.deepEqual(cardAction(totals, "suspectedTotal"), ["batch", "一起改…"]);
  const english = await clickSampleButton(sampleOrdersFetchedText(), "en");
  assert.deepEqual(cardAction(english, "suspectedTotal"), ["batch", "Fix all…"]);
});

// ---- Words and small fixes ----
const v411CardButtons = (scope, kind) => [...cardHtml(scope, kind).matchAll(/<button class="(checkup-open-data(?: checkup-keep)?|checkup-action)" type="button" data-checkup-action="([^"]+)" data-checkup-kind="([^"]+)"(?: aria-label="([^"]*)")?>([^<]*)<\/button>/g)].map((match) => match.slice(1, 6));

test("v4.1.0 ①: a card's left button is 逐个改 (去改这一格 / 去看这一行 for one place), 读取有疑问 says 去看这一行 / 去看; then the card's action, then 不用改 (v4.3.0)", async () => {
  const seen = new Set();
  for (const file of JUMP_FILES) {
    for (const language of ["zh", "en"]) {
      const scope = await importRepoFile(file, { language });
      const cards = JSON.parse(scope.evaluate("JSON.stringify(buildCheckupCards().map((card) => [card.kind, card.action.type, card.action.label, state.checkupSummary.kinds.find((item) => item.kind === card.kind).cells.length]))"));
      for (const [kind, type, label, cells] of cards) {
        const rowKind = kind === "suspectedTotal" || kind === "duplicateRows";
        const words = kind === "parseWarnings"
          ? (cells === 1 ? ["去看这一行", "View row"] : ["去看", "View rows"])
          : cells === 1 ? (rowKind ? ["去看这一行", "View row"] : ["去改这一格", "Fix cell"]) : ["逐个改", "Fix each"];
        const left = words[language === "zh" ? 0 : 1];
        seen.add(words[0]);
        const name = scope.evaluate(`Lpick(CHECKUP_KIND_NAMES.${kind})`);
        const aria = language === "zh" ? `${left}：${name}` : `${left}: ${name}`;
        const buttons = v411CardButtons(scope, kind);
        // The last button is 不用改, on every card.
        assert.deepEqual(buttons.pop(), ["checkup-open-data checkup-keep", "keep", kind, language === "zh" ? `不用改：${name}` : `Keep as is: ${name}`, language === "zh" ? "不用改" : "Keep as is"], `${file} ${language} ${kind}`);
        if (type === "view") {
          // The card's own action was 查看: it is the left button now, the only one.
          assert.deepEqual(buttons, [["checkup-action", "view", kind, aria, left]], `${file} ${language} ${kind}`);
        } else {
          assert.deepEqual(buttons[0], ["checkup-open-data", "open", kind, aria, left], `${file} ${language} ${kind}`);
          // The right button's words.
          assert.deepEqual(buttons[1].slice(0, 3).concat(buttons[1][4]), ["checkup-action", type, kind, label], `${file} ${language} ${kind}`);
          assert.ok(!["逐个改", "Fix each"].includes(label));
        }
      }
    }
  }
  // The files have all four words (a card of one cell, of one row, of many; 读取有疑问 of one row).
  assert.deepEqual([...seen].sort(), ["去改这一格", "去看这一行", "逐个改", "去看"].sort().filter((word) => seen.has(word)));
  ["去改这一格", "去看这一行", "逐个改"].forEach((word) => assert.ok(seen.has(word), word));
  // 读取有疑问 with more than one row.
  const many = await importCsvFile("名,额,备注\r\nA,1,x\r\nB\r\nC\r\nD,4,x\r\nE,5,y\r\n", "two.csv");
  assert.equal(v411CardButtons(many, "parseWarnings")[0][4], "去看");
});

test("v4.1.0 ①: every other finding ends in a blue 去处理, 去核对 for the ones worth checking, 展开 for the ones that open and 去看 for the ones that go with a card (v4.4.0)", async () => {
  const seen = new Set();
  for (const file of ["tests/fixtures/checkup/messy.csv", "tests/fixtures/checkup/messy-en.csv", "tests/fixtures/examples/orders-2025.csv", "tests/fixtures/field-inference-edge-cases.csv", "tests/fixtures/stage3/分区小计表.csv"]) {
    for (const language of ["zh", "en"]) {
      const scope = await importRepoFile(file, { language });
      const kinds = JSON.parse(scope.evaluate("JSON.stringify((state.checkupOthers || []).map((item) => item.kind))"));
      const html = checkupHtml(scope, "checkupOthersList");
      const items = [...html.matchAll(/<button type="button" class="checkup-finding(?: is-fold)?" data-(?:checkup-finding|finding-toggle)="(\d+)"[^>]*>(.*?)<\/button>/g)];
      // 像是空值的写法 is a line with two buttons (batch.test.cjs).
      assert.equal(items.length, kinds.filter((kind) => kind !== "maybe").length, file);
      assert.equal((html.match(/<div class="checkup-finding is-pair"/g) || []).length, kinds.filter((kind) => kind === "maybe").length, file);
      items.forEach(([, position, inner]) => {
        const finding = JSON.parse(scope.evaluate(`JSON.stringify(state.checkupOthers[${position}])`));
        const go = finding.duplicateRows || finding.totalLines || finding.totalRows ? ["去看", "View"]
          : ["idDuplicate", "outliers"].includes(finding.kind) || finding.fields?.length > 1 && finding.kind === "blanks" ? ["展开", "Expand"]
            : ["blanks", "emptyColumns"].includes(finding.kind) ? ["去处理", "Fix"] : ["去核对", "Check"];
        assert.equal(inner.match(/<\/span><span class="checkup-finding-go">([^<]*)<\/span>$/)[1], go[language === "zh" ? 0 : 1], `${file} ${finding.kind}`);
        assert.doesNotMatch(inner, /checkup-finding-tag/);
        seen.add(go[0]);
      });
    }
  }
  assert.deepEqual([...seen].sort(), ["去处理", "去核对", "去看", "展开"].sort());
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(cssRule(css, ".checkup-finding-go"), /color: var\(--primary\);/);
  // The chevron is after the blue word.
  assert.match(css, /\n\.checkup-finding-go::after \{/);
  assert.doesNotMatch(css, /checkup-finding-tag/);
});

// ---- 其他发现 opens in place (v4.4.0) ----
const findingAt = (scope, kind, field) => scope.evaluate(`state.checkupOthers.findIndex((item) => item.kind === ${JSON.stringify(kind)}${field === undefined ? "" : ` && item.field === ${JSON.stringify(field)}`})`);
const clickIn = (scope, dataset) => scope.evaluate(`handleCheckupFindingClick({ target: { closest: () => ({ dataset: ${JSON.stringify(dataset)} }) } })`);
const toggle = (scope, kind, field) => { const position = findingAt(scope, kind, field); clickIn(scope, { findingToggle: String(position) }); return position; };
const readText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#0*39;/g, "'").replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// What is under an open finding: { lines: [text], foot: text }; null while it is closed.
const openBody = (scope, position) => {
  const html = checkupHtml(scope, "checkupOthersList");
  const at = html.indexOf(`<div class="finding-body" id="findingBody${position}">`);
  if (at < 0) return null;
  const body = html.slice(at, html.indexOf("</ul>", at) + 5);
  const rest = html.slice(at + body.length);
  return { html: body, lines: [...body.matchAll(/<li [^>]*>(.*?)<\/li>/g)].map((match) => readText(match[1])), foot: rest.startsWith('<p class="finding-foot">') ? readText(rest.slice(0, rest.indexOf("</p>"))) : "" };
};
const openKinds = (scope) => [...checkupHtml(scope, "checkupOthersList").matchAll(/data-finding-toggle="(\d+)" aria-expanded="true"/g)].map((match) => scope.evaluate(`state.checkupOthers[${match[1]}].kind`));

test("v4.4.0 ① findings: closed at first; blanks, high values and repeated IDs open in place, their figures those of the data, in Chinese and in English", async () => {
  const messy = await importCheckupFixture("messy.csv");
  assert.deepEqual(openKinds(messy), []);
  assert.doesNotMatch(checkupHtml(messy, "checkupOthersList"), /finding-body|aria-controls/);
  const blanks = toggle(messy, "blanks");
  const body = openBody(messy, blanks);
  assert.deepEqual(body.lines, ["品类 6 格，2.0% 去处理", "数量 6 格，2.0% 去处理", "日期 5 格，1.7% 去处理", "订单号 4 格，1.3% 去处理", "门店 1 格，0.3% 去处理", "金额 1 格，0.3% 去处理"]);
  assert.equal(body.foot, "");
  // The counts add up to the title's, counted again from the rows; the bar is the share of blank cells.
  assert.deepEqual(JSON.parse(messy.evaluate(`JSON.stringify(["品类", "数量", "日期", "订单号", "门店", "金额"].map((field) => state.rows.filter((row) => !String(row[field] ?? "").trim()).length))`)), [6, 6, 5, 4, 1, 1]);
  assert.deepEqual([...body.html.matchAll(/<span style="width: ([\d.]+)%">/g)].map((match) => match[1]), [6, 6, 5, 4, 1, 1].map((count) => (count / 298 * 100).toFixed(2)));
  // The picture is hidden from a screen reader; the button names its column.
  assert.match(body.html, /<span class="finding-bar" aria-hidden="true">/);
  assert.match(body.html, /data-finding-go="2" data-column="3" aria-label="去处理：「品类」">去处理<\/button>/);
  assert.match(checkupHtml(messy, "checkupOthersList"), /data-finding-toggle="2" aria-expanded="true" aria-controls="findingBody2">.*?<span class="checkup-finding-go">收起<\/span>/);
  // Two at once.
  const outliers = toggle(messy, "outliers");
  assert.deepEqual(openKinds(messy), ["blanks", "outliers"]);
  assert.deepEqual(openBody(messy, outliers).lines, ["金额 最小 11.03 一般不超过 1,330.61 最大 123,456.78 5 格 去核对"]);
  const spots = [...openBody(messy, outliers).html.matchAll(/<i style="left: ([\d.]+)%">/g)].map((match) => Number(match[1]));
  const high = JSON.parse(messy.evaluate("JSON.stringify(state.rows.map((row) => Number(String(row['金额']).replace(/[,¥￥]/g, ''))).filter((value) => value > 1330.62))"));
  assert.equal(high.length, 5);
  assert.deepEqual([...spots].sort((a, b) => a - b), high.map((value) => Number(((value - 11.03) / (123456.78 - 11.03) * 100).toFixed(1))).sort((a, b) => a - b));
  // A second click closes it; the other stays.
  toggle(messy, "blanks");
  assert.deepEqual(openKinds(messy), ["outliers"]);
  switchLanguage(messy, "en");
  assert.deepEqual(openBody(messy, outliers).lines, ["金额 Min 11.03 Usually up to 1,330.61 Max 123,456.78 5 cells Check"]);
  toggle(messy, "blanks");
  assert.equal(openBody(messy, blanks).lines[0], "品类 6 cells, 2.0% Fix");
  assert.match(checkupHtml(messy, "checkupOthersList"), /aria-label="Fix: “品类”"/);
  // Repeated IDs: the value, its rows as buttons, whether the rows are the same.
  const roster = await importStage3Fixture("花名册.xlsx");
  const id = toggle(roster, "idDuplicate", "工号");
  assert.deepEqual(openBody(roster, id).lines, ["E1012 第 13 、 14 、 25 行 其中 2 行整行一样"]);
  assert.equal(openBody(roster, id).foot, "逐个去看");
  switchLanguage(roster, "en");
  assert.deepEqual([openBody(roster, id).lines, openBody(roster, id).foot], [["E1012 Rows 13 , 14 , 25 2 of the rows match"], "View one by one"]);
});

test("v4.4.0 ① findings: an open one stays open over a check, a type change, 不用改 and a language; another file or sheet closes it; one that goes and comes back does no harm", async () => {
  const scope = await importCheckupFixture("messy.csv");
  toggle(scope, "blanks");
  toggle(scope, "outliers");
  const both = ["blanks", "outliers"];
  scope.evaluate('applyTableStep({ kind: "cells", source: "typed", rule: null, cells: [{ index: 0, field: "品类", before: state.rows[0]["品类"], after: "新的" }] })');
  assert.deepEqual(openKinds(scope), both, "a change of the data");
  scope.evaluate('changeFieldType("品类", "id")');
  assert.deepEqual(openKinds(scope), both, "a type change");
  scope.evaluate('keepPlaces("duplicateRows")');
  assert.deepEqual(openKinds(scope), both, "不用改");
  switchLanguage(scope, "en");
  switchLanguage(scope, "zh");
  assert.deepEqual(openKinds(scope), both, "a language");
  // 金额 read as text has no high values; as a number again the finding is there, open as it was.
  scope.evaluate('changeFieldType("金额", "category")');
  assert.deepEqual([findingAt(scope, "outliers"), openKinds(scope)], [-1, ["blanks"]]);
  scope.evaluate('changeFieldType("金额", "numeric")');
  assert.deepEqual(openKinds(scope), both, "back again");
  // A click on a finding that is no longer there does nothing.
  clickIn(scope, { findingToggle: "99" });
  clickIn(scope, { findingGo: "99", column: "1" });
  assert.deepEqual([openKinds(scope), scope.context.document.body.dataset.module], [both, "overviewSection"]);
  // The same file again starts closed.
  scope.evaluate("commitTabularData(state.fields, state.baseRows, 'messy.csv', beginImport(), [], '', null, null, null, null, null)");
  assert.equal(findingAt(scope, "blanks") >= 0, true);
  assert.deepEqual([openKinds(scope), scope.evaluate("state.openFindings.size")], [[], 0]);
  // Another sheet of the same workbook.
  const book = await importRepoFile("tests/fixtures/stage3/花名册.xlsx", { language: "zh" });
  toggle(book, "outliers");
  assert.deepEqual(openKinds(book), ["outliers"]);
  book.evaluate("resetAnalysisState()");
  assert.equal(book.evaluate("state.openFindings.size"), 0);
});

test("v4.4.0 ① findings: names with quotes, brackets and of any length are written safely; the button's column is a place, not a name", async () => {
  const names = ['a"b', "<b>x</b>", "it's & co", "长".repeat(120)];
  const rows = Array.from({ length: 30 }, (_, index) => names.map((_, column) => (index < column ? "" : index === 29 ? 9000 : 100 + index)));
  const scope = await importCsvFile(csvOfRows(names, rows), "names.csv");
  const blanks = toggle(scope, "blanks");
  const outliers = toggle(scope, "outliers");
  const html = checkupHtml(scope, "checkupOthersList");
  assert.doesNotMatch(html, /<b>x<\/b>|title="a"b"/);
  assert.match(html, /title="a&quot;b">a&quot;b<\/b>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.ok(openBody(scope, blanks).lines[0].startsWith("长".repeat(120)));
  // Every button goes to its own column: the most blanks are in the last one.
  for (const [position, kind] of [[blanks, "missing"], [outliers, "outlier"]]) {
    const columns = [...openBody(scope, position).html.matchAll(/data-column="(\d)"/g)].map((match) => match[1]);
    assert.deepEqual(columns, kind === "missing" ? ["3", "2", "1"] : ["0", "1", "2", "3"], kind);
    clickIn(scope, { findingGo: String(position), column: "1" });
    assert.deepEqual(jumpState(scope).category, { kind, field: "<b>x</b>" });
    assert.ok(jumpState(scope).items.every((item) => item.field === "<b>x</b>"));
    assert.equal(jumpState(scope).items.length, 1);
    // The bar's first choice is still the whole finding.
    scope.evaluate('selectDataJumpCategory("")');
    assert.equal(jumpState(scope).items.length, kind === "missing" ? 6 : 4);
    scope.evaluate('showModule("overviewSection")');
  }
});

test("v4.4.0 ① findings: 65 columns of high values are one number in the title; opened, 8 lines and the names of the next three", async () => {
  const names = Array.from({ length: 65 }, (_, index) => `q${index + 1}`);
  const rows = Array.from({ length: 24 }, (_, index) => names.map((_, column) => (index === 23 || (column === 40 && index === 22) ? 5000 : index + column)));
  const scope = await importCsvFile(csvOfRows(names, rows), "wide.csv");
  assert.deepEqual(findingsOf(scope).filter((line) => line.startsWith("outliers")), ["outliers: 偏大的值 66 个 · 在 65 列里，不一定是错误"]);
  const position = toggle(scope, "outliers");
  const some = openBody(scope, position);
  // The column with two first, then in the columns' order.
  assert.deepEqual(some.lines.map((line) => line.split(" ")[0]), ["q41", "q1", "q2", "q3", "q4", "q5", "q6", "q7"]);
  assert.equal(some.foot, "再看另外 57 列：q8、q9、q10…");
  switchLanguage(scope, "en");
  assert.equal(openBody(scope, position).foot, "57 more columns: q8, q9, q10…");
  assert.ok(findingsOf(scope).includes("outliers: 66 unusually high values · in 65 columns, not necessarily wrong"));
  clickIn(scope, { findingMore: String(position) });
  assert.deepEqual([openBody(scope, position).lines.length, openBody(scope, position).foot], [65, ""]);
  // Closed and opened again: 8 lines.
  toggle(scope, "outliers");
  toggle(scope, "outliers");
  assert.equal(openBody(scope, position).lines.length, 8);
  // One column more than the 8: named without an ellipsis.
  const nine = await importCsvFile(csvOfRows(names.slice(0, 9), rows.map((row) => row.slice(0, 9))), "nine.csv");
  assert.equal(openBody(nine, toggle(nine, "outliers")).foot, "再看另外 1 列：q9");
  switchLanguage(nine, "en");
  assert.equal(openBody(nine, findingAt(nine, "outliers")).foot, "1 more column: q9");
});

test("v4.4.0 ① findings: the range of a column has a place for every value: equal bounds, low values, both sides, percent, a unit, huge numbers", async () => {
  const lines = async (name, cells) => {
    const scope = await importCsvFile(csvOfRows([name, "组"], cells.map((cell, index) => [cell, `g${index % 3}`])), "range.csv");
    const position = toggle(scope, "outliers");
    const { html, lines: [line] } = openBody(scope, position);
    assert.doesNotMatch(html, /NaN|Infinity|undefined|null/, name);
    const [, left, width] = html.match(/left: min\(([\d.]+)%, 100% - 6px\); width: ([\d.]+)%/);
    return { scope, position, line, usual: [Number(left), Number(width)], spots: [...html.matchAll(/<i style="left: ([\d.]+)%">/g)].map((match) => Number(match[1])) };
  };
  const base = Array.from({ length: 20 }, (_, index) => 100 + index);
  // As titanic's parch: the middle half is one value, so both bounds are it.
  const equal = await lines("亲属", [...Array(18).fill(0), 1, 1, 2, 6]);
  assert.deepEqual([equal.line, equal.usual, equal.spots], ["亲属 最小 0 一般不超过 0 最大 6 4 格 去核对", [0, 0], [16.7, 33.3, 100]]);
  const low = await lines("分数", [...base, -300]);
  assert.match(low.line, /^分数 最小 -300 一般不低于 [\d.]+ 最大 119 1 格 去核对$/);
  assert.equal(low.spots[0], 0);
  assert.ok(low.usual[0] > 50 && low.usual[0] + low.usual[1] <= 100.1, String(low.usual));
  const both = await lines("温度", [...base, -300, 900]);
  assert.match(both.line, /^温度 最小 -300 一般 [\d.]+ 到 [\d.]+ 最大 900 2 格 去核对$/);
  assert.deepEqual(both.spots, [0, 100]);
  switchLanguage(both.scope, "en");
  assert.match(openBody(both.scope, both.position).lines[0], /^温度 Min -300 Usually [\d.]+ to [\d.]+ Max 900 2 cells Check$/);
  switchLanguage(low.scope, "en");
  assert.match(openBody(low.scope, low.position).lines[0], /Usually [\d.]+ or more/);
  // As the column reads its numbers.
  assert.match((await lines("占比", [...base.map((value) => `${value / 10}%`), "95%"])).line, /^占比 最小 10% 一般不超过 [\d.]+% 最大 95% 1 格 去核对$/);
  assert.match((await lines("重量", [...base.map((value) => `${value}kg`), "900kg"])).line, /^重量 最小 100 kg 一般不超过 [\d.]+ kg 最大 900 kg 1 格 去核对$/);
  assert.match((await lines("重量(kg)", [...base.map((value) => `${value}kg`), "900kg"])).line, /^重量\(kg\) 最小 100 一般不超过 [\d.]+ 最大 900 1 格 去核对$/);
  // The span of the two ends is beyond the greatest number.
  const huge = JSON.parse(both.scope.evaluate("JSON.stringify([placeInRange(0, -1.7e308, 1.7e308), placeInRange(1.7e308, -1.7e308, 1.7e308), placeInRange(3, 3, 3)])"));
  assert.deepEqual(huge, [50, 100, 0]);
  // 5,000 places: as many dots as there are places 0.1% apart, and never more than 200.
  const many = await lines("量", [...Array.from({ length: 1500 }, (_, index) => index % 10), ...Array.from({ length: 400 }, (_, index) => 1000 + index * 40)]);
  assert.equal(many.spots.length, 200);
  assert.equal(new Set(many.spots).size, 200);
});

test("v4.4.0 ① findings: repeated IDs have 8 values, then the kept 10, then how many are not listed; 6 rows a value; a row's button goes there; values kept with their rows are not listed", async () => {
  const pairs = Array.from({ length: 14 }, (_, index) => [[`A${index}`, `x${index}`], [`A${index}`, `y${index}`]]).flat();
  const single = Array.from({ length: 30 }, (_, index) => [`B${index}`, `z${index}`]);
  const scope = await importCsvFile(csvOfRows(["编号", "名"], [...pairs, ...Array.from({ length: 6 }, (_, index) => ["A0", `w${index}`]), ...single]), "ids.csv");
  const position = toggle(scope, "idDuplicate");
  const some = openBody(scope, position);
  assert.equal(some.lines.length, 8);
  assert.deepEqual(some.lines[0], "A0 第 2 、 3 、 30 、 31 、 32 、 33 行等 别的列不一样");
  assert.equal(some.foot, "再看另外 6 个 逐个去看");
  clickIn(scope, { findingMore: String(position) });
  assert.deepEqual([openBody(scope, position).lines.length, openBody(scope, position).foot], [10, "还有 4 个 逐个去看"]);
  switchLanguage(scope, "en");
  assert.equal(openBody(scope, position).foot, "4 more not listed View one by one");
  toggle(scope, "idDuplicate"); toggle(scope, "idDuplicate");
  assert.equal(openBody(scope, position).foot, "6 more values View one by one");
  switchLanguage(scope, "zh");
  // The button of row 31 goes there; 逐个去看 is the finding from its first place.
  const row = openBody(scope, position).html.match(/data-row="(\d+)" aria-label="在数据表里看第 31 行"/)[1];
  clickIn(scope, { findingGo: String(position), row });
  assert.deepEqual([jumpState(scope).items[jumpState(scope).position], jumpBar(scope).kind], [{ index: 29, field: "编号" }, "编号重复"]);
  scope.evaluate('showModule("overviewSection")');
  assert.match(checkupHtml(scope, "checkupOthersList"), new RegExp(`class="finding-go finding-each" data-checkup-finding="${position}"`));
  clickIn(scope, { checkupFinding: String(position) });
  assert.deepEqual([jumpState(scope).position, jumpState(scope).items.length], [0, 34]);
  // Whole rows: one group, two groups of the same value, none.
  const rows = [["P1", "a"], ["P1", "a"], ["P2", "a"], ["P2", "a"], ["P2", "b"], ["P2", "b"], ["P3", "a"], ["P3", "b"], ...single];
  const same = await importCsvFile(csvOfRows(["编号", "名"], rows), "same.csv");
  const at = toggle(same, "idDuplicate");
  const said = () => openBody(same, at).lines.map((line) => [line.split(" ")[0], line.split(" ").at(-1)]);
  assert.deepEqual(new Map(said()), new Map([["P2", "行整行一样"], ["P1", "整行都一样"], ["P3", "别的列不一样"]]));
  assert.match(openBody(same, at).lines[0], /^P2 第 4 、 5 、 6 、 7 行 其中 4 行整行一样$/);
  // The rows of P1 kept as they are: the finding has a value less, and so has its list.
  const before = same.evaluate(`state.checkupOthers[${at}].values`);
  same.evaluate(`keepPlaces("duplicateRows")`);
  const left = findingAt(same, "idDuplicate");
  if (left >= 0) assert.equal(openBody(same, left).lines.length, same.evaluate(`state.checkupOthers[${left}].values`));
  assert.ok(left < 0 || same.evaluate(`state.checkupOthers[${left}].values`) < before);
});

test("v4.4.0 ① findings: 处理好就没有了 is true: the three kinds that go with a card are gone when its rows are kept and when they are deleted; none of them opens", async () => {
  for (const act of ["keepCheckupCard('suspectedTotal'); keepCheckupCard('duplicateRows')", "applyTableStep({ kind: 'deleteRows', rows: state.suspectedTotals.map((item) => item.index) }); __deleteRepeats()"]) {
    const scope = await clickSampleButton(sampleOrdersFetchedText());
    assert.equal(findingsOf(scope).filter((line) => line.endsWith("，处理好就没有了")).length, 3);
    assert.doesNotMatch(checkupHtml(scope, "checkupOthersList"), /data-finding-toggle|finding-fold/);
    scope.evaluate(act);
    assert.deepEqual(findingsOf(scope), [], act);
  }
  // Not all on the total: it opens, and says nothing of the kind.
  const partly = await importCsvFile(csvOfRows(["名", "数", "量"], [["甲", 10, ""], ["乙", "", 5], ["丙", 20, 6], ["丁", 30, 7]]), "partly.csv");
  assert.equal(findingsOf(partly).some((line) => line.includes("处理好")), false);
  assert.equal(openBody(partly, toggle(partly, "blanks")).lines.length, 2);
  // Blanks of one column have nothing to compare: straight to the table.
  const roster = await importStage3Fixture("花名册.xlsx");
  assert.match(checkupHtml(roster, "checkupOthersList"), new RegExp(`<button type="button" class="checkup-finding" data-checkup-finding="${findingAt(roster, "blanks")}">.*?空值 2 个.*?<span class="checkup-finding-go">去处理</span></button>`));
});

test("v4.4.0 ① findings: 回到数据体检 flashes the finding, open or not, from the whole finding and from one column", async () => {
  const scope = await importCheckupFixture("messy.csv");
  // The first element the selector finds in the page as written.
  scope.evaluate(`globalThis.__back = []; flashCheckupCard = (line) => __back.push(line.tag);
    dom.checkupOthersList.querySelector = (selector) => { const at = dom.checkupOthersList.innerHTML.indexOf(selector.slice(1, -1)); if (at < 0) return null;
      const html = dom.checkupOthersList.innerHTML; const start = html.lastIndexOf("<", at); return { tag: html.slice(start, html.indexOf(">", start) + 1), scrollIntoView() {}, focus() {} }; }`);
  const back = () => { scope.evaluate("__back.length = 0; backFromDataJump()"); return JSON.parse(scope.evaluate("JSON.stringify(__back)")); };
  const position = findingAt(scope, "blanks");
  const whole = [`<div class="finding-fold" data-checkup-finding="${position}">`];
  clickIn(scope, { checkupFinding: String(position) });
  assert.deepEqual(back(), whole);
  toggle(scope, "blanks");
  clickIn(scope, { findingGo: String(position), column: "3" });
  assert.deepEqual(back(), whole);
  assert.deepEqual(openKinds(scope), ["blanks"], "still open");
  // Repeated IDs: the whole finding, not its 逐个去看.
  const roster = findingAt(scope, "idDuplicate");
  clickIn(scope, { checkupFinding: String(roster) });
  assert.deepEqual(back(), [`<button type="button" class="checkup-finding" data-checkup-finding="${roster}">`]);
});

test("v4.4.0 ① findings: closed, nothing is worked out for the pictures; a language or the page drawn again reads only what is open", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh", count: ["readOutlierRange", "listFindingItems"] });
  assert.deepEqual(scope.calls(), { readOutlierRange: 0, listFindingItems: 0 });
  toggle(scope, "blanks");
  assert.deepEqual(scope.calls(), { readOutlierRange: 0, listFindingItems: 1 });
  toggle(scope, "outliers");
  assert.deepEqual(scope.calls(), { readOutlierRange: 1, listFindingItems: 2 });
});

test("v4.4.0 ① cards: several possible totals: one of them for example, in Chinese and in English", async () => {
  const scope = await importStage3Fixture("分区小计表.csv");
  const said = () => cardHtml(scope, "suspectedTotal").match(/<p class="checkup-detail">([^<]*)<\/p>/)[1];
  // One of the five only equals the row above it.
  assert.match(said(), /^像第 \d+ 行：.+等于.+之和（\d+ 行）。统计会重复算这些行；其中 1 行只等于上面一行，先核对一下$/);
  switchLanguage(scope, "en");
  assert.match(said(), /^Row \d+, for example: .+ equals? the sum of rows .+\. Statistics count these rows twice; 1 of them equals only the row above, so check it first$/);
});

test("v4.4.0 fix cards: a possible total that only equals the row above is to be checked first; one kept is not counted", async () => {
  const scope = await importCsvFile("名称,数量,金额\n甲,10,5\n乙,20,7\n小计,30,12\n丙,40,3\n小计,40,3\n丁,6,9\n小计,6,9\n", "one-row.csv");
  const said = () => cardHtml(scope, "suspectedTotal").match(/<p class="checkup-detail">([^<]*)<\/p>/)[1];
  const both = () => { const zh = said(); switchLanguage(scope, "en"); const en = said(); switchLanguage(scope, "zh"); return [zh, en]; };
  assert.deepEqual(both(), [
    "像第 4 行：数量、金额等于第 2–3 行之和（2 行）。统计会重复算这些行；其中 2 行只等于上面一行，先核对一下",
    "Row 4, for example: 数量, 金额 equal the sum of rows 2–3 (2 rows). Statistics count these rows twice; 2 of them equal only the row above, so check them first"
  ]);
  scope.evaluate('keepPlaces("suspectedTotal", [{ index: 6, field: null }])');
  assert.deepEqual(both(), [
    "像第 4 行：数量、金额等于第 2–3 行之和（2 行）。统计会重复算这些行；其中 1 行只等于上面一行，先核对一下",
    "Row 4, for example: 数量, 金额 equal the sum of rows 2–3 (2 rows). Statistics count these rows twice; 1 of them equals only the row above, so check it first"
  ]);
  // Only such a row left: that it counts twice is not said.
  scope.evaluate('keepPlaces("suspectedTotal", [{ index: 2, field: null }])');
  assert.deepEqual(both(), [
    "数量、金额等于第 5 行（只有 1 行），也可能不是合计行，先核对一下",
    "数量, 金额 equal row 5 (1 row only); it may not be a total row, so check it first"
  ]);
  // Only a real one left: as before.
  scope.evaluate('remindPlaces("suspectedTotal"); keepPlaces("suspectedTotal", [{ index: 4, field: null }, { index: 6, field: null }])');
  assert.deepEqual(both(), [
    "数量、金额等于第 2–3 行之和（2 行），统计会重复算它",
    "数量, 金额 equal the sum of rows 2–3 (2 rows), so statistics count it twice"
  ]);
  // One column adds up over several rows, the other over one: not such a row.
  const mixed = await importCsvFile("名称,数量,金额\n甲,10,5\n乙,20,7\n小计,30,12\n丙,40,3\n合计,40,15\n", "mixed.csv");
  assert.doesNotMatch(cardHtml(mixed, "suspectedTotal"), /只等于上面一行|也可能不是/);
});
