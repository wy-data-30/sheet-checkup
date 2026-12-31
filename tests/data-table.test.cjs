// 数据表：表格、跳转条、只看有问题的行、怎么操作。
const {
  APP_PAGE_FILES, readAppPages,
  test, assert, path, createScriptContext, XLSX, fs, indexHtmlSource, put, createExcelContext, readExampleCsv,
  assertInOrder, importCsvFile, PREVIEW_CITIES, previewCsv, repoFile, clickSampleButton, sampleOrdersFetchedText,
  HAN_SPACE_HAN, findOldInterfaceWords, cssRule, textOf, isHidden, csvOfRows, sampleOrdersEn,
  withoutQuoted, importRepoFile, withFakeDataCells, jumpState, openCard, jumpBar, JUMP_FILES, cardHtml, clickFinding,
  COLUMN_FIELDS, wholeColumnRows, commitWholeColumns, columnJump, markedColumn, v400Json, V403_TABLE, v403Key,
  v403Open, v403, v403Steps, v405Line, v406Heads, v410File, v41iPage, v426Table, v426Rows, v426On, v426Open, V426_TEXT,
  buildErrorWorkbook, importWorkbookFile
} = require("./helpers.cjs");
const Papa = require("../vendor/papaparse-5.7.2.min.js");

// [file row, 编号] of each preview row, and the pager.
const previewState = (scope) => ({
  rows: [...scope.elements.get("dataTable").innerHTML.matchAll(/<tr><td class="data-line">([^<]*)<\/td><td data-row="\d+" data-col="0">([^<]*)<\/td>/g)].map((match) => [match[1], match[2]]),
  info: scope.elements.get("dataPageInfo").textContent,
  disabled: ["dataFirstPage", "dataPrevPage", "dataNextPage", "dataLastPage"].map((id) => scope.elements.get(id).disabled)
});

test("the data area shows 50 rows a page with file rows and moves between pages", async () => {
  const scope = await importCsvFile(previewCsv(), "preview.csv");
  let shown = previewState(scope);
  assert.equal(shown.rows.length, 50);
  assert.deepEqual(shown.rows[0], ["2", "R1"]);
  assert.deepEqual(shown.rows[49], ["51", "R50"]);
  assert.equal(shown.info, "第 1 / 3 页，共 120 行");
  assert.deepEqual(shown.disabled, [true, true, false, false]);
  assert.match(scope.elements.get("dataTable").innerHTML, /<th class="data-line-head">行<\/th><th>编号<\/th><th>城市<\/th>/);

  scope.evaluate('goToDataPage("next")');
  shown = previewState(scope);
  assert.deepEqual([shown.rows[0], shown.rows[49]], [["52", "R51"], ["101", "R100"]]);
  assert.equal(shown.info, "第 2 / 3 页，共 120 行");
  assert.deepEqual(shown.disabled, [false, false, false, false]);

  scope.evaluate('goToDataPage("last")');
  shown = previewState(scope);
  assert.equal(shown.rows.length, 20);
  assert.deepEqual(shown.rows[19], ["121", "R120"]);
  assert.equal(shown.info, "第 3 / 3 页，共 120 行");
  assert.deepEqual(shown.disabled, [false, false, true, true]);
  scope.evaluate('goToDataPage("next")');
  assert.equal(previewState(scope).info, "第 3 / 3 页，共 120 行");

  scope.evaluate('goToDataPage("prev")');
  assert.equal(previewState(scope).info, "第 2 / 3 页，共 120 行");
  scope.evaluate('goToDataPage("first")');
  assert.equal(previewState(scope).info, "第 1 / 3 页，共 120 行");
});

test("renderDataArea() clamps the page and works without a page in the state", () => {
  const { context, elements, evaluate } = createScriptContext();
  put(context, "__rows", Array.from({ length: 60 }, (_, index) => ({ 值: String(index) })));
  evaluate('commitTabularData(["值"], __rows, "plain.csv", beginImport())');
  for (const [page, info] of [[99, "第 2 / 2 页，共 60 行"], [0, "第 1 / 2 页，共 60 行"], [-3, "第 1 / 2 页，共 60 行"], [undefined, "第 1 / 2 页，共 60 行"], ["x", "第 1 / 2 页，共 60 行"]]) {
    put(context, "__page", page);
    evaluate("state.dataPage = __page; renderDataArea()");
    assert.equal(elements.get("dataPageInfo").textContent, info, String(page));
  }
  // Rows that did not come through an import have no file row: "—".
  assert.match(elements.get("dataTable").innerHTML, /<tr><td class="data-line">—<\/td><td data-row="0" data-col="0">0<\/td><\/tr>/);
  evaluate("beginImport()");
  assert.equal(evaluate("state.dataPage"), 1);
});

test("the data area heading, pager and its buttons are static in index.html and bound in script.js", () => {
  const html = indexHtmlSource();
  const area = html.slice(html.indexOf('id="dataSection"'), html.indexOf('id="statisticsSection"'));
  assert.match(area, /<h2 id="dataSectionTitle" tabindex="-1">数据表<\/h2>/);
  assert.match(area, /<table id="dataTable" class="data-table" aria-label="数据表，按 Esc 再按 Tab 离开表格"><\/table>/);
  assert.doesNotMatch(area, /前 10 行/);
  const ids = ["dataPageInfo", "dataFirstPage", "dataPrevPage", "dataNextPage", "dataLastPage"];
  ids.forEach((id) => assert.match(area, new RegExp(`id="${id}"`), id));
  const { evaluate } = createScriptContext();
  assert.equal(evaluate(`${JSON.stringify(ids)}.every((id) => Object.keys(dom).includes(id))`), true);
  const script = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
  for (const [id, action] of [["dataFirstPage", "first"], ["dataPrevPage", "prev"], ["dataNextPage", "next"], ["dataLastPage", "last"]]) {
    assert.ok(script.includes(`dom.${id}.addEventListener("click", () => goToDataPage("${action}"));`), id);
  }
});
// ---- The 数据 module ----
// [file row, first value, its tag or "", row index] of each row on the data area's page, and its pager.
const dataAreaState = (scope) => ({
  rows: [...scope.elements.get("dataTable").innerHTML.matchAll(/<tr( class="is-deleted")?><td class="data-line">([^<]*)(?:<span class="data-row-tag">([^<]*)<\/span>)?<\/td><td data-row="(\d+)" data-col="0">([^<]*)<\/td>/g)]
    .map(([, excluded, line, tag, index, value]) => { assert.equal(Boolean(excluded), tag === "已删除" || tag === "Deleted", `row ${line}: the class and the tag go together`); return [line, value, tag || "", Number(index)]; }),
  info: scope.elements.get("dataPageInfo").textContent,
  disabled: ["dataFirstPage", "dataPrevPage", "dataNextPage", "dataLastPage"].map((id) => scope.elements.get(id).disabled)
});

