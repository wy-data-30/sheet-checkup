// 刷新：一个“算”（computeAnalysis()）、一个“画”（drawAnalysis()），和 state 的四组。
// 每条都走“导入 → 操作 → 看结果”；这里不比具体的数，只看有没有漏算、漏画、漏清。
const { test, assert, fs, path, importCsvFile, importRepoFile, putWorkbookFile, v403 } = require("./helpers.cjs");

const FILES = [
  "tests/fixtures/examples/orders-2025.csv", "tests/fixtures/checkup/messy.csv", "tests/fixtures/stage3/公式错误.xlsx",
  "tests/fixtures/stage3/分区小计表.csv", "tests/fixtures/stage3/写法不一致.csv"
];
// What a user can do to the analysis, in an order where each step stands on the ones before it. A step with nothing to
// do on a table does nothing there.
const STEPS = [
  ["a total kept", 'keepPlaces("suspectedTotal")'],
  ["a spelling kept", 'keepPlaces("placeholder")'],
  ["the first card kept", "state.checkupSummary.kinds.length && keepPlaces(state.checkupSummary.kinds[0].kind)"],
  ["a jump bar open", "state.checkupSummary.kinds.length && openDataJump({ cardKind: state.checkupSummary.kinds[0].kind })"],
  ["only rows with a problem", "!state.dataView && toggleDataView()"],
  ["two cells changed", 'applyTableStep({ kind: "cells", cells: [{ index: 0, field: state.fields[0], value: "x" }, { index: 2, field: state.fields.at(-1), value: "" }] })'],
  ["a row deleted", 'applyTableStep({ kind: "deleteRows", rows: [1] })'],
  ["a column read another way", 'changeFieldType(state.fields[1], state.profiles[1].typeKey === "category" ? "id" : "category")'],
  ["a column removed", 'applyTableStep({ kind: "dropField", field: state.fields[2] })'],
  ["undone", "undoTableStep()"],
  ["undone again", "undoTableStep()"],
  ["redone", "redoTableStep()"],
  ["a total asked about again", 'remindPlaces("suspectedTotal")'],
  ["a spelling asked about again", 'remindPlaces("placeholder")'],
  ["all detected types", "restoreAutomaticFieldTypes()"],
  ["the other language", "switchInterfaceLanguage()"]
];
const GROUPS = { source: "createSourceState", change: "createChangeState", result: "createResultState", view: "createViewState" };
const groupKeys = (scope, name) => v403(scope, `Object.keys(${GROUPS[name]}())`);

// Every field of state as text, by name. Maps, Sets and dates are written out; a row is written with its cells.
const PLAIN = `(() => {
  const open = new Set();
  const plain = (value) => {
    if (typeof value === "number" && !Number.isFinite(value)) return String(value);
    if (typeof value === "function" || value instanceof RegExp || value instanceof WeakMap) return "(not compared)";
    if (value === undefined) return "(undefined)";
    if (value === null || typeof value !== "object") return value;
    if (value instanceof Date) return "(a date)";
    if (open.has(value)) return "(itself)";
    open.add(value);
    const text = value instanceof Map ? { map: [...value].map(([key, item]) => [plain(key), plain(item)]) }
      : value instanceof Set ? { set: [...value].map(plain) }
        : Array.isArray(value) ? value.map(plain) : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
    open.delete(value);
    return text;
  };
  return () => Object.fromEntries(Object.keys(state).map((key) => [key, JSON.stringify(plain(state[key]))]));
})()`;
const withFields = (scope) => {
  scope.evaluate(`globalThis.__fields = ${PLAIN}`);
  return () => v403(scope, "__fields()");
};
const changed = (before, after) => Object.keys(after).filter((key) => before[key] !== after[key]).sort();
const pageOf = (scope) => Object.fromEntries([...scope.elements].map(([id, element]) => [id, JSON.stringify([element.innerHTML, element.textContent, element.disabled, element.classList.contains("hidden")])]));

// Made when first read and dropped by the next calculation: a second calculation empties them, no figure differs.
const READ_LATER = ["qualityLayerCache", "repeatedRowIndexes", "repeatedRowSource", "statisticsReads"];

test("v4.4.1 one calculation: after any step, everything calculated and drawn again from the start is what the step left", async () => {
  for (const file of FILES) {
    const scope = await importRepoFile(file);
    const fields = withFields(scope);
    for (const [name, code] of [["the import", "0"], ...STEPS]) {
      scope.evaluate(code);
      const before = fields();
      scope.evaluate('computeAnalysis("table")');
      const differs = changed(before, fields()).filter((key) => !READ_LATER.includes(key));
      // An open bar's places and position; its words are made when drawn.
      if (differs.includes("dataJump")) {
        const place = (text) => { const jump = JSON.parse(text); return JSON.stringify([jump.items, jump.columns, jump.position, jump.marks]); };
        assert.equal(place(fields().dataJump), place(before.dataJump), `${file}: ${name}: the bar`);
        differs.splice(differs.indexOf("dataJump"), 1);
      }
      assert.deepEqual(differs, [], `${file}: ${name}: a refresh path left something old`);
      const page = pageOf(scope);
      scope.evaluate("drawAnalysis()");
      assert.deepEqual(changed(page, pageOf(scope)), [], `${file}: ${name}: something was not drawn`);
    }
  }
});

