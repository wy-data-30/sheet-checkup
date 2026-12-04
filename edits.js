// 改数据（v4.0.0）：导入的原样 state.baseRows（永不修改）→ 改过的表 state.rows。改动只经
// applyTableStep() / undoTableStep() / redoTableStep()；数据区、导出、改动清单只经 getCurrentTable() 读。

// What applyTableStep() and the undo / redo refuse while column drafts wait (ensureFieldConfigurationApplied()).
const DRAFT_ACTION_EDIT = Lp("改数据", "change the data");

// Every state of the editing layer, empty (resetAnalysisState(); initEditState() fills it on commit).
function resetEditState() {
  state.baseRows = [];
  state.baseParseWarnings = [];
  state.cellEdits = new Map();
  state.deletedRows = new Set();
  state.droppedFields = new Set();
  state.userExcluded = { suspectedTotal: new Set(), duplicateRows: new Set() };
  state.editSteps = [];
  state.editPosition = 0;
  state.editStepSerial = 0;
  state.dataVersion = 0;
  state.columnVersions = new Map();
  state.baseDateOrders = Object.create(null);
  state.recheckPending = null;
  state.checkedSteps = "";
  state.exportedFingerprint = null;
  state.sourceColumns = null;
  state.sourceHasFormulaErrors = false;
  state.dateCellFields = new Set();
  state.excludedAgain = null;
}

// On commit, after the profiles: the rows as imported, their reading warnings, whether the import
// passed formula errors (Excel), the columns with a date cell (R7) and each date column's order (D4).
function initEditState(rows, parseWarnings, hasFormulaErrors, dateCells) {
  resetEditState();
  state.baseRows = rows;
  state.baseParseWarnings = parseWarnings;
  state.sourceHasFormulaErrors = hasFormulaErrors;
  if (dateCells) dateCells.forEach((cells) => { if (cells) Object.keys(cells).forEach((field) => state.dateCellFields.add(field)); });
  state.profiles.forEach((profile) => {
    if (profile.typeKey === "date") state.baseDateOrders[profile.field] = profile.dateStrategy.order;
  });
}

function hasCellEdit(index, field) {
  const edits = state.cellEdits.get(index);
  return Boolean(edits) && Object.prototype.hasOwnProperty.call(edits, field);
}

function hasSourceFormulaError(index, field) {
  const errors = state.sourceFormulaErrors.get(state.baseRows[index]);
  return Boolean(errors && Object.prototype.hasOwnProperty.call(errors, field) && errors[field]);
}

// A valid YYYY-MM-DD from 1900-03-01 on: what a changed cell of a date-cell column must be to be a
// date cell itself (R7).
function isEditDateText(text) {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(text);
  if (!match || text < "1900-03-01") return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
}

