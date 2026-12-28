// 网页存成的 Excel（v4.7.0）：按内容认出文件其实是什么（sniffExcelFile()）；是网页就读出里面的每一张表（readWebTables()），分了页的接回一张。内容只当文字：不建页面元素，不执行脚本，不加载任何东西。只读，不碰 state 和 SheetJS。

// Columns read of one table at most; an import takes 200, so a table this wide is refused with the usual message.
const WEB_MAX_COLUMNS = 256;
// The most rowspan can be, as in browsers.
const WEB_MAX_ROWSPAN = 65534;
// The longest text a cell of a workbook takes.
const WEB_MAX_CELL_TEXT = 32767;
const WEB_HEAD_BYTES = 65536;
// Worksheets a page gives at most: those with the most rows. Pay slips are a table for each person.
const WEB_MAX_TABLES = 200;
const WEB_MAX_TITLE = 40;
// One column is a table worth a worksheet from this many rows on; shorter, it is notes.
const WEB_MIN_LIST_ROWS = 20;
// The longest table, as text, that is also read into the cell around it.
const WEB_MAX_INNER_TEXT = 1000;
// The rows of a table that is only the header of the next one, at most.
const WEB_MAX_HEADER_ROWS = 3;
// The rows of a table that is only a part of the row it stands in, at most.
const WEB_MAX_PART_ROWS = 4;
// Tables inside tables, this deep at most, have their text read into the cell around them.
const WEB_MAX_INNER_DEPTH = 20;

// ---- What the bytes are ----

// "xlsx", "xls", "locked" (a workbook with a password), "html", "xml", "mhtml", "text" (rows of a CSV) or "" for
// anything else, whatever the file is called.
function sniffExcelFile(buffer) {
  const bytes = new Uint8Array(buffer);
  const startsWith = (...head) => bytes.length >= head.length && head.every((value, index) => bytes[index] === value);
  if (startsWith(0x50, 0x4b, 0x03, 0x04) || startsWith(0x50, 0x4b, 0x05, 0x06) || startsWith(0x50, 0x4b, 0x07, 0x08)) return "xlsx";
  if (startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return hasUtf16Name(bytes, "EncryptedPackage") ? "locked" : "xls";
  const head = decodeWebHead(bytes);
  const lower = head.toLowerCase();
  if (/^\s*mime-version:|content-type:\s*multipart\/related/.test(lower)) return "mhtml";
  if (lower.includes("urn:schemas-microsoft-com:office:spreadsheet") && /<(?:\w+:)?workbook\b/.test(lower)) return "xml";
  const page = lower.search(/<(?:!doctype\s+html|html|head|meta|body|table|tr|style|div)\b/);
  if (page >= 0 && !isInsideRows(head.slice(0, page))) return "html";
  return looksLikeRows(head) ? "text" : "";
}

// before: what stands before the first tag of a page. Rows of a text, when it is two lines or more and each has a tab
// or each a comma: a text may hold a piece of HTML in one of its cells.
function isInsideRows(before) {
  if (/^\s*</.test(before)) return false;
  const lines = before.split(/\r\n?|\n/).filter((line) => line.trim());
  return lines.length >= 2 && ["\t", ","].some((mark) => lines.every((line) => line.includes(mark)));
}

// Whether an .xls has a password: the record FILEPASS right after the one the workbook begins with.
function isLockedXls(buffer) {
  const bytes = new Uint8Array(buffer);
  for (let at = 512; at + 22 <= bytes.length; at += 64) {
    if (bytes[at] === 0x09 && bytes[at + 1] === 0x08 && bytes[at + 2] === 0x10 && bytes[at + 3] === 0
      && bytes[at + 6] === 0x05 && bytes[at + 20] === 0x2f && bytes[at + 21] === 0) return true;
  }
  return false;
}

// Whether a compound file has an entry of this name: names are UTF-16, in 128 bytes each.
function hasUtf16Name(bytes, name) {
  for (let at = 512; at + name.length * 2 <= bytes.length; at += 128) {
    let index = 0;
    while (index < name.length && bytes[at + index * 2] === name.charCodeAt(index) && bytes[at + index * 2 + 1] === 0) index += 1;
    if (index === name.length) return true;
  }
  return false;
}

// Two lines with a tab, two with a comma or two with a semicolon, or three and more that are a code each; and nothing
// a text does not have.
function looksLikeRows(head) {
  if (/[\x00-\x08\x0e-\x1a\x1c-\x1f]/.test(head) || /^\s*[<{%]/.test(head)) return false;
  const lines = head.split(/\r\n?|\n/);
  const filled = lines.filter((line) => line.trim());
  return ["\t", ",", ";"].some((mark) => filled.filter((line) => line.includes(mark)).length >= 2)
    || (filled.length >= 3 && filled.every((line) => /^[^ \t]{1,40}[ \t]*$/.test(line)));
}

// ---- Its text ----

function readUtf16Mark(bytes) {
  // A page may leave the mark out: < and a zero.
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0x3c && bytes[1] === 0 && bytes[2] !== 0)) return "utf-16le";
  return (bytes[0] === 0xfe && bytes[1] === 0xff) || (bytes[0] === 0 && bytes[1] === 0x3c) ? "utf-16be" : "";
}

function decodeWebHead(bytes) {
  return new TextDecoder(readUtf16Mark(bytes) || "latin1").decode(bytes.subarray(0, WEB_HEAD_BYTES)).replace(/^\uFEFF/, "");
}

