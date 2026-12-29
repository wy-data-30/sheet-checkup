// 改类型：changeFieldType() 和类型菜单（侧栏、列名菜单、统计卡片共用）。

// ---- How a column is read ----
// changeFieldType() is the one way to read a column another way, at once and for the whole page; it is no
// step of the table (no undo, no line of the changes). Opened from the square before a column in the
// sidebar (place "sidebar"), from a column name's menu (place "data"), from the square on a card of the
// statistics page (place "statistics") and from the checkup's toast (place "checkup"); the sentence of the change is written where it was pressed.

// Over this many rows a change writes 正在…… first and gives the page a frame.
const FIELD_TYPE_PAUSE_ROWS = 20000;

// place: where it was pressed. focus: what has the focus after it ("opener", or "back", the 改回…… button).
function changeFieldType(field, typeKey, { place = "sidebar", focus = "opener" } = {}) {
  if (!Object.prototype.hasOwnProperty.call(FIELD_TYPE_LABELS, typeKey)) return false;
  return requestFieldTypeChange({ field, typeKey, place, focus });
}

// Several columns at once, with one rebuild: types: Map field → type.
function changeFieldTypes(types, { place = "checkup", focus = "opener" } = {}) {
  return requestFieldTypeChange({ field: null, typeKey: null, types, place, focus });
}

// 全部恢复: every column the user changed back to its detected type; a removed one keeps its type.
function restoreAutomaticFieldTypes() {
  return requestFieldTypeChange({ field: null, typeKey: null, place: "sidebar", focus: "notice" });
}

// The columns read by the user's choice (a removed one is not read at all).
function listManualFieldTypes() {
  return state.profiles.filter((profile) => !isFieldDropped(profile.field) && state.manualFieldTypes[profile.field]);
}

// The profiles a change is about now: none when the column is gone or removed, or is read that way already.
function listFieldTypeChanges({ field, typeKey, types }) {
  if (types) return state.profiles.filter((profile) => types.has(profile.field) && !isFieldDropped(profile.field) && profile.typeKey !== types.get(profile.field));
  if (field === null) return listManualFieldTypes();
  return state.profiles.filter((profile) => profile.field === field && !isFieldDropped(field) && profile.typeKey !== typeKey);
}

// The open editor is done first; changes waiting for a check are checked, then the change is judged again
// from the start; an open panel closes. Returns whether the change was made (or started, on a large table).
function requestFieldTypeChange(change) {
  if (!state.rows.length) return false;
  finishDataCellEdit();
  if (state.recheckPending) {
    startRecheck(() => requestFieldTypeChange(change));
    return false;
  }
  if (!listFieldTypeChanges(change).length) return false;
  cancelDataRange();
  closeDataBatch();
  if (state.rows.length <= FIELD_TYPE_PAUSE_ROWS) return applyFieldTypeChange(change);
  const run = { rows: state.rows };
  state.fieldTypeRun = run;
  state.fieldTypeNotice = { kind: "running", ...change };
  renderFieldTypeNotice();
  window.requestAnimationFrame(() => setTimeout(() => {
    // Another change was pressed, or another file came: this one is over.
    if (state.fieldTypeRun !== run) return;
    if (state.rows !== run.rows || state.recheckPending) {
      state.fieldTypeRun = null;
      state.fieldTypeNotice = null;
      renderFieldTypeNotice();
      return;
    }
    applyFieldTypeChange(change);
  }, 0));
  return true;
}

