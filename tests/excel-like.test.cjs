// 像 Excel 的鼠标和查找（v4.9.0）：贴错列和没开框就存的两个老错，点行号列名、列宽，右键菜单、剪切、小方块，查找、提示、求和。
const {
  test, assert, textOf, isHidden, v400Json, v41hPage, v41hPaste, v406Heads, importCsvFile, switchLanguage, repoFile
} = require("./helpers.cjs");

const MOUSE_TABLE = "a,b,c,d,e,f\n1,x,10,p,k,m\n2,y,20,q,k,m\n3,z,30,r,l,n\n4,w,40,s,l,n\n5,v,50,t,l,n\n";
const mousePage = (options = {}) => v41hPage({ text: MOUSE_TABLE, cell: [0, 0], ...options });
const tableOf = (page) => v400Json(page, 'getDataAreaRows().map((row) => state.fields.map((field) => row[field] ?? "").join(" "))');
const noticeOf = (page) => page.elements.get("dataEditNotice").innerHTML.replace(/<[^>]*>/g, "");
const isImported = (page) => page.evaluate("state.rows.length === state.baseRows.length && state.rows.every((row, index) => row === state.baseRows[index])");
// Ctrl + C (or X) as the browser fires it: what is put on the clipboard as text, or null.
const copyKeys = (page, type = "copy") => {
  let text = null;
  page.fire("dataCellInput", type, { clipboardData: { setData: (kind, value) => { if (kind === "text/plain") text = value; } }, preventDefault() {} });
  return text;
};

// ---- Two faults of v4.8.1 ----
test("v4.9.0 paste: a copy with a removed column in it, pasted back, keeps every column its distance from the first; what is under the removed one stays", async () => {
  const page = await mousePage();
  page.evaluate('applyTableStep({ kind: "dropField", field: "b" }); selectDataCell(0, 0); extendDataRange(1, 2)');
  const text = copyKeys(page);
  // The text for other programs is as it was: only the columns there are.
  assert.equal(text, "1\t10\r\n2\t20");
  page.evaluate("selectDataCell(3, 3)");
  v41hPaste(page, text);
  assert.deepEqual(tableOf(page), ["1 x 10 p k m", "2 y 20 q k m", "3 z 30 r l n", "4 w 40 1 l 10", "5 v 50 2 l 20"]);
  assert.deepEqual(v400Json(page, "[state.dataCell, state.dataRange]"), [{ row: 3, col: 3 }, { row: 4, col: 5 }]);
  // It says the columns there are, not the hole.
  assert.equal(noticeOf(page), "粘贴了 2 行 × 2 列（4 格） · 撤销");
  switchLanguage(page, "en");
  assert.match(noticeOf(page), /Pasted 2 rows × 2 columns \(4 cells\)/);
  switchLanguage(page, "zh");
  // Past the last column, and past the end: a blank line there is no row to add, and a hole is no text.
  const plan = (index, field, grid) => v400Json(page, `(({ cells, ...said }) => ({ ...said, count: cells.length }))(buildPasteCells(${index}, "${field}", ${JSON.stringify(grid)}))`);
  assert.deepEqual(plan(3, "e", [["1", null, "2"]]), { rows: 1, columns: 2, added: 0, cutColumns: 1, skipped: 0, holes: 1, count: 1 });
  assert.deepEqual(plan(3, "f", [["1", null, "2"]]), { rows: 1, columns: 1, added: 0, cutColumns: 1, skipped: 0, count: 1 });
  assert.deepEqual(plan(4, "d", [["1", null, "2"], ["", null, " "]]), { rows: 1, columns: 3, added: 0, cutColumns: 0, skipped: 0, holes: 1, count: 2 });
});

