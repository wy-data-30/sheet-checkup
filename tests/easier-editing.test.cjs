// 编辑更顺手（v4.8.0）：选一片格、改列名、表尾加行。
const {
  test, assert, XLSX, textOf, isHidden, v400Json, v41hPage, v41hPaste, v406Heads, v407Open, v407Frame, importCsvFile, switchLanguage, repoFile, indexHtmlSource, buildXlsxBuffer, importXlsxSheet, createExcelContext
} = require("./helpers.cjs");
const { compareWalks, withHeads, openNamesPage, renameAll, walkFieldNames, withAttributes, withoutOldNames, compareRowNumbers } = require("./field-names.cjs");

// ---- A block of cells ----
const RANGE_TABLE = "a,b,c,d\n1,x,10,p\n2,y,20,q\n3,z,30,r\n4,w,40,s\n5,v,50,t\n";
const rangeKey = (page, key, more = {}) => page.fire("dataCellInput", "keydown", { key, preventDefault() {}, ...more });
const rangeTable = (page, fields = "state.fields") => v400Json(page, `getDataAreaRows().map((row) => ${fields}.map((field) => row[field] ?? ""))`);
const rangeText = (page) => (isHidden(page, "dataRangeBar") ? null : textOf(page, "dataRangeText"));
const rangeButtons = (page) => ["dataRangeUndo", "dataRangeFill", "dataRangeCopy", "dataRangeClear", "dataRangeValue", "dataRangeApply", "dataRangeCancel", "dataRangeYes", "dataRangeNo"].filter((id) => !isHidden(page, id)).map((id) => id.slice(9));
const sameRows = (page) => page.evaluate("state.rows.length === state.baseRows.length && state.rows.every((row, index) => row === state.baseRows[index])");
// A press on a cell, as the page gets it.
const pressCell = (page, row, col, more = {}) => {
  page.context.__pressed = { closest: (selector) => (selector === "td[data-row]" ? { dataset: { row: String(row), col: String(col) } } : null) };
  page.fire("dataTable", "mousedown", { button: 0, target: page.context.__pressed, preventDefault() {}, ...more });
  page.fire("dataTable", "pointerdown", { button: 0, target: page.context.__pressed, preventDefault() {}, ...more });
};
const rangePage = (rows = [1, 1], to = [3, 1], options = {}) => v41hPage({ text: RANGE_TABLE, cell: rows, ...options }).then((page) => { page.evaluate(`extendDataRange(${to[0]}, ${to[1]})`); return page; });
const rangeCopy = (page) => {
  let text = null;
  page.fire("dataCellInput", "copy", { clipboardData: { setData: (type, value) => { text = value; } }, preventDefault() {} });
  return text;
};

test("v4.8.0 ①: Shift and the arrows choose a block from the selected cell; its size and three buttons take the place of the page's line; an arrow alone, another cell and Esc end it, the first Esc only that", async () => {
  const page = await v41hPage({ text: RANGE_TABLE, cell: [1, 1] });
  assert.equal(rangeText(page), null);
  rangeKey(page, "ArrowDown", { shiftKey: true });
  rangeKey(page, "ArrowDown", { shiftKey: true });
  rangeKey(page, "ArrowRight", { shiftKey: true });
  assert.deepEqual([rangeText(page), rangeButtons(page), v400Json(page, "[state.dataCell, state.dataRange]")], ["选了 3 行 × 2 列", ["Fill", "Copy", "Clear"], [{ row: 1, col: 1 }, { row: 3, col: 2 }]]);
  switchLanguage(page, "en");
  assert.equal(rangeText(page), "3 rows × 2 columns selected");
  rangeKey(page, "ArrowLeft", { shiftKey: true });
  assert.equal(rangeText(page), "3 rows × 1 column selected");
  switchLanguage(page, "zh");
  // Back on its own cell it is no block.
  rangeKey(page, "ArrowUp", { shiftKey: true });
  rangeKey(page, "ArrowUp", { shiftKey: true });
  assert.deepEqual([rangeText(page), page.evaluate("state.dataRange")], [null, null]);
  // Past the edges it stays at them.
  for (let count = 0; count < 9; count += 1) rangeKey(page, "ArrowUp", { shiftKey: true });
  assert.deepEqual(v400Json(page, "state.dataRange"), { row: 0, col: 1 });
  rangeKey(page, "ArrowDown");
  assert.deepEqual([rangeText(page), v400Json(page, "[state.dataCell, state.dataRange]")], [null, [{ row: 2, col: 1 }, null]]);
  page.evaluate("extendDataRange(4, 3)");
  rangeKey(page, "Escape");
  assert.deepEqual([rangeText(page), v400Json(page, "[state.dataCell, state.dataRange]")], [null, [{ row: 2, col: 1 }, null]]);
  rangeKey(page, "Escape");
  assert.equal(page.evaluate("state.dataCell"), null);
});

test("v4.8.0 ①: 清空 and 填同一个值… are one step each, said in the row with 撤销; undone every row is the imported object again; the change list says what it was", async () => {
  const page = await rangePage();
  rangeKey(page, "Delete");
  assert.deepEqual([rangeTable(page).map((row) => row[1]), rangeText(page), rangeButtons(page), page.evaluate("state.editSteps.length")], [["x", "", "", "", "v"], "清空了 3 格", ["Undo"], 1]);
  // Still chosen: filled at once. An empty box fills nothing.
  page.fire("dataRangeFill", "click");
  page.evaluate("extendDataRange(3, 1)");
  assert.deepEqual(rangeButtons(page), ["Fill", "Copy", "Clear"]);
  page.fire("dataRangeFill", "click");
  assert.deepEqual([rangeButtons(page), textOf(page, "dataRangeApply"), page.elements.get("dataRangeApply").disabled], [["Value", "Apply", "Cancel"], "填上 3 格", true]);
  page.fire("dataRangeBar", "keydown", { key: "Enter", target: page.elements.get("dataRangeValue"), preventDefault() {} });
  assert.equal(page.evaluate("state.editSteps.length"), 1);
  page.elements.get("dataRangeValue").value = "8000";
  page.fire("dataRangeValue", "input");
  assert.equal(page.elements.get("dataRangeApply").disabled, false);
  // An input method's Enter only takes the word.
  page.fire("dataRangeBar", "keydown", { key: "Enter", isComposing: true, target: page.elements.get("dataRangeValue"), preventDefault() {} });
  assert.equal(page.evaluate("state.editSteps.length"), 1);
  page.fire("dataRangeBar", "keydown", { key: "Enter", target: page.elements.get("dataRangeValue"), preventDefault() {} });
  assert.deepEqual([rangeTable(page).map((row) => row[1]), rangeText(page), v400Json(page, "[state.editSteps.length, state.editSteps[1].kind, state.editSteps[1].source, state.editSteps[1].rule]")],
    [["x", "8000", "8000", "8000", "v"], "填上了 3 格", [2, "cells", "typed", null]]);
  page.evaluate("extendDataRange(3, 3)");
  page.fire("dataRangeClear", "click");
  const lines = () => { page.evaluate("toggleDataChangeList(true)"); return page.evaluate("dom.dataChangeItems.innerHTML").match(/>[^<]+<\/button>/g).map((text) => text.slice(1, -9)); };
  assert.deepEqual(lines(), ["3 列清空，9 格", "「b」填成 8000，3 格", "「b」清空，3 格"]);
  switchLanguage(page, "en");
  assert.deepEqual(lines(), ["Cleared 3 columns, 9 cells", "Filled “b” with 8000, 3 cells", "Cleared “b”, 3 cells"]);
  switchLanguage(page, "zh");
  // 撤销 in the row takes that step back, and is gone.
  assert.equal(rangeText(page), "清空了 9 格");
  page.fire("dataRangeUndo", "click");
  assert.deepEqual([page.evaluate("state.editPosition"), rangeText(page)], [2, null]);
  page.evaluate("undoTableStep(); undoTableStep()");
  assert.equal(sameRows(page), true);
});

test("v4.8.0 ①: deleted rows and removed columns in the block stay as they are, and the row says how many cells; nothing else in it: the buttons are gray", async () => {
  const page = await v41hPage({ text: RANGE_TABLE, cell: [0, 0] });
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [2] }); applyTableStep({ kind: "dropField", field: "b" }); selectDataCell(0, 0); extendDataRange(4, 2)');
  assert.equal(rangeText(page), "选了 5 行 × 3 列，其中 7 格在删掉的行或去掉的列里，不会改");
  switchLanguage(page, "en");
  assert.equal(rangeText(page), "5 rows × 3 columns selected; 7 cells in deleted rows or removed columns will not change");
  switchLanguage(page, "zh");
  // Copied without them too.
  assert.equal(rangeCopy(page), "1\t10\r\n2\t20\r\n4\t40\r\n5\t50");
  page.evaluate("extendDataRange(4, 2)");
  rangeKey(page, "Delete");
  assert.equal(rangeText(page), "清空了 8 格");
  page.evaluate('applyTableStep({ kind: "restoreRows", rows: [2] })');
  assert.equal(page.evaluate("state.rows[2] === state.baseRows[2]"), true);
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [2] }); selectDataCell(2, 0); extendDataRange(2, 1)');
  assert.deepEqual([rangeText(page), v400Json(page, "[dom.dataRangeFill, dom.dataRangeCopy, dom.dataRangeClear].map((button) => button.disabled)")], ["选中的格都在删掉的行或去掉的列里", [true, true, true]]);
  const steps = page.evaluate("state.editSteps.length");
  rangeKey(page, "Delete");
  assert.equal(page.evaluate("state.editSteps.length"), steps);
});

test("v4.8.0 ①: with 只看有问题的行 the block holds the rows shown; the rows between them, not shown, do not change", async () => {
  const page = await v41hPage({ text: "a,b\n1,N/A\n2,x\n3,N/A\n4,y\n5,z\n6,N/A\n7,w\n", cell: [0, 1] });
  page.fire("dataOnlyProblems", "click");
  assert.deepEqual(v400Json(page, "state.dataView.rows"), [0, 2, 5]);
  page.evaluate("selectDataCell(0, 1)");
  rangeKey(page, "ArrowDown", { shiftKey: true });
  rangeKey(page, "ArrowDown", { shiftKey: true });
  assert.equal(rangeText(page), "选了 3 行 × 1 列");
  assert.equal(rangeCopy(page), "N/A\r\nN/A\r\nN/A");
  page.evaluate("extendDataRange(5, 1)");
  rangeKey(page, "Delete");
  assert.deepEqual([rangeText(page), rangeTable(page, '["b"]').flat()], ["清空了 3 格", ["", "x", "", "y", "z", "", "w"]]);
  // The whole table again: no block.
  page.fire("dataOnlyProblems", "click");
  assert.deepEqual([page.evaluate("state.dataRange"), rangeText(page)], [null, null]);
});

test("v4.8.0 ①: a change that brings new rows into the rows shown ends the block", async () => {
  const page = await v41hPage({ text: "a,b,c\n1,N/A,x\n2,x,y\n3,N/A,z\n4,y,w\n", cell: [0, 1] });
  page.fire("dataOnlyProblems", "click");
  page.evaluate("selectDataCell(0, 1); extendDataRange(2, 1)");
  assert.equal(rangeText(page), "选了 2 行 × 1 列");
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "b", value: "N/A" }] })');
  assert.deepEqual(v400Json(page, "[state.dataView.rows, state.dataRange, state.dataCell]"), [[0, 1, 2], null, { row: 0, col: 1 }]);
});

test("v4.8.0 ①: a block over two pages: the frame is dashed where it goes on, the keys stay in the table, and one step changes it all", async () => {
  const page = await v41hPage({ text: `a,b\n${Array.from({ length: 120 }, (_, index) => `${index},t${index}`).join("\n")}\n`, cell: [48, 1] });
  for (let count = 0; count < 4; count += 1) rangeKey(page, "ArrowDown", { shiftKey: true });
  assert.deepEqual([rangeText(page), page.evaluate("state.dataPage"), page.evaluate("__cells.parent.get(dom.dataCellInput)")], ["选了 5 行 × 1 列", 2, "52:1"]);
  assert.deepEqual(v400Json(page, "(() => { const edge = listDataRangeEdge(readDataRange()); return [edge.first.id, edge.last.id, edge.up, edge.down]; })()"), ["50:1", "52:1", true, false]);
  page.fire("dataPrevPage", "click");
  assert.deepEqual(v400Json(page, "(() => { const edge = listDataRangeEdge(readDataRange()); return [edge.first.id, edge.last.id, edge.up, edge.down]; })()"), ["48:1", "49:1", false, true]);
  // On the last page none of it is seen: the keys wait in the page's first cell.
  page.evaluate('(() => { const find = dom.dataTable.querySelector; dom.dataTable.querySelector = (selector) => find(selector === "td[data-row]" ? \'td[data-row="100"]\' : selector); })()');
  page.fire("dataLastPage", "click");
  assert.equal(page.evaluate("__cells.parent.get(dom.dataCellInput)"), "100:0");
  assert.deepEqual([page.evaluate("listDataRangeEdge(readDataRange())"), isHidden(page, "dataRangeBox"), rangeText(page)], [null, true, "选了 5 行 × 1 列"]);
  rangeKey(page, "Delete");
  assert.deepEqual(rangeTable(page, '["b"]').flat().map((text, index) => (text === "" ? index : null)).filter((index) => index !== null), [48, 49, 50, 51, 52]);
});

