// 更多检查（v4.6.0）：号码列、写坏的长编号、汉字中间的空格、乱码、像是填错的格（位数、日期、邮箱）、两行合计。只算。

// ---- Columns of codes read as numbers ----
// The name says what it holds and the cells have to look like it: a column 手机 of a pivot table holds sales.
// "id" codes should not repeat; "category" ones (postcodes, area codes) do. sameLength: all of them have one length.
const CODE_NAMES = Object.freeze([
  { type: "category", pattern: /邮编|郵編|邮政编码|郵遞區號/, least: 2, most: 9, sameLength: true },
  { type: "category", pattern: /(?:^|[^a-z])(?:zip|zip ?code|postcode|postal ?code|post ?code|fips)(?:$|[^a-z])/i, least: 1, most: 9, sameLength: true },
  { type: "category", pattern: /区号|區號|(?:^|[^a-z])area ?code(?:$|[^a-z])/i, least: 2, most: 9 },
  { type: "id", pattern: /身份证|身分證/, least: 6, most: 20, sameLength: true },
  { type: "id", pattern: /证件号/, least: 6, most: 20 },
  { type: "id", pattern: /银行卡|卡号|卡號|银行账[户号]|单号|單號/, least: 3, most: 30 },
  { type: "id", pattern: /手机|手機/, least: 10, most: 13 },
  { type: "id", pattern: /电话|電話|座机|传真|傳真|联系方式/, least: 7, most: 13 },
  { type: "id", pattern: /(?:^|[^a-z])(?:phone|mobile|cell ?phone)(?:$|[^a-z])/i, least: 10, most: 13 },
  { type: "id", pattern: /(?:^|[^a-z])(?:telephone|tel|fax|ssn)(?:$|[^a-z])/i, least: 7, most: 13 }
]);
const CODE_PHONE_NAME = /手机|手機|电话|電話|联系方式|(?:^|[^a-z])(?:phone|mobile|cell ?phone|telephone|tel)(?:$|[^a-z])/i;
const CODE_STUDENT_NAME = /学号|學號|学籍号|考生号|准考证号/;
// A quantity of them is a number.
const CODE_NOT_NAME = /(?:数|數|量|费|費|额|額|率|价|價|时长|次|平均|占比|合计|收入)(?:$|[（(])|count|number of|cost|charge|price|calls|minutes|total|avg|average|rate|sales|revenue|amount|users?\b/i;
const CODE_SAMPLE = 200;
const CODE_MOBILE = /^(?:\+?86)?1[3-9]\d{9}$/;
const CODE_CUT = /^[1-9](?:\.\d{1,14})?e\+(\d{2})$/i;

function findCodeName(field) {
  const name = String(field);
  return CODE_NOT_NAME.test(name) ? null : CODE_NAMES.find((item) => item.pattern.test(name)) || null;
}

// "id", "category" or "" for a column whose cells read as numbers. Spellings of blanks are left out of the shares.
function readCodeColumn(field, values) {
  if (CODE_NOT_NAME.test(String(field))) return "";
  const named = findCodeName(field);
  const isCode = named
    ? (text) => text.length >= named.least && text.length <= named.most && /^\+?\d+$/.test(text)
    : (text) => CODE_MOBILE.test(text) || /^\d{15,}$/.test(text);
  const isAny = (text) => isCode(text) || Number(text.match(CODE_CUT)?.[1]) >= 11;
  const shareIs = (list, share) => {
    let count = 0;
    let codes = 0;
    list.forEach((value) => {
      const text = String(value).trim();
      if (isAny(text)) { count += 1; codes += 1; } else if (/^[\d.+-]/.test(text) || !placeholderKey(text)) count += 1;
    });
    return count >= 3 && codes >= count * share;
  };
  // Most columns are told by their first cells.
  if (values.length > CODE_SAMPLE && !shareIs(values.slice(0, CODE_SAMPLE), 0.5)) return "";
  if (!shareIs(values, 0.9)) return "";
  return named ? named.type : "id";
}

// ---- Long numbers cut short ----
// By a spreadsheet: 1.10101E+17, or the digits past the 15th turned to 0.
function isCodeNamed(field) {
  return isIdFieldName(field) || Boolean(findCodeName(field));
}

function findCutNumbers(rows, field) {
  // Only a text with e+ in it, or of 16 digits, can be one.
  if (!rows.some((row) => {
    const value = row[field];
    if (typeof value !== "string" || value.length < 5) return false;
    return value.length >= 16 ? value.trimEnd().endsWith("0") || value.includes("+") : value.indexOf("+") > 0;
  })) return [];
  const sci = [];
  const zeros = [];
  let long = 0;
  let intLike = 0;
  let count = 0;
  rows.forEach((row, index) => {
    const value = row[field];
    if (isMissing(value)) return;
    count += 1;
    const text = String(value).trim();
    if (text.length < 5) return;
    const match = /e\+/i.test(text) && text.match(CODE_CUT);
    if (match && Number(match[1]) >= 11 && Number(match[1]) <= 30) sci.push(index);
    else if (/^\d{11,20}$/.test(text)) {
      intLike += 1;
      if (text.length >= 16) {
        long += 1;
        if (/^0+$/.test(text.slice(15))) zeros.push(index);
      }
    }
  });
  const rest = count - sci.length;
  const out = [];
  if (sci.length && ((rest > 0 && intLike * 2 >= rest) || isCodeNamed(field))) out.push(...sci);
  if (zeros.length && (zeros.length >= long * 0.9 && (long >= 3 || isCodeNamed(field)))) out.push(...zeros);
  return out.sort((a, b) => a - b);
}

// ---- Garbled text ----
const GARBLED_LATIN = /[ÂÃâäåæçèéï][\u0080-\u00bf\u20ac\u2018-\u2122\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc]/;
const GARBLED_CP1252 = new Map(Object.entries({ 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f }).map(([k, v]) => [Number(k), v]));
let garbledGbkBytes = null;

function decodeUtf8Strictly(bytes) {
  if (!bytes.some((byte) => byte > 127)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return null;
  }
}

// The text a garbled one was, "" when it cannot be told, null for a text that is not garbled.
function readGarbled(text) {
  // é, a no-break space and » are French quotation marks, and the bytes of one Chinese character.
  if (/[\u00e0-\u00ef]\u00a0\u00bb/.test(text)) return null;
  if (text.includes("\ufffd") || /锟斤|烫烫烫|屯屯屯/.test(text)) return "";
  if (GARBLED_LATIN.test(text)) {
    const bytes = [];
    for (const char of text) {
      const code = char.codePointAt(0);
      if (GARBLED_CP1252.has(code)) bytes.push(GARBLED_CP1252.get(code));
      else if (code < 256) bytes.push(code);
      else return null;
    }
    const fixed = decodeUtf8Strictly(bytes);
    return fixed !== null && fixed !== text ? fixed : null;
  }
  if (text.length > 60 || (text.match(/[^\x00-\x7f]/g) || []).length < 2 || !/[\u4e00-\u9fff]/.test(text)) return null;
  if (!garbledGbkBytes) {
    garbledGbkBytes = new Map([["€", [0x80]]]);
    const decoder = new TextDecoder("gbk");
    for (let a = 0x81; a <= 0xfe; a += 1) for (let b = 0x40; b <= 0xfe; b += 1) {
      if (b === 0x7f) continue;
      const char = decoder.decode(new Uint8Array([a, b]));
      if (char.length === 1 && char !== "\ufffd") garbledGbkBytes.set(char, [a, b]);
    }
  }
  const bytes = [];
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code < 128) bytes.push(code);
    else if (garbledGbkBytes.has(char)) bytes.push(...garbledGbkBytes.get(char));
    else return null;
  }
  const fixed = decodeUtf8Strictly(bytes);
  if (fixed === null) return null;
  // Two real characters (鍋爐) can be the bytes of one other character and a letter; a garbled text takes in at most
  // the one letter after it, and is longer.
  const chinese = (fixed.match(/[\u4e00-\u9fff]/g) || []).length;
  const letters = (value) => value.replace(/[^\x00-\x7f]/g, "").length;
  const extra = letters(fixed) - letters(text);
  return chinese && (extra === 0 || (extra === 1 && chinese >= 3)) ? fixed : null;
}

