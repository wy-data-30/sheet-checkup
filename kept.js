// 不用改：用户说过“不用改”的地方。只记是哪一处和它当时的内容，不改表、不改类型、不进撤销。
// 留着的合计行在表里、导出里都有，统计和检查不算它。界面在 app/checkup.js 和 app/data-jump.js。

// The kinds whose place is a cell. The other kinds' place is a whole row.
const KEPT_CELL_KINDS = new Set(["formulaError", "conversion", "cutNumber", "placeholder", "dateStyle", "lookAlike"]);

// state.keptPlaces: kind → field (null for whole rows) → row index → the content the place had when it was kept:
// one text, or a Set of texts when it was kept with several. A record counts only while the place still has that
// content; another content leaves it there, so undoing the change makes it count again.
// state.keptTotals: the total rows kept now (indexes, in order), made from the records on every refresh path.
// state.keptFound: what the last checkup left out as kept, see createKeptReader().
function resetKeptState() {
  state.keptPlaces = new Map();
  state.keptTotals = [];
  state.keptFound = null;
}

// What a place is compared by; null, which no record has, of a row that is not there any more (an added row undone).
function readKeptContent(kind, index, field) {
  const row = state.rows[index];
  if (!row) return null;
  switch (kind) {
    case "formulaError": return String(state.sourceFormulaErrors.get(row)?.[field] ?? "");
    case "duplicateRows": return buildExactRowKey(row, state.fields);
    case "suspectedTotal": return state.fields.map((name) => totalRowLabel(row[name])).find(Boolean) || "";
    // A row changed since has no reading issue any more.
    case "parseWarnings": return "";
    default: return String(row[field] ?? "");
  }
}

function hasKeptContent(kept, content) {
  return kept instanceof Set ? kept.has(content) : kept === content;
}

function getKeptRecords(kind, field = null) {
  return state.keptPlaces.get(kind)?.get(field) || null;
}

// Whether one place is kept now (field null: a whole row), as the last checkup has it.
function isPlaceKept(kind, index, field = null) {
  if (kind === "suspectedTotal") return state.keptTotals.includes(index);
  if (kind === "duplicateRows") return Boolean(state.keptFound?.groupRows.has(index));
  const kept = getKeptRecords(kind, field)?.get(index);
  return kept !== undefined && hasKeptContent(kept, readKeptContent(kind, index, field));
}

function addKeptRecord(kind, index, field, content) {
  if (!state.keptPlaces.has(kind)) state.keptPlaces.set(kind, new Map());
  const byField = state.keptPlaces.get(kind);
  if (!byField.has(field)) byField.set(field, new Map());
  const records = byField.get(field);
  const kept = records.get(index);
  if (kept === undefined) records.set(index, content);
  else if (kept instanceof Set) kept.add(content);
  else if (kept !== content) records.set(index, new Set([kept, content]));
}

// Whether something was taken out.
function removeKeptRecord(kind, index, field, content) {
  const records = getKeptRecords(kind, field);
  const kept = records?.get(index);
  if (kept === undefined || !hasKeptContent(kept, content)) return false;
  if (kept instanceof Set) kept.delete(content);
  if (!(kept instanceof Set) || !kept.size) records.delete(index);
  return true;
}

// The checkup asks this for every place it would count (buildCheckupSummary()) and it notes what it left out:
// places (kind → the row index of each), rows (every row with a kept place), groupRows (the rows of the kept groups), blankFields
// (the columns with kept spellings of blanks).
function createKeptReader() {
  const found = { places: Object.create(null), rows: new Set(), groupRows: new Set(), blankFields: new Set() };
  const note = (kind, index) => {
    (found.places[kind] ||= []).push(index);
    found.rows.add(index);
  };
  state.keptTotals.forEach((index) => note("suspectedTotal", index));
  const isKept = (kind, index, field) => {
    if (!KEPT_CELL_KINDS.has(kind) && kind !== "parseWarnings") return false;
    if (!isPlaceKept(kind, index, field)) return false;
    note(kind, index);
    if (kind === "placeholder") found.blankFields.add(field);
    return true;
  };
  // A group of repeated rows is quiet only when each of its counted rows was kept: one more copy, and it is
  // reported again. The rows of a group have the same content.
  const isGroupKept = (group) => {
    const records = getKeptRecords("duplicateRows");
    if (!records || !group.every((index) => records.has(index))) return false;
    const content = readKeptContent("duplicateRows", group[0]);
    if (!group.every((index) => hasKeptContent(records.get(index), content))) return false;
    group.forEach((index) => {
      note("duplicateRows", index);
      found.groupRows.add(index);
    });
    return true;
  };
  return { isKept, isGroupKept, found };
}

// How many places of a kind are kept now.
function countKeptPlaces(kind) {
  return state.keptFound?.places[kind]?.length || 0;
}

// The rows with a place of a kind kept now, each once, in order.
function listKeptRows(kind) {
  return [...new Set(state.keptFound?.places[kind] || [])].sort((a, b) => a - b);
}

// The kept total rows of the table as it is now, before the counted rows are made (rebuildIncludedRows()). Whether
// their numbers still add up does not matter, only that the row still has the total's label.
function refreshKeptTotals() {
  const records = getKeptRecords("suspectedTotal");
  const deleted = getAppliedDeletedRows();
  state.keptTotals = records
    ? [...records.keys()].filter((index) => !deleted.has(index) && hasKeptContent(records.get(index), readKeptContent("suspectedTotal", index))).sort((a, b) => a - b)
    : [];
}

