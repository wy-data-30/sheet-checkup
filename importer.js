// 文件导入：CSV / Excel 的读取、编码识别、解析、表头保护、导入上限校验和导入并发保护，还原 Excel 日期格式下的文本和布尔单元格，读出 Excel 的公式错误单元格，记下日期单元格，最后交给 commitTabularData() 提交。

const ENCODING_LABELS = {
  get auto() { return L("自动识别", "Detect automatically"); },
  "utf-8": "UTF-8",
  gbk: "GBK",
  gb18030: "GB18030",
  get "windows-1252"() { return L("西欧（Windows-1252）", "Western European (Windows-1252)"); }
};

const IMPORT_LIMITS = Object.freeze({
  maxFileSizeBytes: 25 * 1024 * 1024,
  maxRows: 100000,
  maxColumns: 200
});

async function parseCsvFile(file) {
  const importId = beginImport();
  try {
    assertRuntimeDependency("Papa", Lp("CSV 解析组件加载失败，请刷新页面重试。", "The CSV reader failed to load; refresh the page and try again."));
    const selectedEncoding = dom.fileEncoding.value || "auto";
    setStatus(L(`正在读取 ${file.name} ...`, `Reading ${file.name} ...`));
    const buffer = await readFileAsArrayBuffer(file, importId);
    if (!isCurrentImport(importId)) return;
    // UTF-16 with its mark (Excel's “Unicode text”, some systems) goes in as UTF-8, as in parseTextNamedExcel().
    const mark = readUtf16Mark(new Uint8Array(buffer));
    const bytes = mark ? new TextEncoder().encode(new TextDecoder(mark).decode(buffer)).buffer : buffer;
    const decoded = decodeCsvBuffer(bytes, mark ? "utf-8" : selectedEncoding);
    setStatus(L(`正在解析 ${file.name}（${decoded.label}）...`, `Reading ${file.name} (${decoded.label}) ...`));
    // The page shows the line above before the parser holds it.
    await yieldToBrowser();
    if (!isCurrentImport(importId)) return;
    parseCsvText(decoded.text, file.name, importId, null, false, { bytes, encoding: decoded.encoding, broken: decoded.encoding === "utf-8" ? countBrokenCharacters(decoded.text) : 0 });
  } catch (error) {
    showError(errorMessageBuilder(error), importId);
  }
}

function parseDataFile(file) {
  if (Number.isFinite(file?.size) && file.size > IMPORT_LIMITS.maxFileSizeBytes) {
    const importId = beginImport();
    showError(() => L(`文件大小超过 ${formatImportLimitSize(IMPORT_LIMITS.maxFileSizeBytes)}，请拆分文件后重试。`, `The file is larger than ${formatImportLimitSize(IMPORT_LIMITS.maxFileSizeBytes)}; split it and try again.`), importId);
    return;
  }
  if (/\.csv$/i.test(file.name)) return parseCsvFile(file);
  if (/\.(xlsx|xls)$/i.test(file.name)) return parseExcelFile(file);
  const importId = beginImport();
  showError(() => L("不支持的文件格式。请上传 CSV、XLSX 或 XLS 文件。", "This file type is not supported. Upload a CSV, XLSX or XLS file."), importId);
}

// ⑩ (R34): what parseDataFile() refuses before reading (too large, not CSV / Excel), as its sentence;
// null for a file it reads. parseDataFile() itself is not changed: the two are kept the same by a test.
function findImportFileProblem(file) {
  if (Number.isFinite(file?.size) && file.size > IMPORT_LIMITS.maxFileSizeBytes) {
    return () => L(`文件大小超过 ${formatImportLimitSize(IMPORT_LIMITS.maxFileSizeBytes)}，请拆分文件后重试。`, `The file is larger than ${formatImportLimitSize(IMPORT_LIMITS.maxFileSizeBytes)}; split it and try again.`);
  }
  if (/\.csv$/i.test(file.name) || /\.(xlsx|xls)$/i.test(file.name)) return null;
  return () => L("不支持的文件格式。请上传 CSV、XLSX 或 XLS 文件。", "This file type is not supported. Upload a CSV, XLSX or XLS file.");
}

// ⑩ (spec 5.5, R9, R34): a file chosen or dropped. Without changes not exported, as before. With them,
// a file that cannot be imported says why and the analysis stays (no dialog); any other, the dialog
// first. The file is taken by the caller before any wait.
async function importFileWhenAllowed(file) {
  if (isLeaveDialogOpen()) {
    showLeaveDialogFirst();
    return;
  }
  if (!hasUnexportedChanges()) {
    parseDataFile(file);
    return;
  }
  const problem = findImportFileProblem(file);
  if (problem) {
    showImportRefusal(problem);
    return;
  }
  if (await askBeforeReplacing()) parseDataFile(file);
}

// The early returns of switchExcelSheet(): whether it would read that sheet now.
function canSwitchExcelSheet(sheetName) {
  const kept = state.keptExcel;
  return Boolean(kept) && kept.sheetNames.includes(sheetName) && sheetName !== state.sourceSheetName
    && !document.body.classList.contains("is-loading") && !state.pendingExcel;
}

async function parseExcelFile(file) {
  const importId = beginImport();
  try {
    assertRuntimeDependency("XLSX", Lp("Excel 解析组件加载失败，请刷新页面重试。", "The Excel reader failed to load; refresh the page and try again."));
    setStatus(L(`正在读取 ${file.name} ...`, `Reading ${file.name} ...`));
    const read = await readFileAsArrayBuffer(file, importId);
    if (!isCurrentImport(importId)) return;
    setStatus(L(`正在解析 ${file.name} ...`, `Reading ${file.name} ...`));
    const kind = sniffExcelFile(read);
    if (kind === "text") {
      parseTextNamedExcel(read, file.name, importId);
      return;
    }
    let buffer = read;
    let disguise = null;
    if (kind === "html") {
      // Reading a big page is a long task: the message first.
      await yieldToBrowser();
      if (!isCurrentImport(importId)) return;
      ({ bytes: buffer, disguise } = readWebPageAsWorkbook(read, file.name));
    } else {
      validateExcelFileSignature(read, file.name);
    }
    // The names first (bookSheets parses no cell), then only the sheet to analyze. A single
    // sheet is read this way too, so every Excel import reads the file twice.
    const sheetNames = readExcelSheetNames(buffer);
    if (!sheetNames.length) throw languageError(Lp("Excel 文件中没有可读取的工作表。", "The Excel file has no worksheet to read."));

    if (sheetNames.length > 1) {
      showExcelSheetSelection(buffer, file.name, sheetNames, importId, disguise);
      return;
    }

    let table;
    try {
      table = readExcelSheet(buffer, sheetNames[0]);
    } catch (error) {
      showError(errorMessageBuilder(error), importId, buildExcelHeaderProblem(error, buffer, sheetNames[0], file.name, null, disguise));
      return;
    }
    importExcelSheet(table, file.name, sheetNames[0], importId, null, buffer, disguise);
  } catch (error) {
    showError(errorMessageBuilder(error), importId);
  }
}

// ---- 名不副实的 Excel（v4.7.0）: files called .xls or .xlsx that hold something else (webpage.js tells what) ----

// Rows of text under the name .xls, as stock-trading programs export them: read as the CSV they are, with the
// encoding picked on the page. UTF-16, which that way does not take, goes in as UTF-8, and so does a text with codes
// written ="000651", which is how these programs keep the zeros in Excel; without the =" ".
function parseTextNamedExcel(buffer, fileName, importId) {
  const mark = readUtf16Mark(new Uint8Array(buffer));
  let decoded = mark ? { text: new TextDecoder(mark).decode(buffer), encoding: "" } : decodeCsvBuffer(buffer, dom.fileEncoding.value || "auto");
  const broken = decoded.encoding === "utf-8" ? countBrokenCharacters(decoded.text) : 0;
  const text = decoded.text.replace(/(^|[\t,;\r\n])="([^"\t,;\r\n]*)"(?=[\t,;\r\n]|$)/g, "$1$2");
  let bytes = buffer;
  if (mark || text !== decoded.text) {
    bytes = new TextEncoder().encode(text).buffer;
    decoded = decodeCsvBuffer(bytes, "utf-8");
  }
  parseCsvText(decoded.text, fileName, importId, null, false, { bytes, encoding: decoded.encoding, broken, disguise: { kind: "text" } });
}

// A web page under the name .xls or .xlsx: { bytes, disguise }, its tables as a workbook of texts (writeWebWorkbook()), so that the header rows, the worksheets and the limits work as for any workbook; and what the import message
// says about it, figures only: broken characters, small tables left out, and by worksheet its rows, first names,
// pages joined, numbers read from what the page holds beside them, and cells cut. Throws when it has no table.
function readWebPageAsWorkbook(buffer, fileName) {
  const html = decodeWebPage(buffer, dom.fileEncoding.value || "auto");
  // One row more than validateExcelWorksheetLimits() lets through, so that it says the table is too long.
  const page = readWebPage(html, IMPORT_LIMITS.maxRows + HEADER_SCAN_ROWS + 1);
  if (page.problem) throw languageError(formatWebPageProblem(page, fileName));
  const book = [];
  const sheets = {};
  page.tables.forEach((table) => {
    const name = page.names?.[table.position] ?? formatWebSheetName(table.position + 1);
    book.push({ name, ...buildWebWorksheet(table) });
    const names = table.rows.find((row) => countWebCells(row) >= 2) || table.rows.find((row) => row.length);
    sheets[name] = {
      rows: table.rows.filter((row) => row.length).length,
      names: names.filter(Boolean).slice(0, 3),
      // The last line above it, 一班 or 2 月: what tells it from the others.
      title: page.names ? "" : table.title,
      pages: table.pages,
      hasHeaderAbove: Boolean(table.hasHeaderAbove),
      parts: table.parts,
      held: table.held.length,
      heldSample: table.held[0] || null,
      unfit: table.unfit.length,
      unfitSample: table.unfit[0] || null,
      cut: table.cut,
      broken: table.rows.reduce((count, row) => row.reduce((sum, text) => sum + countBrokenCharacters(text), count), 0)
    };
  });
  return {
    bytes: writeWebWorkbook(book),
    disguise: { kind: "html", left: page.left, leftText: page.leftText, more: page.more, sheets }
  };
}

