// 改数据：导入的原样 state.baseRows（永不修改）→ 检查用的表 state.rows（删掉的行
// 是空白替身）。改动只经 applyTableStep() / undoTableStep() / redoTableStep()；数据区、导出、改动清单只经
// getCurrentTable() 读，那里删掉的行是原来的内容（getDisplayRows()）。

// A table comes in: no change, no result, nothing open yet. The fields are those of app/state.js, defined only there.
function resetEditState() {
  Object.assign(state, createChangeState(), createResultState(), createViewState());
  setFieldNames(state.fieldNames);
}

// The column (not a removed one, not except) that has this name now, or undefined; upper and lower case are two names,
// as at import.
function findFieldNamed(name, except) {
  return state.fields.find((field) => field !== except && !state.droppedFields.has(field) && fieldName(field) === name);
}

// A name typed or pasted as the page keeps it: as the import cleans one, its line breaks as spaces.
function cleanFieldName(text) {
  return normalizeFieldName(String(text).replace(/\s*[\r\n]+\s*/g, " "));
}

// Why a column cannot get a name: { kind: "blank" }, { kind: "taken", name } or null.
function findFieldNameProblem(field, text) {
  const name = cleanFieldName(text);
  if (!name) return { kind: "blank" };
  return findFieldNamed(name, field) === undefined ? null : { kind: "taken", name };
}

// On commit, after the profiles: the rows as imported, their reading warnings, whether the import
// passed formula errors (Excel), the columns with a date cell and each date column's order.
function initEditState(rows, parseWarnings, hasFormulaErrors, dateCells) {
  state.baseRows = rows;
  state.baseParseWarnings = parseWarnings;
  state.sourceHasFormulaErrors = hasFormulaErrors;
  state.dateCellFields = new Set();
  state.baseDateOrders = Object.create(null);
  if (dateCells) dateCells.forEach((cells) => { if (cells) Object.keys(cells).forEach((field) => state.dateCellFields.add(field)); });
  state.profiles.forEach((profile) => {
    if (profile.typeKey === "date") state.baseDateOrders[profile.field] = profile.dateStrategy.order;
  });
}

// ---- The rows of the table ----
// Those of the file (state.baseRows), then those added at the end (state.addedRows). A row never moves: rows are only added
// at the end, and undoing takes them off the end. Everything that needs a row's own object or how many rows there
// are now asks these.
function countTableRows() {
  return state.baseRows.length + state.addedRows.length;
}

// The row of index before any change of its cells, or undefined when the table has no such row (now).
function getBaseRow(index) {
  return index < state.baseRows.length ? state.baseRows[index] : state.addedRows[index - state.baseRows.length];
}

function isAddedRow(index) {
  return index >= state.baseRows.length;
}

// The number getSourceRowNumber() gives the row of index, also of an added row that was undone.
function getTableLine(index) {
  return isAddedRow(index) ? state.baseRows.length - index - 1 : getSourceRowNumber(state.baseRows[index]);
}

function buildBlankRow(line) {
  const blank = {};
  state.fields.forEach((field) => { blank[field] = ""; });
  if (line !== undefined && line !== null) state.sourceRowNumbers.set(blank, line);
  return blank;
}

function hasCellEdit(index, field) {
  const edits = state.cellEdits.get(index);
  return Boolean(edits) && Object.prototype.hasOwnProperty.call(edits, field);
}

function hasSourceFormulaError(index, field) {
  const errors = state.sourceFormulaErrors.get(getBaseRow(index));
  return Boolean(errors && Object.prototype.hasOwnProperty.call(errors, field) && errors[field]);
}

// A valid YYYY-MM-DD from 1900-03-01 on: what a changed cell of a date-cell column must be to be a
// date cell itself.
function isEditDateText(text) {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(text);
  if (!match || text < "1900-03-01") return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
}

