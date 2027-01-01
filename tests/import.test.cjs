// 导入：CSV、Excel、表头、行号、读取时的疑问、换工作表。
const {
  test, assert, path, createScriptContext, XLSX, Papa, fs, crypto, indexHtmlSource, put, buildXlsxBuffer,
  createExcelContext, importXlsxSheet, statisticsCard, statisticsFacts, assertInOrder, reportOf, STAGE3_FIXTURES,
  importStage3Fixture, importedSummary, importWorkbookFile, STORE_HEADER_NOTE, importCsvFile, repoFile, knownIssues,
  buildErrorWorkbook, formulaErrors, buildCellSheetBuffer, textOf, ENGLISH_BAD, englishScenarioCsv,
  importCsvInLanguage, elementTexts, countXlsxReads, putWorkbookFile, V321_GOOD_ROWS, v321ImportSheet
} = require("./helpers.cjs");


function profileSummary(evaluate) {
  return JSON.parse(evaluate("JSON.stringify(state.profiles.map((profile) => [profile.field, profile.typeKey, profile.numericFormat]))"));
}

test("CSV encoding and parsed rows preserve Chinese headers and values", () => {
  const { context, evaluate } = createScriptContext();
  const csvText = "姓名,城市,成绩\n张三,上海,90";
  const utf8Bytes = Array.from(new TextEncoder().encode(csvText));

  assert.equal(
    evaluate(`decodeCsvBuffer(new Uint8Array(${JSON.stringify(utf8Bytes)}).buffer, "utf-8").text`),
    csvText
  );

  const papaStub = {
    parse(text, options) {
      if (options.header === false) {
        // The second, line-number pass: one synchronous step per line, like PapaParse.
        let cursor = 0;
        text.split("\n").forEach((line) => {
          cursor = Math.min(text.length, cursor + line.length + 1);
          options.step({ data: line.split(","), errors: [], meta: { cursor } });
        });
        return;
      }
      context.__papaOptions = {
        header: options.header,
        skipEmptyLines: options.skipEmptyLines,
        preview: options.preview,
        worker: options.worker,
        hasHeaderTransform: typeof options.transformHeader === "function"
      };
      const [headerLine, ...dataLines] = text.split(/\r?\n/);
      const fields = headerLine.split(",").map(options.transformHeader);
      const data = dataLines.filter(Boolean).map((line) => {
        const values = line.split(",");
        return Object.fromEntries(fields.map((field, index) => [field, values[index] ?? ""]));
      });
      options.complete({ errors: [], meta: { fields }, data });
    }
  };
  context.Papa = papaStub;
  context.window.Papa = papaStub;

  const importId = evaluate("beginImport()");
  put(context, "__importId", importId);
  put(context, "__csvText", `${csvText}\n`);
  evaluate('parseCsvText(__csvText, "中文成绩.csv", __importId)');

  assert.equal(context.__papaOptions.header, true);
  assert.equal(context.__papaOptions.skipEmptyLines, true);
  assert.equal(context.__papaOptions.preview, 100001);
  assert.equal(context.__papaOptions.worker, false);
  assert.equal(context.__papaOptions.hasHeaderTransform, true);
  assert.equal(evaluate("state.rows.length"), 1);
  assert.equal(evaluate('state.fields.join(",")'), "姓名,城市,成绩");
  assert.equal(evaluate('state.rows[0]["姓名"]'), "张三");
  assert.equal(evaluate('state.rows[0]["城市"]'), "上海");
});

test("short CSV rows treat cells under prototype-named headers as missing", () => {
  const { evaluate } = createScriptContext();
  const result = JSON.parse(evaluate(`JSON.stringify((() => {
    const headers = ["name", "constructor", "__proto__", "toString"];
    const keys = headers.map((header, index) => encodeCsvHeaderForParser(header, index));
    // PapaParse header mode builds plain {} rows and omits missing trailing cells.
    const fullRow = {};
    keys.forEach((key, index) => { fullRow[key] = "v" + index; });
    const shortRow = {};
    shortRow[keys[0]] = "short";
    const importId = beginImport();
    handleParsedData({
      errors: [{ type: "FieldMismatch", code: "TooFewFields", message: "Too few fields", row: 1 }],
      meta: { fields: keys },
      data: [fullRow, shortRow]
    }, "short-row.csv", importId);
    const prototypeHeaders = headers.slice(1);
    return {
      fields: state.fields,
      rowCount: state.rows.length,
      shortCellsMissing: prototypeHeaders.map((field) => isMissing(state.rows[1][field])),
      missingCounts: prototypeHeaders.map((field) => getFieldProfile(field).missingCount),
      suspiciousCells: state.rows.flatMap((row) => state.fields
        .filter((field) => typeof row[field] === "function" || String(row[field]) === "[object Object]"))
    };
  })())`));

  assert.deepEqual(result.fields, ["name", "constructor", "__proto__", "toString"]);
  assert.equal(result.rowCount, 2);
  assert.deepEqual(result.shortCellsMissing, [true, true, true]);
  assert.deepEqual(result.missingCounts, [1, 1, 1]);
  assert.deepEqual(result.suspiciousCells, []);
});

test("Excel worksheet arrays become rows with Chinese fields", () => {
  const { evaluate } = createScriptContext();
  const result = JSON.parse(evaluate(`JSON.stringify(buildExcelTabularData(
    [["", "", ""], ["订单编号", "地区", "销售额"], ["A-001", "华东", "1,200"]],
    [["", "", ""], ["订单编号", "地区", "销售额"], ["A-001", "华东", 1200]],
    "销售数据"
  ))`));

  assert.deepEqual(result.fields, ["订单编号", "地区", "销售额"]);
  assert.deepEqual(result.rows, [
    { 订单编号: "A-001", 地区: "华东", 销售额: "1200" }
  ]);

  const emptyMessage = evaluate(`(() => {
    try {
      buildExcelTabularData([], [], "空工作表");
      return "";
    } catch (error) {
      return error.message;
    }
  })()`);
  assert.match(emptyMessage, /为空/);
});

test("Excel percent-formatted numbers are analyzed like CSV percent text", () => {
  const excel = createExcelContext();
  const buffer = buildXlsxBuffer([{
    name: "S1",
    rows: [
      ["毛利率", "精确值", "金额", "下单日期"],
      [0.26, 1.23456789, 1234.5, new Date(Date.UTC(2026, 6, 17))],
      [0.26, 1200, 99.9, new Date(Date.UTC(2026, 6, 18))],
      [0.31, 3.5, 10, new Date(Date.UTC(2026, 6, 19))]
    ],
    formats: { A2: "0%", A3: "0%", A4: "0.00%", C2: "¥#,##0.00", C3: "¥#,##0.00", C4: "¥#,##0.00", D2: "yyyy-mm-dd", D3: "yyyy-mm-dd", D4: "yyyy-mm-dd" }
  }]);
  importXlsxSheet(excel.context, excel.evaluate, buffer, "S1");

  assert.deepEqual(profileSummary(excel.evaluate), [
    ["毛利率", "numeric", "percent"],
    ["精确值", "numeric", "number"],
    ["金额", "numeric", "number"],
    ["下单日期", "date", "number"]
  ]);
  assert.equal(excel.evaluate('state.rows[0]["毛利率"]'), "0.26");
  assert.equal(excel.evaluate('state.rows[0]["精确值"]'), "1.23456789");
  assert.equal(excel.evaluate('state.rows[0]["下单日期"]'), "2026-07-17");

  const csv = createScriptContext();
  put(csv.context, "__rows", ["26%", "26%", "31%"].map((value) => ({ 毛利率: value })));
  csv.evaluate('commitTabularData(["毛利率"], __rows, "rates.csv", beginImport())');

  // The same card as the CSV's. Percentages are not added up: the average is the first figure.
  assert.equal(statisticsCard(excel, "毛利率"), statisticsCard(csv, "毛利率"));
  assert.deepEqual(statisticsFacts(excel, "毛利率"), { 中位数: "26%", 最小: "26%", 最大: "31%" });
});

test("Excel columns with only a minority of percent cells stay plain numbers", () => {
  const { context, evaluate } = createExcelContext();
  const buffer = buildXlsxBuffer([{
    name: "S1",
    rows: [["少数百分比", "一半百分比"], [0.2, 0.2], [0.3, 0.3], [0.4, 0.4], [0.5, 0.5]],
    formats: { A2: "0%", B2: "0%", B3: "0%", A4: '0"%"', A5: "0\\%" }
  }]);
  importXlsxSheet(context, evaluate, buffer, "S1");

  assert.deepEqual(profileSummary(evaluate), [
    ["少数百分比", "numeric", "number"],
    ["一半百分比", "numeric", "number"]
  ]);
});

test("Excel percent hints do not leak across worksheets or into a later CSV", () => {
  const { context, evaluate } = createExcelContext();
  const buffer = buildXlsxBuffer([
    { name: "A", rows: [["毛利率"], [0.26], [0.3]], formats: { A2: "0%", A3: "0%" } },
    { name: "B", rows: [["毛利率"], [0.26], [0.3]] }
  ]);

  importXlsxSheet(context, evaluate, buffer, "A");
  assert.deepEqual(profileSummary(evaluate), [["毛利率", "numeric", "percent"]]);

  importXlsxSheet(context, evaluate, buffer, "B", { newImport: false });
  assert.deepEqual(profileSummary(evaluate), [["毛利率", "numeric", "number"]]);

  importXlsxSheet(context, evaluate, buffer, "A");
  put(context, "__csvRows", [{ 毛利率: "0.26" }, { 毛利率: "0.3" }]);
  evaluate('commitTabularData(["毛利率"], __csvRows, "rates.csv", beginImport())');
  assert.deepEqual(profileSummary(evaluate), [["毛利率", "numeric", "number"]]);
  assert.equal(evaluate("Object.keys(state.numberFormatHints).length"), 0);

  importXlsxSheet(context, evaluate, buffer, "A");
  evaluate("resetAnalysisState()");
  assert.equal(evaluate("Object.keys(state.numberFormatHints).length"), 0);
});

test("Excel percent hints survive field configuration and restoring automatic types", () => {
  const { context, evaluate } = createExcelContext();
  const buffer = buildXlsxBuffer([{
    name: "S1",
    rows: [["毛利率", "门店"], [0.26, "1"], [0.26, "2"], [0.31, "3"]],
    formats: { A2: "0%", A3: "0%", A4: "0%" }
  }]);
  importXlsxSheet(context, evaluate, buffer, "S1");

  evaluate('changeFieldType("门店", "category")');
  assert.equal(evaluate('getFieldProfile("毛利率").numericFormat'), "percent");
  assert.equal(statisticsFacts({ evaluate }, "毛利率").中位数, "26%");

  evaluate("restoreAutomaticFieldTypes()");
  assert.equal(evaluate('getFieldProfile("毛利率").numericFormat'), "percent");
  assert.equal(evaluate('state.numberFormatHints["毛利率"]'), "percent");
  assert.equal(statisticsFacts({ evaluate }, "毛利率").中位数, "26%");
});

// Builds one "毛利率" column below `leadingBlankRows` empty rows; formatOf(i)
// returns the number format for the i-th data row (0-based).
function sampledRateSheet(dataRowCount, formatOf, leadingBlankRows = 0) {
  const rows = [...Array.from({ length: leadingBlankRows }, () => [null]), ["毛利率"]];
  const formats = {};
  for (let index = 0; index < dataRowCount; index += 1) {
    rows.push([0.2 + (index % 10) / 100]);
    formats[`A${leadingBlankRows + index + 2}`] = formatOf(index);
  }
  return buildXlsxBuffer([{ name: "S1", rows, formats }]);
}

function importedRateFormat(buffer) {
  const { context, evaluate } = createExcelContext();
  importXlsxSheet(context, evaluate, buffer, "S1");
  return evaluate('getFieldProfile("毛利率").numericFormat');
}

test("Excel percent hints sample only the first 1,000 data rows", () => {
  // Cases from the request: both results also hold under a full scan.
  assert.equal(importedRateFormat(sampledRateSheet(1500, (index) => (index < 1000 ? "0%" : "General"))), "percent");
  assert.equal(importedRateFormat(sampledRateSheet(1500, (index) => (index < 1000 ? "General" : "0%"))), "number");

  // A full scan would give the opposite result for these two sheets.
  assert.equal(importedRateFormat(sampledRateSheet(2500, (index) => (index < 1000 ? "0%" : "General"))), "percent");
  assert.equal(importedRateFormat(sampledRateSheet(2500, (index) => (index < 1000 ? "General" : "0%"))), "number");
});

test("Excel percent sampling starts below the detected header row", () => {
  // Data rows 500-999 are percent (501 of the first 1,000), so only a window
  // that starts right below the header has a percent majority.
  const buffer = sampledRateSheet(2000, (index) => (index >= 499 && index < 1000 ? "0%" : "General"), 3);
  assert.equal(importedRateFormat(buffer), "percent");
});

test("a header in the first row of the order fixture imports as before", async () => {
  const scope = await importStage3Fixture("订单表.csv");
  assert.deepEqual(importedSummary(scope.evaluate), {
    rows: 30,
    fields: ["订单号", "下单日期", "客户名称", "大区", "产品", "数量", "金额", "备注"],
    types: ["id", "date", "category", "category", "category", "numeric", "numeric", "category"],
    duplicateRows: 0,
    totalMissing: 26
  });
  assert.equal(scope.papaCalls(), 2);
  assert.equal(scope.papaHeaderOptions()[1], false);
});

test("a header in the first row of the roster fixture imports as before", async () => {
  const scope = await importStage3Fixture("花名册.xlsx");
  assert.deepEqual(importedSummary(scope.evaluate), {
    rows: 30,
    fields: ["工号", "姓名", "部门", "身份证号", "入职日期", "月薪", "手机号"],
    types: ["id", "category", "category", "id", "date", "numeric", "id"],
    duplicateRows: 1,
    totalMissing: 2
  });
});

const STAGE3_ATTENDANCE_HEADER = ["姓名", "部门", "出勤天数", "迟到次数"];
const STAGE3_ATTENDANCE_ROWS = [["张三", "销售部", 22, 1], ["李四", "技术部", 21, 0], ["王五", "财务部", 20, 2]];

test("the store report imports with the header from row 4 below its title area", async () => {
  const { evaluate } = await importStage3Fixture("门店报表.xlsx");
  assert.deepEqual(JSON.parse(evaluate("JSON.stringify(state.fields)")),
    ["门店编号", "门店名称", "城市", "开业日期", "销售额", "成本", "毛利率", "店长"]);
  assert.equal(evaluate("state.rows.length"), 29);
  assert.equal(evaluate('getFieldProfile("毛利率").numericFormat'), "percent");
});

test("Excel imports skip a title row with a unit note and a school/date row", async () => {
  const unitNote = await importWorkbookFile(buildXlsxBuffer([{
    name: "S1", rows: [["考勤表", "单位：天"], STAGE3_ATTENDANCE_HEADER, ...STAGE3_ATTENDANCE_ROWS]
  }]));
  assert.equal(unitNote.evaluate('state.fields.join(",")'), STAGE3_ATTENDANCE_HEADER.join(","));
  assert.equal(unitNote.evaluate("state.rows.length"), 3);

  const schoolDate = await importWorkbookFile(buildXlsxBuffer([{
    name: "S1", rows: [["期末成绩"], ["学校：一中", "日期：2024-06"], STAGE3_ATTENDANCE_HEADER, ...STAGE3_ATTENDANCE_ROWS]
  }]));
  assert.equal(schoolDate.evaluate('state.fields.join(",")'), STAGE3_ATTENDANCE_HEADER.join(","));
  assert.equal(schoolDate.evaluate("state.rows.length"), 3);
});

test("Excel header row numbers count leading blank rows and the !ref start", () => {
  const { context, evaluate } = createExcelContext();
  const worksheet = XLSX.utils.aoa_to_sheet([["考勤表"], STAGE3_ATTENDANCE_HEADER, ...STAGE3_ATTENDANCE_ROWS], { origin: "B4" });
  worksheet["!ref"] = "B3:E8"; // row 3 is a blank row inside the used range
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "S1");
  put(context, "__offsetBuffer", XLSX.write(workbook, { type: "array", bookType: "xlsx" }));
  const table = JSON.parse(evaluate(`JSON.stringify((() => {
    return readExcelSheet(__offsetBuffer, "S1");
  })())`));
  assert.deepEqual(table.fields, STAGE3_ATTENDANCE_HEADER);
  assert.equal(table.rows.length, 3);
  assert.equal(table.headerDetection.headerRowNumber, 5);
  assert.deepEqual(table.headerDetection.skippedRows, [{ rowNumber: 4, cells: ["考勤表"] }]);
});

