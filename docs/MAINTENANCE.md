# Unmess 维护指南

## 1. 新增功能的推荐步骤

1. 先确定功能读哪一层：质量检查使用 `state.rows`，普通分析使用 `getIncludedRows()`（计入分析的行；v4.2.0 起没有筛选），显示和导出使用 `getCurrentTable()`。
2. 优先把计算写成接收参数并返回结果的纯函数，再由事件处理函数更新 `state` 和 DOM。
3. 新增控件时同步修改 `index.html`、`app/state.js` 里的 `dom` 映射、`script.js` 中的事件监听和对应渲染函数。
4. 新增状态时明确其创建、重置、连续上传和字段类型修正时的生命周期。
5. 统计页新增内容时，读数放 `stats.js`，拼 HTML 放 `app/statistics-page.js` 的 `buildStatisticsCard()` 一族；图形用 HTML 和 CSS 画、对读屏隐藏、数字另有文字（v4.2.0 起没有图表库）。只在统计页看得见时画，其余时候靠 `state.statisticsStale` 标过期。
6. 新增用户内容到 `innerHTML` 或导出报告时必须经过对应转义函数。
7. 为纯逻辑和主要边界增加测试，并运行 `npm run test:regression`。Windows 工作区是 CRLF（`core.autocrlf=true`），按 `"\n}"` 切 CSS 的测试在 CRLF 下可能取到别处而通过、在 CI（Linux，LF）上失败（v3.4.0 ④ 遇到过）：改了样式或测试时，再用 `git -c core.autocrlf=false archive <提交>` 做一份副本、换上转成 LF 的改动文件跑一次（普通的 `git archive` 在这里写 CRLF，复现不了），push 后看 GitHub Actions 的结果。见 `docs/TESTING.md` 第 20 节。
8. 更新 README 或 `docs/` 中受影响的行为说明（`README.md` 是中文，`README.en.md` 是英文，一起改；细节和限制的中文写在 `docs/FEATURES.md`）。
9. 新增或修改显示给用户的文字时中英文一起写（v3.2.0）：脚本里写 `L(中文, 英文)`，常量写 `Lp(中文, 英文)`、用 `Lpick()` 读，带数量的英文用 `enCount()`；`index.html` 的中文加 `data-i18n` / `data-i18n-attr`，英文写进 `format.js` 的 `I18N_EN`。英文按 `docs/ARCHITECTURE.md`“界面语言（v3.2.0）”的术语表和句子规则写，保留中文里的每个数字。不要把会随语言变的文字存进 `state` 或拿来当键：存数据或生成函数，显示时现拼。检测规则里必须保留的中文（如合计标签、单位、空值写法清单）写进静态护栏白名单（`tests/i18n-guard.cjs` 的 `I18N_WHITELIST`，登记“文件 + 声明名 + 字面量个数”），改了个数要同步。改完在英文界面走一遍（`docs/RELEASE_CHECKLIST.md` 第 7 节），无汉字护栏会扫英文示例和英文夹具的全部输出。

### 以后写界面文字时

- **列名一律经 `fieldName(field)`**（`format.js`，v4.8.0）。`state.fields`、profile、步骤和检查结果里的 `field` 是导入时的名字，只当键用，用户可能已经改过列名。在写成文字的那一步换：句子、拼 HTML、导出的表头、文件名、`title` 和 `aria-label` 都算；函数之间传的仍是字段名，不要先换好再传。
- **行号一律经 `format.js` 的那一组函数**：一行 `formatLineName()`，行头、小按钮、CSV 的行号列 `formatLineMark()`，几行 `formatLines()`，从哪行到哪行 `formatLineSpan()`。不要自己拼“第 ${line} 行”：加的行的行号是负数，要写成“新 1”。
- 表里一共几行问 `countTableRows()`；`state.baseRows.length` 只是文件里有几行。
- 动到复制、粘贴时：剪贴板里放什么只在 `writeDataClipboard()` 一处；HTML 一律经 `escapeHtml()`；发版前请用户用真的 Excel 贴一次（v4.8.1）。
- 新加在表上按、拖的东西：先用 `isWindowMatching(TOUCH_QUERY)` 让开触屏；松开鼠标也会来一次 click，按下时已经用掉的，这次 click 不能再开菜单（`dataHeadPressTaken`，v4.9.0）。
- 盖在表上的新东西要量格子时，等 `requestAnimationFrame()` 再量，不在画表的半路上量；`::highlight()`、`*` 这类每一格都要算的样式，用一个类管住，用到时才加（v4.9.0）。
- 加了新的句子，让 `tests/easier-editing.test.cjs` 的 `scan:` 那几条走得到它。只在特定条件出现的（比如一类问题超过 8 列才有的按钮），要给它造得出这个条件的表：v4.8.0 的“再看另外 N 列”就是这样漏掉的。

