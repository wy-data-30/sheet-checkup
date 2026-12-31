// 数据表（一）：表格和分页、只看有问题的行、选格、改格、复制粘贴。

const ROW_TABLE_PAGE_SIZE = 50;

// One page of rowCount rows: page clamped to 1..pageCount (anything else reads as 1),
// and the slice bounds of that page.
function getRowPage(rowCount, page) {
  const pageCount = Math.max(1, Math.ceil(rowCount / ROW_TABLE_PAGE_SIZE));
  const wanted = Math.floor(Number(page));
  const current = Number.isFinite(wanted) ? Math.min(Math.max(wanted, 1), pageCount) : 1;
  return { page: current, pageCount, start: (current - 1) * ROW_TABLE_PAGE_SIZE, end: current * ROW_TABLE_PAGE_SIZE };
}

// The page a pager button leads to: first, prev, next or last.
function movePage(action, page, pageCount) {
  if (action === "first") return 1;
  if (action === "prev") return Math.max(1, page - 1);
  if (action === "next") return Math.min(pageCount, page + 1);
  if (action === "last") return pageCount;
  return page;
}

// Pager buttons: first and previous disabled on the first page, next and last on the
// last one. buttons: [first, prev, next, last].
function setPagerButtons(buttons, page, pageCount) {
  buttons.forEach((button, index) => {
    button.disabled = index < 2 ? page <= 1 : page >= pageCount;
  });
}

// ---- The 数据 module ----
// The rows the 数据 module shows: every row of the file, in file order, the rows left out too. The one
// place it reads rows from (the edited table, getCurrentTable()).
function getDataAreaRows() {
  return getCurrentTable().rows;
}

// One cell of the 数据 table: data-row is the index into state.rows, data-col the field's position in
// state.fields (never the field's name, which may hold quotes). The value as displayed everywhere; error: the
// formula error of a cell that still has one, shown in gray (state.rows has it blank, the export writes it).
// mark: the classes of a place of the open bar, or "". was: the text the cell had at import
// when it was changed (a formula error's with its note), else undefined: a small blue triangle and
// “原来是：…” (a blank one “（空值）”) on hover.
// Preview, while the 一起改 panel is open: { now (what it shows now), after } for a cell it changes:
// the text now struck through in gray, then the text after in blue (a blank “（空值）”).
function buildDataAreaCellHtml(rowIndex, colIndex, value, mark = "", was = undefined, preview = undefined, error = "") {
  const classes = [mark, was === undefined ? "" : "is-edited", preview === undefined ? "" : "is-batch-preview"].filter(Boolean).join(" ");
  const title = was === undefined ? "" : ` title="${escapeHtml(formatDataCellWas(was))}"`;
  const content = preview === undefined
    ? error ? `<span class="data-formula-error">${escapeHtml(error)}</span>` : escapeHtml(displayValue(value))
    : `<s class="data-batch-was">${escapeHtml(preview.now)}</s><span class="data-batch-to">${escapeHtml(preview.after === "" ? Lpick(DATA_BATCH_BLANK) : preview.after)}</span>`;
  return `<td data-row="${rowIndex}" data-col="${colIndex}"${classes ? ` class="${classes}"` : ""}${title}>${content}</td>`;
}

// The text a cell of the 数据 table shows: its formula error, or its value.
function getDataCellText(row, field) {
  return ruleFormulaErrorOf(row, field) || displayValue(row[field]);
}

// What a changed cell had at import, for its title: the text, “（空值）” for a blank, the error of a
// formula error cell with “（公式错误）”.
function describeDataCellOriginal(index, field) {
  const row = getBaseRow(index);
  const errors = state.sourceFormulaErrors.get(row);
  if (errors && errors[field]) return { text: String(errors[field]), formulaError: true };
  // A cell of an added row was blank, also when the row is gone (undone).
  const original = row?.[field];
  return { text: original === null || original === undefined ? "" : String(original), formulaError: false };
}

// ---- 只看有问题的行 ----
// The rows listed are those of the checkup's 9 kinds (state.checkupSummary.kindsOfRow, the rows 数据体检 counts),
// in table order. They only get more while it is on: a row repaired stays, marked 已改好, until 收起改好的 or the
// next time it is turned on. Everything that goes by rows asks the next three functions; a cell's data-row is
// still the index into state.rows.

// The rows listed (indexes, in order), or null: every row.
function listDataViewRows() {
  return state.dataView ? state.dataView.rows : null;
}

// The page (1-based) a row is on, or null when it is not listed. The row to add is on the last page.
function dataViewPageOf(index) {
  const position = state.dataView ? state.dataView.positions.get(index) : Math.min(index, countTableRows() - 1);
  return position === undefined ? null : Math.floor(position / ROW_TABLE_PAGE_SIZE) + 1;
}

// The row steps rows after (or before) a row among those listed, or null past the ends; from a row not
// listed, as from its place between them.
function stepDataViewRow(index, steps) {
  const rows = listDataViewRows();
  if (!rows) {
    const to = index + steps;
    return to >= 0 && to < getDataAreaRows().length ? to : null;
  }
  let position = state.dataView.positions.get(index);
  if (position === undefined) {
    const after = rows.findIndex((row) => row > index);
    position = (after < 0 ? rows.length : after) - (steps > 0 ? 1 : 0);
  }
  return rows[position + steps] ?? null;
}

// The first row of the page shown.
function firstDataViewRow() {
  const rows = listDataViewRows();
  const { start } = getRowPage(rows ? rows.length : getDataAreaRows().length, state.dataPage);
  return rows ? rows[start] : start;
}

function setDataView(rows) {
  state.dataView = rows ? { rows, positions: new Map(rows.map((index, position) => [index, position])) } : null;
}

function listProblemDataRows() {
  return state.checkupSummary ? [...state.checkupSummary.kindsOfRow.keys()].sort((a, b) => a - b) : [];
}

// After every check (refreshCheckupSummary()): the rows with a problem now and not listed yet come in.
function refreshDataView() {
  if (!state.dataView) return;
  const more = listProblemDataRows().filter((index) => !state.dataView.positions.has(index));
  if (more.length) setDataView([...state.dataView.rows, ...more].sort((a, b) => a - b));
}

// The rows listed that have no problem any more, those the user kept too: not the deleted ones, which have their
// own mark.
function listFixedDataRows() {
  const rows = listDataViewRows();
  if (!rows || !state.checkupSummary) return [];
  const { kindsOfRow } = state.checkupSummary;
  const table = getCurrentTable();
  return rows.filter((index) => !kindsOfRow.has(index) && !table.isDeleted(index));
}

// Whether the user kept something in a row (不用改).
function isKeptDataRow(index) {
  return Boolean(state.keptFound && state.keptFound.rows.has(index));
}

// The kind of the problem of each cell of some rows, for its color: index → { row (a whole row's kind, or
// null), cells (field → kind) }; of several kinds the first in the cards' order.
function buildDataViewMarks(indexes) {
  const marks = new Map(indexes.map((index) => [index, { row: null, cells: new Map() }]));
  (state.checkupSummary?.kinds || []).forEach(({ kind, cells }) => cells.forEach(({ index, field }) => {
    const mark = marks.get(index);
    if (!mark) return;
    if (field === null) mark.row ||= kind;
    else if (!mark.row && !mark.cells.has(field)) mark.cells.set(field, kind);
  }));
  return marks;
}

