// 启动入口（最后加载）：启动自检、Chart.js 全局样式、页面导航和全部事件绑定。所有加载时立即执行的代码都只放在这里。

// The eight modules in page order (v3.0.0). Declared before the load-time calls below use it.
const MODULE_IDS = ["overviewSection", "dataSection", "qualitySection", "schemaSection", "filterSection", "statisticsSection", "chartsSection", "customSection", "exportSection"];

ensureDomElementsPresent();

// A cached older index.html can lack elements this script expects. Stop here
// with a refresh notice (inline styles, because style.css may be stale too)
// instead of failing later on the first addEventListener.
// The same notice covers app scripts that did not load: an old cached index.html
// loads only script.js, and a file that failed to load leaves its names
// undeclared. typeof is safe on undeclared names, and dom itself lives in app.js.
function ensureDomElementsPresent() {
  const missingScripts = [
    ["parsing.js", typeof toNumber],
    ["profiling.js", typeof buildColumnProfile],
    ["format.js", typeof L],
    ["stats.js", typeof buildNumericStats],
    ["quality.js", typeof countDuplicateRows],
    ["app.js", typeof commitTabularData],
    ["edits.js", typeof applyTableStep],
    ["rules.js", typeof computeRuleStep],
    ["importer.js", typeof parseDataFile],
    ["report.js", typeof buildReportData]
  ].filter(([, type]) => type !== "function").map(([file]) => file);
  const missingKeys = missingScripts.length
    ? missingScripts
    : Object.keys(dom).filter((key) => !dom[key]);
  if (!missingKeys.length) return;

  // v3.2.0: an English page is hidden until this script has set the language; show it again
  // first, so the notice below is not hidden with it. The mark is also the only sign of the
  // language here: format.js (L) may be the file that did not load.
  const english = Boolean(document.documentElement?.hasAttribute?.("data-lang-pending"));
  document.documentElement?.removeAttribute("data-lang-pending");
  const notice = document.createElement("div");
  notice.setAttribute("role", "alert");
  notice.style.cssText = "position:sticky;top:0;z-index:2147483647;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;padding:12px 16px;border-bottom:1px solid #fedf89;background:#fffaeb;color:#b54708;font:600 14px/1.5 system-ui,-apple-system,\"Segoe UI\",\"Microsoft YaHei\",sans-serif;";
  const message = document.createElement("span");
  message.textContent = english ? "The page was updated. Refresh it to continue." : "页面已更新，请刷新后再使用。";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = english ? "Refresh" : "刷新页面";
  button.style.cssText = "padding:6px 14px;border:1px solid #b54708;border-radius:6px;background:#b54708;color:#fff;font:inherit;cursor:pointer;";
  button.addEventListener("click", () => window.location.reload());
  notice.append(message, button);
  document.body.prepend(notice);
  throw new Error(missingScripts.length
    ? `脚本文件缺失，HTML 与脚本版本不一致：${missingKeys.join(", ")}`
    : `页面元素缺失，HTML 与 script.js 版本不一致：${missingKeys.join(", ")}`);
}

// v3.2.0: the language, before anything is drawn or bound: ?lang= first, then the browser's
// first language. Chinese needs nothing (the page is written in it); the English page has been
// hidden by the inline script in <head> until now.
const INITIAL_LANGUAGE = pickInterfaceLanguage(window.location?.search, readNavigatorLanguages(typeof navigator === "undefined" ? null : navigator));
// The page's own Chinese, read now in both languages (commit 9): later switches write it back.
rememberStaticLanguage();
if (INITIAL_LANGUAGE !== "zh") setInterfaceLanguage(INITIAL_LANGUAGE);
document.documentElement?.removeAttribute("data-lang-pending");

if (window.Chart) {
  Chart.defaults.color = CHART_THEME.text;
  Chart.defaults.font.family = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.elements.bar.borderRadius = 6;
  Chart.defaults.elements.bar.borderSkipped = false;
  Chart.defaults.elements.line.borderWidth = 2.25;
  Chart.defaults.elements.point.radius = 0;
  Chart.defaults.elements.point.hoverRadius = 4;
}

setupResultNavigation();

setupWorkspaceNavigation();

// v4.0.0 ⑩: the file taken and the input cleared before any wait (the dialog).
dom.fileInput.addEventListener("change", (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (file) importFileWhenAllowed(file);
});

