// 改数据（v4.0.0）：导入的原样 state.baseRows（永不修改）→ 检查用的表 state.rows（v4.1.0 ②a，D3 乙：删掉的行
// 是空白替身）。改动只经 applyTableStep() / undoTableStep() / redoTableStep()；数据区、导出、改动清单只经
// getCurrentTable() 读，那里删掉的行是原来的内容（getDisplayRows()）。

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
  state.recheckRunning = null;
  state.checkedSteps = "";
  state.exportedFingerprint = null;
  // ⑧: the export page's count of the cleaned rows (once a version); v4.1.0 ⑧: the cleaned table's format
  // chosen there, and the box under 下载… (openExportConfirm()).
  state.cleanedRowCount = null;
  state.exportFormat = "xlsx";
  state.exportConfirm = null;
  state.sourceColumns = null;
  state.sourceHasFormulaErrors = false;
  state.dateCellFields = new Set();
  state.excludedAgain = null;
  state.dataCell = null;
  state.dataCellEdit = null;
  // v4.1.0 ⑦: the text of the cell copied last, and an IME composing on the selected cell.
  state.dataCellCopied = null;
  state.dataCellComposing = false;
  state.dataEditNotice = null;
  state.dataJumpStepTaken = false;
  // v4.1.0 ③: an import or another worksheet closes the 一起改 panel.
  state.dataBatch = null;
  state.dataRowMenu = null;
  state.dataRowMenuTaken = false;
  // v4.1.0 ⑤: the rows chosen by their numbers.
  state.dataRowPick = null;
  state.dataColumnMenu = null;
  state.dataColumnMenuTaken = false;
  state.displayRowsCache = new WeakMap();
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

// v4.1.0 ②a (spec 6.4, D3 乙): the row of index in the table the checks read. A deleted row is a blank
// stand-in: every field "", the imported row's file row, no formula errors, no date cells; so it takes no
// part in the types, the totals or the scans. Every other row is buildEditedRow().
function buildCheckedRow(index) {
  if (!state.deletedRows.has(index)) return buildEditedRow(index);
  const blank = {};
  state.fields.forEach((field) => { blank[field] = ""; });
  const line = state.sourceRowNumbers.get(state.baseRows[index]);
  if (line !== undefined) state.sourceRowNumbers.set(blank, line);
  return blank;
}

// ②a: rows (state.rows, or the waiting rows while changes wait) as the page shows them: a deleted row
// with its cells (buildEditedRow()), every other row the very same object. Without deleted rows, rows
// itself; otherwise a copy made once per version of each array.
function getDisplayRows(rows) {
  if (!state.deletedRows.size) return rows;
  const kept = state.displayRowsCache.get(rows);
  if (kept && kept.version === state.dataVersion) return kept.rows;
  const shown = rows.slice();
  state.deletedRows.forEach((index) => { shown[index] = buildEditedRow(index); });
  state.displayRowsCache.set(rows, { version: state.dataVersion, rows: shown });
  return shown;
}

// The steps in effect, by id: equal strings are the very same changes.
function listEffectiveStepIds() {
  return state.editSteps.slice(0, state.editPosition).map((step) => step.id).join();
}

// ⑩ (R35): what the cleaned table holds besides the file: the steps in effect, the rows of the two
// kinds left out, the spellings treated as blank and the removed columns. Equal strings, the same table.
function buildContentFingerprint() {
  const excluded = state.exclusionSourceRows === state.rows ? state.excludedRows : { suspectedTotal: [], duplicateRows: [] };
  const sorted = (indexes) => [...indexes].sort((a, b) => a - b);
  const confirmations = state.placeholderConfirmations;
  const confirmed = Object.keys(confirmations).filter((field) => confirmations[field].length).sort().map((field) => [field, [...confirmations[field]].sort()]);
  return JSON.stringify([listEffectiveStepIds(), sorted(excluded.suspectedTotal), sorted(excluded.duplicateRows), confirmed, [...getAppliedDroppedFields()].sort()]);
}

// The fingerprint of a table as imported (no export yet: the file itself is what is kept).
const IMPORTED_CONTENT_FINGERPRINT = JSON.stringify(["", [], [], [], []]);

