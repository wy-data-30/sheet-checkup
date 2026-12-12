// 数据质量：类型转换失败计数与样例、精确重复行判断和多出来的行、编号重复、像是空值的写法、按单位读取的数字、像是数字的文本列、疑似合计 / 小计行、公式错误单元格、日期写法混用、整列只有一个值、“同一个值，写法不一样”的汇总、缺失率等级、质量页使用的原始数据数值统计，以及每类质量计数背后的问题行列表。

function countConversionFailuresForValues(values, typeKey, field) {
  if (typeKey !== "numeric" && typeKey !== "date") return 0;
  const convert = typeKey === "numeric" ? getFieldNumberParser(field) : toDate;
  return values.reduce((count, value) => (
    count + (!isMissing(value) && convert(value) === null ? 1 : 0)
  ), 0);
}

function countFieldConversionFailures(field, typeKey) {
  if (typeKey !== "numeric" && typeKey !== "date") return 0;
  const profile = getFieldProfile(field);
  if (profile?.conversionFailuresByType) {
    return profile.conversionFailuresByType[typeKey] || 0;
  }
  const confirmedKeys = getConfirmedPlaceholderKeys(field);
  return countConversionFailuresForValues(
    state.rows.map((row) => row[field]).filter((value) => !isMissingOrConfirmed(value, confirmedKeys)),
    typeKey,
    field
  );
}

// v3.4.1: countFieldConversionFailures() on the rows in analysis, for what the field table and its
// messages show. countFieldConversionFailures() itself stays on the whole file: applying a type
// writes it into the whole-file profile.
function countQualityConversionFailures(field, typeKey) {
  if (typeKey !== "numeric" && typeKey !== "date") return 0;
  if (!getQualityLayer()) return countFieldConversionFailures(field, typeKey);
  return getQualityProfile(field)?.conversionFailuresByType[typeKey] || 0;
}

function getFieldConversionFailureSamples(field, typeKey) {
  if (typeKey !== "numeric" && typeKey !== "date") return [];
  const profile = getFieldProfile(field);
  if (profile?.conversionFailureSamplesByType) {
    return [...(profile.conversionFailureSamplesByType[typeKey] || [])];
  }
  const convert = typeKey === "numeric" ? getFieldNumberParser(field) : toDate;
  const confirmedKeys = getConfirmedPlaceholderKeys(field);
  const samples = [];
  state.rows.forEach((row) => {
    if (!isMissingOrConfirmed(row[field], confirmedKeys) && convert(row[field]) === null) addConversionFailureSample(samples, row[field]);
  });
  return samples;
}

// state.qualityNumericStats is built from every row on commit and rebuild. Rows left out of
// the analysis or a filter do not make it stale (v3.1.0); another data set does.
function getQualityNumericStats() {
  // v3.4.1: while rows are left out, the statistics of the rows in analysis (the layer keeps them).
  const layer = getQualityLayer();
  if (layer && layer.numericStats) return layer.numericStats;
  return state.filterSourceRows === state.rows || state.exclusionSourceRows === state.rows
    ? state.qualityNumericStats
    : buildNumericStats(state.rows);
}

// v3.4.0: given an array, also fills it with every group of exactly repeated rows (two or more,
// indexes into rows in row order, groups by first appearance), from the same one key per row, so
// the checkup reads the groups an import found without building the keys again.
function countDuplicateRows(rows, fields, groups = null) {
  const seen = groups ? new Map() : new Set();
  const groupByFirst = new Map();
  let duplicates = 0;
  rows.forEach((row, index) => {
    const key = buildExactRowKey(row, fields);
    if (!groups) {
      if (seen.has(key)) duplicates += 1;
      else seen.add(key);
      return;
    }
    const first = seen.get(key);
    if (first === undefined) {
      seen.set(key, index);
      return;
    }
    duplicates += 1;
    const group = groupByFirst.get(first);
    if (group) group.push(index);
    else groupByFirst.set(first, [first, index]);
  });
  if (groups) groups.push(...[...groupByFirst.values()].sort((a, b) => a[0] - b[0]));
  return duplicates;
}

// The repeated rows past the first of each group (buildExactRowKey() over every field), as
// indexes into rows in row order: what "不计入分析" leaves out for repeated rows and what the
// problem rows list without （保留）. countDuplicateRows() counts the same rows.
function findRepeatedRowIndexes(rows, fields) {
  const seen = new Set();
  const repeated = [];
  rows.forEach((row, index) => {
    const key = buildExactRowKey(row, fields);
    if (seen.has(key)) repeated.push(index);
    else seen.add(key);
  });
  return repeated;
}

function buildExactRowKey(row, fields) {
  return JSON.stringify(fields.map((field) => {
    if (!Object.prototype.hasOwnProperty.call(row, field)) return ["absent"];
    const value = row[field];
    if (value === undefined) return ["undefined"];
    if (value === null) return ["null"];
    return [typeof value, String(value)];
  }));
}

// An ID field with at least this many values and a unique share below this ratio
// looks like several records per object: it gets a hint instead of a value list.
const ID_MOSTLY_REPEATED_MIN_VALUES = 12;
const ID_MOSTLY_REPEATED_UNIQUE_RATIO = 0.5;
// Each ID field lists at most this many duplicate values, each with at most this
// many row numbers.
const ID_DUPLICATE_VALUE_LIMIT = 10;
const ID_DUPLICATE_ROW_NUMBER_LIMIT = 10;

// Duplicate values of every ID field (typeKey "id"), in field order. Values compare
// after normalizeValue() (trimmed, case kept); missing values and placeholder keys
// confirmed in confirmations are skipped. Listed values run from most to least
// frequent, ties by first appearance; the identical-row counts (buildExactRowKey
// over all fields) cover listed values only. getRowNumber(row) gives a row's file
// row or null.
// v3.4.0: rowIndexes (a Map, optional) receives, per listed field (not mostly repeated, with a
// duplicate value), every row of its duplicate values, ascending: the checkup reads them from
// here instead of grouping the column again.
// v3.4.1: keep (a Map, optional) receives per ID field what the quality layer needs to count the
// rows in analysis without grouping the column again: the duplicates (sorted, every row), the
// non-missing and the distinct counts.
function buildIdDuplicateSummary(rows, fields, profiles, getRowNumber, confirmations = {}, rowIndexes = null, keep = null) {
  const rowKeys = new Array(rows.length);
  const rowKeyAt = (index) => (rowKeys[index] ??= buildExactRowKey(rows[index], fields));
  const idFields = fields.filter((field) => profiles.some((profile) => profile.field === field && profile.typeKey === "id"));
  return idFields.map((field) => {
    const { indexesByValue, nonMissingCount } = groupIdValueIndexes(rows, field, getConfirmedPlaceholderKeys(field, confirmations));
    const duplicates = sortIdDuplicates(indexesByValue);
    if (keep) keep.set(field, { duplicates, nonMissingCount, distinctCount: indexesByValue.size });
    const uniqueRatio = nonMissingCount ? indexesByValue.size / nonMissingCount : 0;
    const mostlyRepeated = nonMissingCount >= ID_MOSTLY_REPEATED_MIN_VALUES && uniqueRatio < ID_MOSTLY_REPEATED_UNIQUE_RATIO;
    if (rowIndexes && !mostlyRepeated && duplicates.length) rowIndexes.set(field, duplicates.flatMap(([, indexes]) => indexes).sort((a, b) => a - b));
    const listed = mostlyRepeated ? [] : duplicates.slice(0, ID_DUPLICATE_VALUE_LIMIT);
    return {
      field,
      nonMissingCount,
      distinctCount: indexesByValue.size,
      uniqueRatio,
      mostlyRepeated,
      duplicateValueCount: duplicates.length,
      values: listed.map(([value, indexes]) => {
        const sameRowCounts = new Map();
        indexes.forEach((index) => sameRowCounts.set(rowKeyAt(index), (sameRowCounts.get(rowKeyAt(index)) || 0) + 1));
        const identicalGroups = [...sameRowCounts.values()].filter((count) => count > 1);
        return {
          value,
          count: indexes.length,
          rowNumbers: indexes.slice(0, ID_DUPLICATE_ROW_NUMBER_LIMIT).map((index) => getRowNumber(rows[index])),
          identicalRowCount: identicalGroups.reduce((sum, count) => sum + count, 0),
          identicalGroupCount: identicalGroups.length
        };
      })
    };
  });
}

// Row indexes of each non-missing value of an ID field, compared after
// analysisValue() (so confirmed placeholder keys are missing), values in order of
// first appearance; nonMissingCount counts the values grouped.
function groupIdValueIndexes(rows, field, confirmedKeys) {
  const indexesByValue = new Map();
  let nonMissingCount = 0;
  rows.forEach((row, index) => {
    const value = analysisValue(row[field], confirmedKeys);
    if (value === "") return;
    nonMissingCount += 1;
    const indexes = indexesByValue.get(value);
    if (indexes) indexes.push(index);
    else indexesByValue.set(value, [index]);
  });
  return { indexesByValue, nonMissingCount };
}

// [value, indexes] of the values seen more than once, most frequent first, ties by
// first appearance: the order of the quality page's duplicate table.
function sortIdDuplicates(indexesByValue) {
  return [...indexesByValue].filter(([, indexes]) => indexes.length > 1)
    .sort(([, a], [, b]) => b.length - a.length || a[0] - b[0]);
}

// ID fields that list duplicate values; mostly repeated fields do not count.
function countListedIdDuplicateFields(idDuplicates) {
  return idDuplicates.filter((item) => item.values.length).length;
}

// Fields with a placeholder key still to confirm; ignored fields do not count.
// Report snapshots list pending entries only, which have neither flag.
function countPendingPlaceholderFields(entries) {
  return new Set(entries.filter((entry) => !entry.confirmed && !entry.fieldIgnored).map((entry) => entry.field)).size;
}

// Placeholder keys confirmed as missing for a field (an empty array when none).
function getConfirmedPlaceholderKeys(field, confirmations = state.placeholderConfirmations) {
  return Object.prototype.hasOwnProperty.call(confirmations, field) ? confirmations[field] : [];
}

// Placeholder candidates of the original rows: one entry per field and
// placeholderKey(), in field order, keys by first appearance. Ignored fields add no
// new candidates but keep the keys confirmed before. confirmations maps a field to
// its confirmed keys; getRowNumber(row) gives a row's file row or null.
function buildPlaceholderSummary(rows, fields, profiles, confirmations, getRowNumber) {
  return fields.flatMap((field) => {
    const profile = profiles.find((item) => item.field === field);
    // v4.0.0 (spec 3.3): a removed column lists no writing, confirmed or not.
    if (!profile || isFieldDropped(field)) return [];
    const fieldIgnored = profile.typeKey === "ignore";
    const confirmedKeys = getConfirmedPlaceholderKeys(field, confirmations);
    if (fieldIgnored && !confirmedKeys.length) return [];
    const entries = new Map();
    rows.forEach((row) => {
      const key = placeholderKey(row[field]);
      if (!key || (fieldIgnored && !confirmedKeys.includes(key))) return;
      let entry = entries.get(key);
      if (!entry) {
        entry = { field, key, tier: placeholderTier(key), count: 0, rawValues: [], rowNumbers: [], confirmed: confirmedKeys.includes(key), fieldIgnored };
        entries.set(key, entry);
      }
      entry.count += 1;
      const rawValue = row[field].trim();
      if (!entry.rawValues.includes(rawValue)) entry.rawValues.push(rawValue);
      if (entry.rowNumbers.length < ID_DUPLICATE_ROW_NUMBER_LIMIT) entry.rowNumbers.push(getRowNumber(row));
    });
    return [...entries.values()];
  });
}

