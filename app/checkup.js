// 体检结果页：大数字和比例条、卡片、其他发现、查过的项目、已处理、提示条。

// v3.4.0: the checkup's big number, its bar and the legend, drawn from state.checkupSummary (made on
// commit, rebuild and rows left out). The bar has one segment per kind
// of the rows of that kind alone, one for the rows of two or more kinds, then the rows with no
// problem; each at least 6 px wide (style.css), so widths follow the rows only roughly.
function renderCheckup() {
  const summary = state.checkupSummary;
  dom.checkupPanel.classList.toggle("hidden", !summary);
  if (!summary) {
    dom.checkupTotal.innerHTML = "";
    dom.checkupBar.innerHTML = "";
    dom.checkupLegend.innerHTML = "";
    renderCheckupCards(null);
    renderCheckupChecked(null);
    renderCheckupHandled(null);
    renderCheckupOthers(null);
    return;
  }
  dom.checkupTotal.innerHTML = summary.rowCount
    ? `<span class="checkup-total-number">${formatInteger(summary.rowCount)}</span> <span class="checkup-total-label">${escapeHtml(formatCheckupTotalLabel(summary.rowCount))}</span>`
    : (() => {
      // Nothing needs attention: board orig-04's line, without the bar and the legend.
      const clean = formatCheckupClean(summary.total);
      return `<span class="checkup-clean-icon" aria-hidden="true"></span><span class="checkup-clean"><span class="checkup-total-label">${escapeHtml(clean.title)}</span><span class="checkup-clean-note">${escapeHtml(clean.note)}</span></span>`;
    })();
  dom.checkupLegend.classList.toggle("hidden", !summary.rowCount);
  dom.checkupBar.classList.toggle("hidden", !summary.rowCount);
  dom.checkupBar.innerHTML = summary.rowCount
    ? summary.segments.filter((segment) => segment.rows > 0).map((segment) => {
      const label = escapeHtml(formatCheckupSegment(segment.kind, segment.rows));
      return `<span class="checkup-segment" data-kind="${segment.kind}" role="img" title="${label}" aria-label="${label}" style="flex-grow: ${segment.rows}"></span>`;
    }).join("")
    : "";
  dom.checkupLegend.innerHTML = formatCheckupLegend(summary).map(([label, rows, multi]) => (
    `<span class="checkup-legend-item${multi ? " is-multi" : ""}">${escapeHtml(label)} <b>${escapeHtml(formatCheckupRows(rows))}</b></span>`
  )).join("");
  renderCheckupCards(summary);
  renderCheckupChecked(summary);
  renderCheckupHandled(summary);
  renderCheckupOthers(summary);
}

// v3.4.0 commit 4: the icons of the cards (16 px strokes, as on the boards).
const CHECKUP_ICON_PATHS = Object.freeze({
  suspectedTotal: '<path d="M12 3H4l4.5 5L4 13h8"/>',
  duplicateRows: '<path d="M3 6.5h7v7H3zM6 6.5V3h7v7h-3"/>',
  formulaError: '<path d="M9.5 2.5c-1.6 0-2 1-2.3 2.6L6 12c-.3 1.4-.8 1.8-2 1.8M4.5 6.5h5M9.5 8.5l3.5 4M13 8.5l-3.5 4"/>',
  conversion: '<path d="M5.6 5.6a2.4 2.4 0 1 1 3.3 2.2c-.6.3-.9.8-.9 1.4V10M8 12.6v.2"/>',
  placeholder: '<path d="M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z" stroke-dasharray="2.4 2"/>',
  dateStyle: '<path d="M2.5 4.5h11v9h-11zM2.5 7.5h11M5.5 2.5v3M10.5 2.5v3"/>',
  lookAlike: '<path d="M2.5 6v4h11V6"/>',
  parseWarnings: '<path d="M8 2.5l6 10.5H2zM8 6.5v3M8 11.4v.2"/>'
});

const CHECKUP_LINE_LIMIT = 5;
const CHECKUP_GROUP_LINE_LIMIT = 4;

function checkupLineOf(index) {
  return getSourceRowNumber(state.rows[index]);
}

// File rows (numbers) of the first indexes, and whether there are more.
function checkupLines(indexes, limit) {
  const lines = indexes.map(checkupLineOf).filter((line) => line !== null);
  return { lines: lines.slice(0, limit), more: lines.length > limit };
}

// The fields of a kind's cells by cell count (most first, then field order), with their cells.
function checkupFieldsByCount(cells) {
  const byField = new Map();
  cells.forEach((cell) => {
    if (!byField.has(cell.field)) byField.set(cell.field, []);
    byField.get(cell.field).push(cell);
  });
  return [...byField.entries()].map(([field, list]) => ({ field, cells: list })).sort((a, b) => b.cells.length - a.cells.length);
}

// 查看 (R12, v3.4.0 commit 4): it opens the first field's category (the kind's, without fields).
// The button names a number only when the viewer lists exactly the card's rows there:
// 查看这一行 / 查看这 N 行; otherwise only the field (查看「金额」), or, over several fields,
// 查看「利润率」等 4 列. Kinds without fields whose viewer lists other rows: 查看这些行.
function checkupViewAction(kind, cells, rowCount) {
  const fields = checkupFieldsByCount(cells.filter((cell) => cell.field !== null));
  const category = fields.length ? { kind, field: fields[0].field } : { kind };
  if (fields.length > 1) return { type: "view", category, view: { mode: "fields", field: fields[0].field, count: fields.length } };
  const cardRows = fields.length ? new Set(fields[0].cells.map((cell) => cell.index)).size : rowCount;
  const listed = checkupViewedRowCount(category, cardRows);
  if (listed === cardRows) return { type: "view", category, view: { mode: "rows", count: cardRows } };
  return { type: "view", category, view: fields.length ? { mode: "field", field: fields[0].field } : { mode: "generic" } };
}

