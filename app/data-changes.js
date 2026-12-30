// 数据表（三）：撤销和重做、改动列表、行菜单、列菜单。

// ---- Undo, redo and the list of the changes ----
// How many changes the table has now, the N of “改动 N 处”: the cells changed, the rows added and deleted,
// the columns removed, as the change list will list them. An added row is one, whatever its cells; deleted again, none.
function countTableChanges() {
  return describeTableChanges().count;
}

// The changes by kind: { count, cells, rows, columns }, with rows added also added, with columns renamed also names. Steps too, how many are in effect, only
// when one of them changed several places (the cells are counted, never listed one by one).
function describeTableChanges() {
  let cells = 0;
  state.cellEdits.forEach((edits, index) => {
    if (!isAddedRow(index)) cells += Object.keys(edits).length;
  });
  let rows = 0;
  state.deletedRows.forEach((index) => { if (!isAddedRow(index)) rows += 1; });
  const added = state.addedRows.length - (state.deletedRows.size - rows);
  const columns = state.droppedFields.size;
  const names = state.fieldNames.size;
  const many = state.editSteps.slice(0, state.editPosition).some((step) => (
    step.kind === "addRows" ? step.rows.length > 1 || step.cells.some((cell) => cell.index < step.rows[0]) : (step.cells || step.rows || []).length > 1
  ));
  return { count: cells + added + rows + columns + names, cells, rows, columns, ...(added ? { added } : {}), ...(names ? { names } : {}), ...(many ? { steps: state.editPosition } : {}) };
}

// The changes of the table the checks read: while changes wait, those of the last check (the
// checkup's 已处理 and the report are of that table); the 数据 module's bar and the sidebar say the live ones. A name
// waits for no check: the names are those of now.
function describeCheckedTableChanges() {
  if (!state.recheckPending) return describeTableChanges();
  const { names: before = 0, ...then } = state.recheckPending.changes;
  const names = state.fieldNames.size;
  if (names === before) return state.recheckPending.changes;
  const checked = new Set(state.checkedSteps.split(",").filter(Boolean).map(Number));
  const renames = (steps) => steps.filter((step) => step.kind === "renameField").length;
  const steps = then.steps ? { steps: then.steps + renames(state.editSteps.slice(0, state.editPosition)) - renames(state.editSteps.filter((step) => checked.has(step.id))) } : {};
  return { ...then, ...steps, count: then.count - before + names, ...(names ? { names } : {}) };
}

// The bar on the 数据 module's first line, drawn with the table: undo and redo gray when there is
// nothing to undo or redo; “改动 N 处 ›” only with a change. An open list is drawn again; with no
// change it closes.
function renderDataEditBar() {
  dom.dataUndo.disabled = !state.editPosition;
  dom.dataRedo.disabled = state.editPosition >= state.editSteps.length;
  const count = countTableChanges();
  dom.dataChanges.textContent = count ? formatDataChangeCount(count) : "";
  dom.dataChanges.classList.toggle("hidden", !count);
  renderSidebarTableChanges();
  if (!count) toggleDataChangeList(false);
  else if (!dom.dataChangeList.classList.contains("hidden")) renderDataChangeList();
}

// A step as the list says it: one cell with what it showed before and after (the imported text when
// the step has none), several cells by their number, rows by their row numbers, a column. Rows added, undone, are not
// there any more: only what the step itself has is read.
// By the step's source. A paste: the rows it filled, one cell as above; a step with a rule
// (一起改, the tools): its source, the kind of its card, the columns it changed (one: its name), what became
// what when the rule is one writing, the cells; a card's rows deleted: which card's.
function describeTableStep(step) {
  const lineOf = getTableLine;
  if (step.kind === "addRows") return { kind: step.kind, lines: step.rows.map(lineOf), count: step.cells.filter((cell) => cell.index < step.rows[0]).length };
  if (step.kind === "cells" && step.rule) {
    const fields = new Set(step.cells.map((cell) => cell.field));
    return { kind: "rule", source: step.source, card: describeRuleCard(step.rule), field: fields.size === 1 ? step.cells[0].field : null, columns: fields.size, change: describeRuleChange(step, fields.size), count: step.cells.length };
  }
  if (step.kind === "cells") {
    if (step.cells.length > 1) {
      if (step.source === "paste") return { kind: "paste", lines: [...new Set(step.cells.map((cell) => cell.index))].sort((a, b) => a - b).map(lineOf), count: step.cells.length };
      return { kind: "cells", ...describeStepFill(step), count: step.cells.length };
    }
    const { index, field, before, after } = step.cells[0];
    const original = describeDataCellOriginal(index, field).text;
    return { kind: "cell", source: step.source, line: lineOf(index), field, before: before === undefined ? original : before, after: after === undefined ? original : after };
  }
  if (step.kind === "deleteRows" || step.kind === "restoreRows") return { kind: step.kind, card: step.rule ? describeRuleCard(step.rule) : null, lines: step.rows.map(lineOf) };
  if (step.kind === "renameField") return { kind: step.kind, before: step.before ?? step.field, after: step.after ?? step.field };
  return { kind: step.kind, field: step.field };
}

// A step that gave several cells one text (填同一个值…, 清空): { value, field (null: several), columns }, else {}.
function describeStepFill(step) {
  const textOf = ({ index, field, after }) => (after === undefined ? describeDataCellOriginal(index, field).text : after);
  const value = textOf(step.cells[0]);
  if (!step.cells.every((cell) => textOf(cell) === value)) return {};
  const fields = new Set(step.cells.map((cell) => cell.field));
  return { value, field: fields.size === 1 ? step.cells[0].field : null, columns: fields.size };
}