test("v4.8.0 ①: a block copied is Excel's text: a line a row, tabs, quotes only where they are needed, a blank cell blank; pasted back every cell is the same", async () => {
  const page = await v41hPage({ text: 'a,b,c,d\n"一\n二","p\tq",1,2\n"说""好""", x ,3,4\n,,5,6\n7,8,9,10\n11,12,13,14\n15,16,17,18\n', cell: [0, 0] });
  page.evaluate("extendDataRange(2, 1)");
  const text = rangeCopy(page);
  assert.equal(text, '"一\n二"\t"p\tq"\r\n"说""好"""\t x \r\n\t');
  assert.equal(rangeText(page), "复制了 3 行 × 2 列");
  const block = rangeTable(page).slice(0, 3).map((row) => row.slice(0, 2));
  for (const own of [true, false]) {
    if (!own) page.evaluate("state.dataRangeCopied = null");
    page.evaluate("selectDataCell(3, 2)");
    v41hPaste(page, own ? text.replace(/\r?\n/g, "\r\n") : text);
    assert.deepEqual(rangeTable(page).slice(3).map((row) => row.slice(2)), block, `own ${own}`);
    page.evaluate("undoTableStep()");
  }
  // One column whose last cell is blank: that cell is not lost.
  page.evaluate("selectDataCell(1, 0); extendDataRange(2, 0)");
  const column = rangeCopy(page);
  page.evaluate("state.dataRangeCopied = null; selectDataCell(3, 3)");
  v41hPaste(page, column);
  assert.deepEqual(rangeTable(page).slice(3).map((row) => row[3]), ['说"好"', "", "18"]);
  // The browser refuses the clipboard to the button.
  page.evaluate("window.navigator = window.navigator || {}; selectDataCell(3, 0); extendDataRange(4, 0); window.navigator.clipboard = { writeText: () => Promise.reject(new Error('no')) }");
  assert.equal(await page.evaluate("copyDataRange()"), false);
  assert.equal(rangeText(page), "没有复制成，请按 Ctrl + C。");
  page.evaluate("extendDataRange(4, 0); window.navigator.clipboard = { writeText: (value) => { window.__written = value; return Promise.resolve(); } }");
  assert.equal(await page.evaluate("copyDataRange()"), true);
  assert.deepEqual([page.evaluate("window.__written"), rangeText(page)], ["7\r\n11", "复制了 2 行 × 1 列"]);
});

test("v4.8.0 ①: one cell pasted on a block goes in every cell, one paste step; several cells go from its top left one, and the change list names only the rows changed", async () => {
  const page = await rangePage([3, 2], [1, 1]);
  v41hPaste(page, "甲");
  assert.deepEqual([rangeTable(page).map((row) => row.slice(1, 3).join()), rangeText(page), v400Json(page, "[state.editSteps.length, state.editSteps[0].source]")], [["x,10", "甲,甲", "甲,甲", "甲,甲", "v,50"], "填上了 6 格", [1, "paste"]]);
  page.evaluate("undoTableStep(); selectDataCell(3, 2); extendDataRange(1, 1)");
  v41hPaste(page, "A\t10\r\nz\t30\r\nB\t40\r\n");
  assert.deepEqual(rangeTable(page).map((row) => row.slice(1, 3).join()), ["x,10", "A,10", "z,30", "B,40", "v,50"]);
  page.evaluate("toggleDataChangeList(true)");
  assert.match(page.evaluate("dom.dataChangeItems.innerHTML"), />粘贴：第 3、5 行，3 格</);
});

test("v4.8.0 ①: a text typed on a block changes its first cell; Ctrl or ⌘ + Enter gives it to every cell, not while an input method is at work", async () => {
  const page = await rangePage();
  rangeKey(page, "F2");
  assert.deepEqual([rangeText(page), textOf(page, "dataEditMessage"), rangeButtons(page)], ["Enter 只改这一格，Ctrl + Enter 填上选中的 3 格", "", []]);
  page.elements.get("dataCellEditor").value = "同";
  page.fire("dataCellEditor", "keydown", { key: "Enter", ctrlKey: true, isComposing: true, preventDefault() {} });
  assert.equal(page.evaluate("state.editSteps.length"), 0);
  page.fire("dataCellEditor", "keydown", { key: "Enter", ctrlKey: true, preventDefault() {} });
  assert.deepEqual([rangeTable(page).map((row) => row[1]), rangeText(page), page.evaluate("state.editSteps.length")], [["x", "同", "同", "同", "v"], "填上了 3 格", 1]);
  page.evaluate("extendDataRange(3, 1)");
  rangeKey(page, "F2");
  page.elements.get("dataCellEditor").value = "单";
  page.fire("dataCellEditor", "keydown", { key: "Enter", preventDefault() {} });
  assert.deepEqual([rangeTable(page).map((row) => row[1]), page.evaluate("state.dataRange")], [["x", "单", "同", "同", "v"], null]);
});

test("v4.8.0 ①: undo and redo, a type changed, a panel opened, another file: the block is no longer chosen", async () => {
  const ends = {
    undo: "moveDataStep(-1)",
    redo: "moveDataStep(-1); selectDataCell(1, 1); extendDataRange(3, 1); moveDataStep(1)",
    type: 'changeFieldType("c", "category")',
    panel: 'openDataBatch("replace", { field: null })',
    leave: "dropDataCell()",
    file: "resetAnalysisState()"
  };
  for (const [name, code] of Object.entries(ends)) {
    const page = await v41hPage({ text: RANGE_TABLE, cell: [1, 1] });
    v406Heads(page);
    page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 4, field: "d", value: "u" }] }); selectDataCell(1, 1); extendDataRange(3, 1)');
    assert.ok(page.evaluate("Boolean(readDataRange())"), name);
    page.evaluate(code);
    assert.equal(page.evaluate("state.dataRange"), null, name);
  }
  // The language: an open box closes, the block stays, nothing changed.
  const page = await rangePage();
  page.fire("dataRangeFill", "click");
  page.elements.get("dataRangeValue").value = "half";
  page.evaluate('switchInterfaceLanguage("en")');
  assert.deepEqual([rangeText(page), page.evaluate("state.editSteps.length")], ["3 rows × 1 column selected", 0]);
});

test("v4.8.0 ①: more than 200,000 cells ask first, more than 3,000,000 are refused, in the row under the table", async () => {
  const page = await rangePage();
  page.evaluate('var __judge = judgeStepSize; judgeStepSize = () => "ask"');
  rangeKey(page, "Delete");
  assert.deepEqual([rangeText(page), rangeButtons(page), page.evaluate("state.editSteps.length")], ["要改 3 格，确定吗？", ["Yes", "No"], 0]);
  page.fire("dataRangeNo", "click");
  assert.deepEqual([rangeText(page), page.evaluate("state.editSteps.length")], ["选了 3 行 × 1 列", 0]);
  rangeKey(page, "Delete");
  page.fire("dataRangeYes", "click");
  assert.deepEqual([rangeText(page), page.evaluate("state.editSteps.length")], ["清空了 3 格", 1]);
  page.evaluate('judgeStepSize = () => "refuse"; extendDataRange(4, 1)');
  rangeKey(page, "Delete");
  assert.match(rangeText(page), /^要改 4 格。一次最多改 300 万格。/);
  assert.equal(page.evaluate("state.editSteps.length"), 1);
});

test("v4.8.0 ①: a press with Shift takes the block to that cell; on a touch screen it only selects", async () => {
  const page = await v41hPage({ text: RANGE_TABLE, cell: [1, 1] });
  pressCell(page, 3, 2, { shiftKey: true });
  assert.equal(rangeText(page), "选了 3 行 × 2 列");
  pressCell(page, 0, 0);
  assert.deepEqual([rangeText(page), v400Json(page, "state.dataCell")], [null, { row: 0, col: 0 }]);
  page.evaluate("isWindowMatching = (query) => query === TOUCH_QUERY");
  pressCell(page, 3, 2, { shiftKey: true });
  assert.deepEqual([rangeText(page), v400Json(page, "[state.dataCell, state.dataRange]")], [null, [{ row: 3, col: 2 }, null]]);
});

test("v4.8.0 ① style: the frame lets the pointer through and lies under the head; no cell gets a class; not printed; 44 px on a phone", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const box = css.match(/\n\.data-range-box \{\n([^}]*)\}/)[1];
  assert.match(box, /z-index: 0;/);
  assert.match(box, /pointer-events: none;/);
  const print = css.slice(css.indexOf("@media print {"));
  assert.match(print, /\n  \.data-range-box,\n  \.data-range-bar \{\n    display: none !important;/);
  assert.match(css, /\n  \.data-range-bar button,\n  \.data-range-bar input \{\n    min-height: 44px;/);
  assert.doesNotMatch(repoFile("app/data-range.js"), /querySelectorAll/);
});

test("v4.8.0 ④ style: a card's row number is 44 px high to press on a phone, the card no taller but for lines of samples; the items of a column's menu are too", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const phone = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (max-width: 390px)"));
  const height = Number(css.match(/\n\.checkup-cards button\.checkup-sample-line,\n\.problem-line-button \{\n  min-height: (\d+)px;/)[1]);
  const over = Number(phone.match(/\n  \.checkup-cards button\.checkup-sample-line::after \{\n    content: "";\n    position: absolute;\n    inset: -(\d+)px/)[1]);
  assert.ok(height + 2 * over >= 44, String(height + 2 * over));
  assert.match(phone, /\n  #dataColumnMenu \.data-row-menu-item \{\n    min-height: 44px;/);
  assert.match(phone, /\n  \.checkup-cards button\.checkup-sample-line \{\n    position: relative;/);
  // A line of samples is 28 px: two numbers one over the other do not share a point.
  assert.ok(28 + Number(phone.match(/\n  \.checkup-samples \{\n    row-gap: (\d+)px;/)[1]) >= 44);
});

// ---- Renaming a column ----
const NAME_FILES = [
  ["zh", repoFile("examples/sample-orders.csv")], ["en", repoFile("examples/sample-orders-en.csv")],
  ...JSON.parse(repoFile("tests/fixtures/checks/check-cases.json")).map((item, at) => [at % 2 ? "en" : "zh", item.csv])
];
const rename = (page, field, name) => page.evaluate(`Boolean(renameDataColumn(${JSON.stringify(field)}, ${JSON.stringify(name)}))`);
const nameOf = (page, field) => page.evaluate(`fieldName(${JSON.stringify(field)})`);
const importedRows = (page) => page.evaluate("state.rows.every((row, index) => row === state.baseRows[index])");
const typeName = (page, name, key = "Enter") => {
  page.evaluate(`dom.dataNameEditor.value = ${JSON.stringify(name)}`);
  page.fire("dataNameEditor", "keydown", { key, preventDefault() {}, stopPropagation() {} });
};
const pressHead = (page, column, type = "click") => {
  page.context.__head = { closest: (selector) => (selector.includes("thead") || selector.includes("th") ? page.evaluate(`dom.dataTable.tHead.rows[0].cells[${column + 1}]`) : null) };
  return page.fire("dataTable", type, { target: page.context.__head, detail: type === "dblclick" ? 2 : 1, preventDefault() {} });
};

test("v4.8.0 ② scan: with every column renamed no page, panel, menu, report, export or file name says an old name, only the head's hover, its step and the change list's original", async () => {
  await withAttributes(async () => {
    for (const [at, [language, csv]] of NAME_FILES.entries()) {
      const { text, names } = withHeads(csv, (name, column) => `z${column}q${name}`);
      const page = await openNamesPage(text, { language });
      renameAll(page, names.map((_, column) => `新名${column}w`));
      const said = await walkFieldNames(page);
      assert.ok(said.length > 500);
      const old = said.filter(([, words]) => /z\d+q/.test(withoutOldNames(words)));
      assert.deepEqual(old.slice(0, 5).map(([place, words]) => { const left = withoutOldNames(words); const from = left.search(/z\d+q/); return [at, place, left.slice(Math.max(0, from - 40), from + 20)]; }), []);
    }
  });
});

// A wide table: eight kinds of problems, each in 11 columns, so that a finding has more columns than the lines it opens with.
const WIDE_KINDS = [
  (at, column) => (at % 11 === column % 11 ? "" : `词${at % 7}`),
  (at) => (at === 30 ? "99999" : String(100 + (at * 7) % 20)),
  (at) => (at % 9 === 4 ? `2024/${at % 6 + 1}/5` : `2024-0${at % 6 + 1}-05`),
  (at) => (at % 8 === 3 ? "shanghai" : at % 2 ? "Shanghai" : "Beijing"),
  (at) => (at === 20 ? "user20example.com" : `user${at}@example.com`),
  (at) => (at === 25 ? "åŒ—äº¬" : at % 2 ? "北京" : "上海"),
  (at) => `S${1000 + (at === 59 ? 3 : at)}`,
  () => "是"
];
const WIDE_COLUMNS = WIDE_KINDS.flatMap((cell) => Array.from({ length: 11 }, () => cell));
const WIDE_TABLE = [WIDE_COLUMNS.map((_, column) => `z${column}q`), ...Array.from({ length: 60 }, (_, at) => WIDE_COLUMNS.map((cell, column) => cell(at, column)))].map((row) => row.join(",")).join("\n");

test("v4.8.0 ② scan: nor with a kind of problem in more columns than are listed at first: 再看另外 N 列 has the names of now", async () => {
  await withAttributes(async () => {
    for (const language of ["zh", "en"]) {
      const page = await openNamesPage(WIDE_TABLE, { language });
      // Each kind has its 11 columns at least.
      const counts = v400Json(page, "[getQualityProfiles().filter((profile) => profile.missingCount).length, getQualityNumericStats().filter((stat) => stat.outlierCount).length, state.dateStyles.length, state.lookAlikes.length, state.mistyped.length, new Set(state.garbled.map((cell) => cell.field)).size, state.idDuplicates.length, state.constantFields.length]");
      assert.ok(counts.every((count) => count >= 11), JSON.stringify(counts));
      renameAll(page, WIDE_COLUMNS.map((_, column) => `新名${column}w`));
      page.evaluate('showModule("overviewSection"); state.checkupOthers.forEach((finding, at) => { if (!state.openFindings.has(findingKeyOf(finding))) toggleFinding(finding, at); })');
      const more = (page.elements.get("checkupOthersList").innerHTML.match(/data-finding-more="\d+">([^<]*)/g) || []).map((text) => text.replace(/^[^>]*>/, ""));
      // The blanks, the outliers and the mistyped cells: three names each and …
      assert.equal(more.filter((text) => /^(?:再看另外 \d+ 列：新名\d+w、新名\d+w、新名\d+w|\d+ more columns: 新名\d+w, 新名\d+w, 新名\d+w)…?$/.test(text)).length, 3, JSON.stringify(more));
      const said = await walkFieldNames(page, { columns: WIDE_KINDS.map((_, kind) => kind * 11) });
      assert.ok(said.length > 500);
      const old = said.filter(([, words]) => /z\d+q/.test(withoutOldNames(words)));
      assert.deepEqual(old.slice(0, 5).map(([place, words]) => { const left = withoutOldNames(words); const from = left.search(/z\d+q/); return [place, left.slice(Math.max(0, from - 40), from + 20)]; }), []);
    }
  });
});

test("v4.8.0 ② scan: a table whose names were passed round (each column has the name another had) says all that the file with those names says", async () => {
  await withAttributes(async () => {
    for (const [language, csv] of NAME_FILES.filter((_, at) => at < 2 || at % 6 === 0)) {
      const { names } = withHeads(csv, (name, column) => `y${column}q`);
      const passed = names.map((_, column) => names[(column + 1) % names.length]);
      const renamed = await openNamesPage(withHeads(csv, (name, column) => names[column]).text, { language });
      assert.deepEqual(renameAll(renamed, passed), passed);
      const imported = await openNamesPage(withHeads(csv, (name, column) => passed[column]).text, { language });
      assert.deepEqual(compareWalks(await walkFieldNames(renamed), await walkFieldNames(imported)).slice(0, 5), []);
    }
  });
});

test("v4.8.0 ②: a name is a step of its own: nothing is checked again, no cell, type or figure changes; undone it is the import's name again", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  page.evaluate("globalThis.__checked = 0; { const f = computeAnalysis; computeAnalysis = (...args) => { __checked += 1; return f(...args); }; }");
  const before = v400Json(page, "[state.profiles, state.numericStats, state.checkupSummary, state.fields]");
  assert.equal(rename(page, "b", "  城市\r\n名  "), true);
  assert.deepEqual([nameOf(page, "b"), page.evaluate("__checked"), importedRows(page)], ["城市 名", 0, true]);
  assert.deepEqual(v400Json(page, "[state.profiles, state.numericStats, state.checkupSummary, state.fields]"), before);
  assert.deepEqual(v400Json(page, "[state.editSteps.map(({ id, ...step }) => step), describeTableChanges(), hasUnexportedChanges()]"), [[{ kind: "renameField", source: "typed", rule: null, field: "b", after: "城市 名" }], { count: 1, cells: 0, rows: 0, columns: 0, names: 1 }, true]);
  // The same name, and the import's name again, are no step more than they are.
  assert.equal(rename(page, "b", "城市 名"), false);
  assert.equal(rename(page, "b", "b"), true);
  assert.deepEqual(v400Json(page, "[state.editSteps.length, state.fieldNames.size, describeTableChanges()]"), [2, 0, { count: 0, cells: 0, rows: 0, columns: 0 }]);
  page.evaluate("undoTableStep()");
  assert.equal(nameOf(page, "b"), "城市 名");
  page.evaluate("undoTableStep()");
  assert.deepEqual([nameOf(page, "b"), page.evaluate("state.fieldNames.size"), page.evaluate("hasUnexportedChanges()")], ["b", 0, false]);
  page.evaluate("redoTableStep()");
  assert.equal(nameOf(page, "b"), "城市 名");
  // Another file has its own names.
  page.evaluate("resetAnalysisState()");
  assert.equal(nameOf(page, "b"), "b");
});

test("v4.8.0 ②: the names a column can have: blank ones and another column's are refused, __proto__, constructor, =1+1, tags, quotes, 80 characters and 文件行号 are names", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  for (const name of ["", "   ", "\r\n", "\u3000", "c", " c "]) assert.equal(rename(page, "b", name), false, JSON.stringify(name));
  assert.equal(page.evaluate("state.editSteps.length"), 0);
  const names = ["C", "__proto__", "constructor", "=1+1", "<b>粗</b>", "\"x\" 'y'", "长".repeat(80), "文件行号"];
  for (const name of names) {
    assert.equal(rename(page, "b", name), true, name);
    assert.equal(nameOf(page, "b"), name);
    const head = page.elements.get("dataTable").innerHTML;
    assert.ok(!head.includes("<b>粗"), name);
    assert.ok(head.includes('title="原来叫：b"'), name);
    const [first, ...rest] = page.evaluate("buildCleanedCsvContent(buildCleanedTable())").replace(/^\ufeff/, "").split("\r\n");
    assert.equal(first, `a,${name === "=1+1" ? "'=1+1" : name.includes('"') ? `"${name.replace(/"/g, '""')}"` : name},c,d`);
    assert.equal(rest[0], "1,x,10,p");
    const book = XLSX.read(Buffer.from(page.evaluate("writeCleanedXlsx(buildCleanedTable())")), { type: "buffer" });
    assert.deepEqual(XLSX.utils.sheet_to_json(book.Sheets.Sheet1, { header: 1 })[0], ["a", name, "c", "d"]);
    // Read again, the file has the names and the rows.
    const again = await importCsvFile(page.evaluate("buildCleanedCsvContent(buildCleanedTable())"), "again.csv");
    assert.deepEqual(v400Json(again, "[state.fields, state.rows.length]"), [["a", name === "=1+1" ? "'=1+1" : name, "c", "d"], 5]);
  }
  assert.equal(page.evaluate("buildProblemRowsCsvHeaders(state.fields).join()"), "文件行号（2）,说明,a,文件行号,c,d");
  assert.equal(page.evaluate("countCsvQuotedCells()"), 0);
  rename(page, "c", "=2");
  assert.equal(page.evaluate("countCsvQuotedCells()"), 1);
});

test("v4.8.0 ②: a removed column's name is free, and it does not come back under a name another column has now", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  page.evaluate('toggleDataColumn("b")');
  assert.equal(rename(page, "b", "x"), false);
  assert.equal(rename(page, "c", "b"), true);
  for (const act of ['Boolean(toggleDataColumn("b"))', 'Boolean(applyTableStep({ kind: "restoreField", field: "b" }))']) assert.equal(page.evaluate(act), false);
  assert.equal(textOf(page, "dataEditMessage"), "已经有一列叫「b」了，先给它改个名字，再恢复这一列。");
  switchLanguage(page, "en");
  assert.equal(textOf(page, "dataEditMessage"), "There is already a column named “b”. Rename it first, then restore this one.");
  switchLanguage(page, "zh");
  assert.equal(page.evaluate("buildCleanedCsvContent(buildCleanedTable())").split("\r\n")[0].replace(/^\ufeff/, ""), "a,b,d");
  page.evaluate("undoTableStep(); undoTableStep()");
  assert.deepEqual([nameOf(page, "b"), nameOf(page, "c"), page.evaluate("state.droppedFields.size"), importedRows(page)], ["b", "c", 0, true]);
});

