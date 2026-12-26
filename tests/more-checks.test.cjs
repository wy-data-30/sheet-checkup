// 更多检查（v4.6.0）：规则（checks.js），号码列、币种和百分数，写坏的长编号，乱码，像是填错的格，两行合计，报告。
const {
  test, assert, fs, path, createScriptContext, importCsvFile, switchLanguage, standardizeRowsShown, afterStandardize,
  textOf, htmlText, checkupHtml, checkupClick, isHidden, reportOf, repoFile, cssRule, v410Page
} = require("./helpers.cjs");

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

// ---- After the review ----

const tableOf = (field, values) => `${field},部门,序\n${values.map((value, index) => `"${value}",部${index},${index % 7 + 1}`).join("\n")}\n`;
// One column of a table that goes through the import: its type, its sum, the cards and the findings.
async function readColumn(field, values) {
  const scope = await importCsvFile(tableOf(field, values), "a.csv");
  const read = (expression) => JSON.parse(scope.evaluate(`JSON.stringify(${expression} ?? null)`));
  return {
    scope, read,
    type: read("state.profiles[0].typeKey"),
    sum: Math.round(read("state.numericStats.find((item) => item.field === state.fields[0])?.sum") ?? -1),
    cards: read("buildCheckupCards().map((card) => [card.kind, card.rows, card.detail])").filter(([kind]) => kind !== "outlier"),
    others: read("state.checkupOthers.map((item) => [item.kind, describeFinding(item).title])").filter(([kind]) => kind !== "outliers")
  };
}
const TALK = ["待定", "见合同", "未定", "另议", "面谈", "电询"];

test("v4.6.0 review: US$80 is in dollars: never added to an amount in ¥, and counted among the dollars", async () => {
  const few = await readColumn("金额", [...repeat(20, (index) => `¥${100 + index}`), "US$80", "US$90"]);
  assert.deepEqual([few.type, few.sum], ["numeric", 2190]);
  assert.deepEqual(few.cards, [["conversion", 2, "「金额」大多是 ¥，有 2 格是别的币种，像“US$80”，不能直接相加，没有算进统计"]]);
  assert.deepEqual(few.read('buildBatchPanel("conversion").rows.map((row) => [row.text, row.to])'), [["US$80", ""], ["US$90", ""]]);
  const half = await readColumn("金额", [...repeat(8, (index) => `¥${100 + index}`), ...repeat(8, (index) => `US$${100 + index}`)]);
  assert.deepEqual([half.type, half.others], ["category", [["unitConflict", "「金额」里混着¥和$，没有哪一种占多数"]]]);
  // $ and US$ are one kind: 16 of 20 are ¥ with them, 16 of 18 without.
  const both = await readColumn("金额", [...repeat(15, (index) => `¥${100 + index}`), "$5", "$6", "US$7", "US$8"]);
  assert.equal(both.type, "category");
});

test("v4.6.0 review: a column of 1.2E+12 without a code's name holds quantities, and stays a number", async () => {
  for (const field of ["浓度", "活性", "CFU"]) {
    const { type, cards, others } = await readColumn(field, repeat(30, (index) => `${1 + index % 9}.${index}E+${11 + index % 5}`));
    assert.deepEqual([type, cards, others], ["numeric", [], []], field);
  }
});

test("v4.6.0 review: a few amounts in another currency and a few words do not make the column text or IDs", async () => {
  const main = await readColumn("报价", [...repeat(20, (index) => `¥${100 + index}`), ...repeat(4, (index) => `$${9 + index}`), ...TALK]);
  assert.deepEqual([main.type, main.sum], ["numeric", 2190]);
  assert.deepEqual(main.cards, [["conversion", 10, "「报价」大多是 ¥，有 4 格是别的币种，像“$9”，不能直接相加，没有算进统计；还有 6 格读不成数字，像“待定”"]]);
  const percent = await readColumn("比例", [...repeat(20, (index) => `${30 + index}%`), ...repeat(4, (index) => String(9 + index)), ...TALK]);
  assert.deepEqual([percent.type, percent.cards.length], ["numeric", 1]);
  // Ten and ten, six words: seven in ten are numbers.
  const mixed = await readColumn("报价", [...repeat(10, (index) => `¥${100 + index}`), ...repeat(10, (index) => `$${9 + index}`), ...TALK]);
  assert.deepEqual([mixed.type, mixed.others], ["category", [["unitConflict", "「报价」里混着¥和$，没有哪一种占多数"]]]);
});

test("v4.6.0 review: amounts and codes that end in zeros of their own were not cut short", async () => {
  const digits = (count, seed) => repeat(count, (index) => String((seed * 7 + index * index * 3 + index * seed) % 9 + 1)).join("");
  for (const [field, values, type] of [
    ["Budget (IDR)", repeat(32, (index) => `${digits(13, index)}000`), "numeric"],
    ["拨款", repeat(32, (index) => `${digits(13, index)}000`), "numeric"],
    ["GDP（本币）", repeat(30, (index) => digits(16, index)), "numeric"],
    ["GDP", [...repeat(27, (index) => digits(12, index)), "1.3E+13", "1.4E+13", "2.3E+13"], "numeric"],
    ["金额", [...repeat(32, (index) => digits(5, index)), ...repeat(4, (index) => `${digits(13, index)}000`)], "numeric"],
    ["菌落", repeat(30, (index) => (index % 2 ? digits(12, index) : `${1 + index % 8}.${index % 9}E+12`)), "numeric"],
    ["物料编码", repeat(20, (index) => `${digits(8, index)}00000000`), "id"],
    ["快递单号", [...repeat(12, (index) => digits(14, index)), `${digits(15, 3)}0`], "id"]
  ]) {
    const read = await readColumn(field, values);
    assert.deepEqual([read.type, read.cards.filter(([kind]) => kind === "cutNumber")], [type, []], field);
  }
  // Still told: the digits past the 15th gone in every one.
  for (const [field, values] of [["身份证号", repeat(9, (index) => `${digits(15, index)}000`)], ["银行卡号", repeat(9, (index) => `${digits(15, index)}0`)]]) {
    assert.deepEqual((await readColumn(field, values)).cards.map(([kind, rows]) => [kind, rows]), [["cutNumber", 9]], field);
  }
});

test("v4.6.0 review: a few identity or bank cards typed as numbers among texts are told by their check digit", () => {
  const { call, column } = checkRules();
  const identity = (index) => {
    const body = `11010119900307${100 + index}`;
    const sum = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2].reduce((total, weight, position) => total + weight * Number(body[position]), 0);
    return body + "10X98765432"[sum % 11];
  };
  const people = repeat(30, identity);
  const cut = (text) => `${text.slice(0, 15)}000`;
  assert.deepEqual(call("findCutNumbers", column([...people, cut(people[3])], "身份证号"), "身份证号"), [30]);
  assert.deepEqual(call("findCutNumbers", column(people, "身份证号"), "身份证号"), []);
  // No name that says which check digit, or numbers that keep none.
  assert.deepEqual(call("findCutNumbers", column([...people, cut(people[3])], "会员编号"), "会员编号"), []);
  assert.deepEqual(call("findCutNumbers", column([...repeat(30, (index) => `11010119900307${1000 + index}`), cut(people[3])], "身份证号"), "身份证号"), []);
  const bank = (index) => {
    const body = `622202020000${123456 + index * 37}`;
    for (let check = 0; check < 10; check += 1) {
      const text = body + check;
      const sum = [...text].reverse().reduce((total, char, position) => total + (position % 2 ? [0, 2, 4, 6, 8, 1, 3, 5, 7, 9][char] : Number(char)), 0);
      if (sum % 10 === 0) return text;
    }
    return "";
  };
  const cards = repeat(20, bank);
  const cutCard = (text) => `${text.slice(0, 15)}0000`;
  const found = repeat(20, (index) => call("findCutNumbers", column([...cards, cutCard(cards[index])], "银行卡号"), "银行卡号").length);
  // One in ten keeps the check digit by chance.
  assert.ok(found.filter(Boolean).length >= 15, String(found));
});

test("v4.6.0 review: a garbled text that ends in a no-break space keeps it: 无 is E6 97 A0", async () => {
  const NBSP = String.fromCharCode(0xa0);
  const none = `æ—${NBSP}`;
  const { call } = checkRules();
  assert.equal(call("readGarbled", none), "无");
  const { scope, read, cards } = await readColumn("状态", [...repeat(9, () => "有"), none, `æš‚æ—${NBSP}`, "有 "]);
  // Only the real space at an end is told, taken off and counted.
  assert.deepEqual(cards.map(([kind, rows]) => [kind, rows]), [["lookAlike", 1]]);
  assert.deepEqual(read('buildBatchPanel("lookAlike").rows.map((row) => [row.type, row.count])'), [["trim", 1]]);
  assert.deepEqual(read('buildStandardizeCheck(["状态"])[0].cells.map((cell) => cell.index)'), [11]);
  scope.evaluate('(() => { const rule = buildBatchRule(buildBatchPanel("lookAlike")); const step = computeRuleStep(rule); applyTableStep({ kind: "cells", source: "batch", rule, cells: step.cells }); })()');
  assert.deepEqual(read("[state.rows[9][state.fields[0]], state.rows[11][state.fields[0]], state.garbled.map((cell) => cell.fixed)]"), [none, "有", ["无", "暂无"]]);
});