// The kind of the card a rule of 一起改 comes from (its rules are all of one card), or null (a tool's). A rule that
// changes texts one by one is 还原's when every text is garbled.
const RULE_CARD_KINDS = Object.freeze({ placeholder: "placeholder", formulaError: "formulaError", mapValues: "conversion", writings: "lookAlike", dates: "dateStyle", deleteRepeated: "duplicateRows", deleteTotals: "suspectedTotal" });
function describeRuleCard(rule) {
  const rules = rule.kind === "list" ? rule.rules : [rule];
  if (rules.every((item) => item.kind === "mapValues" && item.pairs.every(([text]) => readGarbled(text) !== null))) return "garbled";
  return RULE_CARD_KINDS[rules[0].kind] || null;
}

// What became what, when the rule says it once: 查找替换's two texts, or one writing of one column in 一起改
// (a writing read as blank as its first cell has it). { before, after, part (the text only a part of the cell) } or null.
function describeRuleChange(step, columns) {
  const rule = step.rule.kind === "list" && step.rule.rules.length === 1 ? step.rule.rules[0] : step.rule;
  if (rule.kind === "replace") return { before: rule.find, after: rule.with, part: !rule.whole };
  if (columns !== 1) return null;
  if (rule.kind === "placeholder" && rule.keys.length === 1) {
    const { index, field, before } = step.cells[0];
    return { before: before === undefined ? describeDataCellOriginal(index, field).text : before, after: rule.keys[0].to, part: false };
  }
  if (rule.kind === "formulaError" && rule.errors.length === 1) return { before: rule.errors[0].error, after: rule.errors[0].to, part: false };
  if (rule.kind === "mapValues" && rule.pairs.length === 1) return { before: rule.pairs[0][0], after: rule.pairs[0][1], part: false };
  if (rule.kind === "writings" && rule.pairs.length === 1 && !rule.trim && !rule.invisible) return { before: rule.pairs[0][0], after: rule.pairs[0][1], part: false };
  return null;
}

// The list, newest first; an undone step gray with （已撤销）. Each line is a button that shows its
// cell, row or column; data-step is the step's place in state.editSteps. A line cut at 60 characters
// has its whole text as its title and aria-label.
function renderDataChangeList() {
  const items = [];
  for (let position = state.editSteps.length - 1; position >= 0; position -= 1) {
    const undone = position >= state.editPosition;
    const change = describeTableStep(state.editSteps[position]);
    const text = formatDataChange(change, undone);
    const whole = formatDataChange(change, undone, true);
    const named = whole === text ? "" : ` title="${escapeHtml(whole)}" aria-label="${escapeHtml(whole)}"`;
    items.push(`<li${undone ? ' class="is-undone"' : ""}><button type="button" class="data-change-item" data-step="${position}"${named}>${escapeHtml(text)}</button></li>`);
  }
  dom.dataChangeItems.innerHTML = items.join("");
}

// Opens (open: true) or closes the list; with no argument, the other way.
function toggleDataChangeList(open = dom.dataChangeList.classList.contains("hidden")) {
  if (open) renderDataChangeList();
  else dom.dataChangeItems.innerHTML = "";
  dom.dataChangeList.classList.toggle("hidden", !open);
  dom.dataChanges.setAttribute("aria-expanded", String(open));
}

// The cell a step is about, selected and in view: its (first) cell; a row's cell in the selected column;
// a column's cell in the selected row (or the page's first). Only a jump: nothing is undone. Of an added row that is
// gone, the last row shown.
function showTableStep(step, { focus = true } = {}) {
  const at = state.dataCell;
  let row;
  let col;
  if (step.kind === "cells" || (step.kind === "addRows" && step.cells.length)) {
    row = step.cells[0].index;
    col = state.fields.indexOf(step.cells[0].field);
  } else if (step.rows) {
    row = step.rows[0];
    col = at ? at.col : 0;
  } else {
    row = at ? at.row : firstDataViewRow();
    col = state.fields.indexOf(step.field);
  }
  if (row >= countTableRows()) row = listDataViewRows()?.at(-1) ?? countTableRows() - 1;
  selectDataCell(row, Math.max(0, col), { focus });
}

// Undo (direction -1) or redo (1), from the bar (button: the one pressed) or a key. An open editor is
// done first. Then the cell of the step is selected and in view; from the bar the focus stays on
// the button, unless it turned gray: then it goes to the cell.
function moveDataStep(direction, button = null) {
  finishDataCellEdit();
  const step = direction < 0 ? state.editSteps[state.editPosition - 1] : state.editSteps[state.editPosition];
  if (!step) return false;
  if (!(direction < 0 ? undoTableStep() : redoTableStep())) return false;
  setDataEditMessage("");
  showTableStep(step, { focus: !button || button.disabled });
  // The step's cell is shown, so 只看有问题的行 is still on; its other rows may not be listed.
  const rows = new Set([...(step.cells || []).map((cell) => cell.index), ...(step.rows || [])]);
  const unseen = state.dataView ? [...rows].filter((index) => index < countTableRows() && !state.dataView.positions.has(index)).length : 0;
  if (unseen) setDataViewMessage(() => formatDataViewUnseen(unseen));
  return true;
}