test("v4.9.0 paste: it goes several times into a block the same way; the same text from another program is pasted as before", async () => {
  const page = await mousePage();
  page.evaluate('applyTableStep({ kind: "dropField", field: "b" }); selectDataCell(0, 0); extendDataRange(0, 2)');
  const text = copyKeys(page);
  page.evaluate("selectDataCell(2, 3); extendDataRange(4, 5)");
  v41hPaste(page, text);
  assert.deepEqual(tableOf(page).slice(2), ["3 z 30 1 l 10", "4 w 40 1 l 10", "5 v 50 1 l 10"]);
  page.evaluate("undoTableStep()");
  page.evaluate("selectDataCell(2, 3)");
  v41hPaste(page, "7\t8");
  assert.deepEqual(tableOf(page)[2], "3 z 30 7 8 n");
});

// The editor in a cell that is emptied loses the focus while it is still in the page, as in Chromium.
const withBlurOnRemoval = (page) => page.evaluate(`{
  const find = dom.dataTable.querySelector;
  for (const id of ["dataCellInput", "dataCellEditor"]) dom[id].focus = () => { __cells.focused = id; document.activeElement = dom[id]; };
  dom.dataTable.querySelector = (selector) => {
    const cell = find(selector);
    if (cell) Object.defineProperty(cell, "textContent", { get: () => "", set() {
      if (__cells.focused !== "dataCellEditor" || __cells.parent.get(dom.dataCellEditor) !== cell.id) return;
      __cells.focused = null;
      document.activeElement = null;
      handleDataCellEditorBlur();
    } });
    return cell;
  };
}`);

test("v4.9.0 typing: with the block's first cell on another page, a text typed opens the box there; nothing is written before it is done", async () => {
  const page = await v41hPage({ text: `a,b\n${Array.from({ length: 120 }, (_, index) => `${index},x${index}`).join("\n")}\n`, cell: [0, 0] });
  withBlurOnRemoval(page);
  page.evaluate("extendDataRange(119, 1); paintDataCellSelection({ focus: true })");
  assert.equal(page.evaluate("state.dataPage"), 3);
  page.elements.get("dataCellInput").value = "7";
  page.fire("dataCellInput", "input", { isComposing: false });
  assert.deepEqual(v400Json(page, "[state.dataPage, state.editSteps.length, state.dataCellEdit && [state.dataCellEdit.row, state.dataCellEdit.col], dom.dataCellEditor.value, state.dataRange]"), [1, 0, [0, 0], "7", { row: 119, col: 1 }]);
  assert.equal(page.context.__cells.focused, "dataCellEditor");
  page.elements.get("dataCellEditor").value = "78";
  page.evaluate('commitDataCellEdit("enter")');
  assert.deepEqual(v400Json(page, "[state.editSteps.length, state.rows[0].a]"), [1, "78"]);
});

