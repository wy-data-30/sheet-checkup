// 数据表：查找条（Ctrl + F），打字时提示这一列已有的写法。

// ---- The find bar ----
// Ctrl / ⌘ + F on the table's page. It finds the texts the table shows, in the rows listed, and the column names as they are
// now; a part of the text is enough, in any case. state.dataFind, or null: { hits (the names first, then the cells in the
// table's order: row × columns + column, a name below zero), at (the hit it is on, or -1), wanted, key (what was searched),
// looking (the search waiting for a pause in the typing, or null) }.

function handleDataFindKey(event) {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
  const key = String(event.key).toLowerCase();
  if (key !== "f" && key !== "h") return;
  if (document.body.dataset.module !== "dataSection" || !state.rows.length || !dom.dataTable.offsetParent) return;
  if (isLeaveDialogOpen() || state.exportPanel || state.dataBatch || state.fieldTypeMenu) return;
  // Pressed again in the box: the browser's own search.
  if (key === "f" && state.dataFind && event.target === dom.dataFindText) return;
  event.preventDefault();
  if (key === "f") openDataFind();
  else openDataReplaceWith(state.dataFind ? dom.dataFindText.value : "");
}

function openDataFind() {
  finishDataCellEdit();
  closeDataCellMenu();
  closeDataRowMenu({ focus: false });
  closeDataColumnMenu({ focus: false });
  if (!state.dataFind) state.dataFind = { hits: [], at: -1, wanted: "", key: "", looking: null };
  renderDataFind();
  dom.dataFindText.focus({ preventScroll: true });
  dom.dataFindText.select?.();
  if (dom.dataFindText.value) lookDataFind();
}

// focus: back on the cell found.
function closeDataFind({ focus = true } = {}) {
  if (!state.dataFind) return;
  state.dataFind = null;
  renderDataFind();
  if (!focus) return;
  if (state.dataCell) focusDataRange();
  else dom.dataTableWrap.focus({ preventScroll: true });
}

// What a search is of: the text, the table, the rows listed and the names.
function readDataFindKey() {
  return JSON.stringify([dom.dataFindText.value.toLowerCase(), state.dataVersion, state.dataView ? state.dataView.rows.length : -1, state.fields.map(fieldName)]);
}

// The search, at once or, on a large table, after a pause in the typing; a newer one starts the pause again. move: go to
// the first hit from the selected cell on.
function lookDataFind({ move = false, now = false } = {}) {
  const find = state.dataFind;
  if (!find) return;
  if (now || countTableRows() * state.fields.length < REPLACE_PAUSE_CELLS) {
    runDataFind(move);
    return;
  }
  const looking = { move };
  find.looking = looking;
  renderDataFind();
  setTimeout(() => {
    if (state.dataFind === find && find.looking === looking) runDataFind(move);
  }, REPLACE_PAUSE_MS);
}

function runDataFind(move) {
  const find = state.dataFind;
  const wanted = dom.dataFindText.value.toLowerCase();
  const hits = wanted ? listDataFindHits(wanted) : [];
  Object.assign(find, { hits, wanted, key: readDataFindKey(), looking: null });
  const place = readDataFindPlace();
  find.at = place === null ? -1 : hits.indexOf(place);
  if (move && hits.length) showDataFind(hits[0] < 0 ? 0 : Math.max(0, hits.findIndex((hit) => hit >= (place ?? 0))));
  else renderDataFind();
}

function listDataFindHits(wanted) {
  const { fields } = state;
  const width = fields.length;
  const hits = [];
  fields.forEach((field, col) => { if (fieldName(field).toLowerCase().includes(wanted)) hits.push(col - width); });
  const rows = getDataAreaRows();
  dataRowList().forEach((index) => {
    const row = rows[index];
    const errors = state.sourceFormulaErrors.get(row);
    for (let col = 0; col < width; col += 1) {
      const text = errors ? getDataCellText(row, fields[col]) : displayValue(row[fields[col]]);
      if (text && text.toLowerCase().includes(wanted)) hits.push(index * width + col);
    }
  });
  return hits;
}

// The selected cell as a hit is written, or the one selected before a name was found; null with none.
function readDataFindPlace() {
  const at = state.dataCell || state.dataCellLast;
  return at ? at.row * state.fields.length + at.col : null;
}

// The next hit (step 1) or the one before (-1), around the ends: from the one it is on, or from the cell the user
// selected since.
function stepDataFind(step) {
  const find = state.dataFind;
  if (!find) return;
  if (find.looking || find.key !== readDataFindKey()) {
    const isNew = find.wanted !== dom.dataFindText.value.toLowerCase();
    runDataFind(isNew);
    if (isNew) return;
  }
  const { hits, at } = find;
  if (!hits.length) return;
  const place = readDataFindPlace();
  let to = at + step;
  if (at < 0 || (hits[at] < 0 ? Boolean(state.dataCell) : hits[at] !== place)) {
    const after = hits.findIndex((hit) => hit > (place ?? -1));
    const from = after < 0 ? hits.length : after;
    to = step > 0 ? from : from - (hits[from - 1] === place ? 2 : 1);
  }
  showDataFind((to + hits.length) % hits.length);
}