test("v4.8.0 ②: 改列名… and a double-click open the box; Enter takes the name, Esc and a name that cannot be used left behind do not; why is said under it", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  v406Heads(page);
  page.evaluate("openDataColumnMenu(1)");
  assert.equal(textOf(page, "dataColumnMenuRename"), "改列名…");
  assert.equal(page.evaluate("listDataColumnMenuItems()[0] === dom.dataColumnMenuRename"), true);
  page.fire("dataColumnMenuRename", "click");
  assert.deepEqual(v400Json(page, "[state.dataColumnMenu, state.dataNameEdit, dom.dataNameEditor.value]"), [null, { field: "b", shown: "b", problem: null }, "b"]);
  typeName(page, "c");
  assert.deepEqual([textOf(page, "dataNameProblem"), isHidden(page, "dataNameProblem"), page.evaluate("state.editSteps.length")], ["已经有一列叫「c」了", false, 0]);
  page.fire("dataNameEditor", "input", {});
  assert.equal(isHidden(page, "dataNameProblem"), true);
  typeName(page, " ");
  assert.equal(textOf(page, "dataNameProblem"), "列名不能是空的");
  page.fire("dataNameEditor", "blur", {});
  assert.deepEqual([page.evaluate("state.dataNameEdit"), isHidden(page, "dataNameProblem"), nameOf(page, "b")], [null, true, "b"]);
  pressHead(page, 1, "dblclick");
  assert.equal(page.evaluate("state.dataNameEdit.field"), "b");
  typeName(page, "乙", "Escape");
  assert.deepEqual([page.evaluate("state.dataNameEdit"), nameOf(page, "b")], [null, "b"]);
  // A key while an input method composes is its own.
  pressHead(page, 1, "dblclick");
  page.fire("dataNameEditor", "keydown", { key: "Enter", isComposing: true, preventDefault() {}, stopPropagation() {} });
  assert.equal(page.evaluate("state.dataNameEdit.field"), "b");
  typeName(page, "乙");
  assert.equal(nameOf(page, "b"), "乙");
  // The language switched while a name is typed takes it, as a click elsewhere does.
  page.evaluate("startDataNameEdit(2); dom.dataNameEditor.value = '丙'");
  page.evaluate('switchInterfaceLanguage("en")');
  assert.deepEqual([page.evaluate("state.dataNameEdit"), nameOf(page, "c")], [null, "丙"]);
  page.evaluate('switchInterfaceLanguage("zh"); toggleDataColumn("d"); startDataNameEdit(3)');
  assert.deepEqual([page.evaluate("state.dataNameEdit"), textOf(page, "dataEditMessage")], [null, "「d」这一列已去掉，恢复这一列后才能改。"]);
});

test("v4.8.0 ②: the change list, its file and the counts say a new name; the other lines have the names of now", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "b", value: "改" }] })');
  rename(page, "b", "城市");
  rename(page, "c", "数量");
  page.evaluate('toggleDataColumn("c"); toggleDataChangeList(true)');
  const list = () => page.elements.get("dataChangeItems").innerHTML.replace(/<[^>]+>/g, " ");
  assert.match(list(), /列名「b」改成「城市」/);
  assert.match(list(), /第 3 行「城市」y → 改/);
  assert.equal(page.evaluate("buildEditChangesCsvContent()").replace(/^\ufeff/, ""), "文件行号,字段,原值,改后,怎么改的\r\n3,城市,y,改,改了这一格（手动）\r\n—,城市,b,城市,改列名（手动）\r\n—,数量,c,数量,改列名（手动）\r\n—,数量,,,去掉这一列");
  assert.equal(page.evaluate("countEditChanges()"), 4);
  assert.match(page.evaluate("formatReportTableChanges(describeCheckedTableChanges())"), /改了 4 处（.*改了 2 个列名）/);
  switchLanguage(page, "en");
  assert.match(list(), /Renamed “b” to “城市”/);
  assert.match(page.evaluate("formatReportTableChanges(describeCheckedTableChanges())"), /2 columns renamed/);
});

test("v4.8.0 ②: the hint about the header says the names of now", async () => {
  const page = await v41hPage({ text: "001,8200\n002,9100\n003,7600\n004,8800\n" });
  assert.match(textOf(page, "headerHintNote"), /现在「001」「8200」被当成了列名/);
  assert.equal(rename(page, "001", "工号"), true);
  assert.match(textOf(page, "headerHintNote"), /现在「工号」「8200」被当成了列名/);
  switchLanguage(page, "en");
  assert.match(textOf(page, "headerHintNote"), /“工号” and “8200” are used as column names/);
});

test("v4.8.0 ②: on a large table a new name waits for no check, nor its undo; changes that wait go on waiting", async () => {
  const page = await v407Open();
  assert.equal(rename(page, "b", "乙"), true);
  assert.equal(page.evaluate("state.recheckPending"), null);
  page.evaluate("undoTableStep(); redoTableStep()");
  assert.deepEqual([page.evaluate("state.recheckPending"), nameOf(page, "b")], [null, "乙"]);
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "b", value: "改" }] })');
  assert.equal(page.evaluate("Boolean(state.recheckPending)"), true);
  rename(page, "a", "甲");
  assert.equal(page.evaluate("Boolean(state.recheckPending)"), true);
  assert.match(page.elements.get("sidebarFieldList").innerHTML, /title="甲"/);
  assert.deepEqual(v400Json(page, "[describeCheckedTableChanges(), describeTableChanges()]"), [{ count: 2, cells: 0, rows: 0, columns: 0, names: 2 }, { count: 3, cells: 1, rows: 0, columns: 0, names: 2 }]);
  page.evaluate("startRecheck(() => {})");
  await v407Frame();
  assert.deepEqual([page.evaluate("state.recheckPending"), nameOf(page, "a")], [null, "甲"]);
  assert.equal(page.evaluate("describeCheckedTableChanges().count"), 3);
});

