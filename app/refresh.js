// 刷新路径：导入提交 commitTabularData()、按空值处理、不计入分析、改类型后的重建。改数据那条在 edits.js。


// The format-consistency summaries: on import, field configuration and placeholder
// confirmations.
function refreshFormatConsistency() {
  state.dateStyles = buildDateStyleSummary(state.rows, state.profiles, (row) => state.sourceDateCells.get(row), getSourceRowNumber, state.formatScans);
  state.constantFields = buildConstantFieldSummary(state.profiles);
  state.lookAlikes = buildLookAlikeSummary(state.rows, state.profiles, state.formatScans);
}

// v4.0.0 ①b: the scans of whole rows (repeated rows, total labels, the formula error summary), from
// state.rows and state.fields. The import calls it once; the edited table (②b) calls it again. The
// formula errors are summed only when the import had any (state.sourceHasFormulaErrors).
function refreshRowScans() {
  const rows = state.rows;
  const fields = state.fields;
  const duplicateRowGroups = [];
  state.duplicateRows = countDuplicateRows(rows, fields, duplicateRowGroups);
  state.duplicateRowGroups = duplicateRowGroups;
  // v4.0.0 (D1): a deleted row is in no group; a group left with one row is none.
  const deleted = getAppliedDeletedRows();
  if (deleted.size) {
    state.duplicateRowGroups = duplicateRowGroups.map((group) => group.filter((index) => !deleted.has(index))).filter((group) => group.length > 1).sort((a, b) => a[0] - b[0]);
    state.duplicateRows = state.duplicateRowGroups.reduce((sum, group) => sum + group.length - 1, 0);
  }
  state.totalLabelRows = findTotalLabelRows(rows, fields);
  state.formulaErrors = state.sourceHasFormulaErrors ? buildFormulaErrorSummary(rows, fields, (row) => state.sourceFormulaErrors.get(row), getSourceRowNumber) : [];
}