// ---- Row numbers and column names, with a mouse ----
// Heads and row numbers with places: the row column 0–60, then columns 100 wide, a name 40 wide with ▾ in the 20 after it.
const placeHeads = (page) => page.evaluate(`{
  document.createRange = () => { let node = null; return { selectNodeContents(value) { node = value; }, getBoundingClientRect: () => ({ right: node.left + 52 }) }; };
  const cells = [{ cellIndex: 0 }].concat(state.fields.map((field, column) => {
    const set = new Set();
    const classList = { contains: (name) => (name === "is-dropped" ? getCurrentTable().isDropped(state.fields[column]) : set.has(name)), toggle(name, on) { set[on ? "add" : "delete"](name); }, add: (name) => set.add(name), remove: (name) => set.delete(name) };
    return { cellIndex: column + 1, left: 60 + 100 * column, classList, getBoundingClientRect() { return { left: this.left, right: this.left + 100, width: 100 }; }, focus() { __cells.focused = "head " + column; } };
  }));
  dom.dataTable.tHead = { rows: [{ cells }] };
}`);
const headsPage = async (options) => { const page = await mousePage(options); placeHeads(page); return page; };
// at: "name" (elsewhere on it), "menu" (⋯ or ▾) or "edge" (the line at a name's right side).
const headEvent = (page, kind, index, at, more = {}) => {
  const line = { getBoundingClientRect: () => ({ right: 60 }), classList: { toggle() {} }, parentElement: { querySelector: () => ({ dataset: { row: String(index) } }) } };
  const head = kind === "row" ? null : page.evaluate(`dom.dataTable.tHead.rows[0].cells[${index + 1}]`);
  const x = kind === "row" ? { name: 20, menu: 50 }[at] : 60 + 100 * index + { name: 20, menu: 60, edge: 97 }[at];
  const target = { closest: (selector) => (kind === "row" ? (selector.includes("td.data-line") ? line : null) : selector.includes("thead th") ? head : null) };
  const event = { button: 0, detail: 1, clientX: x, clientY: 10, target, prevented: 0, preventDefault() { event.prevented += 1; }, ...more };
  return event;
};
// The whole of a click: pressed, let go, clicked.
const clickHead = (page, kind, index, at = "name", more = {}) => {
  const event = headEvent(page, kind, index, at, more);
  page.fire("dataTable", "mousedown", event);
  page.evaluate("stopDataHeadDrag()");
  page.fire("dataTable", "click", event);
  return event;
};
const rightHead = (page, kind, index) => {
  const event = headEvent(page, kind, index, "name", { button: 2 });
  page.fire("dataTable", "mousedown", event);
  page.fire("dataTable", "contextmenu", event);
  return event;
};
const wholeOf = (page) => v400Json(page, "(({ dataWhole: whole, dataRowMenu, dataColumnMenu }) => { const range = readDataRange(); return [whole && whole.kind, range && [range.top, range.bottom, range.left, range.right], dataRowMenu, dataColumnMenu]; })(state)");
const wholeButton = (page) => (isHidden(page, "dataRangeWhole") ? null : textOf(page, "dataRangeWhole"));

test("v4.9.0 heads: a press on a row number chooses the row, on a column name the column; neither turns the page, scrolls nor opens a menu", async () => {
  const page = await v41hPage({ text: `a,b\n${Array.from({ length: 120 }, (_, index) => `${index},x${index}`).join("\n")}\n`, cell: [0, 0] });
  placeHeads(page);
  // The keys' cell while the block starts on another page: the first one of this page.
  page.evaluate(`{ const find = dom.dataTable.querySelector; dom.dataTable.querySelector = (selector) => find(selector === "td[data-row]" ? 'td[data-row="50"][data-col="0"]' : selector); }`);
  page.evaluate('goToDataPage("next"); __cells.log.length = 0');
  clickHead(page, "row", 60);
  assert.deepEqual(wholeOf(page), ["rows", [60, 60, 0, 1], null, null]);
  clickHead(page, "column", 1);
  assert.deepEqual(wholeOf(page), ["columns", [0, 119, 1, 1], null, null]);
  assert.deepEqual([page.evaluate("state.dataPage"), page.context.__cells.log.filter((line) => /scroll/.test(line))], [2, []]);
  // The keys go to the table: Delete clears, it deletes no row.
  assert.equal(page.context.__cells.focused, "dataCellInput");
  clickHead(page, "row", 60);
  page.fire("dataCellInput", "keydown", { key: "Delete", preventDefault() {} });
  assert.deepEqual(v400Json(page, "[state.deletedRows.size, state.rows[60], state.editSteps.length]"), [0, { a: "", b: "" }, 1]);
});