// The rows, as wide as the widest, and the merges inside them.
function buildWebWorksheet({ rows, merges }) {
  const width = rows.reduce((most, row) => Math.max(most, row.length), 1);
  // What a merge covers beyond the last row or column holds nothing.
  const last = { r: rows.length - 1, c: width - 1 };
  return {
    ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: last }),
    merges: merges
      .filter(({ s }) => s.c <= last.c)
      .map(({ s, e }) => ({ s, e: { r: Math.min(e.r, last.r), c: Math.min(e.c, last.c) } }))
      .filter(({ s, e }) => e.r > s.r || e.c > s.c),
    rows
  };
}

// The tables of a web page as bytes to keep and to read again, as those of an Excel file are: a line of JSON with the
// names, then one for each worksheet. Not an .xlsx: writing one and reading it back takes longer than all the rest.
function writeWebWorkbook(sheets) {
  const lines = [JSON.stringify(sheets.map(({ name }) => name)), ...sheets.map(({ ref, merges, rows }) => JSON.stringify({ ref, merges, rows }))];
  return new TextEncoder().encode(lines.join("\n")).buffer;
}

// An .xlsx begins with PK, an .xls with a byte that is no letter.
function isWebWorkbook(buffer) {
  return new Uint8Array(buffer, 0, Math.min(1, buffer.byteLength))[0] === 0x5b;
}

// The names, or a worksheet as SheetJS gives one but for its cells: webRows has them, all texts.
function readWebWorkbook(buffer, sheetName = null) {
  const lines = new TextDecoder().decode(buffer).split("\n");
  const names = JSON.parse(lines[0]);
  if (sheetName === null) return names;
  const { ref, merges, rows } = JSON.parse(lines[names.indexOf(sheetName) + 1]);
  return { "!ref": ref, "!merges": merges, webRows: rows };
}

const EXCEL_MALFORMED_ERROR = Lp("Excel 文件格式异常或文件已损坏，无法解析。请确认文件是有效的 XLSX 或 XLS 文件。", "The Excel file is malformed or damaged and cannot be read. Make sure it is a valid XLSX or XLS file.");

// The worksheet names alone. bookSheets stops after the workbook part, so a large file shows
// its list of worksheets without parsing a cell.
function readExcelSheetNames(buffer) {
  if (isWebWorkbook(buffer)) return readWebWorkbook(buffer);
  let names;
  try {
    names = XLSX.read(buffer, { type: "array", bookSheets: true }).SheetNames;
  } catch {
    throw languageError(isLockedXls(buffer) ? formatNotWorkbookError("locked", "") : EXCEL_MALFORMED_ERROR);
  }
  return Array.isArray(names) ? names.filter(Boolean) : [];
}

// One worksheet of the file's bytes, read and checked the way an import reads it; every
// Excel import uses it. Throws a languageError on an empty sheet and on every check of
// readExcelSheetTable(); changes nothing in the state. cellNF keeps each cell's number format
// string (cell.z) for format hints; sheets: parses that sheet only (SheetJS 0.20.3 still parses
// every sheet of an .xls, with the same result).
function readExcelSheet(buffer, sheetName) {
  const worksheet = readExcelWorksheet(buffer, sheetName);
  try {
    return readExcelSheetTable(worksheet, sheetName);
  } catch (error) {
    // Parsed already, for choosing the header rows of it (buildExcelHeaderProblem()).
    if (error?.headerError) error.worksheet = worksheet;
    throw error;
  }
}

// What an error about the header becomes: { reason, file } for the panel that asks for the header rows
// (openHeaderPicker()), or null for any other error of readExcelSheet().
function buildExcelHeaderProblem(error, bytes, sheetName, fileName, workbook = null, disguise = workbook?.disguise ?? null) {
  if (!error?.headerError) return null;
  const { code, columnIndex, field } = error.headerError;
  return {
    reason: { code, column: columnIndex + 1, field },
    file: buildExcelHeaderFile(error.worksheet, { bytes, sheetName, ...(disguise ? { disguise } : {}) }, fileName, workbook)
  };
}

function readExcelWorksheet(buffer, sheetName) {
  if (isWebWorkbook(buffer)) return readWebWorkbook(buffer, sheetName);
  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: "array", cellDates: true, cellNF: true, sheets: sheetName });
  } catch {
    throw languageError(EXCEL_MALFORMED_ERROR);
  }
  const worksheet = workbook.Sheets?.[sheetName];
  if (!worksheet || !worksheet["!ref"]) {
    throw languageError(Lp(`工作表「${sheetName}」为空，请选择包含表头和数据的工作表。`, `The worksheet “${sheetName}” is empty; choose one with a header row and data.`));
  }
  return worksheet;
}

// 换一个工作表: another sheet of the file under analysis, read and checked first. Only a sheet
// that passes starts a new import (beginImport() resets the analysis and the kept bytes, so they
// are held here and given back by importExcelSheet()); the result is what uploading the file and
// choosing that sheet gives. A sheet that fails leaves the analysis as it is, the error under the
// list it was clicked in (place: "sidebar" or "upload") and the focus on that item; one whose header
// cannot be read is given back ({ reason, file }) for the panel that asks for its header rows.
async function switchExcelSheet(sheetName, place) {
  const kept = state.keptExcel;
  if (!kept || !kept.sheetNames.includes(sheetName) || sheetName === state.sourceSheetName) return;
  if (document.body.classList.contains("is-loading") || state.pendingExcel) return;
  const importIdBefore = state.activeImportId;
  setImportBusy(true);
  setSheetSwitchBusy(place, true);
  writeSheetSwitchMessage(place, () => formatSheetReading(sheetName));
  await yieldToBrowser();
  // A file dropped meanwhile began another import; this switch is over.
  if (state.activeImportId !== importIdBefore || state.keptExcel !== kept) return;
  let table;
  try {
    table = readExcelSheet(kept.bytes, sheetName);
  } catch (error) {
    setImportBusy(false);
    setSheetSwitchBusy(place, false);
    const problem = buildExcelHeaderProblem(error, kept.bytes, sheetName, kept.fileName, kept);
    writeSheetSwitchMessage(place, problem ? "" : errorMessageBuilder(error), "error");
    if (!problem) focusSheetSwitchItem(place, sheetName);
    return problem;
  }
  const importId = beginImport();
  // An unexpected error in the commit ends the import with the error (nothing is left loading).
  try {
    importExcelSheet(table, kept.fileName, sheetName, importId, kept);
  } catch (error) {
    showError(errorMessageBuilder(error), importId);
  }
}

// One frame for the browser to draw a message before a long synchronous task.
function yieldToBrowser() {
  return new Promise((resolve) => window.requestAnimationFrame(() => setTimeout(resolve, 0)));
}

// disguise: of a web page (readWebPageAsWorkbook()), null for a true workbook.
function showExcelSheetSelection(bytes, fileName, sheetNames, importId, disguise = null) {
  if (!isCurrentImport(importId)) return;
  setImportBusy(false);
  state.pendingExcel = { bytes, fileName, sheetNames, importId, ...(disguise ? { disguise } : {}) };
  dom.excelWorkbookName.textContent = L(`${fileName} · 共 ${sheetNames.length} 个工作表`, `${fileName} · ${sheetNames.length} worksheets`);
  dom.excelSheetSelect.innerHTML = "";
  sheetNames.forEach((sheetName) => {
    const option = document.createElement("option");
    option.value = sheetName;
    option.textContent = formatSheetOption(sheetName, disguise);
    dom.excelSheetSelect.appendChild(option);
  });
  writeOneOffMessage(dom.sheetSelectionMessage, "sheet-selection-message", () => L("请选择一个工作表，确认后再生成分析结果。", "Choose a worksheet, then confirm to analyze it."));
  dom.sheetSelectionPanel.classList.remove("hidden");
  dom.statusPanel.className = "status-panel hidden";
  clearStatusMessage();
}

async function analyzeSelectedExcelSheet() {
  const pending = state.pendingExcel;
  if (!pending || !isCurrentImport(pending.importId)) {
    showError(() => L("Excel 工作簿状态已失效，请重新上传文件。", "The Excel workbook is no longer available; upload the file again."));
    return;
  }

  const sheetName = dom.excelSheetSelect.value;
  if (!sheetName) {
    showSheetSelectionError(() => L("请选择一个工作表后再继续。", "Choose a worksheet to continue."));
    return;
  }

  // Reading the chosen sheet is the long task now; say so first and let the page draw it.
  setImportBusy(true);
  writeOneOffMessage(dom.sheetSelectionMessage, "sheet-selection-message", () => formatSheetReading(sheetName));
  await yieldToBrowser();
  // A file dropped meanwhile began another import.
  if (state.pendingExcel !== pending || !isCurrentImport(pending.importId)) return;
  const workbook = { bytes: pending.bytes, fileName: pending.fileName, sheetNames: pending.sheetNames, ...(pending.disguise ? { disguise: pending.disguise } : {}) };
  let table;
  try {
    table = readExcelSheet(pending.bytes, sheetName);
  } catch (error) {
    const problem = buildExcelHeaderProblem(error, pending.bytes, sheetName, pending.fileName, workbook);
    if (problem) {
      showError(errorMessageBuilder(error), pending.importId, problem);
      return;
    }
    setImportBusy(false);
    showSheetSelectionError(errorMessageBuilder(error));
    // The button was disabled while the sheet was read, which takes the focus away from it.
    dom.confirmSheetSelection.focus();
    return;
  }
  // An unexpected error in the commit ends the import with the error (nothing is left loading).
  try {
    importExcelSheet(table, pending.fileName, sheetName, pending.importId, workbook);
  } catch (error) {
    showError(errorMessageBuilder(error), pending.importId);
  }
}

// table: what readExcelSheet() returned. kept: { bytes, fileName, sheetNames } of the file, kept
// for 换一个工作表 when it has more than one worksheet; null otherwise. bytes: the same bytes, kept
// for choosing the header rows of any file. disguise: what readWebPageAsWorkbook() says of a web page.
function importExcelSheet(table, fileName, sheetName, importId, kept = null, bytes = kept?.bytes ?? null, disguise = kept?.disguise ?? null) {
  if (!isCurrentImport(importId)) return;
  const { fields, rows, rowNumbers, numberFormatHints, headerDetection = null, headerRows = null, formulaErrors = null, dateCells = null, spaceRows = [] } = table;

  state.pendingExcel = null;
  // Before the commit: what it draws may show the worksheets, and a commit that fails resets it.
  state.keptExcel = kept && kept.sheetNames.length > 1 ? kept : null;
  state.keptSource = bytes ? { bytes, sheetName, ...(disguise ? { disguise } : {}) } : null;
  // The list's message (“正在读取并分析…”) goes with the list.
  writeOneOffMessage(dom.sheetSelectionMessage, "sheet-selection-message", "");
  dom.sheetSelectionPanel.classList.add("hidden");
  setStatus(L(`正在分析 ${fileName} · ${sheetName} ...`, `Analyzing ${fileName} · ${sheetName} ...`));
  commitTabularData(fields, rows, fileName, importId, [], sheetName, numberFormatHints, headerDetection, rowNumbers, formulaErrors, dateCells, headerRows, spaceRows);
}