// The focus stays in the box.
function showDataFind(at) {
  const { hits } = state.dataFind;
  state.dataFind.at = at;
  const width = state.fields.length;
  if (hits[at] < 0) {
    dropDataCell();
    showDataFindName(getDataHeadCell(hits[at] + width));
  } else selectDataCell(Math.floor(hits[at] / width), hits[at] % width, { focus: false });
  renderDataFind();
}

// A column name out of sight: the table sideways, never the page.
function showDataFindName(head) {
  if (!head?.getBoundingClientRect) return;
  const box = head.getBoundingClientRect();
  const frame = getDataCellsFrame();
  if (box.left < frame.left || box.right > frame.right) dom.dataTableWrap.scrollLeft += (box.left + box.right - frame.left - frame.right) / 2;
}

// The bar and the marks; with every draw of the table, which searches again when the table is another.
function renderDataFind() {
  const find = state.dataFind;
  dom.dataFind.classList.toggle("hidden", !find);
  // On the table too: the marks' colors are asked of each cell only while there may be some.
  [dom.dataBars, dom.dataTableWrap].forEach((element) => element.classList.toggle("is-finding", Boolean(find)));
  if (find && !find.looking && find.wanted && find.key !== readDataFindKey()) {
    lookDataFind();
    return;
  }
  markDataFind();
  if (!find) return;
  const has = Boolean(find.wanted) && !find.looking;
  const count = has ? formatDataFindCount(find.at, find.hits.length) : "";
  if (dom.dataFindCount.textContent !== count) dom.dataFindCount.textContent = count;
  const isName = has && find.at >= 0 && find.hits[find.at] < 0;
  dom.dataFindNote.textContent = state.dataView ? Lpick(DATA_FIND_SHOWN) : isName ? Lpick(DATA_FIND_NAME) : dom.dataFindText.value ? "" : formatDataFindAgain(isMacKeyboard());
  dom.dataFindAll.classList.toggle("hidden", !state.dataView);
  [dom.dataFindPrev, dom.dataFindNext].forEach((button) => { button.disabled = !has || !find.hits.length; });
}

// The texts found on the page, and the one it is on, in blue (style.css); the table's HTML stays as it is.
function markDataFind() {
  const marks = window.CSS?.highlights;
  if (!marks || typeof window.Highlight !== "function") return;
  marks.delete("data-find");
  marks.delete("data-find-at");
  const find = state.dataFind;
  if (!find || !find.wanted || find.looking || !find.hits.length) return;
  const width = state.fields.length;
  const at = find.at < 0 ? null : find.hits[find.at];
  const [found, current] = [[], []];
  const mark = (cell, place) => {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT, (node) => (node.parentElement.closest("textarea, .data-row-tag") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.data.toLowerCase();
      // A letter that gets longer in lower case would put the marks beside the text.
      if (text.length !== node.data.length) continue;
      for (let start = text.indexOf(find.wanted); start >= 0; start = text.indexOf(find.wanted, start + find.wanted.length)) {
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, start + find.wanted.length);
        (place === at ? current : found).push(range);
      }
    }
  };
  state.fields.forEach((field, col) => { const head = getDataHeadCell(col); if (head) mark(head, col - width); });
  dom.dataTable.querySelectorAll("tr:not(.is-add-row) > td[data-row]").forEach((cell) => mark(cell, Number(cell.dataset.row) * width + Number(cell.dataset.col)));
  if (found.length) marks.set("data-find", new window.Highlight(...found));
  if (current.length) marks.set("data-find-at", new window.Highlight(...current));
}

function handleDataFindInput(event) {
  if (!event.isComposing) lookDataFind({ move: true });
}

function handleDataFindTextKeydown(event) {
  if (isComposingKey(event)) return;
  if (event.key === "Enter") {
    event.preventDefault();
    stepDataFind(event.shiftKey ? -1 : 1);
  }
}

function handleDataFindKeydown(event) {
  if (event.key !== "Escape" || isComposingKey(event)) return;
  event.preventDefault();
  closeDataFind();
}

// 找整张表: every row again, the search goes on.
function findInWholeTable() {
  showDataView(null);
  lookDataFind({ move: true, now: true });
  dom.dataFindText.focus({ preventScroll: true });
}

// 替换…, and Ctrl / ⌘ + H: 查找替换 with the text, on the whole table.
function openDataReplaceWith(find) {
  const at = state.fields[(state.dataCell || state.dataCellLast)?.col ?? 0];
  const field = at !== undefined && !state.droppedFields.has(at) ? at : state.fields.find((name) => !state.droppedFields.has(name));
  if (field === undefined) return false;
  closeDataFind({ focus: false });
  return openDataBatch("replace", { module: "dataSection", field, find });
}

// ---- The writings a column has already ----
// While a text is typed in a cell of a text column: those that begin with it, those that have it inside, then those it has
// inside itself (上海市: 上海; an input method writes whole words), when they are more than half of it; at most 6. Only
// Alt + ↓ or a press goes into the list; until then every key does what it did without one. state.dataSuggest:
// { items: [{ text, count }], at (the one chosen, or -1) }, or null.
const DATA_SUGGEST_MOST = 6;
const DATA_SUGGEST_LENGTH = 60;