test("v4.6.0 review: a cell of a total row is not mistyped", async () => {
  const total = repeat(20, (index) => 100 + index).reduce((sum, value) => sum + value, 0);
  for (const csv of [
    `手机,姓名,金额\n${repeat(20, (index) => `${13800000000 + index * 7919},员${index},${100 + index}`).join("\n")}\n1203,合计,${total}\n`,
    `邮箱,金额\n${repeat(20, (index) => `u${index}@x.com,${100 + index}`).join("\n")}\n合计,${total}\n`
  ]) {
    const scope = await importCsvFile(csv, "a.csv");
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify([state.suspectedTotals.length, state.mistyped])")), [1, []]);
  }
});

test("v4.6.0 review: everyday words and signs are not garbled; names with a dot, 日 and 新 still are", () => {
  const { call } = checkRules();
  const garble = (text, encoding) => new TextDecoder(encoding).decode(Buffer.from(text, "utf8"));
  for (const text of ["楠村北路", "鋼板方位", "Café™®", "Olé”»", "Nestlé®°"]) assert.equal(call("readGarbled", text), null, text);
  for (const text of ["日期", "新文", "无", "A栋"]) assert.equal(call("readGarbled", garble(text, "windows-1252")), text, text);
  for (const text of ["买买提·艾力江", "北京", "上海"]) assert.equal(call("readGarbled", garble(text, "gbk")), text, text);
});

test("v4.6.0 review: dates that may well be far off, and addresses written in other ways, are not mistyped", async () => {
  const day = (year, index) => `${year}-0${1 + index % 9}-15`;
  const told = async (field, values) => (await readColumn(field, values)).read("state.mistyped.flatMap((item) => item.cells.map(([text]) => text))");
  const joined = repeat(40, (index) => day(2015 + index % 10, index));
  const born = repeat(40, (index) => day(1990 + index % 13, index));
  assert.deepEqual(await told("合同到期日", [...repeat(20, (index) => day(2025 + index % 3, index)), "2099-12-31", "2040-12-31"]), []);
  assert.deepEqual(await told("入职日期", [...joined, "1996-03-01"]), []);
  assert.deepEqual(await told("入职日期", [...joined, "2062-03-01"]), ["2062-03-01"]);
  assert.deepEqual(await told("入职日期", [...joined, "1900-01-01"]), ["1900-01-01"]);
  assert.deepEqual(await told("生日", [...born, "1935-03-01", "1945-02-01"]), []);
  assert.deepEqual(await told("生日", [...born, "1900-01-01"]), ["1900-01-01"]);
  // A cell with @ in a date column does not turn the check of dates off.
  assert.deepEqual(await told("日期", [...repeat(20, (index) => day(2024, index)), "2062-01-01", "a@b.com"]), ["2062-01-01"]);
  const mails = repeat(20, (index) => `u${index}@x.com`);
  assert.deepEqual(await told("邮箱", [...mails, "a@x.com;b@x.com", "Tom <tom@x.com>", "info@例子.中国"]), []);
  assert.deepEqual(await told("邮箱", [...mails, "a@x,com", "b@x"]), ["a@x,com", "b@x"]);
});

test("v4.6.0 review: the reasons: (500%) has its %, a column may lack both, three currencies in English", async () => {
  const minus = await readColumn("比例", [...repeat(20, (index) => `${30 + index}%`), "(500%)"]);
  assert.deepEqual([minus.type, minus.cards], ["numeric", []]);
  const amounts = await readColumn("金额", [...repeat(20, (index) => `¥${100 + index}`), "$30", "9%", "待查"]);
  assert.deepEqual([amounts.sum, amounts.cards], [2190, [["conversion", 3, "「金额」大多是 ¥，有 1 格是别的币种，像“$30”，不能直接相加，没有算进统计；还有 1 格带了 %，像“9%”；还有 1 格读不成数字，像“待查”"]]]);
  const rates = await readColumn("比例", [...repeat(20, (index) => `$${30 + index}%`), "¥5%", "9"]);
  assert.deepEqual(rates.read('buildBatchPanel("conversion").rows.map((row) => [row.text, row.to])'), [["¥5%", ""], ["9", "9%"]]);
  switchLanguage(rates.scope, "en");
  assert.match(rates.read("buildCheckupCards()[0].detail"), /in another currency, like “¥5%”, so statistics leave it out; 1 more cell has no %, like “9”$/);
  const three = await readColumn("金额", ["¥", "$", "€"].flatMap((sign) => repeat(4, (index) => `${sign}${100 + index}`)));
  assert.equal(three.others[0][1], "「金额」里混着¥、$和€，没有哪一种占多数");
  switchLanguage(three.scope, "en");
  assert.equal(three.read("describeFinding(state.checkupOthers[0]).title"), "“金额” mixes ¥, $ and €, with no main one");
});

test("v4.6.0 review: full-width amounts with a sign stay in 统一写法; a step is 乱码's only when all its texts are garbled", async () => {
  const { read } = await readColumn("金额", [...repeat(12, (index) => `¥${100 + index}`), "１０元", "$30"]);
  assert.deepEqual(read('buildStandardizeCheck(["金额"])[0].cells'), []);
  const card = (...pairs) => read(`describeRuleCard({ v: 1, kind: "list", rules: ${JSON.stringify(pairs.map(([text, to]) => ({ v: 1, kind: "mapValues", field: "金额", pairs: [[text, to]] })))} })`);
  assert.equal(card(["åŒ—äº¬", "北京"], ["鍖椾含", "北京"]), "garbled");
  assert.equal(card(["åŒ—äº¬", "北京"], ["待定", ""]), "conversion");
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

// ---- The 60 tables ----

const CHECK_CASES = readCheckFixture("check-cases.json");
const cardsOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(buildCheckupCards().map((card) => ({ kind: card.kind, rows: card.rows, detail: card.detail })))"));
const othersOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify((state.checkupOthers || []).map((finding) => ({ kind: finding.kind, ...describeFinding(finding) })))"));
const typesOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => [profile.field, profile.typeKey]))"));

test("v4.6.0 cases: 60 small tables, 29 with something to tell and 31 without: the types, the cards and the findings, in both languages", async () => {
  assert.deepEqual(["flag", "quiet"].map((group) => CHECK_CASES.filter((item) => item.group === group).length), [29, 31]);
  for (const item of CHECK_CASES) {
    const scope = await importCsvFile(item.csv, "a.csv");
    assert.deepEqual(typesOf(scope), item.fields, item.name);
    assert.deepEqual({ cards: cardsOf(scope), others: othersOf(scope) }, item.zh, item.name);
    switchLanguage(scope, "en");
    assert.deepEqual({ cards: cardsOf(scope), others: othersOf(scope) }, item.en, `${item.name}, in English`);
  }
});

// ---- Codes ----

test("v4.6.0 codes: phones and postcodes have no sum and no average; the user's type stays, and all detected types brings the new one back", async () => {
  const table = `手机,邮政编码,金额\n${repeat(15, (index) => `${13800000000 + index * 7919},${100000 + (index % 5)},${index + 1}`).join("\n")}`;
  const scope = await importCsvFile(table, "a.csv");
  const summed = () => JSON.parse(scope.evaluate("JSON.stringify(state.numericStats.map((item) => item.field))"));
  assert.deepEqual([typesOf(scope), summed()], [[["手机", "id"], ["邮政编码", "category"], ["金额", "numeric"]], ["金额"]]);
  // Postcodes repeat: nothing is said about it.
  assert.deepEqual([cardsOf(scope), othersOf(scope)], [[], []]);
  scope.evaluate('changeFieldType("手机", "numeric")');
  assert.deepEqual(summed(), ["手机", "金额"]);
  // A changed cell does not take the user's type away.
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 0, field: "手机", value: "13900000000" }] })');
  assert.deepEqual(summed(), ["手机", "金额"]);
  scope.evaluate("restoreAutomaticFieldTypes()");
  assert.deepEqual([typesOf(scope)[0], summed()], [["手机", "id"], ["金额"]]);
});

