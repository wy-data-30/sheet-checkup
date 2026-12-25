// 外壳：换文件前的提醒、拖文件、界面语言、侧栏、换工作表的列表。

function setImportBusy(isBusy) {
  document.body.classList.toggle("is-loading", isBusy);
  dom.fileInput.disabled = isBusy;
  dom.loadSample.disabled = isBusy;
  dom.confirmSheetSelection.disabled = isBusy;
  dom.dropZone.setAttribute("aria-busy", String(isBusy));
  syncLanguageSwitches();
  // An import began or ended while the dialog is open: it is closed and the question asked again.
  checkLeaveDialog();
}

// ---- Changes not exported, before another file or leaving the page ----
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
  dom.leaveDialogMessage.textContent = Lpick(EXPORT_STARTED);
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

// Something dragged over the page. Only a file counts: text or a link keeps the browser's own way.
function isFileDrag(event) {
  const data = event.dataTransfer;
  return Boolean(data) && (Array.from(data.types || []).includes("Files") || Boolean(data.files && data.files.length));
}

// A file dragged anywhere over the page. On the home page only the drop area changes (.dragging), and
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

// ---- Interface language ----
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

// script.js reads the Chinese of the page at startup in both languages, before any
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
    // on the page, and the script's text stays (rewriteLanguageTexts() writes that again).
    if (chinese.textNode) {
      const english = currentLanguage === "en" ? I18N_EN[key] : undefined;
      // Keep the white space around the words, so the Chinese comes back byte for byte.
      chinese.textNode.nodeValue = english === undefined
        ? chinese.text
        : chinese.text.replace(chinese.text.trim(), () => english);
    }
    readI18nAttributePairs(element).forEach(([name, attributeKey]) => {
      // Only an attribute that still holds the page's own text (a script may have written its own).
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
  // The analysis on the page, drawn again in the new language.
  rerenderForLanguage();
}

// The one drawing: everything on the page that shows the analysis, from the state, after computeAnalysis() and after a
// language switch. Nothing is analysed again; what a card or the export panel counts is counted when it is first drawn.
// A new part of the page goes in here and nowhere else. The order is a contract: the page scrolls and the menus are
// placed by what is drawn so far.
// numbers: false when no number changed (不用改 of a kind other than the totals): the statistics and the export panel stay.
function drawAnalysis({ numbers = true } = {}) {
  renderCheckup();
  renderAnalysisScope();
  // An open panel still good (a language switch) comes before the table, whose open menu is placed under it. Any other
  // is not closed here, or the page would jump: the drawing of the table closes one made before the change
  // (getOpenDataBatch()), and 改 closes its own when the step is done (applyDataBatch()).
  if (state.dataBatch && isDataBatchCurrent(state.dataBatch)) renderDataBatch();
  renderDataHowTo();
  renderDataArea();
  renderDataJump();
  renderDataRecheck();
  renderSidebar();
  if (!numbers) return;
  redrawStatistics();
  updateExportButtons();
}

// Everything the scripts wrote, written again in the current language from the
// state, nothing computed again: the rows left out, the module, the statistics
// page's choices and the page of the table all stay.
function rerenderForLanguage() {
  // The messages on screen now: a render below may clear one, so they are all written back at the end.
  const messages = new Map(oneOffMessages);
  rewriteOneOffMessages();
  rewriteStatusMessage();
  rewriteLanguageTexts();
  renderHeaderPicker();
  if (!state.rows.length || !state.analysisCompletedAt) return;

  // The bar's words only; no place is taken again.
  if (state.dataJump) state.dataJump.notes = null;
  drawAnalysis();
  // The messages the render functions above cleared or wrote over, back in the new language.
  messages.forEach(({ build, className, tone }, element) => writeOneOffMessage(element, className, build, tone));
}

// Texts of fixed elements written from the state or a past action, kept as functions so a switch writes them again.
const languageTexts = new Map();

function writeLanguageText(element, text) {
  element.textContent = typeof text === "function" ? text() : text;
  if (typeof text === "function") languageTexts.set(element, text);
  else languageTexts.delete(element);
}

function rewriteLanguageTexts() {
  languageTexts.forEach((build, element) => { element.textContent = build(); });
}

// When the module links do not fit beside the brand and
// 导出, the navigation takes a row of its own (body.nav-wrap, style.css) instead of hiding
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

// The switch's confirmation for screen readers (“Switched to English.”), in a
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
  // An open editor's text is kept before the words change.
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
//; the address stays as it was.
function showResultsWorkspace() {
  document.body.classList.add("has-results");
  setImportBusy(false);
  syncSidebarToggle();
  window.requestAnimationFrame(() => showModule("overviewSection", { hash: false }));
}

// The sidebar: the file, its fields (the square before a name changes how the column is read)
// and the current state.
const SIDEBAR_TYPE_MARKS = Object.freeze({ id: Lp("#", "#"), date: Lp("日", "D"), category: Lp("Aa", "Aa"), numeric: Lp("12", "12"), ignore: Lp("–", "–") });

// Field -> the checkup kinds with rows in it, in the cards' order: a kind's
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
  // The first line of the printout, which has neither the sidebar nor the top bar.
  dom.printFileLine.textContent = `${dom.topbarFileName.textContent}${L("\u3000", " · ")}${dom.sidebarFileSize.textContent}`;
  dom.sidebarFieldCount.textContent = formatInteger(state.fields.length);
  const kindsByField = getCheckupKindsByField();
  dom.sidebarSearch.classList.toggle("hidden", state.fields.length <= STATISTICS_MANY_COLUMNS);
  dom.sidebarFieldList.innerHTML = state.profiles.map((profile, column) => {
    const unit = profile.typeKey === "numeric" ? getFieldNumberUnit(profile.field) : "";
    // One coloured dot per kind (H); its aria-label is the kind's name. A field without any has none.
    const kinds = kindsByField.get(profile.field) || [];
    const dots = kinds.length
      ? `<span class="sidebar-dots">${kinds.map((kind) => {
        const name = escapeHtml(Lpick(CHECKUP_KIND_NAMES[kind]));
        return `<span class="sidebar-dot" data-kind="${kind}" role="img" title="${name}" aria-label="${name}"></span>`;
      }).join("")}</span>`
      : "";
    // A removed column is 已去掉: its square changes nothing.
    const dropped = isFieldDropped(profile.field);
    const mark = escapeHtml(Lpick(SIDEBAR_TYPE_MARKS[profile.typeKey]));
    const square = dropped
      ? `<span class="sidebar-type">${mark}</span>`
      : `<button type="button" class="sidebar-type" data-type-column="${column}" aria-haspopup="menu" aria-expanded="false" aria-label="${escapeHtml(formatFieldTypeSquare(profile.field, profile.typeKey))}">${mark}</button>`;
    return `<li class="sidebar-field${profile.typeKey === "ignore" ? " is-ignored" : ""}" title="${escapeHtml(profile.field)}">${square}<button type="button" class="sidebar-field-name" data-name-column="${column}">${escapeHtml(profile.field)}</button>${dropped ? `<span class="sidebar-unit">${escapeHtml(Lpick(DATA_AREA_DROPPED_TAG))}</span>` : ""}${unit ? `<span class="sidebar-unit">${escapeHtml(unit)}</span>` : ""}${dots}</li>`;
  }).join("");
  filterSidebarFields();
  const headerRowNumber = state.headerDetection?.headerRowNumber;
  const showsHeader = Boolean(headerRowNumber) && headerRowNumber !== 1;
  dom.sidebarHeaderRow.classList.toggle("hidden", !showsHeader);
  dom.sidebarHeaderValue.textContent = showsHeader ? L(`第 ${formatInteger(headerRowNumber)} 行`, `row ${formatInteger(headerRowNumber)}`) : "";
  renderSidebarTypes();
  renderFieldTypeNotice();
  renderSidebarTableChanges();
  renderSheetSwitches();
  refreshFieldTypeMenu();
}