// Reads one worksheet into { fields, rows, rowNumbers, headerRows, numberFormatHints } plus
// headerDetection when title rows above the header were skipped, spaceRows when rows held only spaces, formulaErrors when
// cells hold formula errors and dateCells when cells hold dates. Row numbers follow the
// !ref start.
function readExcelSheetTable(worksheet, sheetName) {
  const rawRows = readExcelRawRows(worksheet, sheetName);
  const firstRowNumber = XLSX.utils.decode_range(worksheet["!ref"]).s.r + 1;
  const table = buildExcelTabularData(
    rawRows,
    rawRows,
    sheetName,
    createExcelNumberFormatReader(worksheet),
    firstRowNumber,
    createExcelCellErrorReader(worksheet)
  );
  // Without rows skipped, the header is the first row that holds anything.
  const first = table.headerDetection?.headerRowNumber ?? firstRowNumber + rawRows.findIndex(excelRowHasValue);
  return { ...table, headerRows: { first, count: 1 } };
}

// The worksheet's own values, one array per row from the !ref start.
function readExcelRawRows(worksheet, sheetName) {
  validateExcelWorksheetLimits(worksheet, sheetName);
  if (worksheet.webRows) {
    const width = XLSX.utils.decode_range(worksheet["!ref"]).e.c + 1;
    return worksheet.webRows.map((row) => Array.from({ length: width }, (_, column) => row[column] ?? ""));
  }

  const rawRows = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: "",
    raw: true,
    blankrows: true
  });
  restoreNonDateCellsUnderDateFormat(rawRows, worksheet);
  return rawRows;
}

// SheetJS 0.20.3 applies a date number format to text and boolean cells too under
// sheet_to_json(raw: true): "待定" becomes an Invalid Date, "" and spaces 1899-12-31,
// TRUE 1900-01-01. A whole column set to a date format does this to its header and
// to every text typed into it. Only number and date cells are dates; the others get
// their own value back.
function restoreNonDateCellsUnderDateFormat(rawRows, worksheet) {
  const range = XLSX.utils.decode_range(worksheet["!ref"]);
  rawRows.forEach((row, rowIndex) => {
    for (let columnIndex = 0; columnIndex < row.length; columnIndex += 1) {
      const value = row[columnIndex];
      if (typeof value !== "object" || value === null || !isDateObject(value)) continue;
      const cell = worksheet[XLSX.utils.encode_cell({ r: range.s.r + rowIndex, c: range.s.c + columnIndex })];
      if (cell && (cell.t === "s" || cell.t === "b")) row[columnIndex] = cell.v;
    }
  });
}

// Percent hints inspect only the first data rows below the header, so large
// sheets do not pay for a second full cell scan. The cost: a percent format
// that first appears after this many rows is not recognized.
const EXCEL_FORMAT_SAMPLE_ROWS = 1000;

// Returns a reader for one sheet_to_json({ header: 1 }) row index: numeric
// cells get cell.z, every other position stays empty. Formatted text (cell.w)
// is not used for values because it depends on the runtime time zone and can shift
// dates by one day; only error cells read it (readExcelErrorText()).
function createExcelNumberFormatReader(worksheet) {
  const range = XLSX.utils.decode_range(worksheet["!ref"]);
  const columnNames = [];
  for (let column = range.s.c; column <= range.e.c; column += 1) {
    columnNames.push(XLSX.utils.encode_col(column));
  }
  return (rowIndex) => {
    const formats = [];
    columnNames.forEach((columnName, columnIndex) => {
      const cell = worksheet[`${columnName}${range.s.r + rowIndex + 1}`];
      if (cell?.t === "n") formats[columnIndex] = String(cell.z ?? "General");
    });
    return formats;
  };
}

// SheetJS's error codes; cell.v holds one of them. Its own placeholder for an unknown code
// (255, "#WTF?") is no Excel error and is left out, so it reads as "#错误".
const EXCEL_ERROR_CODES = Object.freeze({ 0: "#NULL!", 7: "#DIV/0!", 15: "#VALUE!", 23: "#REF!", 29: "#NAME?", 36: "#NUM!", 42: "#N/A", 43: "#GETTING_DATA" });
const EXCEL_ERROR_TEXT_PATTERN = /^#[A-Z0-9/_!?]+$/;
const EXCEL_UNKNOWN_ERROR_TEXT = "#WTF?";

// What an error cell holds when neither its text nor its code is known. It is data,
// shown as it is in both languages (no translation), like the error texts themselves.
const FORMULA_ERROR_FALLBACK = "#错误";

// The text of a t:"e" cell. Only such cells read cell.w: it is the error's own text,
// not a formatted value, so the time zone cannot change it, and #SPILL! / #CALC! have
// nothing else (no cell.v).
function readExcelErrorText(cell) {
  if (cell.w !== EXCEL_UNKNOWN_ERROR_TEXT && EXCEL_ERROR_TEXT_PATTERN.test(cell.w)) return cell.w;
  return EXCEL_ERROR_CODES[cell.v] ?? FORMULA_ERROR_FALLBACK;
}

// Returns a reader for one position of a sheet_to_json({ header: 1 }) table: the error
// text of a t:"e" cell, otherwise "". Called only for cells that read as empty.
function createExcelCellErrorReader(worksheet) {
  const range = XLSX.utils.decode_range(worksheet["!ref"]);
  return (rowIndex, columnIndex) => {
    const cell = worksheet[XLSX.utils.encode_col(range.s.c + columnIndex) + (range.s.r + rowIndex + 1)];
    return cell?.t === "e" ? readExcelErrorText(cell) : "";
  };
}

function isPercentNumberFormat(format) {
  // Quoted text and backslash-escaped characters are literals, not a percent scale.
  return String(format ?? "").replace(/\\.|"[^"]*"/g, "").includes("%");
}

function buildExcelNumberFormatHints(fields, usedColumnIndexes, dataPairs, readNumberFormats) {
  const sampledFormats = dataPairs
    .slice(0, EXCEL_FORMAT_SAMPLE_ROWS)
    .map((pair) => readNumberFormats(pair.index));
  const hints = Object.create(null);
  fields.forEach((field, fieldIndex) => {
    const columnIndex = usedColumnIndexes[fieldIndex];
    let numericCells = 0;
    let percentCells = 0;
    sampledFormats.forEach((formats) => {
      const format = formats[columnIndex];
      if (typeof format !== "string") return;
      numericCells += 1;
      if (isPercentNumberFormat(format)) percentCells += 1;
    });
    if (percentCells * 2 > numericCells) hints[field] = "percent";
  });
  return hints;
}

// firstRowNumber is the worksheet row number of formattedRows[0] (the !ref start row);
// rowNumbers[i] is the worksheet row of rows[i]; formulaErrors[i] the { field: error text }
// of rows[i] or null (formulaErrors itself is left out without any error); dateCells[i] the
// { field: true } of the date cells of rows[i] or null, left out alike. readCellError(rowIndex,
// columnIndex) is asked only about cells that read as empty.
function buildExcelTabularData(formattedRows, rawRows, sheetName = L("当前工作表", "this worksheet"), readNumberFormats = null, firstRowNumber = 1, readCellError = null) {
  const rowCount = Math.max(formattedRows?.length || 0, rawRows?.length || 0);
  const rowPairs = Array.from({ length: rowCount }, (_, index) => ({
    index,
    formatted: Array.isArray(formattedRows?.[index]) ? formattedRows[index] : [],
    raw: Array.isArray(rawRows?.[index]) ? rawRows[index] : []
  }));

  while (rowPairs.length && !excelRowHasValue(rowPairs[0].formatted) && !excelRowHasValue(rowPairs[0].raw)) {
    rowPairs.shift();
  }
  while (rowPairs.length && !excelRowHasValue(rowPairs[rowPairs.length - 1].formatted) && !excelRowHasValue(rowPairs[rowPairs.length - 1].raw)) {
    rowPairs.pop();
  }

  if (!rowPairs.length) {
    throw languageError(Lp(`工作表「${sheetName}」为空，请选择包含表头和数据的工作表。`, `The worksheet “${sheetName}” is empty; choose one with a header row and data.`));
  }

  const { position: headerPosition, attempted: titleSkipAttempted } = findExcelHeaderPosition(rowPairs);

  // The row limit counts data rows below the header, not skipped title rows.
  if (rowPairs.length - 1 - headerPosition > IMPORT_LIMITS.maxRows) {
    throw languageError(Lp(`工作表「${sheetName}」超过 ${formatInteger(IMPORT_LIMITS.maxRows)} 行数据限制，请拆分后重试。`, `The worksheet “${sheetName}” is over the limit of ${formatInteger(IMPORT_LIMITS.maxRows)} rows of data; split it and try again.`));
  }

  const headerPair = rowPairs[headerPosition];
  const dataPairs = rowPairs.slice(headerPosition + 1);
  const usedColumnIndexes = getExcelUsedColumnIndexes(headerPair, dataPairs);

  if (usedColumnIndexes.length > IMPORT_LIMITS.maxColumns) {
    throw languageError(Lp(`工作表「${sheetName}」超过 ${formatInteger(IMPORT_LIMITS.maxColumns)} 列限制，请减少字段后重试。`, `The worksheet “${sheetName}” is over the limit of ${formatInteger(IMPORT_LIMITS.maxColumns)} columns; remove some columns and try again.`));
  }

  if (!usedColumnIndexes.length) {
    throw languageError(Lp(`工作表「${sheetName}」为空，请选择包含表头和数据的工作表。`, `The worksheet “${sheetName}” is empty; choose one with a header row and data.`));
  }

  const headerCheck = checkExcelHeaderFields(headerPair, usedColumnIndexes);
  if (headerCheck.error) {
    const error = languageError(() => {
      const text = excelHeaderErrorMessage(headerCheck.error, sheetName);
      return titleSkipAttempted ? `${text}${formatTitleRowFallbackHint(firstRowNumber + headerPair.index)}` : text;
    });
    error.headerError = headerCheck.error;
    throw error;
  }
  const { fields } = headerCheck;

  const keptPairs = dataPairs
    .filter((pair) => usedColumnIndexes.some((columnIndex) => !isMissing(pair.formatted[columnIndex]) || !isMissing(pair.raw[columnIndex])));
  let formulaErrors = null;
  let dateCells = null;
  // Rows with the same date fields share one frozen record, so a sheet of dates builds a few
  // records instead of one per row. Object.create(null): a field named constructor or toString
  // must not look like a date cell.
  const nextDateCells = new Map();
  const withDateCell = (current, field) => {
    let byField = nextDateCells.get(current);
    if (!byField) nextDateCells.set(current, (byField = new Map()));
    let next = byField.get(field);
    if (!next) byField.set(field, (next = Object.freeze(Object.assign(Object.create(null), current, { [field]: true }))));
    return next;
  };
  const rows = keptPairs
    .map((pair, position) => fields.reduce((row, field, fieldIndex) => {
      const columnIndex = usedColumnIndexes[fieldIndex];
      row[field] = normalizeExcelCellValue(
        pair.formatted[columnIndex],
        pair.raw[columnIndex]
      );
      const rawValue = pair.raw[columnIndex];
      if (typeof rawValue === "object" && rawValue !== null && row[field] !== "" && isDateObject(rawValue)) {
        dateCells ??= new Array(keptPairs.length).fill(null);
        dateCells[position] = withDateCell(dateCells[position], field);
      }
      const error = row[field] === "" && readCellError ? readCellError(pair.index, columnIndex) : "";
      if (error) {
        formulaErrors ??= new Array(keptPairs.length).fill(null);
        formulaErrors[position] ??= Object.create(null);
        formulaErrors[position][field] = error;
      }
      return row;
    }, Object.create(null)));

  if (!rows.length) {
    throw languageError(Lp(`工作表「${sheetName}」只有表头，没有可分析的数据行。`, `The worksheet “${sheetName}” has only a header row and no data to analyze.`));
  }

  const result = { fields, rows, rowNumbers: keptPairs.map((pair) => firstRowNumber + pair.index) };
  if (keptPairs.length < dataPairs.length) {
    const first = dataPairs[0].index;
    const spaceRows = listSpaceRows(dataPairs, keptPairs.map((pair) => pair.index - first), (pair) => pair.raw.some((value) => typeof value === "string" && value !== ""));
    if (spaceRows.length) result.spaceRows = spaceRows.map((position) => firstRowNumber + first + position);
  }
  if (formulaErrors) result.formulaErrors = formulaErrors;
  if (dateCells) result.dateCells = dateCells;
  if (headerPosition) {
    // Rows above the header count as headerRowNumber - 1; only non-empty ones are kept.
    result.headerDetection = {
      headerRowNumber: firstRowNumber + headerPair.index,
      skippedRows: rowPairs.slice(0, headerPosition)
        .map((pair) => ({
          rowNumber: firstRowNumber + pair.index,
          cells: pair.formatted.filter((value) => !isMissing(value)).map(displayValue)
        }))
        .filter((row) => row.cells.length)
    };
  }
  if (readNumberFormats) {
    result.numberFormatHints = buildExcelNumberFormatHints(fields, usedColumnIndexes, dataPairs, readNumberFormats);
  }
  return result;
}

