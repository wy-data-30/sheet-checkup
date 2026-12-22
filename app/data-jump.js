// 数据表（四）：逐处跳转条、等待重新体检的提示、表格高度、怎么操作。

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
// with the places left.
function deleteDataJumpRow() {
  const jump = state.dataJump;
  const item = jump && jump.items[jump.position];
  if (!item || !DATA_JUMP_ROW_KINDS.has(dataJumpKind(jump)) || isDataJumpKeptRow(jump, item)) return null;
  finishDataCellEdit();
  setDataJumpMessage("");
  const step = applyTableStep({ kind: "deleteRows", rows: [item.index] });
  if (!step) return null;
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
  setDataViewMessage("");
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
  openDataViewRow(item.index);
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

// ---- v4.2.0 ⑤ (spec 7): the height of the table, and 怎么操作 beside it ----
// The head is 42 px and a row too; a line of 怎么操作 is as high as two rows. The box is 42 + 84 × k high, k as
// many as the window has room for over the pager (a phone's: without the pager), at least 3.
const DATA_TABLE_HEAD = 42;
const DATA_TABLE_STEP = 84;
const DATA_TABLE_LEAST = 3;
const DATA_TABLE_BELOW = 16;
const DATA_HOW_TO_WIDE_QUERY = "(min-width: 1280px)";
const TOUCH_QUERY = "(hover: none) and (pointer: coarse)";

function isWindowMatching(query) {
  return typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false;
}

function pickDataTableHeight(room) {
  return DATA_TABLE_HEAD + DATA_TABLE_STEP * Math.max(DATA_TABLE_LEAST, Math.floor((room - DATA_TABLE_HEAD) / DATA_TABLE_STEP) || 0);
}

// The sentences over the table come and go: they move it, they do not change its height.
function sizeDataTable() {
  const area = dom.dataTableArea;
  if (!area.getBoundingClientRect || !area.style) return;
  const top = area.getBoundingClientRect().top + (window.scrollY || 0) - (dom.dataMessages.offsetHeight || 0);
  const below = DATA_TABLE_BELOW + (isNarrowSheet() ? 0 : dom.dataPager.offsetHeight || 0);
  const height = `${pickDataTableHeight(document.documentElement.clientHeight - top - below)}px`;
  if (area.style.height !== height) area.style.height = height;
}

// Open by itself when the window is at least 1280 px wide, else a button of the toolbar; what the user opened
// or closed stays so until another file. On a phone always closed, a sheet from the bottom when pressed.
function isDataHowToOpen() {
  if (isNarrowSheet()) return Boolean(state.dataHowToSheet);
  return state.dataHowTo === null ? isWindowMatching(DATA_HOW_TO_WIDE_QUERY) : state.dataHowTo;
}

function renderDataHowTo() {
  const sheet = isNarrowSheet();
  const open = isDataHowToOpen();
  const mac = /Mac|iPhone|iPad/.test(String(window.navigator?.platform || ""));
  dom.dataHowTo.classList.toggle("hidden", !open);
  dom.dataHowTo.classList.toggle("is-sheet", sheet);
  dom.dataHowToBackdrop.hidden = !(open && sheet);
  // Beside the table it has its own 收起.
  dom.dataHowToOpen.classList.toggle("hidden", open && !sheet);
  dom.dataHowToOpen.setAttribute("aria-expanded", String(open));
  dom.dataHowToItems.innerHTML = listDataHowTo({ touch: isWindowMatching(TOUCH_QUERY), mac }).map(([press, does]) => `<div><dt>${escapeHtml(press)}</dt><dd>${escapeHtml(does)}</dd></div>`).join("");
}

// The toolbar's 怎么操作 and the panel's 收起; the focus goes to the other one.
function toggleDataHowTo(open) {
  if (isNarrowSheet()) {
    if (!open) closeDataHowToSheet();
    else if (!state.dataHowToSheet) state.dataHowToSheet = { inerted: makeOthersInert([dom.dataHowTo, dom.dataHowToBackdrop]) };
  } else state.dataHowTo = open;
  renderDataHowTo();
  (open ? dom.dataHowToClose : dom.dataHowToOpen).focus?.({ preventScroll: true });
}

function closeDataHowToSheet() {
  if (!state.dataHowToSheet) return;
  state.dataHowToSheet.inerted.forEach((element) => { element.inert = false; });
  state.dataHowToSheet = null;
}

// Esc closes it when it is over the table; beside it, Esc is not its own.
function handleDataHowToKeydown(event) {
  if (event.key !== "Escape" || isComposingKey(event) || (!state.dataHowToSheet && isWindowMatching(DATA_HOW_TO_WIDE_QUERY))) return false;
  event.preventDefault();
  toggleDataHowTo(false);
  return true;
}

// The window's width changed: a sheet stays only on a phone.
function handleDataHowToResize() {
  if (!isNarrowSheet()) closeDataHowToSheet();
  renderDataHowTo();
  sizeDataTable();
}

// Empties the 数据 module (resetAnalysisState()).
function clearDataArea() {
  state.dataPage = 1;
  clearDataGoTo();
  clearDataJump();
  // v4.2.0 ⑥: another file shows every row.
  setDataView(null);
  setDataViewMessage("");
  renderDataView();
  dom.dataTable.innerHTML = "";
  // v4.2.0 ⑤: 怎么操作 as the window is, until the user says otherwise.
  closeDataHowToSheet();
  state.dataHowTo = null;
  renderDataHowTo();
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