// The row of index in the edited table: the imported (or added blank) row itself while none of its cells changed (so
// undoing every change gives back the very objects of the import); otherwise a new object with the
// imported row's file row, and its formula errors and date cells but for the changed cells (a
// changed cell of a column with a date cell is one when it is a valid date).
function buildEditedRow(index) {
  const base = getBaseRow(index);
  const edits = state.cellEdits.get(index);
  if (!edits) return base;
  const row = { ...base, ...edits };
  const line = state.sourceRowNumbers.get(base);
  if (line !== undefined) state.sourceRowNumbers.set(row, line);
  const carry = (map, isNew) => {
    const kept = {};
    let count = 0;
    Object.entries(map.get(base) || {}).forEach(([field, value]) => {
      if (Object.prototype.hasOwnProperty.call(edits, field)) return;
      kept[field] = value;
      count += 1;
    });
    if (isNew) Object.keys(edits).forEach((field) => {
      if (!isNew(field, edits[field])) return;
      kept[field] = true;
      count += 1;
    });
    if (count) map.set(row, kept);
  };
  carry(state.sourceFormulaErrors, null);
  carry(state.sourceDateCells, (field, text) => state.dateCellFields.has(field) && isEditDateText(text));
  return row;
}

// The row of index in the table the checks read. A deleted row is a blank
// stand-in: every field "", the imported row's file row, no formula errors, no date cells; so it takes no
// part in the types, the totals or the scans. Every other row is buildEditedRow().
function buildCheckedRow(index) {
  if (!state.deletedRows.has(index)) return buildEditedRow(index);
  return buildBlankRow(getTableLine(index));
}

// Rows (state.rows, or the waiting rows while changes wait) as the page shows them: a deleted row
// with its cells (buildEditedRow()), every other row the very same object. Without deleted rows, rows
// itself; otherwise a copy made once per version of each array.
function getDisplayRows(rows) {
  if (!state.deletedRows.size) return rows;
  const kept = state.displayRowsCache.get(rows);
  if (kept && kept.version === state.dataVersion) return kept.rows;
  const shown = rows.slice();
  // A row added since the last check is not in state.rows yet.
  state.deletedRows.forEach((index) => { if (index < shown.length) shown[index] = buildEditedRow(index); });
  state.displayRowsCache.set(rows, { version: state.dataVersion, rows: shown });
  return shown;
}

// The steps in effect, by id: equal strings are the very same changes.
function listEffectiveStepIds() {
  return state.editSteps.slice(0, state.editPosition).map((step) => step.id).join();
}

// What the cleaned table holds besides the file: the steps in effect and the removed columns. Equal
// strings, the same table. What was kept (不用改) changes no table.
function buildContentFingerprint() {
  return JSON.stringify([listEffectiveStepIds(), [...getAppliedDroppedFields()].sort()]);
}

// The fingerprint of a table as imported (no export yet: the file itself is what is kept).
const IMPORTED_CONTENT_FINGERPRINT = JSON.stringify(["", []]);

// Whether another file or leaving the page loses changes: the 数据 module has some (改了 N 处), and the
// table now is not the last cleaned table exported (nor, without an export, the file as imported).
function hasUnexportedChanges() {
  if (!state.rows.length || countTableChanges() === 0) return false;
  return buildContentFingerprint() !== (state.exportedFingerprint ?? IMPORTED_CONTENT_FINGERPRINT);
}

// The cleaned table is downloaded: this is what was exported.
function recordCleanedExport() {
  state.exportedFingerprint = buildContentFingerprint();
}

// The one way in. input: { kind: "cells", cells: [{ index, field, value }] } (value undefined: back to
// the imported text), { kind: "deleteRows" | "restoreRows", rows: [index] }, { kind: "dropField" |
// "restoreField", field }, { kind: "renameField", field, name }. Returns the step, or null when refused (a cell of a
// removed column, a row or column that is not there, a name another column has) or when nothing would change.
// { kind: "addRows", count, cells }: count rows at the end, and cells of theirs or of the rows above (a paste); the step has
// rows, their indexes.
// input.source ("typed" when left out) and input.rule (null when left out) go into
// the step; a source or rule validateStepRule() refuses returns false and changes nothing.
function applyTableStep(input) {
  if (!state.rows.length || !input) return null;
  if (!validateStepRule(input)) return false;
  const step = buildTableStep(input);
  if (!step) return null;
  state.editStepSerial += 1;
  step.id = state.editStepSerial;
  // A new change drops the steps undone.
  holdTableChanges(step);
  state.editSteps.length = state.editPosition;
  state.editSteps.push(step);
  state.editPosition += 1;
  finishTableStep(applyStepToEdits(step, true), describeStepCause("step", step));
  return step;
}

