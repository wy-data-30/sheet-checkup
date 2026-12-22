// 界面语言和英文表格。
const {
  readAppPages,
  test, assert, path, createScriptContext, Papa, fs, crypto, DATA_I18N_ATTRIBUTE, stripI18nAttributes,
  indexHtmlSource, put, openStatistics, readExampleCsv, commitRows, assertInOrder, reportOf, STAGE3_FIXTURES,
  importStage3Fixture, importedSummary, importWorkbookFile, idDuplicates, placeholderEntries,
  PLACEHOLDER_MAYBE_NOTE_TEXT, STAGE3_IMPORT_FILES, problemRowCheck, captureDownloads, REPO_ROOT, repoFile, domKeys,
  knownIssues, formulaErrors, suspectedTotals, buildCellSheetBuffer, constantsOf, lookAlikesOf, standardizedCellCount,
  SAMPLE_ORDERS, sampleOrdersText, sampleOrdersPills, sampleOrdersShownSections, clickSampleButton,
  sampleOrdersFetchedText, sampleOrdersSnapshot, sampleOrdersLines, cssRule, RENAME_REPO_URL, findOldProductWords,
  textOf, htmlText, isHidden, OLD_STANDARDIZED_NAME, i18nGuard, ENGLISH_BAD, englishScenarioCsv, importCsvInLanguage,
  elementTexts, reportScenario
} = require("./helpers.cjs");


