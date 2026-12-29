// 批量处理：规则、一起改、查找替换、统一写法、填充、粘贴。
const {
  APP_PAGE_FILES, readAppPages,
  test, assert, createScriptContext, XLSX, Papa, indexHtmlSource, put, readExampleCsv, assertInOrder,
  importStage3Fixture, importWorkbookFile, importCsvFile, STAGE3_IMPORT_FILES, EXAMPLE_CSV_FILES, captureDownloads,
  repoFile, standardizeCheckOf, standardizedCounts, standardizedCellCount, afterStandardize, standardizedCsv,
  standardizeRowsShown, commitGuardRows, sampleWithRowsOut, textOf, htmlText, isHidden, importCheckupFixture,
  importEveryCheckupFile, checkupClick, withFakeDataCells, v400Commit, v400Json, v403Open, v403, v405Line, v406Heads,
  v410File, v410Wait, v410Page, V41D_TABLE, v41hPage, v41hPaste, csvOfRows, importRepoFile, setFieldType
} = require("./helpers.cjs");


// The one-cell rules on every imported cell of the fixtures and examples.
test("v2.10.0 guard: the one-cell rules never need the safety net on the fixtures and examples", async () => {
  const files = [...STAGE3_IMPORT_FILES.map((name) => ["stage3", name]), ...EXAMPLE_CSV_FILES.map((name) => ["example", name])];
  let total = 0;
  for (const [kind, name] of files) {
    const scope = kind === "stage3" ? await importStage3Fixture(name) : await importCsvFile(readExampleCsv(name), name);
    for (const step of ["import", "cleared"]) {
      if (step === "cleared") scope.evaluate("__clearCommonWritings()");
      const result = JSON.parse(scope.evaluate(`JSON.stringify((() => {
        let checked = 0;
        const bad = [];
        state.profiles.forEach((profile) => {
          if (profile.typeKey !== "numeric" && profile.typeKey !== "date") return;
          state.rows.forEach((row) => {
            const value = row[profile.field];
            const cell = profile.typeKey === "numeric"
              ? standardizeNumberCell(value, profile.numberStrategy, "")
              : standardizeDateCell(value, profile.dateStrategy);
            checked += 1;
            if (cell.action === "keptUnsafe") bad.push([profile.field, value]);
            if (cell.action === "number") {
              const after = toPlainNumber(cell.value);
              const before = toNumber(value, profile.numberStrategy);
              if (!(Object.is(after, before) || (after === 0 && before === 0))) bad.push([profile.field, value, cell.value]);
            }
          });
        });
        return { checked, bad };
      })())`));
      assert.deepEqual(result.bad, [], `${name} ${step}`);
      total += result.checked;
    }
  }
  assert.ok(total > 5000, `cells checked: ${total}`);
});

// The standardized check. Only computed when asked for (统一写法… and a column's menu); nothing else changes.
const STANDARDIZE_CSV = [
  "编号,日期,金额,区域,年份,备注",
  "E01,2024/5/6,100元,华东,2019, a ",
  "E02,2024-05-07,\"2,200元\", 华南,2020,b",
  "E03,2024-05-08 10:30,-50元,华北 ,2021年,c",
  "E04,待定,N/A,华东, 2022,N/A",
  "E05,2024年5月9日, 300 ,华南,2023,e",
  "E06,2024-05-10,400,N/A,—,f",
  "E07,06/06/2024,500元,华东,2019,g",
  "E08,2024/5/11,¥12,华南,2020,=1+1",
  "E09,2024/5/12,600,华北,2021,i",
  "E10,2024/5/13,700,华东,2022,j",
  "E11,2024/5/14,800,华南,2023,k",
  "E12,2024/5/15,900,华北,2024,l"
].join("\r\n");

// What is done in each column: { the field: { the cells changed by action, the cells kept by reason } }.
function standardizedActions(scope) {
  return Object.fromEntries(standardizeCheckOf(scope).map((count) => [count.field, { ...Object.fromEntries(["date", "number", "placeholder", "trim"].filter((key) => count[key]).map((key) => [key, count[key]])), ...count.keptByAction }]));
}

const standardizedCellRows = (scope) => JSON.parse(afterStandardize(scope, "JSON.stringify(getCurrentTable().rows.map((row) => state.fields.map((field) => row[field])))"));
// What a press of 统一写法… leaves open.
const standardizeOpen = (scope) => scope.evaluate('Boolean(getOpenDataBatch() && state.dataBatch.kind === "standardize")');

function csvFileFor(text, name) {
  const bytes = Buffer.from(text, "utf8");
  return { name, size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
}

test("v2.10.0 the constructed table: types, counts per field and kinds, a year field as text", async () => {
  const scope = await importCsvFile(STANDARDIZE_CSV, "标准化.csv");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((p) => [p.field, p.typeKey, p.dateStrategy.granularity, p.numberStrategy.unit]))")), [
    ["编号", "id", "day", ""], ["日期", "date", "day", ""], ["金额", "numeric", "day", "元"], ["区域", "category", "day", ""], ["年份", "date", "year", ""], ["备注", "id", "day", ""]
  ]);
  assert.equal(scope.evaluate("state.dataBatch"), null);
  assert.deepEqual(standardizedCounts(scope), {
    编号: ["text", 0, 0, 0, 0],
    日期: ["date", 8, 0, 0, 2],
    金额: ["number", 0, 5, 1, 1],
    区域: ["text", 0, 0, 2, 0],
    年份: ["year", 0, 0, 1, 0],
    备注: ["text", 0, 0, 1, 0]
  });
  const check = standardizeCheckOf(scope);
  assert.deepEqual(["date", "number", "trim", "kept"].map((key) => check.reduce((sum, count) => sum + count[key], 0)), [8, 5, 5, 3]);
  assert.deepEqual(check.map((count) => count.cells.length), [0, 8, 6, 2, 1, 1]);
  // A year field: the year texts are not rewritten as dates, only trimmed.
  const rows = standardizedCellRows(scope);
  assert.deepEqual(rows.map((row) => row[4]), ["2019", "2020", "2021年", "2022", "2023", "—", "2019", "2020", "2021", "2022", "2023", "2024"]);
  assert.deepEqual(rows[2], ["E03", "2024-05-08 10:30", "-50", "华北", "2021年", "c"]);
  assert.deepEqual(standardizedActions(scope), {
    编号: {}, 日期: { date: 8, keptTime: 1, keptDateUnreadable: 1 }, 金额: { number: 5, trim: 1, keptPendingPlaceholder: 1 }, 区域: { trim: 2 }, 年份: { trim: 1 }, 备注: { trim: 1 }
  });
});

test("v2.10.0 currency: one sign is dropped, two or more keep every cell with a sign", async () => {
  const column = (values) => ["价格,门店", ...values.map((value, index) => `"${value}",S${index}`)].join("\r\n");
  const single = await importCsvFile(column(["$12", "13", "$1,400", "15", "16"]), "single.csv");
  const yen = await importCsvFile(column(["¥12", "￥13", "14", "15", "16"]), "yen.csv");
  const mixed = await importCsvFile(column(["$12", "￥13", "1,400", "15", "16"]), "mixed.csv");
  // A percent cell's sign counts too, though the cell itself is never rewritten.
  const percent = await importCsvFile(column(["$50%", "￥12", "13", "14", "15"]), "percent.csv");
  // Neither sign is the main one, so those cells are no numbers and the column is text: read as numbers by hand.
  [mixed, percent].forEach((scope) => {
    assert.equal(scope.evaluate('getFieldProfile("价格").typeKey'), "category");
    setFieldType(scope, "价格", "numeric");
  });
  [single, yen, mixed, percent].forEach((scope) => {
    assert.equal(scope.evaluate('getFieldProfile("价格").typeKey'), "numeric");
  });
  assert.deepEqual(standardizedActions(single), { 价格: { number: 2 }, 门店: {} });
  assert.deepEqual(standardizedActions(yen), { 价格: { number: 2 }, 门店: {} });
  assert.deepEqual(standardizedActions(mixed), { 价格: { number: 1, keptCurrencyMix: 2 }, 门店: {} });
  assert.deepEqual(standardizedActions(percent), { 价格: { keptCurrencyMix: 2 }, 门店: {} });
  assert.deepEqual([single, yen, mixed, percent].map((scope) => standardizedCellRows(scope).map((row) => row[0])), [
    ["12", "13", "1400", "15", "16"], ["12", "13", "14", "15", "16"], ["$12", "￥13", "1400", "15", "16"], ["$50%", "￥12", "13", "14", "15"]
  ]);
  assert.deepEqual(standardizeCheckOf(single).map((count) => count.currencyMode), ["single", ""]);
  assert.deepEqual(standardizeCheckOf(mixed).map((count) => count.currencyMode), ["mixed", ""]);
});

test("v2.10.0 guard: the check never runs on import or when a type or the table changes", async () => {
  const scope = await importCsvFile(STANDARDIZE_CSV, "标准化.csv");
  scope.evaluate("var __standardizeCalls = 0; const __buildStandardizeCheck = buildStandardizeCheck; buildStandardizeCheck = (...args) => { __standardizeCalls += 1; return __buildStandardizeCheck(...args); }");
  const calls = () => scope.evaluate("__standardizeCalls");
  put(scope.context, "__csvAgain", csvFileFor(STANDARDIZE_CSV, "again.csv"));
  await scope.evaluate("parseDataFile(__csvAgain)");
  scope.evaluate('changeFieldType("备注", "ignore")');
  scope.evaluate("restoreAutomaticFieldTypes()");
  // Nor when the table is changed, the 数据 module opened or a tool of a column's menu other than it.
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "区域", value: "x" }] }); showModule("dataSection")');
  scope.evaluate('openDataBatch("replace", { module: "dataSection", field: "区域" }); closeDataBatch()');
  assert.equal(calls(), 0);
  scope.evaluate("openDataStandardize()");
  assert.ok(calls() > 0);
});

test("v2.10.0 import, commit, a type changed, a change, an undo and reset drop the check", async () => {
  // The check is the panel of 统一写法; the same events, and a change of the table, close it.
  const scope = await importCsvFile(STANDARDIZE_CSV, "标准化.csv");
  const check = () => {
    scope.evaluate("openDataStandardize()");
    assert.equal(standardizeOpen(scope), true);
  };
  const dropped = (label) => {
    assert.equal(standardizeOpen(scope), false, label);
    assert.equal(scope.evaluate("state.dataBatch"), null, label);
  };
  scope.evaluate('changeFieldType("备注", "ignore")');
  dropped("field configuration");
  check();
  scope.evaluate("restoreAutomaticFieldTypes()");
  dropped("restore");
  check();
  scope.evaluate('__clearWriting("金额", "N/A")');
  dropped("cells cleared");
  check();
  scope.evaluate('undoTableStep()');
  dropped("undo");
  check();
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "区域", value: "x" }] })');
  dropped("a change");
  check();
  put(scope.context, "__csvAgain", csvFileFor(STANDARDIZE_CSV, "again.csv"));
  await scope.evaluate("parseDataFile(__csvAgain)");
  dropped("import");
  check();
  // A commit without beginImport() (which resets everything first): the commit itself drops it.
  scope.evaluate('commitTabularData(state.fields, state.rows.map((row) => ({ ...row })), "again.csv", state.activeImportId)');
  dropped("commit");
  check();
  scope.evaluate("resetAnalysisState()");
  dropped("reset");
});

const DMY_EVIDENCE_REWRITTEN = "日期,门店\r\n13/05/2024,S1\r\n06/05/2024 10:30,S2\r\n07/05/2024 10:30,S3\r\n08/05/2024 10:30,S4\r\n09/05/2024 10:30,S5\r\n";

test("v2.10.0 D8: a field whose day-month order rests on rewritten cells gets a hint, and the hint is right", async () => {
  const scope = await importCsvFile(DMY_EVIDENCE_REWRITTEN, "dmy.csv");
  assert.equal(scope.evaluate('getFieldProfile("日期").dateStrategy.order'), "dmy");
  assert.deepEqual(standardizeCheckOf(scope).map((count) => [count.field, count.orderHint]), [["日期", true], ["门店", false]]);
  // The hint is true: the exported file imported again has lost its order and its date type.
  const text = standardizedCsv(scope);
  const again = await importCsvFile(text, "dmy_标准化.csv");
  assert.equal(again.evaluate('getFieldProfile("日期").dateStrategy.order'), "none");
  assert.equal(again.evaluate('getFieldProfile("日期").typeKey'), "category");
  // The evidence cell written with a time is kept, so the order survives: no hint.
  const kept = await importCsvFile(DMY_EVIDENCE_REWRITTEN.replace("13/05/2024,S1", "13/05/2024 09:00,S1"), "dmy-kept.csv");
  assert.equal(kept.evaluate('getFieldProfile("日期").dateStrategy.order'), "dmy");
  assert.deepEqual(standardizeCheckOf(kept).map((count) => count.orderHint), [false, false]);
  // A plain dmy or mdy column rewritten in full loses its order evidence but every exported cell
  // still reads: no hint, and a second import keeps the date type.
  for (const [label, text] of [
    ["dmy", "日期,门店\r\n13/05/2024,S1\r\n06/05/2024,S2\r\n07/05/2024,S3\r\n08/05/2024,S4\r\n09/05/2024,S5\r\n"],
    ["mdy", "日期,门店\r\n05/13/2024,S1\r\n05/06/2024,S2\r\n05/07/2024,S3\r\n05/08/2024,S4\r\n05/09/2024,S5\r\n"]
  ]) {
    const plain = await importCsvFile(text, `${label}.csv`);
    assert.equal(plain.evaluate('getFieldProfile("日期").dateStrategy.order'), label);
    assert.deepEqual(standardizeCheckOf(plain).map((count) => count.orderHint), [false, false], label);
    const exported = standardizedCsv(plain);
    const again = await importCsvFile(exported, `${label}_标准化.csv`);
    assert.equal(again.evaluate('getFieldProfile("日期").typeKey'), "date", label);
  }
  // A field without a read order is not looked at.
  const none = await importCsvFile("日期,门店\r\n2024/5/6,S1\r\n2024/5/7,S2\r\n2024/5/8,S3\r\n", "none.csv");
  assert.deepEqual(standardizeCheckOf(none).map((count) => count.orderHint), [false, false]);
});

test("v2.10.0 all fixtures and examples: rows and exports unchanged, counts = list, round trip keeps every type", async () => {
  const files = [...STAGE3_IMPORT_FILES.map((name) => ["stage3", name]), ...EXAMPLE_CSV_FILES.map((name) => ["example", name])];
  const totals = {};
  for (const [kind, name] of files) {
    const scope = kind === "stage3" ? await importStage3Fixture(name) : await importCsvFile(readExampleCsv(name), name);
    const before = scope.evaluate("JSON.stringify(state.rows)");
    const exports = () => scope.evaluate('buildCsvTableContent(state.fields, state.rows.map((row) => state.fields.map((field) => row[field]))) + buildCleanedCsvContent(buildCleanedTable())');
    const existing = exports();
    scope.evaluate("openDataStandardize()");
    assert.equal(scope.evaluate("JSON.stringify(state.rows)"), before, name);
    assert.equal(exports(), existing, name);
    const check = standardizeCheckOf(scope);
    assert.ok(check.every((count) => count.date + count.number + count.trim === count.cells.length && count.kept === Object.values(count.keptByAction).reduce((sum, n) => sum + n, 0)), name);
    assert.equal(check.some((count) => count.orderHint), false, name);
    totals[name] = standardizedCellCount(scope);
    const types = (target) => target.evaluate("JSON.stringify(state.profiles.map((p) => [p.field, p.typeKey]))");
    // 整理好的表 writes a formula error as its text (not a blank): those columns
    // are compared with the cleaned table without 统一写法, read back.
    const plain = scope.evaluate("state.formulaErrors.length") ? await importCsvFile(scope.evaluate("buildCleanedCsvContent(buildCleanedTable())"), `${name}.csv`) : scope;
    const own = types(plain);
    const text = standardizedCsv(scope);
    assert.equal(scope.evaluate("JSON.stringify(state.rows)"), before, `${name} undone`);
    const again = await importCsvFile(text, `${name}.csv`);
    assert.equal(types(again), own, name);
    // Every line of the file ends in CRLF, and after the step there is nothing more to change.
    assert.ok(!/[^\r]\n/.test(text), `${name} CRLF`);
    assert.equal(afterStandardize(scope, "buildStandardizeCheck(state.fields).reduce((sum, count) => sum + count.cells.length, 0)"), 0, `${name} twice`);
  }
  assert.deepEqual(totals, {
    "en-formula-errors.xlsx": 0, "en-issues.csv": 20, "en-subtotal.csv": 0, "公式错误.xlsx": 0, "写法不一致.csv": 13, "分区小计表.csv": 14, "成绩表-标题无逗号.csv": 3, "成绩表.csv": 3, "花名册.xlsx": 8, "订单表.csv": 36, "门店报表.xlsx": 0,
    "orders-2025-en.csv": 12, "orders-2025.csv": 11, "sample-data.csv": 0, "sample-orders-en.csv": 87, "sample-orders.csv": 87, "sample-sales.csv": 0, "sample-students.csv": 0, "sample-survey.csv": 0, "sample-used-products.csv": 0, "sample-user-behavior.csv": 119
  });
});

test("v2.10.0 the check needs data", async () => {
  const empty = createScriptContext();
  assert.equal(empty.evaluate("openDataStandardize()"), false);
  assert.equal(empty.evaluate("state.dataBatch"), null);
  const scope = await importCsvFile(STANDARDIZE_CSV, "标准化.csv");
  assert.equal(scope.evaluate("openDataStandardize()"), true);
  assert.equal(textOf(scope, "dataEditMessage"), "");
  assert.equal(scope.evaluate("applyDataBatch().cells.length"), 18);
});
const standardizeHeads = (scope) => [...scope.elements.get("dataBatchTable").innerHTML.matchAll(/<th>(.*?)<\/th>/g)].map((match) => match[1].replace(/<[^>]+>/g, ""));

test("v2.10.0 the check table: changed fields, kept samples, notes and the total", async () => {
  const scope = await importCsvFile(STANDARDIZE_CSV, "标准化.csv");
  assert.equal(textOf(scope, "dataBatchTitle"), "");
  scope.evaluate("openDataStandardize()");
  assert.equal(isHidden(scope, "dataBatch"), false);
  assert.equal(textOf(scope, "dataBatchTitle"), "统一写法");
  assert.equal(textOf(scope, "dataBatchSummary"), "将改 18 格，算一步，可以撤销。");
  assert.equal(textOf(scope, "dataBatchApply"), "改这 18 格");
  assert.deepEqual(standardizeHeads(scope), ["勾选", "列", "会改哪些格", "处数", "保持原样", "在哪些行"]);
  assert.deepEqual(standardizeRowsShown(scope), [
    [true, "日期", "日期 8 格", "8", "2 格（带时间 1、读不成日期 1）|如「2024-05-08 10:30」、「待定」", "第 2、6、8 行等"],
    [true, "金额", "数字 5 格、首尾空格 1 格|单位「元」不再写在格子里，列名还是「金额」", "6", "1 格（像是空值 1）|如「N/A」", "第 2、3、4 行等"],
    [true, "区域", "首尾空格 2 格", "2", "—", "第 3、4 行"],
    [true, "备注", "首尾空格 1 格", "1", "—", "第 2 行"],
    [true, "年份", "首尾空格 1 格|按年份读取，不改写日期", "1", "—", "第 5 行"]
  ]);
  scope.evaluate('changeFieldType("备注", "ignore"); openDataStandardize()');
  assert.equal(textOf(scope, "dataBatchSummary"), "将改 17 格，算一步，可以撤销。");
  assert.equal(htmlText(scope, "dataBatchNotes"), "设成“不检查”的 1 列不改。");
  assert.deepEqual(standardizeRowsShown(scope).map((row) => row[1]), ["日期", "金额", "区域", "年份"]);
});

test("v2.10.0 the check table: the D8 hint, whitespace shown, data escaped, nothing to change", async () => {
  const dmy = await importCsvFile(DMY_EVIDENCE_REWRITTEN, "dmy.csv");
  dmy.evaluate("openDataStandardize()");
  assert.deepEqual(standardizeRowsShown(dmy), [[true, "日期", "日期 1 格|改完以后，剩下的日或月在前的写法没有了确定顺序的依据；导出再导入本工具时，可能读不成日期。", "1", "4 格（带时间 4）|如「06/05/2024 10:30」、「07/05/2024 10:30」、「08/05/2024 10:30」", "第 2 行"]]);
  const escaped = await importCsvFile("<b>名</b>,数量\r\n\" <i>x</i>\",1\r\ny,2\r\nz,3\r\n", "escape.csv");
  escaped.evaluate("openDataStandardize()");
  for (const id of ["dataBatchTable", "dataTable"]) {
    const html = escaped.elements.get(id).innerHTML;
    assert.ok(html.includes("&lt;b&gt;名&lt;/b&gt;"), id);
    assert.ok(!html.includes("<b>") && !html.includes("<i>"), id);
  }
  const kept = await importCsvFile("金额,门店\r\n\" 缺考 \",S1\r\n1,S2\r\n2,S3\r\n3,S4\r\n4,S5\r\n", "kept.csv");
  kept.evaluate("openDataStandardize()");
  // Only kept cells: the column is listed, and cannot be ticked.
  assert.deepEqual(standardizeRowsShown(kept), [[null, "金额", "没有要改的格", "0", "1 格（读不成数字 1）|如「␣缺考␣」", "—"]]);
  assert.deepEqual([textOf(kept, "dataBatchSummary"), kept.elements.get("dataBatchApply").disabled], ["没有要改的格。", true]);
  const clean = await importCsvFile("名称,数量\r\nA,1\r\nB,2\r\nC,3\r\n", "clean.csv");
  clean.evaluate("openDataStandardize()");
  assert.equal(textOf(clean, "dataBatchSummary"), "没有要改的格。");
  assert.equal(clean.elements.get("dataBatchTable").innerHTML, "");
  assert.deepEqual([isHidden(clean, "dataBatch"), clean.elements.get("dataBatchApply").disabled, clean.evaluate("applyDataBatch()")], [false, true, null]);
});

test("v2.10.0 the panel follows the check: everything that drops it hides and empties it", async () => {
  const scope = await importCsvFile(STANDARDIZE_CSV, "标准化.csv");
  const shown = (label) => {
    scope.evaluate("openDataStandardize()");
    assert.equal(isHidden(scope, "dataBatch"), false, label);
    assert.notEqual(scope.elements.get("dataBatchTable").innerHTML, "", label);
    assert.match(scope.elements.get("dataTable").innerHTML, /is-batch-preview/, label);
  };
  const hidden = (label) => {
    // The 数据 module drawn again looks at the panel (a module hidden is not drawn); a reset draws nothing.
    scope.evaluate("renderDataArea()");
    assert.equal(isHidden(scope, "dataBatch"), true, label);
    for (const id of ["dataBatchTitle", "dataBatchSummary"]) assert.equal(textOf(scope, id), "", `${label} ${id}`);
    for (const id of ["dataBatchTable", "dataBatchNotes", "dataBatchSamples"]) assert.equal(scope.elements.get(id).innerHTML, "", `${label} ${id}`);
    assert.doesNotMatch(scope.elements.get("dataTable").innerHTML, /is-batch-preview/, label);
  };
  shown("first");
  scope.evaluate('changeFieldType("备注", "ignore")');
  hidden("field configuration");
  shown("again");
  scope.evaluate('__clearWriting("金额", "N/A")');
  hidden("cells cleared");
  shown("again");
  scope.evaluate('commitTabularData(state.fields, state.rows.map((row) => ({ ...row })), "again.csv", state.activeImportId)');
  hidden("commit");
  shown("again");
  scope.evaluate("resetAnalysisState()");
  hidden("reset");
});

test("v2.10.0 the page: 统一写法… on the 数据 module's first line, bound once; the old export of it, its check and its files are gone (v4.1.0 ⑥)", () => {
  const html = indexHtmlSource();
  const everything = [html, ...[...APP_PAGE_FILES, "report.js", "format.js", "script.js", "rules.js", "parsing.js", "importer.js", "edits.js", "style.css"].map((file) => repoFile(file))].join("\n");
  assert.doesNotMatch(everything, /写法统一的表|写法统一改动清单|检查会改哪些格|standardizedExport|StandardizedExport|StandardizedChanges|standardized-changes|standardized table/);
  assert.match(html, /<button id="dataStandardize" class="secondary-button" type="button">统一写法…<\/button>\s*<\/span>/);
  const script = repoFile("script.js");
  assert.equal((script.match(/dom\.dataStandardize\.addEventListener\("click", openDataStandardize\)/g) || []).length, 1);
});

