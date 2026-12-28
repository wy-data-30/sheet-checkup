// 选表头的面板（v4.5.0）：打不开的表、侧栏的“改”、体检页的提醒、换到一张打不开的工作表，都在这里选哪几行是表头。

// The rows listed: this many at first and with each 再看, never more than the last one; and the columns.
const HEADER_PICKER_ROWS = 15;
const HEADER_PICKER_MIN_ROWS = 10;
const HEADER_PICKER_MAX_ROWS = 50;
const HEADER_PICKER_COLUMNS = 30;
const HEADER_PICKER_PREVIEW_ROWS = 3;

// Opens the panel for a file read by readHeaderFile(). from: "file" (the file could not be opened), "switch"
// (another worksheet could not), "sidebar" or "hint". reason: why, see formatHeaderPickerReason(). choice: the
// rows chosen first, the suggested ones without it. back: { place, sheetName }, where 取消 puts the focus.
function openHeaderPicker(file, { from, reason = null, choice = null, back = null }) {
  const suggested = suggestHeaderRows(file.rows, file.merges);
  const { start, count, dropNotes } = { dropNotes: true, ...suggested, ...choice };
  // A header far down (a sheet that begins with many blank rows): listed from a few rows above it.
  const firstRow = start + count > HEADER_PICKER_MAX_ROWS ? Math.max(0, start - 3) : 0;
  state.pendingHeader = {
    file,
    from,
    reason,
    back,
    first: { start, count },
    start,
    count,
    dropNotes,
    firstRow,
    listed: Math.max(Math.min(HEADER_PICKER_ROWS, Math.max(HEADER_PICKER_MIN_ROWS, start - firstRow + count + 4)), start - firstRow + count)
  };
  showHeaderPickerPage();
  renderHeaderPicker();
  window.scrollTo({ top: 0, behavior: "instant" });
  dom.headerPickerTitle.focus({ preventScroll: true });
}

// The upload page with the panel in the place of the drop area and the sample rows. The analysis
// stays in memory (as after 换一个文件), so 取消 can go back to it.
function showHeaderPickerPage() {
  closeExportPanel({ focus: false });
  if (!isSidebarWide()) document.body.classList.remove("sidebar-open");
  if (document.body.classList.contains("has-results")) state.returnModule = document.body.dataset.module || "overviewSection";
  document.body.classList.remove("has-results");
  document.body.classList.add("choosing-header");
  syncSidebarToggle();
  dom.results.classList.add("hidden");
  dom.statusPanel.className = "status-panel hidden";
  clearStatusMessage();
  resetStatusNote();
  dom.headerPicker.classList.remove("hidden");
}

// Puts the panel away; what shows next is the caller's.
function closeHeaderPicker() {
  state.pendingHeader = null;
  document.body.classList.remove("choosing-header");
  dom.headerPicker.classList.add("hidden");
  writeOneOffMessage(dom.headerPickerMessage, "header-picker-message", "");
}

function readHeaderPickerChoice({ start, count, dropNotes }) {
  return { start, count, dropNotes };
}