// headerDetection is { headerRowNumber, skippedRows: [{ rowNumber, cells }] } from the
// importer when title rows were skipped above the header, otherwise null.
// rowNumbers[i] is the file row of rows[i]; null when the import could not tell.
// formulaErrors[i] is the { field: error text } of rows[i] or null; only Excel imports pass it.
// dateCells[i] is the { field: true } of the date cells of rows[i] or null; only Excel imports pass it.
function commitTabularData(fields, rows, sourceName, importId, parseWarnings = [], sheetName = "", numberFormatHints = null, headerDetection = null, rowNumbers = null, formulaErrors = null, dateCells = null) {
  if (!isCurrentImport(importId)) return;
  if (!fields.length || !rows.length) {
    showError(() => L("文件中没有可分析的数据。请确认数据包含表头和至少一行数据。", "The file has no data to analyze. Make sure it has a header row and at least one row of data."), importId);
    return;
  }
  if (fields.length > IMPORT_LIMITS.maxColumns || rows.length > IMPORT_LIMITS.maxRows) {
    showError(() => L(`数据超过 ${formatInteger(IMPORT_LIMITS.maxRows)} 行或 ${formatInteger(IMPORT_LIMITS.maxColumns)} 列限制，请拆分后重试。`, `The data is over the limit of ${formatInteger(IMPORT_LIMITS.maxRows)} rows or ${formatInteger(IMPORT_LIMITS.maxColumns)} columns; split it and try again.`), importId);
    return;
  }

  state.rows = rows;
  state.excludedRows = { suspectedTotal: [], duplicateRows: [] };
  state.exclusionSourceRows = rows;
  state.includedRows = rows;
  state.repeatedRowIndexes = null;
  state.repeatedRowSource = null;
  state.lastExclusion = null;
  setExclusionMessage("suspectedTotal", "");
  setExclusionMessage("duplicateRows", "");
  state.fields = fields;
  state.parseWarnings = parseWarnings;
  state.pendingExcel = null;
  state.sourceFileName = sourceName;
  state.sourceSheetName = sheetName;
  state.sourceType = sheetName ? "excel" : "csv";
  state.analysisCompletedAt = new Date();
  state.statisticsView = createStatisticsView();
  dom.sidebarSearch.value = "";
  state.dataPage = 1;
  clearDataGoTo();
  clearDataJump();
  state.problemView = null;
  state.problemViewOpener = null;
  // Source-file hints are replaced on every commit; only Excel imports pass them.
  state.numberFormatHints = Object.assign(Object.create(null), numberFormatHints);
  state.headerDetection = buildHeaderDetectionState(headerDetection);
  state.sourceRowNumbers = new WeakMap();
  if (Array.isArray(rowNumbers) && rowNumbers.length === rows.length) {
    rows.forEach((row, index) => state.sourceRowNumbers.set(row, rowNumbers[index]));
  }
  state.sourceFormulaErrors = new WeakMap();
  const hasFormulaErrors = Array.isArray(formulaErrors) && formulaErrors.length === rows.length;
  if (hasFormulaErrors) {
    rows.forEach((row, index) => {
      if (formulaErrors[index]) state.sourceFormulaErrors.set(row, formulaErrors[index]);
    });
  }
  state.formatScans = createFormatScans();
  state.sourceDateCells = new WeakMap();
  if (Array.isArray(dateCells) && dateCells.length === rows.length) {
    rows.forEach((row, index) => {
      if (dateCells[index]) state.sourceDateCells.set(row, dateCells[index]);
    });
  }
  state.placeholderConfirmations = Object.create(null);
  state.placeholderPreviews = new WeakMap();
  state.manualFieldTypes = Object.create(null);
  state.fieldTypeNotice = null;
  state.fieldTypeRun = null;
  state.profiles = fields.map((field) => buildColumnProfile(field, rows, state.numberFormatHints[field]));
  // v4.0.0: the rows as imported, for the editing layer (edits.js).
  initEditState(rows, parseWarnings, hasFormulaErrors, Array.isArray(dateCells) && dateCells.length === rows.length ? dateCells : null);
  refreshRowScans();
  state.idDuplicateRowIndexes = new Map();
  state.idDuplicateKeep = new Map();
  state.qualityLayer = null;
  state.idDuplicates = buildIdDuplicateSummary(rows, fields, state.profiles, getSourceRowNumber, state.placeholderConfirmations, state.idDuplicateRowIndexes, state.idDuplicateKeep);
  state.placeholders = buildPlaceholderSummary(rows, fields, state.profiles, state.placeholderConfirmations, getSourceRowNumber);
  state.numericLooking = buildNumericLookingSummary(state.profiles);
  const totalCheck = checkSuspectedTotals(rows, fields, state.profiles, getSourceRowNumber, state.totalLabelRows);
  state.suspectedTotals = totalCheck.totals;
  state.suspectedTotalLabelCount = totalCheck.labelRowCount;
  state.suspectedTotalLabelIndexes = totalCheck.labelIndexes;
  refreshFormatConsistency();
  state.totalMissing = sumCountedMissing(state.profiles);
  // Nothing is left out yet: the counted rows are the original rows, so one calculation serves both.
  // The two share one array; nothing may modify it in place.
  state.qualityNumericStats = buildNumericStats(state.rows);
  state.numericStats = state.qualityNumericStats;
  state.categoryStats = buildCategoryStats(state.rows);
  refreshCheckupSummary();

  const sourceDisplayName = sheetName ? `${sourceName} · ${sheetName}` : sourceName;
  // The sidebar's file name (v3.0.0). report.js names the report after state.sourceFileName and
  // reads this title only when that is empty. v3.2.1: a file with more than one worksheet shows the
  // file alone here; the worksheet has its own line below (renderSheetSwitches()).
  const sidebarSourceName = state.keptExcel ? sourceName : sourceDisplayName;
  dom.sourceName.textContent = sidebarSourceName;
  dom.sourceName.title = sidebarSourceName;
  dom.topbarFileName.textContent = sourceDisplayName;
  dom.topbarFileName.title = sourceDisplayName;
  dom.sheetSelectionPanel.classList.add("hidden");
  dom.results.classList.remove("hidden");
  // v3.2.0: the figures of the import message, not its sentence (buildImportStatus()). Warnings
  // without a line count in the total only.
  state.importStatus = {
    sourceDisplayName,
    warningCount: state.parseWarnings.length,
    affectedRows: new Set(state.parseWarnings.map((warning) => warning.row).filter((row) => row !== null)).size,
    headerDetection: state.headerDetection,
    suspectedTotals: state.suspectedTotals,
    formulaErrors: state.formulaErrors
  };
  showImportStatus(state.importStatus);
  state.returnModule = null;

  renderCheckup();
  // v4.1.0 ⑥: the table is a new one; a panel open on the old one goes (its state went with it).
  renderDataBatch();
  renderDataArea();
  renderSidebar();
  renderAnalysisScope();
  renderQuality();
  refreshStatistics();
  updateExportButtons();
  showResultsWorkspace();
}