// Position in rowPairs of the header row. It stays 0 unless the first non-empty
// row fails the header checks, detectHeaderRow() finds a header below title rows
// within the first rows, and that row passes the same checks against every row.
// attempted tells whether the first row was a skippable title row.
function findExcelHeaderPosition(rowPairs) {
  if (!findExcelHeaderErrorAt(rowPairs, 0)) return { position: 0, attempted: false };
  const sampleRows = rowPairs.slice(0, HEADER_SCAN_ROWS + HEADER_DETECTION_DATA_ROWS).map((pair) => pair.raw);
  const detection = detectHeaderRow(sampleRows, "excel");
  const accepted = detection.status === "skipped" && detection.headerIndex
    && !findExcelHeaderErrorAt(rowPairs, detection.headerIndex);
  return { position: accepted ? detection.headerIndex : 0, attempted: detection.attempted };
}

// Appended to a header error when the first non-empty row looked like a title
// but no header row below it could be confirmed.
function formatTitleRowFallbackHint(rowNumber) {
  return L(
    `第 ${rowNumber} 行看起来像标题。如果表头不在第 ${rowNumber} 行，请删除表头上方的标题行后重新上传。`,
    `Row ${rowNumber} looks like a title. If the header is not on row ${rowNumber}, delete the title rows above the header and upload the file again.`
  );
}

function findExcelHeaderErrorAt(rowPairs, position) {
  const headerPair = rowPairs[position];
  const usedColumnIndexes = getExcelUsedColumnIndexes(headerPair, rowPairs.slice(position + 1));
  return usedColumnIndexes.length ? checkExcelHeaderFields(headerPair, usedColumnIndexes).error : null;
}

// Columns that hold a header cell or any data value; empty trailing columns drop out.
function getExcelUsedColumnIndexes(headerPair, dataPairs) {
  const maxColumns = [headerPair, ...dataPairs]
    .reduce((max, pair) => Math.max(max, pair.formatted.length, pair.raw.length), 0);
  return Array.from({ length: maxColumns }, (_, index) => index).filter((columnIndex) =>
    !isMissing(headerPair.formatted[columnIndex])
      || dataPairs.some((pair) => !isMissing(pair.formatted[columnIndex]) || !isMissing(pair.raw[columnIndex]))
  );
}

// Excel header rules: every used column needs a non-empty text header, and the
// trimmed names must be unique. Returns { fields } or { error }, checked column by column.
function checkExcelHeaderFields(headerPair, usedColumnIndexes) {
  const fields = [];
  for (const columnIndex of usedColumnIndexes) {
    const formattedHeader = headerPair.formatted[columnIndex];
    if (isMissing(formattedHeader)) return { error: { code: "missingHeader", columnIndex } };
    if (typeof headerPair.raw[columnIndex] !== "string") return { error: { code: "nonTextHeader", columnIndex } };
    fields.push(normalizeFieldName(formattedHeader));
  }
  const duplicateFields = fields.filter((field, index) => fields.indexOf(field) !== index);
  if (duplicateFields.length) return { error: { code: "duplicateHeader", field: duplicateFields[0] } };
  return { fields };
}

function excelHeaderErrorMessage(error, sheetName) {
  if (error.code === "missingHeader") {
    return L(`工作表「${sheetName}」的第 ${error.columnIndex + 1} 列缺少表头，请补充字段名后重新上传。`, `Column ${error.columnIndex + 1} of the worksheet “${sheetName}” has no header; add a column name and upload the file again.`);
  }
  if (error.code === "nonTextHeader") {
    return L(`工作表「${sheetName}」未识别到有效文本表头；第 ${error.columnIndex + 1} 列首行不是字段名。`, `No text header was found in the worksheet “${sheetName}”: the first row of column ${error.columnIndex + 1} is not a column name.`);
  }
  return L(`工作表「${sheetName}」包含重复表头「${error.field}」，请修改后重新上传。`, `The worksheet “${sheetName}” has the header “${error.field}” more than once; change it and upload the file again.`);
}

function excelRowHasValue(row) {
  return Array.isArray(row) && row.some((value) => !isMissing(value));
}

function normalizeExcelDateValue(value) {
  const date = toDate(value);
  return date ? formatIsoDate(date) : null;
}

function normalizeExcelCellValue(formattedValue, rawValue) {
  if (isDateObject(rawValue)) {
    return normalizeExcelDateValue(rawValue) || "";
  }
  if (["string", "number", "boolean", "bigint"].includes(typeof rawValue)) {
    return String(rawValue);
  }
  return formattedValue === null || formattedValue === undefined
    ? ""
    : String(formattedValue);
}

// A true workbook, .xlsx or .xls, whichever of the two it is called (v4.7.0: SheetJS goes by the bytes too). Anything else
// is refused, with what it is when that can be told.
function validateExcelFileSignature(buffer, fileName) {
  const kind = sniffExcelFile(buffer);
  if (kind === "locked" || kind === "xml" || kind === "mhtml") throw languageError(formatNotWorkbookError(kind, fileName));
  if (kind !== "xlsx" && kind !== "xls") {
    throw languageError(Lp("Excel 文件格式与扩展名不匹配或文件已损坏。请重新导出为有效的 XLSX 或 XLS 文件后再上传。", "The Excel file does not match its extension or is damaged. Export it again as a valid XLSX or XLS file and upload it."));
  }
}

function validateExcelWorksheetLimits(worksheet, sheetName) {
  let range;
  try {
    range = XLSX.utils.decode_range(worksheet["!ref"]);
  } catch {
    throw languageError(Lp(`工作表「${sheetName}」的使用区域无效，无法解析。`, `The used range of the worksheet “${sheetName}” is not valid, so it cannot be read.`));
  }

  const dataRowCount = range.e.r - range.s.r;
  const columnCount = range.e.c - range.s.c + 1;
  // An early, coarse check: title rows above the header may still be skipped, so
  // allow HEADER_SCAN_ROWS extra rows; buildExcelTabularData() applies the exact limit.
  if (dataRowCount > IMPORT_LIMITS.maxRows + HEADER_SCAN_ROWS) {
    throw languageError(Lp(`工作表「${sheetName}」超过 ${formatInteger(IMPORT_LIMITS.maxRows)} 行数据限制，请拆分后重试。`, `The worksheet “${sheetName}” is over the limit of ${formatInteger(IMPORT_LIMITS.maxRows)} rows of data; split it and try again.`));
  }
  if (columnCount > IMPORT_LIMITS.maxColumns) {
    throw languageError(Lp(`工作表「${sheetName}」超过 ${formatInteger(IMPORT_LIMITS.maxColumns)} 列限制，请减少字段后重试。`, `The worksheet “${sheetName}” is over the limit of ${formatInteger(IMPORT_LIMITS.maxColumns)} columns; remove some columns and try again.`));
  }
}

// message: a text or a function writing it (written again after a language switch).
function showSheetSelectionError(message) {
  writeOneOffMessage(dom.sheetSelectionMessage, "sheet-selection-message", message, "error");
}