// What the check after a step, an undo or a redo is about, for the line over the table:
// how ("step", "undo", "redo"), the step's kind and its rows (indexes; those of an added row undone are gone). Codes only.
function describeStepCause(how, step) {
  return { how, kind: step.kind, rows: step.rows ? step.rows.slice() : [] };
}

function buildTableStep(input) {
  // The source and rule the caller gives (the rule a copy: the step keeps it as it was).
  const base = { source: input.source === undefined ? "typed" : input.source, rule: input.rule === undefined || input.rule === null ? null : JSON.parse(JSON.stringify(input.rule)) };
  if (input.kind === "cells") {
    const cells = buildStepCells(input.cells, countTableRows());
    return cells && cells.length ? { kind: "cells", ...base, cells } : null;
  }
  if (input.kind === "addRows") {
    if (!Number.isInteger(input.count) || input.count < 1) return null;
    const from = countTableRows();
    const cells = buildStepCells(input.cells, from + input.count);
    return cells && { kind: "addRows", ...base, rows: Array.from({ length: input.count }, (_, offset) => from + offset), cells };
  }
  if (input.kind === "deleteRows" || input.kind === "restoreRows") {
    if (!Array.isArray(input.rows)) return null;
    const deleting = input.kind === "deleteRows";
    if (input.rows.some((index) => !Number.isInteger(index) || index < 0 || index >= countTableRows())) return null;
    const rows = [...new Set(input.rows)].filter((index) => state.deletedRows.has(index) !== deleting).sort((a, b) => a - b);
    return rows.length ? { kind: input.kind, ...base, rows } : null;
  }
  if (input.kind === "dropField" || input.kind === "restoreField") {
    const dropping = input.kind === "dropField";
    if (!state.fields.includes(input.field) || state.droppedFields.has(input.field) === dropping) return null;
    if (!dropping && findFieldNamed(fieldName(input.field), input.field) !== undefined) return null;
    return { kind: input.kind, ...base, field: input.field };
  }
  if (input.kind === "renameField") {
    const { field } = input;
    if (!state.fields.includes(field) || state.droppedFields.has(field) || findFieldNameProblem(field, input.name)) return null;
    const name = cleanFieldName(input.name);
    const before = state.fieldNames.get(field);
    // The name of the import again is no change kept.
    const after = name === field ? undefined : name;
    return before === after ? null : { kind: input.kind, ...base, field, before, after };
  }
  return null;
}

// The changes of a step's cells, [{ index, field, before, after }], or null when one cannot be made. rowCount: how many
// rows the table has with the step (a row it adds is blank before it).
function buildStepCells(input, rowCount) {
  if (!Array.isArray(input)) return null;
  const cells = [];
  // A cell given twice keeps its first change: the cells kept are looked up in a Set (index, NUL, field), not by
  // scanning the cells (a scan makes a step of N cells N² comparisons).
  const kept = new Set();
  for (const { index, field, value } of input) {
    if (!Number.isInteger(index) || index < 0 || index >= rowCount || !state.fields.includes(field)) return null;
    if (state.droppedFields.has(field)) return null;
    const before = hasCellEdit(index, field) ? state.cellEdits.get(index)[field] : undefined;
    const original = getBaseRow(index)?.[field];
    const text = value === undefined || value === null ? undefined : String(value);
    // The imported text again is no change kept, but for a formula error cell (its text is the error's).
    const after = text === undefined || (text === String(original ?? "") && !hasSourceFormulaError(index, field)) ? undefined : text;
    if (before === after) continue;
    const key = index + "\u0000" + field;
    if (kept.has(key)) continue;
    kept.add(key);
    cells.push({ index, field, before, after });
  }
  return cells;
}

