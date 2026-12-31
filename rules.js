// 批量处理的规则：一步的 source 和 rule（纯 JSON，{ v: 1, kind, … }）、applyTableStep() 用的校验、
// 每一种规则在“这一步之前的表”上的重算（computeRuleStep()，只读 getCurrentTable() 的显示值、用户的设置和导入时
// 固定的东西，返回 { cells, rows }，不改 state）、一起改各类面板的数据（从当前的检查结果做出面板的行、处数、
// 建议值、默认勾不勾和说明；处数和要改的格都由规则算出），以及粘贴的剪贴板解析。范围：删掉的行不改，
// 去掉的列拒绝，不进统计的合计行照改；粘贴按位置，删掉的行照填。

const RULE_VERSION = 1;
const RULE_SOURCES = Object.freeze(["typed", "paste", "batch", "replace", "standardize", "fill"]);
// The keys each kind has besides v and kind.
const RULE_KIND_KEYS = Object.freeze({
  placeholder: ["field", "keys"],
  formulaError: ["field", "errors"],
  mapValues: ["field", "pairs"],
  writings: ["field", "trim", "invisible", "pairs"],
  dates: ["field", "from", "to", "pad", "dropTime"],
  deleteRepeated: [],
  deleteTotals: [],
  replace: ["fields", "find", "with", "whole", "matchCase"],
  standardize: ["fields"],
  fillDown: ["field"],
  list: ["rules"]
});
const RULE_ROW_KINDS = new Set(["deleteRepeated", "deleteTotals"]);
const RULE_KINDS_BY_SOURCE = Object.freeze({
  batch: new Set(["placeholder", "formulaError", "mapValues", "writings", "dates", "deleteRepeated", "deleteTotals", "list"]),
  replace: new Set(["replace"]),
  standardize: new Set(["standardize"]),
  fill: new Set(["fillDown"])
});
// The date styles a date can be written back in (the main writing's own); any other main writing makes the
// whole column YYYY-MM-DD ("iso").
const RULE_WRITABLE_DATE_STYLES = new Set(["ymdDash", "ymdSlash", "ymdDot", "chinese"]);
const RULE_ISO = "iso";
const RULE_DATE_STYLE_KEYS = new Set(["excelCell", "ymdDash", "ymdSlash", "ymdDot", "chinese", "dmy", "mdy", "dayMonthSame", "english", "yearOnly", "twoDigitYear"]);
const RULE_INVISIBLE = new RegExp(`[${INVISIBLE_CHARACTER_CLASS}]`, "g");

// ---- 校验 ----

// Whether a value is plain JSON (strings, finite numbers, booleans, null, arrays, plain objects) that a
// JSON round trip gives back unchanged.
function isPlainRuleJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value) && !Object.is(value, -0);
  if (Array.isArray(value)) return value.every(isPlainRuleJson);
  if (typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return false;
  return Object.keys(value).every((key) => value[key] !== undefined && isPlainRuleJson(value[key]));
}

function hasExactRuleKeys(object, keys) {
  const own = Object.keys(object);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(object, key));
}

function isLiveRuleField(field) {
  return typeof field === "string" && state.fields.includes(field) && !state.droppedFields.has(field);
}

const isRuleText = (value) => typeof value === "string";
const isRuleTextPair = (pair) => Array.isArray(pair) && pair.length === 2 && pair.every(isRuleText);

// One rule (not a list): its keys and their values.
function isValidSingleRule(rule) {
  if (!rule || typeof rule !== "object" || Array.isArray(rule) || rule.v !== RULE_VERSION) return false;
  const keys = RULE_KIND_KEYS[rule.kind];
  if (!keys || rule.kind === "list" || !hasExactRuleKeys(rule, ["v", "kind", ...keys])) return false;
  switch (rule.kind) {
    case "placeholder":
      return isLiveRuleField(rule.field) && Array.isArray(rule.keys) && rule.keys.length > 0
        && rule.keys.every((item) => item && typeof item === "object" && hasExactRuleKeys(item, ["key", "to"]) && placeholderTier(item.key) !== "" && isRuleText(item.to));
    case "formulaError":
      return isLiveRuleField(rule.field) && Array.isArray(rule.errors) && rule.errors.length > 0
        && rule.errors.every((item) => item && typeof item === "object" && hasExactRuleKeys(item, ["error", "to"]) && isRuleText(item.error) && item.error !== "" && isRuleText(item.to));
    case "mapValues":
      return isLiveRuleField(rule.field) && Array.isArray(rule.pairs) && rule.pairs.length > 0 && rule.pairs.every(isRuleTextPair);
    case "writings":
      return isLiveRuleField(rule.field) && typeof rule.trim === "boolean" && typeof rule.invisible === "boolean"
        && Array.isArray(rule.pairs) && rule.pairs.every(isRuleTextPair) && (rule.trim || rule.invisible || rule.pairs.length > 0);
    case "dates":
      return isLiveRuleField(rule.field) && Array.isArray(rule.from) && rule.from.length > 0 && rule.from.every((key) => RULE_DATE_STYLE_KEYS.has(key))
        && (RULE_WRITABLE_DATE_STYLES.has(rule.to) || rule.to === RULE_ISO) && typeof rule.pad === "boolean" && typeof rule.dropTime === "boolean";
    case "deleteRepeated":
    case "deleteTotals":
      return true;
    case "replace":
      return (rule.fields === null || (Array.isArray(rule.fields) && rule.fields.length > 0 && rule.fields.every(isLiveRuleField) && new Set(rule.fields).size === rule.fields.length))
        && isRuleText(rule.find) && rule.find !== "" && isRuleText(rule.with) && typeof rule.whole === "boolean" && typeof rule.matchCase === "boolean";
    case "standardize":
      return (rule.fields === null || (Array.isArray(rule.fields) && rule.fields.length > 0 && rule.fields.every(isLiveRuleField) && new Set(rule.fields).size === rule.fields.length));
    case "fillDown":
      return isLiveRuleField(rule.field);
    default:
      return false;
  }
}

// The check applyTableStep() makes first: typed and paste carry no rule; any other source a
// rule of its own kinds, plain JSON, every field there and not removed; a rule that deletes rows only on
// deleteRows, one that changes cells only on cells.
function validateStepRule(input) {
  const source = input.source === undefined ? "typed" : input.source;
  const rule = input.rule === undefined ? null : input.rule;
  if (!RULE_SOURCES.includes(source)) return false;
  if (source === "typed" || source === "paste") return rule === null;
  if (rule === null || !isPlainRuleJson(rule) || !RULE_KINDS_BY_SOURCE[source].has(rule.kind)) return false;
  let rules = [rule];
  if (rule.kind === "list") {
    if (rule.v !== RULE_VERSION || !hasExactRuleKeys(rule, ["v", "kind", "rules"]) || !Array.isArray(rule.rules) || !rule.rules.length) return false;
    rules = rule.rules;
  }
  if (!rules.every((item) => isValidSingleRule(item) && RULE_KINDS_BY_SOURCE[source].has(item.kind))) return false;
  const deletes = rules.map((item) => RULE_ROW_KINDS.has(item.kind));
  if (deletes.some((value) => value !== deletes[0])) return false;
  return deletes[0] ? input.kind === "deleteRows" : input.kind === "cells";
}

// ---- 重算 ----

function ruleCellText(value) {
  return value === null || value === undefined ? "" : String(value);
}

// Calls visit(index, row) for every row of the table as shown but the deleted ones.
function forEachRuleRow(rows, visit) {
  for (let index = 0; index < rows.length; index += 1) {
    if (!state.deletedRows.has(index)) visit(index, rows[index]);
  }
}

function listRuleFields(fields) {
  return (fields === null ? state.fields : fields).filter((field) => !state.droppedFields.has(field));
}