// state.headerDetection from the importer's { headerRowNumber, skippedRows: [{ rowNumber,
// cells }] }, or null: each skipped row keeps a short preview of its cells.
function buildHeaderDetectionState(headerDetection) {
  return headerDetection
    ? {
      headerRowNumber: headerDetection.headerRowNumber,
      skippedRows: headerDetection.skippedRows.map((row) => ({
        rowNumber: row.rowNumber,
        preview: formatSkippedRowPreview(row.cells)
      }))
    }
    : null;
}

// File row of a row object from the current import, or null for rows that did not
// come through commitTabularData() or an import without row numbers.
function getSourceRowNumber(row) {
  return state.sourceRowNumbers.get(row) ?? null;
}

function setPlaceholderMessage(message, tone = "") {
  writeOneOffMessage(dom.placeholderMessage, "placeholder-message", message, tone);
}

// Pending common keys of fields that are not ignored: what "全部确认常见写法" covers.
// v3.4.1: the entries the quality page shows (a spelling only the left-out rows hold is not one).
function getPendingCommonPlaceholders() {
  return qualityOf("placeholders").filter((entry) => entry.tier === "common" && !entry.confirmed && !entry.fieldIgnored);
}

// Profile figures if keys were confirmed for field on top of its confirmed keys.
function previewPlaceholderConfirmation(field, keys) {
  const currentKeys = getConfirmedPlaceholderKeys(field);
  const nextKeys = [...currentKeys, ...keys.filter((key) => !currentKeys.includes(key))];
  const profile = getFieldProfile(field);
  // v3.4.1: worked out once per profile, type, confirmed keys, keys and manual type; renderQuality()
  // and the report ask again on every rebuild. The rows and the number format hint only change with
  // an import, which replaces state.placeholderPreviews. Callers only read what comes back.
  const manual = state.manualFieldTypes[field];
  const memoKey = JSON.stringify([profile.typeKey, nextKeys, manual || ""]);
  let memo = state.placeholderPreviews.get(profile);
  if (!memo || memo.confirmedKeys !== profile.confirmedKeys) {
    memo = { confirmedKeys: profile.confirmedKeys, results: new Map() };
    state.placeholderPreviews.set(profile, memo);
  }
  if (!memo.results.has(memoKey)) {
    memo.results.set(memoKey, estimateConfirmedProfile(profile, state.rows, currentKeys, nextKeys, state.numberFormatHints[field], manual, state.baseDateOrders[field] || ""));
  }
  const whole = memo.results.get(memoKey);
  const layer = getQualityLayer();
  if (!layer) return whole;
  // v3.4.1: the type from the whole file, the counts from the rows in analysis. Spellings never
  // convert, so the counted rows lose exactly their cells of these keys from the non-blank values.
  const counted = layer.profileByField.get(field);
  const removed = qualityOf("placeholders").filter((entry) => entry.field === field && !entry.confirmed && keys.includes(entry.key)).reduce((sum, entry) => sum + entry.count, 0);
  const nonMissing = counted.nonMissingCount - removed;
  const converted = { numeric: counted.numericCount, date: counted.dateCount }[whole.typeKey];
  return {
    ...whole,
    missingCount: layer.total - nonMissing,
    conversionFailureCount: converted === undefined ? 0 : nonMissing - converted
  };
}

// Fields whose type would change if every pending common key were confirmed.
function previewAllCommonPlaceholders() {
  const keysByField = new Map();
  getPendingCommonPlaceholders().forEach((entry) => keysByField.set(entry.field, [...(keysByField.get(entry.field) || []), entry.key]));
  return [...keysByField].flatMap(([field, keys]) => {
    const previousTypeKey = getFieldProfile(field).typeKey;
    const { typeKey } = previewPlaceholderConfirmation(field, keys);
    return typeKey === previousTypeKey ? [] : [{ field, typeKey, previousTypeKey }];
  });
}

// v3.1.0: the figures a placeholder message compares, before and after a confirmation or an
// undo: the field's missing count, values it cannot read, type, and whether its ID duplicates
// list the key.
function getPlaceholderFieldFigures(field, key) {
  const profile = getQualityProfile(field);
  return {
    missing: profile.missingCount,
    failures: profile.conversionFailureCount || 0,
    typeKey: profile.typeKey,
    listed: qualityOf("idDuplicates").some((item) => item.field === field && item.values.some((value) => placeholderKey(value.value) === key))
  };
}

