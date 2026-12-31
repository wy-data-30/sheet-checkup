// 启动入口（最后加载）：启动自检、页面导航和全部事件绑定。所有加载时立即执行的代码都只放在这里。

// The modules in page order. Declared before the load-time calls below use it.
const MODULE_IDS = ["overviewSection", "dataSection", "statisticsSection"];

ensureDomElementsPresent();

// A cached older index.html can lack elements this script expects. Stop here
// with a refresh notice (inline styles, because style.css may be stale too)
// instead of failing later on the first addEventListener.
// The same notice covers app scripts that did not load: an old cached index.html
// loads only script.js, and a file that failed to load leaves its names
// undeclared. typeof is safe on undeclared names, and dom itself lives in app/state.js.
function ensureDomElementsPresent() {
  const missingScripts = [
    ["parsing.js", typeof toNumber],
    ["header.js", typeof suggestHeaderRows],
    ["checks.js", typeof readCodeColumn],
    ["profiling.js", typeof buildColumnProfile],
    ["format.js", typeof L],
    ["stats.js", typeof buildNumericStats],
    ["quality.js", typeof countDuplicateRows],
    ["app/state.js", typeof resetAnalysisState],
    ["app/shell.js", typeof setImportBusy],
    ["app/header-picker.js", typeof openHeaderPicker],
    ["app/checkup.js", typeof renderCheckup],
    ["app/findings.js", typeof renderCheckupOthers],
    ["app/data-table.js", typeof renderDataArea],
    ["app/data-range.js", typeof extendDataRange],
    ["app/data-batch.js", typeof openDataBatch],
    ["app/data-changes.js", typeof moveDataStep],
    ["app/data-heads.js", typeof chooseDataWhole],
    ["app/data-find.js", typeof openDataFind],
    ["app/data-jump.js", typeof openDataJump],
    ["app/field-types.js", typeof changeFieldType],
    ["app/refresh.js", typeof commitTabularData],
    ["app/statistics-page.js", typeof renderStatistics],
    ["app/status.js", typeof setStatus],
    ["edits.js", typeof applyTableStep],
    ["kept.js", typeof keepPlaces],
    ["rules.js", typeof computeRuleStep],
    ["webpage.js", typeof sniffExcelFile],
    ["importer.js", typeof parseDataFile],
    ["report.js", typeof buildReportData]
  ].filter(([, type]) => type !== "function").map(([file]) => file);
  const missingKeys = missingScripts.length
    ? missingScripts
    : Object.keys(dom).filter((key) => !dom[key]);
  if (!missingKeys.length) return;

  // An English page is hidden until this script has set the language; show it again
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

// The language, before anything is drawn or bound: ?lang= first, then the browser's
// first language. Chinese needs nothing (the page is written in it); the English page has been
// hidden by the inline script in <head> until now.
const INITIAL_LANGUAGE = pickInterfaceLanguage(window.location?.search, readNavigatorLanguages(typeof navigator === "undefined" ? null : navigator));
// The page's own Chinese, read now in both languages: later switches write it back.
rememberStaticLanguage();
if (INITIAL_LANGUAGE !== "zh") setInterfaceLanguage(INITIAL_LANGUAGE);
document.documentElement?.removeAttribute("data-lang-pending");

setupResultNavigation();

setupWorkspaceNavigation();

// The file taken and the input cleared before any wait (the dialog).
dom.fileInput.addEventListener("change", (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (file) importFileWhenAllowed(file);
});

dom.loadSample.addEventListener("click", async () => {
  // Changes not exported are asked about first, in this one listener.
  if (hasUnexportedChanges() && !(await askBeforeReplacing())) return;
  const importId = beginImport();
  // The English interface loads the English sample (the same orders and problems).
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

// The dialog's buttons and keys; a file dragged anywhere while it is open; leaving the page.
dom.leaveDialogExport.addEventListener("click", exportBeforeLeaving);
dom.leaveDialogContinue.addEventListener("click", () => answerLeaveDialog(true));
dom.leaveDialogCancel.addEventListener("click", () => answerLeaveDialog(false));
window.addEventListener("keydown", handleLeaveDialogKeydown, true);
window.addEventListener("dragover", handleDialogFileDrag);
window.addEventListener("drop", handleDialogFileDrag);
// A file can be let go anywhere on the home page, not only on the drop area. After the dialog's own two:
// the drop that opens the dialog must not reach them as a second one (it said 先处理上面的对话框 at once).
["dragenter", "dragover", "dragleave", "drop"].forEach((eventName) => window.addEventListener(eventName, handlePageFileDrag));
window.addEventListener("beforeunload", handleBeforeUnload);

dom.statusNoteToggle.addEventListener("click", toggleStatusNote);

dom.sidebarToggle.addEventListener("click", toggleSidebar);
dom.sidebarClose.addEventListener("click", () => closeSidebar());
dom.sidebarBackdrop.addEventListener("click", () => closeSidebar());
dom.sidebarFieldsToggle.addEventListener("click", toggleSidebarFields);
dom.appSidebar.addEventListener("keydown", handleSidebarKeydown);
if (typeof window.matchMedia === "function") window.matchMedia(SIDEBAR_WIDE_QUERY).addEventListener("change", syncSidebarToggle);

// The export panel under 导出.
dom.exportOpen.addEventListener("click", toggleExportPanel);
dom.exportPanelClose.addEventListener("click", () => closeExportPanel());
dom.exportFormatCsv.addEventListener("change", () => setExportFormat("csv"));
dom.exportFormatXlsx.addEventListener("change", () => setExportFormat("xlsx"));
// The second click of a double click makes no second file (a key's click has the detail 0).
[[dom.exportCleaned, () => exportCleanedTable(state.exportFormat)], [dom.exportEditChanges, exportEditChanges], [dom.exportHtmlReport, exportHtmlReport]].forEach(([button, run]) => {
  button.addEventListener("click", (event) => {
    if (!(event.detail > 1)) run();
  });
});
[dom.exportOpen, dom.exportPanel].forEach((element) => element.addEventListener("keydown", handleExportPanelKeydown));
window.addEventListener("pointerdown", handleExportPanelOutside);
window.addEventListener("pointerup", returnExportFocus);
window.addEventListener("resize", handleExportPanelResize);
// The toast's 撤销 and 已处理's.
dom.checkupToastRemind.addEventListener("click", handleCheckupToastRemind);
dom.checkupToastRead.addEventListener("click", handleCheckupToastRead);
dom.checkupHandled.addEventListener("click", handleCheckupHandledClick);
// The bar's segments and the cards' actions.
dom.checkupBar.addEventListener("click", handleCheckupClick);
dom.checkupCards.addEventListener("click", handleCheckupClick);
// 其他发现 open in place or go to the table; with nothing to fix, a way to the statistics.
dom.checkupOthersList.addEventListener("click", handleCheckupFindingClick);
dom.checkupOpenStats.addEventListener("click", () => showModule("statisticsSection"));

dom.confirmSheetSelection.addEventListener("click", analyzeSelectedExcelSheet);

// 哪几行是表头: the numbers of rows, the rows themselves (a click anywhere on one), the notes at the end, the buttons.
dom.headerPickerCounts.addEventListener("click", handleHeaderPickerCountClick);
dom.headerPickerRows.addEventListener("click", handleHeaderPickerRowClick);
dom.headerPickerMore.addEventListener("click", showMoreHeaderPickerRows);
dom.headerPickerNotes.addEventListener("change", () => changeHeaderChoice({ dropNotes: dom.headerPickerNotes.checked }));
// 改 in the sidebar, and the hint on 数据体检.
dom.sidebarHeaderChange.addEventListener("click", () => reopenHeaderPicker("sidebar"));
dom.headerHintChoose.addEventListener("click", () => reopenHeaderPicker("hint"));
dom.headerHintDismiss.addEventListener("click", dismissHeaderHint);
const headerPickerExits = { toUpload: showUploadPage, toAnalysis: returnToAnalysis };
dom.headerPickerUse.addEventListener("click", () => useHeaderChoice(headerPickerExits));
dom.headerPickerBack.addEventListener("click", () => leaveHeaderPicker(headerPickerExits));

// 换一个工作表: each list's button, its items (one delegated listener) and Escape.
SHEET_SWITCH_PLACES.forEach((place) => {
  const { toggle, panel, list } = sheetSwitchElements(place);
  toggle.addEventListener("click", () => toggleSheetSwitch(place));
  list.addEventListener("click", (event) => handleSheetSwitchClick(event, place));
  [toggle, panel].forEach((element) => element.addEventListener("keydown", (event) => handleSheetSwitchKeydown(event, place)));
});

[dom.languageSwitch, dom.sidebarLanguageSwitch].forEach((button) => button.addEventListener("click", switchInterfaceLanguage));


// The navigation gets its own row when it does not fit (updateNavFit(), app/shell.js).
window.addEventListener("resize", updateNavFit);
// The navigation too: it appears with an import (display: none → flex) without the top bar
// changing its size, so watching the top bar alone misses a page opened narrow.
if (typeof ResizeObserver === "function" && document.querySelector?.(".app-header")) {
  const navFitObserver = new ResizeObserver(updateNavFit);
  navFitObserver.observe(document.querySelector(".app-header"));
  navFitObserver.observe(document.getElementById("moduleNav"));
}

// The printout has every module, the statistics' cards too.
// Waiting changes are checked before anything prints (first, so the cards are the new ones).
window.addEventListener("beforeprint", recheckBeforePrint);
window.addEventListener("beforeprint", drawStatisticsForPrint);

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

// Pressed while a cell is being changed, the change is done and no further step taken.
[dom.dataJumpPrev, dom.dataJumpNext, dom.dataJumpKeep].forEach((button) => button.addEventListener("pointerdown", handleDataJumpStepPointerDown));

dom.dataJumpKeep.addEventListener("click", keepDataJumpPlace);

dom.dataJumpRemind.addEventListener("click", remindDataJumpPlace);

dom.dataJumpPrev.addEventListener("click", () => stepDataJump(-1));

dom.dataJumpNext.addEventListener("click", () => stepDataJump(1));

// A cell selected by a press (before the editor's blur), changed by a double click, by typing
// or an IME's composition on its input, by Enter / F2; Delete / Backspace clears it.
dom.dataTable.addEventListener("mousedown", handleDataTablePointerDown);
// Enter on the table's box; 怎么操作; the table as high as the window has room for.
dom.dataTableWrap.addEventListener("keydown", handleDataTableWrapKeydown);
dom.dataOnlyProblems.addEventListener("click", toggleDataView);
dom.dataViewCollapse.addEventListener("click", collapseFixedDataRows);
dom.dataHowToOpen.addEventListener("click", () => toggleDataHowTo(!isDataHowToOpen()));
dom.dataHowToClose.addEventListener("click", () => toggleDataHowTo(false));
dom.dataHowToBackdrop.addEventListener("click", () => toggleDataHowTo(false));
dom.dataHowTo.addEventListener("keydown", handleDataHowToKeydown);
window.addEventListener("resize", handleDataHowToResize);
if (typeof ResizeObserver === "function") new ResizeObserver(sizeDataTable).observe(dom.dataBars);

dom.dataTable.addEventListener("dblclick", handleDataTableDoubleClick);
dom.dataTable.addEventListener("contextmenu", handleDataTableContextMenu);
window.addEventListener("keydown", handleSaveKey);

// The find bar, and the writings under the cell typed in.
window.addEventListener("keydown", handleDataFindKey);
dom.dataFind.addEventListener("keydown", handleDataFindKeydown);
dom.dataFindText.addEventListener("keydown", handleDataFindTextKeydown);
dom.dataFindText.addEventListener("input", handleDataFindInput);
dom.dataFindText.addEventListener("compositionend", () => lookDataFind({ move: true }));
dom.dataFindPrev.addEventListener("click", () => stepDataFind(-1));
dom.dataFindNext.addEventListener("click", () => stepDataFind(1));
dom.dataFindAll.addEventListener("click", findInWholeTable);
dom.dataFindReplace.addEventListener("click", () => openDataReplaceWith(dom.dataFindText.value));
dom.dataFindClose.addEventListener("click", () => closeDataFind());
dom.dataCellEditor.addEventListener("input", (event) => { if (!event?.isComposing) refreshDataSuggest(); });
dom.dataCellEditor.addEventListener("compositionstart", closeDataSuggest);
dom.dataCellEditor.addEventListener("compositionend", refreshDataSuggest);
// A press in the list leaves the focus in the cell.
dom.dataSuggest.addEventListener("mousedown", (event) => event.preventDefault());
dom.dataSuggest.addEventListener("click", handleDataSuggestClick);
window.addEventListener("scroll", placeDataSuggest, { capture: true, passive: true });
window.addEventListener("resize", placeDataSuggest);

// Whole rows and columns by their numbers and names, the button for them; the line at a name's right side for its width.
window.addEventListener("mousemove", handleDataHeadDragMove);
window.addEventListener("mouseup", stopDataHeadDrag);
dom.dataTable.addEventListener("mousemove", markDataHeadPart);
dom.dataTable.addEventListener("dblclick", handleDataEdgeDoubleClick);
dom.dataRangeWhole.addEventListener("click", applyDataWhole);

// The menu of the cells, cut, the corner square.
dom.dataCellMenuCut.addEventListener("click", cutDataFromMenu);
dom.dataCellMenuCopy.addEventListener("click", () => copyDataFromMenu());
dom.dataCellMenuNames.addEventListener("click", () => copyDataFromMenu({ names: true }));
dom.dataCellMenuPaste.addEventListener("click", pasteDataFromMenu);
dom.dataCellMenuFill.addEventListener("click", fillDataFromMenu);
dom.dataCellMenuClear.addEventListener("click", clearDataFromMenu);
dom.dataCellMenuRows.addEventListener("click", changeDataRowsFromMenu);
dom.dataCellMenu.addEventListener("keydown", handleDataCellMenuKeydown);
// The menu key let go over the menu it opened opens no other.
dom.dataCellMenu.addEventListener("contextmenu", (event) => event.preventDefault());
window.addEventListener("pointerdown", handleDataCellMenuOutside);
window.addEventListener("scroll", handleDataCellMenuScroll, { capture: true, passive: true });
window.addEventListener("resize", () => closeDataCellMenu());
dom.dataCellInput.addEventListener("cut", handleDataCellCut);
dom.dataFillHandle.addEventListener("mousedown", startDataFillDrag);
dom.dataFillHandle.addEventListener("dblclick", fillDataToEnd);
window.addEventListener("mousemove", handleDataFillMove);
window.addEventListener("mouseup", endDataFillDrag);
// Before the selected cell's own Esc.
window.addEventListener("keydown", handleDataFillKey, { capture: true });
dom.dataFillOther.addEventListener("click", swapDataFill);

// A block of cells: the pointer held and moved, its frame as wide and high as the cells, the buttons under the table.
window.addEventListener("mousemove", handleDataRangeDragMove);
window.addEventListener("mouseup", stopDataRangeDrag);
if (typeof ResizeObserver === "function") new ResizeObserver(placeDataRange).observe(dom.dataTable);
dom.dataPager.addEventListener("mousedown", handleDataPagerMouseDown);
dom.dataRangeBar.addEventListener("keydown", handleDataRangeBarKeydown);
dom.dataRangeValue.addEventListener("input", renderDataRangeBar);
dom.dataRangeFill.addEventListener("click", openDataRangeFill);
dom.dataAddRow.addEventListener("click", openDataAddRow);
dom.dataRangeCopy.addEventListener("click", copyDataRange);
dom.dataRangeClear.addEventListener("click", clearDataRange);
dom.dataRangeApply.addEventListener("click", applyDataRangeFill);
dom.dataRangeCancel.addEventListener("click", () => cancelDataRangeFill());
dom.dataRangeUndo.addEventListener("click", () => moveDataStep(-1));
dom.dataRangeYes.addEventListener("click", () => answerDataRange(true));
dom.dataRangeNo.addEventListener("click", () => answerDataRange(false));

dom.dataCellInput.addEventListener("keydown", handleDataCellInputKeydown);

dom.dataCellInput.addEventListener("input", (event) => {
  if (!event.isComposing) takeDataCellInput(dom.dataCellInput.value);
});

dom.dataCellInput.addEventListener("compositionend", () => takeDataCellInput(dom.dataCellInput.value));

// The cells copied in Excel or WPS pasted from the selected cell on, not while an IME composes;
// the cell's own copy.
dom.dataCellInput.addEventListener("compositionstart", () => { state.dataCellComposing = true; });

dom.dataCellInput.addEventListener("compositionend", () => { state.dataCellComposing = false; });

dom.dataCellInput.addEventListener("paste", handleDataCellPaste);

dom.dataCellInput.addEventListener("copy", handleDataCellCopy);
["copy", "cut"].forEach((type) => window.addEventListener(type, handleOtherCopy));

dom.dataCellEditor.addEventListener("keydown", handleDataCellEditorKeydown);

dom.dataCellEditor.addEventListener("input", sizeDataCellEditor);

dom.dataCellEditor.addEventListener("blur", handleDataCellEditorBlur);

dom.dataEditNotice.addEventListener("click", handleDataEditNoticeClick);

dom.dataEditNotice.addEventListener("keydown", handleDataEditNoticeKeydown);

// The 一起改 panel: its ticks and boxes, its row numbers, its buttons; Esc closes it.
dom.dataBatchTable.addEventListener("change", handleDataBatchTableChange);

dom.dataBatchTable.addEventListener("input", handleDataBatchTableInput);

dom.dataBatchTable.addEventListener("click", handleDataBatchTableClick);

dom.dataBatchMore.addEventListener("click", showAllDataBatch);

dom.dataBatchApply.addEventListener("click", () => applyDataBatch());

dom.dataBatchCancel.addEventListener("click", () => closeDataBatch({ focus: true }));

dom.dataBatchAskConfirm.addEventListener("click", () => applyDataBatch({ confirmed: true }));

dom.dataBatchAskCancel.addEventListener("click", cancelDataBatchAsk);

dom.dataBatch.addEventListener("keydown", handleDataBatchKeydown);
// 统一写法… on the first line, the boxes of 查找替换, the first cells a tool changes, the
// tools of a column's menu.
dom.dataStandardize.addEventListener("click", openDataStandardize);

dom.dataReplace.addEventListener("input", handleDataReplaceInput);

dom.dataBatchSamples.addEventListener("click", handleDataBatchTableClick);

dom.dataColumnMenuRename.addEventListener("click", renameDataColumnFromMenu);
dom.dataColumnMenuReplace.addEventListener("click", () => openDataColumnTool("replace"));
dom.dataColumnMenuStandardize.addEventListener("click", () => openDataColumnTool("standardize"));
dom.dataColumnMenuFill.addEventListener("click", () => openDataColumnTool("fillDown"));

// Undo and redo, their keys anywhere in the 数据 module, the list of the
// changes (a line shows its cell; Esc or a press elsewhere closes it).
dom.dataUndo.addEventListener("click", () => moveDataStep(-1, dom.dataUndo));

dom.dataRedo.addEventListener("click", () => moveDataStep(1, dom.dataRedo));

dom.dataSection.addEventListener("keydown", handleDataSectionKeydown);

dom.dataChanges.addEventListener("click", () => toggleDataChangeList());

dom.dataChangeList.addEventListener("click", handleDataChangeListClick);
dom.dataChangeExport.addEventListener("click", exportEditChanges);

dom.dataChangeList.addEventListener("keydown", handleDataChangeListKeydown);

window.addEventListener("pointerdown", handleDataChangeListOutside);

// A row cell's menu by a click, Enter or Space; its item deletes or restores the
// row; Esc or a press elsewhere closes it.
dom.dataTable.addEventListener("click", handleDataLineClick);

dom.dataTable.addEventListener("keydown", handleDataLineKeydown);

dom.dataRowMenuAction.addEventListener("click", applyDataRowMenu);
// 恢复这 N 行, with several rows chosen.
dom.dataRowMenuRestore.addEventListener("click", () => applyDataRowMenu({ restore: true }));

dom.dataRowMenu.addEventListener("keydown", handleDataRowMenuKeydown);

dom.dataTableWrap.addEventListener("scroll", handleDataTableScroll);

window.addEventListener("pointerdown", handleDataRowMenuOutside);

// A column name's menu, as a row cell's; the bar's 去掉这一列.
dom.dataTable.addEventListener("click", handleDataHeadClick);
dom.dataTable.addEventListener("dblclick", handleDataHeadDoubleClick);
dom.dataNameEditor.addEventListener("keydown", handleDataNameKeydown);
dom.dataNameEditor.addEventListener("input", handleDataNameInput);
dom.dataNameEditor.addEventListener("paste", handleDataNamePaste);
dom.dataNameEditor.addEventListener("blur", handleDataNameBlur);

dom.dataTable.addEventListener("keydown", handleDataHeadKeydown);

dom.dataColumnMenuAction.addEventListener("click", applyDataColumnMenu);

dom.dataColumnMenu.addEventListener("keydown", handleDataColumnMenuKeydown);

window.addEventListener("pointerdown", handleDataColumnMenuOutside);

dom.dataJumpDropColumn.addEventListener("click", dropDataJumpColumn);
dom.dataJumpDeleteRow.addEventListener("click", deleteDataJumpRow);
dom.dataJumpExport.addEventListener("click", exportDataJumpRows);

// 重新体检 on the strip.
dom.dataRecheckButton.addEventListener("click", handleDataRecheckClick);

dom.dataJumpBack.addEventListener("click", backFromDataJump);

dom.dataJumpClose.addEventListener("click", closeDataJump);

dom.dataJumpCategory.addEventListener("change", () => selectDataJumpCategory(dom.dataJumpCategory.value));


dom.dataGoToRow.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  goToDataRow();
});

// How a column is read: the squares of the sidebar (and its names), the menu, 改回……, 全部恢复.
dom.sidebarFieldList.addEventListener("click", handleSidebarTypeClick);
dom.sidebarFieldList.addEventListener("click", handleSidebarNameClick);
dom.sidebarSearch.addEventListener("input", filterSidebarFields);
dom.sidebarTypeNotice.addEventListener("click", handleFieldTypeBackClick);
dom.sidebarTypesRestore.addEventListener("click", restoreAutomaticFieldTypes);
[dom.sidebarFieldList, dom.sidebarTypeNotice, dom.sidebarTypesRow, dom.dataEditNotice].forEach((element) => element.addEventListener("mousedown", holdFieldTypePress));
dom.dataColumnMenuType.addEventListener("click", toggleDataColumnType);
dom.fieldTypeItems.addEventListener("click", handleFieldTypeMenuClick);
dom.fieldTypeClose.addEventListener("click", () => closeFieldTypeMenu());
dom.fieldTypeMenu.addEventListener("keydown", handleFieldTypeMenuKeydown);
window.addEventListener("pointerdown", handleFieldTypeMenuOutside);
window.addEventListener("resize", handleFieldTypeMenuResize);
// Anything under the menu scrolled (the sidebar's list, the table): it stays at its place.
window.addEventListener("scroll", placeFieldTypeMenu, { capture: true, passive: true });


// The statistics page: the kinds, the cards, their squares, the way to the checkup.
dom.statisticsSection.addEventListener("click", handleStatisticsClick);

dom.results.addEventListener("mouseover", showTruncatedCellTitle);

updateExportButtons();

// One module at a time. The others get .module-off (visibility: hidden, laid out in
// place, see style.css) and inert, never display: none or .hidden, so every module prints and keeps its
// layout. Switching only shows and hides; only the statistics' cards that waited for their page are counted and
// drawn then.
// quiet: only the classes (resets). hash: false keeps the address (imports).
function showModule(sectionId, { quiet = false, hash = true } = {}) {
  if (!MODULE_IDS.includes(sectionId)) return;
  // Another module keeps an open editor's text.
  finishDataCellEdit();
  closeDataFind({ focus: false });
  // Leaving the 数据 module while changes wait checks them first; this press stays here.
  if (!quiet && document.body.dataset.module === "dataSection" && sectionId !== "dataSection" && !recheckBeforeAction()) return;
  // style.css shows the import message only on the first module.
  document.body.dataset.module = sectionId;
  // The checkup's toast is about the first screen; another module ends it.
  if (sectionId !== "overviewSection") {
    dropCheckupTypeNotice();
    clearCheckupToast();
  }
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
  if (sectionId === "dataSection") sizeDataTable();
  // A narrow navigation scrolls sideways; bring the current link into view.
  document.querySelector?.(`#moduleNav a[href="#${sectionId}"]`)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  if (hash) window.history.replaceState(null, "", `#${sectionId}`);
  window.scrollTo({ top: 0, behavior: "instant" });
  document.getElementById(`${sectionId}Title`).focus({ preventScroll: true });
  if (areStatisticsShown()) drawStaleStatistics();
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
  // 换一个文件, in the sidebar.
  document.querySelectorAll(".nav-new-analysis").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showUploadPage();
    });
  });
  dom.returnToAnalysis.addEventListener("click", returnToAnalysis);
}

