// 改数据：改格、撤销、删行、去掉列、攒着改、离开前的提醒。
const {
  test, assert, path, createScriptContext, XLSX, fs, crypto, indexHtmlSource, put, buildXlsxBuffer,
  createExcelContext, importXlsxSheet, assertInOrder, importWorkbookFile, importCsvFile, previewCsv, REPO_ROOT,
  repoFile, buildErrorWorkbook, commitGuardRows, textOf, htmlText, isHidden, V321_GOOD_ROWS, v321ImportSheet,
  switchLanguage, importRepoFile, withFakeDataCells, jumpState, openCard, jumpBar, clickFinding, commitWholeColumns,
  columnJump, markedColumn, v400Commit, v400Json, V403_TABLE, v403Key, v403Open, v403, v403Steps, v404Change,
  v405Line, v406Heads, v407Open, v407Frame, V407_RECHECKED, v408Downloads, v408Sheet, v408Frame, v410File, v410Wait,
  v410Page, v411Drop, v41hPage, v41hPaste, v426Rows, v426On, v426Open, V426_TEXT, v42rSample, V42R_DELETE_6
} = require("./helpers.cjs");


const V400_FIELDS = ["编号", "城市", "金额"];
const v400Rows = () => [
  { 编号: "1", 城市: "上海", 金额: "10" },
  { 编号: "2", 城市: "北京", 金额: "20" },
  { 编号: "3", 城市: "上海", 金额: "30" },
  { 编号: "4", 城市: "广州", 金额: "40" }
];

test("v4.0.0 ①a: a cell step makes a new row object for that row only; the imported rows never change", () => {
  const scope = createScriptContext();
  v400Commit(scope, V400_FIELDS, v400Rows(), { rowNumbers: [2, 3, 4, 5] });
  const hash = () => crypto.createHash("sha256").update(scope.evaluate("JSON.stringify(state.baseRows)")).digest("hex");
  const before = hash();
  assert.equal(scope.evaluate("state.baseRows === state.rows"), true);
  const step = v400Json(scope, 'applyTableStep({ kind: "cells", cells: [{ index: 1, field: "金额", value: "25" }] })');
  assert.deepEqual(step, { kind: "cells", source: "typed", rule: null, cells: [{ index: 1, field: "金额", after: "25" }], id: 1 });
  assert.equal(scope.evaluate("state.rows === state.baseRows"), false, "a new array");
  assert.deepEqual(v400Json(scope, "state.rows.map((row, i) => row === state.baseRows[i])"), [true, false, true, true]);
  assert.deepEqual(v400Json(scope, "state.rows[1]"), { 编号: "2", 城市: "北京", 金额: "25" });
  assert.equal(scope.evaluate("getSourceRowNumber(state.rows[1])"), 3, "the new row keeps its file row");
  assert.equal(scope.evaluate("state.exclusionSourceRows === state.rows"), true, "stamped");
  assert.equal(scope.evaluate("state.baseRows[1].金额"), "20");
  assert.equal(hash(), before);
  assert.equal(scope.evaluate("state.dataVersion"), 1);
  // The edited table equals the edited rows committed afresh.
  const fresh = createScriptContext();
  v400Commit(fresh, V400_FIELDS, v400Json(scope, "state.rows"));
  assert.deepEqual(v400Json(scope, "state.rows"), v400Json(fresh, "state.rows"));
  // Undone: the very objects of the import again.
  assert.equal(scope.evaluate("undoTableStep()"), true);
  assert.deepEqual(v400Json(scope, "state.rows.map((row, i) => row === state.baseRows[i])"), [true, true, true, true]);
  assert.equal(scope.evaluate("state.cellEdits.size"), 0);
  assert.equal(hash(), before);
  assert.equal(scope.evaluate("redoTableStep()"), true);
  assert.equal(scope.evaluate("state.rows[1].金额"), "25");
  assert.equal(scope.evaluate("state.dataVersion"), 3);
});

test("v4.0.0 ①a: undoing every step, in any order of kinds, gives back the import's own row objects", () => {
  const scope = createScriptContext();
  v400Commit(scope, V400_FIELDS, v400Rows());
  scope.evaluate(`(() => {
    applyTableStep({ kind: "cells", cells: [{ index: 0, field: "城市", value: "南京" }, { index: 2, field: "金额", value: "31" }] });
    applyTableStep({ kind: "deleteRows", rows: [3, 1] });
    applyTableStep({ kind: "cells", cells: [{ index: 0, field: "城市", value: "杭州" }] });
    applyTableStep({ kind: "dropField", field: "编号" });
    applyTableStep({ kind: "cells", cells: [{ index: 2, field: "金额", value: "30" }] });
  })()`);
  assert.deepEqual(v400Json(scope, "[...state.cellEdits].map(([i, e]) => [i, { ...e }])"), [[0, { 城市: "杭州" }]]);
  assert.deepEqual(v400Json(scope, "[...state.deletedRows]"), [1, 3]);
  assert.deepEqual(v400Json(scope, "[...state.droppedFields]"), ["编号"]);
  assert.deepEqual(v400Json(scope, "state.editSteps.map((step) => step.id)"), [1, 2, 3, 4, 5]);
  while (scope.evaluate("undoTableStep()"));
  assert.equal(scope.evaluate("state.editPosition"), 0);
  assert.equal(scope.evaluate("state.rows.every((row, i) => row === state.baseRows[i])"), true);
  assert.deepEqual(v400Json(scope, "[state.cellEdits.size, state.deletedRows.size, state.droppedFields.size]"), [0, 0, 0]);
  assert.deepEqual(v400Json(scope, "state.baseRows"), v400Rows());
  assert.equal(scope.evaluate("undoTableStep()"), false, "nothing left to undo");
  // A new step drops the undone ones; ids keep counting up.
  scope.evaluate("redoTableStep(); redoTableStep()");
  scope.evaluate('applyTableStep({ kind: "restoreRows", rows: [1] })');
  assert.deepEqual(v400Json(scope, "state.editSteps.map((step) => [step.id, step.kind])"), [[1, "cells"], [2, "deleteRows"], [6, "restoreRows"]]);
  assert.equal(scope.evaluate("redoTableStep()"), false);
  assert.deepEqual(v400Json(scope, "[...state.deletedRows]"), [3]);
});

test("v4.0.0 ①a: the same text is no step; the imported text again is no change kept, except in a formula error cell", () => {
  const scope = createScriptContext();
  v400Commit(scope, V400_FIELDS, v400Rows(), { formulaErrors: [null, { 金额: "#DIV/0!" }, null, null] });
  assert.equal(scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "金额", value: "10" }] })'), null);
  assert.equal(scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [] })'), null);
  assert.equal(scope.evaluate('applyTableStep({ kind: "restoreRows", rows: [0] })'), null, "not deleted");
  assert.equal(scope.evaluate('applyTableStep({ kind: "restoreField", field: "金额" })'), null, "not removed");
  assert.equal(scope.evaluate("state.editSteps.length"), 0);
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "金额", value: "11" }] })');
  const back = v400Json(scope, 'applyTableStep({ kind: "cells", cells: [{ index: 0, field: "金额", value: "10" }] })');
  assert.deepEqual(back.cells, [{ index: 0, field: "金额", before: "11" }], "after is undefined: the imported text");
  assert.equal(scope.evaluate("state.cellEdits.has(0)"), false);
  assert.equal(scope.evaluate("state.rows[0] === state.baseRows[0]"), true);
  // The formula error cell reads "" but its imported text was the error's: writing it is a change.
  const error = scope.evaluate("state.baseRows[1].金额");
  put(scope.context, "__v400Error", error);
  assert.ok(scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "金额", value: __v400Error }] })'));
  assert.equal(scope.evaluate('state.cellEdits.get(1)["金额"]'), String(error));
  assert.equal(scope.evaluate("state.sourceFormulaErrors.get(state.rows[1])"), undefined, "the changed cell is no formula error any more");
});

test("v4.0.0 ①a: refused in a removed column; nothing changes", () => {
  const scope = createScriptContext();
  v400Commit(scope, V400_FIELDS, v400Rows());
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "城市", value: "x" }] })');
  assert.equal(scope.evaluate("state.rows[0].城市"), "x");
  scope.evaluate('applyTableStep({ kind: "dropField", field: "金额" })');
  const steps = scope.evaluate("state.editSteps.length");
  assert.equal(scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "城市", value: "y" }, { index: 1, field: "金额", value: "9" }] })'), null);
  assert.equal(scope.evaluate("state.rows[1].城市"), "北京", "a step with a removed column's cell is refused whole");
  assert.equal(scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 9, field: "城市", value: "y" }] })'), null, "no such row");
  assert.equal(scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "国家", value: "y" }] })'), null, "no such column");
  assert.equal(scope.evaluate("state.editSteps.length"), steps);
});

test("v4.0.0 ①a: cellEdits keeps one Object.create(null) per row, so a column called __proto__ can change and be undone", () => {
  const scope = createScriptContext();
  const fields = ["__proto__", "toString", "值"];
  put(scope.context, "__v400Proto", fields);
  scope.evaluate(`(() => {
    const rows = [0, 1].map((i) => { const row = {}; __v400Proto.forEach((f) => Object.defineProperty(row, f, { value: "v" + i, enumerable: true, writable: true, configurable: true })); return row; });
    commitTabularData(__v400Proto, rows, "t.csv", beginImport());
  })()`);
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "__proto__", value: "新" }, { index: 0, field: "toString", value: "改" }] })');
  assert.equal(scope.evaluate("Object.getPrototypeOf(state.cellEdits.get(0))"), null);
  assert.deepEqual(v400Json(scope, "Object.keys(state.cellEdits.get(0))"), ["__proto__", "toString"]);
  assert.equal(scope.evaluate('Object.getOwnPropertyDescriptor(state.rows[0], "__proto__").value'), "新");
  assert.equal(scope.evaluate("typeof state.rows[0].toString"), "string");
  assert.equal(scope.evaluate("Object.getPrototypeOf(state.baseRows[0]) === Object.prototype"), true);
  scope.evaluate("undoTableStep()");
  assert.equal(scope.evaluate("state.cellEdits.size"), 0);
  assert.equal(scope.evaluate("state.rows[0] === state.baseRows[0]"), true);
  assert.equal(scope.evaluate('Object.getOwnPropertyDescriptor(state.rows[0], "__proto__").value'), "v0");
});

test("v4.0.0 ①a: a new row object carries the formula errors and date cells of the cells not changed; a date-cell column makes a changed valid date a date cell (R7)", () => {
  const scope = createExcelContext();
  const buffer = buildXlsxBuffer([{ name: "S", rows: [["日", "值", "备注"], [new Date(Date.UTC(2025, 0, 2)), 1, "a"], ["待定", 2, "b"], [new Date(Date.UTC(2025, 0, 4)), 3, "c"]], formats: { A2: "yyyy-mm-dd", A3: "yyyy-mm-dd", A4: "yyyy-mm-dd" } }]);
  importXlsxSheet(scope.context, scope.evaluate, buffer, "S");
  assert.deepEqual(v400Json(scope, "[...state.dateCellFields]"), ["日"]);
  assert.equal(scope.evaluate("Boolean(state.sourceDateCells.get(state.rows[1]))"), false, "the text cell is no date cell");
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "日", value: "2025-01-05" }, { index: 0, field: "备注", value: "改" }, { index: 2, field: "日", value: "1900-02-28" }] })');
  assert.deepEqual(v400Json(scope, "state.sourceDateCells.get(state.rows[1])"), { 日: true }, "R7: by column");
  assert.deepEqual(v400Json(scope, "state.sourceDateCells.get(state.rows[0])"), { 日: true }, "the cell not changed keeps its mark");
  assert.equal(scope.evaluate("state.sourceDateCells.get(state.rows[2])"), undefined, "before 1900-03-01: text");
  assert.deepEqual(v400Json(scope, "state.rows.map((row) => getSourceRowNumber(row))"), [2, 3, 4]);
  assert.equal(scope.evaluate("isEditDateText('2025-02-29')"), false);
  assert.equal(scope.evaluate("isEditDateText('2024-02-29')"), true);
  assert.equal(scope.evaluate("isEditDateText('1900-03-01')"), true);
});

test("v4.0.0 ①a: getCurrentTable() is the edited table; its checked view is the same while nothing waits", () => {
  const scope = createScriptContext();
  v400Commit(scope, V400_FIELDS, v400Rows());
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "城市", value: "苏州" }] }); applyTableStep({ kind: "deleteRows", rows: [0] }); applyTableStep({ kind: "dropField", field: "编号" })');
  assert.deepEqual(v400Json(scope, `(() => { const t = getCurrentTable(); return {
    rows: t.rows === getDisplayRows(state.rows) && t.rows !== state.rows && t.rows.every((row, index) => index === 0 || row === state.rows[index]),
    shown: [t.rows[0]["城市"] === state.baseRows[0]["城市"], Object.values(state.rows[0]).every((value) => value === "")], fields: t.fields, version: t.version,
    deleted: [0, 1].map(t.isDeleted), dropped: ["编号", "城市"].map(t.isDropped),
    edited: [t.isEdited(2, "城市"), t.isEdited(2, "金额"), t.isEdited(1, "城市")], original: t.originalOf(2, "城市"),
    checked: [t.checked.isDeleted(0), t.checked.isDeleted(1), t.checked.isDropped("编号"), t.checked.isDropped("城市")] }; })()`), {
    rows: true, shown: [true, true], fields: V400_FIELDS, version: 3, deleted: [true, false], dropped: [true, false],
    edited: [true, false, false], original: "上海", checked: [true, false, true, false]
  });
});

test("v4.0.0 ①a: 不计入分析 remembers the rows it left out, by kind; 撤销 forgets the kind; the edit state is replaced on every commit and cleared on reset", () => {
  const scope = createScriptContext();
  v400Commit(scope, ["a", "b"], [{ a: "1", b: "x" }, { a: "1", b: "x" }, { a: "2", b: "y" }, { a: "2", b: "y" }, { a: "3", b: "z" }]);
  assert.deepEqual(v400Json(scope, "[...state.userExcluded.duplicateRows]"), []);
  assert.equal(scope.evaluate('setRowExclusion("duplicateRows", true)'), true);
  assert.deepEqual(v400Json(scope, "[...state.userExcluded.duplicateRows]"), [1, 3]);
  assert.deepEqual(v400Json(scope, "[...state.userExcluded.suspectedTotal]"), []);
  assert.equal(scope.evaluate('setRowExclusion("duplicateRows", false)'), true);
  assert.deepEqual(v400Json(scope, "[...state.userExcluded.duplicateRows]"), []);
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 4, field: "b", value: "w" }] })');
  const first = scope.evaluate("state.baseRows");
  v400Commit(scope, ["a"], [{ a: "9" }]);
  assert.equal(scope.evaluate("state.baseRows") === first, false);
  assert.deepEqual(v400Json(scope, "[state.editSteps.length, state.editPosition, state.cellEdits.size, state.dataVersion, state.checkedSteps, state.recheckPending]"), [0, 0, 0, 0, "", null]);
  scope.evaluate("resetAnalysisState()");
  assert.deepEqual(v400Json(scope, "[state.baseRows.length, state.baseParseWarnings.length, state.deletedRows.size, state.droppedFields.size, state.userExcluded.suspectedTotal.size, state.userExcluded.duplicateRows.size, Object.keys(state.baseDateOrders).length, state.exportedFingerprint, state.sourceColumns]"), [0, 0, 0, 0, 0, 0, 0, null, null]);
});

test("v4.0.0 ①a: the date order of every date column is kept at import (D4); edits.js loads between app.js and importer.js", () => {
  const scope = createScriptContext();
  v400Commit(scope, ["日", "日2", "名"], [
    { 日: "13/01/2025", 日2: "01/13/2025", 名: "a" }, { 日: "02/03/2025", 日2: "02/03/2025", 名: "b" },
    { 日: "14/01/2025", 日2: "01/14/2025", 名: "c" }, { 日: "15/01/2025", 日2: "01/15/2025", 名: "d" }
  ]);
  assert.deepEqual(v400Json(scope, "state.baseDateOrders"), { 日: "dmy", 日2: "mdy" });
  const { APP_SCRIPT_FILES } = require("./test-context.cjs");
  // v4.1.0 ②b: rules.js loads right after edits.js, before importer.js.
  assert.equal(APP_SCRIPT_FILES[5], "app/state.js");
  assert.deepEqual(APP_SCRIPT_FILES.slice(16, 20), ["app/status.js", "edits.js", "rules.js", "importer.js"]);
});

// ---- v4.0.0 ①b: refreshRowScans(), the scans of whole rows, out of commitTabularData() ----

test("v4.0.0 ①b: an import runs the three row scans through refreshRowScans(), each exactly once", () => {
  const scope = createScriptContext();
  assert.equal(scope.evaluate("typeof refreshRowScans"), "function");
  scope.evaluate(`(() => {
    globalThis.__v400Calls = [];
    for (const name of ["refreshRowScans", "countDuplicateRows", "findTotalLabelRows", "buildFormulaErrorSummary"]) {
      const original = globalThis[name];
      globalThis[name] = function (...args) { __v400Calls.push(name); return original.apply(this, args); };
    }
  })()`);
  const rows = [
    { 编号: "1", 城市: "上海", 金额: "10" },
    { 编号: "1", 城市: "上海", 金额: "10" },
    { 编号: "2", 城市: "#DIV/0!", 金额: "20" },
    { 编号: "合计", 城市: "", 金额: "40" }
  ];
  v400Commit(scope, V400_FIELDS, rows, { formulaErrors: [null, null, { 城市: "#DIV/0!" }, null] });
  assert.deepEqual(v400Json(scope, "__v400Calls"), ["refreshRowScans", "countDuplicateRows", "findTotalLabelRows", "buildFormulaErrorSummary"]);
  // Without formula errors the summary is not built, as before.
  scope.evaluate("__v400Calls.length = 0");
  v400Commit(scope, V400_FIELDS, v400Rows());
  assert.deepEqual(v400Json(scope, "__v400Calls"), ["refreshRowScans", "countDuplicateRows", "findTotalLabelRows"]);
  assert.deepEqual(v400Json(scope, "state.formulaErrors"), []);
});

test("v4.0.0 ①b: refreshRowScans() reads state.rows and state.fields and gives what the import gave", () => {
  const scope = createScriptContext();
  const rows = [
    { 编号: "1", 城市: "上海", 金额: "10" },
    { 编号: "1", 城市: "上海", 金额: "10" },
    { 编号: "2", 城市: "#N/A", 金额: "20" },
    { 编号: "1", 城市: "上海", 金额: "10" },
    { 编号: "小计", 城市: "", 金额: "30" },
    { 编号: "合计", 城市: "", 金额: "60" }
  ];
  v400Commit(scope, V400_FIELDS, rows, { rowNumbers: [2, 3, 4, 5, 6, 7], formulaErrors: [null, null, { 城市: "#N/A" }, null, null, null] });
  const scans = "({ duplicateRows: state.duplicateRows, duplicateRowGroups: state.duplicateRowGroups, totalLabelRows: state.totalLabelRows, formulaErrors: state.formulaErrors })";
  const imported = v400Json(scope, scans);
  assert.equal(imported.duplicateRows, 2);
  assert.deepEqual(imported.duplicateRowGroups, [[0, 1, 3]]);
  assert.deepEqual(imported.totalLabelRows.map((item) => [item.index, item.field, item.label]), [[4, "编号", "小计"], [5, "编号", "合计"]]);
  assert.deepEqual(imported.formulaErrors.map((item) => [item.field, item.count]), [["城市", 1]]);
  // Cleared, then scanned again from the state: the same values, new arrays.
  scope.evaluate("state.duplicateRows = -1; state.duplicateRowGroups = null; state.totalLabelRows = null; state.formulaErrors = null; refreshRowScans()");
  assert.deepEqual(v400Json(scope, scans), imported);
  // It reads state.rows, not the import's array: a row object swapped in is what it scans.
  scope.evaluate('state.rows = state.rows.slice(); state.rows[3] = { 编号: "9", 城市: "南京", 金额: "10" }; refreshRowScans()');
  assert.equal(scope.evaluate("state.duplicateRows"), 1);
  assert.deepEqual(v400Json(scope, "state.duplicateRowGroups"), [[0, 1]]);
});

// ---- v4.0.0 ②a: small functions out of the rebuild, the fifth trigger and the language switch ----

function v400Wrap(scope, names) {
  scope.evaluate(`(() => {
    globalThis.__v400Calls = [];
    for (const name of ${JSON.stringify(names)}) {
      const original = globalThis[name];
      globalThis[name] = function (...args) { __v400Calls.push(name); return original.apply(this, args); };
    }
  })()`);
}

const v400Totals = () => [
  { 编号: "1", 城市: "上海", 金额: "10" },
  { 编号: "2", 城市: "北京", 金额: "20" },
  { 编号: "2", 城市: "北京", 金额: "20" },
  { 编号: "3", 城市: "上海", 金额: "30" },
  { 编号: "合计", 城市: "", 金额: "80" }
];

test("v4.0.0 ②a: the rebuild takes its quality results from rebuildQualityFromProfiles(intersectExcludedTotals)", () => {
  const scope = createScriptContext();
  v400Commit(scope, V400_FIELDS, v400Totals());
  assert.equal(scope.evaluate("typeof rebuildQualityFromProfiles"), "function");
  scope.evaluate(`(() => {
    globalThis.__v400Args = [];
    const original = rebuildQualityFromProfiles;
    globalThis.rebuildQualityFromProfiles = function (setExclusions) { __v400Args.push(setExclusions === intersectExcludedTotals); return original.call(this, setExclusions); };
  })()`);
  scope.evaluate('setRowExclusion("suspectedTotal", true)');
  scope.evaluate('changeFieldType("城市", "ignore")');
  assert.deepEqual(v400Json(scope, "__v400Args"), [true]);
  assert.deepEqual(v400Json(scope, "state.excludedRows.suspectedTotal"), [4], "the total is still suspected and stays out");
});

test("v4.0.0 ②a: rebuildQualityFromProfiles() calls setExclusions once the totals are new, returns its result, draws nothing", () => {
  const scope = createScriptContext();
  v400Commit(scope, V400_FIELDS, v400Totals());
  scope.evaluate('state.suspectedTotals = []; state.placeholders = null; state.idDuplicates = null; state.filters = { category: { field: "城市", values: ["上海"] }, numeric: null, date: null }');
  scope.evaluate("globalThis.__v400Filters = state.filters; globalThis.__v400Done = state.analysisCompletedAt");
  v400Wrap(scope, ["refreshFormatConsistency", "renderQuality", "renderSchema", "populateControls", "resetFilterState"]);
  const result = v400Json(scope, `rebuildQualityFromProfiles(() => {
    __v400Calls.push("setExclusions:" + state.suspectedTotals.map((item) => item.index).join(","));
    return { marker: 7 };
  })`);
  assert.deepEqual(result, { marker: 7 });
  assert.deepEqual(v400Json(scope, "__v400Calls"), ["setExclusions:4", "refreshFormatConsistency"]);
  assert.equal(scope.evaluate("state.filters === __v400Filters"), true, "the filters stay");
  assert.equal(scope.evaluate("state.analysisCompletedAt === __v400Done"), true);
  assert.equal(scope.evaluate("Array.isArray(state.placeholders) && state.idDuplicates !== null"), true);
});

// ---- v4.0.0 ②b: the sixth refresh path (recheckEditedTable) and the rules of a change ----

// Rows 0 and 2 are the same, rows 1 and 4 are the same (the review's table "dup").
const V402_DUP = ["a,b", "1,x", "2,y", "1,x", "3,z", "2,y"].join("\n");
const v402Excluded = (scope) => v400Json(scope, "({ ex: state.excludedRows.duplicateRows, counted: getIncludedRows().length, asked: [...state.userExcluded.duplicateRows].sort((a, b) => a - b) })");

test("v4.0.0 ②b: undoing two steps across a left-out duplicate brings it back as left out (S10); changing the data never changes what was asked", async () => {
  const { evaluate } = await importCsvFile(V402_DUP, "dup.csv");
  const scope = { evaluate };
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "w" }] })');
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "w" }] })');
  assert.deepEqual(v400Json(scope, "state.duplicateRowGroups"), [[0, 2], [1, 4]], "the edited rows are the same again");
  assert.equal(evaluate('setRowExclusion("duplicateRows", true)'), true);
  assert.deepEqual(v402Excluded(scope), { ex: [2, 4], counted: 3, asked: [2, 4] });
  evaluate("undoTableStep()");
  assert.deepEqual(v402Excluded(scope), { ex: [4], counted: 4, asked: [2, 4] }, "row 2 is no duplicate for now");
  assert.equal(evaluate("state.excludedAgain"), null);
  evaluate("undoTableStep()");
  assert.deepEqual(v402Excluded(scope), { ex: [2, 4], counted: 3, asked: [2, 4] }, "the user left it out: it does not come back to the analysis");
  assert.equal(evaluate("state.excludedAgain"), null, "v4.1.0 ②a (U5): an undo says nothing");
  evaluate("redoTableStep()");
  assert.deepEqual(v402Excluded(scope), { ex: [4], counted: 4, asked: [2, 4] });
  // The counted rows follow the stamped array at once.
  assert.equal(evaluate("state.exclusionSourceRows === state.rows"), true);
  assert.equal(evaluate("getIncludedRows().length"), 4);
});

test("v4.0.0 ②b: a row that was never left out stays counted when it becomes a duplicate; an undone 不计入分析 does not come back (directed g, l)", async () => {
  let { evaluate } = await importCsvFile("a,b\n1,x\n1,x\n2,y\n3,z", "t.csv");
  evaluate('setRowExclusion("duplicateRows", true)');
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 3, field: "a", value: "2" }, { index: 3, field: "b", value: "y" }] })');
  assert.deepEqual(v400Json({ evaluate }, "state.duplicateRowGroups"), [[0, 1], [2, 3]]);
  assert.deepEqual(v400Json({ evaluate }, "state.excludedRows.duplicateRows"), [1], "l: the new duplicate stays in");
  assert.equal(evaluate("getIncludedRows().length"), 3);
  assert.equal(evaluate("state.excludedAgain"), null, "no sentence for a row the user never left out");

  ({ evaluate } = await importCsvFile("a,b\n1,x\n1,x\n2,y\n2,y", "t.csv"));
  evaluate('setRowExclusion("duplicateRows", true)');
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "b", value: "w" }] })');
  assert.deepEqual(v400Json({ evaluate }, "state.excludedRows.duplicateRows"), [3]);
  assert.equal(evaluate('setRowExclusion("duplicateRows", false)'), true);
  evaluate("undoTableStep()");
  assert.deepEqual(v400Json({ evaluate }, "state.excludedRows.duplicateRows"), [], "g: the rows are nobody's");
  assert.equal(evaluate("getIncludedRows().length"), 4);
});

test("v4.0.0 ②b: a deleted row is left out and in no duplicate group; deleting a group's first row makes the next one its first (D1)", async () => {
  const { evaluate } = await importCsvFile("a,b\n1,x\n2,y\n1,x\n3,z\n4,w\n1,x\n2,y", "t.csv");
  const scope = { evaluate };
  assert.deepEqual(v400Json(scope, "state.duplicateRowGroups"), [[0, 2, 5], [1, 6]]);
  evaluate('applyTableStep({ kind: "deleteRows", rows: [0, 1] })');
  assert.deepEqual(v400Json(scope, "state.duplicateRowGroups"), [[2, 5]]);
  assert.equal(evaluate("state.duplicateRows"), 1);
  assert.deepEqual(v400Json(scope, "listExclusionCandidates('duplicateRows')"), [5]);
  assert.deepEqual(v400Json(scope, "[...getExcludedIndexSet()].sort((a, b) => a - b)"), [0, 1]);
  assert.equal(evaluate("getIncludedRows().length"), 5);
  assert.equal(evaluate("countExcludedRows()"), 0, "a deleted row is no row left out");
  assert.match(evaluate("dom.qualitySummary.innerHTML"), /重复行[^<]*<\/span>\s*<strong>1<|重复行：1|重复行 1/);
  evaluate("undoTableStep()");
  assert.deepEqual(v400Json(scope, "state.duplicateRowGroups"), [[0, 2, 5], [1, 6]]);
  assert.equal(evaluate("state.duplicateRows"), 3);
  assert.equal(evaluate("getIncludedRows().length"), 7);
});

test("v4.0.0 ②b: 不计入分析 never remembers a deleted row (R32); the deleted total is no candidate", async () => {
  let { evaluate } = await importCsvFile(V402_DUP, "dup.csv");
  const scope = () => ({ evaluate });
  evaluate('applyTableStep({ kind: "deleteRows", rows: [4] })');
  assert.deepEqual(v400Json(scope(), "listExclusionCandidates('duplicateRows')"), [2]);
  evaluate('setRowExclusion("duplicateRows", true)');
  assert.deepEqual(v402Excluded(scope()), { ex: [2], counted: 3, asked: [2] });
  evaluate("undoTableStep()");
  assert.deepEqual(v402Excluded(scope()), { ex: [2], counted: 4, asked: [2] }, "the row brought back was never asked for");
  assert.equal(evaluate("state.excludedAgain"), null);

  ({ evaluate } = await importCsvFile("地区,金额\n东,10\n西,20\n南,30\n合计,60", "t.csv"));
  assert.deepEqual(v400Json(scope(), "listExclusionCandidates('suspectedTotal')"), [3]);
  evaluate('applyTableStep({ kind: "deleteRows", rows: [3] })');
  assert.deepEqual(v400Json(scope(), "listExclusionCandidates('suspectedTotal')"), [], "D3 乙: deleted, it is blank to the checks");
  assert.deepEqual(v400Json(scope(), "state.suspectedTotals.map((item) => item.index)"), [], "D3 乙: not found either");
  assert.equal(evaluate('setRowExclusion("suspectedTotal", true)'), false);
  assert.deepEqual(v400Json(scope(), "[...state.userExcluded.suspectedTotal]"), []);
  evaluate("undoTableStep()");
  assert.deepEqual(v400Json(scope(), "state.excludedRows.suspectedTotal"), []);
  assert.equal(evaluate("getIncludedRows().length"), 4);
});

test("v4.0.0 ②b: rows left out again by a change get a sentence and 仍要计入 (D2, D5), in both languages; 仍要计入 forgets only them", async () => {
  const { evaluate, context } = await importCsvFile(V402_DUP, "dup.csv");
  const scope = { evaluate };
  evaluate('setRowExclusion("duplicateRows", true)');
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "w" }] })');
  assert.equal(evaluate("dom.duplicateExclusionMessage.textContent"), "", "a row no longer repeated says nothing");
  // v4.1.0 ②a (U5): an undo only goes back: the row is left out again as asked, unsaid; so is the redo.
  evaluate("undoTableStep()");
  assert.deepEqual([evaluate("state.excludedAgain"), evaluate("dom.duplicateExclusionMessage.textContent"), v402Excluded(scope)], [null, "", { ex: [2, 4], counted: 3, asked: [2, 4] }]);
  evaluate("redoTableStep()");
  assert.deepEqual([evaluate("state.excludedAgain"), evaluate("dom.duplicateExclusionMessage.textContent")], [null, ""]);
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "x" }] })');
  assert.deepEqual(v400Json(scope, "state.excludedAgain"), { duplicateRows: [2] });
  assert.equal(evaluate("dom.duplicateExclusionMessage.textContent"), "第 4 行又和别的行重复，你之前选了不计入，所以没有计入分析。");
  assert.equal(evaluate('dom.duplicateExclusionMessage.classList.contains("hidden")'), false);
  const button = /<button[^>]*data-exclusion-again="true"[^>]*>仍要计入<\/button>/;
  assert.match(evaluate("dom.duplicateExclusionAction.innerHTML"), button);
  evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.equal(evaluate("dom.duplicateExclusionMessage.textContent"), "Row 4 is a duplicate of another row again; you chose to leave it out before, so it is not counted in the analysis.");
  assert.match(evaluate("dom.duplicateExclusionAction.innerHTML"), /data-exclusion-again="true"[^>]*>Count them anyway<\/button>/);
  evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  // Clicked: through the quality page's delegated click.
  put(context, "__againButton", { dataset: { exclusionKind: "duplicateRows", exclusionAgain: "true" } });
  evaluate("handleExclusionClick({ target: { closest: () => __againButton } })");
  assert.deepEqual(v402Excluded(scope), { ex: [4], counted: 4, asked: [4] }, "only row 2 is forgotten");
  assert.equal(evaluate("state.excludedAgain"), null);
  assert.equal(evaluate("dom.duplicateExclusionMessage.textContent"), "已撤销：1 行重复的行重新计入分析，参与分析的行 3 → 4。");
  assert.doesNotMatch(evaluate("dom.duplicateExclusionAction.innerHTML"), /data-exclusion-again/);
  assert.equal(evaluate("state.editPosition"), 2, "not a step: the two steps above are still where they were");
  assert.equal(evaluate("state.editSteps.length"), 2);
});