// v4.5.0: a header error opens the panel that asks for the header rows, with its reason (of the first try, when
// title rows were skipped in vain) and the rows chosen first; no error is shown.
function assertHeaderAsked(scope, why, label) {
  assert.equal(scope.evaluate("state.rows.length"), 0, label);
  assert.equal(scope.elements.get("headerPickerWhy").textContent, why, label);
  assert.equal(scope.elements.get("headerPicker").classList.contains("hidden"), false, label);
  assert.deepEqual([scope.elements.get("statusPanel").className, scope.elements.get("statusPanel").textContent], ["status-panel hidden", ""], label);
}

test("Excel detection falls back when a later data column has no header", async () => {
  // Column E is empty at the header and for the first 250 rows, so only the
  // full check after detection sees its data.
  const rows = [["考勤汇总"], [...STAGE3_ATTENDANCE_HEADER, ""]];
  for (let index = 1; index <= 300; index += 1) {
    rows.push([`员工${index}`, ["销售部", "技术部", "财务部"][index % 3], 20 + (index % 3), index % 4, index > 250 ? "补录" : ""]);
  }
  const scope = await importWorkbookFile(buildXlsxBuffer([{ name: "S1", rows }]));
  assertHeaderAsked(scope, "第 2 列没有名字。已经先选了第 2 行，不对就改。");
});

test("Excel sheets whose first row is not a title keep their header errors", async () => {
  // A single-cell first row is skippable; its error is still the one of the first row.
  const cases = [
    [[["姓名"], ["学生1", "销售部"], ["学生2", "技术部"], ["学生3", "销售部"], ["学生4", "财务部"], ["学生5", "技术部"]], 2, "第 2 行"],
    [[["姓名", "部门"], ["张三", "销售部", new Date(Date.UTC(2024, 0, 5)), 90], ["李四", "技术部", new Date(Date.UTC(2024, 1, 6)), 85], ["王五", "财务部", new Date(Date.UTC(2024, 2, 7)), 78]], 3, "第 1 行"],
    [[["姓名", "", "出勤天数", "迟到次数"], ...STAGE3_ATTENDANCE_ROWS], 2, "第 1 行"]
  ];
  for (const [rows, column, chosen] of cases) {
    const scope = await importWorkbookFile(buildXlsxBuffer([{ name: "S1", rows }]));
    assertHeaderAsked(scope, `第 ${column} 列没有名字。已经先选了${chosen}，不对就改。`);
  }
});

function importCsvTextWithPapa(text) {
  const scope = createExcelContext();
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  put(scope.context, "__csvSourceText", text);
  scope.evaluate('parseCsvText(__csvSourceText, "t.csv", beginImport())');
  return scope;
}

const csvLines = (rows) => `${rows.map((row) => row.join(",")).join("\r\n")}\r\n`;
const STAGE3_GRADE_HEADER = ["学号", "姓名", "语文", "数学"];
const STAGE3_GRADE_ROWS = [["S01", "张三", "90", "85"], ["S02", "李四", "78", "92"], ["S03", "王五", "88", "70"]];

test("the grade fixtures import with the header from line 2 below their title row", async () => {
  for (const fileName of ["成绩表.csv", "成绩表-标题无逗号.csv"]) {
    const { evaluate } = await importStage3Fixture(fileName);
    assert.deepEqual(JSON.parse(evaluate("JSON.stringify(state.fields)")),
      ["学号", "姓名", "性别", "语文", "数学", "英语", "物理", "总分"], fileName);
    assert.equal(evaluate("state.rows.length"), 30, fileName);
    assert.equal(evaluate('getFieldProfile("数学").typeKey'), "numeric", fileName);
    assert.equal(evaluate('getFieldProfile("物理").typeKey'), "numeric", fileName);
  }
});

test("CSV imports skip a title, unit note and blank row, or a delimiter-only row", () => {
  const titled = importCsvTextWithPapa(csvLines([["期中成绩", "", "", ""], ["单位：分", "", "", ""], ["", "", "", ""], STAGE3_GRADE_HEADER, ...STAGE3_GRADE_ROWS]));
  assert.equal(titled.evaluate('state.fields.join(",")'), STAGE3_GRADE_HEADER.join(","));
  assert.equal(titled.evaluate("state.rows.length"), 3);

  const delimiterRow = importCsvTextWithPapa(csvLines([["", "", "", ""], STAGE3_GRADE_HEADER, ...STAGE3_GRADE_ROWS]));
  assert.equal(delimiterRow.evaluate('state.fields.join(",")'), STAGE3_GRADE_HEADER.join(","));
  assert.equal(delimiterRow.evaluate("state.rows.length"), 3);
});

test("a semicolon CSV below one title row is re-detected after skipping the title", () => {
  const scope = importCsvTextWithPapa("成绩单\r\n姓名;部门;分数\r\n张三;销售部;90\r\n李四;技术部;85\r\n王五;财务部;78\r\n");
  assert.equal(scope.evaluate('state.fields.join("|")'), "姓名|部门|分数");
  assert.equal(scope.evaluate('state.rows[2]["分数"]'), "78");
});

test("CSV header row numbers count physical lines above the header", () => {
  const { context, evaluate } = createExcelContext();
  put(context, "Papa", Papa);
  context.window.Papa = Papa;
  put(context, "__titledText", csvLines([["期中成绩", "", "", ""], ["单位：分", "", "", ""], ["", "", "", ""], STAGE3_GRADE_HEADER, ...STAGE3_GRADE_ROWS]));
  const found = JSON.parse(evaluate("JSON.stringify(findCsvHeaderBelowTitleRows(__titledText))"));
  assert.equal(found.headerDetection.headerRowNumber, 4);
  assert.deepEqual(found.headerDetection.skippedRows, [
    { rowNumber: 1, cells: ["期中成绩"] },
    { rowNumber: 2, cells: ["单位：分"] }
  ]);
  assert.equal(found.lineOffset, 3);
  assert.equal(context.__titledText.slice(found.offset).split("\r\n")[0], STAGE3_GRADE_HEADER.join(","));
});

const STAGE3_EIGHT_GRADE_ROWS = Array.from({ length: 8 }, (_, index) => [`S0${index + 1}`, `学生${index + 1}`, "80", "90"]);

test("a CSV title row above a data row with an extra cell falls back to the first error", () => {
  // The extra cell fails the candidate header's column check, so detection falls back.
  const rows = STAGE3_EIGHT_GRADE_ROWS.map((row) => [...row]);
  rows[6].push("多出");
  const scope = importCsvTextWithPapa(csvLines([["期中成绩"], STAGE3_GRADE_HEADER, ...rows]));
  assertHeaderAsked(scope, "第 2 行比表头多出几格。已经先选了第 2 行，不对就改。");
});

test("CSV parse warning row numbers include the skipped title lines", () => {
  const rows = STAGE3_EIGHT_GRADE_ROWS.map((row) => [...row]);
  rows[6].pop();
  const scope = importCsvTextWithPapa(csvLines([["期中成绩"], STAGE3_GRADE_HEADER, ...rows]));
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.parseWarnings.map((warning) => warning.row))")), [9]);
});

test("CSV files whose first row is not a title keep their header errors", () => {
  const missingHeader = (column, chosen = "第 1 行") => `第 ${column} 列没有名字。已经先选了${chosen}，不对就改。`;
  // A single-cell first row is skippable; its error is still the one of the first row.
  const cases = [
    [[["姓名", ""], ["学生1", "61"], ["学生2", "75"], ["学生3", "82"], ["学生4", "90"], ["学生5", "68"]], missingHeader(2, "“没有表头”")],
    [[["姓名", ""], ["学生1", "销售部"], ["学生2", "技术部"], ["学生3", "销售部"], ["学生4", "财务部"], ["学生5", "技术部"]], missingHeader(2, "第 2 行")],
    [[["姓名", "性别", "", ""], ["张三", "男", "90", "85"], ["李四", "女", "78", "92"], ["王五", "男", "88", "70"]], missingHeader(3)],
    [[["姓名", "工号", "", ""], ["张三", "E01", "销售部", "上海"], ["李四", "E02", "技术部", "北京"], ["王五", "E03", "财务部", "广州"]], missingHeader(3)],
    [[["姓名", "", "出勤天数", "迟到次数"], ["张三", "销售部", "22", "1"], ["李四", "技术部", "21", "0"]], missingHeader(2)],
    [[["城市"], ["上海"], ["北京"], ["广州", "待核实"], ["深圳"], ["杭州"]], "第 4 行比表头多出几格。已经先选了第 4 行，不对就改。"]
  ];
  for (const [rows, message] of cases) {
    assertHeaderAsked(importCsvTextWithPapa(csvLines(rows)), message);
  }
});
const GRADE_HEADER_NOTE = "表头在第 2 行，已跳过上方 1 行：「初二(3)班期中成绩」。";

test("the status bar names the header row and the skipped title rows", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  assert.equal(store.elements.get("statusPanel").textContent, `门店报表.xlsx · 销售汇总 已成功载入，分析结果已生成。${STORE_HEADER_NOTE}第 33 行「合计」疑似合计行，可以在“数据体检”里处理。`);
  assert.deepEqual(JSON.parse(store.evaluate("JSON.stringify(state.headerDetection)")), {
    headerRowNumber: 4,
    skippedRows: [
      { rowNumber: 1, preview: "2024年各门店销售报表" },
      { rowNumber: 2, preview: "制表日期：2024-08-01" }
    ]
  });
  for (const fileName of ["成绩表.csv", "成绩表-标题无逗号.csv"]) {
    const grades = await importStage3Fixture(fileName);
    assert.equal(grades.elements.get("statusPanel").textContent, `${fileName} 已成功载入，分析结果已生成。${GRADE_HEADER_NOTE}`);
  }
});

test("the header note follows the parse-warning status too", () => {
  const rows = STAGE3_EIGHT_GRADE_ROWS.map((row) => [...row]);
  rows[6].pop();
  const scope = importCsvTextWithPapa(csvLines([["期中成绩"], STAGE3_GRADE_HEADER, ...rows]));
  assert.equal(scope.elements.get("statusPanel").textContent,
    "CSV 已载入，但读取时有 1 处疑问，涉及 1 行。请在“数据表”里核对这几行和列数。表头在第 2 行，已跳过上方 1 行：「期中成绩」。");
});

test("field configuration keeps the header detection", async () => {
  const scope = await importStage3Fixture("门店报表.xlsx");
  const before = scope.evaluate("JSON.stringify(state.headerDetection)");
  assert.equal(JSON.parse(before ?? "null")?.headerRowNumber, 4);
  scope.evaluate('changeFieldType("城市", "id")');
  assert.equal(scope.evaluate('getFieldProfile("城市").typeKey'), "id");
  assert.equal(scope.evaluate("JSON.stringify(state.headerDetection)"), before);
});

test("header errors are asked about with the reason of the first row, skipping tried or not", async () => {
  const numericTitle = importCsvTextWithPapa(csvLines([["2024", "", "", ""], STAGE3_GRADE_HEADER, ...STAGE3_GRADE_ROWS]));
  assertHeaderAsked(numericTitle, "第 2 列没有名字。已经先选了第 2 行，不对就改。");

  const vetoed = importCsvTextWithPapa(csvLines([["成绩单", ""], ["姓名", ""], ["学生1", "61"], ["学生2", "75"], ["学生3", "82"], ["学生4", "90"], ["学生5", "68"]]));
  assertHeaderAsked(vetoed, "第 2 列没有名字。已经先选了“没有表头”，不对就改。");

  const excel = await importWorkbookFile(buildXlsxBuffer([{
    name: "S1", rows: [["成绩单"], ["姓名"], ["学生1", 61], ["学生2", 75], ["学生3", 82], ["学生4", 90], ["学生5", 68]]
  }]));
  assertHeaderAsked(excel, "第 2 列没有名字。已经先选了“没有表头”，不对就改。");
});

test("a chosen sheet of a multi-sheet workbook asks for its header rows the same way", async () => {
  const scope = await importWorkbookFile(buildXlsxBuffer([
    { name: "说明", rows: [["本工作簿为虚构数据"]] },
    { name: "数据", rows: [["成绩单"], ["姓名"], ["学生1", 61], ["学生2", 75], ["学生3", 82], ["学生4", 90], ["学生5", 68]] }
  ]));
  scope.elements.get("excelSheetSelect").value = "数据";
  // The sheet is read after the list says so.
  const reading = scope.evaluate("analyzeSelectedExcelSheet()");
  assert.equal(scope.elements.get("sheetSelectionMessage").textContent, "正在读取并分析工作表「数据」...");
  await reading;
  assert.equal(scope.elements.get("sheetSelectionMessage").textContent, "");
  assertHeaderAsked(scope, "第 2 列没有名字。已经先选了“没有表头”，不对就改。");
  assert.equal(scope.elements.get("headerPickerBack").textContent, "选别的工作表");
});

// File line numbers of data rows: the row a user sees in Excel, or the physical
// line (CR, LF and CRLF each end one) where a CSV record starts.
function sourceRowNumbers(evaluate) {
  return JSON.parse(evaluate("JSON.stringify(state.rows.map((row) => getSourceRowNumber(row)))"));
}

const lineRange = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index);

test("Excel row numbers follow the !ref start and skip blank rows inside the data", async () => {
  const worksheet = XLSX.utils.aoa_to_sheet([["编号", "名称"], ["A1", "x"], ["A2", "y"], ["", ""], ["A1", "z"], ["A3", "w"]], { origin: "B5" });
  worksheet["!ref"] = "B3:C10"; // rows 3-4 are blank inside the used range, row 8 is a blank data row
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "S1");
  const buffer = XLSX.write(workbook, { type: "array", bookType: "xlsx" });

  const { context, evaluate } = createExcelContext();
  put(context, "__offsetBuffer", buffer);
  const table = JSON.parse(evaluate("JSON.stringify(readExcelSheet(__offsetBuffer, \"S1\"))"));
  assert.deepEqual(table.rowNumbers, [6, 7, 9, 10]);

  const imported = await importWorkbookFile(buffer);
  assert.deepEqual(sourceRowNumbers(imported.evaluate), [6, 7, 9, 10]);
});

test("stage3 Excel fixtures map every row to its worksheet row", async () => {
  const store = await importStage3Fixture("门店报表.xlsx");
  assert.deepEqual(sourceRowNumbers(store.evaluate), lineRange(5, 33));
  const roster = await importStage3Fixture("花名册.xlsx");
  assert.deepEqual(sourceRowNumbers(roster.evaluate), lineRange(2, 31));
});

test("stage3 CSV fixtures map every row to its file line", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  assert.deepEqual(sourceRowNumbers(orders.evaluate), lineRange(2, 31));
  for (const fileName of ["成绩表.csv", "成绩表-标题无逗号.csv"]) {
    const grades = await importStage3Fixture(fileName);
    assert.deepEqual(sourceRowNumbers(grades.evaluate), lineRange(3, 32), fileName);
  }
});

// Title row, blank line under the header, a quoted line break, a delimiter-only row
// and a whitespace-only row; the data rows start on lines 4, 5, 9 and 11.
const LINE_NUMBER_CSV_LINES = [
  "期中成绩",
  "学号,姓名,备注",
  "",
  "S01,张三,",
  "S02,李四,\"第一行",
  "第二行\"",
  ",,",
  "   ",
  "S01,张三,",
  "",
  "S03,王五,ok"
];

test("CSV row numbers are the same for LF, CR-only and CRLF with a BOM", async () => {
  for (const [label, linebreak, bom] of [["LF", "\n", ""], ["CR", "\r", ""], ["CRLF+BOM", "\r\n", "\uFEFF"]]) {
    const scope = await importCsvFile(`${bom}${LINE_NUMBER_CSV_LINES.join(linebreak)}${linebreak}`);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.rows.map((row) => row[\"学号\"]))")), ["S01", "S02", "S01", "S03"], label);
    assert.deepEqual(sourceRowNumbers(scope.evaluate), [4, 5, 9, 11], label);
  }
});

test("a quoted line break inside a CSV header moves the first data row to line 3", async () => {
  const scope = await importCsvFile("\"a\nb\",c\n1,2\n3,4\n");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.fields)")), ["a\nb", "c"]);
  assert.deepEqual(sourceRowNumbers(scope.evaluate), [3, 4]);
});