// The formula error a shown row's cell still has (an unchanged cell of a row imported with it), or "".
function ruleFormulaErrorOf(row, field) {
  const errors = state.sourceFormulaErrors.get(row);
  return (errors && errors[field]) || "";
}

// The date style of a shown cell: an Excel date cell first, or a text written as one on
// export in such a column (the same isDateCellText() as forEachDateStyle()), else dateStyleOf().
function ruleDateStyleOf(row, field, value, strategy) {
  if (state.sourceDateCells.get(row)?.[field] || isDateCellText(field, value)) return DATE_STYLE_EXCEL_CELL;
  return dateStyleOf(value, strategy);
}

// The parts of a year-first or Chinese date text: [month text, day text], or null.
function ruleDateParts(raw) {
  const chinese = matchChineseDate(raw);
  if (chinese) return [chinese[2], chinese[3]];
  const yearFirst = matchYearFirstDate(raw);
  return yearFirst ? [yearFirst[3], yearFirst[4]] : null;
}

// A date written in a style; pad: two-digit month and day. "iso" is YYYY-MM-DD.
function formatRuleDate(date, to, pad) {
  if (to === RULE_ISO) return formatIsoDate(date);
  const year = String(date.getUTCFullYear());
  const two = (number) => (pad ? String(number).padStart(2, "0") : String(number));
  const month = two(date.getUTCMonth() + 1);
  const day = two(date.getUTCDate());
  if (to === "ymdSlash") return `${year}/${month}/${day}`;
  if (to === "ymdDot") return `${year}.${month}.${day}`;
  if (to === "chinese") return `${year}年${month}月${day}日`;
  return `${year}-${month}-${day}`;
}

// Literal replacement of every piece (left to right, not overlapping); without matchCase the pieces compare
// by toLowerCase() (no full-width folding). Nothing is expanded: $& and $1 are text.
function replaceRuleText(text, find, replacement, matchCase) {
  if (matchCase) return text.split(find).join(replacement);
  const wanted = find.toLowerCase();
  // Most cells have no such piece. (A word-final Σ is the one letter whose lower case depends on its neighbors.)
  if (!text.toLowerCase().includes(wanted) && !text.includes("\u03a3")) return text;
  let out = "";
  let index = 0;
  while (index < text.length) {
    if (index + find.length <= text.length && text.slice(index, index + find.length).toLowerCase() === wanted) {
      out += replacement;
      index += find.length;
    } else {
      out += text[index];
      index += 1;
    }
  }
  return out;
}

// The cells one rule changes (value: the text after), or the rows it deletes, on the table as shown now.
// What a rule says is all it reads (the cards, the quality layer and the scans are not read). cells only
// lists real changes; a formula error cell made "" is one (its text is "" already, the error goes). isKept: as in
// computeRuleStep(); only the repeated rows ask it here.
function computeSingleRule(rule, isKept = null) {
  const rows = getCurrentTable().rows;
  const cells = [];
  const deleted = [];
  const change = (index, field, value, text) => { if (value !== text) cells.push({ index, field, value }); };
  switch (rule.kind) {
    case "placeholder": {
      const to = new Map(rule.keys.map((item) => [item.key, item.to]));
      forEachRuleRow(rows, (index, row) => {
        const key = placeholderKey(row[rule.field]);
        if (key && to.has(key)) change(index, rule.field, to.get(key), ruleCellText(row[rule.field]));
      });
      break;
    }
    case "formulaError": {
      const to = new Map(rule.errors.map((item) => [item.error, item.to]));
      forEachRuleRow(rows, (index, row) => {
        const error = ruleFormulaErrorOf(row, rule.field);
        if (error && to.has(error)) cells.push({ index, field: rule.field, value: to.get(error) });
      });
      break;
    }
    case "mapValues": {
      const to = new Map(rule.pairs);
      forEachRuleRow(rows, (index, row) => {
        const text = ruleCellText(row[rule.field]);
        if (to.has(text)) change(index, rule.field, to.get(text), text);
      });
      break;
    }
    case "writings": {
      // A writing of a group is its trimmed text (as the groups are made), so a pair matches the trimmed
      // cell whatever trim says; trim alone takes the ends off the other cells.
      const to = new Map(rule.pairs);
      forEachRuleRow(rows, (index, row) => {
        const value = row[rule.field];
        if (typeof value !== "string" || isMissing(value) || placeholderKey(value)) return;
        const trimmed = value.trim();
        let text = to.has(trimmed) ? to.get(trimmed) : rule.trim && hasEdgeWhitespace(value) ? trimmed : value;
        if (rule.invisible && !text.replace(RULE_INVISIBLE, "").trim()) text = "";
        change(index, rule.field, text, value);
      });
      break;
    }
    case "dates":
      computeRuleDates(rule, rows).changed.forEach((cell) => cells.push(cell));
      break;
    case "deleteRepeated": {
      // A row kept as it is (a kept total row, a kept group) is no first of its group: it does not make another one extra.
      const seen = new Set();
      forEachRuleRow(rows, (index, row) => {
        if (isKept && isKept(index, null)) return;
        const key = buildExactRowKey(row, state.fields);
        if (seen.has(key)) deleted.push(index);
        else seen.add(key);
      });
      break;
    }
    case "deleteTotals":
      listRuleTotalRows().forEach((index) => deleted.push(index));
      break;
    case "replace": {
      const fields = listRuleFields(rule.fields);
      const wanted = rule.matchCase ? rule.find : rule.find.toLowerCase();
      forEachRuleRow(rows, (index, row) => fields.forEach((field) => {
        const text = ruleCellText(row[field]);
        if (rule.whole) {
          if ((rule.matchCase ? text : text.toLowerCase()) === wanted) change(index, field, rule.with, text);
        } else {
          change(index, field, replaceRuleText(text, rule.find, rule.with, rule.matchCase), text);
        }
      }));
      break;
    }
    case "standardize": {
      buildStandardizeCheck(listRuleFields(rule.fields)).forEach((count) => count.cells.forEach((cell) => cells.push(cell)));
      break;
    }
    case "fillDown": {
      let above = null;
      forEachRuleRow(rows, (index, row) => {
        // A formula error cell is no blank and no cell above: the search goes on upwards.
        if (ruleFormulaErrorOf(row, rule.field)) return;
        const value = row[rule.field];
        if (isMissing(value)) {
          if (above !== null) change(index, rule.field, above, ruleCellText(value));
        } else {
          above = ruleCellText(value);
        }
      });
      break;
    }
    default:
      break;
  }
  return { cells, rows: deleted };
}

// The dates rule: changed cells, and the cells of its styles it leaves (kept: { index, field, reason }:
// "time" a time not taken off, "unwritable" a text that would not read back as the same day, "already"
// written so already).
function computeRuleDates(rule, rows) {
  const strategy = getFieldProfile(rule.field).dateStrategy;
  const from = new Set(rule.from);
  const changed = [];
  const kept = [];
  forEachRuleRow(rows, (index, row) => {
    const value = row[rule.field];
    const style = ruleDateStyleOf(row, rule.field, value, strategy);
    if (!style || !from.has(style)) return;
    const text = ruleCellText(value);
    if (style !== DATE_STYLE_EXCEL_CELL && dateTextHasTime(text.trim()) && !rule.dropTime) {
      kept.push({ index, field: rule.field, reason: "time" });
      return;
    }
    const date = toDate(value, strategy);
    const written = formatRuleDate(date, rule.to, rule.pad);
    const back = toDate(written, strategy);
    if (!back || back.getTime() !== date.getTime()) kept.push({ index, field: rule.field, reason: "unwritable" });
    else if (written === text) kept.push({ index, field: rule.field, reason: "already" });
    else changed.push({ index, field: rule.field, value: written });
  });
  return { changed, kept };
}

