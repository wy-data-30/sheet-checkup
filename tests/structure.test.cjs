// 结构护栏：脚本的分层（只许减、不许加），测试文件都在回归里。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { APP_SCRIPT_FILES } = require("./test-context.cjs");
const { LAYERS, listUpwardUses } = require("./layer-guard.cjs");
const { lex } = require("./i18n-guard.cjs");

const readSources = () => Object.fromEntries(APP_SCRIPT_FILES.map((file) => [file, fs.readFileSync(path.join(__dirname, "..", file), "utf8")]));
const pairs = (uses) => Object.entries(uses).flatMap(([file, names]) => names.map((name) => `${file} → ${name}`)).sort();

// v4.2.1: what a script uses from a later layer today, 116 names. A new one fails: move the code, or pass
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
    "closeExportPanel", "closeFieldTypeMenu", "createStatisticsView", "hideProblemView", "renderCheckup",
    "renderDataBatch", "renderNumberNoteSection", "renderRowNoteSection", "resetStatusNote", "setExclusionMessage",
    "showModule", "statusMessage", "syncSidebarToggle", "updateExportButtons", "writeLanguageText",
    "writeOneOffMessage"
  ],
  "edits.js": [
    "clearExportStatuses", "countTableChanges", "describeTableChanges", "forgetFieldTypeNoticeRows",
    "refreshCheckupSummary", "refreshDataJump", "refreshFieldTypeMenu", "renderCheckupHandled", "renderDataArea",
    "renderDataEditNotice", "renderDataJump", "renderDataRecheck", "renderQuality", "renderSidebar",
    "setDataRecheckMessage", "setDataViewMessage", "setExclusionMessage", "updateExportButtons"
  ],
  "app/refresh.js": [
    "IMPORT_LIMITS", "clearDataGoTo", "clearDataJump", "clearExportStatuses", "createStatisticsView",
    "flashCheckupCard", "forgetFieldTypeNoticeRows", "hasCleanIdField", "isCurrentImport", "refreshCheckupSummary",
    "refreshDataJump", "refreshStatistics", "renderCheckup", "renderDataArea", "renderDataBatch", "renderDataJump",
    "renderQuality", "renderSidebar", "setExclusionMessage", "showError", "showImportStatus", "showModule",
    "showResultsWorkspace", "updateExportButtons", "writeOneOffMessage"
  ],
  "importer.js": [
    "askBeforeReplacing", "clearStatusMessage", "focusSheetSwitchItem", "isLeaveDialogOpen", "setImportBusy",
    "setSheetSwitchBusy", "setStatus", "showError", "showImportRefusal", "showLeaveDialogFirst", "writeOneOffMessage",
    "writeSheetSwitchMessage"
  ],
  "report.js": [
    "checkupLineOf", "countTableChanges", "describeCheckedTableChanges", "describeDataCellOriginal",
    "getSuspectedTotalExtras", "isNarrowSheet", "listQualityScopeRows", "makeOthersInert", "setDataRecheckMessage",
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
const UPWARD_USE_COUNT = 116;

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
  assert.deepEqual(added("parsing.js", "function __a() { renderQuality(); }"), ["parsing.js → renderQuality"]);
  assert.deepEqual(added("stats.js", "const __a = () => [...listProblemDataRows()];"), ["stats.js → listProblemDataRows"]);
  assert.deepEqual(added("rules.js", "function __a() { return `${dom.results}`; }"), ["rules.js → dom"]);
  assert.deepEqual(added("parsing.js", 'function __a(x) { return { renderQuality: x.renderQuality, b: "renderQuality" }; } // renderQuality()'), []);
  // An earlier layer is free to use.
  assert.deepEqual(added("app/status.js", "function __a() { return toNumber(state.rows.length); }"), []);
});

test("v4.2.1 tests: every test file is in npm run test:regression", () => {
  const command = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).scripts["test:regression"];
  const files = fs.readdirSync(__dirname).filter((file) => file.endsWith(".test.cjs")).sort();
  assert.deepEqual([...command.matchAll(/tests\/([\w-]+\.test\.cjs)/g)].map((match) => match[1]).sort(), files);
});