// Ctrl+Z / ⌘Z undo, Ctrl+Y / ⌘⇧Z (and Ctrl+Shift+Z) redo, anywhere in the 数据 module but in a box one
// types in (the selected cell's input is not one: it is the table's).
function handleDataSectionKeydown(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || isComposingKey(event)) return false;
  const key = String(event.key).toLowerCase();
  const direction = key === "z" ? (event.shiftKey ? 1 : -1) : key === "y" && !event.shiftKey ? 1 : 0;
  if (!direction) return false;
  const target = event.target;
  if (target !== dom.dataCellInput && target.closest?.("input, textarea, select, [contenteditable]")) return false;
  event.preventDefault();
  moveDataStep(direction);
  return true;
}

// A line of the list: the list closes, the step's cell is shown.
function handleDataChangeListClick(event) {
  const button = event.target.closest?.("button[data-step]");
  if (!button) return;
  const step = state.editSteps[Number(button.dataset.step)];
  toggleDataChangeList(false);
  if (step) showTableStep(step);
}

// Esc in the list closes it, the focus back on its button.
function handleDataChangeListKeydown(event) {
  if (event.key !== "Escape") return;
  event.preventDefault();
  toggleDataChangeList(false);
  dom.dataChanges.focus?.();
}

// A press anywhere but the list and its button closes the list.
function handleDataChangeListOutside(event) {
  if (dom.dataChangeList.classList.contains("hidden")) return;
  if (event.target.closest?.("#dataChangeList, #dataChanges")) return;
  toggleDataChangeList(false);
}

// ---- Deleting and restoring a row ----
// A row cell opens the row's menu (#dataRowMenu): 删除这一行 with its note, or 恢复这一行 on a deleted
// row. The row stays in its place, gray and struck through, with 已删除 by its number.

// The row (index into state.rows) of a row cell: that of the cells beside it, or null.
function getDataLineRow(cell) {
  const next = cell && cell.parentElement && cell.parentElement.querySelector ? cell.parentElement.querySelector("td[data-row]") : null;
  return next ? Number(next.dataset.row) : null;
}

// The row cell of a row on the page drawn, or null.
function getDataLineCell(index) {
  const cell = getDataCellElement(index, 0);
  const row = cell && cell.closest ? cell.closest("tr") : null;
  return row && row.cells ? row.cells[0] : null;
}

// The rows chosen by their numbers, in table order. A change of the table drops them.
function listPickedDataRows() {
  return state.dataRowPick ? [...state.dataRowPick.rows].sort((a, b) => a - b) : [];
}

// Whether the menu is of the rows chosen and not of its own row: several, or the one left after another was
// taken off (the menu is on the one pressed).
function isDataRowMenuOfPicked(picked, index) {
  return picked.length > 1 || (picked.length === 1 && picked[0] !== index);
}

// A press on a row number: alone, that row; with Shift, the rows from the last one pressed without Shift to
// it; with Ctrl or ⌘, one more, or one less. The menu opens on it for all the rows chosen; focus: the focus
// goes to its item. Returns whether the menu is open.
function pressDataRow(index, { shiftKey = false, ctrlKey = false, metaKey = false } = {}, { focus = true } = {}) {
  const before = state.dataRowPick;
  if (shiftKey && before) {
    const from = Math.min(before.anchor, index);
    const to = Math.max(before.anchor, index);
    state.dataRowPick = { rows: new Set(Array.from({ length: to - from + 1 }, (_, offset) => from + offset).filter((row) => dataViewPageOf(row) !== null)), anchor: before.anchor };
  } else if ((ctrlKey || metaKey) && before) {
    const rows = new Set(before.rows);
    if (!rows.delete(index)) rows.add(index);
    state.dataRowPick = rows.size ? { rows, anchor: index } : null;
  } else {
    state.dataRowPick = { rows: new Set([index]), anchor: index };
  }
  if (!state.dataRowPick) {
    closeDataRowMenu();
    getDataLineCell(index)?.focus?.({ preventScroll: true });
    return false;
  }
  return openDataRowMenu(index, { focus, picked: true });
}

// The row cells take the focus and say they open a menu (set on the cells drawn: the table's HTML stays
// as it was). By ← from a cell, not by Tab: the whole table is one tab stop.
function markDataLineCells() {
  const picked = listPickedDataRows();
  dom.dataTable.querySelectorAll?.("tbody td.data-line").forEach((cell) => {
    cell.tabIndex = -1;
    cell.setAttribute("aria-haspopup", "menu");
    cell.setAttribute("aria-expanded", String(state.dataRowMenu !== null && getDataLineRow(cell) === state.dataRowMenu));
    // The rows chosen, unless it is the menu's own row alone.
    const several = isDataRowMenuOfPicked(picked, state.dataRowMenu);
    cell.parentElement?.classList?.toggle("is-picked", several && state.dataRowPick.rows.has(getDataLineRow(cell)));
  });
}