// The charset a page names in its <meta> or <?xml …?>, in lower case, or "". Not one that cannot be true: a page
// whose tags are read byte by byte is no UTF-16.
function readNamedCharset(head) {
  const named = (head.match(/<meta\b[^>]*?charset\s*=\s*["']?\s*([\w-]+)/i) || head.match(/^\s*<\?xml\b[^>]*?encoding\s*=\s*["']\s*([\w-]+)/i))?.[1].toLowerCase() || "";
  return /^(?:utf-?16|unicode|ucs)/.test(named) ? "" : named;
}

// Whether a text that reads as UTF-8 is that, though its page says it is Chinese: one or two characters of GBK can pass
// for UTF-8 by chance (隆 is C2 A1, ¡), but not as Chinese, and not as a letter inside a word (José, 20 °C).
function isTrueUtf8(text) {
  return !/[^\x00-\x7f]/.test(text) || /[\u0800-\uffff]/.test(text) || /[A-Za-z\d][\u0080-\u07ff]|[\u0080-\u07ff][A-Za-z\d]/.test(text);
}

// The text of a page. The charset a page names is often wrong (gb2312 written, UTF-8 saved), so UTF-8 comes first
// when every byte fits it, then the charset named, then the guess made for a CSV. chosen: the encoding picked on the
// page, or "auto".
function decodeWebPage(buffer, chosen = "auto") {
  const bytes = new Uint8Array(buffer);
  const mark = readUtf16Mark(bytes);
  if (mark) return new TextDecoder(mark).decode(bytes);
  if (chosen !== "auto") return new TextDecoder(chosen).decode(bytes);
  const named = readNamedCharset(decodeWebHead(bytes));
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!/^(?:gb|x-gbk|big5)/.test(named) || isTrueUtf8(text)) return text;
  } catch { /* not UTF-8 */ }
  // Western is what programs write that do not know: the guess tells it from Chinese.
  if (named && !/^(?:utf-?8|iso-?8859-1|latin-?1|windows-1252|us-ascii|ascii)$/.test(named)) {
    try {
      return new TextDecoder(/^gb/.test(named) ? "gb18030" : named).decode(bytes);
    } catch { /* a name no browser knows */ }
  }
  return new TextDecoder(guessCsvEncoding(bytes)).decode(bytes);
}

// The names HTML 4 gives U+00A0 to U+00FF, in order, and a few more.
const WEB_LATIN_ENTITIES = "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";
const WEB_GREEK_ENTITIES = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigmaf sigma tau upsilon phi chi psi omega";
const WEB_ENTITIES = new Map([
  ...WEB_GREEK_ENTITIES.split(" ").flatMap((name, index) => [
    [name, String.fromCharCode(0x3b1 + index)],
    [name[0].toUpperCase() + name.slice(1), String.fromCharCode(0x391 + index)]
  ]),
  ...WEB_LATIN_ENTITIES.split(" ").map((name, index) => [name, String.fromCharCode(160 + index)]),
  ...Object.entries({
    amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", euro: "\u20ac", ndash: "\u2013", mdash: "\u2014", lsquo: "\u2018", rsquo: "\u2019",
    ldquo: "\u201c", rdquo: "\u201d", sbquo: "\u201a", bdquo: "\u201e", hellip: "\u2026", bull: "\u2022", permil: "\u2030", trade: "\u2122",
    ensp: "\u2002", emsp: "\u2003", thinsp: "\u2009", zwnj: "\u200c", zwj: "\u200d", minus: "\u2212", le: "\u2264", ge: "\u2265", ne: "\u2260",
    asymp: "\u2248", larr: "\u2190", uarr: "\u2191", rarr: "\u2192", darr: "\u2193", infin: "\u221e", radic: "\u221a", sum: "\u2211",
    lsaquo: "\u2039", rsaquo: "\u203a", AMP: "&", LT: "<", GT: ">", QUOT: "\"", prime: "\u2032", Prime: "\u2033", dagger: "\u2020", Dagger: "\u2021",
    spades: "\u2660", clubs: "\u2663", hearts: "\u2665", diams: "\u2666", OElig: "\u0152", oelig: "\u0153", Scaron: "\u0160", scaron: "\u0161"
  })
]);

function decodeWebEntities(text) {
  if (!text.includes("&")) return text;
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z][a-z\d]{1,7}));?/gi, (all, decimal, hex, name) => {
    if (name) return WEB_ENTITIES.get(name) ?? all;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    // &#150; is meant as the dash of Windows-1252.
    if (code >= 128 && code < 160) return new TextDecoder("windows-1252").decode(new Uint8Array([code]));
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code < 0xe000) ? String.fromCodePoint(code) : "\ufffd";
  });
}

// Where a line ends inside a cell (<br>, <p>), while its text is put together: a character no page has.
const WEB_LINE_MARK = "\u0001";

// The text as a page shows it: blanks of the source as one, one \n where lines end, nothing around it. The full-width
// blank of Chinese is a character like any other, not a blank of the source.
function cleanWebText(pieces) {
  if (!pieces.length) return "";
  const text = decodeWebEntities(pieces.join("").replace(/[ \t\r\n\f]+/g, " ")).replace(/\u00a0/g, " ");
  // By hand: a pattern for blanks before a mark takes the square of the time on a long run of &nbsp;.
  return (text.includes(WEB_LINE_MARK) ? text.split(WEB_LINE_MARK).map(trimSpaces).filter(Boolean).join("\n") : text).trim();
}

// The end of a text from the piece start on, whole when it is short. A cell can hold a table for each line of a long
// list, and each of them asks for the text before it: reading all of it every time takes the square of the time.
function readWebTail(pieces, start) {
  for (let count = 32; pieces.length - start > count; count *= 2) {
    const text = cleanWebText(pieces.slice(-count));
    if (text.length > WEB_MAX_INNER_TEXT || count >= 1024) return text;
  }
  return cleanWebText(pieces.slice(start));
}

function hasWebText(pieces, start) {
  for (let index = start; index < pieces.length; index += 1) if (cleanWebText([pieces[index]])) return true;
  return false;
}

function trimSpaces(text) {
  let start = 0;
  let end = text.length;
  while (start < end && text[start] === " ") start += 1;
  while (end > start && text[end - 1] === " ") end -= 1;
  return text.slice(start, end);
}

// ---- A number held beside the one shown ----