// How many of the suspected totals the user kept.
function countKeptSuspectedTotals() {
  const kept = new Set(state.keptTotals);
  return state.suspectedTotals.filter((item) => kept.has(item.index)).length;
}

// [{ index, line, label }]: the kept total rows with the label as the row has it.
function listKeptTotalItems() {
  if (!state.keptTotals.length) return [];
  const labels = new Map(state.totalLabelRows.map((item) => [item.index, item.label]));
  return state.keptTotals.map((index) => ({ index, line: getSourceRowNumber(state.rows[index]), label: labels.get(index) || "" }));
}

// The places of a kind the checkup counts now, all or those among places; one row of a group of repeated rows
// stands for the whole group.
function listPlacesToKeep(kind, places) {
  const cells = state.checkupSummary?.kinds.find((item) => item.kind === kind)?.cells || [];
  if (kind === "duplicateRows") {
    const reported = new Set(cells.map(({ index }) => index));
    return expandRepeatedRows(places ? places.filter(({ index }) => reported.has(index)) : cells);
  }
  const asked = places ? new Set(places.map(({ index, field = null }) => JSON.stringify([index, field]))) : null;
  return asked ? cells.filter(({ index, field }) => asked.has(JSON.stringify([index, field]))) : cells;
}

// The places on a kind's card now: field (null for whole rows) → the row indexes.
function mapReportedPlaces(kind) {
  const places = new Map();
  (state.checkupSummary?.kinds.find((item) => item.kind === kind)?.cells || []).forEach(({ index, field }) => {
    if (!places.has(field)) places.set(field, new Set());
    places.get(field).add(index);
  });
  return places;
}

// What 一起改 on a card of this kind leaves alone: (index, field) → whether that cell, or with field null the whole
// row, is kept. null while nothing is. No cell of a kept total row is changed, whatever the kind; a cell kept on
// another card stays as well, unless the card of this kind reports it.
function createKeptCheck(kind) {
  if (!state.keptPlaces.size) return null;
  const totals = new Set(state.keptTotals);
  const reported = mapReportedPlaces(kind);
  const kinds = [...KEPT_CELL_KINDS];
  return (index, field) => {
    if (totals.has(index)) return true;
    if (field === null) return isPlaceKept("duplicateRows", index);
    return !reported.get(field)?.has(index) && kinds.some((other) => isPlaceKept(other, index, field));
  };
}

// Every row of the groups some rows are in.
function expandRepeatedRows(places) {
  const asked = new Set(places.map(({ index }) => index));
  return (state.duplicateRowGroups || []).filter((group) => group.some((index) => asked.has(index))).flat().map((index) => ({ index, field: null }));
}

// 不用改: the places of a kind on its card now (places null), or those given ([{ index, field }], field null for a
// whole row). Returns the places kept, each with the content recorded (for remindPlaces()), or null: nothing to keep, or
// changes waited and were only checked now.
function keepPlaces(kind, places = null) {
  if (!recheckBeforeAction()) return null;
  const kept = listPlacesToKeep(kind, places).map((place) => ({ ...place, content: readKeptContent(kind, place.index, place.field) }));
  if (!kept.length) return null;
  kept.forEach(({ index, field, content }) => addKeptRecord(kind, index, field, content));
  refreshAfterKeeping(kind);
  return kept;
}

// 重新提醒: everything of a kind, also what does not count now (places null), or the places given: those keepPlaces()
// returned with the content they had then, whatever they have now; a place without one, with the content it has now.
function remindPlaces(kind, places = null) {
  if (!recheckBeforeAction()) return false;
  let changed = false;
  if (!places) changed = state.keptPlaces.delete(kind);
  else {
    const now = places.filter(({ content }) => content === undefined);
    [...places.filter(({ content }) => content !== undefined), ...(kind === "duplicateRows" ? expandRepeatedRows(now) : now)].forEach(({ index, field = null, content = readKeptContent(kind, index, field) }) => {
      if (removeKeptRecord(kind, index, field, content)) changed = true;
    });
  }
  if (changed) refreshAfterKeeping(kind);
  return changed;
}

// The rows of the repeated values of an ID column (in order) and how many values, without the values whose rows are
// all in kept groups of repeated rows; null while there is none of those.
function listReportedIdRows(field) {
  const kept = state.keptFound?.groupRows;
  if (!kept || !kept.size) return null;
  const layer = getQualityLayer();
  const groups = (layer ? layer.idGroups.get(field) : state.idDuplicateKeep.get(field)?.duplicates) || [];
  const reported = groups.filter(([, indexes]) => !indexes.every((index) => kept.has(index)));
  return { values: reported.length, rows: reported.flatMap(([, indexes]) => indexes).sort((a, b) => a - b) };
}

// The columns that read as text only because of the common spellings kept there: Map field → "numeric" | "date", the
// type each would have with those spellings blank. Only columns detected as text that the user did not set.
function findKeptTextFields(places) {
  const asked = new Set(places.map(({ field }) => field));
  const types = new Map();
  state.fields.forEach((field) => {
    const profile = asked.has(field) ? getFieldProfile(field) : null;
    if (!profile || profile.typeKey !== "category" || profile.inferredTypeKey !== "category" || state.manualFieldTypes[field] || isFieldDropped(field)) return;
    const keys = new Set();
    getKeptRecords("placeholder", field)?.forEach((kept, index) => {
      const content = readKeptContent("placeholder", index, field);
      if (hasKeptContent(kept, content)) keys.add(placeholderKey(content));
    });
    const { inferredTypeKey } = readFieldWithBlanks(field, [...keys]);
    if (inferredTypeKey === "numeric" || inferredTypeKey === "date") types.set(field, inferredTypeKey);
  });
  return types;
}