// ---- Rows added at the end ----
const addRow = (page, values, source = "typed") => page.evaluate(`Boolean(addDataRows(1, ${JSON.stringify(values)}.map((value, col) => ({ index: countTableRows(), field: state.fields[col], value })), "${source}"))`);
const tableHtml = (page) => page.elements.get("dataTable").innerHTML;
const rowHeads = (page) => [...tableHtml(page).matchAll(/<td class="data-(?:line|add-line)[^>]*>([^<]*)/g)].map((match) => match[1]);
const typeInCell = (page, text, key = "Enter") => {
  page.evaluate(`dom.dataCellEditor.value = ${JSON.stringify(text)}`);
  page.fire("dataCellEditor", "keydown", { key, preventDefault() {}, stopPropagation() {} });
};
const pasteSaid = (page) => page.elements.get("dataEditNotice").innerHTML.replace(/<[^>]+>/g, "").trim();
const cellAt = (page) => v400Json(page, "state.dataCell && [state.dataCell.row, state.dataCell.col]");

test("v4.8.0 ③: the row to add is under the last page only, no row of the table; a text typed in it adds the row and the cell as one step; left untyped nothing happens", async () => {
  const long = await v41hPage({ text: "a,b\n" + Array.from({ length: 60 }, (_, at) => `${at},x${at}`).join("\n") });
  assert.equal(tableHtml(long).includes("is-add-row"), false);
  long.fire("dataAddRow", "click");
  assert.deepEqual([rowHeads(long).slice(-2), textOf(long, "dataPageInfo"), cellAt(long)], [["61", "＋"], "第 2 / 2 页，共 60 行", [60, 0]]);
  const page = await v41hPage({ text: RANGE_TABLE, cell: [4, 1] });
  assert.match(tableHtml(page), /<tr class="is-add-row"><td class="data-add-line" title="加一行">＋<\/td><td data-row="5" data-col="0"><span class="data-add-hint">加一行<\/span><\/td><td data-row="5" data-col="1"><\/td>/);
  // Down from the last row, a letter's box opened and left.
  rangeKey(page, "ArrowDown");
  assert.deepEqual(cellAt(page), [5, 1]);
  page.evaluate("startDataCellEdit(5, 1)");
  typeInCell(page, "", "Enter");
  page.evaluate("selectDataCell(5, 1); startDataCellEdit(5, 1)");
  typeInCell(page, "打了又不要", "Escape");
  rangeKey(page, "Delete");
  assert.deepEqual([page.evaluate("state.editSteps.length"), page.evaluate("state.rows.length"), sameRows(page)], [0, 5, true]);
  page.evaluate("selectDataCell(5, 1); startDataCellEdit(5, 1)");
  typeInCell(page, "新的");
  assert.deepEqual([page.evaluate("state.editSteps.length"), v400Json(page, "[state.editSteps[0].kind, state.editSteps[0].rows, state.editSteps[0].cells]"), rowHeads(page), cellAt(page)],
    [1, ["addRows", [5], [{ index: 5, field: "b", after: "新的" }]], ["2", "3", "4", "5", "6", "新 1", "＋"], [6, 1]]);
  // No blue corner, no 原来是, the head marked.
  const added = tableHtml(page).match(/<tr[^>]*><td class="data-line is-added">.*?<\/tr>/)[0];
  assert.doesNotMatch(added, /is-edited|title=/);
  page.evaluate("undoTableStep()");
  assert.deepEqual([sameRows(page), page.evaluate("state.addedRows.length"), rowHeads(page)], [true, 0, ["2", "3", "4", "5", "6", "＋"]]);
  switchLanguage(page, "en");
  assert.match(tableHtml(page), /title="Add a row">\+<\/td>/);
  // Not with a panel open.
  page.evaluate("openDataStandardize()");
  assert.equal(page.evaluate("Boolean(state.dataBatch)") && tableHtml(page).includes("is-add-row"), false);
});

test("v4.8.0 ③: Tab in the last cell goes to the row to add and leaves the table from its last cell; ＋ 加一行 turns 只看有问题的行 off and says so, and takes the first column not removed", async () => {
  const page = await v41hPage({ text: RANGE_TABLE, cell: [4, 3] });
  let stopped = 0;
  const tab = () => page.fire("dataCellInput", "keydown", { key: "Tab", preventDefault() { stopped += 1; } });
  tab();
  assert.deepEqual([cellAt(page), stopped], [[5, 0], 1]);
  page.evaluate("selectDataCell(5, 3)");
  tab();
  assert.deepEqual([cellAt(page), stopped], [[5, 3], 1]);
  const view = await v41hPage({ text: "a,b\n1,x\n约2,y\n3,z\n4,w\n5,v\n6,u\n" });
  view.evaluate('toggleDataView(); toggleDataColumn("a")');
  assert.deepEqual([view.evaluate("Boolean(state.dataView)"), tableHtml(view).includes("is-add-row")], [true, false]);
  view.fire("dataAddRow", "click");
  assert.deepEqual([view.evaluate("Boolean(state.dataView)"), textOf(view, "dataViewMessage"), cellAt(view)], [false, "要加的行不在有问题的行里，已改回显示整份表。", [6, 1]]);
});

test("v4.8.0 ③ data: the imported rows stay as they are; an added row is edited, deleted and restored like any other; undone the table is the import's very rows; a step that cannot be is refused", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  const base = page.evaluate("globalThis.__base = state.baseRows; JSON.stringify(state.baseRows)");
  assert.equal(addRow(page, ["6", "甲"]), true);
  assert.equal(addRow(page, ["7"]), true);
  assert.deepEqual(v400Json(page, "[state.rows.length, state.addedRows, state.rows.map((row) => getSourceRowNumber(row))]"), [7, [0, 1].map(() => ({ a: "", b: "", c: "", d: "" })), [2, 3, 4, 5, 6, -1, -2]]);
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 5, field: "c", value: "60" }] }); applyTableStep({ kind: "deleteRows", rows: [5] })');
  assert.deepEqual(v400Json(page, "[state.rows[5], getCurrentTable().rows[5], getIncludedRows().length]"), [{ a: "", b: "", c: "", d: "" }, { a: "6", b: "甲", c: "60", d: "" }, 6]);
  assert.match(tableHtml(page), /is-added">新 1<span[^>]*>已删除/);
  page.evaluate('applyTableStep({ kind: "restoreRows", rows: [5] })');
  assert.deepEqual(v400Json(page, "state.rows[5]"), { a: "6", b: "甲", c: "60", d: "" });
  const all = v400Json(page, "[state.rows, state.profiles, state.checkupSummary, state.numericStats]");
  while (page.evaluate("state.editPosition")) page.evaluate("undoTableStep()");
  assert.deepEqual([sameRows(page), page.evaluate("state.baseRows === __base"), page.evaluate("JSON.stringify(state.baseRows)") === base, v400Json(page, "[state.addedRows.length, state.cellEdits.size, state.deletedRows.size, countEditChanges()]")], [true, true, true, [0, 0, 0, 0]]);
  while (page.evaluate("state.editPosition < state.editSteps.length")) page.evaluate("redoTableStep()");
  assert.deepEqual(v400Json(page, "[state.rows, state.profiles, state.checkupSummary, state.numericStats]"), all);
  page.evaluate('toggleDataColumn("d")');
  for (const input of ['{ kind: "addRows", count: 0, cells: [] }', '{ kind: "addRows", count: 1.5, cells: [] }', '{ kind: "addRows", count: 1 }', '{ kind: "addRows", count: 1, cells: [{ index: 8, field: "a", value: "x" }] }', '{ kind: "addRows", count: 1, cells: [{ index: 7, field: "d", value: "x" }] }', '{ kind: "cells", cells: [{ index: 7, field: "a", value: "x" }] }', '{ kind: "deleteRows", rows: [7] }']) {
    assert.equal(page.evaluate(`applyTableStep(${input})`), null, input);
  }
});

test("v4.8.0 ③: a row added is one change however many cells it has, added and deleted none; one number everywhere; the list and its file say the row", async () => {
  const page = await v41hPage({ text: "工号,姓名,城市\nH1,甲,沪\nH2,乙,京\nH3,丙,深\n" });
  addRow(page, ["H9", "周敏", "沪"]);
  const count = () => page.evaluate("countEditChanges()");
  const csv = () => page.evaluate("buildEditChangesCsvContent()").replace(/^\ufeff/, "").split("\r\n").slice(1);
  const said = (id) => page.elements.get(id).textContent;
  assert.equal(count(), 1);
  assert.deepEqual(csv(), ["新 1,,,工号：H9；姓名：周敏；城市：沪,加了这一行（手动）"]);
  assert.match(said("dataChanges"), /1 处/);
  assert.match(said("sidebarChangesValue"), /1 处/);
  assert.match(page.evaluate("formatReportTableChanges(describeCheckedTableChanges())"), /改了 1 处（加了 1 行）/);
  addRow(page, ["H10"], "paste");
  addRow(page, ["H11"], "paste");
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 4, field: "姓名", value: "钱" }, { index: 0, field: "姓名", value: "改" }] }); toggleDataChangeList(true)');
  assert.deepEqual([count(), csv()], [4, ["2,姓名,甲,改,改了这一格（手动）", "新 1,,,工号：H9；姓名：周敏；城市：沪,加了这一行（手动）", "新 2,,,工号：H10；姓名：钱,加了这一行（粘贴）", "新 3,,,工号：H11,加了这一行（粘贴）"]]);
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [4] })');
  assert.deepEqual([count(), csv().length], [3, 3]);
  page.evaluate('undoTableStep(); undoTableStep(); applyTableStep({ kind: "cells", cells: [{ index: 3, field: "姓名", value: "" }] }); applyTableStep({ kind: "cells", cells: [{ index: 3, field: "姓名", value: "周敏" }] })');
  page.evaluate('applyTableStep({ kind: "addRows", source: "paste", count: 2, cells: [{ index: 6, field: "工号", value: "p" }, { index: 0, field: "工号", value: "q" }] })');
  const lines = () => [...page.elements.get("dataChangeItems").innerHTML.matchAll(/data-step="\d+"[^>]*>([^<]*)</g)].map((match) => match[1]);
  assert.deepEqual([lines()[0], lines()[1], lines().at(-1)], ["加了 2 行（新 4–5），改了 1 格", "新 1「姓名」（空值） → 周敏", "加了 1 行（新 1）"]);
  switchLanguage(page, "en");
  assert.match(page.evaluate("formatReportTableChanges(describeCheckedTableChanges())"), /5 rows added/);
  assert.match(csv()[1], /^New 1,,,/);
  // The dialog before another file has the same number.
  page.evaluate('setInterfaceLanguage("zh")');
  assert.equal(page.evaluate("countEditChanges()"), 6);
  assert.equal(csv().length, 6);
});

test("v4.8.0 ③ words: a row's number in every shape, in both languages", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  const zh = () => [
    page.evaluate("formatLineName(6)"), page.evaluate("formatLineName(-1)"), page.evaluate("formatLineMark(6)"), page.evaluate("formatLineMark(-1)"), page.evaluate("formatLineMark(null)"),
    page.evaluate("formatLines([6, 71, -2])"), page.evaluate("formatLines([-1, -2])"), page.evaluate("formatLines([-1])"), page.evaluate("formatLines([6, 71, -2], true)"), page.evaluate("formatLineSpan(3, -2)")
  ];
  assert.deepEqual(zh(), ["第 6 行", "新 1", "6", "新 1", "—", "第 6、71 行和新 2", "新 1、新 2", "新 1", "第 6、71 行和新 2 等", "第 3 行到新 2"]);
  switchLanguage(page, "en");
  assert.deepEqual(zh(), ["Row 6", "New row 1", "6", "New 1", "—", "rows 6, 71 and new 2", "new 1, 2", "new row 1", "rows 6, 71, new 2 and more", "row 3 to new 2"]);
});

// A table with something for every check, and rows to add: one like row 6, the ID of row 3 again, a total, a formula,
// a date, 待补, a number not read, a far value, another way of writing, garbled text, a long number cut short.
const ADD_HEAD = ["工号", "姓名", "入职日期", "工资", "城市", "卡号", "备注"];
const ADD_FILE = Array.from({ length: 24 }, (_, at) => [`HR${String(at + 1).padStart(4, "0")}`, `员工${at + 1}`, `2024-0${at % 9 + 1}-1${at % 7}`, String(8000 + (at * 37) % 400), at % 5 ? "Shanghai" : "Beijing", `62220212345678${String(1000 + at * 13)}`, at % 6 ? `记录${at}` : ""]);
const ADD_NEW = [
  ADD_FILE[4].slice(), ["HR0002", "钱多", "2024-05-06", "8100", "Shanghai", "622202123456789012", "x"], ["合计", "", "", "9100", "", "", ""],
  ["HR0101", "=1", "2024/5/7", "=1", "shanghai", "", "待补"], ["HR0102", "N/A", "2024-02-31", "约8000", " Beijing ", "6.2220212345678E+17", "å¼ ä¸‰"], ["HR0103", "周敏", "2023-01-02", "990000", "Beijing", "6222021234567000", ""], ["HR0103", "周敏", "2023-01-02", "990000", "Beijing", "6222021234567000", ""]
];
const addCsv = (rows) => [ADD_HEAD, ...rows].map((row) => row.join(",")).join("\n");
const addAll = (page, rows) => page.evaluate(`addDataRows(${rows.length}, ${JSON.stringify(rows)}.flatMap((row, at) => row.map((value, col) => ({ index: countTableRows() + at, field: state.fields[col], value }))), "paste")`);