test("CSV row numbers are all null when the line pass does not match the parsed rows", () => {
  const { context, evaluate } = createScriptContext();
  const papaStub = {
    parse(text, options) {
      if (options.header === false) {
        // One record fewer than the main parse returned.
        options.step({ data: ["姓名"], errors: [], meta: { cursor: 3 } });
        options.step({ data: ["张三"], errors: [], meta: { cursor: 6 } });
        return;
      }
      const fields = ["姓名"].map(options.transformHeader);
      options.complete({ errors: [], meta: { fields, delimiter: ",", linebreak: "\n" }, data: [{ [fields[0]]: "张三" }, { [fields[0]]: "李四" }] });
    }
  };
  context.Papa = papaStub;
  context.window.Papa = papaStub;
  evaluate('parseCsvText("姓名\\n张三\\n李四\\n", "mismatch.csv", beginImport())');
  assert.equal(evaluate("state.rows.length"), 2);
  assert.deepEqual(sourceRowNumbers(evaluate), [null, null]);
});

test("rows that did not come through an import have no row number", () => {
  const { context, evaluate } = createScriptContext();
  put(context, "__plainRows", [{ 城市: "上海" }, { 城市: "北京" }]);
  evaluate('commitTabularData(["城市"], __plainRows, "plain.csv", beginImport())');
  assert.deepEqual(sourceRowNumbers(evaluate), [null, null]);

  put(context, "__numberedRows", [{ 城市: "上海" }, { 城市: "北京" }]);
  evaluate('commitTabularData(["城市"], __numberedRows, "numbered.csv", beginImport(), [], "", null, null, [7, 9])');
  assert.deepEqual(sourceRowNumbers(evaluate), [7, 9]);

  evaluate('state.rows = [{ 城市: "广州" }, __numberedRows[0]]');
  assert.deepEqual(sourceRowNumbers(evaluate), [null, 7]);
  evaluate("resetAnalysisState()");
  assert.equal(evaluate("getSourceRowNumber(__numberedRows[0])"), null);
});

// Guards recorded on the code before row numbers existed: these files must report
// exactly the same errors and parse warnings, and an over-limit file is parsed once.
test("CSV edge files keep their errors and parse warnings", () => {
  const cases = [
    ["a,b\r\n", "status-panel error", "CSV 中没有可分析的数据。请确认文件包含表头和至少一行数据。", []],
    ["", "status-panel error", "CSV 中没有可分析的数据。请确认文件包含表头和至少一行数据。", []],
    ["a,b\r\n1\r\n", "status-panel warning", "CSV 已载入，但读取时有 1 处疑问，涉及 1 行。请在“数据表”里核对这几行和列数。", [
      { row: 2, code: "TooFewFields", message: "第 2 行只有 1 列（表头有 2 列），缺少的单元格当作空的。" }
    ]],
    // v4.5.0: asked about in the panel, no error.
    ["a,b\r\n1,2,3\r\n", "status-panel hidden", "", []]
  ];
  for (const [text, className, status, warnings] of cases) {
    const scope = importCsvTextWithPapa(text);
    const panel = scope.elements.get("statusPanel");
    assert.equal(panel.className, className, JSON.stringify(text));
    assert.equal(panel.textContent, status, JSON.stringify(text));
    // Stored as code and figures; the text is written by formatParseWarning().
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.parseWarnings.map((warning) => ({ row: warning.row, code: warning.code, message: formatParseWarning(warning) })))")), warnings, JSON.stringify(text));
  }
});

// Exact file lines for CSV warnings and "CSV 第 N 行" errors: FieldMismatch rows index
// the data records, Quotes rows every record read (header and blank records too).
const lineWarnings = (scope) => JSON.parse(scope.evaluate(
  'JSON.stringify(state.parseWarnings.filter((warning) => warning.code !== "UndetectableDelimiter").map((warning) => [warning.code, warning.row]))'
));
const extraCellWhy = (line, chosen) => `第 ${line} 行比表头多出几格。已经先选了第 ${chosen} 行，不对就改。`;
const exactGradeRow = (index) => `S${String(index).padStart(3, "0")},学生${index},80,90`;

test("CSV warnings name the exact line after blank lines, quoted line breaks and any line break", async () => {
  const cases = [
    ["blank line under the header", "a,b\n1,2\n\n3\n4,5\n", [["TooFewFields", 4]]],
    ["quoted line break", "a,b\n\"x\ny\",2\n3\n4,5\n", [["TooFewFields", 4]]],
    ["blank line under the header, CRLF", "a,b\r\n1,2\r\n\r\n3\r\n4,5\r\n", [["TooFewFields", 4]]],
    ["quoted line break, lone CR", "a,b\r\"x\ry\",2\r3\r4,5\r", [["TooFewFields", 4]]],
    // v4.5.0: said in the import message, no reading question; a short row of commas only still is one.
    ["whitespace-only row after a blank line (dropped from the rows)", "a,b\n1,2\n\n \n3,4\n", []],
    ["short row of commas only after a blank line (dropped from the rows)", "a,b,c\n1,2,3\n\n,\n3,4,5\n", [["TooFewFields", 4]]],
    ["malformed quote", "a,b\n1,2\n\"x\"y\",3\n4,5\n", [["InvalidQuotes", 3]]],
    ["malformed quote after a blank line", "a,b\n1,2\n\n\"x\"y\",3\n4,5\n", [["InvalidQuotes", 4]]],
    ["malformed quote on the first data line", "a,b\n\"x\"y\",3\n4,5\n", [["InvalidQuotes", 2]]],
    ["title row, blank line under the header, short row (retry)", `期中成绩\n学号,姓名,语文,数学\n\n${[1, 2, 3, 4, 5].map(exactGradeRow).join("\n")}\nS006,学生6,80\n${exactGradeRow(7)}\n${exactGradeRow(8)}\n`, [["TooFewFields", 9]]]
  ];
  for (const [label, text, expected] of cases) {
    const scope = await importCsvFile(text);
    assert.deepEqual(lineWarnings(scope), expected, label);
  }
});

test("CSV errors name the exact line of an extra cell or an unclosed quote", async () => {
  const cases = [
    ["extra cell after a blank line", "a,b\n1,2\n\n3,4,5\n6,7\n", extraCellWhy(4, 1), true],
    ["extra cell after a quoted line break", "a,b\n\"x\ny\",2\n3,4,5\n", extraCellWhy(4, 1), true],
    ["extra cell after a blank line, CRLF", "a,b\r\n1,2\r\n\r\n3,4,5\r\n6,7\r\n", extraCellWhy(4, 1), true],
    ["title row, blank line, then the header", `期中成绩\n\n学号,姓名,语文,数学\n${[1, 2, 3, 4, 5, 6].map(exactGradeRow).join("\n")}\nS007,学生7,80,90,多出\n`, extraCellWhy(3, 3), true],
    ["unclosed quote", "a,b\n1,2\n\"x,3\n4,5\n", "CSV 第 3 行开始的引号没有闭合，之后的内容无法正确分列。请检查该行的引号后重试。"],
    ["unclosed quote after a blank line", "a,b\n\n1,2\n\"x,3\n", "CSV 第 4 行开始的引号没有闭合，之后的内容无法正确分列。请检查该行的引号后重试。"]
  ];
  for (const [label, text, status, asked] of cases) {
    const scope = await importCsvFile(text);
    if (asked) {
      assertHeaderAsked(scope, status, label);
      continue;
    }
    assert.equal(scope.evaluate("state.rows.length"), 0, label);
    assert.equal(scope.elements.get("statusPanel").textContent, status, label);
  }
});

test("an extra cell found only after skipping title rows shows the re-parse's own line", async () => {
  // Header detection reads 210 rows, so the extra cell on line 253 is found by the re-parse.
  const rows = Array.from({ length: 250 }, (_, index) => exactGradeRow(index + 1));
  const scope = await importCsvFile(`期中成绩\n学号,姓名,语文,数学\n${rows.join("\n")}\nS251,学生251,80,90,多出\n`);
  assertHeaderAsked(scope, extraCellWhy(253, 2));
});

test("every CSV warning is counted, with thousands separators in the status", async () => {
  const shortRows = (count) => `a,b\r\n${Array.from({ length: 10 }, (_, index) => `${index},${index}`).join("\r\n")}\r\n${Array.from({ length: count }, (_, index) => String(100 + index)).join("\r\n")}\r\n`;
  const scope = await importCsvFile(shortRows(25));
  assert.equal(scope.elements.get("statusPanel").textContent, "CSV 已载入，但读取时有 25 处疑问，涉及 25 行。请在“数据表”里核对这几行和列数。");
  assert.equal(scope.evaluate("state.parseWarnings.length"), 25);
  assert.equal(scope.evaluate("state.parseWarnings[24].row"), 36);
  assert.equal(reportOf(scope).report.quality.parseWarningCount, 25);

  const many = await importCsvFile(shortRows(1000));
  assert.equal(many.elements.get("statusPanel").textContent, "CSV 已载入，但读取时有 1,000 处疑问，涉及 1,000 行。请在“数据表”里核对这几行和列数。");
});

test("CSV warnings get no line when the line pass does not match the parsed rows", () => {
  const { context, elements, evaluate } = createScriptContext();
  const papaStub = {
    parse(text, options) {
      if (options.header === false) {
        // One record fewer than the main parse returned.
        options.step({ data: ["姓名", "城市"], errors: [], meta: { cursor: 6 } }, { abort() {} });
        options.step({ data: ["张三"], errors: [], meta: { cursor: 9 } }, { abort() {} });
        return;
      }
      const fields = ["姓名", "城市"].map(options.transformHeader);
      options.complete({
        errors: [{ type: "FieldMismatch", code: "TooFewFields", message: "Too few fields", row: 1 }],
        meta: { fields, delimiter: ",", linebreak: "\n" },
        data: [{ [fields[0]]: "张三", [fields[1]]: "上海" }, { [fields[0]]: "李四" }]
      });
    }
  };
  context.Papa = papaStub;
  context.window.Papa = papaStub;
  evaluate('parseCsvText("姓名,城市\\n张三,上海\\n李四\\n", "mismatch.csv", beginImport())');
  assert.equal(evaluate("state.rows.length"), 2);
  assert.deepEqual(JSON.parse(evaluate("JSON.stringify(state.parseWarnings.map((warning) => warning.row))")), [null]);
  assert.equal(elements.get("statusPanel").textContent, "CSV 已载入，但读取时有 1 处疑问。请在“数据表”里核对这几行和列数。");
});

test("guard: imports that skip title rows or need no error line call Papa.parse as often as before", async () => {
  const orders = await importStage3Fixture("订单表.csv");
  assert.equal(orders.papaCalls(), 2);
  // 成绩表-标题无逗号.csv fails its first parse with an extra cell, but the retry takes over.
  for (const fileName of ["成绩表.csv", "成绩表-标题无逗号.csv"]) {
    const grades = await importStage3Fixture(fileName);
    assert.equal(grades.evaluate("state.rows.length"), 30, fileName);
    assert.equal(grades.papaCalls(), 4, fileName);
  }
});

test("a shown extra-cell error adds one line pass after the main parse and header detection", async () => {
  const extra = await importCsvFile("a,b\r\n1,2,3\r\n");
  assertHeaderAsked(extra, extraCellWhy(2, 1));
  // v4.5.0: and one more, the rows listed in the panel.
  assert.deepEqual(extra.papaOptions().map((options) => options.header), [true, false, false, false]);
});

// The text of a warning is written by formatParseWarning() from its code and figures.
const codedWarnings = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.parseWarnings.map((warning) => [warning.row, warning.code, formatParseWarning(warning)]))"));

test("imported CSV warnings carry Chinese messages and keep their codes", async () => {
  const short = await importCsvFile("a,b,c\n1,2,3\n4\n5,6,7\n");
  assert.deepEqual(codedWarnings(short), [[3, "TooFewFields", "第 3 行只有 1 列（表头有 3 列），缺少的单元格当作空的。"]]);
  const quote = await importCsvFile("a,b\n1,2\n\"x\"y\",3\n4,5\n");
  assert.deepEqual(codedWarnings(quote), [[3, "InvalidQuotes", "第 3 行有不规范的引号（引号后面紧跟了其他字符），这一行可能被读错。"]]);

  // Without the source text there is no line; the cell count still comes from the row.
  const { evaluate } = createScriptContext();
  evaluate(`handleParsedData({
    errors: [{ type: "FieldMismatch", code: "TooFewFields", message: "Too few fields", row: 1 }],
    meta: { fields: ["a", "b", "c"] },
    data: [{ a: "1", b: "2", c: "3" }, { a: "4" }]
  }, "no-source.csv", beginImport())`);
  assert.deepEqual(JSON.parse(evaluate("JSON.stringify(state.parseWarnings.map((warning) => ({ row: warning.row, code: warning.code, message: formatParseWarning(warning) })))")), [
    { row: null, code: "TooFewFields", message: "有一条记录的列数少于表头（只有 1 列，表头有 3 列），缺少的单元格当作空的。" }
  ]);
});

test("a one-column CSV whose header holds a semicolon, tab or bar gets one Chinese delimiter warning", async () => {
  for (const [separator, name, short] of [[";", "分号（；）", "分号"], ["\t", "制表符", "制表符"], ["|", "竖线（|）", "竖线"]]) {
    const scope = await importCsvFile(["a", "b"].join(separator) + `\n1${separator}2\n3\n5${separator}6\n`);
    assert.equal(scope.evaluate("state.fields.length"), 1, name);
    assert.deepEqual(codedWarnings(scope), [
      [null, "UndetectableDelimiter", `整份文件只读出 1 列，但表头里有${name}。如果原文件是用${short}分隔的，请另存为逗号分隔的 CSV 后重新上传。`]
    ], name);
    assert.equal(scope.elements.get("statusPanel").textContent, "CSV 已载入，但读取时有 1 处疑问。请在“数据表”里核对这几行和列数。", name);
  }
});

test("guard: a plain one-column CSV still gets no delimiter warning", async () => {
  const scope = await importCsvFile("字段\n1\n2\n");
  assert.deepEqual(codedWarnings(scope), []);
  assert.equal(scope.elements.get("statusPanel").className, "status-panel success");
});

test("a comma CSV with several columns no longer lists the delimiter guess as a warning", async () => {
  const scope = await importCsvFile("a,b\n1,2\n3\n5,6\n");
  assert.deepEqual(codedWarnings(scope).map(([row, code]) => [row, code]), [[3, "TooFewFields"]]);
});

test("a CSV over the row limit still fails before any line-number pass", async () => {
  const text = ["值", ...Array.from({ length: 100001 }, (_, index) => String(index))].join("\r\n");
  const scope = await importCsvFile(`${text}\r\n`, "over.csv");
  assert.equal(scope.evaluate("state.rows.length"), 0);
  assert.equal(scope.elements.get("statusPanel").textContent, "CSV 超过 100,000 行数据限制，请拆分文件后重试。");
  assert.equal(scope.papaCalls(), 1);
});

// The row preview (maxRows + 1) counts blank records too, so blank lines used to
// leave a truncated parse under the limit and drop the rows after it silently.
const blankLineRows = (count) => Array.from({ length: count }, (_, index) => `R${index},${index}\r\n\r\n`).join("");

test("a CSV whose blank lines fill the row preview imports every row", async () => {
  const scope = await importCsvFile(`编号,值\r\n${blankLineRows(60000)}`, "blank-lines.csv");
  assert.equal(scope.evaluate("state.rows.length"), 60000);
  assert.equal(scope.evaluate('state.rows[59999]["编号"]'), "R59999");
  assert.equal(scope.evaluate("getSourceRowNumber(state.rows[0])"), 2);
  assert.equal(scope.evaluate("getSourceRowNumber(state.rows[59999])"), 120000);
  assert.equal(scope.evaluate("state.rows.every((row) => getSourceRowNumber(row) !== null)"), true);
  assert.equal(scope.elements.get("statusPanel").className, "status-panel success");
  // Guard: the first parse keeps its row preview; the whole text is parsed again only after the count.
  assert.deepEqual(scope.papaOptions(), [
    { header: true, preview: 100001 },
    { header: false, preview: undefined },
    { header: true, preview: undefined },
    { header: false, preview: undefined }
  ]);
});

