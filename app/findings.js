// 数据体检页的其他发现：每条一行，能展开的在原地展开成横条、范围图或列表。

// How many lines an open finding has at first, rows a repeated ID names, and columns 再看另外 N 列 names.
const FINDING_LINE_LIMIT = 8;
const FINDING_ROW_NUMBER_LIMIT = 6;
const FINDING_NAME_LIMIT = 3;
// The problem kind a column's line of a finding goes to.
const FINDING_COLUMN_KINDS = Object.freeze({ blanks: "missing", outliers: "outlier", mistyped: "mistyped" });

// A finding goes on by its kind (and ID column): a check makes the findings again.
function findingKeyOf(finding) {
  return JSON.stringify([finding.kind, finding.field || ""]);
}

// Every place of it is on a card above: once that is dealt with, the finding is gone.
function isFindingOnCard(finding) {
  return Boolean((finding.kind === "blanks" && finding.totalLines) || (finding.kind === "outliers" && finding.totalRows) || (finding.kind === "idDuplicate" && finding.duplicateRows));
}

// Its title and note. 像是空值的写法 also says how many of its cells 认不出's card counts now (unread).
function describeFinding(finding) {
  if (finding.kind !== "maybe") return CHECKUP_FINDING_WORDS[finding.kind](finding);
  const cells = state.checkupSummary?.kinds.find((item) => item.kind === "conversion")?.cells || [];
  return CHECKUP_FINDING_WORDS.maybe({ ...finding, unread: cells.filter((cell) => cell.key && placeholderTier(cell.key) !== "common").length });
}

// Whether a finding opens in place; blanks of one column have nothing to compare.
function isFindingFoldable(finding) {
  if (isFindingOnCard(finding)) return false;
  if (finding.kind === "mistyped") return finding.items.length > 1;
  return finding.kind === "idDuplicate" || finding.kind === "outliers" || (finding.kind === "blanks" && finding.fields.length > 1);
}

// The lines of an open finding: { items (what each line is about), total (with the values that are not kept), fields
// (their names go in the button for the columns not shown) }. Nothing is read from the rows here.
function listFindingItems(finding) {
  if (finding.kind === "blanks") {
    const named = new Set(finding.fields);
    const items = getQualityProfiles().filter((profile) => named.has(profile.field)).sort((a, b) => b.missingCount - a.missingCount);
    return { items, total: items.length, fields: items.map((profile) => profile.field) };
  }
  if (finding.kind === "mistyped") return { items: finding.items, total: finding.items.length, fields: finding.fields };
  if (finding.kind === "outliers") {
    const counts = new Map(finding.parts.map((part) => [part.field, part.count]));
    const items = getQualityNumericStats().filter((stat) => counts.has(stat.field)).sort((a, b) => b.outlierCount - a.outlierCount);
    return { items, total: items.length, fields: items.map((stat) => stat.field) };
  }
  // The values of the finding: those whose rows are all in kept groups of repeated rows are not in it.
  const layer = getQualityLayer();
  const rowsOf = new Map((layer ? layer.idGroups.get(finding.field) : state.idDuplicateKeep.get(finding.field)?.duplicates) || []);
  const reported = listReportedIdRows(finding.field);
  const listed = reported && new Set(reported.rows);
  const items = (qualityOf("idDuplicates").find((item) => item.field === finding.field)?.values || [])
    .map((item) => ({ ...item, indexes: rowsOf.get(item.value) || [] }))
    .filter((item) => !listed || item.indexes.some((index) => listed.has(index)));
  return { items, total: finding.values, fields: [] };
}

function buildFindingGoHtml(position, field, check) {
  const words = Lpick(CHECKUP_FINDING_GO[check ? "check" : "fix"]);
  return `<button type="button" class="finding-go" data-finding-go="${position}" data-column="${state.fields.indexOf(field)}" aria-label="${escapeHtml(formatFindingGoLabel(words, field))}">${escapeHtml(words)}</button>`;
}

function buildFindingNameHtml(field) {
  return `<b class="finding-name" title="${escapeHtml(fieldName(field))}">${escapeHtml(fieldName(field))}</b>`;
}

function buildBlankLineHtml(profile, position) {
  return `<li class="finding-line">${buildFindingNameHtml(profile.field)}`
    + `<span class="finding-bar" aria-hidden="true"><span style="width: ${(profile.missingRate * 100).toFixed(2)}%"></span></span>`
    + `<span class="finding-figure">${escapeHtml(formatFindingBlanks(profile.missingCount, profile.missingRate))}</span>`
    + `${buildFindingGoHtml(position, profile.field, false)}</li>`;
}