// ---- 统一写法（单格规则在 parsing.js）----
const STANDARDIZE_SAMPLE_LIMIT = 3;

// "mixed" when the cells the field reads as numbers (percent and scientific ones too) carry
// two or more currency signs, "single" for one, "" for none. Each distinct text is read once.
function findCurrencyMode(rows, profile) {
  // The cells in another currency than most are not read as numbers, so the strategy has to tell.
  if (Object.keys(profile.numberStrategy?.currencies || {}).length > 1) return "mixed";
  const parse = getNumberParser(profile.numberStrategy);
  const fullwidth = Boolean(profile.numberStrategy && profile.numberStrategy.fullwidth);
  const currencies = new Set();
  const seen = new Set();
  for (let index = 0; index < rows.length; index += 1) {
    const value = rows[index][profile.field];
    if (typeof value !== "string" || seen.has(value)) continue;
    seen.add(value);
    if (!CURRENCY_SYMBOL_PATTERN.test(value) || isMissing(value) || parse(value) === null) continue;
    const text = value.trim();
    currencies.add(currencyOfNumberText(fullwidth ? toHalfwidthNumberText(text) : text));
    if (currencies.size > 1) return "mixed";
  }
  return currencies.size ? "single" : "";
}

// The one-cell rule of a field, taken once outside the row loop: { kind, currencyMode, standardize }.
// A field read by year is not rewritten as dates; its cells follow the text rule.
function buildStandardizeRule(profile, rows) {
  const typeKey = profile ? profile.typeKey : "ignore";
  if (typeKey === "ignore") return { kind: "ignored", currencyMode: "", standardize: null };
  if (typeKey === "date") {
    if (profile.dateStrategy.granularity === "year") {
      return { kind: "year", currencyMode: "", standardize: standardizeTextCell };
    }
    return { kind: "date", currencyMode: "", standardize: (value) => standardizeDateCell(value, profile.dateStrategy) };
  }
  if (typeKey === "numeric") {
    const currencyMode = findCurrencyMode(rows, profile);
    return { kind: "number", currencyMode, standardize: (value) => standardizeNumberCell(value, profile.numberStrategy, currencyMode) };
  }
  return { kind: "text", currencyMode: "", standardize: standardizeTextCell };
}

// What 统一写法 does to each of fields on the table as shown, its deleted rows aside. One entry per field, in the order given: { field, kind, currencyMode,
// unit, date, number, trim (the cells changed, by what is done to them), kept (those left as
// written), keptByAction, keptSamples, orderHint, cells: [{ index, field, value }] }. The panel's figures and
// the step's cells are both read from here. orderHint: a date field read in dmy / mdy order whose texts after
// it no longer give that order to buildDateStrategy(), and some of which a second import would then not read.
function buildStandardizeCheck(fields) {
  const rows = getCurrentTable().rows;
  const live = [];
  forEachRuleRow(rows, (index, row) => live.push(row));
  return fields.map((field) => {
    const profile = getFieldProfile(field);
    const one = buildStandardizeRule(profile, live);
    const count = {
      field, kind: one.kind, currencyMode: one.currencyMode,
      unit: one.kind === "number" ? profile.numberStrategy.unit || "" : "",
      date: 0, number: 0, trim: 0, kept: 0, keptByAction: {}, keptSamples: [], orderHint: false, cells: []
    };
    if (!one.standardize) return count;
    const ordered = one.kind === "date" && ["dmy", "mdy"].includes(profile.dateStrategy.order) ? [] : null;
    const memo = new Map();
    forEachRuleRow(rows, (index, row) => {
      const value = row[field];
      let result = typeof value === "string" ? memo.get(value) : undefined;
      if (!result) {
        result = one.standardize(value);
        if (typeof value === "string") memo.set(value, result);
      }
      if (ordered && !isMissing(result.value)) ordered.push(result.value);
      if (!result.action) return;
      if (STANDARDIZE_KEPT_ACTIONS.includes(result.action)) {
        count.kept += 1;
        count.keptByAction[result.action] = (count.keptByAction[result.action] || 0) + 1;
        if (count.keptSamples.length < STANDARDIZE_SAMPLE_LIMIT && !count.keptSamples.includes(value)) count.keptSamples.push(value);
        return;
      }
      const next = ruleCellText(result.value);
      if (next === ruleCellText(value)) return;
      count[result.action] += 1;
      count.cells.push({ index, field, value: next });
    });
    // A hint only when the order changes and some text that reads now would not read with the order a
    // second import finds.
    if (ordered) {
      const again = buildDateStrategy(field, ordered);
      count.orderHint = again.order !== profile.dateStrategy.order
        && ordered.some((value) => toDate(value, profile.dateStrategy) !== null && toDate(value, again) === null);
    }
    return count;
  });
}

// The suspected totals of the table as shown, its deleted rows blank (as the checks read it): the rows
// whose total matches its details.
function listRuleTotalRows() {
  const shown = getCurrentTable().rows;
  const checked = state.recheckPending ? shown.map((row, index) => (state.deletedRows.has(index) ? buildCheckedRow(index) : row)) : state.rows;
  const deleted = new Set(state.deletedRows);
  const result = checkSuspectedTotals(checked, state.fields, state.profiles, getSourceRowNumber, findTotalLabelRows(checked, state.fields), deleted);
  return result.totals.map((item) => item.index).filter((index) => !deleted.has(index)).sort((a, b) => a - b);
}

// computeRuleStep(rule) → { cells: [{ index, field, value }], rows: [index] }: what the step of this rule
// changes on the table as shown now. A list works each rule on the same table, in order; a cell a rule
// before it changed is left to that one (the panels give each column and kind one rule). The cells are in
// table order (row, then column), so a step's first cell (where undo and redo go) is its top-left one.
// isKept: (index, field) → whether the user kept that cell (field null: that row) as it is, null for a step that
// changes those too; the rule is worked as ever, then what is kept is taken out. Repeated rows are counted without the
// kept rows.
function computeRuleStep(rule, isKept = null) {
  const result = computeRuleStepCells(rule, isKept);
  result.cells = leaveKept(result.cells, isKept);
  if (isKept) result.rows = result.rows.filter((index) => !isKept(index, null));
  const position = new Map(state.fields.map((field, index) => [field, index]));
  result.cells.sort((a, b) => a.index - b.index || position.get(a.field) - position.get(b.field));
  return result;
}

function leaveKept(cells, isKept) {
  return isKept ? cells.filter(({ index, field }) => !isKept(index, field)) : cells;
}

function computeRuleStepCells(rule, isKept) {
  if (rule.kind !== "list") return computeSingleRule(rule, isKept);
  const cells = [];
  const rows = new Set();
  const taken = new Set();
  rule.rules.forEach((item) => {
    const result = computeSingleRule(item, isKept);
    result.cells.forEach((cell) => {
      const key = `${cell.index}\u0000${cell.field}`;
      if (taken.has(key)) return;
      taken.add(key);
      cells.push(cell);
    });
    result.rows.forEach((index) => rows.add(index));
  });
  return { cells, rows: [...rows].sort((a, b) => a - b) };
}

// The applyTableStep() input of a rule: the cells or rows computeRuleStep() gives, with the source and the
// rule itself (a copy). isKept: as in computeRuleStep(); the rule does not say what was left out.
function buildRuleStepInput(source, rule, isKept = null) {
  const copy = JSON.parse(JSON.stringify(rule));
  const result = computeRuleStep(copy, isKept);
  const deletes = (copy.kind === "list" ? copy.rules : [copy]).some((item) => RULE_ROW_KINDS.has(item.kind));
  return deletes ? { kind: "deleteRows", source, rule: copy, rows: result.rows } : { kind: "cells", source, rule: copy, cells: result.cells };
}

