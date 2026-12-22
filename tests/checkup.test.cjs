// 体检结果页：计数、卡片、其他发现、已处理。
const {
  test, assert, path, createScriptContext, fs, crypto, indexHtmlSource, put, listExampleCsvFiles, readExampleCsv,
  assertInOrder, importStage3Fixture, importWorkbookFile, importCsvFile, STAGE3_IMPORT_FILES, repoFile,
  buildErrorWorkbook, setFieldType, clickSampleButton, sampleOrdersFetchedText, sidebarItems, cssRule,
  sampleWithExclusions, rebuildKeepingTypes, textOf, htmlText, isHidden, importCsvInLanguage, csvOfRows,
  NORMAL_TOTAL_TABLES, CHECKUP_FIXTURES, importCheckupFixture, checkupOf, sampleOrdersEn, CHECKUP_KIND_ORDER,
  importEveryCheckupFile, checkupHtml, checkupClick, findingsOf, switchLanguage, withoutQuoted, viewerStrip,
  viewerStripClick, importRepoFile, jumpState, jumpBar, JUMP_FILES, cardHtml
} = require("./helpers.cjs");


// ---- v3.4.0 commit 7: the sidebar's dots (H) ----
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
  orders.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(sidebarDots(orders).订单编号, undefined);
  orders.evaluate('setRowExclusion("duplicateRows", false)');
  assert.deepEqual(sidebarDots(orders).订单编号, ["整行重复"]);
  // Treated as blank: the placeholder dots go.
  orders.evaluate("confirmAllCommonPlaceholders()");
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

// v3.0.0 commit 7a: module structure (section 二·6, 二·7, 二·9).