function confirmPlaceholder(field, key) {
  const entry = qualityOf("placeholders").find((item) => item.field === field && item.key === key && !item.confirmed && !item.fieldIgnored);
  const keysByField = Object.create(null);
  if (!entry) return updatePlaceholderConfirmations(keysByField, "");
  keysByField[field] = [...getConfirmedPlaceholderKeys(field), key];
  const before = getPlaceholderFieldFigures(field, key);
  return updatePlaceholderConfirmations(keysByField, () => formatPlaceholderConfirmMessage({
    field, key, count: entry.count, before, after: getPlaceholderFieldFigures(field, key),
    rowCount: getIncludedRows().length, rowsLeftOut: getIncludedRows().length < state.rows.length
  }));
}

function undoPlaceholderConfirmation(field, key) {
  const keys = getConfirmedPlaceholderKeys(field);
  const keysByField = Object.create(null);
  if (!keys.includes(key)) return updatePlaceholderConfirmations(keysByField, "");
  keysByField[field] = keys.filter((item) => item !== key);
  const entry = qualityOf("placeholders").find((item) => item.field === field && item.key === key);
  // v3.4.1: a spelling only the left-out rows hold: the figures of the rows in analysis stay.
  if (entry && entry.confirmed && !entry.count && getQualityLayer()) {
    return updatePlaceholderConfirmations(keysByField, () => formatPlaceholderUndoOnlyExcluded(field, key));
  }
  const before = getPlaceholderFieldFigures(field, key);
  return updatePlaceholderConfirmations(keysByField, () => formatPlaceholderUndoMessage({
    field, key, count: entry ? entry.count : 0, before, after: getPlaceholderFieldFigures(field, key),
    rowCount: getIncludedRows().length, rowsLeftOut: getIncludedRows().length < state.rows.length,
    ignored: before.typeKey === "ignore"
  }));
}

// v4.1.0 ③ (V3): only the quality page confirms them all (the card's 按空值处理 that passed options went).
function confirmAllCommonPlaceholders() {
  const entries = getPendingCommonPlaceholders();
  const keysByField = Object.create(null);
  entries.forEach((entry) => {
    keysByField[entry.field] ??= [...getConfirmedPlaceholderKeys(entry.field)];
    keysByField[entry.field].push(entry.key);
  });
  const typesBefore = Object.fromEntries(entries.map((entry) => [entry.field, getFieldProfile(entry.field).typeKey]));
  return updatePlaceholderConfirmations(keysByField, () => {
    // Fields whose type changed first, as the confirm-all note names them first.
    const changed = (entry) => getFieldProfile(entry.field).typeKey !== typesBefore[entry.field];
    const ordered = [...entries.filter(changed), ...entries.filter((entry) => !changed(entry))];
    const typeChanges = [...new Set(ordered.filter(changed).map((entry) => entry.field))]
      .map((field) => ({ field, typeKey: getFieldProfile(field).typeKey, previousTypeKey: typesBefore[field] }));
    return formatAllPlaceholdersMessage(ordered, typeChanges, getIncludedRows().length, getIncludedRows().length < state.rows.length);
  });
}

// The fourth refresh path. keysByField replaces the confirmed keys of each listed
// field. message is a text, or
// a function that writes it once the analysis is rebuilt (v3.1.0: it compares the counts).
// v3.4.0 R9: setMessage writes the outcome (#placeholderMessage by default, the
// first screen's toast when the checkup calls), and focus says whether #placeholderMessage takes the
// focus (not from the first screen: it is in a hidden module).
function updatePlaceholderConfirmations(keysByField, message, { setMessage = setPlaceholderMessage, focus = true } = {}) {
  if (!recheckBeforeAction()) return false;
  if (!state.rows.length) return false;
  const fields = Object.keys(keysByField).filter((field) => getFieldProfile(field));
  if (!fields.length) return false;
  const confirmations = Object.assign(Object.create(null), state.placeholderConfirmations);
  fields.forEach((field) => {
    if (keysByField[field].length) confirmations[field] = keysByField[field];
    else delete confirmations[field];
  });
  state.placeholderConfirmations = confirmations;
  fields.forEach(rebuildConfirmedFieldProfile);
  state.totalMissing = sumCountedMissing(state.profiles);
  rebuildAnalysisFromProfiles(message, setMessage);
  if (focus) dom.placeholderMessage.focus();
  return true;
}