// The panel from state.pendingHeader. The sentences are written here, in the current language; the focus stays on
// the button that was pressed.
function renderHeaderPicker() {
  const pending = state.pendingHeader;
  if (!pending) return;
  const { file, from, start, count } = pending;
  const plan = planHeaderRows(file, readHeaderPickerChoice(pending));
  const rowsLeft = file.rows.length - start;
  dom.headerPickerWhy.textContent = formatHeaderPickerWhy(pending);
  dom.headerPickerHow.textContent = count
    ? L("点一行，从它开始算表头。", "Click a row to start the header there.")
    : L("点一行，数据从它开始。", "Click a row to start the data there.");
  drawKeepingFocus(dom.headerPickerCounts, [1, 2, 3, 4, 0].map((number) => (
    `<button type="button" data-header-count="${number}" aria-pressed="${number === count}"${number > rowsLeft ? " disabled" : ""}>${escapeHtml(number ? L(`${number} 行`, enCount(number, "row", "rows")) : L("没有表头", "No header"))}</button>`
  )).join(""));
  const width = Math.max(1, plan.names.length);
  const columns = Array.from({ length: Math.min(HEADER_PICKER_COLUMNS, width) }, (_, column) => column);
  const end = Math.min(file.rows.length, pending.firstRow + pending.listed);
  drawKeepingFocus(dom.headerPickerRows, buildHeaderPickerRows(pending, columns, end));
  const canShowMore = end < Math.min(file.rows.length, pending.firstRow + HEADER_PICKER_MAX_ROWS);
  dom.headerPickerMore.classList.toggle("hidden", !canShowMore);
  writeHeaderPickerLine(dom.headerPickerColumns, formatHeaderPickerColumns(width - columns.length));
  dom.headerPickerNotesLine.classList.toggle("hidden", !plan.notes.length);
  dom.headerPickerNotes.checked = pending.dropNotes;
  dom.headerPickerNotesText.textContent = plan.notes.length ? formatHeaderPickerNotes(file, plan.notes) : "";
  const named = plan.names.flatMap((name, column) => (name ? [column] : []));
  dom.headerPickerPreview.innerHTML = buildHeaderPickerPreview(file, plan, named.slice(0, HEADER_PICKER_COLUMNS));
  writeHeaderPickerLine(dom.headerPickerNames, [
    plan.unnamedColumns.size ? L("没有名字的列先叫“列 1”这样的名字。", "Columns without a name are called “Column 1” and so on.") : "",
    hasRepeatedHeaderNames(file, plan) ? L("同名的列后面加了 (2)。", "Columns with the same name have (2) added.") : ""
  ].filter(Boolean).join(L("", " ")));
  writeHeaderPickerLine(dom.headerPickerLoss, from === "file" ? "" : L(
    "换表头会重新读一遍这份文件，现在的改动、“不用改”和改过的类型都不会保留。",
    "Changing the header reads this file again: your changes, what you kept as is and the column types you changed are not kept."
  ));
  const range = formatHeaderRowRange(file.rowNumbers[start], file.rowNumbers[start + Math.max(1, count) - 1]);
  dom.headerPickerUse.textContent = count
    ? L(`用${range}作表头`, `Use ${range} as the header`)
    : L("没有表头，直接打开", "No header, open it as it is");
  dom.headerPickerBack.textContent = from === "file"
    ? (file.workbook ? L("选别的工作表", "Choose another worksheet") : L("换一个文件", "Change file"))
    : L("取消", "Cancel");
}

function writeHeaderPickerLine(element, text) {
  element.textContent = text;
  element.classList.toggle("hidden", !text);
}

// innerHTML drops the focus with the button that had it: given to the new button in its place.
function drawKeepingFocus(element, html) {
  const active = document.activeElement;
  const buttons = active && element.contains?.(active) ? Array.from(element.querySelectorAll("button")) : [];
  const at = buttons.indexOf(active);
  element.innerHTML = html;
  if (at >= 0) element.querySelectorAll("button")[at]?.focus({ preventScroll: true });
}

function formatHeaderPickerColumns(more) {
  return more > 0
    ? L(`还有 ${more} 列没有列出来。`, `${enCount(more, "more column is", "more columns are")} not listed.`)
    : "";
}