// The row of index in the edited table: the imported row itself while none of its cells changed (so
// undoing every change gives back the very objects of the import); otherwise a new object with the
// imported row's file row, and its formula errors and date cells but for the changed cells (R7: a
// changed cell of a column with a date cell is one when it is a valid date).
function buildEditedRow(index) {
  const base = state.baseRows[index];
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

// The steps in effect, by id: equal strings are the very same changes.
function listEffectiveStepIds() {
  return state.editSteps.slice(0, state.editPosition).map((step) => step.id).join();
}

// The one way in. input: { kind: "cells", cells: [{ index, field, value }] } (value undefined: back to
// the imported text), { kind: "deleteRows" | "restoreRows", rows: [index] }, { kind: "dropField" |
// "restoreField", field }. Returns the step, or null when refused (column drafts wait, a cell of a
// removed column, a row or column that is not there) or when nothing would change.
function applyTableStep(input) {
  if (!state.rows.length || !input) return null;
  if (!ensureFieldConfigurationApplied(DRAFT_ACTION_EDIT)) return null;
  const step = buildTableStep(input);
  if (!step) return null;
  state.editStepSerial += 1;
  step.id = state.editStepSerial;
  // A new change drops the steps undone.
  state.editSteps.length = state.editPosition;
  state.editSteps.push(step);
  state.editPosition += 1;
  finishTableStep(applyStepToEdits(step, true));
  return step;
}

function buildTableStep(input) {
  const base = { source: "typed", rule: null };
  if (input.kind === "cells") {
    if (!Array.isArray(input.cells)) return null;
    const cells = [];
    for (const { index, field, value } of input.cells) {
      if (!Number.isInteger(index) || index < 0 || index >= state.baseRows.length || !state.fields.includes(field)) return null;
      if (state.droppedFields.has(field)) return null;
      const before = hasCellEdit(index, field) ? state.cellEdits.get(index)[field] : undefined;
      const original = state.baseRows[index][field];
      const text = value === undefined || value === null ? undefined : String(value);
      // The imported text again is no change kept, but for a formula error cell (its text is the error's).
      const after = text === undefined || (text === String(original ?? "") && !hasSourceFormulaError(index, field)) ? undefined : text;
      if (before === after || cells.some((cell) => cell.index === index && cell.field === field)) continue;
      cells.push({ index, field, before, after });
    }
    return cells.length ? { kind: "cells", ...base, cells } : null;
  }
  if (input.kind === "deleteRows" || input.kind === "restoreRows") {
    if (!Array.isArray(input.rows)) return null;
    const deleting = input.kind === "deleteRows";
    if (input.rows.some((index) => !Number.isInteger(index) || index < 0 || index >= state.baseRows.length)) return null;
    const rows = [...new Set(input.rows)].filter((index) => state.deletedRows.has(index) !== deleting).sort((a, b) => a - b);
    return rows.length ? { kind: input.kind, ...base, rows } : null;
  }
  if (input.kind === "dropField" || input.kind === "restoreField") {
    const dropping = input.kind === "dropField";
    if (!state.fields.includes(input.field) || state.droppedFields.has(input.field) === dropping) return null;
    return { kind: input.kind, ...base, field: input.field };
  }
  return null;
}

function undoTableStep() {
  if (!state.editPosition || !ensureFieldConfigurationApplied(DRAFT_ACTION_EDIT)) return false;
  state.editPosition -= 1;
  finishTableStep(applyStepToEdits(state.editSteps[state.editPosition], false));
  return true;
}

function redoTableStep() {
  if (state.editPosition >= state.editSteps.length || !ensureFieldConfigurationApplied(DRAFT_ACTION_EDIT)) return false;
  state.editPosition += 1;
  finishTableStep(applyStepToEdits(state.editSteps[state.editPosition - 1], true));
  return true;
}

// One step forward or back on cellEdits / deletedRows / droppedFields; returns the rows and the
// columns it touched.
function applyStepToEdits(step, forward) {
  const rows = new Set();
  const fields = new Set();
  if (step.kind === "cells") {
    (forward ? step.cells : step.cells.slice().reverse()).forEach(({ index, field, before, after }) => {
      const value = forward ? after : before;
      const edits = Object.assign(Object.create(null), state.cellEdits.get(index));
      if (value === undefined) delete edits[field];
      else edits[field] = value;
      if (Object.keys(edits).length) state.cellEdits.set(index, edits);
      else state.cellEdits.delete(index);
      rows.add(index);
      fields.add(field);
    });
  } else if (step.kind === "deleteRows" || step.kind === "restoreRows") {
    const deleting = (step.kind === "deleteRows") === forward;
    step.rows.forEach((index) => {
      if (deleting) state.deletedRows.add(index);
      else state.deletedRows.delete(index);
    });
  } else {
    const dropping = (step.kind === "dropField") === forward;
    if (dropping) state.droppedFields.add(step.field);
    else state.droppedFields.delete(step.field);
    fields.add(step.field);
  }
  return { rows, fields };
}

// After a step, an undo or a redo: the version, then the new rows array (only the rows touched are
// new objects) stamped as the rows the left-out rows belong to.
function finishTableStep(touched) {
  state.dataVersion += 1;
  touched.fields.forEach((field) => state.columnVersions.set(field, (state.columnVersions.get(field) || 0) + 1));
  replaceEditedRows(touched.rows);
  state.exclusionSourceRows = state.rows;
}

function replaceEditedRows(rowsTouched) {
  if (!rowsTouched.size) return;
  const rows = state.rows.slice();
  rowsTouched.forEach((index) => { rows[index] = buildEditedRow(index); });
  state.rows = rows;
}

// The deleted rows and the removed columns the checks read: the live ones (v4.0.0 ⑦ reads the copies
// of the last check while changes wait).
function getAppliedDeletedRows() {
  return state.recheckPending ? state.recheckPending.deleted : state.deletedRows;
}

function getAppliedDroppedFields() {
  return state.recheckPending ? state.recheckPending.dropped : state.droppedFields;
}

// The only reader of the edited table for the 数据 module, the exports and the change list.
function getCurrentTable() {
  const applied = { deleted: getAppliedDeletedRows(), dropped: getAppliedDroppedFields() };
  return {
    rows: state.rows,
    fields: state.fields,
    version: state.dataVersion,
    isDeleted: (index) => state.deletedRows.has(index),
    isDropped: (field) => state.droppedFields.has(field),
    isEdited: hasCellEdit,
    originalOf: (index, field) => state.baseRows[index][field],
    checked: {
      isDeleted: (index) => applied.deleted.has(index),
      isDropped: (field) => applied.dropped.has(field)
    }
  };
}

// setRowExclusion() succeeded: 不计入分析 adds the rows it left out to what the user asked for (by
// kind); 撤销 forgets the kind. Changing the data never touches it (R1).
function rememberRowExclusion(kind, on) {
  if (!state.userExcluded || !state.userExcluded[kind]) return;
  if (on) state.excludedRows[kind].forEach((index) => state.userExcluded[kind].add(index));
  else state.userExcluded[kind].clear();
}
