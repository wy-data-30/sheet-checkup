// Every place a column's name is shown or written (v4.8.0): the pages, the panels, the menus, the bar, the report, the
// exports and their names. walkFieldNames() goes through them and returns what each says; used by easier-editing.test.cjs.
const { Papa, XLSX, elementTexts, v410Page, withFakeDataCells, v406Heads } = require("./helpers.cjs");
const { createScriptContext } = require("./test-context.cjs");

const run = (page, expression) => page.evaluate(expression);
const read = (page, expression) => JSON.parse(page.evaluate(`JSON.stringify(${expression})`));

// The attributes the page sets are kept while action runs (the fake elements keep none).
async function withAttributes(action) {
  const proto = Object.getPrototypeOf(createScriptContext().evaluate("dom.languageSwitch"));
  const original = proto.setAttribute;
  proto.setAttribute = function setAttribute(name, value) { (this.__attributes ??= {})[name] = String(value); };
  try {
    return await action();
  } finally {
    proto.setAttribute = original;
  }
}

// A page with the table imported and its cells and heads in reach.
async function openNamesPage(text, { language = "zh", name = "表.csv" } = {}) {
  const page = await v410Page({ text, name, language });
  withFakeDataCells(page);
  run(page, `dom.dataCellInput.setAttribute = dom.languageSwitch.setAttribute;
    { const cellOf = dom.dataTable.querySelector; dom.dataTable.querySelector = (selector) => (selector.startsWith("td[data-row=") ? cellOf(selector) : null); }
    showModule("dataSection")`);
  v406Heads(page);
  return page;
}

// Renames every column: first to a name of its own, so that no name is another's on the way.
function renameAll(page, names) {
  const fields = read(page, "state.fields");
  fields.forEach((field, at) => run(page, `renameDataColumn(${JSON.stringify(field)}, "过渡${at}w")`));
  fields.forEach((field, at) => run(page, `renameDataColumn(${JSON.stringify(field)}, ${JSON.stringify(names[at])})`));
  return read(page, "state.fields.map(fieldName)");
}

