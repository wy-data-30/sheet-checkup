// 更多检查（v4.6.0）：规则（checks.js），号码列、币种和百分数，写坏的长编号，乱码，像是填错的格，两行合计，报告。
const { test, assert, fs, path, createScriptContext } = require("./helpers.cjs");

const CHECK_FIXTURES = path.join(__dirname, "fixtures", "checks");
const readCheckFixture = (name) => JSON.parse(fs.readFileSync(path.join(CHECK_FIXTURES, name), "utf8"));
const GARBLED_WORDS = readCheckFixture("garbled-words.json");

// The rules called with values of the test; the answer comes back as plain JSON.
function checkRules() {
  const scope = createScriptContext();
  const call = (name, ...args) => {
    scope.context.__args = args;
    const text = scope.evaluate(`JSON.stringify(${name}(...__args) ?? null)`);
    return text === undefined ? undefined : JSON.parse(text);
  };
  const column = (values, field = "列") => values.map((value) => ({ [field]: value }));
  const profile = (values, field = "列") => {
    scope.context.__rows = column(values, field);
    return scope.evaluate(`buildColumnProfile(${JSON.stringify(field)}, __rows)`);
  };
  return { scope, call, column, profile };
}
const repeat = (count, make) => Array.from({ length: count }, (_, index) => make(index));

// ---- The rules ----

test("v4.6.0 rules: every garbled word reads as what it was, and none of the 540 real words is garbled", () => {
  const { call } = checkRules();
  assert.equal(GARBLED_WORDS.quiet.length, 540);
  assert.equal(GARBLED_WORDS.garbled.length, 15);
  assert.deepEqual(GARBLED_WORDS.quiet.filter((word) => call("readGarbled", word) !== null), []);
  for (const [text, fixed] of GARBLED_WORDS.garbled) assert.equal(call("readGarbled", text), fixed, text);
  // The characters are lost: garbled, with nothing to restore.
  for (const text of [`北${String.fromCharCode(0xfffd)}`, "锟斤拷", "烫烫烫"]) assert.equal(call("readGarbled", text), "", text);
  // é, a no-break space and a closing French quotation mark: the bytes of one character, and real words.
  assert.equal(call("readGarbled", `Le caf${String.fromCharCode(0xe9, 0xa0, 0xbb)}`), null);
});

test("v4.6.0 rules: a column of codes needs the name and the cells; a quantity, a price or a pivot table is none", () => {
  const { call } = checkRules();
  const mobiles = repeat(12, (index) => String(13800000000 + index * 7919));
  const postcodes = repeat(12, (index) => String(100000 + index * 37));
  assert.equal(call("readCodeColumn", "手机", mobiles), "id");
  assert.equal(call("readCodeColumn", "Mobile phone", mobiles), "id");
  assert.equal(call("readCodeColumn", "邮编", postcodes), "category");
  assert.equal(call("readCodeColumn", "ZIP Code", postcodes), "category");
  // No such name: mobile numbers, and whole numbers of 15 digits or more.
  assert.equal(call("readCodeColumn", "x", mobiles), "id");
  assert.equal(call("readCodeColumn", "x", repeat(12, (index) => `62220212345678${10 + index}`)), "id");
  assert.equal(call("readCodeColumn", "x", postcodes), "");
  // The name alone, or a name that counts them.
  assert.equal(call("readCodeColumn", "手机", repeat(12, (index) => String(1200 + index))), "");
  for (const name of ["手机销量", "Phone calls", "传真费", "成交额", "Mobile users"]) assert.equal(call("readCodeColumn", name, mobiles), "", name);
  // Nine in ten: spellings of blanks are in no share, a cut number is a code, a word is not.
  assert.equal(call("readCodeColumn", "手机", [...mobiles, "无", "N/A", "无", "无"]), "id");
  assert.equal(call("readCodeColumn", "快递单号", [...repeat(9, (index) => `77310812345678${10 + index}`), "7.73108E+15"]), "id");
  assert.equal(call("readCodeColumn", "手机", [...mobiles.slice(0, 8), "甲", "乙"]), "");
  // Told by the first 200 cells only when those say no.
  assert.equal(call("readCodeColumn", "手机", [...repeat(200, (index) => String(index)), ...repeat(5000, (index) => String(13800000000 + index))]), "");
});

