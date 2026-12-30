// 数据表：点行号、列名选整行整列（拖动、Shift + 点选几个），指针在行号、列名的哪一块，表下面的“删除这 N 行”“去掉这一列”，拖列宽。

// ---- Whole rows and columns ----
// A press on a row number or a column name with a mouse chooses all of it, as in Excel: a block (state.dataCell to
// state.dataRange) with state.dataWhole { kind ("rows" or "columns"), from (where a drag or a Shift press starts) }.
// On a touch screen a press opens the menu, as before.

// The parts of a row number or a column name a mouse can press: "menu" (its ⋯ or ▾), "edge" (the line at a name's right
// side, for its width) or "" (the rest: choose it). null: no mouse, a finger, or a click a screen reader makes (it has no
// count): the menu, as before.
const DATA_LINE_MENU_WIDTH = 16;
const DATA_HEAD_MENU_WIDTH = 20;
const DATA_HEAD_EDGE_WIDTH = 6;
function getDataHeadZone(event) {
  if (!event.detail || isWindowMatching(TOUCH_QUERY)) return null;
  const line = event.target.closest?.("td.data-line");
  if (line) return event.clientX > line.getBoundingClientRect().right - DATA_LINE_MENU_WIDTH ? "menu" : "";
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  return head?.getBoundingClientRect ? findDataHeadPart(head, event) : "";
}

function findDataHeadPart(head, { clientX, target }) {
  const right = head.getBoundingClientRect().right;
  if (clientX > right - DATA_HEAD_EDGE_WIDTH) return "edge";
  // A removed column has no ▾: its mark 已去掉 is the place.
  if (head.classList.contains("is-dropped")) return target.closest(".data-row-tag") ? "menu" : "";
  // With widths of its own ▾ is at the right end (style.css), else after the name.
  if (state.dataWidths) return clientX > right - DATA_HEAD_EDGE_WIDTH - DATA_HEAD_MENU_WIDTH ? "menu" : "";
  const name = document.createRange();
  name.selectNodeContents(head);
  const end = name.getBoundingClientRect().right;
  return clientX >= end && clientX <= end + DATA_HEAD_MENU_WIDTH ? "menu" : "";
}

// Rows or columns from one to another, all of each. The page and the place seen stay.
function chooseDataWhole(kind, from, to) {
  const list = dataRowList();
  const last = state.fields.length - 1;
  setDataEditMessage("");
  closeDataRowMenu({ focus: false });
  closeDataColumnMenu({ focus: false });
  cancelDataRange();
  state.dataTabFrom = null;
  const rows = kind === "rows";
  state.dataCell = rows ? { row: from, col: 0 } : { row: list[0], col: from };
  // A block even when it is one cell (a table of one column).
  state.dataRange = rows ? { row: to, col: last } : { row: list.at(-1), col: to };
  state.dataRangeView = state.dataView;
  state.dataWhole = { kind, from };
  paintDataCellSelection({ focus: true });
}

// The block chosen by row numbers or column names, or null.
function readDataWhole(kind) {
  return state.dataWhole?.kind === kind ? readDataRange() : null;
}

// After the block's other end moved: still whole rows or columns, or no more.
function keepDataWhole() {
  const range = state.dataWhole ? readDataRange() : null;
  if (!range) state.dataWhole = null;
  else if (state.dataWhole.kind === "rows" ? range.columnCount !== state.fields.length : range.rowCount !== dataRowList().length) state.dataWhole = null;
}

function listDataRangeRows(range) {
  return range.rows || Array.from({ length: range.rowCount }, (_, offset) => range.top + offset);
}

// Whether several rows are chosen, this one among them: a menu on it is for them all.
function isInDataWholeRows(index) {
  const range = readDataWhole("rows");
  return Boolean(range) && range.rowCount > 1 && index >= range.top && index <= range.bottom;
}

function openDataWholeRowsMenu(index) {
  const range = readDataWhole("rows");
  state.dataRowPick = { rows: new Set(listDataRangeRows(range)), anchor: range.top };
  return openDataRowMenu(index, { picked: true });
}