test("v4.0.0 ②b: the sentence of rows left out again ends when the user decides on the kind or a rebuild comes; 仍要计入 then does nothing", async () => {
  for (const after of ['setRowExclusion("duplicateRows", false)', 'changeFieldType("a", "category")']) {
    const { evaluate } = await importCsvFile(V402_DUP, "dup.csv");
    evaluate('setRowExclusion("duplicateRows", true)');
    evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "w" }] })');
    evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "x" }] })');
    assert.deepEqual(v400Json({ evaluate }, "state.excludedAgain"), { duplicateRows: [2] });
    evaluate(after);
    assert.equal(evaluate("state.excludedAgain"), null, after);
    assert.doesNotMatch(evaluate("dom.duplicateExclusionAction.innerHTML"), /data-exclusion-again/, after);
    const before = evaluate("JSON.stringify([state.excludedRows, [...state.userExcluded.duplicateRows], dom.duplicateExclusionMessage.textContent])");
    assert.equal(evaluate('countExcludedAgainAnyway("duplicateRows")'), false, after);
    assert.equal(evaluate("JSON.stringify([state.excludedRows, [...state.userExcluded.duplicateRows], dom.duplicateExclusionMessage.textContent])"), before, after);
  }
});

const V402_E1 = "日期,金额\n" + ["13/01/2025", "05/02/2025", "06/03/2025", "07/04/2025", "08/05/2025", "09/06/2025"].map((d, i) => `${d},${i + 1}`).join("\n");

test("v4.0.0 ②b: a date column read day first keeps its order when one cell is changed to month first (D4, the review's E1)", async () => {
  const { evaluate } = await importCsvFile(V402_E1, "e1.csv");
  const scope = { evaluate };
  const read = () => v400Json(scope, "({ type: getFieldProfile('日期').typeKey, order: getFieldProfile('日期').dateStrategy.order, failures: getFieldProfile('日期').conversionFailureCount, dates: state.rows.map((row) => { const d = parseFieldDate('日期', row['日期']); return d ? d.toISOString().slice(0, 10) : null; }) })");
  assert.deepEqual(read(), { type: "date", order: "dmy", failures: 0, dates: ["2025-01-13", "2025-02-05", "2025-03-06", "2025-04-07", "2025-05-08", "2025-06-09"] });
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "日期", value: "01/13/2025" }] })');
  assert.deepEqual(read(), { type: "date", order: "dmy", failures: 1, dates: [null, "2025-02-05", "2025-03-06", "2025-04-07", "2025-05-08", "2025-06-09"] }, "the other rows are not read month first");
  // The rebuild of the column settings keeps it too.
  evaluate('changeFieldType("金额", "category")');
  assert.deepEqual(read(), { type: "date", order: "dmy", failures: 1, dates: [null, "2025-02-05", "2025-03-06", "2025-04-07", "2025-05-08", "2025-06-09"] });
  evaluate("undoTableStep()");
  assert.deepEqual(read(), { type: "date", order: "dmy", failures: 0, dates: ["2025-01-13", "2025-02-05", "2025-03-06", "2025-04-07", "2025-05-08", "2025-06-09"] });
  assert.equal(evaluate("'keptOrder' in getFieldProfile('日期').dateStrategy"), false, "the import's own order carries no mark");
});

test("v4.0.0 ②b: a column that was no date column at import infers its order when it becomes one (D4)", async () => {
  const { evaluate } = await importCsvFile("日期,金额\n" + ["x", "y", "z", "u", "v", "w"].map((d, i) => `${d},${i + 1}`).join("\n"), "t.csv");
  assert.equal(evaluate("getFieldProfile('日期').typeKey"), "category");
  evaluate('applyTableStep({ kind: "cells", cells: ["01/13/2025", "02/05/2025", "03/06/2025", "04/07/2025", "05/08/2025", "06/09/2025"].map((value, index) => ({ index, field: "日期", value })) })');
  assert.equal(evaluate("getFieldProfile('日期').typeKey"), "date");
  assert.equal(evaluate("getFieldProfile('日期').dateStrategy.order"), "mdy");
  assert.equal(evaluate("parseFieldDate('日期', '02/05/2025').toISOString().slice(0, 10)"), "2025-02-05");
});

test("v4.0.0 ②b: a removed column reads as ignore, counts no blanks, gives no blank finding and lights no 恢复自动识别 (R28)", async () => {
  const { evaluate } = await importCsvFile("编号,空列,备注,国家\n" + Array.from({ length: 20 }, (_, i) => `${i + 1},,${i % 2 ? "" : "x" + i},中国`).join("\n"), "e3.csv");
  const scope = { evaluate };
  const look = () => v400Json(scope, "({ total: state.totalMissing, layer: qualityOf('totalMissing'), others: state.checkupOthers.map((item) => [item.kind, (item.fields || []).map((f) => f.field || f)]), restore: listManualFieldTypes().length > 0, manual: Object.keys(state.manualFieldTypes || {}), types: state.profiles.map((p) => p.typeKey) })");
  const before = look();
  assert.equal(before.total, 30);
  assert.ok(JSON.stringify(before.others).includes("空列"), JSON.stringify(before.others));
  evaluate('applyTableStep({ kind: "dropField", field: "空列" })');
  const after = look();
  assert.equal(after.total, 10);
  assert.equal(after.layer, 10);
  assert.ok(!JSON.stringify(after.others).includes("空列"), JSON.stringify(after.others));
  assert.equal(after.restore, false);
  assert.deepEqual(after.manual, []);
  assert.equal(after.types[1], "ignore");
  assert.doesNotMatch(evaluate("dom.qualityTable.innerHTML"), /空列/);
  assert.match(evaluate("dom.qualitySummary.innerHTML"), /10/);
  // 恢复自动识别 itself keeps the column ignored.
  evaluate("restoreAutomaticFieldTypes()");
  assert.equal(evaluate("getFieldProfile('空列').typeKey"), "ignore");
  evaluate("undoTableStep()");
  assert.deepEqual(look(), before);
});

test("v4.0.0 ②b: a row with a changed cell gives no reading warning (F); undone, the warning is back", async () => {
  const { evaluate } = await importCsvFile("a,b,c\n1,x,1\n2,y\n3,z,3\n4,w,4", "t.csv");
  const warned = () => v400Json({ evaluate }, "state.parseWarnings.map((warning) => warning.row)");
  assert.deepEqual(warned(), [3]);
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "q" }] })');
  assert.deepEqual(warned(), [3], "another row changed: the warning stays");
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "b", value: "y2" }] })');
  assert.deepEqual(warned(), []);
  assert.deepEqual(v400Json({ evaluate }, "state.baseParseWarnings.map((warning) => warning.row)"), [3]);
  assert.equal(evaluate("qualityOf('parseWarnings').length"), 0, "the quality layer reads it");  evaluate("undoTableStep()");
  assert.deepEqual(warned(), [3]);
});

test("v4.0.0 ②b: in an Excel date column a text cell changed to a date is a date cell, and the column reads it (R7, directed i)", async () => {
  const worksheet = XLSX.utils.aoa_to_sheet([["日", "值"], [45000, 1], [45001, 2], ["x", 3], [45003, 4], [45004, 5], [45005, 6]]);
  for (const row of [2, 3, 5, 6, 7]) worksheet["A" + row].z = "yyyy-mm-dd";
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "S");
  const { evaluate } = await importWorkbookFile(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }), "d.xlsx");
  assert.equal(evaluate("getFieldProfile('日').typeKey"), "date");
  assert.equal(evaluate("getFieldProfile('日').conversionFailureCount"), 1);
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "日", value: "2025-01-05" }] })');
  assert.equal(evaluate("Boolean(state.sourceDateCells.get(state.rows[2]) && state.sourceDateCells.get(state.rows[2])['日'])"), true);
  assert.equal(evaluate("getFieldProfile('日').conversionFailureCount"), 0);
});

test("v4.0.0 ②b: the 数据 module reads getCurrentTable(); a change keeps its page and draws the changed cell (directed j, m, o)", async () => {
  let { evaluate } = await importCsvFile("a,b\n1,x\n2,y", "t.csv");
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "改" }] })');
  assert.equal(evaluate("getCurrentTable().rows[0].b"), "改");
  assert.equal(evaluate("getDataAreaRows() === getCurrentTable().rows"), true);
  ({ evaluate } = await importCsvFile("a,b\n" + Array.from({ length: 250 }, (_, i) => `${i},x${i}`).join("\n"), "t.csv"));
  evaluate('state.dataPage = 2; renderDataArea(); showModule("dataSection")');
  assert.doesNotMatch(evaluate("dom.dataTable.innerHTML"), /改/);
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 60, field: "b", value: "改" }] })');
  assert.equal(evaluate("state.dataPage"), 2);
  assert.match(evaluate("dom.dataTable.innerHTML"), /data-row="60" data-col="1"[^>]*>改</);
});

test("v4.0.0 ②b: a place repaired by a change leaves the jump bar, which stays at its number (directed n, q)", async () => {
  const { evaluate } = await importCsvFile("a,b\n" + Array.from({ length: 30 }, (_, i) => (i % 5 === 2 ? "约" + i : i) + ",x" + i).join("\n"), "t.csv");
  evaluate('showModule("dataSection"); openDataJump({ cardKind: "conversion" })');
  assert.equal(evaluate("state.dataJump.items.length"), 6);
  evaluate("stepDataJump(1); stepDataJump(1)");
  const here = evaluate("state.dataJump.items[state.dataJump.position].index");
  evaluate(`applyTableStep({ kind: "cells", cells: [{ index: ${here}, field: "a", value: "5" }] })`);
  assert.equal(evaluate("state.dataJump.items.length"), 5);
  assert.equal(evaluate("state.dataJump.position"), 2);
  assert.equal(evaluate(`state.dataJump.marks.has(${here})`), false);
});

test("v4.0.0 ②b (v4.2.0 ②): a total a type change cleared is left out again when it is back; a later change leaves it out too", async () => {
  const { evaluate } = await importCsvFile("名称,金额\n甲,10\n乙,20\n丙,30\n合计,60", "t.csv");
  assert.deepEqual(v400Json({ evaluate }, "state.suspectedTotals.map((item) => item.index)"), [3]);
  assert.equal(evaluate('setRowExclusion("suspectedTotal", true)'), true);
  evaluate("changeFieldType('金额', 'category');");
  assert.deepEqual(v400Json({ evaluate }, "state.suspectedTotals.map((item) => item.index)"), [], "no total without a number to check");
  assert.deepEqual(v400Json({ evaluate }, "[...state.userExcluded.suspectedTotal]"), [3], "what the user asked is kept");
  assert.equal(evaluate("getIncludedRows().length"), 4);
  evaluate("changeFieldType('金额', 'numeric');");
  assert.deepEqual(v400Json({ evaluate }, "state.suspectedTotals.map((item) => item.index)"), [3]);
  assert.deepEqual(v400Json({ evaluate }, "state.excludedRows.suspectedTotal"), [3], "left out again, as after a change of the table");
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "名称", value: "丁" }] })');
  assert.deepEqual(v400Json({ evaluate }, "state.excludedRows.suspectedTotal"), [3]);
  assert.equal(evaluate("getIncludedRows().length"), 3);
});

test("v4.0.0 ②b: a changed cell that held a formula error is no formula error any more; undone, it is back", async () => {
  const worksheet = XLSX.utils.aoa_to_sheet([["名称", "金额"], ["甲", 1], ["乙", 2], ["丙", 3]]);
  worksheet.B3 = { t: "e", v: 7 };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "S");
  const { evaluate } = await importWorkbookFile(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }), "f.xlsx");
  assert.deepEqual(v400Json({ evaluate }, "qualityOf('formulaErrors').map((item) => [item.field, item.count])"), [["金额", 1]]);
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "金额", value: "2" }] })');
  assert.deepEqual(v400Json({ evaluate }, "qualityOf('formulaErrors')"), [], "the changed cell is no error");
  evaluate("undoTableStep()");
  assert.deepEqual(v400Json({ evaluate }, "qualityOf('formulaErrors').map((item) => [item.field, item.count])"), [["金额", 1]]);
});

// The addendum: places only a break showed CI could not see.
const V402C_BLANKS = "编号,备注,金额\n1,,10\n2,x,20\n3,,30\n3,,30\n4,,40";

test("v4.0.0 ②c: a removed column's blanks are in no quality layer total, report line or problem row kind (B3, B9, B12)", async () => {
  const { evaluate } = await importCsvFile(V402C_BLANKS, "t.csv");
  assert.equal(evaluate('setRowExclusion("duplicateRows", true)'), true);
  assert.equal(evaluate("getQualityLayer().totalMissing"), 3);
  evaluate('applyTableStep({ kind: "dropField", field: "备注" })');
  assert.equal(evaluate("state.totalMissing"), 0);
  assert.equal(evaluate("getQualityLayer().totalMissing"), 0, "B3: the layer counts no blank of the removed column");
  const report = v400Json({ evaluate }, "(() => { const data = buildReportData(new Date()); return { total: data.quality.totalMissing, fields: data.quality.missingByField.map((item) => item.field) }; })()");
  assert.equal(report.total, 0);
  assert.equal(report.fields.includes("备注"), false, "B9: the report lists no blanks of it");
  assert.deepEqual(v400Json({ evaluate }, "listProblemCategories().filter((item) => item.kind === 'missing').map((item) => item.field)"), [], "B12");
});

test("v4.0.0 ②c: a column given a type by hand and then removed lights no 恢复自动识别 (B10)", async () => {
  const { evaluate } = await importCsvFile("名称,金额,数量\n甲,1,5\n乙,2,6\n丙,3,7", "t.csv");
  evaluate("changeFieldType('金额', 'category');");
  assert.equal(evaluate("listManualFieldTypes().length > 0"), true);
  evaluate('applyTableStep({ kind: "dropField", field: "金额" })');
  assert.equal(evaluate("listManualFieldTypes().length > 0"), false);
  evaluate("undoTableStep()");
  assert.equal(evaluate("listManualFieldTypes().length > 0"), true);
});

test("v4.0.0 ②c: in a year-named date column whose order the change would turn, the 按空值处理 preview is what confirming gives (B11)", async () => {
  const text = "年份,金额\n" + ["13/01/2025", "05/02/2025", "06/03/2025", "07/04/2025", "08/05/2025", "09/06/2025", "N/A"].map((d, i) => `${d},${i + 1}`).join("\n");
  const { evaluate } = await importCsvFile(text, "t.csv");
  assert.equal(evaluate("getFieldProfile('年份').typeKey"), "date");
  assert.equal(evaluate("getFieldProfile('年份').dateStrategy.order"), "dmy");
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "年份", value: "01/13/2025" }] })');
  assert.equal(evaluate("getFieldProfile('年份').dateStrategy.keptOrder"), true, "the values now would read month first");
  assert.equal(evaluate("getFieldProfile('年份').typeKey"), "category", "5 dates of 7 values");
  assert.deepEqual(v400Json({ evaluate }, "state.placeholders.map((entry) => [entry.field, entry.key])"), [["年份", "N/A"]]);
  const preview = v400Json({ evaluate }, "(() => { const p = previewPlaceholderConfirmation('年份', ['N/A']); return [p.typeKey, p.missingCount, p.conversionFailureCount]; })()");
  evaluate("confirmAllCommonPlaceholders()");
  const actual = v400Json({ evaluate }, "(() => { const p = getFieldProfile('年份'); return [p.typeKey, p.missingCount, p.conversionFailureCount]; })()");
  assert.deepEqual(actual, ["date", 1, 1], "the month-first cell is no date under the kept order");
  assert.deepEqual(preview, actual);
});

test("v4.0.0 ②c: a change keeps the manual types; the touched column's scans and the total labels are made again (f, b, c)", async () => {
  let { evaluate } = await importCsvFile("城市,金额,数量,日期\n北京,1,5,2025-01-02\n上海,2,6,2025-01-03\n北京,3,7,2025/01/04\n广州,4,8,2025-01-05\n合计,10,26,2025-01-06", "t.csv");
  evaluate("changeFieldType('数量', 'category');");
  assert.equal(evaluate("state.dateStyles.length"), 1);
  assert.deepEqual(v400Json({ evaluate }, "state.totalLabelRows.map((item) => item.index)"), [4]);
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "日期", value: "2025-01-04" }, { index: 3, field: "数量", value: "9" }, { index: 4, field: "城市", value: "深圳" }] })');
  assert.equal(evaluate("getFieldProfile('数量').typeKey"), "category", "f: the manual type stays");
  assert.equal(evaluate("state.manualFieldTypes['数量']"), "category");
  assert.equal(evaluate("state.dateStyles.length"), 0, "b: the date column's scan is made again");
  assert.deepEqual(v400Json({ evaluate }, "state.totalLabelRows"), [], "c: the total labels are found again");
});

test("v4.0.0 ③: while an IME composes, no key is taken on the cell or in the editor (R23); its end opens the editor with the text", async () => {
  const scope = await v403Open();
  put(scope.context, "__key", v403Key);
  for (const composing of ["isComposing: true", "keyCode: 229"]) {
    for (const key of ["Enter", "F2", "Delete", "Backspace", "ArrowDown", "ArrowRight"]) {
      assert.equal(scope.evaluate(`handleDataCellInputKeydown(__key(${JSON.stringify(key)}, { ${composing} }))`), false, `${composing} ${key}`);
    }
  }
  assert.deepEqual([v403(scope, "state.dataCell"), scope.evaluate("state.dataCellEdit"), v403Steps(scope)], [{ row: 0, col: 1 }, null, 0]);
  // The composition's text, as compositionend gives it: the editor opens on the cell with it.
  scope.evaluate('dom.dataCellInput.value = "北京"; takeDataCellInput(dom.dataCellInput.value)');
  assert.deepEqual([v403(scope, "state.dataCellEdit"), scope.evaluate("dom.dataCellEditor.value"), scope.evaluate("dom.dataCellInput.value")], [{ row: 0, col: 1, field: "b", start: "x" }, "北京", ""]);
  for (const composing of ["isComposing: true", "keyCode: 229"]) {
    for (const key of ["Enter", "Tab", "Escape"]) {
      assert.equal(scope.evaluate(`handleDataCellEditorKeydown(__key(${JSON.stringify(key)}, { ${composing} }))`), false, `${composing} ${key}`);
    }
  }
  assert.deepEqual([scope.evaluate("Boolean(state.dataCellEdit)"), v403Steps(scope)], [true, 0]);
  // Then Enter, not composing: the change, the next row (no bar).
  assert.equal(scope.evaluate('handleDataCellEditorKeydown(__key("Enter"))'), true);
  assert.deepEqual([scope.evaluate("state.rows[0].b"), v403Steps(scope), v403(scope, "state.dataCell"), scope.evaluate("state.dataCellEdit")], ["北京", 1, { row: 1, col: 1 }, null]);
  // script.js: what is typed reaches the editor only when no composition is going on; compositionend brings the rest.
  const script = fs.readFileSync(path.join(REPO_ROOT, "script.js"), "utf8").replace(/\r\n/g, "\n");
  assert.ok(script.includes('dom.dataCellInput.addEventListener("input", (event) => {\n  if (!event.isComposing) takeDataCellInput(dom.dataCellInput.value);\n});'));
  assert.ok(script.includes('dom.dataCellInput.addEventListener("compositionend", () => takeDataCellInput(dom.dataCellInput.value));'));
  assert.ok(script.includes('dom.dataCellInput.addEventListener("keydown", handleDataCellInputKeydown);'));
  assert.ok(script.includes('dom.dataCellEditor.addEventListener("keydown", handleDataCellEditorKeydown);'));
});

test("v4.0.0 ③: Delete and Backspace make the selected cell blank, one step each; a blank cell is no step; the selection stays", async () => {
  const scope = await v403Open(V403_TABLE, [0, 0]);
  put(scope.context, "__key", v403Key);
  assert.equal(scope.evaluate('handleDataCellInputKeydown(__key("Delete"))'), true);
  assert.deepEqual([scope.evaluate("state.rows[0].a"), v403Steps(scope), v403(scope, "state.dataCell"), scope.evaluate("state.dataCellEdit")], ["", 1, { row: 0, col: 0 }, null]);
  scope.evaluate('handleDataCellInputKeydown(__key("ArrowDown")); handleDataCellInputKeydown(__key("Backspace"))');
  assert.deepEqual([scope.evaluate("state.rows[1].a"), v403Steps(scope), v403(scope, "state.dataCell")], ["", 2, { row: 1, col: 0 }]);
  // Row 3's b is blank already.
  scope.evaluate("selectDataCell(2, 1)");
  scope.evaluate('handleDataCellInputKeydown(__key("Delete"))');
  assert.equal(v403Steps(scope), 2);
  // One undo gives one cell back.
  scope.evaluate("undoTableStep()");
  assert.deepEqual([scope.evaluate("state.rows[0].a"), scope.evaluate("state.rows[1].a")], ["", "2"]);
});

test("v4.0.0 ③: the editor holds the cell's text as it is; the same text is no step; Esc changes nothing; Tab goes right; a line break gets a box of lines", async () => {
  const scope = await v403Open(V403_TABLE, [1, 1]);
  put(scope.context, "__key", v403Key);
  // Enter opens the editor with the spaces at the ends.
  assert.equal(scope.evaluate('handleDataCellInputKeydown(__key("Enter"))'), true);
  assert.deepEqual([scope.evaluate("dom.dataCellEditor.value"), scope.evaluate("dom.dataCellEditor.rows"), scope.evaluate('dom.dataCellEditor.classList.contains("is-multiline")')], [" y ", 1, false]);
  // The caret after the text, nothing selected (a key adds to it); typed text too.
  assert.deepEqual(v403(scope, "__cells.caret"), [3, 3]);
  assert.equal(textOf(scope, "dataEditMessage"), "回车 改好并到下一行 · Esc 取消");
  // The same text: no step, by Enter or by a press elsewhere.
  scope.evaluate('handleDataCellEditorKeydown(__key("Enter"))');
  assert.deepEqual([v403Steps(scope), v403(scope, "state.dataCell"), textOf(scope, "dataEditMessage")], [0, { row: 2, col: 1 }, ""]);
  scope.evaluate("startDataCellEdit(1, 1); finishDataCellEdit()");
  assert.equal(v403Steps(scope), 0);
  // Another text, then Esc: nothing changes, the cell stays selected.
  scope.evaluate('startDataCellEdit(1, 1); dom.dataCellEditor.value = "z"; handleDataCellEditorKeydown(__key("Escape"))');
  assert.deepEqual([scope.evaluate("state.rows[1].b"), v403Steps(scope), v403(scope, "state.dataCell"), scope.evaluate("state.dataCellEdit")], [" y ", 0, { row: 1, col: 1 }, null]);
  // Tab: the change, then the cell to the right; Shift+Tab to the left.
  scope.evaluate('selectDataCell(1, 0); startDataCellEdit(1, 0); dom.dataCellEditor.value = "20"; handleDataCellEditorKeydown(__key("Tab"))');
  assert.deepEqual([scope.evaluate("state.rows[1].a"), v403Steps(scope), v403(scope, "state.dataCell")], ["20", 1, { row: 1, col: 1 }]);
  scope.evaluate('startDataCellEdit(1, 1); dom.dataCellEditor.value = "y"; handleDataCellEditorKeydown(__key("Tab", { shiftKey: true }))');
  assert.deepEqual([scope.evaluate("state.rows[1].b"), v403Steps(scope), v403(scope, "state.dataCell")], ["y", 2, { row: 1, col: 0 }]);
  // A text with a line break: two lines, and Alt+回车 in the hint; Alt+Enter adds a line, no change yet.
  scope.evaluate("startDataCellEdit(3, 1)");
  assert.deepEqual([scope.evaluate("dom.dataCellEditor.value"), scope.evaluate("dom.dataCellEditor.rows"), scope.evaluate('dom.dataCellEditor.classList.contains("is-multiline")')], ["p\nq", 2, true]);
  assert.equal(textOf(scope, "dataEditMessage"), "回车 改好并到下一行 · Esc 取消 · Alt+回车 换行");
  assert.equal(scope.evaluate('handleDataCellEditorKeydown(__key("Enter", { altKey: true }))'), true);
  assert.deepEqual([scope.evaluate("dom.dataCellEditor.value"), scope.evaluate("dom.dataCellEditor.rows"), v403Steps(scope)], ["p\nq\n", 3, 2]);
  scope.evaluate('handleDataCellEditorKeydown(__key("Enter"))');
  assert.deepEqual([scope.evaluate("state.rows[3].b"), v403Steps(scope)], ["p\nq\n", 3]);
  // A one-line cell gets Alt+Enter too (R49).
  scope.evaluate('startDataCellEdit(4, 1); handleDataCellEditorKeydown(__key("Enter", { altKey: true }))');
  assert.deepEqual([scope.evaluate("dom.dataCellEditor.value"), scope.evaluate("dom.dataCellEditor.rows")], ["v\n", 2]);
  scope.evaluate('handleDataCellEditorKeydown(__key("Escape"))');
  // In English.
  scope.evaluate('setInterfaceLanguage("en"); startDataCellEdit(3, 1)');
  assert.equal(textOf(scope, "dataEditMessage"), "Enter to save and go to the next row · Esc to cancel · Alt+Enter for a new line");
});

test("v4.0.0 ③: a press on another cell, another page, another module or the language keeps the editor's text as a change", async () => {
  const rows = Array.from({ length: 60 }, (_, index) => `${index},w${index}`).join("\n");
  for (const [name, code] of [
    ["press", "put"],
    ["page", 'goToDataPage("next")'],
    ["module", 'showModule("qualitySection")'],
    ["language", "switchInterfaceLanguage()"]
  ]) {
    const scope = await v403Open(`a,b\n${rows}`, [3, 1]);
    scope.evaluate('startDataCellEdit(3, 1); dom.dataCellEditor.value = "kept"');
    if (code === "put") {
      put(scope.context, "__press", { target: { closest: (selector) => (selector === "td[data-row]" ? { dataset: { row: "7", col: "0" } } : null) }, preventDefault() {} });
      scope.evaluate("handleDataTablePointerDown(__press)");
    } else {
      scope.evaluate(code);
    }
    assert.deepEqual([scope.evaluate("state.rows[3].b"), v403Steps(scope), scope.evaluate("state.dataCellEdit")], ["kept", 1, null], name);
    if (code === "put") assert.deepEqual(v403(scope, "state.dataCell"), { row: 7, col: 0 });
  }
});

test("v4.0.0 ③: Enter with the bar goes to the first place after the cell (R31): a repaired place does not make it skip one, an earlier place either; a press elsewhere stays", async () => {
  const fresh = async () => {
    const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
    withFakeDataCells(scope);
    put(scope.context, "__key", v403Key);
    scope.evaluate('showModule("dataSection")');
    openCard(scope, "conversion");
    return scope;
  };
  const fix = (field) => (field === "日期" ? "2025-01-01" : "100");
  const at = (scope) => { const jump = jumpState(scope); return jump.items[jump.position]; };
  let scope = await fresh();
  const items = jumpState(scope).items;
  assert.equal(items.length, 22);
  const fields = JSON.parse(scope.evaluate("JSON.stringify(state.fields)"));
  const edit = (item, value, key = "Enter") => scope.evaluate(`startDataCellEdit(${item.index}, ${fields.indexOf(item.field)}); dom.dataCellEditor.value = ${JSON.stringify(value)}; handleDataCellEditorKeydown(__key(${JSON.stringify(key)}))`);
  // At the 4th place, repaired: the 5th one is next, now the 4th of 21.
  for (let i = 0; i < 3; i += 1) scope.evaluate("stepDataJump(1)");
  edit(items[3], fix(items[3].field));
  assert.deepEqual([jumpState(scope).items.length, jumpState(scope).position, at(scope), v403(scope, "state.dataCell")], [21, 3, items[4], { row: items[4].index, col: fields.indexOf(items[4].field) }]);
  assert.equal(jumpBar(scope).position, "第 4 / 21 处");
  // Not repaired (still no number): it stays in the list behind, the next one is next.
  edit(items[4], "约5");
  assert.deepEqual([jumpState(scope).items.length, at(scope)], [21, items[5]]);
  // At the 9th place the user repairs the 3rd: the 4th is next (now the 3rd of 20), none skipped.
  for (let i = 0; i < 4; i += 1) scope.evaluate("stepDataJump(1)");
  assert.deepEqual(at(scope), items[9]);
  edit(items[2], fix(items[2].field));
  assert.deepEqual([jumpState(scope).items.length, jumpState(scope).position, at(scope)], [20, 2, items[4]]);
  // A press elsewhere (blur) on the place it is at, repaired: the bar stays where it was, the first place after it.
  scope.evaluate("stepDataJump(1)");
  assert.deepEqual(at(scope), items[5]);
  scope.evaluate(`startDataCellEdit(${items[5].index}, ${fields.indexOf(items[5].field)}); dom.dataCellEditor.value = ${JSON.stringify(fix(items[5].field))}; finishDataCellEdit()`);
  assert.deepEqual([jumpState(scope).items.length, at(scope)], [19, items[6]]);
  // 下一处 pressed while editing (R31): the change, and that is the step; the click after it takes none.
  scope.evaluate(`startDataCellEdit(${items[6].index}, ${fields.indexOf(items[6].field)}); dom.dataCellEditor.value = ${JSON.stringify(fix(items[6].field))}`);
  scope.evaluate("handleDataJumpStepPointerDown(); stepDataJump(1)");
  assert.deepEqual([jumpState(scope).items.length, at(scope), scope.evaluate("state.dataJumpStepTaken")], [18, items[7], false]);
  // The swallowed click shows that place as a step would: selected, its input focused.
  assert.deepEqual([v403(scope, "state.dataCell"), scope.context.__cells.focused], [{ row: items[7].index, col: fields.indexOf(items[7].field) }, "dataCellInput"]);
  scope.evaluate("stepDataJump(1)");
  assert.deepEqual(at(scope), items[8], "the next click steps again");
  // The last place repaired by Enter: no place after it, the next row.
  scope = await fresh();
  const last = items[21];
  scope.evaluate(`openDataJump({ cardKind: "conversion", index: ${last.index}, field: ${JSON.stringify(last.field)} })`);
  scope.evaluate(`startDataCellEdit(${last.index}, ${fields.indexOf(last.field)}); dom.dataCellEditor.value = ${JSON.stringify(fix(last.field))}; handleDataCellEditorKeydown(__key("Enter"))`);
  assert.deepEqual(v403(scope, "state.dataCell"), { row: last.index + 1, col: fields.indexOf(last.field) });
  // With the bar, the hint says 下一处.
  scope.evaluate(`startDataCellEdit(${items[0].index}, ${fields.indexOf(items[0].field)})`);
  assert.equal(textOf(scope, "dataEditMessage"), "回车 改好并到下一处 · Esc 取消");
});