test("v4.6.0 codes: what a column would be with some spellings blank is what it is once they are", async () => {
  const phones = repeat(9, (index) => String(13800000000 + index * 7919));
  const amounts = repeat(13, (index) => `${index % 2 ? "$" : "¥"}${100 + index}`);
  for (const [field, values, blank] of [
    ["手机", [...phones, "-"], "id"], ["手机", [...phones, "-", "-"], "id"], ["邮政编码", [...repeat(5, (index) => String(100000 + index)), "-", "-"], "category"],
    ["金额", [...amounts, "-", "无", "/", "暂无"], "category"], ["金额", [...repeat(9, (index) => String(index)), "-"], "numeric"]
  ]) {
    const scope = await importCsvFile(`${field},序\n${values.map((value, index) => `${value},${index}`).join("\n")}`, "a.csv");
    const keys = [...new Set(values.filter((value) => /^[-无/暂]/.test(value)))];
    scope.context.__keys = keys;
    const guess = JSON.parse(scope.evaluate(`JSON.stringify(readFieldWithBlanks("${field}", __keys))`));
    const cells = values.flatMap((value, index) => (keys.includes(value) ? [{ index, field, value: "" }] : []));
    scope.evaluate(`applyTableStep(${JSON.stringify({ kind: "cells", cells })})`);
    const now = JSON.parse(scope.evaluate(`JSON.stringify(getFieldProfile("${field}"))`));
    assert.deepEqual([guess.typeKey, guess.inferredTypeKey, guess.missingCount, guess.conversionFailureCount], [now.typeKey, now.inferredTypeKey, now.missingCount, now.conversionFailureCount], `${field} ${values.length}`);
    assert.equal(now.typeKey, blank, `${field} ${values.length}`);
  }
});

// ---- Two currencies, and percents with and without % ----

// buildNumberStrategy() and toNumberWithStrategy() of v4.5.0, word for word.
const OLD_STRATEGY = `
function oldStrategy(values) {
  const units = new Map();
  let allowMagnitude = false;
  let fullwidth = false;
  values.forEach((value) => {
    if (typeof value !== "string") return;
    const raw = value.trim();
    const text = toHalfwidthNumberText(raw);
    const match = matchNumberWithUnit(text);
    if (text !== raw && (match || toPlainNumber(text) !== null)) fullwidth = true;
    if (!match) return;
    if (match.unit) units.set(match.unit, (units.get(match.unit) || 0) + 1);
    if (match.magnitude) allowMagnitude = true;
  });
  return {
    unit: units.size === 1 ? [...units.keys()][0] : "",
    unitConflict: units.size > 1,
    units: Object.fromEntries(units),
    allowMagnitude,
    fullwidth
  };
}
function oldParser(strategy) {
  if (!(strategy.unit || strategy.allowMagnitude || strategy.fullwidth)) return toPlainNumber;
  return (value) => {
    if (isMissing(value)) return null;
    const raw = String(value).trim();
    const text = strategy.fullwidth ? toHalfwidthNumberText(raw) : raw;
    const plain = toPlainNumber(text);
    if (plain !== null) return plain;
    const match = matchNumberWithUnit(text);
    if (!match || (match.unit && match.unit !== strategy.unit) || (match.magnitude && !strategy.allowMagnitude)) return null;
    if (!match.magnitude) return toPlainNumber(match.numberText);
    return shiftDecimalNumber(match.numberText, match.magnitude === "万" ? 4 : 8);
  };
}`;

test("v4.6.0 scale: 60,000 random columns: with one currency and one way of writing percents the strategy is v4.5.0's byte for byte, and so is every number", () => {
  const { scope } = checkRules();
  scope.evaluate(OLD_STRATEGY);
  const counts = JSON.parse(scope.evaluate(`JSON.stringify((() => {
    let seed = 20261226;
    const next = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * n); };
    const pick = (list) => list[next(list.length)];
    const number = () => pick([String(next(100)), String(next(100000)), (next(10000) / 100).toFixed(2), "0." + next(100), "1," + String(100 + next(900)), "-" + next(50), "1", "0"]);
    const kinds = [
      () => number(), () => "¥" + number(), () => "￥" + number(), () => number() + "元", () => "RMB " + number(), () => "$" + number(), () => number() + " USD", () => "€" + number(),
      () => number() + "%", () => "0." + next(100), () => number() + "万", () => number() + "kg", () => number() + " km", () => "１２" + next(9), () => "$(" + next(90) + ")", () => next(9) + "％",
      () => pick(["", " ", "N/A", "-", "待定", "abc", "约300", "2026-01-0" + (1 + next(9)), "100 USD EUR", "JPY 300"]), () => next(1000)
    ];
    const seen = { same: 0, mixed: 0, cells: 0 };
    for (let run = 0; run < 60000; run += 1) {
      const chosen = Array.from({ length: 1 + next(4) }, () => pick(kinds));
      const values = Array.from({ length: 1 + next(12) }, () => (next(4) ? chosen[0] : pick(chosen))());
      const now = buildNumberStrategy(values);
      const old = oldStrategy(values);
      // Told here in another way: the signs and units of the cells that are numbers, and % beside a number over 1.
      const texts = values.filter((value) => typeof value === "string").map((value) => toHalfwidthNumberText(value.trim()));
      const money = new Set(texts.flatMap((text) => {
        if (toPlainNumber(text) !== null) return /[¥￥]/.test(text) ? ["cny"] : /\\$/.test(text) ? ["usd"] : /€/.test(text) ? ["eur"] : [];
        const unit = matchNumberWithUnit(text)?.unit;
        return unit === "元" || unit === "CNY" ? ["cny"] : unit === "USD" ? ["usd"] : unit === "JPY" ? ["jpy"] : [];
      }));
      const percents = texts.some((text) => /%$/.test(text) && toPlainNumber(text) !== null) && values.some((value) => { const text = toHalfwidthNumberText(String(value).trim()); return !/%$/.test(text) && Math.abs(toPlainNumber(text) || 0) > 1; });
      const isMixed = money.size > 1 || percents;
      if (isMixed !== ("currency" in now)) throw new Error("told apart: " + JSON.stringify([values, now]));
      if (isMixed) { seen.mixed += 1; continue; }
      seen.same += 1;
      if (JSON.stringify(now) !== JSON.stringify(old)) throw new Error(JSON.stringify([values, now, old]));
      const read = getNumberParser(now);
      const readOld = oldParser(old);
      values.forEach((value) => {
        seen.cells += 1;
        if (!Object.is(read(value), readOld(value))) throw new Error(JSON.stringify([values, value]));
      });
    }
    return seen;
  })())`));
  assert.equal(counts.same + counts.mixed, 60000);
  assert.ok(counts.same > 20000 && counts.mixed > 5000 && counts.cells > 100000, JSON.stringify(counts));
});

// Everything calculated, but for what only the page made: the time, the table's version and the step list.
const analysisOf = (scope) => JSON.parse(scope.evaluate(`JSON.stringify({
  profiles: state.profiles, numericStats: state.numericStats, categoryStats: state.categoryStats, summary: { ...state.checkupSummary, kindsOfRow: [...state.checkupSummary.kindsOfRow.entries()].map(([index, kinds]) => [index, String(kinds)]) },
  cards: buildCheckupCards(), others: state.checkupOthers, categories: state.problemCategories, looking: state.numericLooking, ids: state.idDuplicates, writings: state.lookAlikes
})`));
const amountTable = (amounts) => `名称,金额\n${amounts.map((amount, index) => `n${index % 4},"${amount}"`).join("\n")}`;

test("v4.6.0 scale: a mix that an edit makes, and one it takes away, leave what an import of that table gives; undone, the first table", async () => {
  const yen = repeat(10, (index) => `¥${100 + index}`);
  const plans = [
    [yen, 3, "$30"], [repeat(10, (index) => `${10 + index}%`), 4, "9"], [["$30", ...yen], 0, "¥30"], [["$1", "$2", "¥3", "¥4", "¥5"], 1, "¥2"]
  ];
  for (const [amounts, index, value] of plans) {
    const scope = await importCsvFile(amountTable(amounts), "a.csv");
    const first = analysisOf(scope);
    scope.evaluate(`applyTableStep(${JSON.stringify({ kind: "cells", cells: [{ index, field: "金额", value }] })})`);
    const changed = amounts.map((amount, at) => (at === index ? value : amount));
    assert.deepEqual(analysisOf(scope), analysisOf(await importCsvFile(amountTable(changed), "a.csv")), value);
    assert.notDeepEqual(analysisOf(scope).numericStats, first.numericStats, value);
    scope.evaluate("undoTableStep()");
    assert.deepEqual(analysisOf(scope), first, `${value} undone`);
  }
});

test("v4.6.0 scale: 统一写法 leaves every cell with a sign, so nothing in another currency is added up afterwards", async () => {
  const sum = (scope) => scope.evaluate('state.numericStats.find((item) => item.field === "金额")?.sum ?? null');
  for (const [amounts, before] of [
    [[...repeat(10, () => "¥1,000"), "$30"], 10000], [[...repeat(10, () => "1000元"), "30 USD"], 10000], [[...repeat(8, () => "￥１０"), "$30", "５"], 85]
  ]) {
    const scope = await importCsvFile(amountTable(amounts), "a.csv");
    assert.equal(sum(scope), before);
    scope.evaluate("openDataStandardize()");
    const row = standardizeRowsShown(scope).find((item) => item[1] === "金额");
    assert.match(row[4], /货币符号不一致/);
    const read = JSON.parse(afterStandardize(scope, 'JSON.stringify([state.numericStats.find((item) => item.field === "金额")?.sum ?? null, state.rows.map((item) => item.金额)])'));
    assert.equal(read[0], before);
    amounts.forEach((amount, index) => { if (/[¥￥$元U]/.test(amount)) assert.equal(read[1][index], amount); });
  }
});