// [[place, text]] of the whole walk. The same steps on the same table give the same places. columns: the positions of the
// columns whose cell, menus and tools are opened, every one when not given.
async function walkFieldNames(page, { columns = null } = {}) {
  const said = [];
  const fields = read(page, "state.fields");
  const take = (step) => Object.entries(elementTexts(page)).forEach(([id, text]) => { if (text.replace(/[ ¦]/g, "")) said.push([`${step} · ${id}`, text]); });
  const write = (step, expression) => said.push([step, String(run(page, expression))]);
  const exportsOf = (step) => {
    run(page, "state.analysisCompletedAt = new Date(2026, 9, 25)");
    write(`${step} · report`, "buildHtmlReport(buildReportData(new Date(2026, 9, 25)))");
    write(`${step} · csv`, "buildCleanedCsvContent(buildCleanedTable())");
    const bytes = run(page, "canExportCleanedTable() ? writeCleanedXlsx(buildCleanedTable()) : null");
    if (bytes) {
      const book = XLSX.read(Buffer.from(bytes), { type: "buffer" });
      said.push([`${step} · xlsx`, JSON.stringify(XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1 }))]);
    }
    write(`${step} · changes`, "buildEditChangesCsvContent()");
    write(`${step} · quoted`, "String(countCsvQuotedCells())");
  };
  const batch = (step) => {
    if (!run(page, "Boolean(state.dataBatch)")) return;
    take(step);
    run(page, "showAllDataBatch()");
    take(`${step} all`);
    run(page, "closeDataBatch()");
  };
  const jump = (step) => {
    take(step);
    if (!run(page, "Boolean(state.dataJump && state.dataJump.items && state.dataJump.items.length)")) return;
    write(`${step} · rows`, "(() => { const list = listDataJumpExport(state.dataJump); return buildProblemRowsFileName(list.category, new Date(2026, 9, 25)) + '\\n' + buildProblemRowsCsvContent(list, listCleanedFields()); })()");
  };

  for (const module of read(page, "MODULE_IDS")) {
    run(page, `showModule("${module}")`);
    take(module);
  }
  run(page, "MODULE_IDS.forEach((id) => showModule(id))");
  take("modules");
  // Every finding open, whole.
  run(page, "(state.checkupOthers || []).forEach((finding, at) => { if (!state.openFindings.has(findingKeyOf(finding))) toggleFinding(finding, at); showWholeFinding(finding, at); })");
  take("findings");
  const kinds = read(page, "CHECKUP_KINDS");
  for (const kind of kinds) {
    run(page, `openDataJump({ cardKind: "${kind}" })`);
    jump(`card ${kind}`);
    run(page, "keepDataJumpPlace?.()");
    take(`card ${kind} kept`);
    run(page, `remindPlaces("${kind}")`);
    run(page, `openDataBatch("${kind}", { module: "overviewSection", kind: "${kind}" })`);
    batch(`fix ${kind}`);
  }
  run(page, 'openDataBatch("garbled", { module: "overviewSection", kind: "garbled" })');
  batch("fix garbled");
  run(page, 'openDataBatch("placeholder", { module: "overviewSection", kind: "placeholder", tier: "maybe" })');
  batch("fix maybe");
  for (let at = 0; at < run(page, "state.problemCategories.length"); at += 1) {
    run(page, `openDataJump({ category: state.problemCategories[${at}] })`);
    jump(`category ${at}`);
  }
  for (let at = 0; at < run(page, "(state.checkupOthers || []).length"); at += 1) {
    run(page, `openDataJump({ finding: state.checkupOthers[${at}] })`);
    jump(`finding ${at}`);
  }
  run(page, "closeDataJump(); toggleDataView()");
  take("problem rows");
  run(page, "toggleDataView(); openDataStandardize()");
  batch("standardize");
  fields.forEach((field, column) => {
    if (columns && !columns.includes(column)) return;
    const name = JSON.stringify(field);
    run(page, `dom.dataTable.innerHTML && (selectDataCell(0, ${column}), startDataCellEdit(0, ${column}))`);
    take(`cell ${column}`);
    run(page, "finishDataCellEdit()");
    v406Heads(page);
    run(page, `openDataColumnMenu(${column})`);
    take(`menu ${column}`);
    for (const tool of ["replace", "standardize", "fillDown"]) {
      run(page, `openDataColumnMenu(${column}); openDataColumnTool("${tool}")`);
      if (tool === "replace") run(page, "if (state.dataBatch) { dom.dataReplaceFind.value = '1'; dom.dataReplaceWith.value = '2'; handleDataReplaceInput(); }");
      batch(`${tool} ${column}`);
    }
    run(page, `closeDataColumnMenu({ focus: false }); openFieldTypeMenu(${name})`);
    take(`types ${column}`);
    run(page, "closeFieldTypeMenu({ focus: false })");
    // A type and back, removed and back: what is said each time.
    const type = run(page, `getFieldProfile(${name}).typeKey`);
    ["category", "numeric", "date", "id", "ignore", type].forEach((other, at) => {
      run(page, `changeFieldType(${name}, "${other}")`);
      take(`type ${column}.${at} ${other}`);
    });
    run(page, `toggleDataColumn(${name}); startDataCellEdit(0, ${column})`);
    take(`removed ${column}`);
    run(page, `startDataNameEdit(${column}); toggleDataColumn(${name})`);
    take(`back ${column}`);
  });
  // Changes of each kind, the list open.
  run(page, `selectDataCell(0, 0); extendDataRange(2, ${Math.min(1, fields.length - 1)}); fillDataRange("改过")`);
  run(page, `applyTableStep({ kind: "cells", cells: [{ index: 3, field: state.fields[0], value: "" }, { index: 3, field: state.fields[state.fields.length - 1], value: "=1" }] })`);
  run(page, 'applyTableStep({ kind: "cells", cells: [{ index: 4, field: state.fields[1] || state.fields[0], value: "x" }] })');
  run(page, `applyTableStep({ kind: "deleteRows", rows: [5] })`);
  run(page, `openDataRowMenu(2)`);
  take("row menu");
  run(page, "closeDataRowMenu({ focus: false }); toggleDataColumn(state.fields[state.fields.length - 1]); toggleDataChangeList(true)");
  take("changes");
  run(page, "openExportPanel()");
  take("export");
  exportsOf("changed");
  run(page, 'closeExportPanel({ focus: false }); MODULE_IDS.forEach((id) => showModule(id))');
  take("after");
  run(page, `setInterfaceLanguage(currentLanguage === "zh" ? "en" : "zh"); rerenderForLanguage()`);
  take("other language");
  exportsOf("other language");
  return said;
}