// To a row, whatever is listed: its page; a row not listed brings the whole table back, and says so. Returns
// whether the table has to be drawn again.
function openDataViewRow(index) {
  let page = dataViewPageOf(index);
  const left = page === null;
  if (left) {
    setDataView(null);
    state.dataRowPick = null;
    setDataViewMessage(() => formatDataViewLeft(getSourceRowNumber(getDataAreaRows()[index]) ?? null));
    page = dataViewPageOf(index);
  }
  const changed = left || page !== state.dataPage;
  state.dataPage = page;
  return changed;
}

// The button: on, the rows with a problem now (changes that wait are checked first); off, every row. The
// selected cell stays when its row is listed.
function toggleDataView() {
  finishDataCellEdit();
  if (!state.dataView && state.recheckPending) {
    startRecheck(toggleDataView);
    return;
  }
  const rows = state.dataView ? null : listProblemDataRows();
  if (rows && !rows.length) return;
  showDataView(rows);
}

function showDataView(rows, message = "") {
  setDataView(rows);
  cancelDataRange();
  setDataViewMessage(message);
  closeDataRowMenu({ focus: false });
  closeDataColumnMenu({ focus: false });
  const at = state.dataCell;
  if (at && dataViewPageOf(at.row) === null) state.dataCell = null;
  if (state.dataCellLast && dataViewPageOf(state.dataCellLast.row) === null) state.dataCellLast = null;
  state.dataPage = state.dataCell ? dataViewPageOf(state.dataCell.row) : 1;
  dom.dataTableWrap.scrollTop = 0;
  renderDataBatch();
  renderDataArea();
}

// 收起改好的: the repaired rows go; with none left the whole table is back.
function collapseFixedDataRows() {
  if (!state.dataView) return;
  finishDataCellEdit();
  const fixed = new Set(listFixedDataRows());
  const rows = state.dataView.rows.filter((index) => !fixed.has(index));
  const done = [...fixed].some(isKeptDataRow) ? DATA_VIEW_DONE_KEPT : DATA_VIEW_DONE;
  if (rows.length) showDataView(rows);
  else showDataView(null, () => Lpick(done));
  (state.dataView ? dom.dataTableWrap : dom.dataOnlyProblems.disabled ? dom.dataTableWrap : dom.dataOnlyProblems).focus?.({ preventScroll: true });
}

function setDataViewMessage(message) {
  writeOneOffMessage(dom.dataViewMessage, "data-view-message", message, "");
}

// The button with the rows 数据体检 counts (gray at 0), and the line over the table: each color's kind and its
// places; not while the jump bar or the 一起改 panel is open, which have marks of their own.
function renderDataView() {
  const summary = state.checkupSummary;
  const count = summary ? summary.rowCount : 0;
  dom.dataOnlyProblemsCount.textContent = formatInteger(count);
  dom.dataOnlyProblems.disabled = !state.dataView && !count;
  dom.dataOnlyProblems.setAttribute("aria-pressed", String(Boolean(state.dataView)));
  const shown = Boolean(state.dataView) && !state.dataJump && !state.dataBatch;
  const fixedRows = shown ? listFixedDataRows() : [];
  const fixed = fixedRows.length;
  const kept = fixedRows.some(isKeptDataRow);
  const kinds = shown && summary ? summary.kinds : [];
  dom.dataViewLegend.classList.toggle("hidden", !kinds.length && !fixed);
  dom.dataViewKinds.innerHTML = kinds.map(({ kind, cells }) => `<span><span class="sidebar-dot" data-kind="${kind}" aria-hidden="true"></span>${escapeHtml(Lpick(CHECKUP_KIND_NAMES[kind]))} ${formatInteger(cells.length)}</span>`).join("");
  dom.dataViewFixed.textContent = fixed ? formatDataViewFixed(fixed, kept) : "";
  dom.dataViewCollapse.textContent = fixed ? Lpick(kept ? DATA_VIEW_COLLAPSE_KEPT : DATA_VIEW_COLLAPSE) : "";
  dom.dataViewCollapse.classList.toggle("hidden", !fixed);
}