test("v4.0.0 ③: a removed column's cells are not changed, with the sentence in the 数据 module", async () => {
  const scope = await v403Open();
  put(scope.context, "__key", v403Key);
  scope.evaluate('setDataEditMessage("")');
  // A removed column.
  scope.evaluate('applyTableStep({ kind: "dropField", field: "b" })');
  const steps = v403Steps(scope);
  for (const code of ["startDataCellEdit(0, 1)", 'selectDataCell(0, 1); handleDataCellInputKeydown(__key("Delete"))']) {
    scope.evaluate('setDataEditMessage("")');
    scope.evaluate(code);
    assert.deepEqual([scope.evaluate("state.dataCellEdit"), v403Steps(scope), textOf(scope, "dataEditMessage")], [null, steps, "「b」这一列已去掉，恢复这一列后才能改。"], code);
  }
  // Column a still can be changed.
  assert.equal(scope.evaluate("startDataCellEdit(0, 0)"), true);
});

test("v4.0.0 ③: a changed cell has the triangle and says what it was; a blank one says （空值）; undone, neither", async () => {
  const scope = await v403Open();
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "x2" }, { index: 2, field: "b", value: "new" }] })');
  const html = scope.elements.get("dataTable").innerHTML;
  assert.ok(html.includes('<td data-row="0" data-col="1" class="is-edited" title="原来是：x">x2</td>'), html.slice(0, 600));
  assert.ok(html.includes('<td data-row="2" data-col="1" class="is-edited" title="原来是：（空值）">new</td>'));
  assert.ok(html.includes('<td data-row="0" data-col="0">1</td>'));
  scope.evaluate('setInterfaceLanguage("en")');
  assert.ok(scope.elements.get("dataTable").innerHTML.includes('title="Was: (Blank)"'));
  scope.evaluate("undoTableStep()");
  assert.doesNotMatch(scope.elements.get("dataTable").innerHTML, /is-edited|title=/);
});

test("v4.0.0 ③: the selected cell's input is named for a screen reader, and named again when the selection, the cell or the language changes", async () => {
  const scope = await v403Open(V403_TABLE, [0, 0]);
  put(scope.context, "__key", v403Key);
  const label = () => scope.context.__cells.label;
  const inside = () => scope.evaluate("__cells.parent.get(dom.dataCellInput)");
  assert.deepEqual([label(), inside()], ["第 2 行「a」：1", "0:0"]);
  scope.evaluate('handleDataCellInputKeydown(__key("ArrowRight"))');
  assert.deepEqual([label(), inside()], ["第 2 行「b」：x", "0:1"]);
  scope.evaluate('handleDataCellInputKeydown(__key("ArrowDown")); handleDataCellInputKeydown(__key("ArrowDown"))');
  assert.deepEqual([label(), inside()], ["第 4 行「b」：（空值）", "2:1"]);
  scope.evaluate('takeDataCellInput("满"); handleDataCellEditorKeydown(__key("Escape"))');
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "满" }] })');
  assert.equal(label(), "第 4 行「b」：满");
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(label(), "Row 4, “b”: 满");
  scope.evaluate("undoTableStep()");
  assert.equal(label(), "Row 4, “b”: (Blank)");
  // The editor is named without the text, which it holds itself.
  assert.equal(scope.evaluate("formatDataCellLabel(4, \"b\", null)"), "Row 4, “b”");
});

test("v4.0.0 ③: the line over the table says a column is read another way now, and only after the change that did it; in both languages", async () => {
  const { evaluate } = await importCsvFile("城市,数\n北京,a\n上海,b\n广州,c\n北京,d\n天津,e", "t.csv");
  const notice = () => [evaluate("dom.dataEditNotice.textContent"), evaluate('dom.dataEditNotice.classList.contains("hidden")')];
  assert.deepEqual(notice(), ["", true]);
  evaluate("applyTableStep({ kind: 'cells', cells: [0, 1, 2, 3, 4].map((index) => ({ index, field: '数', value: String(index + 1) })) })");
  assert.equal(evaluate("dom.dataEditNotice.innerHTML"), "<span>「数」现在按数字读了。</span>");
  assert.equal(notice()[1], false);
  evaluate('setInterfaceLanguage("en")');
  assert.equal(evaluate("dom.dataEditNotice.innerHTML"), "<span>“数” is now read as numbers.</span>");
  evaluate('setInterfaceLanguage("zh")');
  // A change that reads nothing another way: the line goes.
  evaluate("applyTableStep({ kind: 'cells', cells: [{ index: 0, field: '城市', value: '深圳' }] })");
  assert.deepEqual(notice(), ["", true]);
  // Undone twice: 数 is text again.
  evaluate("undoTableStep(); undoTableStep()");
  assert.equal(evaluate("dom.dataEditNotice.innerHTML"), "<span>「数」现在按文字读了。</span>");
  // A removed column is not “read another way”.
  evaluate("applyTableStep({ kind: 'dropField', field: '数' })");
  assert.deepEqual(notice(), ["", true]);
});

test("v4.0.0 ③: rows left out again by a change are said over the table with 仍要计入 (D2); after it, 已恢复计入 N 行; both languages", async () => {
  const { evaluate, context } = await importCsvFile(V402_DUP, "dup.csv");
  evaluate('setRowExclusion("duplicateRows", true)');
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "w" }] })');
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "x" }] })');
  const again = evaluate("formatExcludedAgain('duplicateRows', [4])");
  assert.equal(again, "第 4 行又和别的行重复，你之前选了不计入，所以没有计入分析。");
  assert.equal(evaluate("dom.dataEditNotice.innerHTML"), `<span>${again}</span> <button type="button" class="secondary-button row-exclusion-button" data-exclusion-kind="duplicateRows" data-exclusion-again="true">仍要计入</button>`);
  evaluate('setInterfaceLanguage("en")');
  assert.match(evaluate("dom.dataEditNotice.innerHTML"), /^<span>Row 4 is a duplicate of another row again; [^<]+<\/span> <button [^>]+>Count them anyway<\/button>$/);
  evaluate('setInterfaceLanguage("zh")');
  put(context, "__againButton", { dataset: { exclusionKind: "duplicateRows", exclusionAgain: "true" } });
  evaluate("handleDataEditNoticeClick({ target: { closest: () => __againButton } })");
  assert.equal(evaluate("dom.dataEditNotice.innerHTML"), "<span>已恢复计入 1 行重复的行，参与分析的行 3 → 4。</span>");
  evaluate('setInterfaceLanguage("en")');
  assert.equal(evaluate("dom.dataEditNotice.innerHTML"), "<span>1 duplicate row counts in the analysis again; rows in analysis 3 → 4.</span>");
  evaluate('setInterfaceLanguage("zh")');
  // The next change replaces the line.
  evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "q" }] })');
  assert.equal(evaluate('dom.dataEditNotice.classList.contains("hidden")'), true);
});

test("v4.0.0 ③: another import, or a failed one, takes away the line over the table, the editor's line and the open editor (contract 5)", async () => {
  for (const next of ["new file", "failed import"]) {
    const scope = await importCsvFile(V402_DUP, "dup.csv");
    withFakeDataCells(scope);
    scope.evaluate('showModule("dataSection"); setRowExclusion("duplicateRows", true)');
    scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "w" }] })');
    scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "b", value: "x" }] })');
    scope.evaluate("selectDataCell(0, 1); startDataCellEdit(0, 1)");
    // Before: the line over the table, the editor's line and the editor in the cell.
    assert.deepEqual([scope.evaluate('dom.dataEditNotice.classList.contains("hidden")'), textOf(scope, "dataEditMessage") !== "", scope.context.__cells.parent.get(scope.evaluate("dom.dataCellEditor"))], [false, true, "0:1"], next);
    if (next === "new file") commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "b.csv");
    else scope.evaluate('beginImport(); showError("文件中没有可分析的数据。", state.activeImportId)');
    assert.deepEqual([
      scope.evaluate('dom.dataEditNotice.classList.contains("hidden")'), scope.evaluate("dom.dataEditNotice.innerHTML"), textOf(scope, "dataEditMessage"),
      ["dataCellInput", "dataCellEditor"].map((id) => scope.context.__cells.parent.get(scope.evaluate(`dom.${id}`))), scope.evaluate("state.dataCellEdit")
    ], [true, "", "", ["holder", "holder"], null], next);
  }
});

// ---- v4.0.0 ③b: the fixes after ③ ----

test("v4.0.0 ③b: a cell with \\r\\n or \\r, opened and closed as the browser gives its text (\\n), is no step; a real change is one, written with \\n", async () => {
  const scope = await v403Open("a,b\n1,\"a\r\nb\"\n2,\"a\rb\"\n3,x", [0, 1]);
  put(scope.context, "__key", v403Key);
  assert.deepEqual(v403(scope, "state.rows.map((row) => row.b)"), ["a\r\nb", "a\rb", "x"]);
  for (const [row, how] of [[0, "Enter"], [1, "Enter"], [0, "blur"], [1, "blur"]]) {
    scope.evaluate(`startDataCellEdit(${row}, 1); dom.dataCellEditor.value = "a\\nb"`);
    if (how === "Enter") scope.evaluate('handleDataCellEditorKeydown(__key("Enter"))');
    else scope.evaluate("finishDataCellEdit()");
    assert.deepEqual([v403Steps(scope), scope.evaluate("state.cellEdits.size")], [0, 0], `${row} ${how}`);
  }
  assert.doesNotMatch(scope.elements.get("dataTable").innerHTML, /is-edited/);
  scope.evaluate('startDataCellEdit(0, 1); dom.dataCellEditor.value = "a\\nc"; handleDataCellEditorKeydown(__key("Enter"))');
  assert.deepEqual([v403Steps(scope), v403(scope, "state.rows[0].b")], [1, "a\nc"]);
});

test("v4.0.0 ③b (Y1): a changed cell whose text had \", < and & says so in its title, escaped; the table keeps its cells", async () => {
  const scope = await importCsvFile('a,b\n1,"x""<b>&y"\n2,z', "t.csv");
  scope.evaluate('showModule("dataSection"); applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "q" }] })');
  const html = scope.elements.get("dataTable").innerHTML;
  assert.ok(html.includes('<td data-row="0" data-col="1" class="is-edited" title="原来是：x&quot;&lt;b&gt;&amp;y">q</td>'), html);
  assert.equal((html.match(/<td/g) || []).length, 6);
  assert.doesNotMatch(html, /<b>/);
});

test("v4.0.0 ③b (Y4): a changed formula error cell of an Excel file says the error it had, with （公式错误）, in both languages", async () => {
  const scope = await importWorkbookFile(buildErrorWorkbook([["名", "说明"], ["A", { e: 42 }], ["B", "好"]]));
  scope.evaluate('showModule("dataSection"); applyTableStep({ kind: "cells", cells: [{ index: 0, field: "说明", value: "补" }] })');
  assert.match(scope.elements.get("dataTable").innerHTML, /<td data-row="0" data-col="1" class="is-edited" title="原来是：#N\/A（公式错误）">补<\/td>/);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.match(scope.elements.get("dataTable").innerHTML, /title="Was: #N\/A \(formula error\)">补<\/td>/);
});

test("v4.0.0 ③b (Y5): a changed cell opens with its new text, not the imported one; closed unchanged, no step", async () => {
  const scope = await v403Open();
  put(scope.context, "__key", v403Key);
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "x2" }] })');
  scope.evaluate("startDataCellEdit(0, 1)");
  assert.equal(scope.evaluate("dom.dataCellEditor.value"), "x2");
  scope.evaluate('handleDataCellEditorKeydown(__key("Enter"))');
  scope.evaluate("startDataCellEdit(0, 1); finishDataCellEdit()");
  assert.deepEqual([v403Steps(scope), v403(scope, "state.rows[0].b")], [1, "x2"]);
});

test("v4.0.0 ③b: the 数据 table's row column takes only the width it needs (width: 1%), so it never covers the cells on a narrow screen", () => {
  const css = repoFile("style.css");
  const rule = css.match(/\.data-table \.data-line,\s*\.data-table \.data-line-head \{([^}]*)\}/);
  assert.ok(rule, "the rule of the row column");
  assert.match(rule[1], /\bwidth: 1%;/);
});

test("v4.0.0 ③b: the editor's line is in the pager row under the table and takes no room while empty, so the table never moves", () => {
  const html = indexHtmlSource();
  const pager = html.match(/<div id="dataPager" class="row-pager">\s*<p id="dataPageInfo"[^>]*><\/p>\s*<div class="data-go-to">[^\n]*<\/div>\s*<p id="dataEditMessage" class="data-edit-message" role="status"><\/p>\s*<div class="row-pager-buttons">/);
  assert.ok(pager, "#dataEditMessage between #dataPageInfo and the buttons");
  assert.equal((html.match(/id="dataEditMessage"/g) || []).length, 1);
  const css = repoFile("style.css");
  assert.match(css, /\.data-edit-message:empty \{\s*display: none;\s*\}/);
  assert.doesNotMatch(css, /\.data-edit-message \{\s*min-height/);
});

// ---- v4.0.0 ④: undo, redo, their keys and the list of the changes ----
// The bar as the page shows it: [undo gray, redo gray, the changes' button hidden, its text, the list hidden].
const v404Bar = (scope) => v403(scope, '[dom.dataUndo.disabled, dom.dataRedo.disabled, dom.dataChanges.classList.contains("hidden"), dom.dataChanges.textContent, dom.dataChangeList.classList.contains("hidden")]');
// The list's lines: [the text, gray (undone)], newest first.
// ⑥: a line cut at 60 characters also has title and aria-label (checked by v406Named), skipped here.
const v404Lines = (scope) => [...scope.elements.get("dataChangeItems").innerHTML.matchAll(/<li( class="is-undone")?><button type="button" class="data-change-item" data-step="(\d+)"(?: title="[^"]*" aria-label="[^"]*")?>([^<]*)<\/button><\/li>/g)].map(([, undone, step, text]) => [Number(step), text, Boolean(undone)]);
// aria-expanded of the changes' button (the fake page keeps no attributes).
const v404Expanded = (scope) => { put(scope.context, "__expanded", []); scope.evaluate('dom.dataChanges.setAttribute = (name, value) => { if (name === "aria-expanded") __expanded.push(value); }'); return () => scope.context.__expanded.slice(-1)[0]; };

test("v4.0.0 ④: undo and redo are gray when there is nothing to undo or redo; 改动 N 处 only with a change, N the cells, rows and columns changed now", async () => {
  const scope = await v403Open();
  assert.deepEqual(v404Bar(scope), [true, true, true, "", true]);
  scope.evaluate(v404Change([{ index: 0, field: "b", value: "x2" }]));
  assert.deepEqual(v404Bar(scope), [false, true, false, "改动 1 处 ›", true]);
  // One step of two cells counts two; a row deleted and a column removed one each (R18).
  scope.evaluate(v404Change([{ index: 1, field: "a", value: "20" }, { index: 2, field: "a", value: "30" }]));
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [4] }); applyTableStep({ kind: "dropField", field: "b" })');
  assert.deepEqual(v404Bar(scope), [false, true, false, "改动 5 处 ›", true]);
  // A cell changed back to its imported text is no change any more.
  scope.evaluate(v404Change([{ index: 1, field: "a", value: "2" }]));
  assert.equal(v404Bar(scope)[3], "改动 4 处 ›");
  // Rows left out of the analysis have their own undo: not counted.
  scope.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(v404Bar(scope)[3], "改动 4 处 ›");
  // Undo all: redo only, the button gone; a redo brings both back; a new change drops what was undone.
  scope.evaluate("while (state.editPosition) undoTableStep()");
  assert.deepEqual(v404Bar(scope), [true, false, true, "", true]);
  scope.evaluate("redoTableStep()");
  assert.deepEqual(v404Bar(scope), [false, false, false, "改动 1 处 ›", true]);
  scope.evaluate(v404Change([{ index: 4, field: "a", value: "50" }]));
  assert.deepEqual(v404Bar(scope), [false, true, false, "改动 2 处 ›", true]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(v404Bar(scope)[3], "2 changes ›");
  scope.evaluate("undoTableStep()");
  assert.equal(v404Bar(scope)[3], "1 change ›");
  // A new file, the list open: all gray and gone again.
  scope.evaluate("toggleDataChangeList()");
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "b.csv");
  assert.deepEqual(v404Bar(scope), [true, true, true, "", true]);
  assert.equal(textOf(scope, "dataChangeItems"), "");
});

test("v4.0.0 ④ (R41): undo and redo select the cell of the step and bring it into view; from the bar the focus stays on the button until it turns gray, then goes to the cell", async () => {
  const scope = await v403Open();
  const log = withFakeDataCells(scope);
  scope.evaluate(v404Change([{ index: 0, field: "b", value: "x2" }]) + "; " + v404Change([{ index: 3, field: "a", value: "40" }]) + "; selectDataCell(1, 1)");
  log();
  scope.context.__cells.focused = null;
  // Undo from the bar: the cell of the step undone (row 3, a); undo is not gray yet, the focus stays.
  assert.equal(scope.evaluate("moveDataStep(-1, dom.dataUndo)"), true);
  assert.deepEqual([v403(scope, "state.dataCell"), scope.evaluate("state.rows[3].a"), scope.context.__cells.focused], [{ row: 3, col: 0 }, "4", null]);
  assert.ok(log().includes('3:0 scroll {"block":"nearest","inline":"nearest","behavior":"instant"}'));
  // The last undo turns it gray: the focus goes to the cell.
  assert.equal(scope.evaluate("moveDataStep(-1, dom.dataUndo)"), true);
  assert.deepEqual([v403(scope, "state.dataCell"), scope.evaluate("state.rows[0].b"), scope.evaluate("dom.dataUndo.disabled"), scope.context.__cells.focused], [{ row: 0, col: 1 }, "x", true, "dataCellInput"]);
  assert.equal(scope.evaluate("moveDataStep(-1, dom.dataUndo)"), false);
  // Redo from the bar the same way: row 0 first (focus stays), then row 3 (redo gray: the cell).
  scope.context.__cells.focused = null;
  scope.evaluate("selectDataCell(4, 0, { focus: false })");
  assert.equal(scope.evaluate("moveDataStep(1, dom.dataRedo)"), true);
  assert.deepEqual([v403(scope, "state.dataCell"), scope.context.__cells.focused], [{ row: 0, col: 1 }, null]);
  assert.equal(scope.evaluate("moveDataStep(1, dom.dataRedo)"), true);
  assert.deepEqual([v403(scope, "state.dataCell"), scope.evaluate("state.rows[3].a"), scope.context.__cells.focused], [{ row: 3, col: 0 }, "40", "dataCellInput"]);
  // A key: the cell takes the focus at once.
  scope.context.__cells.focused = null;
  assert.equal(scope.evaluate("moveDataStep(-1)"), true);
  assert.deepEqual([v403(scope, "state.dataCell"), scope.context.__cells.focused], [{ row: 3, col: 0 }, "dataCellInput"]);
  // A row step selects its row in the selected column; a column step its column in the selected row.
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [2] }); applyTableStep({ kind: "dropField", field: "a" }); selectDataCell(4, 1)');
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual(v403(scope, "state.dataCell"), { row: 4, col: 0 });
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual(v403(scope, "state.dataCell"), { row: 2, col: 0 });
  // An open editor is done first, then undone: the text typed is the step undone.
  scope.evaluate('startDataCellEdit(1, 1); dom.dataCellEditor.value = "yy"; moveDataStep(-1)');
  assert.deepEqual([scope.evaluate("state.dataCellEdit"), v403(scope, "state.rows[1].b"), scope.evaluate("state.editSteps.length - state.editPosition")], [null, " y ", 1]);
});

test("v4.0.0 ④ (spec 5.1): Ctrl+Z / ⌘Z undo, Ctrl+Y / ⌘⇧Z / Ctrl+Shift+Z redo, only in the 数据 module and not in a box one types in", async () => {
  const scope = await v403Open();
  scope.evaluate(v404Change([{ index: 0, field: "b", value: "x2" }]));
  put(scope.context, "__box", { closest: (selector) => (selector.includes("input") ? {} : null) });
  put(scope.context, "__button", { closest: () => null });
  const key = (key, more, target = "dom.dataCellInput") => {
    let prevented = false;
    put(scope.context, "__prevent", () => { prevented = true; });
    const taken = scope.evaluate(`handleDataSectionKeydown({ key: ${JSON.stringify(key)}, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ${more ? `${more}, ` : ""}target: ${target}, preventDefault: __prevent })`);
    return [taken, prevented, scope.evaluate("state.editPosition")];
  };
  assert.deepEqual(key("z", "ctrlKey: true"), [true, true, 0]);
  assert.deepEqual(key("y", "ctrlKey: true"), [true, true, 1]);
  assert.deepEqual(key("z", "metaKey: true"), [true, true, 0]);
  assert.deepEqual(key("Z", "metaKey: true, shiftKey: true"), [true, true, 1]);
  assert.deepEqual(key("z", "ctrlKey: true", "__button"), [true, true, 0]);
  assert.deepEqual(key("Z", "ctrlKey: true, shiftKey: true", "__button"), [true, true, 1]);
  // Not taken: a box one types in (the go-to box, the editor), no Ctrl or ⌘, with Alt, while composing, other keys.
  for (const [k, more, target] of [["z", "ctrlKey: true", "__box"], ["z", "", "dom.dataCellInput"], ["z", "ctrlKey: true, altKey: true", "dom.dataCellInput"], ["z", "ctrlKey: true, isComposing: true", "dom.dataCellInput"], ["z", "ctrlKey: true, keyCode: 229", "dom.dataCellInput"], ["x", "ctrlKey: true", "dom.dataCellInput"], ["y", "ctrlKey: true, shiftKey: true", "dom.dataCellInput"]]) {
    assert.deepEqual(key(k, more, target), [false, false, 1], `${k} ${more} ${target}`);
  }
  // The keys reach the module's handler: the cell's input does not take Ctrl / ⌘ keys.
  assert.equal(scope.evaluate('handleDataCellInputKeydown({ key: "z", ctrlKey: true, preventDefault() {} })'), false);
  const script = repoFile("script.js");
  assert.ok(script.includes('dom.dataSection.addEventListener("keydown", handleDataSectionKeydown);'));
  assert.ok(script.includes('dom.dataUndo.addEventListener("click", () => moveDataStep(-1, dom.dataUndo));'));
  assert.ok(script.includes('dom.dataRedo.addEventListener("click", () => moveDataStep(1, dom.dataRedo));'));
});

test("v4.0.0 ④ (R18, R44): the list of the changes, newest first, one line a step, undone ones gray with （已撤销）, in both languages", async () => {
  const scope = await v403Open("a,b,c<d\n1,x,\n2, y ,\n3,,\n4,\"p\nq\",\n5,v,", [0, 1]);
  scope.evaluate([
    v404Change([{ index: 0, field: "b", value: "x2" }]),
    v404Change([{ index: 2, field: "b", value: "z" }]),
    v404Change([{ index: 3, field: "b", value: "p q" }]),
    v404Change([{ index: 1, field: "a", value: "" }]),
    v404Change([{ index: 0, field: "c<d", value: "1&2" }, { index: 1, field: "c<d", value: "3" }]),
    v404Change([{ index: 4, field: "b", value: "长".repeat(61) }]),
    'applyTableStep({ kind: "deleteRows", rows: [4] })',
    'applyTableStep({ kind: "restoreRows", rows: [4] })',
    'applyTableStep({ kind: "deleteRows", rows: [1, 3] })',
    'applyTableStep({ kind: "dropField", field: "c<d" })',
    'applyTableStep({ kind: "restoreField", field: "c<d" })',
    "undoTableStep(); undoTableStep()"
  ].join("; "));
  const expanded = v404Expanded(scope);
  scope.evaluate("toggleDataChangeList()");
  assert.deepEqual([scope.evaluate('dom.dataChangeList.classList.contains("hidden")'), expanded()], [false, "true"]);
  // File rows: the header is row 1, the cell with a line break takes rows 5 and 6, so the last record is row 7.
  const zh = [
    [10, "恢复「c&lt;d」（已撤销）", true],
    [9, "去掉「c&lt;d」（已撤销）", true],
    [8, "删除 2 行（第 3、5 行）", false],
    [7, "恢复第 7 行", false],
    [6, "删除第 7 行", false],
    [5, `第 7 行「b」v → ${"长".repeat(60)}…`, false],
    [4, "改了 2 格", false],
    [3, "第 3 行「a」2 → （空值）", false],
    [2, "第 5 行「b」p↵q → p q", false],
    [1, "第 4 行「b」（空值） → z", false],
    [0, "第 2 行「b」x → x2", false]
  ];
  assert.deepEqual(v404Lines(scope), zh);
  assert.equal((scope.elements.get("dataChangeItems").innerHTML.match(/<li/g) || []).length, 11);
  // Switching the language draws the open list again.
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(v404Lines(scope).map(([, text]) => text), [
    "Restored “c&lt;d” (undone)", "Removed “c&lt;d” (undone)", "Deleted 2 rows (rows 3, 5)", "Restored row 7", "Deleted row 7",
    `Row 7, “b”: v → ${"长".repeat(60)}…`, "Changed 2 cells", "Row 3, “a”: 2 → (Blank)", "Row 5, “b”: p↵q → p q", "Row 4, “b”: (Blank) → z", "Row 2, “b”: x → x2"
  ]);
  // The texts of the list as format.js gives them: a surrogate pair is never cut.
  assert.equal(scope.evaluate(`formatDataChangeText(${JSON.stringify("😀".repeat(61))})`), `${"😀".repeat(60)}…`);
  assert.equal(scope.evaluate('formatDataChangeText("a\\r\\nb\\rc\\nd")'), "a↵b↵c↵d");
});

test("v4.0.0 ④ (R44): a line of the list shows its cell, row or column and undoes nothing; Esc or a press elsewhere closes the list", async () => {
  const scope = await v403Open();
  withFakeDataCells(scope);
  scope.evaluate(v404Change([{ index: 3, field: "b", value: "pq" }]) + '; applyTableStep({ kind: "deleteRows", rows: [4] }); selectDataCell(0, 0); toggleDataChangeList()');
  const click = (step) => scope.evaluate(`handleDataChangeListClick({ target: { closest: () => ({ dataset: { step: "${step}" } }) } })`);
  click(0);
  assert.deepEqual([v403(scope, "state.dataCell"), scope.evaluate('dom.dataChangeList.classList.contains("hidden")'), scope.evaluate("state.editPosition"), scope.context.__cells.focused], [{ row: 3, col: 1 }, true, 2, "dataCellInput"]);
  scope.evaluate("toggleDataChangeList()");
  click(1);
  assert.deepEqual([v403(scope, "state.dataCell"), scope.evaluate("state.editPosition")], [{ row: 4, col: 1 }, 2]);
  // Esc: closed, the focus back on the button.
  const expanded = v404Expanded(scope);
  put(scope.context, "__focus", []);
  scope.evaluate('dom.dataChanges.focus = () => __focus.push("dataChanges"); toggleDataChangeList()');
  scope.evaluate('handleDataChangeListKeydown({ key: "Escape", preventDefault() {} })');
  assert.deepEqual([scope.evaluate('dom.dataChangeList.classList.contains("hidden")'), scope.context.__focus, expanded()], [true, ["dataChanges"], "false"]);
  // A press in the list or on its button keeps it; anywhere else closes it.
  scope.evaluate("toggleDataChangeList()");
  scope.evaluate('handleDataChangeListOutside({ target: { closest: (selector) => (selector === "#dataChangeList, #dataChanges" ? {} : null) } })');
  assert.equal(scope.evaluate('dom.dataChangeList.classList.contains("hidden")'), false);
  scope.evaluate("handleDataChangeListOutside({ target: { closest: () => null } })");
  assert.deepEqual([scope.evaluate('dom.dataChangeList.classList.contains("hidden")'), textOf(scope, "dataChangeItems")], [true, ""]);
  // Undo everything: the button and the list go.
  scope.evaluate("toggleDataChangeList(); undoTableStep(); undoTableStep()");
  assert.deepEqual(v404Bar(scope), [true, false, true, "", true]);
  const script = repoFile("script.js");
  for (const line of ['dom.dataChanges.addEventListener("click", () => toggleDataChangeList());', 'dom.dataChangeList.addEventListener("click", handleDataChangeListClick);', 'dom.dataChangeList.addEventListener("keydown", handleDataChangeListKeydown);', 'window.addEventListener("pointerdown", handleDataChangeListOutside);']) {
    assert.ok(script.includes(line), line);
  }
});

test("v4.0.0 ④: the bar is at the right of the table's name (v4.2.0 ⑤), the list under it with its sentence; their English", () => {
  const html = indexHtmlSource();
  assert.match(html, /<div class="data-toolbar">\s*<h2 id="dataSectionTitle" tabindex="-1">数据表<\/h2>\s*<button id="dataOnlyProblems"[^>]*><span>只看有问题的行<\/span><span id="dataOnlyProblemsCount" class="data-only-count"><\/span><\/button>\s*<button id="dataHowToOpen"[^>]*>怎么操作<\/button>\s*<span id="dataEditBar" class="data-edit-bar" role="group" aria-label="改动">\s*<button id="dataUndo" class="secondary-button" type="button" aria-label="撤销" disabled><span aria-hidden="true">↶<\/span><span class="data-edit-word">撤销<\/span><\/button>\s*<button id="dataRedo" class="secondary-button" type="button" aria-label="重做" disabled><span aria-hidden="true">↷<\/span><span class="data-edit-word">重做<\/span><\/button>\s*<button id="dataChanges" class="secondary-button hidden" type="button" aria-expanded="false" aria-controls="dataChangeList"><\/button>\s*<button id="dataStandardize" class="secondary-button" type="button">统一写法…<\/button>\s*<\/span>\s*<div id="dataChangeList" class="data-change-list hidden" role="group" aria-label="改动列表"><ol id="dataChangeItems" class="data-change-items"><\/ol><p class="data-change-note">只在这个页面里，刷新或换文件会丢。<\/p><button id="dataChangeExport" class="text-button data-change-export" type="button">导出改动清单<\/button><\/div>\s*<\/div>/);
  const css = repoFile("style.css");
  assert.match(css, /\.data-edit-bar \{[^}]*margin-left: auto;/);
  assert.match(css, /\.data-change-list \{[^}]*position: absolute;[^}]*top: 100%;[^}]*right: 0;[^}]*width: min\(420px, 100%\);/);
  assert.match(css, /\.data-toolbar \{\s*display: flex;\s*position: relative;/);
});

