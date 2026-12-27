// 网页存成的 Excel（v4.7.0，webpage.js）：认内容、编码、读格子、显示的数和存的数、几张表、续表，和从导入到换表的整条路。
const { test, assert, fs, path, createScriptContext, createExcelContext, XLSX, Papa, put, textOf, switchLanguage, countXlsxReads, ENGLISH_BAD } = require("./helpers.cjs");

const webFixture = (name) => fs.readFileSync(path.join(__dirname, "fixtures", "web", name));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const bufferOf = (content) => {
  const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
};

const workbookOf = (rows, bookType = "xlsx") => Buffer.from(XLSX.write({ SheetNames: ["S"], Sheets: { S: XLSX.utils.aoa_to_sheet(rows) } }, { type: "buffer", bookType }));

// ---- The rules, called alone ----

function webRules() {
  const scope = createScriptContext();
  const call = (name, ...args) => {
    scope.context.__args = args;
    return JSON.parse(scope.evaluate(`JSON.stringify(${name}(...__args)) ?? "null"`));
  };
  // The tables of a page, blanks as "".
  const rowsOf = (html, limit = 1000) => call("readWebTables", html, limit).map(({ rows }) => rows.map((row) => row.map((value) => value ?? "")));
  const cell = (inner, attributes = "") => rowsOf(`<table><tr><td${attributes}>${inner}</td></tr></table>`)[0][0][0] ?? "";
  return { scope, call, rowsOf, cell };
}

test("v4.7.0 rules: what a file is, by its bytes and not its name", () => {
  const { call } = webRules();
  const utf16 = (text) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
  const ole = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(1528)]);
  const locked = Buffer.from(ole);
  locked.write("EncryptedPackage", 512 + 256, "utf16le");
  const cases = [
    [workbookOf([["a"], ["1"]]), "xlsx"],
    [ole, "xls"],
    [locked, "locked"],
    ["<html><body><table><tr><td>1</td></tr></table>", "html"],
    ["\r\n\r\n   <TABLE border=1>", "html"],
    ["\ufeff<?xml version=\"1.0\"?><!DOCTYPE html PUBLIC \"-//W3C//DTD XHTML 1.0\"><html>", "html"],
    [utf16("<html><table>"), "html"],
    ["<?xml version=\"1.0\"?><Workbook xmlns=\"urn:schemas-microsoft-com:office:spreadsheet\">", "xml"],
    ["<?xml version=\"1.0\"?>\n<ss:Workbook xmlns:ss=\"urn:schemas-microsoft-com:office:spreadsheet\">", "xml"],
    ["MIME-Version: 1.0\r\nX-Document-Type: Workbook\r\nContent-Type: multipart/related; boundary=\"x\"\r\n\r\n<html>", "mhtml"],
    ["甲\t乙\r\n1\t2\r\n", "text"],
    ["a,b\n1,2\n", "text"],
    [utf16("甲\t乙\r\n1\t2\r\n"), "text"],
    ["one line, that is all", ""],
    ["%PDF-1.7\n1,2\n3,4\n", ""],
    ["{\"a\": 1,\n\"b\": 2,\n\"c\": 3}", ""],
    [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x2c, 0x0a, 0x2c, 0x0a]), ""],
    [Buffer.from("a,b\n1,\u00002\n3,4"), ""],
    ["not a workbook", ""],
    ["", ""]
  ];
  for (const [content, kind] of cases) assert.equal(call("sniffExcelFile", bufferOf(content)), kind, String(content).slice(0, 60));
});

test("v4.7.0 rules: the encoding: UTF-8 when it fits, then what the page says, then a guess; the one picked wins", () => {
  const { call } = webRules();
  const gbk = Buffer.from([0xd0, 0xd5, 0xc3, 0xfb, 0xa3, 0xac, 0xb3, 0xc9, 0xbc, 0xa8, 0xb1, 0xed]); // 姓名，成绩表
  const page = (charset, body) => bufferOf(Buffer.concat([Buffer.from(charset ? `<meta charset=${charset}>` : ""), Buffer.from("<td>"), Buffer.from(body)]));
  const read = (charset, body, chosen) => call("decodeWebPage", page(charset, body), chosen).replace(/^.*<td>/, "");
  assert.equal(read("gb2312", gbk), "姓名，成绩表");
  assert.equal(read("", gbk), "姓名，成绩表");
  // The page is wrong about itself, both ways.
  assert.equal(read("gb2312", "姓名"), "姓名");
  assert.equal(read("utf-8", gbk), "姓名，成绩表");
  assert.equal(read("nobody-knows-it", gbk), "姓名，成绩表");
  // 隆 of GBK, C2 A1, is ¡ in UTF-8.
  assert.equal(read("gbk", Buffer.from([0xc2, 0xa1])), "隆");
  assert.equal(read("utf-8", "¡"), "¡");
  assert.equal(read("big5", Buffer.from([0xa9, 0x6d, 0xa6, 0x57])), "姓名");
  assert.equal(read("iso-8859-1", Buffer.from([0x63, 0x61, 0x66, 0xe9])), "café");
  assert.equal(read("utf-8", "é", "windows-1252"), "Ã©");
  assert.equal(call("decodeWebPage", bufferOf(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("<td>姓名", "utf16le")]))).replace(/^\ufeff/, ""), "<td>姓名");
});