// The profiles and the record of the user's types, then the rebuild. Only the columns whose type
// changes now are judged again; the others keep their record, which a change of the data may have made
// equal to the automatic type.
function applyFieldTypeChange(change) {
  state.fieldTypeRun = null;
  const profiles = listFieldTypeChanges(change);
  if (!profiles.length) {
    state.fieldTypeNotice = null;
    renderFieldTypeNotice();
    return false;
  }
  const from = profiles[0].typeKey;
  const fromTypes = new Map(profiles.map((profile) => [profile.field, profile.typeKey]));
  const manualFieldTypes = Object.assign(Object.create(null), state.manualFieldTypes);
  profiles.forEach((profile) => {
    const typeKey = change.types ? change.types.get(profile.field) : change.field === null ? profile.inferredTypeKey : change.typeKey;
    if (typeKey !== profile.inferredTypeKey) manualFieldTypes[profile.field] = typeKey;
    else delete manualFieldTypes[profile.field];
    profile.typeKey = typeKey;
    profile.type = FIELD_TYPE_LABELS[typeKey][0];
    profile.conversionFailureCount = countFieldConversionFailures(profile.field, typeKey);
    profile.conversionFailureSamples = getFieldConversionFailureSamples(profile.field, typeKey);
  });
  state.manualFieldTypes = manualFieldTypes;
  rebuildAnalysisFromProfiles();
  if (change.types) state.fieldTypeNotice = { kind: "changed", place: change.place, field: null, types: new Map(profiles.map((profile) => [profile.field, profile.typeKey])), fromTypes };
  else {
    state.fieldTypeNotice = change.field === null
      ? { kind: "restored", place: change.place, count: profiles.length }
      : { kind: "changed", place: change.place, field: change.field, typeKey: change.typeKey, from };
  }
  // The line over the 数据 table and the checkup's toast are about the last change only.
  if (change.place !== "checkup") clearCheckupToast();
  state.dataEditNotice = null;
  renderDataEditNotice();
  renderFieldTypeNotice();
  // The pressed button was drawn again.
  if (!document.activeElement || document.activeElement === document.body) focusAfterFieldTypeChange(change);
  return true;
}

function getFieldTypeSquare(field, place = "sidebar") {
  return (place === "statistics" ? dom.statisticsCards : dom.sidebarFieldList).querySelector?.(`button[data-type-column="${state.fields.indexOf(field)}"]`) || null;
}

function focusFieldTypeOpener(field, place) {
  if (place === "data" && state.dataColumnMenuCell) {
    focusDataColumnOpener(state.fields.indexOf(field));
    return true;
  }
  const opener = place === "data" ? getDataHeadCell(state.fields.indexOf(field)) : getFieldTypeSquare(field, place);
  opener?.focus?.({ preventScroll: true });
  return Boolean(opener);
}

// Where a place writes the sentence of a change.
function getFieldTypeNotice(place) {
  return { data: dom.dataEditNotice, statistics: dom.statisticsTypeNotice }[place] || dom.sidebarTypeNotice;
}

function focusAfterFieldTypeChange({ field, place, focus }) {
  if (place === "checkup") {
    focusCheckupToast(dom.checkupToastRead);
    return;
  }
  const notice = getFieldTypeNotice(place);
  // The card of a column read another way is at another place, and one no longer checked has none.
  const card = place === "statistics" && field !== null ? getStatisticsCard(field) : null;
  if (card) card.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  const back = focus === "opener" && (place !== "statistics" || card) ? null : notice.querySelector?.("button[data-type-back]");
  if (back) back.focus();
  else if (field === null) notice.focus?.({ preventScroll: true });
  else focusFieldTypeOpener(field, place);
}

// How many cells of a column a type cannot read, of the rows in analysis; all: none of them can be read.
function readFieldTypeFailures(field, typeKey) {
  const count = countQualityConversionFailures(field, typeKey);
  return { count, all: count > 0 && count === (getQualityProfile(field)?.nonMissingCount || 0) };
}

// The sentence of a change ({ text, back }, back the words of 改回…… or ""); null when a column of it is read
// another way by now.
function describeFieldTypeNotice(notice) {
  if (notice.kind === "running") return { text: notice.types ? formatFieldTypesRunning(notice.types.size) : formatFieldTypeRunning(notice.field, notice.typeKey), back: "" };
  if (notice.kind === "restored") return { text: formatFieldTypesRestored(notice.count), back: "" };
  const types = notice.types || new Map([[notice.field, notice.typeKey]]);
  if ([...types].some(([field, typeKey]) => isFieldDropped(field) || getFieldProfile(field)?.typeKey !== typeKey)) return null;
  if (!notice.types) return { text: formatFieldTypeChanged(notice.field, notice.typeKey, readFieldTypeFailures(notice.field, notice.typeKey)), back: formatFieldTypeBack(notice.from) };
  const back = [...new Set(notice.fromTypes.values())];
  return { text: formatFieldTypesChanged(types.size, [...new Set(types.values())]), back: back.length === 1 ? formatFieldTypeBack(back[0]) : L("改回去", "Change back") };
}