// ---- v4.0.0 ⑤: deleting and restoring a row from its row cell's menu ----
// [row index, file row, the row's classes, its tag] of each row on the 数据 module's page.
const v405Rows = (scope) => [...scope.elements.get("dataTable").innerHTML.matchAll(/<tr(?: class="([^"]*)")?><td class="data-line">([^<]*)(?:<span class="data-excluded-tag">([^<]*)<\/span>)?<\/td><td data-row="(\d+)"/g)]
  .map(([, classes = "", line, tag = "", index]) => [Number(index), line, classes, tag]);
// The menu: [hidden, its row, its item, its note, the note hidden].
const v405Menu = (scope) => v403(scope, '[dom.dataRowMenu.classList.contains("hidden"), state.dataRowMenu, dom.dataRowMenuAction.textContent, dom.dataRowMenuNote.textContent, dom.dataRowMenuNote.classList.contains("hidden")]');
const V405_DUP = "k,v\na,1\nb,2\na,1\nc,3\nb,2\nd,4";
const V405_NOTE = "导出时不要，分析里也不算；随时能恢复。";

test("v4.0.0 ⑤ (spec 5.1): a deleted row stays in its place, gray, struck through, 已删除 by its number; the page line counts the deleted rows", async () => {
  const scope = await v403Open();
  const note = () => textOf(scope, "dataPageInfo");
  assert.equal(note(), "第 1 / 1 页，共 5 行");
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [2] })');
  assert.deepEqual(v405Rows(scope), [[0, "2", "", ""], [1, "3", "", ""], [2, "4", "is-deleted", "已删除"], [3, "5", "", ""], [4, "7", "", ""]]);
  assert.equal(note(), "第 1 / 1 页，共 5 行，删掉了 1 行");
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(v405Rows(scope)[2], [2, "4", "is-deleted", "Deleted"]);
  assert.equal(note(), "Page 1 of 1, 5 rows, 1 deleted");
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0, 4] })');
  assert.equal(note(), "Page 1 of 1, 5 rows, 3 deleted");
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(note(), "第 1 / 1 页，共 5 行，删掉了 3 行");
  // Undone: nothing deleted, the half about them goes.
  scope.evaluate("undoTableStep(); undoTableStep()");
  assert.deepEqual(v405Rows(scope).map((row) => row[2]), ["", "", "", "", ""]);
  assert.equal(note(), "第 1 / 1 页，共 5 行");
  assert.equal(scope.evaluate("formatDataPageInfo(1, 1, 1, 1, 0)"), "第 1 / 1 页，共 1 行，删掉了 1 行");
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(scope.evaluate("formatDataPageInfo(1, 1, 1, 1, 0)"), "Page 1 of 1, 1 row, 1 deleted");
  assert.equal(scope.evaluate("formatDataPageInfo(1, 247, 12345, 1234, 2)"), "Page 1 of 247, 12,345 rows, 1,234 deleted, 2 excluded from analysis");
});

test("v4.0.0 ⑤ (spec 3.2): a total left out, then deleted, is deleted: 已删除, not 不计入, and the page line counts it once, as deleted; undone, 不计入 again", async () => {
  const scope = await v403Open("名称,金额\na,1\nb,2\nc,3\n合计,6", [0, 0]);
  scope.evaluate('setRowExclusion("suspectedTotal", true)');
  assert.deepEqual(v405Rows(scope)[3], [3, "5", "is-excluded", "不计入"]);
  assert.equal(textOf(scope, "dataPageInfo"), "第 1 / 1 页，共 4 行，不计入分析 1 行");
  // D3 乙: the deleted total is blank to the checks, so not found; no candidate to leave out (spec 3.1), not counted.
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [3] })');
  assert.deepEqual([scope.evaluate("state.suspectedTotals.length"), scope.evaluate("[...state.excludedRows.suspectedTotal].join()"), scope.evaluate("getIncludedRows().length")], [0, "", 3]);
  assert.deepEqual(v405Rows(scope)[3], [3, "5", "is-deleted", "已删除"]);
  assert.equal(textOf(scope, "dataPageInfo"), "第 1 / 1 页，共 4 行，删掉了 1 行");
  scope.evaluate("undoTableStep()");
  assert.deepEqual(v405Rows(scope)[3], [3, "5", "is-excluded", "不计入"]);
});

test("v4.0.0 ⑤ (spec 5.1, D3): a row cell's menu: 删除这一行 with its note, or 恢复这一行 on a deleted row; its item is one step, the focus back on the row cell", async () => {
  const scope = await v403Open();
  const log = withFakeDataCells(scope);
  put(scope.context, "__menuLabel", []);
  scope.evaluate('dom.dataRowMenu.setAttribute = (name, value) => { if (name === "aria-label") __menuLabel.push(value); }');
  assert.deepEqual(v405Menu(scope), [true, null, "", "", false]);
  assert.equal(scope.evaluate("openDataRowMenu(1, { focus: false })"), true);
  assert.deepEqual(v405Menu(scope), [false, 1, "删除这一行", V405_NOTE, false]);
  assert.equal(scope.context.__menuLabel.slice(-1)[0], "第 3 行");
  // The language: the open menu is drawn again.
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(v405Menu(scope), [false, 1, "Delete this row", "Left out of the export and the analysis; you can restore it at any time.", false]);
  assert.equal(scope.context.__menuLabel.slice(-1)[0], "Row 3");
  scope.evaluate('setInterfaceLanguage("zh")');
  log();
  // The item: the row deleted, one step; the menu closed and empty; the focus back on the row cell.
  assert.equal(scope.evaluate("Boolean(applyDataRowMenu())"), true);
  assert.deepEqual([v403(scope, "state.editSteps.map((step) => [step.kind, step.rows])"), v403(scope, "[...state.deletedRows]")], [[["deleteRows", [1]]], [1]]);
  assert.deepEqual(v405Menu(scope), [true, null, "", "", false]);
  assert.ok(log().includes('line 1 focus 0 {"preventScroll":true}'));
  assert.deepEqual(v405Rows(scope)[1], [1, "3", "is-deleted", "已删除"]);
  // A deleted row's menu restores it (no note), one step more.
  scope.evaluate("openDataRowMenu(1, { focus: false })");
  assert.deepEqual(v405Menu(scope), [false, 1, "恢复这一行", "", true]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(v405Menu(scope)[2], "Restore this row");
  scope.evaluate('setInterfaceLanguage("zh")');
  scope.evaluate("applyDataRowMenu()");
  assert.deepEqual([v403(scope, "state.editSteps.map((step) => step.kind)"), v403(scope, "[...state.deletedRows]"), v405Rows(scope)[1]], [["deleteRows", "restoreRows"], [], [1, "3", "", ""]]);
  // Undo and redo take the steps back and forth, as any step.
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual(v405Rows(scope)[1], [1, "3", "is-deleted", "已删除"]);
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual(v405Rows(scope)[1], [1, "3", "", ""]);
  scope.evaluate("moveDataStep(1)");
  assert.deepEqual(v405Rows(scope)[1], [1, "3", "is-deleted", "已删除"]);
  // Opened with the focus: on the item.
  put(scope.context, "__itemFocus", 0);
  scope.evaluate("dom.dataRowMenuAction.focus = () => { __itemFocus += 1; }; openDataRowMenu(0)");
  assert.equal(scope.context.__itemFocus, 1);
  // A row not on the page drawn has no menu.
  scope.evaluate("closeDataRowMenu({ focus: false })");
  assert.equal(scope.evaluate("openDataRowMenu(99)"), false);
  assert.equal(v405Menu(scope)[0], true);
});

test("v4.0.0 ⑤: the menu by a click, Enter or Space on a row cell; Esc back to the row cell; a press elsewhere closes it; while the editor is open the press takes the row, the change is done, then the menu opens", async () => {
  const scope = await v403Open();
  const log = withFakeDataCells(scope);
  const click = (row) => scope.evaluate(`handleDataLineClick({ target: ${v405Line(row)} })`);
  assert.equal(click(3), true);
  assert.deepEqual(v405Menu(scope).slice(0, 3), [false, 3, "删除这一行"]);
  // The same row cell again closes it; another row's opens that row's.
  assert.equal(click(3), true);
  assert.deepEqual(v405Menu(scope).slice(0, 2), [true, null]);
  click(3);
  click(0);
  assert.deepEqual(v405Menu(scope).slice(0, 2), [false, 0]);
  // Not a row cell: nothing.
  assert.equal(scope.evaluate("handleDataLineClick({ target: { closest: () => null } })"), false);
  // Enter or Space; not with a modifier, while composing, another key, or elsewhere.
  scope.evaluate("closeDataRowMenu({ focus: false })");
  const key = (k, more = "", target = v405Line(2)) => {
    let prevented = false;
    put(scope.context, "__prevent", () => { prevented = true; });
    const taken = scope.evaluate(`handleDataLineKeydown({ key: ${JSON.stringify(k)}, ${more ? `${more}, ` : ""}target: ${target}, preventDefault: __prevent })`);
    const open = scope.evaluate("state.dataRowMenu");
    scope.evaluate("closeDataRowMenu({ focus: false })");
    return [taken, prevented, open];
  };
  assert.deepEqual(key("Enter"), [true, true, 2]);
  assert.deepEqual(key(" "), [true, true, 2]);
  // v4.1.0 ⑤ (V12): with Ctrl, ⌘ or Shift they choose rows, the menu on that row (here the first chosen).
  for (const more of ["ctrlKey: true", "metaKey: true", "shiftKey: true"]) assert.deepEqual(key("Enter", more), [true, true, 2], more);
  for (const [k, more] of [["Enter", "altKey: true"], [" ", "isComposing: true"], ["Enter", "keyCode: 229"], ["a", ""], ["Delete", ""]]) {
    assert.deepEqual(key(k, more), [false, false, null], `${k} ${more}`);
  }
  assert.deepEqual(key("Enter", "", "{ closest: () => null }"), [false, false, null]);
  // Esc in the menu: closed, the focus back on its row cell; other keys stay.
  scope.evaluate("openDataRowMenu(2, { focus: false })");
  log();
  assert.equal(scope.evaluate('handleDataRowMenuKeydown({ key: "Tab", preventDefault() {} })'), false);
  assert.equal(v405Menu(scope)[0], false);
  assert.equal(scope.evaluate('handleDataRowMenuKeydown({ key: "Escape", preventDefault() {} })'), true);
  assert.deepEqual([v405Menu(scope).slice(0, 2), log()], [[true, null], ['line 2 focus 0 {"preventScroll":true}']]);
  // A press in the menu or on a row cell keeps it (the cell's click decides); anywhere else closes it, the focus left alone.
  scope.evaluate("openDataRowMenu(2, { focus: false })");
  scope.evaluate('handleDataRowMenuOutside({ target: { closest: (selector) => (selector === "#dataRowMenu, #dataTable td.data-line" ? {} : null) } })');
  assert.equal(v405Menu(scope)[0], false);
  log();
  scope.evaluate("handleDataRowMenuOutside({ target: { closest: () => null } })");
  assert.deepEqual([v405Menu(scope).slice(0, 2), log()], [[true, null], []]);
  // The editor open: the press on row 4's cell is the row; the change is done, the menu opens on that row,
  // and the click that follows (on the cell drawn again) does not close it.
  scope.evaluate('startDataCellEdit(0, 1); dom.dataCellEditor.value = "x9"');
  let prevented = false;
  put(scope.context, "__prevent", () => { prevented = true; });
  scope.evaluate(`handleDataTablePointerDown({ target: ${v405Line(4)}, preventDefault: __prevent })`);
  assert.deepEqual([prevented, scope.evaluate("state.dataCellEdit"), v403(scope, "state.rows[0].b"), v405Menu(scope).slice(0, 3), scope.evaluate("state.dataRowMenuTaken")], [true, null, "x9", [false, 4, "删除这一行"], true]);
  assert.equal(click(4), false);
  assert.deepEqual([v405Menu(scope).slice(0, 2), scope.evaluate("state.dataRowMenuTaken")], [[false, 4], false]);
  // Without an editor a press on a row cell does nothing (its click opens the menu), and forgets a taken press.
  scope.evaluate("closeDataRowMenu({ focus: false }); state.dataRowMenuTaken = true");
  prevented = false;
  scope.evaluate(`handleDataTablePointerDown({ target: ${v405Line(1)}, preventDefault: __prevent })`);
  assert.deepEqual([prevented, scope.evaluate("state.dataRowMenuTaken"), v405Menu(scope)[0]], [false, false, true]);
  const script = repoFile("script.js");
  for (const line of ['dom.dataTable.addEventListener("click", handleDataLineClick);', 'dom.dataTable.addEventListener("keydown", handleDataLineKeydown);', 'dom.dataRowMenuAction.addEventListener("click", applyDataRowMenu);', 'dom.dataRowMenu.addEventListener("keydown", handleDataRowMenuKeydown);', 'window.addEventListener("pointerdown", handleDataRowMenuOutside);', 'dom.dataTableWrap.addEventListener("scroll", handleDataTableScroll);']) {
    assert.ok(script.includes(line), line);
  }
});

test("v4.0.0 ⑤: the row cells take the focus and say they open a menu; an open menu closes with its page or a new file, and a deleted row's cells can still be changed", async () => {
  const scope = await v403Open();
  withFakeDataCells(scope);
  // The row cells drawn: focusable, aria-haspopup, aria-expanded true on the open menu's row only.
  put(scope.context, "__lines", []);
  scope.evaluate(`dom.dataTable.querySelectorAll = (selector) => (selector === "tbody td.data-line" ? __lines : []);
    for (const row of [0, 1]) __lines.push({ row, tabIndex: -1, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; }, parentElement: { querySelector: () => ({ dataset: { row: String(row) } }) } });`);
  scope.evaluate("renderDataArea()");
  assert.deepEqual(v403(scope, "__lines.map((cell) => [cell.tabIndex, cell.attrs])"), [[-1, { "aria-haspopup": "menu", "aria-expanded": "false" }], [-1, { "aria-haspopup": "menu", "aria-expanded": "false" }]]);
  scope.evaluate("openDataRowMenu(1, { focus: false })");
  assert.deepEqual(v403(scope, '__lines.map((cell) => cell.attrs["aria-expanded"])'), ["false", "true"]);
  scope.evaluate("closeDataRowMenu({ focus: false })");
  assert.deepEqual(v403(scope, '__lines.map((cell) => cell.attrs["aria-expanded"])'), ["false", "false"]);
  scope.evaluate("delete dom.dataTable.querySelectorAll");
  // A deleted row's cell is changed as any other; the row stays deleted.
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [2] })');
  assert.equal(scope.evaluate("startDataCellEdit(2, 1)"), true);
  scope.evaluate('dom.dataCellEditor.value = "w"; commitDataCellEdit("enter")');
  assert.deepEqual([v403(scope, "getCurrentTable().rows[2].b"), v403(scope, "state.rows[2].b"), v403(scope, "[...state.deletedRows]"), v405Rows(scope)[2]], ["w", "", [2], [2, "4", "is-deleted", "已删除"]]);
  assert.match(scope.elements.get("dataTable").innerHTML, /<tr class="is-deleted"><td class="data-line">4<span class="data-excluded-tag">已删除<\/span><\/td><td data-row="2" data-col="0">3<\/td><td data-row="2" data-col="1" class="is-edited" title="原来是：（空值）">w<\/td><\/tr>/);
  // A new file: the menu closed, its row forgotten.
  scope.evaluate("openDataRowMenu(0, { focus: false })");
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "b.csv");
  assert.deepEqual(v405Menu(scope), [true, null, "", "", false]);
  // Another page: the menu of a row not on it closes.
  const big = await importCsvFile(previewCsv(), "preview.csv");
  withFakeDataCells(big);
  big.evaluate('showModule("dataSection"); openDataRowMenu(3, { focus: false })');
  assert.deepEqual(v405Menu(big).slice(0, 2), [false, 3]);
  big.evaluate('goToDataPage("next")');
  assert.deepEqual([big.evaluate("state.dataPage"), v405Menu(big).slice(0, 2)], [2, [true, null]]);
});

test("v4.0.0 ⑤ (S10, D1, D2): delete, leave out, undo and restore in turns; what is counted follows what the user asked, the module draws each row as it is", async () => {
  const scope = await v403Open(V405_DUP, [0, 0]);
  withFakeDataCells(scope);
  const viaMenu = (row) => scope.evaluate(`openDataRowMenu(${row}, { focus: false }); Boolean(applyDataRowMenu())`);
  const shown = () => v405Rows(scope).map(([index, , classes, tag]) => `${index}${classes ? `:${classes}` : ""}${tag ? `:${tag}` : ""}`).join(" ");
  const counted = () => scope.evaluate("getIncludedRows().length");
  // S10's order with deletes: two rows deleted from their menus, the extra repeated rows left out, both deletes undone.
  assert.equal(viaMenu(5), true);
  assert.equal(viaMenu(3), true);
  scope.evaluate('setRowExclusion("duplicateRows", true)');
  assert.deepEqual([shown(), counted()], ["0 1 2:is-excluded:不计入 3:is-deleted:已删除 4:is-excluded:不计入 5:is-deleted:已删除", 2]);
  scope.evaluate("moveDataStep(-1); moveDataStep(-1)");
  // The rows the user left out stay out.
  assert.deepEqual([shown(), counted()], ["0 1 2:is-excluded:不计入 3 4:is-excluded:不计入 5", 4]);
  // D1: row 0 deleted, row 2 is no longer repeated and counts again; restored from its menu, row 2 is left out again (D2).
  viaMenu(0);
  assert.deepEqual([shown(), counted()], ["0:is-deleted:已删除 1 2 3 4:is-excluded:不计入 5", 4]);
  viaMenu(0);
  assert.deepEqual([shown(), counted()], ["0 1 2:is-excluded:不计入 3 4:is-excluded:不计入 5", 4]);
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual([shown(), counted()], ["0:is-deleted:已删除 1 2 3 4:is-excluded:不计入 5", 4]);
  // The rows left out counted again: undo and redo leave that alone.
  scope.evaluate('setRowExclusion("duplicateRows", false); moveDataStep(-1)');
  assert.deepEqual([shown(), counted()], ["0 1 2 3 4 5", 6]);
  scope.evaluate("moveDataStep(1)");
  assert.deepEqual([shown(), counted()], ["0:is-deleted:已删除 1 2 3 4 5", 5]);
  assert.equal(textOf(scope, "dataPageInfo"), "第 1 / 1 页，共 6 行，删掉了 1 行");
});

test("v4.0.0 ⑤: a row deleted under the bar over places: the bar stays at the place after it (R31), its count follows; undone, it is back", async () => {
  const scope = await v403Open(V405_DUP, [0, 0]);
  withFakeDataCells(scope);
  const bar = () => [v403(scope, "state.dataJump.items.map((item) => item.index)"), scope.evaluate("state.dataJump.position"), textOf(scope, "dataJumpPosition")];
  assert.equal(scope.evaluate('openDataJump({ cardKind: "duplicateRows" })'), true);
  assert.deepEqual(bar(), [[0, 1, 2, 4], 0, "第 1 / 4 处"]);
  // The bar on row 2; row 2 deleted from its menu: its group is gone (D1), the bar at the first place after
  // it, row 4.
  scope.evaluate("stepDataJump(1); stepDataJump(1)");
  assert.deepEqual(bar(), [[0, 1, 2, 4], 2, "第 3 / 4 处"]);
  scope.evaluate("openDataRowMenu(2, { focus: false }); applyDataRowMenu()");
  assert.deepEqual(bar(), [[1, 4], 1, "第 2 / 2 处"]);
  // Undone: the places are back; the bar stays at row 4, where it is.
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual(bar(), [[0, 1, 2, 4], 3, "第 4 / 4 处"]);
  // The bar on the last place, its row deleted: no place after it, the bar at the last one (row 2).
  scope.evaluate("openDataRowMenu(4, { focus: false }); applyDataRowMenu()");
  assert.deepEqual(bar(), [[0, 2], 1, "第 2 / 2 处"]);
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual(bar(), [[0, 1, 2, 4], 2, "第 3 / 4 处"]);
});

test("v4.0.0 ⑤: the row menu is under the table's box, closed, with its item and note; deleted rows struck through but their row cell; the menu as the change list looks", () => {
  const html = indexHtmlSource();
  assert.match(html, /<table id="dataTable" class="data-table" aria-label="数据表，按 Esc 再按 Tab 离开表格"><\/table>[\s\S]*?<\/section>\r?\n {8}<\/div>\r?\n {8}<div id="dataRowMenu" class="data-row-menu hidden" role="menu"><button id="dataRowMenuAction" class="data-row-menu-item" type="button" role="menuitem"><\/button><p id="dataRowMenuNote" class="data-row-menu-note"><\/p><button id="dataRowMenuRestore" class="data-row-menu-item hidden" type="button" role="menuitem"><\/button><\/div>\r?\n/);
  const css = repoFile("style.css");
  assert.match(css, /\.data-table tr\.is-deleted td \{\s*background: #f2f2f4;\s*color: var\(--text-secondary\);\s*\}/);
  assert.match(css, /\.data-table tr\.is-deleted td:not\(\.data-line\) \{\s*text-decoration: line-through;\s*\}/);
  assert.match(css, /\.data-table tbody td\.data-line:focus-visible \{\s*outline: 2px solid var\(--primary\);/);
  assert.match(css, /\.data-row-menu \{[^}]*position: absolute;[^}]*z-index: 20;[^}]*background: var\(--panel\);/);
});

// ---- v4.0.0 ⑥: removing and restoring a column from its name's menu, and from the bar ----
// The menu: [hidden, its column, its item, its note, the note hidden].
const v406Menu = (scope) => v403(scope, '[dom.dataColumnMenu.classList.contains("hidden"), state.dataColumnMenu, dom.dataColumnMenuAction.textContent, dom.dataColumnMenuNote.textContent, dom.dataColumnMenuNote.classList.contains("hidden")]');
// A column name as an event's target.
const v406Head = (column) => `{ closest: (selector) => (selector === "thead th:not(.data-line-head)" ? { cellIndex: ${column + 1} } : null) }`;
const V406_NOTE = "导出时不要；分析里当作“不检查”；整行重复仍按所有列判断。";
const V406_NOTE_EN = "Left out of the export; the analysis treats it as “Not checked”; duplicate rows are still found by all columns.";

test("v4.0.0 ⑥ (spec 5.1, 3.3): a column name's menu: 去掉这一列 with its note, or 恢复这一列 on a removed column; its item is one step, the focus back on the name; the column striped, its name struck through, its cells not changed", async () => {
  const scope = await v403Open();
  const log = withFakeDataCells(scope);
  v406Heads(scope);
  put(scope.context, "__menuLabel", []);
  scope.evaluate('dom.dataColumnMenu.setAttribute = (name, value) => { if (name === "aria-label") __menuLabel.push(value); }');
  assert.deepEqual(v406Menu(scope), [true, null, "", "", false]);
  assert.equal(scope.evaluate("openDataColumnMenu(1, { focus: false })"), true);
  assert.deepEqual(v406Menu(scope), [false, 1, "去掉这一列", V406_NOTE, false]);
  assert.equal(scope.context.__menuLabel.slice(-1)[0], "「b」这一列");
  // The language: the open menu is drawn again.
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(v406Menu(scope), [false, 1, "Remove this column", V406_NOTE_EN, false]);
  assert.equal(scope.context.__menuLabel.slice(-1)[0], "Column “b”");
  scope.evaluate('setInterfaceLanguage("zh")');
  log();
  // The item: the column removed, one step; the menu closed and empty; the focus back on the name.
  assert.equal(scope.evaluate("Boolean(applyDataColumnMenu())"), true);
  assert.deepEqual([v403(scope, "state.editSteps.map((step) => [step.kind, step.field])"), v403(scope, "[...state.droppedFields]"), v403(scope, "getFieldProfile('b').typeKey")], [[["dropField", "b"]], ["b"], "ignore"]);
  assert.deepEqual(v406Menu(scope), [true, null, "", "", false]);
  assert.ok(log().includes('head 1 focus {"preventScroll":true}'));
  // Drawn: the name struck through (is-dropped), every cell of the column striped; the other column as it was.
  const html = () => scope.elements.get("dataTable").innerHTML;
  assert.match(html(), /<thead><tr><th class="data-line-head">行<\/th><th>a<\/th><th class="is-dropped"><span class="data-dropped-name">b<\/span><span class="data-excluded-tag">已去掉<\/span><\/th><\/tr><\/thead>/);
  assert.equal((html().match(/<td data-row="\d+" data-col="1" class="is-dropped">/g) || []).length, 5);
  assert.match(html(), /<td data-row="0" data-col="0">1<\/td><td data-row="0" data-col="1" class="is-dropped">x<\/td>/);
  assert.equal((html().match(/data-col="0" class=/g) || []).length, 0);
  // Its cells cannot be changed: not from the module, not at the one way in.
  assert.equal(scope.evaluate("startDataCellEdit(0, 1)"), false);
  assert.equal(textOf(scope, "dataEditMessage"), "「b」这一列已去掉，恢复这一列后才能改。");
  assert.equal(scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "z" }] })'), null);
  // A removed column's menu restores it (no note), one step more.
  scope.evaluate("openDataColumnMenu(1, { focus: false })");
  assert.deepEqual(v406Menu(scope), [false, 1, "恢复这一列", "", true]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(v406Menu(scope)[2], "Restore this column");
  scope.evaluate('setInterfaceLanguage("zh")');
  scope.evaluate("applyDataColumnMenu()");
  assert.deepEqual([v403(scope, "state.editSteps.map((step) => step.kind)"), v403(scope, "[...state.droppedFields]"), html().includes("is-dropped")], [["dropField", "restoreField"], [], false]);
  assert.match(html(), /<th class="data-line-head">行<\/th><th>a<\/th><th>b<\/th>/);
  // Undo and redo take the steps back and forth, as any step.
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual([v403(scope, "[...state.droppedFields]"), html().includes('<th class="is-dropped"><span class="data-dropped-name">b</span>')], [["b"], true]);
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual([v403(scope, "[...state.droppedFields]"), html().includes("is-dropped")], [[], false]);
  scope.evaluate("moveDataStep(1)");
  assert.deepEqual(v403(scope, "[...state.droppedFields]"), ["b"]);
  // Opened with the focus: on the first item (v4.1.0 ⑥: 查找替换…; v4.2.0 ②: 按什么读; on a removed column its only one).
  put(scope.context, "__itemFocus", []);
  scope.evaluate('for (const name of ["Type", "Replace", "Standardize", "Fill", "Action"]) dom["dataColumnMenu" + name].focus = () => __itemFocus.push(name); openDataColumnMenu(0); openDataColumnMenu(1)');
  assert.deepEqual([...scope.context.__itemFocus], ["Type", "Action"]);
  // One menu at a time: a row's menu closes the column's, and the other way round.
  scope.evaluate("openDataRowMenu(2, { focus: false })");
  assert.deepEqual([v406Menu(scope).slice(0, 2), scope.evaluate("state.dataRowMenu")], [[true, null], 2]);
  scope.evaluate("openDataColumnMenu(0, { focus: false })");
  assert.deepEqual([v406Menu(scope).slice(0, 2), scope.evaluate("state.dataRowMenu"), scope.evaluate('dom.dataRowMenu.classList.contains("hidden")')], [[false, 0], null, true]);
  // A column that is not there, or a table without its names drawn: no menu.
  scope.evaluate("closeDataColumnMenu({ focus: false })");
  assert.equal(scope.evaluate("openDataColumnMenu(2)"), false);
  scope.evaluate("dom.dataTable.tHead = null");
  assert.equal(scope.evaluate("openDataColumnMenu(0)"), false);
  assert.equal(v406Menu(scope)[0], true);
});

test("v4.0.0 ⑥: the menu by a click, Enter or Space on a column name; Esc back to the name; a press elsewhere closes it; while the editor is open the press takes the column, the change is done, then the menu opens", async () => {
  const scope = await v403Open();
  const log = withFakeDataCells(scope);
  v406Heads(scope);
  const click = (column) => scope.evaluate(`handleDataHeadClick({ target: ${v406Head(column)} })`);
  assert.equal(click(1), true);
  assert.deepEqual(v406Menu(scope).slice(0, 3), [false, 1, "去掉这一列"]);
  // The same name again closes it; another's opens that column's.
  assert.equal(click(1), true);
  assert.deepEqual(v406Menu(scope).slice(0, 2), [true, null]);
  click(1);
  click(0);
  assert.deepEqual(v406Menu(scope).slice(0, 2), [false, 0]);
  // Not a column name (the row column's name has no menu): nothing.
  assert.equal(scope.evaluate("handleDataHeadClick({ target: { closest: () => null } })"), false);
  assert.equal(scope.evaluate(`handleDataHeadClick({ target: ${v406Head(-1)} })`), false);
  // Enter or Space; not with a modifier, while composing, another key, or elsewhere.
  scope.evaluate("closeDataColumnMenu({ focus: false })");
  const key = (k, more = "", target = v406Head(1)) => {
    let prevented = false;
    put(scope.context, "__prevent", () => { prevented = true; });
    const taken = scope.evaluate(`handleDataHeadKeydown({ key: ${JSON.stringify(k)}, ${more ? `${more}, ` : ""}target: ${target}, preventDefault: __prevent })`);
    const open = scope.evaluate("state.dataColumnMenu");
    scope.evaluate("closeDataColumnMenu({ focus: false })");
    return [taken, prevented, open];
  };
  assert.deepEqual(key("Enter"), [true, true, 1]);
  assert.deepEqual(key(" "), [true, true, 1]);
  for (const [k, more] of [["Enter", "ctrlKey: true"], ["Enter", "metaKey: true"], ["Enter", "altKey: true"], ["Enter", "shiftKey: true"], [" ", "isComposing: true"], ["Enter", "keyCode: 229"], ["a", ""], ["Delete", ""]]) {
    assert.deepEqual(key(k, more), [false, false, null], `${k} ${more}`);
  }
  assert.deepEqual(key("Enter", "", "{ closest: () => null }"), [false, false, null]);
  // Esc in the menu: closed, the focus back on its name; other keys stay.
  scope.evaluate("openDataColumnMenu(1, { focus: false })");
  log();
  assert.equal(scope.evaluate('handleDataColumnMenuKeydown({ key: "Tab", preventDefault() {} })'), false);
  assert.equal(v406Menu(scope)[0], false);
  assert.equal(scope.evaluate('handleDataColumnMenuKeydown({ key: "Escape", preventDefault() {} })'), true);
  assert.deepEqual([v406Menu(scope).slice(0, 2), log()], [[true, null], ['head 1 focus {"preventScroll":true}']]);
  // A press in the menu or on a column name keeps it (the name's click decides); anywhere else closes it, the focus left alone.
  scope.evaluate("openDataColumnMenu(1, { focus: false })");
  scope.evaluate('handleDataColumnMenuOutside({ target: { closest: (selector) => (selector === "#dataColumnMenu, #fieldTypeMenu, #dataTable thead th" ? {} : null) } })');
  assert.equal(v406Menu(scope)[0], false);
  log();
  scope.evaluate("handleDataColumnMenuOutside({ target: { closest: () => null } })");
  assert.deepEqual([v406Menu(scope).slice(0, 2), log()], [[true, null], []]);
  // The editor open: the press on b's name is the column; the change is done, the menu opens on that column,
  // and the click that follows does not close it.
  scope.evaluate('startDataCellEdit(0, 1); dom.dataCellEditor.value = "x9"');
  let prevented = false;
  put(scope.context, "__prevent", () => { prevented = true; });
  scope.evaluate(`handleDataTablePointerDown({ target: ${v406Head(1)}, preventDefault: __prevent })`);
  assert.deepEqual([prevented, scope.evaluate("state.dataCellEdit"), v403(scope, "state.rows[0].b"), v406Menu(scope).slice(0, 3), scope.evaluate("state.dataColumnMenuTaken")], [true, null, "x9", [false, 1, "去掉这一列"], true]);
  assert.equal(click(1), false);
  assert.deepEqual([v406Menu(scope).slice(0, 2), scope.evaluate("state.dataColumnMenuTaken")], [[false, 1], false]);
  // Without an editor a press on a name does nothing (its click opens the menu), and forgets a taken press.
  scope.evaluate("closeDataColumnMenu({ focus: false }); state.dataColumnMenuTaken = true");
  prevented = false;
  scope.evaluate(`handleDataTablePointerDown({ target: ${v406Head(0)}, preventDefault: __prevent })`);
  assert.deepEqual([prevented, scope.evaluate("state.dataColumnMenuTaken"), v406Menu(scope)[0]], [false, false, true]);
  const script = repoFile("script.js");
  for (const line of ['dom.dataTable.addEventListener("click", handleDataHeadClick);', 'dom.dataTable.addEventListener("keydown", handleDataHeadKeydown);', 'dom.dataColumnMenuAction.addEventListener("click", applyDataColumnMenu);', 'dom.dataColumnMenu.addEventListener("keydown", handleDataColumnMenuKeydown);', 'window.addEventListener("pointerdown", handleDataColumnMenuOutside);', 'dom.dataJumpDropColumn.addEventListener("click", dropDataJumpColumn);']) {
    assert.ok(script.includes(line), line);
  }
});