// Why the panel is here, and what is chosen already.
function formatHeaderPickerWhy({ file, reason, from, first }) {
  const rangeOf = (start, count) => formatHeaderRowRange(file.rowNumbers[start], file.rowNumbers[start + count - 1]);
  if (from === "sidebar") {
    return first.count
      ? L(`现在用的是${rangeOf(first.start, first.count)}。`, `${capitalizeFirst(rangeOf(first.start, first.count))} ${first.count === 1 ? "is" : "are"} used now.`)
      : L("现在没有用表头。", "No header is used now.");
  }
  const chosen = first.count
    ? L(
      `已经先选了${rangeOf(first.start, first.count)}，不对就改。`,
      first.count === 1
        ? `${capitalizeFirst(rangeOf(first.start, first.count))} is selected for you; change it if it is wrong.`
        : `${capitalizeFirst(rangeOf(first.start, first.count))} are selected for you; change them if they are wrong.`
    )
    : L("已经先选了“没有表头”，不对就改。", "“No header” is selected for you; change it if it is wrong.");
  return `${formatHeaderPickerReason(reason)}${L("", " ")}${chosen}`;
}

// reason: { code, column (from 1), field, row } of the check that failed, or the hint ({ code, row, names }).
function formatHeaderPickerReason(reason) {
  const { code, column, field, row, names } = reason;
  if (code === "data") {
    return L(
      `第 ${row} 行的${quoteHeaderNames(names, 3)}和下面的数据是一类东西，像是没有表头。`,
      `${quoteHeaderNames(names, 3)} in row ${row} ${names.length === 1 ? "looks" : "look"} like the data below ${names.length === 1 ? "it" : "them"}; the table may have no header.`
    );
  }
  if (code === "below") return L(`第 ${row} 行写的像是列名。`, `Row ${row} looks like column names.`);
  if (code === "missingHeader") return L(`第 ${column} 列没有名字。`, `Column ${column} has no name.`);
  if (code === "duplicateHeader") return L(`不止一列叫「${field}」。`, `More than one column is named “${field}”.`);
  if (code === "nonTextHeader") return L(`第 ${column} 列的名字不是文字。`, `The name of column ${column} is not text.`);
  return row
    ? L(`第 ${row} 行比表头多出几格。`, `Row ${row} has more cells than the header.`)
    : L("有一行比表头多出几格。", "A row has more cells than the header.");
}

// 「001」「8200」等; “001”, “8200” and more; “001” and “8200”.
function quoteHeaderNames(names, limit) {
  const shown = names.slice(0, limit);
  const more = names.length > limit;
  const quoted = shown.map((name) => `“${name}”`);
  return L(
    `${shown.map((name) => `「${name}」`).join("")}${more ? "等" : ""}`,
    more || quoted.length < 2 ? `${quoted.join(", ")}${more ? " and more" : ""}` : `${quoted.slice(0, -1).join(", ")} and ${quoted.at(-1)}`
  );
}

// 最后 1 行是说明，不读进来：第 51 行「注：…」.
const HEADER_PICKER_NOTE_LENGTH = 30;
function formatHeaderPickerNotes(file, notes) {
  const characters = [...notes[0].row.filter((value) => !isMissing(value)).map(displayValue).join(" ")];
  const text = characters.length > HEADER_PICKER_NOTE_LENGTH ? `${characters.slice(0, HEADER_PICKER_NOTE_LENGTH).join("")}……` : characters.join("");
  const row = file.rowNumbers[notes[0].index];
  return L(
    `最后 ${notes.length} 行是说明，不读进来：第 ${row} 行「${text}」${notes.length > 1 ? "等" : ""}`,
    `${notes.length === 1 ? "The last row is a note; leave it out" : `The last ${notes.length} rows are notes; leave them out`}: row ${row} “${text}”${notes.length > 1 ? " and more" : ""}`
  );
}

// Whether a (2) was added to a name: one that no header cell of its column wrote.
function hasRepeatedHeaderNames(file, { names, start, dataStart }) {
  const known = new Set(names);
  return names.some((name, column) => {
    const suffix = name.match(/ \(\d+\)$/)?.[0];
    return Boolean(suffix) && known.has(name.slice(0, -suffix.length))
      && !file.rows.slice(start, dataStart).some((row) => headerCellText(row[column]).endsWith(suffix));
  });
}

// A cell as text; a formula error by its own text.
function readHeaderPickerCell(file, index, column) {
  return headerCellText(file.rows[index][column]) || file.readCellError?.(index, column) || "";
}