dom.loadSample.addEventListener("click", async () => {
  // v4.0.0 ⑩: changes not exported are asked about first, in this one listener.
  if (hasUnexportedChanges() && !(await askBeforeReplacing())) return;
  const importId = beginImport();
  // v3.2.0: the English interface loads the English sample (the same orders and problems).
  const sampleName = L("sample-orders.csv", "sample-orders-en.csv");
  try {
    setStatus(L(`正在加载 ${sampleName} ...`, `Loading ${sampleName} ...`));
    const response = await fetch(`examples/${sampleName}`);
    if (!response.ok) throw languageError(Lp("示例数据加载失败", "The sample data could not be loaded"));
    const text = await response.text();
    if (!isCurrentImport(importId)) return;
    parseCsvText(text, sampleName, importId);
  } catch (error) {
    showError(errorMessageBuilder(error), importId);
  }
});

["dragenter", "dragover"].forEach((eventName) => {
  dom.dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dom.dropZone.classList.add("dragging");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dom.dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dom.dropZone.classList.remove("dragging");
  });
});

dom.dropZone.addEventListener("drop", (event) => {
  const file = event.dataTransfer.files[0];
  if (!file) return;
  importFileWhenAllowed(file);
});

// v4.0.0 ⑩: the dialog's buttons and keys; a file dragged anywhere while it is open; leaving the page.
dom.leaveDialogExport.addEventListener("click", exportBeforeLeaving);
dom.leaveDialogContinue.addEventListener("click", () => answerLeaveDialog(true));
dom.leaveDialogCancel.addEventListener("click", () => answerLeaveDialog(false));
window.addEventListener("keydown", handleLeaveDialogKeydown, true);
window.addEventListener("dragover", handleDialogFileDrag);
window.addEventListener("drop", handleDialogFileDrag);
window.addEventListener("beforeunload", handleBeforeUnload);

[
  dom.numericChartField,
  dom.categoryChartField,
  dom.dateChartField,
  dom.dateChartMetric,
  dom.dateChartAggregate
].forEach((control) => control.addEventListener("change", renderCharts));

dom.categoryChartField.addEventListener("change", renderCategoryInsight);

dom.dateChartField.addEventListener("change", renderTrendInsight);

dom.v2AnalyzeButton.addEventListener("click", renderV2Analysis);

dom.globalClearFilters.addEventListener("click", clearAllFilters);

// The other three 清除筛选 by the module titles carry no id (v3.0.0).
document.querySelectorAll(".filter-scope-clear").forEach((button) => button.addEventListener("click", clearAllFilters));

dom.statusNoteToggle.addEventListener("click", toggleStatusNote);

dom.sidebarToggle.addEventListener("click", toggleSidebar);
dom.sidebarClose.addEventListener("click", () => closeSidebar());
dom.sidebarBackdrop.addEventListener("click", () => closeSidebar());
dom.sidebarFieldsToggle.addEventListener("click", toggleSidebarFields);
dom.appSidebar.addEventListener("keydown", handleSidebarKeydown);
if (typeof window.matchMedia === "function") window.matchMedia(SIDEBAR_WIDE_QUERY).addEventListener("change", syncSidebarToggle);

dom.exportFilteredCsv.addEventListener("click", () => exportProcessedCsv("filtered"));
// v4.1.0 ⑧: the export page: the cleaned table's format, 下载… of each file, the box under it.
dom.exportFormatCsv.addEventListener("change", () => setExportFormat("csv"));
dom.exportFormatXlsx.addEventListener("change", () => setExportFormat("xlsx"));
dom.exportCleaned.addEventListener("click", () => openExportConfirm("cleaned"));
dom.exportEditChanges.addEventListener("click", () => openExportConfirm("changes"));
dom.exportHtmlReport.addEventListener("click", () => openExportConfirm("report"));
dom.exportConfirmDownload.addEventListener("click", confirmExport);
dom.exportConfirmCancel.addEventListener("click", () => closeExportConfirm());
dom.exportFiles.addEventListener("keydown", handleExportConfirmKeydown);
dom.exportConfirm.addEventListener("focusout", handleExportConfirmFocusOut);
window.addEventListener("pointerdown", handleExportConfirmOutside);
window.addEventListener("resize", placeExportConfirm);
// v3.4.0: the checkup's 导出体检报告 is the same HTML report, with the same gate (exportHtmlReport());
// commit 6: a refusal for drafts is written on the first screen (exportCheckupReport()).
dom.checkupExportReport.addEventListener("click", exportCheckupReport);
// v3.4.0 commit 6: the toast's 撤销 and 已处理's.
dom.checkupToastUndo.addEventListener("click", undoCheckupToast);
dom.checkupHandled.addEventListener("click", handleCheckupHandledClick);
// v3.4.0 commit 4: the bar's segments and the cards' actions.
dom.checkupBar.addEventListener("click", handleCheckupClick);
dom.checkupCards.addEventListener("click", handleCheckupClick);
// v3.4.0 commit 5: 其他发现 go to the quality page; with nothing to fix, two ways to the analysis (R21).
dom.checkupOthersList.addEventListener("click", handleCheckupFindingClick);
dom.checkupOpenStats.addEventListener("click", () => showModule("statisticsSection"));
dom.checkupOpenCharts.addEventListener("click", () => showModule("chartsSection"));