test("v4.7.0 rules: the text of a cell as the page shows it", () => {
  const { cell, rowsOf } = webRules();
  const cases = [
    ["  a\r\n   b\t c ", "a b c"],
    ["a&nbsp;&nbsp;b&nbsp;", "a  b"],
    ["&nbsp;", ""],
    // The full-width blank between two characters is part of a name; around the text it goes, as blanks do.
    ["张\u3000三", "张\u3000三"],
    ["\u3000", ""],
    ["甲<br>乙<br/>丙<BR style=\"mso-data-placement: same-cell\">丁", "甲\n乙\n丙\n丁"],
    ["甲 <br><br> 乙<br>", "甲\n乙"],
    ["<p>甲</p><p>乙</p>", "甲\n乙"],
    ["<font size=\"2px\">甲</font><b>乙</b>", "甲乙"],
    ["&lt;b&gt; &amp;amp; &#65;&#x4e2d;&yen;5&#150;6&hellip;", "<b> &amp; A中¥5–6…"],
    ["AT&T &unknown; &", "AT&T &unknown; &"],
    ["&#0;&#xD800;&#99999999;", "\ufffd\ufffd\ufffd"],
    ["a < b, 1<2", "a < b, 1<2"],
    ["甲<!-- 乙 --><![if !x]>丙<![endif]>", "甲丙"],
    ["1<script>if (a<b) document.write('</td>')</script>2", "12"],
    ["<style>td{content:'</td>'}</style>3", "3"],
    // Only text: nothing here is run, loaded or worked out.
    ["=1+1", "=1+1"],
    ["<img src=x onerror=alert(1)>4", "4"],
    // Excel hides the end of a long text; it is still the text.
    ["一、国家机关<span style='display:none'>、党群组织</span>", "一、国家机关、党群组织"]
  ];
  for (const [inner, text] of cases) assert.equal(cell(inner), text, inner);
  assert.equal(cell("1", " title=\"a > b\" class='c'"), "1");
  assert.equal(cell("1", " title=\"never closed"), "1");
  // 18 digits, a date and a leading 0 stay as they are written.
  assert.deepEqual(rowsOf("<table><tr><td>110101199001011234<td>2024-5-6<td>000651</table>"), [[["110101199001011234", "2024-5-6", "000651"]]]);
});

test("v4.7.0 rules: the number a cell holds is read when the one shown is it, rounded; anything else stays as shown", () => {
  const { call, cell } = webRules();
  const cases = [
    // held, shown, read
    ["231760.5", "231761", "231760.5"], ["84.5", "85", "84.5"], ["1234.5678", "1,234.57", "1234.5678"], ["1234.5", "¥1,235", "1234.5"],
    ["8", "", "8"], ["00.45", "", "0.45"], ["-0.5", "", "-0.5"], [".5", "", ".5"],
    ["0", "-", "0"], ["0", "–", "0"], ["5", "-", "-"],
    // The same number: as it is shown.
    ["00.45", "0.45", "0.45"], ["62.5", "62.50", "62.50"], ["1234567", "1,234,567", "1,234,567"], ["-5", "-5", "-5"], ["-5", "(5)", "(5)"],
    // A negative shown in red, without its sign.
    ["-12.3", "12.30", "-12.3"], ["-1200", "1,200", "-1200"],
    ["0.12528", "13%", "12.528%"], ["0.35", "35%", "35%"], ["0.07", "7%", "7%"],
    ["110101199001010000", "1.10101E+17", "110101199001010000"], ["6.02E23", "6.0E+23", "6.02E23"],
    // Dates, words, units, thousands: what is shown.
    ["36526", "2000-1-1", "2000-1-1"], ["36526", "2000", "2000"], ["36526", "20000101", "20000101"], ["0.5", "12:00", "12:00"],
    ["1", "合格", "合格"], ["1234567", "1,235", "1,235"], ["2.4", "3", "3"], ["12", "12 kg", "12 kg"], ["", "7", "7"], ["abc", "7", "7"]
  ];
  for (const [held, shown, read] of cases) assert.equal(call("readWebNumber", held, shown), read, `${held} | ${shown}`);
  assert.equal(cell("231761", " class=xl24 align=right x:num=\"231760.5\""), "231760.5");
  assert.equal(cell("231761", " x:num='231760.5'"), "231760.5");
  assert.equal(cell("231761", " x:num=231760.5"), "231760.5");
  assert.equal(cell("7", " x:num"), "7");
  assert.equal(cell("&nbsp;", " x:num=\"3\""), "3");
});

