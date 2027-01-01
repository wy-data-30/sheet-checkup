# Unmess v4.9.1 架构说明

本文描述当前发布版本的实际实现，而不是未来目标架构。它面向维护者，用于理解状态、导入、分析、渲染和导出之间的关系。

带版本号的小节写的是那一版加进来时的样子。v4.2.0 去掉了筛选、图表、自定义分析、字段配置和导出五页，改了一批函数名；这些小节里出现的旧名字，见“做减法（v4.2.0）”的对照表。

v4.3.0 去掉了“按空值处理”和“不计入分析”，换成“不用改”：前面小节里写到这两样的地方，见“一套改法（v4.3.0）”的对照表。

v4.4.0 去掉了“数据质量”页和里面的问题行查看区，“体检结果”改名“数据体检”：前面小节里写到质量页、查看区、“查看”按钮和“导出这一类”的地方，见“合并体检页（v4.4.0）”的对照表。检查规则没有变，那些小节里写的规则、口径和报告照旧。

v4.4.1 把五条刷新路径合成一个“算”、一个“画”，`state` 分成四组：前面小节里写到各条路径自己怎么算、怎么画的地方，见“一个算、一个画（v4.4.1）”的对照表。结果没有变。

v4.5.0 表头读不出来时不再只报错，在页面上选哪几行是表头；不是 UTF-8 的 CSV 会分辨中文和西欧编码：前面小节里写到表头报错、“删除标题行后重新上传”和“回退到 GB18030”的地方，以“选表头（v4.5.0）”和“CSV Encoding”为准。第一行就是正常表头的文件，结果没有变。

v4.6.0 多查几种问题：号码列、币种和 % 混用、写坏的长编号、汉字中间的空格、乱码、像是填错的格、两行合计。前面小节里写到“8 类”卡片、币种混用直接相加、字段识别顺序和编号重复范围的地方，以“更多检查（v4.6.0）”为准。没碰到这些规则的表，结果没有变。

v4.7.0 能读网页和文字存成的 .xls：前面小节里写到“网页存成的 .xls 照旧报错”和“格式与扩展名不匹配”的地方，以“网页存成的 .xls（v4.7.0）”为准。真的 Excel 和 CSV，结果没有变。

v4.8.0 数据表里能选一片格、改列名、在末尾加行：前面小节里写到“一共几行就是 `baseRows.length`”“超出表格的行不贴”“字段名就是显示的列名”和行号的地方，以“编辑更顺手（v4.8.0）”为准。没用到这三样的表，结果没有变。

v4.8.1 复制以后有一圈会走的虚线，数据表里能用 Excel 的一些键：前面小节里写到“剪贴板里只有纯文字”“贴完只选中一格”“打字时方向键在字里走”的地方，以“复制和键盘（v4.8.1）”为准。检查、统计、报告和导出没有变。

v4.9.0 点行号、列名是选中整行、整列，格子上有右键菜单，还有剪切、小方块、查整张表、提示已有的写法、拖列宽：前面小节里写到“点行号、列名打开菜单”“Ctrl + F 是浏览器的查找”“几列单位一样就求和”“复制的一片里去掉的列不占位置”的地方，以“像 Excel 的鼠标和查找（v4.9.0）”为准。没有新的步骤种类；检查、统计、报告和导出没有变。

## 从这里读起

第一次看代码先读这一节，再打开里面提到的几个函数看一遍。后面的章节很长，按版本累积，用到哪一块再查哪一块。

### 一份表怎么走

1. **读进来**：`parseDataFile()`（`importer.js`）按 CSV 或 Excel 读成 `fields` 和 `rows`，交给 `commitTabularData()`（`app/refresh.js`）。原样放进 `state.baseRows`，以后谁都不改它；每一列认出是什么类型，记在 `state.profiles`。
2. **算**：`computeAnalysis(start)`（`app/refresh.js`）从头到尾算一遍：各项检查、合计行核对、计入哪些行、统计、体检。规则本身在 `parsing.js`、`profiling.js`、`stats.js`、`quality.js`。
3. **画**：`drawAnalysis()`（`app/shell.js`）按 `state` 把整页画出来：数据体检、数据表、统计。
4. **用户动了一下**，就回到第 2 步，只是起点不同：

| 用户做了什么 | 入口 | 从哪里开始算 |
| --- | --- | --- |
| 改格、删行、去掉列、撤销、重做 | `applyTableStep()` / `undoTableStep()` / `redoTableStep()`（`edits.js`） | `"table"` |
| 改一列的类型 | `changeFieldType()`（`app/field-types.js`） | `"types"` |
| 合计行点“不用改” | `keepPlaces()`（`kept.js`） | `"counted"` |
| 别的点“不用改” | `keepPlaces()` | `"kept"` |
| 切换语言 | `rerenderForLanguage()`（`app/shell.js`） | 不算，只画 |

5. **导出**：`report.js`。整理好的表读 `getCurrentTable()`，报告读 `buildReportData()` 整理好的一份快照。

### 三条最要紧的规矩

- **改数据只有一个入口**，就是上面那三个函数。别处不改 `state.rows`，也不改行对象。
- **算和画分开**。算的时候不碰页面，画的时候不重算分析。
- **前面的层不用后面的层**：规则 → 文字 → 数据 → 导入导出 → 页面 → 启动。规则要什么值，当参数传进去。

三条都有测试看着，`npm run test:regression` 会失败。

### 加一条检查要动哪几处

拿“整列只有一个值”（`buildConstantFieldSummary()`）作例子，搜它的名字和 `constantFields` 就能看到每一处：

1. **规则**：`quality.js` 写一个 `build…Summary()`，要用的行、列、profile 都从参数来。认一格、认一列的规则（像不像号码、是不是乱码）放 `checks.js`，它在 `profiling.js` 前面加载，识别类型时也能用；理由用代号，不写句子。
2. **存在哪**：`app/state.js` 的 `createResultState()` 加一个字段。换文件时跟着整组清空，不用另写。
3. **什么时候算**：`app/refresh.js`。看类型的放进 `refreshQualityResults()`（里面有先后，见“更多检查（v4.6.0）”），看写法的放进 `refreshFormatConsistency()`，逐行扫描、和类型无关的放进 `refreshRowScans()`。
4. **留着合计行、删了行以后的数**：`quality.js` 的 `buildQualityLayer()` 也要给一份；读的时候一律用 `qualityOf("名字")`。
5. **在页面上哪里出现**：
   - 只提示的，放进“其他发现”：`app/checkup.js` 的 `buildCheckupOtherData()`。
   - 算“需要处理”的，做成卡片：`quality.js` 的 `CHECKUP_KINDS` 和 `buildCheckupSummary()`，`app/checkup.js` 的卡片，`style.css` 的颜色和表格底色，能一格一格点“不用改”的再加进 `kept.js` 的 `KEPT_CELL_KINDS`。能逐处跳转的，还要 `listProblemCategories()` 和 `listProblemRows()`，和导出文件名里的叫法。
6. **文字和报告**：句子放 `format.js`，中文、英文一起写；`report.js` 的 `buildReportData()` 和质量部分各加一段。
7. **测试**：走“导入 → 操作 → 看结果”；先拿正常的表试，看会不会误报。

忘了第 3 步的某条路径不会再发生：只有一处算。漏了别的，`tests/refresh.test.cjs` 会抓到一部分，剩下的靠第 7 步。

## 架构概览

Unmess 是一个无后端、无数据库、无构建步骤的静态浏览器应用：

- `index.html` 定义页面结构，并从仓库内的 `vendor/` 目录加载 PapaParse 和 SheetJS。
- `style.css` 提供桌面端与移动端样式。
- 浏览器端逻辑按职责分在 30 个普通 `<script>` 文件里（经典脚本，共享同一个全局作用域，没有打包器或模块系统），加载顺序和职责见下方“应用脚本”表。
- 启动自检：`script.js` 一开始就调用 `ensureDomElementsPresent()`。它先用 `typeof` 检查 `script.js` 以外的 29 个应用脚本各一个代表函数（如 `toNumber`、`commitTabularData`、`applyTableStep`），缺失说明缓存里的旧 `index.html` 只加载了 `script.js`，或某个文件没有加载成功；脚本齐全时再检查 `dom` 映射中的元素是否都存在，缺失说明缓存里的旧 `index.html` 缺少新元素。任一项缺失，就在页面顶部插入内联样式的“页面已更新，请刷新后再使用。”提示条和“刷新页面”按钮，并抛出列出缺失文件或键名的错误，阻止 `script.js` 后续代码执行，因此不会绑定任何业务事件；全部齐全时什么都不做。`index.html` 引用 `style.css?v=<版本>`，全部 30 个应用脚本也都带 `?v=<版本>`，发版时随版本号一起更新，以减少新旧文件混用。
- CSV、Excel、检查、修改、统计和报告生成均在浏览器本地完成。
- 当前导入上限由 `IMPORT_LIMITS` 统一控制：25 MB、100,000 行数据、200 列。

### 应用脚本

应用脚本按以下顺序加载，都在两个 `vendor/` 脚本之后；各文件第一行的注释写着同样的职责：

| 顺序 | 文件 | 职责 |
| --- | --- | --- |
| 1 | `parsing.js` | 单元格值的缺失判断与解析：像是空值的写法清单，合计 / 小计行的标签，日期的写法，首尾空格和“同一个值，写法不一样”，把原始文本安全地转换为数值（可按字段的数字策略读取单位、万/亿和全角数字）和日历日期（按书写的日历日，不受时区影响），以及统一写法时单个单元格的标准写法。 |
| 2 | `header.js` | 表头的规则（v4.5.0）：打不开或像是读错了的表，建议哪几行是表头（`suggestHeaderRows()`），几行表头合成列名（`buildHeaderNames()`），表尾的说明行（`findFooterStart()`），第 1 行像不像数据（`findHeaderDoubt()`），不是正规 UTF-8 的 CSV 按什么编码读（`guessCsvEncoding()`）。只算，不读 `state`；没有名字的列怎么叫由参数传进去。 |
| 3 | `checks.js` | 更多检查的规则（v4.6.0）：列名和内容都像号码的列（`readCodeColumn()`），写坏的长编号（`findCutNumbers()`），乱码和它原来的字（`findGarbled()`），像是填错的格（`findMistyped()`），重复出现、数字又对不上的合计行算不算（`isBlankTotalRow()`）。只算，不读 `state`，理由用代号传出去。 |
| 4 | `profiling.js` | 字段识别：根据取值判断字段类型（编号 / 日期 / 数字 / 文字），生成字段 profile，并提供按字段读取 profile 的工具。 |
| 5 | `format.js` | 显示格式化：数值、整数、百分比和字段格式的展示文本，带单位的字段标签，表头位置说明，编号重复的行号列表和说明文字，像是空值的写法、按单位读取的数字、像是数字的文本列、疑似合计 / 小计行、公式错误单元格、日期写法、整列只有一个值和“同一个值，写法不一样”的说明文字，CSV 读取时有疑问的中文消息，问题行的按钮、类别和摘要文字，数据区各面板、统计卡片和导出面板的文字，以及 HTML 转义。 |
| 6 | `stats.js` | 统计计算：描述统计、IQR 异常值、文字列每种有几个，以及统计页每种卡片的数（v4.2.0）：数字列的分布和去掉合计行以后的合计、日期列的起止和每月行数、编号列的重复。 |
| 7 | `quality.js` | 数据质量：类型转换失败计数与样例、精确重复行判断和多出来的行（`findRepeatedRowIndexes()`）、编号重复、像是空值的写法、按单位读取的数字、像是数字的文本列、疑似合计 / 小计行、公式错误单元格、日期写法混用、整列只有一个值、“同一个值，写法不一样”的汇总、体检的计数（`buildCheckupSummary()`），范围图的位置（`readOutlierRange()`，v4.4.0），以及每类问题背后的行（`listProblemRows()`）。 |
| 8 | `app/state.js` | 应用状态：`state`（全部字段，分四组，v4.4.1）、`dom`（页面元素）和换文件时的清空 `resetAnalysisState()`。新字段放进四组之一，换文件时跟着清空。 |
| 9 | `app/shell.js` | 外壳：换文件前的提醒、拖文件、界面语言、侧栏、换工作表的列表；唯一的“画” `drawAnalysis()`（v4.4.1）。 |
| 10 | `app/header-picker.js` | 选表头的面板（v4.5.0）：表头读不出来的文件或工作表，在这里选哪几行是表头；选好后走 `importWithHeaderRows()`（`importer.js`）重新导入。 |
| 11 | `app/checkup.js` | 数据体检页：大数字和比例条、卡片、其他发现的数、查过的项目、已处理、提示条。 |
| 12 | `app/findings.js` | 数据体检页的其他发现：每条一行，能展开的在原地展开成横条、范围图或列表。 |
| 13 | `app/data-table.js` | 数据表：表格和分页、只看有问题的行、选格、改格、复制粘贴。 |
| 14 | `app/data-range.js` | 数据表：选一片格（v4.8.0）：拖动、Shift + 点、Shift + 方向键，填同一个值、复制、清空，盖在表上的框和表下面的那一行；复制以后的虚线框、放上剪贴板的内容、Ctrl + 方向键这些键、Ctrl + D、求和（v4.8.1）；格子上的右键菜单、剪切、往下填的小方块（v4.9.0）。 |
| 15 | `app/data-batch.js` | 数据表：一起改、查找替换、统一写法、填充的面板。 |
| 16 | `app/data-changes.js` | 数据表：撤销和重做、改动列表、行菜单、列菜单。 |
| 17 | `app/data-heads.js` | 数据表（v4.9.0）：点行号、列名选整行整列，指针在行号、列名的哪一块，表下面的“删除这 N 行”“去掉这一列”，拖列宽。 |
| 18 | `app/data-find.js` | 数据表（v4.9.0）：Ctrl + F 的查找条，打字时提示这一列已有的写法。 |
| 19 | `app/data-jump.js` | 数据表：逐处跳转条、等待重新体检的提示、表格高度、怎么操作。 |
| 20 | `app/field-types.js` | 改类型：`changeFieldType()` 和类型菜单（侧栏、列名菜单、统计卡片共用）。 |
| 21 | `app/refresh.js` | 唯一的“算” `computeAnalysis()`（v4.4.1），和从它开始的几条路径：导入提交 `commitTabularData()`、改类型后的重建、点“不用改”和“重新提醒”以后的 `refreshAfterKeeping()`；计入的行 `getIncludedRows()`。改数据那条在 `edits.js`。 |
| 22 | `app/statistics-page.js` | 统计页：一列一张卡片，拼 HTML；读数在 `stats.js`。 |
| 23 | `app/status.js` | 一次性的提示和状态栏。 |
| 24 | `edits.js` | 改数据（v4.0.0）：导入的原样 `state.baseRows` 和改过的表 `state.rows`、一步改动、撤销 / 重做（唯一的入口 `applyTableStep()` / `undoTableStep()` / `redoTableStep()`）、第 6 条刷新路径 `recheckEditedTable()`、大表攒着改、唯一的读入口 `getCurrentTable()`、去掉的列、内容指纹。见“改数据（v4.0.0）”。 |
| 25 | `kept.js` | 不用改（v4.3.0）：用户点过“不用改”的地方 `state.keptPlaces`（哪一类、哪一处、当时的内容）和留着的合计行 `state.keptTotals`，体检计数时查它，`keepPlaces()` / `remindPlaces()` 记下和收回。只读 `state.rows`，不改任何格。见“一套改法（v4.3.0）”。 |
| 26 | `rules.js` | 批量处理（v4.1.0）：规则（纯 JSON）的校验和重算 `computeRuleStep()`、一起改 / 查找替换 / 统一写法 / 填充面板的数据、自洽检查、一步大小的判断、剪贴板的读写。只算，不改 `state`。见“批量处理（v4.1.0）”。 |
| 27 | `webpage.js` | 网页存成的 Excel（v4.7.0）：按内容认出文件其实是什么（`sniffExcelFile()`），网页按什么编码读（`decodeWebPage()`），读出里面的每一张表、把分了页的接回一张（`readWebPage()`）。内容只当文字；只读，不碰 `state`、页面和 SheetJS。见“网页存成的 .xls（v4.7.0）”。 |
| 28 | `importer.js` | 文件导入：CSV / Excel 的读取、编码识别、解析、表头保护、导入上限校验和导入并发保护，还原 Excel 日期格式下的文本和布尔单元格，读出 Excel 的公式错误单元格，记下日期单元格，最后交给 commitTabularData() 提交。 |
| 29 | `report.js` | 报告与导出：报告快照、HTML 报告生成、处理后 CSV 导出、问题行 CSV 导出、整理好的表（CSV / xlsx）和改动清单（v4.0.0）、顶栏的导出面板（v4.2.0）、导出门禁、文件名和下载。 |
| 30 | `script.js` | 启动入口（最后加载）：启动自检、页面导航和全部事件绑定。所有加载时立即执行的代码都只放在这里。 |

- 所有加载时立即执行的代码（启动自检、导航设置和全部事件绑定）只放在最后的 `script.js`。唯一的例外是 v3.2.0 `index.html` `<head>` 里定语言的内联脚本，边界见“界面语言（v3.2.0）”。其余 29 个文件只声明函数和常量，加载时唯一的 DOM 操作是 `app/state.js` 构造 `dom` 映射时调用 `getElementById()`。
- `parsing.js`、`header.js`、`checks.js`、`profiling.js`、`format.js`、`stats.js`、`quality.js` 是纯逻辑层，不直接访问 DOM 或第三方全局对象；但其中部分函数会在调用时读取 `state`（例如经由 `getFieldProfile()`）和 `getIncludedRows()`（定义在 `app/refresh.js`），所以还不是纯函数，见“代码分层（v4.2.1）”。
- 经典脚本共享全局作用域：重复的顶层 `const` / `let` 会让后加载的整个文件无法执行，重复的函数声明会静默覆盖前一个。`tests/core.test.cjs` 会检查全部应用脚本的顶层名字不重复。

| 外部依赖 | 当前职责 | 代码访问方式 |
| --- | --- | --- |
| PapaParse | CSV 解析和 CSV 导出序列化 | `window.Papa` / `Papa` |
| SheetJS | `.xlsx` / `.xls` 工作簿解析 | `window.XLSX` / `XLSX` |

## 文件结构

```text
.
├── index.html                  # 页面结构、控件和 vendor/ 依赖引用
├── style.css                   # 页面样式与响应式规则
├── parsing.js                  # 缺失判断与像是空值的写法清单，数值和日期解析，日期写法和写法细节的 key，单元格的标准化写法
├── header.js                   # 表头的规则（v4.5.0）：建议表头、列名、表尾说明、第 1 行像不像数据、编码猜测
├── checks.js                   # 更多检查的规则（v4.6.0）：号码列、写坏的长编号、乱码、像是填错的格
├── profiling.js                # 字段类型识别和字段 profile
├── format.js                   # 界面语言（L()、Lp()、I18N_EN）、显示格式化、表头位置 / 编号重复 / 像是空值的写法 / 读取时有疑问 / 问题行 / 格式一致性 / 写法统一的表文字、HTML 转义
├── stats.js                    # 描述统计、IQR、统计页每种卡片的数
├── quality.js                  # 转换失败、重复行、编号重复、像是空值的写法、格式一致性、缺失率等级、问题行列表
├── app/                        # 界面和刷新路径（v4.2.1 从 app.js 拆出来的 12 个文件，v4.5.0 加了 header-picker.js，v4.8.0 加了 data-range.js，v4.9.0 加了 data-heads.js、data-find.js；职责见上面“应用脚本”表）
├── edits.js                    # 改数据（v4.0.0）：改过的表、步骤和撤销 / 重做、第 6 条刷新路径、攒着改、getCurrentTable()
├── kept.js                     # 不用改（v4.3.0）：用户说过“不用改”的地方、留着的合计行
├── rules.js                    # 批量处理（v4.1.0）：规则的校验和重算、面板的数据、剪贴板
├── webpage.js                  # 网页存成的 .xls（v4.7.0）：认内容、读出里面的表
├── importer.js                 # CSV / Excel 导入和导入并发保护
├── report.js                   # 报告生成、问题行导出、整理好的表、改动清单和导出面板
├── script.js                   # 启动入口（最后加载）：自检、导航和事件绑定
├── package.json                # Node 测试命令
├── .nojekyll                   # 空文件，让 GitHub Pages 跳过 Jekyll、原样发布 vendor/
├── .gitattributes              # vendor/** 与 tests/fixtures/ 的 stage3、checkup、header、checks 都是 -text，禁止换行转换，保证 integrity 和夹具字节不变
├── vendor/                     # 自行托管的 PapaParse、SheetJS（文件名带版本号）
│   └── licenses/               # 两个库的原始许可证文件
├── examples/
│   ├── sample-orders.csv       # 中文界面“使用示例数据”加载的虚构订单表（CSV 能查出来的每种问题都放了，v4.6.1）
│   └── sample-orders-en.csv    # 英文界面 “Use sample data” 加载的英文版（同样的订单和问题，v4.6.1）
├── assets/                     # README 截图（v4.1.1 起首页、数据体检、改数据各一张，中英文：home-zh.png、home-en.png 等）；icons/ 是页面图标（v4.1.1）
├── tests/
│   ├── test-context.cjs        # VM + 轻量假 DOM 测试环境
│   ├── data-processing.test.cjs
│   ├── import / checks / checkup / quality-page / exclusion / kept / data-table / editing / batch / statistics / export-report / shell / language（.test.cjs，按功能分，v4.2.1；kept 是 v4.3.0 加的）
│   ├── header.test.cjs         # 选表头、提醒、编码、换行（v4.5.0）
│   ├── refresh.test.cjs        # 算和画、state 的四组（v4.4.1）
│   ├── more-checks.test.cjs    # 更多检查（v4.6.0）；例子在 fixtures/checks/
│   ├── web-page.test.cjs       # 网页和文字存成的 .xls（v4.7.0）；例子在 fixtures/web/
│   ├── easier-editing.test.cjs # 选一片、改列名、末尾加行（v4.8.0）；逐处找列名和行号的在 field-names.cjs
│   ├── helpers.cjs             # 上面这些测试文件共用的造表、导入、读页面
│   ├── structure.test.cjs      # 脚本的分层护栏（v4.2.1），分层表在 layer-guard.cjs
│   ├── destructive-qa.test.cjs
│   ├── core.test.cjs
│   ├── i18n-guard.cjs          # v3.2.0 静态护栏的分词器和规则（由 language.test.cjs 等读取）
│   └── fixtures/               # 测试夹具；stage3/ 是表头检测的验收夹具，examples/ 放其余 6 个示例 CSV（只给测试用，含 v2.11.0 前的按钮示例 sample-data.csv）
├── docs/                       # 开发者维护文档
└── .github/workflows/ci.yml    # push / PR 自动回归测试
```

## 核心数据流

```mermaid
flowchart LR
  A["文件选择 / 拖放 / 示例数据"] --> B{"输入类型"}
  B -->|CSV| C["ArrayBuffer 解码 + PapaParse"]
  B -->|Excel| D["SheetJS：先读表名，再只读选中的一张"]
  C --> E["标准化 fields + rows + warnings"]
  D --> E
  E --> F["commitTabularData()"]
  F --> B0["state.baseRows 导入的原样"]
  B0 --> G["state.rows 改过的表（v4.0.0）"]
  X["applyTableStep() / 撤销 / 重做"] --> G
  F --> H["state.profiles 已应用字段配置"]
  G --> I["原始数据质量"]
  T["changeFieldType() 改类型（v4.2.0）"] --> H
  K["keepPlaces() / remindPlaces() 不用改（v4.3.0）"] --> IR
  K --> M
  G --> IR["getIncludedRows() 计入分析的行"]
  H --> L["统计：数字 / 日期 / 文字 / 编号"]
  IR --> L
  H --> I
  I --> M["数据体检页、跳转条的类别与报告质量部分"]
  L --> N["统计页卡片 / 报告的统计部分"]
  G --> O["getCurrentTable() 数据区、整理好的表、改动清单"]
```

当前实现依赖以下不变量：

1. `state.baseRows` 是导入的原样，谁都不能改它和它的行对象；`state.rows` 是检查用的表（改过的表，v4.1.0 起删掉的行在里面是空白替身；显示和导出读 `getCurrentTable()`），只经 `applyTableStep()` / `undoTableStep()` / `redoTableStep()`（和攒着时的“重新体检”）换成新数组，前 `baseRows.length` 行和原样一一对应、顺序不变，没改过的行就是原样的对象。“不用改”和改类型都不得改写它，任何地方不得原地修改行对象。
2. 普通分析统一通过 `getIncludedRows()` 读取计入的行：去掉删掉的行和留着的合计行（v4.3.0）。三层：`baseRows` → `rows` → `getIncludedRows()`。
3. 质量结果（体检、跳转条的类别、报告的质量部分）没有不计入的行时基于整份 `state.rows`；有的时候按计入的行算（质量层，见“质量页跟随不计入分析（v3.4.1）”）。读质量结果一律经 getter。
4. 字段类型修正只更新 profile，不改写原始单元格；转换发生在统计时。
5. 每次新导入必须通过 `beginImport()` 生成新的导入 ID，旧异步结果不得提交。
6. 统计卡片只在统计页看得见时画，其余时候标过期（`state.statisticsStale`）；切到统计页和打印前补画（v4.2.0）。
7. 报告只有在分析完成时才能导出（`canExportReport()`）；v4.2.0 起没有字段类型草稿，改类型点一下就生效。

## 1. Application State（应用状态）

**主要职责**

- 保存当前唯一数据集、字段顺序、字段画像、改动记录、“不用改”的记录、统计缓存和来源元信息。
- 隔离连续导入产生的异步回调。
- 维护整份表和计入分析的行两个不同的数据范围。
- 为所有 renderer 和导出流程提供共享状态。

`state` 是当前唯一的应用级可变状态。代码里分四组定义（v4.4.1，`app/state.js`）：`createSourceState()` 原始数据、`createChangeState()` 改动、`createResultState()` 分析结果、`createViewState()` 界面；换文件时四组整组换新。正在进行的导入用的 `activeFileReader` 和 `activeImportId` 不在里面，不清。下表按用处写每个字段是什么：

| 状态分组 | 字段 | 含义 |
| --- | --- | --- |
| 原始数据 | `rows`, `fields` | 完整原始记录和固定字段顺序 |
| 计入的行 | `exclusionSourceRows`, `includedRows`, `repeatedRowIndexes`, `repeatedRowSource` | 计入的行和它们属于哪一份 `state.rows`；重复行列表的缓存。每条刷新路径都换新，`resetAnalysisState()` 清空 |
| 不用改（v4.3.0） | `keptPlaces`, `keptTotals`, `keptFound` | 用户说过“不用改”的地方（哪一类 → 哪一列 → 哪一行 → 当时的内容）；现在留着的合计行（下标，每条刷新路径从记录现算）；上一次体检时因为留着没有报的地方。换文件、换工作表时 `resetKeptState()` 清空，见“一套改法（v4.3.0）” |
| 按什么读 | `profiles`, `manualFieldTypes`, `fieldTypeMenu`, `fieldTypeNotice`, `fieldTypeRun` | 自动识别结果和现在的类型；用户定的、和自动识别不同的类型（见“像是空值的写法”的手动类型记录）；打开的类型菜单；改完那一句（只存 code 和参数）；大表让出一帧再算的那一次（v4.2.0，见“做减法（v4.2.0）”） |
| 像是空值的写法 | `placeholders` | `buildPlaceholderSummary()` 的结果，导入、重建和改数据时整体替换（见“疑似缺失值”） |
| 疑似数值列 | `numericLooking` | `buildNumericLookingSummary(state.profiles)` 的结果。`commitTabularData()` 和 `rebuildAnalysisFromProfiles()` 整体替换，`resetAnalysisState()` 清成 `[]`，筛选不改它（见“数字策略”） |
| 疑似合计 / 小计行 | `totalLabelRows`, `suspectedTotals`, `suspectedTotalLabelCount` | `findTotalLabelRows()` 找到的标签行（只有导入替换）；`checkSuspectedTotals()` 的 `totals`（导入和 `rebuildAnalysisFromProfiles()` 替换）；v3.3.0 的 `suspectedTotalLabelCount` 是同一次核对的 `labelRowCount`（最后一次核对时还在的标签行数，“另有 N 行”用它）。`resetAnalysisState()` 清成 `[]` 和 `0`，筛选不改它们（见“疑似合计 / 小计行”） |
| 公式错误单元格 | `sourceFormulaErrors`, `formulaErrors` | `WeakMap<行对象, { 字段: 错误文字 }>`；`buildFormulaErrorSummary()` 的结果。导入和改数据时写入，改类型和“不用改”不改它们，`resetAnalysisState()` 清空（见“公式错误单元格”） |
| 格式一致性（v2.9.0） | `sourceDateCells`, `dateStyles`, `constantFields`, `lookAlikes`, `formatScans` | `WeakMap<行对象, { 字段: true }>`，记下哪些格是 Excel 日期单元格，只在导入时写入；三个汇总由 `refreshFormatConsistency()` 在 `commitTabularData()` 和 `rebuildAnalysisFromProfiles()` 里整体替换，筛选不碰；`formatScans`（`createFormatScans()`）缓存这次导入里每个字段的日期写法和写法收集，只在导入时替换。`resetAnalysisState()` 全部清空（见“格式一致性”） |
| 派生分析 | `numericStats`, `qualityNumericStats`, `categoryStats` | 计入的行的数字列统计、整份表的数字列统计、文字列的频数。没有不计入的行时，`numericStats` 与 `qualityNumericStats` 是**同一个数组**（见“Statistics”），禁止原地修改其中的数组或对象 |
| 质量信息 | `duplicateRows`, `idDuplicates`, `totalMissing`, `parseWarnings` | 原始数据重复、ID 字段重复值（`buildIdDuplicateSummary()` 的结果，见“ID 字段重复值”）、缺失和 CSV 解析警告（全部保存，每条 `{ row, code, message }`，`row` 是精确的文件行号或 `null`，见“数据行的文件行号”） |
| 数据体检（v3.4.0） | `checkupSummary`, `checkupCards`, `checkupOthers`, `maybeBatch`, `checkupChecked`, `openFindings`, `checkupToast`, `duplicateRowGroups`, `idDuplicateRowIndexes`, `suspectedTotalLabelIndexes` | 体检计数、卡片 / 其他发现 / 查过的项目的数据（只有数字、行号和值，没有句子），`refreshCheckupSummary()` 在提交、重建、改数据、不用改和重新提醒以后整体替换；`maybeBatch`（v4.4.0）：“无 / -”那一条现在有没有能一起改的格，跟着 `checkupOthers` 一起算；`openFindings`（v4.4.0）：展开着的发现，`Map<findingKeyOf(), "some" 或 "all">`；提示条上的按钮（`{ read, remind }`，没有按钮时 `null`）；导入时和重复数一起算出的重复组；编号重复的全部行（和 `idDuplicates` 一起替换）；最后一次核对时还在的标签行（R7）。`resetAnalysisState()` 全部清空（`formatScans` 里另有 v3.4.0 的逐行缓存，见“体检结果（v3.4.0）”） |
| 质量层（v3.4.1） | `qualityLayer`, `qualityLayerCache`, `idDuplicateKeep` | 计入的行的质量结果（没有不计入的行时为 `null`，getter 返回整份文件的结果本身）、每次导入一份的重复组查找表、`buildIdDuplicateSummary()` 留下的重复值。导入、重建和改数据时换新，`resetAnalysisState()` 清空，切换语言不改（见“质量页跟随不计入分析（v3.4.1）”） |
| 数据区（v3.5.0） | `dataPage`, `dataRowIndex`, `dataJump` | 页码（从 1 开始，`renderDataArea()` 夹到有效范围；只有导入和换工作表回到 1，重建、不用改、切换语言都不动）；文件行号到下标的对照表（第一次跳转时建，`null` 表示还没建）；逐处跳转条或 `null`。`resetAnalysisState()` 经 `clearDataArea()` 清空，`commitTabularData()` 也清（见“数据区（v3.5.0）”） |
| 问题行 | `problemCategories` | `refreshProblemCategories()` 时的 `listProblemCategories()`：跳转条下拉框里的类别，选项带它的下标；跳转条的说明也从里面找。每条刷新路径在数据都算好以后、画跳转条之前重算一次，切换语言也重算；`resetAnalysisState()` 清空。v4.4.0 前由 `renderQuality()` 写入；`problemView`、`problemViewOpener` 没有了（见“合并体检页（v4.4.0）”） |
| 文件行号 | `sourceRowNumbers` | `WeakMap<行对象, 文件行号>`。只由 `commitTabularData()` 写入（每次提交整体替换），`resetAnalysisState()` 换成空的 WeakMap；通过 `getSourceRowNumber(row)` 读取，查不到返回 `null`。行对象本身不加字段，计入的行与 `rows` 共享行对象，所以同样能查到 |
| 选表头（v4.5.0） | `headerRows`, `keptSource`, `headerHint`, `pendingHeader` | 列名来自文件的哪几行；留着的原文件；第 1 行像是数据、或下一行像是列名的提醒；打开着的面板。都在“原始数据”那一组，换文件时整组清空，见“选表头（v4.5.0）” |
| 更多检查（v4.6.0） | `cutNumbers`, `garbled`, `mistyped` | 写坏的长编号在哪些行、乱码的格和原来的字、像是填错的格和理由。都在“分析结果”那一组，改数据、改类型时整体替换，点“不用改”和切换语言不动，见“更多检查（v4.6.0）” |
| 表头检测 | `headerDetection` | `null`，或 `{ headerRowNumber, skippedRows: [{ rowNumber, preview }] }`：导入时跳过了表头上方的标题行才有值。只由 `commitTabularData()` 写入（每次提交整体替换），`resetAnalysisState()` 清空；筛选和字段配置两条刷新路径不改它 |
| 导入控制 | `pendingExcel`, `activeFileReader`, `activeImportId` | 多工作表等待选表时的 `{ bytes, fileName, sheetNames, importId }`（v3.2.1 起存文件字节，不存工作簿）、当前读取器和导入版本号 |
| 换工作表（v3.2.1） | `keptExcel` | `null`，或工作表多于一张的 Excel 文件的 `{ bytes, fileName, sheetNames }`（`bytes` 是 `readFileAsArrayBuffer()` 读到的 ArrayBuffer），供换工作表。不由 `commitTabularData()` 写，由 `importExcelSheet(…, kept)` 在提交前写；换表时先拿在局部变量里，`beginImport()` 清掉旧分析后再放回。`resetAnalysisState()` 清空；单表 Excel 和 CSV 从来没有（见“换工作表（v3.2.1）”） |
| 批量处理和导出（v4.1.0、v4.2.0） | `dataBatch`, `dataRowPick`, `dataCellCopied`, `dataCellComposing`, `displayRowsCache`, `exportFormat`, `exportPanel` | 打开的面板（`{ kind, panel, choices, input, preview, … }`，存规则和代码，不存句子）；选中的几行；复制过的格和输入法状态；显示用的表的缓存；选的格式和打开的导出面板（v4.2.0 前是确认框 `exportConfirm`）。都在 `resetEditState()` 清空。v2.10.0 的 `standardizedExport` 没有了 |
| 改数据（v4.0.0） | `baseRows`, `baseParseWarnings`, `cellEdits`, `deletedRows`, `droppedFields`, `editSteps`, `editPosition`, `editStepSerial`, `dataVersion`, `columnVersions`, `baseDateOrders`, `recheckPending`, `recheckRunning`, `checkedSteps`, `exportedFingerprint`, `sourceColumns`, `sourceHasFormulaErrors`, `dateCellFields`, `cleanedRowCount`, `csvQuotedCount`, `leadingZeroFields`, `cleanedXlsxAsk` 和数据区的 `dataCell`、`dataCellEdit`、`dataEditNotice`、`dataJumpStepTaken`、`dataRowMenu`、`dataRowMenuTaken`、`dataColumnMenu`、`dataColumnMenuTaken` | 见“改数据（v4.0.0）”的 state 表。`resetEditState()`（`resetAnalysisState()` 调用）全部清空，`commitTabularData()` 经 `initEditState()` 整体替换 |
| 来源与完成状态 | `sourceFileName`, `sourceSheetName`, `sourceType`, `analysisCompletedAt` | 报告元信息和导出门禁 |
| 统计页（v4.2.0） | `statisticsStale`, `statisticsView`, `statisticsReads` | 卡片还等着画；看哪种列、已经显示几张、哪些文字列展开到十种；画过的卡片算出来的数（到下一次刷新为止）。换文件时全部清空 |

**主要函数**

- `beginImport()`：递增 `activeImportId`、取消旧读取、清空旧分析并锁定导入控件。
- `isCurrentImport(importId)`：判断异步结果是否仍属于当前导入。
- `abortActiveFileRead()`：中止仍在运行的 `FileReader`。
- `commitTabularData(...)`：成功导入的统一提交点；写入状态、生成派生数据并触发首轮渲染。第 9 个参数 `rowNumbers`（默认 `null`）与 `rows` 一一对应，长度一致时才写入 `sourceRowNumbers`；第 10 个参数 `formulaErrors`（默认 `null`）同样与 `rows` 一一对应，长度一致时才写入 `sourceFormulaErrors`，只有 Excel 导入传它；第 11 个参数 `dateCells`（v2.9.0，默认 `null`）也与 `rows` 一一对应，每项是这一行来自 Excel 日期单元格的字段集合 `{ 字段: true }` 或 `null`，长度一致时才写入 `sourceDateCells`，只有 Excel 导入传它。
- `getSourceRowNumber(row)`：返回行对象的文件行号；没经过 `commitTabularData()`（例如测试直接给 `state.rows` 赋值）或导入没给行号时返回 `null`。
- `getAnalysisRows()`（v4.2.0 去掉）：只有 `filterSourceRows === getIncludedRows()` 时才返回 `filteredRows`，否则回退到计入分析的行（没有不计入分析的行时就是原始行；v3.1.0 前是 `filterSourceRows === state.rows`、回退到原始行）。
- `getIncludedRows()`：计入的行；只有 `exclusionSourceRows === state.rows` 时才返回 `includedRows`，否则返回 `state.rows`。去掉的是 `getExcludedIndexSet()`：删掉的行和留着的合计行（v4.3.0）。
- `computeAnalysis(start)`（v4.4.1，`app/refresh.js`）：唯一的“算”，从改到的地方往下全部重算，不画。`drawAnalysis({ numbers })`（`app/shell.js`）：唯一的“画”。见“一个算、一个画（v4.4.1）”。
- `rebuildAnalysisFromProfiles()`：改类型以后，重建依赖字段类型的全部结果。自己不写句子（改类型有自己的那一句）。
- `changeFieldType(field, typeKey)`（v4.2.0）：改类型的唯一入口，点一下就生效（见“做减法（v4.2.0）”）。
- `keepPlaces(kind, places)`、`remindPlaces(kind, places)`（v4.3.0，`kept.js`）：“不用改”和“重新提醒”；第 5 条刷新路径 `refreshAfterKeeping(kind)`（见“一套改法（v4.3.0）”）。
- `applyTableStep(input)`、`undoTableStep()`、`redoTableStep()`（v4.0.0，`edits.js`）：改数据的唯一入口；第 6 条刷新路径 `recheckEditedTable(rowsTouched, fieldsTouched)`（见“改数据（v4.0.0）”）。
- `computeRuleStep(rule, isKept)`、`buildRuleStepInput(source, rule, isKept)`（v4.1.0，`rules.js`）：算出一条规则改哪些格、删哪些行（`isKept` 给出时不碰留着的），再交给 `applyTableStep()`（见“批量处理（v4.1.0）”）。
- `resetAnalysisState()`：清空领域状态和结果 DOM；不会把 `activeImportId` 重置为旧值。

**输入 / 输出**

- 输入：规范化后的 `{ fields, rows }`、导入元信息、用户改的格和列、“不用改”和按什么读的选择。
- 输出：更新后的全局 `state`。大多数状态函数没有返回业务对象，而是通过状态和 DOM 副作用完成工作。
- `includedRows` 只是另一个数组；行对象仍与 `rows` 共享，因此下游必须保持只读。

**与其他模块的关系**

- 所有模块都直接或间接读取 `state`（定义在 `app/state.js`），它是当前代码中耦合度最高的中心。
- File Input & Parsing 最终调用 `commitTabularData()`。
- Profiling、Data Quality 和 Statistics 生成派生状态。
- UI Rendering 和 Export 消费这些状态。

## 2. File Input & Parsing（文件输入与解析）

**主要职责**

- 接受文件选择、拖放和内置示例数据。
- 检查文件大小与扩展名，并路由到 CSV 或 Excel 流程。
- 管理完整文件读取和连续上传的并发隔离。
- 将不同输入统一为 `fields + rows`，再交给同一个提交入口。

**主要函数**

| 函数 | 职责 |
| --- | --- |
| `parseDataFile(file)` | 检查 25 MB 上限，按 `.csv`、`.xlsx`、`.xls` 后缀路由 |
| `parseCsvFile(file)` | 读取 CSV 编码选择、获取 `ArrayBuffer`、解码并进入 PapaParse |
| `parseCsvText(text, sourceName, importId, retry, wholeText)` | 以表头模式调用 PapaParse；`retry` 只在跳过标题行后的那一次重新解析时传入；`wholeText` 只在空记录占满行数预览后的那一次重新解析时传入，去掉 `preview` |
| `handleParsedData(results, sourceName, importId, source)` | 校验 PapaParse 结果，规范化字段和行；表头类错误时尝试跳过标题行重试一次 |
| `findCsvHeaderBelowTitleRows(text)` / `retryCsvBelowTitleRows(...)` | CSV 的表头行检测和切片重试，见下文“表头行检测” |
| `findCsvRecordLines(text, meta, dataRowCount)` | CSV 的第二遍扫描，求每条记录和每条数据记录的起始文件行号，见下文“数据行的文件行号” |
| `findCsvRecordLine(text, meta, index, dataRecords)` / `parseErrorLineNumber(error, lines, lineOffset)` | 只读到某一条记录为止求它的行号（报错用）；把 PapaParse 的错误 `row` 换算成文件行号（警告用） |
| `csvHasMoreDataRecordsThan(text, meta, limit)` | 只计数、不保存行的扫描，判断数据记录是否超过上限，见下文“数据行的文件行号” |
| `lineNumbersAtOffsets(text, offsets)` | 把文本偏移量换算成文件行号，表头检测和行号扫描共用 |
| `detectHeaderRow(rows, kind)` | CSV 与 Excel 共用的表头行检测纯函数 |
| `encodeCsvHeaderForParser()` / `decodeCsvHeaderFromParser()` | 用唯一内部键保护重复、空白及 `__proto__` 等特殊表头 |
| `normalizeFieldName()` / `normalizeParsedRow()` | 去除表头 BOM 和空格，并生成无原型行对象 |
| `readFileAsArrayBuffer(file, importId)` | 通过 `FileReader` 或 `file.arrayBuffer()` 读取完整文件 |
| `commitTabularData(...)` | 接收最终标准化数据并提交到应用状态 |

主解析的 PapaParse 配置为：

- `header: true`
- `skipEmptyLines: true`
- `preview: 100001`
- `worker: false`

导入成功、即将提交的 CSV 还会再调用一次 `Papa.parse` 求文件行号（`header: false`，见下文“数据行的文件行号”）；主解析的选项和回调不变。`preview` 计的是 PapaParse 读到的全部记录（含空记录），空行多的文件可能在上限之内就被截断，这时走下文的补救路径。

关闭 Worker 是有意行为：`transformHeader` 是函数，无法由 PapaParse Worker 克隆；保留主线程解析可以继续执行项目自己的特殊表头和重复表头检查。

`handleParsedData()` 的关键校验包括：

- 数据列多于表头时拒绝导入，避免额外单元格被静默丢弃。报错“CSV 第 N 行的数据列多于表头……”的 N 是精确的文件行号，只在真的要显示这条报错时才求（见下文“数据行的文件行号”）。
- 缺失引号（`MissingQuotes`）是致命错误，报错为“CSV 第 N 行开始的引号没有闭合，之后的内容无法正确分列。请检查该行的引号后重试。”，算不出行号时为“CSV 中有引号没有闭合，之后的内容无法正确分列。请检查文件里的引号后重试。”；有效的分隔符错误也是致命错误（PapaParse 5.4.1 的 Delimiter 类只有 `UndetectableDelimiter`，这条分支目前走不到）。
- `UndetectableDelimiter`（PapaParse 猜不出分隔符、按逗号拆分）：字段多于 1 列时去掉（逗号显然切对了）；只有 1 列、并且这一列的表头原文里有 `;`、制表符或 `|` 时，保存一条 `row: null` 的中文警告“整份文件只读出 1 列，但表头里有分号（；）。如果原文件是用分号分隔的，请另存为逗号分隔的 CSV 后重新上传。”（按实际字符写分号 / 制表符 / 竖线）；其余单列文件不提示。PapaParse 只在前 10 行（含表头）的平均列数不超过 1.99 时报这个错，所以两列文件前 10 行里有一行少列时就会出现。
- 表头去 BOM、去首尾空格后必须唯一。
- 空表头下存在数据时拒绝导入；完全空的尾列可忽略。
- 空数据行被过滤，它们的行号也一起去掉；最终必须至少有一个字段和一行数据。
- 非致命 PapaParse 问题全部保存到 `parseWarnings`，不设上限（10 万行全都少列时约 15 MB），每条 `{ row, code, message }`：`code` 保留 PapaParse 的 code，`message` 由 `formatCsvWarningMessage()` 按 code 生成中文（TooFewFields：“第 N 行只有 M 列（表头有 K 列），缺少的单元格当作空的。”，M 从这一行解析出的对象自己数；InvalidQuotes：“第 N 行有不规范的引号（引号后面紧跟了其他字符），这一行可能被读错。”；没有行号时改用“有一条记录……”“有一处……”的说法）。状态栏写“读取时有 N 处疑问，涉及 M 行”，M 是非空行号去重后的个数，两个数都经 `formatInteger()`；报告的 `parseWarningCount` 是真实总数，明细仍截 50 条。
- 前三类表头错误（数据列多于表头、空表头下有数据、重复表头）会先尝试表头行检测，见下文；检测不成时出选表头的面板（v4.5.0），不再报错。
- 整行只有空格的记录不导入，也不算读取时有疑问（v4.5.0）：在两行数据之间的，行号记进 `spaceRows`，载入说明写“第 N 行只有空格，没有导入。”；最后一行数据下面的不说。

### 表头行检测（v2.2.0）

表头上方的标题行、说明行和空行由 `detectHeaderRow()` 自动跳过，CSV 和 Excel 共用同一套规则：

- **触发时机**：只有第一个非空行在现有表头校验中报错时才运行。Excel 是“缺少表头”“未识别到有效文本表头”“重复表头”；CSV 是 `TooManyFields`、“空表头下有数据”“重复表头”。第一个非空行能通过校验的文件完全走原来的路径：CSV 的主解析只调用一次 `Papa.parse`，不做表头检测的扫描（提交前另有一遍求行号的扫描，见下文“数据行的文件行号”）。
- **输入 / 输出**：二维数组（Excel 传 `sheet_to_json` 的原始值，CSV 传 PapaParse `header: false` 的字符串）和 `kind`；返回 `{ status: "unchanged" | "skipped" | "fallback", headerIndex, skippedIndexes, attempted }`。它是纯函数，不碰 DOM 和 `state`。
- **扫描范围**：从第一个非空行起，最多 `HEADER_SCAN_ROWS`（10）行。
- **可跳过的行**：空行（含 CSV 里只有分隔符的行）；只有 1 个非空格且是文本；只有 2 个非空格、都是文本、且至少一格含 `:` 或 `：`。“文本”指值是字符串，并且 `toNumber()` 和 `toDate()` 都解析不出来；Excel 的数字和日期单元格不算文本。第一个非空行本身不可跳过时直接回退，`attempted` 为 `false`。
- **候选表头**：第一个非空行之后第一个不可跳过的行，必须同时满足：通过与导入相同的表头校验（`findHeaderRowError()` 复用 `checkExcelHeaderFields()`、`findDuplicateCsvHeaders()`、`csvBlankHeaderHasData()`；CSV 另外要求下方各行的列数不超过表头，对应 PapaParse 的 `TooManyFields`）；下方数据行非空格数的众数不小于 2（并列时取较小值）；不被 `vetoesHeaderCandidate()` 的三条护栏否决——候选格能解析成数字而下方同列至少 80% 是数字、同样的日期规则、候选格去掉首尾空格后的值在下方同列出现过。
- **检测与完整校验分开**：只把前 `HEADER_SCAN_ROWS + HEADER_DETECTION_DATA_ROWS`（10 + 200）行交给检测；选中后仍对全部行走现有的完整校验和构建，失败就显示原来那条报错。
- **CSV 重试**：`retryCsvBelowTitleRows()` 调用 `findCsvHeaderBelowTitleRows()`，后者用 `header: false`、`preview: 210` 和 `step` 回调里的 `meta.cursor` 找到表头行的起始字符位置；然后从这里切开文本，用同一个 `importId` 再调用一次 `parseCsvText()`。`retry` 参数保证只重试一次，不会递归，也不调用 `beginImport()`；分隔符由第二次解析重新自动识别。重试中的失败显示第一次的报错（`retry.firstError()`，只在要显示时才生成，所以它里面的行号扫描不会让成功的重试多调用 `Papa.parse`），唯一的例外是重试里的 `TooManyFields`：表头已经通过了检测的校验，问题在某个数据行，所以显示重试自己的报错，即 `formatHeaderDetectionNote()` 的表头说明加“CSV 第 M 行的数据列多于表头……”，M 是重试文本里的行号加 `lineOffset`。
- **行号**：一律用文件行号。Excel 是 `!ref` 起始行加 `sheet_to_json` 的原始下标（`buildExcelTabularData()` 去掉的开头空行也计算在内）；CSV 是解码后文本（不含 BOM）里表头行之前的物理换行数加 1，由 `lineNumbersAtOffsets()` 计算。数据行、解析警告和“CSV 第 N 行”报错的行号都是精确的，见下文“数据行的文件行号”。
- **结果**：导入层返回 `headerDetection = { headerRowNumber, skippedRows: [{ rowNumber, cells }] }`，`skippedRows` 只含非空行；`commitTabularData()` 用 `formatSkippedRowPreview()` 把 `cells` 转成 `preview`（非空格用空格连接，超过 20 个字符截断加“…”）后写入 `state.headerDetection`。跳过的行数 K 一律等于 `headerRowNumber − 1`，空行也计算在内。状态栏在成功和“读取时有疑问”两种文案后面追加 `formatHeaderDetectionNote()` 生成的“表头在第 N 行，已跳过上方 K 行：「…」「…」。”，最多列 2 行摘要，更多时加“等”。
- **回退提示**（v4.5.0 起表头类错误出选表头的面板，这句话在页面上基本走不到，代码还在）：第一个非空行是可跳过的行（`attempted` 为 `true`）但没能确认表头时，在原报错后面追加 `formatTitleRowFallbackHint()` 的“第 N 行看起来像标题。如果表头不在第 N 行，请删除表头上方的标题行后重新上传。”，N 是第一个非空行的文件行号。多工作表时，这条报错显示在工作表选择面板里。
- **已知残留**：两列文件的表头只写了第一列、第二列是互不相同的文本时，会把第一条数据当成表头（状态栏会写明跳过了哪一行）；这时用侧栏的“改”自己选（v4.5.0）。自动检测只认一行表头；多行表头由用户在面板里选。“合计”行、一个工作表里的多块表格都不在处理范围内。表头检测用不带策略的 `toNumber()`，把“5kg”当文本，分析却按字段的数字策略把它当数（见“数字策略”）：标题行下面直接是“苹果,5kg”这类没有表头的数据时，这一行会被当成表头，字段“5kg”下面的值按 kg 读成数值。

### 数据行的文件行号（v2.3.0）

每一条数据行都记下它在文件里的行号，供质量页和报告的“文件行号”使用：

- **含义**：Excel 是工作表行号（`!ref` 起始行加 `sheet_to_json` 的原始下标），即在 Excel 左侧看到的行号；CSV 是这条记录开始的物理行（CR、LF、CRLF 各算一次换行），跨行的引号单元格按第一行算，与记事本显示的行号一致。用 Excel / WPS 打开含跨行单元格的 CSV 时，后面记录看到的行号会比这里小（Excel 按记录计行）。
- **Excel**：`buildExcelTabularData()` 在过滤空行的 `.filter()` 之后、`.map()` 生成行对象的同时，产出 `rowNumbers = firstRowNumber + pair.index`；中间的空行被过滤后，它的行号也不会出现。
- **CSV**：主解析的选项和回调不变。`handleParsedData()` 通过全部校验、确认有数据可提交之后，调用 `findCsvRecordLines()` 对同一份文本再做一次 `Papa.parse`：`header: false`、`skipEmptyLines: false`、`worker: false`，`delimiter` 和 `newline` 取主解析的 `meta.delimiter` / `meta.linebreak`，用同步的 `step`。每条记录的起点是上一条记录 step 的 `meta.cursor`（第一条从 0 开始）。结果有两套：`records[i]` 是读到的每一条记录（含表头和空记录）的起始行；`data[i]` 先去掉 PapaParse 在 `skipEmptyLines: true` 下会跳过的记录（只有一个空字符串的记录，`isBlankCsvRecord()`，与 PapaParse 源码中的规则相同），再把剩下的第一条当作表头去掉，这与 PapaParse 先过滤空记录再取表头的顺序一致。`data` 与主解析的数据行一一对应，空数据行被过滤时行号一起去掉。
- **对不上就不给**：第二遍的数据记录数和主解析的数据行数不一致时，整份文件都不给行号（全部为 `null`），警告的行号也全部为 `null`，不做部分对齐，也不退回估算。
- **警告的行号**：`parseErrorLineNumber()` 按 PapaParse 错误的类别换算，两种 `row` 的含义不同（PapaParse 5.4.1 源码，5.7.2 一样）：
  - FieldMismatch（`TooFewFields` / `TooManyFields`）的 `row` 是 `results.data` 的下标（跳过空记录、不含表头；应用传入字符串且不设 `chunkSize`，整份文本一次读完，下标不跨块累加），用 `data[row]`；
  - Quotes（`InvalidQuotes` / `MissingQuotes`）在解析器内部报出，`row` 是已读到的全部记录数（含表头和空记录），用 `records[row]`。
  只有空白、被 `handleParsedData()` 丢掉的行仍在 `results.data` 里，它的警告照样有行号，只是 `state.rows` 里没有这一行。
- **报错的行号（惰性求值）**：“数据列多于表头”和“引号没有闭合”只在真的显示报错时才由 `findCsvRecordLine()` 求行号：同样的 `header: false` 扫描，读到出错的那条记录就在 `step` 里 `parser.abort()`，只对这一个起点调用 `lineNumbersAtOffsets()`。报错消息是函数，交给 `retryCsvBelowTitleRows()` 后，只有不重试或重试失败、要显示第一次的报错时才调用，所以成功跳过标题行的文件（如 `成绩表-标题无逗号.csv`，第一次解析就报 TooManyFields）调用次数不变。第一行是表头、多一列的文件共调用 3 次（主解析、表头检测扫描、行号），引号没有闭合的共 2 次；没有原文时不扫描，报错不写“第 N 行”。25 MB 的文件多一列在最后一行时，报错多花约 0.25 s（Node 内测量）。
- **空记录占满行数预览**：主解析的 `preview: 100001` 计入空记录，空行多的文件会在数据不到上限时就被截断（`meta.truncated` 为真，过滤后的数据行数 ≤ 上限）。这时先用 `csvHasMoreDataRecordsThan()` 做一遍只计数、不保存行和偏移的 `header: false` 扫描，数到第 `maxRows + 2` 条非空记录（表头加 `maxRows + 1` 行数据）就 `abort()`：数到了按原来的超限报错；数不到就带 `wholeText` 用同样的选项、去掉 `preview` 再做一次主解析，结果照常走 `handleParsedData()`，`wholeText` 防止再次进入补救路径。内存上界是一遍不保存行的扫描加一次不超过 `maxRows` 数据行的完整解析。没有空行的超限文件不走这条路，仍只调用 1 次；正好 10 万行、结尾有几个空行的文件结果不变（10 万行），调用 4 次。重试路径（切开的文本）上同样适用。
- **重试路径**：跳过标题行后的重新解析，在切片文本上算出的行号再加上 `retry.lineOffset`。
- **不做扫描的情况**：超过行数上限、表头类错误、只有表头或空文件，都在第二遍扫描之前就报错；只有直接调用 `handleParsedData()`、没有原文时（测试中常见）也不扫描，警告的行号为 `null`。
- **计数**：`lineNumbersAtOffsets(text, offsets)` 按偏移量升序增量计数，整份文件只扫一遍，规则与原来逐个用 `/\r\n|\r|\n/` 计数相同（`"\r\n"` 算一次换行）；偏移量变小时从头重数。
- **存放**：导入器把 `rowNumbers` 传给 `commitTabularData()` 的第 9 个参数，提交时写进 `state.sourceRowNumbers`（WeakMap），由 `getSourceRowNumber(row)` 读取。第 10 个参数是公式错误（v2.8.0），见“公式错误单元格”。
- **代价**：10 万行 CSV 的完整导入约多 50–100 ms（Node 内测量）。v2.6.0 的两套行号和全部警告不改变这个量级（10 万 × 5 列与 v2.5.0 相差约 0.1%）。

**输入 / 输出**

- 文件入口输入浏览器 `File`；示例入口输入 `` fetch(`examples/${sampleName}`) `` 返回的文本（中文界面 `sample-orders.csv`，英文界面 `sample-orders-en.csv`，v3.2.0；两份都带标题行，走表头检测的重试，`Papa.parse` 共 4 次）。
- CSV 解析的标准输出是 `fields: string[]`、无原型 `rows: object[]` 和可选 `parseWarnings`。
- 成功路径没有直接返回值，而是调用 `commitTabularData()`；失败路径通过 `showError()` 清空结果并显示错误。

**与其他模块的关系**

- CSV 文件先经过 CSV Encoding，再进入 PapaParse。
- Excel 文件交给 Excel Workbook Handling。
- 两条路径最终都进入 Application State。
- UI Rendering 负责文件事件、加载状态和错误展示。

当前解析是完整读取、完整解码、完整解析，不是流式处理；接近导入上限时会占用主线程和浏览器内存。内置示例直接使用 `response.text()`，不经过用户选择的 CSV 编码。

## 3. CSV Encoding（CSV 编码）

**主要职责**

- 将 CSV `ArrayBuffer` 解码为 PapaParse 可消费的字符串。
- 支持自动识别、UTF-8、GBK、GB18030 和西欧（Windows-1252，v4.5.0）。
- 引号外面两种换行混用时统一成一种（v4.5.0）。
- 为状态提示返回实际采用的编码标签。

**主要函数**

- `decodeCsvBuffer(buffer, selectedEncoding)`：编码入口，返回 `{ text, encoding, label }`；`encoding` 是实际用的编码，记进 `state.keptSource`，换表头时照它再读。
- `autoDecodeCsvBuffer(buffer)`：执行自动识别策略。
- `hasUtf8Bom(buffer)`：检查 `EF BB BF`。
- `decodeText(buffer, encoding, fatal)`：封装浏览器 `TextDecoder` 并生成可读错误；解出来的文字再经 `unifyLineBreaks()`。
- `guessCsvEncoding(bytes)`（`header.js`，v4.5.0）：不是正规 UTF-8 时，看字节判断是哪种编码。
- `unifyLineBreaks(text)`（v4.5.0）：见下文。
- `countBrokenCharacters(text)`（v4.5.0）：按 UTF-8 读出来的“\uFFFD”有几个，记在 `state.keptSource.broken`，载入说明写“文件里有 N 处字读不出来”。

自动识别的顺序（v4.5.0）：

```text
UTF-8 BOM → 按 UTF-8
→ 严格 UTF-8 解码，成功就用
→ 失败后 guessCsvEncoding()：
   1. 大部分是好的 UTF-8（好的多字节字至少 5 个，而且不少于坏字节的 5 倍）→ 仍按 UTF-8，坏的显示成“\uFFFD”
   2. 否则按词数：中文的字多于或等于西欧的字母 → GB18030，不然 → Windows-1252
```

第 2 步的“词”是连在一起的英文字母和 0x80 以上的字节：

- 中文是两个字节一对，整个词都成对；西欧的词里，带音标的字母夹在普通字母中间。所以夹在两个字母中间的一对算西欧，后一半是字母或符号的一对，要看这个词里有没有别的英文字母或单个的高位字节。
- 四字节的生僻字（`isRareChineseAt()`）：首字节 0x81、0x82，或者 0x95–0x9A。后一种的第三字节不能在 0x91–0x97，那是 Windows-1252 的引号和横线，“8–5–3”这样的比分字节正好一样。
- 连着的不换行空格（0xA0）两边都不算。什么都没数到时按 Windows-1252。
- 数到一万个就停，大文件不读到底。

手动选择编码时不猜，直接使用对应的 `TextDecoder` 编码名。

**换行混用**（`unifyLineBreaks()`）：PapaParse 整份文件只用一种换行，几份文件拼起来、`\r\n` 和 `\n` 都有时会把两行并成一行。引号外面两种都有时，把引号外面的 `\r\n` 改成 `\n`；引号里的不动；只有一种的原样返回，不扫描。行数不变，文件行号照旧。

**输入 / 输出**

- 输入：CSV 文件的 `ArrayBuffer` 和 `auto | utf-8 | gbk | gb18030 | windows-1252`。
- 输出：`{ text, encoding, label }`。
- 不支持的编码值或浏览器不支持的解码器会抛出错误。

**与其他模块的关系**

- `parseCsvFile()` 负责读取 `dom.fileEncoding.value` 并调用本模块。
- 解码成功后把 `text` 交给 `parseCsvText()`。
- 本模块只负责字节到文本，不判断分隔符、表头或字段类型。

自动模式只分 UTF-8、GB18030 和 Windows-1252，Big5、Shift-JIS 等其他编码会被读错。手动选的编码不对时也可能产生替换字符。猜错的几种情况见“选表头（v4.5.0）”的已知限制。

## 4. Excel Workbook Handling（Excel 工作簿处理）

**主要职责**

- 验证并读取 `.xlsx` / `.xls` 工作簿。
- 先用 `bookSheets` 只读表名：单工作表直接只读那一张并分析，多工作表暂停并等待用户选择，选了再只读那一张（v3.2.1）。分析中途可以换到同一文件的另一张（见下文“换工作表（v3.2.1）”）。
- 校验工作表范围、表头和数据行。
- 把 Excel 单元格转换为统一的字符串行对象。

**主要函数**

| 函数 | 职责 |
| --- | --- |
| `parseExcelFile(file)` | 读取文件，按内容分（v4.7.0，`sniffExcelFile()`）：文字交给 `parseTextNamedExcel()`，网页先由 `readWebPageAsWorkbook()` 读成几张全是文字的工作表，其余校验签名；再经 `readExcelSheetNames()` 读表名；只有一张时直接 `readExcelSheet()` 读它并提交，多于一张时交给 `showExcelSheetSelection()` |
| `validateExcelFileSignature(buffer, fileName)` | 开头是 ZIP `PK` 或 OLE 签名才放行，不管后缀是哪一个（v4.7.0；以前要和后缀对上）；认得出是 XML 表格、MHTML、加了密的，报错里写明 |
| `readExcelSheetNames(buffer)` | `XLSX.read(buffer, { type: "array", bookSheets: true })`，只取 `SheetNames`，不解析单元格（v3.2.1） |
| `readExcelSheet(buffer, sheetName)` | 读一张表的共用函数，第一次导入和换工作表都用它：`XLSX.read(buffer, { type: "array", cellDates: true, cellNF: true, sheets: sheetName })` → `!ref` 为空时报空表 → `readExcelSheetTable()`（v3.2.1，取代整本读的 `readExcelWorkbook()`） |
| `showExcelSheetSelection(bytes, fileName, sheetNames, importId)` | 把文件字节、文件名、表名和导入号存进 `state.pendingExcel`，显示工作表下拉框 |
| `analyzeSelectedExcelSheet()` | async：校验待选状态和当前选择，写“正在读取并分析工作表「X」...”，`yieldToBrowser()` 让出一帧，回来再确认还是同一次等待、同一次导入，然后 `readExcelSheet()`；读失败时报错留在面板里、焦点回到“分析所选工作表”，可以另选一张 |
| `importExcelSheet(table, fileName, sheetName, importId, kept)` | 提交读好的表：清空 `#sheetSelectionMessage`；工作表多于一张时先把 `kept` 写进 `state.keptExcel`（否则写 `null`），再 `commitTabularData()` |
| `switchExcelSheet(sheetName, place)` | 换工作表（v3.2.1），见下文“换工作表（v3.2.1）” |
| `yieldToBrowser()` | 等一帧（`requestAnimationFrame` 之后再 `setTimeout(0)`），让读表提示在同步读表之前先画出来 |
| `readExcelSheetTable(worksheet, sheetName)` | 粗检上限、`sheet_to_json`、还原日期格式下的文本和布尔单元格，再调用 `buildExcelTabularData()`，传入 `!ref` 起始行号用于换算文件行号 |
| `restoreNonDateCellsUnderDateFormat(rawRows, worksheet)` | 在 `rawRows` 上原地修正：值是 Date 的位置，按 `!ref` 起点查单元格，`t` 是 `"s"` 或 `"b"` 就换成 `cell.v`。见下文“日期格式下的文本和布尔单元格” |
| `validateExcelWorksheetLimits()` | 根据工作表使用区域粗检行数和 200 列；行数额外留出 `HEADER_SCAN_ROWS` 行给表头上方的标题行 |
| `buildExcelTabularData()` | 去除首尾空行、经 `findExcelHeaderPosition()` 确定表头行、按表头以下的数据行检查 100,000 行上限、识别使用列、验证表头并生成 `{ fields, rows, rowNumbers }`，跳过标题行时另带 `headerDetection` |
| `normalizeExcelCellValue()` | Date 转 `YYYY-MM-DD`，其他原始标量转字符串 |
| `createExcelCellErrorReader(worksheet)` / `readExcelErrorText(cell)` | `buildExcelTabularData()` 第 6 个参数：只对读出为空的格调用，只在 `cell.t === "e"` 时读 `cell.w`（错误自己的文字，不受时区影响），排除 SheetJS 的内部占位 `#WTF?`，再查代码表，都没有写“#错误”。见“公式错误单元格” |

`readExcelSheetTable()` 当前使用：

```js
XLSX.utils.sheet_to_json(worksheet, {
  header: 1,
  defval: "",
  raw: true,
  blankrows: true
})
```

**日期格式下的文本和布尔单元格（v2.8.1）**：`cellDates: true` 时，SheetJS 0.20.3 的 `sheet_to_json(raw: true)` 对带日期数字格式的文本格（`t: "s"`）和布尔格（`t: "b"`）也套用日期转换。单元格对象本身是对的，只是返回值变了：

| 单元格（都套了日期格式） | `sheet_to_json` 返回 | v2.8.0 的结果 |
| --- | --- | --- |
| 文本“待定”“2021/3/5” | Invalid Date | 空值，算缺失，没有提示 |
| 空串（含公式返回的空串）、全空格 | Date 1899-12-31 | 凭空多出 `1899-12-31` |
| 文本“45418” | Date 2024-05-06 | 变成 `2024-05-06` |
| 布尔 TRUE | Date 1900-01-01 | 变成 `1900-01-01` |
| 表头格（整列设成日期格式时表头也带格式） | Invalid Date | 整个文件报“未识别到有效文本表头” |

所以 `readExcelSheetTable()` 在 `sheet_to_json` 之后、`buildExcelTabularData()` 之前调用 `restoreNonDateCellsUnderDateFormat()`：只有值是 Date 的位置才查单元格，`t` 是 `"s"` 或 `"b"` 的换回 `cell.v`，`"n"`、`"d"` 和查不到的保持原样。表头检测、表头校验和数据行用的都是这同一份 `rawRows`；公式错误读取器只对读出为空的格查单元格，看到的也是修正后的值。读的是原始值 `v`，不是受时区影响的 `w`。

修正之后这些格按普通值处理：“待定”在日期字段里算格式问题，空串和全空格算缺失，布尔读成 `"true"`，文本“45418”读成 `"45418"`。不处理的情况：只有时间的格（`hh:mm`）是真数字格（`t: "n"`），仍读成 `1899-12-31`。

**日期单元格（v2.9.0）**：`buildExcelTabularData()` 的逐格循环里，原值是 Date 且读出非空时记下 `dateCells[position][field] = true`（`position` 是保留的数据行下标，和 `rowNumbers`、`formulaErrors` 一样逐行对齐），不额外扫描；只有出现日期单元格时结果才带 `dateCells`。日期单元格读出的是 `YYYY-MM-DD` 文本，和手填的文本“2024-05-06”分不出来，所以要在这里记下，供“日期写法混用”区分。v2.8.1 之后 `sheet_to_json` 返回的 Date 只来自真正的数字 / 日期格（文本格和布尔格已换回原值），只有时间的格（`hh:mm`）仍是 Date，会被记为日期单元格（已知限制）。

生产调用把同一份 `rawRows` 同时传给 `buildExcelTabularData(formattedRows, rawRows)` 的两个参数；当前没有另外读取一份格式化显示值。百分比格式会被识别（只看表头以下前 1,000 行，`EXCEL_FORMAT_SAMPLE_ROWS`；跳过标题行时取样起点跟着新表头走），货币等其他格式仍不读取。

**输入 / 输出**

- 输入：Excel `File`；多工作表时还包括用户选择的 `sheetName`；换工作表时是留下的文件字节和点的那张表。
- 中间输出：一张表的 `readExcelSheetTable()` 结果；多工作表时 `state.pendingExcel` / `state.keptExcel` 里的文件字节。
- 最终输出：唯一、非空文本字段数组，以及由无原型对象组成的行数组。
- Date 对象被规范为 UTC 日期字符串；string、number、boolean 和 bigint 被转成字符串。

**与其他模块的关系**

- File Input & Parsing 负责路由和读取。
- UI Rendering 管理工作表选择面板及错误状态，以及侧栏和上传页的换工作表列表（`renderSheetSwitches()`）。
- 成功选择后调用 `commitTabularData(..., sheetName)`，后续 profiling、统计和渲染与 CSV 完全共用。

当前一次只分析一个工作表，不合并多表。表头默认是第一个非空行；它通不过表头校验时，按上文“表头行检测”在前 10 行内跳过标题行、说明行（含合并单元格的标题）和空行。自动选的表头必须是唯一、非空的文本；多行表头、数值表头、识别不出的标题区出选表头的面板（v4.5.0，见“选表头（v4.5.0）”）。v3.2.1 起不保存工作簿：工作表多于一张的文件只留文件字节（见下文“换工作表（v3.2.1）”），解析仍在主线程完成。

### 换工作表（v3.2.1）

文中 R1–R16 是 v3.2.1 审查后处理的编号，原文在项目的计划文档里，不在仓库中。

- **做什么**：工作表多于一张的 Excel 导入后，不用重新上传就能换到同一文件的另一张。侧栏在文件名下面写“工作表：订单（共 4 个）” / “Worksheet: Orders (4 in this file)”（`formatSheetLine()`，`#sidebarSheetLine`；这时 `#sourceName` 只写文件名），下面有“换一个工作表” / “Change worksheet”按钮；上传页在“回到「…」的分析”旁边有同一个按钮，只跟着“回到”出现。点开是这个文件的全部工作表，当前那张标“正在分析” / “Current”（`SHEET_SWITCH_OPEN_NOW`，R4），点另一张就换过去，不弹确认。两处是同一套标记（id 前缀 `sidebar` / `upload`），由 `renderSheetSwitches()` 一起画：`renderSidebar()` 末尾调用它（所以切换语言时也重画，列表开合和提示都保留），`showUploadPage()` 和 `returnToAnalysis()` 也调用它；上传页的按钮隐藏时，它的列表收起、提示清空。列表里的按钮显示表名，但只用 `data-sheet-index`（在文件里的序号）标出是哪一张，属性里不放表名。单表 Excel 和 CSV 没有这两个按钮，侧栏仍是“文件 · 表名”；顶栏、导入消息和报告不论几张表都写“文件 · 表名”。
- **说明句和提示（R3）**：列表**上面**是“换表会重新分析那张表，现在的筛选、不计入分析、按空值处理和改过的字段类型都不会保留。” / “Switching analyzes that worksheet from scratch: the filter, excluded rows, cells treated as blank and column types you changed here are not kept.”（`sheetSwitch.note`），先看到再点（放在列表下面的话，30 张表时要滚动才看得到）。读表提示和报错写在列表**下面**（`#sidebarSheetMessage` / `#uploadSheetMessage`，`role="status"`，经 `writeOneOffMessage()`，切换语言时重写）。
- **读一张表（R1）**：第一次导入和换表都用 `readExcelSheet()`，表名由 `readExcelSheetNames()` 用 `bookSheets: true` 读（见上表）。只读一张和整本读时 `readExcelSheetTable()` 的结果和报错原文逐字相同（测试比了 stage3 的 4 个 xlsx、`excel-import-test.xlsx` 的 4 张和 7 张自造的表，中英文；审查时比过 92 张）。代价是单表文件也先读一次表名，`XLSX.read` 从 1 次变成 2 次（21 MB 的文件约多 0.2 s，+3.4%），已接受。调用次数有护栏：单表 2 次；多表出选表面板时 1 次（只读表名），选表后共 2 次；换表 1 次，换到读不了的表也是 1 次；CSV 0 次。
- **留字节，不留工作簿，不留 File**：解析后的工作簿约是文件的 7 倍（Edge 实测：1.06 / 18.3 / 23.5 / 23.1 MB 的文件多占 +6.6 / +116 / +164 / +158 MB JS 堆）。File 对象在磁盘上的文件改过之后（只改了修改时间也算）再读会报 `NotReadableError`，文件删掉后报 `NotFoundError`。所以只对工作表多于一张的文件留下 `readFileAsArrayBuffer()` 读到的那个 ArrayBuffer（`state.keptExcel = { bytes, fileName, sheetNames }`，最多 25 MB，在 JS 堆外）；等选表时的 `state.pendingExcel` 也只存字节。改过磁盘上的文件之后仍能换表，用的是导入时的内容。换表时旧分析和新表的解析结果会同时在内存里，但实测（C-max.xlsx 汇总 → 明细，R16）峰值不高于重新上传选那张表。
- **读表提示（R5）**：第一次导入选表后、侧栏换表、上传页换表都先写“正在读取并分析工作表「X」...” / “Reading and analyzing the worksheet “X” ...”（`formatSheetReading()`），`yieldToBrowser()` 让出一帧让它画出来，然后同步读表、分析；读和分析之间不再让出。读表期间 `setImportBusy(true)`：页面是加载中，两个语言按钮禁用（`isLanguageSwitchLocked()`），列表带 `aria-busy="true"`。列表里的按钮不禁用（禁用正在聚焦的按钮会丢焦点），`switchExcelSheet()` 自己不理会加载中的点击。
- **先读后换**：`switchExcelSheet(sheetName, place)` 在这几种情况下直接返回：不是留下的表名、就是当前那张、正在加载、正在等选表。否则写提示、让出一帧，回来先确认这期间没有开始别的导入（`activeImportId` 没变、`state.keptExcel` 还是同一份），再 `readExcelSheet()`。
  - 读失败：当前分析一点不动，报错写在点的那个列表下面，焦点回到点的那一项（`focusSheetSwitchItem()`）。在上传页失败就留在上传页，“回到「…」的分析”照样能用，回去还是原来那张表。
  - 读成功才 `beginImport()`（清掉旧分析和 `state.keptExcel`，字节还在局部变量里），`importExcelSheet(…, kept)` 在提交前把字节放回 state。提交里出现意外异常时走 `showError(errorMessageBuilder(error), importId)`：重置、解除加载中、显示报错（R11）；第一次导入选表的那条路径也一样。
  - 结果和重新上传、选那张表完全相同：筛选、不计入分析、按空值处理、改过的字段类型、问题行查看区、写法统一检查和自定义分析都清空，打开第一个模块（v3.4.0 起是“体检结果”，之前叫“数据概览”），焦点在它的标题上；1100 px 以下盖在内容上的侧栏随之关上（1100 px 以上侧栏在内容旁边，保持展开）。
- **键盘（R13）**：Escape 收起列表、焦点回按钮，并且 `stopPropagation()`，所以盖在内容上的侧栏要再按一次 Escape 才关。不做方向键。
- **样式**：640 px 以下（手机侧栏）列表不限高，让侧栏整体滚动，不出现滚动套滚动（R6）；641 px 以上限高 40vh。手机侧栏里“换一个工作表”和“换一个文件”并排，按钮上的展开箭头不会被挤没，文字放不下就折行（R12）。上传页的“回到「…」的分析”在长文件名、长表名时折行，可以在任意字符处断开，折行后左对齐；短名时外观和以前相同（R9）。
- **生命周期**：`resetAnalysisState()` 清空 `state.keptExcel`，并经 `clearSheetSwitches()` 清掉工作表一行、两个按钮、两个列表和它们的提示。导入别的文件、使用示例数据、导入出错都经过它。
- **导出文件名（R2、R2b）**：多表文件的五种导出（报告、当前分析的行、写法统一的表、改动清单、问题行）在原文件名后加“_表名”，如 `2025上半年订单_订单_当前分析_20261123.csv`、`2025上半年订单_订单-20261123-143005.html`。
  - 都经 `buildLabeledFileName()`，原文件名和表名两段都可以截，每次截最长的那段，工具加的词不截。
  - 表名那一段先 `trim()`，trim 后为空就不加，名字和单表时相同。
  - 判断用 `isMultiSheetSource()`（有 `state.keptExcel`）和 `getSheetFileNamePart()`，开头两段由 `getSourceFileNameParts()` 给出（`report.js`）。
  - 单表 Excel 和 CSV 的报告、当前分析的行仍走原来的 `sanitizeFileName()`，五种名字都和 v3.2.0 逐字节相同（测试用 21 个刁钻原名钉住）。
- **工作表的种类（R7）**：隐藏和深度隐藏的工作表和选表下拉框一样照常列出，不标注；图表页、宏表选了会报“为空”，已接受。SheetJS 读 `.xls` 时不理会 `sheets` 选项，换表仍读整个文件（结果相同，只是慢）。`.xls` 里有两张同名的表时（Excel 不允许，只有第三方工具会写出），已知不处理。
- **已知问题**：
  - **半个代理对（R15）**：报告和当前分析的行的文件名里可能有半个代理对。条件是原文件名超过 80 个 UTF-16 单位、第 80 位正好落在 emoji 中间，因为 `sanitizeFileName()` 用的是 `slice(0, 80)`。这是 v3.2.0 已有的问题，这一版为了让单表和 CSV 的文件名逐字节不变没有修，测试照原样钉住。多表文件走 `buildLabeledFileName()`（按码点截），没有这个问题。v4.1.0 起全部文件名都走 `buildLabeledFileName()`，`sanitizeFileName()` 去掉了，这个问题也没有了。
  - **让出那一帧里点“换一个文件”**：在侧栏换表时，如果在读表前让出的那一帧里点了“换一个文件”，上传页上不会有“回到「…」的分析”（那时还在加载中）。如果这次换表又失败，就回不到原来的分析，只能重新上传。读表本身是同步的，读的时候的点击会排到读完以后，那时“回到”会正常显示，所以只有那一帧（约 16 ms）碰得到。已知，不修。

## 5. Field Profiling & Type Detection（字段画像与类型识别）

**主要职责**

- 基于原始行建立每列画像。
- 自动识别 `id`、`date`、`numeric` 或 `category`。
- 保存日期解析策略、数值格式和转换失败数量。
- 支持手动改类型和改回自动识别；“不检查这一列”（`ignore`）只由用户选择。v4.2.0 起没有草稿，点一下就生效。

**主要函数**

| 函数 | 职责 |
| --- | --- |
| `buildColumnProfile(field, rows, numberFormatHint, blankKeys, fixedDateOrder)` | 生成完整 profile；第三个参数可选，是 Excel 导入时该列的格式提示（目前只有 `"percent"`），CSV 不传；第四个参数可选，把这几种写法当成空的来判断，只有 `readFieldWithBlanks()`（“按数字读”，v4.3.0）传；第五个参数是改数据时固定的日 / 月顺序 |
| `inferFieldTypeKey(field, counts)` | 按下面的优先级从非空数、唯一值数、数值数和日期数得出自动类型；`buildColumnProfile()` 和疑似缺失值的预估共用 |
| `isIdFieldName(field)` | 根据英文边界、常见实体后缀和中文编号语义识别 ID 名称；整个字段名等于序号、行号、行序号、index、idx、No.、Row No.、Row No 或 `#`（不区分大小写），以及以"中文字符 + ID"结尾（如 学生ID、客户 ID）的名称也判为 ID。v3.3.0：英文的 number、no（含 No.）只在是最后一个词（前面是空格、`_` 或 `-`）或整个字段名时算（Order No、Invoice Number 算，Number of employees、No Show 不算）；字段名里有单独的词 yes 时（`ID_NAME_YES_WORD`，如 Smoker Yes No）结尾的 no 不算。id、uuid、guid、code、key 不变（Key metric 仍算）。已知误判：Total Number、Pages number 仍判 ID（R9） |
| `buildDateStrategy(field, values)` | 从整列建立 none / DMY / MDY / conflict 和 year-only 策略 |
| `toDate(value, strategy)` / `buildUtcDate()` | 严格解析并验证真实日历日期。三个日期匹配器（`matchYearFirstDate()`、`matchDayOrMonthFirstDate()`、`matchChineseDate()`）把时间后缀放在最后一个捕获组（没写时间为 `""`，v2.10.0），英文日期由 `readEnglishCalendarDate()` 返回 `{ date, hasTime }`、`parseEnglishCalendarDate()` 只取日期；`dateTextHasTime()` 按 `toDate()` 走的那条路径判断有没有写时间（或时区）。`formatIsoDate(date)` 把读出的日历日写成 `YYYY-MM-DD`，Excel 日期单元格的读取和标准化导出共用。v3.3.0：三个匹配器的正则是模块常量 `YEAR_FIRST_DATE_PATTERN`、`DAY_OR_MONTH_FIRST_DATE_PATTERN`、`CHINESE_DATE_PATTERN`（不再每次 `new RegExp`），共用的时间后缀 `DATE_TIME_SUFFIX_PATTERN` 多一个 12 小时制分支（小时 1–12，AM / PM / a.m. / p.m.，不分大小写，只跟在空格后面，`T` 后面只收 24 小时制，R5）；`DAY_OR_MONTH_FIRST_DATE_PATTERN` 的年可以是两位，`matchDayOrMonthFirstDate()` 只在分隔符是 `/` 时收两位年份；英文日期的日可以写序数（1st、2nd、3rd、4th…，后缀要对），Excel 的 `d-mmm-yy`（5-Mar-25）由 `EXCEL_SHORT_DATE_PATTERN` 认出；两位年份经 `fullYearOf()` 补成四位（00–29 → 2000–2029，30–99 → 1930–1999，和 Excel 相同），`buildDateStrategy()` 判断日月顺序时也用它 |
| `toNumber(value, strategy)` | 不带策略（或策略没有开关）时就是 `toPlainNumber(value)`：解析普通数值、科学计数、规范千分位、货币、会计负数和百分比；带策略时另外读单位、万/亿和全角数字，见“数字策略” |
| `detectNumericFormat(values, strategy)` | 只有所有可转换值（按字段的数字策略）都带 `%` 时标记为 percent，策略开了全角时 `％` 也算；Excel 列在 `detectNumericFormat` 为 `"number"`、但格式提示为 `"percent"` 时，`buildColumnProfile` 也标记为 percent |
| `countFieldConversionFailures()` | 取得指定字段按数值或日期解释时的失败数量 |
| `changeFieldType(field, typeKey, { place, focus })`（v4.2.0） | 改类型的唯一入口：正在编辑的格先收尾，攒着改时先重新体检，再判断、更新 profile 和手动类型记录、触发重建（见“做减法（v4.2.0）”） |
| `applyFieldTypeChange(change)`（v4.2.0） | 上面那一步里真正改的部分：`profile.typeKey`、转换失败数、`state.manualFieldTypes`，然后 `rebuildAnalysisFromProfiles()` |
| `restoreAutomaticFieldTypes()` | “全部恢复”：手动改过的列一起恢复 `inferredTypeKey`、清掉它们的手动类型记录；只管没去掉的列（`listManualFieldTypes()`） |

自动识别按以下优先级执行：

1. 字段名符合 ID 语义；或非空值至少 12 个、唯一率至少 98%，且数值率和日期率均低于 70%。v4.6.0：名字是邮编的列在这之前就定为文字。
2. 日期转换成功率至少 80%。
3. 数值转换成功率至少 80%。v4.6.0：因为币种或 % 没读的格也算数字；其中像号码的列是编号或文字，没有哪种币种占多数的列是文字（见“更多检查（v4.6.0）”）。
4. 其他字段归为分类。

唯一率、日期转换率和数值转换率都以非缺失值数 `nonMissingCount` 为分母；缺失值不计入转换失败。像是空值的写法算非空值（v4.3.0 起没有“确认”，见“疑似缺失值”）。

每个 profile 包含：

- 字段名、自动类型和当前应用类型。
- 总数、非空数、缺失数和缺失率。
- 唯一值数量和唯一率。
- 能转成数值和日期的个数（`numericCount`、`dateCount`）、数值率、日期率、日期策略和数值格式。
- 数字策略 `numberStrategy`、按策略才能读成数字的值的统计 `numberReadings`，以及“像是数字的文本列”用的计数 `numericLooking`（见“数字策略”）。
- 最多 3 个去重后的示例值。
- 数值与日期两种解释下的转换失败数（`conversionFailuresByType`）和各自最多 3 个去重后的失败样例（`conversionFailureSamplesByType`）。
- 当前类型对应的 `conversionFailureCount` 与 `conversionFailureSamples`；文字、编号和不检查的列均为 0 与空数组。`applyFieldTypeChange()` 改类型时通过 `countFieldConversionFailures()` 与 `getFieldConversionFailureSamples()` 同步更新。

**输入 / 输出**

- 输入：单个字段名和原始 `rows`。
- 输出：profile 对象。`buildColumnProfile()` 本身不写状态，由 `commitTabularData()` 汇总后写入 `state.profiles`。
- 人工类型修正只改变 profile；原始单元格不会被转换或覆写。统计时无法安全转换的非空值会被跳过。

**与其他模块的关系**

- `commitTabularData()` 为每个字段调用 `buildColumnProfile()`。
- Data Quality 和 Statistics 都以当前的 `typeKey` 为准。
- 改类型会调用 `rebuildAnalysisFromProfiles()`，重新计算质量异常值和统计。
- Report Export 同时记录自动类型和最终应用类型。

### 数字策略（v2.5.0）

“2200元”“1.2万”“１２３”这类写法按字段读成数字。每个字段有自己的数字策略，决定这一列认哪个单位、认不认万/亿、要不要把全角数字转成半角；不带策略时 `toNumber(value)` 和 v2.4.0 逐值相同。

- **匹配形式**（`parsing.js` 的 `matchNumberWithUnit()`）：去首尾空格、按需全角转半角之后，整格是“可选正负号 + 数字（普通、千分位或 .小数）+ 可选万/亿 + 可选空白 + 可选单位”，并且万/亿和单位至少有一个。数字和万/亿之间不允许空白。`￥2200元`、`(2200元)`、`1.2 万`、`2200元/件` 都不匹配，照旧算转换失败。v3.3.0：正则 `NUMBER_WITH_UNIT_PATTERN` 前面多一个可选的货币代码（`ENGLISH_CURRENCY_PREFIXES`：USD、US$、EUR、GBP、JPY、CNY、RMB、CAD、AUD、HKD、CHF、INR、SGD，`USD 200`、`USD200`、`US$200`），前后不能同时有单位；英文单位后面可以多一个点（`5 lbs.`），中文单位和 kg、cm、mm、km 不收这个点。`1.2K`、`3.4M`、`$1.2M`、`72°F`、`1,234.50 CR` 不匹配。
- **单位白名单**（`NUMBER_UNITS`，长写法在前）：元；kg、克、千克、公斤、斤、吨；件、个、箱、台、人、次；秒、分钟、小时、天；米、cm、mm、km；岁。拉丁字母不区分大小写，比较时统一小写。不收 g（4G / 5G、8G / 16G 不是克）、m（米还是分钟）、分（分数、分钱还是分钟），也不收块、楼、层、号、号线、年、月、期、班、名、页、张、瓶、包等。v3.3.0 加英文一组 `ENGLISH_NUMBER_UNITS`（拼写 → 规范名，单数、复数、缩写是同一个单位）：货币代码 USD、EUR、GBP、JPY、CNY（rmb）、CAD、AUD、HKD、CHF、INR、SGD；pcs（pc、piece、pieces）、units（unit）；lb（lbs）、oz；hours（hour、hrs、hr）、minutes（minute、mins、min）、days、weeks、months、years（yrs、yr）；miles（mile）、ft（feet）。只收两个字母以上的整词，不收 h、s、d、k、in、mi。`NUMBER_UNIT_SPELLINGS` 是中英文全部拼写按长度降序（“hours”不会读成“hour”加“s”），`escapeNumberUnitText()` 给正则转义 `$`。`matchNumberWithUnit()` 返回的 `unit`：中文单位和 kg 等仍是小写原文，英文单位和货币代码是规范名（USD、pcs、hours…），所以 `numberStrategy.unit` / `units` 的键、字段标签“Amount（USD）”都用规范名，用户写的 `usd`、`Usd` 也显示成 USD。**货币不换算**：`5,400 USD` 和 `$900` 同列时 `$900` 走 `toPlainNumber()`，不算单位，不冲突；`200 USD` 和 `200 EUR` 同列是单位冲突，整列都不读。
- **策略怎么定**（`buildNumberStrategy(values)`）：`buildColumnProfile()` 用本字段的非缺失值算出 `{ unit, unitConflict, units, allowMagnitude, fullwidth }`（v4.6.0：币种或 % 混用时另有 `currency`、`currencies`、`percent`，见“更多检查（v4.6.0）”）。只看“像数字的值”（符合上面匹配形式的值），不按占整列的比例算：一列名字里只要有一个“3人”，单位就是“人”，能不能判为数值仍由 80% 阈值决定。所有匹配到的值只出现一种单位时采用它；出现两种及以上（含 kg 和千克这种同义不同写法）时不采用任何单位，`unitConflict` 为 `true`，`units` 保留各单位的个数，不做单位换算。出现过万/亿就 `allowMagnitude`；有全角写法转半角后能转换就 `fullwidth`。`hasNumberStrategySwitch()` 在 `unit`、`allowMagnitude`、`fullwidth` 至少有一个时为真。
- **读取顺序**（`toNumberWithStrategy()`）：去首尾空格 → 策略开了全角时按固定字符表转半角 → 先用 `toPlainNumber()`（所以 `￥15,007`、`12.5%` 照常读）→ 再用 `matchNumberWithUnit()`，单位必须等于策略的单位、万/亿必须被允许。
- **全角**：`FULLWIDTH_NUMBER_CHARS` 只转 ０–９ 和 `，．－＋％`，不用 NFKC，所以“①”“²”不会变成数字。只在带策略、并且策略开了全角的路径上转。
- **万、亿**：`shiftDecimalNumber()` 去掉千分位后把小数点右移 4 / 8 位再 `Number()`，不做浮点乘法：`0.07万` = 700、`1.15亿` = 115000000、`-0.5万` = −5000，结果都是精确整数（直方图的“小范围整数按值计数”依赖这一点）。
- **存放**：策略存在 profile 的 `numberStrategy` 里，不是独立的 state，不用加进 `resetAnalysisState()`。导入时随 profile 新建；字段配置和“恢复自动识别”只改 `typeKey`，profile 对象不换；改数据时改到的列由 `rebuildFieldProfile()` 完整重建。手动把字段改成数值时策略自然生效：`conversionFailuresByType.numeric` 对所有字段都按策略算。
- **契约 17 的前提**：`PLACEHOLDER_VALUES` 的每个写法及其全角形式，在任何数字策略下（v3.3.0 起含每个英文单位的策略，护栏的策略列表随之加长）都不能被转换，也不给策略提供单位、万/亿或全角证据。所以清空这些写法不会改变策略。策略不能改成按比例算，否则确认会改变分母、进而改变策略，捷径就失效。
- **统计**：profile 的 `numberReadings = { unitCount, unitSamples, magnitudeCount, fullwidthCount }` 只统计 `toPlainNumber()` 读不了、按策略才读成数字的值：按单位读取的个数和最多 3 个样例、按万/亿换算的个数、全角写法的个数。
- **调用点**：分析和质量口径都按字段的策略读数字。
  - `buildColumnProfile()` 和 `detectNumericFormat()` 直接用刚算出的策略（导入时 profile 还没进 `state.profiles`）。
  - stats.js：`countInvalidNumericValues()`、`buildNumericStats()`、`buildDateChartTrend()`、`buildMetricDateTrend()`、`groupNumericFieldByCategory()`、`buildDateTrend()`（目前只被传空的 numericField，这一行走不到）、`getNumericValues()`。
  - app.js：`filterRowsByConfig()`，和设置筛选面板范围的 `getNumericValues()` 同口径。
  - quality.js：转换失败的两个兜底 `countConversionFailuresForValues()`、`getFieldConversionFailureSamples()`。
- **保持不带策略的三处**：
  - 表头检测（`importer.js` 的 `isHeaderTextValue()`、`vetoesHeaderCandidate()`，含 `mostly(toNumber)` 的函数引用）：按行判断，还没有字段，也没有策略；契约 15 要求第一行通过校验的文件完全走原来的路径。残留见“表头行检测”。
  - CSV 导出的公式中和（`report.js` 的 `sanitizeCsvExportValue()`）：只有能读成普通数字的负数才不加 `'`；`-2200元` 以 `-` 开头，带策略会被当成合法负数，导出后在电子表格里可能被当成公式。全角的 `－５` 不以 ASCII `-` 开头，本来就不加。
  - 启动自检（`script.js` 的 `typeof toNumber`）：只检查 parsing.js 是否加载。
- **性能做法**：调用点在循环外取一次转换函数（`getFieldNumberParser(field)`，或已有 profile 时 `getNumberParser(profile.numberStrategy)`），循环里只调它，逐值的路径上不调 `getFieldProfile()`；策略没有开关时取到的就是 `toPlainNumber` 本身。`parseFieldNumber(field, value)` 只给零散的单值调用。10 万行 × 5 列和 × 20 列、不带单位的 CSV 完整导入与 v2.4.0 相差约 0.5%–1.4%；同样 10 万行 × 5 列、其中两列全部带单位时约 7.4 s（v2.4.0 把这两列判成分类，约 4.6 s；Node 内测量）。
- **像是数字的文本列**：已应用类型为分类的字段（忽略的字段不是分类，自然不算），把缺失值和所有疑似缺失值写法都排除在分子、分母和样例之外；排除后非空至少 `NUMERIC_LOOKING_MIN_VALUES`（5）个，按策略的数值率不低于 `NUMERIC_LOOKING_MIN_RATIO`（0.5）、低于 `NUMERIC_LOOKING_MAX_RATIO`（0.8，即自动判为数值的阈值）时提示，列最多 3 个转不了的样例（按第一次出现）。只提示，不改类型，不计入 pill。
  - 计数在 `buildColumnProfile()` 已有的循环里顺带记下（profile 的 `numericLooking = { valueCount, numericCount, samples }`）。疑似缺失值写法从不能转换，所以只有转换失败的值才调用 `placeholderKey()`。
  - `buildNumericLookingSummary(profiles)` 按已应用类型从 profile 汇总，结果 `[{ field, valueCount, numericCount, ratio, samples }]` 存在 `state.numericLooking`。`commitTabularData()` 和 `rebuildAnalysisFromProfiles()`（改类型、全部恢复都经过它）整体替换，`resetAnalysisState()` 清成 `[]`，筛选不重算。
- **字段标签**：`format.js` 的 `formatFieldLabel(field)` 在字段读成了某个单位时写成“金额（元）”；字段名 NFKC + 小写后结尾已经是 `…u`、`…(u)`、`…[u]`、`…【u】`、`…/u`、`…_u`、`…-u`、`… u` 时不重复加，拉丁单位要求前面不是字母（“bag”不算含 kg）。`numericAxisLabel()` 给图表 y 轴加“（元）”，和“（百分比）”同时出现时单位在前。加在：统计表、质量页异常值表、数值分布图、日期趋势图、自定义分析的摘要卡 / 表 / 图（标题、dataset label、y 轴）。不加：下拉框（value 必须是原字段名）、缺失值检查表、疑似缺失值区、ID 重复区。`state.rows`、数据区和 CSV 导出保留原值。
- **质量页**：空值检查之后、像是空值的写法之前有两个静态小节，`#numberConversionSection` / `#numberConversionDetails`（“按单位读取的数字”）和 `#numericLookingSection` / `#numericLookingDetails`（“像是数字的文本列”），默认 `hidden`。`renderNumberNoteSection()` 在 `renderQuality()`“没有数值字段时提前 return”之前写入，每个字段一行，没有内容时整节隐藏。
  - “按单位读取的数字”来自 `buildNumberConversionSummary(profiles)`：未忽略、并且策略有开关或单位冲突的字段，`[{ field, unit, unitCount, unitSamples, magnitudeCount, fullwidthCount, conflictUnits }]`。`formatNumberConversion()` 写成“「金额」：按"元"读取了 2 个值（2200元、3500元）”，有的部分才写，用“；”连接：“按万/亿换算了 N 个值”“N 个全角数字已按半角读取”；单位冲突时写“同时出现 kg（5 个）和 千克（1 个），没有按单位读取，这些值不能读成数字。”，各单位按个数降序，个数相同按第一次出现。冲突字段常常是分类或 ID，所以不说“算作认不出的数字”。v3.3.0（R2）：已应用类型不是数值的字段（片名“127 Hours”、机场代码里的一格“5cm”）只保留单位冲突那一句（`conflictUnits`），“按单位读取了 N 个值”、万/亿、全角都不写，没有冲突就不列；数值字段不变。冲突句是一列读不成数字、变成分类或 ID 时唯一的解释，所以留着。页面和报告共用这个函数。
  - “像是数字的文本列”来自 `state.numericLooking`，`formatNumericLookingHint()` 写成“「楼层」：去掉空值和像是空值的写法后，5 个值里有 3 个能读成数字（60.0%），其余的如 B1、B2。如果这一列应该是数字，请修正这些值，或在字段配置里把类型改成数值。”，百分比用 `formatPercent()`。
  - 不新增 pill。
- **报告**：快照新增 `fieldTypes[i].numberUnit`（无单位为 `""`）、`quality.numberConversions`（`buildNumberConversionSummary()` 的结果）和 `quality.numericLooking`（`state.numericLooking` 的副本）。`normalizeReportSnapshot()` 对旧快照补 `""` 和 `null`。报告在“各字段空值情况”之后、“像是空值的写法”之前加“按单位读取的数字”和“像是数字的文本列”两节，文字和质量页相同，经 `escapeHtml()`；列表为空或快照为 `null` 时整节不输出。报告摘要只列问题的计数：有“像是数字的文本列：N 个字段”（N > 0 时追加在质量摘要句末尾），没有“按单位读取”。报告从快照渲染，字段标签由 `buildReportFieldLabeler()` 按 `fieldTypes[].numberUnit` 生成；`dateTrends[].summary` 这类写进快照的字符串在 `buildReportData()` 时就带上单位。
- **已知限制**：字段名写“万元”、值又写“1.2万”时，值按元换算成 12000，不做特殊处理；标签按上面的结尾规则生成，“金额（万元）”显示为“金额（万元）（元）”，“金额万元”结尾是“元”，不再加。会计格式里单独的“-”仍是第二档疑似缺失值，不当 0。v3.3.0：货币符号后只有一个横杠（`$-`、`$ -`、`€-`、`￥-`）读成 0、写法统一的表写成 `0`，`$(1,200.00)` 读成 −1200、写成 `-1200.00`，`$(0)` 写成 `0`（`toPlainNumber()` 和 `plainNumberTextOf()` 同口径）；货币代码后的横杠（`USD -`、`US$ -`）不读。一列混进第二种单位（kg 列里几格 lb）整列都不按单位读，“认不出”的数可能从几个跳到几千个；值又互不相同时这一列可能被判成 ID，冲突句说明原因。

## 6. Data Quality（数据质量）

> v4.4.0 起没有“数据质量”页：检查规则、函数和报告照旧，结果在“数据体检”的卡片和“其他发现”、数据表的跳转条、报告的质量部分里看。下面 v2.x、v3.x 小节里以“**质量页**”“**查看区**”“**入口**”开头的条目是当时的页面，里面的元素 id 和 `render…Details()` 函数已经没有了，见“合并体检页（v4.4.0）”的对照表。

**主要职责**

- 统计每列缺失值和缺失率。
- 识别完全重复行。
- 检查当前类型为 ID 的字段有没有重复值，并给出文件行号。
- 列出 N/A、— 这类像是空值的写法。在数据体检里可以一起改成空，也可以点“不用改”（v4.3.0）。
- 对当前确认的数值字段执行 IQR 异常值检测。
- 消费由 File Input & Parsing 生成的 CSV 解析警告，以及由 Field Profiling 生成的缺失和转换失败信号。
- 列出每个质量计数背后的行（问题行），见下文“问题行”。
- 保持体检、跳转条、导出和报告用同一份判断。

**主要函数**

- `isMissing(value)`：`null`、`undefined` 或 trim 后空字符串均视为缺失。字符串的首字符明确不是 `trim()` 会去掉的字符时直接判为非缺失，不再调用 `trim()`（v2.6.1）：`trim()` 只去掉 U+0009–U+000D、U+0020、U+00A0、U+1680、U+2000–U+200A、U+2028、U+2029、U+202F、U+205F、U+3000、U+FEFF 这 25 个字符，所以码元大于 32、不是 U+00A0，且小于 U+1680 或大于 U+3000（U+FEFF 除外）的首字符都能保证结果非空；其余首字符照旧走 `trim()`；`toPlainNumber()` 对 15 位以内的纯 ASCII 数字串同样直接返回 `Number(raw)`，位数上限保证结果有限。两处结果与原逻辑逐值相同。分析、质量和导入都用它：像是空值的写法不算缺失（v4.3.0 前确认过的写法另由 `isMissingOrConfirmed()` 算缺失）。
- `countDuplicateRows(rows, fields)`：统计每组首次出现之后的重复记录数。
- `buildExactRowKey(row, fields)`：区分 absent、undefined、null、值类型和值字符串。
- `findRepeatedRowIndexes(rows, fields)`（v3.1.0，取代 `deduplicateRows()`）：返回每个精确重复组第一行之外的那些行的下标（升序），不改写原数组。
- `buildNumericStats(rows)`：同时生成 Q1、Q3、IQR 边界和异常值数量。
- `getQualityNumericStats()`：返回质量检查用的数值统计：没有不计入的行时是整份 `state.rows` 的 `state.qualityNumericStats`，有的时候是质量层里计入的行的统计（v3.4.1）。
- `buildIdDuplicateSummary(rows, fields, profiles, getRowNumber, …)`：ID 字段重复值，见下文“ID 字段重复值”。
- `countListedIdDuplicateFields(idDuplicates)`：逐值列出了重复值的 ID 字段数，报告摘要用。
- `buildPlaceholderSummary(rows, fields, profiles, getRowNumber)` / `countPendingPlaceholderFields(entries)`：像是空值的写法和有这种写法的字段数，见下文“疑似缺失值”。
- `groupIdValueIndexes(rows, field)` / `sortIdDuplicates(indexesByValue)`：ID 字段按值分组（值按首次出现）和重复值的排序（出现次数降序、同次数按首次出现；报告和“其他发现”展开的列表都是这个先后），`buildIdDuplicateSummary()` 和问题行共用。
- `listProblemCategories()` / `listProblemRows(category)`：问题行，见下文“问题行”。
- `findTotalLabelRows(rows, fields)` / `checkSuspectedTotals(rows, fields, profiles, getRowNumber, labelRows)`（v3.3.0，返回 `{ totals, labelRowCount }`）/ `buildSuspectedTotalSummary(rows, fields, profiles, getRowNumber, labelRows)`（签名和返回的数组不变，只取 `.totals`）：疑似合计 / 小计行，见下文同名一节。
- `buildFormulaErrorSummary(rows, fields, getErrors, getRowNumber)`：公式错误单元格，见下文同名一节。
- `buildDateStyleSummary(rows, profiles, getDateCells, getRowNumber, scans)` / `buildConstantFieldSummary(profiles)` / `buildLookAlikeSummary(rows, profiles, scans)`：日期写法混用、常量列、写法细节不同的值，见下文“格式一致性”。
- `refreshProblemCategories()`（`app/refresh.js`，v4.4.0）：把 `listProblemCategories()` 的结果写进 `state.problemCategories`，给跳转条的下拉框用。它排在原来 `renderQuality()` 的位置；`renderQuality()` 和它调用的各个小节 renderer 随质量页一起去掉了。

异常值规则为：

```text
lower = Q1 - 1.5 × IQR
upper = Q3 + 1.5 × IQR
```

只有严格小于下界或大于上界的有效数值才计为异常值。

**输入 / 输出**

- 输入：原始 `state.rows`、完整 `state.fields` 和当前已应用 profiles。
- 输出：`totalMissing`、`duplicateRows`、`idDuplicates`、`placeholders`、`numericLooking`、`qualityNumericStats` 和 `problemCategories`。这一章不画页面。
- 读取时有疑问的行是数据体检的一张卡片，条数和涉及的行数在载入说明里，也进入报告的摘要计数。转换失败（认不出的数字或日期）显示在卡片、类型菜单（“N 格认不出”）、统计卡片和报告字段类型部分。
- 统计表口径不同：`buildNumericStats(rows)` 为每个数值字段记录 `invalidCount`（计入的行中非缺失但按字段的数字策略读不成数字的个数）；有效值为 0 的字段仍不进入统计表。

**与其他模块的关系**

- 初始质量计算发生在 `commitTabularData()`。
- 改类型以后，`rebuildAnalysisFromProfiles()` 会按原始行重新计算哪些字段参与数值异常检测，并在开头重算 `idDuplicates` 和 `placeholders`。
- 报告质量部分使用相同的原始范围。
- 缺失总数和原始重复数按全部导入字段计算；字段后来设为 `ignore` 不会把它们从原始质量口径中移除。

需要区分两个重复口径：

- `state.duplicateRows` 使用全部原始字段和原始行。

### ID 字段重复值（v2.3.0）

`buildIdDuplicateSummary()` 检查当前已应用类型为 ID（`typeKey === "id"`）的每个字段，和整行重复互相独立：

- **范围**：原始 `state.rows`，不随筛选变化。`commitTabularData()` 在算完 profile 和重复行之后计算，`rebuildAnalysisFromProfiles()` 开头重算（“应用字段配置”和“恢复自动识别”都会经过它），所以手动改成 ID 的字段也查，改成其他类型或忽略的不查。`resetAnalysisState()` 把 `state.idDuplicates` 清成 `[]`，每次提交整体替换。
- **比较**：值经 `normalizeValue()` 归一（去首尾空格，区分大小写，不做全角半角归一），归一后为空的缺失值不参与。显示用归一后的值。Excel 单元格在导入时已转成字符串，数字 1012 和文本 "1012" 是同一个值；用数字格式显示成 001012 的数字仍按原始值 1012 比较和显示。N/A、— 这类疑似缺失值没确认时不算缺失，重复出现时会被列为重复值；确认按缺失处理后不再参与比较（第 5 个参数 `confirmations`，默认没有确认）。
- **结果**：按 `state.fields` 的顺序，每个 ID 字段一项 `{ field, nonMissingCount, distinctCount, uniqueRatio, mostlyRepeated, duplicateValueCount, values }`。`values` 里每项是 `{ value, count, rowNumbers, identicalRowCount, identicalGroupCount }`。
- **疑似非唯一**：非空值至少 `ID_MOSTLY_REPEATED_MIN_VALUES`（12）个、且唯一率（不同值数 ÷ 非空数）低于 `ID_MOSTLY_REPEATED_UNIQUE_RATIO`（0.5）时，`mostlyRepeated` 为 `true`，`values` 为空，界面改为提示（`formatMostlyRepeatedIdHint()`）。按唯一率规则自动判成 ID 的字段，导入时唯一率至少 98%，不会落入这一类。
- **列出规则**：重复值按出现次数从多到少排，次数相同按第一次出现的位置；最多列 `ID_DUPLICATE_VALUE_LIMIT`（10）个值，每个值最多列 `ID_DUPLICATE_ROW_NUMBER_LIMIT`（10）个行号。行号通过 `getSourceRowNumber()` 取得，查不到为 `null`，显示为“—”，不显示估算值。
- **整行相同**：只给列出的值，用 `buildExactRowKey(row, state.fields)` 在同一个重复值的行里找完全相同的行；行键在字段之间缓存。`identicalRowCount` 是这些行的总数，`identicalGroupCount` 是组数。10 万行、4 个 ID 字段大量重复时约 160 ms（Node 内测量）。
- **文字**：`format.js` 的 `formatRowNumberList()`（完整列出最多 10 个行号，总数更多时加“等 N 个”）、`formatIdenticalRows()`（“其中 2 行内容完全相同”，多组时加“（分 K 组）”）、`formatIdDuplicateOverflow()`（“共 N 个重复值，只列出前 10 个”）、`formatCleanIdFieldsNote()`（“ID 字段没有重复值（已检查：…）”，前面已有字段被列出时写“其余 ID 字段……”）和 `formatMostlyRepeatedIdHint()`，质量页和报告共用。
- **质量页**：pill“编号重复：N 个字段”中，N 是逐值列出了重复值的字段数，疑似非唯一的字段不计入。`#idDuplicateDetails` 里每个有重复值的字段一张“重复值 / 出现次数 / 文件行号 / 说明”表，疑似非唯一的字段显示提示，没有重复值的 ID 字段在最后用一句话列出；没有 ID 字段时写“未识别到 ID 字段。”。所有用户数据都经过 `escapeHtml()`。

### 疑似缺失值（v2.4.0）

> v4.3.0 起没有“确认”：清单、两档、匹配和检出照旧，但写法**不再能设成按空值处理**，第 4 条刷新路径、`state.placeholderConfirmations`、`confirmedKeys` 参数、预估和“全部按空值处理”都去掉了。要当成空的，在体检结果里“一起改…”把它们改成空；就是要留着，点“不用改”。只有一处还会“当成空的再判断一次类型”：`readFieldWithBlanks()`，给提示条上的“按数字读”用。界面说法见“一套改法（v4.3.0）”。下面写确认的几条是 v2.4.0 到 v4.2.1 的样子。

N/A、—、NULL 这类写法常被用来表示“没有数据”，但导入时一律按普通值处理：仍算非空，仍进类型判断的分母，在数值和日期列里仍算转换失败。质量页把它们列出来，由用户按“字段 × 写法”确认；确认后，这些单元格在分析和质量口径里按缺失处理，原始数据不变。

- **清单和两档**（`parsing.js` 的 `PLACEHOLDER_VALUES`）：
  - 常见（`common`）：N/A、n/a、#N/A、NULL、null、Null、NaN、nan、NAN、—、——、--（v3.3.0 起 None、none 挪到第二档）。
  - 可能是有效值（`maybe`）：无、暂无、-、/、NA，v3.3.0 加 None、none、NONE、Unknown、unknown、UNKNOWN、TBD、tbd、?、n.a.、N.A.。这些也可能是“有/无”选项、北美地区的缩写、会计格式里表示 0 的「-」、单独的一个选项（Unknown）或表示“待定”的状态（TBD），所以不进“常见写法全部按空值处理”，每条都附提示。
  - 第二档的说明句（`formatPlaceholderNotes()`，`format.js`）：一列的第二档写法全在原来五个（`PLACEHOLDER_MAYBE_OLD_KEYS`，即 `maybe.slice(0, 5)`）里时，走 v2.4.0 的原句，中英文逐字节不变（31 个子集都有测试）；有新写法时换新句，只列这一列有的写法，大小写不同的写法分开列，按写法给例子（`PLACEHOLDER_MAYBE_EXAMPLES`：Unknown → “单独的一个选项” / “an option of its own”，TBD → “表示“待定”的状态” / “a status such as “to be decided””…），英文例子之间用 “; or ”；“-”的会计格式那句照旧接在后面。页面每个字段一句；报告是全表一句，句子去重（`[...new Set(...)]`），同一写法只列一次，但这一句仍说“这一列”（已知问题）。
  - 后果（R8，接受）：数值列里的 Unknown 是第二档，没确认前算认不出的数字，改动清单的“处理”列写“像是空值的写法，未确认”；“像是数字的文本列”的计数排除全部疑似写法，原来的提示可能消失；pill“像是空值的写法：N 个字段”把第二档也算进去，会多算字段。
  - 不在清单里的文字（缺考、未知、0 等）不检出。
- **匹配**：`placeholderKey(value)` 只看字符串单元格：去首尾空格 → NFKC → 再去首尾空格，整格等于清单里的某个写法才算，不做子串匹配；得到的写法就是 key，确认的粒度是“字段 × key”。全角的「Ｎ／Ａ」「－－」、康熙部首「⽆」、小号的「﹘」「﹣」等经 NFKC 变成清单写法，和半角写法是同一个 key。去首尾空格后超过 `PLACEHOLDER_MAX_CELL_LENGTH` 个 UTF-16 单位的单元格直接判为不匹配，不做 NFKC。这个上限由清单算出：最长写法的 2 倍，v3.3.0 起是 14（最长的 UNKNOWN、unknown、Unknown 7 个字符；v2.4.0–v3.2.2 是 8）；NFKC 不会把字符映射成空，清单字符也不是组合的结果。v3.3.0：纯 ASCII 的格（`PLACEHOLDER_NON_ASCII` 不命中）跳过 NFKC，结果相同。零宽空格（U+200B）不是 JS 的空白字符，带它的写法匹配不上；BOM（U+FEFF）会被 `trim()` 去掉。
- **检出**：`buildPlaceholderSummary(rows, fields, profiles, confirmations, getRowNumber)` 基于原始 `state.rows`，按字段顺序、同一字段内按 key 第一次出现的位置，每个“字段 × key”一项 `{ field, key, tier, count, rawValues, rowNumbers, confirmed, fieldIgnored }`。`rawValues` 是去首尾空格后的不同原文；`rowNumbers` 最多 `ID_DUPLICATE_ROW_NUMBER_LIMIT`（10）个，经 `getSourceRowNumber()` 取得，查不到为 `null`。被忽略的字段不检出新的疑似值，但已经确认的 key 仍列出（`fieldIgnored: true`），照样计入该字段的缺失数，仍可撤销。`commitTabularData()` 在算完 profile 之后、`renderQuality()` 之前计算，`rebuildAnalysisFromProfiles()` 开头重算（字段配置的变化会改变哪些字段被检查），筛选不重算。结果存在 `state.placeholders`。
- **确认的状态**：`state.placeholderConfirmations` 是“字段 → 已确认的 key 数组”（`Object.create(null)`）。每次提交整体替换为空，`resetAnalysisState()` 清空，筛选不改它；确认和撤销时也整体替换。通过 `getConfirmedPlaceholderKeys(field)` 读取（用 `hasOwnProperty`，字段名叫 `constructor` 之类也安全）。
- **按缺失处理的范围**：`isMissingOrConfirmed(value, keys)` 和 `analysisValue(value, keys)`（已确认的 key 返回 `""`，其余同 `normalizeValue()`）替代分析和质量口径里的 `isMissing()` / `normalizeValue()` / `displayValue()`，共 12 处：`buildColumnProfile()`（第 4 个参数）、`buildNumericStats()`、`countInvalidNumericValues()`、`buildCategoryStats()`、`countValues()`、分组函数 `groupNumericFieldByCategory()`（显示为“（空值）”）、分类筛选的选项和匹配（`getCategoryFilterOptions()`、`filterRowsByConfig()`，并入“（空值）”）、概览里的缺失计数、`buildIdDuplicateSummary()`（第 5 个参数），以及转换失败的两个兜底路径（v2.7.0 删去场景模板、快速分组图和“主要发现”后，原来的 17 处少了 5 处）。不变的：`state.rows` 和行对象、数据区（显示原值；v3.5.0 前是数据预览）、整行重复（`buildExactRowKey()`，契约 7；v3.1.0 前还有去重导出）、CSV 导出，以及 `importer.js` 里的全部缺失判断（表头检测等）。清单里的写法都不能转成数值或日期（在任何数字策略下也不能，见“数字策略”），所以只做数值或日期转换的地方不用改。v2.12.0 起分组和筛选都显示“（空值）”。
- **第 4 条刷新路径**：`confirmPlaceholder(field, key)`、`undoPlaceholderConfirmation(field, key)` 和 `confirmAllCommonPlaceholders()`（只覆盖未忽略字段里待确认的常见写法）都经过 `updatePlaceholderConfirmations(keysByField, message)`，顺序是：
  1. 字段配置有未应用的草稿时拒绝，状态不变，在字段配置区和 `#placeholderMessage` 写“字段配置有未应用的修改。请先点击“应用字段配置”，再处理疑似缺失值。”。没有可做的事（key 不在待确认列表里，或要撤销的 key 没确认过）时也返回 `false`。
  2. 整体替换 `state.placeholderConfirmations`。
  3. `rebuildConfirmedFieldProfile()` 用确认的 key 重建受影响字段的 profile：有手动记录的字段保留手动类型（转换失败按这个类型重取），其余字段的 `typeKey` 跟随新的 `inferredTypeKey`；同步 `state.fieldTypeDrafts[field]`，所以确认后没有未应用的草稿。
  4. 重算 `state.totalMissing`。
  5. `rebuildAnalysisFromProfiles(message, setPlaceholderMessage)`：内部用确认重算 `idDuplicates` 和疑似值摘要并清除筛选，结果消息写到 `#placeholderMessage`。之后焦点移到这条消息上。

  `commitTabularData()`、`refreshFilteredAnalysis()` 和字段配置三条路径的顺序不变：导入在 profile 之后算摘要，筛选不碰确认和摘要，字段配置经 rebuild 重算摘要。
- **手动类型记录**：`state.manualFieldTypes` 是“字段 → 用户应用的类型”，只记和自动识别不同的类型，每次提交整体替换为空，`resetAnalysisState()` 清空。`applyFieldConfiguration()` 以现有记录为起点，只重新判定草稿和应用前 `typeKey` 不同的字段：草稿 ≠ `inferredTypeKey` 就记录，否则删除（选了和自动识别一样的类型不算手动）；其余字段保留原记录。这一点是必要的：确认可能让手动类型恰好等于新的自动识别结果，此时对别的字段应用配置不能把记录清掉，否则撤销确认后字段会回到自动识别的类型。没做过确认时，这和“当前类型 ≠ 自动识别类型”完全等价。`restoreAutomaticFieldTypes()` 清空记录，但不撤销确认；`hasAutomaticTypeDifferences()` 在有记录时也返回 `true`。记录只在确认路径和“恢复自动识别”按钮的可用性上被读到。
- **确认后的影响（预估）**：`inferFieldTypeKey(field, { nonMissingCount, uniqueCount, numericCount, dateCount })` 是从 `buildColumnProfile()` 抽出来的类型判断，两边共用，不另写一份规则；profile 为此新增 `numericCount`、`dateCount`。`previewPlaceholderConfirmation(field, keys)` 以当前已确认的状态为基础，经 `estimateConfirmedProfile()` 走算术捷径：确认的写法都不能转数值或日期，所以数值数、日期数不变；非空数减去被去掉的单元格数，唯一值数减去被去掉的不同 `normalizeValue()` 值的个数（「Ｎ／Ａ」和「N/A」是同一个 key，但在 `normalizeValue()` 下是两个值）。写法不提供 dmy / mdy 证据，只有年份名字段（`isYearFieldName()`）的 `allowYearOnly` 会因为非空数变化而改变；对年份名字段，对剩下的值重算 `buildDateStrategy()`，和原策略不同就完整跑一次 `buildColumnProfile()`，其余字段直接走捷径。结果是 `{ typeKey, inferredTypeKey, missingCount, uniqueCount, conversionFailureCount, estimated }`，有手动记录时 `typeKey` 取手动类型。`previewAllCommonPlaceholders()` 列出全部确认常见写法后类型会变的字段。10 万行 × 20 列、7 条待确认时，逐条预估共约 0.43 s（完整重跑约 3.1 s），导入因此多出约 0.7 s（Node 内测量）。
- **质量页**：pill“像是空值的写法：N 个字段”放在“编号重复”之后，N 是还有待确认写法的非忽略字段数（`countPendingPlaceholderFields()`），N > 0 为 warning，否则为 success。`#placeholderDetails` 由 `renderPlaceholderDetails()` 写入：每个“字段 × key”一行。待确认的写出次数、行号、按空值处理后空值的变化和类型，按钮“按空值处理”；已确认的写“已按空值处理”，被忽略的字段在字段名后标“（字段已忽略）”，按钮“撤销”。一个字段有两条以上待确认时，加一行“全部按空值处理后”。第二档写法下附“也可能是有效值”的提示，写法是「-」时再加会计格式的说明。顶部是“常见写法全部按空值处理（N 处）”按钮（N 是待确认的常见“字段 × 写法”条数），旁边列出类型会变的字段。没有检出时写“没有发现像是空值的写法。”。文字由 `format.js` 的 `formatPlaceholderValue()`（key 加「」，原文和 key 不同时附“（原文：…）”）、`formatPlaceholderRows()`（“（第 15 行）”，超过 10 行时“（第 2、…、11 行等）”，没有行号时“（行号：—）”）、`formatPlaceholderChange()`、`formatPendingPlaceholder()`、`formatConfirmedPlaceholder()` 和 `formatPlaceholderNotes()` 生成，写入页面前都经过 `escapeHtml()`。按钮带 `data-placeholder-index`（`state.placeholders` 的下标）或 `data-placeholder-all`，`aria-describedby` 指向这一行的文字；属性里不写字段名。`script.js` 给 `#placeholderDetails` 绑一个委托的 click（`handlePlaceholderClick()`）。`#placeholderMessage`（`role="status"`）在 `#placeholderDetails` 之外，重绘不会把消息清掉。
- **Excel 公式错误单元格**：SheetJS 按 `raw: true, defval: ""` 读出时，#NULL! 为 `null`，#DIV/0!、#VALUE!、#REF!、#NAME?、#NUM!、#N/A、#SPILL! 等为 `""`，导入后都已经是缺失值，不会出现在疑似值列表里，由“公式错误单元格”一节（v2.8.0）列出；CSV 里写成文本的 "#N/A" 则是常见写法，要用户确认。

### 问题行（v2.6.0）

> v4.4.0 起没有查看区和“查看”按钮：问题行在数据表里逐处看，由跳转条带着走，“导出这一类”变成跳转条上的“导出这些行”。`listProblemCategories()`、`listProblemRows()` 和各类的规则、先后、说明没有变，由跳转条、导出和 `equiv` 比较共用。下面“入口”“查看区”“state 和触发点”“关闭和焦点”“查看区的文件行号”几条是 v4.3.0 及以前的样子。

> v4.3.0 起：没有“已按空值处理”的条目；疑似合计留着（点过“不用改”）的行不在“计入的行”里，也就不在这里列出。查看区照旧列全部，不因为“不用改”少列；从它打开的跳转条停在留着的地方时写“你说过不用改”。查看区上方那一条“可以不计入分析”去掉了。

质量页的每个计数都能点“查看”，列出它背后的行：文件行号、一句说明和全部原始列。列出的行由计算计数的同一份判断产生，不另写一份规则。

- **类别**（`listProblemCategories()`，顺序固定）：空值（`missing`，按字段，被忽略的字段也有，和空值检查表一致）、公式错误（v2.8.0，按字段，被忽略的字段也有）、认不出的数字或日期（`conversion`，按字段）、日期写法（v2.9.0，按字段）、偏大或偏小的值（`outlier`，按数值字段）、整行重复、疑似合计 / 小计行（v2.8.0，整类一个）、编号重复（`idDuplicate`，按字段）、同一个值，写法不一样（`lookAlike`，v2.9.0，按字段）、像是空值的写法（`placeholder`，按“字段 × 写法”，已按空值处理的和字段已忽略的也有）、读取时有疑问（`parseWarnings`）。只列有问题行的类别。疑似非唯一的 ID 字段、“按单位读取的数字”“像是数字的文本列”“整列只有一个值”不给入口。每个类别是 `{ kind, field, key, count, unit }`，`count` 是质量页上的数，`unit` 是 row / value / duplicateRow / duplicateValue / warning。
- **列表**（`listProblemRows(category)`，`quality.js`）：返回 `{ items, count, ... }`，每项 `{ index（state.rows 的下标或 null）, line（文件行号或 null）, note, ... }`；类别已不存在时返回 `null`。都基于计入分析的行（v3.4.1；没有不计入的行时就是原始 `state.rows`，有的时候读质量层的 profile、写法和计数），不跟随筛选，按已应用的字段配置：
  - 空值（`missing`）：`isMissingOrConfirmed(value, profile.confirmedKeys)`，说明“空值”“已按空值处理”，或者（v2.8.0）“公式错误 #DIV/0!”。条数 = `profile.missingCount`。
  - 公式错误：`state.sourceFormulaErrors` 里这个字段有错误的行，说明“公式错误 #DIV/0!”，高亮的格是空的（靠背景和边框看见）。条数 = 汇总的 `count`，按值计。
  - 疑似合计 / 小计行：`state.suspectedTotals` 的每一行，说明写对上的列和行范围。这一类没有固定的字段，每行高亮自己的标签格：条目带 `highlightField`，`renderProblemView()` 优先用它（`item.highlightField ?? highlightField`）。条数 = `suspectedTotals.length`。
  - 认不出的数字或日期（`conversion`）：`getProfileConversionCheck(profile, profile.typeKey)`（`profiling.js`）对 profile 计为非缺失的值逐个判断：数值按 profile 的数字策略转换结果为 `null`，日期按 profile 的日期策略 `toDate()` 为假，和 `buildColumnProfile()` 循环里的两种写法同义，所以手动类型、确认后重建都同口径。说明“认不出是数字 / 日期”。条数 = `profile.conversionFailureCount`（按字段时一行最多一个值）。不使用 `countConversionFailuresForValues()` 那条兜底（日期不带策略）。
  - 偏大或偏小的值（`outlier`）：`getQualityNumericStats()` 的上下界、同一个数字解析函数、严格越界；转换失败的值不算。说明“高于上界 X / 低于下界 X”。条数 = `outlierCount`。
  - 整行重复：`buildExactRowKey(row, state.fields)` 分组，组按首次出现，每组第一行标“（保留）”（`kept: true`）。列出行数 = `duplicateRows` + 组数。
  - 编号重复（`idDuplicate`）：`groupIdValueIndexes()` + `sortIdDuplicates()`，顺序和质量页表格相同（出现次数降序、同次数按首次出现），但列出全部重复值的全部行，不受 10 × 10 的上限；组内按文件顺序，说明“第 g 组：「值」出现 n 次”。
  - 像是空值的写法（`placeholder`）：`placeholderKey(value) === key`，说明“待确认”或“已按空值处理”。条数 = `entry.count`。
  - 日期写法（v2.9.0）：`forEachDateStyle()` 逐行分类（和汇总同一个函数），列出不是主写法的行，按文件顺序，说明“文本 年/月/日（主写法是 Excel 日期单元格）”。条数 = 汇总的 `otherCount`，按值计。
  - 同一个值，写法不一样（`lookAlike`，v2.9.0）：`readFieldWritings()` 的同一份收集（汇总用的缓存），列出带首尾空格的行、只有不可见字符的行和多写法组里的全部行（每行一次）。按组排（组内按文件顺序），之后是不在组里的行；说明写组号和原因、“首尾空格”“只有不可见字符”，再用 `formatVisibleText()` 写出这一格的可见形式，例如“第 1 组（不可见字符），首尾空格：「华东␣」”。条数 = 汇总的 `rowCount`。
  - 读取时有疑问（`parseWarnings`）：列的是警告而不是行，按警告顺序；行号在 `state.rows` 里找得到时带出整行，找不到的（只有空白、被丢掉的行）原始列留空，说明后加“（这一行没有可分析的数据，未导入）”，没有行号的加“（没有行号）”。
  - 其余类按文件顺序（“写法不一样”按组，见上）。
  - 不计入分析的行（v3.1.0）：v3.4.1 起不再列出（问题行按计入的行，和质量页同口径），`markExcludedNote()` 已删（v3.1.0 到 v3.4.0 在说明末尾加“（不计入分析）”）。
- **同一份判断的结构**：profile 记下构建时用的 `confirmedKeys` 副本（`rebuildConfirmedFieldProfile()` 重建时随之更新），空值、认不出的数字或日期、偏大或偏小的值、编号重复的列表只读 profile 里的 keys、`numberStrategy` 和 `dateStrategy`，不再调 `getConfirmedPlaceholderKeys()`。测试在 stage3 全部夹具和 `examples/` 全部 CSV 上逐类核对“列出的数量 = 质量页计数”，并对每个字段的数值、日期两种类型核对共用的失败判断。
- **入口**：空值检查表、偏大或偏小的值表各加一列“查看”，每一行都有元素（没有问题时是 `<span class="problem-view-none">无</span>`），按钮不进现有的计数格；整行重复的按钮在 pill 的 `<span>` 之外，不新增 pill；读取时有疑问在摘要下方的 `#parseWarningSummary` 一行；编号重复在字段名旁；像是空值的写法在每个 `<li>` 里，用新的属性，不用 `data-placeholder-index`。所有“查看”按钮只带 `data-problem-index`（这次渲染时 `state.problemCategories` 的下标），不写字段名，`aria-label` 由 `formatProblemViewLabel()` 写清楚看什么；`script.js` 在 `#qualitySection` 上绑一个委托 click（`handleProblemViewClick()`）。
- **查看区**：静态写在 `index.html` 的 `#problemRowsSection`，在两栏表格之后、“按单位读取的数字”之前，平时隐藏。点“查看”时 `openProblemView()` 打开，焦点移到标题 `#problemRowsTitle`（`tabindex="-1"`）。内容：类别下拉框（选项文字 `formatProblemCategoryLabel()`，如“空值 · 备注（26 行）”，value 是类别下标）、`aria-live` 摘要（`formatProblemRowsSummary()`：“共 N 行，第 X / Y 页”，认不出的数字或日期写“N 个值”，整行重复写“重复 N 行（K 组，共 M 行，每组第一行保留）”，读取时有疑问写“N 处”）、有未应用字段草稿时的一句“按已应用的字段配置列出”、表格（每页 50 行，可横向滚动，`buildRowTableHtml()` 加说明列）、首页 / 上一页 / 下一页 / 末页（到头时禁用）、“导出这一类”、关闭和一行导出状态。空值、认不出的数字或日期、日期写法、偏大或偏小的值、像是空值的写法、编号重复、同一个值，写法不一样高亮对应字段那一格（`class="cell-problem"`），整行重复、读取时有疑问不高亮；单元格用 `displayValue()` 显示（去掉首尾空格，零宽字符也看不出来，所以“写法不一样”在说明列写出可见形式），一律经 `escapeHtml()`；“导出这一类”的 CSV 保留原值（`readCsvExportCell()`，首尾空格和不可见字符都在）。
- **state 和触发点**：`state.problemView = { category, page, list }`，打开期间缓存列表，翻页只切片；按 `kind + field + key` 找回类别。导入时关闭（`commitTabularData()` 设为 `null`，`resetAnalysisState()` 调 `hideProblemView()`）；筛选不动它；字段配置和疑似缺失值的确认 / 撤销都经过 `rebuildAnalysisFromProfiles()` → `renderQuality()`，其中 `refreshProblemView()` 在“没有数值字段时提前 return”之前重新取数：类别还在就回第 1 页，不在了就关闭，并在查看区外的 `#problemRowsMessage` 写“这一类已经没有问题行。”。同步计算，不做“正在整理…”（异步会和导入产生竞态）：10 万行时最大的一类（20 列、全部相同的整行重复）取数约 0.65 s，其余在 0.1 s 左右，翻页约 1–2 ms（Node 内测量）。
- **关闭和焦点**：“关闭”按钮（`closeProblemView()`）把焦点还给打开查看区的那个“查看”按钮（`state.problemViewOpener`）；它已被重新渲染掉时，找同一类别新的按钮；都没有就不移动焦点。重新取数时类别消失、导入重置用的是不动焦点的 `hideProblemView()`。
- **查看区的文件行号**（v3.5.0）：能对上 `state.rows` 的行号是按钮（`data-row-button`，`data-data-row` 是下标），点了用查看区当前的类别打开数据区的那一行，查看区本身不变；没有导入的行仍是文字，没有行号的写“—”。
- **数据预览**：v3.5.0 起没有了，换成数据区（见“数据区（v3.5.0）”）；分页的 `getRowPage()`、`movePage()`、`setPagerButtons()` 仍和查看区共用（v4.4.0 起只有数据表用）。
- **导出**：“导出这一类”（`exportProblemRows()`，`report.js`）导出整类全部行，不是当前页，见“报告与数据导出”。
- **不做**：报告里的问题行明细；“全部问题行”汇总视图。

### 疑似合计 / 小计行（v2.8.0）

> v4.3.0 起，合计行点了“不用改”，统计和检查就不算它，表里和导出都有；以后数字对不对得上都不再看，只看那一格还是不是这个合计字样。下面写“不计入分析”的地方是 v3.1.0 到 v4.2.1 的样子，见“一套改法（v4.3.0）”。
>
> v4.2.0 起，“还算在数里的合计行”只有一份名单 `listCountedTotalRows()`，统计页、体检结果和报告共用，也包括“写着合计或小计，但和上面的行对不上”的行；见“做减法（v4.2.0）”。

有些表在数据中间或末尾写了合计、小计。它们会被当成普通数据，让求和、平均值和异常值偏大。这里**默认只提示**：不点“不计入分析”时，`state.rows`、统计、图表、筛选和导出都不变（测试 `v2.8.0 totals: the check changes nothing…` 固定；v2.8.0–v3.0.1 只提示、不排除）。v3.1.0 起可以把它们设为不计入分析，见“不计入分析的行（v3.1.0）”。

- **标签**（`totalRowLabel()`，`parsing.js`）：只看字符串。规范化：NFKC → 去掉全部空白 → 去结尾冒号 → 去结尾一个不嵌套的括号注释 → 再去结尾冒号。之后整格是“最多 12 个字的前缀 + 合计 / 总计 / 小计 / 总和 / 汇总 / 累计（或繁体 合計 / 總計 / 小計 / 總和 / 匯總 / 彙總 / 累計）”，或不分大小写的 total / totals / grandtotal / subtotal / sub-total / sum（`TOTAL_LABEL_LATIN_PATTERN`，totals 是 v3.3.0 加的）。前缀**整个等于**已、未、不、无、無、非、待、是否、尚未、暂未、暂不、暫未、暫不 时不算（“已汇总”不算，“南非小计”“无锡合计”算）。v3.3.0 的英文前缀写法（`TOTAL_LABEL_ENGLISH_PREFIX_PATTERN`）：前面两种都不是时，用 NFKC 后**保留空格**的文字（去首尾空格、结尾冒号和结尾一个括号注释）再判一次，整格是“1–40 个字符的前缀 + 空格、`-`、en dash（U+2013）或冒号 + total / subtotal / sub-total / totals”，不分大小写（East Total、East - Subtotal、East Total (USD)、East Total:）。前缀可以是任何文字，所以 Net Total、Order Total 也算字样；这类写法在指标长表里靠下面“同一字样过半”去掉。返回值仍是去掉空白的文字（`EastTotal`）。
- **不算标签的写法**：共计、合共；`（合计）`、`合计（元）（含税）`、`合计[元]`、`合计【元】`（`合计：（元）` 算）；Sub-total 用 U+2010 连字符；中间带零宽空格的写法（U+200B 在开头时会被当成前缀的一个字，算标签）。英文里 Total 在前的写法（Total East、Total for East、Subtotal: East，和公司名、字段名分不开）、Overall、Summary、Teetotal（Total 前没有分隔）都不算。
- **预筛**：`TOTAL_LABEL_PREFILTER` 只让可能规范化成关键词的字符串走 NFKC。中文关键词都含 `[计总計總]` 之一，所以“汇款”这类文字不走慢路径；全码位枚举的测试固定它不漏。没有标签的表不做 NFKC，也不读任何数字。
- **标签行**（`findTotalLabelRows()`）：每行取字段顺序里第一个是标签的格，记下原文；v3.3.0 起每项多一个 `key`（`totalRowLabel()` 的返回值转小写，“East Total”和“east total”是同一个字样）。标签由单元格决定，和字段配置无关，所以只在导入时算一次（`state.totalLabelRows`）。
- **核对**（`buildSuspectedTotalSummary()` / `checkTotalRows()`）：只看已应用类型为数值的字段，按字段的数字策略读数（`getNumberParser(profile.numberStrategy)`，所以“2200元”能对上）。每列按文件顺序试三种范围，用上第一个对上的：`segment`（上一个合计之后的明细）、`above`（上方全部明细）、`all`（全部明细，不含自己）。对上的条件：加数里至少一行不带标签，`Number.isFinite(sum)`，和不为 0，`|值 − 和| ≤ 0.5% × |和|`（`SUSPECTED_TOTAL_TOLERANCE`）。用滚动和，极端数值不会因为溢出而对上，也不会挡住后面的区段。一列对上就算这一行命中；不同的列可以对上不同的范围，`matches` 按范围分组。
- **两轮（只做一轮补救）**：第一轮全部标签行都不算明细。有没通过的行时做第二轮：没通过的行回到明细，第一轮通过的行保留为分隔，只核对没通过的行。这样一行恰好带标签的明细（备注写“合计”）不会让真合计漏掉。
- **已知残留**：第二轮只做一次。第一条明细带标签 + 两段小计 + 总计的表，第一轮对上后面的小计，第二轮对上这条明细所在段的小计，总计仍可能漏掉。
- **同一字样过半（v3.3.0，`checkSuspectedTotals()`，`quality.js`）**：数值列的数字只读一次（每列一个 `numbers` 数组），所有轮次共用。上面的两轮（`checkLabelledTotalRows()`）做完后，按“列 + 字样”分组（`totalLabelGroupOf()`：标签所在的 `field` 和 `key`）；一组有两行以上、对得上的不到一半时（`findUnmatchedTotalLabelGroups()`），这一组的行都不再算标签，不带它们从头再核对一遍（它们变回明细，不再挡住别的行的和）。品牌叫 Total、任务名都带“周报汇总”、指标长表里的 Net Total 这类组就这样去掉；只有一行的组照旧。去掉一组可能让另一组的真合计对不上，所以最多去 `SUSPECTED_TOTAL_GROUP_ROUNDS`（3）轮：第 3 轮去掉后再核对一次就停，用这次的结果（还有不到一半的组也不再去，R3）。返回 `{ totals, labelRowCount }`，`labelRowCount` 是最后一次核对时还在的标签行数，存进 `state.suspectedTotalLabelCount`，`getSuspectedTotalExtras()` 的“另有 N 行也带这类字样”用它（被去掉的组不算，否则品牌表 + 真 Grand Total 会写“另有 95 行”）。没有数值列时返回 `{ totals: [], labelRowCount: labelRows.length }`。
- **已知限制（v3.3.0）**：同一字样过半会连真合计一起去掉（一组三行 Total 里有一行在 Qty 上确实对得上，也一起不标；v3.2.2 上它会被标出）；会连锁，最多 3 轮；一行只按它第一个带字样的格归组，去组之后不会按同一行另一列的字样重新归组。和“不计入分析”的关系不变（`intersectExcludedTotals()` 不改，有测试）。
- **结果**：`[{ index, line, field, label, matches: [{ scope, fields, firstLine, lastLine, rowCount, contiguous }] }]`。不存加数的行号列表（5,000 个小计时内存上界太大），只存首尾行号和行数。`line` 或范围的行号为 `null` 时，文字写“有一行”“上方 N 行明细之和”“全表 N 行明细之和”。
- **触发点**：`commitTabularData()` 算标签和结果；`rebuildAnalysisFromProfiles()` 复用标签重算结果（字段配置、疑似缺失值确认 / 撤销会改变数值列和读数）；筛选不碰，基于原始数据；`resetAnalysisState()` 清空。状态栏的句子只在导入时写。v3.1.0 起重建时和已不计入分析的合计行取交集（`intersectExcludedTotals()`）。
- **开销**：只影响带标签行的文件。**有标签行时，每次重建都会按字段解析全部数值列**，不做缓存。10 万 × 20 列、1 格“合计”（不命中），字段配置重建的中位数从 4,218 ms 到 5,085 ms，多约 0.9 s（+20.6%），`buildSuspectedTotalSummary()` 单独约 0.93 s（Node 24，假 DOM，交替各 5 次；这次重建把一列改成了分类，读 9 个数值列）。没有标签行的文件 0 ms。
- **质量页**：静态小节 `#suspectedTotalSection` 在读取时有疑问一行的下方、两栏表格之上，没有命中时隐藏，不新增 pill（`pillTexts()` 的断言固定恰好 6 项）。最多列 `SUSPECTED_TOTAL_LIST_LIMIT`（20）条，超出时写“共 N 行，只列出前 20 行。全部行请点「查看」。”。整节只有一个“查看”，因为整类是一个问题行类别。说明句见“报告与数据导出”。
- **还在的标签行（v3.4.0，R7）**：`checkSuspectedTotals()` 的返回值多一个 `labelIndexes`（最后一次核对时还在的标签行的 `state.rows` 下标，就是 `labelRowCount` 数的那些行），这是 v3.4.0 唯一一处给现有对象加的键。`commitTabularData()` 和 `rebuildAnalysisFromProfiles()` 存进 `state.suspectedTotalLabelIndexes`，`resetAnalysisState()` 清成 `[]`。体检结果“其他发现”的“写着合计但对不上”= 这些行去掉疑似合计行（有数值列时才说），被“同一字样过半”去掉的组不算，所以 v3.3.0 那 7 张“字样是值”的表一条都没有。质量页的疑似合计小节在 0 行对上、但有标签行时也显示，只写现有那句“另有 N 行也带这类字样，但数字对不上，没有列出。”，没有“查看”和“不计入分析”（v3.3.0 起它在这种表上整节隐藏）。
- **状态栏**：一行写“第 N 行「标签」疑似合计行，可以在“数据质量”里设为不计入分析。”（v3.1.0 起；之前结尾是“目前仍计入统计，详情见“数据质量”。”，这句不随排除变化）；多行写“发现 N 行疑似合计 / 小计（第 a、b… 行），……”，最多列 5 个行号。写在表头说明之后，警告分支也有。状态栏为什么看得见见“界面渲染”。

### 公式错误单元格（v2.8.0）

> v4.3.0 起，数据表里这种格写它的错误文字（灰色），和导出的一样；以前画成空的。它在 `state.rows` 里仍是空的，检查和统计照旧当作空的。见“一套改法（v4.3.0）”。

Excel 公式算出错误的格，`sheet_to_json` 读成 `null` 或 `""`，导入后就是缺失值。这一项不改结果，只是把它们和真正的空格分开列出：类型判断、统计、缺失数都和同一张表写成空格时相同（测试固定）。

- **读取**：`buildExcelTabularData()` 第 6 个参数 `readCellError(rowIndex, columnIndex)`，由 `createExcelCellErrorReader(worksheet)` 生成，地址按 `!ref` 起点换算。只对读出为空的格调用。`readExcelErrorText(cell)` 只在 `cell.t === "e"` 时读 `cell.w`：这是错误自己的文字，不是格式化的值，不受时区影响（“不读 `cell.w`”的约束指日期和数字单元格），#SPILL! / #CALC! / #FIELD! 也只有它（`v` 是 `undefined`）。文字要符合 `/^#[A-Z0-9/_!?]+$/` 且不是 SheetJS 的内部占位 `#WTF?`，否则查代码表，再没有就写“#错误”。
- **存放**：导入结果带可选的 `formulaErrors`（与 `rows` 一一对应，每项 `{ 字段: 错误文字 }` 或 `null`，整份没有错误时不带），经 `commitTabularData()` 第 10 个参数写进 `state.sourceFormulaErrors`（WeakMap），错误对象用 `Object.create(null)`，防止 `__proto__` 这类字段名。`buildFormulaErrorSummary()` 汇总到 `state.formulaErrors = [{ field, count, byError, lines }]`，`lines` 最多 10 个（`ID_DUPLICATE_ROW_NUMBER_LIMIT`）。
- **触发点**：只在导入时算；字段配置、确认和筛选都不改；`resetAnalysisState()` 清空。字段被忽略时仍列出，写“（字段已忽略）”。
- **质量页**：静态小节 `#formulaErrorSection` 在“疑似合计 / 小计行”之后，每个字段一行和一个“查看”（每个字段是一个问题行类别），在 `renderQuality()` 提前 return 之前渲染，没有数值字段的表也显示。
- **状态栏**：“发现 N 个公式错误单元格，已当作空的，详情见“数据质量”。”，写在疑似合计那句之后。
- **不列出的**：数据中间或表尾整行都是错误值的行（当空行跳过或裁掉，行号跳过）；全部数据行都是错误（报“只有表头”）；表头上方的错误（当空行裁掉）；标题行旁边的错误格；表头行里的错误格（报“缺少表头”）；表头为空且整列只有错误值的列（`getExcelUsedColumnIndexes()` 去掉）。CSV 里的“#DIV/0!”是文字，按原来的规则算格式问题或疑似缺失值。

### 格式一致性（v2.9.0）

三类提示：日期写法混用、整列只有一个值、同一个值，写法不一样。**只提示，现有结果一律不变**：`state.rows`、profile、类型判断、缺失计数、统计、图表、筛选、ID 重复值、整行重复、去重、CSV 导出、质量页现有数字和现有问题行类别的数量都与 v2.8.1 相同（护栏测试按 `tests/fixtures/v2.8.1-guard.json` 的摘要逐文件核对）。不加 pill，状态栏不加句子。

- **日期写法混用**（`dateStyleOf(value, strategy)`，`parsing.js`）：先问 `toDate()`，读不出就是 `null`，所以“写法不为 null ⇔ `toDate()` 不为 null”（穷举测试）。再用 `toDate()` 用的同一组匹配分类：年-月-日、年/月/日、年.月.日（按分隔符）、中文年月日、日或月在前（按字段的 `order` 写成日/月/年或月/日/年；`order` 是 none 或 conflict 时，只有日和月相同的值能读出，归“日和月相同（看不出先后）”；分隔符不同不算新写法）、英文月份（几种形式算一种）。补零不同、带不带时间都不算新写法；v3.3.0 的 12 小时制时间和序数日也不算。v3.3.0（R1）：两位年份算单独一种写法 `twoDigitYear`（斜杠的 3/5/25 和 Excel 的 5-Mar-25 都是，不分日月顺序；`DATE_STYLE_NAMES.twoDigitYear` 是“文本 两位年份” / “text with a two-digit year”），一列里 3/5/25 和 3/5/2025 混用时出“日期写法混用”，全是两位年份的一列不出。Excel 日期单元格由导入时的 `state.sourceDateCells` 认出，算一种写法。只查已应用类型为日期、不按年份读（`dateStrategy.granularity !== "year"`）的字段，只看能读出的值。一列出现两种及以上就提示；个数最多的是主写法，个数相同取先出现的（`sort` 稳定）。`buildDateStyleSummary()` → `state.dateStyles = [{ field, styles: [{ key, count, sample, firstLine }], mainKey, otherCount }]`。每个不同的文本只分类一次。
- **整列只有一个值**（`buildConstantFieldSummary(profiles)`）：只读 profile，不扫行。未忽略、`uniqueCount === 1`、`nonMissingCount >= CONSTANT_FIELD_MIN_VALUES`（5）的字段；已确认的疑似缺失值在 profile 里已经算缺失。唯一的值本身是疑似缺失值写法（`placeholderKey()` 非空，无论是否确认）时不报，留给“疑似缺失值”。`state.constantFields = [{ field, value, count, missingCount }]`，文案“只有一种取值「正常」（6 行），另有 3 行是空值。”（缺失含公式错误和已确认的疑似缺失值）。不给“查看”（每一行都一样）。“1”和“1.0”、“1”和全角“１”、大小写不同按 `normalizeValue()` 是不同值，不算常量；Excel 数字 1、1.0 和文本“1”读出都是“1”，算同一个值。
- **同一个值，写法不一样**（`parsing.js` 的 `hasEdgeWhitespace()`、`lookAlikeKey()`、`lookAlikeReasons()`；`quality.js` 的 `collectFieldWritings()`、`buildLookAlikeSummary()`）：只查已应用类型为分类或 ID、未忽略的字段；疑似缺失值写法（`placeholderKey()` 非空，无论是否确认）和缺失值都排除。
  - 首尾空格：`trim()` 能去掉的字符（含 U+3000、U+00A0、U+FEFF）。开头是 U+200B 的不算首尾空格，算不可见字符（`trim()` 不去它）。`hasEdgeWhitespace()` 先看首尾两个字符码，和 `isMissing()` 的快路径同一个判断，有全码元测试。
  - 同一个值有多种写法：去首尾空格后不同，但 `lookAlikeKey()`（NFKC → 去不可见字符 → 连续空白合成一个空格 → 去首尾空白 → 转小写）相同。纯 ASCII 的文本不做 NFKC。不可见字符的清单是 `parsing.js` 的 `INVISIBLE_CHARACTER_CLASS`：U+00AD（软连字符）、U+200B–U+200F（零宽字符和方向符）、U+2060、U+FEFF；变体选择符不在内（它属于前一个字符）。原因由“跳过一步”判断：其他步骤都做、只跳过这一步，写法仍然不同，这一步就是原因（全角半角或兼容写法、大小写、不可见字符、中间空格多少）；开尔文符号和 K 这种两步都能单独合并的情况归“全角半角或兼容写法”。不认的：华东 / 华东区、简繁、“张 三 / 张三”（去掉中间全部空格）、拼写和同义。NFKC 会合并 ㎡ / m2、① / 1、Ⅱ / II、℃ / °C；区分大小写的 ID（base62 短链等）会被报（决定：接受）。
  - 只有不可见字符的格：`trim()` 去不掉，所以不是缺失，`lookAlikeKey()` 却为空。单独计数 `invisibleOnlyCount`（文案“只有不可见字符 N 格”，零个时不写），不进任何组。
  - 主写法（v3.4.0，R3–R6）：一组里去首尾空格后出现最多的那种写法是主写法（`lookAlikeMainText(group)`），不要求它本身“干净”（一组里「ＡＢＣ公司」3 个、「ABC公司」1 个时，全角那种是主写法，只算 1 格）；最多的有并列时没有主写法，整组都算。计入的格 = 首尾有空格的格 ∪ 只有不可见字符的格 ∪ 组里不是主写法的格；`collectFieldWritings()` 的 `rowCount` 和 `listLookAlikeRows()` 用同一个 `isCountedWriting()` 判断，所以“列出 = 计数”照旧（契约 19）。问题行只列计入的格所在的行，仍按组排、组内按文件顺序；“说明”列写出主写法（“第 1 组（大小写，主写法是「Sales」）：「sales」”）。摘要句（质量页和报告共用）只在有主写法的组里给主写法那一项加“（主写法）”/ “(most common)”，并列的组不加。
  - 计算：逐格只做一次 `Map` 计数（按原文），缺失、疑似缺失值、首尾空格、key 都在不同的原文上算一次。`rowCount` 是并集：带首尾空格、只有不可见字符或组里不是主写法的行，每行一次（v3.4.0 前是组里的全部行）。组按行数降序、写法按个数降序，相同时按首次出现；最多列 `LOOK_ALIKE_GROUP_LIMIT`（10）组、每组 `LOOK_ALIKE_VARIANT_LIMIT`（10）种，超出写“只列出前 10 组”“等 N 种”，问题行不受限。`state.lookAlikes = [{ field, edgeSpaceCount, edgeSample, invisibleOnlyCount, groups: [{ variants: [{ text, count }], variantCount, reasons, rowCount }], groupCount, rowCount }]`。
  - 和 ID 重复值互不影响：“E1012”和“E1012 ”去首尾空格后相同，算编号重复，同时报首尾空格；“E1012”和“e1012”不算编号重复，报写法不一样。
- **显示写法**（`formatVisibleText()`）：半角空格在两端或连续时显示“␣”（中间单个空格不动），其他空白和不可见字符写名字：[全角空格]、[不换行空格]、[零宽字符]、[软连字符]、[方向符]、[制表符]、[换行]，其余 [空白]。页面、问题行说明和报告共用，写入前再 `escapeHtml()`。
- **刷新路径**：`refreshFormatConsistency()` 在 `commitTabularData()` 里（公式错误汇总之后）和 `rebuildAnalysisFromProfiles()` 开头调用，所以导入、字段配置（应用 / 恢复）和疑似缺失值确认 / 撤销都会重算；`refreshFilteredAnalysis()` 不碰，基于原始数据。
- **扫描缓存**（`state.formatScans`，`createFormatScans()`）：一个字段的写法只取决于它的单元格（疑似缺失值写法无论是否确认都排除），日期写法只取决于单元格、日期单元格和日期策略，而不按年份读的字段策略在确认前后不变（疑似缺失值不提供 order 证据，契约 17）。所以每个字段只在导入后第一次需要时扫一遍，重建复用，做法和 `state.totalLabelRows` 一样；字段被改成新类型时才第一次扫。没有缓存时，10 万 × 20 列的字段配置重建要 +9.3%（审查原型实测），有缓存时 +0.7%。`commitTabularData()` 和 `resetAnalysisState()` 换成新的。
- **质量页**：三个静态小节 `#dateStyleSection`、`#constantFieldSection`、`#lookAlikeSection`（详情 `#dateStyleDetails`、`#constantFieldDetails`、`#lookAlikeDetails`）在“像是数字的文本列”之后、“像是空值的写法”之前，为空时隐藏。日期写法和写法不一样每个字段一行一个“查看”（`renderRowNoteSection()`），整列只有一个值没有按钮（`renderNumberNoteSection()`）。按钮只带 `data-problem-index`，由 `#qualitySection` 的委托 click 处理。`resetAnalysisState()` 也清空三个小节的内容。说明句写在 `index.html`，和 `format.js` 的 `DATE_STYLE_NOTE`、`CONSTANT_FIELD_NOTE`、`LOOK_ALIKE_NOTE` 相同（测试固定）。
- **问题行**：`dateStyle` 在“认不出的数字或日期”之后，`lookAlike` 在“编号重复”之后，见“问题行”。文件名片段“日期写法”“写法不一样”。
- **开销**（Node 24，假 DOM，和 v2.8.1 交替各 9 次取中位数）：10 万 × 20 列、没有这些问题的 CSV，导入 13,453 → 13,737 ms（+2.1%），字段配置重建 3,222 → 3,267 ms（+1.4%）；同样大小的最坏情况（每个分类 / ID 格都带首尾空格或全角字符、日期列四种写法交替）导入 +2.4%、重建 −0.2%；10 万 × 5 列 xlsx（一列日期单元格）导入 6,627 → 6,830 ms（+3.1%，日期字段相同的行共用一个日期单元格记录之后；每行新建记录时是 +5.0%）、重建 −1.0%。三项检查自身的首次扫描（中位数）：干净 CSV 上日期写法约 61 ms、常量列不到 0.1 ms（只读 profile）、写法不同约 175 ms；最坏情况分别约 127 ms、不到 0.1 ms、264 ms；xlsx 分别约 12 ms、不到 0.1 ms、118 ms。重建时都复用扫描缓存，不再扫。

### 不计入分析的行（v3.1.0）

> v4.3.0 起整个去掉，由“不用改”代替：合计行点了“不用改”走原来“不计入分析”的那条路（计入的行、质量层都不算它），但**导出里有它**；重复行点了只是不再提醒，数照旧。`setRowExclusion()`、`state.excludedRows`、`userExcluded`、按钮和提示都没有了，见“一套改法（v4.3.0）”。

用户可以把疑似合计 / 小计行和整行重复里多出来的行设为不计入分析。不点按钮时一切和 v3.0.1 逐字段相同（`v2.8.1-guard.json` 和报告哈希护栏照常通过）。新词只用“不计入分析”，不用“排除”“剔除”“移除”；新句子都在 `format.js` 的函数里，带数量参数。

> v4.2.0 起没有筛选：`getAnalysisRows()` 和“筛选后的行”一层去掉，普通分析直接读 `getIncludedRows()`；没有草稿，点“不计入分析”不再因为草稿被拒绝。重建和改数据用同一条规则：生效的不计入 = `userExcluded` ∩ 现在的候选（`restoredTotalRows` 去掉）。下面是 v3.1.0 到 v4.1.1 的样子。

- **三层数据**：`state.rows`（文件里的全部行）→ `getIncludedRows()`（计入分析的行）→ `getAnalysisRows()`（筛选后的行）。
  - 全部行（v3.4.1 起叫“找”；v4.1.0 起不含删掉的行）：字段类型和读法、疑似合计行和带合计字样的行、整行重复的分组、不计入分析的候选、写法统一的表和改动清单。v3.1.0 到 v3.4.0 质量页全部内容、字段配置表、问题行列表和“导出这一类”、报告的质量部分也在这一层。
  - 整份文件、不跟筛选、不计入分析的行也显示（灰色）：数据区（v3.5.0，只经 `getDataAreaRows()` 读行）。
  - 计入的行里的“算”（v3.4.1）：质量页全部数字、问题行和“导出这一类”、字段配置表的个数和示例、报告的字段类型结果和质量部分、按空值处理的预估、体检结果（见“质量页跟随不计入分析（v3.4.1）”）。
  - 计入的行：筛选从这里筛；筛选面板的分类选项、数值和日期范围；报告“筛选条件”里“共 M 个类别”的 M。
  - 筛选后的行：概览、统计、分类、图表、两句结论、自定义分析、“导出当前分析的行”、三个模块顶上的提示。
- **state**（`commitTabularData()` 整体替换，`resetAnalysisState()` 清空）：`excludedRows = { suspectedTotal: [], duplicateRows: [] }`（两类各一个升序的 `state.rows` 下标数组；记的是行，不是开关；按下时记下当时标出的行；一行可以两类都在）；`exclusionSourceRows`（这些下标属于哪一份 `state.rows`）；`includedRows`（没有不计入的行时就是 `state.rows` 本身，同一个数组，所以默认路径的数组和 v3.0.1 一样）；`repeatedRowIndexes` / `repeatedRowSource`（重复行列表的缓存）；`restoredTotalRows`（这次导入里因重建恢复计入过的合计行，`Set`）；`lastExclusion`（最近一次点按钮的结果，给消息用）。
- **守卫**：`getIncludedRows()` 只在 `exclusionSourceRows === state.rows` 时用 `includedRows`；`getAnalysisRows()` 只在 `filterSourceRows === getIncludedRows()` 时用 `filteredRows`，否则退回计入的行，不会退回全部行；`getQualityNumericStats()` 的复用守卫同时认 `filterSourceRows` 和 `exclusionSourceRows`。
- **第 5 个触发点** `setRowExclusion(kind, on)`（按钮由 `#qualitySection` 上的委托 click `handleExclusionClick()` 调用，按钮只带 `data-exclusion-kind` / `data-exclusion-on`）：有未应用的字段草稿时拒绝，提示写在点的那一节；按下时记下 `listExclusionCandidates()`（全部 `state.suspectedTotals`，或 `listRepeatedRowIndexes()`）；`rebuildIncludedRows()`；`refreshAfterExclusion()` 走筛选路径：已应用的筛选在新的计入行上重算，筛选面板跟着计入的行（`refreshFilterPanelForIncludedRows()`：分类选项和范围提示；没有应用数值 / 日期筛选的字段，输入框也换成新范围，已应用的保持用户的值），`refreshFilteredAnalysis()`，筛选消息按新数字重写，`renderExclusionControls()`（质量页只刷新按钮和说明，不重跑 `renderQuality()`），查看区开着时重画当前页，侧栏。现有筛选和自定义分析保留。消息（`formatExclusionMessage()`）里的“N 行”只数这次新加或恢复的行，箭头前后是计入的行数；焦点移到换出来的按钮上。
- **重建路径取交集**（`intersectExcludedTotals()`，`rebuildAnalysisFromProfiles()` 算完新的疑似合计之后）：已不计入的合计行里仍被标出的留下；不再被标出的恢复计入，消息末尾写“有 N 行不再是疑似合计行，已恢复计入分析。”并记进 `restoredTotalRows`；恢复过的行又被标出时说一次“第 44 行又被标为疑似合计行，目前仍计入分析，可以再设为不计入分析。”（最多 5 个行号）；新标出的行不自动不计入，第一次被标出的行也不提醒（只有 `restoredTotalRows` 里的行才提醒）。重复那一类不随重建变（只取决于行和字段）。重建时两处消息清空。`numericStats` 与 `qualityNumericStats` 只在没有不计入的行时共用一个数组，有时对计入的行另算。
- **重复行列表**：`findRepeatedRowIndexes(rows, fields)`（`quality.js`，取代 v3.0.1 的 `deduplicateRows()`）返回每组第一行之外的那些行的下标，用 `buildExactRowKey()`。`listRepeatedRowIndexes()` 第一次需要时建，缓存到下一次导入；导入不建（护栏：导入时 `buildExactRowKey()` 的调用次数和 v3.0.1 相同）。需要它的是点重复行的按钮，以及三个模块的提示在有筛选或有不计入的行时数筛选后的重复行（没有筛选也没有不计入的行时直接用 `state.duplicateRows`）。
- **开销**（Node 24，假 DOM，10 万行 × 20 列、495 行重复多出来、1 行疑似合计、有干净编号列，和上一个提交交替各 5 次取中位数）：第一次筛选 2,027 → 2,719 ms（+692 ms，约 0.69 s），多出的是建重复行列表（每行一个精确键）；之后再筛选、点按钮都不再建，所以点重复行的“不计入分析”反而从 3,012 降到 2,341 ms。没有重复行或没有干净编号列的表不建这份列表。导入 −0.1%、清除筛选 +0.6%、字段配置重建 +2.0%；点“不计入分析”（合计）约 2.3 s，有不计入的行时重建约 4.7 s。
- **干净编号列**（`hasCleanIdField()`）：已应用类型为 ID、且 `state.idDuplicates` 里不是 `mostlyRepeated`（唯一率 < 50%）的字段，至少一个。有时重复行那一行写“重复行里多出来的 N 行目前仍计入分析。”；没有时写“这张表没有能区分每一行的编号列，内容相同的行也可能是不同的记录，先点“查看重复行”确认。”，三个模块的提示也不提重复行。**已知限制**：这个判断比较宽。唯一率不低于 50%、但编号本身有不少重复的列也算干净；非空值不足 `ID_MOSTLY_REPEATED_MIN_VALUES`（12）个的 ID 列不判断“大部分都重复”，不管重复多少都算干净（仓库夹具里没有这两种表）。
- **质量页**：顶上 `#qualityScopeNote`（v3.4.1 起是“下面的检查不含不计入分析的 2 行（第 21、44 行）。”，`formatQualityExcludedScope()`，行号最多 20 个、多了写“等”，有一行没有行号时不写括号；标题旁的“始终按导入的原始数据算，不受筛选影响”这时换成 `#qualityAsideExcluded`“按计入分析的行算，不受筛选影响”。v3.1.0 到 v3.4.0 是“质量页检查的是文件里的全部 42 行，包括不计入分析的 2 行（其中有 6 个空值）；……”，`countExcludedMissing()`，v3.4.1 已删）。疑似合计一节：静态说明句一字不改，排除后由 CSS（`.is-excluded`）藏起，换 `#suspectedTotalExcludedNote`（“这 1 行已不计入分析：……不再包含它。”，多行“它们”）；“查看”旁边是“不计入分析”/“撤销”；R1（每个 match 都只覆盖 1 行的合计行，“其中 N 行只等于上面一行，可能不是合计行，先点“查看”确认。”）和“另有 N 行也带这类字样，但数字对不上，没有列出。”（只在有数值列可核对时）两句由 `getSuspectedTotalExtras()` + `formatSuspectedTotalExtras()` 生成，页面和报告共用。重复行在 pill 下面单独一行 `#duplicateExclusion`（pill 仍是 6 项）。两处消息各有元素（`role="status"`）。
- **别的模块**：范围句 `formatAnalysisScope()`（`#globalFilterSummary`、三处 `.filter-scope-text`、侧栏筛选一行共用，“40 行（另有 2 行不计入分析）”）；筛选面板多一格“不计入分析 N”，“已筛除记录数”= 计入的行 − 筛选后的行；概览“总记录 → 当前分析”；预览页码只在没有筛选时加“（不含不计入分析的 2 行）”；自定义分析范围句；状态栏导入时那句以“可以在“数据质量”里设为不计入分析。”结尾，不随排除变。统计、图表、自定义分析三个模块 `.section-heading` 里、范围句下面的提示（`#statisticsContainsNote`、`#chartsContainsNote`、`#customContainsNote`）：`countAnalysisContains()` 按筛选后的行数还在的疑似合计行和（有干净编号列时）重复多出来的行，`renderAnalysisContainsNotes()` 在 `renderFilterCounts()` 末尾调用，所以导入、筛选、清除筛选、重建、点按钮都会刷新；“去数据质量处理”（`handleAnalysisNoteClick()`）先 `showModule("qualitySection")`，再 `scrollIntoView({ block: "start" })` 和 `focus({ preventScroll: true })`：合计到 `#suspectedTotalTitle`，重复行那一行没有标题，焦点到它的按钮。
- **报告**：快照 `dataScale.excludedRows`；顶层 `exclusions`（`{ suspectedTotal, duplicateRows, overlap }`，每项 `{ count, lines }`，行号最多 `REPORT_EXCLUSION_LINE_LIMIT`（20）个，有一行查不到行号时 `lines` 为 `null`；`overlap` 是两类都是的行，没有时为 `null`；没有不计入的行时 `exclusions` 为 `null`）；`quality.excludedScope`、`quality.suspectedTotalsExcluded`、`quality.suspectedTotalExtras`。`normalizeReportSnapshot()` 给旧快照补 0 / `null`。输出都只在 N > 0 时：数据规模“不计入分析行数”；筛选条件“不计入分析：疑似合计行 1 行（第 44 行）、重复的行 1 行（第 21 行）。”（有重叠时句末“，共 3 行（第 7 行两类都是）”，超过 20 个行号写“等”）；没有筛选时“未设置筛选，结果基于全部 40 行（不含不计入分析的 2 行）。”（没有不计入的行时仍是“结果基于完整数据”）；数据质量部分开头和页面同文的那句；疑似合计说明句跟状态换；R1 和“另有 N 行”两句。不排除时示例报告和 v3.0.1 逐字节相同（有 R1 / “另有 N 行”的表多出那两句）。“筛除行数”= 计入的行 − 筛选后的行。
- **导出**：只剩一个数据导出“当前分析的行”，见“报告与数据导出”。
- **已知限制**：R1 那种只等于上面一行的合计行可能不是合计行，按钮会把它们一起设为不计入分析（页面和报告都写了那句，请先查看）；质量页和统计表的偏大或偏小上下界在没有筛选时相同；有筛选时统计表按筛选后的行，质量页按计入的行（v3.4.1；v3.1.0 到 v3.4.0 质量页按全部行，两边不同）；干净编号列见上；按钮记下的是当时的行，新标出的合计行不自动不计入。
- **v3.4.0**：首页“体检结果”的需要处理的行（N）和卡片不算已不计入分析的行（见“体检结果（v3.4.0）”）；**质量页、报告的质量部分、问题行和导出仍按全部行，和 v3.3.0 相同，v3.4.1 再改**。所以排除合计以后首屏的 N 少了，质量页的 pill 不变，这一版两处说法不一致（统计页和质量页在 v3.3.0 里本来就这样）。“其他发现”跟着质量页按全部行算，和已不计入分析的行有关的几条补半句（“这一行已不计入分析”“其中第 21 行已不计入分析”）。`setRowExclusion(kind, on, setMessage)` 多一个可选参数（R9，照 `rebuildAnalysisFromProfiles()` 的 `setMessage` 先例）：默认写质量页那一节、和以前逐字节相同，首屏调用时拒绝句写进首屏的提示条。v3.4.1 已改：见“质量页跟随不计入分析（v3.4.1）”。

### 质量页跟随不计入分析（v3.4.1）

> v4.3.0 起，质量层还在、算法不变，“不计入的行”换成留着的合计行和删掉的行（`getExcludedIndexSet()`）。第 5 条路径是 `refreshAfterKeeping("suspectedTotal")`。查看区那一条、合计卡片上的“不计入分析”按钮和按空值处理的预估去掉了；A3 排序缓存 v4.2.0 随筛选去掉。

有不计入分析的行时，质量页、问题行和“导出这一类”、字段配置页的个数和示例、报告的“字段类型结果”和质量部分、体检结果都按计入分析的行算；没有时一切和 v3.4.0 逐字节相同（整页比较、等价比较、三个结果护栏，`docs/TESTING.md` 第 21 节）。

> v4.2.0 起没有筛选和字段配置页：下面写“筛选”的地方不再有，“字段配置页的个数和示例”现在在类型菜单里（“N 格认不出”）。

- **找 / 算两层**：**找**按整份文件（`state.rows`）：字段类型、数字和日期读法、单位冲突（`numberStrategy`）；疑似合计行、带合计字样的行、`intersectExcludedTotals()`；整行重复的分组（`duplicateRowGroups`）、“不计入分析”的候选、`state.duplicateRows`；`hasCleanIdField()`；写法统一的表和改动清单。**算**按计入的行：上面列的质量页全部数字和样例，以及问题行、字段配置页（“认不出”按草稿类型的数也是）、报告、按空值处理的预估、体检结果。筛选不影响质量页：全部行 → 计入的行 → 筛选后的行，质量页在第二层。
- **质量层**：`state.qualityLayer` 没有不计入的行时是 `null`，有时是 `buildQualityLayer(excluded)`（`quality.js`）的结果。一律经 getter 读：`qualityOf(name)`（`totalMissing`、`duplicateRows`、`idDuplicates`、`idDuplicateRowIndexes`、`placeholders`、`numericLooking`、`constantFields`、`formulaErrors`、`dateStyles`、`lookAlikes`、`parseWarnings`）、`getQualityProfiles()`、`getQualityProfile()`、`getQualityRowCount()`、`getQualityNumericStats()`、`isQualityExcluded()`、`getQualityWritings()`、`getQualityLookAlikeRows()`、`countQualityConversionFailures()`。**没有层时每个 getter 返回 `state` 里那个对象本身**，所以默认路径逐字节不变（测试用 `===` 钉）。层里的 profile 是整份文件的 profile 换上计入的行的计数和样例；类型、读法、`confirmedKeys` 是整份文件的。缓存的键一律是整份文件的 profile 对象，层里的 profile 只给显示用。`countFieldConversionFailures()` 不读层（应用字段配置时它写整份文件 profile 的数）。
- **增量算法**：结果 = f(整份文件的结果, 被排除的行)，每次都从整份文件出发，排除和撤销走同一段代码，只读被排除的行。**影子规则**：一行被排除时，若同一重复组里排在它前面的某一行还计入着，它是“有影子的”：排除它只让个数变小，不改变出现了哪些值、第一次出现的先后和样例；否则“没影子”（合计行、连第一行一起排除的组），只对它碰到的列补算（唯一值、样例、认不出的样例、按单位读取的样例、写法组）。写法组按 `collectFieldWritings()` 留下的第一次出现先后（不可枚举的 `firstOrder`：`textRank` 和排序前的组列表）重新排序，不再扫行；编号重复读 `buildIdDuplicateSummary()` 第 7 个参数留下的重复值和行（`state.idDuplicateKeep`）；日期写法从 `scans.dateStyleRows` 重数；像是空值的写法从 `checkupPlaceholderCells()` 重数，已确认、计入的行里 0 处的保留（计数 0，可以撤销），待确认的去掉。`listRepeatedRowIndexes()` 由 `state.duplicateRowGroups` 得到，不再对全部行建行键。导入不加扫描（调用次数护栏）。
- **作废**：`state.rows` 换了（导入、换工作表）时层设成 `null`、缓存换新，`getQualityLayer()` 另核对 `layer.rows === state.rows`；profile、`typeKey`、`confirmedKeys` 变了走重建路径，层重算；不计入的行变了整层重算。
- **五条刷新路径**：导入不算层（没有排除的行）。筛选不算层，没有筛选且分析的行数等于层的行数时把层的统计拿给 `state.numericStats`。重建（字段配置、恢复自动识别、按空值处理和撤销）在 `intersectExcludedTotals()`、格式一致性和两份统计之后、`refreshCheckupSummary()` 之前调 `refreshQualityLayer(state.numericStats)`。第 5 个触发点 `setRowExclusion()` → `refreshAfterExclusion()`：先 `refreshQualityLayer()`（没有筛选时建一次计入的行的统计，`refreshFilteredAnalysis()` 直接用），再体检、照常筛选，最后 `renderSchema()` 和 `renderQuality()`（v3.1.0 到 v3.4.0 这条路径不调它们）。切换语言不算层。
- **A3 排序缓存**：有筛选时点“不计入分析”，分析要建筛选后的统计，质量页要计入的行的统计。`buildNumericStats(rows, keepSorted)` 在导入和重建算整份文件的统计时，把函数里本来就排好序的数连同 `typeKey`、`confirmedKeys`、`numberStrategy`、`invalidCount` 留进 `state.qualitySortedNumbers`（WeakMap，按 profile）；`buildQualityBoundsFromSorted(excluded)` 读出排除的行的数、合并一遍扣掉，用同样的 `quantile()`、`medianOfSorted()` 和严格越界（二分查找）算质量页读的 11 个键（没有 mean、std）。层上标 `numericStatsPartial`，`refreshFilteredAnalysis()` 只在不是部分统计时才把层的统计交给 `state.numericStats`。留下的数过期（profile、`typeKey`、`confirmedKeys`、`numberStrategy` 任何一个变了）或缺了时返回 `null`，退回 `buildNumericStats(计入的行)`。代价：每个数值列多留一份排好序的数（10 万行 × 6 个数值列约 4 MB）。
- **两格缓存**：`checkupOutlierRows()` 每个 profile 留两格：整份文件的上下界一格、最近一次别的上下界（计入的行的）一格，所以排除再撤销不会每次都扫这一列。
- **写法行的捷径（A1）**：`getQualityLookAlikeRows()` 在层的写法和整份文件“计入的方式相同”（`sameCountedWritings()`：同一个对象，或同样的组和组员、每组主写法相同、首尾空格写法和只有不可见字符的写法相同）时，用整份文件的行去掉排除的行，不读行；否则按层的主写法扫一遍。主写法会随排除而变（契约 28），所以首屏和质量页一样读层。
- **查看区**：第 5 个触发点停在原页（页数变少就到最后一页）；这一类没有行了就关掉并写“这一类已经没有问题行。”。例外是从查看区那一条（I）点的：查看区保持打开（`state.problemView.emptyKind`），下拉框第一项是“疑似合计 / 小计行（已全部不计入分析）”，“导出这一类”禁用，表格外框和翻页那一行隐藏（`setProblemRowsTableShown()`），重画、切换语言、重建以后都保持；选别的类别、关闭、撤销后这一类又有行时清掉。疑似合计全部排除后这一类没有“查看”。
- **查看区那一条和合计卡片（I）**：类别是疑似合计或整行重复时，表格上方有一条（`#problemRowsExclusion`、`#problemRowsExclusionText`、`#problemRowsExclusionAction`）：“这 N 行可以不计入分析：……”（重复是“多出来的 N 行……”）和按钮，排除后是“第 44 行已不计入分析。”和“撤销”；消息写在 `#problemRowsMessage`，焦点到新出现的按钮；有字段草稿时拒绝句写在查看区。按钮只带 `data-exclusion-*`。首屏疑似合计卡片的操作是“这一行不计入分析 / 这 N 行不计入分析”，和重复行卡片一样有提示条、“已处理”和撤销；点击时用卡片自己的 kind。
- **比例条（H）**：彩色段悬停变暗、加高（`brightness(0.9)`、`scaleY(1.5)`，过渡 0.15 s），灰色段不变；卡片底部操作的箭头悬停右移 3 px；点彩色段或深灰段滚到卡片后卡片亮一秒（`flashCheckupCard()`，`is-flash`，用 outline），焦点不动；减少动态效果时只变暗。段是不可聚焦的 `role="img"` 的 span（没有 `tabindex`），只给鼠标。
- **句子**：只用“不计入分析”。报告筛选一节有排除时写“数据质量部分按计入分析的行算，不受筛选影响。”，质量部分顶上和页面同一句；`excludedScope` 是 `{ totalRows, excludedRows, lines }`，v3.1.0 到 v3.4.0 的旧快照（有 `excludedMissing`、没有 `lines`）照样输出新句，只是不带行号。已确认、只在不计入的行里的写法写“「备注」：「N/A」已按空值处理，都在不计入分析的行里。”，撤销它写“……它只出现在不计入分析的行里，计入分析的数不变。”。只在排除的行里的待确认常见写法，“常见写法全部按空值处理”不管它（按钮上的“（N 处）”和列出来的项一致）。
- **全量参照**：测试助手里有一份逐行全量重算的参照（`gLayerFull()`，不进应用代码），夹具、示例和生成的表在三个阶段、多种排除的行上和层逐项比较（`docs/TESTING.md` 第 21 节）。
- **开销**（Edge，10 万 × 20 列，和 16f39a3 交替 5 次）：导入 −0.8%，筛选 −22%（第一次筛选不再建行键），改字段类型 −13%（预估缓存），合计不计入分析 +0.4%，重复不计入分析 +10.1%（质量层约 48 ms + 首屏第一次按新上下界读列约 23 ms，用户接受），有筛选时合计不计入分析 +3.9%（A3）；内存多约 4 MB（A3）。
- **已知**：体检结果“查过的项目”的日期样例读 `state.formatScans.dateStyles` 第一种写法的样例，可能来自不计入分析的行（只在 N = 0 时显示）；“查看”回来后回到原来那张卡片、全站按钮的阴影和按下缩小，这一版不做。

## 7. Statistics（统计分析）

**主要职责**

- 生成数字列的描述统计和文字列的 Top 10（体检和报告也用）。
- 给统计页的每张卡片读数（v4.2.0）：数字、日期、文字、编号四种。
- 对极端有限数值尽量避免求和与均值溢出。

**主要函数**

| 函数组 | 主要函数 |
| --- | --- |
| 数字列统计 | `buildNumericStats()`, `mean()`, `medianOfSorted()`, `quantile()`, `sumNumbers()`, `numericExtents()` |
| 文字列统计 | `buildCategoryStats()`, `countValues()` |
| 数字卡片 | `readNumberColumn()`（每个读得出的数、空的和认不出的格、算在里面的合计行和去掉它们重新求的和）, `buildNumberBars()`, `buildHistogram()` |
| 日期卡片 | `readDateColumn()`（起止、按天 / 月 / 年的行数、最多的那一期） |
| 编号卡片 | `readIdColumn()`（不同的编号数、重复的前 5 个） |
| 统计页（`app/statistics-page.js`） | `redrawStatistics()`, `renderStatistics()`, `readStatisticsColumn()`, `buildStatisticsCard()`, `drawStaleStatistics()`, `drawStatisticsForPrint()` |

`buildNumericStats()` 对每个数值字段输出：

- 有效数量
- 平均值、中位数、最小值、最大值
- Q1、Q3、IQR 上下界和异常值数量
- 合计（v4.2.0；算不出时为 `null`）。v4.2.0 去掉了总体标准差

中位数用 `buildNumericStats()` 已排好序的数组直接取（`medianOfSorted()`）；`median()` 仍是"先排序再取"，供分组、趋势和自定义分析使用。

**统计复用（v2.6.1）**：`commitTabularData()` 和 `rebuildAnalysisFromProfiles()`（刚执行过 `resetFilterState()`）只算一次 `qualityNumericStats`，`numericStats` 指向同一个数组；`refreshFilteredAnalysis()` 在分析行数等于原始行数时也复用它，否则重算。v3.1.0：有不计入分析的行时，`rebuildAnalysisFromProfiles()` 对计入的行另算 `numericStats`，不共用；`refreshFilteredAnalysis()` 的行数比较仍按原始行数，所以有不计入的行时总是重算。筛选只删行、不重排（`filterRowsByConfig()` 是 `rows.filter()`），所以行数相同就是同一批行、同一顺序；这个判断不依赖 `hasActiveFilters()`，也覆盖“设了筛选但所有行都符合”。**两份统计可能是同一个数组，任何代码都不能原地修改其中的数组或对象**（`sort()`、`push()`、改属性），读取方（统计表、质量页、报告、问题行）都只读。

`buildCategoryStats()` 忽略缺失值，以非缺失值为分母计算占比，并只保留频数 Top 10。每项是 `{ field, total, distinctCount, top }`：`distinctCount` 是当前分析行中该字段的不同值个数（与 `countValues()` 口径相同，不受 Top 10 截断影响），也写入报告快照的 `categoryStats`。

`mean()` 和 `sumNumbers()` 会按最大绝对值缩放计算，降低极端有限数导致中间结果溢出的风险。`quantile()` 使用 `(n - 1) × q` 位置上的线性插值。

**输入 / 输出**

- 输入：现在的 profiles 和计入的行。`buildNumericStats()`、`buildCategoryStats()`、`countValues()` 等可以显式接收 rows，没传时用 `getIncludedRows()`。
- 输出：低层 builder 返回数组或对象；`computeAnalysis()` 再把结果写入 `state.numericStats`、`state.categoryStats`。卡片读出来的数放在 `state.statisticsReads`，到下一次刷新为止。
- 无法转换的数字或日期不会改写原值，只会从相应计算中排除。

**与其他模块的关系**

- Application State 在导入、改数据、合计行留着或重新提醒、改类型时触发重算。
- Data Quality 复用 `buildNumericStats(state.rows)` 取得整份表的 IQR 信息。
- UI Rendering 画统计卡片；Report Export 读取统计缓存，并用 `readDateColumn()` 写日期列一节。

### v4.1.1 及以前的趋势和结论

> v4.2.0 去掉了图表下的两句结论、日期趋势、分组和它们的函数（`state.chartInsights`、`buildTrendInsight()`、`findConcentratedCategory()` 等）。下面是去掉之前的说明，契约 20 作废、编号保留。

**图表下的两句结论（v2.7.0）**：分类图（`#categoryChartInsight`）和日期趋势图（`#dateChartInsight`）的画布下面各有一句结论，分别跟随图表当前选择的字段（`#categoryChartField`、`#dateChartField`），状态存在 `state.chartInsights = { category, trend }`，没有可说的时候是空字符串、对应元素带 `hidden`（没有对应类型的字段、所有字段被忽略、分析行为 0 都不显示）。分类句：`buildCategoryInsight(field)` 在 `state.categoryStats` 里找该字段，满足 `isConcentratedCategory(item)`（`top.length > 0`、`distinctCount ≤ INSIGHT_CATEGORY_MAX_DISTINCT`（20）且排第一的类别至少出现 2 次）时写“分类字段「X」中占比最高的类别是……”；不满足时写“「X」取值比较分散（超过 20 个不同值，或没有重复出现的值），不做概括。”，字段在当前范围内没有任何取值时写“「X」当前没有可统计的取值，不做概括。”。`findConcentratedCategory(categoryStats)` 是同一条规则的“取第一个”，分类图的默认字段也用它。`distinctCount` 按当前分析行计算，所以筛选后同一字段的句子会重算，但不会像 v2.6.1 的“主要发现”那样改选字段（图表的选择筛选时不变）。

日期趋势按日期排序；时间跨度超过 120 天时通常按月分桶，year-only 字段按年分桶。基础日期图由自带的 `#dateChartMetric`（第一项“记录数”，其余为有数据的数值字段）和 `#dateChartAggregate`（平均值 avg / 求和 sum，选“记录数”时禁用）决定，默认是每期记录数。新导入时两个下拉框回到“记录数”和平均值；筛选变化保持选择；字段配置变化时，若所选指标仍是有数据的数值字段则保持，否则回到“记录数”。`#dateChartField` 的选项只含有有效日期的日期字段，`populateControls()` 显式把它设为第一项（浏览器本来就选第一项，假 DOM 不会，所以显式赋值）。

基础分类图 `#categoryChartField`（v2.6.1；v2.7.0 起它也决定分类句）：新导入时选 `findConcentratedCategory(state.categoryStats)` 的字段，没有符合的就选第一个分类字段，没有分类字段为空（花名册默认“部门”而不是 20 多个不同值的“姓名”）；筛选变化保持选择；字段配置变化（含疑似缺失值确认和撤销）时，所选字段仍是分类字段则保持，否则按上面的规则重选。日期趋势图和分类图的“重建时保持选择”共用 `populateControls({ keepChartSelections: true })`，导入时不传。默认值读的是导入或重建时按全部行算好的 `state.categoryStats`。

趋势句是对 `#dateChartField` 当前选中的字段调用 `buildTrendInsight()`，它固定调用 `buildDateTrend(dateField, "")`，比较当前分析行第一期和最后一期的记录数，不受数值字段、`#dateChartMetric` 或 `#dateChartAggregate` 影响；选中的字段在筛选后没有有效日期时显示该函数现有的“……里没有认得出的日期，因此未生成趋势结论。”。首尾相同时写“……从 A 到 B 基本持平。”，不给变化幅度；上升或下降时给出变化幅度。每期至少 1 条记录，首期不会为 0，因此不再有“首期为 0”的分支。按月分桶时，如果该日期字段的最后一个日期早于当月最后一天；或按年分桶时，最后一个带月日的日期早于当年 12 月 31 日，`buildPartialPeriodNote()` 会在结论末尾追加“注意：最后一期（…）的数据截至 M 月 D 日，可能不完整，比较结果仅供参考。”。它不剔除最后一期，也不改变比较方式；按天分桶、只有年份（如“2025”）的值、只有一个时间点或没有有效日期时不加注释。日期按 `parseFieldDate()` 的 UTC 日历日和 `getDateTrendKey()` 的分桶键判断，不受运行时区影响。

## 8. Filtering（筛选；v4.2.0 已去掉）

> v4.2.0 去掉了筛选：没有 `state.filters`、`filteredRows`、`filterSourceRows` 和 `getAnalysisRows()`，普通分析直接读 `getIncludedRows()`。要只看有问题的行，用数据表上的“只看有问题的行”，它只管数据表显示哪些行，不影响统计。这一节是 v4.1.1 及以前的说明，留给查旧版本时用。

**主要职责**

- 支持一个分类字段、一个数值字段和一个日期字段同时筛选。
- 三类条件使用 AND 组合。
- 每次都从计入分析的行（`getIncludedRows()`，v3.1.0；没有不计入的行时就是原始 `state.rows`）重新计算，不在旧筛选结果上叠加。
- 筛选后刷新当前分析，但不改变原始质量页。

**主要函数**

- `createEmptyFilterConfig()`：创建 `{ category: null, numeric: null, date: null }`。
- `initializeFilterControls()`：根据当前字段类型和原始数据建立可用控件。
- `getCategoryFilterOptions()`：从计入分析的行建立分类值、空值和计数（v3.1.0 前是原始行）。
- `updateNumericFilterField()` / `updateDateFilterField()`：按计入分析的行设置有效范围。
- `readFilterConfig()`：把 DOM 输入验证并转换为筛选配置。
- `filterRowsByConfig(rows, filters)`：不改写输入的筛选核心，返回新的数组。
- `applyFilters()`：阻止未应用字段草稿，提交筛选并刷新分析。
- `clearAllFilters()` / `resetFilterState()`：恢复全部计入分析的行。
- `refreshFilteredAnalysis()`：重算当前统计、结论、图表、自定义分析和导出状态（“数据”不跟筛选，v3.5.0 前这里还重画预览）。

筛选规则：

- 分类：可多选；缺失值被规范为空字符串，并以“（空值）”显示，因此可以显式筛选空值。
- 数值：包含最小值和最大值边界；缺失或转换失败的值不匹配。
- 日期：包含 UTC 开始日 00:00:00 到结束日 23:59:59.999；无效日期不匹配。
- 分类、数值、日期条件逐项 AND。

**输入 / 输出**

- 输入：计入分析的行和 `{ category, numeric, date }`；日期分支还会通过 `parseFieldDate()` 隐式读取当前 profile 的 `dateStrategy`，因此它不是严格纯函数。
- 输出：新的 `filteredRows` 数组和已应用的 `state.filters`。
- 即使筛选结果为 0 行，也属于受支持状态。

**与其他模块的关系**

- Profiling 决定哪些字段可出现在各类筛选控件中。
- Statistics、Visualization、图表结论和“导出当前分析的行”通过 `getAnalysisRows()` 使用筛选结果；“数据”不跟筛选（v3.5.0 前的预览跟）。
- Data Quality 继续使用原始行。
- 字段类型变化会清除筛选，避免旧条件与新类型不一致。
- `refreshFilteredAnalysis()` 在重算期间临时清空 `analysisCompletedAt`，防止导出中间状态。

## 9. Visualization（可视化；v4.2.0 已去掉）

> v4.2.0 去掉了 Chart.js、三张图、自定义分析和报告里的图片。统计页的柱子是 HTML 和 CSS 画的（`buildStatisticsBars()`），对读屏隐藏，数字都另有文字。这一节是 v4.1.1 及以前的说明，留给查旧版本时用。

**主要职责**

- 使用 Chart.js 渲染基础分布、Top 10、日期趋势和分组图。
- 渲染 V2 自定义分析图表。
- 统一保存和销毁 Chart 实例。
- 为 HTML 报告提供当前可见图表的图片快照。

**主要函数**

| 图表范围 | 主要函数 |
| --- | --- |
| 基础图表入口 | `renderCharts()` |
| 数值分布 | `renderNumericDistributionChart()` → `getNumericValues()` → `buildDiscreteValueCounts()`，返回 null 时用 `buildHistogram()`。当前分析行的有效值全是整数、最大值减最小值不超过 11 且字段不是百分比格式时，从最小值到最大值每个整数一根柱子（无人选的值计 0）；否则仍是 10 个等宽区间 |
| 分类 Top 10 | `renderCategoryTopChart()` → `countValues()`；默认字段由 `populateControls()` 经 `findConcentratedCategory()` 选出 |
| 日期趋势 | `renderDateTrendChart()` → `getDateChartSelection()` → `buildDateChartTrend()` → `buildTrendFromRows()`（count / avg / sum，分桶规则与 `buildDateTrend()` 相同；`buildDateTrend()` 仍供趋势结论使用） |
| V2 自定义图 | `renderV2TopGroupChart()`, `renderV2TrendChart()` |
| 公共配置 | `chartOptions()` |
| 生命周期 | `destroyChart()`, `drawEmptyChart()` |

**打开时再画（v3.5.1）**：图表模块的三张图只在看得见时（`areChartsShown()`：当前模块是图表，且不在上传页）才创建实例。

- 导入、筛选、重建、不计入分析、切换语言都调 `refreshCharts()`：看得见就照旧画；看不见时 `renderCharts({ draw: false })` 只写标题、`aria-label` 和空状态的句子，销毁旧实例，记 `state.chartsStale = true`。图表结论和 `populateControls()` 的时机不变。
- 过期的图由 `drawStaleCharts()` 补画：`showModule()` 切到图表模块后、导出报告取图前（`report.js`）、`beforeprint`（`drawChartsForPrint()`）。改图表下拉时本来就看得见，立即画。
- 打印补画后停掉动画，再把像素写回画布一次（`putImageData`）：`beforeprint` 里刚画的画布会被 Chromium 按矢量打印，Chart.js 清画布的那一步会盖掉同页文字。在上传页打印不补画。
- 看不见的模块用 `visibility: hidden`，所以没打开图表就导出报告时补画的尺寸也对，图片和打开过再导出逐字节相同。
- 自定义分析的图不动（点了才画）。
- 开销（Edge，和 ed5f9ae 交替各 5 次取中位数）：示例导入 340 → 265 ms，10 万行 × 20 列导入 8682 → 7818 ms、改字段类型 2976 → 2367 ms、不计入分析 1832 → 1730 ms；没打开过图表时导出报告多 381 ms（674 → 1055 ms），再导出不变。

所有实例以 canvas ID 为键保存在 `state.charts`。基础 renderer 会在重建前调用 `destroyChart(id)`；V2 由其控制器先销毁旧实例。新数据导入时 `resetAnalysisState()` 销毁全部图表。

**输入 / 输出**

- 输入：当前分析行、已应用字段类型、图表选择控件和 Chart.js 全局对象。
- 输出：canvas 上的 Chart.js 图表、标题和 `aria-label`，以及登记在 `state.charts` 中的实例。
- 缺少可用字段、有效值或 Chart.js 时，`drawEmptyChart(canvas, text)` 显示空状态，不创建实例。v3.0.0 起它不在画布上画字，而是把原句逐字写进画布后面的静态段落 `#<canvas id>Empty`（`.empty-state.chart-empty`，叠在图表框上），画布留空；`destroyChart()` 经 `clearChartEmpty()` 清掉这句，所以下一张真正的图出来时文字就消失。

**与其他模块的关系**

- Statistics 提供 histogram、分类计数、分组聚合和日期趋势。
- Filtering 和字段配置变化会触发图表重建。
- UI Rendering 提供 canvas、标题和选择控件。
- Report Export 的 `captureCurrentChartImages()` 读取 `state.charts`、标题 DOM 和隐藏状态；当前通常捕获 PNG，`isSafeChartDataUrl()` 只允许 PNG、JPEG 或 WebP Data URL 进入报告。

当前图表函数同时读取 DOM、读取 state、计算数据、更新标题并创建实例；Visualization 目前是逻辑模块，不是独立依赖层。

## 10. Report / Data Export（报告与数据导出）

**主要职责**

- 导出整理好的表（CSV / xlsx）和改动清单（v4.0.0，见“改数据（v4.0.0）”）。
- 导出跳转条现在走的那些行（v4.4.0；以前是查看区里打开着的那一类）。
- 生成 HTML 体检报告（可以在浏览器里打印成 PDF；v3.2.0 删去了 Markdown 报告，v4.2.0 起没有图片）。
- 保持字段顺序、UTF-8 BOM、文件名安全和内容转义。
- 分析没完成时不能导出报告。

v4.2.0 起三种文件都从顶栏“导出”打开的面板里下载，见“做减法（v4.2.0）”；v4.3.0 起整理好的表就是数据表里看到的，见“一套改法（v4.3.0）”。下面各种导出的文件名格式都按单个工作表写；多工作表文件在原文件名后加 `_表名`（见“换工作表（v3.2.1）”）。

### 数据 CSV

> v4.2.0 去掉了“导出筛选后的行”：`exportProcessedCsv()`、`getProcessedExportRows()`、`buildCsvExportContent()`、`buildDataExportFileName()` 都没有了。共用的 `buildCsvTableContent()`、`sanitizeCsvExportValue()` 和 `createUtf8BomBlob()` 照旧，由整理好的表、改动清单和问题行使用。

```text
exportProcessedCsv(mode)
→ getProcessedExportRows(mode)
→ buildCsvExportContent()
→ sanitizeCsvExportValue()
→ buildDataExportFileName()
→ downloadUtf8TextFile()
```

- 只有 `filtered` 一种（界面上叫“当前分析的行”），使用 `getAnalysisRows()`；文件名 `<原文件名>_当前分析_<yyyymmdd>.csv`（v3.1.0 前是 `_filtered`），状态行“已导出当前分析的 40 行：…”；有不计入分析的行时，导出区说明后加“不含不计入分析的 2 行。”（`formatDataExportExcludedNote()`）。v3.1.0 删去了 `deduplicated`（去重后 CSV），别的 `mode` 抛错。
- `buildCsvExportContent()` 保留原字段顺序，按 `readCsvExportCell()` 取值（行里没有这个字段或值为 `null` / `undefined` 时为空），交给 `buildCsvTableContent(headers, cellRows)`：表头和每个单元格都经 `sanitizeCsvExportValue()`，通过 PapaParse 生成 CRLF CSV。数据导出（当前分析的行）、问题行导出和写法统一的两个导出共用这一个函数（v3.1.0 前数据导出有两种）。
- `sanitizeCsvExportValue()` 中和可能触发电子表格公式的前缀，同时保留合法负数；整格正好是 `-` 或 `--` 也不加（v4.3.0，判断在 `needsCsvQuote()`，导出面板数格数用同一个函数）。
- `createUtf8BomBlob()` 添加 UTF-8 BOM。

### 问题行 CSV（v2.6.0；v4.4.0 起从跳转条导出）

```text
exportDataJumpRows()（app/data-jump.js）
→ finishDataCellEdit()，recheckBeforeAction()
→ listDataJumpExport(state.dataJump)：{ items: [{ index, line, note }], category }
→ buildProblemRowsCsvContent(list, listCleanedFields())
→ buildProblemRowsCsvHeaders() + buildCsvTableContent()
→ buildProblemRowsFileName(category)
→ downloadUtf8TextFile()
```

- 门禁用 `canExportProcessedData()`，并要求跳转条上有处。攒着改时先重新体检，跳转条按体检后的重取，再导出。
- 导出的是跳转条现在走的那些处所在的行，**一行只出一次**，按表里的先后；下拉框里选了某一类就是那一类。从卡片打开的不含“不用改”的地方，和条上看到的一样。没有导入的行（读取时有疑问里整行空白的那些）不在表里，也就不在文件里；载入说明里有总数。
- 列为“文件行号”“说明”，再加整理好的表里的列（原顺序，去掉的列不含）。额外两列和原字段同名时加“（2）”，再冲突就递增，原字段名不变。单元格是数据表里看到的内容。
- “说明”：处都在一列里时就是问题行的说明（`空值`）；在几列里时每处带列名，用“；”接起来（`「订单号」空值；「日期」空值`）；整行的类写组号、理由；“写着合计，但对不上”写 `写着合计或小计`。
- 文件名 `<原文件名>_问题行_<类别>[_<字段>][_<写法>]_<yyyymmdd>.csv`，类别用短名（`PROBLEM_KIND_FILE_NAMES`：空值、认不出、偏大或偏小、整行重复、编号重复、像是空值的写法、读取有疑问、疑似合计、公式错误、日期写法、写法不一样、写着合计）。只涉及一列时带列名；像是空值的写法只有一列一种写法时才带写法。只对日期之前的部分做 `buildLabeledFileName()`（清理用 `cleanFileNamePart()`，最多 80 个字符），日期总在末尾；写法 N/A 变成 N-A。
- 结果写在跳转条下面：“已导出 N 行：文件名”或“导出失败：…”。它不是整理好的表，导出以后换文件照旧先问。

### 标准化导出（v2.10.0；v4.1.0 起变成“统一写法”这一步）

> v4.1.0 起导出页没有这个选项，`checkStandardizedExport()`、`buildStandardizedExport()`、`exportStandardizedData()`、`clearStandardizedExport()` 和 `state.standardizedExport` 都去掉了。**下面的单格规则没变**，由数据区的“统一写法”用（`buildStandardizeRule()`、`standardizeDateCell()` 等，`source: "standardize"`）；页面、两份导出和作废的部分是 v2.10.0–v4.0.0 时的说明。

导出区的第二个选项（v3.1.0 删去去重后的导出之前是第三个）。先点“检查会改哪些格”，按已应用的字段配置把全部原始行逐格过一遍，页面列出每列会改写多少格、哪些格保持原值；再导出“写法统一的表”和“改动清单”。**只多一个导出，现有结果一律不变**：`state.rows`、profile、类型、缺失计数、统计、图表、筛选、质量页数字、问题行、报告、筛选后 / 去重后两种 CSV 都不变（护栏测试在 stage3 和全部示例上核对检查前后 `state.rows` 和两种导出逐字相同）。

```text
checkStandardizedExport()                      # 只在点“检查会改哪些格”时
→ buildStandardizedExport(rows, fields, profiles, confirmations)
  → buildStandardizeRule()  每个字段取一次：profile、已确认的写法、策略、findCurrencyMode()
  → standardizeDateCell() / standardizeNumberCell() / standardizeTextCell()   （parsing.js，按字段 × 不同原文记忆）
→ state.standardizedExport → renderStandardizedExport() → updateExportButtons()

exportStandardizedData("data")    → buildStandardizedCsvContent() → buildStandardizedCellRows() + buildCsvTableContent()
exportStandardizedData("changes") → buildStandardizedChangesCsvContent(…, limit) → buildCsvTableContent()
→ buildStandardizedFileName() → downloadUtf8TextFile()
```

**单格规则**（每格返回 `{ value, action }`；`action` 为空表示原样导出、不进清单；保持原值的格一律逐字原样，连首尾空格也不去）：

| 字段 | 规则 |
| --- | --- |
| 所有未忽略的字段 | 只有空白的格清空，记“去首尾空格”；已确认的疑似缺失值清空，记“已按空值处理的写法，清空” |
| 日期（不按年份读） | `toDate(value, dateStrategy)` 读得出、没写时间的格写成 `YYYY-MM-DD`（已是这种写法只带首尾空格的，记“去首尾空格”）。保持原值：带时间（含只写了时区的英文日期）；读不成日期；日月顺序无法确定（`matchDayOrMonthFirstDate()` 匹配、两段都 ≤ 12 且不相等、`order` 是 none 或 conflict）；未确认的疑似缺失值。v3.3.0：带 12 小时制时间的（3/5/2025 2:30 PM）同样算带时间、保持原值；序数日（March 5th, 2025）和两位年份（3/5/25、5-Mar-25）改写成 `YYYY-MM-DD`（两位年份由 `fullYearOf()` 补成四位） |
| 按年份读的日期字段 | 不改写日期，其余按文本规则 |
| 数值 | 按字段数字策略读得出、写法不是纯数字（去首尾空格后 `^-?\d+(?:\.\d+)?$`）的格改写成纯数字，只做字符串变换，不经过浮点：去掉会计括号（写成 `-`）、唯一的货币符号、开头的 `+`、千分位逗号和空格分组、单位；`.5` 补成 `0.5`、`5.` 去掉小数点；万 / 亿用 `shiftDecimalText()` 移动小数点，只去掉移位留下的前导零；数字本身按原文保留（`+007` → `007`，`1,234.50` → `1234.50`）。改写结果读出是 0 时去掉开头的 `-`（`(0)` → `0`）。纯数字只去首尾空格。保持原值：百分比、科学计数法、货币符号不一致（一列的可读格里出现两种以上，`￥` 和 `¥` 算一种）、读不成数字、未确认的疑似缺失值；兜底：改写结果用 `toPlainNumber()` 读回来不是原来那个数（两边都是 0 时按 `===`，其余按 `Object.is`）就保持原值，记“无法安全改写，保持原值”（测试保证现有数据上不触发）。v3.3.0：英文单位和前置货币代码和中文单位一样去掉（`200 EUR`、`USD 200` → `200`）；`$-` → `0`，`$(1,200.00)` → `-1200.00`，`$(0)` → `0`；科学计数法的判断只看 `matchNumberWithUnit()` 取出的数字部分（R4：v3.3.0 的原型把 `200 EUR`、`2 years`、`10 miles` 里的 e 当成科学计数法、保持原值，正式实现修好），`1e3`、`1.2E5` 仍保持原值（`keptScientific`） |
| 分类、ID | 去掉 `trim()` 能去的首尾空白（含 U+3000、U+00A0、U+FEFF）；零宽字符、全角字母、大小写不改，只有不可见字符的格原样；未确认的疑似缺失值只去空格 |
| 被忽略的字段 | 整列原样，包括已确认的疑似缺失值 |

- **整表汇总**：外层按行、内层按字段，清单天然按行、再按字段排好。`state.standardizedExport = { counts, cells, totals, cellCount }`：`counts` 每字段一项 `{ field, typeKey, kind, currencyMode, unit, date, number, placeholder, trim, kept, keptByAction, keptSamples, orderHint }`；`cells` 是四个平行数组（行下标、字段下标、动作码 `STANDARDIZE_ACTIONS`、导出值，保持原值的格存 `undefined`），不存行对象副本，原值和文件行号在导出时现取。
- **日月顺序提示**（`orderHint`）：已应用 `dateStrategy.order` 是 dmy / mdy 的日期字段，用 `buildDateStrategy()` 对导出后的非缺失值重算；顺序变了、并且有导出值原来读得出、按重算后的策略读不出时提示——典型是唯一的顺序证据格被改写，剩下的带时间的写法保持原值，再导入时读不成日期。普通的 dmy / mdy 列全部改写后不提示（它们再导入仍是日期）。
- **时机和作废**：三条刷新路径都不计算；导入、字段配置应用 / 恢复、疑似缺失值确认 / 撤销后作废（`clearStandardizedExport()`，面板收起、表格和状态行清空），筛选不影响（结果基于原始数据）。
- **页面**：`#dataExportSection` 里 `.data-export-options` 的第二个 `.data-export-option`（v3.1.0 前是第三个）（`#checkStandardizedExport`、门禁说明 `#standardizedExportGate`），选项下方的静态面板 `#standardizedExportPanel`（摘要句、检查表 `#standardizedExportTable`、`#exportStandardizedCsv`、`#exportStandardizedChanges`、状态行 `#standardizedExportStatus`）。检查表只列有改动、保持原值、按年份读或有顺序提示的字段，字段名下面可有三条说明（按年份读取、单位不写进导出文件、顺序提示）；被忽略的字段只在摘要句里计数；没有任何改动时写“没有需要统一写法的单元格，导出的数据与原始数据相同。”。打印样式隐藏两个导出按钮。
- **门禁**：检查按钮与报告同条件（`canCheckStandardizedExport()` = `canExportReport()`）；两个导出按钮还要求有检查结果；改动清单 0 条时“导出改动清单”禁用。检查后又出现未应用的字段草稿时三个按钮都禁用并写原因，检查结果不作废。
- **两份导出**：都经过 `buildCsvTableContent()`（公式中和照旧，改动清单的“原值”列也中和），UTF-8 BOM、CRLF。改动清单列为“文件行号、字段、原值、导出值、处理”，行号查不到为空；最多 `STANDARDIZED_CHANGE_LIMIT`（1,048,575，Excel 一张表的行数减表头）条，超出时只导出前 N 条，文件名 `<原文件名>_写法统一改动清单_前1048575条_<yyyymmdd>.csv`、状态行“只导出了前 1,048,575 条，共 M 条”，检查表计数仍是全部。写法统一的表是 `<原文件名>_写法统一_<yyyymmdd>.csv`，全部原始行、原字段顺序、原表头（单位不写进表头）。
- **性能**（本机 Node 24、假 DOM，10 万行 × 20 列）：刷新路径与 v2.9.0 交替各 5 次取中位数，导入 +0.4%、筛选 +1.1%、重建 −0.2%（不在刷新路径里）。检查约 1.6 s（干净数据：纯数字和标准日期）、约 3.9 s（最坏情况：每格都要改写或保持原值，200 万格）；最坏情况检查结果约占 108 MB，导出改动清单（到上限 1,048,575 条，约 60 MB）约 2.55 s，峰值 RSS 约 1.22 GB（不设上限时 200 万条约 5.5 s、1.89 GB）。

### HTML 报告

```text
exportHtmlReport()
→ buildReportData()
→ buildHtmlReport()
→ buildReportFileName("html")
→ downloadUtf8TextFile()
```

v4.2.0 的变化：去掉“筛选条件”“日期趋势摘要”“自定义分组分析结果”“当前图表”“自动分析结论”五节、“筛除行数”一项和标准差列；“数字列统计”加“合计”列（百分比列写 —），有算在里面的合计行时表下写一句（`buildReportTotalsCounted()`，行号来自 `listCountedTotalRows()`）；加“日期列”一节（没有日期列就没有这一节）；“不计入分析：……”移到“数据规模”末尾。报告里没有图片。

v4.3.0 的变化：去掉“不计入分析：……”和“已按空值处理”的内容，“像是空值的写法”的表去掉“按空值处理后的影响”一列；点过“不用改”时在“数据质量报告”后面多一节“不用改”（`buildReportKept()`：每类几处、哪些文件行，最多 20 个），留着的合计行在“数据规模”里写“没算的合计行数”。一处也没点过时没有这一节。

v3.2.0 删去了 Markdown 报告（`buildMarkdownReport()`、`buildMarkdownTable()`、`escapeMarkdownCell()`、`escapeMarkdownText()`、`exportMarkdownReport()` 和按钮），`buildReportFileName()` 保留 `extension` 参数、总是写 `.html`。报告的句子、`<html lang>` 和文件名跟导出那一刻的界面语言。

**主要函数**

- `canExportReport()` / `canExportProcessedData()`：导出门禁。
- `buildReportData()`：从当前状态建立报告快照（句子按导出那一刻的语言写）。v4.3.0 起有 `kept`、`keptTotals` 和 `dataScale.keptTotalRows`；旧快照的 `exclusions` 不理会。
- `buildReportDateColumns()`（v4.2.0）：日期列一节的数。v4.1.1 及以前的 `buildReportDateTrends()`、`buildReportCustomAnalysis()`、快照里的 `filters` 和 `insights` 都没有了；`normalizeReportSnapshot()` 读旧快照时不理会它们。
- `normalizeReportSnapshot()`：为缺少可选部分的快照提供默认结构。
- `buildHtmlReport()`：生成最终文本。
- `escapeHtml()` 和 `cleanFileNamePart()`：处理输出边界。
- `downloadUtf8TextFile()`：通过 Blob、Object URL 和临时 `<a>` 触发本地下载。

**输入 / 输出**

- 整理好的表和改动清单读 `getCurrentTable()`；输出为带 BOM 的 CSV 或 xlsx 下载。
- 报告输入为当前分析快照；输出为带 BOM 的 `.html` 下载。
- 报告的质量部分和统计部分都按计入的行算。
- 报告快照中，`fieldTypes[].conversionFailureSamples` 和 `numericStats[].invalidCount` 都按计入分析的行算。报告的数值统计表含“认不出”列，字段类型表的转换失败格附带样例；`normalizeReportSnapshot()` 对旧快照缺少的这些字段补 0 或空数组。
- 报告快照的 `headerDetection` 复制自 `state.headerDetection`，没有跳过标题行时为 `null`。有值时，报告在数据来源信息里“工作表名称”之后加一项“表头位置”，内容与状态栏相同，由 `formatHeaderDetectionNote()` 生成并转义。`normalizeReportSnapshot()` 对没有这个字段的旧快照取 `null`，报告里不写这一项。
- 报告快照的 `quality.idDuplicates` 复制自 `state.idDuplicates`，没有 ID 字段时为 `[]`。报告在“偏大或偏小的值”之后加“编号重复”一节：由 `buildReportIdDuplicateSection()` 生成同一份内容，列出的值和疑似非唯一字段合成一张“字段 / 重复值 / 出现次数 / 文件行号 / 说明”表（疑似非唯一字段占一行，前三列写“—”，提示放在说明列），超出 10 个值和没有重复值的字段写在表后；没有 ID 字段时写“未识别到 ID 字段。”。质量摘要句末尾追加“；编号重复：N 个字段”。表格经 `buildHtmlReportTable()` 转义。`normalizeReportSnapshot()` 对没有这个字段的旧快照取 `null`，这一节和摘要里的这一项都不输出。
- 报告快照的 `quality.placeholders` 由 `buildReportPlaceholders()` 生成：（v4.3.0 前）`{ confirmed: [{ field, key, rawValues, count, fieldIgnored }], pending: [{ field, key, tier, rawValues, count, rowNumbers, effect }] }`，`effect` 是质量页上同样的“按空值处理后，空值 0 → 1，类型仍为数值”文字。报告在“各字段空值情况”之后加“像是空值的写法”一节：由 `buildReportPlaceholderSection()` 生成同一份内容，已确认的写成“字段 / 写法 / 出现次数 / 状态”表（被忽略的字段状态为“已按空值处理（字段已忽略）”），待确认的写成“字段 / 写法 / 档位 / 出现次数 / 文件行号 / 按空值处理后的影响”表，有第二档写法时表后加一条以“说明：”开头的提示；快照存在但没有检出时写“没有发现像是空值的写法。”。只有有检出或有确认时，质量摘要句才追加“；像是空值的写法：N 个字段”（N 同质量页 pill）。表格经 `buildHtmlReportTable()` 转义。`normalizeReportSnapshot()` 遇到缺少这个字段或 `confirmed` / `pending` 不是数组的快照取 `null`，这一节和摘要里的这一项都不输出。
- 报告快照的 `quality.suspectedTotals`（全部行，深拷贝）和 `quality.formulaErrors`（深拷贝，带 `fieldIgnored`）来自 `state`，不随筛选变化；旧快照为 `null`。`buildReportRowNoteSections()` 生成两节和摘要计数：“空值总数”那段之后加“疑似合计 / 小计行：N 行”“公式错误：N 个单元格”，“各字段空值情况”之前加两节，文字和质量页相同。没有命中时节和计数都不输出。疑似合计最多列 `SUSPECTED_TOTAL_LIST_LIMIT`（20）条，超出时写“共 N 行，只列出前 20 行。”，摘要计数写全部行数；报告没有“查看”，不写“全部行请点「查看」”。
- 这两节的说明句放在列表之前，和页面同文：`format.js` 的 `SUSPECTED_TOTAL_NOTE`、`FORMULA_ERROR_NOTE` 给报告用，`index.html` 里是静态文字，两条测试固定两边相同。
- 报告快照的 `quality.dateStyles`、`quality.constantFields`、`quality.lookAlikes`（v2.9.0，深拷贝，含 `invisibleOnlyCount`）来自 `state`，不随筛选变化；旧快照为 `null`。`buildReportFormatSections()` 给报告加三节，位置在“各字段空值情况”和“按单位读取的数字”之后、“像是空值的写法”之前，只在有内容时输出，说明句用 `DATE_STYLE_NOTE`、`CONSTANT_FIELD_NOTE`、`LOOK_ALIKE_NOTE`。摘要只计问题：“日期写法混用：N 个字段”“同一个值，写法不一样：N 个字段”（N > 0）；常量列不进摘要。
- 报告快照的 `fieldTypes[].numberUnit`、`quality.numberConversions` 和 `quality.numericLooking`，以及“按单位读取的数字”“像是数字的文本列”两节和带单位的字段标签，见“数字策略”。

**与其他模块的关系**

- Application State 提供来源、完成时间和导出门禁。
- Data Quality 和 Statistics 提供报告快照。
- UI Rendering 控制按钮、进行中状态和成功/失败提示。

当前 `buildReportData()` 直接读取全局 state，这是未来拆分时需要先明确的边界。

v2.1.2 维护补丁将 `buildReportData()` 和 `normalizeReportSnapshot()` 中的报告版本标识统一为 `v2.1.2`，与 README 和包版本一致。

## 11. UI Rendering（界面渲染）

**主要职责**

- 缓存页面节点并在脚本加载时绑定事件。
- 渲染数据体检、数据表、统计三个模块（v4.4.0），以及类型菜单和导出面板。
- 管理加载、错误、成功的消息，模块切换（一次显示一个模块，v3.0.0）和侧栏开合。
- 在数据集切换时清理旧 DOM。

**主要函数**

| UI 范围 | 主要函数 |
| --- | --- |
| 导航与工作区 | `setupResultNavigation()`, `setupWorkspaceNavigation()`, `showResultsWorkspace()`, `showModule()`, `showUploadPage()`, `returnToAnalysis()`（后四个 v3.0.0，`showModule()` 等在 `script.js`） |
| 侧栏（v3.0.0） | `renderSidebar()`, `isSidebarWide()`, `isSidebarOpen()`, `openSidebar()`, `closeSidebar()`, `toggleSidebar()`, `syncSidebarToggle()`, `handleSidebarKeydown()`, `toggleSidebarFields()` |
| 导入状态 | `setImportBusy()`, `setStatus()`, `showError()`, `resetStatusNote()`, `toggleStatusNote()` |
| 按什么读（v4.2.0） | `toggleFieldTypeMenu()`, `openFieldTypeMenu()`, `renderFieldTypeMenu()`, `refreshFieldTypeMenu()`, `closeFieldTypeMenu()`, `handleFieldTypeMenuClick()`, `changeFieldType()`, `renderFieldTypeNotice()`, `renderSidebarTypes()` |
| 截断的单元格（v3.0.0） | `showTruncatedCellTitle()` |
| 统计页（v4.2.0） | `renderStatistics()`, `buildStatisticsCard()`, `buildNumberCardHtml()`, `buildDateCardHtml()`, `buildTextCardHtml()`, `buildIdCardHtml()`, `showStatisticsCard()`, `handleStatisticsClick()` |
| 数据体检（v3.4.0） | `refreshCheckupSummary()`（算）；`renderCheckup()`、`renderCheckupCards()`、`renderCheckupHandled()`、`renderCheckupChecked()`（画）；`handleCheckupClick()`、`handleCheckupHandledClick()`、`writeCheckupToast()`、`keepCheckupCard()`、`remindCheckupPlaces()`（v4.3.0）；侧栏圆点 `getCheckupKindsByField()` |
| 其他发现（v4.4.0，`app/findings.js`） | `renderCheckupOthers()`, `buildFindingHtml()`, `buildFindingBodyHtml()`, `listFindingItems()`, `isFindingOnCard()`, `isFindingFoldable()`, `toggleFinding()`, `showWholeFinding()`, `hasMaybeBatch()`, `handleCheckupFindingClick()` |
| 数据区（v3.5.0） | `getDataAreaRows()`, `buildDataAreaCellHtml()`, `renderDataArea()`, `goToDataPage()`, `goToDataRow()`, `clearDataArea()`；逐处跳转条 `openDataJump()`, `renderDataJump()`, `locateDataJump()`, `stepDataJump()`, `selectDataJumpCategory()`, `backFromDataJump()`, `closeDataJump()`, `refreshDataJump()`, `keepDataJumpPlace()`, `remindDataJumpPlace()`（v4.3.0），`listDataJumpExport()`, `exportDataJumpRows()`（v4.4.0） |
| 分页 | `getRowPage()`, `movePage()`, `setPagerButtons()` |
| 只看有问题的行（v4.2.0） | `toggleDataView()`, `setDataView()`, `refreshDataView()`, `listDataViewRows()`, `dataViewPageOf()`, `stepDataViewRow()`, `showDataView()`, `renderDataView()` |
| 怎么操作（v4.2.0） | `renderDataHowTo()`, `toggleDataHowTo()`, `closeDataHowToSheet()`, `sizeDataTable()` |
| 分析范围 | `renderAnalysisScope()`, `updateAnalysisScope()` |
| 统计页上面那一条 | `renderAnalysisContainsNotes()`, `handleAnalysisNoteClick()` |
| 导出 | `toggleExportPanel()`, `openExportPanel()`, `closeExportPanel()`, `setExportFormat()`, `updateExportButtons()`, `setExportStatus()`, `clearExportStatuses()` |
| 全量清理 | `resetAnalysisState()` |

当前的刷新路径，都是先 `computeAnalysis()` 再 `drawAnalysis()`（v4.4.1）：

```text
commitTabularData()             # 新数据集                           "table"
recheckEditedTable()            # 改数据（v4.0.0，edits.js）          "table"
rebuildAnalysisFromProfiles()   # 改类型                             "types"
refreshAfterKeeping(kind)       # 不用改、重新提醒（v4.3.0）          合计行 "counted"，其余类 "kept"
rerenderForLanguage()           # 切换语言                           只画
```

编号沿用以前的：1 导入，3 改类型，5 不用改，6 改数据；第 2 条（以前几条共用的 `refreshAnalysis()`）并进了“算”，第 4 条（按空值处理）v4.3.0 去掉。

以下关于图表、结论和自定义分析的说明是 v4.1.1 及以前的。图表结论（`renderChartInsights()`）排在 `populateControls()` 和 `renderCharts()` 之后，因为它读图表下拉框的值；它不放在 `renderCharts()` 里面，因为 `window.Chart` 不存在时 `renderCharts()` 会提前返回，而结论和报告快照不依赖 Chart.js。分类 / 趋势下拉框变化时，`script.js` 只重算各自那一句（趋势句在 10 万行上约 0.7 s，不能挂到所有图表下拉框上）。执行顺序是当前行为契约的一部分。三条路径都不计算标准化导出（v2.10.0，v4.1.0 去掉）：`buildStandardizedExport()` 只在点“检查会改哪些格”时调用（有调用次数护栏）；`commitTabularData()` 和 `rebuildAnalysisFromProfiles()` 只调用 `clearStandardizedExport()` 作废上一次检查，`refreshFilteredAnalysis()` 不碰它。

**输入 / 输出**

- 输入：全局 state、DOM 事件和控件值。
- 输出：`innerHTML`、`textContent`、class、disabled、ARIA 属性、滚动和焦点等浏览器副作用。
- 表格和文本模板在写入 `innerHTML` 前使用 `escapeHtml()`；状态文字优先使用 `textContent`。
- 状态栏（v2.8.0）：`body.has-results #statusPanel.success:not(.has-note)` 隐藏导入成功后的普通消息。消息带说明句（表头位置、疑似合计、公式错误）时，`commitTabularData()` 经 `setStatus(message, tone, true)` 加 `has-note` 类，状态栏留在页面上；之后任何一条 `setStatus()` 消息都整体替换 `className`，所以导出报告成功后这条说明和状态栏一起消失（已接受，留给阶段五）。状态栏也没有关闭按钮。表头说明从 v2.2.0 加入起到 v2.8.0 之前，导入成功时都被旧规则 `#statusPanel.success` 隐藏，只在 DOM 里。
- 状态栏的外层（v3.0.0）：`#statusPanel` 的文字、类名、`role` 和上面的 `has-note` 规则都不变，外面包了一层 `#statusNote`。`setStatus()` 把消息类别写进 `#statusNote` 的 `data-tone`（没有类别时为 `loading`），`showError()` 写 `error`。成功且带说明时外层加 `can-collapse`，多出一行“〈文件名〉已载入，有 N 条说明”（`formatStatusNoteSummary()`，N 是表头位置、疑似合计、公式错误三句里出现了几句）和“收起 / 看说明”按钮；收起（`is-collapsed`）时原文只是移出视线（`clip-path`），读屏仍能读到，不用 `display: none` 或 `visibility`。v3.4.0 起导入后**默认收起**，读取有疑问（`warning`）的消息也收起，警告算一条说明（R10，摘要仍是“〈文件〉已载入，有 N 条说明”）；`#statusPanel` 的 `role`、`aria-live` 和文字不变（v3.0.0–v3.3.0 是默认展开、`warning` 一直展开）。工作区里成功消息只在第一个模块（v3.4.0 起叫“体检结果”）显示（`body[data-module]`，由 `showModule()` 写），警告和报错在每个模块都显示。导入成功时把状态文字和类别记在 `state.importStatus`，从上传页“回到〈文件名〉的分析”时原样设回；新导入一开始就清掉这份记录。

### v3.0.0 外壳

> v4.4.0 起是 3 个模块：数据体检、数据表、统计（`MODULE_IDS`）。v4.2.0 到 v4.3.0 是 4 个：体检结果、数据质量、数据表、统计。字段配置表和它的搜索去掉了；类型菜单、统计页的“看哪种列”和侧栏的“找一列”代替它们。`.module-off` 的做法没有改；没有 Chart.js 以后，“不能用 `display: none`”只剩打印和版面上的理由。旧地址（`#schemaSection` 等，v4.4.0 起也包括 `#qualitySection`）打开时落到第一个模块，不报错。

- **一次显示一个模块。** 9 个模块（v3.5.0 加了“数据”，之前 8 个）在 `#moduleStage` 里，`showModule(sectionId)`（`script.js`）给其余 8 个加 `module-off` 类和 `inert`，给当前导航链接加 `aria-current="page"`，用 `replaceState` 写 `#模块 id`（加载时不读它），把页面滚回顶部、焦点移到模块标题。切换只是显示和隐藏，不重算、不重画图表。导入成功后停在第一个模块“体检结果”（v3.4.0 前这个模块叫“数据概览”，id 仍是 `overviewSection`）；应用字段配置、应用筛选、按空值处理之后停在当前模块。
- **看不见的模块不能用 `display: none`，也不能加 `.hidden`。** 在 `display: none` 的容器里 Chart.js 把图表建成 0×0，`captureCurrentChartImages()` 拿不到图；它还会跳过 `closest(".hidden")` 里的图表。两种写法都会让 HTML 报告少图。所以 `.module-off` 用 `visibility: hidden; position: absolute; top/right/left: 0`，外层 `.module-stage` 是 `position: relative; overflow: clip`（`clip` 而不是 `hidden`，模块里吸顶的表头才不失效）。这样隐藏的模块仍按舞台宽度排版，图表尺寸和显示时相同，无论停在哪个模块，导出的报告图片张数和标题都与 v2.12.0 相同（有护栏测试）。打印时 `.module-off` 改回 `position: static; visibility: visible`，9 个模块都打印。
- **侧栏**（`#appSidebar`）：文件名（v3.2.1 起，工作表多于一张时这一行只写文件名，下一行写工作表，见“换工作表（v3.2.1）”）和“N 行 × K 列”、按文件顺序列出全部字段和已应用类型的小标、当前状态（筛选、表头所在行、已按空值处理的条数），由 `renderSidebar()` 在 `commitTabularData()` 和 `rebuildAnalysisFromProfiles()` 里刷新；“筛选”一行和 `#globalFilterSummary` 同文，由 `updateGlobalFilterStatus()` 写，所以筛选路径也会更新它（v4.5.0：表头不在“当前状态”里了，单独一行写在文件大小下面，“表头：第 2 行 改”，总是有；经 `renderSidebarHeaderLine()`）。宽度不小于 1100 px 默认展开、在内容旁边；小于 1100 px 默认收起，打开时盖在内容上（遮罩、Esc 关闭、焦点关在面板里、关闭后回到按钮）。用户点过开合以后按用户的来（`body.sidebar-open` / `sidebar-closed`），刷新回到默认。
- **上传页与回到分析**：“换一个文件”回到上传页（`showUploadPage()`），不清除当前分析；这时上传页给出“回到〈文件名〉的分析”（`#returnToAnalysis`，`formatReturnToAnalysis()`），点了回到原来的模块（`state.returnModule`）。新导入开始、导入失败或工作簿还在等选工作表时不给这个入口。v4.1.1 起这个按钮和“换一个工作表”在首页标题下面、拖放框上面，左对齐，两个都没有时不占位置（见“首页和拖放（v4.1.1）”）。
- **字段配置表（F1、F2）**：列是字段名、自动类型、确认类型、非空值、唯一值、认不出、示例值。字段多于 20 个（`SCHEMA_FILTER_MIN_FIELDS`）时出现搜索框和按确认类型的切换（`SCHEMA_KINDS`），状态在 `state.schemaFilter = { query, kind }`；只给表格行加 `hidden`，不重画表格，应用、恢复和“有未应用的修改”都按全部字段算。新导入清空，应用后保留（所选类型没有字段了回到“全部”）。
- **问题行“查看”（v3.0.0 修复）**：`handleProblemViewClick()` 打开查看区后，把 `#problemRowsSection` 用 `scrollIntoView({ block: "start" })` 滚到顶栏下面（靠 `html` 的 `scroll-padding-top`），标题 `focus({ preventScroll: true })`；换类别、翻页和 `refreshProblemView()` 都不滚动。`prefers-reduced-motion` 下 `scroll-behavior: auto`。
- **外观**：颜色、字号（12 / 13 / 15 / 17 / 22 / 28，上传页标题 `clamp(28px, 4vw, 40px)`（v4.1.1 照旧），拖放框标题 22（v4.1.1）；v3.4.0 只有两个例外：体检结果的大数字 52 px，640 px 以下 40 px（用户选的），各在一条规则里出现一次，测试 `v3.0.0 look:` 固定）、字重（400 / 600 / 700）在 `style.css` 的 `:root` 和各规则里；模块本身不是卡片，模块里的表格框、频数卡、导出列表、筛选卡和图表卡是白卡，投影只给盖在内容上的侧栏。“一组一个蓝色主按钮”只用 id 选择器调整（`#exportFilteredCsv`、`#placeholderDetails` 下每条的“按空值处理”显示成次按钮），按钮的类名没有改。类别色只用在上传页示例小表、质量页 5 个小节标题前的圆点和字段配置表“认不出”前的粉点。图表配色在 `app.js` 的 `CHART_THEME`，字体在 `script.js` 的 `Chart.defaults`，报告自己的样式没有动。
- **外观（第二次样式提交）**：顶栏只有产品名，没有图标、副标题和隐私徽章（v4.1.1 起是图标加字标，仍没有副标题和徽章，见“首页和拖放（v4.1.1）”），页脚只有 GitHub 链接；隐私句只在上传页标题下、侧栏底部和导出模块自己的说明里。模块标题 17 px / 600，模块里的小标题 15 px / 600；字段配置、数据质量、筛选的说明是标题旁一行短句（`.section-aside`）。质量页疑似合计、公式错误、问题行各是一张白卡，“按单位读取”到“编号重复”7 个小节包在 `.quality-notes` 一张卡里，细线只加在可见小节之间。空值检查、偏大或偏小、数值统计、字段配置四张表的数字列带 `num` 类右对齐（报告里没有）。趋势线用 `trendLineStyle()`：直线、显示数据点、不填色；y 轴最多 5 个刻度，x 轴 `autoSkipPadding: 16`。上传图标没有底色方块，两个上传按钮没有图标。
- **假 DOM 测不到的**：元素是否看得见、隐藏模块里图表的尺寸、吸顶表头、焦点和 `inert` 的实际效果、侧栏在各宽度下的开合、横向滚动和打印，都要在浏览器里看（`docs/RELEASE_CHECKLIST.md` 第 7 节）。

**与其他模块的关系**

- UI 既是入口层，也是当前多个分析流程的编排层。
- 它直接调用 File Input、Filtering、Statistics、Visualization 和 Export。
- `dom` 中的 ID 与 `index.html` 强绑定；`tests/core.test.cjs` 会检查脚本引用的 DOM ID 和本地静态资源。
- `tests/test-context.cjs` 用轻量假 DOM，按 `index.html` 中的顺序逐个加载全部应用脚本（每个文件单独执行，与浏览器中多个 `<script>` 标签一致），因此全局函数名、脚本加载顺序和初始化顺序也属于现有测试契约。

## 界面说法和代码里的名字（v2.12.0）

v2.12.0 统一了界面上的说法，代码里的名字（state、函数、kind 键、DOM id、CSS 类、报告快照字段）都没有改。看到代码里的名字时，按下表找界面上的说法。短称只用在表格列头、小按钮和导出文件名；pill、小节标题、报告节标题和问题行类别名用全称。

| 界面全称 | 短称 | 取代的说法 | kind 键 / state | 主要函数 |
| --- | --- | --- | --- | --- |
| 空值 | 空值 | 缺失值、缺失、未填写 | `missing`；`profile.missingCount`、`state.totalMissing` | `isMissing()`、`listMissingRows()` |
| 像是空值的写法 | — | 疑似缺失值、疑似值 | `placeholder`；`state.placeholders` | `placeholderKey()`、`buildPlaceholderSummary()`、`renderPlaceholderDetails()` |
| 不用改 / 重新提醒（v4.3.0） | — | （新说法；代替按空值处理和不计入分析，这两个词不再出现在页面、报告和文件里） | `state.keptPlaces`、`state.keptTotals` | `keepPlaces()`、`remindPlaces()` |
| （空值）（自定义分组和筛选里空组的名字） | — | 未填写 | — | `groupNumericFieldByCategory()`、`getCategoryFilterOptions()` |
| 认不出的数字或日期 | 认不出 | 格式问题、无法转换、转换失败 | `conversion`；`profile.conversionFailureCount` | `getProfileConversionCheck()`、`listConversionFailureRows()` |
| 偏大或偏小的值 | 偏大或偏小 | 异常值、数值异常 | `outlier`；`stat.outlierCount` | `getQualityNumericStats()`、`listOutlierRows()` |
| 求和（日期趋势图） | — | 合计 | `#dateChartAggregate` 的 `sum` | `getDateChartAggregateLabel()` |
| 同一个值，写法不一样 | 写法不一样 | 写法细节不同的值、写法不同 | `lookAlike`；`state.lookAlikes` | `buildLookAlikeSummary()`、`formatLookAlikeLine()` |
| 读取时有疑问 | 读取有疑问 | 解析警告 | `parseWarnings`；`state.parseWarnings` | `formatCsvWarningMessage()`、`renderParseWarningSummary()` |
| 编号重复 | 编号重复 | ID 字段重复值、ID 重复 | `idDuplicate`；`state.idDuplicates` | `buildIdDuplicateSummary()`、`renderIdDuplicateDetails()` |
| 整列只有一个值 | — | 常量列 | `state.constantFields` | `buildConstantFieldSummary()`、`formatConstantField()` |
| 像是数字的文本列 | — | 疑似数值列 | `state.numericLooking` | `buildNumericLookingSummary()`、`formatNumericLookingHint()` |
| 写法统一的表（v4.1.0 起没有了，变成“统一写法”） | 写法统一；检查表列头“清空空值写法” | 标准化数据 | `state.standardizedExport` | `checkStandardizedExport()`、`buildStandardizedExport()`、`exportStandardizedData()` |
| 不进统计（数据表里留着的合计行的标记，v4.3.0） | — | 不计入 | `state.keptTotals`；`getIncludedRows()` | `isKeptDataRow()`、`getExcludedIndexSet()` |
| 当前分析的行（导出区，v3.1.0） | 文件名片段“当前分析” | 筛选后 CSV、当前筛选结果 | `exportProcessedCsv("filtered")` | `getProcessedExportRows()`、`buildDataExportFileName()` |
| 数据体检（第一个模块，v4.4.0；v3.4.0 到 v4.3.0 叫体检结果） | — | 体检结果、数据质量（页名，v4.4.0 去掉）、数据概览（导航旧名）、数据规模与预览（标题旧名） | DOM id 仍是 `overviewSection`；`state.checkupSummary` | `buildCheckupSummary()`、`renderCheckup()` |
| 需要处理 / 其他发现 / 已处理 / 查过的项目（v3.4.0） | — | （新说法） | `state.checkupCards`、`state.checkupOthers`、`state.checkupHandled`、`state.checkupChecked` | `renderCheckupCards()`、`renderCheckupOthers()`、`renderCheckupHandled()`、`renderCheckupChecked()` |

- 当前范围里没有读得出的值时，空图和趋势结论写“认得出的”：“该字段没有认得出的数字”“该字段没有认得出的日期”“日期字段「X」里没有认得出的日期，因此未生成趋势结论。”，报告趋势节写“日期字段「X」里没有认得出的日期。”（之前是“可安全转换的有效……”）。
- 公式错误和读取时缺少的格写“当作空的”（v4.3.0；以前写“按空值处理”，和已经去掉的按钮同名）。
- 写法统一的表的检查表列头用短称“清空空值写法”；`index.html` 的说明和改动清单的处理标签用全称“已按空值处理的写法，清空”。
- 问题行 CSV 的“说明”列和改动清单的“处理”列就是这些文字本身，所以随说法变化；当前分析的行和写法统一的表两种数据 CSV（v3.1.0 前还有去重后的）只有原值或改写值，不受影响。
- 没有改名的：疑似合计 / 小计行、整行重复 / 重复行、公式错误（单元格）、日期写法混用、按单位读取的数字；字段类型名“ID”和“未识别到 ID 字段。”；“下界 / 上界”；启动自检的“脚本文件缺失 / 页面元素缺失”；`importer.js` 的“格式异常”“CSV 行结构异常”。代码注释和本文的节标题仍用旧名字（如“疑似缺失值（v2.4.0）”）。
- 旧说法不再出现由 `shell.test.cjs` 里的 v2.12.0 护栏固定，见 `docs/TESTING.md` 第 12 节。v3.4.0 起“数据概览”也在旧词清单里（R18，导航旧名）；本文和 `docs/` 里讲历史的句子（“v3.4.0 前叫数据概览”）照旧写它。

## 界面语言（v3.2.0）

文中 R1、R3、R5、R9、R10、R11 是 v3.2.0 审查后处理的编号，原文在项目的计划文档里，不在仓库中。

- **原则**：换语言只换文字。同一个文件在两种语言下，数字、行数、类型、问题行和行号、排序、图表的数据完全一样；用户的数据和字段名原样。检测规则不随语言变：合计字样、单位、空值写法在两种语言下是同一套规则（v3.2.0 时仍是 v3.1.0 的规则；v3.3.0 起加了英文的合计字样、单位和货币代码、空值写法、AM/PM、序数日和两位年份，中文表格同样适用，见“英文表格的读法（v3.3.0）”）。数字格式和排序固定按 `zh-CN`（和 en-US 的输出逐字相同）。
- **定语言**：`pickInterfaceLanguage(search, languages)`（`format.js`）：`?lang=zh` / `?lang=en`（只认小写）优先；否则 `navigator.languages[0]` 以 `zh` 开头（含 zh-TW、zh-HK）为中文，其余为英文；都拿不到（测试上下文）为中文（`readNavigatorLanguages()` 读浏览器）。不存 localStorage 或任何存储。`script.js` 启动时先定语言（`INITIAL_LANGUAGE`），先 `rememberStaticLanguage()`，英文才调 `setInterfaceLanguage("en")`。
- **`<head>` 内联脚本（R5）**：样式表之前的一个 IIFE，只读 `location.search` 和 `navigator.languages`，规则与 `pickInterfaceLanguage()` 相同（测试逐项比较），英文时只给 `<html>` 加 `data-lang-pending`，不定义全局名字。这是“加载时执行的代码只放在 `script.js`”的唯一例外。`style.css` 的 `html[data-lang-pending] body` 隐藏页面，同时带一个 3 秒后显示的 CSS 动画（不靠脚本）：`script.js` 没能跑完时（文件缺失、vendor 加载失败、脚本报错），英文用户最多等 3 秒，不会白页。`script.js` 定好语言后去掉标记；启动自检失败的路径先去掉标记再显示刷新提示，提示按这个标记写中文或英文（`format.js` 可能正是没加载的那个文件）。
- **切换**：两个按钮写对方的语言名（中文界面 “English”、英文界面“中文”，带对应的 `lang`）：上传页在顶栏右侧（`#languageSwitch`），导入以后在侧栏底部（`#sidebarLanguageSwitch`），不进顶栏。`switchInterfaceLanguage()` → `setInterfaceLanguage()`（换 `<html lang>` 为 zh-CN / en、静态文字和两个按钮、`updateNavFit()`，再 `rerenderForLanguage()`）→ `announceLanguageSwitch()` → `history.replaceState` 写 `?lang=`，保留 `#模块`。确认句的 `role="status"` 元素在第一次切换时才建（`#mainContent` 末尾），50 ms 后写 “Switched to English.” / “界面已切换为中文。”，5 秒后清空；从没切换过的页面一个元素都不多。导入进行中、等待选择工作表时 `isLanguageSwitchLocked()` 为真，两个按钮禁用（`syncLanguageSwitches()`，`script.js` 在 `#sheetSelectionPanel` 显示和隐藏时也调一次）。焦点留在按钮上。
- **文字放哪**：脚本里 `L(中文, 英文)`（两个参数都会求值，不放进逐值、逐行的循环；问题行的说明按整张列表取一次语言）；常量用 `Lp(中文, 英文)` 成对冻结、`Lpick()` 读，常量名不变；带数量的英文用 `enCount(n, "row", "rows")`。`index.html` 的中文留在原处，文字用 `data-i18n="键"`、属性用 `data-i18n-attr="属性=键 …"`，英文在 `format.js` 的 `I18N_EN`；`<summary>` 的两个属性用 `data-i18n-` 开头的名字，`style.css` 读属性显示“收起 / 展开”。`rememberStaticLanguage()` 在启动时（两种语言都）读下页面自己的中文；`applyStaticLanguage()` 只改还保存着页面原文的文本节点和属性（脚本已经写过的不动），切回中文时逐字节写回。“下载示例 CSV”的链接用 `data-i18n-attr="href=upload.downloadHref"` 指向英文示例。
- **语言无关的键（R3）**：空值分组键 `BLANK_GROUP_KEY = "（空值）"`（`stats.js`；显示经 `displayGroupName()` 写“（空值）” / “(Blank)”）、筛选选项的排序键（空值用 `BLANK_GROUP_KEY`，其余用原值，`localeCompare(…, "zh-CN")`）、公式错误兜底写法 `FORMULA_ERROR_FALLBACK = "#错误"`（`importer.js`，是单元格的数据，两种语言都原样显示）都不随语言变；否则并组和排序会跟着语言变。三个常量在静态护栏的白名单里。
- **存成句子的东西（R9）**：
  - `state.importStatus` 存数据（`tone`、`warningCount`、`affectedRows`、`sourceDisplayName`、`headerDetection`、`suspectedTotals`、`formulaErrors`），状态句显示时现拼，“换一个文件”后回到分析时也现拼。
  - `state.parseWarnings[]` 存 `{ row, code, params, sourceMessage }`（PapaParse 原文的英文 message 留在 `sourceMessage`），状态栏、问题行说明和报告快照都用 `formatParseWarning()` 现拼。
  - 趋势结论拆成“算”`computeTrendInsight()`（结果存在 `state.trendInsightData`，到下一次刷新为止）和“拼句”`formatTrendInsight()`；切换时用存下的数字拼句，不重算。分类结论 `renderCategoryInsight()` 只读 `state.categoryStats`。
  - 状态栏：`setStatus()` / `showError()` 收字符串或生成函数，记下生成函数，切换时 `rewriteStatusMessage()` 重写，`clearStatusMessage()` 清掉。报错用 `languageError(Lp(…) 或函数)`（`format.js`）抛出，错误带着生成函数，`errorMessageBuilder(error)` 交给 `showError()`，`errorText(error)` 给拼进别的句子的地方；PapaParse、SheetJS 和浏览器自己的报错原样不动。CSV 表头检测重试的“第一次的报错”按语言各缓存一份。
  - 一次性消息（字段配置、按空值处理、筛选、两类不计入分析、导出区和报告的状态行、问题行、写法统一的状态行、`#sheetSelectionMessage`、`#v2FieldPrompt` 等）经 `writeOneOffMessage(element, className, build, tone)` 写，存生成函数，切换时 `rewriteOneOffMessages()` 重调；取决于之前操作的文字（筛选范围句、分类筛选提示、`#reportTitle`）经 `writeLanguageText()` / `rewriteLanguageTexts()`。重建消息（按空值处理、应用字段配置等）在点击那一刻就把两种语言都生成好，之后切换显示的是点击时的数字。
  - 报告快照在导出那一刻按当前语言建；旧快照里的句子原样输出，缺的兜底句按当前语言写。
- **就地切换 `rerenderForLanguage()`（`app/shell.js`）**：只重画、不重算（不经过三条刷新路径）。先记下屏幕上所有一次性消息，重写状态栏和语言文字，再按顺序重画：概览、范围句、预览（页码不动）、字段配置（草稿保留）、侧栏、筛选面板（`rerenderFilterPanelForLanguage()`：三个下拉框的第一项 `FILTER_NONE_LABELS`、“（空值）/ (Blank)”、类别列表，草稿和选中字段保留）、数据质量（打开着的问题行按新语言重列，页码写回）、数值和分类统计、`populateControls({ keepChartSelections: true })` 后把 9 个图表和自定义分析下拉框的值写回（浏览器的 `<select>` 改写选项后会丢掉选择）、`renderCharts()`（照契约 11 销毁重建）、两句结论、自定义分析（`drawV2Analysis()` 只用 `state.customAnalysis` 重画，不重新分组）、写法统一检查结果、导出区；最后把被重画清掉的一次性消息按新语言全部写回。筛选、不计入分析、当前模块、问题行类别和页码、预览页码、字段草稿、写法统一检查结果都保留。耗时：示例约 0.1 s；10 万行 × 20 列约 0.9 s，大半是图表重建时按行取数（v3.2.0 接受，契约 11 不开例外）。
- **导航**：`updateNavFit()` 先去掉 `nav-wrap` 量导航的 `scrollWidth > clientWidth`，放不下时给 `<body>` 加 `nav-wrap`，导航单独占顶栏第二排，轨道只有链接那么宽（`flex: 0 1 auto; max-width: 100%`）。`script.js` 用 `ResizeObserver` 看 `.app-header` 和 `#moduleNav`，窗口大小变化和切换语言后都重新判断；`.module-nav` 的 `overflow-x: auto` 留作兜底。
- **文件名和 CSV 列**：跟导出那一刻的语言。英文片段 `_in-analysis_`、`_problem-rows_<类别>`、`_standardized_`、`_standardized-changes`、`_first-N`；11 个类别词在 `PROBLEM_KIND_FILE_NAMES`（blank、unrecognized、high-or-low、duplicate-rows、duplicate-ids、blank-like、reading-issues、possible-totals、formula-errors、mixed-date-formats、variants）。问题行 CSV 工具加的列 `File row`、`Note`，和原表字段同名时加 “ (2)”；改动清单的列 `File row, Column, Original, Exported, Action`。报告的 `<html lang>` 跟着语言。
- **长文件名（R1）**：日期和扩展名之前最多 `FILE_NAME_LIMIT`（80）个字符。不超过 80 的名字和以前逐字节相同（`cleanFileNamePart()` 清理整个名字）；更长时 `buildLabeledFileName()` 只截原文件名、用户的字段名和写法这几段（每次从最长的那段截一个字符），`问题行` / `problem-rows`、类别词、`写法统一改动清单`、`前N条` / `first-N` 和日期都不截，所以同一个文件的各个导出不会同名。报告的文件名 v4.1.0 起也走 `buildLabeledFileName()`。
- **英文示例**（v4.6.1 换了内容，见“示例数据（v4.6.1）”；下面说的那份现在是 `tests/fixtures/examples/orders-2025-en.csv`）：`examples/sample-orders-en.csv` 是中文示例逐行对应的英文版（同样的数量、金额、日期和问题位置，标题行 “H1 2025 sales orders” 正好 20 个字符，状态栏的标题预览不截断），英文界面的 “Use sample data” 加载它。v3.2.0 时金额写成 `$5,400.00`，按现有规则是普通数字（`$` 和千分位不算单位），七类问题里只有六类有提示；v3.3.0 起三格改成 `5,400 USD`、`900 USD`、`1,050 USD`（字节数仍是 3306），和中文示例的 `5400元` 一样按单位读取，七类都有提示。两个英文夹具 `en-issues.csv`、`en-formula-errors.xlsx` 见 `docs/TESTING.md` 第 16 节。
- **图表**：句子里的聚合词是小写（“record count”“sum”），纵轴标题另有一份首字母大写（`getDateChartAxisLabel()`、`getAggregateMethodAxisLabel()`）；中文两份相同。
- **英文术语**（新写英文时按这张表）：

| 中文 | 英文 |
| --- | --- |
| 字段 | column |
| 导航（v4.4.0）：数据体检 / 数据表 / 统计 | Checkup / Table / Stats |
| 导航（v4.2.0 到 v4.3.0）：体检结果 / 数据质量 / 数据表 / 统计 | Checkup results / Data quality / Table / Stats |
| 类型（v4.2.0）：数字 / 日期 / 文字 / 编号 / 不检查这一列 | Number / Date / Text / ID / Not checked |
| 导航（v4.1.1 及以前）：体检结果 / 数据 / 字段配置 / 数据质量 / 筛选 / 统计 / 图表 / 自定义分析 / 导出 | Checkup / Data / Columns / Quality / Filter / Stats / Charts / Breakdown / Export（模块标题照中文标题的意思写、不和导航重复：Check column types / Blanks, duplicates and other issues / Choose the rows to analyze / Number and text stats / Distributions and trends / Combine columns as you need / Save the data and the report；例外是第一个模块，v3.4.0 起标题和导航同名 “Checkup”，标题不显示、只给读屏，和 v3.5.0 的“数据 / Data”。v3.4.0 前导航是“数据概览 / Overview”、标题 “Size and preview”） |
| 体检结果：需要处理 / 其他发现 / 已处理 / 查过的项目 | Checkup：Need attention / Also noticed / Handled / What was checked |
| N 行需要处理；导出体检报告 | N rows need attention；Export checkup report |
| 多出来的 N 行不计入分析（卡片按钮）；按空值处理（N 处） | Exclude the N extra rows（R13：和质量页的 Exclude from analysis 同一个动词）；Treat as blank (N) |
| 影响统计结果；其中 K 行还有别的问题 | Changes the statistics；K of them also have other problems（K = 1 时 has） |
| 空值；筛选和分组里的“（空值）” | blank；“(Blank)” |
| 像是空值的写法 | values that may mean blank（短称 blank-like，只用在文件名） |
| 按空值处理 / 撤销；常见写法全部按空值处理（N 处） | Treat as blank / Undo；Treat all common ones as blank (N) |
| 认不出 | not recognized（列头 Unrecognized） |
| 偏大或偏小 | unusually high or low（短称 High/low） |
| 整行重复 / 编号重复 / 多出来的行 | duplicate rows / duplicate IDs / extra copies |
| 疑似合计行；小计 | possible total rows；subtotal |
| 不计入分析 | exclude from analysis（状态 excluded，按钮 Exclude from analysis / Undo） |
| 当前分析范围；当前分析的行 | In analysis；rows in analysis |
| 读取时有疑问 | reading issues |
| 同一个值，写法不一样 | same value, written differently（短称 Variants） |
| 日期写法混用 / 整列只有一个值 / 像是数字的文本列 | mixed date formats / single-value columns / text columns that look numeric |
| 整理好的表 / 改动清单 | cleaned table / change list |
| 报告；导出报告 | report；Export report |
| 导出这些行（v4.4.0；以前是查看 / 导出这一类，View / Export these rows） | Export rows |
| 其他发现（v4.4.0）：展开 / 收起；去处理 / 去核对 / 去看；一起改…；逐个去看 | Expand / Collapse; Fix / Check / View; Fix all…; View one by one |
| 一般不超过 N / 一般不低于 N / 一般 A 到 B；处理好就没有了 | Usually up to N / Usually N or more / Usually A to B; gone once you deal with them |
| 换一个文件 | Change file |
| 类型：数值 / 分类 / 日期 / ID / 忽略 | Number / Text / Date / ID / Ignored |
| Unmess（产品名，两种语言一样；v4.1.1 以前是“表格体检 / Sheet Checkup”） | Unmess（英文 `<title>`：“Unmess \| Find and fix problems in CSV and Excel files”） |

- **句子规则**：每句的单复数都写对；**英文保留中文里出现的每个数字**（写 “1 row is excluded”，不写 This row / one / both / all）；括号和引号用半角，引号用弯引号 “ ”；「字段名」写成 “Column name”；“第 44 行”写 row 44；按钮动词开头、sentence case；数字格式和排序仍按 zh-CN。英文里不出现汉字和全角标点；引用数据写法时只列这一列实际找到的写法，不照抄中文那句的固定清单（R11）。
- **护栏**（详见 `docs/TESTING.md` 第 16 节）：静态（`tests/i18n-guard.cjs` 的分词器：含汉字的字面量只能在 `L` / `Lp` 的中文参数里或白名单里，英文参数里没有汉字和全角标点，`index.html` 每段中文有键、每个键有英文，分词器自检“汉字全部落在注释或字面量里”）；动态（英文界面导入英文示例、两个英文夹具和测试里构造的文件，走主要操作，全部输出没有汉字，例外逐条写明）；原则 1（同一文件两种语言的数字、问题行、报告数字和筛选顺序逐项相等）；中→英→中之后整页逐字节和切换前相同。

## 英文表格的读法（v3.3.0）

- **原则**：只加读法，不改不含新写法的表的结果。规则不分语言，中文表格里出现这些写法时同样适用。新功能不给现有对象加键：profile、`numberStrategy`、`dateStrategy`、`state.suspectedTotals` 的每一项都和 v3.2.2 相同（只有 `findTotalLabelRows()` 的每项多 `key`，新 state 只有 `suspectedTotalLabelCount`）；中文单位的 `unit` / `units` 键照旧是小写原文。不含新写法的表由 `equivalence.cjs` 逐项比较（`docs/TESTING.md` 第 19 节）。
- **各部分在哪**（细节见各节）：
  - 合计字样 `TOTAL_LABEL_ENGLISH_PREFIX_PATTERN`、整格 Totals，“同一字样过半”`checkSuspectedTotals()`、`SUSPECTED_TOTAL_GROUP_ROUNDS`、`state.suspectedTotalLabelCount`：“疑似合计 / 小计行（v2.8.0）”。
  - 空值写法 None、Unknown、TBD 等，`PLACEHOLDER_MAX_CELL_LENGTH`、`PLACEHOLDER_NON_ASCII`、`PLACEHOLDER_MAYBE_OLD_KEYS`、`PLACEHOLDER_MAYBE_EXAMPLES`：“疑似缺失值（v2.4.0）”。
  - 编号字段名 number / no、`ID_NAME_YES_WORD`：第 5 节函数表的 `isIdFieldName()`。
  - 英文单位和货币代码 `ENGLISH_NUMBER_UNITS`、`ENGLISH_CURRENCY_PREFIXES`、`NUMBER_UNIT_SPELLINGS`、`escapeNumberUnitText()`，非数值字段的“按单位读取”（R2），会计格式 `$-`、`$(…)`：“数字策略（v2.5.0）”；写法统一的表（R4）：“标准化导出（v2.10.0）”。
  - AM/PM、序数日、两位年份 `fullYearOf()`、`EXCEL_SHORT_DATE_PATTERN`，三个日期正则常量：第 5 节函数表的 `toDate()`；写法 `twoDigitYear`：“格式一致性（v2.9.0）”。
- **日期的已知限制（R9）**：两位年份只收斜杠（3/5/25、03/05/25）和 Excel 的 `d-mmm-yy`（5-Mar-25、05-Mar-25、5-March-25）；3.5.25、3-5-25（点号和横杠，防版本号）、Mar 5, 25、Jan 1, 25、5 Mar 25 不收。年在前的 25/03/05 读成 2005-03-25（按日/月/年）；1/1/30 读成 1930-01-01（Excel 的分界，未来日期会错）；斜杠写的版本号 1/13/22 读成 2022-01-13；`EXCEL_SHORT_DATE_PATTERN` 锚在原文开头，带星期的 Wed, 5-Mar-25 读不出；英文日期的星期照旧不核对（Wednesday, March 5th, 2025 读成 2025-03-05）；12 小时制只跟在空格后面，2025-03-05T2:30 PM 读不出（R5）；12:00 AM 读成当天，时间丢掉，写法统一的表保持原值（和 00:00 一样）。
- **其他已知限制**：英文合计字样只收前缀写法，Total East、Total: East 不收；1.2K、3.4M、72°F、1,234.50 CR 不读；货币不换算（货币符号不是单位：一列里 `$900` 和 `€900` 混用时都走 `toPlainNumber()`、直接相加，不提示，以前的版本也是这样；`5,400 USD` 和 `$900` 同列按 USD 读）；一列混进第二种单位整列不读，值又互不相同时可能判成 ID（冲突句说明原因）；`USD -` 不读成 0（`$-` 读）；Total Number 仍判 ID；报告里第二档空值的说明句是全表一句、同一写法只列一次，仍说“这一列”。

## 体检结果（v3.4.0）

> v4.4.0 起这一页叫“数据体检”，和“数据质量”合成一页；计数、卡片的先后和“其他发现”的种类、先后、数没有变，“其他发现”能原地展开，疑似合计卡片的说明写清为什么算重。见“合并体检页（v4.4.0）”。

> v4.3.0 起：每张卡片底部是“逐个改 | 一起改… | 不用改”（读取时有疑问是“去看 | 不用改”）；提示条带的是“重新提醒”，不是撤销；“已处理”按类写现在留着几处。卡片、比例条、“只看有问题的行”、侧栏圆点都不算留着的地方。下面写“不计入分析”“按空值处理”按钮的地方是 v3.4.0 到 v4.2.1 的样子，见“一套改法（v4.3.0）”。

导入后第一个模块是“体检结果”：表里有几行需要处理、每类问题在哪几行、能怎么处理。它只读已有的检查结果、不另起一套判断：首屏的每一行都是质量页那一类计数背后的同一行（契约 19）。**质量页、报告的质量部分、问题行和导出仍按文件里的全部行，和 v3.3.0 相同；质量页跟随不计入分析（G）留到 v3.4.1。**（v3.4.1 已做，首屏和质量页读同一层，见“质量页跟随不计入分析（v3.4.1）”。） 不加新的检测规则，等价比较（`docs/TESTING.md` 第 20 节）证明摘要、状态栏和报告只有 ① 的写法不一样那 8 张表不同。

- **8 类**（v4.6.0 起 9 类，“写坏的长编号”排在“认不出的数字或日期”后面，不算“影响统计结果”；`CHECKUP_KINDS`，卡片按这个顺序，只出现有行的类）：疑似合计 / 小计行、整行重复、公式错误、认不出的数字或日期、像是空值的写法、日期写法混用、同一个值，写法不一样、读取时有疑问。前 5 类“影响统计结果”（`CHECKUP_AFFECTS_STATISTICS`）。空值、偏大或偏小、编号重复不算需要处理，放进“其他发现”。
- **计数**（`buildCheckupSummary()`，`quality.js`，只读状态、不碰 DOM）：对 `listProblemCategories()` 里属于卡片的那几类逐类取行。附加规则都在这个函数里：整行重复每组全部行都算（含保留的那一行），一组里计入分析的只剩一行时这组不算；像是空值的写法只取没确认、字段没忽略的常见一档；认不出跳过同一格的待确认常见写法（同一格只算一次）；读取疑问只取有行号、导入了的行；**已不计入分析的行一律不算**。返回 `{ total, rowCount (N), multiRows, kinds: [{ kind, rows, cells, fields, affectsStatistics, otherKindRows (K), onlyRows }], kindsOfRow, segments }`；认不出和像是空值的写法的格多带 `key`（这格的空值写法，没有是 `null`），像是空值的写法的格按“一个字段、一种写法”一段一段排、段内按行。
- **只读缓存**（`state.formatScans`，导入时换新、重建复用）：日期写法和写法不一样的扫描顺手记下每行的结果（`dateStyleRows`、`lookAlikeRows`）；`placeholderCells`（每列的空值写法格，导入后第一次需要时扫）；`conversionRows`（每个 profile 认不出的行和它们的空值写法，按类型和已确认写法缓存）；`outlierRows`（每个 profile 偏大或偏小的行，按类型、已确认写法、数字读法和上下界缓存）。整行重复的分组在导入时和重复数一遍算出（`state.duplicateRowGroups`）；编号重复的全部行由 `buildIdDuplicateSummary()` 第 6 个参数顺手给出（`state.idDuplicateRowIndexes`）。所以体检计数调 `forEachDateStyle()`、`buildExactRowKey()`、`totalRowLabel()` 都是 0 次，卡片数据读格 0 次、不调 `listProblemRows()`，不计入分析 / 撤销时其他发现一列都不扫（都有调用次数护栏）。
- **什么时候算**：`refreshCheckupSummary()` 在提交、重建（字段配置、按空值处理 / 撤销）和不计入分析 / 撤销后重算，结果存在 `state.checkupSummary` / `checkupCards` / `checkupOthers` / `checkupChecked` / `checkupHandled`（只存数字、行号和单元格的值，不存句子）；筛选只重画不重算（体检不随筛选变），切换语言只重拼句子。
- **大数字和比例条**：“N 行需要处理”（52 px / 700，行高 56 px；640 px 以下 40 px / 行高 44 px，和比例条、图例、按钮上下排，按钮占满卡片底部），“导出体检报告”就是现有的 HTML 报告。**比例条归类规则**：一行属于几类就记几类；只属于一类的行画那一类的颜色（`onlyRows`）；属于两类及以上的行全部画进一段深灰（#48484A，`multiRows`），不拆给任何一类；没有问题的行（计入分析的行 − N）最后一段浅灰；各段相加 = 计入分析的行（`total`）。每段 `flex-grow` 为行数、最小 6 px，所以段宽只大致和行数成比例。彩色段点了滚到它的卡片，深灰段滚到第一张有重叠的卡片，浅灰段不可点；段不进 Tab 顺序（只给鼠标），`role="group"` 有 aria-label，每段 `title` / `aria-label` 是“类别 N 行”；打印保留颜色。N = 0 时没有比例条，写“没有发现需要处理的问题 · N 行都检查过”，下面是“查过的项目”（R21）和两个按钮（查看统计、去看图表）。
- **卡片**（`buildCheckupCardData()` 只取数字，`buildCheckupCards()` 拼句子）：类别名（h4）、行数、小样（行号 + 原值）、“影响统计结果”、一句说明、“其中 K 行还有别的问题”、底部一个操作。操作：整行重复“多出来的 N 行不计入分析”（`setRowExclusion()`），v3.4.1 起疑似合计“这一行 / 这 N 行不计入分析”（I）；像是空值的写法“按空值处理（N 处）”（`confirmAllCommonPlaceholders()`）；日期写法混用和只有首尾空格的写法不一样“导出写法统一的表”（跳到导出页做检查；门禁不通过时焦点放到门禁说明上，因为检查按钮是禁用的）；其余“查看”（R12：一类只涉及一个字段且查看区列的正是这些行时写“查看这一行 / 查看这 N 行”，几个字段时写“查看「金额」等 N 列”，打开第一个字段；v3.5.0 起文字不变、改为打开数据区，停在这张卡片的第一处）。v3.5.0 起操作不是“查看”的卡片左边多一个“查看”，小样的行号也可以点（见“数据区（v3.5.0）”）。日期卡“其余 N 行写成 X 这样”的 N 是主写法的真实个数（R11）。
- **其他发现**（`buildCheckupOtherData()`，和质量页一样按计入的行算，v3.4.1）：编号重复、整列为空、空值（不含整列为空的列）、“无 / -”一档、偏大或偏小、写着合计但对不上（R7，见“疑似合计 / 小计行”）、整列只有一个值、像是数字的文本列、单位冲突，顺序固定。每一行点了打开数据区（v3.5.1，见“数据区（v3.5.0）”；之前跳到质量页对应的小节）。N > 0 时标题旁写“不计入上面的 N 行”。v3.4.0 时和已不计入分析的行有关的几条补半句，v3.4.1 起排除的行不在任何一条里，半句已删。质量页顶上一直有一句“这里多数按格数算；体检结果的“需要处理”按行数算，同一行有几处问题只算一次。”（R8 D）。
- **提示条和已处理（G）**：首屏的操作（卡片按钮、已处理的撤销、提示条的撤销）只说最后一次操作，带“撤销”（撤销就是做相反的操作），例如“第 21 行（重复的那一行）不再计入分析，第 20 行保留。需要处理的行从 11 变成 9。”；`role="status"`，焦点不动（R16）；切换语言时重写；新导入、换工作表、切到别的模块、做下一个操作时消失。提示条空的时候高度为 0 但留在页面里，`role="status"` 在写入前已经存在。“已处理”由状态画：不计入分析的两类各一行、已按空值处理的写法一行（每种写法只列一次），各有撤销按钮，aria-label 说撤销什么。有字段草稿时，首屏的不计入分析、按空值处理、导出体检报告都把拒绝句写在提示条里：`setRowExclusion()` 和 `updatePlaceholderConfirmations()` 有可选的 `setMessage`（后者还有 `focus`，首屏不把焦点移进隐藏的质量页），默认和以前逐字节相同；导出体检报告在 `app.js` 先查草稿（`report.js` 不改）。不加确认框（v3.1.0 起一键 + 可撤销）。
- **侧栏圆点（H）**：有问题的字段后面每类一个色点，顺序和颜色同卡片；整行重复画在第一个字段，疑似合计和读取时有疑问没有字段、不画；aria-label 是类别名。点不收缩，长字段名截成省略号，200 列的表不撑破侧栏。
- **默认收起**：载入说明（见“界面渲染”的状态栏）。v3.4.0 和 v3.4.1 还有收起的数据预览，v3.5.0 搬成数据区。
- **字号**：只加了两个值，52 px（大数字）和 40 px（手机上的大数字）；“需要处理 / 其他发现 / 已处理 / 查过的项目”是 17 / 600 的 h3，卡片标题是 15 / 600 的 h4。类名都带 `checkup-` 前缀。日期写法混用的颜色是 #A86400。
- **开销**（Edge，10 万行，和 9158a4b 交替 5 次取中位数，⑥ 时测）：导入 +1.4%、筛选 −1.2%、清除筛选 −2.9%、改字段类型 +0.5%、不计入分析和撤销 +2.7% 到 +6.6%。单独计时：其他发现提交时约 34 ms、之后 0.3–1 ms；卡片数据 0.1–1.6 ms。
- **v3.4.1 已做**：G（质量页、报告的质量部分、问题行和导出跟随不计入分析）、H（比例条和箭头）、I（合计卡片和查看区那一条）；查看区停在原页。v3.5.0 做了：“回到体检结果”回到原来那张卡片。**仍留着**：全站按钮的阴影和按下缩小（画板有，这一版不做）。

## 数据区（v3.5.0）

> v4.4.0 起跳转条只从卡片和“其他发现”打开，没有“从质量页进入”；下拉框里仍能选某一类问题，走 `listProblemRows()`；条上多了“导出这些行”，“回到体检结果”改成“回到数据体检”。见“合并体检页（v4.4.0）”。

> v4.2.0 起这个模块叫“数据表 / Table”，排在“数据质量”后面；放宽、“怎么操作”、Tab、键盘离开表格和“只看有问题的行”见“做减法（v4.2.0）”。
>
> v4.3.0 起，跳转条上有“不用改”，条下面写刚才留下的那一处和“重新提醒”；留着的合计行标“不进统计”、不变灰；公式错误格写它的错误文字。下面写“不计入分析”的条目已经去掉，见“一套改法（v4.3.0）”。

第二个模块“数据 / Data”（`#dataSection`）：看整份文件，从体检结果一点就定位到行和格，再逐处往下看。v4.0.0 起能改格、删行、去掉列（见“改数据（v4.0.0）”）；下面是 v3.5.0 时的说明，那时**只看不改**：不改检测规则和 `state.rows`，体检结果的数字、质量页和报告与 v3.4.1 相同（两句换了说法，见下；报告逐字节相同）。编辑留到 v4.0.0，已经留好三样：格上的 `data-row` / `data-col`、单独的格函数 `buildDataAreaCellHtml()`、唯一的读行入口 `getDataAreaRows()`（现在直接返回 `state.rows`）。

- **表**（`renderDataArea()`）：全部行，按文件里的顺序，每页 50 行，不跟筛选。不计入分析的行留在原处，整行灰（`is-excluded`），行号格带小标“不计入 / Excluded”。`data-row` 是 `state.rows` 的下标，`data-col` 是字段在 `state.fields` 里的位置（不用字段名，字段名可能含引号）。表在自己的框里横竖滚动（70vh），表头和行号列 `position: sticky`、有底色；打印时不限高，只印当前那一页的行。
- **跳到第 N 行**（`goToDataRow()`）：填文件行号。对照表 `state.dataRowIndex` 第一次用时才建，导入时不建。空着点不做事；不是正整数写“请填一个行号，比如 25。”；没有这一行写“文件里没有第 N 行（可能是表头、空行或标题行）。”。找到的行闪一秒（减少动态效果时不闪），行号格得到焦点。
- **一处**：从卡片进入时是这张卡片的格（`state.checkupSummary` 那一类的 `cells`，契约 28），从质量页进入时是 `listProblemRows(category)` 里有下标的行；从其他发现进入见下面两条（v3.5.1）。按行、再按列排序，不另写判断（`buildDataJumpItems()`）。疑似合计、整行重复、读取有疑问是整行一处。处数和行数不同时位置后面写行数：“第 1 / 11 处（10 行）”。卡片的格和质量页那一类的行口径不同（例如认不出的卡片不含待确认的 N/A），两边的处数可以不同。
- **从其他发现进入，有格的 5 类**（v3.5.1，`openDataJump({ finding })`）：编号重复、空值、像是空值的写法、偏大或偏小是这条发现对应的质量页类别（`dataJumpFindingCategories()`）的 `listProblemRows()` 并集，同一格只算一次；写着合计或小计没有对应的类别，是这条发现的那几行，整行一处。格数和发现里写的数相同（编号重复写的是值的个数，比的是行数）。空值的列、写着合计的行由 `buildCheckupOtherData()` 写进发现（`fields`、`indexes`），不在别处重算。条上写短名（`CHECKUP_FINDING_NAMES`）、灰点，下拉第一项是“这条发现的全部”，写着合计或小计只有这一项。
- **从其他发现进入，整列的 4 类**（v3.5.1，`DATA_JUMP_COLUMN_KINDS`）：整列为空、整列只有一个值、像是数字的文本列、几种单位没有格可以逐处跳，`jump.columns` 是它的列（按列的顺序），`items` 为空。表停在当前页，这一列横向滚进来，列头蓝色描边并得到焦点（`th.is-current-column`），这一列的格浅灰（`td.is-problem-column`）。条上的标题和说明是当前这一列单独成一条发现时的写法（`dataJumpColumnWords()`）；几列时有“‹ 上一列 / 下一列 ›”和“第 1 / 3 列”，只有一列时都没有，没有内容的位置（列名、第几列）连间距一起收掉；没有下拉。重建后这条发现没有了写“这一条已经没有了。”。
- **回到体检结果**：从其他发现进入时回到那一条并亮一秒，已经没有了就停在首屏顶部。
- **逐处跳转条**（`state.dataJump = { cardKind, finding, category, columns, items, rowCount, marks, position, wanted, notes }`，`finding` 是 `{ kind, field }`，因为重建会换掉发现对象）：圆点、类别名、下拉（从卡片进入时最前面是“这张卡片的全部”，后面是 `state.problemCategories`）、列名、位置、说明（照抄 `listProblemRows()` 的 note，显示时才取，按类别存着）。到头时按钮禁用、不循环。“回到体检结果”回到那张卡片并亮一秒；× 关掉条，表不动。640 px 以上放得下就是一行，放不下时说明和按钮到第二行。
- **颜色**：表上带 `data-kind`，同一类的格或整行是这一类颜色（圆点的颜色）的浅底 `--data-tint`，不透明，文字对比度不低于 #e6f0fd 上的；没有颜色的类别（空值、偏大或偏小、编号重复）是浅灰。主色蓝只用在当前这一处的描边上。类别颜色是写在各条规则里的值、没有变量，测试核对浅底由圆点颜色算出。
- **定位**（`locateDataJump()`）：翻到那一页，这一格在表格中间、横向滚进来，再把页面停在条的位置（只滚到视口中间会让条上的按钮滑到顶栏下面），格得到焦点，`#dataJumpLive` 读出行、列、值和位置。
- **入口**：卡片的“查看”（主按钮，或左边的次要按钮 `data-checkup-action="open"`）、小样行号（`data-checkup-action="sample"`，卡片数据里和 `samples` 平行的 `places` 记着 `{ index, field }`；日期写法混用的小样没有行号）、查看区的文件行号（见“问题行”）。
- **疑似合计、整行重复**：条下面一条“可以不计入分析”，和查看区共用 `renderExclusionStrip()`、`setRowExclusion()`。排除后条写“这一类都处理了。”，撤销回到原来那一处。
- **什么时候刷新**：重建、不计入分析 / 撤销时重新取格（`refreshDataJump()`），停在原来的序号，超出就是最后一处，没有了写“这一类都处理了。”，表停在原页（所以当前那一处可能在别的页）；筛选什么都不做；切换语言只重画、不重取；导入和换工作表关掉条、回第 1 页。
- **改了说法的两句**：CSV 读取有疑问的状态句“请在“数据”里核对这几行和列数。”，像是空值的写法一节的说明“原始数据、“数据”里显示的值和导出的 CSV 不变。”（原来写数据预览）。
- **开销**（Edge，10 万行 × 20 列）：从卡片进入 25–192 ms（整行重复第一次要列一遍说明，最慢），下一处不超过 49 ms；导入不建对照表。

## 改数据（v4.0.0）

数据区里任意一格都能改，改完自动重新体检，导出整理好的表。代码在 `edits.js`（`app/` 之后、`importer.js` 之前）；界面在 `app/`（数据区、跳转条、体检结果的“已处理”、侧栏、换文件前的对话框），导出在 `report.js`。设计口径是 `v4.0.0-editing-spec.md`（第 4 稿），这里写实际实现。

### 数据层（v4.2.0 起三层）

导入的原样 `state.baseRows`（`commitTabularData()` 收到的数组，永不修改，也不往行对象加字段）→ 改过的表 `state.rows`（行数和顺序等于原样，删掉的行也在、只做标记；没改过的行就是原样的那个对象，改过的行是 `buildEditedRow()` 新建的对象，带原行的文件行号，公式错误和日期格带过去但去掉改过的格）→ 计入的行 `getIncludedRows()`（去掉删掉的行和留着的合计行，都在 `getExcludedIndexSet()` 里；v4.3.0 前去掉的是删掉的行和不计入分析的行）。v4.1.1 及以前还有第四层“筛选后的行”，v4.2.0 去掉。

> v4.8.0 起，`state.rows` 前 `baseRows.length` 行对应原样，后面还可以有加的行（`state.addedRows`）；一共几行问 `countTableRows()`，某一行的底子问 `getBaseRow()`。步骤多 `addRows`、`renameField` 两种；改名不走刷新路径。见“编辑更顺手（v4.8.0）”。

所有检查、体检、统计都读改过的表（名字还是 `state.rows`）。15 处 `=== state.rows` 一处都没改写：改数据后立即重新盖章（`exclusionSourceRows = state.rows`）。全部撤销后 `state.rows` 的每一项就是 `state.baseRows` 的同一个对象。

### state

| 名字 | 是什么 |
| --- | --- |
| `baseRows` | 导入的原样 |
| `baseParseWarnings` | 导入时的读取警告；`parseWarnings` = 它去掉改过任何一格的行（`listEditedParseWarnings()`，F） |
| `cellEdits` | `Map`：行下标 → `Object.create(null)` 的 {字段: 现在的文字}，只放和导入时不同的格（公式错误格写回同样的文字也算改过） |
| `deletedRows`、`droppedFields` | 删掉的行（下标）、去掉的列，都是 `Set` |
| `editSteps`、`editPosition`、`editStepSerial` | 改动记录、生效的步数、步骤编号的计数 |
| `dataVersion`、`columnVersions` | 改过的表的版本号、每列的版本号，每一步、撤销、重做 +1 |
| `baseDateOrders` | 导入时每个日期列的日 / 月顺序（D4）：改数据、改类型重建 profile 时沿用 |
| `recheckPending` | 攒着改时 `{ rows, fields, deleted, dropped, changes, view }`，没有待体检时 `null`。`rows` / `fields`：攒着的改动改到的行下标和列（`Set`），“重新体检”只换这些行、只重扫这些列；`deleted` / `dropped`：开始攒时“上次体检时生效的” `deletedRows` / `droppedFields` 的副本，`getAppliedDeletedRows()`、`getAppliedDroppedFields()` 读它们（检查、体检、去掉列的有效类型都看上次体检时的表）；`changes`：上次体检时的改动按种类计数（`describeTableChanges()`，⑨），等待时体检结果的“已处理”和报告说这个数（`describeCheckedTableChanges()`）；`view`：`getWaitingRows()` 的缓存 `{ version, rows }`，叠加了攒着的改动的表，给数据区、导出和改动清单 |
| `recheckRunning` | 正在自动重新体检的那一次操作（让出一帧回来时判断还是不是同一次） |
| `checkedSteps` | 上次体检时生效的步骤编号（`listEffectiveStepIds()`，导入时为空串） |
| `exportedFingerprint` | 上次导出整理好的表时的内容指纹（R35），没导出过是 `null` |
| `sourceColumns` | 预留，现在是 `null` |
| `sourceHasFormulaErrors`、`dateCellFields` | 导入时有没有公式错误（Excel）；导入的原样里有日期格的列（R7） |
| `cleanedRowCount`、`csvQuotedCount`、`leadingZeroFields`、`cleanedXlsxAsk` | 整理好的表的行数；CSV 里会加 `'` 的格数；数字列里有以 0 开头的数的列（后两个 v4.3.0，打开面板或换格式时才算，按表的版本和列记住）；大表 xlsx 问过的那一次 |
| `dataCell`、`dataCellEdit`、`dataEditNotice`、`dataJumpStepTaken`、`dataRowMenu`、`dataRowMenuTaken`、`dataColumnMenu`、`dataColumnMenuTaken` | 数据区选中的格、打开的编辑框、表上方那一行（存 code 和参数，不存句子）、按下时已经走过的“下一处”、打开菜单的行和列 |

v4.4.1 起：换文件时 `resetAnalysisState()` 把 `state` 四组整组换新；`commitTabularData()` 开头经 `resetEditState()` 把改动、结果、界面三组再换新一次，导入的原样由它和 `initEditState()` 写（契约 5）。

### 一步改动和唯一的入口

一步是 `{ id, kind: "cells" | "deleteRows" | "restoreRows" | "dropField" | "restoreField", source: "typed", rule: null, cells: [{ index, field, before, after }], rows, field }`：v4.1.0 起 `source` 和 `rule` 由调用方给（见“批量处理（v4.1.0）”）。v4.2.0 起没有字段草稿，也就没有“有未应用的修改”这一种拒绝。`before` / `after` 只存文字，`undefined` 是导入时的原文；`rows` 只放真的变了的行。一步可以改很多格，撤销一次退回一整步，新改动扔掉撤销掉的步，记录没有上限；和现在的文字一样就不算一步。

改数据只经 `applyTableStep(input)`、`undoTableStep()`、`redoTableStep()`：有未应用的字段草稿时拒绝（提示照 `ensureFieldConfigurationApplied()`），在去掉的列里改格时拒绝。别处不改 `state.rows`、`cellEdits`、`deletedRows`、`droppedFields`。读的入口 `getCurrentTable()`：`{ rows（攒着时是改后的叠加）, fields, version, isDeleted, isDropped, isEdited, originalOf, checked: { isDeleted, isDropped } }`，数据区、导出、改动清单只经它读。

### 第 6 条刷新路径：`recheckEditedTable(rowsTouched, fieldsTouched)`

> v4.4.1 起，只有第 1 步和第 3 步的字段部分还在这里，盖章和其余各步在 `computeAnalysis("table")` 里，先后不变；画全部放在算完以后，见“一个算、一个画（v4.4.1）”。
>
> v4.2.0 去掉了第 6 步和第 8 步里筛选、图表、分类统计的部分：第 7 步之后直接 `refreshAnalysis()`；其余步骤和先后不变。
>
> v4.3.0 起，第 3 步不再有确认过的写法（函数叫 `rebuildFieldProfile()`），第 5 步的“两类生效的不计入”换成 `refreshKeptTotals()`：从“不用改”的记录现算留着的合计行，再 `rebuildIncludedRows()`；D2 的句子去掉。盖章仍在任何读计入的行之前。

每一步、撤销、重做（不攒着时）和“重新体检”都走它。只组合从现有代码里抽出的小函数，不调整个 `rebuildAnalysisFromProfiles()`；顺序是契约：

1. 记 `checkedSteps`，清 `recheckPending`；`replaceEditedRows()` 生成新数组，只换改到的行；`parseWarnings` 重算。
2. 立刻盖章 `exclusionSourceRows = state.rows`（必须在任何地方读计入的行之前）。
3. 改到的列：清 `formatScans` 里这一列的五项，`rebuildConfirmedFieldProfile()`（保留手动类型和按空值处理；去掉的列是“忽略”，`applyDroppedFieldType()`；日期顺序用 `baseDateOrders`）；`totalMissing` 重算（`sumCountedMissing()`，不含去掉的列）。
4. `refreshRowScans()`（导入和改数据共用）：整行重复（删掉的行不参与分组）、合计字样、公式错误汇总；`repeatedRowSource`、`qualityLayerCache` 作废。
5. `rebuildQualityFromProfiles()`（和重建共用，不清筛选、不重画）：编号重复、像是空值、像数字的文本列、疑似合计，然后一次设两类生效的不计入、一次 `rebuildIncludedRows()`；格式一致性；写法统一的表作废。记下 D2 的行（`excludedAgain`）和表上方那一行（哪几列换了读法）。
6. `dropFiltersOfOtherTypes()`（条件的列不再是那种类型时只去掉那一个条件），`refilterIncludedRows()`（和第 5 个触发点共用），分类筛选里没有了的值（`listCategoryFilterValuesGone()`）。
7. 整份文件的统计只算一次；`refreshQualityLayer()`；`refreshCheckupSummary()`。
8. 筛选面板（`refreshFilterPanelAfterChange()`：列的类型集合变了就重建三个字段下拉）；先 `buildCategoryStats()`，再 `saveChartSelections()` → `populateControls({ keepChartSelections: true, rowsWithData: 计入的行 })` → `restoreChartSelections()`（只还原非空、仍是可选项的旧值；和切换语言共用），再 `refreshFilteredAnalysis()`；筛选消息加上去掉的条件和没有了的值。图表照 v3.5.1 只标过期。
9. 收起不计入分析的提示条；重画字段配置、跳转条（停在当前这一格或它之后的第一处）、数据区、质量页（查看区停在原页）、侧栏；D2 的句子带“仍要计入”。

### 攒着改（`EDIT_BATCH_CELLS` = 200,000 格以上）

`shouldBatchEdits()`：行数 × 列数 > 200,000 时，步骤只进 `cellEdits` / `deletedRows` / `droppedFields` / `editSteps`，`state.rows` 不换；第一次攒时 `holdTableChanges()` 建 `recheckPending`（见上表）。数据区、改动清单、工具条经 `getCurrentTable()` 看改后，其余一切读改之前的同一份。“重新体检”（`recheckPendingChanges()`）一次走第 1–9 步；撤销 / 重做回到 `checkedSteps` 时自动结束等待。离开数据区去读数的模块、点不计入分析 / 按空值处理 / 打开字段草稿 / 应用筛选、所有导出、打印之前（v4.2.0：改类型、打开导出面板、打开“只看有问题的行”之前；不再有草稿和筛选；v4.3.0：点“不用改”和“重新提醒”之前，代替不计入分析和按空值处理）先自动重新体检（`recheckBeforeAction()`、`recheckBeforePrint()`，显示“正在重新体检…”、让出一帧、回来判断还是不是同一次），这次点击不执行，提示数字可能变了。

### 规则

- **不用改**（v4.3.0，代替不计入分析和按空值处理）：改数据、撤销、重做都不动记录，只按现在的内容重新比对，见“一套改法（v4.3.0）”。
- **删掉的行**：只在“算”里去掉；不参与整行重复的分组（D1）；v4.1.0 起也不参与类型识别和合计核对（D3 乙，见“批量处理（v4.1.0）”；v4.0.0 时仍参与，合计句子加“（含已删除的第 N 行）”）。留着的合计行删掉以后算删掉；`countDeletedRows()` 数删掉的，`state.keptTotals` 只有没删的。
- **去掉的列**：有效类型是“忽略”（不写手动类型，契约 17 不受影响）；不计入空值总数和空值类发现；字段表、报告写“已去掉”；所有数据导出都不含；整行重复、编号重复仍按全部列。
- **日期**：改过的格只要是合法 `YYYY-MM-DD`（1900-03-01 起）、这一列在导入的原样里有日期格，就记作日期格（R7）；每个日期列的日 / 月顺序固定为导入时的（D4）。
- **手动类型**：改数据不清。

### 导出、报告、提醒

- **整理好的表**（`buildCleanedTable()`）：改过的表 − 删掉的行 − 去掉的列，整行全空的行不写。留着的合计行和重复行都在里面（v4.3.0 前还去掉不计入分析的行）。CSV 经 `buildCsvTableContent()`；xlsx（SheetJS，一张表、共享字符串、只有数据）：数字列里页面能读成数的格写成数字格、格式尽量还原（`excelNumberFormatOf()`；这一列有以 0 开头的数时整列写文本，v4.3.0），超过 15 位有效数字的照原文写文本（`countExcelSignificantDigits()`；去掉空格后少于 16 个字符的不数，⑩b），合法日期写序列号加 `yyyy-mm-dd`，没改过的公式错误格写成错误，其余写文本；列宽按显示的宽度（`createColumnWidthCounter()`，ASCII 不含换行的直接取长度，⑩b）。写之前查单格超长、孤立代理项（`findCleanedXlsxProblem()`），大表先提示建议 CSV。
- **改动清单**（CSV）：文件行号、字段、原值、改后、怎么改的（v4.1.0 带来源）。
- **别的导出**：当前分析的行、写法统一的表、问题行都不含去掉的列；写法统一的表读改过的表、不含删掉的行。
- **报告**：概览一句“在页面里改了 N 处……”，“删掉的行”一行，范围句分开写删掉的行和留着的合计行，字段表写“已去掉”。没有改动时报告逐字节不变。
- **换文件前和离开页面**（⑩）：`hasUnexportedChanges()` = “数据”里有改动，而且内容指纹（`buildContentFingerprint()`：生效的步骤、去掉的列；“不用改”不改表，不算）和上次导出整理好的表时不同。这时离开页面由 `beforeunload` 提醒（自动化浏览器里不提醒）；选文件、拖进文件、示例数据、换工作表先弹页面内对话框（`askBeforeReplacing()`），按钮“先导出整理好的表（CSV）”“不要了，继续”“取消”；能不能导入先查，不能导入的直接报错、不弹。对话框开着时页面其余部分 inert，Esc = 取消，Tab 在按钮间循环。只在“数据”里有改动时才问：只点了“不用改”不问。

### 契约对照（编号照 v3.5.1 的 CLAUDE.md；v4.1.0 到 v4.8.0 改了的在行里写明）

| 契约 | v4.0.0 起 |
| --- | --- |
| 1 | 重写：`baseRows` 是导入的原样、谁都不能改；`state.rows` 是**检查用的表**：没改过的行是原样的对象，改过的行是新对象，删掉的行是空白替身、只带原行的文件行号（v4.1.0）。显示、导出、改动清单读 `getCurrentTable()`，那里删掉的行是原来的内容。只经三个入口（和“重新体检”）换成新数组；不得原地修改行对象 **v4.8.0**：`baseRows` 照旧不变。加的行在 `state.addedRows`，每行一个空白行对象，内容记在 `cellEdits`；`state.rows` 的前 `baseRows.length` 行对应导入的行，后面是加的行 |
| 2 | 四层；v4.1.0：删掉的行在不计入的集合里，“找”和“算”都不含它，也不参与类型识别和合计核对。`state.profiles`、`state.constantFields` 等整份文件的结果把替身算成空值：页面和报告的质量数一律经 getter 读，不直接读它们的计数（两条静态护栏）。**v4.2.0**：四层变三层：`baseRows` → `rows` → `getIncludedRows()`；`getAnalysisRows()` 去掉 **v4.3.0**：`getIncludedRows()` 去掉的是删掉的行和留着的合计行（`getExcludedIndexSet()`），留着别的类不改变计入哪些行 **v4.8.0**：加的行照计入的行算 |
| 4 | 不变；改数据不清筛选；攒着时打开字段草稿前先重新体检。**v4.2.0**：重写：没有草稿，`changeFieldType()` 点一下就生效，改完说一句、给“改回……”；改类型不进撤销 |
| 5 | 新 state 全部在 `resetAnalysisState()`（经 `resetEditState()`）清空、每次提交整体替换 **v4.3.0**：“不用改”的 state（`keptPlaces`、`keptTotals`、`keptFound`）由 `resetKeptState()` 清空，换文件、换工作表从没有开始 **v4.4.0**：展开着的发现 `openFindings`、`maybeBatch` 在 `resetAnalysisState()` 里清空，换文件、换工作表、重新导入都收起；重新体检、改类型、不用改、切换语言不清。`problemView` 等三个字段没有了 **v4.4.1**：`state` 分四组定义，换文件整组换新；新字段放进一组就行，不用另写清空。开着的类型菜单和导出面板先收起再清 **v4.5.0**：新字段 `headerRows`、`keptSource`、`headerHint`、`pendingHeader` 放在“原始数据”那一组，跟着整组清空。`resetAnalysisState()` 另外收起选表头的面板。`keptSource` 和 `keptExcel` 一样在提交前写，不由 `commitTabularData()` 写。打开面板本身不清分析，点主按钮、读成功了才 `beginImport()` **v4.6.0**：`cutNumbers`、`garbled`、`mistyped` 放“分析结果”那一组 **v4.8.0**：`fieldNames`、`addedRows` 放“改动”那一组，`dataRange`、`dataNameEdit` 等放“界面”那一组；清空以后把新的 `fieldNames` 交给 `format.js` |
| 6 | 加第 6 条“改数据”，顺序照上面；盖章在任何读计入的行之前。**v4.2.0**：六条路径和先后不变，去掉筛选那几步；`refreshFilteredAnalysis()` 改名 `refreshAnalysis()`，只做统计、体检结果那一行、统计页和导出状态 **v4.3.0**：第 4 条（按空值处理）去掉；第 5 条是 `refreshAfterKeeping()`：合计行先现算 `keptTotals`、计入的行、质量层、体检，再走第 2 条，最后重画；其余类只重算体检并重画，不重算统计。所以现在是五条：1、2、3、5、6，编号不变 **v4.4.0**：五条路径和先后不变。原来画质量页的地方现在只调 `refreshProblemCategories()`，仍在画跳转条之前；`refreshAfterKeeping()` 里不是合计行的那几类不调，因为类别和数都不变 **v4.4.1**：第 2 条并进 `computeAnalysis()`，路径是 1、3、5、6，编号不变；先后写在 `computeAnalysis()` 里，画的先后写在 `drawAnalysis()` 里，都是契约 **v4.6.0**：`refreshQualityResults()` 里的先后是合计行 → 写坏的长编号 → 编号重复 → 其余；改数据、改类型时重算，点“不用改”不重算 **v4.8.0**：改列名不走刷新路径，只画；加行走第 6 条，碰到全部列 |
| 7 | 整行重复每次改动重算；删掉的行不参与分组；仍按全部列。v4.1.0：一起改删除多出来的行时，包括不计入分析的那些 **v4.8.0**：加的行照样参与分组；留第一行、删后面的，所以和原来的行重复时，被删的是加的那一行 |
| 9 | **v4.6.0**：顺序是名字是邮编 → 文字；编号；日期；数字，其中号码列 → 编号或文字；文字。币种或 % 混用、没有哪种占多数的列 → 文字，不会变成编号。类型的最后一步 `readFieldTypeKey()` 只有一份 **v4.8.0**：按导入时的列名判断，改列名不影响，“全部恢复”以后也一样 |
| 11 | 改数据保住图表选择；也只标过期。**v4.2.0**：重写：没有 Chart.js、图表选择和趋势图。统计卡片只在统计页看得见时画，其余时候标过期，切到统计页和打印前补画 **v4.3.0**：卡片不算留着的合计行，另写一句“没算第 44 行“合计”，它写的也是……” **v4.4.1**：`refreshStatistics()` 没有了：`state.statisticsReads` 在“算”里换新，标过期或重画由 `drawAnalysis()` 调 `redrawStatistics()` |
| 12 | **v4.2.0**：报告的门禁只剩“分析完成”；报告不再有自定义分组和筛选 **v4.3.0**：“一起改…”在攒着改时仍先重新体检再打开，它不碰留着的格和行 **v4.4.0**：“无 / -”那一条的“一起改…”走同一个 `openDataBatch()`，攒着改时也先重新体检。“导出这些行”照数据导出的门禁 `canExportProcessedData()` |
| 13 | 加 xlsx 写法；整理好的表的 CSV 照旧经 `buildCsvTableContent()` **v4.3.0**：整格正好是 `-` 或 `--` 时不加 `'`；CSV 真的有格会加时面板写几格。xlsx：数字列里要写出去的行只要有一格是以 0 开头的数，整列写文本，面板写是哪一列；判断和写文件用同一个 `listLeadingZeroFields()` **v4.8.0**：改过的列名、加的行、改动清单里新的内容照旧经 `buildCsvTableContent()` 和 `escapeHtml()` **v4.8.1**：复制时只有遇到会被 Excel 改掉的格才多放一份 HTML，里面的内容一律经 `escapeHtml()` |
| 14 | **v4.2.0**：删掉的 DOM id 有 110 个，其中筛选和自定义分析 59 个、字段配置 12 个、图表和统计表 21 个、导出页 17 个、数据表 1 个；启动自检和 `dom` 照旧 **v4.4.0**：质量页和查看区的 DOM id、`dom` 里的键一起删掉，`dom` 里不留页面上没有的元素；加了 `dataJumpExport`、`printFileLine`。脚本仍是 23 个：`app/quality-page.js` 换成 `app/findings.js`，在 `app/checkup.js` 后面加载，自检的代表函数跟着换 **v4.5.0**：脚本 25 个，加 `header.js`（在 `parsing.js` 后面）和 `app/header-picker.js`（在 `app/shell.js` 后面），自检的代表函数是 `suggestHeaderRows` 和 `openHeaderPicker`。加的元素：`headerPicker` 一组、`headerHint` 一组、`sidebarHeaderLine` / `sidebarHeaderText` / `sidebarHeaderChange`；去掉 `sidebarHeaderRow`、`sidebarHeaderValue` **v4.6.0**：脚本 26 个，加 `checks.js`，排在 `header.js` 后面、`profiling.js` 前面；`?v=` 27 处。没有加页面元素 **v4.7.0**：应用脚本 27 个，`webpage.js` 排在 `rules.js` 后面、`importer.js` 前面；`?v=` 28 处。 **v4.8.0**：应用脚本 28 个，`app/data-range.js` 排在 `app/data-table.js` 后面、`app/data-batch.js` 前面，自检加它的代表函数；`?v=` 29 处。 **v4.8.1**：加 `dataCopyBox`、`dataRangeSums` 两个元素，脚本还是 28 个 **v4.9.0**：脚本 30 个，`app/data-heads.js`、`app/data-find.js` 排在 `app/data-changes.js` 后面、`app/data-jump.js` 前面，自检各加一个代表函数；`?v=` 31 处。加的元素：`dataCellMenu` 一组、`dataFind` 一组、`dataSuggest`、`dataFillBox`、`dataFillHandle`、`dataFillOther`、`dataRangeWhole`、`dataWidthStyle` |
| 15 | **v4.5.0**：自动检测照旧：第一行合格的走原路径，只在表头类错误时检测、只重试一次，用不带策略的 `toNumber()`。检测不成时不再显示报错，出选表头的面板，原因写第一次的那一条（`TooManyFields` 仍是例外，写重试自己的）。没闭合的引号、超过上限、只有表头这些选了表头也没用的，照旧报错 **v4.7.0**：网页存成的 .xls 先读出表、存成自己的字节（不是 .xlsx），再走同一条路，自动跳过标题行、选表头的面板都一样。 |
| 16 | 改过的行和替身（v4.1.0）都带原行的文件行号；`getCurrentTable().rows` 的行也带 **v4.5.0**：自己选表头以后，每行的行号仍是文件里的；CSV 是把列名写成一行、接上从数据开始的原文再读，行号按切开的位置加回去。换行混用时统一成 `\n` 不改变行号。表头跨几行时 `state.headerRows` 记第一行、占几行，格里有换行时另记最后一行 **v4.6.0**：编号重复不数别处已经说过的：每一行都是写坏的长编号，或都是合计行的标签。整份表和计入的行那一层用同一条规则 **v4.7.0**：网页的行号是这张表里的第几行；接上来的后几页接着往下数，去掉的表头不占行号。 **v4.8.0**：加的行没有文件行号，`getSourceRowNumber()` 对它返回负数，−1 是新 1；所以行号是精确的、`null` 或负数，写成文字只经 `format.js` 的一组函数 |
| 17 | 不变（去掉列不写手动类型）。**v4.2.0**：记录照旧，只有入口换了（`changeFieldType()`、`restoreAutomaticFieldTypes()`）；“全部恢复”只管没去掉的列，去掉的列留着记录，恢复以后照旧 **v4.3.0**：没有“确认”，清单里的写法一律不算缺失；`isMissingOrConfirmed()`、`analysisValue()`、`confirmedKeys` 去掉。`state.manualFieldTypes` 照旧，提示条上的“按数字读”走改类型的同一段代码 |
| 18 | **v4.5.0**：没有变。`header.js` 判断一格是不是数字也用不带策略的 `toNumber()`，和表头检测一样 **v4.6.0**：strategy 多 `currency`、`currencies`、`percent`，只在混用时才有（有一个是 `"mixed"` 时另有 `valueCount`、`numberCount`）；没混用时和 v4.5.0 一模一样 |
| 19 | **v4.3.0**：质量页的列表和计数照旧是同一份判断，不因为“不用改”少列；没有“已按空值处理”的条目和 `emptyKind`。留着的合计行不在计入的行里，两边都没有它 **v4.4.0**：没有质量页的六个计数和查看区，“pill 恒为 6 项”“按钮只带 `data-problem-index`”两条作废。`listProblemCategories()` / `listProblemRows()` 照旧是唯一的判断，跳转条、导出这些行和报告共用。导出的是跳转条现在走的那些处所在的行，不再是整类全部条目 **v4.6.0**：跳转条的下拉框多三类：`cutNumber` 在认不出后面，`garbled`、`mistyped` 在编号重复后面 **v4.8.0**：加的行照样列，“文件行号”那一列写“新 1” |
| 20 | **v4.2.0**：作废（图表下的两句结论去掉），编号保留 |
| 21 | 标签行、公式错误在导入和改数据时找。v4.1.0：删掉的行不参与合计核对，“含已删除的第 N 行”不再出现；明细连不连续按文件行号判断，中间有删掉的行就不连续。**v4.2.0**：还算在数里的合计行只有一份名单 `listCountedTotalRows()`（疑似合计，加上写着合计但对不上的），统计页、体检结果、报告共用 **v4.3.0**：留着的合计行只比标签：改了数、改了明细让它对不上，仍然留着、不算进统计；“写着合计，但对不上”照样报。`listTotalsCountedAgain()` 和那几句提醒去掉 **v4.6.0**：“写着合计但对不上”多一种：同一个字样重复出现、一行都对不上的（`isBlankTotalRow()`），统计页、报告、`listCountedTotalRows()` 都算上 **v4.8.0**：加的行照样参与核对，明细和合计都可以是加的行；文件的最后一行和新 1 不算连续 |
| 22 | 改到的列重扫；日期格按列；日期顺序固定（D4）。v4.1.0：日期格列里 `isEditDateText()` 为真的文字算日期格那一种写法（U3）；删、恢复一行重扫全部列 **v4.6.0**：比较写法时去掉两个汉字之间的空格（`closeChineseSpaces()`） |
| 23 | v4.1.0：写法统一的表变成数据区“统一写法”这一步（`source: "standardize"`），导出页不再有。单格规则不变：只做字符串变换、不经过浮点，读回来不等就保持原值；范围和别的批量步骤相同 **v4.6.0**：一列里有两种以上币种时，带符号的格都不动（`keptCurrencyMix`），主要的那种也不动 |
| 24 | v4.1.1：首页不是模块，照旧不用 `.module-off`；拖着文件时只给拖放框加 `.dragging`（边和底色），大小不变。触屏按指针判断，不按宽度。顶栏变宽，导航折到第二排的宽度变大（Windows：中文 856 → 960 px，英文 914 → 974 px），`updateNavFit()` 不变。**v4.2.0**：9 个模块变 4 个，先后是体检结果、数据质量、数据表、统计；`.module-off` 的做法不变。报告哈希和 `GUARD_REPORT_SHA256` 换过，每次都先证明只差列出的几处 **v4.4.0**：4 个模块变 3 个，先后是数据体检、数据表、统计；内部 id 不变（`overviewSection`、`dataSection`、`statisticsSection`），旧地址 `#qualitySection` 落到第一个模块。导航少一项，`updateNavFit()` 不变。首页哈希换过，换之前证明只差列出的几处；报告哈希不因为这一版的页面改动而变，只有“只等于上面一行”那一句有意改了说法 **v4.5.0**：面板在上传页的位置，不是模块；开着时 `body.choosing-header` 藏起上传框、示例表和“回到……”。提醒条只在数据体检最上面。面板、提醒条和侧栏那一行都不打印。首页哈希换过，换之前证明只差列出的几处；报告哈希没有变 **v4.9.0**：格子的右键菜单 `dataCellMenu`、提示的列表 `dataSuggest` 和别的菜单一样没有阴影、边用 `--border-strong`；查找条、菜单、提示、小方块、拖过的列宽都不印。触屏（`TOUCH_QUERY`）没有右键菜单、小方块、提示和拖列宽 |
| 25 | `userExcluded` ∩ 候选；删掉的行走同一套“找 / 算”（v4.1.0 起也不参与类型和合计），说法分开；撤销和重做时不说“又被认作……”。**v4.2.0**：重建和改数据用同一条规则：生效的不计入 = `userExcluded` ∩ 现在的候选，重建不再删掉记忆（改类型再改回来，行也跟着回来）。合计行因为改数据对不上而重新算进来时，数据表上面、统计页和导出面板各说一句；规则本身没改 **v4.3.0**：整条重写：没有“不计入分析”。用户点“不用改”，按一处记、连同当时的内容，内容对得上才算数；除了合计行，统计、质量页、报告里的数都不变；合计行在表里和导出里都有，统计和检查不算它（“找”按整份文件，“算”按计入的行，质量层照旧，仍要过全量参照）。不进撤销、不进改动清单、不算未导出的改动 **v4.6.0**：`KEPT_CELL_KINDS` 加 `cutNumber`，按格记 **v4.8.0**：加的行也能记；撤销加行以后记录还在，找不到行就不算数，重做回来、内容对得上又算数 |
| 26 | v4.1.1：产品名两种语言都是 Unmess（以前每种语言一个名字）。拖放框的三段标题（拖进来、打开一份表格、松手就打开）都在页面里，各有 `data-i18n` 键，由 CSS 选一个显示，切换语言时一起换，拖着文件时切换也不丢状态 **v4.3.0**：留着的记录存的是格里的原文、错误文字、行的精确键和合计字样，不是界面句子，切换语言不影响；两种语言留着的地方逐项相同 **v4.5.0**：`reason`、`headerHint` 存代码、行号和列名，不存句子；切换语言时面板重画，选了什么不变。没有名字的列在选表头时就按当时的语言叫“列 3” / “Column 3”，写进数据，之后切换语言不改 **v4.8.0**：改过的列名不随语言变；行号的“新 1” / “New 1”随语言变，`state` 里存的是负数。切换语言时正在改的列名、正在填的值算改好或取消，不留半截 |
| 27 | 有未导出的改动时换工作表先问；整理好的表、改动清单的文件名也带表名 **v4.5.0**：换到一张表头读不出来的工作表，出选表头的面板，不再在列表下面报错；原来的分析、改动和“不用改”都还在，取消就回来。空表等别的错误照旧写在列表下面。从面板选好以后也留着 `keptExcel`，还能换别的表。`XLSX.read` 的次数不变，点“改”时另读 1 次 **v4.7.0**：网页留的是读好的表的字节（`writeWebWorkbook()`，不是 .xlsx），换工作表、换表头的结果仍等于重新上传；从真的 Excel 换过来时没有 `disguise`。 |
| 28 | 加改数据（攒着时等“重新体检”）；“已处理”最上面一行是改动（v4.1.0：有一步改了几处时写几步几处）。v4.1.0：卡片左边“逐个改”、右边“一起改…”（不带数字；读取时有疑问没有）；要改几格以面板为准，可以和卡片的处数不同；卡片上不再有“按空值处理”和“不计入分析”（留在数据质量页）；去掉的列里的格不算。**v4.2.0**：没有筛选。去掉“导出体检报告”和“看图表”按钮，留“查看统计”；“只看有问题的行”列的就是这 8 类的并集，数和“N 行需要处理”是同一个 **v4.3.0**：8 类的并集不含留着的地方；“已处理”按类写现在留着几处，带“重新提醒”；全都处理完、又有留着的，大字写“没有要处理的了”。卡片例子只从没留着的格里取 **v4.4.0**：“其他发现”能原地展开，种类、先后、数不变；疑似合计卡片的说明写等于哪几行之和、统计会重复算，只等于上面一行的改说“可能不是合计行”。跟着卡片来的发现不展开。读取的仍是体检时的缓存，展开时才算图要的数 **v4.6.0**：卡片 9 类；其他发现的先后是乱码 → 像是填错的格 → 原来的顺序；几列的编号重复都只是整行重复时合成一条 **v4.8.0**：加的行照样算、照样列。“已处理”的改动里，加的一行算 1 处，加了又删的算 0 处，改名的一列算 1 处 |
| 29 | 能改；读行经 `getCurrentTable()`；格仍由 `buildDataAreaCellHtml()` 生成（加改过标记）。v4.1.0：加一起改 / 查找替换 / 统一写法 / 填充的面板和表内预览、多选行、粘贴、列菜单的几项；格照旧带 `data-row` / `data-col`。**v4.2.0**：模块叫“数据表”。整张表只占一个 Tab 停靠点；Tab 往右、到行尾接下一行；Esc 再 Tab 离开。“只看有问题的行”开着时，方向键、Enter、Tab、翻页、Shift 选行只在看得见的行之间走（`listDataViewRows()` 是唯一的来源，`ROW_TABLE_PAGE_SIZE` 只在两个函数里出现） **v4.3.0**：跳转条加“不用改”；从卡片打开的条不列留着的地方，从质量页打开的照旧全列。留着的合计行标“不进统计”、不变灰。公式错误格写错误文字（灰色），和导出一样 **v4.4.0**：跳转条只有两种来源：卡片、其他发现；“从质量页进入走 `listProblemRows()`”改成在下拉框里选某一类时走它。加“导出这些行”。从卡片打开的条选了某一类也不列留着的地方；从其他发现打开的照旧全列 **v4.6.0**：跳转条多三类，见第 19 条；“只看有问题的行”是 9 类的并集 **v4.8.0**：能选一片格；最后一页末尾多一行空的，它不是表里的一行：不算行数、不分页、不印。格仍带 `data-row` / `data-col`（字段位置，不是列名）；整张表仍只占一个 Tab 停靠点，最后一格按 Tab 先到空行，从空行的最后一格才离开 **v4.8.1**：贴完选中贴上的那一片；直接打字时方向键存下并走过去；Shift + Enter 往上走，不再是换行 **v4.9.0**：用鼠标点行号、列名是选中整行、整列，菜单从 `⋯`、`▾`、右键、Enter、空格、Alt + ↓ 打开；触屏照旧点一下就开菜单。Ctrl + F 查整张表，焦点已经在查找框里时再按交给浏览器；Ctrl + H 打开查找替换。`renderDataArea()` 拼的表格一个字没变 |
| 30（新） | 改动记录：步骤格式照上面；`before` / `after` 只存文字；全部撤销后 `state.rows` 每一项是 `baseRows` 的同一对象；改完的状态等于把改过的表重新提交、再按同样的用户设置（不计入的记忆、手动类型、按空值处理、去掉的列、筛选、图表选择、固定的日期顺序）设好。v4.1.0：步骤的 `source` 是 `typed` / `paste` / `batch` / `replace` / `standardize` / `fill`，`rule` 是纯 JSON 或 `null`，`applyTableStep()` 先校验；带规则的步骤自洽；批量步骤不改删掉的行、照改不计入的行，粘贴照填删掉的行；一步超过 20 万格先问，超过 300 万格拒绝；攒着改时 `countWaitingChanges()` 用上次体检时的 `cellEdits` 副本比，删、恢复一行算 1 处。**v4.2.0**：没有草稿的拒绝；粘贴要改到没显示的行时整次不贴；撤销、重做一步里有没显示的行时说一句、开关不关；导出页换成顶栏的面板，点“下载”就生成 **v4.3.0**：一起改的步骤 = 规则在这一步之前的表上重算，再去掉当时留着的（`computeRuleStep(rule, isKept)`）；重复行在数的时候就不算留着的行。规则的 JSON 不加键。查找替换、统一写法、填充、粘贴、手动改照改留着的格 **v4.5.0**：换表头等于重新导入，不进撤销，改动、“不用改”和改过的类型都从没有开始；有未导出的改动时先问。选的和现在一样时直接回去，什么都不动 **v4.8.0**：多 `renameField`、`addRows` 两种。一共几行不再等于 `baseRows.length`；全部撤销以后长度和每一项都等于 `baseRows`。改名不让大表进入等待。粘贴超出表尾的行加在末尾，和改到的格是一步 |

## 批量处理（v4.1.0）

一类问题一次改好。规则和面板的数据在 `rules.js`（`edits.js` 之后、`importer.js` 之前）：它只算，不改 `state`；改数据仍只经 `applyTableStep()`。界面在 `app/data-batch.js`。设计口径是 `v4.1.0-batch-spec.md`（第 3 稿，附录 D 是实施时定下的），这里写实际实现。

> v4.3.0 起，“一起改…”不碰用户说过“不用改”的格和行，也不改留着的合计行里的任何一格；其余几种（查找替换、统一写法、填充、粘贴、手动改）照改。规则里没有 `cleared`。见“一套改法（v4.3.0）”。

> v4.8.0 起，粘贴超出表尾的行加在末尾，只有超出右边的列不贴；复制和粘贴可以是一片，剪贴板里只有一格时填满选中的一片。见“编辑更顺手（v4.8.0）”。

### 入口

| 入口 | `source` | 说明 |
| --- | --- | --- |
| 卡片右边的“一起改…”（7 类；读取时有疑问没有） | `batch` | `openDataBatch(kind, opener)` 打开数据区表上方的面板：每列、每种写法一行，可以勾选、改“改成”。整行重复和疑似合计是删除，勾一行删全部 |
| 列菜单“查找替换…” | `replace` | 这一列或所有列；整格相同才换、区分大小写。替换文字照原样写（`replaceRuleText()` 逐段拼，`$&`、`$1` 不展开） |
| 列菜单“统一写法…”、数据区第一行的“统一写法…” | `standardize` | v2.10.0 的单格规则（`buildStandardizeRule()`），一列或勾选的几列。代替了导出页的“写法统一的表” |
| 列菜单“空格用上面一格填上…” | `fill` | 向下填充；跳过删掉的行和公式错误格，最上面没有可用的值时留空 |
| 选中一格按 Ctrl / ⌘+V | `paste` | `parseClipboardGrid()` 读 Excel / WPS 的写法，`buildPasteCells()` 从选中的格往右、往下放；超出表格的不贴、落在去掉的列上的跳过，都说一句 |
| 点行号（Shift 连选、Ctrl / ⌘ 加选）后的菜单 | `typed` | 一步删除或恢复几行，`rule` 是 `null`。菜单在行号格右边、上边对齐（`placeDataRowMenu()`），不盖住任何行号，开着时还能接着点别的行号；右边不够宽时菜单变窄，不往左挪 |

复制一格（Ctrl / ⌘+C，`formatClipboardCell()`）：有换行、制表符或双引号时外面加双引号、里面的双引号写两个，和 Excel 一样；空格子写一个换行。

### 规则

`rule` 是纯 JSON：`{ v: 1, kind, … }`，字段按名字存，`JSON.parse(JSON.stringify(rule))` 和原来相等。手动和粘贴的步骤是 `null`。

| kind | 其他键 | 改什么 |
| --- | --- | --- |
| `placeholder` | `field`, `keys: [{ key, to }]` | `placeholderKey(值)` 在 `keys` 里的格 |
| `formulaError` | `field`, `errors: [{ error, to }]` | 导入时是这个错误、还没改过的格 |
| `mapValues` | `field`, `pairs: [[原文, 改成]]` | 原文完全相同的格 |
| `writings` | `field`, `trim`, `invisible`, `pairs: [[写法, 主写法]]` | 先去首尾空白（`trim`），再按 `pairs` 换（匹配时不看首尾空白）；`invisible`：只有看不见字符的格改成空 |
| `dates` | `field`, `from: [写法键]`, `to`（写法键或 `"iso"`）, `pad`, `dropTime` | 写法在 `from` 里的格；带时间的只在 `dropTime` 时改；读回来不是同一天就不写 |
| `deleteRepeated`、`deleteTotals` | — | 多出来的重复行；和明细对得上的合计行 |
| `replace` | `fields`（`null` = 所有列）, `find`, `with`, `whole`, `matchCase` | 查找替换 |
| `standardize` | `fields` | 统一写法 |
| `fillDown` | `field` | 向下填充 |
| `list` | `rules: [ … ]` | 一个面板几列几类时用；每条都在“这一步之前的表”上算，同一格只归第一条 |

- **校验**（`validateStepRule()`，`applyTableStep()` 最先做）：`source`、`v`、`kind` 认得，键正好是这一种该有的，字段存在、没被去掉，`source` 和 `kind`、步骤的种类对得上；不合格返回 `false`，什么都不改。
- **重算**（`computeRuleStep(rule, isKept)`）：只读 `getCurrentTable()` 的显示值、用户的设置和导入时固定的东西（文件行号、公式错误、日期格、日 / 月顺序、字段读法），不读卡片、质量层的计数和 `formatScans`。格按表的顺序排（先行后列），撤销、重做后选中左上角那一格。
- **自洽**：带规则的步骤在这一步之前的表上重算、去掉当时留着的（v4.3.0），正好得到它的 `cells` / `rows`（`isRuleStepConsistent()`，测试和随机检查每一步都查）。另外两条：面板写的 N 就是改的 N；卡片原来的格都在“改了的”或“说明过不改的”里（`listBatchExplained()`），做完还剩的每一格也都有说明。
- **这一版只写规则、不重放。** 把规则用在下个月的表上留到以后。

### 范围（U2）

删掉的行不改；去掉的列拒绝；留着的合计行：一起改不碰；查找替换、统一写法、填充照改，面板写明其中几格在留着的合计行里（v4.3.0；以前不计入分析的行一律照改）。粘贴按位置，删掉的行照填。

攒着改时打开面板前先重新体检（`recheckBeforeAction()`）；有未应用的字段草稿时拒绝。面板开着时表里预览改成什么样（删除是浅红划线），打印时照原表。任何改动、换文件、换工作表都会关掉面板（`state.dataBatch = null`）。

### 一步的大小

`judgeStepSize(count)` 是唯一的判断：超过 20 万格（`STEP_ASK_CELLS`）先问“要改 N 格，确定吗？”，超过 **300 万格**（`STEP_MAX_CELLS`）拒绝。实测（10 万行，无头 Edge）：一步 300 万格这一步 3.2 s、重新体检 4.0 s、占 238 MB；500 万格 5.8 s、7.9 s、412 MB。这些内存一直留在撤销记录里，所以定 300 万。

一步几百万格时有两处会按平方增长，都是 v4.0.0 留下的，已修：

- `buildTableStep()` 用 `cells.some(...)` 查同一格有没有给过两次，一步 N 格要比 N² 次。改成按“行下标 + 字段”的 `Set`；给两次时仍留第一个值，第一个值没有改动时仍留给下一个。
- `applyStepToEdits()` 每改一格复制一次这一行的改动，一行改 k 格要 k² 次。改成每行只复制一次（`cellEdits` 的每一项仍是整个换掉、不原地改：攒着改的那份浅拷贝靠这一点）。

改完一步 100 万格从 718 s 变成 1 s 左右，每格的时间从 100 万到 500 万格基本不变。

### 删掉的行：检查用的表和显示用的表（D3 乙，做法 A）

v4.0.0 时删掉的行仍参与类型识别和合计核对。v4.1.0 起不参与：

- `state.rows` 是**检查用的表**，删掉的行在里面是空白替身（`buildCheckedRow()`：每个字段 `""`，带原行的文件行号，没有公式错误和日期格）。删 / 恢复一行等于改到这一行和全部列。
- 显示和导出读 `getCurrentTable().rows`，它经 `getDisplayRows()` 把删掉的行换回原来的内容（按 `dataVersion` 缓存）。
- 删掉的行照旧在不计入的集合里，“找”和“算”都不含它。没有删掉的行时一切逐字节不变。
- 参照：删行后的检查 = 去掉这些行、其余照原样重新提交，再按同样的用户设置设好（`d3check`、随机检查）。唯一的差别是合计明细的“连续”按文件行号判断：中间有删掉的行就写“……中的明细之和”。

两条静态护栏（`tests/data-processing.test.cjs`，名字里有 guard 1、guard 2）：

1. 页面、导出和文字的代码里不得出现 `state.rows[`，只读文件行号或给检查计数的几个函数在白名单里。
2. `state.profiles`、`state.constantFields`、`state.totalMissing` 把替身算成空值，不是改过的表的计数：页面和报告的质量数一律经 `qualityOf()`、`getQualityProfiles()`、`getQualityProfile()` 读，白名单里的函数只读类型、顺序和读法。

代价：删、恢复、撤销后重新体检慢约 2 倍（1 万 × 20 列恢复 100 行 0.32 s；10 万 × 20 列攒着改 3.1–4.7 s → 6.5–8.4 s）。以后要收回来，方向是删行时在 profile 上增减。

删行让列换了读法时，表上方那一行写原因（“删掉 4 行以后，「门店」按文字读了。”）；撤销和重做时不再说“又被认作……”。

### 说法

- **改动列表**（`describeTableStep()` → `formatDataChange()`）：按来源写，一步一行，不逐格列：“一起改：「金额」N/A → 空值，9 格”“查找替换：「门店」东城店␣ → 东城店，15 格”“粘贴：第 24–26 行，6 格”“统一写法：3 列，312 格”“空格用上面一格填上：「部门」，12 格”“删除多出来的 12 行（整行重复）”“删除 3 行（第 7–9 行）”。`state` 里只有步骤，不存句子。
- **改动清单 CSV**（`findEditSources()`）：“怎么改的”写每一格、每一删掉的行最后一次改动的来源：手动、粘贴、一起改、查找替换、统一写法、填充；撤销掉的步骤不算。
- **“已处理”和报告**：有一步改了几处时写“用 N 步改了 M 处”，否则照 v4.0.0。攒着的改动正好抵消时等待自动结束、不重新体检：表和上次体检一样，步数可能不同，所以这时重画“已处理”和导出页（`finishTableStep()`），新加显示步数或改动数的地方也要在这里刷新。侧栏“改动 N 处”和工具条一起画，等待期间也是同一个数；侧栏其他内容仍是上次体检的样子。

### 导出页

> v4.2.0 起没有导出页和确认框，三个文件在顶栏“导出”打开的面板里，点“下载”就生成；下面是 v4.1.0、v4.1.1 的样子。

导出页是一张卡、三个文件：整理好的表（Excel 或 CSV，先选格式）、改动清单、体检报告，每行写文件名。点“下载…”先在下面打开确认框（`openExportConfirm()`；它伸出文件列表的那一截由 `placeExportConfirm()` 在列表下面留出，`.export-section` 是 `display: flow-root`，留出的地方才在模块里、不被 `.module-stage` 裁掉）。框里写文件名、格式、大小，大表的提醒、超过 20 万行的改动清单也在这里说，点“下载”才生成。表变了、点别处、焦点离开、换文件都会关掉它。筛选后的行在“筛选”页末尾导出。`state.exportFormat`、`state.exportConfirm` 在 `resetEditState()` 清空。

### 其他

- 日期格列里已经是 `YYYY-MM-DD` 的文字算作日期格那一种写法（U3），判断和导出写日期格用同一个 `isEditDateText()`。
- 卡片（v4.6.0 起 9 类）都不数去掉的列里的格。
- 导航顺序：体检结果、数据、数据质量、字段配置、筛选、统计、图表、自定义分析、导出（v4.2.0 起是体检结果、数据质量、数据表、统计）。
- 打印时按钮都不印（`@media print` 里一条 `button:not(…)`，新加的按钮也不印），只留行号（数据表、卡片小样，v4.4.0 起加上“其他发现”里编号重复的行号）和“其他发现”那几条（整条是按钮，印的是它的文字）。

## 首页和拖放（v4.1.1）

v4.1.1 把产品名改成 Unmess（两种语言一样；仓库名和网址仍是 sheet-checkup），顶栏换成图标加字标，首页重排，文件可以拖到首页任何地方。检查规则、计数、数据层、导出内容、导航和示例文件都没有动；报告只换了产品名，中文页脚“由”和链接之间多了一个空格。

### 顶栏和图标

- 顶栏的品牌是两个写在页面里的图形：图标 24 px（`.brand-icon`，9 个方块，小尺寸画法）和字标 132 × 29 px（`.brand-wordmark`，Rubik 700 的字形轮廓，OFL），间距 8 px。没有加载字体，两种语言一样；链接的读屏标签是“Unmess 首页 / Unmess home”。
- `index.html` 的 `<head>` 有三条 `<link>`：`assets/icons/favicon-32.png`（32 px）、`assets/icons/favicon.svg`（和顶栏图标是同一个图形）、`assets/icons/apple-touch-icon.png`（180 px，大尺寸画法，白底）。地址不带 `?v=`，所以发版要改的地方不变。以前浏览器去要 `/favicon.ico`，会 404。
- 顶栏变宽了，导航折到第二排的宽度跟着变大（`updateNavFit()` 不变，按实际宽度判断）。Windows 字体下：中文 856 → 960 px，英文 914 → 974 px。1024 px 以上不受影响。

### 首页的排法

- 没有打开表时（`body:not(.has-results)`），内容和页脚最宽 1200 px（含左右各 24 px）。从上到下是标题行、拖放框和示例表；另外几样的位置见下面。
- **标题行**（`.hero-line`）：标题仍是 `clamp(28px, 4vw, 40px)` / 700；说明句 15 px，放得下时在标题右边、同一基线，放不下换到下一行（英文总在下一行）。
- **“回到〈文件名〉的分析”“换一个工作表”**（`.return-row`）在标题下面、拖放框上面，左对齐；两个都没有时不占位置。报错仍在标题和框之间，读取中和选工作表仍在框下面。
- **拖放框**（`#dropZone.upload-panel`）横贯内容宽，最小高 248 px，虚线就是这张卡片自己的边（不是框里再套一个框）。从上到下：图标 40 px、标题 22 px / 600、“选择数据文件”（44 px 高）、一行小字。
- **那一行小字**（`.upload-footer`）：限制说明（“CSV、XLSX、XLS，最大 25 MB，最多 100,000 行、200 列”）、竖线、“CSV 文件编码 自动识别 ⌄”（`#fileEncoding`，原来那个下拉，值照旧用于导入）。760 px 以下去掉竖线，编码换到下一行。限制说明用 `text-wrap: balance`，“25 MB”中间是不断行的空格（`index.html` 写 `&nbsp;`，`I18N_EN` 写 `\u00a0`），窄屏上不会剩一个字单独一行，也不会把“25”和“MB”拆开。
- **示例表**：标题右边是“下载示例 CSV”（文字链接）和“使用示例数据”（白底按钮），1280 × 600 的首屏里看得到。10 列：行、订单编号、下单日期、地区、品类、产品、数量、金额、查出来的问题、可以改成；第 10、12、20、21、29、44 行，和示例文件逐格相同。1140 px 以下收起品类、产品、数量三列，不左右滑（最后两列是这张表要说的，不能在屏幕外）。640 px 以下每行分两层：上面是格，下面左边是问题、右边是“→ 可以改成”。
- **触屏**按指针判断，不按宽度：`@media (hover: none) and (pointer: coarse)` 里标题换成“打开一份表格 / Open a spreadsheet”，虚线换成普通卡片边，说明句的“这台电脑”换成“这台设备 / this device”。窄窗口的电脑仍然能拖文件。

### 三个标题只显示一个

拖放框的标题里同时有三段文字：`.say-mouse`（把文件拖进来）、`.say-touch`（打开一份表格）、`.say-drop`（松手就打开），各有自己的 `data-i18n` 键，由 CSS 选一个显示：平时显示 `.say-mouse`，触屏显示 `.say-touch`，拖着文件时（`.upload-panel.dragging`）显示 `.say-drop`。说明句同样有 `.say-mouse` / `.say-touch` 两段。所以切换语言时三段一起换，拖着文件时切换也不会丢掉状态；假 DOM 看不到哪段显示，规则本身由测试固定。

### 拖放

- 一个函数 `handlePageFileDrag()`（`app/shell.js`），`script.js` 在 `window` 上绑 `dragenter`、`dragover`、`dragleave`、`drop` 四个事件；拖放框自己不再有监听（v4.1.0 只有框收文件，落在标题、示例表、顶栏、空白处都不导入）。
- **只认文件**（`isFileDrag()`：`dataTransfer.types` 里有 `Files`，或 `files` 不空）。拖文字、拖链接照浏览器原来的，不 `preventDefault()`。
- **首页**：拖着文件进窗口时只有框变（加 `.dragging`：底色 `--primary-soft` `#eaf3ff`、边变蓝、标题换成“松手就打开”），大小和其余文字不变。松在页面任何地方都导入，走 `importFileWhenAllowed()`，和“选择数据文件”一样（有未导出的改动时先弹对话框）。
- **拖出窗口或按 Esc**：浏览器发 `dragleave`，`relatedTarget` 是 `null`，框变回来；在页面里从一个元素移到另一个元素时 `relatedTarget` 不是 `null`，不变。自动化工具发不出这个事件（CDP 的 `dragCancel` 不发 `dragleave`），这一项在真机上看过。
- **打开表以后**：只拦住浏览器（`preventDefault()`，`dropEffect = "none"`，鼠标显示“不能放”），不导入，没有提示，框不变。换文件走“换一个文件”，所以误拖进来的文件不会丢掉改动。
- **正在导入、正在选工作表**时又拖进来一个：照 v4.1.0，换成新文件。
- **对话框开着时**（`leaveDialog`）：`handlePageFileDrag()` 什么都不做，由 `handleDialogFileDrag()`（v4.0.0）拦住浏览器、在松手时写“先处理上面的对话框”；后面的框不变色。

### 绑定顺序不能换

`script.js` 先绑 `handleDialogFileDrag()`（`dragover`、`drop`），再绑 `handlePageFileDrag()` 的四个事件。同一个 `drop` 会依次交给 `window` 上的两个处理函数。打开对话框的那一次松手：`handlePageFileDrag()` 调 `importFileWhenAllowed()`，对话框这时才打开。如果它绑在前面，同一个 `drop` 接着交给 `handleDialogFileDrag()`，那里看到对话框已经开着，就把它当成第二个文件，马上写“先处理上面的对话框”。v4.1.0 的绑定就是这个顺序，这个毛病在 v4.1.0 已经有：框上的监听先于 `window` 上的执行。现在 `handleDialogFileDrag()` 在前，它收到这次 `drop` 时对话框还没打开，直接返回；对话框打开以后的下一次松手才写这句话。测试按 `script.js` 里的顺序调用两个函数，换回去就会失败。

## 做减法（v4.2.0）

v4.2.0 把 9 页砍成 4 页，去掉不帮用户发现、定位、处理问题的东西，并且把剩下的几步缩短：改类型点一下就生效，导出在顶栏的小窗里点一下就下载，数据表放宽、能只看有问题的行、能用键盘离开。检查规则和数据层没有变：没开筛选时，profile、统计、质量、体检、不计入分析和整理好的表同 v4.1.1 逐项相同，只有一处有意修正（合计行不计入以后，改类型再改回来，行也跟着回来）。仓库名和网址不变。设计口径是 `v4.2.0-spec.md`，这里写实际实现。

> v4.3.0 起，“不计入分析”和“按空值处理”换成“不用改”。这一节里写到它们的地方（六条路径的第 4、5 条、“又算进来的合计行”那一段、导出面板的那一句）是 v4.2.x 的样子，见“一套改法（v4.3.0）”。

### 去掉了什么

- 五页：字段配置、筛选、图表、自定义分析、导出；顶栏的“换一个文件”（留侧栏那个）；体检结果页的“导出体检报告”和“看图表”；数据表工具条的“导出整理好的表”；下载前的确认框。
- Chart.js 和它的许可证。外部库只剩 PapaParse 和 SheetJS，报告里不再有图片。
- 图表下的两句结论、日期趋势、标准差、“导出筛选后的行”。
- 字段类型的草稿，和所有“有未应用的修改”的拒绝。

剩下 4 个模块，导航、页面从上到下、打印的先后都是：体检结果、数据质量、数据表、统计（`MODULE_IDS`，`script.js`）。内部 id 不改（`overviewSection`、`qualitySection`、`dataSection`、`statisticsSection`）。

### 旧名字对照

前面带版本号的小节照旧写当时的名字；读的时候这样换：

| 小节里写的 | v4.2.0 起 |
| --- | --- |
| `getAnalysisRows()`、“筛选后的行”、“当前分析的行” | `getIncludedRows()`，计入分析的行 |
| `refreshFilteredAnalysis()` | `refreshAnalysis()`；没有筛选，只由不计入分析和改数据调用 |
| `stageFieldTypeChange()` + `applyFieldConfiguration()`，“应用字段配置” | `changeFieldType(field, typeKey)`，点一下就生效 |
| “恢复自动识别” | 侧栏“改过类型 N 列 · 全部恢复”，`restoreAutomaticFieldTypes()` |
| “有未应用的字段草稿时拒绝” | 没有了 |
| `renderSchema()`、字段配置页的个数和示例 | 类型菜单里的“N 格认不出”，其余在报告的“字段类型结果” |
| `renderNumericStats()`、`renderCategoryStats()` | `renderStatistics()`，一列一张卡片 |
| `renderCharts()`、`state.charts`、`drawStaleCharts()` | 没有了；统计卡片的“标过期再画”是 `state.statisticsStale`、`drawStaleStatistics()` |
| `state.restoredTotalRows` | 没有了；`userExcluded` 一直记着用户的选择 |
| 导出页、`openExportConfirm()` | 顶栏的面板，`openExportPanel()` |
| 数值 / 分类 / ID / 忽略 | 界面和报告写数字 / 文字 / 编号 / 不检查；代码里的键仍是 `numeric` / `category` / `id` / `ignore` |

### 三层数据和六条刷新路径

`state.baseRows` → `state.rows` → `getIncludedRows()`。六条路径还在，顺序不变，只少了筛选那几步：

| 路径 | 入口 |
| --- | --- |
| 1 导入 | `commitTabularData()` |
| 2 不计入分析和改数据共用的那一段 | `refreshAnalysis()` |
| 3 重建（改类型） | `rebuildAnalysisFromProfiles()` |
| 4 按空值处理 / 撤销 | `updatePlaceholderConfirmations()` → 路径 3 |
| 5 不计入分析 / 撤销 | `setRowExclusion()` → `refreshAfterExclusion()` → 路径 2 |
| 6 改数据、撤销、重做、重新体检 | `recheckEditedTable()` → 路径 2 |

`refreshAnalysis()` 只做：清掉导出的状态、算 `numericStats` 和 `categoryStats`、`renderCheckup()`、`renderAnalysisScope()`、`refreshStatistics()`、`updateExportButtons()`。

### 改类型

- **唯一入口** `changeFieldType(field, typeKey, { place, focus })`：正在编辑的格先收尾；攒着改时先重新体检，体检完从头判断再接着改；打开着的批量面板关掉；去掉的列、不认识的类型拒绝；选的就是现在的类型时什么都不做。然后 `applyFieldTypeChange()` 更新 profile 和 `state.manualFieldTypes`（契约 17），走重建。
- **三个入口、同一个菜单** `#fieldTypeMenu`：侧栏每列前面的小方块、统计卡片标题前的小方块、数据表列名菜单的第一项“按什么读”。700 px 以下从底部升起，其余部分 `inert`。每项写这样读会怎样、有几格认不出（`countQualityConversionFailures()`）。攒着改还没体检时不写格数，体检以后再写。
- 菜单开着时表变了或换了语言，`refreshFieldTypeMenu()` 重画它，焦点留在原来那一项；这一列去掉了就关掉。它在 `renderSidebar()` 和 `renderStatistics()` 的末尾调用，攒着改的等待分支里也调用。
- **改完说一句**，在哪里点的就写在哪里，带“改回……”。`state.fieldTypeNotice` 只存 code 和参数。
- **不进撤销**：撤销、改动清单、“改动 N 处”、离开提醒只管表里的内容。
- 超过 2 万行（`FIELD_TYPE_PAUSE_ROWS`）时先写“正在……”，让出一帧再算，回来先核对是不是同一次操作、同一份表；2 万行以内同步做完。
- “全部恢复”只管没去掉的列（`listManualFieldTypes()`）：写的列数就是改的列数。去掉的列留着它的手动类型，恢复这一列以后照旧。

### 还算在数里的合计行：只有一份名单

`listCountedTotalRows()`（`app/refresh.js`）返回 `[{ index, label, suspected }]`：疑似合计行（`state.suspectedTotals`），加上写着合计或小计、但和上面的行对不上的行（`listUnmatchedTotalRows()`），去掉不计入分析的和删掉的，按行的先后。**凡是要说“这些数里还算着合计行”的地方都读它，不另写判断**：

| 地方 | 怎么用 |
| --- | --- |
| 统计页数字卡片 | `readNumberColumn()`：这一列在那些行有数时写“算进了第 44 行“合计”，去掉后是……”，去掉后的数重新求和，不用减法 |
| 统计页上方那一条 | `countAnalysisContains()`，按钮去体检结果：有疑似合计的卡片就去卡片，只有对不上的就去“其他发现”那一条 |
| 体检结果“其他发现” | `buildCheckupOtherData()` 的“写着合计但对不上”用 `listUnmatchedTotalRows()` |
| 报告“数字列统计”下面一句 | `buildReportTotalsCounted()` |

**原来设成不计入、现在又算进来的合计行**（`listTotalsCountedAgain()`）：用户把合计行设成不计入，后来在表里删一行别的，合计就和上面的行对不上，不再像合计行，按契约 25 它重新算进来。v4.2.0 不改这条规则，只把它说出来：数据表上面说一句（`state.dataEditNotice.countedTotals`，只在这次改动让它算回来时说，攒着改的在体检完时说），导出面板里整理好的表下面说一句（只要文件里还有这样的行）。不想算它，就删掉那一行。

它和上面的名单有一处口径不同：`listTotalsCountedAgain()` 按“格里写着合计”找（`state.totalLabelRows`）；同一种写法的行大多对不上、整组都不当合计（契约 21）时，名单里没有它们，但用户确实点过不计入，所以这一句照说。

### 统计页

- 一列一张卡片，先数字、日期、文字、编号，同类按表里的先后；去掉的列和不检查的列不出现。读数在 `stats.js`，拼 HTML 在 `app/statistics-page.js`。
- **数字**：大字是合计；百分比列没有合计，大字换成平均；数太大算不出就说算不出。平均、中位数、最小、最大。分布在上下界以内分 10 段（不超过 10 个不同的值时每个值一根），界外的另放一根柱，写偏大、偏小几格。
- **日期**：起止、相差几天、最多的那一期和行数。31 天以内按天，36 个月以内按月，再长按年；没有数据的一期也占一格；按年也超过 36 根就不画柱。
- **文字**：前 5 种，点了在原处展开到 10 种。**编号**：不同的编号几个、重复的前 5 个。
- **列多**：一次算和画 30 张，“再显示 30 列”；超过 20 列时上方有“看哪种列”，侧栏有“找一列”。点侧栏的列名：在统计页滚到那张卡片（没画出来就先画到它），在别的页打开数据表并滚到那一列。
- **只在看得见时画**：`refreshStatistics()` 每次刷新清掉 `state.statisticsReads`；统计页没开着时只记 `state.statisticsStale`，切到统计页（`showModule()`）和 `beforeprint` 时 `drawStaleStatistics()` 补画。
- 柱子是 HTML 和 CSS，对读屏隐藏，数字都有文字；打印时用 `print-color-adjust: exact`。

### 导出面板

顶栏最右边的“导出”，只在打开了表以后出现。面板宽 392 px，贴在按钮下面；700 px 以下从底部升起，其余部分 `inert`。三项：整理好的表（Excel / CSV）、改动清单、体检报告，各有大小、文件名、“下载”和自己的一行状态。

- 点“下载”直接生成，面板不关。双击只下载一份：三个按钮忽略 `event.detail > 1` 的那一下（键盘的 `detail` 是 0，照常）。
- 打开面板时攒着改的先自动重新体检。面板里的数经 `updateExportButtons()` 写，改动、撤销、不计入分析、切换语言、等待自动结束都会经过它；`countCleanedRows()` 的缓存认表的版本和列，去掉、恢复一列会重数。
- 原文件是 Excel 时，整理好的表下面写“只有数据，Excel 里原来的颜色、公式和列宽不会带过来”；CSV 不写。
- 生成 Excel 让出的那一帧里表变了：不下载，写“表刚刚改过，这次没有下载……”；换了文件就不写。
- 体检报告的门禁只剩“分析完成”（契约 12）。质量页的“导出这一类”（v4.4.0 起是跳转条的“导出这些行”）、改动列表的“导出改动清单”、离开提醒里的“先导出整理好的表”还在原处。

### 数据表

- **宽**：用满侧栏右边。右边是“怎么操作”（204 px，和表格隔 14 px），窗口 1280 px 以上默认展开，以下是工具条里的按钮，手机从底部升起；用户自己开合以后以用户的为准，到换文件为止。表头和每行 42 px，说明每条 84 px，表格框高 42 + 84 × k（`pickDataTableHeight()`，k ≥ 3），两边底边对齐。
- **Tab**：往右，行尾接下一行第一格，页尾翻到下一页；Shift+Tab 反过来；编辑时也一样。整张表最后一格按 Tab、第一格按 Shift+Tab 时不拦，焦点离开表格。有跳转条时 Enter 仍去下一处。
- **键盘离开表格**：整张表只占一个停靠点（行号、列名、格的 `tabIndex` 是 −1，表格框是 0）。选中的格按 Esc，焦点到表格框，再按 Tab 就离开；在表格框按 Enter 回到上次那一格。第一列按 ← 到行号，Alt+↓ 打开这一列的菜单。
- “跳到第 N 行”在表格下面，和页码一排。

### 只看有问题的行

- **哪些行**：`listProblemDataRows()` = `state.checkupSummary` 9 类（v4.6.0 前是 8 类）的并集，和体检结果的“N 行需要处理”同一个数，不另写判断。按类别上色；一格有几类时按卡片的先后取第一类。
- **一处管看得见的行**：`state.dataView = { rows, positions }` 或 `null`（全部）；`listDataViewRows()`、`dataViewPageOf(index)`、`stepDataViewRow(index, 步数)`。格上的 `data-row` 仍是 `state.rows` 的下标。`ROW_TABLE_PAGE_SIZE` 只在两个函数里出现，由护栏查。
- **只进不出**：改好的行留在原处、写“已改好”，每次重新检查后新出现的有问题的行加进来，“收起改好的”才收。换文件、换工作表关掉。
- **没显示的行**：粘贴要改到它们时整次不贴；批量面板照旧管整张表，多写一句；跳到某行、撤销、重做、改动列表、跳转条的目标没显示时，关掉开关、到那一格、说一句。撤销或重做的一步里，第一格看得见、还有别的行没显示时，开关不关，写“这一步还改到了 N 行没显示的。”（`moveDataStep()`）。
- 攒着改时打开开关先重新体检；开着时攒着改，名单等体检完再更新。

### 打印

发布前走清单时看印出来的 PDF 查出来的，只动打印样式和两处 HTML：

- 数据表（v4.4.0 前还有质量页“查看问题行”的表），打印时字小一点（12 px）、格子能折行、不限宽，右边的列才印得到；A4 竖着印约 12 列，看内容长短，再多的列可能被裁掉。
- 列名旁的 `▾` 是 `::after` 画的，不是按钮，打印时单独去掉。
- 按钮不印，它前面的“·”也不能印：文字卡片的“看前 10 种”、一起改之后那句话里的“撤销”，连同“·”包在 `.screen-only` 里。以后在句子后面用“·”接按钮，都这样包。

### 动到的契约

2、4、6、11、12、14、17、20、21、24、25、28、29、30，见“改数据（v4.0.0）”的契约对照表。

## 代码分层（v4.2.1）

`app.js`（6,734 行）拆成 `app/` 下 12 个文件，只挪位置：按原来的段接回去，和 v4.2.0 的 `app.js` 逐行相同；不同的只有说明和空行：`app.js` 的第一行说明换成了各文件自己的第一行，除 `app/state.js` 外说明后面多一个空行，各文件末尾的空行去掉了。以前的章节里写 `app.js` 的地方，指的就是这 12 个文件。

脚本分六层，后面的可以用前面的，前面的不该用后面的：

| 层 | 文件 |
| --- | --- |
| 规则 | `parsing.js`、`header.js`（v4.5.0）、`checks.js`（v4.6.0）、`profiling.js`、`stats.js`、`quality.js`、`rules.js` |
| 文字 | `format.js` |
| 数据 | `app/state.js`、`edits.js`、`kept.js`（v4.3.0）、`app/refresh.js` |
| 导入导出 | `importer.js`、`report.js` |
| 页面 | `app/` 的其余 14 个（v4.8.0 加了 `app/data-range.js`，v4.9.0 加了 `app/data-heads.js`、`app/data-find.js`） |
| 启动 | `script.js` |

- 分层和加载顺序是两回事：函数在调用时才找，加载顺序仍是上面“应用脚本”表。加载时执行的代码不能用到后面文件里的名字。
- 现在还有 93 处反着用（一个文件用到后面某层的一个名字算一处；v4.2.1 时 116 处，v4.3.0 时 109 处，v4.4.0 时 101 处），其中 34 处是数据层用到页面的名字。清单在 `tests/structure.test.cjs` 的 `UPWARD_USES`，由测试固定：新加一处会失败，去掉一处要同时从清单里删，所以只会变少。分层表在 `tests/layer-guard.cjs`。
- 碰到这条测试失败：把代码放到合适的文件，或者把要用的值当参数传进去；不要往清单里加。
- 新加应用脚本时，也要把它放进分层表。
- 规则层里还有 58 个函数自己读 `state`（v4.4.1 起由 `STATE_READERS` 固定，那时 59 个，同样只许减）：新的规则要什么值，当参数传进去。

## 一套改法（v4.3.0）

规矩一句话：**数据表里看到什么，导出的就是什么。** 用户对一处问题只有两种动作：

- **改表**：清空、改值、删行。看得到、能撤销、进改动清单。
- **不用改**：表不动，只是不再提醒。

以前还有两种看不见的动作：“按空值处理”（表里还是 N/A，统计当空的）和“不计入分析”（表里有，统计和导出都没有）。两种都去掉了。设计口径是 `v4.3.0-spec.md`，这里写实际实现。

### 旧名字对照

前面带版本号的小节照旧写当时的名字；读的时候这样换：

| 小节里写的 | v4.3.0 起 |
| --- | --- |
| 按空值处理、确认、`updatePlaceholderConfirmations()`、`state.placeholderConfirmations`、`confirmedKeys` | 没有了。一起改成空，或者点“不用改” |
| `isMissingOrConfirmed()`、`analysisValue()` | `isMissing()`、`normalizeValue()` |
| 不计入分析、`setRowExclusion()`、`refreshAfterExclusion()` | 不用改，`keepPlaces()`、`remindPlaces()`、`refreshAfterKeeping()` |
| `state.excludedRows`、`state.userExcluded` | 合计行是 `state.keptTotals`，从记录现算；重复行没有对应的东西，留着也照算 |
| `listTotalsCountedAgain()`、“又算进来”的几句 | 没有了。留着的合计行不再看数字对不对得上 |
| 撤销（提示条和“已处理”上的） | 重新提醒 |

### 记什么，什么时候算数

代码在 `kept.js`（数据层，`edits.js` 后面加载）。`state.keptPlaces` 是“哪一类 → 哪一列（整行是 `null`）→ 哪一行（`state.rows` 的下标）→ 当时的内容”，按类、按列分开的表，不是每处一个对象，因为一张卡片可能有几十万处。

| 类 | 一处是 | 当时的内容（`readKeptContent()`） |
| --- | --- | --- |
| 认不出的数字或日期、像是空值的写法、日期写法混用、同一个值写法不一样 | 行和列 | 这一格的原文，空格也算 |
| 公式错误 | 行和列 | 错误文字 |
| 整行重复 | 行 | 整行的精确键（契约 7） |
| 疑似合计 | 行 | 这一行的合计字样（`totalRowLabel()`），不看数字 |
| 读取时有疑问 | 行 | 不比内容：改过的行本来就不再报 |

- **内容对得上才算数。** 对不上时记录留着、不起作用，撤销改回来又起作用。同一格留过两种内容时两种都记着（一个 `Set`）。
- **按类分开。** 同一格在“像是空值的写法”里留过，不影响它在别的类里报。
- **整行重复按整组。** 点一组里任何一行等于整组都点；一组里计入的行全都记过才安静，多出来一行新的相同行，整组重新提醒。
- **查它的地方只有一处**：`buildCheckupSummary()`。`createKeptReader()` 把“这一处留着没有”当参数传进去（规则层不反过来用数据层），顺手记下没报的地方 `state.keptFound`，“已处理”、报告和只看有问题的行都读它。
- **不进撤销、不进改动清单、不算有未导出的改动。** 换文件、换工作表清空。

### 点了以后

- `keepPlaces(kind, places)`：卡片上是这张卡片现在的全部，跳转条上是现在这一处（重复是整组）。只有卡片（v4.6.0 起 9 类）有，“其他发现”没有。攒着改时先重新体检，这一下不执行。返回记下的每一处和它当时的内容。
- `remindPlaces(kind, places)`：“已处理”里的“重新提醒”收回这一类的全部；提示条和跳转条下面的“重新提醒”只收回**点的那一下记下的那几处和当时的内容**，不看现在是什么内容。同一格另外留过别的内容，那一条不动。那几处现在一处都不起作用时也照样收回，提示条说“……已经改过，改回原来的内容时会重新提醒”。
- **第 5 条刷新路径** `refreshAfterKeeping(kind)`（`app/refresh.js`）：合计行会改变计入哪些行，按“现算留着的合计行 → 计入的行 → 质量层 → 体检 → 路径 2 → 重画数据表、重算跳转条的类别（v4.4.0 前是重画质量页）”走；其余类不改任何数，只重算体检，再重画卡片、跳转条、数据表和侧栏。
- 提示条只说最后一件事：点了新的“不用改”或“重新提醒”，更早那句“改成按数字读了”就不再回来（`dropCheckupTypeNotice()`）；没有做别的之前，切语言和重画都不丢它。

### 留着的合计行

点了“不用改”的合计行：**数据表里有，导出的表里也有；统计、体检、质量检查不算它。** `refreshKeptTotals()` 从记录现算 `state.keptTotals`，它和删掉的行一起是 `getExcludedIndexSet()`，后面全走原来的计入的行和质量层，所以它的空值和偏大也不再出现在“其他发现”里。

- 数据表的行号旁写“不进统计”，不变灰，因为它会导出。
- 统计卡片写“没算第 44 行“合计”，它写的也是 123,440”，“一样”按页面上显示的数比。范围写“41 行（另有 1 行合计不算进来）”。
- 写着合计但对不上的行没有卡片，也就没有“不用改”；要去掉就删行。

### 一起改不碰什么

`createKeptCheck(kind)` 给出“这一格（或这一行）留着没有”，当参数传进 `buildBatchPanel()` 和 `buildRuleStepInput()`，面板的处数、预览和实际改的都去掉它们：

- 留着的合计行：整行不删，里面任何一格也不改，不管从哪张卡片打开。
- 在别的卡片留过的格：这一类的卡片不报它时不碰，也报它时就改。
- 整行重复：先从每一组里去掉留着的行，剩下的留第一行、删其余的。所以留着的合计行不会让另一行一样的合计变成“多出来的”，只剩一行就不删。

查找替换、统一写法、填充、粘贴和手动改不受影响，那是用户点名要改的。

### 按数字读

一列里 `--` 太多会按文字读，统计里就没有合计。点了“像是空值的写法”的“不用改”以后，如果这一列是自动判断成文字的、用户没有改过类型、把留着的常见写法当成空的再判断一次会变成数字或日期（`findKeptTextFields()`、`readFieldWithBlanks()`），提示条多一句和一个“按数字读”（或“按日期读”）。它走改类型的同一段代码，一样能“改回”；几列一次改完，只重建一次。

### 导出的几处

- **公式错误**：`state.rows` 里仍是空的，检查和统计照旧；数据表里写它的错误文字（`getDataCellText()`，灰色，删掉的行里也写），和整理好的表一样。改过的格就是用户写的内容。
- **CSV 的 `'`**：以 `= + - @` 开头、又读不成数的格前面加 `'`；整格正好是 `-` 或 `--` 不加。选 CSV、真的有格会加时，面板写有几格。
- **Excel 里以 0 开头的数**：读成数字的列里，要写出去的行只要有一格是以 0 开头的数（`02139`、`001`、`05.5`、`-05`、`０２１３９`；`0`、`0.5`、`0%` 不算，读不成数字的不算），**整列**都写成文本，内容和数据表里一样，排序和查找时还是同一种。只影响 xlsx；CSV、类型、统计和体检不变，别的列照旧写数字格。选 Excel、真有这种列时，面板写是哪一列。面板那句和写文件用同一个 `listLeadingZeroFields()`。
- 这两句都写在 `#cleanedExportQuotes`（`renderCleanedExportNote()`），打开面板或换格式时才数，按表的版本记住，不在每次刷新时扫全表。

### 刷新路径现在是五条

| 编号 | 入口 |
| --- | --- |
| 1 导入 | `commitTabularData()` |
| 2 合计行留着和改数据共用的那一段 | `refreshAnalysis()` |
| 3 重建（改类型） | `rebuildAnalysisFromProfiles()` |
| 4 | v4.3.0 去掉，编号不再用 |
| 5 不用改、重新提醒 | `refreshAfterKeeping()`，合计行接路径 2 |
| 6 改数据、撤销、重做、重新体检 | `recheckEditedTable()` → 路径 2 |

### 有意这样、已知的

- “无”“-”“/”这类“也可能是有效值”的写法只在“其他发现”里，没有一起改空的入口（可以用查找替换）。v4.4.0 起有了：那一条上的“一起改…”，见“合并体检页（v4.4.0）”。
- 两行都写合计、都对不上时，同一字样对得上的不到一半，整组不算（契约 21），“写着合计，但对不上”一条也不报。

### 动到的契约

2、5、6、11、12、13、17、19、21、25、26、28、29、30，见“改数据（v4.0.0）”的契约对照表。

## 合并体检页（v4.4.0）

v4.3.0 有两页说同一件事：“体检结果”说哪些行要处理，“数据质量”把同样的检查按列再列一遍。v4.4.0 合成一页，叫**数据体检**（英文 Checkup，不变）。检查规则、所有的数、整理好的表、改动清单和刷新路径的先后都没有变；报告只有一句话改了说法（见下面“合计行的说明”）。设计口径是 `v4.4.0-spec.md`，这里写实际实现。

剩下 3 个模块，导航、页面从上到下、打印的先后都是：数据体检、数据表、统计（`MODULE_IDS`，`script.js`）。内部 id 不改（`overviewSection`、`dataSection`、`statisticsSection`）。

数据体检从上到下：大数字和比例条 → 需要处理（卡片）→ 其他发现 → 已处理。没有要处理的时候：大数字的位置 → 查过的项目 → 其他发现 → 已处理。

### 旧名字对照

前面带版本号的小节照旧写当时的名字；读的时候这样换：

| 小节里写的 | v4.4.0 起 |
| --- | --- |
| 体检结果（页名） | 数据体检。“体检报告”“重新体检”不变 |
| 数据质量（页名）、质量页、`#qualitySection` | 没有了。结果在数据体检、跳转条和报告里看 |
| `app/quality-page.js` | 没有了。`app/findings.js` 是新的，不是它改名；还有用的几个函数挪到了用它们的文件 |
| `renderQuality()`、`render…Details()` | 没有了。原来的位置只剩 `refreshProblemCategories()` |
| 查看区、“查看”按钮、`state.problemView`、`openProblemView()` | 没有了。从卡片或“其他发现”打开跳转条，在下拉框里选类别 |
| “导出这一类”、`exportProblemRows()` | 跳转条的“导出这些行”，`exportDataJumpRows()` |
| 六个计数（pill） | 页面上没有了。报告的质量摘要里有空值总数、重复行、编号重复、像是空值的写法；认不出的和偏大或偏小的不在摘要里，在报告的“字段类型结果”和“偏大或偏小的值”两张表里（以前就这样） |

页面上因此少看到的：六个总数；没有问题的列；空值的前三个行号；“按元读取了几个值”（侧栏和统计卡片还标单位，报告有原句）；“大多重复的编号列”那句（报告有）；整行都空又缺列的行（载入说明里有总数）。

### 其他发现

代码在 `app/findings.js`（页面层，在 `app/checkup.js` 后面加载）：怎么画、展开、点了去哪里。发现本身仍由 `buildCheckupOtherData()`（`app/checkup.js`）在体检时算，种类、先后、数都没有变。每条一行，右边写能做什么：

| 种类 | 右边 | 点了 |
| --- | --- | --- |
| 编号重复 | 展开 | 原地展开成列表 |
| 空值（两列以上） | 展开 | 原地展开成横条 |
| 空值（只有一列） | 去处理 | 去数据表；只有一列，没有可以比的 |
| 偏大或偏小的值 | 展开 | 原地展开成范围图 |
| 像是空值的写法，“无 / -”这一类 | 去核对、一起改… 两个按钮 | 见“‘无 / -’的一起改” |
| 整列为空 | 去处理 | 去数据表，标出那几列 |
| 整列只有一个值、像是数字的文本列、几种单位、写着合计但对不上 | 去核对 | 去数据表 |

**跟着卡片来的不展开**（`isFindingOnCard()`）：空值全在疑似合计行上（`totalLines`），偏大或偏小全在疑似合计行上（`totalRows`），编号重复就是整行重复的那几行（`duplicateRows`）。处理好上面那张卡片，它就没有了，展开只会看到一排一样的条。这三种右边写“去看”，说明末尾写“处理好就没有了”。判断用体检时现成的三个字段，不另算。

**展开的内容**（`buildFindingBodyHtml()`）：先列 8 行（`FINDING_LINE_LIMIT`），其余点“再看另外 N 列：……”全列出来。

- **空值**：一列一行，横条的长度是空值占比，满格 100%。空得多的在前，一样多按列的先后。
- **偏大或偏小**：一列一行。灰底从最小值到最大值，蓝色一段是一般的范围（IQR 上下界，超出最小、最大的部分截掉，最窄 6 px），每个偏大偏小的值一个橙点；下面写最小、一般的范围、最大，数字按这一列的读法显示。位置由 `readOutlierRange()`（`quality.js`）算：按 0.1% 去重，最多画 200 个点；折半再相减，极大的数不会溢出。最小等于最大、上下界相等时不出 NaN。
- **编号重复**：一个值一行，行号是按钮，最多 6 个，点了去数据表那一行；后面写“整行都一样”“其中 N 行整行一样”或“别的列不一样”。只有一组相同、而且全部的行都在这一组里时才写“整行都一样”。底部有“逐个去看”。重复值只存前 10 个，再多写“还有 N 个”。整组都留着的重复行不在里面（`listReportedIdRows()`）。
- 每列的“去处理”“去核对”打开跳转条，等于从这条发现进去再在下拉框里选这一列。
- 图对读屏隐藏，旁边的字说得完整；按钮带列名（`去处理：「品类」`）和 `aria-expanded`，展开和收起以后焦点留在按钮上。

**展开记在 `state.openFindings`**：`Map`，键是 `findingKeyOf()`（种类加编号列，因为每次体检都会换掉发现对象），值是 `"some"`（前 8 行）或 `"all"`。可以同时开几条，默认都收着。改数据、改类型、不用改、切换语言以后还开着；一条发现没有了又回来，也还是原来的样子。换文件、换工作表、重新导入时由 `resetAnalysisState()` 清空。没展开时不算图要的数。

### “无 / -”的一起改

“无”“-”“/”这类写法也可能是真的内容（契约 17 的第二档），所以没有卡片，只在“其他发现”里。它的“一起改…”打开现成的“像是空值的写法”面板，只多一个参数：`openDataBatch("placeholder", { …, tier: "maybe" })` → `buildBatchPanel(kind, field, isKept, tier)`，面板**只列这一档**，每列每种写法一行，都不勾。N/A 那一档默认是勾着的，不能混进来。从“像是空值的写法”卡片打开的面板照旧两档都列。规则、一步、撤销和改动清单都是原来的，没有新的规则种类。取消和 Esc 回到这一条的按钮。

- 数字列和日期列里的这类格也算“认不出”，两处都有时说明末尾写“上面‘认不出’里也有”，数按体检里“认不出”那一类的格数。
- 这些格都在“认不出”卡片上留着了（点过“不用改”），面板里就一行也没有。这时不给两个按钮，和别的发现一样整行去数据表：`hasMaybeBatch()` 直接问面板有没有行，体检时算一次，记在 `state.maybeBatch`。
- 每一种“一起改”面板，一个都没勾时底下写“先勾上要改的。”。

### 合计行的说明

- 疑似合计卡片写清为什么算重：`数量、金额等于第 3–43 行之和（41 行），统计会重复算它`；有几行时拿剩下的第一行作例子。
- 只等于上面一行的合计可能不是合计行（`isSingleRowTotal()`，`quality.js`，卡片和报告共用）：卡片上写“先核对一下”，报告里那句原来叫人“先点‘查看’确认”，页面上没有“查看”了，换了说法。

### 跳转条

- 只从卡片和“其他发现”打开。下拉框最前面是“这张卡片的全部”或“这条发现的全部”，后面是 `state.problemCategories`。
- **`state.problemCategories` 的先后**：由 `refreshProblemCategories()` 在原来画质量页的位置算，跳转条在它后面重画。改一格让某一类多出一列，下拉框里马上就有。导入时跳转条是关着的，只算一次；切换语言时也重算，因为里面有按语言写的字。
- **导出这些行**：缺身份证号的人、缺考的学生，自己填不了，要把名单发给别人去问。按什么取行、说明怎么写、文件名，见“问题行 CSV”。说的是整列的发现，和一处都没有了的时候，没有这个按钮。
- “回到数据体检”回到那张卡片或那一条发现，亮一秒；展开着的还展开。

### 手机和打印

- 640 px 以下：跳转条的按钮 44 px 高，三个一排、等宽，看到的先后是上一处、下一处、不用改，然后是去掉这一列或删除这一行、回到数据体检、导出这些行、×。先后是样式排的，键盘和读屏仍先到“不用改”（它在页面结构里最靠前，电脑上也是这样）。“其他发现”的按钮也是 44 px，展开后图在字下面通栏。
- 打印：屏幕上展开了什么就印什么；按钮和“展开 / 收起 / 去处理”这些字不印，发现的标题、说明和编号重复的行号印。`#overviewSection` 可以跨页，只有大数字、每张卡片、每条发现、每一行图各自不拆开，小标题跟着下面的内容，所以第一页就有内容。载入说明不印，最上面印一行文件名和行数列数（`#printFileLine`，`.print-only`）。比例条、横条、范围图、点、卡片图标印颜色。

### 有意这样、已知的

- “其他发现”没有“不用改”：它们本来就不算需要处理。
- “读取时有疑问”里没有导入的行不在表里，跳转条走不到、导不出。
- 范围图最多 200 个点，点密的地方看不出有几个；个数写在旁边。

### 动到的契约

5、6、12、14、19、24、28、29，见“改数据（v4.0.0）”的契约对照表。

## 一个算、一个画（v4.4.1）

页面、所有的数、导出和报告都没有变，只改了代码的摆法。以前五条刷新路径各写一遍“重算什么、重画什么”，加一样东西要照顾五处，漏一处就是旧数。

### 旧名字对照

| 以前 | 现在 |
| --- | --- |
| `refreshAnalysis()` | 并进 `computeAnalysis()` 和 `drawAnalysis()` |
| `rebuildQualityFromProfiles()` | `computeAnalysis("types")` 的前半；其中编号重复、像是空值、像数字的文本列、疑似合计是 `refreshQualityResults()` |
| `refreshStatistics()` | 清读数在 `computeAnalysis()` 里，画是 `redrawStatistics()` |
| `commitTabularData()` 里自己算检查结果的那一段 | `computeAnalysis("table")` |

### 算：`computeAnalysis(start)`

| 起点 | 算什么（下面的都包含在上面的里） |
| --- | --- |
| `"table"` | 盖章 `exclusionSourceRows`、空值总数、整行的扫描 `refreshRowScans()` |
| `"types"` | `refreshQualityResults()`、`refreshFormatConsistency()`、整份表的统计 |
| `"counted"` | 留着的合计行、计入的行、质量层、计入的行的统计、清掉统计页的读数、跳转条的类别 |
| `"kept"` | 体检、只看有问题的行的名单、跳转条的处 |

- 先后是契约：后一步读前一步算出来的。字段的 profile 由调用的一方先做好。
- 不画；只写 `createResultState()` 里的字段，外加 `dataView` 和 `dataJump`。
- 前三种一开始就清 `analysisCompletedAt`，算完才设回：算到一半出错，报告导不出去。

### 画：`drawAnalysis({ numbers })`

- 一份名单画整页，切换语言也用它。页面加一块，只加在这里。
- **先后是契约**：页面会滚动，菜单和面板按已经画好的部分定位置，测试只看数看不出来。改先后要在浏览器里看，窄的和矮的窗口、列菜单开着的时候都要看。
- 一起改的面板：还有效的（切换语言）在画表之前画；改过数据以后过期的，由画表时收起（`getOpenDataBatch()`）；点“改”的由 `applyDataBatch()` 收起，导入的由 `commitTabularData()` 收起。
- `numbers: false`：没有数变，统计页和导出面板不动。

### 有意留下的不同

- 不是合计行的类点“不用改”：不重算统计，不清“已下载”的提示，不改分析完成的时间。
- 切换语言只画不算。
- 攒着改时只画数据表那一块（`finishTableStep()`）。

### 动到的契约

5、6、11，见“改数据（v4.0.0）”的契约对照表。

## 选表头（v4.5.0）

表头读不出来的表以前只有一句报错，要用户回去改文件。现在在页面上选哪几行是表头，选完就能用；读进来以后觉得不对，也能随时改。

### 有四个入口

| 入口 | `from` | 什么时候 | 另一个按钮 |
| --- | --- | --- | --- |
| 打不开的文件 | `"file"` | 缺列名、列名重复、列名不是文字、某一行比表头多出几格，自动检测也没成 | “换一个文件”；多工作表时是“选别的工作表” |
| 换到一张打不开的工作表 | `"switch"` | 同上 | “取消”，原来的分析不动 |
| 侧栏“表头：第 2 行 改” | `"sidebar"` | 分析打开着就有 | “取消” |
| 数据体检最上面的提醒 | `"hint"` | 列名像是数据，或者第一行数据像是列名 | “取消” |

提醒旁边还有“没问题”：这份文件不再问，重新打开时再看。

### 代码在哪

| 做什么 | 在哪 |
| --- | --- |
| 建议哪几行、列名怎么合、表尾哪几行是说明、第 1 行像不像数据、编码猜测 | `header.js`，只算，不读 `state` |
| 整份文件读成一行一行 `readHeaderFile()`，某种选法读出什么 `planHeaderRows()`，按选法读成表 `readTableWithHeaderRows()`，再导入 `importWithHeaderRows()` | `importer.js` |
| 面板、侧栏那一行、提醒条 | `app/header-picker.js` |
| 句子 | 面板和提醒的在 `app/header-picker.js`，载入说明和报告的在 `format.js` 的 `formatChosenHeaderNote()` |

### 一份文件从打不开到打开

1. `parseDataFile()` 照旧读。第一行表头不合格时先自动检测（“表头行检测（v2.2.0）”），能跳过标题行就直接打开，不出面板。
2. 还是不行：CSV 经 `readCsvHeaderProblemFile()`、Excel 经 `buildExcelHeaderProblem()` 得到 `{ reason, file }`。选了表头也没用的错误（引号没闭合、超过上限）在这里照旧报错。
3. `showError(…, problem)` 清空状态，然后 `openHeaderPicker()`，`suggestHeaderRows()` 先选好几行。
4. 用户点一行是从哪行开始，点“1 行”到“4 行”或“没有表头”是占几行。每点一次只重画，不重新读文件（`Papa.parse` 0 次）。下面的预览和真的读出来用同一个 `planHeaderRows()`。
5. 点主按钮，`importWithHeaderRows()` 先读后换：读不成就在按钮下面说一句，面板和原来的分析都还在；读成了才 `beginImport()`，走 `commitTabularData()`，和新上传一份一样。
6. 载入说明和报告写“表头是你选的第 2–4 行……”，这份文件不再提醒表头。

CSV 是把合好的列名写成一行，接上从第一行数据开始的原文，用原来的分隔符和换行再读一次；Excel 是把列名放在数据行上面，交给原来的 `buildExcelTabularData()`。所以日期、公式错误、百分比、读取时的疑问和行号都是原来的规则。

### 几个字段什么时候有、什么时候清

| 字段 | 什么时候有 | 什么时候清 |
| --- | --- | --- |
| `state.keptSource` | 每次导入，提交前写：CSV 是 `{ bytes, encoding, broken, meta }`，示例数据是 `{ text, meta }`，Excel 是 `{ bytes, sheetName }`（和 `keptExcel` 是同一份字节；网页存成的多一个 `disguise`，`bytes` 是读好的表，v4.7.0） | `resetAnalysisState()`：换文件、换工作表、导入失败。代价是内存里多留一份原文件 |
| `state.pendingHeader` | 面板打开着：文件的全部行、从哪打开、原因、现在选的 | `closeHeaderPicker()`（取消、选的和现在一样）和 `resetAnalysisState()`（用了选的、又开了别的文件）。文件的行跟着放掉 |
| `state.headerRows` | 每次提交：`{ first, count }`，都是文件行号；格里有换行时多一个 `last`；没有表头时 `count` 是 0，`first` 是第一行数据 | 跟着整组清空 |
| `state.headerHint` | 提交时算一次（`buildHeaderHint()`）。自己选过表头的不算 | 点“没问题”，或跟着整组清空。改数据、改类型不重算 |

### 几条规则

- **几行合成一个列名**：从上到下用空格连起来，连着两行一样的只写一次；合并的格铺到它盖住的每一列。CSV 没有合并格，空着而下面有名字的，用左边那一格的。重名的加“ (2)”，有数据没名字的叫“列 3”，没名字也没数据的列不要；合并格只是盖过、自己没写字也没数据的列也不要。
- **格里的空格原样留着**，只有换行变成一个空格。
- **标准宽度**：CSV 的某一行短不短，和所选几行表头里最宽一行的格数比；没有表头时，和数据行里出现最多的格数比（一样多取大的）。比它短的才算读取时有疑问，“表头有 K 列”的 K 也是它。不能和整份文件最宽的一行比：200 行里有 1 行多一格，别的 199 行就都成了短行。
- **表尾的说明**（“注：”“资料来源：”，最多看最后 6 行）默认不读进来，面板里有个勾可以改。
- **提醒**：列名是数字或日期，下面的数据也是，而且数的大小差不到十倍；或者第一行数据全是名字、下面是数。年份和 1–2 位的数不算，它们常常就是列名。拿全部示例和夹具跑过，一份都不提醒。
- **网页存成的 .xls**：v4.5.0 不收，v4.7.0 起收，见“网页存成的 .xls（v4.7.0）”。

### 已知限制

- 整份只有一两个带音标的词、字节又正好像汉字的西欧表（芬兰文 `Kylää`、西班牙文 `Él`）会按中文读，要手动选西欧。
- 只有一个四字节生僻字的文件可能判成西欧，要手动选 GB18030。Mac 的旧编码按西欧读，个别字母不对。
- Excel 的表不从 A 列开始时，“第 3 列”是从表的第 1 列数的，和 Excel 的列号不同。
- 正好 10 万行数据时不能选“没有表头”，会超过上限；面板里会说，原来的分析不动。
- 表头格里的换行，自己选表头以后变成空格；自动读的照旧留着。
- 网页存成的 .xls 照旧报错（v4.7.0 起能读）。
- 面板打开着时打印，印出来是空白页。

### 动到的契约

5、14、15、16、24、26、27、30，见“改数据（v4.0.0）”的契约对照表；18 核对过，没有变。

## 更多检查（v4.6.0）

多查几种以前读得出、但读错了或者没说的问题。没碰到这些规则的表，读出来的一切和 v4.5.0 相同。

### 现在是什么

| 查什么 | 在页面上 | 算不算“需要处理的行” |
| --- | --- | --- |
| 号码列：手机、电话、身份证、银行卡、单号、邮编、区号 | 类型直接是编号或文字，不求和、不求平均 | 不算，只是类型不同 |
| 币种混用、有的带 % 有的没带 | 少数的那几格进“认不出的数字或日期”卡片，不进统计；没有哪一种占多数时整列不求和，在“其他发现”里说 | 前一种算，后一种不算 |
| 写坏的长编号：`7.73108E+18`，或者 15 位以后都变成了 0 | 新卡片“写坏的长编号”，只有“逐个改”和“不用改”，丢掉的数字补不回来 | 算 |
| 汉字中间的空格：同一列里“张 三”和“张三”都有 | “同一个值，写法不一样”卡片 | 算 |
| 乱码 | “其他发现”第一条；能还原的有“还原…” | 不算 |
| 像是填错的格：号码位数、离谱的日期、不像邮箱的邮箱 | “其他发现”第二条，两列以上能展开 | 不算 |
| 两行都写“合计”、数字都对不上 | “其他发现”里“写着合计但对不上”，统计页和报告也写 | 不算 |
| 几列的编号重复都只是因为整行重复 | “其他发现”里合成一条，点了去第一列 | 不算 |

报告的数据质量部分多一节“其他检查”，写坏的长编号、乱码、像是填错的格一列一行，三种都没有时整节不出现。没有哪种占多数的列，写进原来的“按单位读取的数字”。

### 规则在哪

都在规则层，只算，不读 `state`，不写界面文字；理由用代号传出去，句子在 `format.js`、`quality.js` 和页面文件里。

| 函数 | 管什么 |
| --- | --- |
| `readCodeColumn()`、`findCodeName()`（`checks.js`） | 一列数字是不是号码。列名和内容都要像：透视表里“手机”一列放的可能是销售额，“手机销量”“电话费”这种列名一律不算。列名不像、但九成以上是 11 位手机号或 15 位以上整数的，也认成编号 |
| `readFieldTypeKey()`（`profiling.js`） | 类型的最后一步。`buildColumnProfile()` 和 `estimateProfileWithBlanks()` 都用它，两处得到的类型一样 |
| `buildNumberStrategy()`、`isOwnScale()`、`listScaleReasons()`、`isLeftForScale()`、`isScaleUnread()`（`parsing.js`） | 一列的币种和 % 是不是混用，哪些格因此不读，原因怎么说 |
| `findCutNumbers()`、`findCutCards()`（`checks.js`） | 写坏的长编号。身份证、银行卡列里只有几格坏的，用校验位认 |
| `readGarbled()`、`findGarbled()`（`checks.js`） | 一段字是不是乱码、原来是什么。中文、日文汉字和西欧文字被当成 Windows-1252 或 GBK 读坏的能还原；已经变成 `\uFFFD`、“锟斤拷”“烫烫烫”的只说是乱码 |
| `findMistyped()`（`checks.js`） | 像是填错的格和理由（`length` / `date` / `mail`） |
| `isBlankTotalRow()`（`checks.js`） | 重复出现、对不上的合计行算不算：整格就是合计这类字，字在数字左边，数字列里多半真的是数字，其余文字列至少一半是空的 |
| `closeChineseSpaces()`（`parsing.js`） | 比较写法时去掉两个汉字之间的空格；英文、日文假名不动 |
| `mapToldIdRows()`、`leaveToldIds()`（`quality.js`） | 哪些重复的编号别处已经说过 |

### 算的先后

`refreshQualityResults()`（`app/refresh.js`）里：**合计行 → 写坏的长编号 → 编号重复 → 其余**。一个重复的编号，它的每一行都是写坏的长编号，或者都是合计行的标签，就不再算编号重复，所以前两样要先算。不同的编号有几个、唯一率多少，不受影响。

- 结果放在 `state` 的分析结果那一组：`cutNumbers`（`[{ field, indexes }]`）、`garbled`（`[{ index, field, text, fixed }]`，还原不了时 `fixed` 是 `""`）、`mistyped`（`[{ field, why, cells, … }]`）。读的时候一律用 `qualityOf()`：留着合计行时，`buildQualityLayer()` 另给一份。
- 改数据、改类型时重算，点“不用改”不重算。
- 写坏的长编号不再算“位数不对”；合计行上的格不算“像是填错”。

### 数字策略里只在混用时才有的字段

没有混用时，`numberStrategy` 和 v4.5.0 一模一样。混用时多三个：

| 字段 | 是什么 |
| --- | --- |
| `currency` | 占多数的那种币种（`¥`、`$`、`€`、`£`，其余是代码）；没有哪种占多数是 `"mixed"`；没有混用币种是 `""` |
| `currencies` | 每种币种几格 |
| `percent` | `"percent"`（大多带 %）、`"plain"`（大多没带）、`"mixed"` 或 `""` |

有一个是 `"mixed"` 时，另有 `valueCount`（非空几格）和 `numberCount`（其中几格是数字），整份表定下来以后不随留着的合计行变。

- 占到八成（`MIXED_SCALE_MAIN_SHARE`）就是多数，别的那种读成 `null`；不到八成，两种都读成 `null`。
- 没写符号的格不算另一种币种；不带 % 而且绝对值不大于 1 的（`0.62`）不算没带 %。
- 只看格里写出来的字，不看 Excel 的单元格格式。

### 类型怎么定

1. 名字是邮编（`邮政编码`、`ZIP Code`）→ 文字。以前因为有“编码 / Code”被认成编号，可是邮编本来就会重复。
2. 编号、日期照旧。
3. 数字：先把因为币种或 % 没读的格也当数字数，够八成才往下看。没有哪种占多数 → 文字，不会变成编号；像号码列 → 编号或文字；其余 → 数字。
4. 都不是 → 文字。

用户改过类型的列听用户的，“全部恢复”回到新的自动结果。

### 还原乱码

“还原…”是 `openDataBatch("garbled")`，和一起改用同一个面板：每种乱码一行，写着原来的字，默认勾上，可以改。还原不了的不列，下面写一句还有几格。规则是现有的 `mapValues`，`source` 是 `"batch"`，没有新的规则种类；一步，能撤销。改动清单里的名字由 `describeRuleCard()`（`app/data-changes.js`）看规则里原来的字认出来：全是乱码的写“乱码”。点过“不用改”的格和留着的合计行不在面板里；一种都没有时不给这个按钮。

一起改“认不出”时，没带 % 的建议补上 %，别的币种建议留空，都不勾。统一写法时，一列里有两种以上币种，带符号的格都保持原样（`keptCurrencyMix`）：先去掉 `¥` 的话，只剩 `$30` 带符号，会被当成同一种钱加进去。

### 已知限制

不做的：

- 列名里的乱码不查。
- Excel 单元格格式里的 % 和币种不看，只看格里写出来的字；混着读会误报。
- 网页存成的 .xls 照旧报错（v4.7.0 起能读）。

认不出或会认错的：

- 西欧文字被当中文读坏的（`Caf茅`），韩文、俄文读坏的，认不出是乱码。
- 16 位、最后一位都是 0 的编号，分不清是本来如此还是被截断，会说被改短了（步长是 10 的订单号就是这样）。反过来，单号这类列里只有几格 15 位以后变成 0、其余是好的，不说：九成以上都这样才说。写成 `7.73108E+18` 的不受这个限制，有几格都说。身份证、银行卡用校验位，只有几格也说。
- 身份证、银行卡被截断以后碰巧仍合校验位的会漏，约一成。
- 列名看不出是什么、每格都是 15 位以上不以 0 结尾的整数，会认成编号；用户可以改类型。
- 透视表里名叫“电话”“手机”的列，装的正好是同样位数的数量时，会认成编号。
- 从别的卡片“一起改”，改到的正好都是乱码时，改动清单里也叫“乱码”：格子确实是乱码。
- 整份都是乱码的大表，导入会明显变慢（沙箱里 10 万行慢约六成）。长中文文字的表慢约一成。

### 动到的契约

5、6、9、14、16、18、19、21、22、23、25、28、29，见“改数据（v4.0.0）”的契约对照表；13、17、26、30 核对过，没有变。

## 示例数据（v4.6.1）

`examples/sample-orders.csv` 和 `sample-orders-en.csv`：40 笔编的订单 + 1 行重复 + 1 行小计 + 1 行合计，15 列，UTF-8 BOM + LF，文件 45 行。CSV 里能查出来的每一种都放了，两份逐行对应，种类和行号相同。只有公式错误放不了（Excel 文件才有）。

| 文件行 | 放了什么 | 页面上 |
| --- | --- | --- |
| 1 | 标题行 | 载入说明：表头在第 2 行 |
| 4 | 折扣 `9`，别的都带 % | 卡片：认不出 |
| 6 | 城市末尾一个空格 | 卡片：写法不一样 |
| 8、26 | `2026/1/28`、`2026年4月13日` | 卡片：日期写法混用 |
| 10、18、38 | 手机少一位、邮箱少 @、2036 年 | 其他发现：像是填错 |
| 12 | 城市 `åŒ—äº¬` / `San JosÃ©` | 其他发现：乱码，能还原 |
| 14、40 | 金额 `$85` / `€550`、`待定` / `pending` | 卡片：认不出 |
| 15、16 | 同一行两遍 | 卡片：整行重复 |
| 20 | 快递单号 `无` / `None` | 其他发现：“无 / -” |
| 22 | 小计，数字对不上 | 其他发现：写着合计或小计 |
| 24 | `9.00274E+14` | 卡片：写坏的长编号 |
| 28、36 | 金额 `N/A`、手机 `—` | 卡片：像是空值的写法 |
| 30 | 订单编号和上一行相同，别的不同 | 其他发现：编号重复 |
| 32 | `无线 鼠标` / `mouse` | 卡片：写法不一样 |
| 34 | 数量 200 | 其他发现：偏大的值 |
| 42 | 城市空着 | 其他发现：空值 |
| 44 | 少 3 列 | 卡片：读取时有疑问 |
| 45 | 合计 | 卡片：疑似合计 |
| 整列 | 运费夹着“包邮”、重量有几种单位、发货仓只有一个值、发票号全空 | 其他发现各一条 |

- 每一行只有一种问题；去掉全部问题以后一句都不报，单独留一种时只出它自己带来的（`tests/shell.test.cjs` 的 `v4.6.1 samples:`）。以后加一种 CSV 能查出来的检查，这里要跟着加一处，测试会提醒：它拿 `CHECKUP_KIND_ORDER` 和 `CHECKUP_FINDING_WORDS` 核对。
- 号码不是真人的：中文手机用 `1540000` 开头（154 没有分给运营商，不是官方给虚构作品留的），英文用 555-0100 到 555-0199（北美留给虚构作品），邮箱用 `example.com`。
- 以前的两份改名挪到 `tests/fixtures/examples/orders-2025.csv`、`orders-2025-en.csv`，字节没变；写在它们上面的测试仍用原来的文件名导入（`importNameOf()`），所以钉着的哈希不用换。
- 首页的示例表是这份文件的第 8、12、15、16、28、45 行，写在 `index.html` 里；改示例时两处一起改，测试逐格核对。
- 15 列，A4 竖着打印时英文的最后几列会被裁掉：这是打印的已知限制，约 12 列。

## 网页存成的 .xls（v4.7.0）

学校、医院、政府和一些公司的系统，“导出 Excel”给的其实是一张网页，后缀写成 .xls；炒股软件给的常常是用制表符分开的文字。Excel 弹一句“格式和扩展名不匹配”就能打开，以前这里直接拒绝。

真的 .xlsx、.xls 和 CSV，读出来的一切和 v4.6.1 相同。

### 一份文件怎么走

| `sniffExcelFile()` 说是 | 怎么走 |
| --- | --- |
| `xlsx`、`xls` | 和以前一样，后缀写错了也收 |
| `html` | `readWebPageAsWorkbook()`：解码 → `readWebPage()` 读出表 → 存成自己的字节（`writeWebWorkbook()`），每格都是文字 → 走原来的路 |
| `text` | `parseTextNamedExcel()`：交给 `parseCsvText()`，和 CSV 一样；编码下拉框管用；UTF-16 先换成 UTF-8；写成 `="000001"` 的代码去掉外面的引号和等号（.csv 不去，照旧） |
| `xml`、`mhtml`、`locked` | 报错，写明是什么、怎么办。加了密的旧 .xls 开头看不出来，SheetJS 打不开以后由 `isLockedXls()` 认 |
| 别的 | 照旧报“格式与扩展名不匹配或文件已损坏” |

存成字节再走原来的路，是为了选表头、换工作表、上限、行号都不用另写一套。字节是几行 JSON：第一行是工作表名，后面一张表一行（范围、合并、每一格）。开头是 `[`，`isWebWorkbook()` 靠它和真的 Excel 分开；`readExcelSheetNames()`、`readExcelWorksheet()`、`readExcelRawRows()` 三处认它，别处不用管。

第一版写成真的 .xlsx 再由 SheetJS 读回来，5 万行 × 20 列的网页要多花一倍多的时间（沙箱里 17.5 秒，现在 7.3 秒，同样的 CSV 5.4 秒），所以换掉。打开要多久看有几格，不看有多少 MB。

留着的 `keptSource`、`keptExcel` 的字节就是换好的这一份，所以换表头、换工作表的结果和重新上传相同。表名是导入时按当时的语言起的（表格 1 / Table 1），之后不随语言变。

不交给 SheetJS 读网页：它会把 `2-1` 猜成日期、把长编号读成数字。自己读出来全是文字，再由现有的规则认类型。也不用浏览器的 `DOMParser`：测试跑在没有页面的 Node 里。拿 433 份真实的网页和 Chrome 自己的解析逐格比过，155,155 格里只有 32 格不同，都是这里有意把 `<div>`、`<p>` 换成了换行。上面这几条规则里，和浏览器显示的不同的还有：套着的表、脚注、藏起来的字。

### 几条规则

- **是网页还是文字**：文字表的一格里可能写着一段网页代码。第一个标签前面已经有两行以上、每行都有制表符（或都有逗号）的，是文字。
- **编码**：整份是正规 UTF-8 就按 UTF-8，不管网页自己怎么写；否则按它写的；没写或写的不认识，照 CSV 那样猜。只认 `<meta>` 和 `<?xml … encoding=…?>` 里写的，看前 64 KB。写 `utf-16`、`unicode` 却是一字节一字节的，不信；写 `iso-8859-1` 这类西文的也去猜，很多程序不管什么都写它。写着 gb2312、按 UTF-8 也读得通但没有汉字的，看那个字挨不挨着字母和数字：`José`、`20 °C` 是 UTF-8，单独一个 `¡` 是 GBK 的“隆”。用户在下拉框里选了的优先。
- **格里的字**：源码里的空白合成一个空格，`<br>` 和分段变成换行，`&nbsp;` 变成普通空格，两头去掉。中文的全角空格不是源码的空白，中间的留着。下拉框读选中的那一项，输入框读里面的字；`<sup>` 里的数字写成 `¹`，脚注不会接到数字后面（`2189¹` 会当成认不出的数字列出来）；`="000651"` 读成 `000651`。
- **藏起来的字**（`display:none`）照读：Excel 把写不下的那一截藏在后面，网页把备注的全文藏在“展开”前面，那都是内容。只有一种不读：藏在前面的本身就是后面看得见的那个数或那个日期，那是给网页排序用的（`0005000` 藏在 `5,000` 前面，`20240102` 或时间戳 `1704153600` 藏在 `1 月 2 日` 前面；2001 年以前的时间戳不到 10 位，要看得见的字里有年份才认）；藏着的数更准时读它，像 `x:num`，但藏 `5`、看得见 `-5.00` 的只是按大小排序，读 `-5.00`。只藏了半个的（`2024-` 藏在 `01-05` 前面）照读。藏起来的行和列照读，真的 .xls 里隐藏的列现在也是照读的。
- **存的数**：Excel 存网页时，格里写显示的样子，原来的值写在 `x:num` 里（`<td x:num="231760.5">231761</td>`），有的系统干脆只写 `x:num`。显示的是原值四舍五入来的、是空的、是 `#####`、或者是表示 0 的 `-`，才读原值；日期、文字、对不上的照显示的读。负数的写法 `-5`、`5-`、`(5)`、`(5%)`、`▲5` 都认，数字前后的 `¥`、`元`、`kg`、`万` 留着。先按 `1,234.5` 的写法比，比不上再按 `1.234,5`（德国）和 `1 234,5`（法国）比。两个数相等、写法这里又认得的，照显示的，保留千分位（Excel 把 0.45 写成 `x:num="00.45"`）。读了几格原值、有几格对不上，载入说明里写；显示的是所存日期的年、月、日的，不算对不上。
- **几张表**：至少两行有字、有一行至少两格的，或者一列、至少 20 行的，列成工作表；别的（“单位：万元”“注：……”、标题）不列，说明里写有几张、第一张写的什么。网页给每张表都写了工作表名（`<x:ExcelWorksheet>` 里的 `<x:Name>`；`Print_Titles` 这种区域名不算）时用它，否则名字后面写上这张表上方的那行字（“表格 2（二班）”；上方是一张只有标题的小表也算；格里的表看同一格、左边、上面同一列，外面几层只包着它一张的，再往外看）。拿不准是哪一张的就不写：字可能写在表的下面时，全都不写。超过 200 张只列行数最多的 200 张，写明还有几张：写工作簿的时间随张数很快变长。
- **宁可分开列，不接错**：下面两条都是把两张表变成一张，拿不准就不接。接错了用户看不出来，分开列用户自己能挑。
- **列名单独是一张表**：表头固定、下面滚动的网页把列名和数据写成两张表。`isWebHeaderOf()` 认出来就接在上面，并在说明里写。中间要没有字、宽度一样（列名多一格空的也行，那是滚动条）、不是左右并排；上面一张全是 `<th>`，或者只有一行、每格都有字、没有数字和冒号，而且下面第一行看得出是数据（有数字、日期，或者下面几行还有同样的字，像 `√`、`北京`）。下面只有一行数据的，上面要全是 `<th>` 才接。下面那张自己有列名的不接，看 `hasOwnWebHeader()`：第一行全是字、下面有数字，或者是连着的日子和年份。上一页底下的一行（“制表人 | 审核人”）也不是列名。数字接在数字上面、又是一个接一个的（1001、1002）是列名。
- **格里套着的表**：小的（标题、单独一格）就是那一格的字。够得上一张数据表的自己算一张；它那一格没有别的字、同一行别的格里有字时（“张三 | 联系方式”），1,000 个字以内的也写进那一格。这样的隔一行就有一张、每张不超过 4 行、又没有自己的列名的，不再单独列，说明里写有几张。整行只放着表的是用来排版的，里面的表照旧单独列。写进去的是读好的字（`joinWebRows()`），所以 `x:num` 里的数、再往里一层的表都在，它们的“几格读了存的数”也算到外面这张上。**每一格的字，要么在列出来的某张表里，要么在说明里说了没列的小表里**，`v4.7.0 rules: tables inside tables at random…` 看着。
- **分了页的表**：前后两张表头和宽度都一样，中间什么都没写，或只写着“续表”、对得上的页码，接成一张，后面的表头去掉。中间写了别的就不接：“二班”写在 `<caption>` 里、写在一张小表里、后面跟着一张空白表，都算。左右并排的不接：沿着外层表一路往外找，在同一张外层表里分在不同列的就是并排（`isWebBeside()`）；网页给每张都写了工作表名的不接；相同的那一行里有数字的不是表头，也不接。页码要对得上：“第 1 页 共 1 页”不接，“第 1 页”没写共几页的也不接，每份报表都可能这么写。表头不止一行、又没有用 `rowspan` 的，上一行有横着合并的格时，下一行两页相同也算表头。
- 太大的 `rowspan` / `colspan` 有上限，一张表读到超过行数上限就停，坏文件不会卡住。一格里可能有几万张小表（每行一张），每遇到一张都要看上方的字，所以只取末尾一段（`readWebTail()`），不从头整理；改这里要在长的网页上量时间，短的看不出来。

### 说明从哪来

`readWebPageAsWorkbook()` 给出 `disguise`：只有数，没有句子。它跟着 `pendingExcel`、`keptExcel`、`keptSource` 走，真的 Excel 没有这个字段。`readDisguiseFigures()`（`app/refresh.js`）挑出这张工作表的放进 `state.importStatus`，句子在 `formatDisguiseStatus()`（`format.js`）。

### 一格的字

- 什么字符都原样留着，`_x0041_`、控制字符也是；只有写成 `&#13;&#10;` 的换行读成一个换行。
- 一格最多 32,767 个字，超过的只读前面的，说明里写有几格。

### 已知限制

- XML 表格、MHTML 不读：找到的真实文件太少（XML 两个来源，MHTML 没有），SheetJS 读不了其中一份。网页式的目录（表在旁边的文件夹里）也读不了，单个文件里没有数据。
- 颜色、格式、公式不读；公式错误的格是文字，和 CSV 一样。
- 表外面的字（标题、`<caption>`）不读，只在几张表里挑的时候写在名字后面。
- 一行全是 `<th>` 的说明（“内部资料 | 甲组长”），下面那张表的列名是 `<td>`、又全是字时，会被当成列名接在上面；真的列名是第 1 行数据，说明里写着接过。
- 格里套着的数据表超过 1,000 个字，或者那一格还有别的字时，外面那一格不写它的字，只单独列。
- 左边一格名字、右边一格放一张不超过 4 行、全是字的表（部门 | 姓名、职务），认不出它有列名：字写进右边那一格，不再单独列，说明里写有几张。右边那张有数字的照旧单独列。
- 藏着的排序号和看得见的字不是一回事的（藏 `1`、看得见“高”），两个连在一起读，和 Excel 一样。
- 没写编码的 Big5、日文、韩文网页按 GBK 读，出来是错字，和 CSV 一样；下拉框里也没有这几种。
- `<thead>` 写在数据后面、`<tfoot>` 写在前面的，按源码的先后读，和 Excel 一样，和浏览器不同。
- 加了密的 .xls 都不读，包括 Excel 打开时不问密码的那种（保护了工作簿结构、用默认密码加密）。不少统计年鉴的 .xls 是这样：试过的一套 600 份里有 599 份。报错里请用户另存成 .xlsx。
- 一张表里再印一遍的表头、每页一行“合计”，照普通行读。
- 后缀是 .csv、.htm 的网页照旧。

### 动到的契约

14、15、16、27，见“改数据（v4.0.0）”的契约对照表。5、13、26 核对过，没有变：`disguise` 跟着原始数据那一组清空，导出照旧经 `buildCsvTableContent()`，句子不存进 `state`。

## 编辑更顺手（v4.8.0）

数据表里多三件事：选一片格，一次填、复制、清空；改列名；在末尾加行。粘贴超出表尾的行也加上。没用到这三样的表，一切和 v4.7.0 相同，报告和导出逐字节相同（版本号除外）。

### 选一片格

选中的一格照旧是 `state.dataCell`，也是这一片的起点；另一头记在 `state.dataRange = { row, col }`，没有选一片时是 `null`。`readDataRange()` 由这两头算出范围，别处不另存。代码在 `app/data-range.js`。

- **为什么只记两头**：可以跨页，也可以是整列 10 万行，逐格记下来又大又容易过时。翻页不取消；点别的格、不带 Shift 的方向键、撤销和重做、开面板、改类型、换文件都取消，只留起点。
- **为什么是盖在表上的一个框**：8,000 行 × 180 列的表一页有 9,000 格，逐格加 class 会让拖动变慢。框（`#dataRangeBox`）不挡点击；一头在别的页时，那一边画虚线。
- **“只看有问题的行”开着时**只算看得见的行，名单记在 `state.dataRangeView`。做完以后名单里插进了新的行，就取消选中，范围不会悄悄变大。
- 删掉的行、去掉的列里的格不改也不复制，写明有几格。留着的合计行和“不用改”的格照改，和手动改一样。
- 填、清空、把一格贴到一片上都走 `applyTableStep({ kind: "cells" })`，一次一步，大小照 `judgeStepSize()`。没有新的步骤种类。
- 复制的内容另记在 `state.dataRangeCopied`：剪贴板里的文字和它相同，就按格贴回去，格里原来的换行不变。
- 选中以后，说几行几列的字和按钮放在表下面翻页的那一行，不加新的一行，所以表格不上下移动。

### 改列名

`state.fields` 里仍是导入时的名字，改名只记在 `state.fieldNames`（`Map`：导入时的名字 → 现在的名字），改回原名就从里面拿掉。

- **为什么内部的名字不动**：字段名是行对象、profile、步骤、规则、缓存、“不用改”的记录共同的键。真的改掉，要把每一行换成新对象，10 万行的表改个名也要重新体检，撤销还要再来一遍。不动它，改名就不用重算：`renameField` 这一步不走刷新路径，大表也不进等待。
- **换名字只在写成文字的那一步**，经 `fieldName(field)`（`format.js`）：句子、拼 HTML 的地方、导出的表头、文件名。函数之间传的仍是字段名。传进去以前就换好，后面的函数再拿它去查 profile 会查不到，也看不出哪里已经换过。
- **为什么 `format.js` 拿到的是同一个 `Map`**：文字层不读 `state`（分层），所以数据层经 `setFieldNames(state.fieldNames)` 把它交过去，和 `currentLanguage` 的做法一样。交的是同一个对象，不是复制的一份，两边不会对不上。换文件时 `state.fieldNames` 是新的，要再交一次。
- 这一列按什么读仍看导入时的名字（契约 9），改名、重新体检、“全部恢复”都不改变它。
- 名字不能是空的，不能和没去掉的别的列现在的名字相同（区分大小写，和导入一样）。去掉的列不占名字；恢复它时如果重名，不恢复，说明先给哪一列改名。

### 末尾加行

加的行放在 `state.addedRows`：每行一个空白行对象（`buildBlankRow()`），填的内容记在 `cellEdits`，和别的改过的格一样。`state.baseRows` 仍是导入的原样，不接长。

| 函数（`edits.js`） | 给什么 |
| --- | --- |
| `countTableRows()` | 现在一共几行：导入的加上后来加的 |
| `getBaseRow(index)` | 这一行改之前的样子：导入的行，或者加的空白行；没有这一行时是 `undefined` |
| `isAddedRow(index)` | 是不是加的行 |
| `getTableLine(index)` | 这一行的行号；加的行撤销以后也给得出来（改动列表里撤销掉的步骤要用） |

行只在末尾加，撤销也只从末尾去掉，所以行的下标永远不变，`cellEdits`、`deletedRows`、“不用改”的记录都不用挪。不要再直接读 `state.baseRows[index]`、`state.baseRows.length` 来问表里的行；只有问“文件里有几行”“是不是同一个文件”时才用它。

加一行是一步 `addRows`，`rows` 是新行的下标，`cells` 里可以同时有原来的行的格（粘贴跨过表尾）。类型、空值、重复、合计、统计、报告、导出都照别的行算。

### 行号

加的行在文件里没有行号，`getSourceRowNumber()` 给负数：−1 是新 1，−2 是新 2。用负数是为了让原来传行号、比行号、排序的代码照旧能用，又不会和文件行号弄混。写成文字只经 `format.js` 的这一组：

| 函数 | 写成 |
| --- | --- |
| `formatLineMark()` | 6、新 1（行头、小按钮、CSV 的行号列） |
| `formatLineName()` | 第 6 行、新 1 |
| `formatLines()`、`joinLineWords()` | 第 6、71 行和新 2 |
| `formatLineSpan()` | 第 7–9 行、新 1–3、第 3 行到新 2 |

别处不自己拼“第 N 行”。“跳到第 N 行”只认文件行号。判断明细连不连续时，文件的最后一行和新 1 不算连续。

### 撤销以后没有了的行

撤销加行以后，别处可能还指着这一行。画数据表时 `forgetVanishedDataRows()`（`app/data-table.js`）把指着它的放下：选中的格、选中的一片、列菜单记着的格、“只看有问题的行”的名单；跳转条由 `dropVanishedJumpItems()` 去掉这几处。“不用改”的记录和改动列表里撤销掉的步骤留着：读的时候没有这一行就跳过，重做以后又能用。

### 报告里的行数

四个数加得平：

**当前分析行数 = 原始数据行数 + 加的行 − 删掉的行 − 没算的合计行数**

- “原始数据行数”是文件里的行数（`state.baseRows.length`）。
- “加的行”只在有的时候出现，不含加了又删的。
- “删掉的行”和“下面的检查不含删掉的 N 行……”只算文件里原来的行（`listReportDeletedRows()`）。加了又删的，文件里从来没有，改动数也算 0 处。
- 攒着改时，四个数都是上次体检时的那张表：加的行按 `state.rows` 的长度算，不按 `state.addedRows`。

### 已知限制

- 触屏上不能选一片：手指拖动是滚动。
- 加的行只能在末尾，不能在中间插。末尾有合计行时，加的行排在它下面，合计格里的数不会变；加第一行时会说一句。
- 攒着改的表撤销回到 20 万格以内时，还写着在等重新体检，要点一下；数是对的。

### 动到的契约

1、2、5、6、7、9、13、14、16、19、21、25、26、28、29、30，见“改数据（v4.0.0）”的契约对照表。第 15、27 条只改了说法。

## 以后接新功能或 AI 从哪里接

| 要做什么 | 从哪里接 |
| --- | --- |
| 看懂这张表、写一段结论 | 读算好的结果，不读整张表：`buildReportData()` 已经把结果整理成一份快照，在它上面挑要用的 |
| 建议怎么改 | 给出一条规则（纯 JSON），先 `validateStepRule()` 校验、`computeRuleStep()` 算出会改哪些格给用户看，用户同意后经 `applyTableStep()`。能撤销，也进改动清单 |
| 改完刷新页面 | 不用写，`applyTableStep()` 后面就是算和画 |
| 新的页面内容 | 加一个 `render…()`，写进 `drawAnalysis()` |

两件事代码结构解决不了，接 AI 之前要先定：

- 这是纯静态网页，没有后端。API 密钥放进来谁都看得到。
- 把表里的内容发给 AI，“数据不离开浏览器”这句话就不成立了，页面和 README 都要改。

## 技术债（v4.4.1 时）

1. **所有脚本共用一个全局作用域。** 函数能用到任何文件里的名字，单看一个文件看不全它依赖什么。分层护栏拦着不变多，还没有变成模块。
2. **规则层还有 59 个函数自己读 `state`**，所以不能拿另一张表来算。要做“先试算、不动表”或“用在下个月的表上”时，把用到的那些改成传参。
3. **数据层还有 34 处用到页面的名字**，主要是 `edits.js` 和 `app/state.js`。
4. **不少测试按内部函数名写。** 改名字测试就不过，和结果对不对无关。新测试走“导入 → 操作 → 看结果”。
5. **这份文档太长**，按版本累积。旧章节碰到一节改一节，不整篇重写。
6. **一次算完，占着主线程。** 100,000 行的上限是这样定的，超过 20 万格攒着改。

往后怎么走：不换框架，不加打包工具。每一版让第 1 到 3 条的数字变小；反着用的减到 0 以后，再考虑 ES 模块。

## 复制和键盘（v4.8.1）

照平时用 Excel 的习惯补的一批操作，都在数据表里，只动界面：写格子仍走 `applyTableStep({ kind: "cells" })`，没有新的步骤种类，数据层、检查规则、报告和导出没有动。代码在 `app/data-range.js` 和 `app/data-table.js`。

### 复制以后的虚线框

记在 `state.dataCopyPlace`：`{ top, bottom, left, right, version, view }`，读的时候一律经 `readDataCopyPlace()`。`version` 还等于 `state.dataVersion`、`view` 还是同一份名单才算数。

- **为什么比版本**：框的意思是“剪贴板里就是这几格”。改格、删行、改列名、撤销都会让版本加一，框就自动没有了，不用在每一处写“去掉框”，也不会漏。
- **贴它自己时留着**：贴完由 `keepDataCopyPlace()` 把版本跟上，方便连着贴；贴的时候改到了框里的格，就去掉。
- 网页不知道别的程序复制了什么。粘贴时发现内容不是自己复制的那份（`isOwnCopy()`），框就去掉；在页面别的框里复制、剪切，也去掉（`handleOtherCopy()`）。
- Esc 先去掉框，再取消选中的一片，最后离开表格。
- **为什么是四条小边用 `transform` 移动**：动 `background-position` 会让浏览器一直重画整个框。一页 50 行 × 180 列全选时，5 秒里主线程忙 553 毫秒；现在这样是 42 毫秒，没有框是 16 毫秒（沙箱无头 Chromium）。
- 一头在别的页时，那一边没有线。不打印；系统设了减少动态效果时虚线不走。
- **量格子之前先把两个框收起来**（`placeDataRange()`）：框还停在原来低处的位置时（例如末尾加的行刚撤销），会给表撑出滚动条，格子窄 15 px，量完滚动条又没了，框就对不上。选中框以前也有这个问题。
- **行号上的“⋯”画在右边留好的空里**，不占宽度：以前指针一停在行号上，行号列就变宽，格子都往右挪，两个框留在原处。

### 贴进 Excel 不变

纯文字贴进 Excel，等于在 Excel 里打一遍：`007` 变成 7，18 位的号码后几位变成 0，`=1+1` 会算，`1-2` 变成日期。所以复制时看一遍（`markExcelText()`，`rules.js`），**有会被改掉的格才**在纯文字以外多放一张 HTML 表（`buildClipboardHtml()`），这些格写明是文字（`mso-number-format:"\@"`）。没有这种格时，剪贴板和 v4.8.0 完全一样，贴进 Word、微信也一样。

- 和导出的 xlsx 一个道理，一列只有一种：文字、编号、不检查的列里有一格会变，这一列在复制的范围里都写成文字；数字列里有以 0 开头的，也是整列；别的只标那一格。日期列里的日期不标，贴进去仍是日期。
- 贴回这里读的一直是纯文字。
- “复制”按钮用 `document.execCommand("copy")` 触发同一个复制事件，和 Ctrl + C 是同一条路；浏览器不让时退回只放纯文字，再不行就请用户按键。
- 日期贴进 Excel 显示成 `######` 是列太窄，拉宽就好。Excel 从剪贴板贴网页表格时不照着调列宽，这边改不了。

### 键盘和鼠标

| 操作 | 做什么 | 在哪里 |
| --- | --- | --- |
| 直接打字，再按方向键 | 存下并走过去。`state.dataCellEdit.typed` 是真时才这样；双击、Enter、F2 打开的，方向键在字里走；打字时按 F2 或点进框里也改成在字里走 | `handleDataCellEditorKeydown()` |
| 一路 Tab 以后按 Enter | 到开头那一列的下一行。开头记在 `state.dataTabFrom`，中间走开就不算 | `tabRunFrom()` |
| Shift + Enter、Ctrl + Enter | 存下，往上、留在原处。换行是 Alt + Enter。选了一片时只有 Ctrl + Enter 是填满，Shift + Enter 照样只改这一格、往上走 | 同上 |
| Ctrl + 方向键、Home、End、Ctrl + Home、Ctrl + End、PageUp、PageDown | 跳到有字的一段的头尾、这一行的头尾、整张表的头尾、上下一屏；加 Shift 一路选上。Ctrl + A 全选。“只看有问题的行”时只走看得见的行 | `handleDataFarKey()` |
| Ctrl + D | 把选中的第一行（第一个没删掉的）填到下面各行；只选一格时照上面那一格。一步。超过 20 万格不做，说明 | `fillDataDown()` |
| 粘贴 | 贴完选中贴上的那一片；选中的一片正好是复制内容的整数倍时铺满，不是整数倍、或者中间有没显示的行时照旧贴一次 | `tileDataGrid()` |
| 右键点行号、列名 | 打开原来的菜单 | `handleDataTableContextMenu()` |
| Ctrl + S | 页面上有表时打开导出面板；换文件前的提醒开着时不接 | `handleSaveKey()` |
| 双击 | 光标在点的地方 | `handleDataTableDoubleClick()` |

没有做 Ctrl + R 往右填：和刷新是同一个键。

### 选中以后看得见的

- 选中的行号、列名变蓝（`markDataHeads()`，只给行号和列名加 class，不碰格子）。样式写在 `@media screen` 里，打印和以前一样。
- 表下面写求和、平均、几个数（`readDataRangeSums()`），用来核对合计行。只算数字列，几列的单位和币种要一样（¥ 和 $、金额和没有符号的数量，都不加在一起）；有 `%` 的不算；不含删掉的行；不到两个数、超过 20 万格时不写。留着的合计行照样算，选中什么就算什么。

### 已知限制

- 一次复制超过 20 万格时只有纯文字，`007` 贴进 Excel 仍会变。
- 数字列里的 `1.10`、`5.00` 不标成文字，贴过去显示成 `1.1`、`5`，数值不变；数字列、日期列里混进的一格 `1-2` 也不标，Excel 会当成日期。
- 网页里看不到别的程序复制了东西，虚线框要等粘贴时才去掉。
- 焦点在翻页按钮上、翻到头按钮变灰时，焦点会落到页面上（以前就这样）。

### 动到的契约

13、14、29，见“改数据（v4.0.0）”的契约对照表。

## 像 Excel 的鼠标和查找（v4.9.0）

把 Excel 里用鼠标做的那几件事补上，加上查整张表和提示已有的写法。写格子仍走 `applyTableStep()`，没有新的步骤种类和 `source`；`edits.js`、`kept.js`、检查规则、统计、报告和导出没有动，`renderDataArea()` 拼的表格一个字没变，新东西都盖在表上或另外标。格子上的在 `app/data-range.js`，行号、列名上的在 `app/data-heads.js`，查找和提示在 `app/data-find.js`。

### 点行号、列名

- 选中的整行、整列就是普通的一片，另记 `state.dataWhole = { kind, from }`：下面的按钮、拖列宽、求和要知道选的是不是整行整列。一片变了、不再是整行整列时，`keepDataWhole()` 自己去掉它。
- **一个行号、列名分三块**（`getDataHeadZone()`）：`⋯` / `▾` 开菜单，列名右边 6 px 拖列宽，其余选中。返回 `null` 是没有鼠标：触屏、读屏软件点的（click 没有次数），照旧开菜单。
- **按下时就选，不等松开**：要能接着拖。松开时还会来一次 click，可能正好落在 `▾` 上（列拖到最窄以后），所以记下 `dataHeadPressTaken`：按下时用掉的，那次 click 不开菜单。

### 列宽

拖过才有 `state.dataWidths = { set, least }`，写成一段样式放进 `dataWidthStyle`，包在 `@media screen` 里：没拖过时一条规则也没有，和以前完全一样；打印也不变。`least` 是第一次拖时每一列的宽度，别的列不会比那时窄。按字段名记，改名、翻页、切语言都在；换文件时跟着界面那一组清掉。

### 右键菜单、剪切

- 右键点在选中的一片里不取消选中，点在外面先选那一格；只按右键不改任何格。Shift + 右键留给浏览器。
- 菜单里的粘贴要读剪贴板，浏览器会问；没读到时请用户按 Ctrl + V，那条路不用问。Edge 的询问框会拿走焦点，点了允许也因为“页面没有焦点”不给读（用户在 Edge 159 里试出来的）：所以等焦点回来，已经允许的再读一次（`readClipboardText()`）；说了不、关掉询问、或者从磁盘打开的文件（浏览器不记住允许）就不再读，不然会再问一遍。那句话只说“没有读到”，不说是谁不让。
- **剪切只记号，不动格**：`state.dataCut` 记着剪的那一片，和虚线框同一个 `dataCopyPlace`。贴的时候两个还是同一个，才算搬；表改过、按过 Esc、换了名单，框就没了，只贴上并说明。这样不用在每一处写“取消剪切”。
- **搬是一步**：贴上的格和清空的格在同一步里，新旧重叠时以贴上的为准。没有地方贴的格（超出右边、落在去掉的列上）留在原处，写明几格：宁可少搬，不丢数据。一格也没贴上时，剪切还算数。

### 贴自己复制的内容，列的距离不变

复制的一片里夹着去掉的列时，`buildDataRangeCopy()` 另留一份 `own`，去掉的那一列是空位（`null`），贴回来时那一列对应的格不动。以前从那一列起整体错一列。剪贴板里的文字没有变。

### 小方块

- 往下填的规则在 `rules.js`：`readFillSeries()` 认整数、前后带同样的字的整数、日期（按天，或日子相同、28 号以内时按月）。用 `BigInt`，18 位的号码不会错。
- **一格照抄，两格以上差得一样多才接着数**，填完给一个按钮换成另一种。换是撤销那一步再填一次，所以仍只要撤销一次。
- 小方块在表的最右、最下边时往里收 4 px，不然会给表撑出滚动条。
- **放在哪里，等到这一帧要画出来之前才量**（`moveDataFillHandle()`）：画表的半路上量，浏览器要把整页排两次版，宽表上撤销慢一成。显不显示仍当场定。

### 查整张表

- 表分页，浏览器自己的查找只找得到这一页，所以接了 Ctrl + F。焦点已经在查找框里时再按一次，不接，交给浏览器。
- 找到的一处记成一个数：行 × 列数 + 列，列名是负的，按表里的先后排。表的内容、名单、列名变了（`readDataFindKey()`），下一次画时自己重找。
- 找到的字用 CSS Custom Highlight 标，不往格子里加元素。不支持它的浏览器里照样能找，只是不标蓝。样式只在查找条开着时管到表（`.data-table-wrap.is-finding`）：不然每一格都要多算一次，没在查找时也慢。
- 大表打字时停一下再找，和查找替换同一个停顿。

### 提示已有的写法

只在文字列，`listDataWritings()` 每列每个版本只数一次。**没按 Alt + ↓、没点之前，所有的键和以前一样**：直接打完按 ↓、Enter 的人不会被它改掉字。

用输入法是整词打的，所以反过来也算：打的字里包着已有的写法（“上海市”里有“上海”），而且占了一半以上，也列出来。打的字本来就是已有的写法时不列。

### 求和

选整行时不写。几列一起时多看一眼列名末尾括号里的单位（`readNameUnit()`）：“金额(元)”和“天数”不加在一起；只认已有的单位和货币代码，“1月(预算)”这种照旧。

### 已知限制

- 小方块只往下填；不认小数；选一个日期或 `A1` 是照抄。
- 没有 Ctrl + 空格、Shift + 空格选整行整列（和切换输入法冲突），没有中间插行。
- 剪切的内容贴进别的程序时，这里的格不清空。
- 窄窗口里，表下面那句话长到折行时，表会矮一截（以前就这样）。

### 动到的契约

14、24、29，见“改数据（v4.0.0）”的契约对照表。

## 数字、编码和 CSV 解析库（v4.9.1）

推广前把 v4.9.0 整个检查了一遍，这一版修查出来的，不加功能。

- **长小数**：公式算出来的小数存着 16、17 位有效数字（`304.54999999999995`）。以前和长编号一样写成文字，在 Excel 里求和会漏掉它们，页面也不说。现在 `isExactDecimal()`（`parsing.js`）认的写成数字格：有小数点，而且读成数再写出来一个字都不差。格式用“常规”，不照写着的位数，不然会显示成 `304.55000000000000`；整列是百分比的照旧带 %。整数不放开：16 位以上的多半是编号，Excel 也只留 15 位。导出（`buildCleanedColumnWriters()`）和复制（`isChangedByExcel()`）用同一个判断。
- **PapaParse 5.4.1 → 5.7.2**：旧版读“只有一列、每格带引号、整份没有分隔符”的 CSV，时间按行数的平方涨（CVE-2026-127056），47,000 行要十几秒。5.7.1 修好，5.7.2 又修了相近的两处。
- **开头的空行**：PapaParse 从 5.5 起不再跳过表头上面的空行，会把空行当表头。`parseCsvText()` 自己数（`countLeadingBlankLines()`），用 `skipFirstNLines` 跳过，只有一格空引号 `""` 的行也算空行。解析库报引号错误的行号时不数跳过的行，`countSkippedLines()` 补回来；多一格、少一格的行号按数据行数，不用补。以后再升级，先拿开头有空行的表和上一版比。
- **先画再读**：`parseCsvFile()` 写了“正在解析”以后让一帧（`yieldToBrowser()`），回来再判断还是不是这次导入。以前刚打开网页时那句话来不及画出来。
- **UTF-16 的 CSV**：有标记的先转成 UTF-8 再走原来的路，和假 .xls 一样（`readUtf16Mark()`）；`keptSource` 里留的是转好的。没有标记的认不出，照旧是乱码。
- **接着数不过头**：`readSeriesLimit()` 给月、日、季度、星期几、几时和英文月份一个上限，会过头就不接着数，照抄。2 月按 28 天。本来就比上限大的（`Jan 2026`、`24月龄`）是别的意思，不管。`3/31` 这种看不出哪个是月，不接着数。

动到的契约：13（长小数写数字格）、15（开头的空行）、30（小方块）。