test("v4.0.0 ⑥: the column names take the focus and say they open a menu; an open menu follows a draw and closes with a new file", async () => {
  const scope = await v403Open();
  withFakeDataCells(scope);
  v406Heads(scope);
  put(scope.context, "__names", []);
  scope.evaluate(`dom.dataTable.querySelectorAll = (selector) => (selector === "thead th:not(.data-line-head)" ? __names : []);
    for (const column of [0, 1]) __names.push({ cellIndex: column + 1, tabIndex: -1, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } });`);
  scope.evaluate("renderDataArea()");
  assert.deepEqual(v403(scope, "__names.map((head) => [head.tabIndex, head.attrs])"), [[-1, { "aria-haspopup": "menu", "aria-expanded": "false" }], [-1, { "aria-haspopup": "menu", "aria-expanded": "false" }]]);
  scope.evaluate("openDataColumnMenu(1, { focus: false })");
  assert.deepEqual(v403(scope, '__names.map((head) => head.attrs["aria-expanded"])'), ["false", "true"]);
  // Another page: the names are still there, the menu stays.
  scope.evaluate("renderDataArea()");
  assert.deepEqual(v406Menu(scope).slice(0, 3), [false, 1, "去掉这一列"]);
  scope.evaluate("closeDataColumnMenu({ focus: false })");
  assert.deepEqual(v403(scope, '__names.map((head) => head.attrs["aria-expanded"])'), ["false", "false"]);
  scope.evaluate("delete dom.dataTable.querySelectorAll");
  // A new file: the menu closed, its column forgotten.
  scope.evaluate("openDataColumnMenu(0, { focus: false })");
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "b.csv");
  assert.deepEqual(v406Menu(scope), [true, null, "", "", false]);
});

test("v4.0.0 ⑥ (spec 5.4; v4.2.0 ②: in the sidebar): a removed column says 已去掉 and its square is no button; restored, as before", async () => {
  const scope = await v403Open();
  const line = (field) => scope.elements.get("sidebarFieldList").innerHTML.match(new RegExp(`<li class="[^"]*" title="${field}">[\\s\\S]*?</li>`))[0];
  const before = line("b");
  assert.match(before, /<button type="button" class="sidebar-type" data-type-column="1"/);
  scope.evaluate('applyTableStep({ kind: "dropField", field: "b" })');
  assert.equal(line("b"), '<li class="sidebar-field is-ignored" title="b"><span class="sidebar-type">–</span><button type="button" class="sidebar-field-name" data-name-column="1">b</button><span class="sidebar-unit">已去掉</span></li>');
  assert.match(line("a"), /<button type="button" class="sidebar-type" data-type-column="0"/);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.match(line("b"), /^<li class="sidebar-field is-ignored" title="b"><span class="sidebar-type">–<\/span><button type="button" class="sidebar-field-name" data-name-column="1">b<\/button><span class="sidebar-unit">Removed<\/span><\/li>$/);
  scope.evaluate('setInterfaceLanguage("zh")');
  // Undone: the line as it was, byte for byte.
  scope.evaluate("undoTableStep()");
  assert.equal(line("b"), before);
});

test("v4.0.0 ⑥ (spec 5.1, 5.2): the bar of 整列为空 and 整列只有一个值 offers 去掉这一列; the column it is on goes, the bar moves to the next; with none left 这一条已经没有了。, read out; undone, the column is back on the bar", () => {
  const scope = commitWholeColumns();
  const drop = () => [isHidden(scope, "dataJumpDropColumn"), textOf(scope, "dataJumpDropColumn")];
  const bar = () => { const { kind, position, live } = jumpBar(scope); return [kind, position, live]; };
  clickFinding(scope, "emptyColumns");
  assert.deepEqual([columnJump(scope).columns, drop()], [["备注", "附注"], [false, "去掉这一列"]]);
  // 备注 removed: one step; the bar on 附注, the only column left.
  scope.evaluate("dropDataJumpColumn()");
  assert.deepEqual([v403(scope, "state.editSteps.map((step) => [step.kind, step.field])"), columnJump(scope).columns, columnJump(scope).position], [[["dropField", "备注"]], ["附注"], 0]);
  assert.deepEqual(bar(), ["「附注」整列为空", "", "「附注」整列为空，第 1 / 1 列"]);
  assert.deepEqual(drop(), [false, "去掉这一列"]);
  assert.deepEqual(markedColumn(scope).heads, ["附注"]);
  // 附注 removed: the finding is gone; the bar says so, and so does the screen reader; no button left.
  scope.evaluate("dropDataJumpColumn()");
  assert.deepEqual([columnJump(scope).columns, bar(), drop()], [[], ["", "这一条已经没有了。", "这一条已经没有了。"], [true, ""]]);
  assert.deepEqual(["dataJumpPrev", "dataJumpNext"].map((id) => isHidden(scope, id)), [true, true]);
  assert.equal(scope.evaluate("state.checkupOthers.some((item) => item.kind === 'emptyColumns')"), false);
  assert.equal(scope.evaluate("dropDataJumpColumn()"), null);
  // Undone: 附注 is blank again, the bar on it with its button.
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual([columnJump(scope).columns, drop()], [["附注"], [false, "去掉这一列"]]);
  // 整列只有一个值 offers it too; the other two whole-column findings do not.
  clickFinding(scope, "constant");
  assert.deepEqual(drop(), [false, "去掉这一列"]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(drop(), [false, "Remove this column"]);
  scope.evaluate('setInterfaceLanguage("zh")');
  scope.evaluate("stepDataJump(1); dropDataJumpColumn()");
  assert.deepEqual([v403(scope, "[...state.droppedFields]"), columnJump(scope).columns], [["备注", "币种"], ["来源"]]);
  for (const kind of ["numericLooking", "unitConflict"]) {
    clickFinding(scope, kind);
    assert.deepEqual(drop(), [true, ""], kind);
    assert.equal(scope.evaluate("dropDataJumpColumn()"), null, kind);
  }
  // Over places (a card, a category): no button.
  clickFinding(scope, "blanks");
  assert.deepEqual(drop(), [true, ""]);
});

test("v4.0.0 ⑥: the column menu after the row menu, the bar's button before 回到体检结果; a removed column striped, its name struck through; the names focusable", () => {
  const html = indexHtmlSource();
  assert.match(html, /<p id="dataRowMenuNote" class="data-row-menu-note"><\/p><button id="dataRowMenuRestore" class="data-row-menu-item hidden" type="button" role="menuitem"><\/button><\/div>\r?\n {8}<div id="dataColumnMenu" class="data-row-menu hidden" role="menu"><button id="dataColumnMenuType" class="data-row-menu-item data-row-menu-type" type="button" role="menuitem" aria-haspopup="menu" aria-expanded="false"><\/button><div id="dataColumnMenuTypeLine" class="data-row-menu-line" role="separator"><\/div><button id="dataColumnMenuReplace" class="data-row-menu-item" type="button" role="menuitem"><\/button><button id="dataColumnMenuStandardize" class="data-row-menu-item" type="button" role="menuitem"><\/button><button id="dataColumnMenuFill" class="data-row-menu-item" type="button" role="menuitem"><\/button><div id="dataColumnMenuLine" class="data-row-menu-line" role="separator"><\/div><button id="dataColumnMenuAction" class="data-row-menu-item" type="button" role="menuitem"><\/button><p id="dataColumnMenuNote" class="data-row-menu-note"><\/p><\/div>\r?\n/);
  assert.match(html, /<button id="dataJumpNext"[^>]*>[^<]*<\/button>\r?\n {12}<button id="dataJumpDropColumn" class="secondary-button hidden" type="button"><\/button>\r?\n {12}<button id="dataJumpDeleteRow" class="secondary-button hidden" type="button"><\/button>\r?\n {12}<button id="dataJumpBack"/);
  const css = repoFile("style.css");
  assert.match(css, /\.data-table td\.is-dropped \{\s*background: repeating-linear-gradient\(135deg, #f6f6f8 0, #f6f6f8 6px, #ececf0 6px, #ececf0 12px\);\s*color: var\(--text-secondary\);\s*\}/);
  assert.match(css, /\.data-table th\.is-dropped \{\s*color: var\(--text-secondary\);\s*\}/);
  assert.match(css, /\.data-table th\.is-dropped \.data-dropped-name \{\s*text-decoration: line-through;\s*\}/);
  assert.match(css, /\.data-table thead th:not\(\.data-line-head\):focus-visible \{\s*outline: 2px solid var\(--primary\);/);
});

// v4.0.0 ⑥ (asked after ④): a line of the list cut at 60 characters has its whole text as title and aria-label.
const v406Named = (scope) => [...scope.elements.get("dataChangeItems").innerHTML.matchAll(/<button type="button" class="data-change-item" data-step="(\d+)"( title="([^"]*)" aria-label="([^"]*)")?>([^<]*)<\/button>/g)].map(([, step, named, title, label, text]) => [Number(step), named ? [title, label] : null, text]);

test("v4.0.0 ⑥: a line of the list cut at 60 characters has its whole text as title and aria-label; a line not cut has neither; both languages", async () => {
  const scope = await v403Open("a,b,c\n1,x,\n2,y,\n3,z,", [0, 1]);
  const long = "长".repeat(59) + "<&\"'";
  const sixty = "长".repeat(60);
  scope.evaluate([
    v404Change([{ index: 0, field: "a", value: long }]),
    v404Change([{ index: 1, field: "b", value: sixty }]),
    v404Change([{ index: 2, field: "c", value: "短" }]),
    v404Change([{ index: 0, field: "a", value: "1" }]),
    "undoTableStep()"
  ].join("; "));
  scope.evaluate("toggleDataChangeList(true)");
  const esc = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  const cut = "长".repeat(59) + "<…";
  // Step 3 (undone) changes back the long text: cut, with （已撤销） in both texts; step 0 cut; steps 1 and 2 are not cut.
  const whole3 = `第 2 行「a」${long} → 1（已撤销）`, whole0 = `第 2 行「a」1 → ${long}`;
  assert.deepEqual(v406Named(scope), [
    [3, [esc(whole3), esc(whole3)], esc(`第 2 行「a」${cut} → 1（已撤销）`)],
    [2, null, "第 4 行「c」（空值） → 短"],
    [1, null, esc(`第 3 行「b」y → ${sixty}`)],
    [0, [esc(whole0), esc(whole0)], esc(`第 2 行「a」1 → ${cut}`)]
  ]);
  scope.evaluate('setInterfaceLanguage("en")');
  const en0 = `Row 2, “a”: 1 → ${long}`;
  assert.deepEqual(v406Named(scope)[3], [0, [esc(en0), esc(en0)], esc(`Row 2, “a”: 1 → ${cut}`)]);
  assert.equal(v406Named(scope)[1][1], null);
  // The text not cut, as format.js gives it.
  assert.equal(scope.evaluate(`formatDataChangeText(${JSON.stringify("😀".repeat(61))}, true)`), "😀".repeat(61));
  assert.equal(scope.evaluate(`formatDataChangeText("", true)`), "(Blank)");
  assert.equal(scope.evaluate('formatDataChangeText("a\\nb", true)'), "a↵b");
});

// ---- v4.0.0 D8: a total left out, deleted, a rebuild, then restored ----

// 合计 on row 5 is the sum of 金额 (and of 数量); 备注 has words. Left out, then deleted (step 1), then a
// type change rebuilds (the deleted row is not a left-out row in effect, so the rebuild does not touch the
// user's memory of it), then the row is restored.
const D8_TABLE = "名称,数量,金额,备注\na,1,10,x\nb,2,20,y\nc,3,30,z\n合计,6,60,w\n";
async function d8Run(retypes) {
  const scope = await v403Open(D8_TABLE, [0, 1]);
  assert.deepEqual(v403(scope, 'state.suspectedTotals.map((item) => item.index)'), [3]);
  assert.equal(scope.evaluate('setRowExclusion("suspectedTotal", true)'), true);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [3] })');
  assert.deepEqual(v403(scope, "[[...state.userExcluded.suspectedTotal], state.excludedRows.suspectedTotal, countDeletedRows()]"), [[3], [], 1]);
  for (const [field, typeKey] of retypes) {
    put(scope.context, "__retype", [field, typeKey]);
    scope.evaluate("changeFieldType(__retype[0], __retype[1])");
    assert.deepEqual(v403(scope, "[[...state.userExcluded.suspectedTotal], getFieldProfile(__retype[0]).typeKey]"), [[3], typeKey]);
  }
  scope.evaluate('applyTableStep({ kind: "restoreRows", rows: [3] })');
  return scope;
}

test("v4.0.0 D8: a total left out, deleted, a rebuild that keeps it a total, restored: left out again, with the D2 sentence and 仍要计入", async () => {
  const scope = await d8Run([["备注", "ignore"]]);
  assert.deepEqual(v403(scope, '[state.suspectedTotals.map((item) => item.index), state.excludedRows.suspectedTotal, getExcludedIndexSet().has(3), countDeletedRows(), state.excludedAgain]'),
    [[3], [3], true, 0, { suspectedTotal: [3] }]);
  const again = scope.evaluate("formatExcludedAgain('suspectedTotal', [5])");
  assert.match(again, /第 5 行/);
  assert.equal(scope.evaluate('dom.dataEditNotice.classList.contains("hidden")'), false);
  assert.equal(scope.evaluate("dom.dataEditNotice.innerHTML"), `<span>${again}</span> <button type="button" class="secondary-button row-exclusion-button" data-exclusion-kind="suspectedTotal" data-exclusion-again="true">仍要计入</button>`);
});

test("v4.0.0 D8: a total left out, deleted, a rebuild that makes it no total, restored: counted, no sentence", async () => {
  const scope = await d8Run([["金额", "category"], ["数量", "category"]]);
  assert.deepEqual(v403(scope, '[state.suspectedTotals.map((item) => item.index), state.excludedRows.suspectedTotal, getExcludedIndexSet().has(3), state.excludedAgain]'),
    [[], [], false, null]);
  assert.deepEqual([scope.evaluate("dom.dataEditNotice.innerHTML"), scope.evaluate('dom.dataEditNotice.classList.contains("hidden")')], ["", true]);
});

// ---- v4.0.0 ⑦: changes waiting on a large table (spec 4 “攒着改”, 5.7; R14, R33) ----

// A table of n rows and 20 columns (n × 20 cells).
const v407Wide = (n) => ["k," + Array.from({ length: 19 }, (_, i) => `f${i + 1}`).join(","), ...Array.from({ length: n }, (_, r) => [r, ...Array.from({ length: 19 }, (_, i) => (r * 7 + i) % 13)].join(","))].join("\n");
// Another file into the same page.
async function v407Import(scope, text) {
  const bytes = Buffer.from(text, "utf8");
  put(scope.context, "__csvFile", { name: "u.csv", size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) });
  await scope.evaluate("parseDataFile(__csvFile)");
}
const v407Strip = (scope) => v403(scope, '[dom.dataRecheck.classList.contains("hidden"), dom.dataRecheckText.textContent, dom.dataRecheckButton.disabled, dom.dataRecheckMessage.textContent]');
const V407_WAITING = (n) => `有 ${n} 处改动还没重新体检。体检结果、质量页和逐处跳转还是改之前的。`;

test("v4.0.0 ⑦ (spec 5.7, R14): more than 200,000 cells keep the changes waiting, state.rows not replaced; 200,000 are checked at once", async () => {
  const at = await importCsvFile(v407Wide(10000), "t.csv");
  assert.equal(at.evaluate("shouldBatchEdits()"), false);
  at.evaluate('globalThis.__rows = state.rows; applyTableStep({ kind: "cells", cells: [{ index: 0, field: "f1", value: "q" }] })');
  assert.deepEqual(v403(at, "[state.recheckPending, state.rows === __rows, state.rows[0].f1, state.checkedSteps]"), [null, false, "q", "1"]);
  const over = await importCsvFile(v407Wide(10001), "t.csv");
  assert.equal(over.evaluate("shouldBatchEdits()"), true);
  over.evaluate('globalThis.__rows = state.rows; globalThis.__row = state.rows[0]; applyTableStep({ kind: "cells", cells: [{ index: 0, field: "f1", value: "q" }] })');
  assert.deepEqual(v403(over, "[Boolean(state.recheckPending), state.rows === __rows, state.rows[0] === __row, getCurrentTable().rows[0].f1, getCurrentTable().rows[1] === state.rows[1], state.checkedSteps]"), [true, true, true, "q", true, ""]);
  over.evaluate("recheckPendingChanges()");
  assert.deepEqual(v403(over, "[state.recheckPending, state.rows === __rows, state.rows[0].f1, state.checkedSteps]"), [null, false, "q", "1"]);
});

test("v4.0.0 ⑦ (R33 ① ⑨): while changes wait the checks read the deleted rows and removed columns of the last check; getCurrentTable() shows the change and its checked view the last check", async () => {
  const scope = await v407Open();
  scope.evaluate([
    'globalThis.__rows = state.rows; globalThis.__counted = getIncludedRows().length; globalThis.__type = getFieldProfile("c").typeKey',
    v404Change([{ index: 1, field: "b", value: "w" }]),
    'applyTableStep({ kind: "deleteRows", rows: [2] })',
    'applyTableStep({ kind: "dropField", field: "c" })'
  ].join("; "));
  assert.deepEqual(v403(scope, `[state.rows === __rows, state.rows[1].b, getCurrentTable().rows[1].b, getCurrentTable().rows[0] === state.rows[0],
    getExcludedIndexSet().has(2), getIncludedRows().length === __counted, countDeletedRows(),
    isFieldDropped("c"), getFieldProfile("c").typeKey === __type,
    getCurrentTable().isDeleted(2), getCurrentTable().checked.isDeleted(2), getCurrentTable().isDropped("c"), getCurrentTable().checked.isDropped("c"),
    [...state.recheckPending.deleted], [...state.recheckPending.dropped], [...state.recheckPending.rows], [...state.recheckPending.fields].sort()]`),
  [true, "y", "w", true, false, true, 0, false, true, true, false, true, false, [], [], [1, 2], ["a", "b", "c"]]);
  scope.evaluate("recheckPendingChanges()");
  assert.deepEqual(v403(scope, `[state.recheckPending, state.rows === __rows, state.rows[1].b, getExcludedIndexSet().has(2), countDeletedRows(), isFieldDropped("c"), getFieldProfile("c").typeKey,
    getCurrentTable().checked.isDeleted(2), getCurrentTable().checked.isDropped("c"), state.checkedSteps]`),
  [null, false, "w", true, 1, true, "ignore", true, true, "1,2,3"]);
});

test("v4.0.0 ⑦ (R33 ③ ⑤): 还没重新体检 only on the strip under the bar (N places) and in the go-to bar's half sentence; 下一处 goes on through the last check's list; both languages", async () => {
  const scope = await v407Open();
  assert.deepEqual(v407Strip(scope), [true, "", false, ""]);
  const category = v403(scope, 'state.problemCategories.map((c) => ({ kind: c.kind, field: c.field, key: c.key })).find((c) => c.field === "c")');
  put(scope.context, "__category", category);
  assert.equal(scope.evaluate("openDataJump({ cardKind: null, category: __category })"), true);
  const items = v403(scope, "state.dataJump.items.map((item) => item.index)");
  const position = scope.evaluate("dom.dataJumpPosition.textContent");
  // The same cell twice is one place; a row deleted, a column removed: three; the column back: two.
  scope.evaluate([v404Change([{ index: 1, field: "c", value: "8" }]), v404Change([{ index: 1, field: "c", value: "9" }])].join("; "));
  assert.deepEqual(v407Strip(scope), [false, V407_WAITING(1), false, ""]);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [4] }); applyTableStep({ kind: "dropField", field: "a" })');
  assert.deepEqual(v407Strip(scope), [false, V407_WAITING(3), false, ""]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(v407Strip(scope), [false, V407_WAITING(2), false, ""]);
  assert.equal(scope.evaluate("dom.dataJumpPosition.textContent"), `${position}（还没重新体检）`);
  // Only these two say it: no other element of the page.
  const saying = [...scope.elements.entries()].filter(([, el]) => String(el.textContent).includes("还没重新体检") || String(el.innerHTML).includes("还没重新体检")).map(([id]) => id).sort();
  assert.deepEqual(saying, ["dataJumpPosition", "dataRecheckText"]);
  // The bar goes on through the old list: the blank filled is still a place.
  scope.evaluate("stepDataJump(1)");
  assert.deepEqual([v403(scope, "state.dataJump.items.map((item) => item.index)"), scope.evaluate("state.dataJump.position")], [items, 1]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(v407Strip(scope), [false, "2 changes have not been checked again. The checkup, the quality page and the step-by-step view still show the table as it was.", false, ""]);
  assert.match(scope.evaluate("dom.dataJumpPosition.textContent"), / \(not checked again yet\)$/);
  scope.evaluate('undoTableStep(); setInterfaceLanguage("zh")');
  assert.deepEqual(v407Strip(scope), [false, V407_WAITING(1), false, ""]);
  assert.equal(scope.evaluate("formatDataRecheckWaiting(1)"), V407_WAITING(1));
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(scope.evaluate("formatDataRecheckWaiting(1)"), "1 change has not been checked again. The checkup, the quality page and the step-by-step view still show the table as it was.");
  scope.evaluate('setInterfaceLanguage("zh"); recheckPendingChanges()');
  assert.deepEqual(v407Strip(scope), [true, "", false, ""]);
  assert.doesNotMatch(scope.evaluate("dom.dataJumpPosition.textContent"), /还没重新体检/);
});

test("v4.0.0 ⑦ (R33 ③ ④): leaving the 数据 module while changes wait checks them (正在重新体检…, a frame), stays, and asks to confirm again; a language switch and the pages do not check", async () => {
  const scope = await v407Open();
  scope.evaluate(v404Change([{ index: 1, field: "c", value: "8" }]));
  scope.evaluate('setInterfaceLanguage("en"); setInterfaceLanguage("zh"); goToDataPage("next"); goToDataPage("first")');
  assert.equal(scope.evaluate("Boolean(state.recheckPending)"), true);
  scope.evaluate('showModule("qualitySection")');
  assert.deepEqual([scope.evaluate("document.body.dataset.module"), ...v407Strip(scope), scope.evaluate("Boolean(state.recheckPending)")], ["dataSection", false, "正在重新体检…", true, "", true]);
  // A second press while it runs starts nothing more.
  scope.evaluate('showModule("statisticsSection")');
  await v407Frame();
  assert.deepEqual([scope.evaluate("document.body.dataset.module"), ...v407Strip(scope), scope.evaluate("state.recheckPending"), scope.evaluate("state.rows[1].c"), scope.evaluate("state.checkedSteps")],
    ["dataSection", true, "", false, V407_RECHECKED, null, "8", "1"]);
  // Nothing waits: the press goes; the sentence stays until the next change, in the language shown.
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(scope.evaluate("dom.dataRecheckMessage.textContent"), "The recent changes have been checked again, and the numbers may have changed. Please confirm once more.");
  scope.evaluate('setInterfaceLanguage("zh"); showModule("qualitySection")');
  assert.equal(scope.evaluate("document.body.dataset.module"), "qualitySection");
  scope.evaluate('showModule("dataSection"); ' + v404Change([{ index: 1, field: "c", value: "9" }]));
  assert.equal(scope.evaluate("dom.dataRecheckMessage.textContent"), "");
});

test("v4.0.0 ⑦ (R33 ② ④ ⑧): 不计入分析, 按空值处理, every export and printing check waiting changes first; the press is not carried out", async () => {
  const scope = await v407Open();
  const downloads = [];
  put(scope.context, "__downloads", downloads);
  scope.evaluate("downloadUtf8TextFile = (content, fileName) => { __downloads.push(fileName); }");
  let value = 0;
  const wait = () => scope.evaluate(v404Change([{ index: 2, field: "b", value: `w${value += 1}` }]));
  const actions = [
    ["setRowExclusion", 'setRowExclusion("duplicateRows", true)', "state.excludedRows.duplicateRows.length"],
    ["confirmAllCommonPlaceholders", "confirmAllCommonPlaceholders()", "getConfirmedPlaceholderKeys(\"c\").length"],
    ["undoPlaceholderConfirmation", 'undoPlaceholderConfirmation("c", getConfirmedPlaceholderKeys("c")[0])', "getConfirmedPlaceholderKeys(\"c\").length"],
    ["exportCleanedTable", 'exportCleanedTable("csv")', "__downloads.length"],
    ["exportEditChanges", "exportEditChanges()", "__downloads.length"],
    ["exportHtmlReport", "exportHtmlReport()", "__downloads.length"]
  ];
  for (const [name, code, effect] of actions) {
    wait();
    const before = scope.evaluate(effect);
    scope.evaluate(code);
    assert.deepEqual([name, scope.evaluate(effect), scope.evaluate("Boolean(state.recheckPending && state.recheckRunning === state.recheckPending)")], [name, before, true]);
    await v407Frame();
    assert.deepEqual([name, scope.evaluate(effect), ...v407Strip(scope)], [name, before, true, "", false, V407_RECHECKED]);
    // Nothing waits now: the same press is carried out.
    scope.evaluate(code);
    assert.notDeepEqual([name, scope.evaluate(effect)], [name, before]);
  }
  // 导出这一类: the problem rows of a category.
  assert.equal(scope.evaluate("openProblemView(state.problemCategories[0])"), true);
  wait();
  const before = downloads.length;
  scope.evaluate("exportProblemRows()");
  await v407Frame();
  assert.deepEqual([downloads.length, scope.evaluate("state.recheckPending"), scope.evaluate("dom.dataRecheckMessage.textContent")], [before, null, V407_RECHECKED]);
  scope.evaluate("exportProblemRows()");
  assert.equal(downloads.length, before + 1);
  // Printing cannot wait: the changes are checked at once, then said.
  wait();
  scope.evaluate("setDataRecheckMessage(''); recheckBeforePrint()");
  assert.deepEqual([scope.evaluate("state.recheckPending"), scope.evaluate("state.rows[2].b"), scope.evaluate("dom.dataRecheckMessage.textContent")], [null, `w${value}`, V407_RECHECKED]);
});

test("v4.0.0 ⑦ (R33 ⑥): the steps of the last check are empty at import and kept by each check; undo or redo back to them ends the wait; a check whose changes went or whose file changed does nothing", async () => {
  const scope = await v407Open();
  assert.equal(scope.evaluate("state.checkedSteps"), "");
  scope.evaluate(v404Change([{ index: 1, field: "c", value: "8" }]));
  assert.deepEqual(v403(scope, "[state.checkedSteps, Boolean(state.recheckPending)]"), ["", true]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual([...v403(scope, "[state.checkedSteps, state.recheckPending, state.rows[1].c, getCurrentTable().rows[1].c]"), ...v407Strip(scope)], ["", null, "", "", true, "", false, ""]);
  scope.evaluate("redoTableStep(); recheckPendingChanges()");
  assert.deepEqual(v403(scope, "[state.checkedSteps, state.recheckPending]"), ["1", null]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(v403(scope, "[Boolean(state.recheckPending), countWaitingChanges()]"), [true, 1]);
  scope.evaluate("redoTableStep()");
  assert.deepEqual(v403(scope, "[state.recheckPending, state.rows[1].c]"), [null, "8"]);
  // A press started a check; undone before its frame: nothing is checked, nothing said.
  scope.evaluate(v404Change([{ index: 1, field: "c", value: "9" }]));
  scope.evaluate('globalThis.__rows = state.rows; showModule("qualitySection"); undoTableStep()');
  await v407Frame();
  assert.deepEqual([...v403(scope, "[state.recheckPending, state.recheckRunning, state.rows === __rows, state.checkedSteps]"), ...v407Strip(scope)], [null, null, true, "1", true, "", false, ""]);
  // Another file before its frame: nothing.
  scope.evaluate(v404Change([{ index: 1, field: "c", value: "9" }]));
  scope.evaluate('showModule("qualitySection")');
  await v407Import(scope, "a,b\n1,2\n");
  await v407Frame();
  assert.deepEqual([...v403(scope, "[state.recheckPending, state.recheckRunning, state.checkedSteps, state.rows.length]"), ...v407Strip(scope)], [null, null, "", 1, true, "", false, ""]);
});

test("v4.0.0 ⑦ (D8 ⑦ 1): N counts what differs from the last check by value; a cell typed back to its text ends the wait without a check, as an undo back does", async () => {
  const scope = await v407Open();
  scope.evaluate('globalThis.__rows = state.rows; ' + v404Change([{ index: 1, field: "b", value: "w" }]));
  assert.deepEqual(v407Strip(scope), [false, V407_WAITING(1), false, ""]);
  // Typed again: a cell changed twice, another row deleted and restored: one place, the cell.
  scope.evaluate([v404Change([{ index: 1, field: "b", value: "w2" }]), 'applyTableStep({ kind: "deleteRows", rows: [3] })', 'applyTableStep({ kind: "restoreRows", rows: [3] })'].join("; "));
  assert.deepEqual([v407Strip(scope), scope.evaluate("state.editSteps.length")], [[false, V407_WAITING(1), false, ""], 4]);
  // Typed back to the imported text: a fifth step, nothing differs, nothing waits; nothing was checked again.
  scope.evaluate(v404Change([{ index: 1, field: "b", value: "y" }]));
  assert.deepEqual([...v403(scope, "[state.recheckPending, state.rows === __rows, state.editSteps.length, state.checkedSteps, getCurrentTable().rows[1].b]"), ...v407Strip(scope)], [null, true, 5, "1,2,3,4,5", "y", true, "", false, ""]);
  // A column removed and restored by two new steps is one more round of the same.
  scope.evaluate('applyTableStep({ kind: "dropField", field: "a" })');
  assert.deepEqual(v407Strip(scope), [false, V407_WAITING(1), false, ""]);
  scope.evaluate('applyTableStep({ kind: "restoreField", field: "a" })');
  assert.deepEqual([scope.evaluate("state.recheckPending"), scope.evaluate("state.rows === __rows"), ...v407Strip(scope)], [null, true, true, "", false, ""]);
});

test("v4.0.0 ⑦ (R33 ⑦, contract 5): resetAnalysisState() clears the changes waiting, the check running and the steps of the last check, and the strip and its sentence go", async () => {
  const scope = await v407Open();
  scope.evaluate(v404Change([{ index: 1, field: "c", value: "8" }]) + '; showModule("qualitySection")');
  scope.evaluate('setDataRecheckMessage("x")');
  scope.evaluate("resetAnalysisState()");
  assert.deepEqual([...v403(scope, "[state.recheckPending, state.recheckRunning, state.checkedSteps]"), ...v407Strip(scope)], [null, null, "", true, "", false, ""]);
  await v407Frame();
  assert.deepEqual(v407Strip(scope), [true, "", false, ""]);
});

test("v4.0.0 ⑦: 重新体检 on the strip checks once (正在重新体检…, gray, a frame), then the strip goes and the focus is on the table", async () => {
  const scope = await v407Open();
  put(scope.context, "__focus", []);
  scope.evaluate('dom.dataTableWrap.focus = () => __focus.push("dataTableWrap")');
  scope.evaluate([v404Change([{ index: 1, field: "c", value: "8" }]), 'applyTableStep({ kind: "deleteRows", rows: [4] })'].join("; "));
  scope.evaluate("handleDataRecheckClick(); handleDataRecheckClick()");
  assert.deepEqual(v407Strip(scope), [false, "正在重新体检…", true, ""]);
  // A change while it runs is checked with the others.
  scope.evaluate(v404Change([{ index: 2, field: "c", value: "6" }]));
  assert.deepEqual(v407Strip(scope), [false, "正在重新体检…", true, ""]);
  await v407Frame();
  assert.deepEqual([...v403(scope, '[state.recheckPending, state.rows[1].c, state.rows[2].c, countDeletedRows(), state.checkedSteps]'), ...v407Strip(scope), scope.context.__focus], [null, "8", "6", 1, "1,2,3", true, "", false, "", ["dataTableWrap"]]);
});

test("v4.0.0 ⑦: the strip under the toolbar, before the jump bar, with 重新体检 and its English; the sentence's line; printing checks before the statistics are drawn", () => {
  const html = indexHtmlSource().replace(/\r\n/g, "\n");
  assertInOrder(html, ['<div class="data-toolbar">', '<div id="dataRecheck" class="data-recheck hidden"><span id="dataRecheckText"></span><button id="dataRecheckButton" class="secondary-button" type="button">重新体检</button></div>', '<div id="dataJumpBar"', '<p id="dataRecheckMessage" class="data-recheck-message" role="status"></p>']);
  const scope = createScriptContext();
  assert.equal(scope.evaluate('I18N_EN["data.recheck"]'), "Check again");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8").replace(/\r\n/g, "\n");
  assert.match(css, /\.data-recheck \{\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 8px 12px;\n  margin: 0 0 12px;\n  font-size: 13px;\n  line-height: 20px;\n\}/);
  assert.match(css, /\.data-recheck-message \{\n  margin: 0;\n  font-size: 13px;\n  line-height: 20px;\n\}/);
  const js = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
  assertInOrder(js, ['window.addEventListener("beforeprint", recheckBeforePrint);', 'window.addEventListener("beforeprint", drawStatisticsForPrint);']);
  assert.match(js, /dom\.dataRecheckButton\.addEventListener\("click", handleDataRecheckClick\);/);
});

test("v4.0.0 ⑦ (D8 ⑦ 1): while changes wait, a formula error cell typed over with its own text is one place (no error now), and typed back to it no place", () => {
  const scope = createScriptContext();
  v400Commit(scope, V400_FIELDS, v400Rows(), { formulaErrors: [null, { 金额: "#DIV/0!" }, null, null] });
  scope.evaluate("shouldBatchEdits = () => true");
  put(scope.context, "__v407Error", scope.evaluate("state.baseRows[1].金额"));
  // The text the cell shows (its value) is the same; only the mark differs: one place, the strip says so.
  assert.equal(scope.evaluate("String(state.rows[1].金额) === String(__v407Error)"), true);
  assert.ok(scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "金额", value: __v407Error }] })'));
  assert.deepEqual([scope.evaluate("Boolean(state.recheckPending)"), scope.evaluate("countWaitingChanges()"), ...v407Strip(scope)], [true, 1, false, V407_WAITING(1), false, ""]);
  // Undone: the mark is back, nothing differs, nothing waits.
  scope.evaluate("undoTableStep()");
  assert.deepEqual([scope.evaluate("state.recheckPending"), ...v407Strip(scope)], [null, true, "", false, ""]);
});

// ---- v4.0.0 ⑨: the deleted rows said apart, 已处理, the sidebar, 读文件时：, the report ----

const V409_TABLE = "编号,金额,城市\n1,10,上海\n2,20,北京\n3,30,上海\n3,30,上海\n5,40,广州\n6,50,北京\n";

test("v4.0.0 ⑨ (spec 5.3, R16): the scope sentence says the deleted rows apart from the rows left out, on the checkup, by the titles and in the sidebar; English", async () => {
  const scope = await importCsvFile(V409_TABLE, "范围.csv");
  assert.deepEqual([textOf(scope, "globalFilterSummary"), isHidden(scope, "globalFilterStatus")], ["全部 6 行", true]);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  assert.deepEqual([textOf(scope, "globalFilterSummary"), isHidden(scope, "globalFilterStatus")], ["5 行（删掉 1 行）", false]);
  scope.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(textOf(scope, "globalFilterSummary"), "4 行（删掉 1 行，另有 1 行不计入分析）");
  assert.ok([...scope.context.document.querySelectorAll(".filter-scope-text")].every((text) => text.textContent === "4 行（删掉 1 行，另有 1 行不计入分析）"));
  switchLanguage(scope, "en");
  assert.equal(textOf(scope, "globalFilterSummary"), "4 rows (1 deleted, 1 more excluded from analysis)");
  switchLanguage(scope, "zh");
  // Rows left out only: as before.
  scope.evaluate("undoTableStep()");
  assert.equal(textOf(scope, "globalFilterSummary"), "5 行（另有 1 行不计入分析）");
  // The sentence alone.
  assert.deepEqual([scope.evaluate("formatAnalysisScope(4, 1, 1)"), scope.evaluate("formatAnalysisScope(5, 0, 1)")], ["4 行（删掉 1 行，另有 1 行不计入分析）", "5 行（删掉 1 行）"]);
  switchLanguage(scope, "en");
  assert.deepEqual([scope.evaluate("formatAnalysisScope(4, 1, 1)"), scope.evaluate("formatAnalysisScope(5, 0, 2)")], ["4 rows (1 deleted, 1 more excluded from analysis)", "5 rows (2 deleted)"]);
});

test("v4.0.0 ⑨ (spec 5.3, R40): the quality page's scope names the deleted rows and counts the rows left out; 查过的项目 says the deleted rows apart; English", async () => {
  const scope = await importCsvFile(V409_TABLE, "范围.csv");
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0, 1] })');
  assert.deepEqual([textOf(scope, "qualityScopeNote"), isHidden(scope, "qualityScopeNote")], ["下面的检查不含删掉的 2 行（第 2、3 行）。", false]);
  scope.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(textOf(scope, "qualityScopeNote"), "下面的检查不含删掉的 2 行（第 2、3 行）和不计入分析的 1 行。");
  switchLanguage(scope, "en");
  assert.equal(textOf(scope, "qualityScopeNote"), "The checks below leave out the 2 deleted rows (rows 2, 3) and the 1 row excluded from analysis.");
  switchLanguage(scope, "zh");
  // The sentences alone.
  const say = (code) => scope.evaluate(code);
  assert.deepEqual([
    say("formatQualityExcludedScope(0, [], 1, [7])"), say("formatQualityExcludedScope(2, [5, 6], 0, [])"), say("formatQualityExcludedScope(0, [], 2, [7, null])"),
    say('formatCheckupCheckedItems({ excluded: 2, deleted: 1, numeric: 0, dates: [] })[0][1]'), say('formatCheckupCheckedItems({ excluded: 0, deleted: 0, numeric: 0, dates: [] })[0][1]')
  ], [
    "下面的检查不含删掉的 1 行（第 7 行）。", "下面的检查不含不计入分析的 2 行（第 5、6 行）。", "下面的检查不含删掉的 2 行。",
    "每一行都和其他行比较过，删掉的 1 行除外，另有 2 行不计入分析", "每一行都和其他行比较过"
  ]);
  switchLanguage(scope, "en");
  assert.deepEqual([
    say("formatQualityExcludedScope(0, [], 1, [7])"),
    say('formatCheckupCheckedItems({ excluded: 0, deleted: 2, numeric: 0, dates: [] })[0][1]')
  ], [
    "The checks below leave out the 1 deleted row (row 7).",
    "every row compared with the others, except the 2 deleted rows"
  ]);
  // A placeholder's message says “the rows in analysis” with deleted rows too.
  assert.equal(say("formatPlaceholderRowCount(4, true)"), "the rows in analysis are still 4");
});

