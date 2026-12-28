// 数据表：选一片格（拖动、Shift + 点、Shift + 方向键），一起填同一个值、复制、清空，盖在表上的框和表下面的那一行。

// ---- The block ----
// It goes from the selected cell (state.dataCell, where it starts) to state.dataRange { row, col }, its other
// end; null: only the cell. It may run over pages. With 只看有问题的行 it holds the rows listed when it was chosen
// (state.dataRangeView is that list): once rows came in among them it is no block any more.

// The block as { top, bottom (rows), left, right (columns), rows (the rows listed, or null: every row from top to
// bottom), rowCount, columnCount }, or null.
function readDataRange() {
  const from = state.dataCell;
  const to = state.dataRange;
  if (!from || !to || state.dataRangeView !== state.dataView) return null;
  const top = Math.min(from.row, to.row);
  const bottom = Math.max(from.row, to.row);
  const left = Math.min(from.col, to.col);
  const right = Math.max(from.col, to.col);
  const view = state.dataView;
  const rows = view ? view.rows.slice(view.positions.get(top), view.positions.get(bottom) + 1) : null;
  return { top, bottom, left, right, rows, rowCount: rows ? rows.length : bottom - top + 1, columnCount: right - left + 1 };
}

// What of the block can change: the rows not deleted, the columns not removed, how many cells that is, and how
// many are left out.
function readDataRangeCells(range) {
  const table = getCurrentTable();
  const fields = state.fields.slice(range.left, range.right + 1).filter((field) => !table.isDropped(field));
  const listed = range.rows || Array.from({ length: range.rowCount }, (_, offset) => range.top + offset);
  const rows = state.deletedRows.size ? listed.filter((index) => !table.isDeleted(index)) : listed;
  const count = rows.length * fields.length;
  return { rows, fields, count, skipped: range.rowCount * range.columnCount - count };
}

// Only the cell the block started from is selected any more. What the row under the table said goes too, unless
// keepSaid.
function cancelDataRange({ keepSaid = false } = {}) {
  state.dataRange = null;
  state.dataRangeView = null;
  if (!keepSaid || !state.dataRangeBar?.said) state.dataRangeBar = null;
}

// The block's other end to a cell (clamped to the table), on its page; scroll: in view. The start stays.
function extendDataRange(row, col, { scroll = true } = {}) {
  const from = state.dataCell;
  const rows = getDataAreaRows();
  // None from the row to add.
  if (!from || from.row >= rows.length) return false;
  const to = { row: Math.max(0, Math.min(rows.length - 1, row)), col: Math.max(0, Math.min(state.fields.length - 1, col)) };
  const page = dataViewPageOf(to.row);
  if (page === null) return false;
  setDataEditMessage("");
  state.dataRange = to.row === from.row && to.col === from.col ? null : to;
  state.dataRangeView = state.dataRange ? state.dataView : null;
  state.dataRangeBar = null;
  if (page !== state.dataPage) {
    state.dataPage = page;
    renderDataArea();
  }
  paintDataCellSelection({ focus: true });
  const cell = scroll ? getDataCellElement(to.row, to.col) : null;
  if (cell) showDataCell(cell);
  return true;
}

// Shift and an arrow: the other end one cell on; past the page's last row it turns the page.
function stepDataRange(rowStep, colStep) {
  const end = readDataRange() ? state.dataRange : state.dataCell;
  return extendDataRange(rowStep ? stepDataViewRow(end.row, rowStep) ?? end.row : end.row, end.col + colStep);
}

// The cell of the page drawn that holds the input taking the keys while the block's start is on another page:
// its other end, else the first cell of the page.
function findDataRangeKeyCell() {
  if (!readDataRange()) return null;
  return getDataCellElement(state.dataRange.row, state.dataRange.col) || dom.dataTable.querySelector?.("td[data-row]") || null;
}

// ---- The frame over the table ----
// One element over the cells of the block on this page (a page may have 9,000 cells: none gets a class). A side
// where the block goes on on another page is dashed.
function placeDataRange() {
  const box = dom.dataRangeBox;
  const range = readDataRange();
  dom.dataTable.classList.toggle("has-range", Boolean(range));
  const shown = range ? listDataRangeEdge(range) : null;
  box.classList.toggle("hidden", !shown);
  if (!shown || !box.style || !shown.first.getBoundingClientRect) return;
  const wrap = dom.dataTableWrap;
  const frame = wrap.getBoundingClientRect();
  const first = shown.first.getBoundingClientRect();
  const last = shown.last.getBoundingClientRect();
  box.style.left = `${first.left - frame.left - wrap.clientLeft + wrap.scrollLeft}px`;
  box.style.top = `${first.top - frame.top - wrap.clientTop + wrap.scrollTop}px`;
  box.style.width = `${last.right - first.left}px`;
  box.style.height = `${last.bottom - first.top}px`;
  box.classList.toggle("goes-up", shown.up);
  box.classList.toggle("goes-down", shown.down);
}