// The cells of a step as computeRuleStep() lists them ({ index, field, value }: the text after), for the
// self-consistency check.
function listRuleStepCells(step) {
  const { originalOf } = getCurrentTable();
  return (step.cells || []).map(({ index, field, after }) => ({ index, field, value: after === undefined ? ruleCellText(originalOf(index, field)) : after }));
}

// The rule of a step, worked again on the table before it (call it before the step), gives
// exactly its cells or rows, without those kept then. computed: computeRuleStep(step.rule, isKept) before the step.
function isRuleStepConsistent(step, computed) {
  const key = (cell) => `${cell.index}\u0000${cell.field}\u0000${cell.value}`;
  const want = computed.cells.map(key).sort();
  const got = listRuleStepCells(step).map(key).sort();
  const rows = (list) => [...list].sort((a, b) => a - b).join();
  return JSON.stringify(want) === JSON.stringify(got) && rows(computed.rows) === rows(step.rows || []);
}

// ---- 一起改的面板：只做数据，界面在 app/data-batch.js ----
// A panel is { kind, rows, notes }. A row: { id, field, type, count, cells: [{ index, field }] (what it
// changes ticked, by the rule alone), to (the suggestion), checked (the default), note (a code or ""), …
// per type }; notes are codes with their figures (no sentence kept). explained: the cells the
// panel says it leaves with the defaults (kept: { index, field, reason }). Call it on a checked table
// (recheckBeforeAction() first). isKept: as in computeRuleStep(): what is kept is in no row, and a row with
// nothing else is not there.

function batchRuleCells(rule, isKept = null) {
  return leaveKept(computeSingleRule({ v: RULE_VERSION, ...rule }).cells, isKept).map(({ index, field }) => ({ index, field }));
}

function buildBatchPlaceholderRows(isKept) {
  return state.placeholders.filter((entry) => !entry.fieldIgnored && !state.droppedFields.has(entry.field)).map((entry) => {
    const cells = batchRuleCells({ kind: "placeholder", field: entry.field, keys: [{ key: entry.key, to: "" }] }, isKept);
    const note = entry.tier === "maybe" ? "maybe" : "";
    return { id: `placeholder|${entry.field}|${entry.key}`, type: "placeholder", field: entry.field, key: entry.key, tier: entry.tier, count: cells.length, cells, to: "", checked: note === "", note };
  }).filter((row) => row.count > 0);
}

function buildBatchFormulaErrorRows(isKept) {
  const rows = getCurrentTable().rows;
  const found = new Map();
  listRuleFields(null).forEach((field) => forEachRuleRow(rows, (index, row) => {
    const error = ruleFormulaErrorOf(row, field);
    if (!error || (isKept && isKept(index, field))) return;
    const id = `formulaError|${field}|${error}`;
    if (!found.has(id)) found.set(id, { id, type: "formulaError", field, error, count: 0, cells: [], to: "", checked: true, note: "" });
    const item = found.get(id);
    item.cells.push({ index, field });
    item.count += 1;
  }));
  return [...found.values()];
}

// 认不出的数字或日期: every text of a number or date column its reading fails, by count; never ticked.
// A placeholder spelling suggests blank; a text with one number in a number column suggests that number. A number left
// out for its scale: 85 suggests 85% in a column of percents; an amount in another currency suggests nothing.
function buildBatchConversionRows(notes, isKept) {
  const rows = getCurrentTable().rows;
  return state.profiles.filter((profile) => (profile.typeKey === "numeric" || profile.typeKey === "date") && !state.droppedFields.has(profile.field)).flatMap((profile) => {
    const fails = getProfileConversionCheck(profile, profile.typeKey);
    const scales = listScaleReasons(profile);
    const field = profile.field;
    const byText = new Map();
    forEachRuleRow(rows, (index, row) => {
      const value = row[field];
      if (isMissing(value) || !fails(value) || (isKept && isKept(index, field))) return;
      const text = ruleCellText(value);
      if (!byText.has(text)) byText.set(text, []);
      byText.get(text).push({ index, field });
    });
    const items = [...byText.entries()].map(([text, cells], order) => {
      const scale = scales.find((reason) => isLeftForScale(text, reason));
      if (scale) return { id: `conversion|${field}|${text}`, type: "conversion", field, text, count: cells.length, cells, to: scale.percent === "percent" ? `${text.trim()}%` : "", checked: false, note: "", order };
      const numbers = text.match(/-?\d+(?:\.\d+)?/g) || [];
      const to = placeholderKey(text) ? "" : profile.typeKey === "numeric" && numbers.length === 1 ? numbers[0] : "";
      return { id: `conversion|${field}|${text}`, type: "conversion", field, text, count: cells.length, cells, to, checked: false, note: placeholderKey(text) ? "placeholder" : to ? "oneNumber" : "", order };
    }).sort((a, b) => b.count - a.count || a.order - b.order);
    if (items.length >= BATCH_SCATTERED_TEXTS) {
      const oldYears = profile.typeKey === "date" && items.filter((item) => /^\d{4}$/.test(item.text.trim()) && Number(item.text.trim()) < 1900).length * 2 >= items.length;
      notes.push({ code: "scattered", field, count: items.length, oldYears });
    }
    return items.map(({ order, ...item }) => item);
  });
}
const BATCH_SCATTERED_TEXTS = 20;

// 乱码, one row for each garbled text of a column whose characters can be told; notes: the cells whose characters are
// lost. The cells are the check's (garbled: findGarbled()'s of the columns not removed), and those a mapValues rule of
// the text finds.
function buildBatchGarbledRows(garbled, notes, isKept) {
  const found = new Map();
  let lost = 0;
  garbled.forEach(({ index, field, text, fixed }) => {
    if (isKept && isKept(index, field)) return;
    if (!fixed) {
      lost += 1;
      return;
    }
    const id = `garbled|${field}|${text}`;
    if (!found.has(id)) found.set(id, { id, type: "garbled", field, text, count: 0, cells: [], to: fixed, checked: true, note: "" });
    const item = found.get(id);
    item.cells.push({ index, field });
    item.count += 1;
  });
  if (lost) notes.push({ code: "garbledLost", count: lost });
  return [...found.values()];
}

// 同一个值，写法不一样: per column one row for the ends, one for the cells of nothing but invisible
// characters, one per group of the counted rows' writings (to its main writing; its options are the group's
// own writings, the suggested one first; a tie suggests the tied one that appears first, tied: those).
// A trim row keeps every cell trimming changes (ends); listBatchRowCells() leaves the other ticked rows theirs.
function buildBatchWritingRows(isKept) {
  const rows = getCurrentTable().rows;
  return state.profiles.filter((profile) => isLookAlikeField(profile) && !state.droppedFields.has(profile.field)).flatMap((profile) => {
    const field = profile.field;
    const out = [];
    const trim = batchRuleCells({ kind: "writings", field, trim: true, invisible: false, pairs: [] }, isKept);
    const invisible = batchRuleCells({ kind: "writings", field, trim: false, invisible: true, pairs: [] }, isKept);
    const invisibleKeys = new Set(invisible.map((cell) => cell.index));
    const trimOnly = trim.filter((cell) => !invisibleKeys.has(cell.index));
    const writings = getQualityWritings(field);
    const firstSeen = new Map();
    forEachRuleRow(rows, (index, row) => {
      const value = row[field];
      if (typeof value === "string" && !firstSeen.has(value.trim())) firstSeen.set(value.trim(), index);
    });
    const groupRows = writings.groups.map((group) => {
      const main = lookAlikeMainText(group);
      const top = group.variants.filter((variant) => variant.count === group.variants[0].count).map((variant) => variant.text);
      const tied = main === null ? top.slice().sort((a, b) => (firstSeen.get(a) ?? Infinity) - (firstSeen.get(b) ?? Infinity)) : [main];
      const to = tied[0];
      const texts = group.variants.map((variant) => variant.text);
      const options = [...tied, ...texts.filter((text) => !tied.includes(text))];
      const cells = listBatchGroupCells(field, texts, to, isKept);
      return { id: `writings|${field}|${texts.join("\u0000")}`, type: "group", field, texts, options, tied, count: cells.length, cells, to, checked: true, note: main === null ? "tie" : "" };
    }).filter((row) => row.count > 0);
    const groupKeys = new Set(groupRows.flatMap((row) => row.cells.map((cell) => cell.index)));
    const edges = trimOnly.filter((cell) => !groupKeys.has(cell.index));
    if (trimOnly.length) out.push({ id: `writings|${field}|trim`, type: "trim", field, count: edges.length, cells: edges, ends: trim, to: "", checked: true, note: "" });
    if (invisible.length) out.push({ id: `writings|${field}|invisible`, type: "invisible", field, count: invisible.length, cells: invisible, to: "", checked: true, note: "" });
    return out.concat(groupRows);
  });
}