test("a CSV over the row limit fails even when blank lines fill the row preview", async () => {
  const text = ["值", "", "", "", "", "", ...Array.from({ length: 100001 }, (_, index) => String(index))].join("\r\n");
  const scope = await importCsvFile(`${text}\r\n`, "over-with-blanks.csv");
  assert.equal(scope.evaluate("state.rows.length"), 0);
  assert.equal(scope.elements.get("statusPanel").textContent, "CSV 超过 100,000 行数据限制，请拆分文件后重试。");
  assert.equal(scope.papaCalls(), 2);
});

test("guard: a CSV with exactly 100,000 rows and trailing blank lines imports all of them", async () => {
  const text = ["值", ...Array.from({ length: 100000 }, (_, index) => String(index)), "", "", ""].join("\r\n");
  const scope = await importCsvFile(`${text}\r\n`, "exact-with-blanks.csv");
  assert.equal(scope.evaluate("state.rows.length"), 100000);
  assert.equal(scope.evaluate("getSourceRowNumber(state.rows[99999])"), 100001);
});

test("a titled CSV whose blank lines fill the row preview imports every row after the retry", async () => {
  const scope = await importCsvFile(`成绩单\r\n编号,值\r\n${blankLineRows(60000)}`, "titled-blank-lines.csv");
  assert.equal(scope.evaluate('state.fields.join(",")'), "编号,值");
  assert.equal(scope.evaluate("state.rows.length"), 60000);
  assert.equal(scope.evaluate("getSourceRowNumber(state.rows[0])"), 3);
  assert.equal(scope.evaluate("getSourceRowNumber(state.rows[59999])"), 120001);
  assert.match(scope.elements.get("statusPanel").textContent, /表头在第 2 行，已跳过上方 1 行：「成绩单」。$/);
});

test("v2.8.0 errors: the fixture's cells by field, types and missing counts match known-issues.json", async () => {
  const scope = await importStage3Fixture("公式错误.xlsx");
  const expected = knownIssues["公式错误.xlsx"];
  assert.deepEqual(formulaErrors(scope), expected.formulaErrors);
  assert.deepEqual(importedSummary(scope.evaluate).types, expected.expectedTypes.map((item) => item.expected));
  assert.equal(scope.evaluate("state.totalMissing"), expected.expectedTotals.totalMissing);
  // Rows 7 and 12 hold nothing but errors and column G has no header: known limits, not listed.
  assert.equal(scope.evaluate("state.rows.map(getSourceRowNumber).join()"), "2,3,4,5,6,8,9,10,11");
  assert.equal(scope.evaluate('state.fields.join("|")'), "产品|单价|数量|金额|利润率|备注");
  // The summary does not follow the field configuration.
  const before = scope.evaluate("JSON.stringify(state.formulaErrors)");
  scope.evaluate('changeFieldType("利润率", "ignore")');
  assert.equal(scope.evaluate("JSON.stringify(state.formulaErrors)"), before);
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.equal(scope.evaluate("JSON.stringify(state.formulaErrors)"), before);
});

test("v2.8.0 errors: a sheet with error cells imports exactly like the same sheet with blank cells", async () => {
  const withErrors = [["名", "额", "说明"], ["A", 10, "好"], ["B", { e: 7 }, { e: 42 }], ["C", 30, { e: 0 }], ["D", { e: 15 }, "好"]];
  const blank = withErrors.map((row) => row.map((value) => (value && typeof value === "object" ? null : value)));
  const summarize = (scope) => scope.evaluate("JSON.stringify({ rows: state.rows, profiles: state.profiles, stats: state.qualityNumericStats, missing: state.totalMissing, categories: listProblemCategories().filter((item) => item.kind !== \"formulaError\") })");
  const a = await importWorkbookFile(buildErrorWorkbook(withErrors));
  const b = await importWorkbookFile(buildErrorWorkbook(blank));
  assert.equal(summarize(a), summarize(b));
  assert.deepEqual(formulaErrors(a).map((item) => [item.field, item.count]), [["额", 2], ["说明", 2]]);
  assert.deepEqual(formulaErrors(b), []);
});

test("v2.8.0 errors: !ref away from A1, cells outside the table, rows and columns that drop out", async () => {
  // A8 and B8 sit left of the table: a reader that forgets the column offset reads them for
  // the first column, and one that forgets the row offset reads other rows' cells.
  const scope = await importWorkbookFile((() => {
    const worksheet = XLSX.utils.aoa_to_sheet([["名", "额", "备注"], ["A", 10, "好"], ["B", null, null], ["C", 30, "好"]], { origin: "C5" });
    worksheet.D7 = { t: "e", v: 7 };
    worksheet.E7 = { t: "e", v: 42 };
    worksheet.A8 = { t: "e", v: 15 };
    worksheet.B8 = { t: "e", v: 15 };
    worksheet["!ref"] = "C5:E8";
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "S");
    return XLSX.write(workbook, { type: "array", bookType: "xlsx" });
  })());
  assert.equal(scope.evaluate("state.rows.map(getSourceRowNumber).join()"), "6,7,8");
  assert.deepEqual(formulaErrors(scope), [
    { field: "额", count: 1, byError: { "#DIV/0!": 1 }, lines: [7] },
    { field: "备注", count: 1, byError: { "#N/A": 1 }, lines: [7] }
  ]);
  // Known limits: whole rows of errors and error-only columns without a header are not listed.
  const dropped = await importWorkbookFile(buildErrorWorkbook([["名", "额", null], ["A", 1, { e: 7 }], [{ e: 7 }, { e: 42 }], ["B", 2], [{ e: 7 }, { e: 7 }]]));
  assert.equal(dropped.evaluate('state.fields.join("|")'), "名|额");
  assert.equal(dropped.evaluate("state.rows.length"), 2);
  assert.deepEqual(formulaErrors(dropped), []);
  // At most ten row numbers per field; the count stays whole.
  const many = await importWorkbookFile(buildErrorWorkbook([["名", "额"], ["A", 1], ...Array.from({ length: 12 }, (_, index) => [`N${index}`, { e: 7 }])]));
  assert.deepEqual(formulaErrors(many), [{ field: "额", count: 12, byError: { "#DIV/0!": 12 }, lines: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }]);
});

test("v2.8.0 errors: the text comes from cell.w of error cells only, then the code table, never #WTF?", async () => {
  const { evaluate } = createExcelContext();
  assert.deepEqual(JSON.parse(evaluate(`JSON.stringify([
    readExcelErrorText({ t: "e", v: 7, w: "#DIV/0!" }),
    readExcelErrorText({ t: "e", w: "#SPILL!" }),
    readExcelErrorText({ t: "e", v: 42, w: "2024-01-01" }),
    readExcelErrorText({ t: "e", v: 0 }),
    readExcelErrorText({ t: "e", v: 99 }),
    readExcelErrorText({ t: "e", w: "not-an-error" }),
    readExcelErrorText({ t: "e", v: 255, w: "#WTF?" }),
    readExcelErrorText({ t: "e", w: "#WTF?" })
  ])`)), ["#DIV/0!", "#SPILL!", "#N/A", "#NULL!", "#错误", "#错误", "#错误", "#错误"]);
  // SheetJS's own placeholder reaches cell.w through a real file too.
  const placeholder = await importWorkbookFile(buildErrorWorkbook([["名", "额"], ["A", 1], ["B", { e: 255 }], ["C", 2]]));
  assert.deepEqual(formulaErrors(placeholder), [{ field: "额", count: 1, byError: { "#错误": 1 }, lines: [3] }]);
  // Empty-looking cells of other types are not errors, whatever their w says.
  const scope = createExcelContext();
  put(scope.context, "__sheet", { "!ref": "A1:B3", A1: { t: "s", v: "名" }, B1: { t: "s", v: "额" }, A2: { t: "s", v: "x" }, B2: { t: "s", v: "", w: "#DIV/0!" }, A3: { t: "s", v: "y" }, B3: { t: "z", w: "#N/A" } });
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify((() => { const read = createExcelCellErrorReader(__sheet); return [read(1, 1), read(2, 1), read(1, 0), read(9, 9)]; })())")), ["", "", "", ""]);
  // The reader is asked only about cells that read as empty.
  const asked = JSON.parse(scope.evaluate(`JSON.stringify((() => {
    const seen = [];
    buildExcelTabularData([["名", "额"], ["x", 1], ["y", ""]], [["名", "额"], ["x", 1], ["y", ""]], "S", null, 1, (row, column) => { seen.push([row, column]); return ""; });
    return seen;
  })())`));
  assert.deepEqual(asked, [[2, 1]]);
});

test("v2.8.0 errors: xls files read the same, CSV text stays text", async () => {
  const xls = await importWorkbookFile(buildErrorWorkbook([["名", "额"], ["A", 1], ["B", { e: 7 }], ["C", { e: 0 }], ["D", 2]], { bookType: "xls" }), "t.xls");
  assert.deepEqual(formulaErrors(xls), [{ field: "额", count: 2, byError: { "#DIV/0!": 1, "#NULL!": 1 }, lines: [3, 4] }]);
  // A format problem and a placeholder, no formula error.
  const csv = await importCsvFile("名,额,说明\r\nA,1,#N/A\r\nB,2,好\r\nC,3,好\r\nD,4,好\r\nE,#DIV/0!,好\r\n");
  assert.deepEqual(formulaErrors(csv), []);
  assert.equal(csv.evaluate('getFieldProfile("额").conversionFailureCount'), 1);
  assert.equal(csv.evaluate("state.placeholders.map((entry) => entry.key).join()"), "#N/A");
});

test("v2.8.0 state: a later commit and resetAnalysisState() clear the formula errors", async () => {
  const scope = await importStage3Fixture("公式错误.xlsx");
  assert.equal(scope.evaluate("state.sourceFormulaErrors.has(state.rows[1])"), true);
  assert.equal(scope.evaluate("state.sourceFormulaErrors.has(state.rows[0])"), false);
  put(scope.context, "__oldRow", scope.evaluate("state.rows[1]"));
  put(scope.context, "__cityRows", [{ 城市: "上海" }]);
  // The same import id, so resetAnalysisState() in beginImport() cannot hide a commit that keeps them.
  scope.evaluate('commitTabularData(["城市"], __cityRows, "later.csv", state.activeImportId)');
  assert.equal(scope.evaluate("state.sourceFormulaErrors.has(__oldRow)"), false);
  assert.equal(scope.evaluate("state.formulaErrors.length"), 0);
  // A list of another length is not aligned with the rows: no error is kept.
  put(scope.context, "__twoRows", [{ 城市: "上海" }, { 城市: "北京" }]);
  scope.evaluate('commitTabularData(["城市"], __twoRows, "short.csv", state.activeImportId, [], "", null, null, null, [{ 城市: "#N/A" }])');
  assert.equal(scope.evaluate("state.sourceFormulaErrors.has(__twoRows[0])"), false);
  assert.equal(scope.evaluate("state.formulaErrors.length"), 0);

  const again = await importStage3Fixture("公式错误.xlsx");
  put(again.context, "__keptRow", again.evaluate("state.rows[1]"));
  again.evaluate("resetAnalysisState()");
  assert.equal(again.evaluate("state.sourceFormulaErrors.has(__keptRow)"), false);
  assert.equal(again.evaluate("state.formulaErrors.length"), 0);
});

// SheetJS applies a date number format to text and boolean cells under
// sheet_to_json(raw: true), so the importer gives them their own value back. These sheets
// are built cell by cell, with shared strings as Excel stores them.
const DATE_FORMAT = "yyyy-mm-dd";
// Excel serial numbers: 45418 is 2024-05-06.
const dateCell = (serial) => ({ t: "n", v: serial, z: DATE_FORMAT });
const textCell = (text, format) => (format ? { t: "s", v: text, z: format } : { t: "s", v: text });

async function importCellSheet(cells, ref, bookType = "xlsx") {
  const scope = createExcelContext();
  const bytes = buildCellSheetBuffer(cells, ref, bookType);
  put(scope.context, "__cellFile", {
    name: bookType === "xlsx" ? "cells.xlsx" : "cells.xls",
    size: bytes.length,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
  });
  await scope.evaluate("parseDataFile(__cellFile)");
  return scope;
}

const cellSheetFields = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.fields)"));
const cellSheetColumn = (scope, field) => JSON.parse(scope.evaluate(`JSON.stringify(state.rows.map((row) => row[${JSON.stringify(field)}]))`));
const cellSheetProfile = (scope, field) => JSON.parse(scope.evaluate(`JSON.stringify(getFieldProfile(${JSON.stringify(field)}))`));

// A whole column under a date format, its header too: six dates and two texts.
const WHOLE_DATE_COLUMN = {
  A1: textCell("姓名"), B1: textCell("入职日期", DATE_FORMAT),
  A2: textCell("甲"), B2: dateCell(45418),
  A3: textCell("乙"), B3: textCell("待定", DATE_FORMAT),
  A4: textCell("丙"), B4: textCell("2021/3/5", DATE_FORMAT),
  A5: textCell("丁"), B5: dateCell(45419),
  A6: textCell("戊"), B6: dateCell(45420),
  A7: textCell("己"), B7: dateCell(45421),
  A8: textCell("庚"), B8: dateCell(45422),
  A9: textCell("辛"), B9: dateCell(45423)
};

for (const bookType of ["xlsx", "biff8"]) {
  test(`v2.8.1 a whole column under a date format imports with its header and texts (${bookType})`, async () => {
    const scope = await importCellSheet(WHOLE_DATE_COLUMN, "A1:B9", bookType);
    assert.deepEqual(cellSheetFields(scope), ["姓名", "入职日期"]);
    assert.deepEqual(cellSheetColumn(scope, "入职日期"), ["2024-05-06", "待定", "2021/3/5", "2024-05-07", "2024-05-08", "2024-05-09", "2024-05-10", "2024-05-11"]);
    const profile = cellSheetProfile(scope, "入职日期");
    assert.equal(profile.typeKey, "date");
    assert.equal(profile.missingCount, 0);
    assert.equal(profile.conversionFailureCount, 1);
    assert.deepEqual(profile.conversionFailureSamples, ["待定"]);
  });
}

test("v2.8.1 empty, blank, boolean and number-like cells under a date format keep their own values", async () => {
  const cells = {
    A1: textCell("名"), B1: textCell("值"),
    A2: textCell("空串"), B2: textCell("", DATE_FORMAT),
    A3: textCell("全空格"), B3: textCell("  ", DATE_FORMAT),
    A4: textCell("公式空串"), B4: { t: "s", v: "", f: 'IF(1=1,"",1)', z: DATE_FORMAT },
    A5: textCell("布尔"), B5: { t: "b", v: true, z: DATE_FORMAT },
    A6: textCell("数字文本"), B6: textCell("45418", DATE_FORMAT),
    A7: textCell("真日期"), B7: dateCell(45418)
  };
  const scope = await importCellSheet(cells, "A1:B7");
  const values = cellSheetColumn(scope, "值");
  assert.deepEqual(values, ["", "  ", "", "true", "45418", "2024-05-06"]);
  assert.equal(cellSheetProfile(scope, "值").missingCount, 3);
  assert.ok(!values.includes("1899-12-31"));
  assert.ok(!values.includes("1900-01-01"));
});

test("v2.8.1 guard: dates stay dates and cells without a date format read as before", async () => {
  const cells = {
    A1: textCell("真日期"), B1: textCell("文本"), C1: textCell("数字"), D1: textCell("小数"), E1: textCell("带时间"),
    A2: dateCell(45418), B2: textCell("待定"), C2: { t: "n", v: 45418 }, D2: { t: "n", v: 3.5, z: "0.00" }, E2: { t: "n", v: 45418.4375, z: "yyyy-mm-dd hh:mm" },
    A3: dateCell(45419), B3: textCell("2021/3/5"), C3: { t: "n", v: 7 }, D3: { t: "n", v: 45418, z: "0.00" }, E3: { t: "n", v: 45419.5, z: "yyyy-mm-dd hh:mm" },
    A4: dateCell(45420), B4: textCell("  "), C4: { t: "b", v: true }, D4: textCell("x", "0.00"), E4: dateCell(45420)
  };
  const scope = await importCellSheet(cells, "A1:E4");
  assert.deepEqual(cellSheetColumn(scope, "真日期"), ["2024-05-06", "2024-05-07", "2024-05-08"]);
  assert.deepEqual(cellSheetColumn(scope, "文本"), ["待定", "2021/3/5", "  "]);
  assert.deepEqual(cellSheetColumn(scope, "数字"), ["45418", "7", "true"]);
  assert.deepEqual(cellSheetColumn(scope, "小数"), ["3.5", "45418", "x"]);
  assert.deepEqual(cellSheetColumn(scope, "带时间"), ["2024-05-06", "2024-05-07", "2024-05-08"]);
});