// A field's profile figures if nextKeys (currentKeys plus more) were confirmed.
// Placeholders never convert to numbers or dates, so the numeric and date counts
// stay and only the non-missing and unique counts drop. Placeholders give no date
// order evidence, and only a year-named field can allow bare years, whose share
// depends on the non-missing count: such a field is re-profiled when its date
// strategy changes.
// v4.0.0 (D4): fixedDateOrder as buildColumnProfile() takes it.
function estimateConfirmedProfile(profile, rows, currentKeys, nextKeys, numberFormatHint = "", manualTypeKey = "", fixedDateOrder = "") {
  const field = profile.field;
  const yearField = isYearFieldName(field);
  const remainingValues = [];
  const removedValues = new Set();
  let removedCount = 0;
  rows.forEach((row) => {
    const value = row[field];
    if (isMissingOrConfirmed(value, currentKeys)) return;
    if (isMissingOrConfirmed(value, nextKeys)) {
      removedCount += 1;
      removedValues.add(normalizeValue(value));
    } else if (yearField) {
      remainingValues.push(value);
    }
  });
  let counts;
  if (!yearField || JSON.stringify(buildDateStrategy(field, remainingValues, fixedDateOrder)) === JSON.stringify(profile.dateStrategy)) {
    counts = {
      nonMissingCount: profile.nonMissingCount - removedCount,
      uniqueCount: profile.uniqueCount - removedValues.size,
      numericCount: profile.numericCount,
      dateCount: profile.dateCount,
      estimated: true
    };
  } else {
    const full = buildColumnProfile(field, rows, numberFormatHint, nextKeys, fixedDateOrder);
    counts = { nonMissingCount: full.nonMissingCount, uniqueCount: full.uniqueCount, numericCount: full.numericCount, dateCount: full.dateCount, estimated: false };
  }
  const inferredTypeKey = inferFieldTypeKey(field, counts);
  const typeKey = manualTypeKey || inferredTypeKey;
  const convertedCount = { numeric: counts.numericCount, date: counts.dateCount }[typeKey];
  return {
    typeKey,
    inferredTypeKey,
    missingCount: rows.length - counts.nonMissingCount,
    uniqueCount: counts.uniqueCount,
    conversionFailureCount: convertedCount === undefined ? 0 : counts.nonMissingCount - convertedCount,
    estimated: counts.estimated
  };
}

// Fields whose number strategy has a switch or a unit conflict, ignored fields
// left out, in field order. Conflicting units run from most to fewest values,
// ties by first appearance.
function buildNumberConversionSummary(profiles) {
  return profiles.flatMap((profile) => {
    const strategy = profile.numberStrategy;
    if (profile.typeKey === "ignore" || !strategy || !(hasNumberStrategySwitch(strategy) || strategy.unitConflict)) return [];
    // v3.3.0: a column not read as numbers says nothing about what its strategy read (a film
    // called "127 Hours" among titles); a unit conflict is still named, since it is often why
    // the column is not numbers.
    const { unitCount, unitSamples, magnitudeCount, fullwidthCount } = profile.typeKey === "numeric"
      ? profile.numberReadings
      : { unitCount: 0, unitSamples: [], magnitudeCount: 0, fullwidthCount: 0 };
    const conflictUnits = strategy.unitConflict
      ? Object.entries(strategy.units).map(([unit, count]) => ({ unit, count })).sort((a, b) => b.count - a.count)
      : [];
    if (!unitCount && !magnitudeCount && !fullwidthCount && !conflictUnits.length) return [];
    return [{ field: profile.field, unit: strategy.unit, unitCount, unitSamples: [...unitSamples], magnitudeCount, fullwidthCount, conflictUnits }];
  });
}

// A category field reads as numeric-looking when, without missing values and
// placeholder spellings, at least this many values remain and their numeric share
// is at least the minimum but below the automatic numeric threshold.
const NUMERIC_LOOKING_MIN_VALUES = 5;
const NUMERIC_LOOKING_MIN_RATIO = 0.5;
const NUMERIC_LOOKING_MAX_RATIO = 0.8;

// Numeric-looking fields among the applied category fields, in field order, from
// each profile's numericLooking figures. Only a hint: types stay as they are.
function buildNumericLookingSummary(profiles) {
  return profiles.flatMap((profile) => {
    if (profile.typeKey !== "category" || !profile.numericLooking) return [];
    const { valueCount, numericCount, samples } = profile.numericLooking;
    const ratio = valueCount ? numericCount / valueCount : 0;
    if (valueCount < NUMERIC_LOOKING_MIN_VALUES || ratio < NUMERIC_LOOKING_MIN_RATIO || ratio >= NUMERIC_LOOKING_MAX_RATIO) return [];
    return [{ field: profile.field, valueCount, numericCount, ratio, samples: [...samples] }];
  });
}

// A labelled row's value counts as a total within this share of a sum of detail rows.
const SUSPECTED_TOTAL_TOLERANCE = 0.005;
// The quality page and the report list at most this many suspected totals.
const SUSPECTED_TOTAL_LIST_LIMIT = 20;
// Ranges a total can cover, in the order they are tried for each column: the detail
// rows since the previous total, every detail row above it, every detail row.
const SUSPECTED_TOTAL_SCOPES = Object.freeze(["segment", "above", "all"]);

// Rows with a total label, in row order: { index, field, label, key } with the first
// labelled field in field order (any field, ignored ones too), the cell's text and (v3.3.0)
// the normalized label in lower case, which groups the rows that say the same thing.
function findTotalLabelRows(rows, fields) {
  const found = [];
  rows.forEach((row, index) => {
    for (const field of fields) {
      const label = totalRowLabel(row[field]);
      if (label) {
        found.push({ index, field, label: String(row[field]).trim(), key: label.toLowerCase() });
        return;
      }
    }
  });
  return found;
}

function emptyTotalAddends() {
  return { sum: 0, count: 0, plain: 0, first: -1, last: -1 };
}

function addTotalAddend(addends, value, index, isPlain) {
  addends.sum += value;
  addends.count += 1;
  if (isPlain) addends.plain += 1;
  if (addends.first < 0) addends.first = index;
  addends.last = index;
}

// Whether value equals a range's sum: a finite, non-zero sum (Infinity would pass the
// comparison) of at least one row without a label.
function matchesTotalAddends(value, addends) {
  return addends.plain > 0 && Number.isFinite(addends.sum) && addends.sum !== 0
    && Math.abs(value - addends.sum) <= SUSPECTED_TOTAL_TOLERANCE * Math.abs(addends.sum);
}

// The "all" range of a column without the target row itself.
function withoutTotalAddend(column, index, value) {
  const addends = { ...column.all, sum: column.all.sum - value, count: column.all.count - 1 };
  const step = (from, by) => {
    let position = from;
    while (position >= 0 && position < column.numbers.length && (position === index || column.numbers[position] === null)) position += by;
    return position;
  };
  if (addends.first === index) addends.first = step(index, 1);
  if (addends.last === index) addends.last = step(index, -1);
  return addends;
}

// One pass over the rows. boundaries never add to a sum and start a new segment;
// targets get checked; labelled says which rows carry a label. Running sums instead of
// differences of prefix sums, so a huge value earlier in a column neither overflows nor
// absorbs the rows of a later segment. Returns index -> matches, grouped by scope.
function checkTotalRows(columns, rowCount, labelled, boundaries, targets) {
  const sums = columns.map((column) => {
    const all = emptyTotalAddends();
    column.numbers.forEach((value, index) => {
      if (value !== null && !boundaries.has(index)) addTotalAddend(all, value, index, !labelled.has(index));
    });
    return { field: column.field, numbers: column.numbers, all, segment: emptyTotalAddends(), above: emptyTotalAddends() };
  });
  const hits = new Map();
  for (let index = 0; index < rowCount; index += 1) {
    const isBoundary = boundaries.has(index);
    if (targets.has(index)) {
      const groups = new Map();
      sums.forEach((column) => {
        const value = column.numbers[index];
        if (value === null) return;
        for (const scope of SUSPECTED_TOTAL_SCOPES) {
          // A target that is not a boundary is a detail for the others, not for itself.
          const addends = scope === "all" && !isBoundary ? withoutTotalAddend(column, index, value) : column[scope];
          if (!matchesTotalAddends(value, addends)) continue;
          const group = groups.get(scope) || { scope, fields: [], first: addends.first, last: addends.last, count: 0 };
          group.fields.push(column.field);
          group.first = Math.min(group.first, addends.first);
          group.last = Math.max(group.last, addends.last);
          group.count = Math.max(group.count, addends.count);
          groups.set(scope, group);
          return;
        }
      });
      if (groups.size) hits.set(index, [...groups.values()]);
    }
    sums.forEach((column) => {
      if (isBoundary) {
        column.segment = emptyTotalAddends();
        return;
      }
      const value = column.numbers[index];
      if (value === null) return;
      addTotalAddend(column.segment, value, index, !labelled.has(index));
      addTotalAddend(column.above, value, index, !labelled.has(index));
    });
  }
  return hits;
}

// Suspected total rows of the original rows, in row order: { index, line, field, label,
// matches: [{ scope, fields, firstLine, lastLine, rowCount, contiguous }] }. Numeric
// fields read as their profiles do (number strategy, confirmed placeholders are empty).
// Rows that fail go back among the details for one more check of the rows that failed:
// a row that merely says "合计" in a note must not hide the real total below it. The
// rows that passed stay. getRowNumber(row) gives a row's file row or null. labelRows comes
// from findTotalLabelRows(): labels depend only on rows and fields, so a rebuild reuses them.
// The returned array is checkSuspectedTotals(…).totals.
function buildSuspectedTotalSummary(rows, fields, profiles, getRowNumber, labelRows = findTotalLabelRows(rows, fields)) {
  return checkSuspectedTotals(rows, fields, profiles, getRowNumber, labelRows).totals;
}

// v3.3.0: a label group is a field and a label key. A group of two or more rows of which fewer
// than half add up holds ordinary values ("Total" as a brand, "周报汇总" as a task), so its rows
// stop being labels and everything is checked again without them: a dropped row no longer
// hides other rows' sums. Dropping one group can break the totals of another, so groups are
// dropped in at most this many rounds; after the last one the check runs once more and its
// result stands.
const SUSPECTED_TOTAL_GROUP_ROUNDS = 3;

const totalLabelGroupOf = (item) => JSON.stringify([item.field, item.key]);

// The groups of two or more labelled rows of which fewer than half are in hits.
function findUnmatchedTotalLabelGroups(labelRows, hits) {
  const labelled = new Map();
  const flagged = new Map();
  labelRows.forEach((item) => {
    const group = totalLabelGroupOf(item);
    labelled.set(group, (labelled.get(group) || 0) + 1);
    if (hits.has(item.index)) flagged.set(group, (flagged.get(group) || 0) + 1);
  });
  return new Set([...labelled].filter(([group, count]) => count > 1 && (flagged.get(group) || 0) * 2 < count).map(([group]) => group));
}

// The two passes of v2.8.0 over these labelled rows: index -> matches.
function checkLabelledTotalRows(columns, rowCount, labelRows) {
  const labelled = new Set(labelRows.map((item) => item.index));
  const first = checkTotalRows(columns, rowCount, labelled, labelled, labelled);
  const failed = new Set(labelRows.map((item) => item.index).filter((index) => !first.has(index)));
  if (!failed.size) return first;
  const second = checkTotalRows(columns, rowCount, labelled, new Set(first.keys()), failed);
  return new Map([...first, ...second]);
}