test("v3.5.0 data area: a 数据表 module in the navigation (v4.4.0: after 数据体检), the table in it and none on the first screen", () => {
  const html = indexHtmlSource();
  const hrefs = [...html.slice(html.indexOf('<nav id="moduleNav"'), html.indexOf("</nav>")).matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(hrefs, ["overviewSection", "dataSection", "statisticsSection"]);
  assert.match(html, /<a href="#dataSection">数据表<\/a>/);
  const script = repoFile("script.js");
  assert.ok(script.includes('const MODULE_IDS = ["overviewSection", "dataSection", "statisticsSection"];'));
  // The module sits between the checkup and the statistics, as the navigation.
  const data = html.slice(html.indexOf('<section id="dataSection"'), html.indexOf('<section id="statisticsSection"'));
  assert.ok(html.indexOf('<section id="overviewSection"') < html.indexOf('<section id="dataSection"'));
  assertInOrder(data, [
    '<section id="dataSection" class="section-block">',
    '<h2 id="dataSectionTitle" tabindex="-1">数据表</h2>',
    '<div id="dataTableWrap" class="table-wrap data-table-wrap" tabindex="0"',
    '<table id="dataTable" class="data-table"',
    '<p id="dataPageInfo" class="row-pager-info" aria-live="polite"></p>',
    '<button id="dataFirstPage"', '<button id="dataPrevPage"', '<button id="dataNextPage"', '<button id="dataLastPage"'
  ]);
  // The first screen has no preview any more, and nothing of it is left on the page.
  const overview = html.slice(html.indexOf('<section id="overviewSection"'), html.indexOf('<section id="dataSection"'));
  assert.doesNotMatch(overview, /<table|<details|数据预览/);
  assert.doesNotMatch(html, /previewTable|previewSize|previewPageInfo|preview-details|"preview\./);
  const ids = ["dataTableWrap", "dataTable", "dataPageInfo", "dataFirstPage", "dataPrevPage", "dataNextPage", "dataLastPage"];
  const { evaluate } = createScriptContext();
  assert.deepEqual(ids.filter((id) => !evaluate(`Object.keys(dom).includes(${JSON.stringify(id)})`)), []);
  for (const [id, action] of [["dataFirstPage", "first"], ["dataPrevPage", "prev"], ["dataNextPage", "next"], ["dataLastPage", "last"]]) {
    assert.ok(script.includes(`dom.${id}.addEventListener("click", () => goToDataPage("${action}"));`), id);
  }
  const english = JSON.parse(evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual([english["nav.data"], english["data.title"]], ["Table", "Table"]);
  assert.equal(evaluate("typeof renderPreview + typeof goToPreviewPage + typeof formatPreviewSize"), "undefinedundefinedundefined");
});

test("v3.5.0 data area: every row of the file in file order, 50 a page", async () => {
  const scope = await importCsvFile(previewCsv(), "preview.csv");
  let shown = dataAreaState(scope);
  assert.equal(shown.rows.length, 50);
  assert.deepEqual(shown.rows[0], ["2", "R1", "", 0]);
  assert.deepEqual(shown.rows[49], ["51", "R50", "", 49]);
  assert.equal(shown.info, "第 1 / 3 页，共 120 行");
  assert.deepEqual(shown.disabled, [true, true, false, false]);
  assert.match(scope.elements.get("dataTable").innerHTML, /<thead><tr><th class="data-line-head">行<\/th><th>编号<\/th><th>城市<\/th><\/tr><\/thead>/);
  scope.evaluate('goToDataPage("next")');
  const pageTwo = dataAreaState(scope);
  assert.deepEqual([pageTwo.rows[0], pageTwo.rows[49], pageTwo.info], [["52", "R51", "", 50], ["101", "R100", "", 99], "第 2 / 3 页，共 120 行"]);
  scope.evaluate('goToDataPage("last")');
  shown = dataAreaState(scope);
  assert.deepEqual([shown.rows.length, shown.rows[19], shown.info, shown.disabled], [20, ["121", "R120", "", 119], "第 3 / 3 页，共 120 行", [false, false, true, true]]);
  // A field configuration rebuild keeps the rows, so the page stays; a new import starts at page 1.
  scope.evaluate('changeFieldType("城市", "ignore")');
  assert.equal(dataAreaState(scope).info, "第 3 / 3 页，共 120 行");
  // Rows that came without an import have no file row: "—"; one row reads as one.
  const { context, elements, evaluate } = createScriptContext();
  put(context, "__rows", [{ 值: "a" }]);
  evaluate('commitTabularData(["值"], __rows, "plain.csv", beginImport())');
  assert.match(elements.get("dataTable").innerHTML, /<tbody><tr><td class="data-line">—<\/td><td data-row="0" data-col="0">a<\/td><\/tr><tr class="is-add-row">/);
  evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.match(elements.get("dataTable").innerHTML, /<th class="data-line-head">Row<\/th>/);
  // The page is clamped, and a new import starts again at page 1 with nothing kept.
  put(context, "__rows", Array.from({ length: 60 }, (_, index) => ({ 值: String(index) })));
  evaluate('commitTabularData(["值"], __rows, "plain.csv", beginImport()); state.dataPage = 99; renderDataArea()');
  assert.equal(elements.get("dataPageInfo").textContent, "Page 2 of 2, 60 rows");
  evaluate("beginImport()");
  assert.deepEqual([evaluate("state.dataPage"), elements.get("dataTable").innerHTML, elements.get("dataPageInfo").textContent], [1, "", ""]);
});

test("v3.5.0 data area: a kept total stays in place marked 不进统计, not gray (v4.3.0), a deleted row with its own mark, and the sentence counts both", async () => {
  const orders = await clickSampleButton(sampleOrdersFetchedText());
  const plain = dataAreaState(orders);
  assert.equal(plain.rows.length, 42);
  assert.equal(plain.info, "第 1 / 1 页，共 42 行");
  const lines = orders.evaluate("JSON.stringify(state.rows.map((row) => getSourceRowNumber(row)))");
  assert.deepEqual(plain.rows.map(([line]) => Number(line)), JSON.parse(lines));
  orders.evaluate("__keepTotals()");
  orders.evaluate("__deleteRepeats()");
  const left = JSON.parse(orders.evaluate("JSON.stringify([...getExcludedIndexSet()].sort((a, b) => a - b))"));
  assert.equal(left.length, 2);
  const shown = dataAreaState(orders);
  assert.equal(shown.rows.length, 42);
  assert.deepEqual(shown.rows.filter(([, , tag]) => tag).map(([, , tag, index]) => [tag, index]), [["已删除", left[0]], ["不进统计", left[1]]]);
  assert.equal(shown.info, "第 1 / 1 页，共 42 行，删掉了 1 行，1 行合计不进统计");
  orders.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  const english = dataAreaState(orders);
  assert.deepEqual(english.rows.filter(([, , tag]) => tag).map(([, , tag]) => tag), ["Deleted", "Not in stats"]);
  assert.equal(english.info, "Page 1 of 1, 42 rows, 1 deleted, 1 total row not in stats");
  orders.evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  orders.evaluate("undoTableStep()");
  assert.equal(dataAreaState(orders).info, "第 1 / 1 页，共 42 行，1 行合计不进统计");
  orders.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.equal(dataAreaState(orders).info, "Page 1 of 1, 42 rows, 1 total row not in stats");
  orders.evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  orders.evaluate("__remindTotals()");
  assert.deepEqual(dataAreaState(orders), plain);
});

test("v3.5.0 data area: one function writes a cell with data-row and data-col; the area reads its rows through getDataAreaRows()", () => {
  const { context, elements, evaluate } = createScriptContext();
  // A field name with quotes and brackets: the cells carry its position, never the name.
  put(context, "__rows", [{ '名"<称>': "x<y>", 数: "1" }, { '名"<称>': " a ", 数: "&2" }]);
  evaluate('commitTabularData([\'名"<称>\', "数"], __rows, "q.csv", beginImport())');
  assert.equal(evaluate("getDataAreaRows() === state.rows"), true);
  put(context, "__cellValue", 'a"<b>&');
  assert.equal(evaluate("buildDataAreaCellHtml(7, 3, __cellValue)"), '<td data-row="7" data-col="3">a&quot;&lt;b&gt;&amp;</td>');
  const html = elements.get("dataTable").innerHTML;
  assert.match(html, /<th>名&quot;&lt;称&gt;<\/th><th>数<\/th>/);
  // The two rows, and the row to add after them.
  assert.equal([...html.matchAll(/<td data-row="(\d+)" data-col="(\d+)">/g)].map((match) => `${match[1]}:${match[2]}`).join(" "), "0:0 0:1 1:0 1:1 2:0 2:1");
  assert.match(html, /<td data-row="0" data-col="0">x&lt;y&gt;<\/td><td data-row="0" data-col="1">1<\/td>/);
  // displayValue() as everywhere: the edge spaces are not shown.
  assert.match(html, /<td data-row="1" data-col="0">a<\/td><td data-row="1" data-col="1">&amp;2<\/td>/);
  assert.doesNotMatch(html, /data-field/);
  // Every row the area shows comes through getDataAreaRows(), counted on a draw; it never reads
  // the analysis rows.
  evaluate("globalThis.__dataRowsCalls = 0; globalThis.__dataRowsOriginal = getDataAreaRows; getDataAreaRows = function () { globalThis.__dataRowsCalls += 1; return globalThis.__dataRowsOriginal(); }");
  evaluate("globalThis.__analysisCalls = 0; globalThis.__analysisOriginal = getIncludedRows; getIncludedRows = function () { globalThis.__analysisCalls += 1; return globalThis.__analysisOriginal(); }");
  evaluate('renderDataArea(); goToDataPage("last")');
  assert.ok(evaluate("globalThis.__dataRowsCalls") >= 2);
  assert.equal(evaluate("globalThis.__analysisCalls"), 0);
});

test("v3.5.0 data area: the header row and the row column stay put in a table that scrolls both ways; no gray rows (v4.3.0)", () => {
  const css = repoFile("style.css");
  assert.match(cssRule(css, ".data-table-wrap"), /min-width: 0;\s*overflow: auto;/);
  // The header row: every th of a table is sticky at the top with its own colour; the row
  // column: the first cell of every row in a .table-wrap is sticky at the left.
  assert.match(css, /\nth \{\r?\n  position: sticky;\r?\n  top: 0;\r?\n  z-index: 2;\r?\n  background: #fafafb;/);
  assert.match(css, /\n\.table-wrap :is\(td, th\):first-child \{\r?\n  position: sticky;\r?\n  left: 0;/);
  // The kept totals are not gray.
  assert.doesNotMatch(css, /is-excluded/);
  assert.match(cssRule(css, ".data-table .data-row-tag"), /font-size: 12px;/);
  assert.match(cssRule(css, ".data-table td"), /max-width: 30em;[\s\S]*white-space: nowrap;/);
  // Printed, the whole page of rows shows: no scrolling box.
  const print = css.slice(css.indexOf("@media print {"));
  assert.match(print, /\.data-table-area \{\s*display: block;\s*height: auto !important;\s*\}\s*\.data-table-wrap \{\s*overflow: visible;\s*\}/);
});

test("v3.5.0 data area: the new sentences in both languages, no old words, no space between Han characters", () => {
  const scope = createScriptContext();
  const sayIn = (language, call) => {
    scope.evaluate(`setInterfaceLanguage(${JSON.stringify(language)})`);
    return scope.evaluate(call);
  };
  const english = JSON.parse(scope.evaluate("JSON.stringify(I18N_EN)"));
  const pairs = [
    ["formatDataPageInfo(2, 3, 120)", "第 2 / 3 页，共 120 行", "Page 2 of 3, 120 rows"],
    ["formatDataPageInfo(1, 1, 1)", "第 1 / 1 页，共 1 行", "Page 1 of 1, 1 row"],
    ["formatDataPageInfo(1, 1, 42, 1, 2)", "第 1 / 1 页，共 42 行，删掉了 1 行，2 行合计不进统计", "Page 1 of 1, 42 rows, 1 deleted, 2 total rows not in stats"],
    ["formatDataPageInfo(1, 247, 12345, 1234)", "第 1 / 247 页，共 12,345 行，删掉了 1,234 行", "Page 1 of 247, 12,345 rows, 1,234 deleted"],
    ["formatDataPageInfo(1, 1, 42, 0, 1)", "第 1 / 1 页，共 42 行，1 行合计不进统计", "Page 1 of 1, 42 rows, 1 total row not in stats"]
  ].map(([call, zh, en]) => {
    assert.equal(sayIn("zh", call), zh, call);
    assert.equal(sayIn("en", call), en, call);
    return [zh, en];
  });
  const html = indexHtmlSource();
  // The static guard checks that each of these has its key; here, what the words say.
  const wrap = html.match(/<div id="dataTableWrap" class="table-wrap data-table-wrap" tabindex="0" aria-label="([^"]+)">/);
  assert.ok(wrap && /<h2 id="dataSectionTitle" tabindex="-1">数据表<\/h2>/.test(html));
  const words = (name) => JSON.parse(scope.evaluate(`JSON.stringify(${name})`));
  pairs.push(["数据表", english["data.title"]], [wrap[1], english["data.tableWrap"]], words("DATA_AREA_ROW_HEAD"), words("DATA_AREA_NOT_COUNTED_TAG"), words("DATA_AREA_KEPT_TAG"));
  assert.deepEqual(pairs.slice(-4), [["数据表，可横向和纵向滚动", "Data table, scrolls both ways"], ["行", "Row"], ["不进统计", "Not in stats"], ["不用改", "Kept as is"]]);
  const hits = [];
  for (const [zh, en] of pairs) {
    findOldInterfaceWords("v3.5.0", zh, hits);
    if (/排除|剔除|移除/.test(zh)) hits.push(`排除 / 剔除 / 移除: ${zh}`);
    if (HAN_SPACE_HAN.test(zh)) hits.push(`a space between two Chinese characters: ${zh}`);
    if (/[A-Za-z0-9][㐀-鿿]/.test(zh)) hits.push(`no space after Latin letters or digits: ${zh}`);
    if (/[\p{Script=Han}\u3000-\u303f\uff01-\uff0f\uff1a-\uff20]/u.test(en)) hits.push(`Chinese in the English: ${en}`);
    if (/["']|\bcategor(y|ies)\b|\bempty\b|n['’]t\b|\b1 rows\b|\bthese 1\b/i.test(en)) hits.push(`English wording: ${en}`);
  }
  assert.deepEqual(hits, []);
});
test("v3.5.0 data area: a type change, blanks, rows left out and a language keep the page; an import and a worksheet switch go back to page 1", async () => {
  // 120 rows with a writing to clear and five repeated rows; page 3 of 3.
  const lines = Array.from({ length: 115 }, (_, index) => `R${index + 1},${PREVIEW_CITIES[index % 3]},${index % 10 ? index : "N/A"}`);
  const csv = `编号,城市,数量\r\n${[...lines, ...lines.slice(0, 5)].join("\r\n")}\r\n`;
  const scope = await importCsvFile(csv, "pages.csv");
  scope.evaluate('goToDataPage("last")');
  const onLast = (step, apart = "") => {
    assert.equal(scope.evaluate("state.dataPage"), 3, step);
    assert.equal(scope.elements.get("dataPageInfo").textContent, `第 3 / 3 页，共 120 行${apart}`, step);
    assert.match(scope.elements.get("dataTable").innerHTML, /<tbody><tr><td class="data-line">102<\/td>/, step);
  };
  onLast("last page");
  assert.ok(scope.evaluate("state.placeholders.length") > 0);
  scope.evaluate("__clearCommonWritings()");
  assert.equal(scope.evaluate("state.placeholders.length"), 0);
  onLast("cleared");
  scope.evaluate('changeFieldType("城市", "ignore")');
  assert.equal(scope.evaluate('getFieldProfile("城市").typeKey'), "ignore");
  onLast("type change");
  assert.equal(scope.evaluate('__deleteRepeats()'), true);
  onLast("rows deleted", "，删掉了 5 行");
  assert.equal((scope.elements.get("dataTable").innerHTML.match(/<tr class="is-deleted">/g) || []).length, 5);
  assert.equal(scope.evaluate('undoTableStep()'), true);
  onLast("rows back");
  assert.doesNotMatch(scope.elements.get("dataTable").innerHTML, /is-deleted/);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual([scope.evaluate("state.dataPage"), scope.elements.get("dataPageInfo").textContent], [3, "Page 3 of 3, 120 rows"]);
  scope.evaluate('setInterfaceLanguage("zh")');
  onLast("language and back");
  // A new import of as many rows: page 1, although page 3 is there too.
  scope.evaluate('commitTabularData(state.fields.slice(), state.rows.slice(), "again.csv", beginImport())');
  assert.deepEqual([scope.evaluate("state.dataPage"), scope.elements.get("dataPageInfo").textContent], [1, "第 1 / 3 页，共 120 行"]);
  // commitTabularData() alone (a commit that did not come through beginImport()) goes back as well.
  scope.evaluate('goToDataPage("last"); commitTabularData(state.fields.slice(), state.rows.slice(), "again.csv", state.activeImportId)');
  assert.equal(scope.evaluate("state.dataPage"), 1);
  // Another worksheet of the same file, with three pages of its own.
  const sheets = createExcelContext();
  const book = XLSX.utils.book_new();
  for (const name of ["甲表", "乙表"]) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["编号", "城市"], ...Array.from({ length: 120 }, (_, index) => [`${name}${index + 1}`, PREVIEW_CITIES[index % 3]])]), name);
  }
  put(sheets.context, "__book", XLSX.write(book, { type: "array", bookType: "xlsx" }));
  sheets.evaluate('(() => { const id = beginImport(); importExcelSheet(readExcelSheet(__book, "甲表"), "pages.xlsx", "甲表", id, { bytes: __book, fileName: "pages.xlsx", sheetNames: ["甲表", "乙表"] }); })()');
  sheets.evaluate('goToDataPage("last")');
  assert.equal(sheets.evaluate("state.dataPage"), 3);
  await sheets.evaluate('switchExcelSheet("乙表", "sidebar")');
  assert.deepEqual([sheets.evaluate("state.sourceSheetName"), sheets.evaluate("state.dataPage"), sheets.elements.get("dataPageInfo").textContent], ["乙表", 1, "第 1 / 3 页，共 120 行"]);
  assert.match(sheets.elements.get("dataTable").innerHTML, /<td data-row="0" data-col="0">乙表1<\/td>/);
});

test("v3.5.0 go to row: a file row opens its page, its row flashes and its row cell takes the focus; a row that is not there says so", async () => {
  const scope = await importCsvFile(previewCsv(), "preview.csv");
  const log = withFakeDataCells(scope);
  const go = (value) => { scope.evaluate(`dom.dataGoToRow.value = ${JSON.stringify(value)}; goToDataRow()`); return [scope.evaluate("state.dataPage"), textOf(scope, "dataGoToMessage"), log()]; };
  // Row 102 is the 101st record (the header is row 1): page 3.
  assert.deepEqual(go("102"), [3, "", ['row 100 scroll {"block":"center","behavior":"instant"}', "row 100 +is-flash", 'line 100 focus -1 {"preventScroll":true}']]);
  assert.match(scope.elements.get("dataTable").innerHTML, /<tbody><tr><td class="data-line">102<\/td>/);
  assert.equal(go(" 2 ")[0], 1);
  assert.equal(go("51")[0], 1);
  assert.equal(go("52")[0], 2);
  assert.equal(go("121")[0], 3);
  // Not there: the page stays, nothing flashes; the sentence follows the language.
  for (const value of ["1", "122", "99999"]) assert.deepEqual(go(value), [3, `文件里没有第 ${value} 行（可能是表头、空行或标题行）。`, []], value);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(textOf(scope, "dataGoToMessage"), "Row 99999 is not in the table (it may be the header, a blank row or a title row).");
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(textOf(scope, "dataGoToMessage"), "文件里没有第 99999 行（可能是表头、空行或标题行）。");
  // No row number: a sentence in the same place, in the language shown; nothing moves.
  for (const value of ["abc", "1.5", "0", "-3", "00", "1e2"]) assert.deepEqual(go(value), [3, "请填一个行号，比如 25。", []], value);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(textOf(scope, "dataGoToMessage"), "Enter a row number, such as 25.");
  scope.evaluate('setInterfaceLanguage("zh")');
  // Nothing written: nothing happens, an old sentence goes.
  for (const value of ["", "  "]) assert.deepEqual(go(value), [3, "", []], value);
  assert.equal(go("2")[1], "");
});

test("v3.5.0 go to row: the title row, blank rows and cells with line breaks are counted as the file counts them; rows without a number are never found", async () => {
  const scope = await importCsvFile('销售报表,,\r\n编号,城市,备注\r\nR1,北京,"a\r\nb"\r\n\r\nR2,上海,c\r\n', "titled.csv");
  const lines = JSON.parse(scope.evaluate("JSON.stringify(state.rows.map((row) => getSourceRowNumber(row)))"));
  assert.deepEqual(lines, [3, 6]);
  const log = withFakeDataCells(scope);
  for (const [value, found] of [[1, false], [2, false], [3, true], [4, false], [5, false], [6, true]]) {
    scope.evaluate(`dom.dataGoToRow.value = "${value}"; goToDataRow()`);
    assert.equal(textOf(scope, "dataGoToMessage") === "", found, String(value));
    assert.deepEqual(log().filter((line) => line.includes("+is-flash")), found ? [`row ${lines.indexOf(value)} +is-flash`] : [], String(value));
  }
  const { context, elements, evaluate } = createScriptContext();
  put(context, "__rows", [{ 值: "a" }, { 值: "b" }]);
  evaluate('commitTabularData(["值"], __rows, "plain.csv", beginImport()); dom.dataGoToRow.value = "1"; goToDataRow()');
  assert.equal(elements.get("dataGoToMessage").textContent, "文件里没有第 1 行（可能是表头、空行或标题行）。");
});

test("v3.5.0 go to row: the rows' numbers are read on the first use only, not on import, and forgotten with the import", async () => {
  const scope = await importCsvFile(previewCsv(), "preview.csv");
  withFakeDataCells(scope);
  assert.equal(scope.evaluate("state.dataRowIndex"), null);
  scope.evaluate("globalThis.__lineCalls = 0; globalThis.__lineOf = getSourceRowNumber; getSourceRowNumber = (row) => { __lineCalls += 1; return __lineOf(row); }");
  const calls = (code) => { scope.evaluate("__lineCalls = 0"); scope.evaluate(code); return scope.evaluate("__lineCalls"); };
  // 120 rows for the numbers, 50 for the page drawn; then only the page.
  assert.equal(calls('dom.dataGoToRow.value = "30"; goToDataRow()'), 170);
  assert.equal(calls('dom.dataGoToRow.value = "60"; goToDataRow()'), 50);
  assert.equal(calls('dom.dataGoToRow.value = "900"; goToDataRow()'), 0);
  scope.evaluate('commitTabularData(state.fields.slice(), state.rows.slice(0, 10), "again.csv", state.activeImportId)');
  assert.equal(scope.evaluate("state.dataRowIndex"), null);
  scope.evaluate('dom.dataGoToRow.value = "500"; goToDataRow()');
  assert.notEqual(textOf(scope, "dataGoToMessage"), "");
  scope.evaluate("beginImport()");
  assert.deepEqual([scope.evaluate("state.dataRowIndex"), textOf(scope, "dataGoToMessage"), scope.elements.get("dataGoToRow").value], [null, "", ""]);
});

test("v3.5.0 go to row: the box, its button and the words around it are static and bound; Enter works too; no flash with reduced motion", () => {
  const html = indexHtmlSource();
  const data = html.slice(html.indexOf('<section id="dataSection"'), html.indexOf('<section id="statisticsSection"'));
  assertInOrder(data, ['<div id="dataTableWrap"', '<p id="dataPageInfo"', '<div class="data-go-to">', '<label id="dataGoToBefore" for="dataGoToRow"></label>', '<input id="dataGoToRow" type="text" inputmode="numeric" autocomplete="off">', '<span id="dataGoToAfter"></span>',
    '<button id="dataGoToButton" class="secondary-button" type="button">跳转</button>', '<span id="dataGoToMessage" class="data-go-to-message" role="status"></span>']);
  const script = repoFile("script.js");
  assert.ok(script.includes('dom.dataGoToButton.addEventListener("click", goToDataRow);'));
  assert.match(script, /dom\.dataGoToRow\.addEventListener\("keydown", \(event\) => \{\s*if \(event\.key !== "Enter"\) return;\s*event\.preventDefault\(\);\s*goToDataRow\(\);\s*\}\);/);
  const { elements, evaluate } = createScriptContext();
  assert.deepEqual(["dataGoToBefore", "dataGoToRow", "dataGoToAfter", "dataGoToButton", "dataGoToMessage"].filter((id) => !evaluate(`Object.keys(dom).includes("${id}")`)), []);
  evaluate('commitTabularData(["值"], [{ 值: "a" }], "plain.csv", beginImport())');
  assert.deepEqual(["dataGoToBefore", "dataGoToAfter"].map((id) => elements.get(id).textContent), ["跳到第", "行"]);
  evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.deepEqual(["dataGoToBefore", "dataGoToAfter"].map((id) => elements.get(id).textContent), ["Go to row", ""]);
  assert.equal(JSON.parse(evaluate("JSON.stringify(I18N_EN)"))["data.goTo"], "Go");
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  // Inset shadows, not a background: the row cell stays opaque over the cells under it.
  assert.match(cssRule(css, ".data-table tr.is-flash td"), /animation: data-row-flash 1s ease-out;/);
  assert.match(css, /@keyframes data-row-flash \{\s*0%, 35% \{ box-shadow: inset 0 0 0 100px rgba\(0, 104, 224, 0\.14\); \}/);
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf("@media print {")));
  assert.match(reduced, /\.data-table tr\.is-flash td \{ animation: none; \}/);
});
// The outlined cell or row of the page drawn: [row index, column or "row"], and the marked ones.
const markedCells = (scope) => {
  const html = scope.elements.get("dataTable").innerHTML;
  return {
    current: [...html.matchAll(/<td data-row="(\d+)" data-col="(\d+)" class="is-problem is-current">/g)].map(([, row, col]) => `${row}:${col}`)
      .concat([...html.matchAll(/<tr class="is-problem-row is-current-row"><td class="data-line">[^]*?<td data-row="(\d+)"/g)].map(([, row]) => `${row}:row`)),
    all: [...html.matchAll(/<td data-row="(\d+)" data-col="(\d+)" class="is-problem(?: is-current)?">/g)].map(([, row, col]) => `${row}:${col}`)
      .concat([...html.matchAll(/<tr class="is-problem-row(?: is-current-row)?"><td class="data-line">[^]*?<td data-row="(\d+)"/g)].map(([, row]) => `${row}:row`))
  };
};
const CHECKUP_KIND_LIST = ["suspectedTotal", "duplicateRows", "formulaError", "conversion", "placeholder", "dateStyle", "lookAlike", "parseWarnings"];

test("v3.5.0 jump: every card's places are the checkup's cells, in row then column order, and the rows named when not as many", async () => {
  const seen = new Set();
  const more = [];
  for (const file of JUMP_FILES) {
    const scope = await importRepoFile(file, { language: "zh" });
    const kinds = JSON.parse(scope.evaluate("JSON.stringify(state.checkupSummary.kinds.map((item) => ({ kind: item.kind, cells: item.cells.map(({ index, field }) => [index, field]), rows: item.rows.length })))"));
    const cards = JSON.parse(scope.evaluate("JSON.stringify(Object.fromEntries(state.checkupCards.map((card) => [card.kind, card.rows])))"));
    const fields = JSON.parse(scope.evaluate("JSON.stringify(state.fields)"));
    for (const { kind, cells, rows } of kinds) {
      seen.add(kind);
      assert.equal(openCard(scope, kind), true, `${file} ${kind}`);
      const jump = jumpState(scope);
      const expected = cells.slice().sort((a, b) => a[0] - b[0] || fields.indexOf(a[1]) - fields.indexOf(b[1]));
      assert.deepEqual(jump.items.map(({ index, field }) => [index, field]), expected, `${file} ${kind}`);
      assert.equal(jump.rowCount, rows);
      assert.equal(cards[kind], rows, "the card's figure is the rows");
      if (rows !== cells.length) more.push(`${path.basename(file)} ${kind} ${cells.length} ${rows}`);
      assert.equal(jumpBar(scope).position, `第 1 / ${cells.length} 处${rows === cells.length ? "" : `（${rows} 行）`}`, `${file} ${kind}`);
    }
  }
  assert.deepEqual([...seen].sort(), CHECKUP_KIND_LIST.slice().sort(), "every kind but cutNumber, which none of these files has");
  assert.deepEqual(more, ["写法不一致.csv lookAlike 12 11", "公式错误.xlsx formulaError 7 5", "field-inference-edge-cases.csv dateStyle 10 7"]);
});

test("v3.5.0 jump: previous and next stop at the ends, open the place's page, mark its kind and say where it is, in both languages", async () => {
  const scope = await importRepoFile("tests/fixtures/stage3/写法不一致.csv", { language: "zh" });
  const log = withFakeDataCells(scope);
  openCard(scope, "lookAlike");
  const { items } = jumpState(scope);
  const fields = JSON.parse(scope.evaluate("JSON.stringify(state.fields)"));
  assert.equal(items.length, 12);
  for (let at = 0; at < items.length; at += 1) {
    const { index, field } = items[at];
    const bar = jumpBar(scope);
    const place = `${index}:${fields.indexOf(field)}`;
    assert.deepEqual([bar.hidden, bar.kind, bar.field, bar.position, bar.disabled], [false, "同一个值，写法不一样", `「${field}」`, `第 ${at + 1} / 12 处（11 行）`, [at === 0, at === 11]]);
    assert.deepEqual(markedCells(scope).current, [place]);
    assert.deepEqual(markedCells(scope).all, items.map((item) => `${item.index}:${fields.indexOf(item.field)}`));
    // The place is the selected cell, and the focus is on the selected cell's input, put in that very cell.
    const [line, value] = JSON.parse(scope.evaluate(`JSON.stringify([getSourceRowNumber(state.rows[${index}]), displayValue(state.rows[${index}][${JSON.stringify(field)}])])`));
    assert.deepEqual(log(), [`${place} +is-selected`, `${place} scroll {"block":"center","inline":"center","behavior":"instant"}`, 'bar scroll {"block":"start","behavior":"instant"}']);
    assert.deepEqual([JSON.parse(scope.evaluate("JSON.stringify(state.dataCell)")), scope.context.__cells.focused, scope.evaluate("__cells.parent.get(dom.dataCellInput)"), scope.context.__cells.label],
      [{ row: index, col: fields.indexOf(field) }, "dataCellInput", place, `第 ${line} 行「${field}」：${value || "（空值）"}`]);
    scope.context.__cells.focused = null;
    assert.equal(bar.live, `第 ${line} 行「${field}」：${value || "（空值）"}，第 ${at + 1} / 12 处`);
    assert.equal(bar.note, scope.evaluate(`listProblemRows({ kind: "lookAlike", field: ${JSON.stringify(field)} }).items.find((item) => item.index === ${index}).note`));
    scope.evaluate("stepDataJump(1)");
  }
  assert.equal(jumpState(scope).position, 11, "no wrapping around");
  assert.deepEqual(log(), []);
  scope.evaluate('setInterfaceLanguage("en")');
  const english = jumpBar(scope);
  assert.deepEqual([english.kind, english.field, english.position], ["Same value, written differently", `“${items[11].field}”`, "12 of 12 (11 rows)"]);
  scope.evaluate("stepDataJump(-1)");
  const last = items[10];
  assert.match(jumpBar(scope).live, new RegExp(`^Row \\d+, “${last.field}”: .*, 11 of 12$`));
  for (let i = 0; i < 13; i += 1) scope.evaluate("stepDataJump(-1)");
  assert.deepEqual([jumpState(scope).position, jumpBar(scope).disabled], [0, [true, false]]);
  // Another page: the place's own.
  const messy = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  openCard(messy, "duplicateRows");
  const rows = jumpState(messy).items.map((item) => item.index);
  rows.forEach((index, at) => {
    assert.equal(messy.evaluate("state.dataPage"), Math.floor(index / 50) + 1);
    assert.deepEqual(markedCells(messy).current, [`${index}:row`]);
    assert.deepEqual(markedCells(messy).all, rows.filter((row) => Math.floor(row / 50) === Math.floor(index / 50)).map((row) => `${row}:row`));
    assert.equal(jumpBar(messy).field, "");
    assert.match(jumpBar(messy).note, /^第 \d+ 组(（保留）)?$/);
    assert.match(jumpBar(messy).live, new RegExp(`^第 \\d+ 行，第 ${at + 1} / 24 处$`));
    messy.evaluate("stepDataJump(1)");
  });
  // A place given opens there: a cell, a row.
  openCard(messy, "duplicateRows", { index: rows[7], field: "门店" });
  assert.equal(jumpState(messy).position, 7);
  const conversion = JSON.parse(messy.evaluate('JSON.stringify(buildDataJumpItems("conversion", null))'));
  openCard(messy, "conversion", conversion[5]);
  assert.equal(jumpState(messy).position, 5);
  assert.equal(openCard(messy, "formulaError"), false, "no such kind here");
  assert.equal(jumpState(messy).position, 5, "nothing changed");
});

test("v3.5.0 jump: a quality category's places are its list's rows in row order, with the cell the list points at; a row with two reading issues is one place", async () => {
  let categories = 0;
  for (const file of JUMP_FILES) {
    const scope = await importRepoFile(file, { language: "zh" });
    const all = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories.map((category) => ({ category, items: listProblemRows(category).items.map(({ index, highlightField }) => ({ index, highlightField })) })))"));
    for (const { category, items } of all) {
      const opened = scope.evaluate(`openDataJump({ category: ${JSON.stringify(category)} })`);
      const wholeRow = ["suspectedTotal", "duplicateRows", "parseWarnings"].includes(category.kind);
      const indexes = [...new Set(items.map((item) => item.index).filter((index) => index !== null))].sort((a, b) => a - b);
      assert.equal(opened, indexes.length > 0, `${file} ${category.kind}`);
      if (!opened) continue;
      categories += 1;
      assert.deepEqual(jumpState(scope).items, indexes.map((index) => ({ index, field: wholeRow ? null : category.field })), `${file} ${JSON.stringify(category)}`);
      assert.equal(jumpState(scope).cardKind, null);
      // The select names the category; there is no 这张卡片的全部 without a card.
      const at = all.findIndex((entry) => entry.category === category);
      assert.equal(scope.elements.get("dataJumpCategory").value, String(at));
      assert.doesNotMatch(scope.elements.get("dataJumpCategory").innerHTML, /这张卡片的全部/);
      assert.equal(textOf(scope, "dataJumpKind"), "");
    }
  }
  assert.ok(categories > 40, String(categories));
  const twice = await importCsvFile("甲,乙\r\n1,2\r\n3\r\n4,5\r\n", "warn.csv");
  twice.evaluate("state.parseWarnings = [...state.parseWarnings, { ...state.parseWarnings[0] }]");
  assert.equal(twice.evaluate('listProblemRows({ kind: "parseWarnings" }).items.length'), 2);
  twice.evaluate('openDataJump({ category: { kind: "parseWarnings" } })');
  assert.deepEqual(jumpState(twice).items, [{ index: 1, field: null }]);
  assert.equal(jumpBar(twice).note.split("第 3 行").length, 3, "both notes");
});

test("v3.5.0 jump: the select changes the category, everything on the card comes first; × closes, 回到数据体检 goes to the card and flashes it", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  openCard(scope, "conversion");
  const options = () => [...scope.elements.get("dataJumpCategory").innerHTML.matchAll(/<option value="([^"]*)"( selected)?>([^<]*)<\/option>/g)].map(([, value, selected, text]) => [value, Boolean(selected), text]);
  const labels = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories.map(formatProblemCategoryLabel))"));
  assert.deepEqual(options(), [["", true, "这张卡片的全部"], ...labels.map((label, index) => [String(index), false, label])]);
  const at = labels.findIndex((label) => label.startsWith("认不出的数字或日期 · 金额"));
  scope.evaluate(`selectDataJumpCategory("${at}")`);
  // Contract 28: the list counts the spellings the card leaves to 像是空值的写法 (23 and 14 here).
  assert.equal(jumpState(scope).items.length, 23);
  assert.deepEqual(options().filter(([, selected]) => selected), [[String(at), true, labels[at]]]);
  assert.equal(textOf(scope, "dataJumpKind"), "");
  scope.evaluate('selectDataJumpCategory("")');
  assert.equal(jumpState(scope).items.length, 22);
  assert.equal(textOf(scope, "dataJumpKind"), "认不出的数字或日期");
  scope.evaluate('selectDataJumpCategory("999")');
  assert.equal(jumpState(scope).items.length, 22);
  const page = scope.evaluate("state.dataPage");
  scope.evaluate("closeDataJump()");
  assert.deepEqual([jumpState(scope), isHidden(scope, "dataJumpBar"), scope.evaluate("state.dataPage"), textOf(scope, "dataJumpLive")], [null, true, page, ""]);
  assert.doesNotMatch(scope.elements.get("dataTable").innerHTML, /is-problem|is-current/);
  openCard(scope, "conversion");
  scope.evaluate('globalThis.__back = []; flashCheckupCard = (card) => __back.push(card.id); globalThis.__getElement = document.getElementById; document.getElementById = (id) => id.startsWith("checkupCard-") ? { id, scrollIntoView(options) { __back.push(JSON.stringify(options)); } } : __getElement.call(document, id)');
  scope.evaluate("backFromDataJump()");
  assert.deepEqual([JSON.parse(scope.evaluate("JSON.stringify(__back)")), scope.evaluate("document.body.dataset.module")], [['{"block":"start"}', "checkupCard-conversion"], "overviewSection"]);
  // The card is in 已处理: the top of the first screen, no card.
  openCard(scope, "placeholder");
  scope.evaluate("__back.length = 0; __clearCommonWritings(); backFromDataJump()");
  assert.deepEqual([JSON.parse(scope.evaluate("JSON.stringify(__back)")), scope.evaluate("document.body.dataset.module")], [[], "overviewSection"]);
});