test("v4.6.0 scale: 一起改 suggests 9% for 9 and nothing for $30; nothing is ticked, and a word is suggested as before", async () => {
  const rowsOf = (scope) => JSON.parse(scope.evaluate("JSON.stringify(buildBatchConversionRows([], null).map((row) => [row.text, row.to, row.checked]))"));
  const table = (values) => `名称,数\n${values.map((value, index) => `n${index % 4},"${value}"`).join("\n")}`;
  const percents = await importCsvFile(table([...repeat(12, (index) => `${10 + index}%`), "9", "约 8"]), "a.csv");
  assert.deepEqual(rowsOf(percents), [["9", "9%", false], ["约 8", "8", false]]);
  const yen = await importCsvFile(table([...repeat(12, (index) => `¥${10 + index}`), "$30", "20 USD", "约 8"]), "a.csv");
  assert.deepEqual(rowsOf(yen), [["$30", "", false], ["20 USD", "", false], ["约 8", "8", false]]);
  const plain = await importCsvFile(table([...repeat(12, (index) => String(10 + index)), "9%"]), "a.csv");
  assert.deepEqual(rowsOf(plain), [["9%", "", false]]);
});

test("v4.6.0 scale: the card counts another currency and words apart; a column with no main one read as numbers by hand says so", async () => {
  const mixed = [...repeat(12, (index) => `¥${100 + index}`), "$35", "待定", "$36"];
  const scope = await importCsvFile(amountTable(mixed), "a.csv");
  assert.deepEqual(cardsOf(scope).map((card) => card.detail), ["「金额」大多是 ¥，有 2 格是别的币种，像“$35”，不能直接相加，没有算进统计；还有 1 格读不成数字，像“待定”"]);
  // An amount in kilograms is no amount in another currency.
  const weight = await importCsvFile(amountTable([...repeat(12, (index) => `¥${100 + index}`), "$35", "5kg", "3 km"]), "a.csv");
  assert.match(cardsOf(weight)[0].detail, /有 1 格是别的币种，像“\$35”.*还有 2 格读不成数字，像“5kg”$/);
  const even = await importCsvFile(amountTable(["¥1", "$2", "¥3", "$4", "¥5", "$6"]), "a.csv");
  assert.deepEqual([cardsOf(even), othersOf(even).map((item) => item.kind)], [[], ["unitConflict"]]);
  even.evaluate('changeFieldType("金额", "numeric")');
  assert.deepEqual([cardsOf(even)[0].detail, othersOf(even)], ["「金额」里¥和$都有，没有哪一种占多数，这 6 格不能直接相加，没有算进统计", []]);
  switchLanguage(even, "en");
  assert.equal(cardsOf(even)[0].detail, "“金额” has both ¥ and $, with no main one, so statistics leave these 6 cells out");
  // Six plain numbers beside them: mostly numbers, but that is not said a second time.
  const some = await importCsvFile(amountTable(["¥1", "$2", "¥3", "$4", "5", "6", "7", "8", "9", "10"]), "a.csv");
  assert.deepEqual([typesOf(some)[1], othersOf(some).map((item) => item.kind)], [["金额", "category"], ["unitConflict"]]);
  // 0.5 and 1 without % may be 50% and 100%: read, and not told.
  const share = await importCsvFile(amountTable([...repeat(12, () => "10%"), "9", "0.5", "1"]), "a.csv");
  assert.match(cardsOf(share).find((card) => card.kind === "conversion").detail, /有 1 格没带，像“9”/);
  assert.equal(share.evaluate("Math.round(state.numericStats[0].sum * 100)"), 270);
  // The finding is written again in the other language, the words of % too.
  const percents = await importCsvFile(amountTable(["10%", "20", "30%", "40", "50%", "60"]), "a.csv");
  assert.equal(othersOf(percents)[0].title, "「金额」里混着带 % 的和不带 % 的，没有哪一种占多数");
  switchLanguage(percents, "en");
  assert.equal(othersOf(percents)[0].title, "“金额” mixes cells with % and cells without %, with no main one");
});

// ---- Long numbers cut short ----

const PARCELS = repeat(12, (index) => `77310${20567670431000 + index * 7919}`);
// Rows 2-13 whole numbers, two of them cut short (rows 5 and 9), then one cut short in another column too.
function parcelTable({ cards = false } = {}) {
  const numbers = PARCELS.map((value, index) => (index === 3 || index === 7 ? "7.73108E+18" : value));
  return `快递单号,城市,数量${cards ? ",银行卡号" : ""}\n${numbers.map((value, index) => `${value},${index % 2 ? "北京" : "上海"},${index + 1}${cards ? `,${index === 5 ? "6.22202E+18" : `62220${21234567890123 + index}`}` : ""}`).join("\n")}`;
}
const cutState = (scope) => JSON.parse(scope.evaluate(`JSON.stringify({ cut: state.cutNumbers, rows: state.checkupSummary.rowCount, kinds: state.checkupSummary.kinds.map((item) => item.kind),
  bar: state.checkupSummary.segments.reduce((sum, item) => sum + item.rows, 0), total: state.checkupSummary.total })`));

test("v4.6.0 cut numbers: the card has its places and 不用改, nothing to change together; one place, several columns, both languages", async () => {
  const scope = await importCsvFile(parcelTable(), "a.csv");
  const buttons = () => [...checkupHtml(scope, "checkupCards").matchAll(/<button class="([^"]+)" type="button" data-checkup-action="(\w+)" data-checkup-kind="(\w+)" aria-label="([^"]+)">([^<]+)<\/button>/g)].map((match) => match.slice(1));
  assert.deepEqual(cutState(scope), { cut: [{ field: "快递单号", indexes: [3, 7] }], rows: 2, kinds: ["cutNumber"], bar: 12, total: 12 });
  assert.deepEqual(buttons(), [["checkup-action", "view", "cutNumber", "逐个改：写坏的长编号", "逐个改"], ["checkup-open-data checkup-keep", "keep", "cutNumber", "不用改：写坏的长编号", "不用改"]]);
  assert.equal(htmlText(scope, "checkupCards"), "写坏的长编号 2 行 5 7.73108E+18 9 7.73108E+18 「快递单号」有 2 格被表格软件改短了，后面的数字已经丢了，这里补不回来，要回原来的地方重新导出 逐个改 不用改");
  assert.doesNotMatch(checkupHtml(scope, "checkupCards"), /checkup-tag/, "the statistics do not change");
  switchLanguage(scope, "en");
  assert.equal(htmlText(scope, "checkupCards"), "Long numbers cut short 2 rows 5 7.73108E+18 9 7.73108E+18 2 cells in “快递单号” were shortened by a spreadsheet program; the last digits are gone and must come from the source again Fix each Keep as is");
  switchLanguage(scope, "zh");
  // One of them typed right: one place left, and undone it is back.
  scope.evaluate(`applyTableStep({ kind: "cells", cells: [{ index: 3, field: "快递单号", value: "${PARCELS[3]}" }] })`);
  assert.deepEqual([buttons()[0][4], cutState(scope).cut], ["去改这一格", [{ field: "快递单号", indexes: [7] }]]);
  scope.evaluate("undoTableStep()");
  assert.deepEqual(cutState(scope).cut, [{ field: "快递单号", indexes: [3, 7] }]);
  // A column not checked has none; a removed column is on no card.
  scope.evaluate('changeFieldType("快递单号", "ignore")');
  assert.deepEqual([cutState(scope).cut, cutState(scope).kinds], [[], []]);
  scope.evaluate("restoreAutomaticFieldTypes()");
  scope.evaluate('applyTableStep({ kind: "dropField", field: "快递单号" })');
  assert.deepEqual(cutState(scope).kinds, []);
  // Two columns: the one with the most cells first.
  const two = await importCsvFile(parcelTable({ cards: true }), "a.csv");
  assert.match(htmlText(two, "checkupCards"), /「快递单号」有 2 格被.*重新导出；「银行卡号」还有 1 格/);
  switchLanguage(two, "en");
  assert.match(htmlText(two, "checkupCards"), /source again; 1 more in “银行卡号”/);
});

