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
// One column is a table worth a worksheet from this many rows on; shorter, it is notes.
const WEB_MIN_LIST_ROWS = 20;
// The longest table, as text, that is also read into the cell around it.
const WEB_MAX_INNER_TEXT = 1000;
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
    || (filled.length >= 3 && filled.every((line) => /^\S{1,40}\s*$/.test(line)));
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
  const parts = splitWebNumber(shown);
  if (!parts) return shown;
  const { before, after, exponent, percent, large, isNegative } = parts;
  const target = percent || large > 1 ? Number((Math.abs(value) * (percent ? 100 : 1) / large).toPrecision(15)) : Math.abs(value);
  const scale = 10 ** exponent;
  const reading = parts.readings.find(({ number, decimals }) => Math.abs(target - number * scale) <= 0.5000001 * scale * 10 ** -decimals + target * 1e-14);
  // What is left of a sum that should be 0.
  if (!reading || (reading.number === 0 && target < 1e-12)) return shown;
  // The same number, the same sign: as it is shown, with its separators.
  if (!reading.isGerman && exponent === 0 && Math.abs(target - reading.number) <= target * 1e-14 && (value < 0) === isNegative) return shown;
  return `${value < 0 ? "-" : ""}${before}${percent || large > 1 ? target : plain.replace(/^-/, "")}${after}`;
}

const WEB_LARGE_UNITS = new Map([["万", 1e4], ["亿", 1e8]]);
const WEB_HELD_NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