// Re-profiles a field with its confirmed keys. A manual type stays; any other field
// takes the new automatic type.
function rebuildConfirmedFieldProfile(field) {
  const index = state.profiles.findIndex((profile) => profile.field === field);
  // v4.0.0 (D4): a date column of the import keeps its order.
  const profile = buildColumnProfile(field, state.rows, state.numberFormatHints[field], getConfirmedPlaceholderKeys(field), state.baseDateOrders[field] || "");
  const manualTypeKey = state.manualFieldTypes[field];
  if (manualTypeKey) {
    profile.typeKey = manualTypeKey;
    profile.type = FIELD_TYPE_LABELS[manualTypeKey][0];
    profile.conversionFailureCount = profile.conversionFailuresByType[manualTypeKey] || 0;
    profile.conversionFailureSamples = [...(profile.conversionFailureSamplesByType[manualTypeKey] || [])];
  }
  applyDroppedFieldType(profile);
  state.profiles[index] = profile;
}

// The rows counted in the analysis (contract 2): state.baseRows (as imported) -> state.rows (the
// checked table) -> getIncludedRows(). Rows left out of another data set never count
// (exclusionSourceRows).
function getIncludedRows() {
  return state.exclusionSourceRows === state.rows && Array.isArray(state.includedRows)
    ? state.includedRows
    : state.rows;
}

// Every left-out row of the current rows, both kinds together (a row of both counts once).
// v4.0.0: the deleted rows too (spec 3.2), as the checks read them; they are left out of every
// calculation like the rows left out of the analysis.
function getExcludedIndexSet() {
  if (state.exclusionSourceRows !== state.rows) return new Set();
  const deleted = getAppliedDeletedRows();
  return new Set([...state.excludedRows.suspectedTotal, ...state.excludedRows.duplicateRows, ...deleted]);
}

// The rows left out of the analysis, without the deleted ones (v4.0.0, spec 3.2: countDeletedRows()
// counts those; a row both deleted and left out is deleted).
function countExcludedRows() {
  return state.rows.length - getIncludedRows().length - countDeletedRows();
}

// state.includedRows from state.excludedRows: state.rows itself (the same array) when nothing
// is left out, so the default path keeps every array of v3.0.1.
function rebuildIncludedRows() {
  const excluded = getExcludedIndexSet();
  state.exclusionSourceRows = state.rows;
  state.includedRows = excluded.size ? state.rows.filter((row, index) => !excluded.has(index)) : state.rows;
}

// v4.2.0 (review R1): 写着合计或小计, the numbers not those of the rows above: the labelled rows of the last check that
// are no suspected totals, when a number column was checked. Read by the checkup's finding and listCountedTotalRows().
function listUnmatchedTotalRows() {
  if (!getQualityProfiles().some((profile) => profile.typeKey === "numeric")) return [];
  const suspected = new Set(state.suspectedTotals.map((item) => item.index));
  return (state.suspectedTotalLabelIndexes || []).filter((index) => !suspected.has(index)).sort((a, b) => a - b);
}

// v4.2.0 (review R1): the total rows still counted in the figures, the one list the statistics page, its cards and the
// report read: the suspected totals and the unmatched ones, without the rows left out and the deleted ones, in row
// order: [{ index, label (as the row has it), suspected }].
function listCountedTotalRows() {
  const unmatched = listUnmatchedTotalRows();
  if (!state.suspectedTotals.length && !unmatched.length) return [];
  const excluded = getExcludedIndexSet();
  const labels = new Map(state.totalLabelRows.map((item) => [item.index, item.label]));
  return [
    ...state.suspectedTotals.map(({ index, label }) => ({ index, label, suspected: true })),
    ...unmatched.map((index) => ({ index, label: labels.get(index) || "", suspected: false }))
  ].filter(({ index }) => !excluded.has(index) && !getAppliedDeletedRows().has(index)).sort((a, b) => a.index - b.index);
}

// v4.2.0 (review R1): the rows the user left out as totals that still say 合计, are not deleted and are counted now all
// the same, as their numbers are no longer those of the rows above (contract 25). Indexes, in row order.
function listTotalsCountedAgain() {
  const asked = state.userExcluded.suspectedTotal;
  if (!asked.size) return [];
  const excluded = getExcludedIndexSet();
  return state.totalLabelRows.map((item) => item.index).filter((index) => asked.has(index) && !excluded.has(index) && !getAppliedDeletedRows().has(index));
}

// The scope line of the checkup and the statistics, then the bar saying what the analysis contains.
function renderAnalysisScope() {
  updateAnalysisScope();
  renderAnalysisContainsNotes();
}