// One page of the file's rows, state.dataPage clamped. A total row the user kept has 不进统计 in
// its row cell; it looks like the others, as it is exported like them. The words are picked once per draw.
function renderDataArea() {
  closeDataCellMenu();
  const rows = getDataAreaRows();
  forgetVanishedDataRows(rows.length);
  const view = listDataViewRows();
  const listed = view ? view.length : rows.length;
  const { page, pageCount, start, end } = getRowPage(listed, state.dataPage);
  state.dataPage = page;
  const excluded = getExcludedIndexSet();
  // A deleted row is said and drawn as deleted, never as a kept total.
  const table = getCurrentTable();
  let deletedCount = 0;
  let totalCount = 0;
  excluded.forEach((index) => {
    if (!table.isDeleted(index)) totalCount += 1;
  });
  for (let index = 0; index < rows.length; index += 1) {
    if (table.isDeleted(index)) deletedCount += 1;
  }
  [dom.dataGoToBefore.textContent, dom.dataGoToAfter.textContent] = Lpick(DATA_GO_TO_WORDS);
  dom.dataPageInfo.textContent = formatDataPageInfo(page, pageCount, rows.length, deletedCount, totalCount, view ? listed : null);
  setPagerButtons([dom.dataFirstPage, dom.dataPrevPage, dom.dataNextPage, dom.dataLastPage], page, pageCount);
  const fields = state.fields;
  const notCountedTag = `<span class="data-row-tag">${escapeHtml(Lpick(DATA_AREA_NOT_COUNTED_TAG))}</span>`;
  const deletedTag = `<span class="data-row-tag">${escapeHtml(Lpick(DATA_AREA_DELETED_TAG))}</span>`;
  const goingTag = `<span class="data-row-tag data-batch-going">${escapeHtml(Lpick(DATA_BATCH_GOING_TAG))}</span>`;
  const droppedTag = `<span class="data-row-tag">${escapeHtml(Lpick(DATA_AREA_DROPPED_TAG))}</span>`;
  const body = [];
  // While the 一起改 panel is open the bar folds away, and its places are not marked; the cells
  // the panel changes show the change.
  const batch = getOpenDataBatch();
  const jump = batch ? null : state.dataJump;
  const current = jump ? jump.items[jump.position] : null;
  // A bar over columns: the one it is on.
  const currentColumn = jump && jump.columns ? jump.columns[jump.position] : undefined;
  // The kind picks the color of the places (style.css), the dot's of the bar and the card.
  dom.dataTable.dataset.kind = jump ? dataJumpKind(jump) : "";
  const dropped = new Set(fields.filter((field) => table.isDropped(field)));
  // The rows of the page; with 只看有问题的行 each problem in its kind's color, a repaired row 已改好.
  const pageRows = view ? view.slice(start, end) : Array.from({ length: Math.min(end, rows.length) - start }, (_, offset) => start + offset);
  renderDataView();
  const marks = view && !batch && !jump ? buildDataViewMarks(pageRows) : null;
  const fixed = view ? new Set(listFixedDataRows()) : null;
  const fixedTag = `<span class="data-row-tag data-fixed-tag">${escapeHtml(Lpick(DATA_AREA_FIXED_TAG))}</span>`;
  const keptTag = `<span class="data-row-tag">${escapeHtml(Lpick(DATA_AREA_KEPT_TAG))}</span>`;
  for (const index of pageRows) {
    const row = rows[index];
    const mark = marks ? marks.get(index) : null;
    const line = getSourceRowNumber(row);
    const isDeleted = table.isDeleted(index);
    const isNotCounted = !isDeleted && excluded.has(index);
    // The open bar's places: whole rows (null) or fields; the place it is on has an outline.
    const marked = jump ? jump.marks.get(index) : undefined;
    const isCurrent = Boolean(current) && current.index === index;
    // A row the open panel would delete.
    const isGoing = Boolean(batch) && batch.deleting.has(index);
    const classes = [isDeleted ? "is-deleted" : "", isGoing ? "is-batch-deleting" : "", mark && mark.row ? `is-view-row is-view-${mark.row}` : "", marked === null ? "is-problem-row" : "", marked === null && isCurrent ? "is-current-row" : ""].filter(Boolean).join(" ");
    const placeOf = (field) => (field === currentColumn ? "is-problem-column" : marked && marked.has(field) ? `is-problem${isCurrent && current.field === field ? " is-current" : ""}` : "");
    // A removed column's cells are striped (is-dropped) and cannot be changed.
    const viewKindOf = (field) => (mark ? mark.cells.get(field) : undefined);
    const markOf = (field) => [placeOf(field), viewKindOf(field) ? `is-view-cell is-view-${viewKindOf(field)}` : "", dropped.has(field) ? "is-dropped" : ""].filter(Boolean).join(" ");
    // A changed cell says what it was; a row added was nothing.
    const edited = isAddedRow(index) ? undefined : state.cellEdits.get(index);
    const wasOf = (field) => (edited && Object.prototype.hasOwnProperty.call(edited, field) ? describeDataCellOriginal(index, field) : undefined);
    // The preview of a formula error cell strikes through its error.
    const changes = batch ? batch.preview.get(index) : undefined;
    const previewOf = (field) => {
      if (!changes || !changes.has(field)) return undefined;
      const error = state.sourceFormulaErrors.get(row)?.[field];
      // The panel of writings shows the spaces and characters that cannot be seen.
      // So do the tools (spaces found, trimmed or written by a replacement).
      const visible = batch.kind === "lookAlike" || isDataTool(batch.kind);
      return { now: error ? String(error) : visible && !isMissing(row[field]) ? formatVisibleText(ruleCellText(row[field])) : displayValue(row[field]), after: isDataTool(batch.kind) ? formatVisibleText(changes.get(field)) : changes.get(field) };
    };
    body.push(`<tr${classes ? ` class="${classes}"` : ""}><td class="data-line${isAddedLine(line) ? " is-added" : ""}">${escapeHtml(formatLineMark(line))}${isDeleted ? deletedTag : isNotCounted ? notCountedTag : fixed && fixed.has(index) ? (isKeptDataRow(index) ? keptTag : fixedTag) : ""}${isGoing ? goingTag : ""}</td>${fields.map((field, column) => buildDataAreaCellHtml(index, column, viewKindOf(field) === "lookAlike" ? formatVisibleText(row[field]) : row[field], markOf(field), wasOf(field), previewOf(field), ruleFormulaErrorOf(row, field))).join("")}</tr>`);
  }
  dom.dataAddRow.disabled = !fields.some((field) => !dropped.has(field));
  if (isDataAddRowOffered() && page === pageCount) body.push(buildDataAddRowHtml(rows.length, dropped));
  // The selected cell's input (and an open editor) leave with the old cells; they come back
  // into the new ones, with the focus they had.
  const focused = document.activeElement;
  const hadFocus = Boolean(focused) && (focused === dom.dataCellInput || focused === dom.dataCellEditor);
  const wasNaming = Boolean(focused) && focused === dom.dataNameEditor;
  const focusedLine = focused?.classList?.contains("data-line") ? getDataLineRow(focused) : null;
  dom.dataTable.innerHTML = `<thead><tr><th class="data-line-head">${escapeHtml(Lpick(DATA_AREA_ROW_HEAD))}</th>${fields.map((field) => {
    const classes = [field === currentColumn ? "is-current-column" : "", dropped.has(field) ? "is-dropped" : "", state.fieldNames.has(field) ? "is-renamed" : ""].filter(Boolean).join(" ");
    // A removed column's struck-through name and 已去掉 by it, like 已删除 by a deleted row's number.
    // A renamed column's has a changed cell's corner, and what it was called on hover.
    const name = escapeHtml(fieldName(field));
    const was = state.fieldNames.has(field) ? ` title="${escapeHtml(formatDataNameWas(field))}"` : "";
    return dropped.has(field)
      ? `<th class="${classes}"${was}><span class="data-dropped-name">${name}</span>${droppedTag}</th>`
      : `<th${classes ? ` class="${classes}"` : ""}${was}>${name}</th>`;
  }).join("")}</tr></thead><tbody>${body.join("")}</tbody>`;
  paintDataCellSelection({ focus: hadFocus });
  renderDataEditNotice();
  renderDataEditBar();
  // The row cells open the row's menu; an open menu follows its row (drawn again, or closed when the
  // row is not on this page).
  markDataLineCells();
  if (focusedLine !== null) getDataLineCell(focusedLine)?.focus?.({ preventScroll: true });
  if (state.dataRowMenu !== null) {
    if (state.dataRowMenu < rows.length && getDataLineCell(state.dataRowMenu)) {
      renderDataRowMenu();
      placeDataRowMenu();
    } else closeDataRowMenu({ focus: false, keep: true });
  }
  // The column names open the column's menu; an open one follows its column.
  markDataHeadCells();
  renderDataFind();
  paintDataNameEditor({ focus: wasNaming });
  if (state.dataColumnMenu !== null) {
    if (getDataHeadCell(state.dataColumnMenu)) {
      renderDataColumnMenu();
      placeDataColumnMenu();
    } else closeDataColumnMenu({ focus: false });
  }
}

// ---- The row to add ----
// Under the last row, on the last page, a blank one: “＋” for its number, 加一行 in its first cell. It is no row of
// the table (not counted, not paged, not printed); its index is that of the row it would be, countTableRows(). A text
// typed in one of its cells adds the row, both one step. Not with 只看有问题的行 on or a panel open.
function isDataAddRowOffered() {
  return !state.dataView && !state.dataBatch && state.fields.some((field) => !state.droppedFields.has(field));
}

function isDataAddRow(index) {
  return index === countTableRows() && isDataAddRowOffered();
}

function buildDataAddRowHtml(index, dropped) {
  const words = escapeHtml(Lpick(DATA_ADD_ROW));
  const first = state.fields.findIndex((field) => !dropped.has(field));
  const cells = state.fields.map((field, column) => `<td data-row="${index}" data-col="${column}"${dropped.has(field) ? ' class="is-dropped"' : ""}>${column === first ? `<span class="data-add-hint">${words}</span>` : ""}</td>`);
  return `<tr class="is-add-row"><td class="data-add-line" title="${words}">${escapeHtml(Lpick(DATA_ADD_ROW_MARK))}</td>${cells.join("")}</tr>`;
}

// Whether count more rows fit; if not, it says so.
function canAddDataRows(count, pasted = false) {
  if (countTableRows() + count <= IMPORT_LIMITS.maxRows) return true;
  setDataEditMessage(() => formatDataRowsFull(IMPORT_LIMITS.maxRows, pasted), "warning");
  return false;
}

// count rows at the end with cells [{ index, field, value }] (a paste's may be of the rows above too), one step. With
// the first row added under a total it says that the total's figures leave the row out.
function addDataRows(count, cells, source = "typed") {
  if (!canAddDataRows(count, source === "paste")) return null;
  const isFirst = !state.addedRows.length;
  const step = applyTableStep({ kind: "addRows", source, count, cells });
  let last = state.baseRows.length - 1;
  while (last >= 0 && state.deletedRows.has(last)) last -= 1;
  if (step && isFirst && state.totalLabelRows.some((item) => item.index === last)) {
    const line = getTableLine(last);
    setDataViewMessage(() => formatDataTotalAbove(line));
  }
  return step;
}