dom.confirmSheetSelection.addEventListener("click", analyzeSelectedExcelSheet);

// v3.2.1 换一个工作表: each list's button, its items (one delegated listener) and Escape.
SHEET_SWITCH_PLACES.forEach((place) => {
  const { toggle, panel, list } = sheetSwitchElements(place);
  toggle.addEventListener("click", () => toggleSheetSwitch(place));
  list.addEventListener("click", (event) => handleSheetSwitchClick(event, place));
  [toggle, panel].forEach((element) => element.addEventListener("keydown", (event) => handleSheetSwitchKeydown(event, place)));
});

[dom.languageSwitch, dom.sidebarLanguageSwitch].forEach((button) => button.addEventListener("click", switchInterfaceLanguage));


// v3.2.0 commit 9: the navigation gets its own row when it does not fit (updateNavFit(), app.js).
window.addEventListener("resize", updateNavFit);
// The navigation too: it appears with an import (display: none → flex) without the top bar
// changing its size, so watching the top bar alone misses a page opened narrow.
if (typeof ResizeObserver === "function" && document.querySelector?.(".app-header")) {
  const navFitObserver = new ResizeObserver(updateNavFit);
  navFitObserver.observe(document.querySelector(".app-header"));
  navFitObserver.observe(document.getElementById("moduleNav"));
}

// v3.5.1: the printout has every module, the charts too.
// v4.0.0 ⑦: waiting changes are checked before anything prints (first, so the charts are the new ones).
window.addEventListener("beforeprint", recheckBeforePrint);
window.addEventListener("beforeprint", drawChartsForPrint);

// The switches are disabled while a worksheet waits to be chosen: follow the list's panel.
if (typeof MutationObserver === "function") {
  new MutationObserver(syncLanguageSwitches).observe(dom.sheetSelectionPanel, { attributes: true, attributeFilter: ["class"] });
}

dom.excelSheetSelect.addEventListener("change", () => {
  writeOneOffMessage(dom.sheetSelectionMessage, "sheet-selection-message", "");
});

dom.dataFirstPage.addEventListener("click", () => goToDataPage("first"));

dom.dataPrevPage.addEventListener("click", () => goToDataPage("prev"));

dom.dataNextPage.addEventListener("click", () => goToDataPage("next"));

dom.dataLastPage.addEventListener("click", () => goToDataPage("last"));

dom.dataGoToButton.addEventListener("click", goToDataRow);

// v4.0.0 ③ (R31): pressed while a cell is being changed, the change is done and no further step taken.
[dom.dataJumpPrev, dom.dataJumpNext].forEach((button) => button.addEventListener("pointerdown", handleDataJumpStepPointerDown));

dom.dataJumpPrev.addEventListener("click", () => stepDataJump(-1));

dom.dataJumpNext.addEventListener("click", () => stepDataJump(1));

// v4.0.0 ③: a cell selected by a press (before the editor's blur), changed by a double click, by typing
// or an IME's composition on its input (R27), by Enter / F2; Delete / Backspace clears it.
dom.dataTable.addEventListener("mousedown", handleDataTablePointerDown);

dom.dataTable.addEventListener("dblclick", handleDataTableDoubleClick);

dom.dataCellInput.addEventListener("keydown", handleDataCellInputKeydown);

dom.dataCellInput.addEventListener("input", (event) => {
  if (!event.isComposing) takeDataCellInput(dom.dataCellInput.value);
});

dom.dataCellInput.addEventListener("compositionend", () => takeDataCellInput(dom.dataCellInput.value));

// v4.1.0 ⑦ (spec 4): the cells copied in Excel or WPS pasted from the selected cell on, not while an IME composes;
// the cell's own copy.
dom.dataCellInput.addEventListener("compositionstart", () => { state.dataCellComposing = true; });