test("v4.8.0 ③: rows added take part in every check: types, blanks, repeats, totals, statistics, report and export are those of the file with the rows in it", async () => {
  const project = `JSON.stringify([state.rows, state.profiles, state.numericStats, state.categoryStats, state.checkupSummary && state.checkupSummary.kinds.map((kind) => [kind.kind, kind.rows, kind.cells]), state.checkupOthers.map((item) => [item.kind, item.field, item.count]),
    state.duplicateRowGroups, state.idDuplicates.map((item) => [item.field, item.groupCount, item.rowCount]), state.placeholders, state.cutNumbers, state.garbled, state.mistyped, state.lookAlikes, state.dateStyles, state.totalLabelRows, state.problemCategories.map((category) => [category.kind, category.field, listProblemRows(category).items.map((item) => item.index)]), getIncludedRows().length, buildCleanedCsvContent(buildCleanedTable())])`;
  const page = await v41hPage({ text: addCsv(ADD_FILE) });
  addAll(page, ADD_NEW);
  const imported = await v41hPage({ text: addCsv([...ADD_FILE, ...ADD_NEW]) });
  // The rows by their numbers: 新 1 is the 26th row of the other file.
  const [got, want] = [page, imported].map((scope) => JSON.parse(scope.evaluate(project).replace(/"(?:rowNumbers":\[[^\]]*\]|firstLine":-\d+)/g, (all) => all.replace(/-(\d+)/g, (line, at) => String(ADD_FILE.length + 1 + Number(at))))));
  want.forEach((value, at) => assert.deepEqual(got[at], value, String(at)));
  const kinds = v400Json(page, "state.checkupSummary.kinds.filter((kind) => kind.rows.some((index) => index >= 24)).map((kind) => kind.kind)");
  ["placeholder", "conversion", "duplicateRows", "lookAlike"].forEach((kind) => assert.ok(kinds.includes(kind), `${kind} of ${kinds}`));
  // The one removed of the repeated rows is the added one: the first stays.
  assert.deepEqual(v400Json(page, "state.duplicateRowGroups"), [[4, 24], [29, 30]]);
});

test("v4.8.0 ③: the sentences about repeated rows name the added ones: of the groups the first row of each and every row added, of an ID all its rows", async () => {
  const text = addCsv([...ADD_FILE, ADD_FILE[9]]);
  const said = async (rows, language = "zh") => {
    const page = await v41hPage({ text, language });
    addAll(page, rows);
    page.evaluate('showModule("overviewSection")');
    return [page.elements.get("checkupCards").innerHTML, page.elements.get("checkupOthersList").innerHTML].map((html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
  };
  const [cards, others] = await said([ADD_FILE[4], ADD_NEW[1]]);
  assert.match(cards, /2 组内容完全相同的行：第 6、11 行和新 1 /);
  assert.match(others, /第 3、6、11、26 行和新 1/);
  assert.match((await said([ADD_FILE[4], ADD_FILE[4]], "en"))[0], /2 groups of identical rows: rows 6, 11 and new 1, 2 /);
  // More groups than are named: the added rows still are.
  assert.match((await said(ADD_FILE.slice(0, 6)))[0], /7 组内容完全相同的行：第 2、3、4、5 行和新 1、新 2、新 3、新 4 等/);
});

// A walk without the report's figures of the file's rows and the rows added; what they were in each report, null for none.
const takeReportRowCounts = (said) => {
  const reports = [];
  const rest = said.map(([place, text]) => {
    if (!place.endsWith("· report")) return [place, text];
    const figures = [null, null];
    const left = text.replace(/<div class="scale-card"><div class="label">(原始数据行数|Rows in the original data|加的行|Rows added)<\/div><div class="value">([^<]*)<\/div><\/div>/g, (all, name, figure) => { figures[/原始|original/.test(name) ? 0 : 1] = figure; return ""; });
    reports.push(figures);
    return [place, left];
  });
  return { reports, rest };
};

// The report's figures: rows in analysis, of the file, added, deleted, totals not counted (null: not there), and what the checks leave out.
const reportRows = (page) => {
  page.evaluate("state.analysisCompletedAt = new Date(2026, 9, 25)");
  const html = page.evaluate("buildHtmlReport(buildReportData(new Date(2026, 9, 25)))");
  const figure = (zh, en) => { const found = html.match(new RegExp(`<div class="label">(?:${zh}|${en})</div><div class="value">([^<]*)</div>`)); return found && Number(found[1]); };
  const rows = [figure("当前分析行数", "Rows in analysis"), figure("原始数据行数", "Rows in the original data"), figure("加的行", "Rows added"), figure("删掉的行", "Rows deleted"), figure("没算的合计行数", "Total rows not counted")];
  assert.equal(rows[0], rows[1] + rows[2] - rows[3] - rows[4], JSON.stringify(rows));
  return [rows, html.match(/下面的检查不含[^<]*|The checks below leave out[^<]*/)?.[0] ?? null];
};

test("v4.8.0 report: the file's rows, those added and those deleted are apart and add up; a row added and deleted again is in none of them", async () => {
  for (const [language, leftOut, both] of [["zh", "下面的检查不含删掉的 1 行（第 3 行）。", "下面的检查不含删掉的 1 行（第 3 行）和留着的 1 行合计。"], ["en", "The checks below leave out the 1 deleted row (row 3).", "The checks below leave out the 1 deleted row (row 3) and the 1 kept total row."]]) {
    for (const waits of [false, true]) {
      const page = await v41hPage({ text: "品名,数量,金额\n甲,1,10\n乙,2,20\n丙,3,30\n丁,4,40\n", language });
      if (waits) page.evaluate("shouldBatchEdits = () => true");
      const step = (code) => { if (code) page.evaluate(code); if (waits) page.evaluate("recheckPendingChanges()"); return reportRows(page); };
      const add = (name) => `addDataRows(1, [{ index: countTableRows(), field: "品名", value: "${name}" }, { index: countTableRows(), field: "数量", value: "5" }])`;
      assert.deepEqual(step(""), [[4, 4, null, null, null], null]);
      const plain = page.evaluate("buildHtmlReport(buildReportData(new Date(2026, 9, 25)))");
      assert.deepEqual(step(add("戊")), [[5, 4, 1, null, null], null]);
      assert.deepEqual(step('applyTableStep({ kind: "deleteRows", rows: [4] })'), [[4, 4, null, null, null], null]);
      // Nothing changed after all: the report without changes, to the letter.
      assert.equal(page.evaluate("buildHtmlReport(buildReportData(new Date(2026, 9, 25)))"), plain);
      assert.deepEqual(step('applyTableStep({ kind: "deleteRows", rows: [1] })'), [[3, 4, null, 1, null], leftOut]);
      // While changes wait the report is of the last check: a row added since is in none of its figures.
      if (waits) {
        page.evaluate(add("等"));
        assert.deepEqual(reportRows(page), [[3, 4, null, 1, null], leftOut]);
        page.evaluate("undoTableStep()");
      }
      assert.deepEqual(step(`${add("己")}; ${add("庚")}`), [[5, 4, 2, 1, null], leftOut]);
      // A total added and kept is not counted.
      page.evaluate('addDataRows(1, [{ index: countTableRows(), field: "品名", value: "合计" }, { index: countTableRows(), field: "数量", value: "18" }])');
      step("");
      page.evaluate('keepPlaces("suspectedTotal", null)');
      assert.deepEqual(reportRows(page), [[5, 4, 3, 1, 1], both]);
    }
  }
});

test("v4.8.0 ③ scan: no page, panel, menu, bar, report or export has a number below zero for a row, and none leaves an added row out: the same rows are named as with the rows in the file", async () => {
  await withAttributes(async () => {
    for (const language of ["zh", "en"]) {
      const page = await openNamesPage(addCsv(ADD_FILE), { language });
      addAll(page, ADD_NEW);
      const imported = await openNamesPage(addCsv([...ADD_FILE, ...ADD_NEW]), { language });
      const said = await walkFieldNames(page);
      assert.deepEqual(said.filter(([, text]) => /第 新|第 [-−]|\brows? [-−]|\brow New|新 [-−]|>[-−]\d+<|^[-−]\d+,|#NaN|undefined/m.test(text.replace(/title="[^"]*"/g, ""))).slice(0, 4).map(([place, text]) => [place, text.match(/.{0,30}(?:第 新|第 [-−]|\brows? [-−]|\brow New|新 [-−]|>[-−]\d+<|#NaN|undefined).{0,30}/)?.[0]]), []);
      assert.ok(said.filter(([, text]) => /新 \d|[Nn]ew (?:row )?\d/.test(text)).length > 200);
      // The report says how many rows the file has and how many were added: those two apart, by their numbers.
      const { reports, rest } = takeReportRowCounts(said);
      const other = takeReportRowCounts(await walkFieldNames(imported));
      assert.ok(reports.length >= 2);
      assert.deepEqual([reports, other.reports], [reports.map(() => [String(ADD_FILE.length), String(ADD_NEW.length)]), other.reports.map(() => [String(ADD_FILE.length + ADD_NEW.length), null])]);
      const { places, off } = compareRowNumbers(rest, other.rest, ADD_FILE.length + 1);
      assert.ok(places > 500, String(places));
      assert.deepEqual(off.slice(0, 4), []);
    }
  });
});

test("v4.8.0 ③ paste: past the end the rows are added in the same step, blank lines at its end are not; from the row to add too; columns past the edge are still cut", async () => {
  const page = await v41hPage({ text: RANGE_TABLE, cell: [4, 0] });
  v41hPaste(page, "8\t甲\r\n9\t乙\r\n10\t丙\r\n\t\r\n\t\r\n");
  assert.deepEqual([v400Json(page, "[state.editSteps.length, state.editSteps[0].rows, state.editSteps[0].cells.length, state.rows.length, countEditChanges()]"), rangeTable(page).slice(4), pasteSaid(page)],
    [[1, [5, 6], 6, 7, 4], [["8", "甲", "50", "t"], ["9", "乙", "", ""], ["10", "丙", "", ""]], "粘贴了 3 行 × 2 列（6 格），其中 2 行加在末尾 · 撤销"]);
  page.evaluate("undoTableStep(); selectDataCell(5, 2)");
  assert.equal(sameRows(page), true);
  v41hPaste(page, "1\t2\t3\r\n");
  assert.deepEqual([rangeTable(page).at(-1), pasteSaid(page)], [["", "", "1", "2"], "粘贴了 1 行 × 2 列（2 格），其中 1 行加在末尾。超出表格的 1 列没有粘贴（这里不能加列）。 · 撤销"]);
  page.evaluate("undoTableStep(); selectDataCell(5, 0)");
  // Nothing but blank lines adds nothing.
  v41hPaste(page, "\t\r\n\t\r\n");
  assert.deepEqual([sameRows(page), page.evaluate("state.editPosition")], [true, 0]);
  // A blank line in the middle is a row.
  v41hPaste(page, "1\r\n\r\n3\r\n");
  assert.deepEqual(rangeTable(page).slice(5).map((row) => row[0]), ["1", "", "3"]);
  // 只看有问题的行 on: nothing pasted, as before.
  const view = await v41hPage({ text: "a,b\n1,x\n2,y\n3,z\n4,w\n5,v\n约6,u\n" });
  view.evaluate("toggleDataView(); selectDataCell(5, 0)");
  v41hPaste(view, "6\r\n7\r\n");
  assert.deepEqual([sameRows(view), textOf(view, "dataEditMessage")], [true, "这次粘贴会改到没显示的行。先关掉“只看有问题的行”再粘贴。"]);
});

test("v4.8.0 ③: over 100,000 rows nothing is added, typed, pasted or with the button, and it says so", async () => {
  const page = await v41hPage({ text: "a\n" + Array.from({ length: 99999 }, (_, at) => at).join("\n"), cell: [0, 0] });
  page.evaluate("shouldBatchEdits = () => true; selectDataCell(99998, 0)");
  v41hPaste(page, "1\r\n2\r\n3\r\n");
  assert.deepEqual([page.evaluate("countTableRows()"), page.evaluate("state.editSteps.length")], [99999, 0]);
  assert.match(textOf(page, "dataEditMessage"), /^最多 100,000 行，没有/);
  v41hPaste(page, "1\r\n2\r\n");
  assert.equal(page.evaluate("countTableRows()"), 100000);
  page.evaluate('setDataEditMessage("")');
  page.fire("dataAddRow", "click");
  assert.equal(textOf(page, "dataEditMessage"), "最多 100,000 行，没有加上。");
  assert.deepEqual([page.evaluate("startDataCellEdit(100000, 0)"), page.evaluate("countTableRows()")], [false, 100000]);
  switchLanguage(page, "en");
  assert.equal(textOf(page, "dataEditMessage"), "A table can have at most 100,000 rows; nothing was added.");
});

test("v4.8.0 ③: under a total the first row added says the total's figures leave it out; without one, or after the first, nothing", async () => {
  const text = "店,数\n甲,1\n乙,2\n丙,3\n合计,6\n";
  const said = (page) => textOf(page, "dataViewMessage");
  const page = await v41hPage({ text });
  addRow(page, ["丁", "4"]);
  assert.equal(said(page), "第 5 行写着合计，它的数不含新加的行。");
  switchLanguage(page, "en");
  assert.equal(said(page), "Row 5 is a total; its figures do not include the new row.");
  page.evaluate('setInterfaceLanguage("zh"); setDataViewMessage("")');
  addRow(page, ["戊", "5"]);
  assert.equal(said(page), "");
  const plain = await v41hPage({ text: "店,数\n甲,1\n乙,2\n合计,3\n丙,3\n" });
  addRow(plain, ["丁", "4"]);
  assert.equal(said(plain), "");
  // The last row deleted: the one above it counts.
  const deleted = await v41hPage({ text: text + "尾,0\n" });
  deleted.evaluate('applyTableStep({ kind: "deleteRows", rows: [4] })');
  addRow(deleted, ["丁", "4"]);
  assert.equal(said(deleted), "第 5 行写着合计，它的数不含新加的行。");
});

test("v4.8.0 ③: 跳到第 N 行 knows the file's rows only; 44 and 新 1 are not next to each other for a total", async () => {
  const page = await v41hPage({ text: "店,数\n甲,1\n乙,2\n丙,3\n丁,4\n" });
  addAll(page, [["戊", "5"], ["合计", "15"]].map((row) => row));
  const find = (text) => { page.evaluate(`dom.dataGoToRow.value = "${text}"`); page.fire("dataGoToButton", "click"); return textOf(page, "dataGoToMessage"); };
  assert.equal(find("5"), "");
  ["-1", "1", "6", "7"].forEach((text) => assert.notEqual(find(text), "", text));
  const match = v400Json(page, "state.suspectedTotals.flatMap((item) => item.matches).map((item) => [item.firstLine, item.lastLine, item.rowCount, item.contiguous])");
  assert.deepEqual(match[0], [2, -1, 5, false]);
});

test("v4.8.0 ③: a date typed in an Excel date column of an added row is a date cell, as a cell changed there", () => {
  const scope = createExcelContext();
  const buffer = buildXlsxBuffer([{ name: "S", rows: [["日", "值"], [new Date(Date.UTC(2025, 0, 2)), 1], [new Date(Date.UTC(2025, 0, 4)), 3]], formats: { A2: "yyyy-mm-dd", A3: "yyyy-mm-dd" } }]);
  importXlsxSheet(scope.context, scope.evaluate, buffer, "S");
  scope.evaluate('applyTableStep({ kind: "addRows", count: 3, cells: [{ index: 2, field: "日", value: "2025-01-05" }, { index: 3, field: "日", value: "2025-01-06" }, { index: 4, field: "日", value: "待定" }] })');
  assert.deepEqual(v400Json(scope, "[state.sourceDateCells.get(state.rows[2]), state.sourceDateCells.get(state.rows[4]) || null]"), [{ 日: true }, null]);
  assert.equal(scope.evaluate('getFieldProfile("日").typeKey'), "date");
});

test("v4.8.0 ③ waiting: on a big table rows added wait like cells; added and deleted while waiting nothing waits; checked again all is that of a table checked at once", async () => {
  const project = "[state.rows, state.profiles, state.checkupSummary, state.numericStats, countEditChanges()]";
  const steps = ['addDataRows(1, [{ index: 5, field: "a", value: "1" }, { index: 5, field: "b", value: "x" }])', 'applyTableStep({ kind: "cells", cells: [{ index: 5, field: "c", value: "约9" }] })', 'addDataRows(1, [{ index: 6, field: "a", value: "7" }])', 'applyTableStep({ kind: "deleteRows", rows: [5] })'];
  const page = await v407Open(RANGE_TABLE);
  const atOnce = await v41hPage({ text: RANGE_TABLE });
  const waiting = () => page.evaluate("countWaitingChanges()");
  assert.deepEqual(steps.map((step) => { page.evaluate(step); atOnce.evaluate(step); return waiting(); }), [1, 1, 2, 1]);
  assert.equal(page.evaluate("state.rows.length"), 5, "the checked table waits");
  page.evaluate("undoTableStep(); undoTableStep(); undoTableStep(); undoTableStep()");
  assert.deepEqual([waiting(), page.evaluate("Boolean(state.recheckPending)")], [0, false]);
  page.evaluate("redoTableStep(); redoTableStep(); redoTableStep(); redoTableStep(); recheckPendingChanges()");
  await v407Frame();
  await v407Frame();
  assert.equal(page.evaluate("Boolean(state.recheckPending)"), false);
  assert.deepEqual(v400Json(page, project), v400Json(atOnce, project));
  // Added and deleted, nothing else: nothing differs, but the row is there, gray, and the table is whole.
  const none = await v407Open(RANGE_TABLE);
  none.evaluate(`${steps[0]}; applyTableStep({ kind: "deleteRows", rows: [5] })`);
  await v407Frame();
  await v407Frame();
  assert.deepEqual(v400Json(none, "[state.rows.length, countTableRows(), countEditChanges(), Boolean(state.recheckPending)]"), [6, 6, 0, false]);
});

// ---- What still points at an added row once it is undone ----
// The row 新 1 (index 12) is there and checked; point() makes something of the page point at it; undone, that thing takes it
// as not there and nothing throws; redone, all is as it was. On a table checked at once and on one whose changes wait.
const VANISHING_TABLE = "工号,数,话\nA1,1,x\nA2,2,y\nA3,3,z\nA4,4,w\nA5,约5,v\nA6,6,u\nA7,7,t\nA8,8,s\nA9,9,r\nA10,10,q\nA11,11,p\nA12,12,o\n";
const isPast = (page, expression) => Number(page.evaluate(`(${expression})?.row ?? -1`)) >= 12;
const VANISHING = [
  ["the selected cell", "selectDataCell(12, 1)", (page) => assert.equal(isPast(page, "state.dataCell"), false)],
  ["the last selected cell", "selectDataCell(12, 1); { const at = state.dataCell; state.dataCell = null; state.dataCellLast = at; }", (page) => assert.equal(isPast(page, "state.dataCellLast"), false)],
  ["the block", "selectDataCell(9, 1); extendDataRange(12, 2)", (page) => assert.deepEqual([page.evaluate("state.dataRange"), rangeText(page)], [null, null])],
  ["the rows picked", "pressDataRow(11); pressDataRow(12, { shiftKey: true })", (page) => assert.deepEqual(v400Json(page, "listPickedDataRows()"), [])],
  ["the open menu of the row", "openDataRowMenu(12)", (page) => assert.deepEqual([page.evaluate("state.dataRowMenu"), isHidden(page, "dataRowMenu")], [null, true])],
  ["the list of 只看有问题的行", "toggleDataView()", (page) => { assert.deepEqual(v400Json(page, "state.dataView.rows"), [4]); assert.deepEqual(rowHeads(page), ["6"]); }],
  ["the jump bar's place", 'openDataJump({ cardKind: "conversion" }); stepDataJump(1)', (page) => {
    assert.deepEqual(v400Json(page, "[state.dataJump.items.map((item) => item.index), state.dataJump.position]"), [[4], 0]);
    assert.match(textOf(page, "dataJumpPosition"), /1 \/ 1|第 1/);
  }],
  ["不用改", 'keepPlaces("conversion", [{ index: 12, field: "数" }])', (page) => { page.evaluate("recheckPendingChanges()"); assert.equal(page.evaluate('countKeptPlaces("conversion")'), 0); },
    (page) => assert.deepEqual([page.evaluate('countKeptPlaces("conversion")'), v400Json(page, 'state.checkupSummary.kinds.find((kind) => kind.kind === "conversion").cells.map((cell) => cell.index)')], [1, [4]])],
  ["不用改 on a total", 'keepPlaces("suspectedTotal", null)', (page) => { page.evaluate("recheckPendingChanges()"); assert.deepEqual(v400Json(page, "state.keptTotals"), []); },
    (page) => assert.deepEqual(v400Json(page, "[state.keptTotals, getIncludedRows().length]"), [[12], 12]), ["合计", "73", ""]],
  ["the change list's undone step", "toggleDataChangeList(true)", (page) => assert.match(page.elements.get("dataChangeItems").innerHTML, /class="is-undone"><button[^>]*>加了 1 行（新 1）/)],
  ["a change that waits", 'shouldBatchEdits = () => true; applyTableStep({ kind: "cells", cells: [{ index: 12, field: "话", value: "改" }, { index: 0, field: "话", value: "改" }] })', (page) => {
    page.evaluate("undoTableStep(); recheckPendingChanges()");
    assert.deepEqual(v400Json(page, "[Boolean(state.recheckPending), state.rows.length, countWaitingChanges()]"), [false, 12, 0]);
  }, null]
];
for (const [name, point, undone, redone, row = ["A13", "约13", "待补"]] of VANISHING) {
  test(`v4.8.0 ③ undone, the added row is taken as not there: ${name}`, async () => {
    for (const waits of [false, true]) {
      const page = await v41hPage({ text: VANISHING_TABLE });
      page.evaluate(`shouldBatchEdits = () => ${waits}`);
      page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "话", value: "先改的" }] })');
      addRow(page, row);
      page.evaluate("recheckPendingChanges(); globalThis.__lineCell = getDataLineCell; getDataLineCell = (index) => __lineCell(index) || { getBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }), focus() {}, classList: { toggle() {} } }");
      page.evaluate(point);
      page.evaluate("undoTableStep()");
      undone(page);
      // Drawn again, in the other language, checked, every module: nothing reads the row.
      page.evaluate('setInterfaceLanguage("en"); rerenderForLanguage(); recheckPendingChanges(); MODULE_IDS.forEach((id) => showModule(id)); setInterfaceLanguage("zh"); rerenderForLanguage()');
      assert.deepEqual([page.evaluate("state.rows.length"), page.evaluate("state.rows.length === state.baseRows.length")], [12, true]);
      page.evaluate("while (state.editPosition < state.editSteps.length) redoTableStep(); recheckPendingChanges()");
      assert.equal(page.evaluate("state.rows[12].工号"), row[0]);
      assert.equal(page.evaluate("state.rows.length"), 13);
      if (redone) redone(page);
    }
  });
}

// The table's box with five rows seen under the head, rows of 42 px; the rows on the page drawn have places.
const measureTable = (page) => {
  page.evaluate(`(() => {
    const wrap = dom.dataTableWrap;
    Object.assign(wrap, { scrollTop: 0, clientTop: 1, clientHeight: 41 + 5 * 42, getBoundingClientRect: () => ({ top: 100 }) });
    globalThis.__pageScrolls = 0;
    const topOf = (at) => 100 + 1 + 41 + at * 42 - wrap.scrollTop;
    dom.dataTable.querySelector = (selector) => {
      const row = /data-row="(\\d+)"/.exec(selector)?.[1];
      const at = [...dom.dataTable.innerHTML.matchAll(/<td data-row="(\\d+)" data-col="0"/g)].findIndex((match) => match[1] === row);
      if (row === undefined || at < 0) return null;
      return { classList: { add() {}, remove() {} }, append() {}, style: {}, closest: () => null, getBoundingClientRect: () => ({ top: topOf(at), bottom: topOf(at) + 42 }),
        scrollIntoView() { __pageScrolls += 1; wrap.scrollTop = Math.max(Math.min(wrap.scrollTop, at * 42), (at - 4) * 42); } };
    };
    // The rows seen whole: their numbers in the table.
    globalThis.__seen = () => [...dom.dataTable.innerHTML.matchAll(/<td data-row="(\\d+)" data-col="0"/g)].map((match) => Number(match[1])).filter((_, at) => topOf(at) >= 142 && topOf(at) + 42 <= 100 + 1 + wrap.clientHeight);
  })()`);
  return () => v400Json(page, "[__seen()[0], __seen().at(-1)]");
};
const TEN_ROWS = "a,b\n" + Array.from({ length: 10 }, (_, at) => `${at},x${at}`).join("\n");

test("v4.8.0 ⑤ in view: with the selected cell in the last row the row to add under it is seen too, by the keys and after a row is typed; a press of the mouse moves nothing", async () => {
  const page = await v41hPage({ text: TEN_ROWS, cell: [8, 0] });
  const seen = measureTable(page);
  page.evaluate("selectDataCell(8, 0)");
  assert.deepEqual(seen(), [4, 8]);
  rangeKey(page, "ArrowDown");
  assert.deepEqual([seen(), cellAt(page)], [[6, 10], [9, 0]]);
  // Tab into the row.
  page.evaluate("dom.dataTableWrap.scrollTop = 0; selectDataCell(8, 1)");
  rangeKey(page, "Tab");
  assert.deepEqual([seen(), cellAt(page)], [[6, 10], [9, 0]]);
  // Enter after a change, into the last row.
  page.evaluate("dom.dataTableWrap.scrollTop = 0; selectDataCell(8, 1); startDataCellEdit(8, 1)");
  typeInCell(page, "改", "Enter");
  assert.deepEqual([seen(), cellAt(page)], [[6, 10], [9, 1]]);
  // A row typed in the row to add: Tab stays in it, now the last, and the next row to add is seen.
  page.evaluate("selectDataCell(10, 0); startDataCellEdit(10, 0)");
  typeInCell(page, "10", "Tab");
  assert.deepEqual([seen(), cellAt(page), page.evaluate("state.rows.length")], [[7, 11], [10, 1], 11]);
  // Pressed with the mouse the table stays under the pointer: the second press of a double click is on the same row.
  const press = (type, row) => page.evaluate(`${type}({ button: 0, clientX: 0, clientY: 0, preventDefault() {}, target: { closest: (selector) => (selector === "td[data-row]" ? { dataset: { row: "${row}", col: "0" } } : null) } })`);
  page.evaluate("undoTableStep(); selectDataCell(8, 0); dom.dataTableWrap.scrollTop = 5 * 42");
  press("handleDataTablePointerDown", 9);
  assert.deepEqual([seen(), cellAt(page)], [[5, 9], [9, 0]]);
  press("handleDataTableDoubleClick", 9);
  assert.deepEqual([seen(), page.evaluate("state.dataCellEdit.row")], [[5, 9], 9]);
  // Other rows, and a table without the row to add: nothing more than the cell.
  page.evaluate('cancelDataCellEdit(); dom.dataTableWrap.scrollTop = 0; selectDataCell(5, 0)');
  assert.deepEqual(seen(), [1, 5]);
  page.evaluate("isDataAddRowOffered = () => false; selectDataCell(9, 0)");
  assert.deepEqual(seen(), [5, 9]);
});

test("v4.8.0 ⑤ in view: after a paste past the end the last row added is seen when it is on the selected cell's page, the cell as it was; only the table's box scrolls for it", async () => {
  const page = await v41hPage({ text: TEN_ROWS, cell: [9, 0] });
  const seen = measureTable(page);
  page.evaluate("selectDataCell(9, 0); __pageScrolls = 0");
  v41hPaste(page, "1\t甲\r\n2\t乙\r\n3\t丙\r\n");
  assert.deepEqual([seen(), cellAt(page), page.evaluate("state.rows.length"), page.evaluate("__pageScrolls")], [[7, 11], [9, 0], 12, 1]);
  // One row, pasted in the row to add: the next row to add as well.
  page.evaluate("selectDataCell(12, 0)");
  v41hPaste(page, "4\t丁\r\n");
  assert.deepEqual([seen(), cellAt(page)], [[9, 13], [12, 0]]);
  // A paste that adds nothing scrolls nothing.
  page.evaluate("selectDataCell(4, 0); dom.dataTableWrap.scrollTop = 0");
  v41hPaste(page, "1\t甲\r\n2\t乙\r\n");
  assert.deepEqual(seen(), [0, 4]);
  // The last row on another page: the page of the selected cell stays.
  const long = await v41hPage({ text: "a,b\n" + Array.from({ length: 99 }, (_, at) => `${at},x${at}`).join("\n"), cell: [98, 0] });
  const seenLong = measureTable(long);
  long.evaluate("selectDataCell(98, 0)");
  v41hPaste(long, "1\t甲\r\n2\t乙\r\n3\t丙\r\n");
  assert.deepEqual([long.evaluate("state.dataPage"), seenLong().at(-1), cellAt(long)], [2, 99, [98, 0]]);
});

test("v4.8.0 ⑤ style: of 怎么操作 only the English item of a block, four lines, is three rows of the table high; not on a touch screen, whose third item is another, nor in the sheet", async () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(css, /\n\.data-how-to:not\(\.is-sheet\):lang\(en\) \.data-how-to-items > div:nth-child\(3\):nth-last-child\(9\) \{\n  height: 126px;\n\}/);
  const page = await v41hPage({ text: RANGE_TABLE });
  switchLanguage(page, "en");
  assert.deepEqual(v400Json(page, "[listDataHowTo()[2][0], listDataHowTo().length, listDataHowTo({ touch: true }).length]"), ["Drag, or hold Shift and click", 11, 4]);
});

test("v4.8.0 ③ style: the row to add is not printed", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const print = css.slice(css.indexOf("@media print {"));
  assert.match(print, /\n  \.data-table tr\.is-add-row \{\n    display: none;\n  \}/);
});