// A text with one number in it, as { readings, exponent, before, after, percent, large, isNegative }; null for any other.
// readings: { number, decimals, isGerman }, the usual way of writing first. before, after: what stands around it, without
// its sign.
function splitWebNumber(shown) {
  const text = shown.replace(/\u2212/g, "-").replace(/\uff05/g, "%").replace(/\uff0c/g, ",");
  const match = text.match(/^([^\d.,]*)(\d[\d.,'\u2019\s]*|[.,]\d+)(?:e([-+]?\d+))?(\D*)$/i);
  if (!match) return null;
  const [, front, written, exponent = "0", back] = match;
  const before = front.replace(/[-+(\s]/g, "");
  // A sign beside a currency or alone; A-12 is a code.
  if (before !== front.trim() && !/^[\u00a5\uffe5$\u20ac\u00a3]?$/.test(before)) return null;
  const core = written.trim();
  const readings = [];
  const usual = core.replace(/[,'\u2019\s]/g, "");
  if (/^(?:\d+\.?\d*|\.\d+)$/.test(usual)) readings.push({ number: Number(usual), decimals: (usual.split(".")[1] || "").length, isGerman: false });
  if (/^(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d*,\d+)$/.test(core)) {
    const german = core.replace(/\./g, "").replace(",", ".");
    readings.push({ number: Number(german), decimals: (german.split(".")[1] || "").length, isGerman: true });
  }
  const isNegative = /[-(]/.test(front);
  const space = /\s$/.test(written) ? " " : "";
  const after = `${space}${back}`.replace(/^(\s*)\)/, "$1").trimEnd();
  const large = WEB_LARGE_UNITS.get(after.trim()[0]) || 1;
  return { readings, exponent: Number(exponent), before, after, percent: after.includes("%"), large, isNegative };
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
  if (value < 1 || value > 2958465) return true;
  const [year, month, day] = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000).toISOString().slice(0, 10).split("-");
  const digits = shown.replace(/\D/g, "");
  return ![year, month, day, year.slice(2), year + month, year + month + day, year.slice(2) + month + day, month + day, String(Number(month)), String(Number(day))].includes(digits);
}

// ---- The tables ----

const WEB_BLOCK_TAGS = new Set(["p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6"]);
const WEB_CELL_TAGS = new Set(["table", "tr", "td", "th", "br", "img", "input", "select"]);
// What is inside these is not shown as text and may hold a < that is no tag.
const WEB_RAW_TAGS = new Set(["script", "style", "title", "textarea", "xml"]);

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

const WEB_SUPERSCRIPTS = "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079";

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
// longer than a workbook takes; before: the text since the last table beside it, its <caption> too.
// A table inside a cell: a small one is text of that cell (isInner), a table of data is one of its own, and when it is
// short also text of that cell. It stops after maxRows + 1 rows of one table.
function readWebTables(html, maxRows) {
  const tables = [];
  const open = [];
  let table = null;
  let between = [];
  let at = 0;

  const closeCell = () => {
    const cell = table?.cell;
    if (!cell) return;
    table.cell = null;
    // A hidden text at the start with one to see after it is a key to sort by: 0005000 before 5000. Hidden at the end it
    // is what Excel had no room to show, and hidden alone it is all there is.
    if (cell.hiddenEnd && cleanWebText(cell.pieces.slice(cell.hiddenEnd))) cell.pieces.splice(0, cell.hiddenEnd);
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
    if (value.length > WEB_MAX_CELL_TEXT) {
      table.cut += 1;
      // Not in the middle of a character of two units.
      value = value.slice(0, WEB_MAX_CELL_TEXT).replace(/[\ud800-\udbff]$/, "");
    }
    if (value !== "") {
      table.rows[cell.row][cell.column] = value;
      if (cell.innerEnd && !cell.hasOwn) table.borrowed.push([cell.row, cell.column]);
    }
    // Excel lets a blank run of cells span without merging them.
    if (cell.merge && (value !== "" || !cell.isLoose)) table.merges.push(cell.merge);
    if (table.sinceInner !== null) table.sinceInner = `${table.sinceInner} ${cell.innerEnd ? cleanWebText(cell.pieces.slice(cell.innerEnd)) : shown}`.trim().slice(0, 200);
    if (open.length > 1 && open.length <= WEB_MAX_INNER_DEPTH) {
      table.pieces.push(cell.column ? " " : WEB_LINE_MARK);
      cell.pieces.forEach((piece) => table.pieces.push(piece));
    }
  };
  const openRow = () => {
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
      // Where the text of the last table inside ends, and whether the cell has text of its own.
      innerEnd: 0,
      hasOwn: false
    };
  };
  const openTable = () => {
    const outer = table;
    let before;
    if (outer) {
      const own = outer.cell ? cleanWebText(outer.cell.pieces.slice(outer.cell.innerEnd)) : "";
      if (own && outer.cell) outer.cell.hasOwn = true;
      before = `${outer.sinceInner || ""} ${own}`.trim();
    } else {
      before = cleanWebText(between);
      between = [];
    }
    table = {
      rows: [], merges: [], width: 0, headRows: 0, held: [], unfit: [], cut: 0, before, isInner: false, isPart: false,
      busy: [], column: 0, isRowOpen: false, cell: null, loose: [], pieces: [], borrowed: [], short: [], innerRows: 0, sinceInner: null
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
    if (inner.loose.length) inner.before = [inner.before, cleanWebText(inner.loose)].filter(Boolean).join("\n");
    // Around a table with more rows than its own, a table that is one of data only by the small ones inside it lays out
    // the page.
    if (inner.innerRows > inner.rows.length && inner.borrowed.length) {
      const own = inner.rows.map((row) => row.slice());
      inner.borrowed.forEach(([row, column]) => delete own[row][column]);
      inner.isLayout = !isWebDataTable({ rows: own });
    }
    // Short tables of data inside, read into cells of a table that is one of data too.
    if (inner.short.length && isWebDataTable(inner)) {
      // One in every other row or more: a part of the row, not a table to offer too.
      const isUsual = inner.rows.length >= 3 && inner.short.length * 2 >= inner.rows.length - 1;
      inner.short.forEach(({ row, column, text, source }) => {
        inner.rows[row][column] = [inner.rows[row][column], text].filter(Boolean).join("\n");
        source.isPart = isUsual;
      });
    }
    if (table) {
      table.sinceInner = "";
      if (isWebDataTable(inner)) {
        table.innerRows = Math.max(table.innerRows, inner.rows.length);
        if (table.cell && depth <= WEB_MAX_INNER_DEPTH && inner.pieces.reduce((length, piece) => length + piece.length, 0) <= WEB_MAX_INNER_TEXT) {
          table.short.push({ row: table.cell.row, column: table.cell.column, text: cleanWebText(inner.pieces), source: inner });
        }
      } else if (table.cell && depth <= WEB_MAX_INNER_DEPTH) {
        inner.isInner = true;
        inner.pieces.forEach((piece) => table.cell.pieces.push(piece));
        table.cell.pieces.push(WEB_LINE_MARK);
      }
      if (table.cell) table.cell.innerEnd = Math.max(1, table.cell.pieces.length);
    }
    ["busy", "cell", "loose", "pieces", "borrowed", "short"].forEach((name) => delete inner[name]);
  };
  const readHiding = (cell, name, tag, isClose) => {
    const { hiding } = cell;
    if (hiding) {
      if (name !== hiding.name) return;
      hiding.depth += isClose ? -1 : 1;
      if (hiding.depth) return;
      cell.hiding = null;
      cell.hiddenEnd = cell.pieces.length;
    } else if (!isClose && /display\s*:\s*none/i.test(tag) && !WEB_CELL_TAGS.has(name) && !cleanWebText(cell.pieces.slice(cell.hiddenEnd))) {
      cell.hiding = { name, depth: 1 };
    }
  };
  const addText = (text) => {
    if (table?.cell) {
      const isRaised = table.cell.isSuper && /^\s*\d+\s*$/.test(text);
      // 2189<sup>1</sup> is not 21891.
      table.cell.pieces.push(isRaised ? text.trim().replace(/\d/g, (digit) => WEB_SUPERSCRIPTS[digit]) : text);
      if (table.cell.innerEnd && /\S/.test(text)) table.cell.hasOwn = true;
    } else if (!table) between.push(text);
    else if (/\S/.test(text)) table.loose.push(text);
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
    if ((WEB_RAW_TAGS.has(name) || name === "select") && !isClose) {
      const rest = new RegExp(`</${name}\\b`, "gi");
      rest.lastIndex = at;
      const stop = rest.exec(html)?.index ?? html.length;
      if (name === "select" && table?.cell) addText(readWebChoice(html.slice(at, stop)));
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
    } else if (table?.cell && name === "input" && /^(?:text|number|)$/i.test(readWebAttribute(tag, WEB_TYPE) || "")) {
      addText((readWebAttribute(tag, WEB_VALUE) || "").replace(/&/g, "&amp;"));
    } else if (name === "br" || WEB_BLOCK_TAGS.has(name)) {
      if (!table) between.push(WEB_LINE_MARK);
      else if (table.cell && (name === "br" || table.cell.pieces.length)) table.cell.pieces.push(WEB_LINE_MARK);
    }
  }
  while (table) closeTable();
  return tables;
}

const countWebCells = (row) => row.reduce((count) => count + 1, 0);

// At least two rows, one of them with two cells, or a long list in one column. A title, 单位 or 资料来源 is often a table of
// its own. Not a table that only lays out the page.
function isWebDataTable({ rows, isLayout }) {
  return !isLayout && rows.length >= 2 && (rows.some((row) => countWebCells(row) >= 2) || rows.filter((row) => countWebCells(row)).length >= WEB_MIN_LIST_ROWS);
}

// 续表, （续表一）, Continued.
const WEB_CONTINUED_TEXT = /^(?:[（(]?\s*(?:续\s*表|續\s*表|接上表|continued)\s*[\d一二三四五六七八九十]*\s*[）)]?)?$/i;
// 第 1 页 共 2 页, Page 1 of 2.
const WEB_PAGE_NUMBER = /^(?=.*(?:[页頁]|page))(?:第\d+[页頁]|共\d+[页頁]|page\d+(?:of\d+)?|[\/,，、|-])+$/i;
const isWebContinued = (text) => WEB_CONTINUED_TEXT.test(text.replace(/\s+/g, " ").trim()) || WEB_PAGE_NUMBER.test(text.replace(/\s+/g, ""));

const isWebNumberText = (text) => /^[-+(]?[\u00a5\uffe5$\u20ac\u00a3]?\d[\d,]*(?:\.\d+)?%?\)?$/.test(text);
// A number that is not a name of a column: 2023 is a year, 1 to 31 are days.
function isWebFigure(text) {
  if (!isWebNumberText(text)) return false;
  return !/^\d{1,4}$/.test(text) || !(Number(text) <= 31 || (Number(text) >= 1900 && Number(text) <= 2100));
}
const hasWebFigure = (row) => row.some(isWebFigure);

// Whether a table is only the header of the next one, as pages do whose header stays while the rows scroll: nothing
// between them, the same width (a blank cell more over the scroll bar), and either only <th> above rows that have none at
// their top, or one full row of names above a row with a number.
function isWebHeaderOf(table, next) {
  const [row] = table.rows;
  const width = table.rows.reduce((most, cells) => Math.max(most, cells.length), 0);
  if (!next || next.before || width < 2 || (table.width !== next.width && width !== next.width)) return false;
  if (next.headRows || table.rows.some(hasWebFigure) || webRowText(row) === webRowText(next.rows[0])) return false;
  if (table.headRows === table.rows.length) return true;
  return table.rows.length === 1 && countWebCells(row) === width && next.rows[0].some((text) => isWebNumberText(text) && !/^(?:19|20)\d\d$/.test(text));
}

const webRowText = (row) => JSON.stringify(Array.from(row || [], (value) => value ?? ""));

// The rows of a table put under those of the one above, without its first ones.
function addWebRows(above, { rows, merges, held, unfit, cut }, skipped) {
  const shift = above.rows.length - skipped;
  rows.slice(skipped).forEach((row) => above.rows.push(row));
  merges.filter(({ s }) => s.r >= skipped).forEach(({ s, e }) => above.merges.push({ s: { r: s.r + shift, c: s.c }, e: { r: e.r + shift, c: e.c } }));
  held.forEach((pair) => above.held.push(pair));
  unfit.forEach((pair) => above.unfit.push(pair));
  above.cut += cut;
}

// The tables that hold something, each header put on top of its rows. What stood before a blank table stands before the
// next one. A small table inside a cell goes: the cell has its text.
function placeWebHeaders(tables) {
  const filled = [];
  let carried = "";
  tables.forEach((table) => {
    const before = [carried, table.before].filter(Boolean).join("\n");
    const isBlank = !table.rows.some((row) => row.length);
    carried = isBlank ? before : "";
    if (!isBlank && !table.isPart) filled.push({ ...table, before });
  });
  const placed = [];
  for (let index = 0; index < filled.length; index += 1) {
    const table = filled[index];
    if (isWebHeaderOf(table, filled[index + 1])) {
      index += 1;
      addWebRows(table, filled[index], 0);
      Object.assign(table, { isInner: filled[index].isInner, isLayout: filled[index].isLayout, hasHeaderAbove: true });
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
function joinWebPages(tables) {
  const joined = [];
  const widthOf = ({ rows }) => rows.reduce((width, row) => Math.max(width, row.length), 0);
  let last = null;
  let lastWidth = 0;
  tables.forEach((table) => {
    if (!isWebDataTable(table)) {
      // A table that only says 续表 is between two pages too.
      if (last && isWebContinued([table.before, ...table.rows.flat()].filter(Boolean).join(" "))) return;
      last = null;
      joined.push(table);
      return;
    }
    const width = widthOf(table);
    const header = last && width === lastWidth && isWebContinued(table.before) ? countRepeatedHeader(last, table) : 0;
    if (header) {
      addWebRows(last, table, header);
      last.pages += 1;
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
  const placed = placeWebHeaders(readWebTables(html, maxRows)).map((table) => ({ ...table, pages: 1 }));
  // A page that names every table means them as they are: 1月 and 2月 are not one.
  const apart = readWebSheetNames(html, placed.filter(isWebDataTable).length);
  const all = apart && apart.length > 1 ? placed : joinWebPages(placed);
  const data = all.filter(isWebDataTable);
  if (!all.length) {
    return {
      tables: [],
      problem: /<frame\b[^>]*\bsrc\b|<x:WorksheetSource\b/i.test(html) ? "frames" : "none",
      title: cleanWebText([html.match(/<title[^>]*>([^<]{1,200})/i)?.[1] || ""]).slice(0, 60)
    };
  }
  const offered = (data.length ? data : all).map((table, position) => ({ ...table, position }));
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
