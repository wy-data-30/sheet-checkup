// 统计计算：描述统计、IQR 异常值、文字列每种有几个、数字列的分布、日期列的起止和每月行数。

// The returned array and its objects are shared: state.numericStats can be the very same
// array as state.qualityNumericStats (see refreshAnalysis()), so no caller may
// modify them in place.
function buildNumericStats(rows = getIncludedRows()) {
  return getProfilesByType("numeric").flatMap((profile) => {
    const confirmedKeys = getConfirmedPlaceholderKeys(profile.field);
    const parseNumber = getNumberParser(profile.numberStrategy);
    const values = [];
    let invalidCount = 0;
    rows.forEach((row) => {
      const value = row[profile.field];
      if (isMissingOrConfirmed(value, confirmedKeys)) return;
      const number = parseNumber(value);
      if (number === null) invalidCount += 1;
      else values.push(number);
    });
    if (!values.length) return [];
    const sorted = [...values].sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const lowerBound = q1 - 1.5 * iqr;
    const upperBound = q3 + 1.5 * iqr;
    const outliers = values.filter((value) => value < lowerBound || value > upperBound);

    return [{
      field: profile.field,
      count: values.length,
      invalidCount,
      sum: sumNumbers(values),
      mean: mean(values),
      median: medianOfSorted(sorted),
      min,
      max,
      q1,
      q3,
      lowerBound,
      upperBound,
      outlierCount: outliers.length
    }];
  });
}

function buildCategoryStats(rows = getIncludedRows()) {
  return getProfilesByType("category").map((profile) => {
    const counts = countValues(profile.field, rows);
    const confirmedKeys = getConfirmedPlaceholderKeys(profile.field);
    const nonMissingCount = rows.filter((row) => !isMissingOrConfirmed(row[profile.field], confirmedKeys)).length;
    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({
        name,
        count,
        ratio: nonMissingCount ? count / nonMissingCount : 0
      }));

    return {
      field: profile.field,
      total: nonMissingCount,
      distinctCount: counts.size,
      top
    };
  });
}

// v3.2.0 (R3): the group of empty values. The key stays Chinese in both languages (it is data); displayGroupName() shows it in the language.
const BLANK_GROUP_KEY = "（空值）";
const BLANK_GROUP_LABEL = Lp("（空值）", "(Blank)");

function displayGroupName(name) {
  return name === BLANK_GROUP_KEY ? Lpick(BLANK_GROUP_LABEL) : name;
}

// v4.2.0 ③: what a number column's card needs from its cells, read once: the numbers of the rows in analysis, up to
// three texts not read as numbers, and the total rows still counted (listCountedTotalRows()) that have a number here,
// with the sum without them (added up again, never subtracted).
function readNumberColumn(field) {
  const confirmedKeys = getConfirmedPlaceholderKeys(field);
  const parseNumber = getFieldNumberParser(field);
  const rows = getIncludedRows();
  const totalItems = new Map(listCountedTotalRows().map((item) => [state.rows[item.index], item]));
  const values = [];
  const withoutTotals = [];
  const totals = [];
  const samples = [];
  let blankCount = 0;
  rows.forEach((row) => {
    if (isMissingOrConfirmed(row[field], confirmedKeys)) {
      blankCount += 1;
      return;
    }
    const number = parseNumber(row[field]);
    if (number === null) {
      addConversionFailureSample(samples, row[field]);
      return;
    }
    values.push(number);
    const total = totalItems.size ? totalItems.get(row) : undefined;
    if (total) totals.push(total);
    else withoutTotals.push(number);
  });
  return {
    values,
    blankCount,
    invalidCount: rows.length - values.length - blankCount,
    samples,
    totals,
    sumWithoutTotals: totals.length ? sumNumbers(withoutTotals) : null
  };
}

const NUMBER_BAR_COUNT = 10;

// The bars of a number column: the values within the bounds in ten equal steps from their smallest to their largest,
// or one bar for each value while there are at most ten; the values outside are only counted (low, high).
function buildNumberBars(values, lowerBound, upperBound) {
  const inside = values.filter((value) => value >= lowerBound && value <= upperBound);
  const { min, max } = numericExtents(inside);
  const counts = new Map();
  for (const value of inside) {
    counts.set(value, (counts.get(value) || 0) + 1);
    if (counts.size > NUMBER_BAR_COUNT) break;
  }
  return {
    bars: counts.size <= NUMBER_BAR_COUNT
      ? [...counts].sort((a, b) => a[0] - b[0]).map(([, count]) => count)
      : buildHistogram(inside, NUMBER_BAR_COUNT).map((bin) => bin.count),
    min,
    max,
    low: values.filter((value) => value < lowerBound).length,
    high: values.filter((value) => value > upperBound).length
  };
}

function buildHistogram(values, binCount) {
  if (!values.length) return [];
  const { min, max } = numericExtents(values);
  if (min === max) return [{ start: min, end: max, count: values.length }];
  const scale = Math.max(Math.abs(min), Math.abs(max));
  const normalizedMin = min / scale;
  const normalizedMax = max / scale;
  const normalizedWidth = (normalizedMax - normalizedMin) / binCount;
  if (!Number.isFinite(normalizedWidth) || normalizedWidth <= 0) {
    return [{ start: min, end: max, count: values.length }];
  }
  const bins = Array.from({ length: binCount }, (_, index) => {
    const startRatio = index / binCount;
    const endRatio = (index + 1) / binCount;
    return {
      start: min * (1 - startRatio) + max * startRatio,
      end: index === binCount - 1 ? max : min * (1 - endRatio) + max * endRatio,
      count: 0
    };
  });
  values.forEach((value) => {
    const normalizedValue = value / scale;
    const rawIndex = Math.floor((normalizedValue - normalizedMin) / normalizedWidth);
    const index = Math.max(0, Math.min(rawIndex, binCount - 1));
    bins[index].count += 1;
  });
  return bins;
}