// ---- Copying, and the keys of Excel (v4.8.1) ----
// Ctrl + C: what the browser puts on the clipboard, by type.
const copyKey = (page) => {
  const put = {};
  page.fire("dataCellInput", "copy", { clipboardData: { setData: (type, value) => { put[type] = value; } }, preventDefault() {} });
  return put;
};
// The moving frame's cells [top, left, bottom, right], or null: not shown.
const copyBox = (page) => v400Json(page, "(() => { const at = readDataCopyPlace(); return at && [at.top, at.left, at.bottom, at.right]; })()");
const typeOver = (page, text, key, more = {}) => {
  page.evaluate(`takeDataCellInput(${JSON.stringify(text)})`);
  page.fire("dataCellEditor", "keydown", { key, preventDefault() {}, ...more });
};
const blockAt = (page) => v400Json(page, "[state.dataCell && [state.dataCell.row, state.dataCell.col], state.dataRange && [state.dataRange.row, state.dataRange.col]]");

test("v4.8.1 copy: the cells copied have a frame, one cell too; choosing others, a page and the language leave it; it goes with Esc, before the block does", async () => {
  const page = await rangePage();
  assert.equal(copyBox(page), null);
  copyKey(page);
  assert.deepEqual([copyBox(page), rangeText(page), rangeButtons(page)], [[1, 1, 3, 1], "复制了 3 行 × 1 列", ["Fill", "Copy", "Clear"]]);
  page.evaluate("selectDataCell(4, 3)");
  switchLanguage(page, "en");
  assert.deepEqual(copyBox(page), [1, 1, 3, 1]);
  switchLanguage(page, "zh");
  page.evaluate("extendDataRange(3, 2)");
  rangeKey(page, "Escape");
  assert.deepEqual([copyBox(page), blockAt(page)], [null, [[4, 3], [3, 2]]]);
  rangeKey(page, "Escape");
  assert.deepEqual(blockAt(page), [[4, 3], null]);
  copyKey(page);
  assert.deepEqual(copyBox(page), [4, 3, 4, 3]);
  rangeKey(page, "Escape");
  assert.deepEqual([copyBox(page), blockAt(page)], [null, [[4, 3], null]]);
  rangeKey(page, "Escape");
  assert.equal(page.evaluate("state.dataCell"), null);
});