test("v3.5.0 jump (v4.3.0: 不用改 and 重新提醒 in place of 不计入分析): every place of the card kept, the bar says 这一类都处理了, the page stays; 重新提醒 goes back to the place", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  openCard(scope, "duplicateRows");
  for (let i = 0; i < 9; i += 1) scope.evaluate("stepDataJump(1)");
  const before = { jump: jumpState(scope), bar: jumpBar(scope), page: scope.evaluate("state.dataPage") };
  assert.equal(scope.evaluate('keepPlaces("duplicateRows").length'), 24);
  assert.deepEqual(jumpState(scope).items, []);
  const bar = jumpBar(scope);
  assert.deepEqual([bar.hidden, bar.kind, bar.field, bar.position, bar.note], [false, "整行重复", "", "这一类都处理了。", ""]);
  assert.deepEqual(["dataJumpCategory", "dataJumpPrev", "dataJumpNext", "dataJumpBack", "dataJumpClose"].map((id) => isHidden(scope, id)), [true, true, true, false, false]);
  assert.doesNotMatch(scope.elements.get("dataTable").innerHTML, /is-problem/);
  assert.equal(scope.evaluate("state.dataPage"), before.page, "the page stays");
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(jumpBar(scope).position, "All of these are handled.");
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(scope.evaluate('remindPlaces("duplicateRows")'), true);
  assert.deepEqual({ jump: jumpState(scope), bar: jumpBar(scope), page: scope.evaluate("state.dataPage") }, before);
  // Deleted: the same.
  assert.equal(scope.evaluate('__deleteRepeats()'), true);
  assert.equal(jumpBar(scope).position, "这一类都处理了。");
  // A total too, and a kind of cells.
  const orders = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { language: "zh" });
  for (const kind of ["suspectedTotal", "dateStyle"]) {
    openCard(orders, kind);
    assert.ok(jumpState(orders).items.length > 0, kind);
    assert.ok(orders.evaluate(`keepPlaces("${kind}").length`) > 0, kind);
    assert.equal(jumpBar(orders).position, "这一类都处理了。", kind);
  }
});

test("v3.5.0 jump: a rebuild takes the places again and stays at the place it was at, or the first one after it (v4.0.0, R31); a language takes nothing again; imports close the bar", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh", count: ["buildDataJumpItems"] });
  openCard(scope, "conversion");
  for (let i = 0; i < 20; i += 1) scope.evaluate("stepDataJump(1)");
  assert.deepEqual([jumpState(scope).position, jumpState(scope).items.length, jumpState(scope).items[20]], [20, 22, { index: 263, field: "日期" }]);
  scope.calls();
  const before = JSON.stringify([jumpState(scope), jumpBar(scope), scope.evaluate("state.dataPage"), scope.elements.get("dataTable").innerHTML]);
  // A language: only words.
  scope.evaluate("globalThis.__items = state.dataJump.items");
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(scope.evaluate("state.dataJump.items === __items"), true);
  assert.equal(jumpBar(scope).note, `Not recognized as a ${jumpState(scope).items[20].field === "日期" ? "date" : "number"}`);
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(JSON.stringify([jumpState(scope), jumpBar(scope), scope.evaluate("state.dataPage"), scope.elements.get("dataTable").innerHTML]), before);
  assert.equal(scope.calls().buildDataJumpItems, 0);
  // A type change that leaves 8 of the 22 (the 日期 ones): the same place, row 263 日期, now 7th of 8 (by the ordinal it would be the 8th); the page as it was, the 金额 cells unmarked.
  const page = scope.evaluate("state.dataPage");
  scope.evaluate('changeFieldType("金额", "category")');
  assert.equal(scope.calls().buildDataJumpItems, 1);
  assert.deepEqual([jumpState(scope).items.length, jumpState(scope).position, jumpState(scope).items[jumpState(scope).position], jumpBar(scope).position, scope.evaluate("state.dataPage")], [8, 6, { index: 263, field: "日期" }, "第 7 / 8 处", page]);
  assert.ok(jumpState(scope).items.every((item) => item.field === "日期"));
  // Back to the automatic types: still row 263 日期, the 21st of 22 again.
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual([jumpState(scope).items.length, jumpState(scope).position, jumpState(scope).items[20]], [22, 20, { index: 263, field: "日期" }]);
  // Treated as blank: the placeholder card has none left.
  openCard(scope, "placeholder");
  scope.evaluate("__clearCommonWritings()");
  assert.deepEqual([jumpState(scope).items.length, jumpBar(scope).position], [0, "这一类都处理了。"]);
  // A new import, and a commit of its own, close the bar and clear its message.
  openCard(scope, "conversion");
  scope.evaluate('setDataJumpMessage("x"); commitTabularData(state.fields.slice(), state.rows.slice(), "again.csv", state.activeImportId)');
  assert.deepEqual([jumpState(scope), isHidden(scope, "dataJumpBar"), textOf(scope, "dataJumpMessage")], [null, true, ""]);
  openCard(scope, "conversion");
  scope.evaluate("beginImport()");
  assert.deepEqual([jumpState(scope), isHidden(scope, "dataJumpBar"), scope.elements.get("dataTable").innerHTML], [null, true, ""]);
});