// The menu's words for its row: 恢复这一行 on a deleted row, else 删除这一行 and its note.
// for several rows 删除这 3 行（第 7–9 行） names those not deleted, 恢复这 2 行 the deleted ones.
function renderDataRowMenu() {
  const index = state.dataRowMenu;
  if (index === null) return;
  const picked = listPickedDataRows();
  const table = getCurrentTable();
  if (isDataRowMenuOfPicked(picked, index)) {
    const rows = getDataAreaRows();
    const live = picked.filter((row) => !table.isDeleted(row));
    const gone = picked.length - live.length;
    dom.dataRowMenuAction.classList.toggle("hidden", !live.length);
    dom.dataRowMenuAction.textContent = live.length ? formatDataRowsDelete(live.map((row) => getSourceRowNumber(rows[row]))) : "";
    dom.dataRowMenuNote.textContent = live.length ? Lpick(DATA_ROW_DELETE_NOTE) : "";
    dom.dataRowMenuNote.classList.toggle("hidden", !live.length);
    dom.dataRowMenuRestore.classList.toggle("hidden", !gone);
    dom.dataRowMenuRestore.textContent = gone ? formatDataRowsRestore(gone) : "";
    dom.dataRowMenu.setAttribute("aria-label", formatDataRowsMenuLabel(picked.length));
    return;
  }
  dom.dataRowMenuAction.classList.remove("hidden");
  dom.dataRowMenuRestore.classList.add("hidden");
  dom.dataRowMenuRestore.textContent = "";
  const deleted = table.isDeleted(index);
  dom.dataRowMenuAction.textContent = Lpick(deleted ? DATA_ROW_RESTORE : DATA_ROW_DELETE);
  dom.dataRowMenuNote.textContent = deleted ? "" : Lpick(DATA_ROW_DELETE_NOTE);
  dom.dataRowMenuNote.classList.toggle("hidden", deleted);
  dom.dataRowMenu.setAttribute("aria-label", formatDataRowMenuLabel(getSourceRowNumber(getDataAreaRows()[index]) ?? null));
}

// To the right of the row cell, the top at the cell's, so the menu covers no row number (Shift or
// Ctrl / ⌘ presses on them choose more rows while it is open). The row column is as wide in every row, so the
// menu never moves left: without the room for its widest (DATA_ROW_MENU_WIDTH) it gets narrower.
const DATA_ROW_MENU_GAP = 6;
const DATA_ROW_MENU_WIDTH = 360;
function placeDataRowMenu() {
  const cell = getDataLineCell(state.dataRowMenu);
  const menu = dom.dataRowMenu;
  const parent = menu.offsetParent;
  if (!cell || !parent || !cell.getBoundingClientRect || !menu.style) return;
  const at = cell.getBoundingClientRect();
  const box = parent.getBoundingClientRect();
  const left = at.right - box.left + DATA_ROW_MENU_GAP;
  const room = box.width - left;
  menu.style.left = `${left}px`;
  menu.style.top = `${at.top - box.top}px`;
  menu.style.maxWidth = room < DATA_ROW_MENU_WIDTH ? `${room}px` : "";
}

// Opens the menu of a row on the page drawn; the focus goes to its item. picked: for the rows chosen
// (pressDataRow()), else for that row alone.
function openDataRowMenu(index, { focus = true, picked = false } = {}) {
  if (!getDataAreaRows()[index] || !getDataLineCell(index)) return false;
  if (!picked) state.dataRowPick = { rows: new Set([index]), anchor: index };
  // One menu at a time.
  if (state.dataColumnMenu !== null) closeDataColumnMenu({ focus: false });
  state.dataRowMenu = index;
  renderDataRowMenu();
  dom.dataRowMenu.classList.remove("hidden");
  placeDataRowMenu();
  markDataLineCells();
  if (focus) (dom.dataRowMenuAction.classList.contains("hidden") ? dom.dataRowMenuRestore : dom.dataRowMenuAction).focus?.({ preventScroll: true });
  return true;
}

// Closes the menu; focus: the focus goes back to its row cell. keep: the rows chosen stay (another page).
function closeDataRowMenu({ focus = true, keep = false } = {}) {
  const index = state.dataRowMenu;
  if (!keep) state.dataRowPick = null;
  state.dataRowMenu = null;
  dom.dataRowMenu.classList.add("hidden");
  dom.dataRowMenuAction.textContent = "";
  dom.dataRowMenuNote.textContent = "";
  dom.dataRowMenuRestore.textContent = "";
  markDataLineCells();
  if (focus && index !== null) focusDataRowOpener(index);
}

// Back to what the row menu was opened from: the rows chosen, whose cell takes the keys, or the row cell.
function focusDataRowOpener(index) {
  if (state.dataWhole) focusDataRange();
  else getDataLineCell(index)?.focus?.({ preventScroll: true });
}

// The menu's item: the row deleted, or restored, one step (undo takes it back). The focus goes back to
// the row cell. Refused while column drafts wait, with the words of the refusal. Of several rows
// the item deletes those not deleted, the other (restore) brings the deleted ones back.
function applyDataRowMenu({ restore = false } = {}) {
  const index = state.dataRowMenu;
  if (index === null) return null;
  const table = getCurrentTable();
  const picked = listPickedDataRows();
  const several = isDataRowMenuOfPicked(picked, index);
  const deleting = several ? !restore : !table.isDeleted(index);
  const rows = several ? picked.filter((row) => table.isDeleted(row) !== deleting) : [index];
  closeDataRowMenu({ focus: false });
  setDataEditMessage("");
  const step = applyTableStep({ kind: deleting ? "deleteRows" : "restoreRows", rows });
  renderDataArea();
  focusDataRowOpener(index);
  return step;
}