### 脚本文件

浏览器逻辑按职责分在 30 个普通 `<script>` 文件里（加载顺序和各文件职责见 `docs/ARCHITECTURE.md` 的“应用脚本”表），没有打包器或模块系统，所有文件共享同一个全局作用域：

- 新代码放进职责对应的文件；小改动应遵循现有函数边界，不要仅为代码风格进行大范围搬动。
- 前面的层不用后面的层（见 `docs/ARCHITECTURE.md`“代码分层（v4.2.1）”），`tests/structure.test.cjs` 会拦新加的。
- 加载时立即执行的代码（事件绑定、全局设置等）只放在最后加载的 `script.js`，其他文件只声明函数和常量。
- 顶层名字在全部应用脚本中必须唯一：重复的 `const` / `let` 会让整个文件无法执行，重复的函数声明会静默覆盖前一个。
- 新增应用脚本时，要同时更新 `index.html`（放在 `script.js` 之前，并带 `?v=<版本>`）、`tests/core.test.cjs` 中的固定文件列表，`tests/i18n-guard.cjs` 的 `APP_SCRIPT_NAMES`、`tests/layer-guard.cjs` 的分层表，以及 `script.js` 启动自检 `ensureDomElementsPresent()` 中的代表函数列表。

## 2. 不要随便修改的核心逻辑

### 导入状态

- `beginImport()`、`activeImportId`、`activeFileReader` 和 `resetAnalysisState()` 防止连续上传时旧任务覆盖新数据。
- `commitTabularData()` 是 CSV 和 Excel 的共同提交入口，负责建立所有派生状态。它的第 9 个参数 `rowNumbers` 与 `rows` 一一对应；新增生成行对象的导入路径时要同时产出文件行号，不要往行对象里加字段（行号存在 `state.sourceRowNumbers`，经 `getSourceRowNumber()` 读取）。
- 修改这些函数必须覆盖空文件、多次上传、多工作表和运行时依赖失败。

### 原始数据与计入的行

- `state.rows` 不得因改类型、统计或“不用改”被原地修改。
- `includedRows` 只保存计入的行（不含删掉的行和留着的合计行），`exclusionSourceRows` 用于确认它属于当前这份 `state.rows`；一律经 `getIncludedRows()` 读。
- 体检、跳转条和报告的质量部分一律经 `qualityOf()` 等 getter 读；`numericStats` 和 `qualityNumericStats` 可能是同一个数组，不要原地修改。
- “不用改”（v4.3.0，`kept.js`）按一处记、连同当时的内容，只在 `buildCheckupSummary()` 里查。新增一类卡片时，要在 `readKeptContent()` 里写明这一类比什么，并让它的一起改跳过留着的地方；“留着没有”当参数传进规则层，规则层不直接用 `kept.js`。
- 凡是要说“这些数里还算着合计行”，只读 `listCountedTotalRows()`（v4.2.0），不要另写判断：统计页、数据体检和报告共用这一份名单。

### 类型和转换