function undoTableStep() {
  if (!state.editPosition) return false;
  const step = state.editSteps[state.editPosition - 1];
  holdTableChanges(step);
  state.editPosition -= 1;
  finishTableStep(applyStepToEdits(step, false), describeStepCause("undo", step));
  return true;
}

function redoTableStep() {
  if (state.editPosition >= state.editSteps.length) return false;
  const step = state.editSteps[state.editPosition];
  holdTableChanges(step);
  state.editPosition += 1;
  finishTableStep(applyStepToEdits(step, true), describeStepCause("redo", step));
  return true;
}

// One step forward or back on cellEdits / addedRows / deletedRows / droppedFields / fieldNames; returns the rows and the
// columns it touched, or null when only a name changed.
function applyStepToEdits(step, forward) {
  const rows = new Set();
  const fields = new Set();
  if (step.kind === "addRows" && forward) state.addedRows = [...state.addedRows, ...step.rows.map((index) => buildBlankRow(getTableLine(index)))];
  if (step.kind === "cells" || step.kind === "addRows") {
    // One copy of a row's changed cells a step, changed cell by cell and put back at the end (a
    // copy a cell makes a row of k changed cells k² work). The copy is a new object: an
    // entry of state.cellEdits is replaced, never changed (the waiting changes keep the old one).
    const copies = new Map();
    (forward ? step.cells : step.cells.slice().reverse()).forEach(({ index, field, before, after }) => {
      const value = forward ? after : before;
      let edits = copies.get(index);
      if (!edits) {
        edits = Object.assign(Object.create(null), state.cellEdits.get(index));
        copies.set(index, edits);
      }
      if (value === undefined) delete edits[field];
      else edits[field] = value;
      rows.add(index);
      fields.add(field);
    });
    copies.forEach((edits, index) => {
      if (Object.keys(edits).length) state.cellEdits.set(index, edits);
      else state.cellEdits.delete(index);
    });
    if (step.kind === "addRows") {
      // Its rows are the last ones: the steps after it are undone. The rows gone are among those touched.
      if (!forward) state.addedRows = state.addedRows.slice(0, step.rows[0] - state.baseRows.length);
      step.rows.forEach((index) => rows.add(index));
      state.fields.forEach((field) => fields.add(field));
    }
  } else if (step.kind === "deleteRows" || step.kind === "restoreRows") {
    const deleting = (step.kind === "deleteRows") === forward;
    step.rows.forEach((index) => {
      if (deleting) state.deletedRows.add(index);
      else state.deletedRows.delete(index);
      // The row reads blank (or back) for the checks: the row and every column again.
      rows.add(index);
    });
    state.fields.forEach((field) => fields.add(field));
  } else if (step.kind === "renameField") {
    const name = forward ? step.after : step.before;
    if (name === undefined) state.fieldNames.delete(step.field);
    else state.fieldNames.set(step.field, name);
    setFieldNames(state.fieldNames);
    return null;
  } else {
    const dropping = (step.kind === "dropField") === forward;
    if (dropping) state.droppedFields.add(step.field);
    else state.droppedFields.delete(step.field);
    fields.add(step.field);
  }
  return { rows, fields };
}