// 改动 · N 处, the count of the 数据 module's bar. Drawn with that bar too, so the
// two say the same while changes wait (the rest of the sidebar stays as at the last check).
function renderSidebarTableChanges() {
  const changeCount = state.rows.length ? countTableChanges() : 0;
  dom.sidebarChangesRow.classList.toggle("hidden", changeCount === 0);
  dom.sidebarChangesValue.textContent = changeCount ? formatSidebarTableChanges(changeCount) : "";
}

// ---- 换一个工作表 ----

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
  // A worksheet whose header cannot be read opens the panel that asks for its header rows.
  const run = () => switchExcelSheet(sheetName, place).then((problem) => {
    if (problem) openHeaderPicker(problem.file, { from: "switch", reason: problem.reason, back: { place, sheetName } });
  });
  // switchExcelSheet()'s early returns first; then, with changes not exported, the dialog, and
  // back from it the switch only for the same file still.
  if (!canSwitchExcelSheet(sheetName) || !hasUnexportedChanges()) return run();
  const kept = state.keptExcel;
  const importId = state.activeImportId;
  return askBeforeReplacing().then((goOn) => (goOn && state.keptExcel === kept && state.activeImportId === importId ? run() : undefined));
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
  const focusable = Array.from(dom.appSidebar.querySelectorAll("button, a[href], input")).filter((element) => element.offsetParent !== null);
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
  dom.sidebarSearch.classList.toggle("hidden", expanded || state.fields.length <= STATISTICS_MANY_COLUMNS);
  if (expanded) dom.sidebarSearchEmpty.classList.add("hidden");
  else filterSidebarFields();
}

// 找一列, over the list when there are more than STATISTICS_MANY_COLUMNS columns: the columns whose
// name has the words, whatever the case and the width of the letters.
function filterSidebarFields() {
  const normalize = (text) => String(text).normalize("NFKC").trim().toLowerCase();
  const words = state.fields.length > STATISTICS_MANY_COLUMNS ? normalize(dom.sidebarSearch.value) : "";
  const found = state.fields.map((field) => !words || normalize(field).includes(words));
  Array.from(dom.sidebarFieldList.children || []).forEach((item, column) => item.classList.toggle("hidden", !found[column]));
  const none = state.fields.length > 0 && !found.some(Boolean);
  dom.sidebarSearchEmpty.textContent = none ? Lpick(STATISTICS_LABELS.noFields) : "";
  dom.sidebarSearchEmpty.classList.toggle("hidden", !none);
}

// A column name in the sidebar goes to the column: to its card on the statistics page, elsewhere (or
// without a card: removed or not checked) to the column in the table.
function handleSidebarNameClick(event) {
  const button = event.target.closest?.("button[data-name-column]");
  if (!button) return false;
  const field = state.fields[Number(button.dataset.nameColumn)];
  if (!isSidebarWide()) closeSidebar({ returnFocus: false });
  if (document.body.dataset.module === "statisticsSection" && listStatisticsProfiles().some((profile) => profile.field === field)) return showStatisticsCard(field);
  if (document.body.dataset.module !== "dataSection") showModule("dataSection");
  const head = getDataHeadCell(state.fields.indexOf(field));
  head?.scrollIntoView?.({ block: "nearest", inline: "center", behavior: "instant" });
  head?.focus?.({ preventScroll: true });
  return true;
}