test("v4.7.0 rules: cells over several rows and columns, tables inside cells, tags never closed", () => {
  const { call, rowsOf } = webRules();
  const [table] = call("readWebTables", "<table><thead><tr><th rowspan=2>地区</th><th colspan='2'>收入</th></tr><tr><th>上年</th><th>本年</th></tr></thead><tbody><tr><td rowspan=\"2\">北京</td><td>1</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></tbody></table>", 100);
  assert.deepEqual(table.rows.map((row) => row.map((value) => value ?? "")), [["地区", "收入"], ["", "上年", "本年"], ["北京", "1", "2"], ["", "3", "4"]]);
  assert.deepEqual(table.merges.map(({ s, e }) => [s.r, s.c, e.r, e.c]), [[0, 0, 1, 0], [0, 1, 0, 2], [2, 0, 3, 0]]);
  // Excel's run of blank cells that only looks merged.
  assert.deepEqual(call("readWebTables", "<table><tr><td colspan=3 style='mso-ignore:colspan'></td><td>x</td></tr></table>", 100)[0].merges, []);
  assert.deepEqual(rowsOf("<table><tr><td>甲<td>乙<tr><td>1<td>2</table>"), [[["甲", "乙"], ["1", "2"]]]);
  assert.deepEqual(rowsOf("<table><tr><td>甲</td><td>乙<table><tr><td>里1</td><td>里2</td></tr><tr><td>3</td><td>4</td></tr></table>尾</td></tr><tr><td>1</td><td>2</td></tr></table>"),
    [[["甲", "乙尾"], ["1", "2"]], [["里1", "里2"], ["3", "4"]]]);
  assert.deepEqual(rowsOf("<table><td>没有行标签</td></table></table><table><tr><td>后面的</td></tr>"), [[["没有行标签"]], [["后面的"]]]);
  assert.deepEqual(rowsOf("<p>没有表</p>"), []);
  assert.deepEqual(rowsOf("<table><tr><td>1</td></tr><!-- never closed <tr><td>2</td></tr>"), [[["1"]]]);
});

test("v4.7.0 rules: broken and hostile pages end soon", () => {
  const { call } = webRules();
  const start = Date.now();
  const huge = "<tr><td rowspan=999999999 colspan=999999999>a</td><td>b</td></tr>";
  call("readWebTables", `<table>${huge.repeat(3)}</table>`, 1000);
  call("readWebTables", `<table><tr>${"<td rowspan=65534 colspan=1000>a</td>".repeat(20000)}</tr></table>`, 1000);
  call("readWebTables", `${"<table><tr><td>".repeat(20000)}x`, 1000);
  call("readWebTables", `<table><tr><td title="${"x>".repeat(200000)}`, 1000);
  call("readWebTables", `<table><tr><td>${"<".repeat(500000)}`, 1000);
  call("readWebTables", `<table><tr>${"<td a='".repeat(20000)}`, 1000);
  assert.ok(Date.now() - start < 8000, `${Date.now() - start} ms`);
  // It stops at the limit given, one row above it.
  assert.equal(call("readWebTables", `<table>${"<tr><td>1</td></tr>".repeat(500)}</table>`, 100)[0].rows.length, 101);
});