// { totals, labelRowCount }: totals in row order as buildSuspectedTotalSummary() returns them;
// labelIndexes (v3.4.0, R7) are those rows, indexes into rows in row order: 写着合计但对不上 is them
// without the totals. labelRowCount counts the labelled rows of the last check (the "另有 N 行" sentence leaves the
// dropped groups out). Numbers are read once for every round.
// v4.0.0 ⑨ (D3): deletedRows (a Set of indexes, or none) take part as any row; a match whose details
// include some gets their file rows as deletedLines (only then, so a table without deleted rows has the
// matches of v3.5.1).
function checkSuspectedTotals(rows, fields, profiles, getRowNumber, labelRows = findTotalLabelRows(rows, fields), deletedRows = null) {
  if (!labelRows.length) return { totals: [], labelRowCount: 0, labelIndexes: [] };
  const columns = profiles.filter((profile) => profile.typeKey === "numeric").map((profile) => {
    const parseNumber = getNumberParser(profile.numberStrategy);
    const field = profile.field;
    return { field, numbers: rows.map((row) => (isMissingOrConfirmed(row[field], profile.confirmedKeys) ? null : parseNumber(row[field]))) };
  });
  if (!columns.length) return { totals: [], labelRowCount: labelRows.length, labelIndexes: labelRows.map((item) => item.index) };
  let active = labelRows;
  let hits = checkLabelledTotalRows(columns, rows.length, active);
  for (let round = 0; round < SUSPECTED_TOTAL_GROUP_ROUNDS; round += 1) {
    const dropped = findUnmatchedTotalLabelGroups(active, hits);
    if (!dropped.size) break;
    active = active.filter((item) => !dropped.has(totalLabelGroupOf(item)));
    hits = active.length ? checkLabelledTotalRows(columns, rows.length, active) : new Map();
  }
  const labelled = new Set(active.map((item) => item.index));
  const numbersOf = new Map(columns.map((column) => [column.field, column.numbers]));
  // The deleted details of a match: between its first and last row, not labelled, with a number in one
  // of its fields.
  const deletedAddends = (match) => (deletedRows && deletedRows.size
    ? [...deletedRows].filter((index) => index >= match.first && index <= match.last && !labelled.has(index)
      && match.fields.some((field) => numbersOf.get(field)[index] !== null)).sort((a, b) => a - b)
    : []);
  const totals = active.flatMap(({ index, field, label }) => {
    const matches = hits.get(index);
    if (!matches) return [];
    return [{
      index,
      line: getRowNumber(rows[index]),
      field,
      label,
      matches: matches.map((match) => {
        const deleted = deletedAddends(match);
        return {
          scope: match.scope,
          fields: match.fields,
          firstLine: getRowNumber(rows[match.first]),
          lastLine: getRowNumber(rows[match.last]),
          rowCount: match.count,
          contiguous: match.last - match.first + 1 === match.count,
          ...(deleted.length ? { deletedLines: deleted.map((row) => getRowNumber(rows[row])) } : {})
        };
      })
    }];
  });
  return { totals, labelRowCount: active.length, labelIndexes: active.map((item) => item.index) };
}

// Formula errors by field, in field order: { field, count, byError, lines }. They are
// read once on import, so the summary does not follow the field configuration; ignored
// fields are marked when shown. getErrors(row) gives a row's { field: "#DIV/0!" } or undefined.
function buildFormulaErrorSummary(rows, fields, getErrors, getRowNumber) {
  const byField = new Map();
  rows.forEach((row) => {
    const errors = getErrors(row);
    if (!errors) return;
    fields.forEach((field) => {
      const error = errors[field];
      if (!error) return;
      let item = byField.get(field);
      if (!item) {
        item = { field, count: 0, byError: Object.create(null), lines: [] };
        byField.set(field, item);
      }
      item.count += 1;
      item.byError[error] = (item.byError[error] || 0) + 1;
      if (item.lines.length < ID_DUPLICATE_ROW_NUMBER_LIMIT) item.lines.push(getRowNumber(row));
    });
  });
  return fields.flatMap((field) => (byField.has(field) ? [byField.get(field)] : []));
}

// ---- Format consistency: date styles, constant columns, look-alike values ----

// Scans of the imported rows that a rebuild can reuse, like state.totalLabelRows: a field's
// writings depend only on its cells (placeholder spellings are left out, confirmed or not), and
// its date styles only on its cells, its date cells and its date strategy, which stays the same
// for a field not read by year (placeholders give no order evidence, contract 17).
// v3.4.0: the checkup's per-row results live here too, so it reads no row twice per import:
// dateStyleRows (per field, every row with a date style and its style, filled by the same scan as
// dateStyles), lookAlikeRows (per field, the rows isCountedWriting() counts), placeholderCells (per
// field, every cell with a placeholder spelling and its key) and conversionRows (per profile, the
// rows failing its applied type, kept with the typeKey and confirmedKeys they were made for) and
// outlierRows (per profile, its rows beyond the quality statistics' bounds, kept with what they
// were made for, so a rebuild scans only the columns whose profile or bounds changed).
function createFormatScans() {
  return { dateStyles: new Map(), writings: new Map(), dateStyleRows: new Map(), lookAlikeRows: new Map(), placeholderCells: new Map(), conversionRows: new WeakMap(), outlierRows: new WeakMap() };
}

// v4.1.0 ②c (spec 6.9, U3): in a column with Excel date cells (state.dateCellFields), a text the
// xlsx export writes as a date cell (isEditDateText(), the export's own test) is in the date
// cells' style. dateStyleOf() does not know the column and stays as it is.
function isDateCellText(field, value) {
  return typeof value === "string" && state.dateCellFields.has(field) && isEditDateText(value);
}

// Calls visit(index, style, value) for every row of a field with a date style, the Excel
// date cell first (and, U3, a text written as one on export). Each distinct text is classified once.
function forEachDateStyle(rows, profile, getDateCells, visit) {
  const field = profile.field;
  const styleByText = new Map();
  rows.forEach((row, index) => {
    const value = row[field];
    let style;
    if (getDateCells(row)?.[field]) {
      style = DATE_STYLE_EXCEL_CELL;
    } else {
      style = styleByText.get(value);
      if (style === undefined) {
        style = isDateCellText(field, value) ? DATE_STYLE_EXCEL_CELL : dateStyleOf(value, profile.dateStrategy);
        styleByText.set(value, style);
      }
    }
    if (style) visit(index, style, value);
  });
}

function scanDateStyles(rows, profile, getDateCells, getRowNumber, scans) {
  const cached = scans.dateStyles.get(profile.field);
  if (cached) return cached;
  const styles = new Map();
  const rowStyles = { indexes: [], keys: [] };
  forEachDateStyle(rows, profile, getDateCells, (index, key, value) => {
    rowStyles.indexes.push(index);
    rowStyles.keys.push(key);
    const style = styles.get(key);
    if (style) style.count += 1;
    else styles.set(key, { key, count: 1, sample: displayValue(value), firstLine: getRowNumber(rows[index]) });
  });
  const sorted = [...styles.values()].sort((a, b) => b.count - a.count);
  scans.dateStyles.set(profile.field, sorted);
  scans.dateStyleRows?.set(profile.field, rowStyles);
  return sorted;
}

// Fields whose readable dates are written in two or more styles, in field order: applied
// date fields that are not read by year. { field, styles: [{ key, count, sample, firstLine }],
// mainKey, otherCount }: styles run from most to fewest values, ties by first appearance,
// and the first is the main one.
function buildDateStyleSummary(rows, profiles, getDateCells, getRowNumber, scans = createFormatScans()) {
  return profiles.flatMap((profile) => {
    if (profile.typeKey !== "date" || profile.dateStrategy?.granularity === "year") return [];
    const sorted = scanDateStyles(rows, profile, getDateCells, getRowNumber, scans);
    if (sorted.length < 2) return [];
    return [{ field: profile.field, styles: sorted, mainKey: sorted[0].key, otherCount: sorted.slice(1).reduce((sum, style) => sum + style.count, 0) }];
  });
}
// A column reads as constant from this many non-missing values.
const CONSTANT_FIELD_MIN_VALUES = 5;

// Constant columns from the profile figures, so no rows are read: not ignored, at least the
// minimum of non-missing values, one distinct value. Confirmed placeholders are missing there
// already; a value that is a placeholder spelling is left to the placeholder section.
function buildConstantFieldSummary(profiles) {
  return profiles.flatMap((profile) => {
    if (profile.typeKey === "ignore" || profile.uniqueCount !== 1 || profile.nonMissingCount < CONSTANT_FIELD_MIN_VALUES) return [];
    const value = profile.sampleValues[0];
    return placeholderKey(value) ? [] : [{ field: profile.field, value, count: profile.nonMissingCount, missingCount: profile.missingCount }];
  });
}

// The quality page and the report list at most this many groups per field, and this
// many writings per group.
const LOOK_ALIKE_GROUP_LIMIT = 10;
const LOOK_ALIKE_VARIANT_LIMIT = 10;

// Writings of a field. Works on distinct raw texts, so the per-cell cost is one Map update;
// placeholder spellings, missing values and everything heavier run once per text. edgeTexts
// holds the raw texts with removable whitespace, invisibleOnlyTexts the trimmed texts of nothing
// but invisible characters, groupOf maps a trimmed writing to its group, and groups run from
// most to fewest rows, ties by first appearance. rowCount counts each row once, and only the
// rows isCountedWriting() counts (v3.4.0): a group's main writing is not counted.
function collectFieldWritings(rows, field) {
  const rawCounts = new Map();
  for (let index = 0; index < rows.length; index += 1) {
    const value = rows[index][field];
    if (typeof value !== "string") continue;
    const count = rawCounts.get(value);
    rawCounts.set(value, count === undefined ? 1 : count + 1);
  }
  const trimmedCounts = new Map();
  const kept = [];
  rawCounts.forEach((count, raw) => {
    if (isMissing(raw) || placeholderKey(raw)) return;
    const trimmed = raw.trim();
    kept.push([raw, count, trimmed]);
    trimmedCounts.set(trimmed, (trimmedCounts.get(trimmed) || 0) + count);
  });
  const invisibleOnlyTexts = new Set();
  const textsByKey = new Map();
  trimmedCounts.forEach((count, text) => {
    const key = lookAlikeKey(text);
    if (!key) {
      invisibleOnlyTexts.add(text);
      return;
    }
    const texts = textsByKey.get(key);
    if (texts) texts.push(text);
    else textsByKey.set(key, [text]);
  });
  const groups = [];
  textsByKey.forEach((texts) => {
    if (texts.length < 2) return;
    const variants = texts.map((text) => ({ text, count: trimmedCounts.get(text) })).sort((a, b) => b.count - a.count);
    groups.push({ variants, reasons: lookAlikeReasons(texts), rowCount: variants.reduce((sum, variant) => sum + variant.count, 0) });
  });
  // v3.4.1: the groups in first-appearance order (before the sort), and each group member's rank
  // in its group's first appearance (a key's texts are pushed in first appearance).
  const firstOrderGroups = groups.slice();
  const textRank = new Map();
  textsByKey.forEach((texts) => { if (texts.length > 1) texts.forEach((text, rank) => textRank.set(text, rank)); });
  groups.sort((a, b) => b.rowCount - a.rowCount);
  const groupOf = new Map();
  groups.forEach((group, position) => group.variants.forEach((variant) => groupOf.set(variant.text, position)));
  const edgeTexts = new Map();
  let edgeSpaceCount = 0;
  let invisibleOnlyCount = 0;
  let rowCount = 0;
  kept.forEach(([raw, count, trimmed]) => {
    const hasEdge = hasEdgeWhitespace(raw);
    const invisibleOnly = invisibleOnlyTexts.has(trimmed);
    if (hasEdge) {
      edgeTexts.set(raw, count);
      edgeSpaceCount += count;
    }
    if (invisibleOnly) invisibleOnlyCount += count;
    if (isCountedWriting(groups, groupOf, trimmed, hasEdge, invisibleOnly)) rowCount += count;
  });
  // v3.4.1: the quality layer sorts groups and writings again from firstOrder without reading the
  // rows. Not enumerable, so nothing that copies or compares a writings object sees it.
  const writings = { edgeTexts, invisibleOnlyTexts, groupOf, groups, edgeSpaceCount, invisibleOnlyCount, rowCount };
  Object.defineProperty(writings, "firstOrder", { value: { textRank, groups: firstOrderGroups } });
  return writings;
}