dom.dataCellInput.addEventListener("compositionend", () => { state.dataCellComposing = false; });

dom.dataCellInput.addEventListener("paste", handleDataCellPaste);

dom.dataCellInput.addEventListener("copy", handleDataCellCopy);

dom.dataCellEditor.addEventListener("keydown", handleDataCellEditorKeydown);

dom.dataCellEditor.addEventListener("input", sizeDataCellEditor);

dom.dataCellEditor.addEventListener("blur", handleDataCellEditorBlur);

dom.dataEditNotice.addEventListener("click", handleDataEditNoticeClick);

dom.dataEditNotice.addEventListener("keydown", handleDataEditNoticeKeydown);

// v4.1.0 ③ (spec 2.1): the 一起改 panel: its ticks and boxes, its row numbers, its buttons; Esc closes it.
dom.dataBatchTable.addEventListener("change", handleDataBatchTableChange);

dom.dataBatchTable.addEventListener("input", handleDataBatchTableInput);

dom.dataBatchTable.addEventListener("click", handleDataBatchTableClick);

dom.dataBatchMore.addEventListener("click", showAllDataBatch);

dom.dataBatchApply.addEventListener("click", () => applyDataBatch());

dom.dataBatchCancel.addEventListener("click", () => closeDataBatch({ focus: true }));

dom.dataBatchAskConfirm.addEventListener("click", () => applyDataBatch({ confirmed: true }));

dom.dataBatchAskCancel.addEventListener("click", cancelDataBatchAsk);

dom.dataBatch.addEventListener("keydown", handleDataBatchKeydown);
// v4.1.0 ⑥ (spec 2.5, 3, 5): 统一写法… on the first line, the boxes of 查找替换, the first cells a tool changes, the
// tools of a column's menu.
dom.dataStandardize.addEventListener("click", openDataStandardize);

dom.dataReplace.addEventListener("input", handleDataReplaceInput);

dom.dataBatchSamples.addEventListener("click", handleDataBatchTableClick);

dom.dataColumnMenuReplace.addEventListener("click", () => openDataColumnTool("replace"));
dom.dataColumnMenuStandardize.addEventListener("click", () => openDataColumnTool("standardize"));
dom.dataColumnMenuFill.addEventListener("click", () => openDataColumnTool("fillDown"));

// v4.0.0 ④ (spec 5.1, R41, R44): undo and redo, their keys anywhere in the 数据 module, the list of the
// changes (a line shows its cell; Esc or a press elsewhere closes it).
dom.dataUndo.addEventListener("click", () => moveDataStep(-1, dom.dataUndo));

dom.dataRedo.addEventListener("click", () => moveDataStep(1, dom.dataRedo));

dom.dataSection.addEventListener("keydown", handleDataSectionKeydown);

dom.dataChanges.addEventListener("click", () => toggleDataChangeList());

dom.dataChangeList.addEventListener("click", handleDataChangeListClick);
dom.dataExportCleaned.addEventListener("click", openCleanedExport);
dom.dataChangeExport.addEventListener("click", () => exportEditChanges());

dom.dataChangeList.addEventListener("keydown", handleDataChangeListKeydown);

window.addEventListener("pointerdown", handleDataChangeListOutside);

// v4.0.0 ⑤ (spec 5.1): a row cell's menu by a click, Enter or Space; its item deletes or restores the
// row; Esc or a press elsewhere closes it.
dom.dataTable.addEventListener("click", handleDataLineClick);

dom.dataTable.addEventListener("keydown", handleDataLineKeydown);

dom.dataRowMenuAction.addEventListener("click", applyDataRowMenu);
// v4.1.0 ⑤: 恢复这 N 行, with several rows chosen.
dom.dataRowMenuRestore.addEventListener("click", () => applyDataRowMenu({ restore: true }));

dom.dataRowMenu.addEventListener("keydown", handleDataRowMenuKeydown);

dom.dataTableWrap.addEventListener("scroll", handleDataTableScroll);

window.addEventListener("pointerdown", handleDataRowMenuOutside);

// v4.0.0 ⑥ (spec 5.1): a column name's menu, as a row cell's; the bar's 去掉这一列.
dom.dataTable.addEventListener("click", handleDataHeadClick);

dom.dataTable.addEventListener("keydown", handleDataHeadKeydown);

dom.dataColumnMenuAction.addEventListener("click", applyDataColumnMenu);

dom.dataColumnMenu.addEventListener("keydown", handleDataColumnMenuKeydown);