test("v4.7.0 rules: pages of one table are joined; two tables that only look alike are not", () => {
  const { call } = webRules();
  const tableOf = (rows) => `<table>${rows.map((row) => `<tr>${row.map((value) => `<td>${value}</td>`).join("")}</tr>`).join("")}</table>`;
  const first = tableOf([["名", "数"], ["甲", 1], ["乙", 2]]);
  const second = tableOf([["名", "数"], ["丙", 3]]);
  const read = (html) => call("readWebPage", html, 1000).tables.map(({ rows, pages }) => [pages, rows.map((row) => row.join())]);
  const joined = [[2, ["名,数", "甲,1", "乙,2", "丙,3"]]];
  for (const between of ["", " \n ", "<br>", "<p>续表</p>", "（续表）", "续表一", "Continued", "續表", tableOf([["续表"]])]) {
    assert.deepEqual(read(first + between + second), joined, between);
  }
  const apart = [[1, ["名,数", "甲,1", "乙,2"]], [1, ["名,数", "丙,3"]]];
  for (const between of ["<h3>二班</h3>", "续表说明", "2 月", tableOf([["单位：元"]])]) assert.deepEqual(read(first + between + second), apart, between);
  // Another header, another width, the header alone.
  assert.equal(read(first + tableOf([["名", "量"], ["丙", 3]])).length, 2);
  assert.equal(read(first + tableOf([["名", "数", ""], ["丙", 3, 4]])).length, 2);
  assert.deepEqual(read(first + tableOf([["名", "数"], ["甲", 1]])), [[2, ["名,数", "甲,1", "乙,2", "甲,1"]]]);
  // Three pages, each with its title.
  const titled = (rows) => tableOf([["工资表"], ["名", "数"], ...rows]);
  assert.deepEqual(read(titled([["甲", 1]]) + titled([["乙", 2]]) + titled([["丙", 3]])), [[3, ["工资表", "名,数", "甲,1", "乙,2", "丙,3"]]]);
  assert.equal(read(tableOf([["1 月"], ["名", "数"], ["甲", 1]]) + tableOf([["2 月"], ["名", "数"], ["甲", 1]])).length, 2);
});

test("v4.7.0 rules: the tables offered, the names of a page, and a page without a table", () => {
  const { call } = webRules();
  const two = "<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>";
  const other = two.replace(">a<", ">c<");
  const note = "<table><tr><td>资料来源：虚构</td></tr></table>";
  const page = (html) => call("readWebPage", html, 1000);
  assert.deepEqual([page(note + two + note).tables.length, page(note + two + note).left, page(note + two + note).leftText], [1, 2, "资料来源：虚构"]);
  // Nothing but small tables: they are offered.
  assert.deepEqual([page(note).tables.length, page(note).left], [1, 0]);
  const names = (...list) => list.map((name) => `<x:Name>${name}</x:Name>`).join("");
  assert.deepEqual(page(names("课表", "作息") + two + other).names, ["课表", "作息"]);
  for (const list of [["课表"], ["课表", "作息", "说明"], ["课表", "课表", "作息"], ["A", "a"], ["a/b", "c"], ["x".repeat(32), "c"], ["'a", "c"]]) assert.equal(page(names(...list) + two + other).names, null, list.join());
  assert.deepEqual(page("<title>502 Proxy Error</title><h1>Proxy Error</h1>"), { tables: [], problem: "none", title: "502 Proxy Error" });
  assert.equal(page("<table><tr><td>&nbsp;</td></tr></table>").problem, "none");
  assert.equal(page("<frameset rows=\"*,39\"><frame src=\"a.files/sheet001.htm\" name=\"frSheet\"></frameset>").problem, "frames");
});

// ---- From the file to the table ----

// The page with both readers.
function pageScope(language = "zh") {
  const scope = createExcelContext({ language });
  put(scope.context, "Papa", Papa);
  put(scope.context, "TextEncoder", TextEncoder);
  scope.context.window.Papa = Papa;
  return scope;
}

async function openWeb(name, content, { language = "zh", encoding = "auto", scope = pageScope(language) } = {}) {
  scope.evaluate(`dom.fileEncoding.value = ${JSON.stringify(encoding)}`);
  scope.context.__buffer = bufferOf(content);
  scope.context.__file = { name, size: scope.context.__buffer.byteLength, arrayBuffer: async () => scope.context.__buffer };
  await scope.evaluate("parseDataFile(__file)");
  await tick();
  return scope;
}
const readJson = (scope, code) => JSON.parse(scope.evaluate(`JSON.stringify(${code})`));
const tableOf = (scope) => readJson(scope, "[state.fields, state.rows.map((row) => state.fields.map((field) => row[field]))]");
const lineNumbers = (scope) => readJson(scope, "state.rows.map((row) => getSourceRowNumber(row))");
const useSuggested = (scope) => scope.evaluate(`(() => {
  const { file } = state.pendingHeader;
  const { start, count } = suggestHeaderRows(file.rows, file.merges);
  importWithHeaderRows(file, { start, count, dropNotes: true });
})()`);

