// 数据质量页和问题行查看区。

function renderQuality() {
  const qualityNumericStats = getQualityNumericStats();
  // v3.4.1: every figure below from the quality layer while rows are not counted.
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
  renderQualityScope();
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
    dom.outlierTable.innerHTML = emptyTable(L("未识别到数字列。", "No number columns found."));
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
// The totals that only equal the row above and the labelled rows that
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

// With kept totals the section's static note, that they are counted, gives way to one that says they are not.
function writeSuspectedTotalKept(count, listed) {
  dom.suspectedTotalSection.classList.toggle("is-kept", count > 0);
  dom.suspectedTotalKeptNote.classList.toggle("hidden", count === 0);
  dom.suspectedTotalKeptNote.textContent = count ? formatSuspectedTotalKeptNote(count, listed) : "";
}

function renderSuspectedTotalDetails() {
  // v3.4.0 (R7): no row adds up, but labelled rows were checked against number columns: the section
  // shows only the existing 另有 N 行 sentence (N = the labelled rows of the last check), no button.
  if (!state.suspectedTotals.length) {
    const checked = state.profiles.some((profile) => profile.typeKey === "numeric");
    const note = checked ? formatUnmatchedTotalLabels(state.suspectedTotalLabelIndexes.length, 0, true) : "";
    writeSuspectedTotalKept(state.keptTotals.length, 0);
    dom.suspectedTotalSection.classList.toggle("hidden", !note && !state.keptTotals.length);
    dom.suspectedTotalDetails.innerHTML = note ? `<p class="row-note-footer">${escapeHtml(note)}</p>` : "";
    return;
  }
  const overflow = formatSuspectedTotalOverflow(state.suspectedTotals.length);
  const button = problemViewButton({ kind: "suspectedTotal" }, Lpick(VIEW_LABEL));
  writeSuspectedTotalKept(countKeptSuspectedTotals(), state.suspectedTotals.length);
  const notes = formatSuspectedTotalExtras(getSuspectedTotalExtras(), state.suspectedTotals.length);
  renderRowNoteSection(
    dom.suspectedTotalSection,
    dom.suspectedTotalDetails,
    state.suspectedTotals.slice(0, SUSPECTED_TOTAL_LIST_LIMIT).map((item) => escapeHtml(formatSuspectedTotal(item))),
    `<p class="row-note-footer">${overflow ? `${escapeHtml(L(`${overflow}全部行请点「查看」。`, `${overflow} Click “View” for all of them.`))} ` : ""}${button}</p>${notes.map((note) => `<p class="row-note-footer">${escapeHtml(note)}</p>`).join("")}`
  );
}

// An applied ID field that is not mostly repeated (state.idDuplicates lists the applied ID fields).
function hasCleanIdField() {
  return state.idDuplicates.some((item) => !item.mostlyRepeated);
}

// The rows the quality checks leave out, for the quality page and the report: the kept total rows and, apart, the
// deleted ones, each with their file rows in row order.
function listQualityScopeRows() {
  const lineOf = (index) => getSourceRowNumber(state.rows[index]);
  const deletedCount = countDeletedRows();
  return {
    totalCount: state.keptTotals.length,
    lines: state.keptTotals.map(lineOf),
    deletedCount,
    deletedLines: deletedCount ? [...getAppliedDeletedRows()].sort((a, b) => a - b).map(lineOf) : []
  };
}

// The quality page's parts that follow the rows not counted: the note on top says which rows the checks below
// leave out, the heading's aside what they count.
function renderQualityScope() {
  const { totalCount, lines, deletedCount, deletedLines } = listQualityScopeRows();
  const note = formatQualityScope(totalCount, lines, deletedCount, deletedLines);
  dom.qualityScopeNote.textContent = note;
  dom.qualityScopeNote.classList.toggle("hidden", !note);
  // v4.1.0 ① (spec 1.2): with a change, the table changed in 数据 (no change: the words of v4.0.0).
  const edited = describeCheckedTableChanges().count > 0;
  const kept = totalCount > 0;
  dom.qualityAside.classList.toggle("hidden", kept || edited);
  dom.qualityAsideKept.classList.toggle("hidden", !kept || edited);
  dom.qualityAsideEdited.classList.toggle("hidden", kept || !edited);
  dom.qualityAsideEditedKept.classList.toggle("hidden", !kept || !edited);
  renderSuspectedTotalDetails();
}

// #problemRowsMessage has no class of its own.
function setProblemRowsMessage(message, tone = "") {
  writeOneOffMessage(dom.problemRowsMessage, "", message, tone);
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
  if (!view) return;
  const { page, pageCount } = getRowPage(view.list.items.length, view.page);
  view.page = movePage(action, page, pageCount);
  renderProblemView();
}

// Kinds whose rows have one cell to point at: the field of the category.
const HIGHLIGHTED_PROBLEM_KINDS = new Set(["missing", "conversion", "outlier", "placeholder", "idDuplicate", "formulaError", "dateStyle", "lookAlike"]);

// The open category's current page: category list, summary, table and pager.
function renderProblemView() {
  const view = state.problemView;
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
  const highlightField = HIGHLIGHTED_PROBLEM_KINDS.has(category.kind) ? category.field : null;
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

function hideProblemView() {
  state.problemView = null;
  state.problemViewOpener = null;
  dom.problemRowsSection.classList.add("hidden");
  dom.problemRowsCategory.innerHTML = "";
  dom.problemRowsSummary.textContent = "";
  dom.problemRowsTable.innerHTML = "";
  setProblemRowsMessage("");
  setProblemRowsExportStatus("");
  setPagerButtons([dom.problemRowsFirstPage, dom.problemRowsPrevPage, dom.problemRowsNextPage, dom.problemRowsLastPage], 1, 1);
}

// After a type changed or the data did (renderQuality()): lists the open category again from page 1, or closes the
// viewer when it has no rows now. After 不用改 / 重新提醒 it stays on its page (the last one when fewer are left).
function refreshProblemView() {
  const view = state.problemView;
  if (!view) return;
  const page = view.page;
  if (openProblemView(view.category)) {
    if (state.problemViewKeepPage) {
      state.problemView.page = page;
      renderProblemView();
    }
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
    dom.idDuplicateDetails.innerHTML = `<p class="id-duplicate-note">${L("未识别到编号列。", "No ID columns found.")}</p>`;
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

// One item per field and writing, in the order of qualityOf("placeholders"): where it is and how many cells.
function renderPlaceholderDetails() {
  const entries = qualityOf("placeholders");
  if (!entries.length) {
    dom.placeholderDetails.classList.add("is-empty");
    dom.placeholderDetails.innerHTML = `<p class="placeholder-note">${L("没有发现像是空值的写法。", "No values that may mean blank were found.")}</p>`;
    return;
  }
  dom.placeholderDetails.classList.remove("is-empty");
  dom.placeholderDetails.innerHTML = `<ul class="placeholder-list">${entries.map((entry) => {
    const notes = formatPlaceholderNotes([entry.key]);
    return `<li class="placeholder-item"><p class="placeholder-text">${escapeHtml(formatPendingPlaceholder(entry))}</p>${notes ? `<p class="placeholder-note warning">${escapeHtml(notes)}</p>` : ""}${problemViewButton({ kind: "placeholder", field: entry.field, key: entry.key }, Lpick(VIEW_LABEL))}</li>`;
  }).join("")}</ul>`;
}