test("v4.6.0 cut numbers: 不用改 cell by cell and all at once, 重新提醒, and the kept cell changed", async () => {
  const scope = await importCsvFile(parcelTable(), "a.csv");
  assert.equal(scope.evaluate('keepPlaces("cutNumber", [{ index: 3, field: "快递单号" }]).length'), 1);
  assert.deepEqual([cutState(scope).rows, scope.evaluate('countKeptPlaces("cutNumber")')], [1, 1]);
  assert.equal(htmlText(scope, "checkupHandled"), "不用改：写坏的长编号 1 处 表里还是原样，不再提醒 重新提醒");
  checkupClick(scope, { checkupAction: "keep", checkupKind: "cutNumber" });
  assert.deepEqual([cutState(scope).rows, cutState(scope).bar, textOf(scope, "checkupToastText")], [0, 12, "写坏的长编号 1 处不再提醒，表里还是原样"]);
  // No duplicate ID comes back for the two: the digits are lost all the same.
  assert.deepEqual(othersOf(scope), []);
  // Another content is asked about again only when it is cut short too.
  scope.evaluate('applyTableStep({ kind: "cells", cells: [{ index: 3, field: "快递单号", value: "7.73109E+18" }] })');
  assert.equal(cutState(scope).rows, 1);
  scope.evaluate("undoTableStep()");
  assert.equal(cutState(scope).rows, 0);
  assert.equal(scope.evaluate('remindPlaces("cutNumber")'), true);
  assert.deepEqual([cutState(scope).rows, isHidden(scope, "checkupHandledSection")], [2, true]);
  assert.equal(scope.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true);
});

test("v4.6.0 cut numbers: the jump bar, its category after the numbers not recognized, only the rows with problems, and their export", async () => {
  // A word among the numbers, so the category before it is there as well.
  const scope = await importCsvFile(parcelTable().replace(",5\n", ",待定\n"), "a.csv");
  const kinds = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories.map((item) => [item.kind, item.field, item.count, formatProblemCategoryLabel(item)]))"));
  assert.deepEqual(kinds, [["conversion", "数量", 1, "认不出的数字或日期 · 数量（1 个值）"], ["cutNumber", "快递单号", 2, "写坏的长编号 · 快递单号（2 个值）"]]);
  checkupClick(scope, { checkupAction: "view", checkupKind: "cutNumber" });
  const jump = () => JSON.parse(scope.evaluate("JSON.stringify([state.dataJump.cardKind, state.dataJump.items.map(({ index, field }) => [index, field])])"));
  assert.deepEqual(jump(), ["cutNumber", [[3, "快递单号"], [7, "快递单号"]]]);
  assert.equal(textOf(scope, "dataJumpNote"), "后面的数字丢了");
  // Chosen in the select, without the card, it points at the same cells.
  scope.evaluate('openDataJump({ category: { kind: "cutNumber", field: "快递单号" } })');
  assert.deepEqual(jump(), [null, [[3, "快递单号"], [7, "快递单号"]]]);
  const file = () => JSON.parse(scope.evaluate(`JSON.stringify((() => { const list = listDataJumpExport(state.dataJump); return [buildProblemRowsFileName(list.category, new Date(2026, 11, 26)), buildProblemRowsCsvContent(list, listCleanedFields())]; })())`));
  const [name, content] = file();
  assert.equal(name, "a_问题行_长编号写坏_快递单号_20261226.csv");
  assert.deepEqual(content.trim().split("\r\n").slice(1), ["5,后面的数字丢了,7.73108E+18,北京,4", "9,后面的数字丢了,7.73108E+18,北京,8"]);
  switchLanguage(scope, "en");
  assert.deepEqual([file()[0], textOf(scope, "dataJumpNote")], ["a_problem-rows_cut-numbers_快递单号_20261226.csv", "Last digits lost"]);
  switchLanguage(scope, "zh");
  scope.evaluate("closeDataJump(); toggleDataView()");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(listProblemDataRows())")), [3, 4, 7]);
  assert.match(scope.elements.get("dataTable").innerHTML, /is-view-cell is-view-cutNumber">7\.73108E\+18</);
  // The color is the card's everywhere.
  const css = repoFile("style.css").replace(/\r\n/g, "\n");
  assert.match(css, /\.checkup-segment\[data-kind="cutNumber"\],\n\.checkup-card\[data-kind="cutNumber"\] \.checkup-card-icon \{ background: #6e7400; \}/);
  assert.match(cssRule(css, '.sidebar-dot[data-kind="cutNumber"]'), /background: #6e7400;/);
  assert.match(css, /\n\.data-table \.is-view-cutNumber \{ --data-tint: #f1f1e6; --data-ink: #5f6400; \}/);
});

test("v4.6.0 cut numbers: a deleted row and a kept total row are in no figure, and a total's label is no duplicate ID", async () => {
  const table = `${parcelTable()}\n合计,,78\n合计,,78`;
  const scope = await importCsvFile(table, "a.csv");
  assert.deepEqual(othersOf(scope).map((item) => item.kind).filter((kind) => kind === "idDuplicate"), []);
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [3] })');
  assert.deepEqual([cutState(scope).cut[0].indexes, cutState(scope).rows > 0, cutState(scope).bar === cutState(scope).total], [[7], true, true]);
  assert.equal(scope.evaluate('listProblemRows({ kind: "cutNumber", field: "快递单号" }).count'), 1);
  scope.evaluate("undoTableStep(); __keepTotals()");
  assert.deepEqual([cutState(scope).cut[0].indexes, cutState(scope).bar === cutState(scope).total], [[3, 7], true]);
  assert.deepEqual(othersOf(scope).map((item) => item.kind).filter((kind) => kind === "idDuplicate"), []);
});

// ---- Two total rows whose numbers do not add up ----

test("v4.6.0 totals: two rows with the same label that do not add up are told everywhere the labelled rows are; a header repeated in the table is not one", async () => {
  const people = (label, second) => ["姓名,部门,月薪", "张三,销售,100", "李四,客服,200", `${label},,555`, "王五,销售,300", "赵六,客服,400", second].join("\n");
  const told = async (table) => {
    const scope = await importCsvFile(table, "a.csv");
    return [scope, JSON.parse(scope.evaluate("JSON.stringify([listUnmatchedTotalRows(), listCountedTotalRows().map((item) => [item.index, item.label, item.suspected]), state.suspectedTotalLabelCount])"))];
  };
  const [scope, both] = await told(people("合计", "合计,,888"));
  assert.deepEqual(both, [[2, 5], [[2, "合计", false], [5, "合计", false]], 2]);
  assert.deepEqual(othersOf(scope).find((item) => item.kind === "labelMismatch"), { kind: "labelMismatch", title: "第 4、7 行写着合计或小计", note: "数字和上面的行对不上，按普通数据算" });
  assert.match(reportOf(scope).html, /第 4、7 行/);
  // Deleted, one is left: one labelled row that does not add up, as before v4.6.0.
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [5] })');
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(listUnmatchedTotalRows())")), [2]);
  // The words are over the numbers, the other text cells are filled, or the label comes after the numbers.
  for (const table of [
    ["姓名,小计,月薪", "张三,1,100", "姓名,小计,月薪", "李四,2,200", "王五,3,300", "姓名,小计,月薪", "赵六,4,400", "周七,5,500", "吴八,6,600", "郑九,7,700", "冯十,8,800", "陈一,9,900"].join("\n"),
    people("合计", "合计,销售,888").replace("合计,,555", "合计,客服,555"),
    ["月薪,姓名", "100,张三", "200,李四", "555,合计", "300,王五", "400,赵六", "888,合计"].join("\n")
  ]) assert.deepEqual((await told(table))[1][0], [], table);
});

// ---- Garbled text, and cells that may be mistyped ----

const evaluated = (scope, code) => JSON.parse(scope.evaluate(`JSON.stringify(${code})`));
const BEIJING = "åŒ—äº¬";
const SHANGHAI = "ä¸Šæµ·";
const findingPosition = (scope, kind) => evaluated(scope, "state.checkupOthers.map((item) => item.kind)").indexOf(kind);
const findingClick = (scope, dataset) => scope.evaluate(`handleCheckupFindingClick({ target: { closest: () => ({ dataset: ${JSON.stringify(dataset)} }) } })`);
const jumpCells = (scope) => evaluated(scope, "state.dataJump.items.map(({ index, field }) => [index, field])");
// 14 rows: 城市 with 北京 garbled twice, 上海 once and one cell whose characters are lost; 店名 with one more.
function cityTable(extra = []) {
  const cities = { 2: BEIJING, 5: SHANGHAI, 6: "锟斤拷", 9: BEIJING };
  return ["名称,城市,店名,数量", ...repeat(14, (index) => `甲${index},${cities[index] || (index % 2 ? "广州" : "深圳")},${index === 9 ? "CafÃ© Roma" : `店${index}`},${index + 1}`), ...extra].join("\n");
}

test("v4.6.0 garbled: told first, with a button to its cells and one to its panel; the bar, the select and the file have its words, in both languages", async () => {
  const scope = await importCsvFile(cityTable(), "a.csv");
  assert.deepEqual(othersOf(scope)[0], { kind: "garbled", title: "2 列里有 5 格乱码", note: `「${BEIJING}」能还原成「北京」，另外 1 格还原不了` });
  assert.equal(scope.evaluate("state.checkupSummary.rowCount"), 0);
  const line = () => checkupHtml(scope, "checkupOthersList").match(/^<div class="checkup-finding is-pair" data-checkup-finding="0">.*?<\/div>/)[0];
  assert.deepEqual([...line().matchAll(/<button type="button" class="finding-go" (data-[a-z-]+)="0" aria-label="([^"]*)">([^<]*)</g)].map((match) => match.slice(1)), [
    ["data-checkup-finding", "去核对：2 列里有 5 格乱码", "去核对"], ["data-finding-restore", "还原：2 列里有 5 格乱码", "还原…"]
  ]);
  findingClick(scope, { checkupFinding: "0" });
  assert.deepEqual(jumpCells(scope), [[2, "城市"], [5, "城市"], [6, "城市"], [9, "城市"], [9, "店名"]]);
  assert.deepEqual([textOf(scope, "dataJumpKind"), textOf(scope, "dataJumpNote")], ["乱码", "乱码"]);
  const file = () => evaluated(scope, "(() => { const list = listDataJumpExport(state.dataJump); return [buildProblemRowsFileName(list.category, new Date(2026, 11, 26)), buildProblemRowsCsvContent(list, listCleanedFields())]; })()");
  assert.equal(file()[0], "a_问题行_乱码_20261226.csv");
  assert.match(file()[1], /\r\n11,「城市」乱码；「店名」乱码,甲9,/);
  scope.evaluate('openDataJump({ category: { kind: "garbled", field: "城市" } })');
  assert.deepEqual([jumpCells(scope).length, textOf(scope, "dataJumpNote"), file()[0]], [4, "乱码", "a_问题行_乱码_城市_20261226.csv"]);
  assert.deepEqual(evaluated(scope, 'state.problemCategories.filter((item) => item.kind === "garbled").map(formatProblemCategoryLabel)'), ["乱码 · 城市（4 个值）", "乱码 · 店名（1 个值）"]);
  switchLanguage(scope, "en");
  assert.deepEqual([othersOf(scope)[0].title, othersOf(scope)[0].note], ["5 garbled cells in 2 columns", `“${BEIJING}” was “北京”; 1 cannot be restored`]);
  assert.match(line(), />Check<.*>Restore…</);
  assert.deepEqual([textOf(scope, "dataJumpNote"), file()[0]], ["Garbled", "a_problem-rows_garbled_城市_20261226.csv"]);
  // A category with nothing left: its name stays on the bar.
  const one = await importCsvFile(`名称,城市\n甲,北京\n乙,${BEIJING}\n丙,上海`, "a.csv");
  one.evaluate('openDataJump({ category: { kind: "garbled", field: "城市" } }); applyTableStep({ kind: "cells", source: "typed", cells: [{ index: 1, field: "城市", value: "北京" }] })');
  assert.deepEqual([jumpCells(one), textOf(one, "dataJumpKind")], [[], "乱码"]);
  // Nothing to restore: one button, to the cells.
  const lost = await importCsvFile("名称,城市\n甲,北京\n乙,锟斤拷\n丙,上海", "a.csv");
  assert.deepEqual(othersOf(lost)[0], { kind: "garbled", title: "「城市」有 1 格乱码", note: "原来的字已经丢了，要回原来的地方核对" });
  assert.match(checkupHtml(lost, "checkupOthersList"), /^<button type="button" class="checkup-finding" data-checkup-finding="0">.*?去核对<\/span><\/button>/);
  assert.doesNotMatch(checkupHtml(lost, "checkupOthersList"), /data-finding-restore/);
  // A column that is not checked, or removed, says nothing.
  scope.evaluate('changeFieldType("城市", "ignore")');
  assert.equal(othersOf(scope)[0].title, "1 garbled cell in “店名”");
  scope.evaluate('applyTableStep({ kind: "dropField", field: "店名" })');
  assert.equal(findingPosition(scope, "garbled"), -1);
});

