// 像 Excel 的鼠标和查找（v4.9.0）：贴错列和没开框就存的两个老错，点行号列名、列宽，右键菜单、剪切、小方块，查找、提示、求和。
const {
  test, assert, textOf, isHidden, v400Json, v41hPage, v41hPaste, v406Heads, switchLanguage, repoFile, indexHtmlSource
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

test("v4.9.0 widths: let go over a ▾, a press that sized or chose a column opens no menu", async () => {
  const page = await headsPage();
  page.evaluate("globalThis.requestAnimationFrame = window.requestAnimationFrame = () => 1");
  const open = () => page.evaluate("state.dataColumnMenu");
  // With widths ▾ is at the right end.
  const mark = () => headEvent(page, "column", 1, "menu", { clientX: 240 });
  const letGo = () => { page.fire("dataTable", "click", mark()); return open(); };
  dragEdge(page, 1, -500);
  assert.equal(letGo(), null, "sized");
  page.fire("dataTable", "mousedown", headEvent(page, "column", 1, "name"));
  page.evaluate("stopDataHeadDrag()");
  assert.equal(letGo(), null, "chosen");
  page.fire("dataTable", "mousedown", mark());
  assert.equal(letGo(), 1, "pressed on it");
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
  // More room than ▾ needs would make the other columns wider when the first is dragged.
  assert.match(css, /\.data-table\.has-widths thead th:not\(\.data-line-head\) \{[^}]*padding-right: 22px;/);
});

// ---- The menu of the cells ----
// The right button on a cell: its press, then the event that opens a menu. Returns whether the browser's menu was stopped.
const rightCell = (page, row, col, more = {}) => {
  const cell = { dataset: { row: String(row), col: String(col) } };
  const target = { closest: (selector) => (/td\[data-row\]/.test(selector) ? cell : null) };
  const event = { button: 2, detail: 1, clientX: 5, clientY: 6, target, prevented: 0, preventDefault() { event.prevented += 1; }, ...more };
  page.fire("dataTable", "mousedown", event);
  event.prevented = 0;
  page.fire("dataTable", "contextmenu", event);
  return event.prevented > 0;
};
const blockOf = (page) => v400Json(page, "(() => { const { top, bottom, left, right } = readDataPlace(); return [top, bottom, left, right]; })()");
const CELL_ITEMS = ["Cut", "Copy", "Names", "Paste", "Fill", "Clear", "Rows"].map((name) => `dataCellMenu${name}`);
const cellMenu = (page) => (page.evaluate("Boolean(state.dataCellMenu)") && !isHidden(page, "dataCellMenu")
  ? CELL_ITEMS.filter((id) => !isHidden(page, id)).map((id) => {
    const words = id === "dataCellMenuRows" ? textOf(page, id) : page.elements.get(id).innerHTML.replace(/<\/span><kbd>/, "|").replace(/<[^>]*>/g, "");
    return (page.elements.get(id).disabled ? "(off) " : "") + words;
  }) : null);
const pick = (page, name) => page.fire(`dataCellMenu${name}`, "click", {});
const barOf = (page) => textOf(page, "dataRangeText");
// The clipboard of the page's own copy command, and what 粘贴 of the menu reads.
const withClipboard = (page, { allowed = true } = {}) => {
  page.evaluate(`globalThis.__clip = null;
    document.execCommand = (name) => { const event = { stopped: false, clipboardData: { setData(kind, value) { if (kind === "text/plain") __clip = value; } }, preventDefault() { this.stopped = true; } }; if (name !== "copy") return false; handleDataCellCopy(event); return event.stopped; };
    window.navigator = window.navigator || {};
    window.navigator.clipboard = { readText: () => ${allowed} ? Promise.resolve(__clip) : Promise.reject(new Error("no")), writeText: () => Promise.reject(new Error("no")) };`);
  return () => page.evaluate("__clip");
};

test("v4.9.0 cell menu: its items, their keys and order, one cell and a block, both languages; the rows' item says what it does", async () => {
  const page = await mousePage();
  assert.equal(rightCell(page, 1, 1), true);
  assert.deepEqual([blockOf(page), cellMenu(page)], [[1, 1, 1, 1], ["剪切|Ctrl + X", "复制|Ctrl + C", "连列名一起复制|", "粘贴|Ctrl + V", "清空|Delete", "删除这一行"]]);
  page.evaluate("extendDataRange(3, 2)");
  rightCell(page, 2, 2);
  assert.deepEqual([blockOf(page), cellMenu(page)], [[1, 3, 1, 2], ["剪切|Ctrl + X", "复制|Ctrl + C", "连列名一起复制|", "粘贴|Ctrl + V", "填同一个值…|", "清空|Delete", "删除这 3 行"]]);
  switchLanguage(page, "en");
  assert.equal(cellMenu(page), null, "drawn again it is closed");
  rightCell(page, 2, 2);
  assert.deepEqual(cellMenu(page), ["Cut|Ctrl + X", "Copy|Ctrl + C", "Copy with column names|", "Paste|Ctrl + V", "Fill with one value…|", "Clear|Delete", "Delete these 3 rows"]);
  switchLanguage(page, "zh");
  page.evaluate('window.navigator = { platform: "MacIntel" }');
  rightCell(page, 2, 2);
  assert.equal(cellMenu(page)[0], "剪切|⌘ + X");
  assertInHtml();
  function assertInHtml() {
    const html = indexHtmlSource();
    const at = CELL_ITEMS.map((id) => html.indexOf(`id="${id}"`));
    assert.deepEqual([...at].sort((a, b) => a - b), at);
  }
});

test("v4.9.0 cell menu: a press of the right button changes no cell; in the block it leaves it, outside it selects the cell; what cannot be done is gray", async () => {
  const page = await mousePage();
  page.evaluate("selectDataCell(0, 0); extendDataRange(1, 1)");
  rightCell(page, 4, 3);
  assert.deepEqual([blockOf(page), page.evaluate("state.editSteps.length"), isImported(page)], [[4, 4, 3, 3], 0, true]);
  // A removed column alone, a deleted row, the row to add.
  page.evaluate('applyTableStep({ kind: "dropField", field: "b" }); applyTableStep({ kind: "deleteRows", rows: [2, 3] })');
  rightCell(page, 0, 1);
  assert.deepEqual(cellMenu(page), ["(off) 剪切|Ctrl + X", "(off) 复制|Ctrl + C", "(off) 连列名一起复制|", "(off) 粘贴|Ctrl + V", "(off) 清空|Delete", "删除这一行"]);
  rightCell(page, 2, 0);
  assert.deepEqual(cellMenu(page), ["(off) 剪切|Ctrl + X", "(off) 复制|Ctrl + C", "(off) 连列名一起复制|", "粘贴|Ctrl + V", "(off) 清空|Delete", "恢复这一行"]);
  page.evaluate("extendDataRange(3, 0)");
  rightCell(page, 3, 0);
  assert.equal(cellMenu(page).at(-1), "恢复这 2 行");
  pick(page, "Rows");
  assert.equal(page.evaluate("state.deletedRows.size"), 0);
  rightCell(page, 5, 0);
  assert.deepEqual(cellMenu(page), ["(off) 剪切|Ctrl + X", "(off) 复制|Ctrl + C", "(off) 连列名一起复制|", "粘贴|Ctrl + V", "(off) 清空|Delete"]);
  // Whole columns: no item for rows.
  placeHeads(page);
  clickHead(page, "column", 2);
  rightCell(page, 1, 2);
  assert.deepEqual(cellMenu(page).at(-1), "清空|Delete");
});

test("v4.9.0 cell menu: the browser's own with Shift, in the box of a cell, with the panel open and on a touch screen", async () => {
  const page = await mousePage();
  page.evaluate("selectDataCell(0, 0); extendDataRange(1, 1)");
  assert.deepEqual([rightCell(page, 3, 3, { shiftKey: true }), blockOf(page), cellMenu(page)], [false, [0, 1, 0, 1], null]);
  page.evaluate("startDataCellEdit(2, 2)");
  const box = { closest: () => ({}) };
  let stopped = 0;
  page.fire("dataTable", "contextmenu", { target: box, preventDefault() { stopped += 1; } });
  assert.deepEqual([stopped, cellMenu(page)], [0, null]);
  page.evaluate('cancelDataCellEdit(); openDataBatch({ kind: "replace", fields: ["a"] })');
  page.evaluate("state.dataBatch = state.dataBatch || {}");
  assert.deepEqual([rightCell(page, 1, 1), cellMenu(page)], [false, null]);
  page.evaluate("closeDataBatch()");
  page.evaluate("window.matchMedia = (query) => ({ matches: query === TOUCH_QUERY })");
  assert.deepEqual([rightCell(page, 1, 1), cellMenu(page)], [false, null]);
});

test("v4.9.0 cell menu: Shift + F10 and the menu key open it; ↑ ↓ Home End go through it, Esc and Tab close it, back on the cell; a press elsewhere closes it", async () => {
  const page = await mousePage();
  const key = (name, more = {}) => page.fire("dataCellInput", "keydown", { key: name, preventDefault() {}, ...more })[0];
  page.evaluate('globalThis.__at = []; for (const id of ["Cut", "Copy", "Names", "Paste", "Fill", "Clear", "Rows"]) dom["dataCellMenu" + id].focus = () => __at.push(id)');
  key("F10");
  assert.equal(cellMenu(page), null);
  for (const [name, more] of [["F10", { shiftKey: true }], ["ContextMenu", {}]]) {
    key(name, more);
    assert.equal(cellMenu(page)?.length, 6, name);
    assert.equal(v400Json(page, "__at.at(-1)"), "Cut");
    page.context.__cells.focused = null;
    page.fire("dataCellMenu", "keydown", { key: name === "F10" ? "Escape" : "Tab", target: {}, preventDefault() {} });
    assert.deepEqual([cellMenu(page), page.context.__cells.focused], [null, "dataCellInput"]);
  }
  key("ContextMenu");
  const press = (name, from) => { page.evaluate(`handleDataCellMenuKeydown({ key: "${name}", target: dom.dataCellMenu${from}, preventDefault() {} })`); return v400Json(page, "__at.at(-1)"); };
  assert.deepEqual([press("ArrowDown", "Cut"), press("ArrowDown", "Paste"), press("ArrowDown", "Rows"), press("ArrowUp", "Cut"), press("End", "Cut"), press("Home", "Rows")], ["Copy", "Clear", "Cut", "Rows", "Rows", "Cut"]);
  page.evaluate('handleDataCellMenuOutside({ target: { closest: () => ({}) } })');
  assert.ok(cellMenu(page));
  // The late event of the scroll that brought the cell into view closes nothing; a scroll after it does.
  page.evaluate("handleDataCellMenuScroll()");
  assert.ok(cellMenu(page));
  page.evaluate("dom.dataTableWrap.scrollTop = 40; handleDataCellMenuScroll()");
  assert.equal(cellMenu(page), null);
  key("ContextMenu");
  assert.ok(cellMenu(page));
  page.evaluate("handleDataCellMenuOutside({ target: { closest: () => null } })");
  assert.equal(cellMenu(page), null);
});

test("v4.9.0 cell menu: 清空, 填同一个值…, 删除 and 复制 do what the keys and the buttons do", async () => {
  const page = await mousePage();
  const clip = withClipboard(page);
  page.evaluate("extendDataRange(1, 1)");
  rightCell(page, 1, 1);
  pick(page, "Copy");
  assert.deepEqual([clip(), barOf(page), cellMenu(page)], ["1\tx\r\n2\ty", "复制了 2 行 × 2 列", null]);
  rightCell(page, 1, 1);
  pick(page, "Clear");
  assert.deepEqual([tableOf(page).slice(0, 2), barOf(page)], [["  10 p k m", "  20 q k m"], "清空了 4 格"]);
  rightCell(page, 4, 4);
  pick(page, "Clear");
  assert.equal(tableOf(page)[4], "5 v 50 t  n");
  page.evaluate("undoTableStep(); undoTableStep(); selectDataCell(0, 0); extendDataRange(1, 1)");
  rightCell(page, 1, 1);
  pick(page, "Fill");
  assert.equal(page.evaluate("state.dataRangeBar.filling"), true);
  page.evaluate("cancelDataRangeFill()");
  rightCell(page, 1, 1);
  pick(page, "Rows");
  assert.deepEqual([v400Json(page, "[...state.deletedRows]"), blockOf(page)], [[0, 1], [0, 1, 0, 1]]);
});

test("v4.9.0 cell menu: 连列名一起复制 puts the names of now on the first line; pasted back here they are text like any other", async () => {
  const page = await mousePage();
  const clip = withClipboard(page);
  page.evaluate('renameDataColumn("a", "编号"); selectDataCell(0, 0); extendDataRange(1, 2)');
  rightCell(page, 0, 0);
  pick(page, "Names");
  assert.deepEqual([clip(), barOf(page)], ["编号\tb\tc\r\n1\tx\t10\r\n2\ty\t20", "复制了 2 行 × 3 列，连同列名"]);
  switchLanguage(page, "en");
  assert.equal(barOf(page), "Copied 2 rows × 3 columns with their names");
  switchLanguage(page, "zh");
  page.evaluate("selectDataCell(2, 3)");
  v41hPaste(page, clip());
  assert.deepEqual(tableOf(page).slice(2), ["3 z 30 编号 b c", "4 w 40 1 x 10", "5 v 50 2 y 20"]);
  page.evaluate('undoTableStep(); selectDataCell(4, 1)');
  rightCell(page, 4, 1);
  pick(page, "Names");
  assert.deepEqual([clip(), barOf(page)], ["b\r\nv", "复制了 1 格，连同列名"]);
  switchLanguage(page, "en");
  assert.equal(barOf(page), "Copied 1 cell with its name");
  switchLanguage(page, "zh");
  // A removed column between them keeps its place here and is not in the text.
  page.evaluate('applyTableStep({ kind: "dropField", field: "b" }); selectDataCell(0, 0); extendDataRange(0, 2)');
  rightCell(page, 0, 0);
  pick(page, "Names");
  assert.equal(clip(), "编号\tc\r\n1\t10");
  page.evaluate("selectDataCell(3, 3)");
  v41hPaste(page, clip());
  assert.deepEqual(tableOf(page).slice(3), ["4 w 40 编号 l c", "5 v 50 1 l 10"]);
});

test("v4.9.0 cell menu: 粘贴 reads the clipboard; refused, it says which keys to press; a cell selected meanwhile is left alone", async () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const page = await mousePage();
  withClipboard(page);
  page.evaluate('__clip = "7\\t8"');
  rightCell(page, 1, 0);
  pick(page, "Paste");
  await settle();
  assert.equal(tableOf(page)[1], "7 8 20 q k m");
  rightCell(page, 2, 0);
  pick(page, "Paste");
  page.evaluate("selectDataCell(4, 0)");
  await settle();
  assert.equal(page.evaluate("state.editSteps.length"), 1);
  const refused = await mousePage();
  withClipboard(refused, { allowed: false });
  rightCell(refused, 1, 0);
  pick(refused, "Paste");
  await settle();
  assert.deepEqual([textOf(refused, "dataEditMessage"), isImported(refused)], ["这次没有读到剪贴板，请按 Ctrl + V 粘贴。", true]);
  switchLanguage(refused, "en");
  assert.equal(textOf(refused, "dataEditMessage"), "The clipboard could not be read this time. Press Ctrl + V to paste.");
});