function buildHeaderPickerCell(text) {
  return `<td${text ? ` title="${escapeHtml(text)}"` : ""}>${escapeHtml(text)}</td>`;
}

// The first rows of the file: the header rows marked, the rows above them grey, a row alone with one cell over the
// whole width. A click anywhere on a row takes it; its number is the button.
function buildHeaderPickerRows({ file, start, count, firstRow }, columns, end) {
  const lines = [];
  for (let index = firstRow; index < end; index += 1) {
    const isHeader = index >= start && index < start + count;
    const isAbove = index < start;
    const isStart = index === start;
    const texts = columns.map((column) => readHeaderPickerCell(file, index, column));
    const filled = texts.filter(Boolean);
    const cells = isAbove && filled.length === 1
      ? `<td class="is-wide" colspan="${columns.length}">${escapeHtml(filled[0])}</td>`
      : texts.map(buildHeaderPickerCell).join("");
    const row = file.rowNumbers[index];
    const mark = isStart && count ? `<small>${escapeHtml(L("表头", "Header"))}</small>` : "";
    lines.push(`<tr data-header-row="${index}"${isHeader ? " class=\"is-header\"" : isAbove ? " class=\"is-above\"" : ""}><td class="header-picker-number"><button type="button" aria-pressed="${isHeader || isStart}" aria-label="${escapeHtml(L(`第 ${row} 行`, `Row ${row}`))}">${row}</button>${mark}</td>${cells}</tr>`);
  }
  return `<tbody>${lines.join("")}</tbody>`;
}

// The names and the first rows of data, as they will be read.
function buildHeaderPickerPreview(file, plan, columns) {
  const heads = columns.map((column) => {
    const name = plan.names[column];
    return `<th scope="col"${plan.unnamedColumns.has(column) ? " class=\"is-unnamed\"" : ""} title="${escapeHtml(name)}">${escapeHtml(name)}</th>`;
  });
  const lines = [];
  for (let index = plan.dataStart; index < plan.end && lines.length < HEADER_PICKER_PREVIEW_ROWS; index += 1) {
    if (!excelRowHasValue(file.rows[index])) continue;
    lines.push(`<tr><td class="header-picker-number">${file.rowNumbers[index]}</td>${columns.map((column) => buildHeaderPickerCell(readHeaderPickerCell(file, index, column))).join("")}</tr>`);
  }
  return `<thead><tr><th scope="col" class="header-picker-number">${escapeHtml(L("行", "Row"))}</th>${heads.join("")}</tr></thead><tbody>${lines.join("")}</tbody>`;
}

// A new choice: the panel again, the error of the last try gone.
function changeHeaderChoice(change) {
  const pending = state.pendingHeader;
  if (!pending || document.body.classList.contains("is-loading")) return;
  Object.assign(pending, change);
  // The rows from the start on must be there; the last row alone is one row.
  pending.count = Math.min(pending.count, pending.file.rows.length - pending.start);
  writeOneOffMessage(dom.headerPickerMessage, "header-picker-message", "");
  renderHeaderPicker();
}

function handleHeaderPickerCountClick(event) {
  const button = event.target.closest?.("[data-header-count]");
  if (button) changeHeaderChoice({ count: Number(button.dataset.headerCount) });
}

function handleHeaderPickerRowClick(event) {
  const row = event.target.closest?.("[data-header-row]");
  if (row) changeHeaderChoice({ start: Number(row.dataset.headerRow) });
}

function showMoreHeaderPickerRows() {
  const pending = state.pendingHeader;
  if (!pending) return;
  const first = pending.firstRow + pending.listed;
  pending.listed = Math.min(HEADER_PICKER_MAX_ROWS, pending.listed + HEADER_PICKER_ROWS);
  renderHeaderPicker();
  // The button may be gone now: the focus goes on to the first row added.
  dom.headerPickerRows.querySelector?.(`[data-header-row="${first}"] button`)?.focus();
}

