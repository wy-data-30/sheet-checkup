// 刷新：唯一的“算” computeAnalysis()，和从它开始的几条路径：导入 commitTabularData()、改类型、不用改和重新提醒（refreshAfterKeeping()）。改数据那条在 edits.js，唯一的“画” drawAnalysis() 在 app/shell.js。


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
// spaceRows: the file rows that held only spaces and were not imported.
function commitTabularData(fields, rows, sourceName, importId, parseWarnings = [], sheetName = "", numberFormatHints = null, headerDetection = null, rowNumbers = null, formulaErrors = null, dateCells = null, headerRows = null, spaceRows = []) {
  if (!isCurrentImport(importId)) return;
  if (!fields.length || !rows.length) {
    showError(() => L("文件中没有可分析的数据。请确认数据包含表头和至少一行数据。", "The file has no data to analyze. Make sure it has a header row and at least one row of data."), importId);
    return;
  }
  if (fields.length > IMPORT_LIMITS.maxColumns || rows.length > IMPORT_LIMITS.maxRows) {
    showError(() => L(`数据超过 ${formatInteger(IMPORT_LIMITS.maxRows)} 行或 ${formatInteger(IMPORT_LIMITS.maxColumns)} 列限制，请拆分后重试。`, `The data is over the limit of ${formatInteger(IMPORT_LIMITS.maxRows)} rows or ${formatInteger(IMPORT_LIMITS.maxColumns)} columns; split it and try again.`), importId);
    return;
  }

  resetEditState();
  resetKeptState();
  state.rows = rows;
  state.fields = fields;
  state.parseWarnings = parseWarnings;
  state.pendingExcel = null;
  state.sourceFileName = sourceName;
  state.sourceSheetName = sheetName;
  state.sourceType = sheetName ? "excel" : "csv";
  state.statisticsView = createStatisticsView();
  dom.sidebarSearch.value = "";
  clearDataGoTo();
  clearDataJump();
  // Source-file hints are replaced on every commit; only Excel imports pass them.
  state.numberFormatHints = Object.assign(Object.create(null), numberFormatHints);
  state.headerDetection = buildHeaderDetectionState(headerDetection);
  state.headerRows = headerRows;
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
  state.sourceDateCells = new WeakMap();
  if (Array.isArray(dateCells) && dateCells.length === rows.length) {
    rows.forEach((row, index) => {
      if (dateCells[index]) state.sourceDateCells.set(row, dateCells[index]);
    });
  }
  state.profiles = fields.map((field) => buildColumnProfile(field, rows, state.numberFormatHints[field]));
  // The rows as imported, for the editing layer (edits.js).
  initEditState(rows, parseWarnings, hasFormulaErrors, Array.isArray(dateCells) && dateCells.length === rows.length ? dateCells : null);
  // Header rows the user chose are not doubted.
  state.headerHint = state.headerDetection?.chosen ? null : buildHeaderHint(fields, rows, headerRows, getSourceRowNumber(rows[0]));
  computeAnalysis("table");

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
    spaceRows,
    brokenCount: state.keptSource?.broken || state.keptSource?.disguise?.sheets?.[sheetName]?.broken || 0,
    suspectedTotals: state.suspectedTotals,
    formulaErrors: state.formulaErrors,
    // A web page or a text under the name .xls: what is said of it, and of this worksheet.
    ...(state.keptSource?.disguise ? { disguise: readDisguiseFigures(state.keptSource.disguise, sheetName) } : {})
  };
  showImportStatus(state.importStatus);

  // A panel open on the table before was dropped by resetEditState().
  renderDataBatch();
  drawAnalysis();
  showResultsWorkspace();
}

// The figures of the import message for a file that is not what its name says: { kind } of a text, and for a web page
// also those of the worksheet read.
function readDisguiseFigures({ kind, left = 0, leftText = "", more = 0, sheets = {} }, sheetName) {
  const { pages = 1, hasHeaderAbove = false, parts = 0, held = 0, heldSample = null, unfit = 0, unfitSample = null, cut = 0 } = sheets[sheetName] || {};
  return kind === "html" ? { kind, left, leftText, more, pages, hasHeaderAbove, parts, held, heldSample, unfit, unfitSample, cut } : { kind };
}