test("v4.9.0 cell menu: 粘贴 is read again when the page had lost the focus to the browser's question, or it is allowed; never again after a no, or when the browser would ask again", async () => {
  const settle = async () => { for (let turn = 0; turn < 4; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0)); };
  // answers: what each read does, a text or the message of its error; state: what the browser says of the permission.
  const paste = async (answers, state, focus = true) => {
    const page = await mousePage();
    withClipboard(page);
    page.evaluate(`globalThis.__reads = 0; globalThis.__answers = ${JSON.stringify(answers)}; globalThis.__focus = ${focus};
      document.hasFocus = () => __focus;
      window.navigator.permissions = { query: () => Promise.resolve({ state: ${JSON.stringify(state)} }) };
      window.navigator.clipboard.readText = () => { const answer = __answers[__reads]; __reads += 1; return answer.text === undefined ? Promise.reject(new Error(answer.error)) : Promise.resolve(answer.text); };
      globalThis.__heard = []; window.addEventListener = (type, listener) => __heard.push([type, listener]);`);
    rightCell(page, 1, 0);
    pick(page, "Paste");
    await settle();
    return page;
  };
  const seen = (page) => [page.evaluate("__reads"), tableOf(page)[1].slice(0, 3), textOf(page, "dataEditMessage")];
  const lost = [{ error: "Document is not focused." }, { text: "7\t8" }];
  assert.deepEqual(seen(await paste(lost, "granted")), [2, "7 8", ""]);
  assert.deepEqual(seen(await paste([{ error: "Read permission denied." }, { text: "7\t8" }], "granted")), [2, "7 8", ""]);
  const waiting = await paste(lost, "granted", false);
  assert.equal(waiting.evaluate("__reads"), 1, "not before the page has the focus");
  waiting.evaluate('__heard.filter(([type]) => type === "focus").forEach(([, listener]) => listener())');
  await settle();
  assert.deepEqual(seen(waiting), [2, "7 8", ""]);
  const message = "这次没有读到剪贴板，请按 Ctrl + V 粘贴。";
  for (const state of ["denied", "prompt"]) {
    const page = await paste([{ error: "Read permission denied." }, { text: "7\t8" }], state);
    assert.deepEqual([page.evaluate("__reads"), isImported(page), textOf(page, "dataEditMessage")], [1, true, message], state);
    // The question closed, or a file from the disk, whose yes is not kept.
    const again = await paste(lost, state);
    assert.deepEqual([again.evaluate("__reads"), isImported(again), textOf(again, "dataEditMessage")], [1, true, message], `${state}, no focus`);
  }
  const twice = await paste([lost[0], lost[0]], "granted");
  assert.deepEqual([twice.evaluate("__reads"), isImported(twice), textOf(twice, "dataEditMessage")], [2, true, message]);
});

