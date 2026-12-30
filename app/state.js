// 应用状态：state（全部字段，分四组）、dom（页面元素）和换文件时的清空 resetAnalysisState()。
// 加新字段：放进下面四组之一就行，换文件时跟着整组清空，不用另写。

// 原始数据：导入带来的，之后不改。
function createSourceState() {
  return {
    // baseRows: the rows as imported, never changed (edits.js); baseParseWarnings: their reading warnings.
    baseRows: [],
    baseParseWarnings: [],
    fields: [],
    numberFormatHints: Object.create(null),
    // null, or { headerRowNumber, skippedRows: [{ rowNumber, preview }] } when the
    // import skipped title rows above the header. Only imports replace it.
    // With header rows the user chose, also { chosen: { last, count, names }, skippedCount, notes }.
    headerDetection: null,
    // The file rows the column names come from: { first, count }, with last when a line break inside a cell
    // makes the rows run further; count 0 without a header (first is then the first row of data).
    headerRows: null,
    // Row object -> file row (Excel row, or the CSV line where the record starts),
    // set only by commitTabularData(); read it through getSourceRowNumber().
    sourceRowNumbers: new WeakMap(),
    // Row object -> { field: "#DIV/0!" }, set only by commitTabularData() from an Excel
    // import; those cells read as "" and count as missing.
    sourceFormulaErrors: new WeakMap(),
    // Row object -> { field: true } for Excel date cells, which read as YYYY-MM-DD text; set
    // only by commitTabularData() from an Excel import.
    sourceDateCells: new WeakMap(),
    sourceHasFormulaErrors: false,
    dateCellFields: new Set(),
    // Each date column's day / month order at import.
    baseDateOrders: Object.create(null),
    // Not used yet.
    sourceColumns: null,
    sourceFileName: "",
    sourceSheetName: "",
    sourceType: "",
    pendingExcel: null,
    // { bytes, fileName, sheetNames } of the Excel file with more than one worksheet under
    // analysis, for 换一个工作表; null for a CSV, a single-sheet file and after every reset.
    keptExcel: null,
    // The file under analysis as it was read, for choosing its header rows: { bytes, encoding, broken, meta } of a
    // CSV ({ text, meta } of the sample), { bytes, sheetName } of an Excel file (the bytes of keptExcel).
    keptSource: null,
    // What the import found odd about the header it took ({ code: "data" | "below", row, names, headerRow }), until 没问题.
    headerHint: null,
    // The panel that asks for the header rows, open: { file (readHeaderFile()), from, reason, back, first, start, count,
    // dropNotes, firstRow, listed }; null when it is closed, and with it the file's rows are let go.
    pendingHeader: null,
    // The import's message { message, tone, hasNote, summary }, set by every commit and
    // put back by returnToAnalysis(); a new import (resetAnalysisState()) clears it.
    importStatus: null
  };
}

// 改动：用户做过的事，都不能从别处重算出来。
function createChangeState() {
  return {
    // The editing layer (edits.js). cellEdits: row index -> Object.create(null) of { field: text now } (only cells that
    // differ from the import); deletedRows, droppedFields: Sets; editSteps / editPosition: the steps and how many are in
    // effect (editStepSerial numbers them); dataVersion / columnVersions: +1 per step, undo or redo; recheckPending: the
    // changes waiting for a check, or null (holdTableChanges()), recheckRunning: those being checked now; checkedSteps:
    // the step ids in effect at the last check; exportedFingerprint: at the last export of the cleaned table.
    // fieldNames: field (its name at import, the key everything uses) -> its name now, only of the columns renamed; read
    // through fieldName() (format.js), which has this very Map (setFieldNames()).
    // addedRows: the rows added at the end, each a blank row object (buildBlankRow()) whose cells are in cellEdits as any
    // changed cell is; row index baseRows.length + n is addedRows[n] (getBaseRow()). Replaced, never changed.
    fieldNames: new Map(),
    addedRows: [],
    cellEdits: new Map(),
    deletedRows: new Set(),
    droppedFields: new Set(),
    editSteps: [],
    editPosition: 0,
    editStepSerial: 0,
    dataVersion: 0,
    columnVersions: new Map(),
    recheckPending: null,
    recheckRunning: null,
    checkedSteps: "",
    exportedFingerprint: null,
    // Field -> typeKey applied by the user that differs from the automatic type.
    // 全部恢复 clears them.
    manualFieldTypes: Object.create(null),
    // 不用改: the records (kept.js).
    keptPlaces: new Map()
  };
}

