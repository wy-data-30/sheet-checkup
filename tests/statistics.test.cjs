// 统计页和改类型。
const {
  test, assert, path, createScriptContext, fs, indexHtmlSource, put, openStatistics, statisticsCard, statisticsText,
  readExampleCsv, commitRows, reportOf, importStage3Fixture, importCsvFile, commitColumns, repoFile, typeNotice,
  textOf, htmlText, isHidden, i18nGuard, switchLanguage, importRepoFile, v403Open, v403, v404Change, v407Open,
  v407Frame, v423Card, v42rSample, V42R_DELETE_6
} = require("./helpers.cjs");


// v2.6.1: numericStats and qualityNumericStats share one array while no row is filtered out.

const STATS_REUSE_COLUMNS = {
  类别: ["甲", "乙", "甲", "乙", "甲", "乙"],
  金额: ["10", "1000", "30", "40", "50", "20"],
  数量: ["1", "2", "3", "4", "5", "6"]
};

function statsJson(scope, expression) {
  return JSON.parse(scope.evaluate(`JSON.stringify(${expression}) ?? "null"`));
}

// Wraps global functions of the scripts with call counters while action() runs.
function countStatsCalls(scope, names, action) {
  const counts = Object.fromEntries(names.map((name) => [name, 0]));
  names.forEach((name) => {
    const original = scope.context[name];
    scope.context[name] = function counted(...args) { counts[name] += 1; return original.apply(this, args); };
  });
  action();
  return counts;
}

test("field configuration rebuilds both statistics", () => {
  const scope = commitColumns(STATS_REUSE_COLUMNS);
  scope.evaluate('changeFieldType("金额", "ignore")');
  assert.deepEqual(statsJson(scope, "state.numericStats.map((item) => item.field)"), ["数量"]);
  assert.deepEqual(statsJson(scope, "state.qualityNumericStats.map((item) => item.field)"), ["数量"]);
  assert.deepEqual(statsJson(scope, "state.numericStats"), statsJson(scope, "buildNumericStats(state.rows)"));
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual(statsJson(scope, "state.numericStats.map((item) => item.field)"), ["金额", "数量"]);
  assert.deepEqual(statsJson(scope, "state.numericStats"), statsJson(scope, "state.qualityNumericStats"));
});

// Guards for the speed-up itself: they pin how often the statistics are built, not what they say.
test("importing and field configuration build the numeric statistics once", () => {
  const scope = createScriptContext();
  const fields = Object.keys(STATS_REUSE_COLUMNS);
  const rows = STATS_REUSE_COLUMNS.类别.map((_, index) => Object.fromEntries(fields.map((field) => [field, STATS_REUSE_COLUMNS[field][index]])));
  put(scope.context, "__fields", fields);
  put(scope.context, "__rows", rows);
  const commit = countStatsCalls(scope, ["buildNumericStats"], () => scope.evaluate('commitTabularData(__fields, __rows, "count.csv", beginImport())'));
  assert.equal(commit.buildNumericStats, 1);
  const rebuild = countStatsCalls(scope, ["buildNumericStats"], () => scope.evaluate('changeFieldType("数量", "ignore")'));
  assert.equal(rebuild.buildNumericStats, 1);
});

test("the statistics table takes the median from its sorted values instead of sorting again", () => {
  const scope = commitColumns(STATS_REUSE_COLUMNS);
  const calls = countStatsCalls(scope, ["median"], () => scope.evaluate("buildNumericStats(state.rows)"));
  assert.equal(calls.median, 0);
});

test("v3.0.0 statistics: each value of a text card has a bar as long as its share and its whole text as a tooltip; so has the column's name", async () => {
  const orders = await importCsvFile(readExampleCsv("sample-orders.csv"), "sample-orders.csv");
  const html = statisticsCard(orders, "地区");
  const rows = [...html.matchAll(/<li><span class="statistics-value" title="([^"]*)">([^<]*)<\/span><span class="statistics-share" aria-hidden="true"><span style="width: ([\d.]+)%"><\/span><\/span><strong>([^<]*)<\/strong><span>([^<]*)<\/span><\/li>/g)];
  assert.ok(rows.length > 0);
  rows.forEach(([, title, name, width, , percent]) => {
    assert.equal(title, name);
    assert.equal(`${Number(width).toFixed(1)}%`, percent, width);
  });
  assert.match(html, /<h3 id="statisticsColumn2" title="地区">地区<\/h3>/);
});

// ---- v4.2.0 ②: how a column is read changes in one click ----

// A total (row 8) of 数量 and 金额, a repeated row (row 3), one cell of 金额 no number.
const V422_TABLE = "名称,数量,金额\n甲,1,10\n甲,1,10\n乙,2,20\n丙,3,30\n丁,4,40\n戊,5,50\n合计,16,160\n";
const v422Type = (scope, field) => scope.evaluate(`getFieldProfile("${field}").typeKey`);
// Everything that counts rows, and the cleaned table as it is written.
const v422State = (scope) => v403(scope, "[state.excludedRows, getIncludedRows().length, state.numericStats, state.categoryStats, state.qualityNumericStats, state.duplicateRows, state.checkupSummary, state.suspectedTotals, buildCleanedTable().rows]");
const v422Back = (scope) => {
  put(scope.context, "__back", { target: { closest: (selector) => (selector === "button[data-type-back]" ? {} : null) } });
  return scope.evaluate("handleFieldTypeBackClick(__back)");
};
// A choice in the menu, as a click on one of its items.
const v422Choose = (scope, field, typeKey, place = "sidebar") => {
  assert.equal(scope.evaluate(`openFieldTypeMenu(${JSON.stringify(field)}, ${JSON.stringify(place)})`), true);
  put(scope.context, "__item", { target: { closest: (selector) => (selector === "button[data-type-key]" ? { dataset: { typeKey } } : null) } });
  return scope.evaluate("handleFieldTypeMenuClick(__item)");
};

test("v4.2.0 ② (spec 3.3): a total left out, its column read as text and back: the same rows left out, figures and cleaned table, by 改回……, by the menu, and with undo and redo between", async () => {
  for (const way of ["back", "menu", "undo"]) {
    const scope = await importCsvFile(V422_TABLE, "t.csv");
    scope.evaluate('setRowExclusion("suspectedTotal", true); setRowExclusion("duplicateRows", true)');
    const before = v422State(scope);
    assert.deepEqual([before[0].suspectedTotal, before[1]], [[6], 5], way);
    for (const field of ["数量", "金额"]) assert.equal(v422Choose(scope, field, "category"), true);
    // No column adds up: the row is no total any more and counts.
    assert.deepEqual([v403(scope, "state.excludedRows.suspectedTotal"), v403(scope, "state.suspectedTotals.length"), v403(scope, "getIncludedRows().length")], [[], 0, 6], way);
    assert.match(typeNotice(scope), /「金额」改成按文字读了，已经重新检查。/);
    if (way === "undo") {
      scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 3, field: "名称", value: "x" }] }); undoTableStep(); redoTableStep(); undoTableStep()');
      assert.deepEqual([v422Type(scope, "金额"), v422Type(scope, "数量")], ["category", "category"], way);
    }
    if (way === "back") {
      assert.equal(v422Back(scope), true);
      assert.equal(v422Type(scope, "金额"), "numeric");
      assert.match(typeNotice(scope), /又被认作疑似合计行，你之前选了不计入，所以没有计入分析/);
      scope.evaluate('changeFieldType("数量", "numeric")');
    } else for (const field of ["数量", "金额"]) assert.equal(v422Choose(scope, field, "numeric"), true);
    assert.deepEqual(v422State(scope), before, way);
    assert.deepEqual(v403(scope, "state.manualFieldTypes"), {}, way);
  }
});

test("v4.2.0 ② (spec 3.1): the open cell is finished first, an open panel closes, the same type does nothing, a removed or unknown column or type is refused, Ctrl+Z leaves the type", async () => {
  const scope = await v403Open("a,b,c\n1,x,5\n2,y,6\n3,z,7\n4,w,8\n", [0, 0]);
  scope.evaluate('startDataCellEdit(0, 0); dom.dataCellEditor.value = "91"; dom.dataCellInput.value = "91"');
  assert.equal(scope.evaluate("Boolean(state.dataCellEdit)"), true);
  assert.equal(scope.evaluate('changeFieldType("a", "category")'), true);
  // The cell was written before the check: its value counts in the column's figures.
  assert.deepEqual(v403(scope, '[state.dataCellEdit, state.rows[0].a, getFieldProfile("a").typeKey, countTableChanges()]'), [null, "91", "category", 1]);
  // Ctrl+Z takes the cell back, not the type; the changes count the cell alone.
  scope.evaluate("undoTableStep()");
  assert.deepEqual(v403(scope, '[state.rows[0].a, getFieldProfile("a").typeKey, countTableChanges()]'), ["1", "category", 0]);
  // A panel opened on the old types closes.
  assert.equal(scope.evaluate('openDataBatch("replace", { module: "dataSection" })'), true);
  assert.equal(scope.evaluate("Boolean(state.dataBatch)"), true);
  // The same type: nothing at all happens, the panel stays.
  scope.evaluate('globalThis.__profiles = state.profiles; globalThis.__done = state.analysisCompletedAt; globalThis.__notice = state.fieldTypeNotice');
  assert.equal(scope.evaluate('changeFieldType("a", "category")'), false);
  assert.deepEqual(v403(scope, "[Boolean(state.dataBatch), state.profiles === __profiles, state.analysisCompletedAt === __done, state.fieldTypeNotice === __notice]"), [true, true, true, true]);
  for (const code of ['changeFieldType("没有", "id")', 'changeFieldType("a", "text")', 'changeFieldType("a", "toString")']) assert.equal(scope.evaluate(code), false, code);
  assert.equal(scope.evaluate("Boolean(state.dataBatch)"), true);
  assert.equal(scope.evaluate('changeFieldType("a", "id")'), true);
  assert.equal(scope.evaluate("state.dataBatch"), null);
  // A removed column.
  scope.evaluate('applyTableStep({ kind: "dropField", field: "c" })');
  const before = v403(scope, '[getFieldProfile("c"), state.manualFieldTypes]');
  assert.deepEqual([scope.evaluate('changeFieldType("c", "category")'), scope.evaluate('openFieldTypeMenu("c")'), scope.evaluate("state.fieldTypeMenu")], [false, false, null]);
  assert.deepEqual(v403(scope, '[getFieldProfile("c"), state.manualFieldTypes]'), before);
});