// ---- Cut ----
const cutAt = (page, from, to = null) => { page.evaluate(`selectDataCell(${from})${to ? `; extendDataRange(${to})` : ""}`); return copyKeys(page, "cut"); };
const pasteAt = (page, at, text) => { page.evaluate(`selectDataCell(${at})`); v41hPaste(page, text); };
const lastStep = (page) => v400Json(page, "(({ kind, source, cells }) => [kind, source, cells.length])(state.editSteps[state.editPosition - 1])");

test("v4.9.0 cut: the cells stay with the moving frame until they are pasted here; pasted and cleared are one step, undone and redone at one go", async () => {
  const page = await mousePage();
  const text = cutAt(page, "0, 0", "1, 1");
  assert.deepEqual([text, isImported(page), Boolean(v400Json(page, "readDataCopyPlace()")), barOf(page)], ["1\tx\r\n2\ty", true, true, "剪切了 2 行 × 2 列，贴到这张表里时原来的地方才清空"]);
  switchLanguage(page, "en");
  assert.equal(barOf(page), "Cut 2 rows × 2 columns; they are cleared once you paste them in this table");
  switchLanguage(page, "zh");
  pasteAt(page, "3, 2", text);
  const moved = ["  10 p k m", "  20 q k m", "3 z 30 r l n", "4 w 1 x l n", "5 v 2 y l n"];
  assert.deepEqual([tableOf(page), lastStep(page), page.evaluate("state.editSteps.length")], [moved, ["cells", "paste", 8], 1]);
  assert.equal(noticeOf(page), "剪切的 2 行 × 2 列贴到了这里，原来的地方清空了 · 撤销");
  assert.deepEqual([v400Json(page, "readDataCopyPlace()"), blockOf(page)], [null, [3, 4, 2, 3]]);
  switchLanguage(page, "en");
  assert.match(noticeOf(page), /^Moved 2 rows × 2 columns here; the old cells are now blank/);
  switchLanguage(page, "zh");
  page.evaluate("undoTableStep()");
  assert.equal(isImported(page), true);
  page.evaluate("redoTableStep()");
  assert.deepEqual(tableOf(page), moved);
  // Pasted again it is a copy.
  pasteAt(page, "2, 4", text);
  assert.deepEqual([tableOf(page).slice(2), noticeOf(page)], [["3 z 30 r 1 x", "4 w 1 x 2 y", "5 v 2 y l n"], "粘贴了 2 行 × 2 列（4 格） · 撤销"]);
});

test("v4.9.0 cut: one cell; where the old and the new place overlap what is pasted stands; rows past the end are added in the same step", async () => {
  const page = await mousePage();
  let text = cutAt(page, "0, 1");
  assert.equal(barOf(page), "剪切了 1 格，贴到这张表里时原来的地方才清空");
  pasteAt(page, "2, 1", text);
  assert.deepEqual([tableOf(page)[0], tableOf(page)[2], noticeOf(page)], ["1  10 p k m", "3 x 30 r l n", "剪切的 1 格贴到了这里，原来的地方清空了 · 撤销"]);
  page.evaluate("undoTableStep()");
  text = cutAt(page, "0, 0", "2, 1");
  pasteAt(page, "1, 1", text);
  assert.deepEqual(tableOf(page), ["  10 p k m", " 1 x q k m", " 2 y r l n", "4 3 z s l n", "5 v 50 t l n"]);
  page.evaluate("undoTableStep()");
  text = cutAt(page, "3, 0", "4, 1");
  pasteAt(page, "4, 2", text);
  assert.deepEqual([tableOf(page), lastStep(page)[0], page.evaluate("state.editSteps.length")], [["1 x 10 p k m", "2 y 20 q k m", "3 z 30 r l n", "  40 s l n", "  4 w l n", "  5 v  "], "addRows", 1]);
  page.evaluate("undoTableStep()");
  assert.equal(isImported(page), true);
  // On its own place nothing changes, and it is over.
  text = cutAt(page, "0, 0", "1, 1");
  pasteAt(page, "0, 0", text);
  assert.deepEqual([isImported(page), v400Json(page, "state.dataCut")], [true, null]);
});

test("v4.9.0 cut: cells with no place (past the last column, on a removed one) stay where they were, and how many it says; one written over is said to be left out", async () => {
  const page = await mousePage();
  let text = cutAt(page, "0, 0", "2, 1");
  pasteAt(page, "0, 5", text);
  assert.deepEqual([tableOf(page).slice(0, 3), noticeOf(page)], [[" x 10 p k 1", " y 20 q k 2", " z 30 r l 3"], "剪切的 3 行 × 2 列贴到了这里；有 3 格没有地方贴，还在原处 · 撤销"]);
  switchLanguage(page, "en");
  assert.match(noticeOf(page), /^Moved 3 rows × 2 columns here; 3 cells had no place here and stay where they were/);
  switchLanguage(page, "zh");
  page.evaluate('undoTableStep(); applyTableStep({ kind: "dropField", field: "d" })');
  text = cutAt(page, "0, 0", "0, 1");
  pasteAt(page, "4, 2", text);
  assert.deepEqual([tableOf(page)[0], tableOf(page)[4], noticeOf(page)], [" x 10 p k m", "5 v 1 t l n", "剪切的 1 行 × 2 列贴到了这里；有 1 格没有地方贴，还在原处 · 撤销"]);
  page.evaluate("undoTableStep()");
  // e and f onto f: f's own text had no place, and e's is on it now.
  text = cutAt(page, "0, 4", "0, 5");
  pasteAt(page, "0, 5", text);
  assert.deepEqual([tableOf(page)[0], noticeOf(page)], ["1 x 10 p  k", "剪切的 1 行 × 2 列贴到了这里，原来的地方清空了。超出表格的 1 列没有粘贴（这里不能加列）。 · 撤销"]);
});

test("v4.9.0 cut: on a block it is pasted once from its top left cell; one cell does not fill it", async () => {
  const page = await mousePage();
  let text = cutAt(page, "0, 0");
  page.evaluate("selectDataCell(4, 3); extendDataRange(2, 2)");
  v41hPaste(page, text);
  assert.deepEqual(tableOf(page), [" x 10 p k m", "2 y 20 q k m", "3 z 1 r l n", "4 w 40 s l n", "5 v 50 t l n"]);
  page.evaluate("undoTableStep()");
  text = cutAt(page, "0, 0", "0, 1");
  page.evaluate("selectDataCell(1, 2); extendDataRange(4, 5)");
  v41hPaste(page, text);
  assert.deepEqual(tableOf(page), ["  10 p k m", "2 y 1 x k m", "3 z 30 r l n", "4 w 40 s l n", "5 v 50 t l n"]);
});

test("v4.9.0 cut: after Esc, a change or another list of rows it is only pasted, and it says so once", async () => {
  const late = "这次只贴上了，原来的地方没有清空：剪切以后按过 Esc，或者表又改过。";
  for (const between of ['handleDataCellInputKeydown({ key: "Escape", preventDefault() {} })', 'applyTableStep({ kind: "cells", cells: [{ index: 2, field: "f", value: "改" }] })', "state.dataView = null; state.dataCopyPlace.view = {}"]) {
    const page = await mousePage();
    const text = cutAt(page, "0, 0", "0, 1");
    page.evaluate(between);
    pasteAt(page, "4, 0", text);
    assert.deepEqual([tableOf(page)[0], tableOf(page)[4], textOf(page, "dataEditMessage")], ["1 x 10 p k m", "1 x 50 t l n", late], between);
    pasteAt(page, "3, 0", text);
    assert.deepEqual([tableOf(page)[3], textOf(page, "dataEditMessage")], ["1 x 40 s l n", ""]);
  }
  const page = await mousePage();
  const text = cutAt(page, "0, 0", "0, 1");
  // Other cells copied, or another text pasted: the cut is over.
  page.evaluate("selectDataCell(4, 4)");
  const other = copyKeys(page);
  pasteAt(page, "4, 5", other);
  assert.deepEqual([tableOf(page)[4], tableOf(page)[0], textOf(page, "dataEditMessage")], ["5 v 50 t l l", "1 x 10 p k m", ""]);
  assert.equal(text, "1\tx");
});