// How many rows the viewer lists for a card's category (listProblemRows()'s distinct rows), without
// listing them: the card's rows (cardRows, the rows counted in the analysis) and the rows left out
// that the viewer lists too, or the lists the summary keeps. Only the kinds with a 查看 card.
function checkupViewedRowCount(category, cardRows) {
  const scans = state.formatScans;
  // v3.4.1: the viewer lists the rows in analysis only, so the rows left out add nothing.
  const excluded = getQualityLayer() ? [] : [...getExcludedIndexSet()];
  switch (category.kind) {
    case "suspectedTotal": return state.suspectedTotals.filter((item) => !isQualityExcluded(item.index)).length;
    case "conversion": return checkupConversionRows(getFieldProfile(category.field), scans).indexes.filter((index) => !isQualityExcluded(index)).length;
    case "lookAlike": return getQualityLookAlikeRows(category.field).length;
    case "formulaError":
      return cardRows + excluded.filter((index) => state.sourceFormulaErrors.get(state.rows[index])?.[category.field]).length;
    case "parseWarnings": {
      // File rows are unique, so the viewer's first row of a line is the row of that line.
      const lines = new Set(state.parseWarnings.map((warning) => warning.row).filter((line) => line !== null));
      return cardRows + excluded.filter((index) => lines.has(checkupLineOf(index))).length;
    }
    default: return 0;
  }
}

// The cells of the placeholder kind in row order (a stable sort by row), from the summary's runs: one
// field and key after another, each run in row order. Yields cells; nothing is read from the rows.
function* checkupCellsInRowOrder(cells, runs) {
  const heads = runs.map((run) => run.start);
  for (;;) {
    let best = -1;
    runs.forEach((run, position) => {
      if (heads[position] < run.end && (best < 0 || cells[heads[position]].index < cells[heads[best]].index)) best = position;
    });
    if (best < 0) return;
    yield cells[heads[best]];
    heads[best] += 1;
  }
}

// The runs of the placeholder kind's cells: { field, key, start, end } per field and key. A field and
// key never comes back after its run ends, so each end is found by doubling steps, then halving them,
// reading a few cells per run instead of all of them.
function checkupCellRuns(cells) {
  const runs = [];
  let start = 0;
  while (start < cells.length) {
    const { field, key } = cells[start];
    const same = (position) => cells[position].field === field && cells[position].key === key;
    let low = start;
    let step = 1;
    while (low + step < cells.length && same(low + step)) {
      low += step;
      step *= 2;
    }
    let high = Math.min(low + step, cells.length);
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (same(middle)) low = middle;
      else high = middle;
    }
    runs.push({ field, key, start, end: low + 1 });
    start = low + 1;
  }
  return runs;
}

// The distinct keys of some runs, in the order of their first row (ties: run order).
function checkupKeysInRowOrder(cells, runs) {
  return [...new Set(runs.slice().sort((a, b) => cells[a.start].index - cells[b.start].index).map((run) => run.key))];
}