test("v4.7.0 import: a yearbook page: its header rows are offered as for a workbook, and what was done is said", async () => {
  const scope = await openWeb("年鉴.xls", webFixture("yearbook.xls"));
  assert.deepEqual(readJson(scope, "state.pendingHeader.file.merges.map(({ s, e }) => [s.r, s.c, e.r, e.c])"), [[0, 0, 1, 0], [0, 1, 1, 1], [0, 2, 0, 4]]);
  useSuggested(scope);
  const [fields, rows] = tableOf(scope);
  assert.deepEqual(fields, ["地区", "人员总数", "其中 医师", "其中 护士", "其中 其他"]);
  assert.deepEqual([rows.length, rows[0], rows[5]], [6, ["北京", "1204", "731", "308", "165"], ["辽宁", "1764", "921", "540", "303"]]);
  assert.deepEqual(lineNumbers(scope), [3, 4, 5, 6, 7, 8]);
  assert.deepEqual(readJson(scope, "state.profiles.map((profile) => profile.typeKey)").slice(1), ["numeric", "numeric", "numeric", "numeric"]);
  const said = "年鉴.xls · 表格 1 已成功载入，分析结果已生成。这份文件其实是一张网页，读的是里面的文字，颜色和格式没有读。另有 2 张小表没有列出来，像“单位:人”。表头是你选的第 1–2 行。";
  assert.equal(textOf(scope, "statusPanel"), said);
  switchLanguage(scope, "en");
  assert.equal(scope.evaluate("buildImportStatus(state.importStatus).message"), "年鉴.xls · 表格 1 is loaded and the analysis is ready. This file is a web page: its text was read, not its colors and formats. 2 small tables are left out, like “单位:人”. You chose rows 1–2 as the header.");
  switchLanguage(scope, "zh");
  assert.equal(scope.evaluate("buildImportStatus(state.importStatus).message"), said);
});

test("v4.7.0 import: a GBK page saved by Excel: the numbers it holds, its dates and percents as shown, no empty row at the end", async () => {
  const scope = await openWeb("人数.xls", webFixture("excel-gbk.xls"));
  const [fields, rows] = tableOf(scope);
  assert.deepEqual(fields, ["年龄", "人数", "登记数", "比例", "日期", "占比"]);
  assert.deepEqual(rows, [
    ["15-19岁", "1312173.5", "2169", "0.45", "2000-1-1", "12.528%"],
    ["20-24岁", "1213681.5", "76456", "62.995", "2000-2-1", "35%"],
    ["25-29岁", "1475020", "112233", "76.09", "2000-3-1", "20%"],
    ["30-34岁", "1603117.5", "30501", "19.026", "2000-4-1", "8.15%"]
  ]);
  assert.deepEqual(lineNumbers(scope), [3, 4, 5, 6]);
  assert.deepEqual(readJson(scope, "state.profiles.map((profile) => profile.typeKey)"), ["category", "numeric", "numeric", "numeric", "date", "numeric"]);
  assert.match(textOf(scope, "statusPanel"), /有 7 格显示的数和文件里存的不完全一样，读的是存的数，像 1312174 读成 1312173\.5。/);
  assert.match(textOf(scope, "statusPanel"), /表头在第 2 行/);
});

test("v4.7.0 import: a table over two pages of a report is one table, and it says so", async () => {
  const scope = await openWeb("公报.xls", webFixture("two-pages-gbk.xls"));
  useSuggested(scope);
  assert.deepEqual(tableOf(scope), [["地  区", "人口数 （人）", "比重（%） 上年", "比重（%） 本年"], [
    ["甲省", "196123", "1.09", "1.46"], ["乙省", "129382", "0.79", "0.97"], ["丙省", "718542", "5.33", "5.36"], ["丁省", "347464", "2.78", "2.59"], ["戊省", "459662", "3.39", "3.43"]
  ]]);
  assert.match(textOf(scope, "statusPanel"), /这张表在网页里分成了 2 段，已经接成一张。/);
});