test("v3.5.0 jump: the bar is static, bound and in both languages; its words use no old word", () => {
  const html = indexHtmlSource();
  const data = html.slice(html.indexOf('<section id="dataSection"'), html.indexOf('<section id="statisticsSection"'));
  assertInOrder(data, ['<div class="data-toolbar">', '<div id="dataJumpBar" class="data-jump hidden" role="group" aria-label="逐处查看">', '<strong id="dataJumpKind"></strong>', '<select id="dataJumpCategory" aria-label="问题类别"></select>', '<span id="dataJumpField"></span>',
    '<span id="dataJumpPosition" class="data-jump-position"></span>', '<span id="dataJumpNote" class="data-jump-note"></span>', ">‹ 上一处</button>", ">下一处 ›</button>", ">回到数据体检</button>", 'aria-label="关闭">×</button>',
    '<p id="dataJumpMessage" class="data-jump-message" role="status"></p>', '<p id="dataJumpLive" class="visually-hidden" aria-live="polite"></p>', '<div id="dataTableWrap"']);
  const script = repoFile("script.js");
  for (const line of ['dom.dataJumpPrev.addEventListener("click", () => stepDataJump(-1));', 'dom.dataJumpNext.addEventListener("click", () => stepDataJump(1));', 'dom.dataJumpBack.addEventListener("click", backFromDataJump);', 'dom.dataJumpClose.addEventListener("click", closeDataJump);',
    'dom.dataJumpCategory.addEventListener("change", () => selectDataJumpCategory(dom.dataJumpCategory.value));']) assert.ok(script.includes(line), line);
  const scope = createScriptContext();
  const hits = [];
  for (const [call, zh, en] of [
    ["formatDataJumpPosition(3, 12, 12)", "第 3 / 12 处", "3 of 12"], ["formatDataJumpPosition(1, 11, 10)", "第 1 / 11 处（10 行）", "1 of 11 (10 rows)"], ["formatDataJumpPosition(1, 2, 1)", "第 1 / 2 处（1 行）", "1 of 2 (1 row)"], ["formatDataJumpPosition(1000, 12345, 12345)", "第 1,000 / 12,345 处", "1,000 of 12,345"],
    ['formatDataJumpLive(47, "基本工资", "N/A", 3, 12)', "第 47 行「基本工资」：N/A，第 3 / 12 处", "Row 47, “基本工资”: N/A, 3 of 12"], ['formatDataJumpLive(47, null, "", 3, 12)', "第 47 行，第 3 / 12 处", "Row 47, 3 of 12"], ['formatDataJumpLive(null, "x", "", 1, 1)', "没有行号的一行「x」：（空值），第 1 / 1 处", "A row without a number, “x”: (Blank), 1 of 1"],
    ["Lpick(DATA_JUMP_WHOLE_CARD)", "这张卡片的全部", "Everything on this card"], ["Lpick(DATA_JUMP_HANDLED)", "这一类都处理了。", "All of these are handled."],
    ["formatDataRowNumberNeeded()", "请填一个行号，比如 25。", "Enter a row number, such as 25."]
  ]) {
    scope.evaluate('setInterfaceLanguage("zh")');
    assert.equal(scope.evaluate(call), zh);
    scope.evaluate('setInterfaceLanguage("en")');
    assert.equal(scope.evaluate(call), en);
    findOldInterfaceWords("v3.5.0 jump", zh, hits);
    if (HAN_SPACE_HAN.test(zh)) hits.push(zh);
    if (/["']|\bcategor(y|ies)\b|\bempty\b|n['’]t\b|\b1 rows\b/i.test(withoutQuoted(en))) hits.push(en);
  }
  assert.deepEqual(hits, []);
  const english = JSON.parse(scope.evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual(["data.jump", "data.jumpCategory", "data.jumpPrev", "data.jumpNext", "data.jumpBack", "data.jumpClose"].map((key) => english[key]), ["One place at a time", "Kind of problem", "‹ Previous", "Next ›", "Back to Checkup", "Close"]);
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  // A kind's places are in a light tint of its color, opaque; blue is only the place the bar is on.
  assert.match(css, /\n\.data-table td\.is-problem,\n\.data-table tr\.is-problem-row td \{\n  background: var\(--data-tint\);/);
  assert.match(cssRule(css, ".data-table td.is-current"), /box-shadow: inset 0 0 0 2px var\(--primary\);/);
  assert.match(cssRule(css, ".data-table tr.is-current-row td"), /box-shadow: inset 0 2px 0 var\(--primary\), inset 0 -2px 0 var\(--primary\);/);
});
// ---- The ways into the data area ----
const cardEntry = (scope, dataset) => scope.evaluate(`handleCheckupClick({ target: { closest: (selector) => selector === "button[data-checkup-action]" ? { dataset: ${JSON.stringify(dataset)}, isConnected: true } : null } })`);

test("v3.5.0 entries: every card opens the data area with its own places: 查看 is the main button, or a second one to its left", async () => {
  const seen = new Map();
  for (const file of JUMP_FILES) {
    const scope = await importRepoFile(file, { language: "zh" });
    for (const card of JSON.parse(scope.evaluate("JSON.stringify(buildCheckupCards().map((card) => [card.kind, card.action.type, card.action.label]))"))) {
      const [kind, type, label] = card;
      seen.set(kind, (seen.get(kind) || new Set()).add(type));
      const html = cardHtml(scope, kind);
      const buttons = [...html.matchAll(/<button class="(checkup-open-data(?: checkup-keep)?|checkup-action)" type="button" data-checkup-action="([^"]+)" data-checkup-kind="([^"]+)"[^>]*>([^<]*)<\/button>/g)].map((match) => match.slice(1, 5));
      const main = ["checkup-action", type, kind, label];
      // The left button says 逐个改 (去看 for 读取有疑问), or 去看这一行 / 去改这一格 for one place.
      const places = scope.evaluate(`state.checkupSummary.kinds.find((item) => item.kind === "${kind}").cells.length`);
      const words = places === 1 ? (["suspectedTotal", "duplicateRows", "parseWarnings"].includes(kind) ? "去看这一行" : "去改这一格") : (kind === "parseWarnings" ? "去看" : "逐个改");
      assert.deepEqual(buttons, [...(type === "view" ? [main] : [["checkup-open-data", "open", kind, words], main]), ["checkup-open-data checkup-keep", "keep", kind, "不用改"]], `${file} ${kind}`);
      assert.ok(html.includes('<div class="checkup-card-foot">'));
      const before = scope.evaluate("JSON.stringify([state.keptPlaces.size, state.editSteps.length])");
      cardEntry(scope, { checkupAction: type === "view" ? "view" : "open", checkupKind: kind });
      const jump = jumpState(scope);
      assert.deepEqual([jump.cardKind, jump.category, jump.position, scope.evaluate("document.body.dataset.module")], [kind, null, 0, "dataSection"], `${file} ${kind}`);
      assert.equal(jump.items.length, scope.evaluate(`state.checkupSummary.kinds.find((item) => item.kind === "${kind}").cells.length`));
      assert.equal(scope.evaluate("JSON.stringify([state.keptPlaces.size, state.editSteps.length])"), before, "nothing else done");
      scope.evaluate("closeDataJump(); showModule('overviewSection')");
    }
  }
  assert.deepEqual([...seen].map(([kind, types]) => [kind, [...types].sort()]).sort(), [["conversion", ["batch"]], ["dateStyle", ["batch"]], ["duplicateRows", ["batch"]], ["formulaError", ["batch"]], ["lookAlike", ["batch"]], ["parseWarnings", ["view"]], ["placeholder", ["batch"]], ["suspectedTotal", ["batch"]]]);
  const en = await sampleOrdersEn();
  assert.match(cardHtml(en, "duplicateRows"), /<button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="duplicateRows" aria-label="Fix each: Duplicate rows">Fix each<\/button>/);
});

test("v3.5.0 entries: a sample's row number opens that very cell or row, at its ordinal", async () => {
  let opened = 0;
  const kinds = new Set();
  for (const file of JUMP_FILES) {
    const scope = await importRepoFile(file, { language: "zh" });
    const cards = JSON.parse(scope.evaluate("JSON.stringify(state.checkupCards)"));
    for (const card of cards) {
      assert.equal(card.places.length, card.samples.length, `${file} ${card.kind}`);
      const html = cardHtml(scope, card.kind);
      const buttons = [...html.matchAll(/<button type="button" class="checkup-sample-line" data-checkup-action="sample" data-checkup-kind="([^"]+)" data-checkup-sample="(\d+)" aria-label="在数据表里看第 ([\d,]+) 行">([\d,]+)<\/button>/g)];
      assert.deepEqual(buttons.map((match) => [match[1], Number(match[2]), match[3], match[4]]), card.samples.flatMap((sample, at) => (sample.line === null ? [] : [[card.kind, at, sample.line.toLocaleString("en-US"), sample.line.toLocaleString("en-US")]])), `${file} ${card.kind}`);
      assert.doesNotMatch(html, /<span class="checkup-sample-line">/);
      card.samples.forEach((sample, at) => {
        if (sample.line === null) { assert.equal(card.places[at], null); return; }
        const { index, field } = card.places[at];
        // The place is the sample's: its file row, its value as the card shows it.
        assert.equal(scope.evaluate(`getSourceRowNumber(state.rows[${index}])`), sample.line);
        if (field !== null && card.kind !== "formulaError") assert.equal(scope.evaluate(`state.rows[${index}][${JSON.stringify(field)}]`).trim(), String(sample.value).trim(), `${file} ${card.kind}`);
        cardEntry(scope, { checkupAction: "sample", checkupKind: card.kind, checkupSample: String(at) });
        const jump = jumpState(scope);
        assert.equal(jump.cardKind, card.kind);
        assert.deepEqual(jump.items[jump.position], { index, field });
        const cells = JSON.parse(scope.evaluate(`JSON.stringify(buildDataJumpItems("${card.kind}", null))`));
        assert.equal(jump.position, cells.findIndex((cell) => cell.index === index && cell.field === field));
        opened += 1;
        kinds.add(card.kind);
        scope.evaluate("closeDataJump()");
      });
    }
  }
  assert.ok(opened > 30, String(opened));
  assert.deepEqual([...kinds].sort(), CHECKUP_KIND_LIST.filter((kind) => kind !== "dateStyle").sort());
  // Two cells of one row in one card: the second sample opens the second cell.
  const writing = await importRepoFile("tests/fixtures/stage3/写法不一致.csv", { language: "zh" });
  const cells = JSON.parse(writing.evaluate('JSON.stringify(buildDataJumpItems("lookAlike", null))'));
  const pair = cells.findIndex((cell, at) => at && cells[at - 1].index === cell.index);
  writing.evaluate(`state.checkupCards.find((card) => card.kind === "lookAlike").places = ${JSON.stringify([cells[pair - 1], cells[pair]])}`);
  cardEntry(writing, { checkupAction: "sample", checkupKind: "lookAlike", checkupSample: "1" });
  assert.equal(jumpState(writing).position, pair);
});

test("v3.5.0 entries: every kind of problem opens in the table at any of its rows, with the kind chosen in the bar (v4.4.0: the quality page's list of rows is gone)", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  const categories = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));
  assert.equal(categories.length, 17);
  for (const category of categories) {
    const items = JSON.parse(scope.evaluate(`JSON.stringify(listProblemRows(${JSON.stringify(category)}).items.map(({ index, line }) => [index, line]))`)).filter(([index]) => index !== null);
    const [index, line] = items[Math.floor(items.length / 2)];
    assert.equal(scope.evaluate(`openDataJump({ category: ${JSON.stringify(category)}, index: ${index} })`), true, category.kind);
    const jump = jumpState(scope);
    assert.deepEqual([jump.cardKind, jump.category, jump.items[jump.position].index, scope.evaluate("document.body.dataset.module")], [null, { kind: category.kind, ...(category.field === undefined ? {} : { field: category.field }), ...(category.key === undefined ? {} : { key: category.key }) }, index, "dataSection"], category.kind);
    assert.equal(scope.evaluate(`getSourceRowNumber(state.rows[${index}])`), line, category.kind);
    assert.deepEqual([...new Set(jump.items.map((item) => item.index))].sort((a, b) => a - b), [...new Set(items.map(([at]) => at))].sort((a, b) => a - b), category.kind);
  }
  // A reading issue without an imported row has no place in the table: a kind with nothing else does not open.
  scope.evaluate("state.parseWarnings = [{ ...state.parseWarnings[0], row: 99999 }, { ...state.parseWarnings[0], row: null }]");
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(listProblemRows({ kind: "parseWarnings" }).items.map(({ index, line }) => [index, line]))')), [[null, 99999], [null, null]]);
  assert.equal(scope.evaluate('openDataJump({ category: { kind: "parseWarnings" } })'), false);
});
test("v3.5.0 entries: the places are in a light tint of their kind's color, with no less contrast than before; blue is only the current place", async () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const luminance = (color) => { const [r, g, b] = color.map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  const tints = new Map([...css.matchAll(/\n\.data-table\[data-kind="([^"]+)"\] \{ --data-tint: (#[0-9a-f]{6}); \}/g)].map((match) => [match[1], match[2]]));
  assert.deepEqual([...tints.keys()].sort(), [...CHECKUP_KIND_LIST, "cutNumber"].sort());
  const plain = css.match(/\n\.data-table \{ --data-tint: (#[0-9a-f]{6}); \}/)[1];
  for (const [kind, tint] of tints) {
    const dot = rgb(css.split(`.sidebar-dot[data-kind="${kind}"] { background: `)[1]);
    const percents = Array.from({ length: 16 }, (_, at) => at + 5).filter((percent) => dot.every((value, at) => Math.round(value * percent / 100 + 255 * (1 - percent / 100)) === rgb(tint)[at]));
    assert.ok(percents.length > 0, `${kind}: ${tint} is not its color on white`);
  }
  // The text of a row in and out of the analysis; the tint before was #e6f0fd.
  for (const tint of [...tints.values(), plain]) for (const text of ["#1c1c1e", "#636366"]) assert.ok(contrast(rgb(tint), rgb(text)) >= contrast(rgb("#e6f0fd"), rgb(text)), `${tint} ${text}`);
  assert.match(css, /\n {2}--text: #1c1c1e;\n {2}--text-secondary: #636366;/);
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  const kindOf = () => scope.elements.get("dataTable").dataset.kind;
  for (const card of JSON.parse(scope.evaluate("JSON.stringify(state.checkupCards.map((item) => item.kind))"))) {
    cardEntry(scope, { checkupAction: "open", checkupKind: card });
    assert.equal(kindOf(), card);
  }
  scope.evaluate('openDataJump({ category: state.problemCategories.find((item) => item.kind === "missing") })');
  assert.equal(kindOf(), "missing");
  scope.evaluate("closeDataJump()");
  assert.equal(kindOf(), "");
});

test("v3.5.0 entries: above 640 px the bar has no room it does not need, so it is one row when everything fits", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const block = css.slice(css.indexOf("@media (min-width: 641px) {"));
  const wide = block.slice(0, block.indexOf("\n}\n"));
  assertInOrder(wide, [".data-jump .data-jump-note {\n    flex: 1 1 auto;\n    max-width: calc(100% - 350px);", ".data-jump .data-jump-note:empty {\n    display: none;", ".data-jump strong:not(:empty) + select {\n    width: 190px;"]);
  // Up to 640 px as before.
  assert.match(cssRule(css, ".data-jump-note"), /flex: 1 1 160px;/);
  assert.match(cssRule(css, ".data-jump-buttons"), /margin-left: auto;/);
});
const jumpOptions = (scope) => [...scope.elements.get("dataJumpCategory").innerHTML.matchAll(/<option value="([^"]*)"( selected)?>([^<]*)<\/option>/g)].map(([, value, selected, text]) => [value, Boolean(selected), text]);
// What a finding says it has, and its places worked out from the quality lists, nothing of the bar's code.
const findingPlaces = (scope, position) => {
  const finding = JSON.parse(scope.evaluate(`JSON.stringify(state.checkupOthers[${position}])`));
  const list = (category) => JSON.parse(scope.evaluate(`JSON.stringify(listProblemRows(${JSON.stringify(category)}).items.map((item) => item.index))`)).map((index) => [index, category.field]);
  const sum = (items) => items.reduce((total, item) => total + item.count, 0);
  const total = new Set(JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotals.map((item) => item.index))")));
  const fields = JSON.parse(scope.evaluate("JSON.stringify(state.fields)"));
  const of = {
    idDuplicate: () => [JSON.parse(scope.evaluate(`JSON.stringify(qualityOf("idDuplicateRowIndexes").get(${JSON.stringify(finding.field)}).length)`)), list({ kind: "idDuplicate", field: finding.field })],
    blanks: () => [finding.count, JSON.parse(scope.evaluate("JSON.stringify(getQualityProfiles().filter((profile) => profile.missingCount > 0 && !(profile.typeKey !== 'ignore' && profile.missingCount === getQualityRowCount())).map((profile) => profile.field))")).flatMap((field) => list({ kind: "missing", field }))],
    maybe: () => [sum(finding.entries), finding.entries.flatMap(({ field, key }) => list({ kind: "placeholder", field, key }))],
    outliers: () => [sum(finding.parts), finding.parts.flatMap(({ field }) => list({ kind: "outlier", field }))],
    labelMismatch: () => [finding.count, JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotalLabelIndexes)")).filter((index) => !total.has(index)).map((index) => [index, null])]
  }[finding.kind];
  if (!of) return null;
  const [count, cells] = of();
  const unique = [...new Map(cells.map((cell) => [JSON.stringify(cell), cell])).values()];
  return { kind: finding.kind, count, cells: unique.sort((a, b) => a[0] - b[0] || fields.indexOf(a[1]) - fields.indexOf(b[1])) };
};

test("v3.5.1 findings: every finding with places opens the bar at as many cells as it says, in row then column order, with nothing kept and with the totals and repeated rows kept", async () => {
  const seen = {};
  for (const file of JUMP_FILES) {
    const scope = await importRepoFile(file, { language: "zh" });
    for (const step of ["", "left out"]) {
      if (step) scope.evaluate("if (state.suspectedTotals.length) __keepTotals(); if (state.duplicateRows) keepPlaces('duplicateRows')");
      const count = scope.evaluate("(state.checkupOthers || []).length");
      for (let position = 0; position < count; position += 1) {
        const expected = findingPlaces(scope, position);
        if (!expected) continue;
        const where = `${file} ${step} ${expected.kind}`;
        seen[expected.kind] = (seen[expected.kind] || 0) + 1;
        assert.equal(expected.cells.length, expected.count, where);
        scope.evaluate('showModule("overviewSection")');
        scope.evaluate(`handleCheckupFindingClick({ target: { closest: () => ({ dataset: { checkupFinding: "${position}" } }) } })`);
        assert.equal(scope.context.document.body.dataset.module, "dataSection", where);
        const jump = jumpState(scope);
        assert.deepEqual(jump.items.map(({ index, field }) => [index, field]), expected.cells, where);
        const rows = new Set(expected.cells.map(([index]) => index)).size;
        assert.equal(jumpBar(scope).position, `第 1 / ${expected.count} 处${rows === expected.count ? "" : `（${rows} 行）`}`, where);
        if (expected.cells.length > 1) {
          scope.evaluate("stepDataJump(1)");
          const [index, field] = expected.cells[1];
          assert.deepEqual(markedCells(scope).current, [`${index}:${field === null ? "row" : scope.evaluate(`state.fields.indexOf(${JSON.stringify(field)})`)}`], where);
        }
      }
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), ["blanks", "idDuplicate", "labelMismatch", "maybe", "outliers"]);
});

test("v3.5.1 findings: an entirely blank column is not in 空值, an ignored column with blanks is; a cell is one place", async () => {
  const messy = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  clickFinding(messy, "blanks");
  assert.equal(jumpState(messy).items.length, 23);
  assert.equal(jumpState(messy).items.some((item) => item.field === "备注"), false);
  const fields = JSON.parse(messy.evaluate('JSON.stringify(state.checkupOthers.find((item) => item.kind === "blanks").fields)'));
  assert.equal(fields.includes("备注"), false);
  messy.evaluate('changeFieldType("备注", "ignore")');
  const now = JSON.parse(messy.evaluate('JSON.stringify(state.checkupOthers.find((item) => item.kind === "blanks"))'));
  assert.equal(now.fields.includes("备注"), true, "an ignored column is counted as blanks, not as entirely blank");
  assert.deepEqual([jumpState(messy).items.length, now.count], [23 + messy.evaluate("state.rows.length"), 23 + messy.evaluate("state.rows.length")]);
  // The same category twice in a finding: each cell once.
  messy.evaluate('globalThis.__twice = state.checkupOthers.find((item) => item.kind === "blanks"); __twice.fields.push(__twice.fields[0])');
  assert.equal(messy.evaluate('buildDataJumpItems(null, null, __twice).length'), now.count);
});

test("v3.5.1 findings: several spellings of 像是空值的写法 in several columns are one finding's places; a possible total is not one of 写着合计或小计", async () => {
  const rows = Array.from({ length: 24 }, (_, index) => [`n${index % 4}`, index === 3 || index === 9 ? "无" : index === 5 ? "-" : `p${index % 3}`, index === 5 ? "无" : `q${index % 5}`]);
  const scope = await importCsvFile(csvOfRows(["名称", "备注", "说明"], rows), "maybe.csv");
  assert.equal(scope.evaluate('state.checkupOthers.find((item) => item.kind === "maybe").entries.length'), 3);
  clickFinding(scope, "maybe");
  assert.deepEqual(jumpState(scope).items.map(({ index, field }) => [index, field]), [[3, "备注"], [5, "备注"], [5, "说明"], [9, "备注"]]);
  assert.equal(jumpBar(scope).position, "第 1 / 4 处（3 行）");
  const labels = [["甲", 10], ["乙", 20], ["合计", 30], ["A小计", 999], ["B小计", 998], ["丙", 5]];
  const totals = await importCsvFile(csvOfRows(["名称", "金额"], labels), "labels.csv");
  assert.equal(totals.evaluate("state.suspectedTotals.length"), 1);
  clickFinding(totals, "labelMismatch");
  assert.deepEqual(jumpState(totals).items, [{ index: 3, field: null }, { index: 4, field: null }]);
});

test("v3.5.1 findings: the bar has the finding's short name, a dot of no kind and 这条发现的全部 first; the select goes to a category and back", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  const names = { idDuplicate: ["编号重复", "Duplicate IDs"], blanks: ["空值", "Blanks"], maybe: ["像是空值的写法", "Values that may mean blank"], outliers: ["偏大或偏小", "Unusually high or low"], labelMismatch: ["写着合计或小计", "Labelled as totals"], garbled: ["乱码", "Garbled text"], mistyped: ["像是填错的格", "May be mistyped"] };
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(Object.entries(CHECKUP_FINDING_NAMES).map(([kind, words]) => [kind, words]))")).map(([kind, words]) => [kind, words.zh ?? words[0], words.en ?? words[1]]), Object.entries(names).map(([kind, [zh, en]]) => [kind, zh, en]));
  const labels = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories.map(formatProblemCategoryLabel))"));
  for (const kind of JSON.parse(scope.evaluate("JSON.stringify(state.checkupOthers.map((item) => item.kind))")).filter((kind) => names[kind])) {
    clickFinding(scope, kind);
    assert.equal(jumpBar(scope).kind, names[kind][0]);
    assert.deepEqual([isHidden(scope, "dataJumpDot"), scope.elements.get("dataJumpDot").dataset.kind, scope.elements.get("dataTable").dataset.kind], [false, "", kind]);
    assert.deepEqual(jumpOptions(scope), [["", true, "这条发现的全部"], ...(kind === "labelMismatch" ? [] : labels.map((label, index) => [String(index), false, label]))], kind);
  }
  // A whole row: no column, no quality list to take a note from.
  clickFinding(scope, "labelMismatch");
  assert.deepEqual([jumpBar(scope).field, jumpBar(scope).note], ["", ""]);
  assert.ok(jumpState(scope).items.every((item) => item.field === null));
  assert.match(jumpBar(scope).live, /^第 \d+ 行，第 1 \/ 5 处$/);
  const labelPage = Math.floor(jumpState(scope).items[0].index / 50);
  assert.deepEqual(markedCells(scope).all, jumpState(scope).items.filter((item) => Math.floor(item.index / 50) === labelPage).map((item) => `${item.index}:row`));
  // The notes are the problem-row viewer's.
  clickFinding(scope, "outliers");
  const { index, field } = jumpState(scope).items[0];
  const note = scope.evaluate(`listProblemRows({ kind: "outlier", field: ${JSON.stringify(field)} }).items.find((item) => item.index === ${index}).note`);
  assert.ok(note);
  assert.equal(jumpBar(scope).note, note);
  // To a category with a card, and back to the finding.
  clickFinding(scope, "blanks");
  const at = labels.findIndex((label) => label.startsWith("认不出的数字或日期 · 金额"));
  scope.evaluate(`selectDataJumpCategory("${at}")`);
  assert.deepEqual([jumpState(scope).items.length, jumpBar(scope).kind, scope.elements.get("dataTable").dataset.kind, scope.elements.get("dataJumpDot").dataset.kind], [23, "", "conversion", "conversion"]);
  assert.deepEqual(jumpOptions(scope).filter(([, selected]) => selected), [[String(at), true, labels[at]]]);
  assert.equal(jumpOptions(scope)[0][2], "这条发现的全部");
  scope.evaluate('selectDataJumpCategory("")');
  assert.deepEqual([jumpState(scope).items.length, jumpBar(scope).kind], [23, "空值"]);
  assert.ok(jumpState(scope).items.every((item) => item.field !== "金额" || scope.evaluate(`isMissing(state.rows[${item.index}]["金额"])`)));
  // A category without a card has no dot, as before.
  scope.evaluate(`selectDataJumpCategory("${labels.findIndex((label) => label.startsWith("空值"))}")`);
  assert.equal(isHidden(scope, "dataJumpDot"), true);
  // 编号重复 is a finding's kind and a category's: the dot is the finding's only.
  clickFinding(scope, "idDuplicate");
  assert.equal(isHidden(scope, "dataJumpDot"), false);
  scope.evaluate(`selectDataJumpCategory(String(state.problemCategories.findIndex((item) => item.kind === "idDuplicate")))`);
  assert.deepEqual([isHidden(scope, "dataJumpDot"), jumpBar(scope).kind], [true, ""]);
  clickFinding(scope, "blanks");
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual([jumpBar(scope).kind, jumpOptions(scope)[0]], ["Blanks", ["", true, "Everything in this finding"]]);
  // A card's bar still says 这张卡片的全部, a category's has neither.
  scope.evaluate('setInterfaceLanguage("zh")');
  openCard(scope, "conversion");
  assert.equal(jumpOptions(scope)[0][2], "这张卡片的全部");
  scope.evaluate("openDataJump({ category: state.problemCategories[0] })");
  assert.equal(jumpOptions(scope).length, labels.length);
  // The dot of no kind is gray; a kind's color still wins.
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(cssRule(css, ".sidebar-dot"), /background: #8e8e93;/);
  assert.ok(css.indexOf("\n.sidebar-dot {") < css.indexOf('\n.sidebar-dot[data-kind="suspectedTotal"]'));
});

test("v3.5.1 findings: 回到数据体检 goes to the finding and flashes it, also from a category; to the top when it is gone", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  scope.evaluate('globalThis.__back = []; flashCheckupCard = (line) => __back.push(line.id); dom.checkupOthersList.querySelector = (selector) => ({ id: selector, scrollIntoView(options) { __back.push(JSON.stringify(options)); } })');
  const back = () => { scope.evaluate("__back.length = 0; backFromDataJump()"); return JSON.parse(scope.evaluate("JSON.stringify([...__back, document.body.dataset.module])")); };
  for (const kind of ["idDuplicate", "blanks", "outliers", "labelMismatch"]) {
    const position = clickFinding(scope, kind);
    const expected = ['{"block":"start"}', `[data-checkup-finding="${position}"]`, "overviewSection"];
    assert.deepEqual(back(), expected, kind);
  }
  const position = clickFinding(scope, "blanks");
  scope.evaluate('selectDataJumpCategory("1")');
  assert.deepEqual(back(), ['{"block":"start"}', `[data-checkup-finding="${position}"]`, "overviewSection"]);
  // Its place among the findings changed: the finding, not the place. 编号重复 is first and goes.
  clickFinding(scope, "outliers");
  const before = scope.evaluate('state.checkupOthers.findIndex((item) => item.kind === "outliers")');
  scope.evaluate('changeFieldType("订单号", "ignore")');
  const after = scope.evaluate('state.checkupOthers.findIndex((item) => item.kind === "outliers")');
  assert.notEqual(after, before);
  assert.deepEqual(back(), ['{"block":"start"}', `[data-checkup-finding="${after}"]`, "overviewSection"]);
  // Gone: the top.
  scope.evaluate("restoreAutomaticFieldTypes()");
  clickFinding(scope, "idDuplicate");
  scope.evaluate('changeFieldType("订单号", "ignore")');
  assert.deepEqual([jumpState(scope).items.length, jumpBar(scope).kind, jumpBar(scope).position], [0, "编号重复", "这一类都处理了。"]);
  assert.deepEqual(back(), ["overviewSection"]);
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(cssRule(css, ".checkup-findings-list .checkup-finding"), /scroll-margin-top: 72px;/);
  assert.match(cssRule(css, ".checkup-findings-list .checkup-finding.is-flash"), /animation: checkup-finding-flash 1s ease-out;/);
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf("@media print {")));
  assert.match(reduced, /\.checkup-findings-list \.checkup-finding\.is-flash \{ animation: none; box-shadow: inset 0 0 0 3px rgba\(0, 104, 224, 0\.28\); \}/);
});

test("v3.5.1 findings: a rebuild and rows left out take the places again at the same place, or the first one after it (v4.0.0, R31); a language takes nothing again; an import closes the bar", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh", count: ["buildDataJumpItems"] });
  clickFinding(scope, "blanks");
  for (let i = 0; i < 20; i += 1) scope.evaluate("stepDataJump(1)");
  const original = jumpState(scope);
  assert.deepEqual([original.position, original.items.length, original.items[20]], [20, 23, { index: 297, field: "品类" }]);
  scope.calls();
  scope.evaluate('setInterfaceLanguage("en"); setInterfaceLanguage("zh")');
  assert.equal(scope.calls().buildDataJumpItems, 0);
  assert.deepEqual(jumpState(scope), original);
  // The common writings cleared: 9 more blanks, all before row 297, so the same place is now the 30th (by the ordinal the 21st, row 266 订单号); undone: as before.
  scope.evaluate("__clearCommonWritings()");
  assert.equal(scope.calls().buildDataJumpItems, 1);
  const finding = () => JSON.parse(scope.evaluate('JSON.stringify(state.checkupOthers.find((item) => item.kind === "blanks"))'));
  assert.ok(finding().count > 23);
  assert.deepEqual([jumpState(scope).items.length, finding().count, jumpState(scope).position, jumpState(scope).items[29]], [32, 32, 29, { index: 297, field: "品类" }]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(jumpState(scope), original);
  // Rows left out: fewer; brought back: the same.
  scope.calls();
  scope.evaluate('__deleteRepeats()');
  assert.equal(scope.calls().buildDataJumpItems, 1);
  assert.deepEqual([jumpState(scope).items.length, findingPlaces(scope, scope.evaluate('state.checkupOthers.findIndex((item) => item.kind === "blanks")')).count], [finding().count, finding().count]);
  scope.evaluate('undoTableStep()');
  assert.deepEqual(jumpState(scope), original);
  const orders = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { language: "zh" });
  clickFinding(orders, "blanks");
  assert.equal(jumpState(orders).items.length, 6);
  orders.evaluate('__keepTotals()');
  assert.deepEqual([jumpState(orders).items, jumpBar(orders).kind, jumpBar(orders).position, jumpBar(orders).note], [[], "空值", "这一类都处理了。", ""]);
  assert.deepEqual(["dataJumpDot", "dataJumpCategory", "dataJumpPrev", "dataJumpNext", "dataJumpBack"].map((id) => isHidden(orders, id)), [false, true, true, true, false]);
  orders.evaluate('__remindTotals()');
  assert.equal(jumpState(orders).items.length, 6);
  orders.evaluate("beginImport()");
  assert.deepEqual([jumpState(orders), isHidden(orders, "dataJumpBar")], [null, true]);
});
// Only the shared paths (stepDataJump), so 091f2c2, which kept the ordinal, passes it too.
test("v4.0.0 jump (R31): when a rebuild or rows left out leave the places as they were, the place kept is the one at the same ordinal", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  for (const [open, change, undo] of [
    [() => clickFinding(scope, "blanks"), '__deleteRepeats()', 'undoTableStep()'],
    [() => openCard(scope, "conversion"), 'changeFieldType("门店", "category")', "restoreAutomaticFieldTypes()"]
  ]) {
    open();
    const items = jumpState(scope).items;
    assert.ok(items.length > 20);
    for (let position = 0; position < items.length; position += 1) {
      assert.equal(jumpState(scope).position, position);
      for (const step of [change, undo]) {
        scope.evaluate(step);
        assert.deepEqual([jumpState(scope).items, jumpState(scope).position], [items, position], `${step} at ${position}`);
      }
      scope.evaluate("stepDataJump(1)");
    }
  }
});
test("v4.0.0 jump (R31): a rebuild that takes the place away goes to the first place after it, or to the last one when none is after it", async () => {
  const scope = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  openCard(scope, "conversion");
  const items = jumpState(scope).items;
  // The 20th place is row 256 金额; with 金额 as text the places are the 日期 ones, and the first after it is row 263.
  assert.deepEqual(items[19], { index: 256, field: "金额" });
  for (let i = 0; i < 19; i += 1) scope.evaluate("stepDataJump(1)");
  scope.evaluate('changeFieldType("金额", "category")');
  const left = jumpState(scope).items;
  assert.deepEqual([left.length, jumpState(scope).position, left[jumpState(scope).position]], [8, 6, { index: 263, field: "日期" }]);
  // Back: the place it was taken to, row 263 日期, the 21st.
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual([jumpState(scope).position, jumpState(scope).items[20]], [20, { index: 263, field: "日期" }]);
  // With 日期 as text from the last place (row 285 日期), none is after it: the last 金额 place, row 256.
  scope.evaluate("stepDataJump(1)");
  assert.deepEqual(jumpState(scope).items[jumpState(scope).position], { index: 285, field: "日期" });
  scope.evaluate('changeFieldType("日期", "category")');
  const amounts = jumpState(scope).items;
  assert.deepEqual([amounts.length, jumpState(scope).position, amounts[amounts.length - 1]], [14, 13, { index: 256, field: "金额" }]);
});
const shownSteps = (scope) => ["dataJumpPrev", "dataJumpNext"].map((id) => [isHidden(scope, id), textOf(scope, id), scope.elements.get(id).disabled]);