- `isMissing()`、`toNumber()`、`toDate()`、`buildDateStrategy()`、`isIdFieldName()` 和 `buildColumnProfile()` 共同定义字段识别契约。
- 当前阈值是日期或数值转换成功率达到 80%；ID 识别优先于日期和数值。
- 手动类型修正不改写原值，只记录转换失败并跳过无效值。
- 调整规则前应增加中文字段、混合类型、百分比、货币、年份和歧义日期测试。
- 统一写法（v2.10.0 时叫标准化导出）的单格规则（`standardizeDateCell()`、`standardizeNumberCell()`、`standardizeTextCell()`）跟着 `toDate()`、`toPlainNumber()`、`toNumberWithStrategy()` 和三个日期匹配器走。改这些函数的任何路径时，同步看单格规则：两条语料护栏（改写后同一天、改写后读回同一个数）和数字的兜底会抓到不一致，兜底触发时那一格保持原值、记“无法安全改写”。
- v3.3.0 起三个日期匹配器的正则是模块常量（`YEAR_FIRST_DATE_PATTERN`、`DAY_OR_MONTH_FIRST_DATE_PATTERN`、`CHINESE_DATE_PATTERN`），有“每次调用不构造 RegExp”的护栏；改日期读法时改这几个常量和 `DATE_TIME_SUFFIX_PATTERN`、`EXCEL_SHORT_DATE_PATTERN`、`fullYearOf()`，`CHINESE_DATE_PATTERN` 含汉字，在 `tests/i18n-guard.cjs` 的白名单里。改英文单位表（`ENGLISH_NUMBER_UNITS`、`ENGLISH_CURRENCY_PREFIXES`）或空值写法清单（`PLACEHOLDER_VALUES`）时，契约 17 的前提护栏（清单写法在任何数字策略下都读不成数，策略列表含英文单位）要照样通过；改合计字样或“同一字样过半”时跑 `en-subtotal.csv` 和 v3.3.0 的七张普通表的测试。不含新写法的表结果是否不变，用 `docs/TESTING.md` 第 19 节的等价比较检查。

### 质量与统计

- 重复行通过完整字段顺序和值类型生成精确键。
- ID 字段重复值用 `normalizeValue()` 比较（去首尾空格、区分大小写），缺失值不参与，基于原始行，导入、改数据和改类型时重算。疑似非唯一的阈值（`ID_MOSTLY_REPEATED_*`）和列出上限（`ID_DUPLICATE_*`）是 `quality.js` 里的常量，修改时同步测试和 `docs/ARCHITECTURE.md`；“其中 N 行内容完全相同”复用 `buildExactRowKey()`，不要另写一套整行比较。
- 异常值使用 `Q1 - 1.5 * IQR` 和 `Q3 + 1.5 * IQR`。
- 标准差当前按总体标准差计算。
- 极端有限数值通过缩放求和和直方图计算避免 `Infinity`；不要退回直接 `max - min` 或无保护求和。
- 数据体检（v3.4.0，见 `docs/ARCHITECTURE.md`“体检结果（v3.4.0）”和“合并体检页（v4.4.0）”）不另写判断：`buildCheckupSummary()` 对 `listProblemCategories()` 里属于卡片的 9 类逐类取行，所以首屏的每一行都是跳转条里那一类走到的同一行。改任何一类问题的规则时，体检计数和卡片跟着变，`v3.4.0 checkup:` 几条测试的数字（示例 12、乱表 73 等）要同步核对。它只读缓存：日期写法、写法不一样、空值写法、认不出和偏大或偏小的逐行结果都在 `state.formatScans`，整行重复的分组在 `state.duplicateRowGroups`，编号重复的行在 `state.idDuplicateRowIndexes`；新的一类要读行时也放进这类按导入或按 profile 缓存的扫描里，不要在 `refreshCheckupSummary()`、卡片或其他发现里逐格扫（有调用次数护栏：体检计数不调 `forEachDateStyle()` / `buildExactRowKey()` / `totalRowLabel()`，卡片数据不调 `placeholderKey()` / `listProblemRows()`，点“不用改”时其他发现一列都不扫）。体检只存数字、行号和值，句子在显示时按语言现拼。
- v3.4.1 起体检、报告的质量部分、问题行和“导出这些行”（v4.4.0）、类型菜单里的“N 格认不出”都按计入的行；字段类型、疑似合计和整行重复的判断仍按整份文件（“找 / 算”，见 ARCHITECTURE“质量页跟随不计入分析（v3.4.1）”）。新增读质量结果的代码一律经 `qualityOf()` 等 getter，不直接读 `state.xxx`。
- 跳转条的下拉框读 `state.problemCategories`。改刷新路径时，`refreshProblemCategories()` 要排在数据都算好以后、`renderDataJump()` 之前（v4.4.0；以前由 `renderQuality()` 写入）。
- “其他发现”新增一种时，在 `app/findings.js` 里决定它展不展开（`isFindingFoldable()`），在 `format.js` 的 `CHECKUP_FINDING_GO_OF` 里写右边的字；处理好某张卡片就会没有的，要让 `isFindingOnCard()` 认得它。