// The standardized download and its change list. The same table is 整理好的表 after the step, the
// same cells are in its 改动清单.
const STANDARDIZE_CHANGE_LINES = [
  ["2", "日期", "2024/5/6", "2024-05-06"],
  ["2", "金额", "100元", "100"],
  ["2", "备注", " a ", "a"],
  ["3", "金额", "2,200元", "2200"],
  ["3", "区域", " 华南", "华南"],
  ["4", "金额", "'-50元", "-50"],
  ["4", "区域", "华北 ", "华北"],
  ["5", "年份", " 2022", "2022"],
  ["6", "日期", "2024年5月9日", "2024-05-09"],
  ["6", "金额", " 300 ", "300"],
  ["8", "日期", "06/06/2024", "2024-06-06"],
  ["8", "金额", "500元", "500"],
  ["9", "日期", "2024/5/11", "2024-05-11"],
  ["9", "金额", "¥12", "12"],
  ["10", "日期", "2024/5/12", "2024-05-12"],
  ["11", "日期", "2024/5/13", "2024-05-13"],
  ["12", "日期", "2024/5/14", "2024-05-14"],
  ["13", "日期", "2024/5/15", "2024-05-15"]
];

test("v2.10.0 the two downloads: every row standardized, every changed cell listed, values neutralized", async () => {
  const scope = await importCsvFile(STANDARDIZE_CSV, "标准化.csv");
  const downloads = captureDownloads(scope);
  scope.evaluate("openDataStandardize()");
  scope.evaluate("var __standardizeCalls = 0; const __buildStandardizeCheck = buildStandardizeCheck; buildStandardizeCheck = (...args) => { __standardizeCalls += 1; return __buildStandardizeCheck(...args); }");
  scope.evaluate("applyDataBatch()");
  assert.equal(htmlText(scope, "dataEditNotice"), "统一写法改了 18 格 · 撤销");
  scope.evaluate('exportCleanedTable("csv"); exportEditChanges()');
  // The step and the exports use what the panel found; nothing is computed again.
  assert.equal(scope.evaluate("__standardizeCalls"), 0);
  const [data, changes] = await downloads();
  assert.match(data.fileName, /^标准化_整理好的表_\d{8}\.csv$/);
  assert.match(changes.fileName, /^标准化_改动清单_\d{8}\.csv$/);
  assert.deepEqual([data.bom, changes.bom], [[0xef, 0xbb, 0xbf], [0xef, 0xbb, 0xbf]]);
  assert.deepEqual([data.type, changes.type], ["text/csv;charset=utf-8", "text/csv;charset=utf-8"]);
  const lines = Papa.parse(changes.text, { header: false, skipEmptyLines: true }).data.slice(1).map((line) => line.slice(0, 4));
  assert.deepEqual(lines.sort((a, b) => a[0] - b[0]), STANDARDIZE_CHANGE_LINES);
  assert.deepEqual(data.text.split("\r\n"), [
    "编号,日期,金额,区域,年份,备注",
    "E01,2024-05-06,100,华东,2019,a",
    "E02,2024-05-07,2200,华南,2020,b",
    "E03,2024-05-08 10:30,-50,华北,2021年,c",
    "E04,待定,N/A,华东,2022,N/A",
    "E05,2024-05-09,300,华南,2023,e",
    "E06,2024-05-10,400,N/A,—,f",
    "E07,2024-06-06,500,华东,2019,g",
    "E08,2024-05-11,12,华南,2020,'=1+1",
    "E09,2024-05-12,600,华北,2021,i",
    "E10,2024-05-13,700,华东,2022,j",
    "E11,2024-05-14,800,华南,2023,k",
    "E12,2024-05-15,900,华北,2024,l"
  ]);
  // The imported rows stay as they were; one step, undone as one.
  assert.equal(scope.evaluate('state.baseRows[0]["备注"]'), " a ");
  assert.equal(scope.evaluate("state.editSteps.length"), 1);
  scope.evaluate("undoTableStep()");
  assert.equal(scope.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true);
});

test("v2.10.0 file names: the stem is sanitized, the date and the label stay", async () => {
  // One rule names the cleaned table and its change list.
  const scope = await importCsvFile(STANDARDIZE_CSV, "a:b|c.csv");
  assert.equal(scope.evaluate('buildCleanedFileName("csv", new Date(2026, 10, 7))'), "a-b-c_整理好的表_20261107.csv");
  assert.equal(scope.evaluate('buildCleanedFileName("changes", new Date(2026, 10, 7))'), "a-b-c_改动清单_20261107.csv");
  const long = await importCsvFile(STANDARDIZE_CSV, `${"长".repeat(120)}.xlsx`);
  const name = long.evaluate('buildCleanedFileName("changes", new Date(2026, 10, 7))');
  assert.ok(name.endsWith("_改动清单_20261107.csv"), name);
});

test("v2.10.0 the downloads never guess a file row", async () => {
  const scope = await importCsvFile(STANDARDIZE_CSV, "标准化.csv");
  let downloads = captureDownloads(scope);
  scope.evaluate('openDataStandardize(); applyDataBatch(); exportCleanedTable("csv"); exportEditChanges()');
  const linesOf = (text) => Papa.parse(text, { header: false, skipEmptyLines: true }).data.slice(1).map((line) => line.slice(0, 4));
  let [data, changes] = await downloads();
  assert.equal(data.text.split("\r\n").length, 13);
  assert.deepEqual(linesOf(changes.text).sort((a, b) => a[0] - b[0]), STANDARDIZE_CHANGE_LINES);
  // Rows committed without file rows: the first column is —, and the panel names no row.
  scope.evaluate('undoTableStep(); commitTabularData(state.fields, state.rows.map((row) => ({ ...row })), "无行号.csv", state.activeImportId)');
  assert.equal(scope.evaluate("getSourceRowNumber(state.rows[0])"), null);
  downloads = captureDownloads(scope);
  scope.evaluate("openDataStandardize()");
  assert.ok(standardizeRowsShown(scope).every((row) => !/\d/.test(row[5])), JSON.stringify(standardizeRowsShown(scope)));
  scope.evaluate("applyDataBatch(); exportEditChanges()");
  [changes] = await downloads();
  const lines = linesOf(changes.text);
  assert.equal(lines.length, 18);
  assert.ok(lines.every((line) => line[0] === "—"), lines[0].join());
  assert.deepEqual(lines.find((line) => line[1] === "日期"), ["—", "日期", "2024/5/6", "2024-05-06"]);
});

// ---- rules.js (no screen yet) ----

// In a scope: one card's panel with its defaults ("default") or every row ticked ("all"), as one step:
// consistent (the rule worked again on the table before = the step), the card's cells
// before ⊆ changed ∪ explained, and what is left of the card after is all explained. The step is undone.
const V41B_PRELUDE = `globalThis.__v41bCard = function (kind, mode) {
  const key = (cell) => cell.index + "|" + cell.field;
  const before = buildCheckupSummary().kinds.find((item) => item.kind === kind);
  const panel = buildBatchPanel(kind);
  if (!panel) return { kind, mode, panel: false };
  const choices = {};
  if (mode === "all") panel.rows.forEach((row) => { choices[row.id] = { checked: true }; });
  const rule = buildBatchRule(panel, choices);
  const explained = new Set(listBatchExplained(panel, choices).map(key));
  const cardCells = before ? before.cells.map(key) : [];
  if (!rule) return { kind, mode, rule: null, notCovered: cardCells.filter((cell) => !explained.has(cell)) };
  const roundTrip = JSON.stringify(JSON.parse(JSON.stringify(rule))) === JSON.stringify(rule) && isPlainRuleJson(rule);
  const computed = computeRuleStep(rule);
  const input = buildRuleStepInput("batch", rule);
  const position = state.editPosition;
  const step = applyTableStep(input);
  if (state.recheckPending) recheckPendingChanges();
  const consistent = step ? isRuleStepConsistent(step, computed) : computed.cells.length + computed.rows.length === 0;
  const changed = new Set(step ? [...(step.cells || []).map(key), ...(step.rows || []).map((index) => index + "|null")] : []);
  const after = buildCheckupSummary().kinds.find((item) => item.kind === kind);
  const result = {
    kind, mode, consistent, roundTrip, stepped: Boolean(step), source: step ? step.source : null, sameRule: step ? JSON.stringify(step.rule) === JSON.stringify(rule) : true,
    count: changed.size, panelCount: countBatchChoice(panel, choices),
    notCovered: cardCells.filter((cell) => !changed.has(cell) && !explained.has(cell)),
    unexplained: (after ? after.cells.map(key) : []).filter((cell) => !explained.has(cell))
  };
  if (step) undoTableStep();
  if (state.recheckPending) recheckPendingChanges();
  result.back = state.editPosition === position;
  return result;
};`;

const V41B_KINDS = ["placeholder", "formulaError", "conversion", "lookAlike", "dateStyle", "duplicateRows", "suspectedTotal"];

function v41bCards(scope) {
  scope.evaluate(V41B_PRELUDE);
  const kinds = JSON.parse(scope.evaluate("JSON.stringify(buildCheckupSummary().kinds.map((item) => item.kind))")).filter((kind) => V41B_KINDS.includes(kind));
  return kinds.flatMap((kind) => ["default", "all"].map((mode) => JSON.parse(scope.evaluate(`JSON.stringify(__v41bCard(${JSON.stringify(kind)}, ${JSON.stringify(mode)}))`))));
}

const v41bRule = (scope, rule) => JSON.parse(scope.evaluate(`JSON.stringify(computeRuleStep(${JSON.stringify(rule)}))`));
const v41bCsv = (rows) => rows.map((row) => row.map((value) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)).join(",")).join("\n") + "\n";
const v41bIds = (n) => Array.from({ length: n }, (_, i) => `R${String(i + 1).padStart(3, "0")}`);

test("v4.1.0 ②b (spec 6.1): rules.js loads after edits.js; a step carries the source and rule it is given, typed and null by default", async () => {
  const { APP_SCRIPT_FILES } = require("./test-context.cjs");
  // kept.js between them.
  assert.deepEqual(APP_SCRIPT_FILES.slice(APP_SCRIPT_FILES.indexOf("edits.js") + 1, APP_SCRIPT_FILES.indexOf("edits.js") + 3), ["kept.js", "rules.js"]);
  const scope = createScriptContext();
  v400Commit(scope, ["a", "b"], [{ a: "x", b: "1" }, { a: "y", b: "2" }, { a: "x", b: "3" }]);
  const typed = v400Json(scope, 'applyTableStep({ kind: "cells", cells: [{ index: 0, field: "a", value: "z" }] })');
  assert.deepEqual([typed.source, typed.rule], ["typed", null]);
  const rule = { v: 1, kind: "replace", fields: ["a"], find: "x", with: "w", whole: true, matchCase: true };
  scope.evaluate(`globalThis.__rule = ${JSON.stringify(rule)}`);
  const step = v400Json(scope, 'applyTableStep(buildRuleStepInput("replace", __rule))');
  assert.deepEqual([step.source, step.rule, step.cells.map((cell) => [cell.index, cell.after])], ["replace", rule, [[2, "w"]]]);
  // The step keeps a copy: changing the rule given afterwards changes nothing kept.
  scope.evaluate('__rule.find = "q"; state.editSteps[1].rule.find');
  assert.equal(scope.evaluate("state.editSteps[1].rule.find"), "x");
  const paste = v400Json(scope, 'applyTableStep({ kind: "cells", source: "paste", cells: [{ index: 1, field: "b", value: "9" }] })');
  assert.deepEqual([paste.source, paste.rule], ["paste", null]);
});

test("v4.1.0 ②b (spec 6.1): applyTableStep() refuses a rule that is not plain JSON, has a key too many, a kind it does not know, a removed or unknown column, or the wrong source or step kind; nothing changes", () => {
  const scope = createScriptContext();
  v400Commit(scope, ["a", "b"], [{ a: "N/A", b: "1" }, { a: "y", b: "2" }, { a: "N/A", b: "1" }]);
  scope.evaluate('applyTableStep({ kind: "dropField", field: "b" })');
  const good = { v: 1, kind: "placeholder", field: "a", keys: [{ key: "N/A", to: "" }] };
  const cells = [{ index: 0, field: "a", value: "" }];
  const bad = [
    ["typed with a rule", { kind: "cells", source: "typed", rule: good, cells }],
    ["paste with a rule", { kind: "cells", source: "paste", rule: good, cells }],
    ["an unknown source", { kind: "cells", source: "robot", rule: null, cells }],
    ["batch without a rule", { kind: "cells", source: "batch", rule: null, cells }],
    ["a key too many", { kind: "cells", source: "batch", rule: { ...good, extra: 1 }, cells }],
    ["a key missing", { kind: "cells", source: "batch", rule: { v: 1, kind: "placeholder", field: "a" }, cells }],
    ["an unknown kind", { kind: "cells", source: "batch", rule: { v: 1, kind: "shout", field: "a" }, cells }],
    ["another version", { kind: "cells", source: "batch", rule: { ...good, v: 2 }, cells }],
    ["a removed column", { kind: "cells", source: "batch", rule: { ...good, field: "b" }, cells }],
    ["an unknown column", { kind: "cells", source: "batch", rule: { ...good, field: "c" }, cells }],
    ["not a placeholder key", { kind: "cells", source: "batch", rule: { ...good, keys: [{ key: "x", to: "" }] }, cells }],
    ["a kind of another source", { kind: "cells", source: "fill", rule: good, cells }],
    ["a deleting rule on cells", { kind: "cells", source: "batch", rule: { v: 1, kind: "deleteRepeated" }, cells }],
    ["a cells rule on deleteRows", { kind: "deleteRows", source: "batch", rule: good, rows: [2] }],
    ["a list of both", { kind: "cells", source: "batch", rule: { v: 1, kind: "list", rules: [good, { v: 1, kind: "deleteTotals" }] }, cells }],
    ["a list in a list", { kind: "cells", source: "batch", rule: { v: 1, kind: "list", rules: [{ v: 1, kind: "list", rules: [good] }] }, cells }],
    ["an empty list", { kind: "cells", source: "batch", rule: { v: 1, kind: "list", rules: [] }, cells }],
    ["replace finding nothing", { kind: "cells", source: "replace", rule: { v: 1, kind: "replace", fields: null, find: "", with: "", whole: false, matchCase: false }, cells }],
    ["replace on a removed column", { kind: "cells", source: "replace", rule: { v: 1, kind: "replace", fields: ["b"], find: "y", with: "", whole: false, matchCase: false }, cells }],
    ["fill a removed column", { kind: "cells", source: "fill", rule: { v: 1, kind: "fillDown", field: "b" }, cells }]
  ];
  // Made in the page's own realm (JSON.parse there): an object of the test's realm is no plain JSON there,
  // and would be refused for that alone. The same input with the good rule passes the check.
  const inPage = (value) => `JSON.parse(${JSON.stringify(JSON.stringify(value))})`;
  assert.equal(scope.evaluate(`validateStepRule(${inPage({ kind: "cells", source: "batch", rule: good, cells })})`), true, "the good rule passes");
  for (const [name, input] of bad) {
    assert.equal(scope.evaluate(`validateStepRule(${inPage(input)})`), false, name);
    assert.equal(scope.evaluate(`applyTableStep(${inPage(input)})`), false, name);
  }
  // Not plain JSON: undefined in an object, a date, a function, NaN, an object of another kind.
  for (const expression of ['({ ...__good, keys: [{ key: "N/A", to: undefined }] })', "({ ...__good, to: new Date(0) })", "({ ...__good, keys: [{ key: \"N/A\", to: () => \"\" }] })", "({ v: NaN, kind: \"placeholder\", field: \"a\", keys: [] })", "Object.assign(Object.create({ x: 1 }), __good)"]) {
    scope.evaluate(`globalThis.__good = ${inPage(good)}`);
    assert.equal(scope.evaluate(`applyTableStep({ kind: "cells", source: "batch", rule: ${expression}, cells: ${JSON.stringify(cells)} })`), false, expression);
  }
  assert.deepEqual(v400Json(scope, "[state.editSteps.length, state.editPosition, [...state.cellEdits.keys()]]"), [1, 1, []]);
  scope.evaluate(`globalThis.__good = ${inPage(good)}`);
  assert.equal(scope.evaluate("Boolean(applyTableStep(buildRuleStepInput('batch', __good)))"), true);
  assert.deepEqual(v400Json(scope, "state.editSteps[1].cells.map((cell) => cell.index)"), [0, 2]);
});

test("v4.1.0 ②b (spec 6.1): each kind worked out on the table as shown: deleted rows left, rows left out changed, the cells and rows it gives", () => {
  const scope = createScriptContext();
  const fields = ["名", "数", "日", "备"];
  const rows = [
    { 名: "SKU-001", 数: "N/A", 日: "2025/03/05", 备: "a" },
    { 名: "sku-001 ", 数: "约300", 日: "2025-3-6", 备: "" },
    { 名: "SKU-001", 数: "", 日: "2025/03/07", 备: "" },
    { 名: "ＳＫＵ-001", 数: "n/a", 日: "2025/03/08 10:30", 备: "b" },
    { 名: String.fromCharCode(0x200b), 数: "12", 日: "2025/03/09", 备: "" },
    { 名: "SKU-001", 数: "N/A", 日: "2025-03-10", 备: "a" },
    { 名: "SKU-001", 数: "N/A", 日: "2025-03-10", 备: "a" }
  ];
  v400Commit(scope, fields, rows, { formulaErrors: [null, null, { 备: "#DIV/0!" }, null, null, null, null] });
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [6] })');
  const cells = (rule) => v41bRule(scope, rule).cells.map((cell) => [cell.index, cell.field, cell.value]);
  assert.deepEqual(cells({ v: 1, kind: "placeholder", field: "数", keys: [{ key: "N/A", to: "" }] }), [[0, "数", ""], [5, "数", ""]], "n/a is a key of its own; row 7 is deleted");
  assert.deepEqual(cells({ v: 1, kind: "placeholder", field: "数", keys: [{ key: "N/A", to: "-" }, { key: "n/a", to: "" }] }), [[0, "数", "-"], [3, "数", ""], [5, "数", "-"]]);
  assert.deepEqual(cells({ v: 1, kind: "formulaError", field: "备", errors: [{ error: "#DIV/0!", to: "" }] }), [[2, "备", ""]], "the error cell's text is '' already: still a change");
  assert.deepEqual(cells({ v: 1, kind: "mapValues", field: "数", pairs: [["约300", "300"]] }), [[1, "数", "300"]]);
  assert.deepEqual(cells({ v: 1, kind: "writings", field: "名", trim: true, invisible: true, pairs: [["sku-001", "SKU-001"], ["ＳＫＵ-001", "SKU-001"]] }), [[1, "名", "SKU-001"], [3, "名", "SKU-001"], [4, "名", ""]]);
  assert.deepEqual(cells({ v: 1, kind: "writings", field: "名", trim: false, invisible: false, pairs: [["sku-001", "SKU-001"]] }), [[1, "名", "SKU-001"]], "a pair matches the trimmed cell");
  assert.deepEqual(cells({ v: 1, kind: "dates", field: "日", from: ["ymdDash"], to: "ymdSlash", pad: true, dropTime: false }), [[1, "日", "2025/03/06"], [5, "日", "2025/03/10"]]);
  assert.deepEqual(cells({ v: 1, kind: "dates", field: "日", from: ["ymdSlash"], to: "ymdDash", pad: false, dropTime: true }), [[0, "日", "2025-3-5"], [2, "日", "2025-3-7"], [3, "日", "2025-3-8"], [4, "日", "2025-3-9"]]);
  assert.deepEqual(cells({ v: 1, kind: "dates", field: "日", from: ["ymdSlash"], to: "iso", pad: false, dropTime: false }), [[0, "日", "2025-03-05"], [2, "日", "2025-03-07"], [4, "日", "2025-03-09"]], "iso pads; a time stays");
  assert.deepEqual(cells({ v: 1, kind: "dates", field: "日", from: ["ymdSlash"], to: "chinese", pad: true, dropTime: false }).slice(0, 1), [[0, "日", "2025年03月05日"]]);
  assert.deepEqual(v41bRule(scope, { v: 1, kind: "deleteRepeated" }).rows, [], "row 7 repeated row 6, but it is deleted");
  scope.evaluate('applyTableStep({ kind: "restoreRows", rows: [6] })');
  assert.deepEqual(v41bRule(scope, { v: 1, kind: "deleteRepeated" }).rows, [6]);
  assert.deepEqual(cells({ v: 1, kind: "replace", fields: null, find: "sku", with: "X", whole: false, matchCase: false }), [[0, "名", "X-001"], [1, "名", "X-001 "], [2, "名", "X-001"], [5, "名", "X-001"], [6, "名", "X-001"]], "no full-width folding");
  assert.deepEqual(cells({ v: 1, kind: "replace", fields: ["名"], find: "SKU-001", with: "", whole: true, matchCase: true }), [[0, "名", ""], [2, "名", ""], [5, "名", ""], [6, "名", ""]]);
  assert.deepEqual(cells({ v: 1, kind: "fillDown", field: "备" }), [[1, "备", "a"], [4, "备", "b"]], "the formula error cell (row 3) is no blank and no cell above");
  const list = v41bRule(scope, { v: 1, kind: "list", rules: [{ v: 1, kind: "placeholder", field: "数", keys: [{ key: "N/A", to: "-" }] }, { v: 1, kind: "mapValues", field: "数", pairs: [["N/A", "0"], ["约300", "300"]] }] });
  assert.deepEqual(list.cells.map((cell) => [cell.index, cell.value]), [[0, "-"], [1, "300"], [5, "-"], [6, "-"]], "a cell an earlier rule changes is left to it (table order)");
  // Nothing in state changed by working the rules out.
  assert.deepEqual(v400Json(scope, "[state.editSteps.length, state.cellEdits.size, state.deletedRows.size]"), [2, 0, 0]);
});

test("v4.1.0 ②b (spec 6.1, R20): 查找替换 writes the replacement as it is: $&, $1 and $$ are text; without 区分大小写 it compares by toLowerCase()", () => {
  const scope = createScriptContext();
  v400Commit(scope, ["a"], [{ a: "a$&b" }, { a: "AaA" }, { a: "xyz" }]);
  const cells = (rule) => v41bRule(scope, { v: 1, kind: "replace", fields: ["a"], whole: false, matchCase: false, ...rule }).cells.map((cell) => cell.value);
  assert.deepEqual(cells({ find: "a", with: "$&$1$$" }), ["$&$1$$$&b", "$&$1$$$&$1$$$&$1$$"]);
  assert.deepEqual(cells({ find: "$&", with: "[$`]" }), ["a[$`]b"]);
  assert.deepEqual(cells({ find: "a", with: "-", matchCase: true }), ["-$&b", "A-A"]);
  assert.deepEqual(cells({ find: "a", with: "$&$1$$", matchCase: true }), ["$&$1$$$&b", "A$&$1$$A"], "with 区分大小写 too");
  assert.deepEqual(cells({ find: "$&", with: "[$`$']", matchCase: true }), ["a[$`$']b"]);
  assert.deepEqual(cells({ find: "AA", with: "." }), [".A"], "pieces do not overlap, left to right");
});

test("v4.1.0 ②b (spec 5, R19): 空格用上面一格填上 skips the deleted rows and the formula error cells, leaves the blanks before the first value, and fills rows left out", () => {
  const scope = createScriptContext();
  v400Commit(scope, ["部门", "x"], [
    { 部门: "", x: "1" }, { 部门: " ", x: "2" }, { 部门: "销售 ", x: "3" }, { 部门: "", x: "4" },
    { 部门: "技术", x: "5" }, { 部门: "", x: "6" }, { 部门: "", x: "7" }, { 部门: "", x: "8" }, { 部门: "N/A", x: "9" }, { 部门: "", x: "10" }
  ], { formulaErrors: [null, null, null, null, null, null, { 部门: "#REF!" }, null, null, null] });
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [4] })');
  const fill = () => v41bRule(scope, { v: 1, kind: "fillDown", field: "部门" }).cells.map((cell) => [cell.index, cell.value]);
  // Row 5 (技术) is deleted: no cell above; row 7 is an error, neither filled nor the cell above row 8 (the
  // search goes on up); N/A is a value (no blank), the cell above row 10.
  assert.deepEqual(fill(), [[3, "销售 "], [5, "销售 "], [7, "销售 "], [9, "N/A"]]);
  scope.evaluate('applyTableStep({ kind: "restoreRows", rows: [4] })');
  assert.deepEqual(fill(), [[3, "销售 "], [5, "技术"], [7, "技术"], [9, "N/A"]]);
  // An error cell changed by hand is an ordinary cell again.
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 6, field: "部门", value: "" }] })');
  assert.deepEqual(fill(), [[3, "销售 "], [5, "技术"], [6, "技术"], [7, "技术"], [9, "N/A"]]);
  assert.deepEqual(v41bRule(scope, { v: 1, kind: "fillDown", field: "x" }).cells, []);
});