// Changes wait: the press starts the check, then is judged again and done, in one click (decision 3).
test("v4.2.0 ② (decision 3): while changes wait, a type change checks them first and is then made, from the sidebar and from the column menu", async () => {
  for (const place of ["sidebar", "data"]) {
    const scope = await v407Open();
    scope.evaluate(v404Change([{ index: 2, field: "a", value: "w" }]));
    v422Choose(scope, "a", "category", place);
    assert.deepEqual(v403(scope, '[Boolean(state.recheckPending), state.recheckRunning === state.recheckPending, getFieldProfile("a").typeKey, state.fieldTypeNotice]'), [true, true, "numeric", null], place);
    await v407Frame();
    assert.deepEqual(v403(scope, '[state.recheckPending, state.rows[2].a, getFieldProfile("a").typeKey, state.manualFieldTypes, state.fieldTypeNotice.place]'), [null, "w", "category", { a: "category" }, place]);
    // Carried out: nothing asks to press again.
    assert.equal(scope.evaluate("dom.dataRecheckMessage.textContent"), "", place);
  }
});

test("v4.2.0 ② (decision 3): while changes wait, 改回…… goes back to the type from before the change", async () => {
  const scope = await v407Open();
  scope.evaluate('changeFieldType("a", "id")');
  scope.evaluate(v404Change([{ index: 2, field: "b", value: "w" }]));
  v422Back(scope);
  assert.equal(v422Type(scope, "a"), "id");
  await v407Frame();
  assert.deepEqual(v403(scope, '[state.recheckPending, state.rows[2].b, getFieldProfile("a").typeKey, state.manualFieldTypes]'), [null, "w", "numeric", {}]);
  assert.match(typeNotice(scope), /「a」改成按数字读了，已经重新检查。 ?改回编号/);
});

test("v4.2.0 ② (decision 3): while changes wait, 全部恢复 gives every column its detected type after the check", async () => {
  const scope = await v407Open();
  scope.evaluate('changeFieldType("a", "id"); changeFieldType("b", "ignore")');
  assert.deepEqual([isHidden(scope, "sidebarTypesRow"), textOf(scope, "sidebarTypesValue")], [false, "2 列"]);
  scope.evaluate(v404Change([{ index: 2, field: "b", value: "w" }]));
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual([v422Type(scope, "a"), v422Type(scope, "b")], ["id", "ignore"]);
  await v407Frame();
  assert.deepEqual(v403(scope, '[state.recheckPending, state.rows[2].b, getFieldProfile("a").typeKey, getFieldProfile("b").typeKey, state.manualFieldTypes]'), [null, "w", "numeric", "category", {}]);
  assert.equal(isHidden(scope, "sidebarTypesRow"), true);
  assert.equal(typeNotice(scope), "2 列改回了自动认出来的类型，已经重新检查。");
});

test("v4.2.0 ② (decision 3): after the check the change is judged from the start: read that way already, or the column removed, nothing is done; 改回…… names the type the check found", async () => {
  // Detected again by the check: a is text once its cells are words, so “as text” has nothing to do.
  const words = [0, 1, 2, 3, 4].map((index) => ({ index, field: "a", value: "w" + index }));
  const same = await v407Open();
  same.evaluate(v404Change(words));
  same.evaluate('changeFieldType("a", "category")');
  await v407Frame();
  assert.deepEqual(v403(same, '[state.recheckPending, getFieldProfile("a").typeKey, state.manualFieldTypes, state.fieldTypeNotice]'), [null, "category", {}, null]);
  // The same check before another type: 改回…… is the type the check gave (text), not the number it was when pressed.
  const other = await v407Open();
  other.evaluate(v404Change(words));
  assert.equal(v422Type(other, "a"), "numeric");
  other.evaluate('changeFieldType("a", "id")');
  await v407Frame();
  assert.deepEqual(v403(other, '[getFieldProfile("a").typeKey, state.fieldTypeNotice.from]'), ["id", "category"]);
  assert.match(typeNotice(other), /改回文字$/);
  // Removed while the check was on its way.
  const gone = await v407Open();
  gone.evaluate(v404Change([{ index: 2, field: "b", value: "w" }]));
  gone.evaluate('globalThis.__recheck = recheckPendingChanges; recheckPendingChanges = function () { const done = __recheck.call(this); recheckPendingChanges = __recheck; shouldBatchEdits = () => false; applyTableStep({ kind: "dropField", field: "a" }); return done; }; changeFieldType("a", "id")');
  await v407Frame();
  assert.deepEqual(v403(gone, '[isFieldDropped("a"), state.manualFieldTypes, state.fieldTypeNotice]'), [true, {}, null]);
});

test("v4.2.0 ② (decision 3): another file while the check is on its way: the change, 改回…… and 全部恢复 are void", async () => {
  for (const way of ["change", "back", "all"]) {
    const scope = await v407Open();
    if (way !== "change") scope.evaluate('changeFieldType("a", "id")');
    scope.evaluate(v404Change([{ index: 2, field: "b", value: "w" }]));
    if (way === "change") scope.evaluate('changeFieldType("a", "id")');
    if (way === "back") v422Back(scope);
    if (way === "all") scope.evaluate("restoreAutomaticFieldTypes()");
    assert.equal(scope.evaluate("Boolean(state.recheckRunning)"), true, way);
    // The same column names, so a change carried over would show.
    commitRows(scope, ["a", "b"], Array.from({ length: 6 }, (_, i) => ({ a: String(i + 1), b: "v" + (i % 2) })), "another.csv");
    scope.evaluate('changeFieldType("b", "id")');
    const before = v403(scope, "[state.profiles, state.manualFieldTypes, state.fieldTypeNotice]");
    await v407Frame();
    assert.deepEqual(v403(scope, "[state.profiles, state.manualFieldTypes, state.fieldTypeNotice]"), before, way);
    assert.deepEqual(v403(scope, "[state.sourceFileName, state.manualFieldTypes]"), ["another.csv", { b: "id" }], way);
  }
});

test("v4.2.0 ② (spec 3.9): over 20,000 rows the sentence 正在…… comes first; another file, another change or an edit meanwhile ends it", async () => {
  const table = (rows) => "a,b\n" + Array.from({ length: rows }, (_, i) => (i + 1) + "," + (i % 7)).join("\n") + "\n";
  const at = await importCsvFile(table(20000), "t.csv");
  assert.equal(at.evaluate('changeFieldType("b", "category")'), true);
  assert.equal(v422Type(at, "b"), "category");
  // Another file with a column of that name, read that way: the sentence of the last file is gone.
  commitRows(at, ["b"], Array.from({ length: 6 }, (_, i) => ({ b: "v" + (i % 3) })), "another.csv");
  assert.deepEqual([v422Type(at, "b"), typeNotice(at)], ["category", ""]);
  const open = async () => { const scope = await importCsvFile(table(20001), "t.csv"); assert.equal(scope.evaluate('changeFieldType("b", "category")'), true); return scope; };
  const scope = await open();
  assert.deepEqual([v422Type(scope, "b"), typeNotice(scope)], ["numeric", "正在按文字重新检查「b」……"]);
  switchLanguage(scope, "en");
  assert.equal(typeNotice(scope), "Checking “b” again as Text…");
  switchLanguage(scope, "zh");
  // Pressed again before it is done: the last one is made.
  assert.equal(scope.evaluate('changeFieldType("b", "id")'), true);
  await v407Frame();
  assert.deepEqual(v403(scope, '[getFieldProfile("b").typeKey, state.fieldTypeNotice.from, state.manualFieldTypes, state.fieldTypeRun]'), ["id", "numeric", { b: "id" }, null]);
  // An open panel closes at once, before the frame.
  scope.evaluate('openDataBatch("replace", { module: "dataSection" })');
  assert.equal(scope.evaluate("Boolean(state.dataBatch)"), true);
  scope.evaluate('changeFieldType("b", "numeric")');
  assert.deepEqual(v403(scope, '[Boolean(state.dataBatch), Boolean(state.fieldTypeRun)]'), [false, true]);
  await v407Frame();
  // Another file.
  const file = await open();
  commitRows(file, ["b"], Array.from({ length: 6 }, (_, i) => ({ b: String(i % 3) })), "another.csv");
  await v407Frame();
  assert.deepEqual([v422Type(file, "b"), v403(file, "state.manualFieldTypes"), typeNotice(file)], ["numeric", {}, ""]);
  // The table changed meanwhile.
  const edited = await open();
  edited.evaluate('shouldBatchEdits = () => false; applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "9" }] })');
  await v407Frame();
  assert.deepEqual([v422Type(edited, "b"), v403(edited, "state.manualFieldTypes"), typeNotice(edited)], ["numeric", {}, ""]);
});