// Ctrl or ⌘ on a row number picks rows one by one (pressDataRow()): the rows chosen before are the first of them.
function pickDataWholeRows() {
  const range = readDataWhole("rows");
  if (!range || state.dataRowPick) return;
  state.dataRowPick = { rows: new Set(listDataRangeRows(range)), anchor: range.top };
  cancelDataRange();
  paintDataCellSelection();
}

// The row or the column under a press.
function readDataHeadPress(event) {
  const line = event.target.closest?.("td.data-line");
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  if (line) return { kind: "rows", at: getDataLineRow(line) };
  return head ? { kind: "columns", at: getDataHeadColumn(head) } : null;
}

// A press on a row number or a column name (mousedown). Returns true when it was taken; not on ⋯ and ▾, nor with Ctrl on
// a row number: those go on to the menus.
let dataHeadDrag = null;
// Whether the last press chose or sized (its release is a click too, and may come over a ▾): that click opens no menu.
let dataHeadPressTaken = false;
function pressDataHead(event) {
  dataHeadPressTaken = takeDataHeadPress(event);
  return dataHeadPressTaken;
}

function takeDataHeadPress(event) {
  const press = event.button ? null : readDataHeadPress(event);
  const zone = press && press.at !== null ? getDataHeadZone(event) : null;
  if (zone === null) return false;
  if (zone === "edge") {
    event.preventDefault();
    startDataWidthDrag(event, press.at);
    return true;
  }
  if (press.kind === "rows" && (event.ctrlKey || event.metaKey)) {
    pickDataWholeRows();
    return false;
  }
  if (zone === "menu" && !event.shiftKey) return false;
  event.preventDefault();
  const from = event.shiftKey ? findDataWholeStart(press) : press.at;
  finishDataCellEdit();
  chooseDataWhole(press.kind, from, press.at);
  dataHeadDrag = { kind: press.kind, from, at: press.at, x: event.clientX, y: event.clientY, frame: 0 };
  return true;
}

// Where a Shift press starts: the row or column chosen first, else the selected cell's, else the one pressed.
function findDataWholeStart({ kind, at }) {
  if (state.dataWhole?.kind === kind && readDataRange()) return state.dataWhole.from;
  const rows = kind === "rows";
  const from = rows ? state.dataRowPick?.anchor ?? state.dataCell?.row : state.dataCell?.col;
  if (from === undefined || (rows && dataViewPageOf(from) === null)) return at;
  return rows ? Math.min(from, countTableRows() - 1) : from;
}

function handleDataHeadDragMove(event) {
  if (dataWidthDrag) {
    followDataWidthDrag(event);
    return;
  }
  const drag = dataHeadDrag;
  if (!drag) return;
  // The button was let go outside the window.
  if (event.buttons === 0) {
    stopDataHeadDrag();
    return;
  }
  drag.x = event.clientX;
  drag.y = event.clientY;
  event.preventDefault?.();
  followDataHeadDrag();
  if (!drag.frame) drag.frame = window.requestAnimationFrame(scrollDataHeadDrag);
}

function stopDataHeadDrag() {
  if (dataHeadDrag?.frame) window.cancelAnimationFrame?.(dataHeadDrag.frame);
  dataHeadDrag = null;
  stopDataWidthDrag();
}

function followDataHeadDrag() {
  const drag = dataHeadDrag;
  const under = findDataCellAt(drag.x, drag.y);
  if (!under) return;
  const to = drag.kind === "rows" ? Math.min(under.row, countTableRows() - 1) : under.col;
  if (to === drag.at) return;
  drag.at = to;
  chooseDataWhole(drag.kind, drag.from, to);
}

// Past an edge the table scrolls, down and up for rows, sideways for columns.
function scrollDataHeadDrag() {
  const drag = dataHeadDrag;
  if (!drag) return;
  drag.frame = 0;
  const frame = getDataCellsFrame();
  const rows = drag.kind === "rows";
  const [value, from, to] = rows ? [drag.y, frame.top, frame.bottom] : [drag.x, frame.left, frame.right];
  const step = value < from ? -DATA_RANGE_SCROLL_STEP : value > to ? DATA_RANGE_SCROLL_STEP : 0;
  if (!step) return;
  const side = rows ? "scrollTop" : "scrollLeft";
  const before = dom.dataTableWrap[side];
  dom.dataTableWrap[side] += step;
  followDataHeadDrag();
  if (dom.dataTableWrap[side] !== before) drag.frame = window.requestAnimationFrame(scrollDataHeadDrag);
}