test("v4.1.0 ②b (spec 2.5, R18): 统一写法 is buildStandardizeRule()'s one-cell rule over the rows not deleted", async () => {
  const text = "日期,金额,门店\n2025/03/05,\"1,200\",东城 \n2025-03-06,300元,N/A\n2025/3/7 10:30,40,西城\n2025-03-08,50,N/A\n";
  const scope = await importCsvFile(text, "s.csv");
  const fields = (rule) => v41bRule(scope, { v: 1, kind: "standardize", fields: null, ...rule }).cells.map((cell) => [cell.index, cell.field, cell.value]);
  const plain = fields({});
  assert.deepEqual(plain.filter((cell) => cell[1] === "门店"), [[0, "门店", "东城"]]);
  assert.ok(plain.some((cell) => cell[1] === "日期" && cell[2] === "2025-03-05"));
  assert.ok(!plain.some((cell) => cell[0] === 2 && cell[1] === "日期"), "a time is kept");
  assert.deepEqual(fields({ fields: ["门店"] }), [[0, "门店", "东城"]]);
  // Every cell it changes, one by one; the two N/A stay as written.
  const exported = [[0, "日期", "2025-03-05"], [0, "金额", "1200"], [0, "门店", "东城"], [1, "金额", "300"]];
  const mine = fields({}).sort((a, b) => a[0] - b[0] || ["日期", "金额", "门店"].indexOf(a[1]) - ["日期", "金额", "门店"].indexOf(b[1]));
  assert.deepEqual(mine, exported);
  // A key a rule does not have (cleared) makes it no rule.
  assert.deepEqual(v400Json(scope, '[{}, { cleared: [] }, { cleared: [["门店", ["N/A"]]] }].map((more) => isValidSingleRule({ v: 1, kind: "standardize", fields: null, ...more }))'), [true, false, false]);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [0] })');
  assert.ok(!fields({}).some((cell) => cell[0] === 0), "a deleted row is left");
});

test("v4.1.0 ②b (spec 4): the clipboard of Excel or WPS: tabs and line breaks, quoted cells, one line break at the end taken off; pasted from a cell, columns cut at the table, rows past its end to add, removed columns skipped, deleted rows filled", () => {
  const scope = createScriptContext();
  const grid = (text) => v400Json(scope, `parseClipboardGrid(${JSON.stringify(text)})`);
  assert.deepEqual(grid("a\tb\r\nc\td\r\n"), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(grid("a\tb\nc\td\n"), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(grid("a\n\n"), [["a"], [""]], "only one line break is taken off");
  assert.deepEqual(grid("\"x\ty\"\t\"line\nbreak\"\t\"say \"\"hi\"\"\"\r\n"), [["x\ty", "line\nbreak", "say \"hi\""]]);
  assert.deepEqual(grid("\"ab\"c\td"), [["\"ab\"c", "d"]], "a quote not closing the cell is text");
  assert.deepEqual(grid("5\" pipe\tx"), [["5\" pipe", "x"]]);
  assert.deepEqual(grid("\t\n\t"), [["", ""], ["", ""]]);
  assert.deepEqual(grid(""), []);
  assert.deepEqual(grid("one"), [["one"]]);
  v400Commit(scope, ["a", "b", "c"], [{ a: "1", b: "2", c: "3" }, { a: "4", b: "5", c: "6" }, { a: "7", b: "8", c: "9" }]);
  scope.evaluate('applyTableStep({ kind: "dropField", field: "b" }); applyTableStep({ kind: "deleteRows", rows: [2] })');
  const paste = v400Json(scope, 'buildPasteCells(1, "a", parseClipboardGrid("x\\ty\\tz\\tw\\nu\\tv\\tq\\tr\\ns\\tt\\tp\\to\\n"))');
  assert.deepEqual(paste, { cells: [{ index: 1, field: "a", value: "x" }, { index: 1, field: "c", value: "z" }, { index: 2, field: "a", value: "u" }, { index: 2, field: "c", value: "q" }, { index: 3, field: "a", value: "s" }, { index: 3, field: "c", value: "p" }], rows: 3, columns: 3, added: 1, cutColumns: 1, skipped: 3 });
  put(scope.context, "__paste", paste.cells);
  const step = v400Json(scope, 'applyTableStep({ kind: "addRows", count: 1, source: "paste", cells: __paste })');
  assert.deepEqual([step.source, step.rule, step.rows, step.cells.length, scope.evaluate("getCurrentTable().rows[2].a"), scope.evaluate("getCurrentTable().rows[3].a")], ["paste", null, [3], 6, "u", "s"]);
});

test("v4.1.0 ②b (spec 6.2): every card of every fixture, its panel's defaults and every row ticked: the rule worked again is the step; the card's cells were changed or explained; what is left is explained", async () => {
  const scopes = await importEveryCheckupFile();
  assert.equal(scopes.length, 25);
  const seen = new Set();
  let runs = 0;
  for (const [name, scope] of scopes) {
    for (const result of v41bCards(scope)) {
      runs += 1;
      seen.add(result.kind);
      const where = `${name} ${result.kind} ${result.mode}`;
      assert.equal(result.panel, undefined, where);
      assert.deepEqual(result.notCovered, [], `${where}: card cells neither changed nor explained`);
      if (result.rule === null) continue;
      assert.deepEqual([result.consistent, result.roundTrip, result.stepped, result.source, result.sameRule, result.back], [true, true, true, "batch", true, true], where);
      assert.equal(result.count, result.panelCount, `${where}: the panel's figure is what the step changes`);
      assert.deepEqual(result.unexplained, [], `${where}: what is left of the card is explained`);
    }
  }
  assert.deepEqual([...seen].sort(), [...V41B_KINDS].sort(), "every kind ran");
  assert.ok(runs >= 60, String(runs));
});

test("v4.1.0 ②b (spec 2.2): the cases of the review (c01–c05, c07–c10) as the spec says", async () => {
  const one = async (name, rows, kind, choose = () => ({})) => {
    const scope = await importCsvFile(v41bCsv(rows), name);
    scope.evaluate(V41B_PRELUDE);
    const panel = v400Json(scope, `buildBatchPanel(${JSON.stringify(kind)})`);
    return { scope, panel, kind, rule: (choices) => v400Json(scope, `buildBatchRule(buildBatchPanel(${JSON.stringify(kind)}), ${JSON.stringify(choices || {})})`) };
  };
  const apply = (scope, kind, choices = {}) => v400Json(scope, `(() => { const panel = buildBatchPanel(${JSON.stringify(kind)}); const step = applyTableStep(buildRuleStepInput("batch", buildBatchRule(panel, ${JSON.stringify(choices)}))); if (state.recheckPending) recheckPendingChanges(); const card = buildCheckupSummary().kinds.find((item) => item.kind === ${JSON.stringify(kind)}); return { cells: step.cells.map((cell) => [getSourceRowNumber(getCurrentTable().rows[cell.index]), cell.after]), left: card ? card.cells.length : 0 }; })()`);
  // c01: a tie: SKU-001 ×3 and sku-001 ×3; the panel says the tie, offers both, the first to appear by default; 3 cells change.
  {
    const products = ["SKU-001", "sku-001", "SKU-001", "sku-001", "SKU-001", "sku-001", "笔", "本", "笔", "本", "尺", "胶", "笔", "本"];
    const { scope, panel } = await one("c01-tie.csv", [["编号", "产品", "数量"], ...v41bIds(14).map((id, i) => [id, products[i], String(i + 1)])], "lookAlike");
    const group = panel.rows.find((row) => row.type === "group");
    assert.deepEqual([group.options, group.to, group.note, group.count], [["SKU-001", "sku-001"], "SKU-001", "tie", 3]);
    // The tie is said on its row, for the writing chosen (how many are written so already), not over the panel.
    assert.deepEqual([group.tied, panel.notes], [["SKU-001", "sku-001"], []]);
    assert.deepEqual(v400Json(scope, '["SKU-001", "sku-001"].map((text) => countWritingCells("产品", text))'), [3, 3]);
    assert.deepEqual(apply(scope, "lookAlike"), { cells: [[3, "SKU-001"], [5, "SKU-001"], [7, "SKU-001"]], left: 0 });
    scope.evaluate("undoTableStep()");
    assert.deepEqual(apply(scope, "lookAlike", { [group.id]: { to: "sku-001" } }).cells, [[2, "sku-001"], [4, "sku-001"], [6, "sku-001"]]);
  }
  // c02: cells of nothing but invisible characters are a row of their own and become blank; the trailing space
  // goes; 3 cells, and the card is gone. A cell of a byte order mark alone is blank already (isMissing()).
  {
    const notes = ["加急", "\u200b", "普通", "\u200b\u200b", "加急", "\ufeff", "普通 ", "加急", "普通", "加急", "普通", "加急"];
    const { scope, panel } = await one("c02-invisible.csv", [["编号", "备注", "数量"], ...v41bIds(12).map((id, i) => [id, notes[i], String(i + 2)])], "lookAlike");
    assert.deepEqual(panel.rows.map((row) => [row.type, row.count, row.checked]), [["invisible", 2, true], ["trim", 1, true]]);
    assert.deepEqual(apply(scope, "lookAlike"), { cells: [[3, ""], [5, ""], [8, "普通"]], left: 0 });
  }
  // c03: zero padding as most of the main writing's cells (its first sample is not padded).
  {
    const dates = ["2025/3/5", "2025/03/06", "2025/03/07", "2025/03/08", "2025/03/09", "2025/03/10", "2025/03/11", "2025/03/12", "2025/03/13", "2025/03/14", "2025-3-15", "2025-3-16", "2025-03-17", "2025/03/18"];
    const { scope, panel } = await one("c03-datepad.csv", [["编号", "日期", "金额"], ...v41bIds(14).map((id, i) => [id, dates[i], String(100 + i)])], "dateStyle");
    assert.deepEqual(panel.rows.map((row) => [row.type, row.style, row.to, row.pad, row.count, row.checked]), [["style", "ymdDash", "ymdSlash", true, 3, true]]);
    assert.deepEqual(apply(scope, "dateStyle"), { cells: [[12, "2025/03/15"], [13, "2025/03/16"], [14, "2025/03/17"]], left: 0 });
  }
  // c04: dates with a time are a row of their own, not ticked; ticked, the time goes.
  {
    const dates = ["2025-03-01", "2025-03-02", "2025-03-03", "2025-03-04", "2025-03-05", "2025-03-06", "2025-03-07", "2025-03-08", "2025-03-09", "2025/03/10 10:30", "2025/03/11", "2025/03/12 08:00", "2025/03/13", "2025-03-14"];
    const { scope, panel } = await one("c04-datetime.csv", [["编号", "日期", "金额"], ...v41bIds(14).map((id, i) => [id, dates[i], String(100 + i)])], "dateStyle");
    assert.deepEqual(panel.rows.map((row) => [row.type, row.count, row.checked, row.note]), [["style", 2, true, ""], ["time", 2, false, "time"]]);
    assert.deepEqual(apply(scope, "dateStyle"), { cells: [[12, "2025-03-11"], [14, "2025-03-13"]], left: 2 });
    scope.evaluate("undoTableStep()");
    const time = panel.rows.find((row) => row.type === "time");
    assert.deepEqual(apply(scope, "dateStyle", { [time.id]: { checked: true } }), { cells: [[11, "2025-03-10"], [12, "2025-03-11"], [13, "2025-03-12"], [14, "2025-03-13"]], left: 0 });
  }
  // c05 and c07: the main writing (日/月/年) cannot be written: every date of the column becomes YYYY-MM-DD, read in the column's order.
  for (const [name, dates, ymd] of [
    ["c05-dmy-main.csv", ["05/03/2025", "06/03/2025", "25/03/2025", "07/03/2025", "08/03/2025", "09/03/2025", "10/03/2025", "11/03/2025", "12/03/2025", "2025-03-13", "2025-03-14", "2025-03-15", "13/03/2025", "14/03/2025"], 11],
    ["c07-d4.csv", ["03/04/2025", "04/04/2025", "25/04/2025", "05/04/2025", "06/04/2025", "07/04/2025", "08/04/2025", "09/04/2025", "10/04/2025", "11/04/2025", "2025-04-12", "2025-04-13", "12/04/2025", "01/04/2025"], 12]
  ]) {
    const { scope, panel } = await one(name, [["编号", "日期", "金额"], ...v41bIds(14).map((id, i) => [id, dates[i], String(100 + i)])], "dateStyle");
    assert.deepEqual(panel.notes.map((note) => [note.code, note.mainKey]), [["allIso", "dmy"]], name);
    assert.deepEqual(panel.rows.map((row) => [row.type, row.from.includes("dmy"), row.to, row.count]), [["allDates", true, "iso", ymd]], name);
    const result = apply(scope, "dateStyle");
    assert.equal(result.cells.length, ymd, name);
    assert.ok(result.cells.every(([line, after]) => after === `2025-${dates[line - 2].slice(3, 5)}-${dates[line - 2].slice(0, 2)}`), name);
    assert.equal(result.left, 0, name);
  }
  // c08: both tiers listed; the second (-) not ticked, with its note; one already treated as blank listed, not ticked.
  {
    const amounts = ["120", "N/A", "130", "-", "140", "N/A", "-", "150", "160", "-", "170", "180", "190", "200"];
    const { scope, panel } = await one("c08-placeholder-tiers.csv", [["编号", "金额", "门店"], ...v41bIds(14).map((id, i) => [id, amounts[i], i % 2 ? "西城" : "东城"])], "placeholder");
    assert.deepEqual(panel.rows.map((row) => [row.key, row.tier, row.count, row.checked, row.note]), [["N/A", "common", 2, true, ""], ["-", "maybe", 3, false, "maybe"]]);
    assert.deepEqual(apply(scope, "placeholder"), { cells: [[3, ""], [7, ""]], left: 0 });
  }
  // c09: one text with a number suggests that number, not ticked; ticked, every such cell takes it.
  {
    const amounts = ["120", "约300", "130", "140", "约300", "150", "approx 300", "160", "170", "175", "180", "190", "200", "210", "220", "230", "240", "250", "260", "270"];
    const { scope, panel } = await one("c09-conversion-repeat.csv", [["编号", "金额", "门店"], ...v41bIds(20).map((id, i) => [id, amounts[i], "东城"])], "conversion");
    assert.deepEqual(panel.rows.map((row) => [row.text, row.count, row.to, row.checked, row.note]), [["约300", 2, "300", false, "oneNumber"], ["approx 300", 1, "300", false, "oneNumber"]]);
    const all = Object.fromEntries(panel.rows.map((row) => [row.id, { checked: true }]));
    assert.deepEqual(apply(scope, "conversion", all), { cells: [[3, "300"], [6, "300"], [8, "300"]], left: 0 });
  }
  // c10: an Excel date column with a number cell and a boolean cell; a number column with a boolean.
  {
    const wb = XLSX.utils.book_new();
    const aoa = [["编号", "日期", "金额"]];
    for (let i = 0; i < 14; i += 1) aoa.push([`R${i + 1}`, new Date(Date.UTC(2025, 2, i + 1)), 100 + i]);
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
    for (let r = 1; r <= 14; r += 1) ws[`B${r + 1}`].z = "yyyy-mm-dd";
    ws.B11 = { t: "n", v: 12345.5 };
    ws.B12 = { t: "b", v: true };
    ws.C5 = { t: "b", v: false };
    XLSX.utils.book_append_sheet(wb, ws, "非文字");
    const scope = await importWorkbookFile(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), "c10.xlsx");
    scope.evaluate(V41B_PRELUDE);
    const panel = v400Json(scope, 'buildBatchPanel("conversion")');
    assert.deepEqual(panel.rows.map((row) => [row.field, row.count, row.checked]), [["金额", 1, false], ["日期", 1, false], ["日期", 1, false]]);
    const all = Object.fromEntries(panel.rows.map((row) => [row.id, { checked: true }]));
    assert.deepEqual(apply(scope, "conversion", all).left, 0);
    assert.deepEqual(v400Json(scope, "state.editSteps[0].cells.map((cell) => [cell.index, cell.field, cell.after])"), [[3, "金额", ""], [9, "日期", ""], [10, "日期", ""]]);
  }
});

test("v4.1.0 ②b (U2): a batch step changes the rows left out too, so the repeated row left out stays repeated (messy.csv row 153); the deletes take the rows left out", async () => {
  const scope = await importCheckupFixture("messy.csv");
  scope.evaluate(V41B_PRELUDE);
  scope.evaluate('__leaveOut(listRepeatedRowIndexes())');
  const left = v400Json(scope, "state.keptTotals.map((index) => getSourceRowNumber(state.rows[index]))");
  assert.ok(left.includes(153), JSON.stringify(left));
  const result = v400Json(scope, '__v41bCard("lookAlike", "default")');
  assert.deepEqual([result.consistent, result.unexplained, result.notCovered], [true, [], []]);
  const step = v400Json(scope, '(() => { const step = applyTableStep(buildRuleStepInput("batch", buildBatchRule(buildBatchPanel("lookAlike")))); return step.cells.map((cell) => getSourceRowNumber(state.rows[cell.index])); })()');
  assert.ok(step.includes(153), "the row left out is changed with its group's first row");
  assert.deepEqual(v400Json(scope, "listRepeatedRowIndexes().map((index) => getSourceRowNumber(state.rows[index]))"), left, "still repeated");
  assert.equal(v400Json(scope, 'buildCheckupSummary().kinds.some((item) => item.kind === "lookAlike")'), false);
  scope.evaluate("undoTableStep()");
  // The deletes: every repeated row past its group's first, every matching total, those left out included.
  const orders = await sampleWithRowsOut({ duplicates: false });
  const kept = v400Json(orders, "state.keptTotals");
  assert.ok(kept.length > 0);
  const repeated = v400Json(orders, 'computeRuleStep({ v: 1, kind: "deleteRepeated" }).rows');
  const totals = v400Json(orders, 'computeRuleStep({ v: 1, kind: "deleteTotals" }).rows');
  assert.deepEqual(repeated, v400Json(orders, "listRepeatedRowIndexes()"));
  assert.deepEqual(totals, v400Json(orders, "state.suspectedTotals.map((item) => item.index)").sort((a, b) => a - b));
  assert.ok(repeated.length > 0 && kept.every((index) => totals.includes(index)));
  const step2 = v400Json(orders, 'applyTableStep(buildRuleStepInput("batch", { v: 1, kind: "list", rules: [{ v: 1, kind: "deleteRepeated" }, { v: 1, kind: "deleteTotals" }] }))');
  assert.deepEqual([step2.kind, step2.source, step2.rows], ["deleteRows", "batch", [...new Set([...repeated, ...totals])].sort((a, b) => a - b)]);
  assert.deepEqual(v400Json(orders, "state.keptTotals"), []);
  // Undone, the total the user kept is kept again.
  orders.evaluate("undoTableStep()");
  assert.deepEqual(v400Json(orders, "state.keptTotals"), kept);
});

test("v4.1.0 ②b (R16): while changes wait, a rule works on the table as shown (the waiting changes in it); after 重新体检 the panel is the checked table's", async () => {
  const scope = await importCsvFile(v41bCsv([["名", "数"], ["a", "N/A"], ["b", "N/A"], ["c", "1"], ["d", "2"]]), "w.csv");
  scope.evaluate("globalThis.__batch = true; shouldBatchEdits = () => globalThis.__batch");
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "数", value: "N/A" }] })');
  assert.equal(scope.evaluate("Boolean(state.recheckPending)"), true);
  assert.deepEqual(v41bRule(scope, { v: 1, kind: "placeholder", field: "数", keys: [{ key: "N/A", to: "" }] }).cells.map((cell) => cell.index), [0, 1, 2]);
  scope.evaluate("recheckPendingChanges()");
  assert.deepEqual(v400Json(scope, 'buildBatchPanel("placeholder").rows.map((row) => [row.key, row.count])'), [["N/A", 3]]);
});

test("v4.1.0 ②b (spec 2.2, R12): a style whose cells all have a time keeps its row (0 cells); the time row takes the time off the styles ticked, its other cells stay as not ticked", async () => {
  const dates = ["2025-03-01", "2025-03-02", "2025-03-03", "2025-03-04", "2025-03-05", "2025-03-06", "2025-03-07", "2025-03-08", "2025-03-09", "2025-03-10", "2025/03/11 10:30", "2025.03.12", "2025/03/13 09:00", "2025.03.14", "2025.03.15 08:00"];
  const scope = await importCsvFile(v41bCsv([["编号", "日期", "金额"], ...v41bIds(15).map((id, i) => [id, dates[i], String(100 + i)])]), "timed.csv");
  scope.evaluate(V41B_PRELUDE);
  const panel = v400Json(scope, 'buildBatchPanel("dateStyle")');
  assert.deepEqual(panel.rows.map((row) => [row.type, row.style || null, row.count, row.checked, Boolean(row.timedOnly)]), [["style", "ymdDot", 2, true, false], ["style", "ymdSlash", 0, true, true], ["time", null, 3, false, false]]);
  assert.deepEqual(panel.rows[2].styles, ["ymdSlash", "ymdSlash", "ymdDot"], "the style of each of its cells");
  const run = (choices) => v400Json(scope, `(() => { const panel = buildBatchPanel("dateStyle"); const choices = ${JSON.stringify(choices)}; const count = countBatchChoice(panel, choices); const explained = listBatchExplained(panel, choices).map((cell) => getSourceRowNumber(state.rows[cell.index]) + ":" + cell.reason).sort(); const rule = buildBatchRule(panel, choices); const step = rule ? applyTableStep(buildRuleStepInput("batch", rule)) : null; const out = { count, explained, cells: step ? step.cells.map((cell) => [getSourceRowNumber(state.rows[cell.index]), cell.after]) : [], left: (buildCheckupSummary().kinds.find((item) => item.kind === "dateStyle") || { cells: [] }).cells.length }; if (step) undoTableStep(); return out; })()`);
  const [dot, slash, time] = panel.rows.map((row) => row.id);
  assert.deepEqual(run({}), { count: 2, explained: ["12:time", "14:time", "16:time"], cells: [[13, "2025-03-12"], [15, "2025-03-14"]], left: 3 });
  assert.deepEqual(run({ [time]: { checked: true } }), { count: 5, explained: [], cells: [[12, "2025-03-11"], [13, "2025-03-12"], [14, "2025-03-13"], [15, "2025-03-14"], [16, "2025-03-15"]], left: 0 });
  assert.deepEqual(run({ [dot]: { checked: false }, [time]: { checked: true } }), { count: 2, explained: ["13:unticked", "15:unticked", "16:unticked"], cells: [[12, "2025-03-11"], [14, "2025-03-13"]], left: 3 });
  assert.deepEqual(run({ [slash]: { checked: false }, [dot]: { checked: false }, [time]: { checked: true } }).cells, []);
  assert.deepEqual(v41bCards(scope).filter((result) => result.kind === "dateStyle").map((result) => [result.mode, result.consistent, result.count, result.panelCount, result.notCovered, result.unexplained]), [["default", true, 2, 2, [], []], ["all", true, 5, 5, [], []]]);
});

test("v4.1.0 ②b: the cells of a rule step are in table order (row, then column), whatever the rule's own order; undo selects the first", async () => {
  const scope = await importCsvFile(v41bCsv([["日期", "门店"], ["2025/03/05", "东城 "], ["2025-03-06", " 西城"], ["2025/3/7", "南城"]]), "order.csv");
  const order = (rule) => v400Json(scope, `computeRuleStep(${JSON.stringify(rule)}).cells.map((cell) => [cell.index, cell.field])`);
  assert.deepEqual(order({ v: 1, kind: "standardize", fields: null }), [[0, "日期"], [0, "门店"], [1, "门店"], [2, "日期"]]);
  assert.deepEqual(order({ v: 1, kind: "list", rules: [{ v: 1, kind: "replace", fields: ["门店"], find: "城", with: "x", whole: false, matchCase: true }, { v: 1, kind: "replace", fields: ["日期"], find: "2025", with: "y", whole: false, matchCase: true }] }),
    [[0, "日期"], [0, "门店"], [1, "日期"], [1, "门店"], [2, "日期"], [2, "门店"]]);
  const step = v400Json(scope, 'applyTableStep(buildRuleStepInput("standardize", { v: 1, kind: "standardize", fields: null }))');
  assert.deepEqual(step.cells.map((cell) => [cell.index, cell.field]), [[0, "日期"], [0, "门店"], [1, "门店"], [2, "日期"]]);
});