// The rows in use now: { start, count, dropNotes } of the file, or null when they are not in it.
function readCurrentHeaderChoice(file) {
  const rows = state.headerRows;
  const start = rows ? file.rowNumbers.indexOf(rows.first) : -1;
  if (start < 0) return null;
  // Notes left out before stay out; a file never asked about offers to leave them out.
  return { start, count: rows.count, dropNotes: !state.headerDetection?.chosen || Boolean(state.headerDetection.notes) };
}

// Whether the choice reads what is open now: the same rows, and the notes at the end treated the same.
function isCurrentHeaderChoice({ file, from, start, count, dropNotes }) {
  if (from !== "sidebar" && from !== "hint") return false;
  const current = readCurrentHeaderChoice(file);
  if (!current || current.start !== start || current.count !== count) return false;
  return Boolean(state.headerDetection?.notes) === (dropNotes && planHeaderRows(file, { start, count, dropNotes }).notes.length > 0);
}

// 用第 2–4 行作表头: the file imported again with them, after the question about changes not exported. What cannot
// be read is said under the button and the panel stays, the analysis with it. exits: see leaveHeaderPicker().
async function useHeaderChoice(exits) {
  const pending = state.pendingHeader;
  if (!pending || document.body.classList.contains("is-loading")) return;
  if (isCurrentHeaderChoice(pending)) {
    leaveHeaderPicker(exits);
    return;
  }
  // Another worksheet was asked about when it was chosen, and nothing can be changed in between.
  if (pending.from !== "switch" && !(await askBeforeReplacing())) return;
  if (state.pendingHeader !== pending || document.body.classList.contains("is-loading")) return;
  setImportBusy(true);
  writeOneOffMessage(dom.headerPickerMessage, "header-picker-message", () => formatHeaderPickerReading(pending.file.fileName));
  await yieldToBrowser();
  // A file dropped meanwhile began another import.
  if (state.pendingHeader !== pending) return;
  try {
    importWithHeaderRows(pending.file, readHeaderPickerChoice(pending));
  } catch (error) {
    setImportBusy(false);
    writeOneOffMessage(dom.headerPickerMessage, "header-picker-message", errorMessageBuilder(error), "error");
    dom.headerPickerUse.focus();
  }
}

function formatHeaderPickerReading(fileName) {
  return L(`正在读取 ${fileName} ...`, `Reading ${fileName} ...`);
}

// ---- 改 in the sidebar, and the hint on 数据体检 ----

// 表头：第 2–4 行　改, under the file's size.
function renderSidebarHeaderLine() {
  const rows = state.keptSource ? state.headerRows : null;
  const last = rows ? rows.last ?? rows.first + rows.count - 1 : 0;
  dom.sidebarHeaderLine.classList.toggle("hidden", !rows);
  dom.sidebarHeaderText.textContent = rows
    ? L(
      `表头：${rows.count ? formatHeaderRowRange(rows.first, last) : "没有"}`,
      `Header: ${rows.count ? formatHeaderRowRange(rows.first, last) : "none"}`
    )
    : "";
  dom.sidebarHeaderChange.textContent = L("改", "Change");
}

function renderHeaderHint() {
  const hint = state.headerHint;
  dom.headerHint.classList.toggle("hidden", !hint);
  dom.headerHintText.textContent = "";
  dom.headerHintNote.textContent = "";
  dom.headerHintChoose.textContent = L("选表头", "Choose header");
  if (!hint) return;
  const { code, row, headerRow } = hint;
  const names = hint.names.map(fieldName);
  if (code === "data") {
    dom.headerHintText.textContent = L(`第 ${row} 行看起来是数据，不是表头。`, `Row ${row} looks like data, not a header.`);
    dom.headerHintNote.textContent = L(
      `现在${quoteHeaderNames(names, 3)}被当成了列名，这一行没有算进数据。`,
      `${quoteHeaderNames(names, 3)} ${names.length === 1 ? "is used as a column name" : "are used as column names"}, so this row is not counted as data.`
    );
    return;
  }
  dom.headerHintText.textContent = L(`第 ${row} 行看起来是列名，不是数据。`, `Row ${row} looks like column names, not data.`);
  dom.headerHintNote.textContent = L(
    `现在用作列名的是第 ${headerRow} 行：${quoteHeaderNames(names, 2)}。`,
    `Row ${headerRow} is used for the names now: ${quoteHeaderNames(names, 2)}.`
  );
}