// The first and the last cell of the block on the page drawn, and whether it goes on before and after it; or null.
function listDataRangeEdge(range) {
  const view = listDataViewRows();
  const { start, end } = getRowPage(view ? view.length : getDataAreaRows().length, state.dataPage);
  const placeOf = (index) => (view ? state.dataView.positions.get(index) : index);
  const rowAt = (place) => (view ? view[place] : place);
  const [from, to] = [placeOf(range.top), placeOf(range.bottom)];
  const top = Math.max(from, start);
  const bottom = Math.min(to, end - 1);
  if (top > bottom) return null;
  const first = getDataCellElement(rowAt(top), range.left);
  const last = getDataCellElement(rowAt(bottom), range.right);
  return first && last ? { first, last, up: from < start, down: to >= end } : null;
}

// The frame and the row under the table, with every draw of the selection.
function paintDataRange() {
  if (state.dataRange && !readDataRange()) cancelDataRange({ keepSaid: true });
  placeDataRange();
  renderDataRangeBar();
}

// ---- The row under the table ----
// In the pager's row, where the page and 跳到第 N 行 are: how many cells, 填同一个值…, 复制 and 清空; or the box
// of the value; or a question over 200,000 cells; or, state.dataRangeBar.said, what was just done, with 撤销 while it
// is the last step. The table does not move.
function renderDataRangeBar() {
  const range = readDataRange();
  if (state.dataRangeBar?.step && state.editSteps[state.editPosition - 1]?.id !== state.dataRangeBar.step) state.dataRangeBar = null;
  const bar = range || state.dataRangeBar?.said ? state.dataRangeBar : null;
  const open = Boolean(range || bar);
  dom.dataPager.classList.toggle("has-range", open);
  dom.dataRangeBar.classList.toggle("hidden", !open);
  const show = (elements, on) => elements.forEach((element) => element.classList.toggle("hidden", !on));
  const cells = range && !bar?.said ? readDataRangeCells(range) : null;
  const typing = Boolean(range && state.dataCellEdit);
  const mode = !open ? "" : typing ? "typing" : bar?.said ? "said" : bar?.ask ? "ask" : bar?.filling ? "fill" : "count";
  const text = {
    "": () => "",
    typing: () => formatDataRangeTyping(readDataRangeCells(range).count, isMacKeyboard()),
    said: () => formatDataRangeSaid(bar, isMacKeyboard()),
    ask: () => formatStepSizeAsk(bar.ask.count),
    fill: () => "",
    count: () => formatDataRange(range.rowCount, range.columnCount, cells.skipped, !cells.count)
  }[mode]();
  if (dom.dataRangeText.textContent !== text) dom.dataRangeText.textContent = text;
  dom.dataRangeText.classList.toggle("is-count", mode === "count");
  show([dom.dataRangeUndo], mode === "said" && Boolean(bar.step));
  show([dom.dataRangeFill, dom.dataRangeCopy, dom.dataRangeClear], mode === "count");
  show([dom.dataRangeValueLabel, dom.dataRangeValue, dom.dataRangeApply, dom.dataRangeCancel], mode === "fill");
  show([dom.dataRangeYes, dom.dataRangeNo], mode === "ask");
  if (mode === "count") [dom.dataRangeFill, dom.dataRangeCopy, dom.dataRangeClear].forEach((button) => { button.disabled = !cells.count; });
  if (mode === "fill") {
    dom.dataRangeApply.textContent = formatDataRangeApply(cells.count);
    dom.dataRangeApply.disabled = !cells.count || dom.dataRangeValue.value === "";
  }
  if (mode === "ask") [dom.dataRangeYes.textContent, dom.dataRangeNo.textContent] = Lpick(STEP_SIZE_ASK_BUTTONS);
}

function isMacKeyboard() {
  return /Mac|iPhone|iPad/.test(String(window.navigator?.platform || ""));
}

// Back on the block after a button of the row: its cell takes the keys again.
function focusDataRange() {
  paintDataCellSelection({ focus: true });
}

// ---- What a block can do ----