test("v4.9.0 heads: Shift + a press goes from the first one chosen, or from the selected cell; dragging goes on, back too", async () => {
  const page = await headsPage();
  clickHead(page, "row", 3);
  clickHead(page, "row", 1, "name", { shiftKey: true });
  assert.deepEqual(wholeOf(page)[1], [1, 3, 0, 5]);
  clickHead(page, "row", 4, "menu", { shiftKey: true });
  assert.deepEqual(wholeOf(page), ["rows", [3, 4, 0, 5], null, null]);
  page.evaluate("selectDataCell(2, 1)");
  clickHead(page, "column", 3, "name", { shiftKey: true });
  assert.deepEqual(wholeOf(page)[1], [0, 4, 1, 3]);
  // A drag: the cell under the pointer says the row or the column.
  page.evaluate("globalThis.requestAnimationFrame = window.requestAnimationFrame = () => 1; findDataCellAt = () => __under");
  const drag = (kind, from, ...cells) => {
    page.fire("dataTable", "mousedown", headEvent(page, kind, from, "name"));
    const seen = cells.map(([row, col]) => { page.evaluate(`globalThis.__under = { row: ${row}, col: ${col} }; handleDataHeadDragMove({ buttons: 1, clientX: 1, clientY: 1 })`); return wholeOf(page)[1]; });
    page.evaluate("stopDataHeadDrag(); globalThis.__under = { row: 0, col: 0 }; handleDataHeadDragMove({ buttons: 1, clientX: 1, clientY: 1 })");
    assert.deepEqual(wholeOf(page)[1], seen.at(-1), "let go, the pointer moves nothing");
    return seen;
  };
  assert.deepEqual(drag("row", 1, [3, 2], [0, 4], [5, 0]), [[1, 3, 0, 5], [0, 1, 0, 5], [1, 4, 0, 5]]);
  assert.deepEqual(drag("column", 2, [3, 4], [0, 1]), [[0, 4, 2, 4], [0, 4, 1, 2]]);
  // The button let go outside the window.
  page.fire("dataTable", "mousedown", headEvent(page, "row", 1, "name"));
  page.evaluate("globalThis.__under = { row: 3, col: 0 }; handleDataHeadDragMove({ buttons: 0, clientX: 1, clientY: 1 }); handleDataHeadDragMove({ buttons: 1, clientX: 1, clientY: 1 })");
  assert.deepEqual(wholeOf(page)[1], [1, 1, 0, 5]);
});

test("v4.9.0 heads: ⋯, ▾, the right button, a click with no mouse behind it and the keys open the menu; on one of several rows chosen it is for them all", async () => {
  const page = await headsPage();
  clickHead(page, "row", 2, "menu");
  assert.equal(wholeOf(page)[2], 2);
  clickHead(page, "row", 2, "menu");
  assert.equal(wholeOf(page)[2], null);
  clickHead(page, "column", 1, "menu");
  assert.equal(wholeOf(page)[3], 1);
  // A press on a name with a menu open closes it and chooses.
  clickHead(page, "column", 3);
  assert.deepEqual(wholeOf(page), ["columns", [0, 4, 3, 3], null, null]);
  assert.equal(rightHead(page, "column", 4).prevented > 0, true);
  assert.deepEqual(wholeOf(page), ["columns", [0, 4, 4, 4], null, 4]);
  rightHead(page, "row", 1);
  assert.deepEqual([wholeOf(page), textOf(page, "dataRowMenuAction")], [["rows", [1, 1, 0, 5], 1, null], "删除这一行"]);
  clickHead(page, "row", 1);
  clickHead(page, "row", 3, "name", { shiftKey: true });
  for (const open of [() => rightHead(page, "row", 2), () => clickHead(page, "row", 2, "menu")]) {
    page.evaluate("closeDataRowMenu({ focus: false })");
    open();
    assert.deepEqual([wholeOf(page), textOf(page, "dataRowMenuAction")], [["rows", [1, 3, 0, 5], 2, null], "删除这 3 行（第 3–5 行）"]);
  }
  // Closed by Esc, the block is still there and has the keys.
  page.context.__cells.focused = null;
  page.fire("dataRowMenu", "keydown", { key: "Escape", preventDefault() {} });
  assert.deepEqual([wholeOf(page), page.context.__cells.focused], [["rows", [1, 3, 0, 5], null, null], "dataCellInput"]);
  // A right press on a row not among them chooses that one.
  rightHead(page, "row", 4);
  assert.deepEqual([wholeOf(page), textOf(page, "dataRowMenuAction")], [["rows", [4, 4, 0, 5], 4, null], "删除这一行"]);
  page.evaluate("closeDataRowMenu({ focus: false })");
  // A screen reader's click has no count.
  clickHead(page, "row", 0, "name", { button: 1, detail: 0 });
  assert.equal(wholeOf(page)[2], 0);
  page.evaluate("closeDataRowMenu({ focus: false })");
  page.evaluate(`selectDataCell(1, 2); handleDataCellInputKeydown({ key: "ArrowDown", altKey: true, preventDefault() {} })`);
  assert.equal(wholeOf(page)[3], 2);
  // With Shift the right button is the browser's.
  page.evaluate("closeDataColumnMenu({ focus: false })");
  const event = headEvent(page, "column", 1, "name", { button: 2, shiftKey: true });
  page.fire("dataTable", "contextmenu", event);
  assert.deepEqual([event.prevented, wholeOf(page)[3]], [0, null]);
});