// Whether another file or leaving the page loses changes: the 数据 module has some (改了 N 处), and the
// table now is not the last cleaned table exported (nor, without an export, the file as imported). Rows
// left out or spellings treated as blank alone ask nothing, as before v4.0.0; after an export with a
// change, they do (R35: export, then 不计入分析, asks).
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
// "restoreField", field }. Returns the step, or null when refused (column drafts wait, a cell of a
// removed column, a row or column that is not there) or when nothing would change.
// v4.1.0 ②b (spec 6.1): input.source ("typed" when left out) and input.rule (null when left out) go into
// the step; a source or rule validateStepRule() refuses returns false and changes nothing.
function applyTableStep(input) {
  if (!state.rows.length || !input) return null;
  if (!validateStepRule(input)) return false;
  if (!ensureFieldConfigurationApplied(DRAFT_ACTION_EDIT)) return null;
  const step = buildTableStep(input);
  if (!step) return null;
  state.editStepSerial += 1;
  step.id = state.editStepSerial;
  // A new change drops the steps undone.
  holdTableChanges();
  state.editSteps.length = state.editPosition;
  state.editSteps.push(step);
  state.editPosition += 1;
  finishTableStep(applyStepToEdits(step, true), describeStepCause("step", step));
  return step;
}

// ②a (spec 6.6, 6.7): what the check after a step, an undo or a redo is about, for the line over the table:
// how ("step", "undo", "redo"), the step's kind and its rows (indexes). Codes only (contract 26).
function describeStepCause(how, step) {
  return { how, kind: step.kind, rows: step.rows ? step.rows.slice() : [] };
}