test("v4.6.0 restore: a row for each garbled text, ticked, and a line on what is lost; one step that can be undone and is in the list; then the finding is gone", async () => {
  const page = await v410Page({ text: cityTable() });
  const open = () => findingClick(page, { findingRestore: "0" });
  open();
  const rows = () => [...page.elements.get("dataBatchTable").innerHTML.matchAll(/data-batch-check="\d+"( checked)?[^>]*><\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><td class="data-batch-count">(\d+)<\/td><td><input type="text"[^>]* value="([^"]*)"/g)].map((match) => [Boolean(match[1]), ...match.slice(2)]);
  assert.deepEqual([textOf(page, "dataBatchTitle"), htmlText(page, "dataBatchNotes")], ["还原乱码", ""]);
  assert.deepEqual(rows(), [[true, "城市", BEIJING, "2", "北京"], [true, "城市", SHANGHAI, "1", "上海"], [true, "店名", "CafÃ© Roma", "1", "Café Roma"]]);
  const foot = () => page.elements.get("dataBatchTable").innerHTML.match(/<tfoot><tr><td colspan="6">(.*?)<\/td>/)?.[1];
  assert.equal(foot(), "另外 1 格还原不了，原来的字已经丢了。");
  assert.equal(textOf(page, "dataBatchSummary"), "将改 4 格，算一步，可以撤销。");
  switchLanguage(page, "en");
  assert.deepEqual([textOf(page, "dataBatchTitle"), foot()], ["Restore garbled text", "1 more cell cannot be restored; its characters are lost."]);
  switchLanguage(page, "zh");
  // 取消 goes back to the button.
  page.evaluate("globalThis.__asked = []; dom.checkupOthersList.querySelector = (selector) => ({ focus() { __asked.push(selector); } })");
  page.fire("dataBatch", "keydown", { key: "Escape", preventDefault() {} });
  assert.deepEqual([page.context.document.body.dataset.module, evaluated(page, "__asked")], ["overviewSection", ["button[data-finding-restore]"]]);
  // A text corrected by hand, then all of them in one step.
  open();
  page.fire("dataBatchTable", "input", { target: { closest: (selector) => (selector === "input[data-batch-to]" ? { dataset: { batchTo: "1" }, value: "上海市" } : null) } });
  page.evaluate("applyDataBatch()");
  assert.deepEqual(evaluated(page, "[2, 5, 6, 9].map((index) => [state.rows[index][\"城市\"], state.rows[index][\"店名\"]])"), [["北京", "店2"], ["上海市", "店5"], ["锟斤拷", "店6"], ["北京", "Café Roma"]]);
  assert.deepEqual(evaluated(page, "state.editSteps.map((step) => [step.source, step.kind, step.cells.length, step.rule.kind, step.rule.rules.map((rule) => rule.kind)])"), [["batch", "cells", 4, "list", ["mapValues", "mapValues"]]]);
  assert.equal(isHidden(page, "dataBatch"), true);
  assert.deepEqual(othersOf(page)[0], { kind: "garbled", title: "「城市」有 1 格乱码", note: "原来的字已经丢了，要回原来的地方核对" });
  const listed = () => { page.evaluate("toggleDataChangeList(true)"); return htmlText(page, "dataChangeItems"); };
  assert.equal(listed(), "一起改：乱码，2 列 4 格");
  switchLanguage(page, "en");
  assert.equal(listed(), "Fix all: Garbled text, 2 columns, 4 cells");
  switchLanguage(page, "zh");
  page.evaluate("undoTableStep()");
  assert.equal(page.evaluate("state.rows.every((row, index) => row === state.baseRows[index])"), true);
  assert.equal(othersOf(page)[0].title, "2 列里有 5 格乱码");
  // One text: what became what.
  open();
  for (const position of ["1", "2"]) page.fire("dataBatchTable", "change", { target: { closest: (selector) => (selector === "input[data-batch-check]" ? { dataset: { batchCheck: position }, checked: false } : null) } });
  page.evaluate("applyDataBatch()");
  assert.equal(listed(), `一起改：「城市」${BEIJING} → 北京，2 格`);
  // The texts not read of a number column are still that card's.
  const numbers = await importCsvFile(`金额,数量\n${repeat(20, (index) => `${index + 1},${index}`).join("\n")}\n待定,1\n不详,2`, "a.csv");
  numbers.evaluate('openDataBatch("conversion", { kind: "conversion" }); state.dataBatch.panel.rows.forEach((row) => { state.dataBatch.choices[row.id] = { checked: true }; }); computeDataBatch(); applyDataBatch(); toggleDataChangeList(true)');
  assert.equal(htmlText(numbers, "dataChangeItems"), "一起改：认不出的数字或日期，「金额」2 格");
});