// ＋ 加一行: the last page, the first cell of the row to add selected.
function openDataAddRow() {
  finishDataCellEdit();
  setDataEditMessage("");
  if (!canAddDataRows(1)) return false;
  if (state.dataBatch) closeDataBatch();
  if (state.dataView) showDataView(null, () => Lpick(DATA_ADD_ROW_LEFT));
  selectDataCell(countTableRows(), Math.max(0, state.fields.findIndex((field) => !state.droppedFields.has(field))));
  return true;
}

// Added rows undone are gone: what the page still pointed at among them goes too, before the table is drawn. The rows
// listed by 只看有问题的行 come back with a redo once nothing waits.
function forgetVanishedDataRows(count) {
  const isFewer = count < state.dataRowsDrawn;
  state.dataRowsDrawn = count;
  // Without fewer rows the row after the last is the one to add.
  const isGone = (cell) => Boolean(cell) && (isFewer ? cell.row >= count : cell.row > count);
  if (isGone(state.dataCell) || isGone(state.dataRange)) cancelDataRange({ keepSaid: true });
  if (isGone(state.dataCell)) state.dataCell = null;
  if (isGone(state.dataCellLast)) state.dataCellLast = null;
  if (isGone(state.dataColumnMenuCell)) state.dataColumnMenuCell = null;
  const view = state.dataView;
  if (view && view.rows.at(-1) >= count) {
    const rows = view.rows.filter((index) => index < count);
    setDataView(rows.length ? rows : null);
    if (state.dataView) state.dataView.cut = Boolean(state.recheckPending);
  } else if (view && view.cut && !state.recheckPending) {
    view.cut = false;
    refreshDataView();
  }
}

// The row a step up or down from a selected cell: stepDataViewRow(), and from the last row down the row to add.
function stepDataCellRow(index, step) {
  return stepDataViewRow(index, step) ?? (step > 0 && index === countTableRows() - 1 && isDataAddRowOffered() ? index + 1 : null);
}

function goToDataPage(action) {
  // Another page keeps an open editor's text.
  finishDataCellEdit();
  const { page, pageCount } = getRowPage((listDataViewRows() || getDataAreaRows()).length, state.dataPage);
  state.dataPage = movePage(action, page, pageCount);
  renderDataArea();
}

// 跳到第 N 行: the file row in the box. Found, its page opens, the row goes to the middle,
// flashes for a second (as a card does) and its row cell takes the focus; not found, a sentence says
// so, or asks for a row number. An empty box: nothing happens.
function goToDataRow() {
  const text = String(dom.dataGoToRow.value).trim();
  setDataGoToMessage("");
  setDataViewMessage("");
  if (!text) return;
  const line = /^\d+$/.test(text) ? Number(text) : 0;
  if (line < 1) {
    setDataGoToMessage(() => formatDataRowNumberNeeded());
    return;
  }
  if (!state.dataRowIndex) {
    state.dataRowIndex = new Map();
    getDataAreaRows().forEach((row, index) => {
      const rowLine = getSourceRowNumber(row);
      if (rowLine !== null && !state.dataRowIndex.has(rowLine)) state.dataRowIndex.set(rowLine, index);
    });
  }
  const index = state.dataRowIndex.get(line);
  if (index === undefined) {
    setDataGoToMessage(() => formatDataRowNotFound(text));
    return;
  }
  openDataViewRow(index);
  renderDataArea();
  const row = dom.dataTable.querySelector?.(`td[data-row="${index}"]`)?.closest("tr");
  if (!row) return;
  row.scrollIntoView({ block: "center", behavior: "instant" });
  flashCheckupCard(row);
  const lineCell = row.cells[0];
  lineCell.tabIndex = -1;
  lineCell.focus({ preventScroll: true });
}

function setDataGoToMessage(message) {
  writeOneOffMessage(dom.dataGoToMessage, "data-go-to-message", message, "");
}

// A new import: the rows' numbers, the box and its sentence.
function clearDataGoTo() {
  state.dataRowIndex = null;
  dom.dataGoToRow.value = "";
  setDataGoToMessage("");
}

// ---- Changing cells in the 数据 module ----
// state.dataCell: the selected cell { row, col } (row: index into state.rows, col: the field's
// position), or null. state.dataCellEdit: the open editor { row, col, field, start }, or null. The
// selected cell holds #dataCellInput, an input no one sees that takes the keys and an IME's
// composition; typing there opens #dataCellEditor in the cell.

function getDataCellElement(row, col) {
  return dom.dataTable.querySelector?.(`td[data-row="${row}"][data-col="${col}"]`) || null;
}

// The selection on the page drawn: the cell's outline, the input or the open editor in it, the block's frame. Off
// the page (or none), the two wait in their holder; the input of a block stays in a cell of the page, for the keys.
function paintDataCellSelection({ focus = false } = {}) {
  dom.dataTable.querySelectorAll?.("td.is-selected").forEach((cell) => cell.classList.remove("is-selected"));
  const at = state.dataCell;
  const cell = at ? getDataCellElement(at.row, at.col) : null;
  paintDataRange();
  if (!cell) {
    dom.dataCellHolder.append?.(dom.dataCellInput, dom.dataCellEditor);
    const keys = findDataRangeKeyCell();
    if (keys) {
      keys.append?.(dom.dataCellInput);
      if (focus) dom.dataCellInput.focus?.({ preventScroll: true });
    }
    return;
  }
  cell.classList.add("is-selected");
  const edit = state.dataCellEdit;
  if (edit && edit.row === at.row && edit.col === at.col) {
    dom.dataCellHolder.append?.(dom.dataCellInput);
    // The cell keeps the width it had with its text and the editor takes its inner width, both in px
    // (a percentage would still widen the column): the column does not move.
    const width = cell.getBoundingClientRect ? cell.getBoundingClientRect().width : cell.offsetWidth;
    if (width && cell.style) {
      const style = typeof getComputedStyle === "function" ? getComputedStyle(cell) : null;
      const sides = style ? ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((sum, name) => sum + (parseFloat(style[name]) || 0), 0) : 0;
      const inner = width - sides;
      cell.style.width = cell.style.minWidth = cell.style.maxWidth = `${width}px`;
      if (dom.dataCellEditor.style) dom.dataCellEditor.style.width = `${Math.max(0, inner)}px`;
    }
    cell.textContent = "";
    cell.append?.(dom.dataCellEditor);
    if (focus) dom.dataCellEditor.focus?.({ preventScroll: true });
    return;
  }
  dom.dataCellHolder.append?.(dom.dataCellEditor);
  cell.append?.(dom.dataCellInput);
  const row = getDataAreaRows()[at.row];
  const field = state.fields[at.col];
  dom.dataCellInput.setAttribute("aria-label", row ? formatDataCellLabel(getSourceRowNumber(row), field, getDataCellText(row, field)) : formatDataAddCellLabel(field));
  if (focus) dom.dataCellInput.focus?.({ preventScroll: true });
}

// Selects a cell (clamped to the table), on its page, in view; focus: the input takes the focus. A block is
// no longer chosen; keepRange: it stays (the cell is the one it starts from). pressed: with the mouse, which has the
// cell under it: the table does not scroll on from there, or a second press would be on another row.
function selectDataCell(row, col, { focus = true, keepRange = false, pressed = false, tabFrom = null } = {}) {
  const rows = getDataAreaRows();
  if (!rows.length || !state.fields.length) return;
  // The same cell (its editor opens) goes on with the run of Tabs, any other cell ends it.
  if (tabFrom || state.dataCell?.row !== row || state.dataCell?.col !== col) state.dataTabFrom = tabFrom;
  if (!keepRange) cancelDataRange();
  const at = { row: isDataAddRow(row) ? row : Math.max(0, Math.min(rows.length - 1, row)), col: Math.max(0, Math.min(state.fields.length - 1, col)) };
  state.dataCell = at;
  if (openDataViewRow(at.row)) renderDataArea();
  paintDataCellSelection({ focus });
  const cell = getDataCellElement(at.row, at.col);
  if (!cell) return;
  showDataCell(cell);
  if (!pressed) showRowToAdd();
}