test("v4.6.0 rules: long numbers cut short: 7.7E+18 among whole numbers, zeros past the 15th digit in nearly every one", () => {
  const { call, column } = checkRules();
  const parcels = repeat(6, (index) => `773108123456789${index}123`);
  assert.deepEqual(call("findCutNumbers", column([...parcels, "7.73108E+18"], "单子"), "单子"), [6]);
  assert.deepEqual(call("findCutNumbers", column(["1.2", "3.4", "5.6E+12", "7"], "强度"), "强度"), []);
  assert.deepEqual(call("findCutNumbers", column(["1.10101E+17"], "身份证号"), "身份证号"), [0]);
  // 11 to 30, as the exponent.
  assert.deepEqual(call("findCutNumbers", column([...parcels, "7.73108E+10", "7.73108E+31"], "单子"), "单子"), []);
  const zeros = repeat(4, (index) => `622202123456${100 + index}0000`);
  assert.deepEqual(call("findCutNumbers", column(zeros, "x"), "x"), [0, 1, 2, 3]);
  assert.deepEqual(call("findCutNumbers", column(zeros.slice(0, 2), "x"), "x"), []);
  assert.deepEqual(call("findCutNumbers", column(zeros.slice(0, 2), "卡号"), "卡号"), [0, 1]);
  assert.deepEqual(call("findCutNumbers", column([...zeros, ...parcels], "x"), "x"), []);
});

test("v4.6.0 rules: mistyped cells: a length, a far date, an address, each with its code and no words", () => {
  const { scope } = checkRules();
  const find = (field, values, cut = "null") => {
    scope.context.__rows = values.map((value) => ({ [field]: value }));
    return JSON.parse(scope.evaluate(`JSON.stringify(findMistyped(__rows, buildColumnProfile(${JSON.stringify(field)}, __rows), ${cut}))`));
  };
  const mobiles = repeat(12, (index) => String(13800000000 + index * 7919));
  assert.deepEqual(find("手机", [...mobiles, "1380000001"]), { why: "length", cells: [["1380000001", 12]], length: 11 });
  assert.equal(find("手机", [...mobiles, "1380000001"], "new Set([12])"), null, "a cell told elsewhere is left out");
  // One at a time: with several of them fewer than nine in ten have one length, and nothing is asked.
  for (const right of ["057188888888", "0108888888", "4001234567", "88888888", "8613800000001"]) assert.equal(find("手机", [...mobiles, right]), null, right);
  assert.equal(find("流水号", [...repeat(12, (index) => String(1000 + index)), "10001"]), null);
  assert.equal(find("手机", [...mobiles.slice(0, 8), "1380000001"]), null, "fewer than ten");
  const days = repeat(12, (index) => `2026-03-${String(index + 1).padStart(2, "0")}`);
  assert.deepEqual(find("下单日期", [...days, "2062-03-19"]), { why: "date", cells: [["2062-03-19", 12, 2062]], low: 2026, high: 2026 });
  assert.equal(find("下单日期", [...days, "2031-03-19"]), null, "five years away is not far");
  assert.equal(find("下单日期", [...days, "2062-03-19", "2063-03-19"]), null, "more than one, and more than 5%");
  const mails = repeat(8, (index) => `user${index}@mail.com`);
  assert.deepEqual(find("邮箱", [...mails, "user9mail.com", "无"]), { why: "mail", cells: [["user9mail.com", 8]] });
  assert.equal(find("邮箱", [...mails.slice(0, 4), "a", "b", "c"]), null);
});