// v3.4.0: the main writing of a look-alike group is its most frequent trimmed writing, clean or
// not; a tie for the most frequent leaves the group without one (null), and then every writing
// counts. variants run from most to fewest, so only the first two are compared.
function lookAlikeMainText(group) {
  const [first, second] = group.variants;
  return second && second.count === first.count ? null : first.text;
}

// v3.4.0: whether a cell counts for 写法不一样: edge whitespace, nothing but invisible characters,
// or a writing of a group other than its main writing. The summary's rowCount and
// listLookAlikeRows() both ask this, so the list and the count agree (contract 19).
function isCountedWriting(groups, groupOf, trimmed, hasEdge, invisibleOnly) {
  if (hasEdge || invisibleOnly) return true;
  const position = groupOf.get(trimmed);
  return position !== undefined && lookAlikeMainText(groups[position]) !== trimmed;
}

function readFieldWritings(rows, field, scans) {
  let writings = scans.writings.get(field);
  if (!writings) {
    writings = collectFieldWritings(rows, field);
    scans.writings.set(field, writings);
  }
  return writings;
}

function isLookAlikeField(profile) {
  return profile.typeKey === "category" || profile.typeKey === "id";
}

// Applied category and ID fields with edge whitespace, cells of nothing but invisible characters
// or look-alike groups, in field order: { field, edgeSpaceCount, edgeSample, invisibleOnlyCount,
// groups, groupCount, rowCount }. rowCount is what the problem rows list, each row once.
function buildLookAlikeSummary(rows, profiles, scans = createFormatScans()) {
  return profiles.flatMap((profile) => {
    if (!isLookAlikeField(profile)) return [];
    const { edgeTexts, groups, edgeSpaceCount, invisibleOnlyCount, rowCount } = readFieldWritings(rows, profile.field, scans);
    if (!rowCount) return [];
    return [{
      field: profile.field,
      edgeSpaceCount,
      edgeSample: edgeTexts.size ? edgeTexts.keys().next().value : "",
      invisibleOnlyCount,
      groups: groups.slice(0, LOOK_ALIKE_GROUP_LIMIT).map((group) => ({ ...group, variantCount: group.variants.length, variants: group.variants.slice(0, LOOK_ALIKE_VARIANT_LIMIT) })),
      groupCount: groups.length,
      rowCount
    }];
  });
}
// ---- Problem rows: the rows behind each quality-page count ----
// A category is { kind, field, key } with kind one of missing, formulaError, conversion,
// dateStyle, outlier, duplicateRows, suspectedTotal, idDuplicate, lookAlike, placeholder, parseWarnings. Every
// list comes from the same checks as its quality count and reads the original rows (state.rows), never
// the filters. Items are { index (into state.rows, or null), line (file row or
// null), note, ... }, in file order; the duplicate kinds go group by group.

function problemRowItem(index, note, extra = {}) {
  return { index, line: getSourceRowNumber(state.rows[index]), note, ...extra };
}

// v3.2.0: the 说明 of problem rows in both languages. A list picks its language once
// (Lpick), so a list of many rows builds only that language's notes.
const PROBLEM_ROW_NOTES = Lp({
  formulaError: (error) => `公式错误 ${error}`,
  missing: "空值",
  confirmed: "已按空值处理",
  pending: "待确认",
  notDate: "认不出是日期",
  notNumber: "认不出是数字",
  above: (bound) => `高于上界 ${bound}`,
  below: (bound) => `低于下界 ${bound}`,
  repeatGroup: (group, kept) => `第 ${group} 组${kept ? "（保留）" : ""}`,
  idGroup: (group, value, count) => `第 ${group} 组：「${value}」出现 ${count} 次`,
  noLine: "（没有行号）",
  notImported: "（这一行没有可分析的数据，未导入）"
}, {
  formulaError: (error) => `Formula error ${error}`,
  missing: "Blank",
  confirmed: "Treated as blank",
  pending: "Not treated as blank yet",
  notDate: "Not recognized as a date",
  notNumber: "Not recognized as a number",
  above: (bound) => `Above the upper bound ${bound}`,
  below: (bound) => `Below the lower bound ${bound}`,
  repeatGroup: (group, kept) => `Group ${group}${kept ? " (kept)" : ""}`,
  idGroup: (group, value, count) => `Group ${group}: “${value}” appears ${count} ${count === 1 ? "time" : "times"}`,
  noLine: " (no row number)",
  notImported: " (this row has no data to analyze and was not imported)"
});

// Missing values of a field, counted as its profile counts missingCount (with the
// placeholder keys the profile was built with). Ignored fields keep theirs.
// v3.4.1: every list below leaves out the rows not counted in the analysis, with the quality
// layer's counts (the whole file's while no row is left out).
function listMissingRows(field) {
  const profile = getQualityProfile(field);
  if (!profile) return null;
  const notes = Lpick(PROBLEM_ROW_NOTES);
  const items = [];
  state.rows.forEach((row, index) => {
    if (isQualityExcluded(index) || !isMissingOrConfirmed(row[field], profile.confirmedKeys)) return;
    const error = state.sourceFormulaErrors.get(row)?.[field];
    items.push(problemRowItem(index, error ? notes.formulaError(error) : isMissing(row[field]) ? notes.missing : notes.confirmed));
  });
  return { items, count: profile.missingCount };
}

// Values that fail the applied numeric or date type, by getProfileConversionCheck().
function listConversionFailureRows(field) {
  const profile = getQualityProfile(field);
  const fails = profile && getProfileConversionCheck(profile, profile.typeKey);
  if (!fails) return null;
  const notes = Lpick(PROBLEM_ROW_NOTES);
  const note = profile.typeKey === "date" ? notes.notDate : notes.notNumber;
  const items = [];
  state.rows.forEach((row, index) => {
    const value = row[field];
    if (!isQualityExcluded(index) && !isMissingOrConfirmed(value, profile.confirmedKeys) && fails(value)) items.push(problemRowItem(index, note));
  });
  return { items, count: profile.conversionFailureCount };
}

// Values strictly outside the IQR bounds of the quality statistics, read with the
// same number parser; values that fail conversion are never outliers.
function listOutlierRows(field) {
  const stat = getQualityNumericStats().find((item) => item.field === field);
  const profile = getFieldProfile(field);
  if (!stat || !profile) return null;
  const parseNumber = getNumberParser(profile.numberStrategy);
  const notes = Lpick(PROBLEM_ROW_NOTES);
  const above = notes.above(formatFieldNumber(field, stat.upperBound));
  const below = notes.below(formatFieldNumber(field, stat.lowerBound));
  const items = [];
  state.rows.forEach((row, index) => {
    if (isQualityExcluded(index) || isMissingOrConfirmed(row[field], profile.confirmedKeys)) return;
    const number = parseNumber(row[field]);
    if (number === null) return;
    if (number > stat.upperBound) items.push(problemRowItem(index, above));
    else if (number < stat.lowerBound) items.push(problemRowItem(index, below));
  });
  return { items, count: stat.outlierCount };
}

// Exactly repeated rows (buildExactRowKey() over every field), grouped, groups by
// first appearance. The first row of a group stays in the analysis when the repeated rows
// are left out (findRepeatedRowIndexes()), so the quality count (state.duplicateRows) leaves
// it out: items = count + groupCount.
function listDuplicateRowGroups() {
  // v3.4.1: while rows are left out, the groups with two or more counted rows (the layer's).
  const layer = getQualityLayer();
  if (layer) {
    if (!layer.duplicateRows) return null;
    const notes = Lpick(PROBLEM_ROW_NOTES);
    const items = [];
    layer.duplicateGroups.forEach((indexes, position) => {
      indexes.forEach((index, at) => items.push(problemRowItem(index, notes.repeatGroup(position + 1, !at), { group: position + 1, kept: !at })));
    });
    return { items, count: layer.duplicateRows, groupCount: layer.duplicateGroups.length };
  }
  if (!state.duplicateRows) return null;
  const groups = new Map();
  state.rows.forEach((row, index) => {
    const key = buildExactRowKey(row, state.fields);
    const indexes = groups.get(key);
    if (indexes) indexes.push(index);
    else groups.set(key, [index]);
  });
  const notes = Lpick(PROBLEM_ROW_NOTES);
  const items = [];
  let group = 0;
  groups.forEach((indexes) => {
    if (indexes.length < 2) return;
    group += 1;
    indexes.forEach((index, position) => items.push(problemRowItem(index, notes.repeatGroup(group, !position), { group, kept: !position })));
  });
  return { items, count: state.duplicateRows, groupCount: group };
}

// Every duplicate value of an ID field and every row of it, in the order of the
// quality page's table (sortIdDuplicates()) but without its limits. Mostly repeated
// fields get no list.
function listIdDuplicateRows(field) {
  const summary = qualityOf("idDuplicates").find((item) => item.field === field);
  const profile = getFieldProfile(field);
  if (!summary || !profile || summary.mostlyRepeated || !summary.duplicateValueCount) return null;
  const layer = getQualityLayer();
  const sorted = layer ? layer.idGroups.get(field) : sortIdDuplicates(groupIdValueIndexes(state.rows, field, profile.confirmedKeys).indexesByValue);
  const notes = Lpick(PROBLEM_ROW_NOTES);
  const items = [];
  sorted.forEach(([value, indexes], position) => {
    const note = notes.idGroup(position + 1, value, indexes.length);
    indexes.forEach((index) => items.push(problemRowItem(index, note, { group: position + 1, value })));
  });
  return { items, count: items.length, valueCount: summary.duplicateValueCount };
}

// Rows holding one placeholder key of a field, confirmed or not.
function listPlaceholderRows(field, key) {
  const entry = qualityOf("placeholders").find((item) => item.field === field && item.key === key);
  if (!entry || !entry.count) return null;
  const note = entry.confirmed ? Lpick(PROBLEM_ROW_NOTES).confirmed : Lpick(PROBLEM_ROW_NOTES).pending;
  const items = [];
  state.rows.forEach((row, index) => {
    if (!isQualityExcluded(index) && placeholderKey(row[field]) === key) items.push(problemRowItem(index, note));
  });
  return { items, count: entry.count };
}

// One item per parse warning, in warning order. A warning whose line is not among
// the imported rows (a dropped blank row) or that has no line gets no row.
function listParseWarningRows() {
  const warnings = qualityOf("parseWarnings");
  if (!warnings.length) return null;
  const indexByLine = new Map();
  state.rows.forEach((row, index) => {
    const line = getSourceRowNumber(row);
    if (line !== null && !indexByLine.has(line)) indexByLine.set(line, index);
  });
  const notes = Lpick(PROBLEM_ROW_NOTES);
  const items = warnings.map((warning) => {
    const index = warning.row === null ? null : indexByLine.get(warning.row) ?? null;
    const reason = warning.row === null ? notes.noLine : index === null ? notes.notImported : "";
    return { index, line: warning.row, note: `${formatParseWarning(warning)}${reason}` };
  });
  return { items, count: items.length };
}

// Every suspected total row; the note names the columns that matched and the cell to
// highlight is the label's.
function listSuspectedTotalRows() {
  // v3.4.1: a total left out is no longer a problem; with every one left out there is nothing to view.
  const totals = state.suspectedTotals.filter((item) => !isQualityExcluded(item.index));
  if (!totals.length) return null;
  const items = totals.map((item) => problemRowItem(item.index, formatSuspectedTotalMatches(item), { highlightField: item.field }));
  return { items, count: items.length };
}