// What each card shows, made with the checkup counts (refreshCheckupSummary(): commit, rebuild,
// rows left out or brought back, placeholders treated as blank or not) and kept in
// state.checkupCards: only figures, file rows and cell values, no sentence, so a language
// switch only writes the words again (buildCheckupCards()). samples: [{ line, value, form }], form
// "text" (as is), "visible" (formatVisibleText() when written) or "columns" (value is a count).
// v3.5.0: places, one per sample: { index, field } (field null for a whole row) where the sample's row
// number is shown, so it can open the 数据 module there, else null.
function buildCheckupCardData(summary) {
  if (!summary) return null;
  // v4.1.0 ②a: the cells as the page shows them (the samples are of counted rows: the same objects).
  const shown = getDisplayRows(state.rows);
  return summary.kinds.map((item) => {
    const card = { kind: item.kind, rows: item.rows.length, others: item.otherKindRows, affects: item.affectsStatistics, samples: [], places: [], detail: null, action: null };
    const placesOf = (cells) => cells.map(({ index, field }) => ({ index, field }));
    // The rows of this kind, as a set, for the two kinds that need one (a large kind need not build it).
    const counted = () => new Set(item.rows);
    const text = (index, field) => ({ line: checkupLineOf(index), value: displayValue(shown[index][field]), form: "text" });
    switch (item.kind) {
      case "suspectedTotal": {
        const rows = counted();
        const total = state.suspectedTotals.find((entry) => rows.has(entry.index));
        const row = shown[total.index];
        const values = (total.matches[0]?.fields || []).slice(0, 2).map((field) => ({ line: null, value: displayValue(row[field]), form: "text" }));
        card.samples = [{ line: total.line, value: total.label, form: "text" }, ...values];
        card.places = [{ index: total.index, field: null }, ...values.map(() => null)];
        card.detail = { count: card.rows };
        // v4.1.0 ⑤ (V4): 一起改… deletes the rows; 不计入分析 is on the quality page and the bar's strip.
        card.action = { type: "batch" };
        break;
      }
      case "duplicateRows": {
        const rows = counted();
        const groups = (state.duplicateRowGroups || []).map((group) => group.filter((index) => rows.has(index))).filter((group) => group.length > 1);
        const shown = groups.length === 1 ? groups[0].slice(0, 2) : groups.slice(0, 2).map((group) => group[0]);
        card.samples = shown.map((index) => text(index, state.fields[0]));
        card.places = shown.map((index) => ({ index, field: null }));
        card.detail = { groups: groups.length, size: groups[0].length, ...checkupLines(groups.map((group) => group[0]), CHECKUP_GROUP_LINE_LIMIT) };
        card.action = { type: "batch" };
        break;
      }
      case "formulaError": {
        const byRow = item.cells.slice().sort((x, y) => x.index - y.index || state.fields.indexOf(x.field) - state.fields.indexOf(y.field));
        card.samples = byRow.slice(0, 3).map((cell) => ({ line: checkupLineOf(cell.index), value: state.sourceFormulaErrors.get(shown[cell.index])?.[cell.field] || "", form: "text" }));
        card.places = placesOf(byRow.slice(0, 3));
        card.detail = { fields: item.fields, cells: item.cells.length };
        // v4.1.0 ③ (spec 2.1): 逐个改 on the left, 一起改… on the right.
        card.action = { type: "batch" };
        break;
      }
      case "conversion": {
        const fields = checkupFieldsByCount(item.cells);
        // Samples and the example are values, not placeholder spellings of either tier, when there are
        // some: the first ones whose key (kept by the summary) is null.
        const values = (cells, count) => {
          const out = [];
          for (const cell of cells) {
            if (cell.key) continue;
            out.push(cell);
            if (out.length === count) break;
          }
          return out;
        };
        const firstCells = values(fields[0].cells, 2);
        const sampleCells = firstCells.length ? firstCells : fields[0].cells.slice(0, 2);
        card.samples = sampleCells.map((cell) => text(cell.index, cell.field));
        card.places = placesOf(sampleCells);
        card.detail = {
          parts: fields.map((entry) => ({
            field: entry.field,
            count: entry.cells.length,
            date: getFieldProfile(entry.field)?.typeKey === "date",
            example: displayValue(shown[(values(entry.cells, 1)[0] || entry.cells[0]).index][entry.field])
          }))
        };
        card.action = { type: "batch" };
        break;
      }
      case "placeholder": {
        // The summary's runs (one field and key each, in row order); no cell is read or sorted.
        const cells = item.cells;
        const runs = checkupCellRuns(cells);
        const first = (list, count) => {
          const out = [];
          for (const cell of checkupCellsInRowOrder(cells, list)) {
            out.push(cell);
            if (out.length === count) break;
          }
          return out;
        };
        const sampleCells = first(runs, 2);
        card.samples = sampleCells.map((cell) => text(cell.index, cell.field));
        card.places = placesOf(sampleCells);
        // A pending common spelling never reads as a number or a date (contract 17), so in a numeric
        // or a date column every one of its cells fails the column's type.
        const failingRuns = runs.filter((run) => {
          const profile = getFieldProfile(run.field);
          return Boolean(profile && getProfileConversionCheck(profile, profile.typeKey));
        });
        let failing = null;
        if (failingRuns.length) {
          // checkupLines() on the failing rows: the first file rows, and whether there are more.
          const lines = [];
          let firstCell = null;
          for (const cell of checkupCellsInRowOrder(cells, failingRuns)) {
            firstCell = firstCell || cell;
            const line = checkupLineOf(cell.index);
            if (line !== null) lines.push(line);
            if (lines.length > CHECKUP_GROUP_LINE_LIMIT) break;
          }
          failing = {
            lines: lines.slice(0, CHECKUP_GROUP_LINE_LIMIT),
            more: lines.length > CHECKUP_GROUP_LINE_LIMIT,
            keys: checkupKeysInRowOrder(cells, failingRuns),
            date: getFieldProfile(firstCell.field)?.typeKey === "date"
          };
        }
        card.detail = { keys: checkupKeysInRowOrder(cells, runs), failing };
        // v4.1.0 ③ (V3): 一起改… really blanks them; 按空值处理 stays on the quality page only.
        card.action = { type: "batch" };
        break;
      }
      case "dateStyle": {
        const [first, ...rest] = item.fields.map((field) => qualityOf("dateStyles").find((entry) => entry.field === field));
        card.samples = first.styles.slice(1, 3).map((style) => ({ line: null, value: style.sample, form: "text" }));
        card.places = card.samples.map(() => null);
        card.detail = {
          ...checkupLines(item.cells.filter((cell) => cell.field === first.field).map((cell) => cell.index), CHECKUP_LINE_LIMIT),
          mainCount: first.styles[0].count,
          mainSample: first.styles[0].sample,
          others: rest.map((entry) => ({ field: entry.field, count: item.cells.filter((cell) => cell.field === entry.field).length }))
        };
        // v4.1.0 ④ (spec 2.2): the column's dates in one writing, in the 一起改 panel.
        card.action = { type: "batch" };
        break;
      }
      case "lookAlike": {
        card.samples = item.cells.slice(0, 2).map((cell) => ({ line: checkupLineOf(cell.index), value: shown[cell.index][cell.field], form: "visible" }));
        card.places = placesOf(item.cells.slice(0, 2));
        const parts = item.fields.map((field) => {
          const summaryOfField = qualityOf("lookAlikes").find((entry) => entry.field === field);
          const group = summaryOfField.groups[0];
          if (group) {
            const main = lookAlikeMainText(group);
            // A writing that differs from the main one; a tied group shows its second writing.
            const example = (main === null ? group.variants[1] : group.variants.find((variant) => variant.text !== main)).text;
            return { field, issue: group.reasons[0], example };
          }
          if (summaryOfField.edgeSpaceCount) {
            const edges = item.cells.filter((cell) => cell.field === field).map((cell) => shown[cell.index][field]).filter((value) => typeof value === "string" && hasEdgeWhitespace(value));
            const start = edges.some((value) => value !== value.trimStart());
            const end = edges.some((value) => value !== value.trimEnd());
            return { field, issue: start && end ? "edgeBoth" : start ? "edgeStart" : "edgeEnd", example: "" };
          }
          return { field, issue: "invisibleOnly", example: "" };
        });
        card.detail = { parts: parts.slice(0, 2), more: Math.max(0, parts.length - 2) };
        card.action = { type: "batch" };
        break;
      }
      case "parseWarnings": {
        const lines = new Set(item.rows.map(checkupLineOf));
        const warnings = state.parseWarnings.filter((warning) => warning.row !== null && lines.has(warning.row)).sort((x, y) => x.row - y.row);
        const first = warnings[0];
        // A row with too few columns shows how many it has; other issues have no short form.
        card.samples = first.code === "TooFewFields" && Number.isInteger(first.params?.cellCount) ? [{ line: first.row, value: first.params.cellCount, form: "columns" }] : [];
        card.places = card.samples.map(() => ({ index: item.rows.find((index) => checkupLineOf(index) === first.row), field: null }));
        const tooFew = warnings.every((warning) => warning.code === "TooFewFields" && Number.isInteger(warning.params?.headerCount) && warning.params.headerCount === first.params?.headerCount);
        card.detail = { rows: card.rows, headerCount: tooFew ? first.params.headerCount : null };
        card.action = checkupViewAction("parseWarnings", item.cells, card.rows);
        break;
      }
      default:
        break;
    }
    return card;
  });
}