test("v4.0.0 ⑨ (spec 5.3): the sidebar's 改动 row and 已处理's first line count the 数据 module's changes; 查看改动 opens the list of the changes; none without a change; English", async () => {
  const scope = await importCsvFile(V409_TABLE, "范围.csv");
  assert.deepEqual([isHidden(scope, "sidebarChangesRow"), isHidden(scope, "checkupHandledSection")], [true, true]);
  scope.evaluate(v404Change([{ index: 1, field: "金额", value: "25" }, { index: 4, field: "城市", value: "杭州" }]));
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  scope.evaluate('applyTableStep({ kind: "dropField", field: "城市" })');
  assert.deepEqual([isHidden(scope, "sidebarChangesRow"), textOf(scope, "sidebarChangesValue")], [false, "4 处"]);
  assert.deepEqual([isHidden(scope, "checkupHandledSection"), htmlText(scope, "checkupHandled")], [false, "在“数据表”里用 3 步改了 4 处 · 改了 2 格，删了 1 行，去掉了 1 列 查看改动"]);
  scope.evaluate('setRowExclusion("duplicateRows", true)');
  assert.match(htmlText(scope, "checkupHandled"), /^在“数据表”里用 3 步改了 4 处 · 改了 2 格，删了 1 行，去掉了 1 列 查看改动 整行重复：/);
  switchLanguage(scope, "en");
  assert.deepEqual([textOf(scope, "sidebarChangesValue"), htmlText(scope, "checkupHandled").split(" See the changes")[0]], ["4", "4 changes in Table, in 3 steps · 2 cells changed, 1 row deleted, 1 column removed"]);
  switchLanguage(scope, "zh");
  // 查看改动: the 数据 module, the list open.
  scope.evaluate('showModule("checkupSection")');
  scope.evaluate('handleCheckupHandledClick({ target: { closest: () => ({ dataset: { checkupChanges: "" } }) } })');
  assert.deepEqual([scope.evaluate("document.body.dataset.module"), isHidden(scope, "dataChangeList")], ["dataSection", false]);
  // Every change undone: neither shows.
  for (let i = 0; i < 4; i += 1) scope.evaluate("undoTableStep()");
  assert.deepEqual([isHidden(scope, "sidebarChangesRow"), textOf(scope, "sidebarChangesValue")], [true, ""]);
  assert.doesNotMatch(htmlText(scope, "checkupHandled"), /在“数据表”里/);
  assert.match(indexHtmlSource(), /<div id="sidebarChangesRow" class="hidden"><dt>改动<\/dt><dd id="sidebarChangesValue"><\/dd><\/div>/);
});

test("v4.0.0 ⑨ (R38): back from 换一个文件 after a change, the import message starts with 读文件时：; without a change it is as before; English", async () => {
  const scope = await importCsvFile(V409_TABLE, "范围.csv");
  const first = textOf(scope, "statusPanel");
  scope.evaluate("showUploadPage(); returnToAnalysis()");
  assert.equal(textOf(scope, "statusPanel"), first);
  scope.evaluate(v404Change([{ index: 1, field: "金额", value: "25" }]));
  scope.evaluate("showUploadPage(); returnToAnalysis()");
  assert.equal(textOf(scope, "statusPanel"), `读文件时：${first}`);
  scope.evaluate('setInterfaceLanguage("en"); rewriteStatusMessage()');
  assert.match(textOf(scope, "statusPanel"), /^When the file was read: 范围\.csv is loaded/);
});

test("v4.0.0 ⑨ (D3, R40): a total whose details include a deleted row says （含已删除的第 N 行）; without one the matches are as before; English", async () => {
  const scope = await importCsvFile("项目,金额\na,10\nb,20\nc,30\n合计,60\n", "合计.csv");
  assert.equal(scope.evaluate("JSON.stringify(state.suspectedTotals[0].matches[0])").includes("deletedLines"), false);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  assert.deepEqual(v403(scope, "state.suspectedTotals"), [], "D3 乙: 10 + 30 is not 60");
  assert.doesNotMatch(scope.evaluate("JSON.stringify([state.suspectedTotals, buildReportData(new Date(2026, 11, 6)).quality.suspectedTotals])"), /deletedLines/);
  assert.doesNotMatch(scope.evaluate("buildHtmlReport(buildReportData(new Date(2026, 11, 6)))"), /含已删除/);
  const other = await importCsvFile("项目,金额\na,10\nb,20\nc,30\n合计,40\n", "合计.csv");
  assert.deepEqual(v403(other, "state.suspectedTotals"), []);
  other.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  assert.equal(other.evaluate("formatSuspectedTotal(state.suspectedTotals[0])"), "第 5 行「合计」：金额等于第 2–4 行中的明细之和（2 行）。");
  assert.equal(other.evaluate("JSON.stringify(state.suspectedTotals)").includes("deletedLines"), false);
  switchLanguage(other, "en");
  assert.equal(other.evaluate("formatSuspectedTotal(state.suspectedTotals[0])"), "Row 5 “合计”: 金额 equals the sum of the detail rows among rows 2–4 (2 rows).");
  switchLanguage(scope, "en");
  assert.equal(scope.evaluate("formatTotalDeletedAddends({ deletedLines: [3, null] })"), " (including 2 deleted rows)");
  switchLanguage(scope, "zh");
  assert.equal(scope.evaluate("formatTotalDeletedAddends({ deletedLines: [3, null] })"), "（含已删除的 2 行）");
  scope.evaluate("undoTableStep()");
  assert.equal(scope.evaluate("JSON.stringify(state.suspectedTotals[0].matches[0])").includes("deletedLines"), false);
});

test("v4.0.0 ⑨ (spec 7, R40): the report says it uses the changed table, counts 删掉的行, names the deleted rows in its scope and writes 已去掉 for a removed column; without a change it is as before; English", async () => {
  const scope = await importCsvFile(V409_TABLE, "范围.csv");
  // The times fixed (as v341PageHashes() does): the import's own time is the clock's.
  const report = () => scope.evaluate('(() => { const data = buildReportData(new Date(2026, 11, 6, 9, 0)); data.analysisTime = "T"; data.analysisTimeIso = "T"; data.exportTime = "T"; return buildHtmlReport(data); })()');
  const before = report();
  assert.doesNotMatch(before, /在页面里改了|删掉的行|已去掉/);
  scope.evaluate(v404Change([{ index: 1, field: "金额", value: "25" }]));
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  scope.evaluate('applyTableStep({ kind: "dropField", field: "城市" })');
  const html = report();
  assert.match(html, /<h2>数据规模<\/h2>\s*<p>在页面里改了 3 处（改了 1 格、删了 1 行、去掉了 1 列），这份报告按改过的表写。<\/p>/);
  assert.match(html, /<div class="label">原始数据行数<\/div><div class="value">6<\/div><\/div><div class="scale-card"><div class="label">删掉的行<\/div><div class="value">1<\/div>/);
  assert.match(html, /<p>下面的检查不含删掉的 1 行（第 2 行）。<\/p>/);
  assert.doesNotMatch(html, /筛选影响|未设置筛选|筛选条件|数据质量部分/);
  assert.match(html, /<td>城市<\/td><td>文字<\/td><td>已去掉<\/td>/);
  const data = v403(scope, "buildReportData(new Date(2026, 11, 6, 9, 0))");
  assert.deepEqual([data.edits, data.dataScale.deletedRows, data.quality.excludedScope], [{ count: 3, cells: 1, rows: 1, columns: 1 }, 1, { totalRows: 6, excludedRows: 0, lines: [], deletedRows: 1, deletedLines: [2] }]);
  switchLanguage(scope, "en");
  const english = report();
  assert.match(english, /<p>3 changes were made in the page \(1 cell changed, 1 row deleted, 1 column removed\); this report uses the changed table\.<\/p>/);
  assert.match(english, /<div class="label">Rows deleted<\/div><div class="value">1<\/div>/);
  assert.match(english, /<td>城市<\/td><td>Text<\/td><td>Removed<\/td>/);
  // Undone: the report of before, byte for byte.
  switchLanguage(scope, "zh");
  for (let i = 0; i < 3; i += 1) scope.evaluate("undoTableStep()");
  assert.equal(report(), before);
  assert.deepEqual(Object.keys(v403(scope, "buildReportData(new Date(2026, 11, 6, 9, 0))")).includes("edits"), false);
});

test("v4.0.0 ⑨: a removed column's name in the 数据 module has 已去掉 by it, only the name struck through; English Removed; restored, as before", async () => {
  const scope = await importCsvFile(V409_TABLE, "范围.csv");
  const head = () => scope.elements.get("dataTable").innerHTML.match(/<thead>.*<\/thead>/)[0];
  const plain = head();
  scope.evaluate('applyTableStep({ kind: "dropField", field: "金额" })');
  assert.match(head(), /<th class="is-dropped"><span class="data-dropped-name">金额<\/span><span class="data-excluded-tag">已去掉<\/span><\/th>/);
  switchLanguage(scope, "en");
  assert.match(head(), /<span class="data-dropped-name">金额<\/span><span class="data-excluded-tag">Removed<\/span>/);
  switchLanguage(scope, "zh");
  scope.evaluate("undoTableStep()");
  assert.equal(head(), plain);
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  assert.match(css, /\.data-table th\.is-dropped \{\s*color: var\(--text-secondary\);\s*\}/);
  assert.match(css, /\.data-table th\.is-dropped \.data-dropped-name \{\s*text-decoration: line-through;\s*\}/);
});

// ---- v4.0.0 ⑨ with ⑦: while changes wait, the sentences of the changes are those of the last check ----
test("v4.0.0 ⑨ with ⑦ (R33): while changes wait, the report and 已处理's first line count the changes of the last check, as the rest of them; the sidebar keeps the 数据 bar's count; after the check, the changes", async () => {
  const scope = await v407Open();
  const edits = () => v403(scope, '(() => { const data = buildReportData(new Date(2026, 11, 6, 9, 0)); return data.edits || null; })()');
  const handled = () => htmlText(scope, "checkupHandled");
  // The first change waits: the last check has none.
  scope.evaluate(v404Change([{ index: 4, field: "b", value: "w" }]));
  assert.equal(scope.evaluate("Boolean(state.recheckPending)"), true);
  assert.equal(edits(), null);
  switchLanguage(scope, "en");
  switchLanguage(scope, "zh");
  assert.doesNotMatch(handled(), /在“数据表”里/);
  assert.deepEqual([isHidden(scope, "sidebarChangesRow"), textOf(scope, "sidebarChangesValue")], [false, "1 处"]);
  // Checked: the change.
  scope.evaluate("recheckPendingChanges()");
  assert.deepEqual(edits(), { count: 1, cells: 1, rows: 0, columns: 0 });
  assert.match(handled(), /^在“数据表”里改了 1 处 · 改了 1 格 查看改动/);
  // Two more wait (a cell, a row): still the one of the last check, also after a change of language.
  scope.evaluate(v404Change([{ index: 2, field: "b", value: "q" }]));
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  assert.equal(scope.evaluate("Boolean(state.recheckPending)"), true);
  assert.deepEqual(edits(), { count: 1, cells: 1, rows: 0, columns: 0 });
  switchLanguage(scope, "en");
  assert.match(handled(), /^1 change in Table · 1 cell changed See the changes/);
  assert.equal(textOf(scope, "sidebarChangesValue"), "3");
  switchLanguage(scope, "zh");
  scope.evaluate("recheckPendingChanges()");
  assert.deepEqual(edits(), { count: 3, cells: 2, rows: 1, columns: 0 });
  assert.match(handled(), /^在“数据表”里改了 3 处 · 改了 2 格，删了 1 行 查看改动/);
});

test("v4.0.0 ⑨ (contract 5): a reset clears the sidebar's 改动 row, as the other rows of the sidebar", async () => {
  const scope = await importCsvFile(V409_TABLE, "范围.csv");
  scope.evaluate(v404Change([{ index: 1, field: "金额", value: "25" }]));
  assert.deepEqual([isHidden(scope, "sidebarChangesRow"), textOf(scope, "sidebarChangesValue")], [false, "1 处"]);
  scope.evaluate("resetAnalysisState()");
  assert.deepEqual([isHidden(scope, "sidebarChangesRow"), textOf(scope, "sidebarChangesValue")], [true, ""]);
});

test("v4.0.0 ⑩ (R35): the fingerprint: a change not exported asks, an export takes it away, undo back to the export does not ask, a row left out after the export asks", async () => {
  const page = await v410Page();
  const asks = () => page.evaluate("hasUnexportedChanges()");
  assert.deepEqual([asks(), page.evaluate("state.exportedFingerprint")], [false, null]);
  // Without an export: the file itself is what is kept.
  page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  assert.equal(asks(), true);
  page.evaluate("undoTableStep()");
  assert.equal(asks(), false);
  // Rows left out or spellings treated as blank alone (no change in 数据): nothing asked, as before
  // v4.0.0; the fingerprint moves all the same.
  const imported = page.evaluate("buildContentFingerprint()");
  page.evaluate('setRowExclusion("duplicateRows", true)');
  assert.deepEqual([asks(), page.evaluate("buildContentFingerprint()") === imported], [false, false]);
  page.evaluate('setRowExclusion("duplicateRows", false)');
  page.evaluate("confirmAllCommonPlaceholders()");
  assert.deepEqual([asks(), JSON.parse(page.evaluate("buildContentFingerprint()"))[3].map(([field]) => field)], [false, ["金额"]]);
  page.evaluate("setCheckupConfirmations({}, countTreatedCells(), false)");
  assert.equal(page.evaluate("buildContentFingerprint()"), imported);
  // A change and rows left out: asked; the change undone, the rows still out: not.
  page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  page.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(asks(), true);
  page.evaluate("undoTableStep()");
  assert.equal(asks(), false);
  page.evaluate('setRowExclusion("duplicateRows", false)');
  // Export → change a cell → undo: no question.
  page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  page.evaluate('exportCleanedTable("csv")');
  assert.deepEqual([page.downloads.length, asks()], [1, false]);
  page.evaluate(v404Change([{ index: 1, field: "金额", value: "25" }]));
  assert.equal(asks(), true);
  page.evaluate("undoTableStep()");
  assert.equal(asks(), false);
  // Export → 不计入分析: asked.
  page.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(asks(), true);
  // The Excel export records too (after its frame).
  page.evaluate('exportCleanedTable("xlsx")');
  await v410Wait(() => page.downloads.length === 2, "the Excel export");
  assert.equal(asks(), false);
  // A removed column and its undo; the fingerprint names the column.
  page.evaluate('applyTableStep({ kind: "dropField", field: "城市" })');
  assert.deepEqual([asks(), JSON.parse(page.evaluate("buildContentFingerprint()"))[4]], [true, ["城市"]]);
  page.evaluate("undoTableStep()");
  assert.equal(asks(), false);
  // A new import: nothing to ask about.
  page.evaluate(v404Change([{ index: 1, field: "金额", value: "25" }]));
  put(page.context, "__next", v410File("表二.csv", "a,b\n1,2\n"));
  await page.evaluate("parseDataFile(__next)");
  assert.deepEqual([asks(), page.evaluate("state.exportedFingerprint")], [false, null]);
});

// Each entry, started with a change not exported; returns what the entry's handler returned.
const V410_ENTRIES = {
  file: (page) => {
    const event = { target: { files: [v410File("表二.csv", "a,b\n1,2\n")], value: "C:\\fakepath\\表二.csv" } };
    page.fire("csvFile", "change", event);
    // The input is cleared before the dialog waits.
    assert.equal(event.target.value, "");
    return "表二.csv";
  },
  drop: (page) => {
    v411Drop(page, v410File("表三.csv", "a,b\n1,2\n"));
    return "表三.csv";
  },
  sample: (page) => {
    page.fire("loadSample", "click");
    return "sample-orders.csv";
  }
};

for (const [entry, start] of Object.entries(V410_ENTRIES)) {
  test(`v4.0.0 ⑩ (spec 5.5, R9): ${entry}: with a change not exported the page's dialog asks first; 取消, 不要了，继续 and 先导出整理好的表`, async () => {
    // 取消: nothing imported, the change kept, the focus back where it was.
    let page = await v410Page();
    page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
    page.evaluate("dom.loadSample.focus()");
    start(page);
    await v410Wait(() => !!page.evaluate("isLeaveDialogOpen()"), "the dialog");
    assert.deepEqual(page.dialog(), [false, "改动还没导出：在“数据表”里改了 1 处，换文件后会丢。", ""]);
    assert.equal(page.elements.get("leaveDialog").classList.contains("hidden"), false);
    assert.equal(page.evaluate("document.activeElement === dom.leaveDialogExport"), true);
    page.fire("leaveDialogCancel", "click");
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual([page.dialog(), page.evaluate("state.sourceFileName"), page.evaluate("state.editSteps.length"), page.downloads.length], [[true, "", ""], "表一.csv", 1, 0]);
    assert.equal(page.evaluate("document.activeElement === dom.loadSample"), true);
    // 不要了，继续: the new file, nothing downloaded.
    page = await v410Page();
    page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
    let name = start(page);
    await v410Wait(() => !!page.evaluate("isLeaveDialogOpen()"), "the dialog");
    page.fire("leaveDialogContinue", "click");
    await v410Wait(() => page.evaluate("state.sourceFileName") === name, "the new file");
    assert.deepEqual([page.dialog(), page.evaluate("state.editSteps.length"), page.downloads.length], [[true, "", ""], 0, 0]);
    // 先导出整理好的表: the cleaned table downloaded, 已开始下载, then the new file.
    page = await v410Page();
    page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
    name = start(page);
    await v410Wait(() => !!page.evaluate("isLeaveDialogOpen()"), "the dialog");
    page.fire("leaveDialogExport", "click");
    assert.deepEqual([page.downloads, page.dialog()[2], page.evaluate("[dom.leaveDialogExport.disabled, dom.leaveDialogContinue.disabled, dom.leaveDialogCancel.disabled].join()")], [[page.evaluate('buildCleanedFileName("csv", new Date())')], "已开始下载", "true,true,true"]);
    assert.equal(page.evaluate("state.sourceFileName"), "表一.csv");
    await v410Wait(() => page.evaluate("state.sourceFileName") === name, "the new file");
    assert.deepEqual(page.dialog(), [true, "", ""]);
  });
}

test("v4.0.0 ⑩ (R9): 换工作表: the same sheet or a page loading returns first (no dialog); with a change not exported the dialog; 取消, 不要了，继续, 先导出整理好的表", async () => {
  const buffer = buildXlsxBuffer([{ name: "甲", rows: V321_GOOD_ROWS }, { name: "乙", rows: V321_GOOD_ROWS }]);
  const click = (index) => `handleSheetSwitchClick({ target: { closest: () => ({ dataset: { sheetIndex: "${index}" } }) } }, "sidebar")`;
  const open = async () => {
    const { scope } = await v321ImportSheet("甲", { buffer });
    const downloads = [];
    put(scope.context, "__downloads", downloads);
    scope.evaluate("downloadUtf8TextFile = (content, fileName) => { __downloads.push(fileName); }");
    scope.evaluate(v404Change([{ index: 0, field: "金额", value: "11" }]));
    return { scope, downloads };
  };
  let { scope, downloads } = await open();
  // The early returns: the sheet open now; a page loading. No dialog, checked before waiting (a dialog
  // would never answer).
  let early = scope.evaluate(click(0));
  assert.equal(!scope.evaluate("isLeaveDialogOpen()"), true);
  await early;
  scope.evaluate('document.body.classList.add("is-loading")');
  early = scope.evaluate(click(1));
  assert.deepEqual([!scope.evaluate("isLeaveDialogOpen()"), scope.evaluate("state.sourceSheetName")], [true, "甲"]);
  await early;
  scope.evaluate('document.body.classList.remove("is-loading")');
  // 取消.
  let done = scope.evaluate(click(1));
  assert.deepEqual([!scope.evaluate("isLeaveDialogOpen()"), textOf(scope, "leaveDialogText")], [false, "改动还没导出：在“数据表”里改了 1 处，换文件后会丢。"]);
  scope.evaluate("answerLeaveDialog(false)");
  await done;
  assert.deepEqual([!scope.evaluate("isLeaveDialogOpen()"), scope.evaluate("state.sourceSheetName"), scope.evaluate("state.editSteps.length")], [true, "甲", 1]);
  // 不要了，继续.
  done = scope.evaluate(click(1));
  scope.evaluate("answerLeaveDialog(true)");
  await done;
  assert.deepEqual([scope.evaluate("state.sourceSheetName"), scope.evaluate("state.editSteps.length"), downloads.length], ["乙", 0, 0]);
  // 先导出整理好的表.
  ({ scope, downloads } = await open());
  done = scope.evaluate(click(1));
  scope.evaluate("exportBeforeLeaving()");
  assert.deepEqual([downloads.length, textOf(scope, "leaveDialogMessage")], [1, "已开始下载"]);
  await done;
  assert.deepEqual([scope.evaluate("state.sourceSheetName"), !scope.evaluate("isLeaveDialogOpen()")], ["乙", true]);
  // Back from the dialog, another file meanwhile: no switch.
  ({ scope } = await open());
  done = scope.evaluate(click(1));
  // (answered, then another file's sheets before the switch reads them)
  scope.evaluate("answerLeaveDialog(true); state.keptExcel = { ...state.keptExcel }");
  await done;
  assert.equal(scope.evaluate("state.sourceSheetName"), "甲");
});

test("v4.0.0 ⑩ (R34): a file that cannot be imported says so at once: no dialog, the analysis and its changes stay; its sentence is parseDataFile()'s; without a change, as before", async () => {
  for (const [file, expected] of [
    [() => v410File("大.csv", "a\n1\n", 26 * 1024 * 1024), "文件大小超过 25 MB，请拆分文件后重试。"],
    [() => v410File("说明.txt", "a\n1\n"), "不支持的文件格式。请上传 CSV、XLSX 或 XLS 文件。"]
  ]) {
    const page = await v410Page();
    page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
    page.fire("csvFile", "change", { target: { files: [file()], value: "x" } });
    v411Drop(page, file());
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual([!page.evaluate("isLeaveDialogOpen()"), textOf(page, "statusPanel"), page.evaluate("state.rows.length"), page.evaluate("state.editSteps.length"), page.evaluate("state.sourceFileName")], [true, expected, 6, 1, "表一.csv"]);
    switchLanguage(page, "en");
    assert.match(textOf(page, "statusPanel"), /^(The file is larger than 25 MB|This file type is not supported)/);
    // The same sentence as parseDataFile()'s, which clears the analysis (no change to keep there).
    const plain = await v410Page();
    put(plain.context, "__bad", file());
    plain.evaluate("parseDataFile(__bad)");
    assert.deepEqual([textOf(plain, "statusPanel"), plain.evaluate("state.rows.length")], [expected, 0]);
    plain.fire("csvFile", "change", { target: { files: [file()], value: "x" } });
    assert.deepEqual([!plain.evaluate("isLeaveDialogOpen()"), textOf(plain, "statusPanel")], [true, expected]);
  }
});

test("v4.0.0 ⑩: without a change not exported, every entry imports as before (no dialog); after an export, none either", async () => {
  for (const [entry, start] of Object.entries(V410_ENTRIES)) {
    const page = await v410Page();
    const name = start(page);
    assert.equal(!page.evaluate("isLeaveDialogOpen()"), true, entry);
    await v410Wait(() => page.evaluate("state.sourceFileName") === name, `${entry}: the new file`);
    const exported = await v410Page();
    exported.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
    exported.evaluate('exportCleanedTable("csv")');
    const next = start(exported);
    assert.equal(!exported.evaluate("isLeaveDialogOpen()"), true, entry);
    await v410Wait(() => exported.evaluate("state.sourceFileName") === next, `${entry}: after an export`);
  }
});