test("v4.9.0 heads: Ctrl + a press picks rows one by one with their menu, the rows chosen before among them", async () => {
  const page = await headsPage();
  clickHead(page, "row", 0);
  clickHead(page, "row", 1, "name", { shiftKey: true });
  clickHead(page, "row", 4, "name", { ctrlKey: true });
  assert.deepEqual([wholeOf(page), v400Json(page, "listPickedDataRows()"), textOf(page, "dataRowMenuAction")], [[null, null, 4, null], [0, 1, 4], "删除这 3 行（第 2–3、6 行）"]);
  page.fire("dataRowMenuAction", "click", {});
  assert.deepEqual(v400Json(page, "[...state.deletedRows]"), [0, 1, 4]);
  // None before: this one alone.
  clickHead(page, "row", 3, "name", { metaKey: true });
  assert.deepEqual([v400Json(page, "listPickedDataRows()"), textOf(page, "dataRowMenuAction")], [[3], "删除这一行"]);
  // With rows and columns hidden from it the block of columns is none of its business.
  clickHead(page, "column", 1);
  clickHead(page, "row", 2, "name", { ctrlKey: true });
  assert.deepEqual(v400Json(page, "listPickedDataRows()"), [2]);
});

test("v4.9.0 heads: under the table 删除这一行 / 这 N 行 with whole rows, 恢复 when all are deleted; 去掉这一列 / 恢复这一列 with one column, nothing with several or with cells", async () => {
  const page = await headsPage();
  assert.equal(wholeButton(page), null);
  clickHead(page, "row", 1);
  assert.equal(wholeButton(page), "删除这一行");
  clickHead(page, "row", 3, "name", { shiftKey: true });
  assert.equal(wholeButton(page), "删除这 3 行");
  switchLanguage(page, "en");
  assert.equal(wholeButton(page), "Delete these 3 rows");
  switchLanguage(page, "zh");
  page.fire("dataRangeWhole", "click", {});
  assert.deepEqual([v400Json(page, "[...state.deletedRows]"), page.evaluate("state.editSteps.length"), wholeButton(page), wholeOf(page)[1]], [[1, 2, 3], 1, "恢复这 3 行", [1, 3, 0, 5]]);
  // One not deleted among them: 删除 names that one alone.
  clickHead(page, "row", 4, "name", { shiftKey: true });
  assert.equal(wholeButton(page), "删除这一行");
  clickHead(page, "row", 2);
  assert.equal(wholeButton(page), "恢复这一行");
  page.fire("dataRangeWhole", "click", {});
  assert.deepEqual(v400Json(page, "[...state.deletedRows]"), [1, 3]);
  clickHead(page, "column", 2);
  assert.equal(wholeButton(page), "去掉这一列");
  page.fire("dataRangeWhole", "click", {});
  assert.deepEqual([v400Json(page, "[...state.droppedFields]"), wholeButton(page)], [["c"], "恢复这一列"]);
  page.fire("dataRangeWhole", "click", {});
  assert.deepEqual([page.evaluate("state.droppedFields.size"), wholeButton(page)], [0, "去掉这一列"]);
  clickHead(page, "column", 3, "name", { shiftKey: true });
  assert.equal(wholeButton(page), null);
  clickHead(page, "row", 1);
  page.evaluate("extendDataRange(2, 3)");
  assert.deepEqual([wholeOf(page)[0], wholeButton(page)], [null, null]);
  clickHead(page, "row", 1);
  page.evaluate("selectDataCell(1, 1)");
  assert.equal(wholeButton(page), null);
});