test("v4.9.0 cut: not the cells of deleted rows and removed columns; over 200,000 it says so; a paste refused keeps the cut", async () => {
  const page = await mousePage();
  page.evaluate('applyTableStep({ kind: "dropField", field: "b" }); applyTableStep({ kind: "deleteRows", rows: [1] })');
  const text = cutAt(page, "0, 0", "2, 2");
  assert.deepEqual([text, barOf(page)], ["1\t10\r\n3\t30", "剪切了 2 行 × 2 列，贴到这张表里时原来的地方才清空"]);
  pasteAt(page, "3, 3", text);
  assert.deepEqual(tableOf(page), [" x  p k m", "2 y 20 q k m", " z  r l n", "4 w 40 1 l 10", "5 v 50 3 l 30"]);
  page.evaluate("undoTableStep()");
  // A cell of a removed column: copied, not cut.
  assert.equal(cutAt(page, "0, 1"), "x");
  assert.deepEqual([v400Json(page, "state.dataCut"), textOf(page, "dataEditMessage")], [null, "「b」这一列已去掉，恢复这一列后才能改。"]);
  // Onto the removed column alone nothing is pasted; the cut waits.
  const one = cutAt(page, "0, 0");
  pasteAt(page, "4, 1", one);
  assert.equal(page.evaluate("Boolean(state.dataCut)"), true);
  pasteAt(page, "4, 0", one);
  assert.deepEqual([tableOf(page)[0], tableOf(page)[4]], [" x 10 p k m", "1 v 50 t l n"]);
  page.evaluate("undoTableStep(); globalThis.__judge = judgeStepSize; judgeStepSize = (count) => (count > 3 ? \"ask\" : \"ok\")");
  assert.equal(cutAt(page, "3, 0", "4, 2"), null);
  assert.equal(barOf(page), "要剪切 4 格，太多了，请少选一些。");
  switchLanguage(page, "en");
  assert.equal(barOf(page), "That is 4 cells to cut; select fewer.");
  switchLanguage(page, "zh");
  // The size is of what is pasted, not of what is cleared with it.
  const three = cutAt(page, "3, 3", "3, 5");
  pasteAt(page, "4, 3", three);
  assert.deepEqual([tableOf(page)[3], tableOf(page)[4]], ["4 w 40   ", "5 v 50 s l n"]);
});

// ---- The corner square ----
// A fill as the square does it: the block, then the row it is dragged to (null: a double-click).
const dragFill = (page, from, to, down) => {
  page.evaluate(`selectDataCell(${from})${to ? `; extendDataRange(${to})` : ""}`);
  if (down === null) return page.fire("dataFillHandle", "dblclick", { preventDefault() {} });
  page.evaluate("globalThis.requestAnimationFrame = window.requestAnimationFrame = () => 1; findDataCellAt = () => __under");
  page.fire("dataFillHandle", "mousedown", { button: 0, clientX: 1, clientY: 1, preventDefault() {}, stopPropagation() {} });
  page.evaluate(`globalThis.__under = { row: ${down}, col: 0 }; handleDataFillMove({ buttons: 1, clientX: 1, clientY: 1 })`);
  const words = barOf(page);
  page.evaluate("endDataFillDrag()");
  return words;
};
// (d keeps the rows that are blank in a, b and c: a blank row is not imported.)
const fillPage = (texts, options = {}) => v41hPage({ text: `a,b,c,d\n${texts.map((line) => `${line.includes(",") ? line : `${line},x,y`},·`).join("\n")}\n`, cell: [0, 0], ...options });
const columnOf = (page, field) => v400Json(page, `getDataAreaRows().map((row) => row[${JSON.stringify(field)}] ?? "")`);

test("v4.9.0 series: what counts on and what does not", async () => {
  const page = await mousePage();
  const next = (texts, count = 1) => v400Json(page, `(() => { const series = readFillSeries(${JSON.stringify(texts)}); return series && series(${count}); })()`);
  for (const [texts, want, count] of [
    [["0098", "0099"], "0100"], [["A9"], "A10"], [["1班", "2班"], "3班"], [["2026/1/1", "2026/2/1"], "2026/3/1"], [["2026-12-31"], "2027-01-01"],
    [["110101199003071234"], "110101199003071235"], [["1", "2"], "3"], [["1", "3"], "7", 2], [["10", "8"], "6"], [["¥10", "¥20"], "¥30"], [["A09"], "A10"],
    [["SKU-1", "SKU-2"], "SKU-3"], [["10%", "20%"], "30%"], [["2026-01-28", "2026-02-28"], "2026-03-28"], [["2026-01-30", "2026-01-31"], "2026-02-01"],
    [["2026.12.30", "2026.12.31"], "2027.1.1"], [["2024/2/28"], "2024/2/29"], [["2026/12/1", "2027/12/1"], "2028/12/1"], [["2026-01-03", "2026-01-01"], "2025-12-30"],
    [["9".repeat(30)], `1${"0".repeat(30)}`], [["第1页共5页", "第1页共6页"], "第1页共7页"],
    [["1.5"], null], [["销售部"], null], [["1", "2", "4"], null], [["3", "2", "1", "0"], null], [["5", "5"], null], [[""], null], [["1", ""], null], [["A1", "B2"], null],
    [["1,200"], null], [["-5"], null], [["¥-5"], null], [["10:30"], null], [["2026-12"], null], [["1e5"], null], [["2026-02-30"], null], [["2026-01-01", "2026/1/2"], null], [["9999-12-31"], null]
  ]) assert.equal(next(texts, count), want, `${texts.join()} → ${want}`);
  // Below zero: the column is copied, all of it.
  assert.deepEqual(v400Json(page, `(() => { const series = readFillSeries(["5", "4", "3"]); const column = { texts: ["5", "4", "3"], series }; return [3, 5].map((count) => Array.from({ length: count }, (_, place) => fillTextAt(column, place, count, true))); })()`), [["2", "1", "0"], ["5", "4", "3", "5", "4"]]);
});

test("v4.9.0 square: one cell is copied down, several that go on evenly count on; before letting go it says which, after it the other way is one press; one step", async () => {
  const page = await fillPage(["1", "2", "", "", "", "", ""]);
  assert.equal(dragFill(page, "0, 0", "1, 0", 4), "松开后接着数，填 3 格：3、4、5");
  assert.deepEqual([columnOf(page, "a"), barOf(page), textOf(page, "dataFillOther"), blockOf(page)], [["1", "2", "3", "4", "5", "", ""], "接着数，填了 3 格", "改成照抄", [0, 4, 0, 0]]);
  assert.deepEqual([lastStep(page), isHidden(page, "dataRangeUndo"), isHidden(page, "dataFillOther")], [["cells", "typed", 3], false, false]);
  switchLanguage(page, "en");
  assert.deepEqual([barOf(page), textOf(page, "dataFillOther")], ["Counted on in 3 cells", "Copy instead"]);
  switchLanguage(page, "zh");
  page.fire("dataFillOther", "click", {});
  assert.deepEqual([columnOf(page, "a"), barOf(page), textOf(page, "dataFillOther"), page.evaluate("state.editSteps.length")], [["1", "2", "1", "2", "1", "", ""], "照抄，填了 3 格", "改成接着数（3、4…）", 1]);
  switchLanguage(page, "en");
  assert.deepEqual([barOf(page), textOf(page, "dataFillOther")], ["Copied into 3 cells", "Count on instead (3, 4…)"]);
  switchLanguage(page, "zh");
  page.evaluate("undoTableStep()");
  assert.deepEqual([isImported(page), isHidden(page, "dataFillOther")], [true, true]);
  // One cell: copied; six at once show the first two and the last.
  assert.equal(dragFill(page, "0, 0", null, 6), "松开后照抄，填 6 格：1、1 … 1");
  assert.deepEqual([columnOf(page, "a"), textOf(page, "dataFillOther")], [["1", "1", "1", "1", "1", "1", "1"], "改成接着数（2、3…）"]);
  page.fire("dataFillOther", "click", {});
  assert.deepEqual(columnOf(page, "a"), ["1", "2", "3", "4", "5", "6", "7"]);
  // Unevenly: copied, group after group, and no other way.
  page.evaluate("undoTableStep()");
  dragFill(page, "0, 1", "1, 2", 3);
  assert.deepEqual([barOf(page), isHidden(page, "dataFillOther")], ["这些格已经是这样了，没有要改的。", true]);
});

