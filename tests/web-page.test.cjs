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
    // HTML inside a cell of a text; a page after a line of words.
    ["编号\t说明\n1\t<table><tr><td>长</td></tr></table>\n", "text"],
    ["a,b\n1,<div>x</div>\n2,y\n", "text"],
    ["导出时间, 2024\n<table><tr><td>1</td></tr></table>", "html"],
    [Buffer.from("<table><tr><td>1</td></tr></table>", "utf16le"), "html"],
    ["id;name\n1;a\n", "text"],
    ["学号\n2024001\n2024002\n", "text"],
    ["an error came up\nplease try again\nor call us\n", ""],
    [`${"列名\t".repeat(3000)}\n${"1\t".repeat(3000)}\n`, "text"],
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
  // UTF-8 under gb2312 without a Chinese character; GBK under names that cannot be true.
  for (const text of ["José", "20 °C", "€5"]) assert.equal(read("gb2312", text), text);
  for (const charset of ["utf-16", "unicode", "iso-8859-1"]) assert.equal(read(charset, gbk), "姓名，成绩表", charset);
  // The name far down, in <?xml …?>, and one of a script before it.
  const big5 = Buffer.from([0xa9, 0x6d, 0xa6, 0x57, 0xa5, 0x78, 0xa5, 0x5f]); // 姓名台北
  for (const head of [`<style>${"a{b:c}".repeat(2000)}</style><meta charset=big5>`, "<?xml version=\"1.0\" encoding=\"big5\"?>", "<script charset=\"utf-8\"></script><meta charset=\"big5\">"]) {
    assert.equal(call("decodeWebPage", bufferOf(Buffer.concat([Buffer.from(`${head}<td>`), big5]))).replace(/^[^]*<td>/, ""), "姓名台北", head.slice(0, 20));
  }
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
  // A footnote is not a digit of the number; a list and a box show what is in them.
  assert.equal(cell("2189<sup>1</sup>"), "2189\u00b9");
  assert.equal(cell("m<sup> 2 </sup>人<sup>注</sup>"), "m\u00b2人注");
  assert.equal(cell("<select><option>男</option><option selected>女</option></select>"), "女");
  assert.equal(cell("<select><option value=1>男<option value=2>女</select>人"), "男人");
  assert.equal(cell("<input value=\"95 &amp; 1\"><input type=hidden value=7><input type='checkbox' value=on>"), "95 & 1");
  // Hidden before what is seen: a key to sort by. Hidden alone or after it: text.
  assert.equal(cell("<span style=\"display:none\">000<span>5</span>000</span>5000"), "5000");
  assert.equal(cell("<span style='display: none'>5000</span>"), "5000");
  assert.equal(cell("=\"000651\""), "000651");
  assert.deepEqual(["&pi;&Delta;&omega;&Omega;", "&hearts;", "&AMP;"].map((inner) => cell(inner)), ["\u03c0\u0394\u03c9\u03a9", "\u2665", "&"]);
  assert.equal(cell("1", " title=\"a > b\" class='c'"), "1");
  assert.equal(cell("1", " title=\"never closed"), "1");
  // 18 digits, a date and a leading 0 stay as they are written.
  assert.deepEqual(rowsOf("<table><tr><td>110101199001011234<td>2024-5-6<td>000651</table>"), [[["110101199001011234", "2024-5-6", "000651"]]]);
});