// Rows whose cell in this field held a formula error when imported.
function listFormulaErrorRows(field) {
  const summary = qualityOf("formulaErrors").find((item) => item.field === field);
  if (!summary) return null;
  const notes = Lpick(PROBLEM_ROW_NOTES);
  const items = [];
  state.rows.forEach((row, index) => {
    if (isQualityExcluded(index)) return;
    const error = state.sourceFormulaErrors.get(row)?.[field];
    if (error) items.push(problemRowItem(index, notes.formulaError(error)));
  });
  return { items, count: summary.count };
}

// Rows whose readable date is not in the main style of a mixed field, in file order: the
// same classification as the summary (forEachDateStyle()).
function listDateStyleRows(field) {
  const summary = qualityOf("dateStyles").find((item) => item.field === field);
  const profile = getFieldProfile(field);
  if (!summary || !profile) return null;
  const items = [];
  forEachDateStyle(state.rows, profile, (row) => state.sourceDateCells.get(row), (index, key) => {
    if (key !== summary.mainKey && !isQualityExcluded(index)) items.push(problemRowItem(index, formatDateStyleRowNote(key, summary.mainKey), { style: key }));
  });
  return { items, count: summary.otherCount };
}

// The rows the summary counts (isCountedWriting(), v3.4.0: a group's main writing is not
// listed, the 说明 names it): group by group, then the others, each in file order. The same
// collection as the summary (readFieldWritings()).
function listLookAlikeRows(field) {
  const summary = qualityOf("lookAlikes").find((item) => item.field === field);
  if (!summary) return null;
  const { edgeTexts, invisibleOnlyTexts, groupOf, groups } = getQualityWritings(field);
  const byGroup = groups.map(() => []);
  const others = [];
  state.rows.forEach((row, index) => {
    if (isQualityExcluded(index)) return;
    const value = row[field];
    // The collection left out missing values and placeholder spellings, so they match nothing here.
    if (typeof value !== "string") return;
    const trimmed = value.trim();
    const position = groupOf.get(trimmed);
    const hasEdge = edgeTexts.has(value);
    const invisibleOnly = invisibleOnlyTexts.has(trimmed);
    if (!isCountedWriting(groups, groupOf, trimmed, hasEdge, invisibleOnly)) return;
    // A cell that is the main writing once trimmed counts for its edge spaces only: its 说明 names
    // no group, but it stays with its group in the list.
    const main = position === undefined ? null : lookAlikeMainText(groups[position]);
    const note = formatLookAlikeRowNote(value, position === undefined || trimmed === main ? null : { position, reasons: groups[position].reasons, main }, hasEdge, invisibleOnly);
    (position === undefined ? others : byGroup[position]).push(problemRowItem(index, note, { group: position === undefined ? 0 : position + 1 }));
  });
  return { items: [...byGroup.flat(), ...others], count: summary.rowCount };
}

// v4.1.0 ① (V9): the first rows (file order) of a line of the quality page with rows (blanks, high or
// low values, date formats, writings): the rows listProblemRows() lists for it, read from what the
// import and the rebuilds keep (the checkup's lists), so no cell is read again. { indexes, more } or null.
function listProblemFirstRows(category, limit) {
  const field = category?.field;
  let listed = null;
  switch (category?.kind) {
    case "missing": {
      const profile = getQualityProfile(field);
      if (!profile) return null;
      listed = [];
      for (let index = 0; index < state.rows.length && listed.length <= limit; index += 1) {
        if (!isQualityExcluded(index) && isMissingOrConfirmed(state.rows[index][field], profile.confirmedKeys)) listed.push(index);
      }
      break;
    }
    case "outlier": {
      const stat = getQualityNumericStats().find((item) => item.field === field);
      const profile = getFieldProfile(field);
      if (!stat || !profile) return null;
      listed = checkupOutlierRows(profile, stat, state.formatScans).indexes;
      break;
    }
    case "dateStyle": {
      const summary = qualityOf("dateStyles").find((item) => item.field === field);
      const rowStyles = state.formatScans.dateStyleRows.get(field);
      if (!summary || !rowStyles) return null;
      listed = rowStyles.indexes.filter((index, position) => rowStyles.keys[position] !== summary.mainKey);
      break;
    }
    case "lookAlike":
      if (!qualityOf("lookAlikes").some((item) => item.field === field)) return null;
      listed = getQualityLookAlikeRows(field);
      break;
    default:
      return null;
  }
  const indexes = [];
  let more = false;
  for (const index of listed) {
    if (isQualityExcluded(index)) continue;
    if (indexes.length === limit) {
      more = true;
      break;
    }
    indexes.push(index);
  }
  return { indexes, more };
}
// Categories with rows to show, in this order: missing, formula errors, format problems,
// date styles (per field), outliers (per field), duplicate rows, suspected totals, ID duplicates
// (per field), look-alike values (per field), placeholders (per field and key), parse warnings. count / unit describe the quality figure for labels:
// row, value, duplicateRow (without each group's kept row), duplicateValue, warning.
function listProblemCategories() {
  // v3.4.1: every count from the quality layer while rows are left out.
  const profiles = getQualityProfiles();
  const totals = state.suspectedTotals.filter((item) => !isQualityExcluded(item.index)).length;
  const duplicateRows = qualityOf("duplicateRows");
  const parseWarnings = qualityOf("parseWarnings");
  return [
    ...profiles.filter((profile) => profile.missingCount > 0 && !isFieldDropped(profile.field))
      .map((profile) => ({ kind: "missing", field: profile.field, count: profile.missingCount, unit: "row" })),
    ...qualityOf("formulaErrors").map((item) => ({ kind: "formulaError", field: item.field, count: item.count, unit: "value" })),
    ...profiles.filter((profile) => profile.conversionFailureCount > 0)
      .map((profile) => ({ kind: "conversion", field: profile.field, count: profile.conversionFailureCount, unit: "value" })),
    ...qualityOf("dateStyles").map((item) => ({ kind: "dateStyle", field: item.field, count: item.otherCount, unit: "value" })),
    ...getQualityNumericStats().filter((stat) => stat.outlierCount > 0)
      .map((stat) => ({ kind: "outlier", field: stat.field, count: stat.outlierCount, unit: "value" })),
    ...(duplicateRows > 0 ? [{ kind: "duplicateRows", count: duplicateRows, unit: "duplicateRow" }] : []),
    ...(totals ? [{ kind: "suspectedTotal", count: totals, unit: "row" }] : []),
    ...qualityOf("idDuplicates").filter((item) => !item.mostlyRepeated && item.duplicateValueCount > 0)
      .map((item) => ({ kind: "idDuplicate", field: item.field, count: item.duplicateValueCount, unit: "duplicateValue" })),
    ...qualityOf("lookAlikes").map((item) => ({ kind: "lookAlike", field: item.field, count: item.rowCount, unit: "row" })),
    // A confirmed spelling only the left-out rows hold stays listed with 0 and has nothing to view.
    ...qualityOf("placeholders").filter((entry) => entry.count > 0).map((entry) => ({ kind: "placeholder", field: entry.field, key: entry.key, count: entry.count, unit: "row" })),
    ...(parseWarnings.length ? [{ kind: "parseWarnings", count: parseWarnings.length, unit: "warning" }] : [])
  ];
}

// The rows of one category, or null when it has none to show now.
function listProblemRows(category) {
  switch (category?.kind) {
    case "missing": return listMissingRows(category.field);
    case "conversion": return listConversionFailureRows(category.field);
    case "outlier": return listOutlierRows(category.field);
    case "duplicateRows": return listDuplicateRowGroups();
    case "idDuplicate": return listIdDuplicateRows(category.field);
    case "placeholder": return listPlaceholderRows(category.field, category.key);
    case "parseWarnings": return listParseWarningRows();
    case "suspectedTotal": return listSuspectedTotalRows();
    case "formulaError": return listFormulaErrorRows(category.field);
    case "dateStyle": return listDateStyleRows(category.field);
    case "lookAlike": return listLookAlikeRows(category.field);
    default: return null;
  }
}

// ---- v3.4.0: the checkup (体检结果) ----
// The eight kinds of the first screen, in the order of its cards; the first five change the
// statistics. The other problem-row kinds (missing, outliers, ID duplicates) are not counted.
const CHECKUP_KINDS = Object.freeze(["suspectedTotal", "duplicateRows", "formulaError", "conversion", "placeholder", "dateStyle", "lookAlike", "parseWarnings"]);
const CHECKUP_AFFECTS_STATISTICS = new Set(["suspectedTotal", "duplicateRows", "formulaError", "conversion", "placeholder"]);

// The rows of a field failing its applied type: listConversionFailureRows()'s check, made once per
// profile, type and confirmed keys (a field type change keeps the profile object). { indexes, keys }:
// keys[i] is placeholderKey() of that row's value (null for most), read in the same pass, so the
// summary and the cards never read these cells again.
function checkupConversionRows(profile, scans) {
  const cached = scans.conversionRows.get(profile);
  if (cached && cached.typeKey === profile.typeKey && cached.confirmedKeys === profile.confirmedKeys) return cached.result;
  const fails = getProfileConversionCheck(profile, profile.typeKey);
  const result = { indexes: [], keys: [] };
  if (fails) {
    const field = profile.field;
    state.rows.forEach((row, index) => {
      const value = row[field];
      if (!isMissingOrConfirmed(value, profile.confirmedKeys) && fails(value)) {
        result.indexes.push(index);
        result.keys.push(placeholderKey(value));
      }
    });
  }
  scans.conversionRows.set(profile, { typeKey: profile.typeKey, confirmedKeys: profile.confirmedKeys, result });
  return result;
}

// The rows of a numeric field beyond its quality statistics' bounds (listOutlierRows()'s check):
// { indexes, high, low }, made once per profile, type, confirmed keys, number strategy and bounds.
// v3.4.1: two entries per profile, the whole file's bounds and the latest other ones (the rows in
// analysis), so leaving rows out and bringing them back does not scan the column each time.
function checkupOutlierRows(profile, stat, scans) {
  const fits = (entry) => entry && entry.typeKey === profile.typeKey && entry.confirmedKeys === profile.confirmedKeys && entry.numberStrategy === profile.numberStrategy
    && Object.is(entry.lowerBound, stat.lowerBound) && Object.is(entry.upperBound, stat.upperBound);
  let slots = scans.outlierRows.get(profile);
  if (!slots) {
    slots = { whole: null, other: null };
    scans.outlierRows.set(profile, slots);
  }
  if (fits(slots.whole)) return slots.whole.result;
  if (fits(slots.other)) return slots.other.result;
  const result = scanCheckupOutlierRows(profile, stat);
  const entry = { typeKey: profile.typeKey, confirmedKeys: profile.confirmedKeys, numberStrategy: profile.numberStrategy, lowerBound: stat.lowerBound, upperBound: stat.upperBound, result };
  // The whole file's bounds are those of state.qualityNumericStats.
  const whole = (state.qualityNumericStats || []).find((item) => item.field === profile.field);
  if (whole && Object.is(whole.lowerBound, stat.lowerBound) && Object.is(whole.upperBound, stat.upperBound)) slots.whole = entry;
  else slots.other = entry;
  return result;
}

// One pass over a column for checkupOutlierRows(); strictly beyond a bound, as the statistics count.
function scanCheckupOutlierRows(profile, stat) {
  const field = profile.field;
  const parseNumber = getNumberParser(profile.numberStrategy);
  const indexes = [];
  let high = 0;
  let low = 0;
  state.rows.forEach((row, index) => {
    if (isMissingOrConfirmed(row[field], profile.confirmedKeys)) return;
    const number = parseNumber(row[field]);
    if (number === null) return;
    if (number > stat.upperBound) { high += 1; indexes.push(index); } else if (number < stat.lowerBound) { low += 1; indexes.push(index); }
  });
  return { indexes, high, low };
}