function buildTableStep(input) {
  // v4.1.0 ②b: the source and rule the caller gives (the rule a copy: the step keeps it as it was).
  const base = { source: input.source === undefined ? "typed" : input.source, rule: input.rule === undefined || input.rule === null ? null : JSON.parse(JSON.stringify(input.rule)) };
  if (input.kind === "cells") {
    if (!Array.isArray(input.cells)) return null;
    const cells = [];
    // A cell given twice keeps its first change: the cells kept are looked up in a Set (index, NUL, field), not by
    // scanning the cells (v4.1.0 ②b: the scan made a step of N cells N² comparisons; left from v4.0.0).
    const kept = new Set();
    for (const { index, field, value } of input.cells) {
      if (!Number.isInteger(index) || index < 0 || index >= state.baseRows.length || !state.fields.includes(field)) return null;
      if (state.droppedFields.has(field)) return null;
      const before = hasCellEdit(index, field) ? state.cellEdits.get(index)[field] : undefined;
      const original = state.baseRows[index][field];
      const text = value === undefined || value === null ? undefined : String(value);
      // The imported text again is no change kept, but for a formula error cell (its text is the error's).
      const after = text === undefined || (text === String(original ?? "") && !hasSourceFormulaError(index, field)) ? undefined : text;
      if (before === after) continue;
      const key = index + "\u0000" + field;
      if (kept.has(key)) continue;
      kept.add(key);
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
  holdTableChanges();
  state.editPosition -= 1;
  const step = state.editSteps[state.editPosition];
  finishTableStep(applyStepToEdits(step, false), describeStepCause("undo", step));
  return true;
}

function redoTableStep() {
  if (state.editPosition >= state.editSteps.length || !ensureFieldConfigurationApplied(DRAFT_ACTION_EDIT)) return false;
  holdTableChanges();
  state.editPosition += 1;
  const step = state.editSteps[state.editPosition - 1];
  finishTableStep(applyStepToEdits(step, true), describeStepCause("redo", step));
  return true;
}

// One step forward or back on cellEdits / deletedRows / droppedFields; returns the rows and the
// columns it touched.
function applyStepToEdits(step, forward) {
  const rows = new Set();
  const fields = new Set();
  if (step.kind === "cells") {
    // One copy of a row's changed cells a step, changed cell by cell and put back at the end (v4.1.0 ②b: a
    // copy a cell made a row of k changed cells k² work; left from v4.0.0). The copy is a new object: an
    // entry of state.cellEdits is replaced, never changed (the waiting changes keep the old one, R2).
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
  } else if (step.kind === "deleteRows" || step.kind === "restoreRows") {
    const deleting = (step.kind === "deleteRows") === forward;
    step.rows.forEach((index) => {
      if (deleting) state.deletedRows.add(index);
      else state.deletedRows.delete(index);
      // ②a (D3 乙): the row reads blank (or back) for the checks: the row and every column again.
      rows.add(index);
    });
    state.fields.forEach((field) => fields.add(field));
  } else {
    const dropping = (step.kind === "dropField") === forward;
    if (dropping) state.droppedFields.add(step.field);
    else state.droppedFields.delete(step.field);
    fields.add(step.field);
  }
  return { rows, fields };
}

// After a step, an undo or a redo: the version, then the sixth refresh path (v4.0.0 ②b); while changes
// wait (⑦), only what they touched is kept, and only the 数据 module is drawn again. When nothing
// differs from the last check any more (back at its steps, R33 ⑥, or a cell typed back), nothing waits:
// the steps now count as checked.
function finishTableStep(touched, cause = null) {
  state.dataVersion += 1;
  // v4.1.0 ⑤: the rows chosen by their numbers were of the table before.
  state.dataRowPick = null;
  touched.fields.forEach((field) => state.columnVersions.set(field, (state.columnVersions.get(field) || 0) + 1));
  // The sentence after a check is about the changes before this one.
  setDataRecheckMessage("");
  const pending = state.recheckPending;
  if (!pending) {
    recheckEditedTable(touched.rows, touched.fields, cause);
    return;
  }
  touched.rows.forEach((index) => pending.rows.add(index));
  touched.fields.forEach((field) => pending.fields.add(field));
  if (!countWaitingChanges()) {
    state.checkedSteps = listEffectiveStepIds();
    state.recheckPending = null;
    state.recheckRunning = null;
    // v4.1.0 ⑨: no check comes, but the steps are others, and a language switch while the changes waited
    // drew the numbers of then: 已处理 and the export page say those of now (the sidebar's 改动 goes with the bar).
    renderCheckupHandled(state.checkupSummary);
    updateExportButtons();
  }
  // The line over the table was about the last change checked.
  state.dataEditNotice = null;
  renderDataEditNotice();
  renderDataArea();
  renderDataJump();
  renderDataRecheck();
}

// v4.0.0 ⑦ (spec 5.7): a table of more than this many cells (rows × columns) keeps its changes waiting.
const EDIT_BATCH_CELLS = 200000;

function shouldBatchEdits() {
  return state.baseRows.length * state.fields.length > EDIT_BATCH_CELLS;
}

// Before a step, an undo or a redo: on a large table the first change that waits takes copies of the
// deleted rows and the removed columns of the last check. rows / fields: what the waiting changes
// touched, for the check; view: the edited table drawn from them (getWaitingRows()).
function holdTableChanges() {
  if (state.recheckPending || !shouldBatchEdits()) return;
  state.recheckPending = {
    rows: new Set(),
    fields: new Set(),
    deleted: new Set(state.deletedRows),
    dropped: new Set(state.droppedFields),
    // v4.1.0 ②a (spec 6.5): the changed cells of the last check (an entry is replaced, never changed in
    // place, so a shallow copy keeps them), for the cells as the user saw them then.
    edits: new Map(state.cellEdits),
    // ⑨: the changes by kind at the last check (the checkup and the report say those while changes wait).
    changes: describeTableChanges(),
    view: null
  };
}

// The edited table while changes wait: state.rows with the rows the waiting changes touched made again
// (once a version).
function getWaitingRows() {
  const pending = state.recheckPending;
  if (pending.view && pending.view.version === state.dataVersion) return pending.view.rows;
  const rows = state.rows.slice();
  pending.rows.forEach((index) => { rows[index] = buildEditedRow(index); });
  pending.view = { version: state.dataVersion, rows };
  return rows;
}

// The places that differ from the last check (the strip's N; D8 ⑦ 1): the cells whose value now is not
// the value then (a formula error cell typed over with its own text differs too: it is no error now),
// the rows deleted or restored, the columns removed or restored since. v4.1.0 ②a (spec 6.5): the cells
// as the user sees them, then and now (changed: the change; else the import), not state.rows (a deleted
// row is blank there); a row deleted or restored counts once, not by its cells.
function countWaitingChanges() {
  const pending = state.recheckPending;
  if (!pending) return 0;
  let count = 0;
  pending.rows.forEach((index) => {
    const then = pending.edits.get(index);
    const now = state.cellEdits.get(index);
    if (then === now) return;
    const base = state.baseRows[index];
    state.fields.forEach((field) => {
      const wasEdited = Boolean(then) && Object.prototype.hasOwnProperty.call(then, field);
      const isEdited = Boolean(now) && Object.prototype.hasOwnProperty.call(now, field);
      const was = wasEdited ? then[field] : base[field];
      const is = isEdited ? now[field] : base[field];
      if (was !== is || (hasSourceFormulaError(index, field) && wasEdited !== isEdited)) count += 1;
    });
  });
  const apart = (a, b) => [...a].filter((item) => !b.has(item)).length + [...b].filter((item) => !a.has(item)).length;
  return count + apart(state.deletedRows, pending.deleted) + apart(state.droppedFields, pending.dropped);
}

// 重新体检: steps 1–9 of the sixth refresh path once, over what the waiting changes touched (no cause: the
// line over the table says what v4.0.0 said).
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

// R33 ②④⑧: an action that reads the results (leaving the 数据 module, 不计入分析, 按空值处理, a column
// draft, 应用筛选, the exports) while changes wait checks them first by itself, and this press is not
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
    const line = getSourceRowNumber(state.baseRows[index]);
    if (line !== null && line !== undefined) editedLines.add(line);
  });
  return state.baseParseWarnings.filter((warning) => warning.row === null || warning.row === undefined || !editedLines.has(warning.row));
}

