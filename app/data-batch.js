// 数据表（二）：一起改、查找替换、统一写法、填充的面板。

// ---- The 一起改 panel ----
// state.dataBatch: { kind (a card's kind), panel (buildBatchPanel()), choices (row id → { checked, to }),
// all (every row shown, not only the first BATCH_PANEL_ROW_LIMIT), version / summary / rows (the table, the
// check and the import it was made on: another one closes it), opener ({ module, kind, tier }: what opened it,
// for the focus when it closes; tier: 其他发现's 一起改…, only its spellings), input (the step the ticks make, buildRuleStepInput(), or null), preview (index →
// field → the text after), deleting (the rows a panel of duplicates or totals deletes, a Set), count
// (cells, or rows), excludedCount (the cells in kept total rows, which only the tools change), size
// (judgeStepSize()), asking }. The panel's numbers, the preview and the step pressed are one computation
// (computeDataBatch()); the rows and the rule come from rules.js, the page writes no judgment of its own.
const BATCH_PANEL_ROW_LIMIT = 20;
// The same panel is the tools' of the 数据 module: 统一写法 (from its button, every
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

// Made on the table, the check and the import of now.
function isDataBatchCurrent(batch) {
  return batch.version === state.dataVersion && batch.summary === state.checkupSummary && batch.rows === state.baseRows;
}

// The open panel, or null; a panel made on another table, check or import closes here.
function getOpenDataBatch() {
  const batch = state.dataBatch;
  if (!batch) return null;
  if (isDataBatchCurrent(batch)) return batch;
  state.dataBatch = null;
  renderDataBatch();
  return null;
}

// 一起改… on a card (opener: { module, kind }). While changes
// wait they are checked first and the panel opens on the checked table.
function openDataBatch(kind, opener) {
  const tool = isDataTool(kind);
  if (!state.rows.length) return false;
  if (state.recheckPending) {
    showModule("dataSection");
    if (document.body.dataset.module !== "dataSection") return false;
    startRecheck(() => openDataBatch(kind, opener));
    return false;
  }
  finishDataCellEdit();
  setDataEditMessage("");
  const panel = buildBatchPanel(kind, tool ? opener.field : null, tool ? null : createKeptCheck(kind), opener?.tier ?? null);
  if (!panel || (!tool && !panel.rows.length)) {
    writeCheckupToast(() => Lpick(DATA_BATCH_NOTHING), "warning");
    return false;
  }
  cancelDataRange();
  state.dataBatch = { kind, panel, choices: Object.create(null), all: false, version: state.dataVersion, summary: state.checkupSummary, rows: state.baseRows, opener, input: null, preview: new Map(), deleting: new Set(), count: 0, excludedCount: 0, size: "ok", asking: false, looking: false };
  if (kind === "replace") openDataReplaceBoxes(opener.find || "");
  computeDataBatch();
  // The table opens at the page of the first cell to change, or of the first row to delete.
  // The first of those shown, else the page stays.
  state.dataPage = findDataBatchPage(state.dataBatch) ?? state.dataPage;
  showModule("dataSection");
  if (document.body.dataset.module !== "dataSection") {
    state.dataBatch = null;
    return false;
  }
  renderDataBatch();
  renderDataArea();
  renderDataJump();
  dom.dataBatch.scrollIntoView?.({ block: "start", behavior: "instant" });
  (kind !== "replace" ? dom.dataBatchTitle : opener.find ? dom.dataReplaceWith : dom.dataReplaceFind).focus?.({ preventScroll: true });
  return true;
}

// The page of the panel's first change among the rows shown, or null.
function findDataBatchPage(batch) {
  const input = batch.input;
  const indexes = input && input.cells ? input.cells.map((cell) => cell.index) : input && input.rows ? input.rows : [];
  const first = indexes.find((index) => dataViewPageOf(index) !== null);
  return first === undefined ? null : dataViewPageOf(first);
}