test("v4.4.1 one calculation: it writes the results, the listed rows and the bar's places, and draws nothing; the drawing changes no data", async () => {
  // What the drawing itself may write besides the view: figures read when first needed.
  const drawn = new Set(["cleanedRowCount", "csvQuotedCount", "leadingZeroFields", "repeatedRowIndexes", "repeatedRowSource", "statisticsReads"]);
  for (const file of FILES) {
    const scope = await importRepoFile(file);
    const fields = withFields(scope);
    const results = new Set(groupKeys(scope, "result"));
    const view = new Set(groupKeys(scope, "view"));
    scope.evaluate('showModule("statisticsSection")');
    for (const [name, code] of STEPS) {
      scope.evaluate(code);
      for (const start of ["table", "types", "counted", "kept"]) {
        const before = fields();
        const page = pageOf(scope);
        scope.evaluate(`computeAnalysis("${start}")`);
        assert.deepEqual(changed(before, fields()).filter((key) => !results.has(key) && !["dataView", "dataJump"].includes(key)), [], `${file}: ${name}: ${start} wrote`);
        assert.deepEqual(changed(page, pageOf(scope)), [], `${file}: ${name}: ${start} drew`);
      }
      const before = fields();
      scope.evaluate("drawAnalysis()");
      assert.deepEqual(changed(before, fields()).filter((key) => !view.has(key) && !drawn.has(key)), [], `${file}: ${name}: the drawing wrote`);
    }
  }
  const scope = await importCsvFile("a,b\n1,2\n3,4\n");
  assert.throws(() => scope.evaluate('computeAnalysis("rows")'), /unknown start/);
});

test("v4.4.1 one drawing: the parts are drawn in this order; the page scrolls and the menus are placed by it", async () => {
  // Changed on purpose only after looking at it in a browser, narrow and low windows too: no figure shows a wrong order.
  const code = fs.readFileSync(path.join(__dirname, "..", "app", "shell.js"), "utf8").replace(/\r\n/g, "\n");
  const body = code.slice(code.indexOf("function drawAnalysis("), code.indexOf("\n}\n", code.indexOf("function drawAnalysis(")));
  const drawn = body.split("\n").slice(1).filter((line) => !/^\s*\/\//.test(line)).join("\n").match(/\b(?:render|redraw|update)\w+(?=\(\))|!numbers/g);
  assert.deepEqual(drawn, [
    "renderHeaderHint", "renderCheckup", "renderAnalysisScope", "renderDataBatch", "renderDataHowTo", "renderDataArea", "renderDataJump",
    "renderDataRecheck", "renderSidebar", "!numbers", "redrawStatistics", "updateExportButtons"
  ]);
});

test("v4.4.1 one drawing: a panel still good is drawn before the table; one the change ends, only after the table began", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv");
  scope.evaluate("globalThis.__drawn = []");
  for (const name of ["renderDataBatch", "renderDataArea"]) scope.evaluate(`{ const real = ${name}; ${name} = (...given) => { __drawn.push("${name}"); return real(...given); }; }`);
  const calls = (code) => { scope.evaluate("__drawn.length = 0"); scope.evaluate(code); return v403(scope, "__drawn"); };
  const open = () => { scope.evaluate('openDataBatch("placeholder", { module: "overviewSection", kind: "placeholder" })'); assert.ok(scope.evaluate("state.dataBatch.count")); };
  const hidden = () => scope.elements.get("dataBatch").classList.contains("hidden");
  open();
  assert.deepEqual(calls("switchInterfaceLanguage()").slice(0, 2), ["renderDataBatch", "renderDataArea"]);
  assert.equal(hidden(), false, "a language switch keeps it");
  assert.equal(calls("applyDataBatch()")[0], "renderDataArea");
  assert.equal(hidden(), true, "改 closes it");
  scope.evaluate("undoTableStep()");
  open();
  assert.equal(calls('applyTableStep({ kind: "cells", cells: [{ index: 0, field: state.fields[0], value: "x" }] })')[0], "renderDataArea");
  assert.deepEqual([hidden(), scope.evaluate("state.dataBatch")], [true, null], "a change closes it");
});

test("v4.4.1 what follows a change: the sentence about a file exported before goes when a number may have changed, and only then", async () => {
  const scope = await importRepoFile("tests/fixtures/examples/orders-2025.csv");
  const said = () => scope.elements.get("cleanedExportStatus").textContent;
  const paths = [
    ["a cell changed", 'applyTableStep({ kind: "cells", cells: [{ index: 0, field: state.fields[3], value: "x" }] })', false],
    ["undone", "undoTableStep()", false], ["redone", "redoTableStep()", false],
    ["a column read another way", 'changeFieldType(state.fields[3], "id")', false],
    ["a total kept", 'keepPlaces("suspectedTotal")', false], ["a total asked about again", 'remindPlaces("suspectedTotal")', false],
    ["another kind kept", 'keepPlaces("placeholder")', true], ["another kind asked about again", 'remindPlaces("placeholder")', true]
  ];
  for (const [name, code, stays] of paths) {
    scope.evaluate('setExportStatus("cleaned", () => "Saved")');
    assert.equal(said(), "Saved", name);
    assert.ok(scope.evaluate(code), name);
    assert.equal(said(), stays ? "Saved" : "", name);
  }
});