// What a walk may say of the old names: over the head, its step in the change list, the original value of the change list's CSV.
const withoutOldNames = (text) => text
  .replace(/ title="(?:原来叫：|Was: )[^"]*"/g, "")
  .replace(/列名「[^」]*」改成/g, "列名改成")
  .replace(/Renamed “[^”]*” to/g, "Renamed to")
  .replace(/^(—,[^,\n]*,)[^,\n]*(,[^,\n]*,(?:改列名|Column renamed))/gm, "$1$2");

// What of a walk belongs to the changes themselves: the list, its files and the count of the columns renamed.
const CHANGE_PLACES = /dataChange|sidebarChanges|dataUndo|dataRedo|changesExport|exportEditChanges|checkupHandled|handled|· changes$|dataTools|printFile/i;
const withoutChanges = (text) => {
  const bare = text.replace(/ is-renamed|is-renamed ?/g, "").replace(/ class=""/g, "").replace(/ title="(?:原来叫：|Was: )[^"]*"/g, "");
  const ofChanges = /改了 \d+ 个列名|columns? renamed|按改过的表|uses the changed table/;
  return ofChanges.test(bare) ? bare.split(/(?=[<>])/).filter((piece) => !ofChanges.test(piece)).join("") : bare;
};

// Where two walks of the same steps differ, the changes aside.
function compareWalks(renamed, imported) {
  const texts = new Map(imported);
  return renamed.filter(([place, text]) => !CHANGE_PLACES.test(place) && withoutChanges(text) !== withoutChanges(texts.get(place) ?? "")).map(([place]) => place);
}

// The rows a text names, as file rows: 新 1 is the row after the last one of the file, last. Every other number counts too.
function rowNumbersIn(text, last) {
  const words = text.replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(/新 (\d+)–(\d+)/g, (all, from, to) => `${last + Number(from)}–${last + Number(to)}`).replace(/新 (\d+)/g, (all, line) => String(last + Number(line)))
    .replace(/[Nn]ew (?:rows? )?(\d+)–(\d+)/g, (all, from, to) => `${last + Number(from)}–${last + Number(to)}`)
    .replace(/[Nn]ew row (\d+)/g, (all, line) => String(last + Number(line)))
    .replace(/[Nn]ew (?:rows )?(\d+(?:, \d+)*)/g, (all, lines) => lines.split(", ").map((line) => last + Number(line)).join(", "));
  return (words.match(/\d+/g) || []).sort().join(" ");
}

// Where two walks name other rows, the changes aside, and the repeated rows' sentence (it names the added rows besides each group's first): added (rows added at the end) and imported (the file with them).
function compareRowNumbers(added, imported, last) {
  const texts = new Map(imported);
  const bare = (text) => text.replace(/ class="[^"]*"/g, "").split(/(?=[<>])/).filter((piece) => !/加了 \d+ 行|rows? added|改动 \d+ 处|\d+ changes?\b|改了 \d+ 处|组内容完全相同的行：|groups of identical rows:/.test(piece)).join("");
  const read = added.filter(([place]) => !CHANGE_PLACES.test(place) && !place.endsWith("dataEditNotice"));
  const off = read.filter(([place, text]) => rowNumbersIn(bare(text), last) !== rowNumbersIn(bare(texts.get(place) ?? ""), last)).map(([place, text]) => [place, bare(text), bare(texts.get(place) ?? "")]);
  return { places: read.length, off };
}

// A CSV with its header (the first row nearly full) renamed by make(name, column); { text, names }.
function withHeads(text, make) {
  const rows = Papa.parse(text.replace(/^\ufeff/, "")).data;
  const at = rows.findIndex((row) => row.filter(Boolean).length >= row.length * 0.8);
  rows[at] = rows[at].map(make);
  return { text: Papa.unparse(rows), names: rows[at] };
}

module.exports = { compareWalks, withHeads, openNamesPage, renameAll, walkFieldNames, withAttributes, withoutOldNames, compareRowNumbers };
