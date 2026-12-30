// Which script may use which. The scripts share one global scope, so nothing else stops a rule
// from calling the page. A layer uses itself and the layers before it; what goes the other way today is
// listed in structure.test.cjs, and that list only gets shorter.
// The names come from the tokenizer of i18n-guard.cjs: a word that is a top-level name of another
// script, not a property (.name), not a key (name:) and not a local of the same name.
"use strict";

const LAYERS = Object.freeze([
  ["rules", ["parsing.js", "header.js", "checks.js", "profiling.js", "stats.js", "quality.js", "rules.js"]],
  ["words", ["format.js"]],
  ["data", ["app/state.js", "edits.js", "kept.js", "app/refresh.js"]],
  ["files", ["webpage.js", "importer.js", "report.js"]],
  ["pages", ["app/shell.js", "app/header-picker.js", "app/checkup.js", "app/findings.js", "app/data-table.js", "app/data-range.js", "app/data-batch.js", "app/data-changes.js", "app/data-heads.js", "app/data-find.js", "app/data-jump.js", "app/field-types.js", "app/statistics-page.js", "app/status.js"]],
  ["startup", ["script.js"]]
]);

const TOP_LEVEL = /^(?:(?:async\s+)?function\s*\*?\s*|(?:const|let|var)\s+)([A-Za-z_$][\w$]*)/gm;

// { "stats.js": ["getIncludedRows", …] }: the names each script uses from a later layer, sorted.
// sources: { file: text }; lex: the tokenizer.
function listUpwardUses(sources, lex) {
  const layerOf = new Map(LAYERS.flatMap(([, files], index) => files.map((file) => [file, index])));
  const home = new Map();
  Object.entries(sources).forEach(([file, text]) => {
    if (!layerOf.has(file)) throw new Error(`${file} is in no layer (tests/layer-guard.cjs)`);
    [...text.matchAll(TOP_LEVEL)].forEach((match) => home.set(match[1], file));
  });
  const uses = {};
  Object.entries(sources).forEach(([file, text]) => {
    const found = new Set();
    const tokens = lex(text).filter((token) => token.type !== "comment");
    tokens.forEach((token, index) => {
      if (token.type !== "ident" || !home.has(token.value) || layerOf.get(home.get(token.value)) <= layerOf.get(file)) return;
      const before = tokens.slice(Math.max(0, index - 3), index).map((item) => (item.type === "punct" ? item.value : " ")).join("");
      if (before.endsWith(".") && !before.endsWith("...")) return;
      const after = tokens[index + 1];
      if (after && after.type === "punct" && after.value === ":" && /[{,]$/.test(before)) return;
      found.add(token.value);
    });
    if (found.size) uses[file] = [...found].sort();
  });
  return uses;
}

// { "stats.js": ["readNumberColumn", …] }: the top-level functions of the rules layer that read state.… themselves,
// sorted.
function listStateReaders(sources, lex) {
  const readers = {};
  LAYERS[0][1].forEach((file) => {
    const tokens = lex(sources[file]).filter((token) => token.type !== "comment");
    const found = new Set(tokens.filter((token, index) => token.type === "ident" && token.value === "state" && tokens[index + 1]?.value === "." && tokens[index - 1]?.value !== ".").map((token) => token.decl.replace(/^function /, "")));
    if (found.size) readers[file] = [...found].sort();
  });
  return readers;
}

module.exports = { LAYERS, listUpwardUses, listStateReaders };