test("v4.1.0 ②b (spec 6.2, U2): a card's cells in a removed column are explained: the panel leaves the column out and they stay (③, appendix D 3: no card keeps one)", async () => {
  const scopes = await importEveryCheckupFile();
  const cellKinds = ["placeholder", "formulaError", "conversion", "lookAlike", "dateStyle"];
  let runs = 0;
  const dropped = [];
  for (const [name, scope] of scopes) {
    scope.evaluate(V41B_PRELUDE);
    const cards = JSON.parse(scope.evaluate("JSON.stringify(buildCheckupSummary().kinds.map((item) => [item.kind, item.cells.map((cell) => cell.field)]))"));
    for (const [kind, fields] of cards) {
      if (!cellKinds.includes(kind)) continue;
      const field = fields.find((value) => typeof value === "string");
      if (!field) continue;
      const position = scope.evaluate("state.editPosition");
      assert.ok(scope.evaluate(`Boolean(applyTableStep({ kind: "dropField", field: ${JSON.stringify(field)} }))`), `${name} ${kind}: drop ${field}`);
      if (scope.evaluate("Boolean(state.recheckPending)")) scope.evaluate("recheckPendingChanges()");
      const left = JSON.parse(scope.evaluate(`JSON.stringify((buildCheckupSummary().kinds.find((item) => item.kind === ${JSON.stringify(kind)}) || { cells: [] }).cells.filter((cell) => cell.field === ${JSON.stringify(field)}).length)`));
      // The card counts no cell of the removed column, so the panel has none to explain.
      if (left) dropped.push(`${name} ${kind}`);
      const reasons = JSON.parse(scope.evaluate(`JSON.stringify((() => { const panel = buildBatchPanel(${JSON.stringify(kind)}); return panel ? listBatchExplained(panel).filter((cell) => cell.field === ${JSON.stringify(field)}).map((cell) => cell.reason) : []; })())`));
      assert.deepEqual(reasons.filter((reason) => reason === "dropped"), [], `${name} ${kind}: nothing is said to be in a removed column`);
      for (const mode of ["default", "all"]) {
        const result = JSON.parse(scope.evaluate(`JSON.stringify(__v41bCard(${JSON.stringify(kind)}, ${JSON.stringify(mode)}))`));
        runs += 1;
        const where = `${name} ${kind} ${mode}, ${field} removed`;
        assert.deepEqual(result.notCovered, [], `${where}: card cells neither changed nor explained`);
        if (result.rule === null || result.panel === false) continue;
        assert.deepEqual([result.consistent, result.stepped, result.back], [true, true, true], where);
        assert.equal(result.count, result.panelCount, where);
        assert.deepEqual(result.unexplained, [], `${where}: what is left of the card is explained`);
      }
      assert.ok(scope.evaluate("undoTableStep()"), `${name} ${kind}: undo the drop`);
      if (scope.evaluate("Boolean(state.recheckPending)")) scope.evaluate("recheckPendingChanges()");
      assert.equal(scope.evaluate("state.editPosition"), position);
    }
  }
  // No card keeps a cell of a removed column (tried with the formula errors of
  // en-formula-errors.xlsx and 公式错误.xlsx).
  assert.deepEqual(dropped.sort(), [], "the cards that keep cells of a removed column");
  assert.ok(runs >= 20, String(runs));
});

test("v4.1.0 ②b (spec 4): one empty cell copied (a lone line break) pastes an empty cell; an empty clipboard pastes nothing", async () => {
  const scope = await importCsvFile(v41bCsv([["门店", "金额"], ["东城", "1"], ["西城", "2"]]), "empty-cell.csv");
  const grid = (text) => v400Json(scope, `parseClipboardGrid(${JSON.stringify(text)})`);
  assert.deepEqual(grid(""), []);
  assert.deepEqual(grid("\r\n"), [[""]]);
  assert.deepEqual(grid("\n"), [[""]]);
  assert.deepEqual(grid("\r"), [[""]]);
  assert.deepEqual(grid("a\r\n\r\n"), [["a"], [""]]);
  assert.deepEqual(grid("\t\r\n"), [["", ""]]);
  const cells = v400Json(scope, 'buildPasteCells(1, "门店", parseClipboardGrid("\\r\\n")).cells');
  assert.deepEqual(cells, [{ index: 1, field: "门店", value: "" }]);
  assert.deepEqual(v400Json(scope, 'buildPasteCells(1, "门店", parseClipboardGrid("")).cells'), []);
});

test("v4.1.0 ②b (spec 6.2): a tie of writings left unticked: every cell of both writings on the card is explained, none changed", async () => {
  const products = ["SKU-001", "sku-001", "SKU-001", "sku-001", "SKU-001", "sku-001", "笔", "本", "笔", "本", "尺", "胶", "笔", "本"];
  const scope = await importCsvFile(v41bCsv([["编号", "产品", "数量"], ...v41bIds(14).map((id, i) => [id, products[i], String(i + 1)])]), "tie-unticked.csv");
  const check = (choose) => v400Json(scope, `(() => {
    const key = (cell) => cell.index + "|" + cell.field;
    const panel = buildBatchPanel("lookAlike");
    const group = panel.rows.find((row) => row.type === "group");
    const choices = { [group.id]: ${JSON.stringify(choose)} };
    const card = buildCheckupSummary().kinds.find((item) => item.kind === "lookAlike").cells.map(key);
    const explained = listBatchExplained(panel, choices);
    const said = new Set(explained.map(key));
    const rule = buildBatchRule(panel, choices);
    const step = rule ? applyTableStep(buildRuleStepInput("batch", rule)) : null;
    const changed = new Set(step ? step.cells.map(key) : []);
    const after = (buildCheckupSummary().kinds.find((item) => item.kind === "lookAlike") || { cells: [] }).cells.map(key);
    if (step) undoTableStep();
    return { card: card.length, notCovered: card.filter((cell) => !changed.has(cell) && !said.has(cell)), unexplained: after.filter((cell) => !said.has(cell)), changed: changed.size, count: countBatchChoice(panel, choices), reasons: [...new Set(explained.filter((cell) => cell.field === "产品").map((cell) => cell.reason))].sort() };
  })()`);
  assert.deepEqual(check({ checked: false }), { card: 6, notCovered: [], unexplained: [], changed: 0, count: 0, reasons: ["tie"] }, "unticked");
  assert.deepEqual(check({ checked: false, to: "sku-001" }), { card: 6, notCovered: [], unexplained: [], changed: 0, count: 0, reasons: ["tie"] }, "unticked, the other writing chosen");
  assert.deepEqual(check({ checked: true, to: "sku-001" }), { card: 6, notCovered: [], unexplained: [], changed: 3, count: 3, reasons: ["already"] }, "ticked, the other writing");
});

test("v4.1.0 ②b (v4.0.0 behaviour kept): one cell given twice in a step keeps the first value; a first that changes nothing leaves room for the next", async () => {
  const scope = await importCsvFile(v41bCsv([["门店", "金额"], ["东城", "1"], ["西城", "2"], ["南城", "3"]]), "same-cell-twice.csv");
  const run = (cells) => v400Json(scope, `(() => {
    const step = applyTableStep({ kind: "cells", cells: ${JSON.stringify(cells)} });
    const out = { cells: step ? step.cells.map((cell) => [cell.index, cell.field, cell.before === undefined ? null : cell.before, cell.after === undefined ? null : cell.after]) : null, rows: state.rows.map((row) => row["金额"] + "/" + row["门店"]) };
    if (step) undoTableStep();
    return out;
  })()`);
  assert.deepEqual(run([{ index: 1, field: "金额", value: "9" }, { index: 0, field: "门店", value: "北城" }, { index: 1, field: "金额", value: "7" }]),
    { cells: [[1, "金额", null, "9"], [0, "门店", null, "北城"]], rows: ["1/北城", "9/西城", "3/南城"] }, "the first value kept, order as given");
  assert.deepEqual(run([{ index: 2, field: "金额", value: "3" }, { index: 2, field: "金额", value: "5" }, { index: 2, field: "金额", value: "6" }]),
    { cells: [[2, "金额", null, "5"]], rows: ["1/东城", "2/西城", "5/南城"] }, "a first that is no change does not hold the cell");
  assert.deepEqual(run([{ index: 0, field: "金额", value: "1" }, { index: 0, field: "金额", value: "1" }]), { cells: null, rows: ["1/东城", "2/西城", "3/南城"] }, "no change at all, no step");
});

test("v4.1.0 ②b (v4.0.0 behaviour kept): a step of several cells of one row gives the cell edits of one cell a step, undo and redo too; the copy the waiting changes kept is not touched", async () => {
  const rows = [["门店", "金额", "数量", "备注"], ["东城", "1", "5", "甲"], ["西城", "2", "6", "乙"], ["南城", "3", "7", "丙"]];
  const cells = [{ index: 1, field: "数量", value: "60" }, { index: 0, field: "备注", value: "子" }, { index: 1, field: "金额", value: "2" }, { index: 1, field: "备注", value: "乙乙" }, { index: 0, field: "金额", value: "10" }, { index: 1, field: "门店", value: "西" }];
  const edits = 'JSON.stringify([...state.cellEdits].sort((a, b) => a[0] - b[0]).map(([index, row]) => [index, Object.keys(row).sort().map((field) => [field, row[field]])]))';
  // One cell a step: the reference.
  const one = await importCsvFile(v41bCsv(rows), "row-copy.csv");
  one.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "金额", value: "20" }] })');
  const first = one.evaluate(edits);
  cells.forEach((cell) => one.evaluate(`applyTableStep({ kind: "cells", cells: [${JSON.stringify(cell)}] })`));
  const sequential = one.evaluate(edits);
  assert.equal(sequential, JSON.stringify([[0, [["备注", "子"], ["金额", "10"]]], [1, [["备注", "乙乙"], ["数量", "60"], ["门店", "西"]]]]));
  // The same cells as one step, while changes wait (the first change made before they wait).
  const all = await importCsvFile(v41bCsv(rows), "row-copy.csv");
  all.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 1, field: "金额", value: "20" }] })');
  all.evaluate('globalThis.__heldRow = state.cellEdits.get(1); globalThis.__heldText = JSON.stringify(Object.entries(__heldRow)); shouldBatchEdits = () => true');
  assert.equal(all.evaluate(edits), first);
  assert.ok(all.evaluate(`Boolean(applyTableStep({ kind: "cells", cells: ${JSON.stringify(cells)} }))`));
  const held = () => all.evaluate('JSON.stringify([state.recheckPending ? state.recheckPending.edits.get(1) === __heldRow : null, JSON.stringify(Object.entries(__heldRow)) === __heldText, __heldText])');
  const kept = JSON.stringify([["金额", "20"]]);
  assert.equal(all.evaluate(edits), sequential, "the step");
  assert.equal(held(), JSON.stringify([true, true, kept]), "the copy kept while changes wait, after the step");
  // Undone, the table is as at the last check: nothing waits; the object kept is as it was.
  assert.ok(all.evaluate("undoTableStep()"));
  assert.equal(all.evaluate(edits), first, "undone");
  assert.equal(held(), JSON.stringify([null, true, kept]), "after the undo");
  // The redo waits again and keeps the row as it is now.
  all.evaluate('globalThis.__heldRow = state.cellEdits.get(1); globalThis.__heldText = JSON.stringify(Object.entries(__heldRow))');
  assert.ok(all.evaluate("redoTableStep()"));
  assert.equal(all.evaluate(edits), sequential, "redone");
  assert.equal(held(), JSON.stringify([true, true, kept]), "after the redo");
});

// An Excel date column: date cells (2025-03-01 on, one a day) with texts in given rows
// (by the cell's row in the sheet, 2 = the first row of data).
function v41cDateBook(count, texts, sheet = "日期") {
  const aoa = [["编号", "日期", "金额"]];
  for (let i = 0; i < count; i += 1) aoa.push([`R${i + 1}`, new Date(Date.UTC(2025, 2, i + 1)), 100 + i]);
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  for (let r = 1; r <= count; r += 1) ws[`B${r + 1}`].z = "yyyy-mm-dd";
  Object.entries(texts).forEach(([row, text]) => { ws[`B${row}`] = { t: "s", v: text }; });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheet);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}
const V41C_STYLES = `JSON.stringify(state.dateStyles.map((entry) => [entry.field, entry.mainKey, entry.otherCount, entry.styles.map((style) => [style.key, style.count, style.sample, style.firstLine])]))`;
const V41C_CARD = `JSON.stringify(((buildCheckupSummary().kinds.find((item) => item.kind === "dateStyle") || { cells: [] }).cells).map((cell) => [getSourceRowNumber(state.rows[cell.index]), cell.field]))`;
const V41C_ROWS = `JSON.stringify((listDateStyleRows("日期") || { items: [] }).items.map((item) => item.line))`;

test("v4.1.0 ②c (spec 6.9, U3; review c06): in an Excel date column a YYYY-MM-DD text is a date cell's writing; the other text is all that is reported", async () => {
  const scope = await importWorkbookFile(v41cDateBook(14, { 11: "2025-03-10", 12: "2025/03/11" }), "c06.xlsx");
  assert.equal(scope.evaluate("JSON.stringify([...state.dateCellFields])"), JSON.stringify(["日期"]));
  assert.equal(scope.evaluate(V41C_STYLES), JSON.stringify([["日期", "excelCell", 1, [["excelCell", 13, "2025-03-01", 2], ["ymdSlash", 1, "2025/03/11", 12]]]]));
  assert.equal(scope.evaluate(V41C_CARD), JSON.stringify([[12, "日期"]]));
  assert.equal(scope.evaluate(V41C_ROWS), JSON.stringify([12]));
  // The panel: the main writing cannot be written, so every style to YYYY-MM-DD; the text one is no row of its own.
  scope.evaluate(V41B_PRELUDE);
  const panel = v400Json(scope, 'buildBatchPanel("dateStyle")');
  // One row for the column (the date cells are written so already: 1 cell changes).
  assert.deepEqual(panel.rows.map((row) => [row.type, [...row.from].sort(), row.to, row.count, row.checked]), [["allDates", ["excelCell", "ymdSlash"], "iso", 1, true]]);
  // A dates rule changes the other text; the card is gone, the YYYY-MM-DD text too.
  const done = v400Json(scope, `(() => { const panel = buildBatchPanel("dateStyle"); const step = applyTableStep(buildRuleStepInput("batch", buildBatchRule(panel, {}))); if (state.recheckPending) recheckPendingChanges(); return { cells: step.cells.map((cell) => [getSourceRowNumber(getCurrentTable().rows[cell.index]), cell.field, cell.after]), styles: state.dateStyles.length, card: JSON.parse(${V41C_CARD}) }; })()`);
  assert.deepEqual(done, { cells: [[12, "日期", "2025-03-11"]], styles: 0, card: [] });
});

test("v4.1.0 ②c (U3): YYYY-MM-DD texts mixed with other writings in a date column: only the others are reported, however many the texts", async () => {
  // 5 date cells, 6 YYYY-MM-DD texts, 3 others: the texts are of the date cells' writing, so the 3 are reported.
  const texts = { 3: "2025-03-02", 5: "2025-03-04", 7: "2025-03-06", 9: "2025-03-08", 11: "2025-03-10", 13: "2025-03-12", 4: "2025/3/3", 8: "2025年3月7日", 12: "2025.03.11" };
  const scope = await importWorkbookFile(v41cDateBook(14, texts), "mixed.xlsx");
  const styles = JSON.parse(scope.evaluate(V41C_STYLES));
  assert.deepEqual(styles.map((entry) => [entry[0], entry[1], entry[2]]), [["日期", "excelCell", 3]]);
  assert.deepEqual(styles[0][3].map((style) => [style[0], style[1], style[3]]), [["excelCell", 11, 2], ["ymdSlash", 1, 4], ["chinese", 1, 8], ["ymdDot", 1, 12]]);
  assert.equal(scope.evaluate(V41C_CARD), JSON.stringify([[4, "日期"], [8, "日期"], [12, "日期"]]));
});

test("v4.1.0 ②c (U3): a YYYY-MM-DD text before 1900-03-01 (not written as a date cell on export) stays YYYY-MM-DD", async () => {
  const scope = await importWorkbookFile(v41cDateBook(14, { 5: "1900-02-28", 6: "1899-12-31", 7: "2025-03-06" }), "old-dates.xlsx");
  const styles = JSON.parse(scope.evaluate(V41C_STYLES));
  assert.deepEqual(styles.map((entry) => [entry[0], entry[1], entry[2]]), [["日期", "excelCell", 2]]);
  assert.deepEqual(styles[0][3].map((style) => [style[0], style[1], style[3]]), [["excelCell", 12, 2], ["ymdDash", 2, 5]]);
  assert.equal(scope.evaluate(V41C_CARD), JSON.stringify([[5, "日期"], [6, "日期"]]));
  // The export writes the same: date cells but for the two texts before 1900-03-01.
  assert.deepEqual(v400Json(scope, '[isEditDateText("1900-02-28"), isEditDateText("1899-12-31"), isEditDateText("1900-03-01"), isEditDateText("2025-03-06")]'), [false, false, true, true]);
});

test("v4.1.0 ②c (U3): outside a column with Excel date cells nothing changes: a CSV, an Excel text column", async () => {
  const dates = ["2025-03-01", "2025-03-02", "2025-03-03", "2025-03-04", "2025-03-05", "2025-03-06", "2025-03-07", "2025-03-08", "2025/03/09", "2025/03/10", "2025-03-11", "2025-03-12"];
  const csv = await importCsvFile(v41bCsv([["编号", "日期", "金额"], ...v41bIds(12).map((id, i) => [id, dates[i], String(100 + i)])]), "iso.csv");
  assert.equal(csv.evaluate("state.dateCellFields.size"), 0);
  assert.deepEqual(JSON.parse(csv.evaluate(V41C_STYLES)).map((entry) => [entry[1], entry[2], entry[3].map((style) => [style[0], style[1]])]), [["ymdDash", 2, [["ymdDash", 10], ["ymdSlash", 2]]]]);
  // An Excel sheet of text dates only: no date cell, the same as the CSV.
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["编号", "日期", "金额"], ...v41bIds(12).map((id, i) => [id, dates[i], 100 + i])]), "文字");
  const book = await importWorkbookFile(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), "text-dates.xlsx");
  assert.equal(book.evaluate("state.dateCellFields.size"), 0);
  assert.deepEqual(JSON.parse(book.evaluate(V41C_STYLES)).map((entry) => [entry[1], entry[2], entry[3].map((style) => [style[0], style[1]])]), [["ymdDash", 2, [["ymdDash", 10], ["ymdSlash", 2]]]]);
});

test("v4.1.0 ②c (U3): the batch panel reads the date styles as the card does: a YYYY-MM-DD text of a date column is in the date cells' row", async () => {
  // 3 date cells, 2 YYYY-MM-DD texts, 9 others written 2025/3/x: the main writing is the slash, the date cells and the two texts one row.
  const texts = { 3: "2025-03-02", 6: "2025-03-05" };
  [5, 7, 8, 9, 10, 11, 12, 13, 15].forEach((row) => { texts[row] = `2025/03/${String(row - 1).padStart(2, "0")}`; });
  const scope = await importWorkbookFile(v41cDateBook(14, texts), "slash-main.xlsx");
  assert.deepEqual(JSON.parse(scope.evaluate(V41C_STYLES)).map((entry) => [entry[1], entry[2], entry[3].map((style) => [style[0], style[1]])]), [["ymdSlash", 5, [["ymdSlash", 9], ["excelCell", 5]]]]);
  scope.evaluate(V41B_PRELUDE);
  const panel = v400Json(scope, 'buildBatchPanel("dateStyle")');
  assert.deepEqual(panel.rows.map((row) => [row.type, row.style, row.to, row.count, row.checked]), [["style", "excelCell", "ymdSlash", 5, true]]);
  assert.deepEqual(v400Json(scope, `(() => { const step = applyTableStep(buildRuleStepInput("batch", buildBatchRule(buildBatchPanel("dateStyle"), {}))); return [step.cells.length, buildCheckupSummary().kinds.some((item) => item.kind === "dateStyle")]; })()`), [5, false]);
});
// A change event on the panel's tick of row position, an input event on its box.
const v41dTick = (page, position, checked) => page.fire("dataBatchTable", "change", { target: { closest: (selector) => (selector === "input[data-batch-check]" ? { dataset: { batchCheck: String(position) }, checked } : null) } });
const v41dType = (page, position, value) => page.fire("dataBatchTable", "input", { target: { closest: (selector) => (selector === "input[data-batch-to]" ? { dataset: { batchTo: String(position) }, value } : null) } });
const v41dEsc = (page) => page.fire("dataBatch", "keydown", { key: "Escape", preventDefault() {} });
const v41dPanel = (page) => ({ open: !isHidden(page, "dataBatch"), title: textOf(page, "dataBatchTitle"), notes: htmlText(page, "dataBatchNotes"), summary: textOf(page, "dataBatchSummary"), apply: textOf(page, "dataBatchApply"), disabled: page.elements.get("dataBatchApply").disabled });
// The panel's rows as drawn: [ticked, column, written as (and note), cells, change to, rows].
const v41dRows = (page) => [...page.elements.get("dataBatchTable").innerHTML.matchAll(/<tr><td><input type="checkbox" data-batch-check="\d+"( checked)?[^>]*><\/td><td>([^<]*)<\/td><td>(.*?)<\/td><td class="data-batch-count">([^<]*)<\/td><td><input type="text"[^>]*value="([^"]*)"[^>]*><\/td><td>(.*?)<\/td><\/tr>/g)]
  .map((match) => [Boolean(match[1]), match[2], match[3].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), match[4], match[5], match[6].replace(/<[^>]+>/g, "").trim()]);
const v41dPreview = (page) => [...page.elements.get("dataTable").innerHTML.matchAll(/<td data-row="(\d+)" data-col="(\d+)" class="[^"]*is-batch-preview[^"]*"[^>]*><s class="data-batch-was">([^<]*)<\/s><span class="data-batch-to">([^<]*)<\/span><\/td>/g)].map((match) => [Number(match[1]), Number(match[2]), match[3], match[4]]);

test("v4.1.0 ③ (appendix D 3): a card counts no cell of a removed column: en-formula-errors.xlsx without Margin has no formula error card; undo brings it back", async () => {
  const scope = await importStage3Fixture("en-formula-errors.xlsx");
  const card = () => v400Json(scope, '(buildCheckupSummary().kinds.find((item) => item.kind === "formulaError") || { cells: [] }).cells.map((cell) => [getSourceRowNumber(getCurrentTable().rows[cell.index]), cell.field])');
  assert.deepEqual(card(), [[3, "Margin"], [5, "Margin"], [7, "Margin"], [9, "Margin"]]);
  assert.ok(scope.evaluate('Boolean(applyTableStep({ kind: "dropField", field: "Margin" }))'));
  assert.deepEqual(card(), []);
  assert.equal(scope.evaluate('state.checkupSummary.kinds.some((item) => item.kind === "formulaError")'), false);
  // The quality check still lists them (the page is about the whole table; only the cards changed).
  assert.ok(scope.evaluate('listProblemCategories().some((category) => category.kind === "formulaError" && category.field === "Margin")'));
  assert.ok(scope.evaluate("undoTableStep()"));
  assert.deepEqual(card().length, 4);
});

test("v4.1.0 ③ (spec 2.1, U1): the cards of placeholders, formula errors and texts not read say 逐个改 and 一起改… (no number); no 按空值处理 on any page; both languages", async () => {
  for (const language of ["zh", "en"]) {
    const page = await v410Page({ text: V41D_TABLE, language });
    const formula = await importStage3Fixture("en-formula-errors.xlsx", language);
    for (const [scope, kinds] of [[page, ["conversion", "placeholder"]], [formula, ["formulaError"]]]) {
      const cards = scope.elements.get("checkupCards").innerHTML;
      for (const kind of kinds) {
        const card = cards.slice(cards.indexOf(`<article id="checkupCard-${kind}"`), cards.indexOf("</article>", cards.indexOf(`<article id="checkupCard-${kind}"`)));
        const name = scope.evaluate(`Lpick(CHECKUP_KIND_NAMES[${JSON.stringify(kind)}])`);
        assert.match(card, new RegExp(`<button class="checkup-open-data" type="button" data-checkup-action="open" data-checkup-kind="${kind}"[^>]*>${language === "en" ? "Fix each" : "逐个改"}</button>`), `${language} ${kind}`);
        const batch = card.match(/<button class="checkup-action" type="button" data-checkup-action="batch" data-checkup-kind="(\w+)" aria-label="([^"]*)">([^<]*)<\/button>/);
        assert.ok(batch, `${language} ${kind}: ${card}`);
        assert.deepEqual(batch.slice(1), [kind, language === "en" ? `Fix all: ${name}` : `一起改：${name}`, language === "en" ? "Fix all…" : "一起改…"]);
      }
      assert.doesNotMatch(cards, /按空值处理|Treat as blank|data-checkup-action="treat"/);
    }
  }
});

test("v4.1.0 ③ (spec 2.1, 2.2): 一起改… on the placeholder card opens the panel over the table: both tiers, the bar folded away, the preview, the count", async () => {
  const page = await v410Page({ text: V41D_TABLE });
  assert.ok(page.evaluate('openDataJump({ cardKind: "placeholder" })'));
  page.evaluate('showModule("overviewSection")');
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  assert.equal(page.evaluate("document.body.dataset.module"), "dataSection");
  assert.deepEqual(v41dPanel(page), { open: true, title: "一起改：像是空值的写法", notes: "", summary: "将改 3 格，算一步，可以撤销。", apply: "改这 3 格", disabled: false });
  assert.deepEqual(v41dRows(page), [
    [true, "金额", "N/A", "1", "", "第 3 行"],
    [true, "备注", "NULL", "1", "", "第 3 行"],
    [true, "金额", "n/a␣", "1", "", "第 5 行"],
    [false, "金额", "- 可能就是 0，默认不改", "1", "", "第 6 行"]
  ]);
  assert.match(page.elements.get("dataBatchTable").innerHTML, /<th><span class="visually-hidden">勾选<\/span><\/th><th>列<\/th><th>原来的写法<\/th><th>处数<\/th><th>改成<\/th><th>在哪些行<\/th>/);
  assert.match(page.elements.get("dataBatchTable").innerHTML, /placeholder="（空值）"/);
  // The bar is folded, not closed; its places are not marked while the panel is open.
  assert.equal(isHidden(page, "dataJumpBar"), true);
  assert.ok(page.evaluate("Boolean(state.dataJump)"));
  assert.doesNotMatch(page.elements.get("dataTable").innerHTML, /is-problem/);
  assert.deepEqual(v41dPreview(page), [[1, 1, "N/A", "（空值）"], [1, 3, "NULL", "（空值）"], [3, 1, "n/a", "（空值）"]]);
  // The count, the preview and the step are one computation.
  assert.deepEqual(v400Json(page, "[state.dataBatch.count, state.dataBatch.input.cells.length, state.dataBatch.input.source, state.dataBatch.input.rule.kind]"), [3, 3, "batch", "list"]);
  assert.equal(page.evaluate("state.editSteps.length"), 0);
});