// v4.0.0 ②b: the sixth refresh path, after a step, an undo or a redo. Its order is the contract
// (spec, section 4): the stamp comes before anything reads the counted rows; the whole-file statistics
// are built once; the filters stay. rowsTouched: the rows whose cells changed; fieldsTouched: the
// columns changed, removed or restored.
// cause: describeStepCause() of the step, undo or redo, or null (重新体检).
function recheckEditedTable(rowsTouched, fieldsTouched, cause = null) {
  // ②c: the columns the filter selects offer before this change (they are made again when these change).
  const filterChoicesBefore = listFilterFieldChoices();
  // ③: how each column touched was read before, for the line over the 数据 table.
  const typesBefore = new Map([...fieldsTouched].map((field) => [field, getFieldProfile(field)?.typeKey]));
  const droppedBefore = new Set(getAppliedDroppedFields());
  // The rows left out by kind before this change, for D2.
  const excludedBefore = state.exclusionSourceRows === state.rows
    ? { suspectedTotal: new Set(state.excludedRows.suspectedTotal), duplicateRows: new Set(state.excludedRows.duplicateRows) }
    : { suspectedTotal: new Set(), duplicateRows: new Set() };
  // 1. The steps checked; a new array with new objects for the rows touched only; the reading warnings.
  state.checkedSteps = listEffectiveStepIds();
  state.recheckPending = null;
  state.recheckRunning = null;
  replaceEditedRows(rowsTouched);
  state.parseWarnings = listEditedParseWarnings();
  // 2. Stamped at once: the left-out rows are those of this array from here on.
  state.exclusionSourceRows = state.rows;
  // 3. The columns touched: their scans, their profiles (a manual type and the blanks confirmed stay; a
  // removed column is "ignore"; a date column keeps the order it had at import, D4), the blanks.
  fieldsTouched.forEach((field) => {
    ["dateStyles", "writings", "dateStyleRows", "lookAlikeRows", "placeholderCells"].forEach((name) => state.formatScans[name].delete(field));
    rebuildConfirmedFieldProfile(field);
  });
  state.totalMissing = sumCountedMissing(state.profiles);
  // 4. Whole rows: the repeated rows (without the deleted ones), the total labels, the formula errors.
  refreshRowScans();
  state.repeatedRowSource = null;
  state.qualityLayerCache = null;
  // 5. The quality results of the profiles; the rows left out are what the user asked for and still a
  // candidate (R1), set once for both kinds.
  rebuildQualityFromProfiles(() => {
    state.excludedRows = { suspectedTotal: listRememberedExclusions("suspectedTotal"), duplicateRows: listRememberedExclusions("duplicateRows") };
    rebuildIncludedRows();
    return null;
  });
  // D2: rows the user had left out that are left out again by this change.
  const again = {};
  ["suspectedTotal", "duplicateRows"].forEach((kind) => {
    const rows = state.excludedRows[kind].filter((index) => !excludedBefore[kind].has(index));
    if (rows.length) again[kind] = rows;
  });
  // ②a (spec 6.7, U5): an undo or a redo only goes back; the rows stay left out as asked, unsaid.
  const undoing = Boolean(cause) && (cause.how === "undo" || cause.how === "redo");
  state.excludedAgain = Object.keys(again).length && !undoing ? again : null;
  // ③ (spec 5.3): the line over the 数据 table says what this change did, and only this one: the
  // columns read another way now (not one removed or brought back), the rows left out again (D2).
  const readings = [...fieldsTouched]
    .filter((field) => !droppedBefore.has(field) && !state.droppedFields.has(field) && getFieldProfile(field)?.typeKey !== typesBefore.get(field))
    .map((field) => ({ field, typeKey: getFieldProfile(field).typeKey }));
  // ②a (spec 6.6): after deleting or restoring rows (or undoing or redoing that) the readings say so first.
  const rowsCause = cause && (cause.kind === "deleteRows" || cause.kind === "restoreRows") ? cause : null;
  state.dataEditNotice = readings.length || state.excludedAgain ? { readings, again: Boolean(state.excludedAgain), counted: null, cause: rowsCause } : null;
  clearDataExportStatus();
  // 6. The filters again over the counted rows; a condition whose column has another type now goes.
  const droppedFilters = dropFiltersOfOtherTypes();
  const included = refilterIncludedRows();
  const valuesGone = listCategoryFilterValuesGone();
  // 7. The whole file's statistics once, the quality layer, the checkup.
  state.qualitySortedNumbers = new WeakMap();
  state.qualityNumericStats = buildNumericStats(state.rows, state.qualitySortedNumbers);
  refreshQualityLayer();
  refreshCheckupSummary();
  // 8. The filter panel, the statistics and the charts; the chart selects kept (R25).
  refreshFilterPanelAfterChange(filterChoicesBefore);
  // populateControls() picks the default chart column from state.categoryStats, so they come first.
  state.categoryStats = buildCategoryStats(getAnalysisRows());
  const chosen = saveChartSelections();
  populateControls({ keepChartSelections: true, rowsWithData: included });
  restoreChartSelections(chosen);
  refreshFilteredAnalysis();
  const activeCount = [state.filters.category, state.filters.numeric, state.filters.date].filter(Boolean).length;
  const keptCount = state.filteredRows.length;
  const excludedCount = countExcludedRows();
  // Spec 3.8: a condition that went, and the chosen values no row has now, are said after the filters' state.
  const said = droppedFilters.length || valuesGone;
  setFilterMessage(() => [
    activeCount ? formatFiltersApplied(activeCount, keptCount, included.length - keptCount) : formatNoFilterMessage(included.length, excludedCount),
    ...droppedFilters.map(formatFilterDropped),
    ...(valuesGone ? [formatCategoryFilterValuesGone(valuesGone.field, valuesGone.values)] : [])
  ].join(" "), (activeCount && !keptCount) || said ? "warning" : "");
  // 9. Drawn again: the field table, the bar, the 数据 module, the quality page on its page, the sidebar.
  state.lastExclusion = null;
  setExclusionMessage("suspectedTotal", "");
  setExclusionMessage("duplicateRows", "");
  renderSchema();
  // ③ (R31): the bar stays at its cell, or the first place after it.
  refreshDataJump();
  renderDataArea();
  state.problemViewKeepPage = true;
  try {
    renderQuality();
  } finally {
    state.problemViewKeepPage = false;
  }
  renderDataJump();
  renderDataRecheck();
  renderSidebar();
  updateFieldConfigActions();
  showExcludedAgain();
}