// The last change, when it was pressed at place; "" when there is none.
function buildFieldTypeNoticeHtml(place) {
  const notice = state.fieldTypeNotice;
  const words = notice && notice.place === place && state.rows.length ? describeFieldTypeNotice(notice) : null;
  if (!words) return "";
  return `<span>${escapeHtml(words.text)}</span>${words.back ? ` <button type="button" class="text-button" data-type-back="true">${escapeHtml(words.back)}</button>` : ""}`;
}

function renderFieldTypeNotice() {
  ["sidebar", "statistics"].forEach((place) => {
    const html = buildFieldTypeNoticeHtml(place);
    const element = getFieldTypeNotice(place);
    element.innerHTML = html;
    element.classList.toggle("hidden", !html);
  });
  const notice = state.fieldTypeNotice;
  if (notice && notice.place === "data") renderDataEditNotice();
  if (notice && notice.place === "checkup") writeFieldTypeToast(notice);
  // Changed from elsewhere since: the toast's sentence is no longer so.
  else if (state.checkupToast && state.checkupToast.ofTypes) clearCheckupToast();
}

// Pressed on the checkup's toast, the change is said there, with 改回…….
function writeFieldTypeToast(notice) {
  const words = describeFieldTypeNotice(notice);
  if (!words) return;
  const said = (part) => () => describeFieldTypeNotice(notice)?.[part] || words[part];
  writeCheckupToast(said("text"), "success", words.back ? { ofTypes: true, read: { label: said("back"), run: () => takeBackFieldTypes(notice) } } : {});
}

// The checkup's toast is about something newer now: what it said about types is not written there again.
function dropCheckupTypeNotice() {
  if (state.fieldTypeNotice && state.fieldTypeNotice.place === "checkup") state.fieldTypeNotice = null;
}

// 改回……: the type the column had when the change was made.
function handleFieldTypeBackClick(event) {
  const notice = state.fieldTypeNotice;
  if (!event.target.closest?.("button[data-type-back]") || !notice || notice.kind !== "changed") return false;
  return takeBackFieldTypes(notice);
}

function takeBackFieldTypes(notice) {
  const at = { place: notice.place, focus: "back" };
  return notice.types ? changeFieldTypes(notice.fromTypes, at) : changeFieldType(notice.field, notice.from, at);
}

// Pressed while a cell is being changed: the editor keeps the focus until the click (which finishes it), so
// the button is still there when the click comes.
function holdFieldTypePress(event) {
  if (state.dataCellEdit && event.target.closest?.("button[data-type-column], button[data-type-back], #sidebarTypesRestore")) event.preventDefault();
}

// 改过类型 · 2 列 · 全部恢复, in the sidebar's 当前状态.
function renderSidebarTypes() {
  const count = listManualFieldTypes().length;
  dom.sidebarTypesRow.classList.toggle("hidden", count === 0);
  dom.sidebarTypesValue.textContent = count ? formatSidebarTypes(count) : "";
}

// ---- The menu of the five types (#fieldTypeMenu) ----
// Below 700 px it comes up from the bottom, with a title and a close button, the page behind it inert.
const NARROW_SHEET_QUERY = "(max-width: 699px)";
const FIELD_TYPE_MENU_GAP = 8;

function isNarrowSheet() {
  return isWindowMatching(NARROW_SHEET_QUERY);
}

// Under a sheet everything else of the page is inert; returns what was made so. A sheet inside the page
// keeps what it is in.
function makeOthersInert(kept) {
  const parents = [document.body];
  for (let parent = kept[0].parentElement; parent && parent !== document.body; parent = parent.parentElement) parents.push(parent);
  const others = parents.flatMap((parent) => Array.from(parent.children || [])).filter((element) => !kept.includes(element) && !parents.includes(element) && element.tagName !== "SCRIPT" && !element.inert);
  others.forEach((element) => { element.inert = true; });
  return others;
}

function getFieldTypeMenuOpener() {
  const menu = state.fieldTypeMenu;
  return menu.place === "data" ? dom.dataColumnMenuType : getFieldTypeSquare(menu.field, menu.place);
}