// Every cell of a field with a placeholder spelling (listPlaceholderRows()'s check), once per import.
function checkupPlaceholderCells(field, scans) {
  let cells = scans.placeholderCells.get(field);
  if (!cells) {
    cells = { indexes: [], keys: [] };
    state.rows.forEach((row, index) => {
      const key = placeholderKey(row[field]);
      if (key) {
        cells.indexes.push(index);
        cells.keys.push(key);
      }
    });
    scans.placeholderCells.set(field, cells);
  }
  return cells;
}

// The rows a look-alike field counts (isCountedWriting(), as listLookAlikeRows()), in row order.
function checkupLookAlikeRows(field, scans) {
  let indexes = scans.lookAlikeRows.get(field);
  if (!indexes) {
    const { edgeTexts, invisibleOnlyTexts, groupOf, groups } = readFieldWritings(state.rows, field, scans);
    indexes = [];
    state.rows.forEach((row, index) => {
      const value = row[field];
      if (typeof value !== "string") return;
      const trimmed = value.trim();
      if (isCountedWriting(groups, groupOf, trimmed, edgeTexts.has(value), invisibleOnlyTexts.has(trimmed))) indexes.push(index);
    });
    scans.lookAlikeRows.set(field, indexes);
  }
  return indexes;
}

// What the checkup shows, from the same checks as the quality page's counts (contract 19), read
// from what the import and the rebuilds keep: the duplicate groups of countDuplicateRows(), the date
// styles of scanDateStyles(), the writings of readFieldWritings(); no row key, date style or total
// label is made here. Per kind (CHECKUP_KINDS order, only kinds with rows): rows (indexes into
// state.rows, ascending), cells ({ index, field }, field null for the whole-row kinds; conversion and
// placeholder cells add key, and placeholder cells come one field and key after another, each in
// row order), fields,
// affectsStatistics, otherKindRows (K: rows in another kind too) and onlyRows. Then N (rowCount, the
// rows of any kind), multiRows (rows of two or more kinds), kindsOfRow (index -> kinds) and the bar's
// segments: each kind's onlyRows, one segment of the multiRows, then the rows with no problem; they
// add up to total, the rows counted in the analysis.
// Rules: a duplicate group counts every row, the kept one too, while two or more of its rows are
// counted in the analysis; placeholders only the pending common
// ones of fields not ignored; a value failing conversion that is such a placeholder of its field
// counts as a placeholder only; reading issues only those with an imported row; rows left out of the
// analysis are in no kind.
function buildCheckupSummary() {
  const scans = state.formatScans;
  const excluded = getExcludedIndexSet();
  const cells = Object.fromEntries(CHECKUP_KINDS.map((kind) => [kind, []]));
  // v4.1.0 ③ (appendix D 3): a cell of a removed column is not counted: the cleaned table has no such
  // column. The kinds of whole rows count rows, as before.
  const dropped = getAppliedDroppedFields();
  // Conversion and placeholder cells also carry their placeholder key (null for a value that is none).
  const add = (kind, index, field = null, key) => {
    if (excluded.has(index) || (field !== null && dropped.has(field))) return;
    cells[kind].push(key === undefined ? { index, field } : { index, field, key });
  };
  // v3.4.1: every kind from the quality layer (the rows in analysis): the spellings, the main date
  // style and the main writing of each column may change with the rows left out.
  const pendingCommon = new Map();
  qualityOf("placeholders").forEach((entry) => {
    if (entry.confirmed || entry.fieldIgnored || entry.tier !== "common") return;
    if (!pendingCommon.has(entry.field)) pendingCommon.set(entry.field, new Set());
    pendingCommon.get(entry.field).add(entry.key);
  });
  const formulaFields = [];
  listProblemCategories().forEach((category) => {
    const field = category.field;
    switch (category.kind) {
      case "suspectedTotal":
        state.suspectedTotals.forEach((item) => add("suspectedTotal", item.index));
        break;
      case "duplicateRows":
        // A group counts while two or more of its rows are counted in the analysis: once its
        // repeated rows are left out, the kept row is no longer a duplicate.
        (state.duplicateRowGroups || []).forEach((group) => {
          const counted = group.filter((index) => !excluded.has(index));
          if (counted.length > 1) counted.forEach((index) => add("duplicateRows", index));
        });
        break;
      case "formulaError":
        formulaFields.push(field);
        break;
      case "conversion": {
        const profile = getFieldProfile(field);
        const skip = pendingCommon.get(field);
        const failing = checkupConversionRows(profile, scans);
        failing.indexes.forEach((index, position) => {
          const key = failing.keys[position];
          if (!skip || !skip.has(key)) add("conversion", index, field, key);
        });
        break;
      }
      case "placeholder": {
        if (!pendingCommon.get(field)?.has(category.key)) break;
        const placeholderCells = checkupPlaceholderCells(field, scans);
        placeholderCells.keys.forEach((key, position) => {
          if (key === category.key) add("placeholder", placeholderCells.indexes[position], field, key);
        });
        break;
      }
      case "dateStyle": {
        const mainKey = qualityOf("dateStyles").find((item) => item.field === field).mainKey;
        const rowStyles = scans.dateStyleRows.get(field);
        rowStyles.keys.forEach((key, position) => {
          if (key !== mainKey) add("dateStyle", rowStyles.indexes[position], field);
        });
        break;
      }
      case "lookAlike":
        getQualityLookAlikeRows(field).forEach((index) => add("lookAlike", index, field));
        break;
      case "parseWarnings": {
        const lines = new Set(qualityOf("parseWarnings").map((warning) => warning.row).filter((line) => line !== null));
        const seen = new Set();
        state.rows.forEach((row, index) => {
          const line = getSourceRowNumber(row);
          if (line === null || !lines.has(line) || seen.has(line)) return;
          seen.add(line);
          add("parseWarnings", index);
        });
        break;
      }
      default:
        break;
    }
  });
  // Formula errors in one pass over the rows, field by field in the categories' order.
  if (formulaFields.length) {
    const byField = formulaFields.map(() => []);
    state.rows.forEach((row, index) => {
      const errors = state.sourceFormulaErrors.get(row);
      if (errors) formulaFields.forEach((field, position) => { if (errors[field]) byField[position].push(index); });
    });
    byField.forEach((indexes, position) => indexes.forEach((index) => add("formulaError", index, formulaFields[position])));
  }
  const kindsOfRow = new Map();
  const kinds = CHECKUP_KINDS.flatMap((kind) => {
    if (!cells[kind].length) return [];
    const rows = [...new Set(cells[kind].map((cell) => cell.index))].sort((a, b) => a - b);
    rows.forEach((index) => {
      const list = kindsOfRow.get(index);
      if (list) list.push(kind);
      else kindsOfRow.set(index, [kind]);
    });
    const fields = [...new Set(cells[kind].map((cell) => cell.field).filter((field) => field !== null))];
    return [{ kind, rows, cells: cells[kind], fields, affectsStatistics: CHECKUP_AFFECTS_STATISTICS.has(kind) }];
  });
  kinds.forEach((item) => {
    item.otherKindRows = item.rows.filter((index) => kindsOfRow.get(index).length > 1).length;
    item.onlyRows = item.rows.length - item.otherKindRows;
  });
  const total = getIncludedRows().length;
  const multiRows = [...kindsOfRow.values()].filter((list) => list.length > 1).length;
  const segments = [
    ...kinds.filter((item) => item.onlyRows).map((item) => ({ kind: item.kind, rows: item.onlyRows })),
    ...(multiRows ? [{ kind: "multi", rows: multiRows }] : []),
    { kind: "clean", rows: total - kindsOfRow.size }
  ];
  return { total, rowCount: kindsOfRow.size, multiRows, kinds, kindsOfRow, segments };
}

// ---- v3.4.1: the quality checks on the rows in analysis (the quality layer) ----
// "Finding" stays on the whole file (types, number and date strategies, suspected totals, the
// duplicate groups); "counting" leaves out the rows not counted in the analysis. state.qualityLayer
// is null while no row is left out, and the getters then return the whole-file results themselves.
// buildQualityLayer() starts from the whole-file results every time (leaving rows out and bringing
// them back run the same code) and reads the left-out rows only, except where an unshadowed row
// touches a list of values.

// Per import (state.rows), made on first use: the duplicate group of each repeated row, and the
// first-appearance lookups of the writings (getWritingOrder()).
function getQualityLayerCache() {
  let cache = state.qualityLayerCache;
  if (!cache || cache.rows !== state.rows) {
    const groupOf = new Map();
    (state.duplicateRowGroups || []).forEach((group, position) => group.forEach((index) => groupOf.set(index, position)));
    cache = { rows: state.rows, groupOf, writingOrder: new Map() };
    state.qualityLayerCache = cache;
  }
  return cache;
}

// A left-out row is shadowed when an identical row (the same exact key) above it is counted: every
// cell of it is then in a counted row further up, so leaving it out lowers counts only, never which
// values occur, their first appearance or a sample. The others (a total row, the first of a group
// left out with it) are unshadowed.
function splitExcludedRows(excluded, cache) {
  const shadowed = [];
  const unshadowed = [];
  [...excluded].sort((a, b) => a - b).forEach((index) => {
    const position = cache.groupOf.get(index);
    const group = position === undefined ? null : state.duplicateRowGroups[position];
    let covered = false;
    if (group) {
      for (const member of group) {
        if (member >= index) break;
        if (!excluded.has(member)) {
          covered = true;
          break;
        }
      }
    }
    (covered ? shadowed : unshadowed).push(index);
  });
  return { shadowed, unshadowed, all: [...shadowed, ...unshadowed].sort((a, b) => a - b) };
}