// v4.2.0 ③: a date column of the rows in analysis. Dates are UTC days from toDate(), so no time zone matters.
// first, last: those days, or null; days: from the first to the last; unit: "day" within 31 days, "month" within 36
// months, otherwise "year" (a column of years only: "year"); busiest: the keys of the periods with the most rows;
// bars: one count for each period from the first to the last, empty ones too, or [] when that takes more than 36.
const DATE_BAR_DAYS = 31;
const DATE_BAR_LIMIT = 36;

function readDateColumn(field) {
  const confirmedKeys = getConfirmedPlaceholderKeys(field);
  const rows = getIncludedRows();
  const strategy = getFieldProfile(field)?.dateStrategy || {};
  const counts = new Map();
  const samples = [];
  let blankCount = 0;
  let count = 0;
  let first = Infinity;
  let last = -Infinity;
  rows.forEach((row) => {
    if (isMissingOrConfirmed(row[field], confirmedKeys)) {
      blankCount += 1;
      return;
    }
    const date = toDate(row[field], strategy);
    if (!date) {
      addConversionFailureSample(samples, row[field]);
      return;
    }
    const day = Math.floor(date.getTime() / 86400000);
    count += 1;
    if (day < first) first = day;
    if (day > last) last = day;
    counts.set(day, (counts.get(day) || 0) + 1);
  });
  const read = { count, blankCount, invalidCount: rows.length - count - blankCount, samples };
  if (!count) return { ...read, first: null, last: null, days: 0, unit: "", busiest: [], busiestCount: 0, bars: [] };
  const monthOf = (day) => {
    const date = new Date(day * 86400000);
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
  };
  const yearOf = (day) => new Date(day * 86400000).getUTCFullYear();
  const unit = getDateGranularity(field) === "year" ? "year"
    : last - first < DATE_BAR_DAYS ? "day"
      : monthOf(last) - monthOf(first) < DATE_BAR_LIMIT ? "month" : "year";
  const periodOf = { day: (day) => day, month: monthOf, year: yearOf }[unit];
  const periods = new Map();
  counts.forEach((rowCount, day) => periods.set(periodOf(day), (periods.get(periodOf(day)) || 0) + rowCount));
  const busiestCount = numericExtents([...periods.values()]).max;
  const from = periodOf(first);
  const length = periodOf(last) - from + 1;
  return {
    ...read,
    first,
    last,
    days: last - first,
    unit,
    from,
    busiest: [...periods.keys()].filter((period) => periods.get(period) === busiestCount).sort((a, b) => a - b),
    busiestCount,
    bars: length > DATE_BAR_LIMIT ? [] : Array.from({ length }, (_, index) => periods.get(from + index) || 0)
  };
}

// v4.2.0 ③: an ID column of the rows in analysis, compared as the 编号重复 check does.
function readIdColumn(field) {
  const rows = getIncludedRows();
  const { indexesByValue, nonMissingCount } = groupIdValueIndexes(rows, field, getConfirmedPlaceholderKeys(field));
  const repeats = sortIdDuplicates(indexesByValue);
  return {
    count: nonMissingCount,
    blankCount: rows.length - nonMissingCount,
    distinctCount: indexesByValue.size,
    repeatCount: repeats.length,
    repeats: repeats.slice(0, 5).map(([value, indexes]) => ({ value, count: indexes.length }))
  };
}

function countValues(field, rows = getIncludedRows()) {
  const confirmedKeys = getConfirmedPlaceholderKeys(field);
  const counts = new Map();
  rows.forEach((row) => {
    if (isMissingOrConfirmed(row[field], confirmedKeys)) return;
    const value = displayValue(row[field]);
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  return counts;
}

function mean(values) {
  if (!values.length) return 0;
  const scale = values.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  if (scale === 0) return 0;
  const normalizedTotal = values.reduce((sum, value) => sum + value / scale, 0);
  return (normalizedTotal / values.length) * scale;
}

function sumNumbers(values) {
  if (!values.length) return 0;
  const scale = values.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  if (scale === 0) return 0;
  const normalizedTotal = values.reduce((sum, value) => sum + value / scale, 0);
  const result = normalizedTotal * scale;
  return Number.isFinite(result) ? result : null;
}

// Median of values already in ascending order.
function medianOfSorted(sorted) {
  if (!sorted.length) return 0;
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[middle];
  const lower = sorted[middle - 1];
  const upper = sorted[middle];
  const sum = lower + upper;
  return Number.isFinite(sum) ? sum / 2 : lower / 2 + upper / 2;
}

function quantile(sortedValues, q) {
  if (!sortedValues.length) return 0;
  const position = (sortedValues.length - 1) * q;
  const base = Math.floor(position);
  const rest = position - base;
  if (sortedValues[base + 1] !== undefined) {
    return sortedValues[base] * (1 - rest) + sortedValues[base + 1] * rest;
  }
  return sortedValues[base];
}

function numericExtents(values) {
  if (!values.length) return { min: 0, max: 0 };
  let min = Infinity;
  let max = -Infinity;
  values.forEach((value) => {
    if (value < min) min = value;
    if (value > max) max = value;
  });
  return { min, max };
}