test("v4.0.0 ⑩ (R34): while the dialog is open: another file dropped says 先处理上面的对话框; a change of the import closes it and asks again; Esc is 取消; Tab goes round its buttons; English", async () => {
  const page = await v410Page();
  page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }, { index: 1, field: "城市", value: "杭州" }]));
  page.fire("loadSample", "click");
  assert.equal(textOf(page, "leaveDialogText"), "改动还没导出：在“数据表”里改了 2 处，换文件后会丢。");
  put(page.context, "__dialogDrop", { type: "drop", preventDefault() {}, dataTransfer: { types: ["Files"], files: [v410File("表三.csv", "a\n1\n")] } });
  page.evaluate("handleDialogFileDrag(__dialogDrop); handlePageFileDrag(__dialogDrop)");
  assert.deepEqual([textOf(page, "leaveDialogMessage"), page.evaluate("state.sourceFileName")], ["先处理上面的对话框", "表一.csv"]);
  let prevented = 0;
  put(page.context, "__drag", (type) => ({ type, preventDefault() { prevented += 1; } }));
  page.evaluate('handleDialogFileDrag(__drag("dragover")); dom.leaveDialogMessage.textContent = ""; handleDialogFileDrag(__drag("drop"))');
  assert.deepEqual([prevented, textOf(page, "leaveDialogMessage")], [2, "先处理上面的对话框"]);
  // Tab and Shift+Tab go round; Esc is 取消.
  const key = (name, shift = false) => JSON.parse(page.evaluate(`(() => { let stopped = false; handleLeaveDialogKeydown({ key: ${JSON.stringify(name)}, shiftKey: ${shift}, preventDefault() { stopped = true; } }); return JSON.stringify([stopped, Object.keys(dom).find((k) => dom[k] === document.activeElement) || ""]); })()`));
  assert.deepEqual([key("Tab"), key("Tab"), key("Tab"), key("Tab", true)], [[true, "leaveDialogContinue"], [true, "leaveDialogCancel"], [true, "leaveDialogExport"], [true, "leaveDialogCancel"]]);
  key("Escape");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual([page.dialog(), page.evaluate("state.sourceFileName")], [[true, "", ""], "表一.csv"]);
  // The import changed while it is open: closed and asked again (here nothing is left to lose: on).
  page.fire("loadSample", "click");
  assert.equal(!page.evaluate("isLeaveDialogOpen()"), false);
  page.evaluate("beginImport()");
  await v410Wait(() => page.evaluate("state.sourceFileName") === "sample-orders.csv", "the sample");
  assert.deepEqual(page.dialog(), [true, "", ""]);
  // English; rows left out alone ask nothing.
  const english = await v410Page({ language: "en" });
  english.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(english.evaluate("hasUnexportedChanges()"), false);
  english.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  english.fire("loadSample", "click");
  put(english.context, "__dialogDrop", { type: "drop", preventDefault() {}, dataTransfer: { types: ["Files"], files: [v410File("t.csv", "a\n1\n")] } });
  english.evaluate("handleDialogFileDrag(__dialogDrop); handlePageFileDrag(__dialogDrop)");
  assert.deepEqual([textOf(english, "leaveDialogText"), textOf(english, "leaveDialogMessage")], ["The changes are not exported: 1 change in Table will be lost when another file is opened.", "First answer the dialog above."]);
  english.evaluate("exportBeforeLeaving()");
  assert.equal(textOf(english, "leaveDialogMessage"), "The download has started.");
  await v410Wait(() => english.evaluate("state.sourceFileName") === "sample-orders-en.csv", "the English sample");
});

test("v4.0.0 ⑩: 先导出整理好的表 with nothing to export (every column removed) says so and the dialog stays; the changes waiting on a large table are checked first", async () => {
  const page = await v410Page();
  page.evaluate('applyTableStep({ kind: "dropField", field: "编号" }); applyTableStep({ kind: "dropField", field: "金额" }); applyTableStep({ kind: "dropField", field: "城市" })');
  page.fire("loadSample", "click");
  page.evaluate("exportBeforeLeaving()");
  assert.deepEqual([page.dialog(), page.downloads.length], [[false, "改动还没导出：在“数据表”里改了 3 处，换文件后会丢。", "没有导出，改动还在。可以选“不要了，继续”或“取消”。"], 0]);
  page.evaluate("answerLeaveDialog(false)");
  // Changes waiting (⑦): checked at once, then exported.
  const waiting = await v410Page();
  waiting.evaluate("shouldBatchEdits = () => true");
  waiting.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  assert.equal(waiting.evaluate("Boolean(state.recheckPending)"), true);
  waiting.fire("loadSample", "click");
  waiting.evaluate("exportBeforeLeaving()");
  assert.deepEqual([waiting.evaluate("Boolean(state.recheckPending)"), waiting.downloads.length, textOf(waiting, "leaveDialogMessage")], [false, 1, "已开始下载"]);
  await v410Wait(() => waiting.evaluate("state.sourceFileName") === "sample-orders.csv", "the sample");
});

test("v4.0.0 ⑩ (spec 5.5): leaving the page asks only with a change not exported, never in an automated browser; the listeners, the dialog's markup, its labels and the narrow layout", async () => {
  const page = await v410Page();
  const leave = () => page.evaluate("(() => { const event = { prevented: false, returnValue: undefined, preventDefault() { this.prevented = true; } }; const back = handleBeforeUnload(event); return JSON.stringify([event.prevented, event.returnValue === undefined ? null : event.returnValue, back === undefined ? null : back]); })()");
  assert.equal(leave(), "[false,null,null]");
  page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  assert.equal(leave(), '[true,"",""]');
  put(page.context, "navigator", { webdriver: true, languages: ["zh-CN"] });
  assert.equal(leave(), "[false,null,null]");
  // A headless browser says so in its user agent (navigator.webdriver may be false there).
  put(page.context, "navigator", { webdriver: false, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0", languages: ["zh-CN"] });
  assert.equal(leave(), "[false,null,null]");
  put(page.context, "navigator", { webdriver: false, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0", languages: ["zh-CN"] });
  assert.equal(leave(), '[true,"",""]');
  const script = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
  for (const line of ['window.addEventListener("beforeunload", handleBeforeUnload);', 'window.addEventListener("dragover", handleDialogFileDrag);', 'window.addEventListener("drop", handleDialogFileDrag);',
    'dom.leaveDialogExport.addEventListener("click", exportBeforeLeaving);', 'window.addEventListener("keydown", handleLeaveDialogKeydown, true);']) assert.ok(script.includes(line), line);
  // The one sample listener (basic: clickSampleButton() checks one click listener).
  assert.equal((page.listeners.get(page.elements.get("loadSample")) || []).filter(([type]) => type === "click").length, 1);
  assert.match(indexHtmlSource(), /<div id="leaveDialog" class="leave-dialog hidden" role="dialog" aria-modal="true" aria-labelledby="leaveDialogText">\s*<div class="leave-dialog-box">\s*<p id="leaveDialogText" class="leave-dialog-text"><\/p>\s*<p id="leaveDialogMessage" class="leave-dialog-message" role="status" aria-live="polite"><\/p>\s*<div class="leave-dialog-actions">\s*<button id="leaveDialogExport" type="button">先导出整理好的表（CSV）<\/button>\s*<button id="leaveDialogContinue" class="secondary-button" type="button">不要了，继续<\/button>\s*<button id="leaveDialogCancel" class="secondary-button" type="button">取消<\/button>/);
  // The buttons' English (the fake DOM has no data-i18n elements to switch: the keys are read).
  assert.deepEqual(JSON.parse(page.evaluate('JSON.stringify(["leave.export", "leave.continue", "leave.cancel"].map((key) => I18N_EN[key]))')), ["Export the cleaned table (CSV) first", "Discard and continue", "Cancel"]);
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  assert.match(css, /@media \(max-width: 480px\) \{\s*\.leave-dialog-actions \{\s*flex-direction: column;\s*align-items: stretch;\s*\}\s*\}/);
  assert.match(css, /\.leave-dialog \{\s*position: fixed;\s*inset: 0;\s*z-index: 200;/);
});

test("v4.0.0 ⑩ (spec 5.5): while the dialog is open the rest of the page is inert (not the dialog, not the scripts, not what was inert already); closed, as before", async () => {
  const page = await v410Page();
  page.evaluate(`(() => {
    const part = (tagName, inert) => ({ tagName, inert });
    globalThis.__parts = [part("HEADER", false), part("MAIN", false), part("SCRIPT", false), part("ASIDE", true), dom.leaveDialog];
    dom.leaveDialog.inert = false;
    document.body.children = __parts;
  })()`);
  const inert = () => JSON.parse(page.evaluate("JSON.stringify(__parts.map((x) => x.inert))"));
  page.evaluate(v404Change([{ index: 0, field: "城市", value: "杭州" }]));
  const asked = page.evaluate("askBeforeReplacing()");
  assert.deepEqual([page.evaluate("isLeaveDialogOpen()"), inert()], [true, [true, true, false, true, false]]);
  page.evaluate("answerLeaveDialog(false)");
  assert.equal(await asked, false);
  assert.deepEqual([page.evaluate("isLeaveDialogOpen()"), inert()], [false, [false, false, false, true, false]]);
});

test("v4.0.0 ⑩b: Excel's width of an ASCII text without a line break is its length, without splitting it into lines or looking up wide characters; every other text as before", async () => {
  const scope = await importCsvFile("k,v\n1,a\n", "宽.csv");
  const texts = ["abc", "a\tb c", "x".repeat(60), "", "~!@#$%^&*()_+{}|:<>?", "ab\nabcd", "ab\r\nabc", "ab\rabcde", "表格", "ＡＢ", "a😀", "한글", "é", "áb"];
  const result = JSON.parse(scope.evaluate(`JSON.stringify((() => {
    const original = String.prototype.split;
    const split = [];
    String.prototype.split = function (...args) { split.push(String(this)); return original.apply(this, args); };
    try {
      return { widths: ${JSON.stringify(texts)}.map((text) => measureExcelText(text)), split };
    } finally {
      String.prototype.split = original;
    }
  })())`));
  assert.deepEqual(result.widths, [3, 5, 60, 0, 20, 4, 3, 5, 4, 4, 3, 4, 1, 3]);
  // Only the texts with a line break or past ASCII are split.
  assert.deepEqual(result.split, ["ab\nabcd", "ab\r\nabc", "ab\rabcde", "表格", "ＡＢ", "a😀", "한글", "é", "áb"]);
});

test("v4.0.0 ⑩b: a number cell under 16 characters once its spaces are out is written without counting its significant digits; a longer one is counted (more than 15 stay text, as before)", async () => {
  const scope = await importCsvFile([
    "k,数",
    "1,12",
    "2,123456789012345",
    "3,1234567890123456",
    "4,\"$1,234,567,890.12\"",
    "5,-1234.5",
    "6,\"$12,345,678,901.25\"",
    "7,100"
  ].join("\n"), "数.csv");
  assert.equal(scope.evaluate('getFieldProfile("数").typeKey'), "numeric");
  const counted = [];
  const original = scope.context.countExcelSignificantDigits;
  scope.context.countExcelSignificantDigits = function counting(text, strategy) { counted.push(text); return original.call(this, text, strategy); };
  const downloads = v408Downloads(scope);
  scope.evaluate('exportCleanedTable("xlsx")');
  await v408Frame();
  const [file] = await downloads();
  assert.deepEqual(counted, ["1234567890123456", "$1,234,567,890.12", "$12,345,678,901.25"]);
  const cells = v408Sheet(file.bytes).cells.filter(([address]) => /^B[2-8]$/.test(address)).map(([, t, v]) => [t, v]);
  assert.deepEqual(cells, [["n", 12], ["n", 123456789012345], ["s", "1234567890123456"], ["n", 1234567890.12], ["n", -1234.5], ["n", 12345678901.25], ["n", 100]]);
  // The writer alone: spaces are not characters here (a number the page reads with spaces around it).
  counted.length = 0;
  const write = (text) => JSON.parse(scope.evaluate(`JSON.stringify(buildCleanedColumnWriters(["数"])[0](${JSON.stringify(text)}))`));
  assert.deepEqual([write("   123456789012345   "), write("  1234567890123456 ")].map((cell) => cell && cell.t), ["n", null]);
  assert.deepEqual(counted, ["  1234567890123456 "]);
});

// ---- v4.1.0 ②a: D3 乙 (spec 6.4–6.8) ----

// The checks of a scope, by file row (a stand-in keeps its file row), so a table with rows deleted and
// the same table committed without them compare. The totals' contiguous is compared by file rows (6.8).
const V410_PROJECT = `JSON.stringify((() => {
  const L = (i) => (i === null || i === undefined ? null : getSourceRowNumber(state.rows[i]));
  const P = {};
  P.types = state.profiles.map((p) => [p.field, p.typeKey, p.inferredTypeKey, p.dateStrategy && p.dateStrategy.order, JSON.stringify(p.numberStrategy)].join("|"));
  P.quality = getQualityProfiles().map((p) => [p.field, p.typeKey, p.missingCount, p.nonMissingCount, p.conversionFailureCount, p.uniqueCount, JSON.stringify(p.sampleValues)].join("|"));
  P.rowCount = getQualityRowCount();
  ["totalMissing", "duplicateRows", "placeholders", "dateStyles", "lookAlikes", "idDuplicates", "numericLooking", "constantFields", "formulaErrors", "parseWarnings"].forEach((k) => { P[k] = JSON.stringify(qualityOf(k)); });
  P.totals = state.suspectedTotals.map((t) => [t.line, t.field, t.label, t.matches.map((m) => [m.scope, m.fields, m.firstLine, m.lastLine, m.rowCount, m.lastLine - m.firstLine + 1 === m.rowCount])]);
  P.labelRows = state.totalLabelRows.map((r) => [L(r.index), r.field, r.label]);
  P.groups = (state.duplicateRowGroups || []).map((g) => g.map(L));
  const s = state.checkupSummary;
  P.checkup = s && { rowCount: s.rowCount, kinds: s.kinds.map((k) => [k.kind, k.rows.map(L), k.cells.map((c) => [L(c.index), c.field])]) };
  P.others = (state.checkupOthers || []).map((f) => [f.kind, f.field || null, f.count ?? null]);
  P.included = getIncludedRows().map((row) => getSourceRowNumber(row));
  P.numericStats = JSON.stringify(state.numericStats);
  P.categoryStats = JSON.stringify(state.categoryStats);
  P.qnum = JSON.stringify(getQualityNumericStats().map((x) => [x.field, x.count, x.min, x.max, x.median, x.lowerBound, x.upperBound, x.outlierCount]));
  P.cleaned = (() => { const t = buildCleanedTable(); return JSON.stringify([t.fields, t.cells, t.blankRows]); })();
  P.problemRows = state.problemCategories.map((c) => [c.kind, c.field || "", c.key || "", (listProblemRows(c)?.items || []).map((item) => [item.line, item.note])]);
  return P;
})())`;

// The same table committed without its deleted rows (no cell is changed in these tests), the date columns
// in the order of the import (D4), as fuzz3.cjs's reference.
function v410Recommit(app) {
  const data = JSON.parse(app.evaluate(`JSON.stringify((() => {
    const keep = state.baseRows.map((row, index) => index).filter((index) => !state.deletedRows.has(index));
    const lines = keep.map((index) => getSourceRowNumber(state.baseRows[index]));
    const kept = new Set(lines);
    return {
      fields: state.fields, rows: keep.map((index) => state.baseRows[index]), sheet: state.sourceSheetName || "", hints: { ...state.numberFormatHints },
      warnings: state.baseParseWarnings.filter((warning) => warning.row === null || warning.row === undefined || kept.has(warning.row)), lines,
      formula: state.sourceHasFormulaErrors ? keep.map((index) => state.sourceFormulaErrors.get(state.baseRows[index]) || null) : null,
      dates: state.sourceType === "excel" ? keep.map((index) => state.sourceDateCells.get(state.baseRows[index]) || null) : null,
      orders: { ...state.baseDateOrders }
    };
  })())`));
  const ref = createExcelContext({ language: app.evaluate("currentLanguage") });
  put(ref.context, "__ref", data);
  ref.evaluate("commitTabularData(__ref.fields, __ref.rows, 'ref', beginImport(), __ref.warnings, __ref.sheet, __ref.hints, null, __ref.lines, __ref.formula, __ref.dates)");
  ref.evaluate(`(() => { state.baseDateOrders = Object.assign(Object.create(null), __ref.orders); Object.keys(__ref.orders).forEach((f) => { if (!getFieldProfile(f)) return; ["dateStyles", "writings", "dateStyleRows", "lookAlikeRows", "placeholderCells"].forEach((n) => state.formatScans[n].delete(f)); rebuildConfirmedFieldProfile(f); }); state.qualityLayerCache = null; rebuildAnalysisFromProfiles(() => ""); })()`);
  return ref;
}

test("v4.1.0 ②a (spec 6.4): the checks after deleting rows are those of the table committed without them (totals, repeated rows, formula errors, date cells, a day-first column)", async () => {
  const tables = [
    ["tests/fixtures/checkup/messy.csv", "state.baseRows.map((r, i) => i).filter((i) => i % 11 === 3 || i === state.duplicateRowGroups[0][0] || i === state.suspectedTotals[0]?.index)"],
    ["tests/fixtures/stage3/分区小计表.csv", "state.totalLabelRows.map((r) => r.index)"],
    ["tests/fixtures/stage3/en-subtotal.csv", "[4, 7]"],
    ["tests/fixtures/stage3/公式错误.xlsx", "state.baseRows.map((r, i) => i).filter((i) => state.sourceFormulaErrors.get(state.baseRows[i]) || i % 5 === 1)"],
    ["tests/fixtures/stage3/en-formula-errors.xlsx", "state.baseRows.map((r, i) => i).filter((i) => state.sourceFormulaErrors.get(state.baseRows[i])).slice(0, 1)"],
    ["tests/fixtures/stage3/花名册.xlsx", "state.baseRows.map((r, i) => i).filter((i) => state.sourceDateCells.get(state.baseRows[i])).slice(0, 2)"],
    ["tests/fixtures/stage3/门店报表.xlsx", "state.baseRows.map((r, i) => i).filter((i) => i % 4 === 0)"],
    ["e1.csv", "[0]", "日期,金额\n" + ["13/01/2025", "05/02/2025", "06/03/2025", "07/04/2025", "08/05/2025", "09/06/2025"].map((d, i) => `${d},${i + 1}`).join("\n")]
  ];
  const seen = { totals: 0, groups: 0, formula: 0, dates: 0, dmy: 0, typeChanged: 0 };
  for (const [file, pick, text] of tables) {
    const app = text ? await importRepoFile(file, { bytes: Buffer.from(text) }) : await importRepoFile(file);
    const rows = JSON.parse(app.evaluate(`JSON.stringify(${pick})`));
    assert.ok(rows.length > 0, file);
    const before = JSON.parse(app.evaluate("JSON.stringify({ totals: state.suspectedTotals.length, groups: (state.duplicateRowGroups || []).length, formula: state.sourceHasFormulaErrors, dates: state.dateCellFields.size, dmy: Object.values(state.baseDateOrders).includes('dmy'), types: state.profiles.map((p) => p.typeKey).join() })"));
    app.evaluate(`applyTableStep({ kind: "deleteRows", rows: ${JSON.stringify(rows)} })`);
    const got = JSON.parse(app.evaluate(V410_PROJECT));
    const ref = v410Recommit(app);
    const want = JSON.parse(ref.evaluate(V410_PROJECT));
    Object.keys(want).forEach((key) => assert.deepEqual(got[key], want[key], `${file} ${key}`));
    // The app's own contiguous is by file rows (6.8): a gap of a deleted row is not contiguous.
    JSON.parse(app.evaluate("JSON.stringify(state.suspectedTotals.flatMap((t) => t.matches.map((m) => [m.contiguous, m.lastLine - m.firstLine + 1 === m.rowCount, 'deletedLines' in m])))"))
      .forEach(([contiguous, byLines, deletedLines]) => assert.deepEqual([contiguous, deletedLines], [byLines, false], file));
    seen.totals += before.totals ? 1 : 0;
    seen.groups += before.groups ? 1 : 0;
    seen.formula += before.formula ? 1 : 0;
    seen.dates += before.dates ? 1 : 0;
    seen.dmy += before.dmy ? 1 : 0;
    seen.typeChanged += before.types !== app.evaluate("state.profiles.map((p) => p.typeKey).join()") ? 1 : 0;
    // Undone, every row is the import's very object again.
    app.evaluate("undoTableStep()");
    assert.equal(app.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true, file);
  }
  // Each kind of table was there: totals, repeated rows, formula errors, date cells, a day-first column, a column read another way.
  Object.entries(seen).forEach(([kind, count]) => assert.ok(count > 0, kind));
});

test("v4.1.0 ②a (spec 6.4): a deleted row is a blank stand-in with its file row, no formula error, no date cell; the page, the exports and the change list show what it holds", async () => {
  const app = await importRepoFile("tests/fixtures/stage3/公式错误.xlsx");
  const index = Number(app.evaluate("state.baseRows.findIndex((row) => state.sourceFormulaErrors.get(row))"));
  assert.ok(index >= 0);
  const fields = JSON.parse(app.evaluate("JSON.stringify(state.fields)"));
  const original = JSON.parse(app.evaluate(`JSON.stringify(state.baseRows[${index}])`));
  const line = Number(app.evaluate(`getSourceRowNumber(state.baseRows[${index}])`));
  app.evaluate(`applyTableStep({ kind: "deleteRows", rows: [${index}] })`);
  assert.deepEqual(JSON.parse(app.evaluate(`JSON.stringify([
    Object.keys(state.rows[${index}]), Object.values(state.rows[${index}]).every((value) => value === ""),
    getSourceRowNumber(state.rows[${index}]), state.sourceFormulaErrors.has(state.rows[${index}]), state.sourceDateCells.has(state.rows[${index}]),
    state.rows[${index}] === state.baseRows[${index}], getCurrentTable().rows[${index}] === state.baseRows[${index}]
  ])`)), [fields, true, line, false, false, false, true]);
  // The 数据 table: the row's own cells, struck through as 已删除.
  app.evaluate(`showModule("dataSection"); state.dataPage = ${Math.floor(index / 50) + 1}; renderDataArea()`);
  const html = app.elements.get("dataTable").innerHTML;
  const tr = html.split("<tr").find((part) => part.includes(`data-row="${index}" `));
  assert.ok(tr && tr.startsWith(' class="is-deleted"'), "the deleted row is drawn");
  fields.forEach((field, column) => {
    const cell = new RegExp(`<td data-row="${index}" data-col="${column}"(?: class="[^"]*")?>([^<]*)</td>`).exec(tr);
    assert.ok(cell, field);
    assert.equal(cell[1], app.evaluate(`escapeHtml(displayValue(${JSON.stringify(original[field] ?? "")}))`), field);
  });
  // The cleaned table: without the row, no blank row for it.
  assert.equal(app.evaluate(`buildCleanedTable().rows.includes(state.rows[${index}]) || buildCleanedTable().rows.length !== getIncludedRows().length - buildCleanedTable().blankRows`), false);
  // A cell of the deleted row changed: the change list has its original and its new text, and the row deleted.
  const field = fields.find((name) => typeof original[name] === "string" && original[name] && !app.evaluate(`hasSourceFormulaError(${index}, ${JSON.stringify(name)})`));
  app.evaluate(`applyTableStep({ kind: "cells", cells: [{ index: ${index}, field: ${JSON.stringify(field)}, value: "新的" }] })`);
  const changes = JSON.parse(app.evaluate("JSON.stringify(listEditChanges())"));
  assert.deepEqual(changes.filter((entry) => entry[0] === line), [[line, "", "", "", "删除这一行（手动）"], [line, field, original[field], "新的", "改了这一格（手动）"]]);
  assert.equal(app.evaluate(`getCurrentTable().rows[${index}][${JSON.stringify(field)}]`), "新的");
  assert.equal(app.evaluate(`state.rows[${index}][${JSON.stringify(field)}]`), "");
  app.evaluate("undoTableStep()");
  // Every other row is the same object in both.
  assert.equal(app.evaluate(`getCurrentTable().rows.every((row, i) => i === ${index} || row === state.rows[i])`), true);
  // Restored: the import's object everywhere.
  app.evaluate(`applyTableStep({ kind: "restoreRows", rows: [${index}] })`);
  assert.equal(app.evaluate(`state.rows[${index}] === state.baseRows[${index}] && getCurrentTable().rows === state.rows`), true);
});

test("v4.1.0 ②a: after deleting rows, editing, deleting the edited row and undoing it all, every row of state.rows is the import's object", async () => {
  const app = await importRepoFile("tests/fixtures/checkup/messy.csv");
  const field = app.evaluate("state.fields[1]");
  app.evaluate(`applyTableStep({ kind: "cells", cells: [{ index: 5, field: ${JSON.stringify(field)}, value: "x1" }, { index: 9, field: ${JSON.stringify(field)}, value: "x2" }] })`);
  app.evaluate('applyTableStep({ kind: "deleteRows", rows: [5, 6, 7] })');
  app.evaluate('applyTableStep({ kind: "restoreRows", rows: [6] })');
  app.evaluate('applyTableStep({ kind: "dropField", field: state.fields[2] })');
  assert.equal(app.evaluate("getCurrentTable().rows[5][state.fields[1]]"), "x1");
  assert.equal(app.evaluate("state.rows[5][state.fields[1]]"), "");
  while (app.evaluate("state.editPosition") > 0) app.evaluate("undoTableStep()");
  assert.equal(app.evaluate("state.rows.length === state.baseRows.length && state.rows.every((row, index) => row === state.baseRows[index])"), true);
  assert.equal(app.evaluate("getCurrentTable().rows === state.rows"), true);
});

test("v4.1.0 ②a (spec 6.5): while changes wait, 改动 N 处 counts the cells as the user sees them; a row deleted or restored is one", async () => {
  const scope = await v407Open();
  const count = () => Number(scope.evaluate("countWaitingChanges()"));
  // A row deleted: 1. Restored: 0 (nothing waits any more).
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [2] })');
  assert.equal(count(), 1);
  scope.evaluate('applyTableStep({ kind: "restoreRows", rows: [2] })');
  assert.equal(count(), 0);
  // A deleted row's cell changed: the row and the cell, 2; the cell typed back: 1.
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [3] })');
  scope.evaluate(v404Change([{ index: 3, field: "b", value: "q" }]));
  assert.equal(count(), 2);
  scope.evaluate(`applyTableStep({ kind: "cells", cells: [{ index: 3, field: "b", value: undefined }] })`);
  assert.equal(count(), 1);
  // A cell changed, then its row deleted: 2; the row restored: 1.
  scope.evaluate(v404Change([{ index: 1, field: "b", value: "w" }]));
  assert.equal(count(), 2);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  assert.equal(count(), 3);
  scope.evaluate('applyTableStep({ kind: "restoreRows", rows: [1] })');
  assert.equal(count(), 2);
  // Checked again, then a row that was deleted before the check is changed: 1 (the stand-in is not compared).
  scope.evaluate("recheckPendingChanges()");
  assert.equal(count(), 0);
  scope.evaluate(v404Change([{ index: 3, field: "b", value: "r" }]));
  assert.equal(count(), 1);
});

test("v4.1.0 ②a (spec 6.6): deleting the subtotal rows makes 门店 text, and the line over the table says why; restoring, undoing and redoing too; both languages", async () => {
  for (const [language, words] of [["zh", ["删掉 5 行以后，「门店」按文字读了。", "撤销以后，「门店」是编号列了。", "重做以后，「门店」按文字读了。", "恢复 5 行以后，「门店」是编号列了。", "删掉第 2 行以后，「数量」按数字读了。", "恢复第 2 行以后，「数量」按文字读了。"]],
    ["en", ["After deleting 5 rows, “门店” reads as text.", "After undoing, “门店” is an ID column.", "After redoing, “门店” reads as text.", "After restoring 5 rows, “门店” is an ID column.", "After deleting row 2, “数量” reads as numbers.", "After restoring row 2, “数量” reads as text."]]]) {
    const scope = await importRepoFile("tests/fixtures/stage3/分区小计表.csv", { language });
    const say = () => scope.elements.get("dataEditNotice").innerHTML;
    const labels = JSON.parse(scope.evaluate("JSON.stringify(state.totalLabelRows.map((row) => row.index))"));
    assert.deepEqual(labels, [3, 6, 8, 12, 13]);
    assert.equal(scope.evaluate('getFieldProfile("门店").typeKey'), "id");
    scope.evaluate(`applyTableStep({ kind: "deleteRows", rows: ${JSON.stringify(labels)} })`);
    assert.equal(say(), `<span>${words[0]}</span>`);
    scope.evaluate("undoTableStep()");
    assert.equal(say(), `<span>${words[1]}</span>`);
    scope.evaluate("redoTableStep()");
    assert.equal(say(), `<span>${words[2]}</span>`);
    scope.evaluate(`applyTableStep({ kind: "restoreRows", rows: ${JSON.stringify(labels)} })`);
    assert.equal(say(), `<span>${words[3]}</span>`);
    // One row: its file row (数量 is text while x1 is in it: 3 numbers of 4). A cell's change: the words of v4.0.0.
    const one = await importRepoFile("one.csv", { language, bytes: Buffer.from("名称,数量\n甲,x1\n乙,5\n丙,6\n丁,7\n") });
    assert.equal(one.evaluate('getFieldProfile("数量").typeKey'), "category");
    one.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
    assert.equal(one.elements.get("dataEditNotice").innerHTML, `<span>${words[4]}</span>`);
    one.evaluate('applyTableStep({ kind: "restoreRows", rows: [0] })');
    assert.equal(one.elements.get("dataEditNotice").innerHTML, `<span>${words[5]}</span>`);
    const cells = await importRepoFile("tests/fixtures/stage3/分区小计表.csv", { language });
    cells.evaluate(`applyTableStep({ kind: "cells", cells: ${JSON.stringify(labels.map((index) => ({ index, field: "门店", value: "人民路店" })))} })`);
    assert.equal(cells.elements.get("dataEditNotice").innerHTML, language === "zh" ? "<span>「门店」现在按文字读了。</span>" : "<span>“门店” is now read as text.</span>");
    cells.evaluate("undoTableStep()");
    assert.equal(cells.elements.get("dataEditNotice").innerHTML, language === "zh" ? "<span>「门店」现在是编号列了。</span>" : "<span>“门店” is now an ID column.</span>");
    // 重新体检 after waiting changes: the words of v4.0.0 (no cause).
    assert.equal(cells.evaluate("formatDataReadingChanged({ field: '门店', typeKey: 'category' }, null)"), language === "zh" ? "「门店」现在按文字读了。" : "“门店” is now read as text.");
  }
});

test("v4.1.0 ②a (spec 6.6): deleting rows that make a column read another way says why over the table", async () => {
  // 数量 is text while x1 and x2 are in it, and deleting their rows makes it a number column.
  const app = await importRepoFile("f.csv", { bytes: Buffer.from("名称,数量\n甲,x1\n乙,x2\n丙,5\n丁,6\n戊,7\n") });
  assert.equal(app.evaluate('getFieldProfile("数量").typeKey'), "category");
  app.evaluate('applyTableStep({ kind: "deleteRows", rows: [0, 1] })');
  assert.equal(app.evaluate('getFieldProfile("数量").typeKey'), "numeric");
  assert.equal(app.elements.get("dataEditNotice").innerHTML, "<span>删掉 2 行以后，「数量」按数字读了。</span>");
});

test("v4.1.0 ②a (spec 6.7, U5): en-subtotal with its 5 totals left out, row 6 deleted and undone: nothing says 又被认作; rows 6 and 10 are left out as before", async () => {
  const scope = await importRepoFile("tests/fixtures/stage3/en-subtotal.csv", { language: "zh" });
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotals.map((t) => t.line))")), [6, 10, 16, 20, 21]);
  scope.evaluate('setRowExclusion("suspectedTotal", true)');
  const left = () => JSON.parse(scope.evaluate("JSON.stringify(state.excludedRows.suspectedTotal.map((index) => getSourceRowNumber(state.rows[index])))"));
  assert.deepEqual(left(), [6, 10, 16, 20, 21]);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [4] })');
  assert.deepEqual(left(), [16, 20, 21], "row 6 deleted; row 10's details had row 6");
  scope.evaluate("undoTableStep()");
  assert.deepEqual(left(), [6, 10, 16, 20, 21]);
  assert.equal(scope.evaluate("state.excludedAgain"), null);
  assert.doesNotMatch(scope.elements.get("dataEditNotice").innerHTML, /又被认作|又和别的行重复|仍要计入/);
  assert.equal(scope.evaluate('getExclusionMessageElement("suspectedTotal").textContent').includes("又被认作"), false);
  // The 数据 table still marks them 不计入.
  scope.evaluate('showModule("dataSection"); state.dataPage = 1; renderDataArea()');
  const html = scope.elements.get("dataTable").innerHTML;
  [6, 10].forEach((line) => assert.match(html, new RegExp(`<tr class="is-excluded"><td class="data-line">${line}<span class="data-excluded-tag">不计入</span>`)));
  scope.evaluate("redoTableStep()");
  assert.equal(scope.evaluate("state.excludedAgain"), null);
  scope.evaluate("undoTableStep()");
  assert.equal(scope.evaluate("state.excludedAgain"), null);
});