test("v4.6.0 restore: cells and total rows the user keeps are left, and with nothing left the line has one button; a change, a type or another file closes the panel", async () => {
  const total = `小计,${SHANGHAI},,105`;
  const scope = await importCsvFile(cityTable([total]), "a.csv");
  const panel = () => evaluated(scope, 'buildBatchPanel("garbled", null, createKeptCheck("garbled")).rows.map((row) => [row.text, row.count])');
  assert.deepEqual(panel(), [[BEIJING, 2], [SHANGHAI, 2], ["CafÃ© Roma", 1]]);
  scope.evaluate("__keepTotals()");
  assert.deepEqual(evaluated(scope, "state.keptTotals"), [14]);
  assert.equal(othersOf(scope)[0].title, "2 列里有 5 格乱码");
  assert.deepEqual(panel(), [[BEIJING, 2], [SHANGHAI, 1], ["CafÃ© Roma", 1]]);
  scope.evaluate('openDataBatch("garbled", { module: "overviewSection", kind: "garbled" }); applyDataBatch()');
  assert.equal(scope.evaluate('state.rows[14]["城市"]'), SHANGHAI);
  assert.equal(othersOf(scope)[0].title, "「城市」有 1 格乱码");
  // The only garbled cell kept as a writing: nothing for the panel, so no button for it.
  const kept = await importCsvFile(`名称,城市\n${repeat(8, (index) => `甲${index},${index === 1 ? ` ${BEIJING}` : "广州"}`).join("\n")}`, "a.csv");
  assert.match(checkupHtml(kept, "checkupOthersList"), /data-finding-restore/);
  kept.evaluate('keepPlaces("lookAlike", [{ index: 1, field: "城市" }])');
  assert.doesNotMatch(checkupHtml(kept, "checkupOthersList"), /data-finding-restore/);
  assert.equal(othersOf(kept)[0].title, "「城市」有 1 格乱码");
  // The open panel.
  const other = await importCsvFile(cityTable(), "b.csv");
  const opens = () => { other.evaluate('openDataBatch("garbled", { module: "overviewSection", kind: "garbled" })'); assert.equal(isHidden(other, "dataBatch"), false); };
  for (const code of ['changeFieldType("数量", "category")', 'applyTableStep({ kind: "cells", source: "typed", cells: [{ index: 0, field: "数量", value: "9" }] })', "undoTableStep()"]) {
    opens();
    other.evaluate(code);
    assert.deepEqual([other.evaluate("getOpenDataBatch()"), isHidden(other, "dataBatch")], [null, true], code);
  }
});

test("v4.6.0 mistyped: one finding for its three checks, a column a line when opened, which stays open in the other language; each cell has its reason", async () => {
  const table = `手机,邮箱,下单日期,数量\n${repeat(16, (index) => [
    index === 3 ? "1358599177" : 13800000000 + index * 7919, index === 4 ? "a b<i>" : `user${index}@mail.com`, index === 5 ? "2062-03-19" : `2026-03-${10 + index}`, index
  ].join(",")).join("\n")}`;
  const scope = await importCsvFile(table, "a.csv");
  assert.deepEqual(othersOf(scope)[0], { kind: "mistyped", title: "3 格像是填错了", note: "在「手机」「邮箱」「下单日期」里" });
  assert.equal(scope.evaluate("state.checkupSummary.rowCount"), 0);
  assert.match(checkupHtml(scope, "checkupOthersList"), /^<div class="finding-fold" data-checkup-finding="0"><button type="button" class="checkup-finding is-fold" data-finding-toggle="0" aria-expanded="false">/);
  findingClick(scope, { findingToggle: "0" });
  const lines = () => [...checkupHtml(scope, "checkupOthersList").matchAll(/<li class="finding-line is-range"><b class="finding-name"[^>]*>([^<]*)<\/b><span class="finding-reason"><span class="checkup-sample">([^<]*)<\/span> ([^<]*)<\/span><span class="finding-figure">([^<]*)<\/span><button type="button" class="finding-go" data-finding-go="0" data-column="(\d)"[^>]*>([^<]*)</g)].map((match) => match.slice(1));
  assert.deepEqual(lines(), [
    ["手机", "1358599177", "10 位，别的都是 11 位", "1 格", "0", "去核对"],
    ["邮箱", "a b&lt;i&gt;", "不像邮箱地址", "1 格", "1", "去核对"],
    ["下单日期", "2062-03-19", "别的都在 2026 年前后", "1 格", "2", "去核对"]
  ]);
  switchLanguage(scope, "en");
  assert.deepEqual([othersOf(scope)[0].title, othersOf(scope)[0].note], ["3 cells may be mistyped", "in “手机”, “邮箱” and “下单日期”"]);
  assert.deepEqual(lines().map((line) => line.slice(2, 4)), [["10 digits, the others have 11", "1 cell"], ["not an email address", "1 cell"], ["the others are around 2026", "1 cell"]]);
  switchLanguage(scope, "zh");
  // A line goes to its column, the whole finding to all of them.
  findingClick(scope, { findingGo: "0", column: "2" });
  assert.deepEqual([jumpCells(scope), textOf(scope, "dataJumpNote")], [[[5, "下单日期"]], "别的都在 2026 年前后"]);
  assert.equal(scope.evaluate("listDataJumpExport(state.dataJump).category.kind"), "mistyped");
  assert.equal(scope.evaluate("buildProblemRowsFileName(listDataJumpExport(state.dataJump).category, new Date(2026, 11, 26))"), "a_问题行_像是填错_下单日期_20261226.csv");
  scope.evaluate("openDataJump({ finding: state.checkupOthers[0] })");
  assert.deepEqual([jumpCells(scope), textOf(scope, "dataJumpKind"), textOf(scope, "dataJumpNote")], [[[3, "手机"], [4, "邮箱"], [5, "下单日期"]], "像是填错的格", "10 位，别的都是 11 位"]);
  assert.deepEqual(evaluated(scope, "listDataJumpExport(state.dataJump).items.map((item) => item.note)"), ["「手机」10 位，别的都是 11 位", "「邮箱」不像邮箱地址", "「下单日期」别的都在 2026 年前后"]);
  assert.deepEqual(evaluated(scope, 'state.problemCategories.filter((item) => item.kind === "mistyped").map(formatProblemCategoryLabel)'), ["像是填错的格 · 手机（1 个值）", "像是填错的格 · 邮箱（1 个值）", "像是填错的格 · 下单日期（1 个值）"]);
  // Corrected, a column is left out; with one left the line goes straight to it.
  scope.evaluate('applyTableStep({ kind: "cells", source: "typed", cells: [{ index: 3, field: "手机", value: "13585991770" }] }); applyTableStep({ kind: "cells", source: "typed", cells: [{ index: 4, field: "邮箱", value: "a@b.com" }] })');
  assert.deepEqual(othersOf(scope)[0], { kind: "mistyped", title: "「下单日期」有 1 格像是填错了", note: "「2062-03-19」别的都在 2026 年前后" });
  assert.match(checkupHtml(scope, "checkupOthersList"), /^<button type="button" class="checkup-finding" data-checkup-finding="0">.*?去核对<\/span><\/button>/);
});

test("v4.6.0 mistyped: years over a span, a long number cut short is no mistyped code, more than three columns, and a table without row numbers", async () => {
  const years = await importCsvFile(`日期,数量\n${repeat(20, (index) => `${2016 + (index % 10)}-05-${10 + index},${index}`).join("\n")}\n1899-01-01,3`, "a.csv");
  assert.deepEqual(othersOf(years).find((item) => item.kind === "mistyped"), { kind: "mistyped", title: "「日期」有 1 格像是填错了", note: "「1899-01-01」别的多在 2016–2024 年" });
  switchLanguage(years, "en");
  assert.equal(othersOf(years).find((item) => item.kind === "mistyped").note, "“1899-01-01”: most others are in 2016–2024");
  const cards = await importCsvFile(`身份证号,数量\n${repeat(14, (index) => `${index === 4 ? "1.10101E+17" : `1101011990030${10000 + index * 7}`},${index}`).join("\n")}`, "a.csv");
  assert.deepEqual([evaluated(cards, "state.cutNumbers.map((item) => item.indexes)"), evaluated(cards, "state.mistyped.length")], [[[4]], 0]);
  // Nor does it count among the codes: with them, too few would have one length.
  const several = await importCsvFile(`身份证号,数量\n${repeat(18, (index) => `${index < 3 ? "1.10101E+17" : index === 9 ? "1101011990030712" : `1101011990030${10000 + index * 7}`},${index}`).join("\n")}`, "a.csv");
  assert.deepEqual(evaluated(several, "[state.cutNumbers[0].indexes, state.mistyped.map((item) => item.cells)]"), [[0, 1, 2], [[["1101011990030712", 9]]]]);
  const four = await importCsvFile(`手机,邮编,联系手机,家庭邮编\n${repeat(16, (index) => [index === 3 ? "1358599177" : 13800000000 + index * 7919, index === 4 ? "20003" : 200030 + index, index === 5 ? "138000" : 13900000000 + index * 7919, index === 6 ? "31001" : 310010 + index].join(",")).join("\n")}`, "a.csv");
  assert.equal(othersOf(four)[0].note, "在「手机」「邮编」「联系手机」等里");
  switchLanguage(four, "en");
  assert.equal(othersOf(four)[0].note, "in “手机”, “邮编” and “联系手机” and more");
  // Without file rows the finding and its cells are the same.
  four.evaluate("state.sourceRowNumbers = new WeakMap(); refreshCheckupSummary(); renderCheckup(); openDataJump({ finding: state.checkupOthers[0] })");
  assert.deepEqual(jumpCells(four), [[3, "手机"], [4, "邮编"], [5, "联系手机"], [6, "家庭邮编"]]);
});