test("v2.8.1 cells under a date format are found on a sheet that does not start at A1", async () => {
  const cells = {
    B3: textCell("名"), C3: textCell("入职日期", DATE_FORMAT),
    B4: textCell("甲"), C4: dateCell(45418),
    B5: textCell("乙"), C5: textCell("待定", DATE_FORMAT),
    B6: textCell("丙"), C6: { t: "b", v: true, z: DATE_FORMAT }
  };
  const scope = await importCellSheet(cells, "B3:C6");
  assert.deepEqual(cellSheetFields(scope), ["名", "入职日期"]);
  assert.deepEqual(cellSheetColumn(scope, "入职日期"), ["2024-05-06", "待定", "true"]);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.rows.map(getSourceRowNumber))")), [4, 5, 6]);
});

test("v2.9.0 Excel: date cells are recorded per row and column, with title rows and a shifted !ref", () => {
  const scope = createExcelContext();
  const worksheet = XLSX.utils.aoa_to_sheet([
    ["2024 报表"],
    [],
    ["名", "日期", "文本日期"],
    ["甲", 45000, "2024-01-01"],
    ["", "", ""],
    ["乙", "2024-01-01", 45001],
    ["丙", 45002, "x"]
  ], { origin: "B3" });
  for (const address of ["C6", "D8", "C9"]) {
    worksheet[address].t = "n";
    worksheet[address].z = DATE_FORMAT;
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "S");
  put(scope.context, "__buffer", XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
  scope.evaluate('importExcelSheet(readExcelSheet(__buffer, "S"), "s.xlsx", "S", beginImport())');
  const read = JSON.parse(scope.evaluate("JSON.stringify(state.rows.map((row) => [getSourceRowNumber(row), state.sourceDateCells.get(row) || null, row.日期, row.文本日期]))"));
  assert.deepEqual(read.map(([line, cells]) => [line, cells && Object.keys(cells).sort()]), [[6, ["日期"]], [8, ["文本日期"]], [9, ["日期"]]]);
  // A date cell and a text with the same characters read alike but are told apart.
  assert.equal(read[1][2], "2024-01-01");
  assert.equal(read[1][1].日期, undefined);
});

test("v2.9.0 Excel: only real date cells count, and a file without them adds nothing", async () => {
  const cells = {
    A1: textCell("名"), B1: textCell("值", DATE_FORMAT),
    A2: textCell("真日期"), B2: dateCell(45418),
    A3: textCell("文本"), B3: textCell("待定", DATE_FORMAT),
    A4: textCell("空串"), B4: textCell("", DATE_FORMAT),
    A5: textCell("布尔"), B5: { t: "b", v: true, z: DATE_FORMAT },
    A6: textCell("文本日期"), B6: textCell("2024-05-06", DATE_FORMAT),
    A7: textCell("数字"), B7: { t: "n", v: 45418, z: "0.00" },
    // Known limitation: a time-only cell is a real number cell and reads as this date.
    A8: textCell("只有时间"), B8: { t: "n", v: 0.4375, z: "hh:mm" }
  };
  const scope = await importCellSheet(cells, "A1:B8");
  const read = JSON.parse(scope.evaluate("JSON.stringify(state.rows.map((row) => [row.名, row.值, Boolean(state.sourceDateCells.get(row)?.值)]))"));
  assert.deepEqual(read, [
    ["真日期", "2024-05-06", true],
    ["文本", "待定", false],
    ["空串", "", false],
    ["布尔", "true", false],
    ["文本日期", "2024-05-06", false],
    ["数字", "45418", false],
    ["只有时间", "1899-12-31", true]
  ]);
  const plain = createExcelContext();
  const direct = plain.evaluate('buildExcelTabularData([["名", "日"], ["甲", "x"]], [["名", "日"], ["甲", "x"]])');
  assert.equal(direct.dateCells, undefined);
  // A Date that reads as empty is no date cell.
  const invalid = plain.evaluate('buildExcelTabularData([["名", "日"], ["甲", new Date(NaN)]], [["名", "日"], ["甲", new Date(NaN)]])');
  assert.equal(invalid.rows[0].日, "");
  assert.equal(invalid.dateCells, undefined);
});

test("v2.9.0 state: a commit replaces the date cells and resetAnalysisState() clears them", async () => {
  const roster = await importStage3Fixture("花名册.xlsx");
  put(roster.context, "__keptRow", roster.evaluate("state.rows[0]"));
  assert.equal(roster.evaluate("state.sourceDateCells.has(__keptRow)"), true);
  // Without beginImport(): the commit itself replaces them.
  roster.evaluate('commitTabularData(["城市"], [{ 城市: "上海" }], "later.csv", state.activeImportId)');
  assert.equal(roster.evaluate("state.sourceDateCells.has(__keptRow)"), false);
  // A list that does not match the rows is left out, as for row numbers and formula errors.
  roster.evaluate('commitTabularData(["日期"], [{ 日期: "2024-01-01" }], "short.csv", state.activeImportId, [], "", null, null, null, null, [{ 日期: true }, { 日期: true }])');
  assert.equal(roster.evaluate("state.sourceDateCells.has(state.rows[0])"), false);

  const cleared = await importStage3Fixture("花名册.xlsx");
  put(cleared.context, "__keptRow", cleared.evaluate("state.rows[0]"));
  cleared.evaluate("resetAnalysisState()");
  assert.equal(cleared.evaluate("state.sourceDateCells.has(__keptRow)"), false);
});

test("v2.9.0 Excel: rows with the same date fields share one frozen record without a prototype", async () => {
  const cells = {
    A1: textCell("名"), B1: textCell("入职"), C1: textCell("离职"),
    A2: textCell("甲"), B2: dateCell(45418), C2: textCell("在职"),
    A3: textCell("乙"), B3: dateCell(45419), C3: textCell("在职"),
    A4: textCell("丙"), B4: dateCell(45420), C4: dateCell(45500),
    A5: textCell("丁"), B5: textCell("待定"), C5: dateCell(45501),
    A6: textCell("戊"), B6: dateCell(45421), C6: dateCell(45502)
  };
  const scope = await importCellSheet(cells, "A1:C6");
  const read = JSON.parse(scope.evaluate(`JSON.stringify((() => {
    const records = state.rows.map((row) => state.sourceDateCells.get(row) || null);
    return {
      fields: records.map((record) => record && Object.keys(record)),
      same: [records[0] === records[1], records[2] === records[4], records[0] === records[2], records[2] === records[3]],
      frozen: records.filter(Boolean).every((record) => Object.isFrozen(record)),
      prototypes: records.filter(Boolean).every((record) => Object.getPrototypeOf(record) === null)
    };
  })())`));
  assert.deepEqual(read.fields, [["入职"], ["入职"], ["入职", "离职"], ["离职"], ["入职", "离职"]]);
  assert.deepEqual(read.same, [true, true, false, false]);
  assert.equal(read.frozen, true);
  assert.equal(read.prototypes, true);
});

test("v2.9.0 guard: text columns named like Object members never count as date cells", async () => {
  const cells = {
    A1: textCell("constructor"), B1: textCell("toString"), C1: textCell("hasOwnProperty"), D1: textCell("日期"),
    A2: textCell("甲"), B2: textCell("乙"), C2: textCell("丙"), D2: dateCell(45418),
    A3: textCell("丁"), B3: textCell("戊"), C3: textCell("己"), D3: dateCell(45419)
  };
  const scope = await importCellSheet(cells, "A1:D3");
  const read = JSON.parse(scope.evaluate(`JSON.stringify(state.rows.map((row) => {
    const record = state.sourceDateCells.get(row);
    return ["constructor", "toString", "hasOwnProperty", "日期"].map((field) => Boolean(record && record[field]));
  }))`));
  assert.deepEqual(read, [[false, false, false, true], [false, false, false, true]]);
});
const v321TwoSheets = () => buildXlsxBuffer([{ name: "说明", rows: [["本工作簿为虚构数据"], ["第二行"]] }, { name: "数据", rows: V321_GOOD_ROWS }]);

test("v3.2.1 commit 1: a multi-sheet file reads its names first and then only the chosen sheet; a single sheet reads twice", async () => {
  const multi = createExcelContext();
  const reads = countXlsxReads(multi);
  putWorkbookFile(multi, v321TwoSheets(), "two.xlsx");
  await multi.evaluate("parseDataFile(__workbookFile)");
  // The list of worksheets shows after one read of the names alone.
  assert.equal(multi.evaluate("Boolean(state.pendingExcel)"), true);
  assert.deepEqual(reads, [{ type: "array", bookSheets: true }]);
  multi.elements.get("excelSheetSelect").value = "数据";
  await multi.evaluate("analyzeSelectedExcelSheet()");
  assert.deepEqual(reads, [{ type: "array", bookSheets: true }, { type: "array", cellDates: true, cellNF: true, sheets: "数据" }]);
  assert.equal(multi.evaluate("state.rows.length"), 3);
  // A single sheet: the names, then that sheet.
  const single = createExcelContext();
  const singleReads = countXlsxReads(single);
  putWorkbookFile(single, buildXlsxBuffer([{ name: "S1", rows: V321_GOOD_ROWS }]), "one.xlsx");
  await single.evaluate("parseDataFile(__workbookFile)");
  assert.deepEqual(singleReads, [{ type: "array", bookSheets: true }, { type: "array", cellDates: true, cellNF: true, sheets: "S1" }]);
  assert.equal(single.evaluate("state.rows.length"), 3);
  // The waiting state keeps the file's bytes and names, never a parsed workbook.
  assert.deepEqual(JSON.parse(multi.evaluate("JSON.stringify(Object.keys(state.pendingExcel || {}))")), []);
  const waiting = createExcelContext();
  countXlsxReads(waiting);
  const waitingBook = Buffer.from(v321TwoSheets());
  putWorkbookFile(waiting, waitingBook, "two.xlsx");
  await waiting.evaluate("parseDataFile(__workbookFile)");
  assert.deepEqual(JSON.parse(waiting.evaluate("JSON.stringify(Object.keys(state.pendingExcel).sort())")), ["bytes", "fileName", "importId", "sheetNames"]);
  // (The buffer comes from the test's realm, so instanceof ArrayBuffer would be false in the VM.)
  assert.equal(waiting.evaluate("Object.prototype.toString.call(state.pendingExcel.bytes)"), "[object ArrayBuffer]");
  assert.equal(waiting.evaluate("state.pendingExcel.bytes.byteLength"), waitingBook.length);
  assert.deepEqual(JSON.parse(waiting.evaluate("JSON.stringify(state.pendingExcel.sheetNames)")), ["说明", "数据"]);
  // A CSV never reads a workbook.
  const csv = createExcelContext();
  const csvReads = countXlsxReads(csv);
  put(csv.context, "Papa", Papa);
  csv.context.window.Papa = Papa;
  csv.evaluate('parseCsvText("编号,金额\\nA-1,10\\nA-2,20", "a.csv")');
  assert.equal(csv.evaluate("state.rows.length"), 2);
  assert.deepEqual(csvReads, []);
});

test("v3.2.1 commit 1: reading one sheet gives exactly what reading the whole workbook gives, errors too, in both languages", () => {
  const scope = createExcelContext();
  const wide = [Array.from({ length: 201 }, (_, index) => `列${index + 1}`), Array.from({ length: 201 }, (_, index) => index)];
  const books = [
    ...["en-formula-errors.xlsx", "公式错误.xlsx", "花名册.xlsx", "门店报表.xlsx"].map((name) => [name, fs.readFileSync(path.join(STAGE3_FIXTURES, name))]),
    ["excel-import-test.xlsx", fs.readFileSync(path.join(__dirname, "fixtures", "excel-import-test.xlsx"))],
    ["checks.xlsx", Buffer.from(buildXlsxBuffer([
      { name: "好表", rows: V321_GOOD_ROWS },
      { name: "空表", rows: [] },
      { name: "只有表头", rows: [["编号", "金额"]] },
      { name: "没有表头", rows: [[1, 2], [3, 4]] },
      { name: "表头重复", rows: [["编号", "金额", "金额"], ["a", 1, 2]] },
      { name: "超列", rows: wide },
      { name: "有标题行", rows: [["2025 年订单"], [], ["编号", "金额"], ["T-1", 10], ["T-2", 20]] }
    ]))]
  ];
  let compared = 0;
  for (const [name, bytes] of books) {
    put(scope.context, "__bytes", bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    const whole = XLSX.read(scope.context.__bytes, { type: "array", cellDates: true, cellNF: true });
    put(scope.context, "__whole", whole);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(readExcelSheetNames(__bytes))")), whole.SheetNames, name);
    for (const sheetName of whole.SheetNames) {
      put(scope.context, "__sheetName", sheetName);
      for (const language of ["zh", "en"]) {
        const [one, all] = JSON.parse(scope.evaluate(`(() => {
          currentLanguage = ${JSON.stringify(language)};
          const run = (read) => { try { return JSON.stringify(read()); } catch (error) { return "error: " + error.message; } };
          const one = run(() => readExcelSheet(__bytes, __sheetName));
          const all = run(() => {
            const worksheet = __whole.Sheets[__sheetName];
            if (!worksheet || !worksheet["!ref"]) throw languageError(Lp(\`工作表「\${__sheetName}」为空，请选择包含表头和数据的工作表。\`, \`The worksheet “\${__sheetName}” is empty; choose one with a header row and data.\`));
            return readExcelSheetTable(worksheet, __sheetName);
          });
          currentLanguage = "zh";
          return JSON.stringify([one, all]);
        })()`));
        assert.equal(one, all, `${name} / ${sheetName} / ${language}`);
        compared += 1;
      }
    }
  }
  // 4 single sheets, 4 sheets of excel-import-test.xlsx and 7 of checks.xlsx, twice each.
  assert.equal(compared, 30);
});

test("v3.2.1 commit 1: the chosen sheet says it is being read; a sheet that fails leaves the list waiting, the error rewritable", async () => {
  const scope = createExcelContext();
  putWorkbookFile(scope, buildXlsxBuffer([{ name: "好表", rows: V321_GOOD_ROWS }, { name: "只有表头", rows: [["编号", "金额"]] }]), "book.xlsx");
  await scope.evaluate("parseDataFile(__workbookFile)");
  let focused = 0;
  scope.elements.get("confirmSheetSelection").focus = () => { focused += 1; };
  // (A header that cannot be read opens the panel instead, v4.5.0.)
  scope.elements.get("excelSheetSelect").value = "只有表头";
  const pending = scope.evaluate("state.pendingExcel");
  const done = scope.evaluate("analyzeSelectedExcelSheet()");
  // Before the read: the message, the page busy, the switches locked.
  assert.equal(textOf(scope, "sheetSelectionMessage"), "正在读取并分析工作表「只有表头」...");
  assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), true);
  assert.equal(scope.elements.get("languageSwitch").disabled, true);
  await done;
  assert.equal(textOf(scope, "sheetSelectionMessage"), "工作表「只有表头」只有表头，没有可分析的数据行。");
  assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
  assert.equal(scope.evaluate("state.pendingExcel") === pending, true);
  assert.equal(focused, 1);
  // The error is kept as a function: written again in English (the switch itself is locked while
  // a sheet waits, so the rewrite is called directly).
  scope.evaluate('setInterfaceLanguage("en"); rewriteOneOffMessages()');
  assert.equal(textOf(scope, "sheetSelectionMessage"), "The worksheet “只有表头” has only a header row and no data to analyze.");
  scope.evaluate('setInterfaceLanguage("zh")');
  // A good sheet afterwards: analyzed, and the message is gone, also from the rewrite list.
  scope.elements.get("excelSheetSelect").value = "好表";
  await scope.evaluate("analyzeSelectedExcelSheet()");
  assert.equal(scope.evaluate("state.rows.length"), 3);
  assert.equal(textOf(scope, "sheetSelectionMessage"), "");
  assert.equal(scope.evaluate("oneOffMessages.has(dom.sheetSelectionMessage)"), false);
});

test("v3.2.1 commit 1: an unexpected error while the chosen sheet is committed ends the import with the error", async () => {
  const scope = createExcelContext();
  putWorkbookFile(scope, v321TwoSheets(), "two.xlsx");
  await scope.evaluate("parseDataFile(__workbookFile)");
  scope.evaluate('countDuplicateRows = () => { throw new Error("commit broke"); }');
  scope.elements.get("excelSheetSelect").value = "数据";
  let rejected = null;
  await scope.evaluate("analyzeSelectedExcelSheet()").catch((error) => { rejected = error; });
  assert.equal(rejected, null);
  assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
  assert.equal(scope.elements.get("csvFile").disabled, false);
  assert.equal(scope.elements.get("languageSwitch").disabled, false);
  assert.equal(textOf(scope, "statusPanel"), "commit broke");
  assert.match(scope.elements.get("statusPanel").className, /\berror\b/);
  assert.equal(scope.evaluate("state.rows.length"), 0);
});