// 分析结果：都从上面两组算出来，丢了可以重算。由 computeAnalysis() 和导入、改类型、改数据的路径写；
// 画的时候只写几个第一次用到才数的（统计卡片的读数、导出面板的行数、重复行的名单）。
function createResultState() {
  return {
    // The checked table: baseRows with the changes; a deleted row is a blank stand-in there (buildCheckedRow()).
    rows: [],
    // The rows counted in the statistics and the checks: state.rows (the same array) without the deleted rows and the
    // kept total rows. exclusionSourceRows is the state.rows they were made from.
    exclusionSourceRows: null,
    includedRows: null,
    // findRepeatedRowIndexes() of state.rows, made the first time it is needed (never on import),
    // kept until the next import; repeatedRowSource is the state.rows it was made from.
    repeatedRowIndexes: null,
    repeatedRowSource: null,
    // From keptPlaces: the kept total rows, and what the last checkup left out as kept.
    keptTotals: [],
    keptFound: null,
    // getDisplayRows()'s copies, by the array they come from.
    displayRowsCache: new WeakMap(),
    profiles: [],
    numericStats: [],
    qualityNumericStats: [],
    categoryStats: [],
    duplicateRows: 0,
    // The groups of exactly repeated rows countDuplicateRows() found (every row
    // of each group, the kept one too).
    duplicateRowGroups: [],
    // buildCheckupSummary(), made on commit, rebuild (a type changed)
    // and after 不用改 or 重新提醒.
    checkupSummary: null,
    // buildCheckupCardData() of checkupSummary, made with it (figures, rows and values;
    // the words are written when drawn, so a language switch reads no row).
    checkupCards: null,
    // buildCheckupOtherData() (其他发现) and buildCheckupCheckedData() (查过的项目), made
    // with the checkup counts; figures only.
    checkupOthers: null,
    // Whether 其他发现's 一起改… has anything to change (hasMaybeBatch()), made with checkupOthers.
    maybeBatch: false,
    checkupChecked: null,
    // buildIdDuplicateSummary() of the original rows; imports and field
    // configuration rebuild it.
    idDuplicates: [],
    // Field -> every row of its duplicate values, ascending (buildIdDuplicateSummary()'s
    // fifth argument), replaced with state.idDuplicates; the checkup's 编号重复 reads it.
    idDuplicateRowIndexes: new Map(),
    // What buildIdDuplicateSummary() keeps for the quality layer (its sixth argument); the
    // quality layer of the rows in analysis (null while no row is left out) and its per-import cache.
    idDuplicateKeep: new Map(),
    qualityLayer: null,
    qualityLayerCache: null,
    // buildPlaceholderSummary() of the original rows; imports and field
    // configuration rebuild it.
    placeholders: [],
    // buildNumericLookingSummary() of the profiles; imports and a type
    // changed rebuild it.
    numericLooking: [],
    // findTotalLabelRows() of the checked rows.
    totalLabelRows: [],
    // buildSuspectedTotalSummary() of the original rows; imports and a type changed
    // rebuild it.
    suspectedTotals: [],
    // Long numbers cut short by a spreadsheet program: [{ field, indexes }]; imports, changes and a type changed
    // rebuild it.
    cutNumbers: [],
    // Garbled cells: [{ index, field, text, fixed }], fixed "" when the characters are lost; made with cutNumbers.
    garbled: [],
    // Cells that may be mistyped, one check a column: [{ field, why, cells: [[text, index]], … }] (findMistyped());
    // made with cutNumbers.
    mistyped: [],
    // The labelled rows the totals check ended with (checkSuspectedTotals()), without
    // the label groups that mostly do not add up; written with suspectedTotals, for "另有 N 行".
    suspectedTotalLabelCount: 0,
    // The indexes of those labelled rows (checkSuspectedTotals()); 写着合计但对不上 is them
    // without the suspected totals. Written with suspectedTotals, cleared with them.
    suspectedTotalLabelIndexes: [],
    // buildFormulaErrorSummary() of the checked rows.
    formulaErrors: [],
    // buildDateStyleSummary(), buildConstantFieldSummary() and buildLookAlikeSummary(); imports
    // and a type changed rebuild them.
    dateStyles: [],
    constantFields: [],
    lookAlikes: [],
    // createFormatScans(): what those summaries read from the rows; a change reads its columns again.
    formatScans: createFormatScans(),
    totalMissing: 0,
    parseWarnings: [],
    // listProblemCategories() as of the last refreshProblemCategories(): the bar's select carries an
    // index into it.
    problemCategories: [],
    // What each card of the statistics page counted, kept until the next calculation.
    statisticsReads: new Map(),
    analysisCompletedAt: null,
    // The export panel's count of the cleaned rows, of the cells a CSV writes with a ', the columns an Excel file
    // writes as text (each once a version).
    cleanedRowCount: null,
    csvQuotedCount: null,
    leadingZeroFields: null
  };
}