// What the user asked to leave out of a kind and is still a candidate now (R1, R32).
function listRememberedExclusions(kind) {
  const candidates = new Set(listExclusionCandidates(kind));
  return [...state.userExcluded[kind]].filter((index) => candidates.has(index)).sort((a, b) => a - b);
}

// A filter condition stays while its column has the type it filters by (spec 3.8). Returns the conditions
// that went: { field, typeKey (now), removed (the column was removed) }. One that went never comes back (R24).
function dropFiltersOfOtherTypes() {
  const filters = { ...state.filters };
  const dropped = [];
  ["category", "numeric", "date"].forEach((kind) => {
    if (!filters[kind]) return;
    const profile = state.profiles.find((item) => item.field === filters[kind].field);
    if (profile && profile.typeKey === kind) return;
    dropped.push({ field: filters[kind].field, typeKey: profile ? profile.typeKey : "", removed: isFieldDropped(filters[kind].field) });
    filters[kind] = null;
  });
  if (dropped.length) state.filters = filters;
  return dropped;
}

// “「金额」现在按数字读了，按它的筛选已去掉。”
function formatFilterDropped({ field, typeKey, removed }) {
  if (removed) return L(`「${field}」这一列已去掉，按它的筛选也去掉了。`, `“${field}” was removed, and its filter with it.`);
  if (typeKey === "numeric") return L(`「${field}」现在按数字读了，按它的筛选已去掉。`, `“${field}” is now read as numbers; its filter is removed.`);
  if (typeKey === "date") return L(`「${field}」现在按日期读了，按它的筛选已去掉。`, `“${field}” is now read as dates; its filter is removed.`);
  if (typeKey === "category") return L(`「${field}」现在按文字读了，按它的筛选已去掉。`, `“${field}” is now read as text; its filter is removed.`);
  if (typeKey === "id") return L(`「${field}」现在是 ID 列了，按它的筛选已去掉。`, `“${field}” is now an ID column; its filter is removed.`);
  return L(`「${field}」现在不参与分析了，按它的筛选已去掉。`, `“${field}” is no longer analyzed; its filter is removed.`);
}