test("v3.5.1 columns: each kind of finding about whole columns opens the data module on the page it was on, at its column, marked and in view", () => {
  const scope = commitWholeColumns();
  const expected = { emptyColumns: ["备注", "附注"], constant: ["来源", "币种"], numericLooking: ["评分"], unitConflict: ["重量", "长度"] };
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.checkupOthers.map((item) => item.kind).filter((kind) => DATA_JUMP_COLUMN_KINDS.has(kind)))")), Object.keys(expected));
  scope.evaluate("state.dataPage = 2; renderDataArea()");
  for (const [kind, columns] of Object.entries(expected)) {
    scope.evaluate('showModule("overviewSection"); __heads.length = 0');
    clickFinding(scope, kind);
    assert.equal(scope.context.document.body.dataset.module, "dataSection", kind);
    assert.equal(scope.evaluate("state.dataPage"), 2, "the page stays");
    assert.deepEqual(columnJump(scope), { columns, items: [], position: 0 }, kind);
    assert.deepEqual(markedColumn(scope), { heads: [columns[0]], cells: [COLUMN_FIELDS.indexOf(columns[0])], count: 10 }, kind);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(__heads)")), ['head scroll {"block":"nearest","inline":"center","behavior":"instant"}', 'bar scroll {"block":"start","behavior":"instant"}', 'head focus -1 {"preventScroll":true}'], kind);
    assert.deepEqual([isHidden(scope, "dataJumpBar"), isHidden(scope, "dataJumpDot"), scope.elements.get("dataJumpDot").dataset.kind, isHidden(scope, "dataJumpCategory")], [false, false, "", true], kind);
    assert.equal(isHidden(scope, "dataJumpPrev"), columns.length === 1, kind);
    assert.equal(isHidden(scope, "dataJumpNext"), columns.length === 1, kind);
    assert.deepEqual([isHidden(scope, "dataJumpBack"), isHidden(scope, "dataJumpClose")], [false, false]);
  }
  assert.equal(/CHECKUP_FINDING_TARGETS|scrollIntoView\?\.\(\{ block: "start" \}\)/.test(readAppPages()), false, "no finding goes to the quality page");
});

test("v3.5.1 columns: the bar says the title and note the column it is on has alone, with several columns its ordinal; in both languages", () => {
  const scope = commitWholeColumns();
  const bar = () => { const { kind, field, position, note, live } = jumpBar(scope); return [kind, field, position, note, live]; };
  clickFinding(scope, "emptyColumns");
  assert.deepEqual(bar(), ["「备注」整列为空", "", "第 1 / 2 列", "· 60 行都没有填", "「备注」整列为空，第 1 / 2 列"]);
  assert.deepEqual(shownSteps(scope), [[false, "‹ 上一列", true], [false, "下一列 ›", false]]);
  scope.evaluate("stepDataJump(1)");
  assert.deepEqual(bar(), ["「附注」整列为空", "", "第 2 / 2 列", "· 60 行都没有填", "「附注」整列为空，第 2 / 2 列"]);
  assert.deepEqual(shownSteps(scope), [[false, "‹ 上一列", false], [false, "下一列 ›", true]]);
  assert.deepEqual(markedColumn(scope).heads, ["附注"]);
  scope.evaluate("stepDataJump(1)");
  assert.equal(columnJump(scope).position, 1, "no wrapping around");
  scope.evaluate("stepDataJump(-1); stepDataJump(-1)");
  assert.equal(columnJump(scope).position, 0);
  clickFinding(scope, "constant");
  assert.deepEqual(bar(), ["「来源」整列只有一个值「网站」", "", "第 1 / 2 列", "· 每一行都一样", "「来源」整列只有一个值「网站」，第 1 / 2 列"]);
  scope.evaluate("stepDataJump(1)");
  assert.deepEqual(bar(), ["「币种」整列只有一个值「CNY」", "", "第 2 / 2 列", "· 另有 5 行是空值", "「币种」整列只有一个值「CNY」，第 2 / 2 列"]);
  scope.evaluate("stepDataJump(-1)");
  assert.deepEqual(bar().slice(0, 4), ["「来源」整列只有一个值「网站」", "", "第 1 / 2 列", "· 每一行都一样"]);
  clickFinding(scope, "numericLooking");
  assert.deepEqual(bar(), ["「评分」大多是数字，但按文本算", "", "", "· 60 个值里有 42 个能读成数字", "「评分」大多是数字，但按文本算，第 1 / 1 列"]);
  clickFinding(scope, "unitConflict");
  assert.deepEqual(bar(), ["「重量」里有几种单位", "", "第 1 / 2 列", "· 吨、kg，没有按单位读取", "「重量」里有几种单位，第 1 / 2 列"]);
  scope.evaluate('setInterfaceLanguage("en"); stepDataJump(1)');
  assert.deepEqual(bar(), ["“长度” mixes units", "", "Column 2 of 2", "· mm, cm, so no unit is applied", "“长度” mixes units, column 2 of 2"]);
  assert.deepEqual(shownSteps(scope), [[false, "‹ Previous", false], [false, "Next ›", true]]);
  clickFinding(scope, "emptyColumns");
  assert.deepEqual([bar()[0], bar()[4]], ["“备注” is blank in every row", "“备注” is blank in every row, column 1 of 2"]);
  // Places again: the buttons say so again, in the language.
  clickFinding(scope, "blanks");
  assert.deepEqual(shownSteps(scope).map(([hidden, text]) => [hidden, text]), [[false, "‹ Previous"], [false, "Next ›"]]);
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual(shownSteps(scope).map(([, text]) => text), ["‹ 上一处", "下一处 ›"]);
  // 下面的空值不算它 is only on the first screen.
  assert.match(scope.elements.get("checkupOthersList").innerHTML, /60 行都没有填，下面的空值不算这些列/);
});

test("v3.5.1 columns: one column only, and the title row of messy.csv", async () => {
  const messy = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  clickFinding(messy, "emptyColumns");
  const { kind, field, position, note, live } = jumpBar(messy);
  assert.deepEqual([kind, field, position, note, live], ["「备注」整列为空", "", "", "· 298 行都没有填", "「备注」整列为空，第 1 / 1 列"]);
  assert.deepEqual(markedColumn(messy), { heads: ["备注"], cells: [6], count: 50 });
  messy.evaluate('setInterfaceLanguage("en")');
  assert.equal(jumpBar(messy).kind, "“备注” is blank in every row");
  messy.evaluate("stepDataJump(1); stepDataJump(-1)");
  assert.equal(columnJump(messy).position, 0);
});

test("v3.5.1 columns: over columns the words the bar does not have take no room; over places they are as they were", () => {
  const scope = commitWholeColumns();
  // [the column's name hidden, the ordinal hidden]
  const words = () => ["dataJumpField", "dataJumpPosition"].map((id) => isHidden(scope, id));
  clickFinding(scope, "numericLooking");
  assert.deepEqual([jumpBar(scope).field, jumpBar(scope).position, ...words()], ["", "", true, true]);
  scope.evaluate('setInterfaceLanguage("en"); setInterfaceLanguage("zh")');
  assert.deepEqual(words(), [true, true]);
  clickFinding(scope, "emptyColumns");
  assert.deepEqual(words(), [true, false]);
  scope.evaluate('changeFieldType("附注", "ignore")');
  assert.deepEqual([columnJump(scope).columns.length, ...words()], [1, true, true]);
  // The finding gone: its sentence is in the ordinal's place.
  scope.evaluate('changeFieldType("备注", "ignore")');
  assert.deepEqual([jumpBar(scope).position, ...words()], ["这一条已经没有了。", true, false]);
  scope.evaluate("restoreAutomaticFieldTypes(); closeDataJump()");
  clickFinding(scope, "numericLooking");
  clickFinding(scope, "blanks");
  assert.equal(jumpBar(scope).field, "「币种」");
  assert.deepEqual(words(), [false, false]);
  // Whole rows have no column: as before, the words stay in their place.
  const twice = commitWholeColumns([...wholeColumnRows(), wholeColumnRows()[0]]);
  clickFinding(twice, "numericLooking");
  assert.equal(twice.evaluate('openDataJump({ cardKind: "duplicateRows" })'), true);
  assert.deepEqual([textOf(twice, "dataJumpField"), isHidden(twice, "dataJumpField"), isHidden(twice, "dataJumpPosition")], ["", false, false]);
});

test("v3.5.1 columns: 回到数据体检 goes to the finding and flashes it; × closes; pages keep the column marked", () => {
  const scope = commitWholeColumns();
  scope.evaluate('globalThis.__back = []; flashCheckupCard = (line) => __back.push(line.id); dom.checkupOthersList.querySelector = (selector) => ({ id: selector, scrollIntoView(options) { __back.push(JSON.stringify(options)); } })');
  const position = clickFinding(scope, "constant");
  scope.evaluate("stepDataJump(1); backFromDataJump()");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify([...__back, document.body.dataset.module])")), ['{"block":"start"}', `[data-checkup-finding="${position}"]`, "overviewSection"]);
  clickFinding(scope, "constant");
  scope.evaluate('goToDataPage("next")');
  assert.equal(scope.evaluate("state.dataPage"), 2);
  assert.deepEqual(markedColumn(scope), { heads: ["来源"], cells: [1], count: 10 });
  scope.evaluate("closeDataJump()");
  assert.deepEqual([columnJump(scope), isHidden(scope, "dataJumpBar"), markedColumn(scope).heads, markedColumn(scope).count], [null, true, [], 0]);
});

test("v3.5.1 columns: a rebuild and rows left out take the columns again at the same ordinal, or say 这一条已经没有了; a language takes nothing again; an import closes the bar", () => {
  const scope = commitWholeColumns();
  scope.evaluate("globalThis.__taken = 0; { const real = takeDataJumpItems; takeDataJumpItems = (jump) => { __taken += 1; return real(jump); }; }");
  clickFinding(scope, "emptyColumns");
  scope.evaluate("stepDataJump(1); __taken = 0");
  scope.evaluate('setInterfaceLanguage("en"); setInterfaceLanguage("zh")');
  assert.deepEqual([scope.evaluate("__taken"), columnJump(scope).position, columnJump(scope).columns], [0, 1, ["备注", "附注"]]);
  // 附注 ignored: the last one left; back: the ordinal again.
  scope.evaluate('changeFieldType("附注", "ignore")');
  assert.deepEqual([columnJump(scope).columns, columnJump(scope).position, jumpBar(scope).kind, isHidden(scope, "dataJumpNext"), markedColumn(scope).heads], [["备注"], 0, "「备注」整列为空", true, ["备注"]]);
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual([columnJump(scope).columns, columnJump(scope).position, markedColumn(scope).heads], [["备注", "附注"], 1, ["附注"]]);
  // Both: the finding is gone.
  scope.evaluate('["备注", "附注"].forEach((field) => changeFieldType(field, "ignore"))');
  assert.deepEqual([columnJump(scope).columns, jumpBar(scope).kind, jumpBar(scope).field, jumpBar(scope).position, jumpBar(scope).note], [[], "", "", "这一条已经没有了。", ""]);
  assert.deepEqual(["dataJumpBar", "dataJumpDot", "dataJumpCategory", "dataJumpPrev", "dataJumpNext", "dataJumpBack", "dataJumpClose"].map((id) => isHidden(scope, id)), [false, true, true, true, true, false, false]);
  assert.deepEqual([markedColumn(scope).heads, markedColumn(scope).count], [[], 0]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(jumpBar(scope).position, "This finding is gone.");
  scope.evaluate('setInterfaceLanguage("zh"); backFromDataJump()');
  assert.equal(scope.context.document.body.dataset.module, "overviewSection");
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual([columnJump(scope).columns, columnJump(scope).position], [["备注", "附注"], 1]);
  // Rows left out: the columns are taken again (the duplicate rows here; the last row differs from all).
  const doubled = wholeColumnRows().map((row, index) => (index === 59 ? { ...row, 来源: "电话" } : row));
  doubled.push({ ...doubled[59] });
  const other = commitWholeColumns(doubled);
  assert.equal(other.evaluate('state.checkupOthers.some((item) => item.kind === "constant")'), true);
  clickFinding(other, "constant");
  assert.deepEqual(columnJump(other).columns, ["币种"]);
  other.evaluate("globalThis.__taken = 0; { const real = takeDataJumpItems; takeDataJumpItems = (jump) => { __taken += 1; return real(jump); }; }");
  assert.equal(other.evaluate('__deleteRepeats()'), true);
  assert.equal(other.evaluate("__taken"), 1);
  assert.deepEqual(columnJump(other).columns, ["币种"]);
  other.evaluate("beginImport()");
  assert.deepEqual([columnJump(other), isHidden(other, "dataJumpBar")], [null, true]);
});

test("v3.5.1 columns: the head has the blue outline, the column the gray of no kind; a long title wraps; the new words are in both languages", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(cssRule(css, ".data-table th.is-current-column"), /box-shadow: inset 0 0 0 2px var\(--primary\);/);
  assert.match(cssRule(css, ".data-table td.is-problem-column"), /background: var\(--data-tint\);/);
  assert.match(cssRule(css, ".data-jump strong"), /min-width: 0;[\s\S]*overflow-wrap: anywhere;/);
  const scope = createScriptContext();
  assert.deepEqual(JSON.parse(scope.evaluate('(() => { const read = () => [Lpick(DATA_JUMP_STEPS), Lpick(DATA_JUMP_COLUMN_STEPS), Lpick(DATA_JUMP_FINDING_GONE), formatDataJumpColumn(1, 3)]; const zh = read(); setInterfaceLanguage("en"); return JSON.stringify([zh, read()]); })()')), [
    [["‹ 上一处", "下一处 ›"], ["‹ 上一列", "下一列 ›"], "这一条已经没有了。", "第 1 / 3 列"],
    [["‹ Previous", "Next ›"], ["‹ Previous", "Next ›"], "This finding is gone.", "Column 1 of 3"]
  ]);
  // The static buttons say the same.
  assert.match(indexHtmlSource(), />‹ 上一处<\/button>[\s\S]*?>下一处 ›<\/button>/);
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify([I18N_EN["data.jumpPrev"], I18N_EN["data.jumpNext"]])')), ["‹ Previous", "Next ›"]);
});

test("v4.1.0 ①: ⋯ by a row number on hover, ▾ by a column name, neither in the text", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(css, /\n\.data-table tbody td\.data-line:hover::after,\n\.data-table tbody td\.data-line:focus-visible::after \{\n  content: "⋯" \/ "";/);
  assert.match(css, /\n\.data-table thead th:not\(\.data-line-head\):not\(\.is-dropped\)::after \{\n  content: "▾" \/ "";/);
  // The table's words are as they were: the signs are not in the text.
  assert.doesNotMatch(orders.elements.get("dataTable").innerHTML, /[⋯▾]/);
});

test("v4.1.0 ①: the bar on a whole-row place offers 删除这一行, one step as the row menu's", async () => {
  const orders = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { language: "zh" });
  assert.match(indexHtmlSource(), /<button id="dataJumpDeleteRow" class="secondary-button hidden" type="button"><\/button>/);
  cardEntry(orders, { checkupAction: "open", checkupKind: "duplicateRows" });
  const button = orders.elements.get("dataJumpDeleteRow");
  // The first place is the row its group keeps; the next is the row more than it.
  assert.equal(button.classList.contains("hidden"), true);
  orders.evaluate("stepDataJump(1)");
  assert.equal(button.classList.contains("hidden"), false);
  assert.equal(button.textContent, "删除这一行");
  const jump = jumpState(orders);
  const index = jump.items[jump.position].index;
  orders.evaluate("deleteDataJumpRow()");
  const step = JSON.parse(orders.evaluate("JSON.stringify(state.editSteps[state.editPosition - 1])"));
  assert.deepEqual([step.kind, step.source, step.rule, step.rows], ["deleteRows", "typed", null, [index]]);
  assert.equal(orders.evaluate(`getCurrentTable().isDeleted(${index})`), true);
  // The bar is drawn again: the row is deleted, so no button; undone, the button again.
  assert.equal(button.classList.contains("hidden"), true);
  assert.equal(button.textContent, "");
  orders.evaluate("undoTableStep()");
  assert.equal(orders.evaluate(`getCurrentTable().isDeleted(${index})`), false);
  assert.equal(button.classList.contains("hidden"), false);
  assert.equal(button.textContent, "删除这一行");
  // A cell's place: no such button, and the function deletes nothing.
  orders.evaluate("closeDataJump()");
  cardEntry(orders, { checkupAction: "open", checkupKind: "placeholder" });
  assert.deepEqual([jumpState(orders).cardKind, jumpState(orders).items.every((item) => item.field !== null)], ["placeholder", true]);
  assert.equal(orders.elements.get("dataJumpDeleteRow").classList.contains("hidden"), true);
  const steps = orders.evaluate("state.editPosition");
  assert.equal(orders.evaluate("deleteDataJumpRow()"), null);
  assert.equal(orders.evaluate("state.editPosition"), steps);
  // The totals' card too, and in English.
  const english = await importRepoFile("tests/fixtures/examples/orders-2025-en.csv", { language: "en" });
  cardEntry(english, { checkupAction: "open", checkupKind: "suspectedTotal" });
  assert.equal(english.elements.get("dataJumpDeleteRow").textContent, "Delete this row");
  assert.equal(english.elements.get("dataJumpDeleteRow").classList.contains("hidden"), false);
});

test("v4.1.0 ①b: the bar offers 删除这一行 on the rows more than a group keeps, never on the row it keeps (（保留）)", async () => {
  for (const [file, language, kept] of [["tests/fixtures/checkup/messy.csv", "zh", "（保留）"], ["tests/fixtures/examples/orders-2025.csv", "zh", "（保留）"], ["tests/fixtures/checkup/messy-en.csv", "en", "(kept)"]]) {
    const scope = await importRepoFile(file, { language });
    const button = scope.elements.get("dataJumpDeleteRow");
    // From the card and from the quality check's category: every place, the button iff the note does not say kept.
    const entries = [() => cardEntry(scope, { checkupAction: "open", checkupKind: "duplicateRows" }), () => scope.evaluate(`openDataJump({ category: state.problemCategories.find((entry) => entry.kind === "duplicateRows") })`)];
    for (const [way, enter] of entries.entries()) {
      scope.evaluate("closeDataJump()");
      enter();
      const jump = jumpState(scope);
      assert.ok(jump.items.length >= 2, `${file} ${way}`);
      let offered = 0;
      let keptRows = 0;
      for (let at = 0; at < jump.items.length; at += 1) {
        if (at) scope.evaluate("stepDataJump(1)");
        assert.equal(jumpState(scope).position, at);
        const note = scope.elements.get("dataJumpNote").textContent;
        const isKept = note.includes(kept);
        assert.equal(button.classList.contains("hidden"), isKept, `${file} ${way} ${at} ${note}`);
        if (isKept) {
          keptRows += 1;
          // The function deletes nothing there either.
          const steps = scope.evaluate("state.editPosition");
          assert.equal(scope.evaluate("deleteDataJumpRow()"), null);
          assert.equal(scope.evaluate("state.editPosition"), steps);
        } else offered += 1;
      }
      // One kept row a group, the rest offered: as many as the quality check's 重复的行.
      const groups = JSON.parse(scope.evaluate("JSON.stringify(listProblemRows({ kind: \"duplicateRows\" }))"));
      assert.deepEqual([keptRows, offered], [groups.groupCount, groups.count], `${file} ${way}`);
    }
  }
  // The rows a group keeps are taken again with the places: a group of three (rows 2, 4, 5 of the table)
  // and one of two (3, 6). The kept row deleted (the row menu), the next row of the three is kept and the
  // pair is as it was; deleted from the bar, the row more than the pair. Undone, as before.
  const lines = ["名称,数量", "甲,1", "乙,2", "甲,1", "甲,1", "乙,2", "丙,3", "丁,4"];
  const scope = await importCsvFile(lines.join("\r\n") + "\r\n", "groups.csv");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.duplicateRowGroups)")), [[0, 2, 3], [1, 4]]);
  cardEntry(scope, { checkupAction: "open", checkupKind: "duplicateRows" });
  const offered = () => jumpState(scope).items.map((item, at) => {
    scope.evaluate(`(() => { const jump = state.dataJump; jump.position = ${at}; renderDataJump(); })()`);
    return [item.index, !scope.elements.get("dataJumpDeleteRow").classList.contains("hidden")];
  });
  assert.deepEqual(offered(), [[0, false], [1, false], [2, true], [3, true], [4, true]]);
  scope.evaluate(`applyTableStep({ kind: "deleteRows", rows: [0] })`);
  assert.deepEqual(offered(), [[1, false], [2, false], [3, true], [4, true]]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(offered(), [[0, false], [1, false], [2, true], [3, true], [4, true]]);
  scope.evaluate(`(() => { const jump = state.dataJump; jump.position = jump.items.findIndex((item) => item.index === 4); renderDataJump(); })()`);
  scope.evaluate("deleteDataJumpRow()");
  assert.equal(scope.evaluate("getCurrentTable().isDeleted(4)"), true);
  assert.deepEqual(offered(), [[0, false], [2, true], [3, true]]);
  // The totals and the reading issues: every place offered.
  const totals = await importRepoFile("tests/fixtures/examples/orders-2025.csv", { language: "zh" });
  cardEntry(totals, { checkupAction: "open", checkupKind: "suspectedTotal" });
  const count = jumpState(totals).items.length;
  assert.ok(count >= 1);
  for (let at = 0; at < count; at += 1) {
    if (at) totals.evaluate("stepDataJump(1)");
    assert.equal(totals.elements.get("dataJumpDeleteRow").classList.contains("hidden"), false, `total ${at}`);
  }
});

