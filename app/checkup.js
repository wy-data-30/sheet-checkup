// 数据体检页：大数字和比例条、卡片、其他发现的数、查过的项目、已处理、提示条。

// The checkup's big number, its bar and the legend, drawn from state.checkupSummary (made on
// commit, rebuild and 不用改). The bar has one segment per kind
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
      const clean = formatCheckupClean(summary.total, countAllKeptPlaces());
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

// The icons of the cards (16 px strokes, as on the boards).
const CHECKUP_ICON_PATHS = Object.freeze({
  suspectedTotal: '<path d="M12 3H4l4.5 5L4 13h8"/>',
  duplicateRows: '<path d="M3 6.5h7v7H3zM6 6.5V3h7v7h-3"/>',
  formulaError: '<path d="M9.5 2.5c-1.6 0-2 1-2.3 2.6L6 12c-.3 1.4-.8 1.8-2 1.8M4.5 6.5h5M9.5 8.5l3.5 4M13 8.5l-3.5 4"/>',
  conversion: '<path d="M5.6 5.6a2.4 2.4 0 1 1 3.3 2.2c-.6.3-.9.8-.9 1.4V10M8 12.6v.2"/>',
  cutNumber: '<path d="M2.5 5v6M5.5 5v6M8.5 5v6M11 8h.2M13.4 8h.2"/>',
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

// 查看: it opens the first field's category (the kind's, without fields).
// The button names a number only when the category's list has exactly the card's rows there:
// 查看这一行 / 查看这 N 行; otherwise only the field (查看「金额」), or, over several fields,
// 查看「利润率」等 4 列. Kinds without fields whose list has other rows: 查看这些行.
function checkupViewAction(kind, cells, rowCount) {
  const fields = checkupFieldsByCount(cells.filter((cell) => cell.field !== null));
  const category = fields.length ? { kind, field: fields[0].field } : { kind };
  if (fields.length > 1) return { type: "view", category, view: { mode: "fields", field: fields[0].field, count: fields.length } };
  const cardRows = fields.length ? new Set(fields[0].cells.map((cell) => cell.index)).size : rowCount;
  const listed = checkupViewedRowCount(category, cardRows);
  if (listed === cardRows) return { type: "view", category, view: { mode: "rows", count: cardRows } };
  return { type: "view", category, view: fields.length ? { mode: "field", field: fields[0].field } : { mode: "generic" } };
}

// How many rows a card's category lists (listProblemRows()'s distinct rows), without
// listing them: the card's rows (cardRows, the rows counted in the analysis) and the rows left out
// that it lists too, or the lists the summary keeps. Only the kinds with a 查看 card.
function checkupViewedRowCount(category, cardRows) {
  const scans = state.formatScans;
  // It lists the rows in analysis only, so the rows left out add nothing.
  const excluded = getQualityLayer() ? [] : [...getExcludedIndexSet()];
  switch (category.kind) {
    case "suspectedTotal": return state.suspectedTotals.filter((item) => !isQualityExcluded(item.index)).length;
    case "conversion": return checkupConversionRows(getFieldProfile(category.field), scans).indexes.filter((index) => !isQualityExcluded(index)).length;
    case "cutNumber": return qualityOf("cutNumbers").find((item) => item.field === category.field).indexes.length;
    case "lookAlike": return getQualityLookAlikeRows(category.field).length;
    case "formulaError":
      return cardRows + excluded.filter((index) => state.sourceFormulaErrors.get(state.rows[index])?.[category.field]).length;
    case "parseWarnings": {
      // File rows are unique, so the first row of a line is the row of that line.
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

// The cells of a field that are left out for their scale and those that are no number, with an example of each; {}
// when none is left out for it. second: those of the missing %, in a column with two currencies too. cells: { index, field, key }.
function splitScaleCells(entry, shown) {
  const reasons = listScaleReasons(getFieldProfile(entry.field));
  if (!reasons.length) return {};
  const textOf = (cell) => displayValue(shown[cell.index][entry.field]);
  let words = entry.cells;
  // A cell is left out for the first of its reasons.
  const [first, second] = reasons.map((scale) => {
    const left = new Set(words.filter((cell) => isLeftForScale(shown[cell.index][entry.field], scale)));
    words = words.filter((cell) => !left.has(cell));
    return left.size ? { scale, scaleCount: left.size, scaleExample: textOf([...left][0]) } : null;
  }).filter(Boolean);
  if (!first) return {};
  const word = words.find((cell) => !cell.key) || words[0];
  return { ...first, ...(second ? { second } : {}), wordCount: words.length, word: word ? textOf(word) : "" };
}

// What each card shows, made with the checkup counts (refreshCheckupSummary(): commit, rebuild,
// 不用改 and 重新提醒) and kept in
// state.checkupCards: only figures, file rows and cell values, no sentence, so a language
// switch only writes the words again (buildCheckupCards()). samples: [{ line, value, form }], form
// "text" (as is), "visible" (formatVisibleText() when written) or "columns" (value is a count).
// Places, one per sample: { index, field } (field null for a whole row) where the sample's row
// number is shown, so it can open the 数据 module there, else null.
function buildCheckupCardData(summary) {
  if (!summary) return null;
  // The cells as the page shows them (the samples are of counted rows: the same objects).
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
        const single = state.suspectedTotals.filter((entry) => rows.has(entry.index) && isSingleRowTotal(entry)).length;
        card.detail = { count: card.rows, first: total, single };
        // 一起改… deletes the rows.
        card.action = { type: "batch" };
        break;
      }
      case "duplicateRows": {
        const rows = counted();
        const groups = (state.duplicateRowGroups || []).map((group) => group.filter((index) => rows.has(index))).filter((group) => group.length > 1);
        const shown = groups.length === 1 ? groups[0].slice(0, 2) : groups.slice(0, 2).map((group) => group[0]);
        card.samples = shown.map((index) => text(index, state.fields[0]));
        card.places = shown.map((index) => ({ index, field: null }));
        // The first row of each group, and the added rows that repeat one.
        const firsts = groups.map((group) => group[0]);
        const added = groups.flatMap((group) => group.slice(1).filter(isAddedRow)).sort((a, b) => a - b);
        const named = [...firsts.slice(0, CHECKUP_GROUP_LINE_LIMIT), ...added.slice(0, CHECKUP_GROUP_LINE_LIMIT)].sort((a, b) => a - b);
        card.detail = { groups: groups.length, size: groups[0].length, ...checkupLines(named, named.length), more: firsts.length > CHECKUP_GROUP_LINE_LIMIT || added.length > CHECKUP_GROUP_LINE_LIMIT };
        card.action = { type: "batch" };
        break;
      }
      case "formulaError": {
        const byRow = item.cells.slice().sort((x, y) => x.index - y.index || state.fields.indexOf(x.field) - state.fields.indexOf(y.field));
        card.samples = byRow.slice(0, 3).map((cell) => ({ line: checkupLineOf(cell.index), value: state.sourceFormulaErrors.get(shown[cell.index])?.[cell.field] || "", form: "text" }));
        card.places = placesOf(byRow.slice(0, 3));
        card.detail = { fields: item.fields, cells: item.cells.length };
        // 逐个改 on the left, 一起改… on the right.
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
            example: displayValue(shown[(values(entry.cells, 1)[0] || entry.cells[0]).index][entry.field]),
            ...splitScaleCells(entry, shown)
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
        // A pending common spelling never reads as a number or a date, so in a numeric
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
        // 一起改… really blanks them.
        card.action = { type: "batch" };
        break;
      }
      case "cutNumber": {
        const fields = checkupFieldsByCount(item.cells);
        card.samples = fields[0].cells.slice(0, 2).map((cell) => text(cell.index, cell.field));
        card.places = placesOf(fields[0].cells.slice(0, 2));
        card.detail = { parts: fields.map((entry) => ({ field: entry.field, count: entry.cells.length })) };
        // The digits are lost: nothing to change together.
        card.action = checkupViewAction("cutNumber", item.cells, card.rows);
        break;
      }
      case "dateStyle": {
        const [first, ...rest] = item.fields.map((field) => qualityOf("dateStyles").find((entry) => entry.field === field));
        // With some of the kind kept (不用改), the samples come from the cells still on the card.
        const samples = countKeptPlaces("dateStyle") ? readRemainingDateSamples(item, first, shown) : first.styles.slice(1, 3).map((style) => style.sample);
        card.samples = samples.map((value) => ({ line: null, value, form: "text" }));
        card.places = card.samples.map(() => null);
        card.detail = {
          ...checkupLines(item.cells.filter((cell) => cell.field === first.field).map((cell) => cell.index), CHECKUP_LINE_LIMIT),
          mainCount: first.styles[0].count,
          mainSample: first.styles[0].sample,
          others: rest.map((entry) => ({ field: entry.field, count: item.cells.filter((cell) => cell.field === entry.field).length }))
        };
        // The column's dates in one writing, in the 一起改 panel.
        card.action = { type: "batch" };
        break;
      }
      case "lookAlike": {
        card.samples = item.cells.slice(0, 2).map((cell) => ({ line: checkupLineOf(cell.index), value: shown[cell.index][cell.field], form: "visible" }));
        card.places = placesOf(item.cells.slice(0, 2));
        const parts = item.fields.map((field) => {
          if (countKeptPlaces("lookAlike")) return readRemainingLookAlike(item, field, shown);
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
            return { field, issue: edgeSpaceIssue(edges), example: "" };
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

// Which end of some texts has the extra spaces.
function edgeSpaceIssue(texts) {
  const start = texts.some((value) => value !== value.trimStart());
  const end = texts.some((value) => value !== value.trimEnd());
  return start && end ? "edgeBoth" : start ? "edgeStart" : "edgeEnd";
}

// While some places of a kind are kept: the first cell on the card of each writing that is not the main one, in the
// order of the column's writings, at most two.
function readRemainingDateSamples(item, dateStyle, shown) {
  const { field } = dateStyle;
  const { indexes, keys } = state.formatScans.dateStyleRows.get(field);
  const onCard = new Set(item.cells.filter((cell) => cell.field === field).map((cell) => cell.index));
  const samples = new Map();
  indexes.forEach((index, position) => {
    if (onCard.has(index) && !samples.has(keys[position])) samples.set(keys[position], displayValue(shown[index][field]));
  });
  return dateStyle.styles.map((style) => samples.get(style.key)).filter((sample) => sample !== undefined).slice(0, 2);
}

// The same for 写法不一样: what is wrong in a column, from the cells on the card only: the first group with one of them
// written another way than its main writing, else their spaces, else cells of nothing but invisible characters.
function readRemainingLookAlike(item, field, shown) {
  const { groups, groupOf } = getQualityWritings(field);
  const texts = item.cells.filter((cell) => cell.field === field).map((cell) => String(shown[cell.index][field] ?? ""));
  let found = null;
  texts.forEach((text) => {
    const writing = text.trim();
    const position = groupOf.get(writing);
    if (position === undefined || lookAlikeMainText(groups[position]) === writing) return;
    if (!found || position < found.position) found = { position, writing };
  });
  if (found) {
    const group = groups[found.position];
    // Against the main writing; a group without one, against its other most frequent writing.
    const against = lookAlikeMainText(group) ?? group.variants.find((variant) => variant.text !== found.writing).text;
    return { field, issue: lookAlikeReasons([against, found.writing])[0], example: found.writing };
  }
  const edges = texts.filter(hasEdgeWhitespace);
  return { field, issue: edges.length ? edgeSpaceIssue(edges) : "invisibleOnly", example: "" };
}

// The checkup counts and the cards' figures, together. The kept places (kept.js) are left out while
// they are counted, and what was left out is noted in state.keptFound.
function refreshCheckupSummary() {
  const reader = createKeptReader();
  state.checkupSummary = buildCheckupSummary(reader);
  state.keptFound = reader.found;
  state.checkupCards = buildCheckupCardData(state.checkupSummary);
  state.checkupOthers = state.checkupSummary ? buildCheckupOtherData() : null;
  state.maybeBatch = hasMaybeBatch();
  state.checkupChecked = buildCheckupCheckedData(state.checkupSummary);
  refreshDataView();
}

// The cards in the current language, from state.checkupCards: words only, no row is read.
function buildCheckupCards() {
  return (state.checkupCards || []).map((card) => {
    const detail = card.detail;
    let sentence = "";
    switch (card.kind) {
      case "suspectedTotal": sentence = formatCheckupTotalDetail(detail.count, detail.first, detail.single); break;
      case "duplicateRows": sentence = formatCheckupDuplicateDetail(detail.groups, detail.size, detail.lines, detail.more); break;
      case "formulaError": sentence = formatCheckupFormulaDetail(detail.fields, detail.cells); break;
      case "conversion": sentence = formatCheckupConversionDetail(detail.parts); break;
      case "cutNumber": sentence = formatCheckupCutDetail(detail.parts); break;
      case "placeholder": sentence = formatCheckupPlaceholderDetail(detail.keys, detail.failing ? { lines: detail.failing.lines, more: detail.failing.more, key: detail.failing.keys.join(Lpick(LIST_SEPARATOR)), date: detail.failing.date } : null); break;
      case "dateStyle": sentence = formatCheckupDateDetail(detail.lines, detail.more, detail.mainCount, detail.mainSample, detail.others); break;
      case "lookAlike": sentence = formatCheckupLookAlikeDetail(detail.parts.map((part) => ({ ...part, example: formatVisibleText(part.example) })), detail.more); break;
      case "parseWarnings": sentence = formatCheckupReadingDetail(detail.rows, detail.headerCount); break;
      default: break;
    }
    const action = card.action;
    let label = "";
    if (action.type === "batch") label = Lpick(CHECKUP_BATCH_ACTION);
    // A card whose action is to go to its places says 逐个改 (or its one place).
    else label = formatCheckupOneByOne(card.kind, checkupHasOnePlace(card.kind));
    const samples = card.samples.map((sample) => ({
      line: sample.line,
      text: sample.form === "columns" ? formatCheckupColumns(sample.value) : sample.form === "visible" ? formatVisibleText(sample.value) : sample.value
    }));
    return { kind: card.kind, rows: card.rows, others: card.others, affects: card.affects, samples, detail: sentence, action: { type: action.type, category: action.category, label } };
  });
}

// Whether a card's kind has a single place (a cell, or a row), from the checkup's cells.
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
      `${sample.line !== null ? `<button type="button" class="checkup-sample-line" data-checkup-action="sample" data-checkup-kind="${card.kind}" data-checkup-sample="${sample.position}" aria-label="${escapeHtml(formatDataRowButton(sample.line))}">${escapeHtml(formatLineMark(sample.line, true))}</button>` : ""}${sample.text !== "" ? `<span class="checkup-sample">${checkupSampleHtml(sample.text)}</span>` : ""}`
    )).join("");
    const action = card.action;
    const one = checkupHasOnePlace(card.kind);
    const label = escapeHtml(action.type === "view" ? formatCheckupOneByOneLabel(card.kind, one) : formatCheckupBatchLabel(card.kind));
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
      // 逐个改 | 一起改… | 不用改; a card with nothing to change together: 去看 | 不用改.
      + '<div class="checkup-card-foot">'
      + (action.type === "view" ? "" : `<button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="${card.kind}" aria-label="${escapeHtml(formatCheckupOneByOneLabel(card.kind, one))}">${escapeHtml(formatCheckupOneByOne(card.kind, one))}</button>`)
      + `<button class="checkup-action" type="button" data-checkup-action="${action.type}" data-checkup-kind="${card.kind}" aria-label="${label}">${escapeHtml(action.label)}</button>`
      + `<button class="checkup-open-data checkup-keep" type="button" data-checkup-action="keep" data-checkup-kind="${card.kind}" aria-label="${escapeHtml(formatCheckupKeepLabel(card.kind))}">${escapeHtml(Lpick(CHECKUP_KEEP_ACTION))}</button></div>`
      + "</article>";
  }).join("");
}

// ---- 其他发现 and 查过的项目 ----
const CHECKUP_FINDING_LINE_LIMIT = 5;

// 其他发现: what the checks found on every row that the checkup does not count, in a fixed
// order; only figures, file rows and values (the words are written when drawn). Made with the
// checkup counts (refreshCheckupSummary()), so a language switch reads no row. It scans
// no column: the ID rows come with state.idDuplicates and the outlier rows are kept per profile
// (checkupOutlierRows()). The findings count the rows in analysis (the quality layer), so the
// rows not counted are in none of them. The duplicate IDs of rows in kept groups of repeated rows are left out.
function buildCheckupOtherData() {
  const rows = state.rows;
  const qualityProfiles = getQualityProfiles();
  const rowTotal = getQualityRowCount();
  const totalSet = new Set(state.suspectedTotals.map((item) => item.index));
  const findings = [];
  // 乱码 first: nothing else can be read until the text is right. restore: whether its panel has a line (a kept cell is
  // not in it).
  const garbled = qualityOf("garbled");
  if (garbled.length) {
    const fixable = garbled.filter((cell) => cell.fixed);
    const { text, fixed } = fixable[0] || garbled[0];
    findings.push({
      kind: "garbled", fields: [...new Set(garbled.map((cell) => cell.field))], count: garbled.length, fixable: fixable.length, text, fixed,
      restore: fixable.length > 0 && buildBatchPanel("garbled", null, createKeptCheck("garbled")).rows.length > 0
    });
  }
  // 像是填错的格: one finding for its three checks, a column each when opened.
  const mistyped = qualityOf("mistyped").map(({ field, why, cells, length, low, high }) => ({ field, why, length, low, high, count: cells.length, sample: cells[0][0] }));
  if (mistyped.length) findings.push({ kind: "mistyped", fields: mistyped.map((item) => item.field), items: mistyped, count: mistyped.reduce((sum, item) => sum + item.count, 0) });
  // 编号重复: per ID field, its duplicate values' rows; "就是整行重复的…" when they are all duplicate rows.
  const duplicateRowSet = new Set((state.duplicateRowGroups || []).flat());
  const onRows = [];
  qualityOf("idDuplicates").filter((item) => !item.mostlyRepeated && item.duplicateValueCount > 0).forEach((item) => {
    const reported = listReportedIdRows(item.field);
    if (reported && !reported.values) return;
    const sorted = reported ? reported.rows : qualityOf("idDuplicateRowIndexes").get(item.field) || [];
    const finding = {
      kind: "idDuplicate",
      field: item.field,
      values: reported ? reported.values : item.duplicateValueCount,
      duplicateRows: sorted.length > 0 && sorted.every((index) => duplicateRowSet.has(index)),
      ...checkupLines(sorted, CHECKUP_FINDING_LINE_LIMIT)
    };
    // The columns whose repeats are only the repeated rows are one finding, with all their rows; it goes to the first.
    if (finding.duplicateRows) onRows.push({ finding, sorted });
    if (!finding.duplicateRows || onRows.length === 1) findings.push(finding);
  });
  if (onRows.length > 1) {
    const all = [...new Set(onRows.flatMap(({ sorted }) => sorted))].sort((a, b) => a - b);
    Object.assign(onRows[0].finding, { fields: onRows.map(({ finding }) => finding.field), ...checkupLines(all, CHECKUP_FINDING_LINE_LIMIT) });
  }
  // 整列为空 and 空值 (the blanks of the other columns), as the quality results count them.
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
        const count = blankProfiles.filter((profile) => isMissing(rows[index][profile.field])).length;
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
  // “无 / -” (the second tier of placeholder spellings, columns not ignored).
  const maybe = qualityOf("placeholders").filter((entry) => entry.tier !== "common" && !entry.fieldIgnored);
  if (maybe.length) {
    findings.push({
      kind: "maybe",
      entries: maybe.map((entry) => ({ field: entry.field, key: entry.key, count: entry.count }))
    });
  }
  // 偏大或偏小: the quality statistics, read as listOutlierRows() reads them.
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
  // 写着合计但对不上: the labelled rows of the last check that are not suspected totals.
  const unmatched = listUnmatchedTotalRows();
  if (unmatched.length) {
    const kept = unmatched.filter((index) => state.keptTotals.includes(index)).length;
    findings.push({ kind: "labelMismatch", count: unmatched.length, indexes: unmatched, ...checkupLines(unmatched, CHECKUP_FINDING_LINE_LIMIT), ...(kept ? { kept } : {}) });
  }
  if (qualityOf("constantFields").length) {
    findings.push({ kind: "constant", fields: qualityOf("constantFields").map((item) => ({ field: item.field, value: item.value, missingCount: item.missingCount })) });
  }
  if (qualityOf("numericLooking").length) {
    findings.push({ kind: "numericLooking", items: qualityOf("numericLooking").map((item) => ({ field: item.field, valueCount: item.valueCount, numericCount: item.numericCount })) });
  }
  const conflicts = buildNumberConversionSummary(state.profiles).filter((item) => item.conflictUnits.length).map((item) => ({ field: item.field, units: item.conflictUnits.map((unit) => unit.unit) }));
  // No currency, or way of writing percents, that most of a column has (v4.6.0).
  conflicts.push(...listUnreadScales(state.profiles, new Set(conflicts.map((item) => item.field))));
  if (conflicts.length) findings.push({ kind: "unitConflict", items: conflicts });
  return findings;
}

// 查过的项目, only when nothing needs attention: the kinds with kept places, the number
// columns and the date columns with their one writing (the scans the date styles keep).
function buildCheckupCheckedData(summary) {
  if (!summary || summary.rowCount) return null;
  const active = state.profiles.filter((profile) => profile.typeKey !== "ignore");
  return {
    kept: Object.keys(state.keptFound?.places || {}),
    unread: active.some((profile) => (profile.typeKey === "numeric" || profile.typeKey === "date") && Boolean(state.keptFound?.blankFields.has(profile.field))),
    deleted: countDeletedRows(),
    numeric: active.filter((profile) => profile.typeKey === "numeric").length,
    dates: active.filter((profile) => profile.typeKey === "date").map((profile) => ({
      field: profile.field,
      // The counted rows' sample, through the getter.
      sample: state.formatScans.dateStyles.get(profile.field)?.[0]?.sample ?? displayValue(getQualityProfile(profile.field)?.sampleValues?.[0] ?? "")
    }))
  };
}

function renderCheckupChecked(summary) {
  const data = summary && !summary.rowCount ? state.checkupChecked : null;
  const items = data ? formatCheckupCheckedItems(data) : [];
  dom.checkupChecked.classList.toggle("hidden", !items.length);
  dom.checkupOpenStats.classList.toggle("hidden", !data);
  dom.checkupCheckedList.innerHTML = items.map(([title, note]) => (
    `<li class="checkup-checked-item"><span class="checkup-check" aria-hidden="true"></span><b>${escapeHtml(title)}</b><span class="checkup-checked-note">${escapeHtml(note)}</span></li>`
  )).join("");
}

// ---- Card actions, the toast and 已处理 ----
// All the places kept now.
function countAllKeptPlaces() {
  return CHECKUP_KINDS.reduce((sum, kind) => sum + countKeptPlaces(kind), 0);
}

// 已处理: the changes of the table, then one line per kind with places kept now.
function renderCheckupHandled(summary) {
  const items = summary ? CHECKUP_KINDS.filter(countKeptPlaces).map((kind) => ({ kind, ...formatKeptHandled(kind, countKeptPlaces(kind)) })) : [];
  // The 数据 module's changes on top, with 查看改动; none without a change.
  const changes = summary && state.rows.length ? describeCheckedTableChanges() : { count: 0 };
  dom.checkupHandledSection.classList.toggle("hidden", !items.length && !changes.count);
  const changesItem = changes.count
    ? `<li class="checkup-handled-item"><span class="checkup-check" aria-hidden="true"></span><span class="checkup-handled-text"><b>${escapeHtml(formatCheckupTableChanges(changes))}</b></span>`
      + `<button type="button" class="secondary-button checkup-handled-undo" data-checkup-changes="open">${escapeHtml(Lpick(CHECKUP_SEE_CHANGES))}</button></li>`
    : "";
  dom.checkupHandled.innerHTML = changesItem + items.map((item) => (
    `<li class="checkup-handled-item"><span class="checkup-check" aria-hidden="true"></span><span class="checkup-handled-text"><b>${escapeHtml(item.title)}</b><span class="checkup-handled-note">${escapeHtml(item.note)}</span></span>`
      + `<button type="button" class="secondary-button checkup-handled-undo" data-checkup-remind="${item.kind}" aria-label="${escapeHtml(formatCheckupRemindLabel(item.kind))}">${escapeHtml(Lpick(CHECKUP_REMIND_ACTION))}</button></li>`
  )).join("");
}

// The toast: only the last first-screen operation. note: a second, smaller line; remind: what 重新提醒 does; read:
// { label (a function), run } of the button that reads a column another way. role="status" on its texts. A language
// switch writes it again. Empty: it folds away.
function writeCheckupToast(message, tone = "", { note = "", remind = null, read = null, ofTypes = false } = {}) {
  writeOneOffMessage(dom.checkupToastText, "checkup-toast-text", message, tone);
  const shown = Boolean(dom.checkupToastText.textContent);
  writeOneOffMessage(dom.checkupToastNote, "checkup-toast-note", shown ? note : "");
  state.checkupToast = shown && (remind || read) ? { remind, read, ofTypes } : null;
  dom.checkupToast.classList.toggle("is-empty", !shown);
  dom.checkupToast.dataset.tone = shown ? tone : "";
  dom.checkupToastRemind.classList.toggle("hidden", !state.checkupToast || !remind);
  dom.checkupToastRead.classList.toggle("hidden", !state.checkupToast || !read);
  writeLanguageText(dom.checkupToastRead, state.checkupToast && read ? read.label : "");
}

// A new import, another worksheet or another module: the toast goes; 已处理 stays (it is state).
function clearCheckupToast() {
  writeCheckupToast("");
}

function handleCheckupToastRemind() {
  const toast = state.checkupToast;
  if (toast && toast.remind) toast.remind();
}

function handleCheckupToastRead() {
  const toast = state.checkupToast;
  if (toast && toast.read) toast.read.run();
}

// 不用改 on a card: every place on it. The card goes, so the focus moves to the toast, which says what happened and
// takes it back.
function keepCheckupCard(kind) {
  const totals = kind === "suspectedTotal" ? new Map(state.totalLabelRows.map((item) => [item.index, item.label])) : null;
  const kept = keepPlaces(kind);
  if (!kept) return false;
  const [first] = kept;
  const total = totals ? { line: checkupLineOf(first.index), label: totals.get(first.index) || "" } : null;
  const keys = kind === "placeholder" ? listKeptSpellings(kept) : [];
  const words = () => formatKeptToast(kind, kept.length, { keys, total });
  const textFields = kind === "placeholder" ? describeKeptTextFields(kept) : null;
  dropCheckupTypeNotice();
  writeCheckupToast(() => words().title, "success", {
    note: () => (textFields ? textFields.note() : words().note),
    remind: () => remindCheckupPlaces(kind, kept),
    read: textFields
  });
  focusCheckupToast(dom.checkupToastRemind);
  return true;
}

function listKeptSpellings(places) {
  return [...new Set(places.map(({ key }) => key))];
}

// The columns that read as text because of the spellings just kept: the toast's gray words and its button, or null.
function describeKeptTextFields(places) {
  const types = findKeptTextFields(places);
  if (!types.size) return null;
  const [first] = types.keys();
  const keys = listKeptSpellings(places.filter(({ field }) => field === first));
  const kinds = [...new Set(types.values())];
  return {
    note: () => formatKeptTextFields(first, types.size, keys, kinds),
    label: () => formatKeptReadAs(types.size, kinds),
    run: () => (types.size === 1 ? changeFieldType(first, types.get(first), { place: "checkup" }) : changeFieldTypes(types, { place: "checkup" }))
  };
}

// 重新提醒: the places of the toast, or (places null) everything of the kind. The card is back, and the focus goes to
// its 不用改 when the pressed button is gone. The places of the toast may all have changed since: the toast says so.
function remindCheckupPlaces(kind, places = null) {
  const before = countKeptPlaces(kind);
  if (!remindPlaces(kind, places)) return false;
  const count = before - countKeptPlaces(kind);
  dropCheckupTypeNotice();
  if (count) writeCheckupToast(() => formatRemindedToast(kind, count), "success");
  else if (places) writeCheckupToast(() => formatRemindedLaterToast(kind, places.length), "success");
  else clearCheckupToast();
  document.getElementById(`checkupCard-${kind}`)?.querySelector?.('button[data-checkup-action="keep"]')?.focus?.({ preventScroll: true });
  return true;
}

function focusCheckupToast(button) {
  button.focus?.({ preventScroll: true });
  dom.checkupToast.scrollIntoView?.({ block: "nearest", behavior: "instant" });
}

// 已处理's 重新提醒 and 查看改动 (bound in script.js).
function handleCheckupHandledClick(event) {
  const button = event.target.closest("button[data-checkup-remind], button[data-checkup-changes]");
  if (!button) return;
  if (button.dataset.checkupChanges !== undefined) {
    openDataChangesFromCheckup();
    return;
  }
  remindCheckupPlaces(button.dataset.checkupRemind);
}

// 查看改动 opens the 数据 module with the list of the changes open.
function openDataChangesFromCheckup() {
  showModule("dataSection");
  if (document.body.dataset.module !== "dataSection") return;
  toggleDataChangeList(true);
}

// The card a segment leads to flashes for a second (.is-flash, style.css). The class is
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
// card (the dark one to the first card with rows of several kinds); a card's action opens the
// bar or the 一起改 panel, or keeps its places, with the toast and the refusals on the first screen.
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
  // A sample's row number and the second 查看 open the 数据 module, as 查看 does.
  if (button.dataset.checkupAction === "sample") {
    const place = state.checkupCards.find((item) => item.kind === card.kind)?.places[Number(button.dataset.checkupSample)];
    if (place) openDataJump({ cardKind: card.kind, index: place.index, field: place.field });
    return;
  }
  if (button.dataset.checkupAction === "open") {
    openDataJump({ cardKind: card.kind });
    return;
  }
  if (button.dataset.checkupAction === "keep") {
    keepCheckupCard(card.kind);
    return;
  }
  switch (card.action.type) {
    case "view":
      openDataJump({ cardKind: card.kind });
      break;
    case "batch":
      // The 一起改 panel over the 数据 table; 取消 and Esc come back to this button.
      openDataBatch(card.kind, { module: "overviewSection", kind: card.kind });
      break;
    default:
      break;
  }
}

// Long texts: table cells are capped and cut (style.css); hovering one that is cut shows
// its full text. Added on hover, so the tables' HTML stays as it was.
function showTruncatedCellTitle(event) {
  const cell = event.target.closest(".table-wrap td, .table-wrap th");
  if (!cell || cell.title || cell.scrollWidth <= cell.clientWidth) return;
  cell.title = cell.textContent;
}