// The menu's items as the page has them: built from what is drawn, each with its own focus.
function v422Items(scope) {
  scope.evaluate(`globalThis.__at = null; globalThis.__from = null;
    dom.fieldTypeItems.querySelectorAll = () => { if (__from !== dom.fieldTypeItems.innerHTML) { __from = dom.fieldTypeItems.innerHTML; globalThis.__made = [...__from.matchAll(/aria-checked="(\\w+)" data-type-key="(\\w+)"/g)].map(([, checked, key]) => ({ key, dataset: { typeKey: key }, getAttribute: (name) => (name === "aria-checked" ? checked : null), focus() { __at = key; } })); } return __made; };
    globalThis.__square = { focus() { __at = "square"; }, setAttribute(name, value) { this[name] = value; } };
    dom.sidebarFieldList.querySelector = (selector) => (/button\\[data-type-column=/.test(selector) ? __square : null)`);
}

test("v4.2.0 ② (spec 3.4, 3.5): the menu: five types with what each does, the detected one, how many cells a type cannot read; its name and the columns' are text", async () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ "<b>量</b>": i === 4 ? "暂无" : String(i + 1) }));
  const scope = createScriptContext();
  commitRows(scope, ["<b>量</b>", "x"], rows.map((row, i) => ({ ...row, x: "n" + (i % 3) })), "t.csv");
  const menu = () => scope.elements.get("fieldTypeItems").innerHTML.split("</button>").slice(0, -1).map((item) => [/data-type-key="(\w+)"/.exec(item)[1], /aria-checked="(\w+)"/.exec(item)[1], item.slice(item.indexOf("field-type-name")).replace(/<\/span><span class="field-type-note">/g, "|").replace(/<[^>]+>/g, "").replace(/^field-type-name">/, "")]);
  assert.equal(scope.evaluate('openFieldTypeMenu("<b>量</b>")'), true);
  assert.equal(isHidden(scope, "fieldTypeMenu"), false);
  assert.equal(textOf(scope, "fieldTypeTitle"), "「<b>量</b>」按什么读");
  assert.equal(scope.elements.get("fieldTypeTitle").innerHTML, "");
  assert.deepEqual(menu(), [
    ["numeric", "true", "数字|算合计、平均，查偏大偏小|自动认出来的 · 1 格认不出"],
    ["date", "false", "日期|查日期写法，看起止|10 格都认不出"],
    ["category", "false", "文字|查写法不一样，数每种有几个"],
    ["id", "false", "编号|查有没有重复，不算合计"],
    ["ignore", "false", "不检查这一列|不查也不统计，导出时还在"]
  ]);
  assert.match(scope.elements.get("fieldTypeItems").innerHTML, /<span class="is-failing">10 格都认不出<\/span>/);
  // The sidebar: the name and the square's label are escaped; the sentence too.
  scope.evaluate('changeFieldType("<b>量</b>", "date")');
  const list = scope.elements.get("sidebarFieldList").innerHTML;
  assert.match(list, /aria-label="「&lt;b&gt;量&lt;\/b&gt;」按日期读，改">日<\/button>/);
  for (const id of ["sidebarFieldList", "sidebarTypeNotice", "fieldTypeItems"]) assert.doesNotMatch(scope.elements.get(id).innerHTML, /<b>/, id);
  assert.equal(typeNotice(scope), "「&lt;b&gt;量&lt;/b&gt;」改成按日期读了，已经重新检查。10 格都认不出。改回数字");
  scope.evaluate('changeFieldType("<b>量</b>", "numeric")');
  assert.equal(typeNotice(scope), "「&lt;b&gt;量&lt;/b&gt;」改成按数字读了，已经重新检查。1 格认不出，不算进合计和平均。改回日期");
  switchLanguage(scope, "en");
  scope.evaluate('openFieldTypeMenu("x")');
  assert.equal(textOf(scope, "fieldTypeTitle"), "Read “x” as");
  assert.deepEqual(menu().map((item) => item[2]), ["Number|Totals and averages; checks for unusual values|None of 10 cells recognized", "Date|Checks date formats; first and last|None of 10 cells recognized", "Text|Checks spellings; counts each value|Detected automatically", "ID|Checks for repeats; no totals", "Not checked|Not checked or counted; still exported"]);
  // The sentence follows the language too.
  assert.match(htmlText(scope, "sidebarTypeNotice"), /is now read as Number; the table was checked again\. 1 cell not recognized; left out of totals and averages\. +Back to Date$/);
});

test("v4.2.0 ② (spec 3.4): the menu by keyboard: the current type has the focus, ↑ ↓ Home End go round, Esc and Tab close it and give the focus back, a choice gives it to the square", async () => {
  const scope = await importCsvFile(V422_TABLE, "t.csv");
  v422Items(scope);
  const press = (key) => {
    put(scope.context, "__key", { key, prevented: 0, preventDefault() { this.prevented += 1; } });
    return scope.evaluate('__key.target = dom.fieldTypeItems.querySelectorAll().find((item) => item.key === __at) || null; [handleFieldTypeMenuKeydown(__key), __key.prevented, __at].join()');
  };
  scope.evaluate('openFieldTypeMenu("名称")');
  assert.deepEqual([scope.evaluate("__at"), scope.evaluate('__square["aria-expanded"]')], ["category", "true"]);
  assert.deepEqual(["ArrowDown", "ArrowDown", "ArrowDown", "ArrowUp", "Home", "End", "ArrowUp"].map(press), ["true,1,id", "true,1,ignore", "true,1,numeric", "true,1,ignore", "true,1,numeric", "true,1,ignore", "true,1,id"]);
  // Enter and Space are the button's own; ← closes only the menu beside the column menu.
  assert.deepEqual(["Enter", " ", "ArrowLeft"].map(press), ["false,0,id", "false,0,id", "false,0,id"]);
  for (const key of ["Escape", "Tab"]) {
    scope.evaluate('openFieldTypeMenu("名称")');
    assert.equal(press(key), "true,1,square", key);
    assert.deepEqual([scope.evaluate("state.fieldTypeMenu"), isHidden(scope, "fieldTypeMenu"), scope.evaluate('__square["aria-expanded"]'), v422Type(scope, "名称")], [null, true, "false", "category"], key);
  }
  scope.evaluate('__at = null');
  assert.equal(v422Choose(scope, "名称", "id"), true);
  assert.deepEqual([scope.evaluate("__at"), scope.evaluate("state.fieldTypeMenu"), v422Type(scope, "名称")], ["square", null, "id"]);
  // The type it has already: nothing is done, and the focus goes back all the same.
  scope.evaluate('__at = null');
  assert.equal(v422Choose(scope, "名称", "id"), false);
  assert.equal(scope.evaluate("__at"), "square");
  // Beside the column menu: ← and Esc go back to its first item, the column menu stays.
  scope.evaluate('getDataHeadCell = () => ({ focus() {}, getBoundingClientRect: () => ({ left: 0, right: 0, top: 0, bottom: 0 }) }); openDataColumnMenu(0, { focus: false }); dom.dataColumnMenuType.focus = () => { __at = "type item"; }');
  for (const key of ["ArrowLeft", "Escape"]) {
    assert.equal(scope.evaluate("toggleDataColumnType()"), true);
    assert.equal(press(key), "true,1,type item", key);
    assert.deepEqual(v403(scope, "[state.fieldTypeMenu, state.dataColumnMenu]"), [null, 0], key);
  }
});

test("v4.2.0 ② (spec 3.4) style: the menu over everything and never taller than the window, hidden when closed, a sheet at the bottom; the squares easy to hit, the menu not printed", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const rule = (selector, from = 0) => { const at = css.indexOf("\n" + selector + " {\n", from); assert.ok(at >= 0, selector); return css.slice(at, css.indexOf("}", at)); };
  assert.match(rule(".field-type-menu"), /position: fixed;[\s\S]*max-height: calc\(100vh - 16px\);\n  overflow-y: auto;/);
  // Buttons are centred by default: the shorter items start at the same place as the longest.
  assert.match(rule(".field-type-item"), /justify-content: flex-start;[\s\S]*white-space: normal;/);
  assert.match(rule("button.sidebar-type:focus-visible"), /outline-offset: -2px;/);
  assert.match(rule("#sidebarTypesRow"), /align-items: baseline;/);
  assert.match(rule(".field-type-menu.hidden,\n.field-type-backdrop[hidden]"), /display: none;/);
  assert.match(rule(".field-type-menu.is-sheet"), /bottom: 0;[\s\S]*width: 100%;[\s\S]*max-height: 85vh;/);
  assert.match(rule(".field-type-menu:not(.is-sheet) .field-type-close"), /display: none;/);
  assert.match(rule("button.sidebar-type::after"), /position: absolute;\n  inset: -5px;/);
  assert.match(css, /\n  button\.sidebar-type::after \{\n    inset: -12px -9px;\n  \}/);
  assert.match(css.slice(css.indexOf("@media print")), /\.field-type-menu,\n  \.field-type-backdrop,[^{}]*\{\n    display: none !important;/);
});

test("v4.2.0 ② (spec 3.10): the old names of the types are in no text of the page, no label and no report", async () => {
  const OLD = /数值字段|分类字段|日期字段|ID 字段|忽略字段|字段已忽略|字段配置|ID 列|[“「]忽略[”」]|\bIgnored\b|\bcolumn ignored\b|[Cc]olumn settings/;
  const files = ["parsing.js", "profiling.js", "format.js", "stats.js", "quality.js", "app.js", "edits.js", "rules.js", "importer.js", "report.js", "script.js"];
  const shown = (source) => i18nGuard.lex(source).filter((token) => ["str", "tmpl"].includes(token.type) && OLD.test(token.value)).map((token) => token.value);
  for (const file of files) assert.deepEqual(shown(repoFile(file)), [], file);
  assert.doesNotMatch(indexHtmlSource(), OLD);
  const scope = createScriptContext();
  assert.deepEqual(v403(scope, "Object.fromEntries(Object.entries(FIELD_TYPE_LABELS).map(([key, label]) => [key, [...label]]))"), { numeric: ["数字", "Number"], category: ["文字", "Text"], date: ["日期", "Date"], id: ["编号", "ID"], ignore: ["不检查", "Not checked"] });
  // Written wrong on purpose: the old name in a text is caught, in a comment it is not.
  assert.deepEqual(shown('// 数值字段\nconst a = L("数值字段", "Number columns"), b = L("编号列", "Ignored columns");'), ["数值字段", "Ignored columns"]);
  // What is drawn and written, with every type in use.
  const orders = await importCsvFile(readExampleCsv("sample-orders.csv"), "sample-orders.csv");
  orders.evaluate('changeFieldType("销售代表", "ignore")');
  const keys = v403(orders, "state.profiles.map((profile) => profile.typeKey)");
  assert.deepEqual([...new Set(keys)].sort(), ["category", "date", "id", "ignore", "numeric"]);
  for (const language of ["zh", "en"]) {
    switchLanguage(orders, language);
    const { html } = reportOf(orders);
    assert.doesNotMatch(html, OLD, language);
    assert.doesNotMatch(html, /<td>(?:数值|分类|忽略|Ignored)<\/td>/, language);
    if (language === "zh") assert.doesNotMatch(html, /<td>ID<\/td>/);
    for (const [id, element] of orders.elements) {
      assert.doesNotMatch(String(element.innerHTML) + "\n" + String(element.textContent), OLD, id);
      assert.doesNotMatch(String(element.innerHTML), /<td>\s*(?:数值|分类|忽略|Ignored)\s*<\/td>/, id);
    }
  }
});

// ---- v4.2.0 ③: one statistics page with a card per column ----

// The kinds and the amount of cards of the page, and what is under them.
const v423Columns = (scope) => [...openStatistics(scope).matchAll(/data-statistics-column="(\d+)"/g)].map((match) => Number(match[1]));
const v423Bars = (card) => [...card.matchAll(/<span class="statistics-bar( is-(?:low|high|none))?"[^>]*><span(?: style="height: ([\d.]+)%")?><\/span><\/span>/g)].map((match) => [match[1] ? match[1].trim().slice(3) : "", match[2] ? Number(match[2]) : 0]);
const v423Click = (scope, dataset) => {
  put(scope.context, "__click", { target: { closest: () => ({ dataset }) } });
  return scope.evaluate("handleStatisticsClick(__click)");
};
const v423Leave = (scope) => scope.evaluate('document.body.dataset.module = "overviewSection"');

test("v4.2.0 ③ (spec 4): the sample's cards: their order, every number of them, in both languages", async () => {
  const orders = await importCsvFile(readExampleCsv("sample-orders.csv"), "sample-orders.csv");
  const fields = v403(orders, "state.fields");
  // Numbers, dates, text, IDs; as in the table within a kind.
  assert.deepEqual(v423Columns(orders).map((column) => fields[column]), ["数量", "金额", "下单日期", "地区", "品类", "产品", "客户类型", "销售代表", "订单编号"]);
  assert.equal(statisticsText(orders, "数量"), "12 数量 合计 1,600 算进了第 44 行“合计”，去掉后是 800 平均 38.1 中位数 8.5 最小 1 最大 800 1 80 偏大 1 格 42 格都有数字");
  assert.equal(statisticsText(orders, "金额"), "12 金额 元 合计 246,880 算进了第 44 行“合计”，去掉后是 123,440 平均 6,021.46 中位数 2,880 最小 480 最大 123,440 480 7,200 偏大 1 格 41 格有数字，1 格认不出：N/A");
  assert.deepEqual(v403(orders, '["数量", "金额"].map((field) => { const stat = state.numericStats.find((item) => item.field === field); const { bars, low, high } = buildNumberBars(readNumberColumn(field).values, stat.lowerBound, stat.upperBound); return [bars, low, high]; })'),
    [[[21, 7, 1, 1, 3, 1, 3, 2, 1, 1], 0, 1], [[7, 9, 1, 7, 2, 5, 0, 6, 0, 3], 0, 1]]);
  // The bars drawn: the highest full, none lower than 4%, an empty one a line, the one outside marked.
  const bars = v423Bars(statisticsCard(orders, "金额"));
  assert.deepEqual(bars.map(([kind]) => kind), ["", "", "", "", "", "", "none", "", "none", "", "high"]);
  assert.deepEqual([bars[0][1], bars[1][1], bars[6][1], bars[10][1]], [77.8, 100, 0, 11.1]);
  assert.match(statisticsCard(orders, "金额"), /<div class="statistics-bars" aria-hidden="true">/);
  assert.equal(statisticsText(orders, "下单日期"), "日 下单日期 2025-01-03 到 2025-06-30 最早到最晚，相差 178 天 最多的一个月 2025 年 6 月，10 行 1 月 2 月 3 月 4 月 5 月 6 月 41 格有日期，1 格是空的");
  assert.deepEqual(v403(orders, '(({ unit, bars }) => [unit, bars])(readDateColumn("下单日期"))'), ["month", [6, 6, 7, 6, 6, 10]]);
  assert.match(statisticsText(orders, "订单编号"), /^# 订单编号 41 个不同的编号，一共 42 格 SO-1018 出现 2 次 42 格都有内容$/);
  // A language switch: the cards again, the same numbers.
  switchLanguage(orders, "en");
  assert.equal(statisticsText(orders, "金额"), "12 金额 元 Total 246,880 Counts row 44 “合计”; without it: 123,440 Average 6,021.46 Median 2,880 Lowest 480 Highest 123,440 480 7,200 1 high 41 cells have numbers, 1 not recognized: N/A");
  assert.match(statisticsText(orders, "下单日期"), /^D\S* 下单日期 2025-01-03 to 2025-06-30 First to last, 178 days apart Busiest month June 2025, 10 rows Jan Feb Mar Apr May Jun 41 cells have dates, 1 blank$/);
  assert.match(statisticsText(orders, "订单编号"), /41 different IDs in 42 cells SO-1018 2 times All 42 cells have values$/);
});

test("v4.2.0 ③ (spec 4.4): the total without the total rows is added up again, for one row and for more, and goes with them", async () => {
  // 0.1 + 0.2 + 0.3 - 0.3 is not 0.3 - 0.3 + …: subtracting would show the noise.
  const scope = await importCsvFile("名称,数\n甲,0.1\n乙,0.2\n丙,1e15\n丁,0.4\n合计,1000000000000000.7\n", "t.csv");
  assert.equal(scope.evaluate("state.suspectedTotals.length"), 1);
  assert.equal(scope.evaluate('readNumberColumn("数").sumWithoutTotals === sumNumbers([0.1, 0.2, 1e15, 0.4])'), true);
  const regions = await importStage3Fixture("分区小计表.csv");
  const field = v403(regions, "state.numericStats.map((stat) => stat.field)")[0];
  const totals = v403(regions, `readNumberColumn(${JSON.stringify(field)}).totals.length`);
  assert.ok(totals > 1);
  assert.ok(statisticsText(regions, field).includes(`算进了 ${totals} 行像是合计的行，去掉后是 `));
  // Left out: no sentence, and the total is the one without them.
  const without = v403(regions, `formatFieldNumber(${JSON.stringify(field)}, readNumberColumn(${JSON.stringify(field)}).sumWithoutTotals)`);
  regions.evaluate('setRowExclusion("suspectedTotal", true)');
  assert.doesNotMatch(statisticsText(regions, field), /算进了/);
  assert.ok(statisticsText(regions, field).includes(`合计 ${without} 平均`));
  // A total row without a number in the column: no sentence on that card.
  const gap = await importCsvFile("名称,数,量\n甲,1,1\n乙,2,2\n丙,3,3\n合计,6,\n", "t.csv");
  assert.deepEqual(["数", "量"].map((name) => /算进了/.test(statisticsText(gap, name))), [true, false]);
});

test("v4.2.0 ③ (spec 4.4): a percent column has its average and no total, a sum too large is said, a unit stands after the name", () => {
  const percent = v423Card(["10%", "20%", "60%", "5%"], "占比");
  assert.equal(percent.text, "12 占比 平均 23.75% 中位数 15% 最小 5% 最大 60% 5% 60% 4 格都有数字");
  const { html } = reportOf(percent.scope);
  assert.match(html, /<td>占比<\/td><td>4<\/td><td>0<\/td><td>—<\/td><td>23\.75%<\/td>/);
  const large = v423Card(["1e308", "1e308", "1e308"], "数");
  assert.match(large.text, /^12 数 数太大，算不出合计 平均 /);
  assert.match(reportOf(large.scope).html, /<td>数太大，算不出合计<\/td>/);
  switchLanguage(large.scope, "en");
  assert.match(statisticsText(large.scope, "数"), /Too large to add up/);
  const weight = v423Card(["5kg", "6kg", "7kg", "8kg"], "重量");
  assert.match(weight.text, /^12 重量 kg 合计 26 /);
});

test("v4.2.0 ③ (spec 4.4): the bars of numbers: a bar for each value up to ten, ten steps after that, one for one value, and the values outside on their side", () => {
  const bars = (values, low, high) => v403(createScriptContext(), `buildNumberBars(${JSON.stringify(values)}, ${low}, ${high})`);
  assert.deepEqual(bars([3, 1, 1, 2, 10, 10, 10], 0, 20), { bars: [2, 1, 1, 3], min: 1, max: 10, low: 0, high: 0 });
  assert.deepEqual(bars([7, 7, 7], 7, 7), { bars: [3], min: 7, max: 7, low: 0, high: 0 });
  const ten = Array.from({ length: 10 }, (_, i) => i * i);
  assert.deepEqual(bars(ten, -1, 100).bars, Array(10).fill(1));
  assert.deepEqual(bars([...ten, 100], -1, 100).bars, [4, 1, 1, 1, 1, 0, 1, 0, 1, 1]);
  // The bounds are inside; only past them is outside.
  assert.deepEqual(bars([-5, 0, 5, 10, 15, 16], 0, 10), { bars: [1, 1, 1], min: 0, max: 10, low: 1, high: 2 });
  const { text, scope } = v423Card(["-900", "10", "11", "12", "13", "14", "15", "900", "901"], "数");
  assert.match(text, /偏小 1 格 10 15 偏大 2 格 9 格都有数字$/);
  assert.deepEqual(v423Bars(statisticsCard(scope, "数")).map(([kind]) => kind), ["low", "", "", "", "", "", "", "high"]);
  assert.match(v423Card(["7", "7", "7"], "数").text, / 最小 7 最大 7 7 3 格都有数字$/);
});

test("v4.2.0 ③ (spec 4.5): dates by day within 31 days, by month within 36 months, then by year; empty periods have a place; more than 36 years no bars", () => {
  const read = (values, field = "日期") => v423Card(values, field, "date").read(`(({ unit, bars, days }) => [unit, bars.length, days])(readDateColumn(${JSON.stringify(field)}))`);
  assert.deepEqual(read(["2025-01-01", "2025-01-31"]), ["day", 31, 30]);
  assert.deepEqual(read(["2025-01-01", "2025-02-01"]), ["month", 2, 31]);
  assert.deepEqual(read(["2022-01-31", "2024-12-01"]), ["month", 36, 1035]);
  assert.deepEqual(read(["2022-01-31", "2025-01-01"]), ["year", 4, 1066]);
  assert.deepEqual(read(["1990-05-05", "2025-01-01"]), ["year", 36, 12660]);
  assert.deepEqual(read(["1989-05-05", "2025-01-01"]), ["year", 0, 13025]);
  // A column of years: years, however near they are.
  const years = v423Card(["2023", "2024", "2024", "2025"], "年份");
  assert.deepEqual(years.read('(({ unit, bars }) => [unit, bars])(readDateColumn("年份"))'), ["year", [1, 2, 1]]);
  assert.equal(years.text, "日 年份 2023 到 2025 最早到最晚，相差 2 年 最多的一年 2024 年，2 行 2023 2024 2025 4 格都有日期");
  // The month in the middle with no row keeps its place, as a line.
  const gap = v423Card(["2025-01-05", "2025-03-05", "2025-03-06"], "日期");
  assert.deepEqual(v423Bars(statisticsCard(gap.scope, "日期")), [["", 50], ["none", 0], ["", 100]]);
  // One tie is named, more are counted; one day is said so.
  assert.match(v423Card(["2025-01-05", "2025-03-05"], "日期").text, /最多的一个月 2025 年 1 月、2025 年 3 月，各 1 行/);
  assert.match(v423Card(["2025-01-05", "2025-03-05", "2025-04-05"], "日期").text, /最多的一个月 有 3 个月并列，各 1 行/);
  assert.match(v423Card(["2025-01-05", "2025-01-05"], "日期").text, /^日 日期 2025-01-05 都是同一天 最多的一天 2025-01-05，2 行 01-05 2 格都有日期$/);
  // Nothing read as a date: only that.
  assert.equal(v423Card(["甲", "乙", "丙", "丁"], "日期", "date").text, "日 日期 4 格都认不出：甲、乙、丙");
});

test("v4.2.0 ③ (spec 4.6, 4.7): text shows five values, ten on a click, and back; IDs show five repeats and how many more", () => {
  const texts = Array.from({ length: 12 }, (_, i) => Array(12 - i).fill(`写法${i}`)).flat();
  const { scope } = v423Card([...texts, ""], "甲", "category");
  const list = () => (statisticsCard(scope, "甲").match(/<li>/g) || []).length;
  assert.equal(list(), 5);
  assert.match(statisticsText(scope, "甲"), /^Aa 甲 写法0 12 15\.4% .* 12 种，1 格是空的 · 看前 10 种$/);
  assert.match(statisticsCard(scope, "甲"), /<span class="statistics-share" aria-hidden="true"><span style="width: 15\.4%"><\/span><\/span><strong>12<\/strong>/);
  assert.equal(v423Click(scope, { statisticsOpen: "0" }), true);
  scope.evaluate("renderStatistics()");
  assert.equal(list(), 10);
  assert.match(statisticsCard(scope, "甲"), /aria-expanded="true">收起<\/button>/);
  v423Click(scope, { statisticsOpen: "0" });
  scope.evaluate("renderStatistics()");
  assert.equal(list(), 5);
  // Ten or fewer: all of them; five or fewer: nothing to open.
  assert.match(v423Card(["a", "b", "c", "d", "e", "f"], "甲", "category").text, /6 种 · 看全部 6 种$/);
  assert.match(v423Card(["a", "b", "c", "d", "e"], "甲", "category").text, /5 种$/);
  const ids = v423Card([..."abcdefg"].flatMap((id) => [id, id]).concat(["h", ""]), "编号", "id");
  assert.equal((statisticsCard(ids.scope, "编号").match(/<li>/g) || []).length, 5);
  assert.match(ids.text, /^# 编号 8 个不同的编号，一共 15 格 a 出现 2 次 .* 另有 2 个编号重复 15 格有内容，1 格是空的$/);
  assert.match(v423Card(["a", "b"], "编号", "id").text, /2 个不同的编号，一共 2 格 没有重复 2 格都有内容$/);
});

test("v4.2.0 ③ (spec 4.3): blank columns, columns with nothing recognized, removed and unchecked columns", () => {
  const scope = commitColumns({ 空: ["", "", ""], 数: ["a", "b", "c"], 名: ["x", "y", "z"], 量: ["1", "2", "3"] });
  scope.evaluate('changeFieldType("数", "numeric")');
  assert.equal(statisticsText(scope, "空"), "Aa 空 3 格都是空的");
  assert.equal(statisticsText(scope, "数"), "12 数 3 格都认不出：a、b、c");
  assert.deepEqual(v423Columns(scope), [1, 3, 0, 2]);
  scope.evaluate('changeFieldType("名", "ignore")');
  assert.deepEqual(v423Columns(scope), [1, 3, 0]);
  scope.evaluate('applyTableStep({ kind: "dropField", field: "量" })');
  assert.deepEqual(v423Columns(scope), [1, 0]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(v423Columns(scope), [1, 3, 0]);
  scope.evaluate('state.fields.forEach((field) => changeFieldType(field, "ignore"))');
  assert.match(openStatistics(scope), /^<p class="empty-state">没有可以统计的列。<\/p>$/);
  switchLanguage(scope, "en");
  assert.match(openStatistics(scope), /No columns to show\./);
});

// 64 columns: 40 numbers, 14 text, 10 IDs; no dates.
const v423Wide = () => {
  const kinds = (i) => (i % 32 < 20 ? "数" : i % 32 < 27 ? "名" : "编号");
  const fields = Array.from({ length: 64 }, (_, i) => `${kinds(i)}${i}`);
  const scope = createScriptContext();
  commitRows(scope, fields, Array.from({ length: 13 }, (_, row) => Object.fromEntries(fields.map((field) => [field, field.startsWith("数") ? String(row * 3 % 7 + 1) : field.startsWith("名") ? "甲乙丙"[row % 3] : `K-${1000 + row}`]))), "wide.csv");
  return scope;
};

test("v4.2.0 ③ (spec 4.8): over 20 columns: the kinds with their numbers, 30 cards at a time, only those counted", () => {
  const scope = v423Wide();
  openStatistics(scope);
  const kinds = () => [...scope.elements.get("statisticsTypes").innerHTML.matchAll(/data-statistics-type="(\w+)" aria-pressed="(\w+)">([^<]*)</g)].map((match) => match.slice(1).join(" "));
  assert.deepEqual(kinds(), ["all true 全部 64", "numeric false 数字 40", "category false 文字 14", "id false 编号 10"]);
  assert.equal(isHidden(scope, "statisticsTypes"), false);
  const more = () => [isHidden(scope, "statisticsMore"), scope.elements.get("statisticsMore").innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()];
  assert.deepEqual([v423Columns(scope).length, scope.evaluate("state.statisticsReads.size"), more()], [30, 30, [false, "显示了 30 / 64 列 再显示 30 列"]]);
  assert.equal(v423Click(scope, { statisticsMore: "true" }), true);
  assert.deepEqual([v423Columns(scope).length, more()[1]], [60, "显示了 60 / 64 列 再显示 4 列"]);
  v423Click(scope, { statisticsMore: "true" });
  assert.deepEqual([v423Columns(scope).length, more()], [64, [true, ""]]);
  // A kind: its columns from the start, 30 again.
  v423Click(scope, { statisticsType: "numeric" });
  assert.deepEqual([v423Columns(scope).length, more()[1], kinds()[1]], [30, "显示了 30 / 40 列 再显示 10 列", "numeric true 数字 40"]);
  v423Click(scope, { statisticsType: "id" });
  assert.equal(v423Columns(scope).length, 10);
  // The kind chosen stays over an edit and a language; gone when no column has it.
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  switchLanguage(scope, "en");
  assert.deepEqual([v423Columns(scope).length, kinds()[3]], [10, "id true ID 10"]);
  scope.evaluate('state.fields.filter((field) => field.startsWith("编号")).forEach((field) => changeFieldType(field, "category"))');
  openStatistics(scope);
  assert.deepEqual(kinds(), ["all true All 64", "numeric false Number 40", "category false Text 24"]);
  // Another file starts over, the kind and the number of cards; 20 columns have no kinds.
  v423Click(scope, { statisticsType: "numeric" });
  v423Click(scope, { statisticsMore: "true" });
  assert.equal(v423Columns(scope).length, 40);
  commitRows(scope, v403(scope, "state.fields"), v403(scope, "state.baseRows"), "wide2.csv");
  assert.deepEqual([v423Columns(scope).length, kinds()[0]], [30, "all true All 64"]);
  const fields = Array.from({ length: 20 }, (_, i) => `列${i}`);
  commitRows(scope, fields, [Object.fromEntries(fields.map((field) => [field, "x"]))], "t.csv");
  assert.deepEqual([v423Columns(scope).length, isHidden(scope, "statisticsTypes"), isHidden(scope, "sidebarSearch")], [20, true, true]);
});

test("v4.2.0 ③ (spec 4.8): 找一列 in the sidebar over 20 columns, whatever the case and width; nothing found is said; another file clears it", () => {
  const fields = [...Array.from({ length: 20 }, (_, i) => `列${i}`), "Amount", "ＡＭＴ"];
  const row = Object.fromEntries(fields.map((field) => [field, "x"]));
  const scope = createScriptContext();
  commitRows(scope, fields, [row, row], "t.csv");
  assert.equal(isHidden(scope, "sidebarSearch"), false);
  const hidden = new Map();
  put(scope.context, "__items", fields.map((field) => ({ classList: { toggle: (name, on) => hidden.set(field, on) } })));
  scope.evaluate("dom.sidebarFieldList.children = __items");
  const find = (words) => { hidden.clear(); scope.evaluate(`dom.sidebarSearch.value = ${JSON.stringify(words)}; filterSidebarFields()`); return fields.filter((field) => !hidden.get(field)); };
  assert.deepEqual(find(" am "), ["Amount", "ＡＭＴ"]);
  assert.deepEqual(find("列19"), ["列19"]);
  assert.equal(isHidden(scope, "sidebarSearchEmpty"), true);
  assert.deepEqual(find("没有"), []);
  assert.deepEqual([isHidden(scope, "sidebarSearchEmpty"), textOf(scope, "sidebarSearchEmpty")], [false, "没有找到这样的列"]);
  assert.equal(find("").length, 22);
  find("am");
  commitRows(scope, ["a"], [{ a: "1" }], "b.csv");
  assert.deepEqual([scope.evaluate("dom.sidebarSearch.value"), isHidden(scope, "sidebarSearch"), isHidden(scope, "sidebarSearchEmpty")], ["", true, true]);
});

test("v4.2.0 ③ (spec 4.9): a column name in the sidebar: to its card on the statistics page, drawn first when it is not; elsewhere to the table", () => {
  const scope = v423Wide();
  openStatistics(scope);
  const click = (column) => {
    put(scope.context, "__name", { target: { closest: (selector) => (selector === "button[data-name-column]" ? { dataset: { nameColumn: String(column) } } : null) } });
    return scope.evaluate("handleSidebarNameClick(__name)");
  };
  assert.match(scope.elements.get("sidebarFieldList").innerHTML, /<button type="button" class="sidebar-field-name" data-name-column="63">编号63<\/button>/);
  // 编号63 is the last of 64: the 64 are drawn.
  assert.equal(click(63), true);
  assert.equal(scope.evaluate("document.body.dataset.module"), "statisticsSection");
  assert.ok(scope.elements.get("statisticsCards").innerHTML.includes('data-statistics-column="63"'));
  // The kind chosen leaves it out: all kinds again.
  v423Click(scope, { statisticsType: "numeric" });
  assert.equal(scope.elements.get("statisticsCards").innerHTML.includes('data-statistics-column="63"'), false);
  click(63);
  assert.equal(scope.evaluate("state.statisticsView.type"), "all");
  assert.ok(scope.elements.get("statisticsCards").innerHTML.includes('data-statistics-column="63"'));
  // Without a card (not checked), or on another page: the table.
  put(scope.context, "__shown", []);
  scope.evaluate("showModule = (id) => { __shown.push(id); }");
  scope.evaluate('changeFieldType("数0", "ignore")');
  click(0);
  scope.evaluate('document.body.dataset.module = "qualitySection"');
  click(1);
  scope.evaluate('document.body.dataset.module = "dataSection"');
  click(1);
  assert.deepEqual(v403(scope, "__shown"), ["dataSection", "dataSection"]);
});

test("v4.2.0 ③ (spec 4.12): the cards are drawn only while their page shows: every refresh path marks them, the page and a printout draw them", async () => {
  const scope = await importCsvFile(V422_TABLE, "t.csv");
  const cards = () => scope.elements.get("statisticsCards").innerHTML;
  const total = () => (statisticsText(scope, "金额").match(/合计 ([\d,]+)/) || [])[1];
  assert.deepEqual([cards(), v403(scope, "state.statisticsStale")], ["", true]);
  assert.equal(total(), "320");
  const paths = [
    ["left out", 'setRowExclusion("suspectedTotal", true)', "160"],
    ["counted again", 'setRowExclusion("suspectedTotal", false)', "320"],
    ["an edit", 'applyTableStep({ kind: "cells", cells: [{ index: 0, field: "金额", value: "11" }] })', "321"],
    ["undo", "undoTableStep()", "320"], ["redo", "redoTableStep()", "321"],
    ["a row deleted", 'applyTableStep({ kind: "deleteRows", rows: [1] })', "311"],
    ["a type", 'changeFieldType("数量", "category")', "311"],
    ["all detected types", "restoreAutomaticFieldTypes()", "311"]
  ];
  for (const [name, code, expected] of paths) {
    // Elsewhere: nothing drawn, marked.
    v423Leave(scope);
    scope.evaluate(code);
    assert.deepEqual([cards(), v403(scope, "state.statisticsStale")], ["", true], name);
    assert.equal(total(), expected, name);
    assert.equal(v403(scope, "state.statisticsStale"), false, name);
  }
  // On the page: at once.
  scope.evaluate("undoTableStep()");
  assert.ok(cards().includes("321"));
  // A language switch elsewhere, then a printout: every module prints.
  v423Leave(scope);
  switchLanguage(scope, "en");
  assert.equal(cards(), "");
  scope.evaluate("drawStatisticsForPrint()");
  assert.match(cards(), /Total<\/span> <strong>321</);
  // The upload page shows no results: nothing to draw, and nothing for a printout.
  scope.evaluate('document.body.dataset.module = "statisticsSection"; dom.results.classList.add("hidden"); refreshStatistics(); drawStatisticsForPrint()');
  assert.deepEqual([cards(), v403(scope, "state.statisticsStale")], ["", true]);
  // Another file: nothing of the last one.
  commitRows(scope, ["金额"], [{ 金额: "5" }, { 金额: "6" }], "b.csv");
  assert.equal(total() || (statisticsText(scope, "金额").match(/Total ([\d,]+)/) || [])[1], "11");
  assert.match(repoFile("script.js"), /window\.addEventListener\("beforeprint", drawStatisticsForPrint\);/);
});

test("v4.2.0 ③ (spec 4.2): the strip over the cards goes to its card in the checkup; the scope line counts the rows", async () => {
  const orders = await importCsvFile(readExampleCsv("sample-orders.csv"), "sample-orders.csv");
  assert.equal(textOf(orders, "statisticsScope"), "42 行");
  const note = orders.elements.get("statisticsContainsNote").innerHTML;
  assert.match(note, /^这些数里算进了 1 行像是合计的行、1 行重复的行。 <button type="button" class="text-button" data-checkup-target="suspectedTotal">去体检结果处理<\/button>$/);
  assert.equal(v423Click(orders, { checkupTarget: "suspectedTotal" }), true);
  assert.equal(orders.evaluate("document.body.dataset.module"), "overviewSection");
  orders.evaluate('setRowExclusion("suspectedTotal", true)');
  assert.match(orders.elements.get("statisticsContainsNote").innerHTML, /^这些数里算进了 1 行重复的行。 .*data-checkup-target="duplicateRows"/);
  orders.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(isHidden(orders, "statisticsContainsNote"), true);
  assert.equal(textOf(orders, "statisticsScope"), "40 行（另有 2 行不计入分析）");
});

test("v4.2.0 ③ (decision): a card's square is the third way to a type: the same menu, the sentence on this page, and 改回…… there", async () => {
  const scope = await importCsvFile(V422_TABLE, "t.csv");
  openStatistics(scope);
  assert.match(statisticsCard(scope, "金额"), /<button type="button" class="sidebar-type" data-type-column="2" aria-haspopup="menu" aria-expanded="false" aria-label="「金额」按数字读，改">12<\/button>/);
  v423Click(scope, { typeColumn: "2" });
  assert.deepEqual([v403(scope, "state.fieldTypeMenu.field"), isHidden(scope, "fieldTypeMenu")], ["金额", false]);
  assert.equal(v422Choose(scope, "金额", "id", "statistics"), true);
  const notice = () => [scope.elements.get("statisticsTypeNotice").innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), typeNotice(scope)];
  assert.match(notice()[0], /^「金额」改成按编号读了，已经重新检查。 ?改回数字$/);
  assert.equal(notice()[1], "");
  assert.match(statisticsText(scope, "金额"), /^# 金额 /);
  assert.equal(v423Click(scope, { typeBack: "true" }), true);
  assert.equal(v422Type(scope, "金额"), "numeric");
  // From the sidebar the sentence is there, and this page has none.
  v422Choose(scope, "金额", "id");
  assert.equal(notice()[0], "");
  assert.match(notice()[1], /改成按编号读了/);
});

test("v4.2.0 review R5: 全部恢复 counts and changes the columns of the table only: one removed since keeps its type, and is read so when it is back", async () => {
  const scope = await importCsvFile(V422_TABLE, "t.csv");
  scope.evaluate('changeFieldType("金额", "category"); changeFieldType("数量", "id"); applyTableStep({ kind: "dropField", field: "金额" })');
  assert.deepEqual(Object.keys(v403(scope, "state.manualFieldTypes")).sort(), ["数量", "金额"]);
  assert.match(textOf(scope, "sidebarTypesValue"), /1 列/);
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.equal(typeNotice(scope), "1 列改回了自动认出来的类型，已经重新检查。");
  assert.deepEqual(v403(scope, "state.manualFieldTypes"), { 金额: "category" });
  assert.equal(isHidden(scope, "sidebarTypesRow"), true);
  scope.evaluate("undoTableStep()");
  assert.deepEqual([v422Type(scope, "金额"), v422Type(scope, "数量"), v403(scope, 'isFieldDropped("金额")')], ["category", "numeric", false]);
  assert.equal(isHidden(scope, "sidebarTypesRow"), false);
  assert.match(textOf(scope, "sidebarTypesValue"), /1 列/);
});

test("v4.2.0 ③ (spec 5): the report has the number columns with their totals and the sentence, the date columns or no such section, and no picture", async () => {
  const orders = await importCsvFile(readExampleCsv("sample-orders.csv"), "sample-orders.csv");
  const headings = (html) => [...html.matchAll(/<h2>([^<]*)<\/h2>/g)].map((match) => match[1]);
  const { html } = reportOf(orders);
  assert.deepEqual(headings(html), ["数据规模", "字段类型结果", "数据质量报告", "数字列统计", "日期列", "文字列 Top 10"]);
  const section = (title) => html.split("<section>").find((part) => part.includes(`<h2>${title}</h2>`)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  assert.equal(section("数字列统计"), "数字列统计 字段 有效数量 认不出 合计 平均值 中位数 最小值 最大值 数量 42 0 1,600 38.1 8.5 1 800 金额（元） 41 1 246,880 6,021.46 2,880 480 123,440 这些数里算进了 1 行像是合计的行（第 44 行）。");
  assert.equal(section("日期列"), "日期列 字段 有日期的格数 最早 最晚 下单日期 41 2025-01-03 2025-06-30");
  assert.doesNotMatch(html, /<img|data:image|<canvas/);
  orders.evaluate('setRowExclusion("suspectedTotal", true)');
  assert.doesNotMatch(reportOf(orders).html, /这些数里算进了/);
  // No date column: no section; the name of a column is text.
  const plain = commitColumns({ "<i>名</i>": ["a", "b"], 量: ["1", "2"] });
  assert.deepEqual(headings(reportOf(plain).html), ["数据规模", "字段类型结果", "数据质量报告", "数字列统计", "文字列 Top 10"]);
  assert.match(statisticsCard(plain, "<i>名</i>"), /<h3 id="statisticsColumn0" title="&lt;i&gt;名&lt;\/i&gt;">&lt;i&gt;名&lt;\/i&gt;<\/h3>/);
});

const V423_GONE_IDS = ["numericStatsTable", "categoryStats", "chartsSection", "chartsSectionTitle", "chartsContainsNote", "numericChartTitle", "numericChartField", "categoryChartTitle", "categoryChartField", "categoryChartInsight",
  "dateChartTitle", "dateChartField", "dateChartMetric", "dateChartAggregate", "dateChartInsight", "numericDistributionChart", "categoryTopChart", "dateTrendChart", "numericDistributionChartEmpty", "categoryTopChartEmpty", "dateTrendChartEmpty"];

test("v4.2.0 ③ (spec 4.10, 4.11): no Chart.js, no canvas and none of the charts' elements, functions and state", () => {
  const html = indexHtmlSource();
  const code = ["app.js", "edits.js", "rules.js", "importer.js", "report.js", "script.js", "quality.js", "stats.js", "format.js"].map(repoFile).join("\n");
  assert.doesNotMatch(html, /<canvas|chart/i);
  assert.doesNotMatch(code, /\bChart\b|CHART_THEME|state\.charts\b|chartInsights|trendInsightData/);
  for (const id of V423_GONE_IDS) {
    assert.ok(!html.includes(`"${id}"`), id);
    // The snapshot's list of text columns keeps its name.
    if (id !== "categoryStats") assert.doesNotMatch(code, new RegExp(`["']${id}["']|\\bdom\\.${id}\\b`), id);
  }
  assert.deepEqual(fs.readdirSync(path.join(__dirname, "..", "vendor")).filter((name) => /chart/i.test(name)), []);
  const scope = createScriptContext();
  for (const name of ["renderCharts", "destroyChart", "drawStaleCharts", "drawChartsForPrint", "captureCurrentChartImages", "isSafeChartDataUrl", "findConcentratedCategory", "buildTrendInsight", "renderChartInsights", "standardDeviation"]) assert.equal(scope.evaluate(`typeof ${name}`), "undefined", name);
});

test("v4.2.0 ③ (decision): 筛选, 自定义分析, 字段配置, 图表 and 趋势, and their English, are in no text of the page or the report, but for what Excel cannot do with dates as text", async () => {
  const OLD = /筛选|自定义分析|自定义分组|字段配置|图表|趋势|\b[Ff]ilter(?:s|ed|ing)?\b|[Cc]ustom analysis|\b[Bb]reakdowns?\b|[Cc]olumn settings|\b[Cc]harts?\b|\b[Tt]rends?\b/;
  // The one exception, whole, in both languages.
  const allowed = [/在 Excel 里文本日期不能按日期排序、筛选/g, /Excel cannot sort or filter dates stored as text/g];
  const clean = (text) => allowed.reduce((rest, pattern) => rest.replace(pattern, ""), String(text));
  const files = ["parsing.js", "profiling.js", "format.js", "stats.js", "quality.js", "app.js", "edits.js", "rules.js", "importer.js", "report.js", "script.js"];
  // Text: a string with a space or a Chinese character (a key, a class or an id has neither).
  const shown = (source) => i18nGuard.lex(source).filter((token) => ["str", "tmpl"].includes(token.type) && /[\s\u4e00-\u9fff]/.test(token.value) && OLD.test(clean(token.value).replace(/filter-scope[\w-]*/g, ""))).map((token) => token.value);
  for (const file of files) assert.deepEqual(shown(repoFile(file)), [], file);
  // The page: its text and the labels that are read out.
  const texts = (html) => clean(`${html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, "\n")}\n${[...html.matchAll(/(?:aria-label|title|placeholder|alt)="([^"]*)"/g)].map((match) => match[1]).join("\n")}`);
  assert.doesNotMatch(texts(indexHtmlSource()), OLD);
  // Written wrong on purpose: caught in a text, not in a comment nor in the exception.
  assert.deepEqual(shown('// 图表\nconst a = L("看图表", "See the charts"), b = L("在 Excel 里文本日期不能按日期排序、筛选。", "Excel cannot sort or filter dates stored as text.");'), ["看图表", "See the charts"]);
  assert.match(texts('<button aria-label="清除筛选">x</button>'), OLD);
  for (const name of ["sample-orders.csv", "sample-data.csv"]) {
    const scope = await importCsvFile(readExampleCsv(name), name);
    for (const code of ["", 'setRowExclusion("suspectedTotal", true); setRowExclusion("duplicateRows", true)', 'applyTableStep({ kind: "deleteRows", rows: [0] })']) {
      if (code) scope.evaluate(code);
      for (const language of ["zh", "en"]) {
        switchLanguage(scope, language);
        openStatistics(scope);
        assert.doesNotMatch(texts(reportOf(scope).html), OLD, `${name} ${language}`);
        for (const [id, element] of scope.elements) assert.doesNotMatch(texts(`${element.innerHTML || ""}\n${element.textContent || ""}`), OLD, `${name} ${language} ${id}`);
      }
    }
  }
});

test("v4.2.0 ③ style: three cards a row, equal height with their last line at the bottom, bars that print, no shadow; names cut, not the page", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const rule = (selector) => { const at = css.indexOf(`}\n\n${selector} {`) + 2; assert.ok(at >= 2, selector); return css.slice(at, css.indexOf("}", at)); };
  assert.match(rule(".statistics-cards"), /display: grid;[\s\S]*minmax\(min\(100%, max\(300px, \(100% - 28px\) \/ 3\)\), 1fr\)/);
  assert.match(rule(".statistics-card"), /display: flex;[\s\S]*flex-direction: column;/);
  assert.match(css, /\n\.statistics-foot \{\n  margin-top: auto !important;/);
  assert.match(css, /print-color-adjust: exact;/);
  for (const [, selector, body] of css.matchAll(/([^{}]*statistics[^{}]*)\{([^{}]*)\}/g)) assert.doesNotMatch(body, /box-shadow: (?!none)/, selector);
});

test("v4.2.0 review R1: a total row that no longer adds up is still counted, and the number cards still say so with the sum without it", async () => {
  const scope = await v42rSample();
  scope.evaluate(V42R_DELETE_6);
  assert.deepEqual(v403(scope, "[state.suspectedTotals.length, listUnmatchedTotalRows(), listCountedTotalRows()]"), [0, [41], [{ index: 41, label: "合计", suspected: false }]]);
  assert.match(statisticsText(scope, "金额"), /^12 金额 元 合计 245,080 算进了第 44 行“合计”，去掉后是 121,640 平均 /);
  assert.match(statisticsText(scope, "数量"), /^12 数量 合计 1,540 算进了第 44 行“合计”，去掉后是 740 平均 /);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [41] })');
  assert.match(statisticsText(scope, "金额"), /^12 金额 元 合计 121,640 平均 /);
  assert.match(statisticsText(scope, "数量"), /^12 数量 合计 740 平均 /);
  // A table that came so: its five rows, whatever their words.
  const messy = await importRepoFile("tests/fixtures/checkup/messy.csv");
  assert.equal(v403(messy, "state.suspectedTotals").length, 0);
  assert.match(statisticsText(messy, "金额"), /算进了 5 行像是合计的行，去掉后是 /);
  assert.equal(messy.evaluate('readNumberColumn("金额").sumWithoutTotals === sumNumbers(state.rows.filter((row) => !/计$/.test(row["门店"] + row["订单号"])).map((row) => getFieldNumberParser("金额")(row["金额"])).filter((value) => value !== null))'), true);
});

test("v4.2.0 review R1: the line over the statistics counts it too, and leads to the finding when no card has it", async () => {
  const scope = await v42rSample();
  const note = () => scope.elements.get("statisticsContainsNote").innerHTML;
  const before = note();
  assert.match(before, /^这些数里算进了 1 行像是合计的行、1 行重复的行。 .*data-checkup-target="suspectedTotal"/);
  scope.evaluate(V42R_DELETE_6);
  assert.equal(note(), before.replace("suspectedTotal", "labelMismatch"));
  // 去体检结果处理: the line of 其他发现, lit up, with the focus.
  scope.evaluate(`var __line = { scrolled: 0, focused: 0, offsetWidth: 0, classList: { add() {}, remove() {} }, scrollIntoView() { this.scrolled += 1; }, focus() { this.focused += 1; } };
    dom.checkupOthersList.querySelector = (selector) => { __selector = selector; return __line; }; var __selector = ""`);
  v423Click(scope, { checkupTarget: "labelMismatch" });
  assert.deepEqual([scope.evaluate("document.body.dataset.module"), scope.evaluate("__line.scrolled"), scope.evaluate("__line.focused"), scope.evaluate("__selector")],
    ["overviewSection", 1, 1, `[data-checkup-finding="${scope.evaluate('state.checkupOthers.findIndex((item) => item.kind === "labelMismatch")')}"]`]);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [41] })');
  assert.match(note(), /^这些数里算进了 1 行重复的行。 .*data-checkup-target="duplicateRows"/);
});

// The menu's items with the focus as a page has it: each drawing makes new ones, so the one focused before is gone.
function v42rMenu(scope) {
  scope.evaluate(`var __items = [], __html = ""; document.activeElement = null;
    Object.defineProperty(dom.fieldTypeItems, "innerHTML", { configurable: true, get: () => __html, set(value) { __html = value; if (__items.includes(document.activeElement)) document.activeElement = null;
      __items = [...value.matchAll(/aria-checked="(\\w+)" data-type-key="(\\w+)"/g)].map(([, checked, typeKey]) => ({ dataset: { typeKey }, getAttribute: () => checked, focus() { document.activeElement = this; } })); } });
    dom.fieldTypeItems.querySelectorAll = () => __items`);
  return {
    focus: () => scope.evaluate("__items.includes(document.activeElement) ? document.activeElement.dataset.typeKey : null"),
    open: () => scope.evaluate("Boolean(state.fieldTypeMenu)"),
    number: () => /data-type-key="numeric".*?<\/button>/.exec(scope.evaluate("__html"))[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").match(/[\d,]+ 格(?:都)?认不出|[\d,]+ cells? not recognized|$/)[0]
  };
}

test("v4.2.0 review R8: an open menu of the types is drawn again after every check and in the other language, the focus on its item; it closes with its column", async () => {
  for (const place of ["sidebar", "statistics"]) {
    const scope = await importCsvFile("名,量\n" + Array.from({ length: 12 }, (_, i) => `n${i % 4},${i + 1}`).join("\n") + "\nn1,-\nn1,2\nn1,2\n", "t.csv");
    if (place === "statistics") openStatistics(scope);
    const menu = v42rMenu(scope);
    scope.evaluate(`openFieldTypeMenu("量", "${place}"); __items.find((item) => item.dataset.typeKey === "id").focus()`);
    const now = () => [menu.open(), menu.focus(), menu.number()];
    const first = menu.number();
    const bad = v404Change([{ index: 0, field: "量", value: "约1" }, { index: 1, field: "量", value: "约2" }]);
    const count = () => scope.evaluate('readFieldTypeFailures("量", "numeric").count');
    const agrees = (how) => assert.deepEqual(now(), [true, "id", count() ? `${count()} 格认不出` : ""], `${place}: ${how}`);
    agrees("opened");
    scope.evaluate(bad);
    agrees("a change");
    assert.notEqual(menu.number(), first);
    scope.evaluate("undoTableStep()");
    agrees("an undo");
    scope.evaluate("redoTableStep()");
    agrees("a redo");
    scope.evaluate('setRowExclusion("duplicateRows", true)');
    agrees("rows left out");
    scope.evaluate('setCheckupConfirmations({ "量": ["-"] }, 1, true)');
    agrees("treated as blank");
    switchLanguage(scope, "en");
    assert.deepEqual(now().slice(0, 2), [true, "id"], `${place}: English`);
    assert.match(scope.evaluate("__html"), /Number/);
    switchLanguage(scope, "zh");
    // While changes wait the number of the last check is not said; after the check, that of now.
    scope.evaluate("shouldBatchEdits = () => true");
    scope.evaluate(v404Change([{ index: 2, field: "量", value: "约3" }]));
    assert.deepEqual(now(), [true, "id", ""], `${place}: waiting`);
    scope.evaluate("recheckPendingChanges()");
    agrees("checked");
    assert.equal(menu.number(), "3 格认不出");
    // The focus elsewhere stays there.
    scope.evaluate("document.activeElement = dom.dataTable; undoTableStep()");
    assert.equal(scope.evaluate("document.activeElement === dom.dataTable"), true);
    // Its column removed: closed, also while the change waits.
    scope.evaluate('applyTableStep({ kind: "dropField", field: "量" })');
    assert.equal(menu.open(), false, `${place}: removed`);
  }
});