// A click on a row cell (with a mouse on its ⋯, or with Ctrl; elsewhere its press chose the row, pressDataHead()): its menu
// opens, or closes when it is open (with Shift, Ctrl or ⌘ the rows
// chosen change, see pressDataRow()). A click whose press already opened
// the menu (the editor was open, handleDataTablePointerDown()) does nothing more.
function handleDataLineClick(event) {
  const cell = event.target.closest?.("td.data-line");
  if (!cell) return false;
  if (state.dataRowMenuTaken) {
    state.dataRowMenuTaken = false;
    return false;
  }
  const index = getDataLineRow(cell);
  if (index === null) return false;
  const zone = getDataHeadZone(event);
  if (zone !== null && !(event.ctrlKey || event.metaKey) && (zone !== "menu" || event.shiftKey || dataHeadPressTaken)) return false;
  const more = Boolean(event.shiftKey || event.ctrlKey || event.metaKey);
  if (!more && isInDataWholeRows(index)) {
    if (state.dataRowMenu === index) closeDataRowMenu();
    else openDataWholeRowsMenu(index);
    return true;
  }
  if (!more && state.dataRowMenu === index && listPickedDataRows().length < 2) closeDataRowMenu();
  else pressDataRow(index, event);
  return true;
}

// Enter or Space on a row cell opens its menu. With Shift, the rows from the last one chosen to
// this one; with Ctrl or ⌘, one more or one less: the focus stays on the row cell, to go on choosing with
// ↑ ↓; Enter or Space on one of the rows chosen goes into the menu; Esc drops them.
function handleDataLineKeydown(event) {
  const cell = event.target.closest?.("td.data-line");
  if (!cell || isComposingKey(event) || event.altKey) return false;
  if (event.key === "Escape") {
    if (handleDataRowMenuKeydown(event)) return true;
    event.preventDefault();
    dom.dataTableWrap.focus?.({ preventScroll: true });
    return true;
  }
  const index = getDataLineRow(cell);
  if (index === null) return false;
  // ↑ ↓ the row numbers, → back to the row's cells.
  const to = { ArrowUp: -1, ArrowDown: 1, ArrowRight: 0 }[event.key];
  if (to !== undefined && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    if (to) focusDataLine(stepDataViewRow(index, to) ?? index);
    else selectDataCell(index, 0);
    return true;
  }
  if (event.key !== "Enter" && event.key !== " ") return false;
  event.preventDefault();
  if (event.shiftKey || event.ctrlKey || event.metaKey) {
    pressDataRow(index, event, { focus: false });
    return true;
  }
  const picked = listPickedDataRows();
  return openDataRowMenu(index, { picked: picked.includes(index) });
}

// Esc in the menu: it closes, the focus back on the row cell.
function handleDataRowMenuKeydown(event) {
  if (event.key !== "Escape" || (state.dataRowMenu === null && !state.dataRowPick)) return false;
  event.preventDefault();
  closeDataRowMenu();
  return true;
}

// The table scrolled in its box: an open menu stays beside its row cell.
function handleDataTableScroll() {
  if (state.dataRowMenu !== null) placeDataRowMenu();
  // And an open column menu under its column name.
  if (state.dataColumnMenu !== null) placeDataColumnMenu();
}

// A press anywhere but the menu and the row cells closes it (a row cell's click opens or closes it).
function handleDataRowMenuOutside(event) {
  // (A pointerdown comes before the table's mousedown: the press that opens a menu finds it closed.)
  if (state.dataRowMenu === null && !state.dataRowPick) return;
  if (event.target.closest?.("#dataRowMenu, #dataTable td.data-line")) return;
  // The pager and the table's scroll bar keep the rows chosen: a range may go over a page.
  closeDataRowMenu({ focus: false, keep: event.target === dom.dataTableWrap || Boolean(event.target.closest?.("#dataSection .row-pager")) });
}

// ---- Removing and restoring a column ----
// A column name opens the column's menu (#dataColumnMenu): 去掉这一列 with its note, or 恢复这一列 on a
// removed column. The column stays in its place, striped, its name struck through; its cells cannot be
// changed. The bar of 整列为空 / 整列只有一个值 has 去掉这一列 too.
const DATA_HEAD_SELECTOR = "thead th:not(.data-line-head)";

// The column (position in state.fields) of a column name, or null.
function getDataHeadColumn(head) {
  const column = head ? head.cellIndex - 1 : NaN;
  return Number.isInteger(column) && column >= 0 && column < state.fields.length ? column : null;
}

// The name cell of a column in the table drawn, or null.
function getDataHeadCell(column) {
  const cells = dom.dataTable.tHead && dom.dataTable.tHead.rows && dom.dataTable.tHead.rows[0] ? dom.dataTable.tHead.rows[0].cells : null;
  return cells ? cells[column + 1] || null : null;
}

// The column names take the focus and say they open a menu (set on the cells drawn; no tab stop,
// Alt+↓ on a cell opens its column's menu).
function markDataHeadCells() {
  dom.dataTable.querySelectorAll?.(DATA_HEAD_SELECTOR).forEach((head) => {
    head.tabIndex = -1;
    head.setAttribute("aria-haspopup", "menu");
    head.setAttribute("aria-expanded", String(state.dataColumnMenu !== null && getDataHeadColumn(head) === state.dataColumnMenu));
  });
}

// The menu's items in order: 改列名…, 按什么读, 查找替换…, 统一写法… (gray with nothing to change), 空格用上面一格
// 填上…, 去掉这一列; a removed column has 恢复这一列 alone.
function listDataColumnMenuItems() {
  return [dom.dataColumnMenuRename, dom.dataColumnMenuType, dom.dataColumnMenuReplace, dom.dataColumnMenuStandardize, dom.dataColumnMenuFill, dom.dataColumnMenuAction].filter((item) => !item.disabled && !item.classList.contains("hidden"));
}