// ---- The row menu beside its row cell ----
// Places the open row menu with made-up rectangles (viewport px): the row cell, the menu's parent.
const v41kPlace = (scope, cell, parent) => {
  put(scope.context, "__cell", cell);
  put(scope.context, "__parent", parent);
  scope.evaluate("state.dataRowMenu = 1; getDataLineCell = () => ({ getBoundingClientRect: () => __cell }); dom.dataRowMenu.offsetWidth = 254; dom.dataRowMenu.offsetParent = { getBoundingClientRect: () => __parent }; dom.dataRowMenu.style = {}; placeDataRowMenu()");
  return v403(scope, "[dom.dataRowMenu.style.left, dom.dataRowMenu.style.top, dom.dataRowMenu.style.maxWidth || '']");
};

test("v4.1.0 ⑪: the row menu stands to the right of its row cell, its top at the cell's, so it covers no row number; without the room it gets narrower, it never moves left", async () => {
  const scope = await v403Open();
  const line = { left: 352, right: 420, top: 308, bottom: 350 };
  // Wide: beside the cell; the words keep their width.
  assert.deepEqual(v41kPlace(scope, line, { left: 336, top: 100, width: 950 }), ["90px", "208px", ""]);
  // The last width with room for the widest menu (360), and one less.
  assert.deepEqual(v41kPlace(scope, line, { left: 336, top: 100, width: 450 }), ["90px", "208px", ""]);
  assert.deepEqual(v41kPlace(scope, line, { left: 336, top: 100, width: 449 }), ["90px", "208px", "359px"]);
  // A phone: the menu takes what is left beside the row column.
  const phone = { left: 17, right: 62, top: 520, bottom: 561 };
  assert.deepEqual(v41kPlace(scope, phone, { left: 16, top: 200, width: 358 }), ["52px", "320px", "306px"]);
  // A row deleted or left out: the column is wider.
  assert.deepEqual(v41kPlace(scope, { ...phone, right: 115 }, { left: 16, top: 200, width: 358 }), ["105px", "320px", "253px"]);
  // Back to a wide page: the limit goes.
  assert.equal(v41kPlace(scope, line, { left: 336, top: 100, width: 950 })[2], "");
  for (const [cell, parent] of [[line, { left: 336, top: 100, width: 950 }], [phone, { left: 16, top: 200, width: 358 }], [phone, { left: 16, top: 200, width: 288 }]]) {
    const [left, top] = v41kPlace(scope, cell, parent).map(parseFloat);
    assert.ok(parent.left + left > cell.right, "to the right of every row number");
    assert.equal(parent.top + top, cell.top, "level with its row");
  }
});

// ---- The table as wide as the window, 怎么操作 beside it, Tab stays in the table ----

const v425Keys = (scope) => { put(scope.context, "__key", v403Key); return (key, more = {}) => scope.evaluate(`handleDataCellInputKeydown(__key(${JSON.stringify(key)}, ${JSON.stringify(more)}))`); };
const v425Cell = (scope) => { const at = v403(scope, "state.dataCell"); return at && [at.row, at.col]; };

test("v4.2.0 ⑤ (spec 7.1–7.3): the table's box is 42 + 84 × k high, k whole and at least 3, for every room the window can leave", () => {
  const { evaluate } = createScriptContext();
  assert.deepEqual([294, 377, 378, 461, 462, 714].map((room) => evaluate(`pickDataTableHeight(${room})`)), [294, 294, 378, 378, 462, 714]);
  for (const room of [-500, 0, 41, 42, 293, NaN]) assert.equal(evaluate(`pickDataTableHeight(${room})`), 294, String(room));
  for (let room = 294; room < 1600; room += 1) {
    const height = evaluate(`pickDataTableHeight(${room})`);
    assert.ok((height - 42) % 84 === 0 && height <= room && room - height < 84, String(room));
  }
});

test("v4.2.0 ⑤ (spec 7.4): 怎么操作 has fourteen lines in both languages, ⌘ on a Mac, four on a touch screen; its first words and what they do", () => {
  const scope = createScriptContext();
  const list = (language, options) => { scope.evaluate(`setInterfaceLanguage("${language}")`); return v403(scope, `listDataHowTo(${options})`); };
  assert.deepEqual(list("zh", "{}"), [["直接打字", "换掉这一格"], ["双击，或按 Enter", "在原来的字上改"], ["拖动，或按住 Shift 点", "选一片，一起填、清空"], ["打完按 Enter、Tab 或方向键", "存下，走到下一格"], ["Delete", "清空选中的格"], ["Ctrl + C / X / V", "复制、剪切、粘贴，和 Excel 通用"], ["Ctrl + Z / Y", "撤销 / 重做"], ["Ctrl + 方向键", "跳到头尾；加 Shift 一路选上"], ["Ctrl + D", "照最上面一格往下填"], ["点行号、列名", "选整行、整列；拖着选几个"], ["右键", "菜单：删除、改列名、改类型……"], ["拖右下角的小方块", "往下填；选了两个数就接着数"], ["Ctrl + F", "查整张表"], ["拖列名右边的线", "改列宽；双击按内容调"]]);
  assert.deepEqual(list("en", "{}"), [["Just type", "Replaces the cell"], ["Double-click or Enter", "Edits what is there"], ["Drag, or hold Shift and click", "Selects a block to fill or clear"], ["Then Enter, Tab or an arrow", "Keeps it and moves on"], ["Delete", "Clears the selected cells"], ["Ctrl + C / X / V", "Copy, cut and paste, to and from Excel too"], ["Ctrl + Z / Y", "Undo / redo"], ["Ctrl + arrow", "Jumps to the edge; with Shift, selects"], ["Ctrl + D", "Fills down from the top cell"], ["Click a row number or name", "Selects it; drag for several"], ["Right-click", "Menu: delete, rename, change type…"], ["Drag the corner square", "Fills down; from two numbers, counts on"], ["Ctrl + F", "Searches the whole table"], ["Drag a name’s right edge", "Sets the width; double-click to fit"]]);
  for (const language of ["zh", "en"]) {
    const plain = list(language, "{}");
    assert.deepEqual(list(language, "{ mac: true }"), plain.map(([press, does]) => [press.replace("Ctrl", "⌘"), does]));
    assert.equal(list(language, "{ touch: true }").length, 4);
    assert.ok(!JSON.stringify(list(language, "{ touch: true, mac: true }")).includes("⌘"));
  }
  assert.deepEqual(list("zh", "{ touch: true }").map(([press]) => press), ["点一下再打字", "点行号", "点列名", "↶ ↷"]);
  assert.deepEqual(list("en", "{ touch: true }").map(([press]) => press), ["Tap, then type", "Tap a row number", "Tap a column name", "↶ ↷"]);
});

test("v4.2.0 ⑤ (spec 7.3): 怎么操作 is open when the window is 1280 px wide, else a button; what the user chose stays until another file; on a phone a sheet with the rest inert", async () => {
  const page = await v41iPage();
  page.evaluate('var __wide = true, __narrow = false, __touch = false, __focus = []; isWindowMatching = (query) => ({ "(min-width: 1280px)": __wide, "(hover: none) and (pointer: coarse)": __touch })[query] || false; isNarrowSheet = () => __narrow; dom.dataHowToOpen.focus = () => __focus.push("open"); dom.dataHowToClose.focus = () => __focus.push("close"); dom.dataHowToOpen.setAttribute = (name, value) => { if (name === "aria-expanded") __expanded = value; }; var __expanded = null;');
  const shown = () => v400Json(page, '[!dom.dataHowTo.classList.contains("hidden"), !dom.dataHowToOpen.classList.contains("hidden"), __expanded, dom.dataHowTo.classList.contains("is-sheet"), dom.dataHowToBackdrop.hidden]');
  page.evaluate("handleDataHowToResize()");
  assert.deepEqual(shown(), [true, false, "true", false, true], "wide: open, the button not shown");
  assert.equal((page.elements.get("dataHowToItems").innerHTML.match(/<dt>/g) || []).length, 14);
  page.evaluate("__wide = false; handleDataHowToResize()");
  assert.deepEqual(shown(), [false, true, "false", false, true], "narrower: the button");
  // Opened there, over the table; Esc closes it, the focus goes between the two.
  page.fire("dataHowToOpen", "click", {});
  assert.deepEqual(shown(), [true, false, "true", false, true]);
  assert.equal(page.evaluate('handleDataHowToKeydown({ key: "Escape", preventDefault() {} })'), true);
  assert.deepEqual([shown(), v400Json(page, "__focus")], [[false, true, "false", false, true], ["close", "open"]]);
  // Closed by the user: it stays closed in a wide window too; Esc is not its own there.
  page.evaluate("__wide = true; handleDataHowToResize()");
  assert.deepEqual(shown().slice(0, 2), [false, true]);
  page.fire("dataHowToOpen", "click", {});
  assert.equal(page.evaluate('handleDataHowToKeydown({ key: "Escape", preventDefault() {} })'), false);
  page.evaluate("__wide = false; handleDataHowToResize(); renderDataArea()");
  assert.deepEqual(shown().slice(0, 2), [true, false], "opened by the user: open in a narrow one too");
  // Another file: as the window is.
  put(page.context, "__file", v410File("另一份.csv", "a,b\n1,2\n"));
  await page.evaluate("parseDataFile(__file)");
  assert.deepEqual(shown().slice(0, 2), [false, true]);
  // A phone: never open by itself; a sheet, the rest inert, given back as it was.
  page.evaluate('__narrow = true; __touch = true; handleDataHowToResize(); var __area = { tagName: "DIV", children: [], parentElement: null }, __table = { tagName: "DIV", inert: false }, __other = { tagName: "ASIDE", inert: false }, __was = { tagName: "DIV", inert: true }; __area.children = [__table, dom.dataHowTo, dom.dataHowToBackdrop]; __area.parentElement = document.body; dom.dataHowTo.parentElement = __area; dom.dataHowTo.inert = false; dom.dataHowToBackdrop.inert = false; document.body.children = [__area, __other, __was]');
  assert.deepEqual(shown(), [false, true, "false", true, true]);
  page.fire("dataHowToOpen", "click", {});
  const inert = () => v400Json(page, "[__table.inert, __other.inert, __was.inert, Boolean(__area.inert), dom.dataHowTo.inert, dom.dataHowToBackdrop.inert]");
  assert.deepEqual([shown(), inert()], [[true, true, "true", true, false], [true, true, true, false, false, false]]);
  assert.equal((page.elements.get("dataHowToItems").innerHTML.match(/<dt>/g) || []).length, 4);
  page.fire("dataHowToBackdrop", "click", {});
  assert.deepEqual([shown(), inert()], [[false, true, "false", true, true], [false, false, true, false, false, false]]);
  page.fire("dataHowToOpen", "click", {});
  page.evaluate("__narrow = false; handleDataHowToResize()");
  assert.deepEqual([shown(), inert()], [[false, true, "false", false, true], [false, false, true, false, false, false]]);
  // The language: its lines again.
  page.evaluate('__touch = false; setInterfaceLanguage("en")');
  assert.match(page.elements.get("dataHowToItems").innerHTML, /^<div><dt>Just type<\/dt><dd>Replaces the cell<\/dd><\/div>/);
});

test("v4.2.0 ⑤ (spec 7.5): Tab goes right and on to the next row, Shift+Tab back, editing too; at the table's two ends the key is the browser's", async () => {
  const scope = await v403Open();
  const press = v425Keys(scope);
  for (const at of [[1, 0], [1, 1], [2, 0]]) { assert.equal(press("Tab"), true); assert.deepEqual(v425Cell(scope), at); }
  for (const at of [[1, 1], [1, 0], [0, 1], [0, 0]]) { assert.equal(press("Tab", { shiftKey: true }), true); assert.deepEqual(v425Cell(scope), at); }
  // The first cell: not taken, and the table's box, a stop before its cells, is passed over this once.
  scope.evaluate("var __prevented = 0; var __later = []; setTimeout = (run) => { __later.push(run); }");
  const raw = (shiftKey) => scope.evaluate(`handleDataCellInputKeydown({ key: "Tab", shiftKey: ${shiftKey}, preventDefault() { __prevented += 1; } })`);
  assert.deepEqual([raw(true), scope.evaluate("__prevented"), scope.evaluate("dom.dataTableWrap.tabIndex")], [false, 0, -1]);
  scope.evaluate("__later.splice(0).forEach((run) => run())");
  assert.equal(scope.evaluate("dom.dataTableWrap.tabIndex"), 0);
  // The last row's last cell leads to the row to add (5), and that row's last cell out of the table.
  scope.evaluate("selectDataCell(4, 1)");
  assert.equal(press("Tab"), true);
  assert.deepEqual(v425Cell(scope), [5, 0]);
  scope.evaluate("selectDataCell(5, 1)");
  assert.deepEqual([raw(false), scope.evaluate("__prevented"), scope.evaluate("dom.dataTableWrap.tabIndex"), v425Cell(scope)], [false, 0, 0, [5, 1]]);
  // Editing: the same; at the end the change is done first.
  scope.evaluate('startDataCellEdit(1, 1); dom.dataCellEditor.value = "n"');
  assert.equal(scope.evaluate('handleDataCellEditorKeydown(__key("Tab"))'), true);
  assert.deepEqual([scope.evaluate("state.rows[1].b"), v425Cell(scope)], ["n", [2, 0]]);
  scope.evaluate('startDataCellEdit(2, 0); dom.dataCellEditor.value = "30"');
  assert.equal(scope.evaluate('handleDataCellEditorKeydown(__key("Tab", { shiftKey: true }))'), true);
  assert.deepEqual([scope.evaluate("state.rows[2].a"), v425Cell(scope)], ["30", [1, 1]]);
  scope.evaluate('startDataCellEdit(4, 1); dom.dataCellEditor.value = "w"');
  assert.equal(scope.evaluate('handleDataCellEditorKeydown(__key("Tab"))'), true);
  assert.deepEqual([scope.evaluate("state.rows[4].b"), scope.evaluate("state.dataCellEdit"), v425Cell(scope)], ["w", null, [5, 0]]);
  scope.evaluate('startDataCellEdit(5, 1)');
  assert.equal(scope.evaluate('handleDataCellEditorKeydown({ key: "Tab", preventDefault() { __prevented += 1; } })'), false);
  assert.deepEqual([scope.evaluate("state.rows.length"), scope.evaluate("state.dataCellEdit"), v425Cell(scope), scope.evaluate("__prevented")], [5, null, [5, 1], 0]);
});

test("v4.2.0 ⑤ (spec 7.5): Tab from a page's last cell opens the next page; with the jump bar Tab still goes right and Enter to the next place", async () => {
  const pages = await importCsvFile(previewCsv(), "preview.csv");
  withFakeDataCells(pages);
  pages.evaluate('showModule("dataSection"); selectDataCell(49, 1)');
  assert.equal(v425Keys(pages)("Tab"), true);
  assert.deepEqual([v425Cell(pages), pages.evaluate("state.dataPage")], [[50, 0], 2]);
  assert.equal(v425Keys(pages)("Tab", { shiftKey: true }), true);
  assert.deepEqual([v425Cell(pages), pages.evaluate("state.dataPage")], [[49, 1], 1]);
  // Places in column a, rows 2, 7, 12 …: repaired with Tab, the cell to its right; with Enter, the next place.
  const jump = await importCsvFile("a,b\n" + Array.from({ length: 30 }, (_, index) => `${index % 5 === 2 ? "约" + index : index},x${index}`).join("\n"), "t.csv");
  withFakeDataCells(jump);
  put(jump.context, "__key", v403Key);
  jump.evaluate('openDataJump({ cardKind: "conversion" })');
  const repair = (key) => jump.evaluate(`startDataCellEdit(2, 0); dom.dataCellEditor.value = "2"; handleDataCellEditorKeydown(__key("${key}"))`);
  repair("Tab");
  assert.deepEqual(v425Cell(jump), [2, 1]);
  jump.evaluate("undoTableStep()");
  repair("Enter");
  assert.deepEqual(v425Cell(jump), [7, 0]);
});

test("v4.2.0 ⑤ (spec 7.6): Esc leaves the cells for the table's box, Enter there comes back to the cell; an open menu or question has its own Esc first", async () => {
  const scope = await v403Open(V403_TABLE, [2, 1]);
  const press = v425Keys(scope);
  v406Heads(scope);
  scope.evaluate("var __box = 0; dom.dataTableWrap.focus = () => { __box += 1; };");
  scope.evaluate("openDataColumnMenu(1, { focus: false })");
  assert.equal(press("Escape"), true);
  assert.deepEqual([scope.evaluate("state.dataColumnMenu"), v425Cell(scope), scope.evaluate("__box")], [null, [2, 1], 0]);
  assert.equal(press("Escape"), true);
  assert.deepEqual([v425Cell(scope), scope.evaluate("__box"), v403Steps(scope)], [null, 1, 0]);
  const enter = (more = "") => scope.evaluate(`handleDataTableWrapKeydown({ key: "Enter", target: dom.dataTableWrap, preventDefault() {}${more} })`);
  assert.equal(scope.evaluate('handleDataTableWrapKeydown({ key: "Enter", target: dom.dataCellInput, preventDefault() {} })'), false);
  assert.equal(scope.evaluate('handleDataTableWrapKeydown({ key: "ArrowDown", target: dom.dataTableWrap, preventDefault() { throw new Error("taken"); } })'), false);
  assert.equal(enter(", shiftKey: true"), false);
  assert.deepEqual([enter(), v425Cell(scope)], [true, [2, 1]]);
  // Nothing selected before: the first cell of the page shown.
  const pages = await importCsvFile(previewCsv(), "preview.csv");
  withFakeDataCells(pages);
  pages.evaluate('showModule("dataSection"); goToDataPage("next"); handleDataTableWrapKeydown({ key: "Enter", target: dom.dataTableWrap, preventDefault() {} })');
  assert.deepEqual(v425Cell(pages), [50, 0]);
  // A new file forgets the old cell.
  pages.evaluate('selectDataCell(60, 1)');
  pages.evaluate('handleDataCellInputKeydown({ key: "Escape", preventDefault() {} })');
  assert.deepEqual(v403(pages, "state.dataCellLast"), { row: 60, col: 1 });
  pages.evaluate("beginImport()");
  assert.equal(pages.evaluate("state.dataCellLast"), null);
});

test("v4.2.0 ⑤ (spec 7.6): ← from the first column goes to the row's number; ↑ ↓ → Enter Shift+Enter and Esc there", async () => {
  const scope = await v403Open(V403_TABLE, [1, 1]);
  const press = v425Keys(scope);
  const log = () => { const all = [...scope.context.__cells.log]; scope.context.__cells.log.length = 0; return all.filter((line) => /^line \d+ focus/.test(line)).map((line) => line.split(" ").slice(0, 2).join(" ")); };
  scope.evaluate("var __box = 0; dom.dataTableWrap.focus = () => { __box += 1; };");
  assert.equal(press("ArrowLeft"), true);
  assert.deepEqual([v425Cell(scope), log()], [[1, 0], []]);
  assert.equal(press("ArrowLeft"), true);
  assert.deepEqual([v425Cell(scope), log()], [null, ["line 1"]]);
  const line = (row, key, more = "") => scope.evaluate(`handleDataLineKeydown({ key: "${key}", target: ${v405Line(row)}, preventDefault() {}${more} })`);
  assert.equal(line(1, "ArrowDown"), true);
  assert.deepEqual([v425Cell(scope), log()], [null, ["line 2"]]);
  assert.equal(line(2, "ArrowUp"), true);
  assert.deepEqual(log(), ["line 1"]);
  assert.equal(line(0, "ArrowUp"), true);
  assert.deepEqual(log(), ["line 0"], "the first row stays");
  assert.equal(line(1, "ArrowRight"), true);
  assert.deepEqual(v425Cell(scope), [1, 0]);
  assert.equal(line(1, "Enter"), true);
  assert.ok(scope.evaluate("state.dataRowMenu !== null"));
  assert.equal(line(1, "Escape"), true);
  assert.deepEqual([scope.evaluate("state.dataRowMenu"), scope.evaluate("__box")], [null, 0], "Esc closes the menu first");
  assert.equal(line(1, "Escape"), true);
  assert.equal(scope.evaluate("__box"), 1);
  assert.equal(line(1, "Enter"), true);
  scope.evaluate("closeDataRowMenu({ focus: false })");
  assert.equal(line(1, "Enter"), true);
  assert.equal(line(3, "Enter", ", shiftKey: true"), true);
  assert.deepEqual(v403(scope, "[...state.dataRowPick.rows]"), [1, 2, 3]);
});