test("v4.9.0 square: Esc while it is dragged fills nothing and leaves the cells chosen; with no drag the key is not taken", async () => {
  const page = await fillPage(["1", "2", "", "", ""]);
  const escape = () => v400Json(page, `(() => { const did = []; handleDataFillKey({ key: "Escape", preventDefault() { did.push("prevent"); }, stopPropagation() { did.push("stop"); } }); return did; })()`);
  assert.deepEqual(escape(), []);
  page.evaluate("selectDataCell(0, 0); extendDataRange(1, 0); globalThis.requestAnimationFrame = window.requestAnimationFrame = () => 1; findDataCellAt = () => ({ row: 4, col: 0 })");
  page.fire("dataFillHandle", "mousedown", { button: 0, clientX: 1, clientY: 1, preventDefault() {}, stopPropagation() {} });
  page.evaluate("handleDataFillMove({ buttons: 1, clientX: 1, clientY: 1 })");
  assert.equal(barOf(page), "松开后接着数，填 3 格：3、4、5");
  assert.deepEqual(escape(), ["prevent", "stop"]);
  page.evaluate("handleDataFillMove({ buttons: 1, clientX: 1, clientY: 1 }); endDataFillDrag()");
  assert.deepEqual([columnOf(page, "a"), blockOf(page), page.evaluate("state.editSteps.length"), isImported(page)], [["1", "2", "", "", ""], [0, 1, 0, 0], 0, true]);
});

test("v4.9.0 square: each column by itself; deleted rows are passed over; up or on itself nothing is filled", async () => {
  const page = await fillPage(["1,甲,2026-01-31", "2,乙,2026-02-01", ",,", ",,", ",,", ",,"]);
  page.evaluate('applyTableStep({ kind: "deleteRows", rows: [3] })');
  assert.equal(dragFill(page, "0, 0", "1, 2", 5), "松开后接着数，填 9 格：3、4、5");
  assert.deepEqual(tableRows(page), ["1 甲 2026-01-31", "2 乙 2026-02-01", "3 甲 2026-02-02", "  ", "4 乙 2026-02-03", "5 甲 2026-02-04"]);
  page.evaluate("undoTableStep()");
  assert.equal(dragFill(page, "2, 0", "4, 0", 1), "选了 3 行 × 1 列，其中 1 格在删掉的行或去掉的列里，不会改");
  assert.equal(page.evaluate("state.editSteps.length"), 2, "the step undone is still there to redo");
  assert.equal(page.evaluate("state.editPosition"), 1);
  function tableRows(target) { return v400Json(target, 'getDataAreaRows().map((row) => ["a", "b", "c"].map((field) => row[field] ?? "").join(" "))'); }
});

test("v4.9.0 square: with 只看有问题的行 only the rows listed are filled", async () => {
  const page = await fillPage(["约1", "2", "约3", "4", "约5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16"]);
  page.evaluate("toggleDataView()");
  assert.deepEqual(v400Json(page, "state.dataView.rows"), [0, 2, 4]);
  dragFill(page, "0, 0", null, 4);
  assert.deepEqual(columnOf(page, "a").slice(0, 6), ["约1", "2", "约1", "4", "约1", "6"]);
});

test("v4.9.0 square: a double-click fills to the next cell with a text, in any column, over pages; right above one nothing, and it says so", async () => {
  const page = await fillPage(["1,x,y", "2,x,y", ",,", ",,", ",,z", ",,", "9,,"]);
  dragFill(page, "0, 0", "1, 0", null);
  assert.deepEqual(columnOf(page, "a"), ["1", "2", "3", "4", "5", "6", "9"]);
  page.evaluate("undoTableStep()");
  dragFill(page, "0, 0", "1, 2", null);
  assert.deepEqual([columnOf(page, "a"), columnOf(page, "c")], [["1", "2", "3", "4", "", "", "9"], ["y", "y", "y", "y", "z", "", ""]]);
  page.evaluate("undoTableStep()");
  dragFill(page, "0, 0", null, null);
  assert.deepEqual([barOf(page), isImported(page)], ["下面一格已经有字，没有填。要盖掉，按住小方块往下拖。", true]);
  switchLanguage(page, "en");
  assert.equal(barOf(page), "The cell below is not blank, so nothing was filled. To replace it, drag the square down.");
  switchLanguage(page, "zh");
  // Under the last row there is nothing to say.
  dragFill(page, "6, 0", null, null);
  assert.equal(barOf(page), "");
  const long = await v41hPage({ text: `a,b\n1,x\n2,x\n${",x\n".repeat(200)}7,x\n`, cell: [0, 0] });
  dragFill(long, "0, 0", "1, 0", null);
  assert.deepEqual([columnOf(long, "a").slice(200), long.evaluate("state.dataPage"), long.evaluate("state.editSteps.length")], [["201", "202", "7"], 1, 1]);
  long.evaluate('undoTableStep(); judgeStepSize = (count) => (count > 199 ? "ask" : "ok")');
  dragFill(long, "0, 0", "1, 0", null);
  assert.deepEqual([barOf(long), isImported(long)], ["要填 200 格，太多了，请少选一些。", true]);
});

test("v4.9.0 square: there with a cell or a block that can change; not while one is typed in, on the row to add, with a panel, whole columns, its end on another page or a touch screen", async () => {
  const page = await v41hPage({ text: `a,b\n${Array.from({ length: 120 }, (_, index) => `${index},x`).join("\n")}\n`, cell: [0, 0] });
  placeHeads(page);
  const shown = (code) => { page.evaluate(code); return !isHidden(page, "dataFillHandle"); };
  assert.equal(shown("selectDataCell(1, 1)"), true);
  assert.equal(shown("extendDataRange(4, 1)"), true);
  assert.equal(shown("startDataCellEdit(1, 1)"), false);
  assert.equal(shown("cancelDataCellEdit(); selectDataCell(1, 1)"), true);
  assert.equal(shown("extendDataRange(70, 1); openDataViewRow(0); renderDataArea()"), false);
  assert.equal(shown("selectDataCell(120, 0)"), false);
  clickHead(page, "column", 0);
  page.evaluate('goToDataPage("last")');
  assert.equal(isHidden(page, "dataFillHandle"), true);
  clickHead(page, "row", 119);
  assert.equal(isHidden(page, "dataFillHandle"), false);
  assert.equal(shown('applyTableStep({ kind: "deleteRows", rows: [119] }); renderDataArea()'), false);
  assert.equal(shown("selectDataCell(1, 1); openDataColumnMenu = () => false; state.dataBatch = {}; paintDataCellSelection(); state.dataBatch = null"), false);
  assert.equal(shown("selectDataCell(1, 1); window.matchMedia = (query) => ({ matches: query === TOUCH_QUERY }); selectDataCell(1, 1)"), false);
});