// 界面：开着什么、选了哪里、显示哪一页。
function createViewState() {
  return {
    // The 数据 module's selected cell and open editor, the line over its table (what the last
    // change did, as codes: never sentences), and a 下一处 / 上一处 click already done by its press.
    dataCell: null,
    dataCellEdit: null,
    // The block of cells from dataCell to this cell { row, col }, or null; the rows listed (dataView) when it was
    // chosen; the row under the table: null (how many), { filling }, { ask } (over 200,000 cells) or { said, … } (what
    // was done, as codes); the block copied last { text, grid }.
    // The column whose name is being typed { field, shown (the name as the box began), problem (why the name cannot be used) }, or null.
    dataNameEdit: null,
    dataRange: null,
    dataRangeView: null,
    // The block was chosen by row numbers or column names: { kind ("rows" or "columns"), from (where it starts) }, or null.
    dataWhole: null,
    // The widths the user gave columns, until another table: null, or { set, least } (see app/data-heads.js).
    dataWidths: null,
    dataRangeBar: null,
    dataRangeCopied: null,
    // Where the cells copied last are { top, bottom, left, right, version, view }, for the moving frame; or null.
    dataCopyPlace: null,
    // The cells were cut, not copied: { place (their dataCopyPlace), rows, fields } until they are pasted here, or null.
    dataCut: null,
    // The menu of the cells open { at: readDataScroll() }, or null; what the corner square filled last, to do it the other way
    // { source, targets, counting, to, step, version }, or null.
    dataCellMenu: null,
    dataFilled: null,
    // The open find bar (see app/data-find.js), or null; the list of writings under the cell typed in { items, at }, or null,
    // and those of a column { field, version, list }.
    dataFind: null,
    dataSuggest: null,
    dataSuggestKnown: null,
    // The cell a run of Tabs began at { row, col }: Enter at its end goes under it, as in Excel; or null.
    dataTabFrom: null,
    // What the block's numbers add up to, worked out once a block and version: { key, sums }.
    dataRangeSums: null,
    // How many rows the table had when it was drawn last: with fewer now, what pointed at the rows gone is dropped.
    dataRowsDrawn: 0,
    // The cell selected before the focus left the cells; the cell the column menu was opened from.
    dataCellLast: null,
    dataColumnMenuCell: null,
    // 怎么操作: null as the window is wide, or what the user chose (until another file); on a phone the open
    // sheet { inerted }.
    dataHowTo: null,
    dataHowToSheet: null,
    // 只看有问题的行: the rows listed, { rows (indexes into state.rows, in order), positions (index →
    // its place among them) }, or null: every row.
    dataView: null,
    dataEditNotice: null,
    dataJumpStepTaken: false,
    // The open 一起改 panel, or null (see openDataBatch()).
    dataBatch: null,
    // The row (index into state.rows) whose menu is open, or null; a press on a row cell that already
    // opened its menu (the editor was open), so the click that follows does not close it again.
    dataRowMenu: null,
    dataRowMenuTaken: false,
    // The rows chosen by their numbers: { rows (Set of indexes), anchor (where a Shift range starts) }.
    dataRowPick: null,
    // The column (position in state.fields) whose menu is open, or null; taken as the row's.
    dataColumnMenu: null,
    dataColumnMenuTaken: false,
    // The findings open in place: findingKeyOf() → "some" (the first lines) or "all". Another table closes them.
    openFindings: new Map(),
    // The toast's buttons ({ read, remind } while a toast with one shows, otherwise null).
    checkupToast: null,
    // The 数据 module's page (1-based); renderDataArea() clamps it. An import goes back to
    // page 1; field configuration and rows left out keep it (the rows stay the same).
    dataPage: 1,
    // File row → index into the rows of the 数据 module, made when 跳到第 N 行 is first used (not on
    // import) and forgotten with the import.
    dataRowIndex: null,
    // The bar of the 数据 module that goes from place to place, or null: { cardKind (the card it
    // was opened from, or null), category (a problem category, or null for everything on the card),
    // items [{ index, field (null: the whole row) }] in row then column order, rowCount, marks (index →
    // the fields to mark, null for the row), position, wanted (the last place the user went to; a
    // shorter list shows its last place, and a list that grows back goes back to it), notes }.
    dataJump: null,
    // The open menu of the five types: null, or { field, place, sheet, inerted }; the last change of a
    // type, for its sentence: null, { kind: "changed", place, field, typeKey, types, from, fromTypes }, { kind:
    // "restored", place, count } or { kind: "running", place, field, typeKey } (codes only,
    // no sentence); the change a large table waits a frame for: null or { rows }.
    fieldTypeMenu: null,
    exportPanel: null,
    fieldTypeNotice: null,
    fieldTypeRun: null,
    // The statistics page. stale: its cards wait until the page shows; view: the kind of column shown
    // ("all" or a type), how many cards, the text columns opened to ten.
    statisticsStale: false,
    statisticsView: { type: "all", shown: 30, opened: new Set() },
    // The module shown when 换一个文件 left the workspace, for returnToAnalysis().
    returnModule: null,
    // The cleaned table's format chosen in the export panel.
    exportFormat: "xlsx",
    // The text of the cell copied last, and an IME composing on the selected cell.
    dataCellCopied: null,
    dataCellComposing: false
  };
}