// The cells a group of writings changes with to as its one writing (a cell of nothing but invisible
// characters has a row of its own).
function listBatchGroupCells(field, texts, to, isKept) {
  const rows = getCurrentTable().rows;
  const pairs = texts.filter((text) => text !== to).map((text) => [text, to]);
  return batchRuleCells({ kind: "writings", field, trim: false, invisible: false, pairs }, isKept).filter((cell) => rows[cell.index][field].replace(RULE_INVISIBLE, "").trim() !== "");
}

// 统一写法, a row per column with something to change, kept as written or worth a note (count 0: it
// cannot be ticked). field: that column alone. notes: the columns read as ignored, left as they are.
function buildBatchStandardizeRows(field, notes) {
  const counts = buildStandardizeCheck(listRuleFields(field === null ? null : [field]));
  const ignored = counts.filter((count) => count.kind === "ignored").length;
  if (ignored) notes.push({ code: "ignored", count: ignored });
  return counts.filter((count) => count.kind !== "ignored" && (count.kind === "year" || count.orderHint || count.kept || count.cells.length))
    .map((count) => ({ ...count, id: `standardize|${count.field}`, type: "standardize", count: count.cells.length, first: 0, to: "", checked: count.cells.length > 0, note: "" }));
}

// 空格用上面一格填上, one row: the blanks filled; notes: the blanks at the top, with no cell above.
function buildBatchFillRows(field, notes) {
  const cells = batchRuleCells({ kind: "fillDown", field });
  let blanks = 0;
  forEachRuleRow(getCurrentTable().rows, (index, row) => { if (isMissing(row[field]) && !ruleFormulaErrorOf(row, field)) blanks += 1; });
  if (blanks > cells.length) notes.push({ code: "fillLeft", field, count: blanks - cells.length });
  return [{ id: `fillDown|${field}`, type: "fillDown", field, count: cells.length, cells, first: 0, to: "", checked: true, note: "" }];
}

// The cells already in a writing (the ends aside): a tie's 另外 N 格已经是这种写法.
function countWritingCells(field, text) {
  const rows = getCurrentTable().rows;
  let count = 0;
  forEachRuleRow(rows, (index, row) => { if (typeof row[field] === "string" && row[field].trim() === text) count += 1; });
  return count;
}

// The share of a main writing's cells written with zeros: only cells with a month or day below 10
// tell; more padded than not, or as many, pads.
function isRulePaddedMain(rows, field, mainKey, strategy) {
  let padded = 0;
  let plain = 0;
  forEachRuleRow(rows, (index, row) => {
    const value = row[field];
    if (ruleDateStyleOf(row, field, value, strategy) !== mainKey) return;
    const parts = ruleDateParts(ruleCellText(value).trim());
    if (!parts) return;
    const telling = parts.filter((part) => Number(part) < 10);
    if (!telling.length) return;
    if (telling.every((part) => part.length === 2)) padded += 1;
    else plain += 1;
  });
  return padded >= plain;
}

// 日期写法混用: the main writing of the counted rows (as the card); one row per other style.
// A main writing that cannot be written makes every date of the column YYYY-MM-DD, the main writing's too, in
// one row (type "allDates": a style of it left unticked would stay the column's main writing
// and put the dates changed on the card). One more row for the cells with a time (not ticked): it is
// dropTime of the rule, so it changes the timed cells of the styles ticked (styles: the style of each of its
// cells). A row whose cells all have a time stays (0 cells, timedOnly), so ticking the time row reaches them.
// from: the styles a row stands for; sample: a text of it now and after.
function buildBatchDateRows(notes, kept, isKept) {
  const rows = getCurrentTable().rows;
  return qualityOf("dateStyles").filter((entry) => !state.droppedFields.has(entry.field)).flatMap((entry) => {
    const field = entry.field;
    const strategy = getFieldProfile(field).dateStrategy;
    const writable = RULE_WRITABLE_DATE_STYLES.has(entry.mainKey);
    const to = writable ? entry.mainKey : RULE_ISO;
    const pad = writable ? isRulePaddedMain(rows, field, entry.mainKey, strategy) : true;
    const styles = new Set();
    forEachRuleRow(rows, (index, row) => {
      const style = ruleDateStyleOf(row, field, row[field], strategy);
      if (style) styles.add(style);
    });
    const from = [...styles].filter((style) => !writable || style !== entry.mainKey);
    const mainSample = entry.styles[0].sample;
    const isoSample = writable ? "" : formatIsoDate(toDate(mainSample, strategy));
    if (!writable) notes.push({ code: "allIso", field, mainKey: entry.mainKey, sample: mainSample, after: isoSample });
    const makeRow = (type, styleKeys) => {
      const result = computeRuleDates({ field, from: styleKeys, to, pad, dropTime: false }, rows);
      const changed = leaveKept(result.changed, isKept);
      result.kept.filter((cell) => cell.reason !== "time").forEach((cell) => kept.push(cell));
      const cells = changed.map(({ index }) => ({ index, field }));
      const sample = type === "allDates" ? { before: mainSample, after: isoSample } : cells.length ? { before: ruleCellText(rows[cells[0].index][field]), after: changed[0].value } : null;
      return { id: `dates|${field}|${type === "allDates" ? "all" : styleKeys[0]}`, type, field, from: styleKeys, count: cells.length, cells, sample, to, pad, checked: true, note: "" };
    };
    const out = writable ? from.map((style) => ({ ...makeRow("style", [style]), style })) : [makeRow("allDates", from)];
    const timed = [];
    const timedStyles = [];
    const timedAfter = [];
    const withTimes = computeRuleDates({ field, from, to, pad, dropTime: true }, rows);
    // A timed cell that would not read back (or is written so already) is kept for that reason.
    withTimes.kept.forEach((cell) => kept.push(cell));
    leaveKept(withTimes.changed, isKept).forEach((cell) => {
      const style = ruleDateStyleOf(rows[cell.index], field, rows[cell.index][field], strategy);
      if (style === DATE_STYLE_EXCEL_CELL || !dateTextHasTime(ruleCellText(rows[cell.index][field]).trim())) return;
      timed.push({ index: cell.index, field });
      timedStyles.push(style);
      timedAfter.push(cell.value);
    });
    const timedSample = (at) => ({ before: ruleCellText(rows[timed[at].index][field]), after: timedAfter[at] });
    if (timed.length) out.push({ id: `dates|${field}|time`, type: "time", field, count: timed.length, cells: timed, styles: timedStyles, sample: timedSample(0), to, pad, checked: false, note: "time" });
    return out.filter((row) => {
      if (row.count > 0) return true;
      const at = timedStyles.findIndex((style) => row.from.includes(style));
      if (at < 0) return false;
      row.timedOnly = true;
      row.note = "timedOnly";
      row.first = timed[at].index;
      if (!row.sample) row.sample = timedSample(at);
      return true;
    });
  });
}