test("v4.6.0 rules: a total row that repeats counts only with the label first, real numbers and the other texts mostly blank", () => {
  const { scope } = checkRules();
  const ask = (last, label = "合计", field = "部门") => {
    const rows = [...repeat(8, (index) => ({ 部门: `部${index}`, 姓名: `员${index}`, 数量: String(index + 3), 金额: String(index * 7 + 5) })), last];
    scope.context.__rows = rows;
    return scope.evaluate(`isBlankTotalRow(__rows, ["部门", "姓名", "数量", "金额"].map((name) => buildColumnProfile(name, __rows)), { index: 8, field: ${JSON.stringify(field)}, key: ${JSON.stringify(label)} })`);
  };
  assert.equal(ask({ 部门: "合计", 姓名: "", 数量: "99", 金额: "5000" }), true);
  assert.equal(ask({ 部门: "合计", 姓名: "张三", 数量: "99", 金额: "5000" }), false, "the other text is filled");
  assert.equal(ask({ 部门: "周报汇总", 姓名: "", 数量: "99", 金额: "5000" }, "周报汇总"), false);
  assert.equal(ask({ 部门: "合计", 姓名: "", 数量: "数量", 金额: "金额" }), false, "a header repeated inside the table");
  assert.equal(ask({ 部门: "", 姓名: "", 数量: "9", 金额: "合计" }, "合计", "金额"), false, "the label is right of the numbers");
  assert.equal(ask({ 部门: "合计", 姓名: "", 数量: "", 金额: "" }), false, "no number at all");
});

test("v4.6.0 rules: no rows, blank columns, Excel values that are no text, columns named __proto__ and constructor", () => {
  const { scope, call } = checkRules();
  assert.equal(call("readCodeColumn", "手机", []), "");
  assert.deepEqual(call("findCutNumbers", [], "手机"), []);
  const ask = (field, values) => {
    // Rows as the importers make them: a field may be named as a property every object has.
    scope.context.__pairs = values;
    return JSON.parse(scope.evaluate(`(() => {
      const field = ${JSON.stringify(field)};
      const rows = [...__pairs].map((value) => Object.defineProperty({}, field, { value, enumerable: true, configurable: true, writable: true }));
      const profile = buildColumnProfile(field, rows);
      return JSON.stringify([readCodeColumn(field, rows.map((row) => row[field]).filter((value) => !isMissing(value))), findCutNumbers(rows, field), findGarbled(rows, profile).map((cell) => cell.fixed), findMistyped(rows, profile)]);
    })()`));
  };
  const none = ["", [], [], null];
  assert.deepEqual(ask("手机", []), none);
  assert.deepEqual(ask("手机", ["", null, undefined, "  "]), none);
  assert.deepEqual(ask("手机", repeat(12, () => "")), none);
  assert.deepEqual(ask("标记", [true, false, 1, 2.5, -3, null, "", true, false, 7, 8, 9]), none);
  assert.deepEqual(ask("手机", repeat(12, (index) => 13800000000 + index)), ["id", [], [], null]);
  const [garbled, real] = GARBLED_WORDS.garbled[0];
  for (const field of ["__proto__", "constructor"]) {
    assert.deepEqual(ask(field, [garbled, "上海", "广州"]), ["", [], [real], null], field);
    assert.deepEqual(ask(field, [...repeat(6, (index) => `773108123456789${index}123`), "7.73108E+18"])[1], [6], field);
  }
});

test("v4.6.0 rules: 100,000 different long texts take no time worth waiting for, and only the garbled one is told", () => {
  const { scope } = checkRules();
  const [garbled] = GARBLED_WORDS.garbled[0];
  scope.context.__long = repeat(100000, (index) => ({ 备注: index === 77777 ? garbled : `第 ${index} 条备注，客户说这一批货的包装有些破损，希望下次发货之前先拍照确认，联系人是采购部的同事，电话在合同里，发票另外寄` }));
  const [ms, garbledAt, cut, mistyped] = JSON.parse(scope.evaluate(`(() => {
    const start = Date.now();
    const cells = findGarbled(__long, { field: "备注", nonMissingCount: 100000, numericCount: 0, dateCount: 0 });
    const cut = findCutNumbers(__long, "备注");
    const mistyped = findMistyped(__long, { field: "备注", typeKey: "category" });
    return JSON.stringify([Date.now() - start, cells.map((cell) => cell.index), cut, mistyped]);
  })()`));
  assert.deepEqual([garbledAt, cut, mistyped], [[77777], [], null]);
  assert.ok(ms < 3000, `${ms} ms`);
});