// The checkup counts and the cards' figures, together (v3.4.0 commit 4).
function refreshCheckupSummary() {
  state.checkupSummary = buildCheckupSummary();
  state.checkupCards = buildCheckupCardData(state.checkupSummary);
  state.checkupOthers = state.checkupSummary ? buildCheckupOtherData() : null;
  state.checkupChecked = buildCheckupCheckedData(state.checkupSummary);
  state.checkupHandled = state.checkupSummary ? buildCheckupHandledData() : null;
  refreshDataView();
}

// The cards in the current language, from state.checkupCards: words only, no row is read.
function buildCheckupCards() {
  return (state.checkupCards || []).map((card) => {
    const detail = card.detail;
    const lines = (list) => list.map(formatInteger);
    let sentence = "";
    switch (card.kind) {
      case "suspectedTotal": sentence = formatCheckupTotalDetail(detail.count); break;
      case "duplicateRows": sentence = formatCheckupDuplicateDetail(detail.groups, detail.size, lines(detail.lines), detail.more); break;
      case "formulaError": sentence = formatCheckupFormulaDetail(detail.fields, detail.cells); break;
      case "conversion": sentence = formatCheckupConversionDetail(detail.parts); break;
      case "placeholder": sentence = formatCheckupPlaceholderDetail(detail.keys, detail.failing ? { lines: lines(detail.failing.lines), more: detail.failing.more, key: detail.failing.keys.join(Lpick(LIST_SEPARATOR)), date: detail.failing.date } : null); break;
      case "dateStyle": sentence = formatCheckupDateDetail(lines(detail.lines), detail.more, detail.mainCount, detail.mainSample, detail.others); break;
      case "lookAlike": sentence = formatCheckupLookAlikeDetail(detail.parts.map((part) => ({ ...part, example: formatVisibleText(part.example) })), detail.more); break;
      case "parseWarnings": sentence = formatCheckupReadingDetail(detail.rows, detail.headerCount); break;
      default: break;
    }
    const action = card.action;
    let label = "";
    if (action.type === "batch") label = Lpick(CHECKUP_BATCH_ACTION);
    // v4.1.0 ① (spec 1.1): a card whose action is to go to its places says 逐个改 (or its one place).
    else label = formatCheckupOneByOne(card.kind, checkupHasOnePlace(card.kind));
    const samples = card.samples.map((sample) => ({
      line: sample.line,
      text: sample.form === "columns" ? formatCheckupColumns(sample.value) : sample.form === "visible" ? formatVisibleText(sample.value) : sample.value
    }));
    return { kind: card.kind, rows: card.rows, others: card.others, affects: card.affects, samples, detail: sentence, action: { type: action.type, category: action.category, label } };
  });
}

// v4.1.0 ①: whether a card's kind has a single place (a cell, or a row), from the checkup's cells.
function checkupHasOnePlace(kind) {
  return state.checkupSummary?.kinds.find((item) => item.kind === kind)?.cells.length === 1;
}

// A sample's text: escaped, each shown space (␣) as a light element of its own, as on the boards.
function checkupSampleHtml(text) {
  return escapeHtml(text).split("␣").join('<span class="checkup-sample-space">␣</span>');
}