window.addEventListener("pointerdown", handleDataColumnMenuOutside);

dom.dataJumpDropColumn.addEventListener("click", dropDataJumpColumn);
dom.dataJumpDeleteRow.addEventListener("click", deleteDataJumpRow);

// v4.0.0 ⑦: 重新体检 on the strip.
dom.dataRecheckButton.addEventListener("click", handleDataRecheckClick);

dom.dataJumpBack.addEventListener("click", backFromDataJump);

dom.dataJumpClose.addEventListener("click", closeDataJump);

dom.dataJumpCategory.addEventListener("change", () => selectDataJumpCategory(dom.dataJumpCategory.value));

dom.dataJumpExclusion.addEventListener("click", handleDataJumpExclusionClick);

dom.dataGoToRow.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  goToDataRow();
});

dom.schemaTable.addEventListener("change", (event) => {
  const select = event.target.closest("select[data-field-type]");
  if (!select) return;
  stageFieldTypeChange(select.dataset.fieldType, select.value);
});

dom.applyFieldConfig.addEventListener("click", applyFieldConfiguration);

dom.schemaSearch.addEventListener("input", handleSchemaSearch);

dom.schemaKinds.addEventListener("click", handleSchemaKindClick);

dom.restoreAutoFieldTypes.addEventListener("click", restoreAutomaticFieldTypes);

dom.placeholderDetails.addEventListener("click", handlePlaceholderClick);

dom.qualitySection.addEventListener("click", handleProblemViewClick);

dom.qualitySection.addEventListener("click", handleExclusionClick);

[dom.statisticsContainsNote, dom.chartsContainsNote, dom.customContainsNote].forEach((note) => note.addEventListener("click", handleAnalysisNoteClick));

dom.qualitySection.addEventListener("click", toggleSectionNote);

// The notes with a 展开 button (more than one sentence) show their first line until opened.
document.querySelectorAll(".note-toggle").forEach((button) => button.previousElementSibling.classList.add("is-clamped"));

dom.results.addEventListener("mouseover", showTruncatedCellTitle);

dom.problemRowsCategory.addEventListener("change", () => selectProblemCategory(dom.problemRowsCategory.value));

dom.problemRowsTable.addEventListener("click", handleProblemRowClick);

dom.problemRowsClose.addEventListener("click", closeProblemView);

dom.problemRowsExport.addEventListener("click", exportProblemRows);

dom.problemRowsFirstPage.addEventListener("click", () => goToProblemRowsPage("first"));

dom.problemRowsPrevPage.addEventListener("click", () => goToProblemRowsPage("prev"));

dom.problemRowsNextPage.addEventListener("click", () => goToProblemRowsPage("next"));

dom.problemRowsLastPage.addEventListener("click", () => goToProblemRowsPage("last"));

dom.categoryFilterField.addEventListener("change", updateCategoryFilterField);

dom.categoryFilterSearch.addEventListener("input", renderCategoryFilterValues);

dom.categoryFilterValues.addEventListener("change", updateCategoryFilterDraftSelection);

dom.selectAllCategoryValues.addEventListener("click", () => setAllCategoryFilterValues(true));

dom.clearCategoryValues.addEventListener("click", () => setAllCategoryFilterValues(false));

dom.numericFilterField.addEventListener("change", updateNumericFilterField);

dom.dateFilterField.addEventListener("change", updateDateFilterField);

dom.applyFilters.addEventListener("click", applyFilters);

dom.clearAllFilters.addEventListener("click", clearAllFilters);

updateExportButtons();

[dom.v2MetricField, dom.v2GroupField, dom.v2DateField].forEach((control) => {
  control.addEventListener("change", () => {
    if (state.rows.length) {
      writeOneOffMessage(dom.v2FieldPrompt, "analysis-prompt", () => L("字段已更新，点击“生成自定义分析”生成新的结果。", "The columns changed; click “Create breakdown” for new results."));
    }
  });
});