function createAnalysisState() {
  return { ...createSourceState(), ...createChangeState(), ...createResultState(), ...createViewState() };
}

// The two left belong to the import under way, not to a table: nothing clears them.
const state = { ...createAnalysisState(), activeFileReader: null, activeImportId: 0 };

const dom = {
  fileInput: document.getElementById("csvFile"),
  fileEncoding: document.getElementById("fileEncoding"),
  loadSample: document.getElementById("loadSample"),
  dropZone: document.getElementById("dropZone"),
  statusPanel: document.getElementById("statusPanel"),
  statusNote: document.getElementById("statusNote"),
  statusNoteSummary: document.getElementById("statusNoteSummary"),
  statusNoteToggle: document.getElementById("statusNoteToggle"),
  sheetSelectionPanel: document.getElementById("sheetSelectionPanel"),
  excelWorkbookName: document.getElementById("excelWorkbookName"),
  excelSheetSelect: document.getElementById("excelSheetSelect"),
  confirmSheetSelection: document.getElementById("confirmSheetSelection"),
  sheetSelectionMessage: document.getElementById("sheetSelectionMessage"),
  headerPicker: document.getElementById("headerPicker"),
  headerPickerTitle: document.getElementById("headerPickerTitle"),
  headerPickerWhy: document.getElementById("headerPickerWhy"),
  headerPickerHow: document.getElementById("headerPickerHow"),
  headerPickerCounts: document.getElementById("headerPickerCounts"),
  headerPickerRows: document.getElementById("headerPickerRows"),
  headerPickerMore: document.getElementById("headerPickerMore"),
  headerPickerColumns: document.getElementById("headerPickerColumns"),
  headerPickerNotesLine: document.getElementById("headerPickerNotesLine"),
  headerPickerNotes: document.getElementById("headerPickerNotes"),
  headerPickerNotesText: document.getElementById("headerPickerNotesText"),
  headerPickerPreview: document.getElementById("headerPickerPreview"),
  headerPickerNames: document.getElementById("headerPickerNames"),
  headerPickerLoss: document.getElementById("headerPickerLoss"),
  headerPickerUse: document.getElementById("headerPickerUse"),
  headerPickerBack: document.getElementById("headerPickerBack"),
  headerPickerMessage: document.getElementById("headerPickerMessage"),
  results: document.getElementById("results"),
  returnToAnalysis: document.getElementById("returnToAnalysis"),
  reportTitle: document.getElementById("reportTitle"),
  sourceName: document.getElementById("sourceName"),
  topbarFileName: document.getElementById("topbarFileName"),
  sidebarToggle: document.getElementById("sidebarToggle"),
  appSidebar: document.getElementById("appSidebar"),
  sidebarClose: document.getElementById("sidebarClose"),
  sidebarBackdrop: document.getElementById("sidebarBackdrop"),
  sidebarFileSize: document.getElementById("sidebarFileSize"),
  printFileLine: document.getElementById("printFileLine"),
  sidebarFieldsToggle: document.getElementById("sidebarFieldsToggle"),
  sidebarFieldCount: document.getElementById("sidebarFieldCount"),
  sidebarFieldList: document.getElementById("sidebarFieldList"),
  sidebarTypeNotice: document.getElementById("sidebarTypeNotice"),
  sidebarTypesRow: document.getElementById("sidebarTypesRow"),
  sidebarTypesValue: document.getElementById("sidebarTypesValue"),
  sidebarTypesRestore: document.getElementById("sidebarTypesRestore"),
  sidebarHeaderLine: document.getElementById("sidebarHeaderLine"),
  sidebarHeaderText: document.getElementById("sidebarHeaderText"),
  sidebarHeaderChange: document.getElementById("sidebarHeaderChange"),
  sidebarChangesRow: document.getElementById("sidebarChangesRow"),
  sidebarChangesValue: document.getElementById("sidebarChangesValue"),
  leaveDialog: document.getElementById("leaveDialog"),
  leaveDialogText: document.getElementById("leaveDialogText"),
  leaveDialogMessage: document.getElementById("leaveDialogMessage"),
  leaveDialogExport: document.getElementById("leaveDialogExport"),
  leaveDialogContinue: document.getElementById("leaveDialogContinue"),
  leaveDialogCancel: document.getElementById("leaveDialogCancel"),
  globalFilterStatus: document.getElementById("globalFilterStatus"),
  globalFilterSummary: document.getElementById("globalFilterSummary"),
  checkupPanel: document.getElementById("checkupPanel"),
  headerHint: document.getElementById("headerHint"),
  headerHintText: document.getElementById("headerHintText"),
  headerHintNote: document.getElementById("headerHintNote"),
  headerHintChoose: document.getElementById("headerHintChoose"),
  headerHintDismiss: document.getElementById("headerHintDismiss"),
  checkupTotal: document.getElementById("checkupTotal"),
  checkupBar: document.getElementById("checkupBar"),
  checkupLegend: document.getElementById("checkupLegend"),
  checkupNeeds: document.getElementById("checkupNeeds"),
  checkupOverlap: document.getElementById("checkupOverlap"),
  checkupCards: document.getElementById("checkupCards"),
  checkupOpenStats: document.getElementById("checkupOpenStats"),
  checkupChecked: document.getElementById("checkupChecked"),
  checkupCheckedList: document.getElementById("checkupCheckedList"),
  checkupOthers: document.getElementById("checkupOthers"),
  checkupOthersNote: document.getElementById("checkupOthersNote"),
  checkupOthersList: document.getElementById("checkupOthersList"),
  checkupToast: document.getElementById("checkupToast"),
  checkupToastText: document.getElementById("checkupToastText"),
  checkupToastNote: document.getElementById("checkupToastNote"),
  checkupToastRead: document.getElementById("checkupToastRead"),
  checkupToastRemind: document.getElementById("checkupToastRemind"),
  checkupHandledSection: document.getElementById("checkupHandledSection"),
  checkupHandled: document.getElementById("checkupHandled"),
  // What is over the table, its one-off sentences, the table with 怎么操作 beside it, the pager.
  dataBars: document.getElementById("dataBars"),
  dataMessages: document.getElementById("dataMessages"),
  dataTableArea: document.getElementById("dataTableArea"),
  dataPager: document.getElementById("dataPager"),
  dataOnlyProblems: document.getElementById("dataOnlyProblems"),
  dataOnlyProblemsCount: document.getElementById("dataOnlyProblemsCount"),
  dataViewLegend: document.getElementById("dataViewLegend"),
  dataViewKinds: document.getElementById("dataViewKinds"),
  dataViewFixed: document.getElementById("dataViewFixed"),
  dataViewCollapse: document.getElementById("dataViewCollapse"),
  dataViewMessage: document.getElementById("dataViewMessage"),
  dataHowTo: document.getElementById("dataHowTo"),
  dataHowToOpen: document.getElementById("dataHowToOpen"),
  dataHowToClose: document.getElementById("dataHowToClose"),
  dataHowToItems: document.getElementById("dataHowToItems"),
  dataHowToBackdrop: document.getElementById("dataHowToBackdrop"),
  dataGoToBefore: document.getElementById("dataGoToBefore"),
  dataGoToRow: document.getElementById("dataGoToRow"),
  dataGoToAfter: document.getElementById("dataGoToAfter"),
  dataGoToButton: document.getElementById("dataGoToButton"),
  dataGoToMessage: document.getElementById("dataGoToMessage"),
  // The module (its keys), undo, redo, the changes' button and their list.
  dataSection: document.getElementById("dataSection"),
  dataUndo: document.getElementById("dataUndo"),
  dataRedo: document.getElementById("dataRedo"),
  dataChanges: document.getElementById("dataChanges"),
  dataChangeList: document.getElementById("dataChangeList"),
  dataChangeItems: document.getElementById("dataChangeItems"),
  // 导出整理好的表 on the bar, 导出改动清单 under the list.
  dataChangeExport: document.getElementById("dataChangeExport"),
  // A row's menu, its item and its note.
  dataRowMenu: document.getElementById("dataRowMenu"),
  dataRowMenuAction: document.getElementById("dataRowMenuAction"),
  dataRowMenuNote: document.getElementById("dataRowMenuNote"),
  // 恢复这 N 行, for the deleted rows among those chosen.
  dataRowMenuRestore: document.getElementById("dataRowMenuRestore"),
  // A column name's menu, its item and its note; the bar's 去掉这一列.
  dataColumnMenu: document.getElementById("dataColumnMenu"),
  // Its tools, and the line before 去掉这一列.
  dataColumnMenuRename: document.getElementById("dataColumnMenuRename"),
  dataNameEditor: document.getElementById("dataNameEditor"),
  dataNameProblem: document.getElementById("dataNameProblem"),
  dataColumnMenuType: document.getElementById("dataColumnMenuType"),
  dataColumnMenuTypeLine: document.getElementById("dataColumnMenuTypeLine"),
  dataColumnMenuReplace: document.getElementById("dataColumnMenuReplace"),
  dataColumnMenuStandardize: document.getElementById("dataColumnMenuStandardize"),
  dataColumnMenuFill: document.getElementById("dataColumnMenuFill"),
  dataColumnMenuLine: document.getElementById("dataColumnMenuLine"),
  dataColumnMenuAction: document.getElementById("dataColumnMenuAction"),
  dataColumnMenuNote: document.getElementById("dataColumnMenuNote"),
  dataRecheck: document.getElementById("dataRecheck"),
  dataRecheckText: document.getElementById("dataRecheckText"),
  dataRecheckButton: document.getElementById("dataRecheckButton"),
  dataRecheckMessage: document.getElementById("dataRecheckMessage"),
  dataJumpDropColumn: document.getElementById("dataJumpDropColumn"),
  dataJumpDeleteRow: document.getElementById("dataJumpDeleteRow"),
  dataJumpExport: document.getElementById("dataJumpExport"),
  dataJumpBar: document.getElementById("dataJumpBar"),
  dataJumpDot: document.getElementById("dataJumpDot"),
  dataJumpKind: document.getElementById("dataJumpKind"),
  dataJumpCategory: document.getElementById("dataJumpCategory"),
  dataJumpField: document.getElementById("dataJumpField"),
  dataJumpPosition: document.getElementById("dataJumpPosition"),
  dataJumpNote: document.getElementById("dataJumpNote"),
  dataJumpKeep: document.getElementById("dataJumpKeep"),
  dataJumpPrev: document.getElementById("dataJumpPrev"),
  dataJumpNext: document.getElementById("dataJumpNext"),
  dataJumpBack: document.getElementById("dataJumpBack"),
  dataJumpClose: document.getElementById("dataJumpClose"),
  dataJumpKept: document.getElementById("dataJumpKept"),
  dataJumpKeptText: document.getElementById("dataJumpKeptText"),
  dataJumpRemind: document.getElementById("dataJumpRemind"),
  dataJumpMessage: document.getElementById("dataJumpMessage"),
  dataJumpLive: document.getElementById("dataJumpLive"),
  // The 一起改 panel.
  dataBatch: document.getElementById("dataBatch"),
  dataBatchTitle: document.getElementById("dataBatchTitle"),
  dataBatchNotes: document.getElementById("dataBatchNotes"),
  dataBatchTable: document.getElementById("dataBatchTable"),
  // The boxes of 查找替换, the first cells a tool changes, and 统一写法… on the module's first line.
  dataReplace: document.getElementById("dataReplace"),
  dataReplaceFind: document.getElementById("dataReplaceFind"),
  dataReplaceWith: document.getElementById("dataReplaceWith"),
  dataReplaceScope: document.getElementById("dataReplaceScope"),
  dataReplaceWhole: document.getElementById("dataReplaceWhole"),
  dataReplaceCase: document.getElementById("dataReplaceCase"),
  dataBatchSamples: document.getElementById("dataBatchSamples"),
  dataStandardize: document.getElementById("dataStandardize"),
  dataBatchMore: document.getElementById("dataBatchMore"),
  dataBatchSummary: document.getElementById("dataBatchSummary"),
  dataBatchApply: document.getElementById("dataBatchApply"),
  dataBatchCancel: document.getElementById("dataBatchCancel"),
  dataBatchAskConfirm: document.getElementById("dataBatchAskConfirm"),
  dataBatchAskCancel: document.getElementById("dataBatchAskCancel"),
  dataTableWrap: document.getElementById("dataTableWrap"),
  // The block's frame over the table, and what the pager's row has for it.
  dataRangeBox: document.getElementById("dataRangeBox"),
  dataCopyBox: document.getElementById("dataCopyBox"),
  dataRangeBar: document.getElementById("dataRangeBar"),
  dataRangeText: document.getElementById("dataRangeText"),
  dataRangeSums: document.getElementById("dataRangeSums"),
  dataRangeUndo: document.getElementById("dataRangeUndo"),
  dataRangeFill: document.getElementById("dataRangeFill"),
  dataAddRow: document.getElementById("dataAddRow"),
  dataRangeCopy: document.getElementById("dataRangeCopy"),
  dataRangeClear: document.getElementById("dataRangeClear"),
  dataRangeWhole: document.getElementById("dataRangeWhole"),
  dataFillOther: document.getElementById("dataFillOther"),
  dataFind: document.getElementById("dataFind"),
  dataFindText: document.getElementById("dataFindText"),
  dataFindCount: document.getElementById("dataFindCount"),
  dataFindNote: document.getElementById("dataFindNote"),
  dataFindAll: document.getElementById("dataFindAll"),
  dataFindPrev: document.getElementById("dataFindPrev"),
  dataFindNext: document.getElementById("dataFindNext"),
  dataFindReplace: document.getElementById("dataFindReplace"),
  dataFindClose: document.getElementById("dataFindClose"),
  dataSuggest: document.getElementById("dataSuggest"),
  dataFillBox: document.getElementById("dataFillBox"),
  dataFillHandle: document.getElementById("dataFillHandle"),
  dataCellMenu: document.getElementById("dataCellMenu"),
  dataCellMenuCut: document.getElementById("dataCellMenuCut"),
  dataCellMenuCopy: document.getElementById("dataCellMenuCopy"),
  dataCellMenuNames: document.getElementById("dataCellMenuNames"),
  dataCellMenuPaste: document.getElementById("dataCellMenuPaste"),
  dataCellMenuFill: document.getElementById("dataCellMenuFill"),
  dataCellMenuClear: document.getElementById("dataCellMenuClear"),
  dataCellMenuLine: document.getElementById("dataCellMenuLine"),
  dataCellMenuRows: document.getElementById("dataCellMenuRows"),
  dataWidthStyle: document.getElementById("dataWidthStyle"),
  dataRangeValueLabel: document.getElementById("dataRangeValueLabel"),
  dataRangeValue: document.getElementById("dataRangeValue"),
  dataRangeApply: document.getElementById("dataRangeApply"),
  dataRangeCancel: document.getElementById("dataRangeCancel"),
  dataRangeYes: document.getElementById("dataRangeYes"),
  dataRangeNo: document.getElementById("dataRangeNo"),
  // The line over the table, a refusal or the editor's keys, the selected cell's input and
  // the editor (both wait in their holder while no cell of the page drawn is selected).
  dataEditNotice: document.getElementById("dataEditNotice"),
  dataEditMessage: document.getElementById("dataEditMessage"),
  dataCellHolder: document.getElementById("dataCellHolder"),
  dataCellInput: document.getElementById("dataCellInput"),
  dataCellEditor: document.getElementById("dataCellEditor"),
  dataTable: document.getElementById("dataTable"),
  dataPageInfo: document.getElementById("dataPageInfo"),
  dataFirstPage: document.getElementById("dataFirstPage"),
  dataPrevPage: document.getElementById("dataPrevPage"),
  dataNextPage: document.getElementById("dataNextPage"),
  dataLastPage: document.getElementById("dataLastPage"),
  fieldTypeMenu: document.getElementById("fieldTypeMenu"),
  fieldTypeBackdrop: document.getElementById("fieldTypeBackdrop"),
  fieldTypeTitle: document.getElementById("fieldTypeTitle"),
  fieldTypeClose: document.getElementById("fieldTypeClose"),
  fieldTypeItems: document.getElementById("fieldTypeItems"),
  statisticsSection: document.getElementById("statisticsSection"),
  statisticsScope: document.getElementById("statisticsScope"),
  statisticsContainsNote: document.getElementById("statisticsContainsNote"),
  statisticsTypeNotice: document.getElementById("statisticsTypeNotice"),
  statisticsTypes: document.getElementById("statisticsTypes"),
  statisticsCards: document.getElementById("statisticsCards"),
  statisticsMore: document.getElementById("statisticsMore"),
  sidebarSearch: document.getElementById("sidebarSearch"),
  sidebarSearchEmpty: document.getElementById("sidebarSearchEmpty"),
  // The cleaned table's option and the change list's link.
  cleanedExportCount: document.getElementById("cleanedExportCount"),
  cleanedExportDataOnly: document.getElementById("cleanedExportDataOnly"),
  cleanedExportQuotes: document.getElementById("cleanedExportQuotes"),
  exportFormatCsv: document.getElementById("exportFormatCsv"),
  exportFormatXlsx: document.getElementById("exportFormatXlsx"),
  cleanedExportFile: document.getElementById("cleanedExportFile"),
  exportCleaned: document.getElementById("exportCleaned"),
  changesExportCount: document.getElementById("changesExportCount"),
  changesExportNote: document.getElementById("changesExportNote"),
  changesExportFile: document.getElementById("changesExportFile"),
  exportEditChanges: document.getElementById("exportEditChanges"),
  reportExportFile: document.getElementById("reportExportFile"),
  exportOpen: document.getElementById("exportOpen"),
  exportBackdrop: document.getElementById("exportBackdrop"),
  exportPanel: document.getElementById("exportPanel"),
  exportPanelClose: document.getElementById("exportPanelClose"),
  cleanedExportStatus: document.getElementById("cleanedExportStatus"),
  changesExportStatus: document.getElementById("changesExportStatus"),
  exportHtmlReport: document.getElementById("exportHtmlReport"),
  reportExportStatus: document.getElementById("reportExportStatus"),
  // The language switch, in the top bar of the upload page and at the sidebar's foot.
  languageSwitch: document.getElementById("languageSwitch"),
  sidebarLanguageSwitch: document.getElementById("sidebarLanguageSwitch"),
  // 换一个工作表: one button and list in the sidebar and one on the upload page (the same
  // markup, ids prefixed by the place).
  sidebarSheetToggle: document.getElementById("sidebarSheetToggle"),
  sidebarSheetPanel: document.getElementById("sidebarSheetPanel"),
  sidebarSheetList: document.getElementById("sidebarSheetList"),
  sidebarSheetMessage: document.getElementById("sidebarSheetMessage"),
  sidebarSheetLine: document.getElementById("sidebarSheetLine"),
  uploadSheetToggle: document.getElementById("uploadSheetToggle"),
  uploadSheetPanel: document.getElementById("uploadSheetPanel"),
  uploadSheetList: document.getElementById("uploadSheetList"),
  uploadSheetMessage: document.getElementById("uploadSheetMessage")
};

