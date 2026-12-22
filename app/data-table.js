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

// Table HTML of one page of rows: the file row ("—" when the row has none), an
// optional note column, then every field as displayed and escaped. entries:
// [{ row, line, note, highlightField, place }]; with a place (v3.5.0) the file row is a button that opens the
// 数据 module there; a null row (a parse warning without an
// imported row) leaves the field cells empty, and the highlightField cell gets
// class "cell-problem". Pure: no DOM, no state.
function buildRowTableHtml(fields, entries, { withNote = false } = {}) {
  const cell = (entry, field) => {
    if (!entry.row) return "<td></td>";
    const value = escapeHtml(displayValue(entry.row[field]));
    return entry.highlightField !== undefined && entry.highlightField !== null && field === entry.highlightField
      ? `<td class="cell-problem">${value}</td>`
      : `<td>${value}</td>`;
  };
  return `
    <thead>
      <tr><th>${L("文件行号", "File row")}</th>${withNote ? `<th>${L("说明", "Note")}</th>` : ""}${fields.map((field) => `<th>${escapeHtml(field)}</th>`).join("")}</tr>
    </thead>
    <tbody>
      ${entries.map((entry) => `<tr><td>${entry.line === null || entry.line === undefined ? "—" : entry.place === undefined || entry.place === null ? escapeHtml(entry.line) : `<button type="button" class="data-row-button" data-data-row="${entry.place}" aria-label="${escapeHtml(formatDataRowButton(entry.line))}">${escapeHtml(entry.line)}</button>`}</td>${withNote ? `<td>${escapeHtml(entry.note || "")}</td>` : ""}${fields.map((field) => cell(entry, field)).join("")}</tr>`).join("")}
    </tbody>
  `;
}

// ---- v3.5.0: the 数据 module (口径 A, B1–B5) ----
// The rows the 数据 module shows: every row of the file, in file order, the rows left out too. The one
// place it reads rows from (v4.0.0 will return the edited table here).
function getDataAreaRows() {
  return getCurrentTable().rows;
}

// One cell of the 数据 table: data-row is the index into state.rows, data-col the field's position in
// state.fields (never the field's name, which may hold quotes). The value as displayed everywhere.
// mark: the classes of a place of the open bar, or "". was (v4.0.0 ③): the text the cell had at import
// when it was changed (a formula error's with its note), else undefined: a small blue triangle and
// “原来是：…” (a blank one “（空值）”) on hover.
// v4.1.0 ③: preview, while the 一起改 panel is open: { now (what it shows now), after } for a cell it changes:
// the text now struck through in gray, then the text after in blue (a blank “（空值）”).
function buildDataAreaCellHtml(rowIndex, colIndex, value, mark = "", was = undefined, preview = undefined) {
  const classes = [mark, was === undefined ? "" : "is-edited", preview === undefined ? "" : "is-batch-preview"].filter(Boolean).join(" ");
  const title = was === undefined ? "" : ` title="${escapeHtml(formatDataCellWas(was))}"`;
  const content = preview === undefined
    ? escapeHtml(displayValue(value))
    : `<s class="data-batch-was">${escapeHtml(preview.now)}</s><span class="data-batch-to">${escapeHtml(preview.after === "" ? Lpick(DATA_BATCH_BLANK) : preview.after)}</span>`;
  return `<td data-row="${rowIndex}" data-col="${colIndex}"${classes ? ` class="${classes}"` : ""}${title}>${content}</td>`;
}

// What a changed cell had at import, for its title: the text, “（空值）” for a blank, the error of a
// formula error cell with “（公式错误）”.
function describeDataCellOriginal(index, field) {
  const errors = state.sourceFormulaErrors.get(state.baseRows[index]);
  if (errors && errors[field]) return { text: String(errors[field]), formulaError: true };
  const original = state.baseRows[index][field];
  return { text: original === null || original === undefined ? "" : String(original), formulaError: false };
}

// ---- v4.2.0 ⑥ (spec 8): 只看有问题的行 ----
// The rows listed are those of the checkup's 8 kinds (state.checkupSummary.kindsOfRow, the rows 体检结果 counts),
// in table order. They only get more while it is on: a row repaired stays, marked 已改好, until 收起改好的 or the
// next time it is turned on. Everything that goes by rows asks the next three functions; a cell's data-row is
// still the index into state.rows.