test("v4.9.0 square style: it takes the pointer, the frame of what it fills does not; both, and the cells' menu, are not printed", () => {
  const css = repoFile("style.css").toString("utf8").replace(/\r\n/g, "\n");
  const rule = (selector) => css.slice(css.indexOf(`\n${selector} {`), css.indexOf("}", css.indexOf(`\n${selector} {`)));
  assert.match(rule(".data-fill-handle"), /width: 9px;\n {2}height: 9px;/);
  assert.doesNotMatch(rule(".data-fill-handle"), /pointer-events/);
  assert.match(rule(".data-fill-box"), /pointer-events: none;/);
  const print = css.slice(css.indexOf("@media print {"));
  assert.match(print, /\.data-fill-handle,\n {2}\.data-fill-box \{\n {4}display: none;/);
  assert.match(print, /\.data-row-menu,/);
});

// ---- Find ----
const FIND_TABLE = "名称,数量,备注Ab\n苹果,1,ab\n香蕉,2,\n苹果汁,3,AB c\n梨,4,苹果\n橙,5,x\n";
const findPage = async (text = FIND_TABLE, options = {}) => {
  const page = await v41hPage({ text, cell: [0, 0], ...options });
  page.evaluate('dom.dataTable.offsetParent = {}; document.body.dataset.module = "dataSection"; globalThis.__focused = ""; dom.dataFindText.focus = () => { __focused = "find"; }');
  return page;
};
const pressFind = (page, key = "f", more = {}) => page.evaluate(`(() => { let taken = false; handleDataFindKey({ key: "${key}", ctrlKey: true, target: ${more.inBox ? "dom.dataFindText" : "{}"}, preventDefault() { taken = true; }, ...${JSON.stringify(more)} }); return taken; })()`);
const findText = (page, text) => { page.evaluate(`dom.dataFindText.value = ${JSON.stringify(text)}`); page.fire("dataFindText", "input", { isComposing: false }); };
const findEnter = (page, shiftKey = false) => page.fire("dataFindText", "keydown", { key: "Enter", shiftKey, preventDefault() {} });
const findOf = (page) => [textOf(page, "dataFindCount"), v400Json(page, "state.dataCell && [state.dataCell.row, state.dataCell.col]")];
const isFinding = (page) => page.evaluate("Boolean(state.dataFind)") && !isHidden(page, "dataFind") && page.evaluate('dom.dataBars.classList.contains("is-finding")');

test("v4.9.0 find: Ctrl + F opens the bar, pressed again in its box it is the browser's; not on another page, behind a question or a panel, with the export panel open", async () => {
  const page = await findPage();
  assert.deepEqual([pressFind(page), isFinding(page), page.evaluate("__focused"), textOf(page, "dataFindNote")], [true, true, "find", "再按一次 Ctrl + F 用浏览器的查找"]);
  assert.deepEqual([pressFind(page, "f", { inBox: true }), isFinding(page)], [false, true]);
  assert.deepEqual([pressFind(page), pressFind(page, "F")], [true, true], "from the table again: back in the box");
  switchLanguage(page, "en");
  assert.equal(textOf(page, "dataFindNote"), "Press Ctrl + F again for the browser’s own search");
  switchLanguage(page, "zh");
  page.fire("dataFind", "keydown", { key: "Escape", preventDefault() {} });
  assert.deepEqual([isFinding(page), page.evaluate('dom.dataBars.classList.contains("is-finding")')], [false, false]);
  for (const [name, on, off] of [
    ["another page", 'document.body.dataset.module = "overviewSection"', 'document.body.dataset.module = "dataSection"'],
    ["the export panel", "state.exportPanel = {}", "state.exportPanel = null"],
    ["a panel", "state.dataBatch = {}", "state.dataBatch = null"],
    ["the menu of types", "state.fieldTypeMenu = {}", "state.fieldTypeMenu = null"],
    ["no table on the page", "dom.dataTable.offsetParent = null", "dom.dataTable.offsetParent = {}"],
    ["the question before another file", "globalThis.__open = isLeaveDialogOpen; isLeaveDialogOpen = () => true", "isLeaveDialogOpen = __open"]
  ]) {
    page.evaluate(on);
    assert.deepEqual([pressFind(page), pressFind(page, "h"), isFinding(page)], [false, false, false], name);
    page.evaluate(off);
  }
  assert.deepEqual([pressFind(page, "f", { shiftKey: true }), pressFind(page, "f", { altKey: true }), pressFind(page, "f", { ctrlKey: false }), pressFind(page, "f", { ctrlKey: false, metaKey: true })], [false, false, false, true]);
});

test("v4.9.0 find: a part of the text in any case, names first, then from the selected cell on; Enter and Shift + Enter go round, the count says where", async () => {
  const page = await findPage();
  page.evaluate("selectDataCell(1, 0)");
  pressFind(page);
  findText(page, "苹果");
  assert.deepEqual([findOf(page), page.evaluate("__focused")], [["第 2 处，共 3 处", [2, 0]], "find"]);
  findEnter(page);
  assert.deepEqual(findOf(page), ["第 3 处，共 3 处", [3, 2]]);
  findEnter(page);
  assert.deepEqual(findOf(page), ["第 1 处，共 3 处", [0, 0]]);
  findEnter(page, true);
  assert.deepEqual(findOf(page), ["第 3 处，共 3 处", [3, 2]]);
  page.fire("dataFindPrev", "click", {});
  assert.deepEqual(findOf(page), ["第 2 处，共 3 处", [2, 0]]);
  page.fire("dataFindNext", "click", {});
  assert.deepEqual(findOf(page), ["第 3 处，共 3 处", [3, 2]]);
  // Another cell selected since: on from there.
  page.evaluate("selectDataCell(1, 1)");
  findEnter(page);
  assert.deepEqual(findOf(page)[1], [2, 0]);
  page.evaluate("selectDataCell(1, 1)");
  findEnter(page, true);
  assert.deepEqual(findOf(page)[1], [0, 0]);
  findText(page, "ab");
  assert.deepEqual([findOf(page), textOf(page, "dataFindNote")], [["第 1 处，共 3 处", null], "这一处是列名"]);
  switchLanguage(page, "en");
  assert.deepEqual([textOf(page, "dataFindCount"), textOf(page, "dataFindNote")], ["1 of 3", "This one is a column name"]);
  switchLanguage(page, "zh");
  findEnter(page);
  assert.deepEqual([findOf(page), textOf(page, "dataFindNote")], [["第 2 处，共 3 处", [0, 2]], ""]);
  findText(page, "没有的字");
  assert.deepEqual([textOf(page, "dataFindCount"), page.elements.get("dataFindNext").disabled, page.elements.get("dataFindPrev").disabled], ["没有找到", true, true]);
  switchLanguage(page, "en");
  assert.equal(textOf(page, "dataFindCount"), "Not found");
  findText(page, "");
  assert.equal(textOf(page, "dataFindCount"), "");
});

test("v4.9.0 find: it goes over pages; the name of now is found; a change of the table changes the count; another page of the app or another file closes it", async () => {
  const page = await findPage(`a,b\n${Array.from({ length: 120 }, (_, index) => `${index % 60 === 59 ? "找我" : "甲"},${index}`).join("\n")}\n`);
  pressFind(page);
  findText(page, "找我");
  assert.deepEqual([findOf(page), page.evaluate("state.dataPage")], [["第 1 处，共 2 处", [59, 0]], 2]);
  findEnter(page);
  assert.deepEqual([findOf(page), page.evaluate("state.dataPage")], [["第 2 处，共 2 处", [119, 0]], 3]);
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 3, field: "a", value: "找我了" }] }); renderDataArea()');
  assert.deepEqual(findOf(page), ["第 3 处，共 3 处", [119, 0]]);
  page.evaluate('renameDataColumn("b", "也找我")');
  assert.deepEqual(findOf(page)[0], "第 4 处，共 4 处");
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 119, field: "a", value: "x" }] }); renderDataArea()');
  assert.deepEqual(findOf(page)[0], "共 3 处");
  switchLanguage(page, "en");
  assert.equal(findOf(page)[0], "3 found");
  switchLanguage(page, "zh");
  page.evaluate('showModule("overviewSection")');
  assert.equal(isFinding(page), false);
  page.evaluate('showModule("dataSection"); document.body.dataset.module = "dataSection"');
  pressFind(page);
  assert.equal(page.evaluate("dom.dataFindText.value"), "找我", "the text is still there");
  page.evaluate('commitTabularData(["a"], [{ a: "1" }], "b.csv", beginImport())');
  assert.deepEqual([page.evaluate("state.dataFind"), isHidden(page, "dataFind"), page.evaluate("dom.dataFindText.value")], [null, true, ""]);
});

test("v4.9.0 find: with 只看有问题的行 only the rows shown, and it says so; 找整张表 searches every row", async () => {
  const page = await findPage("a,b\n约1,甲\n2,甲\n3,甲\n4,甲\n5,甲\n6,甲\n7,甲\n8,甲\n9,甲\n10,甲\n");
  page.evaluate("toggleDataView()");
  assert.deepEqual(v400Json(page, "state.dataView.rows"), [0]);
  pressFind(page);
  findText(page, "甲");
  assert.deepEqual([findOf(page)[0], textOf(page, "dataFindNote"), isHidden(page, "dataFindAll")], ["第 1 处，共 1 处", "只找了显示着的行 · ", false]);
  switchLanguage(page, "en");
  assert.equal(textOf(page, "dataFindNote"), "Only the rows shown were searched · ");
  switchLanguage(page, "zh");
  page.fire("dataFindAll", "click", {});
  assert.deepEqual([findOf(page)[0], textOf(page, "dataFindNote"), isHidden(page, "dataFindAll"), page.evaluate("state.dataView")], ["第 1 处，共 10 处", "", true, null]);
});