// The values of the category filter that no counted row has now (the condition stays), or null.
function listCategoryFilterValuesGone() {
  const filter = state.filters.category;
  if (!filter) return null;
  const present = new Set(getCategoryFilterOptions(filter.field).map((option) => option.value));
  const values = filter.values.filter((value) => !present.has(value));
  return values.length ? { field: filter.field, values } : null;
}

// “「城市」里已经没有「广州」。”
function formatCategoryFilterValuesGone(field, values) {
  const label = (value) => value || Lpick(BLANK_GROUP_LABEL);
  return L(
    `「${field}」里已经没有${values.map((value) => `「${label(value)}」`).join("")}。`,
    `“${field}” no longer has ${values.map((value) => `“${label(value)}”`).join(", ")}.`
  );
}

// The filter panel after a change (spec 3.8). When the columns the selects offer changed, the three are
// made again and keep each chosen column that is still offered (its draft too); a column no longer
// offered goes back to none. Then the options and ranges follow the counted rows (a number or date
// column without an applied condition takes the new range in its inputs, as after leaving rows out),
// and the draft of a column with an applied condition follows that condition.
function refreshFilterPanelAfterChange(choicesBefore) {
  const choices = listFilterFieldChoices();
  if (JSON.stringify(choices) !== JSON.stringify(choicesBefore)) {
    const chosen = { category: dom.categoryFilterField.value, numeric: dom.numericFilterField.value, date: dom.dateFilterField.value };
    writeFilterFieldSelects(choices);
    const kept = (kind) => Boolean(chosen[kind]) && choices[kind].includes(chosen[kind]);
    dom.categoryFilterField.value = kept("category") ? chosen.category : "";
    dom.numericFilterField.value = kept("numeric") ? chosen.numeric : "";
    dom.dateFilterField.value = kept("date") ? chosen.date : "";
    if (!kept("category")) updateCategoryFilterField();
    if (!kept("numeric")) updateNumericFilterField();
    if (!kept("date")) updateDateFilterField();
  }
  refreshFilterPanelForIncludedRows();
  const { category, numeric, date } = state.filters;
  if (category && dom.categoryFilterField.value === category.field) {
    const applied = new Set(category.values);
    state.categoryFilterDraftValues = new Set(state.categoryFilterOptions.map((option) => option.value).filter((value) => applied.has(value)));
    renderCategoryFilterValues();
  }
  if (numeric && dom.numericFilterField.value === numeric.field) {
    dom.numericFilterMin.value = String(numeric.min);
    dom.numericFilterMax.value = String(numeric.max);
  }
  if (date && dom.dateFilterField.value === date.field) {
    dom.dateFilterStart.value = date.start;
    dom.dateFilterEnd.value = date.end;
  }
}

// D2 / D5: the sentence of the rows left out again, in each kind's message of the quality page, with
// 仍要计入 next to the kind's button (renderQuality() draws it from state.excludedAgain).
function showExcludedAgain() {
  const again = state.excludedAgain;
  ["suspectedTotal", "duplicateRows"].forEach((kind) => {
    const rows = again && again[kind];
    if (!rows) return;
    const lines = rows.map((index) => getSourceRowNumber(state.rows[index]));
    setExclusionMessage(kind, () => formatExcludedAgain(kind, lines), "warning");
  });
}