// The rows listed (indexes, in order), or null: every row.
function listDataViewRows() {
  return state.dataView ? state.dataView.rows : null;
}

// The page (1-based) a row is on, or null when it is not listed.
function dataViewPageOf(index) {
  const position = state.dataView ? state.dataView.positions.get(index) : index;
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

// The rows listed that have no problem any more: not the deleted ones nor those left out, which have their
// own mark.
function listFixedDataRows() {
  const rows = listDataViewRows();
  if (!rows || !state.checkupSummary) return [];
  const { kindsOfRow } = state.checkupSummary;
  const excluded = getExcludedIndexSet();
  const table = getCurrentTable();
  return rows.filter((index) => !kindsOfRow.has(index) && !excluded.has(index) && !table.isDeleted(index));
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
  if (rows.length) showDataView(rows);
  else showDataView(null, () => Lpick(DATA_VIEW_DONE));
  (state.dataView ? dom.dataTableWrap : dom.dataOnlyProblems.disabled ? dom.dataTableWrap : dom.dataOnlyProblems).focus?.({ preventScroll: true });
}

function setDataViewMessage(message) {
  writeOneOffMessage(dom.dataViewMessage, "data-view-message", message, "");
}

// The button with the rows 体检结果 counts (gray at 0), and the line over the table: each color's kind and its
// places; not while the jump bar or the 一起改 panel is open, which have marks of their own.
function renderDataView() {
  const summary = state.checkupSummary;
  const count = summary ? summary.rowCount : 0;
  dom.dataOnlyProblemsCount.textContent = formatInteger(count);
  dom.dataOnlyProblems.disabled = !state.dataView && !count;
  dom.dataOnlyProblems.setAttribute("aria-pressed", String(Boolean(state.dataView)));
  const shown = Boolean(state.dataView) && !state.dataJump && !state.dataBatch;
  const fixed = shown ? listFixedDataRows().length : 0;
  const kinds = shown && summary ? summary.kinds : [];
  dom.dataViewLegend.classList.toggle("hidden", !kinds.length && !fixed);
  dom.dataViewKinds.innerHTML = kinds.map(({ kind, cells }) => `<span><span class="sidebar-dot" data-kind="${kind}" aria-hidden="true"></span>${escapeHtml(Lpick(CHECKUP_KIND_NAMES[kind]))} ${formatInteger(cells.length)}</span>`).join("");
  dom.dataViewFixed.textContent = fixed ? formatDataViewFixed(fixed) : "";
  dom.dataViewCollapse.textContent = fixed ? Lpick(DATA_VIEW_COLLAPSE) : "";
  dom.dataViewCollapse.classList.toggle("hidden", !fixed);
}

// One page of the file's rows, state.dataPage clamped. A row left out of the analysis stays in its
// place, gray (is-excluded) with 不计入 in its row cell. The words are picked once per draw.
function renderDataArea() {
  const rows = getDataAreaRows();
  const view = listDataViewRows();
  const listed = view ? view.length : rows.length;
  const { page, pageCount, start, end } = getRowPage(listed, state.dataPage);
  state.dataPage = page;
  const excluded = getExcludedIndexSet();
  // ⑤: a deleted row is said and drawn as deleted, never as left out (a row both deleted and left out is
  // deleted, spec 3.2).
  const table = getCurrentTable();
  let deletedCount = 0;
  let excludedCount = 0;
  excluded.forEach((index) => {
    if (!table.isDeleted(index)) excludedCount += 1;
  });
  for (let index = 0; index < rows.length; index += 1) {
    if (table.isDeleted(index)) deletedCount += 1;
  }
  [dom.dataGoToBefore.textContent, dom.dataGoToAfter.textContent] = Lpick(DATA_GO_TO_WORDS);
  dom.dataPageInfo.textContent = formatDataPageInfo(page, pageCount, rows.length, deletedCount, excludedCount, view ? listed : null);
  setPagerButtons([dom.dataFirstPage, dom.dataPrevPage, dom.dataNextPage, dom.dataLastPage], page, pageCount);
  const fields = state.fields;
  const tag = `<span class="data-excluded-tag">${escapeHtml(Lpick(DATA_AREA_EXCLUDED_TAG))}</span>`;
  const deletedTag = `<span class="data-excluded-tag">${escapeHtml(Lpick(DATA_AREA_DELETED_TAG))}</span>`;
  const goingTag = `<span class="data-excluded-tag data-batch-going">${escapeHtml(Lpick(DATA_BATCH_GOING_TAG))}</span>`;
  const droppedTag = `<span class="data-excluded-tag">${escapeHtml(Lpick(DATA_AREA_DROPPED_TAG))}</span>`;
  const body = [];
  // v4.1.0 ③: while the 一起改 panel is open the bar folds away, and its places are not marked; the cells
  // the panel changes show the change.
  const batch = getOpenDataBatch();
  const jump = batch ? null : state.dataJump;
  const current = jump ? jump.items[jump.position] : null;
  // A bar over columns: the one it is on.
  const currentColumn = jump && jump.columns ? jump.columns[jump.position] : undefined;
  // The kind picks the color of the places (style.css), the dot's of the bar and the card.
  dom.dataTable.dataset.kind = jump ? dataJumpKind(jump) : "";
  const dropped = new Set(fields.filter((field) => table.isDropped(field)));
  // v4.2.0 ⑥: the rows of the page; with 只看有问题的行 each problem in its kind's color, a repaired row 已改好.
  const pageRows = view ? view.slice(start, end) : Array.from({ length: Math.min(end, rows.length) - start }, (_, offset) => start + offset);
  renderDataView();
  const marks = view && !batch && !jump ? buildDataViewMarks(pageRows) : null;
  const fixed = view ? new Set(listFixedDataRows()) : null;
  const fixedTag = `<span class="data-excluded-tag data-fixed-tag">${escapeHtml(Lpick(DATA_AREA_FIXED_TAG))}</span>`;
  for (const index of pageRows) {
    const row = rows[index];
    const mark = marks ? marks.get(index) : null;
    const line = getSourceRowNumber(row);
    const isDeleted = table.isDeleted(index);
    const isExcluded = !isDeleted && excluded.has(index);
    // The open bar's places: whole rows (null) or fields; the place it is on has an outline.
    const marked = jump ? jump.marks.get(index) : undefined;
    const isCurrent = Boolean(current) && current.index === index;
    // v4.1.0 ⑤: a row the open panel would delete.
    const isGoing = Boolean(batch) && batch.deleting.has(index);
    const classes = [isDeleted ? "is-deleted" : "", isExcluded ? "is-excluded" : "", isGoing ? "is-batch-deleting" : "", mark && mark.row ? `is-view-row is-view-${mark.row}` : "", marked === null ? "is-problem-row" : "", marked === null && isCurrent ? "is-current-row" : ""].filter(Boolean).join(" ");
    const placeOf = (field) => (field === currentColumn ? "is-problem-column" : marked && marked.has(field) ? `is-problem${isCurrent && current.field === field ? " is-current" : ""}` : "");
    // ⑥: a removed column's cells are striped (is-dropped) and cannot be changed.
    const viewKindOf = (field) => (mark ? mark.cells.get(field) : undefined);
    const markOf = (field) => [placeOf(field), viewKindOf(field) ? `is-view-cell is-view-${viewKindOf(field)}` : "", dropped.has(field) ? "is-dropped" : ""].filter(Boolean).join(" ");
    // v4.0.0 ③: a changed cell says what it was.
    const edited = state.cellEdits.get(index);
    const wasOf = (field) => (edited && Object.prototype.hasOwnProperty.call(edited, field) ? describeDataCellOriginal(index, field) : undefined);
    // A formula error cell shows blank; its preview strikes through its error.
    const changes = batch ? batch.preview.get(index) : undefined;
    const previewOf = (field) => {
      if (!changes || !changes.has(field)) return undefined;
      const error = state.sourceFormulaErrors.get(row)?.[field];
      // v4.1.0 ④: the panel of writings shows the spaces and characters that cannot be seen.
      // ⑥: so do the tools (spaces found, trimmed or written by a replacement).
      const visible = batch.kind === "lookAlike" || isDataTool(batch.kind);
      return { now: error ? String(error) : visible && !isMissing(row[field]) ? formatVisibleText(ruleCellText(row[field])) : displayValue(row[field]), after: isDataTool(batch.kind) ? formatVisibleText(changes.get(field)) : changes.get(field) };
    };
    body.push(`<tr${classes ? ` class="${classes}"` : ""}><td class="data-line">${line === null ? "—" : escapeHtml(line)}${isDeleted ? deletedTag : isExcluded ? tag : fixed && fixed.has(index) ? fixedTag : ""}${isGoing ? goingTag : ""}</td>${fields.map((field, column) => buildDataAreaCellHtml(index, column, viewKindOf(field) === "lookAlike" ? formatVisibleText(row[field]) : row[field], markOf(field), wasOf(field), previewOf(field))).join("")}</tr>`);
  }
  // v4.0.0 ③: the selected cell's input (and an open editor) leave with the old cells; they come back
  // into the new ones, with the focus they had.
  const focused = document.activeElement;
  const hadFocus = Boolean(focused) && (focused === dom.dataCellInput || focused === dom.dataCellEditor);
  dom.dataTable.innerHTML = `<thead><tr><th class="data-line-head">${escapeHtml(Lpick(DATA_AREA_ROW_HEAD))}</th>${fields.map((field) => {
    const classes = [field === currentColumn ? "is-current-column" : "", dropped.has(field) ? "is-dropped" : ""].filter(Boolean).join(" ");
    // ⑨: a removed column's struck-through name and 已去掉 by it, like 已删除 by a deleted row's number.
    return dropped.has(field)
      ? `<th class="${classes}"><span class="data-dropped-name">${escapeHtml(field)}</span>${droppedTag}</th>`
      : `<th${classes ? ` class="${classes}"` : ""}>${escapeHtml(field)}</th>`;
  }).join("")}</tr></thead><tbody>${body.join("")}</tbody>`;
  paintDataCellSelection({ focus: hadFocus });
  renderDataEditNotice();
  renderDataEditBar();
  // ⑤: the row cells open the row's menu; an open menu follows its row (drawn again, or closed when the
  // row is not on this page).
  markDataLineCells();
  if (state.dataRowMenu !== null) {
    if (getDataLineCell(state.dataRowMenu)) {
      renderDataRowMenu();
      placeDataRowMenu();
    } else closeDataRowMenu({ focus: false, keep: true });
  }
  // ⑥: the column names open the column's menu; an open one follows its column.
  markDataHeadCells();
  if (state.dataColumnMenu !== null) {
    if (getDataHeadCell(state.dataColumnMenu)) {
      renderDataColumnMenu();
      placeDataColumnMenu();
    } else closeDataColumnMenu({ focus: false });
  }
}

function goToDataPage(action) {
  // v4.0.0 ③: another page keeps an open editor's text.
  finishDataCellEdit();
  const { page, pageCount } = getRowPage((listDataViewRows() || getDataAreaRows()).length, state.dataPage);
  state.dataPage = movePage(action, page, pageCount);
  renderDataArea();
}

// 跳到第 N 行 (口径 B6): the file row in the box. Found, its page opens, the row goes to the middle,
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

// ---- v4.0.0 ③: changing cells in the 数据 module (spec 5.1, R23, R27, R31) ----
// state.dataCell: the selected cell { row, col } (row: index into state.rows, col: the field's
// position), or null. state.dataCellEdit: the open editor { row, col, field, start }, or null. The
// selected cell holds #dataCellInput, an input no one sees that takes the keys and an IME's
// composition (R27); typing there opens #dataCellEditor in the cell.

function getDataCellElement(row, col) {
  return dom.dataTable.querySelector?.(`td[data-row="${row}"][data-col="${col}"]`) || null;
}

// The selection on the page drawn: the cell's outline, the input or the open editor in it. Off the
// page (or none), the two wait in their holder.
function paintDataCellSelection({ focus = false } = {}) {
  dom.dataTable.querySelectorAll?.("td.is-selected").forEach((cell) => cell.classList.remove("is-selected"));
  const at = state.dataCell;
  const cell = at ? getDataCellElement(at.row, at.col) : null;
  if (!cell) {
    dom.dataCellHolder.append?.(dom.dataCellInput, dom.dataCellEditor);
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
  dom.dataCellInput.setAttribute("aria-label", formatDataCellLabel(getSourceRowNumber(row), state.fields[at.col], displayValue(row[state.fields[at.col]])));
  if (focus) dom.dataCellInput.focus?.({ preventScroll: true });
}

// Selects a cell (clamped to the table), on its page, in view; focus: the input takes the focus.
function selectDataCell(row, col, { focus = true } = {}) {
  const rows = getDataAreaRows();
  if (!rows.length || !state.fields.length) return;
  const at = { row: Math.max(0, Math.min(rows.length - 1, row)), col: Math.max(0, Math.min(state.fields.length - 1, col)) };
  state.dataCell = at;
  if (openDataViewRow(at.row)) renderDataArea();
  paintDataCellSelection({ focus });
  const cell = getDataCellElement(at.row, at.col);
  if (!cell) return;
  // The head and the row column stay over the cells (sticky): the box's scroll padding keeps the cell
  // out from under them.
  const head = dom.dataTable.tHead;
  const line = cell.closest?.("tr")?.cells?.[0];
  if (dom.dataTableWrap.style) dom.dataTableWrap.style.scrollPadding = `${head ? head.offsetHeight : 0}px 0 0 ${line ? line.offsetWidth : 0}px`;
  cell.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "instant" });
}