// The block's cells all with one text, one step (source typed, or paste for a cell pasted). word: what the row
// says it did ("filled", "cleared"). Over 200,000 cells it asks first, over 3,000,000 it is refused.
function writeDataRange(text, word, { source = "typed", confirmed = false } = {}) {
  const range = readDataRange();
  if (!range) return null;
  const { rows, fields, count } = readDataRangeCells(range);
  if (!count) {
    state.dataRangeBar = null;
    focusDataRange();
    return null;
  }
  setDataEditMessage("");
  const size = judgeStepSize(count);
  if (size === "refuse") {
    state.dataRangeBar = { said: "refused", count };
    focusDataRange();
    return null;
  }
  if (size === "ask" && !confirmed) {
    state.dataRangeBar = { ask: { text, word, source, count, version: state.dataVersion } };
    paintDataCellSelection();
    dom.dataRangeYes.focus?.({ preventScroll: true });
    return null;
  }
  const cells = [];
  rows.forEach((index) => fields.forEach((field) => cells.push({ index, field, value: text })));
  const step = applyTableStep({ kind: "cells", source, cells });
  state.dataRangeBar = step ? { said: word, count: step.cells.length, step: step.id } : { said: "same" };
  focusDataRange();
  return step;
}

function fillDataRange(text, options) {
  return writeDataRange(String(text), "filled", options);
}

function clearDataRange() {
  return writeDataRange("", "cleared");
}

// 确定 or 不改了 of the question; a table changed meanwhile is asked about no more.
function answerDataRange(yes) {
  const ask = state.dataRangeBar?.ask;
  if (!ask) return null;
  state.dataRangeBar = null;
  if (yes && ask.version === state.dataVersion) return writeDataRange(ask.text, ask.word, { source: ask.source, confirmed: true });
  focusDataRange();
  return null;
}

// 填同一个值…: its box in the row, empty.
function openDataRangeFill() {
  finishDataCellEdit();
  if (!readDataRange()) return false;
  dom.dataRangeValue.value = "";
  state.dataRangeBar = { filling: true };
  paintDataCellSelection();
  dom.dataRangeValue.focus?.({ preventScroll: true });
  return true;
}

function applyDataRangeFill() {
  const text = String(dom.dataRangeValue.value);
  if (!state.dataRangeBar?.filling || text === "") return null;
  return fillDataRange(text);
}

function cancelDataRangeFill({ focus = true } = {}) {
  if (!state.dataRangeBar?.filling && !state.dataRangeBar?.ask) return false;
  state.dataRangeBar = null;
  paintDataCellSelection({ focus });
  return true;
}

// Enter fills, Esc goes back to the block; Esc on the question's buttons too.
function handleDataRangeBarKeydown(event) {
  if (isComposingKey(event)) return false;
  if (event.key === "Escape" && (state.dataRangeBar?.filling || state.dataRangeBar?.ask)) {
    event.preventDefault();
    return cancelDataRangeFill();
  }
  if (event.key !== "Enter" || event.target !== dom.dataRangeValue) return false;
  event.preventDefault();
  applyDataRangeFill();
  return true;
}

// The block as clipboard text: a line a row, tabs between cells, each cell as formatClipboardCell() writes it, a
// blank one blank, a formula error its error text; not the deleted rows, nor the removed columns. A last line that
// is blank ends with a line break of its own, or it would be lost. { text, grid, rows, columns }, or null.
function buildDataRangeCopy() {
  const range = readDataRange();
  if (!range) return null;
  const { rows, fields, count } = readDataRangeCells(range);
  if (!count) return null;
  const table = getDataAreaRows();
  const grid = rows.map((index) => fields.map((field) => ruleFormulaErrorOf(table[index], field) || ruleCellText(table[index][field])));
  const lines = grid.map((cells) => cells.map((text) => (text === "" ? "" : formatClipboardCell(text))).join("\t"));
  return { text: lines.join("\r\n") + (lines[lines.length - 1] === "" ? "\r\n" : ""), grid, rows: rows.length, columns: fields.length };
}

// The copy is kept too (state.dataRangeCopied): pasted back here the cells have their own texts and line breaks.
function noteDataRangeCopied(copy) {
  state.dataCellCopied = null;
  state.dataRangeCopied = { text: copy.text, grid: copy.grid };
  state.dataRangeBar = { said: "copied", rows: copy.rows, columns: copy.columns };
  focusDataRange();
}

// Ctrl / ⌘+C on a block. Returns true when there is a block (one with nothing to copy copies nothing).
function copyDataRangeTo(clipboardData) {
  if (!readDataRange()) return false;
  const copy = buildDataRangeCopy();
  if (!copy) return true;
  clipboardData.setData("text/plain", copy.text);
  noteDataRangeCopied(copy);
  return true;
}

// 复制: the browser may refuse the clipboard to a button; then it says to press the keys.
async function copyDataRange() {
  const copy = buildDataRangeCopy();
  if (!copy) return false;
  const range = state.dataRange;
  let done = false;
  try {
    await window.navigator.clipboard.writeText(copy.text);
    done = true;
  } catch {
    done = false;
  }
  // Another block, or none, was chosen while the browser asked.
  if (state.dataRange !== range) return done;
  if (done) noteDataRangeCopied(copy);
  else {
    state.dataRangeBar = { said: "copyFailed" };
    focusDataRange();
  }
  return done;
}