// Excel writes the value a cell holds beside the text it shows, <td x:num="231760.5">231761</td>, and other programs
// leave the text out. The value held is read when the text is that number rounded, is empty, is the dash of a zero or
// the ##### of a column too narrow; what stands around the number (¥, 元, kg) stays. A date, a word or a number that does
// not fit stays as it is shown. A number may be written the German way, 1.234,5.
function readWebNumber(held, shown) {
  if (!WEB_HELD_NUMBER.test(held)) return shown;
  const value = Number(held);
  // x:num="00.45" is how Excel writes 0.45.
  const plain = held.replace(/^\+/, "").replace(/^(-?)0+(?=\d)/, "$1");
  if (shown === "" || /^#+$/.test(shown) || (/^[-\u2013\u2014]$/.test(shown) && value === 0)) return plain;
  const match = matchWebNumber(value, shown);
  if (!match) return shown;
  const { reading, target, parts: { before, after, exponent, percent, large, isNegative } } = match;
  // What is left of a sum that should be 0.
  const isZero = reading.number === 0 && target < 1e-12;
  // The same number, the same sign: as it is shown, with its separators.
  const isSame = isZero || (Math.abs(target - reading.number) <= target * 1e-14 && exponent === 0 && (value < 0) === isNegative);
  const isNumberText = (text) => toPlainNumber(text) !== null || Boolean(matchNumberWithUnit(text));
  // (5元) is a number no rule of the page reads, 第 003 名 is none.
  if (isSame && !reading.isGerman && (isNumberText(shown) || !WEB_MONEY_PREFIX.test(before) || /^0\d/.test(shown))) return shown;
  const number = isZero ? 0 : percent || large > 1 ? target : plain.replace(/^-/, "");
  const sign = value < 0 && !isZero ? "-" : "";
  // US$-5 is a number the page reads, -US$5 is not.
  return /[a-z]/i.test(before) ? `${before}${sign}${number}${after}` : `${sign}${before}${number}${after}`;
}

// How a text shows this value, rounded or not: { parts, target, reading }, target being the value on the scale of the text
// (percent, 万) without its sign; or null.
function matchWebNumber(value, shown) {
  const parts = splitWebNumber(shown);
  if (!parts) return null;
  const { exponent, percent, large } = parts;
  const target = percent || large > 1 ? Number((Math.abs(value) * (percent ? 100 : 1) / large).toPrecision(15)) : Math.abs(value);
  const scale = 10 ** exponent;
  const reading = parts.readings.find(({ number, decimals }) => Math.abs(target - number * scale) <= 0.5000001 * scale * 10 ** -decimals + target * 1e-14);
  return reading ? { parts, target, reading } : null;
}

// Whether a hidden text before the one shown is that number or date again, written to sort by: 0005000 before 5,000,
// 20240102 before 1 月 2 日. Half of one (2024- before 01-05) is a part of the text.
function isWebSortKey(hidden, shown) {
  if (WEB_HELD_NUMBER.test(hidden) && matchWebNumber(Number(hidden), shown)) return true;
  const numbers = (shown.match(/\d+/g) || []).map(Number);
  if (numbers.length < 2) return false;
  if (/^-?\d{7,13}$/.test(hidden) && isWebTimestamp(hidden, shown)) return true;
  const date = hidden.match(/^(\d{4})([-/.]?)(\d{1,2})\2(\d{1,2})(?:[T ]?([\d:.]+)Z?)?$/);
  if (!date) return false;
  const known = new Set([date[1], date[1].slice(2), date[3], date[4], ...(date[5] || "").split(/\D/)].filter(Boolean).map(Number));
  return numbers.every((number) => known.has(number));
}

// Whether the numbers of a date shown are the day of a timestamp, 1704153600 for 2024-01-02, wherever its clock stood;
// what is left over can only be a time.
function isWebTimestamp(hidden, shown) {
  // From 1970 on in seconds, 10 digits since 2001, or in thousandths. An older one, 631152000 of a birthday in 1990, may as
  // well be a code: then the year has to be there too.
  const seconds = hidden.replace("-", "").length > 10 ? Number(hidden) / 1000 : Number(hidden);
  const isUsual = /^(?:\d{10}|\d{13})$/.test(hidden);
  // Neither the thousandths of a second nor +08:00 is a part of the day.
  const numbers = (shown.replace(/(:\d{2})(?:[.,]\d+)?\s*(?:Z|[-+]\d{2}:?\d{2})?$/i, "$1").match(/\d+/g) || []).map(Number);
  return [-14, 0, 14].some((hours) => {
    const [year, month, day] = new Date((seconds + hours * 3600) * 1000).toISOString().slice(0, 10).split("-").map(Number);
    // What is left of the numbers without these, null when one of them is not there.
    const without = (...wanted) => {
      const rest = numbers.slice();
      return wanted.every((number) => rest.includes(number) && rest.splice(rest.indexOf(number), 1)) ? rest : null;
    };
    const isTime = (rest) => rest !== null && rest.length <= 3 && rest.every((number) => number < 60);
    if (isTime(without(year, month, day)) || without(year, month)?.length === 0) return true;
    if (isUsual && (isTime(without(year % 100, month, day)) || isTime(without(month, day)))) return true;
    // Without its number, the month can only be a word: Jan 2, 2024.
    return /[a-z]{3}/i.test(shown) && (without(year, day) || (isUsual && without(year % 100, day)))?.length === 0;
  });
}

// Nothing, ¥ or US$.
const WEB_MONEY_PREFIX = /^(?:[a-z]{0,3}[\u00a5\uffe5$\u20ac\u00a3])?$/i;

const WEB_LARGE_UNITS = new Map([["万", 1e4], ["亿", 1e8]]);
const WEB_HELD_NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

// A text with one number in it, as { readings, exponent, before, after, percent, large, isNegative }; null for any other.
// readings: { number, decimals, isGerman }, the usual way of writing first. before, after: what stands around it, without
// its sign: -5, 5-, (5), (5%), $ (5), ▲5.
function splitWebNumber(shown) {
  const text = shown.replace(/\u2212/g, "-").replace(/\uff05/g, "%").replace(/\uff0c/g, ",").replace(/\uff08/g, "(").replace(/\uff09/g, ")");
  const match = text.match(/^(\D*)(\d[\d.,'\u2019\s]*)(?:e([-+]?\d+))?(\D*)$/i);
  if (!match) return null;
  const [, , , exponent = "0"] = match;
  let [, front, written, , back] = match;
  // .5 is a number, No.5 is not one half.
  if (/(?:^|[^a-z])[.,]$/i.test(front)) {
    written = front.slice(-1) + written;
    front = front.slice(0, -1);
  }
  const inBrackets = front.includes("(") && back.includes(")");
  if (/[()]/.test(front + back) && !inBrackets) return null;
  const before = front.replace(/[-+(\s\u25b2\u25b3\u25bc\u25bd]/g, "");
  // A sign alone, beside a currency or in brackets; A-12 is a code.
  if (/[-+\u25b2\u25b3\u25bc\u25bd]/.test(front) && !WEB_MONEY_PREFIX.test(before)) return null;
  const core = written.trim();
  const readings = [];
  if (/^(?:\d+|\d{1,3}(?:[,'\u2019\s]\d{2,3})*[,'\u2019\s]\d{3})?(?:\.\d*)?$/.test(core)) {
    const usual = core.replace(/[^\d.]/g, "");
    readings.push({ number: Number(usual), decimals: (usual.split(".")[1] || "").length, isGerman: false });
  }
  if (/^(?:\d+|\d{1,3}(?:[.\s]\d{3})+)?,\d+$|^\d{1,3}(?:\.\d{3})+$/.test(core)) {
    const german = core.replace(/[.\s]/g, "").replace(",", ".");
    readings.push({ number: Number(german), decimals: (german.split(".")[1] || "").length, isGerman: true });
  }
  const space = /\s$/.test(written) ? " " : "";
  const after = `${space}${inBrackets ? back.replace(")", "") : back.replace(/-\s*$/, "")}`.trimEnd();
  const large = WEB_LARGE_UNITS.get(after.trim()[0]) || 1;
  return { readings, exponent: Number(exponent), before, after, percent: after.includes("%"), large, isNegative: inBrackets || /[-\u25b2\u25b3\u25bc\u25bd]/.test(front) };
}

// Whether a cell shows a number that is not the one it holds, and not a part of the date it holds either (2024 or
// 20240501 for 45413): then the one shown was read, and that is said.
function isWebNumberUnfit(held, shown) {
  if (!WEB_HELD_NUMBER.test(held) || Number(held) === 0) return false;
  const parts = splitWebNumber(shown);
  if (!parts || !parts.readings.length || readWebNumber(held, shown) !== shown) return false;
  const value = Number(held);
  const target = Math.abs(value) * (parts.percent ? 100 : 1) / parts.large;
  if (parts.readings.some(({ number }) => Math.abs(number * 10 ** parts.exponent - target) <= target * 1e-9 || (number === 0 && target < 1e-12))) return false;
  const digits = shown.replace(/\D/g, "");
  // 12 for noon.
  if (value < 1) return !(value > 0 && /^\d{1,2}$/.test(shown) && Number(digits) <= 59);
  if (value > 2958465) return true;
  const [year, month, day] = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000).toISOString().slice(0, 10).split("-");
  const dates = [year, year.slice(2), ""].flatMap((first) => [[month, day], [String(Number(month)), String(Number(day))]].flatMap(([m, d]) => [first, first + m, first + m + d, first + d]));
  return !dates.includes(digits);
}

// ---- The tables ----

const WEB_BLOCK_TAGS = new Set(["p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6"]);
const WEB_CELL_TAGS = new Set(["table", "tr", "td", "th", "br", "img", "input", "select"]);
const WEB_WORDLESS_INPUTS = /^(?:hidden|checkbox|radio|button|submit|reset|image|file|password|color|range)$/i;
// What is inside these is not shown as text and may hold a < that is no tag.
const WEB_RAW_TAGS = new Set(["script", "style", "title", "xml"]);

// The value of an attribute, or null. data-colspan is not colspan.
function readWebAttribute(attributes, pattern) {
  const match = attributes.match(pattern);
  return match ? decodeWebEntities((match[1] ?? match[2] ?? match[3]).trim()) : null;
}
const webAttribute = (name) => new RegExp(`(?:^|[\\s"'/])${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>"']+))`, "i");
const WEB_COLSPAN = webAttribute("colspan");
const WEB_ROWSPAN = webAttribute("rowspan");
const WEB_HELD = webAttribute("x:num");
const WEB_VALUE = webAttribute("value");
const WEB_TYPE = webAttribute("type");

function readWebSpan(attributes, pattern, most) {
  const value = parseInt(readWebAttribute(attributes, pattern), 10);
  // rowspan="0" reaches down to the end.
  return value === 0 && pattern === WEB_ROWSPAN ? most : Math.min(most, Math.max(1, value || 1));
}

// What a list to pick from shows: the option selected, else the first.
function readWebChoice(inner) {
  const options = [...inner.matchAll(/<option\b([^>]*)>([^<]*)/gi)];
  return (options.find(([, attributes]) => /(?:^|\s)selected\b/i.test(attributes)) || options[0])?.[2] || "";
}

const WEB_SUPERSCRIPTS = new Map([..."0123456789+-"].map((sign, index) => [sign, "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079\u207a\u207b"[index]]));

// Where the tag beginning at open ends: the first > that is not between quotes. A quote never closed is no quote.
function findWebTagEnd(html, open) {
  let end = html.indexOf(">", open);
  let from = open;
  while (end >= 0) {
    const quote = html.slice(from, end).match(/=\s*(["'])/);
    if (!quote) return end;
    const start = from + quote.index + quote[0].length;
    const close = html.indexOf(quote[1], start);
    if (close < 0) return end;
    if (close > end) end = html.indexOf(">", close);
    from = close + 1;
  }
  return end;
}

// Every table of a page, in order. rows: arrays of texts with holes where a cell is blank or covered; merges as SheetJS
// has them; width: its columns, blank ones too; headRows: how many rows at its top have only <th>; held: [shown, read]
// of each number read from x:num though another was shown; unfit: [shown, held] where the one shown was read; cut: cells
// longer than a workbook takes; title: what names a table inside a cell; before: the text since the last table beside it, its <caption> too.
// A table inside a cell: a small one is text of that cell (isInner), a table of data is one of its own, and when it is
// short also text of that cell. It stops after maxRows + 1 rows of one table.
function readWebTables(html, maxRows) {
  const tables = [];
  const open = [];
  let table = null;
  let between = [];
  let at = 0;
  // The text after the last table of data.
  let trailing = "";

  // What a table has said since the last table of data in it, and since the last table of any kind.
  const addSince = (outer, sinceData, sinceInner) => {
    outer.sinceData = `${outer.sinceData}\n${sinceData}`.trim().slice(-200);
    outer.sinceInner = `${outer.sinceInner}\n${sinceInner}`.trim().slice(-200);
  };
  const closeCell = () => {
    const cell = table?.cell;
    if (!cell) return;
    table.cell = null;
    // Any other hidden text is read: a note behind a link, or what Excel had no room to show.
    if (cell.hiddenEnd && !cell.hasInner) {
      const hidden = cleanWebText(cell.pieces.slice(0, cell.hiddenEnd));
      const seen = cleanWebText(cell.pieces.slice(cell.hiddenEnd));
      if (isWebSortKey(hidden, seen)) {
        cell.pieces.splice(0, cell.hiddenEnd);
        // 5 before -5.00 sorts by the size alone: it is not the number held.
        if (Number(hidden) < 0 || !splitWebNumber(seen)?.isNegative) cell.held ??= hidden;
      }
    }
    const shown = cleanWebText(cell.pieces);
    let value = shown;
    if (cell.held !== null) {
      value = readWebNumber(cell.held, shown);
      if (shown !== "" && value !== shown) table.held.push([shown, value]);
      else if (isWebNumberUnfit(cell.held, shown)) table.unfit.push([shown, cell.held]);
    } else if (value.startsWith("=\"")) {
      // ="000651", how a program keeps the zeros of a code in Excel.
      value = value.replace(/^="([^"]*)"$/, "$1");
    }
    // &#13;&#10; is one line break.
    if (value.includes("\r")) value = value.replace(/\r\n/g, "\n");
    if (value.length > WEB_MAX_CELL_TEXT) {
      table.cut += 1;
      // Not in the middle of a character of two units.
      value = value.slice(0, WEB_MAX_CELL_TEXT).replace(/[\ud800-\udbff]$/, "");
    }
    if (value !== "") {
      table.rows[cell.row][cell.column] = value;
      if (cell.hasInner && !cell.hasOwn) table.borrowed.push([cell.row, cell.column]);
    }
    // Excel lets a blank run of cells span without merging them.
    if (cell.merge && (value !== "" || !cell.isLoose)) table.merges.push(cell.merge);
    if (table.sinceData !== null) {
      addSince(table, cell.hasInner ? cleanWebText(cell.pieces.slice(cell.dataEnd)) : value, cell.hasInner ? cleanWebText(cell.pieces.slice(cell.innerEnd)) : value);
    }
  };
  const openRow = () => {
    if (table.rows.at(-1)?.length) table.filledRow = table.rows.length - 1;
    table.rows.push([]);
    table.column = 0;
    table.isRowOpen = true;
  };
  const openCell = (name, attributes) => {
    // After </tr> a cell begins a row, though no <tr> says so.
    if (!table.isRowOpen) openRow();
    const row = table.rows.length - 1;
    if (name === "th") {
      if (table.headRows === row && table.column === 0) table.headRows = row + 1;
    } else if (table.headRows > row) table.headRows = row;
    // busy[column]: the first row a cell above does not cover.
    while (table.busy[table.column] > row) table.column += 1;
    const { column } = table;
    if (column >= WEB_MAX_COLUMNS) return;
    const hasSpan = /span/i.test(attributes);
    const columns = hasSpan ? Math.min(readWebSpan(attributes, WEB_COLSPAN, WEB_MAX_COLUMNS), WEB_MAX_COLUMNS - column) : 1;
    const rows = hasSpan ? readWebSpan(attributes, WEB_ROWSPAN, WEB_MAX_ROWSPAN) : 1;
    for (let index = column; index < column + columns; index += 1) table.busy[index] = Math.max(table.busy[index] || 0, row + rows);
    table.column = column + columns;
    if (table.column > table.width) table.width = table.column;
    table.cell = {
      row,
      column,
      pieces: [],
      held: attributes.includes(":") ? readWebAttribute(attributes, WEB_HELD) : null,
      merge: columns > 1 || rows > 1 ? { s: { r: row, c: column }, e: { r: row + rows - 1, c: column + columns - 1 } } : null,
      isLoose: /mso-ignore:\s*colspan/i.test(attributes),
      isSuper: false,
      // { name, depth } of the element that hides the start of the text, and where that ends.
      hiding: null,
      hiddenEnd: 0,
      // Where the last table inside ends, and the last one of data; whether the cell has text of its own beside them.
      hasInner: false,
      innerEnd: 0,
      dataEnd: 0,
      hasOwn: false
    };
  };
  const openTable = () => {
    const outer = table;
    let before;
    let gap;
    let place = null;
    let title = "";
    let isTitleBeside = false;
    if (outer) {
      const textFrom = (start) => (outer.cell ? cleanWebText(outer.cell.pieces.slice(start)) : "");
      const own = textFrom(outer.cell?.innerEnd);
      if (own) outer.cell.hasOwn = true;
      // Above the first one: the last row with a text.
      const above = outer.sinceData ?? ((outer.rows.at(-1)?.length ? outer.rows.at(-1) : outer.rows[outer.filledRow]) || []).filter(Boolean).join("\n").slice(-200);
      const since = outer.cell ? readWebTail(outer.cell.pieces, outer.cell.dataEnd) : "";
      before = `${above}\n${since}`.trim();
      gap = `${outer.sinceInner || ""}\n${own}`.trim();
      place = { outer: outer.index, row: outer.cell?.row ?? -1, column: outer.cell?.column ?? -1 };
      if (outer.cell) {
        title = since;
        isTitleBeside = !title && outer.rows[outer.cell.row].slice(0, outer.cell.column).some(Boolean);
        if (!title) title = readWebTitle(outer);
        // What names the table around it, when that holds only this one so far.
        if (!title && outer.place && !outer.dataRows.length) ({ title, isTitleBeside } = outer);
      }
    } else {
      before = cleanWebText(between);
      gap = before;
      between = [];
    }
    table = {
      index: tables.length, rows: [], merges: [], width: 0, headRows: 0, held: [], unfit: [], cut: 0, before, gap, place, title, isTitleBeside, isInner: false, isPart: false, parts: 0,
      busy: [], column: 0, isRowOpen: false, cell: null, loose: [], dataRows: [], firstRows: [], borrowed: [], short: [], innerRows: 0, sinceInner: null, sinceData: null, filledRow: -1
    };
    tables.push(table);
    open.push(table);
  };
  const closeTable = () => {
    closeCell();
    const inner = table;
    const depth = open.length;
    open.pop();
    table = open[open.length - 1] || null;
    if (inner.loose.length) ["before", "gap"].forEach((name) => { inner[name] = [inner[name], cleanWebText(inner.loose)].filter(Boolean).join("\n"); });
    if (inner.loose.length && inner.place) inner.title = cleanWebText(inner.loose);
    // Around a table with more rows than its own, a table that is one of data only by the small ones inside it lays out
    // the page.
    if (inner.innerRows > inner.rows.length && inner.borrowed.length && inner.rows.filter((row) => countWebCells(row) >= 2).length < 3) {
      const own = inner.rows.map((row) => row.slice());
      inner.borrowed.forEach(([row, column]) => delete own[row][column]);
      inner.isLayout = !isWebDataTable({ rows: own });
    }
    // Short tables of data inside, read into cells too, when their cell says nothing else and another one of the row
    // does: a person beside the ways to reach them. Else the row lays out the page.
    if (inner.short.length && isWebDataTable(inner)) {
      const short = inner.short.filter(({ row, column }) => inner.rows[row][column] === undefined && inner.rows[row].some((value) => value));
      // Of a few rows without names of columns, and one in every other row or more: a part of the row, not a table to offer
      // too.
      const isUsual = short.length >= 2 && short.length * 2 >= inner.rows.length - 1;
      short.forEach(({ row, column, text, source }) => {
        inner.rows[row][column] = [inner.rows[row][column], text].filter(Boolean).join("\n");
        // Two in one cell with the same first row are pages of one.
        const isAlone = inner.firstRows.filter((first) => first.row === row && first.column === column && first.text === webRowText(source.rows[0])).length === 1;
        source.isPart = isUsual && isAlone && source.rows.length <= WEB_MAX_PART_ROWS && (source.rows.length < 3 || !hasOwnWebHeader(source));
        if (source.isPart) inner.parts += 1 + source.parts;
        addWebFigures(inner, source);
      });
    }
    const isData = isWebDataTable(inner);
    // What a table that lays out the page says at its end stands before the next one.
    if (!table && inner.innerRows && inner.sinceData) between.push(inner.sinceData.replace(/&/g, "&amp;").replace(/\n/g, WEB_LINE_MARK), WEB_LINE_MARK);
    if (isData) trailing = inner.sinceData || "";
    else trailing = `${trailing}\n${inner.sinceData ?? joinWebRows(inner.rows, WEB_MAX_INNER_TEXT) ?? ""}`.trim().slice(-200);
    if (table) {
      const isDeep = depth > WEB_MAX_INNER_DEPTH;
      table.sinceInner = "";
      if (isData || table.sinceData === null) table.sinceData = "";
      if (isData) table.innerRows = Math.max(table.innerRows, inner.rows.length);
      if (table.cell && !isDeep) {
        // The text as it was read, numbers of x:num and the text of the tables inside too.
        const text = joinWebRows(inner.rows, isData ? WEB_MAX_INNER_TEXT : Infinity);
        if (isData) {
          table.dataRows[table.cell.column] = table.cell.row;
          table.firstRows.push({ row: table.cell.row, column: table.cell.column, text: webRowText(inner.rows[0]) });
          if (text !== null) table.short.push({ row: table.cell.row, column: table.cell.column, text, source: inner });
        } else {
          inner.isInner = true;
          addWebFigures(table, inner);
          if (text) table.cell.pieces.push(WEB_LINE_MARK, text.replace(/&/g, "&amp;").replace(/\n/g, WEB_LINE_MARK), WEB_LINE_MARK);
          else if (table.cell.pieces.at(-1) !== WEB_LINE_MARK) table.cell.pieces.push(WEB_LINE_MARK);
        }
      }
      if (table.cell) {
        table.cell.hasInner = true;
        table.cell.innerEnd = table.cell.pieces.length;
        if (isData) table.cell.dataEnd = table.cell.innerEnd;
      }
    }
    ["busy", "cell", "loose", "dataRows", "firstRows", "borrowed", "short", "filledRow"].forEach((name) => delete inner[name]);
  };
  const readHiding = (cell, name, tag, isClose) => {
    const { hiding } = cell;
    if (hiding) {
      if (name !== hiding.name) return;
      hiding.depth += isClose ? -1 : 1;
      if (hiding.depth) return;
      cell.hiding = null;
      cell.hiddenEnd = cell.pieces.length;
    } else if (!isClose && /display\s*:\s*none/i.test(tag) && !WEB_CELL_TAGS.has(name) && !hasWebText(cell.pieces, cell.hiddenEnd)) {
      cell.hiding = { name, depth: 1 };
    }
  };
  const addText = (text) => {
    if (table?.cell) {
      // 2189<sup>1</sup> is not 21891; a number that is raised as a whole is itself.
      const isRaised = table.cell.isSuper && /^\s*[-+]?\d+\s*$/.test(text) && hasWebText(table.cell.pieces, 0);
      table.cell.pieces.push(isRaised ? text.trim().replace(/./g, (sign) => WEB_SUPERSCRIPTS.get(sign)) : text);
      if (table.cell.hasInner && /\S/.test(text)) table.cell.hasOwn = true;
    } else if (!table) between.push(text);
    else if (/\S/.test(text)) {
      table.loose.push(text);
      if (table.sinceData !== null) addSince(table, cleanWebText([text]), cleanWebText([text]));
    }
  };

  while (at < html.length) {
    const mark = html.indexOf("<", at);
    const end = mark < 0 ? html.length : mark;
    if (end > at) addText(html.slice(at, end));
    if (mark < 0) break;
    if (html.startsWith("<!--", mark)) {
      const close = html.indexOf("-->", mark + 4);
      at = close < 0 ? html.length : close + 3;
      continue;
    }
    if (!/[a-z/!?]/i.test(html[mark + 1] || "")) {
      // A lone < is text.
      if (table?.cell) table.cell.pieces.push("<");
      at = mark + 1;
      continue;
    }
    const close = findWebTagEnd(html, mark);
    if (close < 0) break;
    at = close + 1;
    const isClose = html[mark + 1] === "/";
    const tag = html.slice(mark + (isClose ? 2 : 1), close);
    const name = tag.match(/^[a-z][a-z\d:]*/i)?.[0].toLowerCase() || "";
    if (table?.cell) readHiding(table.cell, name, tag, isClose);
    if ((WEB_RAW_TAGS.has(name) || name === "select" || name === "textarea") && !isClose) {
      const rest = new RegExp(`</${name}\\b`, "gi");
      rest.lastIndex = at;
      const stop = rest.exec(html)?.index ?? html.length;
      if (table?.cell && name === "select") addText(readWebChoice(html.slice(at, stop)));
      if (table?.cell && name === "textarea") addText(html.slice(at, stop).replace(/</g, "&lt;"));
      at = stop;
    } else if (name === "table") {
      if (!isClose) openTable();
      else if (table) closeTable();
    } else if (table && name === "tr") {
      closeCell();
      if (isClose) table.isRowOpen = false;
      else openRow();
      if (table.rows.length > maxRows) break;
    } else if (table && (name === "td" || name === "th")) {
      closeCell();
      if (!isClose) openCell(name, tag.slice(2));
      if (table.rows.length > maxRows) break;
    } else if (table?.cell && name === "sup") {
      table.cell.isSuper = !isClose;
    } else if (table?.cell && name === "input" && !WEB_WORDLESS_INPUTS.test(readWebAttribute(tag, WEB_TYPE) || "")) {
      addText((readWebAttribute(tag, WEB_VALUE) || "").replace(/&/g, "&amp;"));
    } else if (name === "br" || WEB_BLOCK_TAGS.has(name)) {
      if (!table) between.push(WEB_LINE_MARK);
      else if (table.cell && (name === "br" || table.cell.pieces.length)) table.cell.pieces.push(WEB_LINE_MARK);
    }
  }
  while (table) closeTable();
  tables.trailing = `${trailing}\n${cleanWebText(between)}`.trim();
  return tables;
}

const countWebCells = (row) => row.reduce((count) => count + 1, 0);

// The texts of a table as one, a line for each row; null when it is longer than most.
function joinWebRows(rows, most) {
  const lines = [];
  let length = 0;
  for (const row of rows) {
    const line = row.filter(Boolean).join(" ");
    length += line.length;
    if (length > most) return null;
    if (line) lines.push(line);
  }
  return lines.join("\n");
}

// What is said of the numbers and texts of a table goes with them into another one.
function addWebFigures(target, { held, unfit, cut }) {
  held.forEach((pair) => target.held.push(pair));
  unfit.forEach((pair) => target.unfit.push(pair));
  target.cut += cut;
}

// What names a table that a cell of outer is about to hold: the text left of it, else the one above it in the same column,
// or alone in its row; nothing when a table of data stands between.
function readWebTitle({ rows, cell: { row, column }, dataRows, filledRow }) {
  if (dataRows[column] === row) return "";
  const beside = rows[row].slice(0, column).filter(Boolean).pop();
  if (beside) return beside.includes("\n") ? "" : beside;
  // The last row above with a text, unless a table of data stands in it or below it.
  if (filledRow <= Math.max(-1, ...dataRows.filter((at) => at !== undefined && at < row))) return "";
  const texts = rows[filledRow].filter(Boolean);
  return texts.length === 1 ? texts[0] : rows[filledRow][column] || "";
}

// At least two rows, one of them with two cells, or a long list in one column. A title, 单位 or 资料来源 is often a table of
// its own. Not a table that only lays out the page.
function isWebDataTable({ rows, isLayout }) {
  if (isLayout || rows.length < 2) return false;
  let filled = 0;
  let isWide = false;
  for (const row of rows) {
    const count = countWebCells(row);
    if (count) filled += 1;
    if (count >= 2) isWide = true;
    if (filled >= (isWide ? 2 : WEB_MIN_LIST_ROWS)) return true;
  }
  return false;
}

// 续表, （续表一）, Continued.
const WEB_CONTINUED_TEXT = /^(?:[（(]?\s*(?:续\s*表|續\s*表|接上表|continued)\s*[\d一二三四五六七八九十]*\s*[）)]?)?$/i;
// 第 1 页 共 2 页, Page 1 of 2.
const WEB_PAGE_NUMBER = /^(?:第\d+[页頁]|共\d+[页頁]|page\d+(?:of\d+)?|[\/,，、|-])+$/i;
// 续表 or a page number: no title.
const isWebPageNote = (text) => WEB_CONTINUED_TEXT.test(text) || WEB_PAGE_NUMBER.test(text.replace(/\s+/g, ""));
const WEB_PAGE_AT = /(?:第|page)(\d+)/gi;
const WEB_PAGE_TOTAL = /(?:共|of)(\d+)/gi;

// Whether what stands between two tables of the same header says that the second goes on: nothing, 续表, or page numbers
// that fit. first: what stands above the first page; pages: how many there are so far. 第 1 页 共 1 页 is a whole of its own.
function isWebContinued(between, first = "", pages = 1) {
  const text = between.replace(/\s+/g, " ").trim();
  if (WEB_CONTINUED_TEXT.test(text)) return true;
  const compact = text.replace(/ /g, "");
  if (!WEB_PAGE_NUMBER.test(compact)) return false;
  const numbersOf = (source, pattern) => [...source.matchAll(pattern)].map((match) => Number(match[1]));
  const numbers = numbersOf(compact, WEB_PAGE_AT);
  const totals = numbersOf(compact, WEB_PAGE_TOTAL);
  if (totals.some((total) => total <= pages)) return false;
  if (numbers.length === 2) return numbers[0] === pages && numbers[1] === pages + 1;
  // One number is above this page, or below the last one: then only with how many there are (each report of one page may
  // say 第 1 页), and not when the first page has its number above it.
  const isAbove = numbersOf(first.replace(/\s+/g, ""), WEB_PAGE_AT).length > 0;
  return numbers.length === 1 && (numbers[0] === pages + 1 || (numbers[0] === pages && totals.length > 0 && !isAbove));
}

const isWebNumberText = (text) => /^[-+(]?[\u00a5\uffe5$\u20ac\u00a3]?\d[\d,]*(?:\.\d+)?%?\)?$/.test(text);
// A number that is not a name of a column: 2023 is a year, 1 to 31 are days.
function isWebFigure(text) {
  if (!isWebNumberText(text)) return false;
  return !/^\d{1,4}$/.test(text) || !(Number(text) <= 31 || (Number(text) >= 1900 && Number(text) <= 2100));
}
const hasWebFigure = (row) => row.some(isWebFigure);

// What a text may be under a name of a column: "figure", "small" (1 to 31), "year" or "date"; "" for words.
function readWebKind(text = "") {
  if (/^\d{4}\s*[-/.\u5e74]\s*\d{1,2}(?:\s*[-/.\u6708]\s*\d{1,2}(?:\s*\u65e5)?|\s*\u6708)?(?:\s+[\d:]+)?$/.test(text)) return "date";
  if (!isWebNumberText(text)) return "";
  if (isWebFigure(text)) return "figure";
  return Number(text) <= 31 ? "small" : "year";
}

// Whether a word of the first row comes again below it, as √ or 北京 does and the name of a column does not.
function hasRepeatedWord([first, ...rest]) {
  return first.some((text, column) => !readWebKind(text) && rest.slice(0, 50).some((row) => row[column] === text));
}

// Whether the first row of a table names its columns: words above numbers, days, years or codes in a row, or numbers above
// something else.
function hasOwnWebHeader({ rows }) {
  const [first] = rows;
  if (hasRepeatedWord(rows)) return false;
  const kinds = Array.from(first, (text) => readWebKind(text));
  if (!kinds.some(Boolean)) return rows.slice(1, 21).some((row) => row.some((text, column) => first[column] && readWebKind(text)));
  const numbers = first.filter((text, column) => kinds[column] && kinds[column] !== "date").map(Number);
  if (numbers.length >= 2 && numbers.every((number, index) => !index || number === numbers[index - 1] + 1)) return true;
  // The same kind below, a number or a date: a row of data like the others.
  const isDate = (kind) => kind === "date";
  return rows.length > 1 && !kinds.some((kind, column) => {
    if (!kind) return false;
    const below = readWebKind(rows.slice(1, 21).find((row) => row[column])?.[column]);
    return below && isDate(kind) === isDate(below) && !(kind === "year" && below === "figure");
  });
}

// Whether a table is only the header of the next one, as pages do whose header stays while the rows scroll: nothing
// between them, the same width (a blank cell more over the scroll bar), names above a table that has none. The names are
// all <th>, or one full row above a row with a number, a date or a word
// that comes again. previous: the table above; a row under its last page is
// its foot, not a header.
function isWebHeaderOf(table, next, previous, places) {
  const [row] = table.rows;
  const width = table.rows.reduce((most, cells) => Math.max(most, cells.length), 0);
  if (!next || next.gap || (next.rows.length < 2 && table.headRows < table.rows.length) || table.rows.length > WEB_MAX_HEADER_ROWS || width < 2 || (table.width !== next.width && width !== next.width)) return false;
  if (next.headRows || table.rows.some((cells) => hasWebFigure(cells) || cells.some((text) => /[:\uff1a]/.test(text))) || hasOwnWebHeader(next)) return false;
  if (previous && !table.gap && previous.place?.outer === table.place?.outer && previous.width === table.width && !previous.rows.slice(0, 5).some((cells) => webRowText(cells) === webRowText(row))) return false;
  if (isWebBeside(table, next, places)) return false;
  if (table.headRows === table.rows.length) return true;
  return table.rows.length === 1 && countWebCells(row) === width && (next.rows[0].some((text) => readWebKind(text)) || hasRepeatedWord(next.rows));
}

// Two tables side by side: followed out to the table that holds both, they are in different columns of it. places: the
// place of every table of the page, by index; a table comes after the one around it.
function isWebBeside(a, b, places) {
  let [first, second] = [a.place, b.place];
  while (first && second && first.outer !== second.outer) {
    if (first.outer > second.outer) first = places[first.outer];
    else second = places[second.outer];
  }
  return Boolean(first && second) && first.column !== second.column;
}

const webRowText = (row) => JSON.stringify(Array.from(row || [], (value) => value ?? ""));

// The rows of a table put under those of the one above, without its first ones.
function addWebRows(above, source, skipped) {
  const { rows, merges } = source;
  const shift = above.rows.length - skipped;
  rows.slice(skipped).forEach((row) => above.rows.push(row));
  merges.filter(({ s }) => s.r >= skipped).forEach(({ s, e }) => above.merges.push({ s: { r: s.r + shift, c: s.c }, e: { r: e.r + shift, c: e.c } }));
  addWebFigures(above, source);
}

// The tables that hold something, each header put on top of its rows. What stood before a blank table stands before the
// next one. A small table inside a cell goes: the cell has its text.
function placeWebHeaders(tables, places) {
  const filled = [];
  let carried = "";
  tables.forEach((table) => {
    const before = [carried, table.before].filter(Boolean).join("\n").slice(-WEB_MAX_INNER_TEXT);
    const gap = [carried, table.gap].filter(Boolean).join("\n").slice(-WEB_MAX_INNER_TEXT);
    const isBlank = !table.rows.some((row) => row.length);
    carried = isBlank ? before : "";
    if (!isBlank && !table.isPart) filled.push({ ...table, before, gap });
  });
  const placed = [];
  for (let index = 0; index < filled.length; index += 1) {
    const table = filled[index];
    if (isWebHeaderOf(table, filled[index + 1], placed.at(-1), places)) {
      index += 1;
      addWebRows(table, filled[index], 0);
      Object.assign(table, { isInner: filled[index].isInner, isLayout: filled[index].isLayout, hasHeaderAbove: true, parts: filled[index].parts, place: filled[index].place });
    }
    placed.push(table);
  }
  return placed.filter((table) => !table.isInner || isWebDataTable(table));
}

// The rows at the top of a table that are its header, for telling a header written again: down to the first row with
// two cells, and the rows its merged cells reach.
function countWebHeaderRows({ rows, merges }) {
  let count = rows.findIndex((row) => countWebCells(row) >= 2) + 1;
  for (let reach = 0; reach !== count;) {
    reach = count;
    count = merges.reduce((most, { s, e }) => (s.r < reach ? Math.max(most, e.r + 1) : most), count);
  }
  return Math.min(count, rows.length);
}

// How many rows of next are the header of table written again, 0 when it does not begin with it. A row under names
// that span columns (收入 over 上年, 本年) is of the header too, when both tables have it.
function countRepeatedHeader(table, next) {
  let count = countWebHeaderRows(table);
  const isSame = (index) => index < table.rows.length && index < next.rows.length && webRowText(table.rows[index]) === webRowText(next.rows[index]) && !hasWebFigure(next.rows[index]);
  if (!count || countWebHeaderRows(next) !== count) return 0;
  for (let index = 0; index < count; index += 1) if (!isSame(index)) return 0;
  while (isSame(count) && table.merges.some(({ s, e }) => s.r === count - 1 && e.c > s.c)) count += 1;
  return next.rows.length > count ? count : 0;
}

// A table cut into pages joined again: the same header and the same width as the table before it, with nothing or
// only 续表 between them. Its rows go on under the first one, without the header; pages counts them.
function joinWebPages(tables, places) {
  const joined = [];
  const widthOf = ({ rows }) => rows.reduce((width, row) => Math.max(width, row.length), 0);
  let last = null;
  let lastWidth = 0;
  tables.forEach((table) => {
    if (!isWebDataTable(table)) {
      // A table that only says 续表 is between two pages too.
      if (last && isWebContinued([table.before, ...table.rows.flat()].filter(Boolean).join(" "), last.before, last.pages)) return;
      last = null;
      joined.push(table);
      return;
    }
    const width = widthOf(table);
    const header = last && width === lastWidth && isWebContinued(table.before, last.before, last.pages) && !isWebBeside(last, table, places) ? countRepeatedHeader(last, table) : 0;
    if (header) {
      addWebRows(last, table, header);
      last.pages += 1;
      last.parts += table.parts;
      last.place = table.place;
      return;
    }
    last = table;
    lastWidth = width;
    joined.push(table);
  });
  return joined;
}

// ---- The page as a whole ----

// { tables, names, left, leftText, more, problem }: the tables to offer, each with pages and position, its place among
// them on the page, and the worksheet names the page has for them, or null; left: how many small tables are not offered,
// leftText the text of the first one; more: how many tables are not offered because there are too many. problem when
// there is no table: "frames" for the page Excel saves beside a folder that holds the tables, else "none", with title.
function readWebPage(html, maxRows) {
  const read = readWebTables(html, maxRows);
  const places = read.map(({ place }) => place);
  const placed = placeWebHeaders(read, places).map((table) => ({ ...table, pages: 1 }));
  // A page that names every table means them as they are: 1月 and 2月 are not one.
  const apart = readWebSheetNames(html, placed.filter(isWebDataTable).length);
  const all = apart && apart.length > 1 ? placed : joinWebPages(placed, places);
  const data = all.filter(isWebDataTable);
  if (!all.length) {
    return {
      tables: [],
      problem: /<frame\b[^>]*\bsrc\b|<x:WorksheetSource\b/i.test(html) ? "frames" : "none",
      title: cleanWebText([html.match(/<title[^>]*>([^<]{1,200})/i)?.[1] || ""]).slice(0, 60)
    };
  }
  // What stands above a table: the last line of the text there, or a small table that is its title, one cell in a row.
  all.forEach((table, index) => {
    const above = all[index - 1];
    const isTitle = above && !table.before && !table.place && !above.place && !isWebDataTable(above) && above.rows.every((row) => countWebCells(row) <= 1);
    const text = isTitle ? above.rows.flat().filter(Boolean).pop() : table.place ? table.title : table.before;
    const title = text.split("\n").pop().replace(/\s+/g, " ").trim();
    table.title = isWebPageNote(title) ? "" : title;
  });
  const offered = (data.length ? data : all).map((table, position) => ({ ...table, position }));
  // Nothing above the first, a line above each other one and one after the last: the lines may stand below their tables.
  // Not so for one that stands left of its table.
  if (!offered[0].title && read.trailing && read.trailing.length <= WEB_MAX_TITLE && !isWebPageNote(read.trailing)) offered.forEach((table) => { if (!table.isTitleBeside) table.title = ""; });
  const names = readWebSheetNames(html, offered.length);
  const tables = offered.length > WEB_MAX_TABLES
    ? offered.slice().sort((a, b) => b.rows.length - a.rows.length || a.position - b.position).slice(0, WEB_MAX_TABLES).sort((a, b) => a.position - b.position)
    : offered;
  const left = data.length ? all.filter((table) => !isWebDataTable(table)) : [];
  return { tables, names, left: left.length, leftText: left[0]?.rows.flat().find(Boolean) || "", more: offered.length - tables.length };
}

// The worksheet names (<x:ExcelWorksheet><x:Name>课表</x:Name>; Print_Titles is an <x:Name> too, of a range), when there
// is one for every table and a workbook takes them all.
function readWebSheetNames(html, count) {
  const names = [...html.matchAll(/<x:ExcelWorksheet>\s*<x:Name>([^<]{1,200})<\/x:Name>/gi)].map((match) => cleanWebText([match[1]]));
  const isTaken = new Set(names.map((name) => name.toLowerCase()));
  const isGood = (name) => name && name.length <= 31 && !/[\\/?*[\]:\n]/.test(name) && !/^'|'$/.test(name);
  return names.length === count && isTaken.size === count && names.every(isGood) ? names : null;
}