test("v4.7.0 import: tables that differ are worksheets, listed with their rows and first names; switching equals uploading again", async () => {
  const scope = await openWeb("课表.xls", webFixture("timetable.xls"));
  assert.deepEqual(readJson(scope, "state.pendingExcel.sheetNames"), ["表格 1", "表格 2"]);
  assert.deepEqual(scope.evaluate("dom.excelSheetSelect.options").slice(-2).map((option) => [option.value, option.textContent]), [["表格 1", "表格 1：4 行，节次/周次、星期一、星期二"], ["表格 2", "表格 2：3 行，校区、第一节、第二节"]]);
  const choose = async (page, name) => {
    page.evaluate(`dom.excelSheetSelect.value = ${JSON.stringify(name)}`);
    await page.evaluate("analyzeSelectedExcelSheet()");
  };
  await choose(scope, "表格 1");
  assert.deepEqual(tableOf(scope), [["节次/周次", "星期一", "星期二", "星期三"], [["第一节", "统计学\n(1-8 教101)", "", "英语"], ["第二节", "", "会计学", ""], ["第三节", "", "会计学", "体育"]]]);
  assert.match(textOf(scope, "statusPanel"), /另有 1 张小表没有列出来，像“学生课表”。/);
  assert.match(scope.evaluate("dom.sidebarSheetList.innerHTML"), /表格 2：3 行，校区、第一节、第二节/);
  const reads = countXlsxReads(scope);
  await scope.evaluate('switchExcelSheet("表格 2", "sidebar")');
  assert.equal(reads.length, 1);
  const again = await openWeb("课表.xls", webFixture("timetable.xls"));
  await choose(again, "表格 2");
  const facts = "[state.fields, state.rows, state.profiles, state.headerRows, state.importStatus, state.sourceSheetName, state.keptExcel.sheetNames, state.checkupSummary]";
  assert.deepEqual(readJson(scope, facts), readJson(again, facts));
  // In English the tables get English names, once, at import.
  const english = await openWeb("timetable.xls", webFixture("timetable.xls"), { language: "en" });
  assert.deepEqual(readJson(english, "state.pendingExcel.sheetNames"), ["Table 1", "Table 2"]);
  assert.equal(english.evaluate("dom.excelSheetSelect.options").at(-1).textContent, "Table 2: 3 rows, 校区, 第一节, 第二节");
});

test("v4.7.0 import: choosing the header again reads the same page and keeps what is known of it", async () => {
  const scope = await openWeb("年鉴.xls", webFixture("yearbook.xls"));
  useSuggested(scope);
  const before = tableOf(scope);
  const choose = (start, count) => scope.evaluate(`importWithHeaderRows(readHeaderFile(state.keptSource, state.sourceFileName, state.keptExcel), { start: ${start}, count: ${count}, dropNotes: true })`);
  choose(1, 1);
  assert.equal(tableOf(scope)[0].includes("医师"), true);
  assert.match(textOf(scope, "statusPanel"), /这份文件其实是一张网页/);
  choose(0, 2);
  assert.deepEqual(tableOf(scope), before);
  assert.equal(scope.evaluate("state.keptSource.disguise.kind"), "html");
  // Another file: nothing of the page is left.
  await openWeb("a.xlsx", workbookOf([["甲", "乙"], ["1", "2"]]), { scope });
  assert.deepEqual([readJson(scope, "Object.keys(state.keptSource).sort()"), scope.evaluate('"disguise" in state.importStatus')], [["bytes", "sheetName"], false]);
});

test("v4.7.0 import: a page and a workbook with the same texts give the same analysis", async () => {
  const rows = [["编号", "日期", "金额", "城市"], ["A1", "2024-05-06", "¥1,200", "北京"], ["A2", "2024/5/7", "300", "北京 "], ["A2", "2024/5/7", "300", "北京 "], ["A3", "待定", "N/A", "上海"], ["合计", "", "1800", ""]];
  const html = `<table>${rows.map((row) => `<tr>${row.map((value) => `<td>${value}</td>`).join("")}</tr>`).join("")}</table>`;
  const page = await openWeb("a.xls", html);
  const book = await openWeb("a.xls", workbookOf(rows.map((row) => row.map((value) => value.trim()))));
  const facts = "[state.fields, state.rows, state.profiles, state.checkupSummary.kinds.map((item) => [item.kind, item.rows]), state.checkupOthers, state.numericStats, state.suspectedTotals]";
  assert.deepEqual(readJson(page, facts), readJson(book, facts));
});