// After a step, an undo or a redo: the version, then the sixth refresh path; while changes
// wait, only what they touched is kept, and only the 数据 module is drawn again. When nothing
// differs from the last check any more (back at its steps, or a cell typed back), nothing waits:
// the steps now count as checked.
function finishTableStep(touched, cause = null) {
  if (!touched) {
    finishRenameStep();
    return;
  }
  state.dataVersion += 1;
  // The rows chosen by their numbers were of the table before.
  state.dataRowPick = null;
  touched.fields.forEach((field) => state.columnVersions.set(field, (state.columnVersions.get(field) || 0) + 1));
  // The sentence after a check is about the changes before this one.
  setDataRecheckMessage("");
  setDataViewMessage("");
  const pending = state.recheckPending;
  if (!pending) {
    recheckEditedTable(touched.rows, touched.fields, cause);
    return;
  }
  touched.rows.forEach((index) => pending.rows.add(index));
  touched.fields.forEach((field) => pending.fields.add(field));
  if (!countWaitingChanges() && state.rows.length !== countTableRows()) {
    // A row added and deleted again, all while the changes waited: nothing differs, but the checked table lacks the row.
    startRecheck(() => {});
  } else if (!countWaitingChanges()) {
    state.checkedSteps = listEffectiveStepIds();
    state.recheckPending = null;
    state.recheckRunning = null;
    // No check comes, but the steps are others, and a language switch while the changes waited
    // drew the numbers of then: 已处理 and the export panel say those of now (the sidebar's 改动 goes with the bar).
    renderCheckupHandled(state.checkupSummary);
    updateExportButtons();
  } else if (state.exportPanel) {
    // The export panel stays open while the focus is in the table.
    updateExportButtons();
  }
  // The line over the table was about the last change checked.
  state.dataEditNotice = null;
  renderDataEditNotice();
  renderDataArea();
  renderDataJump();
  renderDataRecheck();
  refreshFieldTypeMenu();
}

// After a name changed (or changed back): no cell did, so nothing is checked or counted again and nothing waits, only
// the page is drawn. Changes that wait already go on waiting.
function finishRenameStep() {
  state.dataVersion += 1;
  state.dataRowPick = null;
  setDataRecheckMessage("");
  setDataViewMessage("");
  if (!state.recheckPending) state.checkedSteps = listEffectiveStepIds();
  if (state.dataJump) state.dataJump.notes = null;
  clearExportStatuses();
  drawAnalysis();
}

// A table of more than this many cells (rows × columns) keeps its changes waiting.
const EDIT_BATCH_CELLS = 200000;

function shouldBatchEdits() {
  return countTableRows() * state.fields.length > EDIT_BATCH_CELLS;
}

// Before a step, an undo or a redo: on a large table the first change that waits takes copies of the
// deleted rows and the removed columns of the last check. rows / fields: what the waiting changes
// touched, for the check; view: the edited table drawn from them (getWaitingRows()). A new name has nothing to check.
function holdTableChanges(step) {
  if (step.kind === "renameField" || state.recheckPending || !shouldBatchEdits()) return;
  state.recheckPending = {
    rows: new Set(),
    fields: new Set(),
    deleted: new Set(state.deletedRows),
    dropped: new Set(state.droppedFields),
    // How many rows were added then.
    added: state.addedRows.length,
    // The changed cells of the last check (an entry is replaced, never changed in
    // place, so a shallow copy keeps them), for the cells as the user saw them then.
    edits: new Map(state.cellEdits),
    // The changes by kind at the last check (the checkup and the report say those while changes wait).
    changes: describeTableChanges(),
    view: null
  };
}

// The edited table while changes wait: state.rows with the rows the waiting changes touched made again
// (once a version).
function getWaitingRows() {
  const pending = state.recheckPending;
  if (pending.view && pending.view.version === state.dataVersion) return pending.view.rows;
  const count = countTableRows();
  const rows = state.rows.slice(0, count);
  pending.rows.forEach((index) => { if (index < count) rows[index] = buildEditedRow(index); });
  pending.view = { version: state.dataVersion, rows };
  return rows;
}

