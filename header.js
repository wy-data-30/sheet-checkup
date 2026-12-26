// 表头的规则：打不开或像是读错了的表，建议哪几行是表头；几行表头合成列名；表尾的说明行；第 1 行像不像数据。
// 只算，不碰页面和 state。matrix 是从第一行起的二维数组（Excel 原始值，或 CSV 文字），下标从 0 起。
// merges 是合并过的格：[{ s: { r, c }, e: { r, c } }]，下标和 matrix 相同；CSV 传 []。

// 建议表头时最多往下看几行，最多几行算表头，用多少行数据判断一列是什么。
const HEADER_PICK_SCAN_ROWS = 15;
const HEADER_PICK_MAX_ROWS = 4;
const HEADER_PICK_SAMPLE_ROWS = 200;

function headerCells(row) {
  return (row || []).filter((value) => !isMissing(value));
}

function isHeaderNumber(value) {
  return typeof value === "number" || (typeof value === "string" && toNumber(value) !== null);
}

// A year alone is a name as often as a value: 2005 | 2010 | 2015 over the columns of a yearbook.
function isHeaderYear(value) {
  const text = typeof value === "number" ? String(value) : String(value).trim().replace(/年$/, "");
  return /^\d{4}$/.test(text) && Number(text) >= 1900 && Number(text) <= 2100;
}

function isDataLikeCell(value) {
  if (isDateObject(value)) return true;
  if (isHeaderNumber(value)) return !isHeaderYear(value);
  return typeof value === "string" && /\d/.test(value) && toDate(value) !== null;
}

// Most of the cells after the first are numbers or dates.
function isDataLikeRow(row) {
  const cells = headerCells(row);
  if (!cells.length) return false;
  const rest = cells.length > 1 ? cells.slice(1) : cells;
  return rest.filter(isDataLikeCell).length * 2 >= rest.length;
}

// A text cell above a mostly numeric column is a name, whatever its neighbours hold (Excel turns
// the ages 1-4 and 5-9 of a header into dates).
function hasNameOverNumbers(matrix, rowIndex) {
  const below = matrix.slice(rowIndex + 1, rowIndex + 1 + HEADER_PICK_SAMPLE_ROWS);
  return (matrix[rowIndex] || []).some((value, column) => {
    if (typeof value !== "string" || isMissing(value) || isDataLikeCell(value) || placeholderKey(value)) return false;
    const values = below.map((row) => (row || [])[column]).filter((cell) => !isMissing(cell) && !(typeof cell === "string" && placeholderKey(cell)));
    return values.length >= 3 && values.filter(isHeaderNumber).length >= values.length * 0.8;
  });
}

// A number or a date above a column of the same: the row is data. Years and 1–2 digits (months, ages) may be names.
function hasValueOfColumn(matrix, rowIndex) {
  const below = matrix.slice(rowIndex + 1, rowIndex + 1 + HEADER_PICK_SAMPLE_ROWS);
  return (matrix[rowIndex] || []).some((value, column) => {
    if (isMissing(value) || isDateObject(value) || !isDataLikeCell(value) || /^\d{1,2}$/.test(String(value).trim())) return false;
    const read = isHeaderNumber(value) ? isHeaderNumber : (cell) => toDate(cell) !== null;
    const values = below.map((row) => (row || [])[column]).filter((cell) => !isMissing(cell));
    return values.length >= 2 && values.filter(read).length >= values.length * 0.8;
  });
}

// A blank row, one text alone, or two texts where one is a "单位：元" note. One text alone is part of
// the header when a merge spreads it over some of the columns, not from the first one.
function isTitleRow(matrix, merges, rowIndex, width) {
  const cells = headerCells(matrix[rowIndex]);
  if (!cells.length) return true;
  if (cells.length === 1) {
    const column = matrix[rowIndex].findIndex((value) => !isMissing(value));
    const merge = merges.find((item) => item.s.r === rowIndex && item.s.c === column);
    if (merge && merge.e.r === merge.s.r && merge.e.c - merge.s.c + 1 < width && column > 0) return false;
    return typeof cells[0] === "string";
  }
  return cells.length === 2 && width > 3 && cells.every((value) => typeof value === "string") && cells.some((value) => /[:：]/.test(value));
}