test("v4.1.0 ③ (spec 2.1, R17): 改这 N 格 is one step of the panel's rule; the line over the table says it with 撤销; the bar comes back; 撤销 undoes it all", async () => {
  const page = await v410Page({ text: V41D_TABLE });
  page.evaluate('openDataJump({ cardKind: "placeholder" })');
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  const rule = v400Json(page, "buildBatchRule(state.dataBatch.panel, state.dataBatch.choices)");
  const before = v400Json(page, 'computeRuleStep(buildBatchRule(state.dataBatch.panel, state.dataBatch.choices)).cells');
  page.fire("dataBatchApply", "click");
  const step = v400Json(page, "state.editSteps[0]");
  assert.deepEqual([step.kind, step.source, step.rule], ["cells", "batch", rule]);
  assert.deepEqual(rule, { v: 1, kind: "list", rules: [{ v: 1, kind: "placeholder", field: "金额", keys: [{ key: "N/A", to: "" }, { key: "n/a", to: "" }] }, { v: 1, kind: "placeholder", field: "备注", keys: [{ key: "NULL", to: "" }] }] });
  assert.deepEqual(step.cells.map((cell) => [cell.index, cell.field, cell.after]), before.map((cell) => [cell.index, cell.field, cell.value]));
  assert.equal(isHidden(page, "dataBatch"), true);
  assert.equal(page.evaluate("state.dataBatch"), null);
  assert.equal(htmlText(page, "dataEditNotice"), "一起改了 3 格，都改成了空值 · 撤销");
  assert.equal(isHidden(page, "dataJumpBar"), false);
  assert.deepEqual(v41dPreview(page), []);
  assert.equal(page.evaluate('state.checkupSummary.kinds.some((item) => item.kind === "placeholder")'), false);
  // 撤销 on the line: back to the import.
  page.fire("dataEditNotice", "click", { target: { closest: (selector) => (selector === "button[data-edit-undo]" ? { dataset: { editUndo: "true" } } : null) } });
  assert.equal(page.evaluate("state.editPosition"), 0);
  assert.equal(page.evaluate("state.cellEdits.size"), 0);
  assert.equal(page.evaluate('state.checkupSummary.kinds.find((item) => item.kind === "placeholder").cells.length'), 3);
  assert.doesNotMatch(page.elements.get("dataEditNotice").innerHTML, /data-edit-undo/);
  // One value for all, a text: 都改成了 …; several values: no 都改成.
  assert.equal(page.evaluate('formatDataBatchDone(2, "SKU-001")'), "一起改了 2 格，都改成了 SKU-001");
  assert.equal(page.evaluate("formatDataBatchDone(15, null)"), "一起改了 15 格");
});

test("v4.1.0 ③ (spec 2.1, 2.2): ticks and boxes change the count at once; typing in a box ticks its row; 0 cells grays the button; texts not read are not ticked and suggest the one number", async () => {
  const page = await v410Page({ text: V41D_TABLE });
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  v41dTick(page, 0, false);
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).apply], ["将改 2 格，算一步，可以撤销。", "改这 2 格"]);
  assert.deepEqual(v41dPreview(page).map((cell) => cell[0]), [1, 3]);
  // The tick of the last row (the maybe tier) by typing 0 in its box.
  v41dType(page, 3, "0");
  assert.deepEqual([v41dPanel(page).summary, v400Json(page, 'state.dataBatch.choices["placeholder|金额|-"]')], ["将改 3 格，算一步，可以撤销。", { to: "0", checked: true }]);
  assert.deepEqual(v41dPreview(page).find((cell) => cell[0] === 4), [4, 1, "-", "0"]);
  page.evaluate('showModule("overviewSection")');
  checkupClick(page, { checkupAction: "batch", checkupKind: "conversion" });
  // Every text not read, by count then first row; a placeholder spelling suggests blank, 约300 its number.
  assert.deepEqual(v41dRows(page), [[false, "金额", "N/A", "1", "", "第 3 行"], [false, "金额", "n/a␣", "1", "", "第 5 行"], [false, "金额", "-", "1", "", "第 6 行"], [false, "金额", "约300", "1", "300", "第 8 行"]]);
  assert.deepEqual(v41dPanel(page), { open: true, title: "一起改：认不出的数字或日期", notes: "", summary: "先勾上要改的。", apply: "改这 0 格", disabled: true });
  v41dTick(page, 3, true);
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).disabled], ["将改 1 格，算一步，可以撤销。", false]);
  // A box back to the text itself changes nothing.
  v41dType(page, 3, "约300");
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).disabled], ["没有要改的格。", true]);
  v41dType(page, 3, "300");
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, "[state.editSteps[0].rule, state.editSteps[0].cells]"), [{ v: 1, kind: "mapValues", field: "金额", pairs: [["约300", "300"]] }, [{ index: 6, field: "金额", after: "300" }]]);
  assert.equal(htmlText(page, "dataEditNotice"), "一起改了 1 格，都改成了 300 · 撤销");
});

test("v4.1.0 ③ (spec 2.1): 取消 and Esc close the panel, nothing changed, the focus back on the card's button; a change of the table closes it too; 逐个改 takes its place", async () => {
  const page = await v410Page({ text: V41D_TABLE });
  const focused = [];
  page.evaluate('document.getElementById("checkupCard-placeholder").querySelector = (selector) => (selector === \'button[data-checkup-action="batch"]\' ? __opener : null)');
  put(page.context, "__opener", { focus: () => focused.push("opener") });
  for (const close of [() => page.fire("dataBatchCancel", "click"), () => v41dEsc(page)]) {
    checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
    assert.equal(v41dPanel(page).open, true);
    close();
    assert.deepEqual([v41dPanel(page).open, page.evaluate("state.dataBatch"), page.evaluate("state.editSteps.length"), page.evaluate("document.body.dataset.module")], [false, null, 0, "overviewSection"]);
  }
  assert.deepEqual(focused, ["opener", "opener"]);
  // A change made while it is open: the panel was made on another table, it goes.
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "城市", value: "杭州" }] }); renderDataArea()');
  assert.deepEqual([v41dPanel(page).open, page.evaluate("state.dataBatch")], [false, null]);
  // 逐个改 while it is open: the bar instead.
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  checkupClick(page, { checkupAction: "open", checkupKind: "placeholder" });
  assert.deepEqual([v41dPanel(page).open, isHidden(page, "dataJumpBar")], [false, false]);
});

test("v4.1.0 ③ (spec 2.1, R16): while changes wait they are checked first and the panel opens on the checked table", async () => {
  const page = await v410Page({ text: V41D_TABLE });
  page.evaluate("shouldBatchEdits = () => true");
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "备注", value: "NULL" }] })');
  assert.ok(page.evaluate("Boolean(state.recheckPending)"));
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  await v410Wait(() => page.evaluate("Boolean(state.dataBatch)"), "the panel after the check");
  assert.equal(page.evaluate("state.recheckPending"), null);
  // The checked table: the NULL typed in row 4 is in the panel.
  assert.deepEqual(v41dRows(page).find((row) => row[1] === "备注"), [true, "备注", "NULL", "2", "", "第 3、4 行"]);
  assert.equal(v41dPanel(page).summary, "将改 4 格，算一步，可以撤销。");
});

test("v4.1.0 ③ (spec 6.3, appendix D 1): one judgment of a step's size: more than 200,000 asks, more than 3,000,000 is refused; the panel asks and refuses with it", async () => {
  const page = await v410Page({ text: V41D_TABLE });
  assert.deepEqual(v400Json(page, "[1, 200000, 200001, 3000000, 3000001].map(judgeStepSize)"), ["ok", "ok", "ask", "ask", "refuse"]);
  // The judgment of the page is that one function: made to ask here.
  page.evaluate('judgeStepSize = (count) => (count > 2 ? "ask" : "ok")');
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  page.fire("dataBatchApply", "click");
  assert.deepEqual([textOf(page, "dataBatchSummary"), isHidden(page, "dataBatchApply"), isHidden(page, "dataBatchAskConfirm"), textOf(page, "dataBatchAskConfirm"), textOf(page, "dataBatchAskCancel")], ["要改 3 格，确定吗？", true, false, "确定", "不改了"]);
  assert.equal(page.evaluate("state.editSteps.length"), 0);
  v41dEsc(page);
  assert.deepEqual([textOf(page, "dataBatchSummary"), isHidden(page, "dataBatchApply"), v41dPanel(page).open], ["将改 3 格，算一步，可以撤销。", false, true]);
  page.fire("dataBatchApply", "click");
  page.fire("dataBatchAskConfirm", "click");
  assert.equal(page.evaluate("state.editSteps.length"), 1);
  page.evaluate("undoTableStep()");
  page.evaluate('judgeStepSize = (count) => (count > 2 ? "refuse" : "ok")');
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  assert.deepEqual([textOf(page, "dataBatchSummary"), v41dPanel(page).disabled], ["要改 3 格。一次最多改 300 万格。先去掉用不到的列，或者分几列做。", true]);
  page.fire("dataBatchApply", "click");
  assert.deepEqual([page.evaluate("state.editPosition"), v41dPanel(page).open], [0, true]);
  v41dTick(page, 0, false);
  assert.deepEqual([textOf(page, "dataBatchSummary"), v41dPanel(page).disabled], ["将改 2 格，算一步，可以撤销。", false]);
});

test("v4.3.0 (口径二 6) 一起改 leaves the cells of a kept total row alone, in the panel, its sentence and the step", async () => {
  const text = ["订单,金额,备注", "A1,10,NULL", "A2,20,好", "A3,30,x", "A4,N/A,x", "A5,40,好", "A6,50,好", "合计,150,NULL"].join("\n") + "\n";
  const page = await v410Page({ text });
  assert.ok(page.evaluate('__keepTotals()'));
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  assert.equal(v41dPanel(page).summary, "将改 2 格，算一步，可以撤销。");
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, "state.editSteps[0].cells.map((cell) => [cell.index, cell.field])"), [[0, "备注"], [3, "金额"]]);
});

test("v4.1.0 ③ (spec 2.2): texts not read that vary a lot: a sentence over the panel; the first 20 rows, then 另有 N 种，点开全部", async () => {
  const rows = ["编号,金额", ...Array.from({ length: 100 }, (_, i) => `R${i},${i + 1}`), ...Array.from({ length: 25 }, (_, i) => `X${i},x${i}`)];
  const page = await v410Page({ text: rows.join("\n") + "\n" });
  checkupClick(page, { checkupAction: "batch", checkupKind: "conversion" });
  assert.equal(v41dPanel(page).notes, "「金额」里认不出的写法很散（25 种），这一列可能本来就不全是数字或日期。");
  assert.equal(v41dRows(page).length, 20);
  assert.deepEqual([isHidden(page, "dataBatchMore"), textOf(page, "dataBatchMore")], [false, "另有 5 种，点开全部"]);
  page.fire("dataBatchMore", "click");
  assert.deepEqual([v41dRows(page).length, isHidden(page, "dataBatchMore")], [25, true]);
  assert.equal(page.evaluate('formatDataBatchNote({ code: "scattered", field: "年份", count: 44, oldYears: true })'), "「年份」里认不出的写法很散（44 种），多是 1900 年以前的年份：这是工具读不了，不是数据错。");
});

test("v4.1.0 ③ (spec 2.2): formula errors: one row per column and error, ticked; the preview strikes the error through; done, the card goes", async () => {
  const scope = await importStage3Fixture("en-formula-errors.xlsx");
  scope.evaluate('showModule("overviewSection")');
  checkupClick(scope, { checkupAction: "batch", checkupKind: "formulaError" });
  assert.deepEqual(v41dRows(scope), [[true, "Margin", "#DIV/0!", "3", "", "第 3、5、9 行"], [true, "Margin", "#REF!", "1", "", "第 7 行"]]);
  assert.equal(v41dPanel(scope).summary, "将改 4 格，算一步，可以撤销。");
  assert.deepEqual(v41dPreview(scope).map((cell) => [cell[2], cell[3]]), [["#DIV/0!", "（空值）"], ["#DIV/0!", "（空值）"], ["#REF!", "（空值）"], ["#DIV/0!", "（空值）"]]);
  scope.evaluate("applyDataBatch()");
  assert.equal(scope.evaluate('state.checkupSummary.kinds.some((item) => item.kind === "formulaError")'), false);
  assert.equal(htmlText(scope, "dataEditNotice").startsWith("一起改了 4 格，都改成了空值"), true);
});

test("v4.1.0 ③: the panel in English, and after switching the language its ticks and boxes stay", async () => {
  const page = await v410Page({ text: V41D_TABLE, language: "en" });
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  assert.deepEqual(v41dPanel(page), { open: true, title: "Fix all: Values that may mean blank", notes: "", summary: "Will change 3 cells in one step. You can undo it.", apply: "Change these 3 cells", disabled: false });
  assert.match(page.elements.get("dataBatchTable").innerHTML, /<th>Column<\/th><th>Written as<\/th><th>Cells<\/th><th>Change to<\/th><th>Rows<\/th>/);
  assert.match(page.elements.get("dataBatchTable").innerHTML, /May mean 0; not changed by default/);
  v41dTick(page, 0, false);
  page.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual([v41dPanel(page).title, v41dPanel(page).summary], ["一起改：像是空值的写法", "将改 2 格，算一步，可以撤销。"]);
  assert.equal(v41dRows(page)[0][0], false);
  assert.equal(page.evaluate('formatDataBatchDone(1, "")'), "一起改了 1 格，都改成了空值");
  page.evaluate('setInterfaceLanguage("en")');
  assert.equal(page.evaluate('formatDataBatchDone(9, "")'), "Changed 9 cells together, all to blank");
  // The panel's English words: no contraction (as the checkup's words), no Chinese.
  const words = v400Json(page, '[...Lpick(DATA_BATCH_HEADS), Lpick(DATA_BATCH_BLANK), Lpick(DATA_BATCH_CANCEL), Lpick(DATA_BATCH_NOTHING), Lpick(CHECKUP_BATCH_ACTION), ...Lpick(STEP_SIZE_ASK_BUTTONS), formatStepSizeRefused(3000001), formatStepSizeAsk(200001), formatDataBatchSummary(3, 1), formatDataBatchSummary(0, 0), formatDataBatchApply(1), formatDataBatchMore(2), formatDataBatchRowNote("maybe"), formatDataBatchRowNote("confirmed"), formatDataBatchNote({ code: "scattered", field: "x", count: 30, oldYears: false }), formatDataBatchNote({ code: "scattered", field: "x", count: 30, oldYears: true }), formatDataBatchTitle("conversion")]');
  assert.equal(words.length, 23);
  words.forEach((text) => assert.doesNotMatch(text, /n['’]t\b|[㐀-鿿]/, text));
});

test("v4.1.0 ③ (spec 5): the panel is not printed; a preview prints as the table is", () => {
  const css = repoFile("style.css");
  const print = css.slice(css.indexOf("@media print"));
  assert.match(print, /\.data-jump,\s*\.data-batch,/);
  assert.match(print, /\.data-table td\.is-batch-preview \.data-batch-to \{\s*display: none !important;/);
});

// ---- The 一起改 panel for 日期写法混用 and 写法不一样, the order of a panel's rows, the narrow panel ----

// The panel's rows as drawn, whatever their 改成 is: [ticked, column, written as (and note), cells, change to, rows].
// 改成: the box's text, a list's choices with the one chosen in 【】, or the words.
const v41eRows = (page) => [...page.elements.get("dataBatchTable").innerHTML.matchAll(/<tr><td><input type="checkbox" data-batch-check="\d+"( checked)?[^>]*><\/td><td>([^<]*)<\/td><td>(.*?)<\/td><td class="data-batch-count">([^<]*)<\/td><td>(.*?)<\/td><td>(.*?)<\/td><\/tr>/g)].map((match) => {
  const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const box = match[5].match(/^<input type="text"[^>]*value="([^"]*)"/);
  const to = box ? box[1] : match[5].startsWith("<select") ? [...match[5].matchAll(/<option value="[^"]*"( selected)?>([^<]*)<\/option>/g)].map((option) => (option[1] ? `【${option[2]}】` : option[2])).join(" ") : words(match[5]);
  return [Boolean(match[1]), match[2], words(match[3]), match[4], to, words(match[6]).replace(/ /g, "")];
});
const v41eOpen = (page, kind) => { page.evaluate('showModule("overviewSection")'); checkupClick(page, { checkupAction: "batch", checkupKind: kind }); };
// A writing chosen by its text, as the browser gives it: the value of its option (its place among the row's writings).
const v41ePick = (page, position, text) => v41eSelect(page, position, String(page.evaluate(`state.dataBatch.panel.rows[${position}].options.indexOf(${JSON.stringify(text)})`)));
const v41eSelect = (page, position, value) => page.fire("dataBatchTable", "change", { target: { closest: (selector) => (selector === "select[data-batch-to]" ? { dataset: { batchTo: String(position) }, value } : null) } });
const v41eDates = (dates) => v41bCsv([["编号", "日期", "金额"], ...v41bIds(dates.length).map((id, i) => [id, dates[i], String(100 + i)])]);
const V41E_DMY = ["22/08/2025", "23/08/2025", "25/08/2025", "26/08/2025", "27/08/2025", "28/08/2025", "29/08/2025", "30/08/2025", "2025-08-01", "2025/08/02", "2025.08.03", "2025/08/04 10:30", "31/08/2025 09:00", "21/08/2025"];

test("v4.1.0 ④ (appendix D, 12-12): a main writing that cannot be written gives one row for every date of the column; field-inference-edge-cases.csv: no choice of ticks leaves a date it changed on the card unexplained", async () => {
  const scope = await importCsvFile(repoFile("tests/fixtures/field-inference-edge-cases.csv"), "field-inference-edge-cases.csv");
  scope.evaluate(V41B_PRELUDE);
  const panel = v400Json(scope, 'buildBatchPanel("dateStyle")');
  const own = panel.rows.filter((row) => row.field === "日期");
  assert.deepEqual(panel.notes.filter((note) => note.field === "日期").map((note) => [note.code, note.mainKey]), [["allIso", "dmy"]]);
  assert.deepEqual(own.map((row) => [row.type, row.checked]), [["allDates", true], ["time", false]], "one row for the dates, one for those with a time");
  // Every set of ticks of the panel (the random ticks of rulecheck found two cells left on the card and not said).
  const bad = v400Json(scope, `(() => {
    const out = [];
    const key = (cell) => cell.index + "|" + cell.field;
    const panel = buildBatchPanel("dateStyle");
    for (let mask = 0; mask < 2 ** panel.rows.length; mask += 1) {
      const choices = {};
      panel.rows.forEach((row, at) => { choices[row.id] = { checked: Boolean(mask & (1 << at)) }; });
      const rule = buildBatchRule(panel, choices);
      const explained = new Set(listBatchExplained(panel, choices).map(key));
      const before = buildCheckupSummary().kinds.find((item) => item.kind === "dateStyle").cells.map(key);
      const count = countBatchChoice(panel, choices);
      const step = rule ? applyTableStep(buildRuleStepInput("batch", rule)) : null;
      const changed = new Set(step ? step.cells.map(key) : []);
      const card = buildCheckupSummary().kinds.find((item) => item.kind === "dateStyle");
      const left = (card ? card.cells.map(key) : []).filter((cell) => !explained.has(cell));
      const missed = before.filter((cell) => !changed.has(cell) && !explained.has(cell));
      if (left.length || missed.length || changed.size !== count) out.push([mask, left, missed, changed.size, count]);
      if (step) undoTableStep();
    }
    return out;
  })()`);
  assert.deepEqual(bad, []);
});

test("v4.1.0 ④ (appendix D, 12-12): the one row says 全部日期写成 … 这样（N 格）, the main writing's cells in it; ticked or not as one; the row with a time stays apart, not ticked; done, it says what is left", async () => {
  const page = await v410Page({ text: v41eDates(V41E_DMY), name: "dmy.csv" });
  v41eOpen(page, "dateStyle");
  assert.equal(v41dPanel(page).title, "一起改：日期写法混用");
  assert.equal(v41dPanel(page).notes, "「日期」的主写法 22/08/2025 不好统一，全部日期写成 2025-08-22 这样。");
  assert.deepEqual(v41eRows(page), [
    [true, "日期", "全部日期写成 2025-08-22 这样（11 格）", "11", "2025-08-22 这样", "第2、3、4行等"],
    [false, "日期", "带时间，如 2025/08/04 10:30 去掉时间会丢信息，默认不改；只改勾上的写法", "2", "去掉时间，只留日期", "第13、14行"]
  ]);
  assert.equal(v41dPanel(page).summary, "将改 11 格，算一步，可以撤销。");
  // Both or nothing.
  v41dTick(page, 0, false);
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).disabled], ["先勾上要改的。", true]);
  v41dTick(page, 0, true);
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, "state.editSteps[0].cells.map((cell) => cell.after)"), ["2025-08-22", "2025-08-23", "2025-08-25", "2025-08-26", "2025-08-27", "2025-08-28", "2025-08-29", "2025-08-30", "2025-08-02", "2025-08-03", "2025-08-21"]);
  assert.equal(htmlText(page, "dataEditNotice"), "一起改了 11 格 · 还剩 2 处，带时间 · 撤销");
  assert.equal(page.evaluate('state.checkupSummary.kinds.find((item) => item.kind === "dateStyle").cells.length'), 2);
  page.evaluate("undoTableStep()");
  v41eOpen(page, "dateStyle");
  v41dTick(page, 1, true);
  assert.equal(v41dPanel(page).summary, "将改 13 格，算一步，可以撤销。");
  page.fire("dataBatchApply", "click");
  assert.equal(htmlText(page, "dataEditNotice"), "一起改了 13 格 · 撤销");
  assert.equal(page.evaluate('state.checkupSummary.kinds.some((item) => item.kind === "dateStyle")'), false);
  // In English.
  page.evaluate("undoTableStep()");
  page.evaluate('setInterfaceLanguage("en")');
  v41eOpen(page, "dateStyle");
  assert.equal(v41dPanel(page).notes, "The main format of “日期”, 22/08/2025, cannot be written one way, so all its dates are written like 2025-08-22.");
  assert.deepEqual(v41eRows(page).map((row) => row[2]), ["Write all dates like 2025-08-22 (11 cells)", "With a time, such as 2025/08/04 10:30 The time would be lost; not changed by default. Applies only to the formats ticked"]);
});

test("v4.1.0 ④ (spec 2.2, V5): a main writing that can be written keeps one row per other writing, ticked apart: 2025/08/22 这样 → 2025-08-22 这样; a writing with nothing but times says so", async () => {
  const dates = ["2025-03-01", "2025-03-02", "2025-03-03", "2025-03-04", "2025-03-05", "2025-03-06", "2025-03-07", "2025-03-08", "2025-03-09", "2025-03-10", "2025/03/11 10:30", "2025.03.12", "2025年3月13日", "2025.03.14", "2025/03/15 08:00"];
  const page = await v410Page({ text: v41eDates(dates), name: "dash.csv" });
  v41eOpen(page, "dateStyle");
  assert.equal(v41dPanel(page).notes, "");
  assert.deepEqual(v41eRows(page), [
    [true, "日期", "2025.03.12 这样", "2", "2025-03-12 这样", "第13、15行"],
    [true, "日期", "2025年3月13日 这样", "1", "2025-03-13 这样", "第14行"],
    [true, "日期", "2025/03/11 10:30 这样 都带时间，要连“带时间”那一行一起勾", "0", "2025-03-11 这样", "—"],
    [false, "日期", "带时间，如 2025/03/11 10:30 去掉时间会丢信息，默认不改；只改勾上的写法", "2", "去掉时间，只留日期", "第12、16行"]
  ]);
  v41dTick(page, 0, false);
  assert.deepEqual([v41dPanel(page).summary, v41dPreview(page)], ["将改 1 格，算一步，可以撤销。", [[12, 1, "2025年3月13日", "2025-03-13"]]]);
});