// ---- The check after the frame in the sheet list ----

// A multi-sheet file waiting in the list, with yieldToBrowser() held until release() is called.
async function v321HeldSheetList(sheets) {
  const scope = createExcelContext();
  const reads = countXlsxReads(scope);
  put(scope.context, "Papa", Papa);
  scope.context.window.Papa = Papa;
  putWorkbookFile(scope, buildXlsxBuffer(sheets), "book.xlsx");
  await scope.evaluate("parseDataFile(__workbookFile)");
  assert.equal(scope.evaluate("Boolean(state.pendingExcel)"), true);
  scope.evaluate("globalThis.__realYield = yieldToBrowser; yieldToBrowser = () => new Promise((resolve) => { globalThis.__releaseYield = resolve; })");
  return {
    scope,
    reads,
    release: () => scope.evaluate("globalThis.__releaseYield()"),
    restore: () => scope.evaluate("yieldToBrowser = globalThis.__realYield")
  };
}

const V321_NEW_CSV = "城市,人数\n北京,1\n上海,2\n广州,3";

test("v3.2.1 commit 1b: an import begun while a failing sheet waits for its frame is left alone", async () => {
  const held = await v321HeldSheetList([{ name: "好表", rows: V321_GOOD_ROWS }, { name: "只有表头", rows: [["编号", "金额"]] }]);
  const { scope, reads } = held;
  try {
    assert.equal(reads.length, 1);
    scope.elements.get("excelSheetSelect").value = "只有表头";
    const choosing = scope.evaluate("analyzeSelectedExcelSheet()");
    assert.equal(textOf(scope, "sheetSelectionMessage"), "正在读取并分析工作表「只有表头」...");
    // Another file begins while the frame is drawn: still being read (loading), its own message.
    put(scope.context, "__newCsv", V321_NEW_CSV);
    const importId = scope.evaluate('globalThis.__newImport = beginImport(); setStatus("正在读取 new.csv ..."); __newImport');
    held.release();
    await choosing;
    // The sheet was never read, and nothing of it reached the page or the new import.
    assert.equal(reads.length, 1);
    assert.equal(textOf(scope, "sheetSelectionMessage"), "");
    assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), true);
    assert.equal(textOf(scope, "statusPanel"), "正在读取 new.csv ...");
    assert.doesNotMatch(scope.elements.get("statusPanel").className, /\berror\b/);
    assert.equal(scope.evaluate("state.activeImportId"), importId);
    // The new import finishes as its own.
    scope.evaluate("parseCsvText(__newCsv, \"new.csv\", __newImport)");
    assert.equal(scope.evaluate("state.sourceFileName"), "new.csv");
    assert.equal(scope.evaluate("state.rows.length"), 3);
    assert.equal(textOf(scope, "statusPanel"), "new.csv 已成功载入，分析结果已生成。");
    assert.equal(textOf(scope, "sheetSelectionMessage"), "");
  } finally {
    held.restore();
  }
});

test("v3.2.1 commit 1b: an import done while a readable sheet waits for its frame is not overwritten", async () => {
  const held = await v321HeldSheetList([{ name: "说明", rows: [["本工作簿为虚构数据"], ["第二行"]] }, { name: "数据", rows: V321_GOOD_ROWS }]);
  const { scope, reads } = held;
  try {
    scope.elements.get("excelSheetSelect").value = "数据";
    const choosing = scope.evaluate("analyzeSelectedExcelSheet()");
    put(scope.context, "__newCsv", V321_NEW_CSV);
    scope.evaluate('parseCsvText(__newCsv, "new.csv")');
    assert.equal(scope.evaluate("state.sourceFileName"), "new.csv");
    const status = textOf(scope, "statusPanel");
    held.release();
    await choosing;
    assert.equal(reads.length, 1);
    assert.equal(scope.evaluate("state.sourceFileName"), "new.csv");
    assert.equal(scope.evaluate("state.sourceSheetName"), "");
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.fields)")), ["城市", "人数"]);
    assert.equal(scope.evaluate("state.rows.length"), 3);
    assert.equal(textOf(scope, "statusPanel"), status);
    assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
    assert.equal(textOf(scope, "sheetSelectionMessage"), "");
  } finally {
    held.restore();
  }
});
const V321_FIXED_TIME = "new Date(2026, 10, 23, 12, 0, 0)";

// Everything a user could set on an analysis: cells cleared, places kept, a filter, a column type, a
// breakdown, the panel of 统一写法 and an open category of problem rows.
function v321ApplyScenario(scope) {
  scope.evaluate("__clearCommonWritings()");
  // Every card left, then the total and the repeated rows are kept as they are (不用改).
  scope.evaluate("state.checkupSummary.kinds.map((item) => item.kind).forEach((kind) => keepPlaces(kind))");
  scope.evaluate('changeFieldType("Rep", "ignore")');
  // The bar on a kind of problem, then the panel over it.
  scope.evaluate("openDataJump({ category: state.problemCategories[0] })");
  scope.evaluate("openDataStandardize()");
  // The cells cleared count as exported: the question before a switch has its own tests.
  scope.evaluate("state.exportedFingerprint = buildContentFingerprint()");
  // Every one of them took: the comparison below can tell a switch that kept any of them.
  const set = JSON.parse(scope.evaluate(`JSON.stringify({
    steps: state.editSteps.length,
    kept: [state.keptTotals.length, state.keptPlaces.has("duplicateRows")],
    types: Object.keys(state.manualFieldTypes).length,
    batch: Boolean(state.dataBatch), problems: Boolean(state.dataJump)
  })`));
  assert.deepEqual(set, { steps: 1, kept: [1, true], types: 1, batch: true, problems: true });
}

// What the page shows of an analysis: the report (time fixed), the status bar, the sidebar, the
// file names and the figures.
function v321Snapshot(scope) {
  scope.evaluate(`state.analysisCompletedAt = ${V321_FIXED_TIME}`);
  return JSON.parse(scope.evaluate(`JSON.stringify({
    report: buildHtmlReport(buildReportData(${V321_FIXED_TIME})),
    status: dom.statusPanel.textContent, summary: dom.statusNoteSummary.textContent,
    sourceName: dom.sourceName.textContent, title: dom.sourceName.title, topbar: dom.topbarFileName.textContent,
    size: dom.sidebarFileSize.textContent,
    names: [buildReportFileName("html", ${V321_FIXED_TIME}), buildCleanedFileName("csv", ${V321_FIXED_TIME}), buildCleanedFileName("changes", ${V321_FIXED_TIME}), buildProblemRowsFileName(state.problemCategories[0] || { kind: "missing", field: "x" }, ${V321_FIXED_TIME})],
    fields: state.fields, rows: state.rows.length, types: state.profiles.map((profile) => profile.typeKey), typeNotice: state.fieldTypeNotice, typesRow: dom.sidebarTypesRow.classList.contains("hidden"),
    module: document.body.dataset.module ?? null,
    // The one-off messages of the old analysis (and the switch's own) must be gone as after an import.
    messages: ["sidebarSheetMessage", "uploadSheetMessage", "dataJumpMessage", "checkupToastText", "checkupToastNote", "dataBatchSummary", "dataEditMessage", "cleanedExportStatus", "changesExportStatus", "reportExportStatus"].map((id) => [id, document.getElementById(id).textContent])
  })`));
}

// The snapshot without the worksheet lists' own messages (a failed switch writes its error there).
const v321WithoutSheetMessages = (snapshot) => ({ ...snapshot, messages: snapshot.messages.filter(([id]) => !/SheetMessage$/.test(id)) });

test("v3.2.1 commit 2: switching worksheets gives exactly what importing the file and choosing that sheet gives", async () => {
  for (const language of ["zh", "en"]) {
    const { scope } = await v321ImportSheet("Orders", { language });
    v321ApplyScenario(scope);
    await scope.evaluate('switchExcelSheet("Second", "sidebar")');
    const fresh = await v321ImportSheet("Second", { language });
    assert.deepEqual(v321Snapshot(scope), v321Snapshot(fresh.scope), language);
    assert.equal(scope.evaluate("state.sourceSheetName"), "Second");
  }
});

test("v3.2.1 commit 2: a switch clears what was kept as is, the changes, the column types and the rest", async () => {
  const { scope } = await v321ImportSheet("Orders");
  v321ApplyScenario(scope);
  await scope.evaluate('switchExcelSheet("Second", "sidebar")');
  const after = JSON.parse(scope.evaluate(`JSON.stringify({
    kept: [state.keptPlaces.size, state.keptTotals, state.keptFound && Object.keys(state.keptFound.places)], steps: state.editSteps,
    types: state.manualFieldTypes, readAs: state.profiles.map((profile) => profile.typeKey), inferred: state.profiles.map((profile) => profile.inferredTypeKey),
    problems: state.dataJump, batch: state.dataBatch,
    module: document.body.dataset.module, dataPage: state.dataPage
  })`));
  assert.deepEqual(after.kept, [0, [], []]);
  assert.deepEqual(after.steps, []);
  assert.deepEqual(after.types, {});
  assert.deepEqual(after.readAs, after.inferred);
  assert.equal(after.problems, null);
  assert.equal(after.batch, null);
  assert.equal(after.module, "overviewSection");
  assert.equal(after.dataPage, 1);
});

test("v3.2.1 commit 2: a sheet that fails leaves the current analysis as it was, the error under the list in both languages", async () => {
  const { scope, reads } = await v321ImportSheet("Orders");
  v321ApplyScenario(scope);
  const before = v321Snapshot(scope);
  const kept = scope.evaluate("state.keptExcel");
  const importId = scope.evaluate("state.activeImportId");
  const errors = {
    Empty: ["工作表「Empty」为空，请选择包含表头和数据的工作表。", "The worksheet “Empty” is empty; choose one with a header row and data."],
    HeaderOnly: ["工作表「HeaderOnly」只有表头，没有可分析的数据行。", "The worksheet “HeaderOnly” has only a header row and no data to analyze."]
  };
  for (const [sheet, [zh, en]] of Object.entries(errors)) {
    const readsBefore = reads.length;
    await scope.evaluate(`switchExcelSheet(${JSON.stringify(sheet)}, "sidebar")`);
    assert.equal(reads.length, readsBefore + 1, sheet);
    assert.equal(textOf(scope, "sidebarSheetMessage"), zh);
    assert.match(scope.elements.get("sidebarSheetMessage").className, /\berror\b/);
    scope.evaluate('setInterfaceLanguage("en")');
    assert.equal(textOf(scope, "sidebarSheetMessage"), en);
    scope.evaluate('setInterfaceLanguage("zh")');
    assert.equal(textOf(scope, "sidebarSheetMessage"), zh);
    assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
    assert.deepEqual([scope.elements.get("languageSwitch").disabled, scope.elements.get("sidebarLanguageSwitch").disabled], [false, false]);
    assert.equal(scope.evaluate("state.keptExcel") === kept, true);
    assert.equal(scope.evaluate("state.activeImportId"), importId);
    assert.deepEqual(v321WithoutSheetMessages(v321Snapshot(scope)), v321WithoutSheetMessages(before), sheet);
  }
  // v4.5.0: one whose header cannot be read says nothing under the list; it is given back for the panel.
  const readsBefore = reads.length;
  const problem = await scope.evaluate('switchExcelSheet("Doubled", "sidebar")');
  assert.equal(reads.length, readsBefore + 1);
  assert.deepEqual([problem.reason.code, problem.reason.field, problem.file.source.sheetName], ["duplicateHeader", "Amount", "Doubled"]);
  assert.equal(textOf(scope, "sidebarSheetMessage"), "");
  assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
  assert.equal(scope.evaluate("state.activeImportId"), importId);
  assert.deepEqual(v321WithoutSheetMessages(v321Snapshot(scope)), v321WithoutSheetMessages(before));
  // From the upload page the error goes under that list.
  await scope.evaluate('switchExcelSheet("Empty", "upload")');
  assert.equal(textOf(scope, "uploadSheetMessage"), errors.Empty[0]);
  assert.deepEqual(v321WithoutSheetMessages(v321Snapshot(scope)), v321WithoutSheetMessages(before));
});

test("v3.2.1 commit 2: only a file with more than one sheet keeps its bytes, until the next import of any kind", async () => {
  const { scope } = await v321ImportSheet("Orders");
  const kept = JSON.parse(scope.evaluate("JSON.stringify({ keys: Object.keys(state.keptExcel).sort(), fileName: state.keptExcel.fileName, sheetNames: state.keptExcel.sheetNames, tag: Object.prototype.toString.call(state.keptExcel.bytes) })"));
  assert.deepEqual(kept, { keys: ["bytes", "fileName", "sheetNames"], fileName: "book.xlsx", sheetNames: ["Orders", "Second", "Empty", "HeaderOnly", "Doubled"], tag: "[object ArrayBuffer]" });
  scope.evaluate("globalThis.__keptBytes = state.keptExcel.bytes");
  // A switch, a failed switch: the same bytes.
  await scope.evaluate('switchExcelSheet("Second", "sidebar")');
  assert.equal(scope.evaluate("state.keptExcel.bytes === __keptBytes"), true);
  await scope.evaluate('switchExcelSheet("Empty", "sidebar")');
  assert.equal(scope.evaluate("state.keptExcel.bytes === __keptBytes"), true);
  // A CSV (the sample button does this too), a single-sheet file, an import error: gone.
  const again = async (action) => {
    const next = await v321ImportSheet("Orders");
    await action(next.scope);
    return next.scope.evaluate("state.keptExcel");
  };
  assert.equal(await again((other) => other.evaluate('parseCsvText("城市,人数\\n北京,1\\n上海,2", "new.csv", beginImport())')), null);
  assert.equal(await again(async (other) => { putWorkbookFile(other, buildXlsxBuffer([{ name: "S1", rows: V321_GOOD_ROWS }]), "one.xlsx"); await other.evaluate("parseDataFile(__workbookFile)"); }), null);
  assert.equal(await again(async (other) => { putWorkbookFile(other, Buffer.from("not a zip"), "bad.xlsx"); await other.evaluate("parseDataFile(__workbookFile)"); }), null);
  // A single-sheet file never keeps them.
  const single = createExcelContext();
  putWorkbookFile(single, buildXlsxBuffer([{ name: "S1", rows: V321_GOOD_ROWS }]), "one.xlsx");
  await single.evaluate("parseDataFile(__workbookFile)");
  assert.equal(single.evaluate("state.rows.length"), 3);
  assert.equal(single.evaluate("state.keptExcel"), null);
});

test("v3.2.1 commit 2: while a sheet is read the page is busy and the language locked; a switch reads only that sheet", async () => {
  const { scope, reads } = await v321ImportSheet("Orders");
  const readsBefore = reads.length;
  const switching = scope.evaluate('switchExcelSheet("Second", "sidebar")');
  assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), true);
  assert.deepEqual([scope.elements.get("languageSwitch").disabled, scope.elements.get("sidebarLanguageSwitch").disabled], [true, true]);
  assert.equal(textOf(scope, "sidebarSheetMessage"), "正在读取并分析工作表「Second」...");
  scope.evaluate("switchInterfaceLanguage()");
  assert.equal(scope.evaluate("currentLanguage"), "zh");
  // A click on another sheet meanwhile does nothing: the message stays the first one's.
  const second = scope.evaluate('switchExcelSheet("HeaderOnly", "sidebar")');
  assert.equal(textOf(scope, "sidebarSheetMessage"), "正在读取并分析工作表「Second」...");
  await second;
  await switching;
  assert.deepEqual(reads.slice(readsBefore), [{ type: "array", cellDates: true, cellNF: true, sheets: "Second" }]);
  assert.equal(scope.evaluate("state.sourceSheetName"), "Second");
  assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
  assert.deepEqual([scope.elements.get("languageSwitch").disabled, scope.elements.get("sidebarLanguageSwitch").disabled], [false, false]);
  // The current sheet and a name not in the file: nothing.
  await scope.evaluate('switchExcelSheet("Second", "sidebar")');
  await scope.evaluate('switchExcelSheet("Nope", "sidebar")');
  assert.equal(reads.length, readsBefore + 1);
});

