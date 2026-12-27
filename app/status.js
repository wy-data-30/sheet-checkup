// 一次性的提示和状态栏。

// A one-off message (the outcome of a click) keeps the function that wrote it, so a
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

// The import message from state.importStatus, in the current language: after the import, back
// from 换一个文件 (script.js) and after a language switch.
function buildImportStatus({ sourceDisplayName, warningCount, affectedRows, headerDetection, brokenCount, spaceRows, suspectedTotals, formulaErrors, disguise }) {
  const spaceNote = formatSpaceRowsStatus(spaceRows);
  const notes = [formatDisguiseStatus(disguise), formatHeaderDetectionNote(headerDetection), formatBrokenCharactersStatus(brokenCount), spaceNote, formatSuspectedTotalStatus(suspectedTotals), formatFormulaErrorStatus(formulaErrors)].filter(Boolean);
  // The rows of spaces and nothing else to say: that sentence itself, not behind 看说明.
  if (spaceNote && notes.length === 1 && !warningCount) return { message: spaceNote, tone: "success", hasNote: true, summary: "" };
  const headerNote = notes.join(L("", " "));
  const message = warningCount
    ? L(
      `CSV 已载入，但读取时有 ${formatInteger(warningCount)} 处疑问${affectedRows ? `，涉及 ${formatInteger(affectedRows)} 行` : ""}。请在“数据表”里核对这几行和列数。${headerNote}`,
      `The CSV is loaded, but there ${warningCount === 1 ? "is 1 reading issue" : `are ${formatInteger(warningCount)} reading issues`}${affectedRows ? ` in ${enCount(affectedRows, "row", "rows")}` : ""}. Check those rows and the number of columns in Table.${headerNote ? ` ${headerNote}` : ""}`
    )
    : L(`${sourceDisplayName} 已成功载入，分析结果已生成。${headerNote}`, `${sourceDisplayName} is loaded and the analysis is ready.${headerNote ? ` ${headerNote}` : ""}`);
  return {
    message,
    tone: warningCount ? "warning" : "success",
    hasNote: notes.length > 0,
    // A reading warning is one note more, so N is what “看说明” opens.
    summary: notes.length || warningCount ? formatStatusNoteSummary(sourceDisplayName, notes.length + (warningCount ? 1 : 0)) : ""
  };
}

// again: shown again, back from 换一个文件: the message starts with 读文件时： (R38).
function showImportStatus(status, { again = false } = {}) {
  const { tone, hasNote, summary } = buildImportStatus(status);
  setStatus(() => `${again ? Lpick(IMPORT_STATUS_AGAIN) : ""}${buildImportStatus(status).message}`, tone, hasNote, () => buildImportStatus(status).summary);
  dom.statusNoteSummary.textContent = summary;
  // The import message starts folded to its summary, a warning too; #statusPanel keeps its
  // text, classes and role (a screen reader still reads it).
  if (summary) foldStatusNote();
  else dom.statusNote.classList.remove("can-collapse");
}

// The status bar's message (and the folded summary of an import) as functions,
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
  // Only a success with notes can fold; every new message starts unfolded, and
  // showImportStatus() folds the import message (a warning too). The kind
  // of message is marked on #statusNote: style.css keeps successes to the first module, while
  // warnings and errors (the report export's among them) show on every module.
  resetStatusNote();
  dom.statusNote.classList.toggle("can-collapse", tone === "success" && hasNote);
  dom.statusNote.dataset.tone = tone || "loading";
}

// The fold of the import message lives on #statusNote, never on #statusPanel: its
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
// after a language switch). problem: { reason, file } of a file whose header could not be read; the panel that
// asks for its header rows is opened in place of the error.
function showError(message, importId = state.activeImportId, problem = null) {
  if (!isCurrentImport(importId)) return;
  resetAnalysisState();
  setImportBusy(false);
  if (problem) {
    openHeaderPicker(problem.file, { from: "file", reason: problem.reason });
    return;
  }
  const build = typeof message === "function" ? message : () => message;
  statusMessage = { build, summary: null };
  dom.statusPanel.className = "status-panel error";
  dom.statusPanel.textContent = build();
  dom.statusPanel.setAttribute("role", "alert");
  dom.statusPanel.setAttribute("aria-busy", "false");
  dom.statusNote.dataset.tone = "error";
  dom.results.classList.add("hidden");
}
