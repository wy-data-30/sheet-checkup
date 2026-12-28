// 编辑更顺手（v4.8.0）：选一片格。
const {
  test, assert, textOf, isHidden, v400Json, v41hPage, v41hPaste, v406Heads, switchLanguage, repoFile
} = require("./helpers.cjs");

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