const GARBLED_NON_ASCII = /[^\x00-\x7f]/;
function findGarbled(rows, { field, nonMissingCount, numericCount, dateCount }) {
  // Every cell a number, or a date.
  if (numericCount === nonMissingCount || dateCount === nonMissingCount) return [];
  const read = new Map();
  const cells = [];
  rows.forEach((row, index) => {
    const value = row[field];
    if (typeof value !== "string" || !GARBLED_NON_ASCII.test(value)) return;
    if (!read.has(value)) read.set(value, readGarbled(value));
    const fixed = read.get(value);
    if (fixed !== null) cells.push({ index, field, text: value, fixed });
  });
  return cells;
}

// ---- Cells that look mistyped ----
// Whether every code of such a column has one length. Serial numbers grow a digit; bank cards and parcels have several lengths.
function hasOneLength(field) {
  return Boolean(findCodeName(field)?.sameLength) || CODE_PHONE_NAME.test(field) || CODE_STUDENT_NAME.test(field);
}

const MAIL_PATTERN = /^[^\s@,;]+@[^\s@,;]+\.[A-Za-z]{2,}$/;

function findMistyped(rows, profile, cut = null) {
  const field = profile.field;
  const values = [];
  const isDate = profile.typeKey === "date";
  if (!isDate) {
    // Addresses and codes are told by the first cells; every other column is left here.
    const few = [];
    for (let index = 0; index < rows.length && few.length < 200; index += 1) if (!isMissing(rows[index][field])) few.push(String(rows[index][field]).trim());
    const share = (test) => few.filter(test).length >= few.length * 0.5;
    const isCode = (text) => /^\d{3,}[\dXx]$/.test(text);
    if (!share((text) => text.includes("@")) && !(share(isCode) && (hasOneLength(field) || share((text) => CODE_MOBILE.test(text))))) return null;
  }
  rows.forEach((row, index) => {
    const value = row[field];
    if (!isMissing(value) && !cut?.has(index)) values.push([String(value).trim(), index]);
  });
  if (values.length < 5) return null;
  // An address column with a cell that is none.
  if (values.some(([text]) => text.includes("@"))) {
    const bad = values.filter(([text]) => !MAIL_PATTERN.test(text) && !placeholderKey(text));
    return bad.length && bad.length <= values.length * 0.2 ? { why: "mail", cells: bad } : null;
  }
  // A date column with a date far from the others.
  if (profile.typeKey === "date") {
    if (values.length < 8 || profile.dateStrategy.granularity === "year") return null;
    const yearOf = new Map();
    const dates = values.map(([text, index]) => {
      if (!yearOf.has(text)) yearOf.set(text, toDate(text, profile.dateStrategy)?.getUTCFullYear());
      return [text, index, yearOf.get(text)];
    }).filter((item) => item[2]);
    if (dates.length < 8) return null;
    const years = dates.map((item) => item[2]).sort((a, b) => a - b);
    const at = (share) => years[Math.floor((years.length - 1) * share)];
    const low = at(0.1);
    const high = at(0.9);
    const span = Math.max(5, (high - low) * 2);
    const far = dates.filter((item) => item[2] < low - span || item[2] > high + span);
    return far.length && far.length <= Math.max(1, values.length * 0.05) ? { why: "date", cells: far, low, high } : null;
  }
  // A code column with a code of another length.
  if (values.length < 10) return null;
  const digits = values.filter(([text]) => /^\d{3,}[\dXx]$/.test(text));
  if (digits.length < values.length * 0.9) return null;
  const counts = new Map();
  digits.forEach(([text]) => counts.set(text.length, (counts.get(text.length) || 0) + 1));
  const [length, count] = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (count === digits.length || count < digits.length * 0.9) return null;
  const isMobile = length === 11 && digits.filter(([text]) => CODE_MOBILE.test(text)).length >= digits.length * 0.8;
  const isPhone = isMobile || CODE_PHONE_NAME.test(field);
  // Landlines have several lengths: phone numbers are asked only when most are mobile ones, or American ones of 10 digits.
  if (isPhone ? !isMobile && length !== 10 : !hasOneLength(field)) return null;
  // Other lengths that are right too: a landline among mobile numbers, 1 or 86 in front, an old 15-digit ID, a long US postcode.
  const isRight = (text) => (isMobile && (/^(?:0|400|800)/.test(text) || text.length === 7 || text.length === 8 || CODE_MOBILE.test(text)))
    || (isPhone && length === 10 && /^1\d{10}$/.test(text)) || (length === 18 && text.length === 15) || (length === 5 && text.length === 9);
  const cells = digits.filter(([text]) => text.length !== length && !isRight(text));
  return cells.length ? { why: "length", cells, length } : null;
}

// ---- Total rows whose label repeats and whose numbers do not add up ----
const PLAIN_TOTAL_LABEL = /^(?:合计|总计|小计|总和|累计|合計|總計|小計|總和|累計|total|totals|grandtotal|subtotal|sub-total)$/i;

function isBlankTotalRow(rows, profiles, item) {
  const row = rows[item.index];
  if (!PLAIN_TOTAL_LABEL.test(item.key)) return false;
  // A header repeated inside a table has 合计 over a column, and words where the numbers are.
  const filled = profiles.filter((profile) => profile.typeKey === "numeric" && profile.field !== item.field && !isMissing(row[profile.field]));
  // And the label comes before the numbers.
  const order = profiles.map((profile) => profile.field);
  if (!filled.length || order.indexOf(item.field) > order.indexOf(filled[0].field)) return false;
  if (filled.filter((profile) => getNumberParser(profile.numberStrategy)(row[profile.field]) === null).length * 2 >= filled.length) return false;
  const texts = profiles.filter((profile) => profile.typeKey !== "numeric" && profile.field !== item.field);
  return !texts.length || texts.filter((profile) => isMissing(row[profile.field])).length * 2 >= texts.length;
}
