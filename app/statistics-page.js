// 统计页：一列一张卡片，拼 HTML；读数在 stats.js。

// ---- v4.2.0 ③: the statistics page (口径 四) ----
// One card for each column read as numbers, dates, text or IDs, in that order; not the removed columns and not
// those not checked. The cards are counted and drawn only while the page shows: the refresh paths call
// refreshStatistics(), which leaves them for drawStaleStatistics() otherwise (showModule(), beforeprint). The bars are HTML and CSS,
// hidden from screen readers; every number is in words.
const STATISTICS_TYPE_ORDER = Object.freeze(["numeric", "date", "category", "id"]);
// More columns than this: 找一列 in the sidebar and the kinds over the cards.
const STATISTICS_MANY_COLUMNS = 20;
const STATISTICS_PAGE_SIZE = 30;
const STATISTICS_SHORT_LIST = 5;
// More bars than this: only the first and the last have their date below.
const STATISTICS_LABELED_BARS = 7;

function createStatisticsView() {
  return { type: "all", shown: STATISTICS_PAGE_SIZE, opened: new Set() };
}

// The statistics page is the one left, and the results are on the page (not the upload page).
function areStatisticsShown() {
  return document.body.dataset.module === "statisticsSection" && !dom.results.classList.contains("hidden");
}

// The rows, the types or what is left out changed: everything is counted again, now or when the page shows.
function refreshStatistics() {
  state.statisticsReads = new Map();
  redrawStatistics();
}

function redrawStatistics() {
  if (areStatisticsShown()) renderStatistics();
  else clearStatisticsCards({ stale: true });
}

function drawStaleStatistics() {
  if (state.statisticsStale) renderStatistics();
}

// beforeprint: every module prints.
function drawStatisticsForPrint() {
  if (!dom.results.classList.contains("hidden")) drawStaleStatistics();
}

function clearStatisticsCards({ stale = false } = {}) {
  state.statisticsStale = stale;
  dom.statisticsTypes.innerHTML = "";
  dom.statisticsTypes.classList.add("hidden");
  dom.statisticsCards.innerHTML = "";
  dom.statisticsMore.innerHTML = "";
  dom.statisticsMore.classList.add("hidden");
}

// The columns with a card, in the order of the cards.
function listStatisticsProfiles() {
  const profiles = state.profiles.filter((profile) => !isFieldDropped(profile.field));
  return STATISTICS_TYPE_ORDER.flatMap((typeKey) => profiles.filter((profile) => profile.typeKey === typeKey));
}

function renderStatistics() {
  state.statisticsStale = false;
  const all = listStatisticsProfiles();
  const view = state.statisticsView;
  if (state.fields.length <= STATISTICS_MANY_COLUMNS || !all.some((profile) => profile.typeKey === view.type)) view.type = "all";
  const listed = view.type === "all" ? all : all.filter((profile) => profile.typeKey === view.type);
  const hasTypes = state.fields.length > STATISTICS_MANY_COLUMNS && all.length > 0;
  dom.statisticsTypes.innerHTML = hasTypes
    ? [["all", Lpick(STATISTICS_TYPE_ALL), all.length], ...STATISTICS_TYPE_ORDER.map((typeKey) => [typeKey, Lpick(FIELD_TYPE_MENU[typeKey].name), all.filter((profile) => profile.typeKey === typeKey).length])]
      .filter(([, , count]) => count)
      .map(([typeKey, name, count]) => `<button type="button" class="statistics-type" data-statistics-type="${typeKey}" aria-pressed="${typeKey === view.type}">${escapeHtml(name)} ${formatInteger(count)}</button>`).join("")
    : "";
  dom.statisticsTypes.classList.toggle("hidden", !hasTypes);
  const shown = listed.slice(0, view.shown);
  dom.statisticsCards.innerHTML = shown.length
    ? shown.map(buildStatisticsCard).join("")
    : `<p class="empty-state">${escapeHtml(Lpick(STATISTICS_LABELS.noCards))}</p>`;
  renderStatisticsMore(shown.length, listed.length);
  if (state.fieldTypeMenu?.place === "statistics") refreshFieldTypeMenu();
}

// 显示了 30 / 200 列 · 再显示 30 列.
function renderStatisticsMore(shown, total) {
  dom.statisticsMore.innerHTML = shown < total
    ? `<span>${escapeHtml(formatStatisticsShown(shown, total))}</span> <button type="button" class="secondary-button" data-statistics-more="true">${escapeHtml(formatStatisticsShowMore(Math.min(STATISTICS_PAGE_SIZE, total - shown)))}</button>`
    : "";
  dom.statisticsMore.classList.toggle("hidden", shown >= total);
}