// With the selected cell in the last row, the row to add under it is seen too.
function showRowToAdd() {
  const last = countTableRows() - 1;
  if (state.dataCell && state.dataCell.row === last && isDataAddRowOffered()) showDataRowBelow(last + 1);
}

// A row of the page drawn that is under what is seen, in view. Only the table's box scrolls, never the page.
function showDataRowBelow(row) {
  const box = dom.dataTableWrap;
  const cell = getDataCellElement(row, 0);
  if (!cell?.getBoundingClientRect || !box.getBoundingClientRect) return;
  const under = cell.getBoundingClientRect().bottom - (box.getBoundingClientRect().top + box.clientTop + box.clientHeight);
  if (under > 0) box.scrollTop += Math.ceil(under);
}

// A cell of the page drawn, in view. The head and the row column stay over the cells (sticky): the box's scroll
// padding keeps the cell out from under them.
function showDataCell(cell) {
  const head = dom.dataTable.tHead;
  const line = cell.closest?.("tr")?.cells?.[0];
  if (dom.dataTableWrap.style) dom.dataTableWrap.style.scrollPadding = `${head ? head.offsetHeight : 0}px 0 0 ${line ? line.offsetWidth : 0}px`;
  cell.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "instant" });
}

// The cell Tab (1) or Shift+Tab (-1) goes to: the next one in the row, then in the next
// row; null past the table's last cell and before its first.
function nextDataCell(at, step) {
  const columns = state.fields.length;
  const col = at.col + step;
  if (col >= 0 && col < columns) return { row: at.row, col };
  const row = stepDataCellRow(at.row, step);
  return row === null ? null : { row, col: step > 0 ? 0 : columns - 1 };
}

// Tab on the table's last cell, Shift+Tab on its first: the key is the browser's, so the focus goes to what
// is after or before the table. Going back, the table's box (a tab stop before its cells) is passed over.
function leaveDataTable(step) {
  if (step > 0) return;
  dom.dataTableWrap.tabIndex = -1;
  setTimeout(() => { dom.dataTableWrap.tabIndex = 0; }, 0);
}

// No cell selected any more; Enter on the box selects it again.
function dropDataCell() {
  state.dataCellLast = state.dataCell || state.dataCellLast;
  state.dataCell = null;
  cancelDataRange();
  paintDataCellSelection();
}

// Esc on the selected cell: an open question or menu first, then a block (only its first cell stays selected), else
// the cell is left and the table's box takes the focus: the next Tab goes on after the table, Shift+Tab before it.
function leaveDataCell() {
  if (state.dataEditNotice && state.dataEditNotice.ask) {
    answerDataPaste(false);
  } else if (state.dataColumnMenu !== null) {
    closeDataColumnMenu({ focus: false });
  } else if (state.dataRowMenu !== null || state.dataRowPick) {
    closeDataRowMenu({ focus: false });
  } else if (dropDataCopyPlace()) {
    if (["copied", "cut"].includes(state.dataRangeBar?.said)) state.dataRangeBar = null;
    paintDataCellSelection({ focus: true });
  } else if (readDataRange()) {
    selectDataCell(state.dataCell.row, state.dataCell.col);
  } else {
    setDataEditMessage("");
    dropDataCell();
    dom.dataTableWrap.focus?.({ preventScroll: true });
  }
}

// Enter on the table's box: the cell selected before, else the first one of the page.
function handleDataTableWrapKeydown(event) {
  if (event.key === "Escape" && event.target === dom.dataTableWrap && dropDataCopyPlace()) return true;
  if (event.target !== dom.dataTableWrap || event.key !== "Enter" || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
  event.preventDefault();
  const at = state.dataCellLast || { row: firstDataViewRow(), col: 0 };
  selectDataCell(at.row, at.col);
  return true;
}

// ← from the first column: the row's number, on its page and in view, has the focus; no cell is selected.
function focusDataLine(row) {
  selectDataCell(row, 0, { focus: false });
  const at = state.dataCell;
  if (!at) return;
  dropDataCell();
  getDataLineCell(at.row)?.focus?.({ preventScroll: true });
}

// Why a cell cannot be changed now, as a function of the language, or null: the column was removed.
function getDataCellRefusal(field) {
  if (state.droppedFields.has(field)) return () => formatDataCellDropped(field);
  return null;
}

// Opens the editor on a cell: its text as it is (spaces at the ends kept), or typed (what was typed on
// the selected cell, the editor then holds that), the caret at the end. Refused with a sentence in the
// 数据 module.
function startDataCellEdit(row, col, typed, { pressed = false } = {}) {
  const field = state.fields[col];
  const rows = getDataAreaRows();
  const isNew = isDataAddRow(row);
  if ((!rows[row] && !isNew) || field === undefined) return false;
  const refusal = getDataCellRefusal(field);
  if (refusal) {
    setDataEditMessage(refusal, "warning");
    return false;
  }
  if (isNew && !canAddDataRows(1)) return false;
  if (state.dataCellEdit) finishDataCellEdit();
  // A cell on another page (a block's first one): the page first, while nothing is edited. Drawn with the editor open,
  // the editor would lose the focus and be done with the first letter.
  if (dataViewPageOf(row) !== state.dataPage) {
    openDataViewRow(row);
    renderDataArea();
  }
  const value = isNew ? "" : rows[row][field];
  const start = value === null || value === undefined ? "" : String(value);
  // typed: the text was typed over the cell, so an arrow key ends it and goes on, as in Excel (F2, or a press in the box,
  // and the arrows move in the text).
  state.dataCellEdit = { row, col, field, start, typed: typed !== undefined };
  dom.dataCellEditor.value = typed === undefined ? start : typed;
  sizeDataCellEditor();
  dom.dataCellEditor.setAttribute("aria-label", isNew ? formatDataAddCellLabel(field) : formatDataCellLabel(getSourceRowNumber(rows[row]), field, null));
  // On a block's first cell the block stays, and the row under the table says what the keys do (renderDataRangeBar()).
  const keepRange = Boolean(readDataRange()) && state.dataCell.row === row && state.dataCell.col === col;
  if (keepRange) state.dataRangeBar = null;
  setDataEditMessage(keepRange ? "" : () => formatDataEditHint(Boolean(state.dataJump && !state.dataJump.columns), /[\r\n]/.test(dom.dataCellEditor.value)));
  selectDataCell(row, col, { focus: false, keepRange, pressed });
  paintDataCellSelection({ focus: true });
  // The caret after the text, nothing selected: a key adds to the text, it never replaces it.
  const end = dom.dataCellEditor.value.length;
  dom.dataCellEditor.setSelectionRange?.(end, end);
  if (typed) refreshDataSuggest();
  return true;
}

// A text with a line break gets a box of as many lines (up to 6), else one line.
function sizeDataCellEditor() {
  const lines = String(dom.dataCellEditor.value).split(/\r\n|\r|\n/).length;
  dom.dataCellEditor.rows = Math.min(6, lines);
  dom.dataCellEditor.classList.toggle("is-multiline", lines > 1);
}

// Esc: the editor closes, nothing changes, the cell stays selected.
function cancelDataCellEdit() {
  const edit = state.dataCellEdit;
  if (!edit) return;
  closeDataSuggest();
  state.dataCellEdit = null;
  setDataEditMessage("");
  renderDataArea();
  selectDataCell(edit.row, edit.col, { keepRange: true });
}

// The editor's text as a change, then where the selection goes. how: "enter", "tab", "shifttab" or
// "blur" (another cell clicked, a page, a module or the language changed: the text is kept). Text equal
// to what the cell had is no step; a box of lines gives \r\n and \r as \n, so both are compared
// with \n (a change is written with \n, as the export writes every line break). In the row to add, the text adds the
// row. Returns the step or null.
function commitDataCellEdit(how = "blur") {
  const edit = state.dataCellEdit;
  if (!edit) return null;
  closeDataSuggest();
  state.dataCellEdit = null;
  setDataEditMessage("");
  const value = String(dom.dataCellEditor.value);
  const same = value.replace(/\r\n?/g, "\n") === edit.start.replace(/\r\n?/g, "\n");
  const cells = [{ index: edit.row, field: edit.field, value }];
  const step = same ? null : isDataAddRow(edit.row) ? addDataRows(1, cells) : applyTableStep({ kind: "cells", cells });
  renderDataArea();
  if (how === "blur") return step;
  cancelDataRange();
  if (how === "tab" || how === "shifttab") {
    const to = nextDataCell(edit, how === "tab" ? 1 : -1) || edit;
    selectDataCell(to.row, to.col, { tabFrom: tabRunFrom(edit, to) });
    return step;
  }
  if (how === "stay") selectDataCell(edit.row, edit.col);
  else if (DATA_CELL_MOVES[how]) moveDataCell(edit, ...DATA_CELL_MOVES[how]);
  else moveAfterDataCellEdit(edit.row, edit.col);
  return step;
}

const DATA_CELL_MOVES = Object.freeze({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] });