function buildRangeLineHtml(stat, position) {
  const { from, to, spots } = readOutlierRange(stat);
  const words = formatFindingRange(stat);
  return `<li class="finding-line is-range">${buildFindingNameHtml(stat.field)}`
    + '<span class="finding-range"><span class="finding-track" aria-hidden="true">'
    // At the right end the least width stays inside.
    + `<span class="finding-usual" style="left: min(${from.toFixed(1)}%, 100% - 6px); width: ${Math.max(0, to - from).toFixed(1)}%"></span>`
    + `${spots.map((spot) => `<i style="left: ${spot}%"></i>`).join("")}</span>`
    + `<span class="finding-range-words">${words.map((word) => `<span>${escapeHtml(word)}</span>`).join(" ")}</span></span>`
    + `<span class="finding-figure">${escapeHtml(formatFindingCells(stat.outlierCount))}</span>`
    + `${buildFindingGoHtml(position, stat.field, true)}</li>`;
}

function buildIdLineHtml(item, position) {
  const known = item.indexes.map((index) => ({ index, line: checkupLineOf(index) })).filter(({ line }) => line !== null).slice(0, FINDING_ROW_NUMBER_LIMIT);
  const buttons = known.map(({ index, line }) => (
    `<button type="button" class="problem-line-button" data-finding-go="${position}" data-row="${index}" aria-label="${escapeHtml(formatDataRowButton(line))}">${escapeHtml(formatLineMark(line, true))}</button>`
  ));
  // The words around the buttons; a table without row numbers says how many rows.
  const rows = buttons.length ? formatFindingRows(known.map(({ line }) => line), buttons, item.count > buttons.length) : escapeHtml(formatCheckupRows(item.count));
  return `<li class="finding-line is-id"><span class="finding-value"><span class="checkup-sample" title="${escapeHtml(item.value)}">${checkupSampleHtml(item.value)}</span></span>`
    + `<span class="finding-rows">${rows}</span><span class="finding-figure">${escapeHtml(formatFindingSameRows(item))}</span></li>`;
}

// A column of 像是填错的格: one of its cells and why, laid out as a range.
function buildMistypedLineHtml(item, position) {
  return `<li class="finding-line is-range">${buildFindingNameHtml(item.field)}`
    + `<span class="finding-reason"><span class="checkup-sample">${checkupSampleHtml(formatFindingSample(item.sample))}</span> ${escapeHtml(formatMistypedReason(item))}</span>`
    + `<span class="finding-figure">${escapeHtml(formatFindingCells(item.count))}</span>`
    + `${buildFindingGoHtml(position, item.field, true)}</li>`;
}

// What is under the title of an open finding.
function buildFindingBodyHtml(finding, position) {
  const { items, total, fields } = listFindingItems(finding);
  const build = { blanks: buildBlankLineHtml, outliers: buildRangeLineHtml, mistyped: buildMistypedLineHtml, idDuplicate: buildIdLineHtml }[finding.kind];
  const shown = state.openFindings.get(findingKeyOf(finding)) === "all" ? items : items.slice(0, FINDING_LINE_LIMIT);
  const rest = total - shown.length;
  const next = fields.slice(shown.length, shown.length + FINDING_NAME_LIMIT);
  const more = rest <= 0 ? "" : shown.length < items.length
    ? `<button type="button" class="finding-go" data-finding-more="${position}">${escapeHtml(finding.kind === "idDuplicate" ? formatFindingMoreValues(rest) : formatFindingMoreColumns(rest, next))}</button>`
    : `<span>${escapeHtml(formatFindingNotListed(rest))}</span>`;
  const each = finding.kind === "idDuplicate" ? `<button type="button" class="finding-go finding-each" data-checkup-finding="${position}">${escapeHtml(Lpick(CHECKUP_FINDING_EACH))}</button>` : "";
  return `<div class="finding-body" id="findingBody${position}"><ul class="finding-lines">${shown.map((item) => build(item, position)).join("")}</ul>`
    + `${more || each ? `<p class="finding-foot">${more}${each}</p>` : ""}</div>`;
}

// 像是空值的写法 that may be real values, and 乱码 that can be restored: two buttons, look at each or change them
// together (name and text: the second one's).
function buildPairFindingHtml(position, title, words, batchName, batchText) {
  const button = (name, text) => `<button type="button" class="finding-go" ${name}="${position}" aria-label="${escapeHtml(formatFindingButtonLabel(text, title))}">${escapeHtml(text)}</button>`;
  return `<div class="checkup-finding is-pair" data-checkup-finding="${position}">${words}<span class="finding-pair">`
    + `${button("data-checkup-finding", Lpick(CHECKUP_FINDING_GO.check))}${button(batchName, batchText)}</span></div>`;
}

