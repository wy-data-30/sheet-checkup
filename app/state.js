// 应用状态：state（全部字段）、dom（页面元素）和换文件时的清空 resetAnalysisState()。新字段在这里定义，也在这里清空。

const state = {
  rows: [],
  // v3.1.0: rows left out of the analysis, as indexes into state.rows, each kind sorted.
  // exclusionSourceRows is the state.rows they belong to; includedRows the rows counted in the
  // analysis (state.rows itself while nothing is left out). Every commit replaces them.
  excludedRows: { suspectedTotal: [], duplicateRows: [] },
  exclusionSourceRows: null,
  includedRows: null,
  // findRepeatedRowIndexes() of state.rows, made the first time it is needed (never on import),
  // kept until the next import; repeatedRowSource is the state.rows it was made from.
  repeatedRowIndexes: null,
  repeatedRowSource: null,
  // What the last setRowExclusion() did, for its message: { kind, on, rows, changed, before,
  // after }, or null.
  lastExclusion: null,
  // v4.0.0: the editing layer (edits.js). baseRows: the rows as imported, never changed; state.rows is
  // the edited table the checks read (v4.1.0 ②a: a deleted row is a blank stand-in there). cellEdits: row index -> Object.create(null) of { field: text now } (only cells that
  // differ from the import); deletedRows, droppedFields: Sets; userExcluded: the rows the user asked to
  // leave out, by kind; editSteps / editPosition: the steps and how many are in effect (editStepSerial
  // numbers them); dataVersion / columnVersions: +1 per step, undo or redo; baseDateOrders: each date
  // column's day / month order at import (D4); recheckPending: null (changes waiting, v4.0.0 ⑦);
  // checkedSteps: the step ids in effect at the last check; exportedFingerprint: at the last export of
  // the cleaned table; sourceColumns: for v4.3.0. resetEditState() clears them, every commit replaces them.
  baseRows: [],
  baseParseWarnings: [],
  cellEdits: new Map(),
  deletedRows: new Set(),
  droppedFields: new Set(),
  userExcluded: { suspectedTotal: new Set(), duplicateRows: new Set() },
  editSteps: [],
  editPosition: 0,
  editStepSerial: 0,
  dataVersion: 0,
  columnVersions: new Map(),
  baseDateOrders: Object.create(null),
  recheckPending: null,
  checkedSteps: "",
  exportedFingerprint: null,
  sourceColumns: null,
  sourceHasFormulaErrors: false,
  dateCellFields: new Set(),
  excludedAgain: null,
  // v4.1.0 ②a: getDisplayRows()'s copies, by the array they come from (resetEditState() renews it).
  displayRowsCache: new WeakMap(),
  // v4.0.0 ③: the 数据 module's selected cell and open editor, the line over its table (what the last
  // change did, as codes: never sentences), and a 下一处 / 上一处 click already done by its press.
  dataCell: null,
  dataCellEdit: null,
  // v4.2.0 ⑤: the cell selected before the focus left the cells; the cell the column menu was opened from.
  dataCellLast: null,
  dataColumnMenuCell: null,
  // 怎么操作: null as the window is wide, or what the user chose (until another file); on a phone the open
  // sheet { inerted }.
  dataHowTo: null,
  dataHowToSheet: null,
  // v4.2.0 ⑥: 只看有问题的行: the rows listed, { rows (indexes into state.rows, in order), positions (index →
  // its place among them) }, or null: every row.
  dataView: null,
  dataEditNotice: null,
  dataJumpStepTaken: false,
  // v4.1.0 ③: the open 一起改 panel, or null (see openDataBatch()).
  dataBatch: null,
  // ⑤: the row (index into state.rows) whose menu is open, or null; a press on a row cell that already
  // opened its menu (the editor was open), so the click that follows does not close it again.
  dataRowMenu: null,
  dataRowMenuTaken: false,
  // v4.1.0 ⑤: the rows chosen by their numbers: { rows (Set of indexes), anchor (where a Shift range starts) }.
  dataRowPick: null,
  // ⑥: the column (position in state.fields) whose menu is open, or null; taken as the row's.
  dataColumnMenu: null,
  dataColumnMenuTaken: false,
  fields: [],
  profiles: [],
  numericStats: [],
  qualityNumericStats: [],
  categoryStats: [],
  duplicateRows: 0,
  // v3.4.0: the groups of exactly repeated rows countDuplicateRows() found on import (every row
  // of each group, the kept one too); only imports replace it.
  duplicateRowGroups: [],
  // v3.4.0: buildCheckupSummary(), made on commit, rebuild (field configuration, placeholder
  // confirmations) and after rows are left out or brought back.
  checkupSummary: null,
  // v3.4.0 commit 4: buildCheckupCardData() of checkupSummary, made with it (figures, rows and values;
  // the words are written when drawn, so a language switch reads no row).
  checkupCards: null,
  // v3.4.0 commit 5: buildCheckupOtherData() (其他发现) and buildCheckupCheckedData() (查过的项目), made
  // with the checkup counts; figures only.
  checkupOthers: null,
  checkupChecked: null,
  // v3.4.0 commit 6: 已处理 (buildCheckupHandledData(), made with the checkup counts) and the
  // toast's undo ({ undo } while a toast of a first-screen operation shows, otherwise null).
  checkupHandled: null,
  checkupToast: null,
  // buildIdDuplicateSummary() of the original rows; imports and field
  // configuration rebuild it.
  idDuplicates: [],
  // v3.4.0: field -> every row of its duplicate values, ascending (buildIdDuplicateSummary()'s
  // sixth argument), replaced with state.idDuplicates; the checkup's 编号重复 reads it.
  idDuplicateRowIndexes: new Map(),
  // v3.4.1: what buildIdDuplicateSummary() keeps for the quality layer (its seventh argument); the
  // quality layer of the rows in analysis (null while no row is left out) and its per-import cache.
  idDuplicateKeep: new Map(),
  qualityLayer: null,
  qualityLayerCache: null,
  // v3.4.1: profile -> { confirmedKeys, results } of previewPlaceholderConfirmation(); every
  // commit replaces it, a rebuilt profile is a new object and starts empty.
  placeholderPreviews: new WeakMap(),
  // Field -> placeholder keys confirmed as missing. Every commit replaces it with
  // an empty object.
  placeholderConfirmations: Object.create(null),
  // buildPlaceholderSummary() of the original rows; imports and field
  // configuration rebuild it.
  placeholders: [],
  // buildNumericLookingSummary() of the profiles; imports, field configuration
  // and placeholder confirmations rebuild it.
  numericLooking: [],
  // findTotalLabelRows() of the original rows; only imports replace it.
  totalLabelRows: [],
  // buildSuspectedTotalSummary() of the original rows; imports, field configuration and
  // placeholder confirmations rebuild it.
  suspectedTotals: [],
  // v3.3.0: the labelled rows the totals check ended with (checkSuspectedTotals()), without
  // the label groups that mostly do not add up; written with suspectedTotals, for "另有 N 行".
  suspectedTotalLabelCount: 0,
  // v3.4.0 (R7): the indexes of those labelled rows (checkSuspectedTotals()); 写着合计但对不上 is them
  // without the suspected totals. Written with suspectedTotals, cleared with them.
  suspectedTotalLabelIndexes: [],
  // Row object -> { field: "#DIV/0!" }, set only by commitTabularData() from an Excel
  // import; those cells read as "" and count as missing.
  sourceFormulaErrors: new WeakMap(),
  // buildFormulaErrorSummary() of the imported rows; only imports replace it.
  formulaErrors: [],
  // Row object -> { field: true } for Excel date cells, which read as YYYY-MM-DD text; set
  // only by commitTabularData() from an Excel import.
  sourceDateCells: new WeakMap(),
  // buildDateStyleSummary(), buildConstantFieldSummary() and buildLookAlikeSummary(); imports,
  // field configuration and placeholder confirmations rebuild them.
  dateStyles: [],
  constantFields: [],
  lookAlikes: [],
  // createFormatScans(): what those summaries read from the rows; only imports replace it.
  formatScans: createFormatScans(),
  // Field -> typeKey applied by the user that differs from the automatic type.
  // Placeholder confirmations keep these types; "恢复自动识别" clears them.
  manualFieldTypes: Object.create(null),
  totalMissing: 0,
  parseWarnings: [],
  numberFormatHints: Object.create(null),
  // null, or { headerRowNumber, skippedRows: [{ rowNumber, preview }] } when the
  // import skipped title rows above the header. Only imports replace it.
  headerDetection: null,
  // Row object -> file row (Excel row, or the CSV line where the record starts),
  // set only by commitTabularData(); read it through getSourceRowNumber().
  sourceRowNumbers: new WeakMap(),
  // v3.5.0: the 数据 module's page (1-based); renderDataArea() clamps it. An import goes back to
  // page 1; field configuration and rows left out keep it (the rows stay the same).
  dataPage: 1,
  // File row → index into the rows of the 数据 module, made when 跳到第 N 行 is first used (not on
  // import) and forgotten with the import.
  dataRowIndex: null,
  // The bar of the 数据 module that goes from place to place (口径 C), or null: { cardKind (the card it
  // was opened from, or null), category (a problem category, or null for everything on the card),
  // items [{ index, field (null: the whole row) }] in row then column order, rowCount, marks (index →
  // the fields to mark, null for the row), position, wanted (the last place the user went to; a
  // shorter list shows its last place, and a list that grows back goes back to it), notes }.
  dataJump: null,
  // listProblemCategories() as of the last renderQuality(): the 查看 buttons carry an
  // index into it.
  problemCategories: [],
  // The open problem-row viewer, or null: { category: { kind, field, key }, page,
  // list } with list from listProblemRows(), kept while it is open. Imports close it;
  // field configuration and placeholder confirmations list it again.
  problemView: null,
  // The 查看 button that opened the viewer, for the focus when it closes.
  problemViewOpener: null,
  // v3.4.1: set only while a click leaves rows out or brings them back: the open viewer stays on its
  // page (problemViewKeepPage), and a category emptied from the viewer's own strip stays open
  // (problemViewKeepEmpty, that category; the view then has emptyKind).
  problemViewKeepPage: false,
  problemViewKeepEmpty: null,
  // v4.2.0 ②: the open menu of the five types: null, or { field, place, sheet, inerted }; the last change of a
  // type, for its sentence: null, { kind: "changed", place, field, typeKey, from, restored, again }, { kind:
  // "restored", place, count, restored, again } or { kind: "running", place, field, typeKey } (codes only,
  // contract 26); the change a large table waits a frame for: null or { rows }.
  fieldTypeMenu: null,
  exportPanel: null,
  fieldTypeNotice: null,
  fieldTypeRun: null,
  pendingExcel: null,
  // v3.2.1: { bytes, fileName, sheetNames } of the Excel file with more than one worksheet under
  // analysis, for 换一个工作表; null for a CSV, a single-sheet file and after every reset.
  keptExcel: null,
  activeFileReader: null,
  activeImportId: 0,
  // v4.2.0 ③: the statistics page. stale: its cards wait until the page shows; view: the kind of column shown
  // ("all" or a type), how many cards, the text columns opened to ten; reads: what each drawn card counted, kept
  // until the next refresh.
  statisticsStale: false,
  statisticsView: { type: "all", shown: 30, opened: new Set() },
  statisticsReads: new Map(),
  sourceFileName: "",
  sourceSheetName: "",
  sourceType: "",
  analysisCompletedAt: null,
  // v3.0.0: the import's message { message, tone, hasNote, summary }, set by every commit and
  // put back by returnToAnalysis(); a new import (resetAnalysisState()) clears it.
  importStatus: null,
  // v3.0.0: the module shown when 换一个文件 left the workspace, for returnToAnalysis().
  returnModule: null
};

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
  sidebarFieldsToggle: document.getElementById("sidebarFieldsToggle"),
  sidebarFieldCount: document.getElementById("sidebarFieldCount"),
  sidebarFieldList: document.getElementById("sidebarFieldList"),
  sidebarTypeNotice: document.getElementById("sidebarTypeNotice"),
  sidebarTypesRow: document.getElementById("sidebarTypesRow"),
  sidebarTypesValue: document.getElementById("sidebarTypesValue"),
  sidebarTypesRestore: document.getElementById("sidebarTypesRestore"),
  sidebarHeaderRow: document.getElementById("sidebarHeaderRow"),
  sidebarHeaderValue: document.getElementById("sidebarHeaderValue"),
  sidebarPlaceholderRow: document.getElementById("sidebarPlaceholderRow"),
  sidebarPlaceholderValue: document.getElementById("sidebarPlaceholderValue"),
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
  checkupToastUndo: document.getElementById("checkupToastUndo"),
  checkupHandledSection: document.getElementById("checkupHandledSection"),
  checkupHandled: document.getElementById("checkupHandled"),
  // v4.2.0 ⑤: what is over the table, its one-off sentences, the table with 怎么操作 beside it, the pager.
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
  // v4.0.0 ④: the module (its keys), undo, redo, the changes' button and their list.
  dataSection: document.getElementById("dataSection"),
  dataUndo: document.getElementById("dataUndo"),
  dataRedo: document.getElementById("dataRedo"),
  dataChanges: document.getElementById("dataChanges"),
  dataChangeList: document.getElementById("dataChangeList"),
  dataChangeItems: document.getElementById("dataChangeItems"),
  // ⑧: 导出整理好的表 on the bar, 导出改动清单 under the list.
  dataChangeExport: document.getElementById("dataChangeExport"),
  // ⑤: a row's menu, its item and its note.
  dataRowMenu: document.getElementById("dataRowMenu"),
  dataRowMenuAction: document.getElementById("dataRowMenuAction"),
  dataRowMenuNote: document.getElementById("dataRowMenuNote"),
  // v4.1.0 ⑤: 恢复这 N 行, for the deleted rows among those chosen.
  dataRowMenuRestore: document.getElementById("dataRowMenuRestore"),
  // ⑥: a column name's menu, its item and its note; the bar's 去掉这一列.
  dataColumnMenu: document.getElementById("dataColumnMenu"),
  // v4.1.0 ⑥: its tools, and the line before 去掉这一列.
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
  dataJumpBar: document.getElementById("dataJumpBar"),
  dataJumpDot: document.getElementById("dataJumpDot"),
  dataJumpKind: document.getElementById("dataJumpKind"),
  dataJumpCategory: document.getElementById("dataJumpCategory"),
  dataJumpField: document.getElementById("dataJumpField"),
  dataJumpPosition: document.getElementById("dataJumpPosition"),
  dataJumpNote: document.getElementById("dataJumpNote"),
  dataJumpPrev: document.getElementById("dataJumpPrev"),
  dataJumpNext: document.getElementById("dataJumpNext"),
  dataJumpBack: document.getElementById("dataJumpBack"),
  dataJumpClose: document.getElementById("dataJumpClose"),
  dataJumpExclusion: document.getElementById("dataJumpExclusion"),
  dataJumpExclusionText: document.getElementById("dataJumpExclusionText"),
  dataJumpExclusionAction: document.getElementById("dataJumpExclusionAction"),
  dataJumpMessage: document.getElementById("dataJumpMessage"),
  dataJumpLive: document.getElementById("dataJumpLive"),
  // v4.1.0 ③: the 一起改 panel.
  dataBatch: document.getElementById("dataBatch"),
  dataBatchTitle: document.getElementById("dataBatchTitle"),
  dataBatchNotes: document.getElementById("dataBatchNotes"),
  dataBatchTable: document.getElementById("dataBatchTable"),
  // v4.1.0 ⑥: the boxes of 查找替换, the first cells a tool changes, and 统一写法… on the module's first line.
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
  // v4.0.0 ③: the line over the table, a refusal or the editor's keys, the selected cell's input and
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
  qualityScopeNote: document.getElementById("qualityScopeNote"),
  qualityAside: document.getElementById("qualityAside"),
  qualityAsideExcluded: document.getElementById("qualityAsideExcluded"),
  qualityAsideEdited: document.getElementById("qualityAsideEdited"),
  qualityAsideEditedExcluded: document.getElementById("qualityAsideEditedExcluded"),
  duplicateExclusion: document.getElementById("duplicateExclusion"),
  duplicateExclusionText: document.getElementById("duplicateExclusionText"),
  duplicateExclusionAction: document.getElementById("duplicateExclusionAction"),
  duplicateExclusionMessage: document.getElementById("duplicateExclusionMessage"),
  suspectedTotalExcludedNote: document.getElementById("suspectedTotalExcludedNote"),
  suspectedTotalMessage: document.getElementById("suspectedTotalMessage"),
  suspectedTotalTitle: document.getElementById("suspectedTotalTitle"),
  statisticsSection: document.getElementById("statisticsSection"),
  statisticsScope: document.getElementById("statisticsScope"),
  statisticsContainsNote: document.getElementById("statisticsContainsNote"),
  statisticsTypeNotice: document.getElementById("statisticsTypeNotice"),
  statisticsTypes: document.getElementById("statisticsTypes"),
  statisticsCards: document.getElementById("statisticsCards"),
  statisticsMore: document.getElementById("statisticsMore"),
  sidebarSearch: document.getElementById("sidebarSearch"),
  sidebarSearchEmpty: document.getElementById("sidebarSearchEmpty"),
  qualitySection: document.getElementById("qualitySection"),
  qualitySummary: document.getElementById("qualitySummary"),
  parseWarningSummary: document.getElementById("parseWarningSummary"),
  problemRowsMessage: document.getElementById("problemRowsMessage"),
  problemRowsSection: document.getElementById("problemRowsSection"),
  problemRowsTitle: document.getElementById("problemRowsTitle"),
  problemRowsClose: document.getElementById("problemRowsClose"),
  problemRowsExport: document.getElementById("problemRowsExport"),
  problemRowsExportStatus: document.getElementById("problemRowsExportStatus"),
  problemRowsCategory: document.getElementById("problemRowsCategory"),
  problemRowsSummary: document.getElementById("problemRowsSummary"),
  problemRowsExclusion: document.getElementById("problemRowsExclusion"),
  problemRowsExclusionText: document.getElementById("problemRowsExclusionText"),
  problemRowsExclusionAction: document.getElementById("problemRowsExclusionAction"),
  problemRowsTable: document.getElementById("problemRowsTable"),
  problemRowsTableWrap: document.getElementById("problemRowsTableWrap"),
  problemRowsPager: document.getElementById("problemRowsPager"),
  problemRowsFirstPage: document.getElementById("problemRowsFirstPage"),
  problemRowsPrevPage: document.getElementById("problemRowsPrevPage"),
  problemRowsNextPage: document.getElementById("problemRowsNextPage"),
  problemRowsLastPage: document.getElementById("problemRowsLastPage"),
  qualityTable: document.getElementById("qualityTable"),
  outlierTable: document.getElementById("outlierTable"),
  suspectedTotalSection: document.getElementById("suspectedTotalSection"),
  suspectedTotalDetails: document.getElementById("suspectedTotalDetails"),
  formulaErrorSection: document.getElementById("formulaErrorSection"),
  formulaErrorDetails: document.getElementById("formulaErrorDetails"),
  numberConversionSection: document.getElementById("numberConversionSection"),
  numberConversionDetails: document.getElementById("numberConversionDetails"),
  numericLookingSection: document.getElementById("numericLookingSection"),
  numericLookingDetails: document.getElementById("numericLookingDetails"),
  dateStyleSection: document.getElementById("dateStyleSection"),
  dateStyleDetails: document.getElementById("dateStyleDetails"),
  constantFieldSection: document.getElementById("constantFieldSection"),
  constantFieldDetails: document.getElementById("constantFieldDetails"),
  lookAlikeSection: document.getElementById("lookAlikeSection"),
  lookAlikeDetails: document.getElementById("lookAlikeDetails"),
  placeholderDetails: document.getElementById("placeholderDetails"),
  placeholderMessage: document.getElementById("placeholderMessage"),
  idDuplicateDetails: document.getElementById("idDuplicateDetails"),
  // v4.0.0 ⑧: the cleaned table's option and the change list's link.
  cleanedExportCount: document.getElementById("cleanedExportCount"),
  cleanedExportTotals: document.getElementById("cleanedExportTotals"),
  cleanedExportDataOnly: document.getElementById("cleanedExportDataOnly"),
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
  // v3.2.0: the language switch, in the top bar of the upload page and at the sidebar's foot.
  languageSwitch: document.getElementById("languageSwitch"),
  sidebarLanguageSwitch: document.getElementById("sidebarLanguageSwitch"),
  // v3.2.1 换一个工作表: one button and list in the sidebar and one on the upload page (the same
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
  state.statisticsView = createStatisticsView();
  state.statisticsReads = new Map();
  clearStatisticsCards();
  state.rows = [];
  state.excludedRows = { suspectedTotal: [], duplicateRows: [] };
  state.exclusionSourceRows = null;
  state.includedRows = null;
  state.repeatedRowIndexes = null;
  state.repeatedRowSource = null;
  state.lastExclusion = null;
  resetEditState();
  state.fields = [];
  state.profiles = [];
  state.numericStats = [];
  state.qualityNumericStats = [];
  state.categoryStats = [];
  state.duplicateRows = 0;
  state.duplicateRowGroups = [];
  state.checkupSummary = null;
  state.checkupCards = null;
  state.checkupOthers = null;
  state.checkupChecked = null;
  state.checkupHandled = null;
  // A new import or another worksheet: the toast goes (it also clears state.checkupToast).
  clearCheckupToast();
  state.idDuplicates = [];
  state.idDuplicateRowIndexes = new Map();
  state.idDuplicateKeep = new Map();
  state.qualityLayer = null;
  state.qualityLayerCache = null;
  state.placeholderPreviews = new WeakMap();
  state.placeholderConfirmations = Object.create(null);
  state.placeholders = [];
  state.numericLooking = [];
  state.totalLabelRows = [];
  state.suspectedTotals = [];
  state.suspectedTotalLabelCount = 0;
  state.suspectedTotalLabelIndexes = [];
  state.formatScans = createFormatScans();
  state.dateStyles = [];
  state.constantFields = [];
  state.lookAlikes = [];
  state.sourceDateCells = new WeakMap();
  state.sourceFormulaErrors = new WeakMap();
  state.formulaErrors = [];
  state.manualFieldTypes = Object.create(null);
  state.totalMissing = 0;
  state.parseWarnings = [];
  state.numberFormatHints = Object.create(null);
  state.headerDetection = null;
  state.sourceRowNumbers = new WeakMap();
  state.problemCategories = [];
  closeFieldTypeMenu({ focus: false });
  state.fieldTypeNotice = null;
  state.fieldTypeRun = null;
  state.pendingExcel = null;
  // v3.2.1: the kept bytes go with the analysis (another file, the sample, an import error);
  // switchExcelSheet() holds them across its own reset and gives them back.
  state.keptExcel = null;
  clearSheetSwitches();
  state.sourceFileName = "";
  state.sourceSheetName = "";
  state.sourceType = "";
  state.analysisCompletedAt = null;

  document.body.classList.remove("has-results");
  closeExportPanel({ focus: false });
  clearExportStatuses();

  dom.sourceName.textContent = "";
  dom.sourceName.removeAttribute("title");
  dom.topbarFileName.textContent = "";
  dom.topbarFileName.removeAttribute("title");
  dom.sidebarFileSize.textContent = "";
  dom.sidebarFieldCount.textContent = "";
  dom.sidebarFieldList.innerHTML = "";
  dom.sidebarFieldList.classList.remove("hidden");
  dom.sidebarSearch.value = "";
  dom.sidebarSearch.classList.add("hidden");
  dom.sidebarSearchEmpty.textContent = "";
  dom.sidebarSearchEmpty.classList.add("hidden");
  dom.sidebarFieldsToggle.setAttribute("aria-expanded", "true");
  dom.sidebarHeaderRow.classList.add("hidden");
  dom.sidebarHeaderValue.textContent = "";
  dom.sidebarPlaceholderRow.classList.add("hidden");
  dom.sidebarPlaceholderValue.textContent = "";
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
  state.importStatus = null;
  state.returnModule = null;
  dom.returnToAnalysis.classList.add("hidden");
  writeLanguageText(dom.returnToAnalysis, "");
  writeLanguageText(dom.reportTitle, () => L("数据分析工作区", "Analysis workspace"));
  renderCheckup();
  clearDataArea();
  dom.qualitySummary.innerHTML = "";
  dom.parseWarningSummary.innerHTML = "";
  dom.parseWarningSummary.classList.add("hidden");
  renderRowNoteSection(dom.suspectedTotalSection, dom.suspectedTotalDetails, []);
  dom.suspectedTotalSection.classList.remove("is-excluded");
  dom.suspectedTotalExcludedNote.textContent = "";
  dom.suspectedTotalExcludedNote.classList.add("hidden");
  setExclusionMessage("suspectedTotal", "");
  dom.qualityScopeNote.textContent = "";
  dom.qualityScopeNote.classList.add("hidden");
  dom.qualityAside.classList.remove("hidden");
  dom.qualityAsideExcluded.classList.add("hidden");
  dom.qualityAsideEdited.classList.add("hidden");
  dom.qualityAsideEditedExcluded.classList.add("hidden");
  dom.duplicateExclusion.classList.add("hidden");
  dom.duplicateExclusionText.textContent = "";
  dom.duplicateExclusionAction.innerHTML = "";
  setExclusionMessage("duplicateRows", "");
  dom.statisticsContainsNote.innerHTML = "";
  dom.statisticsContainsNote.classList.add("hidden");
  dom.statisticsTypeNotice.innerHTML = "";
  dom.statisticsTypeNotice.classList.add("hidden");
  renderRowNoteSection(dom.formulaErrorSection, dom.formulaErrorDetails, []);
  renderRowNoteSection(dom.dateStyleSection, dom.dateStyleDetails, []);
  renderNumberNoteSection(dom.constantFieldSection, dom.constantFieldDetails, []);
  renderRowNoteSection(dom.lookAlikeSection, dom.lookAlikeDetails, []);
  hideProblemView();
  renderDataBatch();
  dom.qualityTable.innerHTML = "";
  dom.outlierTable.innerHTML = "";
  dom.outlierTable.classList.remove("is-empty-table");
  dom.idDuplicateDetails.innerHTML = "";
  dom.idDuplicateDetails.classList.remove("is-empty");
  dom.placeholderDetails.innerHTML = "";
  dom.placeholderDetails.classList.remove("is-empty");
  setPlaceholderMessage("");
  dom.excelWorkbookName.textContent = "";
  dom.excelSheetSelect.innerHTML = "";
  writeOneOffMessage(dom.sheetSelectionMessage, "sheet-selection-message", "");
  dom.sheetSelectionPanel.classList.add("hidden");
  showModule("overviewSection", { quiet: true });
  dom.results.classList.add("hidden");
  updateAnalysisScope();
  updateExportButtons();
}