// v4.2.0 ⑤ (spec 7.5): the cell Tab (1) or Shift+Tab (-1) goes to: the next one in the row, then in the next
// row; null past the table's last cell and before its first.
function nextDataCell(at, step) {
  const columns = state.fields.length;
  const col = at.col + step;
  if (col >= 0 && col < columns) return { row: at.row, col };
  const row = stepDataViewRow(at.row, step);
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
  paintDataCellSelection();
}

// Esc on the selected cell (spec 7.6): an open question or menu first, else the cell is left and the table's
// box takes the focus: the next Tab goes on after the table, Shift+Tab before it.
function leaveDataCell() {
  if (state.dataEditNotice && state.dataEditNotice.ask) {
    answerDataPaste(false);
  } else if (state.dataColumnMenu !== null) {
    closeDataColumnMenu({ focus: false });
  } else if (state.dataRowMenu !== null || state.dataRowPick) {
    closeDataRowMenu({ focus: false });
  } else {
    setDataEditMessage("");
    dropDataCell();
    dom.dataTableWrap.focus?.({ preventScroll: true });
  }
}

// Enter on the table's box: the cell selected before, else the first one of the page.
function handleDataTableWrapKeydown(event) {
  if (event.target !== dom.dataTableWrap || event.key !== "Enter" || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
  event.preventDefault();
  const at = state.dataCellLast || { row: firstDataViewRow(), col: 0 };
  selectDataCell(at.row, at.col);
  return true;
}

// ← from the first column (spec 7.6): the row's number, on its page and in view, has the focus; no cell is selected.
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
function startDataCellEdit(row, col, typed) {
  const field = state.fields[col];
  const rows = getDataAreaRows();
  if (!rows[row] || field === undefined) return false;
  const refusal = getDataCellRefusal(field);
  if (refusal) {
    setDataEditMessage(refusal, "warning");
    return false;
  }
  if (state.dataCellEdit) finishDataCellEdit();
  const value = rows[row][field];
  const start = value === null || value === undefined ? "" : String(value);
  state.dataCellEdit = { row, col, field, start };
  dom.dataCellEditor.value = typed === undefined ? start : typed;
  sizeDataCellEditor();
  dom.dataCellEditor.setAttribute("aria-label", formatDataCellLabel(getSourceRowNumber(rows[row]), field, null));
  setDataEditMessage(() => formatDataEditHint(Boolean(state.dataJump && !state.dataJump.columns), /[\r\n]/.test(dom.dataCellEditor.value)));
  selectDataCell(row, col, { focus: false });
  paintDataCellSelection({ focus: true });
  // The caret after the text, nothing selected: a key adds to the text, it never replaces it.
  const end = dom.dataCellEditor.value.length;
  dom.dataCellEditor.setSelectionRange?.(end, end);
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
  state.dataCellEdit = null;
  setDataEditMessage("");
  renderDataArea();
  selectDataCell(edit.row, edit.col);
}

// The editor's text as a change, then where the selection goes. how: "enter", "tab", "shifttab" or
// "blur" (another cell clicked, a page, a module or the language changed: the text is kept). Text equal
// to what the cell had is no step; ③b: a box of lines gives \r\n and \r as \n, so both are compared
// with \n (a change is written with \n, as the export writes every line break). Returns the step or null.
function commitDataCellEdit(how = "blur") {
  const edit = state.dataCellEdit;
  if (!edit) return null;
  state.dataCellEdit = null;
  setDataEditMessage("");
  const value = String(dom.dataCellEditor.value);
  const same = value.replace(/\r\n?/g, "\n") === edit.start.replace(/\r\n?/g, "\n");
  const step = same ? null : applyTableStep({ kind: "cells", cells: [{ index: edit.row, field: edit.field, value }] });
  renderDataArea();
  if (how === "blur") return step;
  if (how === "tab" || how === "shifttab") {
    const to = nextDataCell(edit, how === "tab" ? 1 : -1) || edit;
    selectDataCell(to.row, to.col);
    return step;
  }
  moveAfterDataCellEdit(edit.row, edit.col);
  return step;
}

// Enter (spec 5.1, R31): with a bar over places, to the first place after the cell (the cell's own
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
  selectDataCell(stepDataViewRow(row, 1) ?? row, col);
}