function openFieldTypeMenu(field, place = "sidebar") {
  finishDataCellEdit();
  if (!getFieldProfile(field) || isFieldDropped(field)) return false;
  closeFieldTypeMenu({ focus: false });
  const sheet = isNarrowSheet();
  // The sheet stands alone: closing it goes back to the column name.
  if (sheet && state.dataColumnMenu !== null) closeDataColumnMenu({ focus: false });
  state.fieldTypeMenu = { field, place, sheet, inerted: [] };
  renderFieldTypeMenu();
  dom.fieldTypeMenu.classList.toggle("is-sheet", sheet);
  dom.fieldTypeMenu.classList.remove("hidden");
  dom.fieldTypeBackdrop.hidden = !sheet;
  if (sheet) {
    state.fieldTypeMenu.inerted = makeOthersInert([dom.fieldTypeMenu, dom.fieldTypeBackdrop]);
  }
  getFieldTypeMenuOpener()?.setAttribute?.("aria-expanded", "true");
  placeFieldTypeMenu();
  const items = listFieldTypeMenuItems();
  (items.find((item) => item.getAttribute("aria-checked") === "true") || items[0])?.focus?.({ preventScroll: true });
  return true;
}

// The table was checked again, changed or the language switched while the menu is open: drawn again, the
// focus on the same item; closed when its column is gone or removed.
function refreshFieldTypeMenu() {
  const menu = state.fieldTypeMenu;
  if (!menu) return;
  if (!getFieldProfile(menu.field) || isFieldDropped(menu.field) || state.droppedFields.has(menu.field)) {
    closeFieldTypeMenu({ focus: menu.sheet });
    return;
  }
  const focused = listFieldTypeMenuItems().find((item) => item === document.activeElement);
  renderFieldTypeMenu();
  // The square it was opened from is drawn again too.
  getFieldTypeMenuOpener()?.setAttribute?.("aria-expanded", "true");
  placeFieldTypeMenu();
  if (focused) listFieldTypeMenuItems().find((item) => item.dataset.typeKey === focused.dataset.typeKey)?.focus?.({ preventScroll: true });
}

// While changes wait the cells a type cannot read are those of the last check: not said.
function renderFieldTypeMenu() {
  const { field } = state.fieldTypeMenu;
  const profile = getFieldProfile(field);
  dom.fieldTypeTitle.textContent = formatFieldTypeMenuTitle(field);
  dom.fieldTypeItems.innerHTML = Object.keys(FIELD_TYPE_MENU).map((typeKey) => {
    const failures = state.recheckPending ? { count: 0, all: false } : readFieldTypeFailures(field, typeKey);
    const facts = [
      typeKey === profile.inferredTypeKey ? escapeHtml(Lpick(FIELD_TYPE_DETECTED)) : "",
      failures.count ? `<span${failures.all ? ` class="is-failing"` : ""}>${escapeHtml(formatFieldTypeFailures(failures))}</span>` : ""
    ].filter(Boolean).join(" · ");
    return `<button type="button" class="field-type-item" role="menuitemradio" tabindex="-1" aria-checked="${typeKey === profile.typeKey}" data-type-key="${typeKey}"><span class="sidebar-type" aria-hidden="true">${escapeHtml(Lpick(SIDEBAR_TYPE_MARKS[typeKey]))}</span><span class="field-type-words"><span class="field-type-name">${escapeHtml(Lpick(FIELD_TYPE_MENU[typeKey].name))}</span><span class="field-type-note">${escapeHtml(Lpick(FIELD_TYPE_MENU[typeKey].note))}</span>${facts ? `<span class="field-type-note">${facts}</span>` : ""}</span></button>`;
  }).join("");
}

function listFieldTypeMenuItems() {
  return Array.from(dom.fieldTypeItems.querySelectorAll?.("button[data-type-key]") || []);
}

// By the square, or beside the column menu (over it when neither side has room); always inside the window.
function placeFieldTypeMenu() {
  const menu = state.fieldTypeMenu;
  const box = dom.fieldTypeMenu;
  if (!menu || !box.style) return;
  if (menu.sheet) {
    box.style.left = "";
    box.style.top = "";
    return;
  }
  const anchor = menu.place === "data" ? dom.dataColumnMenu : getFieldTypeMenuOpener();
  if (!anchor || !anchor.getBoundingClientRect) return;
  const at = anchor.getBoundingClientRect();
  const viewWidth = document.documentElement.clientWidth;
  let left = at.right + 2;
  let top = at.bottom - 6;
  if (menu.place === "data") {
    const beside = at.right + FIELD_TYPE_MENU_GAP;
    const before = at.left - FIELD_TYPE_MENU_GAP - box.offsetWidth;
    left = beside + box.offsetWidth <= viewWidth - FIELD_TYPE_MENU_GAP ? beside : before >= FIELD_TYPE_MENU_GAP ? before : at.left;
    top = at.top;
  }
  box.style.left = `${Math.max(FIELD_TYPE_MENU_GAP, Math.min(left, viewWidth - FIELD_TYPE_MENU_GAP - box.offsetWidth))}px`;
  box.style.top = `${Math.max(FIELD_TYPE_MENU_GAP, Math.min(top, window.innerHeight - FIELD_TYPE_MENU_GAP - box.offsetHeight))}px`;
}