test("v4.4.1 what follows a change: 不用改 of a kind that changes no number leaves the statistics cards as they are", async () => {
  const scope = await importRepoFile("tests/fixtures/examples/orders-2025.csv");
  scope.evaluate('showModule("statisticsSection")');
  scope.evaluate('showModule("overviewSection")');
  const cards = scope.elements.get("statisticsCards").innerHTML;
  const reads = v403(scope, "state.statisticsReads.size");
  const done = scope.evaluate("state.analysisCompletedAt");
  assert.ok(cards && reads);
  for (const code of ['keepPlaces("placeholder")', 'remindPlaces("placeholder")']) {
    assert.ok(scope.evaluate(code));
    assert.deepEqual([scope.elements.get("statisticsCards").innerHTML === cards, v403(scope, "[state.statisticsStale, state.statisticsReads.size]"), scope.evaluate("state.analysisCompletedAt") === done], [true, [false, reads], true], code);
  }
  assert.ok(scope.evaluate('keepPlaces("suspectedTotal")'));
  assert.deepEqual([scope.elements.get("statisticsCards").innerHTML, v403(scope, "[state.statisticsStale, state.statisticsReads.size]")], ["", [true, 0]]);
});

test("v4.4.1 what follows a change: a calculation that stops halfway leaves nothing to export a report from", async () => {
  const scope = await importRepoFile("tests/fixtures/examples/orders-2025.csv");
  assert.equal(scope.evaluate("canExportReport()"), true);
  scope.evaluate('const __real = buildCategoryStats; buildCategoryStats = () => { throw new Error("stopped"); }');
  assert.throws(() => scope.evaluate('changeFieldType(state.fields[3], "id")'), /stopped/);
  assert.equal(scope.evaluate("canExportReport()"), false);
  scope.evaluate("buildCategoryStats = __real; undefined");
  scope.evaluate('computeAnalysis("table")');
  assert.equal(scope.evaluate("canExportReport()"), true);
});

test("v4.4.1 the four groups of state: a field is in one group, and none is made up outside them", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv");
  for (const [, code] of STEPS) scope.evaluate(code);
  const listed = Object.keys(GROUPS).flatMap((name) => groupKeys(scope, name));
  assert.equal(new Set(listed).size, listed.length, "a field in two groups");
  // The two of the import under way are in no group.
  assert.deepEqual(v403(scope, "Object.keys(state)").sort(), [...listed, "activeFileReader", "activeImportId"].sort());
});

test("v4.4.1 the four groups of state: another file starts from every field as defined, whatever was open", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv");
  const fields = withFields(scope);
  scope.evaluate("globalThis.__defined = createAnalysisState()");
  const defined = JSON.parse(scope.evaluate(`(() => { const real = { ...state }; Object.assign(state, __defined); const text = JSON.stringify(__fields()); Object.assign(state, real); return text; })()`));
  for (const [, code] of STEPS) scope.evaluate(code);
  for (const code of ["openExportPanel()", 'openFieldTypeMenu(state.fields[0], "sidebar")', "selectDataCell(3, 1)", 'state.openFindings.set("blanks", "all")', 'state.exportFormat = "csv"', 'showModule("statisticsSection")']) scope.evaluate(code);
  // On a phone, 怎么操作 is a sheet and the rest of the page waits under it.
  scope.evaluate("globalThis.__under = { inert: true }; state.dataHowToSheet = { inerted: [__under] }");
  assert.ok(changed(defined, fields()).length > 50);
  scope.evaluate("resetAnalysisState()");
  assert.equal(scope.evaluate("__under.inert"), false, "what the sheet made inert");
  assert.deepEqual(changed(defined, fields()).filter((key) => !["activeFileReader", "activeImportId"].includes(key)), []);
});

test("v4.4.1 the four groups of state: a table opened after another is the same as in a page just opened", async () => {
  const next = "写法不一致.csv";
  const fresh = await importRepoFile(`tests/fixtures/stage3/${next}`);
  const used = await importRepoFile("tests/fixtures/checkup/messy.csv");
  for (const [, code] of STEPS) used.evaluate(code);
  // The steps end in the other language.
  used.evaluate("switchInterfaceLanguage()");
  putWorkbookFile(used, fs.readFileSync(path.join(__dirname, "fixtures", "stage3", next)), next);
  await used.evaluate("parseDataFile(__workbookFile)");
  const [first, then] = [fresh, used].map((scope) => withFields(scope)());
  assert.deepEqual(changed(first, then).filter((key) => key !== "activeImportId"), []);
});
