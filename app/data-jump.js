// 数据表（四）：逐处跳转条（带“不用改”）、等待重新体检的提示、表格高度、怎么操作。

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

// The bar's 删除这一行, one step as the row menu's (source typed); the bar goes on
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

// The row a group of repeated rows keeps (the place whose note says （保留）, from the same
// list) is not deleted from the bar; only the rows more than it are. Listed once per taking of places.
function isDataJumpKeptRow(jump, item) {
  if (dataJumpKind(jump) !== "duplicateRows") return false;
  if (!jump.keptRows) jump.keptRows = new Set((listProblemRows({ kind: "duplicateRows" })?.items || []).filter((entry) => entry.kept).map((entry) => entry.index));
  return jump.keptRows.has(item.index);
}

// ---- From one place of a kind to the next ----
// The kinds whose place is a whole row.
const DATA_JUMP_ROW_KINDS = new Set(["suspectedTotal", "duplicateRows", "parseWarnings"]);

// The finding a bar was opened from, as it is now: the same kind (and ID column), or null.
function findDataJumpFinding(jump) {
  return jump.finding ? (state.checkupOthers || []).find((item) => item.kind === jump.finding.kind && item.field === jump.finding.field) || null : null;
}

// The findings about whole columns have no places; the bar goes over their columns.
const DATA_JUMP_COLUMN_KINDS = new Set(["emptyColumns", "constant", "numericLooking", "unitConflict"]);
// Those whose bar offers 去掉这一列.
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

// The quality categories a finding's cells are in, none for 写着合计或小计, which is rows.
function dataJumpFindingCategories(finding) {
  switch (finding?.kind) {
    case "idDuplicate": return [{ kind: "idDuplicate", field: finding.field }];
    case "blanks": return finding.fields.map((field) => ({ kind: "missing", field }));
    case "maybe": return finding.entries.map(({ field, key }) => ({ kind: "placeholder", field, key }));
    case "garbled":
    case "mistyped": return finding.fields.map((field) => ({ kind: finding.kind, field }));
    case "outliers": return finding.parts.map(({ field }) => ({ kind: "outlier", field }));
    default: return [];
  }
}

// Kinds whose rows have one cell to point at: the field of the category.
const HIGHLIGHTED_PROBLEM_KINDS = new Set(["missing", "conversion", "outlier", "placeholder", "idDuplicate", "formulaError", "dateStyle", "lookAlike", "cutNumber", "garbled", "mistyped"]);