test("v4.9.0 heads: with 只看有问题的行 the rows and columns chosen are the rows listed", async () => {
  const page = await v41hPage({ text: "a,b\n1,x\n约2,y\n3,z\n约4,w\n5,v\n6,u\n7,t\n8,s\n9,r\n10,q\n11,p\n12,o\n", cell: [0, 0] });
  placeHeads(page);
  page.evaluate("toggleDataView()");
  assert.deepEqual(v400Json(page, "state.dataView.rows"), [1, 3]);
  clickHead(page, "column", 1);
  assert.deepEqual(v400Json(page, "[readDataRange().rows, readDataRange().columnCount]"), [[1, 3], 1]);
  clickHead(page, "row", 1);
  clickHead(page, "row", 3, "name", { shiftKey: true });
  assert.equal(wholeButton(page), "删除这 2 行");
  page.fire("dataRangeWhole", "click", {});
  assert.deepEqual(v400Json(page, "[...state.deletedRows]"), [1, 3]);
});

test("v4.9.0 heads: on a touch screen a press opens the menu as before and chooses nothing", async () => {
  const page = await headsPage();
  page.evaluate("window.matchMedia = (query) => ({ matches: query === TOUCH_QUERY })");
  clickHead(page, "row", 2);
  assert.deepEqual(wholeOf(page), [null, null, 2, null]);
  clickHead(page, "column", 1);
  assert.deepEqual(wholeOf(page), [null, null, null, 1]);
  clickHead(page, "column", 3, "edge");
  assert.deepEqual([wholeOf(page)[3], page.evaluate("state.dataWidths")], [3, null]);
});

test("v4.9.0 heads: a press keeps what is being typed; a double-click on a name renames it, on ▾ and on the line it does not", async () => {
  const page = await headsPage();
  page.evaluate('startDataCellEdit(0, 1); dom.dataCellEditor.value = "字"');
  clickHead(page, "column", 2);
  assert.deepEqual([tableOf(page)[0], wholeOf(page)[1]], ["1 字 10 p k m", [0, 4, 2, 2]]);
  const twice = (at) => { page.fire("dataTable", "dblclick", headEvent(page, "column", 2, at, { detail: 2 })); return v400Json(page, "state.dataNameEdit && state.dataNameEdit.field"); };
  assert.deepEqual([twice("menu"), twice("name")], [null, "c"]);
});

// ---- Column widths ----
const widthRules = (page) => page.elements.get("dataWidthStyle").textContent;
const dragEdge = (page, column, by) => {
  page.fire("dataTable", "mousedown", headEvent(page, "column", column, "edge"));
  page.evaluate(`handleDataHeadDragMove({ buttons: 1, clientX: ${60 + 100 * column + 97 + by}, clientY: 10 }); stopDataHeadDrag()`);
};