// state.headerDetection from the importer's { headerRowNumber, skippedRows: [{ rowNumber,
// cells }] }, or null: each skipped row keeps a short preview of its cells. Header rows the user chose
// add chosen, skippedCount and notes (readTableWithHeaderRows()).
function buildHeaderDetectionState(headerDetection) {
  return headerDetection
    ? {
      headerRowNumber: headerDetection.headerRowNumber,
      skippedRows: headerDetection.skippedRows.map((row) => ({
        rowNumber: row.rowNumber,
        preview: formatSkippedRowPreview(row.cells)
      })),
      ...(headerDetection.chosen ? {
        chosen: headerDetection.chosen,
        skippedCount: headerDetection.skippedCount,
        notes: headerDetection.notes && { count: headerDetection.notes.count, preview: formatSkippedRowPreview(headerDetection.notes.cells) }
      } : {})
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

// What a change touched first. Everything after it follows from it, so a change is only where the one calculation
// starts:
//   "table"    an import, or cells, rows or columns changed (the caller has made the rows and the profiles)
//   "types"    a column is read another way
//   "counted"  a total row is kept (不用改) or asked about again: other rows count
//   "kept"     another kind is kept or asked about again: no number changes, only what the checkup reports
const ANALYSIS_STARTS = Object.freeze(["table", "types", "counted", "kept"]);

// The one calculation, for every refresh path. The order is a contract: each step reads what the steps before it made.
// It draws nothing (drawAnalysis() does) and writes only createResultState()'s fields, dataView and dataJump.
function computeAnalysis(start) {
  if (!ANALYSIS_STARTS.includes(start)) throw new Error(`computeAnalysis: unknown start ${start}`);
  const isTable = start === "table";
  const isTypes = isTable || start === "types";
  const isCounted = isTypes || start === "counted";
  // Nothing can be exported from figures half made.
  if (isCounted) state.analysisCompletedAt = null;

  if (isTable) {
    // Stamped before anything reads the counted rows: the rows not counted are those of this array from here on.
    state.exclusionSourceRows = state.rows;
    state.repeatedRowSource = null;
    state.qualityLayerCache = null;
    state.totalMissing = sumCountedMissing(state.profiles);
    refreshRowScans();
  }
  if (isTypes) {
    refreshQualityResults();
    refreshFormatConsistency();
    state.qualityNumericStats = buildNumericStats(state.rows);
  }
  if (isCounted) {
    refreshKeptTotals();
    rebuildIncludedRows();
    refreshQualityLayer();
    // Nothing left out: the whole file's figures, the very same array. Nothing may modify it in place.
    state.numericStats = state.qualityLayer ? state.qualityLayer.numericStats : state.qualityNumericStats;
    state.categoryStats = buildCategoryStats(getIncludedRows());
    state.statisticsReads = new Map();
  }
  refreshCheckupSummary();
  if (isCounted) refreshProblemCategories();
  // An open jump bar takes its places again: it stays at its cell, or goes to the first place after it.
  refreshDataJump();

  if (isCounted) state.analysisCompletedAt = new Date();
}

// The suspected totals, the long numbers cut short, the duplicate IDs, the placeholders and the text columns that look
// like numbers, the garbled text and the cells that may be mistyped. The first two come first: an ID repeated only by
// them is no duplicate ID.
function refreshQualityResults() {
  const totalCheck = checkSuspectedTotals(state.rows, state.fields, state.profiles, getSourceRowNumber, state.totalLabelRows, getAppliedDeletedRows());
  // Total rows whose label repeats, none of which adds up: the check took them for values.
  const labelled = new Set(totalCheck.labelIndexes);
  const blankTotals = state.totalLabelRows.filter((item) => !labelled.has(item.index) && isBlankTotalRow(state.rows, state.profiles, item)).map((item) => item.index);
  state.suspectedTotals = totalCheck.totals;
  state.suspectedTotalLabelCount = totalCheck.labelRowCount + blankTotals.length;
  state.suspectedTotalLabelIndexes = [...totalCheck.labelIndexes, ...blankTotals];
  const checked = state.profiles.filter((profile) => profile.typeKey !== "ignore");
  state.cutNumbers = checked.map(({ field }) => ({ field, indexes: findCutNumbers(state.rows, field) })).filter((item) => item.indexes.length);
  const told = mapToldIdRows(state.cutNumbers, state.totalLabelRows, state.suspectedTotalLabelIndexes);
  state.idDuplicateRowIndexes = new Map();
  state.idDuplicateKeep = new Map();
  state.idDuplicates = buildIdDuplicateSummary(state.rows, state.fields, state.profiles, getSourceRowNumber, state.idDuplicateRowIndexes, state.idDuplicateKeep, told);
  state.placeholders = buildPlaceholderSummary(state.rows, state.fields, state.profiles, getSourceRowNumber);
  state.numericLooking = buildNumericLookingSummary(state.profiles);
  state.garbled = checked.flatMap((profile) => findGarbled(state.rows, profile));
  // Neither a long number cut short nor a cell of a total row is one more mistyped cell.
  const totalRows = [...state.suspectedTotals.map((item) => item.index), ...state.suspectedTotalLabelIndexes];
  const cutRows = new Map(state.cutNumbers.map((item) => [item.field, item.indexes]));
  state.mistyped = checked.flatMap((profile) => {
    const found = findMistyped(state.rows, profile, new Set([...totalRows, ...(cutRows.get(profile.field) || [])]));
    return found ? [{ field: profile.field, ...found }] : [];
  });
}

// The third refresh path: a type changed (changeFieldType()). Nothing is said here.
function rebuildAnalysisFromProfiles() {
  computeAnalysis("types");
  // What was said about a file exported before is over.
  clearExportStatuses();
  drawAnalysis();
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

// The fifth refresh path: after 不用改 or 重新提醒 (kept.js). A total row kept or not changes the counted rows; the
// other kinds change no number, so what was exported and the statistics stay as they are.
function refreshAfterKeeping(kind) {
  const counted = kind === "suspectedTotal";
  computeAnalysis(counted ? "counted" : "kept");
  if (counted) clearExportStatuses();
  drawAnalysis({ numbers: counted });
}

// The quality layer of the counted rows with their statistics, or null with nothing left out.
function refreshQualityLayer() {
  const excluded = getExcludedIndexSet();
  state.qualityLayer = excluded.size ? buildQualityLayer(excluded) : null;
  if (state.qualityLayer) state.qualityLayer.numericStats = buildNumericStats(getIncludedRows());
}