function renderCheckupCards(summary) {
  const cards = summary && summary.rowCount ? buildCheckupCards() : [];
  dom.checkupNeeds.classList.toggle("hidden", !cards.length);
  dom.checkupOverlap.textContent = cards.length && summary.multiRows ? formatCheckupOverlap(summary.rowCount) : "";
  dom.checkupCards.innerHTML = cards.map((card) => {
    const unit = formatCheckupUnit(card.rows);
    const samples = card.samples.map((sample, position) => ({ ...sample, position })).filter((sample) => sample.line !== null || sample.text !== "").map((sample) => (
      `${sample.line !== null ? `<button type="button" class="checkup-sample-line" data-checkup-action="sample" data-checkup-kind="${card.kind}" data-checkup-sample="${sample.position}" aria-label="${escapeHtml(formatDataRowButton(formatInteger(sample.line)))}">${escapeHtml(formatInteger(sample.line))}</button>` : ""}${sample.text !== "" ? `<span class="checkup-sample">${checkupSampleHtml(sample.text)}</span>` : ""}`
    )).join("");
    const action = card.action;
    const one = checkupHasOnePlace(card.kind);
    const label = action.type === "view" ? ` aria-label="${escapeHtml(formatCheckupOneByOneLabel(card.kind, one))}"` : action.type === "batch" ? ` aria-label="${escapeHtml(formatCheckupBatchLabel(card.kind))}"` : "";
    return `<article id="checkupCard-${card.kind}" class="checkup-card" data-kind="${card.kind}">`
      + '<div class="checkup-card-body">'
      + `<div class="checkup-card-head"><span class="checkup-card-icon" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${CHECKUP_ICON_PATHS[card.kind]}</svg></span>`
      + `<h4 class="checkup-card-title">${escapeHtml(Lpick(CHECKUP_KIND_NAMES[card.kind]))}</h4>`
      + `<p class="checkup-card-count"><b>${escapeHtml(formatInteger(card.rows))}</b><small>${escapeHtml(unit)}</small></p></div>`
      + (samples ? `<div class="checkup-samples">${samples}</div>` : "")
      + (card.affects ? `<span class="checkup-tag">${escapeHtml(Lpick(CHECKUP_AFFECTS_TAG))}</span>` : "")
      + `<p class="checkup-detail">${escapeHtml(card.detail)}</p>`
      + (card.others ? `<p class="checkup-others">${escapeHtml(formatCheckupOthers(card.others))}</p>` : "")
      + "</div>"
      // v3.5.0: a card whose own action is something else has a 查看 of its own, to the left (v4.1.0 ①: 逐个改).
      + (action.type === "view" ? "" : `<div class="checkup-card-foot"><button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="${card.kind}" aria-label="${escapeHtml(formatCheckupOneByOneLabel(card.kind, one))}">${escapeHtml(formatCheckupOneByOne(card.kind, one))}</button>`)
      + `<button class="checkup-action" type="button" data-checkup-action="${action.type}" data-checkup-kind="${card.kind}"${label}>${escapeHtml(action.label)}</button>`
      + (action.type === "view" ? "" : "</div>")
      + "</article>";
  }).join("");
}

// ---- v3.4.0 commit 5: 其他发现 (F, C3) and 查过的项目 (R21) ----
const CHECKUP_FINDING_LINE_LIMIT = 5;

// 其他发现: what the quality page found on every row that the checkup does not count, in the order
// of F1; only figures, file rows and values (the words are written when drawn). Made with the
// checkup counts (refreshCheckupSummary()), so a language switch reads no row. It scans
// no column: the ID rows come with state.idDuplicates and the outlier rows are kept per profile
// (checkupOutlierRows()). v3.4.1: the findings count the rows in analysis (the quality layer), so the
// rows left out are in none of them and no finding says they are left out (v3.4.0's half sentence, C3).
function buildCheckupOtherData() {
  const rows = state.rows;
  const qualityProfiles = getQualityProfiles();
  const rowTotal = getQualityRowCount();
  const totalSet = new Set(state.suspectedTotals.map((item) => item.index));
  const findings = [];
  // 编号重复: per ID field, its duplicate values' rows; "就是整行重复的…" when they are all duplicate rows.
  const duplicateRowSet = new Set((state.duplicateRowGroups || []).flat());
  qualityOf("idDuplicates").filter((item) => !item.mostlyRepeated && item.duplicateValueCount > 0).forEach((item) => {
    const sorted = qualityOf("idDuplicateRowIndexes").get(item.field) || [];
    findings.push({
      kind: "idDuplicate",
      field: item.field,
      values: item.duplicateValueCount,
      duplicateRows: sorted.length > 0 && sorted.every((index) => duplicateRowSet.has(index)),
      ...checkupLines(sorted, CHECKUP_FINDING_LINE_LIMIT)
    });
  });
  // 整列为空 and 空值 (the blanks of the other columns), as the quality page counts them.
  const emptyFields = qualityProfiles.filter((profile) => profile.typeKey !== "ignore" && rowTotal > 0 && profile.missingCount === rowTotal).map((profile) => profile.field);
  const blankProfiles = qualityProfiles.filter((profile) => profile.missingCount > 0 && !emptyFields.includes(profile.field) && !isFieldDropped(profile.field));
  const blankCount = blankProfiles.reduce((sum, profile) => sum + profile.missingCount, 0);
  if (emptyFields.length) findings.push({ kind: "emptyColumns", fields: emptyFields, rows: rowTotal, blanksBelow: blankCount > 0 });
  if (blankCount) {
    // On suspected total rows only? Then they are named; otherwise the two columns with the most.
    const blankRowsOf = (indexes) => {
      let cells = 0;
      const withBlanks = [];
      indexes.forEach((index) => {
        const count = blankProfiles.filter((profile) => isMissingOrConfirmed(rows[index][profile.field], profile.confirmedKeys)).length;
        cells += count;
        if (count) withBlanks.push(index);
      });
      return { cells, withBlanks };
    };
    const onTotals = blankRowsOf([...totalSet].filter((index) => !isQualityExcluded(index)));
    const top = blankProfiles.map((profile) => ({ field: profile.field, count: profile.missingCount })).sort((a, b) => b.count - a.count).slice(0, 2);
    findings.push({
      kind: "blanks",
      count: blankCount,
      fields: blankProfiles.map((profile) => profile.field),
      totalLines: onTotals.cells === blankCount ? onTotals.withBlanks.sort((a, b) => a - b).map(checkupLineOf).filter((line) => line !== null) : null,
      top
    });
  }
  // “无 / -” (the second tier of placeholder spellings, not treated as blank, columns not ignored).
  const maybe = qualityOf("placeholders").filter((entry) => entry.count > 0 && entry.tier !== "common" && !entry.confirmed && !entry.fieldIgnored);
  if (maybe.length) {
    findings.push({
      kind: "maybe",
      entries: maybe.map((entry) => ({ field: entry.field, key: entry.key, count: entry.count }))
    });
  }
  // 偏大或偏小: the quality page's statistics, read as listOutlierRows() reads them.
  const outlierParts = [];
  const outlierRows = [];
  let high = 0;
  let low = 0;
  getQualityNumericStats().filter((stat) => stat.outlierCount > 0).forEach((stat) => {
    const profile = getFieldProfile(stat.field);
    if (!profile) return;
    const found = checkupOutlierRows(profile, stat, state.formatScans);
    high += found.high;
    low += found.low;
    found.indexes.forEach((index) => {
      if (!isQualityExcluded(index)) outlierRows.push(index);
    });
    outlierParts.push({ field: stat.field, count: stat.outlierCount });
  });
  if (outlierParts.length) {
    const unique = [...new Set(outlierRows)];
    findings.push({
      kind: "outliers",
      parts: outlierParts,
      direction: low === 0 ? "high" : high === 0 ? "low" : "both",
      totalRows: unique.every((index) => totalSet.has(index)) ? unique.length : 0
    });
  }
  // 写着合计但对不上 (R7): the labelled rows of the last check that are not suspected totals.
  const unmatched = listUnmatchedTotalRows();
  if (unmatched.length) {
    findings.push({ kind: "labelMismatch", count: unmatched.length, indexes: unmatched, ...checkupLines(unmatched, CHECKUP_FINDING_LINE_LIMIT) });
  }
  if (qualityOf("constantFields").length) {
    findings.push({ kind: "constant", fields: qualityOf("constantFields").map((item) => ({ field: item.field, value: item.value, missingCount: item.missingCount })) });
  }
  if (qualityOf("numericLooking").length) {
    findings.push({ kind: "numericLooking", items: qualityOf("numericLooking").map((item) => ({ field: item.field, valueCount: item.valueCount, numericCount: item.numericCount })) });
  }
  const conflicts = buildNumberConversionSummary(state.profiles).filter((item) => item.conflictUnits.length);
  if (conflicts.length) findings.push({ kind: "unitConflict", items: conflicts.map((item) => ({ field: item.field, units: item.conflictUnits.map((unit) => unit.unit) })) });
  return findings;
}