### 导出安全

- CSV 导出必须保留 UTF-8 BOM、字段顺序和公式前缀中和。
- HTML 报告中的数据必须经过 `escapeHtml()`；报告里没有图片和脚本（v4.2.0）。
- 文件名清理负责移除非法字符和双向文本控制字符。

## 3. 依赖位置（vendor/ 自行托管）

浏览器运行时依赖保存在仓库的 `vendor/` 目录，由 `index.html` 顶部按以下顺序以相对路径加载，并且都在所有应用脚本之前：

| 库 | 当前版本 | 文件 | 许可证 | 用途 |
| --- | --- | --- | --- | --- |
| PapaParse | 5.4.1 | `vendor/papaparse-5.4.1.min.js` | `vendor/licenses/papaparse-LICENSE`（MIT） | CSV 解析和 CSV 生成 |
| SheetJS | 0.20.3 | `vendor/xlsx-0.20.3.full.min.js` | `vendor/licenses/sheetjs-LICENSE`（Apache-2.0） | `.xlsx` / `.xls` 读取 |

两个脚本都保留 SHA-384 `integrity`，页面不再请求第三方 CDN。仓库根目录的 `.nojekyll` 让 GitHub Pages 原样发布 `vendor/`。`tests/core.test.cjs` 会校验：没有 http(s) 外部脚本、两个 vendor 文件名与顺序、每个文件的实际 SHA-384 与 `integrity` 一致、两个许可证文件和 `.nojekyll` 存在。v4.2.0 去掉了 Chart.js（4.4.1）和它的许可证，另有测试查页面里没有它。

升级依赖时：

1. 从该库官方发布渠道下载新版本的精确文件，不使用 `latest`。
2. 替换 `vendor/` 中的旧文件，文件名使用新版本号，并同步修改 `index.html` 中的 `src`。
3. 对新文件重新计算 SHA-384 Base64，更新对应 `integrity`：

   ```bash
   node -e "console.log('sha384-'+require('crypto').createHash('sha384').update(require('fs').readFileSync(process.argv[1])).digest('base64'))" vendor/<文件名>
   ```