test("v4.1.0 ④ (spec 2.2, R14): writings: the ends, the cells with nothing to see, one row per group with a list of its own writings; another choice changes the cells, the figures and the note at once", async () => {
  const products = ["sku-001", "SKU-001", "笔 ", "SKU-001", "sku-001", "​", "本", "Ａ4纸", "A4纸", "A4纸", "笔", "本", "尺", " 本", "尺"];
  const page = await v410Page({ text: v41bCsv([["编号", "产品", "数量"], ...v41bIds(products.length).map((id, i) => [id, products[i], String(i + 1)])]), name: "w.csv" });
  v41eOpen(page, "lookAlike");
  assert.deepEqual(v41eRows(page), [
    [true, "产品", "SKU-001 「sku-001」和「SKU-001」一样多，选一种；另外 2 格已经是这种写法", "2", "【sku-001】 SKU-001", "第3、5行"],
    [true, "产品", "首尾空格，如 笔␣", "2", "去掉首尾空格", "第4、15行"],
    [true, "产品", "只有看不见的字符", "1", "（空值）", "第7行"],
    [true, "产品", "Ａ4纸", "1", "【A4纸】 Ａ4纸", "第9行"]
  ]);
  assert.equal(v41dPanel(page).notes, "");
  assert.equal(v41dPanel(page).summary, "将改 6 格，算一步，可以撤销。");
  // The preview shows the spaces and the characters that cannot be seen.
  assert.deepEqual(v41dPreview(page).filter((cell) => cell[0] === 2 || cell[0] === 5), [[2, 1, "笔␣", "笔"], [5, 1, "[零宽字符]", "（空值）"]]);
  v41ePick(page, 3, "Ａ4纸");
  v41ePick(page, 0, "SKU-001");
  assert.deepEqual(v41eRows(page).filter((row) => row[4].includes("【") ), [
    [true, "产品", "sku-001 「sku-001」和「SKU-001」一样多，选一种；另外 2 格已经是这种写法", "2", "sku-001 【SKU-001】", "第2、6行"],
    [true, "产品", "A4纸", "2", "A4纸 【Ａ4纸】", "第10、11行"]
  ]);
  assert.equal(v41dPanel(page).summary, "将改 7 格，算一步，可以撤销。");
  // A place that is not one of the list is not taken.
  for (const value of ["9", "x", ""]) v41eSelect(page, 0, value);
  assert.equal(v400Json(page, "getBatchGroupTo(state.dataBatch.panel.rows[0], state.dataBatch.choices)"), "SKU-001");
  v41ePick(page, 0, "SKU-001");
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, "state.editSteps[0].cells.map((cell) => [cell.index, cell.after])"), [[0, "SKU-001"], [2, "笔"], [4, "SKU-001"], [5, ""], [8, "Ａ4纸"], [9, "Ａ4纸"], [13, "本"]]);
  assert.equal(htmlText(page, "dataEditNotice"), "一起改了 7 格 · 撤销");
  assert.equal(page.evaluate('state.checkupSummary.kinds.some((item) => item.kind === "lookAlike")'), false);
});

test("v4.1.0 ④: a writing with a line break in it can be chosen (the browser writes \\r\\n in an option's value as \\n, so the option carries its place)", async () => {
  const products = ["a\r\nb", "a\r\nb", "A\r\nb", "本", "尺"];
  const page = await v410Page({ text: v41bCsv([["编号", "产品"], ...v41bIds(5).map((id, i) => [id, products[i]])]), name: "breaks.csv" });
  v41eOpen(page, "lookAlike");
  const values = [...page.elements.get("dataBatchTable").innerHTML.matchAll(/<option value="([^"]*)"/g)].map((match) => match[1]);
  assert.deepEqual(values, ["0", "1"]);
  v41eSelect(page, 0, "1");
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, "state.editSteps[0].cells.map((cell) => [cell.index, cell.after])"), [[0, "A\r\nb"], [1, "A\r\nb"]]);
});

test("v4.1.0 ④: 写法不一致.csv: any writing chosen for a group, ticked or then unticked: what is left on the card is said", async () => {
  const scope = await importCsvFile(repoFile("tests/fixtures/stage3/写法不一致.csv"), "写法不一致.csv");
  const bad = v400Json(scope, `(() => {
    const out = []; const key = (cell) => cell.index + "|" + cell.field; const panel = buildBatchPanel("lookAlike");
    const before = state.checkupSummary.kinds.find((item) => item.kind === "lookAlike").cells.map(key);
    panel.rows.filter((row) => row.type === "group").forEach((group) => group.options.forEach((to) => [true, false].forEach((checked) => {
      const choices = { [group.id]: { to, checked } };
      const rule = buildBatchRule(panel, choices); const changed = new Set(rule ? computeRuleStep(rule).cells.map(key) : []);
      const said = new Set(listBatchExplained(panel, choices).map(key));
      const not = before.filter((cell) => !changed.has(cell) && !said.has(cell));
      if (not.length) out.push([to, checked, not]);
    })));
    return out;
  })()`);
  assert.deepEqual(bad, []);
});

test("v4.1.0 ④: the figure of a choice is what the step changes, the ends and the groups in any ticks and any writing (a cell of both is counted once)", async () => {
  const products = ["sku-001 ", "SKU-001", "SKU-001 ", "SKU-001", "sku-001", "sku-001", " Sku-001", "本", "本 ", "尺", "笔", "笔", "本", "尺"];
  const scope = await importCsvFile(v41bCsv([["编号", "产品", "数量"], ...v41bIds(products.length).map((id, i) => [id, products[i], String(i + 1)])]), "overlap.csv");
  const bad = v400Json(scope, `(() => {
    const out = []; const panel = buildBatchPanel("lookAlike"); const group = panel.rows.find((row) => row.type === "group");
    if (group.options.length !== 3) return ["options " + group.options];
    for (let mask = 0; mask < 2 ** panel.rows.length; mask += 1) group.options.forEach((to) => {
      const choices = {}; panel.rows.forEach((row, at) => { choices[row.id] = { checked: Boolean(mask & (1 << at)) }; }); choices[group.id].to = to;
      const rule = buildBatchRule(panel, choices); const cells = rule ? computeRuleStep(rule).cells.length : 0;
      if (countBatchChoice(panel, choices) !== cells) out.push([mask, to, countBatchChoice(panel, choices), cells]);
    });
    return out;
  })()`);
  assert.deepEqual(bad, []);
});

test("v4.1.0 ④ (12-13): a panel's rows: ticked by default first, then by cells, then the first to appear in the file, whatever the column; messy.csv and messy-en.csv the same way; every kind", async () => {
  const zh = await importCheckupFixture("messy.csv");
  const en = await importCheckupFixture("messy-en.csv");
  const rows = (scope) => v400Json(scope, 'buildBatchPanel("placeholder").rows.map((row) => [row.key, row.count, row.checked])');
  assert.deepEqual(rows(zh), [["N/A", 9, true], ["-", 4, false]]);
  assert.deepEqual(rows(en).map((row) => row[2]), [...rows(en).map((row) => row[2])].sort((a, b) => Number(b) - Number(a)));
  assert.ok(rows(en).length > 1);
  for (const scope of [zh, en]) assert.deepEqual(rows(scope).map((row) => [row[1], row[2]]), rows(scope).map((row) => [row[1], row[2]]).sort((a, b) => Number(b[1]) - Number(a[1]) || b[0] - a[0]));
  // Two columns in one order, and a tie by the first row.
  const text = ["订单,金额,备注", "A1,1,NULL", "A2,-,好", "A3,N/A,好", "A4,-,好", "A5,n/a,NULL", "A6,-,好", "A7,N/A,好", "A8,N/A,好", ...Array.from({ length: 12 }, (_, i) => `B${i},${i + 2},好`)].join("\n") + "\n";
  const page = await v410Page({ text });
  assert.deepEqual(v400Json(page, 'buildBatchPanel("placeholder").rows.map((row) => [row.field, row.key, row.count, row.checked])'), [["金额", "N/A", 3, true], ["备注", "NULL", 2, true], ["金额", "n/a", 1, true], ["金额", "-", 3, false]]);
  let checked = 0;
  for (const [name, scope] of await importEveryCheckupFile()) {
    for (const kind of v400Json(scope, "state.checkupSummary.kinds.map((item) => item.kind)")) {
      const list = v400Json(scope, `((panel) => (panel ? panel.rows.map((row) => [row.checked ? 0 : 1, -row.count, row.cells.length ? row.cells[0].index : row.first]) : null))(buildBatchPanel(${JSON.stringify(kind)}))`);
      if (!list) continue;
      assert.deepEqual(list, list.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]), `${name} ${kind}`);
      checked += list.length > 1 ? 1 : 0;
    }
  }
  assert.ok(checked >= 10, String(checked));
});

test("v4.1.0 ④ (spec 2.2, 2.5): 日期写法混用 and 写法不一样 have 一起改… on the right; no card exports the standardized table any more", async () => {
  for (const language of ["zh", "en"]) {
    const page = await importCheckupFixture("messy.csv", language);
    const cards = page.elements.get("checkupCards").innerHTML;
    for (const kind of ["dateStyle", "lookAlike"]) {
      assert.match(cards, new RegExp(`data-checkup-action="open" data-checkup-kind="${kind}"[^>]*>${language === "en" ? "Fix each" : "逐个改"}</button><button class="checkup-action" type="button" data-checkup-action="batch" data-checkup-kind="${kind}" aria-label="[^"]+">${language === "en" ? "Fix all…" : "一起改…"}</button>`), `${language} ${kind}`);
    }
    assert.doesNotMatch(cards, /data-checkup-action="standardize"|写法统一的表|standardized table/);
  }
  assert.doesNotMatch(readAppPages(), /openStandardizedExportFromCheckup|CHECKUP_STANDARDIZE_ACTION/);
});

test("v4.1.0 ④ (12-13): in a narrow panel 在哪些行 goes under 原来的写法: the tick, the writing, the cells and 改成 share the first line", () => {
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(css, /\.data-batch-table-wrap \{[^}]*container-type: inline-size;/);
  const narrow = css.slice(css.indexOf("@container (max-width: 639px) {"));
  assert.ok(css.includes("@container (max-width: 639px) {"));
  const block = narrow.slice(0, narrow.indexOf("\n}\n"));
  assert.match(block, /\.data-batch-table tr \{[^}]*display: grid;[^}]*grid-template-columns: [^;]+;[^}]*grid-template-areas:\s*"check field count to"\s*"check written count to"\s*"check lines lines lines";/);
  ["check", "field", "written", "count", "to", "lines"].forEach((area, at) => assert.match(block, new RegExp(`:nth-child\\(${at + 1}\\) \\{[^}]*grid-area: ${area};`), area));
  assert.match(block, /white-space: normal;/);
  // The tables' own row height let a wrapped writing run over the line under it.
  assert.match(block, /\.data-batch-table td \{\s*height: auto;/);
  // Every table is at least 640 px wide elsewhere (that kept the panel scrolling at 390).
  assert.match(block, /\.data-batch-table tbody \{[^}]*min-width: 0;/);
});

// ---- 整行重复 and 疑似合计 deleted from the card, several rows chosen ----
// The rows of a panel that deletes rows: [ticked, what it deletes, the rows' numbers].
const v41fRows = (page) => [...page.elements.get("dataBatchTable").innerHTML.matchAll(/<tr><td><input type="checkbox" data-batch-check="\d+"( checked)?[^>]*><\/td><td>([^<]*)<\/td><td>(.*?)<\/td><\/tr>/g)].map((match) => [Boolean(match[1]), match[2], match[3].replace(/<[^>]+>/g, "").replace(/ /g, "").trim()]);
// The table's rows drawn as to be deleted: [row, tag].
const v41fGoing = (page) => [...page.elements.get("dataTable").innerHTML.matchAll(/<tr class="([^"]*)"><td class="data-line">[^<]*(?:<span class="[^"]*">([^<]*)<\/span>)*<\/td><td data-row="(\d+)"/g)].filter((match) => match[1].split(" ").includes("is-batch-deleting")).map((match) => [Number(match[3]), match[2]]);
const V41F_DUP = "订单,店,金额\n" + ["1,东,10", "2,西,20", "1,东,10", "3,南,30", "2,西,20", "1,东,10", "4,北,40", "5,东,50", "6,西,60", "7,南,70", "8,北,80", "9,东,90"].join("\n") + "\n";
const V41F_TOTALS = "名称,金额\n" + ["a,1", "b,2", "小计,3", "c,4", "d,5", "小计,9", "合计,12"].join("\n") + "\n";
const v41fCard = (page, kind) => v400Json(page, `state.checkupCards.filter((card) => card.kind === ${JSON.stringify(kind)}).map((card) => card.action)`);

test("v4.1.0 ⑤ (V4): the duplicate and total cards have 逐个改, 一起改… and 不用改, and nothing about leaving rows out (v4.3.0)", async () => {
  for (const [text, kind] of [[V41F_DUP, "duplicateRows"], [V41F_TOTALS, "suspectedTotal"]]) for (const language of ["zh", "en"]) {
    const page = await v410Page({ text, language });
    assert.deepEqual(v41fCard(page, kind), [{ type: "batch" }]);
    const html = page.elements.get("checkupCards").innerHTML;
    assert.match(html, new RegExp(`data-checkup-action="batch" data-checkup-kind="${kind}"[^>]*>${language === "zh" ? "一起改…" : "Fix all…"}<`));
    assert.match(html, new RegExp(`data-checkup-action="keep" data-checkup-kind="${kind}"[^>]*>${language === "zh" ? "不用改" : "Keep as is"}<`));
    assert.doesNotMatch(html, /不计入分析|Exclude/);
    checkupClick(page, { checkupAction: "keep", checkupKind: kind });
    assert.deepEqual(v41fCard(page, kind), []);
  }
});

test("v4.1.0 ⑤ (spec 2.4): 一起改 of the duplicates: one row (每组留第一行), the rows shown as to be deleted, one step deleting them, 删除了 N 行 · 撤销; undo brings every row back", async () => {
  const page = await v410Page({ text: V41F_DUP });
  v41eOpen(page, "duplicateRows");
  assert.deepEqual(v41fRows(page), [[true, "删除多出来的 3 行（每组留第一行）", "第4、6、7行"]]);
  assert.deepEqual(v41dPanel(page), { open: true, title: "一起改：整行重复", notes: "", summary: "将删除 3 行，算一步，可以撤销。", apply: "删除这 3 行", disabled: false });
  assert.deepEqual(v41fGoing(page), [[2, "将删除"], [4, "将删除"], [5, "将删除"]]);
  v41dTick(page, 0, false);
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).apply, v41dPanel(page).disabled, v41fGoing(page)], ["没有要删除的行。", "删除这 0 行", true, []]);
  v41dTick(page, 0, true);
  page.fire("dataBatchApply", "click");
  const step = v400Json(page, "state.editSteps[0]");
  assert.deepEqual([step.kind, step.source, step.rule, step.rows], ["deleteRows", "batch", { v: 1, kind: "deleteRepeated" }, [2, 4, 5]]);
  assert.equal(htmlText(page, "dataEditNotice"), "删除了 3 行 · 撤销");
  assert.deepEqual([isHidden(page, "dataBatch"), v41fGoing(page), v41fCard(page, "duplicateRows")], [true, [], []]);
  page.fire("dataEditNotice", "click", { target: { closest: (selector) => (selector === "button[data-edit-undo]" ? { dataset: { editUndo: "true" } } : null) } });
  assert.equal(page.evaluate("state.rows.every((row, index) => row === state.baseRows[index]) && state.deletedRows.size === 0"), true);
  assert.equal(page.evaluate("formatDataBatchDeleteSummary(12)"), "将删除 12 行，算一步，可以撤销。");
});

test("v4.1.0 ⑤ (spec 2.4): 一起改 of the totals names the rows; English", async () => {
  const page = await v410Page({ text: V41F_TOTALS });
  v41eOpen(page, "suspectedTotal");
  const lines = v400Json(page, 'computeRuleStep({ v: 1, kind: "deleteTotals" }).rows.map((index) => index + 2)');
  assert.ok(lines.length >= 2, `totals found: ${lines}`);
  assert.deepEqual(v41fRows(page), [[true, `删除这 ${lines.length} 行（第 ${lines.join("、")} 行）`, `第${lines.slice(0, 3).join("、")}行`]]);
  page.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(v41fRows(page)[0].slice(0, 2), [true, `Delete these ${lines.length} rows (rows ${lines.join(", ")})`]);
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).apply, v41fGoing(page)[0][1]], [`Will delete ${lines.length} rows in one step. You can undo it.`, `Delete these ${lines.length} rows`, "To be deleted"]);
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, "[state.editSteps[0].rule, state.editSteps[0].rows.map((index) => index + 2)]"), [{ v: 1, kind: "deleteTotals" }, lines]);
  assert.equal(htmlText(page, "dataEditNotice"), `Deleted ${lines.length} rows · Undo`);
  assert.deepEqual([page.evaluate("formatDataBatchDeleteTotals(1, [44])"), page.evaluate("formatDataBatchDeleteRepeated(1)")], ["Delete this row (row 44)", "Delete the 1 extra row (the first of each group stays)"]);
  page.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual([page.evaluate("formatDataBatchDeleteTotals(1, [44])"), page.evaluate("formatDataBatchDeleteTotals(1, [null])"), page.evaluate("formatDataBatchDeleteTotals(12, Array.from({ length: 12 }, (_, i) => i + 1))")], ["删除这 1 行（第 44 行）", "删除这 1 行", "删除这 12 行（第 1、2、3、4、5、6、7、8、9、10 行等）"]);
});

test("v4.3.0 (口径二 6) 一起改 of the duplicates deletes no kept total row, though two of them are alike", async () => {
  const page = await v410Page({ text: "店,额\n甲,10\n甲,10\n乙,20\n丙,30\n合计,70\n合计,70" });
  page.evaluate('__keepTotals()');
  const left = v400Json(page, "[...getExcludedIndexSet()].sort((a, b) => a - b)");
  v41eOpen(page, "duplicateRows");
  const going = v400Json(page, "[...state.dataBatch.deleting].sort((a, b) => a - b)");
  assert.deepEqual([going, going.filter((index) => left.includes(index))], [[1], []]);
  assert.equal(v41dPanel(page).summary, "将删除 1 行，算一步，可以撤销。");
  page.evaluate('setInterfaceLanguage("en")');
  assert.equal(v41dPanel(page).summary, "Will delete 1 row in one step. You can undo it.");
});

test("v4.1.0 ⑤: the table opens at the page of the first row to delete", async () => {
  const page = await v410Page({ text: "k,v\n" + Array.from({ length: 120 }, (_, i) => `r${i === 80 ? 70 : i},${i === 80 ? 70 : i}`).join("\n") });
  v41eOpen(page, "duplicateRows");
  assert.deepEqual(v400Json(page, "[[...state.dataBatch.deleting], state.dataPage]"), [[80], 2]);
});

// A click or a key on a row cell; the menu as [hidden, 删除, note hidden, 恢复 (null: hidden)].
const v41fClick = (scope, row, more = "") => scope.evaluate(`handleDataLineClick({ ${more}target: ${v405Line(row)}, preventDefault() {} })`);
const v41fKey = (scope, row, key, more = "") => scope.evaluate(`handleDataLineKeydown({ key: ${JSON.stringify(key)}, ${more}target: ${v405Line(row)}, preventDefault() {} })`);
const v41fMenu = (scope) => [isHidden(scope, "dataRowMenu"), isHidden(scope, "dataRowMenuAction") ? null : textOf(scope, "dataRowMenuAction"), isHidden(scope, "dataRowMenuNote"), isHidden(scope, "dataRowMenuRestore") ? null : textOf(scope, "dataRowMenuRestore")];
const v41fPicked = (scope) => v403(scope, "listPickedDataRows()");
const V41F_ROWS = "k,v\n" + Array.from({ length: 12 }, (_, i) => `r${i},${i}`).join("\n");

test("v4.1.0 ⑤ (V12): Shift takes a range of rows, Ctrl / ⌘ adds or takes off one; the menu says 删除这 3 行（第 7–9 行）; one step, source typed, rule null", async () => {
  const scope = await v403Open(V41F_ROWS, [0, 0]);
  withFakeDataCells(scope);
  v41fClick(scope, 5);
  assert.deepEqual([v41fMenu(scope), v41fPicked(scope)], [[false, "删除这一行", false, null], [5]]);
  v41fClick(scope, 7, "shiftKey: true, ");
  assert.deepEqual([v41fMenu(scope), v41fPicked(scope)], [[false, "删除这 3 行（第 7–9 行）", false, null], [5, 6, 7]]);
  // Shift again: from the same first row, the other way too.
  v41fClick(scope, 4, "shiftKey: true, ");
  assert.deepEqual([v41fMenu(scope)[1], v41fPicked(scope)], ["删除这 2 行（第 6–7 行）", [4, 5]]);
  v41fClick(scope, 8, "ctrlKey: true, ");
  v41fClick(scope, 9, "metaKey: true, ");
  v41fClick(scope, 11, "ctrlKey: true, ");
  assert.equal(v41fMenu(scope)[1], "删除这 5 行（第 6–7、10–11、13 行）");
  v41fClick(scope, 11, "ctrlKey: true, ");
  assert.deepEqual([v41fMenu(scope)[1], v41fPicked(scope)], ["删除这 4 行（第 6–7、10–11 行）", [4, 5, 8, 9]]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(v41fMenu(scope)[1], "Delete these 4 rows (rows 6–7, 10–11)");
  scope.evaluate('setInterfaceLanguage("zh")');
  const step = v403(scope, "applyDataRowMenu()");
  assert.deepEqual([step.kind, step.source, step.rule, step.rows], ["deleteRows", "typed", null, [4, 5, 8, 9]]);
  assert.deepEqual([v41fMenu(scope)[0], v41fPicked(scope), v403(scope, "state.editSteps.length")], [true, [], 1]);
  // The one left taken off: the menu goes.
  v41fClick(scope, 1, "ctrlKey: true, ");
  assert.equal(v41fMenu(scope)[1], "删除这一行");
  v41fClick(scope, 1, "ctrlKey: true, ");
  assert.deepEqual([v41fMenu(scope)[0], v41fPicked(scope)], [true, []]);
});

test("v4.1.0 ⑤: deleted and live rows chosen together: 删除 names the live ones, 恢复这 2 行 the others, one step each; a plain click, Esc, a press elsewhere, a change or a new file drop the choice", async () => {
  const scope = await v403Open(V41F_ROWS, [0, 0]);
  withFakeDataCells(scope);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [2, 3] })');
  const pick = () => { v41fClick(scope, 1); v41fClick(scope, 5, "shiftKey: true, "); };
  pick();
  assert.deepEqual(v41fMenu(scope), [false, "删除这 3 行（第 3、6–7 行）", false, "恢复这 2 行"]);
  assert.deepEqual(v403(scope, "applyDataRowMenu()").rows, [1, 4, 5]);
  scope.evaluate("undoTableStep()");
  pick();
  const restored = v403(scope, "applyDataRowMenu({ restore: true })");
  assert.deepEqual([restored.kind, restored.source, restored.rule, restored.rows, v403(scope, "state.editSteps.length")], ["restoreRows", "typed", null, [2, 3], 2]);
  scope.evaluate("undoTableStep()");
  // Deleted rows only: 恢复 alone.
  v41fClick(scope, 2); v41fClick(scope, 3, "shiftKey: true, ");
  assert.deepEqual(v41fMenu(scope), [false, null, true, "恢复这 2 行"]);
  // What drops the choice.
  v41fClick(scope, 0);
  assert.deepEqual(v41fPicked(scope), [0]);
  for (const end of ['handleDataRowMenuKeydown({ key: "Escape", preventDefault() {} })', "handleDataRowMenuOutside({ target: { closest: () => null } })", 'applyTableStep({ kind: "cells", cells: [{ index: 0, field: "k", value: String(Math.random()) }] })']) {
    pick();
    assert.equal(v41fPicked(scope).length, 5);
    scope.evaluate(end);
    assert.deepEqual(v41fPicked(scope), [], end);
  }
  pick();
  commitGuardRows(scope, ["城市"], Array.from({ length: 12 }, (_, index) => ({ 城市: index % 2 ? "上海" : "北京" })), "b.csv");
  assert.deepEqual([v41fPicked(scope), v41fMenu(scope)[0]], [[], true]);
});

test("v4.1.0 ⑤: one row left after another was taken off: the menu names that row and acts on it, not on the row pressed", async () => {
  const scope = await v403Open(V41F_ROWS, [0, 0]);
  withFakeDataCells(scope);
  const one = () => { v41fClick(scope, 5); v41fClick(scope, 7, "ctrlKey: true, "); v41fClick(scope, 7, "ctrlKey: true, "); };
  one();
  assert.deepEqual([v41fMenu(scope), v41fPicked(scope)], [[false, "删除这 1 行（第 7 行）", false, null], [5]]);
  assert.deepEqual(v403(scope, "applyDataRowMenu()").rows, [5]);
  one();
  assert.deepEqual(v41fMenu(scope), [false, null, true, "恢复这 1 行"]);
  const step = v403(scope, "applyDataRowMenu({ restore: true })");
  assert.deepEqual([step.kind, step.rows, v403(scope, "state.deletedRows.size")], ["restoreRows", [5], 0]);
});