// 仍要计入 (D5): the rows of a kind left out again are no longer asked for; the fifth refresh path,
// not a step. Refused while column drafts wait, as 不计入分析 is.
function countExcludedAgainAnyway(kind, setMessage = (message, tone) => setExclusionMessage(kind, message, tone)) {
  const left = new Set(state.exclusionSourceRows === state.rows ? state.excludedRows[kind] : []);
  const rows = ((state.excludedAgain && state.excludedAgain[kind]) || []).filter((index) => left.has(index));
  if (!rows.length) return false;
  if (hasFieldConfigDraftChanges()) {
    setMessage(() => Lpick(EXCLUSION_DRAFT_REFUSAL), "warning");
    return false;
  }
  rows.forEach((index) => state.userExcluded[kind].delete(index));
  const rest = { ...state.excludedAgain };
  delete rest[kind];
  state.excludedAgain = Object.keys(rest).length ? rest : null;
  const countedBefore = getIncludedRows().length;
  state.excludedRows = { ...state.excludedRows, [kind]: listRememberedExclusions(kind) };
  rebuildIncludedRows();
  const exclusion = { kind, on: false, rows: rows.length, changed: rows.length, before: countedBefore, after: getIncludedRows().length };
  state.lastExclusion = exclusion;
  // ③: the line over the 数据 table says so too (the rows of the other kind left out again stay on it).
  state.dataEditNotice = { readings: state.dataEditNotice ? state.dataEditNotice.readings : [], again: Boolean(state.excludedAgain), counted: { kind, rows: rows.length, before: countedBefore, after: exclusion.after }, cause: state.dataEditNotice ? state.dataEditNotice.cause : null };
  refreshAfterExclusion();
  setMessage(() => formatExclusionMessage(exclusion), "success");
  return true;
}

// D2: “第 40 行又和别的行重复，你之前选了不计入，所以没有计入分析。” lines: the file rows (null when unknown).
function formatExcludedAgain(kind, lines) {
  const named = formatExclusionLines(lines);
  const subject = named ? `${named.charAt(0).toUpperCase()}${named.slice(1)}` : enCount(lines.length, "row", "rows");
  const one = lines.length === 1;
  if (kind === "duplicateRows") {
    return L(
      `${named || `有 ${formatInteger(lines.length)} 行`}又和别的行重复，你之前选了不计入，所以没有计入分析。`,
      one
        ? `${subject} is a duplicate of another row again; you chose to leave it out before, so it is not counted in the analysis.`
        : `${subject} are duplicates of other rows again; you chose to leave them out before, so they are not counted in the analysis.`
    );
  }
  return L(
    `${named || `有 ${formatInteger(lines.length)} 行`}又被认作疑似合计行，你之前选了不计入，所以没有计入分析。`,
    one
      ? `${subject} looks like a total row again; you chose to leave it out before, so it is not counted in the analysis.`
      : `${subject} look like total rows again; you chose to leave them out before, so they are not counted in the analysis.`
  );
}

// v4.0.0 (spec 3.3): a removed column, as the checks read it (the copy of the last check while changes wait).
function isFieldDropped(field) {
  return getAppliedDroppedFields().has(field);
}

// The blanks of every column but the removed ones.
function sumCountedMissing(profiles) {
  return profiles.reduce((sum, profile) => sum + (isFieldDropped(profile.field) ? 0 : profile.missingCount), 0);
}

// A removed column reads as "ignore" wherever its type is set (its profile, 恢复自动识别); no manual type
// is written for it (contract 17), and its draft follows so nothing waits to be applied.
function applyDroppedFieldType(profile) {
  if (!isFieldDropped(profile.field)) return;
  profile.typeKey = "ignore";
  profile.type = FIELD_TYPE_LABELS.ignore[0];
  profile.conversionFailureCount = 0;
  profile.conversionFailureSamples = [];
  state.fieldTypeDrafts[profile.field] = "ignore";
}

function replaceEditedRows(rowsTouched) {
  if (!rowsTouched.size) return;
  const rows = state.rows.slice();
  rowsTouched.forEach((index) => { rows[index] = buildCheckedRow(index); });
  state.rows = rows;
}

// The deleted rows and the removed columns the checks read: the live ones (v4.0.0 ⑦ reads the copies
// of the last check while changes wait).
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

// The only reader of the edited table for the 数据 module, the exports and the change list. ②a: its rows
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