4. 从同一个包中取得许可证文件，替换 `vendor/licenses/` 中对应的文件并核对许可证类型。
5. 同步修改 `tests/core.test.cjs` 中的文件名，运行完整回归，并在浏览器中实际加载页面。升级 PapaParse 时，还要对照新版源码确认导入层依赖的这些行为没变（见 `docs/ARCHITECTURE.md` 的“数据行的文件行号”）：
   - `skipEmptyLines: true` 跳过的是只有一个空字符串的记录、并且在取表头之前过滤；字符串输入时 `step` 同步调用，`meta.cursor` 是这条记录结束（含换行）之后的位置（`findCsvRecordLines()`）。
   - 错误的 `row` 有两种含义：FieldMismatch（TooFewFields / TooManyFields）是 `results.data` 的下标（跳过空记录、不含表头，字符串输入一次读完、不跨块累加）；Quotes（InvalidQuotes / MissingQuotes）是解析器已读到的全部记录数（含表头和空记录）。`parseErrorLineNumber()` 和 `findCsvRecordLine()` 按这个区分。
   - `step` 回调的第二个参数有 `abort()`，调用后不再读后面的记录（`findCsvRecordLine()`、`csvHasMoreDataRecordsThan()` 靠它只读到需要的地方）。
   - `preview` 计的是解析器读到的全部记录（含空记录，表头模式下再多 1 条给表头），在过滤空记录之前截断；截断时 `meta.truncated` 为 `true`（只剩空行时也为 `true`）。空记录占满预览的补救路径依赖这两点。
   - 错误 code 的集合（MissingQuotes、InvalidQuotes、UndetectableDelimiter、TooManyFields、TooFewFields）和 `UndetectableDelimiter` 的出现条件（前 10 行平均列数不超过 1.99）；新增 code 时，`formatCsvWarningMessage()` 没有中文消息，会退回 PapaParse 的原文。
   stage3 夹具、行号和调用次数的测试要全部通过。
   升级 SheetJS 时，还要对照新版源码确认公式错误单元格依赖的这些行为没变（见 `docs/ARCHITECTURE.md` 的“公式错误单元格”）：
   - 错误单元格 `t: "e"`，`w` 是错误文字（xlsx 和 xls 都有，只有 `cellText: false` 时没有，我们不用），`v` 是代码，#SPILL! / #CALC! / #FIELD! 的 `v` 是 `undefined`。
   - `sheet_to_json({ raw: true, defval: "" })` 把错误格读成 `null`（#NULL!）或 `""`（其余）。
   - 代码表 `ci`：0 #NULL!、7 #DIV/0!、15 #VALUE!、23 #REF!、29 #NAME?、36 #NUM!、42 #N/A、43 #GETTING_DATA，255 #WTF? 是内部占位，`readExcelErrorText()` 排除它。
   `公式错误.xlsx` 和 v2.8.0 的测试要全部通过。`.ods` 在 `parseDataFile()` 上传时就被拒绝；SheetJS 读 ODS 时错误单元格整个读不出来，所以以后若要支持 ODS，公式错误列不出。
   升级 SheetJS 时，还要确认 `sheet_to_json({ raw: true })` 在 `cellDates: true` 下对带日期格式的文本格和布尔格的返回值（见 `docs/ARCHITECTURE.md` 的“日期格式下的文本和布尔单元格”）：0.20.3 把文本格读成 Invalid Date 或日期（空串和空格是 1899-12-31，文本“45418”是 2024-05-06），布尔 TRUE 读成 1900-01-01，单元格对象本身的 `t` 和 `v` 是对的；`restoreNonDateCellsUnderDateFormat()` 依赖这一点。如果新版改了这个行为，这个函数可能就不再需要，先看 v2.8.1 的测试再决定。
   升级 SheetJS 时，还要确认日期单元格（`t: "n"` 带日期格式、`t: "d"`、1900 / 1904 日期系统、只有时间的格）经 `sheet_to_json({ raw: true })` 仍返回 Date：v2.9.0 的“日期写法混用”靠这一点认出 Excel 日期单元格（`buildExcelTabularData()` 记下 `dateCells`），文本格和布尔格不能返回 Date（v2.8.1 已换回原值）。`花名册.xlsx` 的 24 个日期单元格和 v2.9.0 的 Excel 测试要全部通过。
   升级 SheetJS 时，还要确认换工作表（v3.2.1，见 `docs/ARCHITECTURE.md` 的“换工作表（v3.2.1）”）依赖的这些行为没变：`bookSheets: true` 只返回 `SheetNames`、不解析单元格；`sheets: 名字` 只解析那一张（xlsx），名字比较不分大小写；读 `.xls` 时不理会 `sheets`，仍读整个文件。v3.2.1 的“只读一张 = 整本读”等价测试和 `XLSX.read` 调用次数测试要全部通过。
6. 发布后确认线上 `vendor/` 下两个文件都返回 200。

不要只替换文件而保留旧 SRI，否则浏览器会拒绝执行脚本。

`package.json` 当前只有测试脚本，没有生产依赖或开发依赖。测试使用 Node 内置模块。

## 4. GitHub Pages 部署

项目不需要构建产物，发布目录就是仓库根目录。必须保持：

- 入口为根目录 `index.html`。
- `style.css`、30 个应用脚本、示例 CSV 和 `assets/` 使用相对路径。
- 不添加本地绝对路径、开发服务器代理或后端 API 依赖。
- `vendor/` 下两个库文件随仓库发布、线上返回 200，且 SRI 与内容一致；根目录保留 `.nojekyll`，`.gitattributes` 保持 `vendor/** -text` 和 `tests/fixtures/stage3/** -text`，避免换行转换改变文件字节。

仓库内的 `.github/workflows/ci.yml` 只运行测试，没有 Pages 部署步骤或写权限，因此不会替代 Pages 配置。当前代码适合 GitHub Pages 的“从分支部署”；实际来源分支和目录应在仓库 `Settings > Pages` 中确认。