// 查过的项目 (R21), only when nothing needs attention: the counted rows left out, the number
// columns and the date columns with their one writing (the scans the date styles keep).
function buildCheckupCheckedData(summary) {
  if (!summary || summary.rowCount) return null;
  const active = state.profiles.filter((profile) => profile.typeKey !== "ignore");
  return {
    excluded: countExcludedRows(),
    deleted: countDeletedRows(),
    numeric: active.filter((profile) => profile.typeKey === "numeric").length,
    dates: active.filter((profile) => profile.typeKey === "date").map((profile) => ({
      field: profile.field,
      // v4.1.0 ②a (spec 6.4): the counted rows' sample, through the getter (contract 25).
      sample: state.formatScans.dateStyles.get(profile.field)?.[0]?.sample ?? displayValue(getQualityProfile(profile.field)?.sampleValues?.[0] ?? "")
    }))
  };
}

function renderCheckupOthers(summary) {
  const findings = summary ? state.checkupOthers || [] : [];
  dom.checkupOthers.classList.toggle("hidden", !findings.length);
  // D6: with nothing to fix there are no rows above to compare with.
  dom.checkupOthersNote.textContent = findings.length && summary.rowCount ? formatCheckupOthersNote(summary.rowCount) : "";
  dom.checkupOthersList.innerHTML = findings.map((finding, position) => {
    const { title, note } = CHECKUP_FINDING_WORDS[finding.kind](finding);
    return `<button type="button" class="checkup-finding" data-checkup-finding="${position}"><b class="checkup-finding-title">${escapeHtml(title)}</b>`
      + `<span class="checkup-finding-note">${escapeHtml(note)}</span>`
      + `<span class="checkup-finding-tag">${escapeHtml(Lpick(CHECKUP_FINDING_TAGS[CHECKUP_FINDING_TAG_OF[finding.kind]]))}</span>`
      // v4.1.0 ① (spec 1.1): where it goes, in blue.
      + `<span class="checkup-finding-go">${escapeHtml(Lpick(CHECKUP_FINDING_GO[CHECKUP_FINDING_TAG_OF[finding.kind] === "check" ? "check" : "fix"]))}</span></button>`;
  }).join("");
}

function renderCheckupChecked(summary) {
  const data = summary && !summary.rowCount ? state.checkupChecked : null;
  dom.checkupChecked.classList.toggle("hidden", !data);
  dom.checkupOpenStats.classList.toggle("hidden", !data);
  dom.checkupCheckedList.innerHTML = data ? formatCheckupCheckedItems(data).map(([title, note]) => (
    `<li class="checkup-checked-item"><span class="checkup-check" aria-hidden="true"></span><b>${escapeHtml(title)}</b><span class="checkup-checked-note">${escapeHtml(note)}</span></li>`
  )).join("") : "";
}

// v3.5.1: a finding opens the bar of the 数据 module, at its places or its columns.
function handleCheckupFindingClick(event) {
  const button = event.target.closest("button[data-checkup-finding]");
  if (!button) return;
  const finding = (state.checkupOthers || [])[Number(button.dataset.checkupFinding)];
  if (finding) openDataJump({ finding });
}

// ---- v3.4.0 commit 6: card actions, the toast and 已处理 (G) ----
// Facts of rows left out of one kind, for the toast and 已处理: { count, lines, more } (the first
// five file rows), and for duplicate rows the groups they come from and, with one group, its kept row.
function checkupExclusionFacts(kind, indexes) {
  const sorted = [...indexes].sort((a, b) => a - b);
  const facts = { count: sorted.length, ...checkupLines(sorted, CHECKUP_FINDING_LINE_LIMIT), groups: 0, kept: null };
  if (kind === "duplicateRows") {
    const out = new Set(sorted);
    const groups = (state.duplicateRowGroups || []).filter((group) => group.some((index) => out.has(index)));
    facts.groups = groups.length;
    if (groups.length === 1) facts.kept = checkupLineOf(groups[0][0]);
  }
  return facts;
}