// A profile's figures on the counted rows: the whole-file profile minus the left-out cells, each
// read as buildColumnProfile() reads it. Distinct values and samples change only through an
// unshadowed cell; then only the part it touches is made again. Type, strategies, confirmed keys and
// the samples of the type not applied stay the whole file's.
function buildQualityProfile(profile, split, excluded, total) {
  const field = profile.field;
  const keys = profile.confirmedKeys;
  const parseNumber = getNumberParser(profile.numberStrategy);
  const readingsOut = { unitCount: 0, unitSamples: [], magnitudeCount: 0, fullwidthCount: 0 };
  let nonMissingOut = 0;
  let numericOut = 0;
  let dateOut = 0;
  let placeholderFailureOut = 0;
  split.all.forEach((index) => {
    const value = state.rows[index][field];
    if (isMissingOrConfirmed(value, keys)) return;
    nonMissingOut += 1;
    const number = parseNumber(value);
    if (number === null) {
      if (placeholderKey(value)) placeholderFailureOut += 1;
    } else {
      numericOut += 1;
      if (parseNumber !== toPlainNumber && toPlainNumber(value) === null) addNumberReading(readingsOut, value, profile.numberStrategy);
    }
    if (toDate(value, profile.dateStrategy)) dateOut += 1;
  });
  const nonMissingCount = profile.nonMissingCount - nonMissingOut;
  const numericCount = profile.numericCount - numericOut;
  const dateCount = profile.dateCount - dateOut;
  const byType = { numeric: nonMissingCount - numericCount, date: nonMissingCount - dateCount };
  const readings = profile.numberReadings;
  let uniqueCount = profile.uniqueCount;
  let sampleValues = [...profile.sampleValues];
  let failureSamples = [...(profile.conversionFailureSamplesByType[profile.typeKey] || [])];
  let lookingSamples = [...profile.numericLooking.samples];
  let unitSamples = [...readings.unitSamples];
  const loose = split.unshadowed.filter((index) => !isMissingOrConfirmed(state.rows[index][field], keys));
  if (loose.length) {
    const looseKeys = new Map();
    loose.forEach((index) => looseKeys.set(normalizeValue(state.rows[index][field]), 0));
    state.rows.forEach((row, index) => {
      if (excluded.has(index) || isMissing(row[field])) return;
      const key = normalizeValue(row[field]);
      const seen = looseKeys.get(key);
      if (seen !== undefined) looseKeys.set(key, seen + 1);
    });
    looseKeys.forEach((count) => {
      if (!count) uniqueCount -= 1;
    });
    const looseSet = new Set(looseKeys.keys());
    const touches = (list) => list.some((sample) => looseSet.has(sample));
    if (touches(sampleValues)) {
      sampleValues = [];
      const sampleKeys = new Set();
      for (let index = 0; index < state.rows.length && sampleValues.length < 3; index += 1) {
        const value = state.rows[index][field];
        if (excluded.has(index) || isMissingOrConfirmed(value, keys)) continue;
        const key = normalizeValue(value);
        if (sampleKeys.has(key)) continue;
        sampleKeys.add(key);
        sampleValues.push(displayValue(value));
      }
    }
    if (failureSamples.length && touches(failureSamples)) {
      const failing = checkupConversionRows(profile, state.formatScans);
      failureSamples = [];
      failing.indexes.forEach((index) => {
        if (!excluded.has(index)) addConversionFailureSample(failureSamples, state.rows[index][field]);
      });
    }
    if (touches(lookingSamples)) {
      lookingSamples = [];
      for (let index = 0; index < state.rows.length && lookingSamples.length < 3; index += 1) {
        const value = state.rows[index][field];
        if (excluded.has(index) || isMissingOrConfirmed(value, keys) || parseNumber(value) !== null || placeholderKey(value)) continue;
        addConversionFailureSample(lookingSamples, value);
      }
    }
    if (unitSamples.length && loose.some((index) => unitSamples.includes(String(state.rows[index][field]).trim()))) {
      const fresh = { unitCount: 0, unitSamples: [], magnitudeCount: 0, fullwidthCount: 0 };
      state.rows.forEach((row, index) => {
        const value = row[field];
        if (excluded.has(index) || fresh.unitSamples.length >= 3 || isMissingOrConfirmed(value, keys)) return;
        if (parseNumber(value) !== null && parseNumber !== toPlainNumber && toPlainNumber(value) === null) addNumberReading(fresh, value, profile.numberStrategy);
      });
      unitSamples = fresh.unitSamples;
    }
  }
  return {
    ...profile,
    total,
    nonMissingCount,
    missingCount: total - nonMissingCount,
    missingRate: total ? (total - nonMissingCount) / total : 0,
    uniqueCount,
    uniqueRatio: nonMissingCount ? uniqueCount / nonMissingCount : 0,
    numericCount,
    dateCount,
    numericRatio: nonMissingCount ? numericCount / nonMissingCount : 0,
    dateRatio: nonMissingCount ? dateCount / nonMissingCount : 0,
    numberReadings: { unitCount: readings.unitCount - readingsOut.unitCount, unitSamples, magnitudeCount: readings.magnitudeCount - readingsOut.magnitudeCount, fullwidthCount: readings.fullwidthCount - readingsOut.fullwidthCount },
    numericLooking: { valueCount: profile.numericLooking.valueCount - (nonMissingOut - placeholderFailureOut), numericCount, samples: lookingSamples },
    sampleValues,
    conversionFailuresByType: byType,
    conversionFailureSamplesByType: { ...profile.conversionFailureSamplesByType, [profile.typeKey]: failureSamples },
    conversionFailureCount: byType[profile.typeKey] || 0,
    conversionFailureSamples: [...failureSamples]
  };
}

// buildIdDuplicateSummary() on the counted rows from what it kept (state.idDuplicateKeep): a value
// seen once that is left out is one distinct value less; a repeated value keeps its counted rows.
// Identical rows are told by the duplicate groups, not by row keys. rowIndexes and groupsByField
// receive what idDuplicateRowIndexes and the problem rows read.
function buildQualityIdDuplicates(split, excluded, cache, rowIndexes, groupsByField) {
  return state.idDuplicates.map((whole) => {
    const field = whole.field;
    const profile = getFieldProfile(field);
    const kept = state.idDuplicateKeep.get(field);
    let nonMissingCount = kept.nonMissingCount;
    let distinctCount = kept.distinctCount;
    let repeated = kept.repeated;
    if (!repeated) {
      repeated = new Map(kept.duplicates);
      Object.defineProperty(kept, "repeated", { value: repeated });
    }
    const touched = new Set();
    split.all.forEach((index) => {
      const value = analysisValue(state.rows[index][field], profile.confirmedKeys);
      if (value === "") return;
      nonMissingCount -= 1;
      if (repeated.has(value)) touched.add(value);
      else distinctCount -= 1;
    });
    const duplicates = [];
    kept.duplicates.forEach(([value, indexes]) => {
      let counted = indexes;
      if (touched.has(value)) {
        counted = indexes.filter((index) => !excluded.has(index));
        if (!counted.length) distinctCount -= 1;
      }
      if (counted.length > 1) duplicates.push([value, counted]);
    });
    duplicates.sort(([, a], [, b]) => b.length - a.length || a[0] - b[0]);
    groupsByField.set(field, duplicates);
    const uniqueRatio = nonMissingCount ? distinctCount / nonMissingCount : 0;
    const mostlyRepeated = nonMissingCount >= ID_MOSTLY_REPEATED_MIN_VALUES && uniqueRatio < ID_MOSTLY_REPEATED_UNIQUE_RATIO;
    if (!mostlyRepeated && duplicates.length) rowIndexes.set(field, duplicates.flatMap(([, indexes]) => indexes).sort((a, b) => a - b));
    const listed = mostlyRepeated ? [] : duplicates.slice(0, ID_DUPLICATE_VALUE_LIMIT);
    return {
      field, nonMissingCount, distinctCount, uniqueRatio, mostlyRepeated,
      duplicateValueCount: duplicates.length,
      values: listed.map(([value, indexes]) => {
        const sameGroup = new Map();
        indexes.forEach((index) => {
          const group = cache.groupOf.get(index);
          if (group !== undefined) sameGroup.set(group, (sameGroup.get(group) || 0) + 1);
        });
        const identical = [...sameGroup.values()].filter((count) => count > 1);
        return {
          value, count: indexes.length,
          rowNumbers: indexes.slice(0, ID_DUPLICATE_ROW_NUMBER_LIMIT).map((index) => getSourceRowNumber(state.rows[index])),
          identicalRowCount: identical.reduce((sum, count) => sum + count, 0),
          identicalGroupCount: identical.length
        };
      })
    };
  });
}

// state.placeholders on the counted rows, in the whole file's order: an entry no left-out cell holds
// stays as it is; the others count again from the field's placeholder cells. A confirmed key that
// only left-out rows hold stays with count 0 (it can still be undone); a pending one goes.
function buildQualityPlaceholders(split, excluded) {
  const outByEntry = new Map();
  const keysByField = new Map();
  state.placeholders.forEach((entry) => {
    if (!keysByField.has(entry.field)) keysByField.set(entry.field, new Set());
    keysByField.get(entry.field).add(entry.key);
  });
  keysByField.forEach((keys, field) => split.all.forEach((index) => {
    const key = placeholderKey(state.rows[index][field]);
    if (key && keys.has(key)) outByEntry.set(`${field}\u0000${key}`, (outByEntry.get(`${field}\u0000${key}`) || 0) + 1);
  }));
  return state.placeholders.flatMap((entry) => {
    const out = outByEntry.get(`${entry.field}\u0000${entry.key}`) || 0;
    if (!out) return [entry];
    const count = entry.count - out;
    if (!count) return entry.confirmed ? [{ ...entry, count: 0, rawValues: [], rowNumbers: [] }] : [];
    const cells = checkupPlaceholderCells(entry.field, state.formatScans);
    const rawValues = [];
    const rowNumbers = [];
    cells.keys.forEach((key, position) => {
      const index = cells.indexes[position];
      if (key !== entry.key || excluded.has(index)) return;
      const raw = state.rows[index][entry.field].trim();
      if (!rawValues.includes(raw)) rawValues.push(raw);
      if (rowNumbers.length < ID_DUPLICATE_ROW_NUMBER_LIMIT) rowNumbers.push(getSourceRowNumber(state.rows[index]));
    });
    return [{ ...entry, count, rawValues, rowNumbers }];
  });
}

// Date styles counted again from the per-row styles of the whole-file scan (scans.dateStyleRows),
// with the same order rules (most first, ties by first appearance).
function buildQualityDateStyles(split, excluded) {
  const scans = state.formatScans;
  return state.profiles.flatMap((profile) => {
    if (profile.typeKey !== "date" || profile.dateStrategy?.granularity === "year") return [];
    let sorted = scanDateStyles(state.rows, profile, (row) => state.sourceDateCells.get(row), getSourceRowNumber, scans);
    const rowStyles = scans.dateStyleRows.get(profile.field);
    if (split.all.length && rowStyles && rowStyles.indexes.length) {
      const styles = new Map();
      rowStyles.indexes.forEach((index, position) => {
        if (excluded.has(index)) return;
        const key = rowStyles.keys[position];
        const style = styles.get(key);
        if (style) style.count += 1;
        else styles.set(key, { key, count: 1, sample: displayValue(state.rows[index][profile.field]), firstLine: getSourceRowNumber(state.rows[index]) });
      });
      sorted = [...styles.values()].sort((a, b) => b.count - a.count);
    }
    if (sorted.length < 2) return [];
    return [{ field: profile.field, styles: sorted, mainKey: sorted[0].key, otherCount: sorted.slice(1).reduce((sum, style) => sum + style.count, 0) }];
  });
}

// The first-appearance positions collectFieldWritings() keeps (writings.firstOrder), made into
// lookups once per writings object.
function getWritingOrder(base, cache) {
  let order = cache.writingOrder.get(base);
  if (!order) {
    const text = new Map(base.firstOrder.textRank);
    const group = new Map();
    base.firstOrder.groups.forEach((item, position) => group.set(item, position));
    const edgeByTrimmed = new Map();
    base.edgeTexts.forEach((count, raw) => {
      const trimmed = raw.trim();
      edgeByTrimmed.set(trimmed, (edgeByTrimmed.get(trimmed) || 0) + count);
    });
    order = { text, group, edgeByTrimmed };
    cache.writingOrder.set(base, order);
  }
  return order;
}

// The rows a look-alike group adds to rowCount (isCountedWriting()): every writing but the main one,
// and the main one's cells with edge spaces.
function lookAlikeGroupContribution(variants, edgeByTrimmed) {
  const main = variants[1] && variants[1].count === variants[0].count ? null : variants[0].text;
  return variants.reduce((sum, variant) => sum + (variant.text !== main ? variant.count : (edgeByTrimmed.get(variant.text) || 0)), 0);
}

