/*
 * Builds a full problem (starter code in every language + expected output) from a compact spec:
 *
 *   { id, title, difficulty, category, text, notes?, constraints, explain?,
 *     fn, params: [[name, type]], ret: type, tests: [{ args: [...], expected }] }
 *
 * Types: "int" | "bool" | "string" | "int[]" | "int[][]" | "string[]" | "List<int>" | "List<List<int>>"
 *
 * Every language prints results in the same shape (strings in double quotes, arrays as
 * [1, 2], booleans as true/false), so one expected output works for all three after the
 * usual whitespace normalisation.
 */

const isArray = (t) => t.endsWith("[]") || t.startsWith("List<");

/* ---------- literals ---------- */

const jsLiteral = (v) => JSON.stringify(v).replace(/,/g, ", ");

const pyLiteral = (v) => (typeof v === "boolean" ? (v ? "True" : "False") : jsLiteral(v));

function javaLiteral(v, type) {
  switch (type) {
    case "int[]":
      return `new int[]{${v.join(", ")}}`;
    case "int[][]":
      return `new int[][]{${v.map((r) => `{${r.join(", ")}}`).join(", ")}}`;
    case "string[]":
      return `new String[]{${v.map((s) => JSON.stringify(s)).join(", ")}}`;
    case "string":
      return JSON.stringify(v);
    default:
      return String(v);
  }
}

/* ---------- display ---------- */

// how a value looks in examples and in the expected output
export const formatValue = (v) => JSON.stringify(v);

const JAVA_TYPES = {
  int: "int",
  bool: "boolean",
  string: "String",
  "int[]": "int[]",
  "int[][]": "int[][]",
  "string[]": "String[]",
  "List<int>": "List<Integer>",
  "List<List<int>>": "List<List<Integer>>",
};

const JAVA_DEFAULT = {
  int: "0",
  bool: "false",
  string: '""',
  "int[]": "new int[0]",
  "int[][]": "new int[0][0]",
  "List<int>": "new ArrayList<>()",
  "List<List<int>>": "new ArrayList<>()",
};

/* ---------- starter code ---------- */

function jsStarter(spec) {
  const args = spec.params.map(([n]) => n).join(", ");
  const print = (call) => (spec.ret === "string" || isArray(spec.ret) ? `JSON.stringify(${call})` : call);
  const tests = spec.tests
    .map((t) => {
      const call = `${spec.fn}(${t.args.map(jsLiteral).join(", ")})`;
      return `console.log(${print(call)}); // Expected: ${formatValue(t.expected)}`;
    })
    .join("\n");
  return `function ${spec.fn}(${args}) {\n  // Write your solution here\n  \n}\n\n// Test cases\n${tests}`;
}

function pyStarter(spec) {
  const args = spec.params.map(([n]) => n).join(", ");
  const print = (call) => {
    if (spec.ret === "bool") return `str(${call}).lower()`;
    if (spec.ret === "string") return `'"' + str(${call}) + '"'`;
    return call;
  };
  const tests = spec.tests
    .map((t) => {
      const call = `${spec.fn}(${t.args.map(pyLiteral).join(", ")})`;
      return `print(${print(call)})  # Expected: ${formatValue(t.expected)}`;
    })
    .join("\n");
  return `def ${spec.fn}(${args}):\n    # Write your solution here\n    pass\n\n# Test cases\n${tests}`;
}

function javaStarter(spec) {
  const params = spec.params.map(([n, t]) => `${JAVA_TYPES[t]} ${n}`).join(", ");
  const print = (call) => {
    if (spec.ret === "string") return `"\\"" + ${call} + "\\""`;
    if (spec.ret === "int[]") return `Arrays.toString(${call})`;
    if (spec.ret === "int[][]") return `Arrays.deepToString(${call})`;
    return call;
  };
  const tests = spec.tests
    .map((t) => {
      const call = `${spec.fn}(${t.args.map((a, i) => javaLiteral(a, spec.params[i][1])).join(", ")})`;
      return `        System.out.println(${print(call)}); // Expected: ${formatValue(t.expected)}`;
    })
    .join("\n");
  return `import java.util.*;

class Solution {
    public static ${JAVA_TYPES[spec.ret]} ${spec.fn}(${params}) {
        // Write your solution here

        return ${JAVA_DEFAULT[spec.ret]};
    }

    public static void main(String[] args) {
${tests}
    }
}`;
}