// What a card counts, once for each column until the next refresh.
function readStatisticsColumn(profile) {
  const { field, typeKey } = profile;
  if (!state.statisticsReads.has(field)) {
    const read = { numeric: readNumberColumn, date: readDateColumn, id: readIdColumn }[typeKey];
    state.statisticsReads.set(field, read ? read(field) : null);
  }
  return state.statisticsReads.get(field);
}

function buildStatisticsCard(profile) {
  const { field, typeKey } = profile;
  const column = state.fields.indexOf(field);
  const unit = typeKey === "numeric" && formatFieldLabel(field) !== field ? getFieldNumberUnit(field) : "";
  const build = { numeric: buildNumberCardHtml, date: buildDateCardHtml, category: buildTextCardHtml, id: buildIdCardHtml }[typeKey];
  return `<article class="statistics-card" data-statistics-column="${column}" tabindex="-1" aria-labelledby="statisticsColumn${column}">
    <div class="statistics-head"><button type="button" class="sidebar-type" data-type-column="${column}" aria-haspopup="menu" aria-expanded="false" aria-label="${escapeHtml(formatFieldTypeSquare(field, typeKey))}">${escapeHtml(Lpick(SIDEBAR_TYPE_MARKS[typeKey]))}</button><h3 id="statisticsColumn${column}" title="${escapeHtml(field)}">${escapeHtml(field)}</h3>${unit ? `<span class="statistics-unit">${escapeHtml(unit)}</span>` : ""}</div>
    ${build(field, readStatisticsColumn(profile))}
  </article>`;
}

// Bars of counts: as high as their share of the highest; one that counts something is never invisible, one that counts
// nothing is a line. outside: the bar of the values above or below the bounds.
function buildStatisticsBars(bars) {
  const highest = numericExtents(bars.map((bar) => bar.count)).max;
  return `<div class="statistics-bars${bars.length > STATISTICS_LABELED_BARS * 2 ? " is-dense" : ""}" aria-hidden="true">${bars.map(({ count, outside = "", label = "" }) => {
    const height = count ? `height: ${Math.max(4, count / highest * 100).toFixed(1)}%` : "";
    const mark = [outside ? `is-${outside}` : "", count ? "" : "is-none"].filter(Boolean).join(" ");
    return `<span class="statistics-bar${mark ? ` ${mark}` : ""}"${label ? ` title="${escapeHtml(label)}"` : ""}><span${height ? ` style="${height}"` : ""}></span></span>`;
  }).join("")}</div>`;
}

