// 刷新路径：导入提交 commitTabularData()、改类型后的重建、不用改和重新提醒（refreshAfterKeeping()）。改数据那条在 edits.js。


// The format-consistency summaries: on import and when a type changes.
function refreshFormatConsistency() {
  state.dateStyles = buildDateStyleSummary(state.rows, state.profiles, (row) => state.sourceDateCells.get(row), getSourceRowNumber, state.formatScans);
  state.constantFields = buildConstantFieldSummary(state.profiles);
  state.lookAlikes = buildLookAlikeSummary(state.rows, state.profiles, state.formatScans);
}

// The scans of whole rows (repeated rows, total labels, the formula error summary), from
// state.rows and state.fields. The import calls it once; the edited table calls it again. The
// formula errors are summed only when the import had any (state.sourceHasFormulaErrors).
function refreshRowScans() {
  const rows = state.rows;
  const fields = state.fields;
  const duplicateRowGroups = [];
  state.duplicateRows = countDuplicateRows(rows, fields, duplicateRowGroups);
  state.duplicateRowGroups = duplicateRowGroups;
  // A deleted row is in no group; a group left with one row is none.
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
  resetKeptState();
  state.exclusionSourceRows = rows;
  state.includedRows = rows;
  state.repeatedRowIndexes = null;
  state.repeatedRowSource = null;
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
  state.manualFieldTypes = Object.create(null);
  state.fieldTypeNotice = null;
  state.fieldTypeRun = null;
  state.profiles = fields.map((field) => buildColumnProfile(field, rows, state.numberFormatHints[field]));
  // The rows as imported, for the editing layer (edits.js).
  initEditState(rows, parseWarnings, hasFormulaErrors, Array.isArray(dateCells) && dateCells.length === rows.length ? dateCells : null);
  refreshRowScans();
  state.idDuplicateRowIndexes = new Map();
  state.idDuplicateKeep = new Map();
  state.qualityLayer = null;
  state.idDuplicates = buildIdDuplicateSummary(rows, fields, state.profiles, getSourceRowNumber, state.idDuplicateRowIndexes, state.idDuplicateKeep);
  state.placeholders = buildPlaceholderSummary(rows, fields, state.profiles, getSourceRowNumber);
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
  // The sidebar's file name. report.js names the report after state.sourceFileName and
  // reads this title only when that is empty. A file with more than one worksheet shows the
  // file alone here; the worksheet has its own line below (renderSheetSwitches()).
  const sidebarSourceName = state.keptExcel ? sourceName : sourceDisplayName;
  dom.sourceName.textContent = sidebarSourceName;
  dom.sourceName.title = sidebarSourceName;
  dom.topbarFileName.textContent = sourceDisplayName;
  dom.topbarFileName.title = sourceDisplayName;
  dom.sheetSelectionPanel.classList.add("hidden");
  dom.results.classList.remove("hidden");
  // The figures of the import message, not its sentence (buildImportStatus()). Warnings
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
  // The table is a new one; a panel open on the old one goes (its state went with it).
  renderDataBatch();
  renderDataArea();
  renderSidebar();
  renderAnalysisScope();
  refreshProblemCategories();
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

// A field's figures if its cells written as keys (placeholder keys) were blank: { typeKey, inferredTypeKey, … }.
// The original rows are read, nothing changes.
function readFieldWithBlanks(field, keys) {
  return estimateProfileWithBlanks(getFieldProfile(field), state.rows, keys, state.numberFormatHints[field], state.manualFieldTypes[field], state.baseDateOrders[field] || "");
}

// A field profiled again after its cells changed. A manual type stays; any other field takes the new automatic
// type; a date column of the import keeps its order.
function rebuildFieldProfile(field) {
  const index = state.profiles.findIndex((profile) => profile.field === field);
  const profile = buildColumnProfile(field, state.rows, state.numberFormatHints[field], [], state.baseDateOrders[field] || "");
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

// The rows counted in the analysis: state.baseRows (as imported) -> state.rows (the
// checked table) -> getIncludedRows(). Rows left out of another data set never count
// (exclusionSourceRows).
function getIncludedRows() {
  return state.exclusionSourceRows === state.rows && Array.isArray(state.includedRows)
    ? state.includedRows
    : state.rows;
}

// Every row the statistics and the checks do not count: the deleted rows, as the checks read them, and the total
// rows the user kept (不用改).
function getExcludedIndexSet() {
  if (state.exclusionSourceRows !== state.rows) return new Set();
  return new Set([...state.keptTotals, ...getAppliedDeletedRows()]);
}

// state.includedRows: state.rows itself (the same array) when every row counts.
function rebuildIncludedRows() {
  const excluded = getExcludedIndexSet();
  state.exclusionSourceRows = state.rows;
  state.includedRows = excluded.size ? state.rows.filter((row, index) => !excluded.has(index)) : state.rows;
}

// 写着合计或小计, the numbers not those of the rows above: the labelled rows of the last check that
// are no suspected totals, when a number column was checked. Read by the checkup's finding and listCountedTotalRows().
function listUnmatchedTotalRows() {
  if (!getQualityProfiles().some((profile) => profile.typeKey === "numeric")) return [];
  const suspected = new Set(state.suspectedTotals.map((item) => item.index));
  return (state.suspectedTotalLabelIndexes || []).filter((index) => !suspected.has(index)).sort((a, b) => a - b);
}

// The total rows still counted in the figures, the one list the statistics page, its cards and the
// report read: the suspected totals and the unmatched ones, without those kept and the deleted ones, in row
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

// The scope line of the checkup and the statistics, then the bar saying what the analysis contains.
function renderAnalysisScope() {
  updateAnalysisScope();
  renderAnalysisContainsNotes();
}

// The rows counted that are still total rows (listCountedTotalRows(); suspected: how many of them
// have the checkup's card) and, with a clean ID column, the extra repeated rows, without those of a group the user
// kept.
function countAnalysisContains() {
  const totals = listCountedTotalRows();
  let duplicates = 0;
  if (state.duplicateRows && hasCleanIdField()) {
    const excluded = getExcludedIndexSet();
    const kept = state.keptFound?.groupRows || new Set();
    duplicates = excluded.size || kept.size
      ? listRepeatedRowIndexes().filter((index) => !excluded.has(index) && !kept.has(index)).length
      : state.duplicateRows;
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

// 去数据体检处理: the first screen, its card of the kind at the top, lit up as by the bar's segments, the focus on
// the card's action; the total rows without a card are a line of 其他发现. showModule() itself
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

// 当前分析范围 on the checkup (only while rows are not counted) and the statistics.
function updateAnalysisScope() {
  if (!dom.globalFilterSummary) return;
  const totals = state.keptTotals.length;
  const deleted = countDeletedRows();
  const summary = formatAnalysisScope(getIncludedRows().length, totals, deleted);
  dom.globalFilterSummary.textContent = summary;
  dom.globalFilterStatus.classList.toggle("hidden", totals === 0 && deleted === 0);
  dom.statisticsScope.textContent = totals || deleted || !state.rows.length ? summary : formatCheckupRows(state.rows.length);
}

// The statistics of the rows in analysis and what shows them: after total rows are kept or
// reminded of again (the fifth refresh path) and after a change of the data (the sixth).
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

// The quality results that follow the profiles, out of rebuildAnalysisFromProfiles(): the
// duplicate IDs, the placeholders, the text columns that look like numbers, the suspected totals, the kept
// total rows with the counted rows, and the format consistency. Draws nothing.
function rebuildQualityFromProfiles() {
  state.idDuplicateRowIndexes = new Map();
  state.idDuplicateKeep = new Map();
  state.idDuplicates = buildIdDuplicateSummary(state.rows, state.fields, state.profiles, getSourceRowNumber, state.idDuplicateRowIndexes, state.idDuplicateKeep);
  state.placeholders = buildPlaceholderSummary(state.rows, state.fields, state.profiles, getSourceRowNumber);
  state.numericLooking = buildNumericLookingSummary(state.profiles);
  const totalCheck = checkSuspectedTotals(state.rows, state.fields, state.profiles, getSourceRowNumber, state.totalLabelRows, getAppliedDeletedRows());
  state.suspectedTotals = totalCheck.totals;
  state.suspectedTotalLabelCount = totalCheck.labelRowCount;
  state.suspectedTotalLabelIndexes = totalCheck.labelIndexes;
  refreshKeptTotals();
  rebuildIncludedRows();
  refreshFormatConsistency();
}

// The third refresh path: a type changed (changeFieldType()). Nothing is said here.
function rebuildAnalysisFromProfiles() {
  rebuildQualityFromProfiles();
  state.analysisCompletedAt = null;
  updateExportButtons();
  clearExportStatuses();
  // While nothing is left out the counted rows are the original rows and one calculation serves both,
  // shared as in commitTabularData(); otherwise the analysis gets its own.
  state.qualityNumericStats = buildNumericStats(state.rows);
  state.numericStats = getIncludedRows() === state.rows ? state.qualityNumericStats : buildNumericStats(getIncludedRows());
  state.categoryStats = buildCategoryStats(getIncludedRows());
  // After the counted rows and both statistics; state.numericStats are the counted
  // rows' statistics.
  refreshQualityLayer(state.numericStats);
  refreshCheckupSummary();
  renderCheckup();
  // The same rows as before the rebuild, so the 数据 module keeps its page; the places of its
  // bar are taken again.
  refreshDataJump();
  renderDataArea();
  renderSidebar();
  renderAnalysisScope();
  refreshProblemCategories();
  renderDataJump();
  refreshStatistics();
  state.analysisCompletedAt = new Date();
  updateExportButtons();
}

// The repeated rows past the first of each group, made when first needed and kept until the
// next import (they depend on the rows and fields only).
function listRepeatedRowIndexes() {
  if (!state.duplicateRows) return [];
  if (state.repeatedRowSource !== state.rows) {
    // Every row of a group past its first, from the groups the import keeps
    // (findRepeatedRowIndexes() gives the same rows, building every row key again).
    state.repeatedRowIndexes = (state.duplicateRowGroups || []).flatMap((group) => group.slice(1)).sort((a, b) => a - b);
    state.repeatedRowSource = state.rows;
  }
  return state.repeatedRowIndexes;
}

// The kinds of problem the bar's select lists, with their counts. Every refresh path makes them again where the
// data has settled, before the bar is drawn; a language switch too.
function refreshProblemCategories() {
  state.problemCategories = listProblemCategories();
}

// An applied ID field that is not mostly repeated (state.idDuplicates lists the applied ID fields).
function hasCleanIdField() {
  return state.idDuplicates.some((item) => !item.mostlyRepeated);
}

// The fifth refresh path: after 不用改 or 重新提醒 (kept.js). A total row kept or not changes the counted rows, so
// the quality layer, the checkup, then the analysis. The other kinds change no
// number: the checkup, and what is drawn from it.
function refreshAfterKeeping(kind) {
  if (kind !== "suspectedTotal") {
    refreshCheckupSummary();
    renderCheckup();
    renderAnalysisContainsNotes();
    refreshDataJump();
    renderDataArea();
    renderDataJump();
    renderSidebar();
    return;
  }
  refreshKeptTotals();
  rebuildIncludedRows();
  refreshQualityLayer();
  refreshCheckupSummary();
  refreshAnalysis();
  refreshDataJump();
  renderDataArea();
  refreshProblemCategories();
  renderDataJump();
  renderSidebar();
}

// The quality layer of the counted rows, or null with nothing left out. numericStats: the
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