test("v3.2.0 tests read index.html only through indexHtmlSource(), which takes out data-i18n attributes and nothing else", () => {
  const readCall = new RegExp("(?:" + ["readFileSync", "repoFile"].join("|") + ")\\([^;\\n]*index\\.html");
  // Three files hold the one reader; every other test file takes indexHtmlSource() from helpers.cjs.
  const readers = ["core.test.cjs", "data-processing.test.cjs", "helpers.cjs"];
  const testFiles = fs.readdirSync(__dirname).filter((file) => file.endsWith(".test.cjs") || file === "helpers.cjs");
  readers.forEach((file) => assert.ok(testFiles.includes(file), file));
  for (const file of testFiles) {
    const lines = fs.readFileSync(path.join(__dirname, file), "utf8").split(/\r?\n/);
    const reads = lines.filter((line) => readCall.test(line));
    assert.ok(reads.every((line) => line.includes("stripI18nAttributes(")), `${file}: ${reads.filter((line) => !line.includes("stripI18nAttributes(")).join(" | ")}`);
    assert.equal(reads.length, readers.includes(file) ? 1 : 0, file);
    if (readers.includes(file)) {
      assert.ok(lines.includes("const DATA_I18N_ATTRIBUTE = /\\s+data-i18n[\\w-]*=\"[^\"]*\"/g;"), file);
    }
  }
  assert.equal(stripI18nAttributes('<p id="a" data-i18n="upload.title" class="b">表格</p>'), '<p id="a" class="b">表格</p>');
  assert.equal(stripI18nAttributes('<button data-i18n-attr="aria-label=nav.open title=nav.tip" type="button">打开</button>'), '<button type="button">打开</button>');
  assert.equal(stripI18nAttributes('<details data-i18n-open="x" data-i18n-closed="y">'), "<details>");
  // Text that only looks like the attribute stays: no leading space, or not an attribute name.
  assert.equal(stripI18nAttributes("<p>data-i18n=\"x\"</p>"), "<p>data-i18n=\"x\"</p>");
  assert.equal(stripI18nAttributes('<p data-lang="en" data-i18ndex="1">'), '<p data-lang="en">');
  assert.equal(stripI18nAttributes('<p data-lang="en">'), '<p data-lang="en">');
  // The raw file is read by a name the scan above does not see, on purpose: these are the only
  // comparisons with it. (1) Everything the helper takes out is an attribute inside a start tag,
  // and as many as the file has data-i18n names.
  const raw = fs.readFileSync(path.join(REPO_ROOT, ["index", "html"].join(".")), "utf8").replace(/\r\n/g, "\n");
  const taken = [...raw.matchAll(DATA_I18N_ATTRIBUTE)];
  // (Names written inside a data-i18n-attr value, "data-i18n-open=details.open", have no quote.)
  assert.equal(taken.length, (raw.match(/\sdata-i18n[\w-]*="/g) || []).length);
  assert.ok(taken.length > 0);
  for (const match of taken) {
    const before = raw.slice(0, match.index);
    assert.ok(before.lastIndexOf("<") > before.lastIndexOf(">"), `not inside a tag: ${match[0]}`);
    assert.match(before.slice(before.lastIndexOf("<")), /^<[a-z][\w-]*(?:\s+[^\s=>]+(?:="[^"]*")?)*$/, match[0]);
  }
  assert.ok(!indexHtmlSource().includes("data-i18n"));
  // (2) What is left is index.html as it was at commit 2 (1001bb9, before any data-i18n), byte for
  // byte, once the v3.2.0 additions that are not attributes are taken out too: the inline script in
  // <head> and the two language switches. A later commit that changes the Chinese page on purpose
  // changes this hash and says why.
  const withoutAdditions = stripI18nAttributes(raw)
    .replace(/ {2}<!-- v3\.2\.0: the one script[\s\S]*?<\/script>\n/, "")
    .replace(/\n\s*<button id="(?:languageSwitch|sidebarLanguageSwitch)"[^>]*>English<\/button>/g, "");
  // The 23 cache parameters (?v=x.y.z of style.css and the 22 scripts; v4.2.1 made app.js twelve files) are written as ?v=VERSION
  // before hashing, as the report hash blanks the version: a release changes them and nothing else,
  // and the version itself is pinned place by place by the version test (data-processing). So a
  // release stays 18 places, and this hash still sees every other character of the page.
  const cacheParameters = withoutAdditions.match(/\?v=\d+\.\d+\.\d+"/g) || [];
  assert.equal(cacheParameters.length, 23);
  const versionless = withoutAdditions.replace(/\?v=\d+\.\d+\.\d+"/g, "?v=VERSION\"");
  // sha256 of index.html at 1001bb9 with LF line endings was 75fc338d…46851. Commit 10 changed the
  // Chinese page on purpose: the note above statistics / charts / custom analysis moved out of the
  // heading into a bar of its own (3 places), and the export's two counts became “共 N 行” (2 places);
  // that value (7c3f1ed6…38435) was the old content with only those 5 replacements. The release
  // commit took the version out of the hash: the value below is 5e2ac9a's index.html through these
  // steps, and the 3.2.0 page gives the same value (nothing but the version changed). v3.2.2 only
  // changed the repository URL in the footer to sheet-checkup; the value below is the old content
  // (95ef087e…ca866) with just that one replacement, compared byte for byte. v3.4.0 commit 3 changed
  // the first module on purpose; the value below is the old content (8c1f88e7…dc80a) with only these
  // five replacements, compared byte for byte: the navigation's 数据概览 and the title's 数据规模与预览
  // became 体检结果; the checkup panel (#checkupPanel with #checkupTotal, #checkupExportReport,
  // #checkupBar, #checkupLegend) went in before #overviewCards, which took the class hidden; the
  // preview's <details> lost open; its summary got <span id="previewSize" class="preview-size"></span>.
  // That page was 36329f4c…45d2; commit 4 only inserted, after #checkupPanel, the section of the cards
  // (#checkupNeeds: its caption with the h3 需要处理, #checkupOverlap and the row-number note, and
  // #checkupCards). That page was b1e0aa82…18ee; commit 5 made three insertions: 查看统计 and 去看图表
  // (#checkupOpenStats, #checkupOpenCharts) with 导出体检报告 in a <div class="checkup-actions">; the
  // sections #checkupChecked (查过的项目) and #checkupOthers (其他发现) after #checkupNeeds; and the
  // quality page's #qualityCountNote before #qualityScopeNote. That page was 1644e1db…c84c; commit 6
  // made two insertions: the toast (#checkupToast with #checkupToastText and #checkupToastUndo) before
  // #checkupPanel, and the section #checkupHandledSection (已处理, with the list #checkupHandled) after
  // #checkupNeeds. That page was 422dff49…39b7; v3.4.1 commit 0b only inserted, after
  // #problemRowsDraftNote, the viewer's strip (#problemRowsExclusion with #problemRowsExclusionText and
  // #problemRowsExclusionAction). That page was 982b08a4…120f; v3.4.1 commit 3 gave the quality
  // page's aside the id #qualityAside and inserted #qualityAsideExcluded after it, and gave the problem
  // rows' table frame and pager the ids #problemRowsTableWrap and #problemRowsPager. The value below is
  // that page with these four insertions, compared byte for byte. That page was a5456b90…c12d; v3.5.0
  // commit 1 made four replacements: the navigation got 数据 (#dataSection) second, the preview's
  // <details> block went, #dataSection went in before #schemaSection, and the placeholder note's
  // 数据预览 became “数据表”里显示的值. That page was
  // 2ec59fd3…0c55; commit 2 inserted one line after #dataAreaNote (.data-go-to: 跳到第 N 行), nothing else.
  // That page was 6026308e…c774; commit 3 inserted one block before #dataTableWrap (#dataJumpBar to
  // #dataJumpLive), nothing else. The value below is the old page with only these, byte for byte.
  // That page was 6523fe2a…3b81; v4.0.0 ①a only inserted one line, the <script> of edits.js between
  // app.js and importer.js. That page was c86c7c70…e639; v4.0.0 ③ only inserted three lines after
  // #dataJumpLive: #dataEditNotice, #dataEditMessage and #dataCellHolder (with #dataCellInput and
  // #dataCellEditor). That page was cf8a4249…be0; v4.0.0 ③b only moved #dataEditMessage from after
  // #dataEditNotice into the pager row, after #dataPageInfo. That page was 399e0cef…36d7; v4.0.0 ④ only
  // inserted #dataEditBar (#dataUndo, #dataRedo, #dataChanges) and #dataChangeList at the end of the go-to
  // line, before its </div>. That page was fcf6a572…72f3; v4.0.0 ⑤ only inserted one line after the 数据
  // table's box: #dataRowMenu (#dataRowMenuAction, #dataRowMenuNote). That page was a916c6f1…dbb5;
  // v4.0.0 ⑥ only inserted #dataColumnMenu (#dataColumnMenuAction, #dataColumnMenuNote) after #dataRowMenu
  // and #dataJumpDropColumn before #dataJumpBack, a line each. That page was 15d84feb…c497; v4.0.0 ⑦ only
  // inserted two lines before #dataJumpBar: #dataRecheck (#dataRecheckText, #dataRecheckButton) and
  // #dataRecheckMessage. That page was e977bcb9…fd48; v4.0.0 ⑧ only inserted #dataExportCleaned at the end of
  // #dataEditBar, #dataChangeExport after the list's sentence, the cleaned table's option first in
  // .data-export-options and #exportCleanedXlsxAnyway after #dataExportStatus. That page was a1283b72…9c41;
  // v4.0.0 ⑨ only inserted the sidebar's #sidebarChangesRow (#sidebarChangesValue) after
  // #sidebarPlaceholderRow. That page was dbb80e34…6722; v4.0.0 ⑩ only inserted the dialog #leaveDialog
  // (#leaveDialogText, #leaveDialogMessage, #leaveDialogExport, #leaveDialogContinue, #leaveDialogCancel)
  // after the footer. That page was 08d095b4…2678; v4.0.0 ⑩b only made the export button's text
  // 先导出整理好的表（CSV）. That page was 15801dfa…58a5; v4.1.0 ① made only these replacements: the title, the
  // first screen's title and sentence, the sample's title, its column 可以改成 (a head and one cell a row),
  // the hidden title 表格工作区, the navigation's 数据质量 before 字段配置 and #qualitySection before
  // #schemaSection, #dataJumpDeleteRow after #dataJumpDropColumn, and #qualityAsideEdited with
  // #qualityAsideEditedExcluded after #qualityAsideExcluded. That page was 2f21f5ab…f4f5; v4.1.0 ②b only
  // inserted one line, the <script> of rules.js between edits.js and importer.js. That page was
  // f86b3d5c…096c; v4.1.0 ③ only inserted one block of 8 lines before #dataJumpExclusion: a comment and the
  // 一起改 panel (#dataBatch with #dataBatchTitle, #dataBatchNotes, #dataBatchTable in its frame, #dataBatchMore
  // and the foot: #dataBatchSummary, #dataBatchApply, #dataBatchCancel, #dataBatchAskConfirm, #dataBatchAskCancel).
  // That page was 4d7500c6…8f7c; v4.1.0 ⑤ only inserted #dataRowMenuRestore after #dataRowMenuNote.
  // That page was 5f9a99c3…c23f; v4.1.0 ⑥ inserted #dataStandardize before #dataExportCleaned, the boxes of 查找替换
  // (#dataReplace, a comment and 6 lines) before the panel's table and #dataBatchSamples after its #dataBatchMore, and
  // #dataColumnMenuReplace, #dataColumnMenuStandardize, #dataColumnMenuFill and #dataColumnMenuLine before
  // #dataColumnMenuAction; and took out 写法统一的表 on the export page (its .data-export-option) and
  // #standardizedExportPanel. That page was 537205f6…b6d6; v4.1.0 ⑧ made the inside of #exportSection after its heading
  // the one card of three files with the box under 下载… (#exportFiles) and its two status lines, and put
  // 筛选后的行 (.filter-export, #filterExportStatus) at the end of #filterSection; nothing else. The value below is
  // the old page with these, byte for byte (both undone, the page is 537205f6…b6d6). That page was b7a61968…5e5b;
  // v4.1.1 ① only replaced the name in the title, the brand link's label and the brand, and the repository in the
  // footer's link (④c put that back). That page was 5c666485…919e; v4.1.1 ② put the icon and the wordmark in place of the brand's
  // <span class="brand-copy">, and the three <link>s of the icons before the stylesheet's. That page was
  // ee871b15…1955; v4.1.1 ③ changed the upload page only: .upload-hero's title and sentence, the inside of
  // #dropZone, and the inside of .sample-preview (its heading and table). That page was b60e280d…e268; then
  // 25 MB in the card's limits got a space that does not break, nothing else. That page was da9a3f15…5d3c; then the footer's link went back
  // to the repository sheet-checkup. That page was 0404931f…3fe6; v4.2.0 ① took out #filterSection, #customSection, their two
  // navigation links, the sidebar's 筛选 row, #overviewCards, #checkupOpenCharts and the 清除筛选 buttons, and the words about
  // filters in the worksheet note, the quality page's four asides and its two notes; nothing else.
  // That page was f801f52d…38d9; v4.2.0 ② took out #schemaSection with its navigation link and #problemRowsDraftNote, put in
  // #sidebarTypeNotice, #sidebarTypesRow, #dataColumnMenuType with its line, #fieldTypeBackdrop and #fieldTypeMenu, and renamed the
  // columns by type (数字列, 文字列, 日期列); nothing else. That page was 1f3efb70…144e; v4.2.0 ③ took out the <script> of Chart.js,
  // #chartsSection with its navigation link, the two tables of #statisticsSection and 带图表 in the report's note, put in #sidebarSearch,
  // #sidebarSearchEmpty and the statistics page's line, kinds, cards and foot; nothing else. That page was 0f186a22…1854;
  // v4.2.0 ④ took out #exportSection with its navigation link, the top bar's 换一个文件, #checkupExportReport and #dataExportCleaned, put in
  // #exportOpen at the end of the top bar and #exportBackdrop with #exportPanel before #leaveDialog; nothing else. That page was 263d6e1e…326b;
  // v4.2.0 ⑤ put #dataSection (now 数据表) after #qualitySection with its navigation link, and in it #dataBars, #dataHowToOpen, #dataMessages,
  // #dataTableArea, #dataHowToBackdrop, #dataHowTo and #dataPager; #dataAreaNote went, the rest of the page says “数据表” for “数据” three times; nothing else. That page was 22ea3bf7…dc82;
  // v4.2.0 ⑥ put #dataOnlyProblems (with #dataOnlyProblemsCount) after the title of 数据表, #dataViewLegend (with #dataViewKinds,
  // #dataViewFixed and #dataViewCollapse) before #dataMessages and #dataViewMessage first in it; nothing else. That page was ac050a1d…1a95;
  // the review's R1 and R4 put #cleanedExportTotals and #cleanedExportDataOnly after #cleanedExportCount; nothing else.
  // That page was 3de8470b…d1c0; v4.2.1 only put the twelve scripts of app/ where app.js was.
  assert.equal(crypto.createHash("sha256").update(versionless).digest("hex"), "359e92d4364b4263acc2768e1ed82223e2c65339b9f5e200a34121e3bc2aff34");
});
const i18nWhitelist = () => new Map(i18nGuard.I18N_WHITELIST.map(([file, decl, count]) => [`${file}|${decl}`, count]));

test("v3.2.0 static guard: the tokenizer puts every Han character of the nine scripts in a comment or a literal", () => {
  for (const file of i18nGuard.APP_SCRIPT_NAMES) {
    const source = repoFile(file);
    const { all, inTokens } = i18nGuard.lexerSelfCheck(source);
    assert.ok(all > 0, file);
    assert.equal(inTokens, all, file);
  }
  // The guard's own file list is the page's script list.
  assert.deepEqual(i18nGuard.APP_SCRIPT_NAMES, require("./test-context.cjs").APP_SCRIPT_FILES);
});

test("v3.2.0 static guard: the whitelist names declarations that exist, with exactly that many Chinese literals", () => {
  const whitelist = i18nWhitelist();
  assert.equal(whitelist.size, i18nGuard.I18N_WHITELIST.length, "one entry per file and declaration");
  for (const file of i18nGuard.APP_SCRIPT_NAMES) {
    const tokens = i18nGuard.lex(repoFile(file));
    const { used } = i18nGuard.checkScriptTokens(file, tokens, whitelist, { rule1: false });
    for (const [entryFile, decl, count] of i18nGuard.I18N_WHITELIST.filter(([entryFile]) => entryFile === file)) {
      assert.ok(tokens.some((token) => token.type === "ident" && token.value === decl && token.decl === decl), `${entryFile} ${decl} is declared`);
      assert.equal(used.get(`${entryFile}|${decl}`), count, `${entryFile} ${decl}`);
    }
  }
});

test("v3.2.0 static guard: rules 1 and 2 in every script (no Chinese outside L(), none in an English argument)", () => {
  const whitelist = i18nWhitelist();
  // Commit 9: the list of finished files (commits 5–8 added them one by one) is gone.
  assert.equal("I18N_DONE_FILES" in i18nGuard, false);
  // v4.2.1: app.js became the twelve files of app/.
  assert.equal(i18nGuard.APP_SCRIPT_NAMES.length, 22);
  for (const file of i18nGuard.APP_SCRIPT_NAMES) {
    const { problems } = i18nGuard.checkScriptTokens(file, i18nGuard.lex(repoFile(file)), whitelist);
    assert.deepEqual(problems.map((problem) => `${problem.line} ${problem.decl} ${problem.kind}: ${problem.text}`), [], file);
  }
});

test("v3.2.0 static guard catches each kind of missed text (the review's 13 cases)", () => {
  assert.equal(i18nGuard.SELF_TEST_CASES.length, 13);
  for (const [name, code, expected] of i18nGuard.SELF_TEST_CASES) {
    const { problems } = i18nGuard.checkScriptTokens("test.js", i18nGuard.lex(code), i18nGuard.SELF_TEST_WHITELIST);
    assert.equal(problems.length, expected, `${name}: ${problems.map((problem) => problem.kind).join("; ")}`);
  }
  // The self-check fails when the tokenizer loses its place (a division read as a regex start
  // would swallow code): Han in an identifier is outside every literal.
  const broken = i18nGuard.lexerSelfCheck("const 金额 = 1;");
  assert.notEqual(broken.inTokens, broken.all);
});

test("v3.2.0 static guard: index.html has a key for every Chinese text and attribute, and every key has English", () => {
  const raw = fs.readFileSync(path.join(REPO_ROOT, ["index", "html"].join(".")), "utf8");
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  // Commit 9: the whole page (commit 4 checked only the top bar, the sidebar and the upload page).
  const { problems, keys } = i18nGuard.checkIndexHtml(raw, english);
  assert.deepEqual(problems.map((problem) => `${problem.line} ${problem.kind}: ${problem.text}`), []);
  assert.equal(keys.size, Object.keys(english).length);
  // Commit 13: the title and the brand's label use the keys the name test checks in English.
  assert.match(raw, /<title data-i18n="page\.title">Unmess \| 查出并改好 CSV、Excel 表格里的问题<\/title>/);
  assert.match(raw, /<a class="brand" href="#mainContent" aria-label="Unmess 首页" data-i18n-attr="aria-label=brand\.label">/);
  // v3.5.0: the preview's 收起 / 展开 are gone; the data module's link, title and table have their keys.
  assert.doesNotMatch(raw, /data-i18n-open|data-i18n-closed/);
  assert.match(raw, /<a href="#dataSection" data-i18n="nav\.data">数据表<\/a>/);
  assert.match(raw, /<h2 id="dataSectionTitle" tabindex="-1" data-i18n="data\.title">数据表<\/h2>/);
  assert.match(raw, /<div id="dataTableWrap" [^>]*aria-label="数据表，可横向和纵向滚动" data-i18n-attr="aria-label=data\.tableWrap">/);
  // The same check finds a Chinese text without a key, an attribute not named and a key without English.
  const bad = i18nGuard.checkIndexHtml('<p data-i18n="hero.title">甲</p><p>乙</p><b aria-label="丙">x</b><i data-i18n="no.such">丁</i>', english);
  assert.deepEqual(bad.problems.filter((problem) => problem.line > 0).map((problem) => problem.kind), ["text without data-i18n", "attribute aria-label not in data-i18n-attr"]);
  assert.ok(bad.problems.some((problem) => problem.kind === "key not in I18N_EN" && problem.text === "no.such"));
  assert.ok(keys.size > 150, `${keys.size} keys`);
});

const LANGUAGE_CASES = [
  ["", ["zh-CN"], "zh"], ["", ["zh"], "zh"], ["", ["zh-TW", "en"], "zh"], ["", ["zh-HK"], "zh"], ["", ["ZH-cn"], "zh"],
  ["", ["en-US"], "en"], ["", ["en-US", "zh-CN"], "en"], ["", ["ja-JP"], "en"], ["", ["zhx"], "en"], ["", ["fr"], "en"],
  ["?lang=en", ["zh-CN"], "en"], ["?lang=zh", ["en-US"], "zh"], ["?a=1&lang=en", ["zh-CN"], "en"], ["?lang=en&a=1", ["zh-CN"], "en"],
  ["?lang=EN", ["zh-CN"], "zh"], ["?lang=EN", ["en-US"], "en"], ["?lang=fr", ["zh-CN"], "zh"], ["?lang=en-US", ["zh-CN"], "zh"], ["?xlang=en", ["zh-CN"], "zh"],
  ["", [], "zh"], ["", [""], "zh"], ["?lang=en", [], "en"], [undefined, undefined, "zh"]
];

test("v3.2.0 language: ?lang= first (lower case only), then the browser's first language, Chinese without either", () => {
  const scope = createScriptContext();
  for (const [search, languages, expected] of LANGUAGE_CASES) {
    put(scope.context, "__languageCase", [search, languages]);
    assert.equal(scope.evaluate("pickInterfaceLanguage(__languageCase[0], __languageCase[1])"), expected, JSON.stringify([search, languages]));
  }
  const read = (browser) => { put(scope.context, "__browser", browser); return JSON.parse(scope.evaluate("JSON.stringify(readNavigatorLanguages(__browser))")); };
  assert.deepEqual(read(null), []);
  assert.deepEqual(read({ languages: ["en-US", "zh"], language: "zh" }), ["en-US", "zh"]);
  assert.deepEqual(read({ languages: [], language: "en-GB" }), ["en-GB"]);
  assert.deepEqual(read({ language: "zh-TW" }), ["zh-TW"]);
  assert.deepEqual(read({}), []);
});

test("v3.2.0 language: the inline script in <head> decides as pickInterfaceLanguage() does, defines nothing and only marks <html>", () => {
  const html = indexHtmlSource();
  const head = html.slice(0, html.indexOf("</head>"));
  const inline = [...head.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(inline.length, 1);
  // Before the style sheet, so the hidden state is set before the first paint; after <title>.
  assert.ok(head.indexOf("<script>") < head.indexOf('<link rel="stylesheet"'));
  assert.ok(head.indexOf("</title>") < head.indexOf("<script>"));
  const vm = require("node:vm");
  const code = inline[0][1];
  assert.match(code.trim(), /^\(function \(\) \{[\s\S]*\}\)\(\);$/);
  const scope = createScriptContext();
  const browsers = [];
  for (const [search, languages] of LANGUAGE_CASES) browsers.push([search, languages === undefined ? undefined : { languages, language: languages[0] }]);
  browsers.push(["", { languages: [], language: "en-US" }], ["", { languages: [], language: "zh-CN" }], ["", { language: "" }], ["?lang=zh", {}]);
  for (const [search, browser] of browsers) {
    const marks = [];
    const sandbox = vm.createContext({
      window: { location: { search } },
      navigator: browser || {},
      document: { documentElement: { setAttribute: (name, value) => marks.push([name, value]) } },
      String,
      Array
    });
    const before = new Set(Object.keys(sandbox));
    vm.runInContext(code, sandbox);
    assert.deepEqual(Object.keys(sandbox).filter((key) => !before.has(key)), [], "no global names");
    put(scope.context, "__headCase", [search, browser || null]);
    const expected = scope.evaluate("pickInterfaceLanguage(__headCase[0], readNavigatorLanguages(__headCase[1]))");
    assert.deepEqual(marks, expected === "en" ? [["data-lang-pending", ""]] : [], JSON.stringify([search, browser]));
  }
});

test("v3.2.0 language: style.css hides a marked page and shows it after 3 s without any script; script.js removes the mark", () => {
  const css = repoFile("style.css");
  assert.match(cssRule(css, "html[data-lang-pending] body"), /visibility: hidden;\s*animation: lang-pending-reveal 0s linear 3s forwards;/);
  assert.match(css, /@keyframes lang-pending-reveal \{\s*to \{\s*visibility: visible;\s*\}\s*\}/);
  // v3.5.0: the folded preview is gone with its words; the table is shown by switching modules.
  assert.doesNotMatch(css, /preview-details|attr\(data-i18n/);
  assert.match(cssRule(css, ".module-stage .module-off"), /visibility: hidden;/);
  assert.doesNotMatch(css, /content: "收起"|content: "展开"/);
  const script = repoFile("script.js");
  // Removed on the way out of a failed startup check, before the notice, and after the language is set.
  const check = script.slice(script.indexOf("function ensureDomElementsPresent()"), script.indexOf("throw new Error", script.indexOf("function ensureDomElementsPresent()")));
  assertInOrder(check, ["if (!missingKeys.length) return;", 'document.documentElement?.removeAttribute("data-lang-pending");', 'const notice = document.createElement("div");']);
  assert.ok(script.indexOf("\nensureDomElementsPresent();") >= 0 && script.indexOf("\nensureDomElementsPresent();") < script.indexOf("const INITIAL_LANGUAGE"));
  const startup = script.slice(script.indexOf("const INITIAL_LANGUAGE"));
  assertInOrder(startup, ["const INITIAL_LANGUAGE = pickInterfaceLanguage(", "if (INITIAL_LANGUAGE !== \"zh\") setInterfaceLanguage(INITIAL_LANGUAGE);", 'document.documentElement?.removeAttribute("data-lang-pending");', "setupResultNavigation();"]);
  // The startup check's representative of format.js is L (still one per file).
  assert.match(script, /\["format\.js", typeof L\],/);
  assert.doesNotMatch(script, /typeof formatNumber/);
});

test("v3.2.0 language: a test context with an English browser goes through the real startup, a Chinese one changes nothing", () => {
  const english = createScriptContext({ language: "en" });
  assert.equal(english.evaluate("currentLanguage"), "en");
  assert.equal(english.evaluate("INITIAL_LANGUAGE"), "en");
  assert.equal(english.elements.get("languageSwitch").textContent, "中文");
  assert.equal(english.elements.get("sidebarLanguageSwitch").textContent, "中文");
  assert.equal(english.evaluate('L("甲", "A")'), "A");
  for (const [options, language] of [[{}, "zh"], [{ language: "zh" }, "zh"], [{ language: "en", search: "?lang=zh" }, "zh"], [{ language: "zh", search: "?lang=en" }, "en"]]) {
    const scope = createScriptContext(options);
    assert.equal(scope.evaluate("currentLanguage"), language, JSON.stringify(options));
  }
  // Chinese: the switches keep the text index.html gives them; nothing writes them.
  const chinese = createScriptContext({ language: "zh" });
  assert.equal(chinese.elements.get("languageSwitch").textContent, "");
});

test("v3.2.0 language: L, Lp / Lpick and enCount follow the language", () => {
  const scope = createScriptContext();
  assert.equal(scope.evaluate('L("甲", "A")'), "甲");
  assert.deepEqual(JSON.parse(scope.evaluate('JSON.stringify(Lp("甲", "A"))')), ["甲", "A"]);
  assert.equal(scope.evaluate('Object.isFrozen(Lp("甲", "A"))'), true);
  assert.equal(scope.evaluate('Lpick(Lp("甲", "A"))'), "甲");
  assert.equal(scope.evaluate("languageSwitchLabel()"), "English");
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(scope.evaluate('L("甲", "A")'), "A");
  assert.equal(scope.evaluate('Lpick(Lp("甲", "A"))'), "A");
  assert.equal(scope.evaluate("languageSwitchLabel()"), "中文");
  assert.deepEqual(["enCount(0, \"row\", \"rows\")", "enCount(1, \"row\", \"rows\")", "enCount(2, \"row\", \"rows\")", "enCount(12345, \"row\", \"rows\")"].map((expression) => scope.evaluate(expression)), ["0 rows", "1 row", "2 rows", "12,345 rows"]);
  scope.evaluate('setInterfaceLanguage("fr")');
  assert.equal(scope.evaluate("currentLanguage"), "zh");
});

// Elements as the browser has them: own text nodes, attributes.
function i18nElement(attributes, nodes) {
  const element = {
    attributes: { ...attributes },
    childNodes: nodes.map((node) => (typeof node === "string" ? { nodeType: 3, nodeValue: node } : node)),
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null; },
    setAttribute(name, value) { this.attributes[name] = String(value); }
  };
  return element;
}

test("v3.2.0 language: the static text switches by its own text nodes and attributes, and comes back byte for byte", () => {
  const scope = createScriptContext();
  const count = { nodeType: 1, nodeValue: null, textContent: "（9）" };
  const fields = i18nElement({ "data-i18n": "sidebar.fields" }, ["字段 ", count]);
  const choose = i18nElement({ "data-i18n": "upload.choose" }, ["\n              选择数据文件\n            "]);
  const toggle = i18nElement({ "aria-label": "文件和字段", "data-i18n-attr": "aria-label=sidebar.toggle" }, []);
  // Two attributes on one element (v3.5.0: the data module's words; the preview's 收起 / 展开 are gone).
  const summary = i18nElement({ "aria-label": "数据表，可横向和纵向滚动", title: "数据", "data-i18n-attr": "aria-label=data.tableWrap title=data.title" }, []);
  const unknown = i18nElement({ "data-i18n": "no.such.key" }, ["甲"]);
  put(scope.context, "__i18nElements", [fields, choose, toggle, summary, unknown]);
  scope.evaluate("document.querySelectorAll = (selector) => selector === '[data-i18n], [data-i18n-attr]' ? __i18nElements : []");
  const snapshot = () => JSON.stringify([fields.childNodes.map((node) => node.nodeValue), choose.childNodes[0].nodeValue, toggle.attributes, summary.attributes, unknown.childNodes[0].nodeValue]);
  const chinese = snapshot();
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(fields.childNodes.map((node) => node.nodeValue), ["Columns ", null]);
  assert.equal(fields.childNodes[1], count, "the count element stays");
  assert.equal(choose.childNodes[0].nodeValue, "\n              Choose a file\n            ");
  assert.equal(toggle.attributes["aria-label"], "File and columns");
  assert.deepEqual([summary.attributes["aria-label"], summary.attributes.title], ["Data table, scrolls both ways", "Table"]);
  assert.equal(unknown.childNodes[0].nodeValue, "甲", "a key without English keeps the Chinese");
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(snapshot(), chinese);
  scope.evaluate('setInterfaceLanguage("en"); setInterfaceLanguage("en"); setInterfaceLanguage("zh")');
  assert.equal(snapshot(), chinese);
});

test("v3.2.0 language: the page's Chinese is read at startup, so a switch leaves the text and attributes a script wrote", () => {
  const scope = createScriptContext();
  const scopeText = i18nElement({ "data-i18n": "scope.none" }, ["尚未加载数据"]);
  const title = i18nElement({ "data-i18n": "statistics.title" }, ["统计"]);
  const group = i18nElement({ "aria-label": "只看一种列", "data-i18n-attr": "aria-label=statistics.types" }, []);
  const untouched = i18nElement({ "data-i18n": "nav.quality", "aria-label": "Unmess 首页", "data-i18n-attr": "aria-label=brand.label" }, ["数据质量"]);
  put(scope.context, "__i18nElements", [scopeText, title, group, untouched]);
  scope.evaluate("document.querySelectorAll = (selector) => selector === '[data-i18n], [data-i18n-attr]' ? __i18nElements : []");
  scope.evaluate("rememberStaticLanguage()");
  // After an import the scripts write their own text (textContent puts a new text node in) and
  // another aria-label.
  scopeText.childNodes = [{ nodeType: 3, nodeValue: "40 行" }];
  title.childNodes = [{ nodeType: 3, nodeValue: "Amount（元） 数值分布（记录频数）" }];
  group.setAttribute("aria-label", "Amount（元） 数值分布（记录频数）");
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(scopeText.childNodes[0].nodeValue, "40 行");
  assert.equal(title.childNodes[0].nodeValue, "Amount（元） 数值分布（记录频数）");
  assert.equal(group.attributes["aria-label"], "Amount（元） 数值分布（记录频数）");
  assert.deepEqual([untouched.childNodes[0].nodeValue, untouched.attributes["aria-label"]], ["Quality", "Unmess home"]);
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual([scopeText.childNodes[0].nodeValue, group.attributes["aria-label"], untouched.childNodes[0].nodeValue, untouched.attributes["aria-label"]], ["40 行", "Amount（元） 数值分布（记录频数）", "数据质量", "Unmess 首页"]);
  // script.js reads it before the first switch, in both languages.
  const script = repoFile("script.js");
  assert.ok(script.indexOf("rememberStaticLanguage();") > 0 && script.indexOf("rememberStaticLanguage();") < script.indexOf("if (INITIAL_LANGUAGE !== \"zh\") setInterfaceLanguage(INITIAL_LANGUAGE);"));
});

test("v3.2.0 language: every key of the page has English that keeps its numbers, and the notes are those of format.js", () => {
  const raw = fs.readFileSync(path.join(REPO_ROOT, ["index", "html"].join(".")), "utf8");
  const scope = createScriptContext();
  const english = JSON.parse(scope.evaluate("JSON.stringify(I18N_EN)"));
  const pairs = [];
  for (const match of raw.matchAll(/<([a-z0-9]+)\b([^>]*)>([^<]*)/g)) {
    const attrs = Object.fromEntries([...match[2].matchAll(/([^\s=]+)="([^"]*)"/g)].map((item) => [item[1], item[2]]));
    if (attrs["data-i18n"]) pairs.push([attrs["data-i18n"], match[3].trim()]);
    for (const [name, key] of String(attrs["data-i18n-attr"] || "").split(/\s+/).filter(Boolean).map((pair) => pair.split("="))) pairs.push([key, attrs[name]]);
  }
  assert.ok(pairs.length > 170, `${pairs.length}`);
  for (const [key, chinese] of pairs) {
    if (!chinese) continue;
    assert.ok(english[key] && !ENGLISH_BAD.test(english[key]), `${key}: ${english[key]}`);
    // The one exception: the sample's date written as the English sample writes it (02/18/2025).
    if (key !== "sample.otherDate") assert.deepEqual(numbersOf(english[key]).filter((number) => !ENGLISH_EXTRA_NUMBERS.includes(number)), numbersOf(chinese).filter((number) => !ENGLISH_EXTRA_NUMBERS.includes(number)), `${key}: ${chinese} / ${english[key]}`);
  }
  // One key, one Chinese text: a key used twice names the same words.
  const byKey = new Map();
  for (const [key, chinese] of pairs) {
    if (!chinese) continue;
    if (byKey.has(key)) assert.equal(byKey.get(key), chinese, key);
    byKey.set(key, chinese);
  }
  for (const [key, name] of [["quality.totalsNote", "SUSPECTED_TOTAL_NOTE"], ["quality.formulaNote", "FORMULA_ERROR_NOTE"], ["quality.dateStyleNote", "DATE_STYLE_NOTE"], ["quality.constantNote", "CONSTANT_FIELD_NOTE"], ["quality.lookAlikeNote", "LOOK_ALIKE_NOTE"]]) {
    assert.equal(english[key], scope.evaluate(`${name}[1]`), key);
  }
  // The names the scripts write into the same places.
  assert.equal(english["data.standardize"], "Standardize…");
  assert.equal(english["sidebar.typesRestore"], "Restore all");
  // The module titles say what the Chinese title says, not the navigation's short names;
  // v3.4.0: the first title is 体检结果 / Checkup, as its navigation name (it is for screen readers only).
  assert.deepEqual(["overview", "quality", "statistics"].map((name) => english[`${name}.title`]),
    ["Checkup", "Blanks, duplicates and other issues", "Statistics"]);
  assert.equal(english["sample.row"], "#");
  assert.equal(english["note.expand"], scope.evaluate('(() => { const button = { getAttribute: () => "true", setAttribute() {}, previousElementSibling: { classList: { toggle() {} } } }; setInterfaceLanguage("en"); toggleSectionNote({ target: { closest: () => button } }); return button.textContent; })()'));
});

test("v3.2.0 language: the switch names the other language, sets <html lang> and ?lang=, keeps the module, and waits during an import", () => {
  const scope = createScriptContext({ search: "?x=1" });
  const attributes = new Map();
  for (const id of ["languageSwitch", "sidebarLanguageSwitch"]) {
    const button = scope.elements.get(id);
    button.setAttribute = (name, value) => attributes.set(`${id}.${name}`, String(value));
  }
  const documentElement = { lang: "zh-CN" };
  scope.context.document.documentElement = documentElement;
  const addresses = [];
  scope.context.window.location.href = "http://127.0.0.1/index.html?x=1#chartsSection";
  scope.context.window.history.replaceState = (state, title, address) => addresses.push(address);
  scope.evaluate("switchInterfaceLanguage()");
  assert.equal(scope.evaluate("currentLanguage"), "en");
  assert.equal(documentElement.lang, "en");
  assert.equal(scope.elements.get("languageSwitch").textContent, "中文");
  assert.equal(attributes.get("languageSwitch.lang"), "zh-CN");
  assert.equal(attributes.get("sidebarLanguageSwitch.lang"), "zh-CN");
  assert.deepEqual(addresses, ["/index.html?x=1&lang=en#chartsSection"]);
  scope.context.window.location.href = "http://127.0.0.1/index.html?x=1&lang=en#chartsSection";
  scope.evaluate("switchInterfaceLanguage()");
  assert.equal(documentElement.lang, "zh-CN");
  assert.equal(scope.elements.get("sidebarLanguageSwitch").textContent, "English");
  assert.equal(attributes.get("sidebarLanguageSwitch.lang"), "en");
  assert.equal(addresses[1], "/index.html?x=1&lang=zh#chartsSection");
  // While a file is read, or a worksheet waits: disabled, and a click does nothing.
  scope.evaluate("setImportBusy(true)");
  assert.deepEqual([scope.elements.get("languageSwitch").disabled, scope.elements.get("sidebarLanguageSwitch").disabled], [true, true]);
  scope.evaluate("switchInterfaceLanguage()");
  assert.equal(scope.evaluate("currentLanguage"), "zh");
  scope.evaluate("setImportBusy(false)");
  assert.equal(scope.elements.get("languageSwitch").disabled, false);
  scope.evaluate("state.pendingExcel = { workbook: {}, fileName: 'a.xlsx', importId: 1 }; syncLanguageSwitches()");
  assert.equal(scope.elements.get("languageSwitch").disabled, true);
  scope.evaluate("switchInterfaceLanguage()");
  assert.equal(scope.evaluate("currentLanguage"), "zh");
  scope.evaluate("state.pendingExcel = null; syncLanguageSwitches()");
  assert.equal(scope.elements.get("sidebarLanguageSwitch").disabled, false);
  // script.js: both buttons bound, the worksheet panel followed.
  const script = repoFile("script.js");
  assert.match(script, /\[dom\.languageSwitch, dom\.sidebarLanguageSwitch\]\.forEach\(\(button\) => button\.addEventListener\("click", switchInterfaceLanguage\)\);/);
  assert.match(script, /new MutationObserver\(syncLanguageSwitches\)\.observe\(dom\.sheetSelectionPanel, \{ attributes: true, attributeFilter: \["class"\] \}\);/);
});

test("v3.2.0 language: two switches, in the top bar of the upload page and at the sidebar's foot, written in the other language", () => {
  const html = indexHtmlSource();
  const header = html.slice(html.indexOf('<header class="app-header">'), html.indexOf("</header>"));
  assert.match(header, /<div class="header-actions">\s*<button id="languageSwitch" class="secondary-button language-switch" type="button" lang="en">English<\/button>\s*<button id="exportOpen"/);
  const sidebar = html.slice(html.indexOf('<aside id="appSidebar"'), html.indexOf("</aside>"));
  assert.match(sidebar, /<p class="sidebar-privacy">表格只在这台电脑的浏览器里处理，不会上传。<\/p>\s*<button id="sidebarLanguageSwitch" class="secondary-button language-switch sidebar-language-switch" type="button" lang="en">English<\/button>\s*$/);
  assert.equal((html.match(/class="[^"]*\blanguage-switch\b/g) || []).length, 2);
  const css = repoFile("style.css");
  assert.match(css, /body\.has-results \.header-actions \.language-switch \{\s*display: none;\s*\}/);
  assert.deepEqual(domKeys(createScriptContext()).filter((key) => /language/i.test(key)), ["languageSwitch", "sidebarLanguageSwitch"]);
});

// ---- v3.2.0 commit 5: the sentences of format.js in English ----
// The 22 constants set at load time (v4.1.0 ⑥: six of the tools in place of the two of the old check): [中文, English] pairs (Lp), read with Lpick() or [0] / [1].
const FORMAT_PAIRED_CONSTANTS = ["SUSPECTED_TOTAL_NOTE", "FORMULA_ERROR_NOTE", "EXCLUSION_KIND_LABELS", "FIELD_TYPE_DETECTED", "NO_ID_DUPLICATE_NOTE", "GO_TO_CHECKUP_LABEL",
  "STATISTICS_TYPE_ALL", "STATISTICS_LABELS", "PLACEHOLDER_MAYBE_NOTE", "PLACEHOLDER_DASH_NOTE", "DATE_STYLE_NOTE", "CONSTANT_FIELD_NOTE", "LOOK_ALIKE_NOTE", "DATE_STYLE_NAMES",
  "VISIBLE_TEXT_NAMES", "LOOK_ALIKE_REASON_NAMES", "DATA_STANDARDIZE_PARTS", "DATA_STANDARDIZE_KEPT", "DATA_REPLACE_NOTE", "DATA_REPLACE_LOOKING", "DATA_COLUMN_REPLACE", "DATA_COLUMN_FILL"];
// The one exception (commit 7): the trend note writes its last date as “up to YYYY-MM-DD” in
// English and “截至 M 月 D 日” in Chinese; that date counts as its month and day, without zeros
// (its year is in the period's name in both languages).
// v4.2.0 ③: so do the names of the months: “June 2025” and “2025 年 6 月”; short ones only as a bar's label.
const ENGLISH_MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const numbersOf = (text) => (String(text)
  .replace(new RegExp(`\\b(${ENGLISH_MONTH_NAMES.join("|")}) (?=\\d{4})`, "g"), (_, name) => `${ENGLISH_MONTH_NAMES.indexOf(name) + 1} `)
  .replace(/<span>([A-Z][a-z]{2})<\/span>/g, (whole, name) => { const month = ENGLISH_MONTH_NAMES.findIndex((item) => item.startsWith(name)); return month < 0 ? whole : `<span>${month + 1}</span>`; })
  .replace(/(only has data up to )(\d{4})-(\d{2})-(\d{2})(?=,)/g, (_, words, year, month, day) => `${words}${Number(month)} ${Number(day)}`).match(/\d[\d,.]*\d|\d/g) || []).sort();

test("v3.2.0 format.js: the 22 constants are frozen [中文, English] pairs, and the English has no Chinese", () => {
  const scope = createScriptContext();
  assert.equal(FORMAT_PAIRED_CONSTANTS.length, 22);
  let pairs = 0;
  for (const name of FORMAT_PAIRED_CONSTANTS) {
    const value = scope.context[name] ?? scope.evaluate(name);
    const list = Array.isArray(value) ? [value] : Object.values(value);
    assert.ok(Object.isFrozen(value), name);
    for (const pair of list) {
      assert.ok(Array.isArray(pair) && pair.length === 2 && Object.isFrozen(pair), name);
      assert.match(pair[0], /\p{Script=Han}/u, name);
      // The one English that is not a fixed text: the maybe-valid note names this column's writings (R11).
      const english = typeof pair[1] === "function" ? pair[1](["NA"]) : pair[1];
      assert.equal(typeof english, "string", name);
      assert.ok(english.length > 0 && !ENGLISH_BAD.test(english), `${name}: ${english}`);
      pairs += 1;
    }
  }
  // 12 single sentences, EXCLUSION_KIND_LABELS 2, DATE_STYLE_NAMES 11 (v3.3.0: twoDigitYear), VISIBLE_TEXT_NAMES 13, LOOK_ALIKE_REASON_NAMES 4;
  // v4.1.0 ⑥: four more single sentences, DATA_STANDARDIZE_PARTS 4 and DATA_STANDARDIZE_KEPT 9 (STANDARDIZE_ACTION_LABELS had the same 13).
  // v4.2.0 ③: two sentences of the charts and 去数据质量处理 went; 去体检结果处理 and 全部 came, and the words of the cards.
  assert.equal(pairs, 11 + scope.evaluate("Object.keys(STATISTICS_LABELS).length") + 2 + 11 + 13 + 4 + 4 + 4 + 9);
  // The page notes, as index.html will have them in English (commit 9 checks I18N_EN against these).
  assert.equal(scope.evaluate("SUSPECTED_TOTAL_NOTE[1]"), "These rows still count as ordinary data, so their numbers are counted again in sums, averages and the check for unusually high or low values.");
  assert.equal(scope.evaluate("LOOK_ALIKE_NOTE[1]").split(": ")[0], "Leading or trailing spaces");
});

// Every function of format.js that writes text, called with the same arguments in both languages.
const FORMAT_TEXT_CALLS = [
  'formatConversionFailures(3, ["N/A", "x1", "about 500"], "3")',
  'formatFieldLabelWithUnit("Amount", "kg")',
  'formatNumberConversion({ field: "Weight", unit: "kg", unitCount: 5, unitSamples: ["5kg", "6kg", "7kg"], magnitudeCount: 2, fullwidthCount: 1, conflictUnits: [] })',
  'formatNumberConversion({ field: "Weight", unit: "", unitCount: 0, unitSamples: [], magnitudeCount: 0, fullwidthCount: 0, conflictUnits: [{ unit: "kg", count: 5 }, { unit: "t", count: 1 }] })',
  'formatNumericLookingHint({ field: "Floor", valueCount: 6, numericCount: 4, ratio: 0.6667, samples: ["B1", "B2"] })',
  'formatTotalMatchedFields(["a", "b", "c", "d", "e", "f", "g"])', 'formatTotalMatchedFields(["a", "b"])',
  'formatTotalAddends({ scope: "segment", firstLine: 5, lastLine: 32, rowCount: 28, contiguous: true })',
  'formatTotalAddends({ scope: "above", firstLine: 2, lastLine: 13, rowCount: 9, contiguous: false })',
  'formatTotalAddends({ scope: "segment", firstLine: 9, lastLine: 9, rowCount: 1, contiguous: true })',
  'formatTotalAddends({ scope: "all", firstLine: null, lastLine: null, rowCount: 12, contiguous: true })',
  'formatSuspectedTotal({ line: 33, label: "Total", matches: [{ fields: ["Sales", "Cost"], scope: "segment", firstLine: 5, lastLine: 32, rowCount: 28, contiguous: true }, { fields: ["Qty"], scope: "all", firstLine: null, lastLine: null, rowCount: 9, contiguous: true }] })',
  'formatSuspectedTotal({ line: null, label: "Sum", matches: [{ fields: ["Qty"], scope: "above", firstLine: 3, lastLine: 3, rowCount: 1, contiguous: true }] })',
  "formatSuspectedTotalOverflow(21)",
  'formatSuspectedTotalStatus([{ line: 44, label: "Total" }])', 'formatSuspectedTotalStatus([{ line: null, label: "Total" }])',
  'formatSuspectedTotalStatus([1, 2, 3, 4, 5, 6, 7].map((line) => ({ line, label: "Subtotal" })))', 'formatSuspectedTotalStatus([{ line: 5, label: "A" }, { line: 8, label: "B" }])',
  "formatExclusionLines([44])", "formatExclusionLines([1, 2, 3, 4, 5, 6, 7])",
  "formatExclusionRestored(1)", "formatExclusionRestored(3)",
  "formatExcludedTail(2)", "formatAnalysisScope(40, 2)", "formatAnalysisScope(42, 0)", "formatAnalysisScope(1, 0)", "formatAnalysisScope(40, 1, 1)",
  "formatDataPageInfo(1, 3, 120)", "formatDataPageInfo(2, 3, 1)", "formatDataPageInfo(1, 3, 120, 1, 2)", "formatDataPageInfo(1, 3, 120, 0, 1)", "formatDataPageInfo(1, 1, 42, 3, 0)",
  // v3.4.1: formatQualityExcludedScope() replaces formatQualityScopeNote(), each of its shapes; as strict as before.
  "formatQualityExcludedScope(2, [21, 44])", "formatQualityExcludedScope(1, [21])", "formatQualityExcludedScope(25, Array.from({ length: 25 }, (_, i) => i + 1))",
  "formatQualityExcludedScope(2, [21, null])", "formatSuspectedTotalExcludedNote(1)", "formatSuspectedTotalExcludedNote(5)",
  "formatSingleRowTotals(1)", "formatSingleRowTotals(6)", "formatUnmatchedTotalLabels(95, 6, true)", "formatUnmatchedTotalLabels(7, 6, true)",
  "formatReportExclusions({ suspectedTotal: { count: 1, lines: [44] }, duplicateRows: { count: 30, lines: Array.from({ length: 20 }, (_, i) => i + 2) } })",
  "formatReportExclusions({ suspectedTotal: { count: 2, lines: [6, 7] }, duplicateRows: { count: 2, lines: [4, 7] }, overlap: { count: 1, lines: [7] } })",
  "formatReportExclusions({ suspectedTotal: { count: 2, lines: null }, duplicateRows: { count: 2, lines: null }, overlap: { count: 1, lines: null } })",
  "formatDuplicateIncludedNote(1)", "formatDuplicateIncludedNote(3)", "formatDuplicateExcludedNote(1)", "formatDuplicateExcludedNote(3)",
  "formatAnalysisContainsNote(1, 1)", "formatAnalysisContainsNote(2, 0)", "formatAnalysisContainsNote(0, 3)",
  // v4.2.0 ③: the statistics' cards.
  'formatStatisticsTotalsNote([{ line: 44, label: "Total" }])', 'formatStatisticsTotalsNote([{ line: null, label: "Total" }])', 'formatStatisticsTotalsNote([{ line: 5, label: "A" }, { line: 8, label: "B" }])',
  'formatStatisticsOutside("high", 2)', 'formatStatisticsOutside("low", 1234)',
  ...["numeric", "date", "id"].flatMap((kind) => [`formatStatisticsCells("${kind}", { count: 41, invalidCount: 1, blankCount: 1, samples: ["N/A"] })`, `formatStatisticsCells("${kind}", { count: 1, blankCount: 0 })`, `formatStatisticsCells("${kind}", { count: 42, blankCount: 0 })`, `formatStatisticsCells("${kind}", { count: 1, blankCount: 2 })`]),
  'formatStatisticsCells("numeric", { count: 0, blankCount: 0 })', 'formatStatisticsCells("numeric", { count: 0, blankCount: 3 })', 'formatStatisticsCells("numeric", { count: 0, invalidCount: 3, blankCount: 2, samples: ["x", "y"] })',
  "formatStatisticsAllBlank(1)", "formatStatisticsKinds(6, 2)", "formatStatisticsKinds(1, 0)", "formatStatisticsMore(8)", "formatStatisticsMore(1000)",
  "formatStatisticsIds(42)", "formatStatisticsIds(1)", "formatStatisticsRepeat(2)", "formatStatisticsMoreRepeats(1)", "formatStatisticsMoreRepeats(4)",
  "formatStatisticsSpan({ first: 20091, last: 20269, days: 178 }, false)", "formatStatisticsSpan({ first: 20091, last: 20092, days: 1 }, false)", "formatStatisticsSpan({ first: 20091, last: 20091, days: 0 }, false)",
  "formatStatisticsSpan({ first: 18262, last: 20089, days: 1827 }, true)", "formatStatisticsSpan({ first: 18262, last: 18262, days: 0 }, true)",
  ...["day", "month", "year"].map((unit) => `formatStatisticsBusiestLabel("${unit}")`),
  'formatStatisticsBusiest({ unit: "month", busiest: [24305], busiestCount: 10 })', 'formatStatisticsBusiest({ unit: "month", busiest: [24300, 24305], busiestCount: 6 })', 'formatStatisticsBusiest({ unit: "year", busiest: [2020, 2021, 2022], busiestCount: 1 })', 'formatStatisticsBusiest({ unit: "day", busiest: [20091], busiestCount: 1 })',
  "formatStatisticsShown(30, 200)", "formatStatisticsShowMore(30)",
  "formatReportTotalsCounted(1, [44])", "formatReportTotalsCounted(5, [5, 8, 10, 14, 15])", "formatReportTotalsCounted(30, Array.from({ length: 20 }, (_, i) => i + 2))", "formatReportTotalsCounted(2, null)",
  'formatExclusionMessage({ kind: "suspectedTotal", on: true, rows: 1, changed: 1, before: 42, after: 41 })',
  'formatExclusionMessage({ kind: "duplicateRows", on: true, rows: 2, changed: 0, before: 40, after: 40 })',
  'formatExclusionMessage({ kind: "suspectedTotal", on: true, rows: 1, changed: 0, before: 40, after: 40 })',
  'formatExclusionMessage({ kind: "duplicateRows", on: false, rows: 3, changed: 3, before: 39, after: 42 })',
  'formatExclusionMessage({ kind: "suspectedTotal", on: false, rows: 1, changed: 0, before: 41, after: 41 })',
  "formatFormulaErrorStatus([{ count: 3 }, { count: 4 }])", 'formatStatusNoteSummary("orders.csv", 2)', 'formatStatusNoteSummary("orders.csv", 1)',
  ...["numeric", "date", "category", "id", "ignore"].flatMap((key) => [`formatFieldTypeChanged("Amount", "${key}", { count: 0, all: false })`, `formatFieldTypeChanged("Amount", "${key}", { count: 3, all: true })`, `formatFieldTypeBack("${key}")`, `formatFieldTypeRunning("Amount", "${key}")`, `formatFieldTypeSquare("Amount", "${key}")`, `formatDataColumnType("${key}").join("")`]),
  'formatFieldTypeMenuTitle("Amount")', "formatFieldTypeFailures({ count: 1, all: true })", "formatFieldTypeFailures({ count: 42, all: true })", "formatFieldTypeFailures({ count: 2, all: false })", 'formatFieldTypeRunning(null, "id")', "formatFieldTypesRestored(1)", "formatFieldTypesRestored(2)", "formatSidebarTypes(1)", "formatSidebarTypes(2)",
  'formatReturnToAnalysis("orders.csv")',
  'formatFormulaError({ field: "Margin", count: 3, byError: { "#DIV/0!": 2, "#REF!": 1 }, lines: [3, 5, 9] })',
  'formatFormulaError({ field: "Margin", count: 12, byError: { "#N/A": 12 }, lines: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], fieldIgnored: true })',
  'formatFormulaError({ field: "Margin", count: 1, byError: { "#VALUE!": 1 }, lines: [null] })',
  'formatHeaderDetectionNote({ headerRowNumber: 2, skippedRows: [{ preview: "Sales 2025" }] })',
  'formatHeaderDetectionNote({ headerRowNumber: 5, skippedRows: [{ preview: "A" }, { preview: "B" }, { preview: "C" }] })', 'formatHeaderDetectionNote({ headerRowNumber: 3, skippedRows: [] })',
  'formatCsvWarningMessage("TooFewFields", { line: 12, cellCount: 2, headerCount: 4 })', 'formatCsvWarningMessage("TooFewFields", { line: 12 })',
  'formatCsvWarningMessage("TooFewFields", { cellCount: 1, headerCount: 4 })', 'formatCsvWarningMessage("TooFewFields")',
  'formatCsvWarningMessage("InvalidQuotes", { line: 7 })', 'formatCsvWarningMessage("InvalidQuotes")',
  'formatCsvWarningMessage("UndetectableDelimiter", { separator: ";" })', 'formatCsvWarningMessage("UndetectableDelimiter", { separator: "|" })',
  'formatCsvWarningMessage("UndetectableDelimiter", { separator: String.fromCharCode(9) })',
  ...["missing", "conversion", "outlier", "duplicateRows", "idDuplicate", "placeholder", "suspectedTotal", "formulaError", "dateStyle", "lookAlike", "parseWarnings"].flatMap((kind) => [
    `formatProblemViewLabel({ kind: "${kind}", field: "Amount", key: "N/A", count: 3 })`,
    `formatProblemCategoryLabel({ kind: "${kind}", field: "Amount", key: "N/A", count: 3 })`,
    `formatProblemRowsSummary({ kind: "${kind}" }, { count: 2, groupCount: 1, items: [1, 2, 3] }, 1, 2)`
  ]),
  "formatRowNumberList([6, 19])", "formatRowNumberList([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 15)", "formatIdenticalRows(2, 1)", "formatIdenticalRows(4, 2)",
  "formatIdDuplicateOverflow(12, 10)", 'formatCleanIdFieldsNote(["ID", "Name"])', 'formatCleanIdFieldsNote(["ID"], true)',
  'formatMostlyRepeatedIdHint({ field: "User", distinctCount: 5, nonMissingCount: 120, uniqueRatio: 0.0417 })',
  'formatPlaceholderValue({ key: "N/A", rawValues: ["N/A", "n/a"] })', "formatPlaceholderRows([15], 1)", "formatPlaceholderRows([2, 3], 5)", "formatPlaceholderRows([null], 1)",
  'formatPlaceholderChange("Amount", 0, "numeric", { typeKey: "numeric", missingCount: 1 })', 'formatPlaceholderChange("Amount", 2, "category", { typeKey: "numeric", missingCount: 5 })',
  'formatPendingPlaceholder({ field: "Amount", key: "N/A", rawValues: ["N/A"], count: 1, rowNumbers: [15] }, formatPlaceholderChange("Amount", 0, "numeric", { typeKey: "numeric", missingCount: 1 }))',
  'formatConfirmedPlaceholder({ field: "Note", key: "N/A", rawValues: ["N/A"], count: 2, fieldIgnored: true })',
  'formatPlaceholderNotes(["-", "N/A"])', 'formatPlaceholderNotes(["NA", "/"])',
  'formatPlaceholderCounts("N/A", { missing: 0, failures: 1, typeKey: "numeric", listed: true }, { missing: 1, failures: 0, typeKey: "numeric", listed: false }, true)',
  'formatPlaceholderCounts("-", { missing: 1, failures: 0, typeKey: "category", listed: false }, { missing: 0, failures: 0, typeKey: "category", listed: true }, false)',
  'formatPlaceholderTypeChange("Amount", "category", "numeric")', "formatPlaceholderRowCount(42, false)", "formatPlaceholderRowCount(40, true)",
  'formatPlaceholderConfirmMessage({ field: "Amount", key: "N/A", count: 1, before: { missing: 0, failures: 1, typeKey: "numeric", listed: false }, after: { missing: 1, failures: 0, typeKey: "numeric", listed: false }, rowCount: 42 })',
  'formatPlaceholderConfirmMessage({ field: "Date", key: "-", count: 3, before: { missing: 0, failures: 3, typeKey: "date", listed: false }, after: { missing: 3, failures: 0, typeKey: "date", listed: false }, rowCount: 40, rowsLeftOut: true })',
  'formatPlaceholderConfirmMessage({ field: "Size", key: "none", count: 4, before: { missing: 0, failures: 0, typeKey: "category", listed: false }, after: { missing: 4, failures: 0, typeKey: "numeric", listed: false }, rowCount: 42 })',
  'formatPlaceholderUndoMessage({ field: "Amount", key: "N/A", count: 1, before: { missing: 1, failures: 0, typeKey: "numeric", listed: false }, after: { missing: 0, failures: 1, typeKey: "numeric", listed: false }, rowCount: 42 })',
  'formatPlaceholderUndoMessage({ field: "Size", key: "none", count: 4, before: { missing: 4, failures: 0, typeKey: "numeric", listed: false }, after: { missing: 0, failures: 0, typeKey: "category", listed: false }, rowCount: 40, rowsLeftOut: true })',
  'formatPlaceholderUndoMessage({ field: "Note", key: "N/A", count: 2, ignored: true })',
  'formatAllPlaceholdersMessage([{ field: "Amount", key: "N/A" }, { field: "Rep", key: "--" }], [{ field: "Amount", typeKey: "numeric", previousTypeKey: "category" }], 42, false)',
  'formatAllPlaceholdersMessage([{ field: "Amount", key: "N/A" }], [], 40, true)',
  'formatDateStyleLine({ field: "Hired", styles: [{ key: "excelCell", count: 24, sample: "2016-04-01" }, { key: "ymdSlash", count: 2, sample: "2021/3/5" }, { key: "english", count: 4, sample: "Mar 5, 2021" }], otherCount: 6 })',
  'formatDateStyleLine({ field: "Hired", styles: [{ key: "ymdDash", count: 9, sample: "2021-03-05" }, { key: "dayMonthSame", count: 1, sample: "05/05/2021" }], otherCount: 1 })',
  'formatConstantField({ field: "Note", value: "OK", count: 6, missingCount: 3 })', 'formatConstantField({ field: "Note", value: " OK", count: 1, missingCount: 0 })',
  'formatLookAlikeReasons(["compat", "case", "invisible", "innerSpace"])',
  'formatLookAlikeLine({ field: "Region", edgeSpaceCount: 2, edgeSample: "East ", invisibleOnlyCount: 1, groups: [{ variants: [{ text: "HD", count: 2 }, { text: "hd", count: 1 }], variantCount: 3, reasons: ["case"] }], groupCount: 3, rowCount: 18 })',
  'formatLookAlikeLine({ field: "Region", edgeSpaceCount: 0, edgeSample: "", invisibleOnlyCount: 0, groups: [{ variants: [{ text: "a  b", count: 1 }, { text: "a b", count: 4 }], reasons: ["innerSpace"] }], groupCount: 1, rowCount: 5 })',
  'formatDateStyleRowNote("ymdSlash", "excelCell")', 'formatLookAlikeRowNote("East ", { position: 0, reasons: ["case", "compat"] }, true, true)', 'formatLookAlikeRowNote("x", null, true, false)',
  // v4.1.0 ⑥: the tools of the 数据 module.
  'formatDataBatchTitle("replace", "Amount")', 'formatDataBatchTitle("standardize")', 'formatDataBatchTitle("standardize", "Amount")', 'formatDataBatchTitle("fillDown", "Amount")',
  "formatDataStandardizeParts({ date: 276, number: 5, trim: 15, placeholder: 1 })", "formatDataStandardizeParts({})",
  "formatDataStandardizeKept({ kept: 45, keptByAction: { keptTime: 1, keptPercent: 2, keptScientific: 3, keptCurrencyMix: 4, keptPendingPlaceholder: 5, keptDateUnreadable: 6, keptDateOrder: 7, keptNumberUnreadable: 8, keptUnsafe: 9 } })",
  "formatDataStandardizeKept({ kept: 1, keptByAction: { keptTime: 1 } })", 'formatDataStandardizeKeptSamples(["2024-05-08 10:30", "TBD"])',
  'formatDataStandardizeNotes({ kind: "year", unit: "kg", number: 3, field: "Weight", orderHint: true }).join(" | ")',
  'formatDataReplaceScope("Amount").join(" | ")', "formatDataReplaceBlank(false)", "formatDataReplaceBlank(true)",
  'formatDataReplaceSummary(0, 0, "empty")', 'formatDataReplaceSummary(0, 0, "same")', 'formatDataReplaceSummary(0, 0, "")', 'formatDataReplaceSummary(1, 0, "")', 'formatDataReplaceSummary(1500, 2, "")',
  "formatDataFillSummary(0, 0)", "formatDataFillSummary(1, 0)", "formatDataFillSummary(1500, 2)",
  ...["replace", "fillDown"].flatMap((kind) => [`formatDataToolApply("${kind}", 2)`, `formatDataToolApply("${kind}", 1500)`]),
  ...["replace", "standardize", "fillDown"].flatMap((kind) => [`formatDataToolDone("${kind}", 1)`, `formatDataToolDone("${kind}", 1500)`]),
  'formatDataToolSample(1011, "Region", "East ", "East")', 'formatDataToolSample(null, "Region", "", "East")',
  'formatDataBatchNote({ code: "ignored", count: 2 })', 'formatDataBatchNote({ code: "fillLeft", field: "Region", count: 2 })',
  "formatDataBatchMore(1500, true)", "formatDataColumnStandardize(null)", "formatDataColumnStandardize(0)", "formatDataColumnStandardize(1)", "formatDataColumnStandardize(1500)"
];
// Numbers the English adds on purpose: 万 and 亿 written out.
const ENGLISH_EXTRA_NUMBERS = ["10,000", "100,000,000"];

test("v3.2.0 format.js: every sentence in English keeps the Chinese sentence's numbers and has no Chinese", () => {
  const scope = createScriptContext();
  put(scope.context, "__unitRows", Array.from({ length: 5 }, (_, index) => ({ Weight: `${index + 5}kg`, Rate: `${(index + 1) * 10}%`, Amount: String(index) })));
  scope.evaluate('commitTabularData(["Weight", "Rate", "Amount"], __unitRows, "units.csv", beginImport())');
  // The type names come from profiling.js and are paired in commit 7; until then, their keys.
  scope.evaluate("fieldTypeLabel = (typeKey) => typeKey");
  const failures = [];
  for (const call of FORMAT_TEXT_CALLS) {
    scope.evaluate('setInterfaceLanguage("zh")');
    const zh = scope.evaluate(call);
    scope.evaluate('setInterfaceLanguage("en")');
    const en = scope.evaluate(call);
    if (typeof zh !== "string" || typeof en !== "string") { failures.push(`${call}: not a string`); continue; }
    if (!zh) { failures.push(`${call}: empty`); continue; }
    if (ENGLISH_BAD.test(en)) failures.push(`${call}: Chinese in the English: ${en}`);
    if (/\p{Script=Han}|[、。，：；（）「」]/u.test(zh) && zh === en) failures.push(`${call}: not translated: ${en}`);
    const zhNumbers = numbersOf(zh);
    const enNumbers = numbersOf(en);
    const left = [...enNumbers];
    for (const number of zhNumbers) {
      const at = left.indexOf(number);
      if (at < 0) failures.push(`${call}: ${number} missing from the English: ${zh} / ${en}`);
      else left.splice(at, 1);
    }
    const extra = left.filter((number) => !ENGLISH_EXTRA_NUMBERS.includes(number));
    if (extra.length) failures.push(`${call}: English has ${extra.join(" ")} more: ${zh} / ${en}`);
  }
  assert.deepEqual(failures, []);
  assert.ok(FORMAT_TEXT_CALLS.length > 150, `${FORMAT_TEXT_CALLS.length}`);
});

test("v3.2.0 format.js: the English sentences read as written", () => {
  const scope = createScriptContext();
  scope.evaluate('setInterfaceLanguage("en")');
  const en = (expression) => scope.evaluate(expression);
  assert.equal(en("formatAnalysisScope(40, 2)"), "40 rows (2 more excluded from analysis)");
  assert.equal(en("formatAnalysisScope(42, 0)"), "All 42 rows");
  assert.equal(en("formatSuspectedTotalExcludedNote(1)"), "1 row is excluded from analysis: stats no longer include it.");
  assert.equal(en("formatReportExclusions({ suspectedTotal: { count: 1, lines: [44] }, duplicateRows: { count: 1, lines: [21] } })"), "Excluded from analysis: 1 possible total row (row 44), 1 duplicate row (row 21).");
  assert.equal(en("formatReportExclusions({ suspectedTotal: { count: 2, lines: [6, 7] }, duplicateRows: { count: 2, lines: [4, 7] }, overlap: { count: 1, lines: [7] } })"),
    "Excluded from analysis: 2 possible total rows (rows 6, 7), 2 duplicate rows (rows 4, 7), 3 rows in all (row 7 is both).");
  assert.equal(en('formatSuspectedTotalStatus([{ line: 44, label: "Total" }])'), "Row 44 “Total” looks like a total row; you can exclude it from analysis in Data quality.");
  assert.equal(en('formatFormulaError({ field: "Margin", count: 3, byError: { "#DIV/0!": 2, "#REF!": 1 }, lines: [3, 5, 9] })'), "“Margin”: 3 (#DIV/0! 2, #REF! 1), rows 3, 5, 9.");
  assert.equal(en('formatHeaderDetectionNote({ headerRowNumber: 2, skippedRows: [{ preview: "Sales 2025" }] })'), "The header is on row 2; 1 row above it was skipped: “Sales 2025”.");
  assert.equal(en('formatProblemCategoryLabel({ kind: "missing", field: "Region", count: 1 })'), "Blanks · Region (1 row)");
  assert.equal(en('formatCsvWarningMessage("TooFewFields", { line: 12, cellCount: 2, headerCount: 4 })'), "Row 12 has only 2 columns (the header has 4); the missing cells are treated as blank.");
  // v4.1.0 ⑥: one cell and many, in the words of the tools.
  assert.equal(en('formatDataReplaceSummary(1, 0, "")'), "Found 1 cell. Replacing is one step; you can undo it.");
  assert.equal(en('formatDataReplaceSummary(15, 2, "")'), "Found 15 cells (2 of them in rows excluded from analysis). Replacing is one step; you can undo it.");
  assert.equal(en('formatDataToolApply("replace", 1)'), "Replace in this cell");
  assert.equal(en('formatDataToolApply("fillDown", 1)'), "Fill this cell");
  assert.equal(en("formatDataStandardizeKept({ kept: 3, keptByAction: { keptTime: 2, keptPercent: 1 } })"), "3 cells (with a time 2, percentages 1)");
  assert.equal(en('formatVisibleText(" a" + String.fromCharCode(9) + "b ")'), "␣a[tab]b␣");
  assert.equal(en("formatDataPageInfo(1, 1, 1)"), "Page 1 of 1, 1 row");
  // Back in Chinese the same calls give the Chinese.
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(scope.evaluate("formatAnalysisScope(42, 0)"), "全部 42 行");
  assert.equal(scope.evaluate('formatVisibleText(" a" + String.fromCharCode(9) + "b ")'), "␣a[制表符]b␣");
});

test("v3.2.0 format.js: the English maybe-valid note names only the writings this column has (R11)", () => {
  const scope = createScriptContext();
  scope.evaluate('setInterfaceLanguage("en")');
  assert.equal(scope.evaluate('formatPlaceholderNotes(["N/A", "-"])'), "“-” may also be a real value (for example a yes/no answer); make sure that in this column it means there is no data. In accounting formats, “-” usually means 0.");
  assert.equal(scope.evaluate('formatPlaceholderNotes(["NA", "/"])'), "“NA”, “/” may also be real values (for example a yes/no answer, or NA for North America); make sure that in this column they mean there is no data.");
  assert.equal(scope.evaluate('formatPlaceholderNotes(["NA"])'), "“NA” may also be a real value (for example NA for North America); make sure that in this column it means there is no data.");
  assert.equal(scope.evaluate('formatPlaceholderNotes(["N/A", "NULL"])'), "");
  // Chinese keeps its one fixed sentence.
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(scope.evaluate('formatPlaceholderNotes(["NA", "/"])'), PLACEHOLDER_MAYBE_NOTE_TEXT);
});

test("v3.2.0 format.js: the per-row texts never call L() (both arguments would be built for every row)", () => {
  const scope = createScriptContext();
  for (const language of ["zh", "en"]) {
    scope.evaluate(`setInterfaceLanguage("${language}")`);
    scope.evaluate("globalThis.__lCalls = 0; globalThis.__realL ??= L; L = (...args) => { globalThis.__lCalls += 1; return globalThis.__realL(...args); }");
    scope.evaluate('formatDateStyleRowNote("ymdSlash", "excelCell"); formatLookAlikeRowNote("East ", { position: 0, reasons: ["case"] }, true, true); formatVisibleText(" x "); formatCsvWarningMessage("TooFewFields", { line: 3, cellCount: 1, headerCount: 2 }); formatCsvWarningMessage("InvalidQuotes", { line: 3 })');
    assert.equal(scope.evaluate("__lCalls"), 0, language);
    // The counter itself works.
    scope.evaluate('formatExcludedTail(2)');
    assert.equal(scope.evaluate("__lCalls"), 1, language);
    scope.evaluate("L = globalThis.__realL");
  }
});

// The steps, the same in both languages; texts after each.
async function runLanguageScenario(language) {
  const scope = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", language);
  const steps = [["import", elementTexts(scope)]];
  const step = (name, expression) => { scope.evaluate(expression); steps.push([name, elementTexts(scope)]); };
  step("blanks", "confirmAllCommonPlaceholders()");
  step("exclude", `["suspectedTotal", "duplicateRows"].forEach((kind) => handleExclusionClick({ target: { closest: () => ({ dataset: { exclusionKind: kind, exclusionOn: "true" } }) } }))`);
  step("field type", 'changeFieldType("Rep", "ignore")');
  step("standardize", "openDataStandardize()");
  step("replace", 'openDataBatch("replace", { module: "dataSection", field: "Region" }); dom.dataReplaceFind.value = "a"; dom.dataReplaceWith.value = "o"; handleDataReplaceInput()');
  step("fill", 'openDataBatch("fillDown", { module: "dataSection", field: "Region" })');
  step("standardize again", "openDataStandardize()");
  const categories = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));
  categories.forEach((category, index) => {
    put(scope.context, "__scenarioCategory", category);
    step(`problem rows ${index}`, "openProblemView(__scenarioCategory)");
  });
  step("status fold", "toggleStatusNote()");
  return { scope, steps, categories };
}

async function withRecordedAttributes(action) {
  const proto = Object.getPrototypeOf(createScriptContext().elements.get("languageSwitch") || createScriptContext().evaluate("dom.languageSwitch"));
  const original = proto.setAttribute;
  proto.setAttribute = function setAttribute(name, value) { (this.__attributes ??= {})[name] = String(value); };
  try {
    return await action();
  } finally {
    proto.setAttribute = original;
  }
}

// The Chinese of the scripts' L() / Lp() calls, in pieces of two or more Han characters, without
// the pieces the whitelisted data literals also hold (“空值” of BLANK_GROUP_KEY, say).
function doneFileChineseFragments() {
  const pieces = (file, chineseArgumentOnly) => new Set(i18nGuard.lex(repoFile(file))
    .filter((token) => (token.type === "str" || token.type === "tmpl") && (!chineseArgumentOnly || (token.lFrame && token.lFrame.arg === 0)))
    .flatMap((token) => token.value.match(/\p{Script=Han}{2,}/gu) || []));
  const done = new Set(i18nGuard.APP_SCRIPT_NAMES.flatMap((file) => [...pieces(file, true)]));
  for (const file of i18nGuard.APP_SCRIPT_NAMES) {
    // Also a piece inside one of the data literals outside L().
    const texts = i18nGuard.lex(repoFile(file)).filter((token) => (token.type === "str" || token.type === "tmpl") && !token.lFrame).map((token) => token.value);
    for (const piece of [...done]) if (texts.some((text) => text.includes(piece))) done.delete(piece);
  }
  return [...done];
}

test("v3.2.0 app.js: in English the page never shows the Chinese of the files that are done, and every element keeps the numbers of its Chinese text", async () => {
  const [zh, en] = await withRecordedAttributes(async () => [await runLanguageScenario("zh"), await runLanguageScenario("en")]);
  assert.equal(en.scope.evaluate("currentLanguage"), "en");
  assert.ok(zh.categories.length >= 8, `${zh.categories.length} problem categories`);
  assert.deepEqual(en.categories, zh.categories);
  const fragments = doneFileChineseFragments();
  assert.ok(fragments.length > 300, `${fragments.length} fragments`);
  const leaks = [];
  const numberGaps = [];
  en.steps.forEach(([name, texts], stepIndex) => {
    const zhTexts = zh.steps[stepIndex][1];
    assert.equal(zh.steps[stepIndex][0], name);
    for (const [id, text] of Object.entries(texts)) {
      const leaked = fragments.filter((fragment) => text.includes(fragment));
      if (leaked.length) leaks.push(`${name} #${id}: ${leaked.slice(0, 3).join(" / ")} in ${text.slice(0, 120)}`);
      const zhNumbers = numbersOf(zhTexts[id] || "").filter((number) => !ENGLISH_EXTRA_NUMBERS.includes(number));
      const enNumbers = numbersOf(text).filter((number) => !ENGLISH_EXTRA_NUMBERS.includes(number));
      if (zhNumbers.join(" ") !== enNumbers.join(" ")) numberGaps.push(`${name} #${id}: ${zhNumbers.join(" ")} / ${enNumbers.join(" ")}`);
    }
  });
  assert.deepEqual(leaks.slice(0, 15), [], `${leaks.length} leaks`);
  assert.deepEqual(numberGaps.slice(0, 15), [], `${numberGaps.length} elements with other numbers`);
  // The steps really ran: two kinds left out, the panel of 统一写法.
  assert.equal(en.scope.evaluate("state.excludedRows.suspectedTotal.length + state.excludedRows.duplicateRows.length"), 2);
  assert.ok(en.scope.evaluate('state.dataBatch.kind === "standardize"'));
});

test("v3.2.0 app.js: the import message is kept as figures and written in the language it is shown in", async () => {
  const scope = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "zh");
  const status = JSON.parse(scope.evaluate("JSON.stringify(state.importStatus)"));
  assert.deepEqual(Object.keys(status).sort(), ["affectedRows", "formulaErrors", "headerDetection", "sourceDisplayName", "suspectedTotals", "warningCount"]);
  assert.equal(status.warningCount, 1);
  assert.equal(status.affectedRows, 1);
  const chinese = textOf(scope, "statusPanel");
  assert.equal(chinese, "CSV 已载入，但读取时有 1 处疑问，涉及 1 行。请在“数据表”里核对这几行和列数。第 20 行「Total」疑似合计行，可以在“数据质量”里设为不计入分析。");
  assert.equal(textOf(scope, "statusNoteSummary"), "orders.csv 已载入，有 2 条说明");
  scope.evaluate('setInterfaceLanguage("en"); showImportStatus(state.importStatus)');
  assert.equal(textOf(scope, "statusPanel"), "The CSV is loaded, but there is 1 reading issue in 1 row. Check those rows and the number of columns in Table. Row 20 “Total” looks like a total row; you can exclude it from analysis in Data quality.");
  // v3.4.0: the reading warning counts as a note too: 1 + the suspected total.
  assert.equal(textOf(scope, "statusNoteSummary"), "orders.csv loaded, 2 notes");
  // Back from 换一个文件: written again, now in Chinese, byte for byte as after the import.
  scope.evaluate('setInterfaceLanguage("zh"); showUploadPage(); returnToAnalysis()');
  assert.equal(textOf(scope, "statusPanel"), chinese);
});

test("v3.2.0 app.js: one-off messages are written again in the other language, and back byte for byte", async () => {
  const scope = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "zh");
  scope.evaluate('confirmPlaceholder("Amount", "N/A")');
  scope.evaluate(`handleExclusionClick({ target: { closest: () => ({ dataset: { exclusionKind: "duplicateRows", exclusionOn: "true" } }) } })`);
  scope.evaluate('state.problemView = { category: { kind: "missing", field: "Nope" }, page: 1, list: { items: [] } }; refreshProblemView()');
  const ids = ["placeholderMessage", "duplicateExclusionMessage", "problemRowsMessage"];
  const chinese = ids.map((id) => textOf(scope, id));
  chinese.forEach((text, index) => assert.match(text, /\p{Script=Han}/u, ids[index]));
  scope.evaluate('setInterfaceLanguage("en"); rewriteOneOffMessages()');
  const english = ids.map((id) => textOf(scope, id));
  english.forEach((text, index) => assert.ok(text && !ENGLISH_BAD.test(text), `${ids[index]}: ${text}`));
  assert.equal(english[2], "This category has no problem rows any more.");
  scope.evaluate('setInterfaceLanguage("zh"); rewriteOneOffMessages()');
  assert.deepEqual(ids.map((id) => textOf(scope, id)), chinese);
  // An empty message forgets the element: nothing is written back into it.
  scope.evaluate('setProblemRowsMessage(""); rewriteOneOffMessages()');
  assert.equal(textOf(scope, "problemRowsMessage"), "");
  assert.equal(scope.evaluate("oneOffMessages.has(dom.problemRowsMessage)"), false);
});

test("v3.2.0 app.js: the rebuild message is built at the click in both languages; a later switch shows the counts of the click", async () => {
  const scope = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "zh");
  scope.evaluate('confirmPlaceholder("Amount", "N/A")');
  const chinese = textOf(scope, "placeholderMessage");
  // The short row has no Amount: one blank before. 19 rows: 16, the repeated one, the short one and the total.
  assert.match(chinese, /^已把「Amount」的 1 个「N\/A」按空值处理：空值 1 → 2，认不出 1 → 0。.*行数还是 19。/);
  // Afterwards a row is left out (the analysis has 18 rows), and only then the language switches:
  // the English still has the counts of the click.
  scope.evaluate('setRowExclusion("duplicateRows", true)');
  assert.equal(scope.evaluate("getIncludedRows().length"), 18);
  scope.evaluate('setInterfaceLanguage("en"); rewriteOneOffMessages()');
  assert.match(textOf(scope, "placeholderMessage"), /^Treated 1 “N\/A” in “Amount” as blank: blanks 1 → 2, not recognized 1 → 0\..*there are still 19 rows\./);
  scope.evaluate('setInterfaceLanguage("zh"); rewriteOneOffMessages()');
  assert.equal(textOf(scope, "placeholderMessage"), chinese);
  // The language is the one shown before the message was built.
  assert.equal(scope.evaluate("currentLanguage"), "zh");
});

test("v3.2.0 format.js English wording: values (not categories), treated as blank, counts with their unit, date formats as written", () => {
  const scope = createScriptContext();
  scope.evaluate('setInterfaceLanguage("en")');
  const en = (expression) => scope.evaluate(expression);
  assert.equal(en('formatPlaceholderCounts("-", { missing: 0, failures: 0, typeKey: "category", listed: false }, { missing: 1, failures: 0, typeKey: "category", listed: false }, true)'), "blanks 0 → 1, the value counts no longer have “-”");
  assert.equal(en('formatPlaceholderCounts("-", { missing: 1, failures: 0, typeKey: "category", listed: false }, { missing: 0, failures: 0, typeKey: "category", listed: false }, false)'), "blanks 1 → 0, the value counts have “-” again");
  assert.match(en("Lpick(LOOK_ALIKE_NOTE)"), /so value counts and duplicate IDs count them separately\..*so value counts show an extra value you cannot see\.$/);
  // No English sentence of format.js says category or categories any more, nor treated as empty.
  const english = [...repoFile("format.js").matchAll(/Lp?\(\s*(?:"[^"]*"|`[^`]*`)\s*,\s*("[^"]*"|`[^`]*`)/g)].map((match) => match[1]).join("\n");
  assert.ok(english.length > 5000);
  // (category.key and category.count are the variable, not a word.)
  assert.doesNotMatch(english, /categor(?!y\.)|treated as empty|white space/i);
  assert.match(en('formatPlaceholderConfirmMessage({ field: "Amount", key: "N/A", count: 2, before: { missing: 0, failures: 2, typeKey: "numeric", listed: false }, after: { missing: 2, failures: 0, typeKey: "numeric", listed: false }, rowCount: 42 })'), /Only these 2 cells are treated as blank;/);
  assert.match(en('formatAllPlaceholdersMessage([{ field: "Amount", key: "N/A" }], [], 42, false)'), /Only these cells are treated as blank and no rows are deleted/);
  // Every category label counts in its unit.
  assert.deepEqual(["missing", "conversion", "idDuplicate", "parseWarnings"].map((kind) => en(`formatProblemCategoryLabel({ kind: "${kind}", field: "Amount", count: 3 })`)),
    ["Blanks · Amount (3 rows)", "Numbers or dates not recognized · Amount (3 values)", "Duplicate IDs · Amount (3 duplicate values)", "Reading issues (3 issues)"]);
  assert.equal(en('formatProblemCategoryLabel({ kind: "parseWarnings", count: 1 })'), "Reading issues (1 issue)");
  assert.deepEqual(JSON.parse(en("JSON.stringify(Object.fromEntries(Object.entries(DATE_STYLE_NAMES).map(([key, pair]) => [key, pair[1]])))")), {
    excelCell: "Excel date cell", ymdDash: "text YYYY-MM-DD", ymdSlash: "text YYYY/MM/DD", ymdDot: "text YYYY.MM.DD", chinese: "text with Chinese year/month/day characters",
    dmy: "text DD/MM/YYYY", mdy: "text MM/DD/YYYY", dayMonthSame: "text with the same day and month (order unclear)", english: "text with English month names", yearOnly: "year only",
    twoDigitYear: "text with a two-digit year"
  });
  assert.equal(en("Lpick(VISIBLE_TEXT_OTHER)"), "[whitespace]");
  assert.equal(en('I18N_EN["sidebar.status"]'), "Current status");
});

test("v3.2.0 profiling.js: the type names are [中文, English] pairs (Not checked); profile.type stays the Chinese name", () => {
  const scope = createScriptContext({ language: "en" });
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(Object.fromEntries(Object.keys(FIELD_TYPE_LABELS).map((key) => [key, FIELD_TYPE_LABELS[key]])))")), {
    numeric: ["数字", "Number"], category: ["文字", "Text"], date: ["日期", "Date"], id: ["编号", "ID"], ignore: ["不检查", "Not checked"]
  });
  assert.ok(scope.evaluate("Object.isFrozen(FIELD_TYPE_LABELS)"));
  assert.deepEqual(["numeric", "category", "date", "id", "ignore"].map((key) => scope.evaluate(`fieldTypeLabel("${key}")`)), ["Number", "Text", "Date", "ID", "Not checked"]);
  // The profile is data (the v2.8.1 digest holds it): the Chinese name in both languages.
  commitRows(scope, ["Amount", "Region"], [{ Amount: "1", Region: "East" }, { Amount: "2", Region: "West" }]);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => profile.type))")), ["数字", "文字"]);
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual(["numeric", "ignore"].map((key) => scope.evaluate(`fieldTypeLabel("${key}")`)), ["数字", "不检查"]);
});

test("v3.2.0 stats.js: the group of blanks keeps its Chinese key (R3) and is shown as (Blank) in English", () => {
  for (const [language, label] of [["zh", "（空值）"], ["en", "(Blank)"]]) {
    const scope = createScriptContext({ language });
    assert.equal(scope.evaluate("BLANK_GROUP_KEY"), "（空值）");
    assert.equal(scope.evaluate("displayGroupName(BLANK_GROUP_KEY)"), label);
  }
  // A value that is written （空值） in the data is the same group in both languages (as before).
  const scope = createScriptContext({ language: "en" });
  assert.equal(scope.evaluate('displayGroupName("East")'), "East");
});

test("v3.2.0 importer.js: a formula error with no known writing is #错误 in both languages (it is the cell's text)", () => {
  for (const language of ["zh", "en"]) {
    const scope = createScriptContext({ language });
    assert.equal(scope.evaluate("FORMULA_ERROR_FALLBACK"), "#错误");
  }
});

test("v3.2.0 importer.js: reading issues are kept as code and figures and written in the language shown", async () => {
  // A short row (a row with more cells stops the import).
  const text = "a,b,c\n1,2,3\n4,5\n7,8,9\n10\n";
  const scope = await importCsvInLanguage(text, "short.csv", "zh");
  const stored = JSON.parse(scope.evaluate("JSON.stringify(state.parseWarnings)"));
  assert.ok(stored.length >= 1);
  for (const warning of stored) {
    assert.equal("message" in warning, false, JSON.stringify(warning));
    assert.deepEqual(Object.keys(warning).sort(), ["code", "params", "row", "sourceMessage"]);
  }
  assert.deepEqual(stored.map((warning) => [warning.row, warning.code, warning.params]), [
    [3, "TooFewFields", { line: 3, cellCount: 2, headerCount: 3, separator: "" }],
    [5, "TooFewFields", { line: 5, cellCount: 1, headerCount: 3, separator: "" }]
  ]);
  const chinese = JSON.parse(scope.evaluate("JSON.stringify(state.parseWarnings.map(formatParseWarning))"));
  // The text of v3.1.0, from the figures.
  assert.deepEqual(chinese, ["第 3 行只有 2 列（表头有 3 列），缺少的单元格按空值处理。", "第 5 行只有 1 列（表头有 3 列），缺少的单元格按空值处理。"]);
  scope.evaluate('setInterfaceLanguage("en")');
  const english = JSON.parse(scope.evaluate("JSON.stringify(state.parseWarnings.map(formatParseWarning))"));
  assert.deepEqual(english, ["Row 3 has only 2 columns (the header has 3); the missing cells are treated as blank.", "Row 5 has only 1 column (the header has 3); the missing cells are treated as blank."]);
  english.forEach((message, index) => {
    assert.ok(!ENGLISH_BAD.test(message), message);
    assert.deepEqual(numbersOf(message), numbersOf(chinese[index]), `${message} / ${chinese[index]}`);
  });
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.parseWarnings.map(formatParseWarning))")), chinese);
  // An old message (a string) is shown as it is.
  assert.equal(scope.evaluate('formatParseWarning({ row: 3, code: "X", message: "原样" })'), "原样");
});

test("v3.2.0 quality.js: problem-row notes in English, picked once per list (no L() call per row)", async () => {
  const zh = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "zh");
  const en = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "en");
  const categories = JSON.parse(zh.evaluate("JSON.stringify(state.problemCategories)"));
  assert.ok(categories.length >= 8);
  const notesOf = (scope) => categories.map((category) => {
    put(scope.context, "__category", category);
    return JSON.parse(scope.evaluate("JSON.stringify(listProblemRows(__category).items.map((item) => item.note))"));
  });
  const zhNotes = notesOf(zh);
  en.evaluate("globalThis.__lCalls = 0; globalThis.__realL = L; L = (...args) => { globalThis.__lCalls += 1; return globalThis.__realL(...args); }");
  const enNotes = notesOf(en);
  const lCalls = en.evaluate("__lCalls");
  en.evaluate("L = globalThis.__realL");
  // Some lists format a bound or a number (formatFieldNumber may call L once a list); never once a row.
  const rows = enNotes.flat().length;
  assert.equal(rows, 20, `${rows} rows`);
  assert.ok(lCalls < categories.length, `${lCalls} L() calls for ${rows} rows`);
  // Many rows of one kind: a list of 12 blanks, 4 values not recognized and 7 rows of one repeat group
  // makes no L() call at all.
  const many = createScriptContext({ language: "en" });
  commitRows(many, ["Amount", "Note"], Array.from({ length: 36 }, (_, index) => ({ Amount: index < 12 ? "" : index < 16 ? `x${index}` : String(index), Note: index >= 30 ? "same" : `n${index}` })).concat(Array.from({ length: 6 }, () => ({ Amount: "35", Note: "same" }))));
  many.evaluate("globalThis.__lCalls = 0; globalThis.__realL = L; L = (...args) => { globalThis.__lCalls += 1; return globalThis.__realL(...args); }");
  const manyNotes = JSON.parse(many.evaluate('JSON.stringify([listMissingRows("Amount"), listConversionFailureRows("Amount"), listDuplicateRowGroups()].map((list) => list ? list.items.map((item) => item.note) : null))'));
  const manyCalls = many.evaluate("__lCalls");
  many.evaluate("L = globalThis.__realL");
  assert.deepEqual(manyNotes.map((notes) => notes && notes.length), [12, 4, 7]);
  assert.deepEqual([manyNotes[0][0], manyNotes[1][0], manyNotes[2][0]], ["Blank", "Not recognized as a number", "Group 1 (kept)"]);
  assert.equal(manyCalls, 0);
  enNotes.forEach((notes, index) => {
    assert.equal(notes.length, zhNotes[index].length);
    notes.forEach((note, position) => {
      assert.ok(!/\p{Script=Han}/u.test(note.replace(/「[^」]*」|“[^”]*”/g, "")), note);
      assert.deepEqual(numbersOf(note), numbersOf(zhNotes[index][position]), `${note} / ${zhNotes[index][position]}`);
    });
  });
  const all = new Set(enNotes.flat());
  for (const note of ["Blank", "Group 1 (kept)", "Group 1"]) assert.ok(all.has(note), `${note} in ${[...all].slice(0, 20).join(" | ")}`);
  assert.ok([...all].some((note) => /^Above the upper bound /.test(note)), [...all].join(" | "));
});

test("v3.2.0 script.js: the self-check notice and the sample messages have English", () => {
  const source = repoFile("script.js");
  assert.match(source, /"The page was updated\. Refresh it to continue\."/);
  assert.match(source, /"Refresh"/);
  // The notice reads the mark before removing it (format.js may be the missing file).
  assert.ok(source.indexOf('hasAttribute?.("data-lang-pending")') < source.indexOf('removeAttribute("data-lang-pending")'));
});

test("v3.2.0 quality.js English wording: a writing like a blank that is not treated as blank yet, and one that is", async () => {
  const notesOf = (scope) => JSON.parse(scope.evaluate('JSON.stringify([...new Set(listPlaceholderRows("Amount", "N/A").items.map((item) => item.note))])'));
  const en = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "en");
  const zh = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "zh");
  assert.deepEqual(notesOf(en), ["Not treated as blank yet"]);
  assert.deepEqual(notesOf(zh), ["待确认"]);
  en.evaluate('confirmPlaceholder("Amount", "N/A")');
  zh.evaluate('confirmPlaceholder("Amount", "N/A")');
  assert.deepEqual(notesOf(en), ["Treated as blank"]);
  assert.deepEqual(notesOf(zh), ["已按空值处理"]);
});

// The report's text a reader sees: no style block, no tags, entities as characters.
const reportVisibleText = (html) => html.replace(/<style>[\s\S]*?<\/style>/, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

test("v3.2.0 report.js: an English report has <html lang=\"en\">, no Chinese and every number of the Chinese report", async () => {
  const zh = reportOf(await reportScenario("zh"));
  const en = reportOf(await reportScenario("en"));
  assert.match(zh.html, /^<!DOCTYPE html>\n<html lang="zh-CN">/);
  assert.match(en.html, /^<!DOCTYPE html>\n<html lang="en">/);
  const text = reportVisibleText(en.html);
  assert.ok(!ENGLISH_BAD.test(text), text.slice(Math.max(0, text.search(ENGLISH_BAD) - 40), text.search(ENGLISH_BAD) + 40));
  assert.deepEqual(numbersOf(text), numbersOf(reportVisibleText(zh.html)));
  // Every part was there: the row left out, the pending blank-like values.
  for (const heading of ["Column types", "Data quality", "Values that may mean blank", "Number columns", "Date columns"]) {
    assert.ok(text.includes(heading), heading);
  }
  assert.match(text, /Date columns\s+Column\s+Cells with a date\s+First\s+Last\s+Date\s+\d+\s+\d{4}-\d{2}-\d{2}\s+\d{4}-\d{2}-\d{2}\s/);
  assert.match(en.html, /<title>orders\.csv - Checkup report<\/title>/);
  // The version is the report's own (pinned by the version test), so a release does not touch this.
  const reportVersion = en.report.version.replace(/\./g, "\\.");
  assert.match(reportVersion, /^v\d+\\\.\d+\\\.\d+$/);
  assert.match(en.html, new RegExp(`<footer>Created by <a href="https://github\\.com/wy-data-30/sheet-checkup">Unmess</a> ${reportVersion} in your browser; no data was uploaded\\.</footer>`));
  // The type names of the snapshot are those of the export's language; in Chinese, profile.type.
  assert.deepEqual(en.report.fieldTypes.map((field) => field.appliedType), ["ID", "Text", "Number", "Date", "Text"]);
  assert.deepEqual(zh.report.fieldTypes.map((field) => [field.inferredType, field.appliedType]), JSON.parse((await reportScenario("zh")).evaluate("JSON.stringify(state.profiles.map((profile) => [profile.inferredType, profile.type]))")));
});

test("v3.2.0 report.js: the sample orders (Chinese data) give an English report with every number of the Chinese one", async () => {
  const csv = readExampleCsv("sample-orders.csv");
  const zh = reportOf(await reportScenario("zh", csv, "sample-orders.csv"));
  const en = reportOf(await reportScenario("en", csv, "sample-orders.csv"));
  assert.deepEqual(numbersOf(reportVisibleText(en.html)), numbersOf(reportVisibleText(zh.html)));
  // Only the data and the sample's own Chinese name pieces are Chinese in the English report.
  const dataPieces = new Set((csv.match(/\p{Script=Han}+/gu) || []));
  const leftover = (reportVisibleText(en.html).match(/\p{Script=Han}+/gu) || []).filter((piece) => ![...dataPieces].some((data) => data.includes(piece)));
  assert.deepEqual([...new Set(leftover)], []);
});

test("v3.2.0 report.js: English file names use the label words of the plan; the Chinese ones are as before", async () => {
  const day = 'new Date("2026-10-25T12:00:00")';
  const names = {};
  for (const language of ["zh", "en"]) {
    const scope = await reportScenario(language);
    const categories = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));
    names[language] = {
      cleaned: scope.evaluate(`buildCleanedFileName("csv", ${day})`),
      changes: scope.evaluate(`buildCleanedFileName("changes", ${day})`),
      xlsx: scope.evaluate(`buildCleanedFileName("xlsx", ${day})`),
      report: scope.evaluate(`buildReportFileName("html", ${day})`),
      problems: categories.map((category) => { put(scope.context, "__nameCategory", category); return [category.kind, scope.evaluate(`buildProblemRowsFileName(__nameCategory, ${day})`)]; })
    };
  }
  assert.deepEqual([names.en.cleaned, names.en.changes, names.en.xlsx, names.en.report],
    ["orders_cleaned_20261025.csv", "orders_changes_20261025.csv", "orders_cleaned_20261025.xlsx", "orders_checkup-report_20261025.html"]);
  // v4.1.0 ⑧: the report's name as the others'.
  assert.deepEqual([names.zh.cleaned, names.zh.changes, names.zh.xlsx, names.zh.report],
    ["orders_整理好的表_20261025.csv", "orders_改动清单_20261025.csv", "orders_整理好的表_20261025.xlsx", "orders_体检报告_20261025.html"]);
  const words = { missing: "blank", conversion: "unrecognized", outlier: "high-or-low", duplicateRows: "duplicate-rows", idDuplicate: "duplicate-ids", placeholder: "blank-like", parseWarnings: "reading-issues", suspectedTotal: "possible-totals", formulaError: "formula-errors", dateStyle: "mixed-date-formats", lookAlike: "variants" };
  names.en.problems.forEach(([kind, name], index) => {
    assert.ok(name.startsWith(`orders_problem-rows_${words[kind]}`) && name.endsWith("_20261025.csv"), name);
    // The same name with the Chinese labels in their place.
    const zhName = names.zh.problems[index][1];
    assert.equal(name.replace(`_problem-rows_${words[kind]}`, ""), zhName.replace(/_问题行_[^_]+/, ""), `${name} / ${zhName}`);
  });
  // The eleven words, each a pair with the Chinese of v3.1.0.
  const scope = createScriptContext({ language: "en" });
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(Object.fromEntries(Object.entries(PROBLEM_KIND_FILE_NAMES).map(([kind, pair]) => [kind, pair[1]])))")), words);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(Object.values(PROBLEM_KIND_FILE_NAMES).map((pair) => pair[0]))")),
    ["空值", "认不出", "偏大或偏小", "整行重复", "编号重复", "像是空值的写法", "读取有疑问", "疑似合计", "公式错误", "日期写法", "写法不一样"]);
});

test("v3.2.0 report.js: long English names keep their label words (R1)", async () => {
  const stem = "a".repeat(90);
  const scope = await reportScenario("en", englishScenarioCsv(), `${stem}.csv`);
  const category = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories.find((item) => item.kind === \"missing\"))"));
  put(scope.context, "__longCategory", category);
  const day = 'new Date("2026-10-25T12:00:00")';
  const problem = scope.evaluate(`buildProblemRowsFileName(__longCategory, ${day})`);
  const first = scope.evaluate(`${OLD_STANDARDIZED_NAME}("changes", ${day}, 1048575)`);
  assert.match(problem, new RegExp(`^a+_problem-rows_blank_${category.field}_20261025\\.csv$`));
  assert.match(first, /^a+_standardized-changes_first-1048575_20261025\.csv$/);
  for (const name of [problem, first]) assert.equal(name.replace(/_20261025\.csv$/, "").length, 80, name);
});

test("v3.2.0 report.js: the CSV columns the exports add are in the language of the export", () => {
  const scope = createScriptContext({ language: "zh" });
  const headers = (fields) => { put(scope.context, "__headerFields", fields); return JSON.parse(scope.evaluate("JSON.stringify(buildProblemRowsCsvHeaders(__headerFields))")); };
  assert.deepEqual(headers(["文件行号", "说明", "x"]), ["文件行号（2）", "说明（2）", "文件行号", "说明", "x"]);
  assert.deepEqual(headers(["File row", "x"]), ["文件行号", "说明", "File row", "x"]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(headers(["File row", "Note", "File row (2)", "x"]), ["File row (3)", "Note (2)", "File row", "Note", "File row (2)", "x"]);
  assert.deepEqual(headers(["文件行号", "x"]), ["File row", "Note", "文件行号", "x"]);
});

test("v3.2.0 report.js: the exported CSV files of an English export start with the English columns", async () => {
  const scope = await reportScenario("en");
  const downloads = captureDownloads(scope);
  scope.evaluate('openProblemView(state.problemCategories.find((item) => item.kind === "missing")); exportProblemRows(); applyDataBatch(); exportEditChanges()');
  const files = await downloads();
  assert.equal(files.length, 2);
  assert.match(files[0].text, /^File row,Note,ID,Region,Amount,Date,Rep\r\n/);
  assert.match(files[1].text, /^File row,Column,Original,Changed to,Change\r\n/);
  assert.match(files[0].fileName, /^orders_problem-rows_blank_/);
});

test("v3.2.0 report.js: an old snapshot's date trends, conclusions and custom analysis are left out (v4.2.0 ③), the rest comes out", () => {
  const scope = createScriptContext({ language: "en" });
  put(scope.context, "__oldSnapshot", {
    fileName: "old.csv",
    dateTrends: [{ summary: "日期列「日期」包含 3 个时间点。" }],
    customAnalysis: { completed: false, message: "旧版本写的句子。" },
    insights: ["旧的结论。"]
  });
  const html = scope.evaluate("buildHtmlReport(__oldSnapshot)");
  assert.ok(html.includes("old.csv"));
  for (const text of ["日期列「日期」包含 3 个时间点。", "旧的结论。", "旧版本写的句子。"]) assert.ok(!html.includes(text), text);
  assert.doesNotMatch(scope.evaluate("buildHtmlReport({})"), /[Bb]reakdown|Filters|[Tt]rend|[Cc]hart|conclusions/);
});

test("v3.2.0 report.js: the export status lines are written again in the other language, and back byte for byte", async () => {
  const scope = await reportScenario("zh");
  captureDownloads(scope);
  scope.evaluate('exportCleanedTable("csv"); openProblemView(state.problemCategories[0]); exportProblemRows(); exportHtmlReport()');
  const ids = ["cleanedExportStatus", "problemRowsExportStatus", "reportExportStatus"];
  const chinese = ids.map((id) => textOf(scope, id));
  chinese.forEach((text, index) => assert.match(text, /^已开始下载$|^已导出 /, ids[index]));
  scope.evaluate('setInterfaceLanguage("en"); rewriteOneOffMessages()');
  const english = ids.map((id) => textOf(scope, id));
  assert.match(english[0], /^The download has started\.$/);
  assert.match(english[2], /^The download has started\.$/);
  english.forEach((text, index) => assert.deepEqual(numbersOf(text), numbersOf(chinese[index]), text));
  scope.evaluate('setInterfaceLanguage("zh"); rewriteOneOffMessages()');
  assert.deepEqual(ids.map((id) => textOf(scope, id)), chinese);
});

test("v3.2.0 report.js (R10): the report's file name never had the 已载入 prefix since v3.0.0, so its fallback reads the name alone", async () => {
  assert.doesNotMatch(repoFile("report.js").replace(/\/\/.*$/gm, ""), /已载入/);
  const scope = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "zh");
  assert.equal(scope.evaluate("dom.sourceName.title"), "orders.csv");
  assert.equal(scope.evaluate("getReportSourceFileName()"), "orders.csv");
  scope.evaluate('state.sourceFileName = ""; dom.sourceName.title = "book.xlsx · Sheet1"');
  assert.equal(scope.evaluate("getReportSourceFileName()"), "book.xlsx");
  scope.evaluate('dom.sourceName.title = ""; dom.sourceName.textContent = ""');
  assert.equal(scope.evaluate("getReportSourceFileName()"), "data-report");
});

test("v3.2.0 navigation: a second row only when the links overflow, measured without that row; a language switch measures again", () => {
  const scope = createScriptContext();
  // A navigation that overflows in one row (900 > 800) and fits in its own (900 ≤ 1200).
  scope.evaluate(`globalThis.__nav = { get scrollWidth() { return 900; }, get clientWidth() { return document.body.classList.contains("nav-wrap") ? 1200 : globalThis.__navWidth; } };
    document.getElementById = ((original) => (id) => (id === "moduleNav" ? globalThis.__nav : original(id)))(document.getElementById);`);
  const wraps = (width, results) => scope.evaluate(`(() => {
    globalThis.__navWidth = ${width};
    document.body.classList.${results ? "add" : "remove"}("has-results");
    updateNavFit();
    return document.body.classList.contains("nav-wrap");
  })()`);
  assert.equal(wraps(800, true), true);
  // Measured without the class: a navigation that fits in one row loses its second row.
  assert.equal(wraps(950, true), false);
  // One pixel of rounding is allowed (scrollWidth is a whole number).
  assert.equal(wraps(899, true), false);
  assert.equal(wraps(898, true), true);
  // The upload page (no results) never wraps.
  assert.equal(wraps(800, false), false);
  // A language switch measures again: the English words overflow where the Chinese did not.
  wraps(950, true);
  scope.evaluate("globalThis.__navWidth = 800; setInterfaceLanguage(\"en\")");
  assert.equal(scope.evaluate('document.body.classList.contains("nav-wrap")'), true);
  // script.js measures on every size change of the top bar and of the window.
  const script = repoFile("script.js");
  assert.match(script, /window\.addEventListener\("resize", updateNavFit\);/);
  assert.match(script, /const navFitObserver = new ResizeObserver\(updateNavFit\);/);
  assert.match(script, /navFitObserver\.observe\(document\.querySelector\("\.app-header"\)\);/);
  // The navigation itself: a page opened narrow gets its links with the import, the top bar keeps its size.
  assert.match(script, /navFitObserver\.observe\(document\.getElementById\("moduleNav"\)\);/);
  // style.css: the second row, and the fallback scroll of .module-nav stays.
  const css = repoFile("style.css");
  assert.match(css, /body\.has-results\.nav-wrap \.header-inner \{\s*flex-wrap: wrap;/);
  // The second row's track is only as wide as its links (fix after commit 9), never wider than the row.
  assert.match(css, /body\.has-results\.nav-wrap \.module-nav \{\s*flex: 0 1 auto;\s*max-width: 100%;/);
  assert.match(css, /\.module-nav \{[^}]*overflow-x: auto;/);
});

test("v3.2.0 commit 10: the note above the results is a white bar under the heading, sentence left, button right", () => {
  const css = repoFile("style.css");
  const rule = css.match(/\n\.analysis-contains-note \{([^}]*)\}/)[1];
  for (const line of ["display: flex;", "justify-content: space-between;", "border: 1px solid var(--card-border);", "border-radius: var(--radius-card);", "background: #fff;", "font-size: 13px;", "font-weight: 400;"]) {
    assert.ok(rule.includes(line), line);
  }
  const button = css.match(/\n\.analysis-contains-note \.text-button \{([^}]*)\}/)[1];
  assert.ok(button.includes("font-size: 13px;") && button.includes("font-weight: 600;"), button);
  // The heading no longer wraps for it (the rules of v3.1.0 are gone).
  assert.doesNotMatch(css, /\.section-heading:has\(> \.analysis-contains-note/);
  // The text and the button are as before: the bar changes place and frame only.
  const scope = createScriptContext();
  commitRows(scope, ["名称", "金额"], [{ 名称: "甲", 金额: "1" }, { 名称: "乙", 金额: "2" }, { 名称: "合计", 金额: "3" }]);
  const html = scope.evaluate("dom.statisticsContainsNote.innerHTML");
  assert.match(html, /^[^<]+ <button type="button" class="text-button" data-checkup-target="suspectedTotal">去体检结果处理<\/button>$/);
});

test("v3.2.0 commit 10: the cleaned table's rows and columns", async () => {
  for (const language of ["zh", "en"]) {
    const scope = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", language);
    scope.evaluate('setRowExclusion("duplicateRows", true)');
    // v4.1.0 ⑥: 写法统一的表 and its count are gone; the cleaned table's (without the row left out) stays.
    // v4.1.0 ⑧: and its columns.
    const columns = scope.evaluate("state.fields.length");
    assert.ok(columns > 1);
    assert.equal(textOf(scope, "cleanedExportCount"), language === "zh" ? `18 行 × ${columns} 列，不计入分析 1 行` : `18 rows × ${columns} columns, 1 row excluded from analysis`);
  }
  // The old labels are gone from the page and from the English table.
  const page = indexHtmlSource();
  assert.doesNotMatch(page, /当前分析行数|原始行数 </);
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.equal("export.analysisCount" in english || "export.originalCount" in english, false);
});

// ---- v3.2.0 commit 11: switch the language in place ----
// The scenario's steps (rows left out, field draft, the panel of 统一写法,
// a problem category open), ending on a state worth keeping; what a switch must keep.
async function switchScenario(language) {
  const { scope } = await runLanguageScenario(language);
  scope.evaluate('setRowExclusion("duplicateRows", true)');
  scope.evaluate('changeFieldType("ID", "category")');
  scope.evaluate("openDataStandardize()");
  scope.evaluate('openProblemView(state.problemCategories.find((category) => category.kind === "missing") || state.problemCategories[0])');
  // v4.2.0 ③: the statistics open, the first text column's longer list too.
  openStatistics(scope);
  scope.evaluate('state.statisticsView.opened.add(getProfilesByType("category")[0].field); renderStatistics()');
  return scope;
}

// The two language switches have no text in the fake page until a switch writes it.
const withoutSwitches = (texts) => Object.fromEntries(Object.entries(texts).filter(([id]) => !["languageSwitch", "sidebarLanguageSwitch"].includes(id)));

const KEPT_STATE = `JSON.stringify({
  excluded: state.excludedRows, module: document.body.dataset.module ?? null,
  problem: state.problemView && { category: state.problemView.category, page: state.problemView.page },
  dataPage: state.dataPage, types: state.manualFieldTypes, typeNotice: state.fieldTypeNotice, batch: state.dataBatch && [state.dataBatch.kind, state.dataBatch.count, state.dataBatch.choices],
  statistics: [state.statisticsView.type, state.statisticsView.shown, [...state.statisticsView.opened]]
})`;

test("v3.2.0 commit 11: Chinese → English → Chinese gives every element of the page back byte for byte and keeps the state", async () => {
  await withRecordedAttributes(async () => {
    const scope = await switchScenario("zh");
    // v3.5.0: the scenario's rows fit one page of 50, so pages of 5 here, and the data area on page 2
    // (on page 1 a switch that goes back to page 1 would not show).
    scope.evaluate("getRowPage = (rowCount, page) => { const pageCount = Math.max(1, Math.ceil(rowCount / 5)); const wanted = Math.floor(Number(page)); const current = Number.isFinite(wanted) ? Math.min(Math.max(wanted, 1), pageCount) : 1; return { page: current, pageCount, start: (current - 1) * 5, end: current * 5 }; }");
    scope.evaluate('renderProblemView(); goToDataPage("next")');
    assert.equal(scope.evaluate("state.dataPage"), 2);
    const before = withoutSwitches(elementTexts(scope));
    const state = scope.evaluate(KEPT_STATE);
    scope.evaluate('setInterfaceLanguage("en")');
    const english = elementTexts(scope);
    assert.equal(scope.evaluate(KEPT_STATE), state, "the state after the switch to English");
    scope.evaluate('setInterfaceLanguage("zh")');
    const after = withoutSwitches(elementTexts(scope));
    const changed = Object.keys(before).filter((id) => before[id] !== after[id]).map((id) => `${id}: ${String(before[id]).slice(0, 80)} → ${String(after[id]).slice(0, 80)}`);
    assert.deepEqual(changed, []);
    assert.equal(scope.evaluate(KEPT_STATE), state);
    // The English page really was English: no element kept Chinese of the scripts.
    const fragments = doneFileChineseFragments();
    const leaks = Object.entries(english).filter(([, text]) => fragments.some((fragment) => text.includes(fragment))).map(([id, text]) => `${id}: ${text.slice(0, 100)}`);
    assert.deepEqual(leaks, []);
  });
});

test("v3.2.0 commit 11: Chinese switched to English shows what a page opened in English shows (no render function left out)", async () => {
  await withRecordedAttributes(async () => {
    const switched = await switchScenario("zh");
    switched.evaluate('setInterfaceLanguage("en")');
    const native = await switchScenario("en");
    const a = elementTexts(switched);
    const b = elementTexts(native);
    // The status bar's fold and the language announcer come from the switch itself.
    const differ = Object.keys(b).filter((id) => a[id] !== b[id]).map((id) => `${id}: ${String(a[id]).slice(0, 90)} ≠ ${String(b[id]).slice(0, 90)}`);
    assert.deepEqual(differ, []);
  });
});

test("v3.2.0 commit 11: the switch draws again without computing again: no column read, the cards drawn once", async () => {
  const scope = await switchScenario("zh");
  scope.evaluate(`globalThis.__calls = { reads: 0, cards: 0, stats: 0 };
    for (const [name, key] of [["readNumberColumn", "reads"], ["readDateColumn", "reads"], ["readIdColumn", "reads"], ["renderStatistics", "cards"], ["buildCategoryStats", "stats"], ["buildNumericStats", "stats"]]) {
      const real = globalThis[name];
      globalThis[name] = (...args) => { __calls[key] += 1; return real(...args); };
    }`);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(__calls)")), { reads: 0, cards: 1, stats: 0 });
  // The open problem rows are listed again in English, on the same page.
  assert.match(scope.evaluate("state.problemView.list.items[0].note"), /^[A-Z][a-z]/);
});

test("v3.2.0 commit 11: the problem-row viewer keeps its page; the notes are listed again in the new language", () => {
  const scope = createScriptContext();
  commitRows(scope, ["Name", "Amount"], Array.from({ length: 130 }, (_, index) => ({ Name: `n${index}`, Amount: index % 2 ? "" : String(index) })));
  scope.evaluate('openProblemView({ kind: "missing", field: "Amount" }); state.problemView.page = 2; renderProblemView()');
  const notes = () => JSON.parse(scope.evaluate("JSON.stringify([state.problemView.page, state.problemView.list.items[0].note])"));
  assert.deepEqual(notes(), [2, "空值"]);
  scope.evaluate('setInterfaceLanguage("en")');
  assert.deepEqual(notes(), [2, "Blank"]);
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual(notes(), [2, "空值"]);
});

test("v3.2.0 commit 11: the status bar, an import error and the worksheet message are written again after a switch", async () => {
  // An error of the importer (a CSV with only a header row): built in both languages.
  const scope = await importCsvInLanguage("a,b\n", "only-header.csv", "zh");
  const chinese = textOf(scope, "statusPanel");
  assert.match(chinese, /\p{Script=Han}/u);
  scope.evaluate('setInterfaceLanguage("en")');
  const english = textOf(scope, "statusPanel");
  assert.ok(english && !ENGLISH_BAD.test(english), english);
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.equal(textOf(scope, "statusPanel"), chinese);
  const done = await importCsvInLanguage(englishScenarioCsv(), "orders.csv", "en");
  // The worksheet message (a one-off message since commit 11).
  done.evaluate('showSheetSelectionError(() => L("请选择一个工作表后再继续。", "Choose a worksheet to continue."))');
  assert.equal(textOf(done, "sheetSelectionMessage"), "Choose a worksheet to continue.");
  done.evaluate('setInterfaceLanguage("zh")');
  assert.equal(textOf(done, "sheetSelectionMessage"), "请选择一个工作表后再继续。");
  // An error whose message is not ours (PapaParse, the browser) stays as it is.
  assert.equal(done.evaluate('errorMessageBuilder(new Error("plain"))'), "plain");
  assert.equal(done.evaluate('typeof errorMessageBuilder(languageError(Lp("甲", "A")))'), "function");
});

test("v3.2.0 commit 11: a switch says so in a role=status element made at the first switch, written a moment later and taken away", async () => {
  const scope = createScriptContext();
  // A page never switched has no such element (the Chinese page is as before).
  assert.equal(scope.evaluate("languageAnnouncer"), null);
  scope.evaluate("switchInterfaceLanguage()");
  const element = () => JSON.parse(scope.evaluate("JSON.stringify(languageAnnouncer && { text: languageAnnouncer.textContent, className: languageAnnouncer.className })"));
  assert.deepEqual(element(), { text: "", className: "visually-hidden" });
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(element().text, "Switched to English.");
  scope.evaluate("switchInterfaceLanguage()");
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(element().text, "界面已切换为中文。");
  assert.equal(scope.evaluate("LANGUAGE_ANNOUNCE_CLEAR_MS"), 5000);
  const app = readAppPages();
  assert.match(app, /languageAnnouncer\.setAttribute\("role", "status"\);/);
  assert.match(app, /document\.getElementById\("mainContent"\)\?\.appendChild\(languageAnnouncer\);/);
  assert.doesNotMatch(repoFile("script.js"), /languageAnnouncer/);
});

// ---- v3.2.0 commit 12: the English sample and two English fixtures ----
// examples/sample-orders-en.csv: the Chinese sample row by row in English (the same quantities,
// amounts, dates and places of the problems). The English interface's sample button loads it and
// the download link points at it; the Chinese interface is as before.
const SAMPLE_ORDERS_EN = "sample-orders-en.csv";
// Compared after dropping the CR of every CRLF, like SAMPLE_ORDERS_LF_SHA256.
const SAMPLE_ORDERS_EN_LF_SHA256 = "900a6751488c8f8f785722a34fb368f95c9704ae6b036a6b3a6905f63f859f78";
const sampleOrdersEnLfText = () => fs.readFileSync(path.join(REPO_ROOT, "examples", SAMPLE_ORDERS_EN), "utf8").replace(/\r\n/g, "\n");
const sampleOrdersEnLines = () => sampleOrdersEnLfText().slice(1, -1).split("\n");
const PILLS_ZERO_EN = ["Blanks: 0", "Duplicate rows: 0", "Numbers or dates not recognized: 0 values", "Unusually high or low values: 0 columns", "Duplicate IDs: 0 columns", "Values that may mean blank: 0 columns"];
const SAMPLE_ORDERS_EN_TYPES = ["id", "date", "category", "category", "category", "category", "numeric", "numeric", "category"];

test("v3.2.0 commit 12: the English sample holds the planned rows, title and total line; the total adds the duplicate too", () => {
  const raw = fs.readFileSync(path.join(REPO_ROOT, "examples", SAMPLE_ORDERS_EN));
  assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const text = sampleOrdersEnLfText();
  assert.equal(crypto.createHash("sha256").update(text, "utf8").digest("hex"), SAMPLE_ORDERS_EN_LF_SHA256);
  assert.equal(Buffer.byteLength(text, "utf8"), 3306);
  assert.ok(text.endsWith("\n"));
  const lines = sampleOrdersEnLines();
  assert.equal(lines.length, 44);
  // 20 characters: the status line's preview of a skipped row (SKIPPED_ROW_PREVIEW_LENGTH) shows it whole.
  assert.equal(lines[0], "H1 2025 sales orders,,,,,,,,");
  assert.equal(lines[0].replace(/,+$/, "").length, createScriptContext().evaluate("SKIPPED_ROW_PREVIEW_LENGTH"));
  assert.equal(lines[1], "Order ID,Order date,Region,Category,Product,Customer type,Quantity,Amount,Sales rep");
  assert.equal(lines[43], "Total,,,,,,800,123440,");
  assert.equal(lines[19], lines[20]);
  assert.match(lines[19], /^SO-1018,/);
  // The total is every readable quantity and amount above it, the repeated SO-1018 included and the
  // N/A left out (so both columns match; without the duplicate the amount would be 119540).
  const cells = (line) => Papa.parse(line).data[0];
  const data = lines.slice(2, 43).map(cells);
  assert.equal(data.length, 41);
  assert.equal(data.reduce((sum, row) => sum + Number(row[6]), 0), 800);
  // v3.3.0: three amounts are written "5,400 USD" (they were "$5,400.00").
  const amounts = data.map((row) => Number(row[7].replace(/[$,]| USD$/g, ""))).filter(Number.isFinite);
  assert.equal(amounts.length, 40);
  assert.equal(amounts.reduce((sum, value) => sum + value, 0), 123440);
  // The Chinese sample has the same numbers, row by row.
  const chinese = sampleOrdersLines().slice(2, 43).map(cells);
  assert.deepEqual(data.map((row) => row[6]), chinese.map((row) => row[6]));
  assert.deepEqual(data.map((row) => Number(row[7].replace(/[$,]| USD$/g, ""))), chinese.map((row) => Number(row[7].replace(/元$/, ""))));
});

test("v3.2.0 commit 12: the sample button and the download link follow the language; the Chinese ones are as before", async () => {
  const script = repoFile("script.js");
  assert.match(script, /fetch\(`examples\/\$\{sampleName\}`\)/);
  const english = await clickSampleButton(new TextDecoder("utf-8").decode(fs.readFileSync(path.join(REPO_ROOT, "examples", SAMPLE_ORDERS_EN))), "en");
  assert.deepEqual(english.fetched, ["examples/sample-orders-en.csv"]);
  assert.deepEqual(english.parsedNames, [SAMPLE_ORDERS_EN, SAMPLE_ORDERS_EN]);
  const uploaded = await importCsvInLanguage(fs.readFileSync(path.join(REPO_ROOT, "examples", SAMPLE_ORDERS_EN), "utf8"), SAMPLE_ORDERS_EN, "en");
  assert.equal(sampleOrdersSnapshot(english), sampleOrdersSnapshot(uploaded));
  const chinese = await clickSampleButton(sampleOrdersFetchedText(), "zh");
  assert.deepEqual(chinese.fetched, ["examples/sample-orders.csv"]);
  assert.deepEqual(chinese.parsedNames, [SAMPLE_ORDERS, SAMPLE_ORDERS]);
  // The loading line names the file being loaded.
  assert.match(script, /setStatus\(L\(`正在加载 \$\{sampleName\} \.\.\.`, `Loading \$\{sampleName\} \.\.\.`\)\);/);
  // The link: the Chinese page is unchanged; the English address is in the English table and is a real
  // file. (The static guard's test requires every English key to be used in index.html, so the link
  // carries upload.downloadHref; the switch below is what the key does.)
  assert.match(indexHtmlSource(),/<a href="examples\/sample-orders\.csv" download>下载示例 CSV<\/a>/);
  const table = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.equal(table["upload.downloadHref"], "examples/sample-orders-en.csv");
  assert.ok(fs.existsSync(path.join(REPO_ROOT, table["upload.downloadHref"])));
  // Switched in place: English, then Chinese again (applyStaticLanguage() over the link alone).
  const scope = createScriptContext();
  const link = i18nElement({ href: "examples/sample-orders.csv", download: "", "data-i18n": "upload.download", "data-i18n-attr": "href=upload.downloadHref" }, ["下载示例 CSV"]);
  put(scope.context, "__i18nElements", [link]);
  scope.evaluate("document.querySelectorAll = (selector) => selector === '[data-i18n], [data-i18n-attr]' ? __i18nElements : []");
  scope.evaluate('rememberStaticLanguage(); setInterfaceLanguage("en")');
  assert.deepEqual([link.getAttribute("href"), link.childNodes[0].nodeValue], ["examples/sample-orders-en.csv", "Download sample CSV"]);
  scope.evaluate('setInterfaceLanguage("zh")');
  assert.deepEqual([link.getAttribute("href"), link.childNodes[0].nodeValue], ["examples/sample-orders.csv", "下载示例 CSV"]);
});

test("v3.2.0 commit 12: the upload page's English rows are rows 10, 12, 20, 21, 29 and 44 of the English sample", () => {
  const html = indexHtmlSource();
  const start = html.indexOf('<section class="sample-preview" aria-labelledby="samplePreviewTitle">');
  assert.ok(start >= 0);
  const section = html.slice(start, html.indexOf("</section>", start));
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  // The Chinese table's cells (the page as the Chinese interface shows it), with the cells that
  // have words replaced by their English: the six translated cells and their keys, by place.
  const rows = [...section.matchAll(/<tr>(<td[\s\S]*?)<\/tr>/g)].map((match) => [...match[1].matchAll(/<td(?: class="[^"]*")?>([\s\S]*?)<\/td>/g)]
    .map((cell) => cell[1].replace(/<span class="visible-space" aria-hidden="true">␣<\/span>/g, "")));
  const translated = { "0,3": "sample.south", "1,2": "sample.otherDate", "1,3": "sample.southwest", "2,3": "sample.south", "3,3": "sample.south", "4,3": "sample.northwest", "5,1": "sample.total",
    "0,4": "sample.electronics", "1,4": "sample.electronics", "2,4": "sample.furniture", "3,4": "sample.furniture", "4,4": "sample.electronics",
    "0,5": "sample.keyboard", "1,5": "sample.headphones", "2,5": "sample.desk", "3,5": "sample.desk", "4,5": "sample.headphones" };
  Object.entries(translated).forEach(([place, key]) => {
    const [row, column] = place.split(",").map(Number);
    rows[row][column] = english[key];
  });
  const lines = sampleOrdersEnLines().map((line) => Papa.parse(line).data[0]);
  const header = lines[1];
  assert.deepEqual(rows.map((cells) => cells[0]), ["10", "12", "20", "21", "29", "44"]);
  rows.forEach((cells) => {
    const values = lines[Number(cells[0]) - 1];
    // The marked trailing space of "South " is drawn as ␣ on the page, not in the words.
    ["Order ID", "Order date", "Region", "Category", "Product", "Quantity", "Amount"].forEach((field, index) => assert.equal(cells[index + 1], values[header.indexOf(field)].trim(), `${cells[0]} ${field}`));
  });
  assert.equal(lines[9][header.indexOf("Region")], "South ");
  // Every other cell is the same in both samples (order IDs, ISO dates, amounts): no key needed.
  assert.equal(Object.keys(english).filter((key) => /^sample\.(south|otherDate|southwest|northwest|total)$/.test(key)).length, 5);
});

// The English sample without its problems, as in the v2.11.0 test: each fix takes one problem out.
// SO-1026 is 6 headphones at 260 each (1560); every other East order is Emma Chen's.
const SAMPLE_ORDERS_EN_FIXES = {
  title: (lines) => lines.slice(1),
  total: (lines) => lines.filter((line) => !line.startsWith("Total,")),
  duplicate: (lines) => lines.filter((line, index) => !(line.startsWith("SO-1018,") && line === lines[index - 1])),
  na: (lines) => lines.map((line) => (line.startsWith("SO-1026,") ? line.replace(",N/A,", ",1560,") : line)),
  dash: (lines) => lines.map((line) => (line.startsWith("SO-1014,") ? line.replace(/,\u2014$/, ",Emma Chen") : line)),
  // Thousands separators only inside a quoted cell ("5,400 USD"); 900 USD has no quotes.
  money: (lines) => lines.map((line) => line.replace(/,(?:"([\d,]+) USD"|(\d+) USD),/, (match, quoted, plain) => `,${(quoted || plain).replace(/,/g, "")},`)),
  date: (lines) => lines.map((line) => line
    .replace(/^(SO-\d+),(\d{2})\/(\d{2})\/(\d{4}),/, "$1,$4-$2-$3,")
    .replace(/^(SO-\d+),"([A-Z][a-z]{2}) (\d{1,2}), (\d{4})",/, (match, id, month, day, year) => `${id},${year}-${String(["Jan", "Feb", "Mar", "Apr", "May", "Jun"].indexOf(month) + 1).padStart(2, "0")}-${day.padStart(2, "0")},`)),
  space: (lines) => lines.map((line) => line.replace(/ +,/g, ",").replace(/^(SO-1034,[^,]*),east,/, "$1,East,").replace(/, (Emma Chen)$/, ",$1"))
};

// The total line of the "total only" case adds the rows that are left, like the sample's own total
// (the duplicate and N/A fixes change what it adds up to).
function sampleOrdersEnVariant(keep) {
  let lines = sampleOrdersEnLines();
  for (const [name, fix] of Object.entries(SAMPLE_ORDERS_EN_FIXES)) if (name !== keep) lines = fix(lines);
  if (keep === "total") {
    const data = lines.slice(1, -1).map((line) => line.split(","));
    const sum = (column) => data.reduce((total, row) => total + Number(row[column]), 0);
    lines[lines.length - 1] = `Total,,,,,,${sum(6)},${sum(7)},`;
  }
  return "\uFEFF" + lines.join("\n") + "\n";
}

test("v3.2.0 commit 12: without its problems the English sample flags nothing, and each problem alone flags only itself", async () => {
  const pills = (changes) => PILLS_ZERO_EN.map((pill) => changes[pill.split(":")[0]] ?? pill);
  const cases = {
    clean: { pills: PILLS_ZERO_EN, sections: [], note: false, cells: 0 },
    title: { pills: PILLS_ZERO_EN, sections: [], note: true, cells: 0 },
    total: { pills: pills({ Blanks: "Blanks: 6", "Unusually high or low values": "Unusually high or low values: 2 columns" }), sections: ["suspectedTotalSection"], note: true, cells: 0 },
    duplicate: { pills: pills({ "Duplicate rows": "Duplicate rows: 1", "Duplicate IDs": "Duplicate IDs: 1 column" }), sections: [], note: false, cells: 0 },
    na: { pills: pills({ "Numbers or dates not recognized": "Numbers or dates not recognized: 1 value", "Values that may mean blank": "Values that may mean blank: 1 column" }), sections: [], note: false, cells: 1 },
    dash: { pills: pills({ "Values that may mean blank": "Values that may mean blank: 1 column" }), sections: [], note: false, cells: 0 },
    // v3.3.0: 5,400 USD, 900 USD and 1,050 USD are read by unit, like 5400元 in the Chinese sample:
    // the quality page names them and the standardized table writes 5400, 900 and 1050. All seven
    // problems put in the sample are flagged.
    money: { pills: PILLS_ZERO_EN, sections: ["numberConversionSection"], note: false, cells: 3 },
    date: { pills: PILLS_ZERO_EN, sections: ["dateStyleSection"], note: false, cells: 5 },
    space: { pills: PILLS_ZERO_EN, sections: ["lookAlikeSection"], note: false, cells: 3 }
  };
  for (const [name, expected] of Object.entries(cases)) {
    const scope = await importCsvInLanguage(sampleOrdersEnVariant(name === "clean" ? null : name), SAMPLE_ORDERS_EN, "en");
    assert.deepEqual(sampleOrdersPills(scope), expected.pills, name);
    assert.deepEqual(sampleOrdersShownSections(scope), expected.sections, name);
    assert.equal(scope.elements.get("statusPanel").className.includes("has-note"), expected.note, name);
    assert.equal(scope.evaluate("state.placeholders.length"), ["na", "dash"].includes(name) ? 1 : 0, name);
    assert.equal(scope.evaluate("state.parseWarnings.length"), 0, name);
    assert.equal(scope.evaluate("state.problemCategories.length") === 0, name === "clean" || name === "title" || name === "money", name);
    assert.equal(standardizedCellCount(scope), expected.cells, name);
    assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => profile.typeKey))")), SAMPLE_ORDERS_EN_TYPES, name);
    // The total alone matches on both columns.
    if (name === "total") assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotals.map((item) => item.matches[0].fields))")), [["Quantity", "Amount"]]);
  }
  const full = sampleOrdersEnLines();
  for (const [name, fix] of Object.entries(SAMPLE_ORDERS_EN_FIXES)) assert.notDeepEqual(fix(full), full, name);
  assert.equal(sampleOrdersEnVariant(null).split("\n").length, 1 + 40 + 1);
  // Each fix takes its whole problem out: the money fix all three amounts, the date fix all five dates.
  assert.equal(SAMPLE_ORDERS_EN_FIXES.money(full).filter((line) => line.includes("$")).length, 0);
  assert.equal(SAMPLE_ORDERS_EN_FIXES.date(full).filter((line) => /^SO-\d+,(?!\d{4}-\d{2}-\d{2},)/.test(line)).length, 0);
});

test("v3.2.0 commit 12: the English sample in English: the status line, the six pills and every hint with its rows", async () => {
  const scope = await importCsvInLanguage(fs.readFileSync(path.join(REPO_ROOT, "examples", SAMPLE_ORDERS_EN), "utf8"), SAMPLE_ORDERS_EN, "en");
  assert.equal(scope.elements.get("statusPanel").className, "status-panel success has-note");
  assert.equal(scope.elements.get("statusPanel").textContent,
    "sample-orders-en.csv is loaded and the analysis is ready. The header is on row 2; 1 row above it was skipped: “H1 2025 sales orders”. Row 44 “Total” looks like a total row; you can exclude it from analysis in Data quality.");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.profiles.map((profile) => [profile.field, profile.typeKey]))")), [
    ["Order ID", "id"], ["Order date", "date"], ["Region", "category"], ["Category", "category"], ["Product", "category"],
    ["Customer type", "category"], ["Quantity", "numeric"], ["Amount", "numeric"], ["Sales rep", "category"]
  ]);
  assert.deepEqual(sampleOrdersPills(scope), ["Blanks: 6", "Duplicate rows: 1", "Numbers or dates not recognized: 1 value", "Unusually high or low values: 2 columns", "Duplicate IDs: 1 column", "Values that may mean blank: 2 columns"]);
  // v3.3.0: the amounts in USD are read by unit, like 5400元 in the Chinese sample.
  assert.deepEqual(sampleOrdersShownSections(scope), ["suspectedTotalSection", "numberConversionSection", "dateStyleSection", "lookAlikeSection"]);
  assert.equal(sampleOrdersText(scope, "numberConversionDetails"), "“Amount”: read 3 values as “USD” (5,400 USD, 900 USD, 1,050 USD)");
  assert.equal(sampleOrdersText(scope, "suspectedTotalDetails"), "Row 44 “Total”: Quantity, Amount equal the sum of rows 3\u201343 (41 rows). View Exclude from analysis");
  assert.equal(sampleOrdersText(scope, "dateStyleDetails"),
    "“Order date”: the main format is text YYYY-MM-DD: 36 (e.g. 2025-01-03); 5 other rows use other formats: text MM/DD/YYYY: 3 (e.g. 02/18/2025), text with English month names: 2 (e.g. Apr 16, 2025). Rows 12 , 19 , 25 and more View");
  assert.equal(sampleOrdersText(scope, "lookAlikeDetails"),
    "“Region”, 3 rows: leading or trailing spaces in 2 cells (e.g. “South\u2423”); 1 value is written differently: “East” 9 (most common) / “east” 1 (upper and lower case). Rows 10 , 32 , 37 View “Sales rep”, 1 row: leading or trailing spaces in 1 cell (e.g. “\u2423Emma Chen”). Row 42 View");
  assert.deepEqual(placeholderEntries(scope.evaluate), [["Amount", "N/A", "common", 1, [29]], ["Sales rep", "\u2014", "common", 1, [16]]]);
  assert.deepEqual(idDuplicates(scope.evaluate).map((item) => [item.field, item.values.map((value) => [value.value, value.count, value.rowNumbers])]), [["Order ID", [["SO-1018", 2, [20, 21]]]]]);
  const { names, mismatches } = problemRowCheck(scope);
  assert.deepEqual(mismatches, []);
  assert.deepEqual(names, [
    "missing / Order date = 1", "missing / Region = 1", "missing / Category = 1", "missing / Product = 1", "missing / Customer type = 1", "missing / Sales rep = 1",
    "conversion / Amount = 1", "dateStyle / Order date = 5", "outlier / Quantity = 1", "outlier / Amount = 1", "duplicateRows = 2", "suspectedTotal = 1",
    "idDuplicate / Order ID = 2", "lookAlike / Region = 3", "lookAlike / Sales rep = 1", "placeholder / Amount / N/A = 1", "placeholder / Sales rep / \u2014 = 1"
  ]);
  // The same rows as the Chinese sample, except the case variant "east" (row 37), which the Chinese
  // sample has not: its 地区 group is two trailing spaces only.
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(listProblemCategories().map((category) => listProblemRows(category).items.map((item) => item.line)))")), [
    [44], [44], [44], [44], [44], [44], [29], [12, 19, 25, 36, 39], [44], [44], [20, 21], [44], [20, 21], [32, 37, 10], [42], [29], [16]
  ]);
});

// en-issues.csv and en-formula-errors.xlsx (tests/fixtures/stage3/, made by gen-fixtures.cjs): what
// the English sample cannot show, against the hand-written known-issues.json.
test("v3.2.0 commit 12: en-issues.csv: types, reading issues, the kg column, the numeric-looking column, the single value and the variants", async () => {
  const scope = await importStage3Fixture("en-issues.csv");
  const expected = knownIssues["en-issues.csv"];
  const summary = importedSummary(scope.evaluate);
  assert.deepEqual(summary.fields, expected.expectedTypes.map((item) => item.field));
  assert.deepEqual(summary.types, expected.expectedTypes.map((item) => item.expected));
  assert.equal(summary.rows, expected.dataRows);
  assert.equal(summary.duplicateRows, expected.expectedTotals.duplicateRows);
  assert.equal(summary.totalMissing, expected.expectedTotals.totalMissing);
  assert.equal(scope.evaluate("state.headerDetection"), null);
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.parseWarnings.map((warning) => ({ line: warning.row, code: warning.code })))")), expected.parseWarnings);
  assert.deepEqual(constantsOf(scope), expected.constantFields);
  assert.deepEqual(lookAlikesOf(scope).map(({ field, edgeSpaceCount, invisibleOnlyCount, groupCount, rowCount, groups }) => ({
    field, edgeSpaceCount, invisibleOnlyCount, groupCount, rowCount,
    groups: groups.map(({ variants, reasons, rowCount: count }) => ({ variants: variants.map(({ text, count: n }) => [text, n]), reasons, rowCount: count }))
  })), expected.lookAlikes);
  assert.equal(scope.evaluate('getFieldProfile("Weight").numberStrategy.unit'), "kg");
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(state.numericLooking.map((item) => item.field))")), ["Floor"]);
  assert.deepEqual(sampleOrdersShownSections(scope), ["numberConversionSection", "numericLookingSection", "constantFieldSection", "lookAlikeSection"]);
  assert.deepEqual(scope.evaluate("state.dateStyles.length"), 0);
  // The fixture's whole point: every one of these is a problem-row category with the rows above.
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(listProblemCategories().map((category) => [category.kind, category.field || '', listProblemRows(category).items.map((item) => item.line)]))")), [
    ["missing", "Status", [13]], ["missing", "Note", [2, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21]],
    ["lookAlike", "Team", [4, 7]], ["lookAlike", "Note", [10]], ["parseWarnings", "", [16, 13]]
  ]);
  // v3.4.0: N4 has eight rows; the six of the main writing "Sales" are not counted or listed.
  assert.deepEqual(expected.issues.find((issue) => issue.id === "N4").fileLines.filter((line) => ![4, 7].includes(line)), [2, 6, 10, 13, 16, 19]);
  assert.equal(scope.evaluate("lookAlikeMainText(state.lookAlikes[0].groups[0])"), "Sales");
});

test("v3.2.0 commit 12: en-formula-errors.xlsx: the Margin errors and the English subtotal match known-issues.json", async () => {
  const scope = await importStage3Fixture("en-formula-errors.xlsx");
  const expected = knownIssues["en-formula-errors.xlsx"];
  assert.deepEqual(formulaErrors(scope), expected.formulaErrors);
  assert.deepEqual(suspectedTotals(scope).map((item) => ({ line: item.line, label: item.label, field: item.field, matches: item.matches })), expected.suspectedTotals);
  const summary = importedSummary(scope.evaluate);
  assert.deepEqual(summary.fields, expected.expectedTypes.map((item) => item.field));
  assert.deepEqual(summary.types, expected.expectedTypes.map((item) => item.expected));
  assert.equal(summary.rows, expected.dataRows);
  assert.equal(summary.totalMissing, expected.expectedTotals.totalMissing);
  assert.equal(scope.evaluate("state.rows.map(getSourceRowNumber).join()"), "2,3,4,5,6,7,8,9,10,11,12");
  assert.deepEqual(sampleOrdersShownSections(scope), ["suspectedTotalSection", "formulaErrorSection"]);
  // Nothing else is flagged: the only high or low value is the subtotal's Qty (no Price).
  assert.deepEqual(JSON.parse(scope.evaluate("JSON.stringify(listProblemCategories().map((category) => [category.kind, category.field || '', listProblemRows(category).items.map((item) => item.line)]))")), [
    ["missing", "Price", [12]], ["missing", "Margin", [3, 5, 7, 9, 12]], ["formulaError", "Margin", [3, 5, 7, 9]], ["outlier", "Qty", [12]], ["suspectedTotal", "", [12]]
  ]);
});

// The two fixtures are made by the generator, byte for byte, twice the same.
test("v3.2.0 commit 12: gen-fixtures.cjs writes the two English fixtures byte for byte, and the others as they are", () => {
  const out = fs.mkdtempSync(path.join(require("os").tmpdir(), "stage3-"));
  try {
    const run = require("child_process").spawnSync(process.execPath, [path.join(STAGE3_FIXTURES, "gen-fixtures.cjs"), out], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    for (const name of STAGE3_IMPORT_FILES) {
      assert.ok(fs.readFileSync(path.join(out, name)).equals(fs.readFileSync(path.join(STAGE3_FIXTURES, name))), name);
    }
    assert.ok(STAGE3_IMPORT_FILES.includes("en-issues.csv") && STAGE3_IMPORT_FILES.includes("en-formula-errors.xlsx"));
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
  // The invisible character is written as an escape in the generator (CLAUDE.md), and is in the file.
  const generator = fs.readFileSync(path.join(STAGE3_FIXTURES, "gen-fixtures.cjs"), "utf8");
  assert.doesNotMatch(generator, /\u200B/);
  assert.ok(fs.readFileSync(path.join(STAGE3_FIXTURES, "en-issues.csv"), "utf8").includes("Sales\u200B,"));
});

// ---- v3.2.0 commit 13: one name per language, no Chinese in the English interface, same numbers ----

// (1) The product name: Unmess in both languages (v4.1.1; before, one name per language), the old
// names in neither: no element, report or file name. 体检 alone stays a word of the interface.
test("v4.1.1 name: both languages show Unmess, and the old names in neither", async () => {
  const english = JSON.parse(createScriptContext().evaluate("JSON.stringify(I18N_EN)"));
  assert.equal(english["page.title"], "Unmess | Find and fix problems in CSV and Excel files");
  assert.equal(english["brand.label"], "Unmess home");
  assert.ok(!("brand.name" in english), "the name is shapes since v4.1.1, the same in both languages");
  const hits = [];
  for (const [key, value] of Object.entries(english)) {
    findOldProductWords(`I18N_EN ${key}`, value, hits);
  }
  const names = {};
  for (const language of ["zh", "en"]) {
    const own = "Unmess";
    const file = language === "zh" ? "sample-orders.csv" : "sample-orders-en.csv";
    const scope = await importCsvInLanguage(readExampleCsv(file), file, language);
    const outputs = [];
    const take = (where, text) => {
      outputs.push([where, String(text)]);
      findOldProductWords(`${language} ${where}`, text, hits);
    };
    for (const [id, text] of Object.entries(elementTexts(scope))) take(`#${id}`, text);
    const { html } = reportOf(scope);
    take("report", html);
    const fileNames = [
      scope.evaluate('buildReportFileName("html", new Date(2026, 10, 15))'),
      scope.evaluate('buildCleanedFileName("csv", new Date(2026, 10, 15))'), scope.evaluate('buildCleanedFileName("changes", new Date(2026, 10, 15))'),
      ...JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories.map((category) => buildProblemRowsFileName(category, new Date(2026, 10, 15))))"))
    ];
    // The report, the cleaned table, its change list and one per problem category (16 / 17).
    assert.equal(fileNames.length, language === "zh" ? 19 : 20, language);
    for (const name of fileNames) {
      take("file name", name);
      assert.ok(!name.includes(own), name);
    }
    names[language] = fileNames;
    // The report's title and heading say what it is, in its language; the footer names the product.
    const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
    const heading = html.match(/<h1>[^<]*<\/h1>/g);
    const footer = (html.match(/<footer>([\s\S]*?)<\/footer>/) || [])[1];
    if (language === "zh") {
      assert.equal(title, "sample-orders.csv - 体检报告");
      assert.deepEqual(heading, ["<h1>体检报告</h1>"]);
      assert.match(footer, new RegExp(`^由 <a href="${RENAME_REPO_URL}">Unmess</a> `));
    } else {
      assert.equal(title, "sample-orders-en.csv - Checkup report");
      assert.deepEqual(heading, ["<h1>Checkup report</h1>"]);
      assert.match(footer, new RegExp(`^Created by <a href="${RENAME_REPO_URL}">Unmess</a> `));
    }
    assert.ok(outputs.some(([, text]) => text.includes(own)), `${language}: the own name shows somewhere`);
  }
  assert.deepEqual(hits.slice(0, 20), [], `${hits.length} hits`);
});

// (2) No Chinese in the English interface. Every output of the main operations, in English, on the
// English sample and the two English fixtures, plus three small files built here for what the
// fixtures do not reach. The only Chinese allowed, each for its reason:
//   1. the two switches to Chinese say “中文” (lang="zh-CN"): their text, nothing else on them;
//   2. FORMULA_ERROR_FALLBACK (#错误): the text of an Excel error cell with no readable code, a value
//      of the file, shown as written in both languages (R3);
//   3. BLANK_GROUP_KEY (（空值）), the internal key of the blank group, would be allowed only where it
//      is never shown; it reaches no output at all (pinned below), so no exception is made for it.
// Any other Han character or full-width punctuation fails.
const CHINESE_OR_FULLWIDTH = /[\p{Script=Han}\u3000-\u303F\uFF00-\uFFEF]/u;
const ALL_PROBLEM_KINDS = ["missing", "formulaError", "conversion", "dateStyle", "outlier", "duplicateRows", "suspectedTotal", "idDuplicate", "lookAlike", "placeholder", "parseWarnings"];

function chineseLeftInEnglish(place, text) {
  const scope = chineseLeftInEnglish.constants;
  let rest = String(text);
  if (/^#(languageSwitch|sidebarLanguageSwitch)$/.test(place)) rest = rest.split(" ¦ ").filter((part) => part !== "中文").join(" ¦ ");
  rest = rest.split(scope.fallback).join("");
  const found = rest.match(new RegExp(CHINESE_OR_FULLWIDTH.source, "gu"));
  return found ? `${place}: ${[...new Set(found)].join("")} in …${rest.slice(Math.max(0, rest.search(CHINESE_OR_FULLWIDTH) - 40), rest.search(CHINESE_OR_FULLWIDTH) + 40)}…` : "";
}

// Runs the main operations on an English page and hands every output to take(place, text). Returns
// the problem kinds it opened, each with the operation that reached it.
function walkEnglishOutputs(scope, name, take) {
  const downloads = [];
  put(scope.context, "__downloads", downloads);
  scope.evaluate("downloadUtf8TextFile = (content, fileName) => { __downloads.push([fileName, content]); }");
  const reached = {};
  const snapshot = (operation) => {
    // v4.2.0 ③: the statistics' cards wait while their module is hidden; opened here, every step's are looked at.
    openStatistics(scope);
    for (const [id, text] of Object.entries(elementTexts(scope))) take(`#${id}`, text, `${name} ${operation}`);
  };
  const flushDownloads = (operation) => {
    for (const [fileName, content] of downloads.splice(0)) {
      take("file name", fileName, `${name} ${operation}`);
      take(`file ${fileName}`, content, `${name} ${operation}`);
    }
  };
  const problemRows = (operation) => {
    const categories = JSON.parse(scope.evaluate("JSON.stringify(state.problemCategories)"));
    categories.forEach((category) => {
      reached[category.kind] ??= `${name}: ${operation}`;
      put(scope.context, "__walkCategory", category);
      take("category label", scope.evaluate("formatProblemCategoryLabel(__walkCategory)"), `${name} ${operation}`);
      take("category aria", scope.evaluate("formatProblemViewLabel(__walkCategory)"), `${name} ${operation}`);
      take("category notes", scope.evaluate("JSON.stringify(listProblemRows(__walkCategory).items.map((item) => item.note))"), `${name} ${operation}`);
      scope.evaluate("openProblemView(__walkCategory); exportProblemRows()");
      flushDownloads(`${operation} ${category.kind}`);
      snapshot(`${operation} ${category.kind}`);
    });
  };
  const fields = (type) => JSON.parse(scope.evaluate(`JSON.stringify(getProfilesByType(${JSON.stringify(type)}).map((profile) => profile.field))`));

  snapshot("import");
  scope.evaluate("exportHtmlReport()");
  flushDownloads("report");
  snapshot("report");
  problemRows("problem rows");
  // Both kinds left out, where the file has them; the notes of the problem rows say so.
  scope.evaluate('setRowExclusion("suspectedTotal", true); setRowExclusion("duplicateRows", true)');
  snapshot("exclude");
  problemRows("problem rows after excluding");
  // Treat as blank: all, then one undone.
  scope.evaluate("confirmAllCommonPlaceholders()");
  snapshot("treat as blank");
  scope.evaluate("(() => { const entry = state.placeholders.find((item) => item.confirmed); if (entry) undoPlaceholderConfirmation(entry.field, entry.key); })()");
  snapshot("undo blank");
  problemRows("problem rows after blanks");
  // A column's type changed (a placeholder of a column not checked), then all restored.
  const draftField = JSON.parse(scope.evaluate("JSON.stringify(state.placeholders[0]?.field || state.fields[state.fields.length - 1])"));
  put(scope.context, "__walkDraft", draftField);
  scope.evaluate('openFieldTypeMenu(__walkDraft, "sidebar")');
  snapshot("the menu of the types");
  scope.evaluate('closeFieldTypeMenu(); changeFieldType(__walkDraft, "ignore")');
  snapshot("column type changed");
  problemRows("problem rows with an ignored column");
  scope.evaluate("restoreAutomaticFieldTypes()");
  snapshot("columns restored");
  // v4.1.0 ⑥: the tools of the 数据 module: a column's menu and panels, 统一写法 and its step, the files after it.
  const toolField = fields("category")[0] || JSON.parse(scope.evaluate("JSON.stringify(state.fields[0])"));
  put(scope.context, "__walkField", toolField);
  scope.evaluate('openDataBatch("replace", { module: "dataSection", field: __walkField }); dom.dataReplaceFind.value = "a"; dom.dataReplaceWith.value = "o"; dom.dataReplaceScope.value = "all"; handleDataReplaceInput()');
  snapshot("replace");
  scope.evaluate('openDataBatch("fillDown", { module: "dataSection", field: __walkField })');
  snapshot("fill");
  scope.evaluate("openDataStandardize()");
  snapshot("standardize");
  const standardized = scope.evaluate("Boolean(applyDataBatch())");
  scope.evaluate('exportCleanedTable("csv"); exportEditChanges()');
  flushDownloads("standardized");
  snapshot("standardized");
  if (standardized) scope.evaluate("undoTableStep()");
  // Every value list of the cards open.
  scope.evaluate('getProfilesByType("category").forEach((profile) => state.statisticsView.opened.add(profile.field)); state.statisticsStale = true');
  snapshot("value lists open");
  scope.evaluate("exportHtmlReport()");
  flushDownloads("report at the end");
  return reached;
}

// The three small files: what the English fixtures do not reach.
//   single-column.csv: a reading issue without a row (UndetectableDelimiter, separator “;”);
//   errors-and-dates.xlsx: an error cell with no code (FORMULA_ERROR_FALLBACK) and Excel date cells
//   mixed with text dates (the Excel date cell format of mixed date formats).
function englishExtraFiles() {
  const serial = (y, m, d) => (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
  const cells = {
    A1: { t: "s", v: "Item" }, B1: { t: "s", v: "Date" }, C1: { t: "s", v: "Value" }
  };
  const rows = [["A", serial(2025, 1, 3), 10], ["B", serial(2025, 1, 6), 12], ["C", "2025/1/9", { e: 255 }], ["D", serial(2025, 1, 14), 9], ["E", serial(2025, 1, 20), 11], ["F", "2025/1/25", 13]];
  rows.forEach(([item, date, value], index) => {
    const r = index + 2;
    cells[`A${r}`] = { t: "s", v: item };
    cells[`B${r}`] = typeof date === "number" ? { t: "n", v: date, z: "yyyy-mm-dd" } : { t: "s", v: date };
    cells[`C${r}`] = typeof value === "object" ? { t: "e", v: value.e } : { t: "n", v: value };
  });
  return {
    "single-column.csv": "Name;Team\nAnn;Sales\nBob;Support\nCy;Sales\n",
    "errors-and-dates.xlsx": buildCellSheetBuffer(cells, "A1:C7")
  };
}

test("v3.2.0 commit 13: in English, no output of any operation on any English file has Chinese, except the three allowed and named", async () => {
  const constants = createScriptContext();
  chineseLeftInEnglish.constants = { fallback: constants.evaluate("FORMULA_ERROR_FALLBACK"), blankKey: constants.evaluate("BLANK_GROUP_KEY") };
  assert.deepEqual(chineseLeftInEnglish.constants, { fallback: "#错误", blankKey: "（空值）" });
  const problems = [];
  const reached = {};
  const allowedSeen = { switches: 0, fallback: 0, blankKey: 0 };
  let outputs = 0;
  const cardCounts = {};
  const take = (where, text, operation) => {
    outputs += 1;
    const value = String(text);
    // The cards that were looked at, per step of the sample file.
    if (where === "#statisticsCards" && operation.startsWith(`${SAMPLE_ORDERS_EN} `) && /[A-Za-z]/.test(value)) {
      const step = operation.slice(SAMPLE_ORDERS_EN.length + 1);
      cardCounts[step] = (cardCounts[step] || 0) + value.split("<article ").length - 1;
    }
    if (/^#(languageSwitch|sidebarLanguageSwitch)$/.test(where) && value.split(" ¦ ").includes("中文")) allowedSeen.switches += 1;
    if (value.includes(chineseLeftInEnglish.constants.fallback)) allowedSeen.fallback += 1;
    if (value.includes(chineseLeftInEnglish.constants.blankKey)) allowedSeen.blankKey += 1;
    const left = chineseLeftInEnglish(where, value);
    if (left) problems.push(`${operation} ${left}`);
  };
  await withRecordedAttributes(async () => {
    const files = [
      [SAMPLE_ORDERS_EN, () => importCsvInLanguage(readExampleCsv(SAMPLE_ORDERS_EN), SAMPLE_ORDERS_EN, "en")],
      ["en-issues.csv", () => importStage3Fixture("en-issues.csv", "en")],
      ["en-formula-errors.xlsx", () => importStage3Fixture("en-formula-errors.xlsx", "en")],
      // Blank values among ordinary rows (not only on a total row), and a value starting with a bracket.
      ["orders.csv", () => importCsvInLanguage(englishScenarioCsv(), "orders.csv", "en")],
      ...Object.entries(englishExtraFiles()).map(([name, content]) => [name, () => (typeof content === "string" ? importCsvInLanguage(content, name, "en") : importWorkbookFile(content, name, "en"))])
    ];
    for (const [name, open] of files) {
      const scope = await open();
      assert.equal(scope.evaluate("currentLanguage"), "en", name);
      assert.ok(scope.evaluate("state.rows.length") > 0, name);
      for (const [kind, where] of Object.entries(walkEnglishOutputs(scope, name, take))) reached[kind] ??= where;
    }
  });
  assert.deepEqual(problems.slice(0, 15), [], `${problems.length} outputs with Chinese`);
  assert.ok(outputs > 5000, `${outputs} outputs`);
  // The steps that redo the analysis each had cards to look at.
  for (const step of ["exclude", "treat as blank", "undo blank", "column type changed", "columns restored"]) {
    assert.ok(cardCounts[step] > 0, `${step}: ${JSON.stringify(cardCounts)}`);
  }
  // Every kind of problem rows was opened (its label, notes, viewer and exported file looked at).
  assert.deepEqual(Object.keys(reached).sort(), [...ALL_PROBLEM_KINDS].sort());
  assert.deepEqual(reached, {
    missing: "sample-orders-en.csv: problem rows",
    conversion: "sample-orders-en.csv: problem rows",
    dateStyle: "sample-orders-en.csv: problem rows",
    outlier: "sample-orders-en.csv: problem rows",
    duplicateRows: "sample-orders-en.csv: problem rows",
    suspectedTotal: "sample-orders-en.csv: problem rows",
    idDuplicate: "sample-orders-en.csv: problem rows",
    lookAlike: "sample-orders-en.csv: problem rows",
    placeholder: "sample-orders-en.csv: problem rows",
    parseWarnings: "en-issues.csv: problem rows",
    formulaError: "en-formula-errors.xlsx: problem rows"
  });
  // The allowed ones were really met (the rules are not empty words): the switches on every page,
  // the fallback in the built workbook; the blank group's key nowhere, not even in an attribute.
  assert.ok(allowedSeen.switches > 0 && allowedSeen.fallback > 0, JSON.stringify(allowedSeen));
  assert.equal(allowedSeen.blankKey, 0);
});

// (3) Principle 1: changing the language changes words only. The same file in both languages gives
// the same state, problem rows and line numbers, the same report snapshot once its strings are
// taken out, the same numbers in every element.
const SAME_IN_BOTH_STATE = `JSON.stringify({
  rows: state.rows.length, fields: state.fields, totalMissing: state.totalMissing, duplicateRows: state.duplicateRows,
  profiles: state.profiles, qualityNumericStats: state.qualityNumericStats, numericStats: state.numericStats, categoryStats: state.categoryStats,
  idDuplicates: state.idDuplicates, placeholders: state.placeholders, numericLooking: state.numericLooking, suspectedTotals: state.suspectedTotals,
  formulaErrors: state.formulaErrors, parseWarnings: state.parseWarnings, dateStyles: state.dateStyles, constantFields: state.constantFields,
  lookAlikes: state.lookAlikes, headerDetection: state.headerDetection, statistics: listStatisticsProfiles().map((profile) => [profile.field, readStatisticsColumn(profile)]),
  problems: listProblemCategories().map((category) => [category, listProblemRows(category).items.map((item) => [item.line, item.rowIndex])]),
  batch: state.dataBatch && { panel: state.dataBatch.panel, input: state.dataBatch.input, count: state.dataBatch.count }
})`;
const withoutStrings = (value) => (typeof value === "string" ? "" : Array.isArray(value) ? value.map(withoutStrings)
  : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutStrings(item)])) : value);

test("v3.2.0 commit 13: the same file in Chinese and in English gives the same numbers, rows and report figures", async () => {
  const files = [
    ...STAGE3_IMPORT_FILES.map((name) => [name, (language) => importStage3Fixture(name, language)]),
    ...["sample-orders.csv", SAMPLE_ORDERS_EN].map((name) => [name, (language) => importCsvInLanguage(readExampleCsv(name), name, language)]),
    // Values that start with a bracket next to blanks.
    ["orders.csv", (language) => importCsvInLanguage(englishScenarioCsv(), "orders.csv", language)]
  ];
  // v3.3.0: 11 stage3 fixtures (en-subtotal.csv), two samples, one scenario.
  assert.equal(files.length, 14);
  const gaps = [];
  await withRecordedAttributes(async () => {
  for (const [name, open] of files) {
    const [zh, en] = [await open("zh"), await open("en")];
    const steps = [["import", ""], ["blanks and standardized", "confirmAllCommonPlaceholders(); openDataStandardize()"]];
    for (const [step, expression] of steps) {
      for (const scope of [zh, en]) if (expression) scope.evaluate(expression);
      if (zh.evaluate(SAME_IN_BOTH_STATE) !== en.evaluate(SAME_IN_BOTH_STATE)) {
        const a = JSON.parse(zh.evaluate(SAME_IN_BOTH_STATE));
        const b = JSON.parse(en.evaluate(SAME_IN_BOTH_STATE));
        gaps.push(`${name} ${step} state: ${Object.keys(a).filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key])).join(", ")}`);
      }
      // The report writes the time of the analysis, each import's own clock: the same moment for both.
      for (const scope of [zh, en]) scope.evaluate('state.analysisCompletedAt = new Date("2026-10-25T08:00:00.000Z")');
      const reports = [zh, en].map((scope) => reportOf(scope));
      if (JSON.stringify(withoutStrings(reports[0].report)) !== JSON.stringify(withoutStrings(reports[1].report))) gaps.push(`${name} ${step} report snapshot`);
      const reportNumbers = reports.map(({ html }) => numbersOf(html.replace(/<[^>]+>/g, " ")).filter((number) => !ENGLISH_EXTRA_NUMBERS.includes(number)).join(" "));
      if (reportNumbers[0] !== reportNumbers[1]) gaps.push(`${name} ${step} report numbers`);
      for (const scope of [zh, en]) openStatistics(scope);
      const zhTexts = elementTexts(zh);
      const enTexts = elementTexts(en);
      for (const id of Object.keys({ ...zhTexts, ...enTexts })) {
        const a = numbersOf(zhTexts[id] || "").filter((number) => !ENGLISH_EXTRA_NUMBERS.includes(number)).join(" ");
        const b = numbersOf(enTexts[id] || "").filter((number) => !ENGLISH_EXTRA_NUMBERS.includes(number)).join(" ");
        if (a !== b) gaps.push(`${name} ${step} #${id}: ${a.slice(0, 80)} / ${b.slice(0, 80)}`);
      }
    }
  }
  });
  assert.deepEqual(gaps.slice(0, 15), [], `${gaps.length} differences`);
});

// ---- v3.3.0 ⑨: the English sample in USD and an English subtotal fixture ----
test("v3.3.0 English sample: three amounts in USD, read by unit like 5400元 in the Chinese sample", async () => {
  const lines = sampleOrdersEnLines();
  assert.equal(Buffer.byteLength(`${sampleOrdersEnLfText()}`), 3306);
  for (const [id, cell] of [["SO-1005", "\"5,400 USD\""], ["SO-1019", "900 USD"], ["SO-1031", "\"1,050 USD\""]]) {
    assert.ok(lines.find((line) => line.startsWith(`${id},`)).includes(`,${cell},`), id);
  }
  assert.doesNotMatch(sampleOrdersEnLfText(), /\$\d/);
  const scope = await importCsvInLanguage(readExampleCsv(SAMPLE_ORDERS_EN), SAMPLE_ORDERS_EN, "en");
  assert.equal(scope.evaluate('getFieldProfile("Amount").typeKey'), "numeric");
  assert.equal(scope.evaluate('getFieldProfile("Amount").numberStrategy.unit'), "USD");
  assert.equal(isHidden(scope, "numberConversionSection"), false);
  assert.ok(htmlText(scope, "numberConversionDetails").includes("“Amount”: read 3 values as “USD” (5,400 USD, 900 USD, 1,050 USD)"));
  const zh = await importCsvInLanguage(readExampleCsv(SAMPLE_ORDERS_EN), SAMPLE_ORDERS_EN, "zh");
  // The page escapes the straight quotes of the Chinese sentence.
  assert.ok(htmlText(zh, "numberConversionDetails").includes("「Amount」：按&quot;USD&quot;读取了 3 个值（5,400 USD、900 USD、1,050 USD）"));
});

test("v3.3.0 fixture: en-subtotal.csv has Excel's subtotals and a grand total, and a Weekly Total column that is not one", async () => {
  const bytes = fs.readFileSync(path.join(STAGE3_FIXTURES, "en-subtotal.csv"));
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const text = bytes.toString("utf8");
  assert.equal(text.split("\r\n").length - 1, 21);
  assert.equal(text.split("\n").length - 1, 21);
  const expected = knownIssues["en-subtotal.csv"];
  for (const language of ["zh", "en"]) {
    const scope = await importStage3Fixture("en-subtotal.csv", language);
    const summary = importedSummary(scope.evaluate);
    assert.equal(summary.rows, expected.dataRows, language);
    assert.deepEqual(summary.types, expected.expectedTypes.map((item) => item.expected), language);
    const totals = JSON.parse(scope.evaluate("JSON.stringify(state.suspectedTotals.map(({ line, label, field, matches }) => ({ line, label, field, matches })))"));
    assert.deepEqual(totals, expected.suspectedTotals, language);
    // Ten labelled rows: the five totals and five "Weekly Total" reports, which mostly do not add up.
    assert.equal(scope.evaluate("state.totalLabelRows.length"), 10, language);
    assert.equal(scope.evaluate("state.suspectedTotalLabelCount"), 5, language);
    assert.doesNotMatch(htmlText(scope, "suspectedTotalDetails"), /也带这类字样|more rows? also ha/, language);
  }
});