// The menu's words for its column: 恢复这一列 on a removed column, else the tools, 去掉这一列 and its note.
function renderDataColumnMenu() {
  const field = state.fields[state.dataColumnMenu];
  if (field === undefined) return;
  const dropped = getCurrentTable().isDropped(field);
  // How many cells 统一写法 would change here; not said while changes wait (the panel checks them first).
  const count = dropped || state.recheckPending ? null : buildStandardizeCheck([field])[0].cells.length;
  const [reads, name] = formatDataColumnType(getFieldProfile(field).typeKey);
  dom.dataColumnMenuRename.textContent = dropped ? "" : Lpick(DATA_COLUMN_RENAME);
  dom.dataColumnMenuType.innerHTML = dropped ? "" : `<span>${escapeHtml(reads)}<b>${escapeHtml(name)}</b></span><span aria-hidden="true">›</span>`;
  dom.dataColumnMenuReplace.textContent = dropped ? "" : Lpick(DATA_COLUMN_REPLACE);
  dom.dataColumnMenuStandardize.textContent = dropped ? "" : formatDataColumnStandardize(count);
  dom.dataColumnMenuStandardize.disabled = count === 0;
  dom.dataColumnMenuFill.textContent = dropped ? "" : Lpick(DATA_COLUMN_FILL);
  [dom.dataColumnMenuRename, dom.dataColumnMenuType, dom.dataColumnMenuTypeLine, dom.dataColumnMenuReplace, dom.dataColumnMenuStandardize, dom.dataColumnMenuFill, dom.dataColumnMenuLine].forEach((item) => item.classList.toggle("hidden", dropped));
  dom.dataColumnMenuAction.textContent = Lpick(dropped ? DATA_COLUMN_RESTORE : DATA_COLUMN_DROP);
  dom.dataColumnMenuNote.textContent = dropped ? "" : Lpick(DATA_COLUMN_DROP_NOTE);
  dom.dataColumnMenuNote.classList.toggle("hidden", dropped);
  dom.dataColumnMenu.setAttribute("aria-label", formatDataColumnMenuLabel(field));
}

// Under the column name, inside the module's width.
function placeDataColumnMenu() {
  placeUnderDataHead(dom.dataColumnMenu, state.dataColumnMenu);
  // The menu of the types stays beside it.
  placeFieldTypeMenu();
}

function placeUnderDataHead(menu, column) {
  const head = getDataHeadCell(column);
  const parent = menu.offsetParent;
  if (!head || !parent || !head.getBoundingClientRect || !menu.style) return;
  const at = head.getBoundingClientRect();
  const box = parent.getBoundingClientRect();
  const left = Math.max(0, Math.min(at.left - box.left, box.width - menu.offsetWidth));
  menu.style.left = `${left}px`;
  menu.style.top = `${at.bottom - box.top + 2}px`;
}

// Opens the menu of a column in the table drawn (the row menu closes); the focus goes to its item. cell: the
// cell it was opened from by Alt+↓, where the focus goes back.
function openDataColumnMenu(column, { focus = true, cell = null } = {}) {
  if (state.fields[column] === undefined || !getDataHeadCell(column)) return false;
  if (state.dataRowMenu !== null) closeDataRowMenu({ focus: false });
  state.dataColumnMenu = column;
  state.dataColumnMenuCell = cell;
  renderDataColumnMenu();
  dom.dataColumnMenu.classList.remove("hidden");
  placeDataColumnMenu();
  markDataHeadCells();
  if (focus) listDataColumnMenuItems()[0].focus?.({ preventScroll: true });
  return true;
}

// Back to what the column menu was opened from: the cell, or the column name.
function focusDataColumnOpener(column) {
  const cell = state.dataColumnMenuCell;
  if (cell && cell.col === column) selectDataCell(cell.row, cell.col, { keepRange: true });
  // Whole columns chosen: their cell takes the keys.
  else if (state.dataWhole) focusDataRange();
  else getDataHeadCell(column)?.focus?.({ preventScroll: true });
}

// Closes the menu; focus: the focus goes back to its column name.
function closeDataColumnMenu({ focus = true } = {}) {
  // The menu of the types opened from it goes too.
  if (state.fieldTypeMenu && state.fieldTypeMenu.place === "data") closeFieldTypeMenu({ focus: false });
  const column = state.dataColumnMenu;
  state.dataColumnMenu = null;
  dom.dataColumnMenu.classList.add("hidden");
  dom.dataColumnMenuType.innerHTML = "";
  [dom.dataColumnMenuRename, dom.dataColumnMenuReplace, dom.dataColumnMenuStandardize, dom.dataColumnMenuFill, dom.dataColumnMenuAction].forEach((item) => { item.textContent = ""; });
  dom.dataColumnMenuNote.textContent = "";
  markDataHeadCells();
  if (focus && column !== null) focusDataColumnOpener(column);
}

// One step: the column removed, or restored. say: the line it clears (the 数据 module's, or the bar's).
// Returns the step, or null. A column whose name another has now does not come back: say which to rename first.
function toggleDataColumn(field, say = setDataEditMessage) {
  const removing = !getCurrentTable().isDropped(field);
  say("");
  const name = fieldName(field);
  if (!removing && findFieldNamed(name, field) !== undefined) {
    say(() => formatDataColumnTaken(name), "warning");
    return null;
  }
  return applyTableStep({ kind: removing ? "dropField" : "restoreField", field });
}