test("v4.9.0 find: 替换… and Ctrl + H open 查找替换 on the whole table, with the text of the bar", async () => {
  const page = await findPage();
  pressFind(page);
  findText(page, "苹果");
  page.fire("dataFindReplace", "click", {});
  assert.deepEqual(v400Json(page, "[state.dataBatch.kind, state.dataBatch.choices.replace, dom.dataReplaceFind.value, dom.dataReplaceScope.value, state.dataBatch.count, state.dataFind]"), ["replace", { find: "苹果", with: "", all: true, whole: false, matchCase: false }, "苹果", "all", 3, null]);
  page.evaluate("closeDataBatch()");
  assert.equal(pressFind(page, "h"), true);
  assert.deepEqual(v400Json(page, "[state.dataBatch.kind, dom.dataReplaceFind.value, dom.dataReplaceScope.value]"), ["replace", "", "all"]);
  page.evaluate("closeDataBatch()");
  // From the column's menu: on its column, as before.
  page.evaluate('openDataBatch("replace", { module: "dataSection", field: "名称" })');
  assert.deepEqual(v400Json(page, "[state.dataBatch.choices.replace.all, dom.dataReplaceScope.value]"), [false, "one"]);
});

test("v4.9.0 find: a large table is searched when the typing pauses; Enter does not wait; a bar closed or typed in meanwhile is left alone; letters of an IME are not searched", async () => {
  const page = await findPage();
  page.evaluate("globalThis.__timers = []; globalThis.setTimeout = window.setTimeout = (run) => { __timers.push(run); return __timers.length; }; globalThis.__rowCount = countTableRows; countTableRows = () => 100000");
  pressFind(page);
  findText(page, "苹");
  assert.deepEqual([textOf(page, "dataFindCount"), page.evaluate("Boolean(state.dataFind.looking)"), page.elements.get("dataFindNext").disabled], ["", true, true]);
  findText(page, "苹果汁");
  page.evaluate("countTableRows = __rowCount; __timers.shift()()");
  assert.equal(textOf(page, "dataFindCount"), "", "the pause of the text typed before");
  page.evaluate("__timers.shift()()");
  assert.equal(textOf(page, "dataFindCount"), "第 1 处，共 1 处");
  page.evaluate("countTableRows = () => 100000");
  findText(page, "苹果");
  page.evaluate("countTableRows = __rowCount");
  findEnter(page);
  assert.equal(textOf(page, "dataFindCount"), "第 2 处，共 3 处");
  page.evaluate("closeDataFind(); __timers.forEach((run) => run())");
  assert.equal(page.evaluate("state.dataFind"), null);
  pressFind(page);
  page.evaluate('dom.dataFindText.value = "li"');
  page.fire("dataFindText", "input", { isComposing: true });
  assert.notEqual(page.evaluate("state.dataFind.wanted"), "li");
  page.evaluate('dom.dataFindText.value = "梨"');
  page.fire("dataFindText", "compositionend", {});
  assert.equal(textOf(page, "dataFindCount"), "第 1 处，共 1 处");
});

// ---- The writings a column has already ----
const SUGGEST_TABLE = `部门,金额,多行\n${["销售部", "销售部", "销售部", "市场部", "市场部", "售后部", "售后部", "售后部", "售后部", "财务部", "销售二部", "销售二部"].map((text, index) => `${text},${index % 3},"a\nb"`).join("\n")}\n`;
const suggestOf = (page) => (page.evaluate("Boolean(state.dataSuggest)") && !isHidden(page, "dataSuggest") ? v400Json(page, "[state.dataSuggest.items.map(({ text, count }) => text + count), state.dataSuggest.at]") : null);
const editType = (page, text, more = {}) => { page.evaluate(`dom.dataCellEditor.value = ${JSON.stringify(text)}`); page.fire("dataCellEditor", "input", { isComposing: false, ...more }); };
const editKey = (page, key, more = {}) => { let taken = false; page.fire("dataCellEditor", "keydown", { key, preventDefault() { taken = true; }, stopPropagation() {}, ...more }); return taken; };

test("v4.9.0 suggest: those that begin with the text first, then those that have it, the most used first; not a writing used once, the text itself, a number column, or a touch screen", async () => {
  const page = await v41hPage({ text: SUGGEST_TABLE, cell: [9, 0] });
  page.evaluate('startDataCellEdit(9, 0, "售")');
  assert.deepEqual(suggestOf(page), [["售后部4", "销售部3", "销售二部2"], -1]);
  const html = page.elements.get("dataSuggest").innerHTML;
  assert.match(html, /^<p>这一列已有的写法<\/p>/);
  assert.match(html, /<span>售后部<\/span><small>4<\/small>/);
  assert.match(html, /点一下，或按 Alt \+ ↓ 选<\/p>$/);
  editType(page, "财务");
  assert.equal(suggestOf(page), null, "used once");
  editType(page, "销售部");
  assert.equal(suggestOf(page), null, "as it is typed");
  editType(page, "销售二");
  assert.deepEqual(suggestOf(page), [["销售二部2"], -1]);
  editType(page, "部");
  assert.deepEqual(suggestOf(page)[0], ["售后部4", "销售部3", "市场部2", "销售二部2"]);
  editType(page, "");
  assert.equal(suggestOf(page), null);
  page.evaluate('cancelDataCellEdit(); startDataCellEdit(9, 1, "1")');
  assert.equal(suggestOf(page), null, "a number column");
  page.evaluate('cancelDataCellEdit(); startDataCellEdit(9, 2, "a")');
  assert.equal(suggestOf(page), null, "a line break in it");
  page.evaluate('cancelDataCellEdit(); window.matchMedia = (query) => ({ matches: query === TOUCH_QUERY }); startDataCellEdit(9, 0, "售")');
  assert.equal(suggestOf(page), null, "touch");
  const numbers = await v41hPage({ text: `a,b\n${Array.from({ length: 12 }, (_, index) => `x${index},${10 + (index % 3)}`).join("\n")}\n`, cell: [0, 1] });
  numbers.evaluate('startDataCellEdit(0, 1, "1")');
  assert.deepEqual([v400Json(numbers, 'getFieldProfile("b").typeKey'), suggestOf(numbers)], ["numeric", null], "numbers used often");
  const many = await v41hPage({ text: `a,b\n${["长".repeat(61), "长".repeat(60), "长1", "长2", "长3", "长4", "长5", "长6"].flatMap((text) => [text, text]).map((text) => `${text},x`).join("\n")}\n`, cell: [0, 0] });
  many.evaluate('startDataCellEdit(0, 0, "长")');
  assert.deepEqual(suggestOf(many)[0].map((text) => text.length), [61, 3, 3, 3, 3, 3]);
});

test("v4.9.0 suggest: a whole word typed that has one of the column's writings inside lists it, as an input method types 市场部门 at once", async () => {
  const page = await v41hPage({ text: SUGGEST_TABLE, cell: [9, 0] });
  page.evaluate('startDataCellEdit(9, 0, "市场部门")');
  assert.deepEqual(suggestOf(page), [["市场部2"], -1]);
  // Another word around it: not when the writing is half of it or less.
  editType(page, "新市场部部长");
  assert.equal(suggestOf(page), null);
  editType(page, "新市场部长");
  assert.deepEqual(suggestOf(page), [["市场部2"], -1]);
  // A writing the column has: no other one is meant.
  const cities = await v41hPage({ text: `a,b\n${["上海", "上海", "上海市", "上海市", "上", "上"].map((text) => `${text},x`).join("\n")}\n`, cell: [0, 0] });
  cities.evaluate('startDataCellEdit(0, 0, "上海市")');
  assert.equal(suggestOf(cities), null);
  editType(cities, "上海");
  assert.deepEqual(suggestOf(cities), [["上海市2"], -1]);
  editType(cities, "上海市区");
  assert.deepEqual(suggestOf(cities), [["上海市2"], -1]);
  editType(cities, "上街");
  assert.equal(suggestOf(cities), null, "one letter is no word");
});

test("v4.9.0 suggest: Alt + ↓ goes in, ↑ ↓ choose, Enter puts it in and goes down; Esc closes only the list; a press takes one; both languages", async () => {
  const page = await v41hPage({ text: SUGGEST_TABLE, cell: [9, 0] });
  page.evaluate('startDataCellEdit(9, 0, "售")');
  assert.deepEqual([editKey(page, "ArrowDown", { altKey: true }), suggestOf(page)[1]], [true, 0]);
  assert.match(page.elements.get("dataSuggest").innerHTML, /↑ ↓ 换，Enter 用这个<\/p>$/);
  editKey(page, "ArrowDown");
  assert.equal(suggestOf(page)[1], 1);
  editKey(page, "ArrowUp");
  editKey(page, "ArrowUp");
  assert.equal(suggestOf(page)[1], 2);
  assert.deepEqual([editKey(page, "Escape"), suggestOf(page), page.evaluate("dom.dataCellEditor.value"), page.evaluate("Boolean(state.dataCellEdit)")], [true, null, "售", true]);
  editType(page, "售");
  editKey(page, "ArrowDown", { altKey: true });
  editKey(page, "ArrowDown");
  editKey(page, "Enter");
  assert.deepEqual([page.evaluate('state.rows[9]["部门"]'), v400Json(page, "state.dataCell"), suggestOf(page), page.evaluate("state.editSteps.length")], ["销售部", { row: 10, col: 0 }, null, 1]);
  switchLanguage(page, "en");
  page.evaluate('startDataCellEdit(8, 0, "市")');
  assert.match(page.elements.get("dataSuggest").innerHTML, /^<p>Already in this column<\/p>.*Click one, or press Alt \+ ↓<\/p>$/);
  page.fire("dataSuggest", "click", { target: { closest: () => ({ dataset: { at: "0" } }) } });
  assert.equal(page.evaluate('state.rows[8]["部门"]'), "市场部");
});