// buildBatchPanel(kind): kind is a checkup card's kind, or garbled (其他发现). null for a kind without one (parseWarnings). Or
// a tool of the 数据 module: standardize (field: that column, null all), fillDown and replace (field: the column
// of its menu). The panel of replace has no rows: its boxes make the rule (choices.replace: { find, with, all,
// whole, matchCase }). isKept: what 一起改 leaves alone (createKeptCheck()), null for the tools. tier: only the
// spellings of blanks of this tier ("maybe": 其他发现's own panel), null for both.
function buildBatchPanel(kind, field = null, isKept = null, tier = null) {
  const notes = [];
  const kept = [];
  let rows;
  switch (kind) {
    case "placeholder": rows = buildBatchPlaceholderRows(isKept).filter((row) => tier === null || row.tier === tier); break;
    case "formulaError": rows = buildBatchFormulaErrorRows(isKept); break;
    case "conversion": rows = buildBatchConversionRows(notes, isKept); break;
    case "garbled": rows = buildBatchGarbledRows(state.garbled.filter((cell) => !state.droppedFields.has(cell.field)), notes, isKept); break;
    case "lookAlike": rows = buildBatchWritingRows(isKept); break;
    case "dateStyle": rows = buildBatchDateRows(notes, kept, isKept); break;
    case "standardize": rows = buildBatchStandardizeRows(field, notes); break;
    case "fillDown": rows = buildBatchFillRows(field, notes); break;
    case "replace": rows = []; break;
    case "duplicateRows": {
      const deleted = computeRuleStep({ v: RULE_VERSION, kind: "deleteRepeated" }, isKept).rows;
      const gone = new Set(deleted);
      (state.duplicateRowGroups || []).forEach((group) => group.forEach((index) => { if (!gone.has(index)) kept.push({ index, field: null, reason: "kept" }); }));
      rows = deleted.length ? [{ id: "deleteRepeated", type: "deleteRepeated", field: null, count: deleted.length, cells: deleted.map((index) => ({ index, field: null })), to: "", checked: true, note: "" }] : [];
      break;
    }
    case "suspectedTotal": {
      const deleted = computeRuleStep({ v: RULE_VERSION, kind: "deleteTotals" }, isKept).rows;
      rows = deleted.length ? [{ id: "deleteTotals", type: "deleteTotals", field: null, count: deleted.length, cells: deleted.map((index) => ({ index, field: null })), to: "", checked: true, note: "" }] : [];
      break;
    }
    default:
      return null;
  }
  // A card counts no cell of a removed column, so none is left to explain here.
  return { kind, field, rows: sortBatchRows(rows), notes, kept, isKept };
}

// The order of every panel's rows, whatever the column: ticked by default first, then by cells,
// then the first to appear in the file (the same row: the column on the left first).
function sortBatchRows(rows) {
  const first = (row) => (row.cells.length ? row.cells[0].index : row.first);
  return rows.sort((a, b) => Number(b.checked) - Number(a.checked) || b.count - a.count || first(a) - first(b) || state.fields.indexOf(a.field) - state.fields.indexOf(b.field));
}

// The rule of a panel with its ticks and its "改成" (choices: id → { checked, to }; a row not in it keeps
// its default). One rule per column and kind; several make a list. null when nothing is ticked.
function buildBatchRule(panel, choices = {}) {
  if (panel.kind === "replace") {
    const form = choices.replace || {};
    if (!form.find) return null;
    return { v: RULE_VERSION, kind: "replace", fields: form.all ? null : [panel.field], find: form.find, with: form.with || "", whole: Boolean(form.whole), matchCase: Boolean(form.matchCase) };
  }
  const pick = (row) => {
    const choice = choices[row.id] || {};
    const to = choice.to === undefined ? row.to : String(choice.to);
    return { checked: choice.checked === undefined ? row.checked : Boolean(choice.checked), to: row.type === "group" ? getBatchGroupTo(row, choices) : to };
  };
  const ticked = panel.rows.map((row) => ({ row, ...pick(row) })).filter((item) => item.checked);
  if (!ticked.length) return null;
  if (panel.kind === "fillDown") return { v: RULE_VERSION, kind: "fillDown", field: panel.field };
  if (panel.kind === "standardize") {
    // One rule for the columns ticked, in the table's order.
    const names = new Set(ticked.filter((item) => item.row.count).map((item) => item.row.field));
    const fields = state.fields.filter((field) => names.has(field));
    if (!fields.length) return null;
    return { v: RULE_VERSION, kind: "standardize", fields };
  }
  const byField = new Map();
  ticked.forEach((item) => {
    const field = item.row.field;
    if (!byField.has(field)) byField.set(field, []);
    byField.get(field).push(item);
  });
  const rules = [];
  byField.forEach((items, field) => {
    const v = RULE_VERSION;
    switch (panel.kind) {
      case "placeholder":
        rules.push({ v, kind: "placeholder", field, keys: items.map((item) => ({ key: item.row.key, to: item.to })) });
        break;
      case "formulaError":
        rules.push({ v, kind: "formulaError", field, errors: items.map((item) => ({ error: item.row.error, to: item.to })) });
        break;
      case "conversion":
      case "garbled":
        rules.push({ v, kind: "mapValues", field, pairs: items.map((item) => [item.row.text, item.to]) });
        break;
      case "lookAlike":
        rules.push({
          v, kind: "writings", field,
          trim: items.some((item) => item.row.type === "trim"),
          invisible: items.some((item) => item.row.type === "invisible"),
          pairs: items.filter((item) => item.row.type === "group").flatMap((item) => item.row.texts.filter((text) => text !== item.to).map((text) => [text, item.to]))
        });
        break;
      case "dateStyle": {
        // The time row adds no style: it takes the time off the cells of the styles ticked.
        const styles = items.filter((item) => item.row.from);
        if (!styles.length) break;
        rules.push({ v, kind: "dates", field, from: styles.flatMap((item) => item.row.from), to: styles[0].row.to, pad: styles[0].row.pad, dropTime: items.some((item) => item.row.type === "time") });
        break;
      }
      case "duplicateRows":
        rules.push({ v, kind: "deleteRepeated" });
        break;
      case "suspectedTotal":
        rules.push({ v, kind: "deleteTotals" });
        break;
      default:
        break;
    }
  });
  if (!rules.length) return null;
  return rules.length === 1 ? rules[0] : { v: RULE_VERSION, kind: "list", rules };
}

// Whether a panel row is ticked with these choices (choices: id → { checked, to }; a row not in it keeps its
// default).
function isBatchRowTicked(row, choices = {}) {
  const choice = choices[row.id] || {};
  return choice.checked === undefined ? row.checked : Boolean(choice.checked);
}

// The styles ticked per column of a dates panel: field → Set of style keys.
function listBatchTickedStyles(panel, choices = {}) {
  const out = new Map();
  panel.rows.forEach((row) => {
    if (!row.from || !isBatchRowTicked(row, choices)) return;
    if (!out.has(row.field)) out.set(row.field, new Set());
    row.from.forEach((style) => out.get(row.field).add(style));
  });
  return out;
}

// The writing a group's row changes to with these choices: one of its own, else the suggested one.
function getBatchGroupTo(row, choices = {}) {
  const to = (choices[row.id] || {}).to;
  return to !== undefined && row.options.includes(String(to)) ? String(to) : row.to;
}