// The places that differ from the last check (the strip's N): the cells whose value now is not
// the value then (a formula error cell typed over with its own text differs too: it is no error now),
// the rows deleted or restored, the columns removed or restored since. The cells
// as the user sees them, then and now (changed: the change; else the import), not state.rows (a deleted
// row is blank there); a row deleted or restored counts once, not by its cells. An added row counts once when it is
// there (not deleted) only then or only now.
function countWaitingChanges() {
  const pending = state.recheckPending;
  if (!pending) return 0;
  let count = 0;
  const [rowsThen, rowsNow] = [state.baseRows.length + pending.added, countTableRows()];
  pending.rows.forEach((index) => {
    if (isAddedRow(index)) {
      const wasThere = index < rowsThen && !pending.deleted.has(index);
      const isThere = index < rowsNow && !state.deletedRows.has(index);
      if (wasThere !== isThere) count += 1;
      if (!wasThere || !isThere) return;
    }
    const then = pending.edits.get(index);
    const now = state.cellEdits.get(index);
    if (then === now) return;
    const base = getBaseRow(index);
    state.fields.forEach((field) => {
      const wasEdited = Boolean(then) && Object.prototype.hasOwnProperty.call(then, field);
      const isEdited = Boolean(now) && Object.prototype.hasOwnProperty.call(now, field);
      const was = wasEdited ? then[field] : base[field];
      const is = isEdited ? now[field] : base[field];
      if (was !== is || (hasSourceFormulaError(index, field) && wasEdited !== isEdited)) count += 1;
    });
  });
  const apart = (a, b) => [...a].filter((item) => !b.has(item)).length + [...b].filter((item) => !a.has(item)).length;
  const ofFile = (rows) => new Set([...rows].filter((index) => !isAddedRow(index)));
  return count + apart(ofFile(state.deletedRows), ofFile(pending.deleted)) + apart(state.droppedFields, pending.dropped);
}

// 重新体检: the sixth refresh path once, over what the waiting changes touched (no cause: the
// line over the table gives none).
function recheckPendingChanges() {
  const pending = state.recheckPending;
  if (!pending) return false;
  recheckEditedTable(pending.rows, pending.fields);
  return true;
}

// 正在重新体检… on the strip, a frame given to the page, then the check if it is still the same changes
// of the same file; after(): what the press that started it does next.
function startRecheck(after) {
  const pending = state.recheckPending;
  if (!pending || state.recheckRunning === pending) return;
  state.recheckRunning = pending;
  const rows = state.baseRows;
  renderDataRecheck();
  window.requestAnimationFrame(() => setTimeout(() => {
    if (state.baseRows !== rows || state.recheckPending !== pending) {
      if (state.recheckRunning === pending) state.recheckRunning = null;
      renderDataRecheck();
      return;
    }
    recheckPendingChanges();
    after();
  }, 0));
}

// An action that reads the results (leaving the 数据 module, 不用改, the
// exports) while changes wait checks them first by itself, and this press is not
// carried out: the page stays, its numbers new, and says so. Returns true when nothing waits.
function recheckBeforeAction() {
  if (!state.recheckPending) return true;
  startRecheck(() => setDataRecheckMessage(() => Lpick(DATA_RECHECKED)));
  return false;
}

// Printing cannot wait for a frame nor be stopped: the changes are checked at once, then said.
function recheckBeforePrint() {
  if (!recheckPendingChanges()) return;
  setDataRecheckMessage(() => Lpick(DATA_RECHECKED));
}

// The reading warnings of the edited table (F): those of the import but for the rows with a changed cell.
function listEditedParseWarnings() {
  if (!state.cellEdits.size) return state.baseParseWarnings;
  const editedLines = new Set();
  state.cellEdits.forEach((edits, index) => {
    const line = getTableLine(index);
    if (line !== null) editedLines.add(line);
  });
  return state.baseParseWarnings.filter((warning) => warning.row === null || warning.row === undefined || !editedLines.has(warning.row));
}