test("v4.7.0 import: rows of text under the name .xls are read as the CSV they are", async () => {
  const scope = await openWeb("成交.xls", webFixture("trades-gbk.xls"));
  const [fields, rows] = tableOf(scope);
  assert.deepEqual([fields, rows.length, rows[0]], [["成交日期", "证券代码", "证券名称", "成交价格", "成交数量"], 4, ["20260421", "000651", "虚构甲", "42.500", "400"]]);
  assert.equal(textOf(scope, "statusPanel"), "成交.xls 已成功载入，分析结果已生成。这份文件其实是文字，不是真的 Excel，按 CSV 读的。");
  assert.deepEqual(readJson(scope, "[state.keptSource.encoding, state.keptSource.disguise]"), ["gb18030", { kind: "text" }]);
  // “Unicode 文本” of Excel, and the encoding picked on the page.
  const utf16 = await openWeb("a.xls", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("姓名\t成绩\r\n张敏\t90\r\n李四\t85\r\n", "utf16le")]));
  assert.deepEqual(tableOf(utf16), [["姓名", "成绩"], [["张敏", "90"], ["李四", "85"]]]);
  const picked = await openWeb("a.xls", "a\tb\né\t1\nè\t2\n", { encoding: "windows-1252" });
  assert.equal(tableOf(picked)[1][0][0], "Ã©");
  // A header that cannot be read opens the panel, as for a CSV.
  const asked = await openWeb("a.xls", "甲\t甲\n1\t2\n3\t4\n");
  assert.equal(asked.evaluate("Boolean(state.pendingHeader)"), true);
});

test("v4.7.0 import: a true workbook opens under the other name; nothing is said of it", async () => {
  const rows = [["甲", "乙"], ["1", "2"], ["3", "4"]];
  const xls = workbookOf(rows, "biff8");
  for (const [name, bytes] of [["a.xls", workbookOf(rows)], ["a.xlsx", xls], ["a.xls", xls], ["a.xlsx", workbookOf(rows)]]) {
    const scope = await openWeb(name, bytes);
    assert.deepEqual(tableOf(scope), [["甲", "乙"], [["1", "2"], ["3", "4"]]], name);
    assert.equal(/网页|文字/.test(textOf(scope, "statusPanel")), false);
  }
});

test("v4.7.0 import: files that cannot be read say what they are, in both languages", async () => {
  const xml = "<?xml version=\"1.0\"?><Workbook xmlns=\"urn:schemas-microsoft-com:office:spreadsheet\"></Workbook>";
  const mhtml = "MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary=\"x\"\r\n\r\n";
  const locked = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(1528)]);
  locked.write("EncryptedPackage", 640, "utf16le");
  const cases = [
    ["a.xls", "<html><head><title>502 Proxy Error</title></head><h1>Proxy Error</h1></html>", "这份 .xls 其实是一张网页，里面没有表格，网页的标题是“502 Proxy Error”，没有能检查的数据。本来应该有表的话，多半是下载时出了错，请回原来的网站重新导出。", /^This \.xls is a web page without a table, titled “502 Proxy Error”, so there/],
    ["a.XLSX", "<html><body>请先登录</body></html>", "这份 .xlsx 其实是一张网页，里面没有表格，没有能检查的数据。本来应该有表的话，多半是下载时出了错，请回原来的网站重新导出。", /^This \.xlsx is a web page without a table, so there/],
    ["a.xls", "<html><frameset><frame src=\"a.files/sheet001.htm\"></frameset></html>", "这份 .xls 只是一张网页的目录，表在旁边同名的文件夹里，这里读不到。请用 Excel 打开，另存为 .xlsx 再上传。", /only the frame/],
    ["a.xls", xml, "这份 .xls 其实是 XML 表格，这里读不了。请用 Excel 或 WPS 打开，另存为 .xlsx 再上传。", /XML spreadsheet/],
    ["a.xls", mhtml, "这份 .xls 其实是单个文件网页（MHTML），这里读不了。请用 Excel 打开，另存为 .xlsx 再上传。", /MHTML/],
    ["a.xlsx", locked, "这份 Excel 文件设了密码，读不了。请在 Excel 里去掉密码再上传。", /password/],
    ["a.xls", "not a workbook", "Excel 文件格式与扩展名不匹配或文件已损坏。请重新导出为有效的 XLSX 或 XLS 文件后再上传。", /does not match its extension/]
  ];
  for (const [name, content, chinese, english] of cases) {
    const scope = await openWeb(name, content);
    assert.equal(textOf(scope, "statusPanel"), chinese);
    assert.deepEqual(readJson(scope, "[state.fields, state.keptSource, state.pendingHeader, state.pendingExcel]"), [[], null, null, null]);
    switchLanguage(scope, "en");
    assert.match(textOf(scope, "statusPanel"), english);
    assert.equal(ENGLISH_BAD.test(textOf(scope, "statusPanel")), false);
  }
});