// v3.1.0: the rows in analysis that are still total rows (v4.2.0, review R1: listCountedTotalRows(); suspected:
// how many of them have the checkup's card) and, with a clean ID column, still extra repeated rows. Without
// left-out rows the repeated rows are state.duplicateRows, so an import builds no list; otherwise the list is made
// once and kept (listRepeatedRowIndexes()).
function countAnalysisContains() {
  const excluded = getExcludedIndexSet();
  const stillCounted = (indexes) => indexes.filter((index) => !excluded.has(index)).length;
  const totals = listCountedTotalRows();
  let duplicates = 0;
  if (state.duplicateRows && hasCleanIdField()) {
    duplicates = excluded.size ? stillCounted(listRepeatedRowIndexes()) : state.duplicateRows;
  }
  return { totals: totals.length, suspected: totals.filter((item) => item.suspected).length, duplicates };
}

function renderAnalysisContainsNotes() {
  const { totals, suspected, duplicates } = state.rows.length ? countAnalysisContains() : { totals: 0, suspected: 0, duplicates: 0 };
  const target = suspected ? "suspectedTotal" : totals ? "labelMismatch" : "duplicateRows";
  const text = formatAnalysisContainsNote(totals, duplicates);
  dom.statisticsContainsNote.innerHTML = text
    ? `${escapeHtml(text)} <button type="button" class="text-button" data-checkup-target="${target}">${escapeHtml(Lpick(GO_TO_CHECKUP_LABEL))}</button>`
    : "";
  dom.statisticsContainsNote.classList.toggle("hidden", !text);
}

// 去体检结果处理: the first screen, its card of the kind at the top, lit up as by the bar's segments, the focus on
// the card's action; the total rows without a card are a line of 其他发现 (v4.2.0, review R1). showModule() itself
// scrolls up and focuses the title, so this comes after it.
function handleAnalysisNoteClick(event) {
  const button = event.target.closest("button[data-checkup-target]");
  if (!button) return;
  showModule("overviewSection");
  if (button.dataset.checkupTarget === "labelMismatch") {
    const position = (state.checkupOthers || []).findIndex((finding) => finding.kind === "labelMismatch");
    const line = position < 0 ? null : dom.checkupOthersList.querySelector?.(`[data-checkup-finding="${position}"]`);
    if (!line) return;
    line.scrollIntoView({ block: "start" });
    flashCheckupCard(line);
    line.focus?.({ preventScroll: true });
    return;
  }
  const card = document.getElementById(`checkupCard-${button.dataset.checkupTarget}`);
  if (!card) return;
  card.scrollIntoView({ block: "start" });
  flashCheckupCard(card);
  card.querySelector?.("button[data-checkup-action]:not(.checkup-sample-line)")?.focus?.({ preventScroll: true });
}

// 当前分析范围 on the checkup (only while rows are left out or deleted) and the statistics.
function updateAnalysisScope() {
  if (!dom.globalFilterSummary) return;
  const excluded = countExcludedRows();
  const deleted = countDeletedRows();
  const summary = formatAnalysisScope(getIncludedRows().length, excluded, deleted);
  dom.globalFilterSummary.textContent = summary;
  dom.globalFilterStatus.classList.toggle("hidden", excluded === 0 && deleted === 0);
  dom.statisticsScope.textContent = excluded || deleted || !state.rows.length ? summary : formatCheckupRows(state.rows.length);
}

// The statistics of the rows in analysis and what shows them: after rows are left out or brought back
// (the fifth refresh path) and after a change of the data (the sixth).
function refreshAnalysis() {
  clearExportStatuses();
  state.analysisCompletedAt = null;
  updateExportButtons();
  const included = getIncludedRows();
  // As many rows as the original means the same rows in the same order: the whole-file statistics
  // apply, shared with state.qualityNumericStats; otherwise the quality layer's (the same rows).
  // Nothing may modify them in place.
  const layer = getQualityLayer();
  state.numericStats = included.length === state.rows.length
    ? state.qualityNumericStats
    : layer && layer.numericStats && included.length === layer.total ? layer.numericStats
      : buildNumericStats(included);
  state.categoryStats = buildCategoryStats(included);
  renderCheckup();
  renderAnalysisScope();
  refreshStatistics();
  state.analysisCompletedAt = new Date();
  updateExportButtons();
}