// 换一个文件: back to the upload page. The analysis stays in memory until a new import
// begins (beginImport() resets it), so the upload page offers the way back to it; the focus goes
// to that entry, or to the file input when there is nothing to go back to.
function showUploadPage() {
  const canReturn = state.rows.length > 0 && Boolean(state.importStatus) && !state.pendingExcel
    && !document.body.classList.contains("is-loading");
  state.returnModule = document.body.dataset.module || MODULE_IDS[0];
  closeExportPanel({ focus: false });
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
  // Kept as a function, so a language switch writes it again (rewriteLanguageTexts()).
  writeLanguageText(dom.returnToAnalysis, canReturn ? () => formatReturnToAnalysis(sourceDisplayName) : "");
  dom.returnToAnalysis.classList.toggle("hidden", !canReturn);
  // 换一个工作表 comes with the way back (a multi-sheet file only).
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
  // And the upload page's 换一个工作表 goes, its list closed and its message cleared.
  renderSheetSwitches();
  document.body.classList.add("has-results");
  dom.results.classList.remove("hidden");
  // The message is written again from its figures, in the current language; after a
  // change in the 数据 module it says it is about the file as it was read (without one it is the same
  // message, byte for byte).
  showImportStatus(state.importStatus, { again: countTableChanges() > 0 });
  syncSidebarToggle();
  showModule(state.returnModule || MODULE_IDS[0]);
}