test("v4.8.1 copy: the frame stays while its copy is pasted elsewhere, and goes when a paste changes a cell of it, another text is pasted, anything else changes, or something else is copied", async () => {
  const start = async () => { const page = await rangePage([0, 0], [1, 1]); return { page, text: copyKey(page)["text/plain"] }; };
  const { page, text } = await start();
  for (const at of ["2, 0", "2, 2"]) {
    page.evaluate(`selectDataCell(${at})`);
    v41hPaste(page, text);
    assert.deepEqual(copyBox(page), [0, 0, 1, 1], at);
  }
  // One cell on a block, and rows past the end.
  page.evaluate("selectDataCell(0, 3)");
  const one = copyKey(page)["text/plain"];
  page.evaluate("selectDataCell(3, 0); extendDataRange(4, 1)");
  v41hPaste(page, one);
  assert.deepEqual(copyBox(page), [0, 3, 0, 3]);
  page.evaluate("selectDataCell(5, 0)");
  v41hPaste(page, one);
  assert.deepEqual([copyBox(page), page.evaluate("countTableRows()")], [[0, 3, 0, 3], 6]);
  const ends = {
    "on itself": (at) => { at.page.evaluate("selectDataCell(1, 1)"); v41hPaste(at.page, at.text); },
    "another text": (at) => { at.page.evaluate("selectDataCell(3, 0)"); v41hPaste(at.page, "别的"); },
    typed: (at) => { at.page.evaluate("selectDataCell(4, 0)"); typeOver(at.page, "9", "Enter"); },
    cleared: (at) => { at.page.evaluate("selectDataCell(4, 0)"); rangeKey(at.page, "Delete"); },
    undo: (at) => { at.page.evaluate("selectDataCell(3, 0)"); v41hPaste(at.page, at.text); at.page.evaluate("moveDataStep(-1)"); },
    renamed: (at) => rename(at.page, "d", "e"),
    "copied elsewhere": (at) => at.page.evaluate("handleOtherCopy({ defaultPrevented: false })"),
    "another file": (at) => at.page.evaluate("resetAnalysisState()")
  };
  for (const [name, end] of Object.entries(ends)) {
    const at = await start();
    assert.deepEqual(copyBox(at.page), [0, 0, 1, 1], name);
    end(at);
    assert.equal(copyBox(at.page), null, name);
  }
  // Both a copy and a cut anywhere on the page are told to it.
  assert.ok(repoFile("script.js").includes('["copy", "cut"].forEach((type) => window.addEventListener(type, handleOtherCopy));'));
  // A text typed and given up, and a copy of the table's own, take nothing away.
  const at = await start();
  at.page.evaluate("selectDataCell(4, 0)");
  typeOver(at.page, "9", "Escape");
  at.page.evaluate("handleOtherCopy({ defaultPrevented: true })");
  assert.deepEqual(copyBox(at.page), [0, 0, 1, 1]);
});

test("v4.8.1 copy: both frames are out of the way before the cells are measured, so a frame left where the rows were longer moves none", async () => {
  const page = await rangePage();
  copyKey(page);
  page.evaluate(`globalThis.__seen = [];
    for (const box of [dom.dataRangeBox, dom.dataCopyBox]) { box.style = { left: "9px", top: "900px", width: "9px", height: "90px" }; box.classList.toggle("hidden", false); }
    const cell = { getBoundingClientRect() { __seen.push([dom.dataRangeBox, dom.dataCopyBox].map(({ style }) => [style.left, style.top, style.width, style.height].join())); return { left: 10, top: 20, right: 40, bottom: 60 }; } };
    listDataRangeEdge = () => ({ first: cell, last: cell, up: false, down: false });
    dom.dataTableWrap.getBoundingClientRect = () => ({ left: 0, top: 0 });
    Object.assign(dom.dataTableWrap, { clientLeft: 0, clientTop: 0, scrollLeft: 0, scrollTop: 0 });
    placeDataRange()`);
  const [first, , second] = v400Json(page, "__seen");
  assert.deepEqual([first, second], [["0,0,0,0", "0,0,0,0"], ["10px,20px,30px,40px", "0,0,0,0"]]);
  assert.deepEqual(v400Json(page, "[dom.dataCopyBox.style.left, dom.dataCopyBox.style.height]"), ["10px", "40px"]);
});

test("v4.8.1 copy: the frame of another list of rows is gone, and over two pages it is open where it goes on", async () => {
  const page = await v41hPage({ text: "a,b\n1,N/A\n2,x\n3,N/A\n", cell: [0, 0] });
  copyKey(page);
  page.fire("dataOnlyProblems", "click");
  assert.equal(copyBox(page), null);
  const long = await v41hPage({ text: `a,b\n${Array.from({ length: 120 }, (_, index) => `${index},t${index}`).join("\n")}\n`, cell: [48, 1] });
  long.evaluate("extendDataRange(52, 1)");
  copyKey(long);
  const edge = () => v400Json(long, "(() => { const edge = listDataRangeEdge(readDataCopyPlace()); return edge && [edge.first.id, edge.last.id, edge.up, edge.down]; })()");
  long.evaluate("selectDataCell(60, 0)");
  assert.deepEqual(edge(), ["50:1", "52:1", true, false]);
  long.fire("dataPrevPage", "click");
  assert.deepEqual(edge(), ["48:1", "49:1", false, true]);
  long.fire("dataLastPage", "click");
  assert.deepEqual([edge(), isHidden(long, "dataCopyBox")], [null, true]);
});

test("v4.8.1 copy: only when Excel would change a cell the clipboard has a table too, in which that cell, and its column when it is no number or date column, is text", async () => {
  const text = '工号,数量,日期,说明\n007,5,2024-02-03,=1+1\n12,1234567890123456789,2026/1/28,"  <b> "\n100,¥8,2024-02-05,"一\n二"\n101,7,2024-02-06,\n';
  const page = await v41hPage({ text, cell: [0, 0] });
  assert.deepEqual(v400Json(page, "state.fields.map((field) => getFieldProfile(field).typeKey)").slice(1, 3), ["numeric", "date"]);
  page.evaluate("extendDataRange(3, 3)");
  const put = copyKey(page);
  assert.equal(put["text/plain"], '007\t5\t2024-02-03\t=1+1\r\n12\t1234567890123456789\t2026/1/28\t  <b> \r\n100\t¥8\t2024-02-05\t"一\n二"\r\n101\t7\t2024-02-06\t');
  const cells = [...put["text/html"].matchAll(/<td( style='mso-number-format:"\\@"')?>(.*?)<\/td>/g)].map(([, isText, html]) => [Boolean(isText), html]);
  assert.deepEqual(cells, [
    [true, "007"], [false, "5"], [false, "2024-02-03"], [true, "=1+1"],
    [true, "12"], [true, "1234567890123456789"], [false, "2026/1/28"], [true, '<span style="mso-spacerun:yes">&nbsp;&nbsp;</span>&lt;b&gt;<span style="mso-spacerun:yes">&nbsp;</span>'],
    [true, "100"], [false, "¥8"], [false, "2024-02-05"], [true, '一<br style="mso-data-placement:same-cell">二'],
    [true, "101"], [false, "7"], [false, "2024-02-06"], [false, ""]
  ]);
  // Nothing Excel would change: the text alone, as before. One cell as well.
  page.evaluate("selectDataCell(2, 1); extendDataRange(3, 2)");
  assert.deepEqual(Object.keys(copyKey(page)), ["text/plain"]);
  page.evaluate("selectDataCell(3, 1)");
  assert.deepEqual(Object.keys(copyKey(page)), ["text/plain"]);
  page.evaluate("selectDataCell(0, 0)");
  assert.deepEqual(Object.keys(copyKey(page)), ["text/plain", "text/html"]);
});

test("v4.8.1 copy: which texts Excel would change, by how the column is read", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  const changed = (type, texts) => texts.filter((text) => page.evaluate(`isChangedByExcel(${JSON.stringify(text)}, "${type}")`));
  const always = ["007", "-05", "02088886666", "110101202001010018", "900260471830513777", "=1+1", "@cmd", "+abc"];
  const text = ["+86 138", "1-2", "3/4", "3E5", "1.10", "+86", "(5)", "MAR1", "Sep-7"];
  const never = ["", "0", "0.5", "123456789012345", "-35.5", "¥180", "95%", "-", "--", "2024-02-03", "2026/1/28", "SO-1001", "北京", "1.5kg", "13800000001", "abc", "decide"];
  for (const type of ["id", "category", "ignore"]) assert.deepEqual(changed(type, [...always, ...text, ...never]), [...always, ...text], type);
  for (const type of ["numeric", "date"]) assert.deepEqual(changed(type, [...always, ...text, ...never]), always, type);
});

test("v4.8.1 copy: 复制 goes through the browser's copy event, the same clipboard as the keys; without it the text alone; refused, it says so and the buttons stay", async () => {
  const page = await rangePage([0, 0], [1, 0]);
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "a", value: "007" }] }); extendDataRange(1, 0); globalThis.__put = {}; document.execCommand = () => { handleDataCellCopy({ clipboardData: { setData(type, value) { __put[type] = value; } }, preventDefault() {} }); return true; }');
  assert.equal(await page.evaluate("copyDataRange()"), true);
  assert.deepEqual([v400Json(page, "Object.keys(__put)"), rangeText(page), rangeButtons(page)], [["text/plain", "text/html"], "复制了 2 行 × 1 列", ["Fill", "Copy", "Clear"]]);
  page.evaluate("document.execCommand = () => false; window.navigator = window.navigator || {}; window.navigator.clipboard = { writeText: () => Promise.reject(new Error('no')) }");
  assert.equal(await page.evaluate("copyDataRange()"), false);
  assert.deepEqual([rangeText(page), rangeButtons(page)], ["没有复制成，请按 Ctrl + C。", ["Fill", "Copy", "Clear"]]);
});

test("v4.8.1 paste: what was pasted is chosen; on a block that is a whole number of the copy it goes in as often as it fits, else once", async () => {
  const page = await v41hPage({ text: RANGE_TABLE, cell: [1, 1] });
  v41hPaste(page, "A\tB\r\nC\tD");
  assert.deepEqual(blockAt(page), [[1, 1], [2, 2]]);
  page.evaluate("undoTableStep(); selectDataCell(4, 3); extendDataRange(1, 0)");
  v41hPaste(page, "A\tB");
  assert.deepEqual([rangeTable(page).map((row) => row.join("")), blockAt(page), page.evaluate("state.editPosition")], [["1x10p", "ABAB", "ABAB", "ABAB", "ABAB"], [[1, 0], [4, 3]], 1]);
  page.evaluate("undoTableStep(); selectDataCell(1, 0); extendDataRange(3, 1)");
  v41hPaste(page, "A\tB\r\nC\tD");
  assert.deepEqual([rangeTable(page, '["a", "b"]').map((row) => row.join("")), blockAt(page)], [["1x", "AB", "CD", "4w", "5v"], [[1, 0], [2, 1]]]);
  // Past the end: the rows added are chosen too.
  page.evaluate("undoTableStep(); selectDataCell(4, 0)");
  v41hPaste(page, "6\r\n7\r\n8");
  assert.deepEqual([blockAt(page), page.evaluate("countTableRows()")], [[[4, 0], [6, 0]], 7]);
  // 只看有问题的行: over rows that are not listed it goes in once, as before.
  const view = await v41hPage({ text: "a,b,c\n1,N/A,p\n2,x,q\n3,N/A,r\n4,N/A,s\n", cell: [0, 0] });
  view.fire("dataOnlyProblems", "click");
  view.evaluate("selectDataCell(0, 0); extendDataRange(3, 2)");
  v41hPaste(view, "A\tB\tC");
  assert.deepEqual(rangeTable(view).map((row) => row.join("")), ["ABC", "2xq", "3N/Ar", "4N/As"]);
});

test("v4.8.1 keys: a text typed over a cell is kept by an arrow, which goes on; in a text opened to be changed, or after F2 or a press in it, the arrows are the text's own; not while an input method composes", async () => {
  for (const [key, to] of [["ArrowDown", [2, 1]], ["ArrowUp", [0, 1]], ["ArrowLeft", [1, 0]], ["ArrowRight", [1, 2]]]) {
    const page = await v41hPage({ text: RANGE_TABLE });
    typeOver(page, "新", key);
    assert.deepEqual([rangeTable(page)[1][1], blockAt(page)[0], page.evaluate("state.dataCellEdit")], ["新", to, null], key);
  }
  const page = await v41hPage({ text: RANGE_TABLE });
  const arrow = (more = {}) => { page.fire("dataCellEditor", "keydown", { key: "ArrowDown", preventDefault() {}, ...more }); return page.evaluate("Boolean(state.dataCellEdit)"); };
  rangeKey(page, "F2");
  assert.equal(arrow(), true);
  page.evaluate('cancelDataCellEdit(); takeDataCellInput("新")');
  assert.deepEqual([arrow({ isComposing: true }), arrow({ shiftKey: true })], [true, true]);
  page.fire("dataCellEditor", "keydown", { key: "F2", preventDefault() {} });
  assert.equal(arrow(), true);
  page.fire("dataCellEditor", "keydown", { key: "F2", preventDefault() {} });
  page.evaluate('handleDataTablePointerDown({ button: 0, target: { closest: (selector) => (selector.includes("#dataCellEditor") ? {} : null) } })');
  assert.deepEqual([arrow(), page.evaluate("state.editSteps.length")], [true, 0]);
});

test("v4.8.1 keys: Shift + Enter keeps the text and goes up, Ctrl + Enter stays; Enter after Tabs goes under the cell they began at, a step aside ends that", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  typeOver(page, "上", "Enter", { shiftKey: true });
  assert.deepEqual([rangeTable(page)[1][1], blockAt(page)[0]], ["上", [0, 1]]);
  typeOver(page, "留", "Enter", { ctrlKey: true });
  assert.deepEqual([rangeTable(page)[0][1], blockAt(page)[0]], ["留", [0, 1]]);
  typeOver(page, "一", "Tab");
  typeOver(page, "2", "Tab");
  typeOver(page, "三", "Enter");
  assert.deepEqual([rangeTable(page)[0].join(), blockAt(page)[0]], ["1,一,2,三", [1, 1]]);
  rangeKey(page, "Tab");
  rangeKey(page, "ArrowDown");
  typeOver(page, "7", "Enter");
  assert.deepEqual(blockAt(page)[0], [3, 2]);
  // On a block too: only Ctrl + Enter is the whole block's.
  page.evaluate("selectDataCell(3, 1); extendDataRange(4, 2)");
  typeOver(page, "块", "Enter", { shiftKey: true });
  assert.deepEqual([rangeTable(page).slice(3).map((row) => row[1]), blockAt(page)], [["块", "v"], [[2, 1], null]]);
  // Rows added one after the other.
  page.evaluate("selectDataCell(5, 0)");
  for (const line of [["6", "甲"], ["7", "乙"]]) { typeOver(page, line[0], "Tab"); typeOver(page, line[1], "Enter"); }
  assert.deepEqual([rangeTable(page).slice(5).map((row) => row.slice(0, 2).join()), blockAt(page)[0]], [["6,甲", "7,乙"], [7, 0]]);
});