function isSameProblemCategory(a, b) {
  return a.kind === b.kind && a.field === b.field && a.key === b.key;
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
// cells the checkup counted (state.checkupSummary; a whole-row kind's cells have no
// field); a category is listDataJumpCategoryItems(), on a card's bar without the places kept; a
// finding is all of its categories', each cell once, or its rows.
function buildDataJumpItems(cardKind, category, finding = null) {
  let items;
  if (category) {
    items = listDataJumpCategoryItems(category);
    if (cardKind) {
      const reported = mapDataJumpReported(category.kind);
      items = items.filter((item) => !isDataJumpPlaceKept(category.kind, item, reported));
    }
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
    // The repeated IDs of rows in kept groups of repeated rows are not in the finding.
    const reported = finding.kind === "idDuplicate" ? listReportedIdRows(finding.field) : null;
    if (reported) {
      const rows = new Set(reported.rows);
      items = items.filter((item) => rows.has(item.index));
    }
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
  // Taken again (a change of the data, a rebuild, 不用改 or 重新提醒), a bar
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
  jump.reported = null;
}

// ---- 不用改 on the bar ----
// The cards a place of a kind may be on: a spelling of a blank in a number column is on one of two.
function listDataJumpCardKinds(kind) {
  if (kind === "conversion") return ["conversion", "placeholder"];
  if (kind === "placeholder") return ["placeholder", "conversion"];
  return CHECKUP_KINDS.includes(kind) ? [kind] : [];
}

// [[card kind, its places now]] for the places of a kind.
function mapDataJumpReported(kind) {
  return listDataJumpCardKinds(kind).map((cardKind) => [cardKind, mapReportedPlaces(cardKind)]);
}

// The card a place is on now, or null.
function findDataJumpCard({ index, field }, reported) {
  const found = reported.find(([, places]) => places.get(field)?.has(index));
  return found ? found[0] : null;
}

// Whether the user kept the place and no card has it.
function isDataJumpPlaceKept(kind, item, reported) {
  return !findDataJumpCard(item, reported) && listDataJumpCardKinds(kind).some((cardKind) => isPlaceKept(cardKind, item.index, item.field));
}

// The card kind 不用改 keeps the place the bar is at under, or null: a bar opened from 其他发现, or a place no card has.
function getDataJumpKeepKind(jump) {
  const item = jump.items[jump.position];
  if (!item || jump.finding) return null;
  if (!jump.reported) jump.reported = mapDataJumpReported(dataJumpKind(jump));
  return findDataJumpCard(item, jump.reported);
}

// 不用改: the place the bar is at (every row of a group of repeated rows), then on to the next one. On a card's bar
// the places kept are gone; on another they stay in the list, and the bar goes past them.
function keepDataJumpPlace() {
  // The press finished a change of a cell: this click only shows where the bar is now, as a step's does.
  if (state.dataJumpStepTaken) {
    state.dataJumpStepTaken = false;
    locateDataJump();
    return false;
  }
  const jump = state.dataJump;
  const kind = jump && getDataJumpKeepKind(jump);
  if (!kind) return false;
  const { index, field } = jump.items[jump.position];
  const label = kind === "suspectedTotal" ? state.totalLabelRows.find((item) => item.index === index)?.label || "" : "";
  setDataJumpMessage("");
  const places = keepPlaces(kind, [{ index, field }]);
  if (!places) return false;
  jump.kept = { kind, places, index, field, label };
  if (jump.items.some((item) => item.index === index && item.field === field)) {
    const kept = new Set(places.map((place) => place.index));
    const next = jump.items.findIndex((item, at) => at > jump.position && !(item.field === field && kept.has(item.index)));
    if (next >= 0) moveDataJump(jump, next);
  }
  if (jump.items.length) {
    locateDataJump();
    return true;
  }
  renderDataJump();
  dom.dataJumpLive.textContent = Lpick(DATA_JUMP_HANDLED);
  dom.dataJumpBack.focus?.({ preventScroll: true });
  return true;
}

// 重新提醒 under the bar: the place just kept is listed again, and the bar goes back to it.
function remindDataJumpPlace() {
  const jump = state.dataJump;
  const kept = jump && jump.kept;
  if (!kept || !remindPlaces(kept.kind, kept.places)) return false;
  jump.kept = null;
  const at = jump.items.findIndex((item) => item.index === kept.index && item.field === kept.field);
  if (at >= 0) moveDataJump(jump, at);
  renderDataJump();
  locateDataJump();
  return true;
}

function moveDataJump(jump, position) {
  jump.position = position;
  jump.wanted = position;
  setDataJumpAnchor(jump);
}

// The line under the bar: the place just kept, while it still is, and 重新提醒.
function renderDataJumpKept(jump) {
  const kept = jump && jump.kept && isPlaceKept(jump.kept.kind, jump.kept.index, jump.kept.field) ? jump.kept : null;
  dom.dataJumpKept.classList.toggle("hidden", !kept);
  dom.dataJumpKeptText.textContent = kept ? formatDataJumpKept(kept, kept.places.map(({ index }) => checkupLineOf(index))) : "";
}

// The cell of the place a bar over places is at, or null.
function setDataJumpAnchor(jump) {
  const item = jump.columns ? null : jump.items[jump.position];
  jump.anchor = item ? { index: item.index, field: item.field } : jump.anchor || null;
}

// After a rebuild, 不用改 or 重新提醒, or a change of the data: the places again; over
// places at the same cell or the first after it, over columns the same ordinal.
function refreshDataJump() {
  if (state.dataJump) takeDataJumpItems(state.dataJump);
}

// While changes wait the bar goes on over the places of the last check, but for those of added rows undone since; once
// nothing waits they are taken again.
function dropVanishedJumpItems(jump) {
  if (!state.recheckPending) {
    if (jump.cut) {
      delete jump.cut;
      takeDataJumpItems(jump);
    }
    return;
  }
  const count = countTableRows();
  if (!jump.items.some((item) => item.index >= count)) return;
  jump.cut = true;
  jump.items = jump.items.filter((item) => item.index < count);
  [...jump.marks.keys()].forEach((index) => { if (index >= count) jump.marks.delete(index); });
  jump.rowCount = jump.marks.size;
  jump.position = Math.max(0, Math.min(jump.position, jump.items.length - 1));
}

// Opens the bar in the 数据 module: everything on a card (cardKind) or in a finding of 其他发现 (kept as
// its kind and ID column: a rebuild makes the findings again), or a problem category; at the place of index (and field) when given, else the first. False, with nothing changed, without a place.
function openDataJump({ cardKind = null, finding = null, category = null, index = null, field } = {}) {
  // The bar takes the place of an open 一起改 panel.
  if (state.dataBatch) {
    state.dataBatch = null;
    renderDataBatch();
  }
  const jump = { cardKind, finding: finding && { kind: finding.kind, field: finding.field }, category: category && { kind: category.kind, field: category.field, key: category.key }, wanted: 0 };
  takeDataJumpItems(jump);
  if (!(jump.columns || jump.items).length) return false;
  if (index !== null) {
    const at = jump.items.findIndex((item) => item.index === index && (field === undefined || item.field === field || item.field === null));
    moveDataJump(jump, Math.max(0, at));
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

// The note a category's list has for a place (the group of a repeated row, why a row was read with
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

// ---- 导出这些行 ----
// The finding kinds whose places are a quality category's, by that category's kind.
const DATA_JUMP_EXPORT_KINDS = Object.freeze({ blanks: "missing", maybe: "placeholder", outliers: "outlier" });

// The rows the bar goes through, each once, in the table's order: { items: [{ index, line, note }], category }, as
// the CSV and its name take them (buildProblemRowsCsvContent(), buildProblemRowsFileName()). The note is the bar's
// own; with places in several columns each has its column's name. The name has the column, and the writing of
// 像是空值的写法, only when there is one.
function listDataJumpExport(jump) {
  const kind = dataJumpKind(jump);
  const fields = new Set(jump.items.map((item) => item.field));
  const keys = new Set();
  const rows = getDisplayRows(state.rows);
  const notes = new Map();
  jump.items.forEach((item) => {
    if (kind === "maybe" || kind === "placeholder") keys.add(placeholderKey(rows[item.index][item.field]));
    const said = kind === "labelMismatch" ? Lpick(CHECKUP_FINDING_NAMES.labelMismatch) : dataJumpNote(jump, item);
    if (!notes.has(item.index)) notes.set(item.index, []);
    notes.get(item.index).push(fields.size > 1 && item.field !== null ? formatExportedPlace(item.field, said) : said);
  });
  const single = fields.size === 1;
  return {
    items: [...notes].map(([index, said]) => ({ index, line: getSourceRowNumber(rows[index]), note: said.join(Lpick(EXPORTED_PLACE_SEPARATOR)) })),
    category: { kind: DATA_JUMP_EXPORT_KINDS[kind] || kind, field: jump.category?.field ?? (single ? [...fields][0] : null), key: jump.category?.key ?? (single && keys.size === 1 ? [...keys][0] : null) }
  };
}

// 导出这些行: a CSV of the rows to send to whoever knows; not an export of the cleaned table, so the question before
// another file is asked as before. Changes waiting are checked first, as before every export.
function exportDataJumpRows() {
  finishDataCellEdit();
  if (!recheckBeforeAction()) return;
  const jump = state.dataJump;
  if (!jump || !jump.items.length || !canExportProcessedData()) return;
  try {
    const list = listDataJumpExport(jump);
    const fileName = buildProblemRowsFileName(list.category, new Date());
    downloadUtf8TextFile(buildProblemRowsCsvContent(list, listCleanedFields()), fileName, "text/csv;charset=utf-8");
    const count = list.items.length;
    setDataJumpMessage(() => formatRowsExported(count, fileName));
  } catch (error) {
    setDataJumpMessage(() => formatExportFailed(error), "error");
  }
}

// The bar itself, in the current language; with no place left only 回到数据体检 and × stay.
function renderDataJump() {
  const jump = state.dataJump;
  if (jump) dropVanishedJumpItems(jump);
  // Folded away (not closed) while the 一起改 panel is open.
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
  // 去掉这一列 on the bar of 整列为空 / 整列只有一个值 while it has a column.
  const offersDrop = columnCount > 0 && DATA_JUMP_DROP_KINDS.has(kind);
  dom.dataJumpDropColumn.classList.toggle("hidden", !offersDrop);
  dom.dataJumpDropColumn.textContent = offersDrop ? Lpick(DATA_COLUMN_DROP) : "";
  // 删除这一行 on a whole-row place (a total, a repeated row, a reading issue) not deleted;
  // not on the row a group of repeated rows keeps.
  const offersDelete = Boolean(item) && DATA_JUMP_ROW_KINDS.has(dataJumpKind(jump)) && !getCurrentTable().isDeleted(item.index) && !isDataJumpKeptRow(jump, item);
  dom.dataJumpDeleteRow.classList.toggle("hidden", !offersDelete);
  dom.dataJumpDeleteRow.textContent = offersDelete ? Lpick(DATA_JUMP_DELETE_ROW) : "";
  const offersKeep = Boolean(item) && getDataJumpKeepKind(jump) !== null;
  dom.dataJumpKeep.classList.toggle("hidden", !offersKeep);
  // Over columns there are no rows to send.
  dom.dataJumpExport.classList.toggle("hidden", !item);
  renderDataJumpKept(folded ? null : jump);
  if (jump) [dom.dataJumpPrev.textContent, dom.dataJumpNext.textContent] = Lpick(jump.columns ? DATA_JUMP_COLUMN_STEPS : DATA_JUMP_STEPS);
  const chosen = jump && jump.category ? state.problemCategories.findIndex((entry) => isSameProblemCategory(entry, jump.category)) : -1;
  const whole = jump && jump.finding ? DATA_JUMP_WHOLE_FINDING : DATA_JUMP_WHOLE_CARD;
  dom.dataJumpCategory.innerHTML = item
    ? (jump.cardKind || jump.finding ? `<option value=""${chosen < 0 ? " selected" : ""}>${escapeHtml(Lpick(whole))}</option>` : "")
      + (jump.finding && jump.finding.kind === "labelMismatch" ? [] : state.problemCategories).map((entry, index) => `<option value="${index}"${index === chosen ? " selected" : ""}>${escapeHtml(formatProblemCategoryLabel(entry))}</option>`).join("")
    : "";
  dom.dataJumpCategory.value = item && chosen >= 0 ? String(chosen) : "";
  dom.dataJumpField.textContent = item && item.field !== null ? L(`「${fieldName(item.field)}」`, `“${fieldName(item.field)}”`) : "";
  if (jump && jump.columns) dom.dataJumpPosition.textContent = columnCount > 1 ? formatDataJumpColumn(jump.position + 1, columnCount) : columnCount ? "" : Lpick(DATA_JUMP_FINDING_GONE);
  else dom.dataJumpPosition.textContent = item ? formatDataJumpPosition(jump.position + 1, jump.items.length, jump.rowCount) : jump ? Lpick(DATA_JUMP_HANDLED) : "";
  // While changes wait the bar still goes through the last check's places, and says so.
  if (jump && state.recheckPending) dom.dataJumpPosition.textContent += Lpick(DATA_JUMP_NOT_RECHECKED);
  // Over columns the title has the column's name: what has no words takes no room in the bar either.
  [dom.dataJumpField, dom.dataJumpPosition].forEach((element) => element.classList.toggle("hidden", Boolean(jump && jump.columns) && !element.textContent));
  // 你说过不用改 takes the place of a cell's note (待确认) and follows a row's (its group, why it was asked about).
  const keptBefore = Boolean(item) && !offersKeep && isDataJumpPlaceKept(kind, item, jump.reported || mapDataJumpReported(kind));
  const notes = item ? [keptBefore && item.field !== null ? "" : dataJumpNote(jump, item), keptBefore ? Lpick(DATA_JUMP_KEPT_BEFORE) : ""] : [];
  dom.dataJumpNote.textContent = item ? notes.filter(Boolean).join(" · ") : columnWords ? `· ${columnWords.note}` : "";
  dom.dataJumpPrev.disabled = !(item || columnCount) || jump.position === 0;
  dom.dataJumpNext.disabled = !(item || columnCount) || jump.position === (jump.columns || jump.items).length - 1;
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
  // A place in a cell is the selected cell (drawn so), so typing there changes it.
  if (item.field !== null) {
    cancelDataRange();
    state.dataCell = { row: item.index, col: state.fields.indexOf(item.field) };
  }
  renderDataArea();
  renderDataJump();
  const row = getDataAreaRows()[item.index];
  dom.dataJumpLive.textContent = formatDataJumpLive(getSourceRowNumber(row), item.field, item.field === null ? "" : getDataCellText(row, item.field), jump.position + 1, jump.items.length);
  const column = item.field === null ? 0 : state.fields.indexOf(item.field);
  const found = dom.dataTable.querySelector?.(`td[data-row="${item.index}"][data-col="${column}"]`);
  if (!found) return;
  const cell = item.field === null ? found.closest("tr").cells[0] : found;
  // The place in the middle of the table, then the page back to the bar, so its buttons stay in reach
  // (centring alone takes them under the top bar); the table is 70vh high, so the place stays in view.
  cell.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  dom.dataJumpBar.scrollIntoView({ block: "start", behavior: "instant" });
  // The selected cell's input takes the focus, not the cell.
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
  // The press already finished a change; this click takes no step, it shows the place
  // the bar is at after the change (selected, focused, said), as a step would.
  if (state.dataJumpStepTaken) {
    state.dataJumpStepTaken = false;
    locateDataJump();
    return;
  }
  const jump = state.dataJump;
  if (!jump || (jump.columns || jump.items)[jump.position + step] === undefined) return;
  moveDataJump(jump, jump.position + step);
  locateDataJump();
}

// The bar's category select: "" is everything on the card or in the finding, else an index into state.problemCategories.
function selectDataJumpCategory(value) {
  const jump = state.dataJump;
  if (!jump) return;
  const category = value === "" ? null : state.problemCategories[Number(value)];
  if (value === "" ? !jump.cardKind && !jump.finding : !category) return;
  if (openDataJump({ cardKind: jump.cardKind, finding: jump.finding, category }) || !category) return;
  // Every place of it is kept: the bar stays where it was.
  renderDataJump();
  if (listDataJumpCategoryItems(category).length) setDataJumpMessage(() => Lpick(DATA_JUMP_ALL_KEPT));
}

// 回到数据体检: the first screen, at the kind's card or the finding, flashing; at its top when that is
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

// The strip under the bar while changes wait (正在重新体检… while they are checked).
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

// ---- The height of the table, and 怎么操作 beside it ----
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
  // Another file shows every row.
  setDataView(null);
  setDataViewMessage("");
  renderDataView();
  dom.dataTable.innerHTML = "";
  dom.dataFindText.value = "";
  renderDataFind();
  // 怎么操作 as the window is, until the user says otherwise.
  closeDataHowToSheet();
  state.dataHowTo = null;
  renderDataHowTo();
  // The input and the editor go back to their holder, the line over the table and the
  // editor's line go (resetEditState() has cleared their states).
  paintDataCellSelection();
  renderDataEditNotice();
  setDataEditMessage("");
  // The bar gray, the changes' button and its list gone.
  renderDataEditBar();
  // The row menu closed (resetEditState() has forgotten its row).
  closeDataRowMenu({ focus: false });
  // And the column menu, and the box of a name.
  closeDataColumnMenu({ focus: false });
  paintDataNameEditor();
  // The widths given to the columns are gone with their table.
  renderDataWidths();
  // No strip, no sentence of a check.
  renderDataRecheck();
  setDataRecheckMessage("");
  dom.dataPageInfo.textContent = "";
  setPagerButtons([dom.dataFirstPage, dom.dataPrevPage, dom.dataNextPage, dom.dataLastPage], 1, 1);
}