// 查找替换 opens with empty boxes, on the column of its menu; from the find bar (opener.find) with its text, on the whole table.
function openDataReplaceBoxes(find) {
  state.dataBatch.choices.replace = { find, with: "", all: state.dataBatch.opener.find !== undefined, whole: false, matchCase: false };
  [dom.dataReplaceFind, dom.dataReplaceWith].forEach((input) => { input.value = ""; });
  dom.dataReplaceFind.value = find;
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
  if (countTableRows() * (form.all ? state.fields.length : 1) < REPLACE_PAUSE_CELLS) {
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
  if (!cells.some((cell) => dataViewPageOf(cell.index) === state.dataPage)) state.dataPage = findDataBatchPage(batch) ?? state.dataPage;
  renderDataBatchFoot();
  renderDataArea();
}

// The step the ticks and the boxes make now, and what it changes: the panel's sentence, its button and the
// table's preview all read this.
function computeDataBatch() {
  const batch = state.dataBatch;
  const rule = buildBatchRule(batch.panel, batch.choices);
  batch.input = rule ? buildRuleStepInput(isDataTool(batch.kind) ? DATA_TOOL_SOURCES[batch.kind] : "batch", rule, batch.panel.isKept) : null;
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
  batch.count = cells.length || batch.deleting.size;
  batch.size = judgeStepSize(batch.count);
  batch.asking = false;
}

// What a panel row's cells are written as now: a formula error's error, a text not read (spaces shown), the
// placeholder spellings of its cells (up to 3, in row order); a date like its cells, a group's
// writings but the one chosen, the ends by a sample.
function describeDataBatchWriting(batch, row, shown) {
  switch (row.type) {
    case "formulaError": return row.error;
    case "conversion":
    case "garbled": return formatVisibleText(row.text);
    case "style": return formatDataBatchLike(row.sample.before);
    case "allDates": return formatDataBatchAllDates(row.sample.after, row.count);
    case "time": return formatDataBatchTimed(row.sample.before);
    case "trim": return formatDataBatchEnds(ruleCellText(shown[row.ends[0].index][row.field]));
    case "invisible": return Lpick(DATA_BATCH_INVISIBLE);
    case "group": {
      const to = getBatchGroupTo(row, batch.choices);
      // A writing whose cells are all kept is not one this row changes.
      const left = batch.panel.isKept && new Set(listBatchRowCells(batch.panel, row, batch.choices).map((cell) => shown[cell.index][row.field].trim()));
      return row.texts.filter((text) => text !== to && (!left || left.has(text))).map(formatVisibleText).join(Lpick(LIST_SEPARATOR));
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

// The rows a panel row stands for are deleted whole (duplicates, totals).
function isBatchRowDeleting(row) {
  return row.type === "deleteRepeated" || row.type === "deleteTotals";
}

const QUALITY_LINE_LIMIT = 3;

// The first file rows of a panel row's cells, each a button to its cell (a whole row: its first column).
function buildDataBatchLinesHtml(cells, shown) {
  const known = cells.slice(0, QUALITY_LINE_LIMIT).map((cell) => ({ ...cell, line: getSourceRowNumber(shown[cell.index]) })).filter(({ line }) => line !== null);
  const buttons = known.map(({ index, field, line }) => (
    `<button type="button" class="problem-line-button" data-batch-line-row="${index}" data-batch-line-col="${field === null ? 0 : state.fields.indexOf(field)}" aria-label="${escapeHtml(formatDataRowButton(line))}">${escapeHtml(formatLineMark(line, true))}</button>`
  ));
  return buttons.length ? formatQualityLineButtons(known.map(({ line }) => line), buttons, cells.length > QUALITY_LINE_LIMIT) : "—";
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
    + `<td>${escapeHtml(fieldName(row.field))}</td>`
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
    + `<td>${escapeHtml(fieldName(row.field))}</td>`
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
  dom.dataBatchNotes.innerHTML = [...batch.panel.notes.filter((note) => note.code !== "garbledLost").map(formatDataBatchNote), replacing ? Lpick(DATA_REPLACE_NOTE) : "", state.dataView ? Lpick(DATA_VIEW_WHOLE_TABLE) : ""].filter(Boolean).map((text) => `<p>${escapeHtml(text)}</p>`).join("");
  const rows = batch.all ? batch.panel.rows : batch.panel.rows.slice(0, BATCH_PANEL_ROW_LIMIT);
  const deletes = batch.panel.rows.some(isBatchRowDeleting);
  const standardizing = batch.kind === "standardize";
  const buildRow = deletes ? buildDataBatchDeleteRowHtml : standardizing ? buildDataStandardizeRowHtml : buildDataBatchRowHtml;
  const heads = Lpick(deletes ? DATA_BATCH_DELETE_HEADS : standardizing ? DATA_STANDARDIZE_HEADS : DATA_BATCH_HEADS);
  dom.dataBatchTable.classList.toggle("is-rows", deletes);
  const shown = getDataAreaRows();
  // 还原乱码's line under its rows: the cells that are not in it.
  const lost = batch.panel.notes.find((note) => note.code === "garbledLost");
  // The panels of 查找替换 and 空格用上面一格填上 have no table, nor has one of 统一写法 with nothing to say.
  dom.dataBatchTable.innerHTML = replacing || batch.kind === "fillDown" || !rows.length ? "" : `<thead><tr><th><span class="visually-hidden">${escapeHtml(heads[0])}</span></th>${heads.slice(1).map((head) => `<th>${escapeHtml(head)}</th>`).join("")}</tr></thead>`
    + `<tbody>${rows.map((row, position) => buildRow(batch, row, position, shown)).join("")}</tbody>${lost ? `<tfoot><tr><td colspan="${heads.length}">${escapeHtml(formatDataBatchNote(lost))}</td></tr></tfoot>` : ""}`;
  const more = batch.panel.rows.length - rows.length;
  dom.dataBatchMore.classList.toggle("hidden", !more);
  dom.dataBatchMore.textContent = more ? formatDataBatchMore(more, standardizing) : "";
  renderDataBatchFoot();
}

// The sentence under the panel.
function describeDataBatchSummary(batch, deletes) {
  if (batch.looking) return Lpick(DATA_REPLACE_LOOKING);
  if (deletes) return formatDataBatchDeleteSummary(batch.count);
  if (batch.asking) return formatStepSizeAsk(batch.count);
  if (batch.size === "refuse") return formatStepSizeRefused(batch.count);
  if (batch.kind === "replace") {
    const form = batch.choices.replace;
    return formatDataReplaceSummary(batch.count, batch.excludedCount, !form.find ? "empty" : form.find === form.with ? "same" : "");
  }
  if (batch.kind === "fillDown") return formatDataFillSummary(batch.count, batch.excludedCount);
  if (!isDataTool(batch.kind) && !batch.panel.rows.some((row) => isBatchRowTicked(row, batch.choices))) return Lpick(DATA_BATCH_TICK_FIRST);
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
// The step is the one the panel computed (the cells it said are the cells it changes). Then the panel
// closes and the line over the table says what was done, with 撤销.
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
  // The dates with a time it leaves (as the card counts them: the panel has no kept one).
  const timeLeft = batch.panel.rows.filter((row) => row.type === "time").reduce((sum, row) => sum + row.cells.filter((cell) => !batch.preview.get(cell.index)?.has(cell.field)).length, 0);
  state.dataBatch = null;
  const step = applyTableStep(input);
  if (!step) {
    // Not made: the panel stays as it was.
    state.dataBatch = batch;
    batch.asking = false;
    renderDataBatch();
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
    // Back to the column's name, or to 统一写法….
    if (batch.opener.field !== null && state.dataColumnMenuCell) {
      focusDataColumnOpener(state.fields.indexOf(batch.opener.field));
      return;
    }
    const head = batch.opener.field === null ? dom.dataStandardize : getDataHeadCell(state.fields.indexOf(batch.opener.field));
    (head || dom.dataTableWrap).focus?.({ preventScroll: true });
    return;
  }
  if (batch.opener && batch.opener.module && batch.opener.module !== "dataSection") showModule(batch.opener.module);
  const opener = batch.opener && batch.opener.kind === "garbled" ? dom.checkupOthersList.querySelector?.("button[data-finding-restore]") : batch.opener && batch.opener.tier ? dom.checkupOthersList.querySelector?.("button[data-finding-batch]") : batch.opener && batch.opener.kind ? document.getElementById(`checkupCard-${batch.opener.kind}`)?.querySelector?.('button[data-checkup-action="batch"]') : null;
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