test("v4.8.1 keys: Ctrl + an arrow to the edge of the filled cells, Home and End the row's, with Ctrl the table's, PageDown what is seen; with Shift the block goes there; Ctrl + A all; not on a touch screen", async () => {
  const page = await v41hPage({ text: "a,b,c\n1,x,\n2,y,\n3,,z\n4,,\n5,w,\n6,v,q\n", cell: [0, 1] });
  const go = (key, more = {}) => { rangeKey(page, key, more); return blockAt(page); };
  const ctrl = { ctrlKey: true };
  assert.deepEqual([go("ArrowDown", ctrl)[0], go("ArrowDown", ctrl)[0], go("ArrowDown", ctrl)[0], go("ArrowDown", ctrl)[0]], [[1, 1], [4, 1], [5, 1], [5, 1]]);
  assert.deepEqual([go("ArrowUp", ctrl)[0], go("ArrowUp", ctrl)[0], go("ArrowUp", ctrl)[0]], [[4, 1], [1, 1], [0, 1]]);
  assert.deepEqual([go("ArrowRight", ctrl)[0], go("ArrowLeft", ctrl)[0], go("ArrowLeft", ctrl)[0]], [[0, 2], [0, 1], [0, 0]]);
  assert.deepEqual([go("End")[0], go("Home")[0], go("End", ctrl)[0], go("Home", ctrl)[0]], [[0, 2], [0, 0], [5, 2], [0, 0]]);
  assert.deepEqual([go("ArrowDown", { metaKey: true, shiftKey: true }), go("End", { shiftKey: true })], [[[0, 0], [5, 0]], [[0, 0], [5, 2]]]);
  page.evaluate("selectDataCell(3, 1); getDataCellsFrame = () => ({ top: 0, bottom: 4 * 42, left: 0, right: 9 })");
  assert.deepEqual([go("PageUp")[0], go("PageDown", { shiftKey: true })], [[0, 1], [[0, 1], [3, 1]]]);
  assert.deepEqual([go("a", ctrl), rangeText(page), page.evaluate("state.editSteps.length")], [[[0, 0], [5, 2]], "选了 6 行 × 3 列", 0]);
  page.evaluate("selectDataCell(1, 1); isWindowMatching = (query) => query === TOUCH_QUERY");
  assert.deepEqual(go("End", { ctrlKey: true, shiftKey: true }), [[1, 1], null]);
  // 只看有问题的行: only the rows shown.
  const view = await v41hPage({ text: "a,b\n1,N/A\n2,x\n3,N/A\n4,y\n5,N/A\n6,z\n", cell: [0, 0] });
  view.fire("dataOnlyProblems", "click");
  view.evaluate("selectDataCell(0, 0)");
  rangeKey(view, "ArrowDown", { ctrlKey: true, shiftKey: true });
  assert.deepEqual([blockAt(view), rangeText(view)], [[[0, 0], [4, 0]], "选了 3 行 × 1 列"]);
});

test("v4.8.1 keys: while an input method composes, none of the far keys, Ctrl + A, Ctrl + D and Ctrl + arrow is taken", async () => {
  const page = await v41hPage({ text: RANGE_TABLE, cell: [2, 1] });
  const keys = [["ArrowDown", { ctrlKey: true }], ["ArrowRight", { ctrlKey: true, shiftKey: true }], ["Home"], ["End", { shiftKey: true }], ["PageDown"], ["a", { ctrlKey: true }], ["d", { ctrlKey: true }]];
  for (const [key, more] of keys) {
    for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
      let stopped = false;
      page.fire("dataCellInput", "keydown", { key, preventDefault() { stopped = true; }, ...more, ...composing });
      assert.deepEqual([stopped, blockAt(page), page.evaluate("state.editSteps.length")], [false, [[2, 1], null], 0], key);
    }
  }
});

test("v4.8.1 keys: Ctrl + D gives the block's first row that is not deleted to the others, one cell what is above it; one step, said in the row; nothing above, nothing done", async () => {
  const page = await rangePage([1, 1], [3, 2]);
  rangeKey(page, "d", { ctrlKey: true });
  assert.deepEqual([rangeTable(page).map((row) => row.slice(1, 3).join()), rangeText(page), rangeButtons(page), page.evaluate("state.editSteps.length")], [["x,10", "y,20", "y,20", "y,20", "v,50"], "照最上面一行往下填了 4 格", ["Undo"], 1]);
  switchLanguage(page, "en");
  assert.equal(rangeText(page), "Filled 4 cells from the row on top");
  switchLanguage(page, "zh");
  page.evaluate('undoTableStep(); applyTableStep({ kind: "deleteRows", rows: [1, 3] }); selectDataCell(1, 1); extendDataRange(4, 1)');
  rangeKey(page, "d", { ctrlKey: true });
  assert.deepEqual(rangeTable(page).map((row) => row[1]), ["x", "y", "z", "w", "z"]);
  page.evaluate("selectDataCell(2, 0)");
  rangeKey(page, "d", { ctrlKey: true });
  assert.deepEqual(rangeTable(page).map((row) => row[0]), ["1", "2", "1", "4", "5"]);
  const steps = page.evaluate("state.editSteps.length");
  for (const at of ["0, 0", "1, 0", "5, 0"]) { page.evaluate(`selectDataCell(${at})`); rangeKey(page, "d", { ctrlKey: true }); }
  assert.equal(page.evaluate("state.editSteps.length"), steps);
  page.evaluate('judgeStepSize = () => "ask"; selectDataCell(0, 0); extendDataRange(4, 0)');
  rangeKey(page, "d", { ctrlKey: true });
  assert.deepEqual([rangeText(page), page.evaluate("state.editSteps.length")], ["要填 2 格，太多了，请少选一些。", steps]);
});

test("v4.8.1 sums: under a block its numbers' sum, average and count, of number columns of one unit, without deleted rows; none for texts, percents, two units or one number", async () => {
  const page = await v41hPage({ text: "名,金额,重量,折扣,数\n甲,¥10,1kg,90%,1\n乙,¥20,2kg,80%,2\n丙,待定,3kg,70%,3\n丁,¥40,4kg,60%,4\n戊,¥50,5kg,50%,5\n己,¥60,6kg,40%,6\n", cell: [0, 1] });
  const sums = (from, to) => { page.evaluate(`selectDataCell(${from}); extendDataRange(${to})`); return textOf(page, "dataRangeSums"); };
  assert.equal(sums("0, 1", "3, 1"), "求和 70 · 平均 23.33 · 3 个数");
  assert.equal(sums("0, 0", "3, 1"), "求和 70 · 平均 23.33 · 3 个数");
  assert.deepEqual([sums("0, 0", "3, 0"), sums("0, 1", "3, 2"), sums("0, 3", "3, 3"), sums("1, 1", "2, 1")], ["", "", "", ""]);
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [1] })');
  assert.equal(sums("0, 4", "3, 4"), "求和 8 · 平均 2.67 · 3 个数");
  switchLanguage(page, "en");
  assert.equal(sums("0, 4", "3, 4"), "Sum 8 · Average 2.67 · 3 numbers");
  page.evaluate("selectDataCell(0, 4)");
  assert.equal(textOf(page, "dataRangeSums"), "");
  // Columns side by side: only of one currency; a column with some signs left out is of that currency still.
  const money = await v41hPage({ text: "名,数量,人民币,也是人民币,美元\n甲,1,¥10,￥1,$5\n乙,,¥20,2,$6\n丙,,¥30,¥3,$7\n丁,4,,¥4,$8\n", cell: [0, 1] });
  const columns = (from, to, top = 0, bottom = 3) => { money.evaluate(`selectDataCell(${top}, ${from}); extendDataRange(${bottom}, ${to})`); return textOf(money, "dataRangeSums"); };
  assert.deepEqual([columns(1, 2), columns(3, 4), columns(1, 4)], ["", "", ""]);
  assert.deepEqual([columns(2, 3), columns(4, 4), columns(2, 2)], ["求和 70 · 平均 10 · 7 个数", "求和 26 · 平均 6.5 · 4 个数", "求和 60 · 平均 20 · 3 个数"]);
  // A column with no number in the block has no say.
  assert.deepEqual([columns(2, 3, 0, 1), columns(1, 2, 1, 2)], ["求和 33 · 平均 8.25 · 4 个数", "求和 50 · 平均 25 · 2 个数"]);
});

test("v4.8.1 small: a block that cannot change keeps what is typed at Ctrl + Enter and says why; a blank pasted or typed on a block is 清空; with every column removed ＋ 加一行 is gray", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [1, 2] }); selectDataCell(1, 1); extendDataRange(2, 1); takeDataCellInput("字")');
  assert.equal(rangeText(page), "Enter 只改这一格；选中的格都在删掉的行或去掉的列里，不能一起填");
  page.fire("dataCellEditor", "keydown", { key: "Enter", ctrlKey: true, preventDefault() {} });
  assert.deepEqual(v400Json(page, "[Boolean(state.dataCellEdit), dom.dataCellEditor.value, state.editSteps.length]"), [true, "字", 1]);
  page.evaluate("cancelDataCellEdit(); undoTableStep(); selectDataCell(1, 1); extendDataRange(2, 2)");
  v41hPaste(page, "\r\n");
  assert.equal(rangeText(page), "清空了 4 格");
  page.evaluate("undoTableStep(); selectDataCell(1, 1); extendDataRange(2, 2)");
  rangeKey(page, "F2");
  page.elements.get("dataCellEditor").value = "";
  page.fire("dataCellEditor", "keydown", { key: "Enter", ctrlKey: true, preventDefault() {} });
  assert.equal(rangeText(page), "清空了 4 格");
  assert.equal(page.elements.get("dataAddRow").disabled, false);
  page.evaluate('state.fields.forEach((field) => applyTableStep({ kind: "dropField", field })); renderDataArea()');
  assert.equal(page.elements.get("dataAddRow").disabled, true);
  page.evaluate("undoTableStep(); renderDataArea()");
  assert.equal(page.elements.get("dataAddRow").disabled, false);
});

test("v4.8.1 small: a row number keeps the focus over a draw; the right button on a row number or a column name opens its menu, in a box the browser's; Ctrl + S opens 导出 only with a table on the page", async () => {
  const page = await v41hPage({ text: RANGE_TABLE });
  page.evaluate(`globalThis.__log = []; getDataLineRow = (cell) => cell.__row; getDataLineCell = (index) => ({ focus() { __log.push("line " + index); } });
    document.activeElement = { __row: 3, classList: { contains: (name) => name === "data-line" } }; renderDataArea()`);
  assert.deepEqual(v400Json(page, "__log"), ["line 3"]);
  page.evaluate(`__log = []; pressDataRow = (index) => __log.push("row " + index); openDataColumnMenu = (index) => __log.push("column " + index); getDataHeadColumn = () => 2;
    globalThis.__right = (kind) => { let stopped = false; handleDataTableContextMenu({ preventDefault() { stopped = true; }, target: { closest: (selector) => (selector === "input, textarea" ? kind === "box" : selector === "td.data-line" ? kind === "line" && { __row: 1 } : kind === "head" && {}) || null } }); return stopped; }`);
  assert.deepEqual([page.evaluate('__right("line")'), page.evaluate('__right("head")'), page.evaluate('__right("box")'), page.evaluate('__right("cell")')], [true, true, false, false]);
  assert.deepEqual(v400Json(page, "__log"), ["row 1", "column 2"]);
  // Pressed in a block it leaves the block, and what is being typed is kept; elsewhere it selects the cell.
  page.evaluate('selectDataCell(1, 1); extendDataRange(3, 2); takeDataCellInput("字")');
  pressCell(page, 2, 2, { button: 2 });
  assert.deepEqual([blockAt(page), rangeTable(page)[1][1], page.evaluate("state.dataCellEdit")], [[[1, 1], [3, 2]], "字", null]);
  pressCell(page, 4, 0, { button: 2 });
  assert.deepEqual(blockAt(page), [[4, 0], null]);
  const save = () => page.evaluate('(() => { let stopped = false; handleSaveKey({ key: "s", ctrlKey: true, preventDefault() { stopped = true; } }); return [stopped, Boolean(state.exportPanel)].join(); })()');
  page.evaluate("dom.exportOpen.offsetParent = null");
  assert.equal(save(), "false,false");
  page.evaluate("dom.exportOpen.offsetParent = {}");
  // Behind the question asked before another file nothing opens.
  page.evaluate("globalThis.__asked = isLeaveDialogOpen; isLeaveDialogOpen = () => true");
  assert.equal(save(), "false,false");
  page.evaluate("isLeaveDialogOpen = __asked");
  assert.equal(save(), "true,true");
});

test("v4.8.1 style: the moving frame lets the pointer through, moves by transform, stands still with reduced motion and is not printed; where the selection is goes unmarked in print; the page has a description in both languages", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(css.match(/\n\.data-copy-box \{\n([^}]*)\}/)[1], /pointer-events: none;/);
  const moves = [...css.matchAll(/@keyframes data-copy-[xy] \{([^\n]*)\}\n/g)].map((match) => match[1].trim());
  assert.deepEqual(moves, ["to { transform: translateX(10px); }", "to { transform: translateY(10px); }"]);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\n  \.data-copy-box i \{ animation: none !important; \}/);
  const print = css.slice(css.indexOf("@media print {"));
  assert.match(print, /\n  \.data-copy-box \{\n    display: none;/);
  assert.match(css, /\n@media screen \{\n  \.data-table th\.is-here,\n  \.data-table tbody td\.data-line\.is-here \{/);
  assert.equal(css.match(/\.is-here\b/g).length, 2);
  // Pointed at, a row number gets its ⋯ in its own padding: the column is as wide as before.
  assert.match(css, /td\.data-line:focus-visible::after \{\n  content: "⋯" \/ "";\n  position: absolute;\n  right: 0;\n/);
  const html = indexHtmlSource();
  assert.match(html, /<meta name="description" content="查出表格里的问题，[^"]+">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/wy-data-30\.github\.io\/sheet-checkup\/">/);
  assert.match(repoFile("format.js"), /"page\.description": "Find the problems in a table/);
});
