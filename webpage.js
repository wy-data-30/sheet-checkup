// 网页存成的 Excel（v4.7.0）：按内容认出文件其实是什么（sniffExcelFile()）；是网页就读出里面的每一张表（readWebTables()），分了页的接回一张。内容只当文字：不建页面元素，不执行脚本，不加载任何东西。只读，不碰 state 和 SheetJS。

// Columns read of one table at most; an import takes 200, so a table this wide is refused with the usual message.
const WEB_MAX_COLUMNS = 1000;
// The most rowspan can be, as in browsers.
const WEB_MAX_ROWSPAN = 65534;
// The longest text a cell of a workbook takes.
const WEB_MAX_CELL_TEXT = 32767;
const WEB_HEAD_BYTES = 4096;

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
  if (/<(?:!doctype\s+html|html|head|meta|body|table|tr|style|div)\b/.test(lower)) return "html";
  return looksLikeRows(head) ? "text" : "";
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

// Two lines with a tab, or two with a comma, and nothing a text does not have.
function looksLikeRows(head) {
  if (/[\x00-\x08\x0e-\x1a\x1c-\x1f]/.test(head) || /^\s*[<{%]/.test(head)) return false;
  const lines = head.split(/\r\n?|\n/);
  return ["\t", ","].some((mark) => lines.filter((line) => line.includes(mark)).length >= 2);
}

// ---- Its text ----

function readUtf16Mark(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  return bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "";
}

function decodeWebHead(bytes) {
  return new TextDecoder(readUtf16Mark(bytes) || "latin1").decode(bytes.subarray(0, WEB_HEAD_BYTES)).replace(/^\uFEFF/, "");
}

// The text of a page. The charset a page names is often wrong (gb2312 written, UTF-8 saved), so UTF-8 comes first
// when every byte fits it, then the charset named, then the guess made for a CSV. chosen: the encoding picked on the
// page, or "auto".
function decodeWebPage(buffer, chosen = "auto") {
  const bytes = new Uint8Array(buffer);
  const mark = readUtf16Mark(bytes);
  if (mark) return new TextDecoder(mark).decode(bytes);
  if (chosen !== "auto") return new TextDecoder(chosen).decode(bytes);
  const named = decodeWebHead(bytes).match(/charset\s*=\s*["']?\s*([\w-]+)/i)?.[1]?.toLowerCase() || "";
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    // One or two characters of GBK can pass for UTF-8 by chance (隆 is C2 A1), but never as Chinese.
    if (!/^(?:gb|x-gbk|big5)/.test(named) || !/[^\x00-\x7f]/.test(text) || /[\u2e80-\uffef]/.test(text)) return text;
  } catch { /* not UTF-8 */ }
  if (named && !/^utf-?8$/.test(named)) {
    try {
      return new TextDecoder(/^gb/.test(named) ? "gb18030" : named).decode(bytes);
    } catch { /* a name no browser knows */ }
  }
  return new TextDecoder(guessCsvEncoding(bytes)).decode(bytes);
}

// The names HTML 4 gives U+00A0 to U+00FF, in order, and a few more.
const WEB_LATIN_ENTITIES = "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";
const WEB_ENTITIES = new Map([
  ...WEB_LATIN_ENTITIES.split(" ").map((name, index) => [name, String.fromCharCode(160 + index)]),
  ...Object.entries({
    amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", euro: "\u20ac", ndash: "\u2013", mdash: "\u2014", lsquo: "\u2018", rsquo: "\u2019",
    ldquo: "\u201c", rdquo: "\u201d", sbquo: "\u201a", bdquo: "\u201e", hellip: "\u2026", bull: "\u2022", permil: "\u2030", trade: "\u2122",
    ensp: "\u2002", emsp: "\u2003", thinsp: "\u2009", zwnj: "\u200c", zwj: "\u200d", minus: "\u2212", le: "\u2264", ge: "\u2265", ne: "\u2260",
    asymp: "\u2248", larr: "\u2190", uarr: "\u2191", rarr: "\u2192", darr: "\u2193", alpha: "\u03b1", beta: "\u03b2", gamma: "\u03b3",
    delta: "\u03b4", mu: "\u03bc", sigma: "\u03c3", Omega: "\u03a9", infin: "\u221e", radic: "\u221a", sum: "\u2211", lsaquo: "\u2039", rsaquo: "\u203a"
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
  return decodeWebEntities(pieces.join("").replace(/[ \t\r\n\f]+/g, " "))
    .replace(/\u00a0/g, " ")
    .replace(/ *\u0001[\u0001 ]*/g, "\n")
    .replace(/^\s+|\s+$/g, "");
}

// ---- A number held beside the one shown ----

// Excel writes the value a cell holds beside the text it shows, <td x:num="231760.5">231761</td>, and other programs
// leave the text out. The value held is read when the text is that number rounded, is empty, or is the dash of a zero;
// a date, a word or a number that does not fit stays as it is shown.
function readWebNumber(held, shown) {
  if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(held)) return shown;
  // x:num="00.45" is how Excel writes 0.45.
  const plain = held.replace(/^\+/, "").replace(/^(-?)0+(?=\d)/, "$1");
  if (shown === "" || (/^[-\u2013\u2014]$/.test(shown) && Number(held) === 0)) return plain;
  const match = shown.replace(/[\s,\uff0c]/g, "").match(/^[-+(]*[\u00a5\uffe5$\u20ac\u00a3]?-?(\d+(?:\.(\d+))?|\.(\d+))(?:e([-+]?\d+))?(%?)\)?$/i);
  if (!match) return shown;
  const [, digits, decimals = match[3] || "", , exponent = "0", percent] = match;
  const value = Math.abs(Number(held)) * (percent ? 100 : 1);
  const scale = 10 ** Number(exponent);
  const shownValue = Number(digits) * scale;
  if (!(Math.abs(value - shownValue) <= 0.5000001 * scale * 10 ** -decimals.length + value * 1e-14)) return shown;
  // The same number, the same sign: as it is shown, with its separators.
  if (Math.abs(value - shownValue) <= value * 1e-14 && exponent === "0" && (Number(held) < 0) === /[-(]/.test(shown)) return shown;
  return percent ? `${Number((Number(held) * 100).toPrecision(15))}%` : plain;
}

// ---- The tables ----

const WEB_BLOCK_TAGS = new Set(["p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6"]);
// What is inside these is not shown as text and may hold a < that is no tag.
const WEB_RAW_TAGS = new Set(["script", "style", "title", "textarea"]);

function readWebSpan(attributes, name, most) {
  const value = Number(attributes.match(new RegExp(`\\b${name}\\s*=\\s*["']?\\s*(\\d+)`, "i"))?.[1]);
  return Math.min(most, Math.max(1, value || 1));
}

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

// Every table of a page, in order: { rows, merges, held, cut, before }. rows: arrays of texts with holes where a cell is
// blank or covered; merges as SheetJS has them; held: [shown, read] of each number read from x:num though another was
// shown; cut: cells longer than a workbook takes; before: the text since the last table, null for a table inside a cell.
// A table inside a cell is a table of its own, and its text is not part of that cell. It stops after maxRows + 1 rows
// of one table.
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
    const shown = cleanWebText(cell.pieces);
    let value = cell.held === null ? shown : readWebNumber(cell.held, shown);
    if (shown !== "" && value !== shown) table.held.push([shown, value]);
    if (value.length > WEB_MAX_CELL_TEXT) {
      table.cut += 1;
      // Not in the middle of a character of two units.
      value = value.slice(0, WEB_MAX_CELL_TEXT).replace(/[\ud800-\udbff]$/, "");
    }
    if (value !== "") table.rows[cell.row][cell.column] = value;
    // Excel lets a blank run of cells span without merging them.
    if (cell.merge && (value !== "" || !cell.isLoose)) table.merges.push(cell.merge);
  };
  const openRow = () => {
    table.rows.push([]);
    table.column = 0;
  };
  const openCell = (attributes) => {
    if (!table.rows.length) openRow();
    const row = table.rows.length - 1;
    // busy[column]: the first row a cell above does not cover.
    while (table.busy[table.column] > row) table.column += 1;
    const { column } = table;
    if (column >= WEB_MAX_COLUMNS) return;
    const hasSpan = /span/i.test(attributes);
    const columns = hasSpan ? Math.min(readWebSpan(attributes, "colspan", WEB_MAX_COLUMNS), WEB_MAX_COLUMNS - column) : 1;
    const rows = hasSpan ? readWebSpan(attributes, "rowspan", WEB_MAX_ROWSPAN) : 1;
    for (let index = column; index < column + columns; index += 1) table.busy[index] = Math.max(table.busy[index] || 0, row + rows);
    table.column = column + columns;
    const held = attributes.includes(":") ? attributes.match(/\bx:num\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) : null;
    table.cell = {
      row,
      column,
      pieces: [],
      held: held ? (held[1] ?? held[2] ?? held[3]).trim() : null,
      merge: columns > 1 || rows > 1 ? { s: { r: row, c: column }, e: { r: row + rows - 1, c: column + columns - 1 } } : null,
      isLoose: /mso-ignore:\s*colspan/i.test(attributes)
    };
  };

  while (at < html.length) {
    const mark = html.indexOf("<", at);
    const end = mark < 0 ? html.length : mark;
    if (end > at) {
      if (table?.cell) table.cell.pieces.push(html.slice(at, end));
      else if (!table) between.push(html.slice(at, end));
    }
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
    if (WEB_RAW_TAGS.has(name) && !isClose) {
      const rest = new RegExp(`</${name}\\b`, "gi");
      rest.lastIndex = at;
      at = rest.exec(html)?.index ?? html.length;
    } else if (name === "table") {
      if (isClose) {
        if (!table) continue;
        closeCell();
        open.pop();
        table = open[open.length - 1] || null;
      } else {
        table = { rows: [], merges: [], held: [], cut: 0, before: table ? null : cleanWebText(between), busy: [], column: 0, cell: null };
        between = [];
        tables.push(table);
        open.push(table);
      }
    } else if (table && name === "tr") {
      closeCell();
      if (!isClose) openRow();
      if (table.rows.length > maxRows) break;
    } else if (table && (name === "td" || name === "th")) {
      closeCell();
      if (!isClose) openCell(tag.slice(2));
    } else if (table?.cell && (name === "br" || (WEB_BLOCK_TAGS.has(name) && table.cell.pieces.length))) {
      table.cell.pieces.push(WEB_LINE_MARK);
    }
  }
  while (table) {
    closeCell();
    open.pop();
    table = open[open.length - 1] || null;
  }
  return tables.map(({ rows, merges, held, cut, before }) => ({ rows, merges, held, cut, before }));
}

const countWebCells = (row) => row.reduce((count) => count + 1, 0);

// At least two rows, one of them with two cells. A title, 单位 or 资料来源 is often a table of its own.
function isWebDataTable({ rows }) {
  return rows.length >= 2 && rows.some((row) => countWebCells(row) >= 2);
}

// 续表, （续表一）, Continued.
const WEB_CONTINUED_TEXT = /^(?:[（(]?\s*(?:续\s*表|續\s*表|接上表|continued)\s*[\d一二三四五六七八九十]*\s*[）)]?)?$/i;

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

// A table cut into pages joined again: the same header and the same width as the table before it, with nothing or
// only 续表 between them. Its rows go on under the first one, without the header; pages counts them.
function joinWebPages(tables) {
  const joined = [];
  const widthOf = ({ rows }) => rows.reduce((width, row) => Math.max(width, row.length), 0);
  const textOf = (row) => JSON.stringify(Array.from(row || [], (value) => value ?? ""));
  let last = null;
  tables.forEach((table) => {
    if (!isWebDataTable(table)) {
      // A table that only says 续表 is between two pages too.
      const isMark = table.before !== null && WEB_CONTINUED_TEXT.test([table.before, ...table.rows.flat()].filter(Boolean).join(" "));
      if (isMark && last) return;
      last = null;
      joined.push(table);
      return;
    }
    const isNext = last !== null && table.before !== null && WEB_CONTINUED_TEXT.test(table.before) && widthOf(table) === widthOf(last);
    const header = isNext ? countWebHeaderRows(last) : 0;
    if (isNext && table.rows.length > header && countWebHeaderRows(table) === header && last.rows.slice(0, header).every((row, index) => textOf(row) === textOf(table.rows[index]))) {
      const shift = last.rows.length - header;
      table.rows.slice(header).forEach((row) => last.rows.push(row));
      table.merges.filter(({ s }) => s.r >= header).forEach(({ s, e }) => last.merges.push({ s: { r: s.r + shift, c: s.c }, e: { r: e.r + shift, c: e.c } }));
      last.held.push(...table.held);
      last.cut += table.cut;
      last.pages += 1;
      return;
    }
    last = { ...table, pages: 1 };
    joined.push(last);
  });
  return joined;
}

// ---- The page as a whole ----

// { tables, names, left, leftText, problem }: the tables to offer (each with pages) and the worksheet names the page
// has for them, or null; left: how many small tables are not offered, leftText the text of the first one. problem when
// there is no table: "frames" for the page Excel saves beside a folder that holds the tables, else "none", with title.
function readWebPage(html, maxRows) {
  const all = joinWebPages(readWebTables(html, maxRows).filter(({ rows }) => rows.some((row) => row.length)));
  const data = all.filter(isWebDataTable);
  const tables = data.length ? data : all.map((table) => ({ ...table, pages: 1 }));
  if (!tables.length) {
    return {
      tables,
      problem: /<frame\b[^>]*\bsrc\b|<x:WorksheetSource\b/i.test(html) ? "frames" : "none",
      title: cleanWebText([html.match(/<title[^>]*>([^<]{1,200})/i)?.[1] || ""]).slice(0, 60)
    };
  }
  const left = data.length ? all.filter((table) => !isWebDataTable(table)) : [];
  return { tables, names: readWebSheetNames(html, tables.length), left: left.length, leftText: left[0]?.rows.flat().find(Boolean) || "" };
}

// <x:Name>课表</x:Name>: the worksheet names, when there is one for every table and a workbook takes them all.
function readWebSheetNames(html, count) {
  const names = [...html.matchAll(/<x:Name>([^<]{1,200})<\/x:Name>/gi)].map((match) => cleanWebText([match[1]]));
  const isTaken = new Set(names.map((name) => name.toLowerCase()));
  const isGood = (name) => name && name.length <= 31 && !/[\\/?*[\]:\n]/.test(name) && !/^'|'$/.test(name);
  return names.length === count && isTaken.size === count && names.every(isGood) ? names : null;
}
