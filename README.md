# Unmess

> A privacy-first tool to clean up spreadsheet data: CSV and Excel files are checked in your browser, nothing is uploaded. Find the problems, fix them on the spot, and export a clean table.

Formerly Sheet Checkup (表格体检), and Smart Tabular Analyzer before that. The repository and the address of the site are still called sheet-checkup.

**Current release:** v4.2.0

## Language

English | [中文](./README.zh-CN.md)

## Live Demo

- **Live Demo:** [Open Unmess](https://wy-data-30.github.io/sheet-checkup/?lang=en)
- **Repository:** [github.com/wy-data-30/sheet-checkup](https://github.com/wy-data-30/sheet-checkup)

Open the demo and choose **Use sample data** to complete an analysis without preparing a file. The interface is in English or Chinese (see Interface Language below); in English the button loads `examples/sample-orders-en.csv`, in Chinese it loads `examples/sample-orders.csv`.

The sample is a fictional order list for the first half of 2025 with a few common problems put in on purpose — a title row above the header, a total row, a duplicated order, "N/A" and "—" placeholders, amounts written in a different way ("5,400 USD" in the English sample, "5400元" in the Chinese one), mixed date formats, and leading or trailing spaces — so the Data quality page has something to show. The two samples hold the same orders and the same numbers. The total row is still counted by default, which inflates the totals and the averages; the Stats page says which row it is and what the total is without it.

## Interface Language

The interface is available in English and Chinese. The language follows the browser's first language (Chinese for any `zh` language, English otherwise); `?lang=en` or `?lang=zh` in the address takes precedence. Switch with the "中文" / "English" button at the top right of the upload page, or at the foot of the sidebar after a file is loaded; the switch keeps everything on the page (your changes, rows left out of the analysis, column types you changed, the open module, the problem rows and their page) and writes the language into the address. Nothing is stored.

Changing the language changes the words only: the same file gives the same numbers, rows, types, problem rows, order, and statistics in both languages. Reports, exported file names, and the columns the tool adds to CSV files follow the language at the moment of export.

## About

Unmess helps you check and clean up CSV and Excel tables. After you choose a file, the Checkup shows how many rows need attention and in which rows and cells. “Fix one by one” takes you to that cell in the table, where you can change it, delete rows, or remove columns; every step can be undone, and the table is checked again after each change. Then export the cleaned table (CSV or Excel) and the list of the changes. It also detects how each column reads (number, date, text, or ID) and gives data quality details, statistics with a card per column, and an HTML checkup report.

The project is a static website with no backend service, database, account system, or build step. It does not require fixed column names.

## Core Features

- Import CSV, `.xlsx`, and `.xls` files, including multi-sheet workbooks, Chinese field names and values, and CSV encoding options for Auto Detect, UTF-8, GBK, and GB18030. Excel cells formatted as percentages are shown as percentages. For a workbook with more than one worksheet, choose a worksheet when you upload it; while you analyze it, you can switch to another worksheet of the same file from the sidebar or the upload page without uploading it again.
- Start from the Checkup (v3.4.0): one number says how many rows need attention, and a bar and cards show where they are by kind — possible total or subtotal rows, duplicate rows, formula errors, numbers or dates not recognized, values that may mean blank, mixed date formats, the same value written differently, and reading issues. Each card has a sample of file rows and values, a sentence, and two buttons (v4.1.0): “Fix one by one” opens the first place on the Table page, and “Fix all…” fixes the whole kind at once (reading issues can only be gone through one by one); the row number of a sample opens its place there (v3.5.0). Every step can be undone, and “Handled” lists what was done. A row with several kinds of problems counts once, and rows excluded from analysis do not count. “Also noticed” lists things worth a look that do not need attention (duplicate IDs, blank columns, blank cells, unusually high or low values, rows labelled as totals that do not add up, and so on) and opens the Table page there (v3.5.1); the sidebar puts a dot in each kind’s colour after the columns with problems. With nothing to fix, the Checkup lists what was checked. The quality page and the data quality part of the reports count the same rows in analysis (v3.4.1).
- Skip title, note, and blank rows above the header automatically, and state in the status bar and reports which row the header was found on.
- Describe CSV parse warnings (such as a row with fewer cells than the header) in the interface language with the file line they are on; the quality page shows how many warnings there are and how many lines they cover, and the “more data columns than the header” and “unclosed quote” errors name their line too. A file separated by semicolons, tabs, or bars that comes out as a single column gets a hint.
- See the whole file on the Table page (v3.5.0; called Data before v4.2.0): every row in file order, 50 rows a page, with the file row in the first column, the header row and the row column staying in place, and a box to go to a file row. Rows excluded from analysis stay in their place, in gray. Opened from a card, a sample, a problem row, or a line of “Also noticed” (v3.5.1), it goes from one problem to the next: a bar shows the kind of problem and which place you are at, the place has an outline, and the other places of the same kind are in a light tint of its color; possible totals and extra duplicate rows can be excluded from analysis there. A finding about whole columns marks the column instead (v3.5.1).
- Change the table on the Table page (v4.0.0): click a cell and type to change it (an input method for Chinese works too), and Enter saves it and goes to the next place; click a row number to delete or restore the row (from v4.1.0, hold Shift or Ctrl to choose several), and a column name to remove or restore the column; every step can be undone and redone, and “N changes” lists them. After each change the table is checked again: the Checkup, the quality page, and the statistics count the changed table. Deleted rows stay in place, gray and struck through, and are left out of the analysis and the exports; removed columns are not checked, counted, or exported. On a table of more than 200,000 cells (rows × columns) changes wait until you click “Check again” or open the results. “How to” beside the table lists these, and the keyboard works too: Tab goes right and on to the next row, and Esc then Tab leaves the table (v4.2.0).
- Show only the rows with problems (v4.2.0): one button on the Table page lists just the rows that need attention (the same number as the Checkup), with each problem in its kind’s color. A repaired row stays where it is and says so instead of moving away; a paste that would change rows not shown is refused, with the reason.
- Change many cells at once (v4.1.0); each time is one step, undone as a whole:
  - **Fix all**: on a card, click “Fix all…”. Every writing of that kind has a line: tick the ones to change and type what they become, see the result in the table first, then apply it. Of duplicate rows each group keeps its first row; possible totals are deleted together.
  - **Find and replace, Standardize, Fill blanks from the cell above**: click a column name and choose from the menu. Standardize writes dates as YYYY-MM-DD, takes units, 万/亿, full-width characters, thousands separators, and currency signs off numbers, empties values treated as blank, and trims text; from the top of the Table page it can do several columns together.
  - **Paste**: copy rows and columns in Excel, select a cell, and press Ctrl+V; Ctrl+C copies the selected cell.
  - Rows excluded from analysis are changed too; deleted rows are not (except by a paste). More than 200,000 cells asks first, and one step changes at most 3,000,000.
- Export the cleaned table (v4.0.0): the changed table without the deleted rows, the rows excluded from analysis, and the removed columns, as CSV or Excel (number columns are numbers, date columns are dates, and the column widths fit the content), and the list of the changes, each with where it came from (by hand, paste, fix all, find and replace, standardize, or fill blanks). All three files are under Export at the top right (v4.2.0): the cleaned table, the change list, and the checkup report, each with its file name and size; Download starts at once. With changes not exported yet, choosing another file, dropping one, using the sample data, or switching sheets asks first, and the browser warns before the page is closed.
- Summarize the dataset size, field composition, missing values, and duplicate rows.
- Detect whether each column is numbers, dates, text, or IDs. When that is wrong, click the small square before the column’s name and choose another, or “Not checked”; it takes effect at once and can be changed back with one click (v4.2.0).
- Report missing values and rates, complete duplicate rows, IQR-based numeric outliers, and values that cannot be converted to numbers or dates, shown as format problems on the quality page with up to three samples per field and counted in the statistics table.
- Check ID columns for duplicate values: the quality page and reports list up to 10 duplicate values per field with how often each appears, the file rows it appears on (the Excel row, or the CSV line where the record starts), and how many of those rows are identical. ID columns whose values mostly repeat, such as a user ID in an event log, get a short note instead of a list.
- Find values such as N/A, NULL, or — that are often written for “no data” (suspected missing values): the quality page lists each one per field with its count, file rows, and how the missing count and the field type would change once it is confirmed. Nothing changes until you confirm; after confirming one value in one field (or all common values at once), it is treated as missing, so it no longer counts as a conversion failure and stays out of statistics, Top 10 lists, and the ID duplicate check. Every confirmation can be undone. The original data, the values shown in the table, and exported CSV files keep the original text, and reports list which values were treated as missing and which are still unconfirmed.
- Read numbers written with a unit, 万 / 亿, or full-width digits, column by column: a column of amounts such as 2200元 is read in 元 (yuan), 1.2万 is read as 12000 and 3亿 as 300000000, and full-width digits such as １２３ are read as 123. The recognized units are 元; kg, 克, 千克, 公斤, 斤, 吨; 件, 个, 箱, 台, 人, 次; 秒, 分钟, 小时, 天; 米, cm, mm, km; and 岁 (Latin letters in any case). English units and currency codes (v3.3.0): USD, EUR, GBP, JPY, CNY (RMB), CAD, AUD, HKD, CHF, INR, SGD; pcs (pc, piece, pieces), units (unit); lb (lbs), oz; hours (hour, hrs, hr), minutes (minute, mins, min), days (day), weeks (week), months (month), years (year, yrs, yr); miles (mile), ft (feet). Singular, plural and abbreviation are one unit, shown by the name before the parentheses; an English unit may end with a dot (5 lbs.); a currency code may also come before the number, so "200 USD", "USD 200" and "US$200" are all read in USD. Statistics and reports show the unit after the column name, such as “金额（元）”; the Table page and exported CSV files keep the original text. The quality page lists which number columns were read this way (“按单位读取的数字”, numbers read by unit; a field of another type is listed only when its units conflict, to say why it could not be read as numbers) and points out text columns where most values, but not enough for a number column, can be read as numbers (“像是数字的文本列”, text columns that look numeric), with up to three values that could not be read.
- Flag suspected total and subtotal rows: a row with a label such as 合计, 小计, 汇总, or Total (including the “East Total” and “East - Subtotal” rows of an Excel subtotal export) whose number in a numeric column equals the sum of the detail rows it covers (within 0.5%) is listed on the quality page and in reports, with the columns that matched and the rows they add up to. The quality page and reports list up to 20 such rows. When the same label appears in two or more rows of one column and fewer than half of them add up (a brand called Total, or task names that all contain 汇总), none of those rows is flagged. By default these rows still count in sums, averages, and outliers; they can be left out of the analysis on the quality page (next item).
- Leave suspected totals and the extra rows of complete duplicates out of the analysis: the quality page has a button for each kind, and either can be undone; these rows then stay out of the statistics and the cleaned table, and every place says how many rows are left out. The quality page, the problem rows, and the data quality part of the report then count only the rows in analysis too; the column types and which rows look like totals or duplicates are still judged on every row of the file (from v4.1.0, without the deleted rows). The Stats page says at the top how many such rows its numbers still contain, with a button to go and deal with them in the Checkup.
- List Excel formula error cells (#DIV/0!, #N/A, #REF!, #SPILL!, and so on) per field, with how many of each error and their file rows, on the quality page and in reports. They still count as missing values; the list of a field's missing rows says which ones were errors.
- Flag format inconsistencies on the quality page and in reports, without changing any result: a date column that mixes styles (Excel date cells, 2024-05-06, 2024/5/6, 2024.5.6, 2024年5月6日, and so on) with the rows not in the main style; constant columns whose non-missing values are all the same; and values written in more than one way — leading or trailing spaces, cells holding only invisible characters, and writings that differ only in full or half width, case, zero-width characters, or how many spaces sit between words (such as HD, ＨＤ, and hd); the most common writing of a group is its main writing and does not count (v3.4.0), and when two tie the whole group counts. The dates and the values written in more than one way have “查看” (view) to list their rows.
- See the problem rows: next to each count on the quality page, “查看” (view) lists the rows behind it — missing values, formula errors, and format problems per field, outliers per numeric field, complete duplicate rows by group (the first row of each group marked as kept), suspected total rows, every row of every duplicate ID value, suspected missing values per field and value (confirmed ones too), and CSV parse warnings. Each row shows its file row, a short note, and all original columns, with the problem cell highlighted and the file row opening that row on the Table page (v3.5.0), 50 rows a page, and a list to switch categories; “导出这一类” (export this category) writes every row of the category to CSV, with “文件行号” (file row) and “说明” (note) as the first two columns and the same BOM and formula-prefix neutralizing. The listed rows come from the same checks as the quality counts, use the rows in analysis (rows left out of the analysis are not listed).
- Read the Stats page, a card per column (v4.2.0): number columns have the total, average, median, lowest, highest, and distribution, and say so when the total includes a row that looks like a total, with the total without it; date columns have the first and last date and the rows per month; text columns count each value; ID columns show whether any repeat.
- For a workbook with more than one worksheet, the file names of the cleaned table, the change list, the problem rows, and the report add the worksheet name after the file name. Every CSV keeps the field order, has a UTF-8 BOM, and neutralizes spreadsheet-formula prefixes.
- Export the checkup as an HTML report (print it to PDF from the browser); it has no pictures or scripts and opens offline.

Detailed processing rules and data flows are documented in [Architecture](./docs/ARCHITECTURE.md).

## Screenshots

### Home

Drop a CSV or Excel file anywhere on the page, or start with the built-in sample data; the sample table shows the kinds of problems it finds.

![Unmess home page](./assets/home-en.png)

### Checkup

One number says how many rows need attention; the cards show each kind of problem, and a row number opens that cell in the table.

![Unmess Checkup](./assets/checkup-en.png)

### Changing the data

“Fix all…” on the Mixed date formats card: tick the writings to change, see what they become, and change them in one step that can be undone.

![Unmess changing many dates at once](./assets/data-en.png)

## Privacy

CSV and Excel parsing, checks, changes, statistics, exports, and report generation run locally in the browser. The application does not upload or store user files or generated reports. It does not send dataset contents to a third-party API or require an account.

The page loads pinned versions of PapaParse and SheetJS from the repository's own `vendor/` directory and verifies them with Subresource Integrity (SRI). It does not contact third-party CDN hosts, and uploaded file contents remain in the browser runtime. Because the libraries are hosted with the page, files you import can still be analyzed after the page has loaded, even without a network connection; the built-in sample data is fetched from the site and needs the connection.

## Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript
- [PapaParse 5.4.1](https://www.papaparse.com/) for CSV parsing
- [SheetJS 0.20.3](https://sheetjs.com/) for Excel workbook parsing

## Quick Start

### Use the Live Demo

1. Open the [Live Demo](https://wy-data-30.github.io/sheet-checkup/?lang=en).
2. Choose **Use sample data**, or upload a `.csv`, `.xlsx`, or `.xls` file.
3. Review the inferred field types, correct them only when needed, and use the analysis navigation to explore or export the results.

### Run Locally

Clone the repository and start a static server:

```bash
git clone https://github.com/wy-data-30/sheet-checkup.git
cd sheet-checkup
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

Opening `index.html` directly also works for file uploads, but a local server is recommended because some browsers restrict the sample-data `fetch()` request on `file://` pages.

## Testing and CI

The automated tests require Node.js 18 or later and use the built-in `node:test` runner without test dependencies.

Run the focused core data-processing suite:

```bash
npm test
```

Run the full import, export, report, boundary, and HTML integration regression suite:

```bash
npm run test:regression
```

[GitHub Actions CI](./.github/workflows/ci.yml) runs the full regression suite with Node.js 22 on every push and pull request. See the [Testing Guide](./docs/TESTING.md) for suite coverage and troubleshooting.

## Documentation

- [Architecture](./docs/ARCHITECTURE.md): architecture, state, import, field inference, checks, changes, statistics, and export data flows.
- [Testing Guide](./docs/TESTING.md): test commands, suite coverage, fixture guidance, and common failures.
- [Maintenance Guide](./docs/MAINTENANCE.md): core invariants, dependency updates, deployment, and troubleshooting.
- [Release Checklist](./docs/RELEASE_CHECKLIST.md): automated and manual checks used before publication.

### Project Structure

```text
.
├── index.html
├── style.css
├── parsing.js                   # Missing values, number and date parsing
├── profiling.js                 # Field type detection and field profiles
├── format.js                    # Display formatting, HTML escaping, interface language (L(), I18N_EN)
├── stats.js                     # Descriptive stats, IQR, numbers of the statistics cards
├── quality.js                   # Conversion failures, duplicates, ID duplicates, suspected totals, formula errors, missing rates, problem rows
├── app/                         # State, DOM map, refresh paths, and one file per page
├── edits.js                     # Changing the data: the changed table, undo / redo, checking again after a change
├── rules.js                     # The rules of batch steps: fix all, find and replace, standardize, fill, paste
├── importer.js                  # CSV / Excel import
├── report.js                    # Reports, CSV export, problem-row export, the cleaned table and the change list
├── script.js                    # Startup: self-check and event bindings (loads last)
├── vendor/                      # PapaParse, SheetJS and their licenses
├── examples/
│   ├── sample-orders-en.csv     # Loaded by "Use sample data" in English
│   └── sample-orders.csv        # Loaded by "使用示例数据" in Chinese
├── assets/
├── docs/
├── tests/                       # Tests and fixtures (tests/fixtures/examples/ holds the other sample CSVs, including the former sample-data.csv)
└── package.json
```

## Known Limitations

- Each import is limited to 25 MB, 100,000 data rows, and 200 columns.
- Parsing and analysis run on the browser main thread and may temporarily block the interface near the import limits, especially on mobile devices.
- Field inference is heuristic, and strict date parsing may require manual confirmation for ambiguous columns.
- Title, note, and blank rows above the header are skipped automatically; the header row is looked for within 10 rows starting at the first non-empty row. A row can be skipped when it holds a single text cell, or two text cells where one contains a colon (such as “制表日期：…”). When rows are skipped, the status bar and the reports state “表头在第 N 行” (the header is on row N).
- If no header row can be confirmed, the error message suggests removing the title rows; choosing the header row manually is not supported yet.
- Multi-row headers are not supported, and several tables on one worksheet are not supported.
- Suspected total rows still count in the statistics by default and can be left out of the analysis on the quality page. The button records the rows flagged at that moment: after a column type changes, a value is treated as blank, or the data changes, rows no longer flagged count again (the page says so), and they are left out again when they are flagged again (v4.2.0). Newly flagged rows are not left out automatically. Importing again counts every row. A label must be the whole cell, after removing spaces, trailing colons, and one trailing note in parentheses: up to 12 characters followed by 合计, 总计, 小计, 总和, 汇总, 累计 (or 合計, 總計, 小計, 總和, 匯總, 彙總, 累計), or Total, Totals, Grand Total, Subtotal, Sub-total, Sum in any case, or “a prefix of 1–40 characters + a space, hyphen, en dash, or colon + Total, Subtotal, Sub-total, Totals” (East Total, East - Subtotal, East Total (USD); the prefix can be any text, so Net Total and Order Total are labels too). Not recognized: 共计, 合共, （合计）, 合计（元）（含税）, 合计[元], 合计【元】; a prefix that is only a status word (已, 未, 不, 无, 無, 非, 待, 是否, 尚未, 暂未, 暂不, 暫未, 暫不), such as 已汇总; Total first, as in Total East, Total for East, Subtotal: East; Overall, Summary, Teetotal; Sub-total written with the hyphen U+2010; and a zero-width space in the middle of the word.
- When the same label (ignoring spaces and case) appears in two or more rows of one column and fewer than half of them add up, none of those rows is flagged, and the check runs again without them. This also drops real totals: in a group of three “Total” rows, a row that does add up is dropped with the other two. Dropping one group can make another group stop adding up and be dropped in turn, so groups are dropped in at most 3 rounds. A row is grouped by its first labelled cell only.
- A detail row that happens to carry a label can still hide a total: labelled rows that do not add up get one more check, only one, so a table whose first detail row has a label may flag its subtotals but miss the grand total.
- Some suspected totals only equal the one row above them (a subtotal of a single detail row, or a row labelled 汇总 in an hours or quantity column with few distinct values that happens to equal the row above), and may not be totals at all. The quality page and reports say “其中 N 行只等于上面一行，可能不是合计行，先点“查看”确认。” (N of them only equal the row above and may not be totals; check them with “查看” first); leaving the totals out leaves these out too, so check them first.
- Without an ID column that tells the rows apart (a column read as IDs), identical rows may still be different records, so the duplicate-row line asks to check them with “查看重复行” (view duplicate rows) first. This check is loose: an ID column with repeated values still counts as telling the rows apart as long as at least half of its values are distinct, and the duplicate-row line then no longer asks to check first.
- The header itself must still be unique and non-empty for every column that holds data, and Excel headers must be text cells; empty, headerless, protected, or structurally irregular worksheets may be rejected.
- Excel percentage formats are detected from the first 1,000 data rows below the header; other number formats such as currency are not read.
- ID duplicates compare values after trimming spaces, with case kept. Placeholder text such as N/A or — in an ID column is not treated as missing until it is confirmed on the quality page, so repeated unconfirmed placeholders are listed as duplicate values.
- Suspected missing values come from a fixed list and must match the whole cell (after trimming spaces and folding full-width characters); other text such as “缺考” or “未知” is not listed. Values that contain a zero-width space (U+200B) do not match.
- “无”, “暂无”, “-”, “/”, “NA”, “None”, “Unknown”, “TBD”, “?”, and “n.a.” (and none, NONE, unknown, UNKNOWN, tbd, N.A.) can also be real values, so they are not included when confirming all common values; from v3.3.0, None and none moved here from the common values. In accounting formats “-” usually means 0; check what the column means before confirming it.
- In reports, the note on these values is one sentence for the whole table, listing each spelling once; it still says “this column”, a known issue.
- Excel formula error cells (#N/A, #DIV/0!, and so on) are imported as missing values and listed under “公式错误单元格” (formula error cells), not among suspected missing values. Not listed: rows where every cell is an error (they are not imported), columns with no header and only errors, and errors in the header or title rows. In a CSV, “#DIV/0!” is plain text: it counts as a format problem in a numeric column, and #N/A is a suspected missing value.
- Numbers with units must be written as a whole cell of number, optional 万 / 亿, and optional unit. ￥2200元 (a currency sign and a unit), (2200元) (an accounting negative with a unit), 1.2 万 (a space before 万), and 2200元/件 are not read and still count as format problems. g, m, and 分 are not recognized as units, because they are ambiguous (4G / 5G, meters or minutes, points or cents); neither are single letters (h, s, d, k), in, or mi. 1.2K, 3.4M, $1.2M, 72°F, and 1,234.50 CR are not read.
- When one column mixes units, such as kg and 千克, kg and 克, or USD and EUR, nothing is converted between them and the whole column is not read by unit, even when only a few lb values are mixed into a kg column; the quality page says which units appeared and how often. If the values of such a column are also all different, it may be detected as an ID column; the conflict sentence says why.
- Currencies are not converted. A currency sign is not a unit: when one column mixes $900 and €900, both are read as plain numbers and added together, with no warning (as in earlier versions); 5,400 USD and $900 in one column are read in USD, not as a unit conflict.
- A field named in 万元 whose values are written like 1.2万 is still read in 元, as 12000.
- In accounting formats a “-” on its own usually means 0, but it is still listed as a suspected missing value and never read as 0. A currency sign followed only by a dash, such as “$-”, “€-”, or “￥-”, is read as 0, and “$(1,200.00)” as −1200; a dash after a currency code (“USD -”, “US$ -”) is not read as 0.
- Excel cells are read by their stored value: an ID shown as 001012 through a number format is checked and shown as 1012, and the number 1012 and the text 1012 count as the same ID.
- Format inconsistencies are only hints. Writings that differ in more than width, case, invisible characters, or spacing are not grouped: 华东 and 华东区, simplified and traditional characters (華东 and 华东), and 张 三 and 张三 (a space removed altogether) count as different values. Zero padding and a time part do not make a new date style (2024-5-6 and 2024-05-06 10:30 are both year-month-day). A number column with 1 and 1.0 is not a constant column. Case-sensitive IDs such as AbC and aBc are reported as written in more than one way.
- An Excel cell that holds only a time (formatted hh:mm) is a number cell and reads as the date 1899-12-31.
- An Excel date cell with a time (formatted yyyy-mm-dd hh:mm, for example) imports as its date only; the time is in neither the analysis nor any CSV export.
- Standardize does not rewrite percentages (50%) or scientific notation (1e3), and keeps dates written with a time (2024-05-06 10:30 or 3/5/2025 2:30 PM, for example) as they are; zero-width characters, full-width letters, and letter case are not unified.
- After Standardize, numbers read with a unit are plain numbers and the unit is not added to the header (“金额” stays “金额”, not “金额（元）”).
- The weekday of an English date is not checked: Tue, 6 May 2024 reads as 2024-05-06 (a Monday), and Standardize writes only the date, 2024-05-06; with an ordinal day, Wednesday, March 5th, 2025, the weekday is not checked either.
- A 12-hour time (2:30 PM, 2:30 p.m.) must follow a space: 2025-03-05T2:30 PM is not read.
- Two-digit years are read only with slashes (3/5/25, 03/05/25) and in Excel's 5-Mar-25; 3.5.25, 3-5-25, Mar 5, 25, 5 Mar 25, and Wed, 5-Mar-25 are not read. They follow Excel's cut-off: 00–29 are 2000–2029 and 30–99 are 1930–1999, so 1/1/30 is in 1930. 25/03/05, written year first, is read day first as 2005-03-25, and a version number written with slashes (such as 1/13/22) is read as a date. A column that mixes 3/5/25 and 3/5/2025 has mixed date formats; Standardize writes the four-digit year (3/5/25 → 2025-03-05).
- ID field names: the English number and no (including No.) count only as the last word of a field name (Order No and Invoice Number count, Number of employees and No Show do not); when the name has the separate word yes (Smoker Yes No), the final no does not count. A name such as Total Number is still detected as an ID column; click the small square before the column’s name to change it.
- When a date column’s day-month order rests only on cells that Standardize rewrites, the day-or-month-first cells written with a time lose what decided their order, and importing the exported file into this tool again may not read them as dates; the panel notes this under the column.
- The change list has one line per cell and no limit; the box before the download says so from 200,000 lines on. More than 1,048,575 lines do not fit on one Excel worksheet.
- When Excel opens an exported CSV directly, it drops leading zeros such as in 007 and loses the precision of numbers longer than 15 digits; the tool writes the original text.
- CSV row numbers count text lines, as a plain-text editor shows them; data rows, parse warnings, and errors all name the line where the record starts. When a cell contains a line break, Excel or WPS shows the records after it on lower row numbers than the tool reports.
- Problem rows can be viewed and exported on the quality page only; the report does not include the problem-row tables, and there is no view of all problem rows together.
- The English interface changes the words only; tables are read by the same rules in both languages. From v3.3.0, English total labels, units and currency codes, blank-looking values, AM/PM times, ordinal days, and two-digit years are read; total labels with Total first, 1.2K, and °F are still not read.
- Amounts written with "$" and thousands separators (such as $5,400.00) are read as plain numbers, so they are not pointed out on the Data quality page; Standardize writes them without the sign and separators.
- File names are cut to 80 characters before the date: only the original file name, the worksheet name (for a workbook with more than one worksheet), and the user's column or value in it are shortened, never the words the tool adds, so different exports of one file never share a name.
- A workbook with more than one worksheet keeps the file's contents (up to 25 MB) in the browser's memory while you analyze it, so that you can switch worksheets; they are released when you import another file, use the sample data or refresh the page, or when an import fails. Switching worksheets of an `.xls` file still reads the whole file, which is slower for a large file.
- Changing the data: deleted rows no longer count when the type of each column is decided and when totals are checked (v4.1.0), so a column may change its type after some rows are deleted, and the line over the table says why; on a large table deleting and restoring rows is slower for it. A date column keeps the day / month order it had at import, and changes do not change it: in a day/month/year column a new 01/13/2025 is a date not recognized. Changes live only in this page; refreshing or opening another file loses them, and nothing is stored in the browser. The exported Excel file has the data only: the original colors, formulas, and column widths are not carried over, and line breaks in cells become \n. Rows cannot be inserted or sorted, columns cannot be renamed, and cells cannot be selected by dragging. Steps such as Fix all and Find and replace work on the current table only and cannot be saved for the next one. Pasting from Excel has been tried; WPS has not.
- After a total row is left out of the analysis, a later change of the data (such as deleting a row above it) can make it no longer add up; then it no longer looks like a total and counts again, and it is written to the cleaned table. The Table page, the Stats page, and the export panel say so; to leave it out, delete that row.
- It checks and cleans up tables; it does not forecast, use machine learning, or answer questions with AI. The statistics only show roughly what the cleaned table looks like.
- Analysis results are not persisted; refreshing the page clears the current analysis.
- The third-party libraries are self-hosted in `vendor/`; upgrading them means replacing those files, their integrity values, and their license files.
- In print, a table with many columns can be cut off on the right: on upright A4 about 12 columns fit, depending on the content. Print it sideways, or export it and print from Excel.

## License

This project is licensed under the MIT License. See [LICENSE](./LICENSE).
