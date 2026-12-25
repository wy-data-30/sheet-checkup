// 选表头：规则（header.js），按选的表头读，选表头的面板，侧栏的“改”和提醒，空格行，编码。
const { test, assert, fs, path } = require("./helpers.cjs");
const { createScriptContext } = require("./test-context.cjs");
const XLSX = require("../vendor/xlsx-0.20.3.full.min.js");

const HEADER_FIXTURES = path.join(__dirname, "fixtures", "header");
const headerFixture = (name) => fs.readFileSync(path.join(HEADER_FIXTURES, name));

// ---- The rules ----

const HEADER_CASES = JSON.parse(headerFixture("header-cases.json").toString("utf8"));
// A date of the fixture is { "date": [year, month, day] }.
const caseRows = (item) => item.rows.map((row) => row.map((value) => (value && value.date ? new Date(Date.UTC(value.date[0], value.date[1] - 1, value.date[2])) : value)));
const caseMerges = (item) => item.merges.map((ref) => XLSX.utils.decode_range(ref));

function headerRules() {
  const scope = createScriptContext();
  const call = (name, ...args) => {
    scope.context.__args = args;
    return scope.evaluate(`${name}(...__args)`);
  };
  const names = (matrix, merges, start, count, unnamed = (position) => `列 ${position}`) => [...call("buildHeaderNames", matrix, merges, start, count, unnamed)];
  const suggest = (matrix, merges = []) => ({ ...call("suggestHeaderRows", matrix, merges) });
  return { scope, call, names, suggest };
}

test("v4.5.0 rules: the 14 tables: the rows offered, the names made of them and the notes under the table", () => {
  assert.equal(HEADER_CASES.length, 14);
  const { call, names, suggest } = headerRules();
  for (const item of HEADER_CASES) {
    const rows = caseRows(item);
    const merges = caseMerges(item);
    const { start, count } = suggest(rows, merges);
    const got = { start, count, names: names(rows, merges, start, count), footerStart: call("findFooterStart", rows, merges, start + count) };
    assert.deepEqual(got, item.expected, item.name);
  }
});

test("v4.5.0 rules: nothing, one row, blank rows, 200 columns", () => {
  const { call, names, suggest } = headerRules();
  assert.deepEqual(suggest([]), { start: 0, count: 1 });
  assert.deepEqual(names([], [], 0, 1), []);
  assert.equal(call("findFooterStart", [], [], 1), 0);
  assert.deepEqual(suggest([["姓名", "部门"]]), { start: 0, count: 1 });
  assert.deepEqual(names([["姓名", "部门"]], [], 0, 1), ["姓名", "部门"]);
  const blank = [["", ""], [null, " "], [undefined, ""]];
  assert.deepEqual(suggest(blank), { start: 0, count: 1 });
  assert.deepEqual(names(blank, [], 0, 1), ["", ""]);
  assert.equal(call("findFooterStart", blank, [], 1), 3);
  const wide = [Array.from({ length: 200 }, (_, index) => `字段${index + 1}`), ...[1, 2, 3].map((row) => Array.from({ length: 200 }, (_, index) => row * index))];
  assert.deepEqual(suggest(wide), { start: 0, count: 1 });
  assert.deepEqual(names(wide, [], 0, 1), wide[0]);
  assert.deepEqual(names(wide, [], 1, 0), Array.from({ length: 200 }, (_, index) => `列 ${index + 1}`));
  // Rows of different lengths, one of them missing.
  assert.deepEqual(names([["a"], undefined, ["1", "2", "3"]], [], 0, 1), ["a", "列 2", "列 3"]);
});