test("v3.2.1 commit 2: an import begun while a switch waits for its frame wins; the switch reads nothing", async () => {
  const { scope, reads } = await v321ImportSheet("Orders");
  const readsBefore = reads.length;
  scope.evaluate("globalThis.__realYield = yieldToBrowser; yieldToBrowser = () => new Promise((resolve) => { globalThis.__releaseYield = resolve; })");
  try {
    const switching = scope.evaluate('switchExcelSheet("Second", "sidebar")');
    scope.evaluate('parseCsvText("城市,人数\\n北京,1\\n上海,2", "new.csv", beginImport())');
    const status = textOf(scope, "statusPanel");
    scope.evaluate("__releaseYield()");
    await switching;
    assert.equal(reads.length, readsBefore);
    assert.equal(scope.evaluate("state.sourceFileName"), "new.csv");
    assert.equal(scope.evaluate("state.rows.length"), 2);
    assert.equal(scope.evaluate("state.keptExcel"), null);
    assert.equal(textOf(scope, "statusPanel"), status);
    assert.equal(textOf(scope, "sidebarSheetMessage"), "");
    assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
  } finally {
    scope.evaluate("yieldToBrowser = __realYield");
  }
});

test("v3.2.1 commit 2: a reset clears the worksheet lists and their messages for good", async () => {
  const { scope } = await v321ImportSheet("Orders");
  await scope.evaluate('switchExcelSheet("Empty", "sidebar")');
  await scope.evaluate('switchExcelSheet("Empty", "upload")');
  assert.notEqual(textOf(scope, "sidebarSheetMessage"), "");
  assert.notEqual(textOf(scope, "uploadSheetMessage"), "");
  scope.evaluate("beginImport()");
  for (const place of ["sidebar", "upload"]) {
    assert.equal(textOf(scope, `${place}SheetMessage`), "", place);
    assert.equal(scope.evaluate(`oneOffMessages.has(dom.${place}SheetMessage)`), false, place);
    assert.equal(scope.elements.get(`${place}SheetList`).innerHTML, "", place);
    assert.equal(scope.elements.get(`${place}SheetPanel`).classList.contains("hidden"), true, place);
    assert.equal(scope.elements.get(`${place}SheetToggle`).classList.contains("hidden"), true, place);
  }
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(textOf(scope, "sidebarSheetMessage"), "");
  assert.equal(scope.evaluate("state.keptExcel"), null);
});

test("v3.2.1 commit 2: an unexpected error while the other sheet is committed ends the import with the error", async () => {
  const { scope } = await v321ImportSheet("Orders");
  scope.evaluate('countDuplicateRows = () => { throw new Error("commit broke"); }');
  let rejected = null;
  await scope.evaluate('switchExcelSheet("Second", "sidebar")').catch((error) => { rejected = error; });
  assert.equal(rejected, null);
  assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
  assert.equal(scope.elements.get("csvFile").disabled, false);
  assert.equal(scope.elements.get("languageSwitch").disabled, false);
  assert.equal(textOf(scope, "statusPanel"), "commit broke");
  assert.match(scope.elements.get("statusPanel").className, /\berror\b/);
  assert.equal(scope.evaluate("state.rows.length"), 0);
  assert.equal(scope.evaluate("state.keptExcel"), null);
});

// ---- The worksheet list in the sidebar ----

// The fake page has no getAttribute / querySelector and records no focus; these give every fake
// element (they share one prototype) what the worksheet list needs, for one action:
// setAttribute / getAttribute keep the values (as withRecordedAttributes() does), focus() is
// recorded, and querySelector('[data-sheet-index="N"]') answers an item whose focus() is recorded
// with the list it came from. Restored afterwards.
async function withSheetListDom(action) {
  const proto = Object.getPrototypeOf(createScriptContext().evaluate("dom.languageSwitch"));
  const saved = { setAttribute: proto.setAttribute, getAttribute: proto.getAttribute, querySelector: proto.querySelector, focus: proto.focus };
  const focused = [];
  proto.setAttribute = function setAttribute(name, value) { (this.__attributes ??= {})[name] = String(value); };
  proto.getAttribute = function getAttribute(name) { return this.__attributes && name in this.__attributes ? this.__attributes[name] : null; };
  proto.focus = function focus() { focused.push({ element: this }); };
  proto.querySelector = function querySelector(selector) {
    const list = this;
    const index = /^\[data-sheet-index="(\d+)"\]$/.exec(selector)?.[1];
    if (index === undefined || !String(list.innerHTML).includes(`data-sheet-index="${index}"`)) return null;
    return { focus() { focused.push({ list, item: Number(index) }); } };
  };
  try {
    return await action(focused);
  } finally {
    Object.assign(proto, saved);
  }
}

const EN_MULTI_SHEET = path.join(__dirname, "fixtures", "en-multi-sheet.xlsx");

test("v3.2.1 commit 3: a failed switch puts the focus back on the item that was clicked, in either list", async () => {
  await withSheetListDom(async (focused) => {
    for (const place of ["sidebar", "upload"]) {
      const { scope } = await v321ImportSheet("Orders");
      // Empty is the third sheet (index 2); the list draws it as a button.
      assert.match(scope.elements.get(`${place}SheetList`).innerHTML, /data-sheet-index="2"/, place);
      focused.length = 0;
      await scope.evaluate(`switchExcelSheet("Empty", "${place}")`);
      assert.equal(textOf(scope, `${place}SheetMessage`), "工作表「Empty」为空，请选择包含表头和数据的工作表。");
      assert.equal(focused.length, 1, place);
      assert.equal(focused[0].list, scope.elements.get(`${place}SheetList`), place);
      assert.equal(focused[0].item, 2, place);
    }
  });
});

test("v3.2.1 commit 3: with more than one sheet the sidebar names the file alone and the worksheet below it; one sheet as before", async () => {
  const { scope } = await v321ImportSheet("Orders");
  assert.equal(textOf(scope, "sourceName"), "book.xlsx");
  assert.equal(scope.elements.get("sourceName").title, "book.xlsx");
  assert.equal(textOf(scope, "sidebarSheetLine"), "工作表：Orders（共 5 个）");
  assert.equal(scope.elements.get("sidebarSheetLine").classList.contains("hidden"), false);
  assert.equal(scope.elements.get("sidebarSheetToggle").classList.contains("hidden"), false);
  // The top bar, the import message and the report keep “file · sheet”.
  assert.equal(textOf(scope, "topbarFileName"), "book.xlsx · Orders");
  assert.match(textOf(scope, "statusPanel"), /^book\.xlsx · Orders 已成功载入/);
  assert.match(scope.evaluate(`buildHtmlReport(buildReportData(${V321_FIXED_TIME}))`), /book\.xlsx/);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(textOf(scope, "sidebarSheetLine"), "Worksheet: Orders (5 in this file)");
  scope.evaluate('setInterfaceLanguage("zh")');
  await scope.evaluate('switchExcelSheet("Second", "sidebar")');
  assert.equal(textOf(scope, "sourceName"), "book.xlsx");
  assert.equal(textOf(scope, "sidebarSheetLine"), "工作表：Second（共 5 个）");
  // A new import of any kind takes the line away at once (before anything is drawn again).
  scope.evaluate("beginImport()");
  assert.equal(textOf(scope, "sidebarSheetLine"), "");
  assert.equal(scope.elements.get("sidebarSheetLine").classList.contains("hidden"), true);
  // A single sheet: “file · sheet” and no worksheet line or button.
  const single = createExcelContext();
  putWorkbookFile(single, buildXlsxBuffer([{ name: "S1", rows: V321_GOOD_ROWS }]), "one.xlsx");
  await single.evaluate("parseDataFile(__workbookFile)");
  assert.equal(textOf(single, "sourceName"), "one.xlsx · S1");
  assert.equal(textOf(single, "sidebarSheetLine"), "");
  assert.equal(single.elements.get("sidebarSheetLine").classList.contains("hidden"), true);
  assert.equal(single.elements.get("sidebarSheetToggle").classList.contains("hidden"), true);
  assert.equal(single.elements.get("sidebarSheetList").innerHTML, "");
});

test("v3.2.1 commit 3: the list marks the sheet open now, makes the others buttons and escapes the names", async () => {
  const buffer = buildXlsxBuffer([{ name: "a<b>&c", rows: V321_GOOD_ROWS }, { name: "订单", rows: V321_GOOD_ROWS }, { name: "说明", rows: [["备注"]] }]);
  const { scope } = await v321ImportSheet("a<b>&c", { buffer });
  const list = scope.elements.get("sidebarSheetList").innerHTML;
  assert.equal(list, [
    '<li class="sheet-switch-current" aria-current="true"><span class="sheet-switch-name">a&lt;b&gt;&amp;c</span><span class="sheet-switch-now">正在分析</span></li>',
    '<li><button class="sheet-switch-item" type="button" data-sheet-index="1"><span class="sheet-switch-name">订单</span></button></li>',
    '<li><button class="sheet-switch-item" type="button" data-sheet-index="2"><span class="sheet-switch-name">说明</span></button></li>'
  ].join(""));
  assert.equal(scope.elements.get("uploadSheetList").innerHTML, list);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.match(scope.elements.get("sidebarSheetList").innerHTML, /<span class="sheet-switch-now">Current<\/span>/);
  scope.evaluate('setInterfaceLanguage("zh")');
  // A click on an item switches to it (the index, not the name, is in the markup).
  await scope.evaluate('handleSheetSwitchClick({ target: { closest: () => ({ dataset: { sheetIndex: "1" } }) } }, "sidebar")');
  assert.equal(scope.evaluate("state.sourceSheetName"), "订单");
  assert.match(scope.elements.get("sidebarSheetList").innerHTML, /^<li><button[^>]*data-sheet-index="0"><span class="sheet-switch-name">a&lt;b&gt;&amp;c<\/span><\/button><\/li><li class="sheet-switch-current" aria-current="true"><span class="sheet-switch-name">订单<\/span>/);
  // Clicks on the current sheet's line or around the items do nothing.
  await scope.evaluate('handleSheetSwitchClick({ target: { closest: () => null } }, "sidebar")');
  assert.equal(scope.evaluate("state.sourceSheetName"), "订单");
});

test("v3.2.1 commit 3: the button opens and closes the list; Escape closes it, gives the focus back and stops there", async () => {
  await withSheetListDom(async (focused) => {
    const { scope } = await v321ImportSheet("Orders");
    const toggle = scope.elements.get("sidebarSheetToggle");
    const panel = scope.elements.get("sidebarSheetPanel");
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
    assert.equal(panel.classList.contains("hidden"), true);
    scope.evaluate('toggleSheetSwitch("sidebar")');
    assert.deepEqual([toggle.getAttribute("aria-expanded"), panel.classList.contains("hidden")], ["true", false]);
    const event = { key: "Escape", stopped: 0, prevented: 0, stopPropagation() { this.stopped += 1; }, preventDefault() { this.prevented += 1; } };
    put(scope.context, "__escape", event);
    focused.length = 0;
    scope.evaluate('handleSheetSwitchKeydown(__escape, "sidebar")');
    assert.deepEqual([toggle.getAttribute("aria-expanded"), panel.classList.contains("hidden")], ["false", true]);
    assert.deepEqual([event.stopped, event.prevented], [1, 1]);
    assert.equal(focused.length, 1);
    assert.equal(focused[0].element, toggle);
    // Closed: Escape is left to the sidebar (the overlay closes on the next one).
    scope.evaluate('handleSheetSwitchKeydown(__escape, "sidebar")');
    assert.deepEqual([event.stopped, event.prevented], [1, 1]);
    // Other keys do nothing.
    scope.evaluate('toggleSheetSwitch("sidebar")');
    put(scope.context, "__enter", { key: "Enter", stopPropagation() { throw new Error("stopped"); }, preventDefault() { throw new Error("prevented"); } });
    scope.evaluate('handleSheetSwitchKeydown(__enter, "sidebar")');
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    // The list stays open across a language switch and a new render of the sidebar.
    scope.evaluate('setInterfaceLanguage("en"); renderSidebar()');
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    assert.equal(panel.classList.contains("hidden"), false);
  });
});

test("v3.2.1 commit 3: the English multi-sheet fixture is what its generator writes", () => {
  const bytes = fs.readFileSync(EN_MULTI_SHEET);
  assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), "1e7e1e61b264d08a95bf933914b5bf5c26e6554d7ce3a6554083675bd77eb32f");
  const folder = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "en-multi-sheet-"));
  try {
    require("node:child_process").execFileSync(process.execPath, [path.join(__dirname, "fixtures", "gen-en-multi-sheet.cjs"), folder]);
    assert.deepEqual(fs.readFileSync(path.join(folder, "en-multi-sheet.xlsx")), bytes);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
  const names = XLSX.read(bytes, { type: "buffer", bookSheets: true }).SheetNames;
  assert.deepEqual(names, ["Orders", "Customers", "Notes"]);
});

test("v3.2.1 commit 3: an English file in English shows no Chinese in the worksheet list, and Chinese → English → Chinese gives it back", async () => {
  await withSheetListDom(async () => {
    const buffer = fs.readFileSync(EN_MULTI_SHEET);
    const { scope } = await v321ImportSheet("Orders", { buffer });
    scope.evaluate('setSheetSwitchOpen("sidebar", true)');
    await scope.evaluate('switchExcelSheet("Notes", "sidebar")');
    assert.equal(textOf(scope, "sidebarSheetMessage"), "工作表「Notes」只有表头，没有可分析的数据行。");
    const before = elementTexts(scope);
    scope.evaluate('setInterfaceLanguage("en")');
    for (const id of ["sidebarSheetLine", "sidebarSheetList", "sidebarSheetMessage", "sourceName"]) {
      const element = scope.elements.get(id);
      assert.doesNotMatch(`${element.textContent} ${element.innerHTML}`, ENGLISH_BAD, id);
    }
    assert.equal(textOf(scope, "sidebarSheetLine"), "Worksheet: Orders (3 in this file)");
    assert.equal(textOf(scope, "sidebarSheetMessage"), "The worksheet “Notes” has only a header row and no data to analyze.");
    assert.match(scope.elements.get("sidebarSheetList").innerHTML, /Current/);
    assert.equal(scope.elements.get("sidebarSheetToggle").getAttribute("aria-expanded"), "true");
    scope.evaluate('setInterfaceLanguage("zh")');
    const after = elementTexts(scope);
    const changed = Object.keys(before).filter((id) => before[id] !== after[id] && !["languageSwitch", "sidebarLanguageSwitch"].includes(id));
    assert.deepEqual(changed, []);
  });
});

test("v3.2.1 commit 3: the sidebar's markup: the note above the list, every text with an English key", () => {
  // (The data-i18n keys themselves are checked by the static guard: every Chinese text of the page
  // has a key and every key an English text.)
  const html = indexHtmlSource();
  const sidebar = html.slice(html.indexOf('<aside id="appSidebar"'), html.indexOf("</aside>"));
  assertInOrder(sidebar, ['<p id="sourceName"', '<p id="sidebarSheetLine"', '<p id="sidebarFileSize"', '<div class="sidebar-file-actions">', '<button id="sidebarSheetToggle"', 'class="nav-new-analysis secondary-button sidebar-new-analysis"', '<div id="sidebarSheetPanel"', '<p class="sheet-switch-note"', '<ul id="sidebarSheetList"', '<p id="sidebarSheetMessage"']);
  assert.match(sidebar, /<button id="sidebarSheetToggle" class="secondary-button sheet-switch-toggle hidden" type="button" aria-expanded="false" aria-controls="sidebarSheetPanel"><span>换一个工作表<\/span><svg [^>]*aria-hidden="true">/);
  assert.ok(sidebar.includes('<ul id="sidebarSheetList" class="sheet-switch-list" aria-label="本文件的工作表"></ul>'));
  assert.ok(sidebar.includes('<p class="sheet-switch-note">换表会重新分析那张表，现在的改动、“不用改”和改过的字段类型都不会保留。</p>'));
  assert.ok(sidebar.includes('<p id="sidebarSheetMessage" class="sheet-switch-message" role="status" aria-live="polite"></p>'));
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.equal(english["sheetSwitch.toggle"], "Change worksheet");
  assert.equal(english["sheetSwitch.list"], "Worksheets in this file");
  assert.equal(english["sheetSwitch.note"], "Switching analyzes that worksheet from scratch: your changes, what you kept as is and the column types you changed here are not kept.");
  // On phones the list does not scroll inside the scrolling sidebar.
  const css = repoFile("style.css");
  const phone = css.slice(css.indexOf("@media (max-width: 640px)"));
  assert.match(phone.slice(0, phone.indexOf("\n}\n")), /\.sheet-switch-list \{\s*max-height: none;/);
});

// ---- The way back to the analysis follows the language ----

test("v3.2.1 commit 4: 回到「…」的分析 on the upload page is written again in the other language, and back byte for byte", async () => {
  for (const [file, name] of [["csv", "orders.csv"], ["xlsx", "book.xlsx · Orders"]]) {
    const scope = file === "csv"
      ? await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "zh")
      : (await v321ImportSheet("Orders")).scope;
    scope.evaluate("showUploadPage()");
    const chinese = textOf(scope, "returnToAnalysis");
    assert.equal(chinese, `回到「${name}」的分析`);
    scope.evaluate('setInterfaceLanguage("en")');
    assert.equal(textOf(scope, "returnToAnalysis"), `Back to the analysis of “${name}”`);
    scope.evaluate('setInterfaceLanguage("zh")');
    assert.equal(textOf(scope, "returnToAnalysis"), chinese);
    // Back to the analysis: the entry is gone, and a later switch does not write it back.
    scope.evaluate("returnToAnalysis()");
    assert.equal(textOf(scope, "returnToAnalysis"), "");
    scope.evaluate('setInterfaceLanguage("en")');
    assert.equal(textOf(scope, "returnToAnalysis"), "");
    scope.evaluate('setInterfaceLanguage("zh")');
    // A new import clears it too, for good.
    scope.evaluate("showUploadPage(); beginImport()");
    assert.equal(textOf(scope, "returnToAnalysis"), "");
    scope.evaluate('setInterfaceLanguage("en")');
    assert.equal(textOf(scope, "returnToAnalysis"), "");
  }
});