// The menu's item: one step; the focus goes back to the column name.
function applyDataColumnMenu() {
  const column = state.dataColumnMenu;
  if (column === null) return null;
  closeDataColumnMenu({ focus: false });
  const step = toggleDataColumn(state.fields[column]);
  renderDataArea();
  focusDataColumnOpener(column);
  return step;
}

// ---- Renaming a column ----
// 改列名… or a double-click on a name: #dataNameEditor in the name's cell, with the name now, all selected. Enter or
// the focus gone elsewhere takes the name, Esc does not. state.dataNameEdit: { field, shown, problem } or null; problem: why
// the name typed cannot be used, under the cell until it is changed (after Enter; left with one, the name stays as it was).
function startDataNameEdit(column) {
  const field = state.fields[column];
  if (field === undefined || !getDataHeadCell(column)) return false;
  closeDataColumnMenu({ focus: false });
  const refusal = getDataCellRefusal(field);
  if (refusal) {
    setDataEditMessage(refusal, "warning");
    return false;
  }
  finishDataCellEdit();
  setDataEditMessage("");
  // A name of the file with a line break has a space for it here; left as shown, it stays as it was.
  const shown = fieldName(field).replace(/\s*[\r\n]+\s*/g, " ");
  state.dataNameEdit = { field, shown, problem: null };
  dom.dataNameEditor.value = shown;
  dom.dataNameEditor.setAttribute("aria-label", formatDataNameLabel(field));
  paintDataNameEditor();
  getDataHeadCell(column).scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "instant" });
  dom.dataNameEditor.focus?.({ preventScroll: true });
  dom.dataNameEditor.select?.();
  return true;
}

function renameDataColumnFromMenu() {
  const column = state.dataColumnMenu;
  return column === null ? false : startDataNameEdit(column);
}

// The box in its name's cell of the table drawn, and the reason under it; without an edit, back in the holder.
function paintDataNameEditor({ focus = false } = {}) {
  const edit = state.dataNameEdit;
  const column = edit ? state.fields.indexOf(edit.field) : -1;
  const head = edit ? getDataHeadCell(column) : null;
  dom.dataNameProblem.textContent = edit?.problem ? formatDataNameProblem(edit.problem) : "";
  dom.dataNameProblem.classList.toggle("hidden", !edit?.problem);
  dom.dataNameEditor.setAttribute("aria-invalid", String(Boolean(edit?.problem)));
  if (!head) {
    dom.dataCellHolder.append?.(dom.dataNameEditor);
    return;
  }
  if (dom.dataNameEditor.parentElement !== head) {
    head.classList?.add("is-naming");
    head.append?.(dom.dataNameEditor);
  }
  if (edit.problem) placeUnderDataHead(dom.dataNameProblem, column);
  if (focus) dom.dataNameEditor.focus?.({ preventScroll: true });
}

// The box closes; back: the focus goes to what the edit began from. The name's cell has its words again.
function closeDataNameEdit({ back = false } = {}) {
  const edit = state.dataNameEdit;
  if (!edit) return;
  const column = state.fields.indexOf(edit.field);
  state.dataNameEdit = null;
  getDataHeadCell(column)?.classList?.remove("is-naming");
  paintDataNameEditor();
  if (back) focusDataColumnOpener(column);
}

// One step, or null: the name it has already, or one it cannot have.
function renameDataColumn(field, name) {
  return applyTableStep({ kind: "renameField", field, name });
}

// The name typed. how: "enter" (a name that cannot be used stays in the box, with why) or "blur" (it is dropped).
function commitDataNameEdit(how) {
  const edit = state.dataNameEdit;
  if (!edit) return null;
  const name = String(dom.dataNameEditor.value);
  const problem = findFieldNameProblem(edit.field, name);
  if (problem && how === "enter") {
    edit.problem = problem;
    paintDataNameEditor({ focus: true });
    dom.dataNameEditor.select?.();
    return null;
  }
  closeDataNameEdit();
  const step = problem || name === edit.shown ? null : renameDataColumn(edit.field, name);
  if (how === "enter") focusDataColumnOpener(state.fields.indexOf(edit.field));
  return step;
}

// Keys in the box are its own: none reaches the name's cell or the table.
function handleDataNameKeydown(event) {
  event.stopPropagation?.();
  if (isComposingKey(event)) return false;
  if (event.key === "Escape") {
    event.preventDefault();
    closeDataNameEdit({ back: true });
    return true;
  }
  if (event.key !== "Enter" && event.key !== "Tab") return false;
  event.preventDefault();
  commitDataNameEdit("enter");
  return true;
}

// Another letter: what was wrong is no longer said.
function handleDataNameInput() {
  if (!state.dataNameEdit?.problem) return;
  state.dataNameEdit.problem = null;
  paintDataNameEditor();
}

// A name pasted: its line breaks as spaces (the box alone would join the words).
function handleDataNamePaste(event) {
  event.stopPropagation?.();
  const text = event.clipboardData?.getData("text/plain") || "";
  if (!/[\r\n]/.test(text)) return;
  event.preventDefault();
  const box = dom.dataNameEditor;
  box.setRangeText(text.trim().replace(/\s*[\r\n]+\s*/g, " "), box.selectionStart, box.selectionEnd, "end");
  handleDataNameInput();
}