当前演示地址是：

```text
https://wy-data-30.github.io/sheet-checkup/
```

仓库名或所有者变化时，需要同步 README 的 Live Demo、报告页脚中的仓库链接和 Pages 地址。

仓库名仍是 `sheet-checkup`，产品名是 Unmess（v4.1.1 起；之前叫表格体检 / Sheet Checkup）。产品名只在页面、报告和 README 里，改产品名不用改仓库名和地址。更早的仓库名 `smart-tabular-analyzer` 不能再新建：旧演示地址靠用户站点仓库 `wy-data-30.github.io` 里的跳转文件，同名的新仓库会把它盖掉。

### 页面图标（v4.1.1）

- 图标有两版图形：小尺寸版（16–24 px 用，顶栏的 `.brand-icon` 和 `assets/icons/favicon.svg`，9 个方块）和大尺寸版（`assets/icons/apple-touch-icon.png`，180 px，白底，图案占约 60%）。
- `favicon-32.png`（32 px）和 `apple-touch-icon.png` 是从 SVG 渲染出来的 PNG，不是手画的。仓库里只有小尺寸版的 SVG（`favicon.svg`），大尺寸版只有 PNG。改图形时先改 SVG，再重新生成 PNG。
- `favicon.svg` 的方块必须和 `index.html` 顶栏图标的方块逐个相同，`v4.1.1 icons` 测试会查；PNG 的尺寸也由它查。
- 顶栏字标（`.brand-wordmark`）是 Rubik 700 的字形轮廓（OFL），写在页面里，不加载字体文件。
- 三个图标的地址不带 `?v=`，发版时不用改。

## 5. 常见 bug 排查

### 页面空白或按钮无响应

1. 查看浏览器控制台是否有语法错误或 DOM ID 为 `null`。
2. 在 Network 面板检查 `vendor/` 下两个库文件是否为 200，以及控制台是否出现 SRI（integrity）拒绝；若本地出现 SRI 拒绝，检查文件是否被换行转换改成了 CRLF。
3. 确认 30 个应用脚本都在页面底部按顺序加载、`script.js` 在最底部最后加载，且 HTML ID 与 `app/state.js` 中的 `dom` 映射一致。页面顶部出现“页面已更新，请刷新后再使用。”时，控制台错误会列出缺失的脚本文件或 DOM 键名。
4. 逐个文件运行 `node --check`，再运行 `npm run test:regression`。`node --check a.js b.js` 只检查第一个文件，因此要用循环：

   ```bash
   for f in parsing.js header.js checks.js profiling.js format.js stats.js quality.js app/*.js edits.js kept.js rules.js webpage.js importer.js report.js script.js; do node --check "$f"; done
   ```

### CSV 乱码

1. 手动切换 UTF-8、GBK、GB18030、西欧（Windows-1252），看哪一种对。
2. 检查 `decodeCsvBuffer()` 和浏览器 `TextDecoder` 支持。
3. 自动模式在 UTF-8 严格解码失败后，由 `guessCsvEncoding()`（`header.js`，v4.5.0）按词判断：大部分是好的 UTF-8 就仍按 UTF-8，不然在 GB18030 和 Windows-1252 里选一个。规则和猜错的几种情况见 `docs/ARCHITECTURE.md` 的“CSV Encoding”和“选表头（v4.5.0）”。改规则时，`tests/header.test.cjs` 里 `v4.5.0 encoding:` 几条的例子一条都不能变。
4. 载入说明写“文件里有 N 处字读不出来”时，坏的是文件里的那几个字节，或者手动选错了编码。

### CSV 行列错位或字段丢失

检查 PapaParse 的 `errors`、`TooManyFields`、引号和表头。项目会拒绝可能丢失额外单元格的数据，不应把该错误降级为普通警告。报错和解析警告里的“第 N 行”是记事本里这条记录开始的行；“读取时有疑问”那张卡片的“去看”能逐处走到这些行；没有导入的行不在表里，只算在载入说明的总数里。分号、制表符或竖线分隔的文件被读成 1 列时，警告里会说表头里有哪种分隔符。