function moveDataCell(at, rowStep, colStep) {
  selectDataCell(rowStep ? stepDataCellRow(at.row, rowStep) ?? at.row : at.row, at.col + colStep);
}

// Where the run of Tabs that goes from one cell to another began: its column, on the row it is on now.
function tabRunFrom(at, to) {
  const from = state.dataTabFrom && state.dataTabFrom.row === at.row ? state.dataTabFrom : at;
  return { row: to.row, col: from.col };
}

// Enter: with a bar over places, to the first place after the cell (the cell's own
// place, still a problem, stays in the list behind); else, or with none after it, to the next row.
function moveAfterDataCellEdit(row, col) {
  const jump = state.dataJump;
  if (jump && !jump.columns && jump.items.length) {
    const columns = new Map(state.fields.map((field, column) => [field, column]));
    const next = jump.items.findIndex((item) => item.index > row || (item.index === row && (columns.get(item.field) ?? -1) > col));
    if (next >= 0) {
      jump.position = next;
      jump.wanted = next;
      setDataJumpAnchor(jump);
      locateDataJump();
      return;
    }
  }
  // After Tabs along a row, Enter goes under the cell they began at.
  const from = state.dataTabFrom && state.dataTabFrom.row === row ? state.dataTabFrom.col : col;
  selectDataCell(stepDataCellRow(row, 1) ?? row, from);
}

// Ctrl / ⌘+Enter in the editor on a block: every cell of it gets the text.
function fillDataRangeFromEditor() {
  if (!state.dataCellEdit || !readDataRange()) return null;
  if (!readDataRangeCells(readDataRange()).count) return null;
  const text = String(dom.dataCellEditor.value);
  state.dataCellEdit = null;
  setDataEditMessage("");
  renderDataArea();
  return fillDataRange(text);
}

// Any way out of the editor that keeps its text (a page, a module, the language): one call each. The name of a
// column being typed too.
function finishDataCellEdit() {
  commitDataNameEdit("blur");
  return state.dataCellEdit ? commitDataCellEdit("blur") : null;
}

// Delete / Backspace on the selected cell: the cell blank, one step.
function clearDataCell(row, col) {
  const field = state.fields[col];
  const refusal = getDataCellRefusal(field);
  if (refusal) {
    setDataEditMessage(refusal, "warning");
    return null;
  }
  setDataEditMessage("");
  const step = applyTableStep({ kind: "cells", cells: [{ index: row, field, value: "" }] });
  selectDataCell(row, col);
  return step;
}

function setDataEditMessage(message, tone = "") {
  writeOneOffMessage(dom.dataEditMessage, "data-edit-message", message, tone);
}

// An IME is composing: Enter picks a word, Tab and Esc are its own.
function isComposingKey(event) {
  return Boolean(event.isComposing) || event.keyCode === 229;
}

// Keys on the selected cell's input. Returns true when the key was taken.
function handleDataCellInputKeydown(event) {
  const at = state.dataCell;
  if (at && !state.dataCellEdit && !isComposingKey(event) && (openDataCellMenuByKey(event) || handleDataFarKey(event))) return true;
  if (!at || state.dataCellEdit || isComposingKey(event) || event.ctrlKey || event.metaKey) return false;
  // Alt+↓ opens the column's menu, as Excel does; closed, the focus is back on the cell.
  if (event.altKey) {
    if (event.key !== "ArrowDown") return false;
    event.preventDefault();
    return openDataColumnMenu(at.col, { cell: at });
  }
  if (event.key === "Tab") {
    const step = event.shiftKey ? -1 : 1;
    const to = nextDataCell(at, step);
    if (!to) {
      leaveDataTable(step);
      return false;
    }
    event.preventDefault();
    selectDataCell(to.row, to.col, { tabFrom: tabRunFrom(at, to) });
    return true;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    leaveDataCell();
    return true;
  }
  const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
  if (move && event.shiftKey && !isWindowMatching(TOUCH_QUERY)) {
    event.preventDefault();
    stepDataRange(move[0], move[1]);
    return true;
  }
  if (event.key === "ArrowLeft" && at.col === 0) {
    event.preventDefault();
    // The row to add has no menu.
    if (!isDataAddRow(at.row)) focusDataLine(at.row);
    return true;
  }
  if (move) {
    event.preventDefault();
    selectDataCell(move[0] ? stepDataCellRow(at.row, move[0]) ?? at.row : at.row, at.col + move[1]);
    return true;
  }
  if (event.key === "Enter" || event.key === "F2") {
    event.preventDefault();
    startDataCellEdit(at.row, at.col);
    return true;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    if (readDataRange()) clearDataRange();
    else if (!isDataAddRow(at.row)) clearDataCell(at.row, at.col);
    return true;
  }
  return false;
}

// What reached the input (typed, or what a composition ended with): the editor opens with it.
// Ctrl / ⌘+C on the selected cell copies its text (a formula error its error text), written
// by formatClipboardCell(). The text is kept: pasted back here it has its own line breaks, not the clipboard's.
// On a block, the block (copyDataRangeTo()).
function handleDataCellCopy(event) {
  const at = state.dataCell;
  const row = at ? getDataAreaRows()[at.row] : null;
  if (!row || state.dataCellEdit || state.dataCellComposing || !event.clipboardData) return false;
  if (copyDataRangeTo(event.clipboardData, dataCopyAs || undefined)) {
    if (dataCopyAs?.cut) noteDataCut();
    event.preventDefault();
    return true;
  }
  const field = state.fields[at.col];
  const text = ruleFormulaErrorOf(row, field) || ruleCellText(row[field]);
  noteDataCellCopied(text);
  writeDataClipboard(event.clipboardData, formatClipboardCell(text), [[text]], [field]);
  if (dataCopyAs?.cut) noteDataCut();
  event.preventDefault();
  return true;
}