test("v4.9.0 suggest: until the list is entered ↓, Enter, Tab and Esc do what they did; nothing while an IME composes", async () => {
  const after = async (key) => {
    const page = await v41hPage({ text: SUGGEST_TABLE, cell: [9, 0] });
    page.evaluate('startDataCellEdit(9, 0, "售")');
    assert.ok(suggestOf(page));
    editKey(page, key);
    assert.equal(suggestOf(page), null);
    return v400Json(page, '[state.rows[9]["部门"], state.dataCell.row, state.dataCell.col, state.dataCellEdit]');
  };
  assert.deepEqual([await after("ArrowDown"), await after("Enter"), await after("Tab"), await after("Escape")], [["售", 10, 0, null], ["售", 10, 0, null], ["售", 9, 1, null], ["财务部", 9, 0, null]]);
  const page = await v41hPage({ text: SUGGEST_TABLE, cell: [9, 0] });
  page.evaluate('startDataCellEdit(9, 0, "售")');
  page.fire("dataCellEditor", "compositionstart", {});
  assert.equal(suggestOf(page), null);
  editType(page, "售hou", { isComposing: true });
  assert.equal(suggestOf(page), null);
  editType(page, "售后", { isComposing: true });
  page.fire("dataCellEditor", "compositionend", {});
  assert.deepEqual(suggestOf(page), [["售后部4"], -1]);
});

// ---- Sums ----
test("v4.9.0 sums: columns whose names end in different units are not added up; whole rows neither; other brackets do not count", async () => {
  const sumOf = async (heads, code = "extendDataRange(1, 1)") => {
    const page = await v41hPage({ text: `${heads},名\n1,10,x\n2,20,y\n3,30,z\n`, cell: [0, 0] });
    page.evaluate(code);
    return textOf(page, "dataRangeSums");
  };
  const total = "求和 33 · 平均 8.25 · 4 个数";
  assert.equal(await sumOf("金额(元),运费（元）"), total);
  assert.equal(await sumOf("金额(元),天数"), "");
  assert.equal(await sumOf("重量(kg),数量(件)"), "");
  assert.equal(await sumOf("1月(预算),2月(实际)"), total);
  assert.equal(await sumOf("金额(元),天数", "extendDataRange(1, 0)"), "求和 3 · 平均 1.5 · 2 个数");
  assert.equal(await sumOf("金额(元),运费(CNY)"), total);
  assert.equal(await sumOf("Weight (LBS),Load (lb)"), total);
  assert.equal(await sumOf("金额(元),运费(USD)"), "");
  assert.equal(await sumOf("金额(万元),运费(元)"), "");
  const page = await v41hPage({ text: "a,b\n1,10\n2,20\n3,30\n", cell: [0, 0] });
  placeHeads(page);
  clickHead(page, "row", 1);
  assert.equal(textOf(page, "dataRangeSums"), "");
  clickHead(page, "column", 1);
  assert.equal(textOf(page, "dataRangeSums"), "求和 60 · 平均 20 · 3 个数");
});

test("v4.9.0 speed: the corner square is measured once, just before the page is painted; the marks' colors are asked for only while the find bar is open", async () => {
  const page = await v41hPage({ text: SUGGEST_TABLE, cell: [1, 0] });
  page.evaluate("globalThis.__frames = []; globalThis.requestAnimationFrame = window.requestAnimationFrame = (run) => __frames.push(run); globalThis.__edges = 0; { const read = moveDataFillHandle; moveDataFillHandle = () => { __edges += 1; read(); }; }");
  page.evaluate("placeDataRange(); placeDataRange(); renderDataArea()");
  assert.deepEqual(v400Json(page, "[__frames.length, __edges]"), [1, 0]);
  assert.equal(isHidden(page, "dataFillHandle"), false, "it is said at once that it shows");
  page.evaluate("__frames.shift()(); placeDataRange()");
  assert.deepEqual(v400Json(page, "[__frames.length, __edges]"), [1, 1]);
  const finding = () => v400Json(page, "[dom.dataBars, dom.dataTableWrap].map((element) => element.classList.contains('is-finding'))");
  assert.deepEqual(finding(), [false, false]);
  page.evaluate("openDataFind()");
  assert.deepEqual(finding(), [true, true]);
  page.evaluate("closeDataFind()");
  assert.deepEqual(finding(), [false, false]);
});

// ---- v4.9.1: what the check of v4.9.0 found ----
test("v4.9.1 fill: a day, month, quarter, weekday or hour that would run past its end is not counted on; the numbers that only look like one still are", async () => {
  const page = await mousePage();
  const next = (texts, count) => v400Json(page, `(() => { const series = readFillSeries(${JSON.stringify(texts)}); return isFillCounted(series, ${count}) ? series(${count}) : null; })()`);
  const cases = [
    [["1月", "2月"], 10, "12月"], [["11月", "12月"], 1, null], [["2026年11月", "2026年12月"], 1, null], [["2月", "1月"], 1, null],
    [["1月29日", "1月30日"], 1, "1月31日"], [["1月30日", "1月31日"], 1, null], [["2月27日", "2月28日"], 1, null], [["30日", "31日"], 1, null],
    [["30 Jan", "31 Jan"], 1, null], [["29 Jan", "30 Jan"], 1, "31 Jan"], [["Apr 29", "Apr 30"], 1, null],
    [["2026Q1", "2026Q2"], 2, "2026Q4"], [["2026Q3", "2026Q4"], 1, null], [["3季度", "4季度"], 1, null], [["周6", "周7"], 1, null], [["22时", "23时"], 1, null], [["3/30", "3/31"], 1, null],
    [["Jan 2025", "Jan 2026"], 1, "Jan 2027"], [["12月龄", "24月龄"], 1, "36月龄"], [["31号楼", "32号楼"], 1, "33号楼"], [["第12周", "第13周"], 1, "第14周"],
    [["FAQ4", "FAQ5"], 1, "FAQ6"], [["Marketing 31", "Marketing 32"], 1, "Marketing 33"], [["2026/12/30", "2026/12/31"], 1, "2027/1/1"], [["A9"], 1, "A10"]
  ];
  assert.deepEqual(cases.map(([texts, count]) => next(texts, count)), cases.map(([, , want]) => want));
  // Not begun when it would end before the last cell: the texts again and again instead.
  assert.deepEqual(v400Json(page, `(() => { const texts = ["10月", "11月"]; const column = { texts, series: readFillSeries(texts) }; return [1, 3].map((count) => Array.from({ length: count }, (_, place) => fillTextAt(column, place, count, true))); })()`), [["12月"], ["10月", "11月", "10月"]]);
});

test("v4.9.1 copy: a decimal from a formula with every digit it has stays a number for Excel; longer whole numbers, and decimals with more digits than a number holds, are text; a leading 0 makes its number column text", async () => {
  const page = await mousePage();
  const marks = (rows, types) => v400Json(page, `markExcelText(${JSON.stringify(rows)}, ${JSON.stringify(types)})`);
  assert.equal(marks([["304.54999999999995"], ["-2.2885714285714287"], ["12.5"]], ["numeric"]), null);
  assert.deepEqual(marks([["304.54999999999995"], ["1234567890123456"], ["3.14159265358979323846"]], ["numeric"]), [[false], [true], [true]]);
  assert.deepEqual(marks([["0213"], ["100"]], ["numeric"]), [[true], [true]]);
});

test("v4.9.1 suggestions: a writing in the list is shown as text, never as part of the page", async () => {
  const page = await v41hPage({ text: `k,v\n${["<img src=x onerror=alert(1)>甲", "<img src=x onerror=alert(1)>甲", "乙", "乙", "丙"].map((text, row) => `${row},${text}`).join("\n")}\n`, cell: [4, 1] });
  page.evaluate('state.dataSuggest = { items: [{ text: "<img src=x onerror=alert(1)>甲", count: 2 }], at: -1 }; renderDataSuggest()');
  const html = page.elements.get("dataSuggest").innerHTML;
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;甲"));
  assert.ok(!html.includes("<img"));
});