// The pointer over a row number or a name: over ⋯ and ▾ it is a hand, at a name's right side ↔ with a blue line.
function markDataHeadPart(event) {
  if (dataHeadDrag || dataWidthDrag) return;
  const cell = event.target.closest?.("td.data-line, thead th:not(.data-line-head)");
  if (!cell) return;
  const zone = getDataHeadZone({ target: event.target, clientX: event.clientX, detail: 1 });
  cell.classList.toggle("at-menu", zone === "menu");
  cell.classList.toggle("at-edge", zone === "edge");
}

// ---- The button under the table ----
// 删除这 N 行 (恢复 when all are deleted) with whole rows chosen, 去掉这一列 (恢复) with one whole column.
function renderDataWholeButton(shown) {
  const rows = shown ? readDataWhole("rows") : null;
  const column = shown ? readDataWhole("columns") : null;
  let words = "";
  if (rows) words = formatDataRowsAction(splitDataRows(rows));
  else if (column && column.columnCount === 1) words = Lpick(getCurrentTable().isDropped(state.fields[column.left]) ? DATA_COLUMN_RESTORE : DATA_COLUMN_DROP);
  dom.dataRangeWhole.textContent = words;
  dom.dataRangeWhole.classList.toggle("hidden", !words);
}

// The rows of a block: { live, deleted } (indexes).
function splitDataRows(range) {
  const rows = listDataRangeRows(range);
  if (!state.deletedRows.size) return { live: rows, deleted: [] };
  const table = getCurrentTable();
  return { live: rows.filter((index) => !table.isDeleted(index)), deleted: rows.filter((index) => table.isDeleted(index)) };
}

function applyDataWhole() {
  finishDataCellEdit();
  const rows = readDataWhole("rows");
  const column = readDataWhole("columns");
  let step = null;
  if (rows) step = changeDataRows(rows);
  else if (column && column.columnCount === 1) step = toggleDataColumn(state.fields[column.left]);
  renderDataArea();
  focusDataRange();
  return step;
}

// The block's rows deleted, one step; restored when all of them are deleted.
function changeDataRows(range) {
  const { live, deleted } = splitDataRows(range);
  setDataEditMessage("");
  return applyTableStep(live.length ? { kind: "deleteRows", rows: live } : { kind: "restoreRows", rows: deleted });
}

// ---- Column widths ----
// The line at a name's right side dragged, or pressed twice (as wide as the column's longest text). state.dataWidths: null
// as long as none was, else { set (field → px), least (field → px: what a column had when the first was dragged, so it does
// not get narrower as another changes) }. One style element has them by column (#dataWidthStyle), on the screen only; no
// cell gets a width of its own.
const DATA_WIDTH_LEAST = 40;
const DATA_WIDTH_MOST = 1200;
const DATA_WIDTH_FIT_MOST = 640;
let dataWidthDrag = null;

function startDataWidthDrag(event, column) {
  finishDataCellEdit();
  closeDataRowMenu({ focus: false });
  closeDataColumnMenu({ focus: false });
  const from = getDataHeadCell(column).getBoundingClientRect().width;
  dataWidthDrag = { columns: listDataWidthColumns(column), x: event.clientX, from, to: from, moved: false, frame: 0 };
  document.body.classList.add("is-sizing");
}

// The column, or all the whole columns chosen when it is one of them.
function listDataWidthColumns(column) {
  const range = readDataWhole("columns");
  return range && column >= range.left && column <= range.right ? Array.from({ length: range.columnCount }, (_, offset) => range.left + offset) : [column];
}

function followDataWidthDrag(event) {
  const drag = dataWidthDrag;
  if (event.buttons === 0) {
    stopDataWidthDrag();
    return;
  }
  event.preventDefault?.();
  // A press that hardly moves is no drag (the first half of a double-click).
  if (!drag.moved && Math.abs(event.clientX - drag.x) < 3) return;
  drag.moved = true;
  drag.to = Math.max(DATA_WIDTH_LEAST, Math.min(DATA_WIDTH_MOST, Math.round(drag.from + event.clientX - drag.x)));
  if (!drag.frame) drag.frame = window.requestAnimationFrame(() => applyDataWidthDrag(drag));
}