// Ctrl / ⌘+V on the selected cell: the cells copied in Excel or WPS go right and down from
// it, one step (source paste, no rule). In the editor, and while an IME composes, the paste is the browser's.
// An empty clipboard (or one without text) does nothing. On a block one cell pasted goes in every cell; several go from
// the block's top left cell on, and the block stays.
function handleDataCellPaste(event) {
  const at = state.dataCell;
  if (!at || state.dataCellEdit || state.dataCellComposing || event.isComposing || !event.clipboardData) return false;
  event.preventDefault();
  return pasteDataText(String(event.clipboardData.getData("text/plain") || ""));
}

// What was cut goes once, from the block's top left cell on, and leaves its old place; after Esc or a change it is pasted
// as a copy, and it says so.
function pasteDataText(text) {
  if (text && !isOwnCopy(text)) {
    state.dataCut = null;
    dropDataCopyPlace();
  }
  const grid = readPastedGrid(text);
  const range = readDataRange();
  const { row, col } = range ? { row: range.top, col: range.left } : state.dataCell;
  if (!grid.length) return true;
  const cut = readDataCut(text);
  if (cut === "move") {
    pasteDataCells(row, col, grid, state.dataCut);
    return true;
  }
  const step = range && grid.length === 1 && grid[0].length === 1
    ? writeDataRange(grid[0][0], "filled", { source: "paste" })
    : pasteDataCells(row, col, range ? tileDataGrid(grid, range) : grid);
  if (cut === "late" && step) {
    state.dataCut = null;
    setDataEditMessage(() => Lpick(DATA_CUT_LEFT), "warning");
  }
  return true;
}

// Fills the grid from a cell: says why not, asks over 200,000 cells, or makes the step. cut: the cells are moved
// (state.dataCut): their old places are cleared with it; the size is of what is pasted.
function pasteDataCells(row, col, grid, cut = null) {
  setDataEditMessage("");
  const { cells, ...said } = buildPasteCells(row, state.fields[col], grid);
  // Nothing but blank lines past the table's end.
  if (!said.rows) return null;
  const paste = { ...said, count: cells.length, one: grid.length === 1 && grid[0].length === 1 };
  if (!cells.length) {
    const field = state.fields[col];
    setDataEditMessage(() => (paste.one ? formatDataCellDropped(field) : formatDataPasteSkipped(paste.skipped)), "warning");
    return null;
  }
  if (isDataPasteHidden(cells)) return null;
  if (paste.added && !canAddDataRows(paste.added, true)) return null;
  const size = judgeStepSize(cells.length);
  if (size === "refuse") {
    setDataEditMessage(() => formatStepSizeRefused(cells.length), "warning");
    return null;
  }
  if (cut) {
    const { clear, stayed, covered } = readDataMove(cut, col, cells, said.rows);
    clear.forEach((cell) => cells.push(cell));
    paste.moved = { rows: cut.rows.length, columns: cut.fields.length, stayed, covered };
  }
  const ask = { row, col, cells, paste, version: state.dataVersion };
  if (size === "ask") {
    state.dataEditNotice = { readings: [], ...(state.dataEditNotice || {}), ask };
    renderDataEditNotice();
    dom.dataEditNotice.querySelector?.("button[data-paste-ask]")?.focus?.();
    return null;
  }
  return applyDataPaste(ask);
}

// The rows pasted into are counted by their places in the table; one that is not shown
// among them: nothing is pasted, and it says so.
function isDataPasteHidden(cells) {
  if (!state.dataView || cells.every((cell) => state.dataView.positions.has(cell.index))) return false;
  setDataEditMessage(() => Lpick(DATA_VIEW_PASTE_REFUSED), "warning");
  return true;
}

function applyDataPaste({ row, col, cells, paste }) {
  if (isDataPasteHidden(cells)) return null;
  const place = paste.moved ? null : readDataCopyPlace();
  const step = paste.added ? addDataRows(paste.added, cells, "paste") : applyTableStep({ kind: "cells", source: "paste", cells });
  keepDataCopyPlace(place, step);
  // Pasted again it is a copy.
  if (paste.moved) state.dataCut = state.dataCopyPlace = null;
  if (!step && readDataRange()) paintDataCellSelection({ focus: true });
  else {
    selectDataCell(row, col);
    // What was pasted is chosen, as in Excel.
    if (step) {
      setDataRangeEnd(row + paste.rows - 1, col + paste.columns - 1);
      paintDataCellSelection({ focus: true });
    }
  }
  if (!step) {
    setDataEditMessage(() => formatDataPasteSame(paste), "warning");
    return null;
  }
  state.dataEditNotice = { readings: [], ...(state.dataEditNotice || {}), done: { step: step.id, count: cells.length, paste } };
  renderDataEditNotice();
  // The last row added, when it is on this page (the line above may have taken some of the table's room).
  if (paste.added) {
    showDataRowBelow(countTableRows() - 1);
    showRowToAdd();
  }
  return step;
}

// 确定 or 不粘贴了 (Esc) of the question. A table changed meanwhile has taken the question away.
function answerDataPaste(yes) {
  const ask = state.dataEditNotice && state.dataEditNotice.ask;
  if (!ask) return null;
  state.dataEditNotice = { ...state.dataEditNotice, ask: null };
  renderDataEditNotice();
  if (yes && ask.version === state.dataVersion) return applyDataPaste(ask);
  if (readDataRange()) paintDataCellSelection({ focus: true });
  else selectDataCell(ask.row, ask.col);
  return null;
}

function handleDataEditNoticeKeydown(event) {
  if (event.key !== "Escape" || isComposingKey(event) || !state.dataEditNotice || !state.dataEditNotice.ask) return;
  event.preventDefault();
  answerDataPaste(false);
}

function takeDataCellInput(text) {
  const at = state.dataCell;
  dom.dataCellInput.value = "";
  if (!at || state.dataCellEdit || !text) return false;
  return startDataCellEdit(at.row, at.col, text);
}

// Keys in the editor. Returns true when the key was taken.
function handleDataCellEditorKeydown(event) {
  if (!state.dataCellEdit || isComposingKey(event)) return false;
  if (handleDataSuggestKey(event)) return true;
  if (event.key === "Enter" && event.altKey) {
    // A line break in the cell (any box).
    event.preventDefault();
    const editor = dom.dataCellEditor;
    if (editor.setRangeText) editor.setRangeText("\n", editor.selectionStart, editor.selectionEnd, "end");
    else editor.value = `${editor.value}\n`;
    sizeDataCellEditor();
    return true;
  }
  if (event.key === "Enter" && !event.shiftKey && (event.ctrlKey || event.metaKey) && readDataRange()) {
    event.preventDefault();
    fillDataRangeFromEditor();
    return true;
  }
  if (event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    commitDataCellEdit("enter");
    return true;
  }
  if (event.key === "Enter") {
    // Shift + Enter up, Ctrl / ⌘ + Enter stays.
    event.preventDefault();
    commitDataCellEdit(event.shiftKey ? "ArrowUp" : "stay");
    return true;
  }
  if (event.key === "F2") {
    event.preventDefault();
    state.dataCellEdit.typed = !state.dataCellEdit.typed;
    return true;
  }
  if (state.dataCellEdit.typed && DATA_CELL_MOVES[event.key] && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    commitDataCellEdit(event.key);
    return true;
  }
  if (event.key === "Tab") {
    // At the table's last (first) cell the change is done and the key is the browser's.
    const step = event.shiftKey ? -1 : 1;
    // In the last cell of the row to add, a text adds the row: the next cell is the first of the row to add after it.
    const adds = step > 0 && isDataAddRow(state.dataCellEdit.row) && dom.dataCellEditor.value !== "";
    const inside = adds || Boolean(nextDataCell(state.dataCellEdit, step));
    if (inside) event.preventDefault();
    commitDataCellEdit(event.shiftKey ? "shifttab" : "tab");
    if (!inside) leaveDataTable(step);
    return inside;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    cancelDataCellEdit();
    return true;
  }
  return false;
}