// The sixth refresh path, after a step, an undo or a redo: the table as it is now, the one calculation over all of it
// (computeAnalysis()), what the change did, the page. rowsTouched: the rows whose cells changed, those added, and those
// gone; fieldsTouched: the columns changed, removed or restored. cause: describeStepCause() of the step, undo or redo, or null (重新体检).
function recheckEditedTable(rowsTouched, fieldsTouched, cause = null) {
  // How each column touched was read before, for the line over the 数据 table.
  const typesBefore = new Map([...fieldsTouched].map((field) => [field, getFieldProfile(field)?.typeKey]));
  const droppedBefore = new Set(getAppliedDroppedFields());
  // The steps checked; a new array with new objects for the rows touched only; the reading warnings.
  state.checkedSteps = listEffectiveStepIds();
  state.recheckPending = null;
  state.recheckRunning = null;
  replaceEditedRows(rowsTouched);
  state.parseWarnings = listEditedParseWarnings();
  // The columns touched: their scans and their profiles (a manual type stays; a removed column is "ignore"; a date
  // column keeps the order it had at import).
  fieldsTouched.forEach((field) => {
    ["dateStyles", "writings", "dateStyleRows", "lookAlikeRows", "placeholderCells"].forEach((name) => state.formatScans[name].delete(field));
    rebuildFieldProfile(field);
  });
  computeAnalysis("table");
  // The line over the 数据 table says what this change did, and only this one: the
  // columns read another way now (not one removed or brought back).
  const readings = [...fieldsTouched]
    .filter((field) => !droppedBefore.has(field) && !state.droppedFields.has(field) && getFieldProfile(field)?.typeKey !== typesBefore.get(field))
    .map((field) => ({ field, typeKey: getFieldProfile(field).typeKey }));
  // After adding, deleting or restoring rows (or undoing or redoing that) the readings say so first.
  const rowsCause = cause && ["addRows", "deleteRows", "restoreRows"].includes(cause.kind) ? cause : null;
  // What the checkup said about a type is older than this change.
  if (state.fieldTypeNotice?.place === "checkup") state.fieldTypeNotice = null;
  state.dataEditNotice = readings.length ? { readings, cause: rowsCause } : null;
  clearExportStatuses();
  drawAnalysis();
}

// A removed column, as the checks read it (the copy of the last check while changes wait).
function isFieldDropped(field) {
  return getAppliedDroppedFields().has(field);
}

// The blanks of every column but the removed ones.
function sumCountedMissing(profiles) {
  return profiles.reduce((sum, profile) => sum + (isFieldDropped(profile.field) ? 0 : profile.missingCount), 0);
}

// A removed column reads as "ignore" wherever its type is set (its profile); no manual type
// is written for it.
function applyDroppedFieldType(profile) {
  if (!isFieldDropped(profile.field)) return;
  profile.typeKey = "ignore";
  profile.type = FIELD_TYPE_LABELS.ignore[0];
  profile.conversionFailureCount = 0;
  profile.conversionFailureSamples = [];
}

function replaceEditedRows(rowsTouched) {
  if (!rowsTouched.size) return;
  const count = countTableRows();
  const rows = state.rows.slice(0, count);
  rowsTouched.forEach((index) => { if (index < count) rows[index] = buildCheckedRow(index); });
  state.rows = rows;
}

// The deleted rows and the removed columns the checks read: the live ones, or the copies
// of the last check while changes wait.
function getAppliedDeletedRows() {
  return state.recheckPending ? state.recheckPending.deleted : state.deletedRows;
}

// The deleted rows out of the counted rows now (none before the counted rows are made from this array).
function countDeletedRows() {
  return getIncludedRows() === state.rows ? 0 : getAppliedDeletedRows().size;
}

function getAppliedDroppedFields() {
  return state.recheckPending ? state.recheckPending.dropped : state.droppedFields;
}

// The only reader of the edited table for the 数据 module, the exports and the change list. Its rows
// have the deleted rows with their cells (getDisplayRows()); state.rows has them blank.
function getCurrentTable() {
  const applied = { deleted: getAppliedDeletedRows(), dropped: getAppliedDroppedFields() };
  return {
    rows: getDisplayRows(state.recheckPending ? getWaitingRows() : state.rows),
    fields: state.fields,
    version: state.dataVersion,
    isDeleted: (index) => state.deletedRows.has(index),
    isDropped: (field) => state.droppedFields.has(field),
    isEdited: hasCellEdit,
    originalOf: (index, field) => getBaseRow(index)[field],
    checked: {
      isDeleted: (index) => applied.deleted.has(index),
      isDropped: (field) => applied.dropped.has(field)
    }
  };
}