function buildStatisticsFacts(facts) {
  return `<dl class="statistics-facts">${facts.map(([name, value]) => `<div><dt>${escapeHtml(Lpick(STATISTICS_LABELS[name]))}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>`;
}

function buildStatisticsFoot(text, html = "") {
  return `<p class="statistics-foot">${escapeHtml(text)}${html}</p>`;
}

function buildNumberCardHtml(field, read) {
  const foot = buildStatisticsFoot(formatStatisticsCells("numeric", { ...read, count: read.values.length }));
  const stat = state.numericStats.find((item) => item.field === field);
  if (!stat || !read.values.length) return foot;
  const number = (value) => formatFieldNumber(field, value);
  // Percentages are not added up.
  const isPercent = getNumericFormat(field) === "percent";
  const hasSum = !isPercent && stat.sum !== null;
  const big = isPercent
    ? `<p class="statistics-big"><span>${escapeHtml(Lpick(STATISTICS_LABELS.mean))}</span> <strong>${escapeHtml(number(stat.mean))}</strong></p>`
    : hasSum
      ? `<p class="statistics-big"><span>${escapeHtml(Lpick(STATISTICS_LABELS.sum))}</span> <strong>${escapeHtml(number(stat.sum))}</strong></p>`
      : `<p class="statistics-no-sum">${escapeHtml(Lpick(STATISTICS_LABELS.noSum))}</p>`;
  const totals = read.totals.map((item) => ({ line: getSourceRowNumber(state.rows[item.index]), label: item.label }));
  const without = !isPercent && totals.length && read.sumWithoutTotals !== null
    ? `<p class="statistics-totals">${escapeHtml(formatStatisticsTotalsNote(totals))}<strong>${escapeHtml(number(read.sumWithoutTotals))}</strong></p>`
    : "";
  const left = buildLeftTotalsHtml(field, isPercent, hasSum ? number(stat.sum) : null);
  const facts = [["mean", stat.mean], ["median", stat.median], ["min", stat.min], ["max", stat.max]].filter(([name]) => !isPercent || name !== "mean");
  const bars = buildNumberBars(read.values, stat.lowerBound, stat.upperBound);
  const outside = (kind, count) => (count ? `<span class="statistics-outside">${escapeHtml(formatStatisticsOutside(kind, count))}</span>` : "");
  return `${big}${left}${without}${buildStatisticsFacts(facts.map(([name, value]) => [name, number(value)]))}
    ${buildStatisticsBars([
    ...(bars.low ? [{ count: bars.low, outside: "low" }] : []),
    ...bars.bars.map((count) => ({ count })),
    ...(bars.high ? [{ count: bars.high, outside: "high" }] : [])
  ])}
    <p class="statistics-axis">${outside("low", bars.low)}<span>${escapeHtml(number(bars.min))}</span>${bars.min === bars.max ? "" : `<span class="statistics-axis-end">${escapeHtml(number(bars.max))}</span>`}${outside("high", bars.high)}</p>
    ${foot}`;
}

// The kept total rows a card does not count. sum: the card's sum as shown, or null.
function buildLeftTotalsHtml(field, isPercent, sum) {
  const items = listKeptTotalItems();
  if (!items.length) return "";
  const value = items.length > 1 || isPercent ? null : getFieldNumberParser(field)(state.rows[items[0].index][field]);
  const text = value === null ? "" : formatFieldNumber(field, value);
  return `<p class="statistics-totals">${escapeHtml(formatStatisticsLeftTotals(items.length, items[0], text, text === sum))}</p>`;
}

function buildDateCardHtml(field, read) {
  const foot = buildStatisticsFoot(formatStatisticsCells("date", read));
  if (!read.count) return foot;
  const yearOnly = getDateGranularity(field) === "year";
  const first = formatStatisticsDay(read.first, yearOnly);
  const last = formatStatisticsDay(read.last, yearOnly);
  const names = read.bars.map((count, index) => formatStatisticsPeriod(read.unit, read.from + index));
  const labels = read.bars.length <= STATISTICS_LABELED_BARS
    ? read.bars.map((count, index) => (read.unit === "day" ? names[index].slice(5) : formatStatisticsPeriod(read.unit, read.from + index, true)))
    : [names[0], names[names.length - 1]];
  const axis = read.bars.length
    ? `<p class="statistics-axis${read.bars.length <= STATISTICS_LABELED_BARS ? " is-each" : ""}" aria-hidden="true">${labels.map((label) => `<span>${escapeHtml(label)}</span>`).join("")}</p>`
    : "";
  return `<p class="statistics-dates"><strong>${escapeHtml(first)}</strong>${first === last ? "" : ` <span>${escapeHtml(Lpick(STATISTICS_LABELS.to))}</span> <strong>${escapeHtml(last)}</strong>`}</p>
    <p class="statistics-span">${escapeHtml(formatStatisticsSpan(read, yearOnly))}</p>
    <dl class="statistics-facts is-one"><div><dt>${escapeHtml(formatStatisticsBusiestLabel(read.unit))}</dt><dd>${escapeHtml(formatStatisticsBusiest(read))}</dd></div></dl>
    ${read.bars.length ? buildStatisticsBars(read.bars.map((count, index) => ({ count, label: names[index] }))) : ""}${axis}
    ${foot}`;
}

function buildTextCardHtml(field) {
  const item = state.categoryStats.find((entry) => entry.field === field);
  const blankCount = item ? getIncludedRows().length - item.total : 0;
  if (!item || !item.top.length) return buildStatisticsFoot(blankCount ? formatStatisticsAllBlank(blankCount) : Lpick(STATISTICS_LABELS.noRows));
  const opened = state.statisticsView.opened.has(field);
  const rows = item.top.slice(0, opened ? item.top.length : STATISTICS_SHORT_LIST);
  const more = item.top.length > STATISTICS_SHORT_LIST
    ? `<span class="screen-only"> · <button type="button" class="text-button" data-statistics-open="${state.fields.indexOf(field)}" aria-expanded="${opened}">${escapeHtml(opened ? Lpick(STATISTICS_LABELS.collapse) : formatStatisticsMore(item.distinctCount))}</button></span>`
    : "";
  return `<ul class="statistics-values">${rows.map((value) => `<li><span class="statistics-value" title="${escapeHtml(value.name)}">${escapeHtml(value.name)}</span><span class="statistics-share" aria-hidden="true"><span style="width: ${(absorbFloatNoise(value.ratio) * 100).toFixed(1)}%"></span></span><strong>${formatInteger(value.count)}</strong><span>${formatPercent(value.ratio)}</span></li>`).join("")}</ul>
    ${buildStatisticsFoot(formatStatisticsKinds(item.distinctCount, blankCount), more)}`;
}

function buildIdCardHtml(field, read) {
  const foot = buildStatisticsFoot(formatStatisticsCells("id", read));
  if (!read.count) return foot;
  const others = read.repeatCount - read.repeats.length;
  return `<p class="statistics-big is-ids"><strong>${formatInteger(read.distinctCount)}</strong> <span>${escapeHtml(formatStatisticsIds(read.count))}</span></p>
    ${read.repeats.length
    ? `<ul class="statistics-repeats">${read.repeats.map((item) => `<li><span class="statistics-value" title="${escapeHtml(item.value)}">${escapeHtml(item.value)}</span><strong>${escapeHtml(formatStatisticsRepeat(item.count))}</strong></li>`).join("")}</ul>${others ? `<p class="statistics-span">${escapeHtml(formatStatisticsMoreRepeats(others))}</p>` : ""}`
    : `<p class="statistics-span">${escapeHtml(Lpick(STATISTICS_LABELS.noRepeats))}</p>`}
    ${foot}`;
}

function getStatisticsCard(field) {
  return dom.statisticsCards.querySelector?.(`[data-statistics-column="${state.fields.indexOf(field)}"]`) || null;
}

// A column's card at the top, with the focus: all kinds again when the chosen one leaves it out, and as many cards as
// it takes.
function showStatisticsCard(field) {
  const all = listStatisticsProfiles();
  const profile = all.find((item) => item.field === field);
  if (!profile) return false;
  const view = state.statisticsView;
  if (view.type !== "all" && view.type !== profile.typeKey) view.type = "all";
  const at = (view.type === "all" ? all : all.filter((item) => item.typeKey === view.type)).indexOf(profile);
  if (at >= view.shown) view.shown = Math.ceil((at + 1) / STATISTICS_PAGE_SIZE) * STATISTICS_PAGE_SIZE;
  if (!getStatisticsCard(field)) renderStatistics();
  const card = getStatisticsCard(field);
  card?.scrollIntoView?.({ block: "start", behavior: "instant" });
  card?.focus?.({ preventScroll: true });
  return true;
}

// The clicks on the statistics page: a kind of column, 再显示 30 列, 看前 10 种 / 收起, a card's square, 改回……,
// 去体检结果处理.
function handleStatisticsClick(event) {
  const button = event.target.closest?.("button");
  if (!button || !button.dataset) return false;
  const { statisticsType, statisticsMore, statisticsOpen, typeColumn, typeBack, checkupTarget } = button.dataset;
  const view = state.statisticsView;
  if (statisticsType) {
    view.type = statisticsType;
    view.shown = STATISTICS_PAGE_SIZE;
    renderStatistics();
    dom.statisticsTypes.querySelector?.(`button[data-statistics-type="${statisticsType}"]`)?.focus?.({ preventScroll: true });
  } else if (statisticsMore) {
    const from = view.shown;
    view.shown += STATISTICS_PAGE_SIZE;
    renderStatistics();
    dom.statisticsCards.children?.[from]?.focus?.({ preventScroll: true });
  } else if (statisticsOpen) {
    const field = state.fields[Number(statisticsOpen)];
    if (!view.opened.delete(field)) view.opened.add(field);
    const card = getStatisticsCard(field);
    if (card) card.outerHTML = buildStatisticsCard(getFieldProfile(field));
    dom.statisticsCards.querySelector?.(`button[data-statistics-open="${statisticsOpen}"]`)?.focus?.({ preventScroll: true });
  } else if (typeColumn) toggleFieldTypeMenu(state.fields[Number(typeColumn)], "statistics");
  else if (typeBack) handleFieldTypeBackClick(event);
  else if (checkupTarget) handleAnalysisNoteClick(event);
  else return false;
  return true;
}
