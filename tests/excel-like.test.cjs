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