function resetAnalysisState() {
  // What is open closes first, while its state is still there.
  closeFieldTypeMenu({ focus: false });
  closeExportPanel({ focus: false });
  // The open sheet of 怎么操作 is closed by clearDataArea() below, which gives back what it made inert.
  Object.assign(state, createAnalysisState(), { dataHowToSheet: state.dataHowToSheet });
  setFieldNames(state.fieldNames);
  clearStatisticsCards();
  clearCheckupToast();
  clearSheetSwitches();

  document.body.classList.remove("has-results");
  clearExportStatuses();

  dom.sourceName.textContent = "";
  dom.sourceName.removeAttribute("title");
  dom.topbarFileName.textContent = "";
  dom.topbarFileName.removeAttribute("title");
  dom.sidebarFileSize.textContent = "";
  dom.printFileLine.textContent = "";
  dom.sidebarFieldCount.textContent = "";
  dom.sidebarFieldList.innerHTML = "";
  dom.sidebarFieldList.classList.remove("hidden");
  dom.sidebarSearch.value = "";
  dom.sidebarSearch.classList.add("hidden");
  dom.sidebarSearchEmpty.textContent = "";
  dom.sidebarSearchEmpty.classList.add("hidden");
  dom.sidebarFieldsToggle.setAttribute("aria-expanded", "true");
  dom.sidebarHeaderLine.classList.add("hidden");
  dom.sidebarHeaderText.textContent = "";
  dom.headerHint.classList.add("hidden");
  dom.headerHintText.textContent = "";
  dom.headerHintNote.textContent = "";
  dom.sidebarTypeNotice.innerHTML = "";
  dom.sidebarTypeNotice.classList.add("hidden");
  dom.sidebarTypesRow.classList.add("hidden");
  dom.sidebarTypesValue.textContent = "";
  dom.sidebarChangesRow.classList.add("hidden");
  dom.sidebarChangesValue.textContent = "";
  document.body.classList.remove("sidebar-open", "sidebar-closed");
  syncSidebarToggle();
  resetStatusNote();
  dom.statusNoteSummary.textContent = "";
  statusMessage = null;
  dom.returnToAnalysis.classList.add("hidden");
  writeLanguageText(dom.returnToAnalysis, "");
  writeLanguageText(dom.reportTitle, () => L("数据分析工作区", "Analysis workspace"));
  renderCheckup();
  clearDataArea();
  dom.statisticsContainsNote.innerHTML = "";
  dom.statisticsContainsNote.classList.add("hidden");
  dom.statisticsTypeNotice.innerHTML = "";
  dom.statisticsTypeNotice.classList.add("hidden");
  renderDataBatch();
  dom.excelWorkbookName.textContent = "";
  dom.excelSheetSelect.innerHTML = "";
  writeOneOffMessage(dom.sheetSelectionMessage, "sheet-selection-message", "");
  dom.sheetSelectionPanel.classList.add("hidden");
  document.body.classList.remove("choosing-header");
  dom.headerPicker.classList.add("hidden");
  dom.headerPickerRows.innerHTML = "";
  dom.headerPickerPreview.innerHTML = "";
  writeOneOffMessage(dom.headerPickerMessage, "header-picker-message", "");
  showModule("overviewSection", { quiet: true });
  dom.results.classList.add("hidden");
  updateAnalysisScope();
  updateExportButtons();
}