// { start, count }: the rows to offer as the header; count 0 when the table seems to have none
// (start is then the first row of data).
function suggestHeaderRows(matrix, merges = []) {
  const scan = Math.min(matrix.length, HEADER_PICK_SCAN_ROWS);
  const sizes = matrix.slice(0, HEADER_PICK_SAMPLE_ROWS).map((row) => headerCells(row).length).filter((size) => size > 1).sort((a, b) => a - b);
  const width = sizes.length ? sizes[Math.floor(sizes.length * 0.75)] : 1;
  let start = 0;
  while (start < scan && isTitleRow(matrix, merges, start, width)) start += 1;
  if (start >= scan) return { start: Math.max(0, matrix.findIndex((row) => headerCells(row).length > 0)), count: 1 };
  // A total or other figures above the header: the fuller row of names below is the header.
  if ((isDataLikeRow(matrix[start]) || hasValueOfColumn(matrix, start)) && !hasNameOverNumbers(matrix, start)) {
    const next = matrix[start + 1];
    if (!next || headerCells(next).length <= headerCells(matrix[start]).length || isDataLikeRow(next) || !hasNameOverNumbers(matrix, start + 1)) return { start, count: 0 };
    start += 1;
  }

  const near = merges.filter((merge) => merge.s.r >= start && merge.e.r - start < 6);
  const holdsData = (from, to) => matrix.slice(from, to + 1).some(isDataLikeRow);
  let end = start;
  while (end - start + 1 < HEADER_PICK_MAX_ROWS) {
    // A cell merged downwards takes its rows with it.
    const down = near.filter((merge) => merge.s.r <= end && merge.e.r > end && !holdsData(end + 1, merge.e.r));
    if (down.length) {
      end = Math.max(...down.map((merge) => merge.e.r));
      continue;
    }
    const next = matrix[end + 1];
    if (!next || isDataLikeRow(next)) break;
    const across = near.some((merge) => merge.s.r === end && merge.e.r === end && merge.e.c > merge.s.c);
    const fillsGaps = (matrix[end] || []).some((value, column) => isMissing(value) && !isMissing(next[column])) && isMissing(next[0]);
    const cells = headerCells(next);
    const isNames = cells.length > 0 && cells.every((value) => (typeof value === "string" && !isDataLikeCell(value)) || isHeaderYear(value));
    if (!isNames || !(across || fillsGaps)) break;
    end += 1;
  }
  return { start, count: Math.min(end - start + 1, HEADER_PICK_MAX_ROWS) };
}

function headerCellText(value) {
  if (isMissing(value)) return "";
  const date = isDateObject(value) ? toDate(value) : null;
  return normalizeFieldName(date ? formatIsoDate(date) : String(value)).replace(/\s*[\r\n]+\s*/g, " ");
}

// Column names from count rows at start, one per column of the whole table; "" for a column without
// a name or any data. unnamed(position) names a column that has data but no name (position from 1), e.g. 列 3.
// Parts of one column are joined by a space, the same part twice in a row once; a name taken gets " (2)".
function buildHeaderNames(matrix, merges, start, count, unnamed) {
  const last = start + count - 1;
  const width = matrix.reduce((max, row) => Math.max(max, (row || []).length), 0);
  const rows = Array.from({ length: count }, (_, offset) => (
    Array.from({ length: width }, (_unused, column) => headerCellText((matrix[start + offset] || [])[column]))
  ));
  // A merge can run on over a column that has neither a cell of its own nor any data.
  const own = new Set(rows.flatMap((cells) => cells.flatMap((text, column) => (text ? [column] : []))));
  const covered = rows.map(() => new Set());
  merges.filter((merge) => merge.s.r >= start && merge.s.r <= last).forEach((merge) => {
    const text = rows[merge.s.r - start][merge.s.c];
    for (let row = merge.s.r; row <= Math.min(merge.e.r, last); row += 1) {
      for (let column = merge.s.c; column <= Math.min(merge.e.c, width - 1); column += 1) {
        covered[row - start].add(column);
        if (row === merge.s.r) rows[row - start][column] = text;
      }
    }
  });
  // Merges lost (a CSV, a file saved again): a blank with a name below it takes the name at its left,
  // unless the row above parts the two columns.
  for (let row = 0; row < rows.length - 1; row += 1) {
    for (let column = 1; column < width; column += 1) {
      const named = rows.slice(row + 1).some((cells) => cells[column]);
      const together = row === 0 || rows[row - 1][column] === rows[row - 1][column - 1];
      if (!rows[row][column] && !covered[row].has(column) && named && together) rows[row][column] = rows[row][column - 1];
    }
  }
  const hasData = new Array(width).fill(false);
  for (let row = start + count; row < matrix.length; row += 1) {
    (matrix[row] || []).forEach((value, column) => {
      if (!hasData[column] && !isMissing(value)) hasData[column] = true;
    });
  }
  const taken = new Set();
  return Array.from({ length: width }, (_, column) => {
    const parts = rows.map((cells) => cells[column]).filter((text, row, texts) => text && text !== texts.slice(0, row).filter(Boolean).pop());
    let name = parts.join(" ");
    if (!hasData[column] && !own.has(column)) return "";
    if (!name) name = unnamed(column + 1);
    let unique = name;
    for (let copy = 2; taken.has(unique); copy += 1) unique = `${name} (${copy})`;
    taken.add(unique);
    return unique;
  });
}