test("v4.2.0 ⑤ (spec 7.6): Alt+↓ on a cell opens its column's menu; closed, dropped or done, the focus is back on the cell; from the name, on the name", async () => {
  const scope = await v403Open(V403_TABLE, [2, 1]);
  const press = v425Keys(scope);
  v406Heads(scope);
  assert.equal(press("ArrowUp", { altKey: true }), false);
  assert.equal(press("ArrowDown", { altKey: true }), true);
  assert.equal(scope.evaluate("state.dataColumnMenu"), 1);
  scope.evaluate('__cells.focused = null; handleDataColumnMenuKeydown({ key: "Escape", preventDefault() {} })');
  assert.deepEqual([scope.evaluate("state.dataColumnMenu"), v425Cell(scope), scope.context.__cells.focused], [null, [2, 1], "dataCellInput"]);
  // 查找替换 from that menu: cancelled, the cell again.
  press("ArrowDown", { altKey: true });
  scope.evaluate("__cells.log.length = 0; openDataColumnTool('replace'); __cells.focused = null; closeDataBatch({ focus: true })");
  assert.deepEqual([v425Cell(scope), scope.context.__cells.focused], [[2, 1], "dataCellInput"]);
  // From the column's name: the name, not the cell.
  scope.evaluate("__cells.log.length = 0; __cells.focused = null; openDataColumnMenu(1)");
  scope.evaluate('handleDataColumnMenuKeydown({ key: "Escape", preventDefault() {} })');
  assert.deepEqual([scope.context.__cells.log.filter((line) => /^head/.test(line)), scope.context.__cells.focused], [['head 1 focus {"preventScroll":true}'], null]);
});

test("v4.2.0 ⑤ (spec 7.6): the whole table is one tab stop: row numbers, column names, the input and the editor have tabIndex -1, the box 0; its name says how to leave", () => {
  const html = indexHtmlSource();
  for (const id of ["dataCellInput", "dataCellEditor"]) assert.match(html, new RegExp(`<textarea id="${id}"[^>]* tabindex="-1"`), id);
  assert.match(html, /<div id="dataTableWrap" class="table-wrap data-table-wrap" tabindex="0"/);
  const code = readAppPages().replace(/\r\n/g, "\n");
  const body = (name) => { const at = code.indexOf(`function ${name}(`); assert.ok(at >= 0, name); return code.slice(at, code.indexOf("\n}\n", at)); };
  for (const name of ["prepareDataLines", "prepareDataHeads"].filter((item) => code.includes(`function ${item}(`))) assert.doesNotMatch(body(name), /tabIndex = 0/);
  assert.deepEqual([...code.matchAll(/(\w+)\.tabIndex = (-?\d)/g)].map((match) => `${match[1]} ${match[2]}`).filter((line) => /^(cell|head) /.test(line) && !/-1$/.test(line)), []);
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.deepEqual([english["data.table"], english["data.howTo"], english["data.howToClose"], english["nav.data"], english["data.title"]], ["Table; press Esc, then Tab to leave it", "How to", "Hide", "Table", "Table"]);
});

test("v4.2.0 ⑤ (spec 7.7): the toolbar, then what opens over the table, then the table with 怎么操作, then one line with the pages and 跳到第 N 行; the old sentence is gone", () => {
  const html = indexHtmlSource();
  const data = html.slice(html.indexOf('<section id="dataSection"'), html.indexOf('<section id="statisticsSection"'));
  assertInOrder(data, ['<div id="dataBars">', '<div class="data-toolbar">', '<h2 id="dataSectionTitle" tabindex="-1">数据表</h2>', '<button id="dataHowToOpen" class="secondary-button" type="button" aria-expanded="false" aria-controls="dataHowTo">怎么操作</button>', 'id="dataUndo"', 'id="dataRedo"', 'id="dataChanges"', 'id="dataStandardize"', 'id="dataRecheck"', 'id="dataJumpBar"', 'id="dataBatch"', '<div id="dataMessages" class="data-messages">', 'id="dataEditNotice"',
    '<div id="dataTableArea" class="data-table-area">', 'id="dataTableWrap"', '<section id="dataHowTo" class="data-how-to hidden" aria-labelledby="dataHowToTitle">', '<button id="dataHowToClose" class="text-button" type="button">收起</button>', '<div id="dataPager" class="row-pager">', 'id="dataPageInfo"', 'id="dataGoToRow"', 'id="dataFirstPage"']);
  const code = [...APP_PAGE_FILES, "format.js", "script.js", "edits.js"].map(repoFile).join("\n");
  assert.doesNotMatch(html + code, /dataAreaNote|formatDataAreaNote|data-area-note/);
  // The page is 数据表 wherever it is named.
  assert.doesNotMatch(html + code.replace(/^\s*\/\/.*$/gm, ""), /“数据”里|在数据里看|\bin Data\b(?! quality)/);
});