// The rows of a kind left out now (as setRowExclusion() reads them).
function getExcludedRowsOf(kind) {
  return state.exclusionSourceRows === state.rows ? state.excludedRows[kind] : [];
}

// 已处理: the rows left out (per kind) and the cells treated as blank (every confirmed spelling: their
// cells come from the kept placeholder scans, one field and key after another), or null when nothing
// is. Made with the checkup counts, so a language switch reads no row.
function buildCheckupHandledData() {
  const data = { suspectedTotal: null, duplicateRows: null, placeholder: null };
  ["suspectedTotal", "duplicateRows"].forEach((kind) => {
    const indexes = getExcludedRowsOf(kind);
    if (indexes.length) data[kind] = checkupExclusionFacts(kind, indexes);
  });
  // v3.4.1: the cells of the rows in analysis (a spelling only the left-out rows hold has count 0).
  const confirmed = qualityOf("placeholders").filter((entry) => entry.confirmed && entry.count);
  if (confirmed.length) {
    // Each spelling once, by its first row (ties: the order of the quality page's list).
    const firsts = new Map();
    confirmed.forEach((entry) => {
      const cells = checkupPlaceholderCells(entry.field, state.formatScans);
      const indexes = cells.indexes.filter((index, position) => cells.keys[position] === entry.key);
      const known = firsts.get(entry.key);
      if (known) known.indexes.push(...indexes);
      else firsts.set(entry.key, { key: entry.key, indexes });
    });
    const keys = [...firsts.values()].map((item) => ({ key: item.key, indexes: item.indexes.sort((a, b) => a - b) }))
      .sort((a, b) => (a.indexes[0] ?? Infinity) - (b.indexes[0] ?? Infinity));
    data.placeholder = {
      count: confirmed.reduce((sum, entry) => sum + entry.count, 0),
      keys: keys.slice(0, 3).map((item) => ({ key: item.key, ...checkupLines(item.indexes, 3) })),
      moreKeys: keys.length > 3
    };
  }
  return data.suspectedTotal || data.duplicateRows || data.placeholder ? data : null;
}

function renderCheckupHandled(summary) {
  const items = summary && state.checkupHandled ? formatCheckupHandledItems(state.checkupHandled) : [];
  // ⑨ (spec 5.3): the 数据 module's changes on top, with 查看改动; none without a change.
  const changes = summary && state.rows.length ? describeCheckedTableChanges() : { count: 0 };
  dom.checkupHandledSection.classList.toggle("hidden", !items.length && !changes.count);
  const changesItem = changes.count
    ? `<li class="checkup-handled-item"><span class="checkup-check" aria-hidden="true"></span><span class="checkup-handled-text"><b>${escapeHtml(formatCheckupTableChanges(changes))}</b></span>`
      + `<button type="button" class="secondary-button checkup-handled-undo" data-checkup-changes="open">${escapeHtml(Lpick(CHECKUP_SEE_CHANGES))}</button></li>`
    : "";
  dom.checkupHandled.innerHTML = changesItem + items.map((item) => {
    const label = item.kind === "placeholder" ? formatCheckupTreatUndoLabel(state.checkupHandled.placeholder.count) : exclusionUndoLabel(item.kind);
    return `<li class="checkup-handled-item"><span class="checkup-check" aria-hidden="true"></span><span class="checkup-handled-text"><b>${escapeHtml(item.title)}</b><span class="checkup-handled-note">${escapeHtml(item.note)}</span></span>`
      + `<button type="button" class="secondary-button checkup-handled-undo" data-checkup-undo="${item.kind}" aria-label="${escapeHtml(label)}">${escapeHtml(L("撤销", "Undo"))}</button></li>`;
  }).join("");
}

// The toast (G3): only the last first-screen operation, with 撤销 when it changed something (undo is
// the operation that takes it back). role="status" on its text; the focus stays where it was (R16).
// A language switch writes it again (a one-off message). Empty: it folds away.
function writeCheckupToast(message, tone = "", undo = null) {
  writeOneOffMessage(dom.checkupToastText, "checkup-toast-text", message, tone);
  const shown = Boolean(dom.checkupToastText.textContent);
  state.checkupToast = shown && undo ? { undo } : null;
  dom.checkupToast.classList.toggle("is-empty", !shown);
  dom.checkupToast.dataset.tone = shown ? tone : "";
  dom.checkupToastUndo.classList.toggle("hidden", !state.checkupToast);
}

// A new import, another worksheet or another module: the toast goes; 已处理 stays (it is state).
function clearCheckupToast() {
  writeCheckupToast("");
}

function undoCheckupToast() {
  const toast = state.checkupToast;
  if (toast) toast.undo();
}

// 不计入分析 / 撤销 from the first screen: setRowExclusion() with the toast for its refusal.
function setCheckupExclusion(kind, on) {
  const before = state.checkupSummary ? state.checkupSummary.rowCount : 0;
  const leftOutBefore = getExcludedRowsOf(kind);
  const refuse = (message, tone) => writeCheckupToast(message, tone);
  if (!setRowExclusion(kind, on, refuse)) return false;
  const facts = checkupExclusionFacts(kind, on ? getExcludedRowsOf(kind) : leftOutBefore);
  const after = state.checkupSummary ? state.checkupSummary.rowCount : 0;
  writeCheckupToast(() => `${formatCheckupExclusionToast(kind, facts, on)}${L("", " ")}${formatCheckupRowsChange(before, after)}`, "success", () => setCheckupExclusion(kind, !on));
  return true;
}

// Confirmed placeholder keys per field, copied.
function copyPlaceholderConfirmations() {
  return Object.fromEntries(Object.entries(state.placeholderConfirmations).map(([field, keys]) => [field, [...keys]]));
}