function applyDataWidthDrag(drag) {
  drag.frame = 0;
  setDataWidths(drag.columns.map((column) => [column, drag.to]));
}

function stopDataWidthDrag() {
  const drag = dataWidthDrag;
  if (!drag) return;
  dataWidthDrag = null;
  document.body.classList.remove("is-sizing");
  if (!drag.frame) return;
  // Let go before the last step was drawn.
  window.cancelAnimationFrame?.(drag.frame);
  applyDataWidthDrag(drag);
}

// widths: [[column, px]].
function setDataWidths(widths) {
  if (!state.dataWidths) {
    const least = new Map(state.fields.map((field, column) => [field, getDataHeadCell(column).getBoundingClientRect().width]));
    state.dataWidths = { set: new Map(), least };
  }
  widths.forEach(([column, width]) => state.dataWidths.set.set(state.fields[column], width));
  renderDataWidths();
}

function renderDataWidths() {
  const widths = state.dataWidths;
  dom.dataTable.classList.toggle("has-widths", Boolean(widths));
  const css = widths ? buildDataWidthCss(state.fields, widths) : "";
  if (dom.dataWidthStyle.textContent !== css) dom.dataWidthStyle.textContent = css;
}

function buildDataWidthCss(fields, { set, least }) {
  const rules = fields.map((field, column) => {
    const head = `#dataTable thead th:nth-child(${column + 2})`;
    const width = set.get(field);
    if (width === undefined) return `${head} { min-width: ${least.get(field)}px; }`;
    return `${head}, #dataTable td[data-col="${column}"] { width: ${width}px; min-width: ${width}px; max-width: ${width}px; }`;
  });
  return `@media screen {\n${rules.join("\n")}\n}`;
}

// A double-click on the line: each column as wide as its longest text, over all its rows.
function handleDataEdgeDoubleClick(event) {
  if (getDataHeadZone(event) !== "edge") return false;
  const column = getDataHeadColumn(event.target.closest(DATA_HEAD_SELECTOR));
  if (column === null) return false;
  event.preventDefault();
  const measure = createDataTextMeasure();
  setDataWidths(listDataWidthColumns(column).map((at) => [at, fitDataWidth(at, measure)]));
  return true;
}

// (text, isHead) → px, with the fonts the table has.
function createDataTextMeasure() {
  const context = document.createElement("canvas").getContext("2d");
  const fontOf = (element) => {
    const style = getComputedStyle(element);
    return `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  };
  const fonts = [fontOf(getDataCellElement(firstDataViewRow(), 0)), fontOf(getDataHeadCell(0))];
  return (text, isHead) => {
    context.font = fonts[isHead ? 1 : 0];
    return context.measureText(text).width;
  };
}

// Of the texts only the 20 that look longest are measured (a wide letter counts as two).
const DATA_WIDTH_CELL_SIDES = 26;
const DATA_WIDTH_HEAD_SIDES = 44;
function fitDataWidth(column, measure) {
  const field = state.fields[column];
  const longest = [];
  getDataAreaRows().forEach((row) => {
    const text = getDataCellText(row, field);
    let size = 0;
    for (let index = 0; index < text.length; index += 1) size += text.charCodeAt(index) > 255 ? 2 : 1.1;
    if (longest.length === 20 && size <= longest[0].size) return;
    longest.push({ size, text });
    longest.sort((a, b) => a.size - b.size);
    if (longest.length > 20) longest.shift();
  });
  const cells = longest.map(({ text }) => measure(text.replace(/\s*[\r\n]+\s*/g, " "), false) + DATA_WIDTH_CELL_SIDES);
  const tag = getCurrentTable().isDropped(field) ? measure(Lpick(DATA_AREA_DROPPED_TAG), true) : 0;
  const width = Math.max(measure(fieldName(field), true) + tag + DATA_WIDTH_HEAD_SIDES, ...cells);
  return Math.max(DATA_WIDTH_LEAST, Math.min(DATA_WIDTH_FIT_MOST, Math.ceil(width)));
}