// The cells a panel row changes (ticked) with these choices: a group's by the writing chosen; the ends but
// the cells a ticked group, or the ticked invisible row, of the column changes (a cell is one change).
function listBatchRowCells(panel, row, choices = {}) {
  if (row.type === "group") {
    const to = getBatchGroupTo(row, choices);
    return to === row.to ? row.cells : listBatchGroupCells(row.field, row.texts, to, panel.isKept);
  }
  if (row.type !== "trim") return row.cells;
  const taken = new Set();
  panel.rows.forEach((other) => {
    if (other.type === "trim" || other.field !== row.field || !isBatchRowTicked(other, choices)) return;
    listBatchRowCells(panel, other, choices).forEach((cell) => taken.add(cell.index));
  });
  return row.ends.filter((cell) => !taken.has(cell.index));
}

// The cells the ticks change (the "改这 N 格" of the panel): the rows ticked, the time row only on the styles
// ticked of its column.
function countBatchChoice(panel, choices = {}) {
  const styles = listBatchTickedStyles(panel, choices);
  return panel.rows.filter((row) => isBatchRowTicked(row, choices)).reduce((sum, row) => {
    if (row.type !== "time") return sum + listBatchRowCells(panel, row, choices).length;
    const ticked = styles.get(row.field) || new Set();
    return sum + row.styles.filter((style) => ticked.has(style)).length;
  }, 0);
}

// The cells a panel leaves with these choices and why (what the checks of a step compare): the cells of the rows not
// ticked ("unticked", or the row's own note such as "time"; a ticked time row's cells of a style not ticked,
// "unticked"), the cells it keeps (kept), and for a ticked group of writings the cells already in the writing
// it changes to ("already": a tie's card lists them, and the panel's tie note counts them).
function listBatchExplained(panel, choices = {}) {
  const out = panel.kept.slice();
  const rows = getCurrentTable().rows;
  const styles = listBatchTickedStyles(panel, choices);
  panel.rows.forEach((row) => {
    const checked = isBatchRowTicked(row, choices);
    if (!checked) {
      // An unticked group stays whole, whatever writing was chosen before it was unticked: its own cells.
      const cells = row.type === "group" ? row.cells : listBatchRowCells(panel, row, choices);
      cells.forEach((cell) => out.push({ index: cell.index, field: cell.field, reason: row.note || "unticked" }));
      // A group of writings left unticked: its cells already in one of its writings stay too (a tie puts
      // those of every writing on the card).
      if (row.type === "group") {
        const listed = new Set(cells.map((cell) => cell.index));
        const options = new Set(row.tied);
        forEachRuleRow(rows, (index, line) => {
          const value = line[row.field];
          if (!listed.has(index) && typeof value === "string" && options.has(value.trim())) out.push({ index, field: row.field, reason: row.note || "unticked" });
        });
      }
      return;
    }
    if (row.type === "time") {
      const ticked = styles.get(row.field) || new Set();
      row.cells.forEach((cell, at) => { if (!ticked.has(row.styles[at])) out.push({ index: cell.index, field: cell.field, reason: "unticked" }); });
      return;
    }
    if (row.type !== "group") return;
    const to = getBatchGroupTo(row, choices);
    forEachRuleRow(rows, (index, line) => {
      const value = line[row.field];
      if (typeof value === "string" && value.trim() === to) out.push({ index, field: row.field, reason: "already" });
    });
  });
  return out;
}

// ---- What Excel would change ----
// Pasted as plain text a cell is read by Excel as if typed: 007 is 7, the digits past the 15th are 0, =1+1 is counted, 1-2
// is a date. Whether that would change this one (typeKey: how its column is read). In a number column only a text Excel
// would not write as it is; in a date column a date is left to be one; in any other column whatever is not text to Excel.
const EXCEL_MONTH_TEXT = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[-/ ]?\d{1,4}$/i;
const EXCEL_DATE_TEXT = /^\d{1,4}[-/]\d{1,2}(?:[-/]\d{1,4})?$/;
function isChangedByExcel(text, typeKey) {
  const raw = text.trim();
  if (/^[+-]?[\d,]+(?:\.\d+)?$/.test(raw) && raw.replace(/\D/g, "").length > 15 && !isExactDecimal(raw)) return true;
  if (hasExcelLeadingZero(raw)) return true;
  if (/^[=+@-]/.test(raw) && !/^-+$/.test(raw) && toNumber(raw) === null) return true;
  if (typeKey === "numeric" || typeKey === "date") return false;
  if (/^\+\d|^\d+(?:\.\d+)?e[+-]?\d+$|^\d*\.\d*0$|^\(\d+(?:\.\d+)?\)$/i.test(raw)) return true;
  return (EXCEL_DATE_TEXT.test(raw) || EXCEL_MONTH_TEXT.test(raw)) && toDate(raw) === null;
}

function hasExcelLeadingZero(raw) {
  return /^[+-]?0\d[\d,]*(?:\.\d+)?$/.test(raw);
}

// Which cells of a copy have to be text for Excel: marks[row][col], or null when it would change none. As in the Excel
// file exported, a column is of one kind: in one that is no number or date column, one such cell makes every cell text; in
// a number column a leading 0 does.
function markExcelText(grid, typeKeys) {
  const whole = typeKeys.map((typeKey, col) => grid.some((cells) => (typeKey === "numeric" ? hasExcelLeadingZero(cells[col].trim()) : typeKey !== "date" && isChangedByExcel(cells[col], typeKey))));
  let any = false;
  const marks = grid.map((cells) => cells.map((text, col) => {
    const isText = text !== "" && (whole[col] || isChangedByExcel(text, typeKeys[col]));
    any ||= isText;
    return isText;
  }));
  return any ? marks : null;
}

// ---- 一步的大小----
// One judgment for every batch entry (一起改, 查找替换, 统一写法, 粘贴, 空格填充): a step of more
// than STEP_ASK_CELLS cells (or rows) asks first; more than STEP_MAX_CELLS is refused. "ok" / "ask" / "refuse".
const STEP_ASK_CELLS = 200000;
const STEP_MAX_CELLS = 3000000;

function judgeStepSize(count) {
  if (count > STEP_MAX_CELLS) return "refuse";
  return count > STEP_ASK_CELLS ? "ask" : "ok";
}

// ---- 接着数----
// What the corner square goes on with: the texts of a column, going on by the same step. Whole numbers with the same text
// before and after them (of any length, never as a floating number), and dates by days, or by months on one day.