表头上方有标题行时：第一次解析报出表头类错误（数据列多于表头、空表头下有数据、重复表头）后，会用 `findCsvHeaderBelowTitleRows()` 自动检测表头行，并从表头行切开文本重新解析一次；检测或重试失败时出选表头的面板，写第一次的原因（v4.5.0）。规则见 `docs/ARCHITECTURE.md` 的“表头行检测”和“选表头（v4.5.0）”。

两行并成了一行：看文件里是不是 `\r\n` 和 `\n` 都有。引号外面的由 `unifyLineBreaks()`（v4.5.0）统一；引号没有配好对时它分不清里外。

### 选表头的面板读出来不对

1. 面板的预览和真的读出来都经 `planHeaderRows()`（`importer.js`），先看预览对不对：预览就不对，看 `header.js` 的 `buildHeaderNames()` 和 `findFooterStart()`；预览对、读出来不对，看 `readTableWithHeaderRows()`。
2. 先选好的那几行不对，看 `suggestHeaderRows()`；该提醒没提醒或者多提醒了，看 `findHeaderDoubt()`。改这两个函数后，全部示例和夹具仍应一份都不提醒。
3. 侧栏没有“改”：`state.keptSource` 是空的，导入的路径没有在提交前写它。

### Excel 无法导入

1. 确认扩展名与 ZIP/OLE 签名一致。
2. 检查工作表 `!ref`、行列上限和是否为空。
3. 表头默认是第一个非空行；它通不过表头校验时，会在前 10 行内自动跳过标题行、说明行和空行（见 `docs/ARCHITECTURE.md` 的“表头行检测”）。自动选的表头必须是唯一、非空的文本；识别不出时出选表头的面板（v4.5.0）。扩展名是 .xls、内容是网页的文件照旧报错，请用户另存成 .xlsx。
4. 多工作表问题重点检查 `pendingExcel`、`keptExcel`（换工作表，v3.2.1）和 `activeImportId` 是否仍有效。

### 统计和体检对不上

1. 先看有没有留着的合计行和删掉的行：范围句是否带“（另有 N 行合计不算进来）”“（删掉 N 行）”。两边都按计入的行算（v3.4.1）。
2. 新加的分析代码是否读 `getIncludedRows()`，质量结果是否经 `qualityOf()` 等 getter；不要直接读 `state.rows` 的计数，删掉的行在里面是空白替身（v4.1.0）。
3. 是否意外修改了行对象或 `state.rows` 数组。
4. 合计行原来设成不计入、现在又算进来：改数据以后它和上面的行对不上时会这样（契约 25），数据表上面、统计页和导出面板都会说；要排除就删掉那一行。
5. 改类型是否经 `changeFieldType()`，有没有走到 `rebuildAnalysisFromProfiles()`。

### 统计页空白或是旧的数

1. 统计卡片只在统计页看得见时画：检查 `showModule()` 有没有调 `drawStaleStatistics()`，打印时 `beforeprint` 有没有调 `drawStatisticsForPrint()`。
2. 新的刷新路径是否经过 `computeAnalysis()`（它换新 `state.statisticsReads`）和 `drawAnalysis()`（它调 `redrawStatistics()`）。
3. 换文件后还是旧卡片时，检查 `resetAnalysisState()` 里 `clearStatisticsCards()` 和 `createStatisticsView()`。

### 报告导出按钮不可用

`canExportReport()` 要求存在数据、字段画像和 `analysisCompletedAt`（v4.2.0 起只剩这个条件）。按钮一直是灰的，多半是某条刷新路径清了 `analysisCompletedAt` 以后中途报错，看控制台。

### 点“下载”没有文件

整理好的表写成 Excel 时让出一帧再生成：这一帧里表变了就不下载，面板里写“表刚刚改过，这次没有下载……”。三个“下载”按钮忽略双击的第二下（`event.detail > 1`）。改动清单没有改动时按钮是灰的。

### GitHub Pages 上示例数据加载失败

确认 `` fetch(`examples/${sampleName}`) ``（中文界面 `sample-orders.csv`、英文界面 `sample-orders-en.csv`）和所有静态资源仍为相对路径，并直接访问部署后的文件 URL。通过本地静态服务器测试，不要只双击 `index.html`。