// The cells treated as blank now (every confirmed spelling).
function countTreatedCells() {
  return qualityOf("placeholders").filter((entry) => entry.confirmed).reduce((sum, entry) => sum + entry.count, 0);
}

// The confirmations become target (field -> keys) from the first screen: updatePlaceholderConfirmations()
// with the toast, no focus moved. on: cells were treated as blank (count of them), or no longer.
// The toast's 撤销 sets the confirmations back. The quality page's message stays as it was.
function setCheckupConfirmations(target, count, on) {
  const before = state.checkupSummary ? state.checkupSummary.rowCount : 0;
  const previous = copyPlaceholderConfirmations();
  const message = () => `${formatCheckupTreatToast(count, on)}${L("", " ")}${formatCheckupRowsChange(before, state.checkupSummary ? state.checkupSummary.rowCount : 0)}`;
  const setMessage = (text, tone) => writeCheckupToast(text, tone, tone === "success" ? () => setCheckupConfirmations(previous, count, !on) : null);
  const keysByField = Object.create(null);
  new Set([...Object.keys(previous), ...Object.keys(target)]).forEach((field) => {
    keysByField[field] = target[field] ? [...target[field]] : [];
  });
  return updatePlaceholderConfirmations(keysByField, message, { setMessage, focus: false });
}

// 已处理's 撤销 (bound in script.js).
function handleCheckupHandledClick(event) {
  const button = event.target.closest("button[data-checkup-undo], button[data-checkup-changes]");
  if (!button) return;
  // ⑨: 查看改动 (the first line's button).
  if (button.dataset.checkupChanges !== undefined) {
    openDataChangesFromCheckup();
    return;
  }
  const kind = button.dataset.checkupUndo;
  if (kind === "placeholder") setCheckupConfirmations({}, countTreatedCells(), false);
  else setCheckupExclusion(kind, false);
}

// ⑨: 查看改动 opens the 数据 module with the list of the changes open.
function openDataChangesFromCheckup() {
  showModule("dataSection");
  if (document.body.dataset.module !== "dataSection") return;
  toggleDataChangeList(true);
}

// v3.4.1: the card a segment leads to flashes for a second (.is-flash, style.css). The class is
// taken off and read back first, so a second click starts the animation again; a timer takes it off
// (with reduced motion there is no animation to end); a click before it ends clears it. The focus
// stays where it was. The pending timer is kept on the function (no load-time state).
function flashCheckupCard(card) {
  card.classList.remove("is-flash");
  void card.offsetWidth;
  card.classList.add("is-flash");
  if (flashCheckupCard.pending) {
    clearTimeout(flashCheckupCard.pending.timer);
    if (flashCheckupCard.pending.card !== card) flashCheckupCard.pending.card.classList.remove("is-flash");
  }
  const pending = { card, timer: null };
  pending.timer = setTimeout(() => {
    card.classList.remove("is-flash");
    if (flashCheckupCard.pending === pending) flashCheckupCard.pending = null;
  }, 1000);
  flashCheckupCard.pending = pending;
}

// Clicks on the checkup (script.js binds the bar and the cards): a coloured segment scrolls to its
// card (the dark one to the first card with rows of several kinds); a card's action calls what the
// quality page and the export module call, with the toast and the refusals on the first screen.
function handleCheckupClick(event) {
  const segment = event.target.closest(".checkup-segment");
  if (segment) {
    const kind = segment.dataset.kind;
    const summary = state.checkupSummary;
    if (!summary || kind === "clean") return;
    const target = kind === "multi" ? summary.kinds.find((item) => item.otherKindRows > 0)?.kind : kind;
    const card = target && document.getElementById(`checkupCard-${target}`);
    if (card) {
      card.scrollIntoView({ block: "start" });
      flashCheckupCard(card);
    }
    return;
  }
  const button = event.target.closest("button[data-checkup-action]");
  if (!button || !state.checkupSummary) return;
  const card = buildCheckupCards().find((item) => item.kind === button.dataset.checkupKind);
  if (!card) return;
  // v3.5.0: a sample's row number and the second 查看 open the 数据 module, as 查看 does.
  if (button.dataset.checkupAction === "sample") {
    const place = state.checkupCards.find((item) => item.kind === card.kind)?.places[Number(button.dataset.checkupSample)];
    if (place) openDataJump({ cardKind: card.kind, index: place.index, field: place.field });
    return;
  }
  if (button.dataset.checkupAction === "open") {
    openDataJump({ cardKind: card.kind });
    return;
  }
  switch (card.action.type) {
    case "view":
      openDataJump({ cardKind: card.kind });
      break;
    case "batch":
      // v4.1.0 ③: the 一起改 panel over the 数据 table; 取消 and Esc come back to this button.
      openDataBatch(card.kind, { module: "overviewSection", kind: card.kind });
      break;
    default:
      break;
  }
}

// v3.0.0: a quality subsection's note shows its first line; 展开 / 收起 shows the rest. The text
// is all in the page either way.
function toggleSectionNote(event) {
  const button = event.target.closest(".note-toggle");
  if (!button) return;
  const expand = button.getAttribute("aria-expanded") !== "true";
  button.previousElementSibling.classList.toggle("is-expanded", expand);
  button.setAttribute("aria-expanded", String(expand));
  button.textContent = expand ? L("收起", "Collapse") : L("展开", "Expand");
}

// v3.0.0 dirty data: table cells are capped and cut (style.css); hovering one that is cut shows
// its full text. Added on hover, so the tables' HTML stays as it was.
function showTruncatedCellTitle(event) {
  const cell = event.target.closest(".table-wrap td, .table-wrap th");
  if (!cell || cell.title || cell.scrollWidth <= cell.clientWidth) return;
  cell.title = cell.textContent;
}