test("v4.2.0 ⑤ style: the module uses the window's width; rows 42, lines of 怎么操作 84, the panel 204 wide and 14 from the table, no shadow; not printed; a phone's toolbar in two lines", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(css, /@media screen \{\n  body\.has-results\[data-module="dataSection"\] \.app-shell \{\n    width: 100%;\n  \}\n\n  body\.has-results\[data-module="dataSection"\] \.results \{\n    max-width: none;/);
  assert.match(css, /@media screen and \(min-width: 1100px\) \{\n  body\.has-results\[data-module="dataSection"\]:not\(\.sidebar-closed\) \.app-shell \{\n    width: calc\(100% - var\(--sidebar-width\)\);/);
  assert.match(cssRule(css, ".data-table-area"), /display: flex;[\s\S]*align-items: stretch;[\s\S]*gap: 14px;/);
  assert.match(cssRule(css, ".data-table th"), /height: 41px;/);
  assert.match(cssRule(css, ".data-table tbody td"), /height: 42px;/);
  assert.match(cssRule(css, ".data-how-to"), /flex: 0 0 204px;[\s\S]*width: 204px;[\s\S]*border: 1px solid var\(--card-border\);/);
  assert.match(cssRule(css, ".data-how-to-head"), /height: 41px;[\s\S]*background: #fafafb;/);
  assert.match(cssRule(css, ".data-how-to-items"), /min-height: 0;[\s\S]*overflow-y: auto;/);
  assert.match(cssRule(css, ".data-how-to-items > div"), /box-sizing: border-box;[\s\S]*height: 84px;/);
  for (const [, selector, body] of css.matchAll(/([^{}]*data-(?:how-to|toolbar|table-area)[^{}]*)\{([^{}]*)\}/g)) assert.doesNotMatch(body, /box-shadow/, selector);
  assert.match(css, /@media \(max-width: 1279px\) \{\n  \.data-how-to \{\n    position: absolute;\n    top: 0;\n    right: 0;\n    bottom: 0;/);
  assert.match(cssRule(css, ".data-how-to.is-sheet"), /position: fixed;[\s\S]*bottom: 0;[\s\S]*width: 100%;/);
  const print = css.slice(css.indexOf("@media print {"));
  assert.match(print, /\n  \.data-how-to,\n[\s\S]*?display: none !important;/);
  const phone = css.slice(css.indexOf("@media (max-width: 640px) {"));
  assert.match(phone, /\.data-toolbar button,\n  \.data-go-to button \{\n    min-height: 44px;/);
  assert.match(phone, /#dataUndo,\n  #dataRedo \{\n    width: 44px;/);
  assert.deepEqual(["#dataChanges", "#dataStandardize", ".data-toolbar::after", "#dataHowToOpen", "#dataUndo", "#dataRedo"].map((selector) => Number((phone.slice(phone.indexOf(`\n  ${selector} {`)).match(/order: (\d);/) || [])[1])), [0, 1, 2, 3, 4, 5]);
});
const v426Problems = (scope) => v403(scope, "[...state.checkupSummary.kindsOfRow.keys()].sort((a, b) => a - b)");

test("v4.2.0 ⑥ (spec 8.1): the rows are the union of the checkup's kinds, the number of 数据体检; their order and file numbers as they were; off, the page is as before", async () => {
  const orders = await importCsvFile(readExampleCsv("orders-2025.csv"), "sample-orders.csv");
  const before = orders.elements.get("dataTable").innerHTML;
  assert.equal(textOf(orders, "dataOnlyProblemsCount"), "12");
  assert.equal(orders.evaluate("state.checkupSummary.rowCount"), 12);
  orders.evaluate("toggleDataView()");
  assert.deepEqual(v426Table(orders), [10, 12, 16, 19, 20, 21, 25, 29, 32, 36, 39, 44].map((line) => [line - 3, String(line), ""]));
  assert.deepEqual(v426Rows(orders), v426Problems(orders));
  assert.equal(textOf(orders, "dataPageInfo"), "现在显示 12 行，整份表 42 行");
  orders.evaluate('setInterfaceLanguage("en")');
  assert.equal(textOf(orders, "dataPageInfo"), "Showing 12 of 42 rows");
  orders.evaluate('setInterfaceLanguage("zh"); toggleDataView()');
  assert.deepEqual([v426On(orders), orders.elements.get("dataTable").innerHTML === before, textOf(orders, "dataPageInfo")], [false, true, "第 1 / 1 页，共 42 行"]);
  // Nothing to handle: gray.
  const clean = await importCsvFile("a,b\n1,x\n2,y\n3,z", "t.csv");
  assert.deepEqual([clean.evaluate("dom.dataOnlyProblems.disabled"), textOf(clean, "dataOnlyProblemsCount")], [true, "0"]);
  clean.evaluate("toggleDataView()");
  assert.equal(v426On(clean), false);
  assert.deepEqual([clean.evaluate("formatDataPageInfo(2, 3, 12345, 1, 0, 120)"), (clean.evaluate('setInterfaceLanguage("en")'), clean.evaluate("formatDataPageInfo(2, 3, 12345, 1, 0, 120)"))], ["第 2 / 3 页，现在显示 120 行，整份表 12,345 行，删掉了 1 行", "Page 2 of 3, showing 120 of 12,345 rows, 1 deleted"]);
});

test("v4.2.0 ⑥ (spec 8.2): each problem in its kind's color, of several the first in the cards' order; the line over the table counts the places; the bar and the panel have their own marks", async () => {
  const orders = await v426Open();
  const html = () => orders.elements.get("dataTable").innerHTML;
  const marks = () => {
    const got = [];
    for (const [, row, cells] of html().matchAll(/<tr(?: class="([^"]*)")?>(.*?)<\/tr>/g)) {
      const whole = (/is-view-row is-view-(\w+)/.exec(row || "") || [])[1];
      for (const [, index, col, attributes] of cells.matchAll(/<td data-row="(\d+)" data-col="(\d+)"([^>]*)>/g)) {
        const kind = (/is-view-cell is-view-(\w+)/.exec(attributes) || [])[1] || whole;
        if (kind) got.push(`${index} ${col} ${kind}`);
      }
    }
    return got.sort();
  };
  const wanted = () => {
    const first = new Map();
    v403(orders, "state.checkupSummary.kinds.map(({ kind, cells }) => [kind, cells.map(({ index, field }) => [index, field === null ? null : state.fields.indexOf(field)])])")
      .forEach(([kind, cells]) => cells.forEach(([index, col]) => (col === null ? Array.from({ length: 9 }, (_, at) => at) : [col]).forEach((at) => { if (!first.has(`${index} ${at}`)) first.set(`${index} ${at}`, kind); })));
    return [...first].map(([place, kind]) => `${place} ${kind}`).sort();
  };
  assert.deepEqual(marks(), wanted());
  assert.ok(new Set(marks().map((mark) => mark.split(" ")[2])).size === 5);
  assert.match(html(), /is-view-lookAlike">[^<]*␣<\/td>/, "a space that cannot be seen is shown");
  const kinds = v403(orders, "state.checkupSummary.kinds.map(({ kind, cells }) => [kind, cells.length])");
  assert.deepEqual([...orders.elements.get("dataViewKinds").innerHTML.matchAll(/data-kind="(\w+)" aria-hidden="true"><\/span>([^<]*)<\/span>/g)].map(([, kind, words]) => [kind, words]), kinds.map(([kind, count]) => [kind, `${orders.evaluate(`Lpick(CHECKUP_KIND_NAMES.${kind})`)} ${count}`]));
  // A cell with two kinds, of a row read with a question too (a whole row, the last kind).
  put(orders.context, "__kinds", [{ kind: "conversion", cells: [{ index: 1, field: "x" }] }, { kind: "dateStyle", cells: [{ index: 1, field: "x" }, { index: 1, field: "y" }] }, { kind: "parseWarnings", cells: [{ index: 1, field: null }] }, { kind: "lookAlike", cells: [{ index: 1, field: "z" }] }]);
  assert.deepEqual(JSON.parse(orders.evaluate("(() => { const was = state.checkupSummary; state.checkupSummary = { kinds: __kinds }; const mark = buildDataViewMarks([1]).get(1); state.checkupSummary = was; return JSON.stringify([mark.row, [...mark.cells]]); })()")), ["parseWarnings", [["x", "conversion"], ["y", "dateStyle"]]]);
  // The jump bar: only it and its marks.
  orders.evaluate('openDataJump({ cardKind: "dateStyle" })');
  assert.deepEqual([isHidden(orders, "dataViewLegend"), /is-view-/.test(html()), /is-problem/.test(html()), v426On(orders)], [true, false, true, true]);
  orders.evaluate("closeDataJump()");
  assert.deepEqual([isHidden(orders, "dataViewLegend"), marks()], [false, wanted()]);
  orders.evaluate('openDataBatch("dateStyle", { module: "dataSection", kind: "dateStyle" })');
  assert.deepEqual([isHidden(orders, "dataViewLegend"), /is-view-/.test(html())], [true, false]);
  orders.evaluate("closeDataBatch(); toggleDataView()");
  assert.deepEqual([isHidden(orders, "dataViewLegend"), /is-view-|is-problem/.test(html())], [true, false]);
});

test("v4.2.0 ⑥ (spec 8.3): rows only come in: a repaired row stays with 已改好, a deleted one 已删除, a kept total 不进统计, one kept as is 不用改 (v4.3.0); a new problem comes in its place; 收起改好的 takes the repaired away", async () => {
  const scope = await v426Open(V426_TEXT);
  const rows = [2, 5, 8, 11, 14, 17, 20, 23, 26, 29];
  assert.deepEqual(v426Rows(scope), rows);
  const change = (index, value) => scope.evaluate(`applyTableStep({ kind: "cells", cells: [{ index: ${index}, field: "a", value: "${value}" }] })`);
  change(5, "5");
  assert.deepEqual([v426Rows(scope), v426Table(scope)[1], textOf(scope, "dataOnlyProblemsCount")], [rows, [5, "7", "已改好"], "9"]);
  assert.deepEqual([textOf(scope, "dataViewFixed"), textOf(scope, "dataViewCollapse")], ["1 行刚改好，先留在原处", "收起改好的"]);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [8] })');
  assert.deepEqual([v426Rows(scope), v426Table(scope)[2][2], textOf(scope, "dataViewFixed")], [rows, "已删除", "1 行刚改好，先留在原处"]);
  // A row not listed gets a problem: it comes in between, in order (its change brought the whole table back only
  // when one goes to it).
  change(6, "约6");
  assert.deepEqual([v426Rows(scope), v426On(scope)], [[2, 5, 6, 8, 11, 14, 17, 20, 23, 26, 29], true]);
  scope.evaluate("collapseFixedDataRows()");
  assert.deepEqual([v426Rows(scope), textOf(scope, "dataViewFixed"), isHidden(scope, "dataViewCollapse")], [[2, 6, 8, 11, 14, 17, 20, 23, 26, 29], "", true]);
  // Undone, the problem is back, so is the row.
  scope.evaluate("undoTableStep(); undoTableStep(); undoTableStep()");
  assert.deepEqual(v426Table(scope).filter(([, , tag]) => tag), [[6, "8", "已改好"]]);
  assert.deepEqual(v426Rows(scope), [2, 5, 6, 8, 11, 14, 17, 20, 23, 26, 29]);
  // Turned on again: the list as it is now.
  scope.evaluate("toggleDataView(); toggleDataView()");
  assert.deepEqual(v426Rows(scope), rows);
  // A type change repairs them all; 收起 leaves none: every row is back, and it says so.
  scope.evaluate('changeFieldType("a", "category")');
  assert.deepEqual([scope.evaluate("state.checkupSummary.rowCount"), v426Rows(scope), scope.evaluate("dom.dataOnlyProblems.disabled")], [0, rows, false]);
  scope.evaluate("collapseFixedDataRows()");
  assert.deepEqual([v426On(scope), v426Rows(scope).length, textOf(scope, "dataViewMessage"), scope.evaluate("dom.dataOnlyProblems.disabled")], [false, 30, "有问题的行都改好了，已显示整份表。", true]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(textOf(scope, "dataViewMessage"), "All the problem rows are fixed. The whole table is shown.");
  // Kept rows are handled, not repaired: their own marks, and 收起处理过的 takes them away with the repaired.
  const orders = await v426Open();
  const listed = v426Rows(orders);
  orders.evaluate('__keepTotals()');
  assert.deepEqual([v426Rows(orders), v426Table(orders).filter(([, , tag]) => tag)], [listed, [[41, "44", "不进统计"]]]);
  assert.deepEqual([textOf(orders, "dataViewFixed"), textOf(orders, "dataViewCollapse")], ["1 行刚处理过，先留在原处", "收起处理过的"]);
  orders.evaluate("__clearCommonWritings()");
  assert.deepEqual(v426Table(orders).filter(([, , tag]) => tag === "已改好").map(([, line]) => line), ["16", "29"]);
  orders.evaluate('keepPlaces("duplicateRows")');
  assert.deepEqual(v426Table(orders).filter(([, , tag]) => tag === "不用改").map(([, line]) => line), ["20", "21"]);
  orders.evaluate("collapseFixedDataRows()");
  assert.deepEqual(v426Rows(orders), listed.filter((index) => !["16", "20", "21", "29", "44"].includes(String(orders.evaluate(`checkupLineOf(${index})`)))));
  orders.evaluate('["dateStyle", "lookAlike"].forEach((kind) => keepPlaces(kind)); collapseFixedDataRows()');
  assert.deepEqual([v426On(orders), textOf(orders, "dataViewMessage")], [false, "有问题的行都处理过了，已显示整份表。"]);
  orders.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual([textOf(orders, "dataViewMessage"), orders.evaluate("Lpick(DATA_VIEW_COLLAPSE_KEPT)"), orders.evaluate("formatDataViewFixed(2, true)")], ["All the problem rows are handled. The whole table is shown.", "Hide handled rows", "2 rows just handled, left in place for now"]);
});

test("v4.2.0 ⑥ (spec 8.3): another file or worksheet shows every row again", async () => {
  const scope = await v426Open(V426_TEXT);
  put(scope.context, "__file", v410File("另一份.csv", "a,b\n1,2\n"));
  await scope.evaluate("parseDataFile(__file)");
  assert.deepEqual([v426On(scope), isHidden(scope, "dataViewLegend")], [false, true]);
  assert.equal(textOf(scope, "dataPageInfo"), "第 1 / 1 页，共 1 行");
});

test("v4.2.0 ⑥ (spec 8.4): one place knows which rows are shown: the page size is read by two functions only", () => {
  const code = readAppPages().replace(/\r\n/g, "\n");
  const inside = [];
  let name = "";
  for (const line of code.split("\n")) {
    const start = /^(?:async )?function (\w+)\(/.exec(line);
    if (start) name = start[1];
    else if (/^\S/.test(line) && line !== "}") name = "";
    if (line.includes("ROW_TABLE_PAGE_SIZE")) inside.push(name || line.trim());
  }
  assert.deepEqual([...new Set(inside)], ["const ROW_TABLE_PAGE_SIZE = 50;", "getRowPage", "dataViewPageOf"]);
  for (const file of ["edits.js", "rules.js", "script.js", "report.js", "format.js", "quality.js"]) assert.ok(!repoFile(file).includes("ROW_TABLE_PAGE_SIZE"), file);
});

test("v4.2.0 ⑥ (spec 8.5): arrows, Enter, Tab, the row numbers, the pages and Shift go only by the rows shown; the menu names them", async () => {
  const scope = await v426Open(V426_TEXT);
  const press = v425Keys(scope);
  scope.evaluate("selectDataCell(2, 1)");
  assert.ok(press("ArrowDown"));
  assert.deepEqual(v425Cell(scope), [5, 1]);
  press("ArrowUp");
  press("ArrowUp");
  assert.deepEqual(v425Cell(scope), [2, 1]);
  press("Tab");
  assert.deepEqual(v425Cell(scope), [5, 0]);
  press("Tab", { shiftKey: true });
  assert.deepEqual(v425Cell(scope), [2, 1]);
  scope.evaluate('startDataCellEdit(5, 1); dom.dataCellEditor.value = "n"; handleDataCellEditorKeydown(__key("Enter"))');
  assert.deepEqual(v425Cell(scope), [8, 1]);
  scope.evaluate("selectDataCell(29, 1)");
  assert.equal(press("Tab"), false);
  press("ArrowDown");
  assert.deepEqual(v425Cell(scope), [29, 1]);
  const line = (row, key, more = "") => scope.evaluate(`handleDataLineKeydown({ key: "${key}", target: ${v405Line(row)}, preventDefault() {}${more} })`);
  scope.context.__cells.log.length = 0;
  line(8, "ArrowDown");
  assert.ok(scope.context.__cells.log.some((entry) => /^line 11 focus/.test(entry)));
  scope.evaluate("pressDataRow(5); pressDataRow(14, { shiftKey: true })");
  assert.deepEqual(v403(scope, "listPickedDataRows()"), [5, 8, 11, 14]);
  assert.equal(textOf(scope, "dataRowMenuAction"), "删除这 4 行（第 7、10、13、16 行）");
  scope.evaluate("applyDataRowMenu()");
  assert.deepEqual(v403(scope, "[...state.deletedRows]"), [5, 8, 11, 14]);
  // Pages are of the rows shown.
  const long = await v426Open("a,b\n" + Array.from({ length: 400 }, (_, index) => `${index % 3 === 2 ? "约" + index : index},x${index}`).join("\n"));
  assert.deepEqual([textOf(long, "dataPageInfo"), v426Rows(long)[49]], ["第 1 / 3 页，现在显示 133 行，整份表 400 行", 149]);
  long.evaluate("selectDataCell(149, 1)");
  v425Keys(long)("ArrowDown");
  assert.deepEqual([v425Cell(long), long.evaluate("state.dataPage")], [[152, 1], 2]);
  long.evaluate('goToDataPage("last"); state.dataCell = null; state.dataCellLast = null; handleDataTableWrapKeydown({ key: "Enter", target: dom.dataTableWrap, preventDefault() {} })');
  assert.deepEqual([v426Rows(long).length, v425Cell(long)], [33, [302, 0]]);
  // Off: the selected cell stays, on its page.
  long.evaluate("toggleDataView()");
  assert.deepEqual([v425Cell(long), long.evaluate("state.dataPage")], [[302, 0], 7]);
  // On, with a cell of a row not listed: no cell.
  long.evaluate("selectDataCell(300, 0); toggleDataView()");
  assert.deepEqual([v425Cell(long), long.evaluate("state.dataPage")], [null, 1]);
});

test("v4.2.0 ⑥ (spec 8.6): a paste goes down the table by place; with a row not shown among them nothing is pasted, and it says so", async () => {
  const scope = await v426Open(V426_TEXT);
  const paste = (row, grid) => scope.evaluate(`pasteDataCells(${row}, 0, ${JSON.stringify(grid)})`);
  const print = () => scope.evaluate("buildContentFingerprint()");
  const before = print();
  paste(2, [["1"], ["2"]]);
  assert.deepEqual([print() === before, v403Steps(scope), textOf(scope, "dataEditMessage"), v426On(scope)], [true, 0, "这次粘贴会改到没显示的行。先关掉“只看有问题的行”再粘贴。", true]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(textOf(scope, "dataEditMessage"), "This paste would change rows that are not shown. Turn off “Problem rows” first, then paste.");
  scope.evaluate('setInterfaceLanguage("zh")');
  // One row; past the table's end the rows added would not be shown.
  paste(2, [["1", "q"]]);
  assert.deepEqual([v403Steps(scope), v403(scope, "state.rows[2]"), v426On(scope)], [1, { a: "1", b: "q" }, true]);
  paste(29, [["1"], ["2"], ["3"]]);
  assert.deepEqual([v403Steps(scope), scope.evaluate("state.rows.length"), textOf(scope, "dataEditMessage")], [1, 30, "这次粘贴会改到没显示的行。先关掉“只看有问题的行”再粘贴。"]);
  // Rows next to each other, all shown.
  const orders = await v426Open();
  orders.evaluate('pasteDataCells(17, 4, [["甲"], ["乙"]])');
  assert.deepEqual([v403Steps(orders), v403(orders, "[17, 18].map((index) => state.rows[index][state.fields[4]])")], [1, ["甲", "乙"]]);
  // A question asked with every row shown, answered with some hidden.
  const asked = await importCsvFile(V426_TEXT, "t.csv");
  withFakeDataCells(asked);
  asked.evaluate('changeFieldType("a", "numeric"); judgeStepSize = () => "ask"; pasteDataCells(2, 0, [["1"], ["2"]]); toggleDataView(); answerDataPaste(true)');
  assert.deepEqual([v403Steps(asked), textOf(asked, "dataEditMessage")], [0, "这次粘贴会改到没显示的行。先关掉“只看有问题的行”再粘贴。"]);
  // With rows hidden from the start it does not ask first.
  asked.evaluate('setDataEditMessage(""); pasteDataCells(2, 0, [["1"], ["2"]])');
  assert.deepEqual([asked.evaluate("Boolean(state.dataEditNotice && state.dataEditNotice.ask)"), textOf(asked, "dataEditMessage")], [false, "这次粘贴会改到没显示的行。先关掉“只看有问题的行”再粘贴。"]);
});

test("v4.2.0 ⑥ (spec 8.7): the panels work on the whole table and say so; the preview opens at the first change shown, else the page stays", async () => {
  // x in rows 60 and 400; a number not read in every third row.
  const long = await v426Open("a,b\n" + Array.from({ length: 600 }, (_, index) => `${index % 3 === 2 ? "约" + index : index},${index === 60 || index === 401 ? "x" : "y" + index}`).join("\n"));
  long.evaluate("state.dataColumnMenu = 1; openDataColumnTool('replace'); lookDataReplace(state.dataBatch, state.dataBatch.choices.replace)");
  const look = (find) => { long.evaluate(`(() => { const form = { find: "${find}", with: "z", all: false, whole: true, matchCase: false }; state.dataBatch.choices.replace = form; lookDataReplace(state.dataBatch, form); })()`); return [long.evaluate("state.dataBatch.count"), long.evaluate("state.dataPage")]; };
  assert.match(long.elements.get("dataBatchNotes").innerHTML, /<p>会改整张表，包括现在没显示的行。<\/p>/);
  // Row 401 is the 134th shown: page 3. Row 60 is not shown.
  assert.deepEqual(look("x"), [2, 3]);
  long.evaluate('goToDataPage("first")');
  assert.deepEqual(look("y60"), [0, 1]);
  assert.deepEqual(look("y61"), [1, 1], "not shown: the page stays");
  assert.deepEqual(look("x"), [2, 3]);
  long.evaluate("applyDataBatch()");
  assert.deepEqual([v403(long, "[60, 401].map((index) => state.rows[index].b)"), v426On(long)], [["z", "z"], true]);
  long.evaluate("toggleDataView(); state.dataColumnMenu = 1; openDataColumnTool('replace')");
  assert.ok(!long.elements.get("dataBatchNotes").innerHTML.includes("会改整张表"));
  long.evaluate("toggleDataView()");
  assert.ok(long.elements.get("dataBatchNotes").innerHTML.includes("会改整张表"), "turned on with the panel open");
});

test("v4.2.0 ⑥ (spec 8.8): 跳到第 N 行, undo and redo, the change list and the jump bar bring every row back for a row not shown, with the sentence", async () => {
  const scope = await v426Open(V426_TEXT);
  const left = (line) => [false, `第 ${line} 行不在有问题的行里，已改回显示整份表。`];
  const now = () => [v426On(scope), textOf(scope, "dataViewMessage")];
  const on = () => { if (!v426On(scope)) scope.evaluate("toggleDataView()"); assert.deepEqual(now(), [true, ""]); };
  const go = (line) => scope.evaluate(`dom.dataGoToRow.value = "${line}"; goToDataRow()`);
  go(4);
  assert.deepEqual(now(), [true, ""], "a row shown");
  go(17);
  assert.deepEqual(now(), left(17));
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(textOf(scope, "dataViewMessage"), "Row 17 is not one of the problem rows. The whole table is shown again.");
  scope.evaluate('setInterfaceLanguage("zh"); applyTableStep({ kind: "cells", cells: [{ index: 10, field: "b", value: "n" }] })');
  assert.equal(textOf(scope, "dataViewMessage"), "", "a change takes the sentence away");
  on();
  scope.evaluate("moveDataStep(-1)");
  assert.deepEqual([now(), v425Cell(scope)], [left(12), [10, 1]]);
  on();
  scope.evaluate("moveDataStep(1)");
  assert.deepEqual(now(), left(12));
  on();
  scope.evaluate("showTableStep(state.editSteps[0])");
  assert.deepEqual([now(), v425Cell(scope)], [left(12), [10, 1]]);
  // The bar: a place of a row taken away by 收起改好的 and still in a category of the quality check.
  on();
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [2] }); setDataView(state.dataView.rows.filter((index) => index !== 5)); openDataJump({ category: { kind: "conversion", field: "a" } })');
  assert.deepEqual(now(), left(7));
  assert.equal(scope.evaluate("state.dataJump.items[state.dataJump.position].index"), 5);
  scope.evaluate('openDataJump({ category: { kind: "conversion", field: "a" } })');
  assert.deepEqual(now(), [false, ""], "the bar opened again takes the sentence away");
  // A row without a file number.
  assert.deepEqual([scope.evaluate("formatDataViewLeft(null)"), scope.evaluate("formatDataViewLeft(12345)")], ["这一行不在有问题的行里，已改回显示整份表。", "第 12,345 行不在有问题的行里，已改回显示整份表。"]);
});

test("v4.2.0 ⑥ (spec 8.9): changes that wait are checked before it is turned on; on, the list waits for the check", async () => {
  const scope = await importCsvFile(V426_TEXT, "t.csv");
  withFakeDataCells(scope);
  scope.evaluate('changeFieldType("a", "numeric"); shouldBatchEdits = () => true; showModule("dataSection"); window.requestAnimationFrame = (run) => { __later.push(run); }; setTimeout = (run) => { run(); }; var __later = []; applyTableStep({ kind: "cells", cells: [{ index: 5, field: "a", value: "5" }] })');
  assert.ok(scope.evaluate("Boolean(state.recheckPending)"));
  scope.evaluate("toggleDataView()");
  assert.equal(v426On(scope), false);
  scope.evaluate("__later.splice(0).forEach((run) => run())");
  assert.deepEqual([scope.evaluate("Boolean(state.recheckPending)"), v426Rows(scope)], [false, [2, 8, 11, 14, 17, 20, 23, 26, 29]]);
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 6, field: "a", value: "约" }] }); applyTableStep({ kind: "cells", cells: [{ index: 8, field: "a", value: "8" }] })');
  assert.deepEqual([v426Rows(scope), textOf(scope, "dataViewFixed")], [[2, 8, 11, 14, 17, 20, 23, 26, 29], ""]);
  scope.evaluate("recheckPendingChanges()");
  assert.deepEqual([v426Rows(scope), textOf(scope, "dataViewFixed")], [[2, 6, 8, 11, 14, 17, 20, 23, 26, 29], "1 行刚改好，先留在原处"]);
  // A repaired row deleted while the check waits is a deleted one already.
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [8] })');
  assert.deepEqual([scope.evaluate("Boolean(state.recheckPending)"), v426Table(scope).filter(([, , tag]) => tag), textOf(scope, "dataViewFixed")], [true, [[8, "10", "已删除"]], ""]);
});

test("v4.2.0 ⑥ markup and style: the button after the title, pressed in blue; the colors are the cards' tints with darker text; no shadow; both bound; the English", () => {
  const html = indexHtmlSource();
  assertInOrder(html, ['<h2 id="dataSectionTitle" tabindex="-1">数据表</h2>', '<button id="dataOnlyProblems" class="secondary-button data-only-problems" type="button" aria-pressed="false"><span>只看有问题的行</span><span id="dataOnlyProblemsCount" class="data-only-count"></span></button>', '<button id="dataHowToOpen"', '<div id="dataViewLegend" class="data-view-legend hidden">', '<button id="dataViewCollapse" class="text-button" type="button"></button>', '<div id="dataMessages"', '<p id="dataViewMessage" class="data-view-message" role="status"></p>', 'id="dataTableArea"']);
  const script = repoFile("script.js");
  assert.ok(script.includes('dom.dataOnlyProblems.addEventListener("click", toggleDataView);'));
  assert.ok(script.includes('dom.dataViewCollapse.addEventListener("click", collapseFixedDataRows);'));
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  const scope = createScriptContext();
  const luminance = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, at) => sum + c * [0.2126, 0.7152, 0.0722][at], 0);
  for (const kind of v403(scope, "CHECKUP_KINDS")) {
    const bar = new RegExp(`\\n\\.data-table\\[data-kind="${kind}"\\] \\{ --data-tint: (#\\w{6}); \\}`).exec(css);
    const view = new RegExp(`\\n\\.data-table \\.is-view-${kind} \\{ --data-tint: (#\\w{6});(?: --data-ink: (#\\w{6});)? \\}`).exec(css);
    assert.ok(bar && view && bar[1] === view[1], kind);
    if (["suspectedTotal", "duplicateRows", "parseWarnings"].includes(kind)) assert.equal(view[2], undefined, kind);
    else assert.ok((luminance(view[1]) + 0.05) / (luminance(view[2]) + 0.05) >= 4.5, kind);
  }
  assert.match(cssRule(css, ".data-table .data-row-tag.data-fixed-tag"), /background: #e4f3e8;\s*color: #17702d;/);
  assert.match(cssRule(css, '.data-only-problems[aria-pressed="true"]'), /border-color: var\(--primary\);/);
  for (const [, selector, body] of css.matchAll(/([^{}]*data-(?:view|only)-[^{}]*)\{([^{}]*)\}/g)) assert.doesNotMatch(body, /box-shadow/, selector);
  const english = JSON.parse(scope.evaluate("JSON.stringify(I18N_EN)"));
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual([english["data.onlyProblems"], ...["DATA_AREA_FIXED_TAG", "DATA_VIEW_COLLAPSE", "DATA_VIEW_WHOLE_TABLE"].map((name) => scope.evaluate(`Lpick(${name})`)), scope.evaluate("formatDataViewFixed(1)"), scope.evaluate("formatDataViewFixed(1200)"), scope.evaluate("formatDataViewLeft(null)")],
    ["Problem rows", "Fixed", "Hide fixed rows", "This changes the whole table, including rows not shown now.", "1 row just fixed, left in place for now", "1,200 rows just fixed, left in place for now", "This row is not one of the problem rows. The whole table is shown again."]);
});

// ---- A formula error shows in the table as it is exported ----

// 名, 单价, 数量: row 1's 单价 is #DIV/0!, row 3's 数量 is #N/A (row indexes from 0).
async function formulaErrorPage() {
  const scope = await importWorkbookFile(buildErrorWorkbook([["名", "单价", "数量"], ["甲", 10, 1], ["乙", { e: 7 }, 2], ["丙", 30, 3], ["丁", 40, { e: 42 }]]));
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  withFakeDataCells(scope);
  put(scope.context, "__key", v403Key);
  scope.evaluate('showModule("dataSection")');
  return scope;
}
const formulaErrorCell = (scope, row, col) => new RegExp(`<td data-row="${row}" data-col="${col}"[^>]*>(.*?)</td>`).exec(scope.elements.get("dataTable").innerHTML)[1];
const GRAY_DIV = '<span class="data-formula-error">#DIV/0!</span>';
const GRAY_NA = '<span class="data-formula-error">#N/A</span>';
// The cell as shown, in state.rows and in the two exported tables.
const formulaErrorPlaces = (scope, row, col) => {
  const field = scope.evaluate(`state.fields[${col}]`);
  const csv = scope.evaluate("buildCleanedCsvContent(buildCleanedTable())").split("\r\n").map((line) => line.split(","));
  const sheet = XLSX.read(Buffer.from(scope.evaluate("writeCleanedXlsx(buildCleanedTable())")), { type: "buffer" }).Sheets.Sheet1;
  const cell = sheet[XLSX.utils.encode_cell({ r: row + 1, c: col })];
  return [formulaErrorCell(scope, row, col), scope.evaluate(`state.rows[${row}][${JSON.stringify(field)}]`), csv[row + 1][col], cell ? cell.w : ""];
};

test("a formula error shows in the table as the export writes it, in gray; the rows hold a blank as before, and the page's words and a copy give the text shown", async () => {
  const scope = await formulaErrorPage();
  assert.deepEqual(formulaErrorPlaces(scope, 1, 1), [GRAY_DIV, "", "#DIV/0!", "#DIV/0!"]);
  assert.deepEqual(formulaErrorPlaces(scope, 3, 2), [GRAY_NA, "", "#N/A", "#N/A"]);
  assert.equal((scope.elements.get("dataTable").innerHTML.match(/data-formula-error/g) || []).length, 2, "no other cell is gray");
  assert.deepEqual([formulaErrorCell(scope, 0, 1), scope.evaluate("state.totalMissing")], ["10", 2]);
  assert.match(cssRule(repoFile("style.css").replace(/\r\n/g, "\n"), ".data-table .data-formula-error"), /color: var\(--text-secondary\);/);
  // The selected cell's label, and the text copied.
  put(scope.context, "__set", []);
  scope.evaluate('selectDataCell(1, 1); handleDataCellCopy({ clipboardData: { setData: (type, text) => __set.push(text) }, preventDefault() {} })');
  assert.deepEqual(v403(scope, "[__cells.label, __set]"), [scope.evaluate('formatDataCellLabel(3, "单价", "#DIV/0!")'), ["#DIV/0!"]]);
  // The bar over places reads it out.
  assert.equal(openCard(scope, "formulaError"), true);
  assert.equal(textOf(scope, "dataJumpLive"), scope.evaluate('formatDataJumpLive(3, "单价", "#DIV/0!", 1, 2)'));
});

test("a formula error cell opens with an empty editor and left without typing is not changed; typing takes its place, Delete makes it blank in the table and the exports, undone the error is back", async () => {
  const scope = await formulaErrorPage();
  const shown = [GRAY_DIV, "", "#DIV/0!", "#DIV/0!"];
  const ways = { F2: 'handleDataCellInputKeydown(__key("F2"))', Enter: 'handleDataCellInputKeydown(__key("Enter"))', "a double click": "startDataCellEdit(1, 1)" };
  for (const [way, open] of Object.entries(ways)) {
    for (const leave of ['handleDataCellEditorKeydown(__key("Enter"))', 'handleDataCellEditorKeydown(__key("Tab"))', 'handleDataCellEditorKeydown(__key("Escape"))', "finishDataCellEdit()"]) {
      scope.evaluate(`selectDataCell(1, 1); ${open}`);
      assert.deepEqual(v403(scope, "[Boolean(state.dataCellEdit), dom.dataCellEditor.value]"), [true, ""], way);
      scope.evaluate(leave);
      assert.deepEqual([v403Steps(scope), scope.evaluate("hasUnexportedChanges()"), ...formulaErrorPlaces(scope, 1, 1)], [0, false, ...shown], `${way}, ${leave}`);
    }
  }
  scope.evaluate('startDataCellEdit(1, 1); dom.dataCellEditor.value = "20"; handleDataCellEditorKeydown(__key("Enter"))');
  assert.deepEqual([v403Steps(scope), ...formulaErrorPlaces(scope, 1, 1)], [1, "20", "20", "20", "20"]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(formulaErrorPlaces(scope, 1, 1), shown);
  scope.evaluate('selectDataCell(1, 1); handleDataCellInputKeydown(__key("Delete"))');
  assert.deepEqual([v403Steps(scope), ...formulaErrorPlaces(scope, 1, 1)], [1, "", "", "", ""]);
  // The other cells of a changed row keep theirs.
  scope.evaluate('undoTableStep(); applyTableStep({ kind: "cells", cells: [{ index: 1, field: "名", value: "戊" }] })');
  assert.deepEqual(formulaErrorPlaces(scope, 1, 1), shown);
});

test("a formula error kept as is still shows; the preview of 一起改 and the words on a changed cell are as before", async () => {
  const scope = await formulaErrorPage();
  scope.evaluate('keepPlaces("formulaError", [{ index: 3, field: "数量" }])');
  assert.deepEqual([scope.evaluate('countKeptPlaces("formulaError")'), ...formulaErrorPlaces(scope, 3, 2)], [1, GRAY_NA, "", "#N/A", "#N/A"]);
  assert.equal(scope.evaluate('openDataBatch("formulaError", { module: "overviewSection", kind: "formulaError" })'), true);
  assert.equal(formulaErrorCell(scope, 1, 1), '<s class="data-batch-was">#DIV/0!</s><span class="data-batch-to">（空值）</span>');
  assert.equal(formulaErrorCell(scope, 3, 2), GRAY_NA, "the panel leaves the kept one");
  scope.evaluate("applyDataBatch()");
  assert.match(scope.elements.get("dataTable").innerHTML, /<td data-row="1" data-col="1" class="is-edited" title="原来是：#DIV\/0!（公式错误）"><\/td>/);
});