// The texts at least two cells of the column have, the most used first; found once a column and version.
function listDataWritings(field) {
  const known = state.dataSuggestKnown;
  if (known && known.field === field && known.version === state.dataVersion) return known.list;
  const counts = new Map();
  getDataAreaRows().forEach((row, index) => {
    if (state.deletedRows.has(index)) return;
    const text = ruleCellText(row[field]);
    if (text.trim() && text.length <= DATA_SUGGEST_LENGTH && !/[\r\n]/.test(text)) counts.set(text, (counts.get(text) || 0) + 1);
  });
  const list = [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]).map(([text, count]) => ({ text, lower: text.trim().toLowerCase(), count }));
  state.dataSuggestKnown = { field, version: state.dataVersion, list };
  return list;
}

function refreshDataSuggest() {
  closeDataSuggest();
  const edit = state.dataCellEdit;
  const typed = String(dom.dataCellEditor.value);
  const wanted = typed.trim().toLowerCase();
  if (!edit || !wanted || isWindowMatching(TOUCH_QUERY) || getFieldProfile(edit.field)?.typeKey !== "category") return;
  const known = listDataWritings(edit.field);
  const list = known.filter(({ text, lower }) => text !== typed && lower.includes(wanted));
  // A text the column has already is no longer one of another.
  const isKnown = known.some(({ text }) => text === typed);
  const within = isKnown ? [] : known.filter(({ lower }) => lower.length > 1 && lower.length * 2 > wanted.length && lower !== wanted && wanted.includes(lower));
  const items = [...list.filter(({ lower }) => lower.startsWith(wanted)), ...list.filter(({ lower }) => !lower.startsWith(wanted)), ...within].slice(0, DATA_SUGGEST_MOST);
  if (!items.length) return;
  state.dataSuggest = { items, at: -1 };
  renderDataSuggest();
}

function renderDataSuggest() {
  const { items, at } = state.dataSuggest;
  const words = Lpick(DATA_SUGGEST_WORDS);
  dom.dataSuggest.innerHTML = `<p>${escapeHtml(words.head)}</p><div role="listbox" aria-label="${escapeHtml(words.head)}">${items.map(({ text, count }, index) => `<div id="dataSuggest${index}" role="option" data-at="${index}" aria-selected="${index === at}"><span>${escapeHtml(formatVisibleText(text))}</span><small>${formatInteger(count)}</small></div>`).join("")}</div><p>${escapeHtml(at < 0 ? words.open : words.move)}</p>`;
  if (at < 0) dom.dataCellEditor.removeAttribute?.("aria-activedescendant");
  else dom.dataCellEditor.setAttribute("aria-activedescendant", `dataSuggest${at}`);
  dom.dataSuggest.classList.remove("hidden");
  placeDataSuggest();
}

// Under the cell, or above it when there is no room; gone with the cell when the table is scrolled.
function placeDataSuggest() {
  if (!state.dataSuggest) return;
  const box = dom.dataCellEditor.closest?.("td")?.getBoundingClientRect?.();
  if (!box || !dom.dataSuggest.style) return;
  const frame = getDataCellsFrame();
  if (box.bottom < frame.top || box.top > frame.bottom) {
    closeDataSuggest();
    return;
  }
  const { offsetWidth: width, offsetHeight: height } = dom.dataSuggest;
  dom.dataSuggest.style.left = `${Math.max(frame.left, Math.min(box.left, frame.right - width))}px`;
  dom.dataSuggest.style.top = `${box.bottom + height + 6 > document.documentElement.clientHeight ? Math.max(0, box.top - height - 2) : box.bottom + 2}px`;
}

function closeDataSuggest() {
  if (!state.dataSuggest) return;
  state.dataSuggest = null;
  dom.dataSuggest.classList.add("hidden");
  dom.dataCellEditor.removeAttribute?.("aria-activedescendant");
}

// The writing as if typed, and Enter.
function takeDataSuggest(at) {
  dom.dataCellEditor.value = state.dataSuggest.items[at].text;
  commitDataCellEdit("enter");
}

function handleDataSuggestClick(event) {
  const item = event.target.closest?.("[data-at]");
  if (item && state.dataSuggest && state.dataCellEdit) takeDataSuggest(Number(item.dataset.at));
}

// A key while the list shows; true when it was the list's.
function handleDataSuggestKey(event) {
  if (!state.dataSuggest) return false;
  const { items, at } = state.dataSuggest;
  if (event.ctrlKey || event.metaKey || event.shiftKey) return false;
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (at < 0) {
    if (event.key !== "ArrowDown" || !event.altKey) return false;
    state.dataSuggest.at = 0;
    renderDataSuggest();
  } else if (step) {
    state.dataSuggest.at = (at + step + items.length) % items.length;
    renderDataSuggest();
  } else if (event.key === "Enter" && !event.altKey) takeDataSuggest(at);
  else if (event.key === "Escape") closeDataSuggest();
  else return false;
  event.preventDefault();
  return true;
}