const FOOTER_NOTE_SCAN_ROWS = 6;
const FOOTER_NOTE_PATTERN = /^\s*(?:注|说明|备注|附注|资料来源|数据来源|来源|单位|制表|填表|审核|note|notes|source|sources)\s*[:：.．、\d]|^\s*(?:注|note|source)[^\s]{0,2}[:：]/i;

// Index of the first of the note rows that end the table (注：…, 资料来源：…), or matrix.length without any.
// A note row holds one text alone, in a table whose rows mostly hold more: it starts like a note, is merged
// over three or more columns, or is long.
function findFooterStart(matrix, merges, dataStart) {
  const sizes = matrix.slice(dataStart).map((row) => headerCells(row).length).filter(Boolean).sort((a, b) => a - b);
  if (!sizes.length || sizes[Math.floor(sizes.length / 2)] < 2) return matrix.length;
  let first = matrix.length;
  for (let row = matrix.length - 1; row >= dataStart && matrix.length - row <= FOOTER_NOTE_SCAN_ROWS; row -= 1) {
    const cells = headerCells(matrix[row]);
    if (!cells.length) continue;
    if (cells.length !== 1 || typeof cells[0] !== "string") break;
    const column = matrix[row].findIndex((value) => !isMissing(value));
    const text = cells[0].trim();
    const wide = merges.some((merge) => merge.s.r === row && merge.s.c === column && merge.e.c - merge.s.c >= 2);
    if (!FOOTER_NOTE_PATTERN.test(text) && !(wide && text.length >= 8) && text.length < 25) break;
    first = row;
  }
  return first;
}

// A table that was read: null, or why its header looks wrong.
// { kind: "data", names }: the names are values of their own columns (no header in the file);
// { kind: "below", names }: the first row of data holds names (a note, or another header row, was taken).
function findHeaderDoubt(fields, rows) {
  const sample = rows.slice(0, HEADER_PICK_SAMPLE_ROWS);
  const mostly = (values, read) => values.filter((value) => read(value) !== null).length >= values.length * 0.8;
  const valuesOf = (field, from) => sample.slice(from).map((row) => row[field]).filter((value) => !isMissing(value));

  // 100, 200, 500 over 0.1, 0.2, 0.5 name their columns: a value is about as large as those below it.
  const isOfSize = (number, values) => {
    const sizes = values.map(toNumber).filter((value) => value !== null).map(Math.abs);
    return Math.abs(number) <= Math.max(...sizes) * 10 && Math.abs(number) * 10 >= Math.min(...sizes);
  };
  const names = fields.filter((field) => {
    const text = String(field).trim();
    // 1–12 are months and 2010, 2011 years as often as values.
    if (isHeaderYear(text) || /^\d{1,2}$/.test(text)) return false;
    const values = valuesOf(field, 0);
    if (values.length < 2) return false;
    if (toNumber(text) !== null) return mostly(values, toNumber) && isOfSize(toNumber(text), values);
    return toDate(text) !== null && mostly(values, (value) => toDate(value));
  });
  if (names.length) return { kind: "data", names };

  const first = sample[0] || {};
  const typed = fields.filter((field) => {
    const values = valuesOf(field, 1);
    return values.length >= 3 && (mostly(values, toNumber) || mostly(values, (value) => toDate(value)));
  });
  const isName = (value) => !isMissing(value) && toNumber(value) === null && toDate(value) === null && !placeholderKey(String(value));
  const texts = fields.map((field) => first[field]).filter((value) => !isMissing(value)).map((value) => String(value).trim());
  const below = typed.length > 0 && typed.every((field) => isName(first[field]))
    && new Set(texts).size === texts.length && texts.length >= Math.max(2, fields.length * 0.5);
  return below ? { kind: "below", names: texts } : null;
}