// v3.0.0: one module at a time. The others get .module-off (visibility: hidden, laid out in
// place, see style.css) and inert, never display: none or .hidden: a chart drawn while its
// module is hidden must keep its size, and captureCurrentChartImages() skips anything inside
// .hidden. Switching only shows and hides; it recalculates nothing, and draws only the charts that
// waited for their module (v3.5.1).
// quiet: only the classes (resets). hash: false keeps the address (imports).
function showModule(sectionId, { quiet = false, hash = true } = {}) {
  if (!MODULE_IDS.includes(sectionId)) return;
  // v4.0.0 ③: another module keeps an open editor's text.
  finishDataCellEdit();
  // ⑦ (R33 ③④): leaving the 数据 module while changes wait checks them first; this press stays here.
  if (!quiet && document.body.dataset.module === "dataSection" && sectionId !== "dataSection" && !recheckBeforeAction()) return;
  // style.css shows the import message only on the first module.
  document.body.dataset.module = sectionId;
  // v3.4.0 commit 6: the checkup's toast is about the first screen; another module ends it.
  if (sectionId !== "overviewSection") clearCheckupToast();
  MODULE_IDS.forEach((id) => {
    const section = document.getElementById(id);
    const isActive = id === sectionId;
    section.classList.toggle("module-off", !isActive);
    section.inert = !isActive;
  });
  document.querySelectorAll("#moduleNav a").forEach((link) => {
    const isActive = link.getAttribute("href") === `#${sectionId}`;
    link.classList.toggle("active", isActive);
    if (isActive) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (quiet) return;
  // A narrow navigation scrolls sideways; bring the current link into view.
  document.querySelector?.(`#moduleNav a[href="#${sectionId}"]`)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  if (hash) window.history.replaceState(null, "", `#${sectionId}`);
  window.scrollTo({ top: 0, behavior: "instant" });
  document.getElementById(`${sectionId}Title`).focus({ preventScroll: true });
  if (areChartsShown()) drawStaleCharts();
}

function setupResultNavigation() {
  document.querySelectorAll("#moduleNav a").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showModule(link.getAttribute("href").slice(1));
    });
  });
  showModule(MODULE_IDS[0], { quiet: true });
}

function setupWorkspaceNavigation() {
  // 换一个文件: the top bar's, and the copy in the phone sidebar.
  document.querySelectorAll(".nav-new-analysis").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showUploadPage();
    });
  });
  dom.returnToAnalysis.addEventListener("click", returnToAnalysis);
}

// 换一个文件 (v3.0.0): back to the upload page. The analysis stays in memory until a new import
// begins (beginImport() resets it), so the upload page offers the way back to it; the focus goes
// to that entry, or to the file input when there is nothing to go back to.
function showUploadPage() {
  const canReturn = state.rows.length > 0 && Boolean(state.importStatus) && !state.pendingExcel
    && !document.body.classList.contains("is-loading");
  state.returnModule = document.body.dataset.module || MODULE_IDS[0];
  if (!isSidebarWide()) document.body.classList.remove("sidebar-open");
  syncSidebarToggle();
  document.body.classList.remove("has-results");
  dom.results.classList.add("hidden");
  dom.statusPanel.className = "status-panel hidden";
  clearStatusMessage();
  dom.statusPanel.removeAttribute("aria-busy");
  resetStatusNote();
  setImportBusy(false);
  const sourceDisplayName = state.sourceSheetName ? `${state.sourceFileName} · ${state.sourceSheetName}` : state.sourceFileName;
  // v3.2.1 (R8): kept as a function, so a language switch writes it again (rewriteLanguageTexts()).
  writeLanguageText(dom.returnToAnalysis, canReturn ? () => formatReturnToAnalysis(sourceDisplayName) : "");
  dom.returnToAnalysis.classList.toggle("hidden", !canReturn);
  // v3.2.1: 换一个工作表 comes with the way back (a multi-sheet file only).
  renderSheetSwitches();
  window.scrollTo({ top: 0, behavior: "instant" });
  if (canReturn) dom.returnToAnalysis.focus();
  else dom.fileInput.focus();
}

// Back to the analysis 换一个文件 left: the same module and the import's message, shown again
// as they were; nothing is recalculated or redrawn.
function returnToAnalysis() {
  if (!state.rows.length || !state.importStatus) return;
  dom.returnToAnalysis.classList.add("hidden");
  writeLanguageText(dom.returnToAnalysis, "");
  // v3.2.1: and the upload page's 换一个工作表 goes, its list closed and its message cleared.
  renderSheetSwitches();
  document.body.classList.add("has-results");
  dom.results.classList.remove("hidden");
  // v3.2.0: the message is written again from its figures, in the current language; ⑨ (R38): after a
  // change in the 数据 module it says it is about the file as it was read (without one it is the same
  // message, byte for byte).
  showImportStatus(state.importStatus, { again: countTableChanges() > 0 });
  syncSidebarToggle();
  showModule(state.returnModule || MODULE_IDS[0]);
}