// retry is set only for the one re-parse below skipped title rows:
// { lineOffset, headerDetection, firstError(), firstReason() }. wholeText drops the row preview, for
// the one re-parse after blank lines filled it (see handleParsedData()). origin: the file's
// { bytes, encoding }, kept for choosing the header rows; without it the text itself is kept.
// chosen is set only by readCsvWithHeaderRows(), whose text begins with a header line of its own:
// { lineOffset, width, meta, take(table) }. The table goes to take() instead of being
// committed, and an error is thrown instead of shown.
function parseCsvText(text, sourceName, importId = beginImport(), retry = null, wholeText = false, origin = null, chosen = null) {
  if (!isCurrentImport(importId)) return;
  assertRuntimeDependency("Papa", Lp("CSV 解析组件加载失败，请刷新页面重试。", "The CSV reader failed to load; refresh the page and try again."));
  const blankLines = countLeadingBlankLines(text);
  Papa.parse(text, {
    header: true,
    skipEmptyLines: true,
    ...(wholeText ? {} : { preview: IMPORT_LIMITS.maxRows + 1 }),
    // PapaParse workers cannot clone transformHeader functions. Keep parsing on
    // the main thread so protected and duplicate header handling remains intact.
    worker: false,
    // From PapaParse 5.5 a blank first line is the header; before it was passed over. Passed over here.
    skipFirstNLines: blankLines,
    transformHeader: encodeCsvHeaderForParser,
    ...(chosen ? { delimiter: chosen.meta.delimiter, newline: chosen.meta.newline } : {}),
    complete: (results) => handleParsedData(countSkippedLines(results, blankLines), sourceName, importId, { text, retry, wholeText, origin: origin || { text }, chosen }),
    error: (error) => showError(retry ? () => retry.firstError() : errorMessageBuilder(error), importId)
  });
}

// The blank lines a text begins with, all with the same line break; a line of "" is blank too.
function countLeadingBlankLines(text) {
  const first = /^(?:"")?(\r\n|\n|\r)/.exec(text);
  if (!first) return 0;
  const line = first[1];
  let count = 0;
  for (let at = 0; ; count += 1) {
    if (text.startsWith(line, at)) at += line.length;
    else if (text.startsWith(`""${line}`, at)) at += 2 + line.length;
    else return count;
  }
}

// PapaParse counts the row of a Quotes error over every line it read, the ones it was told to skip left out. Put back,
// so that findCsvRecordLines() and findCsvRecordLine(), which read the whole text, find the same record.
function countSkippedLines(results, skipped) {
  if (!skipped) return results;
  return { ...results, errors: results.errors.map((error) => error.type === "Quotes" && Number.isInteger(error.row) ? { ...error, row: error.row + skipped } : error) };
}

// Finds the header below title rows of a CSV whose first row failed the header
// checks. Returns { offset, lineOffset, headerDetection, titleHint }: offset is the
// header row's first character and lineOffset the physical lines above it.
// headerDetection is null when no header was found; titleHint() writes the fallback
// hint for the first non-empty row, or "" when skipping was not tried.
function findCsvHeaderBelowTitleRows(text) {
  const rows = [];
  const starts = [];
  let cursor = 0;
  Papa.parse(text, {
    header: false,
    skipEmptyLines: false,
    preview: HEADER_SCAN_ROWS + HEADER_DETECTION_DATA_ROWS,
    worker: false,
    step: (results) => {
      rows.push(results.data);
      starts.push(cursor);
      cursor = results.meta.cursor;
    }
  });
  const detection = detectHeaderRow(rows, "csv");
  const lineNumbers = lineNumbersAtOffsets(text, starts);
  const lineNumberAt = (index) => lineNumbers[index] ?? 1;
  const firstIndex = Math.max(0, rows.findIndex((row) => countNonEmptyCells(row) > 0));
  // A function, so a language switch writes the hint again.
  const titleRow = detection.attempted ? lineNumberAt(firstIndex) : null;
  const titleHint = () => (titleRow === null ? "" : formatTitleRowFallbackHint(titleRow));
  if (detection.status !== "skipped" || !detection.headerIndex) return { headerDetection: null, titleHint };
  const headerRowNumber = lineNumberAt(detection.headerIndex);
  return {
    titleHint,
    offset: starts[detection.headerIndex],
    lineOffset: headerRowNumber - 1,
    headerDetection: {
      headerRowNumber,
      skippedRows: detection.skippedIndexes
        .map((index) => ({
          rowNumber: lineNumberAt(index),
          cells: rows[index].filter((value) => !isMissing(value)).map(displayValue)
        }))
        .filter((row) => row.cells.length)
    }
  };
}

// File line (1-based) at each text offset: the line breaks before it plus one,
// where "\r\n", a lone "\r" and a lone "\n" each end one line. Counting carries on
// from the previous offset, so ascending offsets cost one pass over the text.
function lineNumbersAtOffsets(text, offsets) {
  let position = 0;
  let breaks = 0;
  return offsets.map((offset) => {
    if (offset < position) {
      position = 0;
      breaks = 0;
    }
    for (; position < offset; position += 1) {
      const code = text.charCodeAt(position);
      // A "\n" right after "\r" closes the same line break.
      if (code === 13 || (code === 10 && text.charCodeAt(position - 1) !== 13)) breaks += 1;
    }
    return breaks + 1;
  });
}

// The indexes of the rows of spaces above the last row kept. keptIndexes: the indexes of the rows kept, rising.
function listSpaceRows(rows, keptIndexes, isSpaceRow) {
  const kept = new Set(keptIndexes);
  const last = keptIndexes[keptIndexes.length - 1];
  const found = [];
  for (let index = 0; index < last; index += 1) {
    if (!kept.has(index) && isSpaceRow(rows[index])) found.push(index);
  }
  return found;
}

// A record skipEmptyLines:true drops: a single empty cell.
function isBlankCsvRecord(record) {
  return record.length === 1 && record[0] === "";
}

// File lines where the records of a parsed CSV start. A second PapaParse pass
// (header:false, synchronous step) reads the same text with the main parse's
// delimiter and line break; a record starts at the previous step's cursor.
// records[i] covers every record read (header and blank records included, as
// PapaParse Quotes errors count them); data[i] each data record (blank records
// dropped before the first remaining one is taken as the header, as PapaParse does,
// and as results.data and FieldMismatch errors count them); header: the header record. Returns
// null when the data record count differs from dataRowCount.
function findCsvRecordLines(text, meta, dataRowCount) {
  const starts = [];
  const blank = [];
  let cursor = 0;
  Papa.parse(text, {
    header: false,
    skipEmptyLines: false,
    worker: false,
    delimiter: meta?.delimiter,
    newline: meta?.linebreak,
    step: (results) => {
      starts.push(cursor);
      blank.push(isBlankCsvRecord(results.data));
      cursor = results.meta.cursor;
    }
  });
  const records = lineNumbersAtOffsets(text, starts);
  const [header, ...data] = records.filter((_, index) => !blank[index]);
  return data.length === dataRowCount ? { records, header, data } : null;
}

// File line where one record starts, reading the text only up to it: index counts
// every record (Quotes errors), or with dataRecords the data records (FieldMismatch
// errors). null when the text holds fewer records.
function findCsvRecordLine(text, meta, index, dataRecords) {
  // The header is the first non-empty record, so data record k is non-empty record k + 1.
  const target = dataRecords ? index + 1 : index;
  let position = -1;
  let start = null;
  let cursor = 0;
  Papa.parse(text, {
    header: false,
    skipEmptyLines: false,
    worker: false,
    delimiter: meta?.delimiter,
    newline: meta?.linebreak,
    step: (results, parser) => {
      if (start !== null) return;
      if (!dataRecords || !isBlankCsvRecord(results.data)) position += 1;
      if (position === target) {
        start = cursor;
        parser.abort();
      }
      cursor = results.meta.cursor;
    }
  });
  return start === null ? null : lineNumbersAtOffsets(text, [start])[0];
}

// File line of a PapaParse error from findCsvRecordLines(): Quotes rows index every
// record read, FieldMismatch rows the data records. null without a row or lines.
function parseErrorLineNumber(error, lines, lineOffset) {
  if (!lines || !Number.isInteger(error.row)) return null;
  const line = error.type === "Quotes" ? lines.records[error.row] : lines.data[error.row];
  return Number.isInteger(line) ? line + lineOffset : null;
}

// Whether text holds more than limit data records: non-empty records (those
// skipEmptyLines:true keeps) after the first one, the header. A header:false pass
// with the main parse's delimiter and line break counts them without keeping any
// row and stops once the count is past the limit.
function csvHasMoreDataRecordsThan(text, meta, limit) {
  let records = 0;
  Papa.parse(text, {
    header: false,
    skipEmptyLines: false,
    worker: false,
    delimiter: meta?.delimiter,
    newline: meta?.linebreak,
    step: (results, parser) => {
      if (isBlankCsvRecord(results.data)) return;
      records += 1;
      if (records > limit + 1) parser.abort();
    }
  });
  return records > limit + 1;
}

// On a CSV header error, re-parse once from the detected header row. message is the
// error text, or a function building it (a line number may cost a pass over the
// text). Returns the error to show now (with the title hint when skipping was
// tried), or "" when the re-parse took over; a failed re-parse then shows that same
// first error, built only then through retry.firstError().
// The error to show: a function (written again after a language switch), or ""
// when the re-parse below the title rows took over. The re-parse's first error is kept per
// language: making it reads the file again (its row number). readReason: the same error for the panel that asks
// for the header rows, kept as firstReason.
function retryCsvBelowTitleRows(source, sourceName, importId, message, readReason) {
  const resolve = () => (typeof message === "function" ? message() : message);
  if (!source || source.retry) return resolve;
  const found = findCsvHeaderBelowTitleRows(source.text);
  if (!found.headerDetection) return () => `${resolve()}${found.titleHint()}`;
  const firstErrors = {};
  parseCsvText(source.text.slice(found.offset), sourceName, importId, {
    lineOffset: found.lineOffset,
    headerDetection: found.headerDetection,
    firstReason: readReason,
    firstError: () => (firstErrors[currentLanguage] ??= `${resolve()}${found.titleHint()}`)
  }, false, source.origin);
  return "";
}

function formatCsvRowLimitError() {
  return L(`CSV 超过 ${formatInteger(IMPORT_LIMITS.maxRows)} 行数据限制，请拆分文件后重试。`, `The CSV is over the limit of ${formatInteger(IMPORT_LIMITS.maxRows)} rows of data; split the file and try again.`);
}

function formatCsvColumnLimitError() {
  return L(`CSV 超过 ${formatInteger(IMPORT_LIMITS.maxColumns)} 列限制，请减少字段后重试。`, `The CSV is over the limit of ${formatInteger(IMPORT_LIMITS.maxColumns)} columns; remove some columns and try again.`);
}