// focus: back to what opened it (the square, the column menu's first item, or the column name under the sheet).
function closeFieldTypeMenu({ focus = true } = {}) {
  const menu = state.fieldTypeMenu;
  if (!menu) return;
  const opener = getFieldTypeMenuOpener();
  state.fieldTypeMenu = null;
  menu.inerted.forEach((element) => { element.inert = false; });
  dom.fieldTypeMenu.classList.add("hidden");
  dom.fieldTypeBackdrop.hidden = true;
  dom.fieldTypeTitle.textContent = "";
  dom.fieldTypeItems.innerHTML = "";
  opener?.setAttribute?.("aria-expanded", "false");
  if (!focus) return;
  if (menu.place === "data" && state.dataColumnMenu !== null) opener?.focus?.({ preventScroll: true });
  else focusFieldTypeOpener(menu.field, menu.place);
}

function handleFieldTypeMenuClick(event) {
  const item = event.target.closest?.("button[data-type-key]");
  const menu = state.fieldTypeMenu;
  if (!item || !menu) return false;
  closeFieldTypeMenu({ focus: false });
  if (state.dataColumnMenu !== null) closeDataColumnMenu({ focus: false });
  focusFieldTypeOpener(menu.field, menu.place);
  return changeFieldType(menu.field, item.dataset.typeKey, { place: menu.place });
}

// ↑ ↓ Home End go through the items (Enter and Space press them); Esc, Tab and, beside the column menu, ←
// close it.
function handleFieldTypeMenuKeydown(event) {
  const menu = state.fieldTypeMenu;
  if (!menu) return false;
  if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
    const items = listFieldTypeMenuItems();
    const at = items.indexOf(event.target);
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? items.length - 1 : at - 1, Home: 0, End: items.length - 1 }[event.key];
    event.preventDefault();
    items[(to + items.length) % items.length].focus?.();
    return true;
  }
  // In the sheet Tab goes between the items and the close button.
  if (event.key !== "Escape" && !(event.key === "Tab" && !menu.sheet) && !(event.key === "ArrowLeft" && menu.place === "data" && !menu.sheet)) return false;
  event.preventDefault();
  closeFieldTypeMenu();
  return true;
}

function handleFieldTypeMenuOutside(event) {
  if (!state.fieldTypeMenu) return;
  if (event.target.closest?.("#fieldTypeMenu, #dataColumnMenuType, button[data-type-column]")) return;
  closeFieldTypeMenu({ focus: state.fieldTypeMenu.sheet });
}

// The window changed: the menu follows its place, or closes when it would be the other kind.
function handleFieldTypeMenuResize() {
  if (!state.fieldTypeMenu) return;
  if (state.fieldTypeMenu.sheet !== isNarrowSheet()) closeFieldTypeMenu({ focus: false });
  else placeFieldTypeMenu();
}

// A click on a column's square: its menu opens, or closes when it is open.
function handleSidebarTypeClick(event) {
  const square = event.target.closest?.("button[data-type-column]");
  if (!square) return false;
  return toggleFieldTypeMenu(state.fields[Number(square.dataset.typeColumn)], "sidebar");
}

function toggleFieldTypeMenu(field, place) {
  if (state.fieldTypeMenu && state.fieldTypeMenu.place === place && state.fieldTypeMenu.field === field) {
    closeFieldTypeMenu();
    return false;
  }
  return openFieldTypeMenu(field, place);
}

// The column menu's first item.
function toggleDataColumnType() {
  if (state.dataColumnMenu === null) return false;
  if (state.fieldTypeMenu) {
    closeFieldTypeMenu();
    return false;
  }
  return openFieldTypeMenu(state.fields[state.dataColumnMenu], "data");
}