// The grid of what is pasted: a copy made here has its own cells, any other text is read as Excel's.
function readPastedGrid(text) {
  const lines = (value) => value.replace(/\r\n?/g, "\n");
  if (state.dataRangeCopied && lines(state.dataRangeCopied.text) === lines(text)) return state.dataRangeCopied.grid;
  const own = state.dataCellCopied;
  return own && lines(formatClipboardCell(own)) === lines(text) ? [[own]] : parseClipboardGrid(text);
}

// ---- Dragging ----
// A press on a cell, then the pointer over others: the block follows it on the page drawn; at the table's edges
// the table scrolls by itself. dataRangeDrag: the drag under way { x, y (the pointer), rest (the cell under it
// before it moved: the press may have scrolled the table under the pointer), active, frame }, or null. A finger scrolls: no drag
// on a touch screen.
let dataRangeDrag = null;
const DATA_RANGE_SCROLL_STEP = 24;

function startDataRangeDrag(event) {
  if (event.button || isWindowMatching(TOUCH_QUERY)) return;
  stopDataRangeDrag();
  dataRangeDrag = { x: event.clientX, y: event.clientY, rest: undefined, active: Boolean(event.shiftKey), frame: 0 };
}

function stopDataRangeDrag() {
  if (dataRangeDrag?.frame) window.cancelAnimationFrame?.(dataRangeDrag.frame);
  dataRangeDrag = null;
}

// The part of the table's box where the cells are seen: under the head, right of the row numbers, without the
// scroll bars.
function getDataCellsFrame() {
  const wrap = dom.dataTableWrap;
  const box = wrap.getBoundingClientRect();
  const left = box.left + wrap.clientLeft;
  const top = box.top + wrap.clientTop;
  const line = dom.dataTable.tBodies[0]?.rows[0]?.cells[0];
  return { left: left + (line ? line.offsetWidth : 0), top: top + (dom.dataTable.tHead ? dom.dataTable.tHead.offsetHeight : 0), right: left + wrap.clientWidth, bottom: top + wrap.clientHeight };
}

// The cell under the pointer, or the nearest one seen when the pointer is outside them.
function findDataCellAt(x, y) {
  const frame = getDataCellsFrame();
  const inside = (value, from, to) => Math.max(from + 1, Math.min(to - 1, value));
  const cell = document.elementFromPoint(inside(x, frame.left, frame.right), inside(y, frame.top, frame.bottom))?.closest?.("#dataTable td[data-row]");
  return cell ? { row: Number(cell.dataset.row), col: Number(cell.dataset.col) } : null;
}

function handleDataRangeDragMove(event) {
  const drag = dataRangeDrag;
  if (!drag) return;
  // The button was let go outside the window.
  if (event.buttons === 0) {
    stopDataRangeDrag();
    return;
  }
  if (drag.rest === undefined) drag.rest = findDataCellAt(drag.x, drag.y);
  drag.x = event.clientX;
  drag.y = event.clientY;
  event.preventDefault?.();
  followDataRangeDrag();
  if (drag.active && !drag.frame) drag.frame = window.requestAnimationFrame(scrollDataRangeDrag);
}

// The block's other end to the cell under the pointer.
function followDataRangeDrag() {
  const drag = dataRangeDrag;
  const at = findDataCellAt(drag.x, drag.y);
  if (!at || !state.dataCell) return;
  if (!drag.active && drag.rest && at.row === drag.rest.row && at.col === drag.rest.col) return;
  drag.active = true;
  const end = state.dataRange || state.dataCell;
  if (at.row !== end.row || at.col !== end.col) extendDataRange(at.row, at.col, { scroll: false });
}

// While the pointer is past an edge of the cells the table scrolls that way, a step a frame.
function scrollDataRangeDrag() {
  const drag = dataRangeDrag;
  if (!drag) return;
  drag.frame = 0;
  const frame = getDataCellsFrame();
  const past = (value, from, to) => (value < from ? -DATA_RANGE_SCROLL_STEP : value > to ? DATA_RANGE_SCROLL_STEP : 0);
  const [stepX, stepY] = [past(drag.x, frame.left, frame.right), past(drag.y, frame.top, frame.bottom)];
  if (!stepX && !stepY) return;
  const wrap = dom.dataTableWrap;
  const [left, top] = [wrap.scrollLeft, wrap.scrollTop];
  wrap.scrollLeft += stepX;
  wrap.scrollTop += stepY;
  followDataRangeDrag();
  if (wrap.scrollLeft !== left || wrap.scrollTop !== top) drag.frame = window.requestAnimationFrame(scrollDataRangeDrag);
}

// A press on a button of the pager's row leaves the keys with the block (the page turned, Shift + ↓ goes on).
function handleDataPagerMouseDown(event) {
  if (readDataRange() && event.target.closest?.(".row-pager-buttons button")) event.preventDefault();
}