function formatExtraCellError(lineNumber) {
  return L(
    `CSV${lineNumber ? ` 第 ${lineNumber} 行` : ""}的数据列多于表头，继续分析会丢失额外单元格。请补全表头或修正该行后重试。`,
    `${lineNumber ? `Row ${lineNumber} of the CSV` : "A row of the CSV"} has more columns than the header, and the extra cells would be lost. Complete the header or fix the row, then try again.`
  );
}

function formatUnclosedQuoteError(lineNumber) {
  return lineNumber
    ? L(`CSV 第 ${lineNumber} 行开始的引号没有闭合，之后的内容无法正确分列。请检查该行的引号后重试。`, `A quote that starts on row ${lineNumber} of the CSV is never closed, so the rest cannot be split into columns. Check the quotes of that row and try again.`)
    : L("CSV 中有引号没有闭合，之后的内容无法正确分列。请检查文件里的引号后重试。", "A quote in the CSV is never closed, so the rest cannot be split into columns. Check the quotes in the file and try again.");
}

const CSV_HEADER_KEY_PREFIX = "__SMART_CSV_HEADER__";

function encodeCsvHeaderForParser(header, index) {
  return `${CSV_HEADER_KEY_PREFIX}${index}:${encodeURIComponent(String(header ?? ""))}`;
}

function decodeCsvHeaderFromParser(header) {
  const value = String(header ?? "");
  if (!value.startsWith(CSV_HEADER_KEY_PREFIX)) return value;
  const separatorIndex = value.indexOf(":", CSV_HEADER_KEY_PREFIX.length);
  if (separatorIndex < 0) return value;
  try {
    return decodeURIComponent(value.slice(separatorIndex + 1));
  } catch {
    return value;
  }
}

function beginImport() {
  state.activeImportId += 1;
  abortActiveFileRead();
  resetAnalysisState();
  setImportBusy(true);
  return state.activeImportId;
}

function isCurrentImport(importId) {
  return importId === state.activeImportId;
}

// message: an Lp() pair (the error can be written again after a switch).
function assertRuntimeDependency(globalName, message) {
  if (!window[globalName]) throw languageError(message);
}

function abortActiveFileRead() {
  const reader = state.activeFileReader;
  state.activeFileReader = null;
  if (reader && reader.readyState === 1 && typeof reader.abort === "function") reader.abort();
}

function readFileAsArrayBuffer(file, importId = state.activeImportId) {
  if (typeof FileReader === "undefined" && typeof file.arrayBuffer === "function") {
    return file.arrayBuffer();
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    state.activeFileReader = reader;
    const clearReader = () => {
      if (state.activeFileReader === reader && isCurrentImport(importId)) {
        state.activeFileReader = null;
      }
    };
    reader.onload = () => {
      clearReader();
      resolve(reader.result);
    };
    reader.onerror = () => {
      clearReader();
      reject(reader.error || languageError(Lp("文件读取失败", "The file could not be read")));
    };
    reader.onabort = () => {
      clearReader();
      reject(languageError(Lp("文件读取已取消", "Reading the file was canceled")));
    };
    reader.readAsArrayBuffer(file);
  });
}

function decodeCsvBuffer(buffer, selectedEncoding) {
  if (selectedEncoding === "auto") {
    return autoDecodeCsvBuffer(buffer);
  }

  if (!Object.prototype.hasOwnProperty.call(ENCODING_LABELS, selectedEncoding)) {
    throw languageError(Lp("不支持的文件编码。", "This file encoding is not supported."));
  }

  return {
    text: decodeText(buffer, selectedEncoding),
    encoding: selectedEncoding,
    label: ENCODING_LABELS[selectedEncoding]
  };
}

function autoDecodeCsvBuffer(buffer) {
  if (hasUtf8Bom(buffer)) {
    return {
      text: decodeText(buffer, "utf-8"),
      encoding: "utf-8",
      label: "UTF-8"
    };
  }

  try {
    return {
      text: decodeText(buffer, "utf-8", true),
      encoding: "utf-8",
      label: "UTF-8"
    };
  } catch {
    const encoding = guessCsvEncoding(new Uint8Array(buffer));
    return {
      text: decodeText(buffer, encoding),
      encoding,
      label: {
        "utf-8": "UTF-8",
        gb18030: L("GB18030 自动识别", "GB18030, detected"),
        "windows-1252": L("Windows-1252 自动识别", "Windows-1252, detected")
      }[encoding]
    };
  }
}

// The characters shown as \uFFFD: the bytes that are no UTF-8.
function countBrokenCharacters(text) {
  let count = 0;
  for (let at = text.indexOf("\uFFFD"); at >= 0; at = text.indexOf("\uFFFD", at + 1)) count += 1;
  return count;
}

function hasUtf8Bom(buffer) {
  const bytes = new Uint8Array(buffer);
  return bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
}

// A text with both \r\n and \n between its rows (files put together), all with \n: PapaParse takes one line break
// for the whole text and would join two rows. Those inside quotes stay, and so does a text with only one of them.
function unifyLineBreaks(text) {
  if (!text.includes("\r\n") || !/(?:^|[^\r])\n/.test(text)) return text;
  const parts = [];
  let from = 0;
  let hasSingle = false;
  let isQuoted = false;
  const pattern = /"|\r?\n/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const [mark] = match;
    if (mark === "\"") {
      // Quotes count from the start of a cell on; two in a row are one inside it.
      if (!isQuoted) isQuoted = match.index === 0 || "\n\r,;\t|\uFEFF".includes(text[match.index - 1]);
      else if (text[pattern.lastIndex] === "\"") pattern.lastIndex += 1;
      else isQuoted = false;
    } else if (!isQuoted && mark === "\n") hasSingle = true;
    else if (!isQuoted) {
      parts.push(text.slice(from, match.index));
      from = match.index + 1;
    }
  }
  return hasSingle && parts.length ? `${parts.join("")}${text.slice(from)}` : text;
}

function decodeText(buffer, encoding, fatal = false) {
  try {
    return unifyLineBreaks(new TextDecoder(encoding, { fatal }).decode(buffer));
  } catch (error) {
    if (fatal) throw error;
    throw languageError(Lp(
      `当前浏览器不支持 ${ENCODING_LABELS[encoding] || encoding} 解码，请尝试选择其他编码或将文件另存为 CSV UTF-8。`,
      `This browser cannot decode ${ENCODING_LABELS[encoding] || encoding}; choose another encoding or save the file as CSV UTF-8.`
    ));
  }
}