// What an import found odd about the header it took, or null. Asked once, when the table comes in: nothing done to
// the table changes it. rowNumber: the file row of the first row of data.
function buildHeaderHint(fields, rows, headerRows, rowNumber) {
  if (!headerRows || !rowNumber) return null;
  const doubt = findHeaderDoubt(fields, rows);
  if (!doubt) return null;
  return doubt.kind === "data"
    ? { code: "data", row: headerRows.first, names: doubt.names }
    : { code: "below", row: rowNumber, names: fields, headerRow: headerRows.first };
}

// A rare Chinese character in the four bytes GB18030 writes it in, 㛃 or 𠮷. After 0x95–0x9A the third byte is none
// of 0x91–0x97, the quotes, bullet and dashes of Windows-1252: a score such as 8–5–3 has the same four bytes otherwise.
function isRareChineseAt(bytes, index) {
  const isDigit = (byte) => byte >= 0x30 && byte <= 0x39;
  const first = bytes[index];
  const third = bytes[index + 2];
  if (!isDigit(bytes[index + 1]) || !(third >= 0x81 && third <= 0xfe) || !isDigit(bytes[index + 3])) return false;
  return first === 0x81 || first === 0x82 || (first >= 0x95 && first <= 0x9a && !(third >= 0x91 && third <= 0x97));
}

// How to read a CSV whose bytes are not all valid UTF-8: "utf-8" when most of it is (a file cut
// off, one broken cell), "gb18030" for Chinese, "windows-1252" for Western European. Read word by word, a word
// being letters and bytes from 0x80 on without anything between them: Chinese is made of pairs of bytes, a
// Western word has its accented letters between plain ones.
function guessCsvEncoding(bytes) {
  let good = 0;
  let bad = 0;
  for (let index = 0; index < bytes.length;) {
    const byte = bytes[index];
    if (byte < 0x80) {
      index += 1;
      continue;
    }
    const more = byte >= 0xc2 && byte <= 0xdf ? 1 : byte >= 0xe0 && byte <= 0xef ? 2 : byte >= 0xf0 && byte <= 0xf4 ? 3 : 0;
    let valid = more > 0;
    for (let step = 1; valid && step <= more; step += 1) valid = bytes[index + step] >= 0x80 && bytes[index + step] <= 0xbf;
    if (valid) good += 1;
    else bad += 1;
    index += valid ? more + 1 : 1;
  }
  if (good >= 5 && good >= bad * 5) return "utf-8";
  const isLetter = (byte) => (byte >= 0x41 && byte <= 0x5a) || (byte >= 0x61 && byte <= 0x7a);
  let chinese = 0;
  let western = 0;
  // Ten thousand of them tell; a big file is not read to its end.
  for (let index = 0; index < bytes.length && chinese + western < 10000;) {
    if (bytes[index] < 0x80 && !isLetter(bytes[index])) {
      index += 1;
      continue;
    }
    let letters = 0;
    let accents = 0;
    let pairs = 0;
    // Pairs that end in a letter or a sign: é and the letter after it as well.
    let mixedPairs = 0;
    let afterLetter = false;
    while (index < bytes.length && (bytes[index] >= 0x80 || isLetter(bytes[index]))) {
      const byte = bytes[index];
      const next = bytes[index + 1];
      const isPair = byte >= 0x81 && byte <= 0xfe && next >= 0x40 && next <= 0xfe && next !== 0x7f;
      let size = 1;
      if (byte < 0x80) letters += 1;
      else if (isRareChineseAt(bytes, index)) {
        pairs += 1;
        size = 4;
      } else if (byte === 0xa0 && next === 0xa0) {
        // No-break spaces in a row are neither.
        size = 2;
        while (bytes[index + size] === 0xa0) size += 1;
      } else if (!isPair) accents += 1;
      else {
        size = 2;
        if (next < 0x80) mixedPairs += 1;
        else if (afterLetter && isLetter(bytes[index + 2])) accents += 1;
        else pairs += 1;
      }
      afterLetter = byte < 0x80;
      index += size;
    }
    chinese += pairs;
    western += accents;
    if (letters || accents) western += mixedPairs;
    else chinese += mixedPairs;
  }
  // Without either there are only no-break spaces.
  return chinese && chinese >= western ? "gb18030" : "windows-1252";
}