// Any way out of the editor that keeps its text (a page, a module, the language): one call each.
function finishDataCellEdit() {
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

// An IME is composing: Enter picks a word, Tab and Esc are its own (R23).
function isComposingKey(event) {
  return Boolean(event.isComposing) || event.keyCode === 229;
}

// Keys on the selected cell's input. Returns true when the key was taken.
function handleDataCellInputKeydown(event) {
  const at = state.dataCell;
  if (!at || state.dataCellEdit || isComposingKey(event) || event.ctrlKey || event.metaKey) return false;
  // v4.2.0 ⑤: Alt+↓ opens the column's menu, as Excel does; closed, the focus is back on the cell.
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
    selectDataCell(to.row, to.col);
    return true;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    leaveDataCell();
    return true;
  }
  if (event.key === "ArrowLeft" && at.col === 0) {
    event.preventDefault();
    focusDataLine(at.row);
    return true;
  }
  const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
  if (move) {
    event.preventDefault();
    selectDataCell(move[0] ? stepDataViewRow(at.row, move[0]) ?? at.row : at.row, at.col + move[1]);
    return true;
  }
  if (event.key === "Enter" || event.key === "F2") {
    event.preventDefault();
    startDataCellEdit(at.row, at.col);
    return true;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    clearDataCell(at.row, at.col);
    return true;
  }
  return false;
}