// source is { text, retry, wholeText, origin, chosen } from parseCsvText(); without it no header
// retry runs and errors and warnings carry no line.
function handleParsedData(results, sourceName, importId, source = null) {
  if (!isCurrentImport(importId)) return;
  const retry = source?.retry || null;
  // Physical lines skipped above the header, so row numbers match the file.
  const chosen = source?.chosen || null;
  const lineOffset = (chosen || retry)?.lineOffset || 0;
  // A failed re-parse below skipped title rows shows the first parse's error.
  // message may be a function, called only when its text is shown (and again after a language
  // switch).
  const fail = (message) => {
    if (chosen) throw languageError(message);
    showError(retry ? () => retry.firstError() : message, importId);
  };
  // An error about the header: the panel that asks for the header rows, when the text is there to
  // choose from and nothing else keeps it from being read. readReason() gives { code, … }; the line of an
  // extra cell is another pass over the text, so it is made only when it is shown.
  const showHeaderError = (message, readReason) => {
    let problem = null;
    let shown = message;
    try {
      if (source) problem = { reason: readReason(), file: readCsvHeaderProblemFile(source, results, sourceName) };
    } catch (error) {
      shown = errorMessageBuilder(error);
    }
    showError(shown, importId, problem);
  };
  const failHeader = (message, readReason) => {
    if (chosen) fail(message);
    const error = retryCsvBelowTitleRows(source, sourceName, importId, message, readReason);
    if (error) showHeaderError(retry ? () => retry.firstError() : error, retry ? retry.firstReason : readReason);
  };
  // File line of an error's record, read only up to it; null without the text.
  const errorLine = (error) => {
    if (!source || !Number.isInteger(error.row)) return null;
    const line = findCsvRecordLine(source.text, results.meta, error.row, error.type !== "Quotes");
    return line === null ? null : line + lineOffset;
  };
  const parseErrors = [
    ...(chosen?.meta.delimiterError ? [chosen.meta.delimiterError] : []),
    ...(Array.isArray(results.errors) ? results.errors : [])
  ];
  const extraFieldError = parseErrors.find((error) => error.code === "TooManyFields");
  if (extraFieldError) {
    // The re-parse's header passed detection, so an extra cell is its own error.
    const readReason = () => ({ code: "tooManyFields", row: errorLine(extraFieldError) });
    if (retry) showHeaderError(() => `${formatHeaderDetectionNote(buildHeaderDetectionState(retry.headerDetection))}${formatExtraCellError(errorLine(extraFieldError))}`, readReason);
    else failHeader(() => formatExtraCellError(errorLine(extraFieldError)), readReason);
    return;
  }
  const fatalError = parseErrors.find((error) =>
    error.code === "MissingQuotes"
    || (error.type === "Delimiter" && error.code !== "UndetectableDelimiter")
  );
  if (fatalError) {
    fail(() => (fatalError.code === "MissingQuotes"
      ? formatUnclosedQuoteError(errorLine(fatalError))
      : L(`CSV 解析失败：${fatalError.message}`, `The CSV could not be read: ${fatalError.message}`)));
    return;
  }

  const allFieldPairs = (results.meta?.fields || []).map((rawField) => ({
    raw: rawField,
    clean: normalizeFieldName(decodeCsvHeaderFromParser(rawField))
  }));
  if (allFieldPairs.length > IMPORT_LIMITS.maxColumns) {
    fail(formatCsvColumnLimitError);
    return;
  }
  const fieldPairs = allFieldPairs.filter((pair) => pair.clean !== "");
  const fields = fieldPairs.map((pair) => pair.clean);
  const headerNames = allFieldPairs.map((pair) => pair.clean);
  const duplicateFields = findDuplicateCsvHeaders(headerNames);

  if (duplicateFields.length) {
    failHeader(() => L(`CSV 表头规范化后存在重复字段：${duplicateFields.join("、")}。请修改表头后重试。`, `After cleaning, the CSV header has repeated column names: ${duplicateFields.join(", ")}. Change the header and try again.`), () => ({ code: "duplicateHeader", field: duplicateFields[0] }));
    return;
  }

  const sourceRows = Array.isArray(results.data) ? results.data : [];
  if (sourceRows.length > IMPORT_LIMITS.maxRows) {
    fail(formatCsvRowLimitError);
    return;
  }
  // The row preview counts blank records too: when they filled it, the parse stopped
  // early under the limit. Count the data records, then fail as over the limit or
  // parse the whole text once more.
  if (results.meta?.truncated && source && !source.wholeText) {
    if (csvHasMoreDataRecordsThan(source.text, results.meta, IMPORT_LIMITS.maxRows)) fail(formatCsvRowLimitError);
    else parseCsvText(source.text, sourceName, importId, retry, true, source.origin, chosen);
    return;
  }
  const blankHeaderColumn = findCsvBlankHeaderWithData(
    headerNames,
    sourceRows,
    (row, columnIndex) => row?.[allFieldPairs[columnIndex].raw]
  );
  if (blankHeaderColumn >= 0) {
    failHeader(() => L("CSV 存在缺少表头的数据列。请补全每一列的字段名后重试。", "The CSV has a column of data without a header. Give every column a name and try again."), () => ({ code: "missingHeader", column: blankHeaderColumn + 1 }));
    return;
  }

  // A failed delimiter guess matters only when the file came out as one column whose
  // header holds another separator; with several columns the comma clearly split it.
  const oneColumnHeader = fields.length === 1 ? decodeCsvHeaderFromParser(fieldPairs[0].raw) : "";
  const separator = [";", "\t", "|"].find((character) => oneColumnHeader.includes(character)) || "";
  // With the header rows chosen, only a row shorter than those rows (chosen.width) is short: the
  // names go as far as the widest row of the file.
  // A row of spaces only holds nothing to check: it is told of on its own (spaceRows), not as a short row.
  const isSpaceRow = (row) => Object.values(row || {}).every(isMissing) && Object.values(row || {}).some((value) => value !== "");
  const isShortOfChosen = (error) => Object.keys(sourceRows[error.row] || {}).length < chosen.width;
  const warningErrors = parseErrors
    .filter((error) => error.code !== "UndetectableDelimiter" || separator)
    .filter((error) => !chosen || error.code !== "TooFewFields" || isShortOfChosen(error))
    .filter((error) => error.code !== "TooFewFields" || !isSpaceRow(sourceRows[error.row]));
  // Indexes into sourceRows of the kept rows, so row numbers drop with blank rows.
  const keptIndexes = [];
  const rows = sourceRows.reduce((normalizedRows, row, index) => {
    const normalized = normalizeParsedRow(row, fieldPairs);
    if (fields.some((field) => !isMissing(normalized[field]))) {
      normalizedRows.push(normalized);
      keptIndexes.push(index);
    }
    return normalizedRows;
  }, []);

  if (!fields.length || !rows.length) {
    fail(() => L("CSV 中没有可分析的数据。请确认文件包含表头和至少一行数据。", "The CSV has no data to analyze. Make sure it has a header row and at least one row of data."));
    return;
  }

  // Only a file about to be committed gets the line-number pass; a re-parse below
  // skipped title rows adds the physical lines above its header.
  const recordLines = source ? findCsvRecordLines(source.text, results.meta, sourceRows.length) : null;
  const rowNumbers = recordLines ? keptIndexes.map((index) => recordLines.data[index] + lineOffset) : null;
  // Between two rows of data only: what is below the last one is not told.
  const spaceRows = recordLines ? listSpaceRows(sourceRows, keptIndexes, isSpaceRow).map((index) => recordLines.data[index] + lineOffset) : [];
  // Every other warning is kept, with its exact line or null; no line is estimated. A short
  // row's cell count comes from its parsed row, which holds only the cells it had.
  const parseWarnings = warningErrors.map((error) => {
    const row = parseErrorLineNumber(error, recordLines, lineOffset);
    const shortRow = error.code === "TooFewFields" && Number.isInteger(error.row) ? sourceRows[error.row] : null;
    // The code and its figures, not a sentence; formatParseWarning() writes it in the
    // language it is shown in. PapaParse's own (English) message is kept for codes without one.
    return {
      row,
      code: error.code || "ParseWarning",
      params: { line: row, cellCount: shortRow ? Object.keys(shortRow).length : null, headerCount: chosen ? chosen.width : allFieldPairs.length, separator },
      sourceMessage: error.message || ""
    };
  });
  if (chosen) {
    chosen.take({ fields, rows, parseWarnings, rowNumbers, spaceRows });
    return;
  }
  // Before the commit, as the bytes of an Excel file: a commit that fails resets them.
  if (source) state.keptSource = { ...source.origin, meta: readCsvMeta(results) };
  const headerRows = recordLines ? { first: recordLines.header + lineOffset, count: 1 } : null;
  commitTabularData(fields, rows, sourceName, importId, parseWarnings, "", null, retry?.headerDetection || null, rowNumbers, null, null, headerRows, spaceRows);
}

// How a parse split the text, for reading the same text again the same way.
function readCsvMeta(results) {
  return {
    delimiter: results.meta?.delimiter,
    newline: results.meta?.linebreak,
    delimiterError: (results.errors || []).find((error) => error.code === "UndetectableDelimiter") || null
  };
}

// ---- 选表头（v4.5.0）: the file read again with the header rows the user chose ----

// The whole file as rows, for choosing its header rows. source is state.keptSource ({ bytes, encoding, meta }
// or { text, meta } of a CSV, { bytes, sheetName } of an Excel file); workbook is state.keptExcel. rows[i] is
// on the file row rowNumbers[i], from the first row of the text or of !ref to the last row that holds anything.
// Changes nothing in the state; throws what reading the file throws.
function readHeaderFile(source, fileName, workbook = null) {
  if (source.sheetName) return buildExcelHeaderFile(readExcelWorksheet(source.bytes, source.sheetName), source, fileName, workbook);
  const text = (source.text ?? decodeText(source.bytes, source.encoding)).replace(/^\uFEFF/, "");
  const rows = [];
  const starts = [];
  let cursor = 0;
  let unclosedQuote = null;
  Papa.parse(text, {
    header: false,
    skipEmptyLines: false,
    worker: false,
    delimiter: source.meta.delimiter,
    newline: source.meta.newline,
    step: (results) => {
      rows.push(results.data);
      starts.push(cursor);
      if (results.errors.some((error) => error.code === "MissingQuotes")) unclosedQuote = cursor;
      cursor = results.meta.cursor;
    }
  });
  dropBlankRowsAtEnd(rows);
  return { source, fileName, workbook, text, rows, starts, unclosedQuote, merges: [], rowNumbers: lineNumbersAtOffsets(text, starts.slice(0, rows.length)) };
}

// The rows of a CSV whose header failed, for choosing its header rows. Throws the error of a file that no
// header can help: a quote never closed, or more rows or columns than an import takes.
function readCsvHeaderProblemFile(source, results, fileName) {
  const file = readHeaderFile({ ...source.origin, meta: readCsvMeta(results) }, fileName);
  if (file.unclosedQuote !== null) {
    const [line] = lineNumbersAtOffsets(file.text, [file.unclosedQuote]);
    throw languageError(() => formatUnclosedQuoteError(line));
  }
  if (file.rows.some((row) => row.length > IMPORT_LIMITS.maxColumns)) throw languageError(formatCsvColumnLimitError);
  const { start, count } = suggestHeaderRows(file.rows, file.merges);
  const dataRows = file.rows.reduce((total, row, index) => total + (index >= start + count && !isBlankCsvRecord(row) ? 1 : 0), 0);
  if (dataRows > IMPORT_LIMITS.maxRows) throw languageError(formatCsvRowLimitError);
  return file;
}

function buildExcelHeaderFile(worksheet, source, fileName, workbook) {
  const rows = readExcelRawRows(worksheet, source.sheetName);
  dropBlankRowsAtEnd(rows);
  const range = XLSX.utils.decode_range(worksheet["!ref"]);
  return {
    source,
    fileName,
    workbook,
    rows,
    // From the !ref start as the rows are, and no further than they go.
    merges: (worksheet["!merges"] || [])
      .filter((merge) => merge.s.r >= range.s.r && merge.s.c >= range.s.c && merge.s.r <= range.e.r && merge.s.c <= range.e.c)
      .map((merge) => ({
        s: { r: merge.s.r - range.s.r, c: merge.s.c - range.s.c },
        e: { r: Math.min(merge.e.r, range.e.r) - range.s.r, c: Math.min(merge.e.c, range.e.c) - range.s.c }
      })),
    rowNumbers: rows.map((_, index) => range.s.r + 1 + index),
    readNumberFormats: createExcelNumberFormatReader(worksheet),
    readCellError: createExcelCellErrorReader(worksheet)
  };
}

function dropBlankRowsAtEnd(rows) {
  while (rows.length && !excelRowHasValue(rows[rows.length - 1])) rows.pop();
}

// What a choice gives: { start, count, dropNotes } with start an index of file.rows and count 0 for no
// header. names: one per column ("" for a column without a name or data); the data is rows[dataStart]
// to rows[end - 1]; unnamedColumns: the columns that got a name of their own; notes: the rows of notes at the end,
// left out only with dropNotes.
function planHeaderRows(file, { start, count, dropNotes }) {
  const dataStart = start + count;
  const notesStart = findFooterStart(file.rows, file.merges, dataStart);
  const end = dropNotes ? notesStart : file.rows.length;
  const unnamedColumns = new Set();
  const nameColumn = (position) => {
    unnamedColumns.add(position - 1);
    return formatUnnamedColumn(position);
  };
  return {
    start,
    count,
    dataStart,
    end,
    notes: file.rows.slice(notesStart).map((row, index) => ({ index: notesStart + index, row })).filter(({ row }) => excelRowHasValue(row)),
    names: buildHeaderNames(end < file.rows.length ? file.rows.slice(0, end) : file.rows, file.merges, start, count, nameColumn),
    unnamedColumns
  };
}

// The table read with the header rows chosen: what importExcelSheet() and commitTabularData() take, as if the
// names were one header row right above the data. File rows, dates, formula errors, percent formats and
// reading warnings are those of the file. Throws what the import of such a file shows; changes nothing.
function readTableWithHeaderRows(file, choice) {
  const plan = planHeaderRows(file, choice);
  const table = file.source.sheetName ? readExcelWithHeaderRows(file, plan) : readCsvWithHeaderRows(file, plan);
  const first = file.rowNumbers[plan.start];
  const last = plan.count ? file.rowNumbers[plan.dataStart - 1] : first;
  const cellsOf = (row) => row.filter((value) => !isMissing(value)).map(displayValue);
  table.headerRows = { first, count: plan.count, ...(plan.count && last !== first + plan.count - 1 ? { last } : {}) };
  table.headerDetection = {
    headerRowNumber: first,
    chosen: { last, count: plan.count, names: plan.count ? [] : table.fields.slice(0, 2) },
    skippedRows: file.rows.slice(0, plan.start)
      .map((row, index) => ({ rowNumber: file.rowNumbers[index], cells: cellsOf(row) }))
      .filter((row) => row.cells.length),
    // Rows above the first one of the worksheet's range were never there to skip.
    skippedCount: plan.start ? first - 1 : 0,
    notes: choice.dropNotes && plan.notes.length ? { count: plan.notes.length, cells: cellsOf(plan.notes[0].row) } : null
  };
  return table;
}