// The number a text with a day, month, quarter, weekday or hour in it cannot go past: 12 for 11月, 28 for 2月27日, 4 for
// 2026Q3; or 0. A number already past it is something else (Jan 2026, 24月龄) and goes on as any number.
const SERIES_MONTH_DAYS = Object.freeze([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
const SERIES_ENGLISH_MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const SERIES_MONTH_BEFORE = new RegExp(`(?:^|[^a-z])${SERIES_ENGLISH_MONTH}[ -]?$`, "i");
const SERIES_MONTH_AFTER = new RegExp(`^(?:st|nd|rd|th)?[ -]?${SERIES_ENGLISH_MONTH}(?:[^a-z]|$)`, "i");
function readSeriesLimit(before, after) {
  if (/^月/.test(after)) return 12;
  if (/^日/.test(after)) return SERIES_MONTH_DAYS[Number(/(\d{1,2})月$/.exec(before)?.[1]) - 1] || 31;
  if (/^季/.test(after) || /(?:^|[^a-z])q$/i.test(before)) return 4;
  if (/^[时点]/.test(after)) return 23;
  if (/(?:周|星期|礼拜)$/.test(before) && !after) return 7;
  const month = (SERIES_MONTH_BEFORE.exec(before) || SERIES_MONTH_AFTER.exec(after))?.[1].toLowerCase();
  return month ? SERIES_MONTH_DAYS["janfebmaraprmayjunjulaugsepoctnovdec".indexOf(month) / 3] : 0;
}

// A text's number or date: { type (the same for texts that go on from each other), n, … }, or null. Not a decimal, a number
// below zero, a time, a year with a month, 3/31, or 1e5.
function readSeriesText(text) {
  const date = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(text);
  if (date) {
    const [year, month, day] = [Number(date[1]), Number(date[3]), Number(date[4])];
    const time = new Date(Date.UTC(year, month - 1, day));
    if (year < 1000 || time.getUTCMonth() !== month - 1 || time.getUTCDate() !== day) return null;
    return { type: `date${date[2]}`, mark: date[2], n: BigInt(time.getTime() / 86400000), month: year * 12 + month - 1, day, parts: [date[3], date[4]] };
  }
  if (/\d[.,]\d+\D*$/.test(text) || /\d[:\uFF1A]\d+\D*$/.test(text) || /^\d{4}[-/]\d{1,2}$/.test(text) || /^\d{1,2}\/\d{1,2}$/.test(text) || /^\d+e\+?\d+$/i.test(text)) return null;
  const number = /^(.*?)(\d+)(\D*)$/s.exec(text);
  if (!number || /(?:^|[^\p{L}\p{N}])[-\u2212]$/u.test(number[1])) return null;
  return { type: `${number[1]}\u0000${number[3]}`, before: number[1], after: number[3], n: BigInt(number[2]), limit: readSeriesLimit(number[1], number[3]), width: number[2].startsWith("0") ? number[2].length : 0 };
}

// The text a number of places after the last one, (places) → text or null (below zero, past the year 9999, or past readSeriesLimit()); null when
// the texts do not go on evenly. One text goes on by one.
function readFillSeries(texts) {
  const reads = texts.map(readSeriesText);
  if (!reads.length || reads.some((read) => !read || read.type !== reads[0].type)) return null;
  const stepOf = (values, one) => {
    const step = values.length < 2 ? one : values[1] - values[0];
    return values.every((value, at) => !at || value - values[at - 1] === step) ? step : null;
  };
  const last = reads.at(-1);
  const step = stepOf(reads.map((read) => read.n), 1n);
  if (!last.mark) {
    if (!step) return null;
    const limit = last.limit && last.n <= BigInt(last.limit) ? BigInt(last.limit) : null;
    return (places) => {
      const n = last.n + step * BigInt(places);
      return n < 0n || (limit !== null && (n > limit || (n === 0n && limit !== 23n))) ? null : `${last.before}${String(n).padStart(last.width, "0")}${last.after}`;
    };
  }
  const parts = reads.flatMap((read) => read.parts);
  // 2026-12-31 alone does not say whether January is 01 or 1: with - it is 01, else 1.
  const isPadded = parts.some((part) => part.startsWith("0")) || (parts.every((part) => part.length === 2) && last.mark === "-");
  const write = (year, month, day) => (year < 1000 || year > 9999 ? null : [year, ...[month, day].map((part) => (isPadded ? String(part).padStart(2, "0") : part))].join(last.mark));
  const months = reads.length > 1 && last.day <= 28 && reads.every((read) => read.day === last.day) ? stepOf(reads.map((read) => read.month)) : null;
  if (months) return (places) => { const month = last.month + months * places; return write(Math.floor(month / 12), (month % 12) + 1, last.day); };
  if (!step) return null;
  return (places) => { const day = new Date(Number(last.n + step * BigInt(places)) * 86400000); return write(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate()); };
}

// What a cell filled gets: the series, or the texts again and again. count: how many cells the column gets; a series that
// ends before them (below zero) is not begun.
function isFillCounted(series, count) {
  return Boolean(series) && count > 0 && series(count) !== null;
}

function fillTextAt({ texts, series }, place, count, counting) {
  return counting && isFillCounted(series, count) ? series(place + 1) : texts[place % texts.length];
}

// ---- 粘贴----

// Excel / WPS clipboard text → rows of cells: tabs between cells, line breaks between rows, one line break
// at the end taken off; a cell starting with a quote is quoted when a quote closes it right before a tab,
// a line break or the end ("" inside is one quote); otherwise the quote is text. An empty clipboard is no
// cell; a lone line break is one empty cell (what Excel copies from one empty cell).
function parseClipboardGrid(text) {
  let source = String(text ?? "");
  if (source === "") return [];
  if (source.endsWith("\r\n")) source = source.slice(0, -2);
  else if (source.endsWith("\n") || source.endsWith("\r")) source = source.slice(0, -1);
  if (source === "") return [[""]];
  const grid = [[]];
  let index = 0;
  const length = source.length;
  for (;;) {
    let cell = "";
    let quoted = false;
    if (source[index] === "\"") {
      let at = index + 1;
      let value = "";
      while (at < length) {
        if (source[at] === "\"") {
          if (source[at + 1] === "\"") { value += "\""; at += 2; continue; }
          break;
        }
        value += source[at];
        at += 1;
      }
      const after = source[at + 1];
      if (at < length && (at + 1 === length || after === "\t" || after === "\n" || after === "\r")) {
        cell = value;
        index = at + 1;
        quoted = true;
      }
    }
    if (!quoted) {
      let at = index;
      while (at < length && source[at] !== "\t" && source[at] !== "\n" && source[at] !== "\r") at += 1;
      cell = source.slice(index, at);
      index = at;
    }
    grid[grid.length - 1].push(cell);
    if (index >= length) break;
    if (source[index] === "\t") { index += 1; continue; }
    index += source[index] === "\r" && source[index + 1] === "\n" ? 2 : 1;
    grid.push([]);
  }
  return grid;
}

// One cell → clipboard text parseClipboardGrid() reads back as that cell: a line break, a tab or a quote puts
// it in quotes, its quotes twice (so Excel pastes one cell too); any other text goes as it is, and a blank cell
// is the line break Excel writes for one.
function formatClipboardCell(text) {
  if (text === "") return "\r\n";
  return /[\r\n\t"]/.test(text) ? `"${text.replace(/"/g, "\"\"")}"` : text;
}

// The cells a grid fills from the cell (index, field) right and down, by the table as shown: a deleted row
// is filled, a cell on a removed column is skipped, columns past the table are cut. Rows past its end are to be added
// (added: how many), but for blank ones at the grid's end. A null of the grid is a hole: the cell under it stays (a
// column removed between those copied; holes: how many such columns, when there are any).
// { cells, rows, columns (from the first to the last pasted), added, cutColumns, skipped, holes }.
function buildPasteCells(index, field, grid) {
  const cells = [];
  const start = state.fields.indexOf(field);
  const rowCount = getCurrentTable().rows.length;
  let skipped = 0;
  let width = 0;
  let rows = grid.length;
  while (rows && index + rows > rowCount && grid[rows - 1].every((text) => (text ?? "").trim() === "")) rows -= 1;
  grid.slice(0, rows).forEach((line) => { width = Math.max(width, line.length); });
  const columns = start < 0 ? 0 : Math.max(0, Math.min(width, state.fields.length - start));
  const holes = (grid[0] || []).flatMap((text, c) => (text === null ? [c] : []));
  const holesInside = holes.filter((c) => c < columns).length;
  grid.slice(0, rows).forEach((line, r) => line.slice(0, columns).forEach((text, c) => {
    if (text === null) return;
    const target = state.fields[start + c];
    if (state.droppedFields.has(target)) { skipped += 1; return; }
    cells.push({ index: index + r, field: target, value: text });
  }));
  return { cells, rows, columns, added: Math.max(0, index + rows - rowCount), cutColumns: width - columns - (holes.length - holesInside), skipped, ...(holesInside ? { holes: holesInside } : {}) };
}