// Whether the panel of 一起改… on 像是空值的写法 that may be real has a line: every cell of it may be kept on 认不出's
// card. Asked once a check (refreshCheckupSummary()), of the panel itself.
function hasMaybeBatch() {
  const listed = (state.checkupOthers || []).some((finding) => finding.kind === "maybe");
  return listed && buildBatchPanel("placeholder", null, createKeptCheck("placeholder"), "maybe").rows.length > 0;
}

// One finding: a button that goes to the 数据 module, or one that opens it here. The first element with
// data-checkup-finding is the whole of it (回到… flashes it).
function buildFindingHtml(finding, position) {
  const { title, note } = describeFinding(finding);
  const words = `<b class="checkup-finding-title">${escapeHtml(title)}</b><span class="checkup-finding-note">${escapeHtml(note)}</span>`;
  const go = (name) => `<span class="checkup-finding-go">${escapeHtml(Lpick(CHECKUP_FINDING_GO[name]))}</span>`;
  if (finding.kind === "maybe" && state.maybeBatch) return buildPairFindingHtml(position, title, words, "data-finding-batch", Lpick(CHECKUP_FINDING_BATCH));
  if (finding.kind === "garbled" && finding.restore) return buildPairFindingHtml(position, title, words, "data-finding-restore", Lpick(CHECKUP_FINDING_RESTORE));
  if (!isFindingFoldable(finding)) {
    return `<button type="button" class="checkup-finding" data-checkup-finding="${position}">${words}${go(isFindingOnCard(finding) ? "view" : CHECKUP_FINDING_GO_OF[finding.kind])}</button>`;
  }
  const open = state.openFindings.has(findingKeyOf(finding));
  return `<div class="finding-fold" data-checkup-finding="${position}">`
    + `<button type="button" class="checkup-finding is-fold" data-finding-toggle="${position}" aria-expanded="${open}"${open ? ` aria-controls="findingBody${position}"` : ""}>${words}${go(open ? "collapse" : "expand")}</button>`
    + `${open ? buildFindingBodyHtml(finding, position) : ""}</div>`;
}

function renderCheckupOthers(summary) {
  const findings = summary ? state.checkupOthers || [] : [];
  dom.checkupOthers.classList.toggle("hidden", !findings.length);
  // With nothing to fix there are no rows above to compare with.
  dom.checkupOthersNote.textContent = findings.length && summary.rowCount ? formatCheckupOthersNote(summary.rowCount) : "";
  dom.checkupOthersList.innerHTML = findings.map(buildFindingHtml).join("");
}

// 展开 / 收起; the button is drawn again, the focus stays on it.
function toggleFinding(finding, position) {
  const key = findingKeyOf(finding);
  if (!state.openFindings.delete(key)) state.openFindings.set(key, "some");
  renderCheckupOthers(state.checkupSummary);
  dom.checkupOthersList.querySelector?.(`[data-finding-toggle="${position}"]`)?.focus?.({ preventScroll: true });
}

// Every line; the button goes, so the focus moves to the first line that was not shown.
function showWholeFinding(finding, position) {
  state.openFindings.set(findingKeyOf(finding), "all");
  renderCheckupOthers(state.checkupSummary);
  dom.checkupOthersList.querySelector?.(`#findingBody${position} li:nth-child(${FINDING_LINE_LIMIT + 1}) button`)?.focus?.({ preventScroll: true });
}

// A finding opens here, opens the 一起改 or the 还原 panel, or goes to the bar of the 数据 module: at its places or columns, at one column of it, or at a row.
function handleCheckupFindingClick(event) {
  const button = event.target.closest("button[data-checkup-finding], button[data-finding-toggle], button[data-finding-more], button[data-finding-go], button[data-finding-batch], button[data-finding-restore]");
  if (!button) return;
  const { checkupFinding, findingToggle, findingMore, findingGo, findingBatch, findingRestore, column, row } = button.dataset;
  const position = Number(findingToggle ?? findingMore ?? findingGo ?? findingBatch ?? findingRestore ?? checkupFinding);
  const finding = (state.checkupOthers || [])[position];
  if (!finding) return;
  if (findingToggle !== undefined) toggleFinding(finding, position);
  else if (findingMore !== undefined) showWholeFinding(finding, position);
  else if (findingBatch !== undefined) openDataBatch("placeholder", { module: "overviewSection", kind: "placeholder", tier: "maybe" });
  else if (findingRestore !== undefined) openDataBatch("garbled", { module: "overviewSection", kind: "garbled" });
  else if (row !== undefined) openDataJump({ finding, index: Number(row), field: finding.field });
  else if (column !== undefined) openDataJump({ finding, category: { kind: FINDING_COLUMN_KINDS[finding.kind], field: state.fields[Number(column)] } });
  else openDataJump({ finding });
}