test("v4.7.0 rules: the number a cell holds is read when the one shown is it, rounded; anything else stays as shown", () => {
  const { call, cell } = webRules();
  const cases = [
    // held, shown, read
    ["231760.5", "231761", "231760.5"], ["84.5", "85", "84.5"], ["1234.5678", "1,234.57", "1234.5678"], ["1234.5", "¥1,235", "¥1234.5"],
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
    ["1", "合格", "合格"], ["1234567", "1,235", "1,235"], ["2.4", "3", "3"], ["12", "12 kg", "12 kg"], ["", "7", "7"], ["abc", "7", "7"],
    // What stands around the number stays; the sign goes in front.
    ["1234.56", "1,235元", "1234.56元"], ["12.345", "12 kg", "12.345 kg"], ["-1234.56", "$ (1,235)", "-$1234.56"], ["-1234.56", "(1,235)", "-1234.56"],
    ["-5.4", "\u22125", "-5.4"], ["0.12345", "12.3\uff05", "12.345%"], ["12345", "1.2万", "1.2345万"], ["12", "A-12", "A-12"], ["12.4", "A-12", "A-12"],
    // The German way: . between thousands, , before decimals.
    ["1234", "1.234", "1234"], ["31750", "31.750 €", "31750 €"], ["1.234", "1,234", "1.234"], ["0.5", "0,500", "0.5"], ["1234567.891", "1.234.567,89", "1234567.891"],
    ["1234.5", "1'235", "1234.5"], ["1.234", "1.234", "1.234"], ["1234", "1,234", "1,234"],
    // A column too narrow; what is left of a sum that should be 0.
    ["231760.5", "########", "231760.5"], ["1.1102230246251565E-16", "0.00%", "0.00%"], ["1.1102230246251565E-16", "0.00", "0.00"]
  ];
  for (const [held, shown, read] of cases) assert.equal(call("readWebNumber", held, shown), read, `${held} | ${shown}`);
  assert.equal(cell("231761", " class=xl24 align=right x:num=\"231760.5\""), "231760.5");
  assert.equal(cell("231761", " x:num='231760.5'"), "231760.5");
  assert.equal(cell("231761", " x:num=231760.5"), "231760.5");
  assert.equal(cell("7", " x:num"), "7");
  assert.equal(cell("7", " data-x:num=\"7.4\""), "7");
  // A number that does not fit is counted, a part of a date is not.
  const unfit = (held, shown) => call("isWebNumberUnfit", held, shown);
  assert.deepEqual([["1234567", "1,235"], ["2.4", "3"], ["45413", "2024"], ["45413", "20240501"], ["45413", "5"], ["45413", "2024-5-1"], ["7", "7"], ["0", "3"], ["7.2", "7"], ["1", "合格"]].map(([held, shown]) => unfit(held, shown)),
    [true, true, false, false, false, false, false, false, false, false]);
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
  // After </tr> a cell begins a row; rowspan=0 goes down to the end; data-colspan is no colspan.
  assert.deepEqual(rowsOf("<table><tr><td>a</td><td>b</td></tr><td>1</td><td>2</td></tr><td>3</td><td>4</td></tr></table>"), [[["a", "b"], ["1", "2"], ["3", "4"]]]);
  assert.deepEqual(rowsOf("<table><tr><td rowspan=0>a<td>1<tr><td>2<tr><td>3</table>"), [[["a", "1"], ["", "2"], ["", "3"]]]);
  assert.deepEqual(rowsOf("<table><tr><td data-colspan=2 data-rowspan='3'>a<td>1<tr><td>b<td>2</table>"), [[["a", "1"], ["b", "2"]]]);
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
  call("readWebTables", `<table><tr><td>a${"&nbsp;".repeat(300000)}<br>b</td></tr></table>`, 1000);
  call("readWebPage", `<p>a${"&nbsp;".repeat(300000)}b</p><table>${"<tr><td>1</td><td colspan=1000>2</td></tr>".repeat(20000)}</table>`, 100000);
  call("readWebPage", Array.from({ length: 20000 }, (_, index) => `<table><tr><td>名${index}</td><td>数</td></tr><tr><td>1</td><td>2</td></tr></table>`).join(""), 1000);
  // A list with a table for each line, in one cell or never closed, and other things that come again and again in one cell.
  call("readWebPage", `<table><tr><td>${"<table><tr><td>张三</td><td>1</td></tr></table>".repeat(10000)}</td></tr></table>`, 100000);
  call("readWebPage", "<table><tr><td>姓名</td><td>分</td></tr><tr><td>张三</td><td>1</td></tr>".repeat(10000), 100000);
  call("readWebPage", `<table><tr><td>${"甲<table></table>".repeat(5000)}</td></tr></table>`, 100000);
  call("readWebPage", `<table><tr><td>甲${"<sup>1</sup><span style='display:none'></span>乙".repeat(5000)}</td></tr></table>`, 100000);
  assert.ok(Date.now() - start < 20000, `${Date.now() - start} ms`);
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
  // Page numbers; words in a caption, or before a blank table; first rows that are data.
  for (const between of ["<p>第 1 页 共 2 页</p>", "第1页/共2页", "Page 1 of 2"]) assert.deepEqual(read(first + between + second), joined, between);
  // 3/5 and 3/6 are days.
  for (const between of ["3/6", "- 1 -", "-"]) assert.equal(read(first + between + second).length, 2, between);
  assert.equal(read(first + second.replace("<table>", "<table><caption>二班</caption>")).length, 2);
  assert.equal(read(`${first}<h3>二班</h3>${tableOf([["&nbsp;"]])}${second}`).length, 2);
  assert.deepEqual(read(first + tableOf([["&nbsp;"]]) + second), joined);
  assert.equal(read(tableOf([["2024-01-01", "甲", 100], ["2024-01-02", "乙", 200]]) + tableOf([["2024-01-01", "甲", 100], ["2024-01-03", "丙", 300]])).length, 2);
  assert.equal(read(tableOf([["城市", 2022, 2023], ["甲", 100, 200]]) + tableOf([["城市", 2022, 2023], ["乙", 300, 400]])).length, 1);
  // Two rows of header, the second told by the columns the first spans.
  const spans = (rows) => `<table><tr><td>地区</td><td colspan=2>收入</td></tr><tr><td></td><td>上年</td><td>本年</td></tr>${rows.map((row) => `<tr>${row.map((value) => `<td>${value}</td>`).join("")}</tr>`).join("")}</table>`;
  assert.deepEqual(read(spans([["甲", 1, 2]]) + spans([["乙", 3, 4]])), [[2, ["地区,收入", ",上年,本年", "甲,1,2", "乙,3,4"]]]);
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
  const names = (...list) => list.map((name) => `<x:ExcelWorksheet>\n <x:Name>${name}</x:Name></x:ExcelWorksheet>`).join("");
  assert.deepEqual(page(names("课表", "作息") + two + other).names, ["课表", "作息"]);
  for (const list of [["课表"], ["课表", "作息", "说明"], ["课表", "课表", "作息"], ["A", "a"], ["a/b", "c"], ["x".repeat(32), "c"], ["'a", "c"]]) assert.equal(page(names(...list) + two + other).names, null, list.join());
  // The name of a range is not one of a worksheet, and two tables with a name each are two.
  assert.equal(page(`${names("课表")}<x:ExcelName><x:Name>Print_Titles</x:Name></x:ExcelName>${two}${other}`).names, null);
  assert.deepEqual([page(two + two).tables.length, page(names("1月", "2月") + two + two).names], [1, ["1月", "2月"]]);
  // A long list in one column is a table, a short one is notes.
  const list = (count) => `<table>${"<tr><td>20240001</td></tr>".repeat(count)}</table>`;
  assert.deepEqual([page(two + list(19)).tables.length, page(two + list(20)).tables.length], [1, 2]);
  // At most 200, the longest, each with its own place in the name.
  const many = page(Array.from({ length: 230 }, (_, index) => `<table><tr><td>名${index}</td><td>数</td></tr>${"<tr><td>1</td><td>2</td></tr>".repeat(index < 30 ? 1 : 2)}</table>`).join(""));
  assert.deepEqual([many.tables.length, many.more, many.tables[0].position, many.tables.at(-1).position], [200, 30, 30, 229]);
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
  assert.deepEqual(scope.evaluate("dom.excelSheetSelect.options").slice(-2).map((option) => [option.value, option.textContent]), [["表格 1", "表格 1（学号:0001 姓名:某某）：4 行，节次/周次、星期一、星期二"], ["表格 2", "表格 2：3 行，校区、第一节、第二节"]]);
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
  // Nothing of the page goes through SheetJS, which takes several times as long on a big one.
  assert.equal(reads.length, 0);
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
  // An .xls with a password: a workbook of the first test whose first record after BOF says FILEPASS.
  const lockedXls = workbookOf([["甲", "乙"], ["1", "2"]], "biff8");
  let bof = 512;
  while (lockedXls.readUInt32LE(bof) !== 0x00100809) bof += 64;
  lockedXls.writeUInt16LE(0x2f, bof + 20);
  const cases = [
    ["a.xls", "<html><head><title>502 Proxy Error</title></head><h1>Proxy Error</h1></html>", "这份 .xls 其实是一张网页，里面没有表格，网页的标题是“502 Proxy Error”，没有能检查的数据。本来应该有表的话，多半是下载时出了错，请回原来的网站重新导出。", /^This \.xls is a web page without a table, titled “502 Proxy Error”, so there/],
    ["a.XLSX", "<html><body>请先登录</body></html>", "这份 .xlsx 其实是一张网页，里面没有表格，没有能检查的数据。本来应该有表的话，多半是下载时出了错，请回原来的网站重新导出。", /^This \.xlsx is a web page without a table, so there/],
    ["a.xls", "<html><frameset><frame src=\"a.files/sheet001.htm\"></frameset></html>", "这份 .xls 只是一张网页的目录，表在旁边同名的文件夹里，这里读不到。请用 Excel 打开，另存为 .xlsx 再上传。", /only the frame/],
    ["a.xls", xml, "这份 .xls 其实是 XML 表格，这里读不了。请用 Excel 或 WPS 打开，另存为 .xlsx 再上传。", /XML spreadsheet/],
    ["a.xls", mhtml, "这份 .xls 其实是单个文件网页（MHTML），这里读不了。请用 Excel 打开，另存为 .xlsx 再上传。", /MHTML/],
    ["a.xlsx", locked, "这份 Excel 文件加了密，读不了。请用 Excel 打开，另存为 .xlsx 再上传；打开时要输密码的，先去掉密码。", /encrypted/],
    ["a.xls", lockedXls, "这份 Excel 文件加了密，读不了。请用 Excel 打开，另存为 .xlsx 再上传；打开时要输密码的，先去掉密码。", /encrypted/],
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

test("v4.7.0 import: odd texts are kept as they are, and the bytes kept are no workbook", async () => {
  const texts = ["_x0041_", "_x000D_", "a\u0002b", "'前面有撇号", "  ", "=SUM(A1)", "-1", "TRUE", "#N/A", "1e5", "\u200b零宽", "😀𠮷", "</t>&amp;", "&lt;b", "&#65;", "a\u00a0b", "0012", "1/2"];
  const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const scope = await openWeb("a.xls", `<table><tr><td>键</td><td>值</td></tr>${texts.map((text, index) => `<tr><td>k${index}</td><td>${escape(text)}</td></tr>`).join("")}</table>`);
  const expected = texts.map((text) => (text.trim() === "" ? "" : text.replace(/\u00a0/g, " ")));
  assert.deepEqual(tableOf(scope)[1].map((row) => row[1]), expected);
  // Two worksheets, the merges and the rows of each, read back from the bytes; a line break written as two codes is one.
  const two = await openWeb("a.xls", "<table><tr><td colspan=2>甲&#13;&#10;乙</td></tr><tr><td>1</td><td>2</td></tr></table><p>二</p><table><tr><td>丙</td><td></td><td>丁</td></tr><tr><td>3</td></tr></table>");
  const sheet = (name) => readJson(two, `(({ rows, merges, rowNumbers }) => [rows, merges, rowNumbers])(buildExcelHeaderFile(readExcelWorksheet(state.pendingExcel.bytes, "${name}"), { sheetName: "${name}" }, "a.xls", null))`);
  assert.deepEqual(sheet("表格 1"), [[["甲\n乙", ""], ["1", "2"]], [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }], [1, 2]]);
  assert.deepEqual(sheet("表格 2"), [[["丙", "", "丁"], ["3", "", ""]], [], [1, 2]]);
  assert.deepEqual(readJson(two, "readExcelSheetNames(state.pendingExcel.bytes)"), ["表格 1", "表格 2"]);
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
  const fast = scope.evaluate("parseDataFile(__fast)");
  await tick();
  // The CSV gives the browser a frame as well (v4.9.1); the page's frame comes first.
  scope.evaluate("__frames.forEach((run) => run())");
  await Promise.all([slow, fast]);
  await tick();
  assert.deepEqual([scope.evaluate("state.sourceFileName"), scope.evaluate("state.pendingHeader"), tableOf(scope)], ["快.csv", null, [["甲", "乙"], [["1", "2"]]]]);
});

// ---- What the review of the first version found ----

const htmlOf = (rows, tag = "td") => `<table>${rows.map((row) => `<tr>${row.map((value) => `<${tag}>${value}</${tag}>`).join("")}</tr>`).join("")}</table>`;

test("v4.7.0 import: a header in a table of its own goes on top of its rows, and that is said; other rows of names do not", async () => {
  const names = [["姓名", "学号", "分数"]];
  const body = [["张三", "001", "90"], ["李四", "002", "80"], ["王五", "003", "70"]];
  const whole = [names[0], body];
  const scope = await openWeb("a.xls", `<div>${htmlOf(names)}</div><div>${htmlOf(body)}</div>`);
  assert.deepEqual(tableOf(scope), whole);
  assert.match(textOf(scope, "statusPanel"), /颜色和格式没有读。列名在网页里单独是一张表，已经接在上面。$/);
  switchLanguage(scope, "en");
  assert.match(scope.evaluate("buildImportStatus(state.importStatus).message"), /The page keeps the column names in a table of their own; they were put on top\./);
  // A blank cell over the scroll bar; <th> above rows of words; years as names; both inside a table that lays out the page.
  assert.deepEqual(tableOf(await openWeb("a.xls", htmlOf([[...names[0], "&nbsp;"]]) + htmlOf(body))), whole);
  assert.deepEqual(tableOf(await openWeb("a.xls", htmlOf([["姓名", "城市"]], "th") + htmlOf([["张三", "北京"], ["李四", "上海"]]))), [["姓名", "城市"], [["张三", "北京"], ["李四", "上海"]]]);
  assert.deepEqual(tableOf(await openWeb("a.xls", htmlOf([["地区", "2022", "2023"]]) + htmlOf([["甲", 100, 200], ["乙", 101, 201]])))[0], ["地区", "2022", "2023"]);
  assert.deepEqual(tableOf(await openWeb("a.xls", `<table><tr><td>${htmlOf(names)}</td></tr><tr><td>${htmlOf(body)}</td></tr></table>`)), whole);
  // Words between them, another width, a table with its own header, a row of figures: not a header.
  const links = [["首页", "上一页", "下一页"]];
  for (const html of [`${htmlOf(names)}<p>一班</p>${htmlOf(body)}`, htmlOf([["甲", "乙"]]) + htmlOf(body), htmlOf(links) + htmlOf([...names, ...body]), htmlOf([["合计", "3", "240"]]) + htmlOf(body)]) {
    assert.doesNotMatch(textOf(await openWeb("a.xls", html), "statusPanel"), /已经接在上面/, html.slice(0, 60));
  }
});

test("v4.7.0 import: two classes on one page stay two tables, told apart by what stands above them", async () => {
  const one = [["姓名", "分数"], ["张三", "90"], ["李四", "80"]];
  const two = [["姓名", "分数"], ["王五", "70"], ["赵六", "60"]];
  const titled = (rows, title) => htmlOf(rows).replace("<table>", `<table><caption>${title}</caption>`);
  const scope = await openWeb("a.xls", titled(one, "一班") + titled(two, "二班"));
  assert.deepEqual(scope.evaluate("dom.excelSheetSelect.options").slice(-2).map((option) => option.textContent), ["表格 1（一班）：3 行，姓名、分数", "表格 2（二班）：3 行，姓名、分数"]);
  const english = await openWeb("a.xls", `<h2>Class A</h2>${htmlOf(one)}<h2>All of the second class of 2024</h2>${htmlOf(two)}`, { language: "en" });
  assert.deepEqual(english.evaluate("dom.excelSheetSelect.options").slice(-2).map((option) => option.textContent), ["Table 1 (Class A): 3 rows, 姓名, 分数", "Table 2 (All of the secon…): 3 rows, 姓名, 分数"]);
});

test("v4.7.0 import: a small table inside a cell is text of that cell", async () => {
  const small = (value) => htmlOf([[value]]);
  const expected = [["姓名", "分数"], [["张三", "90"], ["李四", "80"]]];
  assert.deepEqual(tableOf(await openWeb("a.xls", htmlOf([["姓名", "分数"], [small("张三"), "90"], [small("李四"), "80"]]))), expected);
  assert.deepEqual(tableOf(await openWeb("a.xls", htmlOf([["姓名", "分数"], ["张三", "90"], ["李四", "80"]].map((row) => row.map(small))))), expected);
  const contact = (index) => htmlOf([["电话", `139${index}`], ["邮箱", `a${index}@x.com`]]);
  const scope = await openWeb("a.xls", htmlOf([["姓名", "联系方式"], ["张三", contact(1)], ["李四", contact(2)]]));
  assert.deepEqual(tableOf(scope)[1], [["张三", "电话 1391\n邮箱 a1@x.com"], ["李四", "电话 1392\n邮箱 a2@x.com"]]);
  // A table that only lays out the page is not offered for the texts of the small ones in it.
  const rows = [["名", "数"], ...Array.from({ length: 5 }, (_, index) => [`甲${index}`, index * 40])];
  const laid = await openWeb("a.xls", `<table><tr><td>${small("报表")}</td><td>${small("单位：元")}</td></tr><tr><td>${htmlOf(rows)}</td><td>${small("制表人")}</td></tr></table>`);
  assert.deepEqual([tableOf(laid)[0], laid.evaluate("state.rows.length")], [["名", "数"], 5]);
});

test("v4.7.0 import: a text with a table in one of its cells keeps its rows; codes written =\"000001\" are the codes", async () => {
  const text = ["编号\t名称\t说明", ...Array.from({ length: 40 }, (_, index) => `${index + 1}\t商品${index + 1}\t${index === 3 ? "<table><tr><td>长</td><td>10</td></tr><tr><td>宽</td><td>5</td></tr></table>" : "好用"}`)].join("\n");
  const scope = await openWeb("a.xls", text);
  assert.deepEqual([scope.evaluate("state.rows.length"), scope.evaluate("state.importStatus.disguise.kind")], [40, "text"]);
  const codes = await openWeb("a.xls", "代码\t名称\n=\"000001\"\t虚构甲\n=\"000651\"\t虚构乙\n");
  assert.deepEqual(tableOf(codes), [["代码", "名称"], [["000001", "虚构甲"], ["000651", "虚构乙"]]]);
  codes.evaluate("importWithHeaderRows(readHeaderFile(state.keptSource, state.sourceFileName, state.keptExcel), { start: 0, count: 1, dropNotes: true })");
  assert.equal(tableOf(codes)[1][0][0], "000001");
});

test("v4.7.0 import: what is said counts the table read: numbers that do not fit, broken characters, tables left out", async () => {
  const page = (rows) => `<table><tr><td>名</td><td>数</td></tr>${rows}</table>`;
  const german = await openWeb("a.xls", page("<tr><td>A</td><td x:num=1234>1.234 €</td></tr><tr><td>B</td><td x:num=2500.4>2.500 €</td></tr><tr><td>C</td><td x:num=31750>31.750 €</td></tr>"));
  assert.equal(Math.round(german.evaluate("state.numericStats[0].sum") * 10) / 10, 35484.4);
  const unfit = await openWeb("a.xls", page("<tr><td>A</td><td x:num=1234567>1,235</td></tr><tr><td>B</td><td x:num=5>5</td></tr>"));
  assert.match(textOf(unfit, "statusPanel"), /有 1 格显示的数和文件里存的对不上，读的是显示的数，像 1,235（存的是 1234567）。/);
  switchLanguage(unfit, "en");
  assert.match(unfit.evaluate("buildImportStatus(state.importStatus).message"), /1 cell shows a number that does not match the one the file holds; the one shown was read, like 1,235 \(held: 1234567\)\./);
  // Broken bytes in a tag are not in the table.
  const broken = await openWeb("a.xls", Buffer.concat([Buffer.from("<meta charset=gb2312><table><tr><td class=\""), Buffer.from([0xff, 0xff, 0xff]), Buffer.from("\">a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>")]));
  assert.doesNotMatch(textOf(broken, "statusPanel"), /读不出来/);
  const many = await openWeb("a.xls", Array.from({ length: 5000 }, (_, index) => `<h3>员工${index}</h3>${htmlOf([["项目", `金额${index}`], ["工资", index]])}`).join(""));
  assert.equal(many.evaluate("state.pendingExcel.sheetNames.length"), 200);
  many.evaluate("dom.excelSheetSelect.value = state.pendingExcel.sheetNames[0]");
  await many.evaluate("analyzeSelectedExcelSheet()");
  assert.match(textOf(many, "statusPanel"), /网页里的表太多，还有 4,800 张行数少的没有列出来。/);
});

// ---- What the second look found ----

test("v4.7.0 rules: tables that a table lays out are offered as they are, whatever their titles are written in", () => {
  const { call } = webRules();
  const one = [["姓名", "分数"], ["张三", "90"], ["李四", "80"]];
  const two = [["姓名", "分数"], ["王五", "70"], ["赵六", "60"]];
  const read = (html) => call("readWebPage", html, 1000).tables.map(({ rows, title }) => [title, rows]);
  const small = (text) => htmlOf([[text]]);
  const both = [["一班", one], ["二班", two]];
  // One row each: small tables, texts, blocks, all of it in one cell.
  assert.deepEqual(read(htmlOf([[small("一班")], [htmlOf(one)], [small("二班")], [htmlOf(two)]])), both);
  assert.deepEqual(read(htmlOf([["一班"], [htmlOf(one)], ["二班"], [htmlOf(two)]])), both);
  assert.deepEqual(read(htmlOf([[`<div>一班</div>${htmlOf(one)}`], [`<div>二班</div>${htmlOf(two)}`]])), both);
  assert.deepEqual(read(htmlOf([[small("一班") + htmlOf(one) + small("二班") + htmlOf(two)]])), both);
  assert.deepEqual(read(small("一班") + htmlOf(one) + small("二班") + htmlOf(two)), both);
  // Side by side they are two, one above the other two pages.
  assert.equal(read(htmlOf([[htmlOf(one), htmlOf(two)]])).length, 2);
  assert.equal(read(htmlOf([[htmlOf(one)], [htmlOf(two)]])).length, 1);
  // Words in one row and 续表 in the next: the words count.
  assert.equal(read(htmlOf([[htmlOf(one)], ["二班"], [small("续表")], [htmlOf(two)]])).length, 2);
  // Two cells in the first row do not make the tables below parts of it.
  const goods = [["品名", "数量"], ["笔", "5"], ["本", "6"]];
  assert.deepEqual(read(htmlOf([["日报", "2024-01-05"], [htmlOf(goods)], [htmlOf(one)]])).map(([, rows]) => rows), [goods, one]);
  // A person and a long table in a row: the text goes into the cell, the table is offered too.
  const long = (name) => [["月", "工资"], ...Array.from({ length: 6 }, (_, index) => [`${name}${index}`, "5000"])];
  assert.equal(read(htmlOf([["部门", "人员"], ["销售", htmlOf(long("甲"))], ["财务", htmlOf(long("乙"))]])).length, 3);
});

test("v4.7.0 rules: pages put together at random: every table comes out whole, none mixed, none lost", () => {
  const { call } = webRules();
  let seed = 47;
  const random = (count) => {
    seed = (seed * 48271) % 2147483647;
    return Math.floor((seed / 2147483647) * count);
  };
  const pick = (list) => list[random(list.length)];
  const names = ["张三", "李四", "王五", "赵六", "钱七"];
  const kinds = [
    [["姓名", "分数"], () => [pick(names), String(40 + random(60))]],
    [["姓名", "城市", "日期"], () => [pick(names), pick(["北京", "上海"]), `2024-0${1 + random(9)}-1${random(10)}`]],
    [["品名", "数量", "单价"], () => [pick(["笔", "本"]), String(1 + random(30)), (random(9999) / 100 + 1).toFixed(2)]],
    [["姓名", "1", "2", "3"], () => [pick(names), pick(["√", "×"]), pick(["√", "×"]), pick(["√", "×"])]],
    [["地区", "2022", "2023"], () => [pick(["华东", "华北"]), String(100 + random(900)), String(100 + random(900))]],
    [["组别", "人数"], () => [pick(["一组", "二组", "三组"]), String(1 + random(30))]]
  ];
  const htmlWith = (rows, isNamed, caption) => {
    const cells = (row, tag) => `<tr>${row.map((value) => `<${tag}>${value}</${tag}>`).join("")}</tr>`;
    return `<table>${caption ? `<caption>${caption}</caption>` : ""}${rows.map((row, index) => cells(row, isNamed && !index ? "th" : "td")).join("")}</table>`;
  };
  let count = 0;
  for (let round = 0; round < 400; round += 1) {
    const blocks = Array.from({ length: 1 + random(4) }, () => {
      count += 1;
      const title = `标题${count}`;
      const [header, line] = pick(kinds);
      const rows = Array.from({ length: 2 + random(6) }, line);
      const isNamed = random(2) === 1;
      const style = random(5);
      const caption = style === 0 ? title : "";
      const above = ["", `<h3>${title}</h3>`, `<div>${title}</div>`, htmlOf([[title]]), title][style];
      const info = () => (random(6) ? "" : htmlWith([["销售部", "甲组长", "2 班", "一季度"].slice(0, header.length)], random(3) === 0));
      const mode = random(4);
      const cut = 1 + random(rows.length - 1);
      const between = pick(["", "<p>续表</p>", "<p>第 1 页 共 2 页</p>", htmlOf([["续表"]])]);
      const body = mode === 0 ? [htmlWith([header], isNamed, caption), htmlWith(rows)]
        : mode === 1 ? [htmlWith([header, ...rows.slice(0, cut)], isNamed, caption) + between, htmlWith([header, ...rows.slice(cut)], isNamed)]
          : [info() + htmlWith([header, ...rows], isNamed, caption)];
      return { parts: [above, ...body, info()].filter(Boolean), rows: [header, ...rows] };
    });
    const html = [
      () => blocks.flatMap(({ parts }) => parts).join("\n"),
      () => htmlOf(blocks.flatMap(({ parts }) => parts.map((part) => [part]))),
      () => htmlOf(blocks.map(({ parts }) => [parts.join("")])),
      () => htmlOf([blocks.map(({ parts }) => parts.join(""))]),
      () => htmlOf([[htmlOf([["单位名称", "2024 年"]]), "单位：元"], ...blocks.map(({ parts }) => [parts.join("")]), ["制表：王", "审核：李"]])
    ][random(5)]();
    const offered = call("readWebPage", html, 1000).tables.map(({ rows }) => JSON.stringify(rows));
    for (const { rows } of blocks) assert.ok(offered.includes(JSON.stringify(rows)), `round ${round}\n${JSON.stringify(rows)}\n${html}`);
  }
});

test("v4.7.0 rules: a rounded number in any way of writing it is read as the number held, sign and unit too", () => {
  const { scope } = webRules();
  const group = (value, decimals, mark, point) => {
    const [whole, part] = Math.abs(value).toFixed(decimals).split(".");
    return whole.replace(/\B(?=(\d{3})+$)/g, mark) + (part ? point + part : "");
  };
  const writings = [[",", "."], ["", "."], [".", ","], [" ", ","], ["\u202f", ","], ["'", "."]];
  const wraps = [
    (text, isBelow) => `${isBelow ? "-" : ""}${text}`, (text, isBelow) => `${isBelow ? "\u2212" : ""}${text}`, (text, isBelow) => (isBelow ? `(${text})` : text),
    (text, isBelow) => `${text}${isBelow ? "-" : ""}`, (text) => text, (text, isBelow) => `${isBelow ? "▲" : ""}${text}`,
    (text, isBelow) => `${isBelow ? "-" : ""}¥${text}`, (text, isBelow) => `¥${isBelow ? "-" : ""}${text}`, (text, isBelow) => (isBelow ? `$ (${text})` : `$ ${text}`),
    (text, isBelow) => `${isBelow ? "-" : ""}${text} €`, (text, isBelow) => (isBelow ? `(${text}元)` : `${text}元`), (text, isBelow) => `${isBelow ? "-" : ""}US$${text}`
  ];
  scope.context.__cases = [0, 0.5, 5, 12.345, 88.4, 950.5, 1234.56, 1234567.891, 31750, -0.4, -7, -45.678, -1234.56, -2000000].flatMap((value) =>
    [0, 1, 2, 3].flatMap((decimals) => writings.flatMap(([mark, point]) => wraps.map((wrap) => [String(value), wrap(group(value, decimals, mark, point), value < 0)]))));
  const wrong = JSON.parse(scope.evaluate(`JSON.stringify(__cases.map(([held, shown]) => {
    const read = readWebNumber(held, shown);
    return [held, shown, read, toPlainNumber(read) ?? toPlainNumber(matchNumberWithUnit(read)?.numberText ?? ""), isWebNumberUnfit(held, shown)];
  }).filter(([held, , , number, isUnfit]) => number !== Number(held) || isUnfit))`));
  assert.deepEqual(wrong.slice(0, 5), []);
  const { call } = webRules();
  const percent = [["-0.12345", "(12.3%)", "-12.345%"], ["0.05", "5,0%", "5%"], ["0", "0,00", "0"], ["12", "No.12", "No.12"], ["1234.56", "Rs.1,235", "Rs.1234.56"], ["3", "第003名", "第003名"], ["5", "(5", "(5"], ["-5", "▼5", "-5"], ["5", "5-", "5"], ["-12.345", "12.3 kg-", "-12.345 kg"], ["-12345", "1.2万-", "-1.2345万"]];
  for (const [held, shown, read] of percent) assert.equal(call("readWebNumber", held, shown), read, shown);
  for (const [held, shown] of [["0.5", "12"], ["45413", "2024.5"], ["45413", "24/5/1"], ["12", "No.12"]]) assert.equal(call("isWebNumberUnfit", held, shown), false, shown);
});

test("v4.7.0 rules: what is no header, no key to sort by and no next page is left as it is", async () => {
  const { call, cell } = webRules();
  const tables = (html) => call("readWebPage", html, 1000).tables.map(({ rows }) => rows.map((row) => row.join()));
  const days = [["姓名", "1", "2"], ["张三", "√", "√"], ["李四", "√", "×"]];
  const pay = [["姓名", "工资"], ["甲", "100"], ["乙", "200"]];
  assert.equal(tables(htmlOf([["部门：销售", "组长：甲", "班次：早"]]) + htmlOf(days))[0][0], "姓名,1,2");
  assert.equal(tables(htmlOf([["销售部", "甲组长", "早班"]]) + htmlOf(days))[0][0], "姓名,1,2");
  assert.equal(tables(htmlOf([["单位：元", "2 班"]], "th") + htmlOf(pay))[0][0], "姓名,工资");
  assert.equal(tables(htmlOf([["本月", "2 班"]], "th") + htmlOf(pay))[0][0], "姓名,工资");
  // Codes and days not one after another; a table of one row; a whole table of <th>.
  assert.equal(tables(htmlOf([["销售部", "甲组长", "早班"]]) + htmlOf([["姓名", "1001", "1002"], ["张三", "500", "600"]]))[0][0], "姓名,1001,1002");
  assert.equal(tables(htmlOf([["销售部", "早班"]]) + htmlOf([["姓名", "15"], ["张三", "√"], ["李四", "×"]]))[0][0], "姓名,15");
  assert.equal(tables(htmlOf([["姓名", "张三"]]) + htmlOf([["生日", "2000-01-01"]])).length, 2);
  assert.deepEqual(tables(htmlOf([["姓名", "分数"]], "th") + htmlOf([["张三", "90"]])), [["姓名,分数", "张三,90"]]);
  assert.equal(tables(htmlOf([["姓名", "部门"], ["张三", "销售"], ["李四", "财务"], ["王五", "人事"]], "th") + htmlOf([["赵六", "2024-01-01"], ["钱七", "2024-01-02"]])).length, 2);
  // The foot of a page is not the header of the next.
  assert.deepEqual(tables(htmlOf(pay) + htmlOf([["制表人", "审核人"]]) + htmlOf([["丙", "300"], ["丁", "400"]])).map(([first]) => first), ["姓名,工资", "丙,300"]);
  // Names above dates, and above words that come again.
  assert.equal(tables(htmlOf([["日期", "客户"]]) + htmlOf([["2024-01-01", "甲"], ["2024-01-02", "乙"]]))[0][0], "日期,客户");
  assert.equal(tables(htmlOf([["客户", "备注"]]) + htmlOf([["甲", "好"], ["乙", "好"]]))[0][0], "客户,备注");
  assert.equal(tables(htmlOf([["品名", "数量"]]) + htmlOf([["笔", "无"], ["笔", "5"]]))[0][0], "品名,数量");
  const hidden = (text, shown) => cell(`<span style="display:none">${text}</span>${shown}`);
  assert.deepEqual([hidden("货到付款，周末送", "展开"), hidden("-", "5"), hidden("2024-01-02", "1 月 2 日"), hidden("0005000", "5000")], ["货到付款，周末送展开", "-5", "1 月 2 日", "5000"]);
  assert.deepEqual([cell("<sup>5</sup>"), cell("10<sup>-3</sup>"), cell("<textarea>要发票</textarea>"), cell("<input type=date value=2024-01-02>")], ["5", "10\u207b\u00b3", "要发票", "2024-01-02"]);
  const page = (text, count = 2) => Array.from({ length: count }, (_, index) => htmlOf([["名", "数"], ["甲", String(100 + index)]]) + `<p>${text(index + 1)}</p>`).join("");
  assert.equal(tables(page((index) => `第 ${index} 页 共 3 页`, 3)).length, 1);
  assert.equal(tables(page(() => "第 1 页 共 1 页")).length, 2);
  assert.equal(tables(page(() => "第 1 页")).length, 2);
  assert.equal(tables(page((index) => `第 ${index + 1} 页`)).length, 1);
  assert.equal(tables(`<p>第 1 页</p>${page(() => "第 1 页")}`).length, 2);
  assert.equal(tables(page(() => "第 5 页")).length, 2);
  assert.equal(tables(`<p>第 1 页 共 3 页</p>${page(() => "第 1 页 共 3 页")}`).length, 2);
});

// ---- What the third look found ----

test("v4.7.0 rules: tables inside tables at random: every text is in a table offered, or in a small one said to be left out", () => {
  const { call } = webRules();
  let seed = 4701;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const among = (low, high) => low + Math.floor(random() * (high - low + 1));
  for (let round = 0; round < 500; round += 1) {
    const texts = [];
    const add = (text) => {
      texts.push(text);
      return text;
    };
    const word = () => add(`字${texts.length}。`);
    const number = () => add(`${100000 + texts.length}.25`);
    const cellOf = (depth) => {
      if (random() < [0.35, 0.3, 0.2, 0][depth]) return `<td>${random() < 0.2 ? word() : ""}${tableOfDepth(depth + 1)}${random() < 0.1 ? word() : ""}</td>`;
      const kind = random();
      // A number only held, one held and shown rounded, a blank cell, a hidden text.
      if (kind < 0.08) return `<td x:num="${number()}"></td>`;
      if (kind < 0.16) {
        const held = number();
        return `<td x:num="${held}">${Math.round(Number(held))}</td>`;
      }
      if (kind < 0.24) return "<td></td>";
      return kind < 0.28 ? `<td><span style="display:none">${word()}</span>${word()}</td>` : `<td>${word()}</td>`;
    };
    const tableOfDepth = (depth) => {
      const width = among(1, 3);
      return `<table>${Array.from({ length: among(1, 5) }, () => `<tr>${Array.from({ length: width }, () => cellOf(depth)).join("")}</tr>`).join("")}</table>`;
    };
    const html = Array.from({ length: among(1, 3) }, () => tableOfDepth(0)).join(random() < 0.5 ? "" : "<p>x</p>");
    const { tables, left } = call("readWebPage", html, 1000);
    const offered = tables.map(({ rows }) => rows.flat().join("|")).join("|");
    const missing = texts.filter((text) => !offered.includes(text));
    assert.ok(!missing.length || left > 0, `round ${round}: ${missing.slice(0, 5)}\n${html}`);
  }
});

test("v4.7.0 import: a table inside a table inside a table, and numbers only held, are read into the cell; what was done is counted", async () => {
  const card = (phone, mail) => htmlOf([["电话", phone], ["邮箱", mail]]);
  const people = (...rows) => htmlOf([["姓名", "联系方式"], ...rows]);
  const scope = await openWeb("a.xls", htmlOf([["部门", "人员"], ["销售", people(["张三", card("139", "a@x")], ["李四", card("138", "b@x")])], ["财务", people(["王五", card("137", "c@x")], ["赵六", card("136", "d@x")])]]));
  assert.deepEqual(tableOf(scope)[1], [["销售", "姓名 联系方式\n张三 电话 139\n邮箱 a@x\n李四 电话 138\n邮箱 b@x"], ["财务", "姓名 联系方式\n王五 电话 137\n邮箱 c@x\n赵六 电话 136\n邮箱 d@x"]]);
  assert.match(textOf(scope, "statusPanel"), /有 6 张小表套在格里，字都读进了那一格。$/);
  const pay = (base, bonus) => `<table><tr><td>基本</td><td x:num="${base}"></td></tr><tr><td>奖金</td><td x:num="${bonus}">${Math.round(bonus)}</td></tr></table>`;
  const paid = await openWeb("a.xls", htmlOf([["姓名", "工资"], ["张三", pay(5000, 800.25)], ["李四", pay(5200, 600)]]));
  assert.deepEqual(tableOf(paid)[1], [["张三", "基本 5000\n奖金 800.25"], ["李四", "基本 5200\n奖金 600"]]);
  assert.match(textOf(paid, "statusPanel"), /有 1 格显示的数和文件里存的不完全一样，读的是存的数，像 800 读成 800\.25。/);
  const small = await openWeb("a.xls", htmlOf([["姓名", "工资"], ["张三", "<table><tr><td x:num=\"5000\"></td></tr></table>"], [htmlOf([["李四 &amp;lt;"]]), "<table><tr><td x:num=\"5200.4\">5,200</td></tr></table>"]]));
  assert.deepEqual(tableOf(small)[1], [["张三", "5000"], ["李四 &lt;", "5200.4"]]);
  assert.match(textOf(small, "statusPanel"), /像 5,200 读成 5200\.4。/);
  // Cells that all hold a table, and one of them a long one.
  const boxed = (value) => htmlOf([[value]]);
  const orders = await openWeb("a.xls", htmlOf([["单号", "明细"].map(boxed), [boxed("D1"), boxed("无")], [boxed("D2"), htmlOf([["品名", "数量"], ...Array.from({ length: 9 }, (_, index) => [`货${index}`, index + 1])])], [boxed("D3"), boxed("无")]]));
  assert.equal(readJson(orders, "state.pendingExcel.sheetNames").length, 2);
});

test("v4.7.0 rules: a hidden text goes only when it is the number or the date shown, whole", () => {
  const { cell } = webRules();
  const hidden = (text, shown, attributes = "") => cell(`<span style="display:none">${text}</span>${shown}`, attributes);
  const cases = [
    ["2024-", "01-05", "2024-01-05"], ["1,", "234", "1,234"], ["20", "24", "2024"], ["-", "5", "-5"], ["13912345678", "139****5678", "13912345678139****5678"],
    ["1001", "张三", "1001张三"], ["20240102", "1 月 2 日", "1 月 2 日"], ["2024-01-02T08:30:00Z", "2024/1/2 8:30", "2024/1/2 8:30"], ["2024-01-02", "1 月 3 日", "2024-01-021 月 3 日"], ["2024-01-02", "2 件", "2024-01-022 件"],
    ["0005000", "¥5,000", "¥5,000"], ["-12.5", "(12.5)", "(12.5)"], ["5", "-5.00", "-5.00"], ["-5", "5.00", "-5"],
    ["1704153600", "2024-01-02", "2024-01-02"], ["1704153600000", "Jan 2, 2024", "Jan 2, 2024"], ["1704153600", "2024/1/2 8:00:00", "2024/1/2 8:00:00"], ["1704153600", "2024-03-02", "17041536002024-03-02"], ["1704153600", "2024-01-02 88", "17041536002024-01-02 88"], ["1704067200", "Jan 1, 2024", "Jan 1, 2024"], ["631152000", "1990-01-01", "1990-01-01"], ["-315619200", "1960/1/1", "1960/1/1"], ["631152000000", "1990-01-01 00:00:00.000", "1990-01-01 00:00:00.000"], ["1704067200", "2024-01-01T08:00:00+08:00", "2024-01-01T08:00:00+08:00"], ["1704067200", "2024-01", "2024-01"], ["631152000", "1月1日", "6311520001月1日"], ["631152000", "Jan 1, 90", "631152000Jan 1, 90"], ["631152000", "1990-01-05", "6311520001990-01-05"], ["10086001", "2024-01-02", "100860012024-01-02"], ["1151107200", "6月24日", "6月24日"], ["5000.4", "5,000", "5000.4"], ["1234", "1.234 €", "1234 €"], ["0.35", "35%", "35%"]
  ];
  for (const [text, shown, read] of cases) assert.equal(hidden(text, shown), read, `${text} | ${shown}`);
});

test("v4.7.0 rules: two classes stay two in more ways of laying out a page, and no table gets the title of another", () => {
  const { call } = webRules();
  const rowsOf = (first, second) => htmlOf([["姓名", "分数"], [first, "90"], [second, "80"]]);
  const [one, two, three, four] = [rowsOf("甲", "乙"), rowsOf("丙", "丁"), rowsOf("戊", "己"), rowsOf("庚", "辛")];
  const box = (html) => htmlOf([[html]]);
  const titles = (html) => call("readWebPage", html, 1000).tables.map(({ title, rows }) => `${title}:${rows[1][0]}`);
  assert.deepEqual(titles(htmlOf([["一班", "二班"], [one, two]])), ["一班:甲", "二班:丙"]);
  assert.deepEqual(titles(htmlOf([["一班"], [box(box(one))], ["二班"], [box(box(two))]])), ["一班:甲", "二班:丙"]);
  assert.deepEqual(titles(htmlOf([["名单"], [htmlOf([["一班"], [one], ["二班"], [two], [htmlOf([["品名", "数量"], ["笔", "5"], ["本", "6"]])]])]])), ["一班:甲", "二班:丙", ":笔"]);
  assert.deepEqual(titles(htmlOf([["一班", "二班"], [box(one), box(box(two))]])).length, 2);
  assert.deepEqual(titles(htmlOf([["一班", "二班"], [one, two], [three, four]])), ["一班:甲", "二班:丙", ":戊", ":庚"]);
  assert.deepEqual(titles(htmlOf([["一班", one], ["二班", two]])), ["一班:甲", "二班:丙"]);
  assert.deepEqual(titles(`<table><tr><td>${one}</td></tr>二班<tr><td>${two}</td></tr></table>`).length, 2);
  assert.deepEqual(titles(htmlOf([["一班"], [one], ["二班"]]) + two), ["一班:甲", "二班:丙"]);
  assert.deepEqual(titles(`<table><tr><td x:num="1"></td></tr><tr><td>${one}</td></tr><tr><td x:num="2"></td></tr><tr><td>${two}</td></tr></table>`), ["1:甲", "2:丙"]);
  // Below or right of its table a line names no other.
  assert.deepEqual(titles(`${one}<p>一班</p>${two}<p>二班</p>`), [":甲", ":丙"]);
  assert.deepEqual(titles(htmlOf([[one, "一班"], [two, "二班"]])), [":甲", ":丙"]);
  assert.deepEqual(titles(`${one}<h3>二班</h3>${two}`), [":甲", "二班:丙"]);
  // A second table in the cell does not take the title above the first; a header beside a name is one still.
  const goods = htmlOf([["品名", "数量"], ["笔", "5"], ["本", "6"]]);
  assert.deepEqual(titles(htmlOf([["一班"], [one + goods]])), ["一班:甲", ":笔"]);
  assert.deepEqual(titles(htmlOf([["一班", htmlOf([["姓名", "分数"]]) + htmlOf([["甲", "90"], ["乙", "80"]])], ["二班", two]])), ["一班:甲", "二班:丙"]);
  // Parts of a row: not two pages of one table, not a row of tables alone, not a long one.
  const offered = (html) => call("readWebPage", html, 1000).tables.map(({ rows }) => rows.length);
  const short = (name) => htmlOf([["姓名", "分数"], [name, "90"]]);
  assert.deepEqual(offered(htmlOf([["班", "成绩"], ["一班", short("甲") + short("乙")], ["二班", short("丙") + short("丁")]])), [3, 3, 3]);
  assert.deepEqual(offered(htmlOf([["日报", "一月"], ["周报", "二月"], [short("甲"), htmlOf([["品名", "数量"], ["笔", "5"]])]])), [3, 2, 2]);
  assert.deepEqual(offered(htmlOf([["季度", "收入"], ["一季度", one], ["二季度", two]])), [3, 3, 3]);
  const words = (name) => htmlOf(Array.from({ length: 6 }, (_, index) => [`${name}${index}`, "在"]));
  assert.deepEqual(offered(htmlOf([["部门", "人员"], ["销售", words("甲")], ["财务", words("乙")]])), [3, 6, 6]);
});