test("v4.9.0 widths: with no line dragged there is no rule and no class; dragged, that column has the width and the others at least what they had, on the screen only", async () => {
  const page = await headsPage();
  page.evaluate("globalThis.requestAnimationFrame = window.requestAnimationFrame = () => 1; dom.dataTable.classList.contains('has-widths')");
  clickHead(page, "column", 1);
  dragEdge(page, 1, 2);
  assert.deepEqual([widthRules(page), page.evaluate("state.dataWidths")], ["", null], "a press that hardly moves");
  dragEdge(page, 1, 50);
  assert.equal(widthRules(page), `@media screen {
#dataTable thead th:nth-child(2) { min-width: 100px; }
#dataTable thead th:nth-child(3), #dataTable td[data-col="1"] { width: 150px; min-width: 150px; max-width: 150px; }
${[4, 5, 6, 7].map((at) => `#dataTable thead th:nth-child(${at}) { min-width: 100px; }`).join("\n")}
}`);
  dragEdge(page, 1, -500);
  assert.match(widthRules(page), /\{ width: 40px;/);
  dragEdge(page, 1, 5000);
  assert.match(widthRules(page), /\{ width: 1200px;/);
  // Not a change of the table: nothing to undo, nothing to export.
  assert.deepEqual([page.evaluate("state.editSteps.length"), isImported(page)], [0, true]);
});

test("v4.9.0 widths: several whole columns get one width together; a double-click fits each to its longest text, its name too, at most 640", async () => {
  const page = await v41hPage({ text: `a,b,a long name of a column,d\n1,${"字".repeat(20)},x,${"y".repeat(900)}\n2,${"i".repeat(30)},x,z\n`, cell: [0, 0] });
  placeHeads(page);
  page.evaluate("globalThis.requestAnimationFrame = window.requestAnimationFrame = () => 1; createDataTextMeasure = () => (text) => [...text].reduce((sum, letter) => sum + (letter > \"\\u00ff\" ? 12 : 6), 0)");
  clickHead(page, "column", 0);
  clickHead(page, "column", 2, "name", { shiftKey: true });
  dragEdge(page, 1, 20);
  assert.deepEqual(v400Json(page, "[...state.dataWidths.set]"), [["a", 120], ["b", 120], ["a long name of a column", 120]]);
  dragEdge(page, 3, 20);
  assert.equal(page.evaluate('state.dataWidths.set.get("d")'), 120);
  const twice = (column) => page.fire("dataTable", "dblclick", headEvent(page, "column", column, "edge", { detail: 2 }));
  twice(1);
  assert.deepEqual(v400Json(page, "[...state.dataWidths.set.values()]"), [50, 266, 182, 120]);
  assert.equal(page.evaluate("state.dataNameEdit"), null);
  page.evaluate("selectDataCell(0, 0)");
  twice(3);
  assert.equal(page.evaluate('state.dataWidths.set.get("d")'), 640);
});

test("v4.9.0 widths: they stay over pages, changes, the language and a new name; another file, sheet or header clears them", async () => {
  const page = await headsPage();
  page.evaluate("globalThis.requestAnimationFrame = window.requestAnimationFrame = () => 1");
  dragEdge(page, 1, 50);
  const before = widthRules(page);
  page.evaluate('selectDataCell(0, 1); applyTableStep({ kind: "cells", cells: [{ index: 0, field: "b", value: "长".repeat(50) }] }); renameDataColumn("b", "新名字"); goToDataPage("last")');
  switchLanguage(page, "en");
  switchLanguage(page, "zh");
  assert.deepEqual([widthRules(page), before.includes("150px")], [before, true]);
  page.evaluate("resetAnalysisState()");
  assert.deepEqual([widthRules(page), page.evaluate("state.dataWidths")], ["", null]);
});

test("v4.9.0 heads style: the pointer over ⋯, ▾ and the line is marked by classes alone; the widths and what goes with them are not in print", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(css, /\.data-table thead th\.at-edge:hover \{[^}]*cursor: col-resize;/);
  const at = css.indexOf(".data-table.has-widths {");
  assert.ok(at > 0 && css.lastIndexOf("@media screen {", at) > css.lastIndexOf("\n}\n", at), "inside @media screen");
  assert.equal(css.slice(css.indexOf("@media print")).includes("has-widths"), false);
});