// What reached the input (typed, or what a composition ended with): the editor opens with it.
// v4.1.0 ⑦ (spec 4): Ctrl / ⌘+C on the selected cell copies its text (a formula error its error text), written
// by formatClipboardCell(). The text is kept: pasted back here it has its own line breaks, not the clipboard's.
function handleDataCellCopy(event) {
  const at = state.dataCell;
  const row = at ? getDataAreaRows()[at.row] : null;
  if (!row || state.dataCellEdit || state.dataCellComposing || !event.clipboardData) return false;
  const field = state.fields[at.col];
  const text = ruleFormulaErrorOf(row, field) || ruleCellText(row[field]);
  state.dataCellCopied = text;
  event.clipboardData.setData("text/plain", formatClipboardCell(text));
  event.preventDefault();
  return true;
}

// v4.1.0 ⑦ (spec 4): Ctrl / ⌘+V on the selected cell: the cells copied in Excel or WPS go right and down from
// it, one step (source paste, no rule). In the editor, and while an IME composes, the paste is the browser's.
// An empty clipboard (or one without text) does nothing.
function handleDataCellPaste(event) {
  const at = state.dataCell;
  if (!at || state.dataCellEdit || state.dataCellComposing || event.isComposing || !event.clipboardData) return false;
  event.preventDefault();
  const text = String(event.clipboardData.getData("text/plain") || "");
  const lines = (value) => value.replace(/\r\n?/g, "\n");
  const own = state.dataCellCopied;
  const grid = own && lines(formatClipboardCell(own)) === lines(text) ? [[own]] : parseClipboardGrid(text);
  if (grid.length) pasteDataCells(at.row, at.col, grid);
  return true;
}