test("v4.1.0 ②a (spec 6.7): left out, deleted, then 恢复这一行 (a step forward) still says 又被认作 as v4.0.0 did", async () => {
  const scope = await importRepoFile("tests/fixtures/stage3/en-subtotal.csv", { language: "zh" });
  scope.evaluate('setRowExclusion("suspectedTotal", true)');
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [4] })');
  scope.evaluate('applyTableStep({ kind: "restoreRows", rows: [4] })');
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.excludedAgain)")), { suspectedTotal: [4, 8] });
  assert.match(scope.elements.get("dataEditNotice").innerHTML, /^<span>第 6、10 行又被认作疑似合计行，你之前选了不计入，所以没有计入分析。<\/span> <button [^>]*data-exclusion-again="true"[^>]*>仍要计入<\/button>$/);
});

test("v4.1.0 ②a (spec 6.8): a total whose details have a deleted row between them says 中的明细之和 (by file rows); （含已删除的第 N 行） never appears", async () => {
  const scope = await importRepoFile("t.csv", { bytes: Buffer.from("项目,金额\na,10\nb,20\nc,30\n合计,40\n") });
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotals)")), []);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotals[0].matches[0])")), { scope: "segment", fields: ["金额"], firstLine: 2, lastLine: 4, rowCount: 2, contiguous: false });
  assert.equal(scope.evaluate("formatSuspectedTotal(state.suspectedTotals[0])"), "第 5 行「合计」：金额等于第 2–4 行中的明细之和（2 行）。");
  // Without a gap: 之和.
  const plain = await importRepoFile("t.csv", { bytes: Buffer.from("项目,金额\na,10\nb,20\nc,30\n合计,50\n") });
  plain.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  assert.equal(plain.evaluate("formatSuspectedTotal(state.suspectedTotals[0])"), "第 5 行「合计」：金额等于第 3–4 行之和（2 行）。");
});

test("v4.1.0 ①: printing leaves out the buttons of the data area, the cards and the quality page, but not the row numbers", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const print = css.slice(css.indexOf("@media print {"), css.indexOf("@media (prefers-reduced-motion"));
  const hidden = print.match(/\n  (\.data-go-to,\n[^{]*)\{\n    display: none !important;/);
  assert.ok(hidden, "one rule for the buttons of v4.1.0 ①");
  const selectors = hidden[1].split(",").map((part) => part.trim()).filter(Boolean);
  assert.deepEqual(selectors, [".data-go-to", ".data-recheck", ".data-jump", ".data-batch", ".data-row-menu", ".row-pager-buttons", ".checkup-card-foot", ".checkup-action", ".checkup-finding-go", ".problem-view-button", ".row-exclusion-button"]);
  // ⑪c: but as the buttons the rule for every button leaves out.
  const named = print.replace(/:not\(\.[\w-]+\)/g, "");
  ["td.data-line", ".checkup-sample-line", ".problem-line-button", ".data-row-button"].forEach((selector) => assert.ok(!named.includes(selector), selector));
});

test("v4.1.0 ①: CI sets up Node 22 with actions/setup-node@v7", () => {
  const ci = repoFile(".github/workflows/ci.yml").replace(/\r\n/g, "\n");
  assert.match(ci, /\n        uses: actions\/setup-node@v7\n        with:\n          node-version: "22"\n/);
});

// ---- v4.1.0 ⑨: the words of the changes: the list, the change list's 怎么改的, 已处理, the report ----
const v41jList = (page) => { page.evaluate("toggleDataChangeList(true)"); const lines = v404Lines(page); page.evaluate("toggleDataChangeList(false)"); return lines.map(([, text]) => text); };
const v41jHow = (page) => v403(page, "listEditChanges()").map(([line, field, , , how]) => [line, field, how]);
const V41J_TABLE = "单号,金额,门店,备注\nA1,10,东城店 ,甲\nA2,N/A,东城店,\nA3,30,西城店,NULL\nA4,N/A,东城店 ,乙\nA5,50,西城店,\nA6,60,南城店,丙\nA7,70,南城店,丁\nA8,80,北城店,戊\nA9,90,北城店,己\nA10,100,北城店,庚\nA11,110,东城店,辛\nA12,120,东城店,壬\n";

test("v4.1.0 ⑨ (spec 5): the list of the changes says each step by its tool: what became what when it is one writing, the columns when several, the cells; undone as before; in both languages", async () => {
  const page = await v410Page({ text: V41J_TABLE, name: "店.csv" });
  // One writing of one column; then two columns.
  page.evaluate('applyTableStep(buildRuleStepInput("batch", { v: 1, kind: "placeholder", field: "金额", keys: [{ key: "N/A", to: "" }] }))');
  page.evaluate("undoTableStep()");
  page.evaluate('applyTableStep(buildRuleStepInput("batch", { v: 1, kind: "list", rules: [{ v: 1, kind: "placeholder", field: "金额", keys: [{ key: "N/A", to: "" }] }, { v: 1, kind: "placeholder", field: "备注", keys: [{ key: "NULL", to: "" }] }] }))');
  page.evaluate("undoTableStep()");
  assert.deepEqual(v41jList(page), ["一起改：像是空值的写法，2 列 3 格（已撤销）"]);
  page.evaluate("redoTableStep()");
  const tool = (rule, source) => page.evaluate(`applyTableStep(buildRuleStepInput(${JSON.stringify(source)}, ${JSON.stringify(rule)}))`);
  tool({ v: 1, kind: "replace", fields: ["门店"], find: "东城店 ", with: "东城店", whole: true, matchCase: true }, "replace");
  tool({ v: 1, kind: "replace", fields: null, find: "城店", with: "", whole: false, matchCase: true }, "replace");
  tool({ v: 1, kind: "fillDown", field: "备注" }, "fill");
  page.evaluate(v404Change([{ index: 0, field: "金额", value: "11" }]));
  const zh = [
    "第 2 行「金额」10 → 11", "空格用上面一格填上：「备注」，3 格", "查找替换：「门店」城店 → （删掉），12 格",
    "查找替换：「门店」东城店␣ → 东城店，2 格", "一起改：像是空值的写法，2 列 3 格"
  ];
  assert.deepEqual(v41jList(page), zh);
  switchLanguage(page, "en");
  assert.deepEqual(v41jList(page), [
    "Row 2, “金额”: 10 → 11", "Fill blanks from the cell above: “备注”, 3 cells", "Find and replace: “门店” 城店 → (removed), 12 cells",
    "Find and replace: “门店” 东城店␣ → 东城店, 2 cells", "Fix all: Values that may mean blank, 2 columns, 3 cells"
  ]);
});

test("v4.1.0 ⑨ (spec 5): one writing in 一起改 is named for every kind of rule that has one; a step of one cell too; several writings name the card; a replace over several columns says how many", async () => {
  const page = await v410Page({ text: "编号,金额,数,日期\n1,N/A,约300,2025-01-02\n2,5,12,2025/01/03\n3,N/A,7,2025-01-04\n4,无,8,2025-01-05\n5,9,9,2025-01-06\n6,10,10,2025-01-07\n" });
  const step = (rule, source = "batch") => { page.evaluate(`applyTableStep(buildRuleStepInput(${JSON.stringify(source)}, ${JSON.stringify(rule)}))`); const text = v41jList(page)[0]; page.evaluate("undoTableStep()"); return text; };
  assert.equal(step({ v: 1, kind: "placeholder", field: "金额", keys: [{ key: "N/A", to: "" }] }), "一起改：「金额」N/A → 空值，2 格");
  assert.equal(step({ v: 1, kind: "list", rules: [{ v: 1, kind: "placeholder", field: "金额", keys: [{ key: "N/A", to: "0" }] }] }), "一起改：「金额」N/A → 0，2 格");
  assert.equal(step({ v: 1, kind: "placeholder", field: "金额", keys: [{ key: "N/A", to: "" }, { key: "无", to: "" }] }), "一起改：像是空值的写法，「金额」3 格");
  assert.equal(step({ v: 1, kind: "mapValues", field: "数", pairs: [["约300", "300"]] }), "一起改：「数」约300 → 300，1 格");
  assert.equal(step({ v: 1, kind: "writings", field: "金额", trim: false, invisible: false, pairs: [["5", "五"]] }), "一起改：「金额」5 → 五，1 格");
  assert.equal(step({ v: 1, kind: "dates", field: "日期", from: ["ymdSlash"], to: "ymdDash", pad: true, dropTime: false }), "一起改：日期写法混用，「日期」1 格");
  assert.equal(step({ v: 1, kind: "replace", fields: null, find: "9", with: "9.0", whole: true, matchCase: true }, "replace"), "查找替换：9 → 9.0，2 列 2 格");
  assert.equal(step({ v: 1, kind: "replace", fields: ["数"], find: "9", with: "", whole: true, matchCase: true }, "replace"), "查找替换：「数」9 → 空值，1 格");
  assert.equal(step({ v: 1, kind: "standardize", fields: ["日期"], cleared: [] }, "standardize"), "统一写法：「日期」，1 格");
  switchLanguage(page, "en");
  assert.equal(step({ v: 1, kind: "placeholder", field: "金额", keys: [{ key: "N/A", to: "" }] }), "Fix all: “金额” N/A → blank, 2 cells");
  assert.equal(step({ v: 1, kind: "dates", field: "日期", from: ["ymdSlash"], to: "ymdDash", pad: true, dropTime: false }), "Fix all: Mixed date formats, “日期”, 1 cell");
  assert.equal(step({ v: 1, kind: "standardize", fields: ["日期"], cleared: [] }, "standardize"), "Standardize: “日期”, 1 cell");
  // A long text is cut in the line, whole in its title.
  const long = "长".repeat(61);
  page.evaluate(`applyTableStep(buildRuleStepInput("batch", { v: 1, kind: "mapValues", field: "数", pairs: [["约300", ${JSON.stringify(long)}]] }))`);
  page.evaluate("toggleDataChangeList(true)");
  assert.deepEqual(v406Named(page).slice(0, 1).map(([, named, text]) => [...named, text]), [[`Fix all: “数” 约300 → ${long}, 1 cell`, `Fix all: “数” 约300 → ${long}, 1 cell`, `Fix all: “数” 约300 → ${"长".repeat(60)}…, 1 cell`]]);
});

test("v4.1.0 ⑨ (spec 5): a paste says the file rows it filled, one cell what it became; rows deleted say which (by their numbers, or which card's); without file rows the numbers alone", async () => {
  const page = await v41hPage({ text: "编号,值,类\n1,a,x\n2,b,y\n2,b,y\n2,b,y\n5,e,z\n6,f,z\n7,g,w\n8,h,w\n9,i,v\n" });
  v41hPaste(page, "X1\tY1\r\nX2\tY2\r\n");
  const at = v403(page, "state.editSteps[0].cells.map((cell) => cell.index)");
  assert.deepEqual([at[0], at.at(-1) - at[0]], [at[0], 1]);
  assert.equal(v41jList(page)[0], `粘贴：第 ${at[0] + 2}–${at[0] + 3} 行，4 格`);
  page.evaluate("undoTableStep()");
  page.evaluate('applyTableStep({ kind: "cells", source: "paste", cells: [{ index: 4, field: "值", value: "新" }, { index: 4, field: "类", value: "新" }] })');
  page.evaluate('applyTableStep({ kind: "cells", source: "paste", cells: [{ index: 5, field: "值", value: "单" }] })');
  page.evaluate('applyTableStep(buildRuleStepInput("batch", { v: 1, kind: "deleteRepeated" }))');
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [4, 5, 7] })');
  page.evaluate('applyTableStep({ kind: "restoreRows", rows: [4, 5] })');
  assert.deepEqual(v41jList(page), ["恢复 2 行（第 6–7 行）", "删除 3 行（第 6–7、9 行）", "删除多出来的 2 行（整行重复）", "粘贴：第 7 行「值」f → 单", "粘贴：第 6 行，2 格"]);
  switchLanguage(page, "en");
  assert.deepEqual(v41jList(page), ["Restored 2 rows (rows 6–7)", "Deleted 3 rows (rows 6–7, 9)", "Deleted 2 extra rows (duplicate rows)", "Paste: Row 7, “值”: f → 单", "Paste: row 6, 2 cells"]);
  switchLanguage(page, "zh");
  assert.deepEqual(v403(page, `[formatDataCardRowsDeleted("suspectedTotal", 5), formatDataPasteChange([null, 4], 6), formatDataPasteChange([1999, 2005], 1200), formatDataChange({ kind: "deleteRows", card: null, lines: [3, null] }, false)]`),
    ["删除 5 行疑似合计", "粘贴：6 格", "粘贴：第 1,999–2,005 行，1,200 格", "删除 2 行"]);
});

test("v4.1.0 ⑨ (spec 5): the change list says where the last change of each cell and deleted row comes from; undone steps aside; a cell changed by hand after a tool is by hand; in both languages", async () => {
  const page = await v410Page({ text: V41J_TABLE, name: "店.csv" });
  const tool = (rule, source) => page.evaluate(`applyTableStep(buildRuleStepInput(${JSON.stringify(source)}, ${JSON.stringify(rule)}))`);
  tool({ v: 1, kind: "placeholder", field: "金额", keys: [{ key: "N/A", to: "" }] }, "batch");
  tool({ v: 1, kind: "replace", fields: ["门店"], find: "南城店", with: "南店", whole: true, matchCase: true }, "replace");
  tool({ v: 1, kind: "standardize", fields: ["门店"], cleared: [] }, "standardize");
  tool({ v: 1, kind: "fillDown", field: "备注" }, "fill");
  page.evaluate('applyTableStep({ kind: "cells", source: "paste", cells: [{ index: 6, field: "门店", value: "贴" }, { index: 7, field: "门店", value: "贴" }] })');
  page.evaluate(v404Change([{ index: 7, field: "门店", value: "手" }, { index: 1, field: "金额", value: "20" }]));
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [9] }); applyTableStep({ kind: "dropField", field: "单号" })');
  const want = [
    [2, "门店", "统一写法"], [3, "金额", "手动"], [3, "备注", "填充"], [5, "金额", "一起改"], [5, "门店", "统一写法"], [6, "备注", "填充"],
    [7, "门店", "查找替换"], [8, "门店", "粘贴"], [9, "门店", "手动"]
  ].map(([line, field, source]) => [line, field, `改了这一格（${source}）`]);
  assert.deepEqual(v41jHow(page), [...want, [11, "", "删除这一行（手动）"], ["—", "单号", "去掉这一列"]]);
  // Back over the hand's and the paste: each cell's source is the step before's.
  page.evaluate("undoTableStep(); undoTableStep(); undoTableStep()");
  assert.deepEqual(v41jHow(page).filter(([line, field]) => [8, 9].includes(line) || (line === 3 && field === "金额")), [[3, "金额", "改了这一格（一起改）"], [8, "门店", "改了这一格（粘贴）"], [9, "门店", "改了这一格（粘贴）"]]);
  page.evaluate("undoTableStep()");
  assert.deepEqual(v41jHow(page).filter(([line]) => [8, 9].includes(line)), [[8, "门店", "改了这一格（查找替换）"]]);
  switchLanguage(page, "en");
  assert.deepEqual([...new Set(v41jHow(page).map(([, , how]) => how))].sort(), ["Cell changed (fill blanks)", "Cell changed (find and replace)", "Cell changed (fix all)", "Cell changed (standardize)"]);
  assert.deepEqual(v403(page, "Object.values(EDIT_SOURCE_NAMES).map((item) => item[1])"), ["by hand", "paste", "fix all", "find and replace", "standardize", "fill blanks"]);
});

test("v4.1.0 ⑨ (spec 5): a row deleted from its card is said so in the change list, one deleted by hand after it was restored is by hand", async () => {
  const page = await v410Page({ text: "编号,值\n1,a\n2,b\n2,b\n2,b\n5,e\n6,f\n" });
  page.evaluate('applyTableStep(buildRuleStepInput("batch", { v: 1, kind: "deleteRepeated" }))');
  assert.deepEqual(v41jHow(page), [[4, "", "删除这一行（一起改）"], [5, "", "删除这一行（一起改）"]]);
  page.evaluate('applyTableStep({ kind: "restoreRows", rows: [2] }); applyTableStep({ kind: "deleteRows", rows: [2] })');
  assert.deepEqual(v41jHow(page), [[4, "", "删除这一行（手动）"], [5, "", "删除这一行（一起改）"]]);
  // A row left out is no change of a tool: its words stay as they were.
  page.evaluate('applyTableStep({ kind: "restoreRows", rows: [2, 3] }); setRowExclusion("duplicateRows", true)');
  assert.deepEqual(v41jHow(page), [[4, "", "不计入分析（整行重复）"], [5, "", "不计入分析（整行重复）"]]);
});

test("v4.1.0 ⑨: 已处理 and the report say the steps and the cells when a step changed several places, not each cell; without one the words are as before; while changes wait, those of the last check", async () => {
  const page = await v410Page({ text: V41J_TABLE, name: "店.csv" });
  const handled = () => htmlText(page, "checkupHandled").split(" 查看改动")[0].split(" See the changes")[0];
  const report = () => /<h2>(?:数据规模|Data size)<\/h2>\s*<p>([^<]*)<\/p>/.exec(page.evaluate("buildHtmlReport(buildReportData())"))[1];
  page.evaluate(v404Change([{ index: 0, field: "金额", value: "11" }]));
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [9] })');
  assert.deepEqual([handled(), report()], ["在“数据表”里改了 2 处 · 改了 1 格，删了 1 行", "在页面里改了 2 处（改了 1 格、删了 1 行），这份报告按改过的表写。"]);
  assert.deepEqual(v403(page, "describeTableChanges()"), { count: 2, cells: 1, rows: 1, columns: 0 });
  page.evaluate('applyTableStep(buildRuleStepInput("fill", { v: 1, kind: "fillDown", field: "备注" }))');
  assert.deepEqual([handled(), report()], ["在“数据表”里用 3 步改了 4 处 · 改了 3 格，删了 1 行", "在页面里用 3 步改了 4 处（改了 3 格、删了 1 行），这份报告按改过的表写。"]);
  switchLanguage(page, "en");
  assert.deepEqual([handled(), report()], ["4 changes in Table, in 3 steps · 3 cells changed, 1 row deleted", "4 changes were made in the page in 3 steps (3 cells changed, 1 row deleted); this report uses the changed table."]);
  switchLanguage(page, "zh");
  // The step undone is not counted; the words are those of before again.
  page.evaluate("undoTableStep()");
  assert.equal(handled(), "在“数据表”里改了 2 处 · 改了 1 格，删了 1 行");
  // Changes waiting: 已处理 is of the last check.
  page.evaluate("shouldBatchEdits = () => true; redoTableStep()");
  assert.deepEqual([page.evaluate("Boolean(state.recheckPending)"), v403(page, "describeCheckedTableChanges()"), v403(page, "describeTableChanges()")], [true, { count: 2, cells: 1, rows: 1, columns: 0 }, { count: 4, cells: 3, rows: 1, columns: 0, steps: 3 }]);
  page.evaluate("recheckPendingChanges()");
  assert.equal(handled(), "在“数据表”里用 3 步改了 4 处 · 改了 3 格，删了 1 行");
  // A fourth step undone: three steps in effect, four in the list.
  page.evaluate("shouldBatchEdits = () => false");
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [8] }); undoTableStep()');
  assert.deepEqual([page.evaluate("state.editSteps.length"), handled()], [4, "在“数据表”里用 3 步改了 4 处 · 改了 3 格，删了 1 行"]);
});

// v4.1.0 ⑨ with v4.0.0 ⑦: a change that takes back the waiting ones ends the wait without a check. What the
// page says of the steps and the changes is of now then, as after a check (which would change nothing).
test("v4.1.0 ⑨ with v4.0.0 ⑦: waiting changes taken back end the wait; 已处理 says the steps of now, as the report", async () => {
  const page = await v410Page({ text: V41J_TABLE, name: "店.csv" });
  const { evaluate } = page;
  const handled = () => (evaluate("dom.checkupHandled.innerHTML").match(/<b>(在“数据表”里[^<]*)<\/b>/) || ["", ""])[1];
  evaluate('applyTableStep({ kind: "deleteRows", rows: [2, 4] })');
  assert.equal(handled(), "在“数据表”里用 1 步改了 2 处 · 删了 2 行");
  evaluate("shouldBatchEdits = () => true");
  evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  assert.equal(evaluate("countWaitingChanges()"), 1);
  assert.equal(handled(), "在“数据表”里用 1 步改了 2 处 · 删了 2 行", "while it waits: the last check's");
  evaluate('applyTableStep({ kind: "restoreRows", rows: [0] })');
  assert.equal(evaluate("state.recheckPending"), null);
  assert.equal(handled(), "在“数据表”里用 3 步改了 2 处 · 删了 2 行");
  assert.ok(evaluate("buildHtmlReport(buildReportData())").includes("在页面里用 3 步改了 2 处"));
});

test("v4.1.0 ⑨ with v4.0.0 ⑦: the wait ends by itself after a language switch: the sidebar, the export panel and 已处理 are of now", async () => {
  const shown = "JSON.stringify(Object.entries(dom).filter(([, e]) => e && typeof e === 'object' && e.classList && 'innerHTML' in e).map(([k, e]) => [k, e.innerHTML, e.textContent, e.disabled, e.classList.contains('hidden')]))";
  const endings = {
    undo: "undoTableStep()",
    "taken back by a step": 'applyTableStep({ kind: "restoreRows", rows: [0] }); applyTableStep({ kind: "cells", cells: [{ index: 1, field: state.fields[0], value: state.baseRows[1][state.fields[0]] }] })'
  };
  for (const [how, code] of Object.entries(endings)) {
    const page = await v410Page({ text: V41J_TABLE, name: "店.csv" });
    const { evaluate } = page;
    evaluate('applyTableStep({ kind: "deleteRows", rows: [2, 4] })');
    evaluate("shouldBatchEdits = () => true");
    evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
    if (how !== "undo") evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: state.fields[0], value: "改了" }] })');
    evaluate('setInterfaceLanguage("en"); setInterfaceLanguage("zh")');
    const live = how === "undo" ? "3" : "4";
    assert.deepEqual([evaluate("dom.sidebarChangesValue.textContent"), evaluate("dom.changesExportCount.textContent")], [`${live} 处`, `${live} 处改动，每处一行`], "the switch draws the changes of now");
    evaluate(code);
    assert.equal(evaluate("state.recheckPending"), null, how);
    assert.equal(evaluate("dom.sidebarChangesValue.textContent"), "2 处", how);
    assert.equal(evaluate("dom.changesExportCount.textContent"), "2 处改动，每处一行", how);
    assert.equal(evaluate("dom.dataChanges.textContent"), "改动 2 处 ›", how);
    assert.match(evaluate("dom.cleanedExportCount.textContent"), /列，删掉了 2 行$/, how);
    const before = evaluate(shown);
    evaluate("recheckEditedTable(new Set(), new Set())");
    assert.equal(before, evaluate(shown), `${how}: a check changes nothing on the page`);
  }
});

test("v4.1.0 ⑨ with v4.0.0 ⑦: the sidebar's 改动 says the count of the 数据 bar while changes wait too; the rest of the sidebar waits for the check", async () => {
  const page = await v410Page({ text: V41J_TABLE, name: "店.csv" });
  const { evaluate } = page;
  const line = () => [isHidden(page, "sidebarChangesRow"), evaluate("dom.sidebarChangesValue.textContent"), evaluate("dom.dataChanges.textContent")];
  const fieldList = () => evaluate("dom.sidebarFieldList.innerHTML");
  const before = fieldList();
  evaluate("shouldBatchEdits = () => true");
  assert.deepEqual(line(), [true, "", ""]);
  // Every 金额 made words: waiting, the column is still read as it was.
  evaluate('applyTableStep({ kind: "cells", cells: state.baseRows.map((row, index) => ({ index, field: "金额", value: "字" + index })) })');
  const n = evaluate("state.baseRows.length");
  assert.deepEqual([evaluate("Boolean(state.recheckPending)"), ...line()], [true, false, `${n} 处`, `改动 ${n} 处 ›`]);
  assert.equal(fieldList(), before, "the columns in the sidebar stay as at the last check");
  evaluate('applyTableStep({ kind: "deleteRows", rows: [0, 1] })');
  assert.deepEqual(line(), [false, `${n + 2} 处`, `改动 ${n + 2} 处 ›`]);
  evaluate("undoTableStep()");
  assert.deepEqual(line(), [false, `${n} 处`, `改动 ${n} 处 ›`]);
  evaluate("redoTableStep()");
  assert.deepEqual(line(), [false, `${n + 2} 处`, `改动 ${n + 2} 处 ›`]);
  evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(line(), [false, String(n + 2), evaluate(`formatDataChangeCount(${n + 2})`)]);
  evaluate('setInterfaceLanguage("zh")');
  assert.equal(fieldList(), before);
  evaluate("undoTableStep(); undoTableStep()");
  assert.deepEqual([evaluate("state.recheckPending"), ...line()], [null, true, "", ""]);
  evaluate("redoTableStep(); redoTableStep(); recheckPendingChanges()");
  assert.deepEqual(line(), [false, `${n + 2} 处`, `改动 ${n + 2} 处 ›`]);
  assert.notEqual(fieldList(), before, "the check draws the columns again");
});
const V42R_AGAIN = "第 44 行的数字和上面的行对不上了，原来设的不计入分析不再起作用，这一行又算进来了。不想算它，可以删掉这一行。";

test("v4.2.0 review R1: a total left out and counted again by a change of the data is said over the table: after the change, a redo and the check of waiting changes; not after an undo that leaves it out again", async () => {
  const scope = await v42rSample();
  const said = () => htmlText(scope, "dataEditNotice");
  const counted = () => scope.evaluate("getIncludedRows().includes(state.rows[41])");
  // Never left out: nothing is said.
  scope.evaluate(`${V42R_DELETE_6}`);
  assert.equal(said(), "");
  scope.evaluate('undoTableStep(); setRowExclusion("suspectedTotal", true)');
  assert.equal(counted(), false);
  scope.evaluate(V42R_DELETE_6);
  assert.deepEqual([counted(), said()], [true, V42R_AGAIN]);
  switchLanguage(scope, "en");
  assert.equal(said(), "The numbers of row 44 no longer add up to the rows above, so it is counted again although you excluded it. To leave it out, delete the row.");
  switchLanguage(scope, "zh");
  scope.evaluate("undoTableStep()");
  assert.deepEqual([counted(), said()], [false, ""]);
  scope.evaluate("redoTableStep()");
  assert.deepEqual([counted(), said()], [true, V42R_AGAIN]);
  // Only the change that did it says so.
  scope.evaluate(v404Change([{ index: 0, field: "产品", value: "x" }]));
  assert.deepEqual([counted(), said()], [true, ""]);
  // While changes wait: after the check.
  scope.evaluate("undoTableStep(); undoTableStep(); shouldBatchEdits = () => true");
  scope.evaluate(V42R_DELETE_6);
  assert.deepEqual([counted(), said()], [false, ""]);
  scope.evaluate("recheckPendingChanges()");
  assert.deepEqual([counted(), said()], [true, V42R_AGAIN]);
  // A row repeated no more is rightly counted again: not said. 撤销 of 不计入分析 is the user's own.
  const twin = await v42rSample();
  twin.evaluate('setRowExclusion("duplicateRows", true)');
  const [kept] = v403(twin, "state.duplicateRowGroups")[0];
  twin.evaluate(`applyTableStep({ kind: "deleteRows", rows: [${kept}] })`);
  assert.deepEqual([twin.evaluate("countExcludedRows()"), htmlText(twin, "dataEditNotice")], [0, ""]);
  // Several rows; more than five; without file rows.
  assert.equal(scope.evaluate("formatTotalsCountedAgain([5, 8])"), "第 5、8 行的数字和上面的行对不上了，原来设的不计入分析不再起作用，这几行又算进来了。不想算它们，可以删掉这几行。");
  assert.match(scope.evaluate("formatTotalsCountedAgain([1, 2, 3, 4, 5, 6])"), /^第 1、2、3、4、5 行等的数字/);
  assert.match(scope.evaluate("formatTotalsCountedAgain([null, 8])"), /^有 2 行的数字/);
  switchLanguage(scope, "en");
  assert.equal(scope.evaluate("formatTotalsCountedAgain([5, 8])"), "The numbers of rows 5, 8 no longer add up to the rows above, so they are counted again although you excluded them. To leave them out, delete the rows.");
});

test("v4.2.0 review R2: an undo or a redo that also changes rows not listed says how many, and 只看有问题的行 stays on", async () => {
  const scope = await v426Open(V426_TEXT);
  const now = () => [v426On(scope), textOf(scope, "dataViewMessage")];
  const unseen = "这一步还改到了 2 行没显示的。";
  scope.evaluate("toggleDataView()");
  scope.evaluate(v404Change([5, 6, 7].map((index) => ({ index, field: "b", value: "n" }))));
  scope.evaluate("toggleDataView()");
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual(now(), [true, unseen]);
  scope.evaluate("moveDataStep(1)");
  assert.deepEqual(now(), [true, unseen]);
  switchLanguage(scope, "en");
  assert.equal(now()[1], "This step also changed 2 rows that are not shown.");
  assert.equal(scope.evaluate("formatDataViewUnseen(1)"), "This step also changed 1 row that is not shown.");
  switchLanguage(scope, "zh");
  // A line of the changes only shows its cell.
  scope.evaluate("setDataViewMessage(''); showTableStep(state.editSteps[0])");
  assert.deepEqual(now(), [true, ""]);
  // Deleted rows too; the next change takes the sentence away.
  scope.evaluate('toggleDataView(); applyTableStep({ kind: "deleteRows", rows: [5, 6] }); toggleDataView()');
  scope.evaluate("if (!state.dataView.positions.has(5)) setDataView([...state.dataView.rows, 5].sort((a, b) => a - b)); moveDataStep(-1)");
  assert.deepEqual(now(), [true, "这一步还改到了 1 行没显示的。"]);
  scope.evaluate(v404Change([{ index: 8, field: "b", value: "y" }]));
  assert.deepEqual(now(), [true, ""]);
  // The rows are counted after the check: one with a problem again is listed by then.
  const back = await v426Open(V426_TEXT);
  back.evaluate("toggleDataView()");
  back.evaluate(v404Change([{ index: 6, field: "a", value: "约6" }]));
  back.evaluate(v404Change([{ index: 5, field: "b", value: "n" }, { index: 6, field: "a", value: "6" }]));
  back.evaluate("toggleDataView(); moveDataStep(-1)");
  assert.deepEqual([v426Rows(back).includes(6), v426On(back), textOf(back, "dataViewMessage")], [true, true, ""]);
});