// The writings of a field on the counted rows. Shadowed cells only lower counts (groups keep their
// writings and are sorted again by the kept first appearance); an unshadowed cell that is part of a
// group, has edge spaces or is invisible only makes the writings again on the counted rows.
function buildQualityWritings(field, split, excluded, cache) {
  const base = readFieldWritings(state.rows, field, state.formatScans);
  const relevant = (index) => {
    const value = state.rows[index][field];
    if (typeof value !== "string" || isMissing(value) || placeholderKey(value)) return null;
    const trimmed = value.trim();
    return base.groupOf.has(trimmed) || base.edgeTexts.has(value) || base.invisibleOnlyTexts.has(trimmed) ? value : null;
  };
  if (split.unshadowed.some((index) => relevant(index) !== null)) {
    return collectFieldWritings(state.rows.filter((row, index) => !excluded.has(index)), field);
  }
  const outRaw = new Map();
  split.shadowed.forEach((index) => {
    const raw = relevant(index);
    if (raw !== null) outRaw.set(raw, (outRaw.get(raw) || 0) + 1);
  });
  if (!outRaw.size) return base;
  const order = getWritingOrder(base, cache);
  const edgeTexts = new Map(base.edgeTexts);
  const edgeByTrimmed = new Map(order.edgeByTrimmed);
  const outTrimmed = new Map();
  let edgeSpaceCount = base.edgeSpaceCount;
  let invisibleOnlyCount = base.invisibleOnlyCount;
  let ungroupedOut = 0;
  outRaw.forEach((count, raw) => {
    const trimmed = raw.trim();
    if (edgeTexts.has(raw)) {
      edgeTexts.set(raw, edgeTexts.get(raw) - count);
      edgeByTrimmed.set(trimmed, edgeByTrimmed.get(trimmed) - count);
      edgeSpaceCount -= count;
    }
    if (base.invisibleOnlyTexts.has(trimmed)) invisibleOnlyCount -= count;
    if (base.groupOf.has(trimmed)) outTrimmed.set(trimmed, (outTrimmed.get(trimmed) || 0) + count);
    else ungroupedOut += count;
  });
  let rowCount = base.rowCount - ungroupedOut;
  const touchedGroups = new Set([...outTrimmed.keys()].map((text) => base.groupOf.get(text)));
  const groups = base.groups.map((group, position) => {
    if (!touchedGroups.has(position)) return group;
    rowCount -= lookAlikeGroupContribution(group.variants, order.edgeByTrimmed);
    const variants = group.variants.map((variant) => ({ text: variant.text, count: variant.count - (outTrimmed.get(variant.text) || 0) }))
      .sort((a, b) => b.count - a.count || order.text.get(a.text) - order.text.get(b.text));
    rowCount += lookAlikeGroupContribution(variants, edgeByTrimmed);
    return { variants, reasons: group.reasons, rowCount: variants.reduce((sum, variant) => sum + variant.count, 0) };
  });
  const firstPosition = base.groups.map((group) => order.group.get(group));
  const sortedGroups = groups.map((group, position) => position)
    .sort((a, b) => groups[b].rowCount - groups[a].rowCount || firstPosition[a] - firstPosition[b])
    .map((position) => groups[position]);
  const groupOf = new Map();
  sortedGroups.forEach((group, position) => group.variants.forEach((variant) => groupOf.set(variant.text, position)));
  // An edge text with no cell left is gone (the summary's edgeSample, the problem rows).
  edgeTexts.forEach((count, raw) => {
    if (!count) edgeTexts.delete(raw);
  });
  return { edgeTexts, invisibleOnlyTexts: base.invisibleOnlyTexts, groupOf, groups: sortedGroups, edgeSpaceCount, invisibleOnlyCount, rowCount };
}

// The layer: every quality figure on the counted rows. excluded: a Set of state.rows indexes. Its
// numericStats are set by refreshQualityLayer().
function buildQualityLayer(excluded) {
  const cache = getQualityLayerCache();
  const split = splitExcludedRows(excluded, cache);
  const total = state.rows.length - excluded.size;
  const profiles = state.profiles.map((profile) => buildQualityProfile(profile, split, excluded, total));
  const idDuplicateRowIndexes = new Map();
  const idGroups = new Map();
  const idDuplicates = buildQualityIdDuplicates(split, excluded, cache, idDuplicateRowIndexes, idGroups);
  const duplicateGroups = [];
  let duplicateRows = 0;
  (state.duplicateRowGroups || []).forEach((group) => {
    const counted = group.filter((index) => !excluded.has(index));
    if (counted.length > 1) {
      duplicateRows += counted.length - 1;
      duplicateGroups.push(counted);
    }
  });
  duplicateGroups.sort((a, b) => a[0] - b[0]);
  const excludedLines = new Set(split.all.map((index) => getSourceRowNumber(state.rows[index])).filter((line) => line !== null));
  const writings = new Map();
  const lookAlikes = profiles.flatMap((profile) => {
    if (!isLookAlikeField(profile)) return [];
    const fieldWritings = buildQualityWritings(profile.field, split, excluded, cache);
    writings.set(profile.field, fieldWritings);
    const { edgeTexts, groups, edgeSpaceCount, invisibleOnlyCount, rowCount } = fieldWritings;
    if (!rowCount) return [];
    return [{
      field: profile.field, edgeSpaceCount,
      edgeSample: edgeTexts.size ? edgeTexts.keys().next().value : "",
      invisibleOnlyCount,
      groups: groups.slice(0, LOOK_ALIKE_GROUP_LIMIT).map((group) => ({ ...group, variantCount: group.variants.length, variants: group.variants.slice(0, LOOK_ALIKE_VARIANT_LIMIT) })),
      groupCount: groups.length,
      rowCount
    }];
  });
  const counted = state.formulaErrors.length ? state.rows.filter((row, index) => !excluded.has(index)) : null;
  return {
    rows: state.rows,
    excluded,
    total,
    profiles,
    profileByField: new Map(profiles.map((profile) => [profile.field, profile])),
    totalMissing: sumCountedMissing(profiles),
    duplicateRows,
    duplicateGroups,
    idDuplicates,
    idDuplicateRowIndexes,
    idGroups,
    placeholders: buildQualityPlaceholders(split, excluded),
    numericLooking: buildNumericLookingSummary(profiles),
    constantFields: buildConstantFieldSummary(profiles),
    formulaErrors: counted ? buildFormulaErrorSummary(counted, state.fields, (row) => state.sourceFormulaErrors.get(row), getSourceRowNumber) : [],
    dateStyles: buildQualityDateStyles(split, excluded),
    lookAlikes,
    writings,
    lookAlikeRows: new Map(),
    parseWarnings: state.parseWarnings.filter((warning) => warning.row === null || !excludedLines.has(warning.row)),
    numericStats: null
  };
}

// The layer while it belongs to the current rows, else null (nothing left out: the whole file).
function getQualityLayer() {
  const layer = state.qualityLayer;
  return layer && layer.rows === state.rows ? layer : null;
}

// One figure of the quality checks: the layer's while rows are left out, else the whole file's
// (the state object itself). name: totalMissing, duplicateRows, idDuplicates, idDuplicateRowIndexes,
// placeholders, numericLooking, constantFields, formulaErrors, dateStyles, lookAlikes, parseWarnings.
function qualityOf(name) {
  const layer = getQualityLayer();
  return layer ? layer[name] : state[name];
}

function getQualityProfiles() {
  return getQualityLayer()?.profiles || state.profiles;
}

function getQualityProfile(field) {
  const layer = getQualityLayer();
  return layer ? layer.profileByField.get(field) : getFieldProfile(field);
}

// How many rows the quality checks count: every row, or the counted rows.
function getQualityRowCount() {
  return getQualityLayer()?.total ?? state.rows.length;
}

function isQualityExcluded(index) {
  const layer = getQualityLayer();
  return Boolean(layer && layer.excluded.has(index));
}

// The writings of a look-alike field the quality checks count.
function getQualityWritings(field) {
  const layer = getQualityLayer();
  return (layer && layer.writings.get(field)) || readFieldWritings(state.rows, field, state.formatScans);
}

// checkupLookAlikeRows() on the rows in analysis: the rows listLookAlikeRows() lists, by the
// layer's writings (its main writings may differ from the whole file's), once per layer.
function getQualityLookAlikeRows(field) {
  const layer = getQualityLayer();
  if (!layer) return checkupLookAlikeRows(field, state.formatScans);
  let indexes = layer.lookAlikeRows.get(field);
  if (!indexes && sameCountedWritings(field)) {
    // A1: a cell counts as in the whole file, so the rows are the whole file's without the left-out
    // ones (no row read).
    indexes = checkupLookAlikeRows(field, state.formatScans).filter((index) => !layer.excluded.has(index));
    layer.lookAlikeRows.set(field, indexes);
  }
  if (!indexes) {
    const { edgeTexts, invisibleOnlyTexts, groupOf, groups } = getQualityWritings(field);
    indexes = [];
    state.rows.forEach((row, index) => {
      if (layer.excluded.has(index)) return;
      const value = row[field];
      if (typeof value !== "string") return;
      const trimmed = value.trim();
      if (isCountedWriting(groups, groupOf, trimmed, edgeTexts.has(value), invisibleOnlyTexts.has(trimmed))) indexes.push(index);
    });
    layer.lookAlikeRows.set(field, indexes);
  }
  return indexes;
}

// v3.4.1 (A1): whether every cell counts for 写法不一样 on the rows in analysis as it does in the whole
// file: the same writings object, or the same groups (members), the same main writing of each, the
// same edge texts and invisible-only texts (all isCountedWriting() reads).
function sameCountedWritings(field) {
  const base = readFieldWritings(state.rows, field, state.formatScans);
  const mine = getQualityWritings(field);
  if (mine === base) return true;
  if (mine.invisibleOnlyTexts !== base.invisibleOnlyTexts || mine.edgeTexts.size !== base.edgeTexts.size || mine.groups.length !== base.groups.length) return false;
  for (const raw of mine.edgeTexts.keys()) {
    if (!base.edgeTexts.has(raw)) return false;
  }
  return base.groups.every((group) => {
    const position = mine.groupOf.get(group.variants[0].text);
    const other = position === undefined ? null : mine.groups[position];
    return Boolean(other) && other.variants.length === group.variants.length
      && group.variants.every((variant) => mine.groupOf.get(variant.text) === position)
      && lookAlikeMainText(other) === lookAlikeMainText(group);
  });
}

// v3.4.1 (A3): the quality statistics of the counted rows from the whole file's kept sorted numbers
// (state.qualitySortedNumbers): the left-out values taken out in one merge, then the same quantile(),
// medianOfSorted() and strict bounds as buildNumericStats(). Only the keys the quality page reads
// (no mean, no std: the layer marks them numericStatsPartial). null when a column's kept numbers are
// missing or stale (profile, typeKey, confirmedKeys or numberStrategy changed); the caller then
// builds them the usual way.
function buildQualityBoundsFromSorted(excluded) {
  const all = [...excluded];
  const out = [];
  for (const profile of getProfilesByType("numeric")) {
    const kept = state.qualitySortedNumbers && state.qualitySortedNumbers.get(profile);
    if (!kept || kept.typeKey !== profile.typeKey || kept.confirmedKeys !== profile.confirmedKeys || kept.numberStrategy !== profile.numberStrategy) {
      // A column with no numbers at all has no entry, as buildNumericStats() returns none for it.
      if (!kept && !state.qualityNumericStats.some((item) => item.field === profile.field)) continue;
      return null;
    }
    const parseNumber = getNumberParser(profile.numberStrategy);
    const removed = [];
    let invalidOut = 0;
    all.forEach((index) => {
      const value = state.rows[index][profile.field];
      if (isMissingOrConfirmed(value, profile.confirmedKeys)) return;
      const number = parseNumber(value);
      if (number === null) invalidOut += 1;
      else removed.push(number);
    });
    removed.sort((a, b) => a - b);
    let sorted = kept.sorted;
    if (removed.length) {
      sorted = new Array(kept.sorted.length - removed.length);
      let k = 0;
      let j = 0;
      for (const value of kept.sorted) {
        if (j < removed.length && value === removed[j]) { j += 1; continue; }
        sorted[k] = value;
        k += 1;
      }
    }
    if (!sorted.length) continue;
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const lowerBound = q1 - 1.5 * iqr;
    const upperBound = q3 + 1.5 * iqr;
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < lowerBound) lo = m + 1; else hi = m; }
    const below = lo;
    lo = 0;
    hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= upperBound) lo = m + 1; else hi = m; }
    out.push({ field: profile.field, count: sorted.length, invalidCount: kept.invalidCount - invalidOut, min: sorted[0], max: sorted[sorted.length - 1], median: medianOfSorted(sorted), q1, q3, lowerBound, upperBound, outlierCount: below + (sorted.length - lo) });
  }
  return out;
}

function missingRateLevel() {
  const denominator = getQualityRowCount() * state.fields.length;
  const rate = denominator ? qualityOf("totalMissing") / denominator : 0;
  if (rate >= 0.2) return "danger";
  if (rate > 0) return "warning";
  return "success";
}