// v4.0.0 ②a: the quality results that follow the profiles, out of rebuildAnalysisFromProfiles(): the
// duplicate IDs, the placeholders, the text columns that look like numbers, the suspected totals, the
// rows left out (setExclusions, called once the totals are known; the rebuild passes
// intersectExcludedTotals, the edited table its own) and the format consistency. Returns what setExclusions returned. Draws nothing.
function rebuildQualityFromProfiles(setExclusions) {
  state.idDuplicateRowIndexes = new Map();
  state.idDuplicateKeep = new Map();
  state.idDuplicates = buildIdDuplicateSummary(state.rows, state.fields, state.profiles, getSourceRowNumber, state.placeholderConfirmations, state.idDuplicateRowIndexes, state.idDuplicateKeep);
  state.placeholders = buildPlaceholderSummary(state.rows, state.fields, state.profiles, state.placeholderConfirmations, getSourceRowNumber);
  state.numericLooking = buildNumericLookingSummary(state.profiles);
  const totalCheck = checkSuspectedTotals(state.rows, state.fields, state.profiles, getSourceRowNumber, state.totalLabelRows, getAppliedDeletedRows());
  state.suspectedTotals = totalCheck.totals;
  state.suspectedTotalLabelCount = totalCheck.labelRowCount;
  state.suspectedTotalLabelIndexes = totalCheck.labelIndexes;
  const exclusionChanges = setExclusions();
  refreshFormatConsistency();
  return exclusionChanges;
}

// The third refresh path: a type changed (changeFieldType()) or blanks confirmed. setMessage shows message, a
// text or a function called once everything is rebuilt (the placeholder subsection, the first screen's toast);
// without it nothing is said here. Returns how many rows left out came back, and the totals left out again.
function rebuildAnalysisFromProfiles(message = "", setMessage = null) {
  const exclusionChanges = rebuildQualityFromProfiles(intersectExcludedTotals);
  // v4.0.0 (D2), v4.2.0 ②: a total the user had left out and flagged again is left out again, said as after a
  // change of the data (with 仍要计入).
  state.excludedAgain = exclusionChanges.again.length ? { suspectedTotal: exclusionChanges.again } : null;
  forgetFieldTypeNoticeRows();
  state.analysisCompletedAt = null;
  updateExportButtons();
  clearExportStatuses();
  // While nothing is left out the counted rows are the original rows and one calculation serves both,
  // shared as in commitTabularData(); otherwise the analysis gets its own (v3.1.0).
  state.qualityNumericStats = buildNumericStats(state.rows);
  state.numericStats = getIncludedRows() === state.rows ? state.qualityNumericStats : buildNumericStats(getIncludedRows());
  state.categoryStats = buildCategoryStats(getIncludedRows());
  // v3.4.1: after intersectExcludedTotals() and both statistics; state.numericStats are the counted
  // rows' statistics.
  refreshQualityLayer(state.numericStats);
  refreshCheckupSummary();
  renderCheckup();
  // v3.5.0: the same rows as before the rebuild, so the 数据 module keeps its page; the places of its
  // bar are taken again.
  refreshDataJump();
  renderDataArea();
  renderSidebar();
  renderAnalysisScope();
  renderQuality();
  renderDataJump();
  refreshStatistics();
  setExclusionMessage("suspectedTotal", "");
  setExclusionMessage("duplicateRows", "");
  showExcludedAgain();
  if (setMessage) setMessage(buildRebuildMessage(message, exclusionChanges), "success");
  state.analysisCompletedAt = new Date();
  updateExportButtons();
  return exclusionChanges;
}

// The message of a rebuild with what became of the totals left out, as a function of the language. It is
// built now, in both languages, now that everything is rebuilt: it compares counts taken at this click, which
// later changes must not touch. A language switch only picks the other text.
function buildRebuildMessage(message, { restored, again }) {
  const lines = again.map((index) => getSourceRowNumber(state.rows[index]));
  const buildMessage = () => [
    typeof message === "function" ? message() : message,
    formatExclusionRestored(restored),
    lines.length ? formatExcludedAgain("suspectedTotal", lines) : ""
  ].filter(Boolean).join(" ");
  const built = {};
  const shown = currentLanguage;
  try {
    for (const language of ["zh", "en"]) {
      currentLanguage = language;
      built[language] = buildMessage();
    }
  } finally {
    currentLanguage = shown;
  }
  return () => built[currentLanguage];
}

// ---- v3.1.0: rows left out of the analysis ----

// The repeated rows past the first of each group, made when first needed and kept until the
// next import (they depend on the rows and fields only).
function listRepeatedRowIndexes() {
  if (!state.duplicateRows) return [];
  if (state.repeatedRowSource !== state.rows) {
    // v3.4.1: every row of a group past its first, from the groups the import keeps
    // (findRepeatedRowIndexes() gives the same rows, building every row key again).
    state.repeatedRowIndexes = (state.duplicateRowGroups || []).flatMap((group) => group.slice(1)).sort((a, b) => a - b);
    state.repeatedRowSource = state.rows;
  }
  return state.repeatedRowIndexes;
}