// The focus went elsewhere (a removal by a draw is not a blur).
function handleDataNameBlur() {
  if (state.dataNameEdit && dom.dataNameEditor.isConnected !== false) commitDataNameEdit("blur");
}

// A double-click on a name: the menu its clicks opened goes, the box opens. Not on ▾, nor on the line at its right side.
function handleDataHeadDoubleClick(event) {
  if (getDataHeadZone(event)) return false;
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  const column = head && event.target !== dom.dataNameEditor ? getDataHeadColumn(head) : null;
  if (column === null) return false;
  closeDataColumnMenu({ focus: false });
  state.dataColumnMenuCell = null;
  return startDataNameEdit(column);
}

// A tool of the menu: its panel over the table, on the menu's column.
function openDataColumnTool(kind) {
  const column = state.dataColumnMenu;
  if (column === null) return false;
  closeDataColumnMenu({ focus: false });
  return openDataBatch(kind, { module: "dataSection", field: state.fields[column] });
}

// 统一写法… on the module's first line: every column.
function openDataStandardize() {
  return openDataBatch("standardize", { module: "dataSection", field: null });
}

// A click on a column name: its menu opens, or closes when it is open. A click whose press already
// opened the menu (the editor was open, handleDataTablePointerDown()) does nothing more.
function handleDataHeadClick(event) {
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  if (!head || event.target === dom.dataNameEditor) return false;
  if (state.dataColumnMenuTaken) {
    state.dataColumnMenuTaken = false;
    return false;
  }
  const column = getDataHeadColumn(head);
  if (column === null) return false;
  // With a mouse only ▾ opens it: elsewhere the press chose the column.
  const zone = getDataHeadZone(event);
  if (zone !== null && (zone !== "menu" || event.shiftKey || dataHeadPressTaken)) return false;
  if (state.dataColumnMenu === column) closeDataColumnMenu();
  else openDataColumnMenu(column);
  return true;
}

// The right button on a row number or a column name chooses it and opens its menu; on one of the rows chosen, the menu for
// them all. With Shift it is the browser's own menu.
function handleDataTableContextMenu(event) {
  if (event.shiftKey || event.target.closest?.("input, textarea")) return;
  const line = event.target.closest?.("td.data-line");
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  if (!line && !head) {
    handleDataCellContextMenu(event);
    return;
  }
  const index = line ? getDataLineRow(line) : getDataHeadColumn(head);
  if (index === null) return;
  event.preventDefault();
  finishDataCellEdit();
  const mouse = !isWindowMatching(TOUCH_QUERY);
  if (head) {
    const range = readDataWhole("columns");
    if (mouse && !(range && index >= range.left && index <= range.right)) chooseDataWhole("columns", index, index);
    openDataColumnMenu(index);
  } else if (isInDataWholeRows(index)) openDataWholeRowsMenu(index);
  else if (mouse && !state.dataRowPick?.rows.has(index)) {
    chooseDataWhole("rows", index, index);
    pressDataRow(index);
  } else if (!(state.dataRowPick?.rows.has(index) && listPickedDataRows().length > 1)) pressDataRow(index);
}

// Ctrl / ⌘ + S with a table open: 导出, not the browser's own “save page”.
function handleSaveKey(event) {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || String(event.key).toLowerCase() !== "s") return;
  // Not while a table is only being chosen or read: 导出 is not on the page then. Nor behind the question asked before
  // another file.
  if (!canExportCleanedTable() || !dom.exportOpen.offsetParent || isLeaveDialogOpen()) return;
  event.preventDefault();
  finishDataCellEdit();
  if (!state.exportPanel) toggleExportPanel();
}

// Enter or Space on a column name opens its menu.
function handleDataHeadKeydown(event) {
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  if (!head || isComposingKey(event) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
  if (event.key !== "Enter" && event.key !== " ") return false;
  const column = getDataHeadColumn(head);
  if (column === null) return false;
  event.preventDefault();
  return openDataColumnMenu(column);
}

// Esc or Tab in the menu: it closes, the focus back on the column name. ↑ ↓ Home End go through its items.
// → on 按什么读 opens the types.
function handleDataColumnMenuKeydown(event) {
  if (state.dataColumnMenu === null) return false;
  if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
    const items = listDataColumnMenuItems();
    const at = items.indexOf(event.target);
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? items.length - 1 : at - 1, Home: 0, End: items.length - 1 }[event.key];
    event.preventDefault();
    items[(to + items.length) % items.length].focus?.();
    return true;
  }
  if (event.key === "ArrowRight" && event.target === dom.dataColumnMenuType) {
    event.preventDefault();
    if (!state.fieldTypeMenu) toggleDataColumnType();
    return true;
  }
  // Tab goes on from the column name (or the cell) the menu was opened from.
  if (event.key === "Tab" && !event.ctrlKey && !event.altKey && !event.metaKey) {
    closeDataColumnMenu();
    return true;
  }
  if (event.key !== "Escape") return false;
  event.preventDefault();
  closeDataColumnMenu();
  return true;
}

// A press anywhere but the menu and the column names closes it.
function handleDataColumnMenuOutside(event) {
  if (state.dataColumnMenu === null) return;
  if (event.target.closest?.("#dataColumnMenu, #fieldTypeMenu, #dataTable thead th")) return;
  closeDataColumnMenu({ focus: false });
}
