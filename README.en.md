# Unmess

> A privacy-first tool to clean up spreadsheet data: CSV and Excel files are checked in your browser, nothing is uploaded. Find the problems, fix them on the spot, and export a clean table.

Formerly Sheet Checkup (表格体检), and Smart Tabular Analyzer before that. The repository and the address of the site are still called sheet-checkup.

**Current release:** v4.9.1

## Language

English | [中文](./README.md)

## Live Demo

- **Live Demo:** [Open Unmess](https://wy-data-30.github.io/sheet-checkup/?lang=en)
- **Repository:** [github.com/wy-data-30/sheet-checkup](https://github.com/wy-data-30/sheet-checkup)

Open the demo and choose **Use sample data** to complete an analysis without preparing a file. The interface is in English or Chinese (see Interface Language below); in English the button loads `examples/sample-orders-en.csv`, in Chinese it loads `examples/sample-orders.csv`.

The sample is a fictional order list for the first half of 2026, 40 orders in 15 columns. Every kind of problem that a CSV can show is put in on purpose, each on a row of its own: 14 rows need attention, with a card for each of 8 kinds, and the rest is under “Also noticed”. Only formula errors are missing, because they come from Excel files. The two samples hold the same orders and quantities, in $ in English and in ¥ in Chinese. The customers are made up: the phone numbers use 555-01xx, which is kept for fiction (in the Chinese sample, a prefix given to no carrier), and the addresses are at `example.com`. The total and subtotal rows are counted by default, which inflates the totals and the averages; the Stats page says how many such rows it counted and what the total is without them.

## Interface Language

The interface is available in English and Chinese. The language follows the browser's first language (Chinese for any `zh` language, English otherwise); `?lang=en` or `?lang=zh` in the address takes precedence. Switch with the "中文" / "English" button at the top right of the upload page, or at the foot of the sidebar after a file is loaded; the switch keeps everything on the page (your changes, the places you kept as is, column types you changed, the open module, the findings you expanded, and the place you are at) and writes the language into the address. Nothing is stored.

Changing the language changes the words only: the same file gives the same numbers, rows, types, problem rows, order, and statistics in both languages. Reports, exported file names, and the columns the tool adds to CSV files follow the language at the moment of export.

## About

Unmess helps you check and clean up CSV and Excel tables. After you choose a file, the Checkup shows how many rows need attention and in which rows and cells. “Fix each” takes you to that cell in the table, where you can change it, delete rows, or remove columns; every step can be undone, and the table is checked again after each change. Then export the cleaned table (CSV or Excel) and the list of the changes. It also detects how each column reads (number, date, text, or ID) and gives statistics with a card per column and an HTML checkup report.

The project is a static website with no backend service, database, account system, or build step. It does not require fixed column names.

## Core Features

- Import CSV, `.xlsx`, and `.xls` files, including multi-sheet workbooks, Chinese field names and values, and CSV encoding options for Auto Detect, UTF-8, GBK, GB18030, and Western European (Windows-1252). For Excel cells formatted as percentages, the statistics are shown as percentages; the Table page and the CSV hold the number itself, such as 0.125. For a workbook with more than one worksheet, choose a worksheet when you upload it; while you analyze it, you can switch to another worksheet of the same file from the sidebar or the upload page without uploading it again.
- Open web pages and text files called .xls (v4.7.0): what many systems export as “Excel” is a web page, and stock-trading programs often export rows of text. Tables that differ are listed as worksheets, with their rows and first column names; a table cut into pages is joined again; column names kept in a table of their own are put on top of the rows; where a cell shows a rounded number, the number the file holds is read, and the loading note says how many. A web page without a table, an XML spreadsheet, and an encrypted file say what they are and what to do.
- Start from the Checkup (v3.4.0; before v4.4.0 there was a separate Data quality page): one number says how many rows need attention, and a bar and cards show where they are by kind — possible total or subtotal rows, duplicate rows, formula errors, numbers or dates not recognized, long numbers cut short (v4.6.0), values that may mean blank, mixed date formats, the same value written differently, and reading issues. Each card has a sample of file rows and values, a sentence, and three buttons: “Fix each” opens the first place on the Table page, “Fix all…” fixes the whole kind at once (long numbers cut short and reading issues can only be gone through one by one), and “Keep as is” says that you have looked and it can stay, so it is not reported again (v4.3.0); the row number of a sample opens its place there (v3.5.0). Every change can be undone, and “Handled” lists what was done and what was kept as is, with “Remind me again” to take that back. A row with several kinds of problems counts once, and places kept as is do not count. “Also noticed” lists things worth a look that do not need attention (garbled text, cells that may be mistyped, duplicate IDs, blank columns, blank cells, unusually high or low values, rows labelled as totals that do not add up, and so on), and each of them opens the Table page there (v3.5.1); the sidebar puts a dot in each kind’s colour after the columns with problems. With nothing to fix, the Checkup lists what was checked.
- Look closer without leaving the page (v4.4.0): under “Also noticed”, blank cells, unusually high or low values, and duplicate IDs can be expanded. Blanks show a bar per column with how many cells and what share; high or low values show a range per column, with the usual part and the values outside it; duplicate IDs show the rows of each value and whether whole rows match. “Fix” or “Check” beside a column goes to it in the table. When all of these are only on a total row or in duplicate rows, they do not expand: the line says they are gone once you deal with the card above.
- Skip title, note, and blank rows above the header automatically, and state in the status bar and reports which row the header was found on.
- Choose the header rows yourself (v4.5.0): when no header can be read, or the one that was read is wrong, click the row where the header starts and say whether it has one to four rows or none. Several rows are joined into one name per column.
- Describe CSV parse warnings (such as a row with fewer cells than the header) in the interface language with the file line they are on; the loading note says how many there are and how many lines they cover, and the “more data columns than the header” and “unclosed quote” errors name their line too. A file separated by semicolons, tabs, or bars that comes out as a single column gets a hint.
- See the whole file on the Table page (v3.5.0; called Data before v4.2.0): every row in file order, 50 rows a page, with the file row in the first column, the header row and the row column staying in place, and a box to go to a file row. A cell with a formula error shows its error, as the exported file does (v4.3.0). Opened from a card, a sample, or a line of “Also noticed” (v3.5.1), it goes from one problem to the next: a bar shows the kind of problem and which place you are at, the place has an outline, and the other places of the same kind are in a light tint of its color; opened from a card, each place can be changed there or kept with “Keep as is” (v4.3.0). A finding about whole columns marks the column instead (v3.5.1).
- Change the table on the Table page (v4.0.0): click a cell and type to change it (an input method for Chinese works too), and Enter saves it and goes to the next place; click ⋯ beside a row number, or right-click the number, to delete or restore the row (hold Shift or Ctrl to choose several), and ▾ beside a column name, or right-click the name, to remove or restore the column; every step can be undone and redone, and “N changes” lists them. After each change the table is checked again: the Checkup and the statistics count the changed table. Deleted rows stay in place, gray and struck through, and are left out of the analysis and the exports; removed columns are not checked, counted, or exported. On a table of more than 200,000 cells (rows × columns) changes wait until you click “Check again” or open the results. “How to” beside the table lists these, and the keyboard works too: Tab goes right and on to the next row, and Esc then Tab leaves the table (v4.2.0).
- Show only the rows with problems (v4.2.0): one button on the Table page lists just the rows that need attention (the same number as the Checkup), with each problem in its kind’s color. A repaired row stays where it is and says so instead of moving away; a paste that would change rows not shown is refused, with the reason.
- Change many cells at once (v4.1.0); each time is one step, undone as a whole:
  - **Fix all**: on a card, click “Fix all…”. Every writing of that kind has a line: tick the ones to change and type what they become, see the result in the table first, then apply it. Of duplicate rows each group keeps its first row; possible totals are deleted together.
  - **Find and replace, Standardize, Fill blanks from the cell above**: click ▾ beside a column name and choose from the menu. Standardize writes dates as YYYY-MM-DD, takes units, 万/亿, full-width characters, thousands separators, and currency signs off numbers, and trims text; from the top of the Table page it can do several columns together.
  - **Select a block** (v4.8.0): drag, or hold Shift and click or use the arrow keys, to select rows and columns, then fill them with one value, copy, or clear them; a block can run over pages, and while only the rows with problems are shown it holds just those rows. Deleted rows and removed columns are not changed.
  - **Paste**: copy rows and columns in Excel, select a cell, and press Ctrl+V; Ctrl+C copies the selected cell or block, and it can be pasted back into Excel. One copied cell fills the whole selected block; rows past the end of the table are added at the end (v4.8.0), and columns past the right edge are not pasted.
  - **Keys as in Excel** (v4.8.1): the cells you copied have a moving dashed frame, and Esc removes it; an arrow key after typing keeps the text and moves on; Enter after a run of Tabs goes to the next row, under the cell you began at; Ctrl+arrow jumps to the edge, and with Shift selects on the way; Ctrl+A selects all; Ctrl+D fills down; under a selected block of numbers are their sum, average, and count (not for whole rows, nor for columns whose names give different units, v4.9.0); Ctrl+S opens the export. Values such as 007 and 18-digit numbers no longer change when pasted into Excel (up to 200,000 cells at a time).
  - **The mouse as in Excel** (v4.9.0): click a row number or a column name to select all of it, drag or hold Shift for several; right-click cells for cut, copy, copy with column names, paste, fill, clear, and delete rows (Shift + right-click is the browser’s own menu); drag a name’s right edge for its width, or double-click it to fit. On a touch screen a tap on a number or a name opens its menu, as before.
  - **Cut** (v4.9.0): Ctrl+X, then paste; the old cells are cleared only once they are pasted in this table, both in one step. Cells with no place there stay where they were, and after Esc or another change it is only pasted, and says so.
  - **The corner square** (v4.9.0): drag it down to fill. One cell is copied; two or more that go up or down evenly count on (1, 2 → 3, 4; `A9` → `A10`; dates by day or by month), and one click turns one into the other; Esc while you drag fills nothing. A double-click fills down to the next cell that is not blank.
  - “Fix all…” leaves the places kept as is alone, and every cell of a total row kept as is; find and replace, standardize, fill, and paste change them (v4.3.0). Deleted rows are not changed (except by a paste). More than 200,000 cells asks first, and one step changes at most 3,000,000.
- Search the whole table (v4.9.0): Ctrl+F on the Table page finds text on every page and in the column names, in any case, says which one you are at and how many there are, and Enter goes on. “Replace…” takes the text to find and replace; Ctrl+F pressed again in the box is the browser’s own search.
- See what a column has already (v4.9.0): while you type in a text column, its writings and how many cells have each are listed under the cell; click one, or press Alt+↓, so that one value does not get two writings.
- Rename a column (v4.8.0): double-click its name, or click the ▾ beside it and choose “Rename column…”. The page, the report, and the exports use the new name, and the change list has the original one; how the column is read does not change.
- Add rows at the end (v4.8.0): the last page ends with a blank row; just type in it. An added row has no file row, so it is called “New 1”, “New 2”, and it is checked, counted, and exported like any other.
- Export the cleaned table (v4.0.0): what you see on the Table page is what you get: the changed table without the deleted rows and the removed columns, as CSV or Excel (number columns are numbers, date columns are dates, and the column widths fit the content; a column with numbers that start with 0, such as 02139 or 001, is written as text, so no 0 is lost, v4.3.0), and the list of the changes, each with where it came from (by hand, paste, fix all, find and replace, standardize, or fill blanks). All three files are under Export at the top right (v4.2.0): the cleaned table, the change list, and the checkup report, each with its file name and size; Download starts at once. With changes not exported yet, choosing another file, dropping one, using the sample data, or switching sheets asks first, and the browser warns before the page is closed.
- Summarize the dataset size, field composition, missing values, and duplicate rows.
- Detect whether each column is numbers, dates, text, or IDs. When that is wrong, click the small square before the column’s name and choose another, or “Not checked”; it takes effect at once and can be changed back with one click (v4.2.0).
- Report missing values and rates, complete duplicate rows, IQR-based numeric outliers, and values that cannot be converted to numbers or dates, listed in the report with up to three samples per field and counted on the statistics cards.
- Check ID columns for duplicate values: “Also noticed” and reports list up to 10 duplicate values per field; the report says how often each appears, the file rows it appears on (the Excel row, or the CSV line where the record starts), and how many of those rows are identical. ID columns whose values mostly repeat, such as a user ID in an event log, get a short note in the report instead of a list.
- Recognize columns of codes (v4.6.0): phone, identity card, bank card, tracking and order numbers, postcodes, and area codes are read as IDs or text when both the name and the cells look like it, so they are never added up or averaged, and they stay text in the Excel export.
- Find long numbers cut short by a spreadsheet program (v4.6.0): written as `7.73108E+18`, or with every digit after the 15th turned into 0. The lost digits cannot be restored; the card says which cells to take from the source again.
- Find mixed currencies and percentages (v4.6.0): when a column is mostly in ¥ with a few cells in $, or mostly percents with a few cells that have no %, statistics leave those few out and the card says why; with no main one, the column has no total, and the Checkup says so.
- Find garbled text (v4.6.0): where the original can be told, as with `åŒ—äº¬` for 北京, “Restore…” puts it right in one step that can be undone; where the characters are lost, it says so.
- Point out cells that may be mistyped (v4.6.0): a phone number, postcode, or identity number of another length than the rest, a date many years from the others, and an email address that is not one. These are hints only.
- Find values such as N/A, NULL, or — that are often written for “no data” (values that may mean blank): the card shows samples, and reports list each one per field with its count and file rows. The tool never treats them as blank by itself: on the Checkup, “Fix all…” clears them at once, and “Keep as is” leaves them as they are. When a column is read as text because it has too many of them, “Read as numbers” appears after they are kept (v4.3.0).
- Read numbers written with a unit, 万 / 亿, or full-width digits, column by column: a column of amounts such as 2200元 is read in 元 (yuan), 1.2万 is read as 12000 and 3亿 as 300000000, and full-width digits such as １２３ are read as 123. The recognized units are 元; kg, 克, 千克, 公斤, 斤, 吨; 件, 个, 箱, 台, 人, 次; 秒, 分钟, 小时, 天; 米, cm, mm, km; and 岁 (Latin letters in any case). English units and currency codes (v3.3.0): USD, EUR, GBP, JPY, CNY (RMB), CAD, AUD, HKD, CHF, INR, SGD; pcs (pc, piece, pieces), units (unit); lb (lbs), oz; hours (hour, hrs, hr), minutes (minute, mins, min), days (day), weeks (week), months (month), years (year, yrs, yr); miles (mile), ft (feet). Singular, plural and abbreviation are one unit, shown by the name before the parentheses; an English unit may end with a dot (5 lbs.); a currency code may also come before the number, so "200 USD", "USD 200" and "US$200" are all read in USD. Statistics and reports show the unit after the column name, such as “金额（元）”; the Table page and exported CSV files keep the original text. The report lists which number columns were read this way (a column of another type is listed only when its units conflict, to say why it could not be read as numbers) and points out text columns where most values, but not enough for a number column, can be read as numbers, with up to three values that could not be read.
- Flag suspected total and subtotal rows: a row with a label such as 合计, 小计, 汇总, or Total (including the “East Total” and “East - Subtotal” rows of an Excel subtotal export) whose number in a numeric column equals the sum of the detail rows it covers (within 0.5%) gets a card on the Checkup, which says which rows it adds up and that statistics count it twice. Reports list up to 20 such rows, with the columns that matched and the rows they add up to. When the same label appears in two or more rows of one column and fewer than half of them add up (a brand called Total, or task names that all contain 汇总), none of those rows is flagged; from v4.6.0, rows whose whole cell is such a label and whose other text cells are mostly blank are listed as labelled totals that do not add up. By default these rows still count in sums, averages, and outliers, until they are deleted or kept with “Keep as is” (next item).
- To keep a total row in the table, click “Keep as is” (v4.3.0): the row stays on the Table page and in the exported table, but the statistics, the Checkup, and the quality checks do not count it, and its row number says “Not in stats”. For duplicate rows, “Keep as is” only stops the reminder; they still count. While a total row has not been dealt with, the statistics card names the row and gives the number without it.
- List Excel formula error cells (#DIV/0!, #N/A, #REF!, #SPILL!, and so on) per field, with how many of each error and their file rows, on a card and in reports. They still count as missing values; the list of a field's missing rows says which ones were errors.
- Flag format inconsistencies, without changing any result: a date column that mixes styles (Excel date cells, 2024-05-06, 2024/5/6, 2024.5.6, 2024年5月6日, and so on) with the rows not in the main style; constant columns whose non-missing values are all the same; and values written in more than one way — leading or trailing spaces, cells holding only invisible characters, and writings that differ only in full or half width, case, zero-width characters, how many spaces sit between words, or a space between Chinese characters (v4.6.0) (such as HD, ＨＤ, and hd, or 张 三 and 张三); the most common writing of a group is its main writing and does not count (v3.4.0), and when two tie the whole group counts. Dates and values written in more than one way have a card each, constant columns are under “Also noticed”, and reports have all three.
- Go through the problem rows by kind: once a card or a finding has opened the Table page, the list on the bar switches to another kind — blank cells, formula errors, numbers or dates not recognized, and long numbers cut short per field, high or low values per number column, duplicate rows, possible totals, every row of every duplicate ID value, garbled text, cells that may be mistyped, values that may mean blank per field and value, and reading issues. The rows come from the same checks as the counts on the cards and in the report, and leave out the deleted rows and the total rows kept as is.
- Export rows (v4.4.0; before, a button on the quality page): some blanks can only be filled in by asking someone else. “Export rows” on the bar saves the rows it is going through as a CSV: each row once, with the file row and a note first, then all the row’s own columns, with the same BOM and formula-prefix neutralizing.
- Read the Stats page, a card per column (v4.2.0): number columns have the total, average, median, lowest, highest, and distribution, and say so when the total includes a row that looks like a total, with the total without it; date columns have the first and last date and the rows per month; text columns count each value; ID columns show whether any repeat.
- For a workbook with more than one worksheet, the file names of the cleaned table, the change list, the problem rows, and the report add the worksheet name after the file name. Every CSV keeps the field order, has a UTF-8 BOM, and neutralizes spreadsheet-formula prefixes.
- Export the checkup as an HTML report (print it to PDF from the browser); it has no pictures or scripts and opens offline.

Detailed processing rules and data flows are documented in [Architecture](./docs/ARCHITECTURE.md).

## Screenshots

### Home

Drop a CSV or Excel file anywhere on the page, or start with the built-in sample data; the sample table shows the kinds of problems it finds.

![Unmess home page](./assets/home-en.png)

### Checkup

One number says how many rows need attention; the cards show each kind of problem, and a row number opens that cell in the table. Further down, “Also noticed” expands blank cells, high or low values, and duplicate IDs into bars, ranges, and lists.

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
- [PapaParse 5.7.2](https://www.papaparse.com/) for CSV parsing
- [SheetJS 0.20.3](https://sheetjs.com/) for Excel workbook parsing

## Quick Start

### Use the Live Demo

1. Open the [Live Demo](https://wy-data-30.github.io/sheet-checkup/?lang=en).
2. Choose **Use sample data**, or upload a `.csv`, `.xlsx`, or `.xls` file.
3. Review the inferred field types, correct them only when needed, use the navigation at the top to look at the results, and Export at the top right to download them.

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

Opening `index.html` by double-clicking it does not work: the browser blocks the two libraries on `file://` pages, so no file can be read. Use a local server.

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
├── header.js                    # Header rows, column names, notes under a table, CSV encoding
├── checks.js                    # Columns of codes, long numbers cut short, garbled text, cells that may be mistyped
├── profiling.js                 # Field type detection and field profiles
├── format.js                    # Display formatting, HTML escaping, interface language (L(), I18N_EN)
├── stats.js                     # Descriptive stats, IQR, numbers of the statistics cards
├── quality.js                   # Conversion failures, duplicates, ID duplicates, suspected totals, formula errors, missing rates, problem rows
├── app/                         # State, DOM map, refresh paths, and one file per page
├── edits.js                     # Changing the data: the changed table, undo / redo, checking again after a change
├── kept.js                      # The places kept as is
├── rules.js                     # The rules of batch steps: fix all, find and replace, standardize, fill, paste
├── webpage.js                   # Web pages and text files saved as .xls
├── importer.js                  # CSV / Excel import
├── report.js                    # Reports, CSV export, problem-row export, the cleaned table and the change list
├── script.js                    # Startup: self-check and event bindings (loads last)
├── vendor/                      # PapaParse, SheetJS and their licenses
├── examples/
│   ├── sample-orders-en.csv     # Loaded by "Use sample data" in English
│   └── sample-orders.csv        # Loaded by "使用示例数据" in Chinese
├── assets/
├── docs/
├── tests/                       # Tests and fixtures (tests/fixtures/examples/ holds the other sample CSVs, including those the button loaded before)
└── package.json
```

## Known Limitations

- Each import is limited to 25 MB, 100,000 data rows, and 200 columns.
- Parsing and analysis run on the browser main thread and may temporarily block the interface near the import limits, especially on mobile devices.
- Field inference is heuristic, and strict date parsing may require manual confirmation for ambiguous columns.
- Title, note, and blank rows above the header are skipped automatically; the header row is looked for within 10 rows starting at the first non-empty row. A row can be skipped when it holds a single text cell, or two text cells where one contains a colon (such as “制表日期：…”). When rows are skipped, the status bar and the reports state “The header is on row N”.
- Headers of more than one row are not read automatically; you choose the rows (v4.5.0), up to four. Several tables on one worksheet are not supported.
- Of a web page saved as .xls only the text is read (v4.7.0), not its colors, formats, or formulas, nor titles outside the table. XML spreadsheets, single-file web pages (MHTML), and encrypted .xls files are not read; save them as .xlsx in Excel first. At most 200 tables of a page are listed.
- Suspected total rows still count in the statistics by default, until you click “Keep as is” (v4.3.0). What is remembered is the label of the row, not its numbers: when a later change makes it no longer add up, it still does not count; type over the label, and it counts as an ordinary row again. Newly flagged rows need their own click. Importing again starts over. A label must be the whole cell, after removing spaces, trailing colons, and one trailing note in parentheses: up to 12 characters followed by 合计, 总计, 小计, 总和, 汇总, 累计 (or 合計, 總計, 小計, 總和, 匯總, 彙總, 累計), or Total, Totals, Grand Total, Subtotal, Sub-total, Sum in any case, or “a prefix of 1–40 characters + a space, hyphen, en dash, or colon + Total, Subtotal, Sub-total, Totals” (East Total, East - Subtotal, East Total (USD); the prefix can be any text, so Net Total and Order Total are labels too). Not recognized: 共计, 合共, （合计）, 合计（元）（含税）, 合计[元], 合计【元】; a prefix that is only a status word (已, 未, 不, 无, 無, 非, 待, 是否, 尚未, 暂未, 暂不, 暫未, 暫不), such as 已汇总; Total first, as in Total East, Total for East, Subtotal: East; Overall, Summary, Teetotal; Sub-total written with the hyphen U+2010; and a zero-width space in the middle of the word.
- When the same label (ignoring spaces and case) appears in two or more rows of one column and fewer than half of them add up, none of those rows is flagged, and the check runs again without them. This also drops real totals: in a group of three “Total” rows, a row that does add up is dropped with the other two. Dropping one group can make another group stop adding up and be dropped in turn, so groups are dropped in at most 3 rounds. A row is grouped by its first labelled cell only.
- A detail row that happens to carry a label can still hide a total: labelled rows that do not add up get one more check, only one, so a table whose first detail row has a label may flag its subtotals but miss the grand total.
- Some suspected totals only equal the one row above them (a subtotal of a single detail row, or a row labelled 汇总 in an hours or quantity column with few distinct values that happens to equal the row above), and may not be totals at all. The card asks to check them first, and reports say that N of them only equal the row above and may not be totals (v4.4.0); “Keep as is” on the card takes these out of the statistics too, so check them first.
- Without an ID column that tells the rows apart (a column read as IDs), identical rows may still be different records, so look at them with “Fix each” before deleting any, and choose “Keep as is” when they belong. The line at the top of the Stats page mentions duplicate rows only when there is such an ID column. This check is loose: an ID column with repeated values still counts as telling the rows apart as long as at least half of its values are distinct.
- The header itself must still be unique and non-empty for every column that holds data, and Excel headers must be text cells; empty, headerless, protected, or structurally irregular worksheets may be rejected.
- Excel percentage formats are detected from the first 1,000 data rows below the header; other number formats such as currency are not read.
- ID duplicates compare values after trimming spaces, with case kept. Placeholder text such as N/A or — in an ID column does not count as missing, so when it is repeated it is listed as a duplicate value; once cleared, it is not.
- Suspected missing values come from a fixed list and must match the whole cell (after trimming spaces and folding full-width characters); other text such as “缺考” or “未知” is not listed. Values that contain a zero-width space (U+200B) do not match.
- “无”, “暂无”, “-”, “/”, “NA”, “None”, “Unknown”, “TBD”, “?”, and “n.a.” (and none, NONE, unknown, UNKNOWN, tbd, N.A.) can also be real values, so they do not count as needing attention: they are listed under “Also noticed” only, where “Fix all…” lists just these spellings with none ticked (v4.4.0); find and replace works too. In accounting formats “-” usually means 0; check what the column means before clearing it.
- In reports, the note on these values is one sentence for the whole table, listing each spelling once; it still says “this column”, a known issue.
- Excel formula error cells (#N/A, #DIV/0!, and so on) are imported as missing values and listed under “Formula errors”, not among suspected missing values. Not listed: rows where every cell is an error (they are not imported), columns with no header and only errors, and errors in the header or title rows. In a CSV, “#DIV/0!” is plain text: it counts as a format problem in a numeric column, and #N/A is a suspected missing value.
- Numbers with units must be written as a whole cell of number, optional 万 / 亿, and optional unit. ￥2200元 (a currency sign and a unit), (2200元) (an accounting negative with a unit), 1.2 万 (a space before 万), and 2200元/件 are not read and still count as format problems. g, m, and 分 are not recognized as units, because they are ambiguous (4G / 5G, meters or minutes, points or cents); neither are single letters (h, s, d, k), in, or mi. 1.2K, 3.4M, $1.2M, 72°F, and 1,234.50 CR are not read.
- When one column mixes units, such as kg and 千克, or kg and 克, nothing is converted between them and the whole column is not read by unit, even when only a few lb values are mixed into a kg column; “Also noticed” says which units appeared and how often. If the values of such a column are also all different, it may be detected as an ID column; the conflict sentence says why.
- Currencies are not converted, and a currency or % that is only in the Excel cell format is not seen, only what is written in the cell (v4.6.0). A cell with no currency counts as being in the column’s own: a column of plain numbers with a single €9 is still added up. 5,400 USD and $900 are the same currency and are read in USD.
- A field named in 万元 whose values are written like 1.2万 is still read in 元, as 12000.
- In accounting formats a “-” on its own usually means 0, but it is still listed as a suspected missing value and never read as 0. A currency sign followed only by a dash, such as “$-”, “€-”, or “￥-”, is read as 0, and “$(1,200.00)” as −1200; a dash after a currency code (“USD -”, “US$ -”) is not read as 0.
- Excel cells are read by their stored value: an ID shown as 001012 through a number format is checked and shown as 1012, and the number 1012 and the text 1012 count as the same ID.
- Format inconsistencies are only hints. Writings that differ in more than width, case, invisible characters, or spacing are not grouped: 华东 and 华东区, and simplified and traditional characters (華东 and 华东) count as different values; a space between Chinese characters does not make a difference (v4.6.0), while one between English words does. Zero padding and a time part do not make a new date style (2024-5-6 and 2024-05-06 10:30 are both year-month-day). A number column with 1 and 1.0 is not a constant column. Case-sensitive IDs such as AbC and aBc are reported as written in more than one way.
- Garbled column names are not checked, and Western European text misread as Chinese (`Caf茅`) or misread Korean and Russian are not recognized (v4.6.0). A large file that is garbled throughout takes noticeably longer to import.
- Long numbers cut short are inferred (v4.6.0): 16-digit codes that all end in 0 cannot be told from cut ones and are reported; when only a few cells of a column such as tracking numbers have zeros after the 15th digit and the rest are intact, they are not found, as at least nine in ten must have them (cells written as `7.73108E+18` are found however few); a few cells are found in identity and bank card columns, but about one in ten cut numbers there still passes its check digit and is missed.
- A column whose name says nothing and whose cells are all whole numbers of 15 digits or more is read as IDs, and so is a pivot table’s column named 手机 or 电话 that holds quantities of just that length (v4.6.0). Change the type when that is wrong.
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
- The exported Excel file keeps leading zeros (a column with numbers such as 02139 or 001 is written as text, so convert it to numbers before adding it up in Excel, v4.3.0). When Excel opens an exported CSV directly, it still drops them, and it loses the precision of numbers longer than 15 digits; the tool writes the original text in the CSV.
- Paste in the right-click menu needs the browser’s permission to read the clipboard; Ctrl+V does not (v4.9.0). The corner square fills down only and does not count on in decimals; days, months, quarters, and hours that would run past their end are copied instead (after 12月 comes no 13月, v4.9.1); one date is copied, not counted on as in Excel. Cells cut here are not cleared when they are pasted in another program.
- CSV row numbers count text lines, as a plain-text editor shows them; data rows, parse warnings, and errors all name the line where the record starts. When a cell contains a line break, Excel or WPS shows the records after it on lower row numbers than the tool reports.
- Problem rows are viewed one by one and exported on the Table page; the report does not include them. Blank lines with a reading issue that were not imported are not in the table, so they cannot be opened or exported and only count in the loading note. An expanded duplicate ID lists at most 10 values; “View one by one” goes through all the rows.
- The English interface changes the words only; tables are read by the same rules in both languages. From v3.3.0, English total labels, units and currency codes, blank-looking values, AM/PM times, ordinal days, and two-digit years are read; total labels with Total first, 1.2K, and °F are still not read.
- Amounts written with "$" and thousands separators (such as $5,400.00) are read as plain numbers, so the Checkup does not point them out; Standardize writes them without the sign and separators.
- File names are cut to 80 characters before the date: only the original file name, the worksheet name (for a workbook with more than one worksheet), and the user's column or value in it are shortened, never the words the tool adds, so different exports of one file never share a name.
- A workbook with more than one worksheet keeps the file's contents (up to 25 MB) in the browser's memory while you analyze it, so that you can switch worksheets; they are released when you import another file, use the sample data or refresh the page, or when an import fails. Switching worksheets of an `.xls` file still reads the whole file, which is slower for a large file.
- Changing the data: deleted rows no longer count when the type of each column is decided and when totals are checked (v4.1.0), so a column may change its type after some rows are deleted, and the line over the table says why; on a large table deleting and restoring rows is slower for it. A date column keeps the day / month order it had at import, and changes do not change it: in a day/month/year column a new 01/13/2025 is a date not recognized. Changes live only in this page; refreshing or opening another file loses them, and nothing is stored in the browser. The exported Excel file has the data only: the original colors, formulas, and column widths are not carried over, and line breaks in cells become \n. Rows can only be added at the end, not inserted in between, and cannot be sorted; on a touch screen a block of cells cannot be selected (v4.8.0). Steps such as Fix all and Find and replace work on the current table only and cannot be saved for the next one. Pasting from Excel has been tried; WPS has not.
- It checks and cleans up tables; it does not forecast, use machine learning, or answer questions with AI. The statistics only show roughly what the cleaned table looks like.
- Analysis results are not persisted; refreshing the page clears the current analysis.
- The third-party libraries are self-hosted in `vendor/`; upgrading them means replacing those files, their integrity values, and their license files.
- In print, a table with many columns can be cut off on the right: on upright A4 about 12 columns fit, depending on the content. Print it sideways, or export it and print from Excel.

## License

This project is licensed under the MIT License. See [LICENSE](./LICENSE).
