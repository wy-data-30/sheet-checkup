// 结构护栏：脚本的分层（只许减、不许加），测试文件都在回归里。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { APP_SCRIPT_FILES } = require("./test-context.cjs");
const { LAYERS, listUpwardUses, listStateReaders } = require("./layer-guard.cjs");
const { lex } = require("./i18n-guard.cjs");

const readSources = () => Object.fromEntries(APP_SCRIPT_FILES.map((file) => [file, fs.readFileSync(path.join(__dirname, "..", file), "utf8")]));
const pairs = (uses) => Object.entries(uses).flatMap(([file, names]) => names.map((name) => `${file} → ${name}`)).sort();

// What a script uses from a later layer today, 93 names. A new one fails: move the code, or pass
// the value in. One that is gone fails too, until its name is taken out here: the list only gets shorter.
const UPWARD_USES = {
  "profiling.js": [
    "Lp", "state"
  ],
  "stats.js": [
    "Lp", "Lpick", "getIncludedRows", "listCountedTotalRows", "state"
  ],
  "quality.js": [
    "Lp", "Lpick", "formatDateStyleRowNote", "formatFieldNumber", "formatLookAlikeRowNote", "formatParseWarning",
    "formatSuspectedTotalMatches", "getAppliedDroppedFields", "getExcludedIndexSet", "getIncludedRows",
    "getSourceRowNumber", "isEditDateText", "isFieldDropped", "state", "sumCountedMissing"
  ],
  "rules.js": [
    "buildCheckedRow", "getCurrentTable", "getSourceRowNumber", "state"
  ],
  "app/state.js": [
    "clearCheckupToast", "clearDataArea", "clearExportStatuses", "clearSheetSwitches", "clearStatisticsCards",
    "closeExportPanel", "closeFieldTypeMenu", "renderCheckup", "renderDataBatch", "resetStatusNote",
    "showModule", "statusMessage", "syncSidebarToggle", "updateExportButtons", "writeLanguageText",
    "writeOneOffMessage"
  ],
  "edits.js": [
    "clearExportStatuses", "countTableChanges", "describeTableChanges", "drawAnalysis",
    "refreshFieldTypeMenu", "renderCheckupHandled", "renderDataArea", "renderDataEditNotice",
    "renderDataJump", "renderDataRecheck", "setDataRecheckMessage", "setDataViewMessage",
    "updateExportButtons"
  ],
  "app/refresh.js": [
    "IMPORT_LIMITS", "clearDataGoTo", "clearDataJump", "clearExportStatuses", "createStatisticsView",
    "drawAnalysis", "flashCheckupCard", "isCurrentImport", "refreshCheckupSummary", "refreshDataJump",
    "renderDataBatch", "showError", "showImportStatus", "showModule", "showResultsWorkspace"
  ],
  "importer.js": [
    "askBeforeReplacing", "clearStatusMessage", "focusSheetSwitchItem", "isLeaveDialogOpen", "setImportBusy",
    "setSheetSwitchBusy", "setStatus", "showError", "showImportRefusal", "showLeaveDialogFirst", "writeOneOffMessage",
    "writeSheetSwitchMessage"
  ],
  "report.js": [
    "countTableChanges", "describeCheckedTableChanges", "describeDataCellOriginal",
    "isNarrowSheet", "makeOthersInert", "setDataRecheckMessage",
    "writeOneOffMessage"
  ],
  "app/shell.js": [
    "showModule"
  ],
  "app/checkup.js": [
    "showModule"
  ],
  "app/data-batch.js": [
    "showModule"
  ],
  "app/data-jump.js": [
    "showModule"
  ]
};
const UPWARD_USE_COUNT = 93;

test("v4.2.1 layers: every script is in one layer, and nothing new uses a later layer", () => {
  assert.deepEqual(LAYERS.flatMap(([, files]) => files).sort(), [...APP_SCRIPT_FILES].sort());
  const now = pairs(listUpwardUses(readSources(), lex));
  const listed = pairs(UPWARD_USES);
  assert.deepEqual(now.filter((item) => !listed.includes(item)), [], "new uses of a later layer: move the code or pass the value in, do not add them to the list");
  assert.deepEqual(listed.filter((item) => !now.includes(item)), [], "no longer used: take them out of UPWARD_USES and lower UPWARD_USE_COUNT");
  assert.equal(listed.length, UPWARD_USE_COUNT);
});