const CPP_TYPES = {
  int: "int",
  bool: "bool",
  string: "string",
  "int[]": "vector<int>",
  "int[][]": "vector<vector<int>>",
  "string[]": "vector<string>",
  "List<int>": "vector<int>",
  "List<List<int>>": "vector<vector<int>>",
};

const CPP_DEFAULT = { int: "0", bool: "false", string: '""' };

function cppLiteral(v, type) {
  if (type === "string") return JSON.stringify(v);
  if (type === "string[]") return `{${v.map((x) => JSON.stringify(x)).join(", ")}}`;
  if (type === "int[]") return `{${v.join(", ")}}`;
  if (type === "int[][]") return `{${v.map((r) => `{${r.join(", ")}}`).join(", ")}}`;
  return String(v);
}

// a small print() for the return type, so output matches the other languages
function cppPrinter(ret) {
  if (ret === "int[]" || ret === "List<int>") {
    return `// prints a vector as [a, b, c]
void print(const vector<int>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); i++) cout << (i ? ", " : "") << v[i];
    cout << "]" << endl;
}`;
  }
  if (ret === "int[][]" || ret === "List<List<int>>") {
    return `// prints a 2D vector as [[a, b], [c]]
void print(const vector<vector<int>>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); i++) {
        cout << (i ? ", " : "") << "[";
        for (size_t j = 0; j < v[i].size(); j++) cout << (j ? ", " : "") << v[i][j];
        cout << "]";
    }
    cout << "]" << endl;
}`;
  }
  if (ret === "string") return `void print(const string& s) { cout << '"' << s << '"' << endl; }`;
  if (ret === "bool") return `void print(bool b) { cout << (b ? "true" : "false") << endl; }`;
  return `void print(long long x) { cout << x << endl; }`;
}

function cppStarter(spec) {
  const params = spec.params.map(([n, t]) => `${CPP_TYPES[t]} ${n}`).join(", ");
  const tests = spec.tests
    .map((t) => {
      const call = `${spec.fn}(${t.args.map((a, i) => cppLiteral(a, spec.params[i][1])).join(", ")})`;
      return `    print(${call}); // Expected: ${formatValue(t.expected)}`;
    })
    .join("\n");
  return `#include <bits/stdc++.h>
using namespace std;

${CPP_TYPES[spec.ret]} ${spec.fn}(${params}) {
    // Write your solution here
    
    return ${CPP_DEFAULT[spec.ret] ?? "{}"};
}

${cppPrinter(spec.ret)}

int main() {
${tests}
}`;
}

/* ---------- problem ---------- */

export function buildProblem(spec) {
  const expected = spec.tests.map((t) => formatValue(t.expected)).join("\n");
  return {
    id: spec.id,
    title: spec.title,
    difficulty: spec.difficulty,
    category: spec.category,
    description: { text: spec.text, notes: spec.notes || [] },
    examples: spec.tests.slice(0, 3).map((t, i) => ({
      input: spec.params.map(([n], j) => `${n} = ${formatValue(t.args[j])}`).join(", "),
      output: formatValue(t.expected),
      ...(spec.explain?.[i] ? { explanation: spec.explain[i] } : {}),
    })),
    constraints: spec.constraints || [],
    starterCode: {
      javascript: jsStarter(spec),
      python: pyStarter(spec),
      java: javaStarter(spec),
      cpp: cppStarter(spec),
    },
    expectedOutput: { javascript: expected, python: expected, java: expected, cpp: expected },
  };
}