test("v4.6.0 duplicate IDs: columns whose repeats are only the repeated rows are one finding, with all their rows, that goes to the first; one column, and one repeated elsewhere, are as before", async () => {
  const line = (index, phone = 13800000000 + index * 7919) => `D${1000 + index},${phone},甲${index}`;
  const rows = repeat(16, (index) => line(index));
  const table = (list) => `订单号,手机,名称\n${list.join("\n")}`;
  const duplicates = (scope) => othersOf(scope).filter((item) => item.kind === "idDuplicate");
  const both = await importCsvFile(table([...rows.slice(0, 4), rows[3], ...rows.slice(4)]), "a.csv");
  assert.deepEqual(duplicates(both), [{ kind: "idDuplicate", title: "「订单号」「手机」有重复的值", note: "就是整行重复的第 5、6 行，处理好就没有了" }]);
  const position = String(findingPosition(both, "idDuplicate"));
  assert.match(checkupHtml(both, "checkupOthersList"), new RegExp(`data-checkup-finding="${position}"><b class="checkup-finding-title">「订单号」「手机」有重复的值</b>.*?去看</span></button>`));
  findingClick(both, { checkupFinding: position });
  assert.deepEqual(jumpCells(both), [[3, "订单号"], [4, "订单号"]]);
  switchLanguage(both, "en");
  assert.deepEqual(duplicates(both), [{ kind: "idDuplicate", title: "Values repeat in “订单号” and “手机”", note: "the duplicate rows 5, 6; gone once you deal with them" }]);
  // The second column repeats in another pair of rows too: the line has the rows of both.
  const blank = line(20).replace("D1020", "");
  const rowsOfBoth = await importCsvFile(table([...rows, blank, blank, rows[15]]), "a.csv");
  assert.match(duplicates(rowsOfBoth)[0].note, /第 17、18、19、20 行/);
  // One repeats on other rows as well: two findings.
  const apart = await importCsvFile(table([...rows, rows[15], line(30, 13800000000)]), "a.csv");
  assert.deepEqual(duplicates(apart).map((item) => item.title), ["「订单号」有 1 个值重复出现", "「手机」有 2 个值重复出现"]);
});

// ---- The report ----

const otherChecks = (scope) => {
  const section = reportOf(scope).html.match(/\n    <h3>(?:其他检查|Other checks)<\/h3>\n    <ul class="summary-list">(.*?)<\/ul>\n/);
  return section ? [...section[1].matchAll(/<li>(.*?)<\/li>/g)].map((match) => match[1]) : null;
};

test("v4.6.0 report: 其他检查 has a line for each column of the three checks, in both languages; a table with none of them has no such section", async () => {
  const table = `快递单号,城市,手机\n${repeat(24, (index) => [
    index < 6 ? "7.73108E+18" : `7731020567670431${100 + index}`, index === 7 || index === 9 ? BEIJING : index === 8 ? "锟斤拷" : index % 2 ? "<b>广州" : "深圳", index === 11 ? "1358599177" : 13800000000 + index * 7919
  ].join(",")).join("\n")}`;
  const scope = await importCsvFile(table, "a.csv");
  assert.deepEqual(otherChecks(scope), [
    "写坏的长编号：「快递单号」6 格，第 2、3、4、5、6 行等。",
    `乱码：「城市」3 格，像「${BEIJING}」，能还原成「北京」，另外 1 格还原不了，第 9、10、11 行。`,
    "像是填错的格：「手机」1 格，「1358599177」10 位，别的都是 11 位，第 13 行。"
  ]);
  switchLanguage(scope, "en");
  assert.deepEqual(otherChecks(scope), [
    "Long numbers cut short: “快递单号”, 6 cells, rows 2, 3, 4, 5, 6 and more.",
    `Garbled text: “城市”, 3 cells, like “${BEIJING}”, which was “北京” (1 cannot be restored), rows 9, 10, 11.`,
    "May be mistyped: “手机”, 1 cell, “1358599177” (10 digits, the others have 11), row 13."
  ]);
  switchLanguage(scope, "zh");
  // A deleted row is in no line; without file rows a line ends after its words.
  scope.evaluate('applyTableStep({ kind: "deleteRows", rows: [7, 9, 0] })');
  assert.deepEqual(otherChecks(scope).slice(0, 2), ["写坏的长编号：「快递单号」5 格，第 3、4、5、6、7 行。", "乱码：「城市」1 格，原来的字已经丢了，第 10 行。"]);
  scope.evaluate("state.sourceRowNumbers = new WeakMap()");
  assert.deepEqual(otherChecks(scope), ["写坏的长编号：「快递单号」5 格。", "乱码：「城市」1 格，原来的字已经丢了。", "像是填错的格：「手机」1 格，「1358599177」10 位，别的都是 11 位。"]);
  const plain = await importCsvFile("名称,数量\n甲,1\n乙,2\n丙,3", "a.csv");
  assert.equal(otherChecks(plain), null);
  assert.deepEqual(["otherChecks", "unreadScales"].map((name) => name in reportOf(plain).report.quality), [false, false]);
});

test("v4.6.0 report: a column with no main currency or no main way of writing percents is told among the numbers, in the page's words", async () => {
  const scope = await importCsvFile(`金额,折扣\n${repeat(12, (index) => `${index % 2 ? "$" : "¥"}${index + 5},${index % 2 ? `${index + 20}%` : index + 20}`).join("\n")}`, "a.csv");
  const numbers = () => [...(reportOf(scope).html.match(/<h3>(?:按单位读取的数字|Numbers read with a unit)<\/h3>\s*<ul class="summary-list">(.*?)<\/ul>/)?.[1] || "").matchAll(/<li>(.*?)<\/li>/g)].map((match) => match[1]);
  assert.deepEqual(numbers(), ["「金额」里混着¥和$，没有哪一种占多数，不能直接相加，整列没有求和", "「折扣」里混着带 % 的和不带 % 的，没有哪一种占多数，不能直接相加，整列没有求和"]);
  switchLanguage(scope, "en");
  assert.deepEqual(numbers(), ["“金额” mixes ¥ and $, with no main one; they cannot be added up, so the column has no total", "“折扣” mixes cells with % and cells without %, with no main one; they cannot be added up, so the column has no total"]);
  assert.equal(otherChecks(scope), null);
});

test("v4.6.0 texts: line breaks in codes, columns named __proto__ and constructor, brackets and quotes are shown as they are written, on the page and in the report", async () => {
  const quoted = (text) => `"${String(text).replaceAll('"', '""')}"`;
  const bad = `<img src=x onerror="a">${BEIJING}`;
  const rows = repeat(16, (index) => [
    index === 2 || index === 3 ? "K\n1<i>" : `K${index}`, index === 4 ? "1358599177" : 13800000000 + index * 7919, index === 5 ? bad : "北京", index === 6 ? "7.73108E+18" : `7731020567670431${100 + index}`, index === 7 ? `"<u>x</u>"` : `u${index}@mail.com`
  ].map(quoted).join(","));
  const scope = await importCsvFile(`编号,constructor手机,__proto__,constructor,"邮箱<b>"\n${rows.join("\n")}`, "a.csv");
  assert.deepEqual(evaluated(scope, "[state.cutNumbers.map((item) => item.field), state.garbled.map((cell) => [cell.field, cell.index, cell.fixed]), state.mistyped.map((item) => [item.field, item.cells[0][1]])]"),
    [["constructor"], [["__proto__", 5, '<img src=x onerror="a">北京']], [["constructor手机", 4], ["邮箱<b>", 7]]]);
  assert.deepEqual(othersOf(scope).map((item) => item.kind).slice(0, 3), ["garbled", "mistyped", "idDuplicate"]);
  findingClick(scope, { findingToggle: "1" });
  scope.evaluate('openDataBatch("garbled", { module: "overviewSection", kind: "garbled" })');
  const pages = [checkupHtml(scope, "checkupCards"), checkupHtml(scope, "checkupOthersList"), scope.elements.get("dataBatchTable").innerHTML, reportOf(scope).html];
  pages.forEach((html, index) => assert.doesNotMatch(html, /<img|<i>|<u>|邮箱<b>/, String(index)));
  assert.match(pages[1], /邮箱&lt;b&gt;/);
  assert.match(pages[2], /value="&lt;img src=x onerror=&quot;a&quot;&gt;北京"/);
  assert.match(pages[3], /写坏的长编号：「constructor」1 格/);
  scope.evaluate("applyDataBatch()");
  assert.deepEqual(evaluated(scope, "[state.rows[5].__proto__, state.garbled.length]"), ['<img src=x onerror="a">北京', 0]);
});