// The rows a kind's button leaves out now: every suspected total, or every repeated row.
function listExclusionCandidates(kind) {
  // v4.0.0 (R32): a deleted row is no candidate (the repeated rows' groups have none already).
  if (kind === "suspectedTotal") return state.suspectedTotals.map((item) => item.index).filter((index) => !getAppliedDeletedRows().has(index));
  if (kind === "duplicateRows") return listRepeatedRowIndexes();
  return [];
}

// The fifth trigger ("不计入分析" / "撤销"): refreshAnalysis(), never the rebuild. Records the rows
// marked now. Returns
// whether anything changed; state.lastExclusion says what for the messages. v3.4.0 R9: setMessage
// (message, tone) writes the refusal; the quality page's section by default, the first screen's
// toast when the checkup calls (as rebuildAnalysisFromProfiles() takes its setMessage).
function setRowExclusion(kind, on, setMessage = (message, tone) => setExclusionMessage(kind, message, tone)) {
  if (!recheckBeforeAction()) return false;
  if (!state.rows.length || !Object.prototype.hasOwnProperty.call(state.excludedRows, kind)) return false;
  const current = state.exclusionSourceRows === state.rows ? state.excludedRows[kind] : [];
  const indexes = on ? listExclusionCandidates(kind) : current;
  if (!indexes.length) return false;
  const excludedBefore = getExcludedIndexSet();
  const countedBefore = getIncludedRows().length;
  state.excludedRows = { ...state.excludedRows, [kind]: on ? [...indexes] : [] };
  rememberRowExclusion(kind, on);
  // v4.0.0 (D2): the sentence of the last change is over once the user decides on the kind.
  state.excludedAgain = null;
  rebuildIncludedRows();
  const excludedAfter = getExcludedIndexSet();
  state.lastExclusion = {
    kind,
    on,
    rows: indexes.length,
    // Only the rows this click left out or brought back (a row of both kinds counts once).
    changed: on ? indexes.filter((index) => !excludedBefore.has(index)).length : indexes.filter((index) => !excludedAfter.has(index)).length,
    before: countedBefore,
    after: getIncludedRows().length
  };
  refreshAfterExclusion();
  return true;
}

// After rows were left out or brought back: the quality layer, the checkup, then the analysis.
function refreshAfterExclusion() {
  forgetFieldTypeNoticeRows();
  refreshQualityLayer();
  refreshCheckupSummary();
  refreshAnalysis();
  // v3.4.1: the whole quality page follows the rows in analysis; an open viewer stays on its page.
  // v3.5.0: the 数据 module shows the rows left out gray, on the same page, with the places taken again.
  refreshDataJump();
  renderDataArea();
  state.problemViewKeepPage = true;
  try {
    renderQuality();
  } finally {
    state.problemViewKeepPage = false;
  }
  renderDataJump();
  renderSidebar();
}

// v3.4.1: the quality layer of the counted rows, or null with nothing left out. numericStats: the
// counted rows' statistics when the caller has them (the rebuild); otherwise built here once, and
// refreshAnalysis() takes them over.
function refreshQualityLayer(numericStats = null) {
  const excluded = getExcludedIndexSet();
  if (!excluded.size) {
    state.qualityLayer = null;
    return;
  }
  const layer = buildQualityLayer(excluded);
  layer.numericStats = numericStats || buildNumericStats(getIncludedRows());
  state.qualityLayer = layer;
}

// Rebuild path (a type changed, blanks confirmed): the totals left out are what the user asked for and still a
// candidate (R1), as after a change of the data; state.userExcluded keeps the rest, so reading a column the old
// way again leaves them out again (v4.2.0 ②: v4.0.0 forgot them here). Repeated rows never change here:
// buildExactRowKey() reads every field and no rebuild changes a cell.
function intersectExcludedTotals() {
  if (state.exclusionSourceRows !== state.rows) return { restored: 0, again: [] };
  const before = state.excludedRows.suspectedTotal;
  const kept = listRememberedExclusions("suspectedTotal");
  state.excludedRows = { ...state.excludedRows, suspectedTotal: kept };
  rebuildIncludedRows();
  return { restored: before.filter((index) => !kept.includes(index)).length, again: kept.filter((index) => !before.includes(index)) };
}

