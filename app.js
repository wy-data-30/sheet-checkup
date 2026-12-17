// 应用状态与界面：state 和 dom 映射、导入 / 筛选 / 字段配置三条刷新路径，以及体检结果、数据区（整份文件，分页）、字段、质量（含问题行查看区）、统计、图表（含图表下的分类 / 趋势结论）和自定义分析的渲染。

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
  // Suspected totals a rebuild brought back into the analysis in this import (indexes), so the
  // next rebuild that flags one again can say so once.
  restoredTotalRows: new Set(),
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
  filteredRows: null,
  filterSourceRows: null,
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
  // confirmations) and after rows are left out or brought back; filters do not change it.
  checkupSummary: null,
  // v3.4.0 commit 4: buildCheckupCardData() of checkupSummary, made with it (figures, rows and values;
  // the words are written when drawn, so filters and language switches read no row).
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
  // configuration rebuild it, filters do not.
  idDuplicates: [],
  // v3.4.0: field -> every row of its duplicate values, ascending (buildIdDuplicateSummary()'s
  // sixth argument), replaced with state.idDuplicates; the checkup's 编号重复 reads it.
  idDuplicateRowIndexes: new Map(),
  // v3.4.1: what buildIdDuplicateSummary() keeps for the quality layer (its seventh argument); the
  // quality layer of the rows in analysis (null while no row is left out) and its per-import cache.
  idDuplicateKeep: new Map(),
  qualityLayer: null,
  qualityLayerCache: null,
  // v3.4.1 (A3): profile -> the sorted numbers of the whole-file statistics (buildNumericStats()'s
  // keepSorted); every commit and rebuild replaces it.
  qualitySortedNumbers: new WeakMap(),
  // v3.4.1: profile -> { confirmedKeys, results } of previewPlaceholderConfirmation(); every
  // commit replaces it, a rebuilt profile is a new object and starts empty.
  placeholderPreviews: new WeakMap(),
  // Field -> placeholder keys confirmed as missing. Every commit replaces it with
  // an empty object; filters never change it.
  placeholderConfirmations: Object.create(null),
  // buildPlaceholderSummary() of the original rows; imports and field
  // configuration rebuild it, filters do not.
  placeholders: [],
  // buildNumericLookingSummary() of the profiles; imports, field configuration
  // and placeholder confirmations rebuild it, filters do not.
  numericLooking: [],
  // findTotalLabelRows() of the original rows; only imports replace it.
  totalLabelRows: [],
  // buildSuspectedTotalSummary() of the original rows; imports, field configuration and
  // placeholder confirmations rebuild it, filters do not.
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
  // field configuration and placeholder confirmations rebuild them, filters do not.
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
  // page 1; filters, field configuration and rows left out keep it (the rows stay the same).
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
  // field configuration and placeholder confirmations list it again; filters never.
  problemView: null,
  // The 查看 button that opened the viewer, for the focus when it closes.
  problemViewOpener: null,
  // v3.4.1: set only while a click leaves rows out or brings them back: the open viewer stays on its
  // page (problemViewKeepPage), and a category emptied from the viewer's own strip stays open
  // (problemViewKeepEmpty, that category; the view then has emptyKind).
  problemViewKeepPage: false,
  problemViewKeepEmpty: null,
  fieldTypeDrafts: Object.create(null),
  pendingExcel: null,
  // v3.2.1: { bytes, fileName, sheetNames } of the Excel file with more than one worksheet under
  // analysis, for 换一个工作表; null for a CSV, a single-sheet file and after every reset.
  keptExcel: null,
  activeFileReader: null,
  activeImportId: 0,
  charts: {},
  // v3.5.1: true while the three charts of the charts module wait to be drawn (refreshCharts()).
  chartsStale: false,
  sourceFileName: "",
  sourceSheetName: "",
  sourceType: "",
  analysisCompletedAt: null,
  chartInsights: { category: "", trend: "" },
  // v3.2.0: the figures behind chartInsights.trend (computeTrendInsight()), or null.
  trendInsightData: null,
  customAnalysis: null,
  // v3.0.0: the import's message { message, tone, hasNote, summary }, set by every commit and
  // put back by returnToAnalysis(); a new import (resetAnalysisState()) clears it.
  importStatus: null,
  // v3.0.0: the module shown when 换一个文件 left the workspace, for returnToAnalysis().
  returnModule: null,
  // v3.0.0 F2: the field table's search and type filter (more than 20 fields). Applying the
  // field configuration keeps them; imports and resets clear them. Nothing is stored.
  schemaFilter: { query: "", kind: "all" },
  filters: {
    category: null,
    numeric: null,
    date: null
  },
  categoryFilterOptions: [],
  categoryFilterDraftValues: new Set()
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
  sidebarFilterSummary: document.getElementById("sidebarFilterSummary"),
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
  globalClearFilters: document.getElementById("globalClearFilters"),
  overviewCards: document.getElementById("overviewCards"),
  checkupPanel: document.getElementById("checkupPanel"),
  checkupTotal: document.getElementById("checkupTotal"),
  checkupExportReport: document.getElementById("checkupExportReport"),
  checkupBar: document.getElementById("checkupBar"),
  checkupLegend: document.getElementById("checkupLegend"),
  checkupNeeds: document.getElementById("checkupNeeds"),
  checkupOverlap: document.getElementById("checkupOverlap"),
  checkupCards: document.getElementById("checkupCards"),
  checkupOpenStats: document.getElementById("checkupOpenStats"),
  checkupOpenCharts: document.getElementById("checkupOpenCharts"),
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
  categoryChartInsight: document.getElementById("categoryChartInsight"),
  dateChartInsight: document.getElementById("dateChartInsight"),
  dataAreaNote: document.getElementById("dataAreaNote"),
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
  dataExportCleaned: document.getElementById("dataExportCleaned"),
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
  schemaTable: document.getElementById("schemaTable"),
  schemaFilter: document.getElementById("schemaFilter"),
  schemaSearch: document.getElementById("schemaSearch"),
  schemaKinds: document.getElementById("schemaKinds"),
  schemaFilterEmpty: document.getElementById("schemaFilterEmpty"),
  fieldConfigMessage: document.getElementById("fieldConfigMessage"),
  fieldConfigToolbar: document.getElementById("fieldConfigToolbar"),
  applyFieldConfig: document.getElementById("applyFieldConfig"),
  restoreAutoFieldTypes: document.getElementById("restoreAutoFieldTypes"),
  categoryFilterField: document.getElementById("categoryFilterField"),
  categoryFilterControls: document.getElementById("categoryFilterControls"),
  categoryFilterSearch: document.getElementById("categoryFilterSearch"),
  categoryFilterValues: document.getElementById("categoryFilterValues"),
  categoryFilterEmpty: document.getElementById("categoryFilterEmpty"),
  categoryFilterSelectionCount: document.getElementById("categoryFilterSelectionCount"),
  selectAllCategoryValues: document.getElementById("selectAllCategoryValues"),
  clearCategoryValues: document.getElementById("clearCategoryValues"),
  numericFilterField: document.getElementById("numericFilterField"),
  numericFilterMin: document.getElementById("numericFilterMin"),
  numericFilterMax: document.getElementById("numericFilterMax"),
  numericFilterRange: document.getElementById("numericFilterRange"),
  dateFilterField: document.getElementById("dateFilterField"),
  dateFilterStart: document.getElementById("dateFilterStart"),
  dateFilterEnd: document.getElementById("dateFilterEnd"),
  dateFilterRange: document.getElementById("dateFilterRange"),
  filterOriginalCount: document.getElementById("filterOriginalCount"),
  filterCurrentCount: document.getElementById("filterCurrentCount"),
  filterExcludedCount: document.getElementById("filterExcludedCount"),
  filterNotCountedItem: document.getElementById("filterNotCountedItem"),
  filterNotCountedCount: document.getElementById("filterNotCountedCount"),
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
  statisticsContainsNote: document.getElementById("statisticsContainsNote"),
  chartsContainsNote: document.getElementById("chartsContainsNote"),
  customContainsNote: document.getElementById("customContainsNote"),
  filterMessage: document.getElementById("filterMessage"),
  applyFilters: document.getElementById("applyFilters"),
  clearAllFilters: document.getElementById("clearAllFilters"),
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
  problemRowsDraftNote: document.getElementById("problemRowsDraftNote"),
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
  numericStatsTable: document.getElementById("numericStatsTable"),
  categoryStats: document.getElementById("categoryStats"),
  numericChartField: document.getElementById("numericChartField"),
  categoryChartField: document.getElementById("categoryChartField"),
  dateChartField: document.getElementById("dateChartField"),
  dateChartMetric: document.getElementById("dateChartMetric"),
  dateChartAggregate: document.getElementById("dateChartAggregate"),
  numericChartTitle: document.getElementById("numericChartTitle"),
  categoryChartTitle: document.getElementById("categoryChartTitle"),
  dateChartTitle: document.getElementById("dateChartTitle"),
  v2MetricField: document.getElementById("v2MetricField"),
  v2GroupField: document.getElementById("v2GroupField"),
  v2AggregateMethod: document.getElementById("v2AggregateMethod"),
  v2DateField: document.getElementById("v2DateField"),
  v2AnalyzeButton: document.getElementById("v2AnalyzeButton"),
  v2FieldPrompt: document.getElementById("v2FieldPrompt"),
  v2AnalysisResults: document.getElementById("v2AnalysisResults"),
  v2SummaryCards: document.getElementById("v2SummaryCards"),
  v2ResultSummary: document.getElementById("v2ResultSummary"),
  v2PrimaryTable: document.getElementById("v2PrimaryTable"),
  v2PrimaryTableTitle: document.getElementById("v2PrimaryTableTitle"),
  v2TopGroupTitle: document.getElementById("v2TopGroupTitle"),
  v2TrendTitle: document.getElementById("v2TrendTitle"),
  v2SumTable: document.getElementById("v2SumTable"),
  v2AvgTable: document.getElementById("v2AvgTable"),
  v2TrendCard: document.getElementById("v2TrendCard"),
  dataExportFilteredCount: document.getElementById("dataExportFilteredCount"),
  dataExportFilteredBefore: document.getElementById("dataExportFilteredBefore"),
  dataExportFilteredAfter: document.getElementById("dataExportFilteredAfter"),
  dataExportExcludedNote: document.getElementById("dataExportExcludedNote"),
  exportFilteredCsv: document.getElementById("exportFilteredCsv"),
  // v4.0.0 ⑧: the cleaned table's option and the change list's link.
  cleanedExportTitle: document.getElementById("cleanedExportTitle"),
  cleanedExportCount: document.getElementById("cleanedExportCount"),
  cleanedExportAfter: document.getElementById("cleanedExportAfter"),
  cleanedExportNote: document.getElementById("cleanedExportNote"),
  exportFormatCsv: document.getElementById("exportFormatCsv"),
  exportFormatXlsx: document.getElementById("exportFormatXlsx"),
  cleanedExportFormatNote: document.getElementById("cleanedExportFormatNote"),
  cleanedExportFile: document.getElementById("cleanedExportFile"),
  exportCleaned: document.getElementById("exportCleaned"),
  changesExportCount: document.getElementById("changesExportCount"),
  changesExportAfter: document.getElementById("changesExportAfter"),
  changesExportFile: document.getElementById("changesExportFile"),
  exportEditChanges: document.getElementById("exportEditChanges"),
  reportExportFile: document.getElementById("reportExportFile"),
  exportFiles: document.getElementById("exportFiles"),
  exportConfirm: document.getElementById("exportConfirm"),
  exportConfirmFile: document.getElementById("exportConfirmFile"),
  exportConfirmNote: document.getElementById("exportConfirmNote"),
  exportConfirmWarning: document.getElementById("exportConfirmWarning"),
  exportConfirmCancel: document.getElementById("exportConfirmCancel"),
  exportConfirmDownload: document.getElementById("exportConfirmDownload"),
  filterExportStatus: document.getElementById("filterExportStatus"),
  dataExportStatus: document.getElementById("dataExportStatus"),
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

// A category field with more distinct values than this is too scattered for
// the automatic category conclusion.
const INSIGHT_CATEGORY_MAX_DISTINCT = 20;

const CHART_THEME = {
  primary: "#0068e0",
  primaryFill: "rgba(0, 104, 224, 0.12)",
  secondary: "#4792e9",
  secondaryFill: "rgba(71, 146, 233, 0.14)",
  warning: "#b54708",
  text: "#636366",
  grid: "rgba(28, 28, 30, 0.08)"
};

function setImportBusy(isBusy) {
  document.body.classList.toggle("is-loading", isBusy);
  dom.fileInput.disabled = isBusy;
  dom.loadSample.disabled = isBusy;
  dom.confirmSheetSelection.disabled = isBusy;
  dom.dropZone.setAttribute("aria-busy", String(isBusy));
  syncLanguageSwitches();
  // ⑩: an import began or ended while the dialog is open: it is closed and the question asked again.
  checkLeaveDialog();
}

// ---- ⑩ (spec 5.5; R9, R34, R35): changes not exported, before another file or leaving the page ----
// The open dialog: null, or { key (the import it was asked about), resolve, opener, inerted }. Not in
// state: it outlives an import (resetAnalysisState()), and it holds no sentence.
let leaveDialog = null;
// After 先导出整理好的表, how long 已开始下载 shows before the import goes on.
const LEAVE_EXPORT_PAUSE_MS = 800;

function readLeaveDialogKey() {
  return { importId: state.activeImportId, base: state.baseRows, kept: state.keptExcel };
}

function isLeaveDialogOpen() {
  return Boolean(leaveDialog);
}

// Resolves true to go on (exported, or 不要了，继续), false on 取消. Without changes not exported, true
// at once and no dialog; while one is open, false (one question at a time).
function askBeforeReplacing() {
  if (!hasUnexportedChanges()) return Promise.resolve(true);
  if (leaveDialog) return Promise.resolve(false);
  return new Promise((resolve) => openLeaveDialog(resolve));
}

function openLeaveDialog(resolve) {
  const opener = document.activeElement || null;
  // The whole page inert but the dialog; an element inert already (a module not shown) is left as it is.
  const inerted = Array.from(document.body.children || []).filter((element) => element !== dom.leaveDialog && element.tagName !== "SCRIPT" && !element.inert);
  inerted.forEach((element) => { element.inert = true; });
  leaveDialog = { key: readLeaveDialogKey(), resolve, opener, inerted };
  dom.leaveDialogText.textContent = formatLeaveWarning(countTableChanges());
  dom.leaveDialogMessage.textContent = "";
  [dom.leaveDialogExport, dom.leaveDialogContinue, dom.leaveDialogCancel].forEach((button) => { button.disabled = false; });
  dom.leaveDialog.classList.remove("hidden");
  dom.leaveDialogExport.focus();
}

// Closes the dialog; answer: true or false for its promise, null to give none (asked again).
function closeLeaveDialog(answer) {
  const open = leaveDialog;
  if (!open) return null;
  leaveDialog = null;
  open.inerted.forEach((element) => { element.inert = false; });
  dom.leaveDialog.classList.add("hidden");
  dom.leaveDialogText.textContent = "";
  dom.leaveDialogMessage.textContent = "";
  if (answer === false && open.opener && typeof open.opener.focus === "function") open.opener.focus();
  if (answer !== null) open.resolve(answer);
  return open;
}

// The import state changed while the dialog was open (another import began or ended): closed, then
// the same question again, for the same promise. Returns whether it did.
function checkLeaveDialog() {
  if (!leaveDialog) return false;
  const key = leaveDialog.key;
  if (key.importId === state.activeImportId && key.base === state.baseRows && key.kept === state.keptExcel) return false;
  const open = closeLeaveDialog(null);
  askBeforeReplacing().then(open.resolve);
  return true;
}

function answerLeaveDialog(goOn) {
  if (!leaveDialog || checkLeaveDialog()) return;
  closeLeaveDialog(goOn);
}

// 先导出整理好的表: the cleaned table as CSV (the changes waiting checked first, as printing does), then
// 已开始下载 and the import goes on. Not exported (every column removed, or the export failed): said, and
// the dialog stays.
function exportBeforeLeaving() {
  if (!leaveDialog || checkLeaveDialog()) return;
  if (state.recheckPending) recheckPendingChanges();
  exportCleanedTable("csv");
  if (hasUnexportedChanges()) {
    dom.leaveDialogMessage.textContent = Lpick(LEAVE_EXPORT_FAILED);
    return;
  }
  dom.leaveDialogMessage.textContent = Lpick(LEAVE_EXPORT_STARTED);
  [dom.leaveDialogExport, dom.leaveDialogContinue, dom.leaveDialogCancel].forEach((button) => { button.disabled = true; });
  const open = leaveDialog;
  setTimeout(() => {
    if (leaveDialog === open) closeLeaveDialog(true);
  }, LEAVE_EXPORT_PAUSE_MS);
}

// Esc is 取消; Tab and Shift+Tab go round the dialog's buttons (from outside it, to its first). Taken
// on the whole page (window, capturing) before anything else, as a click behind the dialog moves the focus out of it.
function handleLeaveDialogKeydown(event) {
  if (!leaveDialog) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation?.();
    answerLeaveDialog(false);
    return;
  }
  if (event.key !== "Tab") return;
  event.stopPropagation?.();
  const buttons = [dom.leaveDialogExport, dom.leaveDialogContinue, dom.leaveDialogCancel].filter((button) => !button.disabled);
  if (!buttons.length) {
    event.preventDefault();
    return;
  }
  const at = buttons.indexOf(document.activeElement);
  const next = event.shiftKey ? (at <= 0 ? buttons.length - 1 : at - 1) : (at < 0 || at === buttons.length - 1 ? 0 : at + 1);
  event.preventDefault();
  buttons[next].focus();
}

function showLeaveDialogFirst() {
  dom.leaveDialogMessage.textContent = Lpick(LEAVE_DIALOG_FIRST);
}

// A file dragged over the page while the dialog is open: not opened by the browser, and said.
function handleDialogFileDrag(event) {
  if (!leaveDialog) return;
  event.preventDefault();
  if (event.type === "drop") showLeaveDialogFirst();
}

// v4.1.1: something dragged over the page. Only a file counts: text or a link keeps the browser's own way.
function isFileDrag(event) {
  const data = event.dataTransfer;
  return Boolean(data) && (Array.from(data.types || []).includes("Files") || Boolean(data.files && data.files.length));
}

// v4.1.1: a file dragged anywhere over the page. On the home page only the drop area changes (.dragging), and
// letting go anywhere opens the file. With a table open the file is only kept from being opened by the
// browser in place of the page: another file goes through 换一个文件, so a stray drop loses no changes. While
// the dialog is open, handleDialogFileDrag() above answers.
function handlePageFileDrag(event) {
  if (leaveDialog || !isFileDrag(event)) return;
  if (event.type === "dragleave") {
    // Within the page the pointer goes on to another element; null: it left the window (or Esc).
    if (!event.relatedTarget) dom.dropZone.classList.remove("dragging");
    return;
  }
  event.preventDefault();
  const onHomePage = !document.body.classList.contains("has-results");
  dom.dropZone.classList.toggle("dragging", onHomePage && event.type !== "drop");
  if (!onHomePage) {
    event.dataTransfer.dropEffect = "none";
    return;
  }
  const file = event.type === "drop" ? event.dataTransfer.files[0] : null;
  if (file) importFileWhenAllowed(file);
}

// Leaving the page (closing, reloading, another address) with changes not exported: the browser's
// own question. Not in an automated browser (the headless checks), where nobody could answer it.
function handleBeforeUnload(event) {
  if (isAutomatedBrowser() || !hasUnexportedChanges()) return undefined;
  event.preventDefault();
  event.returnValue = "";
  return "";
}

function isAutomatedBrowser() {
  if (typeof navigator === "undefined") return false;
  return navigator.webdriver === true || /Headless/.test(String(navigator.userAgent || ""));
}

// ---- Interface language (v3.2.0) ----
// index.html keeps the Chinese. An element's data-i18n names the I18N_EN key of its text (its own
// text nodes only, so child elements such as a count stay where they are), data-i18n-attr
// ("aria-label=key title=key") those of its attributes. The Chinese is read from the page the
// first time an element is switched, so switching back writes it back exactly.
const staticChineseText = new WeakMap();

function readI18nAttributePairs(element) {
  return String(element.getAttribute("data-i18n-attr") || "").split(/\s+/).filter(Boolean).map((pair) => pair.split("="));
}

function rememberStaticText(element) {
  if (staticChineseText.has(element)) return staticChineseText.get(element);
  const key = element.getAttribute("data-i18n");
  const textNode = key ? Array.from(element.childNodes || []).find((node) => node.nodeType === 3 && node.nodeValue.trim()) : null;
  const chinese = {
    textNode,
    text: textNode ? textNode.nodeValue : null,
    attributes: Object.fromEntries(readI18nAttributePairs(element).map(([name]) => [name, element.getAttribute(name)]))
  };
  staticChineseText.set(element, chinese);
  return chinese;
}

// v3.2.0 commit 9: script.js reads the Chinese of the page at startup in both languages, before any
// script writes into it. A first switch after an import then never takes a script's text (a
// count, “收起”) for the page's own.
function rememberStaticLanguage() {
  if (typeof document.querySelectorAll !== "function") return;
  document.querySelectorAll("[data-i18n], [data-i18n-attr]").forEach(rememberStaticText);
}

function applyStaticLanguage() {
  if (typeof document.querySelectorAll !== "function") return;
  document.querySelectorAll("[data-i18n], [data-i18n-attr]").forEach((element) => {
    const key = element.getAttribute("data-i18n");
    const chinese = rememberStaticText(element);
    // A text node a script has replaced is no longer in the element: writing it changes nothing
    // on the page, and the script's text stays (commit 11 writes that again).
    if (chinese.textNode) {
      const english = currentLanguage === "en" ? I18N_EN[key] : undefined;
      // Keep the white space around the words, so the Chinese comes back byte for byte.
      chinese.textNode.nodeValue = english === undefined
        ? chinese.text
        : chinese.text.replace(chinese.text.trim(), () => english);
    }
    readI18nAttributePairs(element).forEach(([name, attributeKey]) => {
      // Only an attribute that still holds the page's own text (a chart's aria-label is the
      // script's once it is drawn).
      const current = element.getAttribute(name);
      if (current !== chinese.attributes[name] && current !== I18N_EN[attributeKey]) return;
      const english = currentLanguage === "en" ? I18N_EN[attributeKey] : undefined;
      element.setAttribute(name, english === undefined ? chinese.attributes[name] : english);
    });
  });
}

// Sets the language, <html lang>, the static text and the two switches. The analysis on the page
// is not drawn again here.
function setInterfaceLanguage(language) {
  currentLanguage = language === "en" ? "en" : "zh";
  if (document.documentElement) document.documentElement.lang = currentLanguage === "en" ? "en" : "zh-CN";
  applyStaticLanguage();
  [dom.languageSwitch, dom.sidebarLanguageSwitch].forEach((button) => {
    button.textContent = languageSwitchLabel();
    button.setAttribute("lang", currentLanguage === "en" ? "zh-CN" : "en");
  });
  // The navigation's words change width with the language.
  updateNavFit();
  // v3.2.0 commit 11: the analysis on the page, drawn again in the new language.
  rerenderForLanguage();
}

// v3.2.0 commit 11: everything the scripts wrote, written again in the current language from the
// state, nothing computed again (契约 5 of the plan): the filters, the rows left out, the module,
// the selects of the charts and the custom analysis, its result, the problem-row viewer's category
// and page, the preview page and unapplied column drafts all stay. Order
// as the refresh paths. Charts are destroyed and drawn again (契约 11).
function rerenderForLanguage() {
  // The messages on screen now: a render below may clear one (opening the problem rows again
  // clears its export status), so they are all written back at the end.
  const messages = new Map(oneOffMessages);
  rewriteOneOffMessages();
  rewriteStatusMessage();
  rewriteLanguageTexts();
  if (!state.rows.length || !state.analysisCompletedAt) return;
  const chosen = saveChartSelections();
  const problemPage = state.problemView ? state.problemView.page : null;

  renderOverview();
  renderFilterCounts();
  // v4.1.0 ③: an open 一起改 panel in the new language (its ticks and boxes kept in state).
  renderDataBatch();
  renderDataArea();
  renderSchema();
  renderSidebar();
  rerenderFilterPanelForLanguage();
  renderQuality();
  // v3.5.0: the bar's words only (its categories were listed again just now); no place is taken again.
  if (state.dataJump) state.dataJump.notes = null;
  renderDataJump();
  renderDataRecheck();
  // renderQuality() lists the open category again (refreshProblemView()) and goes to page 1.
  if (state.problemView && problemPage !== null) {
    state.problemView.page = problemPage;
    renderProblemView();
  }
  renderNumericStats();
  renderCategoryStats();
  populateControls({ keepChartSelections: true, rowsWithData: getIncludedRows() });
  restoreChartSelections(chosen);
  refreshCharts();
  renderCategoryInsight();
  state.chartInsights.trend = state.trendInsightData ? formatTrendInsight(state.trendInsightData) : "";
  setChartInsight(dom.dateChartInsight, state.chartInsights.trend);
  if (state.customAnalysis && !dom.v2AnalysisResults.classList.contains("hidden")) drawV2Analysis();
  updateExportButtons();
  // The messages the render functions above cleared or wrote over, back in the new language.
  messages.forEach(({ build, className, tone }, element) => writeOneOffMessage(element, className, build, tone));
}

// The filter panel's own texts: the first options of the three selects, the values' labels (the
// empty one is “（空值）” / “(Blank)”) and their list; the drafts and the chosen fields stay.
function rerenderFilterPanelForLanguage() {
  // The first option is written again in the select's HTML (setSelectOptions() wrote it first),
  // and the chosen field is put back (a new innerHTML resets it).
  [[dom.categoryFilterField, FILTER_NONE_LABELS.category], [dom.numericFilterField, FILTER_NONE_LABELS.numeric], [dom.dateFilterField, FILTER_NONE_LABELS.date]].forEach(([select, label]) => {
    const value = select.value;
    select.innerHTML = String(select.innerHTML).replace(/^<option value="">[^<]*<\/option>/, () => `<option value="">${escapeHtml(Lpick(label))}</option>`);
    select.value = value;
  });
  state.categoryFilterOptions.forEach((option) => {
    if (!option.value) option.label = Lpick(BLANK_GROUP_LABEL);
  });
  renderCategoryFilterValues();
}

// v3.2.0 commit 11: texts of fixed elements written from the state or a past action (the filter
// ranges, the category filter's hint), kept as functions so a switch writes them again.
const languageTexts = new Map();

function writeLanguageText(element, text) {
  element.textContent = typeof text === "function" ? text() : text;
  if (typeof text === "function") languageTexts.set(element, text);
  else languageTexts.delete(element);
}

function rewriteLanguageTexts() {
  languageTexts.forEach((build, element) => { element.textContent = build(); });
}

// v3.2.0 commit 9 (the review's 甲): when the eight module links do not fit beside the brand and
// 换一个文件, the navigation takes a row of its own (body.nav-wrap, style.css) instead of hiding
// its last items. Measured on the real widths, so no breakpoint depends on the words: take the
// class off, measure, put it back only if the links overflow. script.js calls this on every size
// change of the top bar (ResizeObserver) and of the window.
function updateNavFit() {
  const nav = document.getElementById("moduleNav");
  if (!nav || !document.body?.classList) return;
  document.body.classList.remove("nav-wrap");
  if (!document.body.classList.contains("has-results")) return;
  if (nav.scrollWidth > nav.clientWidth + 1) document.body.classList.add("nav-wrap");
}

// v3.2.0 commit 11: the switch's confirmation for screen readers (“Switched to English.”), in a
// role="status" element made at the first switch, at the end of <main> (always shown). A page
// never switched has no such element, as before; the sentence is written a moment after the
// element is there (so it is read out) and taken away after a few seconds.
let languageAnnouncer = null;
const languageAnnounceTimers = { write: null, clear: null };
const LANGUAGE_ANNOUNCE_DELAY_MS = 50;
const LANGUAGE_ANNOUNCE_CLEAR_MS = 5000;

function announceLanguageSwitch() {
  if (!languageAnnouncer) {
    languageAnnouncer = document.createElement("p");
    languageAnnouncer.className = "visually-hidden";
    languageAnnouncer.setAttribute("role", "status");
    languageAnnouncer.setAttribute("aria-live", "polite");
    document.getElementById("mainContent")?.appendChild(languageAnnouncer);
  }
  const element = languageAnnouncer;
  const sentence = L("界面已切换为中文。", "Switched to English.");
  clearTimeout(languageAnnounceTimers.write);
  clearTimeout(languageAnnounceTimers.clear);
  element.textContent = "";
  languageAnnounceTimers.write = setTimeout(() => {
    element.textContent = sentence;
    languageAnnounceTimers.clear = setTimeout(() => { element.textContent = ""; }, LANGUAGE_ANNOUNCE_CLEAR_MS);
    languageAnnounceTimers.clear?.unref?.();
  }, LANGUAGE_ANNOUNCE_DELAY_MS);
  languageAnnounceTimers.write?.unref?.();
}

// The switch: the other language, written into the address as ?lang= (the #module stays).
function switchInterfaceLanguage() {
  if (isLanguageSwitchLocked()) return;
  // v4.0.0 ③: an open editor's text is kept before the words change.
  finishDataCellEdit();
  setInterfaceLanguage(currentLanguage === "en" ? "zh" : "en");
  announceLanguageSwitch();
  if (window.location && window.history && typeof URL === "function") {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", currentLanguage);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
}

// No switching while a file is being read or a worksheet waits to be chosen. The worksheet list
// is shown (importer.js) right after setImportBusy(false), so script.js also calls
// syncLanguageSwitches() when #sheetSelectionPanel shows or hides.
function isLanguageSwitchLocked() {
  return document.body.classList.contains("is-loading") || Boolean(state.pendingExcel);
}

function syncLanguageSwitches() {
  const locked = isLanguageSwitchLocked();
  [dom.languageSwitch, dom.sidebarLanguageSwitch].forEach((button) => {
    if (button) button.disabled = locked;
  });
}

// An import opens the first module at the top of the page with the focus on its title
// (v3.0.0); the address stays as it was.
function showResultsWorkspace() {
  document.body.classList.add("has-results");
  setImportBusy(false);
  syncSidebarToggle();
  window.requestAnimationFrame(() => showModule("overviewSection", { hash: false }));
}

// The sidebar (v3.0.0): the file, its fields and the current state, for display only.
const SIDEBAR_TYPE_MARKS = Object.freeze({ id: Lp("#", "#"), date: Lp("日", "D"), category: Lp("Aa", "Aa"), numeric: Lp("12", "12"), ignore: Lp("—", "—") });

// v3.4.0 commit 7 (H): field -> the checkup kinds with rows in it, in the cards' order: a kind's
// fields are those of its cells; 整行重复 is drawn on the first field (board new-01); 疑似合计 and
// 读取时有疑问 have no field and no dot. From state.checkupSummary, so no row is read.
function getCheckupKindsByField() {
  const byField = new Map();
  const add = (field, kind) => {
    if (!byField.has(field)) byField.set(field, []);
    byField.get(field).push(kind);
  };
  (state.checkupSummary?.kinds || []).forEach((item) => {
    if (item.kind === "duplicateRows") {
      if (state.fields.length) add(state.fields[0], item.kind);
      return;
    }
    item.fields.forEach((field) => add(field, item.kind));
  });
  return byField;
}

function renderSidebar() {
  dom.sidebarFileSize.textContent = L(`${formatInteger(state.rows.length)} 行 × ${formatInteger(state.fields.length)} 列`, `${enCount(state.rows.length, "row", "rows")} × ${enCount(state.fields.length, "column", "columns")}`);
  dom.sidebarFieldCount.textContent = formatInteger(state.fields.length);
  const kindsByField = getCheckupKindsByField();
  dom.sidebarFieldList.innerHTML = state.profiles.map((profile) => {
    const unit = profile.typeKey === "numeric" ? getFieldNumberUnit(profile.field) : "";
    // One coloured dot per kind (H); its aria-label is the kind's name. A field without any has none.
    const kinds = kindsByField.get(profile.field) || [];
    const dots = kinds.length
      ? `<span class="sidebar-dots">${kinds.map((kind) => {
        const name = escapeHtml(Lpick(CHECKUP_KIND_NAMES[kind]));
        return `<span class="sidebar-dot" data-kind="${kind}" role="img" title="${name}" aria-label="${name}"></span>`;
      }).join("")}</span>`
      : "";
    return `<li class="sidebar-field${profile.typeKey === "ignore" ? " is-ignored" : ""}" title="${escapeHtml(profile.field)}"><span class="sidebar-type">${SIDEBAR_TYPE_MARKS[profile.typeKey] ? Lpick(SIDEBAR_TYPE_MARKS[profile.typeKey]) : ""}</span><span class="sidebar-field-name">${escapeHtml(profile.field)}</span>${unit ? `<span class="sidebar-unit">${escapeHtml(unit)}</span>` : ""}${dots}</li>`;
  }).join("");
  const headerRowNumber = state.headerDetection?.headerRowNumber;
  const showsHeader = Boolean(headerRowNumber) && headerRowNumber !== 1;
  dom.sidebarHeaderRow.classList.toggle("hidden", !showsHeader);
  dom.sidebarHeaderValue.textContent = showsHeader ? L(`第 ${formatInteger(headerRowNumber)} 行`, `row ${formatInteger(headerRowNumber)}`) : "";
  const confirmedCount = Object.values(state.placeholderConfirmations).reduce((sum, keys) => sum + keys.length, 0);
  dom.sidebarPlaceholderRow.classList.toggle("hidden", confirmedCount === 0);
  dom.sidebarPlaceholderValue.textContent = confirmedCount ? L(`${formatInteger(confirmedCount)} 处`, formatInteger(confirmedCount)) : "";
  renderSidebarTableChanges();
  renderSheetSwitches();
}

// ⑨ (spec 5.3): 改动 · N 处, the count of the 数据 module's bar. v4.1.0 ⑨: drawn with that bar too, so the
// two say the same while changes wait (the rest of the sidebar stays as at the last check).
function renderSidebarTableChanges() {
  const changeCount = state.rows.length ? countTableChanges() : 0;
  dom.sidebarChangesRow.classList.toggle("hidden", changeCount === 0);
  dom.sidebarChangesValue.textContent = changeCount ? formatSidebarTableChanges(changeCount) : "";
}

// ---- 换一个工作表 (v3.2.1) ----

// The sidebar's worksheet line and both lists, from state.keptExcel (nothing shows without it).
// Items carry their index in the file, never the name. Whether a list is open and its message
// stay as they are, so a language switch (which draws the sidebar again) keeps them. The upload
// page's button shows only with 回到「…」的分析 (showUploadPage() and returnToAnalysis() call this);
// without it that list is closed and its message (a failed switch's error) gone.
function renderSheetSwitches() {
  const kept = state.keptExcel;
  dom.sidebarSheetLine.textContent = kept ? formatSheetLine(state.sourceSheetName, kept.sheetNames.length) : "";
  dom.sidebarSheetLine.classList.toggle("hidden", !kept);
  SHEET_SWITCH_PLACES.forEach((place) => {
    const { toggle, list } = sheetSwitchElements(place);
    const shown = Boolean(kept) && (place === "sidebar" || !dom.returnToAnalysis.classList.contains("hidden"));
    toggle.classList.toggle("hidden", !shown);
    if (!shown) {
      setSheetSwitchOpen(place, false);
      writeSheetSwitchMessage(place, "");
    }
    if (!kept) {
      list.innerHTML = "";
      return;
    }
    list.innerHTML = kept.sheetNames.map((name, index) => (name === state.sourceSheetName
      ? `<li class="sheet-switch-current" aria-current="true"><span class="sheet-switch-name">${escapeHtml(name)}</span><span class="sheet-switch-now">${escapeHtml(Lpick(SHEET_SWITCH_OPEN_NOW))}</span></li>`
      : `<li><button class="sheet-switch-item" type="button" data-sheet-index="${index}"><span class="sheet-switch-name">${escapeHtml(name)}</span></button></li>`)).join("");
  });
}

function toggleSheetSwitch(place) {
  setSheetSwitchOpen(place, sheetSwitchElements(place).toggle.getAttribute("aria-expanded") !== "true");
}

// A click on another sheet of a list (one delegated listener per list, script.js). Returns the
// switch's promise (or undefined) so a test can wait for it.
function handleSheetSwitchClick(event, place) {
  const button = event.target.closest?.("[data-sheet-index]");
  if (!button || !state.keptExcel) return undefined;
  const sheetName = state.keptExcel.sheetNames[Number(button.dataset.sheetIndex)];
  if (sheetName === undefined) return undefined;
  // ⑩ (R9): switchExcelSheet()'s early returns first; then, with changes not exported, the dialog, and
  // back from it the switch only for the same file still.
  if (!canSwitchExcelSheet(sheetName) || !hasUnexportedChanges()) return switchExcelSheet(sheetName, place);
  const kept = state.keptExcel;
  const importId = state.activeImportId;
  return askBeforeReplacing().then((goOn) => (goOn && state.keptExcel === kept && state.activeImportId === importId ? switchExcelSheet(sheetName, place) : undefined));
}

// Escape closes an open list and gives the focus back to its button. It stops there, so the
// phone and narrow sidebar (which closes on Escape) closes only on the next one.
function handleSheetSwitchKeydown(event, place) {
  const { toggle } = sheetSwitchElements(place);
  if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") !== "true") return;
  event.preventDefault();
  event.stopPropagation();
  setSheetSwitchOpen(place, false);
  toggle.focus();
}
// place: "sidebar" or "upload", the list a switch was started from.
const SHEET_SWITCH_PLACES = Object.freeze(["sidebar", "upload"]);

function sheetSwitchElements(place) {
  return {
    toggle: dom[`${place}SheetToggle`],
    panel: dom[`${place}SheetPanel`],
    list: dom[`${place}SheetList`],
    message: dom[`${place}SheetMessage`]
  };
}

function setSheetSwitchOpen(place, open) {
  const { toggle, panel } = sheetSwitchElements(place);
  toggle.setAttribute("aria-expanded", String(open));
  panel.classList.toggle("hidden", !open);
}

// While a sheet is read the list says it is busy. Its buttons stay enabled (disabling the focused
// one would drop the focus); switchExcelSheet() ignores clicks while the page is loading.
function setSheetSwitchBusy(place, busy) {
  sheetSwitchElements(place).list.setAttribute("aria-busy", String(busy));
}

// The reading message and a switch's error, under the list; a one-off message, so a language
// switch writes it again.
function writeSheetSwitchMessage(place, message, tone = "") {
  writeOneOffMessage(sheetSwitchElements(place).message, "sheet-switch-message", message, tone);
}

// After a failed switch: the item that was clicked, or the list's button.
function focusSheetSwitchItem(place, sheetName) {
  const { toggle, list } = sheetSwitchElements(place);
  const index = state.keptExcel ? state.keptExcel.sheetNames.indexOf(sheetName) : -1;
  const item = index >= 0 ? list.querySelector?.(`[data-sheet-index="${index}"]`) : null;
  (item || toggle).focus();
}

function clearSheetSwitches() {
  dom.sidebarSheetLine.textContent = "";
  dom.sidebarSheetLine.classList.add("hidden");
  SHEET_SWITCH_PLACES.forEach((place) => {
    const { toggle, list } = sheetSwitchElements(place);
    setSheetSwitchOpen(place, false);
    toggle.classList.add("hidden");
    list.innerHTML = "";
    list.removeAttribute("aria-busy");
    writeSheetSwitchMessage(place, "");
  });
}

// Open by default from 1100 px, closed below; once the user opens or closes it, body carries
// sidebar-open / sidebar-closed until the next reset (nothing is stored). Below 1100 px it
// covers the content: Escape and the backdrop close it and the focus stays inside it.
const SIDEBAR_WIDE_QUERY = "(min-width: 1100px)";

function isSidebarWide() {
  return typeof window.matchMedia === "function" ? window.matchMedia(SIDEBAR_WIDE_QUERY).matches : true;
}

function isSidebarOpen() {
  const classes = document.body.classList;
  if (classes.contains("sidebar-open")) return true;
  if (classes.contains("sidebar-closed")) return false;
  return isSidebarWide();
}

function syncSidebarToggle() {
  const open = isSidebarOpen();
  dom.sidebarToggle.setAttribute("aria-expanded", String(open));
  dom.sidebarBackdrop.hidden = !(open && !isSidebarWide());
}

function openSidebar() {
  document.body.classList.add("sidebar-open");
  document.body.classList.remove("sidebar-closed");
  syncSidebarToggle();
  if (!isSidebarWide()) dom.sidebarClose.focus();
}

function closeSidebar({ returnFocus = true } = {}) {
  const overlay = !isSidebarWide();
  document.body.classList.add("sidebar-closed");
  document.body.classList.remove("sidebar-open");
  syncSidebarToggle();
  if (overlay && returnFocus) dom.sidebarToggle.focus();
}

function toggleSidebar() {
  if (isSidebarOpen()) closeSidebar();
  else openSidebar();
}

// Escape closes an open overlay; Tab and Shift+Tab stay inside it.
function handleSidebarKeydown(event) {
  if (!isSidebarOpen() || isSidebarWide()) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeSidebar();
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = Array.from(dom.appSidebar.querySelectorAll("button, a[href]")).filter((element) => element.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function toggleSidebarFields() {
  const expanded = dom.sidebarFieldsToggle.getAttribute("aria-expanded") !== "false";
  dom.sidebarFieldsToggle.setAttribute("aria-expanded", String(!expanded));
  dom.sidebarFieldList.classList.toggle("hidden", expanded);
}

// The format-consistency summaries: on import, field configuration and placeholder
// confirmations, never on a filter.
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
  state.restoredTotalRows = new Set();
  state.lastExclusion = null;
  setExclusionMessage("suspectedTotal", "");
  setExclusionMessage("duplicateRows", "");
  state.filteredRows = rows.slice();
  state.filterSourceRows = state.rows;
  state.fields = fields;
  state.parseWarnings = parseWarnings;
  state.pendingExcel = null;
  state.sourceFileName = sourceName;
  state.sourceSheetName = sheetName;
  state.sourceType = sheetName ? "excel" : "csv";
  state.analysisCompletedAt = new Date();
  state.chartInsights = { category: "", trend: "" };
  state.trendInsightData = null;
  state.customAnalysis = null;
  state.filters = createEmptyFilterConfig();
  state.categoryFilterOptions = [];
  state.categoryFilterDraftValues = new Set();
  state.dataPage = 1;
  clearDataGoTo();
  clearDataJump();
  state.problemView = null;
  state.problemViewOpener = null;
  state.schemaFilter = { query: "", kind: "all" };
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
  state.profiles = fields.map((field) => buildColumnProfile(field, rows, state.numberFormatHints[field]));
  state.fieldTypeDrafts = Object.fromEntries(
    state.profiles.map((profile) => [profile.field, profile.inferredTypeKey])
  );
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
  // No filter yet: the analysis rows are the original rows, so one calculation serves both.
  // The two share one array; nothing may modify it in place.
  state.qualitySortedNumbers = new WeakMap();
  state.qualityNumericStats = buildNumericStats(state.rows, state.qualitySortedNumbers);
  state.numericStats = state.qualityNumericStats;
  state.categoryStats = buildCategoryStats(state.filteredRows);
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

  renderOverview();
  // v4.1.0 ⑥: the table is a new one; a panel open on the old one goes (its state went with it).
  renderDataBatch();
  renderDataArea();
  renderSchema();
  renderSidebar();
  initializeFilterControls();
  renderQuality();
  renderNumericStats();
  renderCategoryStats();
  populateControls();
  refreshCharts();
  renderChartInsights();
  resetV2AnalysisState();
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

function renderOverview() {
  const analysisRows = getAnalysisRows();
  const activeProfiles = getActiveProfiles();
  const numericCount = getProfilesByType("numeric").length;
  const categoryCount = getProfilesByType("category").length;
  const activeKeys = activeProfiles.map((profile) => getConfirmedPlaceholderKeys(profile.field));
  const activeMissing = analysisRows.reduce((total, row) => (
    total + activeProfiles.filter((profile, index) => isMissingOrConfirmed(row[profile.field], activeKeys[index])).length
  ), 0);
  // v3.1.0: rows left out narrow the analysis too.
  const narrowed = analysisRows.length !== state.rows.length;
  const rowValue = narrowed
    ? `${formatInteger(state.rows.length)} → ${formatInteger(analysisRows.length)}`
    : state.rows.length;
  const cards = [
    [narrowed ? L("总记录 → 当前分析", "All rows → In analysis") : L("总记录数", "Total rows"), rowValue],
    [L("字段数", "Columns"), state.fields.length],
    [L("数值字段数", "Number columns"), numericCount],
    [L("分类字段数", "Text columns"), categoryCount],
    [L("空值概览", "Blanks"), activeMissing]
  ];

  // v3.0.0: one line of text, same labels and numbers as the old cards. v3.4.0: hidden under the
  // checkup (index.html), still written; the next version removes it.
  dom.overviewCards.innerHTML = `<p class="metric-line">${cards.map(([label, value]) => (
    `<span class="metric-item"><span class="metric-label">${escapeHtml(label)}</span> <strong class="metric-value">${typeof value === "number" ? formatInteger(value) : escapeHtml(value)}</strong></span>`
  )).join("")}</p>`;
  renderCheckup();
}

// v3.4.0: the checkup's big number, its bar and the legend, drawn from state.checkupSummary (made on
// commit, rebuild and rows left out; a filter only draws it again). The bar has one segment per kind
// of the rows of that kind alone, one for the rows of two or more kinds, then the rows with no
// problem; each at least 6 px wide (style.css), so widths follow the rows only roughly.
function renderCheckup() {
  const summary = state.checkupSummary;
  dom.checkupPanel.classList.toggle("hidden", !summary);
  if (!summary) {
    dom.checkupTotal.innerHTML = "";
    dom.checkupBar.innerHTML = "";
    dom.checkupLegend.innerHTML = "";
    renderCheckupCards(null);
    renderCheckupChecked(null);
    renderCheckupHandled(null);
    renderCheckupOthers(null);
    return;
  }
  dom.checkupTotal.innerHTML = summary.rowCount
    ? `<span class="checkup-total-number">${formatInteger(summary.rowCount)}</span> <span class="checkup-total-label">${escapeHtml(formatCheckupTotalLabel(summary.rowCount))}</span>`
    : (() => {
      // Nothing needs attention: board orig-04's line, without the bar and the legend.
      const clean = formatCheckupClean(summary.total);
      return `<span class="checkup-clean-icon" aria-hidden="true"></span><span class="checkup-clean"><span class="checkup-total-label">${escapeHtml(clean.title)}</span><span class="checkup-clean-note">${escapeHtml(clean.note)}</span></span>`;
    })();
  dom.checkupLegend.classList.toggle("hidden", !summary.rowCount);
  dom.checkupBar.classList.toggle("hidden", !summary.rowCount);
  dom.checkupBar.innerHTML = summary.rowCount
    ? summary.segments.filter((segment) => segment.rows > 0).map((segment) => {
      const label = escapeHtml(formatCheckupSegment(segment.kind, segment.rows));
      return `<span class="checkup-segment" data-kind="${segment.kind}" role="img" title="${label}" aria-label="${label}" style="flex-grow: ${segment.rows}"></span>`;
    }).join("")
    : "";
  dom.checkupLegend.innerHTML = formatCheckupLegend(summary).map(([label, rows, multi]) => (
    `<span class="checkup-legend-item${multi ? " is-multi" : ""}">${escapeHtml(label)} <b>${escapeHtml(formatCheckupRows(rows))}</b></span>`
  )).join("");
  renderCheckupCards(summary);
  renderCheckupChecked(summary);
  renderCheckupHandled(summary);
  renderCheckupOthers(summary);
}

// v3.4.0 commit 4: the icons of the cards (16 px strokes, as on the boards).
const CHECKUP_ICON_PATHS = Object.freeze({
  suspectedTotal: '<path d="M12 3H4l4.5 5L4 13h8"/>',
  duplicateRows: '<path d="M3 6.5h7v7H3zM6 6.5V3h7v7h-3"/>',
  formulaError: '<path d="M9.5 2.5c-1.6 0-2 1-2.3 2.6L6 12c-.3 1.4-.8 1.8-2 1.8M4.5 6.5h5M9.5 8.5l3.5 4M13 8.5l-3.5 4"/>',
  conversion: '<path d="M5.6 5.6a2.4 2.4 0 1 1 3.3 2.2c-.6.3-.9.8-.9 1.4V10M8 12.6v.2"/>',
  placeholder: '<path d="M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z" stroke-dasharray="2.4 2"/>',
  dateStyle: '<path d="M2.5 4.5h11v9h-11zM2.5 7.5h11M5.5 2.5v3M10.5 2.5v3"/>',
  lookAlike: '<path d="M2.5 6v4h11V6"/>',
  parseWarnings: '<path d="M8 2.5l6 10.5H2zM8 6.5v3M8 11.4v.2"/>'
});

const CHECKUP_LINE_LIMIT = 5;
const CHECKUP_GROUP_LINE_LIMIT = 4;

function checkupLineOf(index) {
  return getSourceRowNumber(state.rows[index]);
}

// File rows (numbers) of the first indexes, and whether there are more.
function checkupLines(indexes, limit) {
  const lines = indexes.map(checkupLineOf).filter((line) => line !== null);
  return { lines: lines.slice(0, limit), more: lines.length > limit };
}

// The fields of a kind's cells by cell count (most first, then field order), with their cells.
function checkupFieldsByCount(cells) {
  const byField = new Map();
  cells.forEach((cell) => {
    if (!byField.has(cell.field)) byField.set(cell.field, []);
    byField.get(cell.field).push(cell);
  });
  return [...byField.entries()].map(([field, list]) => ({ field, cells: list })).sort((a, b) => b.cells.length - a.cells.length);
}

// 查看 (R12, v3.4.0 commit 4): it opens the first field's category (the kind's, without fields).
// The button names a number only when the viewer lists exactly the card's rows there:
// 查看这一行 / 查看这 N 行; otherwise only the field (查看「金额」), or, over several fields,
// 查看「利润率」等 4 列. Kinds without fields whose viewer lists other rows: 查看这些行.
function checkupViewAction(kind, cells, rowCount) {
  const fields = checkupFieldsByCount(cells.filter((cell) => cell.field !== null));
  const category = fields.length ? { kind, field: fields[0].field } : { kind };
  if (fields.length > 1) return { type: "view", category, view: { mode: "fields", field: fields[0].field, count: fields.length } };
  const cardRows = fields.length ? new Set(fields[0].cells.map((cell) => cell.index)).size : rowCount;
  const listed = checkupViewedRowCount(category, cardRows);
  if (listed === cardRows) return { type: "view", category, view: { mode: "rows", count: cardRows } };
  return { type: "view", category, view: fields.length ? { mode: "field", field: fields[0].field } : { mode: "generic" } };
}

// How many rows the viewer lists for a card's category (listProblemRows()'s distinct rows), without
// listing them: the card's rows (cardRows, the rows counted in the analysis) and the rows left out
// that the viewer lists too, or the lists the summary keeps. Only the kinds with a 查看 card.
function checkupViewedRowCount(category, cardRows) {
  const scans = state.formatScans;
  // v3.4.1: the viewer lists the rows in analysis only, so the rows left out add nothing.
  const excluded = getQualityLayer() ? [] : [...getExcludedIndexSet()];
  switch (category.kind) {
    case "suspectedTotal": return state.suspectedTotals.filter((item) => !isQualityExcluded(item.index)).length;
    case "conversion": return checkupConversionRows(getFieldProfile(category.field), scans).indexes.filter((index) => !isQualityExcluded(index)).length;
    case "lookAlike": return getQualityLookAlikeRows(category.field).length;
    case "formulaError":
      return cardRows + excluded.filter((index) => state.sourceFormulaErrors.get(state.rows[index])?.[category.field]).length;
    case "parseWarnings": {
      // File rows are unique, so the viewer's first row of a line is the row of that line.
      const lines = new Set(state.parseWarnings.map((warning) => warning.row).filter((line) => line !== null));
      return cardRows + excluded.filter((index) => lines.has(checkupLineOf(index))).length;
    }
    default: return 0;
  }
}

// The cells of the placeholder kind in row order (a stable sort by row), from the summary's runs: one
// field and key after another, each run in row order. Yields cells; nothing is read from the rows.
function* checkupCellsInRowOrder(cells, runs) {
  const heads = runs.map((run) => run.start);
  for (;;) {
    let best = -1;
    runs.forEach((run, position) => {
      if (heads[position] < run.end && (best < 0 || cells[heads[position]].index < cells[heads[best]].index)) best = position;
    });
    if (best < 0) return;
    yield cells[heads[best]];
    heads[best] += 1;
  }
}

// The runs of the placeholder kind's cells: { field, key, start, end } per field and key. A field and
// key never comes back after its run ends, so each end is found by doubling steps, then halving them,
// reading a few cells per run instead of all of them.
function checkupCellRuns(cells) {
  const runs = [];
  let start = 0;
  while (start < cells.length) {
    const { field, key } = cells[start];
    const same = (position) => cells[position].field === field && cells[position].key === key;
    let low = start;
    let step = 1;
    while (low + step < cells.length && same(low + step)) {
      low += step;
      step *= 2;
    }
    let high = Math.min(low + step, cells.length);
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (same(middle)) low = middle;
      else high = middle;
    }
    runs.push({ field, key, start, end: low + 1 });
    start = low + 1;
  }
  return runs;
}

// The distinct keys of some runs, in the order of their first row (ties: run order).
function checkupKeysInRowOrder(cells, runs) {
  return [...new Set(runs.slice().sort((a, b) => cells[a.start].index - cells[b.start].index).map((run) => run.key))];
}

// What each card shows, made with the checkup counts (refreshCheckupSummary(): commit, rebuild,
// rows left out or brought back, placeholders treated as blank or not) and kept in
// state.checkupCards: only figures, file rows and cell values, no sentence, so a filter or a language
// switch only writes the words again (buildCheckupCards()). samples: [{ line, value, form }], form
// "text" (as is), "visible" (formatVisibleText() when written) or "columns" (value is a count).
// v3.5.0: places, one per sample: { index, field } (field null for a whole row) where the sample's row
// number is shown, so it can open the 数据 module there, else null.
function buildCheckupCardData(summary) {
  if (!summary) return null;
  // v4.1.0 ②a: the cells as the page shows them (the samples are of counted rows: the same objects).
  const shown = getDisplayRows(state.rows);
  return summary.kinds.map((item) => {
    const card = { kind: item.kind, rows: item.rows.length, others: item.otherKindRows, affects: item.affectsStatistics, samples: [], places: [], detail: null, action: null };
    const placesOf = (cells) => cells.map(({ index, field }) => ({ index, field }));
    // The rows of this kind, as a set, for the two kinds that need one (a large kind need not build it).
    const counted = () => new Set(item.rows);
    const text = (index, field) => ({ line: checkupLineOf(index), value: displayValue(shown[index][field]), form: "text" });
    switch (item.kind) {
      case "suspectedTotal": {
        const rows = counted();
        const total = state.suspectedTotals.find((entry) => rows.has(entry.index));
        const row = shown[total.index];
        const values = (total.matches[0]?.fields || []).slice(0, 2).map((field) => ({ line: null, value: displayValue(row[field]), form: "text" }));
        card.samples = [{ line: total.line, value: total.label, form: "text" }, ...values];
        card.places = [{ index: total.index, field: null }, ...values.map(() => null)];
        card.detail = { count: card.rows };
        // v4.1.0 ⑤ (V4): 一起改… deletes the rows; 不计入分析 is on the quality page and the bar's strip.
        card.action = { type: "batch" };
        break;
      }
      case "duplicateRows": {
        const rows = counted();
        const groups = (state.duplicateRowGroups || []).map((group) => group.filter((index) => rows.has(index))).filter((group) => group.length > 1);
        const shown = groups.length === 1 ? groups[0].slice(0, 2) : groups.slice(0, 2).map((group) => group[0]);
        card.samples = shown.map((index) => text(index, state.fields[0]));
        card.places = shown.map((index) => ({ index, field: null }));
        card.detail = { groups: groups.length, size: groups[0].length, ...checkupLines(groups.map((group) => group[0]), CHECKUP_GROUP_LINE_LIMIT) };
        card.action = { type: "batch" };
        break;
      }
      case "formulaError": {
        const byRow = item.cells.slice().sort((x, y) => x.index - y.index || state.fields.indexOf(x.field) - state.fields.indexOf(y.field));
        card.samples = byRow.slice(0, 3).map((cell) => ({ line: checkupLineOf(cell.index), value: state.sourceFormulaErrors.get(shown[cell.index])?.[cell.field] || "", form: "text" }));
        card.places = placesOf(byRow.slice(0, 3));
        card.detail = { fields: item.fields, cells: item.cells.length };
        // v4.1.0 ③ (spec 2.1): 逐个改 on the left, 一起改… on the right.
        card.action = { type: "batch" };
        break;
      }
      case "conversion": {
        const fields = checkupFieldsByCount(item.cells);
        // Samples and the example are values, not placeholder spellings of either tier, when there are
        // some: the first ones whose key (kept by the summary) is null.
        const values = (cells, count) => {
          const out = [];
          for (const cell of cells) {
            if (cell.key) continue;
            out.push(cell);
            if (out.length === count) break;
          }
          return out;
        };
        const firstCells = values(fields[0].cells, 2);
        const sampleCells = firstCells.length ? firstCells : fields[0].cells.slice(0, 2);
        card.samples = sampleCells.map((cell) => text(cell.index, cell.field));
        card.places = placesOf(sampleCells);
        card.detail = {
          parts: fields.map((entry) => ({
            field: entry.field,
            count: entry.cells.length,
            date: getFieldProfile(entry.field)?.typeKey === "date",
            example: displayValue(shown[(values(entry.cells, 1)[0] || entry.cells[0]).index][entry.field])
          }))
        };
        card.action = { type: "batch" };
        break;
      }
      case "placeholder": {
        // The summary's runs (one field and key each, in row order); no cell is read or sorted.
        const cells = item.cells;
        const runs = checkupCellRuns(cells);
        const first = (list, count) => {
          const out = [];
          for (const cell of checkupCellsInRowOrder(cells, list)) {
            out.push(cell);
            if (out.length === count) break;
          }
          return out;
        };
        const sampleCells = first(runs, 2);
        card.samples = sampleCells.map((cell) => text(cell.index, cell.field));
        card.places = placesOf(sampleCells);
        // A pending common spelling never reads as a number or a date (contract 17), so in a numeric
        // or a date column every one of its cells fails the column's type.
        const failingRuns = runs.filter((run) => {
          const profile = getFieldProfile(run.field);
          return Boolean(profile && getProfileConversionCheck(profile, profile.typeKey));
        });
        let failing = null;
        if (failingRuns.length) {
          // checkupLines() on the failing rows: the first file rows, and whether there are more.
          const lines = [];
          let firstCell = null;
          for (const cell of checkupCellsInRowOrder(cells, failingRuns)) {
            firstCell = firstCell || cell;
            const line = checkupLineOf(cell.index);
            if (line !== null) lines.push(line);
            if (lines.length > CHECKUP_GROUP_LINE_LIMIT) break;
          }
          failing = {
            lines: lines.slice(0, CHECKUP_GROUP_LINE_LIMIT),
            more: lines.length > CHECKUP_GROUP_LINE_LIMIT,
            keys: checkupKeysInRowOrder(cells, failingRuns),
            date: getFieldProfile(firstCell.field)?.typeKey === "date"
          };
        }
        card.detail = { keys: checkupKeysInRowOrder(cells, runs), failing };
        // v4.1.0 ③ (V3): 一起改… really blanks them; 按空值处理 stays on the quality page only.
        card.action = { type: "batch" };
        break;
      }
      case "dateStyle": {
        const [first, ...rest] = item.fields.map((field) => qualityOf("dateStyles").find((entry) => entry.field === field));
        card.samples = first.styles.slice(1, 3).map((style) => ({ line: null, value: style.sample, form: "text" }));
        card.places = card.samples.map(() => null);
        card.detail = {
          ...checkupLines(item.cells.filter((cell) => cell.field === first.field).map((cell) => cell.index), CHECKUP_LINE_LIMIT),
          mainCount: first.styles[0].count,
          mainSample: first.styles[0].sample,
          others: rest.map((entry) => ({ field: entry.field, count: item.cells.filter((cell) => cell.field === entry.field).length }))
        };
        // v4.1.0 ④ (spec 2.2): the column's dates in one writing, in the 一起改 panel.
        card.action = { type: "batch" };
        break;
      }
      case "lookAlike": {
        card.samples = item.cells.slice(0, 2).map((cell) => ({ line: checkupLineOf(cell.index), value: shown[cell.index][cell.field], form: "visible" }));
        card.places = placesOf(item.cells.slice(0, 2));
        const parts = item.fields.map((field) => {
          const summaryOfField = qualityOf("lookAlikes").find((entry) => entry.field === field);
          const group = summaryOfField.groups[0];
          if (group) {
            const main = lookAlikeMainText(group);
            // A writing that differs from the main one; a tied group shows its second writing.
            const example = (main === null ? group.variants[1] : group.variants.find((variant) => variant.text !== main)).text;
            return { field, issue: group.reasons[0], example };
          }
          if (summaryOfField.edgeSpaceCount) {
            const edges = item.cells.filter((cell) => cell.field === field).map((cell) => shown[cell.index][field]).filter((value) => typeof value === "string" && hasEdgeWhitespace(value));
            const start = edges.some((value) => value !== value.trimStart());
            const end = edges.some((value) => value !== value.trimEnd());
            return { field, issue: start && end ? "edgeBoth" : start ? "edgeStart" : "edgeEnd", example: "" };
          }
          return { field, issue: "invisibleOnly", example: "" };
        });
        card.detail = { parts: parts.slice(0, 2), more: Math.max(0, parts.length - 2) };
        card.action = { type: "batch" };
        break;
      }
      case "parseWarnings": {
        const lines = new Set(item.rows.map(checkupLineOf));
        const warnings = state.parseWarnings.filter((warning) => warning.row !== null && lines.has(warning.row)).sort((x, y) => x.row - y.row);
        const first = warnings[0];
        // A row with too few columns shows how many it has; other issues have no short form.
        card.samples = first.code === "TooFewFields" && Number.isInteger(first.params?.cellCount) ? [{ line: first.row, value: first.params.cellCount, form: "columns" }] : [];
        card.places = card.samples.map(() => ({ index: item.rows.find((index) => checkupLineOf(index) === first.row), field: null }));
        const tooFew = warnings.every((warning) => warning.code === "TooFewFields" && Number.isInteger(warning.params?.headerCount) && warning.params.headerCount === first.params?.headerCount);
        card.detail = { rows: card.rows, headerCount: tooFew ? first.params.headerCount : null };
        card.action = checkupViewAction("parseWarnings", item.cells, card.rows);
        break;
      }
      default:
        break;
    }
    return card;
  });
}

// The checkup counts and the cards' figures, together (v3.4.0 commit 4).
function refreshCheckupSummary() {
  state.checkupSummary = buildCheckupSummary();
  state.checkupCards = buildCheckupCardData(state.checkupSummary);
  state.checkupOthers = state.checkupSummary ? buildCheckupOtherData() : null;
  state.checkupChecked = buildCheckupCheckedData(state.checkupSummary);
  state.checkupHandled = state.checkupSummary ? buildCheckupHandledData() : null;
}

// The cards in the current language, from state.checkupCards: words only, no row is read.
function buildCheckupCards() {
  return (state.checkupCards || []).map((card) => {
    const detail = card.detail;
    const lines = (list) => list.map(formatInteger);
    let sentence = "";
    switch (card.kind) {
      case "suspectedTotal": sentence = formatCheckupTotalDetail(detail.count); break;
      case "duplicateRows": sentence = formatCheckupDuplicateDetail(detail.groups, detail.size, lines(detail.lines), detail.more); break;
      case "formulaError": sentence = formatCheckupFormulaDetail(detail.fields, detail.cells); break;
      case "conversion": sentence = formatCheckupConversionDetail(detail.parts); break;
      case "placeholder": sentence = formatCheckupPlaceholderDetail(detail.keys, detail.failing ? { lines: lines(detail.failing.lines), more: detail.failing.more, key: detail.failing.keys.join(Lpick(LIST_SEPARATOR)), date: detail.failing.date } : null); break;
      case "dateStyle": sentence = formatCheckupDateDetail(lines(detail.lines), detail.more, detail.mainCount, detail.mainSample, detail.others); break;
      case "lookAlike": sentence = formatCheckupLookAlikeDetail(detail.parts.map((part) => ({ ...part, example: formatVisibleText(part.example) })), detail.more); break;
      case "parseWarnings": sentence = formatCheckupReadingDetail(detail.rows, detail.headerCount); break;
      default: break;
    }
    const action = card.action;
    let label = "";
    if (action.type === "batch") label = Lpick(CHECKUP_BATCH_ACTION);
    // v4.1.0 ① (spec 1.1): a card whose action is to go to its places says 逐个改 (or its one place).
    else label = formatCheckupOneByOne(card.kind, checkupHasOnePlace(card.kind));
    const samples = card.samples.map((sample) => ({
      line: sample.line,
      text: sample.form === "columns" ? formatCheckupColumns(sample.value) : sample.form === "visible" ? formatVisibleText(sample.value) : sample.value
    }));
    return { kind: card.kind, rows: card.rows, others: card.others, affects: card.affects, samples, detail: sentence, action: { type: action.type, category: action.category, label } };
  });
}

// v4.1.0 ①: whether a card's kind has a single place (a cell, or a row), from the checkup's cells.
function checkupHasOnePlace(kind) {
  return state.checkupSummary?.kinds.find((item) => item.kind === kind)?.cells.length === 1;
}

// A sample's text: escaped, each shown space (␣) as a light element of its own, as on the boards.
function checkupSampleHtml(text) {
  return escapeHtml(text).split("␣").join('<span class="checkup-sample-space">␣</span>');
}

function renderCheckupCards(summary) {
  const cards = summary && summary.rowCount ? buildCheckupCards() : [];
  dom.checkupNeeds.classList.toggle("hidden", !cards.length);
  dom.checkupOverlap.textContent = cards.length && summary.multiRows ? formatCheckupOverlap(summary.rowCount) : "";
  dom.checkupCards.innerHTML = cards.map((card) => {
    const unit = formatCheckupUnit(card.rows);
    const samples = card.samples.map((sample, position) => ({ ...sample, position })).filter((sample) => sample.line !== null || sample.text !== "").map((sample) => (
      `${sample.line !== null ? `<button type="button" class="checkup-sample-line" data-checkup-action="sample" data-checkup-kind="${card.kind}" data-checkup-sample="${sample.position}" aria-label="${escapeHtml(formatDataRowButton(formatInteger(sample.line)))}">${escapeHtml(formatInteger(sample.line))}</button>` : ""}${sample.text !== "" ? `<span class="checkup-sample">${checkupSampleHtml(sample.text)}</span>` : ""}`
    )).join("");
    const action = card.action;
    const one = checkupHasOnePlace(card.kind);
    const label = action.type === "view" ? ` aria-label="${escapeHtml(formatCheckupOneByOneLabel(card.kind, one))}"` : action.type === "batch" ? ` aria-label="${escapeHtml(formatCheckupBatchLabel(card.kind))}"` : "";
    return `<article id="checkupCard-${card.kind}" class="checkup-card" data-kind="${card.kind}">`
      + '<div class="checkup-card-body">'
      + `<div class="checkup-card-head"><span class="checkup-card-icon" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${CHECKUP_ICON_PATHS[card.kind]}</svg></span>`
      + `<h4 class="checkup-card-title">${escapeHtml(Lpick(CHECKUP_KIND_NAMES[card.kind]))}</h4>`
      + `<p class="checkup-card-count"><b>${escapeHtml(formatInteger(card.rows))}</b><small>${escapeHtml(unit)}</small></p></div>`
      + (samples ? `<div class="checkup-samples">${samples}</div>` : "")
      + (card.affects ? `<span class="checkup-tag">${escapeHtml(Lpick(CHECKUP_AFFECTS_TAG))}</span>` : "")
      + `<p class="checkup-detail">${escapeHtml(card.detail)}</p>`
      + (card.others ? `<p class="checkup-others">${escapeHtml(formatCheckupOthers(card.others))}</p>` : "")
      + "</div>"
      // v3.5.0: a card whose own action is something else has a 查看 of its own, to the left (v4.1.0 ①: 逐个改).
      + (action.type === "view" ? "" : `<div class="checkup-card-foot"><button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="${card.kind}" aria-label="${escapeHtml(formatCheckupOneByOneLabel(card.kind, one))}">${escapeHtml(formatCheckupOneByOne(card.kind, one))}</button>`)
      + `<button class="checkup-action" type="button" data-checkup-action="${action.type}" data-checkup-kind="${card.kind}"${label}>${escapeHtml(action.label)}</button>`
      + (action.type === "view" ? "" : "</div>")
      + "</article>";
  }).join("");
}

// ---- v3.4.0 commit 5: 其他发现 (F, C3) and 查过的项目 (R21) ----
const CHECKUP_FINDING_LINE_LIMIT = 5;

// 其他发现: what the quality page found on every row that the checkup does not count, in the order
// of F1; only figures, file rows and values (the words are written when drawn). Made with the
// checkup counts (refreshCheckupSummary()), so a filter or a language switch reads no row. It scans
// no column: the ID rows come with state.idDuplicates and the outlier rows are kept per profile
// (checkupOutlierRows()). v3.4.1: the findings count the rows in analysis (the quality layer), so the
// rows left out are in none of them and no finding says they are left out (v3.4.0's half sentence, C3).
function buildCheckupOtherData() {
  const rows = state.rows;
  const qualityProfiles = getQualityProfiles();
  const rowTotal = getQualityRowCount();
  const totalSet = new Set(state.suspectedTotals.map((item) => item.index));
  const findings = [];
  // 编号重复: per ID field, its duplicate values' rows; "就是整行重复的…" when they are all duplicate rows.
  const duplicateRowSet = new Set((state.duplicateRowGroups || []).flat());
  qualityOf("idDuplicates").filter((item) => !item.mostlyRepeated && item.duplicateValueCount > 0).forEach((item) => {
    const sorted = qualityOf("idDuplicateRowIndexes").get(item.field) || [];
    findings.push({
      kind: "idDuplicate",
      field: item.field,
      values: item.duplicateValueCount,
      duplicateRows: sorted.length > 0 && sorted.every((index) => duplicateRowSet.has(index)),
      ...checkupLines(sorted, CHECKUP_FINDING_LINE_LIMIT)
    });
  });
  // 整列为空 and 空值 (the blanks of the other columns), as the quality page counts them.
  const emptyFields = qualityProfiles.filter((profile) => profile.typeKey !== "ignore" && rowTotal > 0 && profile.missingCount === rowTotal).map((profile) => profile.field);
  const blankProfiles = qualityProfiles.filter((profile) => profile.missingCount > 0 && !emptyFields.includes(profile.field) && !isFieldDropped(profile.field));
  const blankCount = blankProfiles.reduce((sum, profile) => sum + profile.missingCount, 0);
  if (emptyFields.length) findings.push({ kind: "emptyColumns", fields: emptyFields, rows: rowTotal, blanksBelow: blankCount > 0 });
  if (blankCount) {
    // On suspected total rows only? Then they are named; otherwise the two columns with the most.
    const blankRowsOf = (indexes) => {
      let cells = 0;
      const withBlanks = [];
      indexes.forEach((index) => {
        const count = blankProfiles.filter((profile) => isMissingOrConfirmed(rows[index][profile.field], profile.confirmedKeys)).length;
        cells += count;
        if (count) withBlanks.push(index);
      });
      return { cells, withBlanks };
    };
    const onTotals = blankRowsOf([...totalSet].filter((index) => !isQualityExcluded(index)));
    const top = blankProfiles.map((profile) => ({ field: profile.field, count: profile.missingCount })).sort((a, b) => b.count - a.count).slice(0, 2);
    findings.push({
      kind: "blanks",
      count: blankCount,
      fields: blankProfiles.map((profile) => profile.field),
      totalLines: onTotals.cells === blankCount ? onTotals.withBlanks.sort((a, b) => a - b).map(checkupLineOf).filter((line) => line !== null) : null,
      top
    });
  }
  // “无 / -” (the second tier of placeholder spellings, not treated as blank, columns not ignored).
  const maybe = qualityOf("placeholders").filter((entry) => entry.count > 0 && entry.tier !== "common" && !entry.confirmed && !entry.fieldIgnored);
  if (maybe.length) {
    findings.push({
      kind: "maybe",
      entries: maybe.map((entry) => ({ field: entry.field, key: entry.key, count: entry.count }))
    });
  }
  // 偏大或偏小: the quality page's statistics, read as listOutlierRows() reads them.
  const outlierParts = [];
  const outlierRows = [];
  let high = 0;
  let low = 0;
  getQualityNumericStats().filter((stat) => stat.outlierCount > 0).forEach((stat) => {
    const profile = getFieldProfile(stat.field);
    if (!profile) return;
    const found = checkupOutlierRows(profile, stat, state.formatScans);
    high += found.high;
    low += found.low;
    found.indexes.forEach((index) => {
      if (!isQualityExcluded(index)) outlierRows.push(index);
    });
    outlierParts.push({ field: stat.field, count: stat.outlierCount });
  });
  if (outlierParts.length) {
    const unique = [...new Set(outlierRows)];
    findings.push({
      kind: "outliers",
      parts: outlierParts,
      direction: low === 0 ? "high" : high === 0 ? "low" : "both",
      totalRows: unique.every((index) => totalSet.has(index)) ? unique.length : 0
    });
  }
  // 写着合计但对不上 (R7): the labelled rows of the last check that are not suspected totals.
  const checked = state.profiles.some((profile) => profile.typeKey === "numeric");
  const unmatched = checked ? (state.suspectedTotalLabelIndexes || []).filter((index) => !totalSet.has(index)).sort((a, b) => a - b) : [];
  if (unmatched.length) {
    findings.push({ kind: "labelMismatch", count: unmatched.length, indexes: unmatched, ...checkupLines(unmatched, CHECKUP_FINDING_LINE_LIMIT) });
  }
  if (qualityOf("constantFields").length) {
    findings.push({ kind: "constant", fields: qualityOf("constantFields").map((item) => ({ field: item.field, value: item.value, missingCount: item.missingCount })) });
  }
  if (qualityOf("numericLooking").length) {
    findings.push({ kind: "numericLooking", items: qualityOf("numericLooking").map((item) => ({ field: item.field, valueCount: item.valueCount, numericCount: item.numericCount })) });
  }
  const conflicts = buildNumberConversionSummary(state.profiles).filter((item) => item.conflictUnits.length);
  if (conflicts.length) findings.push({ kind: "unitConflict", items: conflicts.map((item) => ({ field: item.field, units: item.conflictUnits.map((unit) => unit.unit) })) });
  return findings;
}

// 查过的项目 (R21), only when nothing needs attention: the counted rows left out, the number
// columns and the date columns with their one writing (the scans the date styles keep).
function buildCheckupCheckedData(summary) {
  if (!summary || summary.rowCount) return null;
  const active = state.profiles.filter((profile) => profile.typeKey !== "ignore");
  return {
    excluded: countExcludedRows(),
    deleted: countDeletedRows(),
    numeric: active.filter((profile) => profile.typeKey === "numeric").length,
    dates: active.filter((profile) => profile.typeKey === "date").map((profile) => ({
      field: profile.field,
      // v4.1.0 ②a (spec 6.4): the counted rows' sample, through the getter (contract 25).
      sample: state.formatScans.dateStyles.get(profile.field)?.[0]?.sample ?? displayValue(getQualityProfile(profile.field)?.sampleValues?.[0] ?? "")
    }))
  };
}

function renderCheckupOthers(summary) {
  const findings = summary ? state.checkupOthers || [] : [];
  dom.checkupOthers.classList.toggle("hidden", !findings.length);
  // D6: with nothing to fix there are no rows above to compare with.
  dom.checkupOthersNote.textContent = findings.length && summary.rowCount ? formatCheckupOthersNote(summary.rowCount) : "";
  dom.checkupOthersList.innerHTML = findings.map((finding, position) => {
    const { title, note } = CHECKUP_FINDING_WORDS[finding.kind](finding);
    return `<button type="button" class="checkup-finding" data-checkup-finding="${position}"><b class="checkup-finding-title">${escapeHtml(title)}</b>`
      + `<span class="checkup-finding-note">${escapeHtml(note)}</span>`
      + `<span class="checkup-finding-tag">${escapeHtml(Lpick(CHECKUP_FINDING_TAGS[CHECKUP_FINDING_TAG_OF[finding.kind]]))}</span>`
      // v4.1.0 ① (spec 1.1): where it goes, in blue.
      + `<span class="checkup-finding-go">${escapeHtml(Lpick(CHECKUP_FINDING_GO[CHECKUP_FINDING_TAG_OF[finding.kind] === "check" ? "check" : "fix"]))}</span></button>`;
  }).join("");
}

function renderCheckupChecked(summary) {
  const data = summary && !summary.rowCount ? state.checkupChecked : null;
  dom.checkupChecked.classList.toggle("hidden", !data);
  dom.checkupOpenStats.classList.toggle("hidden", !data);
  dom.checkupOpenCharts.classList.toggle("hidden", !data);
  dom.checkupCheckedList.innerHTML = data ? formatCheckupCheckedItems(data).map(([title, note]) => (
    `<li class="checkup-checked-item"><span class="checkup-check" aria-hidden="true"></span><b>${escapeHtml(title)}</b><span class="checkup-checked-note">${escapeHtml(note)}</span></li>`
  )).join("") : "";
}

// v3.5.1: a finding opens the bar of the 数据 module, at its places or its columns.
function handleCheckupFindingClick(event) {
  const button = event.target.closest("button[data-checkup-finding]");
  if (!button) return;
  const finding = (state.checkupOthers || [])[Number(button.dataset.checkupFinding)];
  if (finding) openDataJump({ finding });
}

// ---- v3.4.0 commit 6: card actions, the toast and 已处理 (G) ----
// Facts of rows left out of one kind, for the toast and 已处理: { count, lines, more } (the first
// five file rows), and for duplicate rows the groups they come from and, with one group, its kept row.
function checkupExclusionFacts(kind, indexes) {
  const sorted = [...indexes].sort((a, b) => a - b);
  const facts = { count: sorted.length, ...checkupLines(sorted, CHECKUP_FINDING_LINE_LIMIT), groups: 0, kept: null };
  if (kind === "duplicateRows") {
    const out = new Set(sorted);
    const groups = (state.duplicateRowGroups || []).filter((group) => group.some((index) => out.has(index)));
    facts.groups = groups.length;
    if (groups.length === 1) facts.kept = checkupLineOf(groups[0][0]);
  }
  return facts;
}

// The rows of a kind left out now (as setRowExclusion() reads them).
function getExcludedRowsOf(kind) {
  return state.exclusionSourceRows === state.rows ? state.excludedRows[kind] : [];
}

// 已处理: the rows left out (per kind) and the cells treated as blank (every confirmed spelling: their
// cells come from the kept placeholder scans, one field and key after another), or null when nothing
// is. Made with the checkup counts, so a filter or a language switch reads no row.
function buildCheckupHandledData() {
  const data = { suspectedTotal: null, duplicateRows: null, placeholder: null };
  ["suspectedTotal", "duplicateRows"].forEach((kind) => {
    const indexes = getExcludedRowsOf(kind);
    if (indexes.length) data[kind] = checkupExclusionFacts(kind, indexes);
  });
  // v3.4.1: the cells of the rows in analysis (a spelling only the left-out rows hold has count 0).
  const confirmed = qualityOf("placeholders").filter((entry) => entry.confirmed && entry.count);
  if (confirmed.length) {
    // Each spelling once, by its first row (ties: the order of the quality page's list).
    const firsts = new Map();
    confirmed.forEach((entry) => {
      const cells = checkupPlaceholderCells(entry.field, state.formatScans);
      const indexes = cells.indexes.filter((index, position) => cells.keys[position] === entry.key);
      const known = firsts.get(entry.key);
      if (known) known.indexes.push(...indexes);
      else firsts.set(entry.key, { key: entry.key, indexes });
    });
    const keys = [...firsts.values()].map((item) => ({ key: item.key, indexes: item.indexes.sort((a, b) => a - b) }))
      .sort((a, b) => (a.indexes[0] ?? Infinity) - (b.indexes[0] ?? Infinity));
    data.placeholder = {
      count: confirmed.reduce((sum, entry) => sum + entry.count, 0),
      keys: keys.slice(0, 3).map((item) => ({ key: item.key, ...checkupLines(item.indexes, 3) })),
      moreKeys: keys.length > 3
    };
  }
  return data.suspectedTotal || data.duplicateRows || data.placeholder ? data : null;
}

function renderCheckupHandled(summary) {
  const items = summary && state.checkupHandled ? formatCheckupHandledItems(state.checkupHandled) : [];
  // ⑨ (spec 5.3): the 数据 module's changes on top, with 查看改动; none without a change.
  const changes = summary && state.rows.length ? describeCheckedTableChanges() : { count: 0 };
  dom.checkupHandledSection.classList.toggle("hidden", !items.length && !changes.count);
  const changesItem = changes.count
    ? `<li class="checkup-handled-item"><span class="checkup-check" aria-hidden="true"></span><span class="checkup-handled-text"><b>${escapeHtml(formatCheckupTableChanges(changes))}</b></span>`
      + `<button type="button" class="secondary-button checkup-handled-undo" data-checkup-changes="open">${escapeHtml(Lpick(CHECKUP_SEE_CHANGES))}</button></li>`
    : "";
  dom.checkupHandled.innerHTML = changesItem + items.map((item) => {
    const label = item.kind === "placeholder" ? formatCheckupTreatUndoLabel(state.checkupHandled.placeholder.count) : exclusionUndoLabel(item.kind);
    return `<li class="checkup-handled-item"><span class="checkup-check" aria-hidden="true"></span><span class="checkup-handled-text"><b>${escapeHtml(item.title)}</b><span class="checkup-handled-note">${escapeHtml(item.note)}</span></span>`
      + `<button type="button" class="secondary-button checkup-handled-undo" data-checkup-undo="${item.kind}" aria-label="${escapeHtml(label)}">${escapeHtml(L("撤销", "Undo"))}</button></li>`;
  }).join("");
}

// The toast (G3): only the last first-screen operation, with 撤销 when it changed something (undo is
// the operation that takes it back). role="status" on its text; the focus stays where it was (R16).
// A language switch writes it again (a one-off message). Empty: it folds away.
function writeCheckupToast(message, tone = "", undo = null) {
  writeOneOffMessage(dom.checkupToastText, "checkup-toast-text", message, tone);
  const shown = Boolean(dom.checkupToastText.textContent);
  state.checkupToast = shown && undo ? { undo } : null;
  dom.checkupToast.classList.toggle("is-empty", !shown);
  dom.checkupToast.dataset.tone = shown ? tone : "";
  dom.checkupToastUndo.classList.toggle("hidden", !state.checkupToast);
}

// A new import, another worksheet or another module: the toast goes; 已处理 stays (it is state).
function clearCheckupToast() {
  writeCheckupToast("");
}

function undoCheckupToast() {
  const toast = state.checkupToast;
  if (toast) toast.undo();
}

// 不计入分析 / 撤销 from the first screen: setRowExclusion() with the toast for its refusal.
function setCheckupExclusion(kind, on) {
  const before = state.checkupSummary ? state.checkupSummary.rowCount : 0;
  const leftOutBefore = getExcludedRowsOf(kind);
  const refuse = (message, tone) => writeCheckupToast(message, tone);
  if (!setRowExclusion(kind, on, refuse)) return false;
  const facts = checkupExclusionFacts(kind, on ? getExcludedRowsOf(kind) : leftOutBefore);
  const after = state.checkupSummary ? state.checkupSummary.rowCount : 0;
  writeCheckupToast(() => `${formatCheckupExclusionToast(kind, facts, on)}${L("", " ")}${formatCheckupRowsChange(before, after)}`, "success", () => setCheckupExclusion(kind, !on));
  return true;
}

// Confirmed placeholder keys per field, copied.
function copyPlaceholderConfirmations() {
  return Object.fromEntries(Object.entries(state.placeholderConfirmations).map(([field, keys]) => [field, [...keys]]));
}

// The cells treated as blank now (every confirmed spelling).
function countTreatedCells() {
  return qualityOf("placeholders").filter((entry) => entry.confirmed).reduce((sum, entry) => sum + entry.count, 0);
}

// The confirmations become target (field -> keys) from the first screen: updatePlaceholderConfirmations()
// with the toast, no focus moved. on: cells were treated as blank (count of them), or no longer.
// The toast's 撤销 sets the confirmations back. The quality page's message stays as it was.
function setCheckupConfirmations(target, count, on) {
  const before = state.checkupSummary ? state.checkupSummary.rowCount : 0;
  const previous = copyPlaceholderConfirmations();
  const message = () => `${formatCheckupTreatToast(count, on)}${L("", " ")}${formatCheckupRowsChange(before, state.checkupSummary ? state.checkupSummary.rowCount : 0)}`;
  const setMessage = (text, tone) => writeCheckupToast(text, tone, tone === "success" ? () => setCheckupConfirmations(previous, count, !on) : null);
  const keysByField = Object.create(null);
  new Set([...Object.keys(previous), ...Object.keys(target)]).forEach((field) => {
    keysByField[field] = target[field] ? [...target[field]] : [];
  });
  return updatePlaceholderConfirmations(keysByField, message, { setMessage, focus: false });
}

// 导出体检报告: refused while drafts wait, with the refusal on the first screen (report.js stays as
// it is, so the check is made here before calling it).
function exportCheckupReport() {
  if (state.rows.length && hasFieldConfigDraftChanges()) {
    writeCheckupToast(() => Lpick(CHECKUP_REPORT_DRAFT_REFUSAL), "warning");
    return;
  }
  exportHtmlReport();
}

// 已处理's 撤销 (bound in script.js).
function handleCheckupHandledClick(event) {
  const button = event.target.closest("button[data-checkup-undo], button[data-checkup-changes]");
  if (!button) return;
  // ⑨: 查看改动 (the first line's button).
  if (button.dataset.checkupChanges !== undefined) {
    openDataChangesFromCheckup();
    return;
  }
  const kind = button.dataset.checkupUndo;
  if (kind === "placeholder") setCheckupConfirmations({}, countTreatedCells(), false);
  else setCheckupExclusion(kind, false);
}

// ⑨: 查看改动 opens the 数据 module with the list of the changes open.
function openDataChangesFromCheckup() {
  showModule("dataSection");
  if (document.body.dataset.module !== "dataSection") return;
  toggleDataChangeList(true);
}

// v3.4.1: the card a segment leads to flashes for a second (.is-flash, style.css). The class is
// taken off and read back first, so a second click starts the animation again; a timer takes it off
// (with reduced motion there is no animation to end); a click before it ends clears it. The focus
// stays where it was. The pending timer is kept on the function (no load-time state).
function flashCheckupCard(card) {
  card.classList.remove("is-flash");
  void card.offsetWidth;
  card.classList.add("is-flash");
  if (flashCheckupCard.pending) {
    clearTimeout(flashCheckupCard.pending.timer);
    if (flashCheckupCard.pending.card !== card) flashCheckupCard.pending.card.classList.remove("is-flash");
  }
  const pending = { card, timer: null };
  pending.timer = setTimeout(() => {
    card.classList.remove("is-flash");
    if (flashCheckupCard.pending === pending) flashCheckupCard.pending = null;
  }, 1000);
  flashCheckupCard.pending = pending;
}

// Clicks on the checkup (script.js binds the bar and the cards): a coloured segment scrolls to its
// card (the dark one to the first card with rows of several kinds); a card's action calls what the
// quality page and the export module call, with the toast and the refusals on the first screen.
function handleCheckupClick(event) {
  const segment = event.target.closest(".checkup-segment");
  if (segment) {
    const kind = segment.dataset.kind;
    const summary = state.checkupSummary;
    if (!summary || kind === "clean") return;
    const target = kind === "multi" ? summary.kinds.find((item) => item.otherKindRows > 0)?.kind : kind;
    const card = target && document.getElementById(`checkupCard-${target}`);
    if (card) {
      card.scrollIntoView({ block: "start" });
      flashCheckupCard(card);
    }
    return;
  }
  const button = event.target.closest("button[data-checkup-action]");
  if (!button || !state.checkupSummary) return;
  const card = buildCheckupCards().find((item) => item.kind === button.dataset.checkupKind);
  if (!card) return;
  // v3.5.0: a sample's row number and the second 查看 open the 数据 module, as 查看 does.
  if (button.dataset.checkupAction === "sample") {
    const place = state.checkupCards.find((item) => item.kind === card.kind)?.places[Number(button.dataset.checkupSample)];
    if (place) openDataJump({ cardKind: card.kind, index: place.index, field: place.field });
    return;
  }
  if (button.dataset.checkupAction === "open") {
    openDataJump({ cardKind: card.kind });
    return;
  }
  switch (card.action.type) {
    case "view":
      openDataJump({ cardKind: card.kind });
      break;
    case "batch":
      // v4.1.0 ③: the 一起改 panel over the 数据 table; 取消 and Esc come back to this button.
      openDataBatch(card.kind, { module: "overviewSection", kind: card.kind });
      break;
    default:
      break;
  }
}

// v3.0.0: a quality subsection's note shows its first line; 展开 / 收起 shows the rest. The text
// is all in the page either way.
function toggleSectionNote(event) {
  const button = event.target.closest(".note-toggle");
  if (!button) return;
  const expand = button.getAttribute("aria-expanded") !== "true";
  button.previousElementSibling.classList.toggle("is-expanded", expand);
  button.setAttribute("aria-expanded", String(expand));
  button.textContent = expand ? L("收起", "Collapse") : L("展开", "Expand");
}

// v3.0.0 dirty data: table cells are capped and cut (style.css); hovering one that is cut shows
// its full text. Added on hover, so the tables' HTML stays as it was.
function showTruncatedCellTitle(event) {
  const cell = event.target.closest(".table-wrap td, .table-wrap th");
  if (!cell || cell.title || cell.scrollWidth <= cell.clientWidth) return;
  cell.title = cell.textContent;
}

// A category field's values are concentrated enough to summarise when there are at most
// INSIGHT_CATEGORY_MAX_DISTINCT distinct values in the current rows and the top category
// repeats. The category conclusion and the category chart's default field both use it.
function isConcentratedCategory(item) {
  return Boolean(item.top.length && item.distinctCount <= INSIGHT_CATEGORY_MAX_DISTINCT && item.top[0].count >= 2);
}

// The first category field, in field order, that isConcentratedCategory().
function findConcentratedCategory(categoryStats) {
  return categoryStats.find(isConcentratedCategory);
}

// The sentence under the category chart for the chart's selected field, "" when there is
// nothing to say (no field, no rows). The field is looked up in state.categoryStats, which
// is built from the current analysis rows.
function buildCategoryInsight(field) {
  if (!field || !getAnalysisRows().length) return "";
  const item = state.categoryStats.find((entry) => entry.field === field);
  if (!item) return "";
  if (isConcentratedCategory(item)) {
    const top = item.top[0];
    return L(`分类字段「${field}」中占比最高的类别是「${top.name}」，出现 ${formatInteger(top.count)} 次，占比 ${formatPercent(top.ratio)}。`, `In “${field}”, the most common value is “${top.name}”: ${enCount(top.count, "time", "times")}, ${formatPercent(top.ratio)}.`);
  }
  if (!item.top.length) return L(`「${field}」当前没有可统计的取值，不做概括。`, `“${field}” has no values to count right now, so there is no summary.`);
  return L(`「${field}」取值比较分散（超过 ${INSIGHT_CATEGORY_MAX_DISTINCT} 个不同值，或没有重复出现的值），不做概括。`, `“${field}” is too scattered to summarize (more than ${INSIGHT_CATEGORY_MAX_DISTINCT} distinct values, or no value appears twice).`);
}

function renderCategoryInsight() {
  state.chartInsights.category = buildCategoryInsight(dom.categoryChartField.value);
  setChartInsight(dom.categoryChartInsight, state.chartInsights.category);
}

function renderTrendInsight() {
  const field = dom.dateChartField.value;
  // v3.2.0: the figures are kept until the next refresh; a language switch only writes the
  // sentence again (formatTrendInsight()).
  state.trendInsightData = field && getAnalysisRows().length ? computeTrendInsight(field) : null;
  state.chartInsights.trend = state.trendInsightData ? formatTrendInsight(state.trendInsightData) : "";
  setChartInsight(dom.dateChartInsight, state.chartInsights.trend);
}

// Both conclusions follow the chart selects, so every path that rebuilds the selects or
// the analysis rows calls this after populateControls() / refreshCharts(); a change of one
// of the two selects only redoes its own sentence (script.js).
function renderChartInsights() {
  renderCategoryInsight();
  renderTrendInsight();
}

function setChartInsight(element, text) {
  element.textContent = text;
  element.classList.toggle("hidden", !text);
}

const ROW_TABLE_PAGE_SIZE = 50;

// One page of rowCount rows: page clamped to 1..pageCount (anything else reads as 1),
// and the slice bounds of that page.
function getRowPage(rowCount, page) {
  const pageCount = Math.max(1, Math.ceil(rowCount / ROW_TABLE_PAGE_SIZE));
  const wanted = Math.floor(Number(page));
  const current = Number.isFinite(wanted) ? Math.min(Math.max(wanted, 1), pageCount) : 1;
  return { page: current, pageCount, start: (current - 1) * ROW_TABLE_PAGE_SIZE, end: current * ROW_TABLE_PAGE_SIZE };
}

// The page a pager button leads to: first, prev, next or last.
function movePage(action, page, pageCount) {
  if (action === "first") return 1;
  if (action === "prev") return Math.max(1, page - 1);
  if (action === "next") return Math.min(pageCount, page + 1);
  if (action === "last") return pageCount;
  return page;
}

// Pager buttons: first and previous disabled on the first page, next and last on the
// last one. buttons: [first, prev, next, last].
function setPagerButtons(buttons, page, pageCount) {
  buttons.forEach((button, index) => {
    button.disabled = index < 2 ? page <= 1 : page >= pageCount;
  });
}

// Table HTML of one page of rows: the file row ("—" when the row has none), an
// optional note column, then every field as displayed and escaped. entries:
// [{ row, line, note, highlightField, place }]; with a place (v3.5.0) the file row is a button that opens the
// 数据 module there; a null row (a parse warning without an
// imported row) leaves the field cells empty, and the highlightField cell gets
// class "cell-problem". Pure: no DOM, no state.
function buildRowTableHtml(fields, entries, { withNote = false } = {}) {
  const cell = (entry, field) => {
    if (!entry.row) return "<td></td>";
    const value = escapeHtml(displayValue(entry.row[field]));
    return entry.highlightField !== undefined && entry.highlightField !== null && field === entry.highlightField
      ? `<td class="cell-problem">${value}</td>`
      : `<td>${value}</td>`;
  };
  return `
    <thead>
      <tr><th>${L("文件行号", "File row")}</th>${withNote ? `<th>${L("说明", "Note")}</th>` : ""}${fields.map((field) => `<th>${escapeHtml(field)}</th>`).join("")}</tr>
    </thead>
    <tbody>
      ${entries.map((entry) => `<tr><td>${entry.line === null || entry.line === undefined ? "—" : entry.place === undefined || entry.place === null ? escapeHtml(entry.line) : `<button type="button" class="data-row-button" data-data-row="${entry.place}" aria-label="${escapeHtml(formatDataRowButton(entry.line))}">${escapeHtml(entry.line)}</button>`}</td>${withNote ? `<td>${escapeHtml(entry.note || "")}</td>` : ""}${fields.map((field) => cell(entry, field)).join("")}</tr>`).join("")}
    </tbody>
  `;
}

// ---- v3.5.0: the 数据 module (口径 A, B1–B5) ----
// The rows the 数据 module shows: every row of the file, in file order, the rows left out too; no
// filter. The one place it reads rows from (v4.0.0 will return the edited table here).
function getDataAreaRows() {
  return getCurrentTable().rows;
}

// One cell of the 数据 table: data-row is the index into state.rows, data-col the field's position in
// state.fields (never the field's name, which may hold quotes). The value as displayed everywhere.
// mark: the classes of a place of the open bar, or "". was (v4.0.0 ③): the text the cell had at import
// when it was changed (a formula error's with its note), else undefined: a small blue triangle and
// “原来是：…” (a blank one “（空值）”) on hover.
// v4.1.0 ③: preview, while the 一起改 panel is open: { now (what it shows now), after } for a cell it changes:
// the text now struck through in gray, then the text after in blue (a blank “（空值）”).
function buildDataAreaCellHtml(rowIndex, colIndex, value, mark = "", was = undefined, preview = undefined) {
  const classes = [mark, was === undefined ? "" : "is-edited", preview === undefined ? "" : "is-batch-preview"].filter(Boolean).join(" ");
  const title = was === undefined ? "" : ` title="${escapeHtml(formatDataCellWas(was))}"`;
  const content = preview === undefined
    ? escapeHtml(displayValue(value))
    : `<s class="data-batch-was">${escapeHtml(preview.now)}</s><span class="data-batch-to">${escapeHtml(preview.after === "" ? Lpick(DATA_BATCH_BLANK) : preview.after)}</span>`;
  return `<td data-row="${rowIndex}" data-col="${colIndex}"${classes ? ` class="${classes}"` : ""}${title}>${content}</td>`;
}

// What a changed cell had at import, for its title: the text, “（空值）” for a blank, the error of a
// formula error cell with “（公式错误）”.
function describeDataCellOriginal(index, field) {
  const errors = state.sourceFormulaErrors.get(state.baseRows[index]);
  if (errors && errors[field]) return { text: String(errors[field]), formulaError: true };
  const original = state.baseRows[index][field];
  return { text: original === null || original === undefined ? "" : String(original), formulaError: false };
}

// One page of the file's rows, state.dataPage clamped. A row left out of the analysis stays in its
// place, gray (is-excluded) with 不计入 in its row cell. The words are picked once per draw.
function renderDataArea() {
  const rows = getDataAreaRows();
  const { page, pageCount, start, end } = getRowPage(rows.length, state.dataPage);
  state.dataPage = page;
  const excluded = getExcludedIndexSet();
  // ⑤: a deleted row is said and drawn as deleted, never as left out (a row both deleted and left out is
  // deleted, spec 3.2).
  const table = getCurrentTable();
  let deletedCount = 0;
  let excludedCount = 0;
  excluded.forEach((index) => {
    if (!table.isDeleted(index)) excludedCount += 1;
  });
  for (let index = 0; index < rows.length; index += 1) {
    if (table.isDeleted(index)) deletedCount += 1;
  }
  dom.dataAreaNote.textContent = formatDataAreaNote(rows.length, excludedCount, deletedCount);
  [dom.dataGoToBefore.textContent, dom.dataGoToAfter.textContent] = Lpick(DATA_GO_TO_WORDS);
  dom.dataPageInfo.textContent = formatDataPageInfo(page, pageCount, rows.length);
  setPagerButtons([dom.dataFirstPage, dom.dataPrevPage, dom.dataNextPage, dom.dataLastPage], page, pageCount);
  const fields = state.fields;
  const tag = `<span class="data-excluded-tag">${escapeHtml(Lpick(DATA_AREA_EXCLUDED_TAG))}</span>`;
  const deletedTag = `<span class="data-excluded-tag">${escapeHtml(Lpick(DATA_AREA_DELETED_TAG))}</span>`;
  const goingTag = `<span class="data-excluded-tag data-batch-going">${escapeHtml(Lpick(DATA_BATCH_GOING_TAG))}</span>`;
  const droppedTag = `<span class="data-excluded-tag">${escapeHtml(Lpick(DATA_AREA_DROPPED_TAG))}</span>`;
  const body = [];
  // v4.1.0 ③: while the 一起改 panel is open the bar folds away, and its places are not marked; the cells
  // the panel changes show the change.
  const batch = getOpenDataBatch();
  const jump = batch ? null : state.dataJump;
  const current = jump ? jump.items[jump.position] : null;
  // A bar over columns: the one it is on.
  const currentColumn = jump && jump.columns ? jump.columns[jump.position] : undefined;
  // The kind picks the color of the places (style.css), the dot's of the bar and the card.
  dom.dataTable.dataset.kind = jump ? dataJumpKind(jump) : "";
  const dropped = new Set(fields.filter((field) => table.isDropped(field)));
  for (let index = start; index < Math.min(end, rows.length); index += 1) {
    const row = rows[index];
    const line = getSourceRowNumber(row);
    const isDeleted = table.isDeleted(index);
    const isExcluded = !isDeleted && excluded.has(index);
    // The open bar's places: whole rows (null) or fields; the place it is on has an outline.
    const marked = jump ? jump.marks.get(index) : undefined;
    const isCurrent = Boolean(current) && current.index === index;
    // v4.1.0 ⑤: a row the open panel would delete.
    const isGoing = Boolean(batch) && batch.deleting.has(index);
    const classes = [isDeleted ? "is-deleted" : "", isExcluded ? "is-excluded" : "", isGoing ? "is-batch-deleting" : "", marked === null ? "is-problem-row" : "", marked === null && isCurrent ? "is-current-row" : ""].filter(Boolean).join(" ");
    const placeOf = (field) => (field === currentColumn ? "is-problem-column" : marked && marked.has(field) ? `is-problem${isCurrent && current.field === field ? " is-current" : ""}` : "");
    // ⑥: a removed column's cells are striped (is-dropped) and cannot be changed.
    const markOf = (field) => [placeOf(field), dropped.has(field) ? "is-dropped" : ""].filter(Boolean).join(" ");
    // v4.0.0 ③: a changed cell says what it was.
    const edited = state.cellEdits.get(index);
    const wasOf = (field) => (edited && Object.prototype.hasOwnProperty.call(edited, field) ? describeDataCellOriginal(index, field) : undefined);
    // A formula error cell shows blank; its preview strikes through its error.
    const changes = batch ? batch.preview.get(index) : undefined;
    const previewOf = (field) => {
      if (!changes || !changes.has(field)) return undefined;
      const error = state.sourceFormulaErrors.get(row)?.[field];
      // v4.1.0 ④: the panel of writings shows the spaces and characters that cannot be seen.
      // ⑥: so do the tools (spaces found, trimmed or written by a replacement).
      const visible = batch.kind === "lookAlike" || isDataTool(batch.kind);
      return { now: error ? String(error) : visible && !isMissing(row[field]) ? formatVisibleText(ruleCellText(row[field])) : displayValue(row[field]), after: isDataTool(batch.kind) ? formatVisibleText(changes.get(field)) : changes.get(field) };
    };
    body.push(`<tr${classes ? ` class="${classes}"` : ""}><td class="data-line">${line === null ? "—" : escapeHtml(line)}${isDeleted ? deletedTag : isExcluded ? tag : ""}${isGoing ? goingTag : ""}</td>${fields.map((field, column) => buildDataAreaCellHtml(index, column, row[field], markOf(field), wasOf(field), previewOf(field))).join("")}</tr>`);
  }
  // v4.0.0 ③: the selected cell's input (and an open editor) leave with the old cells; they come back
  // into the new ones, with the focus they had.
  const focused = document.activeElement;
  const hadFocus = Boolean(focused) && (focused === dom.dataCellInput || focused === dom.dataCellEditor);
  dom.dataTable.innerHTML = `<thead><tr><th class="data-line-head">${escapeHtml(Lpick(DATA_AREA_ROW_HEAD))}</th>${fields.map((field) => {
    const classes = [field === currentColumn ? "is-current-column" : "", dropped.has(field) ? "is-dropped" : ""].filter(Boolean).join(" ");
    // ⑨: a removed column's struck-through name and 已去掉 by it, like 已删除 by a deleted row's number.
    return dropped.has(field)
      ? `<th class="${classes}"><span class="data-dropped-name">${escapeHtml(field)}</span>${droppedTag}</th>`
      : `<th${classes ? ` class="${classes}"` : ""}>${escapeHtml(field)}</th>`;
  }).join("")}</tr></thead><tbody>${body.join("")}</tbody>`;
  paintDataCellSelection({ focus: hadFocus });
  renderDataEditNotice();
  renderDataEditBar();
  // ⑤: the row cells open the row's menu; an open menu follows its row (drawn again, or closed when the
  // row is not on this page).
  markDataLineCells();
  if (state.dataRowMenu !== null) {
    if (getDataLineCell(state.dataRowMenu)) {
      renderDataRowMenu();
      placeDataRowMenu();
    } else closeDataRowMenu({ focus: false, keep: true });
  }
  // ⑥: the column names open the column's menu; an open one follows its column.
  markDataHeadCells();
  if (state.dataColumnMenu !== null) {
    if (getDataHeadCell(state.dataColumnMenu)) {
      renderDataColumnMenu();
      placeDataColumnMenu();
    } else closeDataColumnMenu({ focus: false });
  }
}

function goToDataPage(action) {
  // v4.0.0 ③: another page keeps an open editor's text.
  finishDataCellEdit();
  const { page, pageCount } = getRowPage(getDataAreaRows().length, state.dataPage);
  state.dataPage = movePage(action, page, pageCount);
  renderDataArea();
}

// 跳到第 N 行 (口径 B6): the file row in the box. Found, its page opens, the row goes to the middle,
// flashes for a second (as a card does) and its row cell takes the focus; not found, a sentence says
// so, or asks for a row number. An empty box: nothing happens.
function goToDataRow() {
  const text = String(dom.dataGoToRow.value).trim();
  setDataGoToMessage("");
  if (!text) return;
  const line = /^\d+$/.test(text) ? Number(text) : 0;
  if (line < 1) {
    setDataGoToMessage(() => formatDataRowNumberNeeded());
    return;
  }
  if (!state.dataRowIndex) {
    state.dataRowIndex = new Map();
    getDataAreaRows().forEach((row, index) => {
      const rowLine = getSourceRowNumber(row);
      if (rowLine !== null && !state.dataRowIndex.has(rowLine)) state.dataRowIndex.set(rowLine, index);
    });
  }
  const index = state.dataRowIndex.get(line);
  if (index === undefined) {
    setDataGoToMessage(() => formatDataRowNotFound(text));
    return;
  }
  state.dataPage = Math.floor(index / ROW_TABLE_PAGE_SIZE) + 1;
  renderDataArea();
  const row = dom.dataTable.querySelector?.(`td[data-row="${index}"]`)?.closest("tr");
  if (!row) return;
  row.scrollIntoView({ block: "center", behavior: "instant" });
  flashCheckupCard(row);
  const lineCell = row.cells[0];
  lineCell.tabIndex = -1;
  lineCell.focus({ preventScroll: true });
}

function setDataGoToMessage(message) {
  writeOneOffMessage(dom.dataGoToMessage, "data-go-to-message", message, "");
}

// A new import: the rows' numbers, the box and its sentence.
function clearDataGoTo() {
  state.dataRowIndex = null;
  dom.dataGoToRow.value = "";
  setDataGoToMessage("");
}

// ---- v4.0.0 ③: changing cells in the 数据 module (spec 5.1, R23, R27, R31) ----
// state.dataCell: the selected cell { row, col } (row: index into state.rows, col: the field's
// position), or null. state.dataCellEdit: the open editor { row, col, field, start }, or null. The
// selected cell holds #dataCellInput, an input no one sees that takes the keys and an IME's
// composition (R27); typing there opens #dataCellEditor in the cell.

function getDataCellElement(row, col) {
  return dom.dataTable.querySelector?.(`td[data-row="${row}"][data-col="${col}"]`) || null;
}

// The selection on the page drawn: the cell's outline, the input or the open editor in it. Off the
// page (or none), the two wait in their holder.
function paintDataCellSelection({ focus = false } = {}) {
  dom.dataTable.querySelectorAll?.("td.is-selected").forEach((cell) => cell.classList.remove("is-selected"));
  const at = state.dataCell;
  const cell = at ? getDataCellElement(at.row, at.col) : null;
  if (!cell) {
    dom.dataCellHolder.append?.(dom.dataCellInput, dom.dataCellEditor);
    return;
  }
  cell.classList.add("is-selected");
  const edit = state.dataCellEdit;
  if (edit && edit.row === at.row && edit.col === at.col) {
    dom.dataCellHolder.append?.(dom.dataCellInput);
    // The cell keeps the width it had with its text and the editor takes its inner width, both in px
    // (a percentage would still widen the column): the column does not move.
    const width = cell.getBoundingClientRect ? cell.getBoundingClientRect().width : cell.offsetWidth;
    if (width && cell.style) {
      const style = typeof getComputedStyle === "function" ? getComputedStyle(cell) : null;
      const sides = style ? ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((sum, name) => sum + (parseFloat(style[name]) || 0), 0) : 0;
      const inner = width - sides;
      cell.style.width = cell.style.minWidth = cell.style.maxWidth = `${width}px`;
      if (dom.dataCellEditor.style) dom.dataCellEditor.style.width = `${Math.max(0, inner)}px`;
    }
    cell.textContent = "";
    cell.append?.(dom.dataCellEditor);
    if (focus) dom.dataCellEditor.focus?.({ preventScroll: true });
    return;
  }
  dom.dataCellHolder.append?.(dom.dataCellEditor);
  cell.append?.(dom.dataCellInput);
  const row = getDataAreaRows()[at.row];
  dom.dataCellInput.setAttribute("aria-label", formatDataCellLabel(getSourceRowNumber(row), state.fields[at.col], displayValue(row[state.fields[at.col]])));
  if (focus) dom.dataCellInput.focus?.({ preventScroll: true });
}

// Selects a cell (clamped to the table), on its page, in view; focus: the input takes the focus.
function selectDataCell(row, col, { focus = true } = {}) {
  const rows = getDataAreaRows();
  if (!rows.length || !state.fields.length) return;
  const at = { row: Math.max(0, Math.min(rows.length - 1, row)), col: Math.max(0, Math.min(state.fields.length - 1, col)) };
  state.dataCell = at;
  const page = Math.floor(at.row / ROW_TABLE_PAGE_SIZE) + 1;
  if (page !== state.dataPage) {
    state.dataPage = page;
    renderDataArea();
  }
  paintDataCellSelection({ focus });
  const cell = getDataCellElement(at.row, at.col);
  if (!cell) return;
  // The head and the row column stay over the cells (sticky): the box's scroll padding keeps the cell
  // out from under them.
  const head = dom.dataTable.tHead;
  const line = cell.closest?.("tr")?.cells?.[0];
  if (dom.dataTableWrap.style) dom.dataTableWrap.style.scrollPadding = `${head ? head.offsetHeight : 0}px 0 0 ${line ? line.offsetWidth : 0}px`;
  cell.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "instant" });
}

// Why a cell cannot be changed now, as a function of the language, or null: column drafts wait (the
// words of ensureFieldConfigurationApplied(), here where the user is), the column was removed.
function getDataCellRefusal(field) {
  if (hasFieldConfigDraftChanges()) return () => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT);
  if (state.droppedFields.has(field)) return () => formatDataCellDropped(field);
  return null;
}

// Opens the editor on a cell: its text as it is (spaces at the ends kept), or typed (what was typed on
// the selected cell, the editor then holds that), the caret at the end. Refused with a sentence in the
// 数据 module.
function startDataCellEdit(row, col, typed) {
  const field = state.fields[col];
  const rows = getDataAreaRows();
  if (!rows[row] || field === undefined) return false;
  const refusal = getDataCellRefusal(field);
  if (refusal) {
    setDataEditMessage(refusal, "warning");
    return false;
  }
  if (state.dataCellEdit) finishDataCellEdit();
  const value = rows[row][field];
  const start = value === null || value === undefined ? "" : String(value);
  state.dataCellEdit = { row, col, field, start };
  dom.dataCellEditor.value = typed === undefined ? start : typed;
  sizeDataCellEditor();
  dom.dataCellEditor.setAttribute("aria-label", formatDataCellLabel(getSourceRowNumber(rows[row]), field, null));
  setDataEditMessage(() => formatDataEditHint(Boolean(state.dataJump && !state.dataJump.columns), /[\r\n]/.test(dom.dataCellEditor.value)));
  selectDataCell(row, col, { focus: false });
  paintDataCellSelection({ focus: true });
  // The caret after the text, nothing selected: a key adds to the text, it never replaces it.
  const end = dom.dataCellEditor.value.length;
  dom.dataCellEditor.setSelectionRange?.(end, end);
  return true;
}

// A text with a line break gets a box of as many lines (up to 6), else one line.
function sizeDataCellEditor() {
  const lines = String(dom.dataCellEditor.value).split(/\r\n|\r|\n/).length;
  dom.dataCellEditor.rows = Math.min(6, lines);
  dom.dataCellEditor.classList.toggle("is-multiline", lines > 1);
}

// Esc: the editor closes, nothing changes, the cell stays selected.
function cancelDataCellEdit() {
  const edit = state.dataCellEdit;
  if (!edit) return;
  state.dataCellEdit = null;
  setDataEditMessage("");
  renderDataArea();
  selectDataCell(edit.row, edit.col);
}

// The editor's text as a change, then where the selection goes. how: "enter", "tab", "shifttab" or
// "blur" (another cell clicked, a page, a module or the language changed: the text is kept). Text equal
// to what the cell had is no step; ③b: a box of lines gives \r\n and \r as \n, so both are compared
// with \n (a change is written with \n, as the export writes every line break). Returns the step or null.
function commitDataCellEdit(how = "blur") {
  const edit = state.dataCellEdit;
  if (!edit) return null;
  state.dataCellEdit = null;
  setDataEditMessage("");
  const value = String(dom.dataCellEditor.value);
  const same = value.replace(/\r\n?/g, "\n") === edit.start.replace(/\r\n?/g, "\n");
  const step = same ? null : applyTableStep({ kind: "cells", cells: [{ index: edit.row, field: edit.field, value }] });
  if (!same && !step && hasFieldConfigDraftChanges()) setDataEditMessage(() => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT), "warning");
  renderDataArea();
  if (how === "blur") return step;
  if (how === "tab" || how === "shifttab") {
    selectDataCell(edit.row, edit.col + (how === "tab" ? 1 : -1));
    return step;
  }
  moveAfterDataCellEdit(edit.row, edit.col);
  return step;
}

// Enter (spec 5.1, R31): with a bar over places, to the first place after the cell (the cell's own
// place, still a problem, stays in the list behind); else, or with none after it, to the next row.
function moveAfterDataCellEdit(row, col) {
  const jump = state.dataJump;
  if (jump && !jump.columns && jump.items.length) {
    const columns = new Map(state.fields.map((field, column) => [field, column]));
    const next = jump.items.findIndex((item) => item.index > row || (item.index === row && (columns.get(item.field) ?? -1) > col));
    if (next >= 0) {
      jump.position = next;
      jump.wanted = next;
      setDataJumpAnchor(jump);
      locateDataJump();
      return;
    }
  }
  selectDataCell(row + 1, col);
}

// Any way out of the editor that keeps its text (a page, a module, the language): one call each.
function finishDataCellEdit() {
  return state.dataCellEdit ? commitDataCellEdit("blur") : null;
}

// Delete / Backspace on the selected cell: the cell blank, one step.
function clearDataCell(row, col) {
  const field = state.fields[col];
  const refusal = getDataCellRefusal(field);
  if (refusal) {
    setDataEditMessage(refusal, "warning");
    return null;
  }
  setDataEditMessage("");
  const step = applyTableStep({ kind: "cells", cells: [{ index: row, field, value: "" }] });
  selectDataCell(row, col);
  return step;
}

function setDataEditMessage(message, tone = "") {
  writeOneOffMessage(dom.dataEditMessage, "data-edit-message", message, tone);
}

// An IME is composing: Enter picks a word, Tab and Esc are its own (R23).
function isComposingKey(event) {
  return Boolean(event.isComposing) || event.keyCode === 229;
}

// Keys on the selected cell's input. Returns true when the key was taken.
function handleDataCellInputKeydown(event) {
  const at = state.dataCell;
  if (!at || state.dataCellEdit || isComposingKey(event) || event.altKey || event.ctrlKey || event.metaKey) return false;
  const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
  if (move) {
    event.preventDefault();
    selectDataCell(at.row + move[0], at.col + move[1]);
    return true;
  }
  if (event.key === "Enter" || event.key === "F2") {
    event.preventDefault();
    startDataCellEdit(at.row, at.col);
    return true;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    clearDataCell(at.row, at.col);
    return true;
  }
  return false;
}

// What reached the input (typed, or what a composition ended with): the editor opens with it.
// v4.1.0 ⑦ (spec 4): Ctrl / ⌘+C on the selected cell copies its text (a formula error its error text), written
// by formatClipboardCell(). The text is kept: pasted back here it has its own line breaks, not the clipboard's.
function handleDataCellCopy(event) {
  const at = state.dataCell;
  const row = at ? getDataAreaRows()[at.row] : null;
  if (!row || state.dataCellEdit || state.dataCellComposing || !event.clipboardData) return false;
  const field = state.fields[at.col];
  const text = ruleFormulaErrorOf(row, field) || ruleCellText(row[field]);
  state.dataCellCopied = text;
  event.clipboardData.setData("text/plain", formatClipboardCell(text));
  event.preventDefault();
  return true;
}

// v4.1.0 ⑦ (spec 4): Ctrl / ⌘+V on the selected cell: the cells copied in Excel or WPS go right and down from
// it, one step (source paste, no rule). In the editor, and while an IME composes, the paste is the browser's.
// An empty clipboard (or one without text) does nothing.
function handleDataCellPaste(event) {
  const at = state.dataCell;
  if (!at || state.dataCellEdit || state.dataCellComposing || event.isComposing || !event.clipboardData) return false;
  event.preventDefault();
  const text = String(event.clipboardData.getData("text/plain") || "");
  const lines = (value) => value.replace(/\r\n?/g, "\n");
  const own = state.dataCellCopied;
  const grid = own && lines(formatClipboardCell(own)) === lines(text) ? [[own]] : parseClipboardGrid(text);
  if (grid.length) pasteDataCells(at.row, at.col, grid);
  return true;
}

// Fills the grid from a cell: says why not, asks over 200,000 cells, or makes the step.
function pasteDataCells(row, col, grid) {
  setDataEditMessage("");
  if (hasFieldConfigDraftChanges()) {
    setDataEditMessage(() => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT), "warning");
    return null;
  }
  const { cells, ...said } = buildPasteCells(row, state.fields[col], grid);
  const paste = { ...said, count: cells.length, one: grid.length === 1 && grid[0].length === 1 };
  if (!cells.length) {
    const field = state.fields[col];
    setDataEditMessage(() => (paste.one ? formatDataCellDropped(field) : formatDataPasteSkipped(paste.skipped)), "warning");
    return null;
  }
  const size = judgeStepSize(cells.length);
  if (size === "refuse") {
    setDataEditMessage(() => formatStepSizeRefused(cells.length), "warning");
    return null;
  }
  const ask = { row, col, cells, paste, version: state.dataVersion };
  if (size === "ask") {
    state.dataEditNotice = { readings: [], ...(state.dataEditNotice || {}), ask };
    renderDataEditNotice();
    dom.dataEditNotice.querySelector?.("button[data-paste-ask]")?.focus?.();
    return null;
  }
  return applyDataPaste(ask);
}

function applyDataPaste({ row, col, cells, paste }) {
  const step = applyTableStep({ kind: "cells", source: "paste", cells });
  selectDataCell(row, col);
  if (!step) {
    setDataEditMessage(() => (hasFieldConfigDraftChanges() ? formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT) : formatDataPasteSame(paste)), "warning");
    return null;
  }
  state.dataEditNotice = { readings: [], ...(state.dataEditNotice || {}), done: { step: step.id, count: cells.length, paste } };
  renderDataEditNotice();
  return step;
}

// 确定 or 不粘贴了 (Esc) of the question. A table changed meanwhile has taken the question away.
function answerDataPaste(yes) {
  const ask = state.dataEditNotice && state.dataEditNotice.ask;
  if (!ask) return null;
  state.dataEditNotice = { ...state.dataEditNotice, ask: null };
  renderDataEditNotice();
  if (yes && ask.version === state.dataVersion) return applyDataPaste(ask);
  selectDataCell(ask.row, ask.col);
  return null;
}

function handleDataEditNoticeKeydown(event) {
  if (event.key !== "Escape" || isComposingKey(event) || !state.dataEditNotice || !state.dataEditNotice.ask) return;
  event.preventDefault();
  answerDataPaste(false);
}

function takeDataCellInput(text) {
  const at = state.dataCell;
  dom.dataCellInput.value = "";
  if (!at || state.dataCellEdit || !text) return false;
  return startDataCellEdit(at.row, at.col, text);
}

// Keys in the editor. Returns true when the key was taken.
function handleDataCellEditorKeydown(event) {
  if (!state.dataCellEdit || isComposingKey(event)) return false;
  if (event.key === "Enter" && event.altKey) {
    // R49: a line break in the cell (any box).
    event.preventDefault();
    const editor = dom.dataCellEditor;
    if (editor.setRangeText) editor.setRangeText("\n", editor.selectionStart, editor.selectionEnd, "end");
    else editor.value = `${editor.value}\n`;
    sizeDataCellEditor();
    return true;
  }
  if (event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    commitDataCellEdit("enter");
    return true;
  }
  if (event.key === "Tab") {
    event.preventDefault();
    commitDataCellEdit(event.shiftKey ? "shifttab" : "tab");
    return true;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    cancelDataCellEdit();
    return true;
  }
  return false;
}

// A press on a cell (pointerdown, before any blur): an open editor elsewhere is done, the cell selected.
function handleDataTablePointerDown(event) {
  if (event.target.closest?.("#dataCellEditor")) return;
  // ⑤: a press on a row cell while the editor is open: the row is taken now (the draw that ends the edit
  // takes the cell away before its click), the change is done, then the row's menu opens as always.
  state.dataRowMenuTaken = false;
  const line = event.target.closest?.("td.data-line");
  if (line && state.dataCellEdit) {
    const index = getDataLineRow(line);
    event.preventDefault();
    finishDataCellEdit();
    if (index !== null && pressDataRow(index, event)) state.dataRowMenuTaken = true;
    return;
  }
  // v4.1.0 ⑤: Shift or Ctrl on a row number chooses rows, it selects no text.
  if (line && (event.shiftKey || event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    return;
  }
  // ⑥: the same for a column name.
  state.dataColumnMenuTaken = false;
  const head = event.target.closest?.(DATA_HEAD_SELECTOR);
  if (head && state.dataCellEdit) {
    const column = getDataHeadColumn(head);
    event.preventDefault();
    finishDataCellEdit();
    if (column !== null && openDataColumnMenu(column)) state.dataColumnMenuTaken = true;
    return;
  }
  const cell = event.target.closest?.("td[data-row]");
  if (!cell) return;
  event.preventDefault();
  finishDataCellEdit();
  selectDataCell(Number(cell.dataset.row), Number(cell.dataset.col));
}

function handleDataTableDoubleClick(event) {
  const cell = event.target.closest?.("td[data-row]");
  if (!cell || event.target.closest?.("#dataCellEditor")) return;
  startDataCellEdit(Number(cell.dataset.row), Number(cell.dataset.col));
}

// The editor lost the focus to anything else: its text is kept (a removal by a draw is not a blur).
function handleDataCellEditorBlur() {
  if (state.dataCellEdit && dom.dataCellEditor.isConnected !== false) commitDataCellEdit("blur");
}

// R31: 上一处 / 下一处 pressed while the editor is open: the change is done and the bar stays at the
// place it is at after it; the click that follows takes no further step (stepDataJump()).
function handleDataJumpStepPointerDown() {
  if (!state.dataCellEdit) return;
  commitDataCellEdit("blur");
  state.dataJumpStepTaken = true;
}

// v4.0.0 ③ (spec 5.3): the line over the table says what the last change did: a column read another
// way now; rows left out again (D2) with 仍要计入; after 仍要计入, the rows counted again.
function renderDataEditNotice() {
  const notice = state.dataEditNotice;
  const parts = [];
  // v4.1.0 ⑦: a paste over 200,000 cells asks here first.
  if (notice && notice.ask) {
    const [yes, no] = Lpick(DATA_PASTE_ASK_BUTTONS);
    parts.push(`<span>${escapeHtml(formatDataPasteAsk(notice.ask.cells.length))}</span> <button type="button" class="secondary-button" data-paste-ask="yes">${escapeHtml(yes)}</button> <button type="button" class="secondary-button" data-paste-ask="no">${escapeHtml(no)}</button>`);
  }
  // v4.1.0 ②a (spec 6.6): after deleting or restoring rows the sentence says so first (the stand-ins keep the file rows).
  const cause = notice && notice.cause ? { ...notice.cause, lines: notice.cause.rows.map((index) => getSourceRowNumber(state.rows[index])) } : null;
  // v4.1.0 ③ (R17): after the 一起改 panel's step, what it did, with 撤销 while it is the last step.
  if (notice && notice.done) {
    const last = state.editSteps[state.editPosition - 1];
    const undo = last && last.id === notice.done.step ? ` · <button type="button" class="text-button" data-edit-undo="true">${escapeHtml(L("撤销", "Undo"))}</button>` : "";
    const left = notice.done.timeLeft ? ` · ${formatDataBatchTimeLeft(notice.done.timeLeft)}` : "";
    const words = notice.done.paste ? formatDataPasted(notice.done.paste) : notice.done.tool ? formatDataToolDone(notice.done.tool, notice.done.count) : notice.done.rows ? formatDataBatchRowsDeleted(notice.done.count) : formatDataBatchDone(notice.done.count, notice.done.to);
    parts.push(`<span>${escapeHtml(words + left)}</span>${undo}`);
  }
  if (notice) notice.readings.forEach((reading) => parts.push(`<span>${escapeHtml(formatDataReadingChanged(reading, cause))}</span>`));
  if (notice && notice.again) {
    ["suspectedTotal", "duplicateRows"].forEach((kind) => {
      const rows = state.excludedAgain && state.excludedAgain[kind];
      if (!rows || !rows.length) return;
      const lines = rows.map((index) => getSourceRowNumber(state.rows[index]));
      parts.push(`<span>${escapeHtml(formatExcludedAgain(kind, lines))}</span> <button type="button" class="secondary-button row-exclusion-button" data-exclusion-kind="${kind}" data-exclusion-again="true">${escapeHtml(L("仍要计入", "Count them anyway"))}</button>`);
    });
  }
  if (notice && notice.counted) parts.push(`<span>${escapeHtml(formatCountedAgain(notice.counted))}</span>`);
  dom.dataEditNotice.innerHTML = parts.join(" ");
  dom.dataEditNotice.classList.toggle("hidden", !parts.length);
}

// 仍要计入 on the line over the table: the rows of the kind counted again, said on the same line.
function handleDataEditNoticeClick(event) {
  // v4.1.0 ③: 撤销 after the 一起改 panel's step.
  // The button's own mark, not only the selector: a button of the line is one or the other.
  const undo = event.target.closest?.("button[data-edit-undo]");
  if (undo && undo.dataset && undo.dataset.editUndo) {
    moveDataStep(-1);
    return;
  }
  const asked = event.target.closest?.("button[data-paste-ask]");
  if (asked && asked.dataset && asked.dataset.pasteAsk) {
    answerDataPaste(asked.dataset.pasteAsk === "yes");
    return;
  }
  const button = event.target.closest?.("button[data-exclusion-again]");
  if (!button) return;
  const kind = button.dataset.exclusionKind;
  const done = countExcludedAgainAnyway(kind, (message, tone) => {
    if (tone === "warning") setDataEditMessage(message, tone);
  });
  if (!done) return;
  // countExcludedAgainAnyway() wrote the rows counted again into state.dataEditNotice.
  renderDataEditNotice();
  dom.dataTableWrap.focus?.();
}

// ---- v4.1.0 ③: the 一起改 panel (spec 2.1, 2.2, 6.3) ----
// state.dataBatch: { kind (a card's kind), panel (buildBatchPanel()), choices (row id → { checked, to }),
// all (every row shown, not only the first BATCH_PANEL_ROW_LIMIT), version / summary / rows (the table, the
// check and the import it was made on: another one closes it), opener ({ module, kind }: what opened it, for
// the focus when it closes), input (the step the ticks make, buildRuleStepInput(), or null), preview (index →
// field → the text after), deleting (v4.1.0 ⑤: the rows a panel of duplicates or totals deletes, a Set), count
// (cells, or rows), excludedCount (those in rows left out of the analysis), size
// (judgeStepSize()), asking }. The panel's numbers, the preview and the step pressed are one computation
// (computeDataBatch()); the rows and the rule come from rules.js, the page writes no judgment of its own.
const BATCH_PANEL_ROW_LIMIT = 20;
// v4.1.0 ⑥: the same panel is the tools' of the 数据 module (spec 2.5, 3, 5): 统一写法 (from its button, every
// column; from a column's menu, that column), 查找替换 and 空格用上面一格填上 (from a column's menu). kind → the
// source of their step. opener: { module: "dataSection", field (null: the button) }. 查找替换 keeps its boxes in
// choices.replace; looking: typed on a large table, the search waits for a pause (REPLACE_PAUSE_CELLS,
// REPLACE_PAUSE_MS), and nothing can be pressed until it is done.
const DATA_TOOL_SOURCES = Object.freeze({ replace: "replace", standardize: "standardize", fillDown: "fill" });
const DATA_TOOL_SAMPLE_LIMIT = 5;
const REPLACE_PAUSE_CELLS = 100000;
const REPLACE_PAUSE_MS = 250;

function isDataTool(kind) {
  return Object.prototype.hasOwnProperty.call(DATA_TOOL_SOURCES, kind);
}

// The open panel, or null; a panel made on another table, check or import closes here.
function getOpenDataBatch() {
  const batch = state.dataBatch;
  if (!batch) return null;
  if (batch.version === state.dataVersion && batch.summary === state.checkupSummary && batch.rows === state.baseRows) return batch;
  state.dataBatch = null;
  renderDataBatch();
  return null;
}

// 一起改… on a card (opener: { module, kind }). Refused, on the first screen, while column drafts wait; while
// changes wait they are checked first and the panel opens on the checked table (R16).
// v4.1.0 ⑥: a tool's refusal is said in the 数据 module.
function openDataBatch(kind, opener) {
  const tool = isDataTool(kind);
  if (!state.rows.length) return false;
  if (hasFieldConfigDraftChanges()) {
    (tool ? setDataEditMessage : writeCheckupToast)(() => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT), "warning");
    return false;
  }
  if (state.recheckPending) {
    showModule("dataSection");
    if (document.body.dataset.module !== "dataSection") return false;
    startRecheck(() => openDataBatch(kind, opener));
    return false;
  }
  finishDataCellEdit();
  setDataEditMessage("");
  const panel = buildBatchPanel(kind, tool ? opener.field : null);
  if (!panel || (!tool && !panel.rows.length)) {
    writeCheckupToast(() => Lpick(DATA_BATCH_NOTHING), "warning");
    return false;
  }
  state.dataBatch = { kind, panel, choices: Object.create(null), all: false, version: state.dataVersion, summary: state.checkupSummary, rows: state.baseRows, opener, input: null, preview: new Map(), deleting: new Set(), count: 0, excludedCount: 0, size: "ok", asking: false, looking: false };
  if (kind === "replace") openDataReplaceBoxes();
  computeDataBatch();
  // The table opens at the page of the first cell to change, or of the first row to delete.
  const input = state.dataBatch.input;
  const first = input && input.cells ? input.cells[0]?.index : input && input.rows ? input.rows[0] : undefined;
  if (first !== undefined) state.dataPage = Math.floor(first / ROW_TABLE_PAGE_SIZE) + 1;
  showModule("dataSection");
  if (document.body.dataset.module !== "dataSection") {
    state.dataBatch = null;
    return false;
  }
  renderDataBatch();
  renderDataArea();
  renderDataJump();
  dom.dataBatch.scrollIntoView?.({ block: "start", behavior: "instant" });
  (kind === "replace" ? dom.dataReplaceFind : dom.dataBatchTitle).focus?.({ preventScroll: true });
  return true;
}

// 查找替换 opens with empty boxes, on the column of its menu.
function openDataReplaceBoxes() {
  state.dataBatch.choices.replace = { find: "", with: "", all: false, whole: false, matchCase: false };
  [dom.dataReplaceFind, dom.dataReplaceWith].forEach((input) => { input.value = ""; });
  [dom.dataReplaceWhole, dom.dataReplaceCase].forEach((input) => { input.checked = false; });
}

// A box, the list or a tick of 查找替换 changed: the search again, at once or (typed on a large table) after a
// pause; a newer change starts the pause again.
function handleDataReplaceInput() {
  const batch = getOpenDataBatch();
  if (!batch || batch.kind !== "replace") return;
  const form = {
    find: String(dom.dataReplaceFind.value),
    with: String(dom.dataReplaceWith.value),
    all: dom.dataReplaceScope.value === "all",
    whole: Boolean(dom.dataReplaceWhole.checked),
    matchCase: Boolean(dom.dataReplaceCase.checked)
  };
  batch.choices.replace = form;
  dom.dataReplaceWith.placeholder = formatDataReplaceBlank(form.whole);
  if (state.baseRows.length * (form.all ? state.fields.length : 1) < REPLACE_PAUSE_CELLS) {
    lookDataReplace(batch, form);
    return;
  }
  batch.looking = true;
  renderDataBatchFoot();
  setTimeout(() => {
    if (getOpenDataBatch() === batch && batch.choices.replace === form) lookDataReplace(batch, form);
  }, REPLACE_PAUSE_MS);
}

// The search, the table at the first cell found when the page shown has none.
function lookDataReplace(batch, form) {
  if (batch.choices.replace !== form) return;
  batch.looking = false;
  computeDataBatch();
  const cells = batch.input ? batch.input.cells : [];
  const start = (state.dataPage - 1) * ROW_TABLE_PAGE_SIZE;
  if (cells.length && !cells.some((cell) => cell.index >= start && cell.index < start + ROW_TABLE_PAGE_SIZE)) state.dataPage = Math.floor(cells[0].index / ROW_TABLE_PAGE_SIZE) + 1;
  renderDataBatchFoot();
  renderDataArea();
}

// The step the ticks and the boxes make now, and what it changes: the panel's sentence, its button and the
// table's preview all read this.
function computeDataBatch() {
  const batch = state.dataBatch;
  const rule = buildBatchRule(batch.panel, batch.choices);
  batch.input = rule ? buildRuleStepInput(isDataTool(batch.kind) ? DATA_TOOL_SOURCES[batch.kind] : "batch", rule) : null;
  const cells = batch.input && batch.input.cells ? batch.input.cells : [];
  const excluded = getExcludedIndexSet();
  batch.preview = new Map();
  batch.excludedCount = 0;
  cells.forEach(({ index, field, value }) => {
    let fields = batch.preview.get(index);
    if (!fields) {
      fields = new Map();
      batch.preview.set(index, fields);
    }
    fields.set(field, value);
    if (excluded.has(index)) batch.excludedCount += 1;
  });
  batch.deleting = new Set(batch.input && batch.input.rows ? batch.input.rows : []);
  batch.deleting.forEach((index) => {
    if (excluded.has(index)) batch.excludedCount += 1;
  });
  batch.count = cells.length || batch.deleting.size;
  batch.size = judgeStepSize(batch.count);
  batch.asking = false;
}

// What a panel row's cells are written as now: a formula error's error, a text not read (spaces shown), the
// placeholder spellings of its cells (up to 3, in row order); v4.1.0 ④: a date like its cells, a group's
// writings but the one chosen, the ends by a sample.
function describeDataBatchWriting(batch, row, shown) {
  switch (row.type) {
    case "formulaError": return row.error;
    case "conversion": return formatVisibleText(row.text);
    case "style": return formatDataBatchLike(row.sample.before);
    case "allDates": return formatDataBatchAllDates(row.sample.after, row.count);
    case "time": return formatDataBatchTimed(row.sample.before);
    case "trim": return formatDataBatchEnds(ruleCellText(shown[row.ends[0].index][row.field]));
    case "invisible": return Lpick(DATA_BATCH_INVISIBLE);
    case "group": {
      const to = getBatchGroupTo(row, batch.choices);
      return row.texts.filter((text) => text !== to).map(formatVisibleText).join(Lpick(LIST_SEPARATOR));
    }
    default: break;
  }
  const texts = [];
  for (const cell of row.cells) {
    const text = ruleCellText(shown[cell.index][cell.field]);
    if (!texts.includes(text)) texts.push(text);
    if (texts.length === 3) break;
  }
  return texts.map(formatVisibleText).join(Lpick(LIST_SEPARATOR));
}

// The 改成 of a panel row: a box (a placeholder, an error, a text not read), a list of the group's own
// writings, or words where nothing is chosen (a date, the ends, the invisible characters).
function buildDataBatchToHtml(batch, row, position, label) {
  switch (row.type) {
    case "style":
    case "allDates": return escapeHtml(formatDataBatchLike(row.sample.after));
    case "time": return escapeHtml(Lpick(DATA_BATCH_TIME_OFF));
    case "trim": return escapeHtml(Lpick(DATA_BATCH_TRIMMED));
    case "invisible": return escapeHtml(Lpick(DATA_BATCH_BLANK));
    case "group": {
      const to = getBatchGroupTo(row, batch.choices);
      const options = row.options.map((text, at) => `<option value="${at}"${text === to ? " selected" : ""}>${escapeHtml(formatVisibleText(text))}</option>`).join("");
      return `<select data-batch-to="${position}" aria-label="${escapeHtml(label)}">${options}</select>`;
    }
    default: {
      const choice = batch.choices[row.id] || {};
      const to = choice.to === undefined ? row.to : choice.to;
      return `<input type="text" data-batch-to="${position}" value="${escapeHtml(to)}" placeholder="${escapeHtml(Lpick(DATA_BATCH_BLANK))}" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(label)}">`;
    }
  }
}

// v4.1.0 ⑤: the rows a panel row stands for are deleted whole (duplicates, totals).
function isBatchRowDeleting(row) {
  return row.type === "deleteRepeated" || row.type === "deleteTotals";
}

// The first file rows of a panel row's cells, each a button to its cell (a whole row: its first column).
function buildDataBatchLinesHtml(cells, shown) {
  const buttons = cells.slice(0, QUALITY_LINE_LIMIT).flatMap((cell) => {
    const line = getSourceRowNumber(shown[cell.index]);
    if (line === null) return [];
    const text = formatInteger(line);
    return [`<button type="button" class="problem-line-button" data-batch-line-row="${cell.index}" data-batch-line-col="${cell.field === null ? 0 : state.fields.indexOf(cell.field)}" aria-label="${escapeHtml(formatDataRowButton(text))}">${escapeHtml(text)}</button>`];
  });
  return buttons.length ? formatQualityLineButtons(buttons, cells.length > QUALITY_LINE_LIMIT) : "—";
}

// A row of a panel that deletes rows: 勾选 · 要删除的行 · 在哪些行.
function buildDataBatchDeleteRowHtml(batch, row, position, shown) {
  const text = row.type === "deleteTotals"
    ? formatDataBatchDeleteTotals(row.count, row.cells.map((cell) => getSourceRowNumber(shown[cell.index])))
    : formatDataBatchDeleteRepeated(row.count);
  return `<tr><td><input type="checkbox" data-batch-check="${position}"${isBatchRowTicked(row, batch.choices) ? " checked" : ""} aria-label="${escapeHtml(text)}"></td>`
    + `<td>${escapeHtml(text)}</td><td>${buildDataBatchLinesHtml(row.cells, shown)}</td></tr>`;
}

// One row of the panel's table: 勾选 · 列 · 原来的写法 (and its note) · 处数 · 改成 · 在哪些行 (the first 3 file
// rows, each a button to its cell).
function buildDataBatchRowHtml(batch, row, position, shown) {
  const checked = isBatchRowTicked(row, batch.choices);
  const written = describeDataBatchWriting(batch, row, shown);
  const cells = listBatchRowCells(batch.panel, row, batch.choices);
  const note = row.type === "group" && row.note === "tie"
    ? formatDataBatchTie(row.tied, countWritingCells(row.field, getBatchGroupTo(row, batch.choices)))
    : formatDataBatchRowNote(row.type === "trim" && !cells.length ? "inGroups" : row.note);
  const lines = buildDataBatchLinesHtml(cells, shown);
  return `<tr><td><input type="checkbox" data-batch-check="${position}"${checked ? " checked" : ""} aria-label="${escapeHtml(formatDataBatchRowLabel(row.field, written))}"></td>`
    + `<td>${escapeHtml(row.field)}</td>`
    + `<td>${escapeHtml(written)}${note ? `<span class="data-batch-row-note">${escapeHtml(note)}</span>` : ""}</td>`
    + `<td class="data-batch-count">${escapeHtml(formatInteger(cells.length))}</td>`
    + `<td>${buildDataBatchToHtml(batch, row, position, formatDataBatchRowLabel(row.field, written, true))}</td>`
    + `<td>${lines}</td></tr>`;
}

// A row of 统一写法: 勾选 · 列 (and its notes) · 会改哪些格 · 处数 · 保持原样 · 在哪些行. A column with nothing to
// change cannot be ticked.
function buildDataStandardizeRowHtml(batch, row, position, shown) {
  const parts = formatDataStandardizeParts(row);
  const small = (texts) => texts.filter(Boolean).map((text) => `<span class="data-batch-row-note">${escapeHtml(text)}</span>`).join("");
  return `<tr><td><input type="checkbox" data-batch-check="${position}"${isBatchRowTicked(row, batch.choices) ? " checked" : ""}${row.count ? "" : " disabled"} aria-label="${escapeHtml(formatDataBatchRowLabel(row.field, parts))}"></td>`
    + `<td>${escapeHtml(row.field)}</td>`
    + `<td>${escapeHtml(parts)}${small(formatDataStandardizeNotes(row))}</td>`
    + `<td class="data-batch-count">${escapeHtml(formatInteger(row.count))}</td>`
    + `<td>${escapeHtml(formatDataStandardizeKept(row))}${small([formatDataStandardizeKeptSamples(row.keptSamples)])}</td>`
    + `<td>${buildDataBatchLinesHtml(row.cells, shown)}</td></tr>`;
}

// The first cells 查找替换 and 空格用上面一格填上 change, each a button to its cell.
function renderDataBatchSamples(batch) {
  const listed = batch && (batch.kind === "replace" || batch.kind === "fillDown") && batch.input && !batch.looking ? batch.input.cells.slice(0, DATA_TOOL_SAMPLE_LIMIT) : [];
  const shown = listed.length ? getDataAreaRows() : [];
  dom.dataBatchSamples.classList.toggle("hidden", !listed.length);
  dom.dataBatchSamples.innerHTML = listed.map(({ index, field, value }) => {
    const row = shown[index];
    return `<li><button type="button" class="text-button" data-batch-line-row="${index}" data-batch-line-col="${state.fields.indexOf(field)}">${escapeHtml(formatDataToolSample(getSourceRowNumber(row), field, ruleCellText(row[field]), value))}</button></li>`;
  }).join("");
}

// The panel, drawn when it opens, shows every row or the language changes (a tick or a box only changes its
// foot and the table, so a box being typed in is not drawn again; the panel of writings has no box, and its
// rows are drawn again: a choice moves cells between them).
function renderDataBatch() {
  const batch = state.dataBatch ? getOpenDataBatch() : null;
  dom.dataBatch.classList.toggle("hidden", !batch);
  if (!batch) {
    dom.dataBatchTitle.textContent = "";
    dom.dataBatchNotes.innerHTML = "";
    dom.dataBatchTable.innerHTML = "";
    [dom.dataBatchSummary, dom.dataBatchApply, dom.dataBatchAskConfirm, dom.dataBatchAskCancel].forEach((element) => { element.textContent = ""; });
    dom.dataReplaceScope.innerHTML = "";
    renderDataBatchSamples(null);
    return;
  }
  dom.dataBatchTitle.textContent = formatDataBatchTitle(batch.kind, batch.panel.field);
  const replacing = batch.kind === "replace";
  dom.dataReplace.classList.toggle("hidden", !replacing);
  if (replacing) {
    const form = batch.choices.replace;
    dom.dataReplaceScope.innerHTML = formatDataReplaceScope(batch.panel.field).map((text, at) => `<option value="${at ? "all" : "one"}"${form.all === Boolean(at) ? " selected" : ""}>${escapeHtml(text)}</option>`).join("");
    dom.dataReplaceScope.value = form.all ? "all" : "one";
    dom.dataReplaceWith.placeholder = formatDataReplaceBlank(form.whole);
  }
  dom.dataBatchNotes.innerHTML = [...batch.panel.notes.map(formatDataBatchNote), replacing ? Lpick(DATA_REPLACE_NOTE) : ""].filter(Boolean).map((text) => `<p>${escapeHtml(text)}</p>`).join("");
  const rows = batch.all ? batch.panel.rows : batch.panel.rows.slice(0, BATCH_PANEL_ROW_LIMIT);
  const deletes = batch.panel.rows.some(isBatchRowDeleting);
  const standardizing = batch.kind === "standardize";
  const buildRow = deletes ? buildDataBatchDeleteRowHtml : standardizing ? buildDataStandardizeRowHtml : buildDataBatchRowHtml;
  const heads = Lpick(deletes ? DATA_BATCH_DELETE_HEADS : standardizing ? DATA_STANDARDIZE_HEADS : DATA_BATCH_HEADS);
  dom.dataBatchTable.classList.toggle("is-rows", deletes);
  const shown = getDataAreaRows();
  // The panels of 查找替换 and 空格用上面一格填上 have no table, nor has one of 统一写法 with nothing to say.
  dom.dataBatchTable.innerHTML = replacing || batch.kind === "fillDown" || !rows.length ? "" : `<thead><tr><th><span class="visually-hidden">${escapeHtml(heads[0])}</span></th>${heads.slice(1).map((head) => `<th>${escapeHtml(head)}</th>`).join("")}</tr></thead>`
    + `<tbody>${rows.map((row, position) => buildRow(batch, row, position, shown)).join("")}</tbody>`;
  const more = batch.panel.rows.length - rows.length;
  dom.dataBatchMore.classList.toggle("hidden", !more);
  dom.dataBatchMore.textContent = more ? formatDataBatchMore(more, standardizing) : "";
  renderDataBatchFoot();
}

// The sentence under the panel.
function describeDataBatchSummary(batch, deletes) {
  if (batch.looking) return Lpick(DATA_REPLACE_LOOKING);
  if (deletes) return formatDataBatchDeleteSummary(batch.count, batch.excludedCount);
  if (batch.asking) return formatStepSizeAsk(batch.count);
  if (batch.size === "refuse") return formatStepSizeRefused(batch.count);
  if (batch.kind === "replace") {
    const form = batch.choices.replace;
    return formatDataReplaceSummary(batch.count, batch.excludedCount, !form.find ? "empty" : form.find === form.with ? "same" : "");
  }
  if (batch.kind === "fillDown") return formatDataFillSummary(batch.count, batch.excludedCount);
  return formatDataBatchSummary(batch.count, batch.excludedCount);
}

// The sentence and the buttons under the panel: 将改 N 格… and 改这 N 格 (gray at 0); over the limit the
// refusal; asking (more than 200,000 cells) the question with 确定 / 不改了.
function renderDataBatchFoot() {
  const batch = state.dataBatch;
  if (!batch) return;
  const refused = batch.size === "refuse";
  const deletes = batch.panel.rows.some(isBatchRowDeleting);
  renderDataBatchSamples(batch);
  dom.dataBatchSummary.textContent = describeDataBatchSummary(batch, deletes);
  dom.dataBatchSummary.classList.toggle("is-warning", refused && !batch.looking);
  const tool = batch.kind === "replace" || batch.kind === "fillDown";
  dom.dataBatchApply.textContent = deletes ? formatDataBatchDeleteApply(batch.count) : tool ? formatDataToolApply(batch.kind, batch.looking ? 0 : batch.count) : formatDataBatchApply(batch.count);
  dom.dataBatchApply.disabled = !batch.count || refused || batch.looking;
  [dom.dataBatchApply, dom.dataBatchCancel].forEach((button) => button.classList.toggle("hidden", batch.asking));
  [dom.dataBatchAskConfirm, dom.dataBatchAskCancel].forEach((button) => button.classList.toggle("hidden", !batch.asking));
  [dom.dataBatchAskConfirm.textContent, dom.dataBatchAskCancel.textContent] = Lpick(STEP_SIZE_ASK_BUTTONS);
}

// A tick or a box changed: the step again, the foot and the table's preview (not the panel's own rows, but
// those of the panel of writings: then the control changed, by its selector, keeps the focus).
function refreshDataBatchChoice(control) {
  computeDataBatch();
  if (state.dataBatch.kind === "lookAlike") {
    renderDataBatch();
    dom.dataBatchTable.querySelector?.(control)?.focus?.();
  } else {
    renderDataBatchFoot();
  }
  renderDataArea();
}

// A tick or a list (change) and a box (input) of the panel's table; a choice of writing or a text typed ticks
// its row.
function handleDataBatchTableChange(event) {
  const batch = getOpenDataBatch();
  if (!batch) return;
  const box = event.target.closest?.("input[data-batch-check]");
  const list = box ? null : event.target.closest?.("select[data-batch-to]");
  if (!box && !list) return;
  const position = Number(box ? box.dataset.batchCheck : list.dataset.batchTo);
  const row = batch.panel.rows[position];
  if (!row) return;
  // An option's value is its place in row.options: a browser writes a line break in a value its own way.
  const to = list && /^\d+$/.test(list.value) ? row.options?.[Number(list.value)] : undefined;
  if (list && to === undefined) return;
  batch.choices[row.id] = { ...batch.choices[row.id], ...(box ? { checked: Boolean(box.checked) } : { to, checked: true }) };
  refreshDataBatchChoice(box ? `input[data-batch-check="${position}"]` : `select[data-batch-to="${position}"]`);
}

function handleDataBatchTableInput(event) {
  const batch = getOpenDataBatch();
  const input = event.target.closest?.("input[data-batch-to]");
  if (!batch || !input) return;
  const position = Number(input.dataset.batchTo);
  const row = batch.panel.rows[position];
  if (!row) return;
  batch.choices[row.id] = { ...batch.choices[row.id], to: String(input.value), checked: true };
  const box = dom.dataBatchTable.querySelector?.(`input[data-batch-check="${position}"]`);
  if (box) box.checked = true;
  refreshDataBatchChoice();
}

// A row number of 在哪些行: the table at that cell.
function handleDataBatchTableClick(event) {
  const button = event.target.closest?.("button[data-batch-line-row]");
  if (!button || !getOpenDataBatch()) return;
  selectDataCell(Number(button.dataset.batchLineRow), Number(button.dataset.batchLineCol));
}

// 另有 N 种，点开全部.
function showAllDataBatch() {
  const batch = getOpenDataBatch();
  if (!batch) return;
  batch.all = true;
  renderDataBatch();
}

// 改这 N 格: more than 200,000 cells asks first (confirmed: 确定 was pressed); over the limit nothing is done.
// The step is the one the panel computed (spec 6.2: the cells it said are the cells it changes). Then the panel
// closes and the line over the table says what was done, with 撤销 (R17).
function applyDataBatch({ confirmed = false } = {}) {
  const batch = getOpenDataBatch();
  if (!batch || !batch.input || !batch.count || batch.size === "refuse" || batch.looking) return null;
  if (batch.size === "ask" && !confirmed) {
    batch.asking = true;
    renderDataBatchFoot();
    dom.dataBatchAskConfirm.focus?.();
    return null;
  }
  const input = batch.input;
  const values = new Set((input.cells || []).map((cell) => cell.value));
  const to = values.size === 1 ? [...values][0] : null;
  // v4.1.0 ④ (R12): the dates with a time it leaves, of the counted rows (as the card counts them).
  const excluded = getExcludedIndexSet();
  const timeLeft = batch.panel.rows.filter((row) => row.type === "time").reduce((sum, row) => sum + row.cells.filter((cell) => !excluded.has(cell.index) && !batch.preview.get(cell.index)?.has(cell.field)).length, 0);
  state.dataBatch = null;
  const step = applyTableStep(input);
  if (!step) {
    // Refused (column drafts wait): the panel stays as it was.
    state.dataBatch = batch;
    batch.asking = false;
    renderDataBatch();
    if (hasFieldConfigDraftChanges()) setDataEditMessage(() => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT), "warning");
    return null;
  }
  state.dataEditNotice = { readings: [], ...(state.dataEditNotice || {}), done: { step: step.id, count: batch.count, to, timeLeft, rows: step.kind === "deleteRows", ...(isDataTool(batch.kind) ? { tool: batch.kind } : {}) } };
  renderDataBatch();
  renderDataEditNotice();
  renderDataJump();
  dom.dataEditNotice.querySelector?.("button[data-edit-undo]")?.focus?.();
  return step;
}

// 不改了 (or Esc while asking): back to the panel's sentence.
function cancelDataBatchAsk() {
  const batch = getOpenDataBatch();
  if (!batch) return;
  batch.asking = false;
  renderDataBatchFoot();
  dom.dataBatchApply.focus?.();
}

// 取消 and Esc: the panel goes, nothing changed; with focus, back to the button that opened it (its module).
function closeDataBatch({ focus = false } = {}) {
  const batch = state.dataBatch;
  if (!batch) return;
  state.dataBatch = null;
  renderDataBatch();
  renderDataArea();
  renderDataJump();
  if (!focus) return;
  if (isDataTool(batch.kind)) {
    // v4.1.0 ⑥: back to the column's name, or to 统一写法….
    const head = batch.opener.field === null ? dom.dataStandardize : getDataHeadCell(state.fields.indexOf(batch.opener.field));
    (head || dom.dataTableWrap).focus?.({ preventScroll: true });
    return;
  }
  if (batch.opener && batch.opener.module && batch.opener.module !== "dataSection") showModule(batch.opener.module);
  const opener = batch.opener && batch.opener.kind ? document.getElementById(`checkupCard-${batch.opener.kind}`)?.querySelector?.('button[data-checkup-action="batch"]') : null;
  if (opener) opener.focus?.();
  else dom.dataTableWrap.focus?.();
}

// Esc in the panel: the question goes, else the panel.
function handleDataBatchKeydown(event) {
  if (event.key !== "Escape" || isComposingKey(event)) return;
  event.preventDefault();
  if (state.dataBatch && state.dataBatch.asking) cancelDataBatchAsk();
  else closeDataBatch({ focus: true });
}

// ---- v4.0.0 ④: undo, redo and the list of the changes (spec 5.1, R18, R41, R44) ----
// How many changes the table has now, the N of “改动 N 处” (R18): the cells changed, the rows deleted,
// the columns removed, as the change list will list them (⑧); the rows left out of the analysis have
// their own undo and are not counted here.
function countTableChanges() {
  return describeTableChanges().count;
}

// ⑨: the changes by kind: { count, cells, rows, columns }. v4.1.0 ⑨: steps too, how many are in effect, only
// when one of them changed several places (the cells are counted, never listed one by one).
function describeTableChanges() {
  let cells = 0;
  state.cellEdits.forEach((edits) => {
    cells += Object.keys(edits).length;
  });
  const rows = state.deletedRows.size;
  const columns = state.droppedFields.size;
  const many = state.editSteps.slice(0, state.editPosition).some((step) => (step.cells || step.rows || []).length > 1);
  return { count: cells + rows + columns, cells, rows, columns, ...(many ? { steps: state.editPosition } : {}) };
}

// ⑨ with ⑦: the changes of the table the checks read: while changes wait, those of the last check (the
// checkup's 已处理 and the report are of that table); the 数据 module's bar and the sidebar say the live ones.
function describeCheckedTableChanges() {
  return state.recheckPending ? state.recheckPending.changes : describeTableChanges();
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
// the step has none), several cells by their number, rows by their file row numbers, a column.
// v4.1.0 ⑨ (spec 5): by the step's source. A paste: the rows it filled, one cell as above; a step with a rule
// (一起改, the tools): its source, the kind of its card, the columns it changed (one: its name), what became
// what when the rule is one writing, the cells; a card's rows deleted: which card's.
function describeTableStep(step) {
  const lineOf = (index) => getSourceRowNumber(state.baseRows[index]) ?? null;
  if (step.kind === "cells" && step.rule) {
    const fields = new Set(step.cells.map((cell) => cell.field));
    return { kind: "rule", source: step.source, card: describeRuleCard(step.rule), field: fields.size === 1 ? step.cells[0].field : null, columns: fields.size, change: describeRuleChange(step, fields.size), count: step.cells.length };
  }
  if (step.kind === "cells") {
    if (step.cells.length > 1) {
      if (step.source === "paste") return { kind: "paste", lines: [lineOf(step.cells[0].index), lineOf(step.cells[step.cells.length - 1].index)], count: step.cells.length };
      return { kind: "cells", count: step.cells.length };
    }
    const { index, field, before, after } = step.cells[0];
    const original = describeDataCellOriginal(index, field).text;
    return { kind: "cell", source: step.source, line: lineOf(index), field, before: before === undefined ? original : before, after: after === undefined ? original : after };
  }
  if (step.kind === "deleteRows" || step.kind === "restoreRows") return { kind: step.kind, card: step.rule ? describeRuleCard(step.rule) : null, lines: step.rows.map(lineOf) };
  return { kind: step.kind, field: step.field };
}

// The kind of the card a rule of 一起改 comes from (its rules are all of one card), or null (a tool's).
const RULE_CARD_KINDS = Object.freeze({ placeholder: "placeholder", formulaError: "formulaError", mapValues: "conversion", writings: "lookAlike", dates: "dateStyle", deleteRepeated: "duplicateRows", deleteTotals: "suspectedTotal" });
function describeRuleCard(rule) {
  return RULE_CARD_KINDS[rule.kind === "list" ? rule.rules[0].kind : rule.kind] || null;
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
// cell, row or column (R44); data-step is the step's place in state.editSteps. A line cut at 60 characters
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
// a column's cell in the selected row (or the page's first). Only a jump: nothing is undone (R44).
function showTableStep(step, { focus = true } = {}) {
  const at = state.dataCell;
  let row;
  let col;
  if (step.kind === "cells") {
    row = step.cells[0].index;
    col = state.fields.indexOf(step.cells[0].field);
  } else if (step.kind === "deleteRows" || step.kind === "restoreRows") {
    row = step.rows[0];
    col = at ? at.col : 0;
  } else {
    row = at ? at.row : (Math.max(1, state.dataPage || 1) - 1) * ROW_TABLE_PAGE_SIZE;
    col = state.fields.indexOf(step.field);
  }
  selectDataCell(row, Math.max(0, col), { focus });
}

// Undo (direction -1) or redo (1), from the bar (button: the one pressed) or a key. An open editor is
// done first. Then the cell of the step is selected and in view (R41); from the bar the focus stays on
// the button, unless it turned gray: then it goes to the cell. Refused while column drafts wait.
function moveDataStep(direction, button = null) {
  finishDataCellEdit();
  const step = direction < 0 ? state.editSteps[state.editPosition - 1] : state.editSteps[state.editPosition];
  if (!step) return false;
  if (!(direction < 0 ? undoTableStep() : redoTableStep())) {
    if (hasFieldConfigDraftChanges()) setDataEditMessage(() => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT), "warning");
    return false;
  }
  setDataEditMessage("");
  showTableStep(step, { focus: !button || button.disabled });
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

// ---- v4.0.0 ⑤: deleting and restoring a row (spec 5.1 删除行, D3) ----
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

// v4.1.0 ⑤ (V12): the rows chosen by their numbers, in table order. A change of the table drops them.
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
    state.dataRowPick = { rows: new Set(Array.from({ length: to - from + 1 }, (_, offset) => from + offset)), anchor: before.anchor };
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
// as it was).
function markDataLineCells() {
  const picked = listPickedDataRows();
  dom.dataTable.querySelectorAll?.("tbody td.data-line").forEach((cell) => {
    cell.tabIndex = 0;
    cell.setAttribute("aria-haspopup", "menu");
    cell.setAttribute("aria-expanded", String(state.dataRowMenu !== null && getDataLineRow(cell) === state.dataRowMenu));
    // v4.1.0 ⑤: the rows chosen, unless it is the menu's own row alone.
    const several = isDataRowMenuOfPicked(picked, state.dataRowMenu);
    cell.parentElement?.classList?.toggle("is-picked", several && state.dataRowPick.rows.has(getDataLineRow(cell)));
  });
}

// The menu's words for its row: 恢复这一行 on a deleted row, else 删除这一行 and its note (D3). v4.1.0 ⑤:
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

// v4.1.0 ⑪: to the right of the row cell, the top at the cell's, so the menu covers no row number (Shift or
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
  // ⑥: one menu at a time.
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
  if (focus && index !== null) getDataLineCell(index)?.focus?.({ preventScroll: true });
}

// The menu's item: the row deleted, or restored, one step (undo takes it back). The focus goes back to
// the row cell. Refused while column drafts wait, with the words of the refusal. v4.1.0 ⑤: of several rows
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
  if (!step && hasFieldConfigDraftChanges()) setDataEditMessage(() => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT), "warning");
  renderDataArea();
  getDataLineCell(index)?.focus?.({ preventScroll: true });
  return step;
}

// A click on a row cell: its menu opens, or closes when it is open (v4.1.0 ⑤: with Shift, Ctrl or ⌘ the rows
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
  const more = Boolean(event.shiftKey || event.ctrlKey || event.metaKey);
  if (!more && state.dataRowMenu === index && listPickedDataRows().length < 2) closeDataRowMenu();
  else pressDataRow(index, event);
  return true;
}

// Enter or Space on a row cell opens its menu. v4.1.0 ⑤: with Shift, the rows from the last one chosen to
// this one; with Ctrl or ⌘, one more or one less: the focus stays on the row cell, to go on choosing with
// Tab; Enter or Space on one of the rows chosen goes into the menu; Esc drops them.
function handleDataLineKeydown(event) {
  const cell = event.target.closest?.("td.data-line");
  if (!cell || isComposingKey(event) || event.altKey) return false;
  if (event.key === "Escape") return handleDataRowMenuKeydown(event);
  if (event.key !== "Enter" && event.key !== " ") return false;
  const index = getDataLineRow(cell);
  if (index === null) return false;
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
  // ⑥: and an open column menu under its column name.
  if (state.dataColumnMenu !== null) placeDataColumnMenu();
}

// A press anywhere but the menu and the row cells closes it (a row cell's click opens or closes it).
function handleDataRowMenuOutside(event) {
  // (A pointerdown comes before the table's mousedown: the press that opens a menu finds it closed.)
  if (state.dataRowMenu === null && !state.dataRowPick) return;
  if (event.target.closest?.("#dataRowMenu, #dataTable td.data-line")) return;
  // v4.1.0 ⑤: the pager and the table's scroll bar keep the rows chosen: a range may go over a page.
  closeDataRowMenu({ focus: false, keep: event.target === dom.dataTableWrap || Boolean(event.target.closest?.("#dataSection .row-pager")) });
}

// ---- v4.0.0 ⑥: removing and restoring a column (spec 5.1 去掉列, 3.3, 5.4) ----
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

// The column names take the focus and say they open a menu (set on the cells drawn).
function markDataHeadCells() {
  dom.dataTable.querySelectorAll?.(DATA_HEAD_SELECTOR).forEach((head) => {
    head.tabIndex = 0;
    head.setAttribute("aria-haspopup", "menu");
    head.setAttribute("aria-expanded", String(state.dataColumnMenu !== null && getDataHeadColumn(head) === state.dataColumnMenu));
  });
}

// v4.1.0 ⑥ (spec 5): the menu's items in order: 查找替换…, 统一写法… (gray with nothing to change), 空格用上面一格
// 填上…, 去掉这一列; a removed column has 恢复这一列 alone.
function listDataColumnMenuItems() {
  return [dom.dataColumnMenuReplace, dom.dataColumnMenuStandardize, dom.dataColumnMenuFill, dom.dataColumnMenuAction].filter((item) => !item.disabled && !item.classList.contains("hidden"));
}

// The menu's words for its column: 恢复这一列 on a removed column, else the tools, 去掉这一列 and its note.
function renderDataColumnMenu() {
  const field = state.fields[state.dataColumnMenu];
  if (field === undefined) return;
  const dropped = getCurrentTable().isDropped(field);
  // How many cells 统一写法 would change here; not said while changes wait (the panel checks them first).
  const count = dropped || state.recheckPending ? null : buildStandardizeCheck([field], getConfirmedPlaceholderKeys)[0].cells.length;
  dom.dataColumnMenuReplace.textContent = dropped ? "" : Lpick(DATA_COLUMN_REPLACE);
  dom.dataColumnMenuStandardize.textContent = dropped ? "" : formatDataColumnStandardize(count);
  dom.dataColumnMenuStandardize.disabled = count === 0;
  dom.dataColumnMenuFill.textContent = dropped ? "" : Lpick(DATA_COLUMN_FILL);
  [dom.dataColumnMenuReplace, dom.dataColumnMenuStandardize, dom.dataColumnMenuFill, dom.dataColumnMenuLine].forEach((item) => item.classList.toggle("hidden", dropped));
  dom.dataColumnMenuAction.textContent = Lpick(dropped ? DATA_COLUMN_RESTORE : DATA_COLUMN_DROP);
  dom.dataColumnMenuNote.textContent = dropped ? "" : Lpick(DATA_COLUMN_DROP_NOTE);
  dom.dataColumnMenuNote.classList.toggle("hidden", dropped);
  dom.dataColumnMenu.setAttribute("aria-label", formatDataColumnMenuLabel(field));
}

// Under the column name, inside the module's width.
function placeDataColumnMenu() {
  const head = getDataHeadCell(state.dataColumnMenu);
  const menu = dom.dataColumnMenu;
  const parent = menu.offsetParent;
  if (!head || !parent || !head.getBoundingClientRect || !menu.style) return;
  const at = head.getBoundingClientRect();
  const box = parent.getBoundingClientRect();
  const left = Math.max(0, Math.min(at.left - box.left, box.width - menu.offsetWidth));
  menu.style.left = `${left}px`;
  menu.style.top = `${at.bottom - box.top + 2}px`;
}

// Opens the menu of a column in the table drawn (the row menu closes); the focus goes to its item.
function openDataColumnMenu(column, { focus = true } = {}) {
  if (state.fields[column] === undefined || !getDataHeadCell(column)) return false;
  if (state.dataRowMenu !== null) closeDataRowMenu({ focus: false });
  state.dataColumnMenu = column;
  renderDataColumnMenu();
  dom.dataColumnMenu.classList.remove("hidden");
  placeDataColumnMenu();
  markDataHeadCells();
  if (focus) listDataColumnMenuItems()[0].focus?.({ preventScroll: true });
  return true;
}

// Closes the menu; focus: the focus goes back to its column name.
function closeDataColumnMenu({ focus = true } = {}) {
  const column = state.dataColumnMenu;
  state.dataColumnMenu = null;
  dom.dataColumnMenu.classList.add("hidden");
  [dom.dataColumnMenuReplace, dom.dataColumnMenuStandardize, dom.dataColumnMenuFill, dom.dataColumnMenuAction].forEach((item) => { item.textContent = ""; });
  dom.dataColumnMenuNote.textContent = "";
  markDataHeadCells();
  if (focus && column !== null) getDataHeadCell(column)?.focus?.({ preventScroll: true });
}

// One step: the column removed, or restored. Refused while column drafts wait: say: where the refusal
// is said (the 数据 module's line, or the bar's). Returns the step, or null.
function toggleDataColumn(field, say = setDataEditMessage) {
  const removing = !getCurrentTable().isDropped(field);
  say("");
  const step = applyTableStep({ kind: removing ? "dropField" : "restoreField", field });
  if (!step && hasFieldConfigDraftChanges()) say(() => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT), "warning");
  return step;
}

// The menu's item: one step; the focus goes back to the column name.
function applyDataColumnMenu() {
  const column = state.dataColumnMenu;
  if (column === null) return null;
  closeDataColumnMenu({ focus: false });
  const step = toggleDataColumn(state.fields[column]);
  renderDataArea();
  getDataHeadCell(column)?.focus?.({ preventScroll: true });
  return step;
}

// v4.1.0 ⑥: a tool of the menu: its panel over the table, on the menu's column.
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
  if (!head) return false;
  if (state.dataColumnMenuTaken) {
    state.dataColumnMenuTaken = false;
    return false;
  }
  const column = getDataHeadColumn(head);
  if (column === null) return false;
  if (state.dataColumnMenu === column) closeDataColumnMenu();
  else openDataColumnMenu(column);
  return true;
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

// Esc in the menu: it closes, the focus back on the column name. v4.1.0 ⑥: ↑ ↓ Home End go through its items.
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
  if (event.key !== "Escape") return false;
  event.preventDefault();
  closeDataColumnMenu();
  return true;
}

// A press anywhere but the menu and the column names closes it.
function handleDataColumnMenuOutside(event) {
  if (state.dataColumnMenu === null) return;
  if (event.target.closest?.("#dataColumnMenu, #dataTable thead th")) return;
  closeDataColumnMenu({ focus: false });
}

// The bar's 去掉这一列 (整列为空, 整列只有一个值): the column it is on removed, one step. The finding
// then has one column less; with none left the bar says 这一条已经没有了。, read out too.
function dropDataJumpColumn() {
  const jump = state.dataJump;
  const field = jump && jump.columns ? jump.columns[jump.position] : undefined;
  if (field === undefined || !DATA_JUMP_DROP_KINDS.has(jump.finding.kind)) return null;
  finishDataCellEdit();
  const step = toggleDataColumn(field, setDataJumpMessage);
  if (!step) return null;
  if (state.dataJump !== jump) return step;
  if (jump.columns.length) {
    locateDataJump();
    return step;
  }
  renderDataJump();
  dom.dataJumpLive.textContent = Lpick(DATA_JUMP_FINDING_GONE);
  dom.dataJumpBack.focus?.({ preventScroll: true });
  return step;
}

// v4.1.0 ① (spec 1.3): the bar's 删除这一行, one step as the row menu's (source typed); the bar goes on
// with the places left. Refused while column drafts wait, with the words of the refusal.
function deleteDataJumpRow() {
  const jump = state.dataJump;
  const item = jump && jump.items[jump.position];
  if (!item || !DATA_JUMP_ROW_KINDS.has(dataJumpKind(jump)) || isDataJumpKeptRow(jump, item)) return null;
  finishDataCellEdit();
  setDataJumpMessage("");
  const step = applyTableStep({ kind: "deleteRows", rows: [item.index] });
  if (!step) {
    if (hasFieldConfigDraftChanges()) setDataJumpMessage(() => formatFieldConfigDraftRefusal(DRAFT_ACTION_EDIT), "warning");
    return null;
  }
  // The step's own refresh draws the bar again (the row deleted: no button), as after the row menu.
  renderDataArea();
  return step;
}

// v4.1.0 ①b: the row a group of repeated rows keeps (the place whose note says （保留）, from the same
// list) is not deleted from the bar; only the rows more than it are. Listed once per taking of places.
function isDataJumpKeptRow(jump, item) {
  if (dataJumpKind(jump) !== "duplicateRows") return false;
  if (!jump.keptRows) jump.keptRows = new Set((listProblemRows({ kind: "duplicateRows" })?.items || []).filter((entry) => entry.kept).map((entry) => entry.index));
  return jump.keptRows.has(item.index);
}

// ---- v3.5.0 commit 3: from one place of a kind to the next (口径 C, E) ----
// The kinds whose place is a whole row.
const DATA_JUMP_ROW_KINDS = new Set(["suspectedTotal", "duplicateRows", "parseWarnings"]);

// The finding a bar was opened from, as it is now: the same kind (and ID column), or null.
function findDataJumpFinding(jump) {
  return jump.finding ? (state.checkupOthers || []).find((item) => item.kind === jump.finding.kind && item.field === jump.finding.field) || null : null;
}

// v3.5.1: the findings about whole columns (口径 B2) have no places; the bar goes over their columns.
const DATA_JUMP_COLUMN_KINDS = new Set(["emptyColumns", "constant", "numericLooking", "unitConflict"]);
// v4.0.0 ⑥ (spec 5.1): those whose bar offers 去掉这一列.
const DATA_JUMP_DROP_KINDS = new Set(["emptyColumns", "constant"]);

// The columns such a finding names, in the order of the columns.
function listDataJumpColumns(finding) {
  const named = new Set((finding?.fields || finding?.items || []).map((entry) => entry.field ?? entry));
  return state.fields.filter((field) => named.has(field));
}

// The words of one of its columns: those a finding of that column alone has.
function dataJumpColumnWords(finding, field) {
  const one = (list) => list && list.filter((entry) => (entry.field ?? entry) === field);
  // blanksBelow: the note's 下面的空值不算它 is about the first screen's list.
  return CHECKUP_FINDING_WORDS[finding.kind]({ ...finding, fields: one(finding.fields), items: one(finding.items), blanksBelow: false });
}

// The quality categories a finding's cells are in (口径 B1), none for 写着合计或小计, which is rows.
function dataJumpFindingCategories(finding) {
  switch (finding?.kind) {
    case "idDuplicate": return [{ kind: "idDuplicate", field: finding.field }];
    case "blanks": return finding.fields.map((field) => ({ kind: "missing", field }));
    case "maybe": return finding.entries.map(({ field, key }) => ({ kind: "placeholder", field, key }));
    case "outliers": return finding.parts.map(({ field }) => ({ kind: "outlier", field }));
    default: return [];
  }
}

// The rows a category's quality list has (listProblemRows()), with the cell that list points at. A
// whole row is one place, however many entries it has.
function listDataJumpCategoryItems(category) {
  const list = listProblemRows(category);
  const wholeRow = DATA_JUMP_ROW_KINDS.has(category.kind);
  const field = !wholeRow && HIGHLIGHTED_PROBLEM_KINDS.has(category.kind) ? category.field : null;
  const seen = new Set();
  return (list ? list.items : []).filter((item) => {
    if (item.index === null || seen.has(item.index)) return false;
    seen.add(item.index);
    return true;
  }).map((item) => ({ index: item.index, field: wholeRow ? null : item.highlightField ?? field }));
}

// The places of a bar, in row order, then in the order of the columns: everything on a card is the
// cells the checkup counted (state.checkupSummary, contract 28; a whole-row kind's cells have no
// field); a category is listDataJumpCategoryItems(); v3.5.1: a finding is all of its categories', each
// cell once, or its rows.
function buildDataJumpItems(cardKind, category, finding = null) {
  let items;
  if (category) {
    items = listDataJumpCategoryItems(category);
  } else if (finding) {
    const seen = new Set();
    items = finding.kind === "labelMismatch"
      ? finding.indexes.map((index) => ({ index, field: null }))
      : dataJumpFindingCategories(finding).flatMap(listDataJumpCategoryItems).filter((item) => {
        const key = JSON.stringify([item.index, item.field]);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  } else {
    items = (state.checkupSummary?.kinds.find((item) => item.kind === cardKind)?.cells || []).map(({ index, field }) => ({ index, field }));
  }
  const columns = new Map(state.fields.map((field, column) => [field, column]));
  return items.sort((a, b) => a.index - b.index || (columns.get(a.field) ?? -1) - (columns.get(b.field) ?? -1));
}

// The places of state.dataJump from its card, finding or category, with their marks, and its position.
function takeDataJumpItems(jump) {
  jump.columns = jump.finding && DATA_JUMP_COLUMN_KINDS.has(jump.finding.kind) ? listDataJumpColumns(findDataJumpFinding(jump)) : null;
  jump.items = jump.columns ? [] : buildDataJumpItems(jump.cardKind, jump.category, findDataJumpFinding(jump));
  jump.marks = new Map();
  jump.items.forEach(({ index, field }) => {
    if (field === null) jump.marks.set(index, null);
    else if (jump.marks.has(index)) jump.marks.get(index)?.add(field);
    else jump.marks.set(index, new Set([field]));
  });
  jump.rowCount = jump.marks.size;
  jump.position = Math.max(0, Math.min(jump.wanted, (jump.columns || jump.items).length - 1));
  // v4.0.0 ③ (R31): taken again (a change of the data, a rebuild, rows left out or brought back), a bar
  // over places stays at its cell when that is still a place, else at the first place after it (the
  // last when none is), never at its old ordinal. A bar over columns keeps its ordinal.
  if (jump.anchor && !jump.columns && jump.items.length) {
    const columns = new Map(state.fields.map((field, column) => [field, column]));
    const order = (item) => [item.index, columns.get(item.field) ?? -1];
    const [row, column] = order(jump.anchor);
    const at = jump.items.findIndex((item) => { const [r, c] = order(item); return r > row || (r === row && c >= column); });
    jump.position = at < 0 ? jump.items.length - 1 : at;
    jump.wanted = jump.position;
  }
  setDataJumpAnchor(jump);
  jump.notes = null;
  jump.keptRows = null;
}

// The cell of the place a bar over places is at (R31), or null.
function setDataJumpAnchor(jump) {
  const item = jump.columns ? null : jump.items[jump.position];
  jump.anchor = item ? { index: item.index, field: item.field } : jump.anchor || null;
}

// After a rebuild, rows left out or brought back, or a change of the data: the places again; over
// places at the same cell or the first after it (R31), over columns the same ordinal.
function refreshDataJump() {
  if (state.dataJump) takeDataJumpItems(state.dataJump);
}

// Opens the bar in the 数据 module: everything on a card (cardKind) or in a finding of 其他发现 (kept as
// its kind and ID column: a rebuild makes the findings again), or a problem category; at the place of index (and field) when given, else the first. False, with nothing changed, without a place.
function openDataJump({ cardKind = null, finding = null, category = null, index = null, field } = {}) {
  // v4.1.0 ③: the bar takes the place of an open 一起改 panel.
  if (state.dataBatch) {
    state.dataBatch = null;
    renderDataBatch();
  }
  const jump = { cardKind, finding: finding && { kind: finding.kind, field: finding.field }, category: category && { kind: category.kind, field: category.field, key: category.key }, wanted: 0 };
  takeDataJumpItems(jump);
  if (!(jump.columns || jump.items).length) return false;
  if (index !== null) {
    const at = jump.items.findIndex((item) => item.index === index && (field === undefined || item.field === field || item.field === null));
    jump.wanted = Math.max(0, at);
    jump.position = jump.wanted;
    setDataJumpAnchor(jump);
  }
  state.dataJump = jump;
  setDataJumpMessage("");
  showModule("dataSection");
  locateDataJump();
  return true;
}

// The kind the bar is about now. A finding's own kinds have no color.
function dataJumpKind(jump) {
  if (jump.category) return jump.category.kind;
  return jump.finding ? jump.finding.kind : jump.cardKind;
}

// The note the problem-row viewer has for a place (the group of a repeated row, why a row was read with
// a question): from the category's own list, listed once per category and language, when shown.
function dataJumpNote(jump, item) {
  const listed = jump.finding ? dataJumpFindingCategories(findDataJumpFinding(jump)) : state.problemCategories.filter((entry) => entry.kind === jump.cardKind);
  const category = jump.category || listed.find((entry) => DATA_JUMP_ROW_KINDS.has(entry.kind) || (entry.field === item.field && (entry.kind !== "placeholder" || entry.key === placeholderKey(getDisplayRows(state.rows)[item.index][item.field]))));
  if (!category) return "";
  if (!jump.notes) jump.notes = new Map();
  const id = JSON.stringify([category.kind, category.field, category.key]);
  if (!jump.notes.has(id)) {
    const notes = new Map();
    (listProblemRows(category)?.items || []).forEach(({ index, note }) => {
      if (index !== null) notes.set(index, notes.has(index) ? `${notes.get(index)} ${note}` : note);
    });
    jump.notes.set(id, notes);
  }
  return jump.notes.get(id).get(item.index) || "";
}

// The bar itself, in the current language; with no place left only 回到体检结果 and × stay.
function renderDataJump() {
  const jump = state.dataJump;
  // v4.1.0 ③: folded away (not closed) while the 一起改 panel is open.
  const folded = Boolean(getOpenDataBatch());
  dom.dataJumpBar.classList.toggle("hidden", !jump || folded);
  const item = jump ? jump.items[jump.position] : null;
  const columnFinding = jump && jump.columns ? findDataJumpFinding(jump) : null;
  const columnCount = columnFinding ? jump.columns.length : 0;
  const kind = jump ? dataJumpKind(jump) : null;
  const findingName = jump && jump.finding && !jump.category ? CHECKUP_FINDING_NAMES[kind] : null;
  const cardName = kind && !findingName && CHECKUP_KIND_NAMES[kind];
  dom.dataJumpDot.classList.toggle("hidden", !cardName && !findingName && !columnCount);
  dom.dataJumpDot.dataset.kind = cardName ? kind : "";
  const showName = Boolean(jump) && !jump.columns && (!item || !jump.category);
  const columnWords = columnCount ? dataJumpColumnWords(columnFinding, jump.columns[jump.position]) : null;
  dom.dataJumpKind.textContent = showName ? Lpick(findingName || cardName || DATA_JUMP_KIND_NAMES[kind]) : columnWords ? columnWords.title : "";
  dom.dataJumpCategory.classList.toggle("hidden", !item);
  [dom.dataJumpPrev, dom.dataJumpNext].forEach((element) => element.classList.toggle("hidden", !item && columnCount < 2));
  // v4.0.0 ⑥: 去掉这一列 on the bar of 整列为空 / 整列只有一个值 while it has a column.
  const offersDrop = columnCount > 0 && DATA_JUMP_DROP_KINDS.has(kind);
  dom.dataJumpDropColumn.classList.toggle("hidden", !offersDrop);
  dom.dataJumpDropColumn.textContent = offersDrop ? Lpick(DATA_COLUMN_DROP) : "";
  // v4.1.0 ① (spec 1.3): 删除这一行 on a whole-row place (a total, a repeated row, a reading issue) not deleted;
  // ①b: not on the row a group of repeated rows keeps.
  const offersDelete = Boolean(item) && DATA_JUMP_ROW_KINDS.has(dataJumpKind(jump)) && !getCurrentTable().isDeleted(item.index) && !isDataJumpKeptRow(jump, item);
  dom.dataJumpDeleteRow.classList.toggle("hidden", !offersDelete);
  dom.dataJumpDeleteRow.textContent = offersDelete ? Lpick(DATA_JUMP_DELETE_ROW) : "";
  if (jump) [dom.dataJumpPrev.textContent, dom.dataJumpNext.textContent] = Lpick(jump.columns ? DATA_JUMP_COLUMN_STEPS : DATA_JUMP_STEPS);
  const chosen = jump && jump.category ? state.problemCategories.findIndex((entry) => isSameProblemCategory(entry, jump.category)) : -1;
  const whole = jump && jump.finding ? DATA_JUMP_WHOLE_FINDING : DATA_JUMP_WHOLE_CARD;
  dom.dataJumpCategory.innerHTML = item
    ? (jump.cardKind || jump.finding ? `<option value=""${chosen < 0 ? " selected" : ""}>${escapeHtml(Lpick(whole))}</option>` : "")
      + (jump.finding && jump.finding.kind === "labelMismatch" ? [] : state.problemCategories).map((entry, index) => `<option value="${index}"${index === chosen ? " selected" : ""}>${escapeHtml(formatProblemCategoryLabel(entry))}</option>`).join("")
    : "";
  dom.dataJumpCategory.value = item && chosen >= 0 ? String(chosen) : "";
  dom.dataJumpField.textContent = item && item.field !== null ? L(`「${item.field}」`, `“${item.field}”`) : "";
  if (jump && jump.columns) dom.dataJumpPosition.textContent = columnCount > 1 ? formatDataJumpColumn(jump.position + 1, columnCount) : columnCount ? "" : Lpick(DATA_JUMP_FINDING_GONE);
  else dom.dataJumpPosition.textContent = item ? formatDataJumpPosition(jump.position + 1, jump.items.length, jump.rowCount) : jump ? Lpick(DATA_JUMP_HANDLED) : "";
  // ⑦: while changes wait the bar still goes through the last check's places, and says so.
  if (jump && state.recheckPending) dom.dataJumpPosition.textContent += Lpick(DATA_JUMP_NOT_RECHECKED);
  // Over columns the title has the column's name: what has no words takes no room in the bar either.
  [dom.dataJumpField, dom.dataJumpPosition].forEach((element) => element.classList.toggle("hidden", Boolean(jump && jump.columns) && !element.textContent));
  dom.dataJumpNote.textContent = item ? dataJumpNote(jump, item) : columnWords ? `· ${columnWords.note}` : "";
  dom.dataJumpPrev.disabled = !(item || columnCount) || jump.position === 0;
  dom.dataJumpNext.disabled = !(item || columnCount) || jump.position === (jump.columns || jump.items).length - 1;
  renderExclusionStrip(dom.dataJumpExclusion, dom.dataJumpExclusionText, dom.dataJumpExclusionAction, folded ? null : kind, "data");
  if (!jump) dom.dataJumpLive.textContent = "";
}

// To the bar's place: its page, its row in the middle, its cell (a row's row cell) in view and focused,
// and the words for a screen reader.
function locateDataJump() {
  const jump = state.dataJump;
  if (jump && jump.columns) {
    locateDataJumpColumn(jump);
    return;
  }
  const item = jump && jump.items[jump.position];
  if (!item) return;
  state.dataPage = Math.floor(item.index / ROW_TABLE_PAGE_SIZE) + 1;
  // v4.0.0 ③: a place in a cell is the selected cell (drawn so), so typing there changes it.
  if (item.field !== null) state.dataCell = { row: item.index, col: state.fields.indexOf(item.field) };
  renderDataArea();
  renderDataJump();
  const row = getDataAreaRows()[item.index];
  dom.dataJumpLive.textContent = formatDataJumpLive(getSourceRowNumber(row), item.field, item.field === null ? "" : displayValue(row[item.field]), jump.position + 1, jump.items.length);
  const column = item.field === null ? 0 : state.fields.indexOf(item.field);
  const found = dom.dataTable.querySelector?.(`td[data-row="${item.index}"][data-col="${column}"]`);
  if (!found) return;
  const cell = item.field === null ? found.closest("tr").cells[0] : found;
  // The place in the middle of the table, then the page back to the bar, so its buttons stay in reach
  // (centring alone takes them under the top bar); the table is 70vh high, so the place stays in view.
  cell.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  dom.dataJumpBar.scrollIntoView({ block: "start", behavior: "instant" });
  // v4.0.0 ③: the selected cell's input takes the focus (R27), not the cell.
  if (item.field !== null) {
    dom.dataCellInput.focus?.({ preventScroll: true });
    return;
  }
  cell.tabIndex = -1;
  cell.focus({ preventScroll: true });
}

// To the bar's column: the page stays, its head in view and focused.
function locateDataJumpColumn(jump) {
  const finding = findDataJumpFinding(jump);
  if (!finding) return;
  renderDataArea();
  renderDataJump();
  dom.dataJumpLive.textContent = formatDataJumpColumnLive(dataJumpColumnWords(finding, jump.columns[jump.position]).title, jump.position + 1, jump.columns.length);
  const head = dom.dataTable.querySelector?.("th.is-current-column");
  if (!head) return;
  head.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" });
  dom.dataJumpBar.scrollIntoView({ block: "start", behavior: "instant" });
  head.tabIndex = -1;
  head.focus({ preventScroll: true });
}

// 上一处 / 下一处 (上一列 / 下一列): -1 or 1; no wrapping around.
function stepDataJump(step) {
  // v4.0.0 ③ (R31): the press already finished a change; this click takes no step, it shows the place
  // the bar is at after the change (selected, focused, said), as a step would.
  if (state.dataJumpStepTaken) {
    state.dataJumpStepTaken = false;
    locateDataJump();
    return;
  }
  const jump = state.dataJump;
  if (!jump || (jump.columns || jump.items)[jump.position + step] === undefined) return;
  jump.position += step;
  jump.wanted = jump.position;
  setDataJumpAnchor(jump);
  locateDataJump();
}

// The bar's category select: "" is everything on the card or in the finding, else an index into state.problemCategories.
function selectDataJumpCategory(value) {
  const jump = state.dataJump;
  if (!jump) return;
  const category = value === "" ? null : state.problemCategories[Number(value)];
  if (value === "" ? !jump.cardKind && !jump.finding : !category) return;
  openDataJump({ cardKind: jump.cardKind, finding: jump.finding, category });
}

// 回到体检结果: the first screen, at the kind's card or the finding, flashing; at its top when that is
// not there.
function backFromDataJump() {
  const jump = state.dataJump;
  const kind = jump && (jump.cardKind || dataJumpKind(jump));
  showModule("overviewSection");
  if (jump && jump.finding) {
    const position = (state.checkupOthers || []).indexOf(findDataJumpFinding(jump));
    const line = position < 0 ? null : dom.checkupOthersList.querySelector?.(`[data-checkup-finding="${position}"]`);
    if (!line) return;
    line.scrollIntoView({ block: "start" });
    flashCheckupCard(line);
    return;
  }
  const card = kind && state.checkupSummary?.kinds.some((item) => item.kind === kind) ? document.getElementById(`checkupCard-${kind}`) : null;
  if (!card) return;
  card.scrollIntoView({ block: "start" });
  flashCheckupCard(card);
}

// ×: the bar goes, the table stays on its page; the focus goes to the table.
function closeDataJump() {
  clearDataJump();
  renderDataArea();
  dom.dataTableWrap.focus?.();
}

function clearDataJump() {
  state.dataJump = null;
  setDataJumpMessage("");
  renderDataJump();
}

function setDataJumpMessage(message, tone = "") {
  writeOneOffMessage(dom.dataJumpMessage, "data-jump-message", message, tone);
}

// 不计入分析 / 撤销 in the strip under the bar; 撤销 goes back to the place the user was at.
function handleDataJumpExclusionClick(event) {
  const button = event.target.closest("button[data-exclusion-kind]");
  if (!button) return;
  const on = button.dataset.exclusionOn === "true";
  setDataJumpMessage("");
  if (!setRowExclusion(button.dataset.exclusionKind, on, (message, tone) => setDataJumpMessage(message, tone))) return;
  if (!on) locateDataJump();
  else dom.dataJumpExclusionAction.querySelector?.("button[data-exclusion-kind]")?.focus?.();
}

// v4.0.0 ⑦: the strip under the bar while changes wait (正在重新体检… while they are checked).
function renderDataRecheck() {
  const pending = state.recheckPending;
  const running = Boolean(pending) && state.recheckRunning === pending;
  dom.dataRecheck.classList.toggle("hidden", !pending);
  dom.dataRecheckText.textContent = !pending ? "" : running ? Lpick(DATA_RECHECKING) : formatDataRecheckWaiting(countWaitingChanges());
  dom.dataRecheckButton.disabled = running;
}

// The sentence after a check that a press started (cleared by the next change or press).
function setDataRecheckMessage(message, tone = "") {
  writeOneOffMessage(dom.dataRecheckMessage, "data-recheck-message", message, tone);
}

// 重新体检 on the strip: the check; the focus goes to the table, as the strip goes.
function handleDataRecheckClick() {
  setDataRecheckMessage("");
  startRecheck(() => dom.dataTableWrap.focus({ preventScroll: true }));
}

// Empties the 数据 module (resetAnalysisState()).
function clearDataArea() {
  state.dataPage = 1;
  clearDataGoTo();
  clearDataJump();
  dom.dataAreaNote.textContent = "";
  dom.dataTable.innerHTML = "";
  // v4.0.0 ③: the input and the editor go back to their holder, the line over the table and the
  // editor's line go (resetEditState() has cleared their states).
  paintDataCellSelection();
  renderDataEditNotice();
  setDataEditMessage("");
  // ④: the bar gray, the changes' button and its list gone.
  renderDataEditBar();
  // ⑤: the row menu closed (resetEditState() has forgotten its row).
  closeDataRowMenu({ focus: false });
  // ⑥: and the column menu.
  closeDataColumnMenu({ focus: false });
  // ⑦: no strip, no sentence of a check.
  renderDataRecheck();
  setDataRecheckMessage("");
  dom.dataPageInfo.textContent = "";
  setPagerButtons([dom.dataFirstPage, dom.dataPrevPage, dom.dataNextPage, dom.dataLastPage], 1, 1);
}

// v3.0.0 F1: the numbers of the old 查看详情 are columns now. A select whose draft differs
// from the applied type carries is-changed; 认不出 follows the draft (updateSchemaDraftRow()).
function renderSchema() {
  dom.schemaTable.innerHTML = `
    <thead>
      <tr>
        <th>${L("字段名", "Column")}</th>
        <th>${L("自动类型", "Detected type")}</th>
        <th>${L("确认类型", "Type")}</th>
        <th class="num">${L("非空值", "Non-blank")}</th>
        <th class="num">${L("唯一值", "Distinct")}</th>
        <th class="num">${L("认不出", "Unrecognized")}</th>
        <th>${L("示例值", "Examples")}</th>
      </tr>
    </thead>
    <tbody>
      ${state.profiles.map((wholeProfile) => {
        // v3.4.1: types and readings of the whole file, every count and example of the rows in analysis.
        const profile = getQualityProfile(wholeProfile.field);
        const draftTypeKey = getDraftTypeKey(profile);
        const failureCount = countQualityConversionFailures(profile.field, draftTypeKey);
        const requiresConversion = draftTypeKey === "numeric" || draftTypeKey === "date";
        const exampleText = profile.sampleValues.join(Lpick(LIST_SEPARATOR)) || "—";
        const failureLabel = formatSchemaFailureLabel(profile.field, failureCount, requiresConversion);
        // v4.0.0 ⑥ (spec 5.4): a column removed in the 数据 module is 忽略, its select gray, a note by it.
        const dropped = isFieldDropped(profile.field);
        return `
          <tr>
            <td><span class="field-name" title="${escapeHtml(profile.field)}">${escapeHtml(profile.field)}</span></td>
            <td><span class="type-badge ${profile.inferredTypeKey}">${escapeHtml(fieldTypeLabel(profile.inferredTypeKey))}</span></td>
            <td>
              <select class="schema-type-select${draftTypeKey !== profile.typeKey ? " is-changed" : ""}" data-field-type="${escapeHtml(profile.field)}" aria-label="${escapeHtml(L(`调整 ${profile.field} 的字段类型`, `Change the type of ${profile.field}`))}"${dropped ? " disabled" : ""}>
                ${Object.entries(FIELD_TYPE_LABELS).map(([typeKey, label]) => `
                  <option value="${typeKey}"${draftTypeKey === typeKey ? " selected" : ""}>${escapeHtml(Lpick(label))}</option>
                `).join("")}
              </select>${dropped ? `<span class="schema-dropped-note">${escapeHtml(Lpick(SCHEMA_DROPPED_NOTE))}</span>` : ""}
            </td>
            <td class="num">${formatInteger(profile.nonMissingCount)}</td>
            <td class="num">${formatInteger(profile.uniqueCount)}</td>
            <td class="num"><span class="conversion-failure-count${failureCount ? " warning" : ""}" title="${formatSchemaFailureTitle(requiresConversion)}" aria-label="${escapeHtml(failureLabel)}">${requiresConversion ? formatInteger(failureCount) : "—"}</span></td>
            <td><span class="schema-example" title="${escapeHtml(exampleText)}">${escapeHtml(exampleText)}</span></td>
          </tr>
        `;
      }).join("")}
    </tbody>
  `;
  renderSchemaFilter();
  updateFieldConfigActions();
  if (!dom.fieldConfigMessage.textContent) {
    setFieldConfigMessage(() => L("自动识别已完成。可修改类型后统一应用。", "Types detected. You can change them and apply them all at once."), "");
  }
}

// v3.0.0 F2: with more than 20 fields, a search by name and filters by the selects' current
// types. They only hide rows (tr.hidden): the selects stay in the page, so the one in use keeps
// the focus, and applying, restoring and the draft check still cover every field.
const SCHEMA_FILTER_MIN_FIELDS = 21;
const SCHEMA_KINDS = Object.freeze([
  ["all", Lp("全部", "All")], ["numeric", Lp("数值", "Number")], ["category", Lp("分类", "Text")], ["date", Lp("日期", "Date")], ["id", Lp("ID", "ID")], ["ignore", Lp("忽略", "Ignored")],
  ["failing", Lp("有认不出的", "With unrecognized")], ["changed", Lp("改过的", "Changed")]
]);

function isSchemaFilterOn() {
  return state.profiles.length >= SCHEMA_FILTER_MIN_FIELDS;
}

function isSchemaKind(profile, kind) {
  const draftTypeKey = getDraftTypeKey(profile);
  if (kind === "all") return true;
  if (kind === "failing") return countQualityConversionFailures(profile.field, draftTypeKey) > 0;
  if (kind === "changed") return draftTypeKey !== profile.typeKey;
  return draftTypeKey === kind;
}

function countSchemaKinds() {
  return Object.fromEntries(SCHEMA_KINDS.map(([kind]) => [kind, state.profiles.filter((profile) => isSchemaKind(profile, kind)).length]));
}

// Field names the table shows: name contains the search (edge spaces trimmed, case ignored)
// and the field is of the chosen type.
function listSchemaFieldsShown() {
  const query = state.schemaFilter.query.trim().toLocaleLowerCase();
  return state.profiles
    .filter((profile) => (!query || profile.field.toLocaleLowerCase().includes(query)) && isSchemaKind(profile, state.schemaFilter.kind))
    .map((profile) => profile.field);
}

// The type buttons with their counts. A count of 0 hides its button, except 全部 and the chosen
// one: that stays until the user picks another type or searches again.
function renderSchemaKinds() {
  const counts = countSchemaKinds();
  dom.schemaKinds.innerHTML = SCHEMA_KINDS
    .filter(([kind]) => kind === "all" || counts[kind] > 0 || kind === state.schemaFilter.kind)
    .map(([kind, label]) => `<button type="button" class="schema-kind" data-schema-kind="${kind}" aria-pressed="${kind === state.schemaFilter.kind}">${escapeHtml(Lpick(label))} <span class="schema-kind-count">${formatInteger(counts[kind])}</span></button>`)
    .join("");
}

function applySchemaFilter() {
  const on = isSchemaFilterOn();
  const shown = new Set(on ? listSchemaFieldsShown() : state.profiles.map((profile) => profile.field));
  dom.schemaTable.querySelectorAll("select[data-field-type]").forEach((select) => {
    const row = select.closest("tr");
    if (row) row.hidden = !shown.has(select.dataset.fieldType);
  });
  dom.schemaFilterEmpty.classList.toggle("hidden", !on || shown.size > 0);
}

// After each renderSchema(): show or hide the toolbar, fall back to 全部 when the chosen type has
// no field left (after applying), and filter the new rows.
function renderSchemaFilter() {
  const on = isSchemaFilterOn();
  dom.schemaFilter.classList.toggle("hidden", !on);
  if (!on) {
    dom.schemaKinds.innerHTML = "";
    applySchemaFilter();
    return;
  }
  if (state.schemaFilter.kind !== "all" && countSchemaKinds()[state.schemaFilter.kind] === 0) state.schemaFilter.kind = "all";
  dom.schemaSearch.placeholder = formatSchemaSearchPlaceholder(state.profiles.length);
  dom.schemaSearch.value = state.schemaFilter.query;
  renderSchemaKinds();
  applySchemaFilter();
}

function handleSchemaSearch() {
  state.schemaFilter.query = dom.schemaSearch.value;
  if (state.schemaFilter.kind !== "all" && countSchemaKinds()[state.schemaFilter.kind] === 0) state.schemaFilter.kind = "all";
  renderSchemaKinds();
  applySchemaFilter();
}

function selectSchemaKind(kind, { focus = false } = {}) {
  if (!SCHEMA_KINDS.some(([key]) => key === kind)) return;
  state.schemaFilter.kind = kind;
  renderSchemaKinds();
  applySchemaFilter();
  // The buttons were drawn again: give the focus to the new one.
  if (focus) dom.schemaKinds.querySelector?.(`[data-schema-kind="${kind}"]`)?.focus();
}

function handleSchemaKindClick(event) {
  const button = event.target.closest("[data-schema-kind]");
  if (button) selectSchemaKind(button.dataset.schemaKind, { focus: true });
}

function getDraftTypeKey(profile) {
  return state.fieldTypeDrafts[profile.field] || profile.typeKey;
}

function stageFieldTypeChange(field, typeKey) {
  if (!recheckBeforeAction()) return;
  if (!Object.prototype.hasOwnProperty.call(FIELD_TYPE_LABELS, typeKey)) return;
  const profile = state.profiles.find((item) => item.field === field);
  // v4.0.0: a removed column takes no draft (it reads as "ignore" until it is restored).
  if (!profile || isFieldDropped(field)) return;

  state.fieldTypeDrafts[field] = typeKey;
  updateSchemaDraftRow(field, typeKey);
  // F2: the counts follow the selects, but the rows are not filtered again, so the select in
  // use stays on screen with its focus.
  if (isSchemaFilterOn()) renderSchemaKinds();
  updateFieldConfigActions();
  if (!hasFieldConfigDraftChanges()) {
    setFieldConfigMessage(() => L("当前选择与已应用的字段配置一致。", "The selection matches the applied column settings."), "");
    return;
  }
  const totalFailures = state.profiles.reduce((sum, item) => (
    sum + countQualityConversionFailures(item.field, getDraftTypeKey(item))
  ), 0);
  setFieldConfigMessage(() => (totalFailures
    ? L(
      `字段配置有未应用的修改；当前配置预计有 ${formatInteger(totalFailures)} 个非空值认不出，应用后会从对应统计中跳过。`,
      `Column settings have changes that are not applied; with these settings ${enCount(totalFailures, "non-blank value", "non-blank values")} will not be recognized and will be left out of the stats once applied.`
    )
    : L("字段配置有未应用的修改。", "Column settings have changes that are not applied.")), "warning");
}

// The 认不出 cell of the field table: its aria-label and its title (renderSchema(), updateSchemaDraftRow()).
function formatSchemaFailureLabel(field, failureCount, requiresConversion) {
  return requiresConversion
    ? L(`${field} 认不出 ${formatInteger(failureCount)} 个`, `${field}: ${enCount(failureCount, "value", "values")} not recognized`)
    : L(`${field} 当前类型无需转换`, `${field}: no conversion for this type`);
}

function formatSchemaFailureTitle(requiresConversion) {
  return requiresConversion ? L("非空值中认不出的数量", "Non-blank values not recognized") : L("该类型不需要转换", "This type needs no conversion");
}

function updateSchemaDraftRow(field, typeKey) {
  const select = Array.from(dom.schemaTable.querySelectorAll("select[data-field-type]"))
    .find((item) => item.dataset.fieldType === field);
  if (!select) return;
  select.value = typeKey;
  const profile = state.profiles.find((item) => item.field === field);
  select.classList.toggle("is-changed", Boolean(profile) && typeKey !== profile.typeKey);

  const failureElement = select.closest("tr")?.querySelector(".conversion-failure-count");
  if (!failureElement) return;
  const failureCount = countQualityConversionFailures(field, typeKey);
  const requiresConversion = typeKey === "numeric" || typeKey === "date";
  failureElement.textContent = requiresConversion ? formatInteger(failureCount) : "—";
  failureElement.classList.toggle("warning", failureCount > 0);
  failureElement.title = formatSchemaFailureTitle(requiresConversion);
  failureElement.setAttribute("aria-label", formatSchemaFailureLabel(field, failureCount, requiresConversion));
}

function applyFieldConfiguration() {
  if (!state.rows.length) return;
  // Only fields whose type changes now are judged again; the others keep their
  // record, which a placeholder confirmation may have made equal to the automatic type.
  const manualFieldTypes = Object.assign(Object.create(null), state.manualFieldTypes);
  state.profiles.forEach((profile) => {
    const typeKey = getDraftTypeKey(profile);
    if (typeKey !== profile.typeKey) {
      if (typeKey !== profile.inferredTypeKey) manualFieldTypes[profile.field] = typeKey;
      else delete manualFieldTypes[profile.field];
    }
    profile.typeKey = typeKey;
    profile.type = FIELD_TYPE_LABELS[typeKey][0];
    profile.conversionFailureCount = countFieldConversionFailures(profile.field, typeKey);
    profile.conversionFailureSamples = getFieldConversionFailureSamples(profile.field, typeKey);
  });
  state.manualFieldTypes = manualFieldTypes;
  state.fieldTypeDrafts = Object.fromEntries(
    state.profiles.map((profile) => [profile.field, profile.typeKey])
  );

  // v3.4.1: the failures of the rows in analysis, counted once the rebuild has made the layer again.
  const countFailures = () => getQualityProfiles().reduce((sum, profile) => sum + profile.conversionFailureCount, 0);
  rebuildAnalysisFromProfiles(() => (countFailures()
    ? L(
      `字段配置已应用；${formatInteger(countFailures())} 个非空值认不出，已从对应统计和图表中跳过。`,
      `Column settings applied; ${enCount(countFailures(), "non-blank value is", "non-blank values are")} not recognized and left out of the stats and charts.`
    )
    : L("字段配置已应用，统计、图表和分析结论已重新计算。", "Column settings applied; stats, charts and summaries are recalculated.")));
}

function restoreAutomaticFieldTypes() {
  if (!recheckBeforeAction()) return;
  if (!state.rows.length) return;
  state.profiles.forEach((profile) => {
    profile.typeKey = profile.inferredTypeKey;
    profile.type = profile.inferredType;
    profile.conversionFailureCount = countFieldConversionFailures(profile.field, profile.inferredTypeKey);
    profile.conversionFailureSamples = getFieldConversionFailureSamples(profile.field, profile.inferredTypeKey);
  });
  state.fieldTypeDrafts = Object.fromEntries(
    state.profiles.map((profile) => [profile.field, profile.inferredTypeKey])
  );
  state.manualFieldTypes = Object.create(null);
  // v4.0.0: a removed column stays "ignore".
  state.profiles.forEach(applyDroppedFieldType);
  rebuildAnalysisFromProfiles(() => L("已恢复自动识别，统计、图表和分析结论已重新计算。", "Detected types restored; stats, charts and summaries are recalculated."));
}

function hasFieldConfigDraftChanges() {
  return state.profiles.some((profile) => getDraftTypeKey(profile) !== profile.typeKey);
}

// v4.0.0: a removed column never lights 恢复自动识别 up (its "ignore" is not the user's type).
function hasAutomaticTypeDifferences() {
  if (Object.keys(state.manualFieldTypes).some((field) => !isFieldDropped(field))) return true;
  return state.profiles.some((profile) => !isFieldDropped(profile.field) && (
    profile.typeKey !== profile.inferredTypeKey
      || getDraftTypeKey(profile) !== profile.inferredTypeKey
  ));
}

function updateFieldConfigActions() {
  dom.applyFieldConfig.disabled = !hasFieldConfigDraftChanges();
  // v3.0.0: a light blue banner while drafts wait; otherwise a grey line under the table.
  dom.fieldConfigToolbar.classList.toggle("has-draft", hasFieldConfigDraftChanges());
  dom.restoreAutoFieldTypes.disabled = !hasAutomaticTypeDifferences();
  // The problem rows follow the applied configuration; say so while drafts wait.
  dom.problemRowsDraftNote.classList.toggle("hidden", !state.problemView || !hasFieldConfigDraftChanges());
  updateExportButtons();
}

// v3.2.0: a one-off message (the outcome of a click) keeps the function that wrote it, so a
// language switch can write it again in the other language (rewriteOneOffMessages()). message
// is a text or a function returning one; an empty text forgets the element.
const oneOffMessages = new Map();

function writeOneOffMessage(element, className, message, tone = "") {
  const build = typeof message === "function" ? message : () => message;
  element.className = `${className}${tone ? ` ${tone}` : ""}`;
  element.textContent = build();
  if (element.textContent) oneOffMessages.set(element, { build, className, tone });
  else oneOffMessages.delete(element);
}

function rewriteOneOffMessages() {
  oneOffMessages.forEach(({ build, className, tone }, element) => writeOneOffMessage(element, className, build, tone));
}

function setFieldConfigMessage(message, tone = "") {
  writeOneOffMessage(dom.fieldConfigMessage, "field-config-message", message, tone);
}

// actionLabel: what was refused, [中文, English] (an Lp pair), or a text.
function ensureFieldConfigurationApplied(actionLabel) {
  if (!hasFieldConfigDraftChanges()) return true;
  const action = Array.isArray(actionLabel) ? actionLabel : [actionLabel, actionLabel];
  setFieldConfigMessage(() => formatFieldConfigDraftRefusal(action), "warning");
  return false;
}

// What ensureFieldConfigurationApplied() refused, in both languages.
const DRAFT_ACTION_PLACEHOLDERS = Lp("处理像是空值的写法", "handle values that may mean blank");
const DRAFT_ACTION_FILTERS = Lp("应用筛选", "apply the filters");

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
// field; refused while the field configuration has unapplied drafts. message is a text, or
// a function that writes it once the analysis is rebuilt (v3.1.0: it compares the counts).
// v3.4.0 R9: setMessage writes the refusal and the outcome (#placeholderMessage by default, the
// first screen's toast when the checkup calls), and focus says whether #placeholderMessage takes the
// focus (not from the first screen: it is in a hidden module).
function updatePlaceholderConfirmations(keysByField, message, { setMessage = setPlaceholderMessage, focus = true } = {}) {
  if (!recheckBeforeAction()) return false;
  if (!state.rows.length) return false;
  if (!ensureFieldConfigurationApplied(DRAFT_ACTION_PLACEHOLDERS)) {
    setMessage(() => L(
      "字段配置有未应用的修改。请先点击“应用字段配置”，再处理像是空值的写法。",
      "Column settings have changes that are not applied. Click “Apply column settings” first, then handle values that may mean blank."
    ), "warning");
    return false;
  }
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
// takes the new automatic type. Its draft follows, so nothing is left unapplied.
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
  state.fieldTypeDrafts[field] = profile.typeKey;
}

function createEmptyFilterConfig() {
  return {
    category: null,
    numeric: null,
    date: null
  };
}

// v3.1.0: three layers. state.rows (every row of the file) -> getIncludedRows() (the rows
// counted in the analysis) -> getAnalysisRows() (the filtered rows). Filters start from the
// counted rows. Rows left out of another data set never count (exclusionSourceRows).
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

// A filter result counts only while it was made from the current counted rows.
function getAnalysisRows() {
  const included = getIncludedRows();
  return state.filterSourceRows === included && Array.isArray(state.filteredRows)
    ? state.filteredRows
    : included;
}

function hasActiveFilters(filters = state.filters) {
  return Boolean(filters?.category || filters?.numeric || filters?.date);
}

function resetFilterState() {
  state.filteredRows = getIncludedRows().slice();
  state.filterSourceRows = getIncludedRows();
  state.filters = createEmptyFilterConfig();
  state.categoryFilterOptions = [];
  state.categoryFilterDraftValues = new Set();
}

// The first option of the three filter selects (v3.2.0 commit 11: also written on a switch).
const FILTER_NONE_LABELS = Object.freeze({
  category: Lp("不筛选分类字段", "Don’t filter by text"),
  numeric: Lp("不筛选数值字段", "Don’t filter by number"),
  date: Lp("不筛选日期字段", "Don’t filter by date")
});

// The columns each filter select offers: the text columns, and the number and date columns with data in
// the counted rows.
function listFilterFieldChoices() {
  return {
    category: getProfilesByType("category").map((profile) => profile.field),
    numeric: getProfilesByType("numeric")
      .filter((profile) => fieldHasNumericData(profile.field, getIncludedRows()))
      .map((profile) => profile.field),
    date: getProfilesByType("date")
      .filter((profile) => fieldHasDateData(profile.field, getIncludedRows()))
      .map((profile) => profile.field)
  };
}

// The three filter selects with these choices (their values are the callers').
function writeFilterFieldSelects({ category: categoryFields, numeric: numericFields, date: dateFields }) {
  setSelectOptions(dom.categoryFilterField, categoryFields, Lpick(FILTER_NONE_LABELS.category), true);
  setSelectOptions(dom.numericFilterField, numericFields, Lpick(FILTER_NONE_LABELS.numeric), true);
  setSelectOptions(dom.dateFilterField, dateFields, Lpick(FILTER_NONE_LABELS.date), true);
  dom.categoryFilterField.disabled = categoryFields.length === 0;
  dom.numericFilterField.disabled = numericFields.length === 0;
  dom.dateFilterField.disabled = dateFields.length === 0;
}

function initializeFilterControls() {
  writeFilterFieldSelects(listFilterFieldChoices());
  dom.categoryFilterField.value = "";
  dom.numericFilterField.value = "";
  dom.dateFilterField.value = "";
  updateCategoryFilterField();
  updateNumericFilterField();
  updateDateFilterField();
  renderFilterCounts();
  const included = getIncludedRows().length;
  const excluded = countExcludedRows();
  const deleted = countDeletedRows();
  setFilterMessage(() => formatNoFilterMessage(included, excluded, deleted), "");
}

function getCategoryFilterOptions(field) {
  if (!field) return [];
  // Confirmed placeholders join the empty value, as in filterRowsByConfig().
  const confirmedKeys = getConfirmedPlaceholderKeys(field);
  const counts = new Map();
  getIncludedRows().forEach((row) => {
    const value = analysisValue(row[field], confirmedKeys);
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([value, count]) => ({
      value,
      count,
      label: value || Lpick(BLANK_GROUP_LABEL)
    }))
    // v3.2.0 (R3): the order is the Chinese one in both languages (the empty group sorts as
    // BLANK_GROUP_KEY, （空值）); only the label shown follows the language.
    .sort((a, b) => (a.value || BLANK_GROUP_KEY).localeCompare(b.value || BLANK_GROUP_KEY, "zh-CN", { numeric: true }));
}

function updateCategoryFilterField() {
  const field = dom.categoryFilterField.value;
  dom.categoryFilterSearch.value = "";
  state.categoryFilterOptions = getCategoryFilterOptions(field);
  state.categoryFilterDraftValues = new Set(
    state.categoryFilterOptions.map((option) => option.value)
  );
  dom.categoryFilterControls.classList.toggle("hidden", !field);
  dom.categoryFilterEmpty.classList.toggle("hidden", Boolean(field));
  writeLanguageText(dom.categoryFilterEmpty, () => dom.categoryFilterField.disabled
    ? L("没有可用的分类字段。", "No text columns available.")
    : L("请选择分类字段。", "Choose a text column."));
  renderCategoryFilterValues();
}

function renderCategoryFilterValues() {
  const query = dom.categoryFilterSearch.value.trim().toLocaleLowerCase("zh-CN");
  const visibleOptions = state.categoryFilterOptions.filter((option) => (
    !query || option.label.toLocaleLowerCase("zh-CN").includes(query)
  ));
  const selectedCount = state.categoryFilterDraftValues.size;
  dom.categoryFilterSelectionCount.textContent = dom.categoryFilterField.value
    ? formatFilterSelectionCount(selectedCount)
    : L("未选择字段", "No column chosen");

  if (!visibleOptions.length) {
    dom.categoryFilterValues.innerHTML = `<p class="filter-value-empty">${L("没有匹配的类别。", "No matching values.")}</p>`;
    return;
  }

  dom.categoryFilterValues.innerHTML = visibleOptions.map((option) => {
    const index = state.categoryFilterOptions.indexOf(option);
    return `
      <label class="filter-value-option">
        <input type="checkbox" data-category-filter-index="${index}"${state.categoryFilterDraftValues.has(option.value) ? " checked" : ""}>
        <span class="value-label" title="${escapeHtml(option.label)}">${escapeHtml(option.label)}</span>
        <span class="value-count">${formatInteger(option.count)}</span>
      </label>
    `;
  }).join("");
}

// "已选 3 / 6" under the category values.
function formatFilterSelectionCount(selectedCount) {
  const total = formatInteger(state.categoryFilterOptions.length);
  return L(`已选 ${formatInteger(selectedCount)} / ${total}`, `${formatInteger(selectedCount)} / ${total} selected`);
}

// The range hint of a number or date filter, or what to do without one.
function formatFilterRange(from, to) {
  return L(`${from} 至 ${to}`, `${from} to ${to}`);
}

function formatFilterRangeEmpty(disabled) {
  return disabled ? L("没有可用字段", "No columns available") : L("请选择字段", "Choose a column");
}

function updateCategoryFilterDraftSelection(event) {
  const checkbox = event.target.closest("input[data-category-filter-index]");
  if (!checkbox) return;
  const option = state.categoryFilterOptions[Number(checkbox.dataset.categoryFilterIndex)];
  if (!option) return;
  if (checkbox.checked) state.categoryFilterDraftValues.add(option.value);
  else state.categoryFilterDraftValues.delete(option.value);
  dom.categoryFilterSelectionCount.textContent = formatFilterSelectionCount(state.categoryFilterDraftValues.size);
}

function setAllCategoryFilterValues(selected) {
  state.categoryFilterDraftValues = selected
    ? new Set(state.categoryFilterOptions.map((option) => option.value))
    : new Set();
  renderCategoryFilterValues();
}

function updateNumericFilterField() {
  const field = dom.numericFilterField.value;
  const values = field ? getNumericValues(field, getIncludedRows()) : [];
  const enabled = values.length > 0;
  dom.numericFilterMin.disabled = !enabled;
  dom.numericFilterMax.disabled = !enabled;
  if (!enabled) {
    dom.numericFilterMin.value = "";
    dom.numericFilterMax.value = "";
    writeLanguageText(dom.numericFilterRange, () => formatFilterRangeEmpty(dom.numericFilterField.disabled));
    return;
  }
  const { min, max } = numericExtents(values);
  dom.numericFilterMin.value = String(min);
  dom.numericFilterMax.value = String(max);
  writeLanguageText(dom.numericFilterRange, () => formatFilterRange(formatFieldNumber(field, min), formatFieldNumber(field, max)));
}

function updateDateFilterField() {
  const field = dom.dateFilterField.value;
  const dates = field
    ? getIncludedRows().map((row) => parseFieldDate(field, row[field])).filter(Boolean).sort((a, b) => a - b)
    : [];
  const enabled = dates.length > 0;
  dom.dateFilterStart.disabled = !enabled;
  dom.dateFilterEnd.disabled = !enabled;
  if (!enabled) {
    dom.dateFilterStart.value = "";
    dom.dateFilterEnd.value = "";
    writeLanguageText(dom.dateFilterRange, () => formatFilterRangeEmpty(dom.dateFilterField.disabled));
    return;
  }
  const start = dates[0].toISOString().slice(0, 10);
  const end = dates[dates.length - 1].toISOString().slice(0, 10);
  dom.dateFilterStart.value = start;
  dom.dateFilterEnd.value = end;
  writeLanguageText(dom.dateFilterRange, () => formatFilterRange(start, end));
}

function readFilterConfig() {
  const filters = createEmptyFilterConfig();
  const categoryField = dom.categoryFilterField.value;
  if (categoryField) {
    filters.category = {
      field: categoryField,
      values: Array.from(state.categoryFilterDraftValues)
    };
  }

  const numericField = dom.numericFilterField.value;
  if (numericField) {
    if (dom.numericFilterMin.value === "" || dom.numericFilterMax.value === "") {
      return { error: Lp("请填写数值筛选的最小值和最大值。", "Fill in the minimum and maximum of the number filter."), filters };
    }
    const min = Number(dom.numericFilterMin.value);
    const max = Number(dom.numericFilterMax.value);
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { error: Lp("数值筛选范围必须是有效数字。", "The number filter range must be valid numbers."), filters };
    }
    if (min > max) {
      return { error: Lp("数值筛选的最小值不能大于最大值。", "The minimum of the number filter cannot be greater than the maximum."), filters };
    }
    filters.numeric = { field: numericField, min, max };
  }

  const dateField = dom.dateFilterField.value;
  if (dateField) {
    const start = dom.dateFilterStart.value;
    const end = dom.dateFilterEnd.value;
    if (!start || !end) {
      return { error: Lp("请填写日期筛选的开始日期和结束日期。", "Fill in the start and end dates of the date filter."), filters };
    }
    if (start > end) {
      return { error: Lp("日期筛选的开始日期不能晚于结束日期。", "The start date of the date filter cannot be after the end date."), filters };
    }
    filters.date = { field: dateField, start, end };
  }

  return { error: "", filters };
}

function filterRowsByConfig(rows, filters) {
  const categoryValues = filters.category ? new Set(filters.category.values) : null;
  const categoryKeys = filters.category ? getConfirmedPlaceholderKeys(filters.category.field) : [];
  const startTime = filters.date ? Date.parse(`${filters.date.start}T00:00:00Z`) : null;
  const endTime = filters.date ? Date.parse(`${filters.date.end}T23:59:59.999Z`) : null;
  // The same parser as getNumericValues(), which sets the range in the filter panel.
  const parseNumber = filters.numeric ? getFieldNumberParser(filters.numeric.field) : null;

  return rows.filter((row) => {
    if (filters.category) {
      const value = analysisValue(row[filters.category.field], categoryKeys);
      if (!categoryValues.has(value)) return false;
    }
    if (filters.numeric) {
      const value = parseNumber(row[filters.numeric.field]);
      if (value === null || value < filters.numeric.min || value > filters.numeric.max) return false;
    }
    if (filters.date) {
      const value = parseFieldDate(filters.date.field, row[filters.date.field]);
      if (!value || value.getTime() < startTime || value.getTime() > endTime) return false;
    }
    return true;
  });
}

function applyFilters() {
  if (!recheckBeforeAction()) return;
  if (!state.rows.length) return;
  if (!ensureFieldConfigurationApplied(DRAFT_ACTION_FILTERS)) {
    setFilterMessage(() => L("字段配置有未应用的修改，请先应用字段配置。", "Column settings have changes that are not applied; apply them first."), "warning");
    return;
  }
  const { error, filters } = readFilterConfig();
  if (error) {
    setFilterMessage(() => Lpick(error), "warning");
    return;
  }

  state.filters = filters;
  state.filteredRows = filterRowsByConfig(getIncludedRows(), filters);
  state.filterSourceRows = getIncludedRows();
  refreshFilteredAnalysis();

  const activeCount = [filters.category, filters.numeric, filters.date].filter(Boolean).length;
  const filteredOutCount = getIncludedRows().length - state.filteredRows.length;
  if (!activeCount) {
    const included = getIncludedRows().length;
    const excluded = countExcludedRows();
    const deleted = countDeletedRows();
    setFilterMessage(() => L(`未选择筛选字段，当前分析继续使用${formatAllIncludedRows(included, excluded, deleted)}。`, `No filter column chosen; the analysis still uses ${formatAllIncludedRows(included, excluded, deleted)}.`), "");
  } else {
    const keptCount = state.filteredRows.length;
    setFilterMessage(() => formatFiltersApplied(activeCount, keptCount, filteredOutCount), keptCount ? "success" : "warning");
  }
}

function clearAllFilters() {
  if (!state.rows.length) return;
  resetFilterState();
  initializeFilterControls();
  refreshFilteredAnalysis();
  const included = getIncludedRows().length;
  const excluded = countExcludedRows();
  const deleted = countDeletedRows();
  setFilterMessage(() => L(`已清除全部筛选，当前分析恢复使用${formatAllIncludedRows(included, excluded, deleted)}。`, `All filters cleared; the analysis uses ${formatAllIncludedRows(included, excluded, deleted)} again.`), "success");
}

function renderFilterCounts() {
  const currentCount = getAnalysisRows().length;
  dom.filterOriginalCount.textContent = formatInteger(state.rows.length);
  dom.filterCurrentCount.textContent = formatInteger(currentCount);
  dom.filterExcludedCount.textContent = formatInteger(Math.max(0, getIncludedRows().length - currentCount));
  const excludedCount = countExcludedRows();
  dom.filterNotCountedItem.classList.toggle("hidden", excludedCount === 0);
  dom.filterNotCountedCount.textContent = formatInteger(excludedCount);
  updateGlobalFilterStatus();
  renderAnalysisContainsNotes();
}

// v3.1.0: the rows of the current analysis (the filtered rows) that are still suspected totals,
// and, with a clean ID column, still extra repeated rows. Without filters or left-out rows the
// repeated rows are state.duplicateRows, so an import builds no list; otherwise the list is
// made once and kept until the next import (listRepeatedRowIndexes()).
function countAnalysisContains() {
  const excluded = getExcludedIndexSet();
  const filtered = hasActiveFilters();
  let analysisRows = null;
  const stillCounted = (indexes) => {
    if (!filtered) return indexes.filter((index) => !excluded.has(index)).length;
    analysisRows = analysisRows || new Set(getAnalysisRows());
    return indexes.filter((index) => analysisRows.has(state.rows[index])).length;
  };
  const totals = state.suspectedTotals.length ? stillCounted(state.suspectedTotals.map((item) => item.index)) : 0;
  let duplicates = 0;
  if (state.duplicateRows && hasCleanIdField()) {
    duplicates = !filtered && !excluded.size ? state.duplicateRows : stillCounted(listRepeatedRowIndexes());
  }
  return { totals, duplicates };
}

function renderAnalysisContainsNotes() {
  const { totals, duplicates } = state.rows.length ? countAnalysisContains() : { totals: 0, duplicates: 0 };
  const text = formatAnalysisContainsNote(totals, duplicates);
  const html = text
    ? `${escapeHtml(text)} <button type="button" class="text-button" data-quality-target="${totals ? "suspectedTotal" : "duplicateRows"}" aria-label="${escapeHtml(formatGoToQualityAriaLabel(totals, duplicates))}">${Lpick(GO_TO_QUALITY_LABEL)}</button>`
    : "";
  [dom.statisticsContainsNote, dom.chartsContainsNote, dom.customContainsNote].forEach((element) => {
    element.innerHTML = html;
    element.classList.toggle("hidden", !text);
  });
}

// 去数据质量处理: the quality module, then its subsection at the top (as 查看 does) and the
// focus on the subsection title; showModule() itself scrolls up and focuses the module title,
// so this comes after it. The repeated rows have no title: their button takes the focus.
function handleAnalysisNoteClick(event) {
  const button = event.target.closest("button[data-quality-target]");
  if (!button) return;
  showModule("qualitySection");
  const totals = button.dataset.qualityTarget === "suspectedTotal";
  (totals ? dom.suspectedTotalSection : dom.duplicateExclusion).scrollIntoView({ block: "start" });
  const target = totals ? dom.suspectedTotalTitle : dom.duplicateExclusionAction.querySelector?.("button[data-exclusion-kind]");
  target?.focus?.({ preventScroll: true });
}

function updateGlobalFilterStatus() {
  if (!dom.globalFilterSummary) return;
  const activeCount = [state.filters.category, state.filters.numeric, state.filters.date].filter(Boolean).length;
  dom.globalFilterSummary.textContent = formatAnalysisScope(activeCount, getAnalysisRows().length, getIncludedRows().length, countExcludedRows(), countDeletedRows());
  dom.globalFilterStatus.classList.toggle("active", activeCount > 0);
  // v3.4.0: on the checkup only while a filter applies or rows are left out (⑨: or deleted).
  dom.globalFilterStatus.classList.toggle("hidden", activeCount === 0 && countExcludedRows() === 0 && countDeletedRows() === 0);
  dom.globalClearFilters.classList.toggle("hidden", activeCount === 0);
  // v3.0.0: the same sentence by the statistics, chart and custom-analysis titles (their
  // elements carry no id) and in the sidebar.
  const summary = dom.globalFilterSummary.textContent;
  document.querySelectorAll(".filter-scope").forEach((scope) => scope.classList.toggle("active", activeCount > 0));
  document.querySelectorAll(".filter-scope-text").forEach((text) => { text.textContent = summary; });
  document.querySelectorAll(".filter-scope-clear").forEach((button) => button.classList.toggle("hidden", activeCount === 0));
  dom.sidebarFilterSummary.textContent = summary;
}

function setFilterMessage(message, tone = "") {
  writeOneOffMessage(dom.filterMessage, "filter-message", message, tone);
}

function refreshFilteredAnalysis() {
  const rerunV2Analysis = Boolean(
    state.customAnalysis && !dom.v2AnalysisResults.classList.contains("hidden")
  );
  clearDataExportStatus();
  state.analysisCompletedAt = null;
  updateExportButtons();
  const analysisRows = getAnalysisRows();
  // A filter only removes rows and keeps their order (filterRowsByConfig() is rows.filter()),
  // so as many rows as the original means the same rows in the same order: the full
  // statistics apply. They are then shared with state.qualityNumericStats; nothing may
  // modify them in place.
  // v3.4.1: no filter on the counted rows: the quality layer's statistics are these rows' (the
  // same rows in the same order, as many as the layer counts).
  const layer = getQualityLayer();
  state.numericStats = analysisRows.length === state.rows.length
    ? state.qualityNumericStats
    : layer && layer.numericStats && !layer.numericStatsPartial && analysisRows.length === layer.total ? layer.numericStats
      : buildNumericStats(analysisRows);
  state.categoryStats = buildCategoryStats(analysisRows);
  // v3.5.0: the 数据 module shows the whole file, so a filter leaves it as it is.
  renderOverview();
  renderFilterCounts();
  renderNumericStats();
  renderCategoryStats();
  refreshCharts();
  renderChartInsights();
  if (rerunV2Analysis) renderV2Analysis();
  else resetV2AnalysisState();
  state.analysisCompletedAt = new Date();
  updateExportButtons();
}

// v4.0.0 ②a: the quality results that follow the profiles, out of rebuildAnalysisFromProfiles(): the
// duplicate IDs, the placeholders, the text columns that look like numbers, the suspected totals, the
// rows left out (setExclusions, called once the totals are known; the rebuild passes
// intersectExcludedTotals, the edited table its own) and the format consistency. Returns what setExclusions returned. Draws nothing and leaves the filters.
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

// setMessage shows the outcome: the field configuration area by default, the
// placeholder subsection for placeholder confirmations. fieldConfigMessage is a text or a
// function called once everything is rebuilt. "已清除现有筛选条件。" only when a filter was
// applied before (v3.1.0).
function rebuildAnalysisFromProfiles(fieldConfigMessage = () => L("字段配置已更新。", "Column settings updated."), setMessage = setFieldConfigMessage) {
  const hadFilters = hasActiveFilters();
  const exclusionChanges = rebuildQualityFromProfiles(intersectExcludedTotals);
  // v4.0.0 (D2): a rebuild says its own sentences about the totals.
  state.excludedAgain = null;
  state.analysisCompletedAt = null;
  updateExportButtons();
  resetFilterState();
  clearDataExportStatus();
  // The filter was just reset, so the analysis rows are the counted rows: while nothing is left
  // out they are the original rows and one calculation serves both, shared as in
  // commitTabularData(); otherwise the analysis gets its own (v3.1.0).
  state.qualitySortedNumbers = new WeakMap();
  state.qualityNumericStats = buildNumericStats(state.rows, state.qualitySortedNumbers);
  state.numericStats = getIncludedRows() === state.rows ? state.qualityNumericStats : buildNumericStats(getIncludedRows());
  state.categoryStats = buildCategoryStats(getAnalysisRows());
  // v3.4.1: after intersectExcludedTotals() and both statistics; with the filter just reset,
  // state.numericStats are the counted rows' statistics.
  refreshQualityLayer(state.numericStats);
  refreshCheckupSummary();
  renderOverview();
  // v3.5.0: the same rows as before the rebuild, so the 数据 module keeps its page; the places of its
  // bar are taken again.
  refreshDataJump();
  renderDataArea();
  renderSchema();
  renderSidebar();
  initializeFilterControls();
  renderQuality();
  renderDataJump();
  renderNumericStats();
  renderCategoryStats();
  populateControls({ keepChartSelections: true });
  refreshCharts();
  renderChartInsights();
  resetV2AnalysisState();
  // The message is built now, in both languages, now that everything is rebuilt: it compares
  // counts taken at this click, which later changes must not touch. A language switch only
  // picks the other text.
  const buildMessage = () => {
    const message = typeof fieldConfigMessage === "function" ? fieldConfigMessage() : fieldConfigMessage;
    const notes = [
      hadFilters ? L("已清除现有筛选条件。", "The filters in use were cleared.") : "",
      formatExclusionRestored(exclusionChanges.restored),
      formatTotalsFlaggedAgain(exclusionChanges.flaggedAgain)
    ].filter(Boolean);
    return [message, ...notes].join(" ");
  };
  setExclusionMessage("suspectedTotal", "");
  setExclusionMessage("duplicateRows", "");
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
  setMessage(() => built[currentLanguage], "success");
  state.analysisCompletedAt = new Date();
  updateFieldConfigActions();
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

// The fifth trigger ("不计入分析" / "撤销"): the filter path, never the rebuild. Records the rows
// marked now; the filters and the custom analysis stay. Refused while drafts wait. Returns
// whether anything changed; state.lastExclusion says what for the messages. v3.4.0 R9: setMessage
// (message, tone) writes the refusal; the quality page's section by default, the first screen's
// toast when the checkup calls (as rebuildAnalysisFromProfiles() takes its setMessage).
function setRowExclusion(kind, on, setMessage = (message, tone) => setExclusionMessage(kind, message, tone)) {
  if (!recheckBeforeAction()) return false;
  if (!state.rows.length || !Object.prototype.hasOwnProperty.call(state.excludedRows, kind)) return false;
  if (hasFieldConfigDraftChanges()) {
    setMessage(() => Lpick(EXCLUSION_DRAFT_REFUSAL), "warning");
    return false;
  }
  const current = state.exclusionSourceRows === state.rows ? state.excludedRows[kind] : [];
  const indexes = on ? listExclusionCandidates(kind) : current;
  if (!indexes.length) return false;
  const excludedBefore = getExcludedIndexSet();
  const countedBefore = getIncludedRows().length;
  state.excludedRows = { ...state.excludedRows, [kind]: on ? [...indexes] : [] };
  // Left out again by the user: no longer a total the rebuild brought back.
  if (kind === "suspectedTotal" && on) indexes.forEach((index) => state.restoredTotalRows.delete(index));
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

// v4.0.0 ②a: the applied filters again over the counted rows, out of refreshAfterExclusion(); the
// edited table (②b) calls it too. Returns the counted rows.
function refilterIncludedRows() {
  const included = getIncludedRows();
  state.filteredRows = hasActiveFilters() ? filterRowsByConfig(included, state.filters) : included.slice();
  state.filterSourceRows = included;
  return included;
}

// The applied filters again from the new counted rows, the filter panel, then the analysis.
function refreshAfterExclusion() {
  refreshQualityLayer();
  refreshCheckupSummary();
  const included = refilterIncludedRows();
  refreshFilterPanelForIncludedRows();
  refreshFilteredAnalysis();
  const activeCount = [state.filters.category, state.filters.numeric, state.filters.date].filter(Boolean).length;
  const keptCount = state.filteredRows.length;
  const excludedCount = countExcludedRows();
  const deletedCount = countDeletedRows();
  setFilterMessage(() => (activeCount
    ? formatFiltersApplied(activeCount, keptCount, included.length - keptCount)
    : formatNoFilterMessage(included.length, excludedCount, deletedCount)), activeCount && !keptCount ? "warning" : "");
  // v3.4.1: the field table and the whole quality page follow the rows in analysis (no field draft
  // waits here: setRowExclusion() refuses then); an open viewer stays on its page.
  renderSchema();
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
// refreshFilteredAnalysis() takes them over while no filter applies. With filters on (commit 3b,
// A3) the analysis builds its own, so the quality page's come from the kept sorted numbers: only
// the keys the quality page reads (numericStatsPartial), never taken over by the analysis.
function refreshQualityLayer(numericStats = null) {
  const excluded = getExcludedIndexSet();
  if (!excluded.size) {
    state.qualityLayer = null;
    return;
  }
  const layer = buildQualityLayer(excluded);
  const fromSorted = !numericStats && hasActiveFilters() ? buildQualityBoundsFromSorted(excluded) : null;
  layer.numericStats = numericStats || fromSorted || buildNumericStats(getIncludedRows());
  layer.numericStatsPartial = Boolean(fromSorted);
  state.qualityLayer = layer;
}

// The filter panel after the counted rows changed. The category options and the range hints
// follow them. A field without an applied filter also takes the new range in its inputs; an
// applied one keeps the user's numbers. Drafts of the category options stay where they still
// exist (all of them when all were chosen).
function refreshFilterPanelForIncludedRows() {
  const field = dom.categoryFilterField.value;
  if (field) {
    const wasAll = state.categoryFilterDraftValues.size === state.categoryFilterOptions.length;
    state.categoryFilterOptions = getCategoryFilterOptions(field);
    const values = state.categoryFilterOptions.map((option) => option.value);
    state.categoryFilterDraftValues = wasAll ? new Set(values) : new Set(values.filter((value) => state.categoryFilterDraftValues.has(value)));
    renderCategoryFilterValues();
  }
  const numericField = dom.numericFilterField.value;
  const numbers = numericField ? getNumericValues(numericField, getIncludedRows()) : [];
  if (numbers.length) {
    const { min, max } = numericExtents(numbers);
    writeLanguageText(dom.numericFilterRange, () => formatFilterRange(formatFieldNumber(numericField, min), formatFieldNumber(numericField, max)));
    if (state.filters.numeric?.field !== numericField) {
      dom.numericFilterMin.value = String(min);
      dom.numericFilterMax.value = String(max);
    }
  }
  const dateField = dom.dateFilterField.value;
  const dates = dateField ? getIncludedRows().map((row) => parseFieldDate(dateField, row[dateField])).filter(Boolean).sort((a, b) => a - b) : [];
  if (dates.length) {
    const start = dates[0].toISOString().slice(0, 10);
    const end = dates[dates.length - 1].toISOString().slice(0, 10);
    writeLanguageText(dom.dateFilterRange, () => formatFilterRange(start, end));
    if (state.filters.date?.field !== dateField) {
      dom.dateFilterStart.value = start;
      dom.dateFilterEnd.value = end;
    }
  }
}

// Rebuild path (field configuration, placeholders): the left-out totals still suspected stay
// out; the others come back (remembered in restoredTotalRows); a total that came back earlier
// and is flagged again is named once. New suspected totals are not left out. Repeated rows
// never change here: buildExactRowKey() reads every field and no rebuild changes a cell.
function intersectExcludedTotals() {
  if (state.exclusionSourceRows !== state.rows) return { restored: 0, flaggedAgain: [] };
  const current = new Set(state.suspectedTotals.map((item) => item.index));
  const kept = state.excludedRows.suspectedTotal.filter((index) => current.has(index));
  const restored = state.excludedRows.suspectedTotal.filter((index) => !current.has(index));
  const flaggedAgain = [...state.restoredTotalRows].filter((index) => current.has(index)).sort((a, b) => a - b);
  flaggedAgain.forEach((index) => state.restoredTotalRows.delete(index));
  restored.forEach((index) => state.restoredTotalRows.add(index));
  // v4.0.0 (spec 3.1): a total the rebuild brings back is no longer asked to be left out.
  restored.forEach((index) => state.userExcluded.suspectedTotal.delete(index));
  state.excludedRows = { ...state.excludedRows, suspectedTotal: kept };
  rebuildIncludedRows();
  return { restored: restored.length, flaggedAgain: flaggedAgain.map((index) => getSourceRowNumber(state.rows[index])) };
}

function renderQuality() {
  const qualityNumericStats = getQualityNumericStats();
  // v3.4.1: every figure below from the quality layer while rows are left out.
  const qualityProfiles = getQualityProfiles();
  const totalMissing = qualityOf("totalMissing");
  const duplicateRows = qualityOf("duplicateRows");
  const missingClass = totalMissing === 0 ? "success" : missingRateLevel();
  const duplicateClass = duplicateRows === 0 ? "success" : "warning";
  const conversionFailureTotal = qualityProfiles.reduce((sum, profile) => sum + (profile.conversionFailureCount || 0), 0);
  const conversionFailureClass = conversionFailureTotal === 0 ? "success" : "warning";
  const listedIdFieldCount = countListedIdDuplicateFields(qualityOf("idDuplicates"));
  const pendingPlaceholderFieldCount = countPendingPlaceholderFields(qualityOf("placeholders"));
  // First, so every 查看 button below can carry its category's index.
  state.problemCategories = listProblemCategories();
  dom.qualitySummary.innerHTML = `
    <span class="quality-pill ${missingClass}">${L(`空值总数：${formatInteger(totalMissing)}`, `Blanks: ${formatInteger(totalMissing)}`)}</span>
    <span class="quality-pill ${duplicateClass}">${L(`重复行：${formatInteger(duplicateRows)}`, `Duplicate rows: ${formatInteger(duplicateRows)}`)}</span>
    <span class="quality-pill ${conversionFailureClass}">${L(`认不出的数字或日期：${formatInteger(conversionFailureTotal)} 个值`, `Numbers or dates not recognized: ${enCount(conversionFailureTotal, "value", "values")}`)}</span>
    <span class="quality-pill">${formatQualityFieldPill(Lp("偏大或偏小的值", "Unusually high or low values"), qualityNumericStats.filter((item) => item.outlierCount > 0).length)}</span>
    <span class="quality-pill ${listedIdFieldCount ? "warning" : "success"}">${formatQualityFieldPill(Lp("编号重复", "Duplicate IDs"), listedIdFieldCount)}</span>
    <span class="quality-pill ${pendingPlaceholderFieldCount ? "warning" : "success"}">${formatQualityFieldPill(Lp("像是空值的写法", "Values that may mean blank"), pendingPlaceholderFieldCount)}</span>
    ${problemViewButton({ kind: "duplicateRows" }, L("查看重复行", "View duplicate rows"))}
  `;
  renderParseWarningSummary();
  renderExclusionControls();
  renderFormulaErrorDetails();
  // Before the outlier table, which returns early when there is no numeric field.
  refreshProblemView();
  renderNumberNoteSection(dom.numberConversionSection, dom.numberConversionDetails, buildNumberConversionSummary(qualityProfiles).map(formatNumberConversion));
  renderNumberNoteSection(dom.numericLookingSection, dom.numericLookingDetails, qualityOf("numericLooking").map(formatNumericLookingHint));
  renderFormatConsistencySections();
  renderIdDuplicateDetails();
  renderPlaceholderDetails();

  dom.qualityTable.innerHTML = `
    <thead>
      <tr>
        <th>${L("字段", "Column")}</th>
        <th>${L("类型", "Type")}</th>
        <th class="num">${L("空值数量", "Blanks")}</th>
        <th class="num">${L("空值占比", "Blank share")}</th>
        <th class="num">${L("认不出", "Unrecognized")}</th>
        <th>${L("空值在哪些行", "Blank in rows")}</th>
        <th>${L("查看", "View")}</th>
      </tr>
    </thead>
    <tbody>
      ${qualityProfiles.filter((profile) => !isFieldDropped(profile.field)).map((profile) => `
        <tr>
          <td>${escapeHtml(profile.field)}</td>
          <td>${escapeHtml(fieldTypeLabel(profile.typeKey))}</td>
          <td class="num">${formatInteger(profile.missingCount)}</td>
          <td class="num">${formatPercent(profile.missingRate)}</td>
          <td class="num${profile.conversionFailureCount ? " cell-warning" : ""}">${escapeHtml(formatConversionFailures(profile.conversionFailureCount, profile.conversionFailureSamples, formatInteger(profile.conversionFailureCount)))}</td>
          <td class="problem-lines">${problemLinesCell({ kind: "missing", field: profile.field })}</td>
          <td>${problemViewCell([
            problemViewButton({ kind: "missing", field: profile.field }, L("空值", "Blanks")),
            problemViewButton({ kind: "conversion", field: profile.field }, L("认不出", "Unrecognized"))
          ])}</td>
        </tr>
      `).join("")}
    </tbody>
  `;

  if (!qualityNumericStats.length) {
    dom.outlierTable.classList.add("is-empty-table");
    dom.outlierTable.innerHTML = emptyTable(L("未识别到数值字段。", "No number columns found."));
    return;
  }

  dom.outlierTable.classList.remove("is-empty-table");
  dom.outlierTable.innerHTML = `
    <thead>
      <tr>
        <th>${L("字段", "Column")}</th>
        <th class="num">${L("偏大或偏小的个数", "High or low values")}</th>
        <th class="num">${L("下界", "Lower bound")}</th>
        <th class="num">${L("上界", "Upper bound")}</th>
        <th>${L("在哪些行", "In rows")}</th>
        <th>${L("查看", "View")}</th>
      </tr>
    </thead>
    <tbody>
      ${qualityNumericStats.map((stat) => `
        <tr>
          <td>${escapeHtml(formatFieldLabel(stat.field))}</td>
          <td class="num">${formatInteger(stat.outlierCount)}</td>
          <td class="num">${formatFieldNumber(stat.field, stat.lowerBound)}</td>
          <td class="num">${formatFieldNumber(stat.field, stat.upperBound)}</td>
          <td class="problem-lines">${problemLinesCell({ kind: "outlier", field: stat.field })}</td>
          <td>${problemViewCell([problemViewButton({ kind: "outlier", field: stat.field }, Lpick(VIEW_LABEL))])}</td>
        </tr>
      `).join("")}
    </tbody>
  `;
}

const VIEW_LABEL = Lp("查看", "View");

// "偏大或偏小的值：2 个字段" and the other pills that count columns.
function formatQualityFieldPill(name, count) {
  return L(`${name[0]}：${formatInteger(count)} 个字段`, `${name[1]}: ${enCount(count, "column", "columns")}`);
}

// A 查看 button for a category of state.problemCategories, or "" when the category
// has nothing to show. It carries only the category's index (no field name).
function problemViewButton(category, text) {
  const index = state.problemCategories.findIndex((item) => isSameProblemCategory(item, category));
  if (index < 0) return "";
  return `<button type="button" class="secondary-button problem-view-button" data-problem-index="${index}" aria-label="${escapeHtml(formatProblemViewLabel(state.problemCategories[index]))}">${escapeHtml(text)}</button>`;
}

// v4.1.0 ① (V9): the first rows of a category of state.problemCategories, as buttons that open the 数据
// module there (第 30、61、122 行等), or "" when the category has nothing to show. The rows are the
// category's own (listProblemRows()'s), read from what the import keeps (listProblemFirstRows()).
const QUALITY_LINE_LIMIT = 3;

function problemLinesHtml(category) {
  const position = state.problemCategories.findIndex((item) => isSameProblemCategory(item, category));
  const first = position < 0 ? null : listProblemFirstRows(category, QUALITY_LINE_LIMIT);
  if (!first || !first.indexes.length) return "";
  const buttons = first.indexes.filter((index) => getSourceRowNumber(state.rows[index]) !== null).map((index) => {
    const text = formatInteger(getSourceRowNumber(state.rows[index]));
    return `<button type="button" class="problem-line-button" data-problem-line="${position}" data-data-row="${index}" aria-label="${escapeHtml(formatDataRowButton(text))}">${escapeHtml(text)}</button>`;
  });
  return buttons.length ? formatQualityLineButtons(buttons, first.more) : "";
}

// A 在哪些行 cell: the rows, or the 查看 column's short note so the cell is never empty.
function problemLinesCell(category) {
  return problemLinesHtml(category) || `<span class="problem-view-none">${L("无", "None")}</span>`;
}

// The content of a 查看 cell: its buttons, or a short note so the cell is never empty.
function problemViewCell(buttons) {
  const html = buttons.filter(Boolean).join("");
  return html || `<span class="problem-view-none">${L("无", "None")}</span>`;
}

function isSameProblemCategory(a, b) {
  return a.kind === b.kind && a.field === b.field && a.key === b.key;
}

// "CSV 解析警告：N 条，涉及 M 行" with a 查看 button, under the pills; hidden without warnings.
function renderParseWarningSummary() {
  const warnings = qualityOf("parseWarnings");
  const count = warnings.length;
  dom.parseWarningSummary.classList.toggle("hidden", !count);
  if (!count) {
    dom.parseWarningSummary.innerHTML = "";
    return;
  }
  const rowCount = new Set(warnings.map((warning) => warning.row).filter((row) => row !== null)).size;
  dom.parseWarningSummary.innerHTML = `${escapeHtml(L(`读取时有疑问：${formatInteger(count)} 处${rowCount ? `，涉及 ${formatInteger(rowCount)} 行` : ""}`, `Reading issues: ${formatInteger(count)}${rowCount ? ` in ${enCount(rowCount, "row", "rows")}` : ""}`))} ${problemViewButton({ kind: "parseWarnings" }, Lpick(VIEW_LABEL))}`;
}

// "疑似合计 / 小计行" and "公式错误单元格": lines of ready HTML, then footer, the whole
// subsection hidden when there is none. They come before the tables they explain and
// before the early return of renderQuality() (formula errors may be all a table has).
function renderRowNoteSection(section, details, lines, footer = "") {
  section.classList.toggle("hidden", !lines.length);
  details.innerHTML = lines.length
    ? `<ul class="number-note-list">${lines.map((line) => `<li>${line}</li>`).join("")}</ul>${footer}`
    : "";
}

// At most SUSPECTED_TOTAL_LIST_LIMIT lines and one 查看 button: they are one category.
// v3.1.0: the static note gives way to the left-out note (CSS hides it on .is-excluded); the
// button sits next to 查看; the totals that only equal the row above and the labelled rows that
// do not add up are named under it.
// What the two sentences under the suspected totals need (page and report): the totals whose
// every match covers only one row (R1), the labelled rows, and whether any numeric column was
// checked at all. null without suspected totals.
function getSuspectedTotalExtras() {
  if (!state.suspectedTotals.length) return null;
  return {
    singleRow: state.suspectedTotals.filter((item) => item.matches.every((match) => match.rowCount === 1)).length,
    // v3.3.0: the labelled rows still checked, not every labelled row (dropped groups are values).
    labelRows: state.suspectedTotalLabelCount,
    checked: state.profiles.some((profile) => profile.typeKey === "numeric")
  };
}

function renderSuspectedTotalDetails() {
  // v3.4.0 (R7): no row adds up, but labelled rows were checked against number columns: the section
  // shows only the existing 另有 N 行 sentence (N = the labelled rows of the last check), no button.
  if (!state.suspectedTotals.length) {
    const checked = state.profiles.some((profile) => profile.typeKey === "numeric");
    const note = checked ? formatUnmatchedTotalLabels(state.suspectedTotalLabelIndexes.length, 0, true) : "";
    dom.suspectedTotalSection.classList.remove("is-excluded");
    dom.suspectedTotalExcludedNote.classList.add("hidden");
    dom.suspectedTotalExcludedNote.textContent = "";
    dom.suspectedTotalSection.classList.toggle("hidden", !note);
    dom.suspectedTotalDetails.innerHTML = note ? `<p class="row-note-footer">${escapeHtml(note)}</p>` : "";
    return;
  }
  const overflow = formatSuspectedTotalOverflow(state.suspectedTotals.length);
  const button = problemViewButton({ kind: "suspectedTotal" }, Lpick(VIEW_LABEL));
  const excludedCount = state.exclusionSourceRows === state.rows ? state.excludedRows.suspectedTotal.length : 0;
  dom.suspectedTotalSection.classList.toggle("is-excluded", excludedCount > 0);
  dom.suspectedTotalExcludedNote.classList.toggle("hidden", excludedCount === 0);
  dom.suspectedTotalExcludedNote.textContent = excludedCount ? formatSuspectedTotalExcludedNote(excludedCount) : "";
  const exclusionButton = state.suspectedTotals.length ? exclusionToggleButton("suspectedTotal", excludedCount > 0) + excludedAgainButton("suspectedTotal") : "";
  const notes = formatSuspectedTotalExtras(getSuspectedTotalExtras(), state.suspectedTotals.length);
  renderRowNoteSection(
    dom.suspectedTotalSection,
    dom.suspectedTotalDetails,
    state.suspectedTotals.slice(0, SUSPECTED_TOTAL_LIST_LIMIT).map((item) => escapeHtml(formatSuspectedTotal(item))),
    `<p class="row-note-footer">${overflow ? `${escapeHtml(L(`${overflow}全部行请点「查看」。`, `${overflow} Click “View” for all of them.`))} ` : ""}${button}${exclusionButton}</p>${notes.map((note) => `<p class="row-note-footer">${escapeHtml(note)}</p>`).join("")}`
  );
}

// "不计入分析" or "撤销" for a kind; it carries no data-problem-index or data-placeholder-index.
function exclusionToggleButton(kind, excluded) {
  const label = Lpick(EXCLUSION_KIND_LABELS[kind]);
  const ariaLabel = excluded
    ? exclusionUndoLabel(kind)
    : L(`把${label}设为不计入分析`, `Exclude the ${label} from analysis`);
  return `<button type="button" class="secondary-button row-exclusion-button" data-exclusion-kind="${kind}" data-exclusion-on="${excluded ? "false" : "true"}" aria-label="${escapeHtml(ariaLabel)}">${excluded ? L("撤销", "Undo") : L("不计入分析", "Exclude from analysis")}</button>`;
}

// An applied ID field that is not mostly repeated (state.idDuplicates lists the applied ID fields).
function hasCleanIdField() {
  return state.idDuplicates.some((item) => !item.mostlyRepeated);
}

// The rows the quality checks leave out, for the quality page and the report: the rows left out of the
// analysis (not deleted) and, apart (⑨), the deleted ones, each with their file rows in row order.
function listQualityScopeRows() {
  const excludedCount = countExcludedRows();
  const deletedCount = countDeletedRows();
  const deleted = deletedCount ? getAppliedDeletedRows() : new Set();
  const lineOf = (index) => getSourceRowNumber(state.rows[index]);
  const left = excludedCount || deletedCount ? [...getExcludedIndexSet()].sort((a, b) => a - b) : [];
  return {
    excludedCount,
    lines: excludedCount ? left.filter((index) => !deleted.has(index)).map(lineOf) : [],
    deletedCount,
    deletedLines: deletedCount ? left.filter((index) => deleted.has(index)).map(lineOf) : []
  };
}

// The quality page's parts that follow the rows left out. v3.4.1: the note on top says which rows the
// checks below leave out, and the heading's aside says they count the rows in analysis.
function renderExclusionControls() {
  const { excludedCount, lines, deletedCount, deletedLines } = listQualityScopeRows();
  const note = formatQualityExcludedScope(excludedCount, lines, deletedCount, deletedLines);
  dom.qualityScopeNote.textContent = note;
  dom.qualityScopeNote.classList.toggle("hidden", !note);
  // v4.1.0 ① (spec 1.2): with a change, the table changed in 数据 (no change: the words of v4.0.0).
  const edited = describeCheckedTableChanges().count > 0;
  dom.qualityAside.classList.toggle("hidden", Boolean(note) || edited);
  dom.qualityAsideExcluded.classList.toggle("hidden", !note || edited);
  dom.qualityAsideEdited.classList.toggle("hidden", Boolean(note) || !edited);
  dom.qualityAsideEditedExcluded.classList.toggle("hidden", !note || !edited);
  renderSuspectedTotalDetails();
  const duplicateExcluded = state.exclusionSourceRows === state.rows ? state.excludedRows.duplicateRows.length : 0;
  dom.duplicateExclusion.classList.toggle("hidden", !state.duplicateRows);
  dom.duplicateExclusionText.textContent = !state.duplicateRows ? ""
    : duplicateExcluded ? formatDuplicateExcludedNote(duplicateExcluded)
      : hasCleanIdField() ? formatDuplicateIncludedNote(state.duplicateRows) : Lpick(NO_ID_DUPLICATE_NOTE);
  dom.duplicateExclusionAction.innerHTML = state.duplicateRows ? exclusionToggleButton("duplicateRows", duplicateExcluded > 0) + excludedAgainButton("duplicateRows") : "";
}

// v4.0.0 (D5): 仍要计入, while rows of the kind are left out again after a change of the data.
function excludedAgainButton(kind) {
  const rows = state.excludedAgain && state.excludedAgain[kind];
  if (!rows || !rows.length) return "";
  return ` <button type="button" class="secondary-button row-exclusion-button" data-exclusion-kind="${kind}" data-exclusion-again="true">${L("仍要计入", "Count them anyway")}</button>`;
}

function getExclusionMessageElement(kind) {
  return kind === "duplicateRows" ? dom.duplicateExclusionMessage : dom.suspectedTotalMessage;
}

function setExclusionMessage(kind, message, tone = "") {
  writeOneOffMessage(getExclusionMessageElement(kind), "exclusion-message", message, tone);
}

// #problemRowsMessage has no class of its own.
function setProblemRowsMessage(message, tone = "") {
  writeOneOffMessage(dom.problemRowsMessage, "", message, tone);
}

// Delegated click of #qualitySection for 不计入分析 / 撤销, bound in script.js. The message goes
// to the section that was clicked; the focus to the button that took the clicked one's place.
function handleExclusionClick(event) {
  const button = event.target.closest("button[data-exclusion-kind]");
  if (!button) return;
  const kind = button.dataset.exclusionKind;
  // v4.0.0 (D5): 仍要计入. The message goes to the kind's section, as the toggle's.
  if (button.dataset.exclusionAgain === "true") {
    if (countExcludedAgainAnyway(kind)) {
      const container = kind === "duplicateRows" ? dom.duplicateExclusionAction : dom.suspectedTotalDetails;
      container.querySelector?.("button[data-exclusion-kind]")?.focus?.();
    }
    return;
  }
  // v3.4.1 (I): from the viewer's strip the viewer stays where it is; the message and a refusal are
  // the viewer's (R9), and the focus goes to the strip's new button.
  if (button.dataset.exclusionPlace === "viewer") {
    // v3.4.1: the viewer stays open on its category even when no row of it is left (emptyKind).
    state.problemViewKeepEmpty = state.problemView && state.problemView.category;
    let done;
    try {
      done = setRowExclusion(kind, button.dataset.exclusionOn === "true", (message, tone) => setProblemRowsMessage(message, tone));
    } finally {
      state.problemViewKeepEmpty = null;
    }
    if (!done) return;
    const exclusion = state.lastExclusion;
    setProblemRowsMessage(() => formatExclusionMessage(exclusion), "success");
    dom.problemRowsExclusionAction.querySelector?.("button[data-exclusion-kind]")?.focus?.();
    return;
  }
  if (!setRowExclusion(kind, button.dataset.exclusionOn === "true")) return;
  const exclusion = state.lastExclusion;
  setExclusionMessage(kind, () => formatExclusionMessage(exclusion), "success");
  const container = kind === "duplicateRows" ? dom.duplicateExclusionAction : dom.suspectedTotalDetails;
  container.querySelector?.("button[data-exclusion-kind]")?.focus?.();
}

// One line and one 查看 button per field: each field is a category.
function renderFormulaErrorDetails() {
  renderRowNoteSection(dom.formulaErrorSection, dom.formulaErrorDetails, qualityOf("formulaErrors").map((item) => {
    const text = formatFormulaError({ ...item, fieldIgnored: getFieldProfile(item.field)?.typeKey === "ignore" });
    return `${escapeHtml(text)} ${problemViewButton({ kind: "formulaError", field: item.field }, Lpick(VIEW_LABEL))}`;
  }));
}

// Delegated click handler of #qualitySection for the 查看 buttons, bound in script.js.
function handleProblemViewClick(event) {
  // v4.1.0 ① (V9): a row of 在哪些行 opens the 数据 module at that row, with its category.
  const line = event.target.closest("button[data-problem-line]");
  if (line && line.dataset.problemLine !== undefined) {
    const category = state.problemCategories[Number(line.dataset.problemLine)];
    if (category) openDataJump({ category, index: Number(line.dataset.dataRow) });
    return;
  }
  const button = event.target.closest("button[data-problem-index]");
  if (!button) return;
  const category = state.problemCategories[Number(button.dataset.problemIndex)];
  if (!category || !openProblemView(category)) return;
  state.problemViewOpener = button;
  // Only 查看 scrolls: the section goes to the top (under the bar, via scroll-padding-top);
  // focusing the title alone would only bring it into view, at the bottom of the screen.
  dom.problemRowsSection.scrollIntoView({ block: "start" });
  dom.problemRowsTitle.focus({ preventScroll: true });
}

// Opens the viewer on a category of state.problemCategories at page 1. Returns false,
// leaving the viewer as it was, when the category has nothing to show.
function openProblemView(category) {
  const match = state.problemCategories.find((item) => isSameProblemCategory(item, category));
  const list = match ? listProblemRows(match) : null;
  if (!list) return false;
  state.problemView = { category: { kind: match.kind, field: match.field, key: match.key }, page: 1, list };
  setProblemRowsMessage("");
  setProblemRowsExportStatus("");
  renderProblemView();
  return true;
}

// v3.5.0: a file row of the viewer opens the 数据 module at that row, with the viewer's category.
function handleProblemRowClick(event) {
  const button = event.target.closest("button[data-data-row]");
  if (!button || !state.problemView) return;
  openDataJump({ category: state.problemView.category, index: Number(button.dataset.dataRow) });
}

function selectProblemCategory(value) {
  // v3.4.1: the first option of a kept empty category ("") is not category 0.
  if (value === "") return;
  const category = state.problemCategories[Number(value)];
  if (category) openProblemView(category);
}

function goToProblemRowsPage(action) {
  const view = state.problemView;
  if (!view || view.emptyKind) return;
  const { page, pageCount } = getRowPage(view.list.items.length, view.page);
  view.page = movePage(action, page, pageCount);
  renderProblemView();
}

// Kinds whose rows have one cell to point at: the field of the category.
const HIGHLIGHTED_PROBLEM_KINDS = new Set(["missing", "conversion", "outlier", "placeholder", "idDuplicate", "formulaError", "dateStyle", "lookAlike"]);

// The open category's current page: category list, summary, table and pager.
function renderProblemView() {
  const view = state.problemView;
  if (view.emptyKind) {
    renderEmptyProblemView(view);
    return;
  }
  const index = state.problemCategories.findIndex((item) => isSameProblemCategory(item, view.category));
  const category = state.problemCategories[index];
  const { page, pageCount, start, end } = getRowPage(view.list.items.length, view.page);
  view.page = page;
  dom.problemRowsSection.classList.remove("hidden");
  dom.problemRowsCategory.innerHTML = state.problemCategories.map((item, itemIndex) => (
    `<option value="${itemIndex}"${itemIndex === index ? " selected" : ""}>${escapeHtml(formatProblemCategoryLabel(item))}</option>`
  )).join("");
  dom.problemRowsCategory.value = String(index);
  dom.problemRowsSummary.textContent = formatProblemRowsSummary(category, view.list, page, pageCount);
  dom.problemRowsDraftNote.classList.toggle("hidden", !hasFieldConfigDraftChanges());
  renderProblemViewExclusion(view.category.kind);
  const highlightField = HIGHLIGHTED_PROBLEM_KINDS.has(category.kind) ? category.field : null;
  // v3.4.1: the rows left out are not listed, so no note says （不计入分析）.
  dom.problemRowsExport.disabled = false;
  setProblemRowsTableShown(true);
  const shown = getDisplayRows(state.rows);
  dom.problemRowsTable.innerHTML = buildRowTableHtml(state.fields, view.list.items.slice(start, end).map((item) => ({
    row: item.index === null ? null : shown[item.index],
    line: item.line,
    note: item.note,
    place: item.index,
    highlightField: item.highlightField ?? highlightField
  })), { withNote: true });
  setPagerButtons([dom.problemRowsFirstPage, dom.problemRowsPrevPage, dom.problemRowsNextPage, dom.problemRowsLastPage], page, pageCount);
}

// v3.4.1: a category left with no row after its strip was clicked stays open: state.problemView has
// emptyKind, so every redraw (renderQuality(), a language switch) draws it the same way. The select
// starts with the kept category (value ""), then the categories with rows; 导出这一类 is disabled.
function keepEmptyProblemView(category) {
  state.problemView = { category, page: 1, list: { items: [], count: 0 }, emptyKind: category.kind };
  renderEmptyProblemView(state.problemView);
}

function renderEmptyProblemView(view) {
  dom.problemRowsSection.classList.remove("hidden");
  dom.problemRowsCategory.innerHTML = `<option value="" selected>${escapeHtml(formatEmptyProblemCategoryLabel(view.emptyKind))}</option>`
    + state.problemCategories.map((item, itemIndex) => `<option value="${itemIndex}">${escapeHtml(formatProblemCategoryLabel(item))}</option>`).join("");
  dom.problemRowsCategory.value = "";
  dom.problemRowsSummary.textContent = L("这一类已经没有问题行。", "This category has no problem rows any more.");
  dom.problemRowsDraftNote.classList.toggle("hidden", !hasFieldConfigDraftChanges());
  dom.problemRowsTable.innerHTML = "";
  setProblemRowsTableShown(false);
  dom.problemRowsExport.disabled = true;
  renderProblemViewExclusion(view.emptyKind);
  setPagerButtons([dom.problemRowsFirstPage, dom.problemRowsPrevPage, dom.problemRowsNextPage, dom.problemRowsLastPage], 1, 1);
}

// v3.4.1: with no row left (emptyKind) the table's frame (one line around an empty table) and the
// pager are hidden; they come back as soon as the category has rows again.
function setProblemRowsTableShown(shown) {
  dom.problemRowsTableWrap.classList.toggle("hidden", !shown);
  dom.problemRowsPager.classList.toggle("hidden", !shown);
}

// The 关闭 button: hides the viewer and gives the focus back to the 查看 button that
// opened it, or, when a re-render replaced that button, to the new button of the
// same category; with neither, the focus stays.
function closeProblemView() {
  const category = state.problemView?.category;
  const opener = state.problemViewOpener;
  hideProblemView();
  const target = opener?.isConnected ? opener : findProblemViewButton(category);
  if (target) target.focus();
}

function findProblemViewButton(category) {
  if (!category || typeof dom.qualitySection.querySelector !== "function") return null;
  const index = state.problemCategories.findIndex((item) => isSameProblemCategory(item, category));
  return index < 0 ? null : dom.qualitySection.querySelector(`button[data-problem-index="${index}"]`);
}

// v3.4.1 (I): the strip above the problem rows of 疑似合计 / 整行重复: what leaving the rows out does,
// with its button, or "第 44 行已不计入分析 · 撤销" once they are; hidden for the other kinds and when
// there is nothing to leave out. Its button carries only data-exclusion-* (no data-problem-index).
function renderProblemViewExclusion(kind) {
  renderExclusionStrip(dom.problemRowsExclusion, dom.problemRowsExclusionText, dom.problemRowsExclusionAction, kind, "viewer");
}

// v3.5.0: the strip's sentence and button, for the viewer ("viewer") and the 数据 module's bar ("data").
function renderExclusionStrip(strip, textElement, actionElement, kind, place) {
  const exclusionKind = kind === "suspectedTotal" || kind === "duplicateRows" ? kind : null;
  const excluded = exclusionKind ? getExcludedRowsOf(exclusionKind) : [];
  const candidates = exclusionKind && !excluded.length ? listExclusionCandidates(exclusionKind) : [];
  const shown = excluded.length > 0 || candidates.length > 0;
  strip.classList.toggle("hidden", !shown);
  if (!shown) {
    textElement.textContent = "";
    actionElement.innerHTML = "";
    return;
  }
  const lines = excluded.map((index) => getSourceRowNumber(state.rows[index]));
  textElement.textContent = excluded.length
    ? formatViewerExcluded(lines, excluded.length)
    : formatViewerExclusion(exclusionKind, candidates.length);
  const label = excluded.length
    ? L("撤销", "Undo")
    : exclusionKind === "suspectedTotal" ? formatCheckupExcludeTotals(candidates.length) : formatCheckupExclude(candidates.length);
  actionElement.innerHTML = `<button type="button" class="secondary-button row-exclusion-button" data-exclusion-kind="${exclusionKind}" data-exclusion-on="${excluded.length ? "false" : "true"}" data-exclusion-place="${place}">${escapeHtml(label)}</button>`;
}

function hideProblemView() {
  state.problemView = null;
  state.problemViewOpener = null;
  dom.problemRowsExclusion.classList.add("hidden");
  dom.problemRowsExclusionText.textContent = "";
  dom.problemRowsExclusionAction.innerHTML = "";
  dom.problemRowsSection.classList.add("hidden");
  dom.problemRowsCategory.innerHTML = "";
  dom.problemRowsSummary.textContent = "";
  dom.problemRowsTable.innerHTML = "";
  setProblemRowsTableShown(true);
  dom.problemRowsDraftNote.classList.add("hidden");
  dom.problemRowsExport.disabled = false;
  setProblemRowsMessage("");
  setProblemRowsExportStatus("");
  setPagerButtons([dom.problemRowsFirstPage, dom.problemRowsPrevPage, dom.problemRowsNextPage, dom.problemRowsLastPage], 1, 1);
}

// After field configuration or placeholder confirmations (renderQuality()): lists the
// open category again from page 1, or closes the viewer when it has no rows now. v3.4.1: after
// 不计入分析 / 撤销 it stays on its page (the last one when fewer are left); a category emptied from
// the viewer's own strip, or already kept open, stays open with no row (emptyKind).
function refreshProblemView() {
  const view = state.problemView;
  if (!view) return;
  const page = view.page;
  if (openProblemView(view.category)) {
    // Rows again: openProblemView() made a new view, without emptyKind.
    if (state.problemViewKeepPage && !view.emptyKind) {
      state.problemView.page = page;
      renderProblemView();
    }
    return;
  }
  if (view.emptyKind || (state.problemViewKeepEmpty && isSameProblemCategory(state.problemViewKeepEmpty, view.category))) {
    keepEmptyProblemView(view.category);
    return;
  }
  hideProblemView();
  setProblemRowsMessage(() => L("这一类已经没有问题行。", "This category has no problem rows any more."));
}

// "日期写法混用" and "写法细节不同的值": one line and one 查看 button per field. "常量列" has no
// button: every row looks the same. They come before the early return of renderQuality().
function renderFormatConsistencySections() {
  renderRowNoteSection(dom.dateStyleSection, dom.dateStyleDetails, qualityOf("dateStyles").map((item) => (
    `${escapeHtml(formatDateStyleLine(item))} ${qualityLineRows({ kind: "dateStyle", field: item.field })}${problemViewButton({ kind: "dateStyle", field: item.field }, Lpick(VIEW_LABEL))}`
  )));
  renderNumberNoteSection(dom.constantFieldSection, dom.constantFieldDetails, qualityOf("constantFields").map(formatConstantField));
  renderRowNoteSection(dom.lookAlikeSection, dom.lookAlikeDetails, qualityOf("lookAlikes").map((item) => (
    `${escapeHtml(formatLookAlikeLine(item))} ${qualityLineRows({ kind: "lookAlike", field: item.field })}${problemViewButton({ kind: "lookAlike", field: item.field }, Lpick(VIEW_LABEL))}`
  )));
}

// v4.1.0 ① (V9): a line's rows, before its 查看.
function qualityLineRows(category) {
  const html = problemLinesHtml(category);
  return html ? `<span class="problem-lines">${html}</span> ` : "";
}

// "按单位读取的数字" and "疑似数值列": one line per field, the whole subsection
// hidden when there is none.
function renderNumberNoteSection(section, details, lines) {
  section.classList.toggle("hidden", !lines.length);
  details.innerHTML = lines.length
    ? `<ul class="number-note-list">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`
    : "";
}

// One table per ID field with listed duplicates, a hint per mostly repeated field,
// and a closing note naming the ID fields without duplicates.
function renderIdDuplicateDetails() {
  const idDuplicates = qualityOf("idDuplicates");
  if (!idDuplicates.length) {
    dom.idDuplicateDetails.classList.add("is-empty");
    dom.idDuplicateDetails.innerHTML = `<p class="id-duplicate-note">${L("未识别到 ID 字段。", "No ID columns found.")}</p>`;
    return;
  }
  const reported = idDuplicates.filter((item) => item.mostlyRepeated || item.values.length);
  const cleanFields = idDuplicates.filter((item) => !reported.includes(item)).map((item) => item.field);
  dom.idDuplicateDetails.classList.remove("is-empty");
  dom.idDuplicateDetails.innerHTML = [
    ...reported.map((item) => {
      if (item.mostlyRepeated) {
        return `<p class="id-duplicate-note warning">${escapeHtml(formatMostlyRepeatedIdHint(item))}</p>`;
      }
      const overflow = formatIdDuplicateOverflow(item.duplicateValueCount, item.values.length);
      return `
        <div class="id-duplicate-field">
          <p class="id-duplicate-field-name">${escapeHtml(item.field)} ${problemViewButton({ kind: "idDuplicate", field: item.field }, Lpick(VIEW_LABEL))}</p>
          <div class="table-wrap" tabindex="0" aria-label="${escapeHtml(L(`${item.field} 的重复值表，可横向滚动`, `Duplicate values of ${item.field}, scrolls sideways`))}">
            <table aria-label="${escapeHtml(L(`${item.field} 的重复值`, `Duplicate values of ${item.field}`))}">
              <thead><tr>${L(["重复值", "出现次数", "文件行号", "说明"], ["Duplicate value", "Count", "File rows", "Note"]).map((title) => `<th>${title}</th>`).join("")}</tr></thead>
              <tbody>${item.values.map((value) => `<tr><td>${escapeHtml(value.value)}</td><td>${formatInteger(value.count)}</td><td>${escapeHtml(formatRowNumberList(value.rowNumbers, value.count))}</td><td>${escapeHtml(formatIdenticalRows(value.identicalRowCount, value.identicalGroupCount))}</td></tr>`).join("")}</tbody>
            </table>
          </div>
          ${overflow ? `<p class="id-duplicate-note">${escapeHtml(overflow)}</p>` : ""}
        </div>
      `;
    }),
    cleanFields.length ? `<p class="id-duplicate-note">${escapeHtml(formatCleanIdFieldsNote(cleanFields, reported.length > 0))}</p>` : ""
  ].join("");
}

// One item per field and key (state.placeholders order): pending keys with their
// effect and a confirm button, confirmed keys with an undo button, a whole-field
// line for fields with two or more pending keys, and the confirm-all button.
// Buttons carry indexes into state.placeholders for handlePlaceholderClick(); v3.4.1: into the list
// shown (qualityOf("placeholders"): a pending spelling only the left-out rows hold is not in it).
function renderPlaceholderDetails() {
  const entries = qualityOf("placeholders");
  if (!entries.length) {
    dom.placeholderDetails.classList.add("is-empty");
    dom.placeholderDetails.innerHTML = `<p class="placeholder-note">${L("没有发现像是空值的写法。", "No values that may mean blank were found.")}</p>`;
    return;
  }
  const commonCount = getPendingCommonPlaceholders().length;
  const typeChanges = commonCount ? previewAllCommonPlaceholders() : [];
  const items = entries.map((entry, index) => {
    const textId = `placeholderText${index}`;
    const profile = getQualityProfile(entry.field);
    // Its own data-problem-index: handlePlaceholderClick() only reads data-placeholder-*.
    const viewButton = problemViewButton({ kind: "placeholder", field: entry.field, key: entry.key }, Lpick(VIEW_LABEL));
    let item;
    if (entry.confirmed) {
      item = `<li class="placeholder-item confirmed"><p id="${textId}" class="placeholder-text">${escapeHtml(formatConfirmedPlaceholder(entry))}</p><button type="button" class="secondary-button placeholder-button" data-placeholder-index="${index}" aria-describedby="${textId}">${L("撤销", "Undo")}</button>${viewButton}</li>`;
    } else {
      const change = formatPlaceholderChange(entry.field, profile.missingCount, profile.typeKey, previewPlaceholderConfirmation(entry.field, [entry.key]));
      const notes = formatPlaceholderNotes([entry.key]);
      item = `<li class="placeholder-item"><p id="${textId}" class="placeholder-text">${escapeHtml(formatPendingPlaceholder(entry, change))}</p>${notes ? `<p class="placeholder-note warning">${escapeHtml(notes)}</p>` : ""}<button type="button" class="placeholder-button" data-placeholder-index="${index}" aria-describedby="${textId}">${L("按空值处理", "Treat as blank")}</button>${viewButton}</li>`;
    }
    if (entries[index + 1]?.field === entry.field) return item;
    const pendingKeys = entries.filter((other) => other.field === entry.field && !other.confirmed).map((other) => other.key);
    if (pendingKeys.length < 2) return item;
    const change = formatPlaceholderChange(entry.field, profile.missingCount, profile.typeKey, previewPlaceholderConfirmation(entry.field, pendingKeys));
    return `${item}<li class="placeholder-field-summary">${escapeHtml(L(`「${entry.field}」全部按空值处理后：${change}。`, `After treating all of them in “${entry.field}” as blank: ${change}.`))}</li>`;
  });
  const typeChangeNote = typeChanges.length
    ? `<span class="placeholder-note">${escapeHtml(L(`按空值处理后类型会变：${typeChanges.map((change) => `「${change.field}」`).join("")}`, `Treating them as blank changes the type of ${typeChanges.map((change) => `“${change.field}”`).join(", ")}`))}</span>`
    : "";
  dom.placeholderDetails.classList.remove("is-empty");
  dom.placeholderDetails.innerHTML = `
    ${commonCount ? `<div class="placeholder-actions"><button type="button" class="placeholder-button" data-placeholder-all>${L(`常见写法全部按空值处理（${formatInteger(commonCount)} 处）`, `Treat all common ones as blank (${formatInteger(commonCount)})`)}</button>${typeChangeNote}</div>` : ""}
    <ul class="placeholder-list">${items.join("")}</ul>
  `;
}

// Delegated click handler of #placeholderDetails, bound in script.js.
function handlePlaceholderClick(event) {
  const button = event.target.closest("button[data-placeholder-index], button[data-placeholder-all]");
  if (!button) return;
  if (button.dataset.placeholderAll !== undefined) {
    confirmAllCommonPlaceholders();
    return;
  }
  const entry = qualityOf("placeholders")[Number(button.dataset.placeholderIndex)];
  if (!entry) return;
  if (entry.confirmed) undoPlaceholderConfirmation(entry.field, entry.key);
  else confirmPlaceholder(entry.field, entry.key);
}

function renderNumericStats() {
  if (!state.numericStats.length) {
    dom.numericStatsTable.classList.add("is-empty-table");
    dom.numericStatsTable.innerHTML = emptyTable(L("未识别到数值字段。", "No number columns found."));
    return;
  }

  dom.numericStatsTable.classList.remove("is-empty-table");
  dom.numericStatsTable.innerHTML = `
    <thead>
      <tr>
        <th>${L("字段", "Column")}</th>
        <th class="num">${L("有效数量", "Count")}</th>
        <th class="num">${L("认不出", "Unrecognized")}</th>
        <th class="num">${L("平均值", "Mean")}</th>
        <th class="num">${L("中位数", "Median")}</th>
        <th class="num">${L("最大值", "Max")}</th>
        <th class="num">${L("最小值", "Min")}</th>
        <th class="num">${L("标准差", "Std dev")}</th>
      </tr>
    </thead>
    <tbody>
      ${state.numericStats.map((stat) => `
        <tr>
          <td>${escapeHtml(formatFieldLabel(stat.field))}</td>
          <td class="num">${formatInteger(stat.count)}</td>
          <td class="num${stat.invalidCount ? " cell-warning" : ""}">${formatInteger(stat.invalidCount)}</td>
          <td class="num">${formatFieldNumber(stat.field, stat.mean)}</td>
          <td class="num">${formatFieldNumber(stat.field, stat.median)}</td>
          <td class="num">${formatFieldNumber(stat.field, stat.max)}</td>
          <td class="num">${formatFieldNumber(stat.field, stat.min)}</td>
          <td class="num">${formatFieldNumber(stat.field, stat.std)}</td>
        </tr>
      `).join("")}
    </tbody>
  `;
}

function renderCategoryStats() {
  if (!state.categoryStats.length) {
    dom.categoryStats.innerHTML = `<div class="empty-note">${L("未识别到分类字段。", "No text columns found.")}</div>`;
    return;
  }

  // v3.0.0: a bar as long as the share in each row; the card title carries a tooltip.
  dom.categoryStats.innerHTML = state.categoryStats.map((category) => `
    <div class="frequency-card">
      <h3 title="${escapeHtml(category.field)}">${escapeHtml(category.field)}</h3>
      ${category.top.length ? category.top.map((item) => `
        <div class="frequency-row">
          <span class="category-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
          <span class="frequency-bar" aria-hidden="true"><span style="width: ${(absorbFloatNoise(item.ratio) * 100).toFixed(1)}%"></span></span>
          <strong>${formatInteger(item.count)}</strong>
          <span>${formatPercent(item.ratio)}</span>
        </div>
      `).join("") : `<div class="empty-note">${escapeHtml(Lpick(CATEGORY_STATS_EMPTY_NOTE))}</div>`}
    </div>
  `).join("");
}

// A new import resets the trend chart to record counts and the category chart to the
// first concentrated category field (or the first category field when none is
// concentrated). A field-configuration rebuild keeps the chosen trend metric while it is
// still a numeric field with data, and the chosen category field while it is still a
// category field.
// v4.0.0 ②a: the selects of the three charts and of the custom analysis, kept over a redraw
// (rerenderForLanguage(); the edited table in ②c). Put back only a value that is not empty and is still
// one of the select's options; anything else stays as populateControls() left it (R25).
function listChartSelects() {
  return [dom.numericChartField, dom.categoryChartField, dom.dateChartField, dom.dateChartMetric, dom.dateChartAggregate, dom.v2MetricField, dom.v2GroupField, dom.v2AggregateMethod, dom.v2DateField];
}

function saveChartSelections() {
  return listChartSelects().map((select) => select.value);
}

function restoreChartSelections(saved) {
  listChartSelects().forEach((select, index) => {
    const value = saved[index];
    if (value && selectHasOption(select, value)) select.value = value;
  });
}

// A page's select lists its options; otherwise (the tests' elements) the options setSelectOptions() wrote.
function selectHasOption(select, value) {
  if (select.options && select.options.length) return Array.from(select.options).some((option) => option.value === value);
  return String(select.innerHTML || "").includes(`<option value="${escapeHtml(value)}">`);
}

// rowsWithData: the rows that tell whether a number or date column has data to offer. v4.0.0 (D7 乙): a
// change of the data and a change of language pass the counted rows, so a filter never takes a column
// away; the import and the rebuilds have no filter and pass none (the analysis rows).
function populateControls({ keepChartSelections = false, rowsWithData = getAnalysisRows() } = {}) {
  const numericProfiles = getProfilesByType("numeric")
    .filter((profile) => fieldHasNumericData(profile.field, rowsWithData));
  const categoryProfiles = getProfilesByType("category");
  const dateProfiles = getProfilesByType("date")
    .filter((profile) => fieldHasDateData(profile.field, rowsWithData));
  const numericFields = numericProfiles.map((profile) => profile.field);
  const previousDateChartMetric = dom.dateChartMetric.value;
  const previousDateChartAggregate = dom.dateChartAggregate.value;
  const previousCategoryChartField = dom.categoryChartField.value;
  const categoryFields = categoryProfiles.map((profile) => profile.field);

  setSelectOptions(dom.numericChartField, numericProfiles.map((profile) => profile.field));
  setSelectOptions(dom.categoryChartField, categoryFields);
  dom.categoryChartField.value = keepChartSelections && categoryFields.includes(previousCategoryChartField)
    ? previousCategoryChartField
    : findConcentratedCategory(state.categoryStats)?.field ?? categoryFields[0] ?? "";
  setSelectOptions(dom.dateChartField, dateProfiles.map((profile) => profile.field));
  dom.dateChartField.value = dateProfiles[0]?.field ?? "";
  setSelectOptions(dom.dateChartMetric, numericFields, L("记录数", "Record count"), true);
  dom.dateChartMetric.value = keepChartSelections && numericFields.includes(previousDateChartMetric)
    ? previousDateChartMetric
    : "";
  dom.dateChartAggregate.value = keepChartSelections && previousDateChartAggregate === "sum" ? "sum" : "avg";
  setSelectOptions(dom.v2MetricField, numericProfiles.map((profile) => profile.field), L("请选择数值字段", "Choose a number column"));
  setSelectOptions(dom.v2GroupField, categoryProfiles.map((profile) => profile.field), L("请选择分类字段", "Choose a text column"));
  setSelectOptions(dom.v2DateField, dateProfiles.map((profile) => profile.field), L("不选择时间字段", "No date column"), true);
}

// v3.5.1: the charts are only created while the charts module shows. The refresh paths call this: with
// the module hidden the titles, the labels and the empty sentences are written as always, the old
// charts go, and the new ones wait (state.chartsStale) for drawStaleCharts(): when the module opens
// (showModule()), before a report takes their images, before printing.
function refreshCharts() {
  renderCharts({ draw: areChartsShown() });
}

// The charts module is the one left, and the results are on the page (not the upload page).
function areChartsShown() {
  return document.body.dataset.module === "chartsSection" && !dom.results.classList.contains("hidden");
}

function drawStaleCharts() {
  if (state.chartsStale) renderCharts();
}

// beforeprint: every module prints. A chart just made would print its animation's first frame, so it
// is finished at once, as the report does (captureCurrentChartImages()). Its pixels are then
// written back: what a canvas only drew during beforeprint Chromium prints as vectors, where Chart.js's
// clearing of the canvas takes the rest of the page with it; now it prints as a chart drawn before.
function drawChartsForPrint() {
  if (!state.chartsStale || dom.results.classList.contains("hidden")) return;
  drawStaleCharts();
  ["numericDistributionChart", "categoryTopChart", "dateTrendChart"].forEach((id) => {
    const chart = state.charts[id];
    if (!chart) return;
    chart.stop();
    chart.update("none");
    const { canvas } = chart;
    const context = canvas.getContext("2d");
    if (canvas.width && canvas.height) context.putImageData(context.getImageData(0, 0, canvas.width, canvas.height), 0, 0);
  });
}

// draw: false writes the texts only. The chart selects call it with their event: the charts are drawn.
function renderCharts({ draw = true } = {}) {
  state.chartsStale = false;
  if (!window.Chart) {
    ["numericDistributionChart", "categoryTopChart", "dateTrendChart"].forEach((id) => {
      drawEmptyChart(document.getElementById(id), Lpick(CHART_LIBRARY_MISSING));
    });
    return;
  }
  renderNumericDistributionChart({ draw });
  renderCategoryTopChart({ draw });
  renderDateTrendChart({ draw });
  state.chartsStale = !draw;
}

function renderNumericDistributionChart({ draw = true } = {}) {
  const field = dom.numericChartField.value;
  const canvas = document.getElementById("numericDistributionChart");
  destroyChart("numericDistributionChart");
  dom.numericChartTitle.textContent = field ? L(`${formatFieldLabel(field)} 数值分布（记录频数）`, `${formatFieldLabel(field)} distribution (record count)`) : L("数值字段分布（记录频数）", "Number column distribution (record count)");
  canvas.setAttribute("aria-label", dom.numericChartTitle.textContent);
  dom.numericChartTitle.title = dom.numericChartTitle.textContent;
  if (!field) return drawEmptyChart(canvas, L("没有可用的数值字段", "No number columns available"));

  if (!fieldHasNumericData(field)) return drawEmptyChart(canvas, L("该字段没有认得出的数字", "This column has no recognized numbers"));
  if (!draw) return;
  const values = getNumericValues(field);
  const bins = buildDiscreteValueCounts(values, field) || buildHistogram(values, 10, field);
  state.charts.numericDistributionChart = new Chart(canvas, {
    type: "bar",
    data: {
      labels: bins.map((bin) => bin.label),
      datasets: [{
        label: L(`${formatFieldLabel(field)} 分布（记录频数）`, `${formatFieldLabel(field)} distribution (record count)`),
        data: bins.map((bin) => bin.count),
        backgroundColor: CHART_THEME.primary
      }]
    },
    options: chartOptions(L("记录频数", "Record count"))
  });
}

function renderCategoryTopChart({ draw = true } = {}) {
  const field = dom.categoryChartField.value;
  const canvas = document.getElementById("categoryTopChart");
  destroyChart("categoryTopChart");
  dom.categoryChartTitle.textContent = field ? L(`${field} Top 10（记录数）`, `${field} top 10 (record count)`) : L("分类字段 Top 10（记录数）", "Text column top 10 (record count)");
  canvas.setAttribute("aria-label", dom.categoryChartTitle.textContent);
  dom.categoryChartTitle.title = dom.categoryChartTitle.textContent;
  if (!field) return drawEmptyChart(canvas, L("没有可用的分类字段", "No text columns available"));

  const confirmedKeys = getConfirmedPlaceholderKeys(field);
  if (!getAnalysisRows().some((row) => !isMissingOrConfirmed(row[field], confirmedKeys))) return drawEmptyChart(canvas, Lpick(CATEGORY_CHART_EMPTY_NOTE));
  if (!draw) return;
  const counts = Array.from(countValues(field).entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  state.charts.categoryTopChart = new Chart(canvas, {
    type: "bar",
    data: {
      labels: counts.map(([name]) => name),
      datasets: [{
        label: L(`${field} Top 10（记录数）`, `${field} top 10 (record count)`),
        data: counts.map(([, count]) => count),
        backgroundColor: CHART_THEME.secondary
      }]
    },
    options: chartOptions(L("记录数", "Record count"))
  });
}

function renderDateTrendChart({ draw = true } = {}) {
  const field = dom.dateChartField.value;
  const canvas = document.getElementById("dateTrendChart");
  destroyChart("dateTrendChart");
  dom.dateChartTitle.textContent = L("日期字段趋势（记录数）", "Date column trend (record count)");
  canvas.setAttribute("aria-label", dom.dateChartTitle.textContent);
  dom.dateChartTitle.title = dom.dateChartTitle.textContent;
  const { metricField: numericField, aggregate } = getDateChartSelection();
  dom.dateChartAggregate.disabled = !numericField;
  if (!field) return drawEmptyChart(canvas, L("没有可用的日期字段", "No date columns available"));

  const trend = buildDateChartTrend(field, numericField, aggregate);
  if (!trend.labels.length) return drawEmptyChart(canvas, L("该字段没有认得出的日期", "This column has no recognized dates"));
  const timeUnit = getDateGranularity(field) === "year"
    ? L("年份", "year")
    : trend.labels.some((label) => /^\d{4}-\d{2}$/.test(label)) ? L("月份", "month") : L("日期", "date");
  const aggregationLabel = getDateChartAggregateLabel(aggregate);
  const yearly = getDateGranularity(field) === "year";
  dom.dateChartTitle.textContent = L(
    `${numericField ? formatFieldLabel(numericField) : field} 按${timeUnit}趋势（${aggregationLabel}）`,
    `${numericField ? formatFieldLabel(numericField) : field} by ${timeUnit} (${aggregationLabel})`
  );
  canvas.setAttribute("aria-label", dom.dateChartTitle.textContent);
  dom.dateChartTitle.title = dom.dateChartTitle.textContent;
  if (!draw) return;
  state.charts.dateTrendChart = new Chart(canvas, {
    type: "line",
    data: {
      labels: trend.labels,
      datasets: [{
        label: numericField
          ? L(`${formatFieldLabel(numericField)}${yearly ? "年度" : " "}${aggregationLabel}趋势`, `${formatFieldLabel(numericField)} ${yearly ? "yearly " : ""}${aggregationLabel} trend`)
          : L(`${yearly ? "年度" : ""}记录数趋势`, `${yearly ? "Yearly record count" : "Record count"} trend`),
        data: trend.values,
        ...trendLineStyle(CHART_THEME.primary)
      }]
    },
    options: chartOptions(numericAxisLabel(numericField, getDateChartAxisLabel(aggregate)), numericField)
  });
}

// Reads the trend chart's own metric and aggregate selects. An empty or no
// longer numeric metric means record counts.
function getDateChartSelection() {
  const selected = dom.dateChartMetric.value;
  const metricField = getProfilesByType("numeric").some((profile) => profile.field === selected) ? selected : "";
  if (!metricField) return { metricField: "", aggregate: "count" };
  return { metricField, aggregate: dom.dateChartAggregate.value === "sum" ? "sum" : "avg" };
}

function getDateChartAggregateLabel(aggregate) {
  return L({ count: "记录数", avg: "平均值", sum: "求和" }[aggregate] || "记录数", { count: "record count", avg: "average", sum: "sum" }[aggregate] || "record count");
}

// The y-axis title: the same Chinese, the English with a capital (the words above are for sentences).
function getDateChartAxisLabel(aggregate) {
  return L({ count: "记录数", avg: "平均值", sum: "求和" }[aggregate] || "记录数", { count: "Record count", avg: "Average", sum: "Sum" }[aggregate] || "Record count");
}

function resetV2AnalysisState() {
  destroyChart("v2TopGroupChart");
  destroyChart("v2SelectedTrendChart");
  state.customAnalysis = null;
  dom.v2AnalysisResults.classList.add("hidden");
  writeOneOffMessage(dom.v2FieldPrompt, "analysis-prompt", () => L("请选择指标字段、分组维度和聚合方式，再点击“生成自定义分析”。时间字段为可选。", "Choose a metric column, a column to group by and an aggregation, then click “Create breakdown”. A date column is optional."));
}

function renderV2Analysis() {
  const metricField = dom.v2MetricField.value;
  const groupField = dom.v2GroupField.value;
  const aggregateMethod = dom.v2AggregateMethod.value;
  const dateField = dom.v2DateField.value;
  const aggregateLabel = getAggregateMethodLabel(aggregateMethod);

  destroyChart("v2TopGroupChart");
  destroyChart("v2SelectedTrendChart");

  const validationMessage = getV2ValidationMessage(metricField, groupField, dateField);
  if (validationMessage) {
    state.customAnalysis = null;
    dom.v2AnalysisResults.classList.add("hidden");
    writeOneOffMessage(dom.v2FieldPrompt, "analysis-prompt", () => getV2ValidationMessage(metricField, groupField, dateField), "warning");
    return;
  }

  const grouped = buildV2GroupedStats(metricField, groupField);
  if (!grouped.length) {
    state.customAnalysis = null;
    dom.v2AnalysisResults.classList.add("hidden");
    writeOneOffMessage(dom.v2FieldPrompt, "analysis-prompt", () => L("所选字段没有可计算的有效记录，请重新选择字段后再分析。", "The chosen columns have no valid rows to compute; choose other columns and try again."), "warning");
    return;
  }

  const metricInvalidCount = countInvalidNumericValues(metricField, getAnalysisRows());
  state.customAnalysis = {
    metricField,
    groupField,
    aggregateMethod,
    dateField,
    metricInvalidCount,
    grouped: grouped.map((item) => ({ ...item })),
    trend: dateField ? buildMetricDateTrend(dateField, metricField, aggregateMethod) : null
  };
  drawV2Analysis(grouped);
}

// v3.2.0 commit 11: the drawing part of renderV2Analysis(), from state.customAnalysis; a language
// switch calls it alone (the groups are not computed again). grouped: the groups to draw.
function drawV2Analysis(grouped = state.customAnalysis.grouped) {
  const { metricField, groupField, aggregateMethod, dateField, metricInvalidCount } = state.customAnalysis;
  const aggregateLabel = getAggregateMethodLabel(aggregateMethod);
  destroyChart("v2TopGroupChart");
  destroyChart("v2SelectedTrendChart");
  writeOneOffMessage(dom.v2FieldPrompt, "analysis-prompt", () => (dateField
    ? L(`已生成分组${getAggregateMethodLabel(aggregateMethod)}汇总和时间趋势。`, `Created the ${getAggregateMethodLabel(aggregateMethod)} by group and its trend over time.`)
    : L(`已生成分组${getAggregateMethodLabel(aggregateMethod)}汇总；未选择时间字段，因此不生成时间趋势图。`, `Created the ${getAggregateMethodLabel(aggregateMethod)} by group; no date column was chosen, so there is no trend chart.`)));
  dom.v2AnalysisResults.classList.remove("hidden");

  renderV2SummaryCards(metricField, groupField, aggregateMethod, dateField, grouped);
  renderV2AggregationTables(metricField, groupField, grouped);
  renderV2PrimaryTable(metricField, groupField, grouped, aggregateMethod);
  renderV2TopGroupChart(metricField, groupField, grouped, aggregateMethod);
  const invalidMetricText = metricInvalidCount
    ? L(
      `指标字段「${metricField}」有 ${formatInteger(metricInvalidCount)} 个值认不出是数字，已从计算中排除。`,
      ` ${enCount(metricInvalidCount, "value", "values")} of the metric column “${metricField}” ${metricInvalidCount === 1 ? "is" : "are"} not recognized as numbers and left out of the calculation.`
    )
    : "";
  dom.v2ResultSummary.textContent = formatCustomAnalysisScope({
    groupField, metricField, aggregateLabel, filtered: hasActiveFilters(), currentCount: getAnalysisRows().length,
    includedCount: getIncludedRows().length, totalCount: state.rows.length, excludedCount: countExcludedRows(), deletedCount: countDeletedRows()
  }) + invalidMetricText;

  if (dateField) {
    dom.v2TrendCard.classList.remove("hidden");
    renderV2TrendChart(metricField, dateField, aggregateMethod);
  } else {
    dom.v2TrendCard.classList.add("hidden");
  }
}

function getV2ValidationMessage(metricField, groupField, dateField) {
  if (!state.rows.length) return L("请先上传或加载 CSV 数据。", "Upload or load a CSV file first.");
  if (!getAnalysisRows().length) return L("当前筛选条件下没有可分析的记录，请调整或清除筛选条件。", "No rows to analyze under the current filters; change or clear the filters.");
  if (!metricField) return L("请选择一个数值字段作为分析指标。", "Choose a number column as the metric.");
  if (!groupField) return L("请选择一个分类字段作为分组维度。", "Choose a text column to group by.");
  if (!getProfilesByType("numeric").some((profile) => profile.field === metricField)) {
    return L("分析指标必须是系统识别出的数值字段。", "The metric must be a column read as numbers.");
  }
  if (!getProfilesByType("category").some((profile) => profile.field === groupField)) {
    return L("分组维度必须是系统识别出的分类字段。", "The column to group by must be a column read as text.");
  }
  if (dateField && !getProfilesByType("date").some((profile) => profile.field === dateField)) {
    return L("时间字段必须是系统识别出的日期字段，或保持不选择。", "The date column must be a column read as dates, or none.");
  }
  return "";
}

function renderV2SummaryCards(metricField, groupField, aggregateMethod, dateField, grouped) {
  const validRecordCount = grouped.reduce((total, item) => total + item.count, 0);
  const trendPointCount = dateField ? buildMetricDateTrend(dateField, metricField, aggregateMethod).labels.length : 0;
  const cards = [
    [L("分析指标", "Metric"), formatFieldLabel(metricField)],
    [L("分组维度", "Group by"), groupField],
    [L("聚合方式", "Aggregation"), getAggregateMethodLabel(aggregateMethod)],
    [dateField ? L("时间点数量", "Time points") : L("有效记录数", "Valid rows"), dateField ? formatInteger(trendPointCount) : formatInteger(validRecordCount)]
  ];

  dom.v2SummaryCards.innerHTML = cards.map(([label, value]) => `
    <div class="analysis-summary-card">
      <div class="analysis-summary-label">${escapeHtml(label)}</div>
      <div class="analysis-summary-value" title="${escapeHtml(value)}">${escapeHtml(value)}</div>
    </div>
  `).join("");
}

function renderV2AggregationTables(metricField, groupField, grouped) {
  const bySum = [...grouped].sort((a, b) => compareNumbersDescending(a.sum, b.sum));
  const byAvg = [...grouped].sort((a, b) => compareNumbersDescending(a.avg, b.avg));
  dom.v2SumTable.innerHTML = buildV2AggregationTableHtml(groupField, metricField, bySum, "sum");
  dom.v2AvgTable.innerHTML = buildV2AggregationTableHtml(groupField, metricField, byAvg, "avg");
}

function renderV2PrimaryTable(metricField, groupField, grouped, aggregateMethod) {
  const sorted = [...grouped].sort((a, b) => (
    compareNumbersDescending(a[aggregateMethod], b[aggregateMethod])
  ));
  const aggregateLabel = getAggregateMethodLabel(aggregateMethod);
  dom.v2PrimaryTableTitle.textContent = L(`${formatFieldLabel(metricField)} 按 ${groupField} 分组（${aggregateLabel}）`, `${formatFieldLabel(metricField)} by ${groupField} (${aggregateLabel})`);
  dom.v2PrimaryTableTitle.title = dom.v2PrimaryTableTitle.textContent;
  dom.v2PrimaryTable.innerHTML = buildV2AggregationTableHtml(groupField, metricField, sorted, aggregateMethod);
}

function buildV2AggregationTableHtml(groupField, metricField, rows, valueKey) {
  const valueLabel = L({ sum: "求和值", avg: "平均值", median: "中位数" }[valueKey] || "汇总值", { sum: "sum", avg: "average", median: "median" }[valueKey] || "total");
  return `
    <thead>
      <tr>
        <th>${escapeHtml(groupField)}</th>
        <th>${L("记录数", "Records")}</th>
        <th>${escapeHtml(formatFieldLabel(metricField))} ${valueLabel}</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map((row) => `
        <tr>
          <td>${escapeHtml(displayGroupName(row.name))}</td>
          <td>${formatInteger(row.count)}</td>
          <td>${formatFieldNumber(metricField, row[valueKey])}</td>
        </tr>
      `).join("")}
    </tbody>
  `;
}

function renderV2TopGroupChart(metricField, groupField, grouped, aggregateMethod = "sum") {
  const canvas = document.getElementById("v2TopGroupChart");
  if (!window.Chart) return drawEmptyChart(canvas, Lpick(CHART_LIBRARY_MISSING));
  const aggregateLabel = getAggregateMethodLabel(aggregateMethod);
  const topGroups = [...grouped]
    .sort((a, b) => compareNumbersDescending(a[aggregateMethod], b[aggregateMethod]))
    .slice(0, 10);
  dom.v2TopGroupTitle.textContent = L(`${formatFieldLabel(metricField)} 按 ${groupField} 分组 Top 10（${aggregateLabel}）`, `${formatFieldLabel(metricField)} by ${groupField}, top 10 (${aggregateLabel})`);
  canvas.setAttribute("aria-label", dom.v2TopGroupTitle.textContent);
  dom.v2TopGroupTitle.title = dom.v2TopGroupTitle.textContent;
  state.charts.v2TopGroupChart = new Chart(canvas, {
    type: "bar",
    data: {
      labels: topGroups.map((item) => displayGroupName(item.name)),
      datasets: [{
        label: L(`${formatFieldLabel(metricField)} 按 ${groupField} 分组（${aggregateLabel}）`, `${formatFieldLabel(metricField)} by ${groupField} (${aggregateLabel})`),
        data: topGroups.map((item) => item[aggregateMethod]),
        backgroundColor: CHART_THEME.primary
      }]
    },
    options: chartOptions(numericAxisLabel(metricField, getAggregateMethodAxisLabel(aggregateMethod)), metricField)
  });
}

function renderV2TrendChart(metricField, dateField, aggregateMethod = "sum") {
  const canvas = document.getElementById("v2SelectedTrendChart");
  if (!window.Chart) return drawEmptyChart(canvas, Lpick(CHART_LIBRARY_MISSING));
  const trend = buildMetricDateTrend(dateField, metricField, aggregateMethod);
  if (!trend.labels.length) {
    return drawEmptyChart(canvas, L("所选时间字段没有可用的趋势数据", "The chosen date column has no trend data"));
  }

  const timeUnit = getDateGranularity(dateField) === "year"
    ? L("年份", "year")
    : trend.labels.some((label) => /^\d{4}-\d{2}$/.test(label)) ? L("月份", "month") : L("日期", "date");
  const aggregateLabel = getAggregateMethodLabel(aggregateMethod);
  dom.v2TrendTitle.textContent = L(`${formatFieldLabel(metricField)} 按${timeUnit}趋势（${aggregateLabel}）`, `${formatFieldLabel(metricField)} by ${timeUnit} (${aggregateLabel})`);
  canvas.setAttribute("aria-label", dom.v2TrendTitle.textContent);
  dom.v2TrendTitle.title = dom.v2TrendTitle.textContent;
  state.charts.v2SelectedTrendChart = new Chart(canvas, {
    type: "line",
    data: {
      labels: trend.labels,
      datasets: [{
        label: dom.v2TrendTitle.textContent,
        data: trend.values,
        ...trendLineStyle(CHART_THEME.secondary)
      }]
    },
    options: chartOptions(numericAxisLabel(metricField, getAggregateMethodAxisLabel(aggregateMethod)), metricField)
  });
}

function getAggregateMethodLabel(method) {
  return L({ sum: "求和", avg: "平均值", median: "中位数" }[method] || "求和", { sum: "sum", avg: "average", median: "median" }[method] || "sum");
}

// The y-axis title: the same Chinese, the English with a capital (the words above are for sentences).
function getAggregateMethodAxisLabel(method) {
  return L({ sum: "求和", avg: "平均值", median: "中位数" }[method] || "求和", { sum: "Sum", avg: "Average", median: "Median" }[method] || "Sum");
}

// v3.0.0: a trend is a straight line with white points outlined in the line's colour, no fill.
function trendLineStyle(color) {
  return {
    borderColor: color,
    borderWidth: 2.5,
    tension: 0,
    fill: false,
    pointRadius: 4,
    pointHoverRadius: 5,
    pointBackgroundColor: "#ffffff",
    pointBorderColor: color,
    pointBorderWidth: 2
  };
}

function chartOptions(axisLabel, valueField = "") {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        mode: "index",
        intersect: false,
        displayColors: false,
        backgroundColor: "rgba(22, 24, 40, 0.94)",
        titleColor: "#ffffff",
        bodyColor: "#e5e7ef",
        padding: 11,
        cornerRadius: 8,
        ...(valueField ? {
          callbacks: {
            label(context) {
              const datasetLabel = context.dataset?.label ? `${context.dataset.label}: ` : "";
              const value = typeof context.parsed?.y === "number" ? context.parsed.y : Number(context.raw);
              return `${datasetLabel}${formatFieldNumber(valueField, value)}`;
            }
          }
        } : {})
      }
    },
    scales: {
      x: {
        ticks: { maxRotation: 0, minRotation: 0, color: CHART_THEME.text, autoSkip: true, autoSkipPadding: 16, maxTicksLimit: 9 },
        grid: { display: false },
        border: { display: false }
      },
      y: {
        beginAtZero: true,
        title: { display: true, text: axisLabel, color: CHART_THEME.text },
        ticks: {
          color: CHART_THEME.text,
          maxTicksLimit: 5,
          ...(valueField ? { callback: (value) => formatFieldNumber(valueField, Number(value)) } : {})
        },
        grid: { color: CHART_THEME.grid },
        border: { display: false }
      }
    }
  };
}

// v3.0.0 F3: the sentence is ordinary text in the static <p id="<canvas id>Empty"> over the
// chart frame, no longer painted on the canvas; destroyChart() clears it before a chart is drawn.
// Name and arguments stay: tests wrap this function to collect the sentences.
function drawEmptyChart(canvas, text) {
  const context = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  if (context) context.clearRect(0, 0, canvas.width, canvas.height);
  const empty = document.getElementById(`${canvas.id}Empty`);
  if (!empty) return;
  empty.textContent = text;
  empty.classList.remove("hidden");
}

function clearChartEmpty(id) {
  const empty = document.getElementById(`${id}Empty`);
  if (!empty) return;
  empty.textContent = "";
  empty.classList.add("hidden");
}

function resetAnalysisState() {
  Object.keys(state.charts).forEach((id) => destroyChart(id));
  ["numericDistributionChart", "categoryTopChart", "dateTrendChart", "v2TopGroupChart", "v2SelectedTrendChart"].forEach(clearChartEmpty);
  state.charts = {};
  state.chartsStale = false;
  state.rows = [];
  state.excludedRows = { suspectedTotal: [], duplicateRows: [] };
  state.exclusionSourceRows = null;
  state.includedRows = null;
  state.repeatedRowIndexes = null;
  state.repeatedRowSource = null;
  state.restoredTotalRows = new Set();
  state.lastExclusion = null;
  resetEditState();
  state.filteredRows = null;
  state.filterSourceRows = null;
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
  state.qualitySortedNumbers = new WeakMap();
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
  state.fieldTypeDrafts = Object.create(null);
  state.pendingExcel = null;
  // v3.2.1: the kept bytes go with the analysis (another file, the sample, an import error);
  // switchExcelSheet() holds them across its own reset and gives them back.
  state.keptExcel = null;
  clearSheetSwitches();
  state.sourceFileName = "";
  state.sourceSheetName = "";
  state.sourceType = "";
  state.analysisCompletedAt = null;
  state.chartInsights = { category: "", trend: "" };
  state.trendInsightData = null;
  state.customAnalysis = null;
  state.filters = createEmptyFilterConfig();
  state.categoryFilterOptions = [];
  state.categoryFilterDraftValues = new Set();

  document.body.classList.remove("has-results");
  clearDataExportStatus();
  setReportExportStatus("");

  dom.sourceName.textContent = "";
  dom.sourceName.removeAttribute("title");
  dom.topbarFileName.textContent = "";
  dom.topbarFileName.removeAttribute("title");
  dom.sidebarFileSize.textContent = "";
  dom.sidebarFieldCount.textContent = "";
  dom.sidebarFieldList.innerHTML = "";
  dom.sidebarFieldList.classList.remove("hidden");
  dom.sidebarFieldsToggle.setAttribute("aria-expanded", "true");
  dom.sidebarHeaderRow.classList.add("hidden");
  dom.sidebarHeaderValue.textContent = "";
  dom.sidebarPlaceholderRow.classList.add("hidden");
  dom.sidebarPlaceholderValue.textContent = "";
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
  dom.overviewCards.innerHTML = "";
  renderCheckup();
  setChartInsight(dom.categoryChartInsight, "");
  setChartInsight(dom.dateChartInsight, "");
  clearDataArea();
  dom.schemaTable.innerHTML = "";
  state.schemaFilter = { query: "", kind: "all" };
  dom.schemaSearch.value = "";
  dom.schemaKinds.innerHTML = "";
  dom.schemaFilter.classList.add("hidden");
  dom.schemaFilterEmpty.classList.add("hidden");
  dom.fieldConfigMessage.textContent = "";
  dom.fieldConfigMessage.className = "field-config-message";
  dom.applyFieldConfig.disabled = true;
  dom.restoreAutoFieldTypes.disabled = true;
  dom.fieldConfigToolbar.classList.remove("has-draft");
  dom.categoryFilterField.innerHTML = "";
  dom.categoryFilterSearch.value = "";
  dom.categoryFilterValues.innerHTML = "";
  dom.categoryFilterControls.classList.add("hidden");
  dom.categoryFilterEmpty.classList.remove("hidden");
  dom.categoryFilterSelectionCount.textContent = L("未选择字段", "No column chosen");
  dom.numericFilterField.innerHTML = "";
  dom.numericFilterMin.value = "";
  dom.numericFilterMax.value = "";
  writeLanguageText(dom.numericFilterRange, () => formatFilterRangeEmpty(false));
  dom.dateFilterField.innerHTML = "";
  dom.dateFilterStart.value = "";
  dom.dateFilterEnd.value = "";
  writeLanguageText(dom.dateFilterRange, () => formatFilterRangeEmpty(false));
  dom.filterOriginalCount.textContent = "0";
  dom.filterCurrentCount.textContent = "0";
  dom.filterExcludedCount.textContent = "0";
  setFilterMessage(() => formatNoFilterMessage(0, 0), "");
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
  dom.filterNotCountedItem.classList.add("hidden");
  dom.filterNotCountedCount.textContent = "0";
  [dom.statisticsContainsNote, dom.chartsContainsNote, dom.customContainsNote].forEach((element) => {
    element.innerHTML = "";
    element.classList.add("hidden");
  });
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
  dom.numericStatsTable.innerHTML = "";
  dom.numericStatsTable.classList.remove("is-empty-table");
  dom.categoryStats.innerHTML = "";
  dom.excelWorkbookName.textContent = "";
  dom.excelSheetSelect.innerHTML = "";
  writeOneOffMessage(dom.sheetSelectionMessage, "sheet-selection-message", "");
  dom.sheetSelectionPanel.classList.add("hidden");
  writeOneOffMessage(dom.v2FieldPrompt, "analysis-prompt", "");
  dom.v2SummaryCards.innerHTML = "";
  dom.v2ResultSummary.textContent = "";
  dom.v2PrimaryTable.innerHTML = "";
  dom.v2SumTable.innerHTML = "";
  dom.v2AvgTable.innerHTML = "";
  dom.v2AnalysisResults.classList.add("hidden");
  document.querySelectorAll("#customSection details").forEach((details) => {
    details.open = false;
  });
  showModule("overviewSection", { quiet: true });
  dom.results.classList.add("hidden");
  updateGlobalFilterStatus();
  updateExportButtons();
}

const CHART_LIBRARY_MISSING = Lp("图表组件加载失败，请刷新页面重试", "The chart library failed to load; refresh the page and try again");

function destroyChart(id) {
  clearChartEmpty(id);
  if (state.charts[id]) {
    state.charts[id].destroy();
    state.charts[id] = null;
  }
}

function setSelectOptions(select, values, placeholder = "", allowEmpty = false) {
  const placeholderOption = placeholder
    ? `<option value="">${escapeHtml(placeholder)}</option>`
    : "";
  const valueOptions = values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("");
  select.innerHTML = values.length || allowEmpty
    ? `${placeholderOption}${valueOptions}`
    : `<option value="">${L("无可用字段", "No columns available")}</option>`;
  select.disabled = values.length === 0 && !allowEmpty;
}

function emptyTable(message) {
  return `
    <thead><tr><th>${L("提示", "Note")}</th></tr></thead>
    <tbody><tr><td>${escapeHtml(message)}</td></tr></tbody>
  `;
}

// The import message from state.importStatus, in the current language: after the import, back
// from 换一个文件 (script.js) and after a language switch.
function buildImportStatus({ sourceDisplayName, warningCount, affectedRows, headerDetection, suspectedTotals, formulaErrors }) {
  const notes = [formatHeaderDetectionNote(headerDetection), formatSuspectedTotalStatus(suspectedTotals), formatFormulaErrorStatus(formulaErrors)].filter(Boolean);
  const headerNote = notes.join(L("", " "));
  const message = warningCount
    ? L(
      `CSV 已载入，但读取时有 ${formatInteger(warningCount)} 处疑问${affectedRows ? `，涉及 ${formatInteger(affectedRows)} 行` : ""}。请在“数据”里核对这几行和列数。${headerNote}`,
      `The CSV is loaded, but there ${warningCount === 1 ? "is 1 reading issue" : `are ${formatInteger(warningCount)} reading issues`}${affectedRows ? ` in ${enCount(affectedRows, "row", "rows")}` : ""}. Check those rows and the number of columns in Data.${headerNote ? ` ${headerNote}` : ""}`
    )
    : L(`${sourceDisplayName} 已成功载入，分析结果已生成。${headerNote}`, `${sourceDisplayName} is loaded and the analysis is ready.${headerNote ? ` ${headerNote}` : ""}`);
  return {
    message,
    tone: warningCount ? "warning" : "success",
    hasNote: notes.length > 0,
    // v3.4.0: a reading warning is one note more, so N is what “看说明” opens.
    summary: notes.length || warningCount ? formatStatusNoteSummary(sourceDisplayName, notes.length + (warningCount ? 1 : 0)) : ""
  };
}

// again: shown again, back from 换一个文件: the message starts with 读文件时： (R38).
function showImportStatus(status, { again = false } = {}) {
  const { tone, hasNote, summary } = buildImportStatus(status);
  setStatus(() => `${again ? Lpick(IMPORT_STATUS_AGAIN) : ""}${buildImportStatus(status).message}`, tone, hasNote, () => buildImportStatus(status).summary);
  dom.statusNoteSummary.textContent = summary;
  // v3.4.0: the import message starts folded to its summary, a warning too; #statusPanel keeps its
  // text, classes and role (a screen reader still reads it).
  if (summary) foldStatusNote();
}

// v3.2.0 commit 11: the status bar's message (and the folded summary of an import) as functions,
// so a language switch writes them again (rewriteStatusMessage()); null when the bar is empty.
let statusMessage = null;

// ⑩ (R34): a file that cannot be imported, while changes are not exported: the error, and the analysis
// stays (showError() would clear it). Back to the analysis, its own message again.
function showImportRefusal(build) {
  statusMessage = { build, summary: null };
  dom.statusPanel.className = "status-panel error";
  dom.statusPanel.textContent = build();
  dom.statusPanel.setAttribute("role", "alert");
  dom.statusPanel.setAttribute("aria-busy", "false");
  dom.statusNote.dataset.tone = "error";
}

function clearStatusMessage() {
  statusMessage = null;
  dom.statusPanel.textContent = "";
}

function rewriteStatusMessage() {
  if (!statusMessage) return;
  dom.statusPanel.textContent = statusMessage.build();
  if (statusMessage.summary) dom.statusNoteSummary.textContent = statusMessage.summary();
  dom.statusNoteToggle.textContent = dom.statusNote.classList.contains("is-collapsed") ? L("看说明", "Show notes") : L("收起", "Collapse");
}

// hasNote keeps a successful status on screen once results show (style.css): its message
// says something the page does not say at the top. message: a text or a function writing it.
function setStatus(message, tone = "", hasNote = false, summary = null) {
  const build = typeof message === "function" ? message : () => message;
  statusMessage = { build, summary };
  dom.statusPanel.className = `status-panel${tone ? ` ${tone}` : ""}${hasNote ? " has-note" : ""}`;
  dom.statusPanel.textContent = build();
  dom.statusPanel.setAttribute("role", tone === "error" ? "alert" : "status");
  dom.statusPanel.setAttribute("aria-busy", String(!tone));
  setImportBusy(!tone);
  // Only a success with notes can fold (v3.0.0); every new message starts unfolded, and
  // showImportStatus() folds the import message (v3.4.0, a warning too). The kind
  // of message is marked on #statusNote: style.css keeps successes to the first module, while
  // warnings and errors (the report export's among them) show on every module.
  resetStatusNote();
  dom.statusNote.classList.toggle("can-collapse", tone === "success" && hasNote);
  dom.statusNote.dataset.tone = tone || "loading";
}

// The fold of the import message (v3.0.0) lives on #statusNote, never on #statusPanel: its
// text, classes and role stay as setStatus() wrote them, and a folded message is only moved
// out of sight (style.css), so screen readers still have it.
function resetStatusNote() {
  dom.statusNote.classList.remove("can-collapse", "is-collapsed");
  dom.statusNoteToggle.setAttribute("aria-expanded", "true");
  dom.statusNoteToggle.textContent = L("收起", "Collapse");
}

function foldStatusNote() {
  dom.statusNote.classList.add("can-collapse", "is-collapsed");
  dom.statusNoteToggle.setAttribute("aria-expanded", "false");
  dom.statusNoteToggle.textContent = L("看说明", "Show notes");
}

function toggleStatusNote() {
  const collapse = !dom.statusNote.classList.contains("is-collapsed");
  dom.statusNote.classList.toggle("is-collapsed", collapse);
  dom.statusNoteToggle.setAttribute("aria-expanded", String(!collapse));
  dom.statusNoteToggle.textContent = collapse ? L("看说明", "Show notes") : L("收起", "Collapse");
}

// message: a text or a function writing it (an error built in both languages is written again
// after a language switch).
function showError(message, importId = state.activeImportId) {
  if (!isCurrentImport(importId)) return;
  resetAnalysisState();
  setImportBusy(false);
  const build = typeof message === "function" ? message : () => message;
  statusMessage = { build, summary: null };
  dom.statusPanel.className = "status-panel error";
  dom.statusPanel.textContent = build();
  dom.statusPanel.setAttribute("role", "alert");
  dom.statusPanel.setAttribute("aria-busy", "false");
  dom.statusNote.dataset.tone = "error";
  dom.results.classList.add("hidden");
}