test("v4.5.0 rules: columns named __proto__ and constructor, taken names, and the word for a column without a name", () => {
  const { scope, call, names } = headerRules();
  const rows = [["__proto__", "constructor", "constructor", "", ""], ["1", "2", "3", "4", ""], ["5", "6", "7", "8", ""]];
  assert.deepEqual(names(rows, [], 0, 1, (position) => `Column ${position}`), ["__proto__", "constructor", "constructor (2)", "Column 4", ""]);
  // A made-up name the file has already, and a name that looks like a second one.
  assert.deepEqual(names([["列 2", "", "a", "a (2)", "a"], ["1", "2", "3", "4", "5"]], [], 0, 1), ["列 2", "列 2 (2)", "a", "a (2)", "a (3)"]);
  scope.context.__rows = [["1", "x"], ["2", "y"], ["3", "z"]];
  scope.evaluate('__made = __rows.map(([a, b]) => Object.assign(Object.create(null), { constructor: b }, JSON.parse(`{"__proto__":"${a}"}`)))');
  assert.equal(call("findHeaderDoubt", ["__proto__", "constructor"], scope.evaluate("__made")), null);
});

test("v4.5.0 rules: a merge past the table, or beginning before it, does no harm", () => {
  const { names, suggest } = headerRules();
  const rows = [["地区", "收入", ""], ["", "上年", "本年"], ["北京", 1, 2], ["天津", 3, 4], ["河北", 5, 6]];
  const merges = [{ s: { r: 0, c: 1 }, e: { r: 0, c: 9 } }, { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } }, { s: { r: 40, c: 0 }, e: { r: 50, c: 3 } }, { s: { r: 1, c: 7 }, e: { r: 1, c: 12 } }];
  const { start, count } = suggest(rows, merges);
  assert.deepEqual([start, count], [0, 2]);
  assert.deepEqual(names(rows, merges, start, count), ["地区", "收入 上年", "收入 本年"]);
  assert.deepEqual(names(rows, [{ s: { r: 0, c: -2 }, e: { r: 0, c: 0 } }], 0, 1), ["", "收入", "列 3"].map((name, column) => name || `列 ${column + 1}`));
});

test("v4.5.0 rules: when a header looks wrong; years and small numbers as names do not", () => {
  const { call } = headerRules();
  const doubt = (fields, rows) => {
    const got = call("findHeaderDoubt", fields, rows.map((row) => Object.fromEntries(fields.map((field, index) => [field, row[index]]))));
    return got && { kind: got.kind, names: [...got.names] };
  };
  assert.deepEqual(doubt(["001", "张敏", "8200"], [["002", "李强", "12600"], ["003", "王芳", "7800"]]), { kind: "data", names: ["001", "8200"] });
  assert.deepEqual(doubt(["单位：元", "制表：人事部"], [["姓名", "月薪"], ["张敏", "1"], ["李强", "2"], ["王芳", "3"]]), { kind: "below", names: ["姓名", "月薪"] });
  assert.equal(doubt(["地区", "2005", "2010", "2015年"], [["北京", "10", "12", "14"], ["天津", "7", "8", "9"], ["河北", "9", "10", "11"]]), null);
  assert.equal(doubt(["地区", "1", "2", "12"], [["北京", "10", "12", "14"], ["天津", "7", "8", "9"], ["河北", "9", "10", "11"]]), null);
  assert.equal(doubt(["姓名", "月薪"], [["张敏", "1"], ["李强", "2"], ["王芳", "3"], ["赵磊", "4"]]), null);
});

test("v4.5.0 rules: how to read bytes that are not all valid UTF-8", () => {
  const { call } = headerRules();
  const guess = (bytes) => call("guessCsvEncoding", Uint8Array.from(bytes));
  const utf8 = [...Buffer.from("姓名,部门\n张敏,销售部\n李强,技术部\n".repeat(4), "utf8")];
  assert.equal(guess([...utf8, 0xe7, 0x8e]), "utf-8");
  // 张敏 in GBK; Penélope, São and one é in Windows-1252.
  assert.equal(guess([0xd5, 0xc5, 0xc3, 0xf4]), "gb18030");
  assert.equal(guess([...Buffer.from("Penélope,São Paulo", "latin1")]), "windows-1252");
  assert.equal(guess([0xe9]), "windows-1252");
});