test("v4.1.0 ⑤: the range goes over a page: the choice stays when the page turns, the menu comes back with the next press", async () => {
  const scope = await v403Open("k\n" + Array.from({ length: 130 }, (_, i) => `r${i}`).join("\n"), [0, 0]);
  withFakeDataCells(scope);
  v41fClick(scope, 48);
  scope.evaluate('goToDataPage("next")');
  assert.deepEqual([v41fMenu(scope)[0], v41fPicked(scope)], [true, [48]]);
  v41fClick(scope, 51, "shiftKey: true, ");
  assert.deepEqual([v41fMenu(scope)[1], v41fPicked(scope)], ["删除这 4 行（第 50–53 行）", [48, 49, 50, 51]]);
});

test("v4.1.0 ⑤: by keys on a row cell: Shift+Space or Shift+Enter a range, Ctrl+Space or Ctrl+Enter one more, the focus stays on the row cell; Enter goes into the menu, Esc drops the choice", async () => {
  const scope = await v403Open(V41F_ROWS, [0, 0]);
  withFakeDataCells(scope);
  scope.evaluate("globalThis.__item = 0; dom.dataRowMenuAction.focus = () => { __item += 1; };");
  for (const key of [" ", "Enter"]) {
    assert.equal(v41fKey(scope, 1, key, "ctrlKey: true, "), true);
    assert.equal(v41fKey(scope, 3, key, "shiftKey: true, "), true);
    assert.equal(v41fKey(scope, 6, key, "metaKey: true, "), true);
    assert.deepEqual([v41fPicked(scope), v41fMenu(scope)[1], v403(scope, "__item")], [[1, 2, 3, 6], "删除这 4 行（第 3–5、8 行）", 0]);
    assert.equal(v41fKey(scope, 6, "Escape"), true);
    assert.deepEqual([v41fPicked(scope), v41fMenu(scope)[0]], [[], true]);
  }
  v41fKey(scope, 1, " ", "ctrlKey: true, "); v41fKey(scope, 3, " ", "shiftKey: true, ");
  assert.equal(v41fKey(scope, 3, "Enter"), true);
  assert.deepEqual([v403(scope, "__item"), v41fPicked(scope)], [1, [1, 2, 3]]);
  // A plain key on a row not chosen: that row alone, as before.
  assert.equal(v41fKey(scope, 8, "Enter"), true);
  assert.deepEqual([v41fPicked(scope), v41fMenu(scope)[1]], [[8], "删除这一行"]);
  // Alt, an IME: not taken.
  assert.equal(v41fKey(scope, 8, " ", "altKey: true, "), false);
  assert.equal(v41fKey(scope, 8, " ", "isComposing: true, "), false);
});

test("v4.1.0 ⑤: the rows chosen are marked in the table; a press on a row cell with Shift or Ctrl selects no text; the preview of deleted rows prints as the table is", () => {
  const style = repoFile("style.css").toString("utf8");
  assert.match(style, /\.data-table tr\.is-picked td\.data-line \{/);
  assert.match(style, /\.data-table tr\.is-batch-deleting td:not\(\.data-line\) \{[^}]*text-decoration: line-through;/);
  const print = style.slice(style.indexOf("@media print"));
  assert.match(print, /\.data-table tr\.is-batch-deleting td:not\(\.data-line\) \{[^}]*text-decoration: none;/);
  assert.match(print, /\.data-table \.data-batch-going \{\s*display: none !important;/);
  assert.match(repoFile("script.js").toString("utf8"), /dom\.dataRowMenuRestore\.addEventListener\("click", \(\) => applyDataRowMenu\(\{ restore: true \}\)\);/);
});

// ---- 查找替换, 统一写法 and 空格用上面一格填上 in the 数据 module ----

const V41G_TABLE = [
  "编号,门店,日期,金额,备注",
  "A1,东城店,2025-03-01,\"1,200\",",
  "A2,东城店 ,2025/3/2,300元,x",
  "A3,,2025-03-03,20,SKU-1",
  "A4,西城店,2025-03-04,30,sku-12",
  "A5,,2025-03-05 10:30,40,SKU-1",
  "A5,,2025-03-05 10:30,40,SKU-1",
  "A6,南城店,2025-03-06,50,$&$1"
].join("\n") + "\n";
// A column's menu as drawn: [its tools and 去掉这一列 (null: hidden), which of them are gray, the line hidden].
const v41gMenu = (page) => {
  const names = ["dataColumnMenuReplace", "dataColumnMenuStandardize", "dataColumnMenuFill", "dataColumnMenuAction"];
  return [names.map((id) => (isHidden(page, id) ? null : textOf(page, id))), names.map((id) => Boolean(page.elements.get(id).disabled)), isHidden(page, "dataColumnMenuLine")];
};
async function v41gPage({ language, text = V41G_TABLE, name = "t.csv" } = {}) {
  const page = await v410Page({ text, name, language });
  withFakeDataCells(page);
  v406Heads(page);
  page.evaluate('showModule("dataSection")');
  return page;
}
// A tool of a column's menu, pressed; the boxes of 查找替换, typed.
const v41gTool = (page, field, name) => { page.evaluate(`openDataColumnMenu(state.fields.indexOf(${JSON.stringify(field)}), { focus: false })`); page.fire(`dataColumnMenu${name}`, "click"); };
const v41gType = (page, { find, to, scope, whole, matchCase }) => {
  const set = (id, key, value) => { if (value !== undefined) page.elements.get(id)[key] = value; };
  set("dataReplaceFind", "value", find); set("dataReplaceWith", "value", to); set("dataReplaceScope", "value", scope);
  set("dataReplaceWhole", "checked", whole); set("dataReplaceCase", "checked", matchCase);
  page.fire("dataReplace", "input", {});
};
const v41gSamples = (page) => [...page.elements.get("dataBatchSamples").innerHTML.matchAll(/<li><button type="button" class="text-button" data-batch-line-row="(\d+)" data-batch-line-col="(\d+)">(.*?)<\/button><\/li>/g)].map((match) => [Number(match[1]), Number(match[2]), match[3]]);

test("v4.1.0 ⑥ (spec 5): a column's menu: 查找替换…, 统一写法… with the cells it would change (gray with none), 空格用上面一格填上…, a line, 去掉这一列; a removed column has 恢复这一列 alone; both languages", async () => {
  const page = await v41gPage();
  const open = (field) => { page.evaluate(`openDataColumnMenu(state.fields.indexOf(${JSON.stringify(field)}), { focus: false })`); return v41gMenu(page); };
  assert.deepEqual(open("门店"), [["查找替换…", "统一写法…（1 格）", "空格用上面一格填上…", "去掉这一列"], [false, false, false, false], false]);
  assert.deepEqual(open("日期")[0][1], "统一写法…（1 格）");
  assert.deepEqual(open("金额")[0][1], "统一写法…（2 格）");
  assert.deepEqual(open("编号"), [["查找替换…", "统一写法…（没有要改的格）", "空格用上面一格填上…", "去掉这一列"], [false, true, false, false], false]);
  page.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(v41gMenu(page)[0], ["Find and replace…", "Standardize… (no cells to change)", "Fill blanks from the cell above…", "Remove this column"]);
  page.evaluate('setInterfaceLanguage("zh"); closeDataColumnMenu({ focus: false }); applyTableStep({ kind: "dropField", field: "备注" })');
  assert.deepEqual(open("备注"), [[null, null, null, "恢复这一列"], [false, false, false, false], true]);
  // The count is the panel's and the step's.
  for (const [field, count] of [["门店", 1], ["金额", 2]]) {
    v41gTool(page, field, "Standardize");
    assert.deepEqual([page.evaluate("state.dataColumnMenu"), v41dPanel(page).title, v41dPanel(page).apply], [null, `统一写法：「${field}」`, `改这 ${count} 格`]);
  }
  // In index.html the tools come first, then the line, then 去掉这一列 and its note.
  assertInOrder(indexHtmlSource(), ['id="dataColumnMenuType"', 'id="dataColumnMenuTypeLine"', 'id="dataColumnMenuReplace"', 'id="dataColumnMenuStandardize"', 'id="dataColumnMenuFill"', 'id="dataColumnMenuLine"', 'id="dataColumnMenuAction"', 'id="dataColumnMenuNote"']);
});

test("v4.1.0 ⑥ (spec 5): ↑ ↓ Home End go through the menu's items and round, past a gray one; Esc still closes it", async () => {
  const page = await v41gPage();
  page.evaluate('openDataColumnMenu(0, { focus: false }); globalThis.__at = []; for (const name of ["Rename", "Type", "Replace", "Standardize", "Fill", "Action"]) dom["dataColumnMenu" + name].focus = () => __at.push(name)');
  const press = (key, from) => { page.evaluate(`handleDataColumnMenuKeydown({ key: "${key}", target: dom.dataColumnMenu${from}, preventDefault() {} })`); return v403(page, "__at.slice(-1)[0]"); };
  assert.deepEqual([press("ArrowDown", "Type"), press("ArrowDown", "Replace"), press("ArrowDown", "Fill"), press("ArrowDown", "Action"), press("ArrowUp", "Type"), press("ArrowUp", "Fill"), press("Home", "Action"), press("End", "Replace"), press("ArrowUp", "Rename"), press("ArrowDown", "Rename")], ["Replace", "Fill", "Action", "Rename", "Rename", "Replace", "Rename", "Action", "Action", "Type"]);
  press("Escape", "Action");
  assert.equal(isHidden(page, "dataColumnMenu"), true);
});

test("v4.1.0 ⑥ (spec 3): 查找替换 opens on its column with empty boxes; nothing to find, nothing to press; the cells found at once, the first five and the table's preview; one step of source replace, undone as one", async () => {
  const page = await v41gPage();
  v41gTool(page, "门店", "Replace");
  assert.deepEqual(v41dPanel(page), { open: true, title: "查找替换", notes: "删掉的行不找；不进统计的合计行也会换。", summary: "先写要查找的字。", apply: "替换这 0 格", disabled: true });
  assert.deepEqual([isHidden(page, "dataReplace"), page.elements.get("dataBatchTable").innerHTML, isHidden(page, "dataBatchSamples")], [false, "", true]);
  assert.match(page.elements.get("dataReplaceScope").innerHTML, /<option value="one" selected>「门店」这一列<\/option><option value="all">所有列<\/option>/);
  assert.equal(page.elements.get("dataReplaceWith").placeholder, "空着就是删掉这一段");
  v41gType(page, { find: "城店", to: "城" });
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).apply, v41dPanel(page).disabled], ["找到 4 格，替换算一步，可以撤销。", "替换这 4 格", false]);
  assert.deepEqual(v41gSamples(page), [[0, 1, "第 2 行「门店」东城店 → 东城"], [1, 1, "第 3 行「门店」东城店␣ → 东城␣"], [3, 1, "第 5 行「门店」西城店 → 西城"], [6, 1, "第 8 行「门店」南城店 → 南城"]]);
  assert.deepEqual(v41dPreview(page), [[0, 1, "东城店", "东城"], [1, 1, "东城店␣", "东城␣"], [3, 1, "西城店", "西城"], [6, 1, "南城店", "南城"]]);
  // Nothing found; the same text; nothing to find again.
  v41gType(page, { find: "北", to: "" });
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).disabled, v41gSamples(page), v41dPreview(page)], ["没有找到。", true, [], []]);
  v41gType(page, { find: "东城", to: "东城" });
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).disabled], ["换完和原来一样，没有要改的格。", true]);
  v41gType(page, { find: "" });
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).disabled], ["先写要查找的字。", true]);
  v41gType(page, { find: "城店", to: "城" });
  page.fire("dataBatchApply", "click");
  const step = v400Json(page, "state.editSteps[0]");
  assert.deepEqual([step.source, step.rule, step.cells.map((cell) => [cell.index, page.evaluate(`String(state.baseRows[${cell.index}]["门店"])`), cell.after])], ["replace", { v: 1, kind: "replace", fields: ["门店"], find: "城店", with: "城", whole: false, matchCase: false }, [[0, "东城店", "东城"], [1, "东城店 ", "东城 "], [3, "西城店", "西城"], [6, "南城店", "南城"]]]);
  assert.deepEqual([htmlText(page, "dataEditNotice"), v41dPanel(page).open, page.evaluate("state.editSteps.length")], ["替换了 4 格 · 撤销", false, 1]);
  page.fire("dataEditNotice", "click", { target: { closest: (selector) => (selector === "button[data-edit-undo]" ? { dataset: { editUndo: "true" } } : null) } });
  assert.equal(page.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true);
});

test("v4.1.0 ⑥ (spec 3): every column, 整格相同才换 and 区分大小写; the text is taken as it is written ($& and $1 too); more than five cells: the first five are named", async () => {
  const page = await v41gPage();
  v41gTool(page, "备注", "Replace");
  const count = (form) => { v41gType(page, form); return page.evaluate("state.dataBatch.count"); };
  const plain = { whole: false, matchCase: false, scope: "one" };
  assert.equal(count({ ...plain, find: "sku-1", to: "S" }), 4);
  assert.equal(count({ ...plain, find: "sku-1", matchCase: true }), 1);
  assert.equal(count({ ...plain, find: "sku-1", whole: true }), 3);
  assert.equal(count({ ...plain, find: "sku-1", whole: true, matchCase: true }), 0);
  assert.equal(page.elements.get("dataReplaceWith").placeholder, "（空值）");
  assert.equal(count({ ...plain, find: "5", scope: "one" }), 0);
  assert.equal(count({ ...plain, find: "5", to: "五", scope: "all" }), 10);
  assert.equal(v41gSamples(page).length, 5);
  assert.deepEqual(v400Json(page, "state.dataBatch.input.rule"), { v: 1, kind: "replace", fields: null, find: "5", with: "五", whole: false, matchCase: false });
  // $& and $1 are text, to find and to write.
  assert.equal(count({ ...plain, find: "$&", to: "$1$$" }), 1);
  page.fire("dataBatchApply", "click");
  assert.equal(page.evaluate('state.rows[6]["备注"]'), "$1$$$1");
  // Opened again: the boxes are empty, the ticks off, the column that of the menu.
  v41gTool(page, "编号", "Replace");
  assert.deepEqual(["dataReplaceFind", "dataReplaceWith"].map((id) => page.elements.get(id).value).concat(["dataReplaceWhole", "dataReplaceCase"].map((id) => page.elements.get(id).checked)), ["", "", false, false]);
  assert.deepEqual([page.elements.get("dataReplaceScope").value, page.evaluate("state.dataBatch.panel.field")], ["one", "编号"]);
});

test("v4.1.0 ⑥ (spec 3, U2): deleted rows are not searched; rows left out are replaced and counted in the sentence; the texts are escaped", async () => {
  const page = await v41gPage({ text: "编号,名,数\nA1,a<b>,1\nA2,a<b>,2\nA3,a<b>,3\nA4,c,4\n合计,a<b>,10\n" });
  page.evaluate('__keepTotals(); applyTableStep({ kind: "deleteRows", rows: [0] })');
  v41gTool(page, "名", "Replace");
  v41gType(page, { find: "<b>", to: "<i>" });
  assert.equal(v41dPanel(page).summary, "找到 3 格（其中 1 格在不进统计的合计行里），替换算一步，可以撤销。");
  for (const id of ["dataBatchSamples", "dataTable"]) assert.doesNotMatch(page.elements.get(id).innerHTML, /<b>|<i>/, id);
  assert.equal(v41gSamples(page)[0][2], "第 3 行「名」a&lt;b&gt; → a&lt;i&gt;");
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, 'getCurrentTable().rows.map((row) => row["名"])'), ["a<b>", "a<i>", "a<i>", "c", "a<i>"]);
});

test("v4.1.0 ⑥: a search goes to the page of the first cell found when the page shown has none, and stays when it has one; an example goes to its cell", async () => {
  const text = ["编号,名", ...Array.from({ length: 160 }, (_, i) => `R${i},${i === 2 || i === 120 ? "甲" : i === 130 ? "乙" : "丙"}`)].join("\n");
  const page = await v41gPage({ text });
  v41gTool(page, "名", "Replace");
  v41gType(page, { find: "乙", to: "x" });
  assert.equal(page.evaluate("state.dataPage"), 3);
  v41gType(page, { find: "甲" });
  assert.equal(page.evaluate("state.dataPage"), 3, "row 122 is on this page");
  v41gType(page, { find: "没有" });
  assert.equal(page.evaluate("state.dataPage"), 3);
  v41gType(page, { find: "甲" });
  page.fire("dataBatchSamples", "click", { target: { closest: (selector) => (selector === "button[data-batch-line-row]" ? { dataset: { batchLineRow: "2", batchLineCol: "1" } } : null) } });
  assert.deepEqual([page.evaluate("state.dataPage"), v400Json(page, "state.dataCell")], [1, { row: 2, col: 1 }]);
});

test("v4.1.0 ⑥ (spec 3): on a large table the search waits for a pause in the typing: 正在找…, nothing to press, only the last text looked for; a panel closed meanwhile stays closed", async () => {
  const fields = Array.from({ length: 101 }, (_, i) => `c${i}`);
  const page = await v41gPage({ text: [fields.join(","), ...Array.from({ length: 1000 }, (_, row) => fields.map((_, i) => `${row}x${i}`).join(","))].join("\n") });
  v41gTool(page, "c0", "Replace");
  // One column, 1,000 cells: at once.
  v41gType(page, { find: "9x0", to: "y" });
  assert.equal(page.evaluate("state.dataBatch.count"), 100);
  page.evaluate("globalThis.__looked = []; const __rule = computeRuleStep; computeRuleStep = (rule, ...rest) => { __looked.push(rule.find); return __rule(rule, ...rest); }");
  v41gType(page, { find: "8x10", scope: "all" });
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).disabled, v41gSamples(page), v400Json(page, "__looked"), page.evaluate("applyDataBatch()")], ["正在找…", true, [], [], null]);
  v41gType(page, { find: "8x100" });
  await v410Wait(() => !page.evaluate("state.dataBatch.looking"), "the search");
  assert.deepEqual([v41dPanel(page).summary, v400Json(page, "__looked")], ["找到 100 格，替换算一步，可以撤销。", ["8x100"]]);
  v41gType(page, { find: "7x1" });
  v41dEsc(page);
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.deepEqual([page.evaluate("state.dataBatch"), v41dPanel(page).open, v400Json(page, "__looked.length")], [null, false, 1]);
});

test("v4.1.0 ⑥ (contract 26): a switch of the language writes the tools' panels again and keeps the boxes, the column and the ticks", async () => {
  const page = await v41gPage();
  v41gTool(page, "门店", "Replace");
  v41gType(page, { find: "城店", to: "城", scope: "all" });
  page.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual([v41dPanel(page).title, v41dPanel(page).summary, v41dPanel(page).apply], ["Find and replace", "Found 4 cells. Replacing is one step; you can undo it.", "Replace in these 4 cells"]);
  assert.match(page.elements.get("dataReplaceScope").innerHTML, /<option value="one">Column “门店”<\/option><option value="all" selected>All columns<\/option>/);
  assert.deepEqual(["dataReplaceFind", "dataReplaceWith", "dataReplaceScope"].map((id) => page.elements.get(id).value), ["城店", "城", "all"]);
  assert.equal(v41gSamples(page)[0][2], "Row 2, “门店”: 东城店 → 东城");
  page.evaluate("closeDataBatch(); openDataStandardize()");
  v41dTick(page, 0, false);
  page.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual([standardizeRowsShown(page).map((row) => [row[0], row[1]]), v41dPanel(page).title], [[[false, "金额"], [true, "门店"], [true, "日期"]], "统一写法"]);
});

test("v4.1.0 ⑥ (spec 2.5): 统一写法 makes one step of the columns ticked: the rule names them in the table's order; a column alone from its menu", async () => {
  const page = await v41gPage({ text: "金额,店,日期,记\n\"1,000\",东 ,2025/3/1,a\n20,N/A,2025-03-02,b\nN/A,西,2025-03-03,c\n30,西,2025-03-04,d\n40,西,2025-03-05,e\n50,西,2025-03-06,f\n" });
  page.evaluate('showModule("dataSection")');
  page.fire("dataStandardize", "click");
  assert.deepEqual(standardizeRowsShown(page).map((row) => [row[0], row[1], row[2], row[5]]), [[true, "金额", "数字 1 格", "第 2 行"], [true, "店", "首尾空格 1 格", "第 2 行"], [true, "日期", "日期 1 格", "第 2 行"]]);
  v41dTick(page, 2, false);
  assert.deepEqual([v41dPanel(page).summary, v41dPreview(page).length], ["将改 2 格，算一步，可以撤销。", 2]);
  page.fire("dataBatchApply", "click");
  const step = v400Json(page, "state.editSteps[0]");
  assert.deepEqual([step.source, step.rule], ["standardize", { v: 1, kind: "standardize", fields: ["金额", "店"] }]);
  assert.deepEqual(step.cells.map((cell) => [cell.index, cell.field, cell.after]), [[0, "金额", "1000"], [0, "店", "东"]]);
  v41gTool(page, "日期", "Standardize");
  assert.deepEqual(standardizeRowsShown(page).map((row) => row[1]), ["日期"]);
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, "state.editSteps[1].rule"), { v: 1, kind: "standardize", fields: ["日期"] });
  assert.equal(htmlText(page, "dataEditNotice"), "统一写法改了 1 格 · 撤销");
});

test("v4.1.0 ⑥ (spec 5): 空格用上面一格填上: the blanks filled, the first five named, the blanks at the top said; one step of source fill", async () => {
  const page = await v41gPage({ text: "部门,人\n,甲\n销售,乙\n,丙\n ,丁\n财务,戊\n,己\n" });
  v41gTool(page, "部门", "Fill");
  assert.deepEqual(v41dPanel(page), { open: true, title: "空格用上面一格填上：「部门」", notes: "最上面 1 格的上面没有内容，留空。", summary: "将填 3 格，算一步，可以撤销。", apply: "填上这 3 格", disabled: false });
  assert.deepEqual(v41gSamples(page).map((sample) => [sample[0], sample[2]]), [[2, "第 4 行「部门」（空值） → 销售"], [3, "第 5 行「部门」␣ → 销售"], [5, "第 7 行「部门」（空值） → 财务"]]);
  assert.deepEqual([isHidden(page, "dataReplace"), page.elements.get("dataBatchTable").innerHTML], [true, ""]);
  page.fire("dataBatchApply", "click");
  assert.deepEqual(v400Json(page, "[state.editSteps[0].source, state.editSteps[0].rule, state.rows.map((row) => row[\"部门\"])]"), ["fill", { v: 1, kind: "fillDown", field: "部门" }, ["", "销售", "销售", "销售", "财务", "财务"]]);
  assert.equal(htmlText(page, "dataEditNotice"), "填上了 3 格 · 撤销");
  // Nothing to fill.
  v41gTool(page, "人", "Fill");
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).apply, v41dPanel(page).disabled], ["没有要填的空格。", "填上这 0 格", true]);
});

test("v4.1.0 ⑥ (spec 3, 6.3): the tools ask over 200,000 cells and refuse over 3,000,000 by the one judgment, the sentence of the size first", async () => {
  const page = await v41gPage();
  page.evaluate('judgeStepSize = (count) => (count > 3 ? "ask" : "ok")');
  v41gTool(page, "门店", "Replace");
  v41gType(page, { find: "城店", to: "城" });
  assert.equal(page.evaluate("applyDataBatch()"), null);
  assert.deepEqual([v41dPanel(page).summary, isHidden(page, "dataBatchAskConfirm"), page.evaluate("state.editSteps.length")], ["要改 4 格，确定吗？", false, 0]);
  // Typing again takes the question back.
  v41gType(page, { find: "东城店" });
  assert.deepEqual([v41dPanel(page).summary, isHidden(page, "dataBatchAskConfirm")], ["找到 2 格，替换算一步，可以撤销。", true]);
  v41gType(page, { find: "城店" });
  page.fire("dataBatchApply", "click");
  page.fire("dataBatchAskConfirm", "click");
  assert.equal(page.evaluate("state.editSteps.length"), 1);
  page.evaluate('judgeStepSize = (count) => (count > 2 ? "refuse" : "ok")');
  v41gTool(page, "门店", "Fill");
  assert.deepEqual([v41dPanel(page).summary, v41dPanel(page).disabled], ["要改 3 格。一次最多改 300 万格。先去掉用不到的列，或者分几列做。", true]);
});

test("v4.1.0 ⑥: Esc or 取消 goes back to the column's name, from 统一写法… to its button; nothing changed", async () => {
  const page = await v41gPage();
  page.evaluate("globalThis.__back = 0; dom.dataStandardize.focus = () => { __back += 1; }");
  page.evaluate("__cells.log.length = 0");
  v41gTool(page, "日期", "Replace");
  v41dEsc(page);
  assert.deepEqual(v403(page, '__cells.log.filter((line) => line.startsWith("head"))'), ['head 2 focus {"preventScroll":true}']);
  page.fire("dataStandardize", "click");
  page.fire("dataBatchCancel", "click");
  assert.deepEqual([page.evaluate("__back"), v41dPanel(page).open, page.evaluate("state.editSteps.length")], [1, false, 0]);
});