test("v3.0.0 overview: no data preview on the first screen; the table sits in the data module (v3.5.0)", () => {
  const html = indexHtmlSource();
  const overview = html.slice(html.indexOf('id="overviewSection"'), html.indexOf('id="qualitySection"'));
  assert.doesNotMatch(overview, /preview|数据预览|<details|<table/);
  assertInOrder(html, [
    '<section id="overviewSection" class="section-block">',
    '<section id="qualitySection" class="section-block">',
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
  assert.deepEqual(checkupCounts(messy), [["duplicateRows", 24, 2], ["conversion", 22, 4], ["placeholder", 9, 0], ["dateStyle", 9, 0], ["lookAlike", 15, 7], ["parseWarnings", 1, 1]]);
  assert.deepEqual([checkupOf(messy).N, checkupOf(messy).multi, checkupOf(messy).total], [73, 7, 298]);
  const messyEn = await importCheckupFixture("messy-en.csv", "en");
  assert.deepEqual(checkupCounts(messyEn), [["duplicateRows", 24, 2], ["conversion", 24, 6], ["placeholder", 10, 0], ["dateStyle", 10, 0], ["lookAlike", 13, 5], ["parseWarnings", 1, 1]]);
  assert.deepEqual([checkupOf(messyEn).N, checkupOf(messyEn).multi, checkupOf(messyEn).total], [75, 7, 298]);
  // The import keeps it in state; a call gives the same figures.
  assert.equal(messy.evaluate("state.checkupSummary.rowCount"), 73);
});

test("v3.4.0 checkup: a cell counts once (a pending N/A that fails conversion is a placeholder only)", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  // The quality page counts the N/A of 金额 as a value it cannot read ...
  assert.equal(orders.evaluate('getFieldProfile("金额").conversionFailureCount'), 1);
  assert.deepEqual(JSON.parse(orders.evaluate('JSON.stringify(listProblemRows({ kind: "conversion", field: "金额" }).items.map((item) => item.line))')), [29]);
  // ... and the checkup counts that cell as a placeholder, not also as one it cannot read.
  const summary = JSON.parse(orders.evaluate('JSON.stringify(buildCheckupSummary().kinds.map((item) => [item.kind, item.cells.map((cell) => [getSourceRowNumber(state.rows[cell.index]), cell.field])]))'));
  assert.equal(summary.some(([kind]) => kind === "conversion"), false);
  assert.deepEqual(summary.find(([kind]) => kind === "placeholder")[1], [[29, "金额"], [16, "销售代表"]]);
  // A placeholder of the second tier is not counted, and neither is one already treated as blank.
  const second = await importCsvFile("编号,状态,数量\r\n1,无,5\r\n2,好,6\r\n3,好,7\r\n4,中,8\r\n5,N/A,9\r\n", "tier.csv");
  assert.deepEqual(JSON.parse(second.evaluate("JSON.stringify(state.placeholders.map((entry) => [entry.key, entry.tier === \"common\"]))")).sort(), [["N/A", true], ["无", false]]);
  assert.deepEqual(checkupOf(second).kinds, [["placeholder", 1, 0, [6]]]);
  second.evaluate("confirmAllCommonPlaceholders()");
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
  const totals = await sampleWithExclusions({ duplicates: false });
  assert.deepEqual([checkupOf(totals).N, checkupOf(totals).total], [11, 41]);
  assert.equal(checkupOf(totals).kinds.some(([kind]) => kind === "suspectedTotal"), false);
  // The repeated row left out, its group has one counted row: the kept row is no longer a duplicate.
  const repeats = await sampleWithExclusions({ totals: false });
  assert.deepEqual([checkupOf(repeats).N, checkupOf(repeats).total], [10, 41]);
  assert.equal(checkupOf(repeats).kinds.some(([kind]) => kind === "duplicateRows"), false);
  const both = await sampleWithExclusions();
  assert.deepEqual([checkupOf(both).N, checkupOf(both).total], [9, 40]);
  assert.equal(checkupOf(both).segments, "placeholder 2, dateStyle 5, lookAlike 2, clean 31");
  // Brought back, counted again.
  both.evaluate('setRowExclusion("suspectedTotal", false); setRowExclusion("duplicateRows", false)');
  assert.deepEqual([checkupOf(both).N, checkupOf(both).total], [12, 42]);
});

test("v3.4.0 checkup: the bar adds up, every row in one segment", async () => {
  const scopes = await importEveryCheckupFile();
  assert.equal(scopes.length, 22);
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
  // The messy tables: seven rows of two or more kinds get one segment of their own.
  const messy = scopes.find(([name]) => name === "messy.csv")[1];
  assert.equal(checkupOf(messy).segments, "duplicateRows 22, conversion 18, placeholder 9, dateStyle 9, lookAlike 8, multi 7, clean 225");
  const messyEn = scopes.find(([name]) => name === "messy-en.csv")[1];
  assert.equal(checkupOf(messyEn).segments, "duplicateRows 22, conversion 18, placeholder 10, dateStyle 10, lookAlike 8, multi 7, clean 223");
});

test("v3.4.0 checkup: card order and K, and every row is a row the quality page lists", async () => {
  const scopes = await importEveryCheckupFile();
  for (const [name, scope] of scopes) {
    const kinds = checkupCounts(scope).map(([kind]) => kind);
    assert.deepEqual(kinds, CHECKUP_KIND_ORDER.filter((kind) => kinds.includes(kind)), name);
    // The same rows, made the slow way from the problem rows (contract 19) with the checkup's rules.
    const expected = JSON.parse(scope.evaluate(`(() => {
      const pending = new Map();
      state.placeholders.forEach((entry) => {
        if (entry.confirmed || entry.fieldIgnored || entry.tier !== "common") return;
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
  assert.deepEqual(checkupCounts(messy).map(([kind, , other]) => [kind, other]), [["duplicateRows", 2], ["conversion", 4], ["placeholder", 0], ["dateStyle", 0], ["lookAlike", 7], ["parseWarnings", 1]]);
  // Formula errors: one row per row, a field each cell.
  const errors = scopes.find(([name]) => name === "公式错误.xlsx")[1];
  assert.deepEqual(checkupOf(errors).kinds, [["formulaError", 5, 0, [3, 4, 5, 6, 9]]]);
  assert.deepEqual(JSON.parse(errors.evaluate('JSON.stringify(buildCheckupSummary().kinds[0].fields)')), ["数量", "金额", "利润率", "备注"]);
  // Reading issues without an imported row are not counted (en-issues.csv: two with rows).
  const issues = scopes.find(([name]) => name === "en-issues.csv")[1];
  assert.deepEqual(checkupOf(issues).kinds, [["lookAlike", 3, 0, [4, 7, 10]], ["parseWarnings", 2, 0, [13, 16]]]);
});

// v3.4.0: the checkup reads what the import and the rebuilds keep; it builds no row key, classifies
// no date style and reads no total label. The guards basic:5523 and basic:8899 (v3.1.0) still hold.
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
  orders.evaluate('setRowExclusion("suspectedTotal", true)');
  assert.equal(calls(), 1);
  assert.equal(orders.evaluate("state.checkupSummary.rowCount"), 11);
  orders.evaluate('setRowExclusion("suspectedTotal", false)');
  assert.deepEqual([calls(), orders.evaluate("state.checkupSummary.rowCount")], [2, 12]);
  // Placeholder confirmations and the field configuration rebuild: N follows.
  orders.evaluate("confirmAllCommonPlaceholders()");
  assert.deepEqual([calls(), orders.evaluate("state.checkupSummary.rowCount")], [3, 10]);
  orders.evaluate('undoPlaceholderConfirmation("金额", "N/A")');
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
  // As a number, 日期 fails other rows than as a date: the cells the quality page lists now.
  setFieldType(messy, "日期", "numeric");
  const numericRows = JSON.parse(messy.evaluate('JSON.stringify(state.checkupSummary.kinds.find((item) => item.kind === "conversion").cells.filter((cell) => cell.field === "日期").map((cell) => cell.index))'));
  assert.deepEqual(numericRows, JSON.parse(messy.evaluate('JSON.stringify(listProblemRows({ kind: "conversion", field: "日期" }).items.map((item) => item.index).filter((index) => !(state.placeholders.some((entry) => entry.field === "日期" && entry.tier === "common" && !entry.confirmed && entry.key === placeholderKey(state.rows[index]["日期"])))))')));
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
  const orders = await importCsvFile(readExampleCsv("sample-orders.csv"), "sample-orders.csv");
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
  orders.evaluate('setRowExclusion("suspectedTotal", true)');
  assert.match(checkupHtml(orders, "checkupTotal"), />11<\/span>/);
  assert.equal(checkupSegments(orders).reduce((sum, [, , grow]) => sum + grow, 0), 41);
  // In English, one row in the singular.
  const en = await sampleOrdersEn();
  assert.equal(checkupHtml(en, "checkupTotal"), '<span class="checkup-total-number">14</span> <span class="checkup-total-label">rows need attention</span>');
  assert.deepEqual(checkupLegend(en), ["Need attention 14 rows", "No problems found 28 rows"]);
  assert.equal(checkupSegments(en)[0][1], "Possible total or subtotal rows 1 row");
  // Rows of several kinds: a dark segment and a legend item of their own.
  const messyEn = await importCheckupFixture("messy-en.csv", "en");
  assert.deepEqual(checkupSegments(messyEn).map(([kind, , grow]) => [kind, grow]), [["duplicateRows", 22], ["conversion", 18], ["placeholder", 10], ["dateStyle", 10], ["lookAlike", 8], ["multi", 7], ["clean", 223]]);
  assert.deepEqual(checkupLegend(messyEn), ["Need attention 75 rows", "■ Several kinds of problems 7 rows", "No problems found 223 rows"]);
  const messy = await importCheckupFixture("messy.csv");
  assert.deepEqual(checkupLegend(messy), ["需要处理 73 行", "■ 其中同时有几类问题 7 行", "没有发现问题 225 行"]);
  // Nothing to fix (v3.4.0 commit 4, board orig-04): a check and its line, no number, bar or legend.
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

test("v3.4.0 first screen: 体检结果 in the navigation and the title, the range line only when it narrows, no preview (v3.5.0: the data module)", async () => {
  const html = indexHtmlSource();
  assert.match(html, /<a class="active" href="#overviewSection" aria-current="page">体检结果<\/a>/);
  assert.match(html, /<h2 id="overviewSectionTitle" tabindex="-1">体检结果<\/h2>/);
  assert.doesNotMatch(html, /数据概览|数据规模与预览/);
  // The title is for screen readers only: the same rule as .visually-hidden.
  const css = repoFile("style.css");
  assert.match(css, /\n\.visually-hidden,\r?\n#overviewSectionTitle \{\r?\n  position: absolute;/);
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.doesNotMatch(html, /overviewCards|metric-grid/);
  // v3.5.0: no preview here; the data module after it has the table, with every row and column.
  const overview = html.slice(html.indexOf('<section id="overviewSection"'), html.indexOf('<section id="qualitySection"'));
  assert.doesNotMatch(overview, /preview|数据预览|<details|<table/);
  assert.match(html.slice(html.indexOf('<section id="dataSection"'), html.indexOf('<section id="statisticsSection"')), /<table id="dataTable" class="data-table" aria-label="数据表，按 Esc 再按 Tab 离开表格"><\/table>/);
  const tableSize = (scope) => [(checkupHtml(scope, "dataTable").match(/<tr/g) || []).length - 1, (checkupHtml(scope, "dataTable").match(/<th/g) || []).length - 1 - 1];
  assert.deepEqual(tableSize(orders), [42, 9]);
  // The range line: hidden with no rows left out.
  const scope = () => orders.elements.get("globalFilterStatus").classList.contains("hidden");
  assert.equal(scope(), true);
  orders.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(scope(), false);
  orders.evaluate('setRowExclusion("duplicateRows", false)');
  assert.equal(scope(), true);
  // English names.
  const english = JSON.parse(orders.evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual([english["nav.overview"], english["overview.title"], english["checkup.bar"]], ["Checkup", "Checkup", "Rows that need attention, by kind"]);
  const en = await sampleOrdersEn();
  assert.deepEqual(tableSize(en), [42, 9]);
  // Folded, the note is the boards' grey line with an (i) icon and a regular 看说明. Opened, the note
  // keeps the v3.0.0 rules.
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

// ---- v3.4.0 commit 4: the cards ----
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
    ["其中 2 行还有别的问题", "其中 4 行还有别的问题", "其中 7 行还有别的问题", "其中 1 行还有别的问题"]);
  assert.equal(textOf(messy, "checkupOverlap"), "同一行可能有几类问题，卡片上的行数相加会多于 73");
  const messyEn = await importCheckupFixture("messy-en.csv", "en");
  assert.deepEqual(cardTitles(messyEn).map(([kind, title, count]) => `${title} ${count}`), ["Duplicate rows 24 rows", "Numbers or dates not recognized 24 rows", "Values that may mean blank 10 rows", "Mixed date formats 10 rows", "Same value, written differently 13 rows", "Reading issues 1 row"]);
  assert.deepEqual([...checkupHtml(messyEn, "checkupCards").matchAll(/<p class="checkup-others">([^<]*)<\/p>/g)].map((match) => match[1]),
    ["2 of them also have other problems", "6 of them also have other problems", "5 of them also have other problems", "1 of them also has other problems"]);
  // Formula errors are a card of their own (8 kinds in all: the order is fixed).
  const errors = await importStage3Fixture("公式错误.xlsx");
  assert.deepEqual(cardTitles(errors), [["formulaError", "公式错误", "5 行"]]);
  // Nothing to fix: no cards.
  const clean = await importCsvFile("城市,数量\r\n北京,1\r\n上海,2\r\n广州,3\r\n", "clean.csv");
  assert.equal(clean.elements.get("checkupNeeds").classList.contains("hidden"), true);
  assert.equal(checkupHtml(clean, "checkupCards"), "");
});

test("v3.4.0 cards: every card's samples, sentence and action, in Chinese and in English", async () => {
  assert.deepEqual(checkupCards(await clickSampleButton(sampleOrdersFetchedText())), [
    ["suspectedTotal", 1, 0, "44 合计 | 800 | 123440", "它被当成了一条普通数据，总和与平均值会偏大", "batch", "一起改…"],
    ["duplicateRows", 2, 0, "20 SO-1018 | 21 SO-1018", "这两行内容完全相同", "batch", "一起改…"],
    ["placeholder", 2, 0, "16 — | 29 N/A", "「—」、N/A 常用来表示这一格是空的。第 29 行的 N/A 现在认不出是数字，确认后按空值算", "batch", "一起改…"],
    ["dateStyle", 5, 0, "2025/2/18 | 2025年4月16日", "第 12、19、25、36、39 行。其余 36 行写成 2025-01-03 这样", "batch", "一起改…"],
    ["lookAlike", 2, 0, "10 华南␣ | 32 华东␣", "「地区」后面多了空格，分组和 VLOOKUP 可能对不上", "batch", "一起改…"]
  ]);
  assert.deepEqual(checkupCards(await sampleOrdersEn()), [
    ["suspectedTotal", 1, 0, "44 Total | 800 | 123440", "It counts as an ordinary row, so sums and averages come out too high", "batch", "Fix all…"],
    ["duplicateRows", 2, 0, "20 SO-1018 | 21 SO-1018", "These two rows are exactly the same", "batch", "Fix all…"],
    ["placeholder", 2, 0, "16 — | 29 N/A", "“—”, N/A usually mean the cell is blank. N/A in row 29 cannot be read as a number yet; once confirmed it counts as blank", "batch", "Fix all…"],
    ["dateStyle", 5, 0, "02/18/2025 | Apr 16, 2025", "Rows 12, 19, 25, 36, 39. The other 36 rows look like 2025-01-03", "batch", "Fix all…"],
    ["lookAlike", 4, 0, "10 South␣ | 32 East␣", "“Region” mixes upper and lower case, like “east”; “Sales rep” has extra spaces at the start, so groups and VLOOKUP may not match", "batch", "Fix all…"]
  ]);
  assert.deepEqual(checkupCards(await importCheckupFixture("messy.csv")), [
    ["duplicateRows", 24, 2, "2 A20269 | 22 A20206", "12 组内容完全相同的行：第 2、22、42、46 行等", "batch", "一起改…"],
    ["conversion", 22, 4, "24 约300 | 26 约300", "「金额」有 14 格读不成数字，像“约300”，没有算进统计；「日期」还有 8 格", "batch", "一起改…"],
    ["placeholder", 9, 0, "30 N/A | 61 N/A", "N/A 常用来表示这一格是空的。第 30、61、122、128 行等的 N/A 现在认不出是数字，确认后按空值算", "batch", "一起改…"],
    ["dateStyle", 9, 0, "2025/08/22", "第 13、54、81、88、138 行等。其余 276 行写成 2025-07-04 这样", "batch", "一起改…"],
    ["lookAlike", 15, 7, "11 东城店␣ | 38 海淀店␣", "「门店」后面多了空格，分组和 VLOOKUP 可能对不上", "batch", "一起改…"],
    ["parseWarnings", 1, 1, "299 只有 3 列", "这一行的列数少于表头（表头有 7 列），缺少的格按空值处理", "view", "去看这一行"]
  ]);
  assert.deepEqual(checkupCards(await importCheckupFixture("messy-en.csv", "en")), [
    ["duplicateRows", 24, 2, "6 A20197 | 34 A20032", "12 groups of identical rows: rows 6, 34, 46, 49 and more", "batch", "Fix all…"],
    ["conversion", 24, 6, "17 approx 300 | 49 approx 300", "16 cells in “Amount” cannot be read as numbers, like “approx 300”, so statistics leave them out; 8 more in “Date”", "batch", "Fix all…"],
    ["placeholder", 10, 0, "2 N/A | 23 N/A", "N/A usually means the cell is blank. N/A in rows 2, 23, 59, 89 and more cannot be read as a number yet; once confirmed it counts as blank", "batch", "Fix all…"],
    ["dateStyle", 10, 0, "11/19/2025", "Rows 5, 41, 82, 109, 118 and more. The other 275 rows look like 2025-06-05", "batch", "Fix all…"],
    ["lookAlike", 13, 5, "3 Riverside␣ | 39 mall", "“Store” mixes upper and lower case, like “airport”, so groups and VLOOKUP may not match", "batch", "Fix all…"],
    ["parseWarnings", 1, 1, "299 3 columns only", "This row has fewer columns than the header (7); the missing cells count as blank", "view", "View this row"]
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
    ["placeholder", 3, 2, "11 N/A | 12 N/A", "N/A、n/a 常用来表示这一格是空的。确认后按空值算", "batch", "一起改…"],
    ["dateStyle", 6, 5, "2024/03/07 | 2024年3月9日", "第 4、8、9、11、13 行等。其余 16 行写成 2024-03-01 这样", "batch", "一起改…"],
    ["lookAlike", 10, 3, "2 SKU-001 | 3 sku-001", "「商品编号」大小写不一（如「sku-001」）；「区域」有看不见的字符；还有 1 列有类似情况，分组和 VLOOKUP 可能对不上", "batch", "一起改…"]
  ]);
  assert.deepEqual(checkupCards(await importStage3Fixture("en-issues.csv", "en")), [
    ["lookAlike", 3, 0, "4 sales | 7 Sales[zero-width character]", "“Team” mixes upper and lower case, like “sales”; “Note” has cells of only invisible characters, so groups and VLOOKUP may not match", "batch", "Fix all…"],
    ["parseWarnings", 2, 0, "13 5 columns only", "2 rows have reading issues; each has its note when you view it", "view", "View one by one"]
  ]);
});

test("v3.4.0 cards: 查看 opens the data area on the card's places (v3.5.0; R12 labels); the other actions call what the page calls", async () => {
  const messy = await importCheckupFixture("messy.csv");
  // The view buttons carry the viewer's own aria-label. (v4.1.0 ①: the card's own words and kind.)
  // v4.1.0 ③: the conversion card's 逐个改 is the left button, 一起改… the right one.
  assert.match(checkupHtml(messy, "checkupCards"), /<div class="checkup-card-foot"><button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="conversion" aria-label="逐个改：认不出的数字或日期">逐个改<\/button><button class="checkup-action" type="button" data-checkup-action="batch" data-checkup-kind="conversion" aria-label="一起改：认不出的数字或日期">一起改…<\/button><\/div>/);
  assert.match(checkupHtml(messy, "checkupCards"), /<button class="checkup-action" type="button" data-checkup-action="batch" data-checkup-kind="duplicateRows" aria-label="一起改：整行重复">一起改…<\/button>/);
  checkupClick(messy, { checkupAction: "open", checkupKind: "conversion" });
  assert.equal(messy.context.document.body.dataset.module, "dataSection");
  // v3.5.0: everything on the card, 22 cells (14 of 金额); the quality page's viewer is not opened. It would
  // list 23 values of 金额 (the 9 pending N/A too), so the button names no number (R12); over two columns
  // it says so.
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify([state.dataJump.cardKind, state.dataJump.category, state.dataJump.items.length, state.problemView])")), ["conversion", null, 22, null]);
  messy.evaluate('openProblemView({ kind: "conversion", field: "金额" })');
  assert.match(textOf(messy, "problemRowsSummary"), /^共 23 个值/);
  messy.evaluate("hideProblemView()");
  // One column whose viewer lists the card's rows: the number; one whose viewer lists more: the name only.
  const one = await importCsvFile("编号,金额\r\n1,10\r\n2,x\r\n3,30\r\n4,40\r\n5,50\r\n6,60\r\n", "one.csv");
  assert.deepEqual(checkupCards(one).map((card) => [card[0], card[6]]), [["conversion", "一起改…"]]);
  assert.match(checkupHtml(one, "checkupCards"), /data-checkup-action="open" data-checkup-kind="conversion" aria-label="[^"]*">去改这一格<\/button>/);
  const more = await importCsvFile("编号,金额\r\n1,10\r\n2,x\r\n3,N/A\r\n4,40\r\n5,50\r\n6,60\r\n7,70\r\n8,80\r\n9,90\r\n10,100\r\n", "more.csv");
  assert.deepEqual(checkupCards(more).map((card) => [card[0], card[6]]), [["conversion", "一起改…"], ["placeholder", "一起改…"]]);
  assert.deepEqual([...checkupHtml(more, "checkupCards").matchAll(/data-checkup-action="open" data-checkup-kind="(\w+)" aria-label="[^"]*">([^<]*)<\/button>/g)].map((match) => [match[1], match[2]]), [["conversion", "去改这一格"], ["placeholder", "去改这一格"]]);
  more.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.deepEqual(checkupCards(more).map((card) => card[6]), ["Fix all…", "Fix all…"]);
  assert.deepEqual([...checkupHtml(more, "checkupCards").matchAll(/data-checkup-action="open" data-checkup-kind="(\w+)" aria-label="[^"]*">([^<]*)<\/button>/g)].map((match) => match[2]), ["Fix this cell", "Fix this cell"]);
  checkupClick(messy, { checkupAction: "view", checkupKind: "parseWarnings" });
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify([state.dataJump.cardKind, state.dataJump.category, state.dataJump.items.length, state.problemView])")), ["parseWarnings", null, 1, null]);
  // The duplicate rows: left out as the quality page's button does; N 73 -> 50 - … (the kept rows too).
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  // v4.1.0 ⑤ (V4): the card deletes; leaving its rows out is the quality page's button and the bar's strip.
  orders.evaluate('setRowExclusion("duplicateRows", true)');
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(state.excludedRows.duplicateRows.map((index) => getSourceRowNumber(state.rows[index])))")), [21]);
  assert.equal(orders.evaluate("state.checkupSummary.rowCount"), 10);
  // The common placeholders treated as blank: v4.1.0 ③ (V3) only the quality page's 常见写法全部按空值处理 does it.
  orders.evaluate("confirmAllCommonPlaceholders()");
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(state.placeholders.filter((entry) => entry.confirmed).map((entry) => [entry.field, entry.key]))")), [["金额", "N/A"], ["销售代表", "—"]]);
  assert.equal(orders.evaluate("state.checkupSummary.rowCount"), 8);
  // v4.1.0 ④: the dates' 一起改… opens its panel in the 数据 module.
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
  // Only the coloured and dark segments look clickable; none is a tab stop (R14).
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
  // Left out or brought back, treated as blank or not: made again with the counts.
  messy.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(calls()[0], 1);
  messy.evaluate('setRowExclusion("duplicateRows", false)');
  messy.evaluate("confirmAllCommonPlaceholders()");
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
    "idDuplicate: 「订单编号」有 1 个值重复出现 · 就是整行重复的第 20、21 行",
    "blanks: 空值 6 个 · 都在第 44 行疑似合计行上",
    "outliers: 「数量」「金额」各有 1 个偏大的值 · 都在疑似合计行上，不一定是错误"
  ]);
  assert.equal(textOf(orders, "checkupOthersNote"), "不计入上面的 12 行");
  assert.equal(orders.elements.get("checkupOthers").classList.contains("hidden"), false);
  // Each row is a button with its tag: 编号重复, 空值, 值得核对.
  assert.deepEqual([...checkupHtml(orders, "checkupOthersList").matchAll(/<span class="checkup-finding-tag">([^<]*)<\/span>/g)].map((match) => match[1]), ["编号重复", "空值", "值得核对"]);
  assert.match(checkupHtml(orders, "checkupOthersList"), /^<button type="button" class="checkup-finding" data-checkup-finding="0"><b class="checkup-finding-title">「订单编号」有 1 个值重复出现<\/b><span class="checkup-finding-note">就是整行重复的第 20、21 行<\/span>/);
  assert.deepEqual(findingsOf(await sampleOrdersEn()), [
    "idDuplicate: 1 value repeats in “Order ID” · the duplicate rows 20, 21",
    "blanks: 6 blank cells · all on the possible total row 44",
    "outliers: 1 unusually high value each in “Quantity” and “Amount” · all on the possible total row, not necessarily wrong"
  ]);
  assert.deepEqual(findingsOf(await importCheckupFixture("messy.csv")), [
    "idDuplicate: 「订单号」有 12 个值重复出现 · 就是整行重复的第 2、22、42、46、73 行等",
    "emptyColumns: 「备注」整列为空 · 298 行都没有填，下面的空值不算它",
    "blanks: 空值 23 个 · 最多的是「品类」6 个，其次「数量」6 个",
    "maybe: 「金额」里有 4 个「-」 · 可能就是正常内容，也可能表示没有填",
    "outliers: 「金额」有 5 个偏大的值 · 按四分位距规则找出，不一定是错误",
    "labelMismatch: 第 100、105、109、268、298 行写着合计或小计 · 数字和上面的行对不上，按普通数据算"
  ]);
  assert.deepEqual(findingsOf(await importCheckupFixture("messy-en.csv", "en")), [
    "idDuplicate: 12 values repeat in “Order ID” · the duplicate rows 6, 34, 46, 49, 95 and more",
    "emptyColumns: “Notes” is blank in every row · none of the 298 rows has a value; not counted in the blanks below",
    "blanks: 23 blank cells · most in “Category” (6), then “Qty” (6)",
    "maybe: 4 cells in “Amount” say “-” · may be real content, or may mean blank",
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

test("v3.4.0 also noticed: labelled rows that do not add up (R7), and the quality page names them when no total matches", async () => {
  const messy = await importCheckupFixture("messy.csv");
  assert.deepEqual(JSON.parse(messy.evaluate("JSON.stringify(state.suspectedTotalLabelIndexes.map((index) => getSourceRowNumber(state.rows[index])))")), [100, 105, 109, 268, 298]);
  assert.equal(messy.evaluate("state.suspectedTotals.length"), 0);
  // R7.3: the section shows with the existing sentence alone, no 查看 and no 不计入分析.
  assert.equal(isHidden(messy, "suspectedTotalSection"), false);
  assert.equal(htmlText(messy, "suspectedTotalDetails"), "另有 5 行也带这类字样，但数字对不上，没有列出。");
  assert.equal(messy.elements.get("suspectedTotalDetails").innerHTML, '<p class="row-note-footer">另有 5 行也带这类字样，但数字对不上，没有列出。</p>');
  // The seven v3.3.0 tables whose labels are values: no labelled row is left, so nothing is said.
  for (const [name, make] of Object.entries(NORMAL_TOTAL_TABLES)) {
    const scope = await importCsvFile(make(), `${name}.csv`);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotalLabelIndexes)")), [], name);
    assert.equal(findingsOf(scope).some((line) => line.startsWith("labelMismatch")), false, name);
    assert.equal(isHidden(scope, "suspectedTotalSection"), true, name);
  }
  // More than five: the first five, then 等; a total that adds up is not among them.
  const rows = [["甲", 10], ["乙", 20], ["合计", 30], ["A小计", 999], ["B小计", 998], ["C小计", 997], ["D小计", 996], ["E小计", 995], ["F小计", 994], ["丙", 5], ["丁", 6], ["戊", 7]];
  const six = await importCsvFile(csvOfRows(["名称", "金额"], rows), "six.csv");
  assert.deepEqual(findingsOf(six).filter((line) => line.startsWith("labelMismatch")), ["labelMismatch: 第 5、6、7、8、9 行等写着合计或小计 · 数字和上面的行对不上，按普通数据算"]);
  // checkSuspectedTotals() names them: the one key it adds (R7).
  assert.deepEqual(JSON.parse(six.evaluate("JSON.stringify(Object.keys(checkSuspectedTotals(state.rows, state.fields, state.profiles, getSourceRowNumber, state.totalLabelRows)))")), ["totals", "labelRowCount", "labelIndexes"]);
  six.evaluate("resetAnalysisState()");
  assert.deepEqual(JSON.parse(six.evaluate("JSON.stringify(state.suspectedTotalLabelIndexes)")), []);
});

// v3.4.1 commit 5: the findings count the rows in analysis, so the rows left out are in none of them
// and no half sentence says they are left out (v3.4.0 added one, C3).
test("v3.4.0 also noticed: rows left out of the analysis are in no finding", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const before = findingsOf(orders);
  orders.evaluate('setRowExclusion("suspectedTotal", true)');
  // The blanks and the high value were all on row 44 (v3.4.1 commit 3 took the outliers out already).
  assert.deepEqual(findingsOf(orders), ["idDuplicate: 「订单编号」有 1 个值重复出现 · 就是整行重复的第 20、21 行"]);
  assert.equal(textOf(orders, "checkupOthersNote"), "不计入上面的 11 行");
  orders.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.deepEqual(findingsOf(orders), ["idDuplicate: 1 value repeats in “订单编号” · the duplicate rows 20, 21"]);
  orders.evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  // Row 21 left out too: 订单编号 has no repeated value among the rows in analysis.
  orders.evaluate('setRowExclusion("duplicateRows", true)');
  assert.deepEqual(findingsOf(orders), []);
  assert.equal(textOf(orders, "checkupOthersNote"), "");
  assert.equal(JSON.parse(orders.evaluate("JSON.stringify(state.checkupOthers)")).some((finding) => "excluded" in finding), false);
  // Brought back: the findings of the whole file again.
  orders.evaluate('setRowExclusion("suspectedTotal", false); setRowExclusion("duplicateRows", false)');
  assert.deepEqual(findingsOf(orders), before);
  assert.equal(findingsOf(orders).some((line) => line.includes("不计入分析")), false);
});

test("v3.4.0 also noticed: each finding goes to the data module (v3.5.1)", async () => {
  const kinds = JSON.parse(createScriptContext().evaluate("JSON.stringify([Object.keys(CHECKUP_FINDING_NAMES), [...DATA_JUMP_COLUMN_KINDS], Object.keys(CHECKUP_FINDING_TAG_OF)])"));
  assert.deepEqual(kinds.slice(0, 2), [["idDuplicate", "blanks", "maybe", "outliers", "labelMismatch"], ["emptyColumns", "constant", "numericLooking", "unitConflict"]]);
  assert.deepEqual([...kinds[2]].sort(), [...kinds[0], ...kinds[1]].sort(), "all nine kinds");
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
  // Phones: two lines each, the tag left out (F7).
  assert.match(repoFile("style.css"), /@media \(max-width: 640px\) \{[\s\S]*?\.checkup-findings-list \.checkup-finding \{\s*flex-direction: column;/);
});

test("v3.4.0 quality page: the note that it counts cells while the checkup counts rows is always there (R8 D)", async () => {
  assert.match(indexHtmlSource(), /<p id="qualityCountNote" class="quality-count-note">这里多数按格数算；体检结果的“需要处理”按行数算，同一行有几处问题只算一次。<\/p>\s*<p id="qualityScopeNote"/);
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.equal(english["quality.countNote"], "Most counts here are cells; “Need attention” in Checkup counts rows, each row once.");
  assert.doesNotMatch(cssRule(repoFile("style.css"), ".quality-count-note"), /display: none/);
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
  // No 不计入上面的 0 行 (D6) when other findings show: a blank cell is one, and nothing needs attention.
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
  // The buttons: 查看统计 (primary) (v4.2.0 ④: 导出体检报告 is in the export panel).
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
  // A total row left out: nothing left to fix, and the first item says so.
  const total = await importCsvFile("姓名,月薪\r\n张一,8000\r\n张二,8100\r\n张三,8200\r\n张四,8300\r\n张五,8400\r\n合计,41000\r\n", "total.csv");
  assert.equal(total.evaluate("state.checkupSummary.rowCount"), 1);
  total.evaluate('setRowExclusion("suspectedTotal", true)');
  assert.equal(checkedOf(total)[0], "没有疑似合计行和整行重复，也没有公式错误 · 每一行都和其他行比较过，另有 1 行不计入分析");
  total.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.equal(checkedOf(total)[0], "No possible totals, duplicate rows or formula errors · every row compared with the others; 1 more row is left out of the analysis");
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
const freshFindings = (scope) => scope.evaluate("JSON.stringify((() => { const counted = globalThis.__scans; globalThis.__scans = { outlier: [], id: 0 }; const kept = state.formatScans.outlierRows; state.formatScans.outlierRows = new WeakMap(); const map = state.idDuplicateRowIndexes; state.idDuplicateRowIndexes = new Map(); buildIdDuplicateSummary(state.rows, state.fields, state.profiles, getSourceRowNumber, state.placeholderConfirmations, state.idDuplicateRowIndexes); const out = buildCheckupOtherData(); state.formatScans.outlierRows = kept; state.idDuplicateRowIndexes = map; globalThis.__scans = counted; return out; })())");

test("v3.4.0 also noticed: leaving rows out or back in scans no column, and the findings follow the rows in analysis", async () => {
  const messy = await importCheckupFixture("messy.csv");
  const before = messy.evaluate("JSON.stringify(state.checkupOthers)");
  assert.ok(JSON.parse(before).some((finding) => finding.kind === "idDuplicate") && JSON.parse(before).some((finding) => finding.kind === "outliers"));
  countCheckupScans(messy);
  messy.evaluate('setRowExclusion("duplicateRows", true)');
  const out = JSON.parse(messy.evaluate("JSON.stringify(state.checkupOthers)"));
  // v3.4.1 commit 5: no half sentence (the findings count the rows in analysis; the field is gone).
  assert.ok(!out.some((finding) => "excluded" in finding), "no half sentence");
  // v3.4.1 commit 5: the findings before, on the 286 rows in analysis: 订单号's 12 repeated values were
  // all the duplicate rows (none repeats now) and 整列为空 counts 286 rows; the rest is the same.
  const expected = JSON.parse(before).filter((finding) => finding.kind !== "idDuplicate").map((finding) => (finding.kind === "emptyColumns" ? { ...finding, rows: 286 } : finding));
  assert.equal(JSON.parse(before).find((finding) => finding.kind === "idDuplicate").duplicateRows, true);
  assert.equal(JSON.stringify(out), JSON.stringify(expected));
  assert.equal(messy.evaluate("JSON.stringify(state.checkupOthers)"), freshFindings(messy));
  messy.evaluate('setRowExclusion("duplicateRows", false)');
  assert.equal(messy.evaluate("JSON.stringify(state.checkupOthers)"), before);
  // v3.4.1 commit 3: the bounds of the rows in analysis are new once, so 金额 is read once; both
  // bounds are then kept (checkupOutlierRows()'s two entries) and bringing the rows back reads nothing.
  assert.deepEqual(checkupScans(messy), { outlier: ["金额"], id: 0 });
  // The sample's total row too, and a direct call.
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  countCheckupScans(orders);
  orders.evaluate('setRowExclusion("suspectedTotal", true); setRowExclusion("suspectedTotal", false); buildCheckupOtherData()');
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
  assert.deepEqual(findingsOf(scope).filter((line) => line.startsWith("outliers")), ["outliers: 「序号」「金额」各有 1 个偏大的值 · 按四分位距规则找出，不一定是错误"]);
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
  // A placeholder confirmation gives that column a new profile: it alone is read again.
  scope.evaluate('updatePlaceholderConfirmations({ 金额: ["N/A"] }, "x")');
  assert.deepEqual(checkupScans(scope).outlier, ["序号", "金额"]);
  assert.equal(scope.evaluate("JSON.stringify(state.checkupOthers)"), freshFindings(scope));
  scope.evaluate("resetAnalysisState()");
  assert.equal(scope.evaluate("state.idDuplicateRowIndexes.size"), 0);
});

// ---- v3.4.0 perf: the cards' data from the checkup's own cells ----
// What the cards' data must equal, made the direct way: the 查看 count from listProblemRows() and the
// placeholder and conversion samples and details by reading and sorting every cell (as before).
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
  scope.evaluate('setRowExclusion("duplicateRows", true); setRowExclusion("duplicateRows", false)');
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
    scope.evaluate('if (state.suspectedTotals.length) setRowExclusion("suspectedTotal", true); if (state.duplicateRows > 0) setRowExclusion("duplicateRows", true)');
    checked += checkCardsAgainstReference(scope, `${name} (rows left out)`);
  }
  assert.ok(checked > 40, `checked ${checked}`);
});

// ---- v3.4.0 commit 6: card actions, the toast and 已处理 (G) ----
const toastOf = (scope) => [textOf(scope, "checkupToastText"), scope.elements.get("checkupToast").dataset.tone, !isHidden(scope, "checkupToastUndo")];
const handledOf = (scope) => htmlText(scope, "checkupHandled");
const rowCountOf = (scope) => scope.evaluate("state.checkupSummary.rowCount");
const cardClick = (scope, kind) => scope.evaluate(`handleCheckupClick({ target: { closest: (selector) => (selector === ".checkup-segment" ? null : { dataset: { checkupKind: ${JSON.stringify(kind)} } }) } })`);
const handledClick = (scope, kind) => scope.evaluate(`handleCheckupHandledClick({ target: { closest: () => ({ dataset: { checkupUndo: ${JSON.stringify(kind)} } }) } })`);

test("v3.4.0 handled: N 12 → 11 → 9 and back, 按空值处理 12 → 10 and back, with the toast in Chinese and in English", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const cardsBefore = checkupCards(orders);
  assert.equal(rowCountOf(orders), 12);
  assert.deepEqual(toastOf(orders), ["", "", false]);
  assert.equal(isHidden(orders, "checkupHandledSection"), true);
  // The total row, then the card's duplicate row: only the last operation is said, with 撤销.
  orders.evaluate('setCheckupExclusion("suspectedTotal", true)');
  assert.deepEqual(toastOf(orders), ["第 44 行（合计）不再计入分析。需要处理的行从 12 变成 11。", "success", true]);
  // v4.1.0 ⑤ (V4): the cards delete now; leaving out from the first screen is the toast's and 已处理's own call.
  orders.evaluate('setCheckupExclusion("duplicateRows", true)');
  assert.equal(rowCountOf(orders), 9);
  assert.deepEqual(toastOf(orders), ["第 21 行（重复的那一行）不再计入分析，第 20 行保留。需要处理的行从 11 变成 9。", "success", true]);
  assert.equal(isHidden(orders, "checkupHandledSection"), false);
  assert.equal(handledOf(orders), "疑似合计 / 小计行：第 44 行不计入分析 统计不再算它，原表不变 撤销 整行重复：多出来的第 21 行不计入分析 第 20 行保留 撤销");
  assert.match(checkupHtml(orders, "checkupHandled"), /<button type="button" class="secondary-button checkup-handled-undo" data-checkup-undo="suspectedTotal" aria-label="撤销：让疑似合计行重新计入分析">撤销<\/button>/);
  // A language switch writes both again; back in Chinese they are as they were.
  const zh = checkupHtml(orders, "checkupHandled") + textOf(orders, "checkupToastText");
  switchLanguage(orders, "en");
  assert.deepEqual(toastOf(orders), ["Row 21 (the repeated one) is now left out of the analysis; row 20 stays. Rows that need attention went from 11 to 9.", "success", true]);
  assert.equal(handledOf(orders), "Possible total or subtotal rows: row 44 is left out of the analysis the statistics no longer count it; the file is unchanged Undo Duplicate rows: the extra row 21 is left out of the analysis row 20 stays Undo");
  switchLanguage(orders, "zh");
  assert.equal(checkupHtml(orders, "checkupHandled") + textOf(orders, "checkupToastText"), zh);
  // The toast's 撤销 takes back its operation; 已处理's 撤销 its own row.
  orders.evaluate("undoCheckupToast()");
  assert.deepEqual(toastOf(orders), ["第 21 行（重复的那一行）重新计入分析。需要处理的行从 9 变成 11。", "success", true]);
  assert.equal(handledOf(orders), "疑似合计 / 小计行：第 44 行不计入分析 统计不再算它，原表不变 撤销");
  handledClick(orders, "suspectedTotal");
  assert.deepEqual(toastOf(orders), ["第 44 行（合计）重新计入分析。需要处理的行从 11 变成 12。", "success", true]);
  assert.equal(isHidden(orders, "checkupHandledSection"), true);
  assert.deepEqual(checkupCards(orders), cardsBefore);
  // 按空值处理（2 处）: v4.1.0 ③ (V3) on the quality page only; it writes no toast, 已处理 says it, the toast's 撤销 is not there.
  const toastBefore = toastOf(orders);
  orders.evaluate("confirmAllCommonPlaceholders()");
  assert.equal(rowCountOf(orders), 10);
  assert.deepEqual(toastOf(orders), toastBefore);
  assert.equal(handledOf(orders), "像是空值的写法：2 处已按空值处理 第 16 行「—」、第 29 行「N/A」。不再参与统计，原表不变 撤销");
  assert.match(checkupHtml(orders, "checkupHandled"), /aria-label="撤销：让这 2 处不再按空值处理"/);
  switchLanguage(orders, "en");
  assert.equal(handledOf(orders), "Values that may mean blank: 2 cells treated as blank “—” in row 16, “N/A” in row 29; statistics leave them out; the file is unchanged Undo");
  switchLanguage(orders, "zh");
  // 已处理's 撤销 of the blanks: every confirmed spelling.
  handledClick(orders, "placeholder");
  assert.deepEqual(toastOf(orders), ["这 2 处不再按空值处理。需要处理的行从 10 变成 12。", "success", true]);
  assert.equal(orders.evaluate("Object.keys(state.placeholderConfirmations).length"), 0);
  assert.deepEqual(checkupCards(orders), cardsBefore);
  // Several groups of duplicate rows (乱表): counted, not named.
  const messy = await importCheckupFixture("messy.csv");
  messy.evaluate('setCheckupExclusion("duplicateRows", true)');
  assert.deepEqual(toastOf(messy), ["多出来的 12 行重复行不再计入分析，每组保留第一行。需要处理的行从 73 变成 50。", "success", true]);
  assert.equal(handledOf(messy), "整行重复：多出来的 12 行不计入分析 每组保留第一行 撤销");
  switchLanguage(messy, "en");
  assert.deepEqual(toastOf(messy), ["The 12 extra duplicate rows are now left out of the analysis; the first row of each group stays. Rows that need attention went from 73 to 50.", "success", true]);
  assert.equal(handledOf(messy), "Duplicate rows: the 12 extra rows are left out of the analysis the first row of each group stays Undo");
});

test("v3.4.0 toast: role=status, the focus stays, it goes with another module or file while 已处理 stays", async () => {
  assert.match(indexHtmlSource(), /<div id="checkupToast" class="checkup-toast is-empty">\s*<p id="checkupToastText" class="checkup-toast-text" role="status"><\/p>\s*<button id="checkupToastUndo" class="checkup-toast-undo hidden" type="button">撤销<\/button>\s*<\/div>\s*<div id="checkupPanel"/);
  assert.match(indexHtmlSource(), /<\/section>\s*<section id="checkupHandledSection" class="checkup-handled hidden" aria-labelledby="checkupHandledTitle">\s*<div class="checkup-caption">\s*<h3 id="checkupHandledTitle">已处理<\/h3>\s*<\/div>\s*<ul id="checkupHandled" class="checkup-handled-list"><\/ul>\s*<\/section>\s*<section id="checkupChecked"/);
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual([english["checkup.handled"], english["checkup.undo"]], ["Handled", "Undo"]);
  const script = repoFile("script.js");
  assert.match(script, /dom\.checkupToastUndo\.addEventListener\("click", undoCheckupToast\);/);
  assert.match(script, /dom\.checkupHandled\.addEventListener\("click", handleCheckupHandledClick\);/);
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  // Nothing takes the focus: neither the quality page's messages (hidden module) nor the toast.
  orders.evaluate("globalThis.__focused = []; for (const id of ['placeholderMessage', 'duplicateExclusionMessage', 'suspectedTotalMessage', 'checkupToastText', 'checkupToast']) { dom[id].focus = () => __focused.push(id); }");
  // v4.1.0 ③: the placeholder card no longer treats; v4.1.0 ⑤: nor do these two cards leave out: the toast's calls.
  orders.evaluate('setCheckupExclusion("duplicateRows", true)');
  orders.evaluate('setCheckupExclusion("suspectedTotal", true)');
  orders.evaluate("undoCheckupToast()");
  assert.deepEqual(JSON.parse(orders.evaluate("JSON.stringify(__focused)")), []);
  // The quality page's messages are not written from the first screen.
  assert.deepEqual([textOf(orders, "duplicateExclusionMessage"), textOf(orders, "placeholderMessage")], ["", ""]);
  // Another module: the toast goes, 已处理 stays; coming back shows no toast.
  assert.notEqual(textOf(orders, "checkupToastText"), "");
  orders.evaluate('showModule("qualitySection")');
  assert.deepEqual(toastOf(orders), ["", "", false]);
  assert.equal(orders.elements.get("checkupToast").classList.contains("is-empty"), true);
  assert.equal(orders.evaluate("state.checkupToast"), null);
  assert.match(handledOf(orders), /^整行重复：多出来的第 21 行不计入分析/);
  orders.evaluate('showModule("overviewSection")');
  assert.deepEqual(toastOf(orders), ["", "", false]);
  // A switch writes nothing into an empty toast.
  switchLanguage(orders, "en");
  assert.deepEqual(toastOf(orders), ["", "", false]);
  switchLanguage(orders, "zh");
  // The next operation replaces it; a new import or worksheet ends it.
  orders.evaluate('setCheckupExclusion("suspectedTotal", true)');
  assert.match(textOf(orders, "checkupToastText"), /^第 44 行（合计）不再计入分析。/);
  orders.evaluate("resetAnalysisState()");
  assert.deepEqual(toastOf(orders), ["", "", false]);
  assert.equal(orders.evaluate("state.checkupHandled"), null);
  assert.equal(orders.evaluate("state.checkupToast"), null);
});

// ---- v3.4.0 commit 8: phone and English details ----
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
    ["excluded", async () => { const scope = await clickSampleButton(sampleOrdersFetchedText()); scope.evaluate('setCheckupExclusion("suspectedTotal", true); setCheckupExclusion("duplicateRows", true)'); return scope; }],
    ["treated", async () => { const scope = await clickSampleButton(sampleOrdersFetchedText()); scope.evaluate("confirmAllCommonPlaceholders()"); return scope; }],
    ["undone", async () => { const scope = await importCheckupFixture("messy.csv"); scope.evaluate('setCheckupExclusion("duplicateRows", true); undoCheckupToast()'); return scope; }]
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
      const own = withoutQuoted(text);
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

test("v3.4.0 phone: the number and its words on one line, 导出体检报告 across the foot of the card, 需要处理's note under its title; wide 其他发现 rows keep the tag on one line", () => {
  const css = repoFile("style.css");
  const phone = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (max-width: 390px)"));
  assert.match(phone, /\.checkup-panel \{\s*display: flex;\s*flex-direction: column;/);
  assert.match(phone, /\.checkup-headline \{\s*display: contents;\s*\}/);
  // 40 px on phones (the user chose it over the existing clamp, 28 px at 390).
  assert.match(phone, /\.checkup-total-number \{\s*font-size: 40px;\s*line-height: 44px;\s*\}/);
  assert.match(phone, /\.checkup-total-number ~ \.checkup-total-label \{\s*white-space: nowrap;\s*\}/);
  assert.match(phone, /\.checkup-bar \{\s*order: 1;\s*\}\s*\.checkup-legend \{\s*order: 2;\s*\}\s*\.checkup-actions \{\s*order: 3;\s*width: 100%;/);
  assert.match(phone, /\.checkup-caption-aside \{\s*flex-basis: 100%;\s*margin-left: 0;\s*\}/);
  // One block for wide screens (the one the field table already has), and the tag never wraps.
  assert.equal((css.match(/@media \(min-width: 641px\) \{/g) || []).length, 1);
  const wide = css.slice(css.indexOf("@media (min-width: 641px) {"));
  assert.match(wide, /^@media \(min-width: 641px\) \{[\s\S]*?\.checkup-findings-list \.checkup-finding \{\s*flex-wrap: nowrap;\s*\}\s*\.checkup-finding-title \{\s*flex: 0 1 auto;\s*min-width: 0;\s*\}\s*\.checkup-finding-note \{\s*flex: 1 1 0;\s*min-width: 0;\s*\}\s*\}/);
  assert.match(cssRule(css, ".checkup-finding-tag"), /flex: none;[\s\S]*white-space: nowrap;/);
});

// ---- v3.4.1 commit 0: the bar and the card arrow answer the mouse (H, boards orig-01…new-05) ----

test("v3.4.1 bar: coloured segments darken and grow under the mouse, the grey one does not; the card arrow moves 3 px; reduced motion keeps only the colour", () => {
  // LF on every checkout (a Windows working tree is CRLF), so the slices below find their ends.
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  // The segments' own rule carries the transition (boards: .sg { transition: filter .15s, transform .15s }).
  assert.match(cssRule(css, ".checkup-segment"), /transition: filter 0\.15s ease, transform 0\.15s ease;/);
  // The rule that applies: coloured and dark segments only, more specific than the colour rules.
  assert.match(cssRule(css, '.checkup-segment:not([data-kind="clean"]):hover'), /^\s*filter: brightness\(0\.9\);\s*transform: scaleY\(1\.5\);\s*$/);
  assert.doesNotMatch(css, /\.checkup-segment(?:\[data-kind="clean"\])?:hover\s*\{/);
  // The arrow is the action's ::after, already turned 45°: the hover moves it first, then turns it.
  assert.match(cssRule(css, ".checkup-cards .checkup-action::after"), /transform: rotate\(45deg\);\s*transition: transform 0\.18s ease;/);
  assert.match(cssRule(css, ".checkup-cards .checkup-action:hover::after"), /^\s*transform: translateX\(3px\) rotate\(45deg\);\s*$/);
  // The flash is an outline, never a shadow (cards have no shadow, v3.0.0 look).
  assert.match(cssRule(css, ".checkup-card.is-flash"), /^\s*animation: checkup-card-flash 1s ease-out;\s*$/);
  const frames = css.slice(css.indexOf("@keyframes checkup-card-flash {"), css.indexOf("}\n}", css.indexOf("@keyframes checkup-card-flash {")) + 3);
  assert.match(frames, /0%, 35% \{ border-color: var\(--primary\); outline: 3px solid rgba\(0, 104, 224, 0\.28\); \}/);
  assert.match(frames, /100% \{ border-color: var\(--card-border\); outline: 3px solid rgba\(0, 104, 224, 0\); \}/);
  assert.doesNotMatch(frames, /box-shadow/);
  // Reduced motion: no growing segment, no fading ring; the ring shows for the second instead.
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {"));
  assert.match(reduced, /^@media \(prefers-reduced-motion: reduce\) \{\s*(?:\/\*[^*]*\*\/\s*)?\.checkup-segment:not\(\[data-kind="clean"\]\):hover \{ transform: none; \}\s*\.checkup-card\.is-flash \{ animation: none; border-color: var\(--primary\); outline: 3px solid rgba\(0, 104, 224, 0\.28\); \}\s*\.checkup-cards \.checkup-action:hover::after \{ transform: rotate\(45deg\); \}/);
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

// ---- v3.4.1 commit 0b: exclude a total from its card and from the row viewer (I) ----

const excludedLinesOf = (scope, kind) => JSON.parse(scope.evaluate(`JSON.stringify(state.excludedRows.${kind}.map((index) => getSourceRowNumber(state.rows[index])))`));
const cardAction = (scope, kind) => JSON.parse(scope.evaluate(`JSON.stringify(buildCheckupCards().filter((card) => card.kind === ${JSON.stringify(kind)}).map((card) => [card.action.type, card.action.label]))`))[0];

test("v3.4.1 total card (v4.1.0 ⑤: its action is 一起改…, as the duplicate card's): leaving the rows out from the first screen, with the toast, 已处理 and undo; each kind its own rows", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  assert.deepEqual(cardAction(orders, "suspectedTotal"), ["batch", "一起改…"]);
  assert.deepEqual(cardAction(orders, "duplicateRows"), ["batch", "一起改…"]);
  // The card's button says it too (the action foot of the card).
  assert.match(checkupHtml(orders, "checkupCards"), /<button class="checkup-action" type="button" data-checkup-action="batch" data-checkup-kind="suspectedTotal"[^>]*>一起改…<\/button>/);
  // v4.1.0 ⑤ (V4): an old "exclude" of the card leaves nothing out (the panel opens); the rows are left out on
  // the quality page and the bar's strip, and from the toast and 已处理 (setCheckupExclusion()).
  orders.evaluate(`handleCheckupClick({ target: { closest: (selector) => (selector === ".checkup-segment" ? null : { isConnected: true, dataset: { checkupAction: "exclude", checkupKind: "suspectedTotal" } }) } })`);
  assert.deepEqual([excludedLinesOf(orders, "suspectedTotal"), toastOf(orders), orders.evaluate("state.dataBatch.kind")], [[], ["", "", false], "suspectedTotal"]);
  orders.evaluate("closeDataBatch(); showModule('overviewSection')");
  const cardClick0b = (kind) => orders.evaluate(`setCheckupExclusion(${JSON.stringify(kind)}, true)`);
  cardClick0b("suspectedTotal");
  assert.deepEqual(excludedLinesOf(orders, "suspectedTotal"), [44]);
  assert.deepEqual(excludedLinesOf(orders, "duplicateRows"), []);
  assert.deepEqual(toastOf(orders), ["第 44 行（合计）不再计入分析。需要处理的行从 12 变成 11。", "success", true]);
  assert.match(handledOf(orders), /疑似合计.*撤销/);
  // The duplicate rows: its own kind.
  cardClick0b("duplicateRows");
  assert.deepEqual(excludedLinesOf(orders, "duplicateRows"), [21]);
  assert.deepEqual(excludedLinesOf(orders, "suspectedTotal"), [44]);
  // 撤销 from 已处理 first, then once more.
  orders.evaluate(`handleCheckupHandledClick({ target: { closest: () => ({ dataset: { checkupUndo: "duplicateRows" } }) } })`);
  assert.deepEqual(excludedLinesOf(orders, "duplicateRows"), []);
  cardClick0b("duplicateRows");
  assert.deepEqual(excludedLinesOf(orders, "duplicateRows"), [21]);
  // v4.1.0 ③ (V3): the card has no 按空值处理 any more; an old "treat" does nothing.
  const treat = await clickSampleButton(sampleOrdersFetchedText());
  treat.evaluate(`handleCheckupClick({ target: { closest: (selector) => (selector === ".checkup-segment" ? null : { isConnected: false, dataset: { checkupAction: "treat", checkupKind: "placeholder" } }) } })`);
  assert.deepEqual([toastOf(treat), treat.evaluate("Object.keys(state.placeholderConfirmations).length")], [["", "", false], 0]);
  // 已处理's 撤销 brings the total back.
  orders.evaluate(`handleCheckupHandledClick({ target: { closest: () => ({ dataset: { checkupUndo: "suspectedTotal" } }) } })`);
  assert.deepEqual(excludedLinesOf(orders, "suspectedTotal"), []);
  // English, several totals.
  const totals = await importStage3Fixture("分区小计表.csv", "en");
  assert.deepEqual(cardAction(totals, "suspectedTotal"), ["batch", "Fix all…"]);
  totals.evaluate("setInterfaceLanguage(\"zh\"); rerenderForLanguage()");
  assert.deepEqual(cardAction(totals, "suspectedTotal"), ["batch", "一起改…"]);
  const english = await clickSampleButton(sampleOrdersFetchedText(), "en");
  assert.deepEqual(cardAction(english, "suspectedTotal"), ["batch", "Fix all…"]);
});

test("v3.4.1 viewer strip: totals and duplicate rows only; the click keeps the viewer and writes there", async () => {
  // Three static elements after the summary, above the table.
  assert.match(indexHtmlSource(), /<p id="problemRowsSummary"[^>]*>[^<]*<\/p>\s*<div id="problemRowsExclusion" class="problem-rows-exclusion hidden"><p id="problemRowsExclusionText"><\/p><span id="problemRowsExclusionAction"><\/span><\/div>\s*<div id="problemRowsTableWrap" class="table-wrap"/);
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  orders.evaluate('openProblemView({ kind: "suspectedTotal" })');
  assert.deepEqual(viewerStrip(orders), [false, "这 1 行可以不计入分析：统计不再算它，原表不变。", "这一行不计入分析"]);
  const button = orders.elements.get("problemRowsExclusionAction").innerHTML;
  assert.match(button, /^<button type="button" class="secondary-button row-exclusion-button" data-exclusion-kind="suspectedTotal" data-exclusion-on="true" data-exclusion-place="viewer">这一行不计入分析<\/button>$/);
  assert.doesNotMatch(button, /data-problem-index|data-placeholder-index/);
  viewerStripClick(orders, "suspectedTotal", true);
  assert.deepEqual(excludedLinesOf(orders, "suspectedTotal"), [44]);
  // The viewer stays on its category; the message is the viewer's; the strip offers 撤销.
  assert.equal(isHidden(orders, "problemRowsSection"), false);
  assert.equal(orders.evaluate("state.problemView.category.kind"), "suspectedTotal");
  assert.equal(textOf(orders, "problemRowsMessage"), "已把 1 行疑似合计行设为不计入分析，参与分析的行 42 → 41。");
  assert.equal(textOf(orders, "suspectedTotalMessage"), "");
  assert.deepEqual(viewerStrip(orders), [false, "第 44 行已不计入分析。", "撤销"]);
  viewerStripClick(orders, "suspectedTotal", false);
  assert.deepEqual(excludedLinesOf(orders, "suspectedTotal"), []);
  assert.equal(textOf(orders, "problemRowsMessage"), "已撤销：1 行疑似合计行重新计入分析，参与分析的行 41 → 42。");
  // Duplicate rows: the extra row; another kind: no strip.
  orders.evaluate('openProblemView({ kind: "duplicateRows" })');
  assert.deepEqual(viewerStrip(orders), [false, "多出来的 1 行可以不计入分析：统计不再算它，原表不变。", "多出来的 1 行不计入分析"]);
  orders.evaluate('openProblemView(state.problemCategories.find((item) => item.kind === "missing"))');
  assert.deepEqual(viewerStrip(orders), [true, "", ""]);
  // Closing clears it.
  orders.evaluate('openProblemView({ kind: "duplicateRows" }); hideProblemView()');
  assert.deepEqual(viewerStrip(orders), [true, "", ""]);
  // Several rows, both languages; English singular for one extra row (“The extra row …”).
  const totals = await importStage3Fixture("分区小计表.csv");
  totals.evaluate('openProblemView({ kind: "suspectedTotal" })');
  assert.deepEqual(viewerStrip(totals), [false, "这 5 行可以不计入分析：统计不再算它们，原表不变。", "这 5 行不计入分析"]);
  viewerStripClick(totals, "suspectedTotal", true);
  assert.deepEqual(viewerStrip(totals), [false, "第 5、8、10、14、15 行已不计入分析。", "撤销"]);
  totals.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.deepEqual(viewerStrip(totals), [false, "Rows 5, 8, 10, 14, 15 are excluded from analysis.", "Undo"]);
  const messy = await importCheckupFixture("messy.csv", "en");
  messy.evaluate('openProblemView({ kind: "duplicateRows" })');
  assert.deepEqual(viewerStrip(messy), [false, "The 12 extra rows can be excluded from analysis: the statistics stop counting them, and the file stays as it is.", "Exclude the 12 extra rows"]);
  const english = await clickSampleButton(sampleOrdersFetchedText(), "en");
  english.evaluate('openProblemView({ kind: "duplicateRows" })');
  assert.deepEqual(viewerStrip(english).slice(0, 2), [false, "The extra row can be excluded from analysis: the statistics stop counting it, and the file stays as it is."]);
  english.evaluate('openProblemView({ kind: "suspectedTotal" })');
  assert.deepEqual(viewerStrip(english), [false, "This row can be excluded from analysis: the statistics stop counting it, and the file stays as it is.", "Exclude this row"]);
  viewerStripClick(english, "suspectedTotal", true);
  assert.deepEqual(viewerStrip(english), [false, "Row 44 is excluded from analysis.", "Undo"]);
  // Rows without a file row, and more than 20: the sentence's two other forms.
  assert.equal(english.evaluate("formatViewerExcluded([null, 44], 2)"), "2 rows are excluded from analysis.");
  english.evaluate('setInterfaceLanguage("zh")');
  assert.equal(english.evaluate("formatViewerExcluded([null], 3)"), "3 行已不计入分析。");
  assert.equal(english.evaluate("formatViewerExcluded(Array.from({ length: 21 }, (_, i) => i + 2), 21)"), "第 2、3、4、5、6、7、8、9、10、11、12、13、14、15、16、17、18、19、20、21 行等已不计入分析。");
});

// ---- v4.1.0 ①: words and small fixes (spec 1.1, 1.2, 1.3, 1.5, 5, 9.2) ----
const v411CardButtons = (scope, kind) => [...cardHtml(scope, kind).matchAll(/<button class="(checkup-open-data|checkup-action)" type="button" data-checkup-action="([^"]+)" data-checkup-kind="([^"]+)"(?: aria-label="([^"]*)")?>([^<]*)<\/button>/g)].map((match) => match.slice(1, 6));

test("v4.1.0 ①: a card's left button is 逐个改 (去改这一格 / 去看这一行 for one place), 读取有疑问 says 去看这一行 / 逐个看; the right button is as it was", async () => {
  const seen = new Set();
  for (const file of JUMP_FILES) {
    for (const language of ["zh", "en"]) {
      const scope = await importRepoFile(file, { language });
      const cards = JSON.parse(scope.evaluate("JSON.stringify(buildCheckupCards().map((card) => [card.kind, card.action.type, card.action.label, state.checkupSummary.kinds.find((item) => item.kind === card.kind).cells.length]))"));
      for (const [kind, type, label, cells] of cards) {
        const rowKind = kind === "suspectedTotal" || kind === "duplicateRows";
        const words = kind === "parseWarnings"
          ? (cells === 1 ? ["去看这一行", "View this row"] : ["逐个看", "View one by one"])
          : cells === 1 ? (rowKind ? ["去看这一行", "View this row"] : ["去改这一格", "Fix this cell"]) : ["逐个改", "Fix one by one"];
        const left = words[language === "zh" ? 0 : 1];
        seen.add(words[0]);
        const name = scope.evaluate(`Lpick(CHECKUP_KIND_NAMES.${kind})`);
        const aria = language === "zh" ? `${left}：${name}` : `${left}: ${name}`;
        const buttons = v411CardButtons(scope, kind);
        if (type === "view") {
          // The card's own action was 查看: it is the left button now, the only one.
          assert.deepEqual(buttons, [["checkup-action", "view", kind, aria, left]], `${file} ${language} ${kind}`);
        } else {
          assert.deepEqual(buttons[0], ["checkup-open-data", "open", kind, aria, left], `${file} ${language} ${kind}`);
          // The right button: its words of v4.0.0 (this commit does not change it).
          assert.deepEqual(buttons[1].slice(0, 3).concat(buttons[1][4]), ["checkup-action", type, kind, label], `${file} ${language} ${kind}`);
          assert.ok(!["逐个改", "Fix one by one"].includes(label));
        }
      }
    }
  }
  // The files have all four words (a card of one cell, of one row, of many; 读取有疑问 of one row).
  assert.deepEqual([...seen].sort(), ["去改这一格", "去看这一行", "逐个改", "逐个看"].sort().filter((word) => seen.has(word)));
  ["去改这一格", "去看这一行", "逐个改"].forEach((word) => assert.ok(seen.has(word), word));
  // 读取有疑问 with more than one row.
  const many = await importCsvFile("名,额,备注\r\nA,1,x\r\nB\r\nC\r\nD,4,x\r\nE,5,y\r\n", "two.csv");
  assert.equal(v411CardButtons(many, "parseWarnings")[0][4], "逐个看");
});

test("v4.1.0 ①: every other finding ends in a blue 去处理 (去核对 for the ones worth checking)", async () => {
  const seen = new Map();
  for (const file of ["tests/fixtures/checkup/messy.csv", "tests/fixtures/checkup/messy-en.csv", "examples/sample-orders.csv", "tests/fixtures/field-inference-edge-cases.csv", "tests/fixtures/stage3/分区小计表.csv"]) {
    for (const language of ["zh", "en"]) {
      const scope = await importRepoFile(file, { language });
      const kinds = JSON.parse(scope.evaluate("JSON.stringify((state.checkupOthers || []).map((item) => item.kind))"));
      const html = checkupHtml(scope, "checkupOthersList");
      const items = [...html.matchAll(/<button type="button" class="checkup-finding" data-checkup-finding="(\d+)">(.*?)<\/button>/g)];
      assert.equal(items.length, kinds.length, file);
      items.forEach(([, position, inner]) => {
        const kind = kinds[Number(position)];
        const tag = scope.evaluate(`CHECKUP_FINDING_TAG_OF.${kind}`);
        const go = tag === "check" ? ["去核对", "Check"] : ["去处理", "Fix"];
        assert.match(inner, /<span class="checkup-finding-tag">[^<]*<\/span><span class="checkup-finding-go">([^<]*)<\/span>$/);
        assert.equal(inner.match(/<span class="checkup-finding-go">([^<]*)<\/span>$/)[1], go[language === "zh" ? 0 : 1], `${file} ${kind}`);
        seen.set(kind, go[0]);
      });
    }
  }
  assert.ok([...seen.values()].includes("去核对") && [...seen.values()].includes("去处理"), JSON.stringify([...seen]));
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(cssRule(css, ".checkup-finding-go"), /color: var\(--primary\);/);
  // The chevron is after the blue word now, not after the gray one.
  assert.match(css, /\n\.checkup-finding-go::after \{/);
  assert.doesNotMatch(css, /\n\.checkup-finding-tag::after \{/);
});