// A press on a cell (pointerdown, before any blur): an open editor elsewhere is done, the cell selected; with Shift
// the block's other end goes there. Held, the pointer draws a block (startDataRangeDrag()).
function handleDataTablePointerDown(event) {
  if (event.target.closest?.("#dataCellEditor, #dataNameEditor")) {
    if (state.dataCellEdit) state.dataCellEdit.typed = false;
    return;
  }
  // The right button opens a menu (handleDataTableContextMenu()); on a block it leaves the block.
  if (event.button === 2) {
    // With Shift it opens the browser's own menu and chooses nothing.
    if (event.shiftKey) {
      event.preventDefault();
      return;
    }
    const pressed = event.target.closest?.("td[data-row]");
    const range = readDataRange();
    const [row, col] = [Number(pressed?.dataset.row), Number(pressed?.dataset.col)];
    if (!pressed) return;
    if (range && row >= range.top && row <= range.bottom && col >= range.left && col <= range.right) {
      event.preventDefault();
      finishDataCellEdit();
      paintDataCellSelection({ focus: true });
      return;
    }
  }
  // With a mouse a row number or a column name is chosen, all of it; ⋯, ▾ and Ctrl go on to the menus.
  if (pressDataHead(event)) return;
  // A press on a row cell while the editor is open: the row is taken now (the draw that ends the edit
  // takes the cell away before its click), the change is done, then the row's menu opens as always.
  state.dataRowMenuTaken = false;
  const line = event.target.closest?.("td.data-line");
  if (line && (state.dataCellEdit || state.dataNameEdit)) {
    const index = getDataLineRow(line);
    event.preventDefault();
    finishDataCellEdit();
    if (index !== null && pressDataRow(index, event)) state.dataRowMenuTaken = true;
    return;
  }
  // Shift or Ctrl on a row number chooses rows, it selects no text.
  if (line && (event.shiftKey || event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    return;
  }
  // The same for a column name.
  state.dataColumnMenuTaken = false;
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  if (head && (state.dataCellEdit || state.dataNameEdit)) {
    const column = getDataHeadColumn(head);
    event.preventDefault();
    finishDataCellEdit();
    if (column !== null && openDataColumnMenu(column)) state.dataColumnMenuTaken = true;
    return;
  }
  const cell = event.target.closest?.("td[data-row]");
  if (!cell) {
    // “＋”, the row to add's number: its first cell.
    if (!event.target.closest?.("td.data-add-line")) return;
    event.preventDefault();
    openDataAddRow();
    return;
  }
  event.preventDefault();
  finishDataCellEdit();
  const [row, col] = [Number(cell.dataset.row), Number(cell.dataset.col)];
  if (event.shiftKey && state.dataCell && !isDataAddRow(state.dataCell.row) && !isWindowMatching(TOUCH_QUERY)) extendDataRange(row, col);
  else selectDataCell(row, col, { pressed: true });
  startDataRangeDrag(event);
}

function handleDataTableDoubleClick(event) {
  const cell = event.target.closest?.("td[data-row]");
  if (!cell || event.target.closest?.("#dataCellEditor")) return;
  const text = cell.textContent;
  const caret = document.caretPositionFromPoint?.(event.clientX, event.clientY);
  const at = caret && caret.offsetNode?.nodeType === 3 && cell.contains(caret.offsetNode) ? caret.offset : null;
  if (!startDataCellEdit(Number(cell.dataset.row), Number(cell.dataset.col), undefined, { pressed: true })) return;
  // The caret where the press was, when the cell showed its text as it is.
  if (at !== null && text === dom.dataCellEditor.value) dom.dataCellEditor.setSelectionRange?.(at, at);
}

// The editor lost the focus to anything else: its text is kept (a removal by a draw is not a blur).
function handleDataCellEditorBlur() {
  if (state.dataCellEdit && dom.dataCellEditor.isConnected !== false) commitDataCellEdit("blur");
}

// 上一处 / 下一处 or 不用改 pressed while the editor is open: the change is done and the bar stays at the
// place it is at after it; the click that follows takes no further step (stepDataJump()), and keeps nothing when
// the cell did change (keepDataJumpPlace()).
function handleDataJumpStepPointerDown(event) {
  if (!state.dataCellEdit) return;
  const step = commitDataCellEdit("blur");
  state.dataJumpStepTaken = event?.currentTarget !== dom.dataJumpKeep || Boolean(step);
}

// The line over the table says what the last change did: a column read another
// way now.
function renderDataEditNotice() {
  const notice = state.dataEditNotice;
  // A type changed from this table.
  const parts = [buildFieldTypeNoticeHtml("data")].filter(Boolean);
  // A paste over 200,000 cells asks here first.
  if (notice && notice.ask) {
    const [yes, no] = Lpick(DATA_PASTE_ASK_BUTTONS);
    parts.push(`<span>${escapeHtml(formatDataPasteAsk(notice.ask.cells.length))}</span> <button type="button" class="secondary-button" data-paste-ask="yes">${escapeHtml(yes)}</button> <button type="button" class="secondary-button" data-paste-ask="no">${escapeHtml(no)}</button>`);
  }
  // After adding, deleting or restoring rows the sentence says so first.
  const cause = notice && notice.cause ? { ...notice.cause, lines: notice.cause.rows.map(getTableLine) } : null;
  // After the 一起改 panel's step, what it did, with 撤销 while it is the last step.
  if (notice && notice.done) {
    const last = state.editSteps[state.editPosition - 1];
    const undo = last && last.id === notice.done.step ? `<span class="screen-only"> · <button type="button" class="text-button" data-edit-undo="true">${escapeHtml(L("撤销", "Undo"))}</button></span>` : "";
    const left = notice.done.timeLeft ? ` · ${formatDataBatchTimeLeft(notice.done.timeLeft)}` : "";
    const words = notice.done.paste ? (notice.done.paste.moved ? formatDataMoved : formatDataPasted)(notice.done.paste) : notice.done.tool ? formatDataToolDone(notice.done.tool, notice.done.count) : notice.done.rows ? formatDataBatchRowsDeleted(notice.done.count) : formatDataBatchDone(notice.done.count, notice.done.to);
    parts.push(`<span>${escapeHtml(words + left)}</span>${undo}`);
  }
  if (notice) notice.readings.forEach((reading) => parts.push(`<span>${escapeHtml(formatDataReadingChanged(reading, cause))}</span>`));
  dom.dataEditNotice.innerHTML = parts.join(" ");
  dom.dataEditNotice.classList.toggle("hidden", !parts.length);
}

// The buttons on the line over the table.
function handleDataEditNoticeClick(event) {
  // 撤销 after the 一起改 panel's step.
  // The button's own mark, not only the selector: a button of the line is one or the other.
  const back = event.target.closest?.("button[data-type-back]");
  if (back && back.dataset && back.dataset.typeBack) {
    handleFieldTypeBackClick(event);
    return;
  }
  const undo = event.target.closest?.("button[data-edit-undo]");
  if (undo && undo.dataset && undo.dataset.editUndo) {
    moveDataStep(-1);
    return;
  }
  const asked = event.target.closest?.("button[data-paste-ask]");
  if (asked && asked.dataset && asked.dataset.pasteAsk) {
    answerDataPaste(asked.dataset.pasteAsk === "yes");
    return;
  }
}