test("v4.2.1 layers: written wrong on purpose, a use of a later layer is caught; a property, a key, a comment and a text are not", () => {
  const sources = readSources();
  const added = (file, code) => {
    const before = pairs(listUpwardUses(sources, lex));
    return pairs(listUpwardUses({ ...sources, [file]: `${sources[file]}\n${code}\n` }, lex)).filter((item) => !before.includes(item));
  };
  assert.deepEqual(added("parsing.js", "function __a() { renderCheckup(); }"), ["parsing.js → renderCheckup"]);
  assert.deepEqual(added("stats.js", "const __a = () => [...listProblemDataRows()];"), ["stats.js → listProblemDataRows"]);
  assert.deepEqual(added("rules.js", "function __a() { return `${dom.results}`; }"), ["rules.js → dom"]);
  assert.deepEqual(added("parsing.js", 'function __a(x) { return { renderCheckup: x.renderCheckup, b: "renderCheckup" }; } // renderCheckup()'), []);
  // An earlier layer is free to use.
  assert.deepEqual(added("app/status.js", "function __a() { return toNumber(state.rows.length); }"), []);
});

// The functions of the rules layer that read state themselves, 59 of them. A rule gets what it reads as parameters, so it
// can be asked about any table; these do not yet. A new one fails: pass the value in. One that is gone is taken out here.
const STATE_READERS = {
  "profiling.js": [
    "getActiveProfiles", "getFieldProfile", "getProfilesByType"
  ],
  "stats.js": [
    "readNumberColumn"
  ],
  "quality.js": [
    "buildCheckupSummary", "buildQualityDateStyles", "buildQualityIdDuplicates", "buildQualityLayer",
    "buildQualityPlaceholders", "buildQualityProfile", "buildQualityWritings", "checkupConversionRows",
    "checkupLookAlikeRows", "checkupOutlierRows", "checkupPlaceholderCells", "countFieldConversionFailures",
    "getFieldConversionFailureSamples", "getQualityLayer", "getQualityLayerCache", "getQualityLookAlikeRows",
    "getQualityNumericStats", "getQualityProfiles", "getQualityRowCount", "getQualityWritings",
    "isDateCellText", "listConversionFailureRows", "listDateStyleRows", "listDuplicateRowGroups",
    "listFormulaErrorRows", "listIdDuplicateRows", "listLookAlikeRows", "listMissingRows", "listOutlierRows",
    "listParseWarningRows", "listPlaceholderRows", "listProblemCategories", "listSuspectedTotalRows",
    "problemRowItem", "readOutlierRange", "sameCountedWritings", "scanCheckupOutlierRows",
    "splitExcludedRows"
  ],
  "rules.js": [
    "buildBatchConversionRows", "buildBatchDateRows", "buildBatchPanel", "buildBatchPlaceholderRows",
    "buildBatchRule", "buildBatchWritingRows", "buildPasteCells", "computeRuleStep", "computeSingleRule",
    "forEachRuleRow", "isLiveRuleField", "listRuleFields", "listRuleStepCells", "listRuleTotalRows",
    "ruleDateStyleOf", "ruleFormulaErrorOf", "sortBatchRows"
  ]
};
const STATE_READER_COUNT = 59;

test("v4.4.1 layers: no new rule reads state itself", () => {
  const now = pairs(listStateReaders(readSources(), lex));
  const listed = pairs(STATE_READERS);
  assert.deepEqual(now.filter((item) => !listed.includes(item)), [], "a new rule reads state: pass the value in, do not add it to the list");
  assert.deepEqual(listed.filter((item) => !now.includes(item)), [], "no longer reads state: take it out of STATE_READERS and lower STATE_READER_COUNT");
  assert.equal(listed.length, STATE_READER_COUNT);
});

test("v4.4.1 layers: written wrong on purpose, a new rule that reads state is caught; a parameter, a comment and a text are not", () => {
  const sources = readSources();
  const before = pairs(listStateReaders(sources, lex));
  const added = (code) => pairs(listStateReaders({ ...sources, "quality.js": `${sources["quality.js"]}\n${code}\n` }, lex)).filter((item) => !before.includes(item));
  assert.deepEqual(added("function __a() { return `${state.rows.length}`; }"), ["quality.js → __a"]);
  assert.deepEqual(added('function __a(rows, x) { return [rows, x.state.y, "state.rows"]; } // state.rows'), []);
});

test("v4.2.1 tests: every test file is in npm run test:regression", () => {
  const command = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).scripts["test:regression"];
  const files = fs.readdirSync(__dirname).filter((file) => file.endsWith(".test.cjs")).sort();
  assert.deepEqual([...command.matchAll(/tests\/([\w-]+\.test\.cjs)/g)].map((match) => match[1]).sort(), files);
});