// Fills the grid from a cell: says why not, asks over 200,000 cells, or makes the step.
function pasteDataCells(row, col, grid) {
  setDataEditMessage("");
  const { cells, ...said } = buildPasteCells(row, state.fields[col], grid);
  const paste = { ...said, count: cells.length, one: grid.length === 1 && grid[0].length === 1 };
  if (!cells.length) {
    const field = state.fields[col];
    setDataEditMessage(() => (paste.one ? formatDataCellDropped(field) : formatDataPasteSkipped(paste.skipped)), "warning");
    return null;
  }
  if (isDataPasteHidden(cells)) return null;
  const size = judgeStepSize(cells.length);
  if (size === "refuse") {
    setDataEditMessage(() => formatStepSizeRefused(cells.length), "warning");
    return null;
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

// v4.2.0 ⑥ (spec 8.6): the rows pasted into are counted by their places in the table; one that is not shown
// among them: nothing is pasted, and it says so.
function isDataPasteHidden(cells) {
  if (!state.dataView || cells.every((cell) => state.dataView.positions.has(cell.index))) return false;
  setDataEditMessage(() => Lpick(DATA_VIEW_PASTE_REFUSED), "warning");
  return true;
}

function applyDataPaste({ row, col, cells, paste }) {
  if (isDataPasteHidden(cells)) return null;
  const step = applyTableStep({ kind: "cells", source: "paste", cells });
  selectDataCell(row, col);
  if (!step) {
    setDataEditMessage(() => formatDataPasteSame(paste), "warning");
    return null;
  }
  state.dataEditNotice = { readings: [], ...(state.dataEditNotice || {}), done: { step: step.id, count: cells.length, paste } };
  renderDataEditNotice();
  return step;
}

// 确定 or 不粘贴了 (Esc) of the question. A table changed meanwhile has taken the question away.
function answerDataPaste(yes) {
  const ask = state.dataEditNotice && state.dataEditNotice.ask;
  if (!ask) return null;
  state.dataEditNotice = { ...state.dataEditNotice, ask: null };
  renderDataEditNotice();
  if (yes && ask.version === state.dataVersion) return applyDataPaste(ask);
  selectDataCell(ask.row, ask.col);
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
  if (event.key === "Enter" && event.altKey) {
    // R49: a line break in the cell (any box).
    event.preventDefault();
    const editor = dom.dataCellEditor;
    if (editor.setRangeText) editor.setRangeText("\n", editor.selectionStart, editor.selectionEnd, "end");
    else editor.value = `${editor.value}\n`;
    sizeDataCellEditor();
    return true;
  }
  if (event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    commitDataCellEdit("enter");
    return true;
  }
  if (event.key === "Tab") {
    // v4.2.0 ⑤: at the table's last (first) cell the change is done and the key is the browser's.
    const step = event.shiftKey ? -1 : 1;
    const inside = Boolean(nextDataCell(state.dataCellEdit, step));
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

// A press on a cell (pointerdown, before any blur): an open editor elsewhere is done, the cell selected.
function handleDataTablePointerDown(event) {
  if (event.target.closest?.("#dataCellEditor")) return;
  // ⑤: a press on a row cell while the editor is open: the row is taken now (the draw that ends the edit
  // takes the cell away before its click), the change is done, then the row's menu opens as always.
  state.dataRowMenuTaken = false;
  const line = event.target.closest?.("td.data-line");
  if (line && state.dataCellEdit) {
    const index = getDataLineRow(line);
    event.preventDefault();
    finishDataCellEdit();
    if (index !== null && pressDataRow(index, event)) state.dataRowMenuTaken = true;
    return;
  }
  // v4.1.0 ⑤: Shift or Ctrl on a row number chooses rows, it selects no text.
  if (line && (event.shiftKey || event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    return;
  }
  // ⑥: the same for a column name.
  state.dataColumnMenuTaken = false;
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  if (head && state.dataCellEdit) {
    const column = getDataHeadColumn(head);
    event.preventDefault();
    finishDataCellEdit();
    if (column !== null && openDataColumnMenu(column)) state.dataColumnMenuTaken = true;
    return;
  }
  const cell = event.target.closest?.("td[data-row]");
  if (!cell) return;
  event.preventDefault();
  finishDataCellEdit();
  selectDataCell(Number(cell.dataset.row), Number(cell.dataset.col));
}

function handleDataTableDoubleClick(event) {
  const cell = event.target.closest?.("td[data-row]");
  if (!cell || event.target.closest?.("#dataCellEditor")) return;
  startDataCellEdit(Number(cell.dataset.row), Number(cell.dataset.col));
}

// The editor lost the focus to anything else: its text is kept (a removal by a draw is not a blur).
function handleDataCellEditorBlur() {
  if (state.dataCellEdit && dom.dataCellEditor.isConnected !== false) commitDataCellEdit("blur");
}

// R31: 上一处 / 下一处 pressed while the editor is open: the change is done and the bar stays at the
// place it is at after it; the click that follows takes no further step (stepDataJump()).
function handleDataJumpStepPointerDown() {
  if (!state.dataCellEdit) return;
  commitDataCellEdit("blur");
  state.dataJumpStepTaken = true;
}

// v4.0.0 ③ (spec 5.3): the line over the table says what the last change did: a column read another
// way now; rows left out again (D2) with 仍要计入; after 仍要计入, the rows counted again.
function renderDataEditNotice() {
  const notice = state.dataEditNotice;
  // v4.2.0 ②: a type changed from this table.
  const parts = [buildFieldTypeNoticeHtml("data")].filter(Boolean);
  // v4.1.0 ⑦: a paste over 200,000 cells asks here first.
  if (notice && notice.ask) {
    const [yes, no] = Lpick(DATA_PASTE_ASK_BUTTONS);
    parts.push(`<span>${escapeHtml(formatDataPasteAsk(notice.ask.cells.length))}</span> <button type="button" class="secondary-button" data-paste-ask="yes">${escapeHtml(yes)}</button> <button type="button" class="secondary-button" data-paste-ask="no">${escapeHtml(no)}</button>`);
  }
  // v4.1.0 ②a (spec 6.6): after deleting or restoring rows the sentence says so first (the stand-ins keep the file rows).
  const cause = notice && notice.cause ? { ...notice.cause, lines: notice.cause.rows.map((index) => getSourceRowNumber(state.rows[index])) } : null;
  // v4.1.0 ③ (R17): after the 一起改 panel's step, what it did, with 撤销 while it is the last step.
  if (notice && notice.done) {
    const last = state.editSteps[state.editPosition - 1];
    const undo = last && last.id === notice.done.step ? `<span class="screen-only"> · <button type="button" class="text-button" data-edit-undo="true">${escapeHtml(L("撤销", "Undo"))}</button></span>` : "";
    const left = notice.done.timeLeft ? ` · ${formatDataBatchTimeLeft(notice.done.timeLeft)}` : "";
    const words = notice.done.paste ? formatDataPasted(notice.done.paste) : notice.done.tool ? formatDataToolDone(notice.done.tool, notice.done.count) : notice.done.rows ? formatDataBatchRowsDeleted(notice.done.count) : formatDataBatchDone(notice.done.count, notice.done.to);
    parts.push(`<span>${escapeHtml(words + left)}</span>${undo}`);
  }
  if (notice) notice.readings.forEach((reading) => parts.push(`<span>${escapeHtml(formatDataReadingChanged(reading, cause))}</span>`));
  if (notice && notice.countedTotals?.length) parts.push(`<span>${escapeHtml(formatTotalsCountedAgain(notice.countedTotals.map((index) => getSourceRowNumber(state.rows[index]))))}</span>`);
  if (notice && notice.again) {
    ["suspectedTotal", "duplicateRows"].forEach((kind) => {
      const rows = state.excludedAgain && state.excludedAgain[kind];
      if (!rows || !rows.length) return;
      const lines = rows.map((index) => getSourceRowNumber(state.rows[index]));
      parts.push(`<span>${escapeHtml(formatExcludedAgain(kind, lines))}</span> <button type="button" class="secondary-button row-exclusion-button" data-exclusion-kind="${kind}" data-exclusion-again="true">${escapeHtml(L("仍要计入", "Count them anyway"))}</button>`);
    });
  }
  if (notice && notice.counted) parts.push(`<span>${escapeHtml(formatCountedAgain(notice.counted))}</span>`);
  dom.dataEditNotice.innerHTML = parts.join(" ");
  dom.dataEditNotice.classList.toggle("hidden", !parts.length);
}

// 仍要计入 on the line over the table: the rows of the kind counted again, said on the same line.
function handleDataEditNoticeClick(event) {
  // v4.1.0 ③: 撤销 after the 一起改 panel's step.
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
  const button = event.target.closest?.("button[data-exclusion-again]");
  if (!button) return;
  const kind = button.dataset.exclusionKind;
  const done = countExcludedAgainAnyway(kind, (message, tone) => {
    if (tone === "warning") setDataEditMessage(message, tone);
  });
  if (!done) return;
  // countExcludedAgainAnyway() wrote the rows counted again into state.dataEditNotice.
  renderDataEditNotice();
  dom.dataTableWrap.focus?.();
}

