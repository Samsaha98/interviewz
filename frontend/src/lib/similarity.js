/*
 * Code similarity for spotting candidates who copy from each other.
 * Comments and whitespace are dropped and identifiers are normalised, so renaming
 * variables doesn't hide a copy. Score = Jaccard overlap of 5-token shingles, ignoring
 * whatever was already in the starter code.
 */

const KEYWORDS = new Set(
  (
    "if else for while do return break continue function def class public private static void int long bool boolean " +
    "string String char double float var let const new import from in of and or not true false True False null None " +
    "vector map set unordered_map unordered_set auto include using namespace std try catch finally lambda yield pass " +
    "elif switch case default this self len range push pop append size length"
  ).split(" ")
);

function tokens(code) {
  const noComments = code
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/.*$/gm, " ")
    .replace(/#(?!include).*$/gm, " ")
    .replace(/"""[\s\S]*?"""/g, " ");
  const raw = noComments.match(/[A-Za-z_]\w*|\d+|==|!=|<=|>=|&&|\|\||[^\s\w]/g) || [];
  return raw.map((t) => (/^[A-Za-z_]/.test(t) && !KEYWORDS.has(t) ? "v" : /^\d+$/.test(t) ? "n" : t));
}

function shingles(code, k = 5) {
  const t = tokens(code);
  const out = new Set();
  for (let i = 0; i + k <= t.length; i++) out.add(t.slice(i, i + k).join(" "));
  return out;
}

/** @returns {number|null} 0-100, or null when there's too little new code to compare */
export function similarity(a, b, starter = "") {
  const base = shingles(starter);
  const sa = [...shingles(a)].filter((x) => !base.has(x));
  const sb = new Set([...shingles(b)].filter((x) => !base.has(x)));
  if (sa.length < 12 || sb.size < 12) return null;
  let common = 0;
  for (const x of sa) if (sb.has(x)) common++;
  return Math.round((common / (sa.length + sb.size - common)) * 100);
}