test("v3.2.1 commit 4: an upload page opened in English names the way back in English, and a switch writes it in Chinese", async () => {
  const scope = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "en");
  scope.evaluate("showUploadPage()");
  assert.equal(textOf(scope, "returnToAnalysis"), "Back to the analysis of “orders.csv”");
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(textOf(scope, "returnToAnalysis"), "回到「orders.csv」的分析");
});

// ---- Long names wrap in the way back to the analysis ----

// The fake page has no layout: the browser check (no sideways scroll at 390 / 640 / 768 with long
// names, short names as before) is in the commit's notes; this pins the rule that makes it so.
test("v3.2.1 commit 5: 回到「…」的分析 may wrap, at any character, and never grows wider than the page", () => {
  const css = repoFile("style.css");
  // (Two classes: the shared button rule, later in the file, would win over one.)
  const start = css.indexOf("\n.upload-hero .return-to-analysis {");
  assert.ok(start >= 0);
  const rule = css.slice(start, css.indexOf("}", start) + 1);
  assert.match(rule, /\bmax-width: 100%;/);
  assert.match(rule, /\bwhite-space: normal;/);
  assert.match(rule, /\boverflow-wrap: anywhere;/);
  // Only this button: the shared button rule still keeps every other button on one line, and the
  // font is the buttons' own (no size or weight here).
  assert.match(css.slice(css.indexOf("\n.secondary-button {"), css.indexOf("}", css.indexOf("\n.secondary-button {"))), /white-space: nowrap;/);
  assert.doesNotMatch(rule, /font-(?:size|weight)/);
});

// ---- The worksheet list on the upload page ----

const v321ReportHash = (scope) => crypto.createHash("sha256").update(scope.evaluate(`buildHtmlReport(buildReportData(${V321_FIXED_TIME}))`)).digest("hex");
const v321UploadSwitch = (scope) => ({
  toggleHidden: scope.elements.get("uploadSheetToggle").classList.contains("hidden"),
  expanded: scope.elements.get("uploadSheetToggle").getAttribute("aria-expanded"),
  panelHidden: scope.elements.get("uploadSheetPanel").classList.contains("hidden")
});

test("v3.2.1 commit 6 (T14): the upload page's worksheet button comes with 回到「…」的分析 and goes with it", async () => {
  await withSheetListDom(async () => {
    const { scope } = await v321ImportSheet("Orders");
    const closed = { toggleHidden: false, expanded: "false", panelHidden: true };
    // In the analysis it is not there (the sidebar has its own).
    assert.equal(scope.elements.get("uploadSheetToggle").classList.contains("hidden"), true);
    assert.equal(scope.elements.get("sidebarSheetToggle").classList.contains("hidden"), false);
    scope.evaluate("showUploadPage()");
    assert.equal(scope.elements.get("returnToAnalysis").classList.contains("hidden"), false);
    assert.deepEqual(v321UploadSwitch(scope), closed);
    assert.match(scope.elements.get("uploadSheetList").innerHTML, /data-sheet-index="1"><span class="sheet-switch-name">Second</);
    scope.evaluate('toggleSheetSwitch("upload")');
    assert.deepEqual(v321UploadSwitch(scope), { toggleHidden: false, expanded: "true", panelHidden: false });
    // A language switch keeps it there and open.
    scope.evaluate('setInterfaceLanguage("en")');
    assert.deepEqual(v321UploadSwitch(scope), { toggleHidden: false, expanded: "true", panelHidden: false });
    scope.evaluate('setInterfaceLanguage("zh")');
    // Back to the analysis: gone and closed; the next upload page shows it closed.
    scope.evaluate("returnToAnalysis()");
    assert.deepEqual(v321UploadSwitch(scope), { toggleHidden: true, expanded: "false", panelHidden: true });
    assert.equal(scope.elements.get("sidebarSheetToggle").classList.contains("hidden"), false);
    scope.evaluate("showUploadPage()");
    assert.deepEqual(v321UploadSwitch(scope), closed);
    // No way back, no button: a sheet being chosen, an import going on.
    scope.evaluate("returnToAnalysis(); state.pendingExcel = { fileName: \"c.xlsx\" }; showUploadPage()");
    assert.deepEqual([scope.elements.get("returnToAnalysis").classList.contains("hidden"), v321UploadSwitch(scope).toggleHidden], [true, true]);
    scope.evaluate("state.pendingExcel = null; showUploadPage(); returnToAnalysis(); document.body.classList.add(\"is-loading\"); showUploadPage()");
    assert.deepEqual([scope.elements.get("returnToAnalysis").classList.contains("hidden"), v321UploadSwitch(scope).toggleHidden], [true, true]);

    // A CSV and a single-sheet file: the way back, no worksheet button.
    const csv = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "zh");
    const single = createExcelContext();
    putWorkbookFile(single, buildXlsxBuffer([{ name: "S1", rows: V321_GOOD_ROWS }]), "one.xlsx");
    await single.evaluate("parseDataFile(__workbookFile)");
    for (const other of [csv, single]) {
      other.evaluate("showUploadPage()");
      assert.equal(other.elements.get("returnToAnalysis").classList.contains("hidden"), false);
      assert.equal(other.elements.get("uploadSheetToggle").classList.contains("hidden"), true);
      assert.equal(other.elements.get("uploadSheetList").innerHTML, "");
    }
  });
});

test("v3.2.1 commit 6: a failed switch on the upload page stays there; the way back goes to the same sheet, its report unchanged", async () => {
  await withSheetListDom(async () => {
    const { scope } = await v321ImportSheet("Orders");
    v321ApplyScenario(scope);
    scope.evaluate('showModule("statisticsSection")');
    const before = v321Snapshot(scope);
    const hash = v321ReportHash(scope);
    scope.evaluate("showUploadPage()");
    const way = textOf(scope, "returnToAnalysis");
    assert.equal(way, "回到「book.xlsx · Orders」的分析");
    scope.evaluate('toggleSheetSwitch("upload")');
    // Empty is the third sheet (index 2).
    await scope.evaluate('handleSheetSwitchClick({ target: { closest: () => ({ dataset: { sheetIndex: "2" } }) } }, "upload")');
    assert.equal(textOf(scope, "uploadSheetMessage"), "工作表「Empty」为空，请选择包含表头和数据的工作表。");
    assert.equal(textOf(scope, "sidebarSheetMessage"), "");
    // Still the upload page, the way back as it was, nothing busy.
    assert.equal(scope.evaluate("document.body.classList.contains('has-results')"), false);
    assert.equal(scope.elements.get("results").classList.contains("hidden"), true);
    assert.equal(scope.elements.get("returnToAnalysis").classList.contains("hidden"), false);
    assert.equal(textOf(scope, "returnToAnalysis"), way);
    assert.deepEqual(v321UploadSwitch(scope), { toggleHidden: false, expanded: "true", panelHidden: false });
    assert.equal(scope.evaluate("document.body.classList.contains('is-loading')"), false);
    assert.equal(scope.elements.get("csvFile").disabled, false);
    // The way back (after a change its message starts with 读文件时：): the same sheet, the same module, the same report; the list's error is gone.
    scope.evaluate("returnToAnalysis()");
    assert.equal(scope.evaluate("document.body.classList.contains('has-results')"), true);
    assert.equal(scope.evaluate("state.sourceSheetName"), "Orders");
    assert.equal(v321ReportHash(scope), hash);
    assert.deepEqual(v321WithoutSheetMessages(v321Snapshot(scope)), v321WithoutSheetMessages({ ...before, status: `读文件时：${before.status}` }));
    assert.equal(textOf(scope, "uploadSheetMessage"), "");
    assert.equal(scope.evaluate("oneOffMessages.has(dom.uploadSheetMessage)"), false);
    assert.deepEqual(v321UploadSwitch(scope), { toggleHidden: true, expanded: "false", panelHidden: true });
  });
});

test("v3.2.1 commit 6: a switch from the upload page opens the other sheet's analysis, as importing it does", async () => {
  await withSheetListDom(async () => {
    const { scope } = await v321ImportSheet("Orders");
    v321ApplyScenario(scope);
    scope.evaluate('showUploadPage(); toggleSheetSwitch("upload")');
    await scope.evaluate('handleSheetSwitchClick({ target: { closest: () => ({ dataset: { sheetIndex: "1" } }) } }, "upload")');
    assert.equal(scope.evaluate("document.body.classList.contains('has-results')"), true);
    assert.equal(scope.elements.get("returnToAnalysis").classList.contains("hidden"), true);
    assert.deepEqual(v321UploadSwitch(scope), { toggleHidden: true, expanded: "false", panelHidden: true });
    const fresh = await v321ImportSheet("Second");
    assert.deepEqual(v321Snapshot(scope), v321Snapshot(fresh.scope));
  });
});

test("v3.2.1 commit 6: the upload page's markup is the sidebar's, next to 回到「…」的分析; a wrapped name is left-aligned", () => {
  const html = indexHtmlSource();
  const hero = html.slice(html.indexOf('<div class="upload-hero">'), html.indexOf('<div class="workspace-intro">'));
  const sidebar = html.slice(html.indexOf('<aside id="appSidebar"'), html.indexOf("</aside>"));
  // (from the row on; the title's line before it is a <div> too.)
  assertInOrder(hero.slice(hero.indexOf('<div class="return-row">')), ['<div class="return-row">', '<button id="returnToAnalysis"', '<button id="uploadSheetToggle"', "</div>", '<div id="uploadSheetPanel"']);
  // (Indentation between the tags differs: the upload page's is two levels deeper.)
  const part = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)) + end.length).replace(/>\s+</g, "><");
  for (const [start, end] of [['<button id="{}SheetToggle"', "</button>"], ['<div id="{}SheetPanel"', "</div>"]]) {
    const upload = part(hero, start.replace("{}", "upload"), end);
    assert.ok(upload.length > end.length, start);
    assert.equal(upload.replace(/upload(?=Sheet)/g, "sidebar"), part(sidebar, start.replace("{}", "sidebar"), end), start);
  }
  // Short names stay centred on one line; a wrapped long one reads from the left.
  const css = repoFile("style.css");
  const start = css.indexOf("\n.upload-hero .return-to-analysis {");
  assert.match(css.slice(start, css.indexOf("}", start)), /\btext-align: left;/);
});

// ---- v4.9.1 ----
test("v4.9.1: a UTF-16 CSV with its mark, either way round, is read as the same file in UTF-8, whatever encoding is picked, and its header rows can be chosen again", async () => {
  const text = "姓名,城市,分数\r\n张三,\"上海,浦东\",90\r\n李四,北京,80\r\n";
  const read = async (bytes, encoding = "auto") => {
    const scope = createExcelContext();
    put(scope.context, "Papa", Papa);
    put(scope.context, "TextEncoder", TextEncoder);
    scope.context.window.Papa = Papa;
    scope.evaluate(`dom.fileEncoding.value = "${encoding}"`);
    const buffer = new Uint8Array(bytes).buffer;
    put(scope.context, "__csvFile", { name: "a.csv", size: bytes.length, arrayBuffer: async () => buffer });
    await scope.evaluate("parseDataFile(__csvFile)");
    return scope;
  };
  const table = (scope) => JSON.parse(scope.evaluate("JSON.stringify([state.fields, state.rows.map((row) => state.fields.map((field) => row[field])), state.rows.map(getSourceRowNumber)])"));
  const little = Buffer.from(`\uFEFF${text}`, "utf16le");
  const big = Buffer.from(little).swap16();
  const want = [["姓名", "城市", "分数"], [["张三", "上海,浦东", "90"], ["李四", "北京", "80"]], [2, 3]];
  assert.deepEqual(table(await read(Buffer.from(text, "utf8"))), want);
  for (const bytes of [little, big]) {
    for (const encoding of ["auto", "gbk"]) assert.deepEqual(table(await read(bytes, encoding)), want, encoding);
  }
  // What is kept to choose the header rows again is the text in UTF-8.
  const kept = await read(little);
  assert.deepEqual([kept.evaluate("state.keptSource.encoding"), kept.evaluate("decodeCsvBuffer(state.keptSource.bytes, state.keptSource.encoding).text")], ["utf-8", text]);
});

test("v4.9.1: blank lines above the header of a CSV are passed over, with the file rows right and nothing said, as before the parser was upgraded", async () => {
  for (const [lead, rows] of [["", [2, 3]], ["\n", [3, 4]], ["\r\n\r\n", [4, 5]], ["\n".repeat(40), [42, 43]]]) {
    const line = lead.startsWith("\r") ? "\r\n" : "\n";
    const scope = await importCsvFile(`${lead}${["单号,备注", "A1,\"x,y\"", "A2,好"].join(line)}${line}`);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify([state.fields, state.rows.map((row) => row.备注), state.rows.map(getSourceRowNumber)])")), [["单号", "备注"], ["x,y", "好"], rows], JSON.stringify(lead));
    assert.equal(scope.elements.get("statusPanel").textContent.includes("跳过"), false);
  }
});

test("v4.9.1: with blank lines above the header, a quote written wrong is still said to be on its own file row, whether the file opens or not", async () => {
  const rows = ["单号,城市,金额", "A1,北京,10", "A2,上海,20", "A3,广州,30"];
  for (const line of ["\n", "\r\n"]) {
    for (const lead of [0, 1, 2, 5]) {
      const above = Array.from({ length: lead }, (_, index) => index === 1 ? '""' : "");
      const read = (bad) => importCsvFile([...above, ...rows, bad, "A5,武汉,50", ""].join(line), "a.csv");
      const open = await read('A4,"深圳"市",40');
      const note = JSON.stringify([line, lead]);
      assert.equal(open.evaluate("state.rows.length") > 0, true, note);
      assert.deepEqual(JSON.parse(open.evaluate("JSON.stringify([...new Set(state.parseWarnings.map((warning) => warning.row))])")), [lead + 5], note);
      const closed = await read('A4,"深圳,40');
      assert.ok(closed.elements.get("statusPanel").textContent.includes(`CSV 第 ${lead + 5} 行`), `${note} ${closed.elements.get("statusPanel").textContent}`);
    }
  }
});

test("v4.9.1: one column with every cell in quotes is read in a time that grows with its rows, not with their square", () => {
  const lines = (count) => `"评论"\n${Array.from({ length: count }, (_, row) => `"第 ${row} 条，还不错还不错还不错还不错"`).join("\n")}\n`;
  const time = (count) => { const text = lines(count); const start = performance.now(); assert.equal(Papa.parse(text, { header: true, skipEmptyLines: true }).data.length, count); return performance.now() - start; };
  time(2000);
  // 5.4.1 took seconds for these 60,000; a wide limit, so that a busy machine does not fail it.
  assert.ok(time(60000) < 3000);
});