function readExcelWithHeaderRows(file, { names, dataStart, end }) {
  const rows = [names, ...file.rows.slice(dataStart, end)];
  // rows[1] is file.rows[dataStart].
  const shift = dataStart - 1;
  return buildExcelTabularData(
    rows,
    rows,
    file.source.sheetName,
    (index) => file.readNumberFormats(index + shift),
    file.rowNumbers[0] + shift,
    (index, columnIndex) => file.readCellError(index + shift, columnIndex)
  );
}

// The text from the first row of data on, below one line with the names.
function readCsvWithHeaderRows(file, { names, start, count, dataStart, end }) {
  const { meta } = file.source;
  const headerLine = names.map((name) => quoteCsvCell(name, meta.delimiter)).join(meta.delimiter);
  const from = file.starts[dataStart] ?? file.text.length;
  const text = `${headerLine}${meta.newline}${file.text.slice(from, file.starts[end] ?? file.text.length)}`;
  let table = null;
  parseCsvText(text, file.fileName, state.activeImportId, null, false, null, {
    // The first row of data is on line 2 of this text.
    lineOffset: (file.rowNumbers[dataStart] ?? 2) - 2,
    width: count
      ? Math.max(...file.rows.slice(start, dataStart).map((row) => row.length))
      : findUsualRowLength(file.rows.slice(dataStart, end)),
    meta,
    take: (read) => { table = read; }
  });
  return table;
}

// Quotes only where they are needed: PapaParse reads a text without any quote much faster.
function quoteCsvCell(value, delimiter) {
  return value.includes(delimiter) || /["\r\n]/.test(value) ? `"${value.replace(/"/g, "\"\"")}"` : value;
}

// The number of cells most rows have; the larger one of two as frequent.
function findUsualRowLength(rows) {
  const counts = new Map();
  rows.forEach((row) => {
    if (!isBlankCsvRecord(row)) counts.set(row.length, (counts.get(row.length) || 0) + 1);
  });
  return [...counts].reduce((best, [length, count]) => (count > best.count || (count === best.count && length > best.length) ? { length, count } : best), { length: 0, count: 0 }).length;
}

// Imports the file again with the header rows chosen. It is read first: an error is thrown and the analysis
// stays; only a table that was read begins an import, the same as uploading the file anew.
function importWithHeaderRows(file, choice) {
  const table = readTableWithHeaderRows(file, choice);
  const importId = beginImport();
  // An unexpected error in the commit ends the import with the error (nothing is left loading).
  try {
    if (file.source.sheetName) {
      importExcelSheet(table, file.fileName, file.source.sheetName, importId, file.workbook, file.source.bytes, file.source.disguise ?? null);
      return;
    }
    state.keptSource = file.source;
    commitTabularData(table.fields, table.rows, file.fileName, importId, table.parseWarnings, "", null, table.headerDetection, table.rowNumbers, null, null, table.headerRows, table.spaceRows);
  } catch (error) {
    showError(errorMessageBuilder(error), importId);
  }
}

// The text of a kept parse warning ({ row, code, params, sourceMessage }) in the current language.
// A warning that carries its text keeps it.
function formatParseWarning(warning) {
  if (typeof warning.message === "string") return warning.message;
  return formatCsvWarningMessage(warning.code, warning.params || {})
    || warning.sourceMessage
    || L("CSV 行结构异常", "The structure of a CSV row looks wrong");
}

// Header names that repeat after normalizing; blank names are never compared.
function findDuplicateCsvHeaders(headerNames) {
  const fields = headerNames.filter((name) => name !== "");
  return [...new Set(fields.filter((field, index) => fields.indexOf(field) !== index))];
}

// The first column with a blank header that holds data, or -1. readCell(row, columnIndex)
// reads one cell, so parsed row objects and plain arrays share the rule.
function findCsvBlankHeaderWithData(headerNames, dataRows, readCell) {
  return headerNames.findIndex((name, columnIndex) => name === ""
    && dataRows.some((row) => !isMissing(readCell(row, columnIndex))));
}

// Header detection scans at most this many rows, starting at the first non-empty row.
const HEADER_SCAN_ROWS = 10;
// Detection reads only this many rows beyond the scan; the full checks then see every row.
const HEADER_DETECTION_DATA_ROWS = 200;
// A column below a header candidate counts as numeric or date data from this share on.
const HEADER_GUARD_TYPE_RATIO = 0.8;

// Picks the header row when title rows sit above it. rows is a 2-D array: Excel
// raw values, or CSV strings from PapaParse header:false. Pure: no DOM, no state.
// - "unchanged": rows[0] passes the header checks and stays the header;
// - "skipped": rows[headerIndex] is the header and every row above it is skipped;
// - "fallback": keep the first non-empty row; attempted tells whether that row
//   was a skippable title row, i.e. skipping was actually tried.
function detectHeaderRow(rows, kind) {
  const matrix = (Array.isArray(rows) ? rows : []).map((row) => (Array.isArray(row) ? row : []));
  const firstIndex = Math.max(0, matrix.findIndex((row) => countNonEmptyCells(row) > 0));
  const result = (status, headerIndex, attempted) => ({
    status,
    headerIndex,
    skippedIndexes: status === "skipped" ? Array.from({ length: headerIndex }, (_, index) => index) : [],
    attempted
  });

  if (!findHeaderRowError(matrix, firstIndex, kind)) {
    return result(firstIndex === 0 ? "unchanged" : "skipped", firstIndex, false);
  }
  if (!isSkippableHeaderRow(matrix[firstIndex])) return result("fallback", firstIndex, false);

  const lastIndex = Math.min(matrix.length, firstIndex + HEADER_SCAN_ROWS) - 1;
  for (let index = firstIndex + 1; index <= lastIndex; index += 1) {
    if (isSkippableHeaderRow(matrix[index])) continue;
    const accepted = !findHeaderRowError(matrix, index, kind)
      && modeNonEmptyCount(matrix.slice(index + 1)) >= 2
      && !vetoesHeaderCandidate(matrix, index);
    return accepted ? result("skipped", index, true) : result("fallback", firstIndex, true);
  }
  return result("fallback", firstIndex, true);
}

// The import's own header checks, applied with rows[headerIndex] as the header.
// Returns an error code, or "" when the row would pass.
function findHeaderRowError(rows, headerIndex, kind) {
  const header = rows[headerIndex] || [];
  const dataRows = rows.slice(headerIndex + 1);
  if (kind === "excel") {
    const toPair = (row) => ({ formatted: row, raw: row });
    const headerPair = toPair(header);
    const dataPairs = dataRows.map(toPair);
    const usedColumnIndexes = getExcelUsedColumnIndexes(headerPair, dataPairs);
    if (!usedColumnIndexes.length) return "emptySheet";
    return checkExcelHeaderFields(headerPair, usedColumnIndexes).error?.code || "";
  }
  // PapaParse header mode reports TooManyFields for a row longer than the header.
  if (dataRows.some((row) => row.length > header.length)) return "tooManyFields";
  const headerNames = header.map(normalizeFieldName);
  if (findDuplicateCsvHeaders(headerNames).length) return "duplicateHeader";
  if (findCsvBlankHeaderWithData(headerNames, dataRows, (row, columnIndex) => row[columnIndex]) >= 0) return "missingHeader";
  return "";
}

// Rows a title area may hold: blank rows (CSV ",,," included), one text cell, or
// two text cells where one is a "label：value" note. Numbers and dates are not text.
function isSkippableHeaderRow(row) {
  const values = (row || []).filter((value) => !isMissing(value));
  if (values.length > 2 || !values.every(isHeaderTextValue)) return false;
  return values.length < 2 || values.some((value) => /[:：]/.test(value));
}

function isHeaderTextValue(value) {
  return typeof value === "string" && toNumber(value) === null && toDate(value) === null;
}

function countNonEmptyCells(row) {
  return (row || []).filter((value) => !isMissing(value)).length;
}

// Most common non-empty cell count among non-blank rows; a tie takes the smaller count.
function modeNonEmptyCount(rows) {
  const frequencies = new Map();
  rows.forEach((row) => {
    const count = countNonEmptyCells(row);
    if (count) frequencies.set(count, (frequencies.get(count) || 0) + 1);
  });
  let mode = 0;
  let modeFrequency = 0;
  frequencies.forEach((frequency, count) => {
    if (frequency > modeFrequency || (frequency === modeFrequency && count < mode)) {
      mode = count;
      modeFrequency = frequency;
    }
  });
  return mode;
}

// Rejects a data row taken for the header: a candidate cell that reads as a number
// above a mostly numeric column, as a date above a mostly date column, or whose
// trimmed value appears again in its column below.
function vetoesHeaderCandidate(rows, headerIndex) {
  const below = rows.slice(headerIndex + 1);
  return rows[headerIndex].some((cell, columnIndex) => {
    if (isMissing(cell)) return false;
    const values = below.map((row) => row[columnIndex]).filter((value) => !isMissing(value));
    if (!values.length) return false;
    const mostly = (convert) => (
      values.filter((value) => convert(value) !== null).length >= values.length * HEADER_GUARD_TYPE_RATIO
    );
    if (toNumber(cell) !== null && mostly(toNumber)) return true;
    if (toDate(cell) !== null && mostly((value) => toDate(value))) return true;
    const text = normalizeValue(cell);
    return values.some((value) => normalizeValue(value) === text);
  });
}

function normalizeParsedRow(row, fieldPairs) {
  return fieldPairs.reduce((normalized, pair) => {
    if (Object.prototype.hasOwnProperty.call(row, pair.raw)) {
      normalized[pair.clean] = row[pair.raw];
    } else if (Object.prototype.hasOwnProperty.call(row, pair.clean)) {
      normalized[pair.clean] = row[pair.clean];
    } else {
      // A short row omits trailing cells; never read inherited prototype members.
      normalized[pair.clean] = undefined;
    }
    return normalized;
  }, Object.create(null));
}

function formatImportLimitSize(bytes) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}