// 没问题: not asked about this file again; the focus goes on to the big number.
function dismissHeaderHint() {
  state.headerHint = null;
  renderHeaderHint();
  dom.checkupTotal.focus({ preventScroll: true });
}

// The rows chosen first from the hint: no header for names that are data; for names in the row below, that row
// alone when the one above it is a note (half of its cells or more with a colon) or the same names again, else both.
function suggestHintedHeader(file, hint) {
  if (hint.code === "data") return { start: file.rowNumbers.indexOf(hint.row), count: 0 };
  const start = file.rowNumbers.indexOf(hint.headerRow);
  const below = file.rowNumbers.indexOf(hint.row);
  const above = file.rows[start].map(headerCellText);
  const texts = above.filter(Boolean);
  const isNote = texts.filter((text) => /[:\uff1a]/.test(text)).length * 2 >= texts.length;
  const isRepeated = file.rows[below].every((value, column) => headerCellText(value) === (above[column] || ""));
  return isNote || isRepeated ? { start: below, count: 1 } : { start, count: Math.min(4, below - start + 1) };
}

// 改 (from: "sidebar") and 选表头 (from: "hint"): the file read again from its bytes, which takes a moment for a big one.
async function reopenHeaderPicker(from) {
  const source = state.keptSource;
  const hint = state.headerHint;
  if (!source || document.body.classList.contains("is-loading")) return;
  const importId = state.activeImportId;
  const button = from === "hint" ? dom.headerHintChoose : dom.sidebarHeaderChange;
  setImportBusy(true);
  button.textContent = L("正在读取...", "Reading...");
  await yieldToBrowser();
  if (!isCurrentImport(importId)) return;
  const file = readHeaderFile(source, state.sourceFileName, state.keptExcel);
  setImportBusy(false);
  renderSidebarHeaderLine();
  renderHeaderHint();
  openHeaderPicker(file, {
    from,
    reason: from === "hint" ? hint : null,
    choice: from === "hint" ? suggestHintedHeader(file, hint) : readCurrentHeaderChoice(file)
  });
}

// The other button: back to the analysis it was opened from, to the list of worksheets, or to the upload page.
// toUpload() and toAnalysis() show the last two; they are script.js's.
function leaveHeaderPicker({ toUpload, toAnalysis }) {
  const pending = state.pendingHeader;
  if (!pending || document.body.classList.contains("is-loading")) return;
  const { file, from, back } = pending;
  closeHeaderPicker();
  if (from === "file") {
    if (file.workbook) {
      showExcelSheetSelection(file.workbook.bytes, file.workbook.fileName, file.workbook.sheetNames, state.activeImportId, file.workbook.disguise);
      dom.excelSheetSelect.value = file.source.sheetName;
      dom.excelSheetSelect.focus();
      return;
    }
    toUpload();
    return;
  }
  if (from === "switch" && back.place === "upload") {
    focusSheetSwitchItem(back.place, back.sheetName);
    return;
  }
  toAnalysis();
  // The focus where the panel was opened, when that shows; else it is on the page's title.
  if (from === "hint" && state.returnModule === "overviewSection") dom.headerHintChoose.focus();
  if (from === "hint" || !isSidebarOpen()) return;
  if (from === "switch") focusSheetSwitchItem(back.place, back.sheetName);
  else dom.sidebarHeaderChange.focus();
}