test("v4.7.0 import: the limits of an import hold for a page, and characters that cannot be read are counted", async () => {
  const rows = (count, line) => `<table><tr><td>a</td><td>b</td></tr>${line.repeat(count)}</table>`;
  const long = await openWeb("a.xls", rows(100011, "<tr><td>1</td><td>2</td></tr>"));
  assert.equal(textOf(long, "statusPanel"), "工作表「表格 1」超过 100,000 行数据限制，请拆分后重试。");
  const wide = await openWeb("a.xls", `<table>${`<tr>${"<td>x</td>".repeat(201)}</tr>`.repeat(2)}</table>`);
  assert.equal(textOf(wide, "statusPanel"), "工作表「表格 1」超过 200 列限制，请减少字段后重试。");
  // Blank cells to the right do not count, however far they reach.
  const blank = await openWeb("a.xls", "<table><tr><td>a</td><td>b</td><td colspan=900></td></tr><tr><td>1</td><td>2</td></tr></table>");
  assert.deepEqual(tableOf(blank), [["a", "b"], [["1", "2"]]]);
  const broken = await openWeb("a.xls", Buffer.concat([Buffer.from("<meta charset=gb2312><table><tr><td>a</td><td>b</td></tr><tr><td>1"), Buffer.from([0xff, 0xff]), Buffer.from("</td><td>2</td></tr></table>")]));
  assert.match(textOf(broken, "statusPanel"), /文件里有 2 处字读不出来/);
  const cut = await openWeb("a.xls", `<table><tr><td>a</td><td>b</td></tr><tr><td>${"长".repeat(40000)}</td><td>2</td></tr></table>`);
  const face = await openWeb("a.xls", `<table><tr><td>a</td><td>b</td></tr><tr><td>${"长".repeat(32766)}😀尾</td><td>2</td></tr></table>`);
  assert.deepEqual(readJson(face, "[state.rows[0].a.length, state.rows[0].b]"), [32766, "2"]);
  assert.deepEqual([cut.evaluate("state.rows[0].a.length"), /有 1 格太长，只读了前 32,767 个字。/.test(textOf(cut, "statusPanel"))], [32767, true]);
});

test("v4.7.0 import: odd texts go through the workbook unchanged", async () => {
  const texts = ["_x0041_", "_x000D_", "a\u0002b", "'前面有撇号", "  ", "=SUM(A1)", "-1", "TRUE", "#N/A", "1e5", "\u200b零宽", "😀𠮷", "</t>&amp;", "&lt;b", "&#65;", "a\u00a0b", "0012", "1/2"];
  const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const scope = await openWeb("a.xls", `<table><tr><td>键</td><td>值</td></tr>${texts.map((text, index) => `<tr><td>k${index}</td><td>${escape(text)}</td></tr>`).join("")}</table>`);
  const expected = texts.map((text) => (text.trim() === "" ? "" : text.replace(/\u00a0/g, " ")));
  assert.deepEqual(tableOf(scope)[1].map((row) => row[1]), expected);
});

test("v4.7.0 import: a file opened while a page is being read wins", async () => {
  const scope = pageScope();
  scope.evaluate('dom.fileEncoding.value = "auto"');
  const fileOf = (name, content) => {
    const buffer = bufferOf(content);
    return { name, size: buffer.byteLength, arrayBuffer: async () => buffer };
  };
  scope.context.__slow = fileOf("慢.xls", webFixture("yearbook.xls"));
  scope.context.__fast = fileOf("快.csv", "甲,乙\n1,2\n");
  // The first is stopped at the frame it gives the browser before the long task.
  scope.evaluate("globalThis.__frames = []; window.requestAnimationFrame = (run) => __frames.push(run)");
  const slow = scope.evaluate("parseDataFile(__slow)");
  await tick();
  await scope.evaluate("parseDataFile(__fast)");
  scope.evaluate("__frames.forEach((run) => run())");
  await slow;
  await tick();
  assert.deepEqual([scope.evaluate("state.sourceFileName"), scope.evaluate("state.pendingHeader"), tableOf(scope)], ["快.csv", null, [["甲", "乙"], [["1", "2"]]]]);
});