test("v4.1.0 ⑥: while changes wait a tool checks them first and opens on the checked table; the menu names no number meanwhile", async () => {
  const page = await v41gPage();
  page.evaluate("shouldBatchEdits = () => true");
  page.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 2, field: "门店", value: " 北城店" }] })');
  page.evaluate('openDataColumnMenu(1, { focus: false })');
  assert.equal(v41gMenu(page)[0][1], "统一写法…");
  page.fire("dataColumnMenuStandardize", "click");
  assert.equal(page.evaluate("state.dataBatch"), null);
  await v410Wait(() => page.evaluate("Boolean(state.dataBatch)"), "the panel after the check");
  assert.equal(page.evaluate("state.recheckPending"), null);
  assert.deepEqual([v41dPanel(page).title, v41dPanel(page).apply], ["统一写法：「门店」", "改这 2 格"]);
});

test("v4.1.0 ⑥: another file while a panel is open closes it on the page too, whatever opened it (found in ⑥, there since ③)", async () => {
  const page = await v410Page({ text: V41D_TABLE });
  const closed = () => [isHidden(page, "dataBatch"), textOf(page, "dataBatchTitle"), page.elements.get("dataBatchTable").innerHTML, textOf(page, "dataBatchSummary"), textOf(page, "dataBatchApply")];
  for (const open of [() => checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" }), () => page.fire("dataStandardize", "click")]) {
    open();
    assert.equal(closed()[0], false);
    put(page.context, "__file", v410File("另一份.csv", V41D_TABLE));
    await page.evaluate("parseDataFile(__file)");
    assert.deepEqual([page.evaluate("state.dataBatch"), ...closed()], [null, true, "", "", "", ""]);
  }
});
const v41hCopy = (page) => {
  const out = { stopped: false, set: [] };
  page.fire("dataCellInput", "copy", { clipboardData: { setData: (type, text) => out.set.push([type, text]) }, preventDefault() { out.stopped = true; } });
  return out;
};
const v41hTable = (page) => v400Json(page, "getDataAreaRows().map((row) => state.fields.map((field) => row[field] ?? \"\"))");
const v41hNotice = (page) => [htmlText(page, "dataEditNotice"), textOf(page, "dataEditMessage")];
const v41hAnswer = (page, word) => page.fire("dataEditNotice", "click", { target: { closest: (selector) => (selector === "button[data-paste-ask]" ? { dataset: { pasteAsk: word } } : null) } });

test("v4.1.0 ⑦ (spec 4): cells copied in Excel go right and down from the selected cell, one step of source paste without a rule; the cell stays selected, 撤销 takes it back", async () => {
  const page = await v41hPage();
  assert.equal(v41hPaste(page, "X1\t100\r\nX2\t200\r\nX3\t300\r\n"), true);
  assert.deepEqual(v41hTable(page), [["1", "x", "10", "p"], ["2", "X1", "100", "q"], ["3", "X2", "200", "r"], ["4", "X3", "300", "s"], ["5", "v", "50", "t"]]);
  assert.deepEqual(v400Json(page, "[state.editSteps.length, state.editSteps[0].source, state.editSteps[0].rule, state.editSteps[0].kind, state.dataCell, state.dataCellEdit]"), [1, "paste", null, "cells", { row: 1, col: 1 }, null]);
  assert.deepEqual(v41hNotice(page), ["粘贴了 3 行 × 2 列（6 格） · 撤销", ""]);
  page.fire("dataEditNotice", "click", { target: { closest: (selector) => (selector === "button[data-edit-undo]" ? { dataset: { editUndo: "true" } } : null) } });
  assert.equal(page.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true);
  // The page binds both on the input that is always in the selected cell.
  assert.deepEqual(["paste", "copy"].map((type) => (page.listeners.get(page.elements.get("dataCellInput")) || []).filter(([kind]) => kind === type).length), [1, 1]);
});

test("v4.1.0 ⑦ (spec 4): what is past the table is said: rows added at the end, columns not pasted, both; in both languages", async () => {
  const page = await v41hPage({ cell: [3, 2] });
  v41hPaste(page, "1\t2\r\n3\t4\r\n5\t6\r\n");
  assert.equal(v41hNotice(page)[0], "粘贴了 3 行 × 2 列（6 格），其中 1 行加在末尾 · 撤销");
  assert.deepEqual(v41hTable(page).slice(3), [["4", "w", "1", "2"], ["5", "v", "3", "4"], ["", "", "5", "6"]]);
  page.evaluate('undoTableStep(); selectDataCell(3, 2); setInterfaceLanguage("en")');
  v41hPaste(page, "1\t2\r\n3\t4\r\n5\t6\r\n");
  assert.equal(v41hNotice(page)[0], "Pasted 3 rows × 2 columns (6 cells); 1 row added at the end · Undo");
  page.evaluate('setInterfaceLanguage("zh")');
  assert.equal(v41hNotice(page)[0], "粘贴了 3 行 × 2 列（6 格），其中 1 行加在末尾 · 撤销");
  page.evaluate("undoTableStep(); selectDataCell(0, 3)");
  v41hPaste(page, "1\t2\t3\r\n");
  assert.equal(v41hNotice(page)[0], "粘贴了 1 行 × 1 列（1 格）。超出表格的 2 列没有粘贴（这里不能加列）。 · 撤销");
  page.evaluate("undoTableStep(); selectDataCell(4, 3)");
  v41hPaste(page, "1\t2\r\n3\t4\r\n5\t6\r\n");
  assert.equal(v41hNotice(page)[0], "粘贴了 3 行 × 1 列（3 格），其中 2 行加在末尾。超出表格的 1 列没有粘贴（这里不能加列）。 · 撤销");
  page.evaluate('setInterfaceLanguage("en")');
  assert.equal(v41hNotice(page)[0], "Pasted 3 rows × 1 column (3 cells); 2 rows added at the end. 1 column past the edge of the table was not pasted (columns cannot be added here). · Undo");
});

test("v4.1.0 ⑦ (spec 4): a removed column is passed over and said; deleted rows are filled", async () => {
  const page = await v41hPage();
  page.evaluate('applyTableStep({ kind: "dropField", field: "c" }); applyTableStep({ kind: "deleteRows", rows: [2] }); selectDataCell(1, 1)');
  v41hPaste(page, "A\tB\tC\r\nD\tE\tF\r\n");
  assert.equal(v41hNotice(page)[0], "粘贴了 2 行 × 3 列（4 格）。落在去掉的列上的 2 格没有粘贴。 · 撤销");
  assert.deepEqual(v41hTable(page).slice(1, 3), [["2", "A", "20", "C"], ["3", "D", "30", "F"]]);
  assert.equal(page.evaluate("state.deletedRows.has(2)"), true);
  const steps = () => page.evaluate("state.editPosition");
  const before = steps();
  // Nothing but the removed column: one cell says what typing there says, more say how many.
  page.evaluate("selectDataCell(0, 2)");
  v41hPaste(page, "only\r\n");
  assert.deepEqual([steps(), textOf(page, "dataEditMessage")], [before, page.evaluate('formatDataCellDropped("c")')]);
  v41hPaste(page, "one\r\ntwo\r\n");
  assert.deepEqual([steps(), textOf(page, "dataEditMessage")], [before, "落在去掉的列上的 2 格没有粘贴。"]);
});

test("v4.1.0 ⑦ (spec 4): one cell goes into the selected cell; quotes, commas, line breaks, blanks, an empty last column and a lone blank are read as Excel writes them", async () => {
  const page = await v41hPage();
  const cellNow = (row, col) => v41hTable(page)[row][col];
  v41hPaste(page, "one\r\n");
  assert.deepEqual([cellNow(1, 1), v41hNotice(page)[0], page.evaluate("state.editPosition")], ["one", "粘贴了 1 格 · 撤销", 1]);
  v41hPaste(page, "\"a \"\"b\"\", c\nd\"\tz\r\n");
  assert.deepEqual([cellNow(1, 1), cellNow(1, 2)], ["a \"b\", c\nd", "z"]);
  // A blank in the middle, an empty last column.
  v41hPaste(page, "1\t\t\r\n\t2\t\r\n");
  assert.deepEqual(v41hTable(page).slice(1, 3), [["2", "1", "", ""], ["3", "", "2", ""]]);
  assert.equal(v41hNotice(page)[0], "粘贴了 2 行 × 3 列（6 格） · 撤销");
  // A blank cell copied in Excel is a lone line break: the cell is cleared.
  page.evaluate("selectDataCell(0, 1)");
  v41hPaste(page, "\r\n");
  assert.equal(cellNow(0, 1), "");
  // The same text: no step, and it is said.
  const steps = page.evaluate("state.editPosition");
  v41hPaste(page, "\r\n");
  assert.deepEqual([page.evaluate("state.editPosition"), textOf(page, "dataEditMessage")], [steps, "粘贴的内容和原来一样，没有要改的格。"]);
});

test("v4.1.0 ⑦ (spec 4, appendix D 4): nothing is pasted from an empty clipboard, while an IME composes, or in the editor (the browser's own paste)", async () => {
  const page = await v41hPage();
  assert.equal(v41hPaste(page, ""), true, "the browser puts nothing in the input either");
  page.fire("dataCellInput", "compositionstart");
  assert.equal(v41hPaste(page, "x\ty\r\n"), false);
  assert.equal(v41hCopy(page).stopped, false);
  page.elements.get("dataCellInput").value = "";
  page.fire("dataCellInput", "compositionend");
  assert.equal(v41hPaste(page, "x\ty\r\n", { clipboardData: undefined }), false);
  page.evaluate("startDataCellEdit(1, 1)");
  assert.equal(v41hPaste(page, "x\ty\r\n"), false);
  assert.deepEqual(v400Json(page, "[state.editPosition, Boolean(state.dataCellEdit)]"), [0, true]);
  page.evaluate("state.dataCellEdit = null");
  assert.equal(v41hPaste(page, "x\ty\r\n"), true);
  assert.equal(page.evaluate("state.editPosition"), 1);
  // Without a selected cell there is nowhere to paste.
  page.evaluate("state.dataCell = null");
  assert.equal(v41hPaste(page, "x\ty\r\n"), false);
});

test("v4.1.0 ⑦ (spec 4): Ctrl / ⌘+C copies the selected cell's text, in quotes as Excel writes it when it has breaks, tabs or quotes; pasted back it is one cell; a blank cell copies Excel's line break", async () => {
  const page = await v41hPage({ text: "a,b\n\" 1,200 \nx\ty\",p\n,q\n\"\"\"z\"\"\",r\n", cell: [0, 0] });
  assert.deepEqual(v41hCopy(page), { stopped: true, set: [["text/plain", "\" 1,200 \nx\ty\""]] });
  page.evaluate("selectDataCell(1, 1)");
  // The clipboard of Windows gives the line break as \r\n.
  v41hPaste(page, "\" 1,200 \r\nx\ty\"");
  assert.deepEqual(v41hTable(page), [[" 1,200 \nx\ty", "p"], ["", " 1,200 \nx\ty"], ["\"z\"", "r"]]);
  page.evaluate("undoTableStep(); selectDataCell(2, 0)");
  assert.deepEqual(v41hCopy(page).set, [["text/plain", "\"\"\"z\"\"\""]]);
  page.evaluate("selectDataCell(1, 1)");
  v41hPaste(page, "\"\"\"z\"\"\"");
  assert.equal(v41hTable(page)[1][1], "\"z\"");
  page.evaluate("selectDataCell(1, 0)");
  assert.deepEqual(v41hCopy(page).set, [["text/plain", "\r\n"]]);
  // Copied elsewhere since: read as Excel writes it.
  v41hPaste(page, "1\t2\r\n");
  assert.deepEqual(v41hTable(page)[1], ["1", "2"]);
  // Another file: the text copied before is no cell of it.
  page.evaluate("resetEditState()");
  assert.equal(page.evaluate("state.dataCellCopied"), null);
});

test("v4.1.0 ⑦b (spec 4): a copied cell with a line break, a tab or a quote is written in quotes, its quotes twice; any other as it is; read back by Excel's rules it is the same one cell", async () => {
  const quoted = [["first\nsecond", "\"first\nsecond\""], ["a\tb", "\"a\tb\""], ["he said \"good\"", "\"he said \"\"good\"\"\""], ["\"", "\"\"\"\""], ["a\rb", "\"a\rb\""], ["\n", "\"\n\""], ["\"q\"\n\t\"", "\"\"\"q\"\"\n\t\"\"\""]];
  const plain = ["1,200.00 ", " ", "a, b; c", "it's", "=1+1", "0012"];
  const csv = (value) => `"${value.replace(/"/g, "\"\"")}"`;
  const values = [...quoted.map(([value]) => value), ...plain];
  const page = await v41hPage({ text: `a,b\n${values.map((value) => `${csv(value)},k`).join("\n")}\n`, cell: [0, 0] });
  assert.deepEqual(v41hTable(page).map((row) => row[0]), values, "the table holds the texts as written");
  values.forEach((value, index) => {
    page.evaluate(`selectDataCell(${index}, 0)`);
    const [[type, text]] = v41hCopy(page).set;
    assert.deepEqual([type, text], ["text/plain", quoted[index] ? quoted[index][1] : value]);
    // Not remembered (another tab, a page loaded again), with and without the line break Excel adds: one cell, by the rules alone.
    page.evaluate("state.dataCellCopied = null");
    [text, `${text}\r\n`].forEach((given) => {
      page.evaluate("selectDataCell(0, 1)");
      v41hPaste(page, given);
      assert.deepEqual(v41hTable(page).map((row) => row[1]), [value, ...values.slice(1).map(() => "k")]);
      page.evaluate("if (state.editPosition) undoTableStep()");
    });
  });
});

test("v4.1.0 ⑦: a formula error cell copies its error text", async () => {
  const scope = await importStage3Fixture("en-formula-errors.xlsx");
  withFakeDataCells(scope);
  const [row, field, text] = v400Json(scope, 'state.rows.flatMap((row, index) => state.fields.filter((field) => ruleFormulaErrorOf(row, field)).map((field) => [index, field, ruleFormulaErrorOf(row, field)]))[0]');
  put(scope.context, "__set", []);
  scope.evaluate(`selectDataCell(${row}, state.fields.indexOf(${JSON.stringify(field)})); handleDataCellCopy({ clipboardData: { setData: (type, text) => __set.push(text) }, preventDefault() {} })`);
  assert.match(text, /^#/);
  assert.deepEqual(v400Json(scope, "__set"), [text]);
});

test("v4.1.0 ⑦ (spec 4, 6.3): more than 200,000 cells asks over the table first (确定, 不粘贴了, Esc), more than 3,000,000 is refused, by the one judgment", async () => {
  const page = await v41hPage();
  page.evaluate('judgeStepSize = (count) => (count > 5 ? "refuse" : count > 2 ? "ask" : "ok")');
  v41hPaste(page, "1\t2\r\n3\t4\r\n");
  assert.deepEqual([v41hNotice(page), page.evaluate("state.editPosition")], [["要粘贴 4 格，确定吗？ 确定 不粘贴了", ""], 0]);
  page.evaluate('setInterfaceLanguage("en")');
  assert.equal(v41hNotice(page)[0], "Paste 4 cells? Paste Do not paste");
  page.evaluate('setInterfaceLanguage("zh")');
  v41hAnswer(page, "no");
  assert.deepEqual([v41hNotice(page)[0], isHidden(page, "dataEditNotice"), page.evaluate("state.editPosition")], ["", true, 0]);
  v41hPaste(page, "1\t2\r\n3\t4\r\n");
  page.fire("dataEditNotice", "keydown", { key: "Escape", preventDefault() {} });
  assert.deepEqual([v41hNotice(page)[0], page.evaluate("state.editPosition")], ["", 0]);
  v41hPaste(page, "1\t2\r\n3\t4\r\n");
  v41hAnswer(page, "yes");
  assert.deepEqual([v41hNotice(page)[0], page.evaluate("state.editPosition"), v41hTable(page)[2]], ["粘贴了 2 行 × 2 列（4 格） · 撤销", 1, ["3", "3", "4", "r"]]);
  // A change made meanwhile takes the question away.
  page.evaluate("selectDataCell(0, 0)");
  v41hPaste(page, "1\t2\r\n3\t4\r\n");
  page.evaluate("undoTableStep()");
  assert.doesNotMatch(v41hNotice(page)[0], /确定/);
  v41hAnswer(page, "yes");
  assert.equal(page.evaluate("state.editPosition"), 0);
  v41hPaste(page, "1\t2\t3\r\n3\t4\t5\r\n");
  assert.deepEqual([page.evaluate("state.editPosition"), textOf(page, "dataEditMessage")], [0, "要改 6 格。一次最多改 300 万格。先去掉用不到的列，或者分几列做。"]);
});

// ---- 一起改… of the writings that may be real values (v4.4.0) ----
test("v4.4.0 ② maybe: 其他发现's 一起改… lists only the writings that may be real, none ticked; the card's lists both kinds; one ticked changes exactly its cells in one step; 取消 comes back to its button", async () => {
  const rows = Array.from({ length: 16 }, (_, index) => [`n${index}`, index === 2 || index === 5 ? "N/A" : index === 3 || index === 8 || index === 9 ? "-" : 100 + index, index === 4 ? "无" : index === 6 ? "/" : `备${index % 3}`]);
  const page = await v410Page({ text: csvOfRows(["名称", "金额", "备注"], rows) });
  const finding = () => v400Json(page, 'state.checkupOthers.find((item) => item.kind === "maybe")');
  const position = page.evaluate('state.checkupOthers.findIndex((item) => item.kind === "maybe")');
  const html = page.elements.get("checkupOthersList").innerHTML;
  // The line is not one button any more: 去核对 as before, and 一起改….
  assert.match(html, new RegExp(`<div class="checkup-finding is-pair" data-checkup-finding="${position}"><b class="checkup-finding-title">.*?<span class="finding-pair"><button type="button" class="finding-go" data-checkup-finding="${position}" aria-label="去核对：[^"]+">去核对</button><button type="button" class="finding-go" data-finding-batch="${position}" aria-label="一起改：[^"]+">一起改…</button></span></div>`));
  const open = () => page.evaluate(`handleCheckupFindingClick({ target: { closest: () => ({ dataset: { findingBatch: "${position}" } }) } })`);
  open();
  assert.equal(page.context.document.body.dataset.module, "dataSection");
  assert.deepEqual(v41dRows(page).map(([ticked, field, text, count]) => [ticked, field, text.split(" ")[0], count]), [[false, "金额", "-", "3"], [false, "备注", "无", "1"], [false, "备注", "/", "1"]]);
  assert.deepEqual(v41dPanel(page), { open: true, title: "一起改：像是空值的写法", notes: "", summary: "先勾上要改的。", apply: "改这 0 格", disabled: true });
  assert.deepEqual(v41dPreview(page), []);
  // 取消 and Esc: the first page, the focus on this button, not on the card's.
  page.evaluate('globalThis.__asked = []; dom.checkupOthersList.querySelector = (selector) => ({ focus() { __asked.push(selector); } })');
  v41dEsc(page);
  assert.deepEqual([page.context.document.body.dataset.module, v400Json(page, "__asked")], ["overviewSection", ["button[data-finding-batch]"]]);
  // From the card: both kinds, the common ones ticked.
  checkupClick(page, { checkupAction: "batch", checkupKind: "placeholder" });
  assert.deepEqual(v41dRows(page).map((row) => [row[0], row[2].split(" ")[0]]), [[true, "N/A"], [false, "-"], [false, "无"], [false, "/"]]);
  page.evaluate("closeDataBatch()");
  // One writing: its three cells, one step, and back.
  open();
  v41dTick(page, 0, true);
  assert.equal(v41dPanel(page).summary, "将改 3 格，算一步，可以撤销。");
  v41dTick(page, 0, false);
  assert.equal(v41dPanel(page).summary, "先勾上要改的。");
  v41dTick(page, 0, true);
  page.evaluate("applyDataBatch()");
  assert.deepEqual(v400Json(page, 'state.rows.flatMap((row, index) => (row !== state.baseRows[index] ? [[index, row["金额"], row["备注"] === state.baseRows[index]["备注"]]] : []))'), [[3, "", true], [8, "", true], [9, "", true]]);
  assert.equal(page.evaluate('state.rows.filter((row) => row["金额"] === "N/A").length'), 2);
  assert.equal(page.evaluate("state.editPosition"), 1);
  page.evaluate("undoTableStep()");
  assert.equal(page.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true);
  assert.equal(finding().entries.length, 3);
  // English.
  page.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  open();
  assert.equal(v41dPanel(page).summary, "Tick what to change first.");
});

test("v4.4.0 ② maybe: the note says how many are on 认不出's card too, and follows 不用改 there; those cells are not in the panel", async () => {
  const note = (scope) => scope.evaluate('describeFinding(state.checkupOthers.find((item) => item.kind === "maybe")).note');
  const rows = Array.from({ length: 24 }, (_, index) => [`n${index}`, index === 3 || index === 8 || index === 9 ? "-" : index === 12 ? "约300" : 100 + index, index === 4 ? "无" : `备${index % 3}`]);
  const page = await v410Page({ text: csvOfRows(["名称", "金额", "备注"], rows) });
  // Three in the number column (约300 there is no such writing), one in a text column.
  assert.equal(note(page), "可能就是正常内容，也可能表示没有填；其中 3 个上面“认不出”里也有");
  page.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.equal(note(page), "may be real content, or may mean blank; 3 of them also listed above as not recognized");
  page.evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  const counts = () => { page.evaluate('openDataBatch("placeholder", { module: "overviewSection", kind: "placeholder", tier: "maybe" })'); const found = v41dRows(page).map((row) => [row[1], row[3]]); page.evaluate("closeDataBatch()"); return found; };
  assert.deepEqual(counts(), [["金额", "3"], ["备注", "1"]]);
  // One kept on 认不出's card.
  page.evaluate('keepPlaces("conversion", [{ index: 8, field: "金额" }])');
  assert.equal(note(page), "可能就是正常内容，也可能表示没有填；其中 2 个上面“认不出”里也有");
  assert.deepEqual(counts(), [["金额", "2"], ["备注", "1"]]);
  page.evaluate('keepPlaces("conversion")');
  assert.equal(note(page), "可能就是正常内容，也可能表示没有填");
  assert.deepEqual(counts(), [["备注", "1"]]);
  page.evaluate('remindPlaces("conversion")');
  assert.equal(note(page), "可能就是正常内容，也可能表示没有填；其中 3 个上面“认不出”里也有");
  // Only in a text column: nothing about 认不出. Only in a number column: all of them.
  const text = await v410Page({ text: csvOfRows(["名称", "备注"], Array.from({ length: 12 }, (_, index) => [`n${index}`, index === 4 ? "无" : `备${index % 3}`])) });
  assert.equal(note(text), "可能就是正常内容，也可能表示没有填");
  const number = await v410Page({ text: csvOfRows(["名称", "金额"], Array.from({ length: 12 }, (_, index) => [`n${index}`, index === 4 ? "-" : index * 3])) });
  assert.equal(note(number), "可能就是正常内容，也可能表示没有填；上面“认不出”里也有");
});

test("v4.4.0 fix maybe: with nothing left for 一起改… the line is one button to the cells, and 重新提醒 brings the two buttons back", async () => {
  const page = await importRepoFile("tests/fixtures/checkup/messy.csv", { language: "zh" });
  const position = page.evaluate('state.checkupOthers.findIndex((item) => item.kind === "maybe")');
  const html = () => page.elements.get("checkupOthersList").innerHTML;
  const pair = () => [html().includes(`<div class="checkup-finding is-pair" data-checkup-finding="${position}">`), html().includes("data-finding-batch")];
  const lines = () => page.evaluate('buildBatchPanel("placeholder", null, createKeptCheck("placeholder"), "maybe").rows.length');
  const whole = new RegExp(`<button type="button" class="checkup-finding" data-checkup-finding="${position}"><b class="checkup-finding-title">「金额」里有 4 个「-」</b>.*?<span class="checkup-finding-go">去核对</span></button>`);
  assert.deepEqual([pair(), lines()], [[true, true], 1]);
  // One of the four kept: three are left to change.
  const first = page.evaluate('state.checkupSummary.kinds.find((item) => item.kind === "conversion").cells.find((cell) => cell.key === "-").index');
  page.evaluate(`keepPlaces("conversion", [{ index: ${first}, field: "金额" }])`);
  assert.deepEqual([pair(), lines()], [[true, true], 1]);
  // All of the card.
  page.evaluate('keepPlaces("conversion")');
  assert.deepEqual([pair(), lines()], [[false, false], 0]);
  assert.match(html(), whole);
  page.evaluate('setInterfaceLanguage("en"); rerenderForLanguage()');
  assert.deepEqual(pair(), [false, false]);
  page.evaluate('setInterfaceLanguage("zh"); rerenderForLanguage()');
  // The line still goes to the four cells.
  page.evaluate(`handleCheckupFindingClick({ target: { closest: () => ({ dataset: { checkupFinding: "${position}" } }) } })`);
  assert.deepEqual([page.context.document.body.dataset.module, page.evaluate("state.dataJump.items.length")], ["dataSection", 4]);
  page.evaluate('remindPlaces("conversion")');
  assert.deepEqual([pair(), lines()], [[true, true], 1]);
  // Gone with the file.
  page.evaluate("resetAnalysisState()");
  assert.equal(page.evaluate("state.maybeBatch"), false);
});
